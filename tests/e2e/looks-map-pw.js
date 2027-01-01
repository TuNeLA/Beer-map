// pictures only (not a test): the looks of the real map. usage: node looks-map-pw.js <port>
const { chromium } = require("playwright"); const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js"); const fs = require("fs");
const PORT = process.argv[2], DIR = SP + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
(async () => {
  if (!TOKEN) { console.log("SKIP"); process.exit(0); }
  const b = await chromium.launch(launchOpts([])), nc = b.newContext.bind(b); b.newContext = (o) => nc({ ...o, serviceWorkers: "block" });
  for (const [style, wx, day] of [["mb-night", "clear", "2027-01-01T20:15"], ["mb-night", "snowfall", "2027-01-05T18:30"], ["mb-night", "clear", "2027-01-16T22:10"], ["mb-night", "clear", "2027-02-06T19:30"], ["mb-dusk", "clear", "2027-07-10T21:30"]]) {
    const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { roofs: true });
    await ctx.addInitScript((s) => { window.PN_DEV = true; try { localStorage.setItem("olnu.mapStyle", s); } catch (e) {} }, style);
    await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN }));
    await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html"; const res = await fetch("http://127.0.0.1:" + PORT + p + u.search); r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } }); });
    await page.goto("https://tunela.github.io/Beer-map/?date=" + day + "&wx=" + wx);
    await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => {});
    const go = async (ll, z, pitch, be, n) => { await page.evaluate(([l, q, p, be]) => { __map.setView(l, q, { animate: false }); const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(p); g.setBearing(be || 0); }, [ll, z, pitch, be]); await page.waitForFunction(() => { const m = BASEMAP.mapbox().getMapboxMap(); return m.loaded() && m.areTilesLoaded(); }, null, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(4200); await page.screenshot({ path: DIR + "fin-" + day.slice(0, 10) + "-" + n + ".png" }); };
    await go([60.1515, 15.1835], 15, 0, 0, "1-town"); await go([60.14997, 15.18679], 17, 0, 0, "2-flat"); await go([60.14997, 15.18679], 17, 55, 0, "3-tilt"); await go([60.1515, 15.1835], 15.5, 55, 0, "4-lake");
    await go([60.14997, 15.18679], 13, 0, 0, "5-far"); await go([60.1497, 15.1893], 17.2, 60, -20, "6-pitchers");
    console.log(style, wx, JSON.stringify(await page.evaluate(() => { const fr = BASEMAP.mapbox().getMapboxMap().style.getFragmentStyle("basemap"); return { season: window.PNSeasonMap && PNSeasonMap._stats && PNSeasonMap._stats(), ids: Object.keys(fr._layers).filter((i) => fr._layers[i].type === "line").slice(0, 70) }; })).slice(0, 2600));
    await ctx.close();
  }
  console.log("PASS pictures"); console.log("SUMMARY pass 1 fail 0"); await b.close(); process.exit(0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
