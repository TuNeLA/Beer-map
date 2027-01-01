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
// Heights: the highest hojd point inside the polygon (2 < hojd < 300), else a measured height from --points (see below),
//   else the guess rule of town-buildings.mjs (scripts/buildings-geo.mjs heightOf) with the LM use class as building type.
// Solids (owner 1 Jan 2027: "There shouldn't be buildings within buildings ... a merged solid"): scripts/lm-merge.mjs joins
//   the parts that share a wall BEFORE anything is simplified. Output = solids, not parts.
// Roofs (owner 1 Jan 2027: "make sure that the buildings are the best"): property r = the roof that js/houses3d.js may draw with
//   Mapbox's "building" layer: 1 gabled, 2 hipped, 3 flat, 4 flat with a rim. No r = draw a plain block (a courtyard hole, a house
//   on a tile edge, or an outline that the roof generator cannot make: --wasm tests every house with the real generator).
// Two SEPARATE data sets (licences: OSM + Microsoft = ODbL, Lantmäteriet = CC BY 4.0; audit/buildings.md §5):
//   - Lantmäteriet -> docs/buildings3d/lm-index.json + lm-<ty>_<tx>.json (only LM houses; index has lm = {...} -> the
//     CC BY credit in js/map3d.js, and towns["kommun-<code>"] = the data box). Old LM houses in the box are replaced.
//   - OSM/Microsoft stays in index.json + <ty>_<tx>.json. Where Lantmäteriet has a house within about 160 m, and where one
//     overlaps an LM house, they are dropped (a filtered ODbL subset, still only OSM/Microsoft). index.json gets lmix = "lm-index.json".
//   js/map3d.js draws both in one 3D layer, fed at run time. The files are never merged. A re-run is safe.
//   (lm- files in the same folder: sw.js DATA_RE and stamp.mjs SKIP_DIR already cover docs/buildings3d/*.json.)
// Usage:
//   node scripts/lm-buildings.mjs <file.gpkg> [--kommun 2085] [--out docs/buildings3d] [--min-m2 5] [--points heights.json]
//        [--wasm building_gen.wasm] [--dry]
//   --points: [[east, north, metres], …] in SWEREF 99 TM = a measured roof height for the house under that point.
//   --wasm: https://api.mapbox.com/mapbox-gl-js/building-gen/building_gen_v1.2.6.wasm (the file that mapbox-gl 3.32 uses).
//   Ludvika, 1 Jan 2027: 37 259 polygons -> 28 064 solids, 28 043 of them with a roof. The measured heights come from Nationella
//   marktäckedata 2023, "Objekthöjd" (Naturvårdsverket, CC0): plan/night-1jan in the ops repo has the list and how to make it.
// Needs Node 22.13+ (built-in node:sqlite). No npm packages, no GDAL.
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve, join } from "node:path";
import { area, centre, inside, r6, heightOf } from "./buildings-geo.mjs";
import { mergeParts, openHoles, simplifyRing, cleaner, ringGap, inRing } from "./lm-merge.mjs";
import { roofOf, roofTester, inOneTile, cutByTiles } from "./lm-roofs.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const D = [0.02, 0.04];   // tile size (lat, lng), same as town-buildings.mjs
// Ludvika = kommun code 2085 (2084 is Avesta: the first version had the wrong code; found on the owner file byggnad_kn2085.gpkg, 18 Dec)
const KOMMUN = { "2085": { name: "Ludvika", box: [59.8, 14.4, 60.5, 15.8] } };   // coarse sanity box (s, w, n, e)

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
  if (c === "s") return /kyrka|kapell|religi|samfund/.test(a) ? "church" : /skola|universitet|högskola/.test(a) ? "school" : /sjukhus|vård/.test(a) ? "hospital" : "public";
  if (c === "v") return "commercial";
  if (c === "k") return "shed";
  return "";   // e (Ekonomibyggnad), o (Övrig): from the area
}

