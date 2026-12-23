#!/usr/bin/env python3
"""Convert the EMBA content spreadsheet (an .xlsx export of the Google Sheet) into data/*.json.

Usage: python3 scripts/sheets_to_json.py content.xlsx [site_dir]

Every problem found is reported with its tab and row number. If there are any problems, nothing is
written and the script exits with status 1, so the live site keeps its previous content.
"""
import datetime as dt
import json
import re
import sys
from pathlib import Path

from openpyxl import load_workbook

DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
DAY_ALIASES = {d.lower(): d for d in DAYS}
DAY_ALIASES.update({n.lower(): d for n, d in zip(
    ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], DAYS)})
DAY_ALIASES.update({"tues": "Tue", "weds": "Wed", "thur": "Thu", "thurs": "Thu"})
REGIONS = ["Greater Boston", "MetroWest", "North Shore", "South Shore", "Cape & Islands"]
EVENT_KINDS = ["EMBA Sectional", "Regional", "NABC", "Other"]
MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august",
          "september", "october", "november", "december"]

errors = []


class Bad(Exception):
    pass


def err(tab, row, msg):
    errors.append(f"{tab}, row {row}: {msg}")


def text(v):
    if v is None:
        return ""
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return re.sub(r"\s+", " ", str(v)).strip()


def yes(v):
    return text(v).lower() in ("yes", "y", "true", "x")


def to_date(v):
    if isinstance(v, dt.datetime):
        return v.date()
    if isinstance(v, dt.date):
        return v
    s = text(v)
    for fmt in ("%Y-%m-%d", "%m/%d/%Y", "%m/%d/%y", "%b %d, %Y", "%B %d, %Y", "%a %b %d, %Y"):
        try:
            return dt.datetime.strptime(s, fmt).date()
        except ValueError:
            pass
    raise Bad(f'"{s}" is not a date. Type it like 12/12/2026.')


def to_month(v):
    """Any date in the month, or text like 'November 2026' or '2026-11'."""
    s = text(v)
    m = re.fullmatch(r"(\d{4})-(\d{1,2})", s)
    if m:
        return f"{int(m[1]):04d}-{int(m[2]):02d}"
    m = re.fullmatch(r"([A-Za-z]+),? (\d{4})", s)
    if m and m[1].lower() in MONTHS:
        return f"{int(m[2]):04d}-{MONTHS.index(m[1].lower()) + 1:02d}"
    try:
        d = to_date(v)
    except Bad:
        raise Bad(f'"{s}" is not a month. Type it like November 2026.')
    return f"{d.year:04d}-{d.month:02d}"


def to_time(v):
    if isinstance(v, dt.datetime):
        v = v.time()
    if isinstance(v, dt.time):
        h, m = v.hour, v.minute
    elif isinstance(v, (int, float)) and 0 <= v < 1:  # a spreadsheet time stored as a day fraction
        mins = round(v * 24 * 60)
        h, m = divmod(mins, 60)
    else:
        s = text(v).lower().replace(".", "")
        if s == "noon":
            s = "12:00 pm"
        mt = re.fullmatch(r"(\d{1,2})(?::?(\d{2}))?\s*(am|pm|a|p)?", s)
        if not mt:
            raise Bad(f'"{text(v)}" is not a time. Type it like 12:30 PM.')
        h, m = int(mt[1]), int(mt[2] or 0)
        if mt[3]:
            if h > 12:
                raise Bad(f'"{text(v)}" mixes a 24-hour time with AM/PM.')
            h = h % 12 + (12 if mt[3].startswith("p") else 0)
    if not (7 <= h <= 22) or m > 59:
        raise Bad(f'{h}:{m:02d} is outside 7 AM to 10 PM. Check AM/PM.')
    return f"{h:02d}:{m:02d}"


def slug(*parts):
    return re.sub(r"[^a-z0-9]+", "-", " ".join(parts).lower()).strip("-")


def rows(wb, tab, required):
    """Yield (row_number, {header: value}) for each non-blank row, after checking the headers."""
    if tab not in wb.sheetnames:
        errors.append(f'The "{tab}" tab is missing. Tabs must not be renamed.')
        return
    ws = wb[tab]
    it = ws.iter_rows(values_only=True)
    headers = [text(h).rstrip(" *") for h in next(it, [])]
    missing = [h for h in required if h not in headers]
    if missing:
        errors.append(f'{tab}: missing column(s) {", ".join(missing)}. Column headings must not be renamed.')
        return
    for n, vals in enumerate(it, start=2):
        rec = dict(zip(headers, vals))
        if all(text(v) == "" for v in rec.values()):
            continue
        yield n, rec


def need(tab, n, rec, *cols):
    ok = True
    for c in cols:
        if text(rec.get(c)) == "":
            err(tab, n, f"{c} is blank.")
            ok = False
    return ok


def link(tab, n, v, col):
    s = text(v)
    if s and not re.match(r"^(https?://|docs/|img/)", s):
        err(tab, n, f'{col} "{s}" should be a full web address starting with https://')
    return s or None


