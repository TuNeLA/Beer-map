#!/usr/bin/env node
// PintsNow: Lantmäteriet buildings ("Byggnad Nedladdning, vektor", GeoPackage) -> docs/buildings3d tiles for the 3D map.
// Plan: pintsnow-ops audit/buildings.md. Same tile format as scripts/town-buildings.mjs, so js/map3d.js needs no change.
//
// Input: the owner's GeoPackage (SWEREF 99 TM, EPSG:3006). It stays on the owner's PC. Nothing of it goes into git
// except the processed tiles: outer ring (simplified, WGS84, 6 decimals) + h (height, whole metres) + c (use class).
// No ids, names, house numbers, dates or other attributes are read into the output (Lantmäteriet special terms:
// "select only what you need").
//   Layers read: the polygon table "byggnad" (columns objekttyp, andamal1 only) and every POINT table that has a
//   "hojd" column (byggnadspunkt: height above ground). Nothing else.
// Heights: the highest hojd point inside the polygon (2 < hojd < 300), else the guess rule of town-buildings.mjs
//   (scripts/buildings-geo.mjs heightOf), with the LM use class mapped to an OSM-like building type.
// Merge: Lantmäteriet wins. An old OSM/Microsoft house (a feature WITHOUT "c") is dropped when it overlaps an LM house
//   (its centre in the LM house, or the LM centre in it). Old LM houses (WITH "c") inside the new data box are replaced.
//   OSM/Microsoft houses where LM has nothing stay. A re-run with a newer file is safe.
// Index: index.json gets lm = { at, kommun, n } (js/map3d.js shows the Lantmäteriet credit when it is there) and a
//   towns entry "kommun-<code>" with the data box.
// Usage:
//   node scripts/lm-buildings.mjs <file.gpkg> [--kommun 2084] [--out docs/buildings3d] [--min-m2 12] [--dry]
// Needs Node 22.13+ (built-in node:sqlite). No npm packages, no GDAL.
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve, join } from "node:path";
import { area, centre, inside, simplify, r6, heightOf } from "./buildings-geo.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const D = [0.02, 0.04];   // tile size (lat, lng), same as town-buildings.mjs
const KOMMUN = { "2084": { name: "Ludvika", box: [59.8, 14.4, 60.5, 15.8] } };   // coarse sanity box (s, w, n, e)

/* ---------- SWEREF 99 TM (EPSG:3006) -> WGS84 ----------
   Lantmäteriet "Gauss Konforma projektion" (Krüger series, mm accuracy). GRS80; SWEREF 99 = ETRS89 ~ WGS84 (< 1 m).
   Checked against PROJ (pyproj 3006 -> 4326) in tests/unit/lm-buildings.test.mjs. */
