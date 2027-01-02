// Owner 1 Jan 2027: "There shouldn't be buildings within buildings. If they are multiple buildings inside of one, they should be a
// merged solid." scripts/lm-merge.mjs: parts that share a wall become one solid; a real height step stays, without an overlap.
import test from "node:test";
import assert from "node:assert/strict";
import { mergeParts, multiArea, simplifyRing, ringArea, openHoles, clipToBox, squareOff, boxOff, cleaner, ringGap, moved, despike } from "../../scripts/lm-merge.mjs";
import { roofOf, wallH, boxFill, inOneTile, ROOF } from "../../scripts/lm-roofs.mjs";
import { loadFunctions } from "./load.mjs";

const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], part = (r, h, c = "b", holes = []) => ({ rings: [r, ...holes], h, c, t: "" });
const area = (s) => multiArea([s.g]), bb = (r) => [Math.min(...r.map((p) => p[0])), Math.min(...r.map((p) => p[1])), Math.max(...r.map((p) => p[0])), Math.max(...r.map((p) => p[1]))].map((v) => Math.round(v * 10) / 10);

test("five parts of one mall become one solid: no wall inside it, no lost area", () => {
  const P = [part(box(0, 0, 40, 30), 10, "v"), part(box(40, 0, 20, 30), 11, "v"), part(box(0, 30, 60, 10), 10, "v"), part(box(20, 10, 5, 5), 10, "v"), part(box(60.1, 0, 10, 40), 9, "v")];
  const { solids, stat } = mergeParts(P);
  assert.equal(solids.length, 1); assert.equal(stat.merged, 4); assert.ok(Math.abs(area(solids[0]) - (60 * 40 + 400)) < 6, String(area(solids[0])));
  assert.equal(solids[0].g.outer.length, 4, "a plain rectangle: no left-over points of the old walls"); assert.equal(solids[0].g.holes.length, 0, "the part inside is not a hole");
  assert.ok(solids[0].h > 9.5 && solids[0].h < 10.5, "height = the mean by area");
});
test("a low garage on a house stays lower: cut at the wall, then a hand's width in under the house (no slit, no roof in a roof)", () => {
  const { solids } = mergeParts([part(box(0, 0, 10, 12), 7), part(box(10, 0, 6, 6), 3, "k")]);
  assert.equal(solids.length, 2); const g = solids.find((s) => s.h === 3), v = solids.find((s) => s.h === 7);
  assert.deepEqual(bb(v.g.outer), [0, 0, 10, 12]); const b = bb(g.g.outer); assert.deepEqual([b[0], b[2]], [9.6, 16]);
  assert.ok(g.g.outer.every((p) => p[0] < 10.01 || (p[1] >= -0.01 && p[1] <= 6.01)), "outside the house the garage keeps its own size");
});
test("a low part in the middle of a big house joins it, whatever its height", () => {
  const { solids } = mergeParts([part(box(0, 0, 30, 30), 12), part(box(10, 10, 6, 6), 3, "k")]);
  assert.equal(solids.length, 1); assert.equal(solids[0].h, 12);
});
test("houses that only touch at a corner, or stand 1 m apart, are not one house; a courtyard stays open", () => {
  assert.equal(mergeParts([part(box(0, 0, 10, 10), 6), part(box(10, 10, 10, 10), 6)]).solids.length, 2);
  assert.equal(mergeParts([part(box(0, 0, 10, 10), 6), part(box(11, 0, 10, 10), 6)]).solids.length, 2);
  const ring = [part(box(0, 0, 30, 8), 12), part(box(0, 22, 30, 8), 12), part(box(0, 8, 8, 14), 12), part(box(22, 8, 8, 14), 12)], r = mergeParts(ring).solids;
  assert.equal(r.length, 1); assert.equal(r[0].g.holes.length, 1); assert.ok(Math.abs(Math.abs(ringArea(r[0].g.holes[0])) - 14 * 14) < 2);
});
test("overlapping parts: no two solids have a roof at the same place and height", () => {
  const { solids } = mergeParts([part(box(0, 0, 20, 10), 6), part(box(15, 0, 20, 10), 6), part(box(30, 0, 20, 10), 12)]);
  assert.deepEqual(solids.map((s) => s.h).sort((a, b) => a - b), [6, 12]);
});
test("simplify keeps corners and drops points on a straight wall", () => assert.equal(simplifyRing([[0, 0], [5, 0.05], [10, 0], [10, 10], [0, 10]], 0.22).length, 4));

