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
//   node scripts/lm-sweden.mjs near --docs docs --out near.json      (in the repo: the map tiles within 1.5 km of a bar or a place to eat)
//   node scripts/lm-sweden.mjs count --hus DIR --work DIR            homes in each map tile -> WORK/homes.json (which tiles are a town)
//   node scripts/lm-sweden.mjs build --hus DIR --work DIR [--pts PTS] [--heights FILE] [--near near.json] [--homes 60] [--only ...] [--part 0/3]
//        for each kommun: parts -> heights -> solids (lm-merge.mjs) -> roofs (lm-rooffit.mjs) -> WORK/houses/<code>.pnt
//   node scripts/lm-sweden.mjs pack --work DIR --out FILE.tar [--set a] [--only ...]
//        all kommuner -> one file with the map tiles (lm-tile.mjs) in a folder with the name of the set, and index.json
// Each step can stop at any time and goes on where it was. --seconds 160 = end by yourself between two pieces of work (exit code 3 = run me again).
// Needs Node 22.13+. No packages. One CPU, under 1 GB of memory for the largest kommun.
import { readFile, writeFile, mkdir, readdir, rm, rename, stat } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { zipList, unzipTo } from "./lm-zip.mjs";
import { openDb, layers, q, col, srsOk, readGpkgGeom, useClass, osmTypeOf, sweref99tmToWgs84 } from "./lm-buildings.mjs";
import { makeHouses, unitsOf, laserStore } from "./lm-houses.mjs";
import { encodeTile, decodeTile, keyOf, D, KY } from "./lm-tile.mjs";

export const LT = 2500;   // metres, one laser tile
const say = (...a) => console.log(new Date().toTimeString().slice(0, 8), ...a);
const START = Date.now(); let END = Infinity; const late = () => Date.now() > END;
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
    const s = await stat(f.file), sig = s.size + ":" + (want ? want.size : 0); if (st[f.kn] && st[f.kn].sig === sig) { done++; continue; } if (late()) { say("split: time is up, " + done + " of " + files.length + " ready, run me again"); return 3; }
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

