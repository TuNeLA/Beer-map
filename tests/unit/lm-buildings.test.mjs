// lmbuild: scripts/lm-buildings.mjs turns the owner's Lantmäteriet GeoPackage into its OWN tile set in docs/buildings3d
// (lm-index.json + lm-*.json) and filters the separate OSM/Microsoft set (index.json + *.json). Licences: never merged.
// The test makes a tiny synthetic GeoPackage (tests/fixtures/lm-gpkg.mjs, node:sqlite), runs the REAL script into a
// temp folder that already holds "old" OSM/Microsoft tiles, and checks the result. Plus the map credit code (docs/js).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { makeGpkg, rect, E0, N0, SECRET } from "../fixtures/lm-gpkg.mjs";
import { sweref99tmToWgs84 as toWgs, readGpkgGeom } from "../../scripts/lm-buildings.mjs";
import { inside, centre } from "../../scripts/buildings-geo.mjs";
import { loadFunctions } from "./load.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SCRIPT = path.join(ROOT, "scripts/lm-buildings.mjs");
const key = (r) => Math.floor(r[0][1] / 0.02) + "_" + Math.floor(r[0][0] / 0.04);
const wgsRing = (r) => r.map((p) => toWgs(p[0], p[1]).map((x) => Math.round(x * 1e6) / 1e6));
const feat = (ring, props) => ({ type: "Feature", properties: props, geometry: { type: "Polygon", coordinates: [ring] } });

test("lm-buildings: SWEREF 99 TM -> WGS84 equals PROJ (pyproj EPSG:3006 -> 4326) to 1 cm", () => {
  const REF = [   // [east, north, lng, lat] from pyproj 3.x "Inverse of SWEREF99 TM + SWEREF99 to WGS 84 (1)"
    [510473.021, 6667775.104, 15.1886, 60.146799996],      // Ludvika centre
    [499916.528, 6659986.556, 14.9985, 60.076999999],      // Grängesberg
    [498341.083, 6683152.057, 14.970000001, 60.285],       // Nyhammar
    [733000, 7536000, 20.542630153, 67.844716735],         // far north-east (Kiruna area): the series still holds
  ];
  for (const [e, n, lng, lat] of REF) {
    const [x, y] = toWgs(e, n);
    assert.ok(Math.abs(x - lng) < 1e-7 && Math.abs(y - lat) < 1e-7, `${e},${n} -> ${x},${y} (PROJ ${lng},${lat})`);
  }
});

test("lm-buildings: a bad GeoPackage blob is skipped (null), not a crash", () => {
  assert.equal(readGpkgGeom(Buffer.from([0x47, 0x50, 0, 0x01, 0xbe, 0x0b, 0, 0, 1, 99, 0, 0, 0])), null);   // unknown WKB type
  assert.equal(readGpkgGeom(Buffer.from("nope")), null);
  assert.equal(readGpkgGeom(null), null);
});

