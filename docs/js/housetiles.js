/* PintsNow — HOUSETILES: the houses of every Swedish town, in very small map tiles. window.HOUSETILES, used by js/map3d.js.
   Owner 2 Jan 2027: "you can fix the buildings everywhere" and "I'm like always zooming around in Ludvika ... will it get saved on their
   device so they don't have to download it again?" Yes:
   - A tile (2.2 x 2.2 km) has its version in its address, so it never changes. The phone keeps it and never asks for it again. Only the
     small index (about 15 KB) is asked for news, in the background, and the news count from the next start.
   - The tiles of the place where the app was last time are read while the map is still starting (warm()).
   - Kept on the phone: at most MAX_MB. The home town and the town of the last visit always stay; the oldest others go first. "Logga ut" and
     "Glöm plats" (pn:forget-place) delete them all: they show which towns you looked at.
   - Format: scripts/lm-tile.mjs ("PNH1", about 15 bytes for a house). Made on the owner's computer from Lantmäteriet's files: outline, height,
     shape of the roof. No id, no address, no use of the house. Credit line: js/map3d.js lmCredit().
   - decode() gives the same GeoJSON features as docs/buildings3d had: properties h = top of the roof, r = roof code for Mapbox's layer, c = how to
     draw it (from its size and height, not from a register), and new: e = height of the walls, g = 1 when the roof is a guess, no = 1 when only js/housemesh.js can draw its roof (not Mapbox's layer). f.x = the blocks of
     the roof for js/housemesh.js: { s, w, kx (the flat system of the tile), th, o, list, of }.
     f.x.of = the large house that this small one belongs to (a garage, a low shop against it): js/houses3d.js skin() gives both the same colours.
   - No address (OLNU_CONFIG.HOUSES_URL empty), no answer, or no Cache: index() gives null and js/map3d.js uses the old files. */