/* ---------- which map tiles: near a bar or a place to eat, or a town ---------- */
const NEAR_M = 1500, json = async (f, d) => { try { return JSON.parse(await readFile(f, "utf8")); } catch { return d; } };
async function near(o) {
  const B = [...await json(join(o.docs, "bars.json"), []), ...await json(join(o.docs, "bars-extra.json"), [])].map((b) => [b.lat, b.lng, 2]), P = (await json(join(o.docs, "places.json"), [])).map((p) => [p[1], p[2], 1]), K = {};
  for (const [la, ln, w] of B.concat(P)) {
    if (!(la > 55 && la < 69.3 && ln > 10.4 && ln < 24.4)) continue; const kx = 111320 * Math.cos(la * Math.PI / 180), dy = NEAR_M / KY, dx = NEAR_M / kx;
    for (let y = Math.floor((la - dy) / D[0]); y <= Math.floor((la + dy) / D[0]); y++) for (let x = Math.floor((ln - dx) / D[1]); x <= Math.floor((ln + dx) / D[1]); x++) { const cy = Math.max(y * D[0], Math.min(la, (y + 1) * D[0])), cx = Math.max(x * D[1], Math.min(ln, (x + 1) * D[1])); if (Math.hypot((cy - la) * KY, (cx - ln) * kx) <= NEAR_M) K[y + "_" + x] = Math.max(K[y + "_" + x] || 0, w); }
  }
  await writeFile(o.out, JSON.stringify(K)); say("near: " + Object.keys(K).length + " map tiles near " + B.length + " bars and " + P.length + " places (world), " + Object.values(K).filter((w) => w === 2).length + " near a bar"); return 0;
}
const midOf = (p) => { const b = ringBox(p.m[0]); return sweref99tmToWgs84((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); };
function homesOf(parts) { const H = {}; for (const p of parts) if (p.c === "b" && ringM2(p.m[0]) >= 40) { const w = midOf(p), k = keyOf(w[0], w[1]); H[k] = (H[k] || 0) + 1; } return H; }
async function count(o) {
  const files = await houseFiles(o.hus, o.only), f0 = join(o.work, "homes.json"), all = await json(f0, {}); let n = 0;
  for (const f of files) { if (all[f.kn]) continue; if (late()) { await save(f0, JSON.stringify(all)); say("count: time is up, " + Object.keys(all).length + " of " + files.length + " ready, run me again"); return 3; } try { all[f.kn] = homesOf(await readKommun(f.file, o.tmp)); } catch (e) { say("count", f.kn, e.message); continue; } if (++n % 10 === 0) { await save(f0, JSON.stringify(all)); say("count", n, "of", files.length); } }
  await save(f0, JSON.stringify(all)); const T = {}; for (const k of Object.values(all)) for (const [a, b] of Object.entries(k)) T[a] = (T[a] || 0) + b; const v = Object.values(T);
  say("count: " + Object.keys(all).length + " kommuner, " + v.length + " map tiles with a home; tiles with at least N homes:", [10, 20, 40, 60, 100, 200].map((x) => x + ": " + v.filter((y) => y >= x).length).join(", ")); return 0;
}

/* ---------- build: one small file for each piece of a kommun (2.5 km) ---------- */
export function pntWrite(head, tiles) { const B = [], T = {}; let at = 0; for (const [k, hs] of tiles) { const b = encodeTile(hs); T[k] = [at, b.length, hs.length]; B.push(b); at += b.length; } const h = Buffer.from(JSON.stringify({ ...head, tiles: T })), n = Buffer.alloc(8); n.write("PNT1", 0, "latin1"); n.writeUInt32LE(h.length, 4); return Buffer.concat([n, h, ...B]); }
export function pntRead(b) { const n = b.readUInt32LE(4), h = JSON.parse(b.toString("utf8", 8, 8 + n)), at = 8 + n; return { head: h, tile: (k) => b.subarray(at + h.tiles[k][0], at + h.tiles[k][0] + h.tiles[k][1]) }; }
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), midv = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0);
// A piece is made again when a laser file came since then (sig = the small laser files that touch it) or when the rules changed (ALGO).
const ALGO = 10;
function sigOf(k, have) { const [N, E] = k.split("_").map(Number), l = []; for (let y = -25; y <= 25; y += 25) for (let x = -25; x <= 25; x += 25) if (have.has(N + y + "_" + (E + x))) l.push(y / 25 + 1 + "" + (x / 25 + 1)); return ALGO + ":" + l.join(","); }
async function build(o) {
  let files = await houseFiles(o.hus, o.only, o.first); if (o.part) { const [i, n] = o.part.split("/").map(Number); files = files.filter((_, j) => j % n === i); }
  const root = join(o.work, "houses"), nr = o.near ? await json(o.near, null) : null, hm = await json(join(o.work, "homes.json"), {}), min = Number(o.homes) || 60, T = {}; let bad = 0, left = 0;
  for (const k of Object.values(hm)) for (const [a, b] of Object.entries(k)) T[a] = (T[a] || 0) + b;
  const height = o.heights ? (await import("./lm-heights.mjs")).heightStore(o.heights) : null, store = laserStore(o.pts), have = new Set(o.pts ? (await readdir(o.pts)).filter((f) => f.endsWith(".pnl")).map((f) => f.slice(0, -4)) : []);
  for (const f of files) {
    const dir = join(root, f.kn), fin = join(root, f.kn + ".json"); const old = o.again ? null : await json(fin, null); if (old && old.sig && Object.entries(old.sig).every(([k, v]) => v === sigOf(k, have))) continue; if (late()) { left++; continue; }
    try {
      const a = Date.now(), raw = await readKommun(f.file, o.tmp), own = hm[f.kn] ? T : homesOf(raw), keep = o.all ? null : (k) => !!(nr && nr[k]) || (own[k] || 0) >= min, { units, dropped } = unitsOf(raw, keep); await mkdir(dir, { recursive: true }); let stop = false; const sig = {};
      for (const [k, u] of units) { const out = join(dir, k + ".pnt"); sig[k] = sigOf(k, have); try { const b = await readFile(out); if (pntRead(b).head.sig === sig[k] && !(o.again && (await stat(out)).mtimeMs < START)) continue; } catch {} if (late()) { stop = true; break; } const { tiles, st } = makeHouses(k, u, { store, height }); await save(out, pntWrite({ kn: f.kn, sig: sig[k], st }, tiles)); }
      if (stop) { left++; say("build", f.kn, "not finished, goes on next time"); continue; }
      const S = { raw: raw.length, dropped, units: units.size, bytes: 0, houses: 0, fitted: 0, half: 0, guess: 0, kinds: {} }, err = []; for (const k of units.keys()) { const b = await readFile(join(dir, k + ".pnt")), h = pntRead(b).head.st; S.bytes += b.length; for (const x of ["houses", "fitted", "half", "guess"]) S[x] += h[x]; for (const [q, n] of Object.entries(h.kinds)) S.kinds[q] = (S.kinds[q] || 0) + n; for (const e of h.err) err.push(e); for (const t of h.trouble || []) { S.trouble = (S.trouble || 0) + 1; S.first = S.first || t; } } S.mean = +mean(err).toFixed(3); S.p50 = midv(err); S.list = [...units.keys()]; S.sig = sig;
      await save(fin, JSON.stringify(S)); say("build", f.kn, S.raw + " outlines,", dropped + " far from everything,", S.houses + " houses:", S.fitted + " true roofs,", S.half + " true height,", S.guess + " guess; error " + S.p50 + " m (mean " + S.mean + ");", ((Date.now() - a) / 1000).toFixed(1) + " s", JSON.stringify(S.kinds), S.trouble ? "TROUBLE " + S.trouble + " (" + S.first + ")" : "");
    } catch (e) { bad++; say("build", f.kn, "ERROR", e.stack || e.message); }
  }
  say("build: " + (left ? "time is up, " + left + " kommuner left, run me again" : "all done") + (bad ? ", " + bad + " with an error" : "")); return left ? 3 : bad ? 2 : 0;
}

