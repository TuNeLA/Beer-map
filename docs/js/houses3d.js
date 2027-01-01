/* PintsNow — HOUSES3D: real roofs, lit windows and stone feet for the Lantmäteriet houses. window.HOUSES3D, used by MAP3D only.
   Owner 1 Jan 2027: "You have to make sure that the buildings are the best, right? ... Like try to make this in the best way you can."
   - MAP3D (js/map3d.js) owns the data: clean solids (scripts/lm-merge.mjs) with h = top of the roof in metres, c = use class,
     r = roof code (scripts/lm-roofs.mjs: 1 gabled, 2 hipped, 3 flat, 4 flat with a rim; no r = a plain block).
   - This file draws the solids near the middle of the view with mapbox-gl's own "building" layer (3.32, the same one that
     Mapbox Standard uses): roofs from the outline, windows on the walls, some of them lit at night. A home stands on a plain
     block of FOOT metres (the stone foot of a Swedish house): with a base above 0 the generator makes normal windows on every
     floor; a shop has base 0 and gets shop windows on the ground floor.
   - The roof generator is a small WASM file (44 KB) from api.mapbox.com. No WASM, no answer, saveData, or a map that shows no
     roofs although there are houses in the view = ok is false and MAP3D draws the plain blocks. A house never disappears.
   - Windows are decoration. They tell nothing about people. Fewer of them are lit late at night. Only on the dark styles.
   - Light: the app's map runs without Mapbox's 3D light (js/basemap.js look(): our colours are tuned like that). This layer
     always wants light; without it every house is black (seen on the real map on 1 Jan 2027). So the houses get a small sun of
     their own, sun() below. Nothing else on the map changes.
   - Snow: when the season clock says that snow has fallen (js/seasonclock.js wx.fallen) the roofs are white.
   - localStorage "pn_roofs" = "0" turns it off on one phone. */
