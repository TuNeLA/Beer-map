/* PintsNow — SKITRACKS: the ski tracks of the town, in winter when snow lies on the ground. window.SKITRACKS. Mapbox only.
   A white band with two grooves through the forest, and along a lit track ("elljusspår") small cool white lamps in the evening. It makes the winter map
   live, and it says nothing more: never that a track is open or prepared (we do not know), no name, no tap.
   - Data: docs/skitracks.json (OpenStreetMap, ODbL, own file; the credit is in the map's (i) box while tracks are drawn).
   - When: js/seasonclock.js says that snow has fallen, 1 December - 15 April. Lamps 15-22 h, one for about 40 m.
   - Cool white, never amber: warm light on the map means a bar or people (js/barlight.js). Under the houses, the trees and every pin.
   - "Levande karta: av" or the season switch off = nothing. Nothing moves. */
(function () {
  "use strict";
  var W = window, SRC = "olnu-ski", LINE = "olnu-ski-line", GROOVE = "olnu-ski-groove", GLOW = "olnu-ski-glow", LAMP = "olnu-ski-lamp", LAYERS = [GLOW, LINE, GROOVE, LAMP], STEP = 40, SIDE = 4, map = null, data = null, asked = false, hooked = null, credit = false;
  function S() { return W.PNSeason; }
  function K() { return W.TREES3D && W.TREES3D.kit; }
  function season() { try { var s = S(), n = s.now(), p = s._parts(s.clock()), k = p.mo * 100 + p.d; return s.off() || !s.alive() || !n.wx || !n.wx.fallen || (k > 415 && k < 1201) ? "" : p.h >= 15 && p.h < 22 ? "lit" : "on"; } catch (e) { return ""; } }

  // the lamps: about every 40 m of a lit track, `side` metres to the right of it, the same places each time. Near (zoom 16) the post stands beside
  // the track; from far away the lamps lie on the line, like pearls on a string (beside it they look like thorns)
  function lamps(l, side) {
    var out = [], kx = 111320 * Math.cos(l[0][1] * Math.PI / 180), KY = 111320, left = STEP / 2, i; for (i = 1; i < l.length; i++) {
      var a = l[i - 1], b = l[i], dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * KY, d = Math.sqrt(dx * dx + dy * dy), at = left; while (at < d) { out.push([a[0] + (dx * at + dy * side) / d / kx, a[1] + (dy * at - dx * side) / d / KY]); at += STEP; } left = at - d; }
    return out;
  }
  function geo(j) {
    var f = []; Object.keys(j.towns || {}).forEach(function (t) { j.towns[t].forEach(function (x) {
      f.push({ type: "Feature", properties: { k: "line", lit: x.lit ? 1 : 0 }, geometry: { type: "LineString", coordinates: x.l } }); if (x.lit) [0, SIDE].forEach(function (s) { lamps(x.l, s).forEach(function (p) { f.push({ type: "Feature", properties: { k: "lamp", near: s ? 1 : 0 }, geometry: { type: "Point", coordinates: p } }); }); }); }); });
    return { type: "FeatureCollection", features: f };
  }
  function zoom(a) { return ["interpolate", ["exponential", 1.6], ["zoom"]].concat(a); }
  function add(m) {
    var std = K().std(m), before = m.getLayer("olnu-houses-3d") ? "olnu-houses-3d" : std ? undefined : K().before(m), put = function (l) { if (m.getLayer(l.id)) return; l.source = SRC; if (std) l.slot = "middle"; m.addLayer(l, before); };
    if (!m.getSource(SRC)) m.addSource(SRC, { type: "geojson", data: data, tolerance: 0.2 });
    put({ id: GLOW, type: "line", minzoom: 12, filter: ["==", ["get", "lit"], 1], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#cfe0ff", "line-width": zoom([12, 3, 17, 20]), "line-blur": zoom([12, 3, 17, 18]), "line-opacity": 0.22, "line-emissive-strength": 1 } });
    // a white band, 4 m wide like the real one, with two grooves in it when you are near
    put({ id: LINE, type: "line", minzoom: 12, filter: ["==", ["get", "k"], "line"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ["interpolate", ["linear"], ["zoom"], 14.8, "#a9bbee", 15.8, "#eef3ff"], "line-width": ["interpolate", ["exponential", 2], ["zoom"], 12, 1, 14, 2, 15, 3.2, 18, 24], "line-opacity": ["interpolate", ["linear"], ["zoom"], 12, 0, 12.6, 0.9], "line-emissive-strength": 1 } });
    put({ id: GROOVE, type: "line", minzoom: 15, filter: ["==", ["get", "k"], "line"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#9fb0e2", "line-width": ["interpolate", ["exponential", 2], ["zoom"], 15, 0.4, 18, 2.4], "line-gap-width": ["interpolate", ["exponential", 2], ["zoom"], 15, 0.7, 18, 6], "line-opacity": ["interpolate", ["linear"], ["zoom"], 15, 0, 15.6, 0.85], "line-emissive-strength": 1 } });
    put({ id: LAMP, type: "circle", minzoom: 12.6, filter: ["all", ["==", ["get", "k"], "lamp"], ["==", ["get", "near"], ["step", ["zoom"], 0, 16, 1]]], paint: { "circle-color": "#ffffff", "circle-radius": zoom([12.6, 1, 15, 2, 18, 3.6]), "circle-blur": 0.25, "circle-opacity": ["interpolate", ["linear"], ["zoom"], 12.6, 0, 13.2, 1], "circle-stroke-color": "#d6e4ff", "circle-stroke-width": zoom([13, 1.4, 15, 3.2, 18, 14]), "circle-stroke-opacity": 0.26, "circle-pitch-alignment": "map", "circle-emissive-strength": 1 } });
  }
  function update() {
    var k = K(), m = k && k.map(), want = season(); if (!m || !m.style) return;
    if (hooked !== m) { hooked = m; m.on("style.load", function () { W.setTimeout(update, 400); }); }
    if (!want) { LAYERS.forEach(function (l) { if (m.getLayer(l)) m.setLayoutProperty(l, "visibility", "none"); }); return; }
    if (!asked) { asked = true; W.fetch("./skitracks.json").then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { data = geo(j); update(); }).catch(function () { W.setTimeout(function () { asked = false; }, 60000); }); return; }
    if (!data) return;
    try { add(m); LAYERS.forEach(function (l) { m.setLayoutProperty(l, "visibility", l === LINE || l === GROOVE || want === "lit" ? "visible" : "none"); }); } catch (e) { return; }
    if (!credit && W.BASEMAP && W.BASEMAP.setExtraAttribution) { credit = true; var o = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>', L = W.I18N && W.I18N.L ? W.I18N.L : function (sv) { return sv; }; W.BASEMAP.setExtraAttribution(L("Skidspår: " + o, "Ski tracks: " + o), "ski"); }
  }
  W.SKITRACKS = {
    init: function (api) { if (map || !api || !api.map || !S()) return; map = api.map; S().on(update); var n = 0, t = W.setInterval(function () { update(); var m = K() && K().map(); if ((m && m.getLayer(LINE)) || (data && !season()) || ++n > 120) W.clearInterval(t); }, 900); },
    _update: update, _season: season, _lamps: lamps, _geo: geo
  };
  if (W.PN && W.PN.mod) W.PN.mod("SKITRACKS");
})();
