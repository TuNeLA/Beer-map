// PintsNow: Lantmäteriet stores ONE house as many parts (a mall = 5 polygons, a row house = 8, a villa + its porch = 3).
// Drawn part by part they stand inside and against each other: walls in walls, steps that do not exist, flicker where two
// roofs have the same height. Owner 1 Jan 2027: "There shouldn't be buildings within buildings. If they are multiple
// buildings inside of one, they should be a merged solid."
// This module makes clean solids from the parts:
//   1. Parts that share a wall (contact >= MIN_CONTACT metres, gap <= GAP) are neighbours. A touching corner is not a wall.
//   2. Neighbours of about the same height (difference <= STEP) become ONE solid (union, small gaps closed, one height = the
//      area-weighted mean). A part that is mostly surrounded (>= ENCLOSED of its wall) always joins its big neighbour.
//   3. Neighbours that really differ in height (a garage on a villa) stay two solids: the lower one is cut where the higher one
//      stands, then reaches LAP metres in under it. So two roofs never lie in the same place, and no slit of light shows.
//   4. Outlines are simplified AFTER the merge (so shared walls cannot drift apart), courtyards stay open as holes.
// Input and output: metres (SWEREF 99 TM). Clipper 6.4.2 (Boost licence, scripts/vendor) works on whole millimetres.
import { createRequire } from "node:module";
const C = createRequire(import.meta.url)("./vendor/clipper-6.4.2.cjs");

export const GAP = 0.35, MIN_CONTACT = 1.0, STEP = 3, ENCLOSED = 0.55, LAP = 0.4, MIN_HOLE = 9, MIN_PART = 4, TOL = 0.22;
const S = 1000, { ctIntersection: I, ctUnion: U, ctDifference: X } = C.ClipType, NZ = C.PolyFillType.pftNonZero;

/* ---------- small geometry (rings = [[x, y]…] in metres, first point not repeated) ---------- */
export function ringArea(r) { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; }
const perim = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
const open = (r) => (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r.slice(0, -1) : r);
// a "multi" = list of { outer, holes } ; Clipper paths: outer counter-clockwise, holes clockwise
function toPaths(m, o) {
  const P = [], put = (r, ccw) => { const q = r.map((p) => ({ X: Math.round((p[0] - o[0]) * S), Y: Math.round((p[1] - o[1]) * S) })); if (C.Clipper.Area(q) > 0 !== ccw) q.reverse(); P.push(q); };
  for (const g of m) { put(g.outer, true); for (const h of g.holes) put(h, false); }
  return P;
}
function fromTree(tree, o) {
  const out = [], back = (c) => c.map((p) => [p.X / S + o[0], p.Y / S + o[1]]);
  (function walk(n) { for (const c of n.Childs()) { if (!c.IsHole()) out.push({ outer: back(c.Contour()), holes: c.Childs().map((h) => back(h.Contour())) }); walk(c); } })(tree);
  return out;
}
function bool(type, A, B) {
  const c = new C.Clipper(), t = new C.PolyTree(); c.StrictlySimple = true;
  c.AddPaths(A, C.PolyType.ptSubject, true); if (B) c.AddPaths(B, C.PolyType.ptClip, true);
  c.Execute(type, t, NZ, NZ); return t;
}
const treePaths = (t) => C.Clipper.PolyTreeToPaths(t);
function offset(P, d) { const co = new C.ClipperOffset(3, 0.02 * S), out = new C.Paths(); co.AddPaths(P, C.JoinType.jtMiter, C.EndType.etClosedPolygon); co.Execute(out, d * S); return out; }
const pathsArea = (P) => P.reduce((s, p) => s + C.Clipper.Area(p), 0) / (S * S);
export const multiArea = (m) => m.reduce((s, g) => s + Math.abs(ringArea(g.outer)) - g.holes.reduce((t, h) => t + Math.abs(ringArea(h)), 0), 0);