(function () {
  "use strict";
  var W = window, RAD = Math.PI / 180, KY = 110540;
  var SRC = "olnu-roofs", L_FOOT = "olnu-roofs-foot", L_ROOF = "olnu-roofs-3d";
  var Z_MIN = 14.3;                          // GL zoom (= Leaflet zoom - 1): below it the plain blocks, from here the roofs (a hard swap: an opacity below 1 draws the layer twice)
  var FOOT = 0.5, WALL_MIN = 4, BAR_WALL = 16, SHOP_H = 3.6;
  var ROOF = { 1: "gabled", 2: "hipped", 3: "flat", 4: "parapet" };
  var EMPTY = { type: "FeatureCollection", features: [] };
  var state = "", url = "", fed = null, fedAt = 0, misses = 0, stats = { houses: 0, walls: 0, ms: 0, feeds: 0, bars: 0 };

  /* ---------- may this phone do it? ---------- */
  function wasm() { try { return !!new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])); } catch (e) { return false; } }
  function allowed() {
    try { if (localStorage.getItem("pn_roofs") === "0") return false; } catch (e) {}
    try { var c = W.navigator.connection; if (c && c.saveData) return false; } catch (e) {}
    return true;
  }
  // "" = not asked, "wait", "ok", "no". done() runs when the answer comes.
  function check(done) {
    if (state) return state === "ok";
    var gl = W.mapboxgl, u = gl && gl.buildingGenUrl;
    if (!u || !allowed() || !wasm()) { state = "no"; return false; }
    state = "wait"; url = /^https?:/.test(u) ? u : "https://api.mapbox.com" + u;
    fetch(url).then(function (r) { if (r.status !== 200) throw 0; return r.arrayBuffer(); }).then(function (b) { state = b.byteLength > 1000 ? "ok" : "no"; if (state === "ok" && done) done(); })
      .catch(function () { state = "no"; });
    return false;
  }

  /* ---------- light ---------- */
  // dusk: a soft warm sun in the south-west and blue shade. night: a cool moon. Numbers are linear light; the rest of the colour is
  // "glow" (emissive) in paint(), so the houses keep the bright look of our map and a dark window still reads as dark. The sun
  // stands high (34 degrees from straight up): the two sides of a gable differ, and a wall in the sun stays calm.
  function dir(az, polar) { var a = (az + 90) * RAD, p = polar * RAD; return [Math.cos(a) * Math.sin(p), Math.sin(a) * Math.sin(p), Math.cos(p)]; }
  var SUN = { dusk: { u_lighting_ambient_color: [0.03, 0.03, 0.06], u_lighting_directional_color: [0.6, 0.53, 0.55], u_lighting_directional_dir: dir(222, 34), u_ground_radiance: [1, 1, 1] },
    night: { u_lighting_ambient_color: [0.02, 0.026, 0.06], u_lighting_directional_color: [0.36, 0.42, 0.56], u_lighting_directional_dir: dir(222, 34), u_ground_radiance: [1, 1, 1] } };
  var light = SUN.dusk;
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
  // a bar's lit slab lies on its roof: that house gets a flat roof at about the height of the eaves + half the gable
  function barH(h, r) { return r === 1 || r === 2 ? Math.max(4, h - 2) : h; }
  function hash(p) { var x = Math.abs(Math.sin(p[0] * 12989.8 + p[1] * 78233) * 43758.5453); return Math.floor((x - Math.floor(x)) * 10); }
  function segDist(p, a, b, kx) {
    var ax = (a[0] - p[0]) * kx, ay = (a[1] - p[1]) * KY, dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * KY, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    return Math.sqrt(Math.pow(ax + t * dx, 2) + Math.pow(ay + t * dy, 2));
  }

  /* ---------- solids -> features of the building layer ---------- */
  // list: [{ f: feature, pts: [[lng, lat]…] of the bars in it or null }], c = middle of the view, R = radius for houses, RW = for windows
  function build(list, c, R, RW) {
    var out = [], kx = 111320 * Math.cos(c[1] * RAD), id = 0, nW = 0, nB = 0;
    var far = function (p) { return Math.max(Math.abs((p[0] - c[0]) * kx), Math.abs((p[1] - c[1]) * KY)); };
    var house = function (ring, p) { id++; p.source_id = id; out.push({ type: "Feature", id: id, properties: p, geometry: { type: "Polygon", coordinates: [ring] } }); return id; };
    var walls = function (ring, sid, near) {
      for (var i = 0; i + 1 < ring.length; i++) {
        var a = ring[i], b = ring[i + 1]; if (Math.hypot((b[0] - a[0]) * kx, (b[1] - a[1]) * KY) < WALL_MIN) continue;
        if (near && !near.some(function (q) { return segDist(q, a, b, kx) < BAR_WALL; })) continue;
        id++; nW++; out.push({ type: "Feature", id: id, properties: { source_id: sid, cross_perc: 1, distance_to_road: 6, entrances: "[]" }, geometry: { type: "LineString", coordinates: [a, b] } });
      }
    };
    list.forEach(function (x) {
      var p = x.f.properties, ring = x.f.geometry.coordinates[0], d = far(ring[0]); if (d > R) return;
      var r = p.r, t = p.c === "b" && p.h <= 9 ? hash(ring[0]) : 9, home = p.c !== "v" && p.c !== "k" && p.c !== "e", win = d < RW && p.c !== "k" && p.c !== "e";
      if (x.pts && x.pts.length) {                      // a house with a bar: shop windows at the bar, flat roof for the lit slab
        nB++; var hb = barH(p.h, r), two = hb >= SHOP_H + 2.4;
        var low = house(ring, { c: "v", t: 9, w: 9, r: "flat", h: two ? SHOP_H : hb, b: 0, bar: 1 }); walls(ring, low, x.pts);
        if (two) { var up = house(ring, { c: p.c, t: 9, w: hash([ring[0][1], ring[0][0]]), r: r === 4 ? "parapet" : "flat", h: r === 4 ? hb - 1 : hb, b: SHOP_H }); if (win) walls(ring, up); }
        return;
      }
      var s = house(ring, { c: p.c, t: t, w: hash([ring[0][1], ring[0][0]]), r: ROOF[r] || "flat", h: wallH(p.h, r), b: home ? FOOT : 0 });
      if (win) walls(ring, s);
    });
    stats.houses = list.length; stats.walls = nW; stats.bars = nB;
    return { type: "FeatureCollection", features: out };
  }

  /* ---------- colours ---------- */
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }   // "#rrggbb" -> numbers
  function hex(c) { return "#" + c.map(function (v) { return ("0" + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2); }).join(""); }
  function mix(a, b, k) { var x = rgb(a), y = rgb(b); return hex(x.map(function (v, i) { return v * (1 - k) + y[i] * k; })); }
  // Falu red, ochre yellow, white wood, red tiles, black sheet metal: the houses of Dalarna
  var C = { red: "#8d2f2a", ochre: "#c08a3e", light: "#f4f0e6", tile: "#a4503c", sheet: "#3c3f57", snow: "#f3f6ff", ink: "#101632",
    bar: "#ffb33f", glass: "#2c3350", lamp: ["#ffd693", "#ffc874", "#ffe9bd"] };
  var PART = ["get", "building-part"], isBar = ["==", ["get", "bar"], 1];
  var GLOW = { roof: 0.5, wall: 0.5 };
  // the colour that mapbox-gl gives the top of a plain block (fill-extrusion without 3D light): what our map shows from far away
  function blockTop(base) { var c = rgb(base), l = (c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722) / 255, k = Math.max(1, 1.5 - l); return hex(c.map(function (v) { return (v + 7.6) * k; })); }
  // the roof colour that gives exactly "want" on a flat roof under our sun, so nothing changes colour when the roofs come (zoom 14.3)
  function flatRoof(want) {
    var L = light, z = L.u_lighting_directional_dir[2];
    return hex(rgb(want).map(function (v, i) { var lit = Math.pow(L.u_lighting_ambient_color[i] + L.u_lighting_directional_color[i] * z, 1 / 2.2); return v / (GLOW.roof + (1 - GLOW.roof) * lit); }));
  }
  // t = colour of a small house (0-2 red, 3-4 ochre, 5-6 white, else plain), w = its windows (0-3 nobody has a lamp on, 4-9 three lamp colours)
  function paint(base, dark, snow) {
    var wall = mix(base, C.ink, dark ? 0.16 : 0.08), k = dark ? 0.4 : 0.5, T = ["get", "t"], roof = flatRoof(dark ? blockTop(base) : base);
    var tint = ["match", T, [0, 1, 2], mix(wall, C.red, k), [3, 4], mix(wall, C.ochre, k * 0.8), [5, 6], mix(wall, C.light, k * 0.7), wall];
    var tiles = snow ? mix(base, C.snow, dark ? 0.66 : 0.85) : ["match", T, [0, 3, 5], mix(roof, C.tile, 0.3), [1, 6], mix(roof, C.sheet, 0.3), roof];
    var glass = mix(wall, C.glass, 0.7), lamp = ["match", ["get", "w"], [0, 1, 2, 3], glass, [4, 5, 6], C.lamp[0], [7, 8], C.lamp[1], C.lamp[2]];
    var on = dark ? ["case", isBar, 1, ["<", ["get", "w"], 4], 0.3, 0.92] : 0.3;
    return { color: ["match", PART, "roof", tiles, "window", dark ? ["case", isBar, C.bar, lamp] : glass, "door", dark ? C.bar : mix(base, C.ink, 0.5), tint],
      glow: dark ? ["match", PART, "window", on, "door", 1, "roof", GLOW.roof, GLOW.wall] : ["match", PART, "window", 0.3, 0.6],
      foot: mix(wall, C.ink, 0.25) };
  }
  // part of the windows that is lit: most in the evening, few at night. Nobody's real lamp.
  function litPart(h) { return h >= 16 && h < 23 ? 0.42 : h === 23 || h === 0 ? 0.28 : h >= 1 && h < 5 ? 0.12 : h < 9 ? 0.3 : 0.2; }
  function snowNow() { try { var s = W.PNSeason && !W.PNSeason.off() && W.PNSeason.now(); return !!(s && s.wx && s.wx.fallen); } catch (e) { return false; } }

  /* ---------- layers ---------- */
  function ensure(m, o) {   // o: { std, before, base, dark ("dusk" | "night" | ""), sat }
    if (state !== "ok") return false; if (!sun(m, o.dark)) { state = "no"; stats.why = "no light"; return false; }
    try {
      var P = paint(o.base, o.dark, snowNow()), lit = o.dark ? litPart(new Date().getHours()) : 0, add = function (l) { if (m.getLayer(l.id)) return; if (o.std) { l.slot = "middle"; m.addLayer(l); } else m.addLayer(l, o.before); };
      if (!m.getSource(SRC)) { m.addSource(SRC, { type: "geojson", data: EMPTY, minzoom: 14, maxzoom: 14, buffer: 256, tolerance: 0 }); fed = null; }
      add({ id: L_FOOT, type: "fill-extrusion", source: SRC, minzoom: Z_MIN, filter: ["all", ["==", ["geometry-type"], "Polygon"], ["==", ["get", "b"], FOOT]],
        paint: { "fill-extrusion-color": P.foot, "fill-extrusion-height": FOOT + 0.06, "fill-extrusion-base": 0, "fill-extrusion-vertical-gradient": false } });
      add({ id: L_ROOF, type: "building", source: SRC, minzoom: Z_MIN,
        layout: { "building-roof-shape": ["match", ["get", "r"], "gabled", "gabled", "hipped", "hipped", "parapet", "parapet", "flat"], "building-height": ["coalesce", ["get", "h"], 3], "building-base": ["coalesce", ["get", "b"], 0],
          "building-facade": true, "building-facade-floors": ["max", 1, ["round", ["/", ["-", ["coalesce", ["get", "h"], 3], ["coalesce", ["get", "b"], 0]], 3]]],
          "building-facade-unit-width": ["match", ["get", "c"], "i", 5.5, "s", 3.6, 3.1], "building-facade-window": ["match", ["get", "c"], "i", ["literal", [0.55, 0.32]], "b", ["literal", [0.42, 0.5]], ["literal", [0.55, 0.55]]] },
        paint: { "building-color": P.color, "building-emissive-strength": P.glow, "building-facade-emissive-chance": lit,
          "building-ambient-occlusion-intensity": 0.35, "building-cast-shadows": false } });
      m.setPaintProperty(L_FOOT, "fill-extrusion-color", P.foot); m.setPaintProperty(L_ROOF, "building-color", P.color); m.setPaintProperty(L_ROOF, "building-emissive-strength", P.glow); m.setPaintProperty(L_ROOF, "building-facade-emissive-chance", lit);
      [L_FOOT, L_ROOF].forEach(function (id) { m.setLayoutProperty(id, "visibility", o.sat ? "none" : "visible"); });
      return true;
    } catch (e) { state = "no"; drop(m); try { console.warn("olnu houses3d", e && e.message); } catch (x) {} return false; }
  }
  function drop(m) { [L_ROOF, L_FOOT].forEach(function (id) { try { if (m.getLayer(id)) m.removeLayer(id); } catch (e) {} }); fed = null; }

  /* ---------- feed: only the houses around the middle of the view, again after a real move ---------- */
  function radius(z) { return z < 14.7 ? [1750, 800] : z < 15.7 ? [1300, 700] : [950, 600]; }
  // true = the view has moved so far (or the data changed: key) that a new set is needed
  function due(c, z, key) {
    if (!fed || fed.key !== key) return true;
    var R = radius(z), kx = 111320 * Math.cos(c[1] * RAD), d = Math.max(Math.abs((c[0] - fed.c[0]) * kx), Math.abs((c[1] - fed.c[1]) * KY));
    return d > (fed.R - Math.min(R[0], fed.R) * 0.55) || fed.R < R[0] * 0.8 || (fed.R > R[0] * 1.4 && d > 300);
  }
  function feed(m, list, c, z, key) {
    if (state !== "ok" || !m.getSource(SRC) || !due(c, z, key)) return false;
    var t0 = performance.now(), R = radius(z), fc = build(list, c, R[0], R[1]);
    m.getSource(SRC).setData(fc); fed = { c: c, R: R[0], key: key }; fedAt = performance.now(); misses = 0; stats.ms = Math.round((performance.now() - t0) * 10) / 10; stats.feeds++; stats.feats = fc.features.length;
    return true;
  }
  // Is a roof drawn in this view? true = yes, null = wait, false = no: the generator can fail in the worker without a word.
  // Houses in the view, all tiles loaded, 4 s after the feed and still no roof, seen twice = plain blocks again for this visit.
  function verify(m, expect) {
    if (state !== "ok") return false; if (!fed || !expect || !m.getLayer(L_ROOF) || m.getZoom() < Z_MIN) return null;
    var n = 0; try { n = m.queryRenderedFeatures({ layers: [L_ROOF] }).length; } catch (e) { return null; }
    if (n) { misses = 0; return true; }
    if (performance.now() - fedAt < 4000 || !m.areTilesLoaded()) return null;
    if (++misses < 2) return null;
    state = "no"; stats.why = "no mesh"; drop(m); return false;
  }

  W.HOUSES3D = {
    SRC: SRC, ROOFS: L_ROOF, Z_MIN: Z_MIN,
    check: check, ok: function () { return state === "ok"; }, ensure: ensure, feed: feed, verify: verify, barH: barH,
    reset: function () { fed = null; misses = 0; },   // a new style: the source is gone
    _state: function () { return Object.assign({ state: state, fed: fed && { c: fed.c, R: fed.R } }, stats); }
  };
  if (W.PN && W.PN.mod) W.PN.mod("HOUSES3D");
})();
