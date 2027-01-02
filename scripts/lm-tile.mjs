// PintsNow: the compact map tile for houses ("PNH1", about 12 bytes for a house; the old GeoJSON: 242). Written by scripts/lm-sweden.mjs,
// read by docs/js/housetiles.js (the same reader in old JavaScript; tests/unit/housetiles.test.mjs holds both together).
// A tile = 0.02 x 0.04 degrees (about 2.2 km), key "<floor(lat / 0.02)>_<floor(lng / 0.04)>". All lengths are decimetres in the flat
// system of the tile: x = (lng - west) * KX, y = (lat - south) * 110540, KX = 111320 * cos(middle latitude of the tile).
//   "PNH" 1, varint number of houses, then for each house:
//   u8  bits 0-1 outline: 0 box, 1 right angles, 2 any, 3 any with holes | bits 2-3 roof: 0 flat, 1 one roof on the box, 2 list of blocks, 3 flat with a rim
//       | bit 4: the roof is a guess (no laser points) | bits 5-6: variant of the one roof | bit 7: part of the house before it (the same colours)
//   zigzag x, y of the first corner, from the first corner of the house before (the first house: from the corner of the tile)
//   u16 (not for an outline "any" with a flat roof): bits 0-11 direction of the first wall (180 degrees / 4096), bits 12-15 kind of the one roof
//   box: varint length, depth (length >= depth, counter-clockwise) | right angles: varint n, then n - 2 varints (length * 2 + 1 when the corner
//   behind it turns right) | any: varint n, n - 1 zigzag pairs | holes: varint number, each: zigzag pair from the first corner, varint n, n - 1 pairs
//   varint height of the walls | one roof: varint rise of the roof above the walls
//   list: varint n, each: u8 kind + variant * 16, zigzag u, v of its low corner (from the first corner, along / across the first wall), varint
//   length along, across, zigzag height of its walls minus the walls of the house, varint rise
// Kind: 0 flat (a raised part), gable 1 along / 2 across, hip 3 / 4, hip at one end 5 low / 6 high (along) 7 low / 8 high (across), half hip 9 / 10,
//   mansard 11 / 12, pyramid 13, shed 14. Variant: hip length / half width [1, 0.7, 1.4, 1.9]; mansard [knee, drop]; shed: the high side [+v, -v, +u, -u].
export const D = [0.02, 0.04], KY = 110540, HIP = [1, 0.7, 1.4, 1.9], MANS = [[0.62, 0.35], [0.5, 0.25], [0.75, 0.35], [0.75, 0.48]];
export const frame = (key) => { const [ty, tx] = key.split("_").map(Number); return { s: ty * D[0], w: tx * D[1], kx: 111320 * Math.cos((ty + 0.5) * D[0] * Math.PI / 180) }; };
export const keyOf = (lng, lat) => Math.floor(lat / D[0] + 1e-9) + "_" + Math.floor(lng / D[1] + 1e-9);

const ALONG = [0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 0], LOW = [0, 0, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0], HIGH = [0, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0];
// how far down is the roof of a block at (u, v) from its middle? 0 = the ridge, 1 = the wall line. A, B = half length along u and v
export function drop(k, va, u, v, A, B) {
  if (!k) return 0; if (k === 14) return [(B - v) / (2 * B), (B + v) / (2 * B), (A - u) / (2 * A), (A + u) / (2 * A)][va]; if (k === 13) return Math.max(Math.abs(u) / A, Math.abs(v) / B);
  const al = ALONG[k], a = al ? A : B, b = al ? B : A, L = al ? u : v, x = Math.abs(al ? v : u) / b;
  if (k > 10) { const [kn, f] = MANS[va]; return x < kn ? (x / kn) * f : f + ((x - kn) / (1 - kn)) * (1 - f); }
  if (k > 8) { const c = Math.min(a, 0.5 * b); return Math.max(x, ((Math.abs(L) - (a - c)) / c) * 0.45); } if (k < 3) return x;
  const c = Math.min(a, HIP[va] * b); return Math.max(x, HIGH[k] ? (L - (a - c)) / c : 0, LOW[k] ? (-L - (a - c)) / c : 0);
}
export const blockZ = (b, u, v) => b.t - drop(b.k, b.var || 0, u - (b.u0 + b.u1) / 2, v - (b.v0 + b.v1) / 2, (b.u1 - b.u0) / 2, (b.v1 - b.v0) / 2) * (b.t - b.e);
// the height of a whole house at (u, v) of its frame: the highest block there, else the walls
export function houseZ(wall, list, u, v) { let z = wall; for (const b of list) if (u >= b.u0 && u <= b.u1 && v >= b.v0 && v <= b.v1) { const q = blockZ(b, u, v); if (q > z) z = q; } return z; }

