// Owner 2 Jan 2027 (I-203): "when I went away from Ludvika and went back, the buildings are like these less details. So they don't have the
// nice roofs. They don't have any windows." Cause: when only the edge of the town was in the picture, the app looked for roofs near the middle
// of the picture, where no house stands, saw none, and switched the roofs off for the whole visit.
// Real app code (js/houses3d.js + the roof part of js/map3d.js) on a small fake map. The same trip in a browser: tests/e2e/roofs-pw.js.
import test from "node:test";
import assert from "node:assert/strict";
import { loadScript, loadFunctions } from "./load.mjs";

const LAT = 60.15, KX = 111320 * Math.cos((LAT * Math.PI) / 180), KY = 110540, at = (x, y) => [15.19 + x / KX, LAT + y / KY];
const box = (x, y, w, h) => [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h), at(x, y)];
const house = (x, y) => ({ f: { properties: { h: 7, c: "b", r: 1 }, geometry: { coordinates: [box(x, y, 12, 10)] } }, pts: null });
const TOWN = []; for (let x = 0; x < 600; x += 40) for (let y = 0; y < 600; y += 40) TOWN.push(house(x, y));
const wasm = { Module: class {} };

// a map whose picture is 2800 x 1700 m around the middle; roofs(list) = the roofs that the map library really draws (default: each house that it got)
function rig(o = {}) {
  let now = 1000, mid = at(0, 0), net = 0;
  const layers = {}, src = {}, events = [];
  const m = { painter: { uploadCommonLightUniforms() {} }, style: {}, layers, src,
    getLayer: (id) => layers[id], addLayer(l) { layers[l.id] = l; }, removeLayer(id) { delete layers[id]; }, getSource: (id) => src[id], addSource(id, s) { src[id] = { s, data: s.data, setData(d) { this.data = d; } }; }, removeSource(id) { delete src[id]; },
    setPaintProperty(id, k, v) { layers[id].paint[k] = v; }, setLayoutProperty() {}, setLayerZoomRange() {}, getZoom: () => o.zoom || 15, getPitch: () => 0, areTilesLoaded: () => !o.loading, isStyleLoaded: () => true,
    getCanvas: () => ({ clientWidth: 1400, clientHeight: 850 }), project: (p) => { const q = Array.isArray(p) ? p : [p.lng, p.lat]; return { x: 700 + ((q[0] - mid[0]) * KX) / 2, y: 425 - ((q[1] - mid[1]) * KY) / 2 }; },
    queryRenderedFeatures(a, b) { const q = b || a; if (o.broken || !src["olnu-roofs"] || !layers[q.layers[0]]) return []; return src["olnu-roofs"].data.features.filter((f) => f.geometry.type === "Polygon").filter((f) => { const p = m.project(f.geometry.coordinates[0][0]); return p.x > 0 && p.x < 1400 && p.y > 0 && p.y < 850; }); } };
  const w = loadScript("js/houses3d.js", { WebAssembly: wasm, Uint8Array, Math, Date, performance: { now: () => now }, mapboxgl: { buildingGenUrl: "/x.wasm" }, console: { warn: (...a) => events.push(a.join(" ")) },
    fetch: () => { net++; return o.netFail && net <= o.netFail ? Promise.reject(new Error("offline")) : Promise.resolve({ status: 200, arrayBuffer: () => Promise.resolve({ byteLength: 90000 }) }); } });
  const H = w.HOUSES3D, bounds = { contains: (p) => { const q = m.project([p[1], p[0]]); return q.x > 0 && q.x < 1400 && q.y > 0 && q.y < 850; } };
  const timers = []; const scope = { roofsOn: false, barsOn: false, rfT: 0, rfN: 0, rpT: 0, lmList: o.list || TOWN, lmKey: 1, HOUSE_Z: 13.5, HOUSE: {}, houseCol: () => "#5f5a84", farCol: () => "#5f5a84", baseCol: () => "#5f5a84", darkNow: () => "dusk", sunNow: () => 0, colNow: "#5f5a84", DARKISH: { "mb-dusk": 1 }, cur: () => "mb-dusk", isStd: () => true, glMap: () => m, bodies: [], on: true,
    setTimeout: (f, ms) => { timers.push({ f, at: now + ms }); return timers.length; }, clearTimeout() {}, dirtyH: false, soon() {}, map: { getCenter: () => ({ lng: mid[0], lat: mid[1] }), getBounds: () => bounds }, window: { HOUSES3D: H } };
  layers["olnu-houses-far"] = {};
  const f = loadFunctions(["mapPut", "roofs", "showRoofs", "showBars", "roofsIdle"], scope);
  const step = (sec) => { for (let i = 0; i < sec * 2; i++) { now += 500; f.roofs(m); f.roofsIdle(m); } };
  return { H, m, f, o, events, ctx: f.ctx, go(x, y, sec) { mid = at(x, y); step(sec); }, async start() { f.roofs(m); await new Promise((r) => setTimeout(r, 15)); step(2); }, on: () => f.ctx.roofsOn, net: () => net, later: (sec) => { now += sec * 1000; } };
}

test("Ludvika -> the lake with the town at the edge of the picture -> Leksand -> Ludvika: the roofs are there again", async () => {
  const r = rig(); await r.start(); r.go(300, 300, 3); assert.equal(r.on(), true, "roofs at the start");
  r.go(-1300, 300, 30);   // 1.3 km west: the first houses stand in the picture, none of them is near the middle
  assert.ok(r.H.ok(), "the roofs were switched off here on the old code: " + JSON.stringify(r.H._state().why));
  r.go(-9000, 64000, 20); r.go(300, 300, 3); assert.equal(r.on(), true, "back in Ludvika: real roofs"); assert.deepEqual(r.events, [], "nothing to report");
});
test("the same trip, fast: half a second at each place, five times", async () => {
  const r = rig(); await r.start();
  for (let i = 0; i < 5; i++) { r.go(-1300, 300, 0.5); r.go(-9000, 64000, 0.5); r.go(300, 300, 0.5); }
  r.go(300, 300, 2); assert.equal(r.on(), true);
});
test("a map that really draws no roofs: plain blocks, a line in the log, and a new try later (never off for the whole visit)", async () => {
  const r = rig({ broken: true }); await r.start(); r.go(300, 300, 8);
  assert.equal(r.on(), false); assert.equal(r.H.ok(), false, "a pause: plain blocks"); assert.equal(r.events.length, 1, "one line in the log"); assert.match(r.events[0], /houses3d/);
  r.o.broken = false; r.later(25); r.go(300, 300, 6); assert.equal(r.on(), true, "the next try works: roofs again");
});
test("each new failure makes the pause longer, 5 minutes at most", async () => {
  const r = rig({ broken: true }); await r.start(); const waits = [];
  for (let i = 0; i < 7; i++) { r.go(300, 300, 8); const w = r.H.wait(); assert.ok(w > 0, "round " + i); waits.push(w); r.later(w / 1000 + 1); }
  for (let i = 1; i < waits.length; i++) assert.ok(waits[i] >= waits[i - 1] - 8000, waits.join()); assert.ok(Math.max(...waits) <= 300000 && waits[0] <= 25000, waits.join());
});
test("the file of the roof maker did not come (no network for a moment): asked again, not lost for the visit", async () => {
  const r = rig({ netFail: 1 }); await r.start(); assert.equal(r.on(), false); assert.equal(r.net(), 1);
  r.later(30); r.f.roofs(r.m); await new Promise((ok) => setTimeout(ok, 15)); r.go(300, 300, 3); assert.equal(r.net(), 2); assert.equal(r.on(), true);
});
