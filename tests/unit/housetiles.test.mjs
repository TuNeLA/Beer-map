// The houses of all Swedish towns (owner 2 Jan 2027, I-201): the compact tile, its reader in the app, the index text, what stays on the phone.
import test from "node:test";
import assert from "node:assert/strict";
import { loadScript } from "./load.mjs";
import { encodeTile, decodeTile, houseZ, frame, toward, KY } from "../../scripts/lm-tile.mjs";
import { keysText, textKeys, joinTiles } from "../../scripts/lm-sweden.mjs";

const rot = (r, a, o) => { const c = Math.cos(a), s = Math.sin(a); return r.map(([x, y]) => [o[0] + x * c - y * s, o[1] + x * s + y * c]); };
const rnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function town(n) {   // boxes, L houses and crooked ones, every kind of roof, seen from a frame that is turned by a random quarter
  const R = rnd(11), out = [];
  for (let i = 0; i < n; i++) {
    const a = R() * 6.28, o = [R() * 2200, R() * 2200], L = 5 + R() * 20, W = 3 + R() * 9, t = i % 3, wall = Math.round(20 + R() * 120) / 10, th = a + (Math.PI / 2) * Math.floor(R() * 4);
    const base = t === 0 ? [[0, 0], [L, 0], [L, W], [0, W]] : t === 1 ? [[0, 0], [L + 6, 0], [L + 6, W], [6, W], [6, W + 5], [0, W + 5]] : [[0, 0], [L, 0], [L + 3, W], [1, W + 2]], ring = rot(base, a, o), c = Math.cos(th), s = Math.sin(th);
    const Q = rot([[0, 0], [L, 0], [L, W], [0, W]], a, o).map((p) => { const x = p[0] - ring[0][0], y = p[1] - ring[0][1]; return [x * c + y * s, -x * s + y * c]; }), u = Q.map((p) => p[0]), v = Q.map((p) => p[1]), k = Math.floor(R() * 15);
    const list = [{ u0: Math.min(...u), v0: Math.min(...v), u1: Math.max(...u), v1: Math.max(...v), k, var: k === 14 || (k > 2 && k < 9) || k === 11 || k === 12 ? Math.floor(R() * 4) : 0, e: wall + (k ? 0 : 2), t: wall + (k ? 2.5 : 2) }];
    out.push({ ring, holes: t === 2 && i % 2 ? [rot([[1, 1], [1, 2], [2, 2], [2, 1]], a, o)] : [], wall, top: wall, guess: i % 2 === 0, roof: i % 7 === 0 ? "rim" : i % 11 === 0 ? null : { th, o: ring[0], list } });
  }
  return out;
}
const at = (h, x, y) => { const r = h.roof === undefined ? h : h.roof && h.roof.list ? h.roof : { th: 0, o: [0, 0], list: [] }, c = Math.cos(r.th), s = Math.sin(r.th), dx = x - r.o[0], dy = y - r.o[1]; return houseZ(h.wall, r.list, dx * c + dy * s, -dx * s + dy * c); };
const mid = (r) => [r.reduce((a, p) => a + p[0], 0) / r.length, r.reduce((a, p) => a + p[1], 0) / r.length];

