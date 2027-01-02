// PintsNow: Lantmäteriet stores ONE house as many parts (a mall = 5 polygons, a row house = 8, a villa + its porch = 3).
// Drawn part by part they stand inside and against each other: walls in walls, steps that do not exist, flicker where two
// roofs have the same height. Owner 1 Jan 2027: "There shouldn't be buildings within buildings. If they are multiple
// buildings inside of one, they should be a merged solid."
// This module makes clean solids from the parts:
//   1. Parts that share a wall (contact >= MIN_CONTACT metres, gap <= GAP) are neighbours. A touching corner is not a wall.
//   2. Neighbours of about the same height (difference <= STEP) become ONE solid (union, small gaps closed, one height = the
//      area-weighted mean). A part that is mostly surrounded (>= ENCLOSED of its wall) or lies half inside always joins its big neighbour.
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
  const out = despike([...keep].sort((x, y) => x - y).map((i) => q[i]), tol);
  return out.length >= 3 ? out : r;
}
// A spike = the wall goes out and straight back (what is left of a thin slit). It is a wall without a room behind it, and the roof
// generator gives up on such a house (75 houses on 1 Jan 2027). Also points that lie (nearly) on each other.
export function despike(r, tol) {
  for (let again = true; again && r.length > 3;) {
    again = false;
    for (let i = 0; i < r.length && r.length > 3; i++) {
      const a = r[(i + r.length - 1) % r.length], b = r[i], c = r[(i + 1) % r.length], ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1], lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
      const thin = Math.abs(ux * vy - uy * vx) / Math.max(lu, lv, 1e-9);   // how far the short leg stands away from the long one
      if (lu < tol * 0.6 || (ux * vx + uy * vy < 0 && thin < tol)) { r = r.slice(0, i).concat(r.slice(i + 1)); again = true; i--; }
    }
  }
  return r;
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
// w = metres of shared wall (0 = none): the overlap of two bands of GAP/2 is about GAP wide. ov = m2 that both parts cover.
function contact(a, b) {
  const o = [a.bb[0], a.bb[1]], pa = toPaths(a.g, o), pb = toPaths(b.g, o), ov = pathsArea(treePaths(bool(I, pa, pb)));
  return { w: Math.max(0, pathsArea(treePaths(bool(I, offset(pa, GAP / 2), offset(pb, GAP / 2)))) - ov) / GAP, ov };
}

/* ---------- parts -> solids ----------
   parts: [{ rings: [outer, hole…] (metres), h, c, t }] -> [{ g: { outer, holes }, h, c, n (parts in it) }] */