/* ---------- learn: what the measured houses say about the guess ---------- */
// prints numbers for groups of houses only (kind of house x size), to teach guessRoof() in lm-houses.mjs, and how often the guess was right
async function learn(o) {
  const dir = join(o.work, "houses"), R = [], bad = []; for (const f of (await readdir(dir)).filter((x) => /^\d{4}\.json$/.test(x) && (!o.only || o.only.has(x.slice(0, 4))))) for (const u of (await json(join(dir, f), {})).list || []) { const t = pntRead(await readFile(join(dir, f.slice(0, 4), u + ".pnt"))).head.st; for (const r of t.learn || []) R.push(r); for (const r of t.worst || []) bad.push(r); }
  const fam = (k) => (!k ? "flat" : k < 3 || (k > 8 && k < 11) ? "gable" : k < 9 || k === 13 ? "hip" : k === 14 ? "shed" : "mansard"), G = {}, q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(p * (s.length - 1))] : 0; }, sz = (m) => (m < 20 ? "a <20" : m < 40 ? "b 20-40" : m < 70 ? "c 40-70" : m < 120 ? "d 70-120" : m < 200 ? "e 120-200" : m < 400 ? "f 200-400" : m < 1000 ? "g 400-1000" : "h >1000");
  for (const r of R) { const k = (r[0] === "b" ? r[1] || "b" : r[0]).padEnd(11) + sz(r[2]); (G[k] || (G[k] = [])).push(r); }
  console.log("learn: " + R.length + " measured houses\ngroup                    n | walls 10 50 90 % | rise / half width 10 50 90 % | along | flat gable hip shed mansard % | guess: same kind %, walls off by, top off by, top within 1 m %");
  const row = (n, L) => { const P = L.filter((r) => r[7]), s = P.map((r) => (r[6] - r[5]) / (r[3] / (r[7] === 14 ? 1 : 2))), c = {}; for (const r of L) c[fam(r[7])] = (c[fam(r[7])] || 0) + 1; const pc = (x) => String(Math.round((100 * (x || 0)) / L.length)).padStart(3), mn = (f) => (L.reduce((a, r) => a + Math.abs(f(r)), 0) / L.length).toFixed(1); console.log(n.padEnd(22), String(L.length).padStart(5), "|", [0.1, 0.5, 0.9].map((p) => q(L.map((r) => r[5]), p).toFixed(1)).join(" "), "|", [0.1, 0.5, 0.9].map((p) => q(s, p).toFixed(2)).join(" "), "|", Math.round((100 * P.filter((r) => r[8] === 1).length) / Math.max(1, P.length)) + " %", "|", ["flat", "gable", "hip", "shed", "mansard"].map((k) => pc(c[k])).join(" "), "|", pc(L.filter((r) => fam(r[7]) === fam(r[11])).length), mn((r) => r[9] - r[5]), mn((r) => r[10] - r[6]), pc(L.filter((r) => Math.abs(r[10] - r[6]) <= 1).length)); };
  for (const k of Object.keys(G).sort()) if (G[k].length >= 8) row(k, G[k]); row("ALL", R); bad.sort((a, b) => b[0] * Math.sqrt(b[1]) - a[0] * Math.sqrt(a[1])); console.log("\nlarge houses where the drawn roof is far from the points (error m, m2, place, roof):\n" + bad.slice(0, Number(o.top) || 40).map((b) => b.join(" ")).join("\n")); return 0;
}

