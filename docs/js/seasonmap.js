/* PintsNow — SEASON MAP (lane seasons, owner I-115 / I-117 / I-120). window.PNSeasonMap. Decorations INSIDE the Mapbox GL
   map (they move with it in the same frame) + the season palettes. Store builds: allowed (no drinking celebration in them).
   - Palettes (Standard style config): "snow has fallen" (snow depth > 2 cm) for Natt and Skymning (still a night map; pins and
     street light stand out), autumn parks (October), fresh spring green (April, May). Restored when the season ends.
   - Christmas: the drawn tree (a symbol that always faces you; 3 twinkle frames) on the best shopping street of the town in
     view; the REAL 3D tree (js/../season/tree.glb, made by scripts/make-tree-glb.mjs) in the tilted view (pitch > 25) in its
     place. Strings of light hang between the houses over that street: js/strings3d.js draws them (I-198). Advent candles (1-4 lit) and the Lucia
     crown (13 Dec) at the churches. 13 January 18:00 (Tjugondag Knut, js/seasoncal.js treeout): the lights are out and the tree lies on
     the street; a tap throws it out of the picture. Lunar New Year: red lanterns on the same wires.
     Each piece stands only in the countries of its row in js/seasoncal.js (the map tiles say in which country a road is). NO hand lists: the streets, churches and parks come from the map tiles that are ALREADY
     loaded (the Standard style's own vector source, read with querySourceFeatures, as js/barlight.js does), so it works in
     every town at once.
   - Midsummer poles (one damped swing) + flowers in the parks; Valborg fires 18:00 - 01:00 (8 s of flame, then still);
     autumn leaves in the parks; light beams over bars with 15+ people (tilted view only).
   - RULE (owner 15 Nov: "as long as it doesn't cover any bars"): every piece sits UNDER every bar layer (before the first
     olnu bar layer), is never placed within 45 m of a bar, and is hidden when its box on screen touches a bar icon, a bar
     name, my marker or any DOM pin (faces, people) — checked again after every move / zoom / tilt, and when a DOM pin comes,
     goes or moves while the map stands still (seasonsfix 24 Nov: a pin that came with a poll stayed under the tree). T-63
     (review 13 Dec, FX-12): no decoration below zoom 15 (at ~14 the crown and the tree touched my marker). The 3D
     tree follows the same hidden flag at once.
   - Every motion ends: twinkle / flame / swing run 40 s at most after the map opens or the season changes, then stand still.
   - "Levande karta: av" = no decorations, no palette (js/alive.js pn_alive_off). Kill switch: PNSeason.off(). */
