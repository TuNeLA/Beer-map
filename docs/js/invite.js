/* Öl Nu v28 — 📨 INBJUDNINGAR + 👥 VÄNLISTA (CONTRACT "v28 INBJUDNINGAR", migrations 0080–0083).
   1. 👥 Vänner: the bottom "Grupper" sheet gets a segmented control "Grupper | Vänner" (last tab remembered,
      olnu.gtab). The Vänner tab = the near.js friends block (requests, add by code / QR, my code, find-me switches)
      with ONE merged list from friend_list(): accepted friends + everyone who shares a group with me, each with
      name, demonym (0033), "🍺 ute nu i <stad>" / "🌙 int' ute", shared groups, 🧭 and "📨 Bjud in". ⚙️ "Vänner"
      opens the same tab (near.js openFriends → INVITE.openFriendsTab), so there is one place.
   2. 📨 Inbjudningar: start from an event (🏆 rows, bar sheet line), from ANY bar ("📨 Bjud in hit" in the bar sheet,
      date/time, default tonight 20:00), from a friend row, or from a map long-press (mapmenu.js). Friend picker with
      search, checkboxes and "👥 Hela gruppen X". Title auto ("🧠 Pubquiz på Pitchers" / "🍺 Pitchers"), place, start,
      optional note, "📍 Här där jag är". Invitees can invite more of THEIR friends. Push via notify-group
      {event:"invite"} / {event:"invite_yes"} (batched on the server) / {event:"invite_due"} (fallback; the cron
      .github/workflows/reminders.yml is the main sender). Answers ✅ Kommer / 🤔 Kanske / ❌ Kan inte.
      Invite sheet: who said what, 🧭 route link, time + countdown, "📨 Bjud in fler", creator: "Ställ in".
      Private: only participants can read an invite (server). Map: a small 📨 pin for each live invite I am in.
   3. ⏳ ONE HUD chip for my next accepted invite within 48 h ("⏳ 2 tim till Pubquiz"); urgent (closed pill) only
      from 1 h before until 1 h after the start (app.js picks .inv-chip.hx-urgent).
   4. Ticker: event + invite lines (24 dalmål lines). On a quiet night about 1 in 4 lines is an event line (1 or 2
      of 6), never two in a row (also across refills). Rides on NEWS.build; events.js keeps its own kinds.
   5. Map legend in the ⓘ popover: what the glow, the grey dashed rings (👻 förra veckan) and 📨 mean.
   6. E1 quick invite (lane invite, 19 Nov 2026): a "Bjud in en kompis" box at the top of the Grupper tab. One pill per group
      (or the app link with no group) = navigator.share at once (copy fallback). Map → Grupper → pill → the app = 3 taps.
   Hooks (app.js mods): init, onAuthed, onPoll, applyText, groupsSheet, hudChipsHTML, hudClick, barPopupHTML,
   openInviteLink(id, answer) (?inv=<id>[&ans=yes|no]; ?invite=1 is the old app-share link). Public: INVITE.openCreate(o), INVITE.open(id), INVITE.openFriendsTab(),
   INVITE.friendsMore(listBox, friends, reload, friendRow) (near.js), INVITE.evButton(e) (events.js).
   A missing RPC (old server, PGRST202) → that part hides quietly. */
