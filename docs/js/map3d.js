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
   - Bars (owner 2 Jan 2027, I-197: "instead of adding like a box ... have it so that the building where this bar is, is actually coloured in
     this yellow or orange color"): the HOUSE of the bar is warm orange, walls and roof, flat and tilted, near and far. No slab, no box. A big
     house: only the bar's own part, straight cuts at the real corners (HOUSES3D.own). Near: real roof, lit windows, light on the walls and on the
     ground (js/houses3d.js bars()); far away, and on a phone without roofs: a plain block in the same orange (olnu-bars-body).
     The house comes from the Lantmäteriet solid that holds the bar (every bar, also a new one), else from docs/buildings (same data as
     barlit.js). Where Mapbox's own 3D house holds the bar the warm house is a coat around it; a neighbour never counts.
     Strength s: 0 restaurant, 1 restaurant with people, 2 bar, 3 bar with people, 4 five people or more. A friend there = people there.
     A restaurant that is not in our bar list is only warm while someone is there. Point > 15 m from its house = a soft ground glow (olnu-bars-glow).
     No pulse in 3D. The 2D barlit pane never shows on Mapbox styles.
   - Mapbox's own building under an arena on match days gets select (icy blue, colorBuildingSelect).
   - Arenas with a match ≤ 7 days away (ARENAPIN._matches): the outline (arenas.json) extruded 14 m, 🏒 icy blue /
     ⚽ grass green, brighter on match day / live. The 🏟️ chip stays (arenapin.js).
   - Tap a lit house = the bar's sheet (BARLIT.open) / the arena sheet (ARENAPIN.open).
   - Mapbox's own 3D buildings show from zoom 14 (were 16): basemap.js lowers the import's building layers. */
(function () {
  "use strict";
  var U = window.U;
  // a value goes to the map only when it is new: js/houses3d.js put() says why (battery)
  function mapPut(m, id, name, v) { var H = window.HOUSES3D; if (H && H.put) return H.put(m, id, name, v); if (name === "zoom") m.setLayerZoomRange(id, v[0], v[1]); else if (name === "visibility") m.setLayoutProperty(id, name, v); else m.setPaintProperty(id, name, v); return true; }
  var HOUSE_Z = 13.5, MAX_TILES = 14, MAX_BTILES = 12, BAR_MIN_H = 8, ARENA_H = 14;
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
    // ix.load = the new tiles (js/housetiles.js): outline and roofs from Lantmäteriet; the old files have their heights from NMD
    b.setExtraAttribution('Byggnader: &copy; <a href="https://www.lantmateriet.se" target="_blank" rel="noopener">Lantm&auml;teriet</a> ' +
      (ix.load ? "(Byggnad Nedladdning, vektor och Laserdata Nedladdning, skog; bearbetade), " : "(Byggnad Nedladdning, vektor; bearbetad; höjder: Naturvårdsverket NMD), ") + '<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>', "lm");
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
      (ix.load ? ix.load(k) : fetch("./" + dir + k + ".json").then(function (r) { if (!r.ok) throw 0; return r.json(); }))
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
    });
    (lixP || (lixP = lmIndex())).then(function () {
      if (!lix) { if (hix && hix.none) lixP = null; return; } if (lix.none) { lixP = null; return again(); }
      pull(lix, "buildings3d/lm-", ltiles, lorder, MAX_TILES, function () { lmOf = {}; dirtyH = dirtyB = true; soon(); });
    });
    (bixP || (bixP = loadIx("./buildings/index.json", function (x) { bix = x; }))).then(function () {
      if (bix.none) { bixP = null; return again(); }
      pull(bix, "buildings/", btiles, border, MAX_BTILES, function () { dirtyB = true; soon(); });
    });
  }

  // the Lantmäteriet set: the small tiles of js/housetiles.js (every town of Sweden, true roofs); no address or no answer = the old files in this
  // folder, and only when the OSM index points to them. An address that gave no answer is asked again, then the new tiles take the place of the old.
  function lmIndex() {
    var T = window.HOUSETILES, old = lix; return (T ? T.index() : Promise.resolve(null)).then(function (x) {
      if (x) { if (old && old !== x) { ltiles = {}; lorder = []; lmOf = {}; dirtyH = dirtyB = true; } lix = x; agN = 0; return lmCredit(x); }
      if (T && T._state().base) setTimeout(function () { lixP = null; if (on) update(); }, 60000); if (old && !old.none) return;
      return (hixP || Promise.resolve()).then(function () { var lu = lmIndexUrl(hix); return lu ? loadIx(lu, function (y) { lix = y; lmCredit(y); }) : null; });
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
  // Mapbox's own house replaces ours only when it CONTAINS the bar point (never a neighbour); no Mapbox highlight for bars.
  var NEAR_M = 15;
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
  // The Lantmäteriet solid of a bar: the one that holds the point, else the nearest within NEAR_M. null = no data here.
  var lmOf = {};   // bar id -> solid (until a tile comes or goes)
  function lmAt(id, pt) {
    if (id in lmOf) return lmOf[id];
    var kx = 111320 * Math.cos(pt[1] * RAD), px = NEAR_M / kx, py = NEAR_M / 110540, best = null, bd = NEAR_M + 0.01;
    var D = lix && lix.d || [0.02, 0.04], ks = {}; [-4, 0, 4].forEach(function (a) { [-4, 0, 4].forEach(function (b) { ks[Math.floor((pt[1] + a * py) / D[0]) + "_" + Math.floor((pt[0] + b * px) / D[1])] = 1; }); });   // its tile and, 60 m from an edge, the next one
    Object.keys(ks).forEach(function (k) {
      var t = ltiles[k]; if (!t || t.state !== "done" || !t.fc || bd === 0) return;
      (t.fc.features || []).forEach(function (f) {
        var g = f.geometry && f.geometry.coordinates; if (!g || !g[0] || bd === 0) return;
        var b = f._b || (f._b = bbox([g[0]])); if (pt[0] < b[0] - px || pt[0] > b[2] + px || pt[1] < b[1] - py || pt[1] > b[3] + py) return;
        var d = mDist(pt, [g[0]]); if (d < bd) { bd = d; best = f; }
      });
    });
    return (lmOf[id] = best);
  }
  // the warm houses of now, for js/houses3d.js bars(): { id, ring, h, r, s, whole, e, f: the solid that is all bar or null }
  var bodies = [], barView = "";
  function strong(bo, st) { var eat = bo.place || bo.type === "restaurant"; return eat ? (st === "q" ? 0 : 1) : st === "q" ? 2 : st === "h" ? 4 : 3; }
  // all bars near the view: those of the building files (house outline from OSM / Microsoft), and every other one that stands in a Lantmäteriet house
  function barsHere() {
    var out = [], seen = {}, put = function (id, bo, house) { if (seen[id]) return; seen[id] = 1; var st = stOf(id); out.push({ id: id, bo: bo, st: st, s: strong(bo, st), house: house, pt: [bo.lng, bo.lat] }); };
    Object.keys(btiles).forEach(function (k) {
      var t = btiles[k]; if (t.state !== "done" || !t.fc) return;
      var fs = t.fc.features || [], outl = fs.filter(function (f) { return f.properties && f.properties.bldg && Array.isArray(f.properties.of); });
      fs.forEach(function (f) {
        var p = f.properties || {}; if (!p.bar_id || !f.geometry) return;
        var ids = [p.bar_id].concat(Array.isArray(p.also) ? p.also : []), id = null;
        ids.forEach(function (x) { var c = canon(x), b = barOf(c); if (!id && b && !(b.place && !people(c))) id = c; });
        if (!id || seen[id] || !barOf(id)) return;
        var o = outl.filter(function (q) { return q.properties.of.some(function (x) { return canon(x) === id || ids.indexOf(x) >= 0; }); })[0];   // the full house: a file can hold only a round part of a big one
        put(id, barOf(id), o ? o.geometry : f.geometry);
      });
    });
    if (lix && lix.lm && window.BARS && window.BARS.inBounds) window.BARS.inBounds(map.getBounds().pad(0.3), 120).forEach(function (bo) { var id = canon(bo.id); if (!bo.arena && !seen[id] && lmAt(id, [bo.lng, bo.lat])) put(id, bo, null); });
    return out.sort(function (a, b) { return b.s - a.s || (a.id < b.id ? -1 : 1); });   // two places in one house make one warm part: the stronger one has it
  }
  function buildBars() {
    var feats = [], H = window.HOUSES3D; barHouses = []; cands = []; bodies = [];
    barsHere().forEach(function (x) {
      var id = x.id, pt = x.pt, man = manualRing(id), lm = lmAt(id, pt), hr = lm ? [lm.geometry.coordinates[0]] : outer(x.house); if (!hr.length) return;
      var m2 = hr.reduce(function (n, r) { return n + ringArea(r); }, 0), h = lm ? lm.properties.h : Math.max(BAR_MIN_H, Math.min(byArea(m2), 14), hAdj[id] || 0), top = lm ? h : mbH[id] || h, b = null;
      if (H && (man || mDist(pt, hr) <= NEAR_M)) {
        var ring = hr.slice().sort(function (p, q) { return mDist(pt, [p]) - mDist(pt, [q]); })[0], r = lm ? lm.properties.r || 3 : mbH[id] || m2 > 260 ? 3 : 1, slope = r === 1 || r === 2;
        var o = man ? { ring: H.within(ring, man), whole: false, through: false } : H.own(ring, pt, slope, !!(lm && lm.x) && H.layer(glMap()) !== H.ROOFS), mid = centre(o.ring);
        if (!bodies.some(function (q) { return inRing(mid, q.ring) || inRing(centre(q.ring), o.ring); }))
          b = { id: id, s: x.s, st: x.st, h: top, r: o.whole || !slope ? r : o.through ? 1 : 3, ring: o.ring, whole: o.whole ? null : ring, e: lm ? H.COAT : mbH[id] ? 0.35 : o.whole ? 0 : H.COAT, solid: lm || null };   // e: metres outside the normal house, which stays below it (so the town's data never changes because of a bar)
        else b = false;   // in a part that is warm already
      }
      if (!lm && !mbH[id]) {   // the normal house of a bar that no other set draws: left out when all of it is warm
        barHouses.push({ id: id, rings: hr, bb: bbox(hr), h: h }); if (!b || b.whole) feats.push({ type: "Feature", properties: { k: "house", id: id, st: x.st, h: h }, geometry: x.house });
      }
      cands.push({ id: id, lat: pt[1], lng: pt[0], c: b ? centre(b.ring) : pt });   // c: a point on the bar's house
      if (b) { bodies.push(b); feats.push({ type: "Feature", properties: { k: "bar", id: id, st: x.st, s: x.s, h: top + (b.e ? Math.max(0.5, H.coatH(b.e)) : 0) }, geometry: { type: "Polygon", coordinates: [b.e ? H.outset(b.ring, Math.max(0.35, b.e)) : b.ring] } }); }   // as a plain block far away: clearly outside the normal block
      else if (b === null) feats.push({ type: "Feature", properties: { k: "glow", id: id, st: x.st }, geometry: { type: "Point", coordinates: pt } });
    });
    // ds44 (owner: "I don't like the circle"): no ground glow next to a lit building part (another entry of the same place)
    var caps = feats.filter(function (f) { return f.properties.k === "bar"; }).map(function (f) { return centre(outer(f.geometry)[0]); });
    feats = feats.filter(function (f) {
      if (f.properties.k !== "glow") return true;
      var q = f.geometry.coordinates;
      return !caps.some(function (c) { return Math.hypot((q[0] - c[0]) * 111320 * Math.cos(q[1] * RAD), (q[1] - c[1]) * 110540) < 30; });
    });
    // arenas with a match this week
    var mm = {}, now = Date.now(); try { mm = (window.ARENAPIN && window.ARENAPIN._matches && window.ARENAPIN._matches()) || {}; } catch (e) {}
    var sigs = [];
    Object.keys(mm).forEach(function (aid) {
      var x = mm[aid], a = x.arena, m0 = x.matches[0]; if (!a || !a.g || !a.g.length || (window.ARENA3D && window.ARENA3D.draws(aid))) return;   // js/arena3d.js draws it, also without a match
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
    var feats = [], adj = {}, lmf = [], see = seen();
    [htiles, ltiles].forEach(function (store) { var lm = store === ltiles; Object.keys(store).forEach(function (k) {   // both sets feed one source (files stay separate)
      var t = store[k]; if (t.state !== "done" || !t.fc) return;
      (t.fc.features || []).forEach(function (f) {
        var r = f.geometry && f.geometry.coordinates && f.geometry.coordinates[0]; if (!r) return;
        var c = f._c || (f._c = centre(r)); if (lm && !see.has(c, f.properties)) return; var hide = (!mbHid && coveredByMb(c)) || (lm && !!window.LANDMARKS3D && window.LANDMARKS3D.owns(c));   // js/landmarks3d.js draws this one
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
        if (lm && window.HOUSES3D && window.HOUSES3D.look) window.HOUSES3D.look(f);   // its colours: the same near and far
        if (lm) { if (!f.properties.r) { f.properties.r = 3; f.properties.no = 1; } lmf.push({ f: f }); }   // old files: no roof code = an outline that Mapbox's roof maker cannot do (js/houses3d.js can)
        feats.push(f);
      });
    }); });
    var changed = JSON.stringify(adj) !== JSON.stringify(hAdj); hAdj = adj; lmList = lmf; lmKey++;
    return { fc: { type: "FeatureCollection", features: feats }, changed: changed };
  }
  // A big town (more than CROWD houses in the loaded files): only what the picture can show, 1.8 to 4.2 km from the middle, and garages only near by. Built again
  // after a real move (settle). A smaller town is always there as a whole (owner 1 Jan 2027: "It's not showing all the buildings").
  var built = null, CROWD = 9000;
  function seen() {
    var n = 0; Object.keys(ltiles).forEach(function (k) { n += (ltiles[k].fc && ltiles[k].fc.features || []).length; }); if (n <= CROWD) { built = null; return { has: function () { return true; } }; }
    var c = map.getCenter(), z = map.getZoom() - 1, kx = 111320 * Math.cos(c.lat * RAD), R = 2600; try { var q = glMap().getCanvas(); R = Math.max(1800, Math.min(4200, Math.max(q.clientWidth, q.clientHeight) * 0.75 * 40075017 * Math.cos(c.lat * RAD) / 512 / Math.pow(2, z))); } catch (e) {}
    built = { lat: c.lat, lng: c.lng, R: R, far: z < 14.5 };
    return { has: function (p, o) { var d = Math.max(Math.abs((p[0] - c.lng) * kx), Math.abs((p[1] - c.lat) * 110540)); return d < R && !(o && o.c === "k" && d > (built.far ? 500 : 1300)); } };
  }
  function stale() { if (!built) return false; var c = map.getCenter(); return Math.max(Math.abs((c.lng - built.lng) * 111320 * Math.cos(c.lat * RAD)), Math.abs((c.lat - built.lat) * 110540)) > built.R * 0.3 || (map.getZoom() < 15.5) !== built.far; }
  /* ---------- roofs (js/houses3d.js): the Lantmäteriet solids near the middle of the view ---------- */
  var lmList = [], lmKey = 0, roofsOn = false, barsOn = false;
  // the map's house colour now: js/basemap.js makes it lighter between sunrise and sunset (sun() 0-1, event "basemap:light"); with snow on the ground: snow on the roofs
  function sunNow() { try { return window.BASEMAP.sun ? window.BASEMAP.sun() : 0; } catch (e) { return 0; } }
  function baseCol() { var c = HOUSE[cur()] || "#9a96b0"; try { return window.BASEMAP.tone ? window.BASEMAP.tone("colorBuildings", c) : c; } catch (e) { return c; } }
  function darkNow() { return !DARKISH[cur()] ? "" : cur() === "mb-dusk" ? "dusk" : "night"; }
  function houseCol() { var H = window.HOUSES3D; return H && H.tint ? H.tint(baseCol(), !!DARKISH[cur()]) : baseCol(); }
  // the plain blocks: each house in the colour of its own roof (HOUSES3D.blocks); a house without a look (another data set) in the map's house colour
  function farCol() { var H = window.HOUSES3D; return H && H.blocks ? H.blocks(baseCol(), darkNow(), sunNow()) : houseCol(); }
  var colNow = "";
  function roofs(m) {
    if (m.style && m.style._loaded === false) return;   // the style is being changed: nothing to add to (an error here would cost a pause)
    var H = window.HOUSES3D, hc = houseCol();
    if (hc !== colNow) { colNow = hc; var fc = farCol(); ["olnu-houses-3d", "olnu-houses-far", "olnu-bars-3d"].forEach(function (id) { if (m.getLayer(id)) mapPut(m, id, "fill-extrusion-color", id === "olnu-bars-3d" ? hc : fc); }); }   // the weather or the daylight came after the map
    if (!H || (!lmList.length && !bodies.length) || cur() === "mb-sat") { showBars(m, false); return showRoofs(m, false); }
    if (!H.check(function () { dirtyH = true; soon(); }, m) || !H.ensure(m, { std: isStd(m), before: isStd(m) ? undefined : "olnu-bars-3d", base: baseCol(), dark: darkNow(), day: sunNow(),
      done: function () { if (glMap() === m) roofsIdle(m); }, fail: function () { if (glMap() === m) { showBars(m, false); showRoofs(m, false); dirtyH = dirtyB = true; soon(); } } })) {
      var w = H.wait(); if (w) { clearTimeout(rpT); rpT = setTimeout(function () { if (on && glMap() === m) { roofs(m); roofsIdle(m); } }, w + 100); }   // a pause: the next try comes by itself, also on a map that stands still
      showBars(m, false); return showRoofs(m, false);
    }
    if (m.getZoom() < H.Z_MIN - 0.4) return;
    H.bars(m, bodies); if (!lmList.length) return;
    var c = map.getCenter();
    // a long jump (search, a friend's pin, the locate button): plain blocks at once, the roofs when they are drawn. Never a time with no houses.
    if (H.feed(m, lmList, [c.lng, c.lat], m.getZoom(), lmKey) === "far" && roofsOn) { showRoofs(m, false); rfN = 0; clearTimeout(rfT); rfT = setTimeout(function () { if (glMap() === m) roofsIdle(m); }, 300); }
  }
  // Swap the plain blocks for the roofs as soon as roofs are drawn in this view; go back when none came.
  var rfT = 0, rfN = 0, rpT = 0;
  function roofsIdle(m) {
    var H = window.HOUSES3D; clearTimeout(rfT); if (!H || !m.getLayer(H.layer ? H.layer(m) : H.ROOFS) || m.getZoom() < H.Z_MIN || cur() === "mb-sat") return;
    var warm = H.barsSeen(m); if (warm !== null && warm !== barsOn) showBars(m, warm);
    var ok = H.verify(m); if (ok !== null) { rfN = 0; if (ok !== roofsOn) showRoofs(m, ok); return; }
    if (((!roofsOn && H.expect(m)) || (!barsOn && bodies.length)) && ++rfN < 24) rfT = setTimeout(function () { if (glMap() === m) roofsIdle(m); }, 500);   // not drawn yet: look again, 12 s at most
  }
  // After each move, and now and then during a long one: who draws the houses here, and the roofs for this place. Not only on "idle": it can wait
  // 40 s (the season lights twinkle) or for ever (a show runs), and a town to which one came back kept its plain blocks until then.
  var stT = 0;
  function settle(ms) { clearTimeout(stT); stT = setTimeout(function () { var m = glMap(); if (!on || !m || m !== gm || !m.style || !m.isStyleLoaded || !m.getLayer("olnu-houses-far")) return; try { var v = barIds(); if (v !== barView) { barView = v; dirtyB = true; soon(); } if (stale()) { dirtyH = true; soon(); } mbHouses(m); roofs(m); rfN = 0; roofsIdle(m); } catch (e) {} }, ms || 0); }
  function barIds() { return lix && lix.lm && window.BARS && window.BARS.inBounds ? window.BARS.inBounds(map.getBounds().pad(0.3), 120).map(function (b) { return b.id; }).sort().join() : ""; }
  // the plain blocks of the houses that have a roof code stop at the zoom where the roofs take over (after the first roofs are drawn)
  function showRoofs(m, v) {
    if (!m.getLayer("olnu-houses-far")) return;
    roofsOn = v; var H = window.HOUSES3D; mapPut(m, "olnu-houses-far", "zoom", [HOUSE_Z - 1, v ? H.Z_MIN : 24]);
  }
  function showBars(m, v) { if (!m.getLayer("olnu-bars-body")) return; barsOn = v; mapPut(m, "olnu-bars-body", "zoom", [HOUSE_Z - 1.5, v ? window.HOUSES3D.Z_MIN : 24]); }

  /* ---------- GL layers ---------- */
  // Is the style there, with the imported Standard map, so that layers can be added? Not isStyleLoaded(): that also waits for every tile and picture on its
  // way, and while the season lights twinkle (40 s) it nearly always says no. The houses then came half a minute late (2 Jan 2027). Same flag as js/glmap.js.
  function styled(m) {
    var s = m && m.style; if (!s) return false; if (s._loaded === undefined) return !!(m.isStyleLoaded && m.isStyleLoaded()); if (!s._loaded) return false;
    var f = s.fragments || [], n = (s.stylesheet && s.stylesheet.imports || []).length; return f.length >= n && f.every(function (x) { return !x.style || x.style._loaded !== false; });
  }
  function firstSymbol(m) { var ls = (m.getStyle().layers || []); for (var i = 0; i < ls.length; i++) if (ls[i].type === "symbol") return ls[i].id; return undefined; }
  function addLayer(m, l, std, before) {
    if (m.getLayer(l.id)) return;
    if (std) { l.slot = "middle"; m.addLayer(l); } else m.addLayer(l, before);
  }
  function ensure(m) {
    if (!styled(m)) return false;
    var id = cur(), sat = id === "mb-sat", dark = !!DARKISH[id], col = houseCol(), farC = farCol();
    try {
      var std = isStd(m), before = std ? undefined : firstSymbol(m);
      if (!m.getSource("olnu-houses")) { m.addSource("olnu-houses", { type: "geojson", data: { type: "FeatureCollection", features: [] }, maxzoom: 16, buffer: 32, tolerance: 0.25 }); dirtyH = true; }
      if (!m.getSource("olnu-bars3d")) { m.addSource("olnu-bars3d", { type: "geojson", data: { type: "FeatureCollection", features: [] }, maxzoom: 17, buffer: 32, tolerance: 0.2 }); dirtyB = true; }
      var fade = ["interpolate", ["linear"], ["zoom"], HOUSE_Z - 1, 0, HOUSE_Z - 0.2, 0.92];   // GL zoom = Leaflet zoom − 1
      // far = the solids that js/houses3d.js can draw with a roof; the other layer = all the rest
      [["olnu-houses-3d", ["!", ["has", "r"]]], ["olnu-houses-far", ["has", "r"]]].forEach(function (x) {
        addLayer(m, { id: x[0], type: "fill-extrusion", source: "olnu-houses", minzoom: HOUSE_Z - 1, filter: x[1],
          paint: { "fill-extrusion-color": farC, "fill-extrusion-height": ["get", "h"], "fill-extrusion-base": 0, "fill-extrusion-opacity": fade,
            "fill-extrusion-vertical-gradient": true, "fill-extrusion-emissive-strength": dark ? 0.25 : 0.1 } }, std, before);
      });
      var opB = ["interpolate", ["linear"], ["zoom"], HOUSE_Z - 1.5, 0, HOUSE_Z - 0.7, 0.96], H = window.HOUSES3D, warm = ["match", ["get", "s"]];
      for (var q = 0; q < 4; q++) warm.push(q, H ? H.warmRoof(baseCol(), dark, q) : "#ffa53a"); warm.push(H ? H.warmRoof(baseCol(), dark, 4) : "#ffb04a");
      addLayer(m, { id: "olnu-bars-3d", type: "fill-extrusion", source: "olnu-bars3d", minzoom: HOUSE_Z - 1.5, filter: ["==", ["get", "k"], "house"],
        paint: { "fill-extrusion-color": col, "fill-extrusion-height": ["get", "h"], "fill-extrusion-base": 0, "fill-extrusion-opacity": opB, "fill-extrusion-emissive-strength": dark ? 0.25 : 0.1 } }, std, before);
      // the warm house of a bar as a plain block: far away, and where no roofs can be made. Near: js/houses3d.js
      addLayer(m, { id: "olnu-bars-body", type: "fill-extrusion", source: "olnu-bars3d", minzoom: HOUSE_Z - 1.5, filter: ["==", ["get", "k"], "bar"],
        paint: { "fill-extrusion-color": warm, "fill-extrusion-height": ["get", "h"], "fill-extrusion-base": 0, "fill-extrusion-opacity": opB, "fill-extrusion-emissive-strength": 0.9 } }, std, before);
      mapPut(m, "olnu-bars-body", "fill-extrusion-color", warm);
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
        if (!m.getLayer(id)) return; mapPut(m, id, "fill-extrusion-color", farC); mapPut(m, id, "visibility", sat ? "none" : "visible");
      });
      if (m.getLayer("olnu-mb3d")) mapPut(m, "olnu-mb3d", "fill-extrusion-color", ["case", ["boolean", ["feature-state", "hl"], false], "#ffb020", ["boolean", ["feature-state", "sel"], false], "#8fd8ff", col]);
      return true;
    } catch (e) { try { console.warn("olnu map3d", e && e.message); } catch (x) {} return false; }
  }
  var flushT = 0, flushN = 0, syncT = 0, syncN = 0, houseSig = "";
  function soon() { flushN = 0; clearTimeout(flushT); flushT = setTimeout(flush, 60); }
  function flush() {
    var m = glMap(); if (!on || !m) return;
    // "Style not loaded" is normal for a moment after a change of the map style. The call was dropped then, and the next one came with the next poll, 20-30 s later: Mapbox's houses hidden and ours not drawn = a town
    // without houses (found 1 Jan 2027 by houses-map-pw). So look again every 250 ms, 60 s at most.
    if (!styled(m)) { clearTimeout(flushT); if (++flushN < 240) flushT = setTimeout(flush, 250); return; }
    if (!ensure(m)) return;
    try {
      if (!dirtyB && !dirtyH) return;
      mbHouses(m);   // first decide who draws the houses here
      var bf = buildBars(), sig = barHouses.map(function (x) { return x.id + ":" + x.bb.join(","); }).join("|");
      if (dirtyH || sig !== houseSig) {
        var hs = buildHouses(); m.getSource("olnu-houses").setData(hs.fc); houseSig = sig;
        if (hs.changed) bf = buildBars();
      }
      var bs = m.getSource("olnu-bars3d"), bt = JSON.stringify(bf); if (bs._pn !== bt) { bs._pn = bt; bs.setData(bf); }   // each poll comes here; the same bars = nothing to send, no new picture
      dirtyB = dirtyH = false; roofs(m);
    } catch (e) {}
  }

  /* ---------- Mapbox's own buildings: highlight under bars, density check ---------- */
  // How high is Mapbox's own house at this bar: 0 = none there. Asked in the outlines, not by pixel: in a tilted view another house often stands in front of
  // the point (Stockholm, 2 Jan 2027: orange walls under a blue roof). A house of several parts: the highest one that lies under the warm part.
  function mbTop(bar) {
    var at = function (p) { return ((mbGrid || {})[Math.floor(p[1] / GC[0]) + "_" + Math.floor(p[0] / GC[1])] || []).filter(function (r) { return inRing(p, r); }); }, top = function (L, h) { return L.reduce(function (n, r) { return Math.max(n, r.h || 0); }, h); };
    var pt = [bar.lng, bar.lat], b = bodies.filter(function (x) { return x.id === bar.id; })[0], c = b && centre(b.ring), h = top(at(pt), c ? top(at(c), 0) : 0); if (!h || !b) return h;
    return b.ring.slice(0, 16).reduce(function (n, q) { return top(at([(q[0] * 3 + c[0]) / 4, (q[1] * 3 + c[1]) / 4]), n); }, h);
  }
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
          // bar point (then ours is left out and the warm coat goes over it). A neighbour never counts.
          var hh = mbTop(bar); if (hh > 0) hNow[bar.id] = Math.min(Math.round(hh * 10) / 10, 60);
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
        var b = bbox([r]); r.h = f.properties ? +(f.properties.height || f.properties.render_height || 0) : 0;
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
      m.on("sourcedata", function (e) { if ((!roofsOn || !barsOn) && e && e.isSourceLoaded && window.HOUSES3D && (e.sourceId === window.HOUSES3D.SRC || e.sourceId === window.HOUSES3D.BAR_SRC) && glMap() === m) { clearTimeout(rfT); rfN = 0; rfT = setTimeout(function () { mbHouses(m); roofsIdle(m); }, 150); } });
      var mvT = 0; m.on("move", function () { var t = Date.now(); if (on && lmList.length && t - mvT > 300 && glMap() === m) { mvT = t; roofs(m); } });   // a long drag: the next houses in time
      m.on("moveend", function () { if (glMap() === m) settle(150); });
      m.on("style.load", function () { if (glMap() === m) { roofsOn = barsOn = false; if (window.HOUSES3D) window.HOUSES3D.reset(); dirtyB = dirtyH = true; mbStates = []; mbHasBar = {}; mbH = {}; mbSig = ""; mbGrid = null; mbHid = null; mbOp = {}; setTimeout(sync, 0); } });
      m.on("idle", function () { clearTimeout(idleT); idleT = setTimeout(onIdle, 250); });
    }
    gm = m;
    if (!styled(m)) {   // not only "idle": it can wait 40 s while the season lights twinkle
      clearTimeout(syncT); if (++syncN < 200) syncT = setTimeout(sync, 300); else m.once("idle", sync); return;
    }
    syncN = 0;
    if (!ensure(m)) { setOn(false); return; }
    setOn(true);
    dirtyB = dirtyH = true; update(); flush();
  }

  /* ---------- tap: a lit 3D house = that bar's sheet ---------- */
  // the warm house under a point of the screen: its ground, its walls or its roof (js/houses-gl.js draws it, so the map cannot be asked)
  function bodyAt(m, p) {
    var q = [p.x, p.y], hit = null; if (m.getZoom() < HOUSE_Z - 1) return null;
    bodies.forEach(function (b) {
      if (hit) return; var at = function (h) { return b.ring.map(function (c) { var s = m.project(c, h); return [s.x, s.y]; }); }, lo = at(0), hi = at(b.h);
      if (inRing(q, lo) || inRing(q, hi)) { hit = b; return; } for (var i = 0; i + 1 < lo.length; i++) if (inRing(q, [lo[i], lo[i + 1], hi[i + 1], hi[i], lo[i]])) { hit = b; return; }
    });
    return hit;
  }
  function onClick(e) {
    var m = glMap(); if (!on || !m || !e || !e.latlng) return;
    if (e.originalEvent && e.originalEvent._olnuGl) return;   // glmap: a GL bar marker took this tap
    if (window.GLBARS && GLBARS.tappedAt && performance.now() - GLBARS.tappedAt() < 400) return;   // glfix: the same tap (else BARLIT.open toggles the sheet shut)
    try {
      var p = m.project([e.latlng.lng, e.latlng.lat]);
      var hit = m.queryRenderedFeatures([[p.x - 3, p.y - 3], [p.x + 3, p.y + 3]], { layers: ["olnu-arena-3d", "olnu-bar-house", "olnu-bars-body", "olnu-bars-3d", "olnu-bars-glow"].filter(function (l) { return m.getLayer(l); }) }).filter(function (f) { return f.properties && f.properties.id; })[0];
      if (!hit) { var wb = bodyAt(m, p); if (wb) hit = { properties: { id: wb.id, k: "bar" } }; }
      if (!hit && mbStates.length) {   // a bar / arena in Mapbox's own (highlighted) house
        var tgt = isStd(m) ? { target: { featuresetId: "buildings", importId: "basemap" } } : { layers: ["olnu-mb3d"] };
        var fs = m.queryRenderedFeatures([[p.x - 2, p.y - 2], [p.x + 2, p.y + 2]], tgt);
        mbStates.forEach(function (x) { if (!hit && fs.some(function (f) { return f.id === x.f.id; })) hit = { properties: { id: x.id, k: x.arena ? "arena" : "house" } }; });
      }
      if (!hit && window.ARENA3D) { var aid = window.ARENA3D.at(m, p); if (aid) hit = { properties: { id: aid, k: "arena" } }; }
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
      document.addEventListener("basemap:light", function () { var m = glMap(); if (on && m) { try { ensure(m); roofs(m); } catch (e) {} } });   // sunrise and sunset: the houses follow the ground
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
      var m = glMap(), o = { on: on, htiles: Object.keys(htiles).length, ltiles: Object.keys(ltiles).length, btiles: Object.keys(btiles).length, lm: lmList.length, mbHid: mbHid, roofsOn: roofsOn, barsOn: barsOn, roofs: window.HOUSES3D ? window.HOUSES3D._state() : null, mbHas: Object.keys(mbHasBar), mbCover: mbSig ? mbSig.split(",").length : 0 };
      try {
        o.houses = m && m.getSource("olnu-houses") ? m.getSource("olnu-houses")._data.features.length : 0;
        var bf = m && m.getSource("olnu-bars3d") ? m.getSource("olnu-bars3d")._data.features : [];
        o.bars = bf.filter(function (f) { return f.properties.k !== "arena"; }).map(function (f) { return f.properties.k + ":" + f.properties.id + ":" + f.properties.st + ":" + (f.properties.h != null ? f.properties.h : 0); });
        o.arenas = bf.filter(function (f) { return f.properties.k === "arena"; }).map(function (f) { return f.properties.id + ":" + f.properties.sp + ":" + f.properties.lv; });
        o.mbH = mbH; o.layers = ["olnu-houses-3d", "olnu-bars-3d", "olnu-bars-body", "olnu-bar-house", "olnu-bars-glow", "olnu-arena-3d", "olnu-mb3d"].filter(function (l) { return m && m.getLayer(l); });
      } catch (e) { o.err = e.message; }
      return o;
    },
    _cand: function (id) { return cands.filter(function (x) { return x.id === id; })[0] || null; },
    _sync: sync, _flush: flush,
    // is the house with this first corner drawn as a true house now (js/houses-gl.js)?
    _has: function (p) { return !!(window.HOUSESGL && window.HOUSESGL.has(p)); }, _bodyAt: function (x, y) { var b = bodyAt(glMap(), { x: x, y: y }); return b && b.id; }
  };
})();
