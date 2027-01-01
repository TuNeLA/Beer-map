/* Öl Nu — 🏙️ MAP3D: real 3D houses and 3D-lit bars on the Mapbox map styles (CONTRACT "KARTSTIL 4 · 3D hus").
   window.MAP3D, in app.js mods() after BARLIT / ARENAPIN: init, onPoll. No RPC, no new buttons. Klassisk + the free
   (MapLibre) styles are NOT touched: there barlit.js / arenapin.js still draw the 2D lit outlines and glows.
   On a Mapbox style (BASEMAP.isMapbox()) this module adds its own sources + fill-extrusion layers to the Mapbox GL map
   (the one map object basemap.js owns; re-added after every setStyle) and sets html[data-bm3d], which hides the 2D
   barlit / arenaglow panes (not while the ✏️ BAREA editor is open):
   - Houses: docs/buildings3d tiles (scripts/town-buildings.mjs: every OSM + Microsoft footprint of a town, height from
     OSM height / levels / type, else from the area). Mapbox has almost no buildings in small Swedish towns (Ludvika:
     none), so these make the town look full in 3D. Fade in from zoom 13.5 (Leaflet; Mapbox's own from 14).
     Plus the SEPARATE Lantmäteriet set (buildings3d/lm-*, scripts/lm-buildings.mjs, CC BY 4.0) when index.json has lmix:
     own files + own tile LRU, drawn in the same layer; never merged on disk (licences). Clean solids: parts that share a
     wall are ONE solid, never a house in a house (scripts/lm-merge.mjs, owner 1 Jan 2027).
     Who draws a house: where the Lantmäteriet set is loaded (lmHere) ALL its houses are drawn and Mapbox's own fade away.
     Elsewhere our OSM houses only fill gaps: a house whose centre lies in a Mapbox 3D house is left out. Not on Satellit.
     Near the middle of the view js/houses3d.js draws the Lantmäteriet solids with real roofs and windows; this file's plain
     blocks are for the rest, for the far zooms and for phones that cannot make roofs.
   - Bars (calm, owner 2026-10-22: "missing buildings added, but not yellow; only the bar part yellow"): the bar's house
     (docs/buildings tiles, same data as barlit.js) in the NORMAL house colour, ≥ 8 m, unless Mapbox's own 3D house
     contains the bar point (then that one is the house; a neighbour never counts). Only the bar's part glows as a roof
     slab: a drawn ✏️ area, else the house strip along the wall nearest the point (≈ 18 × 14 m, clipped to the house), or
     the whole house when it is ≤ 300 m². Point > 15 m from its house = only a soft ground glow (olnu-bars-glow).
     State from BARLIT (same ids as the markers): quiet amber, 1–4 people brighter, ≥ 5 orange-red, a friend / you green.
     Places (restaurants) only while someone is there. No pulse in 3D. The 2D barlit pane never shows on Mapbox styles.
   - Mapbox's own building under an arena on match days gets select (icy blue, colorBuildingSelect).
   - Arenas with a match ≤ 7 days away (ARENAPIN._matches): the outline (arenas.json) extruded 14 m, 🏒 icy blue /
     ⚽ grass green, brighter on match day / live. The 🏟️ chip stays (arenapin.js).
   - Tap a lit house = the bar's sheet (BARLIT.open) / the arena sheet (ARENAPIN.open).
   - Mapbox's own 3D buildings show from zoom 14 (were 16): basemap.js lowers the import's building layers. */
