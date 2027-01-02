// PintsNow: all outlines of a kommun -> finished houses for the map (scripts/lm-sweden.mjs build).
// 1. The height of every part: from laser points, else from the height map (--heights), else a guess from kind and size.
// 2. Parts of one house become one solid (lm-merge.mjs). With laser heights we see real steps: a garage stays lower than the villa. Big town
//    houses that stand wall to wall stay houses of their own when their roofs differ (a street of houses, not one block).
// 3. The roof: fitted to the points (lm-rooffit.mjs). Two levels in one outline are cut apart. No points = a guess that looks like the real
//    ones (small roofs on small houses, not 3.5 m on everything), and the tile says that it is a guess.
// 4. The house goes into the flat system of its map tile. Nothing else of it is kept.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { sweref99tmToWgs84 } from "./lm-buildings.mjs";
import { mergeParts, clipToBox, cutOutBox, ringArea, ringGap } from "./lm-merge.mjs";
import { open, blocks, turn } from "./lm-blocks.mjs";
import { readPnl, partHeight, pointsIn, groundOf, fitHouse, levelCut, lowPart, stepLines, finish } from "./lm-rooffit.mjs";
import { frame, keyOf, KY } from "./lm-tile.mjs";

const around = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);   // metres round an outline
const box = (r) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const p of r) { if (p[0] < a) a = p[0]; if (p[0] > c) c = p[0]; if (p[1] < b) b = p[1]; if (p[1] > d) d = p[1]; } return [a, b, c, d]; };
/* ---------- laser files, the last 8 stay in memory ---------- */
export function laserStore(dir) {
  const have = new Map(), LT = 2500, get = (k) => { if (have.has(k)) { const t = have.get(k); have.delete(k); have.set(k, t); return t; } const f = dir && join(dir, k + ".pnl"); let t = null; if (f && existsSync(f)) try { t = readPnl(readFileSync(f)); } catch { t = null; } have.set(k, t); if (have.size > 8) have.delete(have.keys().next().value); return t; };
  return (bb) => { const o = []; if (!dir) return o; for (let y = Math.floor((bb[1] - 4) / LT); y <= Math.floor((bb[3] + 4) / LT); y++) for (let x = Math.floor((bb[0] - 4) / LT); x <= Math.floor((bb[2] + 4) / LT); x++) { const t = get(y * 25 + "_" + x * 25); if (t) o.push(t); } return o; };
}

