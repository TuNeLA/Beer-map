/* PintsNow — MAPOBJ: every 3D object on the map (the golden year, star, goat, gate, lanterns, mirror ball ...). window.PNMapObj.
   Owner 1 Jan 2027: "Maybe have some 2027 3D things on the map". One way to draw: prisms (fill-extrusion). A picture that LIES on the
   ground reads in the flat map and in the tilted one; a STACK of slices is a real body. Data: season/obj/<name>.json (made by
   scripts/objs.py) + season/digits.json for a year. Our own shapes, no model files. Mapbox only. Every layer lies over the whole base map (also
   its names: "Tisken" was written across the year) and under every layer of ours: bars, pins, faces and their names are always above it.
   show({ id, items: [[name, dx, dy, scale, turn]], ... }) + ONE place rule:
     widths: [most, least]  a sign: the best free rectangle on water or grass near the bars of the town in view: large, near, and in the free part of the
                          screen (owner 2 Jan 2027: "what about other cities?"). The rule and its numbers: place(). Each town keeps its place
     at: [lng, lat]       a fixed point (+ north: metres to the north, so the pin of a bar does not cover it; lift: metres in the air)
     many: [{ p: [lng, lat], a: degrees }, ...]   the same object at many places (lanterns across a street)
   scale: metres per unit (signs: from the width) · keepPx: never shorter than this on the screen (cars) · tap: a text or a function
   hide(id) · move(id, [lng, lat], ms). WHICH signs are on today is the table in js/seasoncal.js; SIGNS below says what lies there.
   Motion: it grows once (0.9 s), the lamps blink 40 s, then no more repaint. Reduced motion: still. Kill switch and "Levande karta:
   av" = nothing. */
