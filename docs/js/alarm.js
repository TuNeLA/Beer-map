/* PintsNow — PN.alarm (lane home, 1 January 2027; research T3 chapter 12). The ONE box for "a person can get hurt":
   "Är du hemma?" to me (hemma.js), my own SOS and a friend's SOS (sos.js), "Oskar har inte svarat" (sos.js).
   Rules:
   1. It lies over everything. It uses the browser's top layer (popover="manual"), so no z-index of ours can cover it: not the
      Hem screen, the film camera, a photo, a story, a game or a sheet. An old phone without popovers gets the highest z-index.
   2. Only its own buttons close it. Not a tap beside it, not Escape, not the camera (filmcam.js takes toasts away, this is no toast).
   3. One at a time. The order: my SOS (sos) > the question to me (ask) > a friend's SOS (help) > a friend who did not answer (quiet).
      The others wait under it and a line says how many.
   4. "Seen" (o.seen) is called only when the card was really in sight: the app is in front, the card is the top one, nothing lies
      over it, and it stayed so for SEEN_MS. A phone in a pocket has not seen anything.
   5. Sound and buzz as far as the phone allows (o.tones): 3 rising tones + a buzz, again every 10 s, at most 3 times, until
      somebody touches the card. iPhone: no buzz in a web app; the tones need one tap in the app before (the browser's rule).
   6. No tap counts in the first FRESH_MS: a box that comes under a moving thumb must not get an answer by mistake.
   Safety texts are plain: no joke, no dialect, no emoji. Reduced motion: no slide.
   PN.alarm(card, { key, kind, seen, tones, again }) → off(). The same key = the same alarm drawn again: it keeps its place and its sound
   (again: true = a new alarm in that card, it sounds from the start). PN.alarm.card({ kind, icon, title, sub, body, btns }) → the element.
   PN.alarm.ask({ title, text, yes, no, icon }) → Promise(true | false). PN.alarm.arm() = call it inside a tap, so that the
   tones may sound later. Styles: alarm.css (prefix al-). */
