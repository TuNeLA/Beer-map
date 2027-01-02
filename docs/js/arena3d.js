/* PintsNow — ARENA3D: every arena has a real body on the map, flat and in 3D. window.ARENA3D.
   Owner 2 Jan 2027 (I-200): "is it possible to have more details there ... in Leksand, the Tegera Arena isn't like any color, and it's a
   flag instead of whatever we had in Ludvika". Before: a plain light-blue box, and only when a match was near the place where HE was.
   - Data: BARS.arenas() (docs/arenas.json: outline, sport, roof) for all of them, docs/arena-models.json for the halls that are drawn by
     hand from measured roofs (scripts/arena-laser.py). No club sign, no sponsor sign, no team name: only light and form.
   - One hall = walls with a band of windows, a curved, gabled or stepped roof with a line of light round its edge, and an opening in the roof:
     one sees the lit ice with its lines, and the stands. A football ground is open: grass, lines, stands, masts.
   - How the opening works: 1. walls and roof, 2. the opening makes its own pixels "far away" again (hole()), 3. the inside is drawn there.
     So a plain house of the base map that stands in the same place can not fill the hall.
   - Light: the sun of the houses (js/trees3d.js kit). More light when a match is near: week, day, live (ARENAPIN._matches). Nothing moves.
   - The plain house under it steps aside: owns() for our own houses (js/map3d.js), a clip layer for the houses of the base map.
   - Cost: one buffer for the arenas in the view, six draw calls. localStorage "pn_arena3d" = "0" turns it off on one phone. */