/* ---------- a roof without points ---------- */
const hash = (x, y) => { const v = Math.abs(Math.sin(Math.round(x) * 12.9898 + Math.round(y) * 78.233) * 43758.5453); return v - Math.floor(v); };
// What 21 242 measured houses in Dalarna say (lm-sweden.mjs learn, 2 Jan 2027): height of the walls, middle value, by kind and size of the house.
const SIZES = [14, 30, 55, 95, 155, 280, 650, 1800], WALLS = { house: [2.9, 3, 4, 4.3, 3.6, 3.3, 3.3, 3.6], apartments: [2.7, 3.1, 3.3, 5.8, 6.3, 7.2, 9.1, 9.3], k: [2.3, 2.5, 2.6, 2.7, 2.9, 3.3, 4.3, 5.8], o: [2.5, 2.8, 2.8, 3, 3.3, 3.8, 4.2, 5], e: [2.5, 2.8, 3, 3.2, 3.5, 4, 4.6, 5.5], i: [2.7, 3.3, 3.5, 3.5, 3.7, 4.2, 4.6, 5.7], s: [2.9, 3.2, 3.6, 4.1, 4.7, 4.7, 4.8, 5], v: [3.2, 3.2, 3.3, 4.1, 5, 5, 5, 5] };
const group = (c, t) => (c === "b" ? (t === "apartments" ? t : "house") : WALLS[c] ? c : "o");
export function guessWall(c, t, m2) { const T = WALLS[group(c, t)], x = Math.log(Math.max(1, m2)); for (let i = 0; i < 8; i++) { const b = Math.log(SIZES[i]); if (x <= b) { if (!i) return T[0]; const a = Math.log(SIZES[i - 1]); return T[i - 1] + ((T[i] - T[i - 1]) * (x - a)) / (b - a); } } return T[7]; }
// kind of roof and slope (rise for one metre) ; w = depth of the main block, r = steady number 0-1. Most roofs in Sweden are gables, also on garages and shops.
export function guessRoof(c, t, m2, w, r) {
  if (t === "church" && m2 >= 40) return { k: 1, sl: 0.95 };
  if (m2 < 10 || w < 1.8) return { k: 0 };
  if (c === "k" || c === "o" || c === "e") return w > 24 || (m2 < 20 && r < 0.45) ? { k: 0 } : { k: 1, sl: w > 12 ? 0.28 : 0.43 };
  if (c === "b") return w > 22 ? { k: 0 } : { k: m2 > 200 && r < 0.2 ? 3 : 1, sl: w > 13 ? 0.42 : 0.54 };
  if (c === "i") return m2 < 120 || w > 34 || (m2 > 1000 && r < 0.5) ? { k: 0 } : { k: 1, sl: 0.24 };
  return w > 26 || m2 > 1500 || (m2 < 40 && r < 0.5) ? { k: 0 } : { k: m2 > 120 && r < 0.2 ? 3 : 1, sl: w > 13 ? 0.38 : 0.5 };
}
// the middle height of the whole roof of a part (what partHeight() measures), for the merge
const guessMid = (c, t, m2) => guessWall(c, t, m2) + (m2 < 10 ? 0 : 0.11 * Math.min(14, Math.sqrt(m2)));
function guess(ring, holes, s, B) {
  const m2 = Math.abs(ringArea(ring)) - holes.reduce((q, h) => q + Math.abs(ringArea(h)), 0), m = B.list[0], w = m ? Math.min(m.u1 - m.u0, m.v1 - m.v0) : 99, r = hash(ring[0][0], ring[0][1]), g = m ? guessRoof(s.c, s.t, m2, w, r) : { k: 0 };
  const rise = g.k ? (g.sl * w) / 2 : 0, low = 1.9, wall = Math.max(low, s.k === "L" ? s.h - rise / 2 : s.k === "N" ? s.h - rise : guessWall(s.c, s.t, m2)), list = [];
  if (g.k) for (const b of B.list) { const A = b.u1 - b.u0, H = b.v1 - b.v0, a = A >= H ? 1 : 0; list.push({ k: g.k === 3 ? (a ? 3 : 4) : a ? 1 : 2, var: 0, e: wall, t: wall + (g.sl * Math.min(A, H)) / 2, u0: b.u0, v0: b.v0, u1: b.u1, v1: b.v1, n: 0, s: 0, inl: 0 }); }
  const h = list.length ? finish(list, B, [], []) : { th: B.th, o: B.o, wall, top: wall, list: [], n: 0, err: 0, inl: 0 }; h.guess = true; return h;
}