(function () {
  "use strict";
  var W = window, D = W.document, PI = Math.PI;
  var SRC = "pn-ss", SRC_P = "pn-ss-parks", SRC_M = "pn-ss-tree3d";
  var L_PARK = "pn-ss-park", L_GLOW = "pn-ss-glow", L_TREE = "pn-ss-glow-tree", L_SYM = "pn-ss-deco", L_MODEL = "pn-ss-tree3d", MODEL = "pn-ss-tree";
  var BAR_LAYERS = ["olnu-place", "olnu-bar-dote", "olnu-bar-dot", "olnu-bar-dotb1", "olnu-bar-dotb2", "olnu-bar-lbl", "olnu-bar-full"];
  var CLS = ["street", "street_limited", "pedestrian", "primary", "secondary", "tertiary"];
  var EMPTY = { type: "FeatureCollection", features: [] };
  var map = null, gm = null, hooked = null, cur = null, town = null, feats = [], parks = [], buildT = 0, animT = 0, animEnd = 0, frame = 0, swingT0 = 0;
  var pal = { on: "", orig: {} }, made = {}, sig = "", lastBuild = 0, treeAt = {}, pend = 0, pinT = 0, mo = null, moOn = null;
  var stats = { builds: 0, ms: 0, roads: 0, churches: 0, parks: 0, feats: 0, hidden: 0, street: "", tree: null, palette: "", model: false, anim: 0 };
  function S() { return W.PNSeason; }
  function glm() { try { var b = W.BASEMAP; return b && b.isMapbox && b.isMapbox() && b.mapbox() ? b.mapbox().getMapboxMap() : null; } catch (e) { return null; } }
  function allowed() { var s = S(); return !!(s && !s.off() && s.alive()); }
  // does today draw anything on the map? (normal days: no tile reading at all)
  function needed(m) { var M = cur && cur.map; return !!(M && allowed() && (M.tree || M.lights || M.treeout || M.lanterns || M.advent || M.lucia || M.midsummer || M.fire || M.autumn || cur.signs.length || (m && m.getPitch() > 30))); }
  // may this piece stand in the town in view? (js/seasoncal.js `at`: Valborg fires only in Sweden and Finland ...)
  function ok(k, T) { var M = cur.map; return !!M[k] && W.PNCal.here(M.at[k], cur.env, T.cc); }
  function frag(m) { try { return m.style && m.style.getFragmentStyle ? m.style.getFragmentStyle("basemap") || null : null; } catch (e) { return null; } }
  // the first layer with a height. The light of the Christmas tree lies on the ground below it, else it shines over the tree itself and over the walls
  function solid(m) { return (m.style._order || []).filter(function (id) { var l = m.getLayer(id); return !!l && l.slot === "middle" && /^(fill-extrusion|model|custom)$/.test(l.type); })[0]; }
  function before(m) { for (var i = 0; i < BAR_LAYERS.length; i++) if (m.getLayer(BAR_LAYERS[i])) return BAR_LAYERS[i]; return undefined; }
  function kx(lat) { return 111320 * Math.cos(lat * PI / 180); }
  function dist(a, b) { var dx = (a[0] - b[0]) * kx(a[1]), dy = (a[1] - b[1]) * 110540; return Math.sqrt(dx * dx + dy * dy); }

  /* ---------- palettes (Standard config) ---------- */
  var PAL = {
    // Industrial, Commercial, Education, Medical: the style darkens them by itself (js/basemap.js), these values end as #3b4054 and #4f4968
    // lane ground (1 Jan 2027): snow lies on roofs, parks and land, never on the water, and the amber still has its dark ground
    // (amber on snow land 2.0-2.3:1 before, 4.5-5.3 now). Roofs: js/houses3d.js. Values: research T9-maps, test mapcolours.test.mjs.
    // Snow is a clean, cool grey-blue in both styles (trees-c, 2 Jan 2027: "still violet"): Skymning has the hue of Natt and keeps its own light.
    snow: { "mb-night": { colorLand: "#343d53", colorGreenspace: "#4f5b72", colorWater: "#0f2341", colorBuildings: "#6c7790", colorRoads: "#4a536b", colorIndustrial: "#4f587d", colorCommercial: "#3406ef", colorEducation: "#3a57ca", colorMedical: "#4d5fa8" },
      "mb-dusk": { colorLand: "#3e4860", colorGreenspace: "#5a667e", colorWater: "#122750", colorBuildings: "#757f95", colorRoads: "#53607a", colorIndustrial: "#5a608c", colorCommercial: "#5217fb", colorEducation: "#525fd0", colorMedical: "#5d64b3" } },
    autumn: { "mb-night": { colorGreenspace: "#5d3e29" }, "mb-dusk": { colorGreenspace: "#684734" } },
    spring: { "mb-night": { colorGreenspace: "#305238" }, "mb-dusk": { colorGreenspace: "#385c42" } }
  };
  function palette(m, s) {
    var st = W.BASEMAP && W.BASEMAP.current ? W.BASEMAP.current() : "", want = "";
    if (allowed() && s) { if (s.wx && s.wx.fallen) want = "snow"; else if (s.map.autumn) want = "autumn"; else if (s.map.spring) want = "spring"; }
    var set = want && PAL[want][st] ? PAL[want][st] : null, key = want + "|" + st;
    if (key === pal.on) return;
    if (pal.st !== st) { pal.orig = {}; pal.st = st; }   // an other map style: js/basemap.js has just set its own colours, and the ones we kept belong to the style before
    try {
      Object.keys(pal.orig).forEach(function (k) { m.setConfigProperty("basemap", k, pal.orig[k]); });   // back to the style's own colours first
      pal.orig = {};
      if (set) Object.keys(set).forEach(function (k) { pal.orig[k] = m.getConfigProperty("basemap", k); m.setConfigProperty("basemap", k, set[k]); });
      pal.on = key; stats.palette = set ? want : "";
    } catch (e) { pal.on = ""; }
  }

  /* ---------- images ---------- */
  function img(m, name, kind, w, h, o) {
    if (m.hasImage(name)) return name;
    var a = W.PNArt && W.PNArt.map(kind, w, h, o); if (!a) return "";
    try { m.addImage(name, a.data, { pixelRatio: a.pixelRatio }); made[name] = 1; } catch (e) { return ""; }
    if (a.later) a.later(function (b) { try { if (b && m.hasImage(name)) m.updateImage(name, b.data); } catch (e) {} });   // a picture (the tree) comes a moment later
    return name;
  }
  function pattern(m, name, kind) {
    if (m.hasImage(name)) return name;
    var a = W.PNArt && W.PNArt.map(kind, 32, 32, {}); if (!a) return "";
    try { m.addImage(name, a.data, { pixelRatio: 2 }); } catch (e) { return ""; }
    return name;
  }

  /* ---------- layers (again after a style reload) ---------- */
  function ensure(m) {
    if (!m || !m.style || !m.style._loaded) return false;
    try {
      [SRC, SRC_P, SRC_M].forEach(function (id) { if (!m.getSource(id)) m.addSource(id, { type: "geojson", data: EMPTY, tolerance: 0 }); });
      var bf = before(m), Z = ["zoom"], SZ = function (k) { return ["*", k, ["coalesce", ["get", "sz"], 1]]; };
      if (!m.getLayer(L_PARK)) m.addLayer({ id: L_PARK, type: "fill", source: SRC_P, slot: "middle", minzoom: 13, paint: { "fill-pattern": ["get", "pat"], "fill-opacity": ["interpolate", ["linear"], Z, 13, 0, 14, 0.55, 17, 0.75] } });   // slot "middle": under the labels
      [[L_GLOW, "!="], [L_TREE, "=="]].forEach(function (g) {
        var l = { id: g[0], type: "circle", source: SRC, minzoom: 15, filter: ["all", ["!=", ["get", "h"], 1], ["has", "glow"], [g[1], ["get", "k"], "tree"]],
          paint: { "circle-color": ["to-color", ["get", "glow"]], "circle-blur": 1, "circle-pitch-alignment": "map", "circle-emissive-strength": 1,
            "circle-radius": ["interpolate", ["exponential", 2], Z, 13, 6, 16, 34, 18, 120], "circle-opacity": 0.45 } }, low = g[0] === L_TREE && frag(m);
        if (low) l.slot = "middle"; if (!m.getLayer(g[0])) m.addLayer(l, low ? solid(m) : bf);
      });
      if (!m.getLayer(L_SYM)) m.addLayer({ id: L_SYM, type: "symbol", source: SRC, minzoom: 15, filter: ["all", ["!=", ["get", "h"], 1], ["!=", ["get", "k"], "beam"]],
        layout: { "icon-image": ["get", "img"], "icon-anchor": "bottom", "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-pitch-alignment": "viewport", "icon-rotation-alignment": "viewport",
          "icon-size": ["interpolate", ["linear"], Z, 13, SZ(0.32), 15, SZ(0.55), 17, SZ(0.9), 19, SZ(1.3)], "symbol-sort-key": ["get", "sk"] },
        paint: { "icon-emissive-strength": 1 } }, bf);
      if (!m.getLayer("pn-ss-beam")) m.addLayer({ id: "pn-ss-beam", type: "symbol", source: SRC, minzoom: 15, filter: ["all", ["!=", ["get", "h"], 1], ["==", ["get", "k"], "beam"]],
        layout: { "icon-image": ["get", "img"], "icon-anchor": "bottom", "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-pitch-alignment": "viewport", "icon-rotation-alignment": "viewport",
          "icon-size": ["interpolate", ["linear"], Z, 14, 0.5, 16, 0.85, 18, 1.2] }, paint: { "icon-emissive-strength": 1, "icon-opacity": 0.9 } }, L_GLOW);
    } catch (e) { try { console.warn("pn seasonmap", e && e.message); } catch (x) {} return false; }
    if (cur && cur.map.tree && allowed()) model(m);   // the 115 KB model is fetched only in the Christmas period
    return true;
  }
  // the real 3D tree (tilted view only): addModel FIRST, then a model layer (a URL as model-id broke rendering in 3.32)
  function model(m) {
    if (!m.addModel || m.getLayer(L_MODEL)) return;
    try {
      if (!m.hasModel || !m.hasModel(MODEL)) m.addModel(MODEL, new URL("season/tree.glb", D.baseURI).href);
      // slot "middle": the houses hide it where they stand in front (depth), and every bar layer / pin is drawn above it
      m.addLayer({ id: L_MODEL, type: "model", source: SRC_M, slot: "middle", minzoom: 15, layout: { "model-id": MODEL, visibility: "none" },
        paint: { "model-scale": [1.7, 1.7, 1.7], "model-emissive-strength": 0.65, "model-cast-shadows": false } });
      stats.model = true;
    } catch (e) { stats.model = false; }
  }

  /* ---------- the town from the loaded tiles ---------- */
  function srcOf(m) {
    var fr = frag(m), st = fr || m.style, src = null;
    try { var Ls = st && st._layers ? st._layers : {}; Object.keys(Ls).some(function (id) { var l = Ls[id]; if (l && l.sourceLayer === "road" && l.source) { src = l.source; return true; } return false; }); } catch (e) {}
    return { fr: fr, src: src };
  }
  function q(m, sl, filter) {
    var hook = W.__PN_SEASON_TILES; if (typeof hook === "function") return hook(sl) || [];   // tests: { road | poi_label | landuse } → features
    var s = srcOf(m); if (!s.src) return [];
    try { return (s.fr || m).querySourceFeatures(s.src, filter ? { sourceLayer: sl, filter: filter } : { sourceLayer: sl }) || []; } catch (e) { return []; }
  }
  function lines(g) { return !g ? [] : g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : []; }
  function eatNear(c, r) {   // restaurants and cafés (js/bars.js, loaded for the view)
    var dy = r / 110540, dx = r / kx(c[1]), f = function (v) { return function () { return v; }; };
    try { return W.BARS.placesInBounds({ getSouth: f(c[1] - dy), getNorth: f(c[1] + dy), getWest: f(c[0] - dx), getEast: f(c[0] + dx) }, 600).map(function (b) { return [+b.lng, +b.lat, b.id]; }); } catch (e) { return []; }
  }
  function barsNear(c, r) {
    if (!W.BARS || !W.BARS.inBounds) return [];
    var dy = r / 110540, dx = r / kx(c[1]);
    try { return W.BARS.inBounds({ contains: function (ll) { var a = ll.lat != null ? ll.lat : ll[0], b = ll.lng != null ? ll.lng : ll[1]; return Math.abs(a - c[1]) < dy && Math.abs(b - c[0]) < dx; } }, 400)
      .map(function (b) { return [+b.lng, +b.lat, b.id]; }); } catch (e) { return []; }
  }
  function clearOf(p, bars, min) { for (var i = 0; i < bars.length; i++) if (dist(p, bars[i]) < min) return false; return true; }
  // the shopping streets, the best first: the named street with the most bars, restaurants and cafés along it (pedestrian streets count more),
  // in the view's town. A tram stop is a "pedestrian street" called A or B in the map data: the lights of Göteborg hung over the stops (2 Jan 2027)
  // A metre of pedestrian street counts 1, a bar 60, a restaurant or café 25. Long footpaths between homes are pedestrian too: without places a street gets
  // 60 for its metres at most. An old name of a main street (Storgatan, Kyrkogatan ...) decides in a village where we know no place. A road with much
  // traffic (primary, secondary: Sveavägen) counts half: nobody hangs lights there
  var MAIN = /^(stor(a )?(ny)?gat|kyrkogat|köpman|torggat|central|järnvägsg|stationsg|drottningg|kungsg|nygat|gågat|(västra |östra )?långgat)/i;
  function walkers(o, n, any) { return any ? Math.min(o.ped, 60 + 60 * n) : o.ped; }
  function streets(roads, bars, eat) {
    var by = {}, had = {};
    roads.forEach(function (f) {
      var p = f.properties || {}, n = p.name; if (!n || n.length < 3 || p.type === "platform" || CLS.indexOf(p.class) < 0) return;
      var o = by[n] || (by[n] = { name: n, ls: [], len: 0, ped: 0, big: 0, bars: {}, eat: {} });
      lines(f.geometry).forEach(function (l) {
        if (l.length < 2 || had[n + pieceKey(l)]) return; had[n + pieceKey(l)] = 1; o.ls.push(l);
        for (var i = 1; i < l.length; i++) { var d = dist(l[i - 1], l[i]); o.len += d; if (p.class === "pedestrian") o.ped += d; if (/^(primary|secondary)$/.test(p.class)) o.big += d; }
        var b = l.reduce(function (q, c) { return [Math.min(q[0], c[0]), Math.min(q[1], c[1]), Math.max(q[2], c[0]), Math.max(q[3], c[1])]; }, [180, 90, -180, -90]), X = 45 / kx(b[1]), Y = 45 / 110540;
        [[bars, o.bars, 45], [eat, o.eat, 30]].forEach(function (k) { for (var j = 0, c; j < k[0].length; j++) { c = k[0][j]; if (c[0] > b[0] - X && c[0] < b[2] + X && c[1] > b[1] - Y && c[1] < b[3] + Y && beside(l, c) < k[2]) k[1][c[2]] = 1; } });
      });
    });
    return Object.keys(by).map(function (n) { var o = by[n], nb = Object.keys(o.bars).length, ne = Object.keys(o.eat).length; o.calm = 1 - 0.5 * o.big / (o.len || 1); o.score = (nb * 60 + ne * 25 + walkers(o, nb + ne, bars.length + eat.length)) * o.calm + Math.min(o.len, 600) * 0.05 + (MAIN.test(n) ? 30 : 0); return o; }).filter(function (o) { return o.len > 60; }).sort(function (a, b) { return b.score - a.score; });
  }
  function beside(l, b) {   // metres from a place to the nearest point of a street
    for (var best = 1e9, X = kx(b[1]), i = 1; i < l.length; i++) { var ax = (l[i - 1][0] - b[0]) * X, ay = (l[i - 1][1] - b[1]) * 110540, dx = (l[i][0] - l[i - 1][0]) * X, dy = (l[i][1] - l[i - 1][1]) * 110540, q = dx * dx + dy * dy, u = q ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / q)) : 0; best = Math.min(best, Math.sqrt(Math.pow(ax + dx * u, 2) + Math.pow(ay + dy * u, 2))); }
    return best;
  }
  // it stays: a look at the lake loads only a part of the streets, and the tree, the lights and the lanterns jumped to an other street.
  // The best street read so far within 1 km of the view wins; a later reading must be better to take its place
  var shops = [], known = [];
  // one street is one object with one key, whether it is the shopping street or the second one: else it gets two strings of light, one over the other
  function same(o) {
    var x = known.filter(function (k) { return k.name === o.name && k.ls.some(function (l) { return dist(l[0], o.ls[0][0]) < 3000; }); })[0]; if (x) { if (x !== o) more(x, o); return x; }
    o.key = o.name + known.length; known.push(o); return o;
  }
  function shop(st, C) {
    var o = shops.filter(function (x) { return x.ls.some(function (l) { return l.some(function (p) { return dist(p, C) < 1000; }); }); }).sort(function (a, b) { return b.score - a.score; })[0];
    if (o && st && o.name === st.name) { more(o, st); return o; }
    if (!st || (o && o.score >= st.score)) return o || null;
    st = same(st); if (shops.indexOf(st) < 0) shops.push(st); return st;
  }
  // a city has more than one: two more streets with at least a third of the life of the best one get strings of light too (they have no tree). A
  // place counts for one street only, the better one: else the back street gets its lights from the bars of the avenue
  function square(o) { return /(torg|torget|plats|platsen|plan)$/i.test(o.name); }   // no street: a zigzag over a square is a tangle. The tree can stand there, the lights hang in the best street
  function sides(best, st) {
    var used = {}, out = [], left = best.filter(function (o) { return o.name !== st.name && !square(o); });
    if (square(st) && left[0]) { take(left[0]); out.push(left.shift()); }
    function take(o) { [o.bars, o.eat].forEach(function (k) { Object.keys(k).forEach(function (id) { used[id] = 1; }); }); }
    function own(o) { var n = function (k) { return Object.keys(k).filter(function (id) { return !used[id]; }).length; }, a = n(o.bars), b = n(o.eat); return a + b < 2 ? 0 : (a * 60 + b * 25 + Math.min(walkers(o, a + b, 1), 700)) * o.calm; }
    best.forEach(function (o) { if (o.name === st.name) take(o); });
    while (out.length < 2 && left.length) { left.sort(function (a, b) { return own(b) - own(a); }); var o = left.shift(); if (own(o) < Math.max(250, st.score / 3)) break; take(o); out.push(o); }
    return out.map(same);
  }
  function pieceKey(l) { return l.length + "|" + l[0].join() + "|" + l[l.length - 1].join(); }   // the same piece comes from several tiles
  // the same street, read again with more tiles: it grows, so the strings of light go on to its end
  function more(o, st) { var seen = {}; o.ls.forEach(function (l) { seen[pieceKey(l)] = 1; }); st.ls.forEach(function (l) { var k = pieceKey(l); if (!seen[k] && o.ls.length < 160) { seen[k] = 1; o.ls.push(l); } }); o.score = Math.max(o.score, st.score); }
  // points every `step` metres along the street lines (deduped: the same line comes from several tiles)
  function walk(ls, step, cap) {
    var out = [], seen = {}, used = 0;
    ls.forEach(function (l) {
      var k = l.length + "|" + l[0][0].toFixed(5) + "|" + l[l.length - 1][0].toFixed(5); if (seen[k]) return; seen[k] = 1;
      var acc = step / 2;
      for (var i = 1; i < l.length && used < cap; i++) {
        var a = l[i - 1], b = l[i], d = dist(a, b); if (!d) continue;
        while (acc <= d && used < cap) { var u = acc / d; out.push({ p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], dx: (b[0] - a[0]) * kx(a[1]) / d, dy: (b[1] - a[1]) * 110540 / d }); acc += step; used += step; }
        acc -= d;
      }
    });
    return out;
  }
  function centroid(g) {
    var r = g && (g.type === "Polygon" ? g.coordinates[0] : g.type === "MultiPolygon" ? g.coordinates[0][0] : null); if (!r || r.length < 3) return null;
    var x = 0, y = 0, a = 0; for (var i = 0; i < r.length - 1; i++) { var c = r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; a += c; x += (r[i][0] + r[i + 1][0]) * c; y += (r[i][1] + r[i + 1][1]) * c; }
    if (!a) return null; return { p: [x / (3 * a), y / (3 * a)], area: Math.abs(a / 2) * kx(r[0][1]) * 110540 };
  }
  // read the town once per view (cached by a 0.02° cell and 500 m): streets, churches, parks
  function readTown(m) {
    var c = m.getCenter(), cell = (Math.round(c.lat * 50) / 50) + "," + (Math.round(c.lng * 50) / 50), z = m.getZoom();
    if (town && town.cell === cell && (town.z >= 14 || z < 14) && dist(town.C, [c.lng, c.lat]) < 500) return town;
    var t0 = W.performance.now(), C = [c.lng, c.lat], bars = barsNear(C, 1500);
    var roads = q(m, "road", ["match", ["get", "class"], CLS, true, false]), pois = q(m, "poi_label"), lu = q(m, "landuse");
    var eat = eatNear(C, 1500), best = streets(roads, bars, eat), st = shop(best[0], C), side = st ? sides(best, st) : [];
    var ch = [], seen = {};
    pois.forEach(function (f) { var p = f.properties || {}, g = f.geometry; if (!g || g.type !== "Point" || !(p.maki === "religious-christian" || (p.class === "religion" && !p.maki))) return;
      var k = (p.name || "") + g.coordinates[0].toFixed(4); if (seen[k]) return; seen[k] = 1; ch.push({ p: g.coordinates, name: p.name || "", d: dist(g.coordinates, C) }); });
    ch.sort(function (a, b) { return a.d - b.d; });
    var pk = []; seen = {};
    lu.forEach(function (f) { var p = f.properties || {}; if (p.class !== "park" && p.class !== "grass") return; var ce = centroid(f.geometry); if (!ce) return; var k = ce.p[0].toFixed(4) + ce.p[1].toFixed(4); if (seen[k]) return; seen[k] = 1;
      pk.push({ f: f, p: ce.p, area: ce.area, cls: p.class, d: dist(ce.p, C) }); });
    var cc = ""; roads.some(function (f) { cc = (f.properties || {}).iso_3166_1 || ""; return !!cc; });   // the country of the view
    town = { cell: cell, z: z, cc: cc, st: st, side: side, ch: ch.slice(0, 3), parks: pk, bars: bars, eat: eat, roads: roads, C: C, at: Date.now(), n: roads.length + pois.length + lu.length };
    stats.roads = roads.length; stats.churches = ch.length; stats.parks = pk.length; stats.street = st ? st.name : ""; stats.ms = Math.round(W.performance.now() - t0);
    return town;
  }

  /* ---------- the pieces of today ---------- */
  function build() {
    var m = gm; if (!m || !cur) return;
    stats.builds++; lastBuild = Date.now();
    var s = cur, M = s.map, f = [], pp = [], mdl = [], hang = null;
    if (!needed(m) || m.getZoom() < 12.5) { if (feats.length || parks.length) push(m, f, pp, mdl); if (!needed(m)) strings(m, null); return; }
    var T = readTown(m), bars = T.bars, out = ok("treeout", T); if (W.PNMapObj) { W.PNMapObj.country(T.cc); }
    // Christmas: the tree on the shopping street (45 m from every bar), light strings across it
    if ((ok("tree", T) || out) && T.st) {
      var pts = walk(T.st.ls, 10, 900), best = null, cen = [0, 0], nb = 0, cands = [], R = pinRects(m);
      bars.forEach(function (x) { if (dist(x, T.C) < 600) { cen[0] += x[0]; cen[1] += x[1]; nb++; } }); cen = nb ? [cen[0] / nb, cen[1] / nb] : T.C;
      // on the street itself (open space: the 3D tree is not inside a house)
      pts.forEach(function (q2) { [0, 5, -5].forEach(function (o) { var side = [q2.p[0] - q2.dy * o / kx(q2.p[1]), q2.p[1] + q2.dx * o / 110540];
        if (clearOf(side, bars, 70)) cands.push({ sc: dist(side, cen), p: side }); }); });
      cands.sort(function (a, b2) { return a.sc - b2.sc; });
      // the nearest free spot: its box on screen touches no pin now (the rule), else the nearest one (then it is hidden)
      // the tree keeps its spot in this town (it must not jump on zoom); a new pick only in a new town
      var tk = T.st.key; if (treeAt[tk]) best = treeAt[tk];
      for (var ci = 0; ci < Math.min(60, cands.length) && !best; ci++) if (!hit(boxOf(m, F(cands[ci].p, { k: "tree" })), R)) best = cands[ci];
      best = best || cands[0]; if (best && m.getZoom() >= 14.5) treeAt[tk] = best;
      if (best && out) { best = lying(best, cands); if (!thrown()) f.push(F(best.p, { k: "treedown", img: "ss-treedown", sk: 1 })); stats.tree = best.p; }   // Knut: it lies there until somebody throws it out
      else if (best) { f.push(F(best.p, { k: "tree", img: "ss-tree-0", glow: "#ffcf7a", sk: 1 })); mdl.push(F(best.p, { k: "tree3d" })); stats.tree = best.p; }
      if (ok("lights", T)) hang = { tree: best && !out ? best.p : null };
    }
    if (!hang && ok("lanterns", T)) hang = { tree: null, lanterns: true };   // Lunar New Year: red lanterns on the same wires (only in the tilted view: from above they were a row of red dots, like alarms)
    // Advent candles / the Lucia crown at the churches
    var lucia = ok("lucia", T); if (lucia || ok("advent", T)) T.ch.forEach(function (c, i) { if (!clearOf(c.p, bars, 35)) return;
      f.push(F(c.p, lucia ? { k: "lucia", img: "ss-lucia-0", glow: "#ffd27a", sz: 0.95, sk: 2 } : { k: "advent", n: M.advent, img: "ss-adv-" + M.advent + "-0", glow: "#ffd27a", sz: 0.9, sk: 2 })); });
    // Midsummer poles + flowers; Valborg fires; autumn leaves in the parks
    var big = T.parks.filter(function (p) { return p.area > 1500 && p.d < 1800; }).sort(function (a, b2) { return b2.area - a.area; });
    if (ok("midsummer", T)) big.slice(0, 3).forEach(function (p) { if (clearOf(p.p, bars, 45)) f.push(F(p.p, { k: "pole", img: "ss-pole-0", sz: 1, sk: 3 })); });
    if (ok("fire", T)) big.slice(0, 2).forEach(function (p) { if (clearOf(p.p, bars, 60)) f.push(F(p.p, { k: "fire", img: "ss-fire-0", glow: "#ff8a3a", sz: 1, sk: 3 })); });
    var pat = ok("midsummer", T) ? "ss-pat-flowers" : M.autumn ? "ss-pat-leaves" : "";
    if (pat) T.parks.forEach(function (p) { if (p.cls === "park") pp.push({ type: "Feature", geometry: p.f.geometry, properties: { pat: pat } }); });
    // light beams over very full bars (15+ people), tilted view only
    if (m.getPitch() > 30 && W.BARLIGHT && W.BARLIGHT._state) { var lit = W.BARLIGHT._state().lit || [], ids = {}; lit.forEach(function (x) { if (x.lv >= 3) ids[x.id] = 1; });
      bars.forEach(function (x) { if (ids[x[2]]) f.push(F([x[0], x[1]], { k: "beam", img: "ss-beam" })); }); }
    push(m, f, pp, mdl); strings(m, hang, T);
  }
  // the strings of light over the shopping street (js/strings3d.js finds the walls and draws them): the street, the other streets near it, the
  // places that they must not stand in front of
  function strings(m, h, T) {
    var S3 = W.STRINGS3D; if (!S3) return; if (!h || !T || !T.st) { S3.hide(); return; }
    S3.show([T.st].concat(T.side).filter(function (o) { return !square(o) && o.score > 31; }).map(function (st) {   // 31 = a road that is only long: no place, no pedestrian part, no name of a main street
      var other = [], big = []; T.roads.forEach(function (x) { var p = x.properties || {}; if (p.name !== st.name) lines(x.geometry).forEach(function (l) { if (l.length > 1) { other.push(l); if (/^(primary|secondary|tertiary)$/.test(p.class)) big.push(l); } }); });
      return { key: st.key, lines: st.ls, roads: other, big: big, bars: T.bars.concat(T.eat), tree: st === T.st ? h.tree : null, lanterns: !!h.lanterns, tiles: function (sl) { return q(m, sl); } };
    }));
  }
  // Knut: the tree lies 32 m or more from each restaurant: the dot of a restaurant takes the taps round it, and places come first
  function lying(best, cands) {
    var eat = []; try { eat = W.BARS.around(best.p[1], best.p[0], 400).places.map(function (x) { return [x.bar.lng, x.bar.lat]; }); } catch (e) {}
    function far(q) { return dist(q.p, best.p); }
    return [best].concat(cands.slice().sort(function (a, b) { return far(a) - far(b); })).filter(function (q) { return far(q) < 360 && clearOf(q.p, eat, 32); })[0] || best;
  }
  function thrown() { try { return W.localStorage.getItem("pn.knut") === String(cur.p.y); } catch (e) { return false; } }   // the tree is out (this phone, this year)
  function F(p, props) { return { type: "Feature", geometry: { type: "Point", coordinates: p }, properties: props }; }
  function push(m, f, pp, mdl) {
    feats = f; parks = pp;
    images(m, f);
    cull(m);
    try { m.getSource(SRC_P).setData({ type: "FeatureCollection", features: pp }); m.getSource(SRC_M).setData({ type: "FeatureCollection", features: mdl }); } catch (e) {}
    stats.feats = f.length;
    tilt(m);
    if (f.some(function (x) { return /tree|adv|lucia|pole|fire/.test(x.properties.k); })) anim(m, false);
  }
  function images(m, f) {
    var k = {}; f.forEach(function (x) { k[x.properties.k + (x.properties.n || "")] = x.properties; });
    if (k.tree) for (var i = 0; i < 3; i++) img(m, "ss-tree-" + i, "tree", 100, 132, { f: i });
    Object.keys(k).forEach(function (n) { if (/^advent/.test(n)) for (var i2 = 0; i2 < 3; i2++) img(m, "ss-adv-" + k[n].n + "-" + i2, "advent", 74, 84, { n: k[n].n, f: i2 }); });
    if (k.treedown) img(m, "ss-treedown", "treedown", 140, 74, {});
    if (k.lucia) for (i = 0; i < 3; i++) img(m, "ss-lucia-" + i, "lucia", 84, 76, { f: i });
    if (k.pole) for (i = 0; i < 9; i++) img(m, "ss-pole-" + i, "pole", 72, 124, { sw: (i - 4) * 3 });
    if (k.fire) for (i = 0; i < 12; i++) img(m, "ss-fire-" + i, "fire", 92, 112, { t: i / 12 * 2 });
    if (k.beam) img(m, "ss-beam", "beam", 90, 280, {});
    pattern(m, "ss-pat-flowers", "flowers"); pattern(m, "ss-pat-leaves", "leafpat");
  }

  /* ---------- the rule: nothing on a pin ---------- */
  function pinRects(m) {
    var out = [];
    try { if (W.GLBARS && W.GLBARS.on()) W.GLBARS.rects().forEach(function (r) { out.push([r.l, r.t, r.r, r.b]); }); } catch (e) {}
    try { var me = W.GLBARS._me(); if (me && me.px) out.push([me.px.x - me.px.r, me.px.y - me.px.r, me.px.x + me.px.r, me.px.y + me.px.r]); } catch (e) {}
    try { var c = m.getContainer(), cr = c.getBoundingClientRect();
      c.querySelectorAll(".leaflet-marker-icon").forEach(function (el) { if (el.offsetParent === null) return; var r = el.getBoundingClientRect(); if (r.width > 2 && r.width < 200) out.push([r.left - cr.left, r.top - cr.top, r.right - cr.left, r.bottom - cr.top]); }); } catch (e) {}
    return out;
  }
  var SIZE = { tree: [100, 132], treedown: [140, 74], advent: [74, 84], lucia: [84, 76], pole: [72, 124], fire: [92, 112] };
  function iconK(z) { var s = [[13, 0.32], [15, 0.55], [17, 0.9], [19, 1.3]]; for (var i = 1; i < s.length; i++) if (z <= s[i][0]) return s[i - 1][1] + (s[i][1] - s[i - 1][1]) * (z - s[i - 1][0]) / (s[i][0] - s[i - 1][0]); return 1.3; }
  function hit(a, R) { for (var i = 0; i < R.length; i++) { var r = R[i]; if (a[0] < r[2] && a[2] > r[0] && a[1] < r[3] && a[3] > r[1]) return true; } return false; }
  // the screen box of each piece (anchor bottom centre) against every pin box → h = 1 (hidden)
  function boxOf(m, x) {
    var p = m.project(x.geometry.coordinates), k = x.properties.k, sz = SIZE[k];
    if (!sz) { var r0 = 3; return [p.x - r0, p.y - r0, p.x + r0, p.y + r0]; }
    var s = iconK(m.getZoom()) * (x.properties.sz || 1), w = sz[0] * s, h = sz[1] * s;
    return [p.x - w / 2, p.y - h, p.x + w / 2, p.y];
  }
  var cullSig = "";
  function cull(m, quiet) {
    if (!m) return;
    var R = pinRects(m), hid = 0, sg = "";
    feats.forEach(function (x) { if (x.properties.k === "beam") return; var h = hit(boxOf(m, x), R) ? 1 : 0; x.properties.h = h; hid += h; sg += h; });
    stats.hidden = hid;
    // quiet (map "idle"): send only when a piece changed (else idle → setData → idle … would loop)
    if (quiet && sg === cullSig) return;
    cullSig = sg; stats.culls = (stats.culls || 0) + 1;
    try { m.getSource(SRC).setData({ type: "FeatureCollection", features: feats }); } catch (e) {}
    tilt(m);   // the 3D tree is hidden with the drawn one (it showed over a pin until the next build)
  }

  /* ---------- motion: twinkle, flame, swing (40 s at most, then still) ---------- */
  function anim(m, again) {
    if (animT && !again) return;
    var rm = S().reduced(); if (rm) { stillFrame(m); return; }
    if (!again) { animEnd = Date.now() + 40000; swingT0 = Date.now(); frame = 0; }
    W.clearTimeout(animT);
    animT = W.setTimeout(function step() {
      animT = 0; if (!gm || D.hidden) return;
      var now = Date.now(), el = now - swingT0, done = now > animEnd, lt = S().light(); frame++; stats.anim++;
      var fl = !lt && el < 8000 && feats.some(function (x) { return x.properties.k === "fire"; }), sw = !lt && el < 2600 && feats.some(function (x) { return x.properties.k === "pole"; });
      var f = done ? 0 : Math.floor(el / 900) % 3, sway = sw ? Math.round(4 + 4 * 0.95 * Math.exp(-1.25 * el / 1000) * Math.sin(5.4 * el / 1000)) : 4;
      try {
        m.setLayoutProperty(L_SYM, "icon-image", ["match", ["get", "k"], "tree", "ss-tree-" + f, "lucia", "ss-lucia-" + f, "advent", ["concat", "ss-adv-", ["to-string", ["get", "n"]], "-" + f],
          "pole", "ss-pole-" + Math.max(0, Math.min(8, sway)), "fire", "ss-fire-" + (fl ? frame % 12 : 3), ["get", "img"]]);
      } catch (e) {}
      if (!done) animT = W.setTimeout(step, fl || sw ? 85 : 900);
    }, 120);
  }
  function stillFrame(m) {
    try { m.setLayoutProperty(L_SYM, "icon-image", ["match", ["get", "k"], "tree", "ss-tree-0", "lucia", "ss-lucia-0", "advent", ["concat", "ss-adv-", ["to-string", ["get", "n"]], "-0"], "pole", "ss-pole-4", "fire", "ss-fire-3", ["get", "img"]]); } catch (e) {}
  }
  // the tilted view: the real 3D tree in place of the drawn one
  function tilt(m) {
    var up = m.getPitch() > 25 && feats.some(function (x) { return x.properties.k === "tree" && !x.properties.h; });
    try { if (m.getLayer(L_MODEL)) m.setLayoutProperty(L_MODEL, "visibility", up ? "visible" : "none");
      m.setFilter(L_SYM, ["all", ["!=", ["get", "h"], 1], ["!=", ["get", "k"], "beam"]].concat(up ? [["!=", ["get", "k"], "tree"]] : [])); } catch (e) {}
  }

  /* ---------- wiring ---------- */
  function need(delay) { pend = 1; W.clearTimeout(buildT); buildT = W.setTimeout(function () { (W.requestIdleCallback || function (f) { return W.setTimeout(f, 30); })(function () { pend = 0; build(); }, { timeout: 1200 }); }, delay == null ? 350 : delay); }
  // DOM pins come, go and move without a map "idle" (a poll, my position, Levande karta sparks): check the rule again then
  function isPin(n) { return !!(n && n.nodeType === 1 && n.classList && n.classList.contains("leaflet-marker-icon")); }
  function pinRec(r) {
    if (r.type === "attributes") return isPin(r.target);
    var L2 = [r.addedNodes, r.removedNodes];
    for (var j = 0; j < 2; j++) for (var i = 0; i < L2[j].length; i++) { var n = L2[j][i]; if (isPin(n) || (n.querySelector && n.querySelector(".leaflet-marker-icon"))) return true; }
    return false;
  }
  function pinsSoon(m) {
    if (pinT) return;
    pinT = W.setTimeout(function () { pinT = 0; if (gm !== m || (m.isMoving && m.isMoving())) return; cull(m, true); }, 150);   // moving: moveend builds + culls
  }
  function watchPins(m) {
    if (moOn === m || !W.MutationObserver) return;
    try { if (mo) mo.disconnect(); moOn = m;
      mo = new W.MutationObserver(function (recs) { if (!feats.length) return; for (var i = 0; i < recs.length; i++) if (pinRec(recs[i])) { pinsSoon(m); return; } });
      mo.observe(m.getContainer(), { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class"] }); } catch (e) {}
  }
  function hook(m) {
    if (!m || hooked === m) return; hooked = m; gm = m; town = null; pal = { on: "", orig: {} }; watchPins(m);
    m.on("style.load", function () { pal = { on: "", orig: {} }; town = null; W.setTimeout(function () { if (ensure(m)) { palette(m, cur); need(200); } }, 400); });
    m.on("moveend", function () { if (!needed(m) && !feats.length) return; need(250); });
    m.on("pitchend", function () { cull(m, true); tilt(m); need(100); });   // the boxes of the new view first (the 3D tree must not show over a pin)
    // pins come and go (a poll, a DOM pin mounts, a name gets placed): check the rule again when the map is still
    m.on("idle", function () {
      if (feats.length) cull(m, true);
      // more tiles came after the first read (a church, the real shopping street): read the town again, at most every 10 s
      if (town && needed(m) && Date.now() - town.at > 10000 && Date.now() - (town.re || 0) > 10000) { town.re = Date.now();
        (W.requestIdleCallback || function (f) { return W.setTimeout(f, 200); })(function () { if (!town) return; var n0 = town.n, t0 = town; town = null; var t2 = readTown(m); if (t2.n > n0) need(50); else town = t0; }, { timeout: 3000 }); }
    });
    m.on("sourcedata", function (e) { if (e && e.isSourceLoaded && !town && needed(m)) need(600); });
  }
  function check() {
    var m = glm(); if (!m || !(W.GLBARS && W.GLBARS.on && W.GLBARS.on())) return false;
    hook(m); if (!ensure(m)) return false;
    palette(m, cur); need(400); return true;
  }
  function onSeason(s) {
    var g2 = [s.key, s.map.advent, s.map.lucia, s.map.fire, s.map.fireworks, s.wx && s.wx.fallen, allowed(),
      s.map.treeout, s.map.lanterns, s.map.tree, s.map.autumn, s.map.spring, s.signs.length].join("|");
    cur = s; if (g2 === sig) return; sig = g2;
    if (gm) { if (s.map.tree && allowed()) model(gm); palette(gm, s); W.clearTimeout(animT); animT = 0; need(100); }
  }
  W.PNSeasonMap = {
    rebuild: function (k) { if (k && gm) { feats = feats.filter(function (x) { return x.properties.k !== k; }); cull(gm); } need(50); },   // js/seasoncard.js: piece k (the tree) flies out now: it leaves the map at once
    init: function (api) {
      map = api && api.map; if (!S()) return;
      cur = S().now(); S().on(onSeason);
      D.addEventListener("basemap:change", function () { W.setTimeout(check, 400); });
      var n = 0, t = W.setInterval(function () { if (check() || ++n > 120) W.clearInterval(t); }, 500);
    },
    stats: stats,
    rects: function () { var m = gm, out = []; if (!m) return out; feats.forEach(function (x) { if (x.properties.h) return; var b = boxOf(m, x); out.push({ k: x.properties.k, l: b[0], t: b[1], r: b[2], b: b[3] }); }); return out; },
    pins: function () { return gm ? pinRects(gm) : []; },
    feats: function () { return feats.map(function (x) { return { k: x.properties.k, h: x.properties.h || 0, p: x.geometry.coordinates }; }); },
    _build: function () { town = null; build(); return stats; },
    _streets: streets, _sides: sides, _shop: shop, _pending: function () { return !!(pend || pinT); },   // tests: a build or a pin check still waits
    _layers: function () { return [L_PARK, L_GLOW, L_TREE, L_SYM, L_MODEL, "pn-ss-beam"].filter(function (id) { return gm && gm.getLayer(id); }); }
  };
  if (W.PN && W.PN.mod) W.PN.mod("PNSeasonMap");
})();
