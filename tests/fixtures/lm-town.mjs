// A made-up town for the tests of the Sweden converter: a zip with a GeoPackage like Lantmäteriet's, and a small laser file (.pnl) with points on
// roofs that we know. No real data. The large version (with a real LAZ file) is scripts/lm-madeup.py.
import { deflateSync, deflateRawSync, crc32 } from "node:zlib";
import { readFileSync, writeFileSync, rmSync } from "node:fs";

export const N = 6667500, E = 510000;
export const rnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
export const ring = (h) => { const c = Math.cos(h.a), s = Math.sin(h.a); return [[-h.l / 2, -h.w / 2], [h.l / 2, -h.w / 2], [h.l / 2, h.w / 2], [-h.l / 2, h.w / 2]].map(([u, v]) => [E + h.x + u * c - v * s, N + h.y + u * s + v * c]); };
const gnd = (x, y) => 150 + 0.01 * x + 0.004 * y;
// roofs: the height above the ground at (u, v) from the middle. l = length along u, w = width, e = walls, t = ridge
const ROOF = { flat: (h) => h.e, gable: (h, u, v) => h.t - (Math.abs(v) / (h.w / 2)) * (h.t - h.e), hip: (h, u, v) => h.t - Math.max(Math.abs(v) / (h.w / 2), (Math.abs(u) - (h.l - h.w) / 2) / (h.w / 2)) * (h.t - h.e), shed: (h, u, v) => h.e + (v / h.w + 0.5) * (h.t - h.e), two: (h, u) => (u < 0 ? h.e : h.t),
  tower: (h, u, v) => (Math.abs(u + h.l / 2 - 4) < 3.6 && Math.abs(v) < 3.6 ? 34 - (Math.max(Math.abs(u + h.l / 2 - 4), Math.abs(v)) / 3.6) * 12 : ROOF.gable(h, u, v)) };

