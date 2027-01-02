// The triangles of the houses (js/housemesh.js): true roofs, closed walls, the format that js/houses-gl.js reads.
import test from "node:test";
import assert from "node:assert/strict";
import { loadScript } from "./load.mjs";
import { encodeTile, decodeTile, houseZ, frame, KY } from "../../scripts/lm-tile.mjs";

const KEY = "3007_379", F = frame(KEY), O = { lng: F.w + 300 / F.kx, lat: F.s + 300 / KY }, M = loadScript("js/housemesh.js").HOUSEMESH, T = loadScript("js/housetiles.js").HOUSETILES;
const skin = () => ({ wall: [150, 50, 40], roof: [60, 60, 70], foot: [120, 120, 120], trim: [240, 240, 240], lamp: 2, lit: 0.25, glow: 0.5 });
const rot = (r, a, o) => { const c = Math.cos(a), s = Math.sin(a); return r.map(([x, y]) => [o[0] + x * c - y * s, o[1] + x * s + y * c]); };
function one(k, va, a, L, W, extra = {}) { const ring = rot([[0, 0], [L, 0], [L, W], [0, W]], a, [300, 300]); return { ring, holes: [], wall: 4, top: 7, guess: false, roof: k === null ? null : { th: a, o: ring[0], list: [{ u0: 0, v0: 0, u1: L, v1: W, k, var: va, e: 4, t: k ? 7 : 7 }] }, ...extra }; }
const feats = (hs) => { const b = encodeTile(hs); return { f: T.decode(new Uint8Array(b), KEY).features, h: decodeTile(b) }; };
function tris(m) { const I = new Int16Array(m.buf), N = new Int8Array(m.buf), U = new Uint16Array(m.buf), B = new Uint8Array(m.buf), out = []; for (let i = 0; i < m.n; i += 3) { const p = [0, 1, 2].map((j) => [I[(i + j) * 12] / 16, I[(i + j) * 12 + 1] / 16, I[(i + j) * 12 + 2] / 16]); out.push({ p, part: I[i * 12 + 3], n: [N[i * 24 + 8] / 127, N[i * 24 + 9] / 127, N[i * 24 + 10] / 127], uv: [0, 1, 2].map((j) => [U[(i + j) * 12 + 6] / 256, U[(i + j) * 12 + 7] / 256]), rgb: [B[i * 24 + 16], B[i * 24 + 17], B[i * 24 + 18]], kind: B[i * 24 + 23], lit: B[i * 24 + 21] }); } return out; }
const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function topAt(L, x, y) { let z = 0; for (const t of L) { const [a, b, c] = t.p, d = cr(a, b, c); if (Math.abs(d) < 1e-6) continue; const q = [x, y], u = cr(q, b, c) / d, v = cr(a, q, c) / d, w = 1 - u - v; if (u > -1e-3 && v > -1e-3 && w > -1e-3) z = Math.max(z, u * a[2] + v * b[2] + w * c[2]); } return z; }

