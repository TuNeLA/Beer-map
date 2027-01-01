/* PintsNow — YEARSIGN: the big golden year on the lake, 1-3 January. window.PNYearSign. Mapbox only, no new button.
   Lying prisms (fill-extrusion), so it reads in the flat map AND in the tilted one. Data: season/digits.json (made by script). */
(function () {
  "use strict";
  var W = window, D = W.document, SRC = "pn-ny", L3 = "pn-ny-3d", LL = "pn-ny-lamp", LS = "pn-ny-star", LAY = [L3, LL, LS];
  var WIDTHS = [400, 320, 260, 200, 150, 110, 80], CELL = 20, R = 1500, J = null, spot = null, hooked = null, raf = 0, tw = 0, grown = false, lastTap = 0, A = null;
  function S() { return W.PNSeason; }
  function kx(lat) { return 111320 * Math.cos(lat * Math.PI / 180); }
  function ok() { var s = S(); if (!s || s.off() || !s.alive()) return ""; var p = s.now().p || s._parts(s.clock()); return p.mo === 1 && p.d <= 3 ? String(p.y) : ""; }
  function glm() { try { var b = W.BASEMAP; return b && b.isMapbox() && b.mapbox() ? b.mapbox().getMapboxMap() : null; } catch (e) { return null; } }

  /* ---------- the shape (metres at scale 1, centre = 0,0) ---------- */
  function rrect(w, h, r, n) {   // rounded rectangle, counter-clockwise
    var o = [], c = [[w / 2 - r, h / 2 - r, 0], [r - w / 2, h / 2 - r, 90], [r - w / 2, r - h / 2, 180], [w / 2 - r, r - h / 2, 270]];
    c.forEach(function (q) { for (var i = 0; i <= n; i++) { var a = (q[2] + 90 * i / n) * Math.PI / 180; o.push([q[0] + r * Math.cos(a), q[1] + r * Math.sin(a)]); } });
    return o;
  }
  function width(txt) { var w = -J.gap; txt.split("").forEach(function (c) { w += J.digits[c].adv + J.gap; }); return w; }
  function parts(txt) {
    var out = [], w = width(txt), x = -w / 2, L = {}; J.layers.forEach(function (l) { L[l.k] = l; });
    function add(l, rings, c, ph) { out.push({ r: rings, p: { k: l.k, b: l.base, h: l.height, c: c || l.color, e: l.emissive, fg: l.floodGroundRadius || 0, fw: l.floodWallRadius || 0, ph: ph || 0 } }); }
    add(L.rim, [rrect(w + 30, 130, 24, 6)]); add(L.plate, [rrect(w + 26, 126, 22, 6)]);
    txt.split("").forEach(function (ch) {
      ["body", "cap", "shine"].forEach(function (k) { var d = J.digits[ch][k], mv = function (q) { return [q[0] + x, q[1] - 50]; }; add(L[k], [d.outer.map(mv)].concat(d.holes.map(function (h) { return h.map(mv); }))); });
      x += J.digits[ch].adv + J.gap;
    });
    var ring = rrect(w + 28, 128, 23, 8), per = 0, i, acc = 0, n = 0; ring.push(ring[0]);
    for (i = 1; i < ring.length; i++) per += Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]);
    var step = per / Math.round(per / 22.6);
    for (i = 1; i < ring.length; i++) { var a = ring[i - 1], b = ring[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      while (acc < d && n * step < per - 1) { var u = acc / d; add(L.lamp, [oct(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, 1.8)], L.lamp.color[n % 3], n % 3); n++; acc += step; } acc -= d; }
    L.star.places.forEach(function (s, j) { var q = 0.16 * s[2]; add(L.star, [[[0, s[2]], [-q, q], [-s[2], 0], [-q, -q], [0, -s[2]], [q, -q], [s[2], 0], [q, q]].map(function (p) { return [p[0] + s[0], p[1] + s[1]]; })], null, j % 2); });
    return out;
  }
  function oct(x, y, r) { var o = []; for (var i = 0; i < 8; i++) o.push([x + r * Math.cos(i * Math.PI / 4), y + r * Math.sin(i * Math.PI / 4)]); return o; }
  function fc(txt, lng, lat, s) {   // → GeoJSON; x, y AND the heights are multiplied with s
    var X = kx(lat), Y = 111400;
    return { type: "FeatureCollection", features: parts(txt).map(function (f, i) {
      var p = {}; Object.keys(f.p).forEach(function (k) { p[k] = f.p[k]; }); ["b", "h", "fg", "fw"].forEach(function (k) { p[k] = +(p[k] * s).toFixed(2); });
      return { type: "Feature", id: i + 1, properties: p, geometry: { type: "Polygon", coordinates: f.r.map(function (r) { var o = r.map(function (q) { return [+(lng + q[0] * s / X).toFixed(7), +(lat + q[1] * s / Y).toFixed(7)]; }); o.push(o[0].slice()); return o; }) } };
    }) };
  }

  /* ---------- where: the nearest free rectangle on water (then parks). A 20 m grid + a summed table: some ms ---------- */
  function polys(g) { return !g ? [] : g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []; }
  function grid(feats, c) {   // 1 = inside one of the polygons. Rows: south → north
    var n = 2 * R / CELL, M = new Uint8Array(n * n), X = kx(c[1]), Y = 111400;
    feats.forEach(function (f) { polys(f.geometry).forEach(function (pg) {
      for (var j = 0; j < n; j++) { var y = c[1] + (-R + (j + 0.5) * CELL) / Y, xs = [];
        pg.forEach(function (r) { for (var i = 1; i < r.length; i++) { var a = r[i - 1], b = r[i]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); } });
        xs.sort(function (p, q) { return p - q; });
        for (var k = 0; k + 1 < xs.length; k += 2) { var i0 = Math.max(0, Math.ceil(((xs[k] - c[0]) * X + R) / CELL - 0.5)), i1 = Math.min(n - 1, Math.floor(((xs[k + 1] - c[0]) * X + R) / CELL - 0.5)); for (var q = i0; q <= i1; q++) M[j * n + q] = 1; } }
    }); });
    return M;
  }
  function block(M, c, pts, rad) {   // no-go discs (bars, houses, name labels)
    var n = 2 * R / CELL, X = kx(c[1]), q = Math.ceil(rad / CELL);
    pts.forEach(function (p) { var i = Math.floor(((p[0] - c[0]) * X + R) / CELL), j = Math.floor(((p[1] - c[1]) * 111400 + R) / CELL);
      for (var b = -q; b <= q; b++) for (var a = -q; a <= q; a++) if ((a * a + b * b) * CELL * CELL <= rad * rad && i + a >= 0 && i + a < n && j + b >= 0 && j + b < n) M[(j + b) * n + i + a] = 0; });
  }
  function find(M, c, w, h) {   // the free w x h rectangle nearest to the middle → [lng, lat] or null
    var n = 2 * R / CELL, T = new Int32Array((n + 1) * (n + 1)), i, j, best = null, a = Math.ceil(w / CELL), b = Math.ceil(h / CELL);
    for (j = 0; j < n; j++) for (i = 0; i < n; i++) T[(j + 1) * (n + 1) + i + 1] = M[j * n + i] + T[j * (n + 1) + i + 1] + T[(j + 1) * (n + 1) + i] - T[j * (n + 1) + i];
    for (j = 0; j + b <= n; j++) for (i = 0; i + a <= n; i++) {
      if (T[(j + b) * (n + 1) + i + a] - T[j * (n + 1) + i + a] - T[(j + b) * (n + 1) + i] + T[j * (n + 1) + i] !== a * b) continue;
      var x = -R + (i + a / 2) * CELL, y = -R + (j + b / 2) * CELL, d = Math.hypot(x, y); if (!best || d < best.d) best = { d: d, x: x, y: y };
    }
    return best && { d: best.d, p: [c[0] + best.x / kx(c[1]), c[1] + best.y / 111400] };
  }
  function place(txt, c, sets, bars, houses) {   // sets = [water features, park features]; the first set and width that fits wins
    var w0 = width(txt);
    for (var k = 0; k < sets.length; k++) { var M = grid(sets[k], c); block(M, c, bars, 60); if (k) block(M, c, houses, 25);
      for (var i = 0; i < WIDTHS.length; i++) { var s = WIDTHS[i] / w0, r = find(M, c, (w0 + 30) * s + 40, 130 * s + 40); if (r) return { p: r.p, s: s, w: WIDTHS[i], on: k ? "park" : "water", d: r.d }; } }
    return null;
  }

  /* ---------- layers ---------- */
  function layers(m) {
    if (!m.getSource(SRC)) m.addSource(SRC, { type: "geojson", data: { type: "FeatureCollection", features: [] }, tolerance: 0, buffer: 64, maxzoom: 17 });
    function one(id, f, extra) { if (m.getLayer(id)) return; var p = { "fill-extrusion-color": ["to-color", ["get", "c"]], "fill-extrusion-base": ["get", "b"], "fill-extrusion-height": ["get", "h"], "fill-extrusion-opacity": 1,
      "fill-extrusion-emissive-strength": ["get", "e"], "fill-extrusion-vertical-scale-transition": { duration: 0 } }; Object.keys(extra || {}).forEach(function (k) { p[k] = extra[k]; });
      m.addLayer({ id: id, type: "fill-extrusion", source: SRC, slot: "middle", minzoom: 11.5, filter: f, paint: p }); }
    one(L3, ["match", ["get", "k"], ["lamp", "star"], false, true], { "fill-extrusion-vertical-scale": 0.05, "fill-extrusion-flood-light-color": "#ffb347", "fill-extrusion-flood-light-intensity": 0.7,
      "fill-extrusion-flood-light-ground-radius": ["get", "fg"], "fill-extrusion-flood-light-wall-radius": ["get", "fw"] });
    one(LL, ["==", ["get", "k"], "lamp"]); one(LS, ["==", ["get", "k"], "star"], { "fill-extrusion-opacity": 0, "fill-extrusion-opacity-transition": { duration: 500 } });
  }
  /* ---------- motion: it grows out of the ice (0.9 s, a small overshoot); a tap = one bounce ---------- */
  function back(t) { var c = 1.25; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; }
  function scale(m, v) { try { m.setPaintProperty(L3, "fill-extrusion-vertical-scale", v); } catch (e) {} }
  function run(m, ms, f, done) { W.cancelAnimationFrame(raf); var t0 = W.performance.now(); raf = W.requestAnimationFrame(function step(t) { var u = Math.min(1, Math.max(0, (t - t0) / ms)); scale(m, f(u)); if (u < 1) raf = W.requestAnimationFrame(step); else if (done) done(); }); }
  function grow(m) { if (grown) return; grown = true; var fin = function () { try { m.setPaintProperty(LS, "fill-extrusion-opacity", 1); } catch (e) {} twinkle(m); }; if (S().reduced()) { scale(m, 1); fin(); return; } run(m, 900, function (u) { return Math.max(0.05, back(u)); }, fin); }
  function twinkle(m) { if (S().reduced() || S().light()) return; var n = 0; W.clearInterval(tw); tw = W.setInterval(function () { n++; if (D.hidden) return; var end = n > 44;   // 40 s, then still
    try { m.setPaintProperty(LL, "fill-extrusion-color", end ? ["to-color", ["get", "c"]] : ["case", ["==", ["get", "ph"], n % 3], "#fffdf2", ["to-color", ["get", "c"]]]); m.setPaintProperty(LS, "fill-extrusion-opacity", end || n % 2 ? 1 : 0.35); } catch (e) {} if (end) W.clearInterval(tw); }, 900); }
  function tap(e) {   // after the bar router (glmap.js sets _olnuGl); one text per tap
    var m = glm(), o = e && e.originalEvent; if (!m || !spot || (o && o._olnuGl) || !m.getLayer(L3)) return;
    var p = m.project([e.latlng.lng, e.latlng.lat]), h = m.queryRenderedFeatures([[p.x - 3, p.y - 3], [p.x + 3, p.y + 3]], { layers: [L3] })[0]; if (!h || Date.now() - lastTap < 3000) return;
    lastTap = Date.now(); if (o) o._olnuGl = 1;
    if (W.PNSky && W.PNSkyFx) { var q = m.project(spot.p); W.PNSky.add(W.PNSkyFx.fireworks({ from: { x: q.x, y: q.y } })); }   // four small rockets from the sign
    if (!S().reduced()) { run(m, 420, function (u) { return 1 - 0.16 * Math.sin(u * Math.PI * 2) * (1 - u); }); twinkle(m); }
    if (A && A.toast) A.toast(W.I18N && W.I18N.lang === "en" ? "Happy New Year! Welcome to " + spot.y + "." : "Gott nytt år! Välkommen till " + spot.y + ".", { ms: 4000 });
  }
  /* ---------- start: wait for a still map at town zoom, read the loaded tiles ONCE, then only draw ---------- */
  function read(m, sl, want) { try { var fr = m.style.getFragmentStyle("basemap"), w = fr._layers.water; return fr.querySourceFeatures(w.source, { sourceLayer: sl || w.sourceLayer }).filter(function (f) { return !want || want.indexOf((f.properties || {}).class) >= 0; }); } catch (e) { return []; } }
  function bars(m) {   // the bars within R of the map's middle → [[lng, lat]]
    var c = m.getCenter(), dy = R / 111400, dx = R / kx(c.lat);
    try { return W.BARS.inBounds({ contains: function (ll) { var a = ll.lat != null ? ll.lat : ll[0], b = ll.lng != null ? ll.lng : ll[1]; return Math.abs(a - c.lat) < dy && Math.abs(b - c.lng) < dx; } }, 400).map(function (b) { return [+b.lng, +b.lat]; }); } catch (e) { return []; }
  }
  function houses(m) { try { return m.getSource("olnu-houses")._data.features.map(function (f) { return f.geometry.coordinates[0][0]; }); } catch (e) { return []; } }
  function build() {
    var m = glm(), y = ok(); if (!m || !J || !m.style) return;
    if (!y) { if (m.getSource(SRC)) { LAY.forEach(function (id) { if (m.getLayer(id)) m.removeLayer(id); }); m.removeSource(SRC); } W.clearInterval(tw); return; }
    if (!spot || spot.y !== y) {
      var z = m.getZoom(), b = z >= 11.5 && z <= 14.6 && !m.isMoving() ? bars(m) : []; if (!b.length) return;   // no bar near = no town = no sign
      var c = [0, 1].map(function (i) { return b.reduce(function (a, q) { return a + q[i]; }, 0) / b.length; });
      spot = place(y, c, [read(m), read(m, "landuse", ["park", "pitch", "grass"])], b, houses(m)); if (!spot) return; spot.y = y;
    }
    if (m.getSource(SRC) && m.getLayer(LS)) return;
    try { layers(m); m.getSource(SRC).setData(fc(y, spot.p[0], spot.p[1], spot.s)); if (grown) { scale(m, 1); m.setPaintProperty(LS, "fill-extrusion-opacity", 1); } else W.setTimeout(function () { grow(m); }, 400); } catch (e) { try { console.warn("pn yearsign", e && e.message); } catch (x) {} }
  }
  function hook() { var m = glm(); if (!m || hooked === m) return !!m; hooked = m; var t = 0; m.on("idle", function () { if (spot && m.getLayer(LS) && ok()) return; W.clearTimeout(t); t = W.setTimeout(build, 250); }); m.on("style.load", function () { W.setTimeout(build, 600); }); W.setTimeout(build, 600); return true; }
  function init(api) {
    A = api; if (!S() || !api || !api.map) return; api.map.on("click", tap); S().on(function () { if (ok() && !J) load(); build(); }); if (ok()) load();
  }
  function load() { W.fetch("./season/digits.json").then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { J = j; var n = 0, t = W.setInterval(function () { if (hook() || ++n > 120) W.clearInterval(t); }, 500); }).catch(function () { J = null; }); }
  W.PNYearSign = { init: init, spot: function () { return spot; }, _set: function (j) { J = j; }, _parts: parts, _fc: fc, _place: place, _layers: layers, _grow: grow, _tap: tap, _ok: ok, _build: build };
  if (W.PN && W.PN.mod) W.PN.mod("PNYearSign");
})();
