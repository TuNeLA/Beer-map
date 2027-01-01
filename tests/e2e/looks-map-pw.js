// pictures + numbers only (not a test): 2027 in other towns, on the real map. usage: node looks-map-pw.js <port>
const { chromium } = require("playwright"); const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js"); const fs = require("fs");
const PORT = process.argv[2], DIR = SP + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const TOWNS = [["ludvika", [60.1496, 15.1878]], ["leksand", [60.7307, 14.9993]], ["falun", [60.6065, 15.6355]], ["borlange", [60.4858, 15.4371]], ["mora", [61.0070, 14.5430]], ["goteborg", [57.7089, 11.9746]], ["stockholm", [59.3293, 18.0686]], ["malmo", [55.6050, 13.0038]], ["oslo", [59.9139, 10.7522]]];
// the tiles in view as a picture of bits, 10 m a cell, +-2000 m round the town
const dump = (page, c) => page.evaluate((c) => {
  const m = BASEMAP.mapbox().getMapboxMap(), fr = m.style.getFragmentStyle("basemap"), src = fr._layers.water.source, CELL = 10, R = 2000, n = 2 * R / CELL, M = new Uint16Array(n * n), KY = 111400, X = 111320 * Math.cos(c[0] * Math.PI / 180), info = {};
  const fill = (rings, bit) => { for (let j = 0; j < n; j++) { const y = c[0] + (-R + (j + 0.5) * CELL) / KY, xs = []; rings.forEach((r) => { for (let i = 1; i < r.length; i++) { const a = r[i - 1], b = r[i]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); } }); xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) { const i0 = Math.max(0, Math.ceil(((xs[k] - c[1]) * X + R) / CELL - 0.5)), i1 = Math.min(n - 1, Math.floor(((xs[k + 1] - c[1]) * X + R) / CELL - 0.5)); for (let q = i0; q <= i1; q++) M[j * n + q] |= bit; } } };
  const line = (l, w, bit) => { for (let i = 1; i < l.length; i++) { const ax = (l[i - 1][0] - c[1]) * X + R, ay = (l[i - 1][1] - c[0]) * KY + R, bx = (l[i][0] - c[1]) * X + R, by = (l[i][1] - c[0]) * KY + R, L = Math.hypot(bx - ax, by - ay), s = Math.max(1, Math.ceil(L / 5)); for (let k = 0; k <= s; k++) { const x = ax + (bx - ax) * k / s, y = ay + (by - ay) * k / s; for (let dy = -w; dy <= w; dy += 5) for (let dx = -w; dx <= w; dx += 5) { const i2 = Math.floor((x + dx) / CELL), j2 = Math.floor((y + dy) / CELL); if (i2 >= 0 && j2 >= 0 && i2 < n && j2 < n) M[j2 * n + i2] |= bit; } } } };
  const polys = (g) => g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [], lines = (g) => g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : [];
  const cnt = (k, f) => { const q = f.properties || {}, t = k + ":" + (q.class || "") + "/" + (q.type || "") + ":" + f.geometry.type; info[t] = (info[t] || 0) + 1; };
  const get = (sl) => { let L = []; try { L = fr.querySourceFeatures(src, { sourceLayer: sl }); } catch (e) { info["err " + sl] = String(e); } L.forEach((f) => cnt(sl, f)); return L; };
  const B = { park: 2, pitch: 4, grass: 8, wood: 16, sand: 32, parking: 64, cemetery: 128 };
  get("water").forEach((f) => polys(f.geometry).forEach((p) => fill(p, 1)));
  get("landuse").forEach((f) => { const b = B[(f.properties || {}).class]; if (b) polys(f.geometry).forEach((p) => fill(p, b)); });
  get("building").forEach((f) => polys(f.geometry).forEach((p) => fill(p, 256)));
  get("road").forEach((f) => { const k = (f.properties || {}).class || ""; polys(f.geometry).forEach((p) => fill(p, 512)); const w = /motorway|trunk|primary/.test(k) ? 10 : /secondary|tertiary|street/.test(k) ? 5 : 0; lines(f.geometry).forEach((l) => line(l, w, /path|pedestrian/.test(k) ? 1024 : /rail/.test(k) ? 4096 : 2048)); });
  get("structure").forEach((f) => { polys(f.geometry).forEach((p) => fill(p, 8192)); lines(f.geometry).forEach((l) => line(l, 5, 8192)); });
  const names = []; ["natural_label", "place_label"].forEach((sl) => get(sl).forEach((f) => { const q = f.properties || {}; names.push([sl, q.class, q.type, q.name, q.symbolrank || q.filterrank, f.geometry.type, f.geometry.type === "Point" ? f.geometry.coordinates : f.geometry.coordinates[0]]); }));
  let s = ""; const u = new Uint8Array(M.buffer); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
  const b = BARS.inBounds(__map.getBounds(), 2000).map((x) => [+x.lng, +x.lat, x.name]);
  return { c, n, CELL, R, zoom: m.getZoom(), info, names, bars: b, bits: btoa(s), styleLayers: m.getStyle().layers.length };
}, c);
(async () => {
  if (!TOKEN) { console.log("SKIP"); process.exit(0); }
  const b = await chromium.launch(launchOpts([])), nc = b.newContext.bind(b); let extra = {}; b.newContext = (o) => nc({ ...o, serviceWorkers: "block", ...extra });
  const open = async (vp, date, style) => {
    const { ctx, page } = await H.ctxFor(b, vp, { roofs: true });
    await ctx.addInitScript((s) => { window.PN_DEV = true; window.__PN_LIGHT = false; try { localStorage.setItem("olnu.mapStyle", s); localStorage.setItem("pn.fw.once", "2027-1-2"); } catch (e) {} }, style);
    await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN }));
    await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html"; const res = await fetch("http://127.0.0.1:" + PORT + p + u.search); r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } }); });
    page.on("console", (m) => { const t = m.text(); if (/pn (mapobj|season|fw|dark)|olnu (map3d|houses3d)/.test(t)) console.log("LOG", t.slice(0, 200)); });
    await page.goto("https://tunela.github.io/Beer-map/?wx=none&date=" + date);
    await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => console.log("mapbox not loaded"));
    await page.addStyleTag({ content: "#toasts,#pnlog-note,.dl-cap,#dl-cap{display:none !important}" }).catch(() => {});
    return { ctx, page };
  };
  const go = async (page, ll, z, pitch, be, ms) => { await page.evaluate(([l, q, p, be]) => { __map.setView(l, q, { animate: false }); const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(p); g.setBearing(be || 0); }, [ll, z, pitch, be]); await page.waitForFunction(() => { const m = BASEMAP.mapbox().getMapboxMap(); return m.loaded() && m.areTilesLoaded(); }, null, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(ms || 2200); };
  const spot = (page) => page.evaluate(() => { const o = PNMapObj._on().year, m = BASEMAP.mapbox().getMapboxMap(); if (!o || !o.spot) return null; const q = m.project(o.spot.p); return { p: o.spot.p, w: Math.round(o.spot.w), h: Math.round(o.spot.h), on: o.spot.on, px: [Math.round(q.x), Math.round(q.y)], wpx: Math.round(o.spot.w / (78271.517 * Math.cos(o.spot.p[1] * Math.PI / 180) / Math.pow(2, m.getZoom()))) }; });
  const out = {};
  for (const [dev, vp, ex] of [["phone", { width: 390, height: 844 }, {}], ["computer", { width: 1440, height: 900 }, { deviceScaleFactor: 1, isMobile: false, hasTouch: false }]]) {
    extra = ex; const { ctx, page } = await open(vp, "2027-01-02T20:00", "mb-dusk");
    for (const [n, ll] of TOWNS) {
      try {
        await go(page, ll, 14, 0, 0, 2500); await page.waitForFunction((a) => { const w = window.PNMapObj && PNMapObj.where("year"); return w && Math.abs(w[1] - a[0]) < 0.06 && Math.abs(w[0] - a[1]) < 0.12; }, ll, { timeout: 9000 }).catch(() => {}); await page.waitForTimeout(1600);
        const s = await spot(page), ok = s && Math.abs(s.p[1] - ll[0]) < 0.06 ? s : null; out[n] = Object.assign(out[n] || {}, { [dev]: ok }); console.log(n, dev, JSON.stringify(ok));
        await page.screenshot({ path: DIR + "t-" + n + "-" + dev + "-1start.png" });
        await go(page, ll, 15, 55, 0, 2600); await page.screenshot({ path: DIR + "t-" + n + "-" + dev + "-2tilt.png" });
        if (ok && dev === "phone") { await go(page, [ok.p[1], ok.p[0]], 15.6, 0, 0, 2600); await page.screenshot({ path: DIR + "t-" + n + "-" + dev + "-3near.png" }); await go(page, [ok.p[1], ok.p[0]], 16, 55, -15, 2600); await page.screenshot({ path: DIR + "t-" + n + "-" + dev + "-4near3d.png" }); }
        if (dev === "computer") { await go(page, ll, 15.05, 0, 0, 1200); out[n].d14 = await dump(page, ll); await go(page, ll, 14.05, 0, 0, 1200); out[n].d13 = await dump(page, ll); }
      } catch (e) { console.log("ERR", n, dev, String(e).slice(0, 200)); }
    }
    await ctx.close();
  }
  fs.writeFileSync(DIR + "towns.json", JSON.stringify(out));
  // the dark of today: the show held at the second 7, in Ludvika
  for (const [dev, vp, ex] of [["phone", { width: 390, height: 844 }, {}], ["computer", { width: 1440, height: 900 }, { deviceScaleFactor: 1, isMobile: false, hasTouch: false }]]) {
    extra = ex; const { ctx, page } = await open(vp, "2027-01-02T20:00", "mb-dusk");
    for (const [n, ll, z, p] of [["flat", [60.1515, 15.1835], 15.4, 0], ["tilt", [60.1512, 15.1835], 16, 55]]) {
      await go(page, ll, z, p, 0, 3000); await page.screenshot({ path: DIR + "dark-" + dev + "-" + n + "-0.png" });
      await page.evaluate(async () => { const s = PNSkyFx._slot(PNSeason.clock()); await PNSkyFx._fix(7, { id: s.id, show: s.show, pal: s.f.pal, fig: s.f.fig, txt: s.f.txt }); PN.fwgl.stats.lod = 0; }); await page.waitForTimeout(900);
      await page.screenshot({ path: DIR + "dark-" + dev + "-" + n + "-1.png" }); await page.evaluate(() => PNSky.stop()); await page.waitForTimeout(400);
    }
    await ctx.close();
  }
  console.log("PASS pictures"); console.log("SUMMARY pass 1 fail 0"); await b.close(); process.exit(0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
