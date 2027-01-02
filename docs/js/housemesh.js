/* PintsNow — HOUSEMESH: the triangles of the houses. window.HOUSEMESH (or self in a worker), used by js/houses-gl.js.
   Owner 2 Jan 2027: "make sure that how we make these buildings are the correct way with both of these types of files now" and "I want
   everything to look really good". Mapbox's own layer puts a roof of 3.5 m on every outline. Here each house gets its real one: the height of
   the walls, the ridge, the kind (gable, hip, half hip, shed, mansard, pyramid, flat), the direction, and one roof for each wing (f.x of
   js/housetiles.js, measured with laser; a guess where there was no laser). No WebGL, no document: it runs in node and in a worker.
   build(list, skin, o) -> { n, buf }: triangles without an index list, 24 bytes for a corner:
     0 Int16 x, y, z   1/16 m from o (east, north, up)      6 Int16 part   0 wall, 1 roof, 2 stone foot, 3 wall without windows, 4 chimney, boards
     8 Int8 normal * 127, 0      12 Uint16 u, v   windows along the wall * 256, floors * 256 (only part 0)
     16 Uint8 r, g, b, shade     20 Uint8 seed, lit, glow, kind (lamp + 16 for a bar house)
   list = [{ f, bar: 0-4, part: ring }], nearest to o first. part = only that piece of the house f (a bar in a big house), as a coat COAT outside.
   skin(f, o.skin) -> { wall, roof, foot, trim: [r, g, b], lamp: 0-3, lit: 0-1, glow: 0-1 }.
   o = { lng, lat, near: metres with all details (foot, boards at the roof, chimney), skin } . */
