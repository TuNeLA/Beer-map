// pictures only (not a test): trees on the real map, before (no trees) and after. usage: node pics-map-pw.js <port>   env PICS = json file with the views
const { chromium } = require("playwright"); const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js"); const fs = require("fs");
const PORT = process.argv[2], DIR = SP + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const SETS = JSON.parse(fs.readFileSync(__dirname + "/pics-map.json", "utf8"));
(async () => {
  if (!TOKEN) { console.log("SKIP"); process.exit(0); }
  const b = await chromium.launch(launchOpts([])), nc = b.newContext.bind(b); b.newContext = (o) => nc({ ...o, serviceWorkers: "block" }); const t0 = Date.now();
  for (const S of SETS) {
    const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { deviceScaleFactor: 2 });
    await ctx.addInitScript((s) => { window.PN_DEV = true; window.__PN_LIGHT = false; try { localStorage.setItem("olnu.mapStyle", s); } catch (e) {} window.__tri = 0; window.__all = 0; window.__dc = 0;
      const P = WebGL2RenderingContext.prototype; for (const k of ["drawArraysInstanced", "drawElements", "drawElementsInstanced"]) { const o = P[k]; P[k] = function (m, f, n, c, d) { const q = k === "drawArraysInstanced" ? n * c : f * (k === "drawElements" ? 1 : d); if (k === "drawArraysInstanced") window.__tri += q / 3; window.__all += q / 3; window.__dc++; return o.apply(this, arguments); }; } }, S.look);
    await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN }));
    await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html"; const res = await fetch("http://127.0.0.1:" + PORT + p + u.search); r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } }); });
    page.on("pageerror", (e) => console.log("PAGEERROR", e.message.slice(0, 200))); page.on("console", (m) => { const t = m.text(); if (/trees3d|INVALID_|shader|houses3d|map3d/.test(t)) console.log("CONSOLE", t.slice(0, 300)); });
    await page.goto("https://tunela.github.io/Beer-map/?date=" + S.date + "&wx=" + S.wx);
    await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => console.log("no map")); await page.evaluate(() => { window.__gm = () => BASEMAP.mapbox().getMapboxMap(); });
    await page.addStyleTag({ content: S.ui ? "" : "body>*:not(#map):not(.mapboxgl-map){opacity:0!important}" }).catch(() => {});
    for (const [n, ll, z, p, be] of S.views) {
      const ready = () => page.waitForFunction(() => { const m = __gm(), s = window.MAP3D && MAP3D._stats(); return m.loaded() && m.areTilesLoaded() && (!s || !s.lm || s.roofsOn || (s.roofs && s.roofs.state === "no") || m.getZoom() < 14.3); }, null, { timeout: 25000 }).catch(() => console.log("wait out", n));
      await page.evaluate(([l, q, p, be]) => { localStorage.setItem("pn_trees", "0"); window.TREES3D && TREES3D._update(); __map.setView(l, q, { animate: false }); const g = __gm(); g.setPitch(p); g.setBearing(be || 0); }, [ll, z, p, be || 0]); await ready(); await page.waitForTimeout(2600); await ready();
      if (!S.only) await page.screenshot({ path: DIR + "tr-" + S.name + "-" + n + "-before.png" });
      await page.evaluate(() => { localStorage.removeItem("pn_trees"); window.TREES3D && TREES3D._update(); }); await page.waitForFunction(() => !window.TREES3D || TREES3D._state().on || TREES3D._state().err, null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(1200);
      await page.screenshot({ path: DIR + "tr-" + S.name + "-" + n + "-after.png" });
      const st = await page.evaluate(async () => { const g = __gm(); window.__tri = window.__all = window.__dc = 0; g.triggerRepaint(); await new Promise((r) => g.once("render", r)); return Object.assign({ tree: window.__tri, all: Math.round(window.__all), draws: window.__dc }, window.TREES3D ? TREES3D._state() : {}); });
      console.log(S.name, n, Math.round((Date.now() - t0) / 1000) + "s", JSON.stringify(st).slice(0, 420));
    }
    await ctx.close();
  }
  console.log("PASS pictures"); console.log("SUMMARY pass 1 fail 0"); await b.close(); process.exit(0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
