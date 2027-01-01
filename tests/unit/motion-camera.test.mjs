// Lane motion, 1 Jan 2027 (T6-motion 2.10, 2.14): the map camera (js/mbx.js, js/mapfeel.js) + the curve helper (js/mo.js), no browser.
// Old code: each flight took the same time for 100 m and for 200 km, "essential: true" made it ignore "reduce motion", and the map
// jumped after ÖL!. The GL map here is a recorder; the real library runs in tests/e2e/motion-pw.js.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
const REPO = process.env.MOTION_REPO || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (f) => fs.readFileSync(path.join(REPO, f), "utf8");

// the smallest page that mbx.js needs
export function page({ still = false } = {}) {
  const timers = []; let now = 0;
  const el = (tag) => {
    const cls = new Set();
    const e = { tagName: String(tag).toUpperCase(), style: {}, childNodes: [], parentNode: null, attrs: {}, clientWidth: 390, clientHeight: 844, offsetWidth: 1, listeners: {},
      classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) },
      appendChild(c) { c.parentNode = e; e.childNodes.push(c); return c; }, insertBefore(c) { c.parentNode = e; e.childNodes.unshift(c); return c; },
      removeChild(c) { e.childNodes = e.childNodes.filter((x) => x !== c); c.parentNode = null; },
      setAttribute(k, v) { e.attrs[k] = v; }, getAttribute: (k) => e.attrs[k], addEventListener(t, f) { (e.listeners[t] = e.listeners[t] || []).push(f); }, removeEventListener() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844, right: 390, bottom: 844 }), querySelector: () => null, closest: () => null };
    Object.defineProperty(e, "className", { get: () => [...cls].join(" "), set: (v) => { cls.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => cls.add(c)); } });
    Object.defineProperty(e, "firstChild", { get: () => e.childNodes[0] || null }); Object.defineProperty(e, "lastChild", { get: () => e.childNodes[e.childNodes.length - 1] || null });
    return e;
  };
  const doc = { head: el("head"), body: el("body"), documentElement: el("html"), createElement: el, createElementNS: (n, t) => el(t), getElementById: () => null, addEventListener() {} };
  const win = { document: doc, navigator: { userAgent: "" }, performance: { now: () => now }, addEventListener() {}, removeEventListener() {}, devicePixelRatio: 3,
    matchMedia: (q) => ({ matches: still && /reduced-motion/.test(q) }), getComputedStyle: () => ({ position: "relative" }), console,
    setTimeout: (f, ms) => { timers.push({ f, at: now + (ms || 0) }); return timers.length; }, clearTimeout() {}, requestAnimationFrame: (f) => win.setTimeout(f, 16), Math, Element: function () {} };
  win.window = win;
  const ctx = vm.createContext(win);
  const TOK = { "--e-in": "cubic-bezier(.05,.7,.1,1)", "--e-io": "cubic-bezier(.42,0,.58,1)" };
  win.SMOOTH = { ease: (n, fb) => TOK[n] || fb };
  for (const f of ["docs/js/mo.js", "docs/js/mbx.js", "docs/js/mapfeel.js"]) if (fs.existsSync(path.join(REPO, f))) vm.runInContext(read(f), ctx);
  const run = (ms) => { const end = now + ms; for (;;) { const t = timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!t) break; timers.splice(timers.indexOf(t), 1); now = t.at; t.f(); } now = end; };
  return { win, el, run };
}
// a recorder in place of the Mapbox map (flat, north up)
export function fakeGL(win, lat, lng, z) {
  const calls = [], R = 512; let c = { lat, lng }, zoom = z - 1;
  const w = () => R * Math.pow(2, zoom), X = (q) => (q + 180) / 360 * w(), Y = (q) => { const s = Math.sin(q * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * w(); };
  const set = (o) => { if (o.center) c = { lng: o.center[0], lat: o.center[1] }; if (o.zoom != null) zoom = o.zoom; };
  const cont = win.document.createElement("div"), box = win.document.createElement("div");
  return { calls, tiles: true, on() {}, once() {}, getCanvasContainer: () => cont, getContainer: () => box, getZoom: () => zoom, getCenter: () => c, resize() {}, stop() { calls.push(["stop"]); },
    project: ([ln, la]) => ({ x: X(ln) - X(c.lng) + 195, y: Y(la) - Y(c.lat) + 422 }), isMoving: () => false, loaded: () => true, areTilesLoaded() { return this.tiles; },
    jumpTo(o) { calls.push(["jumpTo", o]); set(o); }, easeTo(o) { calls.push(["easeTo", o]); set(o); }, flyTo(o) { calls.push(["flyTo", o]); set(o); }, panBy(p, o) { calls.push(["panBy", p, o]); } };
}
export function open(o = {}) {
  const pg = page(o), c = pg.el("div"); c.id = "map";
  const map = pg.win.L.map(c, { center: [60.14997, 15.18679], zoom: o.z || 15, maxZoom: 19 }), gl = fakeGL(pg.win, 60.14997, 15.18679, o.z || 15);
  map._attachGL(gl); gl.calls.length = 0;
  return { ...pg, map, gl, c };
}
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
