// js/landmarks3d.js + docs/landmarks.json: the bell tower, the water tower and the heating plant of Ludvika (owner 1 Jan 2027: "make sure
// that the buildings are the best"). Real app code, no browser. The picture: tests/e2e/trees-pw.js.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadScript, DOCS } from "./load.mjs";

const J = JSON.parse(fs.readFileSync(path.join(DOCS, "landmarks.json"), "utf8")), rgb = (h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16) / 255);
const kx = 111320 * Math.cos((60.15 * Math.PI) / 180), near = (a, b) => Math.hypot((a[0] - b[0]) * kx, (a[1] - b[1]) * 110540);
const houses = () => { const out = [], dir = path.join(DOCS, "buildings3d"); for (const f of fs.readdirSync(dir)) if (/^lm-3007_37[89]\.json$/.test(f)) JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).features.forEach((q) => { const r = q.geometry.coordinates[0]; let x = 0, y = 0; for (let i = 0; i + 1 < r.length; i++) { x += r[i][0]; y += r[i][1]; } out.push({ c: [x / (r.length - 1), y / (r.length - 1)], p: q.properties, r }); }); return out; };
function app(extra) {
  const layers = {}, m = { style: {}, layers, getZoom: () => 16, getLayer: (id) => layers[id], addLayer(l) { layers[l.id] = l; }, removeLayer(id) { delete layers[id]; }, on() {} }; let synced = 0;
  const kit = { map: () => m, mx: (l) => l / 360 + 0.5, my: (l) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (l * Math.PI) / 360)) / (2 * Math.PI), rgb, CIRC: 40075016.69, SHADE: [0.451, 0.501], std: () => true, before: () => undefined };
  const w = loadScript("js/landmarks3d.js", Object.assign({ Math, Float32Array, TREES3D: { kit }, MAP3D: { _sync() { synced++; } }, fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(JSON.stringify(J))) }), setTimeout, setInterval: (f) => { f(); return 0; }, clearInterval() {} }, extra));
  return { w, m, L: w.LANDMARKS3D, synced: () => synced };
}
test("each landmark says what is measured and what is a guess, and its height fits the measured class", () => {
  const H = { klockstapel: [15, 20], vattentorn: [10, 15], varmetank: [30, 45], skorsten: [20, 45] }; assert.deepEqual(J.items.map((i) => i.id).sort(), Object.keys(H).sort());
  J.items.forEach((i) => { const top = Math.max(...i.t.map((p) => p[4])); assert.ok(top >= H[i.id][0] && top <= H[i.id][1], i.id + " " + top + " m"); assert.match(i.src, /Lantmäteriet outline/); assert.ok(/guess/i.test(i.src) || i.id === "varmetank", i.id + ": name the guess"); });
});
test("each one stands on its official outline, and is not wider than it", () => {
  const H = houses(); J.items.filter((i) => i.id !== "skorsten").forEach((i) => {   // the chimney is 3.5 m2: our house files start at 5 m2
    const h = H.filter((q) => near(q.c, i.at) < 1.2); assert.equal(h.length, 1, i.id + " stands on one house of our files"); const half = Math.max(...h[0].r.map((p) => near(p, h[0].c))), wide = Math.max(...i.t.map((p) => Math.max(p[1], p[2]) * (p[0] === 4 ? Math.SQRT2 : 1))); assert.ok(wide < half + 0.6 && wide > half - 1.5, i.id + " " + wide.toFixed(1) + " / " + half.toFixed(1));
  });
});
test("the plain house under a landmark steps aside, its neighbours stay", async () => {
  const { L, m, w, synced } = app(); L.init({ map: {} }); assert.equal(L.owns(J.items[0].at), false, "not loaded yet: the plain house is drawn"); await new Promise((r) => setTimeout(r, 20));
  const own = houses().filter((q) => L.owns(q.c)); assert.equal(own.length, 3, "bell tower, water tower, tank"); assert.equal(synced(), 1, "the houses are made again once"); assert.equal(m.layers["olnu-landmarks"].slot, "middle"); assert.equal(m.layers["olnu-landmarks"].renderingMode, "3d");
  const s = L._state(); assert.ok(s.on && s.n === 4 && s.tri > 200 && s.tri < 1500, JSON.stringify(s)); w.localStorage.setItem("pn_roofs", "0"); assert.equal(L.owns(J.items[0].at), false, "switched off: the plain house is back");
});
test("the walls look outwards and the lids up (else they are dark)", () => {
  const { L } = app(); J.items.forEach((i) => { const b = L._build({ t: i.t, turn: i.turn }, rgb), v = b.v; let bad = 0, n = 0; for (let k = 0; k < v.length; k += 27) { const x = (v[k] + v[k + 9] + v[k + 18]) / 3, y = (v[k + 1] + v[k + 10] + v[k + 19]) / 3; n++; if (Math.abs(v[k + 5]) < 0.99 ? v[k + 3] * x + v[k + 4] * y < 0 : v[k + 5] < 0) bad++; } assert.ok(n > 30); assert.equal(bad, 0, i.id); });
});
test("the shadow is one outline around all corners", () => {
  const { L } = app(), h = L._hull([[0, 0], [4, 0], [4, 4], [0, 4], [2, 2], [1, 3], [4, 2]]); assert.equal(h.length, 4); assert.equal(h.map((p) => p.join()).sort().join(" "), "0,0 0,4 4,0 4,4");
});
