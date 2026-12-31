// Owner 31 Dec 2026 ("buildings has been added but there is some overlap with the old ones"): where the Lantmäteriet houses are
// loaded, Mapbox's own house layers are hidden (docs/js/map3d.js mbHouses + lmHere); everywhere else and on satellite they stay.
import test from "node:test";
import assert from "node:assert/strict";
import { loadFunctions } from "./load.mjs";

const OP = { "3d-building": "fill-extrusion-opacity", "2d-building": "fill-opacity", "2d-building-outline": "line-opacity" }, IDS = Object.keys(OP);
function rig(o) {
  const log = [], paint = { "3d-building": 0.8, "2d-building": 1 }, layers = {}; IDS.concat("road").forEach((i) => { layers[i] = { type: "x" }; });
  const y = Math.floor(60.15 / 0.02), x = Math.floor(15.19 / 0.04), t = {}, lt = {};
  (o.near || [[1, 0], [-1, 0], [0, 1], [0, -1]]).forEach((d) => { t[(y + d[0]) + "_" + (x + d[1])] = 1; });
  if (o.state) { t[y + "_" + x] = 1; lt[y + "_" + x] = { state: o.state }; }
  const scope = { MB_BLD: OP, mbHid: null, mbOp: {}, lix: o.noIndex ? null : { lm: true, d: [0.02, 0.04], t }, ltiles: lt,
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