test("lm-buildings: converter on a synthetic Ludvika GeoPackage (heights, two separate sets, LM wins, only allowed attributes)", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lmb-")), gpkg = path.join(dir, "byggnad_2085.gpkg"), out = path.join(dir, "b3d");
  await makeGpkg(gpkg);
  fs.mkdirSync(out);
  // old sets: OSM house A on top of LM house p1 (1 m off), OSM house B 1 km away; an old LM run: one house in the box, one far away
  const A = wgsRing(rect(E0 + 1, N0 + 1, 9, 11)), B = wgsRing(rect(E0 + 1000, N0 + 1000, 10, 10));
  const oldLmIn = wgsRing(rect(E0 + 100, N0 + 100, 10, 10)), oldLmFar = wgsRing(rect(E0 + 20000, N0, 10, 10));
  const writeSet = (pre, list, extra) => {
    const t = {};
    for (const [r, p] of list) (t[key(r)] || (t[key(r)] = [])).push(feat(r, p));
    for (const k of Object.keys(t)) fs.writeFileSync(path.join(out, pre + k + ".json"), JSON.stringify({ type: "FeatureCollection", features: t[k] }));
    fs.writeFileSync(path.join(out, pre + "index.json"), JSON.stringify(Object.assign({ v: 1, d: [0.02, 0.04], n: list.length, t: Object.fromEntries(Object.keys(t).map((k) => [k, t[k].length])) }, extra)));
  };
  writeSet("", [[A, { h: 4 }], [B, { h: 5 }]], { towns: { ludvika: [60.118, 15.115, 60.182, 15.262] } });
  writeSet("lm-", [[oldLmIn, { h: 6, c: "b" }], [oldLmFar, { h: 7, c: "b" }]], { towns: {}, lm: { at: "2026-01-01" } });

  const run = spawnSync(process.execPath, [SCRIPT, gpkg, "--kommun", "2085", "--out", out], { encoding: "utf8" });
  console.log(run.stdout.trim());
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /5 polygons .* 5 kept .* 1 houses got a hojd height/);
  assert.match(run.stdout, /MB/);

  // two SEPARATE sets (licences): OSM/Microsoft = index.json + <k>.json, Lantmäteriet = lm-index.json + lm-<k>.json
  const set = (pre) => {
    const ix = JSON.parse(fs.readFileSync(path.join(out, pre + "index.json"), "utf8"));
    assert.deepEqual(ix.d, [0.02, 0.04]);
    const feats = Object.keys(ix.t).flatMap((k) => {
      const fc = JSON.parse(fs.readFileSync(path.join(out, pre + k + ".json"), "utf8"));
      assert.equal(fc.features.length, ix.t[k], "index count = tile count " + pre + k);
      fc.features.forEach((f) => assert.equal(key(f.geometry.coordinates[0]), k, "feature in the tile of its first point"));
      return fc.features;
    });
    assert.equal(ix.n, feats.length);
    return { ix, feats };
  };
  const base = set(""), L = set("lm-"), lm = L.feats;
  assert.equal(base.ix.lmix, "lm-index.json", "the OSM index points to the LM index");
  assert.equal(base.ix.lm, undefined, "no LM flag in the OSM set");
  assert.ok(base.feats.every((f) => f.properties.c === undefined && Object.keys(f.properties).join() === "h"), "OSM set holds no LM house");
  assert.ok(lm.every((f) => typeof f.properties.c === "string"), "LM set holds only LM houses");
  assert.equal(L.ix.lm.kommun, "2085"); assert.equal(L.ix.lm.n, 5);
  assert.ok(base.ix.towns.ludvika && L.ix.towns["kommun-2085"], "old town kept, kommun box in the LM index");

  // only h (+ c for LM) is written; no UUID, name, house number or flag anywhere in the output
  for (const f of base.feats.concat(lm)) assert.ok(Object.keys(f.properties).every((p) => p === "h" || p === "c" || p === "r"), JSON.stringify(f.properties));
  const all = fs.readdirSync(out).map((f) => fs.readFileSync(path.join(out, f), "utf8")).join("\n");
  for (const s of SECRET) assert.ok(!all.includes(s), "leaked " + s);
  assert.ok(!/objektidentitet|byggnadsnamn|husnummer|huvudbyggnad|andamal/.test(all));

  const at = (e, n) => { const p = toWgs(e, n); return lm.find((f) => inside(p, f.geometry.coordinates[0])); };
  // coordinates land in Ludvika centre (the old far LM house, h 7, is 20 km east)
  for (const f of lm.filter((f) => f.properties.h !== 7)) for (const [x, y] of f.geometry.coordinates[0]) assert.ok(x > 15.17 && x < 15.2 && y > 60.14 && y < 60.15, `${x},${y}`);
  assert.deepEqual(at(E0 + 5, N0 + 6).properties, { h: 6, c: "b", r: 1 }, "p1 Småhus 120 m2: guess rule 6 m");
  assert.deepEqual(at(E0 + 210, N0 + 20).properties, { h: 31, c: "s", r: 1 }, "p2 church: hojd 31 from the point");
  assert.deepEqual(at(E0 - 275, N0 + 140).properties, { h: 12, c: "i", r: 4 }, "p3 industry 4000 m2: 12 m");
  assert.deepEqual(at(E0 + 407, N0 - 185).properties, { h: 12, c: "b", r: 1 }, "p5 Flerfamiljshus: 12 m");
  // owner 1 Jan 2027: "It's not showing all the buildings": a shed of 12 m2 is a building too (only < 5 m2 is left out)
  assert.deepEqual(at(E0 + 51, N0 + 51).properties, { h: 3, c: "k", r: 3 }, "p4 shed 12 m2: kept, flat roof");
  assert.equal(lm.length, 6, "5 new LM houses + the old LM house outside the new box");

  // LM wins: the OSM house on top of an LM house leaves the OSM set; OSM where LM has nothing stays; old LM in the box replaced
  assert.ok(!base.feats.some((f) => inside(centre(A), f.geometry.coordinates[0])), "OSM house A (on p1) dropped from the OSM set");
  assert.ok(base.feats.some((f) => f.properties.h === 5 && inside(centre(B), f.geometry.coordinates[0])), "OSM house B kept");
  assert.ok(!lm.some((f) => inside(centre(oldLmIn), f.geometry.coordinates[0])), "old LM house in the box replaced");
  assert.ok(lm.some((f) => f.properties.h === 7), "old LM house outside the box kept");

  // a second run with the same file gives the same tiles (safe re-run)
  const before = all;
  assert.equal(spawnSync(process.execPath, [SCRIPT, gpkg, "--kommun", "2085", "--out", out], { encoding: "utf8" }).status, 0);
  const again = fs.readdirSync(out).map((f) => fs.readFileSync(path.join(out, f), "utf8")).join("\n");
  assert.equal(again.replace(/"at":"[^"]*"/g, ""), before.replace(/"at":"[^"]*"/g, ""));
  fs.rmSync(dir, { recursive: true, force: true });
});

