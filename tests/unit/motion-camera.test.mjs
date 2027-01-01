// Lane motion, 1 Jan 2027 (T6-motion 2.10, 2.14): the map camera (js/mbx.js, js/mapfeel.js) + the curve helper (js/mo.js), no browser.
// Old code: each flight took the same time for 100 m and for 200 km, "essential: true" made it ignore "reduce motion", and the map
// jumped after ÖL!. The GL map here is a recorder; the real library runs in tests/e2e/motion-pw.js.
import test from "node:test";
import assert from "node:assert/strict";
import { open, read } from "./motion-lib.mjs";
const KM = 1 / 111.195, at = (km) => [60.14997 + km * KM, 15.18679];   // km to the north

test("camera: the time of a flight comes from its length", () => {
  const ms = (km, z) => { const t = open(); t.map.flyTo(at(km), z || 15, { duration: 1.2 }); const q = t.gl.calls.find((x) => x[0] === "flyTo"); return q ? q[1].duration : null; };
  assert.equal(ms(0.15), 350, "150 m");
  assert.equal(ms(0.9), 350, "900 m, same zoom: less than half a screen");
  assert.ok(Math.abs(ms(2) - 519) <= 5, "2 km = " + ms(2));
  assert.ok(Math.abs(ms(3) - 703) <= 5, "3 km = " + ms(3));
  assert.ok(Math.abs(ms(2, 17) - 884) <= 6, "2 km and two zoom steps in = " + ms(2, 17));
  assert.equal(ms(12), 1400, "12 km: never over 1.4 s");
});
test("camera: never essential (the phone's 'reduce motion' must win)", () => {
  const t = open(); t.map.flyTo(at(2), 16);
  assert.ok(!("essential" in t.gl.calls[0][1]) || !t.gl.calls[0][1].essential);
  for (const f of ["docs/js/mbx.js", "docs/js/mapfeel.js"]) assert.doesNotMatch(read(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ""), /essential/, f);
});
test("camera: over about 20 km and with 'reduce motion' = no flight: dark, jump, light", () => {
  for (const [name, o, km] of [["200 km", {}, 200], ["reduced motion, 400 m", { still: true }, 0.4]]) {
    const t = open(o); t.map.flyTo(at(km), 15, { duration: 0.8 });
    assert.deepEqual(t.gl.calls, [], name + ": nothing moves in the light");
    const dip = t.c.childNodes.find((e) => e.classList.contains("mbx-dip"));
    assert.ok(dip && dip.classList.contains("on"), name + ": the map goes dark");
    t.run(120); assert.equal(t.gl.calls.length, 1); assert.equal(t.gl.calls[0][0], "jumpTo", name);
    t.run(700); assert.ok(!t.c.childNodes.includes(dip), name + ": light again and gone");
  }
});
test("camera: the dark waits for the new map (0.4 s at most), and a newer camera move wins", () => {
  let t = open(); t.gl.tiles = false; t.map.flyTo(at(300), 15); t.run(450);
  let dip = t.c.childNodes.find((e) => e.classList.contains("mbx-dip")); assert.ok(dip.classList.contains("on"), "no tiles yet: dark");
  t.run(300); assert.ok(!dip.classList.contains("on"), "0.4 s later: light in any case");
  t = open(); t.map.flyTo(at(300), 15); t.run(50); t.map.setView(at(0.1), 15, { animate: false }); t.run(900);
  assert.equal(t.gl.calls.filter((x) => x[0] === "jumpTo").length, 1, "only the newer move happened"); assert.ok(Math.abs(t.map.getCenter().lat - at(0.1)[0]) < 1e-6);
});
test("camera: a card and the map move as one thing (same time, same curve) when the way is short", () => {
  let t = open(); t.map.flyTo(at(0.4), 17, { sync: 450, easing: "--e-in" });
  let q = t.gl.calls[0][1]; assert.equal(q.duration, 450); assert.ok(Math.abs(q.easing(0.244) - 0.83) < 0.02, "the curve of the card: 83 % after 110 ms, got " + q.easing(0.244));
  t = open(); t.map.flyTo(at(3), 17, { sync: 450, easing: "--e-in" }); q = t.gl.calls[0][1];
  assert.ok(q.duration > 1000 && !q.easing, "a long way keeps the time of its length and the soft curve of the map");
  t = open(); t.map.panBy([0, 120], { animate: true, duration: 0.45, easing: "--e-in" }); assert.equal(t.gl.calls[0][2].duration, 450); assert.equal(typeof t.gl.calls[0][2].easing, "function");
});
test("camera: showAt (after ÖL!) moves nothing when my pin is in view, and flies when it is not", () => {
  let t = open(); t.map.showAt(at(0.2), 15); assert.equal(t.gl.calls.length, 0, "in view: the map stands still");
  t = open(); t.map.showAt(at(1.5), 15); assert.equal(t.gl.calls[0][0], "flyTo", "out of view: a flight, not a jump");
  t = open({ z: 12 }); t.map.showAt(at(0), 15); assert.equal(t.gl.calls[0][0], "flyTo"); assert.equal(t.gl.calls[0][1].zoom, 14, "zoomed out: in to zoom 15");
  assert.match(read("docs/js/app-beer.js"), /uiTry\("view", function \(\) \{ map\.showAt\(/);
});
test("camera: animate with no time = by distance; a given time stays", () => {
  let t = open(); t.map.setView(at(2), 15, { animate: true }); assert.equal(t.gl.calls[0][0], "flyTo"); assert.ok(t.gl.calls[0][1].duration > 500);
  t = open(); t.map.panTo(at(0.1)); assert.equal(t.gl.calls[0][0], "easeTo"); assert.equal(t.gl.calls[0][1].duration, 300);
  t = open(); t.map.setView(at(50), 15); assert.equal(t.gl.calls[0][0], "jumpTo", "no animate = a jump, as before");
});
