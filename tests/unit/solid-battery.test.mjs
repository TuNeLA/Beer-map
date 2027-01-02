// Found 2 Jan 2027 (bug hunt, also in the live app): the map never rested. Mapbox draws a new picture after every set call, also with the same value; the
// picture ends with "idle"; "idle" called roofs() and ensure(), and they set the same 9 values and the same zoom range again: 226 pictures in 60 s with nobody
// touching the phone. Rule: a still map = no set call, no new data, no new picture. Real code of js/houses3d.js, js/houses-gl.js and js/map3d.js.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { loadScript, functionSource, DOCS } from "./load.mjs";

const src = fs.readFileSync(path.join(DOCS, "js/map3d.js"), "utf8"), wasm = { Module: class {} }, KX = 111320 * Math.cos((60.15 * Math.PI) / 180), at = (x, y) => [15.19 + x / KX, 60.15 + y / 110540];
const box = (x, y, w, h) => [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h), at(x, y)], TOWN = []; for (let x = -300; x <= 300; x += 40) for (let y = -300; y <= 300; y += 40) TOWN.push({ f: { type: "Feature", properties: { h: 7, c: "b", r: 1 }, geometry: { type: "Polygon", coordinates: [box(x, y, 12, 10)] } } });

// a map that, like Mapbox, makes a new picture for each set call and each new data, and whose getLayer() gives a new COPY each time (a note on it is lost: that
// was the fault of my first repair, which was green here and did nothing on the real map). way: "mesh", "building" or "blocks" (no roofs can be drawn)
async function phone(way) {
  const layers = {}, sources = {}, calls = [], timers = []; let now = 1000; const ev = {};
  const m = { style: { _loaded: true }, painter: { uploadCommonLightUniforms() {}, context: way === "mesh" ? { gl: { createVertexArray() {}, drawArraysInstanced() {}, isContextLost: () => false, deleteVertexArray() {}, deleteBuffer() {} } } : {} },
    getLayer: (id) => layers[id] && (layers[id].type === "custom" ? layers[id] : JSON.parse(JSON.stringify(layers[id]))), addLayer(l) { layers[l.id] = l.type === "custom" ? l : Object.assign({ paint: {}, layout: {} }, JSON.parse(JSON.stringify(l))); calls.push("add " + l.id); },
    getPaintProperty: (id, k) => layers[id].paint[k], getLayoutProperty: (id, k) => layers[id].layout[k], removeLayer(id) { delete layers[id]; }, getSource: (id) => sources[id], removeSource(id) { delete sources[id]; },
    addSource(id, s) { sources[id] = { data: s.data, setData(d) { this.data = d; calls.push("data " + id); timers.push({ at: now, f: () => (ev.sourcedata || []).slice().forEach((g) => g({ sourceId: id, isSourceLoaded: true })) }); } }; },
    on(k, g) { (ev[k] = ev[k] || []).push(g); }, off(k, g) { ev[k] = (ev[k] || []).filter((x) => x !== g); }, setPaintProperty: (id, k, v) => { layers[id].paint[k] = v; calls.push("paint " + id + " " + k); }, setLayoutProperty: (id, k, v) => { layers[id].layout[k] = v; calls.push("layout " + id + " " + k); }, setLayerZoomRange: (id, a, b) => { layers[id].minzoom = a; layers[id].maxzoom = b; calls.push("zoom " + id); },
    triggerRepaint: () => calls.push("repaint"), getZoom: () => 15, getPitch: () => 0, areTilesLoaded: () => true, isStyleLoaded: () => true, getCanvas: () => ({ clientWidth: 400, clientHeight: 800 }), project: () => ({ x: 50, y: 50 }), queryRenderedFeatures: () => (way === "blocks" ? [] : [{}]) };
  const w = loadScript("js/housemesh.js", { WebAssembly: way === "blocks" ? { Module: class { constructor() { throw new Error("no"); } } } : wasm, Math, Date, ArrayBuffer, Uint8Array, Int16Array, Uint16Array, Int8Array, Float32Array, performance: { now: () => (now += 0.01) }, mapboxgl: { buildingGenUrl: "/x" }, console: { warn() {} }, TREES3D: { kit: { SUN: [0, 0, 1] } },
    setTimeout: (f, ms) => { timers.push({ at: now + (ms || 0), f }); return timers.length; }, clearTimeout() {}, fetch: () => Promise.resolve({ status: 200, arrayBuffer: () => Promise.resolve({ byteLength: 9e4 }) }) });
  if (way !== "mesh") w.localStorage.setItem("pn_mesh", "0"); loadScript("js/houses-gl.js", w); loadScript("js/houses3d.js", w); ["olnu-houses-far", "olnu-bars-body", "olnu-houses-3d", "olnu-bars-3d"].forEach((id) => { layers[id] = { id, paint: {}, layout: {}, minzoom: 0, maxzoom: 24 }; });
  const run = (ms) => { const end = now + ms; for (let n = 0; n < 4000; n++) { timers.sort((a, b) => a.at - b.at); if (!timers.length || timers[0].at > end) break; const t = timers.shift(); now = Math.max(now, t.at); t.f(); } now = Math.max(now, end); };
  const box2 = vm.createContext({ roofsOn: false, barsOn: false, rfT: 0, rfN: 0, rpT: 0, lmList: TOWN, lmKey: 1, HOUSE_Z: 13.5, colNow: "", on: true, bodies: [], dirtyH: false, dirtyB: false, soon() {}, base: "#5f5a84", houseCol: () => box2.base, farCol: () => box2.base, baseCol: () => box2.base, darkNow: () => "dusk", sunNow: () => 0, cur: () => "mb-dusk", isStd: () => true, glMap: () => m, clearTimeout() {}, setTimeout: () => 1, map: { getCenter: () => ({ lng: 15.19, lat: 60.15 }) }, window: { HOUSES3D: w.HOUSES3D }, Math, JSON });
  vm.runInContext(["mapPut", "roofs", "showRoofs", "showBars", "roofsIdle"].map((n) => { try { return functionSource(src, n); } catch (e) { return ""; } }).join("\n"), box2);
  const idle = () => { box2.M = m; vm.runInContext("roofs(M); roofsIdle(M);", box2); run(250); }; idle(); await new Promise((r) => setTimeout(r, 12)); for (let i = 0; i < 40; i++) idle();
  return { calls, idle, box: box2, layers, state: () => w.HOUSES3D._state(), m };
}
for (const way of ["mesh", "building", "blocks"]) test("a still map makes no new picture (" + way + "): 60 times idle, not one set call and no new data", async () => {
  const p = await phone(way); assert.equal(p.state().way, way); assert.equal(p.box.roofsOn, way !== "blocks", "the houses are there"); p.calls.length = 0; for (let i = 0; i < 60; i++) p.idle(); assert.deepEqual(p.calls, [], p.calls.length + " calls");
  p.box.base = "#8782ad"; p.idle(); assert.ok(p.calls.some((c) => /^paint/.test(c)), "the daylight changes: now the colours do go to the map"); p.calls.length = 0; for (let i = 0; i < 30; i++) p.idle(); const n = p.calls.length; for (let i = 0; i < 30; i++) p.idle(); assert.equal(p.calls.length, n, "and then it is still again");
});
test("a new layer (the map style was changed) gets every value again", async () => {
  const p = await phone("building"); p.calls.length = 0; p.layers["olnu-roofs-foot"] = { id: "olnu-roofs-foot", paint: {}, layout: { visibility: "none" } }; p.idle(); assert.deepEqual(p.calls, ["paint olnu-roofs-foot fill-extrusion-color", "layout olnu-roofs-foot visibility"]);
});
test("each poll asks for the bars again: the same bars are not sent again", () => {
  const body = functionSource(src, "flush"); assert.match(body, /_pn !== bt/); const sent = [], s = { setData: () => sent.push(1) };
  const box = vm.createContext({ on: true, dirtyB: true, dirtyH: false, flushT: 0, flushN: 0, houseSig: "", barHouses: [], JSON, console, setTimeout() {}, clearTimeout() {}, glMap: () => ({ getSource: () => s }), styled: () => true, ensure: () => true, mbHouses() {}, roofs() {}, n: 1, buildBars: () => ({ features: [box.n] }), buildHouses: () => ({ fc: {}, changed: false }) });
  vm.runInContext(body, box); for (let i = 0; i < 5; i++) { box.dirtyB = true; vm.runInContext("flush()", box); } assert.equal(sent.length, 1); box.n = 2; box.dirtyB = true; vm.runInContext("flush()", box); assert.equal(sent.length, 2, "somebody came to a bar: sent");
});
