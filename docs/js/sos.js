/* PintsNow — PN.sos (lane home, 1 January 2027; research R8 6.D): an SOS that ALWAYS goes out, and a friend who can act.
   Before: no position = "inget larm gick ut". And the friend who opened it saw a red dot: no name, no time, no button.
   THE SENDER (3 steps: the button on top of Ta dig hem, this card with "Skicka SOS", "Skickat till 4 telefoner"):
   - The place = the newest exact thing that the phone knows (place()): a fix now, the last fix, my check-in, my pin. At most 6 h old,
     and its time always goes with it. A rough fix (> 100 m) is never an exact point: it goes as an area. Nothing known = "unknown".
   - It waits at most 3 s for a new fix, then it goes. A better fix that comes later is sent after it: at once as a chat line with its push,
     and as a new alarm when the first one sent them to an other place (better(); the server takes one alarm in 3 minutes). The friend's
     open card follows it. At home the line says "hemma hos mig": no place in the chat, but never the old bar as the last word.
   - All times are in the clock of the server (now()): a phone clock can be hours wrong.
   - The server (notify-group "sos") takes only numbers: lat, lng. So the kind of place is in the decimals (code() / read()):
     5 decimals = exact, a coarse step (GRID) = rough, 0,0 = the place is unknown.
   - One chat line in each group (max 6) says it in words: "Jag checkade in på Pitchers kl 00:40". It starts with the same four
     characters as the server's own line, so the server writes no second one. At home the line has no map link (no home in a chat).
   - Every try goes to the server, also when the phone says "offline": that flag is wrong on some phones. Only the answer decides.
   - No network, no group, or no phone reached: the card says so at once, with 112, an sms with the place and "Försök igen". It tries
     again by itself while the app is open, also after "Stäng" and after a restart.
   - It is open until "Jag är okej nu": a red sign "SOS pågår" on the map. The card names the groups (lane safe, 2 January 2027).
   THE FRIEND: link() (the push, or an SOS that waits since the app was closed: sw.js keeps it) opens a card over everything:
     "Lisa behöver hjälp", when, where or the last place, and Ring Lisa (only a number that the group already sees in the shared tab),
     Jag går dit (a chat line, so that Lisa and the others know), Visa vägen, Ring 112 + what to say. The newest chat lines show on
     both phones. "Jag är okej" from the sender turns the friend's card green.
   silent(): the friend's alarm of Följ mig hem, "Oskar har inte svarat" (gw.js paintAlerts) in the same look.
   Plain words, no joke, no dialect. PN.sos = { open, link, silent, place, code, read, line }. */