(function () {
  "use strict";
  var W = window, CACHE = "pn-houses", META = "meta.json", MAX_MB = 50, D = [0.02, 0.04], KY = 110540, RAD = Math.PI / 180;
  var base = null, ixP = null, ix = null, sets = {}, mem = {}, memOrder = [], count = {}, MEM = [24, 30000], meta = null, metaT = 0, stats = { net: 0, phone: 0, bytes: 0, ms: 0, tiles: 0, err: "" };

  /* ---------- read a tile ---------- */
  function decode(b, key) {
    if (b[0] !== 80 || b[1] !== 78 || b[2] !== 72 || b[3] !== 1) throw new Error("not a house tile");
    var q = key.split("_"), F = { s: +q[0] * D[0], w: +q[1] * D[1], kx: 111320 * Math.cos((+q[0] + 0.5) * D[0] * RAD) }, p = 4, X = 0, Y = 0, out = [], n, i;
    function v() { var x = 0, m = 1, c; do { c = b[p++]; x += (c & 127) * m; m *= 128; } while (c > 127); return x; }
    function z() { var x = v(); return x % 2 ? -(x + 1) / 2 : x / 2; }
    function walk(x, y) { var m = v(), r = [[x / 10, y / 10]], j; for (j = 1; j < m; j++) { x += z(); y += z(); r.push([x / 10, y / 10]); } return r; }
    n = v();
    for (i = 0; i < n; i++) {
      var f = b[p++], shape = f & 3, code = (f >> 2) & 3, th = 0, k = 0, L = 0, D2 = 0, ring, holes = [], list = [], m, a, j; X += z(); Y += z();
      if (shape < 2 || code === 2) { a = b[p] | (b[p + 1] << 8); p += 2; th = ((a & 4095) / 4096) * Math.PI; k = a >> 12; }
      var c = Math.cos(th), s = Math.sin(th), at = function (u, w) { return [(X + u * c - w * s) / 10, (Y + u * s + w * c) / 10]; };
      if (shape === 0) { L = v(); D2 = v(); ring = [at(0, 0), at(L, 0), at(L, D2), at(0, D2)]; }
      else if (shape === 1) {
        m = v(); var u = 0, w = 0, d = 0, l; ring = [at(0, 0)];
        for (j = 0; j < m - 2; j++) { a = v(); l = Math.floor(a / 2); if (d === 0) u += l; else if (d === 1) w += l; else if (d === 2) u -= l; else w -= l; ring.push(at(u, w)); d = (d + (a % 2 ? 3 : 1)) % 4; }
        ring.push(d % 2 ? at(u, 0) : at(0, w));
      } else { ring = walk(X, Y); if (shape === 3) for (m = v(); m > 0; m--) { var hx = X + z(), hy = Y + z(); holes.push(walk(hx, hy)); } }
      var wall = v() / 10, top = wall;
      if (code === 1) list.push({ u0: 0, v0: 0, u1: L / 10, v1: D2 / 10, k: k, va: (f >> 5) & 3, e: wall, t: wall + v() / 10 });
      else if (code === 2) for (m = v(); m > 0; m--) { a = b[p++]; var u0 = z() / 10, v0 = z() / 10, lu = v() / 10, lv = v() / 10, e = wall + z() / 10; list.push({ u0: u0, v0: v0, u1: u0 + lu, v1: v0 + lv, k: a & 15, va: a >> 4, e: e, t: e + v() / 10 }); }
      for (j = 0; j < list.length; j++) if (list[j].t > top) top = list[j].t;
      var ft = feature(F, ring, holes, wall, top, !!(f & 16), code === 3, th, [X / 10, Y / 10], list); if (f & 128 && out.length) ft.x.of = out[out.length - 1].x.of || out[out.length - 1]; out.push(ft);
    }
    return { type: "FeatureCollection", features: out };
  }
  function feature(F, ring, holes, wall, top, guess, rim, th, o, list) {
    var ll = function (r) { var q = r.map(function (p) { return [F.w + p[0] / F.kx, F.s + p[1] / KY]; }); q.push(q[0].slice()); return q; }, g = ll(ring), m2 = area(ring), i, pit = null;
    for (i = 0; i < holes.length; i++) m2 -= area(holes[i]); for (i = 0; i < list.length; i++) if (list[i].k) { pit = list[i]; break; }
    var wide = pit ? Math.min(pit.u1 - pit.u0, pit.v1 - pit.v0) : Math.min(25, Math.sqrt(m2)), pr = { h: top, e: wall, c: look(m2, top, wide, !!pit) }, r = pit ? (pit.k > 12 ? (pit.k === 13 ? 2 : 3) : pit.k > 2 && pit.k < 9 ? 2 : 1) : rim ? 4 : 3;
    pr.r = r; if (guess) pr.g = 1; if (holes.length || ring.length > 8 || !oneTile(g)) pr.no = 1;   // no = Mapbox's own layer can perhaps not draw it (then it stays a plain block there): a house must never vanish
    return { type: "Feature", properties: pr, geometry: { type: "Polygon", coordinates: [g].concat(holes.map(ll)) }, x: { s: F.s, w: F.w, kx: F.kx, th: th, o: o, rim: rim, list: list } };
  }
  function area(r) { var s = 0, i, j; for (i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(s / 2); }
  // how to draw it: k shed or garage, b home or flats, v low hall or shop, s other large house. From size and height only.
  function look(m2, top, wide, pitched) { return (m2 < 32 && top < 6) || (m2 < 62 && top < 5) ? "k" : m2 > 700 && top < 13 && !pitched ? "v" : wide <= 17 && (pitched || top > 8 || m2 < 260) ? "b" : top < 13 ? "v" : "s"; }
  // does the outline stay inside one z14 tile of Mapbox (with the small edge that its building layer allows)?
  function oneTile(g) {
    var N = 16384, P = 163 / 8192, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, i; for (i = 0; i < g.length; i++) { var x = ((g[i][0] + 180) / 360) * N, s = Math.sin(g[i][1] * RAD), y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    var X = Math.floor(x0 + P), Y = Math.floor(y0 + P); return x1 <= X + 1 + P && y1 <= Y + 1 + P;
  }

  /* ---------- the index: which tiles exist ---------- */
  function keys(t, f) {   // "row:gap.length,gap;row:..." in base 36 (scripts/lm-sweden.mjs keysText)
    var y = 0; (t ? t.split(";") : []).forEach(function (r) { var a = r.split(":"), x = 0; y += parseInt(a[0], 36); a[1].split(",").forEach(function (q) { var g = q.split("."), l = g[1] ? parseInt(g[1], 36) : 1, i; x += parseInt(g[0], 36); for (i = 0; i < l; i++) f(y + "_" + (x + i)); x += l - 1; }); });
  }
  function use(j) { if (!j || j.v !== 1 || !Array.isArray(j.sets)) return null; var t = {}; sets = {}; j.sets.forEach(function (s) { if (/^[a-z0-9-]{1,24}$/.test(s[0])) keys(s[1], function (k) { t[k] = 1; sets[k] = s[0]; }); }); return (ix = { v: 1, d: D, t: t, n: j.n, lm: j.lm || {}, load: load }); }
  function place() { if (base === null) { var c = W.OLNU_CONFIG || {}, u = String(c.HOUSES_URL || ""); base = /^(https:\/\/|\.?\/|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(u) ? u.replace(/\/*$/, "/") : ""; } return base; }
  function store() { return W.caches ? W.caches.open(CACHE).catch(function () { return null; }) : Promise.resolve(null); }
  function net(name, opt) { return fetch(place() + name, opt || {}).then(function (r) { if (!r.ok) throw new Error(name + " " + r.status); return r; }); }
  function put(c, name, r) { return c ? c.put(place() + name, r).catch(function () {}) : Promise.resolve(); }
  function index() {
    if (ixP) return ixP; if (!place()) return (ixP = Promise.resolve(null));
    return (ixP = store().then(function (c) {
      var fresh = function () { return net("index.json", { cache: "no-cache" }).then(function (r) { put(c, "index.json", r.clone()); return r.json(); }); };
      return (c ? c.match(place() + "index.json") : Promise.resolve(null)).then(function (hit) { if (!hit) return fresh(); W.setTimeout(function () { fresh().catch(function () {}); }, 8000); return hit.json(); });
    }).then(use).catch(function (e) { stats.err = String(e && e.message); ixP = null; return null; }));
  }

  /* ---------- one tile: memory, phone, net ---------- */
  function load(key) {
    if (mem[key]) { touch(key); return mem[key]; } var t0 = W.performance.now(), name = sets[key] + "/" + key + ".bin", c = null, far = false;
    var p = (mem[key] = store().then(function (x) { c = x; return c ? c.match(place() + name) : null; }).then(function (hit) { far = !hit; return hit || net(name).then(function (r) { put(c, name, r.clone()); return r; }); })
      .then(function (r) { return r.arrayBuffer(); }).then(function (b) { var fc = decode(new Uint8Array(b), key); stats[far ? "net" : "phone"]++; if (far) stats.bytes += b.byteLength; stats.tiles++; count[key] = fc.features.length; touch(key); stats.ms = Math.round(W.performance.now() - t0); note(name, b.byteLength); return fc; }));
    touch(key); p.catch(function () { if (mem[key] === p) delete mem[key]; }); return p;
  }
  // read tiles in memory: at most MEM[0] of them and MEM[1] houses (the centre of Falun has 4 000 in one tile), never fewer than 6
  function touch(k) {
    var i = memOrder.indexOf(k), n; if (i >= 0) memOrder.splice(i, 1); memOrder.push(k);
    for (;;) { n = memOrder.reduce(function (a, q) { return a + (count[q] || 0); }, 0); if (memOrder.length <= 6 || (memOrder.length <= MEM[0] && n <= MEM[1])) return; delete mem[memOrder.shift()]; }
  }

  /* ---------- what stays on the phone ---------- */
  function pos(k) { try { var c = JSON.parse(W.localStorage.getItem(k) || "null"); return c && isFinite(c.lat) && isFinite(c.lng) ? [+c.lat, +c.lng, +c.z || 0] : null; } catch (e) { return null; } }
  function near(key, p, km) { var q = key.split("_"); return !!p && Math.abs((+q[0] + 0.5) * D[0] - p[0]) * 111 < km && Math.abs((+q[1] + 0.5) * D[1] - p[1]) * 111 * Math.cos(p[0] * RAD) < km; }
  function note(name, n) {
    var go = function () { meta[name] = [n, Math.floor(Date.now() / 864e5)]; W.clearTimeout(metaT); metaT = W.setTimeout(tidy, 6000); };
    if (meta) return go(); store().then(function (c) { return c ? c.match(place() + META) : null; }).then(function (r) { return r ? r.json() : {}; }).catch(function () { return {}; }).then(function (m) { if (!meta) meta = m && typeof m === "object" ? m : {}; go(); });
  }
  function tidy() {
    return store().then(function (c) {
      if (!c || !meta) return; var all = Object.keys(meta), sum = all.reduce(function (a, k) { return a + meta[k][0]; }, 0), home = pos("olnu.htPos"), cam = pos("olnu.cam"), keyOf = function (n) { return n.split("/")[1].replace(".bin", ""); };
      all.sort(function (a, b) { return meta[a][1] - meta[b][1]; }); var jobs = [], old = function (n) { return sets[keyOf(n)] !== n.split("/")[0]; };
      all.forEach(function (n) { var k = keyOf(n); if ((ix && old(n)) || (sum > MAX_MB * 1048576 && !near(k, home, 12) && !near(k, cam, 6))) { sum -= meta[n][0]; delete meta[n]; jobs.push(c.delete(place() + n)); } });   // an old version, or the oldest town
      return Promise.all(jobs).then(function () { return put(c, META, new W.Response(JSON.stringify(meta))); });
    }).catch(function () {});
  }
  function forget() { mem = {}; memOrder = []; meta = {}; try { if (W.caches) W.caches.delete(CACHE); } catch (e) {} }
  // the houses of the place that the map will open at (olnu.cam, js/app-map.js): read them now, the map needs them in a second
  function warm() {
    var p = pos("olnu.cam"); if (!p || p[2] < 13) return; index().then(function (x) { if (!x) return; var y = Math.floor(p[0] / D[0]), q = Math.floor(p[1] / D[1]), dy = p[0] / D[0] - y > 0.5 ? 1 : -1, dx = p[1] / D[1] - q > 0.5 ? 1 : -1; [[0, 0], [dy, 0], [0, dx], [dy, dx]].forEach(function (d) { var k = (y + d[0]) + "_" + (q + d[1]); if (x.t[k]) load(k).catch(function () {}); }); });
  }
  try { W.document.addEventListener("pn:forget-place", forget); } catch (e) {}
  W.HOUSETILES = { index: index, load: load, decode: decode, warm: warm, forget: forget, _keys: keys, _tidy: tidy, _state: function () { return Object.assign({ base: place(), kept: meta && Object.keys(meta).length, mb: meta && Math.round(Object.keys(meta).reduce(function (a, k) { return a + meta[k][0]; }, 0) / 1048.576) / 1000 }, stats); } };
  if (W.PN && W.PN.mod) W.PN.mod("HOUSETILES");
  warm();
})();
