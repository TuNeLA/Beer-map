// Owner 2 Jan 2027 (I-197): "instead of adding like a box as we have done it, actually have it so that the building where this bar is, is
// actually coloured in this yellow or orange color". The bar's own house, or its own part of a big one, with straight cuts. Real app code and the
// real houses of Ludvika (docs/buildings3d), no browser. The picture: tests/e2e/roofs-pw.js and houses-map-pw.js.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { loadScript, functionSource, DOCS } from "./load.mjs";

const H = loadScript("js/houses3d.js", { Math, Date, performance: { now: () => 1 } }).HOUSES3D, KY = 110540, kxOf = (lat) => 111320 * Math.cos((lat * Math.PI) / 180);
const B3 = path.join(DOCS, "buildings3d"), tiles = {};
const tile = (k) => tiles[k] || (tiles[k] = fs.existsSync(path.join(B3, "lm-" + k + ".json")) ? JSON.parse(fs.readFileSync(path.join(B3, "lm-" + k + ".json"), "utf8")).features : []);
const metres = (ring, o) => ring.slice(0, -1).map((q) => [(q[0] - o[0]) * kxOf(o[1]), (q[1] - o[1]) * KY]);
const area = (P) => Math.abs(P.reduce((a, p, i) => a + p[0] * P[(i + 1) % P.length][1] - P[(i + 1) % P.length][0] * p[1], 0)) / 2;
const inside = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > p[1]) !== (P[j][1] > p[1]) && p[0] < ((P[j][0] - P[i][0]) * (p[1] - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const edge = (p, P) => Math.min(...P.map((a, i) => { const b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0; return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]); }));
const crosses = (P) => { const s = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])), n = P.length; for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; const a = P[i], b = P[(i + 1) % n], c = P[j], d = P[(j + 1) % n]; if (s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0) return true; } return false; };
function solidAt(lat, lng) { const y = Math.floor(lat / 0.02), x = Math.floor(lng / 0.04); let best = null; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const f of tile(y + i + "_" + (x + j))) { const r = f.geometry.coordinates[0]; if (Math.abs(r[0][1] - lat) > 0.003 || Math.abs(r[0][0] - lng) > 0.006) continue; const P = metres(r, [lng, lat]), d = inside([0, 0], P) ? 0 : edge([0, 0], P); if (!best || d < best.d) best = { d, f }; } return best.f; }
// what every warm part must be: inside its house (4 cm), straight, not crossing itself, with a corner at a real corner or on a cut
function check(ring, pt, o, name) {
  const P = metres(ring, pt), Q = metres(o.ring, pt); assert.ok(!crosses(Q), name + ": crosses itself"); assert.ok(area(Q) <= area(P) + 1, name);
  for (const q of Q) assert.ok(inside(q, P) || edge(q, P) < 0.04, name + ": sticks out of the house"); assert.ok(Q.length <= P.length + 4, name + ": no round shapes, " + Q.length + " corners of " + P.length);
  return area(Q);
}
const BARS = { "La Parma": [60.15124, 15.18797, 300, 400], Pitchers: [60.14997, 15.18679, 280, 400], Lobbybaren: [60.15098, 15.18663, 300, 450], Blackstone: [60.15038, 15.18507, 700, 850], Grekiska: [60.15205, 15.18059, 430, 450] };