/* ---------- one solid -> one or more houses in metres ---------- */
export function cutAt(g, cut) {   // { outer, holes } -> the two sides of a straight cut, or the inside and the outside of a box
  const T = { outer: turn(g.outer, cut.th, cut.o), holes: g.holes.map((h) => turn(h, cut.th, cut.o)) }, F = 1e5, c = Math.cos(cut.th), s = Math.sin(cut.th), back = (r) => r.map(([u, v]) => [cut.o[0] + u * c - v * s, cut.o[1] + u * s + v * c]);
  if (cut.box) return [...clipToBox(T, cut.box), ...cutOutBox(T, cut.box)].map((x) => ({ outer: back(x.outer), holes: x.holes.map(back) }));
  const sides = cut.axis ? [[-F, -F, F, cut.at], [-F, cut.at, F, F]] : [[-F, -F, cut.at, F], [cut.at, -F, F, F]]; return sides.flatMap((b) => clipToBox(T, b)).map((x) => ({ outer: back(x.outer), holes: x.holes.map(back) }));
}
const ccw = (r) => (ringArea(r) > 0 ? r : r.slice().reverse());
function fitG(g, store) { const ring = ccw(g.outer), bb = box(ring), T = store(bb); if (!T.length) return null; const gr = groundOf(T, ring); if (gr === null) return null; const P = pointsIn(T, ring, bb), f = fitHouse(ring, g.holes, P, gr); return { g: { outer: ring, holes: g.holes }, P, gr, f }; }
// A large house with many levels (a shopping centre, a school, a quarter of a town): cut it along the steps of its roof, again and again, as long as
// the pieces fit the points clearly better than the whole. Then flat pieces of the same height that touch become one again.
export function pieces(x, store) {
  const done = [], todo = [x]; let tries = 0;
  while (todo.length) {
    const a = todo.pop(), m2 = Math.abs(ringArea(a.g.outer)); if (!a.f || m2 < 60 || a.f.cost < 0.22 || tries > 60 || done.length + todo.length > 24) { done.push(a); continue; } let best = null;
    for (const c of stepLines(a.g.outer, a.g.holes, a.P, a.gr, a.f).slice(0, 5)) {
      tries++; const p = cutAt(a.g, c).filter((q) => Math.abs(ringArea(q.outer)) > 5); if (p.length < 2) continue; const F = p.map((q) => fitG(q, store)); let s = 0, n = 0; for (const q of F) { const k = q && q.f ? q.f.n : 0; s += k * (q && q.f ? q.f.cost : 0); n += k; } if (n < 0.8 * a.f.n) continue; const cost = s / n; if (!best || cost < best.cost) best = { cost, F }; if (cost < 0.15) break;
    }
    if (best && best.cost < a.f.cost * 0.86 && a.f.cost - best.cost > 0.04) { for (const q of best.F) if (q) { if (q.f) todo.push(q); else done.push(q); } } else done.push(a);
  }
  if (done.length < 2) return null; const flat = done.filter((d) => d.f && !d.f.list.some((b) => b.k)), rest = done.filter((d) => !flat.includes(d)); if (flat.length < 2) return done;
  const m = mergeParts(flat.map((d) => ({ rings: [d.g.outer, ...d.g.holes], h: d.f.wall, c: "", t: "" })), { step: () => 0.45 }).solids; if (m.length === flat.length) return done; return rest.concat(m.map((q) => fitG(q.g, store) || { g: q.g, f: null }));
}
function shape(g, s, store, out, depth, x = fitG(g, store)) {
  const ring = x ? x.g.outer : ccw(g.outer); let f = x ? x.f : null;
  if (f && depth === 0 && f.cost > 0.24 && Math.abs(ringArea(ring)) > 140) { const p = pieces(x, store); if (p) { for (const q of p) shape(q.g, s, store, out, 2, q.P ? q : undefined); return; } }
  if (f && depth < 4) { const cut = levelCut(ring, g.holes, x.P, x.gr, f) || lowPart(ring, g.holes, x.P, x.gr, f); if (cut) { const p = cutAt({ outer: ring, holes: g.holes }, cut).filter((q) => Math.abs(ringArea(q.outer)) > 6); if (p.length > 1) { for (const q of p) shape(q, s, store, out, depth + 1); return; } } }
  if (!f || !f.sure) { const h = f ? { ...s, h: Math.max(1.9, f.mid), k: "L" } : s; f = guess(ring, g.holes, h, blocks(ring, g.holes)); f.half = h.k === "L"; }
  out.push({ ring, holes: g.holes, f, c: s.c });
}

