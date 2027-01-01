/* PintsNow — upd0: service worker registration + the update flow (lane start1, 14 Nov 2026; owner I-107: "it took like
   5 seconds, and then it opened the app again"). The first app script in index.html (right after config.js). window.UPD0.

   polish2, 2 Jan 2027, owner I-195: "On my computer it says that I have the beta on, but I don't see the 3D button. Let's refresh. Okay, now it works."
   Why he saw the old version until he pressed refresh:
     1 a start shows the version in the phone's memory (fast, works offline). A newer one came in behind it and then WAITED for the next start;
     2 a tab that stays open (a computer) found the new version after 10 min and kept it waiting: only a return after 30 min in the
       background let it in, and only when it was ready before that return. A window that is always in sight never got it;
     3 the beta inside the normal app (js/kanal.js): the worker is the one of the normal app, so nobody ever looked for a newer beta.
   Now the newest version comes by itself, at the first moment when nobody has a hand on the app:
     a) START. The page asks the server at once, under the splash. Newer = the splash stays ("Hämtar nya versionen …") while the new files come and are
        checked (sw.js), then ONE reload under the same splash: for the eye the app opens once. HOLD_MS at most, no wait on a slow line,
        a tap gives the app at once. Only a plain start (no link in the address: a push about a friend in trouble never waits).
     b) OPEN TAB. The new version waits until nothing is in progress (calm) and no hand has been there for a while: QUIET_MS after the last touch,
        UNTOUCHED_MS when nobody has touched the app since it came on the screen. The splash, one reload, the same place on the map.
     c) HIDDEN TAB. UNSEEN_MS after it went out of sight: the reload happens where nobody sees it.
     d) BACK from the background after HIDE_MS with a version that is ready: at once, under the splash.
     e) "Uppdatera nu" in Inställningar (app-settings.js forceUpdate / pnds.js hardUpdate reload to ?v=<time>): that page is already the new version
        from the network, so the waiting worker takes over at once with NO second reload.
   Never: under a typing hand, with a sheet, a bar card, a game, the camera, "Ångra", a ride or "Följ mig hem" on the screen (calm).
   The browser lets the new worker in only when the old one has no request in flight. If that takes longer than BACK_MS, or the user has
   touched the app meanwhile: no reload now ("mixed" below: the next quiet moment). swfix: kick() makes the browser ask again.
   Loop guard: at most ONE automatic reload per 10 min per tab (sessionStorage "pn.upd.at"); no sessionStorage = no reload.
   "mixed": the worker changed under this page and the page did not ask (another tab, an emergency release with TAKE_OVER_NOW).
   Telemetry (PNLOG): upd.ready (a version waits) · upd.take {why} · upd.done {why, ms} on the page after the reload.
   Public: UPD0.state() → { had, ready, waiting, mixed, asked, manual, hold, newer } · UPD0.holding() = the splash must stay (js/pnds.js ds37) · UPD0.again =
   this page came from an automatic reload: keep the map where it was (js/app-map.js) · UPD0.apply() = take a waiting version now (one
   reload; for a settings button) · UPD0._back(ms) (tests: "the app was hidden for ms"). Test: tests/unit/upd0.test.mjs, tests/e2e/start1-pw.js. */