(function () {
  "use strict";
  var W = window, D = W.document, PI = Math.PI, CELL = 12, R = 1200, KY = 111400, MAX_SIGNS = 2, MINPX = 62;
  var A = null, hooked = null, view = "", files = {}, on = {}, spots = {}, tries = {}, lastTap = 0, seen = {}, stats = { builds: 0, frames: 0, taps: 0 };
  function S() { return W.PNSeason; }
  function kx(lat) { return 111320 * Math.cos(lat * PI / 180); }
  function res(m, lat) { return 78271.517 * Math.cos(lat * PI / 180) / Math.pow(2, m.getZoom()); }   // metres per px
  function glm() { try { var b = W.BASEMAP; return b && b.isMapbox() && b.mapbox() ? b.mapbox().getMapboxMap() : null; } catch (e) { return null; } }
  function off() { var s = S(); return !s || s.off() || !s.alive(); }
  function still() { return S().reduced(); }

  /* ---------- the signs of the calendar: [items, box w, box h, [largest, smallest width] in metres, the line for a tap; none = the card of js/seasoncard.js] ---------- */
  var BIG = [260, 60], TWO = [420, 85];
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function spec(id, p) {
    var n = id === "advent" ? W.PNCal.adventN(p.y, p.mo, p.d) : 0, q = {
      year: [[["#" + p.y, 0, 0]], 297, 130, [445, 62], L("Gott nytt år! Välkommen till ", "Happy New Year! Welcome to ") + p.y + "."],
      star: [[["zirka", 0, 0]], 130, 130, [300, 60]],
      orthojul: [[["zirka", -70, 0], ["candles", 70, 0]], 270, 130, TWO],
      knut: [[["bock", -70, 0], ["gran", 70, 0]], 270, 130, TWO],
      oldny: [[["#" + p.y, -70, 0], ["zirka", 148, 0]], 437, 130, [560, 110]],
      lunar: [[["gate", -72, 0], ["goat", 76, 0]], 300, 130, [450, 85]],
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
    return files[u].then(function (j) { return name.charAt(0) === "#" ? word(name.slice(1), j) : ring(j.parts); });
  }
  // The golden rim is a ring round the plate, not a gold sheet under it. Between the two tops there are 20 to 40 cm: in the town view the camera is 6 km up, the
  // chip could not say which one is higher, and parts of the plate were gold: one could not read "2027" (Göteborg, Borlänge: 2 Jan 2027)
  function ring(parts) { var a = parts[0], b = parts[1]; if (a && b && !a.b && !b.b && a.h < b.h && b.h - a.h < 1 && a.r.length === 1) { a = Object.assign({}, a, { r: [a.r[0], b.r[0]] }); return [a].concat(parts.slice(1)); } return parts; }
  function rrect(w, h, r, n) { var o = [], c = [[w / 2 - r, h / 2 - r, 0], [r - w / 2, h / 2 - r, 90], [r - w / 2, r - h / 2, 180], [w / 2 - r, r - h / 2, 270]]; c.forEach(function (q) { for (var i = 0; i <= n; i++) { var a = (q[2] + 90 * i / n) * PI / 180; o.push([q[0] + r * Math.cos(a), q[1] + r * Math.sin(a)]); } }); return o; }
  function word(txt, J) {   // the year: plate + digits + lamps + stars, from the recipe in digits.json
    var out = [], L = {}, w = -J.gap, x; J.layers.forEach(function (l) { L[l.k] = l; }); txt.split("").forEach(function (c) { w += J.digits[c].adv + J.gap; }); x = -w / 2;
    function add(l, r, c, fx) { out.push({ r: r, b: l.base, h: l.height, c: c || l.color, e: l.emissive, x: fx || 0, fg: l.floodGroundRadius, fw: l.floodWallRadius }); }
    add(L.rim, [rrect(w + 30, 130, 24, 6)]); add(L.plate, [rrect(w + 26, 126, 22, 6)]); out = ring(out);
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

  /* ---------- where ----------
     The ground round the bars as a picture of 12 m squares: 1 = free water or free grass. A summed table says at once if a rectangle is free; the best one has
     the most points: log2(width / 100 m) + 0.5 on water + 2 when one sees all of it in the free part of the screen - 0.5 outside the screen or behind the card
     "Inga pins här just nu" (it comes in each town without friends) - 0.7 when the edge of the screen cuts it - 0.4 for each bar that lies on it at this zoom (3 at most)
     - (distance to the bars / 900 m) squared. So a small sign that one sees wins against a large one that one must look for, and a lake in front of the
     town against both.
     Cost: once for each town, on a map that stands still: 3 to 60 ms for the real tiles of 22 towns. */
  var NN = 2 * R / CELL, WATER = 0.5, SEEN = 2, CUT = 0.7, HID = 0.5, FAR = 900, PIN = 0.4;
  function polys(g) { return !g ? [] : g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []; }
  function paths(g) { return !g ? [] : g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : [].concat.apply([], polys(g)); }
  function grid(feats, c, M, v) {   // the squares inside the areas get the number v
    var n = NN, X = kx(c[1]) / CELL, Y = KY / CELL, r0 = R / CELL - 0.5; M = M || new Uint8Array(n * n); v = v == null ? 1 : v;
    feats.forEach(function (f) { polys(f.geometry).forEach(function (pg) { var rows = {}, any = false;
      pg.forEach(function (r) { for (var i = 1, x0 = (r[0][0] - c[0]) * X + r0, y0 = (r[0][1] - c[1]) * Y + r0; i < r.length; i++) {
        var x1 = (r[i][0] - c[0]) * X + r0, y1 = (r[i][1] - c[1]) * Y + r0, lo = y0 < y1 ? y0 : y1, hi = y0 < y1 ? y1 : y0, j; lo = lo < 0 ? 0 : Math.ceil(lo); hi = hi > n ? n - 1 : Math.ceil(hi) - 1; if (hi > n - 1) hi = n - 1;
        for (j = lo; j <= hi; j++) { (rows[j] || (rows[j] = [])).push(x0 + (j - y0) * (x1 - x0) / (y1 - y0)); any = true; } x0 = x1; y0 = y1; } });
      if (any) Object.keys(rows).forEach(function (j) { var xs = rows[j].sort(function (p, q) { return p - q; }), k, q, i0, i1; for (k = 0; k + 1 < xs.length; k += 2) { i0 = Math.max(0, Math.ceil(xs[k])); i1 = Math.min(n - 1, Math.floor(xs[k + 1])); for (q = i0; q <= i1; q++) M[j * n + q] = v; } }); }); });
    return M;
  }
  function wipe(M, x, y, w, h) {   // no-go box: x, y = metres from the lower left corner, half width w, half height h
    var n = NN, j0 = Math.max(0, Math.floor((y - h) / CELL)), j1 = Math.min(n - 1, Math.floor((y + h) / CELL)), i0 = Math.max(0, Math.floor((x - w) / CELL)), i1 = Math.min(n - 1, Math.floor((x + w) / CELL)), i, j; for (j = j0; j <= j1; j++) for (i = i0; i <= i1; i++) M[j * n + i] = 0;
  }
  function block(M, c, pts, w, h) { var X = kx(c[1]); pts.forEach(function (p) { wipe(M, (p[0] - c[0]) * X + R, (p[1] - c[1]) * KY + R, w, h); }); }   // no-go boxes round points (bars, houses, names, other signs)
  function along(M, c, feats, w) {   // no-go along lines and edges (streets, bridges, piers): w metres to each side
    var X = kx(c[1]); feats.forEach(function (f) { paths(f.geometry).forEach(function (l) { for (var i = 1, x0 = (l[0][0] - c[0]) * X + R, y0 = (l[0][1] - c[1]) * KY + R; i < l.length; i++) {
      var x1 = (l[i][0] - c[0]) * X + R, y1 = (l[i][1] - c[1]) * KY + R, k, n; if (!(Math.max(x0, x1) < 0 || Math.min(x0, x1) > 2 * R || Math.max(y0, y1) < 0 || Math.min(y0, y1) > 2 * R)) { n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / CELL)); for (k = 0; k <= n; k++) wipe(M, x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, w, w); } x0 = x1; y0 = y1; } }); });
  }
  function hits(K, x, y, w, h) { return !!K && x + w > K[0] && x - w < K[2] && y + h > K[1] && y - h < K[3]; }
  function sum(M) { var n = NN, N = n + 1, T = new Int32Array(N * N), i, j, all; for (j = 0; j < n; j++) { all = 0; for (i = 0; i < n; i++) { all += M[j * n + i]; T[(j + 1) * N + i + 1] = all + T[j * N + i + 1]; } } return T; }
  function inBox(T, x, y, w, h) { var N = NN + 1, f = function (v) { return Math.max(0, Math.min(NN, Math.round((v + R) / CELL))); }, a = f(x - w), b = f(y - h), c = f(x + w), d = f(y + h); return T[d * N + c] - T[b * N + c] - T[d * N + a] + T[b * N + a]; }   // x, y = metres from the bars
  // V = what one sees now, metres from the bars: { box: [left, bottom, right, top] free of buttons, card: the place of the card at the bottom, edge: the whole screen, min: the smallest width of a sign on the screen (62 px) }, P = the bars as a summed table
  function find(M, o, bonus, V, best, P) {
    var n = NN, N = n + 1, T = sum(M), i, j, w = o.widths[0], B = V && V.box, K = V && V.card, E = V && V.edge, px = V && V.min || 0, m = px * slim(o);
    for (; w >= o.widths[o.widths.length - 1]; w *= 0.9) {
      var s = w / o.box[0], h = o.box[1] * s, a = Math.ceil((w + 10) / CELL), b = Math.ceil((h + 10) / CELL), top = Math.log(w / 100) / Math.LN2 + bonus, W2 = Math.max(w, m) / 2, H2 = W2 * h / w; if (best && top + SEEN <= best.sc) return best;
      for (j = 0; j + b <= n; j++) for (i = 0; i + a <= n; i++) { if (T[(j + b) * N + i + a] - T[j * N + i + a] - T[(j + b) * N + i] + T[j * N + i] !== a * b) continue;
        var x = (i + a / 2) * CELL - R, y = (j + b / 2) * CELL - R, sc = top - (x * x + y * y) / (FAR * FAR);
        if (B) sc += x - W2 > B[0] && y - H2 > B[1] && x + W2 < B[2] && y + H2 < B[3] ? (hits(K, x, y, W2, H2) ? -HID : SEEN) : hits(E, x, y, W2, H2) ? -CUT : -HID;
        if (best && sc <= best.sc) continue; if (P && px) sc -= Math.min(3, inBox(P, x, y, W2 + px * 0.32, H2 + px * 0.2)) * PIN;   // the sign of a bar is 40 x 25 px: it would lie on ours
        if (!best || sc > best.sc) best = { sc: sc, x: x, y: y, s: s, w: w, h: h }; }
    }
    return best;
  }
  // t = { c: the middle of the bars, bars, houses, names: points, water, parks: areas, roads: function → lines, bridges, piers: lines, view: V, taken: [{ p, w, h }] } → { p, s, w, h, on, sc }
  function place(o, t) {
    var b = null, q = null, c = t.c, P = null, B = new Uint8Array(NN * NN), X = kx(c[1]);
    t.bars.forEach(function (p) { var i = Math.floor(((p[0] - c[0]) * X + R) / CELL), j = Math.floor(((p[1] - c[1]) * KY + R) / CELL); if (i >= 0 && j >= 0 && i < NN && j < NN) B[j * NN + i]++; }); P = sum(B);
    function look(on, w, h, gain) {
      var M = grid(t[on === "water" ? "water" : "parks"], c), r; if (on === "park") { grid(t.water, c, M, 0); along(M, c, t.roads ? t.roads() : [], 9); block(M, c, t.houses, 20, 20); } along(M, c, (t.bridges || []).concat(t.piers || []), 9);
      block(M, c, t.bars, w, h); block(M, c, t.names || [], 110, 40); t.taken.forEach(function (x) { block(M, c, [x.p], x.w / 2 + 20, x.h / 2 + 20); }); r = find(M, o, on === "water" ? WATER : 0, t.view, b, P); if (r && (!b || r.sc > b.sc + gain)) { b = r; q = on; }
    }
    if (!o.land) look("water", 130, 90, 0); if (!b || b.sc < 3) look("park", 130, 90, 0);   // 130 x 90 m: the name of a bar stands there
    if (!b || b.sc < 2) { if (!o.land) look("water", 75, 55, 0.5); look("park", 75, 55, 0.5); }   // in the middle of a large town each park lies beside a pub: closer, when it helps much
    return b && { p: [c[0] + b.x / kx(c[1]), c[1] + b.y / KY], s: b.s, w: b.w, h: b.h, on: q, sc: b.sc };
  }
  function tiles(m, sl, want, filter) {
    var hook = W.__PN_SEASON_TILES, L = [], fr, w;   // tests on a stub map: { water | landuse } → features (js/seasonmap.js has the same hook)
    try { if (typeof hook === "function") L = hook(sl || "water") || []; else { fr = m.style.getFragmentStyle("basemap"); w = fr._layers.water; L = fr.querySourceFeatures(w.source, filter ? { sourceLayer: sl, filter: filter } : { sourceLayer: sl || w.sourceLayer }); } } catch (e) {}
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
  function minPx() { try { return A.map.getContainer().clientWidth > 900 ? 84 : MINPX; } catch (e) { return MINPX; } }   // the smallest width of a sign on the screen; a computer is looked at from further away
  function slim(o) { return o.box[1] > 0.8 * o.box[0] ? 0.8 : 1; }   // a round sign is as high as it is wide: 50 px are enough
  function nobody() { try { var b = A.map.getBounds(), q = W.PN.s, at = function (p) { return p && isFinite(p.lat) && isFinite(p.lng) && b.contains([+p.lat, +p.lng]); }; return !(q.beers || []).concat(q.checkins || []).some(at); } catch (e) { return false; } }   // then the card of js/mapempty.js comes
  // what one sees now, metres from the point c: the free part of the screen (no top bar, no button, no dock), the place of the card at the bottom, and the
  // smallest width of a sign. In the tilted view the narrow near edge counts
  function seenNow(m, c) {
    try {
      var map = A.map.getContainer(), pad = W.PN.glhit.uiPad(map) || {}, o = map.getBoundingClientRect(), X = kx(c[1]), chip = D.getElementById("pn-ikv2"), q = chip && chip.getBoundingClientRect(), mid = o.width / 2;
      var t = Math.max(pad.top || 0, q && q.height ? q.bottom - o.top : 0) + 8, b = o.height - (pad.bottom || 0) - 30, l = (pad.left || 0) + 8, r = o.width - (pad.right || 0) - 8, cw = Math.min(210, mid), low = o.height - (parseFloat(D.documentElement.style.getPropertyValue("--pn-ban-b")) || (pad.bottom || 0) + 68);   // 30: the hat of a feast day and "Annat" stand over the dock · low = the foot of the card (js/pnds.js sets it)
      var box = function (x0, y0, x1, y1) { var P = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(function (k) { var g = m.unproject(k); return [(g.lng - c[0]) * X, (g.lat - c[1]) * KY]; }); return [Math.max(P[0][0], P[2][0]), Math.max(P[2][1], P[3][1]), Math.min(P[1][0], P[3][0]), Math.min(P[0][1], P[1][1])]; };
      return b - t < 60 ? null : { box: box(l, t, r, b), card: nobody() ? box(mid - cw, low - 146, mid + cw, low + 4) : null, edge: box(0, 0, o.width, o.height), min: minPx() * res(m, c[1]) };
    } catch (e) { return null; }
  }
  var STREET = ["motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "street", "street_limited", "major_rail", "minor_rail"];
  function town(m) {   // read the loaded tiles; only a still map at town zoom, with a bar near (abroad, where we know no bar: with the name of a town near)
    var z = m.getZoom(), ok = z >= 11.5 && z <= 14.6 && !m.isMoving(), b = ok ? bars(m) : [], g = m.getCenter(), names = ok ? tiles(m, "place_label").filter(function (f) { return f.geometry.type === "Point"; }) : [], c;
    if (b.length) c = [0, 1].map(function (i) { return b.reduce(function (a, q) { return a + q[i]; }, 0) / b.length; });
    else if (names.some(function (f) { var q = f.geometry.coordinates; return /^(city|town)$/.test(f.properties.type) && Math.hypot((q[0] - g.lng) * kx(g.lat), (q[1] - g.lat) * KY) < 2500; })) c = [g.lng, g.lat];
    return c ? { c: c, bars: b, water: tiles(m), parks: tiles(m, "landuse", ["park", "pitch", "grass"]), roads: function () { return tiles(m, "road", null, ["match", ["get", "class"], STREET, true, false]); }, bridges: tiles(m, "road", null, ["==", ["get", "structure"], "bridge"]), piers: tiles(m, "structure", ["land"]), houses: houses(m), view: seenNow(m, c),
      names: names.map(function (f) { return f.geometry.coordinates; }), taken: Object.keys(on).filter(function (id) { return !on[id].gone; }).map(function (id) { return on[id].spot; }).filter(function (q) { return q && q.w; }) } : null;   // a sign that sinks now leaves its place to the next one
  }

  /* ---------- draw ---------- */
  function ids(id) { return { src: "pn-o-" + id, a: "pn-o-" + id, fx: "pn-o-" + id + "-fx" }; }
  function setScale(m, id, v) { var I = ids(id); [I.a, I.fx].forEach(function (l) { try { if (m.getLayer(l)) m.setPaintProperty(l, "fill-extrusion-vertical-scale", v); } catch (e) {} }); }
  function run(o, ms, f, done) { W.cancelAnimationFrame(o.raf); var t0 = W.performance.now(); o.raf = W.requestAnimationFrame(function step(t) { var m = glm(), u = Math.min(1, Math.max(0, (t - t0) / ms)); stats.frames++; if (!m || !on[o.id]) return; f(u, m); if (u < 1) o.raf = W.requestAnimationFrame(step); else if (done) done(m); }); }
  function back(t) { var c = 1.25; t -= 1; return Math.max(0.25, 1 + (c + 1) * t * t * t + c * t * t); }
  function places(o) { if (o.many) return o.many; var p = o.spot ? o.spot.p : o.at; return [{ p: [p[0], p[1] + (o.north || 0) / KY], a: o.turn || 0 }]; }
  // keepPx: a car (one place). A sign is never smaller than minPx() on the screen: a small park in the middle of Malmö gave a "2027" of 23 px at the first zoom.
  // So it is a pin in the town view, and it gets its real size when one comes near
  function size(o, m) { var s = o.spot ? o.spot.s : o.scale || 1; if (o.spot) s = Math.max(s, minPx() * slim(o) * res(m, o.spot.p[1]) / o.box[0]); if (o.keepPx) s = Math.max(s, o.keepPx * res(m, o.at[1]) / (o.len || o.box[0])); return s; }
  // right under our own lowest layer that lies over the base map. The dark of a firework night comes under the signs (js/fwgl.js dark)
  var LOW = ["olnu-clouds", "olnu-heat", "pn-light-halo-a", "pn-light-halo-b", "pn-ss-glow", "pn-ss-wire", "pn-ss-bulb-bloom", "olnu-place", "olnu-bar-dote", "olnu-bar-dot", "olnu-bar-lbl", "olnu-bar-full"];
  // (the library draws and places the names of the base map after the LAST 3D shape of all: so the empty pictures of hush() stand after every shape of ours)
  function under(m, flat) { var k = flat ? [] : Object.keys(on).map(function (id) { return "pn-o-" + id + "-k"; }); return k.concat(LOW).filter(function (l) { return m.getLayer(l); })[0]; }
  // The map draws the names of lakes and streets over every 3D shape ("Tisken" was written across the year). An empty picture as large as the sign, one layer
  // under our bars, pushes them away: the map leaves out a name that would touch it, as it does under our bars
  function hush(o, m, at, w) {
    var id = "pn-o-" + o.id + "-k", h = Math.max(8, Math.round(64 * o.box[1] / o.box[0])), img = "pn-blank-" + h, k = w / (78271.517 * Math.cos(at[1] * PI / 180) / 256) / 64, z = ["interpolate", ["exponential", 2], ["zoom"], 8, k, 20, k * 4096], data = { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: at } };
    if (!o.spot || !m.hasImage) return; if (!m.hasImage(img)) m.addImage(img, { width: 64, height: h, data: new Uint8Array(256 * h) });
    if (m.getLayer(id)) { m.getSource(id).setData(data); m.setLayoutProperty(id, "icon-size", z); return; }
    m.addSource(id, { type: "geojson", data: data, maxzoom: 14 }); m.addLayer({ id: id, type: "symbol", source: id, minzoom: 11, layout: { "icon-image": img, "icon-size": z, "icon-allow-overlap": true, "icon-ignore-placement": false, "icon-padding": 2, "icon-rotation-alignment": "viewport", "icon-pitch-alignment": "viewport" }, paint: { "icon-opacity": 0 } }, under(m, true));
  }
  function paint(o, m) {
    var I = ids(o.id), s = size(o, m), P = places(o), fc = geo(o, P, s), w = o.box[0] * s, lat = P[0].p[1]; o.s = s; o.built = W.performance.now();
    if (m.getSource(I.src)) { m.getSource(I.src).setData(fc); quiet(); return; }
    m.addSource(I.src, { type: "geojson", data: fc, tolerance: 0, buffer: 64, maxzoom: 17 });
    var mz = o.minz || (o.keepPx ? 10 : Math.max(9, Math.min(o.spot ? 12.2 : 16, Math.log(78271.517 * Math.cos(lat * PI / 180) * 22 / (o.box[0] * (o.spot ? o.spot.s : s))) / Math.LN2)));   // from 22 px wide
    // it comes once: in the tilted view it grows out of the water, in the flat view (where nobody sees a height) it gets light. At a twentieth of its height the
    // gold rim, the plate and the digits fought for the same pixels: a golden brick (Umeå, 2 Jan 2027)
    var old = seen[o.id] || still(), tall = !!m.getPitch && m.getPitch() > 15;
    [[I.a, ["==", ["get", "x"], 0]], [I.fx, [">", ["get", "x"], 0]]].forEach(function (l, k) { m.addLayer({ id: l[0], type: "fill-extrusion", source: I.src, minzoom: mz, filter: l[1], paint: { "fill-extrusion-color": ["to-color", ["get", "c"]], "fill-extrusion-base": ["get", "b"], "fill-extrusion-height": ["get", "h"], "fill-extrusion-opacity": old || tall ? 1 : 0, "fill-extrusion-opacity-transition": { duration: 500 },
      "fill-extrusion-emissive-strength": ["get", "e"], "fill-extrusion-vertical-scale": old || !tall ? 1 : 0.25, "fill-extrusion-vertical-scale-transition": { duration: 0 }, "fill-extrusion-flood-light-color": "#ffb347", "fill-extrusion-flood-light-intensity": k || o.keepPx ? 0 : 0.7,
      "fill-extrusion-flood-light-ground-radius": ["get", "fg"], "fill-extrusion-flood-light-wall-radius": ["get", "fw"] } }, under(m)); });
    quiet(); if (seen[o.id]) return; seen[o.id] = 1; if (still()) return;
    function quiet() { try { hush(o, m, P[0].p, w); } catch (e) {} }
    W.setTimeout(function () { var mm = glm(); if (!mm || on[o.id] !== o) return; if (tall) run(o, 900, function (u, q) { setScale(q, o.id, back(u)); }, function () { idle(o); }); else { [I.a, I.fx].forEach(function (l) { try { mm.setPaintProperty(l, "fill-extrusion-opacity", 1); } catch (e) {} }); W.setTimeout(function () { idle(o); }, 600); } }, 400);
  }
  // blink: one of three groups is lighter. 40 s at most, then still
  function idle(o) {
    W.clearInterval(o.tw); if (still() || S().light() || W.PNSkyFx && W.PNSkyFx.dim && W.PNSkyFx.dim()) return; var n = 0, ms = o.fx === "fast" ? 450 : 900, last = Math.round(40000 / ms), I = ids(o.id);
    o.tw = W.setInterval(function () { var m = glm(), end = ++n >= last; if (D.hidden && !end) return; try { if (!m || !m.getLayer(I.fx)) { W.clearInterval(o.tw); return; }
      m.setPaintProperty(I.fx, "fill-extrusion-color", end ? ["to-color", ["get", "c"]] : ["to-color", ["case", ["==", ["get", "x"], 1 + n % 3], ["get", "c2"], ["get", "c"]]]); } catch (e) {} if (end) W.clearInterval(o.tw); }, ms);
  }
  function drop(id) { var m = glm(), I = ids(id), o = on[id]; if (o) { W.cancelAnimationFrame(o.raf); W.clearInterval(o.tw); W.clearInterval(o.mv); } delete on[id]; delete seen[id]; try { [I.a, I.fx, I.a + "-k"].forEach(function (l) { if (m && m.getLayer(l)) m.removeLayer(l); }); [I.src, I.a + "-k"].forEach(function (q) { if (m && m.getSource(q)) m.removeSource(q); }); } catch (e) {} }

  /* ---------- the public part ---------- */
  function show(spec) {
    if (off() || (spec.noStore && S().store())) return W.Promise.resolve(false);
    var o = on[spec.id]; if (o && o.gone) { drop(spec.id); o = null; } if (o && o.sig === JSON.stringify(spec.items)) { ["at", "many", "scale", "turn", "tap"].forEach(function (k) { if (spec[k] !== undefined) o[k] = spec[k]; }); if (o.data) build(o); return W.Promise.resolve(true); }
    if (o) drop(spec.id); o = {}; Object.keys(spec).forEach(function (k) { o[k] = spec[k]; }); o.sig = JSON.stringify(spec.items); on[o.id] = o;
    return W.Promise.all(o.items.map(function (i) { return load(i[0]); })).then(function (d) { if (on[o.id] !== o) return false; o.data = d; hook(); build(o); return true; }).catch(function () { if (on[o.id] === o) delete on[o.id]; return false; });
  }
  function build(o) {
    var m = glm(), q; if (!m || !o.data || off()) return;
    // An other town in view and no place for the sign here (too near, no water and no park): it stays in the old town, as it is. Before, the old place was sent
    // to the map again: the map drew, was "idle", and asked again, 4 times a second without end (battery; hunt-map3d-3, 2 Jan 2027)
    if (o.widths) { q = spotFor(o, m); if (!q && o.spot && m.getSource(ids(o.id).src)) return; o.spot = q || o.spot; if (!o.spot) return; }
    try { stats.builds++; paint(o, m); } catch (e) { try { console.warn("pn mapobj", o.id, e && e.message); } catch (x) {} }
  }
  function hide(id) { var o = on[id], m = glm(); if (!o || o.gone) return; o.gone = true; if (!m || still() || !m.getLayer(ids(id).a)) { drop(id); return; } run(o, 450, function (u, mm) { setScale(mm, id, Math.max(0.05, 1 - u * u)); }, function () { drop(id); }); }
  // a car drives to the next known point and looks where it goes; 10 steps in a second, then it stands still
  function move(id, to, ms) {
    var o = on[id], m = glm(); if (!o || !o.at || !m) return; var a = o.at.slice(), X = kx(a[1]), dx = (to[0] - a[0]) * X, dy = (to[1] - a[1]) * KY, d = Math.hypot(dx, dy), n = Math.max(1, Math.round((ms || 1500) / 100)), i = 0; if (d < 4) return;
    o.turn = Math.atan2(dy, dx) * 180 / PI; W.clearInterval(o.mv); if (still() || d > 3000) { o.at = to.slice(); build(o); return; }
    o.mv = W.setInterval(function () { i++; var u = i / n, e = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u); o.at = i >= n ? to.slice() : [a[0] + (to[0] - a[0]) * e, a[1] + (to[1] - a[1]) * e]; build(o); if (i >= n) W.clearInterval(o.mv); }, 100);
  }
  function hop(o) { if (!still()) run(o, 420, function (u, m) { setScale(m, o.id, 1 - 0.16 * Math.sin(u * PI * 2) * (1 - u)); }, function () { idle(o); }); }   // one small jump, then its lamps blink again
  function cheer() { Object.keys(on).forEach(function (id) { if (on[id].spot && on[id].data && !on[id].gone) hop(on[id]); }); }   // a firework show begins (js/seasonfw.js): the golden year starts it
  // THE tap router for decorations: after bars, people and places (glmap.js marks their taps with _olnuGl). One object, one text
  var DECO = "pn-ss-deco";   // the small drawn pieces of js/seasonmap.js (tree, candles, pole ...)
  function tap(e) {
    var m = glm(), q = e && e.originalEvent, L = [], p, h, o, c; if (!m || off() || (q && q._olnuGl) || Date.now() - lastTap < 3000) return;
    Object.keys(on).forEach(function (id) { var I = ids(id); L.push(I.a, I.fx); }); L = L.concat(DECO).filter(function (l) { return m.getLayer(l); }); if (!L.length) return;
    p = m.project([e.latlng.lng, e.latlng.lat]); h = m.queryRenderedFeatures([[p.x - 4, p.y - 4], [p.x + 4, p.y + 4]], { layers: L })[0]; if (!h) return;
    if (h.layer && h.layer.id === DECO) { c = m.project(h.geometry.coordinates); if (W.PNHoliday && W.PNHoliday.piece(h.properties.k, { x: c.x, y: c.y })) { lastTap = Date.now(); stats.taps++; if (q) q._olnuGl = 1; } return; }
    o = on[h.properties.o]; if (!o) return;
    lastTap = Date.now(); stats.taps++; if (q) q._olnuGl = 1; hop(o);
    if (o.burst && W.PNSky && W.PNSkyFx) { c = m.project(places(o)[0].p); W.PNSky.add(W.PNSkyFx.fireworks({ from: { x: c.x, y: c.y } })); }   // four small rockets (js/seasonfw.js)
    if (typeof o.tap === "function") o.tap(o); else if (o.tap && A && A.toast) A.toast(o.tap, { ms: 4000 });
  }
  // [lng, lat] of a sign, or of its item number k (js/seasoncard.js "Visa på kartan", js/seasonshow.js the star)
  function where(id, k) {
    if (id === "lanterns") return W.STRINGS3D ? W.STRINGS3D.where() : null;   // they hang on the wires between the houses (js/strings3d.js)
    var o = on[id], q = o && !o.gone && o.spot, i = q && k != null && o.items[k]; if (!o || o.gone) return null; if (o.many) return o.many[Math.floor(o.many.length / 2)].p; if (!q) return o.at || null;
    return i ? [q.p[0] + i[1] * q.s / kx(q.p[1]), q.p[1] + i[2] * q.s / KY] : q.p;
  }
  function signs() { return Object.keys(on).filter(function (id) { return on[id].spot && !on[id].gone; }).map(function (id) { return on[id].spot.p; }); }   // where the signs stand now (js/seasonfw.js: the dark of a show starts there)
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
    // what has a smallest size on the screen grows and shrinks with the zoom: ten times a second while it moves, and once at the end
    function fit(by, wait) { var t = W.performance.now(); Object.keys(on).forEach(function (id) { var o = on[id]; if (!o.data || !o.s || o.gone || (o.widths ? !o.spot : !o.keepPx) || t - (o.built || 0) < wait) return; var s = size(o, m); if (s / o.s > by || o.s / s > by) build(o); }); }
    m.on("zoom", function () { fit(1.08, 100); });
    m.on("zoomend", function () { W.clearTimeout(zt); zt = W.setTimeout(function () { fit(1.02, 0); }, 120); });
    return true;
  }
  W.PNMapObj = { show: show, hide: hide, move: move, country: country, where: where, signs: signs, cheer: cheer, data: load, plan: plan, stats: stats, init: function (api) { if (!S() || !api || !api.map) return; A = api; api.map.on("click", tap); S().on(today); W.setInterval(live, 30000); var n = 0, t = W.setInterval(function () { if (hook() || ++n > 120) { W.clearInterval(t); today(); } }, 500); },
    _spec: spec, _view: function () { return view; }, _place: place, _seen: seenNow, _geo: geo, _on: function () { return on; }, _today: today, _live: live, _tap: tap };
  if (W.PN && W.PN.mod) W.PN.mod("PNMapObj");
})();
