// Lane show (2 Jan 2027). Owner I-206: "when I move the map around, this lightening thing or this darkening thing, it doesn't follow along that well";
// I-205: "everything darkens except around like things". The REAL js/seasonsky.js, js/seasonfw.js, js/fwplan.js and js/fwgl.js on a map that moves, no browser.
// The map draws in its own animation frame: before ours or after ours, both can happen.
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path"; import vm from "node:vm";
import { loadScript, DOCS } from "./load.mjs";

const PINS = [[15.18679, 60.14997], [15.18797, 60.15124], [15.18059, 60.15205], [15.18507, 60.15038], [15.19, 60.1535]];
// a camera like the one of the map: centre, zoom, tilt
function camera() {
  const c = { lng: 15.186, lat: 60.151, z: 14, pitch: 0 }, ev = {}, K = 512 / 360, M = (lat) => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 180 / Math.PI;
  const m = { c, ev, layers: [], paints: 0, on: (t, f) => { (ev[t] = ev[t] || []).push(f); }, getCenter: () => ({ lng: c.lng, lat: c.lat }), getZoom: () => c.z, getPitch: () => c.pitch, getBearing: () => 0, isMoving: () => true, triggerRepaint() { m.paints++; },
    getCanvas: () => ({ width: 780, height: 1688, style: { width: "390px", height: "844px" }, clientWidth: 390, clientHeight: 844 }),
    project(p) { const k = K * 2 ** c.z, x = (p[0] - c.lng) * k, y = (M(c.lat) - M(p[1])) * k, a = c.pitch * Math.PI / 180, f = 1200 / (1200 - y * Math.sin(a)); return { x: 195 + x * f, y: 422 + y * Math.cos(a) * f }; },
    unproject(q) { const k = K * 2 ** c.z; return { lng: c.lng + (q[0] - 195) / k, lat: (Math.atan(Math.exp((M(c.lat) - (q[1] - 422) / k) * Math.PI / 180)) * 360 / Math.PI) - 90 }; },   // flat view only
    getLayer: (id) => m.layers.find((l) => l.id === id), addLayer(l, at) { const i = at ? m.layers.findIndex((x) => x.id === at) : m.layers.length; m.layers.splice(i, 0, l); }, removeLayer(id) { m.layers = m.layers.filter((l) => l.id !== id); }, getSource: () => null, isStyleLoaded: () => true };
  return m;
}
const ctx2d = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {} })), set: (o, k, v) => { o[k] = v; return true; } });
function world(first) {   // first = "ours" | "map": who has the earlier place in the row of animation frames
  let T = 1000, rafs = [], id = 0; const m = camera(), rec = [], el = () => ({ style: {}, setAttribute() {}, appendChild(x) { x.parentNode = this; }, getContext: () => ctx2d, width: 0, height: 0 });
  const w = loadScript("js/seasonclock.js", { setInterval: () => 0, clearInterval() {}, setTimeout: (f, ms) => (ms < 5 ? setTimeout(f, 0) : 0), clearTimeout() {}, performance: { now: () => T }, requestAnimationFrame: (f) => { rafs.push(f); return ++id; }, cancelAnimationFrame() { rafs = []; } });
  w.document = { addEventListener() {}, readyState: "loading", hidden: false, createElement: el, querySelector: (s) => (s === ".ss-sky" ? { parentNode: {} } : null), getElementById: () => null };
  w.BASEMAP = { isMapbox: () => true, mapbox: () => ({ getMapboxMap: () => m }) };
  w.GLBARS = { on: () => true, rects: () => PINS.map((p, i) => { const q = m.project(p); return { l: q.x - 16, t: q.y - 16, r: q.x + 16, b: q.y + 16, id: i }; }), _me: () => null };
  const run = (rel) => vm.runInContext(fs.readFileSync(path.join(DOCS, rel), "utf8"), w, { filename: rel });
  run("js/seasonsky.js"); run("js/seasonfw.js"); run("js/fwplan.js");
  w.PN.fwgl = { stats: { lod: 0 }, draw(pane, plan, t, a, v, holes) { rec.push({ x: v.x, y: v.y, holes: holes.map((h) => [(h[0] + h[2]) / 2 + (v.dx || 0), (h[1] + h[3]) / 2 + (v.dy || 0)]) }); return true; }, dark: () => true, hide() {}, end() {} };
  w.PNSky.init({ map: { getPane: () => null, createPane: () => el(), getContainer: () => ({ clientWidth: 390, clientHeight: 844, contains: () => true, getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844 }) }), on() {} } });
  const frame = (move) => { T += 16.7; const ours = rafs; rafs = []; const a = () => ours.forEach((f) => f(T)), b = () => { if (!move) return; move(m.c); (m.ev.render || []).forEach((f) => f({})); }; if (first === "ours") { a(); b(); } else { b(); a(); } };
  return { w, m, rec, frame };
}
async function worst(first, move) {
  const W = world(first), sc = W.w.PNSkyFx._scene({ id: "n|1", show: "night", pal: "newyear", fig: ["heart"], txt: "2027" }); W.w.PNSky.add(sc); await new Promise((r) => setTimeout(r, 15));
  for (let i = 0; i < 30; i++) W.frame(); const s0 = W.rec.at(-1), foot = W.m.unproject([s0.x, s0.y]); let hole = 0, stage = 0, n0 = W.rec.length;
  for (let i = 0; i < 60; i++) {   // one second of a finger on the map; after each frame: is what we drew last where the map has it?
    W.frame((c) => move(c, i)); const r = W.rec.at(-1), q = W.m.project([foot.lng, foot.lat]); stage = Math.max(stage, Math.hypot(r.x - q.x, r.y - q.y));
    PINS.forEach((p, k) => { const t = W.m.project(p); hole = Math.max(hole, Math.hypot(r.holes[k][0] - t.x, r.holes[k][1] - t.y)); });
  }
  return { hole, stage, draws: W.rec.length - n0 };
}
const MOVES = { pan: (c, i) => { c.lng += 0.0007 * Math.cos(i / 6); c.lat += 0.0001 * Math.cos(i / 6); }, zoom: (c) => { c.z += 0.02; }, tilt: (c) => { c.pitch = Math.min(55, c.pitch + 1); c.lng -= 0.00003; } };

for (const first of ["ours", "map"]) for (const name of Object.keys(MOVES)) test("the map moves (" + name + ", " + first + " first): rockets and free places less than 2 px wrong in each of 60 frames, drawn once a frame", async () => {
  const r = await worst(first, MOVES[name]); assert.ok(r.hole < 2, "free places " + r.hole.toFixed(1) + " px"); assert.ok(r.stage < 2, "rockets " + r.stage.toFixed(1) + " px"); assert.ok(r.draws >= 59 && r.draws <= 62, "draws " + r.draws);
});

test("the map stands still again: our own clock takes over after one frame", async () => {
  const W = world("ours"), sc = W.w.PNSkyFx._scene({ id: "n|1", show: "night", pal: "newyear", fig: ["heart"], txt: "2027" }); W.w.PNSky.add(sc); await new Promise((r) => setTimeout(r, 15));
  for (let i = 0; i < 10; i++) W.frame((c) => MOVES.pan(c, i)); const n = W.rec.length; for (let i = 0; i < 20; i++) W.frame(); assert.ok(W.rec.length - n >= 18, String(W.rec.length - n));
});
