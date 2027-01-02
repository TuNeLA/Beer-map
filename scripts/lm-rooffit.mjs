// PintsNow: the true roof of a house from laser points. Input: the small files of scripts/lm-laser.py (.pnl) and a clean outline of
// scripts/lm-merge.mjs. Output: the height of the walls, the top, the kind of roof and its direction, for each block of the house.
// How: 1. only points with one echo count (a tree over the roof gives many echoes); 2. the outline becomes blocks (lm-blocks.mjs);
// 3. on each block every kind of roof is laid over the points: z = top - drop * q(u, v), where q is 0 at the ridge and 1 at the wall line.
// For a given kind that is one straight line, so a robust line fit (points far away lose their weight) gives top and drop at once;
// 4. the kind with the smallest error wins; a more complicated roof must be clearly better than a simple one.
// The laser and the outline can be some decimetres apart: the fit may move the ridge up to 0.9 m, the drawn roof sits on the outline.
import { readFile } from "node:fs/promises";
import { inflateSync } from "node:zlib";
import { open, area2, inside, blocks, turn } from "./lm-blocks.mjs";
import { HIP, MANS, drop, houseZ } from "./lm-tile.mjs";

/* ---------- the small laser file ---------- */
export function readPnl(buf) {
  if (buf.toString("latin1", 0, 4) !== "PNL1") throw new Error("not a .pnl file");
  const n = buf.readUInt32LE(4), h = JSON.parse(buf.toString("utf8", 8, 8 + n)); let o = 8 + n;
  const b = h.len.map((l) => { const x = inflateSync(buf.subarray(o, o + l)); o += l; return x; }), nc = h.size / h.cell, start = new Uint32Array(nc * nc + 1);
  for (let i = 0; i < nc * nc; i++) start[i + 1] = start[i] + b[0].readUInt32LE(i * 4);
  const g = new Uint16Array(b[6].buffer.slice(b[6].byteOffset, b[6].byteOffset + b[6].length));
  return { N: h.tile[0], E: h.tile[1], size: h.size, cell: h.cell, nc, qx: h.qx, qz: h.qz, zoff: h.zoff, gc: h.gc, ng: h.size / h.gc, z0: h.z0, start, x: b[1], y: b[2], lo: b[3], hi: b[4], f: b[5], g, head: h };
}
export const loadPnl = async (file) => readPnl(await readFile(file));
export function groundAt(T, x, y) {   // height of the ground (metres above the sea) at a point, null = not in this tile or unknown
  const i = Math.floor((x - T.E) / T.gc), j = Math.floor((y - T.N) / T.gc); if (i < 0 || j < 0 || i >= T.ng || j >= T.ng) return null;
  const v = T.g[j * T.ng + i]; return v === 65535 ? null : T.z0 + v / 100;
}
// all points inside a ring, from every tile that it touches -> { n, x, y, z (above the sea), f }
export function pointsIn(tiles, ring, bb) {
  const X = [], Y = [], Z = [], F = [];
  for (const T of tiles) {
    const i0 = Math.max(0, Math.floor((bb[0] - T.E) / T.cell)), i1 = Math.min(T.nc - 1, Math.floor((bb[2] - T.E) / T.cell)), j0 = Math.max(0, Math.floor((bb[1] - T.N) / T.cell)), j1 = Math.min(T.nc - 1, Math.floor((bb[3] - T.N) / T.cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * T.nc + i, x0 = T.E + i * T.cell, y0 = T.N + j * T.cell;
      for (let p = T.start[k]; p < T.start[k + 1]; p++) {
        const x = x0 + (T.x[p] + 0.5) * T.qx, y = y0 + (T.y[p] + 0.5) * T.qx; if (x < bb[0] || x > bb[2] || y < bb[1] || y > bb[3] || !inside(x, y, ring)) continue;
        const g = groundAt(T, x, y); if (g === null) continue; X.push(x); Y.push(y); Z.push((T.lo[p] + 256 * T.hi[p]) * T.qz - T.zoff + g); F.push(T.f[p]);
      }
    }
  }
  return { n: X.length, x: X, y: Y, z: Z, f: F };
}
const mid = (a) => { if (!a.length) return null; const s = Float64Array.from(a).sort(); return s[s.length >> 1]; };
// the ground around a house: the middle value 3 m outside its walls
export function groundOf(tiles, ring) {
  const v = [], ccw = area2(ring) > 0 ? 1 : -1;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < 1) continue; const n = Math.max(1, Math.round(l / 5));
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = a[0] + dx * t + (dy / l) * 3 * ccw, y = a[1] + dy * t - (dx / l) * 3 * ccw; for (const T of tiles) { const g = groundAt(T, x, y); if (g !== null) { v.push(g); break; } } }
  }
  return mid(v);
}
// the points that show the roof: one echo if there are enough, else the last echo; not the ground class
export function roofPoints(P, ground, m2) {
  const pick = (ok) => { const o = []; for (let i = 0; i < P.n; i++) if (!(P.f[i] & 4) && P.z[i] > ground + 1.5 && ok(P.f[i])) o.push(i); return o; }; let low = 0;
  for (let i = 0; i < P.n; i++) if (P.f[i] & 4) low += 3; else if (P.z[i] <= ground + 1.5) low++;   // ground points were thinned 1 : 3 by lm-laser.py
  let ix = pick((f) => (f & 3) === 1); const min = Math.max(6, 0.2 * m2); if (ix.length < min) { const b = pick((f) => f & 1); if (b.length > ix.length * 1.3) ix = b; }
  return { ix, low };
}
// one number for a part of a house (for the merge): the middle height of its roof above the ground, or null
export function partHeight(tiles, ring, bb) {
  const g = groundOf(tiles, ring); if (g === null) return null; const m2 = Math.abs(area2(ring)), P = pointsIn(tiles, ring, bb), { ix, low } = roofPoints(P, g, m2);
  if (ix.length < 4 || ix.length < 0.12 * m2 || low > ix.length * 1.5) return null; return mid(dense(ix.map((i) => P.z[i]), 3)) - g;
}
// the values inside the window of w metres that holds the most of them (the lower one when two are nearly equal: a tree stands over a roof, never under it)
function dense(a, w) { const s = Float64Array.from(a).sort(); let n = 0, at = 0; for (let i = 0, j = 0; j < s.length; j++) { while (s[j] - s[i] > w) i++; if (j - i + 1 > n * 1.1) { n = j - i + 1; at = i; } } return s.subarray(at, at + n); }