/* ---------- read the GeoPackage (only the columns we need) ---------- */
export async function openDb(file) {
  const warn = process.emitWarning;   // node:sqlite prints an "experimental" warning: not useful here
  process.emitWarning = (w, ...a) => (/SQLite/.test(String(w)) ? undefined : warn.call(process, w, ...a));
  const { DatabaseSync } = await import("node:sqlite");
  process.emitWarning = warn;
  try { return new DatabaseSync(file, { readOnly: true }); } catch { return new DatabaseSync(file); }
}
export const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
export function layers(db) {
  const rows = db.prepare("SELECT g.table_name AS t, g.column_name AS c, g.geometry_type_name AS gt, g.srs_id AS srs, " +
    "s.organization AS org, s.organization_coordsys_id AS code FROM gpkg_geometry_columns g LEFT JOIN gpkg_spatial_ref_sys s ON s.srs_id = g.srs_id").all();
  return rows.map((r) => ({ ...r, cols: db.prepare("PRAGMA table_info(" + q(r.t) + ")").all().map((x) => x.name) }));
}
export const col = (L, name) => L.cols.find((c) => c.toLowerCase() === name) || null;
export function srsOk(L) { return Number(L.code) === 3006 || Number(L.srs) === 3006; }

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
    for (const p of geo.polys) if (p[0] && p[0].length >= 4) houses.push({ ring: p[0].map((xy) => sweref99tmToWgs84(xy[0], xy[1])), m: p, c, t });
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

/* ---------- known buildings that one outline cannot show ---------- */
// Ulrika kyrka is a cross: every roof of that outline is a flat table. Two gabled houses that cross give the real cross roof
// (the walls inside each other are not visible). Outlines: from Lantmäteriet's own polygon, height measured (NMD): 12 m.
const SHAPES = [{ name: "Ulrika kyrka", c: "s", at: [15.18817, 60.15327], h: 12, r: 1, rings: [
  [[15.188082, 60.153381], [15.188099, 60.153148], [15.188264, 60.15315], [15.188247, 60.153384]],
  [[15.187933, 60.153305], [15.187941, 60.153221], [15.188403, 60.153228], [15.188398, 60.153311]]] }];

