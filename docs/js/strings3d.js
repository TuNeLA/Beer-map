/* PintsNow — STRINGS3D: the strings of light that hang between the houses over the shopping street. window.STRINGS3D.
   Owner 2 Jan 2027 (I-198): "they look fine from a 2D view, but on a 3D view, they're laying on the ground ... Could we make them hang
   between the buildings with a curve?"
   - js/seasonmap.js says WHICH street and when: Christmas and New Year = warm white bulbs, Lunar New Year = red lanterns. This file
     finds WHERE the wires hang and draws them.
   - plan() is pure maths. The pieces of the street become one line. From it we look to the left and to the right for the wall of a house
     (our own houses, else the ones of Mapbox). A wire goes from wall to wall, zigzag, 3.4 to 6.6 m up, never higher than the wall and
     never through a house. No house there = a thin pole. A side street = nothing, so no pole stands on a road.
   - Drawing: ONE custom layer in slot "middle" with the depth of the houses, so a house in front hides the wire, and every bar, name and
     face lies above it. 10 numbers for a wire: the curve, the bulbs and how many of them one sees at this zoom are made on the
     graphics card. 2 draw calls. No work when the map moves, no repaint when it stands still.
   - Colour: warm white, never amber. Amber is for bars and for streets with people (DESIGN.md), so no light falls on the ground.
   - The first time, the street lights up from one end to the other (1.6 s), then it is still. Reduced motion: at once. */