/* ---------- robust line: z = t - d * q ---------- */
// start: the middle height in six steps of q (a second start from the low side, for a tree over the roof); then four rounds in which far points lose weight
const CUT = 0.7, BZ = Array.from({ length: 6 }, () => new Float64Array(800)), BN = new Int32Array(6), BQ = new Float64Array(6);
function line(q, z, n, signed) { const a = line1(q, z, n, signed, 0.5); if (a.s < 0.28) return a; const b = line1(q, z, n, signed, 0.2); return b.s < a.s - 0.01 ? b : a; }
function line1(q, z, n, signed, part) {
  BN.fill(0); BQ.fill(0); for (let i = 0; i < n; i++) { const x = q[i], b = x <= 0 ? 0 : x >= 1 ? 5 : Math.floor(x * 6); BZ[b][BN[b]++] = z[i]; BQ[b] += x; }
  let sw = 0, sq = 0, sz = 0, sqq = 0, sqz = 0, t = 0, d = 0;
  for (let b = 0; b < 6; b++) { const m = BN[b]; if (m < 2) continue; const Z = BZ[b].subarray(0, m).sort(), x = BQ[b] / m, y = Z[Math.floor(m * part)], w = Math.sqrt(m); sw += w; sq += w * x; sz += w * y; sqq += w * x * x; sqz += w * x * y; }
  for (let it = 0; ; it++) {
    const D = sw * sqq - sq * sq; if (Math.abs(D) < 1e-9 * Math.max(1, sw * sqq)) { t = sw ? sz / sw : 0; d = 0; } else { const k = (sw * sqz - sq * sz) / D; d = -k; t = (sz - k * sq) / sw; if (d < 0 && !signed) { d = 0; t = sz / sw; } } if (it === 4) break;
    sw = sq = sz = sqq = sqz = 0; const c = it < 2 ? 1 / 0.45 : 1 / 0.25; for (let i = 0; i < n; i++) { const x = q[i], y = z[i], r = (y - t + d * x) * c, e = 1 + r * r, w = 1 / (e * e), wx = w * x; sw += w; sq += wx; sz += w * y; sqq += wx * x; sqz += wx * y; }
  }
  let s = 0, inl = 0; for (let i = 0; i < n; i++) { const r = Math.abs(z[i] - t + d * q[i]); s += r < CUT ? r : CUT; if (r < 0.35) inl++; }
  return { t, d, s: s / n, inl: inl / n };
}

/* ---------- one block: which roof? ----------
   k and var = the kinds of scripts/lm-tile.mjs: 0 flat, gable 1 along u / 2 along v, hip 3 / 4, hip at one end 5-8, half hip 9 / 10, mansard 11 / 12,
   pyramid 13, shed 14. PEN = the price of a roof: a more complicated one must be better by so many metres of mean error. */