/* ---------- parts -> houses by map tile ---------- */
const STEP = (a, b) => { const L = a.parts[0].k === "L" && b.parts[0].k === "L", big = Math.min(a.m2, b.m2) > 150 && Math.min(a.h, b.h) > 7; return L ? (big ? 0.8 : 1.5) : a.parts[0].k === "N" || b.parts[0].k === "N" ? 3 : 2; };
// The work is cut into units of one laser tile (2.5 km), so that a program that may only run for some minutes can stop between two units. A unit also
// gets the parts up to MARGIN metres outside, so a house on its edge is whole; it gives only the houses with their middle inside.
export const UNIT = 2500, MARGIN = 200;
export function unitsOf(raw, keep) {   // -> Map "N_E" -> { own: [part], guest: [part] }
  const U = new Map(), at = (k) => U.get(k) || U.set(k, { own: [], guest: [] }).get(k); let dropped = 0;
  for (const p of raw) {
    const r = open(p.m[0]), m2 = Math.abs(ringArea(r)); if (m2 < 8 || m2 > 250000 || (m2 < 40 && m2 / around(r) < 0.5)) { dropped++; continue; } const bb = box(r), x = (bb[0] + bb[2]) / 2, y = (bb[1] + bb[3]) / 2, w = keep ? sweref99tmToWgs84(x, y) : null; if (keep && !keep(keyOf(w[0], w[1]))) { dropped++; continue; }
    const q = { rings: p.m.map(open), bb, m2, c: p.c, t: p.t }, ux = Math.floor(x / UNIT), uy = Math.floor(y / UNIT); at(uy * 25 + "_" + ux * 25).own.push(q);
    for (let j = Math.floor((y - MARGIN) / UNIT); j <= Math.floor((y + MARGIN) / UNIT); j++) for (let i = Math.floor((x - MARGIN) / UNIT); i <= Math.floor((x + MARGIN) / UNIT); i++) if (i !== ux || j !== uy) at(j * 25 + "_" + i * 25).guest.push(q);
  }
  for (const [k, u] of U) if (!u.own.length) U.delete(k); return { units: new Map([...U].sort((a, b) => (a[0] < b[0] ? -1 : 1))), dropped };
}
// a small solid that stands against a much larger one is a part of that house (a garage, a low shop, a stair tower): it gets the same colours
function owners(solids) {
  const G = new Map(); for (const s of solids) { s.m2 = Math.abs(ringArea(s.g.outer)); (G.get(s.grp) || G.set(s.grp, []).get(s.grp)).push(s); }
  for (const l of G.values()) { if (l.length < 2) continue; l.sort((a, b) => b.m2 - a.m2); const X = l.map((s) => box(s.g.outer)); for (let i = 1; i < l.length; i++) { const s = l[i], b = X[i]; for (let j = 0; j < i; j++) { const t = l[j], c = X[j]; if (s.m2 > 0.45 * t.m2) break; if (c[0] > b[2] + 1 || c[2] < b[0] - 1 || c[1] > b[3] + 1 || c[3] < b[1] - 1 || ringGap(s.g.outer, t.g.outer) > 0.5) continue; s.of = t.of || t; break; } } }
}
export function makeHouses(key, unit, env) {
  const [N, E] = key.split("_").map((v) => +v * 100), t0 = Date.now(), parts = unit.own.concat(unit.guest), st = { parts: unit.own.length, laser: 0, solids: 0, houses: 0, fitted: 0, half: 0, guess: 0, kinds: {}, err: [], learn: [], worst: [], trouble: [], ms: [] };
  for (const p of parts) { const T = env.store(p.bb), h = T.length ? partHeight(T, p.rings[0], p.bb) : null; if (h !== null) { p.h = Math.max(1.8, h); p.k = "L"; st.laser++; } else { const n = env.height ? env.height(p) : null; p.h = n || guessMid(p.c, p.t, p.m2); p.k = n ? "N" : "G"; } }
  st.ms.push(Date.now() - t0); let solids; try { solids = mergeParts(parts, { step: STEP }).solids; } catch (e) { st.trouble.push("merge: " + e.message); solids = parts.map((p, i) => ({ g: { outer: ringArea(p.rings[0]) > 0 ? p.rings[0] : p.rings[0].slice().reverse(), holes: p.rings.slice(1) }, h: p.h, c: p.c, t: p.t, parts: [p], grp: i })); }   // never lose a town for one outline
  st.ms.push(Date.now() - t0); const tiles = new Map(), first = new Map(); owners(solids);
  for (const s of solids) {
    s.bb = box(s.g.outer); const mx = (s.bb[0] + s.bb[2]) / 2, my = (s.bb[1] + s.bb[3]) / 2; if (mx < E || mx >= E + UNIT || my < N || my >= N + UNIT || (s.m2 < 40 && s.m2 / around(s.g.outer) < 0.5)) continue; st.solids++;   // the last rule: a thin strip that a cut has left
    const out = [], c = sweref99tmToWgs84(mx, my), k = keyOf(c[0], c[1]), F = frame(k), to = (p) => { const w = sweref99tmToWgs84(p[0], p[1]); return [(w[0] - F.w) * F.kx, (w[1] - F.s) * KY]; }; try { shape(s.g, s, env.store, out, 0); } catch (e) { st.trouble.push("roof: " + e.message); out.length = 0; try { shape(s.g, s, () => [], out, 9); } catch { continue; } }
    for (const h of out) {
      const f = h.f, o = to(f.o), e = to([f.o[0] + 30 * Math.cos(f.th), f.o[1] + 30 * Math.sin(f.th)]), th = Math.atan2(e[1] - o[1], e[0] - o[0]), m2 = Math.abs(ringArea(h.ring)), flat = !f.list.some((b) => b.k), rim = flat && !f.list.length && m2 > 250 && f.wall > 5.5;
      const H = {}; if (!first.has(s)) first.set(s, H); H.of = first.get(s) !== H ? first.get(s) : s.of || null;   // s.of: see the end
      (tiles.get(k) || tiles.set(k, []).get(k)).push(Object.assign(H, { ring: h.ring.map(to), holes: h.holes.map((r) => r.map(to)), wall: f.wall, top: f.top, guess: !!f.guess, roof: f.list.length ? { th, o, list: f.list } : rim ? "rim" : null }));
      if (!f.guess && m2 > 9) { const B = blocks(h.ring, h.holes), b = B.list[0]; if (b) { const A = b.u1 - b.u0, W2 = b.v1 - b.v0, pit = f.list.find((x) => x.k), ug = guess(h.ring, h.holes, { c: s.c, t: s.t, h: 0, k: "G" }, B), gp = ug.list.find((x) => x.k), al = [1, 3, 5, 6, 9, 11]; st.learn.push([s.c, s.t, Math.round(m2), +Math.min(A, W2).toFixed(1), +Math.max(A, W2).toFixed(1), +f.wall.toFixed(1), +f.top.toFixed(1), pit ? pit.k : 0, pit ? (al.includes(pit.k) === A >= W2 ? 1 : 0) : 2, +ug.wall.toFixed(1), +ug.top.toFixed(1), gp ? gp.k : 0]); } }
      if (!f.guess && m2 > 150 && f.err > 0.5) st.worst.push([+f.err.toFixed(2), Math.round(m2), +c[1].toFixed(5), +c[0].toFixed(5), f.list.map((b) => b.k).join("+") || "0"]);
      st.houses++; if (!f.guess) { st.fitted++; st.err.push(+f.err.toFixed(2)); } else if (f.half) st.half++; else st.guess++; const kd = flat ? (rim ? "rim" : "flat") : String(f.list.find((b) => b.k).k); st.kinds[kd] = (st.kinds[kd] || 0) + 1;
    }
  }
  for (const l of tiles.values()) for (const h of l) if (h.of && !h.of.ring) h.of = first.get(h.of) || null;   // from the solid to its finished house
  st.ms.push(Date.now() - t0); return { tiles, st };
}