test("a wall that goes out and straight back (a spike) is no wall", () => { const r = despike([[0, 0], [10, 0], [10, 5], [14, 5], [10, 5.05], [10, 10], [0, 10]], 0.22); assert.ok(r.every((p) => p[0] <= 10)); assert.equal(r.length, 5); });
test("a courtyard as one ring: same area, a cut of a hand's width, no hole left", () => {
  const g = { outer: box(0, 0, 30, 30).slice(0, 4), holes: [box(10, 10, 10, 10).slice(0, 4).reverse()] }, r = openHoles(g); assert.ok(r.length >= 8); assert.ok(Math.abs(Math.abs(ringArea(r)) - 800) < 5, String(ringArea(r)));
  const two = { outer: box(0, 0, 50, 30).slice(0, 4), holes: [box(10, 10, 10, 10).slice(0, 4).reverse(), box(30, 10, 10, 10).slice(0, 4).reverse()] }; assert.ok(Math.abs(Math.abs(ringArea(openHoles(two))) - 1300) < 9);
});
test("a house over a tile edge: two parts, wall to wall, nothing lost", () => { const g = { outer: box(-10, 0, 30, 10).slice(0, 4), holes: [] }, a = clipToBox(g, [-100, -100, 0, 100]), b = clipToBox(g, [0, -100, 100, 100]); assert.equal(a.length + b.length, 2); assert.ok(Math.abs(multiArea(a) - 100) < 0.1 && Math.abs(multiArea(b) - 200) < 0.1); });
test("a porch of 1 m does not stop a gable: the outline becomes a clean rectangle of the same size", () => {
  const h = [[0, 0], [12, 0], [12, 8], [8, 8], [8, 9], [5, 9], [5, 8], [0, 8]], r = cleaner(h)[0]; assert.equal(r.length, 4); assert.ok(Math.abs(Math.abs(ringArea(r)) / 99 - 1) < 0.07, String(ringArea(r))); assert.ok(moved(r, h) <= 1.6);
  assert.equal(squareOff(box(0, 0, 12, 8).slice(0, 4)).length, 4); assert.equal(boxOff([[0, 0], [20, 0], [20, 6], [6, 6], [6, 20], [0, 20]]), null, "an L stays an L");
  assert.equal(ringGap(box(0, 0, 5, 5).slice(0, 4), box(6, 0, 5, 5).slice(0, 4)), 1); assert.equal(ringGap(box(0, 0, 9, 9).slice(0, 4), box(2, 2, 2, 2).slice(0, 4)), 0);
});

/* ---------- roofs ---------- */
const LAT = 60.15, LNG = 15.19, kx = 111320 * Math.cos((LAT * Math.PI) / 180), wgs = (r) => r.map((p) => [LNG + p[0] / kx, LAT + p[1] / 110540]);
const sol = (w, l, h, c) => ({ ring: wgs(box(0, 0, w, l)), m2: w * l, h, c });
test("roofs: a villa gets a gable, a shed and a bar box stay flat, a mall gets a rim, a slim school a hip", () => {
  assert.equal(roofOf(sol(9, 12, 7, "b")), ROOF.gabled); assert.equal(roofOf(sol(4, 5, 3, "k")), ROOF.flat); assert.equal(roofOf(sol(70, 60, 12, "v")), ROOF.parapet); assert.equal(roofOf(sol(12, 50, 8, "s")), ROOF.hipped);
  assert.equal(roofOf({ ...sol(20, 45, 14, "s"), t: "church" }), ROOF.gabled, "a church is never flat"); assert.equal(roofOf({ ...sol(20, 20, 14, "s"), t: "church" }), ROOF.hipped);
  assert.ok(boxFill(wgs(box(0, 0, 10, 20)), 200).fill > 0.98);
});
test("the top of the roof is the measured height (the generator adds 3.5 m to low walls, 0.5 m to high ones, 1 m for a rim), same rule in the app", () => {
  const app = loadFunctions(["wallH", "barH"], {});
  for (const r of [1, 2, 3, 4]) for (const h of [3, 6, 7, 7.5, 9, 12, 27]) assert.equal(wallH(h, r), app.wallH(h, r), h + "/" + r);
  const top = (b, r) => (r === 1 || r === 2 ? (b < 6.5 ? b + 3.5 : b + 0.5) : r === 4 ? b + 1 : b);
  for (const r of [1, 2, 3, 4]) for (const h of [6, 7, 7.5, 9, 12, 27]) assert.ok(Math.abs(top(wallH(h, r), r) - h) < 0.01, h + "/" + r + " -> " + top(wallH(h, r), r));
});
test("a house over a tile edge gets no roof code (the map layer would skip it without a word)", () => {
  const edge = (Math.floor(((LNG + 180) / 360) * 2 ** 14) / 2 ** 14) * 360 - 180, at = (x0) => box(0, 0, 80, 20).map((p) => [edge + (p[0] + x0) / kx, LAT + p[1] / 110540]);
  assert.ok(inOneTile(at(40))); assert.equal(inOneTile(at(-40)), null); assert.ok(inOneTile(at(-12)), "a small part over the edge is allowed");
});

test("merge: an old town with 600 houses wall to wall takes less than 3 seconds (the whole of Sweden runs in slices of 165 s)", () => {
  let seed = 7; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, P = []; for (let j = 0; j < 25; j++) for (let i = 0; i < 25; i++) { const x = i * 12, y = j * 10; P.push({ rings: [[[x, y], [x + 12, y], [x + 12, y + 10], [x, y + 10], [x, y]]], h: 3 + Math.round(R() * 20), c: "b" }); }
  const t = performance.now(), { solids } = mergeParts(P); assert.ok(performance.now() - t < 3000, String(performance.now() - t)); assert.ok(solids.length > 100 && solids.length < 600); const m2 = solids.reduce((s, q) => s + Math.abs(ringArea(q.g.outer)) - q.g.holes.reduce((a, h) => a + Math.abs(ringArea(h)), 0), 0); assert.ok(Math.abs(m2 - 75000) < 75000 * 0.06, String(m2));
});
