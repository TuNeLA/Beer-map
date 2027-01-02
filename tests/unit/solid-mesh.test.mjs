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
    performance: { now: () => (now += o.slow ? 2 : 0.01) }, setTimeout: (f, ms) => { timers.push({ id: ++id, at: now + (ms || 0), f }); return id; }, clearTimeout: (i) => { const k = timers.findIndex((t) => t.id === i); if (k >= 0) timers.splice(k, 1); }, console: { warn: (...a) => log.push(a.join(" ")) }, TREES3D: { kit: { SUN: [0, 0, 1] } }, PNSeason: { off: () => false, light: () => !!o.weak, now: () => ({ wx: {} }) } });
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
test("one step never makes more than 24 houses: a full cell of a big town does not stop the map", () => {
  const v = world(), n = []; const old = v.w.HOUSEMESH.build; v.w.HOUSEMESH.build = (list, s, o) => { n.push(list.length); return old(list, s, o); }; v.feed(town(280, 280, 15)); v.run(6000); assert.ok(n.length > 8 && Math.max(...n) <= 24, n.join()); assert.equal(v.H.verify(v.m), true);
});
test("a weak phone gets fewer cells and no details, and never more than the limit of triangles", () => {
  const L = town(2400, 2400, 25), c = at(1200, 1200), G = world().G, P = (weak) => G.plan(L, c, 1500, weak), a = P(false), b = P(true), tri = (p) => Object.values(p).reduce((n, x) => n + x.items.length * (x.lod ? 46 : 27), 0); assert.ok(tri(a) <= 150000 && tri(a) > 90000); assert.ok(tri(b) <= 60000); assert.ok(Object.values(b).filter((x) => x.lod).length < Object.values(a).filter((x) => x.lod).length);
});
test("an error while making or no WebGL 2 or the switch: the old way takes over (Mapbox's layer), the houses never vanish", () => {
  const v = world(); v.w.HOUSEMESH.build = () => { throw new Error("boom"); }; v.feed(town(300, 300)); v.run(3000); assert.equal(v.fails.length, 1, "map3d.js shows the plain blocks again"); assert.equal(v.H._state().way !== "mesh", true); assert.match(v.log.join(), /boom/); assert.ok(!v.layers["olnu-houses-gl"]);
  assert.notEqual(world({ noGl: true }).H.layer({ painter: {} }), "olnu-houses-gl"); const o = world({ off: true }); o.H.check(() => {}, o.m); assert.notEqual(o.H._state().way, "mesh");
});
test("Ludvika -> Leksand -> Ludvika with the true roofs: back at once, from what the phone kept", () => {
  const v = world(), L = town(600, 600); v.go(300, 300); v.feed(L); v.run(4000); const made = v.G._state().made; v.go(-9000, 64000); assert.equal(v.feed(L), "far"); v.run(4000); v.go(300, 300); assert.equal(v.feed(L), "far"); v.run(1500); assert.equal(v.H.verify(v.m), true); assert.equal(v.G._state().made, made, "nothing is made a second time");
});
test("the light on the ground follows the walls: outside the house only, and no two bands lie on each other in an inner corner", () => {
  const B = world().G._band, L = [[0, 0], [30, 0], [30, 10], [12, 10], [12, 30], [0, 30]], v = B(L, 6, 0.5, []), T = []; for (let i = 0; i < v.length; i += 12) T.push([0, 1, 2].map((k) => [v[i + k * 4], v[i + k * 4 + 1], v[i + k * 4 + 2]]));
  const inT = (p, t) => { const s = [0, 1, 2].map((i) => { const a = t[i], b = t[(i + 1) % 3]; return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); }); return s.every((x) => x > 1e-6) || s.every((x) => x < -1e-6); }, hit = (p) => T.filter((t) => inT(p, t)).length;
  const insideL = (p) => p[0] > 0 && p[1] > 0 && ((p[0] < 30 && p[1] < 10) || (p[0] < 12 && p[1] < 30)); let n = 0; for (let x = -8.03; x < 40; x += 0.71) for (let y = -8.07; y < 40; y += 0.73) { const h = hit([x, y]); assert.ok(h <= 1, "two bands at " + x + "," + y); if (insideL([x, y])) assert.equal(h, 0, "light inside the house"); n += h; } assert.ok(n > 500, String(n)); assert.ok(hit([14, 11.5]) === 1 && hit([13.5, 12]) === 1, "the inner corner has light too");
});
