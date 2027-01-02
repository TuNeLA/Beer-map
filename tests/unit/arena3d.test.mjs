// js/arena3d.js + docs/arenas.json + docs/arena-models.json + scripts/arena-hand.mjs (owner 2 Jan 2027, I-200: "in Leksand, the Tegera Arena
// isn't like any color, and it's a flag instead of whatever we had in Ludvika. And you know, there are bars inside of Tegera Arena").
// Real app code, no browser. Pictures of all of them: the lab in the DONE file of lane arena; the real map: tests/e2e/arena-pw.js (GitHub).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadScript, DOCS } from "./load.mjs";
import { INSIDE, applyArenas, bodyOf } from "../../scripts/arena-hand.mjs";

const json = (f) => JSON.parse(fs.readFileSync(path.join(DOCS, f), "utf8")), DOC = json("arenas.json"), MODELS = json("arena-models.json").halls, A = DOC.a, one = (id) => A.find((a) => a.id === id);
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16) / 255);
function app(list, extra) {
  const layers = {}, sources = {}, m = { style: { _loaded: true }, layers, sources, getZoom: () => 16, getCenter: () => ({ lat: list[0].lat, lng: list[0].lng }), isStyleLoaded: () => true, triggerRepaint() {}, on() {},
    getBounds: () => ({ getNorth: () => list[0].lat + 0.004, getSouth: () => list[0].lat - 0.004, getEast: () => list[0].lng + 0.008, getWest: () => list[0].lng - 0.008 }),
    getLayer: (id) => layers[id], addLayer(l) { layers[l.id] = l; }, removeLayer(id) { delete layers[id]; }, getSource: (id) => sources[id], addSource(id, s) { sources[id] = Object.assign({ setData(d) { s.data = d; } }, s); } };
  const kit = { map: () => m, mx: (l) => l / 360 + 0.5, my: (l) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (l * Math.PI) / 360)) / (2 * Math.PI), rgb, CIRC: 40075016.69, SHADE: [0.451, 0.501], std: () => true, before: () => undefined, season: () => ({}), look: () => ({ night: false }) };
  let synced = 0;
  const w = loadScript("js/arena3d.js", Object.assign({ Math, Float32Array, Int8Array, Uint8Array, ArrayBuffer, performance: { now: () => 0 }, TREES3D: { kit }, MAP3D: { _sync() { synced++; } }, BARS: { arenas: () => list, onArenas() {} }, fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({ halls: JSON.parse(JSON.stringify(MODELS)) }) }), setTimeout, setInterval: (f) => { f(); return 0; }, clearInterval() {} }, extra));
  return { w, m, layers, sources, A3: w.ARENA3D, synced: () => synced };
}
const lib = app(A).A3, spec = (id) => lib._spec(one(id), lib._spec.done ? null : (lib._spec.done = true, MODELS));
const size = (r) => { const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); return [d(r[0], r[1]), d(r[1], r[2])].sort((a, b) => a - b).map((x) => Math.round(x * 10) / 10); };