/* ---------- build the LM house list (filter, height, merge to solids, roof) ---------- */
// raw.points = hojd points of the file, pts = measured heights ([[e, n, h]…] from --points), test = roofTester() or null
export function lmHouses(raw, minM2, pts, test) {
  const parts = [];
  for (const h of raw.houses) {
    const m2 = area(h.ring, h.ring[0][1]);
    if (m2 < minM2 || m2 > 200000) continue;   // smaller than a tool box: not a house
    parts.push({ ring: h.ring, rings: h.m, c: h.c, t: h.t, m2, bb: boxOf(h.ring), hojd: 0, mh: 0 });
  }
  const g = gridOf(parts), put = (p, h, k) => { if (h > 2 && h < 300) for (const q of near(g, p)) if (inside(p, q.ring)) q[k] = Math.max(q[k], h); };
  for (const pt of raw.points) put(pt.p, pt.h, "hojd");
  for (const q of pts || []) put(sweref99tmToWgs84(q[0], q[1]), q[2], "mh");
  for (const h of parts) h.h = h.hojd || h.mh || heightOf({ building: h.t }, h.m2);
  const { solids, stat } = mergeParts(parts), out = [], cells = new Map(), CELL = 60;
  for (const s of solids) { const b = s.bb = boxOf(s.g.outer); for (let x = Math.floor(b[0] / CELL); x <= Math.floor(b[2] / CELL); x++) for (let y = Math.floor(b[1] / CELL); y <= Math.floor(b[3] / CELL); y++) (cells.get(x + "_" + y) || cells.set(x + "_" + y, []).get(x + "_" + y)).push(s); }
  const others = (s) => { const b = s.bb, o = new Set(); for (let x = Math.floor((b[0] - 4) / CELL); x <= Math.floor((b[2] + 4) / CELL); x++) for (let y = Math.floor((b[1] - 4) / CELL); y <= Math.floor((b[3] + 4) / CELL); y++) for (const q of cells.get(x + "_" + y) || []) if (q !== s && q.bb[0] < b[2] + 4 && q.bb[2] > b[0] - 4 && q.bb[1] < b[3] + 4 && q.bb[3] > b[1] - 4) o.add(q); return [...o]; };
  for (const s of solids) {
    const wgs = (r) => { const q = r.map((p) => r6(sweref99tmToWgs84(p[0], p[1]))); q.push(q[0]); return q; };
    const h = Math.max(2, Math.round(s.h * 2) / 2), make = (ring, holes) => ({ ring, holes, c: s.c, t: s.t, m2: area(ring, ring[0][1]), bb: boxOf(ring), cc: centre(ring), h, n: s.n });
    const roof = (o) => { const want = roofOf(o); return !test ? want : test(o, want) ? want : want !== 3 && test(o, 3) ? 3 : 0; };
    // a courtyard: one ring with a thin cut to the street, if the generator can make that house (flat roof); else a plain block with its hole
    const one = (g) => { const o = make(wgs(g.outer), g.holes.map(wgs)); if (!o.holes.length) { o.r = roof(o); return o; } const c = openHoles(g), q = c && make(wgs(c), []); if (q) { q.r = test && !test(q, 3) ? 0 : 3; if (q.r) { stat.opened = (stat.opened || 0) + 1; return q; } } o.r = 0; return o; };
    let o = one(s.g);
    // the generator gives up on a few crooked outlines: the same house with a little simpler outline (at most 1 m) is better than no roof
    for (const tol of [0.4, 0.7, 1]) { if (o.r || o.holes.length || !inOneTile(o.ring)) break; const g = { outer: simplifyRing(s.g.outer, tol), holes: [] }, q = one(g); if (q.r && Math.abs(q.m2 - o.m2) < 0.06 * o.m2) { o = q; stat.simpler = (stat.simpler || 0) + 1; } }
    const shape = SHAPES.find((x) => x.c === s.c && inRing(x.at, o.ring.slice(0, -1)));
    if (shape) { for (const r of shape.rings) out.push({ ...make([...r, r[0]], []), h: shape.h, r: shape.r }); stat.shapes = (stat.shapes || 0) + 1; continue; }
    // a pitched roof that the generator turns into a flat table: try a cleaner outline (not where an other house stands close)
    if ((o.r === 1 || o.r === 2) && o.m2 >= 60 && test && test.table && test.table(o, o.r) > 0.25) {
      stat.tables = (stat.tables || 0) + 1; const near = others(s);
      if (near.every((x) => ringGap(s.g.outer, x.g.outer) > 0.5)) for (const r of cleaner(s.g.outer)) {
        const q = one({ outer: r, holes: [] }); if (!(q.r === 1 || q.r === 2) || test.table(q, q.r) > 0.25 || !near.every((x) => ringGap(r, x.g.outer) >= 0.3)) continue;
        o = q; stat.cleaned = (stat.cleaned || 0) + 1; break;
      }
    }
    if (!o.r && !inOneTile(o.ring)) {   // over a tile edge: cut it there, flat roofs, wall to wall
      const p = cutByTiles(o.ring, o.holes).map((c) => { const q = make(c.outer, c.holes); q.r = !c.holes.length && (!test || test(q, 3)) ? 3 : 0; return q; });
      if (p.length > 1 && p.every((q) => q.r)) { stat.cut = (stat.cut || 0) + 1; out.push(...p); continue; }
    }
    out.push(o);
  }
  return { houses: out, stat: Object.assign(stat, { withHojd: parts.filter((p) => p.hojd).length, withPoint: parts.filter((p) => !p.hojd && p.mh).length, kept: parts.length, plain: out.filter((o) => !o.r).length }) };
}
const overlaps = (g, ring) => { const c = centre(ring); return near(g, c).some((h) => inside(c, h.ring)) || gridHit(g, ring); };
function gridHit(g, ring) {   // an LM centre inside the old house
  const bb = boxOf(ring), seen = new Set();
  for (let y = Math.floor(bb[1] / G); y <= Math.floor(bb[3] / G); y++) for (let x = Math.floor(bb[0] / (G * 2)); x <= Math.floor(bb[2] / (G * 2)); x++) {
    for (const h of g.get(y + "_" + x) || []) { if (seen.has(h)) continue; seen.add(h); if (inside(h.cc, ring)) return true; }
  }
  return false;
}

/* ---------- two SEPARATE sets in docs/buildings3d (licences: OSM/Microsoft = ODbL, Lantmäteriet = CC BY 4.0) ----------
   OSM/Microsoft: index.json + <ty>_<tx>.json (filtered here: houses under an LM house are dropped; never LM data in it).
   Lantmäteriet:  lm-index.json + lm-<ty>_<tx>.json (only LM houses). index.json gets lmix = "lm-index.json" (a pointer).
   js/map3d.js loads both and feeds one GL source at run time. The files on disk are never merged. */