const GRS80 = { a: 6378137, f: 1 / 298.257222101 }, TM = { lon0: 15, k0: 0.9996, fn: 0, fe: 500000 };
const KR = (() => {
  const { a, f } = GRS80, e2 = f * (2 - f), n = f / (2 - f);
  return {
    ar: (a / (1 + n)) * (1 + n * n / 4 + n ** 4 / 64),
    d: [n / 2 - 2 * n * n / 3 + 37 * n ** 3 / 96 - n ** 4 / 360, n * n / 48 + n ** 3 / 15 - 437 * n ** 4 / 1440,
      17 * n ** 3 / 480 - 37 * n ** 4 / 840, 4397 * n ** 4 / 161280],
    A: e2 + e2 ** 2 + e2 ** 3 + e2 ** 4, B: -(7 * e2 ** 2 + 17 * e2 ** 3 + 30 * e2 ** 4) / 6,
    C: (224 * e2 ** 3 + 889 * e2 ** 4) / 120, Dd: -(4279 * e2 ** 4) / 1260,
  };
})();
export function sweref99tmToWgs84(east, north) {   // -> [lng, lat] degrees
  const { ar, d, A, B, C, Dd } = KR, xi = (north - TM.fn) / (TM.k0 * ar), eta = (east - TM.fe) / (TM.k0 * ar);
  let x = xi, y = eta;
  for (let j = 1; j <= 4; j++) {
    x -= d[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
    y -= d[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
  }
  const ps = Math.asin(Math.sin(x) / Math.cosh(y)), dl = Math.atan(Math.sinh(y) / Math.cos(x)), s2 = Math.sin(ps) ** 2;
  const lat = ps + Math.sin(ps) * Math.cos(ps) * (A + B * s2 + C * s2 * s2 + Dd * s2 * s2 * s2);
  return [TM.lon0 + (dl * 180) / Math.PI, (lat * 180) / Math.PI];
}

/* ---------- GeoPackage geometry blob (GP header + WKB) -> { type, polys: [[ring...]...] | pt } ---------- */
export function readGpkgGeom(buf) {
  if (!buf || buf.length < 8 || buf[0] !== 0x47 || buf[1] !== 0x50) return null;   // "GP"
  const flags = buf[3], envLen = [0, 32, 48, 48, 64][(flags >> 1) & 7];
  if (envLen === undefined || flags & 0x10) return null;   // bad envelope code / empty geometry
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let o = 8 + envLen;
  function geom() {
    const le = dv.getUint8(o) === 1; o += 1;
    let t = dv.getUint32(o, le); o += 4;
    let dim = 2;
    if (t & 0x80000000) dim++; if (t & 0x40000000) dim++; if (t & 0x20000000) o += 4;   // EWKB Z / M / SRID
    t &= 0x0fffffff;
    if (t >= 1000) { dim += t >= 3000 ? 2 : 1; t %= 1000; }   // ISO WKB Z (1000), M (2000), ZM (3000)
    const pt = () => { const p = [dv.getFloat64(o, le), dv.getFloat64(o + 8, le)]; o += 8 * dim; return p; };
    const ring = () => { const n = dv.getUint32(o, le); o += 4; const r = []; for (let i = 0; i < n; i++) r.push(pt()); return r; };
    const poly = () => { const n = dv.getUint32(o, le); o += 4; const p = []; for (let i = 0; i < n; i++) p.push(ring()); return p; };
    if (t === 1) return { type: "Point", pt: pt() };
    if (t === 3) return { type: "Polygon", polys: [poly()] };
    if (t === 4 || t === 6 || t === 7) {   // MultiPoint / MultiPolygon / GeometryCollection: parts carry own headers
      const n = dv.getUint32(o, le); o += 4; const out = { type: t === 4 ? "MultiPoint" : "MultiPolygon", polys: [], pts: [] };
      for (let i = 0; i < n; i++) { const g = geom(); if (!g) return null; if (g.polys) out.polys.push(...g.polys); if (g.pt) out.pts.push(g.pt); if (g.pts) out.pts.push(...g.pts); }
      return out;
    }
    return null;   // lines, curves: not used
  }
  try { return geom(); } catch { return null; }
}

/* ---------- LM use class -> output code + OSM-like type for the shared height guess ---------- */
const CLASS = [   // [objekttyp prefix, code]
  ["bostad", "b"], ["industri", "i"], ["samhällsfunktion", "s"], ["verksamhet", "v"],
  ["ekonomibyggnad", "e"], ["komplementbyggnad", "k"], ["övrig", "o"],
];
const TYPNR = { 2061: "b", 2062: "i", 2063: "s", 2064: "v", 2065: "e", 2066: "k", 2067: "o" };
export function useClass(objekttyp, typnr) {
  const t = String(objekttyp || "").trim().toLowerCase();
  for (const [p, c] of CLASS) if (t.startsWith(p)) return c;
  return TYPNR[typnr] || "o";
}
export function osmTypeOf(c, andamal) {
  const a = String(andamal || "").toLowerCase();
  if (c === "b") return /flerfamiljshus/.test(a) ? "apartments" : /småhus/.test(a) ? "house" : "residential";
  if (c === "i") return "industrial";
  if (c === "s") return /kyrka|kapell|religi/.test(a) ? "church" : /skola|universitet|högskola/.test(a) ? "school" : /sjukhus|vård/.test(a) ? "hospital" : "public";
  if (c === "v") return "commercial";
  if (c === "k") return "shed";
  return "";   // e (Ekonomibyggnad), o (Övrig): from the area
}

/* ---------- read the GeoPackage (only the columns we need) ---------- */
async function openDb(file) {
  const warn = process.emitWarning;   // node:sqlite prints an "experimental" warning: not useful here
  process.emitWarning = (w, ...a) => (/SQLite/.test(String(w)) ? undefined : warn.call(process, w, ...a));
  const { DatabaseSync } = await import("node:sqlite");
  process.emitWarning = warn;
  try { return new DatabaseSync(file, { readOnly: true }); } catch { return new DatabaseSync(file); }
}
const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
function layers(db) {
  const rows = db.prepare("SELECT g.table_name AS t, g.column_name AS c, g.geometry_type_name AS gt, g.srs_id AS srs, " +
    "s.organization AS org, s.organization_coordsys_id AS code FROM gpkg_geometry_columns g LEFT JOIN gpkg_spatial_ref_sys s ON s.srs_id = g.srs_id").all();
  return rows.map((r) => ({ ...r, cols: db.prepare("PRAGMA table_info(" + q(r.t) + ")").all().map((x) => x.name) }));
}
const col = (L, name) => L.cols.find((c) => c.toLowerCase() === name) || null;
function srsOk(L) { return Number(L.code) === 3006 || Number(L.srs) === 3006; }

export async function readLm(file) {
  const db = await openDb(file), ls = layers(db);
  const poly = ls.find((L) => /(^|[\s_.])byggnad$/i.test(L.t) && /POLYGON|GEOMETRY/i.test(L.gt));
  if (!poly) throw new Error("no 'byggnad' polygon layer in " + file + " (layers: " + ls.map((L) => L.t).join(", ") + ")");
  if (!srsOk(poly)) throw new Error("layer " + poly.t + " is not SWEREF 99 TM (EPSG:3006): srs " + poly.srs + " " + (poly.org || "") + " " + (poly.code || "") + ". Order the file in SWEREF 99 TM.");
  const cTyp = col(poly, "objekttyp"), cNr = col(poly, "objekttypnr"), cAnd = col(poly, "andamal1");
  const sel = [q(poly.c), cTyp ? q(cTyp) : "NULL", cNr ? q(cNr) : "NULL", cAnd ? q(cAnd) : "NULL"].join(", ");
  const houses = [];
  for (const r of db.prepare("SELECT " + sel + " FROM " + q(poly.t)).iterate()) {
    const [g, typ, nr, and] = Object.values(r), geo = readGpkgGeom(g && Buffer.from(g));
    if (!geo || !geo.polys) continue;
    const c = useClass(typ, nr), t = osmTypeOf(c, and);
    for (const p of geo.polys) if (p[0] && p[0].length >= 4) houses.push({ ring: p[0].map((xy) => sweref99tmToWgs84(xy[0], xy[1])), c, t });
  }
  const points = [];
  for (const L of ls) {
    const ch = col(L, "hojd"); if (!ch || !/POINT|GEOMETRY/i.test(L.gt) || L === poly) continue;
    if (!srsOk(L)) { console.warn("skip point layer " + L.t + ": not EPSG:3006"); continue; }
    for (const r of db.prepare("SELECT " + q(L.c) + ", " + q(ch) + " FROM " + q(L.t) + " WHERE " + q(ch) + " IS NOT NULL").iterate()) {
      const [g, h] = Object.values(r), geo = readGpkgGeom(g && Buffer.from(g)), hv = Number(h);
      const pts = !geo ? [] : geo.pt ? [geo.pt] : geo.pts || [];
      if (isFinite(hv)) for (const p of pts) points.push({ p: sweref99tmToWgs84(p[0], p[1]), h: hv });
    }
  }
  db.close();
  return { houses, points, layer: poly.t };
}

/* ---------- grid for the overlap and point tests (a house is listed in every cell its box touches) ---------- */
const G = 0.001, cell = (x, y) => Math.floor(y / G) + "_" + Math.floor(x / (G * 2));
function boxOf(r) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of r) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); } return [a, b, c, d]; }
function gridOf(list) {
  const g = new Map();
  for (const h of list) {
    const [w, s, e, n] = h.bb;
    for (let y = Math.floor(s / G); y <= Math.floor(n / G); y++) for (let x = Math.floor(w / (G * 2)); x <= Math.floor(e / (G * 2)); x++) {
      const k = y + "_" + x; (g.get(k) || g.set(k, []).get(k)).push(h);
    }
  }
  return g;
}
const near = (g, p) => g.get(cell(p[0], p[1])) || [];

