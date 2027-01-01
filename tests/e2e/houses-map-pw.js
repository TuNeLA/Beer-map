// Owner 31 Dec 2026: "buildings has been added but there is some overlap with the old ones" (js/map3d.js mbHouses). REAL Mapbox GL:
// in Ludvika Mapbox's own houses are at opacity 0, outside the Lantmäteriet area they are back, and the draw loop has no errors.
// Needs MAPBOX_TEST_TOKEN (skips without it). usage: node houses-map-pw.js <port>   Mapbox map loads: 1. Pictures: out/ui1-shots/houses-*.png
const { chromium } = require("playwright");
const { H, TOKEN, launchOpts, closeCounted, SP } = require("./map3-lib.js");
const fs = require("fs");
const PORT = process.argv[2], TAG = process.argv[3] || "t", DIR = SP + "ui1-shots/";
fs.mkdirSync(DIR, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 500))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
async function settle(page, ms) {
  await page.waitForFunction(() => { try { const m = BASEMAP.mapbox().getMapboxMap(); return BASEMAP.loaded() && m.loaded() && m.areTilesLoaded(); } catch (e) { return true; } }, null, { timeout: 40000 }).catch(() => {});
  await page.waitForTimeout(ms || 1200);
}
(async () => {
  if (!TOKEN) { console.log("SKIP no MAPBOX_TEST_TOKEN"); process.exit(0); }
  const b = await chromium.launch(launchOpts([]));
  const nc = b.newContext.bind(b); b.newContext = (o) => nc({ ...o, serviceWorkers: "block" });
  const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, {});
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem("m3")) { sessionStorage.setItem("m3", 1); localStorage.setItem("olnu.mapStyle", "mb-night"); } } catch (e) {} });
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN }));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
    const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    const res = await fetch("http://127.0.0.1:" + PORT + p + u.search);
    r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } });
  });
  const errs = [], cons = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|404|ERR_|net::/.test(m.text())) cons.push(m.text().slice(0, 160)); });
  await page.goto("https://tunela.github.io/Beer-map/");
  await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => console.log("mapbox not loaded"));
  await settle(page, 2500);
  const op = () => page.evaluate(() => { const f = BASEMAP.mapbox().getMapboxMap().style.getFragmentStyle("basemap"); return JSON.stringify(f.getPaintProperty("3d-building", "fill-extrusion-opacity")); });
  const go = async (ll, z) => { await page.evaluate(([l, q]) => __map.setView(l, q, { animate: false }), [ll, z]); await settle(page, 5000); };
  const first = await op();
  await go([60.14997, 15.18679], 17); let o = await op();
  await page.screenshot({ path: DIR + "houses-ludvika-2d.png" });
  ok(o === "0", "Ludvika, Carlavägen: Mapbox's own houses are hidden", { o, first });
  ok(await page.evaluate(() => { const m = BASEMAP.mapbox().getMapboxMap(); return m.queryRenderedFeatures({ layers: ["olnu-houses", "olnu-houses-3d"].filter((i) => m.getLayer(i)) }).length; }) > 5, "Lantmäteriet's houses are drawn there");
  await page.evaluate(() => { const b = document.getElementById("pn-tilt"); if (b) b.click(); }); await settle(page, 5000);
  await page.screenshot({ path: DIR + "houses-ludvika-3d.png" });
  await go([59.3326, 18.0649], 17); o = await op();
  await page.screenshot({ path: DIR + "houses-stockholm.png" });
  ok(/^\["interpolate"/.test(o),   // basemap.js buildingsNear() sets this value (`first` can already be 0: the start view is Ludvika)
     "Stockholm (no Lantmäteriet data): Mapbox's houses are back as they were", { o, first });
  await go([60.14997, 15.18679], 17); ok(await op() === "0", "back in Ludvika: hidden again");
  ok(errs.length === 0 && cons.length === 0, "no page / console errors", { errs, cons });
  console.log("SUMMARY pass " + pass + " fail " + fail); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
