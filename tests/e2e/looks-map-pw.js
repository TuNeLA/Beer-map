// probe (not a test): which layer paints the black patches, and which colour gives the tone of the land? usage: node probe-ground-pw.js <port>
const { chromium } = require("playwright"); const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js"); const fs = require("fs");
const PORT = process.argv[2], DIR = SP + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
(async () => {
  if (!TOKEN) { console.log("SKIP"); process.exit(0); }
  const b = await chromium.launch(launchOpts([])), nc = b.newContext.bind(b); b.newContext = (o) => nc({ ...o, serviceWorkers: "block" });
  for (const style of ["mb-night", "mb-dusk"]) {
    const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { roofs: true, empty: true });
    await ctx.addInitScript((s) => { window.PN_DEV = true; try { localStorage.setItem("olnu.mapStyle", s); } catch (e) {} }, style);
    await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN }));
    await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html"; const res = await fetch("http://127.0.0.1:" + PORT + p + u.search); await r.fulfill({ status: res.status, headers: { "content-type": res.headers.get("content-type") || "text/plain" }, body: Buffer.from(await res.arrayBuffer()) }); });
    await page.goto("https://tunela.github.io/Beer-map/?date=2027-01-16T22:10&wx=clear");
    await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => {});
    const go = async (ll, z) => { await page.evaluate(([l, q]) => __map.setView(l, q, { animate: false }), [ll, z]); await page.waitForFunction(() => { const m = BASEMAP.mapbox().getMapboxMap(); return m.loaded() && m.areTilesLoaded(); }, null, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(3000); };
    await go([60.1468, 15.1868], 14);
    console.log("LAYERS " + style, JSON.stringify(await page.evaluate(() => { const fr = BASEMAP.mapbox().getMapboxMap().style.getFragmentStyle("basemap"); return Object.keys(fr._layers).filter((i) => fr._layers[i].type === "fill").map((i) => { const s = fr._layers[i].serialize(); return { i, sl: s["source-layer"], f: s.filter, p: s.paint }; }); })).slice(0, 14000));
    const cols = { now: null, a: "#5a6383", b: "#7d87ab", c: "#a3adcf", d: "#d0d7ee", def: "default" };
    for (const k in cols) {
      await page.evaluate((c) => { const m = BASEMAP.mapbox().getMapboxMap(); if (c === null) return; ["colorEducation", "colorMedical", "colorCommercial", "colorIndustrial"].forEach((n) => { try { m.setConfigProperty("basemap", n, c === "default" ? "hsl(40, 50%, 88%)" : c); } catch (e) { console.log(String(e)); } }); }, cols[k]);
      await page.waitForTimeout(1500); await page.screenshot({ path: DIR + "pg-" + style + "-" + k + ".png" });
    }
    await ctx.close();
  }
  console.log("PASS pictures"); console.log("SUMMARY pass 1 fail 0"); await b.close(); process.exit(0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
