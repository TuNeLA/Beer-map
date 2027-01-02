// js/trees3d.js + scripts/trees.mjs + docs/trees: every real tree of Ludvika (owner 1 Jan 2027: "make sure that the buildings are the best"; 2 Jan 2027,
// I-207: "if you can improve the 3D models for the trees"; reader trees-a: pink dots on the flat map from October to May).
// Real app code, no browser. The picture itself: tests/e2e/trees-pw.js (stub map, and the real map when there is a token).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadScript, DOCS } from "./load.mjs";
import { pack, unpack, houseGrid, build, CROWN, CLEAR } from "../../scripts/trees.mjs";

const PIT = [15.18679, 60.14997], kx = 111320 * Math.cos((60.15 * Math.PI) / 180), KY = 111319.5, dist = (a, b) => Math.hypot((a[0] - b[0]) * kx, (a[1] - b[1]) * KY * 1.0009);
const ix = JSON.parse(fs.readFileSync(path.join(DOCS, "trees/index.json"), "utf8")), bin = (k) => { const b = fs.readFileSync(path.join(DOCS, "trees", k + ".bin")); return new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const at = (x, y) => [PIT[0] + x / kx, PIT[1] + y / KY];

// a flat (or tilted: only the numbers) Mapbox map: enough for trees3d.js
function fakeMap(o) {
  const layers = {}, ev = {}, C = 512 * 2 ** o.z, mx = (l) => l / 360 + 0.5, my = (l) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (l * Math.PI) / 360)) / (2 * Math.PI);
  return { layers, ev, moved: 0, painted: 0, style: {}, getCenter: () => ({ lng: o.c[0], lat: o.c[1] }), getZoom: () => o.z, getPitch: () => o.pitch || 0, getBearing: () => o.turn || 0, getContainer: () => ({ clientWidth: 390, clientHeight: 844 }),
    unproject: ([x, y]) => ({ lng: (mx(o.c[0]) + (x - 195) / C - 0.5) * 360, lat: (Math.atan(Math.sinh(Math.PI * (1 - 2 * (my(o.c[1]) + (y - 422) / C)))) * 180) / Math.PI }),
    getLayer: (id) => layers[id], addLayer(l) { layers[l.id] = l; }, removeLayer(id) { delete layers[id]; }, moveLayer() { this.moved++; }, getStyle: () => ({ layers: [{ id: "names", type: "symbol" }] }), on(e, f) { ev[e] = f; }, triggerRepaint() { this.painted++; }, isMoving: () => false };
}
async function start(o = {}) {   // the tilted map in January if nothing else is said. o: z, c, pitch, tiles { key: Uint32Array }, bars [[lng, lat]], date [mo, d], snow, light, alive, extra
  const m = fakeMap({ z: o.z || 16, c: o.c || PIT, pitch: o.pitch === undefined ? 50 : o.pitch, turn: o.turn }), T = o.tiles || null, credits = {};
  const fetch = (u) => { const k = /trees\/([\d_]+)\.bin/.exec(u); if (!k) return Promise.resolve({ ok: true, json: () => Promise.resolve(T ? { t: Object.fromEntries(Object.keys(T).map((q) => [q, T[q].length])) } : ix) }); const a = T ? T[k[1]] : bin(k[1]); return Promise.resolve({ ok: !!a, arrayBuffer: () => Promise.resolve(a.buffer) }); };
  const d = o.date || [1, 10], bars = (o.bars || []).map((b) => ({ lng: b[0], lat: b[1] }));
  const w = loadScript("js/trees3d.js", Object.assign({ fetch, Uint32Array, Float32Array, Math, Date, Promise, performance: { now: () => 1 }, setInterval: (f) => { f(); return 0; }, clearInterval() {}, setTimeout, clearTimeout,
    BASEMAP: { isMapbox: () => true, mapbox: () => ({ getMapboxMap: () => m }), current: () => "mb-dusk", setExtraAttribution: (h, k) => { credits[k] = h; } },
    BARS: { inBounds: (b) => bars.filter((x) => b.contains([x.lat, x.lng])), placesInBounds: () => [] },
    PNSeason: { now: () => ({ wx: { fallen: !!o.snow } }), _parts: () => ({ mo: d[0], d: d[1] }), clock: () => 0, off: () => false, light: () => !!o.light, alive: () => o.alive !== false, reduced: () => !!o.still } }, o.extra));
  if (o.ls) w.localStorage.setItem(...o.ls);
  w.TREES3D.init({ map: {} }); await new Promise((r) => setTimeout(r, 30)); w.TREES3D._update(true);
  return { w, m, T3: w.TREES3D, trees: w.TREES3D._drawn(), st: w.TREES3D._state(), credits };
}
const pos = (t) => { const o = pack(t); return unpack(o.key, o.v); };   // where the file puts it
const one = (list) => { const t = {}; list.forEach((q) => { const p = pack(q); (t[p.key] || (t[p.key] = [])).push(p.v); }); return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Uint32Array.from(v)])); };