test("house tile: outline, walls and roof come back (within 15 cm), about 20 bytes for these difficult ones", () => {
  const T = town(900), b = encodeTile(T), back = decodeTile(b); assert.equal(back.length, T.length); assert.ok(b.length / T.length < 24, String(b.length / T.length));
  for (const h of T) {
    const m = mid(h.ring), g = back.filter((x) => x.ring.length === h.ring.length).sort((p, q) => Math.hypot(mid(p.ring)[0] - m[0], mid(p.ring)[1] - m[1]) - Math.hypot(mid(q.ring)[0] - m[0], mid(q.ring)[1] - m[1]))[0];
    for (const p of h.ring) assert.ok(Math.min(...g.ring.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))) < 0.15); assert.equal(g.guess, h.guess); assert.equal(g.rim, h.roof === "rim"); assert.equal(g.holes.length, h.holes.length);
    for (const [a, c] of [[0.3, 0.3], [0.5, 0.42], [0.62, 0.7]]) { const q = h.ring, e = q[q.length - 1], x = q[0][0] + (q[1][0] - q[0][0]) * a * 0.7 + (e[0] - q[0][0]) * c * 0.6, y = q[0][1] + (q[1][1] - q[0][1]) * a * 0.7 + (e[1] - q[0][1]) * c * 0.6; assert.ok(Math.abs(at(h, x, y) - at(g, x, y)) < 0.35, JSON.stringify(h.roof)); }
  }
});
test("house tile: four quarter turns of the frame give the same kind of roof", () => { for (let k = 0; k < 15; k++) for (let v = 0; v < 4; v++) { assert.deepEqual(toward(k, v, Math.PI * 2), [k, v]); const [a, b] = toward(k, v, Math.PI / 2); assert.deepEqual(toward(a, b, -Math.PI / 2), [k, v]); } });
test("house tile: the reader in the app gives the same houses as the reader of the scripts", () => {
  const T = town(300), b = encodeTile(T), key = "3007_379", F = frame(key), a = decodeTile(b), w = loadScript("js/housetiles.js"), f = w.HOUSETILES.decode(new Uint8Array(b), key).features; assert.equal(f.length, a.length);
  a.forEach((h, i) => { const g = f[i], r = g.geometry.coordinates[0]; assert.equal(r.length, h.ring.length + 1); h.ring.forEach((p, j) => { assert.ok(Math.abs((r[j][0] - F.w) * F.kx - p[0]) < 1e-3 && Math.abs((r[j][1] - F.s) * KY - p[1]) < 1e-3); }); assert.equal(g.properties.h, h.top); assert.equal(g.properties.e, h.wall); assert.equal(!!g.properties.g, h.guess); assert.equal(g.x.list.length, h.list.length); h.list.forEach((q, j) => { assert.equal(g.x.list[j].k, q.k); assert.equal(g.x.list[j].va, q.var); assert.ok(Math.abs(g.x.list[j].u1 - q.u1) < 1e-9); }); });
  assert.deepEqual(Object.keys(f[0].properties).filter((k) => !/^([hecrg]|no)$/.test(k)), []); assert.ok(f.every((g) => g.properties.r >= 1 && g.properties.r <= 4), "every house has a roof code: it goes to the mesh"); assert.ok(f.some((g) => g.properties.no) && f.some((g) => !g.properties.no));   // nothing else about a house leaves the file
});
test("house tile: one broken house does not cost the others", () => { const T = town(20), lost = []; T[4].wall = NaN; T[9].ring[2] = [Infinity, 3]; const d = decodeTile(encodeTile(T, (h) => lost.push(h))); assert.equal(d.length, 18); assert.equal(lost.length, 2); });
test("house index: the short text of the tiles comes back, also through the reader in the app", () => {
  const K = ["3007_379", "3007_380", "3007_381", "3008_10", "2999_400", "3400_1"], t = keysText(K), g = []; assert.deepEqual(textKeys(t).sort(), K.slice().sort()); loadScript("js/housetiles.js").HOUSETILES._keys(t, (k) => g.push(k)); assert.deepEqual(g.sort(), K.slice().sort()); assert.deepEqual(textKeys(""), []);
});
test("house tiles: a house that stands in the files of two kommuner is there one time", () => { const T = decodeTile(encodeTile(town(50))); assert.equal(joinTiles([T, T.slice(10, 20), []]).length, 50); });
test("house tile: a garage knows the villa that it belongs to, also in the app", () => {
  const T = town(30); T[7].of = T[3]; T[9].of = T[3]; const b = encodeTile(T), h = decodeTile(b), f = loadScript("js/housetiles.js").HOUSETILES.decode(new Uint8Array(b), "3007_379").features; assert.equal(h.filter((x) => x.sub).length, 2);
  for (const [x, y] of [[h, (q) => q.of], [f, (q) => q.x.of]]) { const k = x.filter((q) => y(q)); assert.equal(k.length, 2); assert.equal(y(k[0]), y(k[1])); } const m = h.find((x) => x.sub).of, g = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)); assert.ok(Math.abs(g(m.ring) - g(T[3].ring)) < 8);
});
test("no address for the tiles = null, and the app goes on with its old files", async () => { const w = loadScript("js/housetiles.js"); assert.equal(await w.HOUSETILES.index(), null); });

