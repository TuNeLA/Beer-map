#!/usr/bin/env node
// PintsNow: the real trees of a town -> small tiles in docs/trees/ for js/trees3d.js. Step 2 of 2 (step 1: scripts/trees-tops.py,
// which also names the two open sources: Boverket tree cover 1 m, free to use, and NMD2023 Naturvårdsverket, CC0).
//
// Usage: node scripts/trees.mjs <trees.json> --town ludvika [--houses docs/buildings3d] [--out docs/trees] [--dry]
//   trees.json = { trees: [[lng, lat, height_m, kind, crown_m?], ...] }, kind: s spruce, p pine, b birch, l other leaf tree.
//   A town is one box. Running it again for the same town replaces its tiles, other towns stay.
// Rules here: no tree on a house or closer than 1.5 m to one (our own house tiles, so it fits what the map draws). Crown = the measured
//   radius, but between the shares of the height in SLIM (a crown that is pressed between others is drawn a little wider, or the tree
//   reads as a pole) and FAT (two low trees that grew together are not one green hill), and it never goes into a wall: radius <= the
//   distance to the nearest house + 0.4 m.
// Tile = 0.01 x 0.02 degrees (about 1.1 x 1.1 km), file docs/trees/<ty>_<tx>.bin, little endian, 4 bytes for each tree:
//   bits 0-10 x (0-2047, west to east) · 11-21 y (south to north) · 22-27 height (3 m + 0.55 m x n) · 28-29 kind (0 spruce, 1 pine,
//   2 birch, 3 leaf) · 30-31 crown (index in CROWN). No ids, no dates, nothing else. index.json: { v, d, crown, towns, t: { tile: count }, src }.
import { readFile, writeFile, mkdir, readdir, unlink } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve, join } from "node:path";

export const D = [0.01, 0.02], CROWN = [1.5, 2.4, 3.5, 5], KINDS = "spbl", H0 = 3, HS = 0.55, CLEAR = 1.5;
const SLIM = { s: 0.13, p: 0.15, b: 0.16, l: 0.2 }, FAT = { s: 0.3, p: 0.36, b: 0.42, l: 0.55 };
const KY = 110540, kxOf = (lat) => 111320 * Math.cos((lat * Math.PI) / 180);

export function pack(t, lim = 99) {   // [lng, lat, h, kind, crown] -> { key, v }; lim = the widest crown that has room here
  const ty = Math.floor(t[1] / D[0] + 1e-9), tx = Math.floor(t[0] / D[1] + 1e-9), q = (v, d, i) => Math.max(0, Math.min(2047, Math.floor((v / d - i) * 2048)));
  const h = Math.max(0, Math.min(63, Math.round((t[2] - H0) / HS))), k = Math.max(0, KINDS.indexOf(t[3]));
  let c = 0; CROWN.forEach((r, i) => { if (t[4] >= (i ? (r + CROWN[i - 1]) / 2 : 0)) c = i; }); while (c && CROWN[c] > lim) c--;
  return { key: ty + "_" + tx, v: (q(t[0], D[1], tx) | (q(t[1], D[0], ty) << 11) | (h << 22) | (k << 28) | (c << 30)) >>> 0 };
}
export function unpack(key, v) {
  const [ty, tx] = key.split("_").map(Number);
  return [(tx + ((v & 2047) + 0.5) / 2048) * D[1], (ty + (((v >>> 11) & 2047) + 0.5) / 2048) * D[0], H0 + ((v >>> 22) & 63) * HS, KINDS[(v >>> 28) & 3], CROWN[v >>> 30]];
}