test("the five bars of Ludvika: each gets its own house or its own part (La Parma: 352 m2; the true part in Lantmäteriet's file has 355 m2)", () => {
  for (const [name, [lat, lng, lo, hi]] of Object.entries(BARS)) {
    const f = solidAt(lat, lng), r = f.properties.r, o = H.own(f.geometry.coordinates[0], [lng, lat], r === 1 || r === 2), m2 = check(f.geometry.coordinates[0], [lng, lat], o, name);
    assert.ok(m2 >= lo && m2 <= hi, name + " " + Math.round(m2) + " m2"); assert.equal(o.whole, name === "Blackstone" || name === "Grekiska", name); assert.equal(o.lines.length > 0, !o.whole, name + ": the cuts");
  }
});
test("every big house of the town, a point at any of its walls: a part of 40 to 1 300 m2 or the whole house, never outside it, quick", () => {
  let n = 0, part = 0; const t0 = performance.now();
  for (const k of ["3007_379", "3006_379", "3007_380"]) for (const f of tile(k)) {
    const ring = f.geometry.coordinates[0], P = metres(ring, ring[0]); if (area(P) < 250 || n > 700) continue; const r = f.properties.r, pitched = r === 1 || r === 2;
    for (const i of [0, Math.floor(ring.length / 2)]) { const a = ring[i], b = ring[(i + 1) % (ring.length - 1)], pt = [(a[0] * 2 + b[0]) / 3, (a[1] * 2 + b[1]) / 3], o = H.own(ring, pt, pitched), m2 = check(ring, pt, o, k + " " + pt); n++; if (!o.whole) { part++; assert.ok(m2 >= 40 && m2 <= 1300, k + " " + pt + ": " + Math.round(m2) + " m2"); } }
  }
  assert.ok(n > 400 && part > 100, n + " / " + part); assert.ok((performance.now() - t0) / n < 6, "ms for each house (with the checks)");
});
const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]].map((p) => [15.19 + p[0] / kxOf(60.15), 60.15 + p[1] / KY]), at = (x, y) => [15.19 + x / kxOf(60.15), 60.15 + y / KY];
test("one huge roof (a mall of 90 x 70 m): only the piece at the bar, 20 m deep, cut parallel to its wall", () => {
  const o = H.own(box(0, 0, 90, 70), at(45, -1), false), P = metres(o.ring, at(0, 0)), xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
  assert.equal(P.length, 4); assert.ok(Math.abs(Math.max(...ys) - 20) < 0.1 && Math.min(...ys) < 0.1, ys.join()); assert.ok(Math.min(...xs) > 30 && Math.max(...xs) < 60 && Math.min(...xs) < 45 && Math.max(...xs) > 45, xs.join());
});
test("a small house and a house with a ridge up to 1 000 m2 are warm as a whole", () => {
  assert.ok(H.own(box(0, 0, 20, 12), at(5, -1), false).whole); assert.ok(H.own(box(0, 0, 47, 17), at(20, 18), true).whole); assert.ok(!H.own(box(0, 0, 60, 14), at(20, 15), false).whole);
});
test("La Parma: the small bay beside the cut line is the bar's too (it stayed as a grey strip in the warm wall)", () => {
  const f = solidAt(60.15124, 15.18797), pt = [15.18797, 60.15124], Q = metres(H.own(f.geometry.coordinates[0], pt, false).ring, pt), has = (x, y) => Q.some((q) => Math.hypot(q[0] - x, q[1] - y) < 0.06);
  assert.ok(has(-10.69, -2.87) && has(-9.36, -2.98), JSON.stringify(Q));
  // a house of 60 x 40 with a court: the cut runs along the wall of the wing; a step of 1 m in that wall comes back, the other wing does not
  const o = [[0, 0], [60, 0], [60, 40], [45, 40], [45, 14], [2, 14], [2, 15], [0, 15]], ring = o.concat([o[0]]).map((p) => at(p[0], p[1])), w = H.own(ring, at(20, -1), false), R = metres(w.ring, at(0, 0)); assert.ok(!w.whole && w.m2 < 600, w.m2); for (const q of R) assert.ok(q[1] < 15.1, "nothing of the wing at the back: " + q);
});
test("a rest of less than 6 m at the end of a house is not left over as a strip", () => {
  const o = [[0, 1], [3.5, 1], [3.5, 0], [60, 0], [60, 12], [0, 12]], w = H.own(o.concat([o[0]]).map((p) => at(p[0], p[1])), at(17.5, -1), false), xs = metres(w.ring, at(0, 0)).map((p) => p[0]); assert.ok(!w.whole); assert.ok(Math.min(...xs) < 0.1, "to the end: " + xs); assert.ok(Math.max(...xs) < 40);
});
test("with true roofs a house with a ridge is cut like all others (the piece comes out of the real roof); one compact block up to 900 m2 stays whole", () => {
  const o = [[0, 0], [12, 0], [12, 25], [44, 25], [44, 40], [0, 40]], ring = o.concat([o[0]]).map((p) => at(p[0], p[1])); assert.ok(H.own(ring, at(6, -1), true).whole, "Mapbox's roof maker: as a whole"); const a = H.own(ring, at(6, -1), true, true), A = metres(a.ring, at(0, 0)); assert.ok(!a.whole && a.m2 > 200 && a.m2 < 420, String(a.m2)); for (const q of A) assert.ok(q[0] < 15.1, "only the wing at the bar: " + q);
  assert.ok(H.own(box(0, 0, 45, 17), at(20, -1), false).whole, "a tower of 45 x 17 m (Blackstone): no orange slice out of it"); const slab = H.own(box(0, 0, 60, 12), at(20, -1), false); assert.ok(!slab.whole && slab.m2 < 400, "a long block of flats: a piece"); assert.ok(!H.own(box(0, 0, 45, 30), at(20, -1), false).whole, "too big");
});
test("the coat over a house that Mapbox draws is higher than the rim of that house (in Stockholm only thin orange lines were seen)", () => {
  assert.ok(H.coatH(0.35) > 1 && H.coatH(0.35) < 1.5); assert.ok(H.coatH(H.COAT) > 0 && H.coatH(H.COAT) < 0.3); assert.equal(H.coatH(0), 0);
});
test("a hand-drawn area is cut to the house: nothing sticks out", () => {
  const h = box(0, 0, 40, 20), a = H.within(h, box(-5, -5, 20, 15)), P = metres(a, at(0, 0)); assert.ok(Math.abs(area(P) - 150) < 1, String(area(P))); for (const p of P) assert.ok(p[0] > -0.05 && p[1] > -0.05);
});