test("housemesh: every kind of roof, in every direction, has the height that the tile says", () => {
  for (let k = 0; k < 15; k++) for (const va of [0, 1, 2, 3]) for (const [a, L, W] of [[0.3, 14, 8], [2.1, 9, 11]]) {
    const { f, h } = feats([one(k, va, a, L, W)]), m = M.build([{ f: f[0] }], skin, { ...O, near: 0 }), t = tris(m), H = h[0], c = Math.cos(H.th), s = Math.sin(H.th);
    for (const [u, v] of [[0.2, 0.2], [0.5, 0.35], [0.8, 0.7], [0.35, 0.9], [0.93, 0.5], [0.06, 0.45], [0.5, 0.52]]) {
      const p = rot([[L * u, W * v]], a, [300, 300])[0], x = p[0] - H.o[0], y = p[1] - H.o[1], want = houseZ(H.wall, H.list, x * c + y * s, -x * s + y * c), got = topAt(t, p[0] - 300, p[1] - 300); assert.ok(Math.abs(want - got) < 0.16, `kind ${k} variant ${va} at ${u},${v}: ${got.toFixed(2)}, the tile says ${want.toFixed(2)}`);
    }
  }
});
test("housemesh: each triangle looks outward and its normal fits; walls reach the ground", () => {
  const { f } = feats([one(1, 0, 0.4, 14, 8), one(3, 0, 0.4, 14, 8), one(9, 0, 0.4, 14, 8), one(11, 0, 0.4, 14, 8), one(14, 2, 0.4, 14, 8)]);
  for (const g of f) { const t = tris(M.build([{ f: g }], skin, { ...O, near: 0 })), mid = rot([[7, 4]], 0.4, [0, 0])[0]; for (const q of t) { if (q.part === 4) continue; const [a, b, c] = q.p, n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])], l = Math.hypot(...n) || 1; assert.ok((n[0] * q.n[0] + n[1] * q.n[1] + n[2] * q.n[2]) / l > 0.97); const g3 = [0, 1, 2].map((i) => (a[i] + b[i] + c[i]) / 3); assert.ok((g3[0] - mid[0]) * q.n[0] + (g3[1] - mid[1]) * q.n[1] + (g3[2] - 2.5) * q.n[2] > 0, "looks inward: part " + q.part + " " + JSON.stringify([f.indexOf(g), q.p, q.n])); } assert.equal(Math.min(...t.flatMap((q) => q.p.map((p) => p[2]))), 0); }
});
test("housemesh: windows are whole numbers on walls, none on a shed; colours, lamps and the bar flag arrive", () => {
  const low = one(1, 0, 0, 5, 4); low.wall = low.roof.list[0].e = 2.4; low.top = low.roof.list[0].t = 3.4; const { f } = feats([one(1, 0, 0, 15.5, 8), low]); f.sort((a, b) => b.properties.h - a.properties.h); const t = tris(M.build([{ f: f[0], bar: 2 }], skin, { ...O, near: 0 })), w = t.filter((q) => q.part === 0); assert.ok(w.length >= 8); assert.equal(Math.max(...w.flatMap((q) => q.uv.map((p) => p[0]))), 5);
  for (const q of w) for (const p of q.uv) assert.equal(p[0] % 1 + p[1] % 1, 0); assert.ok(t.every((q) => q.kind === 18 && q.lit === 64)); assert.deepEqual(w[0].rgb, [150, 50, 40]); assert.equal(f[1].properties.c, "k"); assert.equal(tris(M.build([{ f: f[1] }], skin, { ...O, near: 0 })).filter((q) => q.part === 0).length, 0);
});
test("housemesh: the coat of a bar covers only its part of the house, 12 cm outside", () => {
  const { f } = feats([one(1, 0, 0, 30, 10)]), part = [[0, 0], [12, 0], [12, 10], [0, 10], [0, 0]].map(([x, y]) => [F.w + (300 + x) / F.kx, F.s + (300 + y) / KY]), X = tris(M.build([{ f: f[0], bar: 1, part }], skin, { ...O, near: 0 })).flatMap((q) => q.p); assert.ok(Math.min(...X.map((p) => p[0])) < -0.05 && Math.max(...X.map((p) => p[0])) < 12.35); assert.ok(Math.max(...X.map((p) => p[2])) > 7.05 && Math.min(...X.map((p) => p[1])) < -0.08);
});
test("housemesh: an old house without blocks still gets a roof; holes and crooked outlines are closed", () => {
  const ring = rot([[0, 0], [12, 0], [12, 8], [0, 8], [0, 0]], 0.2, [300, 300]).map((p) => [F.w + p[0] / F.kx, F.s + p[1] / KY]), t = tris(M.build([{ f: { type: "Feature", properties: { h: 7, r: 1, c: "b" }, geometry: { type: "Polygon", coordinates: [ring] } } }], skin, { ...O, near: 0 })); assert.ok(Math.abs(topAt(t, ...rot([[6, 4]], 0.2, [0, 0])[0]) - 7) < 0.1); assert.ok(topAt(t, ...rot([[6, 0.5]], 0.2, [0, 0])[0]) < 5.6);
  const r = [[0, 0], [30, 0], [30, 20], [0, 20]], hole = [[8, 6], [8, 14], [22, 14], [22, 6]], e = M._ears(M._bridge(r, [hole])), A = e.reduce((s, q) => s + cr(q[0], q[1], q[2]) / 2, 0); assert.ok(Math.abs(A - (600 - 112)) < 0.5, String(A)); const star = Array.from({ length: 20 }, (_, i) => { const q = i % 2 ? 4 : 10; return [q * Math.cos(i * Math.PI / 10), q * Math.sin(i * Math.PI / 10)]; }), s2 = star.reduce((s, p, i) => { const b = star[(i + 1) % 20]; return s + (p[0] * b[1] - b[0] * p[1]) / 2; }, 0); assert.ok(Math.abs(M._ears(star).reduce((s, q) => s + cr(q[0], q[1], q[2]) / 2, 0) - s2) < 0.01);
});