/* ---------- what stays on the phone (owner 2 Jan 2027, 00:45: "will it get saved on their device so they don't have to download it again?") ---------- */
function phone({ files, ls = {}, kept = new Map() }) {   // a fake network and a fake Cache; kept = what the phone had before
  const asked = [], R = (b) => ({ ok: true, clone: () => R(b), json: async () => JSON.parse(Buffer.from(b).toString()), arrayBuffer: async () => new Uint8Array(b).buffer }), T = [], on = {};
  const c = { match: async (k) => (kept.has(k) ? R(kept.get(k)) : undefined), put: async (k, r) => { kept.set(k, Buffer.from(r.text !== undefined ? r.text : await r.arrayBuffer())); }, delete: async (k) => kept.delete(k) };
  const w = loadScript("js/housetiles.js", { OLNU_CONFIG: { HOUSES_URL: "https://x.test/houses" }, performance, localStorage: { getItem: (k) => (k in ls ? ls[k] : null) }, document: { addEventListener: (n, f) => { on[n] = f; } }, Response: class { constructor(t) { this.text = t; } }, caches: { open: async () => c, delete: async () => kept.clear() },
    setTimeout: (f, ms) => { T.push([f, ms]); return T.length; }, clearTimeout: (i) => { if (i) T[i - 1] = null; }, fetch: async (u) => { asked.push(u); const f = files[u.replace("https://x.test/houses/", "")]; if (!f) throw new Error("no network"); return R(f); } });
  return { H: w.HOUSETILES, asked, kept, on, run: async (min) => { const l = T.splice(0).filter((x) => x && x[1] >= min); for (const x of l) await x[0](); await new Promise((r) => setTimeout(r, 20)); } };
}
const tick = () => new Promise((r) => setTimeout(r, 20));
const index = (set, keys) => Buffer.from(JSON.stringify({ v: 1, d: [0.02, 0.04], n: 5, lm: { src: "x" }, sets: [[set, keysText(keys)]] }));
test("phone: a tile comes one time from the net, then always from the phone, also without network", async () => {
  const files = { "index.json": index("a", ["3007_379"]), "a/3007_379.bin": encodeTile(town(40)) }, p = phone({ files }), ix = await p.H.index(); assert.equal(ix.t["3007_379"], 1); assert.equal((await p.H.load("3007_379")).features.length, 40); await tick(); assert.deepEqual(p.asked.map((u) => u.split("houses/")[1]), ["index.json", "a/3007_379.bin"]);
  const q = phone({ files: {}, kept: p.kept }); await q.H.index(); assert.equal((await q.H.load("3007_379")).features.length, 40, "flight mode"); assert.deepEqual(q.asked, []); await q.run(7000); assert.equal(q.asked.length, 1, "only the index is asked for news, later, and a failure does nothing");
});
test("phone: the place of the last visit is read at the start, before the map asks", async () => { const files = { "index.json": index("a", ["3007_379", "3007_380"]), "a/3007_379.bin": encodeTile(town(9)), "a/3007_380.bin": encodeTile(town(9)) }, p = phone({ files, ls: { "olnu.cam": JSON.stringify({ lat: 60.1499, lng: 15.1868, z: 16, at: 1 }) } }); await tick(); assert.ok(p.asked.some((u) => u.endsWith("3007_379.bin"))); });
test("phone: a new version of the set replaces the old files; over 50 MB the oldest town goes and the home town stays; log out forgets all", async () => {
  const home = { "olnu.htPos": JSON.stringify({ lat: 60.15, lng: 15.19, at: 1 }) }, big = Object.fromEntries([...Array(60)].map((_, i) => ["a/3100_" + (400 + i) + ".bin", [1e6, 100 + i]])), kept = new Map([["https://x.test/houses/meta.json", Buffer.from(JSON.stringify({ ...big, "a/3007_379.bin": [1e6, 1], "old/3007_380.bin": [900, 200] }))]]); for (const k of Object.keys({ ...big, "a/3007_379.bin": 1, "old/3007_380.bin": 1 })) kept.set("https://x.test/houses/" + k, Buffer.from("x"));
  const files = { "index.json": index("a", ["3007_379", "3007_380", "3007_381", ...Object.keys(big).map((k) => k.slice(2, -4))]), "a/3007_381.bin": encodeTile(town(5)) }, p = phone({ files, ls: home, kept }); await p.H.index(); await p.H.load("3007_381"); await tick(); await p.run(5000); const names = [...kept.keys()].map((k) => k.split("houses/")[1]);
  assert.ok(names.includes("a/3007_379.bin"), "the home town stays although it is the oldest"); assert.ok(!names.includes("old/3007_380.bin"), "the old version goes"); assert.ok(!names.includes("a/3100_400.bin") && names.includes("a/3100_459.bin"), "the oldest other town goes first"); assert.ok(names.filter((k) => k.startsWith("a/")).length <= 53);
  p.on["pn:forget-place"](); await tick(); assert.equal(kept.size, 0);
});