/* ---------- build the LM house list (height, filter) ---------- */
export function lmHouses(raw, minM2) {
  const out = [];
  for (const h of raw.houses) {
    const lat = h.ring[0][1], m2 = area(h.ring, lat);
    if (m2 < minM2 || m2 > 200000 || (h.c === "k" && m2 < 15)) continue;   // tiny sheds add bytes, not looks
    out.push({ ring: h.ring, c: h.c, t: h.t, m2, bb: boxOf(h.ring), cc: centre(h.ring), hojd: 0 });
  }
  const g = gridOf(out);
  for (const pt of raw.points) {
    if (!(pt.h > 2 && pt.h < 300)) continue;
    for (const h of near(g, pt.p)) if (inside(pt.p, h.ring)) h.hojd = Math.max(h.hojd, pt.h);
  }
  for (const h of out) h.h = h.hojd ? Math.round(h.hojd) : heightOf({ building: h.t }, h.m2);
  return out;
}
const overlaps = (g, ring) => { const c = centre(ring); return near(g, c).some((h) => inside(c, h.ring)) || gridHit(g, ring); };
function gridHit(g, ring) {   // an LM centre inside the old house
  const bb = boxOf(ring), seen = new Set();
  for (let y = Math.floor(bb[1] / G); y <= Math.floor(bb[3] / G); y++) for (let x = Math.floor(bb[0] / (G * 2)); x <= Math.floor(bb[2] / (G * 2)); x++) {
    for (const h of g.get(y + "_" + x) || []) { if (seen.has(h)) continue; seen.add(h); if (inside(h.cc, ring)) return true; }
  }
  return false;
}