const PEN = [0, 0.012, 0.012, 0.03, 0.03, 0.045, 0.045, 0.045, 0.045, 0.02, 0.02, 0.05, 0.05, 0.035, 0.03], RANK = 130;
export const KIND = ["flat", "gable", "gable", "hip", "hip", "hip 1", "hip 1", "hip 1", "hip 1", "half hip", "half hip", "mansard", "mansard", "pyramid", "shed"];
const ALONG = [1, 3, 5, 6, 9, 11];   // kinds with the ridge along u
function fitBlock(u, v, z, n, A, B) {
  const step = Math.max(1, n / RANK), m = Math.min(n, RANK), ru = new Float64Array(m), rv = new Float64Array(m), rz = new Float64Array(m), q = new Float64Array(n); let best = null;
  for (let i = 0; i < m; i++) { const j = Math.floor(i * step); ru[i] = u[j]; rv[i] = v[j]; rz[i] = z[j]; }
  const put = (k, va, du, dv, more) => { for (let i = 0; i < m; i++) q[i] = drop(k, va, ru[i] - du, rv[i] - dv, A, B); const f = line(q, rz, m), c = f.s + PEN[k] + (more || 0); if (!best || (c < best.cost && !(k && tooSteep({ k, var: va, d: f.d })))) best = { k, var: va, du, dv, cost: c, s: f.s, d: f.d }; return f; };
  const tooSteep = (x) => { const w = x.k === 14 ? 2 * (x.var < 2 ? B : A) : x.k === 13 ? Math.min(A, B) : ALONG.includes(x.k) ? B : A; return x.d / w > (x.k === 13 ? 4 : x.k === 14 ? (w > 10 ? 0.35 : w > 5 ? 0.6 : 1) : w > 5 ? 1.35 : 1.9); }, flat = put(0, 0, 0, 0), ways = A >= B ? [1, 0] : [0, 1];
  for (const along of ways) {
    const a = along ? A : B, b = along ? B : A, more = b > a * 1.25 ? 0.03 : 0; if (b < 1.2 || (b > a * 1.9 && best.k && best.s < 0.14)) continue;   // a ridge along the short side is possible, but rare
    let g = null, w = 0; for (const w0 of b > 3 ? [0, -0.3, 0.3, -0.6, 0.6, -0.9, 0.9] : [0, -0.3, 0.3]) { const f = put(along ? 1 : 2, 0, along ? 0 : w0, along ? w0 : 0, more + Math.abs(w0) * 0.01); if (!g || f.s + Math.abs(w0) * 0.01 < g.s + Math.abs(w) * 0.01) { g = f; w = w0; } }
    for (const va of along ? [0, 1] : [2, 3]) put(14, va, 0, 0, more); const du = along ? 0 : w, dv = along ? w : 0;
    if (g.d < 0.4 || g.s > flat.s + 0.05 || g.s < 0.085) continue;
    for (let va = 0; va < 4; va++) { if (HIP[va] * b > a * 1.35) continue; put(HIP[va] * b > a * 0.95 ? 13 : along ? 3 : 4, HIP[va] * b > a * 0.95 ? 0 : va, du, dv, more); if (va !== 1 && va !== 3) { put(along ? 5 : 7, va, du, dv, more); put(along ? 6 : 8, va, du, dv, more); } }
    if (b >= 2.8) for (let va = 0; va < 4; va++) { const f = put(along ? 11 : 12, va, du, dv, more); if (best.k === (along ? 11 : 12) && best.var === va && f.d < 1.8) best.cost += 1; }
  }
  if (best.k === 1 || best.k === 2) {   // a half hip is small: look at the points below the ridge at both ends
    const al = best.k === 1, a = al ? A : B, b = al ? B : A; for (let i = 0; i < n; i++) q[i] = drop(best.k, 0, u[i] - best.du, v[i] - best.dv, A, B); const f = line(q, z, n), e = [[], []];
    for (let i = 0; i < n; i++) { const L = al ? u[i] : v[i], x = Math.abs(al ? v[i] - best.dv : u[i] - best.du); if (x < 0.3 * b && Math.abs(L) > a - 0.32 * b && Math.abs(L) < a) e[L > 0 ? 1 : 0].push(f.t - f.d * q[i] - z[i]); }
    if (b > 2.5 && e.every((x) => x.length > 2 && mid(x) > Math.max(0.22, 0.07 * f.d))) { best.k = al ? 9 : 10; best.var = 0; }
  }
  for (let i = 0; i < n; i++) q[i] = drop(best.k, best.var, u[i] - best.du, v[i] - best.dv, A, B); let f = line(q, z, n); const w = best.k === 14 ? 2 * (best.var < 2 ? B : A) : best.k === 13 ? Math.min(A, B) : ALONG.includes(best.k) ? B : A;
  if (best.k && (f.d < 0.45 || f.d / w < 0.08 || flat.s - best.s < 0.03 || tooSteep({ k: best.k, var: best.var, d: f.d }))) { for (let i = 0; i < n; i++) q[i] = 0; f = line(q, z, n); best.k = 0; best.var = 0; }
  return { k: best.k, var: best.var, t: f.t, e: f.t - f.d, s: f.s, inl: f.inl, n };
}

/* ---------- a whole house ----------
   ring, holes: clean outline (metres), P: pointsIn(), ground: groundOf(). Returns null when the points show no roof (a new house, too few points),
   else { th, o, wall, top, list, n, err (mean distance of the points from the drawn roof), inl, sure } , heights above the ground */
