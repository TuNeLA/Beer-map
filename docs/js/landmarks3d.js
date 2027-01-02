/* PintsNow — LANDMARKS3D: the few buildings that say "this is our town", made by hand. window.LANDMARKS3D.
   Owner 1 Jan 2027: "You have to make sure that the buildings are the best". A plain block with the right outline is not enough for a
   bell tower or a water tower: you know your town by them.
   - Data: docs/landmarks.json. Place, width and height come from open measured data (Lantmäteriet outline, Naturvårdsverket height
     class); "src" says what is measured and what is a guess. The form between is a simple drawing, not a model of every board.
   - One item = parts: t [sides, radius at the foot, radius at the top, z0, z1, colour] (4 sides: half the width) and
     b [x, y, half width, half depth, z0, z1, colour, times round] (a box, repeated round the middle). Metres.
   - Drawn like the trees (js/trees3d.js kit): own small layer, the sun of the houses, the same depth, a shadow, snow on the roofs.
   - The plain house with the same outline steps aside: js/map3d.js asks owns(). Nothing to tap, no name, no light: the bars stay first.
   - localStorage "pn_landmarks" = "0", or "pn_roofs" = "0" (the switch of js/houses3d.js), turns it off on one phone. */
(function () {
  "use strict";
  var W = window, ID = "olnu-landmarks", Z0 = 13.6, Z1 = 14.4, items = [], asked = false, G = null, geo = null, hooked = null, map = null, stats = { n: 0, tri: 0, err: "" };
  function K() { return W.TREES3D && W.TREES3D.kit; }
  function allowed() { try { if (W.localStorage.getItem("pn_roofs") === "0" || W.localStorage.getItem("pn_landmarks") === "0") return false; } catch (e) {} return !!K(); }

  /* ---------- parts -> triangles ---------- */
  function corners(n, r, z, a) { var o = [], f = n === 4 ? Math.SQRT2 : 1, t = n === 4 ? Math.PI / 4 : Math.PI / n, i; for (i = 0; i < n; i++) { var q = a + t + i * 2 * Math.PI / n; o.push([f * r * Math.cos(q), f * r * Math.sin(q), z]); } return o; }
  function tri(v, a, b, c, col) {
    var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]); if (l < 1e-9) return;
    [a, b, c].forEach(function (p) { v.push(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, col[0], col[1], col[2]); });
  }
  function solid(v, A, B, col) { var n = A.length, i, j; for (i = 0; i < n; i++) { j = (i + 1) % n; tri(v, A[i], A[j], B[j], col); tri(v, A[i], B[j], B[i], col); } for (i = 1; i + 1 < n; i++) tri(v, B[0], B[i], B[i + 1], col); }   // sides + the lid
  function build(it, rgb) {   // -> { v: [x, y, z, nx, ny, nz, r, g, b ...], pts: every corner, for the shadow }
    var v = [], turn = (it.turn || 0) * Math.PI / 180, pts = [];
    (it.t || []).forEach(function (p) { var A = corners(p[0], p[1], p[3], turn), B = corners(p[0], p[2], p[4], turn); solid(v, A, B, rgb(p[5])); pts = pts.concat(A, B); });
    (it.b || []).forEach(function (p) { for (var k = 0; k < (p[7] || 1); k++) { var a = turn + k * 2 * Math.PI / (p[7] || 1), c = Math.cos(a), s = Math.sin(a), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (w) { var x = p[0] + w[0] * p[2], y = p[1] + w[1] * p[3]; return [x * c - y * s, x * s + y * c]; });
      solid(v, q.map(function (w) { return [w[0], w[1], p[4]]; }), q.map(function (w) { return [w[0], w[1], p[5]]; }), rgb(p[6])); } });
    return { v: v, pts: pts };
  }
  function hull(p) {   // the outline of the shadow: one shape, so it is not darker where parts lie over each other
    p = p.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }); var half = function (l) { var o = []; l.forEach(function (q) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (q[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (q[0] - o[o.length - 2][0]) <= 0) o.pop(); o.push(q); }); o.pop(); return o; };
    return half(p).concat(half(p.reverse()));
  }
  function make() {   // all items in one buffer, metres from the first one
    var k = K(), O = [k.mx(items[0].at[0]), k.my(items[0].at[1])], C = k.CIRC * Math.cos(items[0].at[1] * Math.PI / 180), v = [], sh = [];
    items.forEach(function (it) {
      var b = build(it, k.rgb), x = (k.mx(it.at[0]) - O[0]) * C, y = -(k.my(it.at[1]) - O[1]) * C, h, i;
      for (i = 0; i < b.v.length; i++) v.push(b.v[i] + (i % 9 === 0 ? x : i % 9 === 1 ? y : 0));
      h = hull(b.pts.map(function (p) { var z = Math.min(p[2], 20); return [p[0] + k.SHADE[0] * z, p[1] + k.SHADE[1] * z]; }));
      for (i = 1; i + 1 < h.length; i++) [h[0], h[i], h[i + 1]].forEach(function (p) { sh.push(x + p[0], y + p[1], 0.11, 0, 0, 1, 0, 0, 0); });
    });
    stats.n = items.length; stats.tri = (v.length + sh.length) / 27; return { O: O, C: C, n: v.length / 9, ns: sh.length / 9, data: new Float32Array(v.concat(sh)) };
  }

  /* ---------- the layer ---------- */
  var VS = "#version 300 es\nprecision highp float;layout(location=0) in vec3 a_p;layout(location=1) in vec3 a_n;layout(location=2) in vec3 a_c;uniform mat4 u_m;uniform vec3 u_sun,u_amb,u_dir,u_ink,u_white;uniform vec4 u_k;uniform float u_up;out vec4 v_c;" +
    "void main(){vec3 lit=pow(u_amb+u_dir*max(dot(a_n,u_sun),0.),vec3(1./2.2)),b=mix(a_c,u_ink,u_k.y);b=mix(b,u_white,u_k.z*.9*smoothstep(.4,.62,a_n.z));v_c=u_k.w>.5?vec4(u_ink,1.)*.3:vec4(b*(.5+.5*lit)*mix(.9,1.04,smoothstep(0.,12.,a_p.z)),1.);gl_Position=u_m*vec4(a_p.xy,a_p.z*u_k.x+u_up,1.);}";
  var FS = "#version 300 es\nprecision mediump float;in vec4 v_c;out vec4 o;void main(){o=v_c;}";
  function setup(gl) {
    var g = { gl: gl, x: K().program(gl, VS, FS), buf: gl.createBuffer(), vao: gl.createVertexArray() }; gl.bindVertexArray(g.vao); gl.bindBuffer(gl.ARRAY_BUFFER, g.buf); gl.bufferData(gl.ARRAY_BUFFER, geo.data, gl.STATIC_DRAW);
    [0, 1, 2].forEach(function (i) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); }); gl.bindVertexArray(null); return g;
  }
  function lift(m) { try { return (m.queryTerrainElevation && m.queryTerrainElevation(items[0].at)) || 0; } catch (e) { return 0; } }   // the base map lifts its ground below zoom 14 (js/arena3d.js)
  function render(gl, M) {
    var m = K().map(), z = m ? m.getZoom() : 0, u, k, t; if (!geo || z <= Z0) return;
    if (!G || G.gl !== gl) { try { G = setup(gl); } catch (e) { stats.err = e.message; geo = null; return; } }
    k = K().look(K().season()); t = Math.min(1, (z - Z0) / (Z1 - Z0)); u = G.x.u; gl.useProgram(G.x.p); gl.disable(gl.CULL_FACE); gl.bindVertexArray(G.vao); gl.uniformMatrix4fv(u.u_m, false, K().local(M, geo.O, geo.C));
    gl.uniform1f(u.u_up, lift(m)); gl.uniform3fv(u.u_sun, K().SUN); gl.uniform3fv(u.u_amb, k.light[0]); gl.uniform3fv(u.u_dir, k.light[1]); gl.uniform3fv(u.u_ink, k.ink); gl.uniform3fv(u.u_white, k.white);
    gl.depthMask(false); gl.uniform4f(u.u_k, t, 0, 0, 1); gl.drawArrays(gl.TRIANGLES, geo.n, geo.ns); gl.depthMask(true);
    gl.uniform4f(u.u_k, t, k.night ? 0.3 : 0.06, k.snow ? 1 : 0, 0); gl.drawArrays(gl.TRIANGLES, 0, geo.n); gl.bindVertexArray(null);
  }
  function free() { var g = G; G = null; if (!g || g.gl.isContextLost()) return; g.gl.deleteVertexArray(g.vao); g.gl.deleteBuffer(g.buf); g.gl.deleteProgram(g.x.p); }

  /* ---------- life ---------- */
  function update() {
    var k = K(), m = k && k.map(); if (!m || !m.style) return;
    if (hooked !== m) { hooked = m; m.on("style.load", function () { W.setTimeout(update, 300); }); m.on("moveend", update); m.on("webglcontextrestored", function () { G = null; }); }
    if (!allowed()) { try { if (m.getLayer(ID)) m.removeLayer(ID); } catch (e) {} return; }
    if (!asked) { if (m.getZoom() < Z0) return; asked = true; W.fetch("./landmarks.json").then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { items = (j && j.items) || []; if (!items.length) return; geo = make(); update(); try { W.MAP3D._sync(); } catch (e) {} }).catch(function () {}); return; }
    if (!geo || m.getLayer(ID)) return;
    try { var l = { id: ID, type: "custom", renderingMode: "3d", render: render, onRemove: free }; if (k.std(m)) { l.slot = "middle"; m.addLayer(l); } else m.addLayer(l, k.before(m)); } catch (e) { stats.err = String(e && e.message || e); }
  }
  W.LANDMARKS3D = {
    init: function (api) { if (map || !api || !api.map) return; map = api.map; var n = 0, t = W.setInterval(function () { update(); var m = K() && K().map(); if ((m && m.getLayer(ID)) || ++n > 170) W.clearInterval(t); }, 700); W.document.addEventListener("basemap:change", function () { W.setTimeout(update, 50); }); },
    // is this house (its middle, [lng, lat]) one of ours? Then js/map3d.js leaves it out
    owns: function (c) { if (W.ARENA3D && W.ARENA3D.owns(c)) return true; if (!geo || !allowed()) return false; for (var i = 0; i < items.length; i++) { var a = items[i].at; if (Math.abs(c[1] - a[1]) * 111320 < (items[i].own || 4) && Math.abs(c[0] - a[0]) * 111320 * Math.cos(a[1] * Math.PI / 180) < (items[i].own || 4)) return true; } return false; },
    _state: function () { return Object.assign({ on: !!geo }, stats); }, _update: update, _build: build, _hull: hull
  };
  if (W.PN && W.PN.mod) W.PN.mod("LANDMARKS3D");
})();