// opt.step(a, b) = how many metres of difference two neighbours may have and still be one solid (a, b = { h, m2, ... }); default STEP
export function mergeParts(list, opt = {}) {
  const parts = list.map((p) => {
    const r = p.rings.map(open), bb = [1e12, 1e12, -1e12, -1e12];
    for (const q of r[0]) { bb[0] = Math.min(bb[0], q[0]); bb[1] = Math.min(bb[1], q[1]); bb[2] = Math.max(bb[2], q[0]); bb[3] = Math.max(bb[3], q[1]); }
    const g = [{ outer: r[0], holes: r.slice(1) }];
    return { g, bb, h: p.h, c: p.c, t: p.t || "", m2: multiArea(g), per: perim(r[0]), k: p.k };
  });
  const near = new Map(), root = parts.map((_, i) => i), find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  for (const [i, j] of gridPairs(parts, GAP)) {
    const w = contact(parts[i], parts[j]); if (w.w < Math.min(MIN_CONTACT, 0.25 * Math.min(parts[i].per, parts[j].per)) && w.ov < 0.5) continue;
    (near.get(i) || near.set(i, new Map()).get(i)).set(j, w); (near.get(j) || near.set(j, new Map()).get(j)).set(i, w);
    root[find(i)] = find(j);
  }
  const groups = new Map(); parts.forEach((_, i) => { const k = find(i); (groups.get(k) || groups.set(k, []).get(k)).push(i); });
  const out = [], stat = { parts: parts.length, groups: groups.size, merged: 0, stepped: 0 };
  for (const ids of groups.values()) {
    const regs = ids.length === 1 ? [region(parts, ids)] : regions(parts, ids, near, opt.step || (() => STEP));
    stat.merged += ids.length - regs.length; if (regs.length > 1) stat.stepped += regs.length;
    for (const s of solids(regs)) { s.grp = ids[0]; out.push(s); }   // grp = the same number for solids that touch each other
  }
  return { solids: out, stat };
}
function region(parts, ids) {
  const m2 = ids.reduce((s, i) => s + parts[i].m2, 0), big = ids.reduce((a, b) => (parts[b].m2 > parts[a].m2 ? b : a));
  return { ids, m2, h: ids.reduce((s, i) => s + parts[i].h * parts[i].m2, 0) / m2, c: parts[big].c, parts: ids.map((i) => parts[i]) };
}
// grow regions: always join the pair with the smallest height difference first. Each region knows its neighbours, so an old town with
// hundreds of houses wall to wall (Gamla stan) costs seconds, not hours.
function regions(parts, ids, near, step) {
  const R = new Map(); for (const i of ids) { const r = region(parts, [i]); r.per = parts[i].per; r.nb = new Map(); R.set(i, r); }
  for (const i of ids) for (const [j, c] of near.get(i) || []) if (R.has(j)) R.get(i).nb.set(j, c);
  for (;;) {
    let best = null;
    for (const [i, A] of R) for (const [j, w] of A.nb) {
      if (j < i) continue; const B = R.get(j), sm = A.m2 < B.m2 ? A : B, d = Math.abs(A.h - B.h), inside = w.w / sm.per >= ENCLOSED || w.ov / sm.m2 >= 0.5, cost = inside ? -1 : d; if (!inside && d > step(A, B)) continue;
      if (!best || cost < best.cost) { best = { i, j, cost }; if (inside) break; }
    }
    if (!best) return [...R.values()];
    const A = R.get(best.i), B = R.get(best.j), n = region(parts, A.ids.concat(B.ids)); n.per = A.per + B.per; n.nb = A.nb; if (best.cost < 0) n.h = A.m2 > B.m2 ? A.h : B.h;   // a part inside an other house takes that house's height
    R.delete(best.j); n.nb.delete(best.j); for (const [k, c] of B.nb) { if (k === best.i) continue; const o = n.nb.get(k), q = o ? { w: o.w + c.w, ov: o.ov + c.ov } : c, K = R.get(k).nb; n.nb.set(k, q); K.delete(best.j); K.set(best.i, q); } R.set(best.i, n);
  }
}
const boxOf = (r) => { const b = [1e12, 1e12, -1e12, -1e12]; for (const p of r.parts) { b[0] = Math.min(b[0], p.bb[0]); b[1] = Math.min(b[1], p.bb[1]); b[2] = Math.max(b[2], p.bb[2]); b[3] = Math.max(b[3], p.bb[3]); } return b; };
// regions of one group -> solids: tallest first; a lower one is cut by the taller ones next to it, then laps LAP metres in under them
function solids(regs) {
  const o = [regs[0].parts[0].bb[0], regs[0].parts[0].bb[1]], out = [], done = [];
  regs.sort((a, b) => b.h - a.h || b.m2 - a.m2);
  for (const r of regs) {
    const P = []; for (const p of r.parts) P.push(...toPaths(p.g, o));
    let t = bool(U, P); const b = boxOf(r), near = done.filter((d) => d.b[0] < b[2] + 1 && d.b[2] > b[0] - 1 && d.b[1] < b[3] + 1 && d.b[3] > b[1] - 1).flatMap((d) => d.P);
    if (r.parts.length > 1) { t = bool(U, offset(treePaths(t), GAP / 2 + 0.01)); t = bool(U, offset(treePaths(t), -GAP / 2 - 0.01)); }   // close the small gaps between the parts
    if (near.length) {
      const taken = treePaths(bool(U, near)), cut = treePaths(bool(X, treePaths(t), taken)); if (pathsArea(cut) < MIN_PART) continue;
      const lap = treePaths(bool(I, offset(cut, LAP), taken)); t = bool(U, cut.concat(lap));
    }
    done.push({ b, P: treePaths(t) });
    for (const g of fromTree(t, o)) {
      const outer = simplifyRing(g.outer, TOL); if (Math.abs(ringArea(outer)) < MIN_PART) continue;
      out.push({ g: { outer, holes: g.holes.map((h) => simplifyRing(h, TOL)).filter((h) => h.length >= 3 && Math.abs(ringArea(h)) >= MIN_HOLE) }, h: r.h, c: r.c, t: r.parts.reduce((a, b) => (b.m2 > a.m2 ? b : a)).t, n: r.parts.length, parts: r.parts });
    }
  }
  return out;
}

