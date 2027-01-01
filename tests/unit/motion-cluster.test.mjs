// Lane motion, 1 Jan 2027 (T6 S5): a tap on a bubble. The groups of the zoom we fly to are made at the tap, so the faces come out of the
// bubble while the map zooms. Old code: nothing until the flight was over, then the faces.
import test from "node:test";
import assert from "node:assert/strict";
import { open } from "./motion-lib.mjs";

function scene(o = {}) {
  const t = open({ z: 12, ...o }), L = t.win.L, g = L.markerClusterGroup({ maxClusterRadius: 80, iconCreateFunction: () => L.divIcon({ html: "4", className: "cl", iconSize: [0, 0] }) });
  const D = 0.0045, C = [60.14997, 15.18679];   // four friends, 500 m apart
  const pins = [[0, 0], [D, 0], [0, 2 * D], [D, 2 * D]].map(([a, b]) => L.marker([C[0] + a, C[1] + b], { icon: L.divIcon({ html: "x", className: "p", iconSize: [0, 0] }) }));
  g.addLayers(pins); t.map.addLayer(g);
  const cl = () => Object.values(g._clusters), shown = () => Object.keys(g._shown).length;
  return { ...t, g, pins, cl, shown };
}
test("a bubble opens while the map zooms: the faces are there at the tap, no second drawing at the end", () => {
  const s = scene(); assert.equal(s.cl().length, 1, "zoomed out: one bubble"); assert.equal(s.shown(), 0);
  const fly = s.gl.flyTo, bub = s.cl()[0]; let at = null; s.gl.flyTo = function (o) { at = { shown: s.shown(), zoom: o.zoom, ms: o.duration }; s.gl.calls.push(["flyTo", o]); };   // the map has not moved yet
  bub.zoomToBounds({ padding: [40, 40] });
  assert.equal(at.shown, 4, "all four faces are on the map when the flight starts"); assert.ok(at.ms >= 350 && at.ms <= 1400);
  assert.ok(s.pins.every((p) => p.getElement().classList.contains("mbx-open")), "they pop out one after the other"); assert.ok(bub._icon.classList.contains("mbx-out"), "the bubble goes out");
  s.run(200); assert.ok(!s.map.hasLayer(bub), "and is gone after 0.17 s");
  const runs = s.win.MBX.stats.clusterRuns; s.g._run(true); assert.equal(s.shown(), 4, "a redraw in the middle of the flight does not close it again");
  s.gl.jumpTo({ zoom: at.zoom }); s.map._onMoveEnd(); s.map.fire("zoomend"); s.map.fire("moveend"); s.run(400);
  assert.equal(s.win.MBX.stats.clusterRuns, runs + 1, "the end of the flight draws nothing again"); assert.equal(s.shown(), 4);
  s.gl.jumpTo({ zoom: 11 }); s.map.fire("zoomend"); s.map.fire("moveend"); s.run(400); assert.equal(s.cl().length, 1, "zoom out: one bubble again"); s.gl.flyTo = fly;
});
test("a bubble with 'reduce motion': the faces change at once, no animation class stays on the bubble", () => {
  const s = scene({ still: true }), bub = s.cl()[0]; bub.zoomToBounds(); assert.ok(!s.map.hasLayer(bub)); s.run(500); assert.equal(s.shown(), 4); assert.equal(s.gl.calls.at(-1)[0], "jumpTo");
});
