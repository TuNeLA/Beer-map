/* PintsNow — TREES3D: every real tree of a town, in 3D. window.TREES3D.
   Owner 1 Jan 2027: "You have to make sure that the buildings are the best" · 2 Jan 2027 (I-207): "if you can improve the 3D models for the trees".
   - Data: docs/trees/ (scripts/trees-tops.py + scripts/trees.mjs): place, height, crown width and kind of each tree from Boverket's 1 m
     tree map and NMD (Naturvårdsverket). 4 bytes for a tree, one file for about 1 km2. A town without files has no trees.
   - Shapes: real 3D models made in Blender (scripts/art/trees.py), three of each kind: spruce, pine, birch, other leaf tree (green, and bare with real
     branches). Light, and the dark inside and under the crown, are baked into a picture that is seen as the tilted map sees a tree. The app stands this
     picture upright at the place of the tree: 6 triangles in a tight outline for a tree, 6 for its shadow. Why no mesh: the map has no antialias, thin branches as
     triangles flicker, and nobody can turn the map by hand. The picture holds light, leaf or stem, and snow as numbers; the colours are made here.
   - Drawing: ONE custom layer with our own small shader, because the app's map runs without Mapbox's 3D light (js/basemap.js look()) and a model
     layer needs that light. The houses hide a tree and a tree hides a house (same depth). The sun is the sun of js/houses3d.js.
   - Season, by date: leaf trees are bare from 22 October to 8 May, fresh green in May, green in summer, yellow and red in autumn. Snow on the ground
     (js/seasonclock.js wx.fallen) = snow on what looks up. Nothing moves.
   - Flat map: while the leaf trees are bare there are NO trees (pitch under 20: dots look like dirt), and no tree file is loaded. They grow out of the
     ground while one tilts. With leaves on, the flat map shows the crowns from above.
   - Bars win: no tree within 20 m of a bar or a restaurant, and no tall tree right in front of one in the tilted view.
   - Cost: only the trees in the view, at most CAP (12 triangles each), 2 draw calls, one picture of 1024 x 512 for the season. They grow between zoom Z0
     and Z1. A weak phone (PNSeason.light(), or slow frames while the map moves: frame()) gets fewer, without shadows. Data Saver, "Levande karta: av",
     localStorage "pn_trees" = "0" or PN.CFG.trees === false = none. */
