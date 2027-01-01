// PintsNow: which roof does a Lantmäteriet solid get, and can Mapbox's roof generator really make it?
// The app draws the houses with mapbox-gl's "building" layer (js/houses3d.js). That layer SKIPS a house without a word when
//   - the outline has a hole, - the house crosses an edge of its z14 tile by more than 163/8192 of the tile, or
//   - the generator gives an empty mesh. A skipped house = a missing house (owner 1 Jan 2027: "It's not showing all the buildings").
// So this file runs the SAME generator (WASM) on every house when the tiles are made. What it cannot make gets no roof code and
// stays a plain block in the app. Nothing of the WASM goes into git or into the app's own files.
import { readFile } from "node:fs/promises";
import { clipToBox } from "./lm-merge.mjs";

export const ROOF = { gabled: 1, hipped: 2, flat: 3, parapet: 4 };
const GEN = { 1: 2, 2: 1, 3: 3, 4: 0 };   // our code -> ROOF_TYPE_* of building_gen
export const Z = 14, EXTENT = 8192, PAD = 163 / EXTENT;

// How square is the outline? 1 = a rectangle (area / area of the smallest box around it, turned with the longest wall).
export function boxFill(ring, m2) {
  const lat = ring[0][1], kx = 111320 * Math.cos((lat * Math.PI) / 180), ky = 110540, P = ring.map((p) => [(p[0] - ring[0][0]) * kx, (p[1] - ring[0][1]) * ky]);
  let L = 0, a = 0; for (let i = 0; i + 1 < P.length; i++) { const d = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); if (d > L) { L = d; a = Math.atan2(P[i + 1][1] - P[i][1], P[i + 1][0] - P[i][0]); } }
  const c = Math.cos(-a), s = Math.sin(-a); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of P) { const u = x * c - y * s, v = x * s + y * c; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
  const w = Math.min(x1 - x0, y1 - y0), l = Math.max(x1 - x0, y1 - y0);
  return { fill: m2 / Math.max(1, w * l), w, l };
}
// The roof of a solid. h = top of the roof in metres (js/houses3d.js turns it into the wall height).
//   homes (b): gabled; a big block of flats with a shape that is not simple: hipped; a very deep building: flat with a rim
//   sheds and garages (k): flat (a gable is always 3.5 m high, far too much on a 4 m wide shed); a barn (>= 80 m2) gabled
//   churches, schools, halls (s): hipped when slim, else flat with a rim; shops and industry (v, i): flat with a rim
//   a church never gets a flat roof: a gable, or a hip when it is nearly square (12 of 27 were flat, Ulrika kyrka too)
export function roofOf(o) {
  const { fill, w, l } = boxFill(o.ring, o.m2), low = o.h < 5.5;
  if (o.t === "church" && o.m2 >= 40) return w / l > 0.85 ? ROOF.hipped : ROOF.gabled;
  if (o.c === "k" || o.c === "e") return o.m2 >= 80 && o.h >= 5.5 && w <= 16 ? ROOF.gabled : ROOF.flat;
  if (o.c === "b") return low ? ROOF.flat : w > 24 && o.m2 > 900 ? ROOF.parapet : fill > 0.62 || o.m2 < 260 ? ROOF.gabled : ROOF.hipped;
  if (o.c === "s") return low ? ROOF.flat : w <= 18 && o.m2 < 1500 ? ROOF.hipped : ROOF.parapet;
  if (o.c === "v" && o.m2 < 260 && !low) return ROOF.hipped;   // a shop in an old town house
  return o.m2 < 60 || low ? ROOF.flat : ROOF.parapet;
}
// total height -> building-height of the layer. The generator puts a gable or hip 3.5 m on top of walls below 6.5 m, and takes
// it out of higher ones (top = height + 0.5). A rim (parapet) adds 1 m. Same rule in js/houses3d.js (test: roofs.test.mjs).
export function wallH(h, r) { return r === 1 || r === 2 ? (h >= 7.5 ? h - 0.5 : Math.max(2.2, h - 3.5)) : r === 4 ? Math.max(2, h - 1) : h; }

