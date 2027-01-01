/* PintsNow — FWPLAN (lane party, 1 Jan 2027; owner: "I love the effects of the fireworks"). PN.fw: a firework show as NUMBERS.
   No drawing here, no clock and no chance: the same id gives the same rockets on every phone (the numbers come from the id).
   js/fwgl.js draws a plan, js/seasonfw.js says when. Loaded on demand (only on the nights with a show).
   Stage: 1 unit = 1 px on a phone that is 390 px wide. x = right, y = up, z = towards you; (0, 0, 0) = the ground under the show.
   A star flies with drag and gravity. Its place is a formula of its age, so a phone that comes late sees the same star:
     e = (1 - exp(-d * u)) / d     place = o + v * e - up * g / d * (u - e)
   One star = 16 numbers (F): 0 start s, 1 life s, 2 drag, 3 gravity, 4-6 origin, 7 tail s, 8-10 speed, 11 width, 12 colour,
   13 second colour + the moment of the change (3.45 = colour 3 at 45 % of the life), 14 blink (over 0 = blinks, Hz; -1..0 = the
   tail glitters; -2 = a rocket), 15 phase (rocket: seconds until it is seen). */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {}, TAU = Math.PI * 2, GA = 2.39996323, F = 16;

  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }   // FNV-1a
  function rng(a) {   // mulberry32: the same seed = the same row of numbers
    return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function shuffle(a, r) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* ---------- colours ---------- */
  // Our night map is blue and violet: blue and purple only as the second colour. The last two places = the own colours of a person or group.
  var CN = ["gold", "red", "orange", "yellow", "green", "blue", "purple", "white", "pink", "pale", "amber", "ember", "silver", "own1", "own2"], CI = {};
  var CV = [[1, .72, .3], [1, .22, .16], [1, .48, .12], [1, .8, .22], [.22, 1, .42], [.36, .62, 1], [.72, .42, 1], [.93, .97, 1], [1, .38, .7], [1, .9, .68], [1, .62, .22], [.72, .24, .05], [.8, .87, 1], [1, .72, .3], [1, .9, .68]];
  CN.forEach(function (n, i) { CI[n] = i; });
  // [first colour, second colour, heart of the ball]
  var PAL = {
    newyear: [["red", "gold", "white"], ["pink", "white", "green"], ["green", "gold", "red"], ["gold", "red", "blue"], ["white", "pink", "gold"], ["orange", "yellow", "purple"]],
    lunar: [["red", "gold", "gold"], ["gold", "red", "white"], ["red", "white", "gold"], ["orange", "gold", "red"]],
    valborg: [["green", "white", "gold"], ["gold", "orange", "white"], ["yellow", "green", "white"], ["orange", "gold", "green"], ["white", "gold", "green"]],
    own: [["own1", "own2", "white"], ["own2", "own1", "white"]]
  };

  /* ---------- shapes (pattern shells) ---------- */
  // digits as one line of points in a box of 1 x 1.4; "|" = lift the pen
  var DIG = { 0: "e.5 .7 .42 .66", 1: "l.2 1.08 .55 1.36 .55 .04", 2: "s.1 1.02 .2 1.27 .5 1.38 .8 1.25 .88 .98 .74 .7 .44 .38 .1 .04|l.1 .04 .92 .04", 3: "s.12 1.2 .35 1.37 .7 1.32 .82 1.06 .66 .8 .42 .72 .7 .65 .9 .4 .7 .09 .36 .02 .08 .2",
    4: "l.72 .04 .72 1.36 .06 .42 .96 .42", 5: "l.84 1.36 .24 1.36 .16 .82|s.16 .82 .46 .9 .78 .76 .9 .46 .72 .12 .4 .02 .1 .14", 6: "e.5 .41 .38 .37|s.12 .46 .2 .98 .56 1.36", 7: "l.08 1.36 .92 1.36 .4 .04",
    8: "e.5 1.04 .31 .32|e.5 .38 .4 .35", 9: "e.5 .99 .38 .37|s.88 .94 .8 .42 .44 .04" };
  function curve(p) {   // a smooth line through the points (Catmull-Rom), 6 steps for each piece
    var o = []; for (var i = 0; i + 1 < p.length; i++) { var a = p[i - 1] || p[i], b = p[i], c = p[i + 1], d = p[i + 2] || c;
      for (var k = 0; k < 6; k++) { var t = k / 6, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(function (x) { return 0.5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t2 + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t3); })); } }
    o.push(p[p.length - 1]); return o;
  }
  function even(p, n, shut) {   // n points at the same distance along a line
    var len = [0], i, o = []; for (i = 1; i < p.length; i++) len.push(len[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    var all = len[len.length - 1], j = 0; for (i = 0; i < n; i++) { var s = all * i / (shut ? n : n - 1); while (j < p.length - 2 && len[j + 1] < s) j++; var u = (s - len[j]) / (len[j + 1] - len[j] || 1); o.push([p[j][0] + (p[j + 1][0] - p[j][0]) * u, p[j][1] + (p[j + 1][1] - p[j][1]) * u]); }
    return o;
  }
  function polar(f) { var o = []; for (var i = 0; i <= 120; i++) o.push(f(i / 120 * TAU)); return o; }
  function digit(c) {
    var out = []; (DIG[c] || "").split("|").forEach(function (q) {
      var v = q.slice(1).trim().split(/\s+/).map(Number), p = [], i;
      if (q[0] === "e") { p = polar(function (a) { return [v[0] + v[2] * Math.cos(a), v[1] + v[3] * Math.sin(a)]; }); out = out.concat(even(p, Math.round((v[2] + v[3]) * 17), true)); return; }
      for (i = 0; i < v.length; i += 2) p.push([v[i], v[i + 1]]);
      if (q[0] === "s") p = curve(p);
      var L = 0; for (i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
      out = out.concat(even(p, Math.max(2, Math.round(L / 0.185) + 1)));
    });
    return out;
  }
  function word(t) {   // "2027" → points, 1 = half of the width of the whole word
    var n = t.length, w = n + (n - 1) * 0.42, out = [];
    t.split("").forEach(function (c, i) { digit(c).forEach(function (p) { out.push([(p[0] + i * 1.42 - w / 2) / (w / 2), (p[1] - 0.7) / (w / 2)]); }); });
    return out;
  }
  var SHAPE = {
    heart: function () { return even(polar(function (a) { var s = Math.sin(a); return [s * s * s, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 2.5) / 16]; }), 44, true); },
    star: function () { var p = []; for (var i = 0; i <= 10; i++) { var a = Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? 0.42 : 1; p.push([Math.cos(a) * q, Math.sin(a) * q]); } return even(p, 50, true); },
    flower: function () { return even(polar(function (a) { var q = 0.66 + 0.34 * Math.abs(Math.cos(2.5 * (a - Math.PI / 2))); return [Math.cos(a) * q, Math.sin(a) * q]; }), 50, true); }   // plum blossom (Lunar New Year)
  };

  /* ---------- the shells ---------- */
  // n stars, d drag, g gravity, L life, tl tail, w width, m = the moment of the second colour
  var K = {
    peony: { n: 128, d: 3, g: 44, L: 1.9, tl: 0.1, w: 2.7, m: 0.5 }, chrys: { n: 104, d: 2.5, g: 42, L: 2.4, tl: 0.45, w: 2.3, m: 0.5, gl: -0.35 }, willow: { n: 92, d: 1.55, g: 52, L: 4.0, tl: 1.2, w: 2.3, m: 0.5, gl: -0.8 },
    palm: { n: 9, d: 1.5, g: 64, L: 2.5, tl: 0.9, w: 3.9, m: 0.72, gl: -0.45 }, ring: { n: 56, d: 3, g: 34, L: 2, tl: 0.1, w: 2.9, m: 0.6 }, cross: { n: 16, d: 2.3, g: 40, L: 0.72, tl: 0.28, w: 3.4, m: 0.9 },
    strobe: { n: 104, d: 2.7, g: 20, L: 2.9, tl: 0, w: 2.1, m: 0.9 }, many: { n: 14, d: 2.4, g: 20, L: 0.8, tl: 0.14, w: 2, m: 0.9 }, shape: { n: 0, d: 3.5, g: 9, L: 2.8, tl: 0.06, w: 3.2, m: 0.72 }
  };
  function put(q, t, L, d, g, ox, oy, oz, tl, vx, vy, vz, w, c1, c2, bl, ph) { q.push(t, L, d, g, ox, oy, oz, tl, vx, vy, vz, w, c1, c2, bl || 0, ph || 0); }
  function ball(n, r, f) {   // directions that fill a ball evenly (Fibonacci), turned by chance
    var a0 = r() * TAU, tx = r() * TAU, s = Math.sin(tx), c = Math.cos(tx);
    for (var i = 0; i < n; i++) { var z = 1 - 2 * (i + 0.5) / n, q = Math.sqrt(1 - z * z), a = GA * i + a0, x = q * Math.cos(a), y = q * Math.sin(a); f(x, y * c - z * s, y * s + z * c, i); }
  }
  // the place of a star at age u → [x, y, z] (also for the tests and the plain 2D drawing)
  function at(S, i, u) { var d = S[i + 2], e = (1 - Math.exp(-d * u)) / d; return [S[i + 4] + S[i + 8] * e, S[i + 5] + S[i + 9] * e - S[i + 3] / d * (u - e), S[i + 6] + S[i + 10] * e]; }

  // adds the stars of one shell to q. L = 1 or less on a weak phone: the same shells with fewer stars
  function stars(q, s, L) {
    var r = rng(s.seed), k = K[s.k] || K.shape, c1 = CI[s.c[0]], c2 = CI[s.c[1]] + k.m, c3 = CI[s.c[2]], z = s.R / 90;
    function one(x, y, zz, sp, o) { o = o || {}; put(q, s.t, (o.L || k.L) * (0.88 + 0.2 * r()), k.d, k.g * Math.sqrt(z), s.x, s.y, 0, (o.tl == null ? k.tl : o.tl), x * sp * k.d, y * sp * k.d, zz * sp * k.d, (o.w || k.w) * (0.85 + 0.25 * z), o.c1 == null ? c1 : o.c1, o.c2 == null ? c2 : o.c2, o.bl == null ? k.gl || 0 : o.bl, r()); }
    function core(n, R, c, o) { ball(Math.round(n * L), r, function (x, y, zz) { one(x, y, zz, R * (0.9 + 0.2 * r()), Object.assign({ c1: c, c2: c + 0.6, tl: 0.05, L: 1.5, w: 2, bl: 0 }, o)); }); }
    var n = Math.max(6, Math.round(k.n * (s.n || 1) * L)), i, a;
    if (s.k === "peony") { ball(n, r, function (x, y, zz) { one(x, y, zz, s.R * (0.95 + 0.08 * r())); }); core(30, s.R * 0.38, c3); }
    else if (s.k === "chrys") ball(n, r, function (x, y, zz) { one(x, y, zz, s.R * (0.93 + 0.1 * r())); });
    else if (s.k === "willow") ball(n, r, function (x, y, zz) { one(x, y + 0.16, zz, s.R * (0.72 + 0.3 * r()), { c1: CI.pale, c2: CI.amber + 0.3 }); });
    else if (s.k === "palm") { var rot = r() * 0.5; for (i = 0; i < k.n; i++) { a = -0.5 + rot + i * TAU / k.n + (r() - 0.5) * 0.22; for (var j = 0; j < (L < 1 ? 2 : 4); j++) one(Math.cos(a) + (j ? (r() - 0.5) * 0.12 : 0), Math.sin(a) * 0.86 + 0.26 + (j ? (r() - 0.5) * 0.12 : 0), (r() - 0.5) * 0.8, s.R * (j ? 0.8 + 0.18 * r() : 1), j ? { w: 1.7, c1: CI.gold, c2: CI.amber + 0.4 } : { c1: CI.pale, c2: c1 + 0.7 }); } }
    else if (s.k === "ring") {   // a ring round a small ball ("Saturn")
      var th = 0.35 + 0.5 * r(), ro = (r() - 0.5) * 1.5, ct = Math.cos(th), st = Math.sin(th), cr = Math.cos(ro), sr = Math.sin(ro);
      for (i = 0; i < n; i++) { a = i * TAU / n; var x = Math.cos(a), y = Math.sin(a) * ct; one(x * cr - y * sr, x * sr + y * cr, Math.sin(a) * st, s.R * 1.08); }
      core(52, s.R * 0.48, c3);
    } else if (s.k === "cross") {   // each star splits into a cross
      var b = q.length; ball(n, r, function (x, y, zz) { one(x, y, zz * 0.7, s.R, { c2: c1 + 0.9 }); });
      for (i = b; i < b + n * F; i += F) { var u = q[i + 1], p = at(q, i, u), m = Math.exp(-k.d * u), t0 = s.t + u; for (j = 0; j < 4; j++) { a = 0.785 + j * 1.5708; put(q, t0, 0.95, 2.6, 46, p[0], p[1], p[2], 0.2, q[i + 8] * m * 0.5 + Math.cos(a) * 72 * z, q[i + 9] * m * 0.5 + Math.sin(a) * 72 * z, 0, 2.3, CI.white, c2, 0, r()); } }
    } else if (s.k === "strobe") ball(n, r, function (x, y, zz) { one(x, y, zz, s.R * (0.7 + 0.35 * r()), { c1: CI.white, c2: CI.silver + 0.9, bl: 4 + 3 * r(), L: 2.3 + 1.1 * r() }); });
    else if (s.k === "many") {   // a thousand flowers: small balls that open together
      var c = [c1, CI[s.c[1]], c3, CI.white], h = q.length; ball(k.n, r, function (x, y, zz) { one(x, y, zz, s.R * (0.75 + 0.3 * r()), { c1: CI.amber, c2: CI.ember + 0.5, L: 0.8 / 0.98 }); });
      for (i = 0; i < k.n; i++) { var e = h + i * F; q[e + 1] = 0.8; p = at(q, e, 0.8); var cc = c[i % 4]; ball(Math.round(13 * Math.max(0.55, L)), r, function (x, y, zz) { put(q, s.t + 0.8, 1.15 + 0.3 * r(), 3.4, 24, p[0], p[1], p[2], 0.07, x * 25 * z * 3.4, y * 25 * z * 3.4, zz * 25 * z * 3.4, 2, cc, cc + 0.9, 0, r()); }); }
    } else {   // a picture: heart, star, flower or a year
      var pts = SHAPE[s.k] ? SHAPE[s.k]() : word(s.txt || ""), ti = (r() - 0.5) * 0.2; pts.forEach(function (pt) { one(pt[0], pt[1], pt[0] * ti, s.R, {}); });
    }
    if (s.big && !s.dim) {   // the last golden crown ends with small white sparks at the tips
      var z0 = q.length / F - n; for (i = 0; i < n; i += L < 1 ? 3 : 1) { var g = (z0 + i) * F, w = 2.1 + 1.3 * r(), pp = at(q, g, w); if (w < q[g + 1] * 0.9) put(q, s.t + w, 0.5, 2, 30, pp[0], pp[1], pp[2], 0, 0, 0, 0, 2, CI.white, CI.pale + 0.5, 8 + 4 * r(), r()); }
    }
  }
  // a rocket: up in s.up seconds, almost still when it opens (d * up = 1.84, see the formula on top)
  function rocket(q, s) { var d = 1.84 / s.up, v = 2.819 * (s.y - s.y0) / s.up; put(q, s.t - s.up, s.up, d, d * 0.18878 * v, s.x0, s.y0, 0, 0.34, (s.x - s.x0) / (0.4572 * s.up), v, 0, 2.5, CI.pale, CI.amber + 0.5, -2, s.seen == null ? 0.3 : s.seen); }
  // from the ground: comets in a fan, a fountain
  function fan(q, t, x, r, L, c, n) { n = L < 1 ? 5 : n || 9; for (var i = 0; i < n; i++) { var a = (i / (n - 1) - 0.5) * 1.1 - x * 0.0011, v = 440 + 50 * r(); put(q, t + Math.abs(i - (n - 1) / 2) * 0.045, 1.6 + 0.25 * r(), 1.2, 210, x, 0, 0, 0.6, Math.sin(a) * v, Math.cos(a) * v, (r() - 0.5) * 60, 4, CI[c[0]], CI[c[1]] + 0.55, -0.6, r()); } }
  function fountain(q, t, x, r, L, sec) { var n = Math.round(70 * L); for (var i = 0; i < n; i++) { var a = (r() - 0.5) * 0.5, v = 150 + 70 * r(); put(q, t + sec * i / n, 0.95 + 0.25 * r(), 0.9, 210, x, 0, 0, 0.16, Math.sin(a) * v, Math.cos(a) * v, (r() - 0.5) * 50, 1.7, CI.pale, CI.amber + 0.5, 0, r()); } }

  /* ---------- the shows: what opens when ---------- */
  var KINDS = ["peony", "chrys", "willow", "palm", "ring", "cross", "strobe", "many", "heart"];
  function book(o) {   // the list of one show. All chance comes from r, so the list is the same everywhere
    var r = rng(hash(o.id)), sh = [], gr = [], pal = shuffle(PAL[o.pal] || PAL.newyear, r), pi = 0;
    var B = { r: r, sh: sh, gr: gr, pal: function () { return pal[pi++ % pal.length]; }, j: function (v) { return (r() - 0.5) * 2 * v; } };
    B.add = function (t, k, x, y, R, x2) { var s = Object.assign({ t: t, k: k, x: x, y: y, R: R, c: B.pal(), up: 1.05 + 0.2 * r(), x0: x * 0.55 + B.j(16), y0: -6, seed: hash(o.id + "#" + sh.length) }, x2); sh.push(s); return s; };
    B.fans = function (t, c) { gr.push({ k: "fan", t: t, x: -118, c: c }, { k: "fan", t: t, x: 118, c: c }); };
    return B;
  }
  var PLACE = [[-84, 236], [82, 252], [-10, 214], [88, 212], [-90, 268], [6, 262]];
  function fig(o, r) { var l = (o.fig || ["heart"]), f = l[Math.floor(r() * l.length)]; return /^\d+$/.test(f) ? { k: "txt", txt: f, R: 124 } : { k: f, R: 78 }; }
  var SHOW = {
    // an evening: hello, colour, pause, gold, pause, a picture, pause, finale, the last big golden crown
    night: function (B, o) {
      var r = B.r, ks = shuffle(["ring", "peony", "cross", "palm", "many", "chrys"], r), ps = shuffle(PLACE, r), i, t, f = fig(o, r);
      B.fans(0.1, ["gold", "amber"]); B.add(1.75, "chrys", 0, 258, 108, { c: ["gold", B.pal()[0], "white"] });
      for (i = 0; i < 4; i++) B.add(3.6 + i * 1.4 + B.j(0.08), ks[i], ps[i][0] + B.j(8), ps[i][1] + B.j(8), 82 + 10 * r());
      B.add(10.5, "willow", -70, 262, 92); B.add(11.8, "strobe", 64, 226, 74); B.add(12.5, "willow", 74, 272, 96);
      B.add(15.3, f.k, 0, f.txt ? 322 : 252, f.R, { txt: f.txt, up: 1.5, c: f.txt ? ["pale", "gold", "white"] : f.k === "heart" ? ["red", "pink", "white"] : B.pal() });
      for (i = 0, t = 17.8; i < 10; i++) { B.add(t, ["peony", "ring", "chrys", "cross", "peony"][i % 5], (i % 2 ? 1 : -1) * (20 + 78 * r()), 196 + 82 * r(), 72 + 18 * r(), { n: 0.8 }); t += 0.48 - i * 0.026; }
      B.fans(18.5, ["red", "gold"]); B.fans(20, ["gold", "white"]);
      B.add(21.9, "willow", 0, 262, 142, { n: 1.5, up: 1.3, big: 1 });
      return { dur: 27, fin: 1.2, fout: 2, veil: 1 };
    },
    // midnight: longer, more in the finale
    big: function (B, o) {
      var r = B.r, ks = shuffle(["ring", "peony", "cross", "palm", "many", "chrys"], r), ps = shuffle(PLACE, r), i, t;
      B.fans(0, ["gold", "white"]); B.add(0.95, "chrys", 0, 262, 116, { up: 0.9, c: ["gold", "red", "white"] }); B.add(1.5, "peony", -92, 236, 80); B.add(1.95, "peony", 92, 244, 80);
      for (i = 0; i < 5; i++) B.add(4.1 + i * 1.35 + B.j(0.08), ks[i], ps[i][0] + B.j(8), ps[i][1] + B.j(8), 84 + 12 * r());
      B.add(12, "willow", -78, 258, 94); B.add(13.1, "strobe", 0, 222, 80); B.add(13.9, "willow", 80, 268, 98);
      B.add(17, "txt", 0, 322, 126, { txt: o.txt || "", up: 1.5, c: ["pale", "gold", "white"] }); B.add(19.5, "heart", 0, 246, 80, { c: ["red", "pink", "white"] });
      for (i = 0, t = 22.2; i < 18; i++) { B.add(t, ["peony", "ring", "chrys", "cross", "peony", "palm"][i % 6], (i % 2 ? 1 : -1) * (16 + 86 * r()), 190 + 92 * r(), 72 + 22 * r(), { n: 0.75 }); t += 0.46 - i * 0.012; }
      B.fans(23, ["red", "gold"]); B.fans(25.2, ["green", "white"]); B.fans(27.4, ["gold", "white"]);
      B.add(30.6, "willow", 0, 266, 156, { n: 1.7, up: 1.4, big: 1 });
      return { dur: 36, fin: 0.8, fout: 2.2, veil: 1 };
    },
    // 3 s: everybody is home. One fountain, one golden crown. Calm: no dark veil, no light on the ground
    calm: function (B) { B.gr.push({ k: "fountain", t: 0, x: 0, sec: 1.3 }); B.add(1.35, "willow", 0, 196, 76, { up: 1.1, x0: 0, n: 1.1, calm: 1 }); return { dur: 5.2, fin: 0.1, fout: 1.2, veil: 0 }; },
    // 8 s: a person or a group. Four small balls = the Swedish four hurrahs; then one golden crown
    hurra: function (B) { B.fans(0, ["own1", "own2"]); [1.6, 2.6, 3.6, 4.6].forEach(function (t, i) { B.add(t, "peony", [-78, 76, -30, 34][i], [206, 216, 244, 232][i], 56, { up: 1 }); }); B.add(6.1, "willow", 0, 244, 98, { up: 1.2, big: 1 }); return { dur: 9.4, fin: 0.4, fout: 1.4, veil: 0.6 }; },
    // from the golden year on the lake (a tap): four small rockets
    salute: function (B) { ["peony", "ring", "chrys", "willow"].forEach(function (k, i) { B.add(0.75 + [0, 0.5, 1.05, 1.9][i], k, [-62, 64, -14, 20][i] + B.j(8), 150 + 60 * B.r(), [50, 52, 58, 66][i], { up: 0.72, x0: [-34, 34, -10, 12][i], y0: 0, seen: 0.05, n: 0.7, calm: 1 }); }); return { dur: 6.6, fin: 0.1, fout: 1, veil: 0 }; },
    // less motion: one still picture (t = 1.15)
    still: function (B) { B.add(0, "chrys", 0, 268, 104, { c: ["gold", "red", "white"] }); B.add(0.12, "peony", -88, 196, 70); B.add(0.05, "ring", 88, 204, 72); return { dur: 6, fin: 0.1, fout: 0.1, veil: 0.7 }; },
    // one shell alone (pictures and tests)
    one: function (B, o) { var tx = /^\d+$/.test(o.shell); B.add(1.1, tx ? "txt" : o.shell, 0, 240, tx ? 124 : o.R || (o.shell === "heart" || o.shell === "star" || o.shell === "flower" ? 78 : 96), Object.assign({ txt: o.shell }, o.shell === "heart" ? { c: ["red", "pink", "white"] } : null)); return { dur: 6, fin: 0.1, fout: 0.6, veil: 1 }; }
  };

  // make({ id, show, pal, fig, txt, own: [[r,g,b],[r,g,b]], light, dim }) → the plan
  function make(o) {
    var B = book(o), m = SHOW[o.show](B, o), L = o.light ? 0.42 : 1, q = [], r = rng(hash(o.id + "+")), lights = [], hearts = [], smoke = [], veil = o.dim ? 0 : m.veil;
    B.gr.forEach(function (g) { if (g.k === "fan") fan(q, g.t, g.x, r, L, g.c); else fountain(q, g.t, g.x, r, L, g.sec); });
    B.sh.sort(function (a, b) { return a.t - b.t; }).forEach(function (s) {
      if (s.t - s.up > -0.5) rocket(q, s);
      s.dim = !!o.dim; if (o.dim && s.k === "strobe") s.k = "chrys";   // "Dämpa blinkande ljus": nothing blinks
      stars(q, s, L);
      if (!o.dim) hearts.push({ t: s.t, x: s.x, y: s.y, r: Math.max(13, Math.min(38, s.R * 0.34)) * (s.calm ? 0.8 : 1), c: CI[s.c[0]] });
      // light on the ground: never more than 3 in one second (the flash rule, WCAG 2.3.1)
      if (!o.dim && !o.light && !s.calm && veil && lights.filter(function (l) { return s.t - l.t < 1.05; }).length < 3) lights.push({ t: s.t, x: s.x, y: s.y, r: s.R, a: Math.min(0.2, 0.0019 * s.R), c: CI[s.c[0]] });
      if (!o.light) for (var i = 0; i < (s.R > 60 ? 3 : 1); i++) smoke.push({ t: s.t + 0.1, x: s.x + (r() - 0.5) * s.R * 0.9, y: s.y + (r() - 0.5) * s.R * 0.7, r0: s.R * 0.34, r1: s.R * (0.75 + 0.3 * r()), L: 3.2 + r(), a: s.calm ? 0.09 : 0.2, ph: r() });
    });
    return pack({ id: o.id, show: o.show, dur: m.dur, fin: m.fin, fout: m.fout, veil: veil, shells: B.sh, ground: B.gr, lights: lights, hearts: hearts, smoke: smoke, cols: CV.map(function (c, i) { return i === 13 && o.own ? o.own[0] : i === 14 && o.own ? o.own[1] || o.own[0] : c; }) }, q);
  }
  // sort by the start time; lo[] = the first star that can still be seen in each quarter of a second (the chip gets only the stars that live)
  function pack(p, q) {
    var n = q.length / F, ix = [], i, j; for (i = 0; i < n; i++) ix.push(i);
    ix.sort(function (a, b) { return q[a * F] - q[b * F] || a - b; });
    p.n = n; p.S = new Float32Array(n * F); ix.forEach(function (a, k) { for (j = 0; j < F; j++) p.S[k * F + j] = q[a * F + j]; });
    p.lo = []; for (i = 0; i <= Math.ceil((p.dur + 1) * 4); i++) { var t = i / 4; for (j = 0; j < n && !(p.S[j * F] + p.S[j * F + 1] + p.S[j * F + 7] > t); j++); p.lo.push(j); }
    return p;
  }
  // the stars to draw at the time t → [first, after the last]
  function span(p, t) { var a = p.lo[Math.max(0, Math.min(p.lo.length - 1, Math.floor(t * 4)))], lo = 0, hi = p.n; while (lo < hi) { var m = lo + hi >> 1; if (p.S[m * F] <= t) lo = m + 1; else hi = m; } return [Math.min(a, lo), lo]; }
  function alive(p, t) { var s = span(p, t), c = 0; for (var i = s[0]; i < s[1]; i++) { var u = t - p.S[i * F]; if (u >= 0 && u <= p.S[i * F + 1]) c++; } return c; }

  PN.fw = { make: make, at: at, span: span, alive: alive, rng: rng, hash: hash, F: F, KINDS: KINDS, COLS: CN };
})();