export const LM_PRE = "lm-";
async function readSet(out, pre) {
  let ix = null; try { ix = JSON.parse(await readFile(join(out, (pre ? pre : "") + "index.json"), "utf8")); } catch {}
  const tiles = {}, re = new RegExp("^" + pre + "(-?\\d+_-?\\d+)\\.json$");
  let files = []; try { files = await readdir(out); } catch {}
  for (const f of files) {
    const m = re.exec(f); if (!m || (ix && ix.t && !ix.t[m[1]])) continue;   // a stale file that no index lists stays out
    try { tiles[m[1]] = JSON.parse(await readFile(join(out, f), "utf8")).features || []; } catch {}
  }
  return { ix, tiles };
}
// OSM/Microsoft set: where Lantmäteriet has houses (one within about 160 m) its set is the whole truth, so ours steps aside there:
// what is left of it in such a place is an old or wrong outline that leans on a real house (owner 31 Dec 2026: "there is some
// overlap with the old ones"; 885 of 3 033 touched an LM house on 1 Jan 2027). Returns only the tiles that changed.
const CO = [0.0015, 0.003], cov = (p) => [Math.floor(p[1] / CO[0]), Math.floor(p[0] / CO[1])];
export function filterBase(base, lm) {
  const g = gridOf(lm), has = new Set(lm.map((h) => cov(h.cc).join("_"))), changed = {}, stat = { kept: 0, dropped: 0 };
  const known = (p) => { const [y, x] = cov(p); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (has.has((y + a) + "_" + (x + b))) return true; return false; };
  for (const k of Object.keys(base)) {
    const keep = base[k].filter((f) => { const r = f && f.geometry && f.geometry.coordinates && f.geometry.coordinates[0]; return !(r && (known(centre(r)) || overlaps(g, r))); });
    stat.kept += keep.length; stat.dropped += base[k].length - keep.length;
    if (keep.length !== base[k].length) changed[k] = keep;
  }
  return { changed, stat };
}
// LM set: old LM houses inside the new data box are replaced; old LM houses outside it (another kommun) stay.
export function lmTiles(oldLm, lm, box) {
  const tiles = {}, stat = { replaced: 0, keptOld: 0 };
  const inBox = (p) => p[1] >= box[0] && p[1] <= box[2] && p[0] >= box[1] && p[0] <= box[3];
  for (const k of Object.keys(oldLm)) for (const f of oldLm[k]) {
    const r = f && f.geometry && f.geometry.coordinates && f.geometry.coordinates[0]; if (!r) continue;
    if (inBox(r[0])) { stat.replaced++; continue; }
    stat.keptOld++; (tiles[k] || (tiles[k] = [])).push(f);
  }
  for (const h of lm) {
    const k = Math.floor(h.ring[0][1] / D[0]) + "_" + Math.floor(h.ring[0][0] / D[1]), p = { h: h.h, c: h.c }; if (h.r) p.r = h.r;
    (tiles[k] || (tiles[k] = [])).push({ type: "Feature", properties: p, geometry: { type: "Polygon", coordinates: [h.ring].concat(h.holes) } });
  }
  return { tiles, stat };
}
const fcText = (feats) => JSON.stringify({ type: "FeatureCollection", features: feats });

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
  const file = argv.find((a, i) => !a.startsWith("--") && !(i > 0 && /^--(kommun|out|min-m2|points|wasm)$/.test(argv[i - 1])));
  if (!file) { console.error("usage: node scripts/lm-buildings.mjs <file.gpkg> [--kommun 2085] [--out docs/buildings3d] [--min-m2 5] [--points heights.json] [--wasm building_gen.wasm] [--dry]"); return 1; }
  const out = resolve(String(opt("--out") || resolve(here, "../docs/buildings3d"))), kommun = String(opt("--kommun") || ""), minM2 = +(opt("--min-m2") || 5);
  const raw = await readLm(file);
  const pf = opt("--points"), pts = pf ? JSON.parse(await readFile(resolve(String(pf)), "utf8")) : null, wf = opt("--wasm");
  const { houses: lm, stat } = lmHouses(raw, minM2, pts, await roofTester(wf ? resolve(String(wf)) : null, raw.houses.length ? raw.houses[0].ring[0][1] : 60));
  if (!lm.length) throw new Error("no usable houses in layer " + raw.layer);
  checkKommun(lm, kommun);
  const box = dataBox(lm);
  console.log(`Lantmäteriet: ${raw.houses.length} polygons in "${raw.layer}", ${stat.kept} kept (>= ${minM2} m2), ${raw.points.length} hojd points, ${stat.withHojd} houses got a hojd height, ${stat.withPoint} a measured height (--points)`);
  console.log(`Solids: ${stat.kept} parts -> ${lm.length} solids (${stat.merged} parts joined, ${stat.stepped} solids stand against one of an other height); ${stat.opened || 0} with a courtyard as one ring, ${stat.cut || 0} cut at a tile edge, ${stat.simpler || 0} with a simpler outline, ${stat.cleaned || 0} of ${stat.tables || 0} flat tables became real pitched roofs, ${stat.shapes || 0} shape(s) by hand; ${stat.plain} stay plain blocks (no roof)${wf ? "" : " - NOT tested with the roof generator, give --wasm"}`);
  const dry = !!opt("--dry"), put = (f, txt) => (dry ? null : writeFile(join(out, f), txt));
  if (!dry) await mkdir(out, { recursive: true });
  const base = await readSet(out, ""), old = await readSet(out, LM_PRE);
  const fb = filterBase(base.tiles, lm), lt = lmTiles(old.tiles, lm, box);
  console.log(`OSM/Microsoft set: ${fb.stat.kept} kept, ${fb.stat.dropped} dropped (Lantmäteriet knows that place); LM set: ${lt.stat.replaced} old LM replaced, ${lt.stat.keptOld} old LM outside the box kept`);
  // 1. OSM/Microsoft set (its own files, its own index, the OSM credit in js/barlit.js)
  const bix = Object.assign({ v: 1, d: D, n: 0, towns: {}, t: {} }, base.ix || {});
  bix.t = Object.assign({}, bix.t);
  const stale = [];
  for (const k of Object.keys(fb.changed).sort()) {
    const f = fb.changed[k];
    if (f.length) { bix.t[k] = f.length; await put(k + ".json", fcText(f)); } else { delete bix.t[k]; stale.push(k + ".json"); }
  }
  bix.n = Object.values(bix.t).reduce((a, b) => a + b, 0); bix.lmix = LM_PRE + "index.json";
  await put("index.json", JSON.stringify(bix));
  // 2. Lantmäteriet set (its own files, its own index with the lm flag = the CC BY credit in js/map3d.js)
  const lix = Object.assign({ v: 1, towns: {} }, old.ix || {}, { d: D, t: {} });
  lix.towns = Object.assign({}, lix.towns, { ["kommun-" + (kommun || "x")]: box });
  let bytes = 0, big = ["", 0];
  for (const k of Object.keys(lt.tiles).sort()) {
    const txt = fcText(lt.tiles[k]);
    bytes += txt.length; lix.t[k] = lt.tiles[k].length; if (txt.length > big[1]) big = [k, txt.length];
    await put(LM_PRE + k + ".json", txt);
  }
  for (const k of Object.keys(old.tiles)) if (!lix.t[k]) stale.push(LM_PRE + k + ".json");
  lix.n = Object.values(lix.t).reduce((a, b) => a + b, 0); lix.at = new Date().toISOString().slice(0, 10);
  lix.lm = { at: lix.at, kommun: kommun || null, n: lm.length, src: "Byggnad Nedladdning, vektor (Lantmäteriet), bearbetad, CC BY 4.0" };
  await put(LM_PRE + "index.json", JSON.stringify(lix));
  // budget: today's biggest tile is 485 KB (1.8 MB total). Pages sends JSON gzipped (about 1/4). Up to 1 MB a tile is OK.
  const MB = bytes / 1048576, warn = MB > 12 || big[1] > 1024 * 1024 ? "  WARN: over budget (12 MB total / 1 MB per tile): try --min-m2 20" : "";
  if (stale.length) console.log(`${stale.length} old tile file(s) are now empty and not in an index (remove with git rm): ${stale.join(" ")}`);
  console.log(`buildings3d: OSM/Microsoft ${bix.n} houses in ${Object.keys(bix.t).length} tiles; Lantmäteriet ${lix.n} houses in ${Object.keys(lix.t).length} lm- tiles, ${MB.toFixed(2)} MB, biggest tile lm-${big[0]} ${(big[1] / 1024).toFixed(0)} KB, box ${box.join(",")}${dry ? " (dry run, nothing written)" : " -> " + out}${warn}`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error("lm-buildings: " + e.message); process.exit(1); });
}