/* ---------- merge with the old tiles, write tiles + index ---------- */
async function readOld(out) {
  let ix = null; try { ix = JSON.parse(await readFile(join(out, "index.json"), "utf8")); } catch {}
  const tiles = {};
  let files = []; try { files = await readdir(out); } catch {}
  for (const f of files) {
    const m = /^(-?\d+_-?\d+)\.json$/.exec(f); if (!m) continue;
    try { tiles[m[1]] = JSON.parse(await readFile(join(out, f), "utf8")).features || []; } catch {}
  }
  return { ix, tiles };
}
export function merge(old, lm, box) {
  const g = gridOf(lm), tiles = {}, stat = { keptBase: 0, droppedBase: 0, droppedOldLm: 0, keptOldLm: 0 };
  const inBox = (p) => p[1] >= box[0] && p[1] <= box[2] && p[0] >= box[1] && p[0] <= box[3];
  for (const k of Object.keys(old)) for (const f of old[k]) {
    const r = f && f.geometry && f.geometry.coordinates && f.geometry.coordinates[0]; if (!r) continue;
    const isLm = f.properties && f.properties.c != null;
    if (isLm) { if (inBox(r[0])) { stat.droppedOldLm++; continue; } stat.keptOldLm++; }
    else if (overlaps(g, r)) { stat.droppedBase++; continue; } else stat.keptBase++;
    (tiles[k] || (tiles[k] = [])).push(f);
  }
  for (const h of lm) {
    const ring = simplify(h.ring, h.ring[0][1], 0.3).map(r6);
    const k = Math.floor(ring[0][1] / D[0]) + "_" + Math.floor(ring[0][0] / D[1]);
    (tiles[k] || (tiles[k] = [])).push({ type: "Feature", properties: { h: h.h, c: h.c }, geometry: { type: "Polygon", coordinates: [ring] } });
  }
  return { tiles, stat };
}

