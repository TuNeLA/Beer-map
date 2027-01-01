/* PintsNow — STRINGS3D: the strings of light that hang between the houses over the shopping street. window.STRINGS3D.
   Owner 2 Jan 2027 (I-198): "they look fine from a 2D view, but on a 3D view, they're laying on the ground ... Could we make them hang
   between the buildings with a curve?"
   - js/seasonmap.js says WHICH street and when: Christmas and New Year = warm white bulbs, Lunar New Year = red lanterns. This file
     finds WHERE the wires hang and draws them.
   - plan() is pure maths. The pieces of the street become one line. From it we look to the left and to the right for the wall of a house
     (our own houses, else the ones of Mapbox). A wire goes from wall to wall, zigzag, 4 to 6.6 m up, never higher than the wall and
     never through a house. No house there = a thin pole. A side street = nothing, so no pole stands on a road.
   - Drawing: ONE custom layer in slot "middle" with the depth of the houses, so a house in front hides the wire, and every bar, name and
     face lies above it. 10 numbers for a wire: the curve, the bulbs and how many of them one sees at this zoom are made on the
     graphics card. 2 draw calls. No work when the map moves, no repaint when it stands still.
   - Colour: warm white, never amber. Amber is for bars and for streets with people (DESIGN.md), so no light falls on the ground.
   - The first time, the street lights up from one end to the other (1.6 s), then it is still. Reduced motion: at once. */