/* ---------- pack: everything into one tar ---------- */
// the tiles of a set as a short text: rows of the map from south to north, "row:gap.length,gap.length;" in base 36 (read by docs/js/housetiles.js)
export function keysText(keys) {
  const R = new Map(); for (const k of keys) { const [y, x] = k.split("_").map(Number); (R.get(y) || R.set(y, []).get(y)).push(x); } let py = 0; const out = [];
  for (const y of [...R.keys()].sort((a, b) => a - b)) { const X = R.get(y).sort((a, b) => a - b), runs = []; let px = 0; for (let i = 0; i < X.length;) { let j = i; while (j + 1 < X.length && X[j + 1] === X[j] + 1) j++; runs.push((X[i] - px).toString(36) + (j > i ? "." + (j - i + 1).toString(36) : "")); px = X[j]; i = j + 1; } out.push((y - py).toString(36) + ":" + runs.join(",")); py = y; } return out.join(";");
}
export function textKeys(t) { const out = []; let y = 0; for (const r of t ? t.split(";") : []) { const [a, b] = r.split(":"); y += parseInt(a, 36); let x = 0; for (const q of b.split(",")) { const [g, n] = q.split("."); x += parseInt(g, 36); const l = n ? parseInt(n, 36) : 1; for (let i = 0; i < l; i++) out.push(y + "_" + (x + i)); x += l - 1; } } return out; }
// houses of two kommuner in one map tile: a house on the border can stand in both files
export function joinTiles(list) { const out = [], seen = new Map(); for (const hs of list) for (const h of hs) { let x = 0, y = 0; for (const p of h.ring) { x += p[0]; y += p[1]; } x /= h.ring.length; y /= h.ring.length; const a = Math.round(x / 2), b = Math.round(y / 2); let dup = false; for (let i = -1; i < 2 && !dup; i++) for (let j = -1; j < 2 && !dup; j++) for (const q of seen.get(a + i + "_" + (b + j)) || []) if (Math.hypot(q[0] - x, q[1] - y) < 1.2) dup = true; if (dup) continue; (seen.get(a + "_" + b) || seen.set(a + "_" + b, []).get(a + "_" + b)).push([x, y]); out.push(h); } return out; }
const asHouse = (h) => (h.out = { ring: h.ring, holes: h.holes, wall: h.wall, top: h.top, guess: h.guess, roof: h.list.length ? { th: h.th, o: h.o, list: h.list } : h.rim ? "rim" : null });
const asHouses = (l) => { const r = l.map(asHouse); l.forEach((h, i) => { r[i].of = h.of ? h.of.out || null : null; }); return r; };
function tarHead(name, size) { const b = Buffer.alloc(512); b.write(name, 0, 100, "latin1"); b.write("0000644\0" + "0000000\0" + "0000000\0" + size.toString(8).padStart(11, "0") + "\0" + "00000000000\0" + "        0", 100, "latin1"); b.write("ustar\x0000", 257, "latin1"); let s = 0; for (const x of b) s += x; b.write(s.toString(8).padStart(6, "0") + "\0 ", 148, "latin1"); return b; }
async function pack(o) {
  const dir = join(o.work, "houses"), files = (await readdir(dir)).filter((f) => /^\d{4}\.json$/.test(f) && (!o.only || o.only.has(f.slice(0, 4)))).sort(), K = new Map(), P = new Map(), set = typeof o.set === "string" ? o.set : "a", kn = [], sum = { houses: 0, fitted: 0, half: 0, guess: 0 }; let err = 0, en = 0;
  for (const f of files) { const n = f.slice(0, 4), S = await json(join(dir, f), null); kn.push(n); for (const u of S.list) { const id = n + "/" + u, p = pntRead(await readFile(join(dir, id + ".pnt"))); P.set(id, p); for (const k of Object.keys(p.head.tiles)) (K.get(k) || K.set(k, []).get(k)).push(id); const s = p.head.st; for (const x of Object.keys(sum)) sum[x] += s[x]; err += s.err.reduce((a, b) => a + b, 0); en += s.err.length; p.head.st = null; } }
  const out = createWriteStream(o.out), put = (name, b) => { const pad = (512 - (b.length % 512)) % 512; out.write(tarHead(name, b.length)); out.write(b); if (pad) out.write(Buffer.alloc(pad)); }; let bytes = 0, n = 0; const size = [];
  const keys = [...K.keys()].sort(); for (const k of keys) { const l = K.get(k); let b = P.get(l[0]).tile(k), c = P.get(l[0]).head.tiles[k][2]; if (l.length > 1) { const hs = joinTiles(l.map((x) => decodeTile(P.get(x).tile(k)))); c = hs.length; b = encodeTile(asHouses(hs)); } put(set + "/" + k + ".bin", b); bytes += b.length; n += c; size.push([b.length, k]); }
  const ix = { v: 1, d: D, at: new Date().toISOString().slice(0, 10), n, lm: { src: "Byggnad Nedladdning, vektor + Laserdata Nedladdning, skog (Lantmäteriet), bearbetad, CC BY 4.0", kn: kn.length }, sets: [[set, keysText(keys)]] }, it = Buffer.from(JSON.stringify(ix));
  put("index.json", it); out.end(Buffer.alloc(1024)); await new Promise((r) => out.on("finish", r)); size.sort((a, b) => b[0] - a[0]);
  say("pack: " + kn.length + " kommuner, " + keys.length + " map tiles, " + n + " houses, " + (bytes / 1e6).toFixed(1) + " MB (" + (bytes / Math.max(1, n)).toFixed(1) + " bytes a house), index " + (it.length / 1000).toFixed(1) + " KB; biggest tiles " + size.slice(0, 5).map((x) => x[1] + " " + (x[0] / 1000).toFixed(0) + " KB").join(", "));
  say("pack: " + sum.fitted + " true roofs, " + sum.half + " true height, " + sum.guess + " guess; mean distance of the laser points from the drawn roofs " + (err / Math.max(1, en)).toFixed(3) + " m -> " + o.out); return 0;
}

