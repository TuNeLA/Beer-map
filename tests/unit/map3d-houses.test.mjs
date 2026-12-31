// Owner 31 Dec 2026 ("buildings has been added but there is some overlap with the old ones"): where the Lantmäteriet houses are
// loaded, Mapbox's own house layers are hidden (docs/js/map3d.js mbHouses + lmHere); everywhere else and on satellite they stay.
import test from "node:test";
import assert from "node:assert/strict";
import { loadFunctions } from "./load.mjs";

const IDS = ["3d-building", "2d-building", "2d-building-outline"];
function rig(o) {
  const vis = {}, layers = {}; IDS.concat("road").forEach((i) => { layers[i] = {}; });
  const y = Math.floor(60.15 / 0.02), x = Math.floor(15.19 / 0.04), t = {}, lt = {};
  (o.near || [[1, 0], [-1, 0], [0, 1], [0, -1]]).forEach((d) => { t[(y + d[0]) + "_" + (x + d[1])] = 1; });
  if (o.state) { t[y + "_" + x] = 1; lt[y + "_" + x] = { state: o.state }; }
  const scope = { MB_BLD: IDS, mbHid: null, lix: o.noIndex ? null : { lm: true, d: [0.02, 0.04], t }, ltiles: lt,
    map: { getZoom: () => o.z || 17, getCenter: () => ({ lat: 60.15, lng: 15.19 }) }, cur: () => o.style || "mb-night", isStd: () => true };
  const m = { style: { getFragmentStyle: () => ({ _layers: layers, setLayoutProperty: (id, k, v) => { vis[id] = v; } }) }, triggerRepaint() {}, getLayer: () => null };
  loadFunctions(["lmHere", "mbHouses"], scope).mbHouses(m);
  return vis;
}
const all = (v) => Object.fromEntries(IDS.map((i) => [i, v]));

test("Lantmäteriet houses loaded here: Mapbox's own houses are hidden, nothing else", () => assert.deepEqual(rig({ state: "done" }), all("none")));
test("tile still loading, no data here, the edge of the area, zoomed out: Mapbox's houses stay", () => {
  assert.deepEqual(rig({ state: "loading" }), all("visible"));
  assert.deepEqual(rig({}), all("visible"));
  assert.deepEqual(rig({ noIndex: true }), all("visible"));
  assert.deepEqual(rig({ state: "done", near: [[1, 0]] }), all("visible"));
  assert.deepEqual(rig({ state: "done", z: 12 }), all("visible"));
});
test("satellite: nothing is hidden", () => assert.deepEqual(rig({ state: "done", style: "mb-sat" }), all("visible")));