function dataBox(lm) {
  const b = [90, 180, -90, -180];
  for (const h of lm) { const [w, s, e, n] = h.bb; b[0] = Math.min(b[0], s); b[1] = Math.min(b[1], w); b[2] = Math.max(b[2], n); b[3] = Math.max(b[3], e); }
  return b.map((x, i) => (i < 2 ? Math.floor(x * 1e4) : Math.ceil(x * 1e4)) / 1e4);   // rounded OUTWARD: a re-run must find every LM house inside
}
function checkKommun(lm, code) {
  const k = KOMMUN[code]; if (!k) return;
  const [s, w, n, e] = k.box, out = lm.filter((h) => h.cc[1] < s || h.cc[1] > n || h.cc[0] < w || h.cc[0] > e).length;
  if (out > lm.length * 0.05) throw new Error(out + " of " + lm.length + " houses are outside " + k.name + " kommun (" + code + "). Wrong file or wrong --kommun?");
}

async function main(argv) {
  const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? (argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : true) : null; };
  const file = argv.find((a, i) => !a.startsWith("--") && !(i > 0 && /^--(kommun|out|min-m2)$/.test(argv[i - 1])));
  if (!file) { console.error("usage: node scripts/lm-buildings.mjs <file.gpkg> [--kommun 2084] [--out docs/buildings3d] [--min-m2 12] [--dry]"); return 1; }
  const out = resolve(String(opt("--out") || resolve(here, "../docs/buildings3d"))), kommun = String(opt("--kommun") || ""), minM2 = +(opt("--min-m2") || 12);
  const raw = await readLm(file);
  const lm = lmHouses(raw, minM2);
  if (!lm.length) throw new Error("no usable houses in layer " + raw.layer);
  checkKommun(lm, kommun);
  const box = dataBox(lm), withH = lm.filter((h) => h.hojd).length;
  console.log(`Lantmäteriet: ${raw.houses.length} polygons in "${raw.layer}", ${lm.length} kept (>= ${minM2} m2, sheds >= 15 m2), ${raw.points.length} hojd points, ${withH} houses got a hojd height`);
  const old = await readOld(out), { tiles, stat } = merge(old.tiles, lm, box);
  console.log(`old tiles: OSM/Microsoft kept ${stat.keptBase}, replaced by LM ${stat.droppedBase}; old LM replaced ${stat.droppedOldLm}, old LM outside the box kept ${stat.keptOldLm}`);
  const ix = Object.assign({ v: 1, towns: {} }, old.ix || {}, { d: D, t: {} });
  ix.towns = ix.towns || {}; ix.towns["kommun-" + (kommun || "x")] = box;
  if (!opt("--dry")) await mkdir(out, { recursive: true });
  let bytes = 0, big = ["", 0];
  for (const k of Object.keys(tiles).sort()) {
    if (!tiles[k].length) continue;
    const txt = JSON.stringify({ type: "FeatureCollection", features: tiles[k] });
    bytes += txt.length; ix.t[k] = tiles[k].length; if (txt.length > big[1]) big = [k, txt.length];
    if (!opt("--dry")) await writeFile(join(out, k + ".json"), txt);
  }
  ix.n = Object.values(ix.t).reduce((a, b) => a + b, 0); ix.at = new Date().toISOString().slice(0, 10);
  ix.lm = { at: ix.at, kommun: kommun || null, n: lm.length };
  if (!opt("--dry")) await writeFile(join(out, "index.json"), JSON.stringify(ix));
  // budget: today's biggest tile is 485 KB (1.8 MB total). Pages sends JSON gzipped (about 1/4). Up to 1 MB a tile is OK.
  const MB = bytes / 1048576, warn = MB > 12 || big[1] > 1024 * 1024 ? "  WARN: over budget (12 MB total / 1 MB per tile): try --min-m2 20" : "";
  const stale = Object.keys(old.tiles).filter((k) => !ix.t[k]);
  if (stale.length) console.log(`${stale.length} old tile file(s) are now empty and not in the index (remove with git rm): ${stale.map((k) => k + ".json").join(" ")}`);
  console.log(`buildings3d: ${ix.n} houses (${lm.length} LM) in ${Object.keys(ix.t).length} tiles, ${MB.toFixed(2)} MB total, biggest tile ${big[0]} ${(big[1] / 1024).toFixed(0)} KB, box ${box.join(",")}${opt("--dry") ? " (dry run, nothing written)" : " -> " + out}${warn}`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error("lm-buildings: " + e.message); process.exit(1); });
}