export function fitHouse(ring, holes, P, ground) {
  const r = open(ring), m2 = Math.abs(area2(r)) - holes.reduce((s, h) => s + Math.abs(area2(h)), 0), { ix, low } = roofPoints(P, ground, m2); if (ix.length < 6 || ix.length < 0.15 * m2 || low > ix.length * 1.5) return null;
  const B = blocks(r, holes), Q = turn(ix.map((i) => [P.x[i], P.y[i]]), B.th, B.o), z = ix.map((i) => P.z[i] - ground), used = new Uint8Array(ix.length), list = []; let main = null;
  for (const b of B.list) {
    const cu = (b.u0 + b.u1) / 2, cv = (b.v0 + b.v1) / 2, A = (b.u1 - b.u0) / 2, H = (b.v1 - b.v0) / 2, U = [], V = [], Z = [], all = [];
    for (let i = 0; i < ix.length; i++) { const u = Q[i][0] - cu, v = Q[i][1] - cv; if (Math.abs(u) > A || Math.abs(v) > H) continue; all.push(i); if (used[i]) continue; U.push(u); V.push(v); Z.push(z[i]); }
    for (const i of all) used[i] = 1; const n = Math.min(Z.length, 500), st = Z.length / Math.max(1, n); if (Z.length > 500) for (let i = 0; i < n; i++) { const j = Math.floor(i * st); U[i] = U[j]; V[i] = V[j]; Z[i] = Z[j]; }
    let f = n >= 8 ? fitBlock(U, V, Z, n, A, H) : null;
    if (main && (!f || f.inl < 0.35)) { const w = Math.min(A, H), sl = main.k && main.k < 11 ? (main.t - main.e) / Math.min(main.A, main.H) : 0; f = { k: sl ? (A >= H ? 1 : 2) : 0, var: 0, e: main.e, t: main.e + sl * w, s: f ? f.s : 0.3, inl: f ? f.inl : 0, n: 0 }; }
    if (!f) continue; const o = Object.assign(f, { u0: b.u0, v0: b.v0, u1: b.u1, v1: b.v1, A, H }); list.push(o); if (!main) main = o;
  }
  if (!list.length) { const h = mid(z); list.push({ k: 0, var: 0, e: h, t: h, none: 1, n: z.length, s: 0, inl: 1 }); }
  let A = null; const many = (b, z0) => {   // share of the points in a box above z0 that come from a pulse with more than one echo: a tree 0.5 and more, a tower below 0.25
    if (!A) A = { q: turn(P.x.map((x, i) => [x, P.y[i]]), B.th, B.o) }; let n = 0, m = 0; for (let i = 0; i < P.n; i++) { const q = A.q[i]; if (q[0] < b.u0 || q[0] > b.u1 || q[1] < b.v0 || q[1] > b.v1 || P.z[i] - ground < z0) continue; n++; if (P.f[i] & 2) m++; } return n ? m / n : 1;
  };
  const sure = list.reduce((s, b) => s + b.inl * b.n, 0) / Math.max(1, list.reduce((s, b) => s + b.n, 0)), h = finish(list, B, Q, z, many, { ring: turn(r, B.th, B.o), holes: holes.map((q) => turn(q, B.th, B.o)) }); h.sure = z.length >= 12 && Math.max(sure, h.inl) > 0.45 && !(h.wall < 1.9 && h.top > 7); h.mid = mid(dense(z, 3)); return h;
}
const same = (x, y, d) => Math.abs(x - y) < d;
export function finish(list, B, Q, z, many, R) {   // also for a guessed roof (Q and z empty)
  for (const b of list) { b.e = Math.max(1.8, b.e); if (b.t < b.e + 0.3) { b.k = 0; b.var = 0; } if (!b.k) b.t = b.e = Math.max(1.8, b.t); }
  const m = list[0]; for (const b of list.slice(1)) { if (same(b.e, m.e, 0.5)) { const d = m.e - b.e; b.e += d; if (!b.k || !same(b.t, m.t, 0.5)) b.t += d; } if (b.k && m.k && same(b.t, m.t, 0.5)) b.t = m.t; }   // one line of eaves, one ridge
  const real = list.filter((b) => !b.none), h = { wall: Math.min(...list.map((b) => b.e)), list: real }; cross(h, Q, z); if (z.length) for (let i = 0; i < (z.length > 700 ? 2 : 1); i++) { raised(h, Q, z, many, R); joinUp(h, Q, z); }   // a large house: look again after the first wings stand
  h.list = h.list.filter((b) => b.k || b.e > h.wall + 0.05); let s = 0, inl = 0, n = 0, cost = 0; for (let i = 0; i < z.length; i++) { const d = Math.abs(z[i] - houseZ(h.wall, h.list, Q[i][0], Q[i][1])); if (d < 2.5) { s += d; n++; } if (d < 0.4) inl++; cost += d < 1.5 ? d : 1.5; }
  return { th: B.th, o: B.o, wall: h.wall, top: Math.max(h.wall, ...h.list.map((b) => b.t)), list: h.list, n: z.length, err: s / Math.max(1, n), inl: inl / Math.max(1, z.length), cost: cost / Math.max(1, z.length), sure: false };
}
// two gables that cross: does the smaller one go on behind the ridge of the other? The points say it; if they do not, it ends at the ridge (a T or an L)
function cross(h, Q, z) {
  const L = h.list; for (let i = 0; i < L.length; i++) for (let j = 0; j < L.length; j++) {
    const a = L[i], b = L[j]; if (i === j || !a.k || !b.k || a.k > 12 || b.k > 12 || b.cut || ALONG.includes(a.k) === ALONG.includes(b.k) || (j < i && b.t > a.t - 0.1)) continue; const al = ALONG.includes(a.k), f = al ? ["v0", "v1", "u0", "u1"] : ["u0", "u1", "v0", "v1"];
    if (b[f[2]] < a[f[2]] - 0.8 || b[f[3]] > a[f[3]] + 0.8 || b[f[0]] > a[f[0]] + 0.8 === b[f[1]] < a[f[1]] - 0.8) continue;   // b must go through a from one side
    const out0 = b[f[0]] < a[f[0]] - 0.8, out1 = b[f[1]] > a[f[1]] + 0.8; if (out0 === out1) continue; const mid2 = (a[f[0]] + a[f[1]]) / 2, c = al ? 1 : 0, rest = L.filter((x) => x !== b); let w = 0, o = 0, n = 0;
    for (let p = 0; p < z.length; p++) { const q = Q[p]; if (q[0] < b.u0 || q[0] > b.u1 || q[1] < b.v0 || q[1] > b.v1 || (out0 ? q[c] < mid2 : q[c] > mid2)) continue; n++; w += Math.min(0.7, Math.abs(z[p] - houseZ(h.wall, L, q[0], q[1]))); o += Math.min(0.7, Math.abs(z[p] - houseZ(h.wall, rest, q[0], q[1]))); }
    if (!n || o <= w + 0.02 * n) { if (out0) b[f[1]] = mid2; else b[f[0]] = mid2; if (b.k > 2) { const lo = [3, 4, 5, 7, 9, 10].includes(b.k), hi = [3, 4, 6, 8, 9, 10].includes(b.k), keep = out0 ? lo : hi; b.k = b.k > 8 ? b.k - 8 : keep ? (al ? (out0 ? 7 : 8) : out0 ? 5 : 6) : al ? 2 : 1; } b.cut = 1; }
  }
}
/* ---------- where the drawn roof is wrong: rectangles of cells in which the points stand clearly above (sign 1) or below (sign -1) it ---------- */
function wrong(h, Q, z, sign, min) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const q of Q) { if (q[0] < a) a = q[0]; if (q[0] > c) c = q[0]; if (q[1] < b) b = q[1]; if (q[1] > d) d = q[1]; } const per = z.length / Math.max(1, (c - a) * (d - b)), S = per > 1.3 ? 1.5 : per > 0.6 ? 2 : 2.6, nu = Math.ceil((c - a) / S + 0.01), nv = Math.ceil((d - b) / S + 0.01); if (nu * nv > 40000) return [];
  const all = new Uint16Array(nu * nv), hit = new Uint16Array(nu * nv); let any = 0; for (let i = 0; i < z.length; i++) { const k = Math.floor((Q[i][1] - b) / S) * nu + Math.floor((Q[i][0] - a) / S); all[k]++; if (sign * (z[i] - houseZ(h.wall, h.list, Q[i][0], Q[i][1])) > min) { hit[k]++; any++; } } if (any < 8) return [];
  const yes = new Int8Array(nu * nv); for (let k = 0; k < yes.length; k++) yes[k] = !all[k] ? -1 : hit[k] >= 0.6 * all[k] ? 1 : 0; const out = [];
  for (let n = 0; n < 6; n++) {   // the largest rectangle of yes cells again and again (an empty cell says nothing: it may be inside, but not be many)
    let best = null; const up = new Int32Array(nu), sum = (i0, i1, j0, j1) => { let s = 0; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (yes[j * nu + i] === 1) s++; return s; };
    for (let j = 0; j < nv; j++) { const st = []; for (let i = 0; i <= nu; i++) { if (i < nu) up[i] = yes[j * nu + i] ? up[i] + 1 : 0; const H = i < nu ? up[i] : 0; let at = i; while (st.length && st[st.length - 1][1] > H) { const [x, y] = st.pop(), m = y * (i - x); if ((!best || m > best.m) && y > 1 && i - x > 1) { const ok = sum(x, i - 1, j - y + 1, j); if (ok >= 0.6 * m) best = { m, i0: x, i1: i - 1, j0: j - y + 1, j1: j, ok }; } at = x; } if (!st.length || st[st.length - 1][1] < H) st.push([at, H]); } }
    if (!best || best.ok < 4) break; for (let j = best.j0; j <= best.j1; j++) for (let i = best.i0; i <= best.i1; i++) yes[j * nu + i] = 0; out.push({ u0: a + best.i0 * S, u1: a + (best.i1 + 1) * S, v0: b + best.j0 * S, v1: b + (best.j1 + 1) * S, S });
  }
  return out;
}
// pull the sides of a rectangle to the real corners of the house when they are near; else to the outermost points
function snap(r, lines, Q, z, ok) {
  const pts = []; for (let i = 0; i < z.length; i++) if (Q[i][0] > r.u0 && Q[i][0] < r.u1 && Q[i][1] > r.v0 && Q[i][1] < r.v1 && ok(i)) pts.push(Q[i]); const o = { ...r }; for (const [f, x, g] of [["u0", 0, -1], ["u1", 0, 1], ["v0", 1, -1], ["v1", 1, 1]]) { const V = pts.map((p) => p[x]).sort((a, b) => a - b), e = V.length ? V[g < 0 ? Math.floor(0.02 * V.length) : Math.min(V.length - 1, Math.ceil(0.98 * V.length))] + g * 0.25 : r[f]; let best = e, d = r.S * 0.9 + 0.2; for (const l of lines[x]) if (Math.abs(l - e) < d) { d = Math.abs(l - e); best = l; } o[f] = best; } return o;
}
// a raised part must not hang over the edge of the house: pull in the side that hangs out most, half a metre at a time (null = nothing is left)
function within(r, H) {
  if (!H) return r; const o = { ...r }, out = (x, y) => !inside(x, y, H.ring) || H.holes.some((h) => inside(x, y, h)), n = 9;
  for (let k = 0; k < 60; k++) {
    const du = o.u1 - o.u0, dv = o.v1 - o.v0; if (du < 2 || dv < 2) return null; const e = 0.35, S = { u0: 0, u1: 0, v0: 0, v1: 0 }; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n, x = o.u0 + du * a, y = o.v0 + dv * a; S.u0 += out(o.u0 + e, y); S.u1 += out(o.u1 - e, y); S.v0 += out(x, o.v0 + e); S.v1 += out(x, o.v1 - e); }
    const f = Object.keys(S).reduce((a, b) => (S[b] > S[a] ? b : a)); if (S[f] <= 1) return o; o[f] += f.endsWith("0") ? 0.5 : -0.5;
  } return null;
}
const linesOf = (R) => [0, 1].map((x) => [...new Set(R.map((p) => Math.round(p[x] * 20) / 20))]);
// something stands on the roof (a higher wing, a stair house, a machine room, a tower): each rectangle gets the roof that fits its points best
function raised(h, Q, z, many, R) {
  const L = linesOf(R ? R.ring.concat(...R.holes) : []); let n = 0; for (const r0 of wrong(h, Q, z, 1, 1.3)) {
    if (n >= 5) break; const up = (i) => z[i] - houseZ(h.wall, h.list, Q[i][0], Q[i][1]) > 1, r = within(snap(r0, L, Q, z, up), R); if (!r) continue; const A = (r.u1 - r.u0) / 2, H = (r.v1 - r.v0) / 2, m2 = 4 * A * H; if (Math.min(A, H) < 1 || m2 < 7) continue; const cu = r.u0 + A, cv = r.v0 + H; if ((m2 < 14 || Math.min(A, H) < 1.15) && h.list.some((b) => b.k && cu > b.u0 && cu < b.u1 && cv > b.v0 && cv < b.v1)) continue;   // a small box on a slope looks like a loose thing
    const U = [], V = [], Z = [], ids = []; for (let i = 0; i < z.length; i++) { const u = Q[i][0] - r.u0 - A, v = Q[i][1] - r.v0 - H; if (Math.abs(u) > A || Math.abs(v) > H) continue; ids.push(i); U.push(u); V.push(v); Z.push(z[i]); } if (ids.length < 7) continue;
    const st = ids.length / 600; if (st > 1) for (let i = 0; i < 600; i++) { const j = Math.floor(i * st); U[i] = U[j]; V[i] = V[j]; Z[i] = Z[j]; } const nz = Math.min(600, ids.length);   // every so many, not the first ones: the points come cell by cell
    const base = mid(ids.map((i) => houseZ(h.wall, h.list, Q[i][0], Q[i][1]))), tree = many ? many(r, base + 1.3) : 0, f = fitBlock(U, V, Z, nz, A, H); if (tree > 0.35) continue;
    if (f.inl < 0.6 || f.t < base + 1.2) { if (tower(h, Q, z, ids.filter(up), many || (() => 0))) n++; continue; } if (f.k && f.e < base - 1) { f.k = 0; f.t = mid(Z); } if (!f.k) f.e = f.t; h.list.push({ u0: r.u0, u1: r.u1, v0: r.v0, v1: r.v1, k: f.k, var: f.var, e: f.e, t: f.t, n: ids.length, s: f.s, inl: f.inl, up: 1 }); n++;
  }
}
// two raised rectangles side by side that are one wing (a gable that was found as two slopes): one roof, when it fits as well
function joinUp(h, Q, z) {
  const near = (x, y) => Math.abs(x - y) < 1.2; for (let again = 0; again < 4; again++) {
    const U = h.list.filter((b) => b.up && b.k !== 13); let done = true; for (let i = 0; i < U.length && done; i++) for (let j = i + 1; j < U.length && done; j++) {
      const a = U[i], b = U[j], su = near(a.v0, b.v0) && near(a.v1, b.v1) && (near(a.u1, b.u0) || near(b.u1, a.u0)), sv = near(a.u0, b.u0) && near(a.u1, b.u1) && (near(a.v1, b.v0) || near(b.v1, a.v0)); if (!su && !sv) continue;
      const r = { u0: Math.min(a.u0, b.u0), u1: Math.max(a.u1, b.u1), v0: Math.min(a.v0, b.v0), v1: Math.max(a.v1, b.v1) }, A = (r.u1 - r.u0) / 2, H = (r.v1 - r.v0) / 2, P = [[], [], []]; for (let q = 0; q < z.length; q++) { const u = Q[q][0] - r.u0 - A, v = Q[q][1] - r.v0 - H; if (Math.abs(u) <= A && Math.abs(v) <= H) { P[0].push(u); P[1].push(v); P[2].push(z[q]); } }
      const n = P[2].length, st = Math.max(1, n / 600), pick = (x) => Array.from({ length: Math.min(n, 600) }, (_, q) => x[Math.floor(q * st)]), f = fitBlock(pick(P[0]), pick(P[1]), pick(P[2]), Math.min(n, 600), A, H); if (f.s > (a.s * a.n + b.s * b.n) / (a.n + b.n) + 0.05) continue;
      if (!f.k) f.e = f.t; h.list = h.list.filter((x) => x !== a && x !== b); h.list.push({ ...r, k: f.k, var: f.var, e: f.e, t: f.t, n, s: f.s, inl: f.inl, up: 1 }); done = false;
    } if (done) return;
  }
}
// a part of the house that is clearly lower than the drawn roof -> its rectangle in the frame of the house: it must become a house of its own
export function lowPart(ring, holes, P, ground, fit) {
  const r = open(ring), m2 = Math.abs(area2(r)); if (m2 < 60 || !fit || !fit.sure || fit.inl > 0.93) return null; const { ix } = roofPoints(P, ground, m2), Q = turn(ix.map((i) => [P.x[i], P.y[i]]), fit.th, fit.o), z = ix.map((i) => P.z[i] - ground), L = linesOf(turn(r, fit.th, fit.o)), h = { wall: fit.wall, list: fit.list };
  for (const r0 of wrong(h, Q, z, -1, 1.5)) { const c = snap(r0, L, Q, z, (i) => houseZ(h.wall, h.list, Q[i][0], Q[i][1]) - z[i] > 1.2), a = (c.u1 - c.u0) * (c.v1 - c.v0); if (a > Math.max(16, 0.04 * m2) && Math.min(c.u1 - c.u0, c.v1 - c.v0) > 2 && a < 0.85 * m2) return { box: [c.u0, c.v0, c.u1, c.v1], th: fit.th, o: fit.o }; }
  return null;
}
// a tower or a dome on a large building: a compact group of points far above the roof, and not a tree (few pulses with more echoes)
function tower(h, Q, z, ids, many) {
  const srt = (f) => ids.map((i) => Q[i][f]).sort((a, b) => a - b), U = srt(0), V = srt(1), p = (a, x) => a[Math.min(a.length - 1, Math.floor(x * a.length))], b = { u0: p(U, 0.03) - 0.3, u1: p(U, 0.97) + 0.3, v0: p(V, 0.03) - 0.3, v1: p(V, 0.97) + 0.3 }, lu = b.u1 - b.u0, lv = b.v1 - b.v0, base = mid(ids.map((i) => houseZ(h.wall, h.list, Q[i][0], Q[i][1])));
  if (ids.length < 10 || Math.min(lu, lv) < 2.5 || Math.max(lu, lv) > 15 || Math.max(lu, lv) > 1.9 * Math.min(lu, lv)) return false; const Z = ids.map((i) => z[i]).sort((x, y) => x - y), dz = (p(Z, 0.97) - p(Z, 0.3)) / 0.664, t = p(Z, 0.97) + 0.173 * dz, e = t - dz; if (mid(Z) - base < 3 || t < 13) return false;
  const C = new Set(ids.map((i) => Math.floor((Q[i][0] - b.u0) / 1.6) + "," + Math.floor((Q[i][1] - b.v0) / 1.6))); if (C.size < 0.5 * Math.ceil(lu / 1.6) * Math.ceil(lv / 1.6) || many(b, base + 2) > 0.3) return false;
  h.list.push(Object.assign(b, { k: t - e > 1.5 ? 13 : 0, var: 0, e: t - e > 1.5 ? e : mid(Z), t: t - e > 1.5 ? t : mid(Z), n: ids.length, s: 0, inl: 1, up: 1 })); return true;
}

