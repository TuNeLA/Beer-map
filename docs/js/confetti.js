/* PintsNow — CONFETTI (lane party, 1 Jan 2027; research T7 3.3). PN.confetti(o) = the ONE confetti of the app (it replaces the 40 falling
   boxes of near.js and the 18 of avwiz.js). Two paper cannons at the lower corners, or one burst from a point.
   Real paper: it shoots up fast, the air stops it, then it falls at an even speed, sways and turns over. The back side is darker.
   A few larger pieces carry the first letters of the people who are part of the moment: the best confetti has a name on it.
   Called only through PN.celebrate (js/celebrate.js) and by the character editor. NEVER after a drink, never
   for a badge of js/medals.js (some of them count drinks). My medal from the group (js/ceremony.js) gets it.
   o = { seed, n (110), letters: ["A", "L"], cols: ["#…"], from: { x, y } (px; else the two corners), sec (3.4) } → true when it plays.
   The same seed = the same pieces. Less motion = nothing. The app hidden = stop. It takes no tap. */
(function () {
  "use strict";
  var W = window, D = W.document, PN = W.PN = W.PN || {}, TAU = Math.PI * 2;
  var COLS = ["#ffc24d", "#fff3d6", "#3ddc84", "#ff5fa8", "#5fb4ff", "#ff7a1a"], run = null, stats = { plays: 0, n: 0 };
  function reduced() { try { return W.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
  function weak() { try { return !!(W.PNSeason && W.PNSeason.light()); } catch (e) { return false; } }
  function rng(a) { return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // the pieces as numbers (tests: no screen needed). w, h = the screen
  function pieces(o, w, h) {
    var r = rng((o.seed | 0) || 7), cols = o.cols && o.cols.length ? o.cols : COLS, let_ = (o.letters || []).filter(Boolean).slice(0, 6), n = o.n || (weak() ? 46 : 110), P = [];
    for (var i = 0; i < n; i++) {
      var side = i % 2 ? 1 : -1, big = i < let_.length, sp, a;
      if (o.from) { a = -Math.PI / 2 + (r() - 0.5) * 2.3; sp = 380 + 620 * r(); } else { a = (-60 + (r() - 0.5) * 34) * Math.PI / 180; sp = (1000 + 900 * r()) * Math.min(1.25, h / 844); }
      P.push({ x: o.from ? o.from.x + (r() - 0.5) * 20 : side < 0 ? -8 : w + 8, y: o.from ? o.from.y : h * 0.8 + 30 * r(), vx: Math.cos(a) * sp * (o.from ? 1 : -side), vy: Math.sin(a) * sp, t0: o.from ? 0.04 * r() : (side > 0 ? 0.11 : 0) + 0.09 * r(),
        vt: big ? 105 : 125 + 70 * r(), A: 12 + 14 * r(), f: 0.8 + 0.6 * r(), p: TAU * r(), q: big ? 0.55 : 1.2 + 1.2 * r(), p2: big ? 0 : TAU * r(), rot: TAU * r(), va: (r() - 0.5) * (big ? 1 : 5),
        w: big ? 26 : 6.5 + 3.5 * r(), h: big ? 26 : 9.5 + 6 * r(), c: cols[Math.floor(r() * cols.length)], k: big ? 2 : r() < 0.2 ? 1 : 0, l: big ? String(let_[i]).charAt(0).toUpperCase() : "" });
    }
    return P;
  }
  // where piece q is at the time t (s) → { x, y, flip, rot }
  function place(q, t) {
    var u = Math.max(0, t - q.t0), d = 3.2, e = (1 - Math.exp(-d * u)) / d;
    return { x: q.x + q.vx * e + q.A * Math.sin(TAU * q.f * u + q.p) * (1 - Math.exp(-2 * u)), y: q.y + (q.vy - q.vt) * e + q.vt * u, flip: Math.cos(TAU * q.q * u + q.p2), rot: q.l ? 0.35 * Math.sin(q.p + u * 2) : q.rot + q.va * u };
  }
  function dark(c) { var m = /^#(..)(..)(..)$/.exec(c); return m ? "rgb(" + [m[1], m[2], m[3]].map(function (x) { return Math.round(parseInt(x, 16) * 0.8); }).join(",") + ")" : c; }
  function paint(g, P, t, sec) {
    for (var i = 0; i < P.length; i++) {
      var q = P[i]; if (t < q.t0) continue;
      var s = place(q, t), f = s.flip, al = Math.min(1, (sec - t) / 0.6); if (al <= 0) continue;
      g.save(); g.globalAlpha = al; g.translate(s.x, s.y); g.rotate(s.rot); g.scale(1, Math.abs(f) < 0.08 ? 0.08 : Math.abs(f)); g.fillStyle = f < 0 ? dark(q.c) : q.c;
      if (q.k === 1) { g.beginPath(); g.arc(0, 0, q.w * 0.6, 0, TAU); g.fill(); }
      else if (q.k === 2) { g.beginPath(); if (g.roundRect) g.roundRect(-q.w / 2, -q.h / 2, q.w, q.h, 5); else g.rect(-q.w / 2, -q.h / 2, q.w, q.h); g.fill(); if (f > 0) { g.fillStyle = "#1a0f02"; g.font = "700 16px \"Chakra Petch\", system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(q.l, 0, 1); } }
      else g.fillRect(-q.w / 2, -q.h / 2, q.w, q.h);
      g.restore();
    }
  }
  function stop() { if (!run) return; W.cancelAnimationFrame(run.raf); if (run.c.parentNode) run.c.parentNode.removeChild(run.c); run = null; }
  function confetti(o) {
    o = o || {}; if (reduced() || D.hidden || run) return false;
    var w = W.innerWidth || 390, h = W.innerHeight || 844, R = Math.min(2, W.devicePixelRatio || 1), sec = o.sec || 3.4, P = pieces(o, w, h), c = D.createElement("canvas"), g, t0 = W.performance.now();
    c.className = "pcl-conf"; c.setAttribute("aria-hidden", "true"); c.width = Math.round(w * R); c.height = Math.round(h * R); g = c.getContext("2d"); if (!g) return false;
    D.body.appendChild(c); run = { c: c, raf: 0 }; stats.plays++; stats.n = P.length;
    (function frame(now) {
      if (!run) return; var t = Math.max(0, ((now || t0) - t0) / 1000); if (t > sec || D.hidden) { stop(); return; }
      g.setTransform(R, 0, 0, R, 0, 0); g.clearRect(0, 0, w, h); paint(g, P, t, sec); run.raf = W.requestAnimationFrame(frame);
    })(0);
    W.setTimeout(stop, sec * 1000 + 800);   // never stuck
    return true;
  }
  PN.confetti = confetti; confetti.stop = stop; confetti.stats = stats; confetti._pieces = pieces; confetti._place = place; confetti._paint = paint;
})();
