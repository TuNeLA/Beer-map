// Shared footprint helpers for scripts/town-buildings.mjs (OSM + Microsoft) and scripts/lm-buildings.mjs (Lantmäteriet).
// Moved here unchanged from town-buildings.mjs (lmbuild lane, 2026-12-15), so both scripts use ONE height guess rule.
const RAD = Math.PI / 180;

export function area(r, lat) {   // m², ring [[lng, lat]…]
  const kx = 111320 * Math.cos(lat * RAD), ky = 110540; let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] * kx) * (r[i][1] * ky) - (r[i][0] * kx) * (r[j][1] * ky);
  return Math.abs(a / 2);
}
export function centre(r) { let x = 0, y = 0; const n = r.length - 1 || 1; for (let i = 0; i < n; i++) { x += r[i][0]; y += r[i][1]; } return [x / n, y / n]; }
export function inside(p, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  }
  return c;
}
export function simplify(r, lat, tol) {   // Douglas–Peucker in metres, keeps the ring closed
  const kx = 111320 * Math.cos(lat * RAD), ky = 110540;
  if (r.length <= 5) return r;
  const keep = new Uint8Array(r.length); keep[0] = keep[r.length - 1] = 1;
  const st = [[0, r.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let md = 0, mi = -1;
    const ax = r[a][0] * kx, ay = r[a][1] * ky, bx = r[b][0] * kx, by = r[b][1] * ky, dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const px = r[i][0] * kx - ax, py = r[i][1] * ky - ay;
      const t = L2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / L2)) : 0;
      const d = Math.hypot(px - t * dx, py - t * dy);
      if (d > md) { md = d; mi = i; }
    }
    if (md > tol && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  const out = r.filter((p, i) => keep[i]);
  return out.length >= 4 ? out : r;
}
export const r6 = (p) => [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6];

/* ---------- heights ---------- */
export const LOW = /^(garage|garages|shed|carport|hut|roof|cabin|greenhouse|kiosk|toilets|service|barn|boathouse|bunker|container|allotment_house|transformer_tower)$/;
export function byArea(m2) { return m2 < 30 ? 3 : m2 < 80 ? 4 : m2 < 200 ? 6 : m2 < 600 ? 8 : m2 < 2000 ? 10 : m2 < 6000 ? 12 : 14; }
export function heightOf(tags, m2) {
  const h = parseFloat(String(tags.height || "").replace(",", "."));
  if (isFinite(h) && h > 1 && h < 300) return Math.round(h);
  const lv = parseFloat(tags["building:levels"]);
  if (isFinite(lv) && lv > 0 && lv < 80) return Math.round(lv * 3.1 + 1 + (tags["roof:levels"] ? 1.5 : 0));
  const b = tags.building || "";
  if (LOW.test(b)) return 3;
  if (/^(house|detached|semidetached_house|terrace|bungalow|farm)$/.test(b)) return Math.min(byArea(m2), 7);
  if (b === "apartments") return Math.max(12, byArea(m2));
  if (/^(church|cathedral|chapel)$/.test(b)) return 14;
  if (/^(industrial|warehouse|manufacture|hangar)$/.test(b)) return Math.max(8, Math.min(byArea(m2), 12));
  if (/^(commercial|retail|office|hotel|public|civic|school|hospital|university|train_station)$/.test(b)) return Math.max(9, byArea(m2));
  return byArea(m2);
}

