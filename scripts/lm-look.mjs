#!/usr/bin/env node
// PintsNow: a picture of the houses without a browser and without packages (also for the owner's computer: the laser points must not leave it, a
// picture of them may). The same triangles as in the app (docs/js/housemesh.js), a simple sun, a z-buffer, PNG.
//   node scripts/lm-look.mjs --tiles DIR --at 60.15,15.187 --out a.png [--size 1200x800] [--mpp 0.4] [--pitch 55] [--bearing 0] [--radius 700] [--night]
//   --old DIR      the GeoJSON tiles of docs/buildings3d in place of --tiles, with the fixed 3.5 m roof that Mapbox's layer makes
//   --pts DIR      the laser points (.pnl files) as grey dots in place of houses;  --with = houses AND dots (red = more than 1 m from the drawn roof)
import { readFile, readdir, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";
import vm from "node:vm";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { frame, KY } from "./lm-tile.mjs";
import { sweref99tmToWgs84 } from "./lm-buildings.mjs";

const here = dirname(fileURLToPath(import.meta.url)), RAD = Math.PI / 180, CIRC = 40075016.69;
export function appFile(name) { const f = [join(here, "../docs/js", name), join(here, name)].find(existsSync), w = { console, localStorage: { getItem: () => null }, performance, document: { addEventListener() {} }, setTimeout, clearTimeout }; w.window = w; w.self = w; vm.runInContext(readFileSync(f, "utf8"), vm.createContext(w)); return w; }
const MX = (l) => l / 360 + 0.5, MY = (l) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (l * RAD) / 2)) / (2 * Math.PI);