/* ---------- command line ---------- */
export function options(argv) {
  const o = { cmd: argv[0] }; for (let i = 1; i < argv.length; i++) if (argv[i].startsWith("--")) { const k = argv[i].slice(2), v = argv[i + 1]; if (v === undefined || v.startsWith("--")) o[k] = true; else { o[k] = v; i++; } }
  for (const k of ["hus", "work", "laser", "pts", "list", "near", "heights", "out", "docs"]) if (typeof o[k] === "string") o[k] = resolve(o[k]);
  if (typeof o.only === "string") o.only = new Set(o.only.split(",")); if (typeof o.first === "string") o.first = o.first.split(","); o.tmp = o.tmp && o.tmp !== true ? resolve(o.tmp) : o.work ? join(o.work, "tmp") : tmpdir();
  return o;
}
const CMD = { split, near, count, build, learn, pack };
async function main(argv) {
  const o = options(argv), f = CMD[o.cmd];
  if (o.cmd === "near") return near(o);
  if (!f || !o.work) { console.error("usage: node scripts/lm-sweden.mjs split|build|pack --work DIR ... (see the top of the file)"); return 1; }
  if (o.seconds) END = Date.now() + Number(o.seconds) * 1000; await mkdir(o.work, { recursive: true }); return f(o);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then((c) => process.exit(c || 0), (e) => { console.error("lm-sweden: " + (e.stack || e.message)); process.exit(1); });