/* ---------- outlines that Mapbox's roof layer can draw ---------- */
const CUT = 0.3;
function nearest(A, B) {   // shortest line from a point of ring A to a wall of ring B
  let best = null;
  for (const p of A) for (let i = 0; i < B.length; i++) {
    const a = B[i], b = B[(i + 1) % B.length], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    const q = [a[0] + t * dx, a[1] + t * dy], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (!best || d < best.d) best = { p, q, d };
  }
  return best;
}
// A house with a courtyard as ONE ring: a cut of CUT metres from the courtyard to the street (the roof layer skips an outline
// with a hole, without a word). null = not possible without a loose piece: that house stays a plain block.
export function openHoles(g) {
  let m = { outer: open(g.outer), holes: g.holes.map(open) }; const o = m.outer[0];
  for (let n = 0; m.holes.length; n++) {
    if (n > 30) return null;
    let b = null; for (const h of m.holes) for (const x of [nearest(h, m.outer), nearest(m.outer, h)]) if (!b || x.d < b.d) b = x;
    const d = b.d || 1e-6, ux = (b.q[0] - b.p[0]) / d, uy = (b.q[1] - b.p[1]) / d, e = 0.6, w = CUT / 2, A = [b.p[0] - ux * e, b.p[1] - uy * e], B = [b.q[0] + ux * e, b.q[1] + uy * e];
    const box = [[A[0] - uy * w, A[1] + ux * w], [A[0] + uy * w, A[1] - ux * w], [B[0] + uy * w, B[1] - ux * w], [B[0] - uy * w, B[1] + ux * w]];
    const r = fromTree(bool(X, toPaths([m], o), toPaths([{ outer: box, holes: [] }], o)), o).filter((x) => Math.abs(ringArea(x.outer)) > 0.5);
    if (r.length !== 1 || r[0].holes.length >= m.holes.length) return null;
    m = r[0];
  }
  return m.outer;
}
// the part(s) of a house inside a box [x0, y0, x1, y1]: for a house that stands over the edge of two map tiles
export function clipToBox(g, b) {
  const m = { outer: open(g.outer), holes: g.holes.map(open) }, o = m.outer[0];
  return fromTree(bool(I, toPaths([m], o), toPaths([{ outer: [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]], holes: [] }], o)), o).filter((x) => Math.abs(ringArea(x.outer)) > 1);
}

// the rest of a house outside a box
export function cutOutBox(g, b) {
  const m = { outer: open(g.outer), holes: g.holes.map(open) }, o = m.outer[0]; return fromTree(bool(X, toPaths([m], o), toPaths([{ outer: [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]], holes: [] }], o)), o).filter((x) => Math.abs(ringArea(x.outer)) > 1);
}

