"""Download the EMBA content spreadsheet as .xlsx for sheets_to_json.py.

Usage: python3 scripts/download_sheet.py <sheet id> <output.xlsx>

If the GOOGLE_SERVICE_ACCOUNT environment variable holds a service account's JSON key, the sheet is
downloaded privately through the Google Drive API. The sheet must be shared with that service
account's email address (its "client_email") as a Viewer. Without the variable, the sheet is fetched
through its public link, which only works while it is shared as "Anyone with the link: Viewer".
"""
import json
import os
import sys
import urllib.error
import urllib.request

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def fail(msg):
    print(msg, file=sys.stderr)
    sys.exit(1)


def private(sheet_id, key):
    from google.auth.transport.requests import AuthorizedSession
    from google.oauth2 import service_account

    try:
        info = json.loads(key)
        creds = service_account.Credentials.from_service_account_info(
            info, scopes=["https://www.googleapis.com/auth/drive.readonly"])
    except (ValueError, KeyError) as e:
        fail(f"The GOOGLE_SERVICE_ACCOUNT secret is not a valid service account JSON key ({e}).")
    who = info.get("client_email", "the service account")
    print(f"Downloading the sheet privately as {who}.")
    from google.auth.exceptions import RefreshError
    try:
        r = AuthorizedSession(creds).get(f"https://www.googleapis.com/drive/v3/files/{sheet_id}/export",
                                         params={"mimeType": XLSX}, timeout=120)
    except RefreshError as e:
        fail(f"Google wouldn't sign in {who} ({e}). The key may have been deleted or the service account "
             "disabled: make a new key and replace the GOOGLE_SERVICE_ACCOUNT secret.")
    if r.status_code == 404:
        fail(f"Google says the sheet doesn't exist or isn't shared with {who}. "
             f"In the sheet, click Share and add {who} as a Viewer.")
    if r.status_code == 403:
        fail(f"Google refused the download (403): {r.text[:500]}\n"
             "If it mentions the Drive API, turn on the Google Drive API for the service account's project.")
    if not r.ok:
        fail(f"Download failed: HTTP {r.status_code} {r.text[:500]}")
    return r.content


def public(sheet_id):
    print("GOOGLE_SERVICE_ACCOUNT is not set, so using the sheet's public link.")
    url = f"https://docs.google.com/spreadsheets/d/{sheet_id}/export?format=xlsx"
    try:
        with urllib.request.urlopen(url, timeout=120) as r:
            body = r.read()
    except urllib.error.HTTPError:
        body = b""
    if not body.startswith(b"PK"):
        fail("The public link didn't return a spreadsheet. The sheet is probably no longer shared with "
             "'Anyone with the link', so the GOOGLE_SERVICE_ACCOUNT secret is needed.")
    return body


def main():
    sheet_id, out = sys.argv[1], sys.argv[2]
    key = os.environ.get("GOOGLE_SERVICE_ACCOUNT", "").strip()
    body = private(sheet_id, key) if key else public(sheet_id)
    if not body.startswith(b"PK"):
        fail("The download isn't an .xlsx file.")
    with open(out, "wb") as f:
        f.write(body)
    print(f"Saved {len(body):,} bytes.")


if __name__ == "__main__":
    main()