/* ---------- write ---------- */
class Out {
  constructor() { this.b = Buffer.alloc(1 << 16); this.n = 0; }
  u8(v) { if (this.n + 8 > this.b.length) this.b = Buffer.concat([this.b, Buffer.alloc(this.b.length)]); this.b[this.n++] = v & 255; }
  u16(v) { this.u8(v); this.u8(v >> 8); }
  v(x) { x = Math.round(x); if (!(x >= 0) || x > 0x7fffffff) throw new Error("bad number " + x); while (x > 127) { this.u8((x & 127) | 128); x = Math.floor(x / 128); } this.u8(x); }
  z(x) { x = Math.round(x); this.v(x < 0 ? -x * 2 - 1 : x * 2); }
  done() { return this.b.subarray(0, this.n); }
}
const dm = (v) => Math.round(v * 10), TAU = Math.PI * 2;
const ang12 = (th) => { let t = th % Math.PI; if (t < 0) t += Math.PI; return Math.round((t / Math.PI) * 4096) % 4096; };
export function area2(r) { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s / 2; }
const dirOf = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]), turned = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
// is the outline made of right angles along th? -> corners on the axes in dm (from corner 0, first wall along +u), or null
function square(r, th) {
  const n = r.length; if (n < 4 || n % 2 || n > 60) return null;
  for (let st = 0; st < n; st++) {
    const a = dirOf(r[st], r[(st + 1) % n]); if (Math.abs(turned(th, a)) > 0.06) continue;
    const c = Math.cos(th), s = Math.sin(th), P = []; for (let i = 0; i < n; i++) { const p = r[(st + i) % n], x = p[0] - r[st][0], y = p[1] - r[st][1]; P.push([x * c + y * s, -x * s + y * c]); }
    for (let i = 0; i < n; i++) { const k = i % 2, p = P[i], q = P[(i + 1) % n], off = Math.abs(p[1 - k] - q[1 - k]); if (off > 0.3 || (Math.abs(p[k] - q[k]) < off * 4)) return null; }   // wall i runs along axis k
    const Q = P.map(() => [0, 0]); for (let i = 0; i < n; i++) { const k = i % 2, j = (i + 1) % n, m = (P[i][1 - k] + P[j][1 - k]) / 2; Q[i][1 - k] = m; Q[j][1 - k] = m; }
    const o = Q[0], R = Q.map((p) => [dm(p[0] - o[0]), dm(p[1] - o[1])]); for (let i = 0; i < n; i++) { const p = R[i], q = R[(i + 1) % n]; if (p[0] === q[0] && p[1] === q[1]) return null; } return { st, R, o };
  }
  return null;
}
/* house: { ring: [[x, y]…] in metres from the south-west corner of the tile, counter-clockwise, first corner not repeated; holes: [ring…];
   wall, top (metres); roof: null (flat) | "rim" | { th, o: [x, y], list: [{ u0, v0, u1, v1, k, var, e, t }] }; guess: bool } */
