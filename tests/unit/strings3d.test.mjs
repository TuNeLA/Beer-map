// js/strings3d.js: the strings of light that hang between the houses (owner 2 Jan 2027, I-198: "they're laying on the ground ... Could we make them
// hang between the buildings with a curve?"). Real app code and the real houses of Ludvika, no browser. Pictures of the real map: see the ops repo.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadScript, DOCS } from "./load.mjs";

const D = Math.PI / 180, CIRC = 40075016.69, mx = (l) => l / 360 + 0.5, my = (l) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (l * D) / 2)) / (2 * Math.PI);
const O = [15.1868, 60.15], C = CIRC * Math.cos(O[1] * D), M = (p) => [(mx(p[0]) - mx(O[0])) * C, -(my(p[1]) - my(O[1])) * C];
const box = (r) => r.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [1e9, 1e9, -1e9, -1e9]), house = (r, h) => ({ r, h, b: box(r) });
const rect = (x0, y0, x1, y1, h) => house([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], h), hyp = Math.hypot;
const edge = (r, p) => { let b = 1e9; for (let i = 1; i < r.length; i++) { const a = r[i - 1], dx = r[i][0] - a[0], dy = r[i][1] - a[1], q = dx * dx + dy * dy, u = q ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / q)) : 0; b = Math.min(b, hyp(p[0] - a[0] - dx * u, p[1] - a[1] - dy * u)); } return b; };
const inside = (r, p) => { let c = false; for (let i = 1; i < r.length; i++) if ((r[i][1] > p[1]) !== (r[i - 1][1] > p[1]) && p[0] < ((r[i - 1][0] - r[i][0]) * (p[1] - r[i][1])) / (r[i - 1][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const len = (w) => hyp(w.a[0] - w.b[0], w.a[1] - w.b[1]), S = (extra) => loadScript("js/strings3d.js", Object.assign({ Math, Float32Array }, extra)).STRINGS3D, plan = (I) => S()._plan(Object.assign({ houses: [], roads: [], bars: [], tree: null, from: null }, I));
const low = (w) => { let z = 99; for (let t = 0; t <= 1; t += 0.05) z = Math.min(z, w.a[2] + (w.b[2] - w.a[2]) * t - w.sag * 4 * t * (1 - t)); return z; };
// Storgatan as the map tiles give it (OpenStreetMap): eight pieces, one of them two times
const STOR = [[[15.181974, 60.147086], [15.182789, 60.147698]], [[15.183781, 60.148453], [15.183256, 60.148045]], [[15.188593, 60.1521], [15.188679, 60.152175]], [[15.184962, 60.149366], [15.185981, 60.150143], [15.187048, 60.150912]], [[15.187048, 60.150912], [15.18811, 60.1517], [15.188679, 60.152175]],
  [[15.184962, 60.149366], [15.18398, 60.148597]], [[15.183781, 60.148453], [15.183256, 60.148045]], [[15.182419, 60.147423], [15.182789, 60.147698]]].map((l) => l.map(M));
const LUDVIKA = () => { const H = [], dir = path.join(DOCS, "buildings3d"); for (const f of fs.readdirSync(dir)) if (/^lm-3007_379\.json$/.test(f)) JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).features.forEach((x) => { const p = x.properties; H.push(house(x.geometry.coordinates[0].map(M), p.r === 1 || p.r === 2 ? p.h - 3.6 : p.r === 4 ? p.h - 1 : p.h)); }); return H; };

test("Ludvika: the wires go from wall to wall over Storgatan, 4 to 7 m up, never higher than the wall, never through a house", () => {
  const houses = LUDVIKA(), p = plan({ lines: STOR, houses }); assert.ok(p.wires.length >= 24 && p.wires.length <= 46, p.wires.length + " wires"); assert.ok(p.walls >= p.wires.length * 0.5, p.walls + " of " + p.wires.length + " from wall to wall");
  p.wires.forEach((w) => {
    [[w.a, w.pa], [w.b, w.pb]].forEach(([h, pole]) => { assert.ok(h[2] >= 4 && h[2] <= 7.01, "height " + h[2]); const near = houses.filter((o) => edge(o.r, h) < 0.3); if (pole) { assert.ok(!houses.some((o) => inside(o.r, h)), "no pole in a house"); return; } assert.ok(near.length, "a hook sits on a wall"); assert.ok(near.some((o) => h[2] <= o.h - 0.4), "not higher than the wall"); });
    assert.ok(len(w) > 5 && len(w) < 31, "length " + len(w)); assert.ok(w.sag >= 0.5 && low(w) >= 3.1, "a curve, and a bus can pass under it: " + low(w).toFixed(1));
    for (let t = 0.08; t < 0.93; t += 0.04) { const q = [w.a[0] + (w.b[0] - w.a[0]) * t, w.a[1] + (w.b[1] - w.a[1]) * t], z = w.a[2] + (w.b[2] - w.a[2]) * t - w.sag * 4 * t * (1 - t); assert.ok(!houses.some((o) => o.h > z && inside(o.r, q)), "no house in the way"); }
  });
});
test("the wires make a zigzag: each wire starts where the last one ends, and the hooks stand 18 to 30 m apart on the same side", () => {
  const p = plan({ lines: STOR, houses: LUDVIKA() }), k = (q) => q.map((v) => v.toFixed(2)).join(), at = {}; p.wires.forEach((w) => [w.a, w.b].forEach((h) => { at[k(h)] = (at[k(h)] || 0) + 1; }));
  assert.ok(Object.values(at).filter((n) => n === 2).length >= p.wires.length * 0.8, "most hooks hold two wires"); assert.ok(Object.values(at).every((n) => n <= 2));
  const q = plan({ lines: [[[0, 0], [300, 0]]], houses: [rect(-20, 7, 320, 20, 12), rect(-20, -20, 320, -7, 12)] }), up = q.wires.flatMap((w) => [w.a, w.b]).filter((h) => h[1] > 0).map((h) => h[0]).sort((a, b) => a - b).filter((x, i, l) => !i || x - l[i - 1] > 0.1);
  up.slice(1).forEach((x, i) => assert.ok(x - up[i] >= 18 && x - up[i] <= 30, "hooks " + (x - up[i]).toFixed(1) + " m apart")); assert.equal(q.poles.length, 0);
});
test("no houses are known: thin poles, 15 m apart over the street, at the part with the bars", () => {
  const p = plan({ lines: [[[0, 0], [900, 0]]], bars: [[400, 10], [430, -12], [470, 14]] }); assert.ok(p.wires.length >= 5, p.wires.length + " wires"); assert.equal(p.walls, 0); assert.ok(p.poles.length >= p.wires.length);
  p.poles.forEach((q) => { assert.ok(Math.abs(Math.abs(q.p[1]) - 7) < 1, "beside the street"); assert.ok(q.p[0] > 330 && q.p[0] < 540, "near the bars: " + q.p[0]); }); p.wires.forEach((w) => assert.ok(low(w) > 3.1));
});
test("one side open: wall on one side, poles on the other; a low house gets a pole in front of it, not a wire over its roof", () => {
  const p = plan({ lines: [[[0, 0], [200, 0]]], houses: [rect(0, 8, 200, 20, 9)] }); assert.ok(p.wires.length > 10 && p.wires.every((w) => !!w.pa !== !!w.pb)); p.poles.forEach((q) => assert.ok(q.p[1] < -4));
  const l = plan({ lines: [[[0, 0], [200, 0]]], houses: [rect(0, 5, 200, 15, 3), rect(0, -15, 200, -5, 3)] }); assert.ok(l.wires.length > 10); assert.equal(l.walls, 0); l.poles.forEach((q) => { assert.ok(Math.abs(q.p[1]) < 5 && Math.abs(q.p[1]) > 3, "in front of the house: " + q.p[1]); assert.ok(q.p[2] < 5, "low houses, low poles"); });
});
test("a side street: no pole stands on the road, the wire goes over it or stops", () => {
  const houses = [rect(0, 7, 90, 20, 9), rect(110, 7, 200, 20, 9), rect(0, -20, 200, -7, 9)], road = [[100, 0], [100, 60]], p = plan({ lines: [[[0, 0], [200, 0]]], houses, roads: [road] });
  assert.ok(p.wires.length > 10); p.poles.forEach((q) => assert.ok(edge(road, q.p) >= 4.5, "pole " + q.p)); p.wires.forEach((w) => assert.ok(len(w) < 31));
});
test("a wide avenue (44 m, two lanes): from wall to wall, higher up; the second lane gives no second row", () => {
  const houses = [rect(0, 30, 400, 45, 18), rect(0, -29, 400, -14, 18)], p = plan({ lines: [[[0, 0], [400, 0]], [[0, 12], [400, 12]]], houses }); assert.ok(p.wires.length >= 10 && p.wires.length <= 30, p.wires.length + " wires"); assert.equal(p.walls, p.wires.length);
  p.wires.forEach((w) => { assert.ok(w.a[2] > 7 && w.a[2] < 11); assert.ok(low(w) > 4.5); });
});
test("the pieces of the map tiles become one line: cut pieces, the same piece two times, pieces that overlap", () => {
  const J = S()._join, l = J([[[0, 0], [100, 0]], [[90, 0], [210, 3]], [[0, 0], [100, 0]], [[330, 6], [205, 3]]]); assert.equal(l.length, 1); const x = l[0].map((p) => p[0]); assert.ok(Math.min(...x) === 0 && Math.max(...x) === 330);
  assert.equal(J([[[0, 0], [100, 0]], [[0, 200], [100, 200]]]).length, 2, "two streets with the same name stay two");
});
test("nothing hangs in the Christmas tree, and where a better street goes the lights of the other one stop", () => {
  const houses = [rect(0, 9, 300, 20, 9), rect(0, -20, 300, -9, 9)], tree = [150, 0], d = (w, q) => edge([w.a, w.b], q);
  plan({ lines: [[[0, 0], [300, 0]]], houses, tree }).wires.forEach((w) => assert.ok(d(w, tree) >= 5));
  plan({ lines: [[[0, 0], [300, 0]]], houses, cross: [[[150, -100], [150, 100]]] }).wires.forEach((w) => assert.ok(Math.abs((w.a[0] + w.b[0]) / 2 - 150) >= 13));
});
test("more map comes: the wires stay where they are, and the street goes on", () => {
  const houses = LUDVIKA(), a = plan({ lines: [STOR[3], STOR[4]], houses }), b = plan({ lines: STOR, houses, from: a.from }), k = (w) => [w.a[0], w.a[1], w.b[0], w.b[1]].map((v) => v.toFixed(1)).join(), B = b.wires.map(k);
  assert.ok(b.wires.length > a.wires.length); assert.ok(a.wires.filter((w) => B.includes(k(w))).length >= a.wires.length * 0.8, "the same wires as before");
});