(function () {
  "use strict";
  var W = window, D = document, PN = W.PN = W.PN || {};
  var RANK = { sos: 4, ask: 3, help: 2, quiet: 1 };
  var FRESH_MS = 450, SEEN_MS = 900, GAP_MS = 10000, BEATS = 3;
  var host = null, more = null, items = [], beatT = null, lookT = null, own = null, n = 0, seq = 0, back = null;

  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function ic(x) { try { return W.PNI ? W.PNI.svg(x, "") : ""; } catch (e) { return ""; } }
  function el(tag, cls, text) { var e = D.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function log(name, p) { try { if (W.PNLOG && W.PNLOG.event) W.PNLOG.event("alarm." + name, p || {}); } catch (e) {} }

  /* ---------- the host in the top layer ---------- */
  function open() {
    if (!host) {
      host = el("div", "al-host"); host.id = "pn-alarm";
      more = el("p", "al-more"); more.setAttribute("aria-live", "polite"); host.appendChild(more);
      host.addEventListener("pointerdown", calm, true);
      host.addEventListener("keydown", keys);
      if (host.showPopover) host.popover = "manual";
      D.body.appendChild(host);
    }
    if (host.parentNode !== D.body || (!host.showPopover && D.body.lastElementChild !== host)) D.body.appendChild(host);
    if (host.showPopover && !shown()) { try { host.showPopover(); } catch (e) {} }
    D.documentElement.classList.add("pn-alarm-on");
  }
  function shown() { try { return host.matches(":popover-open"); } catch (e) { return false; } }
  // Something else came into the top layer after us (another popover, a full screen video): lie on top of it again.
  function raise(e) {
    if (!items.length || !host || !host.showPopover || (e && e.target === host) || (e && e.type === "toggle" && e.newState !== "open")) return;
    try { if (shown()) host.hidePopover(); host.showPopover(); } catch (x) {}
  }
  D.addEventListener("toggle", raise, true); D.addEventListener("fullscreenchange", raise); D.addEventListener("webkitfullscreenchange", raise);
  function shut() {
    if (!host) return;
    try { if (shown()) host.hidePopover(); } catch (e) {}
    D.documentElement.classList.remove("pn-alarm-on");
    if (!host.showPopover) host.remove();   // an old phone: nothing of ours may stay over the app (open() puts it back)
    clearTimeout(litT); try { if (PN.wakelock) PN.wakelock.off("alarm"); } catch (e) {}
    var b = back; back = null;
    try { if (b && b.isConnected && b !== D.body) b.focus({ preventScroll: true }); } catch (e) {}
  }
  // Tab stays inside the box; Escape does nothing (only the buttons answer).
  function keys(e) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return; }
    if (e.key !== "Tab" || !items[0]) return;
    var f = [].filter.call(items[0].el.querySelectorAll("button, a[href], input"), function (x) { return !x.disabled && x.getClientRects().length; });
    if (!f.length) return;
    var i = f.indexOf(D.activeElement), to = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i === f.length - 1 ? 0 : i + 1);
    e.preventDefault(); f[to].focus();
  }

  function paint() {
    var t = items[0];
    if (!t) { clearInterval(beatT); beatT = null; clearInterval(lookT); lookT = null; shut(); return; }
    if (!host || !items.some(function (x) { return x.up; })) { var a = D.activeElement; if (a && a !== D.body && !(host && host.contains(a))) back = a; }
    open();
    items.forEach(function (x, i) { x.el.hidden = i > 0; if (x.el.parentNode !== host) host.appendChild(x.el); });
    more.hidden = items.length < 2;
    more.textContent = items.length < 2 ? "" : items.length === 2 ? L("1 larm till väntar", "1 more alarm waits") : (items.length - 1) + L(" larm till väntar", " more alarms wait");
    if (!t.up) {   // it is the top card for the first time
      t.up = Date.now(); t.el.classList.add("al-fresh");
      setTimeout(function () { t.el.classList.remove("al-fresh"); }, FRESH_MS);
      try { t.el.focus({ preventScroll: true }); } catch (e) {}   // the card, never a button: a key pressed in a chat must not answer
      if (t.tones && !t.beats) beat();   // a redrawn card goes on with the sound of the old one
      awake();
    }
    if (!lookT) lookT = setInterval(look, 300);
  }

  // The screen stays on while somebody can be looking: 5 minutes after the card came up, after its last sound and after each touch. Before, it had no end: who fell
  // asleep with "Är du hemma?" on the screen had a dead phone in the morning, and it was the phone that the friends tried to reach (hunt-safety-23).
  // My own SOS: 1 hour. It tries again, and it reads my place, only while the page runs: a dark screen would make it weaker.
  var LIT_MS = 5 * 60e3, LIT_SOS = 3600e3, litT = null;
  function awake() {
    clearTimeout(litT); if (!items.length || !PN.wakelock) return;
    try { PN.wakelock.on("alarm"); } catch (e) {}
    litT = setTimeout(function () { try { PN.wakelock.off("alarm"); } catch (e) {} }, items[0].kind === "sos" ? LIT_SOS : LIT_MS);
  }

  /* ---------- seen = really in sight ---------- */
  function inSight(x) {
    if (D.visibilityState !== "visible" || items[0] !== x || !x.el.isConnected) return false;
    var r = x.el.getBoundingClientRect(); if (r.width < 40 || r.height < 40) return false;
    var hit = D.elementFromPoint(r.left + r.width / 2, Math.min(W.innerHeight - 10, Math.max(10, r.top + 34)));
    return !!hit && (hit === x.el || x.el.contains(hit));
  }
  function look() {
    var x = items[0]; if (!x || !x.seen) return;
    if (!inSight(x)) { x.since = 0; return; }
    if (!x.since) { x.since = Date.now(); return; }
    if (Date.now() - x.since < SEEN_MS) return;
    var f = x.seen; x.seen = null; log("seen", { k: x.kind });
    try { f(); } catch (e) { try { console.warn("olnu alarm seen", e); } catch (y) {} }
  }

  /* ---------- sound and buzz ---------- */
  function ctx() {
    var c = null; try { c = W.FX && W.FX.unlock ? W.FX.unlock() : null; } catch (e) {}
    return c || make();
  }
  function make() {   // the app's sounds are off (FX gives nothing): an alarm has its own way to the speaker
    try {
      var AC = W.AudioContext || W.webkitAudioContext; if (!AC) return null;
      own = own || new AC(); if (own.state !== "running") own.resume().catch(function () {});   // also "interrupted": an iPhone after a phone call
    } catch (e) { own = null; }
    return own;
  }
  function tones() {
    var c = ctx(); if (!c || c.state === "closed") return;
    var as = null, was = "";
    try { as = navigator.audioSession; if (as) { was = as.type; as.type = "playback"; } } catch (e) { as = null; }   // iPhone: sound also with the ring switch on silent
    try {
      var t = c.currentTime + 0.04, g = c.createGain(); g.gain.value = 0.5; g.connect(c.destination);
      [784, 988, 1319].forEach(function (f, i) {
        var o = c.createOscillator(), e = c.createGain(), at = t + i * 0.22; o.type = "triangle"; o.frequency.value = f;
        e.gain.setValueAtTime(0.0001, at); e.gain.exponentialRampToValueAtTime(0.9, at + 0.02); e.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
        o.connect(e); e.connect(g); o.start(at); o.stop(at + 0.22);
      });
    } catch (e) {}
    if (as) setTimeout(function () { try { as.type = was || "ambient"; } catch (e) {} }, 1200);
  }
  function once() {
    var x = items[0]; if (!x || !x.tones || x.quiet || x.beats >= BEATS || D.visibilityState !== "visible") return;
    x.beats++; tones(); awake();
    try { if (navigator.vibrate) navigator.vibrate([400, 150, 400, 150, 400]); } catch (e) {}
  }
  function beat() { clearInterval(beatT); once(); beatT = setInterval(once, GAP_MS); }
  function calm() { var x = items[0]; awake(); if (x) x.quiet = true; try { if (navigator.vibrate) navigator.vibrate(0); } catch (e) {} }   // a hand on the card: somebody is here
  D.addEventListener("visibilitychange", function () { if (D.visibilityState === "visible" && items[0]) { raise(); if (items[0].tones && !items[0].quiet) beat(); } });

  /* ---------- public ---------- */
  function alarm(card, o) {
    o = o || {};
    var key = String(o.key || o.kind || "alarm"), old = items.filter(function (y) { return y.key === key; })[0];
    var x = { el: card, key: key, kind: o.kind || "quiet", rank: RANK[o.kind] || 1, seq: old ? old.seq : ++seq, seen: o.seen || null, tones: !!o.tones, beats: old && !o.again ? old.beats : 0, quiet: !!(old && old.quiet && !o.again), since: 0, up: 0 };   // again = a new alarm in the same card: it sounds again
    if (old) { items.splice(items.indexOf(old), 1); old.el.remove(); }   // the same alarm again: the new card takes its place
    items.push(x); items.sort(function (a, b) { return b.rank - a.rank || a.seq - b.seq; });   // a redrawn card keeps its place
    if (!old) log("show", { k: x.kind });
    paint();
    return function () {
      var i = items.indexOf(x); if (i < 0) return;
      items.splice(i, 1); card.remove(); paint();
    };
  }
  // One look for all of them. o = { kind, icon, title, sub, body: [nodes], btns: [{ t, s, icon, cls, fn, href, ext, off } or two of them in a list] }
  function card(o) {
    var id = "al-h" + (++n), c = el("section", "al-card al-" + (o.kind || "quiet"));
    c.tabIndex = -1; c.setAttribute("role", "alertdialog"); c.setAttribute("aria-modal", "true"); c.setAttribute("aria-labelledby", id);
    var top = el("div", "al-top"), i = el("span", "al-ic"), tx = el("div", "al-tx"), h = el("h2", "al-h", o.title); h.id = id;
    i.setAttribute("aria-hidden", "true"); i.innerHTML = ic(o.icon || "bell");
    tx.appendChild(h); if (o.sub) { var s = el("p", "al-s", o.sub); s.id = id + "s"; c.setAttribute("aria-describedby", s.id); tx.appendChild(s); }
    top.appendChild(i); top.appendChild(tx); c.appendChild(top);
    (o.body || []).forEach(function (b) { if (b) c.appendChild(b); });
    var bx = el("div", "al-btns"); (o.btns || []).forEach(function (b) { if (Array.isArray(b)) { var two = el("div", "al-two al-even"); b.forEach(function (x) { if (x) two.appendChild(btn(x)); }); bx.appendChild(two); } else if (b) bx.appendChild(btn(b)); });   // [a, b] = side by side
    if (bx.firstChild) c.appendChild(bx);
    return c;
  }
  function btn(b) {
    var e = el(b.href ? "a" : "button", "al-b" + (b.cls ? " al-" + b.cls.split(" ").join(" al-") : ""));
    if (b.href) { e.href = b.href; if (b.ext) { e.target = "_blank"; e.rel = "noopener noreferrer"; } } else e.type = "button";
    if (b.icon) { var i = el("span", "al-bi"); i.setAttribute("aria-hidden", "true"); i.innerHTML = ic(b.icon); e.appendChild(i); }
    var t = el("span", "al-bt"); t.appendChild(el("b", "", b.t)); if (b.s) t.appendChild(el("small", "", b.s)); e.appendChild(t);
    if (b.off) e.disabled = true;
    if (b.fn) e.addEventListener("click", b.fn);
    return e;
  }
  function call112() { return { t: L("Ring 112", "Call 112"), icon: "phone", cls: "red", href: "tel:112" }; }
  // A question that must not be answered by mistake. Resolves true (yes) or false (no).
  function ask(o) {
    return new Promise(function (res) {
      var off, done = function (v) { return function () { off(); res(v); }; };
      off = alarm(card({ kind: "ask", icon: o.icon || "help", title: o.title, sub: o.text,
        btns: [{ t: o.yes, icon: o.yesIcon, cls: "pri", fn: done(true) }, { t: o.no, fn: done(false) }] }), { key: o.key || "ask", kind: "ask" });
    });
  }
  PN.alarm = alarm;
  alarm.card = card; alarm.btn = btn; alarm.ask = ask; alarm.call112 = call112; alarm.arm = function () { if (!(W.FX && W.FX.muted && !W.FX.muted())) make(); };
  alarm._state = function () { return { n: items.length, top: items[0] ? items[0].key : "", kind: items[0] ? items[0].kind : "", beats: items[0] ? items[0].beats : 0, unseen: items.filter(function (x) { return !!x.seen; }).length, open: !!host && (host.showPopover ? shown() : items.length > 0) }; };
  alarm._reset = function () { items.slice().forEach(function (x) { x.el.remove(); }); items = []; paint(); };
})();
