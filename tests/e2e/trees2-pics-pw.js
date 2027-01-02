// pictures only (not a test): the trees on the REAL map, the same views before and after. usage: node trees2-pics-pw.js <port>
const { chromium } = require("playwright"); const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js"); const fs = require("fs");
const PORT = process.argv[2], DIR = SP + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const PHONE = { width: 390, height: 844 }, PC = { width: 1440, height: 900 }, OWN = { width: 1322, height: 720 };
const S = { noonjuly: { date: "2027-07-10T12:00", wx: "clear" }, threejan: { date: "2027-01-10T15:00", wx: "clear" }, late: { date: "2027-01-10T22:00", wx: "clear" }, winter: { date: "2027-01-10T19:30", wx: "clear" }, snow: { date: "2027-01-10T19:30", wx: "snowfall" }, summer: { date: "2027-07-10T21:00", wx: "clear" }, autumn: { date: "2027-10-02T19:30", wx: "clear" } };
// name, place, zoom (Leaflet), tilt, seasons
const VIEWS = [
  ["park", [60.1531, 15.1837], 17, 50, "winter snow summer autumn"], ["park-flat", [60.1531, 15.1837], 17, 0, "winter snow summer"],
  ["spruce", [60.13993, 15.18963], 18.4, 50, "winter snow summer"], ["pine", [60.1535, 15.2010], 18.4, 50, "winter snow summer"], ["birch", [60.14264, 15.19938], 18.4, 50, "winter snow summer autumn"], ["leaf", [60.15404, 15.18395], 18.4, 50, "winter snow summer autumn"],
  ["villas", [60.1466, 15.1965], 16, 50, "winter snow summer"], ["villas-flat", [60.1466, 15.1965], 16, 0, "winter summer"], ["tilt25", [60.1531, 15.1837], 17, 27, "winter"],
  ["film0", [60.1540, 15.1842], 17, 0, "snow"], ["film1", [60.1540, 15.1842], 17, 26, "snow"], ["film2", [60.1540, 15.1842], 17, 30, "snow"], ["film3", [60.1540, 15.1842], 17, 35, "snow"], ["film4", [60.1540, 15.1842], 17, 50, "snow"] ];
const PCV = [["pc-town", [60.1512, 15.1862], 16, 50, "winter snow summer"], ["pc-town-flat", [60.1512, 15.1862], 16, 0, "winter summer"]];
const OWNV = [["own", [60.1517, 15.1850], 16.35, 50, "winter snow"]];
const NIGHT = [["park-night", [60.1531, 15.1837], 17, 50, "winter snow"], ["villas-night", [60.1466, 15.1965], 16, 50, "winter snow"]];
const SUN = [["ground", [60.1508, 15.1862], 16, 0, "noonjuly threejan late"], ["ground3d", [60.1508, 15.1862], 16.5, 50, "noonjuly threejan late"]];
const ONLY = process.env.VIEWS ? new RegExp(process.env.VIEWS) : null;
(async () => {
  if (!TOKEN) { console.log("SKIP"); process.exit(0); }
  const b = await chromium.launch(launchOpts([])), nc = b.newContext.bind(b); let shape = {}; b.newContext = (o) => nc({ ...o, serviceWorkers: "block", ...shape });
  const run = async (vp, style, views, pc) => {
    shape = pc ? { isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36" } : {};
    views = views.filter((v) => !ONLY || ONLY.test(v[0])); if (!views.length) return;
    const { ctx, page } = await H.ctxFor(b, vp, { roofs: true, trees: true, checkin: false });
    await ctx.addInitScript((s) => { window.PN_DEV = true; window.__PN_LIGHT = false; try { localStorage.setItem("olnu.mapStyle", s); } catch (e) {} window.__d = { n: 0, t: 0 }; const P = WebGL2RenderingContext.prototype, o = P.drawArraysInstanced; P.drawArraysInstanced = function (m, f, n, c) { window.__d.n++; window.__d.t += (m === 5 ? n - 2 : n / 3) * c; return o.apply(this, arguments); }; }, style);
    const errs = []; page.on("console", (m) => { if (/pn trees3d|tree shader|INVALID_(OPERATION|VALUE|ENUM)/.test(m.text())) errs.push(m.text().slice(0, 200)); });
    await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN }));
    await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html"; const res = await fetch("http://127.0.0.1:" + PORT + p + u.search); r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } }); });
    await page.goto("https://tunela.github.io/Beer-map/?date=" + S.winter.date + "&wx=clear");
    await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => console.log("no map"));
    for (const season of ["winter", "snow", "summer", "autumn", "noonjuly", "threejan", "late"]) {
      const list = views.filter((v) => v[4].split(" ").includes(season)); if (!list.length) continue;
      await page.evaluate((s) => { PNSeason._force(s); if (BASEMAP._shine) BASEMAP._shine(); }, S[season]); await page.waitForTimeout(1500);
      for (const v of list) {
        const t0 = Date.now(); await page.evaluate(([l, q, p]) => { __map.setView(l, q, { animate: false }); const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(p); g.setBearing(0); }, [v[1], v[2], v[3]]);
        await page.waitForTimeout(600); await page.waitForFunction(() => { const m = BASEMAP.mapbox().getMapboxMap(); return m.loaded() && m.areTilesLoaded(); }, null, { timeout: 25000 }).catch(() => {}); await page.waitForTimeout(2200);
        const st = await page.evaluate(() => new Promise((done) => { const g = BASEMAP.mapbox().getMapboxMap(); let k = 0; const f = () => { if (k++) { g.off("render", f); const d = window.__d; done(Object.assign({ draws: d.n, drawTri: Math.round(d.t) }, TREES3D._state(), { groups: 0 })); } else { window.__d = { n: 0, t: 0 }; g.triggerRepaint(); } }; g.on("render", f); g.triggerRepaint(); setTimeout(() => done(TREES3D._state()), 4000); }));
        await page.evaluate(() => { /* noMsg: a short message of the app lies on the place that the picture shows */ const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (/kollar läget|Det svänger|lyser starkast|dansskorna/.test(n.data)) { let e = n.parentElement; while (e.parentElement && e.parentElement !== document.body && e.parentElement.children.length === 1) e = e.parentElement; if (!/ticker|live/i.test(e.className + e.id)) e.style.visibility = "hidden", e.parentElement && e.parentElement.getBoundingClientRect().height < 80 && (e.parentElement.style.visibility = "hidden"); } }); await page.screenshot({ path: DIR + "t2-" + v[0] + "-" + season + ".png" });
        console.log(v[0], season, JSON.stringify({ n: st.n, tri: st.tri, draws: st.draws, drawTri: st.drawTri, ms: st.ms, tiles: st.tiles, err: st.err }), Date.now() - t0 + "ms", errs.splice(0).join(" | "));
      }
    }
    await ctx.close();
  };
  await run(PHONE, "mb-dusk", VIEWS); await run(PC, "mb-dusk", PCV, true); await run(OWN, "mb-dusk", OWNV, true); await run(PHONE, "mb-night", NIGHT); await run(PHONE, "mb-dusk", SUN);
  console.log("PASS pictures"); console.log("SUMMARY pass 1 fail 0"); await b.close(); process.exit(0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