def convert(wb):
    # Clubs
    clubs, by_key = [], {}
    for n, r in rows(wb, "Clubs", ["Club name", "Town", "Region", "Venue", "Address", "Contact", "Phone", "Email",
                                    "Website", "ACBL results link", "Note", "Seasonal", "Check before going"]):
        if not need("Clubs", n, r, "Club name", "Town", "Region", "Address"):
            continue
        name, town = text(r["Club name"]), text(r["Town"])
        key = (name.lower(), town.lower())
        if key in by_key:
            err("Clubs", n, f"{name} in {town} is listed twice.")
            continue
        region = text(r["Region"])
        if region not in REGIONS:
            err("Clubs", n, f'Region "{region}" must be one of: {", ".join(REGIONS)}.')
        email = text(r["Email"])
        if email and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
            err("Clubs", n, f'Email "{email}" does not look like an email address.')
        club = {
            "id": slug(name, town), "name": name, "town": town, "region": region,
            "venue": text(r["Venue"]) or None, "address": text(r["Address"]),
            "contact": text(r["Contact"]) or None, "phone": text(r["Phone"]) or None, "email": email or None,
            "web": link("Clubs", n, r["Website"], "Website"),
            "acbl": link("Clubs", n, r["ACBL results link"], "ACBL results link"),
            "games": [],
        }
        if text(r["Note"]):
            club["note"] = text(r["Note"])
        if yes(r["Seasonal"]):
            club["seasonal"] = True
        if yes(r["Check before going"]):
            club["stale"] = True
        clubs.append(club)
        by_key[key] = club

    # Games
    for n, r in rows(wb, "Games", ["Club name", "Town", "Day", "Start time", "Description", "Newcomer-friendly"]):
        if not need("Games", n, r, "Club name", "Town", "Day", "Start time", "Description"):
            continue
        club = by_key.get((text(r["Club name"]).lower(), text(r["Town"]).lower()))
        if not club:
            err("Games", n, f'No club "{text(r["Club name"])}" in {text(r["Town"])} on the Clubs tab. '
                            "The name and town must match exactly.")
            continue
        day = DAY_ALIASES.get(text(r["Day"]).lower().rstrip("."))
        if not day:
            err("Games", n, f'Day "{text(r["Day"])}" must be one of {", ".join(DAYS)}.')
            continue
        try:
            time = to_time(r["Start time"])
        except Bad as e:
            err("Games", n, str(e))
            continue
        game = {"day": day, "time": time, "label": text(r["Description"])}
        if yes(r["Newcomer-friendly"]):
            game["newcomer"] = True
        club["games"].append(game)
    for c in clubs:
        if not c["games"]:
            errors.append(f'Clubs: {c["name"]} in {c["town"]} has no games on the Games tab.')
        c["games"].sort(key=lambda g: (DAYS.index(g["day"]), g["time"]))

    # Tournaments and sessions
    events = []
    for n, r in rows(wb, "Tournaments", ["Title", "Type", "Start date", "End date", "Venue", "Address",
                                         "Flyer link", "Website link", "Image"]):
        if not need("Tournaments", n, r, "Title", "Type", "Start date", "End date", "Venue", "Address"):
            continue
        try:
            start, end = to_date(r["Start date"]), to_date(r["End date"])
        except Bad as e:
            err("Tournaments", n, str(e))
            continue
        if end < start:
            err("Tournaments", n, "End date is before the start date.")
            continue
        kind = text(r["Type"])
        if kind not in EVENT_KINDS:
            err("Tournaments", n, f'Type "{kind}" must be one of: {", ".join(EVENT_KINDS)}.')
        ev = {"id": f"{start:%Y-%m}-{slug(text(r['Title']))}", "title": text(r["Title"]), "kind": kind,
              "start": start.isoformat(), "end": end.isoformat(),
              "venue": text(r["Venue"]), "address": text(r["Address"]), "sessions": []}
        for col, key in (("Flyer link", "flyer"), ("Website link", "link"), ("Image", "image")):
            v = link("Tournaments", n, r[col], col)
            if v:
                ev[key] = v
        for other in events:
            if start.isoformat() <= other["end"] and other["start"] <= end.isoformat():
                err("Tournaments", n, f'Dates overlap "{other["title"]}", so sessions could not be matched.')
        events.append(ev)
    for n, r in rows(wb, "Sessions", ["Date", "Event"]):
        if not need("Sessions", n, r, "Date", "Event"):
            continue
        try:
            day = to_date(r["Date"]).isoformat()
        except Bad as e:
            err("Sessions", n, str(e))
            continue
        ev = next((e for e in events if e["start"] <= day <= e["end"]), None)
        if not ev:
            err("Sessions", n, f"{day} is not within any tournament's dates on the Tournaments tab.")
            continue
        ev["sessions"].append({"date": day, "name": text(r["Event"])})
    events.sort(key=lambda e: e["start"])
    for e in events:
        e["sessions"].sort(key=lambda s: s["date"])

    # News
    news = []
    for n, r in rows(wb, "News", ["Month", "Headline", "Text", "Label", "Link", "Link text", "Image"]):
        if not need("News", n, r, "Month", "Headline", "Text"):
            continue
        try:
            month = to_month(r["Month"])
        except Bad as e:
            err("News", n, str(e))
            continue
        item = {"date": month, "title": text(r["Headline"]), "body": text(r["Text"])}
        href = link("News", n, r["Link"], "Link")
        if href:
            item["link"] = {"href": href, "text": text(r["Link text"]) or "More information"}
        if text(r["Image"]):
            item["image"] = link("News", n, r["Image"], "Image")
        if text(r["Label"]):
            item["tag"] = text(r["Label"])
        news.append(item)

    # Rankings
    by_month = {}
    for n, r in rows(wb, "Rankings", ["Month", "Name", "New rank"]):
        if not need("Rankings", n, r, "Month", "Name", "New rank"):
            continue
        try:
            month = to_month(r["Month"])
        except Bad as e:
            err("Rankings", n, str(e))
            continue
        by_month.setdefault(month, []).append({"name": text(r["Name"]), "rank": text(r["New rank"])})
    rankings = [{"month": m, "people": by_month[m]} for m in sorted(by_month, reverse=True)]

    # People
    officers, board, committees = [], [], {}
    for n, r in rows(wb, "People", ["Group", "Role", "Name"]):
        if not need("People", n, r, "Group", "Role"):
            continue
        group, role, name = text(r["Group"]), text(r["Role"]), text(r["Name"])
        if role.lower() != "vacant" and not name:
            err("People", n, "Name is blank. Use Role 'Vacant' for an empty position.")
            continue
        if group.lower() == "officers":
            officers.append({"role": role, "name": name})
        elif group.lower() == "board":
            board.append(name)
        else:
            c = committees.setdefault(group, {"name": group, "chair": None, "members": []})
            rl = role.lower()
            if rl == "chair":
                if c["chair"]:
                    err("People", n, f"{group} already has a chair ({c['chair']}).")
                c["chair"] = name
            elif rl == "member":
                c["members"].append(name)
            elif rl == "alternate":
                c.setdefault("alternates", []).append(name)
            elif rl == "vacant":
                c["vacant"] = True
            else:
                err("People", n, f'Role "{role}" for a committee must be Chair, Member, Alternate or Vacant.')

    if not officers:
        errors.append("People: no Officers rows.")

    # Teachers (optional tab): local teachers from ACBL's directory, shown on the Learn page.
    teachers = []
    if "Teachers" in wb.sheetnames:
        for n, r in rows(wb, "Teachers", ["Name", "Town", "Best Practices", "Teaches at", "Website"]):
            if not need("Teachers", n, r, "Name", "Town"):
                continue
            t = {"name": text(r["Name"]), "town": text(r["Town"])}
            if yes(r["Best Practices"]):
                t["bestPractices"] = True
            if text(r["Teaches at"]):
                t["teachesAt"] = text(r["Teaches at"])
            if text(r["Website"]):
                t["website"] = link("Teachers", n, r["Website"], "Website")
            profile = text(r.get("ACBL profile"))  # optional column
            if profile:
                if re.match(r"^https://my\.acbl\.org/teachers/profile/\d+/?$", profile):
                    t["profile"] = profile
                else:
                    err("Teachers", n, f'ACBL profile "{profile}" should look like https://my.acbl.org/teachers/profile/7364458')
            teachers.append(t)
        teachers.sort(key=lambda t: (t["town"].lower(), t["name"].lower()))
    return clubs, events, news, rankings, officers, board, list(committees.values()), teachers


