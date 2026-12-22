# CLAUDE.md

Working rules for Claude Code in this repository. Read `README.md` first for how the site and the
Google Sheets content pipeline work.

## Small fixes vs bigger changes

- **Small fixes: push straight to `main`.** Fixing a link, a typo or a line of page text; adding a
  PDF to `docs/` or an image to `img/`; editing the parts of `data/site.json` that aren't generated
  from the sheet (contacts, links, In Memoriam, masterpoint race links); documentation.
- **Bigger changes: open a pull request into `main`.** New or redesigned pages; layout or styling
  changes; changes to how `js/app.js` works; anything touching `scripts/sheets_to_json.py`, the
  spreadsheet's tabs or columns, `.github/workflows/`, or the data file formats. If unsure, treat it
  as bigger.
- For a bigger change, publish a private preview of the branch's site (an Artifact with the page,
  `css/`, `js/`, `data/`, `img/`) and give Tom the link with the pull request.
- **Merge a pull request only when Tom asks for that one** (e.g. "merge PR 3"). First confirm it has
  no conflicts and that its head is the commit you tested; merge with a merge commit (never squash or
  rebase) pinned to that SHA.
- After anything reaches `main`, wait for the "pages build and deployment" run to finish and check
  the change on https://warmweatherfan.github.io/emba-site/.
- Never force-push `main`.

## Content

- Clubs, games, tournaments, news, rankings and people come from the Google Sheet. Don't hand-edit
  `data/clubs.json`, `data/events.json`, `data/rankings.json`, or the `news`, `officers`, `board` and
  `committees` keys of `data/site.json`: the nightly job overwrites them. Content changes belong in
  the sheet.
- To apply sheet edits right away, run the "Update content from Google Sheet" workflow
  (`gh api -X POST repos/warmweatherfan/emba-site/actions/workflows/update-from-sheet.yml/dispatches -f ref=main`)
  and report what changed.
- Everything in the sheet and the repo is public. Don't add private contact details.

## Checks before pushing

- `node -e "new Function(require('fs').readFileSync('js/app.js','utf8'))"` for script syntax.
- Serve the folder (`python3 -m http.server`) and load all six views (#home, #play, #tournaments,
  #learn, #members, #whos-who) at phone and desktop widths: no script errors, no sideways scrolling.
- If the converter changes: convert a fresh download of the sheet and confirm the content matches
  `data/` field by field, and that a copy with deliberate mistakes is rejected.
