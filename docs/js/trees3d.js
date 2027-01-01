/* PintsNow — TREES3D: every real tree of a town, in 3D. window.TREES3D.
   Owner 1 Jan 2027: "You have to make sure that the buildings are the best" and "Take inspiration from Snapchat". The houses are
   done (js/houses3d.js); trees between them make a real town: the lake park, a row along a street, the gardens.
   - Data: docs/trees/ (scripts/trees-tops.py + scripts/trees.mjs): place, height, crown width and kind of each tree from Boverket's 1 m
     tree map and NMD (Naturvårdsverket). 4 bytes for a tree, one file for about 1 km2. A town without files has no trees.
   - Drawing: ONE custom layer with our own small shader, because the app's map runs without Mapbox's 3D light (js/basemap.js
     look()) and a model layer needs that light. Low-poly shapes, made here, no model files: spruce = tiers, pine = bare red stem with a flat
     crown, birch = white stem, other leaf trees = a round crown. The houses hide a tree and a tree hides a house (same depth).
   - The sun is the sun of js/houses3d.js: the same lit side, and a shadow on the ground in the same direction.
   - Season, by date: leaf trees are bare in winter (stem, branches, a soft cloud of twigs), fresh green in May, green in summer, yellow and
     red in autumn. Snow on the ground (js/seasonclock.js wx.fallen) = snow on the trees. Nothing moves.
   - Bars win: no tree within 20 m of a bar or a restaurant, and no tall tree right in front of one in the tilted view.
   - Cost: only the trees in the view, three levels of detail by size on the screen, never more than MAX_TRI triangles. They grow out
     of the ground between zoom Z0 and Z1. A weak phone (PNSeason.light(), or slow frames while the map moves: frame()) gets fewer and
     simpler ones. Data Saver, "Levande karta: av", localStorage "pn_trees" = "0" or PN.CFG.trees === false = none. */