test("4 bytes hold a tree: place within 0.6 m, height within 0.3 m, kind, crown", () => {
  for (const t of [[15.18679, 60.14997, 12.4, "s", 3.4], [15.129206, 60.121181, 3.2, "b", 1.5], [15.244544, 60.17103, 37, "l", 6], [15.2, 60.15, 20, "p", 2.5]]) {
    const o = pack(t), u = unpack(o.key, o.v); assert.ok(dist(t, u) < 0.6, "place " + dist(t, u)); assert.ok(Math.abs(t[2] - u[2]) < 0.3); assert.equal(u[3], t[3]); assert.ok(Math.abs(u[4] - Math.min(5, t[4])) < 0.8 && CROWN.includes(u[4]));
  }
});
test("the files in docs/trees: the numbers of the index are right, and no tree stands on a house or at its wall", () => {
  const rings = [], dir = path.join(DOCS, "buildings3d"); let n = 0, bad = 0, wide = 0;
  for (const f of fs.readdirSync(dir)) if (/^lm-300[6-8]_(37[89]|380)\.json$/.test(f)) JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).features.forEach((q) => rings.push(q.geometry.coordinates[0]));
  assert.ok(rings.length > 2000); const near = houseGrid(rings);
  for (const k of Object.keys(ix.t)) { const a = bin(k); assert.equal(a.length, ix.t[k], k); n += a.length; a.forEach((v) => { const t = unpack(k, v), d = near(t); if (d < CLEAR - 0.45) bad++; if (t[4] > d + 1.1 && d < 6) wide++; }); }
  assert.ok(n > 100000, n + " trees");
  // a small change of the house outlines moves a wall by some dm: then run scripts/trees.mjs again (needs the list of step 1)
  assert.ok(bad < n * 0.0005, bad + " trees on or at a house: run scripts/trees.mjs again"); assert.ok(wide < n * 0.0005, wide + " crowns that go far into a wall: run scripts/trees.mjs again");
  assert.equal(n, Object.values(ix.towns).reduce((s, t) => s + t.n, 0));
});
test("the script leaves out a tree on a house and makes the crown narrow next to a wall", () => {
  const box = [at(0, 0), at(20, 0), at(20, 10), at(0, 10), at(0, 0)], g = houseGrid([box]), r = build([[...at(10, 5), 12, "l", 4], [...at(21, 5), 12, "l", 4], [...at(23, 5), 12, "l", 5], [...at(60, 5), 12, "l", 5]], g);
  const o = Object.entries(r.tiles).flatMap(([k, l]) => l.map((v) => unpack(k, v))); assert.equal(r.dropped, 2); assert.deepEqual(o.map((t) => t[4]), [2.4, 5], "3 m from the wall = a crown of 2.4 m");
});
test("the app reads the tiles as the script wrote them, draws only what the view shows, and gives the credit", async () => {
  const { trees, st, m, credits } = await start(); assert.ok(st.n > 100 && st.n < 1500, String(st.n)); assert.equal(st.err, "");
  const all = Object.keys(ix.t).flatMap((k) => Array.from(bin(k), (v) => unpack(k, v)));
  trees.slice(0, 200).forEach((t) => { assert.ok(all.some((u) => Math.abs(u[1] - t[1]) < 1e-5 && dist(t, u) < 0.3 && Math.abs(u[2] - t[2]) < 0.01), "a real tree at " + t); });
  const mpp = 78271.517 * Math.cos((60.15 * Math.PI) / 180) / 2 ** 16; trees.forEach((t) => assert.ok(Math.abs(t[0] - PIT[0]) * kx < 195 * mpp + 161 && Math.abs(t[1] - PIT[1]) * KY < 422 * mpp + 161, "near the view"));
  assert.equal(m.layers["olnu-trees"].type, "custom"); assert.equal(m.layers["olnu-trees"].renderingMode, "3d"); assert.match(credits.trees, /Boverket.*Naturvårdsverket/);
});
test("bars win: no tree within 20 m of a bar, and no tall tree right in front of it", async () => {
  const list = [[...at(12, 0), 8, "l", 2], [...at(0, 19), 8, "l", 2], [...at(3, -26), 20, "s", 3], [...at(3, -26.5), 6, "b", 2], [...at(3, 26), 20, "s", 3], [...at(40, 0), 20, "s", 3]];
  const free = await start({ tiles: one(list) }); assert.equal(free.trees.length, 6, "no bar: all six");
  const bar = await start({ tiles: one(list), bars: [PIT] }); assert.equal(bar.trees.length, 3); assert.ok(bar.trees.every((t) => dist(t, PIT) > 20), "20 m free"); assert.ok(!bar.trees.some((t) => t[2] > 15 && t[1] < PIT[1] - 20 / KY && Math.abs(t[0] - PIT[0]) * kx < 9), "nothing tall on the south side: the map looks to the north");
});
test("a big forest stays under the limit of trees; the near trees all stay, the far ones get wider", async () => {
  const list = []; for (let x = -400; x < 400; x += 11) for (let y = -700; y < 700; y += 11) list.push([...at(x, y), 15, "spbl"[Math.abs(x * 3 + y) % 4], 2.4]);
  for (const date of [[1, 10], [7, 10]]) {
    const { st, trees } = await start({ tiles: one(list), z: 14.9, date }); assert.ok(st.seen > 5000, "a forest of " + st.seen); assert.ok(st.n <= 3300 && st.tri <= 39600, st.n + " trees, " + st.tri + " triangles (was 52 000)");
    const near = trees.filter((t) => dist(t, PIT) < 200), far = trees.filter((t) => dist(t, PIT) > 420), mean = (l) => l.reduce((q, t) => q + t[3], 0) / l.length; assert.equal(near.length, list.filter((t) => dist(pos(t), PIT) < 200).length, "all of the near ones"); assert.ok(mean(far) > mean(near) * 1.1, "wider far away");
  }
});
test("leaf trees follow the date: bare in January, green in July, coloured in October; a spruce never changes", async () => {
  const leaf = (await start({ tiles: one([[...at(5, 5), 12, "l", 3]]) })).T3._leaf; assert.deepEqual([[1, 10], [5, 8], [5, 9], [6, 1], [9, 12], [9, 13], [10, 21], [10, 22], [12, 24]].map((d) => leaf(...d)), [0, 0, 1, 2, 2, 3, 3, 0, 0]);
  const r = async (date) => { const q = await start({ tiles: one([[...at(5, 5), 20, "l", 3], [...at(25, 5), 20, "b", 3], [...at(45, 5), 20, "s", 3], [...at(65, 5), 20, "p", 3]]), date }), k = q.T3._look({ leaf: q.T3._leaf(...date), snow: false }); assert.equal(q.st.kinds.join(), "1,1,1,1"); return { art: k.art, c: Array.from({ length: 4 }, (_, i) => k.leaf.slice(i * 18, i * 18 + 18).map((v) => v.toFixed(3)).join()) }; };
  const jan = await r([1, 10]), may = await r([5, 20]), jul = await r([7, 10]), oct = await r([10, 2]); assert.deepEqual([jan.art, may.art, jul.art, oct.art], ["winter", "summer", "summer", "summer"]);
  for (const i of [0, 1]) assert.equal(new Set([jan, may, jul, oct].map((q) => q.c[i])).size, 1, "a spruce and a pine stay green"); for (const i of [2, 3]) assert.equal(new Set([jan, may, jul, oct].map((q) => q.c[i])).size, 4, "birch and leaf tree: four different seasons");
});
test("snow on the ground = snow on the trees; the colours change, not the shapes", async () => {
  const a = await start(), b = await start({ snow: true }); assert.match(a.st.key, /\|0\|false\|/); assert.match(b.st.key, /\|0\|true\|/); assert.equal(a.st.n, b.st.n);
  assert.equal(a.T3._look({ leaf: 0, snow: false }).snow, false); assert.equal(b.T3._look({ leaf: 0, snow: true }).snow, true);
});
test("a weak phone gets fewer and simpler trees; Data Saver, a calm map and the switch give none", async () => {
  const full = await start(), weak = await start({ light: true }); assert.ok(weak.st.n > 20 && weak.st.tri < full.st.tri * 0.6, weak.st.tri + " < " + full.st.tri); assert.equal(weak.st.tri, weak.st.n * 6, "no shadows");
  for (const o of [{ alive: false }, { ls: ["pn_trees", "0"] }, { extra: { navigator: { connection: { saveData: true } } } }, { extra: { PN: { CFG: { trees: false }, mod() {} } } }]) { const r = await start(o); assert.equal(r.st.n, 0); assert.ok(!r.m.layers["olnu-trees"]); }
});
test("slow frames while the map moves: the trees give way in two steps and do not come back; quick frames or a map that stands still change nothing", async () => {
  const run = async (ms, moving, o = {}) => { let t = 1000; const r = await start({ extra: { performance: { now: () => t }, ...o } }); r.m.isMoving = () => moving; const go = async (n) => { for (let i = 0; i < n; i++) { t += ms; r.T3._frame(); } await new Promise((q) => setTimeout(q, 5)); return r.T3._state(); }; return { a: r.st, b: await go(31), c: await go(31), d: await go(200) }; };
  const bad = await run(60, true); assert.ok(bad.b.n <= 1600 && bad.b.slow === 1, JSON.stringify(bad.b)); assert.equal(bad.c.slow, 2); assert.ok(bad.c.tri < bad.a.tri * 0.6 && bad.c.n > 20); assert.equal(bad.d.slow, 2);
  for (const [ms, mv, o] of [[17, true], [60, false], [60, true, { __PN_LIGHT: false }]]) { const r = await run(ms, mv, o); assert.equal(r.d.slow, 0); assert.equal(r.d.tri, r.a.tri); }
});
test("only the files under the view are loaded, and a bar that comes later makes its trees step aside", async () => {
  const urls = []; const r = await start({ extra: { fetch: (u) => { urls.push(u); const k = /trees\/([\d_]+)\.bin/.exec(u); return Promise.resolve(k ? { ok: true, arrayBuffer: () => Promise.resolve(bin(k[1]).buffer) } : { ok: true, json: () => Promise.resolve(ix) }); } } });
  const n = urls.filter((u) => /\.bin/.test(u)).length; assert.ok(n >= 1 && n <= 4, n + " files for a view at zoom 17"); assert.equal(new Set(urls).size, urls.length, "each one once");
  const feeds = r.T3._state().feeds; r.m.ev.moveend(); assert.equal(r.T3._state().feeds, feeds, "the map stopped, no new bar: nothing to do");
  const t = r.T3._drawn()[0]; r.w.BARS.inBounds = (b) => [{ lng: t[0], lat: t[1] }].filter((x) => b.contains([x.lat, x.lng])); r.T3.onPoll(); assert.equal(r.T3._state().feeds, feeds + 1); assert.ok(r.T3._drawn().every((q) => dist(q, t) >= 19.9));
});
test("a tile that does not come is asked again after half a minute, not at every move of the map", async () => {
  let n = 0, now = 1e6; class D extends Date { static now() { return now; } } const r = await start({ extra: { Date: D, fetch: (u) => { if (/\.bin/.test(u)) { n++; return Promise.reject(new Error("offline")); } return Promise.resolve({ ok: true, json: () => Promise.resolve(ix) }); } } });
  const first = n; assert.ok(first > 0); for (let i = 0; i < 5; i++) { r.T3._update(); await new Promise((q) => setTimeout(q, 2)); } assert.equal(n, first); now += 31000; r.T3._update(); assert.equal(n, first * 2);
});
test("the sun of the trees is the sun of the houses, and the shadow falls the same way", async () => {
  const { T3 } = await start(), src = fs.readFileSync(path.join(DOCS, "js/houses3d.js"), "utf8"), m = /SHADE = \[Math\.sin\((\d+) \* RAD\) \* Math\.tan\((\d+) \* RAD\)/.exec(src), R = Math.PI / 180;
  assert.ok(m, "houses3d.js SHADE"); assert.ok(Math.abs(T3._shade[0] - Math.sin(m[1] * R) * Math.tan(m[2] * R)) < 1e-9 && Math.abs(T3._shade[1] - Math.cos(m[1] * R) * Math.tan(m[2] * R)) < 1e-9); assert.ok(Math.abs(Math.hypot(...T3._sun) - 1) < 1e-9);
});
test("flat map, 22 October to 8 May: no trees, no tree file and no picture is loaded; they come when one tilts", async () => {
  for (const date of [[10, 22], [1, 10], [5, 8]]) {
    const urls = [], r = await start({ pitch: 0, date, extra: { fetch: (u) => { urls.push(u); const k = /trees\/([\d_]+)\.bin/.exec(u); return Promise.resolve(k ? { ok: true, arrayBuffer: () => Promise.resolve(bin(k[1]).buffer) } : { ok: true, json: () => Promise.resolve(ix) }); } } });
    assert.equal(r.trees.length, 0, date + ": nothing on the flat map"); assert.equal(urls.length, 0, "nothing loaded: " + urls); assert.ok(!r.m.layers["olnu-trees"]);
    r.m.getPitch = () => 30; r.T3._update(); await new Promise((q) => setTimeout(q, 20)); assert.ok(r.T3._drawn().length > 100, "tilted: the trees are there"); assert.ok(urls.length >= 2);
  }
  for (const date of [[5, 9], [7, 10], [10, 21]]) assert.ok((await start({ pitch: 0, date })).trees.length > 50, date + ": with leaves they stay on the flat map");
});
test("they grow with the tilt: nothing under 20 degrees, all at 40; with leaves the crowns from above change softly into trees", async () => {
  const S = (await start()).T3._standing; for (const p of [0, 10, 19.9]) assert.deepEqual({ ...S(true, p) }, { side: 0, top: 0 }); assert.ok(S(true, 25).side > 0 && S(true, 25).side < 0.4); assert.equal(S(true, 50).side, 1);
  let old = 0; for (let p = 0; p <= 60; p++) { const a = S(true, p), b = S(false, p); assert.ok(a.side >= old && a.side - old < 0.12, "softly, at " + p); old = a.side; assert.ok(b.side + b.top > 0.85, "never a gap in summer, at " + p); } assert.deepEqual({ ...S(false, 0) }, { side: 0, top: 1 }); assert.deepEqual({ ...S(false, 50) }, { side: 1, top: 0 });
});
test("a tree that comes later grows; with reduced motion it just stands there", async () => {
  const t = 5000, a = await start({ extra: { performance: { now: () => t } } }), b = await start({ still: true, extra: { performance: { now: () => t } } }), born = (r) => { const f = r.T3._group([[0, 0, 12, 3, 5 << 28, t], [0, 9, 12, 3, 77, t]], { sea: { leaf: 0, snow: false }, sb: 0, cb: 1 }, () => 40); return [f.data[6], f.data[13], f.last]; };
  const g = born(a); assert.ok(g[0] >= t && g[0] <= t + 250 && g[1] >= t && g[0] !== g[1], "not all at the same moment " + g); assert.equal(g[2], t); assert.ok(born(b)[0] < 0, "reduced motion: full size at once");
});
test("the pictures: two small files, every shape has its place, no place lies on another, the foot stands on the ground", async () => {
  const A = (await start()).T3._art; assert.deepEqual(Object.keys(A), ["winter", "summer"]);
  for (const [k, n] of [["winter", 24], ["summer", 28]]) {
    const a = A[k], f = fs.readFileSync(path.join(DOCS, "trees", a.f)), P = []; assert.ok(f.length < 115000, a.f + " " + f.length + " bytes"); assert.equal(f.toString("latin1", 0, 4) + f.toString("latin1", 8, 16), "RIFFWEBPVP8X"); assert.deepEqual([f.readUIntLE(24, 3) + 1, f.readUIntLE(27, 3) + 1], [1024, 512]); assert.ok(f[20] & 16, "with alpha");
    for (let i = 0; i < n; i++) { const [x, y, w, h] = [0, 1, 2, 3].map((j) => a.uv[i * 4 + j] * (j % 2 ? 512 : 1024)), [half, foot, top, crown] = a.ex.slice(i * 4, i * 4 + 4); const o = a.ol.slice(i * 4, i * 4 + 4); assert.ok(o.every((v) => v > 0 && v <= 1) && (o[0] + 2 * o[1] + 2 * o[2] + o[3]) / 6 < 0.85, "a tight outline " + o); assert.ok(x >= 0 && y >= 0 && w >= 32 && h >= 90 && x + w <= 1024.01 && y + h <= 512.01, k + i); P.push([x, y, w, h]); assert.ok(crown > 0.08 && crown < 0.5 && half > crown * 0.95, "crown " + crown + " in " + half); if (i < 24) assert.ok(foot < 0 && foot > -0.45 && top > 0.95 && top < 1.4, `${k} ${i}: foot ${foot} top ${top}`); }
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { const p = P[i], q = P[j]; assert.ok(p[0] + p[2] <= q[0] + 0.01 || q[0] + q[2] <= p[0] + 0.01 || p[1] + p[3] <= q[1] + 0.01 || q[1] + q[3] <= p[1] + 0.01, k + ": " + i + " on " + j); }
  }
});
test("the three shapes of a kind: the width fits the real crown, two neighbours are mostly not the same, never far from the real width", async () => {
  const list = []; for (let i = 0; i < 400; i++) list.push([...at((i % 20) * 7 - 70, Math.floor(i / 20) * 7 - 70), 12, "spbl"[i % 4], [1.5, 2.4, 3.5, 5][Math.floor(i / 4) % 4]]); const { trees } = await start({ tiles: one(list), still: true });
  const n = {}; trees.forEach((t) => { n[t[5] % 12] = (n[t[5] % 12] || 0) + 1; assert.equal(Math.floor((t[5] % 12) / 3), t[4]); }); assert.equal(Object.keys(n).length, 12, "all twelve shapes are used " + JSON.stringify(n));
  const w = (c) => { const l = trees.filter((t, i) => t[4] === 3).map((t) => t[3]).sort((a, b) => a - b); return l[Math.floor(l.length * c)]; }; assert.ok(w(0.95) > w(0.05) * 1.3, "narrow and wide crowns"); trees.forEach((t) => assert.ok(t[3] >= 1 && t[3] <= 5.01));
});
test("a wood is not painted many times over: no shadows inside it, some trees go, the rest get wider; a free tree and a town never lose anything", async () => {
  const tall = []; for (let x = -190; x < 190; x += 8) for (let y = -100; y < 300; y += 8) tall.push([...at(x + (y % 16), y), 26, "s", 3.5]); const free = [[...at(-60, -180), 20, "l", 5], [...at(40, -200), 20, "p", 5]];
  const { st, trees, T3 } = await start({ tiles: one([...tall, ...free]), z: 16.3, still: true }); assert.ok(st.paint > 0.5 && st.paint < 3, "painted " + st.paint + " times"); assert.ok(trees.length < st.seen * 0.8, trees.length + " of " + st.seen);
  for (const f of free) assert.ok(trees.some((t) => dist(t, pos(f)) < 0.5), "the free tree stands"); assert.ok(st.n > 100);
  const town = await start({ z: 15 }); assert.ok(town.st.paint < 1.9); const list = []; for (let i = 0; i < 500; i++) list.push([...at((i % 25) * 14 - 170, Math.floor(i / 25) * 14 - 140), 12, "l", 2.4]); const r = await start({ tiles: one(list), still: true }); assert.equal(r.st.n, r.st.seen, "an open park keeps every tree");
});
test("a speck is not a tree: under 4.5 pixels nothing is drawn", async () => {
  const list = [[...at(0, 30), 3, "l", 1.5], [...at(20, 30), 14, "l", 3.5]], far = await start({ tiles: one(list), z: 14.5 }), near = await start({ tiles: one(list), z: 17 }); assert.equal(far.trees.length, 1); assert.ok(far.trees[0][2] > 10); assert.equal(near.trees.length, 2);
  // the flat summer map (reader trees-b: "more dots on a map that is read for 10 seconds"): at town zoom only the wide crowns, closer all of them
  const yard = [[...at(0, 30), 9, "l", 1.5], [...at(20, 30), 9, "l", 2.4], [...at(40, 30), 14, "l", 5]], town = await start({ tiles: one(yard), z: 15, pitch: 0, date: [7, 10] }), close = await start({ tiles: one(yard), z: 16.5, pitch: 0, date: [7, 10] }), tilt = await start({ tiles: one(yard), z: 15, date: [7, 10] }); assert.deepEqual([town.st.n, close.st.n, tilt.st.n], [1, 3, 3]);
});
test("the far trees are drawn first, also when the map is turned; a turned map picks again", async () => {
  for (const turn of [0, 120]) { const { trees, T3, m } = await start({ turn, still: true }), a = (turn * Math.PI) / 180, far = (t) => (t[0] - PIT[0]) * kx * Math.sin(a) + (t[1] - PIT[1]) * KY * Math.cos(a); for (let i = 1; i < trees.length; i++) assert.ok(far(trees[i]) <= far(trees[i - 1]) + 0.05, turn + " degrees, tree " + i); const n = T3._state().feeds; m.getBearing = () => turn + 30; T3._update(); assert.equal(T3._state().feeds, n + 1); }
});
test("the colours: a bare tree is grey-brown, never pink or violet, and no leaf is as bright as the amber of the bars", async () => {
  const { T3 } = await start(), rgb = (l, i) => l.slice(i, i + 3);
  const twig = T3._look({ leaf: 0, snow: false }).leaf.slice(36); for (let i = 0; i < twig.length; i += 3) { const [r, g, b] = rgb(twig, i), light = i % 9 === 3 || i % 9 === 6; if (light) assert.ok(r > b && g >= b * 0.97 && r - b < 0.25, "twig " + [r, g, b].map((v) => Math.round(v * 255))); }
  for (const leaf of [1, 2, 3]) { const l = T3._look({ leaf, snow: false }).leaf; for (let i = 0; i < l.length; i += 3) { const [r, g, b] = rgb(l, i); assert.ok(!(r > 0.85 && b < 0.3 && g > 0.5), "amber belongs to the bars: " + [r, g, b]); } }
});
test("moving the map a little does not pick again; a long way does; the houses that come later = the trees are drawn after them", async () => {
  const r = await start(), n = r.T3._state().feeds; r.T3._update(); assert.equal(r.T3._state().feeds, n, "nothing moved"); r.m.getCenter = () => ({ lng: PIT[0] + 400 / kx, lat: PIT[1] }); r.T3._update(); assert.equal(r.T3._state().feeds, n + 1);
  r.m.layers["olnu-roofs-3d"] = {}; r.T3._update(true); assert.equal(r.m.moved, 1); r.T3._update(true); assert.equal(r.m.moved, 1, "only once");
});
test("a solid layer of another module that comes after the trees: the trees move behind it; the string lights may stay above them", async () => {
  const r = await start(), m = r.m; m.style = { getFragmentStyle: () => ({}), _order: ["olnu-trees", "olnu-strings", "bars"] }; m.layers["olnu-strings"] = { type: "custom" }; m.layers.bars = { type: "symbol" }; r.T3._update(true); assert.equal(m.moved, 0, "strings and names stay above");
  m.layers["olnu-arenas"] = { type: "custom" }; m.style._order = ["olnu-trees", "olnu-strings", "bars", "olnu-arenas"]; r.T3._update(true); assert.equal(m.moved, 1); m.style._order = ["olnu-arenas", "olnu-trees", "olnu-strings", "bars"]; r.T3._update(true); assert.equal(m.moved, 1, "then quiet");
});