(function () {
  "use strict";
  var W = window, ID = "olnu-arenas", CLIP = "olnu-arena-clip", RAD = Math.PI / 180;
  var Z0 = 12.5, Z1 = 13.2;   // zoom of the GL map = zoom of the app - 1: it grows out of the ground between these two
  var map = null, hooked = null, G = null, geo = null, models = null, askP = null, cache = {}, stats = { n: 0, tri: 0, ms: 0, err: "" };
  function K() { return W.TREES3D && W.TREES3D.kit; }
  function off() { try { return W.localStorage.getItem("pn_arena3d") === "0" || W.localStorage.getItem("pn_roofs") === "0"; } catch (e) { return false; } }

  /* ---------- flat geometry: metres in the hall's own frame, u = along the ice, v = across ---------- */
  function area(r) { var a = 0, i, j = r.length - 1; for (i = 0; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; }
  function inside(p, r) { var c = false, i, j = r.length - 1; for (i = 0; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; }
  function edge(p, r) { var b = 1e9, i, j = r.length - 1; for (i = 0; i < r.length; j = i++) { var x = r[j][0], y = r[j][1], dx = r[i][0] - x, dy = r[i][1] - y, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - x) * dx + (p[1] - y) * dy) / l)) : 0; b = Math.min(b, Math.hypot(p[0] - x - t * dx, p[1] - y - t * dy)); } return b; }
  function clean(r) {   // no closing point, no double points, counter-clockwise
    var o = []; r.forEach(function (p) { var q = o[o.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05) o.push([p[0], p[1]]); });
    while (o.length > 1 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < 0.05) o.pop();
    return area(o) < 0 ? o.reverse() : o;
  }
  function cut(r, ax, q, side) {   // the part of a ring where (p[ax] - q) * side >= 0
    var o = [], i, a, b, x, y, t; for (i = 0; i < r.length; i++) { a = r[i]; b = r[(i + 1) % r.length]; x = (a[ax] - q) * side; y = (b[ax] - q) * side; if (x >= 0) o.push(a); if ((x > 0 && y < 0) || (x < 0 && y > 0)) { t = x / (x - y); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o;
  }
  function ears(r) {   // ring -> triangles [[a, b, c], ...]
    var p = clean(r), o = [], n = 0; if (p.length < 3) return o;
    var left = function (a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); };
    while (p.length > 3 && n++ < 400) {
      var done = false; for (var i = 0; i < p.length && !done; i++) {
        var a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length], l = left(a, b, c); if (l < -1e-6) continue;
        if (l > 1e-6 && p.some(function (q) { return q !== a && q !== b && q !== c && left(a, b, q) > 1e-6 && left(b, c, q) > 1e-6 && left(c, a, q) > 1e-6; })) continue;
        if (l > 1e-6) o.push([a, b, c]); p.splice(i, 1); done = true;
      } if (!done) break;
    }
    if (p.length === 3) o.push(p); return o;
  }

  /* ---------- the buffers: one list of corners for each step of drawing ---------- */
  // a corner: x y z | normal (4 x int8) | colour + own light (4 x uint8) | s t (metres on the surface) | material | one more number = 36 bytes
  var MAT = { plain: 0, wall: 1, roof: 2, ice: 3, seats: 4, glass: 5, line: 6, back: 7, sheet: 8, halo: 9, rib: 11 };
  var SHADOW = [0.063, 0.086, 0.196];
  function Mesh() { this.l = { halo: [], shade: [], body: [], hole: [], room: [], sheet: [] }; this.at = { x: 0, y: 0, c: 1, s: 0 }; }
  Mesh.prototype.put = function (k, p, n, c, e, s, t, m, x) {
    var A = this.at; this.l[k].push(A.x + p[0] * A.c - p[1] * A.s, A.y + p[0] * A.s + p[1] * A.c, p[2], n[0] * A.c - n[1] * A.s, n[0] * A.s + n[1] * A.c, n[2], c[0], c[1], c[2], e, s, t, m, x);
  };
  // four corners a b c d (a b at the foot), with (s, t) for each
  Mesh.prototype.quad = function (k, q, n, c, e, st, m, x) { var self = this; [0, 1, 2, 0, 2, 3].forEach(function (i) { self.put(k, q[i], n, c, e, st[i][0], st[i][1], m, x && x.length ? x[i] : x || 0); }); };
  function pack(lists) {
    var total = lists.reduce(function (s, l) { return s + l.length / 14; }, 0), b = new ArrayBuffer(total * 36), f = new Float32Array(b), i8 = new Int8Array(b), u8 = new Uint8Array(b), o = 0, at = [];
    lists.forEach(function (l) { at.push([o, l.length / 14]); for (var i = 0; i < l.length; i += 14, o++) { var j = o * 9, k = o * 36, q; f[j] = l[i]; f[j + 1] = l[i + 1]; f[j + 2] = l[i + 2]; for (q = 0; q < 3; q++) i8[k + 12 + q] = Math.round(Math.max(-1, Math.min(1, l[i + 3 + q])) * 127); for (q = 0; q < 4; q++) u8[k + 16 + q] = Math.round(Math.max(0, Math.min(1, l[i + 6 + q])) * 255); f[j + 5] = l[i + 10]; f[j + 6] = l[i + 11]; f[j + 7] = l[i + 12]; f[j + 8] = l[i + 13]; } });
    return { data: b, at: at, n: total };
  }

  /* ---------- parts of a hall ---------- */
  // inward direction at each corner of a ring, so long that the line keeps its width round a corner
  function inward(r) { return r.map(function (p, i) { var a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length], l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l2 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1, n1 = [-(p[1] - a[1]) / l1, (p[0] - a[0]) / l1], n2 = [-(b[1] - p[1]) / l2, (b[0] - p[0]) / l2], k = 1 / Math.max(0.55, 1 + n1[0] * n2[0] + n1[1] * n2[1]); return [(n1[0] + n2[0]) * k, (n1[1] + n2[1]) * k]; }); }
  function steps(a, b, ax, qs) {   // the places (0-1) where the line a-b meets the folds of the roof
    var t = [0, 1]; (qs || []).forEach(function (q) { var d = b[ax] - a[ax]; if (Math.abs(d) < 1e-6) return; var k = (q - a[ax]) / d; if (k > 0.001 && k < 0.999) t.push(k); }); return t.sort(function (x, y) { return x - y; });
  }
  function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  // walls of a ring up to the roof; line = a thin line of light on the edge of the roof
  function walls(M, ring, R, c, e, mat, z0, line, w) {
    var inn = inward(ring), s0 = 0; ring.forEach(function (a, i) {
      var j = (i + 1) % ring.length, b = ring[j], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L, 0], T = steps(a, b, R.ax, R.q);
      for (var k = 0; k + 1 < T.length; k++) {
        var p = lerp(a, b, T[k]), q = lerp(a, b, T[k + 1]), zp = R.z(p), zq = R.z(q), sp = s0 + T[k] * L, sq = s0 + T[k + 1] * L;
        M.quad("body", [[p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], zq], [p[0], p[1], zp]], n, c, e, [[sp, 0], [sq, 0], [sq, zq - z0], [sp, zp - z0]], mat, [zp - z0, zq - z0, zq - z0, zp - z0]);
        if (line) ribbon(M, "body", p, q, lerp(inn[i], inn[j], T[k]), lerp(inn[i], inn[j], T[k + 1]), zp + 0.12, zq + 0.12, line, w);
      } s0 += L; });
  }
  function ribbon(M, pass, p, q, np, nq, zp, zq, c, w, px) {   // a line that is w metres wide, but never thinner than px pixels (the shader moves its inner side)
    var A = [[p, np, zp, 0], [q, nq, zq, 0], [q, nq, zq, 1], [p, np, zp, 1]]; [0, 1, 2, 0, 2, 3].forEach(function (i) { var x = A[i]; M.put(pass, [x[0][0], x[0][1], x[2]], [x[1][0] / 2, x[1][1] / 2, 0], c, c[3] === undefined ? 1 : c[3], x[3], w, pass === "sheet" ? MAT.rib : MAT.line, px || 1.6); });
  }
  // the roof over a ring, folded along the lines R.q; hole = [half length, half width] stays open
  function roof(M, ring, R, c, e, hole) {
    var qs = R.q.concat(hole ? [-hole[R.ax], hole[R.ax]] : []).sort(function (a, b) { return a - b; }), ax = R.ax, ot = 1 - ax, lo = Math.min.apply(null, ring.map(function (p) { return p[ax]; })), hi = Math.max.apply(null, ring.map(function (p) { return p[ax]; })), i;
    qs = [lo - 1].concat(qs.filter(function (q) { return q > lo + 0.05 && q < hi - 0.05; }), [hi + 1]);
    for (i = 0; i + 1 < qs.length; i++) {
      var part = cut(cut(ring, ax, qs[i], 1), ax, qs[i + 1], -1), mid = (Math.max(qs[i], lo) + Math.min(qs[i + 1], hi)) / 2, open = hole && Math.abs(mid) < hole[ax];
      (open ? [cut(part, ot, -hole[ot], -1), cut(part, ot, hole[ot], 1)] : [part]).forEach(function (pc) { ears(pc).forEach(function (t) { t.forEach(function (p) { M.put("body", [p[0], p[1], R.z(p)], R.n(p, mid), c, e, p[ot], p[ax], MAT.roof, 0); }); }); });
    }
  }
  function flat(M, pass, ring, z, c, e, mat) { ears(ring).forEach(function (t) { t.forEach(function (p) { M.put(pass, [p[0], p[1], z], [0, 0, 1], c, e, p[0], p[1], mat, 0); }); }); }
  // a prism with a flat roof: annexes, the glass front; t = [axis, place, height, place, height]: a stand, its roof goes up to the pitch
  function block(M, b, C) {
    var r = clean(b.r), R = b.t ? line(b.t[0], [[b.t[1], b.t[2]], [b.t[3], b.t[4]]]) : { ax: 0, q: [], z: function () { return b.h; } };
    walls(M, r, R, b.glass ? C.foyer : C.wall, b.glass ? 1 : C.lit * 0.5, b.glass ? MAT.glass : MAT.wall, 0, C.line && b.line !== 0 ? C.line : null, 0.45);
    if (b.t) roof(M, r, R, C.low, 0); else flat(M, "body", r, b.h, C.low, 0, MAT.roof);
  }
  // soft light on the ground round a hall (from its hull: no double light in a corner that goes inwards), and one shadow away from the sun
  function ground(M, ring, c, wide, shade, top) {
    var halo = function (p, q) { M.put("halo", [p[0], p[1], 0.1], [0, 0, 1], c, 1, 0, 0, MAT.halo, q); }, h = hull(ring), k, N = h.map(function (a, i) { var b = h[(i + 1) % h.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l * wide, -(b[0] - a[0]) / l * wide]; });
    h.forEach(function (a, i) {
      var b = h[(i + 1) % h.length], n = N[i], m = N[(i + N.length - 1) % N.length], q = [[a, c[3]], [b, c[3]], [[b[0] + n[0], b[1] + n[1]], 0], [[a[0] + n[0], a[1] + n[1]], 0]], t0 = Math.atan2(m[1], m[0]), d = Math.atan2(m[0] * n[1] - m[1] * n[0], m[0] * n[0] + m[1] * n[1]), K0 = Math.max(1, Math.ceil(d / 0.4)), f = function (j) { return [a[0] + wide * Math.cos(t0 + d * j / K0), a[1] + wide * Math.sin(t0 + d * j / K0)]; };
      [0, 1, 2, 0, 2, 3].forEach(function (j) { halo(q[j][0], q[j][1]); }); for (var j = 0; d > 0.01 && j < K0; j++) { halo(a, c[3]); halo(f(j), 0); halo(f(j + 1), 0); }
    });
    for (k = 1; k + 1 < h.length; k++) [h[0], h[k], h[k + 1]].forEach(function (p) { halo(p, c[3]); });
    h = hull(ring.concat(ring.map(function (p) { var A = M.at, x = shade[0] * top, y = shade[1] * top; return [p[0] + x * A.c + y * A.s, p[1] - x * A.s + y * A.c]; }))); for (k = 1; k + 1 < h.length; k++) [h[0], h[k], h[k + 1]].forEach(function (p) { M.put("shade", [p[0], p[1], 0.11], [0, 0, 1], SHADOW, 0.32, 0, 0, MAT.rib, 0); });
  }
  function hull(p) { p = p.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }); var half = function (l) { var o = []; l.forEach(function (q) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (q[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (q[0] - o[o.length - 2][0]) <= 0) o.pop(); o.push(q); }); o.pop(); return o; }; return half(p).concat(half(p.reverse())); }

  // the inside: ice, stands on four sides, dark walls. hole = the opening, box = how far the room goes under the roof, zi = height of the ice
  function room(M, S, C) {
    var h = S.hole, k = S.k, half = S.ball ? [52.5, 34] : [30, 15], x = half[0] * k, y = half[1] * k, a = [x + 1.6 * k, y + 1.6 * k], b = S.box, z1 = S.zi, z2 = S.zs, R = S.roof, i;
    var rect = function (r) { return [[-r[0], -r[1]], [r[0], -r[1]], [r[0], r[1]], [-r[0], r[1]]]; }, A = rect(a), B = rect(b);
    M.quad("room", A.map(function (p) { return [p[0], p[1], z1]; }), [0, 0, 1], C.ice, 1, A.map(function (p) { return [p[0] / k, p[1] / k]; }), MAT.ice, S.ball ? 1 : 0);
    for (i = 0; i < 4; i++) {
      var j = (i + 1) % 4, L = i % 2 ? a[1] : a[0], L2 = i % 2 ? b[1] : b[0], d = i % 2 ? b[0] - a[0] : b[1] - a[1];
      M.quad("room", [[A[i][0], A[i][1], z1], [A[j][0], A[j][1], z1], [B[j][0], B[j][1], z2], [B[i][0], B[i][1], z2]], [0, 0, 1], C.seat, 0.5, [[-L, 0], [L, 0], [L2, d], [-L2, d]], MAT.seats, S.crowd || 0);
      var T = steps(B[i], B[j], R.ax, R.q), n = [-(B[j][1] - B[i][1]), B[j][0] - B[i][0], 0], l = Math.hypot(n[0], n[1]); n[0] /= l; n[1] /= l;
      for (var q = 0; q + 1 < T.length; q++) { var p0 = lerp(B[i], B[j], T[q]), p1 = lerp(B[i], B[j], T[q + 1]), t0 = R.z(p0) - 0.35, t1 = R.z(p1) - 0.35; M.quad("room", [[p0[0], p0[1], z2], [p1[0], p1[1], z2], [p1[0], p1[1], t1], [p0[0], p0[1], t0]], n, C.back, 0.4, [[0, 0], [1, 0], [1, 1], [0, 1]], MAT.back, 0); }
    }
    // the opening itself (it makes the pixels far away), its frame, and the beams that carry the glass
    var H = rect(h), cuts = R.q.filter(function (v) { return Math.abs(v) < h[R.ax]; }).sort(function (m, n2) { return m - n2; }), Q = [-h[R.ax]].concat(cuts, [h[R.ax]]), o = 1 - R.ax;
    for (i = 0; i + 1 < Q.length; i++) { var pt = function (q2, s2) { var p = []; p[R.ax] = q2; p[o] = s2 * h[o]; return [p[0], p[1], R.z(p)]; }, st = function (p) { return [p[0], p[1]]; }, F = [pt(Q[i], -1), pt(Q[i + 1], -1), pt(Q[i + 1], 1), pt(Q[i], 1)]; M.quad("hole", F, [0, 0, 1], C.back, 0, F.map(st), MAT.plain, 0); if (C.sheet) M.quad("sheet", F.map(function (p) { return [p[0], p[1], p[2] + 0.06]; }), [0, 0, 1], C.sheet, 1, F.map(st), MAT.sheet, C.sheet[3]); }
    var bar = function (pass, pa, pb, na, nb, c, w, px) { var t = steps(pa, pb, R.ax, R.q); for (var m = 0; m + 1 < t.length; m++) { var c0 = lerp(pa, pb, t[m]), c1 = lerp(pa, pb, t[m + 1]); ribbon(M, pass, c0, c1, na, nb, R.z(c0) + 0.14, R.z(c1) + 0.14, c, w, px); } };
    for (i = 1; i < S.bar; i++) { var u = -h[0] + 2 * h[0] * i / S.bar; bar("sheet", [u, -h[1]], [u, h[1]], [1, 0], [1, 0], C.rib, 0.35, 0.8); }
    var inn = inward(H), out = function (n2, f) { return [-n2[0] * f, -n2[1] * f]; };
    for (i = 0; i < 4; i++) {   // the frame, and the light of the ice on the roof next to it
      var ii = (i + 1) % 4; bar("room", H[i], H[ii], out(inn[i], 1), out(inn[ii], 1), C.frame, 0.55, 1);
      var tt = steps(H[i], H[ii], R.ax, R.q); for (var m = 0; m + 1 < tt.length; m++) { var e0 = lerp(H[i], H[ii], tt[m]), e1 = lerp(H[i], H[ii], tt[m + 1]), g0 = out(lerp(inn[i], inn[ii], tt[m]), S.spill), g1 = out(lerp(inn[i], inn[ii], tt[m + 1]), S.spill), f0 = [e0[0] + g0[0], e0[1] + g0[1]], f1 = [e1[0] + g1[0], e1[1] + g1[1]]; [[e0, 1], [e1, 1], [f1, 0], [e0, 1], [f1, 0], [f0, 0]].forEach(function (v) { M.put("sheet", [v[0][0], v[0][1], R.z(v[0]) + 0.1], [0, 0, 1], C.glow, 1, 0, 0, MAT.halo, v[1] * C.spill); }); }
    }
  }

  /* ---------- roofs: a curve (ax 1 = it falls to the two long sides, ax 0 = along the ice) ---------- */
  function curve(ax, f, q) { return { ax: ax, q: q, z: function (p) { return f(p[ax]); }, n: function (p, mid) { var x = Math.max(mid - 400, Math.min(mid + 400, p[ax])), d = (f(x + 0.4) - f(x - 0.4)) / 0.8, l = Math.hypot(1, d), n = [0, 0, 1 / l]; n[ax] = -d / l; return n; } }; }
  function vault(lo, top, w) { var q = [], i; for (i = -4; i <= 4; i++) q.push(w * i / 4); return curve(1, function (v) { return lo + (top - lo) * Math.max(0, 1 - v * v / (w * w)); }, q); }
  function gable(lo, top, w) { var f = function (v) { return lo + (top - lo) * Math.max(0, 1 - Math.abs(v) / w); }, r = curve(1, f, [-w, 0, w]); r.n = function (p, mid) { var d = Math.abs(mid) < w ? -(top - lo) / w * (mid < 0 ? -1 : 1) : 0, l = Math.hypot(1, d); return [0, -d / l, 1 / l]; }; return r; }
  // measured heights along one axis [[place, metres], ...]
  function line(ax, pts) { return curve(ax, function (x) { for (var i = 0; i + 1 < pts.length; i++) if (x <= pts[i + 1][0] || i + 2 === pts.length) { var t = (x - pts[i][0]) / (pts[i + 1][0] - pts[i][0]); return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * Math.max(0, Math.min(1, t)); } return pts[0][1]; }, pts.slice(1, -1).map(function (p) { return p[0]; })); }

  /* ---------- colours ---------- */
  // light = 0.55 (no match known), 0.8 (this week), 1 (today), 1.15 (now)
  function colours(light, night, sport) {
    var k = K(), c = function (h) { return k.rgb(h); }, dim = function (h, f) { return c(h).map(function (v) { return v * f; }); }, on = Math.min(1, light);
    var C = { wall: c("#375489"), roof: c("#4a7db6"), low: c("#416aa2"), foyer: c("#ffdca6"), ice: dim("#e9f8ff", 0.76 + 0.24 * on), seat: c("#274a86"), back: c("#14244a"), line: dim("#a9e6ff", 0.6 + 0.4 * on), frame: dim("#bfeeff", 0.65 + 0.35 * on),
      rib: c("#9fc4ee").concat(0.34), sheet: null, glow: c("#6fc6ff").concat(0.16 + 0.3 * light), spill: 0.3 + 0.22 * light, lit: 0.35 + 0.65 * on, ball: c("#c9dcf6") };
    if (sport === "fotboll") { C.glow = c("#7fe6a0").concat(0.14 + 0.24 * light); C.line = dim("#c9ffd9", 0.6 + 0.4 * on); C.frame = dim("#c9ffd9", 0.6 + 0.4 * on); C.wall = c("#2f5f63"); C.roof = c("#4b8a86"); C.seat = c("#2a5a6e"); C.grass = c("#2c6a52"); }
    C.line.push(1); C.frame.push(1); if (night) C.glow[3] *= 0.8; return C;
  }

  /* ---------- the shaders ---------- */
  // u_k = growth, metres for one pixel, snow (0-1), night (0-1). All lines are drawn in metres with soft edges; a pattern that gets
  // smaller than about three pixels fades to its middle colour, so nothing flickers far away.
  var VS = "#version 300 es\nprecision highp float;layout(location=0) in vec3 a_p;layout(location=1) in vec3 a_n;layout(location=2) in vec4 a_c;layout(location=3) in vec4 a_t;" +
    "uniform mat4 u_m;uniform vec3 u_sun,u_amb,u_dir,u_ink;uniform vec4 u_k;uniform float u_up;out vec4 v_c;out vec3 v_b;out vec3 v_t;out vec2 v_w;flat out int v_m;" +
    "void main(){vec3 p=a_p,n=a_n;v_m=int(a_t.z+.5);if(v_m==6||v_m==11){p.xy+=n.xy*2.*a_t.x*max(a_t.y,u_k.y*a_t.w);n=vec3(0,0,1);}float l=max(length(n),.01);n/=l;" +
    "vec3 lit=pow(u_amb+u_dir*max(dot(n,u_sun),0.),vec3(1./2.2));v_b=(.42+.58*lit)*mix(.92,1.04,smoothstep(0.,14.,p.z));v_c=a_c;v_t=vec3(a_t.xy,a_t.w);v_w=vec2(smoothstep(.55,.8,n.z),p.z);gl_Position=u_m*vec4(p.xy,p.z*u_k.x+u_up,1.);}";
  var FS = "#version 300 es\nprecision highp float;in vec4 v_c;in vec3 v_b;in vec3 v_t;in vec2 v_w;flat in int v_m;uniform vec3 u_ink,u_white;uniform vec4 u_k;out vec4 o;" +
    "float ln(float d,float w,float f){return (1.-smoothstep(max(0.,w-f),w+f,abs(d)))*min(1.,w/f+.15);}" +                                    // a line of half width w
    "float rep(float x,float p){return (fract(x/p+.5)-.5)*p;}float far(float f,float p){return smoothstep(.28,.5,f/p);}" +                     // distance to the next line of a row; 1 = too small to see
    "float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}" +
    "vec3 rink(vec2 q,float f,float kind){vec2 a=abs(q);float s=length(q*vec2(.5,1.));vec3 red=vec3(.93,.23,.33),blu=vec3(.16,.42,.92),c=v_c.rgb*(1.-.15*smoothstep(4.,26.,s));vec2 g=vec2((fract(q.x/12.+.5)-.5)*12.,abs(q.y)-6.5);c+=vec3(.1,.12,.13)*exp(-dot(g,g)*.09)*step(a.x,29.);" +
      "float cr=length(vec2(a.x-20.,a.y-7.)),l;f=max(f,.02);" +
      "c=mix(c,vec3(.55,.8,1.),(1.-smoothstep(1.7-f,1.7+f,length(vec2(a.x-26.,a.y))))*step(a.x,26.)*.8);" +
      "l=max(ln(cr-4.5,.16,f),ln(a.x-26.,.14,f));c=mix(c,red,l*.85);c=mix(c,red,(1.-smoothstep(.55-f,.55+f,cr))*.9);" +
      "c=mix(c,blu,max(ln(a.x-8.6,.42,f),ln(length(q)-4.5,.18,f)));c=mix(c,red,ln(a.x,.42,f));c=mix(c,blu,(1.-smoothstep(.5-f,.5+f,length(q))));return c;}" +
    "void main(){vec3 c=v_c.rgb;float e=v_c.a,s=v_t.x,t=v_t.y,x=v_t.z;vec3 L=v_b,ink=mix(vec3(1),vec3(.62,.66,.8),u_k.w);float a=1.;" +
    "if(v_m==1){float f=fwidth(s)+1e-4,g=fwidth(t)+1e-4,w=far(f,3.),b0=x*.46,b1=x*.7;c*=1.-.1*ln(rep(s,3.),.07,f)*(1.-w);" +
      "float in_=smoothstep(b0-g,b0+g,t)*(1.-smoothstep(b1-g,b1+g,t)),pane=1.-ln(rep(s,3.),.16,f)*(1.-w),on=mix(step(.16,h2(vec2(floor(s/3.+.5),7.))),.84,w);" +
      "vec3 d=c*L*ink;d+=vec3(.1,.28,.46)*e*(1.-smoothstep(0.,6.,t))*.9;d=mix(d,mix(vec3(.1,.16,.3),vec3(.8,.94,1.)*(.35+.65*e)*(.86+.2*h2(vec2(floor(s/3.+.5),3.))*(1.-w)),on*pane),in_);d*=mix(.7,1.,smoothstep(0.,1.1,t));o=vec4(d,1);return;}" +
    "if(v_m==2){float f=fwidth(s)+1e-4,w=far(f,2.6);c*=1.-.13*ln(rep(s,2.6),.09,f)*(1.-w);c=mix(c,u_white,u_k.z*.82*v_w.x);ink=mix(ink,vec3(1.03,1.,.94),u_k.z*v_w.x);}" +
    "if(v_m==3&&x>.5){vec2 q=vec2(s,t),a=abs(q);float f=length(vec2(fwidth(s),fwidth(t)))*.6+1e-4,i=step(a.x,52.5)*step(a.y,34.),l=max(max(ln(a.x-52.3,.3,f)*step(a.y,34.),ln(a.y-33.8,.3,f)*step(a.x,52.5)),max(ln(q.x,.25,f)*i,ln(length(q)-9.15,.25,f)));" +
      "l=max(l,max(ln(a.x-36.,.25,f)*step(a.y,20.2),ln(a.y-20.2,.25,f)*step(36.,a.x)*i));l=max(l,max(ln(a.x-47.,.25,f)*step(a.y,9.2),ln(a.y-9.2,.25,f)*step(47.,a.x)*i));" +
      "c=mix(vec3(.17,.52,.29),vec3(.22,.6,.33),smoothstep(-f,f,rep(q.x,26.25)));c=mix(vec3(.13,.3,.24),c,i);o=vec4(mix(c,vec3(.95,1.,.95),l*.9)*e,1);return;}" +
    "if(v_m==3){vec2 q=vec2(s,t),d=abs(q)-vec2(30.,15.)+8.;float r=length(max(d,0.))+min(max(d.x,d.y),0.)-8.,f=fwidth(r)+1e-4;" +
      "vec3 fl=vec3(.09,.15,.3);c=rink(q,length(vec2(fwidth(s),fwidth(t)))*.6,x)*e;c=mix(c,vec3(.97,.99,1.),smoothstep(-f,f,r));c=mix(c,vec3(.2,.5,.95),smoothstep(.5-f,.5+f,r));c=mix(c,fl,smoothstep(.95-f,.95+f,r));o=vec4(c,1);return;}" +
    "if(v_m==4){float f=fwidth(t)+1e-4,g=fwidth(s)+1e-4,w=far(f,1.5);float r=floor(t/1.5),q=floor(s/1.1);c*=.82+.5*(1.-smoothstep(0.,16.,t));c=mix(c,c*1.9,ln(rep(t,1.5),.16,f)*(1.-w)*.55);" +
      "c=mix(c,vec3(.5,.66,.9),ln(rep(s+6.,12.),.45,g)*(1.-far(g,12.))*.5);float z=h2(vec2(r,q)),u=(1.-far(g,1.1))*(1.-w);c=mix(c,mix(vec3(1.,.9,.7),vec3(.75,.9,1.),fract(z*17.)),step(1.-x,z)*u*.85);o=vec4(c*mix(1.,.8,u_k.w),1);return;}" +
    "if(v_m==5){float f=fwidth(s)+1e-4,g=fwidth(t)+1e-4,w=far(f,2.4);c*=mix(1.12,.72,smoothstep(0.,1.,t/max(x,1.)));vec3 fr=vec3(.16,.2,.36);" +
      "c=mix(c,fr,max(ln(rep(s,2.4),.13,f)*(1.-w),ln(rep(t-.2,3.9),.16,g))*.85);c=mix(c,fr,smoothstep(x-1.-g,x-1.+g,t));o=vec4(c*(.45+.55*e),1);return;}" +
    "if(v_m==6){o=vec4(c*e,1);return;}" +
    "if(v_m==7){o=vec4(mix(vec3(.24,.42,.66),c,smoothstep(0.,.9,t)),1);return;}" +
    "if(v_m==8){float k=smoothstep(.0,1.,fract((s*.8+t)/23.)),z=x*(.55+.45*smoothstep(.62,.7,k)*(1.-smoothstep(.86,.94,k)));o=vec4(c,1.)*z;return;}" +
    "if(v_m==9){a=x*x*2.2;o=vec4(c*a,a*.25);return;}" +
    "if(v_m==11){o=vec4(c,1.)*e;return;}" +
    "o=vec4(c*L*ink+c*e,1);}";
  // the opening: the same place, but its pixels are as far away as can be, so the inside can be drawn there
  var FSH = "#version 300 es\nprecision highp float;in vec4 v_c;out vec4 o;void main(){o=vec4(v_c.rgb,1);gl_FragDepth=1.;}";

  /* ---------- what one arena looks like: measured by hand, or made from its outline ---------- */
  function hash(t) { var h = 7, i; for (i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return (h % 997) / 997; }
  function turned(r, c, a) { var s = Math.sin(a), k = Math.cos(a); return r.map(function (p) { var x = p[0] - c[0], y = p[1] - c[1]; return [x * k + y * s, -x * s + y * k]; }); }
  function back(p, c, a) { var s = Math.sin(a), k = Math.cos(a); return [c[0] + p[0] * k - p[1] * s, c[1] + p[0] * s + p[1] * k]; }
  function span(r) { var b = [1e9, -1e9, 1e9, -1e9]; r.forEach(function (p) { b[0] = Math.min(b[0], p[0]); b[1] = Math.max(b[1], p[0]); b[2] = Math.min(b[2], p[1]); b[3] = Math.max(b[3], p[1]); }); return b; }
  function frame(r) {   // the smallest rectangle round a ring -> its middle and the direction of its long side
    var b = null; r.forEach(function (p, i) { var q = r[(i + 1) % r.length], a = Math.atan2(q[1] - p[1], q[0] - p[0]), e = span(turned(r, [0, 0], a)), m = (e[1] - e[0]) * (e[3] - e[2]); if (!b || m < b.m - 1) b = { m: m, a: a, e: e }; });
    var c = back([(b.e[0] + b.e[1]) / 2, (b.e[2] + b.e[3]) / 2], [0, 0], b.a); return { c: c, a: b.e[1] - b.e[0] >= b.e[3] - b.e[2] ? b.a : b.a + Math.PI / 2 };
  }
  function holds(r, u, v, hu, hv) {   // is the whole rectangle inside the ring?
    for (var i = -2; i <= 2; i++) { var x = u + hu * i / 2, y = v + hv * i / 2; if (!inside([x, v - hv], r) || !inside([x, v + hv], r) || !inside([u - hu, y], r) || !inside([u + hu, y], r)) return false; }
    return !r.some(function (p) { return Math.abs(p[0] - u) < hu && Math.abs(p[1] - v) < hv; });
  }
  // the biggest opening (half sizes L, B; mu, mv = how much roof stays round it) that fits -> { u, v, k, t: 1 = across }
  function place(r, L, B, mu, mv, small) {
    var e = span(r), c = [(e[0] + e[1]) / 2, (e[2] + e[3]) / 2];
    for (var k = 1; k > small; k -= 0.06) { var best = null; for (var t = 0; t < 2 && !best; t++) {
      var a = L * k + mu, b = B * k + mv, hu = t ? b : a, hv = t ? a : b; if (2 * hu > e[1] - e[0] || 2 * hv > e[3] - e[2]) continue;
      var nu = Math.floor((e[1] - e[0] - 2 * hu) / 6), nv = Math.floor((e[3] - e[2] - 2 * hv) / 6);
      for (var i = -nu; i <= nu; i++) for (var j = -nv; j <= nv; j++) { var d = i * i + j * j; if ((!best || d < best.d) && holds(r, c[0] + i * 3, c[1] + j * 3, hu, hv)) best = { u: c[0] + i * 3, v: c[1] + j * 3, k: k, t: t, d: d }; }
    } if (best) return best; }
    return null;
  }
  function flatRoof(h) { return { ax: 1, q: [], z: function () { return h; }, n: function () { return [0, 0, 1]; } }; }
  function rectOf(h) { return [[-h[0], -h[1]], [h[0], -h[1]], [h[0], h[1]], [-h[0], h[1]]]; }
  function made(a, ring) {   // from the outline alone: a = { id, s: sport, r: roof word of OpenStreetMap, h: height }
    var A = Math.abs(area(ring)), ball = a.s === "fotboll"; if (A < 900 || A > 45000 || a.b === 0) return null;
    var f = frame(ring), r = clean(turned(ring, f.c, f.a)), big = !ball && A > 5600 && a.r !== "g", m = big ? [7, 8] : ball ? [7, 7] : [3.2, 4.6], P = ball ? place(r, 55, 36.5, m[0], m[1], 0.3) : (big && place(r, 33, 23, m[0], m[1], 0.75)) || null;
    if (!P && !ball) { big = false; m = [3.2, 4.6]; P = place(r, 28.5, 13.6, m[0], m[1], 0.34); }
    var c = P ? back([P.u, P.v], f.c, f.a) : f.c, turn = f.a + (P && P.t ? Math.PI / 2 : 0), S = { c: c, a: turn, ring: clean(turned(ring, c, turn)), ball: ball, blocks: [], spill: 4 }, k = P ? P.k : 1;
    var far = function (s) { for (var d = 2; d < 120; d += 0.5) if (!inside([0, s * d], S.ring)) return d; return 120; }, w1 = far(1), w2 = far(-1), w = (w1 + w2) / 2, mid = (w1 - w2) / 2;
    var rise = Math.max(2.5, Math.min(6.5, w * 0.25)), lo = ball ? 6.5 : a.h ? Math.max(4.5, a.h - rise) : 6.8 + Math.min(6, A / 2600);
    if (ball || big || a.r === "f") S.roof = flatRoof(lo);
    else { var R = a.r === "g" || (!a.r && hash(a.id) > 0.6) ? gable(lo, lo + rise, w) : vault(lo, lo + rise, w); S.roof = Math.abs(mid) < 0.3 ? R : { ax: 1, q: R.q.map(function (q) { return q + mid; }), z: function (p) { return R.z([p[0], p[1] - mid]); }, n: function (p, q) { return R.n([p[0], p[1] - mid], q - mid); } }; }
    if (!P) return S;
    S.k = k * (ball ? 1 : big ? 0.97 : 0.92); S.hole = ball ? [55 * k, 36.5 * k] : big ? [33 * k, 23 * k] : [28.5 * k, 13.6 * k]; S.bar = ball ? 0 : big ? 5 : 4; S.zi = ball ? 0.4 : lo * 0.52; S.zs = ball ? 4.5 : big ? lo * 0.9 : S.zi + 1.7; S.box = [S.hole[0] + m[0] * 0.75, S.hole[1] + m[1] * 0.75];
    if (big) { var half = [S.hole[0] + m[0] - 1, S.hole[1] + m[1] - 1.5]; S.up = { half: half, lo: lo, roof: vault(lo + 2.4, lo + 5, half[1]) }; }   // a flat hall with a raised, curved middle
    return S;
  }
  function byHand(h) {
    var R = h.roof, S = { c: h.c, a: h.turn * RAD, ring: clean(h.ring), roof: R.k === "line" ? line(R.ax, R.p) : gable(R.lo, R.top, R.w), blocks: h.blocks || [], spill: 5, clip: h.clip, ball: !!h.ball };
    ["hole", "box", "k", "zi", "zs", "bar"].forEach(function (x) { S[x] = h[x]; }); return S;
  }
  function metres(a) { var k = K(), x0 = k.mx(a.lng), y0 = k.my(a.lat), C = k.CIRC * Math.cos(a.lat * RAD); return function (p) { return [(k.mx(p[0]) - x0) * C, -(k.my(p[1]) - y0) * C]; }; }
  function spec(a) {   // one time for each arena; null = nothing to draw
    if (a.id in cache) return cache[a.id]; var h = models && models[a.id]; if (!models) return null;
    try { var S = h ? byHand(h) : a.r === "d" && a.g ? ballOf(a) : a.g && a.g[0] ? made(a, clean(a.g[0].map(metres(a)))) : null; if (S) S.id = a.id; cache[a.id] = S; } catch (e) { stats.err = String(e && e.message || e); cache[a.id] = null; } return cache[a.id];
  }
  function ballOf(a) { var r = clean(a.g[0].map(metres(a))), e = span(r), R = (e[1] - e[0] + e[3] - e[2]) / 4; return { c: [(e[0] + e[1]) / 2, (e[2] + e[3]) / 2], a: 0, ring: turned(r, [(e[0] + e[1]) / 2, (e[2] + e[3]) / 2], 0), globe: [R, (a.h || 2 * R) - R], blocks: [] }; }
  function globe(M, R, z0, C) {   // a white ball (one arena in Sweden is one)
    var n = 32, m = 14, at = function (i, j) { var t = Math.PI * (0.02 + 0.98 * j / m) * 0.84, f = 2 * Math.PI * i / n, q = [Math.sin(t) * Math.cos(f), Math.sin(t) * Math.sin(f), Math.cos(t)]; return q; };
    for (var j = 0; j < m; j++) for (var i = 0; i < n; i++) { var q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; [0, 2, 1, 0, 3, 2].forEach(function (x) { var v = q[x], t = Math.max(0.05, z0 + R * v[2]); M.put("body", [R * v[0], R * v[1], t], v, C.ball, 0.12, (i + (x === 1 || x === 2 ? 1 : 0)) * 2.6, 0, MAT.roof, 0); }); }
  }
  function draw(M, S, C) {
    M.at = { x: S.c[0] + (S.dx || 0), y: S.c[1] + (S.dy || 0), c: Math.cos(S.a), s: Math.sin(S.a) }; ground(M, S.ring, C.glow, S.globe ? 20 : 15, K().SHADE, S.globe ? 24 : 14);
    if (S.globe) { globe(M, S.globe[0], S.globe[1], C); return; }
    var low = S.roof.z([0, 0]) < 2, c = low ? C.grass : C.roof; walls(M, S.ring, S.roof, low ? c : C.wall, low ? 0 : C.lit, low ? MAT.plain : MAT.wall, 0, C.line, low ? 0.4 : 0.7); roof(M, S.ring, S.roof, c, 0, S.up ? S.up.half : S.hole);
    if (S.up) { var r = rectOf(S.up.half); walls(M, r, S.up.roof, C.wall, C.lit, MAT.wall, S.up.lo, C.line, 0.6); roof(M, r, S.up.roof, C.roof, 0, S.hole); }
    S.blocks.forEach(function (b) { block(M, b, C); });
    if (S.hole) room(M, S.up ? Object.assign({}, S, { roof: S.up.roof }) : S, C);
  }

  /* ---------- which arenas, and how much light ---------- */
  function lights() {   // arena id -> 0.8 this week, 1 today, 1.15 now
    var o = {}; try { var M = W.ARENAPIN._matches(), now = Date.now(); Object.keys(M).forEach(function (id) { var s = W.ARENAPIN._state(M[id].matches[0], now); o[id] = s === "live" ? 1.15 : s === "week" ? 0.85 : 1; }); } catch (e) {} return o;
  }
  function list() { try { return W.BARS.arenas(); } catch (e) { return []; } }
  function inView(m) {
    var b = m.getBounds(), c = m.getCenter(), y = (b.getNorth() - b.getSouth()) * 0.2 + 0.002, x = (b.getEast() - b.getWest()) * 0.2 + 0.004, d = function (a) { return Math.pow(a.lat - c.lat, 2) + Math.pow((a.lng - c.lng) * 0.5, 2); };
    return list().filter(function (a) { return a.lat > b.getSouth() - y && a.lat < b.getNorth() + y && a.lng > b.getWest() - x && a.lng < b.getEast() + x && spec(a); }).sort(function (p, q) { return d(p) - d(q); }).slice(0, 6);
  }
  var ORDER = ["halo", "shade", "body", "hole", "room", "sheet"];
  function make(as, on, night) {   // all arenas of the view in one buffer, metres from the first one
    var k = K(), O = [k.mx(as[0].lng), k.my(as[0].lat)], C = k.CIRC * Math.cos(as[0].lat * RAD), M = new Mesh(), t = W.performance.now();
    as.forEach(function (a) { var S = spec(a), l = on[a.id] || 0.72; S.dx = (k.mx(a.lng) - O[0]) * C; S.dy = -(k.my(a.lat) - O[1]) * C; S.crowd = l >= 1 ? 0.42 : 0; draw(M, S, colours(l, night, a.s)); });
    var p = pack(ORDER.map(function (x) { return M.l[x]; })); stats.n = as.length; stats.tri = Math.round(p.n / 3); stats.kb = Math.round(p.n * 36 / 102.4) / 10; stats.ms = Math.round((W.performance.now() - t) * 10) / 10; return { O: O, C: C, data: p.data, at: p.at, ids: as.map(function (a) { return a.id; }), ll: [as[0].lng, as[0].lat], fresh: true };
  }

  /* ---------- the layer ---------- */
  function setup(gl) {
    var g = { gl: gl, x: K().program(gl, VS, FS), h: K().program(gl, VS, FSH), buf: gl.createBuffer(), vao: gl.createVertexArray() }; gl.bindVertexArray(g.vao); gl.bindBuffer(gl.ARRAY_BUFFER, g.buf);
    [[3, gl.FLOAT, false, 0], [3, gl.BYTE, true, 12], [4, gl.UNSIGNED_BYTE, true, 16], [4, gl.FLOAT, false, 20]].forEach(function (a, i) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, a[0], a[1], a[2], 36, a[3]); }); gl.bindVertexArray(null); return g;
  }
  // The base map lifts its ground (terrain) below zoom 14: without this the halls of a town 170 m over the sea stand under the ground there
  // (seen on the real map on 2 Jan 2027: at zoom 13.6 only the highest roof came out).
  function lift(m, ll) { try { return (m.queryTerrainElevation && m.queryTerrainElevation(ll)) || 0; } catch (e) { return 0; } }
  function render(gl, Mx) {
    var k = K(), m = k.map(), z = m ? m.getZoom() : 0; if (!geo || z <= Z0) return;
    if (!G || G.gl !== gl) { try { G = setup(gl); geo.fresh = true; } catch (e) { fail(e); return; } }
    if (geo.fresh) { gl.bindBuffer(gl.ARRAY_BUFFER, G.buf); gl.bufferData(gl.ARRAY_BUFFER, geo.data, gl.STATIC_DRAW); geo.fresh = false; }
    var l = k.look(k.season()), t = Math.min(1, (z - Z0) / (Z1 - Z0)), M = k.local(Mx, geo.O, geo.C), px = geo.C / (512 * Math.pow(2, z)), A = geo.at, up = lift(m, geo.ll);
    var use = function (x) { var u = x.u; gl.useProgram(x.p); gl.uniformMatrix4fv(u.u_m, false, M); gl.uniform4f(u.u_k, t * t * (3 - 2 * t), px, l.snow ? 1 : 0, l.night ? 1 : 0); gl.uniform1f(u.u_up, up); gl.uniform3fv(u.u_sun, k.SUN); gl.uniform3fv(u.u_amb, l.light[0]); gl.uniform3fv(u.u_dir, l.light[1]); if (u.u_white) gl.uniform3fv(u.u_white, l.white); };
    var go = function (i) { if (A[i][1]) gl.drawArrays(gl.TRIANGLES, A[i][0], A[i][1]); };
    gl.disable(gl.CULL_FACE); gl.bindVertexArray(G.vao); use(G.x); gl.depthMask(false); go(0); go(1); gl.depthMask(true); go(2);
    if (A[3][1]) { use(G.h); go(3); use(G.x); go(4); gl.depthMask(false); go(5); gl.depthMask(true); } gl.bindVertexArray(null);
  }
  function free() { var g = G; G = null; if (!g || g.gl.isContextLost()) return; g.gl.deleteVertexArray(g.vao); g.gl.deleteBuffer(g.buf); [g.x, g.h].forEach(function (x) { g.gl.deleteProgram(x.p); }); }
  function fail(e) { stats.err = String(e && e.message || e); geo = null; cache = {}; models = {}; stats.bad = true; try { W.console.warn("pn arena3d", stats.err); W.MAP3D._sync(); } catch (x) {} }   // the plain houses come back

  /* ---------- life ---------- */
  function able() { return !off() && !stats.bad && !!K(); }
  function load() {
    if (!askP) askP = W.fetch("./arena-models.json").then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { models = (j && j.halls) || {}; }).catch(function () { models = {}; }).then(function () { cache = {}; update(); try { W.MAP3D._sync(); } catch (e) {} });   // the houses under the arenas step aside
  }
  function ground0(a) { var S = spec(a), k = K(), x0 = k.mx(a.lng), y0 = k.my(a.lat), C = k.CIRC * Math.cos(a.lat * RAD); return function (r) { return r.map(function (p) { var q = back(p, S.c, S.a), x = x0 + q[0] / C, y = y0 - q[1] / C; return [(x - 0.5) * 360, (2 * Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) - Math.PI / 2) / RAD]; }); }; }   // frame -> [lng, lat]
  // thin bands across a ring, m metres inside its walls. Each house of the base map that they touch goes away: there can be two under one hall (Orsa)
  function bands(r, m) {
    var e = span(r), h = e[3] - e[2] - 2 * m, n = Math.max(1, Math.round(h / 8)), o = [], i, x, y, a; for (i = 0; i < n; i++) for (y = e[2] + m + h * (i + 0.5) / n, a = null, x = Math.ceil(e[0]); x <= e[1] + 1; x++) {
      if (inside([x, y], r) && edge([x, y], r) >= m) { if (a === null) a = x; } else if (a !== null) { if (x - a > 2) o.push([[a, y - 0.3], [x - 1, y - 0.3], [x - 1, y + 0.3], [a, y + 0.3]]); a = null; } } return o;
  }
  function clips(as) { return { type: "FeatureCollection", features: [].concat.apply([], as.map(function (a) { var S = spec(a), f = ground0(a), r = S.globe ? [] : bands(S.ring, 3.5); S.blocks.forEach(function (b) { r = r.concat(bands(clean(b.r), 1.5)); }); return r.concat(S.clip || []).map(function (q) { var l = f(q); return { type: "Feature", properties: { id: a.id }, geometry: { type: "Polygon", coordinates: [l.concat([l[0]])] } }; }); })) }; }
  var sig = "";
  function update() {
    var k = K(), m = k && k.map(); if (!m || !m.style) return;
    if (hooked !== m) { hooked = m; var mv = 0; m.on("style.load", function () { sig = ""; W.setTimeout(update, 300); }); m.on("moveend", update); m.on("move", function () { var t = Date.now(); if (t - mv > 400) { mv = t; update(); } }); m.on("webglcontextrestored", function () { G = null; if (geo) geo.fresh = true; }); }
    if (!able()) { [ID, CLIP].forEach(function (i) { try { if (m.getLayer(i)) m.removeLayer(i); } catch (e) {} }); geo = null; sig = ""; return; }
    if (m.getZoom() < Z0 - 0.5) return; if (!models) { load(); return; } if (!m.isStyleLoaded || !m.style._loaded) return;
    var as = inView(m), on = lights(), night = !!k.look(k.season()).night, s = as.map(function (a) { return a.id + (on[a.id] || ""); }).join() + night; if (!as.length) return;
    try {
      if (s !== sig || !geo) { geo = make(as, on, night); sig = s; clip(m, as); }
      if (!m.getLayer(ID)) { var l = { id: ID, type: "custom", renderingMode: "3d", render: render, onRemove: free }; if (k.std(m)) { l.slot = "middle"; m.addLayer(l); } else m.addLayer(l, k.before(m)); clip(m, as); }
      m.triggerRepaint();
    } catch (e) { fail(e); }
  }
  // the houses and landmarks of the base map under a hall. Slot "top": a clip layer takes away only what lies below it in the style
  function clip(m, as) {
    try {
      if (!K().std(m)) return; var d = clips(as), src = m.getSource(CLIP); if (src) src.setData(d); else m.addSource(CLIP, { type: "geojson", data: d });
      if (!m.getLayer(CLIP)) m.addLayer({ id: CLIP, type: "clip", source: CLIP, slot: "top", minzoom: Z0, layout: { "clip-layer-types": ["model"], "clip-layer-scope": ["basemap"] } });
    } catch (e) { stats.clip = String(e && e.message || e); }
  }
  // does this point [lng, lat] lie in an arena that is drawn here? (js/landmarks3d.js owns() asks: then our plain house steps aside)
  var rows = null;   // 0.01 degrees of latitude -> the arenas there: about 6000 houses ask at each rebuild
  function row(lat) { var l = list(); if (!rows || rows.n !== l.length) { rows = { n: l.length }; l.forEach(function (a) { var y = Math.floor(a.lat * 100); [y - 1, y, y + 1].forEach(function (k) { (rows[k] = rows[k] || []).push(a); }); }); } return rows[Math.floor(lat * 100)] || []; }
  function mid(r) { var x = 0, y = 0; r.forEach(function (p) { x += p[0] / r.length; y += p[1] / r.length; }); return [x, y]; }
  // c = the middle of the corners of a house. The middle of a curved front or of an L lies beside the house: so the hull of a part counts too
  function owns(c) {
    if (!models || !able()) return false; return row(c[1]).some(function (a) { if (Math.abs(a.lat - c[1]) > 0.0015 || Math.abs(a.lng - c[0]) > 0.003) return false; var S = spec(a); if (!S) return false; var p = turned([metres(a)(c)], S.c, S.a)[0]; return inside(p, S.ring) || edge(p, S.ring) < 1.5 || S.blocks.some(function (b) { return inside(p, b.hull || (b.hull = hull(b.r))); }) || (inside(p, S.hull || (S.hull = hull(S.ring))) && Math.hypot(p[0] - mid(S.ring)[0], p[1] - mid(S.ring)[1]) < 9); });
  }
  // the arena under a place on the screen: its outline on the ground and the same outline at the height of the roof
  function at(m, p) {
    if (!geo || !m.getLayer(ID) || m.getZoom() < Z1) return null; var hit = null;
    list().filter(function (a) { return geo.ids.indexOf(a.id) >= 0; }).forEach(function (a) { var S = spec(a), f = ground0(a), pts = [], top = S.globe ? S.globe[0] + S.globe[1] : S.roof.z([0, 0]); S.blocks.map(function (b) { return [b.r, b.h]; }).concat([[S.ring, top]]).forEach(function (r) { f(r[0]).forEach(function (q) { [0, r[1]].forEach(function (z) { var s = m.project(q, z); pts.push([s.x, s.y]); }); }); }); if (inside([p.x, p.y], hull(pts))) hit = a.id; }); return hit;
  }
  // the ground point that lies right behind the highest edge of a hall on the screen: there the sign of js/arenapin.js stands, never on the ice
  function top(a) {
    var k = K(), m = k && k.map(), S = m && able() && models ? spec(a) : null; if (!S || !m.getLayer(ID) || m.getZoom() < 13) return null;
    var f = ground0(a), y = 1e9, px = function (r, z) { return f(r).map(function (q, n) { var s = m.project(q, z || S.roof.z(r[n])); return [s.x, s.y]; }); }, P = px(S.ring, S.globe ? S.globe[0] + S.globe[1] : 0), b = span(P), x = (b[0] + b[1]) / 2;
    [P].concat(S.blocks.map(function (k2) { return px(k2.r, k2.h); })).forEach(function (r) { r.forEach(function (p, i) { var q = r[(i + 1) % r.length]; if ((p[0] <= x) !== (q[0] <= x)) y = Math.min(y, p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0])); }); });
    if (S.globe) y = b[2]; if (!(y < 1e9)) return null; var l = m.unproject([x, y]); return isFinite(l.lat) && Math.abs(l.lat - a.lat) < 0.01 ? [l.lat, l.lng] : null;
  }
  W.ARENA3D = {
    init: function (api) { if (map || !api || !api.map) return; map = api.map; var n = 0, t = W.setInterval(function () { update(); var m = K() && K().map(); if ((m && m.getLayer(ID)) || ++n > 170) W.clearInterval(t); }, 700); W.document.addEventListener("basemap:change", function () { W.setTimeout(update, 50); }); try { W.BARS.onArenas(function () { cache = {}; update(); if (models) W.MAP3D._sync(); }); } catch (e) {} },
    onPoll: function () { update(); },
    draws: function (id) { if (!models || !able()) return false; var a = list().filter(function (x) { return x.id === id; })[0]; return !!(a && spec(a)); },
    owns: owns, at: at, top: top, update: update, _spec: function (a, j) { if (j) { models = j; cache = {}; } return spec(a); }, _make: make, _state: function () { return Object.assign({ on: !!geo, ids: geo ? geo.ids : [] }, stats); }, _geo: { ears: ears, cut: cut, clean: clean, area: area, inside: inside, edge: edge, frame: frame, place: place, hull: hull }, _mesh: Mesh, _draw: draw, _colours: colours, MAT: MAT
  };
  if (W.PN && W.PN.mod) W.PN.mod("ARENA3D");
})();