(function () {
  "use strict";
  var U = window.U, I = window.I18N, esc = U.esc;
  var A = null, off = {}, INV = [], invAt = 0, invBusy = false, firstPoll = true;
  var FL = null, flAt = 0, flP = null;
  var SEEN = "olnu.invSeen", DUE = "olnu.invDue", TAB = "olnu.gtab";
  var CODES = ["invalid_invite", "no_invitees", "too_many", "slow_down", "invite_not_found", "invite_over", "invalid_answer",
    "not_member", "not_authenticated"];

  function sv() { return !I || I.lang !== "en"; }
  function L(s, e) { return sv() ? s : e; }
  var lastPick = {};
  function pick(key, a) {
    if (!a || !a.length) return "";
    var i = Math.floor(Math.random() * a.length);
    if (a.length > 1 && i === lastPick[key]) i = (i + 1) % a.length;
    lastPick[key] = i; return a[i];
  }
  function fill(s, o) { return String(s || "").replace(/\{(\w+)\}/g, function (m, k) { return o && o[k] != null ? String(o[k]) : m; }); }

  /* ---------- texts (dalmål "ä" for é, military) ---------- */
  var KIND = { quiz: "🧠", live: "🎸", dj: "🎧", karaoke: "🎤", sport: "📺", standup: "🎭", party: "🎉", other: "📅",
    beer: "🍺", forfest: "🏠", grill: "🔥", home: "🏠", spot: "📍" };
  var MY_KINDS = [["beer", "🍺 Öl", "🍺 Beer"], ["forfest", "🏠 Förfest", "🏠 Pre-party"], ["grill", "🔥 Grill", "🔥 BBQ"],
    ["party", "🎉 Fest", "🎉 Party"], ["quiz", "🧠 Quiz", "🧠 Quiz"], ["sport", "📺 Sport", "📺 Sports"], ["karaoke", "🎤 Karaoke", "🎤 Karaoke"],
    ["other", "📅 Annat", "📅 Other"]];
  var T = {
    sent: ["📨 Inbjudan ä ute! Nu väntar vi på svar från fronten.", "📨 Brevduvorna ä släppta. {n} kamrater har fått ordern.",
      "📨 Skickat till {n} st. Generalstaben ä nöjd.", "📨 Kallelsen gick ut till {n}. Den som kommer sist bjuder.",
      "📨 Ute hos {n} soldater. Håll ställningarna tills svaren kommer.", "📨 Order utskickad. {n} man ä underrättade."],
    yes: ["✅ Du kommer! Truppen räknar med dig.", "✅ Anmäld till tjänstgöring. Skål!", "✅ Noterat i liggaren: du ä med.",
      "✅ Bra soldat. Vi ses där!", "✅ Ja-svaret ä skickat. Putsa kängorna."],
    maybe: ["🤔 Kanske, alltså. Generalen tar det som ett halvt ja.", "🤔 Ett kanske ä bättre än inget. Vi håller en stol varm.",
      "🤔 Noterat: kanske. Bestäm dig före start, korpral.", "🤔 Halvvägs ute. Vi får se."],
    no: ["❌ Kan int'. Inga sura miner – nästa gång!", "❌ Avböjt. Fronten klarar sig, men saknar dig.", "❌ Noterat. Vila ä oxå bra.",
      "❌ Okej, du stannar i baracken den här gången."],
    added: ["📨 {n} till ä inbjudna. Ju fler desto roligare.", "📨 Förstärkning kallad: {n} till.", "📨 {n} nya namn på listan."],
    cancelled: ["Inställd. Truppen ä underrättad i appen.", "Inbjudan ä inställd. Inga problem, soldat."],
    inviteIn: ["📨 {namn} bjöd in dig: {titel}, {nar}", "📨 Ny inbjudan från {namn}: {titel}, {nar}", "📨 {namn} vill ha med dig: {titel}, {nar}"],
    // ticker: events (tonight / tomorrow / later / quiet) + invites (private, only participants see them)
    tkTonight: ["📅 Ikväll {tid}: {title} på {bar}", "📅 Ikväll kl {tid} kör {bar} {title}. Hä ä bara å gå.",
      "🎺 Signal: {title} på {bar} ikväll {tid}. Uppställning i tid!", "📻 Radion sprakar: {title} på {bar}, {tid}. Över.",
      "🪖 Kvällens uppdrag: {title} på {bar} kl {tid}.", "📅 Tyst i stan? Int' på {bar} – {title} kl {tid}.",
      "🥁 Trumman går för {title} på {bar} {tid}. Dalregementet ä kallat."],
    tkTomorrow: ["📅 I morgon: {title} på {bar}", "📅 I morron {tid}: {title} på {bar}. Spara krafterna, soldat.",
      "🗓️ Underrättelse för i morron: {bar} kör {title} kl {tid}.", "📅 Planera fälttåget: {title} på {bar} i morron {tid}."],
    tkLater: ["📅 {Dag}: {title} på {bar} kl {tid}", "🗓️ I almanackan: {title} på {bar}, {dag} {tid}.",
      "📅 Kommande: {title} på {bar} {dag}. Skriv upp dä i kalendern.", "🔭 Spaning framåt: {dag} blir dä {title} på {bar}."],
    tkQuiet: ["📅 Lugnt ikväll? {dag} smäller dä: {title} på {bar}.", "🦗 Tomt på stan nu, men {dag} {tid} ä dä {title} på {bar}."],
    tkInvG: ["📨 {n} i {grupp} ska till {bar} {dag}", "📨 {grupp} samlas {dag} {tid} vid {bar}. {n} har anmält sig."],
    tkInv: ["📨 {n} har sagt ja till {title} {dag}. Ska du med?", "📨 Inbjudan: {title} {dag} {tid} – {n} kommer, {m} kanske.",
      "📨 {title} {dag}: {n} soldater anmälda. Ä du en av dom?", "📨 {bar} {dag} {tid}: {n} ur gänget ä på väg.",
      "📨 {n} ska till {bar} {dag}. Generalen har godkänt."],
    tkSoon: ["⏳ Om {om}: {title}. {n} kommer."]
  };
  function errText(c) {
    var s = { invalid_invite: "Kolla titeln, tiden (inom 30 dagar) och platsen. Inga länkar.", no_invitees: "Välj minst en kompis att bjuda in.",
      too_many: "Max 60 inbjudna per inbjudan. Generalen har int' plats för fler.", slow_down: "Lugn i stormen – max 30 inbjudningar om dan.",
      invite_not_found: "Den inbjudan finns int' (eller så ä du int' med i den).", invite_over: "Inbjudan ä slut eller inställd.",
      not_member: "Du ä int' med i den gruppen.", error: "Dä gick int'. Försök igen." };
    var e = { invalid_invite: "Check title, time (within 30 days) and place.", no_invitees: "Pick at least one friend.", too_many: "Max 60 people per invite.",
      slow_down: "Easy – max 30 invites a day.", invite_not_found: "That invite is gone.", invite_over: "That invite is over.", error: "That did not work." };
    return sv() ? s[c] || s.error : e[c] || e.error;
  }
  function codeOf(err) {
    var m = String((err && (err.message || err.details || err.hint)) || "");
    for (var i = 0; i < CODES.length; i++) if (m.indexOf(CODES[i]) >= 0) return CODES[i];
    return "error";
  }
  var call = U.rpcCall(function () { return A; }, off, { authed: true });   // cln: the shared guarded RPC caller (util.js)
  function push(body) { try { if (A.PUSH_ON && A.invoke) A.invoke("notify-group", body); } catch (e) {} }
  function myName() { try { return A.getName() || null; } catch (e) { return null; } }
  function demonym(town) { try { return town && window.HOMETOWN && window.HOMETOWN.label ? window.HOMETOWN.label(town) : ""; } catch (e) { return ""; } }

  /* ---------- time ---------- */
  var TZ = "Europe/Stockholm";
  function hhmm(iso) {
    var d = new Date(iso); if (!isFinite(d)) return "";
    try { return new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(d); } catch (e) { return d.toTimeString().slice(0, 5); }
  }
  function dayKey(d) { try { return new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d); } catch (e) { return d.toISOString().slice(0, 10); } }
  function eveKey(ms) { return dayKey(new Date(ms - 5 * 3600e3)); }
  function weekday(iso, long) {
    try { return new Intl.DateTimeFormat(sv() ? "sv-SE" : "en-GB", { timeZone: TZ, weekday: long ? "long" : "short" }).format(new Date(iso)); } catch (e) { return ""; }
  }
  function dmy(iso) { try { return new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, day: "numeric", month: "numeric" }).format(new Date(iso)); } catch (e) { return ""; } }
  // 0 = this evening, 1 = tomorrow, n = days ahead (evening days: 00–05 still belong to the day before).
  function dayDiff(iso) {
    var a = Date.parse(eveKey(Date.parse(iso)) + "T12:00:00Z"), b = Date.parse(eveKey(Date.now()) + "T12:00:00Z");
    return Math.round((a - b) / 864e5);
  }
  function whenText(iso) {
    var dd = dayDiff(iso);
    if (dd === 0) return L("ikväll ", "tonight ") + hhmm(iso);
    if (dd === 1) return L("i morgon ", "tomorrow ") + hhmm(iso);
    return weekday(iso) + " " + dmy(iso) + " " + hhmm(iso);
  }
  function dayPhrase(iso) {
    var dd = dayDiff(iso);
    if (dd === 0) return L("ikväll", "tonight");
    if (dd === 1) return L("i morgon", "tomorrow");
    return L("på ", "on ") + weekday(iso, true);
  }
  function untilText(ms) {
    var m = Math.round(ms / 60000);
    if (m < 1) return L("nu", "now");
    if (m < 60) return m + " min";
    if (m < 1440) return Math.max(1, Math.floor(m / 60)) + L(" tim", " h");
    var d = Math.floor(m / 1440);
    return d + (sv() ? (d === 1 ? " dag" : " dagar") : (d === 1 ? " day" : " days"));
  }
  function localInput(d) { var z = function (n) { return ("0" + n).slice(-2); }; return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + "T" + z(d.getHours()) + ":" + z(d.getMinutes()); }
  // Default start: tonight 20:00; later than 19:30 → the next half hour + 30 min.
  function defaultStart() {
    var d = new Date(), h = d.getHours() + d.getMinutes() / 60;
    if (h < 5) { d.setHours(20, 0, 0, 0); return d; }
    if (h <= 19.5) { d.setHours(20, 0, 0, 0); return d; }
    d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0); d.setMinutes(d.getMinutes() + 30); return d;
  }
  function saIc(n, c) { try { return window.PNI && window.PNI.has(n) ? window.PNI.svg(n, c) : ""; } catch (e) { return ""; } }   // social-a
  function stripEmoji(s) { return String(s || "").replace(/^[^\p{L}\p{N}]+/u, "").trim(); }
  // social-a G3: an event title that already says where ("Pubquiz på Pitchers") never gets the place twice.
  // cleanTitle(title, place): drops the leading emoji and a repeated " på X" / " at X" (older invites were saved as
  // "🧠 Pubquiz på Pitchers på Pitchers"). Used by the invite, the Inkorg and Tidigare event (evgroup.js).
  function lc(x) { return String(x || "").toLowerCase().replace(/\s+/g, " ").trim(); }
  function hasPlace(title, place) { var t = lc(title), p = lc(place); return !!p && (t === p || t.indexOf(" på " + p) >= 0 || t.indexOf(" at " + p) >= 0); }
  function cleanTitle(title, place) {
    var s = stripEmoji(title), m;
    for (var k = 0; k < 3; k++) {   // "X på P på P" → "X på P"
      m = /^(.*?) (på|at) (.+?) (?:på|at) \3$/i.exec(s);
      if (!m) break;
      s = m[1] + " " + m[2] + " " + m[3];
    }
    var p = lc(place);
    if (p) { var re = new RegExp("^(.+ (?:på|at) " + p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ") (?:på|at) " + p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$", "i"); m = re.exec(s); if (m) s = m[1]; }
    return s;
  }
  function shortTitle(inv) {
    var s = cleanTitle(inv.title, inv.place), i = s.indexOf(" på ");
    if (i > 2) s = s.slice(0, i);
    return s.length > 22 ? s.slice(0, 21) + "…" : s;
  }
  function placeOf(x) {
    var b = null; try { b = x.bar_id && window.BARS && window.BARS.byId(x.bar_id); } catch (e) {}
    return (b && b.name) || x.place || L("okänd plats", "unknown place");
  }

  /* ---------- poll: my_invites ---------- */
  function pollMs() {
    var soon = INV.some(function (x) { var d = Date.parse(x.starts_at) - Date.now(); return d < 2 * 3600e3 && d > -3600e3; });
    return soon ? 30000 : 60000;
  }
  function poll(force) {
    if (!A || !A.LIVE || !A.authed() || off.my_invites || invBusy) return Promise.resolve();
    if (!force && (Date.now() - invAt < pollMs() || document.hidden)) return Promise.resolve();
    invBusy = true; invAt = Date.now();
    return call("my_invites").then(function (r) {
      invBusy = false;
      if (r.error) return;
      var d = A.parseData(r.data);
      var was = chipKey();
      INV = Array.isArray(d.invites) ? d.invites.filter(function (x) { return x && x.id; }) : [];
      drawPins();
      newToasts();
      dueFallback();
      firstPoll = false;
      if (chipKey() !== was) { try { A.updateCounts(); } catch (e) {} }
    }, function () { invBusy = false; });
  }
  function seenList() { return U.ls.getJSON(SEEN, []) || []; }
  function newToasts() {
    var seen = seenList(), changed = false;
    INV.forEach(function (x) {
      if (x.mine || x.my_answer !== "none" || !x.live || seen.indexOf(x.id) >= 0) return;
      seen.push(x.id); changed = true;
      if (Date.parse(x.starts_at) < Date.now() - 3600e3) return;
      A.toast(sv() ? fill(pick("inin", T.inviteIn), { namn: x.creator_name || "Någon", titel: x.title, nar: whenText(x.starts_at) })
        : "📨 " + (x.creator_name || "Someone") + " invited you: " + x.title, {
        action: { label: L("Svara", "Answer"), fn: function () { openInvite(x.id); } }, ms: 10000 });
      msgOn[x.id] = Date.now() + 10500; setTimeout(function () { try { A.updateCounts(); } catch (e) {} }, 10700);   // then the chip takes over
    });
    if (changed) U.ls.setJSON(SEEN, seen.slice(-80));
  }
  // Fallback for the 1 h reminder (the cron is the main sender): same server claim, so it goes out once.
  function dueFallback() {
    var done = U.ls.getJSON(DUE, []) || [];
    INV.forEach(function (x) {
      if (x.reminded || !x.live || x.status !== "open" || (x.my_answer !== "yes" && x.my_answer !== "maybe")) return;
      var m = (Date.parse(x.starts_at) - Date.now()) / 60000;
      if (m < 51 || m > 69 || done.indexOf(x.id) >= 0) return;
      done.push(x.id); U.ls.setJSON(DUE, done.slice(-40));
      push({ event: "invite_due", invite_id: x.id });
    });
  }

  /* ---------- map pins (only my invites; the server never shows them to anyone else) ---------- */
  var pinLayer = null;
  function drawPins() {
    if (!A || !A.map || !window.L) return;
    var Lf = window.L;
    if (!pinLayer) {
      try { if (!A.map.getPane("invites")) { A.map.createPane("invites"); A.map.getPane("invites").style.zIndex = 645; } } catch (e) {}
      pinLayer = Lf.layerGroup().addTo(A.map);
      A.map.on("zoomend", farClass); farClass();
    }
    pinLayer.clearLayers();
    var was = barKey;
    barInv = {};
    INV.forEach(function (x) {
      if (!pinShown(x)) return;
      var bar = null; try { bar = x.bar_id && window.BARS && window.BARS.byId ? window.BARS.byId(x.bar_id) : null; } catch (e) { bar = null; }   // tiers: fixed slot
      var when = dayDiff(x.starts_at) === 0 ? hhmm(x.starts_at) : whenText(x.starts_at), k = bar ? canon(bar.id) : "";
      if (k && barInv[k]) return;   // mapcrowd: one invite chip per bar (the bar sheet lists them all)
      if (k) barInv[k] = x.id;
      // mapcrowd (I-137): at a known bar the chip is short (envelope + time) and sits right of the disc, under the count
      // (the title is in the HUD chip, the tooltip and the invite sheet); away from a bar it keeps the title
      var html = '<div class="inv-pin' + (x.my_answer === "yes" ? " yes" : "") + (bar ? " inv-at" : "") + '"><span class="inv-pin-e" aria-hidden="true">📨</span>' +
        '<span class="inv-pin-t">' + (bar ? "" : "<b>" + esc(shortTitle(x)) + "</b> ") + esc(when) + "</span></div>";
      var m = Lf.marker(bar ? [bar.lat, bar.lng] : [x.lat, x.lng], { pane: "invites", keyboard: true, title: shortTitle(x) + " " + when,
        icon: Lf.divIcon({ html: html, className: "inv-pin-w", iconSize: [0, 0], iconAnchor: bar ? [-21, 1] : x.bar_id ? [-10, 34] : [12, 28] }) });
      m.on("click", function () { openInvite(x.id); });
      m.addTo(pinLayer);
    });
    barKey = Object.keys(barInv).sort().join(",");
    if (barKey !== was) { try { A.render(); } catch (e) {} }   // the bar marks make room for the chip (app-pins.js budget)
  }
  // mapcrowd: the shown invite pins, and which bar has one (app-pins.js reads INVITE.atBar for its one-extra rule)
  var barInv = {}, barKey = "";
  function pinShown(x) { return !!x && x.live && x.status === "open" && x.my_answer !== "no" && x.lat != null && isFinite(x.lat); }
  function canon(id) { try { return String(window.BARS && window.BARS.canonId ? window.BARS.canonId(id) : id); } catch (e) { return String(id); } }
  function atBar(id) { return id == null ? null : barInv[canon(id)] || null; }
  function farClass() { try { A.map.getPane("invites").classList.toggle("inv-far", A.map.getZoom() < 13); } catch (e) {} }

  /* ---------- ⏳ HUD chip ---------- */
  function nextInvite() {
    var now = Date.now(), best = null;
    INV.forEach(function (x) {
      if (!x.live || x.status !== "open" || (x.my_answer !== "yes" && !x.mine)) return;
      var d = Date.parse(x.starts_at) - now;
      if (d > 48 * 3600e3 || d < -3600e3) return;
      if (!best || Date.parse(x.starts_at) < Date.parse(best.starts_at)) best = x;
    });
    return best;
  }
  function chipText(x) {
    var d = Date.parse(x.starts_at) - Date.now(), nm = shortTitle(x);
    if (d <= 60000) return L("🍻 Nu: ", "🍻 Now: ") + nm;
    return "⏳ " + untilText(d) + L(" till ", " to ") + nm;
  }
  // lane chat F8 (R5 part 4): a friend's question for tonight that I have not answered stays as the ONE chip until I answer or it is over.
  // Before: a line for 10 s, then only an envelope at the bar and a number on Grupper. At 10 drinks the taxi chip comes first (app-hud.js).
  function asked() {
    var now = Date.now(), n = U.ls.getJSON("olnu.night", null);
    if (n && n.expires > now && n.count >= 10) return null;
    return INV.filter(function (x) { var d = Date.parse(x.starts_at) - now; return x.live && x.status === "open" && !x.mine && x.my_answer === "none" && d > -3600e3 && d < 18 * 3600e3; })
      .sort(function (a, b) { return Date.parse(a.starts_at) - Date.parse(b.starts_at); })[0] || null;
  }
  // polish2: "Oskar: Pubquiz?" (it was "Svara Oskar · 22:30", cut to "22:3" on a phone of 360 px). While the message about the same question is on the screen
  // the chip waits: one thing is told one time
  var msgOn = {};
  function askText(q) {
    var n = String(q.creator_name || "").trim().split(" ")[0] || L("Din kompis", "Your friend"), s = shortTitle(q); if (s.length > 14) s = s.slice(0, 13).replace(/[\s…]+$/, "") + "…";
    return n.slice(0, 11) + ": " + s + (/[?…]$/.test(s) ? "" : "?");
  }
  function chipKey() { var q = asked(), x = nextInvite(); return (q && !(msgOn[q.id] > Date.now()) ? "q" + q.id : "") + (x ? x.id + ":" + chipText(x) + ":" + (Date.parse(x.starts_at) - Date.now() < 3600e3) : ""); }
  function chipHTML() {
    var q = asked(), x = nextInvite(); if (q && msgOn[q.id] > Date.now()) return "";
    if (q) return '<button type="button" class="hx-chip inv-chip inv-q hx-urgent" data-hx="inv" data-inv="' + esc(String(q.id)) + '">' + saIc("calendar", "pi-lead") + "<span>" + esc(askText(q)) + "</span></button>";
    if (!x) return "";
    var urgent = Date.parse(x.starts_at) - Date.now() <= 3600e3;
    return '<button type="button" class="hx-chip inv-chip' + (urgent ? " hx-urgent" : "") + '" data-hx="inv" data-inv="' + esc(String(x.id)) + '">' + esc(chipText(x)) + "</button>";
  }
  var lastChip = "";
  U.vInterval(function () { if (!A || document.hidden) return; var k = chipKey(); if (k !== lastChip) { lastChip = k; try { A.updateCounts(); } catch (e) {} } }, 30000);

  /* ---------- 👥 friend list (friend_list: friends + group-mates) ---------- */
  function friends(force) {
    if (!force && FL && Date.now() - flAt < 30000) return Promise.resolve(FL);
    if (flP) return flP;
    flP = call("friend_list", { p_name: myName() }).then(function (r) {
      flP = null;
      var d = r.error ? null : A.parseData(r.data);
      if (d && Array.isArray(d.people)) { FL = d; flAt = Date.now(); }
      return FL;
    });
    return flP;
  }
  // d-social (design 10 + 11, I-114): ONE status line, the state first, no emoji (the avatar ring / dot says "out" too).
  function statusText(p) { return p.out ? L("Ute ikväll", "Out tonight") + (p.town ? L(" i ", " in ") + p.town : "") : window.PN.friendList && window.PN.friendList.old() ? L("Vet inte just nu", "Not known right now") : L("Int' ute", "Not out"); }
  function statusEl(p) {
    var dem = demonym(p.home_town);
    return A.el("small", { class: "muted" }, [A.el("span", { class: "nr-st", text: statusText(p) }), dem ? " · " + dem : null]);
  }
  function groupsLine(p) {
    var g = (p.groups || []).map(function (x) { return x.name; }).filter(Boolean);
    if (!g.length) return null;
    return A.el("small", { class: "inv-fg muted", text: g.length > 3 ? g.slice(0, 3).join(", ") + " +" + (g.length - 3) : g.join(", ") });
  }
  function inviteBtn(p) {
    var b = A.btn("", "btn-small inv-fb", function () { openCreate({ keys: [p.key], who: p.name }); });
    b.innerHTML = saIc("mail") + '<span class="nr-xl">' + U.esc(L("Bjud in", "Invite")) + "</span>";
    b.setAttribute("aria-label", L("Bjud in ", "Invite ") + (p.name || "")); b.title = L("Bjud in", "Invite");
    return b;
  }
  // near.js renders its list first (my_friends); this replaces it with the merged list when friend_list answers.
  // fixC N-04: my_friends (near.js) is the truth for WHO is a friend. A friend_list that is older (warm cache) and does
  // not have a new friend yet: that friend keeps the near.js row and friend_list is asked again once (then the row gets
  // Skriv + Bjud in); a person friend_list still has but my_friends dropped (blocked, removed) is not shown.
  // fr = null: no my_friends list (old server / odd answer) → the friend_list rows as before.
  function friendsMore(listBox, fr, reload, friendRow, again) {
    friends(Date.now() - flAt > 3000).then(function (d) {
      if (!d || !document.body.contains(listBox)) return;
      var people = (d.people || []).filter(function (p) { return p.friend_id != null; });   // friends2: friends only (0154)
      var byId = {}; (fr || []).forEach(function (f) { byId[String(f.id)] = f; });
      if (friendRow && fr) {   // fr null = near.js had no my_friends list: friend_list alone, as before
        var have = {}; people.forEach(function (p) { have[String(p.friend_id)] = 1; });
        var stale = people.some(function (p) { return !byId[String(p.friend_id)]; });
        var miss = (fr || []).filter(function (f) { return f && f.id != null && !have[String(f.id)]; });
        people = people.filter(function (p) { return !!byId[String(p.friend_id)]; });
        if ((stale || miss.length) && !again) setTimeout(function () { if (document.body.contains(listBox)) { flAt = 0; FL = null; friendsMore(listBox, fr, reload, friendRow, true); } }, 1200);
        if (!people.length) return;
      } else if (!people.length) return;
      listBox.innerHTML = "";
      listBox.classList.add("inv-flist");
      var isOut = function (p) { var nf = byId[String(p.friend_id)]; return (nf ? nf.out : p.out) ? 1 : 0; };
      people = people.slice().sort(function (a, b) { return isOut(b) - isOut(a); });   // design2 small fix 27: friends who are out come first
      people.forEach(function (p) {
        var li, nf = p.friend_id != null ? byId[String(p.friend_id)] : null;
        if (nf && friendRow) {
          li = friendRow(nf, function () { flAt = 0; reload(); });   // d-social: the row keeps its own status line (near.js: the state first, no emoji)
        } else {
          li = A.el("li", { class: "nr-frow inv-frow" + (p.out ? " out" : "") }, [
            A.el("span", { class: "st-dot" + (p.out ? " on" : ""), "aria-hidden": "true" }),
            A.el("span", { class: "nr-fmain" }, [A.el("b", { text: p.name || "?" }), statusEl(p)])
          ]);
          if (p.find_key && window.NEAR && window.NEAR.openFinder) {
            var fb = A.btn("", "btn-small nr-find-b", function () { if (window.HITTA && window.HITTA.where) window.HITTA.where(p.find_key, p.name); else window.NEAR.openFinder(p.find_key, p.name); });
            fb.innerHTML = saIc("compass");
            fb.setAttribute("aria-label", L("Hitta ", "Find ") + (p.name || "")); li.appendChild(fb);
          }
        }
        if (p.key) li.setAttribute("data-pkey", p.key);   // lane profile: near.js profTap opens the profile with this key
        var main = li.querySelector(".nr-fmain"), gl = groupsLine(p);
        // friends2 I-90: town + status + groups = ONE info text (max 2 lines, normal word wrap) under the name
        var sub0 = main && main.querySelector(":scope > small:not(.inv-fg)");
        if (main && sub0 && !main.querySelector(".nr-finfo")) { var fi = A.el("span", { class: "nr-finfo" }); main.insertBefore(fi, sub0); fi.appendChild(sub0); if (gl) fi.appendChild(gl); }
        else if (main && gl) main.appendChild(gl);
        // friends2 I-90: the near.js row drew its avatar with the my_friends key ("f" + id), which avatars_for never knows →
        // a letter disc for everyone. friend_list has the real key (olnu_inv_key): draw the avatar again with that key.
        var av0 = p.key ? li.querySelector(":scope > .av") : null;
        if (av0 && av0.getAttribute("data-avk") !== "f|" + p.key) av0.remove();
        // d-social (design 10): the row shows Hitta + "⋯". Skriv and Bjud in sit in a 2nd line of the same row (.nr-xacts)
        // that shows while the row's "⋯" menu is open (friends2.css: .nr-frow:has(+ .f2-menu)), with their words.
        var rm = li.querySelector(".nr-rm-b"), xa = A.el("span", { class: "nr-xacts" });
        try { var dmb = window.DM && window.DM.friendBtn ? window.DM.friendBtn(p) : null; if (dmb) { dmb.appendChild(A.el("span", { class: "nr-xl", text: L("Skriv", "Message") })); xa.appendChild(dmb); } } catch (e) {}   // 💬 Skriv
        xa.appendChild(inviteBtn(p));
        li.insertBefore(xa, rm ? rm.nextSibling : null);
        try { if (window.AVATAR && window.AVATAR.friendRow) window.AVATAR.friendRow(p, li); } catch (e) {}   // 👤 avatar
        listBox.appendChild(li);
      });
      if (friendRow) (miss || []).forEach(function (f) { listBox.appendChild(friendRow(f, function () { flAt = 0; reload(); })); });   // fixC N-04: never dropped
    });
  }
  // Fallback Vänner tab when near.js is missing: the merged list only.
  function plainFriends(box) {
    var list = A.el("ul", { class: "nr-flist" });
    box.appendChild(A.el("h3", { text: L("Mina vänner", "My friends") })); box.appendChild(list);
    list.appendChild(A.el("li", { class: "muted", text: "…" }));
    friends(true).then(function (d) {
      list.innerHTML = "";
      if (!d || !(d.people || []).length) { window.PN.fill.empty(list, d ? [] : ["friend_list"], { what: ["vännerna", "your friends"], fn: function () { box.innerHTML = ""; plainFriends(box); } }, function () { return A.el("li", { class: "muted", text: L("Inga vänner än. Gå med i en grupp!", "No friends yet.") }); }); return; }
      friendsMore(list, [], function () { box.innerHTML = ""; plainFriends(box); }, null);
    });
  }

  /* ---------- Grupper | Vänner tabs (groupsSheet hook; INVITE is last in mods, so it wraps the whole sheet) ---------- */
  var wantTab = null;
  // polish3 I-68 (owner): a tap on the Grupper button = the Grupper tab, never the last used one. Capture phase: runs before
  // the button opens the sheet. Other ways in keep their tab: openFriendsTab (?friends=1, ⚙️ Vänner), INBOX.open, ‹ back.
  document.addEventListener("click", function (e) {
    if (e.target && e.target.closest && e.target.closest("#btn-groups")) { wantTab = null; try { U.ls.set(TAB, "g"); } catch (x) {} }
  }, true);
  function groupsSheet(body) {
    if (!A || !A.LIVE) return;
    var kids = Array.prototype.slice.call(body.childNodes);
    var gPane = A.el("div", { class: "inv-pane", id: "inv-pane-g", role: "tabpanel" }), fPane = A.el("div", { class: "inv-pane", id: "inv-pane-f", role: "tabpanel" });
    kids.forEach(function (k) { gPane.appendChild(k); });
    var tab = wantTab || U.ls.get(TAB, "g") || "g"; wantTab = null;
    if (tab !== "f") tab = "g";
    var bar = A.el("div", { class: "tabs inv-tabs", role: "tablist", "aria-label": L("Grupper eller vänner", "Groups or friends") });
    var built = false;
    function show(t) {
      tab = t; U.ls.set(TAB, t);
      gPane.hidden = t !== "g"; fPane.hidden = t !== "f";
      bar.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-selected", String(b.getAttribute("data-t") === t)); });
      if (t === "f" && built) { try { if (window.NEAR && window.NEAR.refresh) window.NEAR.refresh(); } catch (e) {} }   // fixC N-04: the tab shows the server now
      if (t === "f" && !built) {
        built = true;
        try { if (window.NEAR && window.NEAR.buildFriends && window.NEAR.buildFriends(fPane)) return; } catch (e) {}
        plainFriends(fPane);
      }
    }
    [["g", L("👥 Grupper", "👥 Groups")], ["f", L("🤝 Vänner", "🤝 Friends")]].forEach(function (x) {
      bar.appendChild(A.el("button", { type: "button", role: "tab", "data-t": x[0], "aria-controls": "inv-pane-" + x[0], text: x[1], onclick: function () { show(x[0]); } }));
    });
    body.appendChild(bar); body.appendChild(gPane); body.appendChild(fPane);
    show(tab);
    quickBox(gPane);
  }
  function openFriendsTab() {
    if (!A || !A.LIVE || !A.showGroups) return false;
    wantTab = "f"; U.ls.set(TAB, "f");
    A.showGroups();
    return true;
  }

  /* ---------- E1 quick invite: map → Grupper → a group pill → the app in the share sheet = 3 taps (was 5) ----------
     The SAME links as the JOIN sheet (join.js openInvite): the link card when CARDS is on, else ?join=CODE / ?invite=1,
     plus &by=<my name>. Old and new app versions read these links, so an invite works on both. The QR + the group code
     stay one tap away (the QR button opens the JOIN sheet). No navigator.share → copy the text + link, one toast. */
  var QG = [], qBox = null, qObs = null;
  var QS = {
    g: [["Häng med i {g} på PintsNow. Ett tryck så ser du gänget på kartan:", "Join {g} on PintsNow. One tap and you see the gang on the map:"],
      ["{g} söker förstärkning. Tryck på länken så ä du med:", "{g} needs backup. Tap the link and you are in:"],
      ["Inkallelse till {g}! Länken här, inga frågor:", "You are drafted into {g}! Link here, no questions asked:"],
      ["Gänget i {g} ä på kartan. Kom med:", "The {g} gang is on the map. Come along:"]],
    a: [["Kolla PintsNow – kartan som visar var kompisarna ä ikväll:", "Check out PintsNow – the map that shows where your friends are tonight:"],
      ["Rekrytering pågår! PintsNow, kartan för gänget:", "Recruiting now! PintsNow, the map for the gang:"]],
    sub: [["Ensam på kartan? Kalla in förstärkning.", "Alone on the map? Call in backup."], ["Fler kompisar, roligare karta.", "More friends, a better map."],
      ["Rekrytera en kompis. Ingen mönstring krävs.", "Recruit a friend. No medical exam needed."]]
  };
  function qPick(key) { var x = pick("q" + key, QS[key]); return L(x[0], x[1]); }
  function cleanBy(s) { return String(s || "").replace(/[<>"'&\\\/]/g, "").replace(/\s+/g, " ").trim().slice(0, 24); }   // = join.js cleanBy
  function quickLink(g) {
    var code = g && g.code ? U.cleanCode(g.code) : "", by = cleanBy(myName() || U.ls.get("olnu.name", "")), C = window.CARDS, card = "";
    try { if (C && C.on && C.on()) card = code ? C.joinUrl(code) : C.inviteUrl(); } catch (e) {}
    var u = card || (location.origin + location.pathname + (code ? "?join=" + encodeURIComponent(code) : "?invite=1"));
    u = by ? u + (u.indexOf("?") >= 0 ? "&" : "?") + "by=" + encodeURIComponent(by) : u;
    return u + (u.indexOf("?") >= 0 ? "&" : "?") + "src=invite";   // growth1: = join.js withSrc (counted by js/srcount.js, 0550)
  }
  function qCopy(text, done) {
    var fb = function () {
      try {
        var t = A.el("textarea", { readonly: "", style: "position:fixed;top:-100px;opacity:0" }); t.value = text; document.body.appendChild(t);
        t.select(); var r = document.execCommand("copy"); t.remove(); if (r) done();
      } catch (e) {}
    };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done, fb); return; } } catch (e) {}
    fb();
  }
  // navigator.share runs inside the tap (iOS needs that): the link is built synchronously.
  function quickShare(g) {
    var url = quickLink(g), text = g ? fill(qPick("g"), { g: g.name || "PintsNow" }) : qPick("a");
    var copied = function () { try { A.toast(L("Länken ä kopierad. Klistra in den i chatten.", "Link copied. Paste it in the chat."), { id: "jn" }); } catch (e) {} };
    if (navigator.share) {
      try { navigator.share({ title: "PintsNow", text: text, url: url }).catch(function (e) { if (!e || e.name !== "AbortError") qCopy(text + " " + url, copied); }); return; } catch (e) {}
    }
    qCopy(text + " " + url, copied);
  }
  function qCollect() {
    var list = qBox && qBox.parentNode ? qBox.parentNode.querySelector(".glist") : null;
    if (!list) return;
    var cards = list.querySelectorAll(".gcard");
    if (!cards.length && list.children.length === 1 && list.textContent.trim() === "…") return;   // still loading: keep the last groups
    QG = [].map.call(cards, function (li) { return li.__invG || li.__g; }).filter(function (g) { return g && g.code; });
    qDraw();
  }
  function qDraw() {
    if (!qBox) return;
    var gs = QG.slice(0, 4), row = qBox.querySelector(".inv-q-row");
    // fixD P-29: the title is a whole phrase; "Till:" sits over the group pills (was "Bjud in en kompis till" + pills, read as cut off)
    qBox.querySelector(".inv-q-to").textContent = L("Bjud in en kompis", "Invite a friend");
    var lbl = qBox.querySelector(".inv-q-lbl");
    if (lbl) { lbl.textContent = L("Till:", "To:"); lbl.hidden = !gs.length; }
    row.innerHTML = "";
    (gs.length ? gs : [null]).forEach(function (g) {
      var name = g ? g.name || L("gruppen", "the group") : L("Dela länken till appen", "Share the app link");
      var b = A.el("button", { type: "button", class: "inv-q-p", "data-code": g ? U.cleanCode(g.code) : "",
        "aria-label": g ? L("Bjud in till ", "Invite to ") + name : L("Bjud in en kompis till PintsNow", "Invite a friend to PintsNow"),
        onclick: function () { quickShare(g); } }, [A.el("span", { class: "inv-q-pi", "aria-hidden": "true", html: saIc("share") }), A.el("span", { class: "inv-q-pt", text: name })]);
      row.appendChild(b);
    });
  }
  function quickBox(gPane) {
    if (qObs) { try { qObs.disconnect(); } catch (e) {} qObs = null; }
    var qr = A.el("button", { type: "button", class: "inv-q-qr", "aria-label": L("Visa QR-kod och gruppkod", "Show QR code and group code"), title: L("QR-kod", "QR code"), html: saIc("qr"),
      onclick: function () { var J = window.JOIN; if (!J) return; if (QG[0]) J.openGroup(QG[0], false); else J.openApp(); } });
    qBox = A.el("section", { class: "inv-q", "aria-label": L("Bjud in", "Invite") }, [
      A.el("div", { class: "inv-q-h" }, [A.el("span", { class: "inv-q-i", "aria-hidden": "true", html: saIc("user-plus") }),
        A.el("span", { class: "inv-q-t" }, [A.el("b", { class: "inv-q-to" }), A.el("small", { text: qPick("sub") })]), window.JOIN ? qr : null]),
      A.el("p", { class: "inv-q-lbl", hidden: "" }), A.el("div", { class: "inv-q-row" })]);
    var h3 = gPane.querySelector("h3");
    gPane.insertBefore(qBox, h3 || gPane.firstChild);
    qDraw();
    var list = gPane.querySelector(".glist");
    if (list && window.MutationObserver) { qObs = new MutationObserver(qCollect); qObs.observe(list, { childList: true }); }
    qCollect();
  }

  /* ---------- friend picker ---------- */
  function picker(box, opts) {
    opts = opts || {};
    var sel = {}, gsel = {};
    (opts.keys || []).forEach(function (k) { sel[k] = true; });
    var head = A.el("div", { class: "inv-pk-head" });
    var count = A.el("span", { class: "inv-pk-n" });
    var search = A.el("input", { class: "inp inv-pk-q", type: "search", placeholder: L("Sök kompis", "Search friends"), "aria-label": L("Sök kompis", "Search friends"), autocomplete: "off" });
    var gRow = A.el("div", { class: "inv-pk-groups" }), list = A.el("ul", { class: "inv-pk-list" });
    head.appendChild(A.el("b", { text: L("Vem bjuder du in?", "Who do you invite?") })); head.appendChild(count);
    box.appendChild(head); box.appendChild(search); box.appendChild(gRow); box.appendChild(list);
    list.appendChild(A.el("li", { class: "muted", text: "…" }));
    var people = [];
    function n() { return Object.keys(sel).filter(function (k) { return sel[k]; }).length; }
    function whole(g, mem, on) { gsel[g.id] = on; mem.forEach(function (p) { sel[p.key] = on; }); upd(); }
    function upd() {
      count.textContent = n() ? L(U.pl(n(), "vald", "valda"), n() + " picked") : "";   // fixC T-22: "1 vald"
      list.querySelectorAll("input[type=checkbox]").forEach(function (c) { c.checked = !!sel[c.value]; });
      gRow.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(!!gsel[b.getAttribute("data-g")])); });
      if (opts.onChange) opts.onChange(n());
    }
    function draw() {
      var q = String(search.value || "").toLowerCase().trim();
      if (!people.length && window.PN.fill.bad("friend_list")) { window.PN.fill.say(list, window.PN.fill.bad("friend_list"), { what: ["vännerna", "your friends"], fn: function () { ask(true); } }); return; }   // lane offline: a failed answer is never "Inga vänner än"
      list.innerHTML = "";
      var rows = people.filter(function (p) { return !q || String(p.name || "").toLowerCase().indexOf(q) >= 0; });
      if (!rows.length) { list.appendChild(A.el("li", { class: "muted", text: people.length ? L("Ingen med det namnet.", "No match.") : L("Inga vänner än. Gå med i en grupp eller lägg till med vänkod.", "No friends yet.") })); return; }
      rows.forEach(function (p) {
        var id = "inv-pk-" + p.key;
        var cb = A.el("input", { type: "checkbox", id: id, value: p.key });
        cb.checked = !!sel[p.key];
        cb.addEventListener("change", function () { sel[p.key] = cb.checked; upd(); });
        list.appendChild(A.el("li", { class: "inv-pk-row" + (p.out ? " out" : "") }, [
          A.el("label", { for: id }, [cb, window.PN && PN.pnav ? PN.pnav.el({ name: p.name, key: p.key, out: !!p.out }, 40) : null, A.el("span", { class: "inv-pk-main" }, [A.el("b", { text: p.name || "?" }),
            A.el("small", { class: "muted", text: statusText(p) + ((p.groups || []).length ? " · " + p.groups.map(function (g) { return g.name; }).slice(0, 2).join(", ") : "") })])])
        ]));
      });
    }
    search.addEventListener("input", draw);
    function ask(force) { friends(force).then(got); }
    function got(d) {
      people = d ? d.people || [] : [];
      gRow.innerHTML = "";
      ((d && d.groups) || []).forEach(function (g) {
        var mem = people.filter(function (p) { return (p.groups || []).some(function (x) { return String(x.id) === String(g.id); }); });
        if (!mem.length) return;
        gRow.appendChild(A.el("button", { type: "button", class: "chip inv-pk-g", "data-g": String(g.id), "aria-pressed": "false",
          text: L("Hela ", "All of ") + g.name + " (" + mem.length + ")", onclick: function () { whole(g, mem, !gsel[g.id]); } }));
        if (box.__g && String(box.__g.id) === String(g.id)) whole(g, mem, true);   // lane chat F1: opened from a group's page = that group is chosen
      });
      draw(); upd();
    }
    ask(false);
    return {
      keys: function () { return Object.keys(sel).filter(function (k) { return sel[k]; }); },
      groupIds: function () { return Object.keys(gsel).filter(function (g) { return gsel[g]; }); },
      count: n
    };
  }

  /* ---------- 📨 create ---------- */
  function nearNamed(lat, lng) {
    try { var n = window.BARS && window.BARS.nearestNamed ? window.BARS.nearestNamed(lat, lng, 60) : null; if (n && n.spot) return n.spot; } catch (e) {}
    try {
      var x = window.BARS.nearby(lat, lng, 60, 1, { places: true, placeM: 60, maxPlaces: 1 })[0];
      return x ? x.bar : null;
    } catch (e) { return null; }
  }
  function isBar(spot) { return !!(spot && spot.id != null && !/^pl_/.test(String(spot.id)) || (spot && spot.type && !/restaurant|fast_food|cafe/.test(spot.type))); }
  function homeLabel() { return L("Hemma hos ", "At ") + (myName() || L("mig", "mine")); }
  function autoTitle(o) {
    if (o.event) { var pl = placeOf(o.event), et = cleanTitle(o.event.title, pl); return (KIND[o.event.kind] || "📅") + " " + et + (hasPlace(et, pl) || /^(På TV|On TV)$/i.test(pl) ? "" : L(" på ", " at ") + pl); }
    if (o.bar) return "🍺 " + (o.bar.name || L("Krogen", "The bar"));
    if (o.label) return (/^Hemma|^At /.test(o.label) ? "🏠 " : "📍 ") + o.label;
    return "🍺 " + L("Öl", "Beer");
  }
  function where() {
    try { var l = A.lastLoc && A.lastLoc(); if (l && isFinite(l.lat)) return { lat: +l.lat, lng: +l.lng }; } catch (e) {}
    try { var c = A.map.getCenter(); return { lat: c.lat, lng: c.lng }; } catch (e) {}
    return { lat: 60.1496, lng: 15.1878 };
  }
  // d-social (design 11, I-114): "När?" = quick choices on the real time field (the ONE segmented control). A choice writes
  // the field; the field is what is sent, as before. "Nu" and "Om 30 min" are counted again at the send (value()).
  // The start value is the old default (tonight 20:00, or the event's time): it is "Ikväll 20" or "Välj tid" with the field in view.
  // now = the place is open: "Nu" is the start value (bars-i: "Bjud in hit" means come here now)
  function whenPick(at, isEvent, now) {
    var el = A.el, mode = "pick";
    var when = el("input", { class: "inp inv-when-f", type: "datetime-local", value: localInput(at), "aria-label": L("Välj tid", "Pick a time") });
    var eve = new Date(); eve.setHours(20, 0, 0, 0);
    var quick = function (k) { return k === "now" ? new Date() : k === "30" ? new Date(Date.now() + 30 * 60e3) : eve; };
    var wq = el("div", { class: "ds-seg inv-wq", role: "radiogroup", "aria-label": L("När?", "When?") });
    var set = function (k, user) {
      mode = k;
      if (k !== "pick") when.value = localInput(quick(k));
      when.hidden = k !== "pick";
      wq.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-checked", String(b.getAttribute("data-w") === k)); });
      if (k === "pick" && user) { try { when.focus(); if (when.showPicker) when.showPicker(); } catch (e) {} }
    };
    [["now", L("Nu", "Now")], ["30", L("Om 30 min", "In 30 min")], ["eve", L("Ikväll 20", "Tonight 20")], ["pick", L("Välj tid", "Pick a time")]].forEach(function (x) {
      if (x[0] === "eve" && eve.getTime() <= Date.now()) return;   // 20:00 has passed
      wq.appendChild(el("button", { type: "button", role: "radio", "data-w": x[0], "aria-checked": "false", text: x[1], onclick: function () { set(x[0], true); } }));
    });
    set(now ? "now" : !isEvent && at.getTime() === eve.getTime() && eve.getTime() > Date.now() ? "eve" : "pick", false);
    return { box: wq, field: when, say: function () { return mode === "now" ? L("Nu", "Now") : whenText(new Date(when.value).toISOString()); }, value: function () { if (mode === "now" || mode === "30") when.value = localInput(quick(mode)); return when.value; } };
  }
  // bars-i (2 Jan 2027: "still five boxes to fill for 'come here now'"): the bar or the event is known = nothing to fill in. One line says what
  // goes out ("Öl på La Parma", "Nu"), "Ändra" puts the fields in its place. Only the friends and Skicka are left.
  function openNow(bar) { try { var s = window.OPPET.barStatus(bar); return !s || !s.known || !!s.open; } catch (e) { return true; } }
  function foldFields(body, what, when) {
    var el = A.el, box = el("div", { class: "inv-fields", hidden: "" }); while (body.firstChild) box.appendChild(body.firstChild);
    var row = el("button", { type: "button", class: "inv-sum", onclick: function () { row.remove(); box.hidden = false; } }, [el("span", { class: "inv-sum-i", "aria-hidden": "true", html: saIc("mail") }),
      el("span", { class: "inv-sum-t" }, [el("b", { text: what }), el("small", { text: when })]), el("span", { class: "inv-sum-e", text: L("Ändra", "Change") })]);
    body.appendChild(row); body.appendChild(box);
  }
  // o: {event, bar, lat, lng, label, custom, keys, who, kind, g (the group it was opened from)}
  function openCreate(o) {
    if (!A || !A.LIVE) return;
    o = o || {};
    if (o.event && !o.bar) { try { o.bar = o.event.bar_id && window.BARS.byId(o.event.bar_id); } catch (e) {} }
    if (!o.bar && !o.event && o.lat != null) {
      var nn = nearNamed(o.lat, o.lng);
      if (nn) { if (isBar(nn) && nn.id != null) o.bar = nn; else o.label = o.label || nn.name; }
    }
    A.withName(function () {
      A.openSheet(o.custom ? L("📨 Skapa event här", "📨 Create an event here") : L("📨 Bjud in", "📨 Invite"), function (sheetBody) {
        // d-social (design 11, I-114): a calmer form: ONE label style, no emoji inside a field, quick time choices on the
        // real time field, a round check mark for a chosen friend (invite.css ".inv-form"). The RPC gets what it got before.
        var el = A.el, body = el("div", { class: "inv-form" });
        sheetBody.appendChild(body);
        var st = { lat: null, lng: null, bar: o.bar || null, label: o.label || null, spot: "bar", kind: o.kind || (o.event ? o.event.kind : o.custom ? "party" : "beer"), titleTouched: false };
        if (o.event) { st.lat = o.event.lat; st.lng = o.event.lng; }
        else if (st.bar) { st.lat = st.bar.lat; st.lng = st.bar.lng; }
        else if (o.lat != null) { st.lat = o.lat; st.lng = o.lng; st.spot = "spot"; st.label = st.label || homeLabel(); }
        var title = el("input", { class: "inp inv-title", maxlength: "80", "aria-label": L("Titel", "Title"),
          placeholder: o.custom ? L("t.ex. Grillkväll, Förfest, Kräftskiva", "e.g. BBQ, pre-party") : "" });
        title.addEventListener("input", function () { st.titleTouched = true; });
        // the field shows the title without its emoji; an untouched title is sent as before (with it)
        function retitle() { if (!st.titleTouched && !o.custom) title.value = stripEmoji(autoTitle({ event: o.event, bar: st.bar, label: st.label })); }
        if (o.custom) title.value = ""; else retitle();
        body.appendChild(el("label", { class: "ev-l", text: L("Vad?", "What?") })); body.appendChild(title);
        if (o.custom) {
          var chips = el("div", { class: "ev-kinds" });
          MY_KINDS.forEach(function (k) {
            chips.appendChild(el("button", { type: "button", class: "chip ev-k", "aria-pressed": String(st.kind === k[0]), text: L(k[1], k[2]), onclick: function (ev) {
              st.kind = k[0]; chips.querySelectorAll(".ev-k").forEach(function (x) { x.setAttribute("aria-pressed", String(x === ev.currentTarget)); });
            } }));
          });
          body.appendChild(chips);
        }
        // When
        var at = o.event ? new Date(o.event.starts_at) : defaultStart();
        body.appendChild(el("label", { class: "ev-l", text: L("När?", "When?") }));
        var wp = whenPick(at, !!o.event, !o.event && !o.custom && !!st.bar && openNow(st.bar));
        body.appendChild(wp.box); body.appendChild(wp.field);
        // Where
        body.appendChild(el("label", { class: "ev-l", text: L("Var?", "Where?") }));
        var whereBox = el("div", { class: "inv-where" }), labelInp = el("input", { class: "inp inv-label", maxlength: "60", "aria-label": L("Platsens namn", "Place name") });
        labelInp.addEventListener("input", function () { st.label = labelInp.value.trim() || homeLabel(); retitle(); });
        body.appendChild(whereBox);
        // fixC N-16: the GPS step (a pick in Var?, or Skicka while "Här där jag ä (GPS)" is the shown choice)
        var gpsBusy = false;
        function gpsPick(s, k0, then) {
          if (gpsBusy) return; gpsBusy = true;
          if (s) s.disabled = true;
          A.getPosition().then(function (pos) {
            gpsBusy = false; if (s) s.disabled = false;
            if (pos.coords.accuracy > 100) { A.toast(L("Vi vet inte exakt var du är. Välj krog eller tryck på kartan.", "Not sure where you are. Pick a bar or tap the map."), { err: true }); if (s && k0) s.value = k0; if (then) then(false); return; }   // T17 spec B
            st.lat = +pos.coords.latitude.toFixed(5); st.lng = +pos.coords.longitude.toFixed(5);
            var nn = nearNamed(st.lat, st.lng);
            if (nn && isBar(nn) && nn.id != null) { st.bar = nn; st.label = null; st.spot = "bar"; }
            else { st.bar = null; st.label = nn ? nn.name : homeLabel(); st.spot = "here"; }
            retitle(); drawWhere();
            if (then) then(true);
          }, function (e) { gpsBusy = false; if (s) s.disabled = false; try { A.locError(e); } catch (x2) {} if (s && k0) s.value = k0; if (then) then(false); });
        }
        function drawWhere() {
          whereBox.innerHTML = "";
          if (o.event) { whereBox.appendChild(el("p", { class: "inv-place", text: placeOf(o.event) })); return; }
          var opts = [], p0 = st.lat != null ? { lat: st.lat, lng: st.lng } : where();
          if (st.bar) opts.push({ k: "b:" + st.bar.id, t: st.bar.name, bar: st.bar });
          else if (st.lat != null) opts.push({ k: "pt", t: st.label || homeLabel() });
          opts.push({ k: "gps", t: L("Där jag är nu", "Where I am now") });
          try {
            window.BARS.nearby(p0.lat, p0.lng, 1500, 8, {}).forEach(function (x) {
              if (!st.bar || String(x.bar.id) !== String(st.bar.id)) opts.push({ k: "b:" + x.bar.id, t: x.bar.name, bar: x.bar });
            });
          } catch (e) {}
          var s = el("select", { class: "inp inv-sel", "aria-label": L("Var?", "Where?") });
          opts.forEach(function (x) { s.appendChild(el("option", { value: x.k, text: x.t })); });
          s.value = opts[0] ? opts[0].k : "gps";
          s.addEventListener("change", function () {
            var x = opts.filter(function (y) { return y.k === s.value; })[0];
            if (!x) return;
            if (x.k === "gps") { gpsPick(s, opts[0].k, null); return; }
            if (x.bar) { st.bar = x.bar; st.lat = x.bar.lat; st.lng = x.bar.lng; st.label = null; st.spot = "bar"; }
            retitle(); drawWhere();
          });
          whereBox.appendChild(s);
          if (!st.bar && st.lat != null) {
            labelInp.value = st.label || homeLabel();
            whereBox.appendChild(labelInp);
            whereBox.appendChild(el("p", { class: "muted inv-hint", text: L("🔒 Privat: bara de inbjudna ser platsen och inbjudan.", "🔒 Private: only invited people see it.") }));
          }
          if (st.lat == null) whereBox.appendChild(el("p", { class: "muted inv-hint", text: L("Välj en krog, eller platsen där du är. Tips: långtryck på kartan för valfri plats.", "Pick a bar or the place where you are. Tip: long-press the map for any place.") }));
        }
        drawWhere();
        // Note
        var note = el("input", { class: "inp inv-note-f", maxlength: "200", placeholder: L("T.ex. Jag bjuder på första", "E.g. The first one is on me"), "aria-label": L("Meddelande", "Note") });
        body.appendChild(el("label", { class: "ev-l", text: L("Meddelande (valfritt)", "Note (optional)") })); body.appendChild(note);
        var fast = !o.custom && !!(o.event || st.bar);
        if (fast) foldFields(body, o.event ? title.value : (window.OLNU_STORE ? L("Ses på ", "Meet at ") : L("Öl på ", "Beer at ")) + (window.PN.barkit ? window.PN.barkit.short(st.bar.name) : st.bar.name), wp.say());
        // People
        var pkBox = el("div", { class: "inv-pk" }); pkBox.__g = o.g;
        body.appendChild(pkBox);
        var go = A.btn(L("📨 Skicka inbjudan", "📨 Send invite"), "btn-amber btn-block inv-send", function () { if (pk.count()) send(); else window.HANDS.say(go, L("Välj minst en person.", "Choose at least one person.")); });
        var pk = picker(pkBox, { keys: o.keys, onChange: function (n) { go.textContent = L("📨 Skicka inbjudan", "📨 Send invite") + (n ? " (" + n + ")" : ""); if (grey) grey(); } });
        var grey = window.HANDS.needs(go, function () { return pk.count() > 0; });   // lane hands (T1-buttons 15): grey, but a tap says what is missing
        body.appendChild(el("p", { class: "muted inv-hint", text: fast ? L("De inbjudna kan bjuda in sina vänner.", "Invited people can invite their friends.") : L("Bara dina vänner och gruppkompisar kan bjudas in. De inbjudna kan bjuda in sina vänner.", "Only friends and group-mates. Invited people can invite their friends.") }));
        body.appendChild(go);
        function send() {
          var tv = (title.value || "").trim(), auto = o.custom ? "" : autoTitle({ event: o.event, bar: st.bar, label: st.label });
          var t = !o.custom && (!tv || tv === stripEmoji(auto)) ? auto : tv;   // an untouched title = the old value (with its emoji)
          if (!t) { A.toast(L("Skriv vad som händer.", "Write what is happening."), { err: true }); title.focus(); return; }
          if (st.lat == null && !o.event) {
            var wsel = whereBox.querySelector(".inv-sel");
            if (wsel && wsel.value === "gps") {   // fixC N-16: the shown default is the real choice
              go.disabled = true;
              gpsPick(wsel, "gps", function (okPos) { go.disabled = false; if (okPos && st.lat != null) send(); });
              return;
            }
            A.toast(L("Välj var.", "Pick a place."), { err: true }); return;
          }
          var d = new Date(wp.value());
          var params = { p_title: t.slice(0, 80), p_starts_at: isFinite(d) ? d.toISOString() : null, p_keys: pk.keys(), p_group_ids: pk.groupIds(),
            p_bar_id: st.bar ? String(st.bar.id) : (o.event && o.event.bar_id) || null,
            p_place: String(st.bar ? st.bar.name : o.event ? placeOf(o.event) : st.label || "").slice(0, 60) || null,
            p_lat: st.lat, p_lng: st.lng, p_note: note.value.trim() || null, p_kind: st.kind || null,
            p_event_id: o.event && o.event.id && !o.event.pending ? o.event.id : null,
            p_spot: st.bar || o.event ? "bar" : st.spot === "here" ? "here" : "spot",
            p_group_id: pk.groupIds()[0] || null, p_name: myName() };
          go.disabled = true;
          // left T-05b: Regler first, THEN the post ("Int' nu" = nothing sent, the form stays)
          Promise.resolve(window.SAFETY && window.SAFETY.ensureTerms ? window.SAFETY.ensureTerms() : true).then(function (okT) { return okT ? call("invite_create", params) : { tx: 1 }; }).then(function (r) {
            go.disabled = false;
            if (r.tx) return;
            if (r.error) { A.toast(r.off ? errText("error") : errText(codeOf(r.error)), { err: true }); return; }
            var j = A.parseData(r.data);
            push({ event: "invite", invite_id: j.id });
            try { window.FX.vibrate([20, 40, 20]); window.FX.sound.ok(); } catch (e) {}
            A.toast(sv() ? fill(pick("sent", T.sent), { n: j.added || pk.count() }) : "📨 Invite sent to " + (j.added || pk.count()) + ".", { cls: "skal" });
            poll(true);
            showInvite(j);
          });
        }
        setTimeout(function () { if (o.custom) title.focus(); }, 60);
      }, { now: true });
    });
  }

  /* ---------- 📨 view ---------- */
  function openInvite(id, answer) {
    if (!A || !A.LIVE) return;
    var go = function () {
      call("invite_get", { p_id: +id }).then(function (r) {
        if (r.error) { A.toast(r.off ? errText("error") : errText(codeOf(r.error)), { err: true }); return; }
        var j = A.parseData(r.data);
        if (answer && /^(yes|no|maybe)$/.test(answer) && j.live && j.my_answer !== answer && !j.mine) { doAnswer(j, answer, true); return; }
        showInvite(j);
      });
    };
    go();
  }
  var viewTimer = null;
  function showInvite(j) {
    A.openSheet((KIND[j.kind] && !/^\p{Extended_Pictographic}/u.test(j.title) ? KIND[j.kind] + " " : "") + j.title, function (body) { drawInvite(body, j); }, {
      now: true, onClose: function () { if (viewTimer) { clearInterval(viewTimer); viewTimer = null; } } });
    if (viewTimer) clearInterval(viewTimer);
    viewTimer = setInterval(function () {
      if (document.hidden || !document.querySelector(".inv-view[data-id='" + j.id + "']")) return;
      call("invite_get", { p_id: j.id }).then(function (r) {
        if (r.error) return;
        var box = document.querySelector(".inv-view[data-id='" + j.id + "']");
        if (box) { var b = box.parentNode; b.innerHTML = ""; drawInvite(b, A.parseData(r.data)); }
      });
    }, 20000);
  }
  function routeUrl(j) { return "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(j.lat + "," + j.lng); }
  function drawInvite(body, j) {
    var el = A.el;
    var box = el("div", { class: "inv-view", "data-id": String(j.id) });
    body.appendChild(box);
    var dt = Date.parse(j.starts_at) - Date.now();
    var cd = !j.live ? L("Slut", "Over") : dt > 0 ? L("⏳ om ", "⏳ in ") + untilText(dt) : dt > -6 * 3600e3 ? L("🍻 pågår nu", "🍻 on now") : "";
    if (j.status === "cancelled") cd = L("🚫 Inställd", "🚫 Cancelled");
    box.appendChild(el("div", { class: "inv-when" }, [el("b", { text: whenText(j.starts_at) }), el("span", { class: "inv-cd" + (dt > 0 && dt < 3600e3 ? " soon" : ""), text: cd })]));
    var placeRow = el("div", { class: "inv-placerow" }, [el("span", { class: "inv-place", text: "📍 " + placeOf(j) })]);
    if (isFinite(j.lat) && j.lat != null) {
      placeRow.appendChild(el("a", { class: "btn btn-small inv-route", href: routeUrl(j), target: "_blank", rel: "noopener", text: L("🧭 Vägen dit", "🧭 Route") }));
      placeRow.appendChild(A.btn(L("🗺️ Karta", "🗺️ Map"), "btn-small", function () {
        A.closeSheet();
        var b = null; try { b = j.bar_id && window.BARS.byId(j.bar_id); } catch (e) {}
        if (b && A.openBar) A.openBar(b); else A.flyTo(j.lat, j.lng, 17);
      }));
    }
    box.appendChild(placeRow);
    box.appendChild(el("p", { class: "muted inv-from", text: (j.mine ? L("Din inbjudan", "Your invite") : L("Från ", "From ") + (j.creator_name || "?")) +
      (j.group_name ? " · 👥 " + j.group_name : "") + (j.spot !== "bar" ? L(" · 🔒 privat plats", " · 🔒 private spot") : "") }));
    if (j.note) box.appendChild(el("p", { class: "inv-note", text: "💬 " + j.note }));
    // Answer
    if (j.live && j.status === "open" && !j.mine) {
      var seg = el("div", { class: "tabs inv-ans", role: "radiogroup", "aria-label": L("Ditt svar", "Your answer") });
      [["yes", L("✅ Kommer", "✅ Coming")], ["maybe", L("🤔 Kanske", "🤔 Maybe")], ["no", L("❌ Kan int'", "❌ Can't")]].forEach(function (a) {
        seg.appendChild(el("button", { type: "button", role: "radio", "aria-checked": String(j.my_answer === a[0]), "aria-selected": String(j.my_answer === a[0]),
          "data-a": a[0], text: a[1], onclick: function (ev) { doAnswer(j, a[0], false, ev.currentTarget); } }));
      });
      box.appendChild(seg);
    }
    try { if (window.EVCHAT && window.EVCHAT.inviteBox) window.EVCHAT.inviteBox(box, j); } catch (e) {}
    try { if (window.EVLINK && window.EVLINK.inviteBox) window.EVLINK.inviteBox(box, j); } catch (e) {}   // social2
    // People
    var groups = [["yes", L("✅ Kommer", "✅ Coming")], ["maybe", L("🤔 Kanske", "🤔 Maybe")], ["none", L("⏳ Int' svarat", "⏳ No answer")], ["no", L("❌ Kan int'", "❌ Can't")]];
    groups.forEach(function (g) {
      var ps = (j.people || []).filter(function (p) { return p.answer === g[0]; });
      if (!ps.length) return;
      box.appendChild(el("div", { class: "inv-ppl inv-" + g[0] }, [el("span", { class: "inv-ppl-h", text: g[1] + " " + ps.length }),
        el("span", { class: "inv-ppl-n", text: ps.map(function (p) { return (p.is_me ? L("du", "you") : p.name) + (p.is_creator ? " 👑" : "") + (p.by ? " (" + L("via ", "via ") + p.by + ")" : ""); }).join(", ") })]));
    });
    var row = el("div", { class: "row inv-acts" });
    if (j.can_add) row.appendChild(A.btn(L("📨 Bjud in fler", "📨 Invite more"), "btn-small btn-amber", function () { addMore(j); }));
    if (j.mine && j.live && j.status === "open") {
      var cx = A.btn(L("Ställ in", "Cancel"), "btn-small btn-ghost inv-cancel", function () {
        if (box.querySelector(".confirm")) return;
        box.appendChild(el("div", { class: "confirm" }, [el("p", { text: L("Ställa in " + j.title + "? De inbjudna ser det i appen.", "Cancel " + j.title + "?") }),
          el("div", { class: "row" }, [A.btn(L("Nej", "No"), "btn-small", function (ev) { ev.currentTarget.closest(".confirm").remove(); }),
            A.btn(L("Ja, ställ in", "Yes, cancel"), "btn-small btn-danger", function () {
              call("invite_cancel", { p_id: j.id }).then(function (r) {
                if (r.error) { A.toast(errText(codeOf(r.error)), { err: true }); return; }
                A.toast(pick("cx", sv() ? T.cancelled : ["Cancelled."])); poll(true); A.closeSheet();
              });
            })])]));
      });
      row.appendChild(cx);
    }
    if (row.childNodes.length) box.appendChild(row);
    box.appendChild(el("p", { class: "muted inv-hint", text: L("🔒 Bara de inbjudna ser den här inbjudan. Slutar 6 tim efter start.", "🔒 Only invited people see this. Ends 6 h after the start.") }));
  }
  function doAnswer(j, a, openAfter, b) {
    if (b) b.disabled = true;
    call("invite_answer", { p_id: j.id, p_answer: a }).then(function (r) {
      if (b) b.disabled = false;
      if (r.error) { A.toast(errText(codeOf(r.error)), { err: true }); return; }
      var d = A.parseData(r.data);
      if (d.push_yes) push({ event: "invite_yes", invite_id: j.id });
      A.toast(sv() ? pick("a" + a, T[a]) : a === "yes" ? "✅ You're in!" : a === "maybe" ? "🤔 Maybe." : "❌ Noted.", { cls: a === "yes" ? "skal" : "" });
      try { window.FX.vibrate(a === "yes" ? [20, 40, 20] : 15); } catch (e) {}
      poll(true);
      var box = document.querySelector(".inv-view[data-id='" + j.id + "']");
      if (box && !openAfter) { var p = box.parentNode; p.innerHTML = ""; drawInvite(p, d); }
      else showInvite(d);
    });
  }
  function addMore(j) {
    A.openSheet(L("📨 Bjud in fler", "📨 Invite more"), function (body) {
      body.appendChild(A.el("p", { class: "muted", text: j.title + " · " + whenText(j.starts_at) }));
      var go = A.btn(L("📨 Skicka", "📨 Send"), "btn-amber btn-block", function () {
        if (!pk.count()) { window.HANDS.say(go, L("Välj minst en person.", "Choose at least one person.")); return; }
        go.disabled = true;
        call("invite_add", { p_id: j.id, p_keys: pk.keys(), p_group_ids: pk.groupIds(), p_name: myName() }).then(function (r) {
          go.disabled = false;
          if (r.error) { var c = codeOf(r.error); A.toast(c === "no_invitees" ? L("Dom ä redan inbjudna.", "Already invited.") : errText(c), { err: true }); return; }
          var d = A.parseData(r.data);
          push({ event: "invite", invite_id: j.id });
          A.toast(sv() ? fill(pick("add", T.added), { n: d.added || 0 }) : "📨 " + (d.added || 0) + " more invited.");
          showInvite(d);
        });
      });
      var pk = picker(body, { onChange: function (n) { go.textContent = L("📨 Skicka", "📨 Send") + (n ? " (" + n + ")" : ""); if (grey) grey(); } });
      var grey = window.HANDS.needs(go, function () { return pk.count() > 0; });
      body.appendChild(A.el("p", { class: "muted inv-hint", text: L("Redan inbjudna hoppas över.", "Already invited people are skipped.") }));
      body.appendChild(go);
    }, { now: true });
  }

  /* ---------- bar sheet: "📨 Bjud in hit" + 📅 Kommande + my invites here ---------- */
  function evRows() { try { return (window.EVENTS && window.EVENTS._cache && window.EVENTS._cache().rows) || []; } catch (e) { return []; } }
  function barHTML(bar) {
    if (!A || !A.LIVE || !bar || bar.id == null || off.invite_create) return "";
    var id = String(bar.id), h = "";
    var mineHere = INV.filter(function (x) { return x.live && x.status === "open" && String(x.bar_id || "") === id && x.my_answer !== "no"; })[0];
    var up = evRows().filter(function (e) { return String(e.bar_id || "") === id && !e.pending && dayDiff(e.starts_at) >= 1; }).slice(0, 3);
    // social-a R1-04: PNI icons (mail, calendar), no emoji in the bar sheet chrome
    var left = mineHere ? '<button type="button" class="inv-lnk" data-invopen="' + esc(String(mineHere.id)) + '">' + saIc("mail", "pi-lead") +
        esc(whenText(mineHere.starts_at) + " · " + mineHere.yes + L(" kommer", " coming")) + "</button>"
      : up.length ? '<span class="inv-up-h">' + saIc("calendar", "pi-lead") + esc(L("Kommande här", "Coming up here")) + "</span>" : "";
    h += '<div class="ev-line inv-line' + (left ? "" : " solo") + '"><div class="inv-top"><span class="ev-l-t">' + left + "</span>" +
      '<button type="button" class="btn btn-small inv-here" data-invbar="' + esc(id) + '">' + saIc("mail", "pi-lead") + esc(L("Bjud in hit", "Invite here")) + "</button></div>";
    if (up.length) {
      if (mineHere) h += '<span class="inv-up-h">' + saIc("calendar", "pi-lead") + esc(L("Kommande här", "Coming up here")) + "</span>";
      h += up.map(function (e) {
        return '<span class="inv-up-r"><span>' + esc(weekday(e.starts_at) + " " + hhmm(e.starts_at) + " · " + cleanTitle(e.title, e.place)) + "</span>" +
          '<button type="button" class="btn btn-small inv-ev" data-invev="' + esc(String(e.id)) + '" aria-label="' + esc(L("Bjud in till ", "Invite to ") + e.title) + '">' + saIc("mail") + "</button></span>";
      }).join("");
    }
    h += "</div>";
    return h;
  }
  function evById(id) { return evRows().filter(function (e) { return String(e.id) === String(id); })[0] || null; }
  function evButton(e) {
    if (!A || !A.LIVE || off.invite_create || !e || e.pending) return null;
    var b = A.btn("📨", "btn-small inv-ev", function (ev) { ev.stopPropagation(); openCreate({ event: e }); });
    b.setAttribute("aria-label", L("Bjud in till ", "Invite to ") + e.title); b.title = L("Bjud in", "Invite");
    return b;
  }
  function onDocClick(e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-invbar], [data-invev], [data-invopen]") : null;
    if (!t || !A) return;
    e.preventDefault(); e.stopPropagation();
    try { A.map.closePopup(); } catch (x) {}
    if (t.hasAttribute("data-invopen")) { openInvite(t.getAttribute("data-invopen")); return; }
    if (t.hasAttribute("data-invev")) { var ev = evById(t.getAttribute("data-invev")); if (ev) openCreate({ event: ev }); return; }
    var bar = null; try { bar = window.BARS.byId(t.getAttribute("data-invbar")); } catch (x) {}
    if (bar) openCreate({ bar: bar });
  }

  /* ---------- ticker: events + invites, ~1 in 4 on a quiet night, never two in a row ---------- */
  var cycle = 0, lastWasEv = false, tkUsed = [];
  function isEv(x) { return /^(ev|inv)/.test(String(x && x.k || "")); }
  function quietNight(beers, ctx) {
    var c = ctx && ctx.center, n = 0;
    (beers || []).forEach(function (b) { if (!c || U.haversine(c.lat, c.lng, b.lat, b.lng) <= 5000) n++; });
    return n < 5;
  }
  function tkLine(key, list, d) { var s = fill(pick(key, list), d); return s.replace("{Dag}", ""); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function tickerPool(quiet) {
    var out = [], now = Date.now();
    if (!sv()) return out;
    evRows().forEach(function (e) {
      if (e.pending) return;
      var st = Date.parse(e.starts_at); if (!(st > now - 2 * 3600e3)) return;
      var dd = dayDiff(e.starts_at), d = { title: e.title, bar: placeOf(e), tid: hhmm(e.starts_at), dag: dayPhrase(e.starts_at), Dag: cap(dayPhrase(e.starts_at)) };
      var key = dd === 0 ? "tkTonight" : dd === 1 ? "tkTomorrow" : dd <= 6 ? (quiet && Math.random() < 0.4 ? "tkQuiet" : "tkLater") : null;
      if (!key) return;
      out.push({ k: "evMix", text: fill(pick(key, T[key]), d), cls: "", t: e.title, w: dd === 0 ? 3 : dd === 1 ? 2 : 1 });
    });
    INV.forEach(function (x) {
      if (!x.live || x.status !== "open" || x.my_answer === "no") return;
      var st = Date.parse(x.starts_at); if (!(st > now - 3600e3)) return;
      var d = { title: shortTitle(x), bar: placeOf(x), tid: hhmm(x.starts_at), dag: dayPhrase(x.starts_at), n: x.yes | 0, m: x.maybe | 0, grupp: x.group_name || "", om: untilText(st - now) };
      var key = st - now < 3 * 3600e3 && st > now ? "tkSoon" : x.group_name ? (Math.random() < 0.6 ? "tkInvG" : "tkInv") : "tkInv";
      out.push({ k: "invMix", text: fill(pick(key, T[key]), d), cls: "tk-friend", t: x.title, w: 3 });
    });
    out.sort(function (a, b) { return (tkUsed.indexOf(a.text) >= 0) - (tkUsed.indexOf(b.text) >= 0) || b.w - a.w || Math.random() - 0.5; });
    return out;
  }
  function mixEvents(out, beers, ctx) {
    if (!Array.isArray(out) || !out.length) return out;
    cycle++;
    var quiet = quietNight(beers, ctx), ev = out.filter(isEv), non = out.filter(function (x) { return !isEv(x); });
    var target = quiet ? (out.length >= 4 ? (cycle % 2 ? 2 : 1) : 1) : Math.min(ev.length, 2);
    if (ev.length > target) ev = ev.slice(0, target);
    if (quiet && ev.length < target) {
      var have = {}; out.forEach(function (x) { have[x.text] = 1; });
      tickerPool(true).forEach(function (p) {
        if (ev.length >= target || have[p.text]) return;
        if (ev.some(function (x) { return p.t && String(x.text).indexOf(p.t) >= 0; })) return;
        ev.push({ text: p.text, cls: p.cls, k: p.k }); have[p.text] = 1;
        tkUsed.push(p.text); if (tkUsed.length > 30) tkUsed.shift();
      });
      // Room: replace general filler first, never the last dead-town joke.
      while (non.length + ev.length > 6) {
        var ix = -1;
        for (var i = non.length - 1; i >= 0; i--) if (!/^(townQuiet|calm)$/.test(String(non[i].k)) && !/tk-friend|tk-me/.test(non[i].cls || "")) { ix = i; break; }
        if (ix < 0) ix = non.length - 1;
        non.splice(ix, 1);
      }
    }
    if (!non.length) return ev.slice(0, 1);
    while (ev.length > non.length) ev.pop();
    // Spread: every cycle starts with a normal line, an event line never follows another one.
    var res = [], gap = ev.length ? Math.max(1, Math.floor(non.length / ev.length)) : 0, ei = 0;
    non.forEach(function (x, i) {
      res.push(x);
      if (ei < ev.length && (i + 1) % gap === 0) res.push(ev[ei++]);
    });
    while (ei < ev.length) res.push(ev[ei++]);
    for (var j = 1; j < res.length; j++) if (isEv(res[j]) && isEv(res[j - 1])) { res.splice(j, 1); j--; }
    if (lastWasEv && res.length && isEv(res[0])) res.push(res.shift());
    lastWasEv = res.length ? isEv(res[res.length - 1]) : false;
    return res;
  }
  function wrapNews() {
    var N = window.NEWS;
    if (!N || N._invWrapped || typeof N.build !== "function") return;
    var b0 = N.build;
    N.build = function (beers, ctx) {
      var out = b0.apply(N, arguments);
      try { out = mixEvents(out, beers || [], ctx || {}); } catch (e) {}
      return out;
    };
    N._invWrapped = true;
  }

  /* ---------- ⓘ map legend ---------- */
  function legend() {
    var pop = document.getElementById("attrib-pop");
    if (!pop || pop.querySelector(".inv-legend")) return;
    var d = document.createElement("div");
    d.className = "inv-legend";
    d.innerHTML = "<b>" + esc(L("Kartan", "The map")) + "</b>" +
      '<span><i class="lg-pin" aria-hidden="true"></i>' + esc(L("Pins = folk som dricker just nu", "Pins = people drinking now")) + "</span>" +
      '<span><i class="lg-heat" aria-hidden="true"></i>' + esc(L("Gul–röd glöd = värme ikväll (live + kvällens spår, försvinner kl 05)", "Glow = heat tonight (live + tonight's trail, gone at 05:00)")) + "</span>" +
      '<span><i class="lg-ghost" aria-hidden="true"></i>' + esc(L("Grå moln = senaste dagarna, int' live (bleknar på 3 dar; syns när dä ä lugnt, eller i Spökläge).",
        "Grey clouds = the last few days, not live (they fade over 3 days).")) + "</span>" +
      // followups (R1-36): no emoji in the legend; the invite line gets the PNI envelope (the map pin itself keeps its art)
      "<span>" + (window.PNI && window.PNI.has("mail") ? window.PNI.svg("mail", "lg-inv") : '<i class="lg-inv" aria-hidden="true"></i>') +
        esc(L("Kuvert = din inbjudan (syns bara för de inbjudna)", "Envelope = your invite (only invited people see it)")) + "</span>";
    pop.appendChild(d);
  }

  /* ---------- deep link ?invite=<id>[&answer=yes|no] ---------- */
  var linkDone = false;
  function linkFromUrl() {
    if (linkDone) return null;
    var q; try { q = new URLSearchParams(location.search); } catch (e) { return null; }
    var id = q.get("inv"); if (!id) return null;
    linkDone = true;
    var ans = q.get("ans");
    try { q.delete("inv"); if (ans) q.delete("ans"); var s = q.toString(); history.replaceState(null, "", location.pathname + (s ? "?" + s : "") + location.hash); } catch (e) {}
    return { id: id, answer: ans };
  }
  function openLink(id, answer) {
    if (!/^\d{1,15}$/.test(String(id || ""))) return;
    var tries = 0;
    (function step() {
      if (!A || !A.authed()) { if (tries++ < 60) setTimeout(step, 500); return; }
      openInvite(id, answer);
    })();
  }

  window.INVITE = {
    T: T, openCreate: openCreate, open: openInvite, openFriendsTab: openFriendsTab, friendsMore: friendsMore, evButton: evButton,
    _mix: mixEvents, _status: statusText, _list: function () { return INV; }, atBar: atBar, _poll: poll, chipText: chipText, cleanTitle: cleanTitle, _autoTitle: function (o) { return autoTitle(o); },
    init: function (api) {
      A = api;
      document.addEventListener("click", onDocClick, true);
      wrapNews(); setTimeout(wrapNews, 0);
      setTimeout(legend, 0);
      /* ⚡ SPEED: no own resume poll (app.js polls once after the session refresh; onPoll does the rest) */
      U.vInterval(function () { poll(false); }, 10000);
    },
    onAuthed: function () {
      wrapNews(); legend();
      var l = linkFromUrl();
      poll(true).then(function () { if (l) openLink(l.id, l.answer); });
      friends(true);
    },
    onPoll: function () { wrapNews(); poll(false); },
    // fixC N-04: a newer friend_list from warm.js is the friend cache now (near.js repaints the open pane with it)
    onWarm: function (fn, params, data) {
      if (fn !== "friend_list" || !A) return;
      var d = A.parseData(data); if (d && Array.isArray(d.people)) { FL = d; flAt = Date.now(); }
    },
    applyText: function () { var l = document.querySelector("#attrib-pop .inv-legend"); if (l) { l.remove(); legend(); } },
    groupsSheet: function (body) { groupsSheet(body); },
    groupCard: function (g, li) { if (li && g) li.__invG = g; },   // E1: the quick invite pills read the drawn group cards
    quickShare: function (g) { if (A) quickShare(g || null); }, quickLink: function (g) { return quickLink(g || null); },
    hudChipsHTML: function () { return chipHTML(); },
    hudClick: function (action, b) {
      if (action !== "inv") return;
      var id = b && b.getAttribute("data-inv"); if (id) openInvite(id);
    },
    barPopupHTML: function (bar) { try { return barHTML(bar); } catch (e) { return ""; } },
    openInviteLink: function (id, answer) { openLink(id, answer); }
  };
})();