const N = 2 ** Z, tx = (lng) => ((lng + 180) / 360) * N, ty = (lat) => { const s = Math.sin((lat * Math.PI) / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N; };
// tile units of the outline in the ONE z14 tile that holds it (with the small edge that the layer allows), or null
export function inOneTile(ring) {
  const t = ring.slice(0, -1).map((p) => [tx(p[0]), ty(p[1])]);
  const X = Math.floor(Math.min(...t.map((p) => p[0])) + PAD), Y = Math.floor(Math.min(...t.map((p) => p[1])) + PAD);
  for (const p of t) if (p[0] < X - PAD || p[0] > X + 1 + PAD || p[1] < Y - PAD || p[1] > Y + 1 + PAD) return null;
  return t.map((p) => [Math.round((p[0] - X) * EXTENT), Math.round((p[1] - Y) * EXTENT)]);
}
// A house over a tile edge: cut it there. Returns pieces { outer, holes } in lng/lat (each in one tile); they stand wall to wall.
export function cutByTiles(outer, holes) {
  const lat0 = outer[0][1], lng0 = outer[0][0], kx = 111320 * Math.cos((lat0 * Math.PI) / 180), ky = 110540, to = (r) => r.map((p) => [(p[0] - lng0) * kx, (p[1] - lat0) * ky]);
  const back = (r) => { const q = r.map((p) => [Math.round((p[0] / kx + lng0) * 1e7) / 1e7, Math.round((p[1] / ky + lat0) * 1e7) / 1e7]); q.push(q[0]); return q; };
  const lngOf = (x) => (x / N) * 360 - 180, latOf = (y) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / N))) * 180) / Math.PI, g = { outer: to(outer), holes: holes.map(to) };
  const X = outer.map((p) => Math.floor(tx(p[0]))), Y = outer.map((p) => Math.floor(ty(p[1]))), out = [];
  for (let x = Math.min(...X); x <= Math.max(...X); x++) for (let y = Math.min(...Y); y <= Math.max(...Y); y++) {
    const a = to([[lngOf(x), latOf(y + 1)]])[0], b = to([[lngOf(x + 1), latOf(y)]])[0];
    for (const c of clipToBox(g, [a[0], a[1], b[0], b[1]])) out.push({ outer: back(c.outer), holes: c.holes.map(back) });
  }
  return out;
}
// file = building_gen_v1.2.6.wasm -> (solid, roof code) => true when the generator makes a mesh. Without a file: only the tile rule.
export async function roofTester(file, lat) {
  if (!file) return (o) => !!inOneTile(o.ring);
  const x = (await WebAssembly.instantiate(await readFile(file), { a: { a() { throw new Error("building_gen"); }, f() { return 0; }, g() { throw new Error("building_gen"); }, b() {}, c() {}, d() {}, e() {} } })).instance.exports;
  return makeTester(x, (40075016.7 * Math.cos((lat * Math.PI) / 180)) / N / EXTENT);
}
// export letters of building_gen v1.2.6, read in mapbox-gl 3.32.0 (dist/mapbox-gl-dev.js, loadBuildingGen)
function makeTester(x, metre) {
  x.g(); const mem = Object.values(x).find((v) => v instanceof WebAssembly.Memory), STACK = 4096;
  const fn = bind(x), base = fn.malloc(STACK);
  fn.setStyle(1, -1, metre, metre); fn.setAOOptions(0, 0.3); fn.setMetricOptions(0, 16); fn.setStructuralOptions(1); fn.setFacadeClassifierOptions(3);
  const make = (o, roof) => {
    const r = inOneTile(o.ring); if (!r) return false;
    const walls = r.filter((p, i) => { const q = r[(i + 1) % r.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) * metre >= 4; }).length;
    if (r.length * 8 + 8 + walls * 16 > STACK) return false;   // the layer has 4 KB for one house and its walls
    const f = new Float32Array(mem.buffer, base + 8, r.length * 2), ix = new Int32Array(mem.buffer, base, 2), h = wallH(o.h, roof);
    r.slice().reverse().forEach((p, i) => { f[i * 2] = p[0]; f[i * 2 + 1] = p[1]; }); ix[0] = 0; ix[1] = r.length * 2;
    fn.setFacadeOptions(h <= 10 ? 3 : 4, 1); fn.setFauxFacadeOptions(0, 0, 1);
    fn.addFeature(1, 0, 0, h, GEN[roof], base + 8, base, 1);
    return !!fn.generateMesh() && fn.getMeshCount() > 0 && fn.getRingCount() > 0;
  };
  // share of the roof that lies flat (0 = all pitched, 1 = a table). null = no mesh
  make.table = (o, roof) => {
    if (!make(o, roof)) return null; let flat = 0, all = 0;
    for (let m = 0; m < fn.getMeshCount(); m++) {
      const P = new Float32Array(mem.buffer, fn.getPositionsPtr(m), fn.getPositionsLength(m)), I = new Int16Array(mem.buffer, fn.getIndicesPtr(m), fn.getIndicesLength(m));
      for (let i = 0; i + 2 < I.length; i += 3) {
        const v = [0, 1, 2].map((k) => { const q = I[i + k] * 3; return [P[q] * metre, P[q + 1] * metre, P[q + 2]]; }), a = v[1].map((x, k) => x - v[0][k]), b = v[2].map((x, k) => x - v[0][k]);
        const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0], L = Math.hypot(x, y, z); if (L < 1e-6 || Math.abs(z) / L < 0.3) continue;   // a wall
        all += L; if (Math.abs(z) / L > 0.995) flat += L;
      }
    }
    return flat / Math.max(all, 1e-6);
  };
  return make;
}
function bind(x) {
  const L = { setStyle: "h", setAOOptions: "i", setMetricOptions: "j", setStructuralOptions: "k", setFacadeOptions: "l", setFauxFacadeOptions: "m", setFacadeClassifierOptions: "n", addFeature: "o", generateMesh: "q", getMeshCount: "t", getPositionsPtr: "u", getPositionsLength: "v", getIndicesPtr: "E", getIndicesLength: "F", getRingCount: "H", malloc: "K" };
  return Object.fromEntries(Object.entries(L).map(([k, v]) => [k, x[v]]));
}
