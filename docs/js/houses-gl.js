/* PintsNow — HOUSESGL: draws the houses with their true roofs. window.HOUSESGL, used by js/houses3d.js only.
   Owner 2 Jan 2027: "I want everything to look really good, right? So you can put a lot of work into these buildings" and "you have to look into
   the speed of things". Mapbox's own building layer can only put one roof of 3.5 m on a whole outline. Here:
   - js/housemesh.js makes the triangles (walls, real roofs, boards, chimneys: pure geometry, 24 bytes for a corner), js/houses3d.js skin() the
     colours, this file the picture: windows with frames, a few lamps, the sun of js/houses3d.js, and the warm light of a bar house.
   - The town is cut into CELLS of about 280 m. A cell is made once and kept, so a walk through the town only makes the new cells at the edge.
     Cells are made in slices of SLICE ms, nearest first, between two frames: the map never stops for it.
   - The swap is never seen: the plain blocks stay until all cells of a view are ready, then houses3d.js takes them away.
   - Near (NEAR m): all details. Farther: walls and roofs only. Beyond the radius: Mapbox's plain blocks in the same colours.
   - Windows are drawn by the shader, not by triangles. Smaller than about 3 pixels they melt into the wall, so nothing flickers when the map moves.
   - A bar house: warm walls and roof, nearly all windows lit, shop windows at the street, bright at the foot of the wall, and a soft light on the
     ground that follows its walls (never a circle).
   - Switch: localStorage "pn_mesh" = "0" or PN.CFG.housemesh === false = today's way (Mapbox's building layer). No WebGL 2, a shader that does
     not compile, or an error while drawing = the same way back (ok() is false). Nothing moves here, so reduced motion needs nothing. */