// distance to the nearest house wall (0 = inside), looked up in a grid of about 30 m cells; max = how far to look
export function houseGrid(rings, max = 6) {
  const S = [0.0003, 0.0006], g = new Map();
  rings.forEach((r) => {
    let a = [180, 90, -180, -90]; r.forEach((p) => { a = [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])]; });
    const px = max / kxOf(a[1]), py = max / KY;
    for (let y = Math.floor((a[1] - py) / S[0]); y <= Math.floor((a[3] + py) / S[0]); y++) for (let x = Math.floor((a[0] - px) / S[1]); x <= Math.floor((a[2] + px) / S[1]); x++) { const k = y + "_" + x; (g.get(k) || g.set(k, []).get(k)).push(r); }
  });
  return (p) => {
    let best = max; const kx = kxOf(p[1]);
    for (const r of g.get(Math.floor(p[1] / S[0]) + "_" + Math.floor(p[0] / S[1])) || []) {
      let inside = false;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside;
        const ax = (r[j][0] - p[0]) * kx, ay = (r[j][1] - p[1]) * KY, dx = (r[i][0] - r[j][0]) * kx, dy = (r[i][1] - r[j][1]) * KY, l = dx * dx + dy * dy, u = l ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0;
        best = Math.min(best, Math.hypot(ax + u * dx, ay + u * dy));
      }
      if (inside) return 0;
    }
    return best;
  };
}
export function build(trees, dist) {   // -> { tiles: { key: [v, ...] }, dropped }
  const tiles = {}; let dropped = 0;
  trees.forEach((t) => {
    const d = dist ? dist(t) : 99; if (d < CLEAR || !(t[2] >= 3)) { dropped++; return; }
    const o = pack([t[0], t[1], t[2], t[3], Math.max(Math.min(t[4] || 0, t[2] * (FAT[t[3]] || 0.4)), t[2] * (SLIM[t[3]] || 0.15))], d + 0.4); (tiles[o.key] || (tiles[o.key] = [])).push(o.v);
  });
  return { tiles, dropped };
}
async function main() {
  const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf("--" + k); return i < 0 ? d : a[i + 1]; }, root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const file = a[0], town = opt("town", ""), out = resolve(root, opt("out", "docs/trees")), hdir = resolve(root, opt("houses", "docs/buildings3d"));
  if (!file || !/^[a-z0-9-]+$/.test(town)) { console.error("usage: node scripts/trees.mjs <trees.json> --town <name>"); process.exit(2); }
  const src = JSON.parse(await readFile(file, "utf8")).trees, box = [180, 90, -180, -90];
  src.forEach((t) => { box[0] = Math.min(box[0], t[0]); box[1] = Math.min(box[1], t[1]); box[2] = Math.max(box[2], t[0]); box[3] = Math.max(box[3], t[1]); });
  const rings = [];
  for (const f of await readdir(hdir)) { const m = /^(?:lm-)?(\d+)_(-?\d+)\.json$/.exec(f); if (!m) continue; const y = m[1] * 0.02, x = m[2] * 0.04; if (y > box[3] || y + 0.02 < box[1] || x > box[2] || x + 0.04 < box[0]) continue; JSON.parse(await readFile(join(hdir, f), "utf8")).features.forEach((q) => rings.push(q.geometry.coordinates[0])); }
  const { tiles, dropped } = build(src, houseGrid(rings)), keys = Object.keys(tiles).sort(); let n = 0, bytes = 0, biggest = 0;
  const ixf = join(out, "index.json"), ix = existsSync(ixf) ? JSON.parse(await readFile(ixf, "utf8")) : { v: 1, d: D, crown: CROWN, towns: {}, t: {} };
  const old = ix.towns[town] ? ix.towns[town].tiles || [] : [];
  const clash = keys.find((k) => Object.entries(ix.towns).some(([t, o]) => t !== town && (o.tiles || []).includes(k)));
  if (clash) { console.error(`tile ${clash} belongs to another town already: put both towns in one list`); process.exit(1); }
  if (!a.includes("--dry")) { await mkdir(out, { recursive: true }); for (const k of old) if (!tiles[k]) { await unlink(join(out, k + ".bin")).catch(() => {}); delete ix.t[k]; } }
  for (const k of keys) { const b = Buffer.alloc(tiles[k].length * 4); tiles[k].forEach((v, i) => b.writeUInt32LE(v, i * 4)); n += tiles[k].length; bytes += b.length; biggest = Math.max(biggest, b.length); ix.t[k] = tiles[k].length; if (!a.includes("--dry")) await writeFile(join(out, k + ".bin"), b); }
  ix.towns[town] = { box: box.map((v) => +v.toFixed(4)), n, tiles: keys }; ix.src = "Boverket (trädtäckning), Naturvårdsverket NMD2023 (CC0)";
  if (!a.includes("--dry")) await writeFile(ixf, JSON.stringify(ix));
  console.log(`${town}: ${src.length} trees in, ${dropped} on or at a house left out, ${n} in ${keys.length} tiles, ${Math.round(bytes / 1024)} KB, biggest ${Math.round(biggest / 1024)} KB, ${rings.length} houses`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