/* ---------- camera + z-buffer ---------- */
export class View {
  constructor(o) {
    Object.assign(this, { w: 1200, h: 800, mpp: 0.4, pitch: 55, bearing: 0, night: false }, o); const s = (this.ss = 2), W = this.w * s, H = this.h * s; this.W = W; this.H = H; this.z = new Float32Array(W * H).fill(-1e9); this.c = new Uint8Array(W * H * 3); const g = this.night ? [30, 34, 54] : [196, 204, 196]; for (let i = 0; i < W * H; i++) this.c.set(g, i * 3);
    this.C = CIRC * Math.cos(this.lat * RAD); this.X = MX(this.lng); this.Y = MY(this.lat); this.f = (1.5 * H * this.mpp) / s; const p = this.pitch * RAD, b = this.bearing * RAD; this.R = [Math.cos(b), -Math.sin(b)]; this.U = [Math.sin(b), Math.cos(b)]; this.cp = Math.cos(p); this.sp = Math.sin(p); this.sun = [Math.sin(222 * RAD) * Math.sin(42 * RAD), Math.cos(222 * RAD) * Math.sin(42 * RAD), Math.cos(42 * RAD)];
  }
  ll(lng, lat) { return [(MX(lng) - this.X) * this.C, -(MY(lat) - this.Y) * this.C]; }
  to(x, y, z) { const r = x * this.R[0] + y * this.R[1], u = x * this.U[0] + y * this.U[1], sy = u * this.cp + z * this.sp, d = z * this.cp - u * this.sp, k = this.f / Math.max(5, this.f - d) / (this.mpp / this.ss); return [this.W / 2 + r * k, this.H / 2 - sy * k, d]; }   // d = nearer to the eye
  tri(a, b, c, col) {
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(this.W - 1, Math.ceil(Math.max(a[0], b[0], c[0]))), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(this.H - 1, Math.ceil(Math.max(a[1], b[1], c[1]))), D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (!D) return;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + 0.5, py = y + 0.5, u = ((b[0] - px) * (c[1] - py) - (c[0] - px) * (b[1] - py)) / D, v = ((c[0] - px) * (a[1] - py) - (a[0] - px) * (c[1] - py)) / D, w = 1 - u - v; if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue; const z = u * a[2] + v * b[2] + w * c[2], i = y * this.W + x; if (z <= this.z[i]) continue; const q = col(u, v, w); if (!q) continue; this.z[i] = z; this.c[i * 3] = q[0]; this.c[i * 3 + 1] = q[1]; this.c[i * 3 + 2] = q[2]; }
  }
  mesh(m) {
    const I = new Int16Array(m.buf), N = new Int8Array(m.buf), U = new Uint16Array(m.buf), B = new Uint8Array(m.buf), at = (i) => this.to(I[i * 12] / 16, I[i * 12 + 1] / 16, I[i * 12 + 2] / 16);
    for (let i = 0; i < m.n; i += 3) {
      const b = i * 24, n = [N[b + 8] / 127, N[b + 9] / 127, N[b + 10] / 127], part = I[i * 12 + 3], l = Math.max(0, n[0] * this.sun[0] + n[1] * this.sun[1] + n[2] * this.sun[2]), k = this.night ? 0.3 + 0.35 * l : 0.58 + 0.5 * l, sh = [0, 1, 2].map((j) => B[(i + j) * 24 + 19] / 255), col = [B[b + 16], B[b + 17], B[b + 18]], uv = [0, 1, 2].map((j) => [U[(i + j) * 12 + 6] / 256, U[(i + j) * 12 + 7] / 256]), seed = B[b + 20], lit = B[b + 21] / 255;
      this.tri(at(i), at(i + 1), at(i + 2), (u, v, w) => { let s = (u * sh[0] + v * sh[1] + w * sh[2]) * k, c = col; if (part === 0) { const x = u * uv[0][0] + v * uv[1][0] + w * uv[2][0], y = u * uv[0][1] + v * uv[1][1] + w * uv[2][1], fx = x - Math.floor(x), fy = y - Math.floor(y); if (fx > 0.31 && fx < 0.69 && fy > 0.34 && fy < 0.8) { const r = Math.abs(Math.sin(Math.floor(x) * 12.9 + Math.floor(y) * 78.2 + seed) * 43758.5) % 1; if (this.night && r < lit) { c = [255, 206, 130]; s = 1; } else { c = this.night ? [70, 80, 110] : [70, 82, 104]; s = this.night ? 0.8 : 1; } } } return c.map((q) => Math.min(255, q * s)); });
    }
  }
  dot(x, y, z, c, r = 1) { const p = this.to(x, y, z), X = Math.round(p[0]), Y = Math.round(p[1]); for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const a = X + i, b = Y + j; if (a < 0 || b < 0 || a >= this.W || b >= this.H) continue; const k = b * this.W + a; if (p[2] + 0.35 <= this.z[k]) continue; this.z[k] = p[2] + 0.35; this.c.set(c, k * 3); } }
  png() {
    const { w, h, W, c } = this, o = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) o[y * (w * 3 + 1) + 1 + x * 3 + k] = (c[(y * 2 * W + x * 2) * 3 + k] + c[(y * 2 * W + x * 2 + 1) * 3 + k] + c[((y * 2 + 1) * W + x * 2) * 3 + k] + c[((y * 2 + 1) * W + x * 2 + 1) * 3 + k]) / 4;
    const ch = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, "latin1"); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; }, I = Buffer.alloc(13); I.writeUInt32BE(w, 0); I.writeUInt32BE(h, 4); I[8] = 8; I[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch("IHDR", I), ch("IDAT", deflateSync(o)), ch("IEND", Buffer.alloc(0))]);
  }
}
// a quiet colour for each house, always the same one (only for these pictures; the app has its own in js/houses3d.js)
export function skin(f) { const own = f.x && f.x.of ? f.x.of : f, p = own.geometry.coordinates[0][0], x = Math.abs(Math.sin(p[0] * 12989.8 + p[1] * 78233) * 43758.5453) % 1, c = own.properties.c, home = [[150, 52, 44], [158, 60, 48], [204, 160, 92], [226, 220, 206], [214, 206, 188], [176, 186, 190]], wall = c === "k" ? (x < 0.5 ? [146, 56, 48] : [188, 178, 164]) : c === "b" && own.properties.h < 10 ? home[Math.floor(x * 6)] : [[212, 196, 168], [196, 180, 160], [206, 206, 202], [184, 150, 126]][Math.floor(x * 4)], roof = [[122, 62, 48], [70, 72, 82], [136, 74, 56], [92, 92, 98]][Math.floor((x * 7.3 % 1) * 4)]; return { wall, roof: own.properties.r === 4 || own.properties.h > 12 ? [126, 128, 134] : roof, foot: [150, 148, 144], trim: [236, 234, 226], lit: 0.25, lamp: 1, glow: 0 }; }
export async function housesNear(dir, lat, lng, R, old) {
  const kx = 111320 * Math.cos(lat * RAD), out = [], T = old ? null : appFile("housetiles.js").HOUSETILES, y0 = Math.floor((lat - R / KY) / 0.02), y1 = Math.floor((lat + R / KY) / 0.02), x0 = Math.floor((lng - R / kx) / 0.04), x1 = Math.floor((lng + R / kx) / 0.04);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = y + "_" + x, f = old ? [join(dir, "lm-" + k + ".json"), join(dir, k + ".json")].find(existsSync) : join(dir, k + ".bin"); if (!f || !existsSync(f)) continue; const L = old ? JSON.parse(await readFile(f, "utf8")).features : T.decode(new Uint8Array(await readFile(f)), k).features; for (const q of L) { const p = q.geometry.coordinates[0][0]; if (Math.hypot((p[0] - lng) * kx, (p[1] - lat) * KY) < R) out.push({ f: q }); } }
  return out;
}
function mapboxRoof(it) {   // what Mapbox's layer does today: a gable or hip of 3.5 m on walls below 6.5 m, else 4 m out of the walls; a rim adds 1 m (scripts/lm-roofs.mjs wallH)
  const f = it.f, p = f.properties, g = f.geometry.coordinates[0]; if (!(p.r === 1 || p.r === 2)) return it; const la = g[0][1], F = { s: la, w: g[0][0], kx: 111320 * Math.cos(la * RAD) }, r = g.slice(0, -1).map((q) => [(q[0] - F.w) * F.kx, (q[1] - F.s) * KY]); let L = 0, th = 0; r.forEach((a, i) => { const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > L) { L = l; th = Math.atan2(b[1] - a[1], b[0] - a[0]); } });
  const c = Math.cos(th), s = Math.sin(th), U = r.map((q) => q[0] * c + q[1] * s), V = r.map((q) => -q[0] * s + q[1] * c), u0 = Math.min(...U), u1 = Math.max(...U), v0 = Math.min(...V), v1 = Math.max(...V), A = u1 - u0 >= v1 - v0, top = p.h >= 7.5 ? p.h : Math.max(2.2, p.h - 3.5) + 3.5, e = top - 3.5; return { f: { ...f, properties: { ...p, e }, x: { ...F, th, o: [0, 0], rim: false, list: [{ u0, v0, u1, v1, k: p.r === 1 ? (A ? 1 : 2) : A ? 3 : 4, va: 0, e, t: top }] } } };
}
async function main(a) {
  const o = {}; for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) o[a[i].slice(2)] = a[i + 1] && !a[i + 1].startsWith("--") ? a[++i] : true; const [lat, lng] = o.at.split(",").map(Number), [w, h] = (o.size || "1200x800").split("x").map(Number), R = Number(o.radius) || 700, M = appFile("housemesh.js").HOUSEMESH;
  const V = new View({ lat, lng, w, h, mpp: Number(o.mpp) || 0.4, pitch: o.pitch === undefined ? 55 : Number(o.pitch), bearing: Number(o.bearing) || 0, night: !!o.night }); let L = []; if (o.tiles || o.old) { L = await housesNear(resolve(o.tiles || o.old), lat, lng, R, !!o.old); if (o.old) L = L.map(mapboxRoof); const m = M.build(L, skin, { lng, lat, near: o.old ? 0 : R }); if (!o.pts || o.with) V.mesh(m); console.log(L.length + " houses, " + m.n / 3 + " triangles, " + (m.buf.byteLength / 1e6).toFixed(1) + " MB"); }
  if (o.pts) { const { readPnl, groundAt } = await import("./lm-rooffit.mjs"); let n = 0; for (const f of await readdir(o.pts)) { const m = /^(\d+)_(\d+)\.pnl$/.exec(f); if (!m) continue; const c = sweref99tmToWgs84(+m[2] * 100 + 1250, +m[1] * 100 + 1250), q = V.ll(c[0], c[1]); if (Math.hypot(q[0], q[1]) > R + 1800) continue; const T = readPnl(await readFile(join(o.pts, f))); for (let j = 0; j < T.nc; j++) for (let i = 0; i < T.nc; i++) { const e = T.E + (i + 0.5) * T.cell, g = T.N + (j + 0.5) * T.cell, c0 = sweref99tmToWgs84(e, g), p0 = V.ll(c0[0], c0[1]); if (Math.hypot(p0[0], p0[1]) > R) continue; const cx = sweref99tmToWgs84(e + 10, g), cy = sweref99tmToWgs84(e, g + 10), ax = V.ll(cx[0], cx[1]), ay = V.ll(cy[0], cy[1]), G = groundAt(T, e, g); for (let p = T.start[j * T.nc + i]; p < T.start[j * T.nc + i + 1]; p++) { if (T.f[p] & 4) continue; const dx = (T.x[p] + 0.5) * T.qx - T.cell / 2, dy = (T.y[p] + 0.5) * T.qx - T.cell / 2, z = (T.lo[p] + 256 * T.hi[p]) * T.qz - T.zoff; if (G === null || z < 1) continue; n++; const s = Math.max(70, Math.min(235, 90 + z * 9)); V.dot(p0[0] + ((ax[0] - p0[0]) * dx + (ay[0] - p0[0]) * dy) / 10, p0[1] + ((ax[1] - p0[1]) * dx + (ay[1] - p0[1]) * dy) / 10, z, o.with ? [255, 230, 60] : [s, s, s + 8]); } } } console.log(n + " points"); }
  await writeFile(resolve(o.out), V.png()); return 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e.stack); process.exit(1); });
