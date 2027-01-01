// js/houses3d.js: real roofs for the Lantmäteriet houses (owner 1 Jan 2027: "make sure that the buildings are the best").
// Real app code, no browser. The picture itself: tests/e2e/roofs-pw.js (stub map) and houses-map-pw.js (real map).
import test from "node:test";
import assert from "node:assert/strict";
import { loadScript } from "./load.mjs";

const wasm = { Module: class {} }, answer = (n) => () => Promise.resolve({ status: 200, arrayBuffer: () => Promise.resolve({ byteLength: n }) });
function fakeMap() {
  const layers = {}, src = {}, calls = [];
  return { calls, layers, src, painter: { _lightsUniforms: null, uploadCommonLightUniforms(c, prog) { calls.push(["map light", prog.name]); } },
    getLayer: (id) => layers[id], addLayer(l) { layers[l.id] = l; }, removeLayer(id) { delete layers[id]; }, getSource: (id) => src[id], addSource(id, o) { src[id] = { o, setData(d) { this.data = d; } }; },
    setPaintProperty(id, k, v) { layers[id].paint[k] = v; }, setLayoutProperty(id, k, v) { layers[id].layout = Object.assign(layers[id].layout || {}, { [k]: v }); }, getZoom: () => 16, areTilesLoaded: () => true, queryRenderedFeatures: () => [] };
}
async function ready(extra) {
  const w = loadScript("js/houses3d.js", Object.assign({ WebAssembly: wasm, Uint8Array, Math, Date, performance: { now: () => 1000 }, mapboxgl: { buildingGenUrl: "/x.wasm" }, fetch: answer(90000) }, extra));
  const H = w.HOUSES3D; await new Promise((ok) => { if (H.check(ok)) ok(); setTimeout(ok, 20); }); return H;
}
const kx = 111320 * Math.cos((60.15 * Math.PI) / 180), at = (x, y) => [15.19 + x / kx, 60.15 + y / 110540], box = (x, y, w, h) => [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h), at(x, y)];
const house = (x, y, p) => ({ f: { properties: p, geometry: { coordinates: [box(x, y, 12, 10)] } }, pts: null });
const O = { std: true, base: "#8b87b0", dark: "dusk" };