test("lm-buildings: refused input writes nothing: a missing file, a file of another kommun (Malmö) with --kommun 2085", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lmb-")), gpkg = path.join(dir, "malmo.gpkg"), out = path.join(dir, "o");
  let r = spawnSync(process.execPath, [SCRIPT, path.join(dir, "missing.gpkg"), "--out", out], { encoding: "utf8" });
  assert.notEqual(r.status, 0);
  await makeGpkg(gpkg, [374000 - E0, 6164000 - N0]);   // SWEREF 99 TM of Malmö
  r = spawnSync(process.execPath, [SCRIPT, gpkg, "--kommun", "2085", "--out", out], { encoding: "utf8" });
  assert.notEqual(r.status, 0); assert.match(r.stderr, /outside Ludvika kommun/);
  assert.ok(!fs.existsSync(out), "nothing written on error");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("map3d: the LM set is loaded only through index.json lmix (a plain file name in buildings3d/)", () => {
  const { lmIndexUrl } = loadFunctions(["lmIndexUrl"], {});
  assert.equal(lmIndexUrl({ t: {} }), null, "no lmix (today's tiles): no extra request");
  assert.equal(lmIndexUrl({ lmix: "lm-index.json" }), "./buildings3d/lm-index.json");
  for (const bad of ["../x.json", "https://evil.example/x.json", "lm/index.json", 5]) assert.equal(lmIndexUrl({ lmix: bad }), null, String(bad));
});

test("map credit: Lantmäteriet credit only when the LM index has lm; keyed parts do not wipe the OSM credit", () => {
  const calls = [], window = { BASEMAP: { setExtraAttribution: (h, k) => calls.push([h, k]) } };
  const { lmCredit, joinExtraAttr } = loadFunctions(["lmCredit", "joinExtraAttr"], { window });
  assert.equal(lmCredit({ v: 1, t: {} }), false); assert.equal(calls.length, 0, "OSM-only tiles: no LM credit");
  assert.equal(lmCredit({ v: 1, t: {}, lm: { at: "2026-12-15" } }), true);
  assert.equal(calls[0][1], "lm");
  assert.match(calls[0][0], /&copy;.*Lantm&auml;teriet.*Byggnad Nedladdning, vektor; bearbetad.*CC BY 4\.0/);
  const parts = {};
  joinExtraAttr(parts, undefined, "Hus: OSM");   // barlit.js (no key)
  assert.equal(joinExtraAttr(parts, "lm", "LM"), "Hus: OSM | LM");
  assert.equal(joinExtraAttr(parts, undefined, "Hus: OSM2"), "Hus: OSM2 | LM", "barlit refresh keeps the LM part");
});
