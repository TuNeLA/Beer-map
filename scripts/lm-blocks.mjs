// PintsNow: a house outline -> simple blocks (rectangles) that a roof can stand on. Used by scripts/lm-rooffit.mjs (true roofs from
// laser points) and by the guess for houses without laser. Metres in, metres out; rings = [[x, y]…], first point not repeated.
// A Swedish house is a box, or some boxes at right angles (L, T, H). So: turn the outline to its own direction, cut it at all its
// corners into cells, and take the largest rectangles that lie inside. They may overlap: where two gables meet, the higher one is seen.
import { simplifyRing } from "./lm-merge.mjs";
export const open = (r) => (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r.slice(0, -1) : r);
export function area2(r) { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] - r[0][0]) * (r[i][1] - r[0][1]) - (r[i][0] - r[0][0]) * (r[j][1] - r[0][1]); return s / 2; }
export function inside(x, y, r) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; }

// the direction of the walls (0 to 90 degrees, in radians), long walls count more; sq = how much of the outline follows it (0-1)
export function direction(ring) {
  let x = 0, y = 0, all = 0; const n = ring.length;
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < 0.3) continue; const t = 4 * Math.atan2(dy, dx); x += l * l * Math.cos(t); y += l * l * Math.sin(t); all += l; }
  let th = Math.atan2(y, x) / 4; if (th < 0) th += Math.PI / 2; let ok = 0;
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < 0.3) continue; let d = (Math.atan2(dy, dx) - th) / (Math.PI / 2); d = Math.abs(d - Math.round(d)) * 90; if (d < 7) ok += l; }
  return { th, sq: all ? ok / all : 0 };
}
export const turn = (ring, th, o) => { const c = Math.cos(th), s = Math.sin(th); return ring.map((p) => { const x = p[0] - o[0], y = p[1] - o[1]; return [x * c + y * s, -x * s + y * c]; }); };
function lines(v, tol) { const s = [...v].sort((a, b) => a - b), out = []; let g = [s[0]]; for (let i = 1; i < s.length; i++) { if (s[i] - g[0] > tol) { out.push(g); g = []; } g.push(s[i]); } out.push(g); return out.map((x) => (x[0] + x[x.length - 1]) / 2); }

// the smallest turned box around the outline: { th, a0, a1, b0, b1, fill }
export function box(ring) {
  const A = Math.abs(area2(ring)); let best = null;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1.5) continue; const th = Math.atan2(q[1] - p[1], q[0] - p[0]), R = turn(ring, th, ring[0]), X = R.map((v) => v[0]), Y = R.map((v) => v[1]);
    const b = { th, a0: Math.min(...X), a1: Math.max(...X), b0: Math.min(...Y), b1: Math.max(...Y) }; b.m2 = (b.a1 - b.a0) * (b.b1 - b.b0); if (!best || b.m2 < best.m2) best = b;
  }
  if (best) best.fill = A / best.m2; return best;
}

/* blocks(ring) -> { th, o (origin), list: [{ u0, v0, u1, v1, m2, own (m2 that no larger block covers) }], cover (share of the house) }
   coordinates of the list: turned by th around o. Largest first, at most MAX. An outline that is no set of boxes: one box when it nearly
   fills it, else an empty list (then the house gets a flat roof on its own outline). */
const MAX = 6, MIN_OWN = 9;
// An outline with many small corners (a church with its buttresses, a house with bays) hides its boxes: look again with a simpler outline.
export function blocks(ring, holes = []) {
  const r = open(ring); let best = null; for (const [tol, merge] of [[0, 0.7], [1.2, 1.6], [2.2, 2.6]]) { if (tol && r.length < 9) break; const b = boxes(tol ? simplifyRing(r, tol) : r, holes, r, merge); if (!best || b.cover > best.cover + 0.04) best = b; if (best.list.length && best.cover > 0.9) break; } return best;
}
function boxes(r, holes, whole, merge) {
  const A = Math.abs(area2(whole)) - holes.reduce((s, h) => s + Math.abs(area2(h)), 0), { th, sq } = direction(r), o = whole[0], one = () => { const b = holes.length ? null : box(whole); if (!b || b.fill < 0.78) return { th: b ? b.th : th, o, list: [], cover: 0 }; return { th: b.th, o, list: [{ u0: b.a0, v0: b.b0, u1: b.a1, v1: b.b1, m2: b.m2, own: b.m2 }], cover: b.fill * 0.95 }; };
  if (sq < 0.8 || r.length > 60) return one();
  const R = turn(r, th, o), HO = holes.map((h) => turn(h, th, o)), all = R.concat(...HO), U = lines(all.map((p) => p[0]), merge), V = lines(all.map((p) => p[1]), merge), nu = U.length - 1, nv = V.length - 1; if (nu < 1 || nv < 1 || nu * nv > 900) return one();
  const cell = []; for (let j = 0; j < nv; j++) { cell.push([]); for (let i = 0; i < nu; i++) { const x = (U[i] + U[i + 1]) / 2, y = (V[j] + V[j + 1]) / 2; cell[j].push(inside(x, y, R) && !HO.some((h) => inside(x, y, h)) ? 1 : 0); } }
  const got = cell.map((x) => x.map(() => 0)), list = [], m2 = (i, j) => (U[i + 1] - U[i]) * (V[j + 1] - V[j]); let covered = 0;
  for (let n = 0; n < MAX; n++) {
    let best = null;
    for (let j0 = 0; j0 < nv; j0++) { let run = null; for (let j1 = j0; j1 < nv; j1++) { run = run ? run.map((x, i) => x && cell[j1][i]) : cell[j1].slice(); for (let i0 = 0; i0 < nu; i0++) { if (!run[i0]) continue; let i1 = i0; while (i1 + 1 < nu && run[i1 + 1]) i1++; if (i0 > 0 && run[i0 - 1]) continue;
      let own = 0; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!got[j][i]) own += m2(i, j); const full = (U[i1 + 1] - U[i0]) * (V[j1 + 1] - V[j0]), w = Math.min(U[i1 + 1] - U[i0], V[j1 + 1] - V[j0]); if (w < 1.8) { i0 = i1; continue; }
      const val = own + 0.15 * full; if (own > 0.5 && (!best || val > best.val)) best = { val, own, full, i0, i1, j0, j1 }; i0 = i1; } } }
    if (!best || (n && (best.own < MIN_OWN || best.own < 0.05 * A))) break;
    for (let j = best.j0; j <= best.j1; j++) for (let i = best.i0; i <= best.i1; i++) if (!got[j][i]) { got[j][i] = 1; covered += m2(i, j); }
    list.push({ u0: U[best.i0], v0: V[best.j0], u1: U[best.i1 + 1], v1: V[best.j1 + 1], m2: best.full, own: best.own });
  }
  if (!list.length) return one();
  return { th, o, list, cover: Math.min(1, covered / A) };
}