/* ---------- one outline, two levels (a low shop against a high house, a tower): where would a straight cut help? ----------
   -> { axis: 0 | 1, at, th, o } in the frame of the house, or null */
export function levelCut(ring, holes, P, ground, fit) {
  const r = open(ring), m2 = Math.abs(area2(r)); if (m2 < 50 || !fit || (fit.err < 0.35 && fit.inl > 0.7)) return null; const { ix } = roofPoints(P, ground, m2); if (ix.length < 24) return null;
  const Q = turn(ix.map((i) => [P.x[i], P.y[i]]), fit.th, fit.o), z = ix.map((i) => P.z[i] - ground), R = turn(r, fit.th, fit.o); let best = null;
  const cost = (a) => { const t = mid(a); let s = 0; for (const x of a) s += Math.min(2, Math.abs(x - t)); return { s, t }; }, whole = cost(z).s;
  for (const ax of [0, 1]) {
    const X = R.map((p) => p[ax]), lo = Math.min(...X), hi = Math.max(...X), o = Q.map((p, i) => [p[ax], z[i]]).sort((a, b) => a[0] - b[0]); if (hi - lo < 7) continue;
    for (let c = lo + 3; c <= hi - 3; c += Math.max(1, (hi - lo) / 40)) { const a = [], b = []; for (const p of o) (p[0] < c ? a : b).push(p[1]); if (a.length < 10 || b.length < 10) continue; const x = cost(a), y = cost(b); if (Math.abs(x.t - y.t) < 1.5) continue; const s = x.s + y.s; if (!best || s < best.s) best = { s, ax, c, lo, hi, X }; }
  }
  if (!best || best.s > whole * 0.62) return null; let at = best.c; const near = best.X.filter((x) => Math.abs(x - best.c) < 1.6 && x > best.lo + 2 && x < best.hi - 2).sort((a, b) => Math.abs(a - best.c) - Math.abs(b - best.c)); if (near.length) at = near[0];   // a real corner is better than a number
  return { axis: best.ax, at, th: fit.th, o: fit.o };
}

