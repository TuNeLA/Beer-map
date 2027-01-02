/* PintsNow — PN.popq ("POPQ"): ONE manager for every pop-up that nobody tapped for (review 13 Dec, T-13 / DR-05 / UX-02, lane sweepB).
   Spec: pintsnow-ops/POPUP-RULES.md rules 1–6. Owner 13 Dec: "a lot of pop-ups you just don't want".
   PN.popq (no window global: quality rule). A module that wants to show something by itself calls PN.popq.offer({ key, prio, show, wait, ms, what }) and does NOT show it.
   POPQ shows it when the rules allow it, or drops it when it waited too long:
   1. One transient item on screen at a time (a toast, a caption card, a tip banner, a takeover).
   2. Priority: safety (3) > mine (2: the late result of my own act) = live (2: a game invite of the gang, a join request for
      the host; lane a2deliv T15-01) > social (1: friends, check-in questions, medal news) > tip (0: install hint, town facts,
      fun captions). Same priority = first come first served.
      live (owner exception I-161 "immediate", POPUP-RULES 3): no idle wait, not in the not-requested budget, shows over any
      screen (sheet, game room), and it is not dropped after 60 s: it waits until opts.wait (default LIVE_WAIT_MS, 30 min; the
      caller passes the invite's own end time). Still one at a time and not in the first 10 s.
   3. The first QUIET_MS (10 s) after the app starts: safety only.
   4. social + tip need an idle map: no sheet, no beer-type strip, no intro, no input focused, no popup card, no tap in IDLE_MS.
      They also share the not-requested budget: max 1 per GAP_MS (2 min), max 3 per 10 min (rule 3). opts.cap = false skips it
      (calm info lines, not fun).
   5. Max TIP_MAX (1) tip per session (sessionStorage: a new app start = a new session). A tip over the budget is dropped.
   6. Safety never waits (POPUP-RULES 7: errors and safety are not budgeted).
   A newer offer with the same key replaces the waiting one. show() returns the element it put on screen (POPQ counts it as
   "on screen" while it is connected and visible, at most opts.ms, default 8 s) or nothing (then opts.ms, default 4 s).
   PN.popq.take({ key, prio, what, ms, idle, cap }) = the same rules, synchronous: true = show it now (the slot is taken), false = not now.
   Toasts: app-ui.js toast() (sweepB2, step 8): a plain rank-0 line nobody tapped for (no tap / key in 8 s) = social: take() or offer().
   An answer to the user's own tap (rank 1), errors, buttons and alarms never wait for POPQ.
   Debug: PN.popq._state(), PN.popq._log (what showed when, ms after start), PN.popq._reset(). */
