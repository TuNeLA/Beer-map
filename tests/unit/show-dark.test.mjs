// Lane show (2 Jan 2027). Owner I-205: "when you press the 2027 button, everything darkens except around like things". The dark of a firework show
// is one layer of the map (PN.fwgl.dark in js/fwgl.js), under everything that is ours. The pixels: tests/e2e/party-pw.js, section "sync".
import test from "node:test"; import assert from "node:assert/strict"; import { loadScript } from "./load.mjs";

function map(layers) {
  const gl = new Proxy({ log: [] }, { get: (o, k) => (k in o ? o[k] : /^[A-Z0-9_]+$/.test(String(k)) ? String(k) : (...a) => { o.log.push([k, ...a]); return /create|Location/.test(k) ? {} : /Parameter/.test(k) ? true : /isContextLost/.test(k) ? false : undefined; }) });
  const m = { L: layers.map((l) => ({ ...l })), paints: 0, gl, getLayer: (id) => m.L.find((l) => l.id === id), getStyle: () => ({ layers: m.L.filter((l) => l.type !== "custom") }), addLayer(l, at) { const i = at ? m.L.findIndex((x) => x.id === at) : m.L.length; assert.ok(i >= 0); m.L.splice(i, 0, l); },
    removeLayer(id) { const l = m.getLayer(id); m.L = m.L.filter((x) => x !== l); if (l.onRemove) l.onRemove(m, gl); }, triggerRepaint() { m.paints++; }, project: () => ({ x: 100, y: 300 }), getPitch: () => 0, getCanvas: () => ({ width: 780, height: 1688, style: { width: "390px", height: "844px" } }) };
  return m;
}
const STD = [{ id: "olnu-houses", slot: "middle", type: "fill-extrusion" }, { id: "pn-ss-park", slot: "middle", type: "fill" }, { id: "pn-o-year", type: "fill-extrusion" }, { id: "pn-o-year-fx", type: "fill-extrusion" }, { id: "olnu-clouds", type: "circle" }, { id: "olnu-bar-dot", type: "symbol" }, { id: "olnu-bar-lbl", type: "symbol" }];
const load = () => loadScript("js/fwgl.js", { performance: { now: () => 0 }, setTimeout: () => 0, clearTimeout() {} }).PN.fwgl;

test("the dark lies over the base map and the houses, and under the golden year, the lamps, the bars and their names: no hole is needed", () => {
  const F = load(), m = map(STD); assert.equal(F.dark(m, 0.5, { ll: [15, 60], g: 1 }), true); assert.deepEqual(m.L.map((l) => l.id), ["olnu-houses", "pn-ss-park", "pn-dark", "pn-o-year", "pn-o-year-fx", "olnu-clouds", "olnu-bar-dot", "olnu-bar-lbl"]);
  const l = m.getLayer("pn-dark"); assert.equal(l.slot, undefined); l.render(m.gl); const d = m.gl.log.filter((x) => x[0] === "drawArrays"); assert.equal(d.length, 1, "one drawing for the whole screen"); assert.ok(m.gl.log.some((x) => x[0] === "blendEquation" && x[1] === "FUNC_ADD"), "the map gets its own way of mixing back");
  F.dark(m, 0, {}); assert.equal(m.getLayer("pn-dark"), undefined);
});
test("a map that stands still is drawn again only while the dark comes and goes", () => {
  const F = load(), m = map(STD), ll = [15, 60]; for (let i = 1; i <= 20; i++) F.dark(m, i / 20, { ll, g: i / 20 }); assert.ok(m.paints >= 19 && m.paints <= 21, String(m.paints)); const n = m.paints; for (let i = 0; i < 1000; i++) F.dark(m, 1, { ll, g: 1 }); assert.equal(m.paints, n);
});
test("soft: the ground loses 35 to 45 % of its light, streets and names less; black stays black, never below", () => {
  const D = load()._dim, hex = (h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16) / 255), dim = (c) => c.map((v, i) => Math.max(0, v * (1 - D[3]) - D[i] * (1 - v))), lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], loss = (h) => 1 - lum(dim(hex(h))) / lum(hex(h));
  for (const h of ["#443f66", "#3a3557"]) assert.ok(loss(h) > 0.35 && loss(h) < 0.45, h + " " + loss(h).toFixed(2)); assert.ok(loss("#9590b5") < 0.32, "a main street " + loss("#9590b5").toFixed(2)); assert.ok(loss("#e1def3") < 0.28, "a street name " + loss("#e1def3").toFixed(2)); assert.ok(dim([0, 0, 0]).every((v) => v === 0));
});
test("the style is not ready: no error, and the plain picture of js/fwgl.js flat() may take over", () => { const F = load(), m = map(STD); m.addLayer = () => { throw new Error("Style is not done loading"); }; assert.equal(F.dark(m, 1, { ll: [15, 60] }), false); assert.equal(F.dark(null, 1, {}), false); });