(function () {
  "use strict";
  var W = window, RAD = Math.PI / 180, CIRC = 40075016.69, ID = "olnu-trees";
  var Z0 = 14.2, Z1 = 15, MAX_TRI = 52000, CAP = 3200, BAR_M = 20, MAX_TILES = 16;   // GL zoom = Leaflet zoom - 1
  var D = [0.01, 0.02], CROWN = [1.5, 2.4, 3.5, 5], H0 = 3, HS = 0.55;               // the packing of scripts/trees.mjs
  var map = null, gm = null, hooked = null, ix = null, ixP = null, tiles = {}, order = [], G = null, fed = null, moveT = 0, sigT = "", credit = false;
  var stats = { feeds: 0, ms: 0, n: 0, tri: 0, seen: 0, err: "" };

  function S() { return W.PNSeason; }
  function glm() { try { var b = W.BASEMAP; return b && b.isMapbox() && b.mapbox() ? b.mapbox().getMapboxMap() : null; } catch (e) { return null; } }
  function style() { try { return W.BASEMAP.current(); } catch (e) { return ""; } }
  function light() { try { if (slow > 1) return true; return !!(S() && S().light()); } catch (e) { return false; } }
  // No iPhone tells us how strong it is, so we look at the frames while the map moves: 30 of them, the middle one slower than 40 ms (25 a second)
  // = the trees give way first: half the triangles, next time the version for weak phones. Only down, until the app opens again.
  var slow = 0, times = [], lastF = 0;
  function frame() {
    var t = W.performance.now(), dt = t - lastF; lastF = t; if (slow > 1 || W.__PN_LIGHT === false || dt > 400 || !gm.isMoving()) return;
    times.push(dt); if (times.length < 30) return; var mid = times.sort(function (a, b) { return a - b; })[15]; times = []; if (mid > 40) { slow++; W.setTimeout(function () { update(true); }, 0); }
  }
  function allowed() {
    try { if (W.localStorage.getItem("pn_trees") === "0" || (W.PN && W.PN.CFG && W.PN.CFG.trees === false)) return false; } catch (e) {}
    try { var c = W.navigator.connection; if (c && c.saveData) return false; } catch (e) {}
    return !(S() && S().alive && !S().alive());
  }

  /* ---------- season ---------- */
  // leaf state by date in Dalarna: 0 = bare (22 Oct - 8 May), 1 = fresh (May), 2 = summer, 3 = autumn (13 Sep - 21 Oct)
  function leaf(mo, d) { var k = mo * 100 + d; return k >= 1022 || k <= 508 ? 0 : k <= 531 ? 1 : k <= 912 ? 2 : 3; }
  function season() {
    var p = null, snow = false;
    try { var s = S(), n = s.now(); p = s._parts ? s._parts(s.clock()) : n.p; snow = !s.off() && !!(n.wx && n.wx.fallen); } catch (e) {}
    if (!p) { var t = new Date(); p = { mo: t.getMonth() + 1, d: t.getDate() }; }
    return { leaf: leaf(p.mo, p.d), snow: snow };
  }

  /* ---------- shapes: x, y in crown radii, z in tree heights. part 0 = stem (x, y in heights), 1 = crown, 2 = branch ---------- */
  function Mesh() { this.v = []; }
  Mesh.prototype.tri = function (a, b, c, part, sn) {   // flat side with its own normal; sn = snow at the three corners
    var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], v = this.v;
    [a, b, c].forEach(function (p, i) { v.push(p[0], p[1], p[2], n[0], n[1], n[2], part, sn ? sn[i] : 0); });
  };
  function ring(n, r, z, turn, star, cx, cy) { var o = []; for (var i = 0; i < n; i++) { var a = (i + (turn || 0)) * 2 * Math.PI / n, q = star && i % 2 ? r * star : r; o.push([(cx || 0) + q * Math.cos(a), (cy || 0) + q * Math.sin(a), z]); } return o; }
  Mesh.prototype.cone = function (n, r, z0, z1, turn, star, part, s0, s1) { var R = ring(n, r, z0, turn, star), t = [0, 0, z1], i; for (i = 0; i < n; i++) this.tri(R[i], R[(i + 1) % n], t, part, [s0, s0, s1]); return this; };
  Mesh.prototype.tube = function (n, r0, r1, z0, z1, part) { var A = ring(n, r0, z0), B = ring(n, r1, z1), i, j; for (i = 0; i < n; i++) { j = (i + 1) % n; this.tri(A[i], A[j], B[j], part); this.tri(A[i], B[j], B[i], part); } return this; };
  // a lump: a top, a bottom and rings between them; bumpy by a fixed rule, snow on the upper side
  Mesh.prototype.lump = function (n, rows, cx, cy, cz, r, rz, bump, seed) {
    var R = [], i, j, self = this, top = [cx, cy, cz + rz], low = [cx, cy, cz - rz], sn = function (p) { return 0.5 + (p[2] - cz) / rz * 0.75; };
    for (j = 1; j <= rows; j++) { var f = Math.PI * j / (rows + 1), row = ring(n, r * Math.sin(f), cz + rz * Math.cos(f), j % 2 ? 0.5 : 0, 0, cx, cy); R.push(row.map(function (p, k) { var b = 1 + bump * Math.sin(seed + k * 2.4 + j * 1.7); return [cx + (p[0] - cx) * b, cy + (p[1] - cy) * b, p[2]]; })); }
    var t = function (a, b, c) { self.tri(a, b, c, 1, [sn(a), sn(b), sn(c)]); };
    for (i = 0; i < n; i++) { var k = (i + 1) % n; t(R[0][i], R[0][k], top); t(R[rows - 1][k], R[rows - 1][i], low);
      for (j = 0; j + 1 < rows; j++) { var a = R[j], b = R[j + 1]; if (j % 2 === 0) { t(b[i], b[k], a[i]); t(b[k], a[k], a[i]); } else { t(b[i], b[k], a[k]); t(b[i], a[k], a[i]); } } }
    return this;
  };
  // branches: thin three-sided spikes from the stem to the outside of the crown
  Mesh.prototype.branches = function (list, w) { var self = this; list.forEach(function (b) {
    var a = b[0] * RAD, dx = Math.cos(a), dy = Math.sin(a), f = [dx * b[4], dy * b[4], b[1]], t = [dx * b[3], dy * b[3], b[2]], s = [[-dy * w, dx * w, 0], [dy * w, -dx * w, 0], [0, 0, w * 0.4]].map(function (q) { return [f[0] + q[0], f[1] + q[1], f[2] + q[2]]; });
    self.tri(s[1], s[0], t, 2, [0.1, 0.1, 0.1]); self.tri(s[2], s[1], t, 2, [0.9, 0.9, 0.9]); self.tri(s[0], s[2], t, 2, [0.9, 0.9, 0.9]); }); return this; };
  function shapes() {   // [near, middle, far] of: spruce, pine, birch, leaf tree, bare birch, bare leaf tree
    var M = function () { return new Mesh(); }, br = function (n, lo, hi, top, out, turn) { var o = []; for (var i = 0; i < n; i++) o.push([turn + i * 137.5, lo + (hi - lo) * i / n, top + (i % 3) * 0.09 + 0.16 * i / n, out * (1 - 0.45 * i / n), 0]); return o; };
    return [
      [M().tube(4, 0.016, 0.014, 0, 0.14, 0).cone(12, 1, 0.07, 0.5, 0, 0.72, 1, 0.3, 1).cone(12, 0.8, 0.29, 0.7, 0.5, 0.72, 1, 0.3, 1).cone(10, 0.58, 0.5, 0.87, 0, 0.72, 1, 0.3, 1).cone(8, 0.36, 0.7, 1, 0.5, 0.75, 1, 0.3, 1),
        M().cone(7, 1, 0.05, 0.56, 0, 0, 1, 0.3, 1).cone(6, 0.72, 0.36, 0.82, 0.5, 0, 1, 0.3, 1).cone(5, 0.44, 0.64, 1, 0, 0, 1, 0.3, 1), M().cone(5, 0.95, 0.03, 1, 0, 0, 1, 0.3, 1)],
      [M().tube(5, 0.016, 0.01, 0, 0.84, 0).lump(8, 2, 0.05, 0.04, 0.905, 0.84, 0.095, 0.16, 1).lump(8, 1, -0.12, 0.08, 0.8, 1, 0.065, 0.14, 2).lump(7, 1, 0.22, -0.14, 0.7, 0.72, 0.05, 0.14, 4),
        M().tube(3, 0.018, 0.012, 0, 0.84, 0).lump(6, 1, 0, 0, 0.9, 0.8, 0.1, 0.3, 1).lump(6, 1, 0.1, -0.06, 0.77, 1, 0.07, 0.14, 2), M().tube(3, 0.02, 0.014, 0, 0.74, 0).cone(6, 0.98, 0.68, 0.98, 0, 0, 1, 0.3, 1)],
      [M().tube(5, 0.013, 0.007, 0, 0.5, 0).lump(8, 3, 0, 0, 0.62, 0.92, 0.38, 0.1, 1), M().tube(3, 0.016, 0.01, 0, 0.4, 0).lump(6, 2, 0, 0, 0.62, 0.9, 0.38, 0.08, 1), M().lump(5, 1, 0, 0, 0.58, 0.95, 0.42, 0, 0)],
      [M().tube(5, 0.02, 0.014, 0, 0.36, 0).lump(8, 3, 0, 0, 0.62, 0.98, 0.38, 0.1, 3).lump(6, 1, 0.45, 0.35, 0.44, 0.55, 0.16, 0.1, 5), M().tube(3, 0.022, 0.016, 0, 0.32, 0).lump(7, 2, 0, 0, 0.6, 1, 0.4, 0.08, 3), M().lump(5, 1, 0, 0, 0.57, 1, 0.43, 0, 0)],
      [M().tube(5, 0.014, 0.003, 0, 0.96, 0).branches(br(12, 0.26, 0.78, 0.54, 0.9, 10), 0.05), M().tube(3, 0.016, 0.003, 0, 0.96, 0).branches(br(6, 0.28, 0.72, 0.58, 0.85, 40), 0.07), M().tube(3, 0.02, 0.004, 0, 0.94, 0)],
      [M().tube(5, 0.022, 0.005, 0, 0.88, 0).branches(br(13, 0.22, 0.68, 0.54, 1, 30), 0.045), M().tube(3, 0.024, 0.005, 0, 0.88, 0).branches(br(6, 0.24, 0.62, 0.56, 0.95, 80), 0.065), M().tube(3, 0.028, 0.006, 0, 0.88, 0)]
    ];
  }

  /* ---------- colours ---------- */
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16) / 255; }); }
  function mix(a, b, k) { return a.map(function (v, i) { return v * (1 - k) + b[i] * k; }); }
  // the sun of js/houses3d.js (azimuth 222, 34 degrees from straight up), here as east, north, up; the numbers are linear light
  var SUN = [Math.sin(222 * RAD) * Math.sin(34 * RAD), Math.cos(222 * RAD) * Math.sin(34 * RAD), Math.cos(34 * RAD)], SHADE = [-SUN[0] / SUN[2], -SUN[1] / SUN[2]];
  var LIGHT = { dusk: [[0.03, 0.03, 0.06], [0.6, 0.53, 0.55]], night: [[0.02, 0.026, 0.06], [0.36, 0.42, 0.56]] };
  // crown colours [one side of the mix, the other side] for spruce, pine, then birch and leaf tree by season (fresh, summer, autumn)
  var COL = { spruce: ["#2c6b57", "#3a7a5c"], pine: ["#4c8660", "#5f9463"], birch: [null, ["#a5cf6a", "#8fc45f"], ["#6fa35c", "#83ae60"], ["#96a050", "#bb9c4c"]], leaf: [null, ["#86c05a", "#6fb052"], ["#478a55", "#589457"], ["#7d8a4c", "#a65c42"]],
    stem: ["#5b4a4c", "#a0664f", "#ddd9e6", "#665a64", "#d9d4e3", "#7b6b7c"], twig: ["#705a78", "#5f5472"], snow: "#f1f5ff", ink: "#101632" };
  function look(sea) {
    var night = style() !== "mb-dusk", k = night ? 0.3 : 0.06, ink = rgb(COL.ink), t = function (h) { return mix(typeof h === "string" ? rgb(h) : h, ink, k); }, two = function (p) { return [t(p[0]), t(p[1])]; }, bare = sea.leaf === 0;
    return { night: night, bare: bare, snow: sea.snow, light: night ? LIGHT.night : LIGHT.dusk, white: mix(rgb(COL.snow), rgb("#9fb0e6"), night ? 0.42 : 0.12), crown: [two(COL.spruce), two(COL.pine), bare ? null : two(COL.birch[sea.leaf]), bare ? null : two(COL.leaf[sea.leaf])],
      stem: COL.stem.map(t), twig: COL.twig.map(function (h) { return sea.snow ? mix(t(h), t("#c9d3f2"), 0.6) : t(h); }), ink: ink };
  }

  /* ---------- the layer (WebGL 2, instanced) ---------- */
  var HEAD = "#version 300 es\nprecision highp float;\n";
  var VS = HEAD + "layout(location=0) in vec3 a_p;layout(location=1) in vec3 a_n;layout(location=2) in vec2 a_m;layout(location=3) in vec4 i_a;layout(location=4) in vec2 i_b;" +
    "uniform mat4 u_m;uniform vec4 u_far;uniform vec3 u_sun,u_amb,u_dir,u_c0,u_c1,u_stem,u_white;uniform float u_glow,u_top;out vec3 v_c;out vec3 v_w;out float v_s;" +
    "void main(){float k=u_far.w*(1.-smoothstep(u_far.z*.84,u_far.z,distance(i_a.xy,u_far.xy)));float c=cos(i_b.x),s=sin(i_b.x);mat2 R=mat2(c,s,-s,c);" +   // i18n: keys (shader code: "sin" is not Swedish here)
    "float w=a_m.x<.5?i_a.z:i_a.w;vec3 p=vec3(R*a_p.xy*w,a_p.z*i_a.z);vec3 n=normalize(vec3(R*a_n.xy*i_a.z,a_n.z*w));" +
    "vec3 lit=pow(u_amb+u_dir*max(dot(n,u_sun),0.),vec3(1./2.2));vec3 b=a_m.x<.5?u_stem:a_m.x>1.5?mix(u_stem,u_c0,.5+.5*u_top):mix(u_c0,u_c1,i_b.y);" +
    "float up=a_m.x>.5&&a_m.x<1.5?mix(.8,1.06,smoothstep(.1,1.,a_p.z)):1.;vec3 L=(u_glow+(1.-u_glow)*lit)*up;if(a_m.x>1.5)L=mix(L,vec3(1.02),.75*u_top);v_c=b*L;v_w=u_white*(u_glow+(1.-u_glow)*lit);v_s=a_m.y;gl_Position=u_m*vec4(i_a.xy+p.xy*k,p.z*k,1.);}";
  var FS = HEAD + "in vec3 v_c;in vec3 v_w;in float v_s;uniform float u_snow;out vec4 o;void main(){o=vec4(mix(v_c,v_w,u_snow*smoothstep(.42,.56,v_s)),1.);}";
  // shadow on the ground: u = across, v = from the foot to the tip. A spruce is pointed, the others round
  var VSS = HEAD + "layout(location=0) in vec2 a_q;layout(location=3) in vec4 i_a;layout(location=4) in vec2 i_b;uniform mat4 u_m;uniform vec4 u_far;uniform vec2 u_sh;out vec2 v_q;" +
    "void main(){float k=u_far.w*(1.-smoothstep(u_far.z*.84,u_far.z,distance(i_a.xy,u_far.xy)));vec2 d=u_sh*clamp(i_a.z,0.,16.),e=normalize(vec2(-u_sh.y,u_sh.x))*i_a.w;v_q=a_q;gl_Position=u_m*vec4(i_a.xy+(d*a_q.y+e*a_q.x)*k,.12,1.);}";
  var FSS = HEAD + "in vec2 v_q;uniform vec4 u_ink;uniform float u_round;out vec4 o;void main(){float a=u_round<.5?smoothstep(.0,.22,(1.-v_q.y)*.95-abs(v_q.x))*smoothstep(-.16,.04,v_q.y):" +
    "max(smoothstep(1.,.62,length(vec2(v_q.x,(v_q.y-.64)/.4))),.8*smoothstep(.13,.05,abs(v_q.x))*step(0.,v_q.y)*step(v_q.y,.5));o=vec4(u_ink.rgb,1.)*(a*u_ink.a);}";
  // the twigs of a bare crown: a soft ball that always faces you, thicker in the middle
  var VSH = HEAD + "layout(location=0) in vec2 a_q;layout(location=3) in vec4 i_a;layout(location=4) in vec2 i_b;uniform mat4 u_m;uniform vec4 u_far;uniform vec3 u_right,u_up;uniform vec2 u_cr;uniform vec2 u_view;uniform vec2 u_l;out vec3 v_q;out float v_l;" +
    "void main(){float k=u_far.w*(1.-smoothstep(u_far.z*.84,u_far.z,distance(i_a.xy,u_far.xy)));float rz=u_cr.y*i_a.z,H=length(vec2(i_a.w*u_view.y,rz*u_view.x));" +
    "vec3 p=vec3(0.,0.,u_cr.x*i_a.z)+u_right*a_q.x*i_a.w*1.08+u_up*a_q.y*H*1.08;v_q=vec3(a_q,i_b.x);v_l=1.+.3*dot(a_q,u_l);gl_Position=u_m*vec4(i_a.xy+p.xy*k,p.z*k,1.);}";
  var FSH = HEAD + "in vec3 v_q;in float v_l;uniform vec4 u_tw;uniform vec3 u_white;uniform float u_snow;out vec4 o;void main(){float t=atan(v_q.x,v_q.y+1.2),g=atan(v_q.x,v_q.y);" +
    "float d=length(v_q.xy)*(1.06+.07*sin(g*5.+v_q.z*3.)+.04*sin(g*9.-v_q.z*7.));if(d>1.)discard;float s=.5+.5*sin(t*19.+v_q.z*9.)*sin(t*11.-v_q.z*5.+d*5.);" +   // i18n: keys (shader code: "sin" is not Swedish here)
    "float a=u_tw.a*smoothstep(1.,.35,d)*(.74+.52*s);vec3 c=mix(u_tw.rgb*v_l,u_white*clamp(v_l,0.,1.06),u_snow*(.35+.5*smoothstep(-.3,.9,v_q.y)));o=vec4(c,1.)*clamp(a,0.,.96);}";

  function program(gl, vs, fs) {
    var p = gl.createProgram(); [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (x) { var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error("tree shader " + gl.getShaderInfoLog(s)); gl.attachShader(p, s); });
    gl.linkProgram(p); var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (var i = 0; i < n; i++) { var a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p: p, u: u };
  }
  function setup(gl) {
    var g = { gl: gl, tree: program(gl, VS, FS), shade: program(gl, VSS, FSS), haze: program(gl, VSH, FSH), inst: gl.createBuffer(), data: null, mesh: [], vaos: [], bufs: [] };
    var vao = function (buf, attrs, stride) { var v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, buf); attrs.forEach(function (a) { gl.enableVertexAttribArray(a[0]); gl.vertexAttribPointer(a[0], a[1], gl.FLOAT, false, stride, a[2]); }); [3, 4].forEach(function (i) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }); gl.bindVertexArray(null); g.vaos.push(v); return v; };
    var buf = function (arr) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); g.bufs.push(b); return b; };
    shapes().forEach(function (set) { g.mesh.push(set.map(function (m) { return { vao: vao(buf(m.v), [[0, 3, 0], [1, 3, 12], [2, 2, 24]], 32), n: m.v.length / 8 }; })); });
    g.quadS = vao(buf([-1, -0.16, 1, -0.16, 1, 1.05, -1, -0.16, 1, 1.05, -1, 1.05]), [[0, 2, 0]], 8); g.quadH = vao(buf([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), [[0, 2, 0]], 8);
    gl.bindBuffer(gl.ARRAY_BUFFER, null); return g;
  }
  function free() { var g = G; G = null; if (!g || g.gl.isContextLost()) return; g.vaos.forEach(function (v) { g.gl.deleteVertexArray(v); }); g.bufs.concat(g.inst).forEach(function (b) { g.gl.deleteBuffer(b); }); [g.tree, g.shade, g.haze].forEach(function (x) { g.gl.deleteProgram(x.p); }); }
  function point(gl, first) { gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 24, first * 24); gl.vertexAttribPointer(4, 2, gl.FLOAT, false, 24, first * 24 + 16); }   // this group's trees
  // the map's matrix for a place: metres east, north, up from O (mercator); in double numbers, so nothing shakes at zoom 19
  function local(M, O, C) { var m = new Float32Array(16), i; for (i = 0; i < 4; i++) { m[i] = M[i] / C; m[4 + i] = -M[4 + i] / C; m[8 + i] = M[8 + i] / C; m[12 + i] = M[i] * O[0] + M[4 + i] * O[1] + M[12 + i]; } return m; }
  function render(gl, M) {
    if (!fed || !fed.n || !gm) return; var z = gm.getZoom(); if (z <= Z0) return;
    if (!G || G.gl !== gl) { try { G = setup(gl); } catch (e) { stats.err = e.message; fed = null; return; } }
    frame(); if (G.data !== fed.data) { gl.bindBuffer(gl.ARRAY_BUFFER, G.inst); gl.bufferData(gl.ARRAY_BUFFER, fed.data, gl.DYNAMIC_DRAW); G.data = fed.data; }
    var O = fed.O, m = local(M, O, fed.C), c = gm.getCenter(), k = fed.look, t = Math.min(1, (z - Z0) / (Z1 - Z0)), P = gm.getPitch() * RAD, B = gm.getBearing() * RAD, top = Math.max(0, 1 - P / 0.5);   // top = 1: seen from above
    var far = [(mx(c.lng) - O[0]) * fed.C, -(my(c.lat) - O[1]) * fed.C, fed.R, t * t * (3 - 2 * t)], use = function (x) { gl.useProgram(x.p); gl.uniformMatrix4fv(x.u.u_m, false, m); gl.uniform4fv(x.u.u_far, far); return x.u; }, u, e;
    gl.disable(gl.CULL_FACE);
    if (fed.shade) { u = use(G.shade); gl.depthMask(false); gl.uniform2fv(u.u_sh, SHADE); gl.bindVertexArray(G.quadS); gl.bindBuffer(gl.ARRAY_BUFFER, G.inst);
      [[0, fed.at[1], 0, 0.3], [fed.at[1], fed.at[2], 1, 0.3], [fed.at[2], fed.n, 1, k.bare ? 0.15 : 0.3]].forEach(function (r) { if (r[1] <= r[0]) return; point(gl, r[0]); gl.uniform1f(u.u_round, r[2]); gl.uniform4f(u.u_ink, k.ink[0], k.ink[1], k.ink[2], r[3]); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, r[1] - r[0]); }); gl.depthMask(true); }
    u = use(G.tree); gl.uniform3fv(u.u_sun, SUN); gl.uniform3fv(u.u_amb, k.light[0]); gl.uniform3fv(u.u_dir, k.light[1]); gl.uniform3fv(u.u_white, k.white); gl.uniform1f(u.u_glow, k.night ? 0.42 : 0.5); gl.uniform1f(u.u_snow, k.snow ? 1 : 0); gl.uniform1f(u.u_top, top);
    fed.groups.forEach(function (g) { var me = G.mesh[g.mesh][g.lod], cr = k.crown[g.kind] || [k.twig[g.kind - 2], k.twig[g.kind - 2]]; gl.bindVertexArray(me.vao); gl.bindBuffer(gl.ARRAY_BUFFER, G.inst); point(gl, g.first); gl.uniform3fv(u.u_c0, cr[0]); gl.uniform3fv(u.u_c1, cr[1]); gl.uniform3fv(u.u_stem, k.stem[g.mesh]); gl.drawArraysInstanced(gl.TRIANGLES, 0, me.n, g.n); });
    if (k.bare && fed.n > fed.at[2]) { u = use(G.haze); gl.depthMask(false); gl.uniform3f(u.u_right, Math.cos(B), -Math.sin(B), 0); e = Math.cos(P); gl.uniform3f(u.u_up, Math.sin(B) * e, Math.cos(B) * e, Math.sin(P)); gl.uniform2f(u.u_view, Math.sin(P), e); gl.uniform2f(u.u_l, SUN[0] * Math.cos(B) - SUN[1] * Math.sin(B), SUN[0] * Math.sin(B) * e + SUN[1] * Math.cos(B) * e + SUN[2] * Math.sin(P)); gl.uniform3fv(u.u_white, k.white); gl.uniform1f(u.u_snow, k.snow ? 1 : 0);
      gl.bindVertexArray(G.quadH); gl.bindBuffer(gl.ARRAY_BUFFER, G.inst); [[fed.at[2], fed.at[3], 0, 0.62, 0.36], [fed.at[3], fed.n, 1, 0.6, 0.38]].forEach(function (r) { if (r[1] <= r[0]) return; var w = k.twig[r[2]]; point(gl, r[0]); gl.uniform2f(u.u_cr, r[3], r[4]); gl.uniform4f(u.u_tw, w[0], w[1], w[2], (k.snow ? 0.8 : 0.66) + 0.14 * top); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, r[1] - r[0]); }); gl.depthMask(true); }
    gl.bindVertexArray(null);
  }

  /* ---------- which trees: the ground that the view shows, and a margin ---------- */
  function mx(lng) { return lng / 360 + 0.5; }
  function my(lat) { return 0.5 - Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)) / (2 * Math.PI); }
  function hash(v) { var x = Math.imul(v ^ (v >>> 15), 2246822519) >>> 0; x = Math.imul(x ^ (x >>> 13), 3266489917) >>> 0; return ((x ^ (x >>> 16)) >>> 0) / 4294967296; }   // 0-1, the same tree always the same
  // the four corners of the view on the ground in metres from the middle (counter-clockwise), never farther than R
  function corners(m, O, C, R) {
    var e = m.getContainer(), w = e.clientWidth, h = e.clientHeight;
    return [[0, h], [w, h], [w, 0], [0, 0]].map(function (q) { var l = m.unproject(q), x = (mx(l.lng) - O[0]) * C, y = -(my(l.lat) - O[1]) * C, d = Math.sqrt(x * x + y * y); return d > R ? [x * R / d, y * R / d] : [x, y]; });
  }
  function planes(q, margin) { return q.map(function (a, i) { var b = q[(i + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy) || 1, n = [-dy / l, dx / l]; return [n[0], n[1], n[0] * a[0] + n[1] * a[1] - margin]; }); }
  function inside(P, x, y) { return P[0][0] * x + P[0][1] * y >= P[0][2] && P[1][0] * x + P[1][1] * y >= P[1][2] && P[2][0] * x + P[2][1] * y >= P[2][2] && P[3][0] * x + P[3][1] * y >= P[3][2]; }
  function reach(z, weak) { return (z < 15 ? 1500 : z < 16 ? 1200 : z < 17 ? 850 : 600) * (weak ? 0.55 : 1); }

  // bars and restaurants near the view, in metres from O: a tree keeps BAR_M away; one that stands in front (south) of a bar and is tall keeps more
  function spots(c, R, O, C) {
    var dy = R / KY(), dx = R / (111320 * Math.cos(c.lat * RAD)), out = [], B = W.BARS; if (!B) return out;
    var bb = { contains: function (ll) { return Math.abs(ll[0] - c.lat) < dy && Math.abs(ll[1] - c.lng) < dx; }, getSouth: function () { return c.lat - dy; }, getNorth: function () { return c.lat + dy; }, getWest: function () { return c.lng - dx; }, getEast: function () { return c.lng + dx; } };
    try { [B.inBounds(bb), B.placesInBounds ? B.placesInBounds(bb) : []].forEach(function (l) { l.forEach(function (b) { out.push([(mx(+b.lng) - O[0]) * C, -(my(+b.lat) - O[1]) * C]); }); }); } catch (e) {}
    return out;
  }
  function KY() { return 110540; }
  function grid(pts) { var g = {}; pts.forEach(function (p) { var x = Math.floor(p[0] / 60), y = Math.floor(p[1] / 60); for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) { var k = (x + a) * 100003 + y + b; (g[k] || (g[k] = [])).push(p); } }); return g; }
  function atBar(g, x, y, h, r) {
    var l = g[Math.floor(x / 60) * 100003 + Math.floor(y / 60)]; if (!l) return false;
    for (var i = 0; i < l.length; i++) { var dx = x - l[i][0], dy = l[i][1] - y; if (dx * dx + dy * dy < BAR_M * BAR_M || (dy > 0 && dy < h * 1.5 && Math.abs(dx) < r + 9)) return true; }
    return false;
  }

  // pick + pack: [x, y, height, crown, turn, tint] for each tree, sorted by kind and level of detail
  function pick(m, sea) {
    var c = m.getCenter(), z = m.getZoom(), weak = light(), R = reach(z, weak), O = [mx(c.lng), my(c.lat)], C = CIRC * Math.cos(c.lat * RAD), q = corners(m, O, C, R), wide = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), margin = Math.max(50, Math.min(160, wide * 0.25)), P = planes(q, margin), pitch = m.getPitch() * RAD;
    var ppm = 512 * Math.pow(2, z) / C, sp = Math.sin(pitch) / (1.5 * m.getContainer().clientHeight / ppm), B = m.getBearing() * RAD, sb = Math.sin(B), cb = Math.cos(B), pts = spots(c, R + 200, O, C), g = grid(pts), cand = [], seen = 0, R2 = R * R;
    Object.keys(tiles).forEach(function (key) {
      var t = tiles[key]; if (!t.a) return; var k = key.split("_"), y0 = k[0] * D[0], x0 = k[1] * D[1];
      var ox = (mx(x0) - O[0]) * C, sx = D[1] / 360 * C / 2048, oy = -(my(y0) - O[1]) * C, sy = (my(y0) - my(y0 + D[0])) * C / 2048, a = t.a, far = ox > R || oy > R || ox + 2048 * sx < -R || oy + 2048 * sy < -R; if (far) return;
      for (var i = 0; i < a.length; i++) { var v = a[i], x = ox + ((v & 2047) + 0.5) * sx, y = oy + (((v >>> 11) & 2047) + 0.5) * sy; if (x * x + y * y > R2 || !inside(P, x, y)) continue; seen++;
        var h = H0 + ((v >>> 22) & 63) * HS, r = CROWN[v >>> 30]; if (atBar(g, x, y, h, r)) continue;
        cand.push([x, y, h, r, v]); }
    });
    stats.seen = seen; return group(cand, { O: O, C: C, R: R, z: z, at0: { lat: c.lat, lng: c.lng }, bars: pts.length, pitch: m.getPitch(), P: P, weak: weak, sea: sea }, function (x, y, h) { return h * ppm / Math.max(0.3, 1 + (x * sb + y * cb) * sp); });
  }
  // too many (a big forest): the nearest ones all stay, farther away some go and the rest get wider, so the forest stays closed
  function thin(cand, cap) {
    if (cand.length <= cap) return cand; var d = new Float64Array(cand.length), k = Math.floor(cap * 0.5), i; for (i = 0; i < d.length; i++) d[i] = cand[i][0] * cand[i][0] + cand[i][1] * cand[i][1];
    var lim = d.slice().sort()[k], keep = (cap - k) / (cand.length - k), w = Math.min(1.5, Math.sqrt(1 / keep));
    return cand.filter(function (t, n) { if (d[n] <= lim) return true; if (hash(t[4] ^ 77) > keep) return false; t[3] *= w; return true; });
  }
  function group(cand, f, size) {
    var bare = f.sea.leaf === 0, weak = f.weak, tri, cut = weak ? [1e9, 15] : [22, 9], L, T = MESHN(), i; cand = thin(cand, weak ? 700 : CAP);
    cand.forEach(function (t) { t[5] = size(t[0], t[1], t[2]); t[6] = (t[4] >>> 28) & 3; });
    for (var n = 0; n < 9; n++) { tri = cand.length * (weak ? 0 : 2); cand.forEach(function (t) { t[7] = t[5] >= cut[0] && !(bare && t[6] > 1 && t[2] < 6) ? 0 : t[5] >= cut[1] ? 1 : 2; var me = t[6] + (bare && t[6] > 1 ? 2 : 0); tri += T[me][t[7]] + (bare && t[6] > 1 ? 2 : 0); }); if (tri <= MAX_TRI * (weak ? 0.35 : slow ? 0.5 : 1)) break; cut = [cut[0] * 1.25, cut[1] * 1.2]; }
    L = []; for (i = 0; i < 12; i++) L.push([]); cand.forEach(function (t) { L[t[6] * 3 + t[7]].push(t); });
    var data = new Float32Array(cand.length * 6), at = [0, 0, 0, 0], o = 0; f.groups = [];
    L.forEach(function (l, j) { var kind = Math.floor(j / 3); if (j % 3 === 0) at[kind] = o; if (!l.length) return; f.groups.push({ kind: kind, mesh: kind + (bare && kind > 1 ? 2 : 0), lod: j % 3, first: o, n: l.length });
      l.forEach(function (t) { var u = hash(t[4]), b = o * 6; data[b] = t[0]; data[b + 1] = t[1]; data[b + 2] = t[2]; data[b + 3] = t[3]; data[b + 4] = u * 6.283; data[b + 5] = hash(t[4] ^ 991); o++; }); });
    f.data = data; f.n = o; f.at = at; f.tri = tri; f.shade = !weak; return f;
  }
  var meshN = null; function MESHN() { if (!meshN) meshN = shapes().map(function (s) { return s.map(function (m) { return m.v.length / 24; }); }); return meshN; }   // triangles of each shape

  /* ---------- tiles ---------- */
  function index() {
    if (!ixP) ixP = W.fetch("./trees/index.json", { cache: "no-cache" }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { ix = j && j.t ? j : { t: {} }; }).catch(function () { ix = { t: {} }; W.setTimeout(function () { ixP = ix = null; }, 60000); });
    return ixP;
  }
  function pull(m) {   // the tiles under the view (and a little around it); a file that does not come = no trees there, no message
    var c = m.getCenter(), O = [mx(c.lng), my(c.lat)], C = CIRC * Math.cos(c.lat * RAD), q = corners(m, O, C, reach(m.getZoom(), light())), perLng = C / 360, perLat = CIRC / 360, side = function (i, f) { return f.apply(null, q.map(function (p) { return p[i]; })); }, want = [];
    var y0 = Math.floor((c.lat + (side(1, Math.min) - 160) / perLat) / D[0]), y1 = Math.floor((c.lat + (side(1, Math.max) + 160) / perLat) / D[0]), x0 = Math.floor((c.lng + (side(0, Math.min) - 160) / perLng) / D[1]), x1 = Math.floor((c.lng + (side(0, Math.max) + 160) / perLng) / D[1]);
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) if (ix.t[y + "_" + x]) want.push(y + "_" + x);
    want.forEach(function (k) {
      var i = order.indexOf(k); if (i >= 0) order.splice(i, 1); order.push(k); if (tiles[k] && !(tiles[k].bad && Date.now() - tiles[k].bad > 30000)) return; tiles[k] = { a: null };
      W.fetch("./trees/" + k + ".bin").then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(function (b) { if (!tiles[k]) return; tiles[k].a = new Uint32Array(b, 0, b.byteLength >> 2); credits(); update(true); }).catch(function () { if (tiles[k]) tiles[k].bad = Date.now(); });   // again after 30 s, not at each move
    });
    while (order.length > MAX_TILES && want.indexOf(order[0]) < 0) delete tiles[order.shift()];
    return want.length;
  }
  function credits() {   // the licence line in the map's (i) box, next to the one of the houses (js/map3d.js)
    if (credit || !W.BASEMAP || !W.BASEMAP.setExtraAttribution) return; credit = true;
    var a = function (u, t) { return '<a href="https://www.' + u + '.se" target="_blank" rel="noopener">' + t + "</a>"; }, L = W.I18N && W.I18N.L ? W.I18N.L : function (sv) { return sv; };
    W.BASEMAP.setExtraAttribution(L("Träd: " + a("boverket", "Boverket") + " (2020), " + a("naturvardsverket", "Naturvårdsverket") + " (NMD, CC0)", "Trees: " + a("boverket", "Boverket") + " (2020), " + a("naturvardsverket", "Swedish EPA") + " (NMD, CC0)"), "trees");
  }

  /* ---------- life ---------- */
  function isStd(m) { try { return !!(m.style && m.style.getFragmentStyle && m.style.getFragmentStyle("basemap")); } catch (e) { return false; } }
  function firstSymbol(m) { var ls = m.getStyle().layers || []; for (var i = 0; i < ls.length; i++) if (ls[i].type === "symbol" || ls[i].type === "circle") return ls[i].id; return undefined; }
  function ensure(m) {   // after the houses in slot "middle": under every bar, pin and name
    var std = isStd(m), sig = ["olnu-roofs-3d", "olnu-houses-far", "olnu-arena-3d", "pn-ss-park", "pn-ss-tree3d", "olnu-landmarks"].map(function (l) { return m.getLayer(l) ? 1 : 0; }).join("");
    if (!m.getLayer(ID)) {
      var l = { id: ID, type: "custom", renderingMode: "3d", render: render, onRemove: free };
      if (std) { l.slot = "middle"; m.addLayer(l); } else m.addLayer(l, firstSymbol(m)); sigT = sig;
    } else if (sig !== sigT) {   // the houses (or the flowers of js/seasonmap.js on the grass) came later: the landmarks and the soft twigs must be drawn after them
      sigT = sig; ["olnu-landmarks", ID].forEach(function (id) { try { if (m.getLayer(id)) m.moveLayer(id, std ? undefined : firstSymbol(m)); } catch (e) {} });
    }
  }
  function key(sea) { return style() + "|" + sea.leaf + "|" + sea.snow + "|" + light() + "|" + slow; }
  // a new set is needed when a corner of the view leaves the ground that the last set covers, or when sizes change
  function due(m, k) {
    if (!fed || fed.key !== k) return true; var z = m.getZoom(), p = m.getPitch(); if (Math.abs(z - fed.z) > 0.6 || Math.abs(p - fed.pitch) > 12) return true;
    return corners(m, fed.O, fed.C, 1e5).some(function (q) { return Math.hypot(q[0], q[1]) < fed.R ? !inside(fed.P, q[0], q[1]) : false; }) || Math.hypot((mx(m.getCenter().lng) - fed.O[0]) * fed.C, (my(m.getCenter().lat) - fed.O[1]) * fed.C) > fed.R * 0.12;
  }
  function update(force) {
    var m = glm(); if (!m || !map || !m.style) return; gm = m; hook(m);
    if (!allowed()) { off(m); return; } if (m.getZoom() < Z0 - 0.3) return;
    if (!ix) { index().then(function () { if (ix) update(); }); return; }
    if (!pull(m) && !fed) return; var sea = season(), k = key(sea), t0 = W.performance.now(); if (!force && !due(m, k)) return;
    try { ensure(m); var f = pick(m, sea); f.key = k; f.look = look(sea); fed = f; stats.feeds++; stats.n = f.n; stats.tri = f.tri; stats.ms = Math.round((W.performance.now() - t0) * 10) / 10; m.triggerRepaint(); } catch (e) { stats.err = String(e && e.message || e); try { console.warn("pn trees3d", stats.err); } catch (x) {} }
  }
  function off(m) { try { if (m.getLayer(ID)) m.removeLayer(ID); } catch (e) {} fed = null; stats.n = stats.tri = 0; }
  function hook(m) {
    if (hooked === m) return; hooked = m;
    m.on("move", function () { var t = Date.now(); if (t - moveT < 160) return; moveT = t; update(); });
    ["moveend", "idle"].forEach(function (e) { m.on(e, function () { update(bars()); }); });
    m.on("style.load", function () { fed = null; W.setTimeout(update, 300); });
    m.on("webglcontextrestored", function () { G = null; fed = null; update(true); });   // the graphics memory is gone: make it again
  }
  function bars() { return !!fed && spots(fed.at0, fed.R + 200, [0, 0], 1).length !== fed.bars; }   // a bar came after the trees: pick again

  W.TREES3D = {
    LAYER: ID, kit: { program: program, local: local, mx: mx, my: my, rgb: rgb, mix: mix, look: look, season: season, std: isStd, before: firstSymbol, map: glm, SUN: SUN, SHADE: SHADE, CIRC: CIRC },   // js/landmarks3d.js draws with the same tools
    init: function (api) {
      if (map || !api || !api.map) return; map = api.map; var n = 0, t = W.setInterval(function () { update(); if (hooked || ++n > 120) W.clearInterval(t); }, 500);
      W.document.addEventListener("basemap:change", function () { W.setTimeout(update, 0); }); W.document.addEventListener("pnseason:change", function () { update(); });
    },
    onPoll: function () { if (bars()) update(true); },   // a bar that came later: its trees step aside
    _state: function () { return Object.assign({ on: !!(fed && fed.n), tiles: Object.keys(tiles).length, z: fed && fed.z, slow: slow, groups: fed && fed.groups.map(function (g) { return [g.mesh, g.lod, g.n]; }), key: fed && fed.key }, stats); },
    _drawn: function () {   // the trees of this view as [lng, lat, height, crown, kind]: for tests
      var o = []; if (fed) fed.groups.forEach(function (g) { for (var i = g.first; i < g.first + g.n; i++) { var x = fed.data[i * 6], y = fed.data[i * 6 + 1]; o.push([(fed.O[0] + x / fed.C - 0.5) * 360, Math.atan(Math.sinh(Math.PI * (1 - 2 * (fed.O[1] - y / fed.C)))) / RAD, fed.data[i * 6 + 2], fed.data[i * 6 + 3], g.kind]); } }); return o;
    },
    _frame: frame, _leaf: leaf, _shapes: shapes, _look: look, _group: group, _sun: SUN, _shade: SHADE, _update: update
  };
  if (W.PN && W.PN.mod) W.PN.mod("TREES3D");
})();
