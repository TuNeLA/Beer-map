// Owner 31 Dec 2026 ("buildings has been added but there is some overlap with the old ones"): where the Lantmäteriet houses are
// loaded, Mapbox's own house layers are hidden (docs/js/map3d.js mbHouses + lmHere); everywhere else and on satellite they stay.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { loadFunctions, functionSource, DOCS } from "./load.mjs";

const OP = { "3d-building": "fill-extrusion-opacity", "2d-building": "fill-opacity", "2d-building-outline": "line-opacity" }, IDS = Object.keys(OP);
function rig(o) {
  const log = [], paint = { "3d-building": 0.8, "2d-building": 1 }, layers = {}; IDS.concat("road").forEach((i) => { layers[i] = { type: "x" }; });
  const y = Math.floor(60.15 / 0.02), x = Math.floor(15.19 / 0.04), t = {}, lt = {};
  (o.near || [[1, 0], [-1, 0], [0, 1], [0, -1]]).forEach((d) => { t[(y + d[0]) + "_" + (x + d[1])] = 1; });
  if (o.state) { t[y + "_" + x] = 1; lt[y + "_" + x] = { state: o.state }; }
  const scope = { dirtyH: false, dirtyB: false, soon() {}, MB_BLD: OP, mbHid: null, mbOp: {}, lix: o.noIndex ? null : { lm: true, d: [0.02, 0.04], t }, ltiles: lt,
    map: { getZoom: () => o.z || 17, getCenter: () => ({ lat: 60.15, lng: 15.19 }) }, cur: () => o.style || "mb-night", isStd: () => true };
  const fr = { _layers: layers, getPaintProperty: (id) => paint[id], setPaintProperty: (id, k, v) => { assert.equal(k, OP[id]); log.push([id, v]); if (v === null) delete paint[id]; else paint[id] = v; },
    setLayoutProperty: () => assert.fail("no visibility change: it broke the draw loop of Mapbox") };
  const m = { style: { getFragmentStyle: () => fr }, triggerRepaint() {}, getLayer: () => null }, f = loadFunctions(["lmHere", "mbHouses"], scope);
  f.mbHouses(m);
  return { log, paint, go(st) { lt[y + "_" + x].state = st; log.length = 0; f.mbHouses(m); } };
}

test("Lantmäteriet houses loaded here: Mapbox's own houses fade to 0, nothing else; away from here they come back as they were", () => {
  const r = rig({ state: "done" });
  assert.deepEqual(r.log, IDS.map((i) => [i, 0]));
  r.go("done"); assert.deepEqual(r.log, [], "no work when nothing changed");
  r.go("gone"); assert.deepEqual(r.paint, { "3d-building": 0.8, "2d-building": 1 });
});
test("start, tile still loading, no data here, the edge of the area, zoomed out, satellite: Mapbox's layers are not touched", () => {
  for (const o of [{ state: "loading" }, {}, { noIndex: true }, { state: "done", near: [[1, 0]] }, { state: "done", z: 12 }, { state: "done", style: "mb-sat" }]) assert.deepEqual(rig(o).log, [], JSON.stringify(o));
});

// Owner 1 Jan 2027: "you have removed the buildings that we actually got from Lantmäteriet ... It's not showing all the buildings".
// Cause: Mapbox's houses were faded away, but ours under them were still left out (coveredByMb), so nobody drew them.
const sq = (x, y, s = 1) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]], feat = (r, p) => ({ type: "Feature", properties: p, geometry: { type: "Polygon", coordinates: [r] } });
function houses(o) {
  const scope = Object.assign({ hAdj: {}, lmList: [], lmKey: 0, mbHid: true, barHouses: [], bodies: [], htiles: {}, ltiles: {}, window: {}, coveredByMb: () => true, seen: () => ({ has: () => true }) }, o);
  const f = loadFunctions(["buildHouses", "centre", "inRing"], scope); return { out: f.buildHouses().fc.features, scope: f.ctx };
}
test("where Mapbox's houses are faded away every house of ours is drawn, also under a Mapbox house", () => {
  const ltiles = { a: { state: "done", fc: { features: [feat(sq(0, 0), { h: 7, c: "b", r: 1 }), feat(sq(3, 0), { h: 3, c: "k" })] } } };
  assert.equal(houses({ ltiles }).out.length, 2, "this was 0 on 31 December");
  assert.equal(houses({ ltiles, mbHid: false }).out.length, 0, "elsewhere Mapbox's house wins (no double houses)");
});
// 2 Jan 2027: the warm house is a closed coat over the normal one. So a bar that comes into view never sends the whole town (6 000 houses) to the map again
test("the houses of the bars stay in the town's data, whole and in parts; the data itself is not changed by a bar", () => {
  const f = feat(sq(0, 0), { h: 9, c: "b", r: 1 }), g = feat(sq(3, 0), { h: 9, c: "v", r: 4 }), r = houses({ ltiles: { a: { state: "done", fc: { features: [f, g] } } }, bodies: [{ id: "x", solid: f }, { id: "y", solid: g }] });
  assert.equal(r.out.length, 2); assert.deepEqual(Array.from(r.scope.lmList, (x) => x.f === f || x.f === g), [true, true]); assert.equal(f.properties.h, 9);
  const src = readFileSync(DOCS + "/js/map3d.js", "utf8"); assert.doesNotMatch(src.match(/var bf = buildBars\(\), sig = .*/)[0], /bodies/, "what decides about a new set of houses");
});

