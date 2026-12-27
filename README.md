# EMBA website

A replacement for the Eastern Massachusetts Bridge Association site on BridgeWebs
(https://www.bridgewebs.com/emba/). Plain HTML, CSS and JavaScript: no framework,
no build step, no server code. It can be hosted free on GitHub Pages, Netlify or
Cloudflare Pages.

## What's here

| Path | What it is |
|---|---|
| `index.html` | Page shell: header, navigation, footer |
| `css/site.css` | All styling, including dark mode and the "Larger text" setting |
| `js/app.js` | Renders the pages from the data files |
| `data/clubs.json` | Every club and its weekly games |
| `data/events.json` | EMBA sectionals, District 25 regionals and NABCs |
| `data/rankings.json` | New member rankings by month |
| `data/site.json` | News, officers, board, committees, contacts, links, In Memoriam PDFs, masterpoint race links |
| `data/results.json` | Past sectional results (links to ACBL Live), newest first. Not from the sheet |
| `img/` | Flyer images and photos |
| `scripts/sheets_to_json.py` | Checks the content spreadsheet and converts it to `data/*.json` |
| `docs/` | PDFs: tournament flyers and In Memoriam lists |

## Pages

- **Home**: a one-line heading ("Play Bridge in Eastern Massachusetts") under "EMBA · ACBL Unit 108 · District 25/NEBridge" (linked to nebridge.org); then three columns on computers and landscape tablets (one column on phones): Learn, Games today, and News. Games that meet one week a month (a label like "First Saturday of the month only") appear only on that day. Each game's type label (Open, Newcomer, Lesson, Supervised) opens the Play page on today, filtered to newcomer-friendly games for the non-Open types. The Learn card shows the same three steps as the Learn page, each linking on. The News column has the next regional, the next sectional and the next other event; News tab items (when there are any); and the latest month of new ranks, Advanced NABC Master and above, with a link to the rest on Members. To keep the column short it shows the first two news items and three rank lines; a "More news" button opens the rest in place. Counts come from the data. On phones the menu sits behind a Menu button.
- **Play**: filter games by day, time of day, region, town/club name, and newcomer-friendly. Each club opens a detail panel with its schedule, contact, directions and ACBL results link.
- **Tournaments**: upcoming events with sessions, "Add to Google Calendar", directions (not for NABCs, which are out of the area) and flyer links; links to results. Ends with "Tournaments beyond EMBA": the other New England units and neighboring districts from `links` in `data/site.json`.
- **Learn**: three first steps for new players (take a beginner class with a local teacher, keep learning with follow-up classes and ACBL's free lessons between them, play newcomer and supervised games), written once in `learnSteps()` in `js/app.js` and shown on both the Learn page and the home page's Learn card; and a list of newcomer-friendly games. A "Kinds of games" section explains duplicate, open and newcomer games, pairs, Swiss teams, sectionals/regionals/NABCs, masterpoints and finding a partner, and links to upcoming tournaments.
- **Learn** also lists local teachers from the sheet's optional **Teachers** tab (`data/teachers.json`), sorted by town. Each name opens the teacher's ACBL profile if the tab's optional ACBL profile column has one, otherwise an ACBL directory search for the name.
- **Members**: searchable new-rank table, Nifty 150 and Ace of Clubs links, In Memoriam, 2025 winners.
- **Who's Who**: officers, board and committees. Every name opens a contact form; the message is emailed to that person without showing their address. Ends with a short About EMBA and the webmaster contact. Old `#about` links still land here.

## Updating content

Content is edited in the **EMBA website content** Google Sheet, owned by the shared EMBA Google
account. Each night `.github/workflows/update-from-sheet.yml` downloads the sheet, runs
`scripts/sheets_to_json.py` to check it and convert it, commits any changes to `data/` and
republishes the site. To update right away: **Actions** tab, then **Update content from Google
Sheet**, then **Run workflow**.

The sheet is private: only its editors can open it. The nightly job reads it with a Google service
account (a sign-in that belongs to the job, not a person). `scripts/download_sheet.py` uses the
account's JSON key from the repository secret `GOOGLE_SERVICE_ACCOUNT`, and the sheet is shared with
the account's email address as a Viewer. To set it up again, signed in as the EMBA Google account:

1. In Google Cloud Console, create a project, turn on the **Google Drive API**, create a service
   account (no roles needed), and add a JSON key to it.
2. In GitHub: **Settings**, **Secrets and variables**, **Actions**, **New repository secret**, named
   `GOOGLE_SERVICE_ACCOUNT`, with the whole JSON file as its value. Then delete the downloaded file.
3. Share the sheet with the service account's email (it ends in `iam.gserviceaccount.com`) as a Viewer.

Without the secret, the job falls back to the sheet's public link, which only works if the sheet is
shared as "Anyone with the link".

If the sheet has a problem (a blank required cell, a misspelled day, a game whose club isn't on the
Clubs tab), the run fails, the site keeps its previous content, and GitHub emails a report that names
the tab and row to fix.

| Sheet tab | Becomes |
|---|---|
| Clubs, Games | `data/clubs.json` |
| Tournaments, Sessions | `data/events.json` |
| Rankings | `data/rankings.json` |
| News, People | `news`, `officers`, `board`, `committees` in `data/site.json` |

**Don't hand-edit those files or keys:** the next nightly run overwrites them from the sheet. The rest
of `data/site.json` (contacts, useful links (split across Play, Tournaments and Who's Who), In Memoriam PDFs, masterpoint race links) changes rarely
and is still edited in the file.

## Contact form

Names on the Who's Who page open a form. The site sends the message to a Google Apps Script web app
(`contact-form/Code.gs`) owned by the EMBA Google account, which looks the name up in a **private**
contacts sheet and emails the message from the EMBA account, with Reply-To set to the sender. The
addresses are never on the website, in the public content sheet or in this repository. A name with no
address on the private sheet goes to the fallback address (the webmaster) to pass on. The script
ignores bots that fill in a hidden field and sends at most 20 messages an hour.

Until `contacts.form` in `data/site.json` holds the web app's URL, the form instead asks visitors to
email the webmaster.

Setup, signed in as the EMBA Google account:

1. Create a Google Sheet (not shared with anyone), named for example "EMBA contact list". Rename its tab
   to `Contacts` and put `Name` in A1 and `Email` in B1, then one row per person, with names spelled
   exactly as on the website.
2. Open https://script.google.com, start a new project, and paste in `contact-form/Code.gs`.
3. **Project Settings**, **Script properties**: add `CONTACT_SHEET_ID` (the ID from the contacts sheet's
   address) and `FALLBACK_EMAIL` (the webmaster address).
4. Select `testSend` and click **Run**. Approve the permissions it asks for. Check that the first
   person on the sheet got the test email.
5. **Deploy**, **New deployment**, type **Web app**: Execute as **Me**, Who has access **Anyone**.
   Copy the web app URL (it ends in `/exec`) into `contacts.form` in `data/site.json`.

After editing `Code.gs`, use **Deploy**, **Manage deployments**, edit, **New version**, so the URL
stays the same.

## Past results

`data/results.json` lists every EMBA sectional since October 2021, copied from the old BridgeWebs
Results Calendar in December 2026. Almost every link goes to ACBL Live; the few result and hand-record
PDFs that only lived on BridgeWebs are in `docs/results/`. The nightly sheet job doesn't touch this
file. After a sectional, add an entry at the top: the title, start and end dates, the tournament's
ACBL Live page (`https://live.acbl.org/events/<tournament number>`), and, for each day, the game links.
If the file is missing or broken, the rest of the site still loads; only Past results is hidden.

To add a PDF (a flyer, a new In Memoriam list), either put it in `docs/` with a lowercase, hyphenated
name such as `in-memoriam-2026.pdf` and link it as `docs/in-memoriam-2026.pdf`, or paste a link to a
Google Drive file shared as "Anyone with the link" into the sheet.

To check a downloaded copy of the sheet locally (File, Download, Microsoft Excel):

```sh
pip install openpyxl
python3 scripts/sheets_to_json.py ~/Downloads/content.xlsx
```

## Run locally

The pages load JSON with `fetch`, so open them through a local server, not by double-clicking:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Known gaps carried over from the old site

- The Dennis 499er listing still shows 2023 dates; it's flagged "Check before going".
- Several clubs have no listed phone or contact; New England Chinese Bridge has no contact at all.
- The Education Resources page on BridgeWebs had questions but no working links; the Learn page replaces it.
- Session start times aren't on the BridgeWebs calendar, so the Tournaments page points to each flyer for times.