(function () {
  "use strict";
  var W = window, PI = Math.PI, RAD = PI / 180, ID = "olnu-strings";
  var TOP = 6.6, LOW = 4, POLE = 6, OUT = 7.5, CAP = 520, FAR = 32;   // metres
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
  function grow(c, L) {   // add the piece that goes on straight where c ends, again and again
    for (var n = 0; n < 80 && size(c) < 2500; n++) {
      var e = c[c.length - 1], R = ruler(c), t = dir(R, R.len - 5, 5), best = null;
      L.forEach(function (l) { [l, l.slice().reverse()].forEach(function (p) {
        var q = near(p, e); if (q.d > 7) return; var rest = [q.q].concat(p.slice(q.i)), r = size(rest); if (r < 3) return;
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
    var d = hyp(b[0] - a[0], b[1] - a[1]), n = [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; if (d < 5 || d > I.long || (I.tree && near([a, b], I.tree).d < 5)) return false;
    return !wall(I.houses, [a[0] + n[0] * 0.5, a[1] + n[1] * 0.5], n, d - 1, Math.min(a[2], b[2]) - 2.5);
  }

  /* ---------- plan: the street + the houses + the other streets + the bars -> wires and poles ---------- */
  // I = { lines, houses, roads, bars, tree: [x, y] or null, from: [x, y] or null (where the first hook was: the wires stay where they are when more map comes) }
  function plan(I) {
    var out = { wires: [], poles: [], walls: 0, from: I.from || null }, best = null;
    join(I.lines).forEach(function (c) { var e = c[c.length - 1], w; if (e[0] - c[0][0] + (e[1] - c[0][1]) * 0.3 < 0) c.reverse(); w = stretch(ruler(c), I); if (w && (!best || w.v > best.v)) best = w; });   // always from west to east: the same sides each time
    if (best) hang(best, { houses: close(I.houses, best, function (o) { return o.b; }), roads: close(I.roads.concat(I.lines), best, box), bars: I.bars, tree: I.tree, from: I.from, wide: best.wide, reach: best.reach, step: Math.max(12, Math.min(18, best.wide * 0.45)), long: Math.max(30, best.wide + 12), top: TOP + Math.max(0, best.wide - 20) * 0.12 }, out); out.walls = out.wires.filter(function (x) { return !x.pa && !x.pb; }).length; return out;
  }
  function box(l) { var b = [1e9, 1e9, -1e9, -1e9]; l.forEach(function (p) { b = [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])]; }); return b; }
  function close(L, w, f) { var p = [], s, b; for (s = w.a; s < w.b + 9; s += 9) p.push(at(w.R, s)); b = box(p); return L.filter(function (x) { var q = f(x); return q[0] < b[2] + 30 && q[2] > b[0] - 30 && q[1] < b[3] + 30 && q[3] > b[1] - 30; }); }   // only what stands near this part
  // the best part of the street, CAP metres at most: houses on both sides, bars and restaurants beside it. wide = metres from wall to wall, as a rule
  function stretch(R, I) {
    var v = [], D = 6, n = Math.floor(R.len / D), H = close(I.houses, { R: R, a: 0, b: R.len }, function (o) { return o.b; }), w = [], W2 = [], i, j, s, best = null, half, reach;
    for (i = 0; i <= n; i++) { var p = at(R, i * D), t = dir(R, i * D, 6); w.push([1, -1].map(function (k) { var q = wall(H, p, [-t[1] * k, t[0] * k], FAR, 2.5); return q && q.d > 2.5 ? q.d : 99; })); if (w[i][0] + w[i][1] < 60) W2.push(w[i]); }
    half = [0, 1].map(function (k) { var l = W2.map(function (q) { return q[k]; }).sort(function (a, b) { return a - b; }); return l.length > n * 0.2 ? l[Math.floor(l.length / 2)] : 7; }); reach = half.map(function (d) { return Math.max(11, Math.min(FAR, d + 5)); });
    for (i = 0; i <= n; i++) { var c = at(R, i * D), b = 0; I.bars.forEach(function (q) { if (hyp(q[0] - c[0], q[1] - c[1]) < 40) b += 0.25; }); v.push((w[i][0] < reach[0] ? 0.4 : 0) + (w[i][1] < reach[1] ? 0.4 : 0) + Math.min(b, 0.8) - 0.38); }
    for (i = 0; i <= n; i++) for (j = i, s = 0; j <= n && (j - i) * D <= CAP; j++) { s += v[j]; if (j > i && (!best || s > best.v)) best = { v: s, a: i * D, b: j * D }; }
    if (best) { best.R = R; best.half = half; best.wide = half[0] + half[1]; best.reach = { 1: reach[0], "-1": reach[1] }; } return best;
  }
  function open(I, p, m) { return !I.roads.some(function (l) { return near(l, p).d < m; }) && !I.bars.some(function (b) { return hyp(b[0] - p[0], b[1] - p[1]) < 5; }); }
  // the places for one hook at s metres, the best first: on a wall, and last a pole. half = metres from the middle of the street to the hooks before
  function hooks(R, s, side, I, half) {
    var o = [], low = null, n = 0, k;
    [0, 1.5, -1.5, 3, -3, 4.5, -4.5].forEach(function (x) {
      if (s + x < 0 || s + x > R.len) return; var p = at(R, s + x), t = dir(R, s + x, 6), q = [-t[1] * side, t[0] * side], w = wall(I.houses, p, q, I.reach[side], 0); if (!w) return; n++; low = Math.max(low || 0, w.h);
      if (w.d >= 2.5 && w.h >= LOW + 0.5 && w.f > 0.6) o.push({ p: [p[0] + q[0] * w.d, p[1] + q[1] * w.d, Math.min(I.top, w.h - 0.5)], s: s + x, d: w.d, k: Math.abs(x) * 0.2 + (w.c < 0.8 ? 1 : 0) + (w.h < 5.5 ? 0.8 : 0) + Math.abs(w.d - half) * 0.12 });
    });
    o.sort(function (a, b) { return a.k - b.k; });
    for (k = 0; k < 5; k++) {   // a pole stands in front of a low house, never in a house or on a road
      var z = s + [0, 2, -2, 4, -4][k]; if (z < 0 || z > R.len) continue; var p = at(R, z), t = dir(R, z, 6), q = [-t[1] * side, t[0] * side], w = wall(I.houses, p, q, I.reach[side], 0), d = Math.max(5, Math.min(OUT, half)); if (w) d = Math.min(d, w.d - 0.7);
      var e = [p[0] + q[0] * d, p[1] + q[1] * d, n > 3 && low < 4.5 ? Math.max(4.4, low + 1) : POLE]; if (d >= 3 && !inside(I.houses, e) && open(I, e, 4.5)) { o.push({ p: e, s: z, d: d, pole: 1 }); break; }
    }
    return o;
  }
  // from the middle of the best part to both ends: wall, other side, wall ... Over a side street the wire is longer
  function hang(w, I, out) {
    var R = w.R, mid = I.from ? along(R, I.from) : (w.a + w.b) / 2, start = null, i, x;
    for (i = 0; i < 16 && !start; i++) { x = mid + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 3; if (x >= w.a && x <= w.b) start = hooks(R, x, 1, I, I.wide / 2)[0]; } if (!start) return; out.from = at(R, start.s);
    [1, -1].forEach(function (g) {
      var s = start.s, last = start, side = -1, half = start.d, n = 0;
      while (n++ < 90) {
        var got = null, k, j, L; for (k = 0; k < 3 && !got; k++) { x = s + g * (I.step + k * 7); if (x < w.a || x > w.b) break; L = hooks(R, x, side, I, half); for (j = 0; j < L.length && !got; j++) if (!last || free(I, last.p, L[j].p)) got = L[j]; if (!last) break; }
        if (!got) { s += g * I.step; last = null; if (s < w.a || s > w.b) return; continue; }
        if (last) wire(out, g > 0 ? last : got, g > 0 ? got : last, ((last.s + got.s) / 2 - w.a) / (w.b - w.a || 1));
        last = got; s = got.s; side = -side; half += (got.d - half) * 0.4;
      }
    });
  }
  function along(R, p) { for (var b = null, i = 1; i < R.c.length; i++) { var q = near([R.c[i - 1], R.c[i]], p); if (!b || q.d < b.d) b = { d: q.d, s: R.s[i - 1] + hyp(q.q[0] - R.c[i - 1][0], q.q[1] - R.c[i - 1][1]) }; } return b.s; }
  function wire(out, a, b, u) {
    var d = hyp(b.p[0] - a.p[0], b.p[1] - a.p[1]), lo = Math.min(a.p[2], b.p[2]); out.wires.push({ a: a.p, b: b.p, sag: Math.max(0.5, Math.min(0.12 * d, 3.6, lo - 3.2)), u: u, pa: a.pole, pb: b.pole });
    [a, b].forEach(function (h) { if (h.pole && !h.done) { h.done = 1; out.poles.push({ p: h.p, u: u }); } });
  }

  /* ---------- the houses beside the street: ours (js/map3d.js draws them from this source), and Mapbox's own where we have none ---------- */
  // the wall ends where the roof begins: a gable or a hip is the upper 3.6 m (js/houses3d.js wallH), a rim 1 m
  function wallTop(p) { return p.r === 1 || p.r === 2 ? p.h - 3.6 : p.r === 4 ? p.h - 1 : p.h; }
  function collect(m, P, o) {
    var H = [], cell = {}, B = [180, 90, -180, -90], D = 30;
    o.lines.forEach(function (l) {
      var q = l.map(P), R = ruler(q), s, a, b, p; l.forEach(function (c) { B = [Math.min(B[0], c[0]), Math.min(B[1], c[1]), Math.max(B[2], c[0]), Math.max(B[3], c[1])]; });
      for (s = 0; s <= R.len; s += D / 2) { p = at(R, s); for (a = -1; a < 2; a++) for (b = -1; b < 2; b++) cell[(Math.floor(p[0] / D) + a) + "_" + (Math.floor(p[1] / D) + b)] = 1; }
    });
    function take(g, h) {
      if (!g || !(h > 2)) return; (g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []).forEach(function (q) {
        var c = q[0][0]; if (c[0] < B[0] - 0.003 || c[0] > B[2] + 0.003 || c[1] < B[1] - 0.0015 || c[1] > B[3] + 0.0015) return;
        var r = q[0].map(P), b = box(r), x, y; for (x = Math.floor(b[0] / D); x <= b[2] / D; x++) for (y = Math.floor(b[1] / D); y <= b[3] / D; y++) if (cell[x + "_" + y]) { H.push({ r: r, h: h, b: b }); return; }
      });
    }
    function own(id, k) { try { var s = m.getSource(id); (s ? s._data.features : []).forEach(function (f) { var p = f.properties; if (!k || p.k === k) take(f.geometry, wallTop(p)); }); } catch (e) {} }
    own("olnu-houses"); own("olnu-bars3d", "house"); stats.own = H.length;
    if (H.length < 4 && o.tiles) o.tiles("building").forEach(function (f) { var p = f.properties || {}; if (p.underground !== "true" && !(+p.min_height > 3)) take(f.geometry, +p.height || 0); });
    return H;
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
    "o=vec4(mix(u_wire,u_pole,v_d.w)*a+u_warm*(g*g*g*.3*v_g*(1.-a)),a)*u_t.x;}";
  // 15 bulbs: 1 in the middle, then 2, 4 and 8 between them. A wire shows as many as have room on the screen, so it looks the same at each zoom
  var VSB = VIN + "out vec2 v_q;out vec4 v_r;void main(){vec4 A=u_m*vec4(i_a.xyz,1.),B=u_m*vec4(i_b.xyz,1.);float L=length((B.xy/B.w-A.xy/A.w)*u_v.xy)*.5/u_v.z,k=log2(max(L,.1)/3.6);" +
    "float on=lit()*smoothstep(a_v.y+.4,a_v.y+.95,k);vec3 p=P(a_v.x);p.z-=.15;vec4 c=nearer(p,1.);float m=u_v.w/c.w,r=max(.85*u_v.z,.1*m),R=max(4.4*u_v.z,.7*m);v_q=a_v.zw*R;v_r=vec4(r,R,on,i_c.y);" +
    "c.xy+=v_q*2./u_v.xy*c.w;gl_Position=min(A.w,min(B.w,c.w))<1e-4||i_c.x>.5||on*u_t.x<.01?vec4(2.,2.,2.,1.):c;}";
  var FSB = HEAD + "in vec2 v_q;in vec4 v_r;uniform vec4 u_t;uniform vec3 u_warm,u_core;out vec4 o;void main(){float d=length(v_q),c=1.-smoothstep(v_r.x-.6,v_r.x+.7,d),h=max(0.,1.-d/v_r.y);h*=h;" +
    "o=vec4(u_core*c+u_warm*(h*h*.5+h*.16)*(1.-c),c)*v_r.z*u_t.x;}";

  function corners() {   // a ribbon of 14 parts [place on the wire, side], then 15 bulbs [place on the wire, step, corner]
    var v = [], i, j, n; for (i = 0; i < 14; i++) [[i, -1], [i, 1], [i + 1, 1], [i, -1], [i + 1, 1], [i + 1, -1]].forEach(function (q) { v.push(q[0] / 14, q[1], 0, 0); });
    for (j = 0; j < 4; j++) for (n = 1 << j, i = 0; i < n; i++) [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(function (q) { v.push((2 * i + 1) / (2 * n), j, q[0], q[1]); });
    return new Float32Array(v);
  }
  function pack(p) {   // 10 numbers for each wire, then for each pole
    var v = []; p.wires.forEach(function (w, i) { v.push(w.a[0], w.a[1], w.a[2], w.sag, w.b[0], w.b[1], w.b[2], w.u, 0, (i * 0.618) % 1); }); p.poles.forEach(function (q) { v.push(q.p[0], q.p[1], 0, 0, q.p[0], q.p[1], q.p[2] + 0.1, q.u, 1, 0); }); return new Float32Array(v);
  }
  function setup(gl) {
    var g = { gl: gl, wire: K().program(gl, VSW, FSW), bulb: K().program(gl, VSB, FSB), still: gl.createBuffer(), inst: gl.createBuffer(), vao: gl.createVertexArray(), data: null };
    gl.bindVertexArray(g.vao); gl.bindBuffer(gl.ARRAY_BUFFER, g.still); gl.bufferData(gl.ARRAY_BUFFER, corners(), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, g.inst); [[1, 4, 0], [2, 4, 16], [3, 2, 32]].forEach(function (a) { gl.enableVertexAttribArray(a[0]); gl.vertexAttribPointer(a[0], a[1], gl.FLOAT, false, 40, a[2]); gl.vertexAttribDivisor(a[0], 1); }); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); return g;
  }
  function freeGL() { var g = G; G = null; if (!g || g.gl.isContextLost()) return; g.gl.deleteVertexArray(g.vao); [g.still, g.inst].forEach(function (b) { g.gl.deleteBuffer(b); }); [g.wire, g.bulb].forEach(function (x) { g.gl.deleteProgram(x.p); }); }
  var DARK = { "mb-dusk": 1, "mb-night": 1, "mb-dark": 1, "mb-navnight": 1, "mb-sat": 1 };
  function light(style) { return DARK[style] ? { warm: [1, 0.8, 0.5], core: [1, 0.95, 0.83], wire: [0.05, 0.06, 0.12], pole: [0.34, 0.37, 0.52] } : { warm: [0.25, 0.12, 0], core: [0.93, 0.6, 0.16], wire: [0.2, 0.2, 0.26], pole: [0.45, 0.45, 0.52] }; }
  function render(gl, M) {
    var k = K(), m = k && k.map(), z = m ? m.getZoom() : 0, t = 1; if (!now || !now.n || z <= Z0) return;
    if (!G || G.gl !== gl) { try { G = setup(gl); } catch (e) { stats.err = e.message; now = null; return; } }
    if (G.data !== now.data) { gl.bindBuffer(gl.ARRAY_BUFFER, G.inst); gl.bufferData(gl.ARRAY_BUFFER, now.data, gl.STATIC_DRAW); G.data = now.data; }
    if (!now.lit) { if (!now.t0) now.t0 = W.performance.now(); t = (W.performance.now() - now.t0) / 1600; if (t >= 1 || still()) { t = 1; now.lit = lit[now.key] = 1; } else m.triggerRepaint(); }
    var w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, L = k.local(M, now.O, now.C), P = m.getPitch() * RAD, B = m.getBearing() * RAD, c = light(now.style), fade = Math.min(1, (z - Z0) / (Z1 - Z0));
    gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.bindVertexArray(G.vao);
    [[G.wire, 0, 84, now.n + now.poles], [G.bulb, 84, 90, now.n]].forEach(function (d) {
      var u = d[0].u; gl.useProgram(d[0].p); gl.uniformMatrix4fv(u.u_m, false, L); gl.uniform4f(u.u_v, w, h, w / (m.getContainer().clientWidth || w), hyp(hyp(L[0], L[4]), L[8]) * w / 2); gl.uniform4f(u.u_t, fade * fade * (3 - 2 * fade), t * (2 - t), 0, 0);
      gl.uniform3f(u.u_cam, -Math.sin(B) * Math.sin(P), -Math.cos(B) * Math.sin(P), Math.cos(P)); gl.uniform3fv(u.u_warm, c.warm); if (u.u_core) gl.uniform3fv(u.u_core, c.core); if (u.u_wire) { gl.uniform3fv(u.u_wire, c.wire); gl.uniform3fv(u.u_pole, c.pole); }
      gl.drawArraysInstanced(gl.TRIANGLES, d[1], d[2], d[3]);
    });
    gl.depthMask(true); gl.bindVertexArray(null);
  }

  /* ---------- life: js/seasonmap.js calls show() at each look at the town ---------- */
  var Z0 = 14.7, Z1 = 15.2, G = null, want = null, now = null, lit = {}, tries = 0, timer = 0, hooked = null, stats = { plans: 0, ms: 0, own: 0, err: "" };
  function still() { var s = W.PNSeason; return !!(s && s.reduced && s.reduced()); }
  // o = { key: name of the street, lines: [[lng, lat] ...], roads, bars: [[lng, lat]], tree: [lng, lat] or null, tiles: function (layer) -> features }
  function show(o) { want = o; soon(0); }
  function hide() { want = null; W.clearTimeout(timer); if (now) { now = null; var m = K() && K().map(); if (m) m.triggerRepaint(); } }
  function soon(ms) { W.clearTimeout(timer); timer = W.setTimeout(update, ms); }
  function data(m) { try { return m.getSource("olnu-houses")._data; } catch (e) { return null; } }
  function update() {
    var k = K(), m = k && k.map(), o = want; if (!m || !m.style || !o || !o.lines.length) return; hook(m); order(m);
    var D = data(m), len = 0; o.lines.forEach(function (l) { len += l.length; }); var sig = [o.key, len, o.roads.length, String(o.tree), k.std(m)].join("|"); if (now && now.sig === sig && now.D === D && !tries) { paint(m); return; }
    var t0 = W.performance.now(), old = now && now.key === o.key ? now : null, O = old ? old.O : [k.mx(o.lines[0][0][0]), k.my(o.lines[0][0][1])], lat = Math.atan(Math.sinh(PI * (1 - 2 * O[1]))), C = k.CIRC * Math.cos(lat), P = function (p) { return [(k.mx(p[0]) - O[0]) * C, -(k.my(p[1]) - O[1]) * C]; }, all = function (l) { return l.map(P); };
    var H = collect(m, P, o); if (!H.length && ++tries < 6) { soon(900); return; }   // the houses come a little after the streets: no poles that turn into walls
    tries = 0; var p = plan({ lines: o.lines.map(all), houses: H, roads: o.roads.map(all), bars: all(o.bars), tree: o.tree ? P(o.tree) : null, from: old && old.from });
    now = { key: o.key, sig: sig, D: D, O: O, C: C, from: p.from, n: p.wires.length, poles: p.poles.length, walls: p.walls, data: pack(p), plan: p, houses: H.length, lit: lit[o.key], t0: old && old.t0, style: style() };
    stats.plans++; stats.ms = Math.round((W.performance.now() - t0) * 10) / 10; paint(m);
  }
  function style() { try { return W.BASEMAP.current(); } catch (e) { return ""; } }
  function paint(m) { now.style = style(); m.triggerRepaint(); }
  // the layer is the last one in slot "middle": after the houses and the trees, under every bar, name and face
  function order(m) {
    var std = K().std(m); try {
      if (!m.getLayer(ID)) { var l = { id: ID, type: "custom", renderingMode: "3d", render: render, onRemove: freeGL }; if (std) { l.slot = "middle"; m.addLayer(l); } else m.addLayer(l, K().before(m)); return; }
      var L = m.style._order || [], i = L.indexOf(ID); if (std && i >= 0 && L.slice(i + 1).some(function (id) { var x = m.getLayer(id); return x && x.slot === "middle"; })) m.moveLayer(ID);
    } catch (e) { stats.err = String(e && e.message || e); }
  }
  function hook(m) {
    if (hooked === m) return; hooked = m;
    m.on("idle", function () { if (!want || !now) return; order(m); if (now.D !== data(m) || (!stats.own && now.poles > 2 && (now.again = (now.again || 0) + 1) < 4)) { now.sig = ""; soon(60); } });   // new houses came: look for the walls again
    m.on("style.load", function () { if (want) W.setTimeout(update, 600); }); m.on("webglcontextrestored", function () { G = null; });
  }

  W.STRINGS3D = {
    LAYER: ID, show: show, hide: hide,
    _state: function () { return Object.assign({ on: !!now, key: now && now.key, wires: now ? now.n : 0, walls: now ? now.walls : 0, poles: now ? now.poles : 0, houses: now ? now.houses : 0, bytes: now ? now.data.byteLength : 0 }, stats); },
    _plan: plan, _join: join, _wall: wall, _pack: pack, _update: update, _now: function () { return now; }
  };
  if (W.PN && W.PN.mod) W.PN.mod("STRINGS3D");
})();