test("every ice arena has the hockey sign: no arena without a sport (a flag was the sign for 'we do not know')", () => {
  assert.deepEqual(A.filter((a) => !/^(hockey|fotboll)$/.test(a.s || "")).map((a) => a.id), []);
  assert.equal(one("a-tegera-arena").s, "hockey"); assert.equal(one("a-hitachi-arena").s, "hockey"); assert.equal(A.filter((a) => a.s === "fotboll").length, 2);
});
test("every arena with an outline gets a body, and the ice lies inside its walls; a park or a school next door gets none", () => {
  spec("a-tegera-arena"); const G = lib._geo, none = []; let n = 0;
  A.forEach((a) => {
    const S = lib._spec(a); if (!S) { none.push(a.id); return; } n++; if (S.globe) return; assert.ok(S.ring.length >= 3 && G.area(S.ring) > 0, a.id + ": counter-clockwise");
    const h = S.hole; if (!h) return; [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [1, 0]].forEach((q) => { const p = [q[0] * h[0], q[1] * h[1]]; assert.ok(G.inside(p, S.ring) && G.edge(p, S.ring) > 2, a.id + ": the opening keeps some roof round it"); });
    const half = S.ball ? [52.5, 34] : [30, 15]; assert.ok(half[0] * S.k <= h[0] + 3 && half[1] * S.k <= h[1] + 3, a.id + ": the ice fits under the opening"); assert.ok(S.zi < S.zs && S.zs < S.roof.z([0, 0]) + 3, a.id);
  });
  assert.deepEqual(none.sort(), ["a-fagerliden", "a-karrtorps-ip", "a-lodoseborg", "a-smedjehov", "a-stallet-norrkoping", "a-stora-hallen", "a-valhall", "a-vindelns-ishall"]); assert.equal(n, A.length - none.length);
});
test("the two that he knows are as big and as high as the laser says", () => {
  const T = spec("a-tegera-arena"), H = spec("a-hitachi-arena"); assert.deepEqual(size(T.ring), [83.5, 83.6]); assert.deepEqual(size(H.ring), [39.9, 64.9]);
  assert.equal(T.roof.z([-41, 0]), 20.1); assert.ok(Math.abs(T.roof.z([41.7, 0]) - 15.7) < 0.1); assert.ok(Math.abs(T.roof.z([14, 0]) - 18.55) < 0.1, "middle of the curve: 18.6 m measured");
  assert.equal(H.roof.z([0, 0]), 13); assert.ok(Math.abs(H.roof.z([0, 19.8]) - 8) < 0.1); assert.deepEqual(T.blocks.map((b) => b.h).slice(0, 2), [8.3, 12.1]);
  Object.keys(MODELS).forEach((id) => { assert.match(MODELS[id].src, MODELS[id].ball ? /OpenStreetMap/ : /Lantmäteriet/); assert.match(MODELS[id].src, /GUESS/, "what is measured and what is not"); });
});
test("a football ground is open: the real pitch and the real stands, no roof over the whole place (real map, Borlänge, 2 Jan 2027)", async () => {
  for (const [id, n] of [["a-domnarvsvallen", 2], ["a-behrn-arena", 4]]) {
    const S = spec(id); assert.ok(S.ball && S.roof.z([0, 0]) < 1 && S.blocks.length === n, id); assert.ok(lib._geo.area(S.ring) < 125 * 80, id + ": not the 26 651 m2 of the sports ground"); S.blocks.forEach((b) => assert.ok(lib._geo.area(b.r) > 300 && Math.max(b.t[2], b.t[4]) < 13, id));
  }
  const a = one("a-domnarvsvallen"), t = app([a]); t.A3.init({ map: {} }); await new Promise((r) => setTimeout(r, 20)); const k = 111320, at = (x, y) => [a.lng + x / (k * Math.cos(a.lat * Math.PI / 180)), a.lat + y / k];
  for (const [x, y, own, what] of [[99, 33, 1, "the east stand"], [26, 71, 1, "the north stand"], [37, -42, 0, "the sports hall"], [42, -65, 0, "the other sports hall"]]) assert.equal(t.A3.owns(at(x, y)), !!own, what);
});
test("walls look outwards and roofs look up (else they are dark)", () => {
  ["a-tegera-arena", "a-hitachi-arena", "a-wibe-arena", "a-borlange-ishall", "a-behrn-arena"].forEach((id) => {
    const S = spec(id), M = new lib._mesh(); lib._draw(M, S, lib._colours(1, false, one(id).s)); const b = M.l.body, N = 14; let walls = 0, roofs = 0;
    for (let i = 0; i < b.length; i += N * 3) {
      if (b[i + 12] === lib.MAT.roof) { roofs++; assert.ok(b[i + 5] > 0.5, id + ": a roof looks up"); }
      if (b[i + 12] === lib.MAT.wall) { const c = M.at, x = (b[i] + b[i + N] + b[i + 2 * N]) / 3, y = (b[i + 1] + b[i + 1 + N] + b[i + 1 + 2 * N]) / 3, out = [x + b[i + 3] * 0.6, y + b[i + 4] * 0.6], back = (p) => [(p[0] - c.x) * c.c + (p[1] - c.y) * c.s, -(p[0] - c.x) * c.s + (p[1] - c.y) * c.c]; walls++; if (!S.blocks.length && !S.up) assert.ok(!lib._geo.inside(back(out), S.ring), id + ": a wall looks out"); }
    } assert.ok(walls > 7 && roofs > 3, id);
  });
});
test("the layer: one for all, cheap, and the plain house of the base map under the hall is cut away", async () => {
  const t = app([one("a-hitachi-arena"), one("a-tegera-arena")]); t.A3.init({ map: {} }); await new Promise((r) => setTimeout(r, 20)); const l = t.layers["olnu-arenas"], s = t.A3._state();
  assert.equal(l.slot, "middle"); assert.equal(l.renderingMode, "3d"); assert.deepEqual(JSON.parse(JSON.stringify(s.ids)), ["a-hitachi-arena"], "only what the view shows"); assert.ok(s.tri < 400 && s.kb < 40, JSON.stringify(s));
  const c = t.layers["olnu-arena-clip"]; assert.equal(c.type, "clip"); assert.equal(c.slot, "top", "a clip layer takes away only what lies below it"); const F = t.sources["olnu-arena-clip"].data.features; assert.ok(F.length >= 4 && F.every((f) => f.properties.id === "a-hitachi-arena"), "bands across the whole hall: the base map can have two houses under one (Orsa)");
  const S = t.A3._spec(one("a-hitachi-arena")), M = (q) => [(q[0] - one("a-hitachi-arena").lng) * 111320 * Math.cos(one("a-hitachi-arena").lat * Math.PI / 180) - S.c[0], (q[1] - one("a-hitachi-arena").lat) * 111320 - S.c[1]], turn = (p) => [p[0] * Math.cos(S.a) + p[1] * Math.sin(S.a), -p[0] * Math.sin(S.a) + p[1] * Math.cos(S.a)];
  F.forEach((f) => f.geometry.coordinates[0].forEach((q) => { const p = turn(M(q)); assert.ok([S.ring].concat(S.blocks.map((b) => b.r)).some((r) => t.A3._geo.inside(p, r) && t.A3._geo.edge(p, r) > 0.9), "never outside the hall: the house next door stays"); })); assert.ok(t.synced() >= 1, "our own houses are made again once");
});
test("the plain house under a hall steps aside, its neighbours stay", async () => {
  const H = JSON.parse(fs.readFileSync(path.join(DOCS, "buildings3d/lm-3007_380.json"), "utf8")).features.map((f) => { const r = f.geometry.coordinates[0]; let x = 0, y = 0; for (let i = 0; i + 1 < r.length; i++) { x += r[i][0]; y += r[i][1]; } return { c: [x / (r.length - 1), y / (r.length - 1)], h: f.properties.h }; });
  const a = one("a-hitachi-arena"), d = (q) => Math.hypot((q.c[0] - a.lng) * 55400, (q.c[1] - a.lat) * 111400), t = app([a]), near = H.filter((q) => d(q) < 90); assert.ok(near.length >= 4);
  assert.equal(near.filter((q) => t.A3.owns(q.c)).length, 0, "not loaded yet: the plain house is drawn"); t.A3.init({ map: {} }); await new Promise((r) => setTimeout(r, 20));
  const own = near.filter((q) => t.A3.owns(q.c)); assert.equal(own.length, 1); assert.equal(own[0].h, 11.5, "the hall itself"); t.w.localStorage.setItem("pn_arena3d", "0"); assert.equal(near.filter((q) => t.A3.owns(q.c)).length, 0, "switched off: the plain house is back");
});
// the houses of Lantmäteriet at Tegera Arena: middle of the corners in metres from the arena's point (east, north), area, is it a part of the hall?
// Before: the middle of the curved front lies in front of its curve, so the plain house stood inside the model.
test("Leksand: the plain houses of the hall and its curved front step aside, the houses next door stay", async () => {
  const a = one("a-tegera-arena"), t = app([a]); t.A3.init({ map: {} }); await new Promise((r) => setTimeout(r, 20)); const k = 111320, at = (x, y) => [a.lng + x / (k * Math.cos(a.lat * Math.PI / 180)), a.lat + y / k];
  for (const [x, y, m2, own] of [[0, 3, 6991, 1], [-28, -39, 759, 1], [-43, 30, 471, 1], [45, -23, 310, 1], [25, 40, 294, 1], [-22, 54, 275, 1], [-56, 86, 3110, 0], [-55, 47, 783, 0], [-67, 29, 626, 0], [97, -47, 2366, 0], [93, -93, 2324, 0], [-100, -25, 1322, 0], [-111, 22, 1217, 0]]) assert.equal(t.A3.owns(at(x, y)), !!own, m2 + " m2");
});
test("the halls stand on the lifted ground of the far view (real map, 2 Jan 2027: at zoom 14 they were under it)", () => {
  const src = fs.readFileSync(path.join(DOCS, "js/arena3d.js"), "utf8"); assert.match(src, /p\.z\*u_k\.x\+u_up/); assert.match(src, /queryTerrainElevation/); assert.match(fs.readFileSync(path.join(DOCS, "js/landmarks3d.js"), "utf8"), /a_p\.z\*u_k\.x\+u_up/);
});
test("the bars inside: each with the arena's own page as its source, and the weekly list keeps them", () => {
  const I = INSIDE["a-tegera-arena"], l = one("a-tegera-arena").in; assert.equal(l.length, 8); assert.deepEqual(l.map((b) => b.id), I.list.map((b) => b.id)); I.list.forEach((b) => { assert.match(b.src, /^https:\/\/www\.matvidsiljan\.se\/restauranger\/tegera-arena\//); assert.ok(b.w[0] && b.w[1] && b.o > 0 && /^(bar|restaurant)$/.test(b.t), b.n); });
  assert.equal(new Set(l.map((b) => b.id)).size, 8); assert.ok(l.every((b) => (b.n + ", Tegera Arena").length <= 60), "the server takes 60 signs");
  const again = applyArenas([{ id: "a-tegera-arena", name: "Tegera Arena" }, { id: "a-x", name: "X", b: 0, g: [[[0, 0]]] }]); assert.equal(again[0].in.length, 8); assert.equal(again[0].s, "hockey"); assert.equal(again[1].g, null);
  assert.deepEqual(bodyOf({ building: "yes", "roof:shape": "gabled", height: "12" }, "name", 3000), { r: "g", h: 12 }); assert.deepEqual(bodyOf({ leisure: "sports_centre" }, "name", 60000), { b: 0 }); assert.deepEqual(bodyOf({ building: "school" }, "near", 1600), { b: 0 });
});
