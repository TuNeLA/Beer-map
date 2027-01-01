// Owner 1 Jan 2027: "You can still have some fireworks ... Maybe have some 2027 3D things on the map". REAL Mapbox map: the golden
// year lies on the lake (1-3 January), on water, near the bars; a tap = one bounce, one text and a small salute; 4 January = gone;
// the evening of 1 January has its own short fireworks. Needs MAPBOX_TEST_TOKEN (skips without it).
// usage: node yearsign-map-pw.js <port>   Mapbox map loads: 3. Pictures: out/ui1-shots/ny27-*.png
const { chromium } = require("playwright");
const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js");
const fs = require("fs");
const PORT = process.argv[2], DIR = SP + "ui1-shots/";
fs.mkdirSync(DIR, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 500))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
async function open(b, date, style) {
  const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { roofs: true });
  await ctx.addInitScript((s) => { window.PN_DEV = true; try { localStorage.setItem("olnu.mapStyle", s); } catch (e) {} }, style);
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN }));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
    const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    const res = await fetch("http://127.0.0.1:" + PORT + p + u.search);
    r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } });
  });
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message); }); page.on("console", (m) => { const t = m.text(); if (/olnu (map3d|houses3d|yearsign)|yearsign/.test(t)) errs.push(t.slice(0, 160)); });
  await page.goto("https://tunela.github.io/Beer-map/?date=" + date);
  await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => console.log("mapbox not loaded"));
  const view = (ll, z, pitch, bearing) => page.evaluate(([l, q, p, be]) => { __map.setView(l, q, { animate: false }); const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(p); g.setBearing(be || 0); }, [ll, z, pitch, bearing]);
  const shot = (n) => page.screenshot({ path: DIR + "ny27-" + n + ".png" }), T = (ms) => page.waitForTimeout(ms);
  return { ctx, page, errs, view, shot, T };
}
const TOWN = [60.1515, 15.1835];
(async () => {
  if (!TOKEN) { console.log("SKIP no MAPBOX_TEST_TOKEN"); process.exit(0); }
  const b = await chromium.launch(launchOpts([])), nc = b.newContext.bind(b); b.newContext = (o) => nc({ ...o, serviceWorkers: "block" });
  {
    const { ctx, page, errs, view, shot, T } = await open(b, "2027-01-01T20:00", "mb-dusk");
    await view(TOWN, 15, 0); for (let i = 1; i <= 7; i++) { await T(1400); await shot("0-evening-" + i); }
    await page.waitForFunction(() => window.PNYearSign && PNYearSign.spot(), null, { timeout: 30000 }).catch(() => {});
    const s = await page.evaluate(() => { const s = PNYearSign.spot(), g = BASEMAP.mapbox().getMapboxMap(); return s && Object.assign({ layers: ["pn-ny-3d", "pn-ny-lamp", "pn-ny-star"].filter((l) => g.getLayer(l)).length }, s); });
    ok(s && s.y === "2027" && s.on === "water" && s.d < 1500 && s.layers === 3, "the year 2027 lies on the water near the bars", s);
    if (s) {
      const ll = [s.p[1], s.p[0]]; await T(2500); await shot("1-town-2d");
      const wet = await page.evaluate((w) => { const g = BASEMAP.mapbox().getMapboxMap(), q = g.project(w.p), f = g.queryRenderedFeatures([[q.x - 4, q.y - 4], [q.x + 4, q.y + 4]], { layers: ["pn-ny-3d"] }); return f.length; }, s);
      ok(wet > 0, "it is drawn there", { wet });
      await view(TOWN, 15, 55); await T(3000); await shot("2-town-3d"); await view(ll, 16, 58, -18); await T(3000); await shot("3-near-3d");
      const p = await page.evaluate((w) => { const q = BASEMAP.mapbox().getMapboxMap().project(w.p); return { x: q.x, y: q.y }; }, s);
      await page.mouse.click(p.x, p.y); await T(900); await shot("4-tap-1"); const toast = await page.evaluate(() => document.getElementById("toasts").textContent); ok(/Välkommen till 2027/.test(toast), "a tap = one text", { toast });
      await T(900); await shot("5-tap-2"); await T(900); await shot("6-tap-3"); await T(900); await shot("7-tap-4");
      await view([60.153, 15.2], 13.5, 0); await T(3000); await shot("8-far-2d");
    }
    ok(errs.length === 0, "no page errors", errs); await ctx.close();
  }
  { const { ctx, page, view, shot, T } = await open(b, "2027-01-02T21:00", "mb-night"); await view(TOWN, 15, 50); await T(9000); await shot("9-night-3d"); ok(await page.evaluate(() => !!PNYearSign.spot()), "2 January, night style: still there"); await ctx.close(); }
  { const { ctx, page, view, T } = await open(b, "2027-01-04T20:00", "mb-dusk"); await view(TOWN, 15, 0); await T(7000); ok(await page.evaluate(() => !PNYearSign.spot() && !BASEMAP.mapbox().getMapboxMap().getLayer("pn-ny-3d")), "4 January: gone"); await ctx.close(); }
  console.log("SUMMARY pass " + pass + " fail " + fail); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
