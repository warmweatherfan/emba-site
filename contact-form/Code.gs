/**
 * EMBA website contact form: receives a message from the Who's Who page and emails it to that person.
 *
 * Runs as a Google Apps Script web app owned by the EMBA Google account, so mail is sent from that
 * account. Email addresses live in a PRIVATE Google Sheet (never in the public content sheet or this
 * repository): a tab named "Contacts" with "Name" in column A and "Email" in column B, one row per
 * person, names spelled exactly as on the website. Setup steps are in README.md ("Contact form").
 *
 * Script properties (Project Settings, Script properties):
 *   CONTACT_SHEET_ID  ID of the private contacts sheet
 *   FALLBACK_EMAIL    where messages go for a name with no address on the sheet (the webmaster)
 */

var MAX_PER_HOUR = 20;        // all senders together; Gmail allows about 100 emails a day
var MAX_MESSAGE = 5000;

function doPost(e) {
  try {
    var v = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    var to = clean(v.to, 100), from = clean(v.from, 100), email = clean(v.email, 200);
    var message = String(v.message || "").trim().slice(0, MAX_MESSAGE);
    if (v.website) return reply(true);   // the hidden field was filled in: a bot. Pretend it worked.
    if (!to || !from || !message) return reply(false, "Please fill in every field.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(false, "Please check your email address.");
    if (!underLimit()) return reply(false, "The form is busy right now.");

    var props = PropertiesService.getScriptProperties();
    var fallback = props.getProperty("FALLBACK_EMAIL");
    var address = lookup(props.getProperty("CONTACT_SHEET_ID"), to);
    var body = message + "\n\n----\nFrom: " + from + " <" + email + ">\n" +
      "Sent with the contact form on the EMBA website. Reply to this email to answer " + from + " directly.";
    if (!address) {
      body = "This message is for " + to + ", who has no email address on the private contacts sheet. " +
        "Please pass it on and add their address to the sheet.\n\n" + body;
    }
    MailApp.sendEmail({
      to: address || fallback,
      replyTo: email,
      name: "EMBA website",
      subject: "EMBA website: message for " + to + " from " + from,
      body: body
    });
    return reply(true);
  } catch (err) {
    console.error(err);
    return reply(false, "");
  }
}

function lookup(sheetId, name) {
  var rows = SpreadsheetApp.openById(sheetId).getSheetByName("Contacts").getDataRange().getValues();
  var want = name.toLowerCase();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toLowerCase() === want && String(rows[i][1]).indexOf("@") > 0) return String(rows[i][1]).trim();
  }
  return "";
}

function underLimit() {
  var cache = CacheService.getScriptCache();
  var key = "sent-" + Math.floor(Date.now() / 3600000);
  var lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    var n = Number(cache.get(key) || 0);
    if (n >= MAX_PER_HOUR) return false;
    cache.put(key, String(n + 1), 3700);
    return true;
  } finally {
    lock.releaseLock();
  }
}

function clean(s, max) { return String(s || "").replace(/[\r\n]+/g, " ").trim().slice(0, max); }

function reply(ok, error) {
  return ContentService.createTextOutput(JSON.stringify(ok ? { ok: true } : { ok: false, error: error }))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Run once from the editor after setup: emails a test message for the first person on the sheet. */
function testSend() {
  var props = PropertiesService.getScriptProperties();
  var rows = SpreadsheetApp.openById(props.getProperty("CONTACT_SHEET_ID")).getSheetByName("Contacts").getDataRange().getValues();
  var out = doPost({ postData: { contents: JSON.stringify({ to: rows[1][0], from: "Contact form test", email: props.getProperty("FALLBACK_EMAIL"), message: "Test message from the EMBA website contact form setup." }) } });
  console.log(out.getContent());
}
