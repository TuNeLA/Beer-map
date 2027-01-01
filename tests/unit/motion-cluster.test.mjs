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
// the fingers: the "zoom" event of the map library carries the event of the finger; a flight from code does not
const pinch = (s, z, ms = 200) => { s.run(ms); s.gl.jumpTo({ zoom: z - 1 }); s.map._onMove(); s.map.fire("zoom", { originalEvent: { type: "touchmove" } }); };
test("two fingers zoom in: the faces come out while the fingers still move; zoom out: they go into the bubble", () => {
  const s = scene(), bub = s.cl()[0]; assert.equal(s.shown(), 0);
  pinch(s, 12.3); assert.equal(s.shown(), 0, "a small move changes nothing"); let z = 12.3;
  while (!s.shown() && z < 16) pinch(s, (z += 0.25));
  assert.ok(s.shown() >= 1, "faces are out before the fingers let go (zoom " + z + ")"); assert.ok(z < 15); assert.ok(bub._icon.classList.contains("mbx-out"));
  pinch(s, 15); assert.equal(s.shown(), 4); s.map.fire("zoomend"); s.map.fire("moveend"); s.run(400); assert.equal(s.shown(), 4);
  // out again: look at the copies in each step
  let n = 0;
  for (const z of [14.6, 14, 13.3, 12.6, 11.9]) { pinch(s, z);
    for (const c of Object.values(s.map._layers).filter((l) => l._icon && l._icon.classList.contains("mbx-join"))) { n++; assert.equal(c._icon.attrs["aria-hidden"], "true");
      const jx = parseFloat(c._icon.style["--jx"]), jy = parseFloat(c._icon.style["--jy"]), a = s.map.latLngToContainerPoint(c.getLatLng());
      assert.ok(s.cl().some((g) => { const b = s.map.latLngToContainerPoint(g.getLatLng()); return Math.abs(jx - (b.x - a.x) * 0.3) <= 1 && Math.abs(jy - (b.y - a.y) * 0.3) <= 1; }), "30 % of the way to a bubble"); } }
  assert.equal(s.cl().length, 1, "one bubble again, before the fingers let go"); assert.equal(s.shown(), 0); assert.ok(n >= 4, "each face went towards its bubble (" + n + ")");
  s.run(200); assert.ok(!Object.values(s.map._layers).some((l) => l._icon && l._icon.classList.contains("mbx-join")), "the copies are gone after 0.17 s");
});
test("a flight from code does not draw new groups on its way (only its end does)", () => {
  const s = scene(), runs = s.win.MBX.stats.clusterRuns; for (const z of [12.5, 13, 13.5, 14, 14.5, 15]) { s.run(200); s.gl.jumpTo({ zoom: z - 1 }); s.map._onMove(); s.map.fire("zoom"); }
  assert.equal(s.win.MBX.stats.clusterRuns, runs); assert.equal(s.shown(), 0); s.map.fire("zoomend"); s.map.fire("moveend"); assert.equal(s.shown(), 4); assert.equal(s.win.MBX.stats.clusterRuns, runs + 1);
});
test("fingers with 'reduce motion': the same groups, no copies that move", () => {
  const s = scene({ still: true }); pinch(s, 15); assert.equal(s.shown(), 4); pinch(s, 12); assert.equal(s.cl().length, 1); assert.ok(!Object.values(s.map._layers).some((l) => l._icon && /mbx-(join|out)/.test(l._icon.className)));
});
test("the element under a finger stays in the page until the fingers are gone (out of the page = the zoom stops dead)", () => {
  const s = scene(), bub = s.cl()[0], box = s.gl.getContainer(), on = (t, touches) => (box.listeners[t] || []).forEach((f) => f({ touches, target: touches[0] ? touches[0].target : null }));
  const el = bub._icon, hit = el.appendChild(s.el("span")); on("touchstart", [{ target: hit, clientX: 190, clientY: 400 }, { target: box, clientX: 210, clientY: 440 }]);
  for (const z of [12.8, 13.4, 14, 14.6, 15.2]) pinch(s, z, 200);
  assert.equal(s.shown(), 4); assert.ok(!s.map.hasLayer(bub), "the bubble is gone for the map"); assert.ok(el.parentNode, "its element is still in the page"); assert.equal(el.style.visibility, "hidden");
  assert.ok(bub.getElement() && bub.getElement() !== el, "the marker has a new element");
  on("touchend", [{ target: box, clientX: 210, clientY: 440 }]); assert.ok(el.parentNode, "one finger is still down"); on("touchend", []); assert.equal(el.parentNode, null, "both fingers up: gone");
});
test("the last step of a two-finger zoom stays when the fingers let go (mapbox-gl 3.32.0 takes it back)", () => {
  const s = scene(), h = s.gl.handlers; s.gl.emit("zoom"); assert.equal(h._originalZoom, undefined, "no finger yet: nothing is written into the library");
  // what the library does in each step: it notes the zoom before the step, moves, says "zoom"; at the end of the pan: zoom = the note
  for (const z of [12.4, 13.1, 13.9]) { h._originalZoom = s.gl.getZoom(); s.gl.jumpTo({ zoom: z - 1 }); s.gl.emit("zoom", { originalEvent: { type: "touchmove" } }); }
  assert.equal(h._originalZoom, 12.9); s.gl.jumpTo({ zoom: h._originalZoom }); assert.equal(s.map.getZoom().toFixed(2), "13.90");
});
test("only a face on the screen gets a motion (less work for the phone)", () => {
  const s = scene(); pinch(s, 15.6); const on = s.pins.map((p) => { const q = s.map.latLngToContainerPoint(p.getLatLng()); return q.x < 430 && q.y > -40; });
  assert.ok(on.includes(true) && on.includes(false)); s.pins.forEach((p, i) => assert.equal(p.getElement().classList.contains("mbx-open"), on[i], "pin " + i));
});
