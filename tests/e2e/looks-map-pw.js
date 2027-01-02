// pictures only (not a test): the houses on the real map. usage: node solid-map-pw.js <port>     lane solid, 2 Jan 2027
const { chromium } = require("playwright"); const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js"); const fs = require("fs"), path = require("path");
const PORT = process.argv[2], DIR = SP + "ui1-shots/", OLD = path.join(__dirname, "old"); fs.mkdirSync(DIR, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const JOBS = JSON.parse(fs.readFileSync(path.join(__dirname, "solid-jobs.json"), "utf8"));
const HIDE = () => { const g = BASEMAP.mapbox().getMapboxMap(); g.getStyle().layers.filter((l) => /^(olnu-z|olnu-bar-(?!house)|olnu-place|olnu-me|pn-sb|pn-ss|pn-alive|olnu-heat|olnu-clouds)/.test(l.id)).forEach((l) => { try { g.setLayoutProperty(l.id, "visibility", "none"); } catch (e) {} });
  const s = document.createElement("style"); s.textContent = ".leaflet-marker-pane,.leaflet-popup-pane,.leaflet-tooltip-pane,.leaflet-overlay-pane,.leaflet-hotbars-pane,.leaflet-bars-pane,#topbar,header,.ticker,#ticker,#toasts,.fab-col,#dock,.dock,.al-m,nav{opacity:0!important}"; document.head.appendChild(s); };
// a walk: how long is the page busy without a pause (long tasks = the finger waits), in ms
const WALK = async function (steps) {
  const L = [], W = (ms) => new Promise((r) => setTimeout(r, ms)), po = new PerformanceObserver((l) => l.getEntries().forEach((e) => L.push(Math.round(e.duration)))); po.observe({ entryTypes: ["longtask"] });
  for (const [lat, lng, z, ms] of steps) { __map.setView([lat, lng], z, { animate: false }); await W(ms); } po.disconnect(); L.sort((a, b) => b - a);
  const s = MAP3D._stats(); return { tasks: L.length, sum: L.reduce((a, b) => a + b, 0), over100: L.filter((x) => x >= 100).length, top: L.slice(0, 8), roofs: s.roofsOn, lm: s.lm, way: s.roofs && s.roofs.way, mesh: s.roofs && s.roofs.mesh && { made: s.roofs.mesh.made, ms: Math.round(s.roofs.mesh.ms), max: Math.round(s.roofs.mesh.max * 10) / 10 } };
};
(async () => {
  if (!TOKEN) { console.log("SKIP"); process.exit(0); }
  const b = await chromium.launch(launchOpts([])), nc = b.newContext.bind(b); b.newContext = (o) => nc({ ...o, serviceWorkers: "block" });
  for (const job of JOBS) {
    const t0 = Date.now(), { ctx, page } = await H.ctxFor(b, { width: job.w || 390, height: job.h || 844 }, { roofs: true, trees: !!job.trees });
    await ctx.addInitScript((s) => { window.PN_DEV = true; window.__PN_LIGHT = false; try { localStorage.setItem("olnu.mapStyle", s); } catch (e) {} }, job.style || "mb-dusk");
    if (job.mesh === 0) await ctx.addInitScript(() => { try { localStorage.setItem("pn_mesh", "0"); } catch (e) {} });
    await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN }));
    await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
      const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html"; const o = path.join(OLD, path.basename(p));
      if (job.old && /\/js\//.test(p) && fs.existsSync(o)) return r.fulfill({ status: 200, contentType: "text/javascript", body: fs.readFileSync(o) });
      const res = await fetch("http://127.0.0.1:" + PORT + p + u.search); r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } });
    });
    await ctx.addInitScript(() => { window.__t = {}; const iv = setInterval(() => { try { const s = MAP3D._stats(), n = Math.round(performance.now()); if (!__t.map && BASEMAP.loaded()) __t.map = n; if (!__t.houses && s.houses > 300) __t.houses = n; if (!__t.roofs && s.roofsOn) { __t.roofs = n; clearInterval(iv); } } catch (e) {} }, 120); });
    if (job.cpu) { const c = await ctx.newCDPSession(page); await c.send("Emulation.setCPUThrottlingRate", { rate: job.cpu }); }
    if (job.walk) await ctx.addInitScript("window.__walk = " + WALK.toString());
    const errs = []; page.on("pageerror", (e) => errs.push(e.message.slice(0, 160))); page.on("console", (m) => { if (/olnu (map3d|houses3d)|building/i.test(m.text())) errs.push(m.text().slice(0, 200)); });
    await page.goto("https://tunela.github.io/Beer-map/" + (job.q || "?date=2027-01-02T19:30&wx=clear"));
    await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => console.log("no map"));
    await page.evaluate(() => { try { if (window.PNSky) { PNSky.stop(); PNSky.start = PNSky.add = () => false; } } catch (e) {} });   // no fireworks over the pictures of the houses
    let hid = false;
    for (const v of job.views) {
      const [name, lat, lng, z, pitch, bear, o = {}] = v;
      await page.evaluate(([l, q, p, be]) => { __map.setView(l, q, { animate: false }); const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(p); g.setBearing(be || 0); }, [[lat, lng], z, pitch, bear]);
      await page.waitForFunction(() => { const m = BASEMAP.mapbox().getMapboxMap(); return m.loaded() && m.areTilesLoaded(); }, null, { timeout: 30000 }).catch(() => {});
      await page.waitForFunction((need) => { const s = MAP3D._stats(); return !need || s.roofsOn || (s.roofs && s.roofs.state === "no") || BASEMAP.mapbox().getMapboxMap().getZoom() < 14.3; }, lat > 60 && lat < 60.3, { timeout: 20000 }).catch(() => console.log("no roofs: " + name));
      if (o.hide && !hid) { await page.evaluate(HIDE); hid = true; } if (o.js) console.log(name, "js", JSON.stringify(await page.evaluate((s) => { try { const r = (0, eval)(s); return r === undefined ? null : r; } catch (e) { return "ERR " + e.message; } }, o.js)));
      await page.waitForTimeout(o.ms || 3500);
      await page.screenshot({ path: DIR + job.name + "-" + name + ".png" });
      if (o.perf) console.log("PERF " + job.name + "-" + name, JSON.stringify(await page.evaluate(() => { const m = BASEMAP.mapbox().getMapboxMap(), gl = m.painter.context.gl, t = [], j = [], px = new Uint8Array(4); for (let i = 0; i < 9; i++) { const a = performance.now(); m.triggerRepaint(); m._render(performance.now()); const b = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); j.push(b - a); } const mid = (x) => Math.round(x.sort((p, q) => p - q)[4] * 10) / 10; return { frame: mid(t), script: mid(j), mesh: window.HOUSESGL && HOUSESGL._state(), way: window.HOUSES3D._state().way }; }).catch((e) => e.message)));
      const s = await page.evaluate(() => { const s = MAP3D._stats(); return { on: s.roofsOn, bars: s.barsOn, n: s.bars.length, lm: s.lm, w: s.roofs && s.roofs.why, r: s.roofs && s.roofs.fed && Math.round(s.roofs.fed.R), ms: s.roofs && s.roofs.ms, feats: s.roofs && s.roofs.feats, way: s.roofs && s.roofs.way, mesh: s.roofs && s.roofs.mesh, kinds: s.bars.slice(0, 7) }; });
      console.log(job.name + "-" + name, JSON.stringify(s).slice(0, 700));
    }
    console.log("OPEN", job.name, JSON.stringify(await page.evaluate(() => window.__t)));
    console.log("JOB", job.name, Math.round((Date.now() - t0) / 1000) + " s", "errors", JSON.stringify(errs.slice(0, 6))); await ctx.close();
  }
  console.log("PASS pictures"); console.log("SUMMARY pass 1 fail 0"); await b.close(); process.exit(0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