// Douglas–Peucker for a closed ring: starts at the two points that lie farthest apart, so the start point is not special.
export function simplifyRing(r, tol) {
  if (r.length <= 4) return r;
  let a = 0, b = 0, best = -1;
  for (let i = 1; i < r.length; i++) { const d = Math.hypot(r[i][0] - r[0][0], r[i][1] - r[0][1]); if (d > best) { best = d; a = i; } }
  best = -1; for (let i = 0; i < r.length; i++) { const d = Math.hypot(r[i][0] - r[a][0], r[i][1] - r[a][1]); if (d > best) { best = d; b = i; } }
  const q = r.slice(a).concat(r.slice(0, a)), m = (b - a + r.length) % r.length, keep = new Set([0, m]), n = q.length;
  const st = [[0, m], [m, n]];
  while (st.length) {
    const [s, e] = st.pop(), A = q[s], B = q[e % n], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy); let md = 0, mi = -1;
    for (let i = s + 1; i < e; i++) { const d = L ? Math.abs((q[i][0] - A[0]) * dy - (q[i][1] - A[1]) * dx) / L : Math.hypot(q[i][0] - A[0], q[i][1] - A[1]); if (d > md) { md = d; mi = i; } }
    if (md > tol && mi > 0) { keep.add(mi); st.push([s, mi], [mi, e]); }
  }
  const out = [...keep].sort((x, y) => x - y).map((i) => q[i]);
  return out.length >= 3 ? out : r;
}

/* ---------- which parts share a wall? ---------- */
function gridPairs(parts, pad) {
  const G = 40, g = new Map(), pairs = new Set();
  parts.forEach((p, i) => {
    const [x0, y0, x1, y1] = p.bb;
    for (let x = Math.floor((x0 - pad) / G); x <= Math.floor((x1 + pad) / G); x++) for (let y = Math.floor((y0 - pad) / G); y <= Math.floor((y1 + pad) / G); y++) {
      const k = x + "_" + y, l = g.get(k) || g.set(k, []).get(k);
      for (const j of l) { const q = parts[j].bb; if (x0 - pad <= q[2] && q[0] <= x1 + pad && y0 - pad <= q[3] && q[1] <= y1 + pad) pairs.add(j + "," + i); }
      l.push(i);
    }
  });
  return [...pairs].map((s) => s.split(",").map(Number));
}
function contact(a, b) {   // metres of shared wall (0 = none): the overlap of two bands of GAP/2 is about GAP wide
  const o = [a.bb[0], a.bb[1]], A = offset(toPaths(a.g, o), GAP / 2), B = offset(toPaths(b.g, o), GAP / 2);
  return pathsArea(treePaths(bool(I, A, B))) / GAP;
}

/* ---------- parts -> solids ----------
   parts: [{ rings: [outer, hole…] (metres), h, c, t }] -> [{ g: { outer, holes }, h, c, n (parts in it) }] */