(function () {
  "use strict";
  var W = typeof window === "undefined" ? self : window, RAD = Math.PI / 180, CIRC = 40075016.69, KY = 110540, BYTES = 24, COAT = 0.12;
  var HIP = [1, 0.7, 1.4, 1.9], MANS = [[0.62, 0.35], [0.5, 0.25], [0.75, 0.35], [0.75, 0.48]];
  var B = { n: 0, cap: 0, buf: null, i16: null, u16: null, i8: null, u8: null }, clip = null, push = 0, exact = false;
  function room(k) {
    if (B.n + k <= B.cap) return; var old = B.u8, c = Math.max(4096, B.cap * 2, B.n + k), b = new ArrayBuffer(c * BYTES); B.cap = c; B.buf = b; B.i16 = new Int16Array(b); B.u16 = new Uint16Array(b); B.i8 = new Int8Array(b); B.u8 = new Uint8Array(b); if (old) B.u8.set(old.subarray(0, B.n * BYTES));
  }
  function q16(v) { v = Math.round(v * 16); return v > 32767 ? 32767 : v < -32767 ? -32767 : v; }
  // one corner: p = [x, y, z, u, v, shade]; m = the material of the face
  function put(p, n, m) {
    var i = B.n++, a = i * 12, b = i * 24; B.i16[a] = q16(p[0] + n[0] * push); B.i16[a + 1] = q16(p[1] + n[1] * push); B.i16[a + 2] = q16(p[2] + n[2] * push); B.i16[a + 3] = m.part;
    B.i8[b + 8] = n[0] * 127; B.i8[b + 9] = n[1] * 127; B.i8[b + 10] = n[2] * 127; B.i8[b + 11] = 0; B.u16[a + 6] = Math.min(65535, p[3] * 256); B.u16[a + 7] = Math.min(65535, p[4] * 256);
    B.u8[b + 16] = m.c[0]; B.u8[b + 17] = m.c[1]; B.u8[b + 18] = m.c[2]; B.u8[b + 19] = p[5]; B.u8[b + 20] = m.seed; B.u8[b + 21] = m.lit; B.u8[b + 22] = m.glow; B.u8[b + 23] = m.kind;
  }
  // The coat of a bar house lies COAT outside the house. Pushed only along its normal, two faces leave an open gap at the edge between them, and the
  // house below shows in it as a dark line. So a face of a coat also grows by the same distance in its own plane (the coat is closed then)
  function grow(P, n, e) {
    var k = P.length, N = P.map(function (a, i) { var b = P[(i + 1) % k], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], X = y * n[2] - z * n[1], Y = z * n[0] - x * n[2], Z = x * n[1] - y * n[0], l = Math.sqrt(X * X + Y * Y + Z * Z) || 1; return [X / l, Y / l, Z / l]; });
    return P.map(function (p, i) { var a = N[(i + k - 1) % k], b = N[i], q = e / Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2]); return [p[0] + (a[0] + b[0]) * q, p[1] + (a[1] + b[1]) * q, p[2] + (a[2] + b[2]) * q, p[3], p[4], p[5]]; });
  }
  // a flat face with 3 or more corners (convex, counter-clockwise from outside)
  function face(P, m) {
    var a = P[0], b = P[1], c = P[2], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]), i, t; if (l < 1e-6) return;
    n = [n[0] / l, n[1] / l, n[2] / l]; if (push === COAT && !exact) P = grow(P, n, COAT); if (!clip) { room((P.length - 2) * 3); for (i = 1; i + 1 < P.length; i++) { put(P[0], n, m); put(P[i], n, m); put(P[i + 1], n, m); } return; }
    for (t = 0; t < clip.length; t++) { var Q = cut(P, clip[t]); if (Q.length < 3) continue; Q = grow(Q, n, 0.09); room((Q.length - 2) * 3); for (i = 1; i + 1 < Q.length; i++) { put(Q[0], n, m); put(Q[i], n, m); put(Q[i + 1], n, m); } }
  }
  function cut(P, T) {   // the piece of a face above the triangle T (counter-clockwise, on the ground)
    for (var e = 0; e < 3 && P.length; e++) {
      var a = T[e], b = T[(e + 1) % 3], dx = b[0] - a[0], dy = b[1] - a[1], eps = 1e-4 * (Math.abs(dx) + Math.abs(dy)), O = [], i; for (i = 0; i < P.length; i++) { var p = P[i], q = P[(i + 1) % P.length], dp = dx * (p[1] - a[1]) - dy * (p[0] - a[0]) + eps, dq = dx * (q[1] - a[1]) - dy * (q[0] - a[0]) + eps; if (dp >= 0) O.push(p); if (dp >= 0 !== dq >= 0) { var k = dp / (dp - dq); O.push(p.map(function (v, j) { return v + (q[j] - v) * k; })); } } P = O;
    } return P;
  }

  /* ---------- an outline with holes -> triangles (ear clipping) ---------- */
  function area(r) { var s = 0, i, j; for (i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s / 2; }
  function cross(a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
  function bridge(r, holes) {   // each hole is joined to the outline with a double line
    r = r.slice(); holes.map(function (h) { return area(h) > 0 ? h.slice().reverse() : h.slice(); }).sort(function (a, b) { return Math.max.apply(0, b.map(function (p) { return p[0]; })) - Math.max.apply(0, a.map(function (p) { return p[0]; })); }).forEach(function (h) {
      var best = null, i, j, k; for (i = 0; i < h.length; i++) for (j = 0; j < r.length; j++) { var d = (h[i][0] - r[j][0]) * (h[i][0] - r[j][0]) + (h[i][1] - r[j][1]) * (h[i][1] - r[j][1]); if (best && d >= best[0]) continue; var ok = true; for (k = 0; k < r.length && ok; k++) { var a = r[k], b = r[(k + 1) % r.length]; if (a !== r[j] && b !== r[j] && cross(h[i], r[j], a) * cross(h[i], r[j], b) < 0 && cross(a, b, h[i]) * cross(a, b, r[j]) < 0) ok = false; } if (ok) best = [d, i, j]; }
      if (best) r = r.slice(0, best[2] + 1).concat(h.slice(best[1]), h.slice(0, best[1] + 1), r.slice(best[2]));
    }); return r;
  }
  function ears(r) {
    var V = r.map(function (p, i) { return i; }), T = [], guard = 0, i = 0; while (V.length > 3 && guard < V.length * 2) {
      var n = V.length, a = r[V[(i + n - 1) % n]], b = r[V[i % n]], c = r[V[(i + 1) % n]], ok = cross(a, b, c) > 1e-9, j; for (j = 0; j < n && ok; j++) { var p = r[V[j]]; if (p === a || p === b || p === c || (p[0] === a[0] && p[1] === a[1]) || (p[0] === c[0] && p[1] === c[1]) || (p[0] === b[0] && p[1] === b[1])) continue; if (cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0) ok = false; }
      if (ok || Math.abs(cross(a, b, c)) < 1e-9) { if (ok) T.push([a, b, c]); V.splice(i % n, 1); guard = 0; } else { i++; guard++; } i %= V.length;
    } if (V.length === 3 && cross(r[V[0]], r[V[1]], r[V[2]]) > 0) T.push([r[V[0]], r[V[1]], r[V[2]]]); return T;
  }

  function inside(p, r) { var c = false, i, j; for (i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; }

  /* ---------- the walls ---------- */
  function wall(a, b, z0, z1, m, s0, s1, u, v) { face([[a[0], a[1], z0, 0, 0, s0], [b[0], b[1], z0, u, 0, s0], [b[0], b[1], z1, u, v, s1], [a[0], a[1], z1, 0, v, s1]], m); }
  function walls(r, z0, z1, H, windows) {
    var i, n = r.length, v = Math.max(1, Math.round((z1 - z0) / 2.9)); for (i = 0; i < n; i++) { var a = r[i], b = r[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = windows && l > 2.4 ? Math.max(1, Math.round(l / H.unit)) : 0; if (l > 0.05) wall(a, b, z0, z1, u ? H.wall : H.blind, 176, 246, u, u ? v : 0); }
  }
  // an outline moved out by e metres (a hole: into the hole), with sharp corners
  function wide(r, e) { var n = r.length, N = r.map(function (a, i) { var b = r[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; }); return r.map(function (p, i) { var a = N[(i + n - 1) % n], b = N[i], q = e / Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + (a[0] + b[0]) * q, p[1] + (a[1] + b[1]) * q]; }); }
  function lid(r, holes, z, m, s) {
    if (push === COAT) { exact = true; r = wide(r, COAT); holes = holes.map(function (h) { return wide(h, COAT); }); }   // the top of a coat: its edge comes exactly to the walls of the coat
    ears(holes.length ? bridge(r, holes) : r).forEach(function (t) { face(t.map(function (p) { return [p[0], p[1], z, 0, 0, s]; }), m); }); exact = false;
  }

  /* ---------- the roof of one block. L(u, v) = place in metres; A, B = half length along u and v from the middle ---------- */
  function roof(b, H) {
    var A = (b.u1 - b.u0) / 2, D = (b.v1 - b.v0) / 2, cu = (b.u0 + b.u1) / 2, cv = (b.v0 + b.v1) / 2, k = b.k, along = k === 14 ? b.va < 2 : [1, 3, 5, 6, 9, 11].indexOf(k) >= 0 || (k === 13 && A >= D), a = along ? A : D, w = along ? D : A, t = b.t, e = k ? b.e : t, d = t - e, near = H.near, oe = near ? H.over : 0.12, og = near ? H.over * 0.8 : 0.1;
    var at = along ? function (l, x) { return H.at(cu + l, cv + x); } : function (l, x) { return H.at(cu - x, cv + l); };   // l along the ridge, x across; both frames counter-clockwise
    var P = function (l, x, z, s) { var q = at(l, x); return [q[0], q[1], z, 0, 0, s]; }, R = H.roof, G = H.blind, sl = d / w, dz = oe * sl, low = e - dz, sE = 214, sR = 255, lo = along ? [5, 3, 4, 7].indexOf(k) >= 0 : [7, 3, 4, 5].indexOf(k) >= 0, hi = along ? [6, 3, 4, 8].indexOf(k) >= 0 : [8, 3, 4, 6].indexOf(k) >= 0;
    var hid = function (l, x) { var s = along ? [cu + l, cv + x] : [cu - x, cv + l], i; for (i = 0; i < H.list.length; i++) { var q = H.list[i]; if (q !== b && s[0] > q.u0 - 0.1 && s[0] < q.u1 + 0.1 && s[1] > q.v0 - 0.1 && s[1] < q.v1 + 0.1 && q.t > e + 0.3) return true; } return false; };   // does this end stand inside an other wing?
    // no overhang where the house goes on (an other wing, a flat part): the roof would cut into it, and its white boards would lie on the other roof
    var free = function (l, x) { var n = 0; [-0.5, 0, 0.5].forEach(function (k) { var q = x ? at(k * a, x) : at(l, k * w); if (inside(q, H.ring)) n++; }); return n < 2; }, fe = [free(0, -w - 0.3), free(0, w + 0.3)], fl = [free(-a - 0.3, 0), free(a + 0.3, 0)], OE = function (i) { return fe[i] ? oe : 0.02; }, OG = function (i) { return fl[i] ? og : 0.02; };
    if (!(k < 3 || k === 9 || k === 10) && [fe[0], fe[1], fl[0], fl[1]].filter(Boolean).length < 3) { oe = og = 0.05; dz = oe * sl; low = e - dz; }
    if (e > H.e + 0.05) walls([H.at(b.u0, b.v0), H.at(b.u1, b.v0), H.at(b.u1, b.v1), H.at(b.u0, b.v1)], Math.min(H.e, e) - 0.3, e, H, e - H.e > 2.6 && H.wall.part === 0);
    if (!k) { face([P(-a, -w, e, 250), P(a, -w, e, 250), P(a, w, e, 250), P(-a, w, e, 250)], R); return; }
    if (k === 14) {   // one slope: across (va 0: high at +x, 1: high at -x), or the same along v
      var up = b.va === 0 || b.va === 3 ? 1 : -1, s2 = d / (2 * w), X = function (x) { return e + (up * x + w) * s2; };
      var e0 = -w - OE(0), e1 = w + OE(1), g0 = -a - OG(0), g1 = a + OG(1); face([P(g0, e0, X(e0), sR), P(g1, e0, X(e0), sR), P(g1, e1, X(e1), sR), P(g0, e1, X(e1), sR)], R); var hx = up * w; if (up > 0) face([P(a, hx, e, 200), P(-a, hx, e, 200), P(-a, hx, t, 246), P(a, hx, t, 246)], G); else face([P(-a, hx, e, 200), P(a, hx, e, 200), P(a, hx, t, 246), P(-a, hx, t, 246)], G);
      face(up > 0 ? [P(a, -w, e, 200), P(a, w, e, 200), P(a, w, t, 246)] : [P(a, -w, e, 200), P(a, w, e, 200), P(a, -w, t, 246)], G); face(up > 0 ? [P(-a, w, e, 200), P(-a, -w, e, 200), P(-a, w, t, 246)] : [P(-a, w, e, 200), P(-a, -w, e, 200), P(-a, -w, t, 246)], G); return;
    }
    if (k > 10 && k < 13) {   // mansard: steep below the knee, flat above
      var kn = MANS[b.va][0] * w, zk = t - MANS[b.va][1] * d, s3 = (zk - e) / (w - kn), x0 = w + Math.min(oe, 0.3), z0 = e - (x0 - w) * s3, l = a + og * 0.6;
      [-1, 1].forEach(function (s) {   // s = the side (x = s * ...); corners counter-clockwise from outside
        face([P(s * l, s * x0, z0, sE), P(-s * l, s * x0, z0, sE), P(-s * l, s * kn, zk, 240), P(s * l, s * kn, zk, 240)], R); face([P(s * l, s * kn, zk, 240), P(-s * l, s * kn, zk, 240), P(-s * l, 0, t, sR), P(s * l, 0, t, sR)], R);
        face([P(s * a, -s * w, e, 200), P(s * a, s * w, e, 200), P(s * a, s * kn, zk, 240), P(s * a, 0, t, 250), P(s * a, -s * kn, zk, 240)], G);
      }); return;
    }
    // gable, hip, half hip, pyramid: two long sides and two ends. h = length of the hip at an end (0 = gable), f = how far down it goes (1 = to the eaves)
    var half = k === 9 || k === 10, hl = k === 13 ? a : half ? Math.min(a, 0.5 * w) : lo ? Math.min(a, HIP[b.va] * w) : 0, hh = k === 13 ? a : half ? Math.min(a, 0.5 * w) : hi ? Math.min(a, HIP[b.va] * w) : 0, f = half ? 0.45 : 1, zf = t - f * d;
    [-1, 1].forEach(function (s) {   // s = 1: the side at +x. The ridge goes from -a + hl to a - hh
      var gab = !(hl || hh) || half, o1 = gab ? OE(s > 0 ? 1 : 0) : oe, low1 = e - o1 * sl, l0 = -a - (hl && !half ? oe * hl / w : OG(0)), l1 = a + (hh && !half ? oe * hh / w : OG(1)), r0 = hl ? -a + hl : -a - OG(0), r1 = hh ? a - hh : a + OG(1), y = s * (w + o1), Q = s > 0 ? [P(l1, y, low1, sE), P(l0, y, low1, sE)] : [P(l0, y, low1, sE), P(l1, y, low1, sE)], tail = [];
      if (s > 0) { if (half && hl) tail.push(P(l0, s * f * w, zf, 236)); tail.push(P(r0, 0, t, sR)); if (r1 - r0 > 0.02) tail.push(P(r1, 0, t, sR)); if (half && hh) tail.push(P(l1, s * f * w, zf, 236)); }
      else { if (half && hh) tail.push(P(l1, s * f * w, zf, 236)); tail.push(P(r1, 0, t, sR)); if (r1 - r0 > 0.02) tail.push(P(r0, 0, t, sR)); if (half && hl) tail.push(P(l0, s * f * w, zf, 236)); } face(Q.concat(tail), R);
      if (near && H.trim && o1 > 0.1) face(s > 0 ? [P(l1, y, low1 - 0.2, 190), P(l0, y, low1 - 0.2, 190), P(l0, y, low1, 230), P(l1, y, low1, 230)] : [P(l0, y, low1 - 0.2, 190), P(l1, y, low1 - 0.2, 190), P(l1, y, low1, 230), P(l0, y, low1, 230)], H.trim);
    });
    [[-1, hl], [1, hh]].forEach(function (E) {
      var s = E[0], h = E[1], x = s * a, og1 = OG(s > 0 ? 1 : 0), o = s * (a + (h && !half ? oe * h / w : og1)); if (h && !half) { face([P(o, -s * (w + oe), low, sE), P(o, s * (w + oe), low, sE), P(s * (a - h), 0, t, sR)], R); if (near && H.trim) face([P(o, -s * (w + oe), low - 0.2, 190), P(o, s * (w + oe), low - 0.2, 190), P(o, s * (w + oe), low, 230), P(o, -s * (w + oe), low, 230)], H.trim); return; }
      if (h) { face([P(x, -s * w, e, 196), P(x, s * w, e, 196), P(x, s * f * w, zf, 240), P(x, -s * f * w, zf, 240)], G); face([P(o, -s * f * w, zf, 236), P(o, s * f * w, zf, 236), P(s * (a - h), 0, t, sR)], R); } else face([P(x, -s * w, e, 196), P(x, s * w, e, 196), P(x, 0, t, 246)], G);
      if (near && H.trim && og1 > 0.1 && !hid(s * (a + 0.3), 0)) [-1, 1].forEach(function (c) { var o1 = OE(c > 0 ? 1 : 0), low1 = e - o1 * sl, y0 = c * (w + o1), zt = h ? zf : t, yt = h ? c * f * w : 0, Q = [P(o, y0, low1 - 0.24, 225), P(o, yt, zt - 0.24, 235), P(o, yt, zt, 250), P(o, y0, low1, 250)]; face(c * s > 0 ? Q.reverse() : Q, H.trim); });   // the white boards of a Swedish gable
    });
    if (near && H.chimney && !H.chim && d > 0.8 && a > 2.5) { H.chim = 1; var cl = (H.seed % 2 ? 0.3 : -0.25) * a, cz = t + 0.95, hw = 0.38, c4 = [P(cl - 0.5, -hw, 0, 0), P(cl + 0.5, -hw, 0, 0), P(cl + 0.5, hw, 0, 0), P(cl - 0.5, hw, 0, 0)], i; for (i = 0; i < 4; i++) wall(c4[i], c4[(i + 1) % 4], t - hw * sl - 0.25, cz, H.small, 200, 240, 0, 0); face(c4.map(function (q) { return [q[0], q[1], cz, 0, 0, 255]; }), H.small); }
  }

  /* ---------- a house that has no blocks (old tiles, a hand-made outline): one box roof from h and r ---------- */
  function plain(f, r) {
    var p = f.properties, k = p.r === 1 || p.r === 2 ? p.r : 0, i, L = 0, th = 0, n = r.length; for (i = 0; i < n; i++) { var a = r[i], b = r[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > L) { L = l; th = Math.atan2(b[1] - a[1], b[0] - a[0]); } }
    var c = Math.cos(th), s = Math.sin(th), u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; r.forEach(function (q) { var x = q[0] - r[0][0], y = q[1] - r[0][1], u = x * c + y * s, v = -x * s + y * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); });
    var box = (u1 - u0) * (v1 - v0), w = Math.min(u1 - u0, v1 - v0), A = u1 - u0 >= v1 - v0; if (Math.abs(area(r)) < 0.8 * box || w > 16) k = 0; var e = k ? Math.max(Math.min(2.2, p.h), p.h - Math.min(3.4, w * 0.3)) : p.h;
    return { e: p.e !== undefined ? p.e : e, rim: p.r === 4, list: k ? [{ u0: u0, v0: v0, u1: u1, v1: v1, k: k === 1 ? (A ? 1 : 2) : A ? 3 : 4, va: 0, e: e, t: p.h }] : [], at: function (u, v) { return [r[0][0] + u * c - v * s, r[0][1] + u * s + v * c]; } };
  }

  /* ---------- one house ---------- */
  function seedOf(p) { var x = Math.abs(Math.sin(p[0] * 12989.8 + p[1] * 78233) * 43758.5453); return Math.floor((x - Math.floor(x)) * 256); }
  function house(it, skin, o, M, dist) {
    var f = it.f, x = f.x, p = f.properties, warm = it.bar >= 0, near = dist < (o.near || 420), ll = function (q) { return [(M.x(q[0]) - M.X) * M.C, -(M.y(q[1]) - M.Y) * M.C]; }, rings = f.geometry.coordinates.map(function (r) { var q = r.slice(0, -1).map(ll); return q; }), r = rings[0], holes = rings.slice(1), S = skin(f, o.skin) || {}, H; if (r.length < 3) return; if (area(r) < 0) r.reverse(); holes.forEach(function (h) { if (area(h) > 0) h.reverse(); });
    if (x) { var g = function (u, v) { var X = x.o[0] + u * Math.cos(x.th) - v * Math.sin(x.th), Y = x.o[1] + u * Math.sin(x.th) + v * Math.cos(x.th); return ll([x.w + X / x.kx, x.s + Y / KY]); }, z = g(0, 0), a = g(50, 0), b = g(0, 50), ax = (a[0] - z[0]) / 50, ay = (a[1] - z[1]) / 50, bx = (b[0] - z[0]) / 50, by = (b[1] - z[1]) / 50; H = { e: p.e, rim: x.rim && !warm, list: x.list, at: function (u, v) { return [z[0] + u * ax + v * bx, z[1] + u * ay + v * by]; } }; } else { H = plain(f, r); H.rim = H.rim && !warm; }   // a coat has no sunken roof: its flat top lies over the rim of the house
    var seed = seedOf(f.geometry.coordinates[0][0]), shed = p.c === "k", mat = function (part, c) { return { part: part, c: c || [128, 128, 140], seed: seed, lit: Math.round((S.lit || 0) * 255), glow: Math.round((S.glow || 0) * 255), kind: (S.lamp || 0) + (warm ? 16 : 0) }; }, pit = H.list.some(function (b) { return b.k; });
    H.wall = mat(shed ? 3 : 0, S.wall); H.blind = mat(3, S.wall); H.roof = mat(1, S.roof); H.small = mat(4, S.foot); H.foot = mat(2, S.foot); H.trim = S.trim ? mat(4, S.trim) : null; H.near = near; H.ring = r; H.seed = seed; H.unit = p.c === "v" ? 5.5 : p.c === "s" ? 3.6 : 3.1; H.over = shed ? 0.22 : 0.42; H.chimney = p.c === "b" && pit && p.h < 11 && seed < 150 && !warm;
    clip = it.part ? ears(it.part.slice(0, -1).map(ll)) : null; if (clip && !clip.length) clip = ears(it.part.slice(0, -1).map(ll).reverse()); push = warm ? COAT : 0;
    walls(r, 0, H.e, H, !shed); holes.forEach(function (h) { walls(h, 0, H.e, H, !shed); });
    if (near && !shed && !warm && H.e > 2.2) { push = 0.05; r.forEach(function (a, i) { var b = r[(i + 1) % r.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.3) wall(a, b, 0, 0.45, H.foot, 150, 200, 0, 0); }); push = 0; }
    var b0 = H.list[0], one = H.list.length === 1 && b0.k && r.length === 4 && !holes.length && (b0.u1 - b0.u0) * (b0.v1 - b0.v0) > 0.93 * Math.abs(area(r)); if (!one) lid(r, holes, H.rim ? H.e - 0.45 : H.e, H.roof, H.rim ? 226 : 250);
    if (H.rim) rim(r, H.e, H.small); H.list.forEach(function (b) { roof(b, H); }); clip = null; push = 0;
  }
  function rim(r, z, m) { var n = r.length, i, q = []; for (i = 0; i < n; i++) { var a = r[(i + n - 1) % n], b = r[i], c = r[(i + 1) % n], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, l2 = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1, x = -(b[1] - a[1]) / l1 - (c[1] - b[1]) / l2, y = (b[0] - a[0]) / l1 + (c[0] - b[0]) / l2, d = Math.max(0.5, (x * x + y * y) / 2); q.push([b[0] + 0.35 * x / d, b[1] + 0.35 * y / d]); } for (i = 0; i < n; i++) { var j = (i + 1) % n; face([[r[i][0], r[i][1], z, 0, 0, 255], [r[j][0], r[j][1], z, 0, 0, 255], [q[j][0], q[j][1], z, 0, 0, 255], [q[i][0], q[i][1], z, 0, 0, 255]], m); } }
  function build(list, skin, o) {
    var M = { x: function (lng) { return lng / 360 + 0.5; }, y: function (lat) { return 0.5 - Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)) / (2 * Math.PI); } }, kx = 111320 * Math.cos(o.lat * RAD); M.X = M.x(o.lng); M.Y = M.y(o.lat); M.C = CIRC * Math.cos(o.lat * RAD); B.n = 0;
    var L = list.map(function (it) { var p = it.f.geometry.coordinates[0][0]; return [Math.hypot((p[0] - o.lng) * kx, (p[1] - o.lat) * KY), it]; }).filter(function (q) { return q[0] < 2030; }).sort(function (a, b) { return a[0] - b[0]; }); room(L.length * 60); L.forEach(function (q) { house(q[1], skin, o, M, q[0]); });
    return { n: B.n, houses: L.length, buf: B.buf ? B.buf.slice(0, B.n * BYTES) : new ArrayBuffer(0) };
  }
  W.HOUSEMESH = { build: build, BYTES: BYTES, _ears: ears, _bridge: bridge };
  if (W.PN && W.PN.mod) W.PN.mod("HOUSEMESH");
})();