(function () {
  "use strict";
  var W = window, RAD = Math.PI / 180, CIRC = 40075016.69, KY = 110540, ID = "olnu-houses-gl";
  var CELL = [0.0025, 0.005], SLICE = 5, STEP = 12, NEAR = 380, KEEP = 110, KEEP_B = 16e6, MAX_TRI = 150000;
  var gm = null, G = null, bad = "", cells = {}, show = {}, next = null, ripe = null, tag = null, keys = [], queue = [], timer = 0, last = 0, look = null, tick = 0, fid = 0;
  var stats = { cells: 0, made: 0, ms: 0, max: 0, tri: 0, calls: 0, wait: 0, err: "" };

  function mx(lng) { return lng / 360 + 0.5; }
  function my(lat) { return 0.5 - Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)) / (2 * Math.PI); }
  function now() { return W.performance.now(); }
  function allowed() {
    try { if (W.localStorage.getItem("pn_mesh") === "0") return false; } catch (e) {}
    try { if (W.PN && W.PN.CFG && W.PN.CFG.housemesh === false) return false; } catch (e) {}
    return !!W.HOUSEMESH;
  }
  function gl2(m) { try { var g = m.painter.context.gl; return !!(g && g.createVertexArray && g.drawArraysInstanced); } catch (e) { return false; } }
  function ok(m) { return !bad && allowed() && (!m || gl2(m)); }

  /* ---------- the shader ---------- */
  var HEAD = "#version 300 es\nprecision highp float;\n";
  var VS = HEAD + "layout(location=0) in vec3 a_p;layout(location=1) in float a_t;layout(location=2) in vec3 a_n;layout(location=3) in vec2 a_w;layout(location=4) in vec4 a_c;layout(location=5) in vec4 a_s;" +
    "uniform mat4 u_m;uniform vec3 u_sun,u_amb,u_dir;uniform float u_glow;out vec3 v_c,v_l;out vec2 v_w;out float v_z;flat out vec4 v_s;flat out float v_t;" +
    "void main(){vec3 p=a_p/16.;vec3 lit=pow(u_amb+u_dir*max(dot(normalize(a_n),u_sun),0.),vec3(1./2.2));" +
    "v_l=(u_glow+(1.-u_glow)*lit)*mix(.58,1.,a_c.a);v_c=a_c.rgb;v_w=a_w/256.;v_z=p.z;v_s=a_s;v_t=a_t;gl_Position=u_m*vec4(p,1.);}";
  // v_s: seed, share of lit windows, light from inside (bars), lamp colour + 16 for a bar
  var FS = HEAD + "in vec3 v_c,v_l;in vec2 v_w;in float v_z;flat in vec4 v_s;flat in float v_t;uniform vec3 u_sky,u_lamp[4];uniform float u_dark;out vec4 o;" +
    "float rnd(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}" +
    "float box(vec2 f,vec2 a,vec2 b,vec2 w){vec2 x=smoothstep(a-w,a+w,f)*(1.-smoothstep(b-w,b+w,f));return x.x*x.y;}" +
    "void main(){float bar=step(15.5,v_s.w),inl=v_s.z/255.,lit=v_s.y/255.;vec3 c=v_c*mix(v_l,vec3(1.),inl*(v_t>.5&&v_t<1.5?.62:.45));" +
    // light at the foot of a bar's wall: it falls out of the door and the windows on the street
    "if(bar>.5&&(v_t<.5||v_t>2.5))c=mix(c,vec3(1.,.83,.5),inl*.62*exp(-v_z/4.6));" +
    "if(v_t<.5){vec2 w=fwidth(v_w)*.75,f=fract(v_w),id=floor(v_w);float shop=bar*step(v_w.y,1.),far=smoothstep(.16,.42,max(w.x,w.y));" +
    "vec2 a=mix(vec2(.28,.32),vec2(.09,.10),shop),b=mix(vec2(.72,.80),vec2(.91,.82),shop),r=mix(vec2(.055,.05),vec2(.03,.03),shop);" +
    "float win=box(f,a,b,w),frame=box(f,a-r,b+r,w)-win,k=rnd(id+v_s.x*vec2(3.7,1.9)+.5),on=step(k,lit),bright=.74+.26*fract(k*57.);" +
    "int l=int(mod(v_s.w,16.));vec3 lamp=l>0?u_lamp[l-1]:u_lamp[0];vec3 glass=mix(v_c*v_l*.5,u_sky,.42);" +
    // behind a lit window: a little lighter at the top (the lamp), the bars of the frame in the middle when one is near
    "vec3 room=lamp*bright*(.88+.16*smoothstep(a.y,b.y,f.y));float mid=(1.-far)*(1.-shop)*(1.-smoothstep(.0,.02+w.x,abs(f.x-.5)))*step(w.x,.06);" +
    "vec3 pane=mix(glass,room,on*u_dark);vec3 fr=mix(c*1.22+.03,lamp,bar*.5);pane=mix(pane,fr,mid*.8);" +
    "vec3 near=mix(mix(c,fr,frame*.85),pane,win);float part=(b.x-a.x)*(b.y-a.y);vec3 avg=mix(c,mix(glass,lamp*.88,lit*u_dark),part);c=mix(near,avg,far);}" +
    "o=vec4(c,1.);}";
  // the light on the ground round a bar: v_d = 0 at the wall, 1 where it ends
  var VSG = HEAD + "layout(location=0) in vec4 a_g;uniform mat4 u_m;out float v_d;flat out float v_k;void main(){v_d=a_g.z;v_k=a_g.w;gl_Position=u_m*vec4(a_g.xy,.14,1.);}";
  var FSG = HEAD + "in float v_d;flat in float v_k;uniform vec3 u_g;out vec4 o;void main(){float q=1.-clamp(v_d,0.,1.);o=vec4(u_g*v_k*q*q*(.35+.65*q),0.);}";

  function setup(gl) {
    var k = W.TREES3D && W.TREES3D.kit, g = { gl: gl, bits: gl.getParameter(gl.DEPTH_BITS) || 24, house: k.program(gl, VS, FS), glow: k.program(gl, VSG, FSG) }; return g;
  }
  function free(c) { var g = G && G.gl; if (c && c.vao && g && !g.isContextLost()) { g.deleteVertexArray(c.vao); g.deleteBuffer(c.buf); if (c.gvao) { g.deleteVertexArray(c.gvao); g.deleteBuffer(c.gbuf); } } if (c) { c.vao = c.gvao = null; c.up = false; } }
  function upload(gl, c) {
    c.vao = gl.createVertexArray(); c.buf = gl.createBuffer(); gl.bindVertexArray(c.vao); gl.bindBuffer(gl.ARRAY_BUFFER, c.buf); gl.bufferData(gl.ARRAY_BUFFER, c.data, gl.STATIC_DRAW);
    [[0, 3, gl.SHORT, false, 0], [1, 1, gl.SHORT, false, 6], [2, 3, gl.BYTE, true, 8], [3, 2, gl.UNSIGNED_SHORT, false, 12], [4, 4, gl.UNSIGNED_BYTE, true, 16], [5, 4, gl.UNSIGNED_BYTE, false, 20]].forEach(function (a) { gl.enableVertexAttribArray(a[0]); gl.vertexAttribPointer(a[0], a[1], a[2], a[3], 24, a[4]); });
    if (c.glow && c.glow.length) { c.gvao = gl.createVertexArray(); c.gbuf = gl.createBuffer(); gl.bindVertexArray(c.gvao); gl.bindBuffer(gl.ARRAY_BUFFER, c.gbuf); gl.bufferData(gl.ARRAY_BUFFER, c.glow, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0); }
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); c.up = true;
  }

  /* ---------- draw ---------- */
  // is the box of a cell (metres from its middle) in the picture? All corners outside the same side = no
  function seen(m, c) {
    var out = [0, 0, 0, 0, 0], i, x, y, z, w; for (i = 0; i < 8; i++) { x = i & 1 ? c.hx : -c.hx; y = i & 2 ? c.hy : -c.hy; z = i & 4 ? 60 : 0; w = m[3] * x + m[7] * y + m[11] * z + m[15]; var X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13]; if (X < -w) out[0]++; if (X > w) out[1]++; if (Y < -w) out[2]++; if (Y > w) out[3]++; if (w < 0) out[4]++; }
    return out.every(function (n) { return n < 8; });
  }
  function render(gl, M) {
    if (bad || !gm || !look) return; var z = gm.getZoom(); if (z < look.zMin) return;
    try {
      if (!G || G.gl !== gl) { G = setup(gl); Object.keys(cells).forEach(function (k) { cells[k].vao = cells[k].gvao = null; cells[k].up = false; }); }
      var K = W.TREES3D.kit, u = G.house.u, L = look, tri = 0, calls = 0, glow = []; gl.useProgram(G.house.p); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
      gl.uniform3fv(u.u_sun, K.SUN); gl.uniform3fv(u.u_amb, L.amb); gl.uniform3fv(u.u_dir, L.dir); gl.uniform1f(u.u_glow, L.glow); gl.uniform3fv(u.u_sky, L.sky); gl.uniform3fv(u["u_lamp[0]"], L.lamps); gl.uniform1f(u.u_dark, L.dark ? 1 : 0);
      keys.forEach(function (k) {
        var c = cells[k]; if (!c || !c.n) return; var m = K.local(M, c.O, c.C); if (!seen(m, c)) return; if (!c.up) upload(gl, c);
        // A warm coat lies 12 cm outside its house: enough for a depth of 24 bits also far away. It is pulled only a hair towards the eye (a strong pull let
        // it shine through the corner of the house next door); a phone with 16 bits needs one step
        if (c.warm) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(0, G.bits < 24 ? -1 : -30); }
        gl.uniformMatrix4fv(u.u_m, false, m); gl.bindVertexArray(c.vao); gl.drawArrays(gl.TRIANGLES, 0, c.n); tri += c.n / 3; calls++; if (c.gvao) glow.push([c, m]);
        if (c.warm) { gl.polygonOffset(0, 0); gl.disable(gl.POLYGON_OFFSET_FILL); }
      });
      if (glow.length && L.dark) {   // light adds to what is there, two lights never get brighter than one (screen)
        gl.useProgram(G.glow.p); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); gl.uniform3fv(G.glow.u.u_g, L.warm);
        glow.forEach(function (x) { gl.uniformMatrix4fv(G.glow.u.u_m, false, x[1]); gl.bindVertexArray(x[0].gvao); gl.drawArrays(gl.TRIANGLES, 0, x[0].glow.length / 4); calls++; }); gl.depthMask(true); gl.disable(gl.BLEND);
      }
      gl.bindVertexArray(null); stats.tri = tri; stats.calls = calls;
    } catch (e) { bad = String(e && e.message || e).slice(0, 160); stats.err = bad; try { console.warn("olnu houses-gl", bad); } catch (x) {} if (look && look.fail) W.setTimeout(look.fail, 0); }
  }

  /* ---------- the light on the ground: a band round the outline, r metres wide. At an outer corner it is round, at an inner corner the two bands
     meet on the line between the walls (they made a bright ray there when they lay on each other) ---------- */
  function area(P) { for (var a = 0, i = 0, n = P.length; i < n; i++) { var p = P[i], q = P[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
  // the outline without its small steps and bays (short walls threw thin rays on the ground): the hull when the house nearly fills it, else no corner
  // that is less than 2.4 m out of line. Between that line and the real wall the light is full (the strip of FILL metres inside, in band())
  var FILL = 3;
  function calm(P) {
    if (area(P) < 0) P = P.slice().reverse(); var S = P.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }), half = function (L) { var h = []; L.forEach(function (p) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(p); }); h.pop(); return h; }, H = half(S).concat(half(S.reverse()));
    var A = area(P), tol = Math.min(2.4, 0.1 * Math.sqrt(Math.abs(A))), out = area(H) < A * 1.28 ? H : P.slice();
    while (out.length > 4) { var n = out.length, best = -1, d0 = tol; for (var i = 0; i < n; i++) { var a = out[(i + n - 1) % n], p = out[i], b = out[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l; if (d < d0) { d0 = d; best = i; } } if (best < 0) break; out.splice(best, 1); }
    return out;
  }
  function band(P, r, k, out) {
    var n = P.length, i; if (area(P) < 0) P = P.slice().reverse();
    var N = P.map(function (p, j) { var q = P[(j + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; }), put = function (x, y, d) { out.push(x, y, d, k); };
    var turn = P.map(function (p, j) { var m = N[(j + n - 1) % n], e = N[j]; return Math.atan2(m[0] * e[1] - m[1] * e[0], m[0] * e[0] + m[1] * e[1]); }), L = P.map(function (p, j) { var q = P[(j + 1) % n]; return Math.hypot(q[0] - p[0], q[1] - p[1]); });
    for (i = 0; i < n; i++) {
      var a = P[i], k2 = (i + 1) % n, b = P[k2], m = N[i], len = L[i], dx = -m[1], dy = m[0], in0 = turn[i] < 0 ? r * Math.tan(Math.min(2.6, -turn[i]) / 2) : 0, in1 = turn[k2] < 0 ? r * Math.tan(Math.min(2.6, -turn[k2]) / 2) : 0, q = in0 + in1 > len ? len / (in0 + in1) : 1;
      var A = [a[0] + m[0] * r * q + dx * in0 * q, a[1] + m[1] * r * q + dy * in0 * q], E = [b[0] + m[0] * r * q - dx * in1 * q, b[1] + m[1] * r * q - dy * in1 * q];   // dx, dy = along the wall; q < 1: a short wall in a notch, its light ends where the two lines meet
      put(a[0], a[1], 0); put(b[0], b[1], 0); put(E[0], E[1], q); put(a[0], a[1], 0); put(E[0], E[1], q); put(A[0], A[1], q);
      put(a[0], a[1], 0); put(a[0] - m[0] * FILL, a[1] - m[1] * FILL, 0); put(b[0] - m[0] * FILL, b[1] - m[1] * FILL, 0); put(a[0], a[1], 0); put(b[0] - m[0] * FILL, b[1] - m[1] * FILL, 0); put(b[0], b[1], 0);
      var dt = turn[k2]; if (dt < 0.05) continue; var t0 = Math.atan2(m[1], m[0]), s = Math.max(1, Math.ceil(dt / 0.5));
      for (var j = 0; j < s; j++) { var t1 = t0 + dt * j / s, t2 = t0 + dt * (j + 1) / s; put(b[0], b[1], 0); put(b[0] + Math.cos(t1) * r, b[1] + Math.sin(t1) * r, 1); put(b[0] + Math.cos(t2) * r, b[1] + Math.sin(t2) * r, 1); }
    }
    return out;
  }

  /* ---------- cells ---------- */
  function keyOf(p) { return Math.floor(p[1] / CELL[0]) + "_" + Math.floor(p[0] / CELL[1]); }
  function mid(k) { var q = k.replace(/^b/, "").split("_"); return [(+q[1] + 0.5) * CELL[1], (+q[0] + 0.5) * CELL[0]]; }
  // list -> { key: [items] }; an item = { f } or a warm one { f, bar, part }
  function group(list, pre) { var o = {}; list.forEach(function (x) { var k = (pre || "") + (x.f._ck || (x.f._ck = keyOf(x.f.geometry.coordinates[0][0]))); (o[k] || (o[k] = [])).push(x); }); return o; }
  function sigOf(items, lod) { var n = 0; items.forEach(function (x) { if (!x.f._gid) x.f._gid = ++fid; n = (n * 31 + x.f._gid + (x.bar || 0) * 7919) % 2147483647; }); return items.length + ":" + n + ":" + lod + ":" + look.sig; }
  // about how many triangles a house costs, from its corners and wings (measured in Ludvika and Falun: within 15 %). A block in Stockholm has many more than a villa
  function cost(f, lod) { var n = f._nc || (f._nc = f.geometry.coordinates.reduce(function (a, r) { return a + r.length - 1; }, 0)), b = f.x ? f.x.list.length : f.properties.r === 1 || f.properties.r === 2 ? 1 : 0; return lod ? n * 5 + b * 14 : n * 3 + b * 10; }
  // which cells of the town get real houses: the middle of the cell within R metres of c (and never more than MAX_TRI triangles, nearest first)
  function plan(list, c, R, weak) {
    var g = group(list), kx = 111320 * Math.cos(c[1] * RAD), out = {}, tri = 0, D = Object.keys(g).map(function (k) { var q = mid(k); return [Math.max(0, Math.hypot((q[0] - c[0]) * kx, (q[1] - c[1]) * KY) - 140), k]; }).sort(function (a, b) { return a[0] - b[0]; });
    D.forEach(function (d) { if (d[0] > R) return; var lod = d[0] < (weak ? NEAR * 0.4 : NEAR) ? 1 : 0; tri += g[d[1]].reduce(function (n, x) { return n + cost(x.f, lod); }, 0); if (tri > (weak ? MAX_TRI * 0.4 : MAX_TRI)) return; out[d[1]] = { items: g[d[1]], lod: lod, d: d[0] }; }); return out;
  }
  // A cell is made in steps of STEP houses, so one step never takes long (a cell in the middle of Falun has 150 houses). true = the cell is ready
  function make(k, x) {
    var q = mid(k), t0 = now(), warm = k.charAt(0) === "b", n = x.items.length, at = x.at || 0, part = x.items.slice(at, at + STEP), C = CIRC * Math.cos(q[1] * RAD);
    (x.bufs || (x.bufs = [])).push(W.HOUSEMESH.build(part, look.fn, { lng: q[0], lat: q[1], near: x.lod ? 1e9 : -1, skin: look.skin })); x.at = at + STEP; var ms = now() - t0;
    if (x.at < n) { stats.ms += ms; stats.max = Math.max(stats.max, ms); return false; }
    var size = x.bufs.reduce(function (a, r) { return a + r.n; }, 0), all = new Uint8Array(size * 24), o = 0; x.bufs.forEach(function (r) { all.set(new Uint8Array(r.buf), o); o += r.n * 24; });
    var c = { n: size, data: all, O: [mx(q[0]), my(q[1])], C: C, sig: x.sig, lod: x.lod, up: false, vao: null, hx: CELL[1] / 720 * C + 90, hy: CELL[0] / 2 * KY + 90, at: ++tick, warm: warm, glow: null }; x.bufs = null; x.at = 0;
    if (warm) { var out = []; x.items.forEach(function (i) { var ring = (i.part || i.f.geometry.coordinates[0]).slice(0, -1).map(function (p) { return [(mx(p[0]) - c.O[0]) * C, -(my(p[1]) - c.O[1]) * C]; }); band(calm(ring), [4, 6, 9, 12, 15][i.bar], [0.3, 0.4, 0.62, 0.76, 0.9][i.bar], out); }); c.glow = new Float32Array(out); }
    free(cells[k]); cells[k] = c; ms = now() - t0; stats.made++; stats.ms += ms; stats.max = Math.max(stats.max, ms); return true;
  }
  // A turn takes SLICE ms. When the phone is busy with the picture, our next turn comes late (250 ms on a slow one): then a turn may take a third of that pause,
  // 40 ms at most. Without this the roofs needed 10 s longer on a slow phone (2 Jan 2027).
  function work() {
    timer = 0; if (!look || bad) return; var t0 = now(), room = Math.max(SLICE, Math.min(40, last ? (t0 - last) * 0.33 : 0)); last = 0;
    try { while (queue.length && now() - t0 < room) { if (make(queue[0][0], queue[0][1])) queue.shift(); } } catch (e) { bad = String(e && e.message || e).slice(0, 160); stats.err = bad; try { console.warn("olnu houses-gl", bad); } catch (q) {} if (look.fail) look.fail(); return; }
    stats.wait = queue.length; if (queue.length) { last = now(); timer = W.setTimeout(work, 8); return; }
    if (next) { ripe = next; next = null; if (look.ready) look.ready(tag); }   // ripe: every cell of this set is made. A newer set can come before the swap: it waits for its own turn
  }
  function draws() { keys = Object.keys(show); }   // the new cells wait for the swap: before it the plain blocks still stand there, and two walls in one place flicker
  // want = plan() of the houses, warm = the bar houses. ready(t) is called when all of them are made; nothing changes in the picture before that.
  function feed(want, warm, t) {
    var all = {}, q = []; Object.keys(want).forEach(function (k) { all[k] = want[k]; }); var b = group(warm, "b"); Object.keys(b).forEach(function (k) { all[k] = { items: b[k], lod: 1, d: 0 }; });
    Object.keys(all).forEach(function (k) { var x = all[k], c = cells[k]; x.sig = sigOf(x.items, x.lod); if (c) c.at = ++tick; if (!c || (c.sig !== x.sig && !(c.lod > x.lod && c.sig === sigOf(x.items, c.lod)))) q.push([k, x]); });
    q.sort(function (a, c) { return a[1].d - c[1].d; }); queue = q; next = all; tag = t || null; stats.cells = Object.keys(all).length; stats.wait = q.length; draws(); W.clearTimeout(timer); timer = W.setTimeout(work, 0);
  }
  // the plain blocks outside the new cells are drawn now: the old cells can go
  function commit() {
    if (!ripe) return; show = ripe; ripe = null; draws(); // what is out of the picture stays for the way back: KEEP cells and KEEP_B bytes at most (the same again on the graphics card), the oldest goes first
    var all = Object.keys(cells), n = all.length, sum = all.reduce(function (s, q) { return s + cells[q].data.length; }, 0), k = all.filter(function (q) { return !show[q]; }).sort(function (a, b) { return cells[a].at - cells[b].at; });
    while (k.length && (n > KEEP || sum > KEEP_B)) { var d = k.shift(); sum -= cells[d].data.length; n--; free(cells[d]); delete cells[d]; } stats.bytes = sum; if (gm) gm.triggerRepaint();
  }

  /* ---------- the layer ---------- */
  // o: { slot, before, zMin, sig, skin (for js/houses3d.js skin()), fn, amb, dir, glow, sky, lamps, warm, dark, ready, fail }
  function ensure(m, o) {
    if (!ok(m) || !(W.TREES3D && W.TREES3D.kit)) return false; if (gm !== m) { gm = m; show = {}; next = ripe = null; queue = []; keys = []; }
    look = o; if (!m.getLayer(ID)) { var l = { id: ID, type: "custom", renderingMode: "3d", render: render, onRemove: function () {} }; var ord = m.style && m.style.order || [], up = ["olnu-landmarks", "olnu-trees", "olnu-strings"].filter(function (x) { return m.getLayer(x); }).sort(function (a, b) { return ord.indexOf(a) - ord.indexOf(b); })[0];   // twigs and lights are see-through: they must come after the houses
      if (o.slot) { l.slot = o.slot; m.addLayer(l, up); } else m.addLayer(l, up || o.before); if (!m._pnHgl) { m._pnHgl = true; m.on("webglcontextrestored", function () { G = null; }); } }
    return true;
  }
  function drop(m) { try { if (m.getLayer(ID)) m.removeLayer(ID); } catch (e) {} show = {}; next = ripe = null; queue = []; keys = []; W.clearTimeout(timer); }

  W.HOUSESGL = {
    LAYER: ID, ok: ok, ensure: ensure, plan: plan, feed: feed, commit: commit, drop: drop, drawn: function () { return Object.keys(show).length > 0; }, busy: function () { return !!(next || ripe); }, key: keyOf, has: function (p) { var k = keyOf(p); return !!(show[k] && cells[k] && cells[k].n); },   // is the house with this first corner drawn here? (tests)
    why: function () { return bad; }, sig: function () { return look ? look.sig : ""; }, _state: function () { return Object.assign({ shown: Object.keys(show).length, kept: Object.keys(cells).length, houses: Object.keys(show).reduce(function (n, k) { return n + show[k].items.length; }, 0) }, stats); }, _band: band, _calm: calm, _cost: cost, _shown: function () { return keys.slice(); }, _made: function (k) { return !!(cells[k] && cells[k].n); }, _group: group, _reset: function () { bad = ""; }
  };
  if (W.PN && W.PN.mod) W.PN.mod("HOUSESGL");
})();
