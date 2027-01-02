// The converter for all of Sweden (owner 2 Jan 2027, I-201 and I-208): zip + laser points -> clean houses with their true roofs.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ring, pnl, gpkgZip, N, E } from "../fixtures/lm-town.mjs";
import { readPnl, groundOf, pointsIn, fitHouse, levelCut } from "../../scripts/lm-rooffit.mjs";
import { blocks } from "../../scripts/lm-blocks.mjs";
import { decodeTile, houseZ } from "../../scripts/lm-tile.mjs";

const box = (r) => [Math.min(...r.map((p) => p[0])), Math.min(...r.map((p) => p[1])), Math.max(...r.map((p) => p[0])), Math.max(...r.map((p) => p[1]))];
const fit = (h, o) => { const T = [readPnl(pnl([h], o))], r = ring(h), g = groundOf(T, r), P = pointsIn(T, r, box(r)); return { f: fitHouse(r, [], P, g), P, g, r }; }, at = (x) => Math.round(x * 10) / 10;
const H = (o) => ({ x: 600, y: 700, a: 0.35, l: 13, w: 8, e: 3.5, t: 6.5, roof: "gable", ...o });

test("roof fit: gable, hip, shed and flat are found with walls and ridge within 15 cm, also in an old thin scan", () => {
  for (const per of [2.4, 0.9]) for (const [roof, kinds] of [["gable", [1, 2]], ["hip", [3, 4]], ["shed", [14]], ["flat", []]]) for (const a of [0.1, 1.2, 2.7]) {
    const { f } = fit(H({ roof, a, t: roof === "shed" ? 5 : roof === "flat" ? 3.5 : 6.5 }), { per }), k = f.list.filter((b) => b.k).map((b) => b.k); assert.ok(f.sure); assert.equal(k.length, kinds.length ? 1 : 0, roof + " " + per); if (kinds.length) assert.ok(kinds.includes(k[0]), roof + " became " + k[0]); assert.ok(Math.abs(f.wall - 3.5) < 0.16, roof + " walls " + f.wall); assert.ok(Math.abs(f.top - (roof === "shed" ? 5 : roof === "flat" ? 3.5 : 6.5)) < 0.16, roof + " top " + f.top); assert.ok(f.err < 0.12);
  }
});
test("roof fit: a large tree over half of the villa does not lift it", () => { const { f } = fit(H({}), { trees: [{ x: 603, y: 701, r: 5, h: 15 }] }); assert.ok(Math.abs(f.top - 6.5) < 0.3 && Math.abs(f.wall - 3.5) < 0.3, JSON.stringify([f.wall, f.top])); });
test("roof fit: no roof in the points (a house newer than the scan) = null, never an invented one", () => { const T = [readPnl(pnl([H({ new: true }), H({ x: 900 })]))], r = ring(H({})), P = pointsIn(T, r, box(r)); assert.equal(fitHouse(r, [], P, groundOf(T, r)), null); });
test("roof fit: a church gets its tower; a tree over a large school gets none", () => {
  const c = fit(H({ l: 40, w: 13, e: 8, t: 15, roof: "tower" })).f, up = c.list.find((b) => b.up); assert.ok(up && up.t > 28, JSON.stringify(c.list)); assert.ok(up.u1 - up.u0 > 5 && up.u1 - up.u0 < 9.5);
  const s = fit(H({ l: 40, w: 14, e: 7, t: 7, roof: "flat" }), { trees: [{ x: 606, y: 702, r: 5, h: 20 }] }).f; assert.equal(s.list.filter((b) => b.up).length, 0); assert.ok(Math.abs(s.top - 7) < 0.2);
});
test("two levels in one outline: a straight cut (or a raised part) at the real place", () => { const { f, P, g, r } = fit(H({ l: 40, w: 20, e: 4.5, t: 12, roof: "two" })), c = levelCut(r, [], P, g, f); assert.ok(c || f.list.some((b) => !b.k && Math.abs(b.t - 12) < 0.3), JSON.stringify(f.list)); });
test("a raised part never hangs over the edge of the house", () => {   // found on a tower with a saw-tooth side in Ludvika
  const h = H({ l: 40, w: 24, a: 0, e: 10, t: 14, roof: "two" }), c = [[-20, -12], [20, -12], [20, 12], [12, 12], [12, 6], [5, 6], [5, 1], [-20, 1]].map(([u, v]) => [E + h.x + u, N + h.y + v]), T = [readPnl(pnl([h]))], P = pointsIn(T, c, box(c)), f = fitHouse(c, [], P, groundOf(T, c)); const cs = Math.cos(f.th), sn = Math.sin(f.th);
  for (const b of f.list.filter((q) => q.up)) for (const [u, v] of [[b.u0 + 1, b.v0 + 1], [b.u1 - 1, b.v0 + 1], [b.u1 - 1, b.v1 - 1], [b.u0 + 1, b.v1 - 1]]) { const x = f.o[0] + u * cs - v * sn, y = f.o[1] + u * sn + v * cs; let k = false; for (let i = 0, j = c.length - 1; i < c.length; j = i++) if (c[i][1] > y !== c[j][1] > y && x < ((c[j][0] - c[i][0]) * (y - c[i][1])) / (c[j][1] - c[i][1]) + c[i][0]) k = !k; assert.ok(k, "corner outside: " + JSON.stringify(b)); }
});
test("blocks: L, T and H houses, a courtyard, a round house", () => {
  const n = (r, h) => blocks(r, h).list.length; assert.equal(n([[0, 0], [14, 0], [14, 7], [7, 7], [7, 13], [0, 13]]), 2); assert.equal(n([[0, 0], [20, 0], [20, 8], [13, 8], [13, 16], [7, 16], [7, 8], [0, 8]]), 2); assert.equal(n([[0, 0], [10, 0], [10, 15], [30, 15], [30, 0], [40, 0], [40, 40], [30, 40], [30, 25], [10, 25], [10, 40], [0, 40]]), 3);
  const c = blocks([[0, 0], [40, 0], [40, 30], [0, 30]], [[[10, 10], [10, 20], [30, 20], [30, 10]]]); assert.equal(c.list.length, 4); assert.ok(c.cover > 0.99); assert.equal(n(Array.from({ length: 24 }, (_, i) => [10 * Math.cos(i * 0.2618), 10 * Math.sin(i * 0.2618)])), 1);
});
test("blocks: a church with buttresses is still one nave (and a choir)", () => {
  const r = [[0, 0]]; for (let x = 0; x < 40; x += 5) r.push([x + 2, 0], [x + 2, -1.1], [x + 3, -1.1], [x + 3, 0]); r.push([40, 0], [40, 6], [50, 6], [50, 16], [40, 16], [40, 22]); for (let x = 40; x > 0; x -= 5) r.push([x - 2, 22], [x - 2, 23.1], [x - 3, 23.1], [x - 3, 22]); r.push([0, 22]); const b = blocks(r.slice(1).concat([r[0]])); assert.ok(r.length > 60); assert.ok(b.list.length >= 1 && b.list.length <= 3, JSON.stringify(b)); assert.ok(b.cover > 0.85); assert.ok(Math.abs(b.list[0].m2 - 880) < 120, String(b.list[0].m2));
});
test("converter: zip + laser -> tiles; stops and goes on; no id, no name, no use of a house in any output", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lms-")), hus = path.join(dir, "hus"), pts = path.join(dir, "pts"), work = path.join(dir, "work"), S = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../scripts/lm-sweden.mjs"); fs.mkdirSync(hus); fs.mkdirSync(pts);
  const villa = H({}), garage = H({ x: 640, l: 7, w: 5, e: 2.3, t: 3.2, typ: "Komplementbyggnad", use: "Garage" }), slab = H({ x: 800, y: 900, a: 0, l: 48, w: 12, e: 11, t: 14, use: "Flerfamiljshus" }), fresh = H({ x: 700, y: 500, new: true }); slab.parts = [0, 1, 2, 3].map((i) => ring({ ...slab, l: 12, x: slab.x - 18 + i * 12 }));
  const town = [villa, garage, slab, fresh]; for (let i = 0; i < 12; i++) town.push(H({ x: 300 + i * 40, y: 300 })); await gpkgZip(path.join(hus, "byggnad_kn9999.zip"), town); fs.writeFileSync(path.join(hus, "byggnad_kn9998.zip"), "half a file"); fs.writeFileSync(path.join(pts, "66675_5100.pnl"), pnl(town));
  const run = (...a) => spawnSync(process.execPath, [S, ...a, "--work", work], { encoding: "utf8" }); let r = run("split", "--hus", hus); assert.equal(r.status, 2, r.stderr); assert.match(r.stdout, /9998 NOT READ/); assert.ok(fs.existsSync(path.join(work, "parts/66675_5100/9999.bin")));
  r = run("build", "--hus", hus, "--pts", pts, "--only", "9999", "--all", "--seconds", "0"); assert.equal(r.status, 3, "no time = nothing done, run me again"); r = run("build", "--hus", hus, "--pts", pts, "--only", "9999", "--all"); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /build 9999 19 outlines/); r = run("build", "--hus", hus, "--pts", pts, "--only", "9999", "--all"); assert.doesNotMatch(r.stdout, /build 9999/, "nothing to do the second time");
  const tar = path.join(dir, "out.tar"); r = run("pack", "--out", tar, "--set", "t1"); assert.equal(r.status, 0, r.stderr); const B = fs.readFileSync(tar), files = {}; for (let o = 0; o + 512 <= B.length && B[o];) { const name = B.toString("latin1", o, o + 100).replace(/\0.*$/s, ""), n = parseInt(B.toString("latin1", o + 124, o + 135), 8); files[name] = B.subarray(o + 512, o + 512 + n); o += 512 + Math.ceil(n / 512) * 512; }
  const ix = JSON.parse(files["index.json"]), keys = Object.keys(files).filter((k) => k.startsWith("t1/")); assert.equal(ix.sets[0][0], "t1"); assert.equal(ix.n, 16); const houses = keys.flatMap((k) => decodeTile(files[k])); assert.equal(houses.length, 16); assert.equal(houses.filter((h) => h.guess).length, 1, "only the new house is a guess");
  const long = houses.find((h) => h.top > 13); assert.ok(long && Math.abs(long.top - 14) < 0.2 && long.ring.length === 4, "four parts of one slab are one house with one roof"); assert.ok(Math.abs(houseZ(long.wall, long.list, 24, 6) - 14) < 0.25);
  const all = B.toString("latin1") + fs.readdirSync(path.join(work, "houses/9999")).map((f) => fs.readFileSync(path.join(work, "houses/9999", f), "latin1")).join(""); assert.doesNotMatch(all, /SECRET|Garage|Bostad|Komplement/); assert.doesNotMatch(files["index.json"].toString(), /house|apartments/); fs.rmSync(dir, { recursive: true });
});
