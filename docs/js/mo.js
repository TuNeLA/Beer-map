/* PintsNow — MO (lane motion, 1 Jan 2027): PN.mo = springs and curves that do not need the page's own thread.
   Why: an iPhone runs a CSS curve linear(…) on the busy main thread of the page (Safari 27.3 too), and before 27.3 also each curve that
   goes past 1. They stutter right when the page works most: after ÖL! and after a tap on a bar. A list of keyframes with the plain
   word "linear" between the stops runs outside the page. So: a curve never overshoots (pnds.css tokens), a spring is a list of stops.
   PN.mo.spring(d, b, ms, n)       d = length in s, b = bounce 0…1 (Apple's two numbers) → { k: [stops 0 … 1], ms: ms }
   PN.mo.go(el, prop, a, b, name)  one spring move from a to b: prop scale, translate (px down) or rotate (degrees); name press | pop | reward
   PN.mo.curve("--e-in")           a motion token as a function t → 0 … 1: the map camera moves with the curve of a card (js/mbx.js)
   Reduced motion: go() moves nothing and gives null. */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {};
  function still() { try { return !!W.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
  function spring(d, b, ms, n) {
    var w = 2 * Math.PI / d, z = Math.min(0.999, 1 - b), q = w * Math.sqrt(1 - z * z), k = [], i, t;
    for (i = 0; i <= n; i++) {
      t = ms / 1000 * i / n;
      k.push(i === n ? 1 : 1 - Math.exp(-z * w * t) * (Math.cos(q * t) + z * w / q * Math.sin(q * t)));
    }
    return { k: k, ms: ms };
  }
  // overshoot: press 1.5 %, pop 4.6 %, reward 9.5 %. Controls take press, pins take pop, a reward takes reward.
  var SP = { press: spring(0.25, 0.2, 300, 12), pop: spring(0.36, 0.3, 450, 16), reward: spring(0.45, 0.4, 700, 20) };
  var UNIT = { translate: ["0 ", "px"], rotate: ["", "deg"] };
  function go(el, prop, a, b, name) {
    var s = SP[name] || SP.press, u = UNIT[prop] || ["", ""];
    if (!el || !el.animate || still()) return null;
    return el.animate(s.k.map(function (x) { var o = {}; o[prop] = u[0] + (a + (b - a) * x).toFixed(4) + u[1]; return o; }), { duration: s.ms, easing: "linear" });
  }
  // cubic-bezier(x1, y1, x2, y2) as a function (the map library wants a function, CSS wants text)
  function bezier(x1, y1, x2, y2) {
    function at(a, b, s) { var r = 1 - s; return 3 * r * r * s * a + 3 * r * s * s * b + s * s * s; }
    return function (t) {
      if (t <= 0) return 0;
      if (t >= 1) return 1;
      for (var lo = 0, hi = 1, s = t, i = 0; i < 24; i++) { s = (lo + hi) / 2; if (at(x1, x2, s) < t) lo = s; else hi = s; }
      return at(y1, y2, s);
    };
  }
  var made = {};
  function curve(name) {
    if (typeof name === "function") return name;
    var css = W.SMOOTH && W.SMOOTH.ease ? String(W.SMOOTH.ease(name, "")) : "", p;
    if (made[css]) return made[css];
    p = /^cubic-bezier\(([^)]+)\)$/.exec(css);
    if (!p) return undefined;   // a token we cannot read: the caller keeps its own curve
    p = p[1].split(",").map(Number);
    return (made[css] = bezier(p[0], p[1], p[2], p[3]));
  }
  PN.mo = { spring: spring, go: go, curve: curve, SP: SP, _bezier: bezier };
})();
