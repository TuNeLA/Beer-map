/* PintsNow — MAPOBJ: every 3D object on the map (the year sign, star, goat, lanterns, disco ball, taxi ...). window.PNMapObj.
   One way to draw: prisms (fill-extrusion). A picture that LIES on the ground reads in the flat map and in the tilted one; a
   STACK of slices is a real body. Data: season/obj/<name>.json (made by scripts/objs.py) + season/digits.json for text.
   No art from others, no model files. Mapbox only. Every layer sits in slot "middle": bars, pins and faces are always above.
   show({ id, items: [[name, dx, dy, scale, turn]], ... }) + ONE place rule:
     widths: [m, ...]     a sign: the nearest free rectangle on water, then in a park (never on houses, 60 m from every bar)
     at: [lng, lat]       a fixed point (+ north: metres to the north, so the pin of a bar does not cover it; lift: metres in the air)
     many: [{ p: [lng, lat], a: degrees }, ...]   the same object at many places (lanterns across a street)
   scale: metres per unit (signs: from the width) · keepPx: never shorter than this on the screen (cars) · tap: [sv, en] or a function
   hide(id) · move(id, [lng, lat], ms) · plan() = what the calendar shows now. Kill switch and "Levande karta: av" = nothing. */
(function () {
  "use strict";
  var W = window, D = W.document, PI = Math.PI, CELL = 20, R = 1500, KY = 111400, MAX_SIGNS = 2;
  var A = null, hooked = null, files = {}, on = {}, spots = {}, lastTap = 0, seen = {}, stats = { builds: 0, frames: 0, taps: 0 };
  function S() { return W.PNSeason; }
  function kx(lat) { return 111320 * Math.cos(lat * PI / 180); }
  function res(m, lat) { return 78271.517 * Math.cos(lat * PI / 180) / Math.pow(2, m.getZoom()); }   // metres per px
  function glm() { try { var b = W.BASEMAP; return b && b.isMapbox() && b.mapbox() ? b.mapbox().getMapboxMap() : null; } catch (e) { return null; } }
  function off() { var s = S(); return !s || s.off() || !s.alive(); }
  function still() { return S().reduced(); }

  /* ---------- the calendar: first match = the sign of today (a second one only with `also`) ---------- */
  function easter(y) {   // → day number of March (28 = 28 March, 35 = 4 April)
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 19 * l) / 433);
    return Math.floor((h + l - 7 * m + 90) / 25) === 3 ? (h + l - 7 * m + 33 * 3 + 19) % 32 : 31 + (h + l - 7 * m + 33 * 4 + 19) % 32;
  }
  function doy(y, mo, d) { return Math.round((Date.UTC(y, mo - 1, d) - Date.UTC(y, 0, 1)) / 864e5) + 1; }
  var LUNAR = { 2027: [2, 6, "goat"] };   // add a year only together with its animal
  function plan(p) {   // p = PNSeason.now().p { y, mo, d, h } → [spec]
    var k = p.mo * 100 + p.d, n = doy(p.y, p.mo, p.d), E = doy(p.y, 3, 1) - 1 + easter(p.y), lu = LUNAR[p.y], L = lu ? doy(p.y, lu[0], lu[1]) : -99, out = [], big = [260, 200, 150, 110, 80], eve = p.h >= 16;
    function sign(id, items, w, h, widths, sv, en) { out.push({ id: id, items: items, box: [w, h], widths: widths, tap: [sv, en], burst: id === "year" }); }
    if (k >= 101 && k <= 103) sign("year", [["#" + p.y, 0, 0]], 297, 130, [445, 356, 290, 222, 167, 122, 89], "Gott nytt år! Välkommen till " + p.y + ".", "Happy New Year! Welcome to " + p.y + ".");
    if ((k === 106 && eve) || k === 107) sign("orthojul", [["zirka", -70, 0], ["candles", 70, 0]], 270, 130, [420, 340, 260, 200, 150, 110], "God jul till alla som firar i dag!", "Merry Christmas to everyone who celebrates today!");
    if ((k === 113 && eve) || k === 114) sign("oldny", [["#" + p.y, -70, 0], ["zirka", 148, 0]], 437, 130, [560, 440, 350, 270, 200, 150], "Gott nytt år en gång till! Nu firas det gamla nyåret.", "Happy New Year once more! Today is the Old New Year.");
    if ((n === L - 1 && eve) || (n >= L && n <= L + 2)) sign("lunar", [["gate", -72, 0], [lu[2], 76, 0]], 300, 130, [450, 360, 280, 210, 160, 120], "Gott nytt månår! Getens år börjar.", "Happy Lunar New Year! The year of the goat begins.");
    if (n === E - 47) sign("semla", [["semla", 0, 0]], 130, 130, big, "Fettisdag! Dagens semla är serverad.", "Shrove Tuesday: the day of the semla bun.");
    if (k === 214) sign("heart", [["heart", 0, 0]], 109, 98, big, "Glad alla hjärtans dag!", "Happy Valentine's Day!");
    if (n >= E - 3 && n <= E + 1) sign("easter", [["easter", 0, 0]], 130, 130, big, "Glad påsk!", "Happy Easter!");
    if ((k === 430 && p.h >= 18) || (k === 501 && p.h < 1)) out.push({ id: "fire", items: [["fire", 0, 0]], box: [16, 16], widths: [60, 48, 36], land: true, tap: ["Valborgsbrasan brinner. Håll avstånd!", "The Valborg fire burns. Keep your distance!"] });
    if (p.mo === 6 && S()._midsummerEve && (p.d === S()._midsummerEve(p.y) || p.d === S()._midsummerEve(p.y) + 1)) sign("maypole", [["maypole", 0, 0]], 130, 130, big, "Glad midsommar!", "Happy Midsummer!");
    if (p.mo === 8 && p.d >= 7 && new Date(Date.UTC(p.y, 7, p.d)).getUTCDay() === 6) sign("moon", [["moon", 0, 0]], 98, 126, big, "Månen tittar in på kräftskivan.", "The moon looks in on the crayfish party.");
    if (k >= 1029 && k <= 1031) sign("pumpkin", [["pumpkin", 0, 0]], 102, 96, big, "Bu!", "Boo!");
    if (S()._adventN && S()._adventN(p.y, p.mo, p.d) && new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay() === 0 && k !== 1213) { var a = S()._adventN(p.y, p.mo, p.d); sign("advent", [["adventstar", 0, 0]], 122, 125, big, ["Första", "Andra", "Tredje", "Fjärde"][a - 1] + " advent. Trevlig söndag!", "Advent Sunday " + a + ". Have a nice day!"); }
    if (k === 1213) sign("lucia", [["lucia", 0, 0]], 95, 98, big, "Lucia! Ljuset är på väg tillbaka.", "Lucia! The light is on its way back.");
    return out;
  }
  function lanterns(p) { var lu = LUNAR[p.y]; if (!lu) return false; var n = doy(p.y, p.mo, p.d), L = doy(p.y, lu[0], lu[1]); return n >= L - 1 && n <= L + 14; }   // to the Lantern Festival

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
  function light(c) { return "#" + [1, 3, 5].map(function (i) { var v = parseInt(c.substr(i, 2), 16); return ("0" + Math.round(v + (255 - v) * 0.55).toString(16)).slice(-2); }).join(""); }
  // places = [{ p: [lng, lat], a: degrees }], s = metres per unit. Heights are multiplied with s too
  function geo(o, places, s) {
    var f = [], id = 0;
    places.forEach(function (pl) { var X = kx(pl.p[1]); o.items.forEach(function (it, k) {
      var q = (it[3] || 1) * s, t = ((it[4] || 0) + (pl.a || 0)) * PI / 180, ca = Math.cos(t), sa = Math.sin(t), c0 = Math.cos((pl.a || 0) * PI / 180), s0 = Math.sin((pl.a || 0) * PI / 180), dx = (it[1] * c0 - it[2] * s0) * s, dy = (it[1] * s0 + it[2] * c0) * s;
      o.data[k].forEach(function (p) { f.push({ type: "Feature", id: ++id, properties: { o: o.id, x: p.x || 0, b: +(p.b * q + (o.lift || 0)).toFixed(2), h: +(p.h * q + (o.lift || 0)).toFixed(2), c: p.c, c2: p.x ? light(p.c) : p.c, e: p.e, fg: +((p.fg || 0) * q).toFixed(1), fw: +((p.fw || 0) * q).toFixed(1) },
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
    for (var k = 0; k < sets.length; k++) { var M = grid(sets[k][1], t.c); block(M, t.c, t.bars, 60, 60); if (sets[k][0] === "park") block(M, t.c, t.houses, 20, 20); t.taken.forEach(function (q) { block(M, t.c, [q.p], q.w / 2 + 20, q.h / 2 + 20); });
      for (var i = 0; i < o.widths.length; i++) { var s = o.widths[i] / o.box[0], p = find(M, t.c, o.box[0] * s + 40, o.box[1] * s + 40); if (p) return { p: p, s: s, w: o.box[0] * s, h: o.box[1] * s, on: sets[k][0] }; } }
    return null;
  }
  function tiles(m, sl, want) { try { var fr = m.style.getFragmentStyle("basemap"), w = fr._layers.water; return fr.querySourceFeatures(w.source, { sourceLayer: sl || w.sourceLayer }).filter(function (f) { return !want || want.indexOf((f.properties || {}).class) >= 0; }); } catch (e) { return []; } }
  function bars(m) { var c = m.getCenter(), dy = R / KY, dx = R / kx(c.lat); try { return W.BARS.inBounds({ contains: function (ll) { var a = ll.lat != null ? ll.lat : ll[0], b = ll.lng != null ? ll.lng : ll[1]; return Math.abs(a - c.lat) < dy && Math.abs(b - c.lng) < dx; } }, 400).map(function (b) { return [+b.lng, +b.lat]; }); } catch (e) { return []; } }
  function houses(m) { try { return m.getSource("olnu-houses")._data.features.map(function (f) { return f.geometry.coordinates[0][0]; }); } catch (e) { return []; } }
  function town(m) {   // read the loaded tiles; only a still map at town zoom, with a bar near
    var z = m.getZoom(), b = z >= 11.5 && z <= 14.6 && !m.isMoving() ? bars(m) : []; if (!b.length) return null;
    return { c: [0, 1].map(function (i) { return b.reduce(function (a, q) { return a + q[i]; }, 0) / b.length; }), bars: b, water: tiles(m), parks: tiles(m, "landuse", ["park", "pitch", "grass"]), houses: houses(m),
      taken: Object.keys(on).map(function (id) { return on[id].spot; }).filter(function (q) { return q && q.w; }) };
  }

  /* ---------- draw ---------- */
  function ids(id) { return { src: "pn-o-" + id, a: "pn-o-" + id, fx: "pn-o-" + id + "-fx" }; }
  function setScale(m, id, v) { var I = ids(id); [I.a, I.fx].forEach(function (l) { try { if (m.getLayer(l)) m.setPaintProperty(l, "fill-extrusion-vertical-scale", v); } catch (e) {} }); }
  function run(o, ms, f, done) { W.cancelAnimationFrame(o.raf); var t0 = W.performance.now(); o.raf = W.requestAnimationFrame(function step(t) { var m = glm(), u = Math.min(1, Math.max(0, (t - t0) / ms)); stats.frames++; if (!m || !on[o.id]) return; f(u, m); if (u < 1) o.raf = W.requestAnimationFrame(step); else if (done) done(m); }); }
  function back(t) { var c = 1.25; t -= 1; return Math.max(0.05, 1 + (c + 1) * t * t * t + c * t * t); }
  function places(o) { if (o.many) return o.many; var p = o.spot ? o.spot.p : o.at; return [{ p: [p[0], p[1] + (o.north || 0) / KY], a: o.turn || 0 }]; }
  function size(o, m) { var s = o.spot ? o.spot.s : o.scale || 1; if (o.keepPx) s = Math.max(s, o.keepPx * res(m, o.at[1]) / (o.len || o.box[0])); return s; }
  function paint(o, m) {
    var I = ids(o.id), s = size(o, m), P = places(o), fc = geo(o, P, s), w = o.box[0] * s, lat = P[0].p[1]; o.s = s;
    if (m.getSource(I.src)) { m.getSource(I.src).setData(fc); return; }
    m.addSource(I.src, { type: "geojson", data: fc, tolerance: 0, buffer: 64, maxzoom: 17 });
    var mz = o.keepPx ? 10 : Math.max(9, Math.min(16, Math.log(78271.517 * Math.cos(lat * PI / 180) * 22 / w) / Math.LN2));   // from 22 px wide
    [[I.a, ["==", ["get", "x"], 0]], [I.fx, [">", ["get", "x"], 0]]].forEach(function (l, k) { m.addLayer({ id: l[0], type: "fill-extrusion", source: I.src, slot: "middle", minzoom: mz, filter: l[1], paint: { "fill-extrusion-color": ["to-color", ["get", "c"]], "fill-extrusion-base": ["get", "b"], "fill-extrusion-height": ["get", "h"], "fill-extrusion-opacity": 1,
      "fill-extrusion-emissive-strength": ["get", "e"], "fill-extrusion-vertical-scale": seen[o.id] || still() ? 1 : 0.05, "fill-extrusion-vertical-scale-transition": { duration: 0 }, "fill-extrusion-flood-light-color": "#ffb347", "fill-extrusion-flood-light-intensity": k || o.keepPx ? 0 : 0.7,
      "fill-extrusion-flood-light-ground-radius": ["get", "fg"], "fill-extrusion-flood-light-wall-radius": ["get", "fw"] } }); });
    if (seen[o.id]) return; seen[o.id] = 1; if (still()) return;
    W.setTimeout(function () { run(o, 900, function (u, mm) { setScale(mm, o.id, back(u)); }, function () { idle(o); }); }, 400);
  }
  // blink: one of three groups is lighter. breathe: the lights and flames go up and down a little. 40 s at most, then still
  function idle(o) {
    W.clearInterval(o.tw); if (still() || S().light()) return; var n = 0, fire = o.fx === "breathe", ms = fire ? 120 : o.fx === "fast" ? 450 : 900, last = Math.round((fire ? 8000 : 40000) / ms), I = ids(o.id);
    o.tw = W.setInterval(function () { var m = glm(), end = ++n >= last; if (D.hidden && !end) return; try { if (!m || !m.getLayer(I.fx)) { W.clearInterval(o.tw); return; }
      if (fire) m.setPaintProperty(I.fx, "fill-extrusion-vertical-scale", end ? 1 : +(1 + 0.05 * Math.sin(n * 1.9) + 0.03 * Math.sin(n * 0.7)).toFixed(3));
      else m.setPaintProperty(I.fx, "fill-extrusion-color", end ? ["to-color", ["get", "c"]] : ["to-color", ["case", ["==", ["get", "x"], 1 + n % 3], ["get", "c2"], ["get", "c"]]]); } catch (e) {} if (end) W.clearInterval(o.tw); }, ms);
  }
  function drop(id) { var m = glm(), I = ids(id), o = on[id]; if (o) { W.cancelAnimationFrame(o.raf); W.clearInterval(o.tw); W.clearInterval(o.mv); } delete on[id]; delete seen[id]; try { [I.a, I.fx].forEach(function (l) { if (m && m.getLayer(l)) m.removeLayer(l); }); if (m && m.getSource(I.src)) m.removeSource(I.src); } catch (e) {} }

  /* ---------- the public part ---------- */
  function show(spec) {
    if (off() || (spec.noStore && S().store())) return W.Promise.resolve(false);
    var o = on[spec.id]; if (o && o.sig === JSON.stringify(spec.items)) { ["at", "many", "turn", "tap"].forEach(function (k) { if (spec[k] !== undefined) o[k] = spec[k]; }); if (o.data) build(o); return W.Promise.resolve(true); }
    if (o) drop(spec.id); o = {}; Object.keys(spec).forEach(function (k) { o[k] = spec[k]; }); o.sig = JSON.stringify(spec.items); on[o.id] = o;
    return W.Promise.all(o.items.map(function (i) { return load(i[0]); })).then(function (d) { if (on[o.id] !== o) return false; o.data = d; hook(); build(o); return true; }).catch(function () { if (on[o.id] === o) delete on[o.id]; return false; });
  }
  function build(o) {
    var m = glm(); if (!m || !o.data || off()) return;
    if (o.widths && !o.spot) { o.spot = spots[o.id] || null; if (!o.spot) { var t = town(m); o.spot = t && place(o, t); if (!o.spot) return; spots[o.id] = o.spot; } }
    try { stats.builds++; paint(o, m); } catch (e) { try { console.warn("pn mapobj", o.id, e && e.message); } catch (x) {} }
  }
  function hide(id) { var o = on[id], m = glm(); if (!o) return; if (!m || still() || !m.getLayer(ids(id).a)) { drop(id); return; } run(o, 450, function (u, mm) { setScale(mm, id, Math.max(0.05, 1 - u * u)); }, function () { drop(id); }); }
  // a car drives to the next known point and looks where it goes; 10 steps in a second, then it stands still
  function move(id, to, ms) {
    var o = on[id], m = glm(); if (!o || !o.at || !m) return; var a = o.at.slice(), X = kx(a[1]), dx = (to[0] - a[0]) * X, dy = (to[1] - a[1]) * KY, d = Math.hypot(dx, dy), n = Math.max(1, Math.round((ms || 1500) / 100)), i = 0; if (d < 4) return;
    o.turn = Math.atan2(dy, dx) * 180 / PI; W.clearInterval(o.mv); if (still() || d > 3000) { o.at = to.slice(); build(o); return; }
    o.mv = W.setInterval(function () { i++; var u = i / n, e = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u); o.at = i >= n ? to.slice() : [a[0] + (to[0] - a[0]) * e, a[1] + (to[1] - a[1]) * e]; build(o); if (i >= n) W.clearInterval(o.mv); }, 100);
  }
  function tap(e) {   // after the bar router (glmap.js sets _olnuGl). One object, one text
    var m = glm(), q = e && e.originalEvent; if (!m || (q && q._olnuGl) || Date.now() - lastTap < 3000) return; var L = []; Object.keys(on).forEach(function (id) { var I = ids(id); [I.a, I.fx].forEach(function (l) { if (m.getLayer(l)) L.push(l); }); }); if (!L.length) return;
    var p = m.project([e.latlng.lng, e.latlng.lat]), h = m.queryRenderedFeatures([[p.x - 4, p.y - 4], [p.x + 4, p.y + 4]], { layers: L })[0], o = h && on[h.properties.o]; if (!o) return;
    lastTap = Date.now(); stats.taps++; if (q) q._olnuGl = 1; if (!still()) run(o, 420, function (u, mm) { setScale(mm, o.id, 1 - 0.16 * Math.sin(u * PI * 2) * (1 - u)); }, function () { idle(o); });
    if (o.burst && W.PNSky && W.PNSkyFx) { var c = m.project(places(o)[0].p); W.PNSky.add(W.PNSkyFx.fireworks({ from: { x: c.x, y: c.y } })); }   // four small rockets (js/seasonfw.js)
    if (typeof o.tap === "function") o.tap(o); else if (o.tap && A && A.toast) A.toast(o.tap[W.I18N && W.I18N.lang === "en" ? 1 : 0], { ms: 4000 });
  }
  function today() {   // the calendar: take away what is over, show what is on
    if (!A) return; var want = off() ? [] : plan(S().now().p || S()._parts(S().clock())).slice(0, MAX_SIGNS), keep = {}; want.forEach(function (s) { keep[s.id] = 1; s.cal = 1; if (s.id === "fire") s.fx = "breathe"; });
    Object.keys(on).forEach(function (id) { if (off()) drop(id); else if (on[id].cal && !keep[id]) hide(id); }); want.forEach(show); live();
  }
  // what is on right now: the mirror ball over the busiest bar (15+ people: how full a PLACE is, never how much anyone drank) and the lanterns
  var ballAt = 0;
  function live() {
    var m = glm(); if (off() || !m || D.hidden) return; var full = [], p = S().now().p || S()._parts(S().clock());
    try { full = W.BARLIGHT._state().lit.filter(function (x) { return x.lv >= 3; }).sort(function (a, b) { return b.n - a.n; }); } catch (e) {}
    var b = full[0] && W.BARS && W.BARS.byId && W.BARS.byId(full[0].id), cur = on.disco;
    if (!b) { if (cur) hide("disco"); } else if (!cur || (cur.bar !== b.id && Date.now() - ballAt > 6e5)) { if (cur) drop("disco"); ballAt = Date.now(); show({ id: "disco", bar: b.id, items: [["disco", 0, 0]], box: [73, 73], scale: 1, fx: "fast", at: [+b.lng, +b.lat], north: 30, tap: function () { if (A.openBar) A.openBar(b); } }); }
    if (!lanterns(p)) { if (on.lanterns) hide("lanterns"); } else if (!on.lanterns) { var q = street(); if (q && q.length) show({ id: "lanterns", items: [["lanterns", 0, 0]], box: [23, 7], scale: 1, many: q, tap: ["Lyktorna lyser till lyktfesten den 20 februari.", "The lanterns shine until the Lantern Festival on 20 February."] }); }
  }
  function street() {   // every 30 m along the shopping street that js/seasonmap.js found, 22 m from every bar
    try { var Q = W.PNSeasonMap, T = Q.town(); return T && T.st ? Q.walk(T.st.ls, 30, 720).filter(function (q) { return T.bars.every(function (x) { return Math.hypot((x[0] - q.p[0]) * kx(q.p[1]), (x[1] - q.p[1]) * KY) >= 22; }); }).map(function (q) { return { p: q.p, a: Math.atan2(q.dy, q.dx) * 180 / PI + 90 }; }) : null; } catch (e) { return null; }
  }
  function hook() {
    var m = glm(); if (!m || hooked === m) return !!m; hooked = m; var t = 0, zt = 0;
    m.on("idle", function () { if (!Object.keys(on).some(function (id) { return on[id].data && !m.getSource(ids(id).src); })) return; W.clearTimeout(t); t = W.setTimeout(function () { Object.keys(on).forEach(function (id) { if (!m.getSource(ids(id).src)) build(on[id]); }); }, 250); });
    m.on("style.load", function () { W.setTimeout(function () { Object.keys(on).forEach(function (id) { build(on[id]); }); }, 600); });
    m.on("zoomend", function () { W.clearTimeout(zt); zt = W.setTimeout(function () { Object.keys(on).forEach(function (id) { var o = on[id]; if (o.keepPx && o.data) { var s = size(o, m); if (s / o.s > 1.2 || o.s / s > 1.2) build(o); } }); }, 120); });
    return true;
  }
  W.PNMapObj = { show: show, hide: hide, move: move, plan: plan, lanterns: lanterns, stats: stats, init: function (api) { if (!S() || !api || !api.map) return; A = api; api.map.on("click", tap); S().on(today); W.setInterval(live, 30000); var n = 0, t = W.setInterval(function () { if (hook() || ++n > 120) { W.clearInterval(t); today(); } }, 500); },
    _easter: easter, _place: place, _geo: geo, _on: function () { return on; }, _today: today, _live: live, _tap: tap };
  if (W.PN && W.PN.mod) W.PN.mod("PNMapObj");
})();