(function () {
  "use strict";
  var U = window.U;
  var HOUSE_Z = 13.5, MAX_TILES = 14, MAX_BTILES = 12, BAR_MIN_H = 8, CAP = 1.4, ARENA_H = 14;
  var A = null, map = null, on = false, gm = null, hookedMap = null;
  var hix = null, hixP = null, htiles = {}, horder = [];      // docs/buildings3d (OSM + Microsoft, ODbL)
  var lix = null, lixP = null, ltiles = {}, lorder = [];      // docs/buildings3d/lm-* (Lantmäteriet, CC BY 4.0): own files, own LRU of MAX_TILES
  var bix = null, bixP = null, btiles = {}, border = [];      // docs/buildings (bar houses)
  var dirtyH = true, dirtyB = true, mbHasBar = {}, mbStates = [], arenaSig = "", mbSig = "", mbGrid = null, idleT = 0;

  var HOUSE = { "mb-dusk": "#5f5a84", "mb-day": "#e6e1ec", "mb-dawn": "#d9cad9", "mb-night": "#454f6d", "mb-faded": "#e5e1d9",
    "mb-mono": "#d2d2d2", "mb-streets": "#e4dfd7", "mb-outdoors": "#e1ddd0", "mb-light": "#e6e6e6", "mb-dark": "#4b4b4b",
    "mb-navday": "#e3e1dc", "mb-navnight": "#34425c" };
  var DARKISH = { "mb-dusk": 1, "mb-night": 1, "mb-dark": 1, "mb-navnight": 1, "mb-sat": 1 };
  var ST_COL = ["match", ["get", "st"], "h", "#ff6a2b", "l", "#ffbf3a", "f", "#3ee07a", "#ffa726"];
  var ARENA_COL = ["match", ["get", "sp"], "fotboll", "#5ee27a", "#8fd8ff"];

  function bm() { return window.BASEMAP; }
  function glMap() { try { var b = bm(); return b && b.isMapbox() && b.mapbox() ? b.mapbox().getMapboxMap() : null; } catch (e) { return null; } }
  function cur() { try { return bm().current(); } catch (e) { return ""; } }
  function isStd(m) { try { return !!(m.style && m.style.getFragmentStyle && m.style.getFragmentStyle("basemap")); } catch (e) { return false; } }
  function canon(id) { try { return window.BARS && window.BARS.canonId ? window.BARS.canonId(id) : String(id); } catch (e) { return String(id); } }
  function barOf(id) { try { return window.BARS && window.BARS.byId(id); } catch (e) { return null; } }

  /* ---------- geometry helpers ---------- */
  var RAD = Math.PI / 180;
  function ringArea(r) {
    var lat = r[0][1], kx = 111320 * Math.cos(lat * RAD), ky = 110540, a = 0;
    for (var i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] * kx) * (r[i][1] * ky) - (r[i][0] * kx) * (r[j][1] * ky);
    return Math.abs(a / 2);
  }
  function inRing(p, r) {
    var c = false;
    for (var i = 0, j = r.length - 1; i < r.length; j = i++) {
      if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
    }
    return c;
  }
  function centre(r) { var x = 0, y = 0, n = Math.max(1, r.length - 1); for (var i = 0; i < n; i++) { x += r[i][0]; y += r[i][1]; } return [x / n, y / n]; }
  function outer(g) { return !g ? [] : g.type === "Polygon" ? [g.coordinates[0]] : g.type === "MultiPolygon" ? g.coordinates.map(function (p) { return p[0]; }) : []; }
  function bbox(rings) { var b = [180, 90, -180, -90]; rings.forEach(function (r) { r.forEach(function (p) { if (p[0] < b[0]) b[0] = p[0]; if (p[1] < b[1]) b[1] = p[1]; if (p[0] > b[2]) b[2] = p[0]; if (p[1] > b[3]) b[3] = p[1]; }); }); return b; }
  function byArea(m2) { return m2 < 30 ? 3 : m2 < 80 ? 4 : m2 < 200 ? 6 : m2 < 600 ? 8 : m2 < 2000 ? 10 : m2 < 6000 ? 12 : 14; }

  // lmbuild: the Lantmäteriet index (scripts/lm-buildings.mjs) carries lm: the licence (CC BY 4.0) needs this credit on the map
  function lmCredit(ix) {
    var b = window.BASEMAP; if (!ix || !ix.lm || !b || !b.setExtraAttribution) return false;
    b.setExtraAttribution('Byggnader: &copy; <a href="https://www.lantmateriet.se" target="_blank" rel="noopener">Lantm&auml;teriet</a> ' +
      '(Byggnad Nedladdning, vektor; bearbetad; höjder: Naturvårdsverket NMD), <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>', "lm");
    return true;
  }
  // lmbuild: index.json (OSM set) names the Lantmäteriet index ("lm-index.json"); only a plain file name in the same folder
  function lmIndexUrl(ix) { var f = ix && ix.lmix; return typeof f === "string" && /^[a-z0-9-]+\.json$/.test(f) ? "./buildings3d/" + f : null; }
  /* ---------- tiles (two lazy sets, same idea as barlit.js) ---------- */
  function loadIx(url, set) {
    return fetch(url, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (ix) { if (!ix || !ix.t || !Array.isArray(ix.d)) throw 0; set(ix); return ix; })
      .catch(function () { var e = { d: [0.05, 0.1], t: {}, none: true }; set(e); return e; });
  }
  // no network for a moment: ask again (5 s, 10 s ... 60 s) and not "no houses for this visit"
  var agT = 0, agN = 0;
  function again() { clearTimeout(agT); agT = setTimeout(function () { if (on) update(); }, Math.min(60000, 5000 * ++agN)); }
  function keysFor(ix) {
    var b = map.getBounds().pad(0.2), D = ix.d, out = [], c = map.getCenter();
    var y0 = Math.floor(b.getSouth() / D[0]), y1 = Math.floor(b.getNorth() / D[0]), x0 = Math.floor(b.getWest() / D[1]), x1 = Math.floor(b.getEast() / D[1]);
    if ((y1 - y0 + 1) * (x1 - x0 + 1) > 40) return out;
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) if (ix.t[y + "_" + x]) out.push({ k: y + "_" + x, d: Math.abs((y + 0.5) * D[0] - c.lat) + Math.abs((x + 0.5) * D[1] - c.lng) / 2 });
    out.sort(function (a, b) { return a.d - b.d; });
    return out.map(function (o) { return o.k; });
  }
  function pull(ix, dir, store, order, max, onDone) {
    var keys = keysFor(ix), n = 0;
    keys.forEach(function (k) {
      var i = order.indexOf(k); if (i >= 0) order.splice(i, 1); order.push(k);
      if (store[k] || n++ >= 6) return;
      store[k] = { state: "loading", fc: null };
      fetch("./" + dir + k + ".json").then(function (r) { if (!r.ok) throw 0; return r.json(); })
        .then(function (fc) { if (store[k]) { store[k].state = "done"; store[k].fc = fc; agN = 0; onDone(); } })
        .catch(function () { delete store[k]; again(); });
    });
    var dropped = false;
    while (order.length > max) {
      var drop = null; for (var j = 0; j < order.length; j++) if (keys.indexOf(order[j]) < 0) { drop = order[j]; break; }
      if (!drop) break;
      order.splice(order.indexOf(drop), 1); delete store[drop]; dropped = true;
    }
    if (dropped) onDone();
  }
  function update() {
    if (!on || !map) return;
    if (map.getZoom() < HOUSE_Z - 0.3) return;
    (hixP || (hixP = loadIx("./buildings3d/index.json", function (x) { hix = x; }))).then(function () {
      if (hix.none) { hixP = null; return again(); }
      pull(hix, "buildings3d/", htiles, horder, MAX_TILES, function () { dirtyH = true; soon(); });
      var lu = lmIndexUrl(hix); if (!lu) return;   // lmbuild: the Lantmäteriet set, only when the OSM index points to it
      (lixP || (lixP = loadIx(lu, function (x) { lix = x; lmCredit(x); }))).then(function () {
        if (lix.none) { lixP = null; return again(); }
        pull(lix, "buildings3d/lm-", ltiles, lorder, MAX_TILES, function () { lmOf = {}; dirtyH = dirtyB = true; soon(); });
      });
    });
    (bixP || (bixP = loadIx("./buildings/index.json", function (x) { bix = x; }))).then(function () {
      if (bix.none) { bixP = null; return again(); }
      pull(bix, "buildings/", btiles, border, MAX_BTILES, function () { dirtyB = true; soon(); });
    });
  }

  /* ---------- build the GeoJSON ---------- */
  function stOf(id) {
    var s = {}; try { s = (window.BARLIT && window.BARLIT._state && window.BARLIT._state()) || {}; } catch (e) {}
    var x = s[id]; if (!x) return "q";
    return x.friend ? "f" : x.n >= 5 ? "h" : x.n > 0 ? "l" : "q";
  }
  function people(id) { try { var s = window.BARLIT._state()[id]; return !!(s && s.n); } catch (e) { return false; } }
  function manualRing(id) {
    try {
      var a = window.BAREA && window.BAREA.areaFor ? window.BAREA.areaFor(id) : null;
      if (!a || !a.ll || a.ll.length < 3) return null;
      var r = a.ll.map(function (p) { return Array.isArray(p) ? [p[1], p[0]] : [p.lng, p.lat]; });
      r.push(r[0].slice()); return r;
    } catch (e) { return null; }
  }
  // calm (owner 2026-10-22): "missing buildings added, but not yellow — like the other Mapbox buildings, only the bar part
  // yellow". A bar house that Mapbox lacks is drawn in the normal house colour. Only the bar's own part glows: a drawn ✏️
  // area, else a strip of the house along the wall nearest the bar point (≈ 18 m × 14 m, clipped to the house), or the
  // whole house when it is small. The slab sits on that roof. Bar point > NEAR_M from its house = only a ground glow.
  // Mapbox's own house replaces ours only when it CONTAINS the bar point (never a neighbour); no Mapbox highlight for bars.
  var NEAR_M = 15, WHOLE_MAX_M2 = 300, STRIP_W = 9, STRIP_D = 14, PART_MIN_M2 = 25;
  var barHouses = [];   // [{ id, rings (the bar's house), bb, h }] — plain houses under them are left out (no doubles)
  var hAdj = {};        // bar id -> height of the plain house (docs/buildings3d) it replaces (when taller)
  var mbH = {};         // bar id -> height of Mapbox's own 3D house that contains the bar point (onIdle)
  var cands = [];       // bars / arenas (for the Mapbox house check)
  function mDist(pt, rings, edge) {   // metres from [lng, lat] to the nearest edge of the rings (0 = inside, unless edge)
    var kx = 111320 * Math.cos(pt[1] * RAD), ky = 110540, best = Infinity;
    for (var q = 0; q < rings.length; q++) {
      var r = rings[q]; if (!edge && inRing(pt, r)) return 0;
      for (var i = 0; i + 1 < r.length; i++) {
        var ax = (r[i][0] - pt[0]) * kx, ay = (r[i][1] - pt[1]) * ky, bx = (r[i + 1][0] - pt[0]) * kx, by = (r[i + 1][1] - pt[1]) * ky;
        var dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
        var d = Math.sqrt(Math.pow(ax + t * dx, 2) + Math.pow(ay + t * dy, 2)); if (d < best) best = d;
      }
    }
    return best;
  }
  // The bar's part: the house ring clipped (Sutherland–Hodgman, convex clip) to a rectangle on the wall nearest the point.
  function strip(pt, ring) {
    var kx = 111320 * Math.cos(pt[1] * RAD), ky = 110540;
    var R = ring.map(function (q) { return [(q[0] - pt[0]) * kx, (q[1] - pt[1]) * ky]; });
    var best = null;
    for (var i = 0; i + 1 < R.length; i++) {
      var A = R[i], B = R[i + 1], dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy; if (l2 < 1) continue;
      var t = Math.max(0, Math.min(1, -(A[0] * dx + A[1] * dy) / l2)), px = A[0] + t * dx, py = A[1] + t * dy, d = Math.sqrt(px * px + py * py);
      if (!best || d < best.d) best = { d: d, p: [px, py], u: [dx / Math.sqrt(l2), dy / Math.sqrt(l2)] };
    }
    if (!best) return null;
    var u = best.u, n = [-u[1], u[0]], p0 = best.p;
    var test = [p0[0] + n[0] * 1.5, p0[1] + n[1] * 1.5];
    if (!inRing(test, R)) n = [-n[0], -n[1]];   // inward normal
    var C = [[p0[0] - u[0] * STRIP_W, p0[1] - u[1] * STRIP_W], [p0[0] + u[0] * STRIP_W, p0[1] + u[1] * STRIP_W]];
    C.push([C[1][0] + n[0] * STRIP_D, C[1][1] + n[1] * STRIP_D], [C[0][0] + n[0] * STRIP_D, C[0][1] + n[1] * STRIP_D]);
    if (((C[1][0] - C[0][0]) * (C[2][1] - C[0][1]) - (C[1][1] - C[0][1]) * (C[2][0] - C[0][0])) < 0) C.reverse();   // CCW
    var out = R.slice(0, R.length - 1);
    for (var e = 0; e < 4 && out.length; e++) {
      var a = C[e], b = C[(e + 1) % 4], inp = out; out = [];
      var side = function (q) { return (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) >= 0; };
      var cut = function (P, Q) {
        var x1 = P[0], y1 = P[1], x2 = Q[0], y2 = Q[1], x3 = a[0], y3 = a[1], x4 = b[0], y4 = b[1];
        var den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4); if (!den) return P;
        var tt = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den; return [x1 + tt * (x2 - x1), y1 + tt * (y2 - y1)];
      };
      for (var j = 0; j < inp.length; j++) {
        var P = inp[j], Q = inp[(j + 1) % inp.length], ip = side(P), iq = side(Q);
        if (ip) { out.push(P); if (!iq) out.push(cut(P, Q)); } else if (iq) out.push(cut(P, Q));
      }
    }
    if (out.length < 3) return null;
    var ll = out.map(function (q) { return [pt[0] + q[0] / kx, pt[1] + q[1] / ky]; }); ll.push(ll[0].slice());
    return ringArea(ll) >= PART_MIN_M2 ? { type: "Polygon", coordinates: [ll] } : null;
  }
  // The Lantmäteriet solid of a bar: the one that holds the point, else the nearest within NEAR_M. null = no data here.
  var lmOf = {}, lmBars = [];   // bar id -> solid (until a tile comes or goes); [{ f, pts }] = the solids that hold a bar now
  function lmAt(id, pt) {
    if (id in lmOf) return lmOf[id];
    var kx = 111320 * Math.cos(pt[1] * RAD), px = NEAR_M / kx, py = NEAR_M / 110540, best = null, bd = NEAR_M + 0.01;
    Object.keys(ltiles).forEach(function (k) {
      var t = ltiles[k]; if (t.state !== "done" || !t.fc || bd === 0) return;
      (t.fc.features || []).forEach(function (f) {
        var g = f.geometry && f.geometry.coordinates; if (!g || !g[0] || bd === 0) return;
        var b = f._b || (f._b = bbox([g[0]])); if (pt[0] < b[0] - px || pt[0] > b[2] + px || pt[1] < b[1] - py || pt[1] > b[3] + py) return;
        var d = mDist(pt, [g[0]]); if (d < bd) { bd = d; best = f; }
      });
    });
    return (lmOf[id] = best);
  }
  function lmRoof(f) { var p = f.properties; return Math.round((window.HOUSES3D ? window.HOUSES3D.barH(p.h, p.r) : p.h) * 10) / 10; }
  function buildBars() {
    var feats = [], seen = {}; barHouses = []; cands = []; lmBars = [];
    Object.keys(btiles).forEach(function (k) {
      var t = btiles[k]; if (t.state !== "done" || !t.fc) return;
      var fs = t.fc.features || [], outl = fs.filter(function (f) { return f.properties && f.properties.bldg && Array.isArray(f.properties.of); });
      fs.forEach(function (f) {
        var p = f.properties || {}; if (!p.bar_id || !f.geometry) return;
        var ids = [p.bar_id].concat(Array.isArray(p.also) ? p.also : []), id = null;
        ids.forEach(function (x) { var c = canon(x), b = barOf(c); if (!id && b && !(b.place && !people(c))) id = c; });
        if (!id || seen[id]) return;
        seen[id] = 1;
        var bo = barOf(id); if (!bo) return;
        var st = stOf(id), man = manualRing(id), house = f.geometry, pt = [bo.lng, bo.lat];
        if (p.lit === "part" || man) {
          var o = outl.filter(function (q) { return q.properties.of.some(function (x) { return canon(x) === id || ids.indexOf(x) >= 0; }); })[0];
          if (o) house = o.geometry;
        }
        var lm = lmAt(id, pt), hr = lm ? [lm.geometry.coordinates[0]] : outer(house); if (!hr.length) return;
        var m2 = hr.reduce(function (s, r) { return s + ringArea(r); }, 0);
        var h = lm ? lmRoof(lm) : Math.max(BAR_MIN_H, Math.min(byArea(m2), 14), hAdj[id] || 0);
        if (lm) lmBars.push({ f: lm, pt: pt });   // its house is the Lantmäteriet solid (buildHouses draws it): no second outline
        // the house itself, in the normal colour — unless Mapbox's own 3D house contains the bar point
        else if (!mbH[id]) {
          barHouses.push({ id: id, rings: hr, bb: bbox(hr), h: h });
          feats.push({ type: "Feature", properties: { k: "house", id: id, st: st, h: h }, geometry: house });
        }
        var roof = lm ? h : mbH[id] || h, part = null;
        if (man) part = { type: "Polygon", coordinates: [man] };
        else if (mDist(pt, hr) <= NEAR_M) {
          var ring = hr.slice().sort(function (x, y) { return mDist(pt, [x]) - mDist(pt, [y]); })[0];
          part = ringArea(ring) <= WHOLE_MAX_M2 && mDist(pt, [ring]) === 0 ? { type: "Polygon", coordinates: [ring] } : strip(pt, ring);
        }
        cands.push({ id: id, lat: bo.lat, lng: bo.lng, c: part ? centre(outer(part)[0]) : pt });   // c: a point on the bar's part
        if (part) feats.push({ type: "Feature", properties: { k: "cap", id: id, st: st, b: roof, h: roof + CAP }, geometry: part });
        else feats.push({ type: "Feature", properties: { k: "glow", id: id, st: st }, geometry: { type: "Point", coordinates: pt } });
      });
    });
    // ds44 (owner: "I don't like the circle"): no ground glow next to a lit building part (another entry of the same place)
    var caps = feats.filter(function (f) { return f.properties.k === "cap"; }).map(function (f) { return centre(outer(f.geometry)[0]); });
    feats = feats.filter(function (f) {
      if (f.properties.k !== "glow") return true;
      var q = f.geometry.coordinates;
      return !caps.some(function (c) { return Math.hypot((q[0] - c[0]) * 111320 * Math.cos(q[1] * RAD), (q[1] - c[1]) * 110540) < 30; });
    });
    // arenas with a match this week
    var mm = {}, now = Date.now(); try { mm = (window.ARENAPIN && window.ARENAPIN._matches && window.ARENAPIN._matches()) || {}; } catch (e) {}
    var sigs = [];
    Object.keys(mm).forEach(function (aid) {
      var x = mm[aid], a = x.arena, m0 = x.matches[0]; if (!a || !a.g || !a.g.length) return;
      cands.push({ id: aid, lat: a.lat, lng: a.lng, c: centre(a.g[0]), arena: true }); if (mbHasBar[aid]) return;
      var st = "week"; try { st = window.ARENAPIN._state(m0, now); } catch (e) {}
      var lvl = st === "live" ? "live" : st === "week" ? "week" : "day";
      var rings = a.g.map(function (r) { return r; }), lmA = lmAt(aid, centre(a.g[0])), ah = lmA ? Math.max(ARENA_H, lmA.properties.h + 1) : ARENA_H;   // never inside the hall
      barHouses.push({ id: aid, rings: rings, bb: bbox(rings), h: ah });
      feats.push({ type: "Feature", properties: { k: "arena", id: aid, sp: m0.sport === "fotboll" ? "fotboll" : "hockey", lv: lvl, h: ah },
        geometry: { type: "Polygon", coordinates: rings } });
      sigs.push(aid + lvl);
    });
    arenaSig = sigs.join(",");
    return { type: "FeatureCollection", features: feats };
  }
  // Every house is drawn by exactly one: hidden here = drawn as the bar's house / the arena, or by Mapbox (coveredByMb).
  // Where Mapbox's houses are faded away (mbHid) nothing may be left out for them (bug of 1 Jan 2027: those houses were gone).
  function buildHouses() {
    var feats = [], adj = {}, lmf = [], barPts = [];
    lmBars.forEach(function (x) { var q = barPts.filter(function (y) { return y.f === x.f; })[0]; if (q) q.pts.push(x.pt); else barPts.push({ f: x.f, pts: [x.pt] }); });
    [htiles, ltiles].forEach(function (store) { var lm = store === ltiles; Object.keys(store).forEach(function (k) {   // both sets feed one source (files stay separate)
      var t = store[k]; if (t.state !== "done" || !t.fc) return;
      (t.fc.features || []).forEach(function (f) {
        var r = f.geometry && f.geometry.coordinates && f.geometry.coordinates[0]; if (!r) return;
        var c = centre(r), hide = (!mbHid && coveredByMb(c)) || (lm && !!window.LANDMARKS3D && window.LANDMARKS3D.owns(c));   // js/landmarks3d.js draws this one
        for (var i = 0; !hide && i < barHouses.length; i++) {
          var bh = barHouses[i], b = bh.bb;
          if (c[0] < b[0] || c[0] > b[2] || c[1] < b[1] || c[1] > b[3]) continue;
          if (bh.rings.some(function (rr) { return inRing(c, rr); })) {
            hide = true;
            var h = f.properties && f.properties.h;   // the bar house takes the real height when it is taller
            if (h > bh.h && h > (adj[bh.id] || 0)) adj[bh.id] = Math.min(h, 40);
            break;
          }
        }
        if (hide) return;
        var bar = lm && barPts.length ? barPts.filter(function (y) { return y.f === f; })[0] : null;
        if (bar) f = { type: "Feature", geometry: f.geometry, properties: Object.assign({}, f.properties, { h: lmRoof(f) }) };   // the lit slab lies on a flat roof
        feats.push(f); if (lm && f.properties.r) lmf.push({ f: bar ? bar.f : f, pts: bar ? bar.pts : null });
      });
    }); });
    var changed = JSON.stringify(adj) !== JSON.stringify(hAdj); hAdj = adj; lmList = lmf; lmKey++;
    return { fc: { type: "FeatureCollection", features: feats }, changed: changed };
  }
  /* ---------- roofs (js/houses3d.js): the Lantmäteriet solids near the middle of the view ---------- */
  var lmList = [], lmKey = 0, roofsOn = false;
  function houseCol() { var id = cur(), c = HOUSE[id] || "#9a96b0", H = window.HOUSES3D; return H && H.tint ? H.tint(c, !!DARKISH[id]) : c; }   // with snow on the ground: snow on the roofs
  var colNow = "";
  function roofs(m) {
    if (m.style && m.style._loaded === false) return;   // the style is being changed: nothing to add to (an error here would cost a pause)
    var H = window.HOUSES3D, hc = houseCol();
    if (hc !== colNow) { colNow = hc; ["olnu-houses-3d", "olnu-houses-far", "olnu-bars-3d"].forEach(function (id) { if (m.getLayer(id)) m.setPaintProperty(id, "fill-extrusion-color", hc); }); }   // the weather came after the map
    if (!H || !lmList.length || cur() === "mb-sat") return showRoofs(m, false);
    if (!H.check(function () { dirtyH = true; soon(); }) || !H.ensure(m, { std: isStd(m), before: isStd(m) ? undefined : "olnu-bars-3d", base: HOUSE[cur()] || "#9a96b0", dark: !DARKISH[cur()] ? "" : cur() === "mb-dusk" ? "dusk" : "night" })) {
      var w = H.wait(); if (w) { clearTimeout(rpT); rpT = setTimeout(function () { if (on && glMap() === m) { roofs(m); roofsIdle(m); } }, w + 100); }   // a pause: the next try comes by itself, also on a map that stands still
      return showRoofs(m, false);
    }
    if (m.getZoom() < H.Z_MIN - 0.4) return;
    var c = map.getCenter();
    // a long jump (search, a friend's pin, the locate button): plain blocks at once, the roofs when they are drawn. Never a time with no houses.
    if (H.feed(m, lmList, [c.lng, c.lat], m.getZoom(), lmKey) === "far" && roofsOn) { showRoofs(m, false); rfN = 0; clearTimeout(rfT); rfT = setTimeout(function () { if (glMap() === m) roofsIdle(m); }, 300); }
  }
  // Swap the plain blocks for the roofs as soon as roofs are drawn in this view; go back when none came.
  var rfT = 0, rfN = 0, rpT = 0;
  function roofsIdle(m) {
    var H = window.HOUSES3D; clearTimeout(rfT); if (!H || !m.getLayer(H.ROOFS) || m.getZoom() < H.Z_MIN || cur() === "mb-sat") return;
    var ok = H.verify(m); if (ok !== null) { rfN = 0; if (ok !== roofsOn) showRoofs(m, ok); return; }
    if (!roofsOn && H.expect(m) && ++rfN < 24) rfT = setTimeout(function () { if (glMap() === m) roofsIdle(m); }, 500);   // not drawn yet: look again, 12 s at most
  }
  // After each move, and now and then during a long one: who draws the houses here, and the roofs for this place. Not only on "idle": it can wait
  // 40 s (the season lights twinkle) or for ever (a show runs), and a town to which one came back kept its plain blocks until then.
  var stT = 0;
  function settle(ms) { clearTimeout(stT); stT = setTimeout(function () { var m = glMap(); if (!on || !m || m !== gm || !m.style || !m.isStyleLoaded || !m.getLayer("olnu-houses-far")) return; try { mbHouses(m); roofs(m); rfN = 0; roofsIdle(m); } catch (e) {} }, ms || 0); }
  // the plain blocks of the houses that have a roof code stop at the zoom where the roofs take over (after the first roofs are drawn)
  function showRoofs(m, v) {
    if (!m.getLayer("olnu-houses-far")) return;
    roofsOn = v; var H = window.HOUSES3D; m.setLayerZoomRange("olnu-houses-far", HOUSE_Z - 1, v ? H.Z_MIN : 24);
  }

  /* ---------- GL layers ---------- */
  function firstSymbol(m) { var ls = (m.getStyle().layers || []); for (var i = 0; i < ls.length; i++) if (ls[i].type === "symbol") return ls[i].id; return undefined; }
  function addLayer(m, l, std, before) {
    if (m.getLayer(l.id)) return;
    if (std) { l.slot = "middle"; m.addLayer(l); } else m.addLayer(l, before);
  }
  function ensure(m) {
    if (!m || !m.isStyleLoaded || !m.style || !m.isStyleLoaded()) return false;
    var id = cur(), sat = id === "mb-sat", dark = !!DARKISH[id], col = houseCol();
    try {
      var std = isStd(m), before = std ? undefined : firstSymbol(m);
      if (!m.getSource("olnu-houses")) { m.addSource("olnu-houses", { type: "geojson", data: { type: "FeatureCollection", features: [] }, maxzoom: 16, buffer: 32, tolerance: 0.25 }); dirtyH = true; }
      if (!m.getSource("olnu-bars3d")) { m.addSource("olnu-bars3d", { type: "geojson", data: { type: "FeatureCollection", features: [] }, maxzoom: 17, buffer: 32, tolerance: 0.2 }); dirtyB = true; }
      var fade = ["interpolate", ["linear"], ["zoom"], HOUSE_Z - 1, 0, HOUSE_Z - 0.2, 0.92];   // GL zoom = Leaflet zoom − 1
      // far = the solids that js/houses3d.js can draw with a roof; the other layer = all the rest
      [["olnu-houses-3d", ["!", ["has", "r"]]], ["olnu-houses-far", ["has", "r"]]].forEach(function (x) {
        addLayer(m, { id: x[0], type: "fill-extrusion", source: "olnu-houses", minzoom: HOUSE_Z - 1, filter: x[1],
          paint: { "fill-extrusion-color": col, "fill-extrusion-height": ["get", "h"], "fill-extrusion-base": 0, "fill-extrusion-opacity": fade,
            "fill-extrusion-vertical-gradient": true, "fill-extrusion-emissive-strength": dark ? 0.25 : 0.1 } }, std, before);
      });
      addLayer(m, { id: "olnu-bars-3d", type: "fill-extrusion", source: "olnu-bars3d", minzoom: HOUSE_Z - 1.5, filter: ["match", ["get", "k"], ["house", "dim"], true, false],
        paint: { "fill-extrusion-color": col,   /* owner 2026-10-22: bar houses look like every other house; only the bar part glows */ "fill-extrusion-height": ["get", "h"], "fill-extrusion-base": 0,
          "fill-extrusion-opacity": ["interpolate", ["linear"], ["zoom"], HOUSE_Z - 1.5, 0, HOUSE_Z - 0.7, 0.96],
          "fill-extrusion-emissive-strength": dark ? 0.25 : 0.1,
          "fill-extrusion-flood-light-color": "#ffb347", "fill-extrusion-flood-light-intensity": 0,
          "fill-extrusion-flood-light-ground-radius": 8, "fill-extrusion-flood-light-wall-radius": 3 } }, std, before);
      addLayer(m, { id: "olnu-bars-cap", type: "fill-extrusion", source: "olnu-bars3d", minzoom: HOUSE_Z - 1.5, filter: ["==", ["get", "k"], "cap"],
        paint: { "fill-extrusion-color": ST_COL, "fill-extrusion-height": ["get", "h"], "fill-extrusion-base": ["get", "b"],
          "fill-extrusion-opacity": ["interpolate", ["linear"], ["zoom"], HOUSE_Z - 1.5, 0, HOUSE_Z - 0.7, 1],
          "fill-extrusion-emissive-strength": 1 } }, std, before);
      // calm: a bar that is not clearly in a house = a soft warm glow on the ground under its pin (no block)
      addLayer(m, { id: "olnu-bars-glow", type: "circle", source: "olnu-bars3d", minzoom: HOUSE_Z - 1.5, filter: ["==", ["get", "k"], "glow"],
        paint: { "circle-color": ST_COL, "circle-blur": 1, "circle-pitch-alignment": "map", "circle-emissive-strength": 1,
          "circle-radius": ["interpolate", ["exponential", 2], ["zoom"], 13, 4, 16, 16, 18, 44],   /* ds44: the fallback glow is subtle */
          "circle-opacity": ["interpolate", ["linear"], ["zoom"], HOUSE_Z - 1.5, 0, HOUSE_Z - 0.7, dark ? 0.3 : 0.22] } }, std, before);
      addLayer(m, { id: "olnu-arena-3d", type: "fill-extrusion", source: "olnu-bars3d", minzoom: 10.5, filter: ["==", ["get", "k"], "arena"],
        paint: { "fill-extrusion-color": ARENA_COL, "fill-extrusion-height": ["get", "h"], "fill-extrusion-base": 0,
          "fill-extrusion-opacity": 0.95,
          "fill-extrusion-emissive-strength": ["match", ["get", "lv"], "live", 1, "day", 0.85, 0.55],
          "fill-extrusion-flood-light-color": "#9be0ff", "fill-extrusion-flood-light-intensity": dark ? 0.6 : 0.25,
          "fill-extrusion-flood-light-ground-radius": 14, "fill-extrusion-flood-light-wall-radius": 4 } }, std, before);
      if (!std && m.getSource("composite") && !m.getLayer("olnu-mb3d")) {
        // classic Mapbox styles: Mapbox's own houses in 3D (they are flat there) + the bar highlight by feature-state
        addLayer(m, { id: "olnu-mb3d", type: "fill-extrusion", source: "composite", "source-layer": "building", minzoom: 13,
          filter: ["all", ["==", ["get", "extrude"], "true"], ["!=", ["get", "underground"], "true"]],
          paint: { "fill-extrusion-color": ["case", ["boolean", ["feature-state", "hl"], false], "#ffb020", ["boolean", ["feature-state", "sel"], false], "#8fd8ff", col],
            "fill-extrusion-height": ["get", "height"], "fill-extrusion-base": ["get", "min_height"],
            "fill-extrusion-opacity": ["interpolate", ["linear"], ["zoom"], 13, 0, 13.8, 0.9] } }, false, "olnu-houses-3d");
      }
      ["olnu-houses-3d", "olnu-houses-far"].forEach(function (id) {
        if (!m.getLayer(id)) return; m.setPaintProperty(id, "fill-extrusion-color", col); m.setLayoutProperty(id, "visibility", sat ? "none" : "visible");
      });
      if (m.getLayer("olnu-mb3d")) m.setPaintProperty("olnu-mb3d", "fill-extrusion-color", ["case", ["boolean", ["feature-state", "hl"], false], "#ffb020", ["boolean", ["feature-state", "sel"], false], "#8fd8ff", col]);
      return true;
    } catch (e) { try { console.warn("olnu map3d", e && e.message); } catch (x) {} return false; }
  }
  var flushT = 0, flushN = 0, syncT = 0, syncN = 0, houseSig = "";
  function soon() { flushN = 0; clearTimeout(flushT); flushT = setTimeout(flush, 60); }
  function flush() {
    var m = glMap(); if (!on || !m) return;
    // "Style not loaded" is normal for a moment: after each change of the style (mbHouses below makes one) and while a map tile is on its way.
    // The call was dropped then, and the next one came with the next poll, 20-30 s later: Mapbox's houses hidden and ours not drawn = a town
    // without houses (found 1 Jan 2027 by houses-map-pw). So look again every 250 ms, 60 s at most.
    if (!m.isStyleLoaded()) { clearTimeout(flushT); if (++flushN < 240) flushT = setTimeout(flush, 250); return; }
    if (!ensure(m)) return;
    try {
      if (!dirtyB && !dirtyH) return;
      mbHouses(m);   // first decide who draws the houses here
      var bf = buildBars(), sig = barHouses.map(function (x) { return x.id + ":" + x.bb.join(","); }).join("|") + "#" + lmBars.map(function (x) { return x.pt.join(); }).join("|");
      if (dirtyH || sig !== houseSig) {
        var hs = buildHouses(); m.getSource("olnu-houses").setData(hs.fc); houseSig = sig;
        if (hs.changed) bf = buildBars();
      }
      m.getSource("olnu-bars3d").setData(bf);
      dirtyB = dirtyH = false; roofs(m);
    } catch (e) {}
  }

  /* ---------- Mapbox's own buildings: highlight under bars, density check ---------- */
  function onIdle() {
    var m = glMap(); if (!on || !m || m !== gm) return;
    mbHouses(m); roofs(m); roofsIdle(m);
    if (mbHid) {   // Mapbox's houses are faded away: nothing to ask them, no highlight in them
      if (mbGrid || mbSig || mbStates.length || Object.keys(mbHasBar).length || Object.keys(mbH).length) { clearStates(m); mbGrid = null; mbSig = ""; mbHasBar = {}; mbH = {}; dirtyB = dirtyH = true; soon(); }
      return;
    }
    if (map.getZoom() < 13.9) { if (mbGrid) { mbGrid = null; mbSig = ""; dirtyH = true; soon(); } return; }
    try {
      var std = isStd(m), tgt = std ? { target: { featuresetId: "buildings", importId: "basemap" } } : (m.getLayer("olnu-mb3d") ? { layers: ["olnu-mb3d"] } : null);
      if (!tgt) return;
      var is3d = function (f) { return !std || (f.properties && f.properties.group === "building-3d"); };
      var all = m.queryRenderedFeatures(tgt).filter(is3d);
      // our plain houses only fill the gaps: a house whose centre lies in a Mapbox 3D house is left out (no double houses)
      var sig = all.map(function (f) { return f.id; }).sort().join(",");
      if (sig !== mbSig) { mbSig = sig; mbGrid = gridOf(all); dirtyH = true; soon(); }
      if (!all.length) { if (mbStates.length || Object.keys(mbHasBar).length || Object.keys(mbH).length) { clearStates(m); mbHasBar = {}; mbH = {}; dirtyB = true; soon(); } return; }
      var b = map.getBounds(), now = {}, next = [], list;
      list = cands.filter(function (x) { return b.contains([x.lat, x.lng]); });
      var hNow = {}, inView = {};
      list.forEach(function (x) { inView[x.id] = 1; });
      Object.keys(mbH).forEach(function (id) { if (!inView[id]) hNow[id] = mbH[id]; });   // out of view: keep what we knew
      list.forEach(function (bar) {
        var f = null;
        if (!bar.arena) {
          // calm: bars never colour Mapbox's houses. Mapbox's own 3D house is "the bar's house" only when it CONTAINS the
          // bar point (then ours is left out and the bar's slab sits on its roof). A neighbour never counts.
          var pp = m.project([bar.lng, bar.lat]);
          f = m.queryRenderedFeatures([[pp.x - 1, pp.y - 1], [pp.x + 1, pp.y + 1]], tgt).filter(function (g) {
            return is3d(g) && outer(g.geometry).some(function (r) { return inRing([bar.lng, bar.lat], r); });
          })[0] || null;
          var hh = f && f.properties ? +(f.properties.height || f.properties.render_height || 0) : 0;
          if (hh > 0) hNow[bar.id] = Math.min(Math.round(hh * 10) / 10, 60);
          return;
        }
        var p = m.project([bar.lng, bar.lat]);
        f = m.queryRenderedFeatures([[p.x - 2, p.y - 2], [p.x + 2, p.y + 2]], tgt).filter(is3d)[0] || null;
        if (!f && bar.c) { p = m.project(bar.c); f = m.queryRenderedFeatures([[p.x - 2, p.y - 2], [p.x + 2, p.y + 2]], tgt).filter(is3d)[0] || null; }
        if (!f || f.id == null) return;
        now[bar.id] = 1;
        next.push({ f: f, id: bar.id, arena: true, s: std ? { select: true } : { sel: true } });
      });
      if (JSON.stringify(hNow) !== JSON.stringify(mbH)) { mbH = hNow; dirtyB = true; soon(); }
      var ns = next.map(function (x) { return x.f.id + JSON.stringify(x.s); }).sort().join(), os = mbStates.map(function (x) { return x.f.id + JSON.stringify(x.s); }).sort().join();
      if (ns !== os) {   // only on a change: a feature-state write repaints the map (and fires idle again)
        clearStates(m);
        next.forEach(function (x) { try { m.setFeatureState(x.f, x.s); mbStates.push(x); } catch (e) {} });
      }
      if (Object.keys(now).sort().join() !== Object.keys(mbHasBar).sort().join()) { mbHasBar = now; dirtyB = true; soon(); }
    } catch (e) {}
  }
  /* owner 31 Dec 2026 ("there is some overlap with the old ones"): where Lantmäteriet's houses are loaded they are ALL the
     houses, so Mapbox's own (another outline of the same house, in another colour) step aside. The centre rule below could
     not see two outlines that only partly overlap. Per view: my tile + at least 2 of its 4 neighbours are in the set. */
  var MB_BLD = { "3d-building": "fill-extrusion-opacity", "2d-building": "fill-opacity", "2d-building-outline": "line-opacity" }, mbHid = null, mbOp = {};
  function lmHere() {
    if (!lix || !lix.lm || map.getZoom() < 13.9) return false;
    var c = map.getCenter(), y = Math.floor(c.lat / lix.d[0]), x = Math.floor(c.lng / lix.d[1]), me = ltiles[y + "_" + x];
    if (!me || me.state !== "done") return false;
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(function (d) { return lix.t[(y + d[0]) + "_" + (x + d[1])]; }).length >= 2;
  }
  // By opacity, not visibility: "visible" on a layer that the style had off broke Mapbox's draw loop (CI, 1 Jan 2027).
  function mbHouses(m) {
    var hid = cur() !== "mb-sat" && lmHere(), st = null; if (hid === mbHid || (!hid && mbHid === null)) return;
    try { st = isStd(m) ? m.style.getFragmentStyle("basemap") : null; } catch (e) {}
    var has = function (id) { return st && st._layers ? st._layers[id] : m.getLayer(id); }, own = st && st._layers ? MB_BLD : { "olnu-mb3d": "fill-extrusion-opacity" }, w = st && st._layers ? st : m;
    Object.keys(own).forEach(function (id) {
      try {
        var l = has(id), k = own[id]; if (!l) return; if (id === "2d-building-outline" && l.type === "fill") k = "fill-opacity";
        if (hid) { mbOp[id] = w.getPaintProperty(id, k); w.setPaintProperty(id, k, 0); }
        else w.setPaintProperty(id, k, mbOp[id] === undefined ? null : mbOp[id]);
      } catch (e) {}
    });
    mbHid = hid; dirtyH = dirtyB = true; soon(); m.triggerRepaint();
  }
  var GC = [0.0005, 0.001];
  function gridOf(feats) {
    var g = {};
    feats.forEach(function (f) {
      outer(f.geometry).forEach(function (r) {
        var b = bbox([r]);
        for (var y = Math.floor(b[1] / GC[0]); y <= Math.floor(b[3] / GC[0]); y++) for (var x = Math.floor(b[0] / GC[1]); x <= Math.floor(b[2] / GC[1]); x++) {
          (g[y + "_" + x] || (g[y + "_" + x] = [])).push(r);
        }
      });
    });
    return g;
  }
  function coveredByMb(c) {
    if (!mbGrid) return false;
    var l = mbGrid[Math.floor(c[1] / GC[0]) + "_" + Math.floor(c[0] / GC[1])]; if (!l) return false;
    for (var i = 0; i < l.length; i++) if (inRing(c, l[i])) return true;
    return false;
  }
  function clearStates(m) {
    mbStates.forEach(function (x) { try { var o = {}; Object.keys(x.s).forEach(function (k) { o[k] = false; }); m.setFeatureState(x.f, o); } catch (e) {} });
    mbStates = [];
  }
  /* ---------- on / off ---------- */
  function setOn(v) {
    on = v;
    var de = document.documentElement;
    if (v) de.setAttribute("data-bm3d", ""); else de.removeAttribute("data-bm3d");
  }
  function sync() {
    var m = glMap();
    if (!m) { setOn(false); return; }
    if (m !== hookedMap) {
      hookedMap = m;
      // roofs drawn for the whole view: swap now ("idle" can wait 40 s while the season lights twinkle)
      m.on("sourcedata", function (e) { if (!roofsOn && e && e.isSourceLoaded && window.HOUSES3D && e.sourceId === window.HOUSES3D.SRC && glMap() === m) { clearTimeout(rfT); rfN = 0; rfT = setTimeout(function () { mbHouses(m); roofsIdle(m); }, 150); } });
      var mvT = 0; m.on("move", function () { var t = Date.now(); if (on && lmList.length && t - mvT > 300 && glMap() === m) { mvT = t; roofs(m); } });   // a long drag: the next houses in time
      m.on("moveend", function () { if (glMap() === m) settle(150); });
      m.on("style.load", function () { if (glMap() === m) { roofsOn = false; if (window.HOUSES3D) window.HOUSES3D.reset(); dirtyB = dirtyH = true; mbStates = []; mbHasBar = {}; mbH = {}; mbSig = ""; mbGrid = null; mbHid = null; mbOp = {}; setTimeout(sync, 0); } });
      m.on("idle", function () { clearTimeout(idleT); idleT = setTimeout(onIdle, 250); });
    }
    gm = m;
    if (!m.isStyleLoaded()) {   // not only "idle": it can wait 40 s while the season lights twinkle
      clearTimeout(syncT); if (++syncN < 200) syncT = setTimeout(sync, 300); else m.once("idle", sync); return;
    }
    syncN = 0;
    if (!ensure(m)) { setOn(false); return; }
    setOn(true);
    dirtyB = dirtyH = true; update(); flush();
  }

  /* ---------- tap: a lit 3D house = that bar's sheet ---------- */
  function onClick(e) {
    var m = glMap(); if (!on || !m || !e || !e.latlng) return;
    if (e.originalEvent && e.originalEvent._olnuGl) return;   // glmap: a GL bar marker took this tap
    if (window.GLBARS && GLBARS.tappedAt && performance.now() - GLBARS.tappedAt() < 400) return;   // glfix: the same tap (else BARLIT.open toggles the sheet shut)
    try {
      var p = m.project([e.latlng.lng, e.latlng.lat]);
      var hit = m.queryRenderedFeatures([[p.x - 3, p.y - 3], [p.x + 3, p.y + 3]], { layers: ["olnu-arena-3d", "olnu-bars-cap", "olnu-bars-3d", "olnu-bars-glow"].filter(function (l) { return m.getLayer(l); }) })[0];
      if (!hit && mbStates.length) {   // a bar / arena in Mapbox's own (highlighted) house
        var tgt = isStd(m) ? { target: { featuresetId: "buildings", importId: "basemap" } } : { layers: ["olnu-mb3d"] };
        var fs = m.queryRenderedFeatures([[p.x - 2, p.y - 2], [p.x + 2, p.y + 2]], tgt);
        mbStates.forEach(function (x) { if (!hit && fs.some(function (f) { return f.id === x.f.id; })) hit = { properties: { id: x.id, k: x.arena ? "arena" : "house" } }; });
      }
      if (!hit || !hit.properties) return;
      var id = hit.properties.id;
      if (hit.properties.k === "arena") { if (window.ARENAPIN && window.ARENAPIN.open) window.ARENAPIN.open(id); return; }
      if (window.BARLIT && window.BARLIT.open) window.BARLIT.open(id);
    } catch (x) {}
  }

  // calm: on a Mapbox style the 2D barlit outlines / clips never draw (at any screen position, also before 3D is ready);
  // only the 3D bar part does. The ✏️ BAREA editor still shows them.
  var CSS = "html[data-bm3d] body:not(.ba-edit) .leaflet-barlit-pane,html[data-bmmb] body:not(.ba-edit) .leaflet-barlit-pane,html[data-bm3d] .leaflet-arenaglow-pane{display:none}";
  function markMb() {
    var v = cur(), de = document.documentElement;
    if (/^mb-/.test(v || "")) de.setAttribute("data-bmmb", ""); else de.removeAttribute("data-bmmb");
  }
  window.MAP3D = {
    init: function (api) {
      A = api; map = api && api.map; if (!map) return;
      var st = document.createElement("style"); st.id = "map3d-css"; st.textContent = CSS; document.head.appendChild(st);
      markMb();
      document.addEventListener("basemap:change", function () { markMb(); setTimeout(sync, 0); });
      map.on("zoomend moveend", U.debounce(function () { if (on) update(); }, 250));
      map.on("click", onClick);
      setInterval(function () {   // arenas change state with the clock (week → day → live)
        if (!on || document.hidden) return;
        var old = arenaSig; buildBars(); if (arenaSig !== old) { dirtyB = true; soon(); }
      }, 60000);
      setTimeout(sync, 500);
    },
    onPoll: function () { if (on) { dirtyB = true; soon(); } },
    // tests
    _on: function () { return on; },
    _stats: function () {
      var m = glMap(), o = { on: on, htiles: Object.keys(htiles).length, ltiles: Object.keys(ltiles).length, btiles: Object.keys(btiles).length, lm: lmList.length, mbHid: mbHid, roofsOn: roofsOn, roofs: window.HOUSES3D ? window.HOUSES3D._state() : null, mbHas: Object.keys(mbHasBar), mbCover: mbSig ? mbSig.split(",").length : 0 };
      try {
        o.houses = m && m.getSource("olnu-houses") ? m.getSource("olnu-houses")._data.features.length : 0;
        var bf = m && m.getSource("olnu-bars3d") ? m.getSource("olnu-bars3d")._data.features : [];
        o.bars = bf.filter(function (f) { return f.properties.k !== "arena"; }).map(function (f) { return f.properties.k + ":" + f.properties.id + ":" + f.properties.st + ":" + (f.properties.h != null ? f.properties.h : 0); });
        o.arenas = bf.filter(function (f) { return f.properties.k === "arena"; }).map(function (f) { return f.properties.id + ":" + f.properties.sp + ":" + f.properties.lv; });
        o.mbH = mbH; o.layers = ["olnu-houses-3d", "olnu-bars-3d", "olnu-bars-cap", "olnu-bars-glow", "olnu-arena-3d", "olnu-mb3d"].filter(function (l) { return m && m.getLayer(l); });
      } catch (e) { o.err = e.message; }
      return o;
    },
    _cand: function (id) { return cands.filter(function (x) { return x.id === id; })[0] || null; },
    _sync: sync, _flush: flush
  };
})();