// js/map3d.js: which bars, how strong, one warm part for two places in one house
function world(o) {
  const lat = 60.15, feat = (ring, p) => ({ type: "Feature", properties: p, geometry: { type: "Polygon", coordinates: [ring] } }), houses = (o.houses || [[0, 0, 20, 12, 1], [60, 0, 90, 70, 4]]).map((h) => feat(box(h[0], h[1], h[2], h[3]), { h: 9, c: "v", r: h[4] }));
  const bars = {}; o.bars.forEach((b) => { bars[b.id] = b; }); const y = Math.floor(lat / 0.02), x = Math.floor(15.19 / 0.04);
  const scope = { btiles: o.btiles || {}, ltiles: { [y + "_" + x]: { state: "done", fc: { features: houses } } }, lix: { lm: 1 }, lmOf: {}, mbH: {}, hAdj: {}, mbHasBar: {}, NEAR_M: 15, BAR_MIN_H: 8, ARENA_H: 14, RAD: Math.PI / 180, arenaSig: "", barHouses: [], cands: [], bodies: [], Math, JSON,
    map: { getBounds: () => ({ pad: () => 1 }) }, window: { HOUSES3D: H, BARLIT: { _state: () => o.people || {} }, BARS: { canonId: (i) => i, byId: (i) => bars[i] || null, inBounds: () => o.bars } } };
  const src = fs.readFileSync(path.join(DOCS, "js/map3d.js"), "utf8"), ctx = vm.createContext(scope);   // from this file: other files have functions with the same names
  vm.runInContext(["buildBars", "barsHere", "strong", "stOf", "people", "manualRing", "lmAt", "mDist", "inRing", "centre", "outer", "bbox", "ringArea", "byArea", "canon", "barOf"].map((n) => functionSource(src, n)).join("\n"), ctx);
  const fc = vm.runInContext("buildBars()", ctx); return { kinds: Array.from(fc.features, (f) => f.properties.k), bodies: Array.from(ctx.bodies), houses };
}
const bar = (id, x, y, type, extra) => Object.assign({ id, lat: at(x, y)[1], lng: at(x, y)[0], type }, extra);
test("a bar that no building file knows yet (new in the list) still gets its warm house; an arena is no bar; there is no slab any more", () => {
  const w = world({ bars: [bar("a", 5, 5, "pub"), bar("arena", 100, 20, "arena", { arena: true })] }); assert.deepEqual(w.bodies.map((b) => b.id), ["a"]); assert.equal(w.bodies[0].solid, w.houses[0]); assert.equal(w.bodies[0].whole, null, "all of the small house"); assert.equal(w.bodies[0].e, H.COAT, "a coat over the normal house");
  assert.deepEqual(w.kinds, ["bar"]); assert.equal(w.bodies[0].r, 1, "it keeps its real roof"); assert.equal(w.bodies[0].h, 9);
});
test("how strong: restaurant 0, with people 1, bar 2, with people 3, five or more 4; a friend there = people there, never another colour", () => {
  const s = (type, p, place) => world({ bars: [bar("a", 5, 5, type, { place })], people: p ? { a: p } : {} }).bodies.map((b) => b.s)[0];
  assert.deepEqual([s("restaurant"), s("restaurant", { n: 2 }), s("pub"), s("bar", { n: 2 }), s("pub", { n: 9 }), s("pub", { n: 1, friend: true })], [0, 1, 2, 3, 4, 3]);
});
test("two places in the same part of a house: one warm part, the stronger place has it; two far apart in a mall: two parts", () => {
  assert.deepEqual(world({ bars: [bar("eat", 100, -1, "restaurant"), bar("pub", 104, -1, "pub")] }).bodies.map((b) => [b.id, b.s]), [["pub", 2]]);
  assert.equal(world({ bars: [bar("eat", 75, -1, "restaurant"), bar("pub", 135, -1, "pub")] }).bodies.length, 2);
});
test("a bar point 22 m from its house in the building file = only the soft light on the ground, the house stays normal", () => {
  const w = world({ bars: [bar("a", 5, -22, "pub")], btiles: { k: { state: "done", fc: { features: [{ properties: { bar_id: "a", k: "near" }, geometry: { type: "Polygon", coordinates: [box(0, 0, 20, 12)] } }] } } } });
  assert.equal(w.bodies.length, 0); assert.deepEqual(w.kinds, ["house", "glow"]);
});
test("a tap on an orange house on the tilted map: roof and walls count, the house in front wins, beside it is nothing", () => {
  const src = fs.readFileSync(path.join(DOCS, "js/map3d.js"), "utf8"), B = (id, x, y, w, h, top) => ({ id, h: top, ring: [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]] });   // metres; the eye looks north from above: y goes up in the picture, and so does the height
  const ctx = vm.createContext({ Math, HOUSE_Z: 13.5, bodies: [B("strong", 0, 30, 20, 10, 12), B("front", 0, 0, 20, 10, 30)], M: { getZoom: () => ctx.z, project: (c, h) => ({ x: c[0] * 10, y: -c[1] * 6 - h * 8 }) }, z: 17 });
  vm.runInContext(["bodyAt", "inRing"].map((n) => functionSource(src, n)).join("\n"), ctx); const tap = (x, y) => { ctx.P = { x, y }; const b = vm.runInContext("bodyAt(M, P)", ctx); return b && b.id; };
  assert.equal(tap(100, -30), "front", "its wall"); assert.equal(tap(100, -270), "front", "its roof"); assert.equal(tap(100, -200), "front", "here both lie behind each other: the front one"); assert.equal(tap(100, -320), "strong"); assert.equal(tap(260, -100), null); ctx.z = 12; assert.equal(tap(100, -30), null, "far away it is no target");
});
