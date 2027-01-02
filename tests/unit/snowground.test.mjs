// js/seasonmap.js palette(): the colours of the ground with snow, and back to the map style's own colours when the snow is gone. Real code, a fake map.
// Red on the code of 1 Jan 2027: Skymning kept the land, the water, the roads and the houses of Natt (hunt-map3d-7); its snow was violet (trees-c).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { DOCS } from "./load.mjs";

const cut = (f, a, b) => { const s = fs.readFileSync(DOCS + "/js/" + f, "utf8"), i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i > 0 && j > i, f + ": " + a); return s.slice(i, j); };
const CFG = Object.fromEntries(vm.runInNewContext(cut("basemap.js", "var STD =", "var BY = {}") + ";LIST").map((s) => [s.id, s.cfg])), SNOW = { wx: { fallen: true }, map: {} }, BARE = { wx: {}, map: {} }, AUTUMN = { wx: {}, map: { autumn: true } };
const K = ["colorLand", "colorWater", "colorRoads", "colorBuildings", "colorGreenspace", "colorIndustrial", "colorCommercial", "colorEducation", "colorMedical"];
// style() = the person picks a map style: js/basemap.js writes all its colours, then the season looks at the map again
function phone(first) {
  const now = {}, m = { setConfigProperty: (i, k, v) => { now[k] = v; }, getConfigProperty: (i, k) => now[k] }, c = vm.createContext({ W: { BASEMAP: { current: () => p.cur } }, allowed: () => true, pal: { on: "", orig: {} }, stats: {} }), p = { cur: first, now, PAL: null };
  vm.runInContext(cut("seasonmap.js", "var PAL =", "/* ---------- images"), c); p.PAL = c.PAL; p.see = (s) => c.palette(m, s); p.style = (id, s) => { p.cur = id; Object.assign(now, CFG[id] || {}); p.see(s); }; Object.assign(now, CFG[first]); return p;
}
const own = (p) => K.filter((k) => p.now[k] !== CFG[p.cur][k]);

test("snow, then an other map style, then the snow melts: the map has the colours of the style that one sees", () => {
  for (const [a, b] of [["mb-night", "mb-dusk"], ["mb-dusk", "mb-night"]]) {
    const p = phone(a); p.see(SNOW); assert.equal(p.now.colorLand, p.PAL.snow[a].colorLand); p.style(b, SNOW); assert.equal(p.now.colorLand, p.PAL.snow[b].colorLand, "snow in the new style too");
    p.see(BARE); assert.deepEqual(own(p), [], a + " -> " + b + ": " + own(p).map((k) => k + " " + p.now[k]).join(", "));
  }
});
test("the same with one style only, with autumn after the snow, and by way of the satellite map", () => {
  const p = phone("mb-dusk"); p.see(SNOW); p.see(AUTUMN); assert.equal(p.now.colorGreenspace, p.PAL.autumn["mb-dusk"].colorGreenspace); assert.equal(p.now.colorLand, CFG["mb-dusk"].colorLand); p.see(BARE); assert.deepEqual(own(p), []);
  const q = phone("mb-night"); q.see(SNOW); const was = JSON.stringify(q.now); q.style("mb-sat", SNOW); assert.equal(JSON.stringify(q.now), was, "nothing is written on a map that has no such colours"); q.style("mb-dusk", SNOW); q.see(BARE); assert.deepEqual(own(q), []);
});
test("snow is a cool grey-blue in both styles, not violet, and a little grey", () => {
  const P = phone("mb-dusk").PAL.snow, hsl = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16) / 255), x = Math.max(r, g, b), n = Math.min(r, g, b), d = x - n, l = (x + n) / 2; return [d ? 60 * (x === r ? ((g - b) / d + 6) % 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4) : 0, d ? 100 * d / (1 - Math.abs(2 * l - 1)) : 0]; };
  for (const st of ["mb-night", "mb-dusk"]) for (const k of ["colorLand", "colorGreenspace", "colorRoads", "colorBuildings"]) { const [h, s] = hsl(P[st][k]); assert.ok(h >= 212 && h <= 228, `${st} ${k} ${P[st][k]}: hue ${h.toFixed(0)}`); assert.ok(s >= 8 && s <= 26, `${st} ${k}: colour ${s.toFixed(0)} %`); }
});