export function mergeParts(list) {
  const parts = list.map((p) => {
    const r = p.rings.map(open), bb = [1e12, 1e12, -1e12, -1e12];
    for (const q of r[0]) { bb[0] = Math.min(bb[0], q[0]); bb[1] = Math.min(bb[1], q[1]); bb[2] = Math.max(bb[2], q[0]); bb[3] = Math.max(bb[3], q[1]); }
    const g = [{ outer: r[0], holes: r.slice(1) }];
    return { g, bb, h: p.h, c: p.c, m2: multiArea(g), per: perim(r[0]) };
  });
  const near = new Map(), root = parts.map((_, i) => i), find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  for (const [i, j] of gridPairs(parts, GAP)) {
    const w = contact(parts[i], parts[j]); if (w < Math.min(MIN_CONTACT, 0.25 * Math.min(parts[i].per, parts[j].per))) continue;
    (near.get(i) || near.set(i, new Map()).get(i)).set(j, w); (near.get(j) || near.set(j, new Map()).get(j)).set(i, w);
    root[find(i)] = find(j);
  }
  const groups = new Map(); parts.forEach((_, i) => { const k = find(i); (groups.get(k) || groups.set(k, []).get(k)).push(i); });
  const out = [], stat = { parts: parts.length, groups: groups.size, merged: 0, stepped: 0 };
  for (const ids of groups.values()) {
    const regs = ids.length === 1 ? [region(parts, ids)] : regions(parts, ids, near);
    stat.merged += ids.length - regs.length; if (regs.length > 1) stat.stepped += regs.length;
    for (const s of solids(regs)) out.push(s);
  }
  return { solids: out, stat };
}
function region(parts, ids) {
  const m2 = ids.reduce((s, i) => s + parts[i].m2, 0), big = ids.reduce((a, b) => (parts[b].m2 > parts[a].m2 ? b : a));
  return { ids, m2, h: ids.reduce((s, i) => s + parts[i].h * parts[i].m2, 0) / m2, c: parts[big].c, parts: ids.map((i) => parts[i]) };
}
// grow regions: always join the pair with the smallest height difference first
function regions(parts, ids, near) {
  let regs = ids.map((i) => region(parts, [i]));
  const wall = (a, b) => a.ids.reduce((s, i) => s + b.ids.reduce((t, j) => t + ((near.get(i) && near.get(i).get(j)) || 0), 0), 0);
  for (;;) {
    let best = null;
    for (let a = 0; a < regs.length; a++) for (let b = a + 1; b < regs.length; b++) {
      const w = wall(regs[a], regs[b]); if (!w) continue;
      const sm = regs[a].m2 < regs[b].m2 ? regs[a] : regs[b], per = sm.parts.reduce((s, p) => s + p.per, 0), d = Math.abs(regs[a].h - regs[b].h);
      const inside = w / per >= ENCLOSED, cost = inside ? -1 : d; if (!inside && d > STEP) continue;
      if (!best || cost < best.cost) best = { a, b, cost };
    }
    if (!best) return regs;
    const A = regs[best.a], B = regs[best.b], n = region(parts, A.ids.concat(B.ids));
    if (best.cost < 0) n.h = A.m2 > B.m2 ? A.h : B.h;   // a part inside an other house takes that house's height
    regs = regs.filter((_, i) => i !== best.a && i !== best.b).concat(n);
  }
}
// regions of one group -> solids: tallest first; a lower one is cut by the taller ones, then laps LAP metres in under them
function solids(regs) {
  const o = [regs[0].parts[0].bb[0], regs[0].parts[0].bb[1]], out = []; let taken = null;
  regs.sort((a, b) => b.h - a.h || b.m2 - a.m2);
  for (const r of regs) {
    const P = []; for (const p of r.parts) P.push(...toPaths(p.g, o));
    let t = bool(U, P);
    if (r.parts.length > 1) { t = bool(U, offset(treePaths(t), GAP / 2 + 0.01)); t = bool(U, offset(treePaths(t), -GAP / 2 - 0.01)); }   // close the small gaps between the parts
    if (taken) {
      const cut = treePaths(bool(X, treePaths(t), taken)); if (pathsArea(cut) < MIN_PART) continue;
      const lap = treePaths(bool(I, offset(cut, LAP), taken)); t = bool(U, cut.concat(lap));
    }
    const P2 = treePaths(t); taken = taken ? treePaths(bool(U, taken.concat(P2))) : P2;
    for (const g of fromTree(t, o)) {
      const outer = simplifyRing(g.outer, TOL); if (Math.abs(ringArea(outer)) < MIN_PART) continue;
      out.push({ g: { outer, holes: g.holes.map((h) => simplifyRing(h, TOL)).filter((h) => h.length >= 3 && Math.abs(ringArea(h)) >= MIN_HOLE) }, h: r.h, c: r.c, n: r.parts.length });
    }
  }
  return out;
}
