// pictures only (not a test): trees on the real map, before (no trees) and after. usage: node pics-map-pw.js <port>   env PICS = json file with the views
const { chromium } = require("playwright"); const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js"); const fs = require("fs");
const PORT = process.argv[2], DIR = SP + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const SETS = JSON.parse(fs.readFileSync(__dirname + "/pics-map.json", "utf8"));
(async () => {
  if (!TOKEN) { console.log("SKIP"); process.exit(0); }
  const b = await chromium.launch(launchOpts([])), nc = b.newContext.bind(b); b.newContext = (o) => nc({ ...o, serviceWorkers: "block" }); const t0 = Date.now();
  for (const S of SETS) {
    const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { deviceScaleFactor: 2, roofs: true, trees: true });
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
      const set = (on) => page.evaluate((on) => { ["pn_trees", "pn_landmarks"].forEach((k) => on ? localStorage.removeItem(k) : localStorage.setItem(k, "0")); if (!window.TREES3D) return; TREES3D._update(); window.LANDMARKS3D && LANDMARKS3D._update(); MAP3D._sync(); if (on) window.SKITRACKS && SKITRACKS._update(); else ["olnu-ski-line", "olnu-ski-glow", "olnu-ski-lamp"].forEach((l) => { if (__gm().getLayer(l)) __gm().setLayoutProperty(l, "visibility", "none"); }); }, on);
      await page.evaluate(([l, q, p, be]) => { __map.setView(l, q, { animate: false }); const g = __gm(); g.setPitch(p); g.setBearing(be || 0); }, [ll, z, p, be || 0]);
      if (!S.only) { await set(false); await ready(); await page.waitForTimeout(2600); await ready(); await page.screenshot({ path: DIR + "tr-" + S.name + "-" + n + "-before.png" }); }
      await set(true); await ready(); await page.waitForFunction(() => !window.TREES3D || TREES3D._state().on || TREES3D._state().err || __gm().getZoom() < 14.2, null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(S.only ? 2200 : 1600); await ready();
      await page.screenshot({ path: DIR + "tr-" + S.name + "-" + n + "-after.png" });
      const st = await page.evaluate(async () => { const g = __gm(); window.__tri = window.__all = window.__dc = 0; g.triggerRepaint(); await new Promise((r) => g.once("render", r)); return Object.assign({ tree: window.__tri, all: Math.round(window.__all), draws: window.__dc }, window.TREES3D ? TREES3D._state() : {}); });
      console.log(S.name, n, Math.round((Date.now() - t0) / 1000) + "s", JSON.stringify(st).slice(0, 420));
    }
    if (S.perf) for (const on of [true, false]) { await page.evaluate((on) => { on ? localStorage.removeItem("pn_trees") : localStorage.setItem("pn_trees", "0"); TREES3D._update(); }, on); await page.waitForTimeout(600);
      console.log("PERF trees", on, JSON.stringify(await page.evaluate(async () => { const g = __gm(), gl = g.painter.context.gl, t = []; for (let i = 0; i < 12; i++) { const a = performance.now(); g.triggerRepaint(); await new Promise((r) => g.once("render", r)); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); t.push(performance.now() - a); } t.sort((a, b) => a - b); return { mid: Math.round(t[6]), min: Math.round(t[0]) }; }))); }
    await ctx.close();
  }
  console.log("PASS pictures"); console.log("SUMMARY pass 1 fail 0"); await b.close(); process.exit(0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