(function () {
  "use strict";
  var QUIET_MS = 10000, IDLE_MS = 4000, GAP_MS = 120000, WIN_MS = 600000, WIN_MAX = 3, TIP_MAX = 1, PUMP_MS = 500, LIVE_WAIT_MS = 1800000;
  var PRIO = { tip: 0, social: 1, mine: 2, live: 2, safety: 3 }, TIP_KEY = "olnu.popq.tips";
  var t0 = Date.now() - ((window.performance && performance.now) ? performance.now() : 0);   // the page start, not this file
  var lastUser = 0, lastAct = 0, q = [], cur = null, autoAt = [], pumpIv = null, log = [];
  var SAFE_ID = /\b(med|hf|gw|ride|rd|sos|pick)\b|^(hf|gw|ride|rd|sos|pk|ah|home)-/;   // ids and classes of the safety modules

  function now() { return Date.now(); }
  ["pointerdown", "keydown", "touchstart", "wheel"].forEach(function (ev) {
    document.addEventListener(ev, function (e) { if (!e || e.isTrusted !== false) lastUser = now(); }, { capture: true, passive: true });
  });
  // any click or key (a script click too): a toast within ACT_MS after it is a (late) answer to that act, not a pop-up by itself
  ["click", "keydown", "pointerup", "wheel"].forEach(function (ev) { document.addEventListener(ev, function () { lastAct = now(); }, { capture: true, passive: true }); });   // pointerup / wheel: a pan of the map
  var ACT_MS = 8000;
  function $(id) { return document.getElementById(id); }
  function shown(e) {
    if (!e || !e.isConnected || e.hidden) return false;
    try { var s = getComputedStyle(e); if (s.display === "none" || s.visibility === "hidden" || +s.opacity < 0.05) return false; } catch (x) {}
    return true;
  }
  function tipsUsed() { try { return +sessionStorage.getItem(TIP_KEY) || 0; } catch (e) { return 0; } }
  function tipSpend() { try { sessionStorage.setItem(TIP_KEY, String(tipsUsed() + 1)); } catch (e) {} }
  // Is a transient pop-up on screen now (ours or one shown outside POPQ)? Kept items (data-keep: alarms that stay) do not count.
  function busy(noToasts) {
    if (cur) {
      var vis = !cur.el || shown(cur.el); if (vis) cur.seen = true;
      // not drawn yet: it fades in, and a slow phone needs more than a second for the first picture. It is still coming, so it holds the slot
      // (before 1 Jan 2027: 1 s. Then the next pop-up came over it)
      var live = vis || (!cur.seen && now() - cur.at < 4000 && cur.el.isConnected && !cur.el.hidden);
      if (live && now() - cur.at < cur.ms) return true;
      cur = null;
    }
    var tb = $("toasts");
    if (!noToasts && tb && Array.prototype.some.call(tb.children, function (x) { return !x.hasAttribute("data-keep") && shown(x); })) return true;
    // #pnlog-note (the beta log note, T-05) stays until answered, so it is a kept item (rule 7): it holds the slot for its first 15 s
    // only (offer ms), then other pop-ups may show beside it
    // a care call-out (af-med-cap: "Oskar ä på 10. Nån som kollar läget?") is safety: it stays until handled and holds nothing (rule 7)
    var sel = "#dl-cap.dl-in:not(.af-med-cap), .dl-empty.dl-in, .takeover, .mx-pop";   // i18n: keys
    return Array.prototype.some.call(document.querySelectorAll(sel), shown);
  }
  // Typing = a text field that is on screen has the focus. iPhone (WebKit) leaves the focus on a tick box that was tapped, also after
  // its card is closed: "typing" was then true for the rest of the visit and no calm pop-up ever showed.
  function typing() {
    var a = document.activeElement; if (!a || a === document.body) return false;
    if (!(/^(TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable || (a.tagName === "INPUT" && !/^(checkbox|radio|button|submit|range|file)$/.test(a.type)))) return false;
    return !a.getClientRects || a.getClientRects().length > 0;
  }
  function sheetUp() { var s = $("sheet"); return !!(s && !s.hidden); }
  function stripUp() { try { return !!(window.OLNU_STRIP && window.OLNU_STRIP.up()); } catch (e) { return false; } }
  function introUp() { var i = $("intro"); return !!(i && !i.hidden); }
  function cardUp() { return Array.prototype.some.call(document.querySelectorAll(".leaflet-popup, .mapboxgl-popup, [role=dialog]:not(#sheet), [role=alertdialog]"), shown); }
  // The map is idle: nothing open, nothing typed, no tap in the last IDLE_MS.
  function idle() {
    return !document.hidden && !sheetUp() && !stripUp() && !introUp() && !typing() && !cardUp() && !/\b(sk-on|chief-on)\b/.test(document.body.className) && now() - lastUser >= IDLE_MS;   // sk-on, chief-on: a friend asks for something
  }
  function capOk() {
    var t = now(); autoAt = autoAt.filter(function (x) { return t - x < WIN_MS; });
    return autoAt.length < WIN_MAX && !(autoAt.length && t - autoAt[autoAt.length - 1] < GAP_MS);
  }
  function norm(o) {
    var p = typeof o.prio === "number" ? o.prio : PRIO[o.prio] == null ? PRIO.social : PRIO[o.prio], live = o.prio === "live";
    return { key: String(o.key || o.what || "item"), p: p, show: o.show, at: now(), until: now() + (o.wait == null ? (live ? LIVE_WAIT_MS : 60000) : o.wait), live: live,
      ms: o.ms || 0, what: String(o.what || o.key || "").slice(0, 60), toasts: o.toasts !== false,
      idle: live ? false : o.idle == null ? p <= PRIO.social : !!o.idle, cap: live ? false : o.cap == null ? p <= PRIO.social : !!o.cap };
  }
  // I walk home and friends follow me (js/hemfolj.js): only safety and what is for me (a message, the result of my own act). The rest waits or is dropped.
  function walkHome() { try { var m = window.HEMFOLJ && window.HEMFOLJ._mine(); return !!(m && m.live); } catch (e) { return false; } }
  // May item x show now? (does not take the slot)
  function allowed(x) {
    if (x.p >= PRIO.safety) return true;
    if (walkHome() && (x.p <= PRIO.social || x.live)) return false;   // lane messages (T3 rule 5): like a cockpit at take-off
    if (now() - t0 < QUIET_MS) return false;                // rule 5: nothing in the first 10 s but safety
    if (busy(!x.toasts)) return false;                      // rule 1: one at a time (toasts: false = app-ui.js orders toast vs toast)
    if (x.p === PRIO.tip && tipsUsed() >= TIP_MAX) return false;
    if (x.idle && !idle()) return false;                    // rule 3: only when idle on the map
    if (x.cap && !capOk()) return false;
    return true;
  }
  function spend(x, el) {
    var t = now();
    if (x.cap) autoAt.push(t);
    if (x.p === PRIO.tip) tipSpend();
    var e = el && el.nodeType === 1 ? el : null;
    if (x.p < PRIO.safety) cur = { key: x.key, at: t, el: e, ms: x.ms || (e ? 8000 : 4000) };   // safety stays until handled and holds nothing (rule 7)
    log.push({ t: t - t0, key: x.key, prio: x.live ? "live" : x.p, what: x.what });
    if (log.length > 80) log.shift();
  }
  function run(x) {
    var el = null;
    try { el = x.show ? x.show() : null; } catch (e) { try { console.warn("olnu popq", x.key, e); } catch (y) {} }
    if (el === false) return;   // the caller changed its mind (the state is gone): no slot used
    spend(x, el);
  }
  function pump() {
    if (document.hidden) { clearInterval(pumpIv); pumpIv = null; return; }   // sleeps while hidden (visibilitychange wakes it)
    var t = now();
    q = q.filter(function (x) { if (x.until > t) return true; log.push({ t: t - t0, key: x.key, prio: x.p, what: "dropped (waited too long)" }); return false; });
    q = q.filter(function (x) { if (!(x.p === PRIO.tip && tipsUsed() >= TIP_MAX)) return true; log.push({ t: t - t0, key: x.key, prio: x.p, what: "dropped (1 tip per session)" }); return false; });
    if (!q.length) { clearInterval(pumpIv); pumpIv = null; return; }
    q.sort(function (a, b) { return b.p - a.p || a.at - b.at; });
    var x = q[0];
    if (!allowed(x)) return;   // the highest waits first: a lower item never jumps in front of it
    q.shift(); run(x);
  }
  function wake() { if (!pumpIv && !document.hidden) pumpIv = setInterval(pump, PUMP_MS); }
  document.addEventListener("visibilitychange", function () { if (!document.hidden && q.length) wake(); });

  function offer(o) {
    if (!o) return false;
    var x = norm(o);
    if (x.p >= PRIO.safety) { run(x); return true; }
    if (x.p === PRIO.tip && tipsUsed() >= TIP_MAX) { log.push({ t: now() - t0, key: x.key, prio: x.p, what: "dropped (1 tip per session)" }); return false; }
    q = q.filter(function (y) { return y.key !== x.key; });
    // free slot and nothing higher waiting: show it now (no 0–500 ms wait for the pump)
    if (!q.some(function (y) { return y.p >= x.p; }) && allowed(x)) { run(x); return true; }
    q.push(x);
    if (q.length > 12) { q.sort(function (a, b) { return b.p - a.p || a.at - b.at; }); q.length = 12; }
    wake();
    return true;
  }
  // Synchronous: may this show NOW? true = yes, and the slot is taken (the caller shows it at once).
  function take(o) {
    var x = norm(o || {});
    var higher = q.some(function (y) { return y.p > x.p; });
    if (x.p < PRIO.safety && (higher || !allowed(x))) return false;
    spend(x, null);
    return true;
  }
  // lane home (T3, 1 Jan 2027): safety = a FLAG in the call, never a word in the text. kind: "safety", or the id / class of a safety module.
  function flagged(o) { return !!o && (o.kind === "safety" || SAFE_ID.test((o.id || "") + " " + (o.cls || ""))); }
  function safe(msg, o) { o = o || {}; return !!(o.err || o.urgent || flagged(o)); }

  var PN = window.PN = window.PN || {};
  PN.popq = {
    offer: offer, take: take, busy: busy, idle: idle, safe: safe, PRIO: PRIO, QUIET_MS: QUIET_MS,
    inCtx: function () { return sheetUp() || stripUp() || introUp() || typing() || cardUp(); },   // the user is inside a sheet / card / game room: a toast there is in context, not a pop-up by itself
    acted: function (ms) { return now() - lastAct < (ms || ACT_MS); },
    allowed: function (o) { return allowed(norm(typeof o === "string" ? { prio: o } : o || {})); },
    drop: function (key) { q = q.filter(function (x) { return x.key !== key; }); },
    flagged: flagged, waiting: function (key) { return q.some(function (x) { return x.key === key; }); },
    _log: log,
    _state: function () { return { t: now() - t0, q: q.map(function (x) { return x.key + ":" + x.p; }), cur: cur && cur.key, tips: tipsUsed(), auto: autoAt.length, idle: idle(), busy: busy() }; },
    // tests: forget the start (t0 far back), the budget and the queue
    _reset: function (o) { o = o || {}; t0 = now() - (o.t == null ? QUIET_MS + 1000 : o.t); q = []; cur = null; autoAt = []; log.length = 0; try { sessionStorage.removeItem(TIP_KEY); } catch (e) {} },
    _idle: function (ms) { lastUser = now() - ms; }
  };
})();
