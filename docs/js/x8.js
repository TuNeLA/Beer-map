/* PintsNow — X8 weak-signal mode (lane x8, 11 Nov 2026; PLAN-TUESDAY "X8"). Loaded before app.js. window.X8.
   1. ÖL! outbox: a beer tap that can not reach the server (offline, timeout, fetch error, 5xx) is kept here and sent later.
      localStorage "olnu.x8.outbox" (memory fallback when storage fails), max 5 items, each dropped 90 min after the tap.
      Item = { id (made on the phone), at (tap time), lat, lng, precise, home, ghost, sent (1st send time), tries, next }.
      1 Jan 2027 (lane offline): the queue moved to js/outbox.js (ÖL! and Annat in ONE queue, kept until 05:00, old drinks in one
      call, never counted twice). Left here: load() = what an older version kept; bind() gives it to the new queue once.
   2. Stale mode: 2 failed polls in a row, or the browser is offline → the last map, pins and counts stay and ONE calm
      caption "Senast uppdaterad 22:14" shows under the HUD row (p#x8-stale; place + look: pnds.css "lane:x8"). The next good poll hides it. Poll back-off
      (app.js schedulePoll asks delay()): 5, 10, 20, 40, 60 s (+/- 20 %), offline: one try per 60 s. No red banner, no loop.
   3. Snapshot: the last good poll_v2 answer (≤ 300 pins, same user, tonight only). start1 (14 Nov 2026, I-107): app.js draws
      it FIRST on every start (app-poll.js x8Snap), the first good poll replaces it. Privacy rules: other people only from
      tonight (before the next 05:00) and ≤ 3 h old, strangers and the live total ≤ 30 min; older = only my own pin and
      check-in; after 05:00 or for another user the snapshot is deleted. While snapshot pins are on the map: body.x8-snap
      (the people pins are dimmed) + the caption with the snapshot's time. No alerts, sounds or toasts from stored data.
   4. X8.persist(why): ask the browser once per start to keep the storage (navigator.storage.persist; no prompt in Chrome and
      Safari; never in Firefox, which asks the user). Called after a beer / check-in tonight or in the installed app.
   5. X8.wipe(why): logout / account deletion → other people's data leaves the phone (list at "wipe" below).
   Copy: DIALEKT keys "x8.*" (sv-neutral + en-neutral). No notifications, no browser dialogs.
   Public: window.X8 = { bind, add, list, count, flush, isNet, say, pollOk, pollFail, stale, delay, snapSave, snapGet, snapShow,
   persist, wipe, _s }. */
