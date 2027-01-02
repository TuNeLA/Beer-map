/* PintsNow — HOUSES3D: who draws the Lantmäteriet houses near the middle of the view, and how they look. window.HOUSES3D, used by MAP3D only.
   Owner 1 Jan 2027: "You have to make sure that the buildings are the best, right? ... Like try to make this in the best way you can."
   Owner 2 Jan 2027: "have it so that the building where this bar is, is actually colored in this yellow or orange color", "some buildings are
   actually colored, which I love it", "I want everything to look really good ... you have to look into the speed of things".
   - MAP3D (js/map3d.js) owns the data: solids with h = top of the roof in metres, c = use class, r = roof code (1 gabled, 2 hipped, 3 flat, 4 flat
     with a rim), and, in the small laser tiles (js/housetiles.js), e = top of the walls and f.x = the measured roof of each wing.
   - Three ways to draw them; when one cannot, the next one takes over, and a house never disappears:
     1. mesh: js/houses-gl.js, our own layer with true roofs (no file from Mapbox).
     2. building: mapbox-gl's own "building" layer (3.32, the same one that Mapbox Standard uses): roofs from the outline, windows on the walls. A home
        stands on a plain block of FOOT metres; base 0 = big shop windows, only for the house of a bar. Its roof maker is a small WASM file (44 KB).
     3. blocks: the plain blocks of js/map3d.js. Also with saveData, or localStorage "pn_roofs" = "0".
   - The house of a bar is warm as a whole, or only the bar's own part of a big one: own(). In way 2 and for a part it is a coat just outside the normal house.
   - Colours: look() picks walls and roof by the kind of house and its place, so they are the same at every visit; skin() puts them into the light of now.
     They are quiet: a strong yellow or orange is always a bar.
   - A failure is a PAUSE (20 s, 40 s ... 5 min), never "off for this visit", and it writes one line in the log. Only houses that got a
     roof and stand in the picture count (owner 2 Jan 2027: "when I went away from Ludvika and went back ... no nice roofs, no windows":
     with only the edge of the town in the picture the app saw no roof near the middle and switched them off for the whole visit).
   - Farther away than radius() the same houses are plain blocks in the same colour (rest()): a tilted view still has its town
     to the horizon, and the phone draws about a third of the triangles.
   - Shadows: every house throws one on the ground, away from that sun and as long as the house is high (shade()). Without it the
     houses float. Flat plates 6 cm high with one shared see-through colour: two shadows on each other do not get darker.
   - Windows are decoration. They tell nothing about people. They are pale and few, fewer late at night; the eye must find the bars first.
   - Light: the app's map runs without Mapbox's 3D light (js/basemap.js look(): our colours are tuned like that). Way 2 always wants light; without
     it every house is black (seen on the real map on 1 Jan 2027). So the houses get a small sun of their own, sun() below. Nothing else on the map changes.
   - Snow: when the season clock says that snow has fallen (js/seasonclock.js wx.fallen) the roofs are white. */