(function () {
  "use strict";
  var W = window, D = document, PN = W.PN = W.PN || {};
  var HEAD = String.fromCodePoint(0x1F198) + " SOS. ", LINK = "https://maps.google.com/?q=";
  var MAX_AGE = 6 * 3600e3, NOW_MS = 2 * 60e3, EXACT_M = 100, WAIT_MS = 3000, TRY_MS = 10000, AGAIN_MS = 185e3;
  var A = null, me = null, fixes = [], asked = 0, lastRing = 0;   // lastRing = when the server took my last alarm: it takes one in 3 minutes

  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function safe(f, d) { try { var v = f(); return v === undefined ? d : v; } catch (e) { return d; } }
  function el(tag, cls, text) { var e = D.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function ic(n) { return safe(function () { return W.PNI.svg(n, ""); }, ""); }
  function log(x) { safe(function () { W.PNLOG.event("sos", x); }); }   // never a place, never a name
  function api() { return A || (A = safe(function () { return W.PNDS._A(); }, null)); }
  function num(x) { return typeof x === "number" && isFinite(x); }
  function hhmm(ms) { return PN.home ? PN.home.hhmm(ms) : ""; }
  function offline() { return W.X8 && W.X8.off ? W.X8.off() : navigator.onLine === false; }   // for the WORDS only. The flag can be wrong, so no call waits for it
  function skew() { return safe(function () { return +W.X8.server().skew; }, 0) || 0; }   // server - phone, ms (the last map poll)
  function now() { return Date.now() + skew(); }
  function dist(a, b) { return W.U.haversine(a.lat, a.lng, b.lat, b.lng); }
  function how(m) { return m < 1000 ? Math.max(10, Math.round(m / 10) * 10) + " m" : (m / 1000).toFixed(1).replace(".", L(",", ".")) + " km"; }
  function row(icon, text, cls) { var r = el("p", "so-row" + (cls ? " " + cls : "")), i = el("span", "so-ri"); i.setAttribute("aria-hidden", "true"); i.innerHTML = ic(icon); r.appendChild(i); r.appendChild(el("span", "", text)); return r; }

  /* ---------- where am I (pure: tests/unit/home-sos.test.mjs) ---------- */
  // x = { now, fixes: [{lat, lng, acc, at}], ci: {lat, lng, name, at} | null, pin: {lat, lng, at, acc} | null }
  function place(x) {
    var best = null, rough = null;
    function ok(p) { return !!p && num(p.lat) && num(p.lng) && !(p.lat === 0 && p.lng === 0) && num(p.at) && x.now - p.at <= MAX_AGE && p.at <= x.now + 60000; }
    (x.fixes || []).concat(x.pin || []).forEach(function (f) {
      if (!ok(f)) return;
      var fine = num(f.acc) && f.acc >= 0 && f.acc <= EXACT_M;
      if (fine && (!best || f.at > best.at)) best = { kind: "fix", lat: f.lat, lng: f.lng, acc: f.acc, at: f.at };
      if (!fine && num(f.acc) && f.acc <= 10000 && (!rough || f.at > rough.at)) rough = { lat: f.lat, lng: f.lng, acc: f.acc, at: f.at };
    });
    if (ok(x.ci) && (!best || x.ci.at > best.at)) best = { kind: "bar", lat: x.ci.lat, lng: x.ci.lng, acc: 30, at: x.ci.at, name: x.ci.name || "" };
    if (best && rough && rough.at > best.at + 60000 && dist(best, rough) > rough.acc + EXACT_M) best = null;   // I have moved since: the newer area is the truth
    if (best) return { kind: best.kind === "bar" ? "bar" : x.now - best.at <= NOW_MS ? "now" : "last", lat: best.lat, lng: best.lng, at: best.at, name: best.name || "" };
    if (rough) return { kind: "area", lat: rough.lat, lng: rough.lng, acc: rough.acc, at: rough.at, name: "" };
    return { kind: "none", lat: 0, lng: 0, at: 0, name: "" };
  }
  function whole(v, k) { return Math.abs(v * k - Math.round(v * k)) < 1e-4; }   // v is a multiple of 1/k
  /* A rough place (worse than 100 m) never leaves the phone as an exact point: it is rounded to a grid as coarse as itself. So an old app, a
     push or a log can not point at a wrong house. [steps per degree, up to this accuracy, "can be wrong by" in m, the rounding error in m].
     The steps lie in each other, so the reader sees from the two numbers alone how rough they are. Also for Följ mig hem (hemfolj.js). */
  var GRID = [[1000, 250, 300, 62], [200, 700, 1000, 311], [50, 3700, 5000, 1240], [10, 1e9, 15000, 6220]];
  function gridOf(acc) { return GRID.filter(function (g) { return acc <= g[1]; })[0] || GRID[3]; }
  function blur(lat, lng, acc) { var g = gridOf(acc); return { lat: Math.round(lat * g[0]) / g[0], lng: Math.round(lng * g[0]) / g[0], r: Math.round((acc > 0 ? Math.min(acc, 9999) : 9999) + g[3]) }; }   // r = the ring on the map
  function code(p) {
    if (p.kind === "none") return [0, 0];
    if (p.kind === "area") { var b = blur(p.lat, p.lng, p.acc); return [b.lat, b.lng]; }
    var la = Math.round(p.lat * 1e5) / 1e5, ln = Math.round(p.lng * 1e5) / 1e5;
    if (whole(la, 1000) && whole(ln, 1000)) la = Math.round(la * 1e5 + 1) / 1e5;   // 1 m north, so that it is not read as an area
    return [la, ln];
  }
  function read(s) {   // the link of the push → { kind: exact | area | none, lat, lng, r } or null
    var p = String(s || "").split(","), la = parseFloat(p[0]), ln = parseFloat(p[1]);
    if (p.length !== 2 || !num(la) || !num(ln) || Math.abs(la) > 85 || Math.abs(ln) > 180) return null;
    if (la === 0 && ln === 0) return { kind: "none", lat: 0, lng: 0, r: 0 };
    for (var i = 3; i >= 0; i--) if (whole(la, GRID[i][0]) && whole(ln, GRID[i][0])) return { kind: "area", lat: la, lng: ln, r: GRID[i][2] };
    return { kind: "exact", lat: la, lng: ln, r: 0 };
  }
  // The chat line. o = { home: true at my own home (then no link) }
  function line(p, o) {
    var c = code(p), url = p.kind === "none" || (o && o.home) ? "" : LINK + c[0] + "," + c[1], t = hhmm(p.at), bar = String(p.name || "").slice(0, 28).trim(), w;
    if (o && o.home) w = L("Platsen finns i larmet.", "The place is in the alarm.");
    else if (p.kind === "none") w = L("Jag vet inte var jag är.", "I do not know where I am.");
    else if (p.kind === "bar") w = L("Jag checkade in på ", "I checked in at ") + bar + L(" kl ", " at ") + t + ": " + url;
    else if (p.kind === "last") w = L("Jag var här kl ", "I was here at ") + t + ": " + url;
    else if (p.kind === "area") w = L("Jag är ungefär här: ", "I am about here: ") + url;
    else w = L("Jag är här: ", "I am here: ") + url;
    return (HEAD + L("Jag behöver hjälp. ", "I need help. ") + w + L(" Ring mig.", " Call me.")).slice(0, 140);
  }

  function gather() {
    var a = api(), sk = skew(), t1 = now(), list = fixes.slice(), F = W.FASTPOS && W.FASTPOS.last, c = F && F.pos && F.pos.coords, ci = safe(function () { return a.myCheckin(); }, null), b = safe(function () { return a.myBeer(); }, null);
    if (c) list.push({ lat: c.latitude, lng: c.longitude, acc: +c.accuracy, at: F.at });
    var t = safe(function () { return W.HEMFOLJ._track().fix; }, null); if (t) list.push({ lat: t.lat, lng: t.lng, acc: +t.acc, at: t.at });
    var l = safe(function () { return W.U.ls.getJSON("olnu.lastFix", null); }, null); if (l) list.push({ lat: +l.lat, lng: +l.lng, acc: l.acc == null ? NaN : +l.acc, at: +l.at });
    list = list.map(function (f) { return { lat: f.lat, lng: f.lng, acc: f.acc, at: f.at + sk }; });   // these have the clock of the phone
    // My pin stands where the last beer THAT THE SERVER GOT was. Not olnu.night.lastTap: a tap with no signal, or with no place, does not move the pin.
    var pinAt = safe(function () { return PN.s.meState.beer_at; }, "") || (b && b.created_at);
    return { now: t1, fixes: list, ci: ci ? { lat: +ci.lat, lng: +ci.lng, name: ci.name, at: +ci.at > t1 + 60000 ? +ci.at + sk : +ci.at } : null,   // a check-in of this minute still has the clock of the phone
      pin: b ? { lat: +b.lat, lng: +b.lng, at: Date.parse(pinAt), acc: b.precise === false ? 600 : 50 } : null };
  }
  function here() { return place(gather()); }
  function atHome(p) { return p.kind !== "none" && p.kind !== "area" && !!safe(function () { return W.PRIVACY.inHome(p.lat, p.lng); }, false); }
  // A new fix. before = true: only when the phone will not ask "may PintsNow use your position?" (that box would cover the SOS button).
  function locate(before, cb) {
    var g = navigator.geolocation; if (!g || (Date.now() - asked < 8000 && before)) return;
    var ask = function () {
      asked = Date.now();
      g.getCurrentPosition(function (p) { fixes.push({ lat: p.coords.latitude, lng: p.coords.longitude, acc: +p.coords.accuracy, at: Date.now() }); cb(); }, cb, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    };
    if (!before || (W.FASTPOS && W.FASTPOS.last)) { ask(); return; }
    safe(function () { navigator.permissions.query({ name: "geolocation" }).then(function (s) { if (s.state === "granted") ask(); }, function () {}); });
  }
  // the place in words, for a person or for 112: "Pitchers, Engelbrektsgatan, Ludvika" (js/where.js)
  function words(lat, lng) { return safe(function () { return PN.where.of(lat, lng).text; }, ""); }

  /* ---------- the sender ----------
     My SOS is OPEN from the tap on "Skicka SOS" until "Jag är okej nu". "Stäng" takes only the card away (reader "safety" 6: after it there was no
     sign and no way to say "I am OK", and the friends went on looking). While it is open: a red sign on the map (chipHTML, drawn by js/hemfolj.js),
     it goes on trying when it has not arrived, it looks for a better place, and it hears the answers. It is written down on this phone (KEEP):
     a phone can throw the app away while you talk to 112. After a restart it goes on; one that never went out and is older than 30 min asks first. */
  var OKAY = /^(Jag är okej|I am OK)/;   // the line of okay()
  var KEEP = "olnu.sosOpen", OFF = "olnu.sosOff", PICK = "olnu.sosPick", KEEP_MS = 12 * 3600e3, GOON_MS = 30 * 60e3, CREWS = 10;
  function get(k, d) { return safe(function () { return W.U.ls.getJSON(k, d); }, d) || d; }
  function fresh(o) { return Object.assign({ step: "ask", p: here(), n: -1, all: null, groups: null, off: null, heard: [], told: null, t0: 0, shut: false }, o); }
  function trying(S) { return S.step === "send" || S.step === "none" && (S.why === "offline" || S.why === "fail" || S.why === "slow"); }
  // A locked phone stops the page, and hours later all timers run at once. An SOS of the night went out at 11:00 the next day by itself (hunt-safety-8). So each
  // step that nobody tapped asks here first: false = the page slept for more than 30 minutes (2 hours when it has gone out: my friends may still look for me at
  // the old place). Then only a tap sends something.
  function awake(S) { var t = Date.now(); if (S.beat && t - S.beat > (S.step === "sent" ? 4 : 1) * GOON_MS) S.slept = true; S.beat = t; return !S.slept; }
  function state() { var S = me; return !S || S.step === "ask" ? "" : S.step === "none" && S.why === "old" && !(S.n > 0 || S.chat > 0) ? "wait" : S.n > 0 || S.chat > 0 || S.step === "sent" || S.step === "ok" || S.step === "okno" ? "on" : trying(S) ? "wait" : ""; }   // "on" = somebody can have it · "wait" = nobody has it yet
  function keep() {   // my own place, on my own phone, as olnu.lastFix; gone with "Jag är okej nu"
    var S = me, t = S && S.told;
    safe(function () { if (!state()) W.U.ls.del(KEEP); else W.U.ls.setJSON(KEEP, { t0: S.t0, step: trying(S) ? "none" : S.step === "ok" ? "okno" : S.step, why: trying(S) ? S.why || "fail" : S.why || "", n: S.n, people: !!S.people, at: S.at || 0, sosAt: S.sosAt || 0, chat: S.chat | 0, okIds: S.okIds || null, maybe: S.maybe || S.step === "send" ? 1 : 0, told: t ? { kind: t.kind, lat: t.lat, lng: t.lng, at: t.at, name: t.name || "" } : null }); });
  }
  function sign() { keep(); safe(function () { api().updateCounts(); }); }   // the red sign follows the state
  function chip() { var s = state(), n = me ? me.heard.length : 0; return s === "on" ? L("SOS pågår", "SOS is on") + (n ? " · " + n + (n === 1 ? L(" svar", " answer") : L(" svar", " answers")) : "") : s ? L("SOS inte skickat", "SOS not sent") : ""; }
  function chipHTML() { var t = chip(); return t ? '<button type="button" class="hx-chip so-chip" data-hx="sos-me" aria-label="' + t + L(". Öppna", ". Open") + '">' + ic("sos") + "<span>" + t + "</span></button>" : ""; }
  function open(o) {
    if (me && me.step !== "ask") { reopen(); return; }   // my SOS is open: its own card, with "Larma igen"
    if (me) return;
    me = fresh({ via: (o && o.via) || "", late: (o && o.late) || 0 });
    log({ act: "open", p: me.p.kind });
    paintMe(); locate(true, moved); crews(me);
  }
  function reopen() { me.shut = false; me.card = null; paintMe(); }
  function closeMe() { var S = me; if (!S) return; if (!state()) { shutMe(); return; } S.shut = true; S.card = null; if (S.off) S.off(); sign(); }
  function shutMe() { if (!me) return; clearInterval(me.iv); clearTimeout(me.again); clearTimeout(me.more); clearTimeout(me.ready); if (me.soon) me.soon(); if (me.off) me.off(); me = null; sign(); }
  function wakeUp() {   // the app has started again
    var k = get(KEEP, null), age = k ? Math.abs(Date.now() - k.t0) : 0; if (!k || me) return;
    if (!(age < KEEP_MS)) { W.U.ls.del(KEEP); return; }
    if (k.step === "none" && !(k.n > 0) && !(k.chat > 0) && age > GOON_MS) { W.U.ls.del(KEEP); open({ via: "late", late: k.t0 }); return; }   // old, and nobody has it: a question, never an alarm by itself
    me = fresh(Object.assign(k, { shut: k.step !== "none", slept: k.step === "sent" && age > 4 * GOON_MS })); log({ act: "again", step: k.step });
    crews(me); sign(); paintMe();
    if (k.step === "okno") okay(true); else if (k.step === "none") { if (trying(me)) send(true); } else { listen(me); if (!me.told || me.told.kind !== "now") locate(false, moved); }
  }

  /* ---------- who gets it ----------
     Default: all my groups, because help is more important than shame. One tap on a name takes that group away, and the phone remembers it (OFF).
     The server decides who gets the push. Today's notify-group sends it to everybody in all my groups, whatever I ask. So the app asks it in a quiet
     moment, once a day, with no place (then nothing goes out): { pick: 1 } = it can leave a group out ("not" = a list of group ids). Until then
     the names stand there with no choice: "Jobbet får inget larm" would be a lie. The lines for the server: pintsnow-ops
     plan/night-2jan/lanes/safe-DONE.md. */
  function can() { return get(PICK, {}).ok === 1; }
  function chosen(all) { var o = can() ? get(OFF, []) : [], l = all.filter(function (g) { return o.indexOf(String(g.id)) < 0; }); return l.length ? l : all; }
  function crews(S) {   // null = no answer: never say "no group"
    return PN.home.groups(50).then(function (g) {
      if (!g || me !== S) return S.groups;
      S.all = g; S.groups = chosen(g); if (S.step === "ask") paintMe(); else if (S.step === "sent" && S.card) S.card.querySelector(".al-s").textContent = sentSub(S); return S.groups;
    });
  }
  function probe() {
    var p = get(PICK, null); if (me || !api() || !api().LIVE || (p && (p.ok === 1 || Date.now() - p.at < 86400e3))) return;
    api().invoke("notify-group", { event: "sos", ask: "pick" }).then(function (r) { if (r && !r.error && r.data) W.U.ls.setJSON(PICK, { ok: r.data.pick === 1 ? 1 : 0, at: Date.now() }); }, function () {});
  }
  function toggle(S, g) {
    var o = get(OFF, []), id = String(g.id), i = o.indexOf(id);
    if (i >= 0) o.splice(i, 1); else if (S.groups.length > 1) o.push(id); else { S.last = true; paintMe(); return; }
    S.last = false; W.U.ls.setJSON(OFF, o.slice(-50)); S.groups = chosen(S.all); log({ act: i >= 0 ? "crew on" : "crew off" }); paintMe();
  }
  function names(l, max) { var n = l.map(function (g) { return String(g.name || "").slice(0, 28).trim(); }), k = max || 4; if (n.length > k) n = n.slice(0, k - 1).concat(n.length - k + 1 + L(" grupper till", " more groups")); return n.length < 2 ? n.join("") : n.slice(0, -1).join(", ") + L(" och ", " and ") + n[n.length - 1]; }
  function who(S) {
    return !S.all ? L("Vi larmar alla i dina grupper.", "We alert everybody in your groups.") : can() && S.all.length > 1 ? L("Vi larmar alla i:", "We alert everybody in:") : L("Vi larmar alla i ", "We alert everybody in ") + names(S.all, 6) + ".";
  }
  function drawPick(S) {   // one big name for each group; a tap takes it away, one more tap brings it back
    var b = S.pick; b.textContent = ""; b.hidden = !(can() && S.all && S.all.length > 1); if (b.hidden) return;
    var out = S.all.filter(function (g) { return S.groups.indexOf(g) < 0; });
    S.all.forEach(function (g) {
      var on = S.groups.indexOf(g) >= 0, x = el("button", "so-g" + (on ? "" : " so-goff")), i = el("span", "so-gi"); x.type = "button"; x.setAttribute("aria-pressed", String(on));
      x.setAttribute("aria-label", g.name + (on ? L(": får larmet. Ta bort", ": gets the alert. Take away") : L(": får inget larm. Ta med", ": gets no alert. Add")));
      i.setAttribute("aria-hidden", "true"); i.innerHTML = ic(on ? "x" : "plus"); x.appendChild(el("span", "", g.name)); x.appendChild(i); x.addEventListener("click", function () { toggle(S, g); }); b.appendChild(x);
    });
    b.appendChild(el("p", "so-gn", S.last ? L("Minst en grupp måste få larmet.", "One group at least must get the alert.") : out.length ? names(out) + L(" får inget larm.", out.length === 1 ? " gets no alert." : " get no alert.") : L("Tryck på en grupp för att ta bort den.", "Tap a group to take it away.")));
  }

  function moved() {   // a new fix came, or the phone found none
    if (!me) return;
    var S = me, was = S.p, p = S.p = here();
    if (S.step === "ask" || S.step === "none" && !S.busy && S.why !== "nogroup" && better(p, was)) { paintMe(); return; }   // none: the sms on the card gets the better place
    if (S.step !== "sent" || !awake(S)) return;
    if (better(p, S.told)) update(S, p); else if (off150(S, p) && now() - S.told.at > 115e3) update(S, p, true);
    if (p.kind !== "now" && (S.looks = (S.looks | 0) + 1) < 8) setTimeout(function () { if (me === S) locate(false, moved); }, 5000);   // it goes on looking: 8 tries of at most 20 s
  }
  // Is p better than what the friends got? now > area > the last place or my check-in > nothing. An area is better than an old place only
  // because place() says it then: I have moved since.
  function better(p, t) { var r = { none: 0, last: 1, bar: 1, area: 2, now: 3 }; return !!t && r[p.kind] > r[t.kind]; }
  // The card says "De ser var du är". So while it is open my place is read once a minute (listen). More than 150 m from what they have = they get the new one:
  // a chat line with no push of its own, at most every 2 minutes, and the alarm once more when it is over 500 m from the last one (hunt-safety-7).
  function off150(S, p) { return !!S.told && S.told.kind === "now" && p.kind === "now" && dist(S.told, p) > 150; }
  function newest(S) { var p = here(); return S.told && (better(p, S.told) || off150(S, p)) ? p : S.told; }   // what I know now, when it says more than what they got
  function few(S) { return S.groups ? S.groups.slice(0, CREWS) : null; }   // the server takes 10 chat lines in 20 s
  function alarm(c) { var S = me, o = can() ? get(OFF, []) : [], b = { event: "sos", lat: c[0], lng: c[1] }; if (o.length && !(S.all && S.groups.length === S.all.length)) b.not = o; if (b.lat || b.lng) S.rang = { lat: b.lat, lng: b.lng }; return PN.home.call("notify-group", b); }   // nothing taken away = the same call as always. PN.home.call: it also goes out when the phone is locked now
  function update(S, p, moving) {
    var t = S.told, home = atHome(p), far = moving ? !S.rang || dist(S.rang, p) > 500 : t.kind === "none" || dist(t, p) > 150 + (+p.acc || 0), left = [], bar = t.kind === "bar" && t.name ? L(", inte på ", ", not at ") + String(t.name).slice(0, 28).trim() : "";
    S.told = p; S.words = home; log({ act: "better", p: p.kind });
    var line = HEAD + (home ? L("Jag behöver hjälp hemma hos mig", "I need help at my home") + bar + "." : (p.kind === "area" ? L("Nu är jag ungefär här: ", "Now I am about here: ") : L("Nu är jag här: ", "Now I am here: ")) + LINK + code(p).join(",")) + L(" Ring mig.", " Call me.");
    PN.home.tell(line, { groups: few(S), left: left, noPush: !!moving }).then(function (n) {
      if (me !== S || S.told !== p) return; if (n) { rest(6); return; }
      S.told = t; S.words = false; paintMe(); setTimeout(function () { if (me === S) moved(); }, 5000);   // it did not arrive: my friends still have the old place, try again
    });
    function rest(k) {   // a group on a bad line gets it too (hunt-safety-10)
      if (left.length && k > 0) setTimeout(function () { var l = left; left = []; if (me === S && S.told === p && awake(S)) PN.home.tell(line, { groups: l, left: left, noPush: !!moving }).then(function () { rest(k - 1); }); }, TRY_MS);
    }
    if (far) ringAt(S, S.sosAt + AGAIN_MS);
    keep(); paintMe();
  }
  function ringAt(S, at) { clearTimeout(S.more); S.more = setTimeout(function () { again(S, 0); }, Math.max(0, at - Date.now())); }
  function again(S, n) {   // the alarm itself once more, with the right place: what the phone knows NOW, also when the chat line with it did not go out (hunt-safety-12)
    if (me !== S || S.step !== "sent" || !awake(S)) return;
    var p = newest(S); S.sosAt = Date.now();
    alarm(code(p)).then(function (r) {
      if (me !== S) return;
      if (verdict(r).ok) { lastRing = Date.now(); S.told = p; S.words = false; keep(); paintMe(); } else if (n < 5) S.more = setTimeout(function () { again(S, n + 1); }, 30000);
    });
  }
  function resend() { var S = me; if (!S || S.busy) return; S.chat = 0; send(); }   // "Larma igen": nobody has answered. A new alarm and a new chat line, with my place now
  function placeText(p, sent) {
    if (p.kind === "now") return sent ? L("De ser var du är.", "They see where you are.") : L("De får se var du är nu.", "They get to see where you are now.");
    if (p.kind === "bar") return L("Din incheckning: " + p.name + " kl " + hhmm(p.at) + ".", "Your check-in: " + p.name + " at " + hhmm(p.at) + ".");
    if (p.kind === "last") return L("Din senaste plats, kl " + hhmm(p.at) + ".", "Your last place, at " + hhmm(p.at) + ".");
    if (p.kind === "area") return sent ? L("De ser ungefär var du är.", "They see about where you are.") : L("Bara ungefär var du är.", "Only about where you are.");
    return L("Telefonen hittar dig inte. Det står i larmet.", "The phone cannot find you. The alarm says so.");
  }
  function smsHref() {
    var p = me.p, c = code(p), t = L("Jag behöver hjälp.", "I need help.") + (p.kind === "none" ? "" : (p.kind === "now" ? L(" Jag är här: ", " I am here: ") : L(" Jag var här kl ", " I was here at ") + hhmm(p.at) + ": ") + LINK + c[0] + "," + c[1]);
    return "sms:?&body=" + encodeURIComponent(t);
  }
  // "Ring 112", and under it what to say. p = a place of this minute that is exact; without one only the number.
  var c112 = function (cls, p) { var b = PN.alarm.call112(), t = told(p); b.cls = (cls || b.cls) + " say"; if (t) b.s = t; return b; };
  function told(p) {
    if (!p || p.kind !== "now" && p.kind !== "exact") return "";
    var w = safe(function () { return PN.where.of(p.lat, p.lng); }, null) || {}, t = w.text || "";
    return L("Säg: ", "Say: ") + (w.bar || w.street ? t : (t ? t + ". " : "") + numbers(p));   // only a town is no address: then the numbers, 112 can take them
  }
  function numbers(p) { return p.lat.toFixed(5) + ", " + p.lng.toFixed(5); }
  // The town list or the streets came later, or I have moved: the words go into the button that stands there. Its height is the same with and without them
  function sayIt(c, p) {
    var b = c && c.querySelector(".al-say"); b = b && b.querySelector(".al-bt"); if (!b) return;
    var s = b.querySelector("small"), t = told(p); if (!s && t) b.appendChild(s = el("small")); if (s) s.textContent = t;
  }
  function listenPlace(S) { if (S.soon) S.soon(); S.soon = S.p && S.p.kind === "now" ? safe(function () { return PN.where.soon(S.p.lat, S.p.lng, function () { if (me === S) sayIt(S.card, S.p); }); }, null) : null; }
  function paintMe() {
    var S = me; if (!S || S.shut) return;
    var s = S.step, o = null, cancel = { t: L("Stäng", "Close"), cls: "txt", fn: closeMe };
    if (s === "ask" && S.all && !S.all.length) { S.step = s = "none"; S.why = "nogroup"; }
    if (s === "ask" && S.card) {   // only the words and the names change: the button is never replaced under a finger that is on it
      S.card.querySelector(".al-s").textContent = who(S); drawPick(S); S.at1.lastElementChild.textContent = placeText(S.p); sayIt(S.card, S.p); return;
    }
    if (s === "ask") {
      S.pick = el("div", "so-pick"); S.at1 = row("pin", placeText(S.p)); drawPick(S);
      o = { kind: "sos", icon: "sos", title: L("Skicka SOS?", "Send an SOS?"), sub: who(S), body: [S.pick, S.late ? row("clock", L("Ditt SOS kl ", "Your SOS at ") + hhmm(S.late) + L(" gick aldrig iväg.", " was never sent.")) : null, S.at1],
        btns: [{ t: L("Skicka SOS", "Send SOS"), icon: "sos", cls: "hot big", fn: function () { send(); } }, c112("", S.p), { t: L("Avbryt", "Cancel"), cls: "txt", fn: shutMe }] };
    } else if (s === "send") o = { kind: "sos", icon: "sos", title: L("Skickar SOS …", "Sending SOS …"), sub: L("Håll appen öppen.", "Keep the app open."), btns: [c112("", S.p)] };
    else if (s === "sent") o = sentCard(S, cancel);
    else if (s === "ok") o = { kind: "sos", icon: "check", title: L("Säger till gruppen …", "Telling the group …"), sub: L("Håll appen öppen.", "Keep the app open."), btns: [c112()] };
    else if (s === "okno") o = { kind: "sos", icon: "warn", title: S.okTo ? L("Alla vet det inte än", "Not everybody knows it yet") : L("Gruppen vet det inte än", "Your group does not know it yet"), sub: S.terms ? L("De tror att du behöver hjälp. Godkänn reglerna för chatten, så får de veta. Eller ring dem.", "They think that you need help. Accept the chat rules, and they are told. Or call them.")
      : S.okTo ? names(S.okTo) + L(" tror att du behöver hjälp. Ring eller skriv till dem. Vi fortsätter försöka så länge appen är öppen.", " think that you need help. Call them or write to them. We keep trying while the app is open.") : L("De tror att du behöver hjälp. Ring eller skriv till dem. Vi fortsätter försöka så länge appen är öppen.", "They think that you need help. Call them or write to them. We keep trying while the app is open."),
      btns: [{ t: L("Försök igen", "Try again"), icon: "refresh", cls: "pri big", fn: function () { okay(); } }, { t: L("Sms:a en kompis", "Text a friend"), icon: "mail", href: "sms:?&body=" + encodeURIComponent(L("Jag är okej nu.", "I am OK now.")) }, c112(), cancel] };
    else o = nobody(S, cancel);
    var c = PN.alarm.card(o); c.classList.add("so-" + s); c.setAttribute("data-step", s);
    S.off = PN.alarm(c, { key: "sos-me", kind: "sos" }); S.card = c; listenPlace(S);
    if (s === "sent") { clearTimeout(S.ready); S.ready = setTimeout(function () { var b = c.querySelector(".al-again"); if (b) b.disabled = false; }, Math.max(0, S.sosAt + AGAIN_MS - Date.now())); }   // the server takes one alarm in 3 minutes
  }
  function sentSub(S) {
    var t = S.told || S.p, old = t.kind === "now" && now() - t.at > 3 * 60e3 && !(S.p.kind === "now" && now() - S.p.at < 3 * 60e3 && !off150(S, S.p));   // true only as long as the phone sees that I am still there
    return L("SOS kl ", "SOS at ") + hhmm(S.at) + (S.groups ? L(" till ", " to ") + names(S.groups) : "") + ". " + (S.words ? L("De vet att du är hemma.", "They know that you are at home.")
      : old ? L("De ser var du var kl ", "They see where you were at ") + hhmm(t.at) + "." : placeText(t, true));
  }
  function sentCard(S, cancel) {
    return { kind: "sos", icon: "check", title: reached(S), sub: sentSub(S), body: [S.note ? row("warn", S.note) : null, feed(S)],
      btns: [c112("", S.p), { t: L("Jag är okej nu", "I am OK now"), s: L("Gruppen får veta.", "Your group is told."), icon: "check", cls: "green", fn: function () { okay(); } },
        [{ t: L("Larma igen", "Alert again"), cls: "txt again", off: Date.now() - S.sosAt < AGAIN_MS, fn: resend }, cancel]] };
  }
  // The server tells how many phones Apple and Google took it for, not how many rang: "skickat till", never "nådde" (reader "safety" 7)
  function reached(S) {
    var n = S.n, p = S.people;
    return !(n > 0) ? L("SOS är skickat", "Your SOS is sent") : p ? (n === 1 ? L("Skickat till 1 kompis", "Sent to 1 friend") : L("Skickat till " + n + " kompisar", "Sent to " + n + " friends"))
      : n === 1 ? L("Skickat till 1 telefon", "Sent to 1 phone") : L("Skickat till " + n + " telefoner", "Sent to " + n + " phones");
  }
  // Nobody was reached. The truth first, then the ways that work without us.
  function nobody(S, cancel) {
    var w = S.why, go = trying(S), t = w === "offline" ? L("Inget nät", "No signal") : w === "fail" ? L("Ditt SOS är inte skickat", "Your SOS is not sent") : w === "nogroup" ? L("Ingen att larma", "Nobody to alert") : w === "slow" ? L("Ditt nya SOS väntar", "Your new SOS waits") : w === "old" ? L("Behöver du fortfarande hjälp?", "Do you still need help?") : L("Ingen fick ditt SOS", "Nobody got your SOS");
    var x = w === "offline" ? L("Ditt SOS är inte skickat än. Vi fortsätter försöka så länge appen är öppen.", "Your SOS is not sent yet. We keep trying while the app is open.")
      : w === "fail" ? L("Servern svarar inte. Vi fortsätter försöka så länge appen är öppen.", "The server does not answer. We keep trying while the app is open.")
      : w === "slow" ? L("Du larmade nyss, och servern tar ett larm på 3 minuter. Vi skickar det nya själva, senast kl ", "You sent an alert just now, and the server takes one in 3 minutes. We send the new one by ourselves, at the latest at ") + hhmm(now() + Math.max(0, (lastRing || Date.now()) + AGAIN_MS - Date.now()) + 30e3) + L(". Håll appen öppen.", ". Keep the app open.")
      : w === "old" ? L("Ditt SOS är från kl ", "Your SOS is from ") + hhmm(S.t0 + skew()) + L(". Någon kan ha fått det. Är du okej, säg det till dem.", ". Somebody may have got it. If you are OK, tell them.")
      : w === "nogroup" ? L("Du är inte med i någon grupp i appen.", "You are not in a group in the app.")
      : S.chat ? L("Det står i gruppchatten, men ingen telefon tog emot larmet.", "It is in the group chat, but no phone received the alert.") : L("Ingen telefon i gruppen tog emot larmet.", "No phone in the group received the alert.");
    var b = [c112("hot big", S.p), { t: S.p.kind === "none" ? L("Sms:a en kompis", "Text a friend") : L("Sms:a din plats till en kompis", "Text your place to a friend"), icon: "mail", href: smsHref() }], retry = w === "old" ? { t: L("Ja, larma nu", "Yes, alert now"), icon: "sos", fn: resend } : { t: L("Försök igen", "Try again"), icon: "refresh", fn: function () { send(); } };
    if (navigator.contacts && navigator.contacts.select) b.push({ t: L("Ring en kompis", "Call a friend"), icon: "phone", fn: pickFriend });
    if (go || S.chat > 0 || w === "old") b.push([retry, { t: L("Jag är okej nu", "I am OK now"), icon: "check", cls: "green", fn: quit }]); else if (w !== "nogroup") b.push(retry);
    return { kind: "sos", icon: "warn", title: t, sub: x, btns: b.concat(cancel) };
  }
  function quit() {   // "Jag är okej nu" before it has arrived. Nobody can have it = it just stops. Somebody can have it = they are told
    var S = me; if (!S) return; if (S.n > 0 || S.chat > 0 || S.maybe) { okay(); return; }
    shutMe(); api().toast(L("Ditt SOS är stoppat. Ingen har fått det.", "Your SOS is stopped. Nobody got it."), { id: "sos-ok", kind: "safety", ok: true, ms: 5000 });
  }
  function pickFriend() { navigator.contacts.select(["name", "tel"], { multiple: false }).then(function (c) { var t = c && c[0] && c[0].tel && c[0].tel[0]; if (t) location.href = "tel:" + String(t).replace(/[^\d+]/g, ""); }).catch(function () {}); }

  // Pure: what the answer of the server means (same words as the waiting release, R-01)
  function verdict(r) {
    var d = (r && r.data) || {}, n = +d.sent, why = d.reason || "";
    if (!r || r.error) return { ok: false, why: "fail" };
    if (why === "no_group") return { ok: false, why: "nogroup" };
    if (why === "slow_down") return { ok: false, why: "slow" };
    if (why === "bad_location") return { ok: false, why: "fail" };
    if (!(n > 0)) return { ok: false, why: "zero" };
    return { ok: true, n: +d.people > 0 ? +d.people : n, people: +d.people > 0 };
  }
  // by itself = true: a new try while the card "Inget nät" is open. The card stays as it is: "Ring 112" must not move under a finger.
  function send(byItself) {
    if (!me || me.busy) return;
    if (byItself !== true) { me.slept = false; me.beat = Date.now(); }
    else if (!awake(me)) {   // the morning after: nobody has it = the same question as after a restart. Somebody can have it = it stays open, and only a tap sends it again
      if (!(me.n > 0 || me.chat > 0 || me.maybe)) { var t1 = me.t0; shutMe(); open({ via: "late", late: t1 }); } else { me.step = "none"; me.why = "old"; paintMe(); sign(); }
      return;
    }
    me.busy = true; me.t0 = me.t0 || Date.now(); me.note = ""; clearTimeout(me.again); if (byItself !== true) { me.step = "send"; paintMe(); sign(); }
    var S = me, t0 = Date.now();
    S.goNow = function () { S.goNow = null; if (me === S) go(S.p = S.told = here()); };   // also when the phone is locked now: a sleeping page would send it hours later (hunt-safety-2)
    (function wait() {
      if (me !== S || !S.goNow) return;
      var p = here();
      if (p.kind !== "now" && !offline() && Date.now() - t0 < WAIT_MS) { if (p.kind !== "none" || asked) { setTimeout(wait, 250); return; } }
      S.goNow();
    })();
    function go(p) {
      var a = api(), gs = S.groups ? Promise.resolve(S.groups) : crews(S);   // it was opened with no signal
      var chat = S.chat ? Promise.resolve(S.chat) : gs.then(function () { return S.groups ? PN.home.tell(line(p, { home: atHome(p) }), { noPush: true, groups: few(S) }) : 0; });
      log({ act: "send", p: p.kind });
      chat = chat.then(function (n) { S.chat = S.chat || n; return n; });
      alarm(code(p)).then(function (r) {
        if (me !== S) return;
        var v = verdict(r);
        if (v.ok) { lastRing = Date.now(); S.n = v.n; S.people = v.people; done(); log({ act: "sent", n: v.n }); safe(function () { navigator.vibrate([80, 40, 80]); }); if (p.kind !== "now") locate(false, moved); return; }
        if (v.why === "slow" && (S.n > 0 || S.maybe)) { done(S.at); return; }   // the server has one of the last 3 minutes: an answer got lost
        // the SOS push did not work: the chat push is the second way
        chat.then(function (n) {
          if (!n || v.why === "nogroup") { fail(v.why); return; }
          Promise.all((S.groups || []).map(function (g) { return PN.home.call("notify-group", { event: "msg", group_id: g.id }).then(function (x) { return x && x.data ? +x.data.sent || 0 : 0; }, function () { return 0; }); })).then(function (l) {
            var k = l.reduce(function (x, y) { return x + y; }, 0); if (me !== S) return;
            if (k > 0) { S.n = k; S.people = false; done(); if (v.why === "slow") ringAt(S, (lastRing || Date.now() - 60e3) + AGAIN_MS); } else fail(v.why);   // the chat push woke their phones. The alarm itself, with its card, goes as soon as the server takes it (hunt-safety-11)
          });
        });
      });
    }
    function done(at) {   // it has gone out
      S.busy = false; S.at = at || now(); S.sosAt = Date.now(); S.step = "sent"; S.why = ""; S.maybe = false; paintMe(); listen(S); sign();
      if (S.shut) api().toast(L("Ditt SOS är skickat.", "Your SOS is sent."), { id: "sos-sent", kind: "safety", ok: true, ms: 6000 });
    }
    function fail(why) {
      if (me !== S) return;
      if (why === "fail" && offline()) why = "offline";
      if (why === "fail") S.maybe = true;   // the question went out and no answer came: somebody can have it
      if (S.n > 0) { S.busy = false; S.step = "sent"; S.note = L("Det nya larmet gick inte iväg. Försök igen.", "The new alert was not sent. Try again."); S.sosAt = 0; paintMe(); sign(); return; }   // "Larma igen": the first one is out there
      var same = S.step === "none" && S.why === why;
      S.busy = false; S.step = "none"; S.why = why; log({ act: "nobody", why: why }); if (!same) paintMe(); sign();
      if (trying(S)) { S.tries = (S.tries || 0) + 1; S.again = setTimeout(function () { send(true); }, S.tries < 60 ? TRY_MS : 3 * TRY_MS); }   // as long as the app is open: the card says so. Also after "Stäng"
      if (why !== "nogroup") locate(false, moved);
    }
  }
  // "Jag är okej nu" is done when a group HAS the line. Until then my friends go on looking, so my SOS stays open, says so and tries again.
  // EVERY group that got my SOS hears it: one of three was enough before, and the friends in the two others went on looking (hunt-safety-10). S.okIds = who is left.
  function okay(byItself) {
    var S = me, left = [], F = W.SAFETY; if (!S || S.oking) return;
    clearTimeout(S.more); clearTimeout(S.again);
    S.terms = !!safe(function () { return F.needTerms("post_group_msg"); }, false);
    if (S.terms) {   // a chat line needs the rules. There is time now: show them (this card lies over everything, so it goes away meanwhile). By itself: never a sheet (hunt-safety-20)
      var wait = function () { S.step = "okno"; S.shut = S.shut && byItself === true; paintMe(); sign(); }; if (byItself === true || !F.ensureTerms) { wait(); return; }
      S.oking = true; S.card = null; if (S.off) S.off();
      F.ensureTerms().then(function (ok) { if (me !== S) return; S.oking = false; if (ok) okay(); else wait(); }); return;
    }
    S.oking = true; if (byItself !== true) { S.step = "ok"; paintMe(); sign(); }
    (S.groups || !S.okIds ? Promise.resolve(few(S)) : crews(S).then(function () { return few(S); })).then(function (g) {
      if (S.okIds) { if (!g) return -1; g = g.filter(function (x) { return S.okIds.indexOf(String(x.id)) >= 0; }); }   // the others have the line: never twice
      return PN.home.tell(L("Jag är okej nu. Tack för att ni kollade.", "I am OK now. Thank you for checking."), { groups: g, left: left });
    }).then(function (n) {
      if (me !== S) return;
      S.oking = false; log({ act: "okay", n: n, left: left.length });
      if (left.length && (n || S.okIds)) { S.okIds = left.map(function (x) { return String(x.id); }); S.okTo = left; }
      if (left.length || n < 0 || !n && !S.okIds) { var was = S.step + S.okNames, nm = S.okNames = S.okTo ? names(S.okTo) : ""; if (was !== "okno" + nm) { S.step = "okno"; paintMe(); } sign(); S.again = setTimeout(function () { okay(true); }, TRY_MS); return; }
      shutMe(); api().toast(L("Gruppen vet att du är okej.", "Your group knows that you are OK."), { id: "sos-ok", kind: "safety", ok: true, ms: 5000 });
    });
  }
  function goOn() { if (!me) return; if (me.step === "okno") okay(true); else if (me.step === "none" && trying(me)) send(true); }   // the net is back, or the app is in front again
  W.addEventListener("online", goOn);
  function leave() { if (me && me.goNow) me.goNow(); }   // the phone is locked, or an other app is in front
  W.addEventListener("pagehide", leave);

  /* ---------- the newest chat lines, on both cards ---------- */
  // S = me or the alarm of a friend. S.heard = [{ id, name, body, at, me }], drawn in S.box. Lines that people wrote after the SOS.
  function feed(S) { var b = el("div", "so-feed"); b.setAttribute("aria-live", "polite"); S.box = b; drawFeed(S); return b; }
  function short(t) { return String(t || "").replace(/https?:\/\/\S+/g, "").replace(HEAD, "").replace(/\s+/g, " ").trim(); }
  function drawFeed(S) {
    if (!S || !S.box) return;
    S.box.textContent = "";
    var l = S.heard.slice(-3);
    if (!l.length) { S.box.appendChild(el("p", "so-wait", S === me ? L("Väntar på svar. Det kommer här.", "Waiting for an answer. It comes here.") : "")); S.box.hidden = S !== me; return; }
    S.box.hidden = false;
    l.forEach(function (m) { var p = el("p", "so-msg"); p.appendChild(el("b", "", m.name || L("Någon", "Somebody"))); p.appendChild(el("span", "", short(m.body))); p.appendChild(el("small", "", hhmm(m.at))); S.box.appendChild(p); });
  }
  // Straight to the server: after a tap js/warm.js answers a chat call from the phone (up to 20 min old): no SOS line in it, or the one of an other friend.
  function msgs(gid, after) {
    return (PN.rpcNet || api().rpc)("group_msgs", { p_group_id: gid, p_after_id: after || 0 }).then(function (r) { return r && !r.error && Array.isArray(r.data) ? r.data : []; }, function () { return []; });
  }
  function listen(S) {   // the sender: each of my groups in turn, one call every 4 s (20 s when the card is away, 2 min after the first two hours)
    var i = 0, k = 0; clearInterval(S.iv);
    S.iv = setInterval(function () {
      if (me === S && awake(S) && S.step === "sent" && !S.shut && !D.hidden && Date.now() - Math.max(S.look || 0, S.sosAt) >= 60e3 && now() - S.at < 3600e3) {
        S.look = Date.now(); locate(false, moved); if (S.card) S.card.querySelector(".al-s").textContent = sentSub(S);
      }
      var g = S.groups || []; if (me !== S || D.hidden || !g.length || k++ % (now() - S.at > 7200e3 ? 30 : S.shut ? 5 : 1)) return;
      var x = g[i++ % g.length];
      msgs(x.id, x._last || 0).then(function (l) {
        l.forEach(function (m) {
          x._last = Math.max(x._last || 0, +m.id || 0); var at = Date.parse(m.created_at);
          if (m.is_me || at < S.at - 30000 || S.heard.some(function (y) { return y.id === m.id; })) return;
          S.heard.push({ id: m.id, name: m.name, body: m.body, at: at });
        });
        var had = S.heardN | 0; S.heardN = S.heard.length; S.heard.sort(function (a, b) { return a.at - b.at; }); if (me === S) { drawFeed(S); if (S.heardN !== had) sign(); }   // the sign counts the answers
      });
    }, 4000);
  }

  /* ---------- the friend ----------
     Each SOS has its own card and its own place in PN.alarm. Two friends can need help in the same minute: the second one never closes the
     first one, and a button goes from one to the other. An alarm is "seen" when its card was in sight or when a person closed it. */
  var frs = [], frN = 0, shutL = {};   // shutL = the alarms whose card I closed: link → its friend (in the memory only). A tap on the mark on the map opens the card again
  function alive(f) { return frs.indexOf(f) >= 0; }
  function kept() {   // sw.js puts each SOS push in its own file: { title, tag, url, at }. Oldest first.
    return safe(function () {
      return caches.open("olnu-pending").then(function (c) {
        return c.keys().then(function (ks) { return Promise.all(ks.filter(function (r) { return /\/__sos$/.test(String(r.url)); }).map(function (r) { return c.match(r).then(function (x) { return x.json(); }).then(function (k) { k._r = r; return k; }).catch(function () { return null; }); })); });
      }).then(function (l) { return l.filter(Boolean).sort(function (a, b) { return a.at - b.at; }); }).catch(function () { return []; });
    }, null) || Promise.resolve([]);
  }
  function forget(k) { if (k && k._r) safe(function () { caches.open("olnu-pending").then(function (c) { return c["delete"](k._r); }).catch(function () {}); }); }   // no place of a friend stays on my phone
  function fromPush(k) {   // the name and the time that the push has
    var n = /^\S+\s+(.{1,40}?) behöver hjälp/.exec(String((k && k.title) || "")), t = /^olnu-sos-(\d{10,})$/.exec(String((k && k.tag) || ""));
    return { name: n ? n[1] : "", at: t ? +t[1] : k ? +k.at || 0 : 0 };
  }
  function seenKey(at, s) { return String(at || "") + "|" + String(s || ""); }
  function seenList() { return safe(function () { return W.U.ls.getJSON("olnu.sosSeen", []) || []; }, []); }
  function seenNow(f) { var k = seenKey(f.at, f.s), l = seenList(); f.shown = true; if (l.indexOf(k) < 0) l.push(k); safe(function () { W.U.ls.setJSON("olnu.sosSeen", l.slice(-20)); }); }   // "seen" = no sound the next time. The push itself stays on the phone until "Stäng", "är okej nu" or 1 hour: the phone can start the app again while I call her (hunt-safety-9)
  // Is this push the alarm that has a card already? Same place: yes, if the names do not say no. An other place: the same friend, later
  // (the server takes one alarm in 3 minutes from a person, so two within that time are two people with one name).
  function same(f, s, i) {
    if (f.name && i.name && f.name !== i.name) return false;
    var gap = f.at && i.at ? Math.abs(i.at - f.at) : 0;
    return f.s === s ? !!(f.name && i.name) || gap < 120e3 : !!(f.name && i.name) && gap > 170e3;
  }
  // s = "lat,lng" of the push link. true = handled here, nothing exact to mark on the map (social.js showSosLink asks).
  function link(s, k) {
    var p = read(s); if (!p || !PN.alarm) return false;
    safe(function () { var m = api().map; if (!m.getPane("sos")) m.createPane("sos").style.zIndex = 690; });   // her mark lies over every bar sign, face and name: most alarms come from a bar
    if (k) start(k); else kept().then(function (l) {   // two friends with an unknown place have the same link: take the one that nobody has seen
      l = l.filter(function (x) { return String(x.url || "").indexOf(String(s)) >= 0; }); var seen = seenList();
      start(l.filter(function (x) { return seen.indexOf(seenKey(fromPush(x).at, s)) < 0; }).pop() || l.pop() || null);
    });
    return p.kind !== "exact";
    function start(k) {
      var i = fromPush(k), b = shutL[s], f = frs.filter(function (x) { return same(x, s, i); })[0];
      if (b) { clearInterval(b.iv); delete shutL[s]; if (k) b = null; else { i.name = b.name; i.at = b.at; } }   // I come back to her: her name at once, and no alarm sound
      if (f && f.s === s && !(i.at && f.at && i.at - f.at > 120e3)) { if ((!f.name && i.name) || (!f.at && i.at)) { f.name = f.name || i.name; f.at = f.at || i.at; f.k = f.k || k; paintFr(f); } return; }
      if (f) forget(f.k);   // her older alarm: this one takes its place
      if (!f) frs.push(f = { key: "sos-fr-" + (++frN), name: i.name, gid: null, who: "", heard: [], box: null, tel: "", going: false, off: null });
      var was = !!i.at && seenList().indexOf(seenKey(i.at, s)) >= 0;   // I have seen it, and the app has started again: the card, no sound
      f.s = s; f.p = p; f.at = i.at; f.k = k; f.text = ""; f.moved = f.ok = f.last = 0; f.shown = f.rang = !!b || was;   // new, or her newer alarm
      [f, b].forEach(function (x) { if (x && x.mk) { safe(function () { x.mk.remove(); }); x.mk = null; } }); if (p.kind === "area") f.mk = area(p);
      log({ act: "friend", p: p.kind, n: frs.length });
      if (frs.some(function (x) { return x !== f && !x.shown; })) frs.forEach(paintFr); else front(f);   // the new one lies on top when the others have been seen
      find(f, 0); locate(true, closer); streetOf(f);
    }
  }
  function streetOf(f) { if (f.soon) f.soon(); f.soon = f.p.kind === "exact" ? safe(function () { return PN.where.soon(f.p.lat, f.p.lng, closer); }, null) : null; }   // the map flies there, and its streets come in the next seconds
  function wrongBy(r) { return L("Ungefärlig plats. Den kan vara ", "A rough place. It can be ") + how(r).replace(".0 ", " ").replace(",0 ", " ") + L(" fel.", " wrong."); }
  function tok(n) { return safe(function () { return getComputedStyle(D.documentElement).getPropertyValue(n).trim(); }, "") || "red"; }   // the map wants a real colour, no var()
  function area(p) {   // about here: a circle, never a dot
    return safe(function () {
      var m = api().map, l = W.L.circle([p.lat, p.lng], { radius: p.r, className: "so-ring", color: tok("--ds-red-t"), weight: 2, dashArray: "6 6", fillColor: tok("--ds-red"), fillOpacity: 0.12, interactive: false }).addTo(m);
      m.setView([p.lat, p.lng], p.r > 2000 ? 11 : 14, { animate: false }); setTimeout(function () { l.remove(); }, 3600e3); return l;
    }, null);
  }
  function shutFr(f) { if (!alive(f)) return; clearInterval(f.iv); if (f.soon) f.soon(); frs.splice(frs.indexOf(f), 1); seenNow(f); forget(f.k); f.off(); frs.forEach(paintFr); if (!f.ok) { shutL[f.s] = f; if (f.gid && f.p.kind !== "none") after(f); } }
  // The card is away, and the red mark stays on my map: it leaves when she writes that she is okay, and I hear it. At most 1 hour, as the mark.
  function after(f) {
    var t0 = Date.now(); f.iv = setInterval(function () {
      if (Date.now() - t0 > 3600e3) { clearInterval(f.iv); return; }
      if (!D.hidden) msgs(f.gid, f.last).then(function (l) {
        l.forEach(function (m) { f.last = Math.max(f.last, +m.id || 0); if (!m.is_me && m.name === f.who && OKAY.test(m.body)) f.ok = Date.parse(m.created_at); });
        if (f.ok && shutL[f.s] === f) { clearInterval(f.iv); delete shutL[f.s]; unmark(f); api().toast((f.name || L("Din vän", "Your friend")) + L(" är okej nu.", " is OK now."), { id: "sos-fr-ok", kind: "safety", ok: true, ms: 6000 }); }
      });
    }, 30000);
  }
  // My own place, for "450 m från dig": a real reading of the last 15 minutes, or nothing. Never lastLoc(): that can be the place of last week.
  function mine() {
    var t = Date.now(), b = safe(function () { return PN.herePlace({ maxAge: 15 * 60e3, maxAcc: 500 }); }, null), F = W.FASTPOS && W.FASTPOS.last, c = F && F.pos && F.pos.coords;
    fixes.concat(c ? { lat: c.latitude, lng: c.longitude, acc: +c.accuracy, at: F.at } : []).forEach(function (x) { if (t - x.at <= 15 * 60e3 && x.acc >= 0 && x.acc <= 500 && (!b || x.at > b.at)) b = x; });
    return b;
  }
  function away(p) { var m = mine(); return m ? (p.kind === "area" || p.r || m.acc > EXACT_M ? L("Ungefär ", "About ") : "") + how(dist(m, p)) + L(" från dig", " from you") : ""; }
  // The bar or the street FIRST and large, the metres and the rest under it (reader "safety", home-f: "480 m från dig" told nobody where to go)
  function placeLines(p) {
    var w = p.kind === "exact" ? safe(function () { return PN.where.of(p.lat, p.lng); }, null) : null, m = away(p), head = w && w.head;
    return head ? [head, [w.rest, m].filter(Boolean).join(" · ")] : [m || L("Platsen är på kartan.", "The place is on the map."), ""];
  }
  function closer() { frs.forEach(function (f) { if (!f.row) return; var l = placeLines(f.p); f.row.lastElementChild.textContent = l[0]; f.row2.textContent = l[1]; f.row2.hidden = !l[1]; sayIt(f.card, f.p); }); }   // my place came, or the street: only the words change, no button moves (the card stands on its foot)
  function wayHref(p) { return "https://www.google.com/maps/dir/?api=1&destination=" + p.lat.toFixed(5) + "," + p.lng.toFixed(5) + "&travelmode=walking"; }
  function whenText(at) {
    if (!at) return "";
    var m = Math.max(0, Math.round((now() - at) / 60000));
    return m >= 60 ? L("Larmet är från kl ", "The alarm is from ") + hhmm(at) + "." : L("Larm kl ", "Alarm at ") + hhmm(at) + (m < 1 ? L(", nyss.", ", just now.") : L(", för\u00a0" + m + "\u00a0min sedan.", ", " + m + " min ago."));
  }
  function paintFr(f) {
    if (!alive(f)) return;
    var nm = f.name || L("En vän", "A friend"), body = [], btns = [], p = f.p, said = short(f.text).replace(/^(Jag behöver hjälp\.|I need help\.)\s*/, "").replace(/:\s+(Ring mig|Call me)/, ". $1"), close = function () { shutFr(f); };
    f.row = f.box = f.card = null;
    if (f.ok) {   // she is okay: under the alarm of an other friend that is still open
      var g = PN.alarm.card({ kind: "help", icon: "check", title: nm + L(" är okej nu", " is OK now"), sub: L("Skrev det i gruppen kl ", "Wrote it in the group at ") + hhmm(f.ok) + ".", btns: [{ t: L("Skönt", "Good"), icon: "check", cls: "green big", fn: close }] });
      g.classList.add("al-okay"); f.off = PN.alarm(g, { key: f.key, kind: "quiet" }); return;
    }
    if (p.home) body.push(row("home", nm + L(" skriver att hen är hemma hos sig.", " writes that they are at home."), "so-big"));
    else if (p.kind === "none") body.push(row("help", L("Platsen är okänd. Ring " + (f.name || "din vän") + ".", "The place is unknown. Call " + (f.name || "your friend") + "."), "so-big"));
    else { var l2 = placeLines(p); f.row = row("pin", l2[0], "so-big"); f.row2 = el("p", "so-rest", l2[1]); f.row2.hidden = !l2[1]; body.push(f.row, f.row2); }
    if (f.moved && !p.home) body.push(row("clock", L("Ny plats kl ", "New place at ") + hhmm(f.moved) + ".", ""));
    if (p.kind === "area") body.push(row("area", wrongBy(p.r), ""));
    if (said) { var q = el("p", "so-quote"); q.appendChild(el("b", "", nm + ":")); q.appendChild(el("span", "", " " + said)); body.push(q); }
    body.push(feed(f));
    var pri = !f.tel, way = null, go = null;
    if (f.tel) btns.push({ t: L("Ring ", "Call ") + nm, s: f.telText, icon: "phone", cls: "pri big", href: "tel:" + f.tel });
    if (p.kind !== "none" || p.home) go = f.going ? { t: L("Du är på väg", "You are on your way"), s: f.goSent ? nm + L(" och gruppen vet det.", " and the group know it.") : f.goSent === false ? L("Gruppen fick inte veta det. Ring eller skriv.", "The group did not hear it. Call or write.") : "", icon: "check", cls: "green", fn: function () {} }
      : { t: L("Jag går dit", "I am going there"), s: f.gid ? nm + L(" och gruppen får veta.", " and the group are told.") : "", icon: "walk", cls: pri ? "pri big" : "", fn: function () { going(f); } };
    if (p.kind !== "none") way = { t: L("Visa vägen", "Show the way"), icon: "route-home", href: wayHref(p), ext: true };
    else if (f.gid) way = { t: L("Skriv till " + nm, "Write to " + nm), icon: "chat", cls: pri && !p.home ? "pri big" : "", fn: function () { var g = f.gid; shutFr(f); safe(function () { W.SOCIAL.openChatLink(g); }); } };
    if (go && way && !pri) btns.push([go, way]); else btns.push(go, way);   // with "Ring Lisa" on top they stand side by side: "Ring 112" is in sight on a small phone too
    btns.push(c112("", p));
    frs.forEach(function (o) { if (o !== f && !o.ok) btns.push({ t: L("Visa larmet från ", "Show the alarm from ") + (o.name || L("en annan vän", "an other friend")), icon: "sos", fn: function () { front(o); } }); });
    btns.push({ t: L("Stäng", "Close"), cls: "txt", fn: close });
    var c = PN.alarm.card({ kind: "help", icon: "sos", title: nm + L(" behöver hjälp", " needs help"), sub: whenText(f.at), body: body, btns: btns });
    if (p.kind === "exact") c.appendChild(el("p", "so-112", L("Koordinater: ", "Coordinates: ") + numbers(p)));   // the words to say stand in the button; the numbers last
    f.card = c; if (f.name) marks(f, function (e) { e.lastElementChild.textContent = nm + L(" behöver hjälp", " needs help"); });
    f.off = PN.alarm(c, { key: f.key, kind: "help", tones: !f.shown, again: !f.rang, seen: f.shown ? null : function () { seenNow(f); } });
    f.rang = true;
  }
  function front(f) { frs.forEach(function (x) { if (x !== f && x.off) x.off(); }); paintFr(f); frs.forEach(function (x) { if (x !== f) paintFr(x); }); }
  function going(f) {
    if (!alive(f) || f.going) return;
    f.going = true; log({ act: "going" }); if (f.lost) f.goSent = false; paintFr(f); goLine(f);
  }
  function goLine(f) {   // her group can come after the tap (a slow network): then the line goes at that moment (hunt-safety-14)
    if (!f.going || !f.gid || f.goSent != null) return;
    f.goSent = null; say(f.gid, L("Jag går till " + (f.name || "dig") + " nu.", "I am going to " + (f.name || "you") + " now.")).then(function (ok) { f.goSent = ok; paintFr(f); });
  }
  function say(gid, text) {   // one chat line + its push. An unread rules sheet never stops it: then nothing is written.
    return PN.home.tell(text, { groups: [{ id: gid }] }).then(function (n) { return n > 0; });
  }
  function spot(body) { var q = /[?&]q=(-?[\d.]+,-?[\d.]+)/.exec(String(body)); return q ? read(q[1]) : null; }   // the place in an SOS line
  // Words, time and the group of the SOS: her line in my group chats. First her name with this place, then her name alone. A line of somebody
  // else counts only when one person wrote this place in the same minute (a name can be an other one in an other group).
  function find(f, n) {
    var a = api(), later = function (ms, m) { setTimeout(function () { find(f, m); }, ms); };
    if (!alive(f)) return;
    if (!a || !a.LIVE || (a.authed && !a.authed())) { if (n < 60) later(1000, n + 1); return; }   // the app has just been opened by the push
    PN.home.groups(12).then(function (gs) {
      if (!gs) { later(5000, 0); return null; }   // no answer: ask again as long as the card is there
      return Promise.all(gs.map(function (g) { return msgs(g.id, 0).then(function (l) { return l.map(function (m) { m._g = g; return m; }); }); }));
    }).then(function (all) {
      if (!all || !alive(f)) return;
      var when = function (m) { return Date.parse(m.created_at); }, l = [].concat.apply([], all).filter(function (m) { return !m.is_me && String(m.body).indexOf(HEAD) === 0 && now() - when(m) < MAX_AGE; }).sort(function (x, y) { return when(y) - when(x); });
      var here = l.filter(function (m) { var p = f.p.kind !== "none" && spot(m.body); return p && Math.abs(p.lat - f.p.lat) < 1e-6 && Math.abs(p.lng - f.p.lng) < 1e-6; }), hers = f.name ? l.filter(function (m) { return m.name === f.name; }) : [];
      var hit = f.name ? here.filter(function (m) { return m.name === f.name; })[0] || hers[0] || one(here.filter(function (m) { return f.at && Math.abs(when(m) - f.at) < 60e3; })) : one(here, true) || (here.length ? null : one(l));
      if (hit) { f.name = f.name || hit.name; f.who = hit.name; f.at = f.at || when(hit); f.text = hit.body; f.gid = hit._g.id; f.last = +hit.id; paintFr(f); watch(f); phone(f); goLine(f); }
      else if (n < 3) later(4000, n + 1);   // the line can come a second after the push
      else { f.lost = true; if (f.going) { f.goSent = false; paintFr(f); } }   // no group found: "on your way" without "they know it" 
    });
  }
  // No name from the push: the newest line counts only when ONE person sent an SOS in the last 15 min (place = a line with this very place: any
  // time). Else "En vän": never a wrong name.
  function one(l, place) { var n = l.filter(function (m) { return place || now() - Date.parse(m.created_at) < 15 * 60e3; }); return n.length && n.every(function (m) { return m.name === n[0].name; }) ? n[0] : null; }
  function watch(f) {
    clearInterval(f.iv);
    var ask = function () {
      if (!alive(f) || D.hidden) return;
      msgs(f.gid, f.last).then(function (l) {
        if (!alive(f) || !l.length) return;
        var news = false;
        l.forEach(function (m) {
          f.last = Math.max(f.last, +m.id || 0); if (m.is_me) return;
          var hers = m.name === f.who, at = Date.parse(m.created_at);
          if (hers && OKAY.test(m.body)) { f.ok = at; news = true; unmark(f); forget(f.k); return; }
          if (hers && String(m.body).indexOf(HEAD) === 0) { moveFr(f, m.body, at); news = true; }
          f.heard.push({ id: m.id, name: m.name, body: m.body, at: at });
        });
        if (f.ok) clearInterval(f.iv);
        if (news) paintFr(f); else drawFeed(f);
      });
    };
    ask(); f.iv = setInterval(ask, 6000);
  }
  // Her phone found a better place after the alarm (update() above): the card and "Visa vägen" follow it, and the old mark leaves the map.
  function moveFr(f, body, at) {
    var p = spot(body); f.ok = 0;
    if (!p) { if (/hemma hos mig|at my home/.test(body) && at > f.at) { f.p = { kind: "none", lat: 0, lng: 0, r: 0, home: true }; f.moved = at; unmark(f); } return; }
    f.p = p; f.moved = at; streetOf(f); unmark(f);
    f.mk = p.kind === "area" ? area(p) : show(p, f.name || "");
  }
  // The mark of social.js showSosLink on the map: it is hers when it has her link
  function marks(f, fn) { safe(function () { D.querySelectorAll(".sos-mk").forEach(function (e) { if (e.getAttribute("data-s") === f.s) fn(e); }); }); }
  function unmark(f) { marks(f, function (e) { e.style.display = "none"; }); if (f.mk) safe(function () { f.mk.remove(); }); f.mk = null; }
  // "Ring Lisa": only a number that Lisa has saved for this group and that the group already sees in the shared tab (rundan.js). name = her
  // whole name in THAT group. Two people with that name = no number, also when only one of them has saved one: never call the wrong one.
  function numberOf(gid, name, cb) {   // cb("0701234567", "070-123 45 67")
    api().rpc("rnd_group", { p_group_id: gid }).then(function (r) {
      var d = r && !r.error ? api().parseData(r.data) : null, m = ((d && d.members) || []).filter(function (x) { return !x.is_me && x.name === name; }), n = m.length === 1 && /^0\d{6,}$/.test(String(m[0].swish || "")) ? String(m[0].swish) : "";
      if (n) cb(n, n.slice(0, 3) + "-" + n.slice(3, 6) + " " + n.slice(6, 8) + " " + n.slice(8));
    }, function () {});
  }
  function phone(f) { numberOf(f.gid, f.who, function (n, t) { f.tel = n; f.telText = t; paintFr(f); }); }

  /* ---------- "Oskar har inte svarat" (Följ mig hem): gw.js paintAlerts hands each new alarm over ---------- */
  // a = { walk_id, name, due_at, alert_at, last_lat, last_lng, last_at }; seen() stores it, only after it was in sight.
  function silent(a, seen) {
    var w = walkOf(a), nm = (w && w.name) || a.name || L("Din kompis", "Your friend"), off, has = a.last_lat != null && num(+a.last_lat), p = { lat: +a.last_lat, lng: +a.last_lng, r: 0 }, body = [];
    var q = has && w && num(w.acc) ? (w.acc > EXACT_M ? { kind: "area", r: gridOf(w.acc)[2] } : null) : has ? read(p.lat + "," + p.lng) : null;
    if (q && q.kind === "area") p.r = q.r;   // never an exact point for a rough reading
    var w0 = has && !p.r ? safe(function () { return PN.where.of(p.lat, p.lng); }, null) : null, at = w0 ? w0.head : "", when = L("kl ", "at ") + hhmm(Date.parse(a.last_at)), line = function () { return at ? [w0.rest, away(p), when].filter(Boolean).join(" · ") : [away(p), when].filter(Boolean).join(" · "); };
    var top = has ? row("pin", at || line(), "so-big") : row("help", L("Vi har ingen plats.", "We have no place."), "so-big"), sub = at ? el("p", "so-rest", line()) : null; body.push(top); if (sub) body.push(sub);
    if (p.r) body.push(row("area", wrongBy(p.r), ""));
    var gone = false, shown = false, gid = groupOf(a), g = null, tel = "", telText = "";
    var write = function () { close(); if (g) safe(function () { W.SOCIAL.openChatLink(g.id); }); else safe(function () { api().showGroups(); }); };
    var check = function () {
      close(); if (has) show(p, nm);
      if (g) say(g.id, L("Jag kollar till " + nm + " nu.", "I am checking on " + nm + " now.")).then(function (ok) { if (!ok) api().toast(L("Gruppen fick inte veta att du kollar. Ring eller skriv.", "Your group did not hear that you are checking. Call or write."), { id: "sos-check", kind: "safety", err: true, ms: 8000 }); });
    };
    var draw = function () {
      var b = tel ? [{ t: L("Ring ", "Call ") + nm, s: telText, icon: "phone", cls: "pri big", href: "tel:" + tel }] : [];
      b.push({ t: L("Jag kollar till ", "I check on ") + nm, s: g ? L("Gruppen får veta.", "Your group is told.") : "", icon: "walk", cls: tel ? "" : "pri big", fn: check });
      if (has) b.push({ t: L("Visa senaste plats", "Show the last place"), icon: "map", fn: function () { close(); show(p, nm); } });
      b.push({ t: L("Skriv till ", "Write to ") + nm, icon: "chat", fn: write }, c112(), { t: L("Stäng", "Close"), cls: "txt", fn: close });
      var c = PN.alarm.card({ kind: "quiet", icon: "bell", title: nm + L(" har inte svarat", " has not answered"), sub: L("Skulle vara hemma kl ", "Should be home at ") + hhmm(Date.parse(a.due_at)) + ".", body: body, btns: b });
      off = PN.alarm(c, { key: "silent-" + a.walk_id, kind: "quiet", tones: !shown, seen: shown ? null : function () { shown = true; seen(); } });
    };
    var close = function () { gone = true; seen(); off(); };
    draw(); if (has) locate(true, function () { if (!gone) (sub || top.lastElementChild).textContent = line(); });   // my place came: the metres are right now
    gid.then(function (x) {
      if (gone || !x) return; g = x; draw();
      numberOf(x.id, x.name, function (n, t) { if (!gone) { tel = n; telText = t; draw(); } });
    });
    return function () { gone = true; off(); };
  }
  function show(p, nm) { return safe(function () { var a = api(), c; if (a.sheetOpen()) a.closeSheet(); a.map.setView([p.lat, p.lng], p.r > 2000 ? 11 : p.r ? 14 : 17, { animate: false }); c = W.L.circle([p.lat, p.lng], { radius: p.r || 40, className: "so-ring", color: tok("--ds-red-t"), weight: 3, fillColor: tok("--ds-red"), fillOpacity: 0.12, interactive: false }).addTo(a.map).bindTooltip(nm); setTimeout(function () { c.remove(); }, 3600e3); return c; }, null); }   // no place of a friend stays on my map
  function walkOf(a) { return safe(function () { return W.HEMFOLJ._poll().watching.filter(function (x) { return String(x.id) === String(a.walk_id); })[0]; }, null) || null; }
  // Which Oskar? The alarm itself has only his first name. The walk has his whole name and its group. Sure = that group is one of mine, or my
  // groups have somebody with exactly that first name AND surname. Not sure = null: no number and no chat line. Never the wrong Oskar.
  function groupOf(a) {   // → { id, name } (his name in that group) or null
    var w = walkOf(a); if (!w || !w.name) return Promise.resolve(null);
    return PN.home.groups(12).then(function (gs) {
      var g = (gs || []).filter(function (x) { return w.group_name && x.name === w.group_name; }); if (g.length === 1) return { id: g[0].id, name: w.name };
      if (!/\S\s+\S/.test(w.name)) return null;
      return api().rpc("home_status", { p_last: false }).then(function (r) { var d = r && !r.error ? api().parseData(r.data) : null, h = (Array.isArray(d) ? d : []).filter(function (x) { return !x.is_me && x.name === w.name; })[0]; return h ? { id: h.group_id, name: h.name } : null; }, function () { return null; });
    });
  }

  /* ---------- an SOS that came while the app was closed or open ---------- */
  function waiting() {   // the app was opened by its icon, not by the push: every SOS of the last hour that nobody has seen gets its card
    kept().then(function (l) {
      l.forEach(function (k) {
        var u = /[?&]sos=([-\d.]+,[-\d.]+)/.exec(String(k.url || ""));
        if (!u || Date.now() - (+k.at || 0) > 3600e3) { forget(k); return; }   // k.at = when this phone got it, by its own clock
        if (frs.some(function (f) { return f.k && f.k.url === k.url && f.k.tag === k.tag; })) return;   // its card is open
        link(u[1], k); if (read(u[1]).kind === "exact") safe(function () { W.SOCIAL.showSosLink(u[1]); });   // + the mark on the map
      });
    });
  }
  safe(function () {
    navigator.serviceWorker.addEventListener("message", function (e) { var d = e.data || {}; if (d.type === "olnu-push" && /^olnu-sos-/.test(String(d.tag || ""))) setTimeout(waiting, 50); });
  });
  D.addEventListener("visibilitychange", function () { if (D.hidden) leave(); else { goOn(); waiting(); safe(function () { if (W.GW._wt().mine) W.GW._tick(); }); } });
  PN.sos = { open: open, state: state, chip: chip, chipHTML: chipHTML, link: link, silent: silent, place: place, code: code, read: read, blur: blur, words: words, line: line, verdict: verdict, HEAD: HEAD, _me: function () { return me; }, _frs: function () { return frs; }, _waiting: waiting, _wake: wakeUp, _wait: function (ms) { WAIT_MS = ms; } };
  W.PNSOS = { init: function (a) { A = a; setTimeout(wakeUp, 600); }, onAuthed: function () { setTimeout(waiting, 1200); setTimeout(probe, 30000); }, openWalkLink: function () { safe(function () { W.GW._tick(); }); } };   // ?walk=ID&chk=1 in an open app: ask the alarm clock at once, 30 s are short
  if (PN.mod) PN.mod("PNSOS");
})();
