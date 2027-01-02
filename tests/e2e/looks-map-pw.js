// pictures only (not a test), lane art 2 Jan 2027: the golden horse and the hats on the REAL map, before (the files in old/) and after
const { chromium } = require("playwright"); const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js"); const fs = require("fs"), path = require("path");
const PORT = process.argv[2], DIR = SP + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const OLD = path.join(__dirname, "old"), HORSE = { state: "live", id: 77, bar_id: "x", bar_name: "Pitchers", lat: 60.14997, lng: 15.18679 };
const DAYS = ["2026-12-20T20:30", "2026-12-31T20:30", "2027-01-05T20:30", "2027-01-13T20:30", "2027-02-06T20:30", "2027-02-09T20:30", "2027-02-14T20:30", "2027-03-28T20:30", "2027-04-30T20:30", "2027-06-25T20:30", "2027-10-16T20:30"];
(async () => {
  if (!TOKEN) { console.log("SKIP"); process.exit(0); }
  const b = await chromium.launch(launchOpts([])), nc = b.newContext.bind(b); b.newContext = (o) => nc({ ...o, serviceWorkers: "block" });
  for (const mode of ["before", "after"]) for (const [dev, vp] of [["phone", { width: 390, height: 844 }], ["pc", { width: 1440, height: 900 }]]) {
    const { ctx, page } = await H.ctxFor(b, vp, { roofs: true }); const errs = []; page.on("pageerror", (e) => errs.push(e.message.slice(0, 120)));
    await ctx.addInitScript(() => { window.PN_DEV = true; try { localStorage.setItem("olnu.mapStyle", "mb-dusk"); } catch (e) {} });
    await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN })); await page.route(/rest\/v1\/rpc\/golden_horse/, (r) => J(r, HORSE));
    await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
      const of = path.join(OLD, p); if (mode === "before" && p !== "/index.html" && fs.existsSync(of)) return r.fulfill({ status: 200, body: fs.readFileSync(of), headers: { "content-type": /\.css$/.test(p) ? "text/css" : "text/javascript" } });
      const res = await fetch("http://127.0.0.1:" + PORT + p + u.search); r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } }); });
    await page.goto("https://tunela.github.io/Beer-map/?date=2027-01-02T20:30&wx=none");
    await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => {});
    await page.addStyleTag({ content: "#toasts,.dl-cap{display:none !important}" });
    const go = async (ll, z, pitch, be, n, wait) => { await page.evaluate(([l, q, p, be]) => { __map.setView(l, q, { animate: false }); const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(p); g.setBearing(be || 0); }, [ll, z, pitch, be]); await page.waitForFunction(() => { const m = BASEMAP.mapbox().getMapboxMap(); return m.loaded() && m.areTilesLoaded(); }, null, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(wait || 3600); await page.evaluate((h) => { try { GOLDEN._set(h); } catch (e) {} }, HORSE); await page.waitForTimeout(500); await page.screenshot({ path: DIR + dev + "-" + n + "-" + mode + ".png" }); };
    const P = [60.1503, 15.1868]; await go(P, 16, 0, 0, "horse-flat", 5000); await go(P, 17, 0, 0, "horse-near"); await go(P, 16.6, 55, 20, "horse-3d"); await go([60.1510, 15.1860], 15, 55, 0, "horse-3d-town"); await go([60.1515, 15.1850], 14, 0, 0, "horse-far");
    const tree = async (d, n) => { await page.evaluate((d) => PNSeason._force({ date: d, wx: "none", snow: "" }), d); await go(P, 16.2, 0, 0, "x", 2500); const q = await page.evaluate(() => { PNSeasonMap._build(); return PNSeasonMap.stats.tree; }); if (q) { await go([q[1], q[0]], 17, 0, 0, n + "-near", 2500); await go([q[1], q[0]], 16, 0, 0, n + "-flat", 2500); } console.log(mode, dev, n, JSON.stringify(q)); };
    console.log(mode, dev, JSON.stringify(await page.evaluate(() => { const e = document.querySelector(".gh-pin"), q = e && e.getBoundingClientRect(); return { horse: q && [q.left, q.top, q.width, q.height].map(Math.round), dress: window.PNDress && PNDress.state(), pitch: BASEMAP.mapbox().getMapboxMap().getPitch() }; })), errs.join(" | "));
    await tree("2027-01-02T20:30", "tree"); await tree("2027-01-13T20:30", "treedown");
    if (dev === "phone") { await go(P, 16, 0, 0, "x", 1500); for (const d of DAYS) { await page.evaluate((d) => { PNSeason._force({ date: d, wx: "none", snow: "" }); PNDress.place(); }, d); await page.waitForTimeout(900); await page.screenshot({ path: DIR + "hat-" + d.slice(0, 10) + "-" + mode + ".png", clip: { x: 0, y: 544, width: 390, height: 300 } }); }
      await page.evaluate(() => { PNSeason._force({ date: "2027-01-22T20:30", wx: "snow", snow: "beanie" }); PNDress.place(); }); await page.waitForTimeout(900); await page.screenshot({ path: DIR + "hat-snow-" + mode + ".png", clip: { x: 0, y: 544, width: 390, height: 300 } }); }
    await ctx.close();
  }
  console.log("PASS pictures"); console.log("SUMMARY pass 1 fail 0"); await b.close(); process.exit(0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