// Found 1 Jan 2027 by the full test run: after a jump of 1.6 km the plain blocks stayed off while the new roofs were made,
// so the map had no houses for 1 to 3 s on a slow machine.
test("a long jump: the plain blocks come back at once; a normal move does not touch them", () => {
  for (const [answer, calls, on] of [["far", [["olnu-houses-far", 24]], false], [true, [], true], [false, [], true]]) {
    const log = [], m = { getZoom: () => 16, getLayer: () => ({}), setLayerZoomRange: (id, a, b) => log.push([id, b]) };
    const scope = { roofsOn: true, barsOn: true, bodies: [], rfT: 0, rpT: 0, rfN: 7, lmList: [1], lmKey: 1, HOUSE_Z: 15, HOUSE: {}, houseCol: () => "#8b87b0", farCol: () => "#8b87b0", baseCol: () => "#8b87b0", darkNow: () => "dusk", sunNow: () => 0, colNow: "#8b87b0", DARKISH: {}, cur: () => "mb-dusk", isStd: () => false, glMap: () => null, setTimeout: () => 1, clearTimeout() {},
      map: { getCenter: () => ({ lng: 15.2, lat: 60.15 }) }, window: { HOUSES3D: { Z_MIN: 14.3, check: () => true, ensure: () => true, bars: () => false, feed: () => answer } } };
    const f = loadFunctions(["mapPut", "roofs", "showRoofs", "showBars", "roofsIdle"], scope); f.roofs(m);
    assert.deepEqual(log, calls, String(answer)); assert.equal(f.ctx.roofsOn, on);
  }
});

// Found 1 Jan 2027 (houses-map-pw red in 2 of 6 full runs: {"lm":0,"mbHid":true}): mbHouses() hides Mapbox's houses. That change itself makes the style
// "not loaded" until the next frame. flush() came 60 ms later, gave up and nobody called it again: no houses at all until the next poll (20-30 s).
function flushRig(notLoaded, style) {
  const q = [], sent = []; let id = 0, asks = 0;
  const m = { style: style || {}, isStyleLoaded: () => asks++ >= notLoaded, getSource: (k) => ({ setData: () => sent.push(k) }), once() {}, on() {} };
  const box = vm.createContext({ on: true, dirtyB: true, dirtyH: true, flushT: 0, flushN: 0, houseSig: "", syncT: 0, syncN: 0, hookedMap: m, gm: m, barHouses: [], bodies: [], console,
    setTimeout: (f) => { q.push({ id: ++id, f }); return id; }, clearTimeout: (i) => { const k = q.findIndex((x) => x.id === i); if (k >= 0) q.splice(k, 1); },
    glMap: () => m, ensure: () => !!style || m.isStyleLoaded(), mbHouses() {}, roofs() {}, buildBars: () => ({}), buildHouses: () => ({ fc: {}, changed: false }), update() {} });
  const src = readFileSync(DOCS + "/js/map3d.js", "utf8");   // three names that other files have too: take them from this file
  vm.runInContext("function setOn(v) { on = v; }\n" + ["styled", "soon", "flush", "sync"].map((n) => functionSource(src, n)).join("\n"), box);
  return { q, sent, box, run(max) { let n = 0; while (q.length && n < max) { n++; q.shift().f(); } return n; } };
}
// 2 Jan 2027: the season lights twinkle for 40 s and a tile is always on its way: isStyleLoaded() says no all that time, and the houses waited for it
test("tiles on their way or twinkling lights do not hold the houses back; only the style and its imported map do", () => {
  const std = (own, imp) => ({ _loaded: own, stylesheet: { imports: [{}] }, fragments: imp === undefined ? [] : [{ style: { _loaded: imp } }] });
  const r = flushRig(1e9, std(true, true)); r.box.soon(); assert.ok(r.run(1) === 1); assert.deepEqual(r.sent, ["olnu-houses", "olnu-bars3d"], "at the first try");
  for (const s of [std(false), std(true), std(true, false)]) { const q = flushRig(1e9, s); q.box.soon(); q.run(5); assert.deepEqual(q.sent, [], "the style is not there yet"); Object.assign(s, std(true, true)); q.run(2); assert.equal(q.sent.length, 2, "then at once"); }
});
test("the style is 'not loaded' for a moment: our houses come as soon as it is loaded (old code: never, until the next poll)", () => {
  for (const busy of [0, 1, 5, 60]) { const r = flushRig(busy); r.box.soon(); r.run(500); assert.deepEqual(r.sent, ["olnu-houses", "olnu-bars3d"], busy + " times not loaded"); assert.equal(r.q.length, 0, "no timer stays"); }
});
test("a style that never loads: it stops after 60 s (240 looks), a new call starts again", () => {
  const r = flushRig(1e9); r.box.soon(); const n = r.run(5000); assert.ok(n >= 240 && n <= 242, String(n)); assert.deepEqual(r.sent, []);
  r.box.soon(); assert.equal(r.q.length, 1);
});
test("the start (sync) does not wait for 'idle' (it can take 40 s while the season lights twinkle)", () => {
  const r = flushRig(3); r.box.on = false; r.box.sync(); r.run(500); assert.ok(r.sent.includes("olnu-houses"), "houses drawn");
});

