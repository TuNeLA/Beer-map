#!/usr/bin/env node
// PintsNow: real houses for every town in Sweden. Owner 2 Jan 2027 (I-201, I-208): "I download all of the things I can from that
// Lantmäteriet website, and you can fix the buildings everywhere" ... "make sure that how we make these buildings are the correct way
// with both of these types of files now".
// Design: pintsnow-ops plan/night-2jan/lanes/sweden-DESIGN.md. RUNS ONLY ON THE OWNER'S COMPUTER: he promised Lantmäteriet (15 Nov
// 2026) that the raw files stay there. What leaves it: map tiles with the outline, the height and the shape of the roof. No id, no
// name, no address, no use of the house ("Bostad", "Industri" ...): the code of how to draw a house comes from its size and height.
//
//   node scripts/lm-sweden.mjs split --hus DIR --work DIR [--laser DIR] [--list roofs.json] [--only 2085,2029] [--first 2085,2029]
//        every byggnad_kn<code>.zip -> WORK/parts/<N>_<E>/<code>.bin: the outlines in each laser tile of 2.5 km (for lm-laser.py)
//   python3 scripts/lm-laser.py --laser DIR --parts WORK/parts --out PTS --list roofs.json --jobs 2      (the laser files -> small files)
//   node scripts/lm-sweden.mjs build --hus DIR --work DIR [--pts PTS] [--heights FILE] [--near FILE] [--wasm FILE] [--only ...]
//        for each kommun: parts -> heights -> solids (lm-merge.mjs) -> roofs (lm-rooffit.mjs) -> WORK/houses/<code>.json
//   node scripts/lm-sweden.mjs pack --work DIR --out FILE.tar [--ver 1]
//        all kommuner -> one file with the map tiles (lm-tile.mjs) and index.json
// Each step can stop at any time and goes on where it was: a result that is there and newer than its input is not made again.
// Needs Node 22.13+. No packages. One CPU, under 1 GB of memory for the largest kommun.
import { readFile, writeFile, mkdir, readdir, rm, rename, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { zipList, unzipTo } from "./lm-zip.mjs";
import { openDb, layers, q, col, srsOk, readGpkgGeom, useClass, osmTypeOf } from "./lm-buildings.mjs";

export const LT = 2500;   // metres, one laser tile
const t0 = Date.now(), say = (...a) => console.log(new Date().toTimeString().slice(0, 8), ...a);
const exists = async (p) => { try { return await stat(p); } catch { return null; } };
export async function save(file, data) { const t = file + ".tmp" + process.pid; await writeFile(t, data); await rename(t, file); }

/* ---------- house files ---------- */
export async function houseFiles(dir, only, first) {
  const out = [], at = (k) => { const i = (first || []).indexOf(k); return i < 0 ? 999 : i; };
  for (const f of (await readdir(dir)).sort()) { const m = /^byggnad_kn(\d{4})\.(zip|gpkg)$/i.exec(f); if (m && (!only || only.has(m[1]))) out.push({ kn: m[1], file: join(dir, f) }); }
  return out.sort((a, b) => at(a.kn) - at(b.kn));
}
// every outline of a kommun: [{ m: [outer ring, holes…] in metres (SWEREF 99 TM), c: class letter, t: kind for the height guess }]
export async function readKommun(file, tmp) {
  let gpkg = file;
  if (/\.zip$/i.test(file)) {
    const m = (await zipList(file)).find((x) => /\.gpkg$/i.test(x.name)); if (!m) throw new Error("no .gpkg in " + file);
    gpkg = join(tmp, basename(file) + "." + process.pid + ".gpkg"); await unzipTo(file, m, gpkg);
  }
  const db = await openDb(gpkg), out = [];
  try {
    const L = layers(db).find((x) => /(^|[\s_.])byggnad$/i.test(x.t) && /POLYGON|GEOMETRY/i.test(x.gt)); if (!L) throw new Error("no layer 'byggnad' in " + file);
    if (!srsOk(L)) throw new Error(file + " is not in SWEREF 99 TM");
    const sel = [L.c, col(L, "objekttyp"), col(L, "objekttypnr"), col(L, "andamal1")].map((x) => (x ? q(x) : "NULL")).join(", ");   // nothing else is read
    for (const r of db.prepare("SELECT " + sel + " FROM " + q(L.t)).iterate()) {
      const [g, typ, nr, and] = Object.values(r), geo = readGpkgGeom(g && Buffer.from(g.buffer, g.byteOffset, g.byteLength)); if (!geo || !geo.polys) continue;
      const c = useClass(typ, nr), t = osmTypeOf(c, and);
      for (const p of geo.polys) if (p[0] && p[0].length >= 4) out.push({ m: p, c, t });
    }
  } finally { db.close(); if (gpkg !== file) await rm(gpkg, { force: true }); }
  return out;
}
export function ringBox(r) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const p of r) { if (p[0] < a) a = p[0]; if (p[0] > c) c = p[0]; if (p[1] < b) b = p[1]; if (p[1] > d) d = p[1]; } return [a, b, c, d]; }
export function ringM2(r) { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] - r[0][0]) * (r[i][1] - r[0][1]) - (r[i][0] - r[0][0]) * (r[j][1] - r[0][1]); return Math.abs(s / 2); }

