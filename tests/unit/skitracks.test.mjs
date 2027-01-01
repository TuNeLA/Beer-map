// js/skitracks.js + docs/skitracks.json: the ski tracks in winter when snow lies on the ground (research R2 idea 6). Real app code, no browser.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadScript, DOCS } from "./load.mjs";

const J = JSON.parse(fs.readFileSync(path.join(DOCS, "skitracks.json"), "utf8")), kx = 111320 * Math.cos((60.15 * Math.PI) / 180), d = (a, b) => Math.hypot((a[0] - b[0]) * kx, (a[1] - b[1]) * 111320);
function app(o) {   // o: { snow, mo, d, h, alive, off }
  const layers = {}, src = {}, log = []; let sub = null; const m = { style: {}, on() {}, getLayer: (id) => layers[id], getSource: (id) => src[id], addSource(id, s) { src[id] = s; }, addLayer(l, b) { layers[l.id] = l; log.push([l.id, b]); }, setLayoutProperty(id, k, v) { (layers[id].layout = layers[id].layout || {})[k] = v; } }; layers["olnu-houses-3d"] = {};
  const S = { now: () => ({ wx: { fallen: o.snow } }), _parts: () => ({ mo: o.mo, d: o.d, h: o.h }), clock: () => 0, off: () => !!o.off, alive: () => o.alive !== false, on: (f) => { sub = f; } }, credits = {};
  const w = loadScript("js/skitracks.js", { Math, PNSeason: S, TREES3D: { kit: { map: () => m, std: () => true, before: () => undefined } }, BASEMAP: { setExtraAttribution: (h, k) => { credits[k] = h; } }, fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve(J) }), setTimeout, setInterval: (f) => { f(); return 0; }, clearInterval() {} });
  w.SKITRACKS.init({ map: {} }); return new Promise((r) => setTimeout(() => r({ K: w.SKITRACKS, layers, src, log, credits, again: () => sub() }), 15));
}
const J10 = { snow: true, mo: 1, d: 10, h: 19 }, vis = (a, id) => (a.layers[id] ? a.layers[id].layout.visibility : "no layer");
test("only in winter and only when snow lies on the ground; the lamps burn in the evening", async () => {
  const a = await app(J10); assert.equal(vis(a, "olnu-ski-line"), "visible"); assert.equal(vis(a, "olnu-ski-lamp"), "visible"); assert.match(a.credits.ski, /OpenStreetMap/);
  const night = await app({ ...J10, h: 23 }); assert.equal(vis(night, "olnu-ski-line"), "visible"); assert.equal(vis(night, "olnu-ski-lamp"), "none"); assert.equal(vis(night, "olnu-ski-glow"), "none");
  for (const o of [{ snow: false }, { mo: 7 }, { mo: 4, d: 16 }, { alive: false }, { off: true }]) { const b = await app({ ...J10, ...o }); assert.equal(b.K._season(), ""); assert.equal(vis(b, "olnu-ski-line"), "no layer", JSON.stringify(o)); }
});
test("the snow melts: the tracks go", async () => { const o = { ...J10 }, a = await app(o); o.snow = false; a.again(); assert.ok(["olnu-ski-line", "olnu-ski-lamp", "olnu-ski-glow"].every((l) => vis(a, l) === "none")); });
test("under the houses, and never in the colour of a bar", async () => {
  const a = await app(J10); assert.equal(a.log.length, 4); a.log.forEach((l) => assert.equal(l[1], "olnu-houses-3d")); const src = fs.readFileSync(path.join(DOCS, "js/skitracks.js"), "utf8");
  (src.match(/"#[0-9a-f]{6}"/g) || []).forEach((c) => assert.ok(parseInt(c.slice(6, 8), 16) >= parseInt(c.slice(2, 4), 16), c + ": cool white, blue is not less than red"));
});
test("a lamp for about every 40 m of a lit track, 4 m beside it, also round a corner", async () => {
  const { K } = await app(J10), o = [15.2, 60.16], at = (x, y) => [o[0] + x / kx, o[1] + y / 111320], way = [at(0, 0), at(100, 0), at(100, 100), at(250, 100)], l = K._lamps(way, 4); assert.ok(d(K._lamps(way, 0)[0], at(20, 0)) < 0.5, "from far away: on the line"); assert.equal(l.length, 9); assert.ok(d(l[0], at(20, -4)) < 0.5, "to the right of the way"); for (let i = 1; i < l.length; i++) assert.ok(d(l[i], l[i - 1]) < 46 && d(l[i], l[i - 1]) > 22);
});
test("the data: 27 pieces near Ludvika, 6 km of them lit; nothing in it says open or closed", () => {
  const T = J.towns.ludvika; assert.equal(T.length, 27); const km = (f) => T.filter(f).reduce((s, x) => s + x.l.reduce((q, p, i) => q + (i ? d(p, x.l[i - 1]) : 0), 0), 0) / 1000; assert.ok(Math.abs(km((x) => x.lit) - 6.4) < 0.3); assert.ok(km(() => true) > 15);
  T.forEach((x) => { assert.deepEqual(Object.keys(x), ["lit", "l"]); x.l.forEach((p) => assert.ok(p[0] > 15.1 && p[0] < 15.3 && p[1] > 60.11 && p[1] < 60.19)); }); assert.match(J.src, /OpenStreetMap contributors, ODbL/);
});