// Owner 2 Jan 2027: "you can fix the buildings everywhere". Falun has 4 000 houses in one tile, Stockholm more: only what can be seen goes to the map.
test("a big town: only houses that the picture can show go into the plain blocks, sheds only near by; a real move builds them again", () => {
  const src = readFileSync(DOCS + "/js/map3d.js", "utf8"), view = { lat: 60.15, lng: 15.19, z: 15 }, many = { a: { fc: { features: { length: 9500 } } } }, box = vm.createContext({ RAD: Math.PI / 180, Math, Object, built: null, CROWD: +src.match(/CROWD = (\d+)/)[1], ltiles: many, glMap: () => ({ getCanvas: () => ({ clientWidth: 390, clientHeight: 844 }) }), map: { getCenter: () => view, getZoom: () => view.z } });
  vm.runInContext(["seen", "stale"].map((n) => functionSource(src, n)).join("\n"), box); const at = (m) => [15.19 + m / (111320 * Math.cos(60.15 * Math.PI / 180)), 60.15], see = vm.runInContext("seen()", box);
  assert.deepEqual([see.has(at(100), { c: "k" }), see.has(at(1000), { c: "k" }), see.has(at(1000), { c: "b" }), see.has(at(5000), { c: "b" })], [true, false, true, false]);
  const stale = () => vm.runInContext("stale()", box); assert.equal(stale(), false); view.lng = at(200)[0]; assert.equal(stale(), false); view.lng = at(1500)[0]; assert.equal(stale(), true); view.lng = 15.19; view.z = 17; assert.equal(stale(), true, "zoomed in: the sheds come");
  box.ltiles = { a: { fc: { features: { length: 7400 } } }, b: {} }; const all = vm.runInContext("seen()", box); assert.ok(all.has(at(5000), { c: "k" }), "a town like Ludvika is always there as a whole (owner 1 Jan 2027: 'It's not showing all the buildings')"); assert.equal(stale(), false);
});
// Stockholm, 2 Jan 2027: orange walls under a blue roof. In a tilted view another house stands in front of the bar's point, so the height is read from the outlines.
test("the height of Mapbox's own house under a bar: the highest part below the warm house, never a neighbour", () => {
  const src = readFileSync(DOCS + "/js/map3d.js", "utf8"), KX = 111320 * Math.cos(60.15 * Math.PI / 180), at = (x, y) => [15.19 + x / KX, 60.15 + y / 110540], box = (x, y, w, h) => [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h), at(x, y)], f = (r, height) => ({ properties: { height }, geometry: { type: "Polygon", coordinates: [r] } });
  const ctx = vm.createContext({ Math, GC: [0.0005, 0.001], bodies: [{ id: "pub", ring: box(0, 0, 30, 15) }], mbGrid: null });
  vm.runInContext(["mbTop", "gridOf", "outer", "bbox", "inRing", "centre"].map((n) => functionSource(src, n)).join("\n"), ctx); ctx.F = [f(box(0, 0, 18, 15), 14), f(box(18, 0, 12, 15), 23.5), f(box(30.5, 0, 20, 15), 40)]; vm.runInContext("mbGrid = gridOf(F)", ctx);
  const top = (id, x, y) => { ctx.B = { id, lng: at(x, y)[0], lat: at(x, y)[1] }; return vm.runInContext("mbTop(B)", ctx); }; assert.equal(top("pub", 5, 3), 23.5, "two parts: the higher one"); assert.equal(top("pub", 5, -6), 23.5, "a point on the street in front: the house itself");
  assert.equal(top("kiosk", 5, 3), 14, "no warm part yet: the house at the point"); assert.equal(top("kiosk", 5, -6), 0, "a point on the street and nothing known: no height, never the neighbour's");
});
