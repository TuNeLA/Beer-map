/* PintsNow — MAPOBJ: every 3D object on the map (the golden year, star, goat, gate, lanterns, mirror ball ...). window.PNMapObj.
   Owner 1 Jan 2027: "Maybe have some 2027 3D things on the map". One way to draw: prisms (fill-extrusion). A picture that LIES on the
   ground reads in the flat map and in the tilted one; a STACK of slices is a real body. Data: season/obj/<name>.json (made by
   scripts/objs.py) + season/digits.json for a year. Our own shapes, no model files. Mapbox only. Every layer sits in slot "middle":
   bars, pins, faces and names are always above it.
   show({ id, items: [[name, dx, dy, scale, turn]], ... }) + ONE place rule:
     widths: [m, ...]     a sign: the nearest free rectangle on water, then in a park (never on houses, 130 m beside and 90 m over or
                          under every bar: its name stands there). Each town
                          in view gets its own place, and it keeps it
     at: [lng, lat]       a fixed point (+ north: metres to the north, so the pin of a bar does not cover it; lift: metres in the air)
     many: [{ p: [lng, lat], a: degrees }, ...]   the same object at many places (lanterns across a street)
   scale: metres per unit (signs: from the width) · keepPx: never shorter than this on the screen (cars) · tap: a text or a function
   hide(id) · move(id, [lng, lat], ms). WHICH signs are on today is the table in js/seasoncal.js; SIGNS below says what lies there.
   Motion: it grows once (0.9 s), the lamps blink 40 s, then no more repaint. Reduced motion: still. Kill switch and "Levande karta:
   av" = nothing. */