def main():
    src = sys.argv[1]
    site_dir = Path(sys.argv[2] if len(sys.argv) > 2 else Path(__file__).resolve().parent.parent)
    try:
        wb = load_workbook(src, data_only=True)
    except Exception as e:  # noqa: BLE001 - any failure here means the download was not a spreadsheet
        print(f"Could not open the spreadsheet download ({e}). Is the sheet shared as 'Anyone with the link: Viewer'?")
        return 1
    clubs, events, news, rankings, officers, board, committees, teachers = convert(wb)
    if errors:
        print(f"The website was NOT updated. Fix these {len(errors)} problem(s) in the spreadsheet:\n")
        print("\n".join(f"  - {e}" for e in errors))
        return 1

    data = site_dir / "data"
    site = json.loads((data / "site.json").read_text())
    site.update({"news": news, "officers": officers, "board": board, "committees": committees})
    out = {"clubs.json": clubs, "events.json": events, "rankings.json": rankings, "teachers.json": teachers, "site.json": site}
    for name, obj in out.items():
        (data / name).write_text(json.dumps(obj, indent=1, ensure_ascii=False) + "\n")
    print(f"OK: {len(clubs)} clubs, {sum(len(c['games']) for c in clubs)} games, {len(events)} tournaments, "
          f"{len(news)} news items, {sum(len(m['people']) for m in rankings)} rankings, "
          f"{len(officers) + len(board)} officers and board members, {len(committees)} committees, {len(teachers)} teachers.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