(function () {
  "use strict";
  var W = window, RAD = Math.PI / 180, CIRC = 40075016.69, ID = "olnu-trees";
  var Z0 = 14.2, Z1 = 15, CAP = 3200, PAINT = 1.9, BAR_M = 20, MAX_TILES = 16;   // GL zoom = Leaflet zoom - 1. PAINT: the trees of a view fill the screen two times at most
  var P0 = 20, P1 = 40, GROW = 650;   // bare trees: none under P0 degrees of tilt, full size at P1; a tree that comes later grows in GROW ms
  var D = [0.01, 0.02], CROWN = [1.5, 2.4, 3.5, 5], H0 = 3, HS = 0.55;               // the packing of scripts/trees.mjs
  var map = null, gm = null, hooked = null, ix = null, ixP = null, tiles = {}, order = [], G = null, fed = null, moveT = 0, sigT = "", credit = false, arts = {};
  var stats = { feeds: 0, ms: 0, n: 0, tri: 0, seen: 0, err: "" };
  // the pictures: written by scripts/art/trees.py, not by hand. s = for each shape [x, y, width, height in the picture, half width, foot, top, crown]
  // (in tree heights), outline: its width at the foot, 1/3, 2/3 and the top, in hundredths of the place]. Shapes: 0-11 spruce, pine, birch, leaf tree x 3; 12-23 the same, small, for a tree of some pixels; 24-27 from above
  // art:start
  var ART = pics(1024, 512, 55.0000, {
    winter: ["winter-1.webp", "0 184 80 184 237 -259 1073 132 70 70 48 6|80 184 104 184 318 -299 1074 194 77 77 75 47|184 184 112 184 337 -277 1073 227 83 83 65 4|296 184 112 184 312 -82 1167 216 3 81 81 61|408 184 128 184 355 -82 1152 239 5 79 79 33|536 184 144 184 410 -82 1189 299 3 70 84 84|680 184 120 184 315 -73 1104 216 4 82 82 37|800 184 120 184 320 -74 1125 227 4 84 84 18|0 0 144 184 390 -75 1135 273 4 84 84 56|144 0 152 184 409 -84 1117 294 13 83 83 44|296 0 160 184 449 -88 1166 339 2 86 86 77|456 0 192 184 533 -90 1158 425 15 91 91 21|0 368 48 104 265 -280 1094 132 67 67 51 8|48 368 64 104 357 -321 1096 194 72 72 63 6|112 368 64 104 351 -299 1095 227 82 82 67 6|176 368 64 104 325 -102 1187 216 7 79 79 63|240 368 72 104 361 -102 1172 239 14 81 81 73|312 368 80 104 413 -103 1209 299 5 85 85 85|392 368 72 104 361 -103 1152 226 5 78 78 10|464 368 72 104 338 -99 1092 224 7 81 81 24|536 368 88 104 430 -101 1125 266 6 75 75 49|624 368 80 104 395 -108 1129 259 5 75 75 35|704 368 88 104 464 -116 1209 334 4 85 85 74|792 368 104 104 534 -115 1188 408 12 87 87 31"],
    summer: ["summer-1.webp", "0 184 80 184 237 -259 1073 132 70 70 48 6|80 184 104 184 318 -299 1074 194 77 77 75 47|184 184 112 184 337 -277 1073 227 83 83 65 4|296 184 112 184 312 -82 1167 216 3 81 81 61|408 184 128 184 355 -82 1152 239 5 79 79 33|536 184 144 184 410 -82 1189 299 3 70 84 84|680 184 112 184 288 -72 1074 185 36 77 77 77|792 184 120 184 315 -73 1105 199 4 82 82 11|0 0 144 184 374 -72 1087 252 3 84 84 35|144 0 152 184 402 -84 1102 281 31 89 89 49|296 0 160 184 477 -92 1247 342 34 89 89 83|456 0 208 184 574 -89 1144 420 33 91 91 31|0 368 48 104 265 -280 1094 132 67 67 51 8|48 368 64 104 357 -321 1096 194 72 72 63 6|112 368 64 104 351 -299 1095 227 82 82 67 6|176 368 64 104 325 -102 1187 216 7 79 79 63|240 368 72 104 361 -102 1172 239 14 81 81 73|312 368 80 104 413 -103 1209 299 5 85 85 85|392 368 64 104 303 -90 1093 185 6 79 79 79|456 368 72 104 350 -92 1124 199 5 78 78 11|528 368 80 104 377 -91 1105 252 58 85 85 75|608 368 88 104 429 -103 1122 281 29 87 87 46|696 368 96 104 528 -114 1269 342 6 84 84 27|792 368 120 104 601 -109 1163 420 28 87 87 29|912 368 104 104 332 -340 324 228 7 87 87 37|912 184 104 104 322 -316 329 224 18 81 81 57|664 0 112 104 372 -343 341 253 30 83 83 44|776 0 104 104 412 -441 383 281 18 87 87 55"] });
  // art:end

  function pics(w, h, tilt, o) {   // -> { winter: { f: file, uv: places in the picture (0-1), ex: [half width, foot, top, crown] in tree heights, ol: outline (0-1) }, ... }
    Object.keys(o).forEach(function (k) { var uv = [], ex = [], ol = []; o[k][1].split("|").forEach(function (t) { t = t.split(" ").map(Number); uv.push(t[0] / w, t[1] / h, t[2] / w, t[3] / h); ex.push(t[4] / 1000, t[5] / 1000, t[6] / 1000, t[7] / 1000); ol.push(t[8] / 100, t[9] / 100, t[10] / 100, t[11] / 100); });
      while (uv.length < 112) { uv.push(0); ex.push(0); ol.push(0); } o[k] = { f: o[k][0], uv: new Float32Array(uv), ex: new Float32Array(ex), ol: new Float32Array(ol), st: Math.sin(tilt * RAD), ct: Math.cos(tilt * RAD) }; }); return o;
  }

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

  /* ---------- colours ---------- */
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16) / 255; }); }
  function mix(a, b, k) { return a.map(function (v, i) { return v * (1 - k) + b[i] * k; }); }
  // the sun of js/houses3d.js (azimuth 222, 34 degrees from straight up), here as east, north, up; the numbers are linear light
  var SUN = [Math.sin(222 * RAD) * Math.sin(34 * RAD), Math.cos(222 * RAD) * Math.sin(34 * RAD), Math.cos(34 * RAD)], SHADE = [-SUN[0] / SUN[2], -SUN[1] / SUN[2]];
  var LIGHT = { dusk: [[0.03, 0.03, 0.06], [0.6, 0.53, 0.55]], night: [[0.02, 0.026, 0.06], [0.36, 0.42, 0.56]] };
  // leaves, needles, twigs: [in the dark, middle, in the light] of two trees; each tree stands somewhere between the two. Birch and leaf tree by season: bare, fresh, summer, autumn.
  // Quiet on purpose: amber is for the bars, and a bare tree is grey with a hair of brown: more brown looks like straw on a small screen, less turns pink on our ground (owner 2 Jan 2027)
  var COL = {
    spruce: ["#0d1f2a #235143 #4f8b6d", "#0f2228 #2a5b4a #629a70"], pine: ["#15262c #3a674f #7ba778", "#18282b #447150 #8cb37d"],
    birch: [["#272330 #686366 #a9a2a5", "#28242d #6d6567 #aca4a3"], ["#22362f #73a35a #bddc8f", "#24382c #82b05c #cce294"], ["#1b3236 #568653 #a0c47e", "#1e332f #689156 #b4ce84"], ["#2b2d2a #7d8347 #b4b070", "#30292a #9a8145 #cbb06c"]],
    leaf: [["#211d2a #605b5d #9e9798", "#221e28 #655d5e #a39b98"], ["#1a322f #5a9150 #a6cd80", "#1c332c #6a9f52 #b6d888"], ["#13282f #376d4d #7cad72", "#172b2c #46794e #8fb877"], ["#27292a #6f7645 #a8a668", "#30242a #8f5a40 #c58a60"]],
    stem: ["#1a1620 #55474a #8a7874", "#241a24 #8a5646 #d09a78", "#45415c #aca8c0 #efecf6", "#1d1824 #5f5558 #a39488"], snow: "#616ca2 #bec8e8 #f7f9ff", white: "#f1f5ff", ink: "#101632" };
  function day() { try { return W.BASEMAP.sun ? W.BASEMAP.sun() : 0; } catch (e) { return 0; } }   // js/basemap.js: the ground is lighter from sunrise to sunset, the trees a little too
  function look(sea) {
    var night = style() !== "mb-dusk", sun = day(), ink = rgb(COL.ink), flat = function (l) { var o = []; l.forEach(function (c) { c.split(" ").forEach(function (h) { o = o.concat(mix(rgb(h), ink, night ? 0.3 : 0).map(function (v) { return Math.min(1, v * (1 + 0.16 * sun)); })); }); }); return o; };
    return { night: night, bare: sea.leaf === 0, snow: sea.snow, art: sea.leaf === 0 ? "winter" : "summer", light: night ? LIGHT.night : LIGHT.dusk, white: mix(rgb(COL.white), rgb("#9fb0e6"), night ? 0.42 : 0.12), ink: ink,
      leaf: flat([].concat(COL.spruce, COL.pine, COL.birch[sea.leaf], COL.leaf[sea.leaf])), stem: flat(COL.stem), cap: flat([COL.snow]).map(function (v) { return v * (night ? 0.9 : 1); }) };
  }

  /* ---------- the layer (WebGL 2, instanced) ---------- */
  // one tree = [east, north, height, crown] + [shape, tint (+ 2 = inside a wood: no shadow), when it came]. u_k = [stretch, now, 1 = seen from above, pixels of 1 m at distance 1]
  var HEAD = "#version 300 es\nprecision highp float;\n";
  var TREE = HEAD + "layout(location=0) in vec2 a_q;layout(location=3) in vec4 i_a;layout(location=4) in vec3 i_b;uniform mat4 u_m;uniform vec4 u_far,u_k,u_f[28],u_e[28],u_o[28];out vec2 v_uv;out float v_a;" +
    "vec2 hull(int s){return vec2(a_q.x*u_o[s][int(a_q.y)],a_q.y/3.);}" +   // the outline of the shape: no empty corners to paint
    "float grow(){return u_far.w*(1.-smoothstep(u_far.z*.84,u_far.z,distance(i_a.xy,u_far.xy)))*smoothstep(0.,1.,(u_k.y-i_b.z)/" + GROW + ".);}";
  var VS = TREE + "uniform vec2 u_right,u_calm;uniform vec3 u_c[24],u_s[12];flat out vec3 v_0,v_1,v_2,v_3,v_4,v_5;" +
    "void main(){int s=int(i_b.x+.5),d=(s%12)/3,c=d*6;bool top=u_k.z>.5;if(top)s=24+d;vec4 f=u_f[s],e=u_e[s];vec2 q=hull(s);float k=grow(),x=q.x*e.x*i_a.w/e.w*k;" +
    "vec3 p=top?vec3(i_a.xy+vec2(x,(q.y*2.-1.)*e.x*i_a.w/e.w*k),i_a.z*.55*k):vec3(i_a.xy+u_right*x,mix(e.y,e.z,q.y)*i_a.z*u_k.x*k);gl_Position=u_m*vec4(p,1.);v_uv=f.xy+vec2(q.x*.5+.5,1.-q.y)*f.zw;" +
    "v_a=u_calm.y*(d>1?mix(u_calm.x,1.,smoothstep(8.,30.,i_a.z*u_k.w/gl_Position.w)):1.);float y=mod(i_b.y,2.);v_0=mix(u_c[c],u_c[c+3],y);v_1=mix(u_c[c+1],u_c[c+4],y);v_2=mix(u_c[c+2],u_c[c+5],y);v_3=u_s[d*3];v_4=u_s[d*3+1];v_5=u_s[d*3+2];}";
  // the picture as numbers: red = light, green = leaf (1) or stem (0), blue = snow, alpha = tree
  var FS = HEAD + "in vec2 v_uv;in float v_a;flat in vec3 v_0,v_1,v_2,v_3,v_4,v_5;uniform sampler2D u_t;uniform vec3 u_w[3];uniform float u_snow;out vec4 o;" +
    "vec3 ramp(vec3 a,vec3 b,vec3 c,float s){return s<.55?mix(a,b,s/.55):mix(b,c,(s-.55)/.45);}" +
    "void main(){vec4 t=texture(u_t,v_uv,-.2);vec3 d=t.rgb/max(t.a,.004);vec3 c=mix(ramp(v_3,v_4,v_5,d.r),ramp(v_0,v_1,v_2,d.r),d.g);c=mix(c,ramp(u_w[0],u_w[1],u_w[2],d.r),u_snow*smoothstep(.16,.7,d.b));o=vec4(c,1.)*(t.a*v_a);}";
  // the shadow: the same picture, soft, laid on the ground away from the sun
  var VSS = TREE + "uniform vec2 u_sh;void main(){int s=int(i_b.x+.5);vec4 f=u_f[s],e=u_e[s];vec2 q=hull(s);float k=grow();vec2 r=normalize(vec2(-u_sh.y,u_sh.x))*(-q.x*e.x*i_a.w/e.w);" +
    "v_uv=f.xy+vec2(q.x*.5+.5,1.-q.y)*f.zw;gl_Position=u_m*vec4(i_a.xy+(r+u_sh*clamp(i_a.z,0.,16.)*mix(e.y,e.z,q.y))*k,.12,1.);v_a=smoothstep(7.,18.,i_a.z*u_k.w/gl_Position.w);if(v_a<.04||i_b.y>1.5)gl_Position=vec4(2.,2.,2.,1.);}";
  var FSS = HEAD + "in vec2 v_uv;in float v_a;uniform sampler2D u_t;uniform vec4 u_ink;out vec4 o;void main(){o=vec4(u_ink.rgb,1.)*(texture(u_t,v_uv,1.3).a*u_ink.a*v_a);}";

  function program(gl, vs, fs) {
    var p = gl.createProgram(); [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (x) { var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error("tree shader " + gl.getShaderInfoLog(s)); gl.attachShader(p, s); });
    gl.linkProgram(p); var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (var i = 0; i < n; i++) { var a = gl.getActiveUniform(p, i); u[a.name.replace("[0]", "")] = gl.getUniformLocation(p, a.name); }
    return { p: p, u: u };
  }
  function setup(gl) {
    var g = { gl: gl, tree: program(gl, VS, FS), shade: program(gl, VSS, FSS), inst: gl.createBuffer(), quad: gl.createBuffer(), vao: gl.createVertexArray(), tex: null, art: "", data: null };
    gl.bindVertexArray(g.vao); gl.bindBuffer(gl.ARRAY_BUFFER, g.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, 0, 1, 0, -1, 1, 1, 1, -1, 2, 1, 2, -1, 3, 1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, g.inst); [[3, 4, 0], [4, 3, 16]].forEach(function (a) { gl.enableVertexAttribArray(a[0]); gl.vertexAttribPointer(a[0], a[1], gl.FLOAT, false, 28, a[2]); gl.vertexAttribDivisor(a[0], 1); });
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); return g;
  }
  function free() { var g = G; G = null; if (!g || g.gl.isContextLost()) return; g.gl.deleteVertexArray(g.vao); [g.inst, g.quad].forEach(function (b) { g.gl.deleteBuffer(b); }); if (g.tex) g.gl.deleteTexture(g.tex); [g.tree, g.shade].forEach(function (x) { g.gl.deleteProgram(x.p); }); }
  function paper(gl, name) {   // the picture of this season -> graphics memory, with smaller copies for far trees
    if (G.tex) gl.deleteTexture(G.tex); G.tex = gl.createTexture(); G.art = name; gl.bindTexture(gl.TEXTURE_2D, G.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, arts[name].im); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D); [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAX_LEVEL, 4]].forEach(function (q) { gl.texParameteri(gl.TEXTURE_2D, q[0], q[1]); });
  }
  function art(name) {   // load the picture of this season, one time; it does not come = no trees, no message, again after a minute
    var a = arts[name]; if (a || !ART[name] || !W.Image) return; a = arts[name] = { im: null, t: 0 }; var im = new W.Image(); im.decoding = "async";
    im.onload = function () { a.im = im; a.t = W.performance.now(); if (gm) gm.triggerRepaint(); }; im.onerror = function () { W.setTimeout(function () { delete arts[name]; }, 60000); }; im.src = "./trees/" + ART[name].f;
  }
  function step(a, b, v) { var t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }
  // the map's matrix for a place: metres east, north, up from O (mercator); in double numbers, so nothing shakes at zoom 19
  function local(M, O, C) { var m = new Float32Array(16), i; for (i = 0; i < 4; i++) { m[i] = M[i] / C; m[4 + i] = -M[4 + i] / C; m[8 + i] = M[8 + i] / C; m[12 + i] = M[i] * O[0] + M[4 + i] * O[1] + M[12 + i]; } return m; }
  // how much of the trees stands: 0 = nothing to draw. Bare trees only in a tilted map; with leaves the flat map shows crowns from above and the two change softly
  function standing(bare, pitch) { return bare ? { side: step(P0, P1, pitch), top: 0 } : { side: step(9, 19, pitch), top: 1 - step(17, 25, pitch) }; }
  function render(gl, M) {
    if (!fed || !fed.n || !gm) return; var z = gm.getZoom(), k = fed.look, p = gm.getPitch(), h = standing(k.bare, p), a = arts[k.art], now = W.performance.now(); if (z <= Z0 || !a || !a.im || (h.side <= 0 && h.top <= 0)) return;
    if (!G || G.gl !== gl) { try { G = setup(gl); } catch (e) { stats.err = e.message; fed = null; return; } }
    frame(); gl.activeTexture(gl.TEXTURE0); if (G.art !== k.art) paper(gl, k.art); else gl.bindTexture(gl.TEXTURE_2D, G.tex);
    gl.bindVertexArray(G.vao); gl.bindBuffer(gl.ARRAY_BUFFER, G.inst); if (G.data !== fed.data) { gl.bufferData(gl.ARRAY_BUFFER, fed.data, gl.DYNAMIC_DRAW); G.data = fed.data; }
    var O = fed.O, m = local(M, O, fed.C), c = gm.getCenter(), cx = (mx(c.lng) - O[0]) * fed.C, cy = -(my(c.lat) - O[1]) * fed.C, A = ART[k.art], P = Math.max(P0, p) * RAD, B = gm.getBearing() * RAD, wait = S() && S().reduced && S().reduced() ? 1 : step(0, GROW, now - a.t);
    var size = step(Z0, Z1, z) * wait, stretch = (Math.sin(P) + 0.25 * Math.cos(P)) / (A.st + 0.25 * A.ct) * A.st / Math.sin(P), px = 512 * Math.pow(2, z) / fed.C * (m[3] * cx + m[7] * cy + m[15]);
    var use = function (x, s, top) { gl.useProgram(x.p); gl.uniformMatrix4fv(x.u.u_m, false, m); gl.uniform4f(x.u.u_far, cx, cy, fed.R, s); gl.uniform4f(x.u.u_k, stretch, now, top, px); gl.uniform4fv(x.u.u_f, A.uv); gl.uniform4fv(x.u.u_e, A.ex); gl.uniform4fv(x.u.u_o, A.ol); gl.uniform1i(x.u.u_t, 0); return x.u; }, draw = function () { gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 8, fed.n); }, u;
    gl.disable(gl.CULL_FACE); gl.depthMask(false);   // the trees look at the depth (a house hides them) and do not write it: they are drawn from far to near
    if (fed.shade) { u = use(G.shade, size * (k.bare ? h.side : 1), 0); gl.uniform2fv(u.u_sh, SHADE); gl.uniform4f(u.u_ink, k.ink[0], k.ink[1], k.ink[2], k.night ? 0.42 : 0.36); draw(); }
    [[h.top, 1], [h.side, 0]].forEach(function (q) {
      if (q[0] <= 0) return; u = use(G.tree, size * (q[1] || !k.bare ? 1 : q[0]), q[1]); gl.uniform2f(u.u_right, Math.cos(B), -Math.sin(B)); gl.uniform2f(u.u_calm, k.bare ? 0.6 : 1, q[1] || !k.bare ? q[0] : 1); gl.uniform3fv(u.u_c, k.leaf); gl.uniform3fv(u.u_s, k.stem); gl.uniform3fv(u.u_w, k.cap); gl.uniform1f(u.u_snow, k.snow ? 1 : 0); draw();
    });
    gl.depthMask(true); gl.bindVertexArray(null); gl.bindTexture(gl.TEXTURE_2D, null); if (now - Math.max(a.t, fed.last) < GROW + 400) gm.triggerRepaint();   // some trees are still growing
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

  // the trees of this view, packed for the layer
  function pick(m, sea) {
    var c = m.getCenter(), z = m.getZoom(), weak = light(), R = reach(z, weak), O = [mx(c.lng), my(c.lat)], C = CIRC * Math.cos(c.lat * RAD), q = corners(m, O, C, R), wide = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), margin = Math.max(50, Math.min(160, wide * 0.25)), P = planes(q, margin), pitch = m.getPitch() * RAD;
    var ppm = 512 * Math.pow(2, z) / C, sp = Math.sin(pitch) / (1.5 * m.getContainer().clientHeight / ppm), B = m.getBearing() * RAD, sb = Math.sin(B), cb = Math.cos(B), pts = spots(c, R + 200, O, C), g = grid(pts), cand = [], seen = 0, R2 = R * R, above = m.getPitch() < 12;
    Object.keys(tiles).forEach(function (key) {
      var t = tiles[key]; if (!t.a) return; var k = key.split("_"), y0 = k[0] * D[0], x0 = k[1] * D[1];
      var ox = (mx(x0) - O[0]) * C, sx = D[1] / 360 * C / 2048, oy = -(my(y0) - O[1]) * C, sy = (my(y0) - my(y0 + D[0])) * C / 2048, a = t.a, far = ox > R || oy > R || ox + 2048 * sx < -R || oy + 2048 * sy < -R; if (far) return;
      for (var i = 0; i < a.length; i++) { var v = a[i], x = ox + ((v & 2047) + 0.5) * sx, y = oy + (((v >>> 11) & 2047) + 0.5) * sy; if (x * x + y * y > R2 || !inside(P, x, y)) continue; seen++;
        var h = H0 + ((v >>> 22) & 63) * HS, r = CROWN[v >>> 30]; if (h * ppm < 4.5 * (1 + (x * sb + y * cb) * sp) || (above && 2 * r * ppm < 4.6) || atBar(g, x, y, h, r)) continue;   // smaller than that = a speck, not a tree; from above the crown counts
        cand.push([x, y, h, r, v, t.t]); }
    });
    stats.seen = seen; return group(cand, { O: O, C: C, R: R, z: z, at0: { lat: c.lat, lng: c.lng }, bars: pts.length, pitch: m.getPitch(), turn: m.getBearing(), P: P, weak: weak, sea: sea, sb: sb, cb: cb, view: m.getContainer().clientWidth * m.getContainer().clientHeight }, function (x, y, h) { return h * ppm / Math.max(0.3, 1 + (x * sb + y * cb) * sp); });
  }
  // Too much to paint: a wood hides most of its own trees. `paint` = how many times the trees would fill the screen. Over PAINT (only in a wood, never in a town):
  // the trees inside a wood lose their shadow (nobody sees the ground there), then some of them go and the rest get a little wider. A tree that stands free always stays.
  function wood(cand) {   // t[7] = true for a tree inside a wood: 6 or more on 27 x 27 m (80 on a hectare: a real forest in this data)
    var g = new Map(), id = function (x, y) { return Math.floor(x / 9) * 65536 + Math.floor(y / 9); }, i, n, dx, dy; cand.forEach(function (t) { var k = id(t[0], t[1]); g.set(k, (g.get(k) || 0) + 1); });
    for (i = 0; i < cand.length; i++) { n = 0; for (dx = -9; dx <= 9; dx += 9) for (dy = -9; dy <= 9; dy += 9) n += g.get(id(cand[i][0] + dx, cand[i][1] + dy)) || 0; cand[i][7] = n > 5; }
  }
  function thin(cand, f, size) {
    var cap = f.weak ? 700 : slow ? CAP / 2 : CAP, lim = PAINT * (f.weak ? 0.4 : slow ? 0.5 : 1), sum = 0, woods = 0, q, w;
    cand.forEach(function (t) { var h = size(t[0], t[1], t[2]); t[6] = h; t[7] = false; t[8] = h * h * 1.5 * t[3] / t[2] / f.view; sum += t[8] * 1.6; });   // 1.6 = with its shadow
    if (sum > lim) {
      wood(cand); cand.forEach(function (t) { if (t[7]) woods += t[8]; }); sum -= woods * 0.6;
      if (sum > lim && woods > 0) { q = Math.max(0.4, 1 - (sum - lim) / woods); w = Math.min(1.35, Math.pow(1 / q, 0.35)); sum += woods * (q * w - 1); cand = cand.filter(function (t) { if (!t[7]) return true; t[3] *= w; return hash(t[4] ^ 77) <= q; }); }
    }
    if (cand.length > cap) {   // still too many: the nearest ones all stay, farther away some go and the rest get wider
      var d = cand.map(function (t) { return t[0] * t[0] + t[1] * t[1]; }), k = Math.floor(cap * 0.5), far = d.slice().sort(function (a, b) { return a - b; })[k], keep = (cap - k) / (cand.length - k), e = Math.min(1.5, Math.sqrt(1 / keep));
      cand = cand.filter(function (t, n) { if (d[n] <= far) return true; if (hash(t[4] ^ 55) > keep) return false; t[3] *= e; return true; });
    }
    f.paint = Math.round(sum * 100) / 100; return cand;
  }
  // which of the three shapes: the one that is as wide as the real crown, with some chance, so that two trees side by side are not the same
  function shape(ex, kind, q, v) { var best = 0, min = 1e9, i, d; for (i = 0; i < 3; i++) { d = Math.abs(Math.log(q / ex[(kind * 3 + i) * 4 + 3])) + 0.55 * hash(v + i * 7919); if (d < min) { min = d; best = i; } } return kind * 3 + best; }
  function group(cand, f, size) {   // [x, y, height, crown, shape, tint, when it came] for each tree, the far ones first: a near tree is drawn over a far one
    var A = ART[look(f.sea).art], dpr = Math.min(W.devicePixelRatio || 1, 2), data, i, late = 0, calm = S() && S().reduced && S().reduced(); cand = thin(cand, f, size);
    cand.forEach(function (t) { t[9] = t[0] * f.sb + t[1] * f.cb; }); cand.sort(function (a, b) { return b[9] - a[9]; }); data = new Float32Array(cand.length * 7);
    for (i = 0; i < cand.length; i++) {
      var t = cand[i], b = i * 7, h = t[2], k = (t[4] >>> 28) & 3, n = shape(A.ex, k, t[3] / h, t[4]), w = A.ex[n * 4 + 3] * h, r = Math.max(Math.min(t[3], w * 1.4), Math.min(w * 0.7, t[3] * 1.5));
      data[b] = t[0]; data[b + 1] = t[1]; data[b + 2] = h; data[b + 3] = r; data[b + 4] = n + (t[6] * dpr < 70 ? 12 : 0); data[b + 5] = hash(t[4] ^ 991) * 0.999 + (t[7] ? 2 : 0); data[b + 6] = calm ? -1e6 : t[5] + 250 * hash(t[4]); late = Math.max(late, t[5]);
    }
    f.data = data; f.n = cand.length; f.tri = f.n * (f.weak ? 6 : 12); f.last = late; f.shade = !f.weak; return f;
  }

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
      W.fetch("./trees/" + k + ".bin").then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(function (b) { if (!tiles[k]) return; tiles[k].a = new Uint32Array(b, 0, b.byteLength >> 2); tiles[k].t = W.performance.now(); credits(); update(true); }).catch(function () { if (tiles[k]) tiles[k].bad = Date.now(); });   // again after 30 s, not at each move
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
  // The trees only look at the depth, so every solid thing must be drawn before them, also a layer of another module that comes later. Only the string lights come after them
  function late(m) { var L = (m.style && (m.style._order || m.style.order)) || [], i = L.indexOf(ID); return i >= 0 && L.slice(i + 1).some(function (id) { var x = id === "olnu-strings" ? null : m.getLayer(id); return !!x && /^(custom|fill-extrusion|building|model)$/.test(x.type); }); }
  function ensure(m) {   // after the houses in slot "middle": under every bar, pin and name
    var std = isStd(m), sig = ["olnu-roofs-3d", "olnu-houses-far", "olnu-arena-3d", "pn-ss-park", "pn-ss-tree3d", "olnu-landmarks"].map(function (l) { return m.getLayer(l) ? 1 : 0; }).join("");
    if (!m.getLayer(ID)) {
      var l = { id: ID, type: "custom", renderingMode: "3d", render: render, onRemove: free };
      if (std) { l.slot = "middle"; m.addLayer(l); } else m.addLayer(l, firstSymbol(m)); sigT = sig;
    } else if (sig !== sigT || (std && late(m))) {   // the houses (or the flowers of js/seasonmap.js on the grass) came later: the landmarks and the soft edges of the trees must be drawn after them
      sigT = sig; ["olnu-landmarks", ID].forEach(function (id) { try { if (m.getLayer(id)) m.moveLayer(id, std ? undefined : firstSymbol(m)); } catch (e) {} });
    }
  }
  function key(sea) { return style() + "|" + sea.leaf + "|" + sea.snow + "|" + light() + "|" + slow + "|" + day(); }
  // a new set is needed when a corner of the view leaves the ground that the last set covers, or when sizes change
  function due(m, k) {
    if (!fed || fed.key !== k) return true; var z = m.getZoom(), p = m.getPitch(); if (Math.abs(z - fed.z) > 0.6 || Math.abs(p - fed.pitch) > 12 || Math.abs(m.getBearing() - fed.turn) > 20) return true;
    return corners(m, fed.O, fed.C, 1e5).some(function (q) { return Math.hypot(q[0], q[1]) < fed.R ? !inside(fed.P, q[0], q[1]) : false; }) || Math.hypot((mx(m.getCenter().lng) - fed.O[0]) * fed.C, (my(m.getCenter().lat) - fed.O[1]) * fed.C) > fed.R * 0.12;
  }
  function update(force) {
    var m = glm(); if (!m || !map || !m.style) return; gm = m; hook(m);
    if (!allowed()) { off(m); return; } if (m.getZoom() < Z0 - 0.3) return; var sea = season(); if (sea.leaf === 0 && m.getPitch() < 2) return;   // a flat map with bare trees: nothing to draw, nothing to load
    if (!ix) { index().then(function () { if (ix) update(); }); return; }
    art(sea.leaf === 0 ? "winter" : "summer"); if (!pull(m) && !fed) return; var k = key(sea), t0 = W.performance.now(); if (!force && !due(m, k)) return;
    try { ensure(m); var f = pick(m, sea); f.key = k; f.look = look(sea); fed = f; stats.feeds++; stats.n = f.n; stats.tri = f.tri; stats.paint = f.paint; stats.ms = Math.round((W.performance.now() - t0) * 10) / 10; m.triggerRepaint(); } catch (e) { stats.err = String(e && e.message || e); try { console.warn("pn trees3d", stats.err); } catch (x) {} }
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

  function each() {   // the trees of this view as [lng, lat, height, crown, kind, shape]: for tests
    var o = [], i, d; for (i = 0; fed && i < fed.n; i++) { d = fed.data.subarray(i * 7, i * 7 + 7); o.push([(fed.O[0] + d[0] / fed.C - 0.5) * 360, Math.atan(Math.sinh(Math.PI * (1 - 2 * (fed.O[1] - d[1] / fed.C)))) / RAD, d[2], d[3], Math.floor((d[4] % 12) / 3), d[4]]); } return o;
  }

  W.TREES3D = {
    LAYER: ID, kit: { program: program, local: local, mx: mx, my: my, rgb: rgb, mix: mix, look: look, season: season, std: isStd, before: firstSymbol, map: glm, SUN: SUN, SHADE: SHADE, CIRC: CIRC },   // js/landmarks3d.js draws with the same tools
    init: function (api) {
      if (map || !api || !api.map) return; map = api.map; var n = 0, t = W.setInterval(function () { update(); if (hooked || ++n > 120) W.clearInterval(t); }, 500);
      W.document.addEventListener("basemap:change", function () { W.setTimeout(update, 0); }); ["pnseason:change", "basemap:light"].forEach(function (e) { W.document.addEventListener(e, function () { update(); }); });
    },
    onPoll: function () { if (bars()) update(true); },   // a bar that came later: its trees step aside
    _state: function () { return Object.assign({ on: !!(fed && fed.n), tiles: Object.keys(tiles).length, z: fed && fed.z, slow: slow, kinds: fed && each().reduce(function (o, t) { o[t[4]]++; return o; }, [0, 0, 0, 0]), art: fed && arts[fed.look.art] ? !!arts[fed.look.art].im : false, key: fed && fed.key }, stats); },
    _drawn: each, _frame: frame, _leaf: leaf, _standing: standing, _art: ART, _look: look, _group: group, _sun: SUN, _shade: SHADE, _update: update
  };
  if (W.PN && W.PN.mod) W.PN.mod("TREES3D");
})();