(function () {
  "use strict";
  var W = window, D = document, SW = navigator.serviceWorker;
  var KEY = "pn.upd.at", WHY = "pn.upd.why", GAP = 10 * 60e3, BOOT_MS = 1500, CHECK_MS = 10 * 60e3, T0 = Date.now();
  var ASK_MS = 1500, HOLD_MS = 6000, HIDE_MS = 2 * 60e3, UNTOUCHED_MS = 8000, QUIET_MS = 45e3, LONG_MS = 30 * 60e3, UNSEEN_MS = 20e3, BACK_MS = 3000, KICK_MS = 900, KICKS = 3;
  var st = { had: !!(SW && SW.controller), ready: false, asked: "", mixed: false, reloading: false, hiddenAt: D.hidden ? T0 : 0, hold: false, newer: "",
    manual: /[?&]v=\d{12,}(&|$)/.test(location.search), plain: !location.search && location.hash.length < 2 };
  var reg = null, coverEl = null, coverT = 0, askedAt = 0, touched = false, handAt = 0, seenAt = T0, asking = false, holdT = 0, tickT = 0, checkAt = 0;
  // a hand on the app: a tap, a key, the wheel; a mouse that moves counts for "quiet" only
  ["pointerdown", "keydown", "wheel"].forEach(function (ev) { D.addEventListener(ev, function () { touched = true; handAt = Date.now(); if (st.hold || asking) release(); }, { capture: true, passive: true }); });
  D.addEventListener("pointermove", function () { handAt = Date.now(); }, { capture: true, passive: true });
  function log(ev, o) { try { if (W.PNLOG && W.PNLOG.event) W.PNLOG.event(ev, o || {}); } catch (e) {} }
  function ssGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); return sessionStorage.getItem(k) === v || v == null; } catch (e) { return false; } }
  // may this tab reload by itself now? (peek: no mark yet)
  function guardOk() { return ssSet("pn.upd.t", "1") && !(Date.now() - (+ssGet(KEY) || 0) < GAP); }
  function splashEl() { return D.getElementById("pn-splash"); }
  function splashUp() { var s = splashEl(); return !!s && !/\bpn-splash-out\b/.test(s.className); }
  function inBoot() { return splashUp() || performance.now() < BOOT_MS; }
  // I-25: nothing under the user's hands. Calm = no typing, nothing busy, no sheet / bar card / intro / takeover / undo button, no live
  // ride and no live Följ mig hem. long = nobody has been here for half an hour: an open page or card with no written words in it does not count
  function calm(long) {
    try {
      var PN = W.PN, a = D.activeElement, live = false;
      if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.isContentEditable) && !(long && !a.value)) return false;
      try { live = !!((W.RIDE && W.RIDE.live && W.RIDE.live()) || (W.HEMFOLJ && W.HEMFOLJ._mine && (W.HEMFOLJ._mine() || {}).live)); } catch (e) {}
      var sheet = D.getElementById("sheet"), intro = D.getElementById("intro");
      if (live || (PN && PN.s && (PN.s.busy || PN.s.undoEl)) || (intro && !intro.hidden) || D.querySelector(".takeover")) return false;
      return long ? !words(sheet) : !((sheet && !sheet.hidden) || D.querySelector(".leaflet-popup"));
    } catch (e) { return false; }
  }
  function words(sheet) { return !!sheet && !sheet.hidden && [].some.call(sheet.querySelectorAll("input,textarea"), function (f) { return !/^(checkbox|radio|range|button|hidden)$/.test(f.type || "") && !!f.value; }); }
  // The start splash again (same element id = the inline style in index.html), so the reload looks like one normal start.
  function cover() {
    if (coverEl || splashEl()) return;
    var d = D.createElement("div"), i = D.createElement("img"), b = D.createElement("b");
    d.id = "pn-splash"; d.setAttribute("aria-hidden", "true"); d.setAttribute("data-upd", "1");
    i.src = "./icons/icon-192.png"; i.alt = ""; i.width = 96; i.height = 96; b.textContent = "PintsNow";
    d.appendChild(i); d.appendChild(b); D.body.appendChild(d);
    coverEl = d;
    clearTimeout(coverT); coverT = setTimeout(uncover, 1500);   // the worker did not take over at once: give the app back
  }
  function uncover() {
    clearTimeout(coverT);
    if (coverEl && coverEl.parentNode && !st.reloading) coverEl.parentNode.removeChild(coverEl);
    coverEl = null;
  }
  function reload(why) {
    if (st.reloading) return true;
    if (!guardOk() || !ssSet(KEY, String(Date.now()))) return false;
    st.reloading = true;
    ssSet(WHY, why + "|" + Date.now());
    log("upd.take", { why: why });
    location.reload();
    return true;
  }
  // Tell the waiting worker to take over. "controllerchange" does the rest.
  function take(why) {
    var w = reg && reg.waiting;
    if (!w || st.asked) return false;
    st.asked = why; askedAt = Date.now(); touched = false;
    try { w.postMessage({ type: "pn-skip" }); } catch (e) { st.asked = ""; return false; }
    return true;
  }
  // swfix (A4b part 2): after pn-skip Chromium lets the waiting worker in only when the old worker is idle, and it cuts the old
  // worker's idle wait to 0 only if the old worker runs at the moment of the ask. When the old worker is stopped and started
  // again by this page's requests (resume burst, polls), that short wait is lost: 30 s of full quiet or never (lane swfix
  // measured "back" with no DevTools: no switch in 45 s). A navigation makes the browser ask again
  // (service_worker_controllee_request_handler.cc: ActivateWaitingVersionWhenReady). So: a hidden frame loads a small
  // precached file, up to 3 times, until the new worker is in. No reload, nothing on the screen; the normal
  // "controllerchange" path above does the rest.
  function kick(why, n) {
    n = n || 0;
    setTimeout(function () {
      if (st.asked !== why || st.reloading || n >= KICKS || !(reg && reg.waiting)) return;
      try {
        var f = D.createElement("iframe"), gone = function () { if (f.parentNode) f.parentNode.removeChild(f); };
        f.hidden = true; f.tabIndex = -1; f.setAttribute("aria-hidden", "true"); f.title = "";
        f.onload = gone; setTimeout(gone, 3000);
        f.src = "./icons/badge-96.png?swkick=" + n;
        D.body.appendChild(f);
      } catch (e) {}
      kick(why, n + 1);
    }, n ? KICK_MS : 400);
  }
  function manualNow() { return st.manual && Date.now() - T0 < 120e3; }

  /* ---------- a) the start: the splash stays while the new version comes ---------- */
  function slowLine() { var c = navigator.connection; return !!(c && (c.saveData || /(^|-)[23]g$/.test(c.effectiveType || ""))); }
  function mayHold() { return st.had && st.plain && !st.manual && !touched && !D.hidden && !slowLine() && splashUp() && guardOk(); }
  function small(t) { var s = splashEl(), x = s && s.querySelector("small"); if (x) { if (x._t == null) x._t = x.textContent; x.textContent = t == null ? x._t : t; } }
  function hold() {
    if (st.hold || !mayHold()) return;
    var left = HOLD_MS - performance.now(); if (left < 500) return;
    st.hold = true; asking = false; splashEl().style.animation = "none";   // the safety fade of index.html (4 s) waits too
    var en = false; try { en = localStorage.getItem("olnu.lang") === "en"; } catch (e) {}
    small(en ? "Getting the new version…" : "Hämtar nya versionen…");
    clearTimeout(holdT); holdT = setTimeout(release, left);
  }
  function release() {
    asking = false; if (!st.hold) return;
    st.hold = false; clearTimeout(holdT); small(null);
    var s = splashEl(); if (s) s.style.animation = "";
  }

  /* ---------- a newer version is there ---------- */
  function watch(r) {
    if (!r || r.__upd0) return;
    r.__upd0 = 1;
    var seen = function (w) {
      if (!w) return;
      if (r.active && SW.controller) hold();   // the first install has nothing to wait for
      w.addEventListener("statechange", function () {
        if (w.state === "redundant") release();   // the new files were not complete (a deploy that is half way): the old version runs
        if (w.state !== "installed" || !r.waiting || !SW.controller) return;   // first install: no controller, nothing waits
        st.ready = true; log("upd.ready", {});
        if (manualNow()) { take("manual"); return; }
        if (st.hold && take("boot")) { kick("boot"); return; }
        ticks();
      });
    };
    seen(r.installing);
    r.addEventListener("updatefound", function () { seen(r.installing); });
  }
  function there() { return !!(st.mixed || st.newer || (reg && reg.waiting)); }
  // b) c): may it come in now, with nobody's hand on the app?
  function due(now) {
    if (!there() || st.reloading || st.asked || st.hold) return "";
    if (D.hidden) return now - st.hiddenAt >= UNSEEN_MS && calm(now - st.hiddenAt >= LONG_MS) ? "hidden" : "";
    var q = now - Math.max(handAt, seenAt); return q >= (handAt > seenAt ? QUIET_MS : UNTOUCHED_MS) && calm(q >= LONG_MS) ? "quiet" : "";
  }
  function come(why) {
    if (!guardOk()) return false;
    if (!D.hidden) cover();
    if (st.newer || st.mixed) { if (reload(st.mixed && !st.newer ? "mixed" : why)) return true; uncover(); return false; }
    if (!take(why)) { uncover(); return false; }
    kick(why); return true;
  }
  function ticks() {   // looks every 2 s, only while a version waits
    if (tickT) return;
    tickT = setInterval(function () { if (!there()) { clearInterval(tickT); tickT = 0; return; } var w = due(Date.now()); if (w) come(w); }, 2000);
  }
  // d) Back from the background. away = ms hidden.
  function back(away) {
    if (st.reloading || st.asked || !st.had) return;
    if (!there() || !(st.mixed || away >= HIDE_MS)) return;
    if (!calm(away >= LONG_MS)) return;
    come("back");
  }
  /* The beta inside the normal app: the page comes from the beta's own address, the worker from the normal app. So this page compares its own
     version sign ("BETA 1a2b3c4") with the one on the server. Another one = a reload brings it (sw.js kanalPage: the network first) */
  function sign(t) { var m = /\b[0-9a-f]{7,40}\b/i.exec(String(t || "")); return m ? m[0].toLowerCase() : ""; }
  function askBeta() {
    var K = W.KANAL, mine = D.getElementById("olnu-beta"), own = mine && sign(mine.textContent); if (!K || !K.running || !K.running() || !K.base || !own || st.newer) return;
    fetch(K.base() + "index.html", { mode: "cors", credentials: "omit", cache: "no-cache" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      var m = /id="olnu-beta"[^>]*>([^<]*)</.exec(t), s = m && sign(m[1]);
      if (!s || s === own || ssGet("pn.upd.beta") === s) return;   // one try for each version: never a loop
      ssSet("pn.upd.beta", s); st.newer = s; st.ready = true; log("upd.ready", { beta: 1 }); ticks();
    }).catch(function () {});
  }
  function check() { checkAt = Date.now(); if (reg && reg.update) reg.update().catch(function () {}); askBeta(); }

  W.UPD0 = {
    again: "",
    state: function () { return { had: st.had, ready: st.ready, waiting: !!(reg && reg.waiting), mixed: st.mixed, asked: st.asked, manual: st.manual, hold: st.hold, newer: st.newer }; },
    holding: function () { return st.hold || (asking && performance.now() < ASK_MS); },
    // a settings button: the waiting version now (the user asked: no calm check). false = nothing waits.
    apply: function () { if (!(reg && reg.waiting)) { try { if (reg) reg.update().catch(function () {}); } catch (e) {} return false; } if (st.asked) st.asked = ""; cover(); if (take("now")) { kick("now"); return true; } uncover(); return false; },
    _back: back
  };
  (function () { var w = (ssGet(WHY) || "").split("|")[0]; if (w && w !== "boot") W.UPD0.again = w; })();
  if (!SW) return;

  SW.addEventListener("controllerchange", function () {
    if (!st.had) { st.had = true; return; }   // first install (clients.claim): this page is already that version
    var why = st.asked, fast = Date.now() - askedAt < BACK_MS;
    st.asked = ""; st.ready = false;
    if (why === "manual" || manualNow()) return;   // e) this page came from the network after "Uppdatera nu": already new
    // swfix: the browser let the new worker in during this start without an ask (the start's own navigation asked): same as
    // a): still under the splash, a plain start → the one reload now (was: "mixed", the old page ran on until the next return)
    if ((why === "boot" || (!why && st.plain)) && inBoot() && reload("boot")) return;
    if (/^(back|quiet)$/.test(why) && !touched && fast && calm() && (cover(), reload(why))) return;
    if (why === "hidden" && D.hidden && reload(why)) return;
    if (why === "now" && reload("now")) return;
    release(); uncover();
    st.mixed = true; ticks();   // not asked for, too late for the splash, or the loop guard said no: the next quiet moment
  });

  // a) this page started on the old worker. A version that waits already: now. Else ask the server at once (before: after the page had loaded, for the next start)
  if (st.had && SW.getRegistration) {
    asking = mayHold();
    SW.getRegistration().then(function (r) {
      if (!r) { asking = false; return; }
      reg = reg || r; watch(r);
      if (r.waiting) {
        asking = false; st.ready = true;
        if (st.manual) { take("manual"); return; }
        if (st.plain && inBoot() && guardOk() && take("boot")) kick("boot"); else ticks();
        return;
      }
      if (!asking || !r.update) { asking = false; return; }
      checkAt = Date.now();
      var done = function () { asking = false; };
      r.update().then(done, done);
    }, function () { asking = false; });
  }

  D.addEventListener("visibilitychange", function () {
    if (D.hidden) { st.hiddenAt = Date.now(); release(); if (there()) ticks(); return; }
    var away = st.hiddenAt ? Date.now() - st.hiddenAt : 0;
    st.hiddenAt = 0; seenAt = Date.now();
    back(away);
    if (Date.now() - checkAt > 5 * 60e3) setTimeout(check, 2000);   // ⚡ SPEED: not in the resume burst
  });

  W.addEventListener("load", function () {
    var w = ssGet(WHY);
    if (w) { ssSet(WHY, null); var p = w.split("|"); setTimeout(function () { log("upd.done", { why: p[0], ms: Math.max(0, T0 - (+p[1] || T0)) }); }, 3000); }
    // Always check for a new sw.js (updateViaCache none: GitHub Pages sends max-age=600).
    SW.register("./sw.js", { scope: "./", updateViaCache: "none" }).then(function (r) {
      reg = r; watch(r);
      setInterval(check, CHECK_MS);
      setTimeout(askBeta, 10e3);   // the start took the beta from the phone's memory because the line was slow (sw.js: 4 s)
    }).catch(function () {});
  });
})();