(function () {
  "use strict";
  var KEY = "olnu.x8.outbox", LAST = "olnu.x8.last", SNAP = "olnu.x8.snap";
  var TTL = 24 * 3600e3, SNAP_MS = 3 * 3600e3, SNAP_EVERY = 60e3;
  var P = {
    "x8.pending": "🍺 Skål! Ölen räknas…",
    "x8.queued": "📡 Ölen ä sparad. Skickas när du har täckning.",
    "x8.queuedN": "📡 {n} öl sparade. Skickas när du har täckning.",
    "x8.full": "📡 Fem öl väntar redan på täckning. Ta det lugnt en stund!",
    "x8.sent": "📡 Ölen från {time} ä skickad",
    // review13 T-40 (UX-16, DR-19): "Senast uppdaterad" read like news; it shows only when the data is > 2 min old
    "x8.stale": "Data från {time} · uppdaterar…",
    "x8.off": "Offline · data från {time}",   // uifix4 (design review small fix 26): offline says so
    "x8.offnone": "Offline · ingen täckning just nu",
    "x8.nonet": "Ingen täckning just nu",
    // T-40: "Det är mycket nu" read as "the bar is busy". Now: what is wrong + when the app tries again + "Försök nu"
    // (short: the line has about 30 characters next to the button at 390 px)
    "x8.busy": "Servern är seg. Igen om {s} s",   // perf: the server is overloaded (busy back-off)
    "x8.busyNow": "Servern är seg. Försöker igen…",
    "x8.retry": "Försök nu",
    // lane offline: the line also says what waits on this phone, what just arrived, and whose fault it is
    "x8.wait": "{what} väntar på nät", "x8.age": "data från {time}",
    "x8.came1": "1 dryck kom fram", "x8.came": "{n} drycker kom fram",
    "x8.down": "Servern är nere. Det du loggar sparas.", "x8.down1": "Servern är nere. 1 dryck är sparad.", "x8.downN": "Servern är nere. {n} drycker är sparade.",
    "x8.weak": "Dåligt nät · data från {time}"
  };
  var PEN = {
    "x8.pending": "🍺 Cheers! Counting your beer…",
    "x8.queued": "📡 Beer saved. It is sent when you have signal.",
    "x8.queuedN": "📡 {n} beers saved. They are sent when you have signal.",
    "x8.full": "📡 Five beers are already waiting for signal. Take it easy for a bit!",
    "x8.sent": "📡 Your beer from {time} is sent",
    "x8.stale": "Data from {time} · updating…",
    "x8.off": "Offline · data from {time}",
    "x8.offnone": "Offline · no signal right now",
    "x8.nonet": "No signal right now",
    "x8.busy": "Server is slow. Again in {s} s",
    "x8.busyNow": "The server is slow. Trying again…",
    "x8.retry": "Try now",
    "x8.wait": "{what} waiting for signal", "x8.age": "data from {time}",
    "x8.came1": "1 drink got through", "x8.came": "{n} drinks got through",
    "x8.down": "Our server is down. Drinks are saved.", "x8.down1": "Our server is down. 1 drink is saved.", "x8.downN": "Our server is down. {n} drinks are saved.",
    "x8.weak": "Weak signal · data from {time}"
  };
  try { if (window.DIALEKT && window.DIALEKT.register) { window.DIALEKT.register("sv-neutral", P); window.DIALEKT.register("en-neutral", PEN); } } catch (e) {}
  function lang() { try { return window.I18N && window.I18N.lang === "en" ? "en" : "sv"; } catch (e) { return "sv"; } }
  function say(k, vars) {
    var def = (lang() === "en" ? PEN : P)[k] || P[k] || k, out = null;
    try { if (window.DIALEKT && window.DIALEKT.t) out = window.DIALEKT.t(k, vars || {}, def); } catch (e) { out = null; }
    if (!out || out === k) out = def.replace(/\{(\w+)\}/g, function (m, v) { return vars && vars[v] != null ? String(vars[v]) : ""; });
    return String(out);
  }
  function hhmm(ms) { var d = new Date(ms); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
  function now() { return Date.now(); }
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  var trail = [];   // the last 20 outbox events (tests, Något knas?)
  function log(ev, o) {
    trail.push([Date.now() % 1e7, ev, o || {}]); if (trail.length > 20) trail.shift();
    try { if (window.PNLOG && window.PNLOG.event) window.PNLOG.event("x8." + ev, o || {}); } catch (e) {}
  }

  /* ---------- outbox store ---------- */
  var mem = null, tab = Math.random().toString(36).slice(2, 10), A = null;
  function load() {
    var q = lsGet(KEY);
    if (!Array.isArray(q)) q = mem ? mem.slice() : [];
    var t = now();
    return q.filter(function (x) { return x && x.id && isFinite(x.at) && t - x.at < TTL && t - x.at > -60e3 && isFinite(x.lat) && isFinite(x.lng); });
  }
  // memory copy only while storage fails (private mode / quota): the outbox then lives for this page only
  function save(q) { var ok = q.length ? lsSet(KEY, q) : lsSet(KEY, null); mem = ok ? null : q.slice(); }

  /* ---------- flush ---------- */
  var send = null, live = false, busy = false, timer = null, me = null, skew = 0, bootAt = now();
  function driving() { try { return !!(window.SKJUTS && window.SKJUTS.driving && window.SKJUTS.driving()); } catch (e) { return false; } }
  // What the last good map poll said about me, the clock difference (server - phone, ms) and when it came.
  function server() { return { me: me, skew: skew, at: lastGood }; }
  // The truth about the network is an answer, not a flag: some phones say "offline" while the server answers (WebKit bug 227113).
  // An answer to a question that was asked AFTER the phone said "offline", in the last minute = the flag is wrong. (The answer to an older question
  // can still come in when the net is gone: then the next ÖL! went out into nothing first.) lastAnswer = when that question was asked.
  var lastAnswer = 0, offAt = 0;
  function offNow() {
    if (navigator.onLine !== false) { offAt = 0; return false; }
    if (!offAt) offAt = now();
    return !(lastAnswer >= offAt && now() - lastAnswer < 60e3);
  }
  // A network failure (the beer may or may not have reached the server) vs a server refusal.
  function isNet(err, status) {
    if (offNow()) return true;
    if (!err) return false;
    var msg = String((err && (err.message || err.details)) || err), code = String((err && err.code) || "");
    if (/timeout|failed to fetch|fetch|network|load failed|abort|internet|disconnected|ERR_/i.test(msg)) return true;
    if (status === 0 && !code) return true;
    if (status === 502 || status === 503 || status === 504 || /^PGRST00[0-3]$/.test(code)) return true;   // lane offline: the gateway or a full database ("timed out" in two words): the tap was lost with a red text
    if (status >= 500 && !/^(P0|22|23|42|PGRST)/.test(code)) return true;   // gateway / paused project, not a PG error
    return false;
  }

  /* ---------- stale mode ---------- */
  var fails = 0, lastGood = 0, staleOn = false, capEl = null, hideT = 0, snapOn = false, snapTime = 0;
  (function () { var l = lsGet(LAST); if (l && isFinite(l.at)) lastGood = +l.at; })();
  // The ONE line on the map: my own drinks first (arrived, waiting: js/outbox.js), then whose fault it is, then the age of the data.
  // o = { came, wait (drinks), taps (["Hemma"], js/later.js), why, own, busy, s, off, stale, time }. Pure: tests/unit/offline-line.test.mjs.
  function line(o) {
    var what = (o.taps || []).concat(o.wait ? [lang() === "en" ? o.wait + (o.wait === 1 ? " drink" : " drinks") : o.wait + (o.wait === 1 ? " dryck" : " drycker")] : []).join(lang() === "en" ? " and " : " och ");
    if (o.came) return say(o.came === 1 ? "x8.came1" : "x8.came", { n: o.came });
    if (o.why === "down") return o.own || say(o.wait === 1 ? "x8.down1" : o.wait ? "x8.downN" : "x8.down", { n: o.wait });
    if (o.busy) return o.s > 0 ? say("x8.busy", { s: o.s }) : say("x8.busyNow");
    if (what) return say("x8.wait", { what: what }) + (o.time && (o.stale || o.off) ? " · " + say("x8.age", { time: o.time }) : "");
    if (!o.time) return say(o.off ? "x8.offnone" : "x8.nonet");
    return say(o.off ? "x8.off" : o.why === "weak" ? "x8.weak" : "x8.stale", { time: o.time });   // uifix4: with no network it says "Offline" itself
  }
  function mine() { var q = window.OUTBOX, k = window.LATER; return { wait: q ? q.count() : 0, came: q ? q.done() : 0, taps: k ? k.words() : [] }; }
  function capText() {
    var at = snapOn ? snapTime : lastGood, m = mine();   // snapshot pins on the map: the time of THAT data
    return line({ came: m.came, wait: m.wait, taps: m.taps, why: why, own: own, busy: busyN >= 2, s: Math.ceil((busyUntil - now()) / 1000), off: offNow(), stale: staleOn, time: at ? hhmm(at) : "" });
  }
  // T-40: while the server is slow the line counts down (1 s) and has "Försök nu" (a probe now). Else no button.
  var busyTick = 0, retryEl = null;
  function busyUi() {
    if (!capEl) return;
    var on = (busyN >= 2 && staleOn || !!signFn) && !mine().came;
    capEl.classList.toggle("x8-busy", on); document.body.classList.toggle("x8-busy-on", on);
    if (on) capEl.setAttribute("aria-live", "off"); else capEl.removeAttribute("aria-live");   // the seconds are for eyes: the voice hears the line once
    if (on && !retryEl) {
      if (window.PN && window.PN.say) window.PN.say(busyN >= 2 ? say("x8.busyNow") : capText());
      retryEl = document.createElement("button"); retryEl.type = "button"; retryEl.className = "x8-retry"; retryEl.textContent = say("x8.retry");
      retryEl.addEventListener("click", retryNow);
      capEl.appendChild(retryEl);
    } else if (!on && retryEl) { retryEl.remove(); retryEl = null; }
    clearInterval(busyTick); busyTick = 0;
    if (on) busyTick = setInterval(function () {
      if (!capEl || !staleOn || busyN < 2 && !signFn) { busyUi(); return; }
      capPut();
    }, 1000);
  }
  function capPut() { var s = capEl.querySelector("span"), x = capText(); if (s.textContent !== x) s.textContent = x; }   // the same words again = the voice reads them again
  function retryNow() {
    if (signFn) { log("retry", { s: 1 }); signTry(); return; }
    if (busyN < 2) return;
    busyUntil = now(); probeAt = 0;   // hold() lets the next poll through as the probe
    if (capEl) capPut();
    log("retry", {});
    try { if (window.PN && window.PN.refresh) window.PN.refresh(); } catch (e) {}
  }
  // T-40: after failed polls the line waits until the last good data is STALE_MS old (a short blip says nothing).
  var STALE_MS = 120e3, staleT = 0;
  function staleAfter() { var v = window.X8 && window.X8._staleAfter; return v != null && isFinite(v) ? +v : STALE_MS; }
  function show(quiet) {
    if (!live) return;
    if (!staleOn) { staleOn = true; if (!quiet) log("stale", { fails: fails }); }
    cap();
  }
  function hide() {
    if (!staleOn || busyN >= 2) return;
    staleOn = false; clearTimeout(staleT);
    cap();
  }
  // draw the line as things are now. It shows when the network is bad (staleOn) and when my own drinks wait or just arrived.
  var capIcon = "", waitN = 0;
  function cap() {
    if (!live) return;
    var m = mine(); if (m.wait !== waitN) { waitN = m.wait; setTimeout(function () { try { window.PN.updateCounts(); } catch (e) {} }, 0); }   // my number has the drinks that wait in it (js/drinks.js held())
    var on = staleOn || m.wait > 0 || m.came > 0 || m.taps.length > 0, ic = m.came ? "check" : why === "down" ? "warn" : "clock";
    if (!capEl) {
      if (!on) return;
      capEl = document.createElement("p"); capEl.id = "x8-stale"; capEl.className = "x8-stale"; capEl.setAttribute("role", "status");
      capEl.innerHTML = "<i></i><span></span>"; capEl.firstChild.setAttribute("aria-hidden", "true"); capIcon = "";
      document.body.appendChild(capEl);
    }
    document.body.classList.toggle("x8-stale-on", on);
    if (on) {
      clearTimeout(hideT);
      if (ic !== capIcon) { capIcon = ic; try { capEl.firstChild.innerHTML = window.PNI && window.PNI.svg ? window.PNI.svg(ic, "pi x8-stale-i") : ""; } catch (e) {} }
      capEl.classList.toggle("x8-came", m.came > 0); capEl.classList.toggle("x8-down", ic === "warn");
      capPut();
      capEl.classList.remove("x8-stale-out"); capEl.hidden = false;
    } else if (!capEl.hidden) {
      capEl.classList.add("x8-stale-out"); clearTimeout(hideT); hideT = setTimeout(function () { if (capEl && capEl.classList.contains("x8-stale-out")) capEl.hidden = true; }, 160);
    }
    busyUi();
  }

  /* ---------- "is it my network or is it our server?" (lane offline, 1 Jan 2027) ---------- */
  // The page and the database stand on two hosts. 3 map polls in a row failed: ask our own page for the small file status.json.
  // It comes = the network works and OUR SERVER is down (the owner can write a text in the file: a planned stop). It does not come
  // = a weak network. At most once in 2 minutes. sw.js lets this file through, so the app's own memory never answers.
  var why = "", own = "", askAt = 0;   // why: "down" | "weak" | ""
  function askPage() {
    if (now() - askAt < 120e3) return;
    var my = askAt = now(), tm = setTimeout(function () { end("weak"); }, 6000);
    function end(w, text) {
      if (my !== askAt || !tm) return;
      clearTimeout(tm); tm = 0;
      if (!fails) return;   // the server came back meanwhile
      if (w !== why) log("why", { w: w });
      why = w; own = String(text || "").slice(0, 60); cap();
    }
    try {
      fetch("./status.json?t=" + my, { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error("status"); return r.json(); })
        .then(function (d) { end("down", d && d.on ? d[lang()] || d.sv : ""); }).catch(function () { end("weak"); });
    } catch (e) { end("weak"); }
  }
  // A tap got an answer with 5xx: the network works and our server does not. So "Servern är nere, den skickas sen", and not "när du har nät". The next good poll ends it.
  function sick(status) { if (+status >= 500 && !offNow()) { why = "down"; cap(); } }
  /* ---------- the sign-in got no answer: the app was opened in a cellar, or our server is down (lane offline, 1 Jan 2027) ---------- */
  // Before: a red box until the person tapped "Försök igen". The net came back and nothing happened: no friends on the map, and the
  // drinks from the cellar stayed on the phone. Now: this line, and the sign-in starts again by itself: after 15 s, 30 s, 1 min,
  // 2 min, when the net is back and when the app is opened. Called by app-account.js signIn().
  var signFn = null, signN = 0, signT = 0, slowT = 0;
  function signed() { return !!(window.PN && window.PN.s && window.PN.s.authed); }
  function noSign() { fails = Math.max(fails, 3); if (!offNow()) askPage(); show(); }
  function signStart() { clearTimeout(slowT); slowT = setTimeout(function () { if (!signed()) noSign(); }, 10e3); }
  function signFail(again) {
    clearTimeout(slowT); clearTimeout(signT); signFn = again; signN++;
    signT = setTimeout(signTry, Math.round(Math.min(120e3, 15e3 * Math.pow(2, signN - 1)) * (0.9 + Math.random() * 0.2)));
    log("sign", { n: signN }); noSign();
  }
  function signTry() { clearTimeout(signT); var f = signFn; signFn = null; if (f && !signed()) f(); cap(); }
  // A tap on ÖL! or Annat before the sign-in is ready (p = its promise): 5 s, then the drink is kept with the time of the tap.
  // No account on this phone: p alone decides (the person may be reading a question about the account).
  function signWait(p, go, keep) {
    var at = now(), done = false;
    function end() { if (done) return; done = true; if (signed()) go(); else keep(at); }
    p.then(end, end); if (who()) setTimeout(end, 5000);
  }

  // app.js after a good poll. info = { me, server_time } (poll_v2) or null (old server)
  function pollOk(info, asked) {
    var was = fails; fails = 0; lastGood = now(); lastAnswer = Math.max(lastAnswer, asked || lastGood); lsSet(LAST, { at: lastGood });
    if (signed()) { signN = 0; signFn = null; clearTimeout(signT); }
    if (was) try { document.dispatchEvent(new Event("pn:net")); } catch (e) {}   // the net is back: lists that show a fault ask again (js/pnfill.js)
    why = own = ""; askAt = 0;
    busyEnd();
    snapHide();   // start1: live pins replaced the snapshot
    if (info && info.me && typeof info.me === "object") {
      me = info.me;
      var st = info.server_time ? Date.parse(info.server_time) : NaN;
      if (isFinite(st)) skew = st - now();
    }
    hide();
    setTimeout(function () { if (window.OUTBOX) window.OUTBOX.flush("poll"); }, 600);
  }
  function pollFail() {
    fails++;
    if (fails >= 3 && !offNow()) askPage();
    if (offNow()) show();
    else if (fails >= 2) {
      var age = lastGood ? now() - lastGood : Infinity, wait = staleAfter() - age;
      clearTimeout(staleT);
      if (wait <= 0) show();
      else staleT = setTimeout(function () { if (fails >= 2) show(); }, wait);
    }
    if (snapOn && fails === 2) log("stale", { fails: fails, snap: 1 });
  }
  // ms until the next poll after failures (null = the normal schedule)
  function delay() {
    if (busyN >= 2) return Math.max(5e3, busyUntil - now());   // perf: busy → the next map poll is the probe, after the back-off
    if (offNow()) return 60e3;
    if (!fails) return null;
    return Math.round(Math.min(60e3, 5e3 * Math.pow(2, fails - 1)) * (0.8 + Math.random() * 0.4));
  }
  window.addEventListener("offline", function () { offAt = now(); if (live) show(); });
  window.addEventListener("online", function () { cap(); setTimeout(signTry, 1000); });
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") setTimeout(signTry, 1000); });

  /* ---------- perf: busy back-off (load REPORT fix 6) ---------- */
  // app.js rpcNet1 calls netSeen(answer) for every request; busyHold(name) asks hold(name) for each background poll.
  var BUSY_MIN = 60e3, BUSY_JIT = 60e3, busyN = 0, busyUntil = 0, probeAt = 0, busyHits = 0;
  function isBusy(r) {
    var e = r && r.error; if (!e) return false;
    var st = +(r.status || e.status || 0), code = String(e.code || ""), msg = String(e.message || "");
    if (code === "busy") return false;   // our own quiet answer
    return st === 504 || st === 503 || code === "PGRST003" || msg === "timeout" || /PGRST003|upstream request timeout|gateway time-?out/i.test(msg);
  }
  function netSeen(r, asked) {
    if (!r) return;
    if (isBusy(r)) {
      busyN++; probeAt = 0;
      if (busyN >= 2) {
        busyUntil = now() + BUSY_MIN + Math.round(Math.random() * BUSY_JIT);
        if (busyN === 2) { busyHits++; log("busy", { n: busyN }); }
        show();
      }
      return;
    }
    var e = r.error, st = +(r.status || (e && e.status) || 0);
    if (e && (e.code === "busy" || !st || st >= 500)) return;   // no network / odd 5xx: says nothing either way
    lastAnswer = Math.max(lastAnswer, asked || now());
    busyEnd();
  }
  function busyEnd() {
    if (busyN < 2) { busyN = 0; return; }
    busyN = 0; busyUntil = 0; probeAt = 0; log("calm", {});
    if (staleOn && !fails) hide();
    else cap();
  }
  function busyMode() { return busyN >= 2; }   // (not "busy": x8 already has a var busy = the outbox flush flag)
  // a background poll while busy: hold it (true), except ONE probe after the back-off (then the answer decides)
  function hold() {
    if (busyN < 2) return false;
    var t = now();
    if (t >= busyUntil && (!probeAt || t - probeAt > 20e3)) { probeAt = t; return false; }
    return true;
  }

  /* ---------- snapshot of the last good poll (start1: drawn first on every start) ---------- */
  var snapAt = 0, SNAP_NEAR = 30 * 60e3, snapCss = false;
  function who() { try { var s = JSON.parse(localStorage.getItem("olnu.auth") || "null"); return s && s.user && s.user.id ? String(s.user.id).slice(0, 8) : ""; } catch (e) { return ""; } }
  // "tonight" = until the next 05:00 Stockholm (util.js U.next5am, the same rule as nightEnd / olnu.night)
  function nightOf(ms) { try { return window.U.next5am(new Date(ms)).getTime(); } catch (e) { return 0; } }
  function snapSave(d) {
    if (!d || !Array.isArray(d.pins) || now() - snapAt < SNAP_EVERY) return;
    snapAt = now();
    try {
      var o = { at: now(), u: who(), pins: d.pins.slice(0, 300), live_total: d.live_total == null ? null : d.live_total, checkins: (d.checkins || []).slice(0, 80) };
      var s = JSON.stringify(o);
      if (o.u && s.length < 160000) localStorage.setItem(SNAP, s);
    } catch (e) {}
  }
  // → { at, age, pins, checkins, live_total } or null. Only what may be shown now (privacy rules in the header):
  //   another user / not tonight / a clock that went back → deleted, null · ≤ 30 min: all · ≤ 3 h: mine + friends · older: mine only
  function snapGet() {
    var o = lsGet(SNAP);
    if (!o) return null;
    var age = now() - o.at;
    if (!Array.isArray(o.pins) || !isFinite(o.at) || !o.u || o.u !== who() || age < -60e3 || nightOf(o.at) !== nightOf(now())) { lsSet(SNAP, null); return null; }
    var fresh = age <= SNAP_MS, near = age <= SNAP_NEAR, hid = function (n) { return !!(window.LATER && window.LATER.hides(n)); };   // a block that waits for the net (js/later.js)
    return { at: +o.at, age: age,
      pins: o.pins.filter(function (p) { return p && !hid(p.friend_name) && (p.is_mine || (fresh && (p.friend_name || near))); }),
      checkins: (o.checkins || []).filter(function (c) { return c && !hid(c.name) && (c.is_mine || (fresh && (c.is_friend || near))); }),
      live_total: near ? o.live_total : null };
  }
  // app-poll.js x8Snap(): snapshot pins are on the map now → dim the people pins + ONE calm caption with the snapshot's time
  // (no toast, no spinner). The next good poll (pollOk) takes both away.
  function snapShow(at) {
    snapOn = true; snapTime = +at || 0;
    lastGood = Math.max(lastGood, snapTime);
    if (!snapCss) {
      snapCss = true;
      try {
        var el = document.createElement("style"); el.id = "x8-snap-css";
        el.textContent = "body.x8-snap .leaflet-marker-pane,body.x8-snap .leaflet-hotbars-pane{opacity:.6}";
        document.head.appendChild(el);
      } catch (e) {}
    }
    document.body.classList.add("x8-snap");
    glDim();
    show(true);
    log("snap", { min: Math.round((now() - snapTime) / 60e3) });
  }
  function snapHide() {
    if (!snapOn) return;
    snapOn = false; document.body.classList.remove("x8-snap");
    glDim();
  }
  // mapcrowd (A4b, start1 limit 2): the bar pills that Mapbox GL draws (glmap.js) are not in the marker panes, so the CSS above
  // does not reach them: the same 0.6 dim on the GL bar / lantern / cluster layers (not the restaurants, heat or clouds).
  // GL can come up after the snapshot is drawn: glmap.js says "glbars:sync" after each redraw, then the dim is set again.
  var dimMap = null, dimBase = {}, dimRaw = {}, DIM_SKIP = /^olnu-(place|heat|clouds)$/;
  function glDim() {
    try {
      var G = window.GLBARS, B = window.BASEMAP, m = G && G.on && G.on() && B && B.isMapbox && B.isMapbox() && B.mapbox() ? B.mapbox().getMapboxMap() : null;
      if (!m || !G._layers) return;
      if (m !== dimMap) { dimMap = m; dimBase = {}; dimRaw = {}; }
      G._layers().forEach(function (id) {
        var ly = m.getLayer(id); if (DIM_SKIP.test(id) || !ly || ly.type !== "symbol") return;
        var b = m.getPaintProperty(id, "icon-opacity"), was = m.__x8dim && m.__x8dim[id];
        if (!(id in dimBase) || !was) { dimBase[id] = typeof b === "number" ? b : (window.MAPFADE && MAPFADE.base(id)) || 1; dimRaw[id] = b; }   // a layer made again after a style reload: its own value (maplabels: a zoom ramp = its value; undo puts the ramp back)
        var v = snapOn ? Math.round(dimBase[id] * 60) / 100 : (dimRaw[id] != null ? dimRaw[id] : dimBase[id]);
        if (JSON.stringify(b) !== JSON.stringify(v) && (snapOn || was)) m.setPaintProperty(id, "icon-opacity", v);   // maplabels: not dimmed and not undoing a dim = leave the layer (its zoom ramp) alone
        (m.__x8dim = m.__x8dim || {})[id] = snapOn;
      });
    } catch (e) {}
  }
  document.addEventListener("glbars:sync", function () { if (snapOn || dimMap) glDim(); });

  /* ---------- persistent storage (start1; audit item 9) ---------- */
  // The anonymous account lives in localStorage only: under storage pressure (and on iPhone Safari after 7 days away) the
  // browser may delete it. persist() asks the browser to keep this site's data. Chrome and Safari decide by themselves
  // (no prompt). Firefox shows a prompt: never call it there. Once per start; the result is logged when it changes.
  var persistAsked = false, PERSIST = "olnu.x8.persist";
  function persist(why) {
    if (persistAsked) return; persistAsked = true;
    try {
      var st = navigator.storage;
      if (!st || !st.persist || !st.persisted || /Firefox\/|FxiOS/.test(navigator.userAgent)) return;
      st.persisted().then(function (p) { return p ? true : st.persist(); }).then(function (ok) {
        var v = ok ? "1" : "0";
        if (lsGet(PERSIST) !== v) { lsSet(PERSIST, v); log("persist", { ok: !!ok, why: String(why || "") }); }
      }).catch(function () {});
    } catch (e) {}
  }

  /* ---------- wipe (start1; audit F7 / item 8): logout and account deletion ---------- */
  // Other people's data and data that is tied to the account leave the phone. Kept: the app code, bars, map tiles, device
  // settings (language, map style), the beta channel choice (olnu-pending ./__kanal) and the "app moved" mark (./__moved).
  //   localStorage  WIPE_LS below: the poll snapshot, the WARM cache (groups, friends, chats, inbox, avatars), both outboxes
  //                 and the small lists with friends' names or places
  //   Cache Storage olnu-pending: ./__face/* (friends' faces), ./__pnq + ./__pnlog_ntf (notification log), ./__badge,
  //                 ./__pending_open · olnu-bold (film background images): the whole cache
  //   IndexedDB     olnu-photos (chat photos), olnu-film-q (film pictures that wait for upload): every store emptied, then
  //                 the database deleted (a delete waits while another connection is open: the emptied stores do not)
  // "pn.wipe" (not an olnu.* key: account deletion removes those) marks an unfinished wipe: wipeBoot() finishes it on the next start.
  var WIPE_LS = [SNAP, LAST, KEY, "olnu.beerQueue", "olnu.otherQueue", "olnu.warm.d1", "olnu.warm.r1", "olnu.ffNames", "olnu.squadLast",
    "olnu.rallyHeads", "olnu.kingOf", "olnu.newsRanks", "olnu.gact", "olnu.pinFolj", "olnu.pinFolj.last", "olnu.walkMine", "olnu.walkBack",
    "olnu.homeSaid", "olnu.homeLate", "olnu.sosSeen", "olnu.sosOpen", "olnu.sosOff", "olnu.sosPick"];   // lane home: what I said tonight (it has my bar), and the alarms that I have seen
  var WIPE_PEND = /\/__(face\/.*|pnq|pnlog_ntf|badge|pending_open|sos)$/, WIPE_DB = ["olnu-photos", "olnu-film-q"], WIPE_MARK = "pn.wipe";
  function idbEmpty(name) {
    return new Promise(function (done) {
      var fin = function () { try { indexedDB.deleteDatabase(name); } catch (e) {} done(); };
      try {
        if (!window.indexedDB) { done(); return; }
        var known = indexedDB.databases ? indexedDB.databases().then(function (l) { return l.some(function (d) { return d.name === name; }); }, function () { return true; }) : Promise.resolve(true);
        known.then(function (yes) {
          if (!yes) { done(); return; }
          var rq = indexedDB.open(name);
          rq.onerror = rq.onblocked = fin;
          rq.onupgradeneeded = function () { try { rq.transaction.abort(); } catch (e) {} };   // it did not exist: do not create it
          rq.onsuccess = function () {
            var db = rq.result, names = [].slice.call(db.objectStoreNames);
            if (!names.length) { db.close(); fin(); return; }
            try {
              var tx = db.transaction(names, "readwrite");
              names.forEach(function (n) { tx.objectStore(n).clear(); });
              tx.oncomplete = tx.onerror = tx.onabort = function () { db.close(); fin(); };
            } catch (e) { db.close(); fin(); }
          };
        });
      } catch (e) { fin(); }
      setTimeout(done, 2500);
    });
  }
  WIPE_LS.push("olnu.outbox", "olnu.outbox.tap", "olnu.outbox.times", "olnu.later");   // lane offline: what waits on this phone (js/outbox.js, js/later.js)
  // lane fixdrinks (review fault 20): a drink on paper (it was sent on the NEXT account), my water and soda, what I drink, my big button, the names of the players
  WIPE_LS.push("olnu.otherHold", "olnu.beerHold", "olnu.holdTaken", "olnu.lateHold", "olnu.otherCd", "olnu.soft", "olnu.softq", "olnu.kinds", "olnu.mainkind", "olnu.mainkind.asked", "olnu.op");
  var wiping = null, wipedAt = 0;
  function wipe(why) {
    if (wiping) return wiping;
    if (now() - wipedAt < 10e3) return Promise.resolve(true);   // logout: SIGNED_OUT did it a moment ago
    try { localStorage.setItem(WIPE_MARK, String(now())); } catch (e) {}
    WIPE_LS.forEach(function (k) { lsSet(k, null); });
    lsSet("olnu.skalSeen", null); lsSet("olnu.skalPin", null); lsSet("olnu.evsDot", null);   // lane card: how many skål my pin had (./__quick below: the friend of the last push)
    mem = null; me = null; snapAt = 0; snapHide();
    try { if (window.WARM && window.WARM.clear) window.WARM.clear(); } catch (e) {}
    if (window.PN && window.PN.draft) window.PN.draft.wipe();   // lane messages: what I wrote in Kontakt and the other boxes (js/draft.js)
    try { window.DRINKS.forget(); } catch (e) {}   // a drink that still has "Ångra" (js/drinks.js)
    var jobs = WIPE_DB.map(idbEmpty);
    if (window.caches) {
      jobs.push(caches.delete("olnu-bold").catch(function () {}));
      jobs.push(caches.has("olnu-pending").then(function (has) {
        if (!has) return;
        return caches.open("olnu-pending").then(function (c) {
          return c.keys().then(function (ks) { return Promise.all(ks.filter(function (r) { var p = new URL(r.url).pathname; return WIPE_PEND.test(p) || /\/__quick$/.test(p); }).map(function (r) { return c.delete(r); })); });
        });
      }).catch(function () {}));
    }
    log("wipe", { why: String(why || "") });
    wiping = Promise.all(jobs).then(function () { try { localStorage.removeItem(WIPE_MARK); } catch (e) {} return true; }, function () { return false; })
      .then(function (ok) { wiping = null; if (ok) wipedAt = now(); return ok; });
    return wiping;
  }
  // a wipe that the reload after logout / deletion cut short: finish it before anything is drawn
  (function wipeBoot() { try { if (localStorage.getItem(WIPE_MARK)) wipe("boot"); } catch (e) {} })();

  // app.js: bind({ send: function (item) → Promise<{ kind: "ok"|"refused"|"cooldown"|"net"|"skip", wait }>, live: LIVE })
  function bind(o) {
    o = o || {};
    if (typeof o.send === "function") send = o.send;
    if (o.live != null) live = !!o.live;
    A = o.api || A;
    if (live && offNow()) setTimeout(show, 0);
    if (window.OUTBOX) window.OUTBOX.bind({ send: send, live: live, old: function () { var q = load(); save([]); return q; } });
  }

  window.X8 = {
    bind: bind, isNet: isNet, say: say, hhmm: hhmm, off: offNow, server: server, driving: driving, cap: cap, sick: sick, why: function () { return why; }, _line: line,
    signStart: signStart, signFail: signFail, signWait: signWait,
    // the names of the old queue (now js/outbox.js)
    add: function (s, ghost, at, sentAt, kind, oc) { s = s || {}; return window.OUTBOX.add({ kind: kind, lat: s.lat, lng: s.lng, precise: s.precise, home: s.home, ghost: ghost, at: at, sentAt: sentAt, oc: oc }); },
    list: function () { return window.OUTBOX.list(); }, count: function () { return window.OUTBOX.count(); }, flush: function (w) { return window.OUTBOX.flush(w); },
    asOf: function () { var at = snapOn ? snapTime : lastGood; return at && now() - at > 120e3 ? hhmm(at) : ""; },   // "21:40" when what stands on the screen is older than 2 minutes, else ""
    pollOk: pollOk, pollFail: pollFail, stale: function () { return staleOn; }, staleShow: show, delay: delay,
    netSeen: netSeen, busy: busyMode, hold: hold, busyLeft: function () { return busyN >= 2 ? Math.max(0, busyUntil - now()) : 0; },
    _busy: function (o) { if (o && o.min != null) { BUSY_MIN = +o.min; BUSY_JIT = +(o.jit || 0); } return { n: busyN, until: busyUntil, hits: busyHits, probeAt: probeAt }; },
    snapSave: snapSave, snapGet: snapGet, snapShow: snapShow, snapOn: function () { return snapOn; }, persist: persist, wipe: wipe,
    _s: function () { return { fails: fails, lastGood: lastGood, stale: staleOn, busy: busy, skew: skew, me: me, why: why, q: window.OUTBOX ? window.OUTBOX.list() : [], trail: trail.slice() }; }
  };
})();