test("no roof generator (old phone, data saver, no answer, switched off) = ok() is false, so MAP3D keeps the plain blocks", async () => {
  assert.equal((await ready()).ok(), true);
  assert.equal((await ready({ fetch: answer(10) })).ok(), false);
  assert.equal((await ready({ fetch: () => Promise.reject(new Error("offline")) })).ok(), false);
  assert.equal((await ready({ WebAssembly: undefined })).ok(), false);
  assert.equal((await ready({ navigator: { connection: { saveData: true } } })).ok(), false);
});
test("a villa = one house with walls that get windows, on a stone foot; a shed has no windows; a house far away is a plain block, not lost", async () => {
  const H = await ready(), m = fakeMap(); assert.ok(H.ensure(m, O));
  H.feed(m, [house(0, 0, { h: 7, c: "b", r: 1 }), house(40, 0, { h: 3, c: "k", r: 3 }), house(5000, 0, { h: 7, c: "b", r: 1 })], [15.19, 60.15], 16, 1);
  const F = m.src[H.SRC].data.features, P = F.filter((f) => f.geometry.type === "Polygon"), L = F.filter((f) => f.geometry.type === "LineString");
  assert.equal(P.length, 2); assert.equal(L.length, 4, "four walls of the villa"); assert.ok(L.every((l) => l.properties.source_id === P[0].properties.source_id));
  assert.deepEqual([P[0].properties.r, P[0].properties.h, P[0].properties.b], ["gabled", 3.5, 0.5], "7 m to the top = 3.5 m walls + a 3.5 m gable"); assert.deepEqual([P[1].properties.r, P[1].properties.b], ["flat", 0]);
  assert.equal(m.src["olnu-roofs-rest"].data.features.length, 1, "the far one"); assert.equal(m.layers["olnu-roofs-rest"].paint["fill-extrusion-color"], O.base);
  assert.equal(new Set(F.map((f) => f.id)).size, F.length, "each feature has its own id");
});
test("feed: nothing new on the spot, a new set after a walk, \"far\" when the old set does not reach the new place at all", async () => {
  const H = await ready(), m = fakeMap(), L = [house(0, 0, { h: 7, c: "b", r: 1 })], at0 = [15.19, 60.15]; H.ensure(m, O);
  assert.equal(H.feed(m, L, at0, 16, 1), true); assert.equal(H.feed(m, L, at0, 16, 1), false);
  assert.equal(H.feed(m, L, [15.19, 60.15 + 400 / 110540], 16, 1), true, "400 m: the old roofs are still there");
  assert.equal(H.feed(m, L, [15.19 + 1600 / kx, 60.15], 16, 1), "far", "1.6 km: nothing is drawn until the new set is ready");
});
test("a house with a bar: flat roof for the lit slab, shop windows only at the bar, normal windows above", async () => {
  const H = await ready(), m = fakeMap(); H.ensure(m, O);
  H.feed(m, [{ f: { properties: { h: 12, c: "b", r: 1 }, geometry: { coordinates: [box(0, 0, 60, 40)] } }, pts: [at(30, -1)] }], [15.19, 60.15], 16, 1);
  const F = m.src[H.SRC].data.features, P = F.filter((f) => f.geometry.type === "Polygon"); assert.equal(P.length, 2);
  const low = P[0].properties, up = P[1].properties, walls = (id) => F.filter((f) => f.geometry.type === "LineString" && f.properties.source_id === id).length;
  assert.deepEqual([low.b, low.h, low.bar, low.r], [0, 3.6, 1, "flat"]); assert.deepEqual([up.b, up.h, up.r], [3.6, 10, "flat"]); assert.equal(H.barH(12, 1), 10);
  assert.equal(walls(P[0].id), 1, "only the wall at the street (16 m around the bar)"); assert.equal(walls(P[1].id), 4);
});
test("each house throws its own shadow: away from the sun (north-east), as long as the house is high, one shape for the two", async () => {
  const H = await ready(), m = fakeMap(); H.ensure(m, O); H.feed(m, [house(0, 0, { h: 9, c: "b", r: 1 }), house(40, 0, { h: 3, c: "k", r: 3 })], [15.19, 60.15], 16, 1);
  const S = m.src["olnu-roofs-shade"].data.features; assert.equal(S.length, 2);
  const far = (f) => { const P = f.geometry.coordinates.flat(2); return [Math.max(...P.map((p) => (p[0] - 15.19) * kx)), Math.max(...P.map((p) => (p[1] - 60.15) * 110540)), Math.min(...P.map((p) => (p[0] - 15.19) * kx)), Math.min(...P.map((p) => (p[1] - 60.15) * 110540))]; };
  const a = far(S[0]), b = far(S[1]); assert.ok(a[0] > 12.5 && a[1] > 10.5 && a[2] > -0.01 && a[3] > -0.01, "to the north-east only: " + a);
  assert.ok(Math.abs((a[1] - 10) / (b[1] - 10) - 3) < 0.05, "9 m high = 3 times the shadow of 3 m"); assert.ok(S[0].geometry.coordinates.length >= 3, "moved outline + the strips of the two walls that face away");
  const o = m.layers["olnu-roofs-shadow"].paint["fill-extrusion-opacity"]; assert.ok(o[o.length - 1] < 0.5);
});
test("our map has no 3D light: only the houses get a sun of their own, every other layer keeps what it had", async () => {
  const H = await ready(), m = fakeMap(); assert.ok(H.ensure(m, O)); assert.ok(H.ensure(m, O), "a second call does not wrap it again");
  let got = null; const house3d = { name: "building", setLightsUniformValues(c, v) { got = v; } };
  m.painter.uploadCommonLightUniforms({}, house3d); assert.ok(got && got.u_lighting_directional_color[0] > 0.1 && got.u_lighting_ambient_color[0] > 0, "without this every house is black (real map, 1 Jan 2027)");
  const d = got.u_lighting_directional_dir; assert.ok(Math.abs(Math.hypot(...d) - 1) < 1e-9 && d[2] > 0.5);
  m.painter.uploadCommonLightUniforms({}, { name: "fillExtrusion" }); assert.deepEqual(m.calls, [["map light", "fillExtrusion"]]);
  m.painter._lightsUniforms = { own: 1 }; got = null; m.painter.uploadCommonLightUniforms({}, house3d); assert.equal(got, null, "a map style with its own light keeps it"); assert.equal(m.calls.length, 2);
});
test("a mapbox-gl build without that inner name: no roofs, plain blocks", async () => { const H = await ready(), m = fakeMap(); delete m.painter.uploadCommonLightUniforms; m.painter = {}; assert.equal(H.ensure(m, O), false); assert.equal(H.ok(), false); });
test("a flat roof has the same colour as the plain blocks far away, so the town does not change colour when the roofs come", async () => {
  for (const [base, dark] of [["#8b87b0", "dusk"], ["#55618a", "night"]]) {
    const H = await ready(), m = fakeMap(); H.ensure(m, { std: true, base, dark }); let L = null; m.painter.uploadCommonLightUniforms({}, { name: "building", setLightsUniformValues(c, v) { L = v; } });
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16)), c = rgb(base), lum = (c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722) / 255, block = c.map((v) => (v + 7.65) * Math.max(1, 1.5 - lum));
    const roofs = m.layers[H.ROOFS].paint["building-color"][3], roof = rgb(roofs[roofs.length - 1]), glow = m.layers[H.ROOFS].paint["building-emissive-strength"], g = glow[glow.indexOf("roof") + 1];
    roof.forEach((v, i) => { const lit = Math.pow(L.u_lighting_ambient_color[i] + L.u_lighting_directional_color[i] * L.u_lighting_directional_dir[2], 1 / 2.2), seen = v * g + v * lit * (1 - g); assert.ok(Math.abs(seen - block[i]) < 4, base + " " + i + ": " + seen + " / " + block[i]); });
    // the side of a roof that has no sun: darker, but the same hue (it was brown when only the sun was blue)
    const dark2 = roof.map((v, i) => { const lit = Math.pow(L.u_lighting_ambient_color[i], 1 / 2.2); return v * g + v * lit * (1 - g); }), q = (a) => [a[0] / a[1], a[2] / a[1]]; q(dark2).forEach((v, i) => assert.ok(Math.abs(v / q(block)[i] - 1) < 0.1, base + " hue " + v.toFixed(2) + " / " + q(block)[i].toFixed(2))); assert.ok(dark2[1] < block[1] * 0.85);
    // a window with no lamp is grey glass, not brown, and much darker than a lit one
    const W = m.layers[H.ROOFS].paint["building-color"], lamp = rgb(W[5][3][3]), n = Math.cos((42 * Math.PI) / 180) * Math.sin((34 * Math.PI) / 180), off = lamp.map((v, i) => v * Math.pow(L.u_lighting_ambient_color[i] + L.u_lighting_directional_color[i] * n, 1 / 2.2)); assert.ok(off[0] - off[2] < 12, "brown glass: " + off.map(Math.round)); assert.ok(off[0] < lamp[0] * 0.5);
  }
});
test("snow on the ground = the same snow on all roofs, near and far, and the walls stay as they are", async () => {
  const on = { PNSeason: { off: () => false, light: () => false, now: () => ({ wx: { fallen: true } }) } }, H = await ready(on), m = fakeMap(), D = await ready(), d = fakeMap(); H.ensure(m, O); D.ensure(d, O);
  assert.equal(D.tint(O.base, true), O.base); const t = H.tint(O.base, true), lum = (h) => [1, 3, 5].reduce((s, i) => s + parseInt(h.substr(i, 2), 16), 0);
  assert.ok(lum(t) > lum(O.base) + 60, t); assert.equal(m.layers["olnu-roofs-rest"].paint["fill-extrusion-color"], t, "the far houses too");
  const col = (x) => x.layers["olnu-roofs-3d"].paint["building-color"]; assert.equal(typeof col(m)[3], "string", "one snow colour, no red tiles"); assert.deepEqual(JSON.stringify(col(m).at(-1)), JSON.stringify(col(d).at(-1)), "walls");
});
test("fewer lit windows late at night than in the evening, none by day styles", async () => {
  const at = async (h, dark) => { const H = await ready({ Date: class extends Date { getHours() { return h; } } }), m = fakeMap(); H.ensure(m, { std: true, base: "#8b87b0", dark }); return m.layers[H.ROOFS].paint["building-facade-emissive-chance"]; };
  assert.ok(await at(20, "dusk") > await at(3, "dusk")); assert.ok(await at(3, "dusk") > 0); assert.equal(await at(20, ""), 0);
});
