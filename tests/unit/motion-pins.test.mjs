// Lane motion, 1 Jan 2027: (1) T6 item 7: the DOM pins move WITH the map (1/8 px steps) and stand on a whole screen pixel at rest. Old
// code: whole CSS px on every frame = 3 screen px on an iPhone, the faces shivered in a slow zoom. (2) T1-buttons 2: on iOS 27 the map
// library does not see a finger that moved 10 px or less (it cancels every touchmove, then iOS 27 drops the tap). Other phones: no change.
import test from "node:test";
import assert from "node:assert/strict";
import { open, page } from "./motion-lib.mjs";

const pos = (el) => /translate3d\((-?[\d.]+)px,\s*(-?[\d.]+)px/.exec(el.style.transform).slice(1).map(Number);
test("pins: at most 1/16 px from the map in each frame of a move, on a screen pixel at rest", () => {
  const t = open({ z: 16 }), L = t.win.L, mk = L.marker([60.1512, 15.1891], { icon: L.divIcon({ html: "x", className: "p", iconSize: [0, 0] }) });
  const pop = L.popup({ autoPan: false }).setLatLng([60.1505, 15.1859]).setContent("x");
  t.map.addLayer(mk); pop.openOn(t.map);
  let worst = 0, far = 0;
  for (let i = 1; i <= 90; i++) {   // a slow zoom: 1/90 of half a zoom step per frame
    t.gl.jumpTo({ zoom: 15 + 0.5 * i / 90 }); t.map._onMove();
    for (const [o, el] of [[mk, mk.getElement()], [pop, pop.getElement()]]) {
      const want = t.gl.project([o.getLatLng().lng, o.getLatLng().lat]), at = pos(el), d = Math.max(Math.abs(at[0] - want.x), Math.abs(at[1] - want.y)); worst = Math.max(worst, d); far += d;
    }
  }
  assert.ok(worst <= 1 / 16 + 1e-6, "worst distance to the map: " + worst.toFixed(3) + " px");
  t.map._onMoveEnd();
  for (const v of pos(mk.getElement())) assert.ok(Math.abs(v * 3 - Math.round(v * 3)) < 1e-6, "at rest on a screen pixel (3 per CSS px): " + v);
});

const SAFARI = (v) => "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/" + v + " Mobile/15E148 Safari/604.1";
const HOME = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36";
function guard(o) {
  const pg = page(o), box = pg.el("div"), M = pg.win.MBX, on = M.tapGuard(box);
  const send = (type, pts, target) => { const e = { touches: pts.map(([x, y]) => ({ clientX: x, clientY: y })), target: target || { closest: () => null }, stopped: false, stopPropagation() { e.stopped = true; } };
    (box.listeners[type] || []).forEach((f) => f(e)); return e.stopped; };
  return { on, send, box };
}
test("tap guard: iOS 27 only", () => {
  assert.equal(guard({ ua: SAFARI("27.0") }).on, true, "Safari 27");
  assert.equal(guard({ ua: SAFARI("28.1") }).on, true, "a newer Safari");
  assert.equal(guard({ ua: HOME, supports: true }).on, true, "the Home Screen app on iOS 27 (no version in its name)");
  for (const [n, o] of [["Safari 26.5", { ua: SAFARI("26.5"), supports: false }], ["Home Screen app on iOS 26", { ua: HOME }], ["Android", { ua: ANDROID, supports: true }]]) {
    const g = guard(o); assert.ok(!g.on, n); assert.deepEqual(Object.keys(g.box.listeners), [], n + ": no listener at all");
  }
});
test("tap guard: 6 px is a tap (hidden from the map library), 20 px is a pan, two fingers and a pop-up pass", () => {
  const g = guard({ ua: SAFARI("27.0") });
  g.send("touchstart", [[100, 100]]);
  assert.equal(g.send("touchmove", [[103, 100]]), true); assert.equal(g.send("touchmove", [[104, 104]]), true, "6 px wobble: hidden");
  g.send("touchstart", [[100, 100]]);
  assert.equal(g.send("touchmove", [[106, 100]]), true); assert.equal(g.send("touchmove", [[120, 100]]), false, "20 px: the map sees it");
  assert.equal(g.send("touchmove", [[102, 100]]), false, "once a pan, always a pan (the finger comes back)");
  g.send("touchstart", [[100, 100]]); g.send("touchstart", [[100, 100], [200, 200]]);
  assert.equal(g.send("touchmove", [[101, 100], [200, 201]]), false, "a pinch passes from the first move");
  g.send("touchstart", [[100, 100]], { closest: (q) => (q === ".leaflet-popup" ? {} : null) });
  assert.equal(g.send("touchmove", [[101, 100]]), false, "inside a pop-up: its own scroll");
});