// A house that cannot be written (a number that is no number) is left out: one bad outline must not cost a town. bad(house, error) hears of it.
export function encodeTile(houses, bad) {
  const w = new Out(), head = new Out(); let px = 0, py = 0, n = 0; for (const h of order(houses)) { const at = w.n; try { const q = one(w, h, px, py); px = q[0]; py = q[1]; n++; } catch (e) { w.n = at; if (bad) bad(h, e); } }
  head.u8(80); head.u8(78); head.u8(72); head.u8(1); head.v(n); return Buffer.concat([head.done(), w.done()]);
}
function order(hs) {   // a snake through cells of 60 m: the next house stands near. h.of = the house that h belongs to: it comes right behind it
  const key = (h) => { const x = Math.floor(h.ring[0][0] / 60), y = Math.floor(h.ring[0][1] / 60); return y * 64 + (y % 2 ? 63 - x : x); }, all = new Set(hs), kids = new Map(), main = []; for (const h of hs) { h.sub = false; if (h.of && h.of !== h && all.has(h.of) && !(h.of.of && all.has(h.of.of))) (kids.get(h.of) || kids.set(h.of, []).get(h.of)).push(h); else main.push(h); }
  return main.map((h) => [key(h), h]).sort((a, b) => a[0] - b[0]).flatMap((x) => { const k = kids.get(x[1]) || []; for (const q of k) q.sub = true; return [x[1], ...k]; });
}
const bits = (h) => (h.guess ? 16 : 0) | (h.sub ? 128 : 0);
function longWall(r) { let L = -1, t = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > L) { L = l; t = dirOf(a, b); } } return t; }
function one(w, h, px, py) {
  const holes = (h.holes || []).filter((x) => x.length >= 3), list = h.roof && h.roof.list && h.roof.list.length ? h.roof.list : null, code = list ? 2 : h.roof === "rim" ? 3 : 0;
  let th = h.roof && h.roof.th !== undefined ? h.roof.th : longWall(h.ring), q12 = ang12(th); if (Math.abs(turned((q12 / 4096) * Math.PI, th)) > 1.6) th += Math.PI;   // the same line, in the half circle that the file can say
  let sq = holes.length ? null : square(h.ring, th); if (!sq) return any(w, h, px, py, th, list, code, holes);
  if (sq.R.length === 4) return boxHouse(w, h, px, py, th, sq, list);
  const p0 = h.ring[sq.st], X = dm(p0[0]), Y = dm(p0[1]), n = sq.R.length; w.u8(1 | (code << 2) | bits(h)); w.z(X - px); w.z(Y - py); w.u16(ang12(th)); w.v(n);
  for (let i = 0; i < n - 2; i++) { const a = sq.R[i], b = sq.R[i + 1], c = sq.R[(i + 2) % n], l = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]), cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); w.v(l * 2 + (cr < 0 ? 1 : 0)); }
  w.v(dm(h.wall)); if (list) blocksOut(w, h, th, p0, list); return [X, Y];
}
function boxHouse(w, h, px, py, th, sq, list) {
  let L = sq.R[1][0], W = sq.R[2][1], st = sq.st, t = th; if (W > L) { st = (st + 1) % 4; t += Math.PI / 2; [L, W] = [W, L]; }   // the long wall first
  const q12 = ang12(t); if (Math.abs(turned((q12 / 4096) * Math.PI, t)) > 1.6) { st = (st + 2) % 4; t += Math.PI; }
  const p0 = h.ring[st], X = dm(p0[0]), Y = dm(p0[1]); let code = list ? 2 : h.roof === "rim" ? 3 : 0, k = 0, va = 0, b = null;
  if (list && list.length === 1) { b = list[0]; const all = (b.u1 - b.u0) * (b.v1 - b.v0); if (all > 0.93 * L * W / 100 && b.k && Math.abs(b.e - h.wall) < 0.06) { code = 1; [k, va] = toward(b.k, b.var || 0, t - h.roof.th); } }
  w.u8((code << 2) | bits(h) | (va << 5)); w.z(X - px); w.z(Y - py); w.u16(q12 | (k << 12)); w.v(L); w.v(W); w.v(dm(h.wall)); if (code === 1) w.v(Math.max(0, dm(b.t) - dm(b.e))); else if (code === 2) blocksOut(w, h, t, p0, list); return [X, Y];
}
// a kind of roof seen from a frame that is turned by a (a multiple of 90 degrees). One quarter turn of the frame: old +u = new -v, old +v = new +u
const QUART = [0, 2, 1, 4, 3, 8, 7, 5, 6, 10, 9, 12, 11, 13, 14];
export function toward(k, va, a) { const q = ((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4; for (let i = 0; i < q; i++) { if (k === 14) va = [2, 3, 1, 0][va]; k = QUART[k]; } return [k, va]; }
function blocksOut(w, h, th, p0, list) {
  const c = Math.cos(th), s = Math.sin(th), R = h.roof, c0 = Math.cos(R.th), s0 = Math.sin(R.th); w.v(list.length);
  for (const b of list) {
    const P = [[b.u0, b.v0], [b.u1, b.v1]].map(([u, v]) => { const x = R.o[0] + u * c0 - v * s0 - p0[0], y = R.o[1] + u * s0 + v * c0 - p0[1]; return [x * c + y * s, -x * s + y * c]; });
    const u0 = Math.min(P[0][0], P[1][0]), u1 = Math.max(P[0][0], P[1][0]), v0 = Math.min(P[0][1], P[1][1]), v1 = Math.max(P[0][1], P[1][1]), [k, va] = toward(b.k, b.var || 0, th - R.th);
    w.u8(k | (va << 4)); w.z(dm(u0)); w.z(dm(v0)); w.v(Math.max(1, dm(u1) - dm(u0))); w.v(Math.max(1, dm(v1) - dm(v0))); w.z(dm(b.e) - dm(h.wall)); w.v(Math.max(0, dm(b.t) - dm(b.e)));
  }
}
function any(w, h, px, py, th, list, code, holes) {
  const r = h.ring, X = dm(r[0][0]), Y = dm(r[0][1]); w.u8((holes.length ? 3 : 2) | (code << 2) | bits(h)); w.z(X - px); w.z(Y - py); if (code === 2) w.u16(ang12(th));
  const walk = (ring, x, y) => { w.v(ring.length); for (let i = 1; i < ring.length; i++) { const a = dm(ring[i][0]), b = dm(ring[i][1]); w.z(a - x); w.z(b - y); x = a; y = b; } }; walk(r, X, Y);
  if (holes.length) { w.v(holes.length); for (const q of holes) { const a = dm(q[0][0]), b = dm(q[0][1]); w.z(a - X); w.z(b - Y); walk(q, a, b); } } w.v(dm(h.wall)); if (code === 2) blocksOut(w, h, th, r[0], list); return [X, Y];
}

/* ---------- read: -> [{ ring, holes (metres in the tile), wall, top, guess, rim, th, o, list: [{ u0, v0, u1, v1, k, var, e, t }] }] ---------- */
export function decodeTile(b) {
  if (b[0] !== 80 || b[1] !== 78 || b[2] !== 72 || b[3] !== 1) throw new Error("not a house tile"); let p = 4;
  const v = () => { let x = 0, m = 1, c; do { c = b[p++]; x += (c & 127) * m; m *= 128; } while (c > 127); return x; }, z = () => { const x = v(); return x % 2 ? -(x + 1) / 2 : x / 2; }; const n = v(), out = []; let X = 0, Y = 0;
  for (let i = 0; i < n; i++) {
    const f = b[p++], shape = f & 3, code = (f >> 2) & 3; X += z(); Y += z(); let th = 0, k = 0; if (shape < 2 || code === 2) { const q = b[p] | (b[p + 1] << 8); p += 2; th = ((q & 4095) / 4096) * Math.PI; k = q >> 12; }
    const c = Math.cos(th), s = Math.sin(th), at = (u, w) => [(X + u * c - w * s) / 10, (Y + u * s + w * c) / 10]; let ring, holes = [], L = 0, W = 0;
    if (shape === 0) { L = v(); W = v(); ring = [at(0, 0), at(L, 0), at(L, W), at(0, W)]; }
    else if (shape === 1) { const m = v(); let u = 0, w = 0, d = 0; const Q = [[0, 0]]; for (let j = 0; j < m - 2; j++) { const a = v(), l = Math.floor(a / 2); if (d === 0) u += l; else if (d === 1) w += l; else if (d === 2) u -= l; else w -= l; Q.push([u, w]); d = (d + (a % 2 ? 3 : 1)) % 4; } Q.push(d % 2 ? [u, 0] : [0, w]); ring = Q.map((q) => at(q[0], q[1])); }
    else { const walk = (x, y) => { const m = v(), r = [[x / 10, y / 10]]; for (let j = 1; j < m; j++) { x += z(); y += z(); r.push([x / 10, y / 10]); } return r; }; ring = walk(X, Y); if (shape === 3) for (let m = v(); m > 0; m--) { const a = X + z(), e = Y + z(); holes.push(walk(a, e)); } }
    const wall = v() / 10, h = { ring, holes, wall, top: wall, guess: !!(f & 16), sub: !!(f & 128), rim: code === 3, th, o: [X / 10, Y / 10], list: [] };
    if (code === 1) h.list.push({ u0: 0, v0: 0, u1: L / 10, v1: W / 10, k, var: (f >> 5) & 3, e: wall, t: wall + v() / 10 });
    else if (code === 2) for (let m = v(); m > 0; m--) { const a = b[p++], u0 = z() / 10, v0 = z() / 10, lu = v() / 10, lv = v() / 10, e = wall + z() / 10, t = e + v() / 10; h.list.push({ u0, v0, u1: u0 + lu, v1: v0 + lv, k: a & 15, var: a >> 4, e, t }); }
    for (const q of h.list) if (q.t > h.top) h.top = q.t; if (h.sub && out.length) { const m = out[out.length - 1]; h.of = m.of || m; } out.push(h);
  }
  return out;
}
