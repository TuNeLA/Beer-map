// Lane motion, 1 Jan 2027: the smallest page + a recorder in place of the Mapbox map, to run js/mbx.js + js/mapfeel.js + js/mo.js in node.
// MOTION_REPO=<dir> runs the same tests on another copy of the code (the old one must be red).
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
export const REPO = process.env.MOTION_REPO || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const read = (f) => fs.readFileSync(path.join(REPO, f), "utf8");

// the smallest page that mbx.js needs
export function page({ still = false, ua = "", supports = false } = {}) {
  const timers = []; let now = 0;
  const el = (tag) => {
    const cls = new Set();
    const e = { tagName: String(tag).toUpperCase(), style: { setProperty(k, v) { e.style[k] = v; } }, childNodes: [], parentNode: null, attrs: {}, clientWidth: 390, clientHeight: 844, offsetWidth: 1, listeners: {},
      classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) },
      appendChild(c) { c.parentNode = e; e.childNodes.push(c); return c; }, insertBefore(c) { c.parentNode = e; e.childNodes.unshift(c); return c; },
      removeChild(c) { e.childNodes = e.childNodes.filter((x) => x !== c); c.parentNode = null; },
      setAttribute(k, v) { e.attrs[k] = v; }, getAttribute: (k) => e.attrs[k], addEventListener(t, f) { (e.listeners[t] = e.listeners[t] || []).push(f); }, removeEventListener() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844, right: 390, bottom: 844 }), querySelector: () => null, closest: () => null, contains: (x) => { for (; x; x = x.parentNode) if (x === e) return true; return false; } };
    Object.defineProperty(e, "className", { get: () => [...cls].join(" "), set: (v) => { cls.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => cls.add(c)); } });
    Object.defineProperty(e, "firstChild", { get: () => e.childNodes[0] || null }); Object.defineProperty(e, "lastChild", { get: () => e.childNodes[e.childNodes.length - 1] || null });
    return e;
  };
  const doc = { head: el("head"), body: el("body"), documentElement: el("html"), createElement: el, createElementNS: (n, t) => el(t), getElementById: () => null, addEventListener() {} };
  const win = { document: doc, navigator: { userAgent: ua }, CSS: { supports: () => supports }, performance: { now: () => now }, addEventListener() {}, removeEventListener() {}, devicePixelRatio: 3,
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
  const ears = {};   // emit("zoom") = the library says "zoom"
  return { calls, tiles: true, on(t, f) { (ears[t] = ears[t] || []).push(f); }, emit(t, e) { (ears[t] || []).forEach((f) => f(e || {})); }, handlers: { _originalZoom: undefined }, once() {}, getCanvasContainer: () => cont, getContainer: () => box, getZoom: () => zoom, getCenter: () => c, resize() {}, stop() { calls.push(["stop"]); },
    project: ([ln, la]) => ({ x: X(ln) - X(c.lng) + 195, y: Y(la) - Y(c.lat) + 422 }), isMoving: () => false, loaded: () => true, areTilesLoaded() { return this.tiles; },
    jumpTo(o) { calls.push(["jumpTo", o]); set(o); }, easeTo(o) { calls.push(["easeTo", o]); set(o); }, flyTo(o) { calls.push(["flyTo", o]); set(o); }, panBy(p, o) { calls.push(["panBy", p, o]); } };
}
export function open(o = {}) {
  const pg = page(o), c = pg.el("div"); c.id = "map";
  const map = pg.win.L.map(c, { center: [60.14997, 15.18679], zoom: o.z || 15, maxZoom: 19 }), gl = fakeGL(pg.win, 60.14997, 15.18679, o.z || 15);
  map._attachGL(gl); gl.calls.length = 0;
  return { ...pg, map, gl, c };
}
