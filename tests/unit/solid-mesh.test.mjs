// Owner 2 Jan 2027: "I want everything to look really good, right? So you can put a lot of work into these buildings" and "you have to look into the
// speed of things". js/houses-gl.js draws the true roofs of js/housemesh.js: cells of 280 m, made in small steps, kept, swapped in when all are ready.
// Real app code (houses-gl, housemesh, houses3d); only the graphics card is fake. The pictures: tests/e2e/houses-map-pw.js.
import test from "node:test";
import assert from "node:assert/strict";
import { loadScript } from "./load.mjs";

const LAT = 60.15, KX = 111320 * Math.cos((LAT * Math.PI) / 180), KY = 110540, at = (x, y) => [15.19 + x / KX, LAT + y / KY];
const box = (x, y, w, h) => [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h), at(x, y)], house = (x, y, p) => ({ f: { properties: Object.assign({ h: 7, c: "b", r: 1 }, p), geometry: { coordinates: [box(x, y, 12, 10)] } } });
const town = (w, h, s = 40) => { const o = []; for (let x = 0; x < w; x += s) for (let y = 0; y < h; y += s) o.push(house(x, y)); return o; };
function world(o = {}) {
  let now = 1000, mid = at(0, 0), id = 0; const timers = [], ev = {}, layers = {}, src = {}, log = [], done = [], fails = [];
  const m = { style: {}, painter: o.noGl ? {} : { context: { gl: { createVertexArray() {}, drawArraysInstanced() {} } }, uploadCommonLightUniforms() {} }, getLayer: (i) => layers[i], addLayer(l) { layers[l.id] = l; }, removeLayer(i) { delete layers[i]; }, getSource: (i) => src[i], removeSource(i) { delete src[i]; },
    addSource(i, s) { src[i] = { data: s.data, setData(d) { this.data = d; timers.push({ at: now, f: () => (ev.sourcedata || []).slice().forEach((g) => g({ sourceId: i, isSourceLoaded: true })) }); } }; }, on(k, g) { (ev[k] = ev[k] || []).push(g); }, off(k, g) { ev[k] = (ev[k] || []).filter((x) => x !== g); },
    setPaintProperty() {}, setLayoutProperty() {}, getZoom: () => o.zoom || 15, getCanvas: () => ({ clientWidth: 400, clientHeight: 800 }), project: () => ({ x: 5, y: 5 }), areTilesLoaded: () => true, triggerRepaint() {}, queryRenderedFeatures: () => [] };
  const w = loadScript("js/housemesh.js", { Math, Date, ArrayBuffer, Int16Array, Uint16Array, Int8Array, Uint8Array, Float32Array, WebAssembly: { Module: class {} }, mapboxgl: { buildingGenUrl: "/x" }, fetch: () => Promise.resolve({ status: 200, arrayBuffer: () => Promise.resolve({ byteLength: 9e4 }) }),
    performance: { now: () => (now += o.slow ? 2 : 0.01) }, setTimeout: (f, ms) => { timers.push({ id: ++id, at: now + (ms || 0) + (o.lag || 0), f }); return id; }, clearTimeout: (i) => { const k = timers.findIndex((t) => t.id === i); if (k >= 0) timers.splice(k, 1); }, console: { warn: (...a) => log.push(a.join(" ")) }, TREES3D: { kit: { SUN: [0, 0, 1] } }, PNSeason: { off: () => false, light: () => !!o.weak, now: () => ({ wx: {} }) } });
  const more = (rel) => { const a = loadScript(rel, w); return a; }; more("js/houses-gl.js"); more("js/houses3d.js"); const H = w.HOUSES3D, G = w.HOUSESGL; if (o.off) w.localStorage.setItem("pn_mesh", "0");
  const E = { std: true, base: "#5f5a84", dark: "dusk", done: () => done.push(1), fail: () => fails.push(1) };
  const run = (ms) => { const end = now + ms; for (let n = 0; n < 5000; n++) { timers.sort((a, b) => a.at - b.at); if (!timers.length || timers[0].at > end) break; const t = timers.shift(); now = Math.max(now, t.at); t.f(); } now = Math.max(now, end); };
  return { H, G, m, w, src, layers, log, done, fails, run, go(x, y) { mid = at(x, y); }, feed(list, bodies, key) { H.check(() => {}, m); const ok = H.ensure(m, E); H.bars(m, bodies || []); return ok && H.feed(m, list, mid, o.zoom || 15, key || 1); }, E };
}