/* ---------- split: outlines for each laser tile ---------- */
export const laserKey = (e, n) => Math.floor(n / LT) * 25 + "_" + Math.floor(e / LT) * 25;
// -> Map key -> Buffer: "PNP1", u32 count, u32 corners of each, then i32 x, y in cm from the south-west corner of the tile
export function splitParts(parts, want) {
  const T = new Map();
  for (const p of parts) {
    const r = p.m[0], b = ringBox(r); if (ringM2(r) < 5) continue;
    for (let y = Math.floor((b[1] - 2) / LT); y <= Math.floor((b[3] + 2) / LT); y++) for (let x = Math.floor((b[0] - 2) / LT); x <= Math.floor((b[2] + 2) / LT); x++) {
      const k = y * 25 + "_" + x * 25; if (want && !want.has(k)) continue;
      (T.get(k) || T.set(k, []).get(k)).push(r);
    }
  }
  const out = new Map();
  for (const [k, l] of T) {
    const [N, E] = k.split("_").map((v) => +v * 100), n = l.reduce((s, r) => s + r.length - 1, 0), b = Buffer.alloc(8 + 4 * l.length + 8 * n); b.write("PNP1", 0, "latin1"); b.writeUInt32LE(l.length, 4);
    let o = 8 + 4 * l.length; l.forEach((r, i) => { b.writeUInt32LE(r.length - 1, 8 + 4 * i); for (let j = 0; j + 1 < r.length; j++) { b.writeInt32LE(Math.round((r[j][0] - E) * 100), o); b.writeInt32LE(Math.round((r[j][1] - N) * 100), o + 4); o += 8; } });
    out.set(k, b);
  }
  return out;
}
async function split(o) {
  const files = await houseFiles(o.hus, o.only, o.first), dir = join(o.work, "parts"), sf = join(o.work, "split.json"); await mkdir(dir, { recursive: true });
  let st = {}; try { st = JSON.parse(await readFile(sf, "utf8")); } catch {}
  const want = o.list || o.laser ? new Set(o.list ? JSON.parse(await readFile(o.list, "utf8")).map((r) => r[0][0] + "_" + r[0][1]) : []) : null; let done = 0, n = 0, bad = 0;
  if (o.laser) for (const f of await readdir(o.laser)) { const m = /-(\d{5})_(\d{4})_25\.copc\.laz$/i.exec(f); if (m) want.add(m[1] + "_" + m[2]); }   // also laser files that no list names
  for (const f of files) {
    const s = await stat(f.file), sig = s.size + ":" + (want ? want.size : 0); if (st[f.kn] && st[f.kn].sig === sig) { done++; continue; }
    try {
      const a = Date.now(), parts = await readKommun(f.file, o.tmp), T = splitParts(parts, want);
      for (const [k, b] of T) { await mkdir(join(dir, k), { recursive: true }); await save(join(dir, k, f.kn + ".bin"), b); }
      st[f.kn] = { sig, n: parts.length, tiles: T.size }; await save(sf, JSON.stringify(st)); done++; n += parts.length;
      say("split", f.kn, parts.length, "outlines,", T.size, "laser tiles,", ((Date.now() - a) / 1000).toFixed(1) + " s");
    } catch (e) { bad++; say("split", f.kn, "NOT READ:", e.message); }   // a file that is still on its way: the next run takes it
  }
  say("split: " + done + " of " + files.length + " house files ready, " + n + " outlines new in this run" + (bad ? ", " + bad + " not readable (still on the way?)" : ""));
  return bad ? 2 : 0;
}

/* ---------- command line ---------- */
export function options(argv) {
  const o = { cmd: argv[0] }; for (let i = 1; i < argv.length; i++) if (argv[i].startsWith("--")) { const k = argv[i].slice(2), v = argv[i + 1]; if (v === undefined || v.startsWith("--")) o[k] = true; else { o[k] = v; i++; } }
  for (const k of ["hus", "work", "laser", "pts", "list", "near", "heights", "wasm", "out"]) if (typeof o[k] === "string") o[k] = resolve(o[k]);
  if (typeof o.only === "string") o.only = new Set(o.only.split(",")); if (typeof o.first === "string") o.first = o.first.split(","); o.tmp = o.tmp && o.tmp !== true ? resolve(o.tmp) : o.work ? join(o.work, "tmp") : tmpdir();
  return o;
}
const CMD = { split };
async function main(argv) {
  const o = options(argv), f = CMD[o.cmd];
  if (!f || !o.work) { console.error("usage: node scripts/lm-sweden.mjs split|build|pack --work DIR ... (see the top of the file)"); return 1; }
  await mkdir(o.work, { recursive: true }); return f(o);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then((c) => process.exit(c || 0), (e) => { console.error("lm-sweden: " + (e.stack || e.message)); process.exit(1); });
