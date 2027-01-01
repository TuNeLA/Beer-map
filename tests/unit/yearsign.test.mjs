// js/yearsign.js: the golden year on the lake, 1-3 January (owner 1 Jan 2027: "Maybe have some 2027 3D things on the map").
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadScript, DOCS } from "./load.mjs";
const J = JSON.parse(fs.readFileSync(DOCS + "/season/digits.json", "utf8")), W = (parts, off) => { const w = loadScript("js/yearsign.js", { PNSeason: { off: () => !!off, alive: () => true, now: () => ({ p: parts }), reduced: () => false, light: () => false }, Map, Set, Int32Array, Uint8Array, Math }); w.PNYearSign._set(J); return w.PNYearSign; };
const kx = 111320 * Math.cos((60.15 * Math.PI) / 180), C = [15.19, 60.15], poly = (x0, y0, x1, y1) => ({ geometry: { type: "Polygon", coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map((p) => [C[0] + p[0] / kx, C[1] + p[1] / 111400])] } });
test("only 1, 2 and 3 January, the year of the clock, never when seasons are off", () => {
  assert.equal(W({ y: 2027, mo: 1, d: 1 })._ok(), "2027"); assert.equal(W({ y: 2028, mo: 1, d: 3 })._ok(), "2028");
  for (const d of [{ y: 2027, mo: 1, d: 4 }, { y: 2026, mo: 12, d: 31 }, { y: 2027, mo: 2, d: 1 }]) assert.equal(W(d)._ok(), "");
  assert.equal(W({ y: 2027, mo: 1, d: 1 }, true)._ok(), "");
});
test("it lies on the water, not on a bar and not half on land; the nearest place wins; a small pond gives a smaller sign", () => {
  const S = W({ y: 2027, mo: 1, d: 1 }), lake = poly(-900, 300, 900, 1400), r = S._place("2027", C, [[lake], []], [[C[0], C[1]]], []);
  assert.equal(r.on, "water"); assert.equal(r.w, 400); const y = (r.p[1] - C[1]) * 111400, hh = (130 * r.s) / 2; assert.ok(y - hh >= 300 && y + hh <= 1400, "inside the lake"); assert.ok(r.d < 500, "close to the town");
  const pond = S._place("2027", C, [[poly(-120, 300, 120, 420)], []], [], []); assert.ok(pond && pond.w < 200, JSON.stringify(pond));
  const bar = [C[0], C[1] + y / 111400], r2 = S._place("2027", C, [[lake], []], [bar], []); assert.ok(Math.abs(r2.p[0] - bar[0]) * kx > 60 || Math.abs(r2.p[1] - bar[1]) * 111400 > 60, "moved away from the bar");
  assert.equal(S._place("2027", C, [[], []], [], []), null, "no water and no park = no sign");
});
test("every ring is closed, heights go up with the size, and all four digits are there", () => {
  const S = W({ y: 2027, mo: 1, d: 1 }), F = S._fc("2027", C[0], C[1], 1).features, H = S._fc("2027", C[0], C[1], 0.5).features;
  assert.ok(F.every((f) => f.geometry.coordinates.every((r) => r.length > 3 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1])));
  assert.equal(F.filter((f) => f.properties.k === "body").length, 4); assert.ok(F.every((f) => f.properties.h > f.properties.b)); assert.ok(Math.abs(H[5].properties.h * 2 - F[5].properties.h) < 0.03);
  for (const c of "0123456789") assert.ok(J.digits[c] && J.digits[c].body.outer.length > 3, "digit " + c);
});