// points -> the .pnl of scripts/lm-laser.py. per = points for a square metre; trees: [{ x, y, r, h }]
export function pnl(houses, { per = 2.4, seed = 3, trees = [] } = {}) {
  const R = rnd(seed), P = [], ng = 500, nc = 125, G = new Uint16Array(ng * ng), z0 = 150; for (let j = 0; j < ng; j++) for (let i = 0; i < ng; i++) G[j * ng + i] = Math.round((gnd(i * 5 + 2.5, j * 5 + 2.5) - z0) * 100);
  for (const h of houses) { if (h.new) continue; const n = Math.round((h.l + 0.6) * (h.w + 0.6) * per), c = Math.cos(h.a), s = Math.sin(h.a), g0 = gnd(h.x, h.y); for (let i = 0; i < n; i++) { const u = (R() - 0.5) * (h.l + 0.6), v = (R() - 0.5) * (h.w + 0.6), x = h.x + u * c - v * s, y = h.y + u * s + v * c, z = g0 + ROOF[h.roof](h, u, v) + (R() - 0.5) * 0.15, t = trees.find((q) => Math.hypot(q.x - x, q.y - y) < q.r); if (t && R() < 0.75) { P.push([x, y, gnd(x, y) + t.h - R() * 4, R() < 0.3 ? 1 : 2]); P.push([x, y, z, 3]); } else P.push([x, y, z, 1]); } }
  const cell = (p) => Math.floor(p[1] / 20) * nc + Math.floor(p[0] / 20); P.sort((a, b) => cell(a) - cell(b)); const n = P.length, cnt = Buffer.alloc(nc * nc * 4), X = Buffer.alloc(n), Y = Buffer.alloc(n), lo = Buffer.alloc(n), hi = Buffer.alloc(n), F = Buffer.alloc(n);
  P.forEach((p, i) => { const k = cell(p); cnt.writeUInt32LE(cnt.readUInt32LE(k * 4) + 1, k * 4); X[i] = Math.floor((p[0] % 20) / 0.08); Y[i] = Math.floor((p[1] % 20) / 0.08); const g = z0 + G[Math.floor(p[1] / 5) * ng + Math.floor(p[0] / 5)] / 100, q = Math.round((p[2] - g + 3) / 0.05); lo[i] = q & 255; hi[i] = q >> 8; F[i] = p[3]; });
  const B = [cnt, X, Y, lo, hi, F, Buffer.from(G.buffer)].map((b) => deflateSync(b)), head = Buffer.from(JSON.stringify({ v: 1, tile: [N, E], size: 2500, cell: 20, qx: 0.08, qz: 0.05, zoff: 3, gc: 5, z0, n, kn: ["9999"], len: B.map((b) => b.length) })), pre = Buffer.alloc(8); pre.write("PNL1", 0, "latin1"); pre.writeUInt32LE(head.length, 4); return Buffer.concat([pre, head, ...B]);
}
export async function gpkgZip(file, houses) {   // houses: { ..., typ, use, parts: [ring] (default: one) }
  const warn = process.emitWarning; process.emitWarning = (w, ...a) => (/SQLite/.test(String(w)) ? undefined : warn.call(process, w, ...a)); const { DatabaseSync } = await import("node:sqlite"); process.emitWarning = warn; const tmp = file + ".gpkg", db = new DatabaseSync(tmp);
  db.exec(`PRAGMA application_id = 1196444487; CREATE TABLE gpkg_spatial_ref_sys (srs_name TEXT, srs_id INTEGER PRIMARY KEY, organization TEXT, organization_coordsys_id INTEGER, definition TEXT, description TEXT);
    INSERT INTO gpkg_spatial_ref_sys VALUES ('SWEREF99 TM', 3006, 'EPSG', 3006, 'x', NULL); CREATE TABLE gpkg_geometry_columns (table_name TEXT, column_name TEXT, geometry_type_name TEXT, srs_id INTEGER, z TINYINT, m TINYINT); INSERT INTO gpkg_geometry_columns VALUES ('byggnad', 'geometri', 'POLYGON', 3006, 0, 0);
    CREATE TABLE byggnad (fid INTEGER PRIMARY KEY, geometri BLOB, objektidentitet TEXT, objekttypnr INTEGER, objekttyp TEXT, byggnadsnamn1 TEXT, andamal1 TEXT);`);
  const ins = db.prepare("INSERT INTO byggnad (geometri, objektidentitet, objekttypnr, objekttyp, byggnadsnamn1, andamal1) VALUES (?, ?, ?, ?, ?, ?)");
  for (const h of houses) for (const r0 of h.parts || [ring(h)]) { const r = [...r0, r0[0]], b = Buffer.alloc(8 + 9 + 4 + r.length * 16); b.write("GP", 0, "latin1"); b[3] = 1; b.writeInt32LE(3006, 4); b[8] = 1; b.writeUInt32LE(3, 9); b.writeUInt32LE(1, 13); b.writeUInt32LE(r.length, 17); r.forEach((p, i) => { b.writeDoubleLE(p[0], 21 + i * 16); b.writeDoubleLE(p[1], 29 + i * 16); }); ins.run(b, "SECRET-ID-77", 0, h.typ || "Bostad", "SECRET NAME", (h.typ || "Bostad") + ";" + (h.use || "Småhus friliggande")); }
  db.close(); const raw = readFileSync(tmp), c = deflateRawSync(raw), name = Buffer.from("byggnad.gpkg"), L = Buffer.alloc(30), D = Buffer.alloc(46), Z = Buffer.alloc(22); rmSync(tmp);
  L.writeUInt32LE(0x04034b50, 0); L.writeUInt16LE(20, 4); L.writeUInt16LE(8, 8); L.writeUInt32LE(crc32(raw), 14); L.writeUInt32LE(c.length, 18); L.writeUInt32LE(raw.length, 22); L.writeUInt16LE(name.length, 26); D.writeUInt32LE(0x02014b50, 0); D.writeUInt16LE(20, 6); D.writeUInt16LE(8, 10); D.writeUInt32LE(crc32(raw), 16); D.writeUInt32LE(c.length, 20); D.writeUInt32LE(raw.length, 24); D.writeUInt16LE(name.length, 28);
  Z.writeUInt32LE(0x06054b50, 0); Z.writeUInt16LE(1, 8); Z.writeUInt16LE(1, 10); Z.writeUInt32LE(46 + name.length, 12); Z.writeUInt32LE(30 + name.length + c.length, 16); writeFileSync(file, Buffer.concat([L, name, c, D, name, Z]));
}