(function () {
  "use strict";
  var W = window, D = W.document, PI = Math.PI, CELL = 20, R = 1500, KY = 111400, MAX_SIGNS = 2;
  var A = null, hooked = null, view = "", files = {}, on = {}, spots = {}, tries = {}, lastTap = 0, seen = {}, stats = { builds: 0, frames: 0, taps: 0 };
  function S() { return W.PNSeason; }
  function kx(lat) { return 111320 * Math.cos(lat * PI / 180); }
  function res(m, lat) { return 78271.517 * Math.cos(lat * PI / 180) / Math.pow(2, m.getZoom()); }   // metres per px
  function glm() { try { var b = W.BASEMAP; return b && b.isMapbox() && b.mapbox() ? b.mapbox().getMapboxMap() : null; } catch (e) { return null; } }
  function off() { var s = S(); return !s || s.off() || !s.alive(); }
  function still() { return S().reduced(); }

  /* ---------- the signs of the calendar: [items, box w, box h, widths (metres), the line for a tap; none = the card of js/seasoncard.js] ---------- */
  var BIG = [260, 200, 150, 110, 80], TWO = [420, 340, 260, 200, 150, 110];
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function spec(id, p) {
    var n = id === "advent" ? W.PNCal.adventN(p.y, p.mo, p.d) : 0, q = {
      year: [[["#" + p.y, 0, 0]], 297, 130, [445, 356, 290, 222, 167, 122, 89], L("Gott nytt år! Välkommen till ", "Happy New Year! Welcome to ") + p.y + "."],
      star: [[["zirka", 0, 0]], 130, 130, [300, 240, 190, 150, 110, 80]],
      orthojul: [[["zirka", -70, 0], ["candles", 70, 0]], 270, 130, TWO],
      knut: [[["bock", -70, 0], ["gran", 70, 0]], 270, 130, TWO],
      oldny: [[["#" + p.y, -70, 0], ["zirka", 148, 0]], 437, 130, [560, 440, 350, 270, 200, 150]],
      lunar: [[["gate", -72, 0], ["goat", 76, 0]], 300, 130, [450, 360, 280, 210, 160, 120]],
      semla: [[["semla", 0, 0]], 130, 130, BIG], heart: [[["heart", 0, 0]], 109, 98, BIG],
      easter: [[["easter", 0, 0]], 130, 130, BIG, L("Glad påsk!", "Happy Easter!")],
      maypole: [[["maypole", 0, 0]], 130, 130, BIG, L("Glad midsommar!", "Happy Midsummer!")],
      moon: [[["moon", 0, 0]], 98, 126, BIG, L("Månen tittar in på kräftskivan.", "The moon looks in on the crayfish party.")],
      pumpkin: [[["pumpkin", 0, 0]], 102, 96, BIG, L("Bu!", "Boo!")],
      advent: [[["adventstar", 0, 0]], 122, 125, BIG, [L("Första advent", "First Advent"), L("Andra advent", "Second Advent"), L("Tredje advent", "Third Advent"), L("Fjärde advent", "Fourth Advent")][n - 1] + L(". Trevlig söndag!", ". Have a nice Sunday!")],
      lucia: [[["lucia", 0, 0]], 95, 98, BIG, L("Lucia! Ljuset är på väg tillbaka.", "Lucia! The light is on its way back.")]
    }[id];
    return q && { id: id, items: q[0], box: [q[1], q[2]], widths: q[3], tap: q[4] || function () { return W.PNHoliday && W.PNHoliday.tap(id); }, burst: id === "year", cal: 1, warm: id === "lunar" };
  }
  function plan(s, view) { return W.PNCal.signs(s, s.env, view).map(function (id) { return spec(id, s.p); }).filter(Boolean).slice(0, MAX_SIGNS); }

  /* ---------- data → GeoJSON ---------- */
  function load(name) {   // one file per object, only when it is needed
    var u = name.charAt(0) === "#" ? "digits" : "obj/" + name; if (!files[u]) files[u] = W.fetch("./season/" + u + ".json").then(function (r) { if (!r.ok) throw new Error(u); return r.json(); }).catch(function (e) { delete files[u]; throw e; });
    return files[u].then(function (j) { return name.charAt(0) === "#" ? word(name.slice(1), j) : j.parts; });
  }
  function rrect(w, h, r, n) { var o = [], c = [[w / 2 - r, h / 2 - r, 0], [r - w / 2, h / 2 - r, 90], [r - w / 2, r - h / 2, 180], [w / 2 - r, r - h / 2, 270]]; c.forEach(function (q) { for (var i = 0; i <= n; i++) { var a = (q[2] + 90 * i / n) * PI / 180; o.push([q[0] + r * Math.cos(a), q[1] + r * Math.sin(a)]); } }); return o; }
  function word(txt, J) {   // the year: plate + digits + lamps + stars, from the recipe in digits.json
    var out = [], L = {}, w = -J.gap, x; J.layers.forEach(function (l) { L[l.k] = l; }); txt.split("").forEach(function (c) { w += J.digits[c].adv + J.gap; }); x = -w / 2;
    function add(l, r, c, fx) { out.push({ r: r, b: l.base, h: l.height, c: c || l.color, e: l.emissive, x: fx || 0, fg: l.floodGroundRadius, fw: l.floodWallRadius }); }
    add(L.rim, [rrect(w + 30, 130, 24, 6)]); add(L.plate, [rrect(w + 26, 126, 22, 6)]);
    txt.split("").forEach(function (ch) { ["body", "cap", "shine"].forEach(function (k) { var d = J.digits[ch][k], mv = function (q) { return [q[0] + x, q[1] - 50]; }; add(L[k], [d.outer.map(mv)].concat(d.holes.map(function (h) { return h.map(mv); }))); }); x += J.digits[ch].adv + J.gap; });
    var g = rrect(w + 28, 128, 23, 8), per = 0, i, acc = 0, n = 0; g.push(g[0]); for (i = 1; i < g.length; i++) per += Math.hypot(g[i][0] - g[i - 1][0], g[i][1] - g[i - 1][1]);
    var st = per / Math.round(per / 22.6); for (i = 1; i < g.length; i++) { var a = g[i - 1], b = g[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]); while (acc < d && n * st < per - 1) { var u = acc / d, o = []; for (var j = 0; j < 8; j++) o.push([a[0] + (b[0] - a[0]) * u + 1.8 * Math.cos(j * PI / 4), a[1] + (b[1] - a[1]) * u + 1.8 * Math.sin(j * PI / 4)]); add(L.lamp, [o], L.lamp.color[n % 3], 1 + n % 3); n++; acc += st; } acc -= d; }
    L.star.places.forEach(function (s, j) { var q = 0.16 * s[2]; add(L.star, [[[0, s[2]], [-q, q], [-s[2], 0], [-q, -q], [0, -s[2]], [q, -q], [s[2], 0], [q, q]].map(function (p) { return [p[0] + s[0], p[1] + s[1]]; })], null, 1 + j % 3); });
    return out;
  }
  // a lamp that is lit: lighter. warm = a lantern: the red one glows orange (towards white it became pink)
  function light(c, warm) { return "#" + [1, 3, 5].map(function (i, k) { var v = parseInt(c.substr(i, 2), 16), t = warm ? [255, 190, 80][k] : 255; return ("0" + Math.round(v + (t - v) * 0.55).toString(16)).slice(-2); }).join(""); }
  // places = [{ p: [lng, lat], a: degrees }], s = metres per unit. Heights are multiplied with s too
  function geo(o, places, s) {
    var f = [], id = 0;
    places.forEach(function (pl) { var X = kx(pl.p[1]); o.items.forEach(function (it, k) {
      var q = (it[3] || 1) * s, t = ((it[4] || 0) + (pl.a || 0)) * PI / 180, ca = Math.cos(t), sa = Math.sin(t), c0 = Math.cos((pl.a || 0) * PI / 180), s0 = Math.sin((pl.a || 0) * PI / 180), dx = (it[1] * c0 - it[2] * s0) * s, dy = (it[1] * s0 + it[2] * c0) * s;
      o.data[k].forEach(function (p) { f.push({ type: "Feature", id: ++id, properties: { o: o.id, x: p.x || 0, b: +(p.b * q + (o.lift || 0)).toFixed(2), h: +(p.h * q + (o.lift || 0)).toFixed(2), c: p.c, c2: p.x ? light(p.c, o.warm) : p.c, e: p.e, fg: +((p.fg || 0) * q).toFixed(1), fw: +((p.fw || 0) * q).toFixed(1) },
        geometry: { type: "Polygon", coordinates: p.r.map(function (r) { var z = r.map(function (v) { return [+(pl.p[0] + (dx + (v[0] * ca - v[1] * sa) * q) / X).toFixed(7), +(pl.p[1] + (dy + (v[0] * sa + v[1] * ca) * q) / KY).toFixed(7)]; }); z.push(z[0].slice()); return z; }) } }); });
    }); });
    return { type: "FeatureCollection", features: f };
  }

  /* ---------- where: the nearest free rectangle (20 m grid + a summed table: some ms) ---------- */
  function polys(g) { return !g ? [] : g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []; }
  function grid(feats, c) {
    var n = 2 * R / CELL, M = new Uint8Array(n * n), X = kx(c[1]);
    feats.forEach(function (f) { polys(f.geometry).forEach(function (pg) { for (var j = 0; j < n; j++) { var y = c[1] + (-R + (j + 0.5) * CELL) / KY, xs = [];
      pg.forEach(function (r) { for (var i = 1; i < r.length; i++) { var a = r[i - 1], b = r[i]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); } }); xs.sort(function (p, q) { return p - q; });
      for (var k = 0; k + 1 < xs.length; k += 2) { var i0 = Math.max(0, Math.ceil(((xs[k] - c[0]) * X + R) / CELL - 0.5)), i1 = Math.min(n - 1, Math.floor(((xs[k + 1] - c[0]) * X + R) / CELL - 0.5)); for (var q = i0; q <= i1; q++) M[j * n + q] = 1; } } }); });
    return M;
  }
  function block(M, c, pts, w, h) {   // no-go boxes round points (bars, houses, other signs): half width w, half height h (metres)
    var n = 2 * R / CELL, X = kx(c[1]); pts.forEach(function (p) { var x = (p[0] - c[0]) * X + R, y = (p[1] - c[1]) * KY + R; for (var j = Math.max(0, Math.floor((y - h) / CELL)); j <= Math.min(n - 1, Math.floor((y + h) / CELL)); j++) for (var i = Math.max(0, Math.floor((x - w) / CELL)); i <= Math.min(n - 1, Math.floor((x + w) / CELL)); i++) M[j * n + i] = 0; });
  }
  function find(M, c, w, h) {
    var n = 2 * R / CELL, N = n + 1, T = new Int32Array(N * N), i, j, best = null, a = Math.ceil(w / CELL), b = Math.ceil(h / CELL);
    for (j = 0; j < n; j++) for (i = 0; i < n; i++) T[(j + 1) * N + i + 1] = M[j * n + i] + T[j * N + i + 1] + T[(j + 1) * N + i] - T[j * N + i];
    for (j = 0; j + b <= n; j++) for (i = 0; i + a <= n; i++) { if (T[(j + b) * N + i + a] - T[j * N + i + a] - T[(j + b) * N + i] + T[j * N + i] !== a * b) continue; var x = -R + (i + a / 2) * CELL, y = -R + (j + b / 2) * CELL, d = x * x + y * y; if (!best || d < best.d) best = { d: d, x: x, y: y }; }
    return best && [c[0] + best.x / kx(c[1]), c[1] + best.y / KY];
  }
  function place(o, t) {   // t = { c, water, parks, bars, houses, taken: [{ p, w, h }] } → { p, s, on }
    var sets = o.land ? [["park", t.parks]] : [["water", t.water], ["park", t.parks]];
    for (var k = 0; k < sets.length; k++) { var M = grid(sets[k][1], t.c); block(M, t.c, t.bars, 130, 90); if (sets[k][0] === "park") block(M, t.c, t.houses, 20, 20); t.taken.forEach(function (q) { block(M, t.c, [q.p], q.w / 2 + 20, q.h / 2 + 20); });
      for (var i = 0; i < o.widths.length; i++) { var s = o.widths[i] / o.box[0], p = find(M, t.c, o.box[0] * s + 40, o.box[1] * s + 40); if (p) return { p: p, s: s, w: o.box[0] * s, h: o.box[1] * s, on: sets[k][0] }; } }
    return null;
  }
  function tiles(m, sl, want) {
    var hook = W.__PN_SEASON_TILES, L = [], fr, w;   // tests on a stub map: { water | landuse } → features (js/seasonmap.js has the same hook)
    try { if (typeof hook === "function") L = hook(sl || "water") || []; else { fr = m.style.getFragmentStyle("basemap"); w = fr._layers.water; L = fr.querySourceFeatures(w.source, { sourceLayer: sl || w.sourceLayer }); } } catch (e) {}
    return want ? L.filter(function (f) { return want.indexOf((f.properties || {}).class) >= 0; }) : L;
  }
  function bars(m) { var c = m.getCenter(), dy = R / KY, dx = R / kx(c.lat); try { return W.BARS.inBounds({ contains: function (ll) { var a = ll.lat != null ? ll.lat : ll[0], b = ll.lng != null ? ll.lng : ll[1]; return Math.abs(a - c.lat) < dy && Math.abs(b - c.lng) < dx; } }, 400).map(function (b) { return [+b.lng, +b.lat]; }); } catch (e) { return []; } }
  function houses(m) { try { return m.getSource("olnu-houses")._data.features.map(function (f) { return f.geometry.coordinates[0][0]; }); } catch (e) { return []; } }
  // the sign's place in the town in view: each town has its own, and it stays there (a few tries: the tiles may come later)
  function away(q, m) { var c = m.getCenter(); return Math.hypot((q.p[0] - c.lng) * kx(c.lat), (q.p[1] - c.lat) * KY) > 6000; }
  function spotFor(o, m) {
    var L = spots[o.id] = spots[o.id] || [], near = L.filter(function (q) { return !away(q, m); })[0], c = m.getCenter(), k = o.id + Math.round(c.lat * 20) + "," + Math.round(c.lng * 10), t, q; if (near) return near;
    if ((tries[k] || 0) > 5 || !(t = town(m))) return null; tries[k] = (tries[k] || 0) + 1; q = place(o, t); if (q) L.push(q); return q;
  }
  function town(m) {   // read the loaded tiles; only a still map at town zoom, with a bar near
    var z = m.getZoom(), b = z >= 11.5 && z <= 14.6 && !m.isMoving() ? bars(m) : []; if (!b.length) return null;
    return { c: [0, 1].map(function (i) { return b.reduce(function (a, q) { return a + q[i]; }, 0) / b.length; }), bars: b, water: tiles(m), parks: tiles(m, "landuse", ["park", "pitch", "grass"]), houses: houses(m),
      taken: Object.keys(on).filter(function (id) { return !on[id].gone; }).map(function (id) { return on[id].spot; }).filter(function (q) { return q && q.w; }) };   // a sign that sinks now leaves its place to the next one
  }

  /* ---------- draw ---------- */
  function ids(id) { return { src: "pn-o-" + id, a: "pn-o-" + id, fx: "pn-o-" + id + "-fx" }; }
  function setScale(m, id, v) { var I = ids(id); [I.a, I.fx].forEach(function (l) { try { if (m.getLayer(l)) m.setPaintProperty(l, "fill-extrusion-vertical-scale", v); } catch (e) {} }); }
  function run(o, ms, f, done) { W.cancelAnimationFrame(o.raf); var t0 = W.performance.now(); o.raf = W.requestAnimationFrame(function step(t) { var m = glm(), u = Math.min(1, Math.max(0, (t - t0) / ms)); stats.frames++; if (!m || !on[o.id]) return; f(u, m); if (u < 1) o.raf = W.requestAnimationFrame(step); else if (done) done(m); }); }
  function back(t) { var c = 1.25; t -= 1; return Math.max(0.05, 1 + (c + 1) * t * t * t + c * t * t); }
  function places(o) { if (o.many) return o.many; var p = o.spot ? o.spot.p : o.at; return [{ p: [p[0], p[1] + (o.north || 0) / KY], a: o.turn || 0 }]; }
  function size(o, m) { var s = o.spot ? o.spot.s : o.scale || 1; if (o.keepPx) s = Math.max(s, o.keepPx * res(m, o.at[1]) / (o.len || o.box[0])); return s; }   // keepPx: a car (one place)
  // a style without slots (our stub and raster styles): right under the first bar layer, so bars, names and people are above it there too
  var BARS1 = ["olnu-place", "olnu-bar-dote", "olnu-bar-dot", "olnu-bar-dotb1", "olnu-bar-dotb2", "olnu-bar-lbl", "olnu-bar-full"];
  function under(m) { try { if (m.getSlots && m.getSlots().length) return undefined; } catch (e) {} return BARS1.filter(function (l) { return m.getLayer(l); })[0]; }
  function paint(o, m) {
    var I = ids(o.id), s = size(o, m), P = places(o), fc = geo(o, P, s), w = o.box[0] * s, lat = P[0].p[1]; o.s = s;
    if (m.getSource(I.src)) { m.getSource(I.src).setData(fc); return; }
    m.addSource(I.src, { type: "geojson", data: fc, tolerance: 0, buffer: 64, maxzoom: 17 });
    var mz = o.minz || (o.keepPx ? 10 : Math.max(9, Math.min(16, Math.log(78271.517 * Math.cos(lat * PI / 180) * 22 / w) / Math.LN2)));   // from 22 px wide
    [[I.a, ["==", ["get", "x"], 0]], [I.fx, [">", ["get", "x"], 0]]].forEach(function (l, k) { m.addLayer({ id: l[0], type: "fill-extrusion", source: I.src, slot: "middle", minzoom: mz, filter: l[1], paint: { "fill-extrusion-color": ["to-color", ["get", "c"]], "fill-extrusion-base": ["get", "b"], "fill-extrusion-height": ["get", "h"], "fill-extrusion-opacity": 1,
      "fill-extrusion-emissive-strength": ["get", "e"], "fill-extrusion-vertical-scale": seen[o.id] || still() ? 1 : 0.05, "fill-extrusion-vertical-scale-transition": { duration: 0 }, "fill-extrusion-flood-light-color": "#ffb347", "fill-extrusion-flood-light-intensity": k || o.keepPx ? 0 : 0.7,
      "fill-extrusion-flood-light-ground-radius": ["get", "fg"], "fill-extrusion-flood-light-wall-radius": ["get", "fw"] } }, under(m)); });
    if (seen[o.id]) return; seen[o.id] = 1; if (still()) return;
    W.setTimeout(function () { run(o, 900, function (u, mm) { setScale(mm, o.id, back(u)); }, function () { idle(o); }); }, 400);
  }
  // blink: one of three groups is lighter. 40 s at most, then still
  function idle(o) {
    W.clearInterval(o.tw); if (still() || S().light()) return; var n = 0, ms = o.fx === "fast" ? 450 : 900, last = Math.round(40000 / ms), I = ids(o.id);
    o.tw = W.setInterval(function () { var m = glm(), end = ++n >= last; if (D.hidden && !end) return; try { if (!m || !m.getLayer(I.fx)) { W.clearInterval(o.tw); return; }
      m.setPaintProperty(I.fx, "fill-extrusion-color", end ? ["to-color", ["get", "c"]] : ["to-color", ["case", ["==", ["get", "x"], 1 + n % 3], ["get", "c2"], ["get", "c"]]]); } catch (e) {} if (end) W.clearInterval(o.tw); }, ms);
  }
  function drop(id) { var m = glm(), I = ids(id), o = on[id]; if (o) { W.cancelAnimationFrame(o.raf); W.clearInterval(o.tw); W.clearInterval(o.mv); } delete on[id]; delete seen[id]; try { [I.a, I.fx].forEach(function (l) { if (m && m.getLayer(l)) m.removeLayer(l); }); if (m && m.getSource(I.src)) m.removeSource(I.src); } catch (e) {} }

  /* ---------- the public part ---------- */
  function show(spec) {
    if (off() || (spec.noStore && S().store())) return W.Promise.resolve(false);
    var o = on[spec.id]; if (o && o.gone) { drop(spec.id); o = null; } if (o && o.sig === JSON.stringify(spec.items)) { ["at", "many", "scale", "turn", "tap"].forEach(function (k) { if (spec[k] !== undefined) o[k] = spec[k]; }); if (o.data) build(o); return W.Promise.resolve(true); }
    if (o) drop(spec.id); o = {}; Object.keys(spec).forEach(function (k) { o[k] = spec[k]; }); o.sig = JSON.stringify(spec.items); on[o.id] = o;
    return W.Promise.all(o.items.map(function (i) { return load(i[0]); })).then(function (d) { if (on[o.id] !== o) return false; o.data = d; hook(); build(o); return true; }).catch(function () { if (on[o.id] === o) delete on[o.id]; return false; });
  }
  function build(o) {
    var m = glm(); if (!m || !o.data || off()) return;
    if (o.widths) { o.spot = spotFor(o, m) || o.spot; if (!o.spot) return; }
    try { stats.builds++; paint(o, m); } catch (e) { try { console.warn("pn mapobj", o.id, e && e.message); } catch (x) {} }
  }
  function hide(id) { var o = on[id], m = glm(); if (!o || o.gone) return; o.gone = true; if (!m || still() || !m.getLayer(ids(id).a)) { drop(id); return; } run(o, 450, function (u, mm) { setScale(mm, id, Math.max(0.05, 1 - u * u)); }, function () { drop(id); }); }
  // a car drives to the next known point and looks where it goes; 10 steps in a second, then it stands still
  function move(id, to, ms) {
    var o = on[id], m = glm(); if (!o || !o.at || !m) return; var a = o.at.slice(), X = kx(a[1]), dx = (to[0] - a[0]) * X, dy = (to[1] - a[1]) * KY, d = Math.hypot(dx, dy), n = Math.max(1, Math.round((ms || 1500) / 100)), i = 0; if (d < 4) return;
    o.turn = Math.atan2(dy, dx) * 180 / PI; W.clearInterval(o.mv); if (still() || d > 3000) { o.at = to.slice(); build(o); return; }
    o.mv = W.setInterval(function () { i++; var u = i / n, e = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u); o.at = i >= n ? to.slice() : [a[0] + (to[0] - a[0]) * e, a[1] + (to[1] - a[1]) * e]; build(o); if (i >= n) W.clearInterval(o.mv); }, 100);
  }
  // THE tap router for decorations: after bars, people and places (glmap.js marks their taps with _olnuGl). One object, one text
  var DECO = "pn-ss-deco";   // the small drawn pieces of js/seasonmap.js (tree, candles, pole ...)
  function tap(e) {
    var m = glm(), q = e && e.originalEvent, L = [], p, h, o, c; if (!m || off() || (q && q._olnuGl) || Date.now() - lastTap < 3000) return;
    Object.keys(on).forEach(function (id) { var I = ids(id); L.push(I.a, I.fx); }); L = L.concat(DECO).filter(function (l) { return m.getLayer(l); }); if (!L.length) return;
    p = m.project([e.latlng.lng, e.latlng.lat]); h = m.queryRenderedFeatures([[p.x - 4, p.y - 4], [p.x + 4, p.y + 4]], { layers: L })[0]; if (!h) return;
    if (h.layer && h.layer.id === DECO) { c = m.project(h.geometry.coordinates); if (W.PNHoliday && W.PNHoliday.piece(h.properties.k, { x: c.x, y: c.y })) { lastTap = Date.now(); stats.taps++; if (q) q._olnuGl = 1; } return; }
    o = on[h.properties.o]; if (!o) return;
    lastTap = Date.now(); stats.taps++; if (q) q._olnuGl = 1; if (!still()) run(o, 420, function (u, mm) { setScale(mm, o.id, 1 - 0.16 * Math.sin(u * PI * 2) * (1 - u)); }, function () { idle(o); });
    if (o.burst && W.PNSky && W.PNSkyFx) { c = m.project(places(o)[0].p); W.PNSky.add(W.PNSkyFx.fireworks({ from: { x: c.x, y: c.y } })); }   // four small rockets (js/seasonfw.js)
    if (typeof o.tap === "function") o.tap(o); else if (o.tap && A && A.toast) A.toast(o.tap, { ms: 4000 });
  }
  // [lng, lat] of a sign, or of its item number k (js/seasoncard.js "Visa på kartan", js/seasonshow.js the star)
  function where(id, k) {
    var o = on[id], q = o && !o.gone && o.spot, i = q && k != null && o.items[k]; if (!o || o.gone) return null; if (o.many) return o.many[Math.floor(o.many.length / 2)].p; if (!q) return o.at || null;
    return i ? [q.p[0] + i[1] * q.s / kx(q.p[1]), q.p[1] + i[2] * q.s / KY] : q.p;
  }
  // the signs that stand now as boxes, [west, south, east, north, metres high]: they keep their light when the town goes dark (js/seasonfw.js, PN.fwgl.dark)
  function shine() { return Object.keys(on).filter(function (id) { return on[id].spot && !on[id].gone; }).map(function (id) { var q = on[id].spot, a = q.w / 2 / kx(q.p[1]), b = q.h / 2 / KY; return [q.p[0] - a, q.p[1] - b, q.p[0] + a, q.p[1] + b, 22 * q.s]; }); }
  function today() {   // the calendar: take away what is over, show what is on
    if (!A) return; var s = S().now(), want = off() || !s.env ? [] : plan(s, view), keep = {}; want.forEach(function (q) { keep[q.id] = 1; });
    Object.keys(on).forEach(function (id) { if (off()) drop(id); else if (on[id].cal && !keep[id]) hide(id); }); want.forEach(show); live();
  }
  // the country of the town in view (js/seasonmap.js reads it from the map): some signs stand only in some countries
  function country(c) { if (c && c !== view) { view = c; today(); } }
  // what is on right now: the mirror ball over the busiest bar (15+ people: how full a PLACE is, never how much anyone drank)
  var ballAt = 0;
  function live() {
    var m = glm(); if (off() || !m || D.hidden) return; var full = [];
    try { full = W.BARLIGHT._state().lit.filter(function (x) { return x.lv >= 3; }).sort(function (a, b) { return b.n - a.n; }); } catch (e) {}
    var b = full[0] && W.BARS && W.BARS.byId && W.BARS.byId(full[0].id), cur = on.disco;
    if (!b || m.getPitch() < 20) { if (cur) hide("disco"); return; }   // only in the tilted view: from above, ball and spots were coloured eggs on the street (review 1 Jan 2027)
    if (cur && (cur.bar === b.id || Date.now() - ballAt <= 6e5)) return;
    if (cur) drop("disco"); ballAt = Date.now(); show({ id: "disco", bar: b.id, items: [["disco", 0, 0]], box: [73, 73], scale: 1.5, fx: "fast", at: [+b.lng, +b.lat], north: 30, tap: function () { if (A.openBar) A.openBar(b); } });
  }
  function hook() {
    var m = glm(); if (!m || hooked === m) return !!m; hooked = m; var t = 0, zt = 0;
    function todo(id) { var o = on[id]; return o.data && (!m.getSource(ids(id).src) || (o.widths && o.spot && away(o.spot, m))); }   // not drawn yet, or the map is in an other town now
    m.on("idle", function () { if (!Object.keys(on).some(todo)) return; W.clearTimeout(t); t = W.setTimeout(function () { Object.keys(on).filter(todo).forEach(function (id) { build(on[id]); }); }, 250); });
    m.on("style.load", function () { W.setTimeout(function () { Object.keys(on).forEach(function (id) { build(on[id]); }); }, 600); });
    m.on("pitchend", live);
    m.on("zoomend", function () { W.clearTimeout(zt); zt = W.setTimeout(function () { Object.keys(on).forEach(function (id) { var o = on[id]; if (o.keepPx && o.data) { var s = size(o, m); if (s / o.s > 1.2 || o.s / s > 1.2) build(o); } }); }, 120); });
    return true;
  }
  W.PNMapObj = { show: show, hide: hide, move: move, country: country, where: where, shine: shine, data: load, plan: plan, stats: stats, init: function (api) { if (!S() || !api || !api.map) return; A = api; api.map.on("click", tap); S().on(today); W.setInterval(live, 30000); var n = 0, t = W.setInterval(function () { if (hook() || ++n > 120) { W.clearInterval(t); today(); } }, 500); },
    _spec: spec, _view: function () { return view; }, _place: place, _geo: geo, _on: function () { return on; }, _today: today, _live: live, _tap: tap };
  if (W.PN && W.PN.mod) W.PN.mod("PNMapObj");
})();
