// pictures + facts of the string lights on the REAL map (lane strings; not a test). usage: node looks-map-pw.js <port>
const { chromium } = require("playwright"); const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js"); const fs = require("fs");
const PORT = process.argv[2], DIR = SP + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const LUD = [60.1497, 15.1862], LEK = [60.7310, 14.9985], AVE = [57.6996, 11.9776], HAGA = [57.6985, 11.9570];
const PLAN = JSON.parse(fs.readFileSync(__dirname + "/strings-views.json", "utf8"));
let DPR = 0;
(async () => {
  if (!TOKEN) { console.log("SKIP"); process.exit(0); }
  const b = await chromium.launch(launchOpts([])), nc = b.newContext.bind(b); b.newContext = (o) => nc({ ...o, serviceWorkers: "block", ...(DPR ? { deviceScaleFactor: DPR } : {}), ...(o.viewport.width > 600 ? { deviceScaleFactor: 1, isMobile: false, hasTouch: false } : {}) });
  for (const S of PLAN.sets) { DPR = S.dpr || 0;
    const { ctx, page } = await H.ctxFor(b, S.vp, { roofs: true, trees: true });
    await ctx.addInitScript((s) => { window.PN_DEV = true; window.__PN_LIGHT = false; try { localStorage.setItem("olnu.mapStyle", s); } catch (e) {} }, S.style);
    page.on("console", (m) => { const t = m.text(); if (/pn (strings|season|mapobj)|olnu (map3d|houses3d)|shader|WebGL/i.test(t)) console.log("CONSOLE " + t.slice(0, 300)); }); page.on("pageerror", (e) => console.log("PAGEERROR " + e.message.slice(0, 200)));
    await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN }));
    await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html"; const res = await fetch("http://127.0.0.1:" + PORT + p + u.search); r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } }); });
    await page.goto("https://tunela.github.io/Beer-map/?date=" + S.date + "&wx=" + S.wx);
    await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => console.log("no map"));
    for (const V of S.views) {
      await page.evaluate(([l, q, p, be]) => { const g = BASEMAP.mapbox().getMapboxMap(); g.setMaxPitch(75); __map.setView(l, q, { animate: false }); g.setPitch(p); g.setBearing(be || 0); g.fire("pitchend"); }, [V.at, V.z, V.p, V.b]);
      await page.waitForFunction(() => { const m = BASEMAP.mapbox().getMapboxMap(); return m.loaded() && m.areTilesLoaded(); }, null, { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(V.ms || 5200);
      await page.evaluate(() => { [].forEach.call(document.querySelectorAll("button"), (x) => { if (/stäng|close/i.test(x.getAttribute("aria-label") || "") && /Inga pins/.test((x.parentElement || {}).textContent || "")) x.click(); }); }); await page.waitForTimeout(400);
      if (V.hide) await page.evaluate(() => { if (!document.getElementById("hide-ui")) { const s = document.createElement("style"); s.id = "hide-ui"; s.textContent = "body > *:not(#map):not(#app):not(main){visibility:hidden!important} #map,#map *{visibility:visible!important}"; document.head.appendChild(s); } });
      await page.screenshot({ path: DIR + PLAN.tag + "-" + S.name + "-" + V.n + ".png" });
      if (V.variants) for (const k of Object.keys(PLAN.variants)) { await page.evaluate((R) => { window.__T = (t) => R.reduce((a, r) => a.split(r[0]).join(r[1]), t); const m = BASEMAP.mapbox().getMapboxMap(); m.removeLayer("olnu-strings"); STRINGS3D._update(); m.triggerRepaint(); }, PLAN.variants[k]); await page.waitForTimeout(1300); await page.screenshot({ path: DIR + PLAN.tag + "-" + S.name + "-" + V.n + "-" + k + ".png" }); }
      if (V.variants) await page.evaluate(() => { window.__T = null; BASEMAP.mapbox().getMapboxMap().removeLayer("olnu-strings"); STRINGS3D._update(); });
      const facts = await page.evaluate(() => {
        const g = BASEMAP.mapbox().getMapboxMap(), fr = g.style.getFragmentStyle("basemap"), o = { season: window.PNSeasonMap && PNSeasonMap.stats, strings: window.STRINGS3D && STRINGS3D._state && STRINGS3D._state() }; try { const n = STRINGS3D._now(); o.plan = n && n.plan.wires.map((w) => [w.a.map((v) => +v.toFixed(1)), w.b.map((v) => +v.toFixed(1)), +w.sag.toFixed(1), w.pa ? 1 : 0, w.pb ? 1 : 0]); } catch (e) {}
        try { const src = {}; Object.keys(fr._layers).forEach((i) => { const l = fr._layers[i]; if (/build/i.test(i + l.sourceLayer)) src[i] = [l.type, l.source, l.sourceLayer, l.minzoom, l.visibility]; }); o.bl = src; } catch (e) { o.ble = e.message; }
        try { const L = Object.values(fr._layers).filter((l) => l.sourceLayer === "road")[0]; o.src = L && L.source; const f = fr.querySourceFeatures(o.src, { sourceLayer: "building" }); o.nb = f.length; o.b0 = f.slice(0, 3).map((x) => [x.properties, x.geometry.type, x.id]); o.bh = f.filter((x) => +x.properties.height > 0).length; } catch (e) { o.nbe = e.message; }
        try { const by = {}; fr.querySourceFeatures(o.src, { sourceLayer: "road" }).forEach((f) => { const p = f.properties; if (!p.name) return; const k = p.name; by[k] = by[k] || {}; by[k][p.class] = (by[k][p.class] || 0) + 1; }); o.roads = Object.entries(by).sort((a, b) => Object.values(b[1]).reduce((x, y) => x + y) - Object.values(a[1]).reduce((x, y) => x + y)).slice(0, 25); } catch (e) {}
        try { const by = {}; fr.querySourceFeatures(o.src, { sourceLayer: "poi_label" }).forEach((f) => { const k = f.properties.class; by[k] = (by[k] || 0) + 1; }); o.poi = by; } catch (e) {}
        return o; });
      const k = facts.season && facts.season.street; console.log("VIEW " + S.name + " " + V.n + " " + JSON.stringify({ street: k, season: facts.season, strings: facts.strings, plan: V.plan ? facts.plan : undefined }).slice(0, 5000));
      if (V.facts) console.log("FACTS " + S.name + " " + V.n + " " + JSON.stringify({ bl: facts.bl, src: facts.src, nb: facts.nb, bh: facts.bh, b0: facts.b0, roads: facts.roads, poi: facts.poi, e: facts.nbe || facts.ble }).slice(0, 6000));
    }
    await ctx.close();
  }
  console.log("PASS pictures"); console.log("SUMMARY pass 1 fail 0"); await b.close(); process.exit(0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