test("the true roofs need no file from Mapbox: on at once, nothing is shown before all cells are ready, then the swap", () => {
  const v = world(); assert.equal(v.feed(town(900, 900)), true); assert.equal(v.H._state().way, "mesh"); assert.equal(v.H.verify(v.m), null, "not yet: the plain blocks stay"); assert.equal(v.G.drawn(), false);
  v.run(3000); assert.equal(v.H.verify(v.m), true); assert.ok(v.done.length === 1, "told one time"); const s = v.G._state(); assert.ok(s.shown > 6 && s.houses > 200, JSON.stringify(s)); assert.ok(v.layers["olnu-houses-gl"] && !v.layers["olnu-roofs-3d"], "one way at a time");
});
test("every house is drawn once: in a cell or as a plain block behind the cells", () => {
  const v = world(), L = town(2400, 800); v.feed(L); v.run(5000); const rest = v.src["olnu-roofs-rest"].data.features, s = v.G._state(); assert.ok(rest.length > 50 && s.houses > 200); assert.equal(rest.length + s.houses, L.length);
});
test("a walk of 400 m makes only the new cells at the edge, and the old picture stays until they are ready", () => {
  const v = world(), L = town(4000, 1200); v.go(1200, 600); v.feed(L); v.run(5000); const a = v.G._state().made; v.go(1700, 600); assert.equal(v.feed(L), true); assert.equal(v.H.verify(v.m), null); assert.ok(v.G.drawn(), "the cells from before are still there"); v.run(5000);
  const b = v.G._state(); assert.ok(b.made - a > 0 && b.made - a < a * 0.6, a + " then " + (b.made - a)); assert.equal(v.H.verify(v.m), true);
});
test("people come to a bar: only its warm house is made again, not the town", () => {
  const v = world(), L = town(600, 600), ring = L[20].f.geometry.coordinates[0], body = (s) => [{ id: "pub", ring, h: 7, r: 1, s, whole: null, e: 0, f: L[20].f, solid: L[20].f }]; L[20].bar = true; v.feed(L, body(2)); v.run(4000); const a = v.G._state().made;
  v.feed(L, body(3)); v.run(4000); assert.equal(v.G._state().made - a, 1); assert.equal(v.H.barsSeen(v.m), true); v.feed(L, body(3)); v.run(2000); assert.equal(v.G._state().made - a, 1, "the same state: nothing");
});
test("a second bar comes into view: the warm house of the first one and the town stay as they are", () => {
  const v = world(), L = town(900, 900), body = (id, i) => ({ id, ring: L[i].f.geometry.coordinates[0], h: 7, r: 1, s: 2, whole: null, e: 0.12, solid: L[i].f }); v.feed(L, [body("a", 2)]); v.run(4000); const a = v.G._state().made; v.feed(L, [body("a", 2), body("b", L.length - 3)]); v.run(4000); assert.equal(v.G._state().made - a, 1, "only the new one");
});
test("the map moves on just before the swap: only a finished set is shown, every house stays there", () => {
  const v = world({ slow: true }), L = town(2900, 1200), rest = () => v.src["olnu-roofs-rest"].data.features.length, full = () => { const s = v.G._state(); return s.houses + rest(); }; v.go(600, 600); v.feed(L); v.run(9000); assert.equal(full(), L.length);
  // a second set is ready and waits for its plain blocks; in that moment a third one comes
  const set = v.src["olnu-roofs-rest"].setData; let third = false; v.src["olnu-roofs-rest"].setData = function (d) { this.data = d; if (!third) { third = true; v.w.setTimeout(() => { v.go(2400, 600); v.feed(L); }, 860); } };   // no answer from the source: the swap comes after 900 ms
  v.go(1500, 600); v.feed(L); for (let t = 0; t < 9000; t += 20) { v.run(20); const s = v.G._state(); for (const k of v.G._shown()) assert.ok(v.G._made(k), "a cell without houses is shown at " + t + " ms"); }
  v.src["olnu-roofs-rest"].setData = set; v.run(9000); assert.equal(v.H.verify(v.m), true); assert.equal(full(), L.length, "each house once"); assert.ok(v.G.has(L.find((x) => Math.hypot((x.f.geometry.coordinates[0][0][0] - 15.19) * KX - 2400, (x.f.geometry.coordinates[0][0][1] - LAT) * KY - 600) < 60).f.geometry.coordinates[0][0]), "and the third place has its roofs");
});
test("a slow phone that is busy with its picture (our turn comes each 250 ms) gets the roofs in a few turns; a fast one is never held longer than 5 ms and a step", () => {
  const turns = (lag) => { const v = world({ slow: true, lag }); let n = 0; const old = v.w.setTimeout; v.w.setTimeout = (f, ms) => old(ms === 8 ? () => { n++; f(); } : f, ms); v.feed(town(1200, 1200)); for (let t = 0; t < 60000 && v.H.verify(v.m) !== true; t += 250) v.run(250); assert.equal(v.H.verify(v.m), true); return n; };
  const busy = turns(250), calm = turns(0); assert.ok(busy < calm / 3, "busy " + busy + " turns, calm " + calm);
});
test("the phone keeps what it has made, but not without limit", () => {
  const v = world(), c = v.w.HOUSEMESH.build; v.w.HOUSEMESH.build = (l, s, o) => { const r = c(l, s, o); return { n: 40000, buf: new ArrayBuffer(40000 * 24), houses: r.houses }; }; const L = town(6000, 600, 90);
  for (let x = 300; x < 6000; x += 1100) { v.go(x, 300); v.feed(L); v.run(6000); } const s = v.G._state(); assert.ok(s.shown > 4); assert.ok(s.bytes <= 16e6 || s.kept === s.shown, JSON.stringify(s));
});
test("one step never makes more than 24 houses: a full cell of a big town does not stop the map", () => {
  const v = world(), n = []; const old = v.w.HOUSEMESH.build; v.w.HOUSEMESH.build = (list, s, o) => { n.push(list.length); return old(list, s, o); }; v.feed(town(280, 280, 15)); v.run(6000); assert.ok(n.length > 8 && Math.max(...n) <= 24, n.join()); assert.equal(v.H.verify(v.m), true);
});
test("a weak phone gets fewer cells and no details, and never more than the limit of triangles", () => {
  const L = town(2400, 2400, 25), c = at(1200, 1200), G = world().G, P = (weak) => G.plan(L, c, 1500, weak), a = P(false), b = P(true), tri = (p) => Object.values(p).reduce((n, x) => n + x.items.reduce((m, i) => m + G._cost(i.f, x.lod), 0), 0); assert.ok(tri(a) <= 150000 && tri(a) > 90000, String(tri(a))); assert.ok(tri(b) <= 60000); assert.ok(Object.values(b).filter((x) => x.lod).length < Object.values(a).filter((x) => x.lod).length);
});
test("far from the middle the houses are made without boards, stone feet and chimneys (fewer triangles)", () => {
  const v = world(), seen = []; const old = v.w.HOUSEMESH.build; v.w.HOUSEMESH.build = (l, s, o) => { const r = old(l, s, o), d = Math.hypot((o.lng - 15.19) * KX - 1000, (o.lat - LAT) * KY - 1000); seen.push([d, r.n / 3 / l.length]); return r; }; v.go(1000, 1000); v.feed(town(2000, 2000)); v.run(9000);
  const near = seen.filter((x) => x[0] < 300).map((x) => x[1]), far = seen.filter((x) => x[0] > 800).map((x) => x[1]); assert.ok(near.length && far.length); assert.ok(Math.max(...far) < Math.min(...near) * 0.75, Math.max(...far) + " / " + Math.min(...near));
});
test("the limit counts real triangles: a city block with 60 corners and three courtyards is not one villa", () => {
  const w = world().w, G = w.HOUSESGL, ring = (n, r, x = 0, y = 0) => { const o = Array.from({ length: n }, (_, i) => at(x + Math.cos((i / n) * 2 * Math.PI) * r, y + Math.sin((i / n) * 2 * Math.PI) * r)); return o.concat([o[0]]); }, villa = house(0, 0).f, block = { properties: { h: 18, c: "b", r: 4 }, geometry: { coordinates: [ring(60, 40), ring(16, 6, -18), ring(16, 6, 18), ring(16, 6, 0, 18)] } };
  for (const f of [villa, block]) for (const lod of [0, 1]) { const real = w.HOUSEMESH.build([{ f }], () => ({ wall: [1, 1, 1], roof: [1, 1, 1], foot: [1, 1, 1], lamp: 0, lit: 0, glow: 0 }), { lng: 15.19, lat: LAT, near: lod ? 1e9 : -1 }).n / 3, est = G._cost(f, lod); assert.ok(est > real * 0.6 && est < real * 1.7, lod + ": " + est + " for " + real); }
  assert.ok(G._cost(block, 1) > 8 * G._cost(villa, 1));
});
test("an error while making or no WebGL 2 or the switch: the old way takes over (Mapbox's layer), the houses never vanish", () => {
  const v = world(); v.w.HOUSEMESH.build = () => { throw new Error("boom"); }; v.feed(town(300, 300)); v.run(3000); assert.equal(v.fails.length, 1, "map3d.js shows the plain blocks again"); assert.equal(v.H._state().way !== "mesh", true); assert.match(v.log.join(), /boom/); assert.ok(!v.layers["olnu-houses-gl"]);
  assert.notEqual(world({ noGl: true }).H.layer({ painter: {} }), "olnu-houses-gl"); const o = world({ off: true }); o.H.check(() => {}, o.m); assert.notEqual(o.H._state().way, "mesh");
});
test("Ludvika -> Leksand -> Ludvika with the true roofs: back at once, from what the phone kept", () => {
  const v = world(), L = town(600, 600); v.go(300, 300); v.feed(L); v.run(4000); const made = v.G._state().made; v.go(-9000, 64000); assert.equal(v.feed(L), "far"); v.run(4000); v.go(300, 300); assert.equal(v.feed(L), "far"); v.run(1500); assert.equal(v.H.verify(v.m), true); assert.equal(v.G._state().made, made, "nothing is made a second time");
});
test("the light on the ground follows the walls: no two bands lie on each other outside the house, and inside it only a strip under the walls", () => {
  const B = world().G._band, L = [[0, 0], [30, 0], [30, 10], [12, 10], [12, 30], [0, 30]], v = B(L, 6, 0.5, []), T = []; for (let i = 0; i < v.length; i += 12) T.push([0, 1, 2].map((k) => [v[i + k * 4], v[i + k * 4 + 1], v[i + k * 4 + 2]]));
  const inT = (p, t) => { const s = [0, 1, 2].map((i) => { const a = t[i], b = t[(i + 1) % 3]; return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); }); return s.every((x) => x > 1e-6) || s.every((x) => x < -1e-6); }, hit = (p) => T.filter((t) => inT(p, t)).length;
  const insideL = (p, e = 0) => p[0] > e && p[1] > e && ((p[0] < 30 - e && p[1] < 10 - e) || (p[0] < 12 - e && p[1] < 30 - e)); let n = 0; for (let x = -8.03; x < 40; x += 0.71) for (let y = -8.07; y < 40; y += 0.73) { const h = hit([x, y]); if (!insideL([x, y])) assert.ok(h <= 1, "two bands at " + x + "," + y); if (insideL([x, y], 3.1)) assert.equal(h, 0, "light deep inside the house"); n += h; } assert.ok(n > 500, String(n)); assert.ok(hit([14, 11.5]) === 1, "the inner corner has light");
});
test("the light does not follow small steps of the wall: they threw thin bright rays on the street", () => {
  const C = world().G._calm, box4 = [[0, 0], [20, 0], [20, 15], [0, 15]], steps = [[0, 0], [8, 0], [8, 1.2], [11, 1.2], [11, 0], [20, 0], [20, 15], [6, 15], [6, 14], [0, 14]]; assert.equal(C(box4).length, 4); assert.equal(C(steps).length, 4); assert.equal(C(steps.slice().reverse()).length, 4);
  const L = C([[0, 0], [30, 0], [30, 10], [12, 10], [12, 30], [0, 30]]); assert.equal(L.length, 6, "a real L stays an L"); assert.ok(C([[0, 0], [3, 0], [3, 2], [0, 2]]).length === 4, "a kiosk keeps its corners");
});
test("the warm coat is closed: at every edge its faces meet outside the house below (dark lines were seen in the gaps), and it has no sunken roof", () => {
  const v = world(), M = v.w.HOUSEMESH, f = { properties: { h: 7, c: "v", r: 4, cw: 0, cr: 5, cb: 0 }, geometry: { coordinates: [box(0, 0, 12, 10)] } }, skin = () => ({ wall: [200, 120, 30], roof: [250, 160, 50], foot: [1, 1, 1], lamp: 4, lit: 1, glow: 1 }), o = { lng: 15.19, lat: LAT, near: 1e9 };
  const read = (r) => { const i = new Int16Array(r.buf), b = new Int8Array(r.buf), out = []; for (let k = 0; k < r.n; k++) out.push({ p: [i[k * 12] / 16, i[k * 12 + 1] / 16, i[k * 12 + 2] / 16], n: [b[k * 24 + 8], b[k * 24 + 9], b[k * 24 + 10]] }); return out; };
  const V = read(M.build([{ f, bar: 3 }], skin, o)), near = (a, b, e = 0.1) => Math.abs(a - b) < e, at3 = (x, y, z) => V.filter((q) => near(q.p[0], x) && near(q.p[1], y) && near(q.p[2], z)), dirs = (L) => new Set(L.map((q) => q.n.map((c) => Math.round(c / 127)).join())).size;
  for (const [x, y] of [[-0.12, -0.12], [12.12, -0.12], [12.12, 10.12], [-0.12, 10.12]]) { assert.equal(dirs(at3(x, y, 7.12).filter((q) => q.n[2] < 9)), 2, "two walls meet at " + x + "," + y); assert.ok(V.some((q) => q.n[2] > 100 && near(q.p[2], 7.12) && near(q.p[0], x, 0.2) && near(q.p[1], y, 0.25)), "and the roof comes to them"); } assert.ok(!V.some((q) => q.n[2] > 100 && q.p[2] < 7), "a flat top over the rim of the house");
  for (const bar of [0, 1, 4]) assert.equal(M.build([{ f, bar }], skin, o).n, V.length, "a restaurant (strength 0) has the same coat: " + bar);
  const N = read(M.build([{ f }], skin, o)); assert.ok(N.some((q) => q.n[2] > 100 && near(q.p[2], 6.55)), "the normal house has its sunken roof behind the rim");
});
test("the second way (Mapbox's building layer) gets its warm houses and leaves out the roofs that it cannot make", () => {
  const v = world({ off: true }); v.H.check(() => {}, v.m); return Promise.resolve().then(() => new Promise((ok) => setTimeout(ok, 5))).then(() => {
    const L = town(200, 200), ring = L[3].f.geometry.coordinates[0], lost = house(90, 90, { no: 1 }); L.push(lost); assert.equal(v.feed(L, [{ id: "pub", ring, h: 7, r: 1, s: 3, whole: null, e: 0, f: L[3].f, solid: L[3].f }]), true); assert.equal(v.H._state().way, "building");
    const B = v.src["olnu-bar-house"].data.features; assert.ok(B.length >= 1 && B[0].properties.s === 3, "the warm house is there"); const n = v.src["olnu-roofs"].data.features.filter((f) => f.geometry.type === "Polygon").length; assert.equal(n, L.length - 1); assert.ok(v.src["olnu-roofs-rest"].data.features.includes(lost.f), "a plain block");
  });
});
