/* EMBA site. All content lives in /data/*.json; this script only renders it. */
(function () {
  "use strict";

  var DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  var DAY_NAMES = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var REGIONS = ["Greater Boston", "MetroWest", "North Shore", "South Shore", "Cape & Islands"];
  var LM_RANKS = /Life Master|Grand Life Master/;
  // ACBL ranks, highest first (Gold Life Master, 2500 points, is above Ruby, 1500).
  var RANK_ORDER = ["Grand Life Master", "Platinum Life Master", "Emerald Life Master", "Diamond Life Master", "Sapphire Life Master",
    "Gold Life Master", "Ruby Life Master", "Silver Life Master", "Bronze Life Master", "Life Master", "Advanced NABC Master",
    "NABC Master", "Regional Master", "Sectional Master", "Club Master", "Junior Master"];
  /* Badge style for a rank: brass for Gold Life Master and above, a neutral chip for every other rank. */
  function rankOrder(r) { var i = RANK_ORDER.indexOf(r); return i === -1 ? RANK_ORDER.length : i; }
  function rankTier(r) { return rankOrder(r) <= RANK_ORDER.indexOf("Gold Life Master") ? "r-top" : "r-std"; }

  var data = null;
  var view = document.getElementById("view");
  var dialog = document.getElementById("club-dialog");

  var play = { day: todayKey(), region: "All", when: "any", newcomer: false, q: "" };
  var rank = { q: "", month: "all" };

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function todayKey() { return DAYS[(new Date().getDay() + 6) % 7]; }
  function parseDate(iso) { var p = iso.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2] || 1); }
  function startOfToday() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function daysUntil(iso) { return Math.round((parseDate(iso) - startOfToday()) / 86400000); }
  function fmtTime(t) {
    var p = t.split(":").map(Number), h = p[0], m = p[1];
    var suffix = h >= 12 ? "pm" : "am";
    var hh = h % 12 === 0 ? 12 : h % 12;
    return hh + ":" + String(m).padStart(2, "0") + " " + suffix;
  }
  function timeBand(t) { var h = Number(t.split(":")[0]); return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"; }
  function fmtShort(iso) { var d = parseDate(iso); return DAY_NAMES[DAYS[(d.getDay() + 6) % 7]].slice(0, 3) + " " + MONTHS[d.getMonth()].slice(0, 3) + " " + d.getDate(); }
  function fmtMonth(ym) { var p = ym.split("-").map(Number); return MONTHS[p[1] - 1] + " " + p[0]; }
  function fmtRange(ev) {
    var a = parseDate(ev.start), b = parseDate(ev.end);
    var ma = MONTHS[a.getMonth()], mb = MONTHS[b.getMonth()];
    if (ev.start === ev.end) return ma + " " + a.getDate() + ", " + a.getFullYear();
    if (a.getMonth() === b.getMonth()) return ma + " " + a.getDate() + "–" + b.getDate() + ", " + a.getFullYear();
    return ma + " " + a.getDate() + " – " + mb + " " + b.getDate() + ", " + b.getFullYear();
  }
  function mapsUrl(addr) { return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(addr); }
  function gcalUrl(ev) {
    var end = parseDate(ev.end); end.setDate(end.getDate() + 1);
    var ymd = function (d) { return d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0"); };
    var details = ev.sessions.length ? ev.sessions.map(function (s) { return fmtShort(s.date) + ": " + s.name; }).join("\n") : ev.kind;
    return "https://calendar.google.com/calendar/render?action=TEMPLATE" +
      "&text=" + encodeURIComponent("EMBA: " + ev.title) +
      "&dates=" + ymd(parseDate(ev.start)) + "/" + ymd(end) +
      "&location=" + encodeURIComponent(ev.address) +
      "&details=" + encodeURIComponent(details);
  }
  function ext(href, text, cls) { return '<a href="' + esc(href) + '" target="_blank" rel="noopener"' + (cls ? ' class="' + cls + '"' : "") + ">" + text + "</a>"; }
  // Useful links (data/site.json "links"): a group rendered as a list, and one link looked up by its text.
  function linkGroupHtml(g) {
    return '<div><h3 style="margin-bottom:4px">' + esc(g.group) + '</h3><ul class="link-list">' + g.items.map(function (l) { return "<li>" + ext(l.href, esc(l.text)) + "</li>"; }).join("") + "</ul></div>";
  }
  function siteLink(re) {
    var hit = null;
    data.site.links.forEach(function (g) { g.items.forEach(function (l) { if (!hit && re.test(l.text)) hit = l; }); });
    return hit;
  }
  function upcoming() { return data.events.filter(function (e) { return daysUntil(e.end) >= 0; }); }
  function allGames() {
    var out = [];
    data.clubs.forEach(function (c) { c.games.forEach(function (g) { out.push({ club: c, game: g }); }); });
    return out.sort(function (a, b) { return a.game.time.localeCompare(b.game.time); });
  }
  function storage(key, val) {
    try { if (val === undefined) return localStorage.getItem(key); localStorage.setItem(key, val); } catch (e) { return null; }
  }

  /* ---------- home ---------- */
  var NUM_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
  function numWord(n) { return NUM_WORDS[n] || String(n); }
  // Short type for a game's pill on the home page; the full description is on the Play page.
  function gameType(g) {
    if (/lesson|novice/i.test(g.label)) return "Lesson";
    if (/supervised/i.test(g.label)) return "Supervised";
    if (g.newcomer) return "Newcomer";
    return "Open";
  }
  var EVENT_LABEL = { "Regional": "Next regional &middot; Gold points", "EMBA Sectional": "Next sectional &middot; Silver points",
    "NABC": "Next NABC &middot; Platinum points", "Other": "Coming up" };

  var scrollAfterRoute = null; // set by a link that should open a page at a particular section (data-then)

  // The three first steps for new players, shown on the home page's Learn card and on the Learn page.
  // Written once here so the two can't drift apart. "home" is the short line for the card, "page" the fuller text;
  // the card links to "homeLink" if set, else the first of "links".
  function learnSteps() {
    var nc = allGames().filter(function (x) { return x.game.newcomer && !x.club.stale; }).length;
    var teacher = data.teachers.length ? [{ text: "Find a teacher near you", href: "#learn", then: "local-teachers" }] : [];
    var teacherTitle = data.teachers.length ? { href: "#learn", then: "local-teachers" } : { href: "#learn" };
    return [
      { title: "Take a beginner class", home: "Local teachers and clubs run beginner courses. No experience needed.",
        page: "Local teachers and clubs run beginner courses, usually six to eight weeks, with no experience needed. ACBL-accredited teachers across the unit teach at clubs, libraries and senior centers.",
        titleLink: teacherTitle,
        links: teacher.concat([{ text: "Search ACBL&rsquo;s teacher directory", href: "https://my.acbl.org/teachers/directory", ext: true }]) },
      { title: "Keep learning", home: "Follow-up classes and practice sessions build on your course, and ACBL&rsquo;s free videos help between classes.",
        homeLink: { text: "ACBL lessons and videos", href: "https://www.acbl.org/learn/", ext: true },
        page: "Follow-up classes and practice sessions build on what you learned. Between classes, ACBL&rsquo;s free lessons and short videos are a good way to review.",
        titleLink: teacherTitle,
        links: teacher.concat([{ text: "ACBL lessons and videos", href: "https://www.acbl.org/learn/", ext: true }]) },
      { title: "Play your first games", home: numWord(nc) + " newcomer-friendly game" + (nc === 1 ? "" : "s") + " every week, some with a short lesson first.",
        page: "499er, novice and supervised games are limited to newer players, and a director or teacher is on hand to help. Some include a short lesson before play.",
        titleLink: { href: "#play", newcomer: true },
        links: [{ text: "See newcomer games", href: "#play", newcomer: true }] }
    ];
  }
  function stepLink(l, cls, inner) {
    if (l.ext) return ext(l.href, inner || l.text, cls);
    return '<a' + (cls ? ' class="' + cls + '"' : "") + ' href="' + l.href + '"' + (l.then ? ' data-then="' + l.then + '"' : "") +
      (l.newcomer ? ' data-newcomer="1"' : "") + ">" + (inner || l.text) + "</a>";
  }
  // A game whose label says it meets on one week of the month ("First Saturday of the month only")
  // plays only on that week; every other game plays every week.
  var NTH = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5 };
  function playsOn(game, date) {
    var m = /\b(first|second|third|fourth|fifth|last)\s+\w+\s+of\s+(the|each|every)\s+month/i.exec(game.label || "");
    if (!m) return true;
    var w = m[1].toLowerCase();
    if (w === "last") return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 7).getMonth() !== date.getMonth();
    return Math.ceil(date.getDate() / 7) === NTH[w];
  }
  function renderHome() {
    var tk = todayKey(), now = new Date();
    var today = allGames().filter(function (x) { return x.game.day === tk && !x.club.stale && playsOn(x.game, now); });
    var nc = allGames().filter(function (x) { return x.game.newcomer && !x.club.stale; });
    var SHOW = 5;

    // Coming up: the next regional and next sectional, then the next event of any kind not already shown.
    var ahead = upcoming();
    var coming = ["Regional", "EMBA Sectional"].map(function (k) { return ahead.filter(function (e) { return e.kind === k; })[0]; }).filter(Boolean);
    var third = ahead.filter(function (e) { return coming.indexOf(e) === -1; })[0];
    if (third) coming.push(third);

    var todayList = today.length ? today.slice(0, SHOW).map(function (x) {
      var type = gameType(x.game);
      return '<li><span class="t">' + fmtTime(x.game.time) + '</span><span class="c"><strong>' + esc(x.club.name) + "</strong>" +
        '<span class="muted">' + esc(x.club.town) + '</span></span><a class="pill' + (type === "Lesson" ? " lesson" : "") + '" href="#play" data-day="' + tk + '"' + (type === "Open" ? "" : ' data-newcomer="1"') +
        ' title="See today&rsquo;s ' + (type === "Open" ? "" : "newcomer-friendly ") + 'games on Play">' + type + "</a></li>";
    }).join("") : '<li class="none">No club games are listed for today. Try tomorrow, or play online on Bridge Base Online.</li>';
    var more = today.length - SHOW;

    var comingHtml = coming.map(function (e) {
      return '<a class="ev" href="#tournaments"><span class="eyebrow">' + EVENT_LABEL[e.kind] + "</span><strong>" + esc(e.title) + "</strong>" +
        '<span class="muted">' + fmtRange(e) + " &middot; " + esc(e.venue) + "</span></a>";
    }).join("");

    // The News column shows the first few items; "More news" opens the rest in place.
    var NEWS_SHOW = 2, RANKS_SHOW = 3;
    var news = data.site.news.slice(0, 5);
    var newsHtml = news.length ? '<ul class="news-rows">' +
      news.map(function (n, i) {
        return "<li" + (i >= NEWS_SHOW ? ' class="extra"' : "") + '><span class="eyebrow">' + fmtMonth(n.date) + "</span><strong>" + esc(n.title) + "</strong><span>" + esc(n.body) + "</span>" +
          (n.image ? '<img src="' + esc(n.image) + '" alt="' + esc(n.title) + '" loading="lazy">' : "") +
          (n.link ? ext(n.link.href, esc(n.link.text)) : "") + "</li>";
      }).join("") + "</ul>" : "";

    var ranksHtml = newRanksHtml(RANKS_SHOW);
    var hidden = Math.max(0, news.length - NEWS_SHOW) + (ranksHtml.indexOf('class="extra"') !== -1 ? 1 : 0);

    view.innerHTML =
      '<section class="hero2">' +
        '<span class="eyebrow">EMBA &middot; ACBL Unit 108 &middot; ' + ext("https://nebridge.org/", "District 25/NEBridge") + "</span>" +
        "<h1>Play Bridge in Eastern Massachusetts</h1>" +
      "</section>" +
      '<div class="home-row">' +
        '<section class="hcard learn-card" aria-labelledby="h-learn">' +
          '<h2 id="h-learn"><span class="s" aria-hidden="true">&#9829;</span>Learn bridge</h2>' +
          "<p>New to bridge, or coming back to it? Start with these three steps.</p>" +
          '<ol class="lsteps">' + learnSteps().map(function (st, i) {
            return '<li><span class="num" aria-hidden="true">' + (i + 1) + "</span><span>" + stepLink(st.titleLink, "", "<strong>" + st.title + "</strong>") +
              st.home + " " + stepLink(st.homeLink || st.links[0], "", (st.homeLink || st.links[0]).text + " &rarr;") + "</span></li>";
          }).join("") +
          "</ol>" +
          '<a class="btn heart" href="#learn">How to get started</a>' +
        "</section>" +
        '<section class="hcard games-card" aria-labelledby="h-games">' +
          '<div class="hcard-head"><h2 id="h-games"><span class="s" aria-hidden="true">&#9827;</span>Games today</h2>' +
            '<span class="muted">' + DAY_NAMES[tk] + ", " + MONTHS[now.getMonth()] + " " + now.getDate() + "</span></div>" +
          '<ol class="game-rows">' + todayList + "</ol>" +
          '<div class="hcard-foot">' + (more > 0 ? '<a href="#play">' + more + " more game" + (more === 1 ? "" : "s") + " today &rarr;</a>" : "<span></span>") +
            '<a class="btn ghost sm" href="#play">Full weekly schedule</a></div>' +
        "</section>" +
      '<section class="hcard news-col collapsed" id="news-col" aria-labelledby="h-news">' +
        '<h2 id="h-news"><span class="s" aria-hidden="true">&#9830;</span>News</h2>' +
        (coming.length ? '<div class="ev-row" style="--n:' + coming.length + '">' + comingHtml + "</div>" : "") +
        newsHtml + ranksHtml +
        '<div class="hcard-foot">' + (hidden ? '<button class="btn ghost sm" type="button" id="more-news" aria-expanded="false" aria-controls="news-col">More news</button>' : "") +
          '<a class="btn ghost sm" href="#tournaments">Tournaments &amp; results</a></div>' +
      "</section>" +
      "</div>";
    var moreBtn = document.getElementById("more-news");
    if (moreBtn) moreBtn.addEventListener("click", function () {
      var col = document.getElementById("news-col"), open = col.classList.toggle("collapsed") === false;
      moreBtn.setAttribute("aria-expanded", String(open));
      moreBtn.textContent = open ? "Less news" : "More news";
    });
  }

  // New ranks for the News column: the latest month, Advanced NABC Master and above; the rest are on the Members page.
  function newRanksHtml(show) {
    var latest = data.rankings.slice().sort(function (a, b) { return b.month.localeCompare(a.month); })[0];
    if (!latest || !latest.people.length) return "";
    var groups = {};
    latest.people.forEach(function (p) { (groups[p.rank] = groups[p.rank] || []).push(p.name); });
    var cut = rankOrder("Advanced NABC Master");
    var ranks = Object.keys(groups).filter(function (r) { return rankOrder(r) <= cut; }).sort(function (a, b) { return rankOrder(a) - rankOrder(b); });
    var n = latest.people.length;
    return '<div class="new-ranks"><span class="eyebrow">New ranks &middot; ' + fmtMonth(latest.month) + "</span>" +
      "<strong>Congratulations to " + n + " player" + (n === 1 ? "" : "s") + "</strong>" +
      (ranks.length ? '<ul class="rank-lines">' + ranks.map(function (r, i) {
        return "<li" + (i >= show ? ' class="extra"' : "") + '><span class="rank ' + rankTier(r) + '">' + esc(r) + "</span> " + esc(groups[r].join(", ")) + "</li>";
      }).join("") + "</ul>" : "") +
      '<a href="#members">See all ' + n + " &rarr;</a></div>";
  }

  /* ---------- play ---------- */
  function renderPlay() {
    var tk = todayKey();
    var dayChips = '<button class="chip" type="button" data-day="All" aria-pressed="' + (play.day === "All") + '">Any day</button>' +
      DAYS.map(function (d) {
        return '<button class="chip" type="button" data-day="' + d + '" aria-pressed="' + (play.day === d) + '">' + d + (d === tk ? '<span class="today-dot" title="Today"></span>' : "") + "</button>";
      }).join("");
    var whenChips = [["any", "Any time"], ["morning", "Morning"], ["afternoon", "Afternoon"], ["evening", "Evening"]].map(function (w) {
      return '<button class="chip" type="button" data-when="' + w[0] + '" aria-pressed="' + (play.when === w[0]) + '">' + w[1] + "</button>";
    }).join("");
    var regionOpts = ["All"].concat(REGIONS).map(function (r) {
      return '<option value="' + esc(r) + '"' + (play.region === r ? " selected" : "") + ">" + (r === "All" ? "All regions" : esc(r)) + "</option>";
    }).join("");

    view.innerHTML =
      '<header class="page-head"><span class="eyebrow">&#9827; Play</span><h1>Find a game</h1>' +
      "<p>Every ACBL-sanctioned club game in the unit. Pick a day to see games in start-time order, or choose Any day for the weekly grid.</p></header>" +
      '<section class="filters" aria-label="Filters">' +
        '<div class="filter-row"><span id="lbl-day">Day</span><div class="chips" role="group" aria-labelledby="lbl-day">' + dayChips + "</div></div>" +
        '<div class="filter-row"><span id="lbl-when">Time</span><div class="chips" role="group" aria-labelledby="lbl-when">' + whenChips + "</div></div>" +
        '<div class="filter-row"><label for="f-region">Region</label><select id="f-region">' + regionOpts + "</select></div>" +
        '<div class="filter-row"><label for="f-q">Search</label><input id="f-q" type="search" placeholder="Town or club name" value="' + esc(play.q) + '"></div>' +
        '<div class="filter-row"><span>Level</span><label class="check"><input id="f-new" type="checkbox"' + (play.newcomer ? " checked" : "") + "> Newcomer-friendly only (499er, novice, lessons, relaxed)</label></div>" +
      "</section>" +
      '<section class="section" aria-live="polite"><div class="section-head"><h2 id="play-h"></h2><span class="result-count" id="play-count"></span></div><div id="play-results"></div></section>' +
      (siteLink(/Bridge Base/) ? '<section class="section play-online"><h2>Play online</h2><p>No game nearby, or prefer to play from home? ' +
        ext(siteLink(/Bridge Base/).href, "Bridge Base Online") + " has ACBL-sanctioned online games and casual tables at any hour.</p></section>" : "") +
      '<p class="muted">Club details change. Something out of date? Email ' + esc(data.site.contacts.webmaster.name) + ", our webmaster, at <strong>" +
        esc(data.site.contacts.webmaster.email) + "</strong>.</p>";

    view.querySelectorAll("[data-day]").forEach(function (b) { b.addEventListener("click", function () { play.day = b.dataset.day; renderPlay(); }); });
    view.querySelectorAll("[data-when]").forEach(function (b) { b.addEventListener("click", function () { play.when = b.dataset.when; renderPlay(); }); });
    document.getElementById("f-region").addEventListener("change", function (e) { play.region = e.target.value; drawPlayResults(); });
    document.getElementById("f-new").addEventListener("change", function (e) { play.newcomer = e.target.checked; drawPlayResults(); });
    document.getElementById("f-q").addEventListener("input", function (e) { play.q = e.target.value; drawPlayResults(); });
    drawPlayResults();
  }
  function gameMatches(x) {
    var q = play.q.trim().toLowerCase();
    if (play.day !== "All" && x.game.day !== play.day) return false;
    if (play.when !== "any" && timeBand(x.game.time) !== play.when) return false;
    if (play.region !== "All" && x.club.region !== play.region) return false;
    if (play.newcomer && !x.game.newcomer) return false;
    if (q && (x.club.name + " " + x.club.town + " " + (x.club.venue || "")).toLowerCase().indexOf(q) === -1) return false;
    return true;
  }
  function drawPlayResults() {
    var games = allGames().filter(gameMatches);
    var out = document.getElementById("play-results");
    var h = document.getElementById("play-h"), count = document.getElementById("play-count");
    if (play.day !== "All") {
      h.textContent = DAY_NAMES[play.day] + " games";
      count.textContent = games.length + (games.length === 1 ? " game" : " games");
      out.innerHTML = games.length ? '<div class="games">' + games.map(gameCard).join("") + "</div>" : emptyState();
    } else {
      var ids = {}; games.forEach(function (x) { ids[x.club.id] = true; });
      var clubs = data.clubs.filter(function (c) { return ids[c.id]; });
      h.textContent = "Weekly schedule";
      count.textContent = clubs.length + (clubs.length === 1 ? " club" : " clubs");
      out.innerHTML = clubs.length ? clubTable(clubs, games) : emptyState();
    }
    out.querySelectorAll("[data-club]").forEach(function (b) { b.addEventListener("click", function () { openClub(b.dataset.club); }); });
  }
  function emptyState() { return '<div class="empty">No games match these filters. Try another day, or clear the search.</div>'; }
  function gameCard(x) {
    var c = x.club, g = x.game;
    var badges = (g.newcomer ? '<span class="badge new">Newcomer-friendly</span>' : "") + (c.seasonal ? '<span class="badge">Seasonal</span>' : "") + (c.stale ? '<span class="badge warn">Check before going</span>' : "");
    return '<article class="game"><div class="time">' + fmtTime(g.time) + "<small>" + timeBand(g.time) + '</small></div><div class="body"><h3>' + esc(c.name) + badges + "</h3>" +
      "<div>" + esc(g.label) + '</div><div class="meta">' + esc(c.town) + " &middot; " + esc(c.venue ? c.venue + ", " : "") + esc(c.address) + "</div>" +
      (c.note ? '<div class="meta">' + esc(c.note) + "</div>" : "") + "</div>" +
      '<div class="actions"><button class="btn sm" type="button" data-club="' + esc(c.id) + '">Club details</button>' + ext(mapsUrl(c.address), "Directions", "btn ghost sm") + "</div></article>";
  }
  function clubTable(clubs, games) {
    var rows = clubs.map(function (c) {
      var days = {}; games.forEach(function (x) { if (x.club.id === c.id) days[x.game.day] = true; });
      return '<tr><td class="name"><button class="link" type="button" data-club="' + esc(c.id) + '">' + esc(c.name) + "</button>" +
        (c.stale ? ' <span class="badge warn">Check</span>' : "") + (c.seasonal ? ' <span class="badge">Seasonal</span>' : "") +
        "</td><td>" + esc(c.town) + '<div class="muted" style="font-size:.85rem">' + esc(c.region) + "</div></td>" +
        DAYS.map(function (d) { return '<td class="d">' + (days[d] ? '<span class="pip" title="' + DAY_NAMES[d] + '"></span><span class="skip">' + DAY_NAMES[d] + "</span>" : '<span class="pip off" aria-hidden="true"></span>') + "</td>"; }).join("") + "</tr>";
    }).join("");
    return '<div class="club-table-wrap"><table class="club-table"><thead><tr><th>Club</th><th>Town</th>' +
      DAYS.map(function (d) { return '<th class="d">' + d.charAt(0) + "</th>"; }).join("") + "</tr></thead><tbody>" + rows + "</tbody></table></div>";
  }
  function openClub(id) {
    var c = data.clubs.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    var sched = DAYS.map(function (d) { return c.games.filter(function (g) { return g.day === d; }); })
      .reduce(function (a, b) { return a.concat(b); }, [])
      .map(function (g) { return '<li><span class="dy">' + g.day + '</span><span class="t">' + fmtTime(g.time) + "</span><span>" + esc(g.label) + "</span></li>"; }).join("");
    var kv = "";
    if (c.venue) kv += "<dt>Venue</dt><dd>" + esc(c.venue) + "</dd>";
    kv += "<dt>Address</dt><dd>" + esc(c.address) + "</dd>";
    if (c.contact) kv += "<dt>Contact</dt><dd>" + esc(c.contact) + "</dd>";
    if (c.phone) kv += '<dt>Phone</dt><dd><a href="tel:' + esc(c.phone.replace(/\D/g, "")) + '">' + esc(c.phone) + "</a></dd>";
    if (c.email) kv += '<dt>Email</dt><dd><a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a><button class="copy" type="button" data-copy="' + esc(c.email) + '">Copy</button></dd>';
    dialog.innerHTML = '<div class="dialog-inner"><div class="dialog-top"><div><span class="eyebrow">' + esc(c.town) + " &middot; " + esc(c.region) +
      '</span><h2 id="club-dialog-title">' + esc(c.name) + '</h2></div><button class="close" type="button" aria-label="Close">&times;</button></div>' +
      (c.note ? '<p class="callout" style="padding:12px 16px">' + esc(c.note) + "</p>" : "") +
      "<div><h3 style=\"margin-bottom:8px\">Weekly games</h3><ul class=\"schedule\">" + sched + "</ul></div>" +
      '<dl class="kv">' + kv + "</dl>" +
      '<div class="btn-row">' + ext(mapsUrl(c.address), "Directions", "btn") + (c.web ? ext(c.web, "Club website", "btn ghost") : "") +
      (c.acbl ? ext(c.acbl, "Results on ACBL", "btn ghost") : "") + "</div></div>";
    dialog.querySelector(".close").addEventListener("click", function () { dialog.close(); });
    dialog.querySelectorAll("[data-copy]").forEach(function (b) {
      b.addEventListener("click", function () {
        var done = function () { b.textContent = "Copied"; };
        if (navigator.clipboard) navigator.clipboard.writeText(b.dataset.copy).then(done, function () { selectText(b.previousElementSibling); });
        else selectText(b.previousElementSibling);
      });
    });
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute("open", "");
  }
  function selectText(el) { var r = document.createRange(); r.selectNodeContents(el); var s = getSelection(); s.removeAllRanges(); s.addRange(r); }
  dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close(); });

  /* ---------- tournaments ---------- */
  function renderTournaments() {
    var list = upcoming();
    var events = list.map(function (ev, i) {
      var d = parseDate(ev.start);
      var silver = ev.sessions.some(function (s) { return /Silver/.test(s.name); });
      var sessions = ev.sessions.length ? '<ul class="sessions">' + ev.sessions.map(function (s) {
        return '<li><span class="dt">' + fmtShort(s.date) + "</span><span>" + esc(s.name) + "</span></li>";
      }).join("") + "</ul>" : "<p>" + (ev.kind === "NABC" ? "North American Bridge Championships: national events plus side games for every level. See the ACBL site for the schedule." :
        ev.kind === "Regional" ? "Pairs and team events all week. See the District 25 site for the schedule." : "See the event website for the schedule.") + "</p>";
      return '<article class="event' + (i === 0 ? " featured" : "") + '"><div class="datebox"><span class="m">' + MONTHS[d.getMonth()].slice(0, 3) +
        '</span><span class="d">' + d.getDate() + (ev.end !== ev.start ? "–" + parseDate(ev.end).getDate() : "") + '</span><span class="y">' + d.getFullYear() + "</span></div>" +
        '<div class="body"><div class="title-row"><h3>' + esc(ev.title) + '</h3><span class="badge">' + esc(ev.kind) + "</span>" +
        (silver ? '<span class="badge silver">Silver points</span>' : "") + (ev.kind === "Regional" ? '<span class="badge gold">Gold points</span>' : "") + (ev.kind === "NABC" ? '<span class="badge gold">Platinum and gold points</span>' : "") + "</div>" +
        '<div class="muted">' + fmtRange(ev) + " &middot; " + esc(ev.venue) + (ev.venue !== ev.address ? ", " + esc(ev.address) : "") + "</div>" + sessions +
        '<div class="btn-row">' + ext(gcalUrl(ev), "Add to Google Calendar", "btn sm") + (ev.kind === "NABC" ? "" : ext(mapsUrl(ev.address), "Directions", "btn ghost sm")) +
        (ev.flyer ? ext(ev.flyer, "Flyer and session times (PDF)", "btn ghost sm") : "") + (ev.link ? ext(ev.link, ev.kind === "NABC" ? "ACBL website" : ev.kind === "Regional" ? "District 25 website" : "Event website", "btn ghost sm") : "") +
        "</div></div></article>";
    }).join("");
    var media = list.filter(function (e) { return e.image; }).slice(0, 2).map(function (e) {
      return '<figure><img src="' + esc(e.image) + '" alt="Flyer for the ' + esc(e.title) + '" loading="lazy"><figcaption>' + esc(e.title) + ", " + fmtRange(e) + "</figcaption></figure>";
    }).join("");

    view.innerHTML =
      '<header class="page-head"><span class="eyebrow"><span class="suit-red">&#9830;</span> Tournaments</span><h1>Tournaments</h1>' +
      "<p>EMBA runs a sectional about every two months, most at the Armenian Cultural Center in Watertown. Sectionals award silver points; District 25 regionals award gold and red.</p></header>" +
      '<section class="section"><div class="events">' + (events || '<div class="empty">No tournaments are scheduled yet.</div>') + "</div></section>" +
      (media ? '<section class="section"><h2>Flyers</h2><div class="event-media">' + media + "</div></section>" : "") +
      '<section class="section two-col"><div class="section"><h2>Results</h2><p>Sectional and regional results are posted to ACBL Live within hours of each session. Club game results are on each club\'s ACBL page, linked from <a href="#play">Find a game</a>.</p>' +
        (data.results.length ? "<p>Results for every EMBA sectional since " + MONTHS[parseDate(data.results[data.results.length - 1].start).getMonth()] + " " +
          parseDate(data.results[data.results.length - 1].start).getFullYear() + " are under Past results, below.</p>" : "") +
        '<ul class="link-list">' + "<li>" + ext("https://live.acbl.org/", "ACBL Live tournament results") + "</li></ul></div>" +
        '<div class="section"><h2>More tournaments</h2><ul class="link-list"><li>' + ext("https://nebridge.org/calendar/", "District 25 tournament calendar") +
        "</li><li>" + ext("https://tournaments.acbl.org/", "ACBL tournament master schedule") + "</li></ul></div></section>" +
      pastResults() + beyondEmba();
  }

  /* Other units and districts, for players looking for tournaments outside EMBA (everything in "links" except the
     Bridge organizations group, whose links appear on the Play and Who's Who pages). */
  function beyondEmba() {
    var groups = data.site.links.filter(function (g) { return g.group !== "Bridge organizations"; });
    if (!groups.length) return "";
    return '<section class="section" id="beyond-emba"><h2>Tournaments beyond EMBA</h2><p>Neighboring units and districts run their own sectionals and regionals. Their websites list what&rsquo;s coming up.</p>' +
      '<div class="useful-links">' + groups.map(linkGroupHtml).join("") + "</div></section>";
  }

  /* Past sectional results (data/results.json), newest year open. */
  function pastResults() {
    if (!data.results.length) return "";
    var years = [];
    data.results.forEach(function (t) {
      var y = t.start.slice(0, 4);
      if (!years.length || years[years.length - 1].year !== y) years.push({ year: y, list: [] });
      years[years.length - 1].list.push(t);
    });
    return '<section class="section"><h2>Past results</h2><p class="muted">Each link opens that game\'s results on ACBL Live, unless it says PDF.</p><div class="past-results">' +
      years.map(function (y, i) {
        return "<details" + (i === 0 ? " open" : "") + "><summary>" + y.year + ' <span class="muted">(' + y.list.length + " sectional" + (y.list.length > 1 ? "s" : "") + ")</span></summary>" +
          y.list.map(function (t) {
            return '<article class="past"><div class="title-row"><h3>' + esc(t.title) + '</h3><span class="muted">' + fmtRange(t) + "</span></div>" +
              '<p class="all">' + ext(t.acbl, "All results on ACBL Live") + "</p>" +
              t.days.map(function (d) {
                return '<div class="day"><span class="dt">' + fmtShort(d.date) + '</span><div><strong>' + esc(d.name) + "</strong>" +
                  (d.links.length ? '<ul class="res-links">' + d.links.map(function (l) {
                    return "<li>" + ext(l.href, esc(l.text) + (/\.pdf$/i.test(l.href) ? " (PDF)" : "")) + "</li>";
                  }).join("") + "</ul>" : "") + "</div></div>";
              }).join("") + "</article>";
          }).join("") + "</details>";
      }).join("") + "</div></section>";
  }

  /* Local teachers (data/teachers.json, from the sheet's Teachers tab), sorted by town. */
  function teachersHtml() {
    if (!data.teachers.length) return "";
    var hasBp = data.teachers.some(function (t) { return t.bestPractices; });
    return '<section class="section" id="local-teachers"><h2>Teachers near you</h2>' +
      "<p>ACBL-accredited teachers in and around eastern Massachusetts, by town. Tap a name to see that teacher&rsquo;s contact details and classes in ACBL&rsquo;s teacher directory. " +
      ext("https://my.acbl.org/teachers/directory", "Search the full directory") + " for teachers further afield.</p>" +
      '<ul class="teacher-list">' + data.teachers.map(function (t) {
        var name = ext(t.profile || "https://my.acbl.org/teachers/directory?&radius=-1&name=" + encodeURIComponent(t.name), "<strong>" + esc(t.name) + "</strong>") +
          (t.website ? ' &middot; ' + ext(t.website, "Website") : "");
        return "<li><span class=\"t-town\">" + esc(t.town) + "</span><span class=\"t-name\">" + name +
          (t.bestPractices ? ' <span class="tag bp" title="ACBL Best Practices teacher">Best Practices</span>' : "") +
          (t.teachesAt ? '<br><span class="muted">' + esc(t.teachesAt) + "</span>" : "") + "</span></li>";
      }).join("") + "</ul>" +
      (hasBp ? '<p class="muted" style="font-size:0.9rem">Best Practices teachers have completed ACBL&rsquo;s Best Practices teacher training.</p>' : "") + "</section>";
  }

  /* ---------- learn ---------- */
  function renderLearn() {
    var nc = allGames().filter(function (x) { return x.game.newcomer && !x.club.stale; });
    var ncList = nc.map(function (x) {
      return "<li><a href=\"#play\" data-goto=\"" + x.game.day + "\"><span><strong>" + DAY_NAMES[x.game.day] + " " + fmtTime(x.game.time) + "</strong> &middot; " +
        esc(x.club.name) + ", " + esc(x.club.town) + '<br><span class="muted">' + esc(x.game.label) + "</span></span></a></li>";
    }).join("");
    var liaisons = data.site.committees.filter(function (c) { return c.name === "Educational Liaison"; })[0];
    var newcomers = data.site.committees.filter(function (c) { return c.name === "Newcomers"; })[0];

    view.innerHTML =
      '<header class="page-head"><span class="eyebrow"><span class="suit-red">&#9829;</span> Learn</span><h1>Learn to play bridge</h1>' +
      "<p>You need three other people, a deck of cards and a few lessons. Our clubs and teachers will supply the first two.</p>" +
      '<p class="head-link"><a href="#kinds-of-games" data-scroll="kinds-of-games">Kinds of games: what the names mean &darr;</a></p></header>' +
      '<section class="steps">' + learnSteps().map(function (st, i) {
        return '<div class="step"><span class="n">STEP ' + (i + 1) + "</span><h3>" + st.title + "</h3><p>" + st.page + "</p>" +
          '<p class="btn-row">' + st.links.map(function (l, j) { return stepLink(l, "btn sm" + (j ? " ghost" : "")); }).join(" ") + "</p></div>";
      }).join("") +
      "</section>" + teachersHtml() + kindsHtml() +
      '<section class="two-col"><div class="section"><h2>Newcomer-friendly games</h2><ul class="link-list">' + ncList + "</ul></div>" +
      '<div class="section"><h2>Lessons for your group</h2><p>Want bridge lessons at your community center, senior center or school? Our education liaisons can connect you with a teacher.</p>' +
        '<div class="callout"><h3>Education liaisons</h3><p>' + esc(liaisons.members.join(", ")) + "</p>" +
        (newcomers ? "<p class=\"muted\">Newcomers chair: " + esc(newcomers.chair) + "</p>" : "") + "</div>" +
        '<h3>Practice online</h3><p>Bridge Base Online has free robot games and casual tables at any hour.</p><p>' + ext("https://www.bridgebase.com/", "Play on Bridge Base Online") + "</p></div></section>";

    view.querySelectorAll("[data-scroll]").forEach(function (a) { a.addEventListener("click", function (e) { e.preventDefault(); document.getElementById(a.dataset.scroll).scrollIntoView({ behavior: "smooth" }); }); });
    view.querySelectorAll("[data-goto]").forEach(function (a) { a.addEventListener("click", function () { play.day = a.dataset.goto; play.newcomer = true; play.when = "any"; }); });
  }

  // "Kinds of games" on the Learn page: plain-language answers to the questions newer players ask about club and tournament bridge.
  var KINDS = [
    ["Duplicate bridge", "Almost every club game and tournament is duplicate. Each deal is played at several tables, and your result is compared with the other players who held the same cards, so a bad hand doesn&rsquo;t mean a bad score. Doing well earns masterpoints."],
    ["Open games", "Anyone can play, whatever their experience. Most club games are open, and many are stratified, so you&rsquo;re also ranked against players with a similar number of masterpoints."],
    ["Newcomer and limited games", "Limited to players with fewer masterpoints, such as 0&ndash;20, 0&ndash;99 or 499er (under 500). Supervised games and games with a lesson add a teacher or director who helps at the table. These are the friendliest place to start."],
    ["Pairs", "You play every deal with the same partner, and your scores are compared with the other pairs who played the same cards. Most club games are pairs games."],
    ["Swiss teams", "Two pairs make a team of four. You play short matches against one other team at a time and are then matched with teams that have a similar record. Popular at tournaments, and a good way to play with friends."],
    ["Sectionals, regionals and NABCs", "Sectionals are run by a local unit like EMBA, usually over a weekend, and award silver points. Regionals draw players from across New England over several days and award gold and red points. NABCs are the national championships, held three times a year. All of them have events for newer players."],
    ["Masterpoints and ranks", "Masterpoints are awarded for doing well in sanctioned games and add up over the years to ranks, from Junior Master to Life Master and beyond. Each month we congratulate players in our unit who reach a new rank."],
    ["Finding a partner", "No partner? Call the club ahead of time: many will find you one. Tournaments have a partnership desk for the same purpose."]
  ];
  function kindsHtml() {
    return '<section class="section kinds" id="kinds-of-games"><h2>Kinds of games</h2>' +
      "<p>Clubs and tournaments offer many kinds of bridge games. Here&rsquo;s what the names mean.</p><dl class=\"kinds-list\">" +
      KINDS.map(function (k) { return "<div><dt>" + k[0] + "</dt><dd>" + k[1] + "</dd></div>"; }).join("") + "</dl>" +
      '<p class="kinds-more">Ready for a tournament? Pairs is the usual starting point, and Swiss teams puts you at a table with three partners. <a href="#tournaments">See upcoming sectionals and regionals &rarr;</a></p></section>';
  }

  /* ---------- members ---------- */
  function renderMembers() {
    var months = data.rankings.map(function (m) { return m.month; });
    var r = data.site.races;
    view.innerHTML =
      '<header class="page-head"><span class="eyebrow">&#9824; Members</span><h1>Members</h1><p>New ranks, masterpoint races and the people we remember.</p></header>' +
      '<section class="section"><div class="section-head"><h2>New member rankings</h2><span class="result-count" id="rank-count"></span></div>' +
        '<div class="filters"><div class="filter-row"><label for="r-q">Find a name</label><input id="r-q" type="search" placeholder="Type a name or a rank" value="' + esc(rank.q) + '"></div>' +
        '<div class="filter-row"><label for="r-m">Month</label><select id="r-m"><option value="all">Past ' + months.length + " months</option>" +
          months.map(function (m) { return '<option value="' + m + '"' + (rank.month === m ? " selected" : "") + ">" + fmtMonth(m) + "</option>"; }).join("") + "</select></div></div>" +
        '<div id="rank-out"></div></section>' +
      '<section class="two-col"><div class="section"><h2>Masterpoint races</h2>' +
        "<p>" + ext(r.lifetime, "Lifetime EMBA masterpoint leaders") + "</p>" +
        '<div><h3>Nifty 150</h3><p class="muted">Top point earners in the unit for the year</p><div class="years" style="margin-top:8px">' +
          r.years.map(function (y) { return ext(r.nifty.replace("{year}", y), String(y), "chip"); }).join("") + "</div></div>" +
        '<div><h3>Ace of Clubs</h3><p class="muted">Top earners of club masterpoints for the year</p><div class="years" style="margin-top:8px">' +
          r.years.map(function (y) { return ext(r.aceOfClubs.replace("{year}", y), String(y), "chip"); }).join("") + "</div></div></div>" +
      '<div class="section"><h2>In Memoriam</h2><p>We remember our EMBA friends who have passed. Each year opens a PDF.</p><div class="years">' +
        data.site.memoriam.map(function (m) { return ext(m.href, String(m.year), "chip"); }).join("") + "</div>" +
        '<h2 style="margin-top:16px">2025 EMBA winners</h2><figure style="margin:0"><img src="img/emba2025winners.png" alt="2025 EMBA award winners" loading="lazy" style="border-radius:8px;border:1px solid var(--line)"></figure></div></section>';

    document.getElementById("r-q").addEventListener("input", function (e) { rank.q = e.target.value; drawRanks(); });
    document.getElementById("r-m").addEventListener("change", function (e) { rank.month = e.target.value; drawRanks(); });
    drawRanks();
  }
  function drawRanks() {
    var q = rank.q.trim().toLowerCase(), rows = [];
    data.rankings.forEach(function (m) {
      if (rank.month !== "all" && m.month !== rank.month) return;
      m.people.forEach(function (p) { if (!q || (p.name + " " + p.rank).toLowerCase().indexOf(q) !== -1) rows.push({ month: m.month, name: p.name, rank: p.rank }); });
    });
    var hi = function (s) {
      if (!q) return esc(s);
      var i = s.toLowerCase().indexOf(q);
      return i === -1 ? esc(s) : esc(s.slice(0, i)) + "<mark>" + esc(s.slice(i, i + q.length)) + "</mark>" + esc(s.slice(i + q.length));
    };
    document.getElementById("rank-count").textContent = rows.length + (rows.length === 1 ? " player" : " players");
    document.getElementById("rank-out").innerHTML = rows.length ?
      '<div class="rank-table-wrap"><table class="rank-table"><thead><tr><th>Name</th><th>New rank</th><th>Month</th></tr></thead><tbody>' +
      rows.map(function (x) { return "<tr><td>" + hi(x.name) + '</td><td class="' + (LM_RANKS.test(x.rank) ? "rank-tier-lm" : "") + '"><span class="rank ' + rankTier(x.rank) + '">' + hi(x.rank) + '</span></td><td class="mo">' + fmtMonth(x.month) + "</td></tr>"; }).join("") +
      "</tbody></table></div>" : '<div class="empty">No one matches that search in these months.</div>';
  }

  /* ---------- who's who ---------- */
  // Every role a person holds, for the contact dialog: "President", "Board member", "Tournament (chair)".
  function rolesOf(name) {
    var s = data.site, out = [];
    s.officers.forEach(function (o) { if (o.name === name) out.push(o.role); });
    if (s.board.indexOf(name) !== -1) out.push("Board member");
    s.committees.forEach(function (c) {
      if (c.chair === name) out.push(c.name + " (chair)");
      else if (c.members.indexOf(name) !== -1) out.push(c.name);
      else if (c.alternates && c.alternates.indexOf(name) !== -1) out.push(c.name + " (alternate)");
    });
    return out;
  }
  function person(name, cls) {
    return '<button type="button" class="person' + (cls ? " " + cls : "") + '" data-person="' + esc(name) + '">' + esc(name) + "</button>";
  }
  function renderWho() {
    var s = data.site;
    var committees = s.committees.map(function (c) {
      var people = (c.chair ? '<div class="who-row"><span class="tag">Chair</span>' + person(c.chair) + "</div>" : "") +
        (c.members.length ? '<div class="who-list">' + c.members.map(function (n) { return person(n); }).join("") + "</div>" : "") +
        (c.alternates ? '<div class="who-row"><span class="tag">Alternates</span><div class="who-list">' + c.alternates.map(function (n) { return person(n); }).join("") + "</div></div>" : "") +
        (c.vacant ? '<span class="muted">Vacant. Interested? ' + person(presidentName() || "the president", "inline") + "</span>" : "");
      return '<div class="committee"><h3>' + esc(c.name) + "</h3>" + people + "</div>";
    }).join("");
    view.innerHTML =
      '<header class="page-head"><span class="eyebrow">Who&rsquo;s Who</span><h1>Who&rsquo;s Who in EMBA</h1>' +
      "<p>The volunteers who run EMBA. Click any name to send that person a message. It reaches them by email, and their address stays private.</p></header>" +
      '<section class="section"><h2>Officers</h2><div class="officers">' + s.officers.map(function (o) { return '<div><span class="eyebrow">' + esc(o.role) + "</span>" + person(o.name, "big") + "</div>"; }).join("") + "</div>" +
        '<h2 style="margin-top:8px">Board of directors</h2><div class="who-list board">' + s.board.map(function (n) { return person(n); }).join("") + "</div></section>" +
      '<section class="section"><h2>Committees</h2><div class="committees">' + committees + "</div></section>" +
      '<section class="section about-emba"><h2>About EMBA</h2>' +
        "<p>The Eastern Massachusetts Bridge Association is " + linkOr(/ACBL/, "ACBL") + " Unit 108, part of " + linkOr(/District 25/, "District 25 (New England)") +
          ". Volunteers run our tournaments, support local clubs and promote the game.</p>" +
        "<p>Website corrections, suggestions and club listing updates: " + person(s.contacts.webmaster.name, "inline") + ", webmaster, or email <strong>" + esc(s.contacts.webmaster.email) + "</strong>.</p></section>";
    view.querySelectorAll("[data-person]").forEach(function (b) { b.addEventListener("click", function () { openContact(b.dataset.person); }); });
  }
  function linkOr(re, text) { var l = siteLink(re); return l ? ext(l.href, esc(text)) : esc(text); }
  function presidentName() { var p = data.site.officers.filter(function (o) { return o.role === "President"; })[0]; return p && p.name; }

  function openContact(name) {
    var c = data.site.contacts, roles = rolesOf(name);
    if (name === c.webmaster.name && !roles.some(function (r) { return r.indexOf("Webmaster") === 0; })) roles.unshift("Webmaster");
    var top = '<div class="dialog-top"><div><span class="eyebrow">Send a message</span><h2 id="club-dialog-title">' + esc(name) + "</h2>" +
      (roles.length ? '<p class="muted" style="margin:4px 0 0">' + esc(roles.join(" · ")) + "</p>" : "") +
      '</div><button class="close" type="button" aria-label="Close">&times;</button></div>';
    if (!c.form) {
      // No contact form set up yet: send it through the webmaster instead.
      var mail = "mailto:" + c.webmaster.email + "?subject=" + encodeURIComponent("For " + name + " (via the EMBA website)");
      dialog.innerHTML = '<div class="dialog-inner">' + top +
        "<p>Online messages aren&rsquo;t switched on yet. Email the webmaster at <strong>" + esc(c.webmaster.email) + "</strong> and we&rsquo;ll pass your message to " + esc(name) + ".</p>" +
        '<div class="btn-row"><a class="btn" href="' + esc(mail) + '">Email the webmaster</a></div></div>';
    } else {
      dialog.innerHTML = '<div class="dialog-inner">' + top +
        '<form class="contact-form" novalidate>' +
          '<label>Your name<input name="from" autocomplete="name" required maxlength="100"></label>' +
          '<label>Your email<input name="email" type="email" autocomplete="email" required maxlength="200"></label>' +
          '<label>Message<textarea name="message" rows="6" required maxlength="5000"></textarea></label>' +
          // Hidden from people; bots that fill in every field get caught by it.
          '<label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>' +
          '<p class="muted small">' + esc(name) + " will get your message by email and can reply to you directly. Your address isn&rsquo;t shown on the website.</p>" +
          '<p class="form-status" role="status"></p>' +
          '<div class="btn-row"><button class="btn" type="submit">Send message</button></div>' +
        "</form></div>";
      var form = dialog.querySelector("form"), status = form.querySelector(".form-status"), btn = form.querySelector("button[type=submit]");
      form.addEventListener("input", function () { if (status.classList.contains("err")) { status.textContent = ""; status.className = "form-status"; } });
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var f = form.elements, v = { to: name, from: f.from.value.trim(), email: f.email.value.trim(), message: f.message.value.trim(), website: f.website.value };
        var bad = !v.from ? "Please add your name." : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email) ? "Please check your email address." : !v.message ? "Please write a message." : "";
        status.className = "form-status";
        if (bad) { status.textContent = bad; status.classList.add("err"); return; }
        btn.disabled = true; status.textContent = "Sending…";
        // Plain-text body keeps this a "simple" request, which Google Apps Script accepts from any site.
        fetch(c.form, { method: "POST", body: JSON.stringify(v) }).then(function (r) { return r.json(); }).then(function (r) {
          if (!r.ok) throw new Error(r.error || "failed");
          form.innerHTML = '<p class="callout" style="padding:12px 16px">Thanks. Your message is on its way to ' + esc(name) + ".</p>" +
            '<div class="btn-row"><button class="btn ghost" type="button" data-done>Close</button></div>';
          form.querySelector("[data-done]").addEventListener("click", function () { dialog.close(); });
        }).catch(function (err) {
          btn.disabled = false; status.classList.add("err");
          status.textContent = (err && err.message && err.message !== "failed" && err.message.indexOf("fetch") === -1 && err.message.indexOf("JSON") === -1 ? err.message + " " : "") +
            "Your message wasn’t sent. Please try again, or email the webmaster at " + c.webmaster.email + ".";
        });
      });
    }
    dialog.querySelector(".close").addEventListener("click", function () { dialog.close(); });
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute("open", "");
    var first = dialog.querySelector("input[name=from]"); if (first) first.focus();
  }

  /* ---------- router ---------- */
  var ROUTES = { home: renderHome, play: renderPlay, tournaments: renderTournaments, learn: renderLearn, members: renderMembers, "whos-who": renderWho };
  var TITLES = { play: "Play", tournaments: "Tournaments", learn: "Learn", members: "Members", "whos-who": "Who\u2019s Who" };
  function route() {
    var name = (location.hash || "#home").slice(1);
    if (name === "about") name = "whos-who";   // old links to the About page
    if (!ROUTES[name]) name = "home";
    if (dialog.open) dialog.close();
    document.body.setAttribute("data-section", name);
    ROUTES[name]();
    if (scrollAfterRoute) {
      var target = document.getElementById(scrollAfterRoute); scrollAfterRoute = null;
      if (target) setTimeout(function () { target.scrollIntoView(); }, 0);
    }
    document.querySelectorAll(".nav a").forEach(function (a) {
      if (a.getAttribute("href") === "#" + name) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    document.title = (TITLES[name] ? TITLES[name] + " · " : "") + "Eastern Massachusetts Bridge Association";
  }
  window.addEventListener("hashchange", function () { route(); window.scrollTo(0, 0); });
  // data-then: open a page at a section. data-newcomer: open Play filtered to newcomer games.
  // data-day: open Play on that day (the home page's game-type labels), newcomer filter only if data-newcomer is set too.
  document.addEventListener("click", function (e) {
    var a = e.target.closest("a[data-then], a[data-newcomer], a[data-day]");
    if (!a) return;
    if (a.dataset.newcomer) { play.day = "All"; play.newcomer = true; play.when = "any"; }
    if (a.dataset.day) { play.day = a.dataset.day; play.newcomer = !!a.dataset.newcomer; play.when = "any"; play.region = "All"; play.q = ""; }
    if (a.dataset.then) {
      if (a.getAttribute("href") === (location.hash || "#home")) {
        e.preventDefault();
        var t = document.getElementById(a.dataset.then);
        if (t) t.scrollIntoView({ behavior: "smooth" });
      } else scrollAfterRoute = a.dataset.then;
    }
  });

  /* ---------- phone menu ---------- */
  var menuBtn = document.getElementById("menu-btn");
  function setMenu(open) { document.body.classList.toggle("menu-open", open); menuBtn.setAttribute("aria-expanded", String(open)); }
  menuBtn.addEventListener("click", function () { setMenu(!document.body.classList.contains("menu-open")); });
  document.getElementById("site-nav").addEventListener("click", function (e) { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && document.body.classList.contains("menu-open")) { setMenu(false); menuBtn.focus(); } });

  /* ---------- text size ---------- */
  var ts = document.getElementById("text-size");
  function applySize(on) { document.documentElement.classList.toggle("large-text", on); ts.setAttribute("aria-pressed", String(on)); ts.textContent = on ? "Standard text" : "Larger text"; }
  applySize(storage("emba-large-text") === "1");
  ts.addEventListener("click", function () { var on = !document.documentElement.classList.contains("large-text"); applySize(on); storage("emba-large-text", on ? "1" : "0"); });

  /* ---------- boot ---------- */
  // "no-cache": always ask the server whether the file changed (cheap; unchanged files aren't re-downloaded),
  // so sheet updates show on the next reload instead of after GitHub Pages' 10-minute browser cache.
  function load(name) { return fetch("data/" + name + ".json", { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(name); return r.json(); }); }
  // Past results are optional: if that file fails, the rest of the site still loads.
  var results = load("results").catch(function () { return []; });
  var teachers = load("teachers").catch(function () { return []; });
  Promise.all([load("clubs"), load("events"), load("rankings"), load("site"), results, teachers]).then(function (res) {
    data = { clubs: res[0], events: res[1].sort(function (a, b) { return a.start.localeCompare(b.start); }), rankings: res[2], site: res[3], results: res[4], teachers: res[5] };
    var wm = data.site.contacts.webmaster.email;
    document.getElementById("footer-contact").innerHTML = 'Questions or corrections? <a href="mailto:' + esc(wm) + '">' + esc(wm) + "</a> &middot; " +
      '<a href="#whos-who">Contact our officers</a>';
    route();
  }).catch(function () {
    view.innerHTML = '<div class="empty">The schedule could not load. Refresh the page; if it keeps happening, email the webmaster.</div>';
  });
})();
