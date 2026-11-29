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
| `js/app.js` | Renders the pages from the data files. You shouldn't need to edit it to update content |
| `data/clubs.json` | Every club and its weekly games |
| `data/events.json` | Sectionals and regionals |
| `data/rankings.json` | New member rankings by month |
| `data/site.json` | News, officers, board, committees, contacts, links, In Memoriam PDFs, masterpoint race links |
| `img/` | Flyer images and photos |
| `docs/` | PDFs: tournament flyers and In Memoriam lists |

## Pages

- **Home**: today's games (by weekday), a countdown to the next tournament, news.
- **Play**: filter games by day, time of day, region, town/club name, and newcomer-friendly. Each club opens a detail panel with its schedule, contact, directions and ACBL results link.
- **Tournaments**: upcoming events with sessions, "Add to Google Calendar", directions and flyer links; links to results.
- **Learn**: a three-step path for new players and a list of newcomer-friendly games.
- **Members**: searchable new-rank table, Nifty 150 and Ace of Clubs links, In Memoriam, 2025 winners.
- **About**: officers, board, committees, contacts, useful links.

## Updating content

Edit the JSON file and commit. Examples:

Add a game to a club (`data/clubs.json`). Times are 24-hour `HH:MM`; days are `Mon`..`Sun`.
Mark games limited to newer players with `"newcomer": true`.

```json
{ "day": "Thu", "time": "09:30", "label": "Novice game with a short lesson", "newcomer": true }
```

Add a tournament (`data/events.json`). Events disappear from the site automatically the day after `end`.

```json
{
  "id": "2028-02-sectional", "title": "February Sectional", "kind": "EMBA Sectional",
  "start": "2028-02-26", "end": "2028-02-27",
  "venue": "Armenian Cultural Center", "address": "47 Nichols Ave, Watertown, MA 02472",
  "sessions": [ { "date": "2028-02-26", "name": "Silver Point Pairs" } ],
  "flyer": "https://example.org/flyer.pdf"
}
```

To add a PDF (a flyer, a new In Memoriam list), put it in `docs/` with a lowercase,
hyphenated name such as `in-memoriam-2026.pdf`, then link it from the data file as
`"docs/in-memoriam-2026.pdf"`.

Club flags: `"seasonal": true` shows a Seasonal badge; `"stale": true` shows "Check before going"
and hides the club from the home page; `"note"` shows a line of extra detail.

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
- The "Older EMBA results archive" link still points to bridgewebs.com. It will break when the
  BridgeWebs site is retired; results since then are on ACBL Live.
- Session start times aren't on the BridgeWebs calendar, so the Tournaments page points to each flyer for times.