(function () {
  "use strict";
  var W = window, RAD = Math.PI / 180, KY = 110540;
  var SRC = "olnu-roofs", SHD = "olnu-roofs-shade", L_SHADE = "olnu-roofs-shadow", L_FOOT = "olnu-roofs-foot", L_ROOF = "olnu-roofs-3d", RST = "olnu-roofs-rest", L_REST = "olnu-roofs-rest", BRS = "olnu-bar-house", L_BAR = "olnu-bar-house";
  var Z_MIN = 14.3;                          // GL zoom (= Leaflet zoom - 1): below it the plain blocks, from here the roofs (a hard swap: an opacity below 1 draws the layer twice)
  var FOOT = 0.5, WALL_MIN = 4, COAT = 0.12;
  var ROOF = { 1: "gabled", 2: "hipped", 3: "flat", 4: "parapet" };
  var EMPTY = { type: "FeatureCollection", features: [] };
  var state = "", url = "", fed = null, fedAt = 0, misses = 0, fails = 0, pausedTo = 0, stats = { houses: 0, walls: 0, ms: 0, feeds: 0, bars: 0 };

  /* ---------- a failure is a pause ---------- */
  function wait() { return Math.max(0, pausedTo - performance.now()); }   // ms until the next try
  function pause(m, why) {
    fails++; pausedTo = performance.now() + Math.min(300000, 10000 * Math.pow(2, Math.min(fails, 6))); misses = 0; stats.why = why; stats.fails = fails; if (m) drop(m, true);
    try { console.warn("olnu houses3d: plain blocks for " + Math.round(wait() / 1000) + " s (" + why + ")"); } catch (e) {}
    try { if (fails < 4 && W.PNLOG) W.PNLOG.event("err.js", { m: "roofs pause: " + String(why).slice(0, 80), f: "houses3d.js" }); } catch (e) {}
    return false;
  }

  /* ---------- may this phone do it? ---------- */
  function wasm() { try { return !!new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])); } catch (e) { return false; } }
  function allowed() {
    try { if (localStorage.getItem("pn_roofs") === "0") return false; } catch (e) {}
    try { var c = W.navigator.connection; if (c && c.saveData) return false; } catch (e) {}
    return true;
  }
  // "" = not asked, "wait", "ok", "no" (this phone cannot or must not). done() runs when the answer comes. No network = asked again after the pause.
  function check(done, m) {
    if (wait() > 0) return false; if (mesh(m)) return true; if (state) return state === "ok";
    var gl = W.mapboxgl, u = gl && gl.buildingGenUrl;
    if (!u || !allowed() || !wasm()) { state = "no"; return false; }
    state = "wait"; url = /^https?:/.test(u) ? u : "https://api.mapbox.com" + u;
    if (W.setTimeout) W.setTimeout(function () { if (state === "wait") { state = ""; pause(null, "roof file slow"); } }, 25000);   // a request that never answers; a late answer still counts
    fetch(url).then(function (r) { if (r.status !== 200) throw 0; return r.arrayBuffer(); }).then(function (b) { if (!(b.byteLength > 1000)) throw 0; state = "ok"; pausedTo = 0; if (done) done(); })
      .catch(function () { state = ""; pause(null, "no roof file"); });
    return false;
  }

  /* ---------- true roofs (js/houses-gl.js): the first way. Mapbox's building layer below is the second, plain blocks the last ---------- */
  function mesh(m) { var g = W.HOUSESGL; try { return allowed() && g && g.ok(m) ? g : null; } catch (e) { return null; } }
  function live(m) { return !wait() && (state === "ok" || !!mesh(m)); }
  var want = {}, warm = [], pend = null, dirty = false, hook = {};
  function flush() { var g = mesh(hook.m); if (!dirty || !g || !hook.m) return; dirty = false; g.feed(want, warm, pend); }
  function later() { dirty = true; if (W.setTimeout) W.setTimeout(flush, 0); else flush(); }
  // all cells of a set are made: now the plain blocks outside them, and when those are on the map the swap. p = what meshFeed() made for just this set
  // (the map can have moved on since then: then the next set is already on its way, with its own p)
  function ready(p) {
    var g = W.HOUSESGL, m = hook.m, n = 0; if (p === pend) pend = null; if (!m) return;
    var go = function () { if (n++) return; try { m.off("sourcedata", on); } catch (e) {} g.commit(); if (p) p.fed.seen = true; fails = 0; if (hook.done) hook.done(); }, on = function (e) { if (e && e.sourceId === RST && e.isSourceLoaded) go(); };
    if (!p || !m.getSource(RST)) return go(); m.getSource(RST).setData(p.rest); if (m.getSource(SHD)) m.getSource(SHD).setData(p.shade); if (m.on) m.on("sourcedata", on); W.setTimeout(go, 900);
  }
  function broken() { fed = null; want = {}; warm = []; barSig = ""; stats.why = "mesh: " + W.HOUSESGL.why(); try { if (W.PNLOG) W.PNLOG.event("err.js", { m: "roofs " + stats.why.slice(0, 90), f: "houses-gl.js" }); } catch (e) {} if (hook.m) W.HOUSESGL.drop(hook.m); if (hook.fail) hook.fail(); }

  /* ---------- light ---------- */
  // A cool light from the south-west, dusk and night. A window without a lamp shows lamp colour x this light: a warm sun made brown
  // glass, and a house with 30 % lamps looked as if all were on (research R2, 1 Jan 2027). With a cool light it is grey glass. The shade is bluer still, so a roof keeps its hue on the dark side. Numbers are linear light; the rest of the colour is
  // "glow" (emissive) in paint(), so the houses keep the bright look of our map and a dark window still reads as dark. The sun
  // stands high (34 degrees from straight up): the two sides of a gable differ, and a wall in the sun stays calm.
  function dir(az, polar) { var a = (az + 90) * RAD, p = polar * RAD; return [Math.cos(a) * Math.sin(p), Math.sin(a) * Math.sin(p), Math.cos(p)]; }
  var SUN = { dusk: { u_lighting_ambient_color: [0.028, 0.034, 0.1], u_lighting_directional_color: [0.26, 0.31, 0.48], u_lighting_directional_dir: dir(222, 34), u_ground_radiance: [1, 1, 1] },
    night: { u_lighting_ambient_color: [0.02, 0.026, 0.08], u_lighting_directional_color: [0.17, 0.21, 0.38], u_lighting_directional_dir: dir(222, 34), u_ground_radiance: [1, 1, 1] } };
  var light = SUN.dusk, SHADE = [Math.sin(42 * RAD) * Math.tan(34 * RAD), Math.cos(42 * RAD) * Math.tan(34 * RAD)];   // metres east and north for each metre of height: away from the sun at 222 degrees
  // mapbox-gl has no public way to light one layer. Its version is pinned with a hash (js/basemap.js MB_VER), so this inner name is
  // fixed; a build without it = false = plain blocks. A map style that has its own 3D light keeps it.
  function sun(m, dark) {
    var p = m.painter; if (!p || typeof p.uploadCommonLightUniforms !== "function") return false;
    light = SUN[dark] || SUN.dusk; if (p._pnSun) return true;
    var old = p.uploadCommonLightUniforms; p._pnSun = true;
    p.uploadCommonLightUniforms = function (ctx, prog, o) {
      if (!this._lightsUniforms && prog && prog.name === "building") return prog.setLightsUniformValues(ctx, light);
      return old.call(this, ctx, prog, o);
    };
    return true;
  }

  /* ---------- heights and shape ---------- */
  // top of the roof -> building-height. The generator puts a gable or hip 3.5 m ON walls below 6.5 m and takes it OUT of higher
  // ones (top = height + 0.5); a rim adds 1 m. Same rule as wallH() in scripts/lm-roofs.mjs (test: houses3d.test.mjs).
  function wallH(h, r) { return r === 1 || r === 2 ? (h >= 7.5 ? h - 0.5 : Math.max(2.2, h - 3.5)) : r === 4 ? Math.max(2, h - 1) : h; }
  function hash(p) { var x = Math.abs(Math.sin(p[0] * 12989.8 + p[1] * 78233) * 43758.5453); return Math.floor((x - Math.floor(x)) * 10); }
  function segDist(p, a, b, kx) {
    var ax = (a[0] - p[0]) * kx, ay = (a[1] - p[1]) * KY, dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * KY, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    return Math.sqrt(Math.pow(ax + t * dx, 2) + Math.pow(ay + t * dy, 2));
  }

  // the shadow of a house on the ground: the outline moved by its height, and the strips that the walls facing away leave on the way
  function shadeOf(f, kx) { var p = f.properties; return f._sh || (f._sh = shade(f.geometry.coordinates[0], p.e ? (p.e + p.h) / 2 : p.h, kx)); }   // a house with a true roof: half way up the roof
  function shade(ring, h, kx) {
    var n = Math.min(h, 14), dx = SHADE[0] * n / kx, dy = SHADE[1] * n / KY, mv = function (p) { return [p[0] + dx, p[1] + dy]; }, out = [[ring.map(mv)]], a2 = 0, i;
    for (i = 0; i + 1 < ring.length; i++) a2 += (ring[i][0] - ring[0][0]) * (ring[i + 1][1] - ring[0][1]) - (ring[i + 1][0] - ring[0][0]) * (ring[i][1] - ring[0][1]);
    for (i = 0; i + 1 < ring.length; i++) {
      var a = ring[i], b = ring[i + 1], s = (b[1] - a[1]) * KY * SHADE[0] - (b[0] - a[0]) * kx * SHADE[1];   // outward normal (counter-clockwise ring) with the shadow
      if ((a2 > 0 ? s : -s) > 0.05) out.push([[a, b, mv(b), mv(a), a]]);
    }
    return { type: "Feature", properties: {}, geometry: { type: "MultiPolygon", coordinates: out } };
  }

  /* ---------- solids -> features of the building layer ---------- */
  // list: [{ f: feature }], c = middle of the view, R = radius for houses, RW = for windows. The house of a bar is in it too: its warm coat (bars()) lies over it
  function build(list, c, R, RW) {
    var out = [], dark = [], rest = [], at = [], kx = 111320 * Math.cos(c[1] * RAD), id = 0, nW = 0;
    var far = function (p) { return Math.max(Math.abs((p[0] - c[0]) * kx), Math.abs((p[1] - c[1]) * KY)); };
    var house = function (ring, p) { id++; p.source_id = id; out.push({ type: "Feature", id: id, properties: p, geometry: { type: "Polygon", coordinates: [ring] } }); return id; };
    var walls = function (ring, sid) {
      for (var i = 0; i + 1 < ring.length; i++) {
        var a = ring[i], b = ring[i + 1]; if (Math.hypot((b[0] - a[0]) * kx, (b[1] - a[1]) * KY) < WALL_MIN) continue;
        id++; nW++; out.push({ type: "Feature", id: id, properties: { source_id: sid, cross_perc: 1, distance_to_road: 6, entrances: "[]" }, geometry: { type: "LineString", coordinates: [a, b] } });
      }
    };
    list.forEach(function (x) {
      var p = x.f.properties, ring = x.f.geometry.coordinates[0], d = far(ring[0]);
      if (d > R || p.no) { rest.push(x.f); return; } at.push(ring[0]);   // no = only the true mesh can draw this roof (many corners, a courtyard): here a plain block, the roof maker would lose the house without a word
      var r = p.r, L = look(x.f), shed = p.c === "k" || p.c === "e", win = d < RW && !shed;
      if (d < RW * 1.25) dark.push(shadeOf(x.f, kx));
      var s = house(ring, { c: p.c, cw: L.cw, cr: L.cr, w: hash([ring[0][1], ring[0][0]]), r: ROOF[r] || "flat", h: wallH(p.h, r), b: shed ? 0 : FOOT });
      if (win) walls(ring, s);
    });
    stats.houses = list.length; stats.walls = nW;
    return { houses: { type: "FeatureCollection", features: out }, shade: { type: "FeatureCollection", features: dark }, rest: { type: "FeatureCollection", features: rest }, at: at };
  }

  /* ---------- the bar's own house, or its own part of a big one (owner 2 Jan 2027, I-197) ---------- */
  // "instead of adding like a box as we have done it, actually have it so that the building where this bar is, is actually coloured in this
  // yellow or orange". A house up to WHOLE m2 = all of it. A bigger one: a piece with straight walls, from the wall at the bar straight
  // through to the wall behind it (26 m at most, else 20 m deep), about AIM m2. A cut goes to a corner of the outline when there is one within
  // 6 m: at a step of the outer wall there is nearly always an inner wall. Never a circle, never a piece that sticks out of the house.
  // A house with a ridge is warm as a whole up to WHOLE_R: a piece of it would get a ridge of its own that does not fit. One compact block: as a whole up to WHOLE_B.
  var WHOLE = 450, WHOLE_R = 1000, WHOLE_B = 900, AIM = 360;
  function area2(P) { for (var a = 0, i = 0, n = P.length; i < n; i++) { var p = P[i], q = P[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
  function inside(p, P) { for (var c = false, i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > p[1]) !== (P[j][1] > p[1]) && p[0] < (P[j][0] - P[i][0]) * (p[1] - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; }
  // no double points (20 cm), no points on a straight wall (4 cm), no spikes (a corner under 14 degrees is a splinter of a cut, not a wall)
  function tidy(P) {
    var Q = P.filter(function (p, i) { var q = P[(i + P.length - 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.2; }), n = Q.length;
    Q = Q.filter(function (p, i) { var a = Q[(i + n - 1) % n], b = Q[(i + 1) % n]; return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 0.04 * Math.hypot(b[0] - a[0], b[1] - a[1]); });
    n = Q.length; var k = Q.findIndex(function (p, i) { var a = Q[(i + n - 1) % n], b = Q[(i + 1) % n], x = a[0] - p[0], y = a[1] - p[1], u = b[0] - p[0], v = b[1] - p[1]; return (x * u + y * v) / (Math.hypot(x, y) * Math.hypot(u, v)) > 0.97; });
    if (k < 0 || n < 4) return Q; Q.splice(k, 1); return tidy(Q);
  }
  // the pieces of an outline (open ring, metres) on the left side of the line through o with direction d; a bent house can fall into several
  function cut(P, o, d) {
    var n = P.length, f = P.map(function (p) { return d[0] * (p[1] - o[1]) - d[1] * (p[0] - o[0]); }), N = [], X = [], out = [], i, left = 9999;
    for (i = 0; i < n; i++) {
      var j = (i + 1) % n, a = f[i] >= -1e-6, b = f[j] >= -1e-6; N.push({ p: P[i] }); if (a === b) continue;
      var t = Math.max(0, Math.min(1, f[i] / (f[i] - f[j]))), x = { p: [P[i][0] + t * (P[j][0] - P[i][0]), P[i][1] + t * (P[j][1] - P[i][1])], x: true, go: b }; N.push(x); X.push(x);
    }
    if (!X.length) return f.some(function (v) { return v > 1e-6; }) ? [P] : [];
    var on = function (q) { return (q.p[0] - o[0]) * d[0] + (q.p[1] - o[1]) * d[1]; }; X.sort(function (q, r) { return on(q) - on(r); });
    for (i = 0; i + 1 < X.length; i += 2) { X[i].to = X[i + 1]; X[i + 1].to = X[i]; }   // between the two of a pair the line runs inside the house
    N.forEach(function (q, k) { q.i = k; });
    X.forEach(function (s0) {
      if (!s0.go || s0.done) return; var r = [], c = s0;
      do { c.done = true; r.push(c.p); for (i = (c.i + 1) % N.length; !N[i].x && left-- > 0; i = (i + 1) % N.length) r.push(N[i].p); r.push(N[i].p); c = N[i].to; } while (c && c !== s0 && left-- > 0);
      if (r.length > 2) out.push(r);
    });
    return out;
  }
  // q = the piece of P that stays after a cut along the line (o, d). The line runs along a wall of the house and on through it: a step or a bay on the
  // other side of that wall is no other part of the building, so what is smaller than BAY m2 between the line and the next place where the outline touches it comes back
  var BAY = 15;
  function bays(P, q, o, d) {
    var dl = Math.hypot(d[0], d[1]) || 1, off = function (p) { return Math.abs(d[0] * (p[1] - o[1]) - d[1] * (p[0] - o[0])) / dl; }, n = P.length, out = [];
    var edge = function (p) { for (var i = 0; i < n; i++) { var a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l && Math.abs(Math.hypot(p[0] - a[0], p[1] - a[1]) + Math.hypot(p[0] - b[0], p[1] - b[1]) - l) < 1e-6) return i; } return -1; };
    q.forEach(function (a, k) {
      out.push(a); var b = q[(k + 1) % q.length], i, j, S, from; if (off(a) > 1e-6 || off(b) > 1e-6) return; i = edge(a); j = edge(b); if (i < 0 || j < 0 || i === j) return;
      S = [a]; for (var v = (i + 1) % n, left = n; left-- > 0; v = (v + 1) % n) { S.push(P[v]); if (v === j) break; } S.push(b); from = 0;
      for (v = 1; v < S.length; v++) { if (v < S.length - 1 && off(S[v]) > 0.08) continue; if (Math.abs(area2(S.slice(from, v + 1))) < BAY) for (left = from + 1; left < v; left++) out.push(S[left]); if (v < S.length - 1) out.push(S[v]); from = v; }
    });
    return out;
  }
  // the way from p in direction d to the first wall: { t: metres, a, u: the wall's line }
  function ray(P, p, d) {
    var best = { t: 1e9 };
    P.forEach(function (a, i) {
      var b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], k = d[0] * ey - d[1] * ex; if (Math.abs(k) < 1e-9) return;
      var t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / k, s = ((a[0] - p[0]) * d[1] - (a[1] - p[1]) * d[0]) / k; if (t > 0.01 && t < best.t && s >= 0 && s <= 1) best = { t: t, a: a, u: [ex, ey] };
    });
    return best;
  }
  // one compact block (nearly a rectangle, not longer than 2.8 x its width): a tower or a town house. An orange slice out of the middle of it looks wrong
  function compact(P, A) {
    var L = 0, u = [1, 0]; P.forEach(function (a, i) { var b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > L) { L = l; u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; } });
    var X = P.map(function (p) { return p[0] * u[0] + p[1] * u[1]; }), Y = P.map(function (p) { return p[1] * u[0] - p[0] * u[1]; }), w = Math.max.apply(0, X) - Math.min.apply(0, X), h = Math.max.apply(0, Y) - Math.min.apply(0, Y); return A > 0.82 * w * h && Math.max(w, h) < 2.8 * Math.min(w, h);
  }
  // ring (closed, lng lat) + the bar's point -> { ring, m2, whole, through }. pitched: the house has a ridge, so a piece always goes through it.
  // cuts = the piece is cut out of the true roof (js/houses-gl.js), so a house with a ridge needs no rule of its own
  function own(ring, pt, pitched, cuts) {
    var kx = 111320 * Math.cos(pt[1] * RAD), P = tidy(ring.slice(0, -1).map(function (q) { return [(q[0] - pt[0]) * kx, (q[1] - pt[1]) * KY]; })), A = area2(P), w = null;
    if (A < 0) { P.reverse(); A = -A; } if (cuts) pitched = false;
    var all = { ring: ring, m2: A, whole: true, through: true, lines: [] }, lines = []; if (A <= (pitched ? WHOLE_R : WHOLE) || P.length < 3 || (A <= WHOLE_B && compact(P, A))) return all;
    P.forEach(function (a, i) {
      var b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 1.5) return;
      var t = Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / L / L)), q = [a[0] + t * dx, a[1] + t * dy], d = Math.hypot(q[0], q[1]); if (!w || d < w.d - 0.01) w = { d: d, q: q, u: [dx / L, dy / L] };
    });
    if (!w) return all;
    // the house seen from the bar's wall: x along the wall, y into the house
    var u = w.u, Q = P.map(function (p) { var x = p[0] - w.q[0], y = p[1] - w.q[1]; return [x * u[0] + y * u[1], y * u[0] - x * u[1]]; }), s = [0, 1.5, -1.5, 3, -3].filter(function (x) { return inside([x, 0.4], Q); })[0]; if (s === undefined) return all;
    var back = ray(Q, [s, 0.4], [0, 1]), dep = back.t + 0.4, through = dep <= 26 || (pitched && dep <= 40); if (!through) dep = 20;
    var mid = Math.min(dep / 2, 5), L = ray(Q, [s, mid], [-1, 0]), R = ray(Q, [s, mid], [1, 0]), lo = s - L.t, hi = s + R.t, W = Math.max(14, Math.min(28, AIM / dep)); if (pitched) W = Math.max(W, Math.min(34, dep * 1.35));
    var a0 = lo, a1 = hi, V = Q.filter(function (p) { return p[1] > -3 && p[1] < dep + 3; }).map(function (p) { return p[0]; }).concat([lo, hi]);
    if (hi - lo > W + 8) {
      var c = Math.max(lo + W / 2, Math.min(hi - W / 2, 0)), near = function (v, ok) { var b = null; V.forEach(function (x) { if (Math.abs(x - v) <= 6 && ok(x) && (b === null || Math.abs(x - v) < Math.abs(b - v))) b = x; }); return b === null ? v : b; };
      a0 = near(c - W / 2, function (x) { return x >= lo - 0.01 && x <= s - 3; }); a1 = near(c + W / 2, function (x) { return x <= hi + 0.01 && x >= s + 3; });
      if (a0 - lo < 6) a0 = lo; if (hi - a1 < 6) a1 = hi;   // what is left at the end of the house is too narrow to be another part of it
    }
    var back2 = function (q) { var x = w.q[0] + q[0] * u[0] - q[1] * u[1], y = w.q[1] + q[0] * u[1] + q[1] * u[0]; return [pt[0] + x / kx, pt[1] + y / KY]; };
    // 5 cm inside the line: a neck of no width (the cut runs along another wall of the house) then falls away
    var take = function (o, d) { var dl = Math.hypot(d[0], d[1]) || 1; o = [o[0] - d[1] / dl * 0.05, o[1] + d[0] / dl * 0.05]; var p = cut(Q, o, d), q = p.filter(function (r) { return inside([s, 0.4], r); })[0]; if (!q) return; if (Math.abs(area2(q)) < Math.abs(area2(Q)) - 0.5) lines.push([back2(o), back2([o[0] + d[0], o[1] + d[1]])]); Q = bays(Q, q, o, d); };
    // no cut on a side = along the house's own wall there, made longer: a wing behind it is another part of the building
    if (a0 > lo + 0.3) take([a0, 0], [0, -1]); else take(L.a, L.u); if (a1 < hi - 0.3) take([a1, 0], [0, 1]); else take(R.a, R.u);
    if (through) take(back.a, back.u); else take([0, dep], [-1, 0]);
    if (Math.abs(area2(Q)) > 3 * AIM && !pitched) { take([Math.max(lo, s - W / 2), 0], [0, -1]); take([Math.min(hi, s + W / 2), 0], [0, 1]); take([0, Math.min(dep, 24)], [-1, 0]); }   // a hall with odd walls: still only the piece at the bar
    Q = tidy(Q); var m2 = Math.abs(area2(Q)); if (m2 > A * 0.85 || m2 < 40 || Q.length < 3) return all;
    var out = Q.map(back2); out.push(out[0].slice());
    return { ring: out, m2: m2, whole: false, through: through, lines: lines };   // lines: the cuts, the bar's part lies on the left of each
  }
  // an area that a person drew for a bar (js/barea.js), cut to the house: nothing sticks out of it. An area with a bay (not convex) stays as it was drawn.
  function within(ring, area) {
    var kx = 111320 * Math.cos(ring[0][1] * RAD), o = ring[0], to = function (r) { return tidy(r.slice(0, -1).map(function (q) { return [(q[0] - o[0]) * kx, (q[1] - o[1]) * KY]; })); }, Q = to(ring), D = to(area); if (area2(Q) < 0) Q.reverse(); if (area2(D) < 0) D.reverse();
    for (var i = 0, n = D.length; i < n; i++) {
      var a = D[i], b = D[(i + 1) % n], c = D[(i + 2) % n]; if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < -0.5) return area;
      Q = cut(Q, a, [b[0] - a[0], b[1] - a[1]]).sort(function (p, q) { return Math.abs(area2(q)) - Math.abs(area2(p)); })[0]; if (!Q) return area;
    }
    Q = tidy(Q); if (Q.length < 3 || Math.abs(area2(Q)) < 15) return area;
    var out = Q.map(function (q) { return [o[0] + q[0] / kx, o[1] + q[1] / KY]; }); out.push(out[0].slice()); return out;
  }
  // the outline moved out by e metres (sharp corners): the warm part is a coat that lies 12 cm outside the normal house, so the two never fight for the same pixel
  function outset(ring, e) {
    var kx = 111320 * Math.cos(ring[0][1] * RAD), o = ring[0], P = ring.slice(0, -1).map(function (q) { return [(q[0] - o[0]) * kx, (q[1] - o[1]) * KY]; }), n = P.length, sg = area2(P) < 0 ? -1 : 1;
    var N = P.map(function (a, i) { var b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [sg * (b[1] - a[1]) / L, -sg * (b[0] - a[0]) / L]; });
    var out = P.map(function (p, i) { var a = N[(i + n - 1) % n], b = N[i], k = e / Math.max(0.35, (1 + a[0] * b[0] + a[1] * b[1])); return [o[0] + (p[0] + (a[0] + b[0]) * k) / kx, o[1] + (p[1] + (a[1] + b[1]) * k) / KY]; }); out.push(out[0].slice()); return out;
  }

  /* ---------- colours ---------- */
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }   // "#rrggbb" -> numbers
  function hex(c) { return "#" + c.map(function (v) { return ("0" + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2); }).join(""); }
  function mix(a, b, k) { var x = rgb(a), y = rgb(b); return hex(x.map(function (v, i) { return v * (1 - k) + y[i] * k; })); }
  // Falu red, ochre yellow, white wood, red tiles, black sheet metal: the houses of Dalarna
  var C = { red: "#8d2f2a", ochre: "#c08a3e", light: "#f4f0e6", tile: "#a4503c", sheet: "#3c3f57", snow: "#f3f6ff", ink: "#101632",
    glass: "#2c3350", sky: "#a9b6d8", lamp: ["#d9c49a", "#c9b083", "#e2d5b4"], warm: "#ef8f2c", warmRoof: "#ffa53a", glowIn: "#ffe3a6" };
  var PART = ["get", "building-part"];
  var GLOW = { roof: 0.4, wall: 0.5 };
  // the colour that mapbox-gl gives the top of a plain block (fill-extrusion without 3D light): what our map shows from far away
  function blockTop(base) { var c = rgb(base), l = (c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722) / 255, k = Math.max(1, 1.5 - l); return hex(c.map(function (v) { return (v + 7.6) * k; })); }
  // the roof colour that gives exactly "want" on a flat roof under our sun, so nothing changes colour when the roofs come (zoom 14.3)
  function flatRoof(want) {
    var L = light, z = L.u_lighting_directional_dir[2];
    return hex(rgb(want).map(function (v, i) { var lit = Math.pow(L.u_lighting_ambient_color[i] + L.u_lighting_directional_color[i] * z, 1 / 2.2); return v / (GLOW.roof + (1 - GLOW.roof) * lit); }));
  }
  // the plain block whose top shows "want" (the other way round than blockTop)
  function blockOf(want) { var b = want; for (var i = 0; i < 6; i++) { var t = rgb(blockTop(b)), w = rgb(want); b = hex(rgb(b).map(function (v, k) { return v + w[k] - t[k]; })); } return b; }

  /* ---------- real colours (owner 2 Jan 2027, I-202: "some buildings are actually colored, which I love it, you know") ---------- */
  // Each house gets walls, a roof and boards that exist in a Swedish town, by its kind and its place, so they are the same at every visit. Small homes:
  // Falu red, pale ochre, white, grey blue, sage, black stain, brick, sand. Blocks of flats and shops: brick, plaster, concrete. Houses of the
  // same quarter look alike more often (one builder), and a garage has the colours of its house. All colours are mixed into the evening (shown()),
  // so that a warm bar house is always the strongest thing; ochre is pale: a strong yellow is always a bar.
  var WALL = ["#8e3024", "#d0ad72", "#ece6da", "#a3b4c4", "#9bb092", "#4a4c57", "#99563f", "#d8cdb9", "#c4c0ba", "#cb9f8b", "#a39c93", "#9aa6b6", "#5d463d"];
  var TILE = ["#a64e36", "#3a3b46", "#6e4a3d", "#83838f", "#58ac8a"], FLAT = ["#82839a", "#a9afc4", "#b3aec0", "#9496ac", "#9db2b0"];   // red tiles, black sheet, brown tiles, grey sheet, copper; then 5 kinds of a flat roof: felt, light sheet, gravel, grey sheet, weathered green sheet
  // [share, wall, roofs (TILE, one is picked), white boards]
  var HOME = [[30, 0, "01102", 1], [17, 1, "0012", 1], [21, 2, "01130", 0], [8, 3, "11", 1], [6, 4, "01", 1], [5, 5, "11", 1], [8, 6, "2120", 0], [5, 7, "01", 0]], FLATS = [[24, 1, "0032"], [23, 6, "0122"], [17, 8, "031"], [13, 2, "031"], [8, 4, "03"], [9, 9, "0"], [6, 10, "3"]];
  var SHED = [[50, 0, "112", 1], [14, 12, "1"], [16, 8, "3"], [11, 2, "1"], [9, 5, "1"]], CITY = [[25, 8, "13"], [24, 6, "012"], [17, 1, "01"], [14, 2, "13"], [12, 10, "3"], [8, 9, "0"]], WORKS = [[42, 11, "3"], [24, 8, "3"], [18, 6, "1"], [16, 10, "3"]];
  function steady(x, y, k) { var v = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(k, 1274126177); v = Math.imul(v ^ (v >>> 13), 1103515245); v = Math.imul(v ^ (v >>> 15), 2246822519); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; }
  function pick(list, x) { var n = 0, i; for (i = 0; i < list.length; i++) n += list[i][0]; x *= n; for (i = 0; i < list.length - 1; i++) { x -= list[i][0]; if (x < 0) break; } return list[i]; }
  // f.properties gets cw (wall), cr (roof: 0-4 TILE, 5-9 a flat one), cb (white boards). Once for each house.
  function look(f) {
    var p = f.properties; if (p.cw !== undefined) return p; if (f.x && f.x.of && f.x.of !== f) { var q = look(f.x.of); p.cw = q.cw; p.cr = q.cr; p.cb = q.cb; if (pitch(f) !== q.cr < 5) p.cr = pitch(f) || p.c === "k" ? 1 : 5; return p; }
    var c = f.geometry.coordinates[0][0], x = Math.round(c[0] * 1e5), y = Math.round(c[1] * 1e5), qx = Math.floor(c[0] / 0.0022), qy = Math.floor(c[1] / 0.0011), flats = p.c === "b" && p.h > 9.5, own = steady(x, y, 1) > (flats ? 0.8 : p.c === "b" ? 0.3 : 0.1);
    var church = p.c === "s" && p.r === 1 && p.h >= 10 && !f.x && f.geometry.coordinates[0].length === 5, row = church ? [1, 2, "4", 0] : pick(p.c === "k" || p.c === "e" ? SHED : flats ? FLATS : p.c === "b" ? HOME : p.c === "i" ? WORKS : CITY, own || !(flats || p.c === "b") ? steady(x, y, 2) : steady(qx, qy, 2));
    p.cw = row[1]; p.cb = row[3] || 0; p.cr = pitch(f) ? +row[2].charAt(Math.floor(steady(flats ? qx : x, flats ? qy : y, 3) * row[2].length)) : p.c === "k" ? (steady(x, y, 4) < 0.7 ? 1 : 3) : 5 + Math.floor(steady(x, y, 4) * 5); return p;   // a garage: black or grey roofing felt
  }
  function pitch(f) { var l = f.x && f.x.list; return l ? l.some(function (b) { return b.k; }) : f.properties.r === 1 || f.properties.r === 2; }
  // a real colour in the light of this map: a part of the map's own house colour in it (dusk 40 %, night 50 %; by day less: day 0-1 from BASEMAP.sun())
  function shown(c, base, dark, day) { return mix(mix(c, base, !dark ? 0.15 : (dark === "night" ? 0.5 : 0.4) * (1 - 0.45 * (day || 0))), C.ink, !dark ? 0 : (dark === "night" ? 0.16 : 0.1) * (1 - (day || 0))); }
  // the roof as one sees it from above: a pitched one has its tiles, a flat one is a shade of the map's house colour; snow on the ground = snow on it
  function roofSeen(i, base, dark, day) { var top = dark ? blockTop(base) : base, c = i < 5 ? shown(TILE[i], base, dark, day) : mix(mix(FLAT[i - 5], base, dark ? 0.36 : 0.25), C.ink, dark ? 0.05 : 0); return snowNow() ? mix(i < 5 ? mix(c, top, 0.62) : c, C.snow, dark ? 0.52 : 0.8) : c; }   // under the snow nearly nothing of the tiles is seen (red tiles made pink snow)
  function byKey(key, n, f, other) { var e = ["match", ["get", key]]; for (var i = 0; i < n; i++) e.push(i, f(i)); e.push(other); return e; }
  // snow on the ground = snow on the roofs: a calm grey white, near (here) and far (the plain blocks of js/map3d.js use tint() and blocks() too)
  function tint(base, dark) { return snowNow() ? mix(base, C.snow, dark ? 0.4 : 0.8) : base; }
  function blocks(base, dark, day) { return byKey("cr", 10, function (i) { return blockOf(roofSeen(i, base, dark, day)); }, tint(base, dark)); }   // the colour of a plain block far away = its roof
  // One pure place for the look of a house: js/housemesh.js asks it for each house (colours 0-255 as seen in full light; the shader makes the shade).
  // o: { base, dark: "dusk" | "night" | "", snow, day: 0-1, hour, bar: -1 or the strength of a warm house 0-4 }
  function skin(f, o) {
    var base = o.base, d = o.dark, day = o.day || 0, p = look(f), c = f.geometry.coordinates[0][0], w = steady(Math.round(c[0] * 1e5), Math.round(c[1] * 1e5), 5), lit = litPart(o.hour === undefined ? new Date().getHours() : o.hour);
    if (o.bar >= 0) return { wall: rgb(warmWall(base, o.bar)), roof: rgb(warmRoof(base, d, o.bar)), foot: rgb(mix(warmWall(base, o.bar), "#ffd896", 0.35)), lamp: 4, lit: d ? [0.7, 0.8, 0.86, 0.92, 0.97][o.bar] : 0.3, glow: d ? [0.3, 0.45, 0.72, 0.84, 1][o.bar] : 0.25 };
    var wall = shown(WALL[p.cw], base, d, day), dim = !d || p.c === "k" || w < 0.38;
    return { wall: rgb(wall), roof: rgb(roofSeen(p.cr, base, d, day)), foot: rgb(mix(wall, C.ink, 0.35)), trim: p.cb ? rgb(shown("#ece6da", base, d, day)) : null, lamp: dim ? 0 : 1 + Math.floor(w * 97) % 3, lit: dim ? 0 : lit * (0.75 + w), glow: 0 };
  }

  function paint(base, dark, day) {
    var wall = mix(base, C.ink, dark ? 0.16 : 0.08), walls = byKey("cw", WALL.length, function (i) { return shown(WALL[i], base, dark, day); }, wall), tiles = byKey("cr", 10, function (i) { return flatRoof(roofSeen(i, base, dark, day)); }, flatRoof(dark ? blockTop(tint(base, dark)) : tint(base, dark)));
    var glass = dark ? mix(wall, C.sky, 0.2) : mix(wall, C.glass, 0.7), lamp = ["match", ["get", "w"], [0, 1, 2, 3], glass, [4, 5, 6], C.lamp[0], [7, 8], C.lamp[1], C.lamp[2]];
    var on = dark ? ["case", ["<", ["get", "w"], 4], 0.3, 0.62] : 0.3;
    return { color: ["match", PART, "roof", tiles, "window", dark ? lamp : glass, "door", mix(base, C.ink, 0.5), walls],
      glow: dark ? ["match", PART, "window", on, "door", 0.5, "roof", GLOW.roof, GLOW.wall] : ["match", PART, "window", 0.3, 0.6],
      foot: mix(wall, C.ink, 0.25) };
  }
  // The warm house: walls and roof in one orange, nearly all windows lit, brighter at the street (light falls out of the door and the shop
  // windows), and a soft light on the ground that follows its walls. s: 0 restaurant ... 4 full bar; a restaurant has the same colour, weaker.
  var WARM = [0.74, 0.84, 1, 1, 1], LIFT = [0, 0, 0, 0.1, 0.2];
  function bySt(f) { var e = ["match", ["get", "s"]]; for (var i = 0; i < 4; i++) e.push(i, f(i)); e.push(f(4)); return e; }
  function warmRoof(base, dark, i) { return mix(mix(base, C.warmRoof, WARM[i]), "#ffd27a", LIFT[i]); }   // also the colour of the plain block far away
  function warmWall(base, i) { return mix(mix(mix(base, C.ink, 0.1), C.warm, WARM[i]), "#ffc061", LIFT[i]); }
  function barPaint(base, dark) {
    var wall = bySt(function (i) { return warmWall(base, i); }), roof = bySt(function (i) { return warmRoof(base, dark, i); });
    return { color: ["match", PART, "roof", roof, "window", C.glowIn, "door", C.glowIn, wall],
      glow: ["match", PART, "roof", bySt(function (i) { return [0.46, 0.56, 0.72, 0.78, 0.84][i]; }), "window", bySt(function (i) { return [0.8, 0.9, 1, 1, 1][i]; }), "door", 1, bySt(function (i) { return [0.42, 0.48, 0.56, 0.6, 0.64][i]; })],
      chance: dark ? 0.82 : 0.3, flood: dark ? 0.72 : 0.25 };
  }
  // part of the windows that is lit: most in the evening, few at night. Nobody's real lamp.
  function litPart(h) { return h >= 16 && h < 23 ? 0.3 : h === 23 || h === 0 ? 0.2 : h >= 1 && h < 5 ? 0.1 : h < 9 ? 0.24 : 0.16; }
  function snowNow() { try { var s = W.PNSeason && !W.PNSeason.off() && W.PNSeason.now(); return !!(s && s.wx && s.wx.fallen); } catch (e) { return false; } }

  /* ---------- layers ---------- */
  // Mapbox draws a new picture after EVERY set call, also with the same value; a picture ends with "idle", and "idle" asks here again. So the map never rested
  // (2 to 4 pictures a second for as long as the app was open: battery, 2 Jan 2027). A value goes to the map only when the map has another one. The map
  // itself is asked (getLayer() gives a new copy each time: a note on that copy is lost), so a new layer after a change of the map style gets everything.
  function put(m, id, name, v) {
    var l = m.getLayer(id), has; if (!l) return false; try { has = name === "zoom" ? [l.minzoom, l.maxzoom] : name === "visibility" ? m.getLayoutProperty(id, name) || "visible" : m.getPaintProperty(id, name); } catch (e) {}
    if (JSON.stringify(has) === JSON.stringify(v)) return false;
    if (name === "zoom") m.setLayerZoomRange(id, v[0], v[1]); else if (name === "visibility") m.setLayoutProperty(id, name, v); else m.setPaintProperty(id, name, v); return true;
  }
  function ensure(m, o) {   // o: { std, before, base, dark ("dusk" | "night" | ""), day (0-1), sat }
    var g = mesh(m); if (!live(m)) return false; if (!g && !sun(m, o.dark)) { state = "no"; stats.why = "no light"; return false; }
    try {
      var P = paint(o.base, o.dark, o.day), far = blocks(o.base, o.dark, o.day), lit = o.dark ? litPart(new Date().getHours()) : 0, add = function (l) { if (m.getLayer(l.id)) return; if (o.std) { l.slot = "middle"; m.addLayer(l); } else m.addLayer(l, o.before); };
      if (!m.getSource(RST)) m.addSource(RST, { type: "geojson", data: EMPTY, minzoom: 13, maxzoom: 15, buffer: 32, tolerance: 0.25 });
      add({ id: L_REST, type: "fill-extrusion", source: RST, minzoom: Z_MIN, paint: { "fill-extrusion-color": far, "fill-extrusion-height": ["get", "h"], "fill-extrusion-base": 0, "fill-extrusion-opacity": 0.92,
        "fill-extrusion-vertical-gradient": true, "fill-extrusion-emissive-strength": o.dark ? 0.25 : 0.1 } });   // the same look as olnu-houses-far in js/map3d.js
      if (!m.getSource(SHD)) m.addSource(SHD, { type: "geojson", data: EMPTY, minzoom: 13, maxzoom: 15, buffer: 32, tolerance: 0.2 });
      add({ id: L_SHADE, type: "fill-extrusion", source: SHD, minzoom: Z_MIN, paint: { "fill-extrusion-color": C.ink, "fill-extrusion-height": 0.06, "fill-extrusion-base": 0, "fill-extrusion-vertical-gradient": false,
        "fill-extrusion-opacity": ["interpolate", ["linear"], ["zoom"], Z_MIN, 0, Z_MIN + 0.5, o.dark ? 0.3 : 0.18] } });
      if (g) return ensureMesh(g, m, o, far);
      if (!m.getSource(SRC)) { m.addSource(SRC, { type: "geojson", data: EMPTY, minzoom: 14, maxzoom: 14, buffer: 256, tolerance: 0 }); fed = null; }
      add({ id: L_FOOT, type: "fill-extrusion", source: SRC, minzoom: Z_MIN, filter: ["all", ["==", ["geometry-type"], "Polygon"], ["==", ["get", "b"], FOOT]],
        paint: { "fill-extrusion-color": P.foot, "fill-extrusion-height": FOOT + 0.06, "fill-extrusion-base": 0, "fill-extrusion-vertical-gradient": false } });
      add({ id: L_ROOF, type: "building", source: SRC, minzoom: Z_MIN,
        layout: { "building-roof-shape": ["match", ["get", "r"], "gabled", "gabled", "hipped", "hipped", "parapet", "parapet", "flat"], "building-height": ["coalesce", ["get", "h"], 3], "building-base": ["coalesce", ["get", "b"], 0],
          "building-facade": true, "building-facade-floors": ["max", 1, ["round", ["/", ["-", ["coalesce", ["get", "h"], 3], ["coalesce", ["get", "b"], 0]], 3]]],
          "building-facade-unit-width": ["match", ["get", "c"], "i", 5.5, "s", 3.6, 3.1], "building-facade-window": ["match", ["get", "c"], "i", ["literal", [0.55, 0.32]], "b", ["literal", [0.42, 0.5]], ["literal", [0.55, 0.55]]] },
        paint: { "building-color": P.color, "building-emissive-strength": P.glow, "building-facade-emissive-chance": lit,
          "building-ambient-occlusion-intensity": 0.35, "building-cast-shadows": false } });
      if (!m.getSource(BRS)) { m.addSource(BRS, { type: "geojson", data: EMPTY, minzoom: 14, maxzoom: 14, buffer: 256, tolerance: 0 }); barSig = ""; }
      var B = barPaint(o.base, o.dark);
      add({ id: L_BAR, type: "building", source: BRS, minzoom: Z_MIN,
        layout: { "building-roof-shape": ["match", ["get", "r"], "gabled", "gabled", "hipped", "hipped", "parapet", "parapet", "flat"], "building-height": ["coalesce", ["get", "h"], 3], "building-base": ["coalesce", ["get", "b"], 0], "building-facade": true,
          "building-facade-floors": ["max", 1, ["round", ["/", ["coalesce", ["get", "h"], 3], 3]]], "building-facade-unit-width": 3.1, "building-facade-window": ["literal", [0.55, 0.55]],
          "building-flood-light-wall-radius": bySt(function (i) { return [5, 6, 9, 11, 13][i]; }), "building-flood-light-ground-radius": bySt(function (i) { return [3, 5, 8, 11, 14][i]; }) },
        paint: { "building-color": B.color, "building-emissive-strength": B.glow, "building-facade-emissive-chance": B.chance, "building-flood-light-color": "#ffc46b", "building-flood-light-intensity": B.flood, "building-flood-light-ground-attenuation": 0.6,
          "building-ambient-occlusion-intensity": 0.3, "building-cast-shadows": false } });
      put(m, L_BAR, "building-color", B.color); put(m, L_BAR, "building-emissive-strength", B.glow); put(m, L_BAR, "building-facade-emissive-chance", B.chance); put(m, L_BAR, "building-flood-light-intensity", B.flood);
      put(m, L_FOOT, "fill-extrusion-color", P.foot); put(m, L_ROOF, "building-color", P.color); put(m, L_ROOF, "building-emissive-strength", P.glow); put(m, L_ROOF, "building-facade-emissive-chance", lit);
      put(m, L_REST, "fill-extrusion-color", far);
      [L_REST, L_SHADE, L_FOOT, L_ROOF, L_BAR].forEach(function (id) { put(m, id, "visibility", o.sat ? "none" : "visible"); });
      return true;
    } catch (e) { return pause(m, e && e.message || "layer"); }
  }
  function ensureMesh(g, m, o, far) {
    [L_BAR, L_ROOF, L_FOOT].forEach(function (id) { if (m.getLayer(id)) m.removeLayer(id); }); put(m, L_REST, "fill-extrusion-color", far); [L_REST, L_SHADE].forEach(function (id) { put(m, id, "visibility", o.sat ? "none" : "visible"); });
    hook = { m: m, done: o.done, fail: o.fail }; if (m.style && m.style._pnHs !== hsId) { m.style._pnHs = hsId; if (!g.drawn()) barSig = ""; }
    var n = function (h) { return rgb(h).map(function (v) { return v / 255; }); }, hour = new Date().getHours(), snow = snowNow(), sk = { base: o.base, dark: o.dark, day: o.day || 0, snow: snow, hour: hour, bar: -1 }, S = W.HOUSES3D.skin;
    var ok = g.ensure(m, { slot: o.std ? "middle" : "", before: o.before, zMin: Z_MIN, sig: [o.base, o.dark, o.day || 0, snow, litPart(hour)].join("|"), skin: sk, fn: function (f, q) { return S(f, f._s >= 0 ? Object.assign({}, q, { bar: f._s }) : q); },
      // the same sun as the layer above, but in full light a house shows its own colour (that layer needs a weak blue sun for its windows); the shade is cool
      amb: o.dark === "night" ? [0.075, 0.09, 0.16] : [0.1, 0.11, 0.17], dir: o.dark === "night" ? [0.78, 0.82, 0.95] : [0.95, 0.94, 0.98], glow: o.dark === "night" ? 0.36 : 0.42, dark: o.dark, sky: n(mix(o.base, C.sky, 0.22)), lamps: [].concat.apply([], C.lamp.concat(C.glowIn).map(n)), warm: n("#ffb04d"), ready: ready, fail: broken });
    if (ok && meshLook !== g.sig()) { meshLook = g.sig(); later(); } return ok;
  }
  var hsId = 1, meshLook = "";
  // all = the sources too: the next try then goes to a new worker of the map library (one that could not load the roof maker never tries again)
  function drop(m, all) {
    [L_BAR, L_ROOF, L_FOOT, L_SHADE, L_REST].forEach(function (id) { try { if (m.getLayer(id)) m.removeLayer(id); } catch (e) {} }); fed = null; barSig = ""; if (W.HOUSESGL) W.HOUSESGL.drop(m);
    if (all) [SRC, SHD, RST, BRS].forEach(function (id) { try { if (m.getSource(id)) m.removeSource(id); } catch (e) {} });
  }

  /* ---------- the warm houses: one small set of their own, near and far, in every town ---------- */
  // x: { id, ring, h, r, s (0 restaurant, 1 restaurant with people, 2 bar, 3 bar with people, 4 full bar), whole: outline of the whole house or null, e: metres outside the house below it }
  // A piece has windows only on its real outer walls (not on a cut). Base 0 = real shop windows, cut into the wall: only for a house that is all
  // bar; in a coat one would see the normal house behind them. So a coat has a foot of its own (base 0, no window lines: the light on the ground
  // comes from it, the library gives that only to a base of 0) and above it normal windows on each floor.
  // how much higher a coat is than its house. A house that Mapbox draws (e = 0.35) can have a rim of up to 1 m round its roof, which is not in its data
  function coatH(e) { return e > 0.2 ? 1.1 : e ? 0.15 : 0; }
  function barSet(list) {
    var out = [], id = 0;
    list.forEach(function (x) {
      var kx = 111320 * Math.cos(x.ring[0][1] * RAD), ring = x.e ? outset(x.ring, x.e) : x.ring, h = x.h + coatH(x.e), sid = ++id;
      if (x.e) { out.push({ type: "Feature", id: sid, properties: { source_id: sid, id: x.id, s: x.s, r: "flat", h: FOOT, b: 0 }, geometry: { type: "Polygon", coordinates: [ring] } }); sid = ++id; }
      out.push({ type: "Feature", id: sid, properties: { source_id: sid, id: x.id, s: x.s, r: ROOF[x.r] || "flat", h: wallH(h, x.r), b: x.e ? FOOT - 0.02 : 0 }, geometry: { type: "Polygon", coordinates: [ring] } });
      for (var i = 0; i + 1 < ring.length; i++) {
        var a = ring[i], b = ring[i + 1], m = [(x.ring[i][0] + x.ring[i + 1][0]) / 2, (x.ring[i][1] + x.ring[i + 1][1]) / 2]; if (Math.hypot((b[0] - a[0]) * kx, (b[1] - a[1]) * KY) < WALL_MIN) continue;
        if (x.whole && !x.whole.some(function (q, k) { return k && segDist(m, x.whole[k - 1], q, kx) < 0.3; })) continue;
        out.push({ type: "Feature", id: ++id, properties: { source_id: sid, cross_perc: 1, distance_to_road: 6, entrances: "[]" }, geometry: { type: "LineString", coordinates: [a, b] } });
      }
    });
    return out;
  }
  var barSig = "", barN = 0;
  function idOf(t) { var h = 7, i; for (i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) % 1000000007; return h; }
  function bars(m, list) {
    var g = mesh(m); if (!live(m) || (!g && !m.getSource(BRS))) return false;
    var sig = list.map(function (x) { return [x.id, x.s, x.h, x.r, x.e, x.ring.length, x.ring[0]].join(); }).join("|"); if (sig === barSig) return false;
    barSig = sig; barN = list.length; stats.bars = barN;
    // for the mesh: the whole house with its true roof, and the piece of it that is the bar; a house of another data set gets a plain shape of the same height
    if (g) { warm = list.map(function (x) { var f = x.solid || { properties: { h: x.h + (x.e > 0.2 ? 1 : 0), r: x.r, c: "v" }, geometry: { type: "Polygon", coordinates: [x.e > 0.2 ? outset(x.whole || x.ring, x.e - COAT) : x.whole || x.ring] } }, w = { type: "Feature", properties: f.properties, geometry: f.geometry, _s: x.s, _gid: idOf([x.id, x.h, x.ring.length, x.ring[0], f.geometry.coordinates[0].length].join()) }; if (f.x) w.x = f.x;   // the same number for the same house, so only a bar that changed is made again
       return { f: w, bar: x.s, part: x.whole ? outset(x.ring, 0.25) : undefined }; }); later(); return true; }
    m.getSource(BRS).setData({ type: "FeatureCollection", features: barSet(list) }); return true;
  }
  // are the warm houses drawn? true = yes, null = none in the picture (or wait), false = a pause
  function barsSeen(m) {
    if (!live(m)) return false; if (mesh(m)) return barN && W.HOUSESGL.drawn() && !dirty ? true : null; if (!barN || !m.getLayer(L_BAR) || m.getZoom() < Z_MIN) return null;
    try { return m.queryRenderedFeatures({ layers: [L_BAR] }).length ? true : null; } catch (e) { return null; }
  }

  /* ---------- feed: only the houses around the middle of the view, again after a real move ---------- */
  // feed() gives false = nothing new, true = a new set, "far" = a new set after a long jump (js/map3d.js shows the plain blocks until it is drawn)
  // metres for [roofs, windows and shadows]. A phone that asks for calm graphics (js/seasonclock.js light()) gets less.
  // A wide computer window shows more town than a phone: there the set reaches the sides of the picture (1 700 m at most), else the houses at the edge stay without roofs.
  function radius(z, m, lat) {
    var r = z < 14.7 ? [1150, 650] : z < 15.7 ? [900, 600] : z < 16.7 ? [700, 500] : [450, 380], k = 1, half = 0; try { if (W.PNSeason && W.PNSeason.light()) k = 0.65; } catch (e) {}
    try { half = k < 1 ? 0 : m.getCanvas().clientWidth / 2 * 40075016.7 * Math.cos(lat * RAD) / 512 / Math.pow(2, z); } catch (e) {}
    return [Math.max(r[0] * k, Math.min(1700, half * 1.12)), Math.max(r[1] * k, Math.min(1000, half * 0.9))];
  }
  // true = the view has moved so far (or the data changed: key) that a new set is needed
  function away(c) { return Math.max(Math.abs((c[0] - fed.c[0]) * 111320 * Math.cos(c[1] * RAD)), Math.abs((c[1] - fed.c[1]) * KY)); }   // metres from the middle of the set
  function due(c, z, key, m) {
    if (!fed || fed.key !== key) return true;
    var R = radius(z, m, c[1]), d = away(c);
    return d > (fed.R - Math.min(R[0], fed.R) * 0.55) || fed.R < R[0] * 0.8 || (fed.R > R[0] * 1.4 && d > 300);
  }
  function feed(m, list, c, z, key) {
    var g = mesh(m); if (!live(m) || !m.getSource(g ? RST : SRC) || !due(c, z, key, m)) return false;
    var far = !!fed && away(c) > fed.R;   // a long jump: the old set does not reach here, no house is drawn until the new one is ready
    var t0 = performance.now(), R = radius(z, m, c[1]), weak = false; try { weak = !!(W.PNSeason && W.PNSeason.light()); } catch (e) {}
    if (g) { fed = { c: c, R: R[0], key: key, at: [], seen: false }; meshFeed(g, list, c, R, weak); fedAt = performance.now(); stats.ms = Math.round((performance.now() - t0) * 10) / 10; stats.feeds++; return far ? "far" : true; }
    var fc = build(list, c, R[0], R[1]);
    m.getSource(SRC).setData(fc.houses); if (m.getSource(SHD)) m.getSource(SHD).setData(fc.shade); if (m.getSource(RST)) m.getSource(RST).setData(fc.rest); fed = { c: c, R: R[0], key: key, at: fc.at, seen: false }; fedAt = performance.now(); misses = 0; stats.ms = Math.round((performance.now() - t0) * 10) / 10; stats.feeds++; stats.feats = fc.houses.features.length; stats.rest = fc.rest.features.length;
    return far ? "far" : true;
  }
  function meshFeed(g, list, c, R, weak) {
    var kx = 111320 * Math.cos(c[1] * RAD), near = function (p, r) { return Math.max(Math.abs((p[0] - c[0]) * kx), Math.abs((p[1] - c[1]) * KY)) < r; }, rest = [], dark = []; want = g.plan(list, c, R[0], weak);
    // the plain blocks behind them: to 2.5 km from the middle (a big town has 4 000 houses in one file), without the sheds
    list.forEach(function (x) { var ring = x.f.geometry.coordinates[0]; if (!want[g.key(ring[0])] && near(ring[0], 2500) && (x.f.properties.c !== "k" || near(ring[0], R[0] * 1.3))) rest.push(x.f); if (near(ring[0], R[1] * 1.25)) dark.push(shadeOf(x.f, kx)); });
    pend = { rest: { type: "FeatureCollection", features: rest }, shade: { type: "FeatureCollection", features: dark }, fed: fed }; stats.houses = list.length; stats.rest = rest.length; later();
  }
  // How many of the houses that got a roof stand in the picture now? Counts to 4 (that is enough). A house far from the middle is a plain
  // block (rest), so it says nothing about the roofs: counting those was the fault of 2 Jan 2027.
  function expect(m) {
    if (mesh(m)) return fed && !fed.seen ? 4 : 0;
    var n = 0, a = fed && fed.at || [], cv, w, h; try { cv = m.getCanvas(); w = cv.clientWidth; h = cv.clientHeight; } catch (e) { return 0; }
    for (var i = 0; i < a.length && n < 4; i++) { var p = m.project(a[i]); if (p.x > 8 && p.x < w - 8 && p.y > 8 && p.y < h - 8) n++; }
    return n;
  }
  // Is a roof drawn in this view? true = yes, null = wait or nothing to see here, false = no: the generator can fail in the worker without a word.
  // At least 4 houses with a roof in the picture, all tiles loaded, 4 s after the feed and still none drawn, seen twice = a pause with plain blocks.
  function verify(m) {
    if (!live(m)) return false; if (mesh(m)) return fed && fed.seen ? true : null; if (!fed || !m.getLayer(L_ROOF) || m.getZoom() < Z_MIN) return null;
    if (fed.seen) return true;
    var n = 0; try { n = m.queryRenderedFeatures({ layers: [L_ROOF] }).length; } catch (e) { return null; }
    if (n) { misses = 0; fails = 0; return (fed.seen = true); }
    if (performance.now() - fedAt < 4000 || !m.areTilesLoaded()) return null;
    if (expect(m) < 4) { misses = 0; return null; }
    return ++misses < 2 ? null : pause(m, "no mesh");
  }

  W.HOUSES3D = {
    SRC: SRC, ROOFS: L_ROOF, BARS: L_BAR, BAR_SRC: BRS, Z_MIN: Z_MIN, own: own, outset: outset, within: within, bars: bars, barsSeen: barsSeen, warmRoof: warmRoof, COAT: COAT, coatH: coatH, put: put,
    check: check, ok: function () { return live(); }, layer: function (m) { return mesh(m) ? W.HOUSESGL.LAYER : L_ROOF; }, wait: wait, ensure: ensure, feed: feed, verify: verify, expect: expect, tint: tint, blocks: blocks, look: look, skin: skin,
    reset: function () { fed = null; misses = 0; barSig = ""; hsId++; },   // a new style: the source is gone
    _state: function () { return Object.assign({ state: mesh() ? "ok" : state, way: mesh() ? "mesh" : state === "ok" ? "building" : "blocks", fed: fed && { c: fed.c, R: fed.R }, mesh: W.HOUSESGL ? W.HOUSESGL._state() : null }, stats); }
  };
  if (W.PN && W.PN.mod) W.PN.mod("HOUSES3D");
})();