/* ---------- steps in the roof of a large house: lines along the walls where the height jumps ----------
   -> [{ axis, at, len }], the longest first. A slope is no step: on both sides the roof is followed to the line first. */
export function stepLines(ring, holes, P, ground, fit) {
  const r = open(ring), m2 = Math.abs(area2(r)), { ix } = roofPoints(P, ground, m2), Q = turn(ix.map((i) => [P.x[i], P.y[i]]), fit.th, fit.o), z = ix.map((i) => P.z[i] - ground), R = turn(r, fit.th, fit.o).concat(...holes.map((h) => turn(h, fit.th, fit.o))), L = linesOf(R), per = z.length / m2, S = per > 1.6 ? 1 : per > 0.8 ? 1.5 : 2.2, out = [];
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const q of Q) { if (q[0] < a) a = q[0]; if (q[0] > c) c = q[0]; if (q[1] < b) b = q[1]; if (q[1] > d) d = q[1]; } const nu = Math.ceil((c - a) / S + 0.01), nv = Math.ceil((d - b) / S + 0.01); if (nu * nv > 90000 || nu < 4 || nv < 4) return out;
  const C = Array.from({ length: nu * nv }, () => []); Q.forEach((q, i) => C[Math.floor((q[1] - b) / S) * nu + Math.floor((q[0] - a) / S)].push(z[i])); const H = new Float64Array(nu * nv); C.forEach((x, k) => { H[k] = x.length ? x.sort((p, q) => p - q)[x.length >> 1] : NaN; });
  for (const ax of [0, 1]) {
    const n = ax ? nv : nu, m = ax ? nu : nv, at = (i, j) => (i < 0 || i >= n ? NaN : H[ax ? i * nu + j : j * nu + i]), cand = [], ok = (x) => x === x;
    for (let i = 2; i <= n - 2; i++) { let up = 0, dn = 0; for (let j = 0; j < m; j++) { const l1 = at(i - 2, j), l2 = at(i - 4, j), r1 = at(i + 1, j), r2 = at(i + 3, j), l = ok(l1) ? l1 + (ok(l2) && Math.abs(l1 - l2) < 2.2 * S ? (l1 - l2) * 0.75 : 0) : at(i - 1, j), q = ok(r1) ? r1 + (ok(r2) && Math.abs(r1 - r2) < 2.2 * S ? (r1 - r2) * 0.75 : 0) : at(i, j); if (!ok(l) || !ok(q)) continue; if (q - l > 1.1) up++; else if (l - q > 1.1) dn++; } const len = Math.max(up, dn) * S; if (len >= 4) cand.push([len, i]); }
    cand.sort((x, y) => y[0] - x[0]); const got = []; for (const [len, i] of cand) { if (got.some((g) => Math.abs(g - i) * S < 2.6)) continue; got.push(i); if (got.length > 7) break; const x0 = (ax ? b : a) + i * S; let best = x0, bc = Infinity; const near = Q.map((q, k) => [q[ax], z[k]]).filter((q) => Math.abs(q[0] - x0) < 3.5);   // the exact place: where the two sides fit best
      for (let x = x0 - 2; x <= x0 + 2; x += 0.25) { const A = [], B = []; for (const q of near) (q[0] < x ? A : B).push(q[1]); if (A.length < 4 || B.length < 4) continue; const ma = mid(A), mb = mid(B); let s = 0; for (const v of A) s += Math.min(2, Math.abs(v - ma)); for (const v of B) s += Math.min(2, Math.abs(v - mb)); if (s < bc) { bc = s; best = x; } }
      let dd = 1.3; for (const l of L[ax]) if (Math.abs(l - best) < dd) { dd = Math.abs(l - best); best = l; } out.push({ axis: ax, at: best, len, th: fit.th, o: fit.o }); }
  }
  return out.sort((x, y) => y.len - x.len);
}