/* ---------- a clean outline for a pitched roof ---------- */
// Porches, bays and steps of 1-3 m in a wall make the roof generator give up: it lays a flat table on the house (30 % of the pitched
// roofs in the centre of Ludvika, research R2 1 Jan 2027). squareOff takes the small steps out of the walls, boxOff makes a house
// that nearly is a box into that box. Same area, same place: lm-buildings.mjs uses them only where the roof really gets better.
const v2 = (a, b) => [a[0] - b[0], a[1] - b[1]], vl = (v) => Math.hypot(v[0], v[1]), cr = (a, b) => a[0] * b[1] - a[1] * b[0], dt = (a, b) => a[0] * b[0] + a[1] * b[1];
function meet(p, u, q, v) { const d = cr(u, v); if (Math.abs(d) < 1e-6 * vl(u) * vl(v)) return null; const t = cr(v2(q, p), v) / d; return [p[0] + u[0] * t, p[1] + u[1] * t]; }
function straight(r, deg) {   // points on a straight wall go away
  const s = Math.sin((deg * Math.PI) / 180), o = [];
  for (let i = 0; i < r.length; i++) { const a = r[(i + r.length - 1) % r.length], b = r[i], c = r[(i + 1) % r.length], u = v2(b, a), v = v2(c, b), m = vl(u) * vl(v); if (m > 1e-9 && (Math.abs(cr(u, v)) / m > s || dt(u, v) < 0)) o.push(b); }
  return o.length >= 3 ? o : r;
}
const sideOf = (a, b, c) => Math.sign(cr(v2(b, a), v2(c, a)));
const crosses = (a, b, c, d) => sideOf(a, b, c) !== sideOf(a, b, d) && sideOf(c, d, a) !== sideOf(c, d, b);
function simple(r) { const n = r.length; for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) if (!(i === 0 && j === n - 1) && crosses(r[i], r[i + 1], r[j], r[(j + 1) % n])) return false; return true; }
export function squareOff(ring, S = 1.6, maxArea = 0.06) {
  const A0 = ringArea(ring); let r = straight(ring.slice(), 3);
  for (let guard = 0; guard < 60 && r.length > 4; guard++) {
    const n = r.length, I = (i) => ((i % n) + n) % n, at = (i) => r[I(i)]; let k = -1, L = S;
    for (let i = 0; i < n; i++) { const d = vl(v2(at(i + 1), at(i))); if (d < L) { L = d; k = i; } }
    if (k < 0) break;
    const a = at(k - 1), p = at(k), q = at(k + 1), b = at(k + 2), u = v2(p, a), v = v2(b, q), cs = dt(u, v) / (vl(u) * vl(v) || 1), mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const drop = (ids, put) => { const o = []; for (let i = 0; i < n; i++) { const t = ids.indexOf(i); if (t < 0) o.push(r[i]); else if (put[t]) o.push(put[t]); } return o; }; let t = null;
    if (cs > 0.9) {             // a step in a wall: the longer wall wins, the shorter one moves onto its line
      if (vl(u) >= vl(v)) { const x = meet(a, u, b, v2(at(k + 3), b)); if (x && vl(v2(x, b)) < S * 2) t = drop([I(k), I(k + 1), I(k + 2)], [null, null, x]); }
      else { const x = meet(q, v, a, v2(a, at(k - 2))); if (x && vl(v2(x, a)) < S * 2) t = drop([I(k - 1), I(k), I(k + 1)], [x, null, null]); }
    } else if (cs < -0.9) {     // the end of a thin bay or slot: cut it at the shorter side
      const lu = vl(u), lv = vl(v); t = lu < lv ? drop([I(k), I(k + 1)], [null, [q[0] + (v[0] / lv) * lu, q[1] + (v[1] / lv) * lu]]) : drop([I(k), I(k + 1)], [[p[0] - (u[0] / lu) * lv, p[1] - (u[1] / lu) * lv], null]);
    } else { const x = meet(a, u, b, v); t = drop([I(k), I(k + 1)], [x && vl(v2(x, p)) < S * 1.8 && vl(v2(x, q)) < S * 1.8 ? x : mid, null]); }   // a cut corner: make it sharp
    t = straight(t || drop([I(k), I(k + 1)], [mid, null]), 3);
    if (t.length < 4 || t.length >= n || !simple(t) || Math.abs(ringArea(t) / A0 - 1) > maxArea) break;
    r = t;
  }
  return r;
}
// A house that nearly fills its smallest turned box (fill >= minFill) becomes that box, a little smaller, so the area stays the same.
export function boxOff(ring, minFill = 0.86) {
  const A = Math.abs(ringArea(ring)); let best = null;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], l = vl(v2(b, a)); if (l < 2) continue; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], v = [-u[1], u[0]], X = ring.map((p) => dt(p, u)), Y = ring.map((p) => dt(p, v));
    const e = [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)], m = (e[1] - e[0]) * (e[3] - e[2]); if (!best || m < best.m) best = { m, u, v, e };
  }
  if (!best || A / best.m < minFill) return null;
  const { u, v, e } = best, k = Math.sqrt(A / best.m), cx = (e[0] + e[1]) / 2, cy = (e[2] + e[3]) / 2, w = ((e[1] - e[0]) / 2) * k, h = ((e[3] - e[2]) / 2) * k;
  const r = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [(cx + x) * u[0] + (cy + y) * v[0], (cx + x) * u[1] + (cy + y) * v[1]]);
  return ringArea(r) > 0 === ringArea(ring) > 0 ? r : r.reverse();
}
function toWall(p, r) { let m = Infinity; for (let i = 0; i < r.length; i++) { const a = r[i], u = v2(r[(i + 1) % r.length], a), l = dt(u, u), t = l ? Math.max(0, Math.min(1, dt(v2(p, a), u) / l)) : 0; m = Math.min(m, Math.hypot(p[0] - a[0] - t * u[0], p[1] - a[1] - t * u[1])); } return m; }
export function inRing(p, r) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > p[1] !== r[j][1] > p[1] && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; }
// metres between two outlines (0 = they touch, cross or one is inside the other)
export function ringGap(a, b) {
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) if (crosses(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length])) return 0;
  if (inRing(a[0], b) || inRing(b[0], a)) return 0;
  let m = Infinity; for (const p of a) m = Math.min(m, toWall(p, b)); for (const p of b) m = Math.min(m, toWall(p, a)); return m;
}
// how far did the outline move? (the largest distance from a corner of one to the walls of the other)
export const moved = (a, b) => Math.max(...a.map((p) => toWall(p, b)), ...b.map((p) => toWall(p, a)));
// the outlines to try for a roof without a flat table, the most careful first
export function cleaner(ring) {
  const out = [], box = (r, f) => { const b = r.length > 4 && boxOff(r, f); if (b) out.push(b); };
  for (const [S, A] of [[1.6, 0.06], [2.5, 0.08], [3.5, 0.1]]) { const r = squareOff(ring, S, A); if (r.length < ring.length) out.push(r); box(r, 0.86); }
  box(ring, 0.8); return out.filter((r) => moved(r, ring) <= 3);
}