(function () {
  "use strict";
  var W = window, PI = Math.PI, RAD = PI / 180, ID = "olnu-strings";
  var TOP = 6.6, LOW = 3.4, POLE = 6, OUT = 7.5, CAP = 1000, FAR = 32;   // metres
  function K() { return W.TREES3D && W.TREES3D.kit; }

  /* ---------- lines: [[x, y], ...] in metres, x = east, y = north ---------- */
  function hyp(x, y) { return Math.sqrt(x * x + y * y); }
  function size(l) { for (var d = 0, i = 1; i < l.length; i++) d += hyp(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return d; }
  function near(l, p) {   // the point of line l that is nearest to p: { d: metres, i: end of its part, q: [x, y] }
    for (var b = null, i = 1; i < l.length; i++) {
      var a = l[i - 1], dx = l[i][0] - a[0], dy = l[i][1] - a[1], q = dx * dx + dy * dy, u = q ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / q)) : 0, x = a[0] + dx * u, y = a[1] + dy * u, d = hyp(p[0] - x, p[1] - y);
      if (!b || d < b.d) b = { d: d, i: i, q: [x, y] };
    }
    return b;
  }
  function ruler(c) { for (var s = [0], i = 1; i < c.length; i++) s.push(s[i - 1] + hyp(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1])); return { c: c, s: s, len: s[s.length - 1] }; }
  function at(R, s) {   // the point s metres along the line
    var i = 1; s = Math.max(0, Math.min(R.len, s)); while (i < R.s.length - 1 && R.s[i] < s) i++;
    var a = R.c[i - 1], b = R.c[i], u = (s - R.s[i - 1]) / (R.s[i] - R.s[i - 1] || 1); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  }
  function dir(R, s, r) { var a = at(R, s - r), b = at(R, s + r), d = hyp(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; }   // the way of the street there, smooth over 2 r
  // the map tiles cut a street in pieces, and some pieces come two times: make long lines again. A second lane beside the first one goes
  function join(lines) {
    var left = lines.filter(function (l) { return l.length > 1 && size(l) > 4; }).sort(function (a, b) { return size(b) - size(a); }), out = [], c, k;
    function beside(l) { var R = ruler(l), n = 0, i; for (i = 0; i <= 10; i++) if (near(c, at(R, R.len * i / 10)).d < 18) n++; return n >= 8; }
    while (left.length && out.length < 12) {
      c = left.shift().slice(); for (k = 0; k < 2; k++) { grow(c, left); c.reverse(); }
      left = left.filter(function (l) { return !beside(l); }); if (size(c) > 40) out.push(c);
    }
    return out;
  }
  // add the piece that goes on straight where c ends, again and again. The map data leaves a part of an avenue out (it has an other class there): a piece
  // that lies straight ahead, 150 m away at most, belongs to the same line
  function grow(c, L) {
    for (var n = 0; n < 80 && size(c) < 2500; n++) {
      var e = c[c.length - 1], R = ruler(c), t = dir(R, R.len - 5, 5), best = null;
      L.forEach(function (l) { [l, l.slice().reverse()].forEach(function (p) {
        var q = near(p, e), far = hyp(p[0][0] - e[0], p[0][1] - e[1]), v, w; if (q.d > 7) {
          if (far > 150 || size(p) < 30) return; v = dir(ruler(p), 8, 8); w = [(p[0][0] - e[0]) / far, (p[0][1] - e[1]) / far]; if (w[0] * t[0] + w[1] * t[1] < 0.985 || v[0] * t[0] + v[1] * t[1] < 0.985) return;
          if (!best || best.sc < 0.5 - far / 1000) best = { sc: 0.5 - far / 1000, rest: p }; return;
        }
        var rest = [q.q].concat(p.slice(q.i)), r = size(rest); if (r < 3) return;
        var a = at(ruler(rest), 12), d = hyp(a[0] - e[0], a[1] - e[1]) || 1, cs = ((a[0] - e[0]) * t[0] + (a[1] - e[1]) * t[1]) / d, sc = cs + Math.min(r, 80) / 400; if (cs > 0.6 && (!best || sc > best.sc)) best = { sc: sc, rest: rest };
      }); });
      if (!best) return; best.rest.forEach(function (p) { var z = c[c.length - 1]; if (hyp(p[0] - z[0], p[1] - z[1]) > 0.5) c.push(p); });
    }
  }

  /* ---------- houses: [{ r: ring, h: height of the wall, b: [x0, y0, x1, y1] }] ---------- */
  function wall(H, p, n, reach, low) {   // the first wall that one meets from p in direction n: { d: metres, h, f: 1 = it faces us, c: metres to its nearest corner }
    for (var best = null, k = 0, x = p[0] + n[0] * reach, y = p[1] + n[1] * reach; k < H.length; k++) {
      var o = H[k], b = o.b, r = o.r; if (o.h < low || Math.max(p[0], x) < b[0] || Math.min(p[0], x) > b[2] || Math.max(p[1], y) < b[1] || Math.min(p[1], y) > b[3]) continue;
      for (var i = 1; i < r.length; i++) {
        var ax = r[i - 1][0] - p[0], ay = r[i - 1][1] - p[1], ex = r[i][0] - r[i - 1][0], ey = r[i][1] - r[i - 1][1], den = n[0] * ey - n[1] * ex; if (Math.abs(den) < 1e-6) continue;
        var t = (ax * ey - ay * ex) / den, u = (ax * n[1] - ay * n[0]) / den; if (t < 0 || t > reach || u < 0 || u > 1 || (best && t >= best.d)) continue;
        var l = hyp(ex, ey); best = { d: t, h: o.h, f: Math.abs(den) / l, c: Math.min(u, 1 - u) * l };
      }
    }
    return best;
  }
  function inside(H, p) { return H.some(function (o) { if (p[0] < o.b[0] || p[0] > o.b[2] || p[1] < o.b[1] || p[1] > o.b[3]) return false; for (var c = false, r = o.r, i = 1; i < r.length; i++) if ((r[i][1] > p[1]) !== (r[i - 1][1] > p[1]) && p[0] < (r[i - 1][0] - r[i][0]) * (p[1] - r[i][1]) / (r[i - 1][1] - r[i][1]) + r[i][0]) c = !c; return c; }); }
  function free(I, a, b) {   // nothing stands in the way of a wire from hook a to hook b: no house, and not the Christmas tree
    var d = hyp(b[0] - a[0], b[1] - a[1]), n = [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; if (d < 5 || d > I.long || (I.tree && near([a, b], I.tree).d < 9) || I.done.some(function (w) { return near([w.a, w.b], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]).d < 10; }) || touch(I.cross || [], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 13)) return false;
    return !wall(I.houses, [a[0] + n[0] * 0.5, a[1] + n[1] * 0.5], n, d - 1, Math.min(a[2], b[2]) - 2.5);
  }

  /* ---------- plan: the street + the houses + the other streets + the bars -> wires and poles ---------- */
  // I = { lines, houses, roads, big: the wide ones of them, cross: the better streets (their wires go on, ours stop there), bars, tree: [x, y] or null, from: [x, y] or null (where the first hook was: the wires stay where they are when more map comes) }
  function plan(I) {
    var out = { wires: [], poles: [], walls: 0, from: I.from || null }, used = 0;
    join(I.lines).map(function (c) { var e = c[c.length - 1]; if (e[0] - c[0][0] + (e[1] - c[0][1]) * 0.3 < 0) c.reverse(); return stretch(ruler(c), I); })   // always from west to east: the same sides each time
      .filter(Boolean).sort(function (a, b) { return b.v - a.v; }).forEach(function (w, i, L) {   // a street can have a gap (a square): then its other parts hang too, if there is something beside them
        if (i && (w.v < 2 || w.v < L[0].v * 0.15 || used + w.b - w.a > CAP * 1.3)) return; used += w.b - w.a;
        hang(w, { houses: close(I.houses, w, function (o) { return o.b; }), roads: close(I.roads, w, box), lanes: close(I.lines, w, box), cross: close(I.cross || [], w, box), big: close(I.big || [], w, box), done: out.wires.slice(), bars: I.bars, tree: I.tree, from: i ? null : I.from, wide: w.wide, reach: w.reach, step: Math.max(12, Math.min(18, w.wide * 0.45)), long: Math.max(34, w.wide + 14), top: TOP + Math.max(0, w.wide - 20) * 0.12 }, out);
      });
    out.walls = out.wires.filter(function (x) { return !x.pa && !x.pb; }).length; return out;
  }
  function box(l) { var b = [1e9, 1e9, -1e9, -1e9]; l.forEach(function (p) { b = [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])]; }); return b; }
  function close(L, w, f) { var p = [], s, b, e = FAR + 3; for (s = w.a; s < w.b + 9; s += 9) p.push(at(w.R, s)); b = box(p); return L.filter(function (x) { var q = f(x); return q[0] < b[2] + e && q[2] > b[0] - e && q[1] < b[3] + e && q[3] > b[1] - e; }); }   // only what stands near this part
  // the best part of the street, CAP metres at most: houses on both sides, a bar, a restaurant or a café within 90 m (the far end of a long street has only
  // homes), and the Christmas tree stands in it. wide = metres from wall to wall, as a rule
  function stretch(R, I) {
    var v = [], D = 6, n = Math.floor(R.len / D), H = close(I.houses, { R: R, a: 0, b: R.len }, function (o) { return o.b; }), w = [], W2 = [], i, j, s, best = null, half, reach, dead = [], any = 0, T = I.tree && near(R.c, I.tree), it = T && T.d < 20 ? Math.round(along(R, I.tree) / D) : -1;
    for (i = 0; i <= n; i++) { var p = at(R, i * D), t = dir(R, i * D, 6); w.push([1, -1].map(function (k) { var q = wall(H, p, [-t[1] * k, t[0] * k], FAR, 2.5); return q && q.d > 1.2 ? q.d : 99; })); if (w[i][0] + w[i][1] < 60) W2.push(w[i]); }
    half = [0, 1].map(function (k) { var l = W2.map(function (q) { return q[k]; }).sort(function (a, b) { return a - b; }); return l.length > n * 0.2 ? l[Math.floor(l.length / 2)] : 7; }); reach = half.map(function (d) { return Math.max(11, Math.min(FAR, d + 5)); });
    i = box(R.c); var B = I.bars.filter(function (q) { return q[0] > i[0] - 90 && q[0] < i[2] + 90 && q[1] > i[1] - 90 && q[1] < i[3] + 90; });
    for (i = 0; i <= n; i++) { var c = at(R, i * D), b = 0, live = 0; B.forEach(function (q) { var d = hyp(q[0] - c[0], q[1] - c[1]); if (d < 40) b += 0.25; if (d < 90) live = 1; }); any = any || live; v.push([0, 1].reduce(function (x, k) { return x + (w[i][k] < reach[k] ? 0.4 : w[i][k] < FAR ? 0.22 : 0); }, Math.min(b, 0.8) - 0.38)); dead.push(!live); }
    if (any) v = v.map(function (x, k) { return dead[k] ? Math.min(x, -0.2) : x; });
    for (i = 0; i <= n; i++) for (j = i, s = 0; j <= n && (j - i) * D <= CAP; j++) { s += v[j]; if (j > i && (it < 0 || (i <= it && it <= j)) && (!best || s > best.v)) best = { v: s, a: i * D, b: j * D }; }
    if (best) { best.R = R; best.half = half; best.wide = half[0] + half[1]; best.reach = { 1: reach[0], "-1": reach[1] }; } return best;
  }
  function touch(L, p, r) { return L.some(function (l) { var b = l.b || (l.b = box(l)); return p[0] > b[0] - r && p[0] < b[2] + r && p[1] > b[1] - r && p[1] < b[3] + r && near(l, p).d < r; }); }   // does a line of L come nearer to p than r metres
  function open(I, p, atWall) { return !touch(I.big, p, 9) && !touch(I.roads, p, atWall ? 2 : 4.5) && (atWall || !touch(I.lanes, p, 2.8)) && !I.bars.some(function (b) { return hyp(b[0] - p[0], b[1] - p[1]) < 5; }); }
  // the places for one hook at s metres on a wall, the best first. half = metres from the middle of the street to the hooks before
  function hooks(R, s, side, I, half) {
    var o = [], low = null, n = 0;
    [0, 1.5, -1.5, 3, -3, 4.5, -4.5].forEach(function (x) {
      if (s + x < 0 || s + x > R.len) return; var p = at(R, s + x), t = dir(R, s + x, 6), q = [-t[1] * side, t[0] * side], w = wall(I.houses, p, q, I.reach[side], 0); if (!w) return; n++; low = Math.max(low || 0, w.h);
      if (w.d >= 1.2 && w.h >= LOW + 0.4 && w.f > 0.6) o.push({ p: [p[0] + q[0] * w.d, p[1] + q[1] * w.d, Math.min(I.top, w.h - 0.4)], s: s + x, d: w.d, k: Math.abs(x) * 0.2 + (w.c < 0.8 ? 1 : 0) + (w.h < 5.5 ? 0.8 : 0) + Math.abs(w.d - half) * 0.12 });
    });
    o.sort(function (a, b) { return a.k - b.k; }); o.low = n > 3 ? low : 9; return o;
  }
  // a pole stands in front of a low house, never in a house or on a road
  function pole(R, s, side, I, half, low) {
    for (var k = 0; k < 5; k++) {
      var z = s + [0, 2, -2, 4, -4][k]; if (z < 0 || z > R.len) continue; var p = at(R, z), t = dir(R, z, 6), q = [-t[1] * side, t[0] * side], w = wall(I.houses, p, q, I.reach[side], 0), d = Math.max(5, Math.min(OUT, half)); if (w) d = Math.min(d, w.d - 0.45);
      var e = [p[0] + q[0] * d, p[1] + q[1] * d, low < 4.5 ? Math.max(4.4, low + 1) : POLE]; if (d >= 1.2 && !inside(I.houses, e) && open(I, e, w && w.d - d < 1)) return { p: e, s: z, d: d, pole: 1 };
    }
    return null;
  }
  // from the middle of the best part to both ends: wall, other side, wall ... Over a side street the wire is longer
  function hang(w, I, out) {
    var R = w.R, mid = I.from ? along(R, I.from) : (w.a + w.b) / 2, start = null, i, x;
    for (i = 0; i < 16 && !start; i++) { x = mid + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 3; if (x >= w.a && x <= w.b) { var o = hooks(R, x, 1, I, I.wide / 2); start = o[0] || pole(R, x, 1, I, I.wide / 2, o.low); } } if (!start) return; out.from = out.from || at(R, start.s);
    [1, -1].forEach(function (g) {
      var s = start.s, last = start, side = -1, half = start.d, n = 0;
      while (n++ < 90) {
        var got = null, k, j, L; for (k = 0; k < 3 && !got; k++) { x = s + g * (I.step + k * 7); if (x < w.a || x > w.b) break; L = hooks(R, x, side, I, half); for (j = 0; j <= L.length && !got; j++) { var h = L[j] || pole(R, x, side, I, half, L.low); if (h && (!last || free(I, last.p, h.p))) got = h; } if (!last) break; }
        if (!got) { s += g * I.step; last = null; if (s < w.a || s > w.b) return; continue; }
        if (last) wire(out, g > 0 ? last : got, g > 0 ? got : last, ((last.s + got.s) / 2 - w.a) / (w.b - w.a || 1));
        last = got; s = got.s; side = -side; half += (got.d - half) * 0.4;
      }
    });
  }
  function along(R, p) { for (var b = null, i = 1; i < R.c.length; i++) { var q = near([R.c[i - 1], R.c[i]], p); if (!b || q.d < b.d) b = { d: q.d, s: R.s[i - 1] + hyp(q.q[0] - R.c[i - 1][0], q.q[1] - R.c[i - 1][1]) }; } return b.s; }
  function wire(out, a, b, u) {
    var d = hyp(b.p[0] - a.p[0], b.p[1] - a.p[1]), lo = Math.min(a.p[2], b.p[2]); out.wires.push({ a: a.p, b: b.p, sag: Math.max(0.5, Math.min(0.12 * d, 3.6, lo - 2.9)), u: u, pa: a.pole, pb: b.pole });
    [a, b].forEach(function (h) { if (h.pole && !h.done) { h.done = 1; out.poles.push({ p: h.p, u: u }); } });
  }

  /* ---------- the houses beside the street: ours (js/map3d.js draws them from this source), and Mapbox's own where we have none ---------- */
  // the wall ends where the roof begins: e = measured (the new house files), else a gable or a hip is the upper 3.6 m (js/houses3d.js wallH), a rim 1 m.
  // k "bar" = the warm house of a bar, roof and all
  function wallTop(p) { return Math.max(0, p.e > 0 ? p.e : p.r === 1 || p.r === 2 ? p.h - 3.6 : p.r === 4 ? p.h - 1 : p.k === "bar" ? p.h - 4 : p.h || 0); }
  function collect(m, P, o, e) {
    var H = [], cell = {}, B = [180, 90, -180, -90], D = 30, own, full;
    o.lines.forEach(function (l) {
      var q = l.map(P), R = ruler(q), s, a, b, p; l.forEach(function (c) { B = [Math.min(B[0], c[0]), Math.min(B[1], c[1]), Math.max(B[2], c[0]), Math.max(B[3], c[1])]; });
      for (s = 0; s <= R.len; s += D / 2) { p = at(R, s); for (a = -1; a < 2; a++) for (b = -1; b < 2; b++) cell[(Math.floor(p[0] / D) + a) + "_" + (Math.floor(p[1] / D) + b)] = 1; }
    });
    function take(g, h, k) {   // k = the warm part of a house: the wall of the house itself counts, if we know it
      if (!g) return; (g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []).forEach(function (q) {
        var c = q[0][0]; if (c[0] < B[0] - 0.003 || c[0] > B[2] + 0.003 || c[1] < B[1] - 0.0015 || c[1] > B[3] + 0.0015) return;
        var r = q[0].map(P), b = box(r), x, y; for (x = Math.floor(b[0] / D); x <= b[2] / D; x++) for (y = Math.floor(b[1] / D); y <= b[3] / D; y++) if (cell[x + "_" + y]) { k = k && around(H, r); H.push({ r: r, h: k ? k.h : h, b: b }); return; }
      });
    }
    function around(L, r) { var b = box(r), c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; return L.filter(function (q) { return inside([q], c); })[0]; }
    function from(id, k) { try { m.getSource(id)._data.features.forEach(function (f) { if (f.properties.k === k) take(f.geometry, wallTop(f.properties), k === "bar"); }); } catch (x) {} }
    from("olnu-houses"); from("olnu-bars3d", "house"); own = H; full = own.length > 3 && own.length * 3 > Object.keys(cell).length;   // one house for 30 m of street: we have them all
    if (!full) {   // none of ours, or ours fill only the gaps between Mapbox's: both sets count
      H = []; if (o.tiles) o.tiles("building").forEach(function (f) { var p = f.properties || {}; if (p.underground !== "true" && !(+p.min_height > 3)) take(f.geometry, +p.height || 0); });
      H.forEach(function (h) { e.seen[h.r[0].join()] = h; }); H = Object.keys(e.seen).map(function (i) { return e.seen[i]; }); if (H.length > 1500) e.seen = {};   // what we saw before stays known: the tiles of the far end go away
      H = own.concat(own.length ? H.filter(function (h) { return !around(own, h.r); }) : H);
    }
    from("olnu-bars3d", "bar"); H.own = full; return H;
  }

  /* ---------- the layer (WebGL 2, instanced): 1. wires and poles as thin ribbons, 2. the bulbs or the lanterns ---------- */
  // one wire = a (x, y, z, sag), b (x, y, z, place along the street 0-1), c (0 wire or 1 pole, a number of its own)
  var HEAD = "#version 300 es\nprecision highp float;\n";
  var VIN = HEAD + "layout(location=0) in vec4 a_v;layout(location=1) in vec4 i_a;layout(location=2) in vec4 i_b;layout(location=3) in vec2 i_c;uniform mat4 u_m;uniform vec4 u_v;uniform vec4 u_t;uniform vec3 u_cam;" +
    "vec3 P(float t){return mix(i_a.xyz,i_b.xyz,t)-vec3(0.,0.,i_a.w*4.*t*(1.-t));}" +
    "float lit(){return smoothstep(0.,.1,u_t.y-i_b.w*.9);}" +                                     // the light comes from one end of the street
    "vec4 nearer(vec3 p,float d){vec4 c=u_m*vec4(p,1.),e=u_m*vec4(p+u_cam*d,1.);c.z=e.z/e.w*c.w;return c;}";   // a little nearer to the eye: a glow is not cut off by the wall behind it
  var VSW = VIN + "out vec4 v_d;out float v_g;void main(){vec4 c=nearer(P(a_v.x),.4),d=u_m*vec4(P(a_v.x+.02),1.);vec2 s=(d.xy/d.w-c.xy/c.w)*u_v.xy;s=dot(s,s)>1e-9?normalize(s):vec2(0.,1.);" +
    "float m=u_v.w/c.w,w=i_c.x<.5?max(.3*u_v.z,.02*m):max(.5*u_v.z,.07*m),h=i_c.x<.5?max(4.5*u_v.z,.6*m):w+1.5;v_d=vec4(a_v.y*h,w,h,i_c.x);v_g=i_c.x<.5?lit():0.;" +
    "c.xy+=vec2(-s.y,s.x)*a_v.y*h*2./u_v.xy*c.w;gl_Position=c.w<1e-4||u_t.x<.01?vec4(2.,2.,2.,1.):c;}";
  var FSW = HEAD + "in vec4 v_d;in float v_g;uniform vec4 u_t;uniform vec3 u_warm,u_wire,u_pole;out vec4 o;void main(){float d=abs(v_d.x),a=(1.-smoothstep(v_d.y-.5,v_d.y+.5,d))*(v_d.w<.5?.75:.9),g=max(0.,1.-d/v_d.z);" +
    "o=vec4(mix(u_wire,u_pole,v_d.w)*a+u_warm*(g*g*g*.38*v_g*(1.-a)),a)*u_t.x;}";
  // 15 bulbs: 1 in the middle, then 2, 4 and 8 between them. A wire shows as many as have room on the screen, so it looks the same at each zoom.
  // u_t.z = lanterns (0-1): the 3 middle bulbs are red paper lanterns, 2.9 m wide, a little under the wire
  var VSB = VIN + "out vec2 v_q;out vec4 v_r;void main(){vec4 A=u_m*vec4(i_a.xyz,1.),B=u_m*vec4(i_b.xyz,1.);float L=length((B.xy/B.w-A.xy/A.w)*u_v.xy)*.5/u_v.z,k=log2(max(L,.1)/4.4);" +
    "float y=a_v.y,ln=y<1.5?u_t.z:0.,on=lit()*mix(smoothstep(y+.4,y+.95,k),smoothstep(y*1.3+1.5,y*1.3+2.1,k),step(.01,ln));vec3 p=P(a_v.x);p.z-=ln>.01?2.:.15;vec4 c=nearer(p,1.);" +
    "float m=u_v.w/c.w,r=max(1.1*u_v.z,.1*m),R=max(5.8*u_v.z,.75*m),s=max(1.3*m,3.4*u_v.z);if(ln>.01){v_q=a_v.zw*2.2;R=2.2*s;v_r=vec4(s,0.,on*ln,2.);}else{R*=.5+.5*on;v_q=a_v.zw*R;v_r=vec4(r*(.45+.55*on),R,smoothstep(0.,.4,on),i_c.y);}" +   // a bulb that comes grows; it is never grey
    "c.xy+=a_v.zw*R*2./u_v.xy*c.w;gl_Position=min(A.w,min(B.w,c.w))<1e-4||i_c.x>.5||v_r.z*u_t.x<.01?vec4(2.,2.,2.,1.):c;}";
  // a lantern: where does the line of sight meet a ball that is 2.2 wide and 1.9 high (x 1.3 m)? So it is round from each side, with 10 ribs, gold caps, a tassel
  var FSB = HEAD + "in vec2 v_q;in vec4 v_r;uniform vec4 u_t;uniform vec3 u_warm,u_core,u_cam,u_r,u_u;out vec4 o;void main(){float d=length(v_q);if(v_r.w<1.5){float c=1.-smoothstep(v_r.x-.6,v_r.x+.7,d),h=max(0.,1.-d/v_r.y);h*=h;" +
    "o=vec4(u_core*c+u_warm*(h*h*.8+h*.22)*(1.-c),c)*v_r.z*u_t.x;return;}" +
    "vec3 q=v_q.x*u_r+v_q.y*u_u,E=vec3(.826,.826,1.108);float A=dot(u_cam*E,u_cam),B=dot(q*E,u_cam),C=dot(q*E,q)-1.,D=B*B-A*C,e=smoothstep(0.,fwidth(D)*1.4+1e-4,D);" +
    "vec3 p=q+u_cam*((sqrt(max(D,0.))-B)/A);float g=max(dot(normalize(p*E),u_cam),0.),rib=abs(sin(atan(p.y,p.x)*5.)),cap=smoothstep(.7,.76,abs(p.z)),w=max(.07,.7/v_r.x),b=-.95*u_u.z;" +   // i18n: keys (shader code: "sin" is not Swedish here)
    "vec3 c=mix(vec3(.5,.01,.05),vec3(.95,.12,.1),g)*(.72+.28*smoothstep(0.,.4,rib))+vec3(.2,.17,.05)*g*g*g;c=mix(c,vec3(1.,.74,.28)*(.6+.4*g),cap);" +
    "float t=(1.-e)*(1.-smoothstep(w*.6,w*1.3,abs(v_q.x)))*smoothstep(b-.8*u_u.z,b-.7*u_u.z,v_q.y)*step(v_q.y,b+.1);c=c*e+vec3(1.,.7,.26)*t;e+=t;" +
    "float s=(1.-e)*.7*(1.-smoothstep(w*.4,w,abs(v_q.x)))*step(0.,v_q.y)*step(v_q.y,1.5*u_u.z);c+=vec3(.05,.06,.12)*s;e+=s;float h=max(0.,1.-d/2.2);o=vec4(c+vec3(1.,.26,.14)*(h*h*h*.55)*(1.-e),e)*v_r.z*u_t.x;}";
  function corners() {   // a ribbon of 14 parts [place on the wire, side], then 15 bulbs [place on the wire, step, corner]
    var v = [], i, j, n; for (i = 0; i < 14; i++) [[i, -1], [i, 1], [i + 1, 1], [i, -1], [i + 1, 1], [i + 1, -1]].forEach(function (q) { v.push(q[0] / 14, q[1], 0, 0); });
    for (j = 0; j < 4; j++) for (n = 1 << j, i = 0; i < n; i++) [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(function (q) { v.push((2 * i + 1) / (2 * n), j, q[0], q[1]); });
    return new Float32Array(v);
  }
  // 10 numbers for each wire [wire, its place along the street 0-1], then for each pole. B = where the camera looks: then the far wires come first, so that
  // a lantern hides the small lights behind it
  function pack(wires, poles, B) {
    var v = [], far = function (x) { return (x[0].a[0] + x[0].b[0]) * Math.sin(B) + (x[0].a[1] + x[0].b[1]) * Math.cos(B); }; if (B != null) wires = wires.slice().sort(function (p, q) { return far(q) - far(p); });
    wires.forEach(function (x, i) { var w = x[0]; v.push(w.a[0], w.a[1], w.a[2], w.sag, w.b[0], w.b[1], w.b[2], x[1], 0, (i * 0.618) % 1); }); poles.forEach(function (q) { v.push(q.p[0], q.p[1], 0, 0, q.p[0], q.p[1], q.p[2] + 0.1, q.u, 1, 0); }); return new Float32Array(v);
  }
  function setup(gl) {
    var g = { gl: gl, wire: K().program(gl, W.__T ? W.__T(VSW) : VSW, W.__T ? W.__T(FSW) : FSW), bulb: K().program(gl, W.__T ? W.__T(VSB) : VSB, W.__T ? W.__T(FSB) : FSB), still: gl.createBuffer(), inst: gl.createBuffer(), vao: gl.createVertexArray(), data: null };
    gl.bindVertexArray(g.vao); gl.bindBuffer(gl.ARRAY_BUFFER, g.still); gl.bufferData(gl.ARRAY_BUFFER, corners(), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, g.inst); [[1, 4, 0], [2, 4, 16], [3, 2, 32]].forEach(function (a) { gl.enableVertexAttribArray(a[0]); gl.vertexAttribPointer(a[0], a[1], gl.FLOAT, false, 40, a[2]); gl.vertexAttribDivisor(a[0], 1); }); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); return g;
  }
  function freeGL() { var g = G; G = null; if (!g || g.gl.isContextLost()) return; g.gl.deleteVertexArray(g.vao); [g.still, g.inst].forEach(function (b) { g.gl.deleteBuffer(b); }); [g.wire, g.bulb].forEach(function (x) { g.gl.deleteProgram(x.p); }); }
  var DARK = { "mb-dusk": 1, "mb-night": 1, "mb-dark": 1, "mb-navnight": 1, "mb-sat": 1 };
  function light(style) { return DARK[style] ? { warm: [1, 0.8, 0.5], core: [1, 0.95, 0.83], wire: [0.05, 0.06, 0.12], pole: [0.34, 0.37, 0.52] } : { warm: [0.25, 0.12, 0], core: [0.93, 0.6, 0.16], wire: [0.2, 0.2, 0.26], pole: [0.45, 0.45, 0.52] }; }
  function render(gl, M) {
    var k = K(), m = k && k.map(), z = m ? m.getZoom() : 0, t = 1; if (!now || !now.n || z <= Z0) return;
    if (!G || G.gl !== gl) { try { G = setup(gl); } catch (e) { stats.err = e.message; now = null; return; } }
    if (now.lan && now.turn !== Math.round(m.getBearing() / 20)) { now.turn = Math.round(m.getBearing() / 20); now.data = pack(now.pairs, now.posts, m.getBearing() * RAD); }
    if (G.data !== now.data) { gl.bindBuffer(gl.ARRAY_BUFFER, G.inst); gl.bufferData(gl.ARRAY_BUFFER, now.data, gl.STATIC_DRAW); G.data = now.data; }
    if (!now.lit) {   // the first time that one is near enough to see it
      if (still()) t = 1; else if (z < ZL) t = 0; else { if (!now.t0) now.t0 = W.performance.now(); t = Math.min(1, (W.performance.now() - now.t0) / 1600); if (t < 1) m.triggerRepaint(); }
      if (t === 1) { now.lit = true; now.list.forEach(function (e) { lit[e.key] = 1; }); }
    }
    var w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, L = k.local(M, now.O, now.C), P = m.getPitch() * RAD, B = m.getBearing() * RAD, c = light(now.style), fade = Math.min(1, (z - Z0) / (Z1 - Z0));
    gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.bindVertexArray(G.vao);
    [[G.wire, 0, 84, now.n + now.poles], [G.bulb, 84, 90, now.n]].forEach(function (d) {
      var u = d[0].u; gl.useProgram(d[0].p); gl.uniformMatrix4fv(u.u_m, false, L); gl.uniform4f(u.u_v, w, h, w / (m.getContainer().clientWidth || w), hyp(hyp(L[0], L[4]), L[8]) * w / 2); gl.uniform4f(u.u_t, fade * fade * (3 - 2 * fade), t * (2 - t), now.lan ? Math.max(0, Math.min(1, (P / RAD - 18) / 8)) : 0, 0);
      gl.uniform3f(u.u_cam, -Math.sin(B) * Math.sin(P), -Math.cos(B) * Math.sin(P), Math.cos(P)); gl.uniform3fv(u.u_warm, c.warm); if (u.u_core) { gl.uniform3fv(u.u_core, c.core); gl.uniform3f(u.u_r, Math.cos(B), -Math.sin(B), 0); gl.uniform3f(u.u_u, Math.sin(B) * Math.cos(P), Math.cos(B) * Math.cos(P), Math.sin(P)); } if (u.u_wire) { gl.uniform3fv(u.u_wire, c.wire); gl.uniform3fv(u.u_pole, c.pole); }
      gl.drawArraysInstanced(gl.TRIANGLES, d[1], d[2], d[3]);
    });
    gl.depthMask(true); gl.bindVertexArray(null); view = { L: L, w: w / 2, h: h / 2, r: w / (m.getContainer().clientWidth || w), p: P / RAD, z: z };
  }
  // a tap on a lantern opens its card (js/seasoncard.js). The other taps are first: bars, people and signs mark theirs with _olnuGl
  function spots() {   // where the lanterns are on the screen (CSS px) in the picture that was drawn last; none in the flat map
    var o = [], L = view && view.L; if (now && now.lan && view && view.p >= 20 && view.z > Z0) now.wires.forEach(function (q) { [0.25, 0.5, 0.75].forEach(function (t) {
      var p = [q.a[0] + (q.b[0] - q.a[0]) * t, q.a[1] + (q.b[1] - q.a[1]) * t, q.a[2] + (q.b[2] - q.a[2]) * t - q.sag * 4 * t * (1 - t) - 2], c = [0, 1, 3].map(function (i) { return L[i] * p[0] + L[4 + i] * p[1] + L[8 + i] * p[2] + L[12 + i]; });
      if (c[2] > 0) o.push([(c[0] / c[2] + 1) * view.w / view.r, (1 - c[1] / c[2]) * view.h / view.r]); }); }); return o;
  }
  function tap(e) { var q = e && e.originalEvent, p = e && e.containerPoint; if (!p || (q && q._olnuGl) || Date.now() - lastTap < 3000 || !spots().some(function (s) { return hyp(s[0] - p.x, s[1] - p.y) < 18; })) return; lastTap = Date.now(); if (q) q._olnuGl = 1; if (W.PNHoliday) W.PNHoliday.tap("lanterns"); }

  /* ---------- life: js/seasonmap.js calls show() at each look at the town ---------- */
  // base = the town: the point where all metres start, and its streets by key: { plan, from, sum (what the plan was made of), score, own, seen ... }
  // now = what is drawn: all streets in one list of numbers. lit = the streets that have had their light show in this visit
  var Z0 = 14.7, Z1 = 15.2, ZL = 14.95, G = null, want = null, base = null, now = null, lit = {}, timer = 0, hooked = null, view = null, lastTap = 0, api = null, stats = { plans: 0, ms: 0, err: "" };
  function still() { var s = W.PNSeason; return !!(s && s.reduced && s.reduced()); }
  function style() { try { return W.BASEMAP.current(); } catch (e) { return ""; } }
  // list = the shopping streets, the best first: { key, lines: [[lng, lat] ...], roads, big (the wide ones of them), bars: [[lng, lat]], tree: [lng, lat] or null, lanterns: true or
  // false, tiles: function (layer) -> features }
  function show(list) { want = list; soon(0); }
  function hide() { want = base = null; W.clearTimeout(timer); if (now) { now = null; var m = K() && K().map(); if (m) m.triggerRepaint(); } }
  function soon(ms) { W.clearTimeout(timer); timer = W.setTimeout(update, ms); }
  function ours(m) { try { return m.getSource("olnu-houses")._data; } catch (e) { return null; } }
  function points(l) { return l.reduce(function (n, x) { return n + x.length; }, 0); }
  function due(m, q) { var e = base.streets[q.key]; return !e || (W.performance.now() > e.wait && (e.len !== points(q.lines) || e.tree !== String(q.tree) || e.lan !== !!q.lanterns || e.D !== ours(m) || e.again)); }
  function update() {   // one street at a time, so that it never stops the map for long
    var k = K(), m = k && k.map(); if (!m || !m.style || !want || !want.length) return; hook(m); order(m);
    var c = m.getCenter(), x = k.mx(c.lng), y = k.my(c.lat), here, q; if (!base || hyp(x - base.O[0], y - base.O[1]) * base.C > 15000) { base = { O: [x, y], C: k.CIRC * Math.cos(c.lat * RAD), streets: {}, n: 0 }; now = null; }
    Object.keys(base.streets).forEach(function (i, j, L) { if (!!want[0].lanterns !== base.streets[i].lan || (L.length - j > 12 && !want.some(function (o) { return o.key === i; }))) delete base.streets[i]; });   // 12 streets at most stay known
    here = want.filter(function (o) { return base.streets[o.key] || seen(m, o); });
    q = here.filter(function (o) { return due(m, o); }); if (q.length) street(m, k, q[0]); if (q.length > 1) { soon(30); return; }
    gather(); order(m); if (now) m.triggerRepaint(); if (here.some(function (o) { return !base.streets[o.key].plan; })) soon(900);
  }
  // a street is planned when one sees 100 m of it from near by. Before that its houses are not loaded, and it would get poles where walls are
  function seen(m, o) {
    var b = m.getBounds && m.getBounds(), n = 0; if (!b) return true; if (m.getZoom() < 14.3) return false; var w = b.getWest(), e = b.getEast(), s = b.getSouth(), t = b.getNorth(), X = 111320 * Math.cos(s * RAD);
    o.lines.forEach(function (l) { for (var i = 1; i < l.length; i++) { var p = l[i - 1], q = l[i], d = hyp((q[0] - p[0]) * X, (q[1] - p[1]) * 110540), k = Math.ceil(d / 20), j, x, y; for (j = 0; j < k; j++) { x = p[0] + (q[0] - p[0]) * (j + 0.5) / k; y = p[1] + (q[1] - p[1]) * (j + 0.5) / k; if (x > w && x < e && y > s && y < t) n += d / k; } } });
    return n > 100;
  }
  function street(m, k, q) {
    var e = base.streets[q.key] || (base.streets[q.key] = { key: q.key, n: base.n++, seen: {}, tries: 0, wait: 0, score: 0, lan: !!q.lanterns }), O = base.O, C = base.C, t0 = W.performance.now();
    var P = function (p) { return [(k.mx(p[0]) - O[0]) * C, -(k.my(p[1]) - O[1]) * C]; }, all = function (l) { return l.map(P); }, H, sum, p, v;
    e.D = ours(m); e.again = false; e.lines = q.lines; e.len = points(q.lines); e.tree = String(q.tree); H = collect(m, P, q, e);
    if (!e.plan && (H.length ? !H.own && e.tries < 2 : e.tries < 5)) { e.tries++; e.wait = t0 + 850; e.D = 0; return; }   // the houses come a little after the streets, ours after the ones of Mapbox: no poles that turn into walls
    sum = [e.len, e.tree, H.own, H.length, Math.round(H.reduce(function (n, h) { return n + h.h; }, 0))].join("|"); if (sum === e.sum) return; e.sum = sum;
    p = plan({ lines: q.lines.map(all), houses: H, roads: q.roads.map(all), big: (q.big || []).map(all), cross: Object.keys(base.streets).reduce(function (l, i) { var o = base.streets[i]; return o.n < e.n ? l.concat(o.lines.map(all)) : l; }, []), bars: all(q.bars), tree: q.tree ? P(q.tree) : null, from: e.from });
    v = p.wires.length + p.walls; if (!e.plan || v >= e.score || (H.own && !e.own) || e.was !== e.tree) { e.plan = p; e.from = p.from; e.score = v; e.own = H.own; e.was = e.tree; e.houses = H.length; }   // a look from farther away knows less: the better plan stays
    stats.plans++; stats.ms = Math.round((W.performance.now() - t0) * 10) / 10;
  }
  function gather() {
    var L = Object.keys(base.streets).map(function (i) { return base.streets[i]; }).filter(function (e) { return e.plan && e.plan.wires.length; }), sum = L.map(function (e) { return e.key + e.sum + e.lan; }).join(); if (now && now.sum === sum) { now.style = style(); return; }
    var w = [], p = []; L.forEach(function (e) { e.plan.wires.forEach(function (x) { w.push([x, lit[e.key] ? -9 : x.u]); }); e.plan.poles.forEach(function (x) { p.push(x); }); });   // -9: this street is lit already, only a new one lights up
    now = L.length ? { sum: sum, O: base.O, C: base.C, list: L, wires: w.map(function (x) { return x[0]; }), pairs: w, posts: p, n: w.length, poles: p.length, data: pack(w, p), lan: L[0].lan, lit: L.every(function (e) { return lit[e.key]; }), t0: 0, style: style() } : null;
  }
  // the layer is the last one in slot "middle": after our houses and the trees, under every bar, name and face. Mapbox's own houses come after that
  // slot, and the lights leave no depth: a wall would paint over the end of a wire that hangs on it. So there the layer goes up to slot "top", in the
  // tilted view only. In the flat view one sees no walls, and the names of the streets stay above the lights
  function slotNow(m) { return now && m.getPitch() > 4 && now.list.some(function (e) { return !e.own; }) ? "top" : "middle"; }
  function order(m) {
    var std = K().std(m), s = slotNow(m), l; try {
      l = m.getLayer(ID); if (!l) { l = { id: ID, type: "custom", renderingMode: "3d", render: render, onRemove: freeGL }; if (std) { l.slot = s; m.addLayer(l); } else m.addLayer(l, K().before(m)); return; }
      if (std && l.slot !== s && m.setSlot) { m.setSlot(ID, s); l.slot = s; }
      var L = m.style._order || [], i = L.indexOf(ID); if (std && i >= 0 && L.slice(i + 1).some(function (id) { var x = m.getLayer(id); return x && x.slot === s; })) m.moveLayer(ID);
    } catch (e) { stats.err = String(e && e.message || e); }
  }
  function hook(m) {
    if (hooked === m) return; hooked = m; var last = 0;
    m.on("idle", function () {   // new houses came: look for the walls again
      if (!want || !base) return; order(m); var t = Date.now(), any = false; want.forEach(function (q) { var e = base.streets[q.key]; if (!e || !e.plan) { any = any || (!e && seen(m, q)); return; } if (e.D !== ours(m)) any = true; else if (!e.own && t - last > 2500 && (e.looks = (e.looks || 0) + 1) < 5) any = e.again = true; });
      if (any) { last = t; soon(60); }
    });
    m.on("sourcedata", function (x) { if (want && base && x && x.sourceId === "olnu-houses" && x.isSourceLoaded && want.some(function (q) { var e = base.streets[q.key]; return e && e.plan && e.D !== ours(m); })) soon(80); });   // "idle" can wait 40 s while the tree twinkles
    m.on("pitch", function () { var l = now && m.getLayer(ID); if (l && l.slot && l.slot !== slotNow(m)) order(m); });
    m.on("style.load", function () { if (want) W.setTimeout(update, 600); }); m.on("webglcontextrestored", function () { G = null; });
  }
  function where() {   // [lng, lat] of the wire in the middle: js/seasoncard.js "Visa på kartan"
    var q = now && now.list[0].plan.wires, c; if (!q) return null; c = q[Math.floor(q.length / 2)]; return [(now.O[0] + (c.a[0] + c.b[0]) / 2 / now.C - 0.5) * 360, Math.atan(Math.sinh(PI * (1 - 2 * (now.O[1] - (c.a[1] + c.b[1]) / 2 / now.C)))) / RAD];
  }

  W.STRINGS3D = {
    LAYER: ID, show: show, hide: hide, where: where,
    init: function (a) { if (api || !a || !a.map) return; api = a; a.map.on("click", tap); },
    _state: function () { var n = function (f) { return now ? now.list.reduce(function (s, e) { return s + f(e); }, 0) : 0; }; return Object.assign({ on: !!now, streets: now ? now.list.map(function (e) { return [e.key, e.plan.wires.length, e.plan.walls, e.plan.poles.length, e.houses, e.own ? "own" : "mapbox"].join(" "); }) : [], wires: now ? now.n : 0, walls: n(function (e) { return e.plan.walls; }), poles: now ? now.poles : 0, lanterns: !!(now && now.lan), bytes: now ? now.data.byteLength : 0 }, stats); },
    _plan: plan, _stretch: stretch, _ruler: ruler, _want: function () { return want; }, _relight: function () { lit = {}; if (now) now.sum = ""; update(); }, _join: join, _wall: wall, _pack: pack, _update: update, _spots: spots, _now: function () { return now; }
  };
  if (W.PN && W.PN.mod) W.PN.mod("STRINGS3D");
})();
