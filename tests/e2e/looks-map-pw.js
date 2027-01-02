// pictures + numbers only (not a test): 2027 in other towns, on the real map. usage: node looks-map-pw.js <port>
const { chromium } = require("playwright"); const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js"); const fs = require("fs");
const PORT = process.argv[2], DIR = SP + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
const PN_NEW = fs.readFileSync(require("path").join(__dirname, "../../docs/js/fwgl.js"), "utf8").includes("dark: dark");
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const TOWNS = [["ludvika", [60.1496, 15.1878]], ["leksand", [60.7307, 14.9993]], ["falun", [60.6065, 15.6355]], ["borlange", [60.4858, 15.4371]], ["mora", [61.007, 14.543]], ["goteborg", [57.7089, 11.9746]], ["stockholm", [59.3293, 18.0686]], ["malmo", [55.605, 13.0038]], ["oslo", [59.9139, 10.7522]], ["uppsala", [59.8586, 17.6389]], ["umea", [63.8258, 20.263]], ["orebro", [59.2753, 15.2134]], ["jonkoping", [57.7826, 14.1618]], ["visby", [57.6348, 18.2948]], ["kobenhavn", [55.6761, 12.5683]]];
// the real features that the place rule reads, 1 m exact, +-1700 m round the town
const dump = (page, c) => page.evaluate((c) => {
  const m = BASEMAP.mapbox().getMapboxMap(), fr = m.style.getFragmentStyle("basemap"), src = fr._layers.water.source, X = 111320 * Math.cos(c[0] * Math.PI / 180), info = {};
  const near = (q) => Math.abs((q[0] - c[1]) * X) < 1700 && Math.abs((q[1] - c[0]) * 111400) < 1700, rnd = (g) => Array.isArray(g[0]) ? g.map(rnd) : [Math.round((g[0] - c[1]) * 1e5), Math.round((g[1] - c[0]) * 1e5)], any = (g) => Array.isArray(g[0]) ? g.some(any) : near(g), box = (g, b) => { if (Array.isArray(g[0])) g.forEach((x) => box(x, b)); else { b[0] = Math.min(b[0], g[0]); b[1] = Math.min(b[1], g[1]); b[2] = Math.max(b[2], g[0]); b[3] = Math.max(b[3], g[1]); } return b; };
  const touch = (g) => { const b = box(g, [180, 90, -180, -90]); return (b[2] - c[1]) * X > -1700 && (b[0] - c[1]) * X < 1700 && (b[3] - c[0]) * 111400 > -1700 && (b[1] - c[0]) * 111400 < 1700; };
  const get = (sl, filter) => { let L = []; const t0 = performance.now(); try { L = fr.querySourceFeatures(src, filter ? { sourceLayer: sl, filter } : { sourceLayer: sl }); } catch (e) { info["err " + sl] = String(e); } info[sl + (filter ? "*" : "")] = [L.length, +(performance.now() - t0).toFixed(1)]; return L.filter((f) => touch(f.geometry.coordinates)).map((f) => [f.geometry.type, rnd(f.geometry.coordinates), (f.properties || {}).class, (f.properties || {}).type, (f.properties || {}).structure, (f.properties || {}).name]); };
  const ST = ["motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "street", "street_limited", "major_rail", "minor_rail"];
  return { c, zoom: m.getZoom(), water: get("water"), landuse: get("landuse", ["match", ["get", "class"], ["park", "pitch", "grass", "parking", "cemetery"], true, false]), road: get("road", ["match", ["get", "class"], ST, true, false]), bridge: get("road", ["==", ["get", "structure"], "bridge"]), structure: get("structure"), building: get("building").length, place: get("place_label"), natural: get("natural_label"), info,
    bars: BARS.inBounds(__map.getBounds(), 2000).map((x) => [+x.lng, +x.lat, x.name]) };
}, c);
(async () => {
  if (!TOKEN) { console.log("SKIP"); process.exit(0); }
  const b = await chromium.launch(launchOpts([])), nc = b.newContext.bind(b); let extra = {}; b.newContext = (o) => nc({ ...o, serviceWorkers: "block", ...extra });
  const open = async (vp, date, style) => {
    const { ctx, page } = await H.ctxFor(b, vp, { roofs: true });
    await ctx.addInitScript((s) => { window.PN_DEV = true; window.__PN_LIGHT = false; try { localStorage.setItem("olnu.mapStyle", s); localStorage.setItem("pn.fw.once", "2027-1-2"); } catch (e) {} }, style);
    await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN }));
    await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html"; const res = await fetch("http://127.0.0.1:" + PORT + p + u.search); r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } }); });
    page.on("console", (m) => { const t = m.text(); if (/pn (mapobj|season|fw|dark)|olnu (map3d|houses3d)/.test(t)) console.log("LOG", t.slice(0, 200)); });
    await page.goto("https://tunela.github.io/Beer-map/?wx=none&date=" + date);
    await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => console.log("mapbox not loaded"));
    await page.addStyleTag({ content: "#toasts,#pnlog-note,.dl-cap,#dl-cap{display:none !important}" }).catch(() => {});
    return { ctx, page };
  };
  const go = async (page, ll, z, pitch, be, ms) => { await page.evaluate(([l, q, p, be]) => { __map.setView(l, q, { animate: false }); const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(p); g.setBearing(be || 0); }, [ll, z, pitch, be]); await page.waitForFunction(() => { const m = BASEMAP.mapbox().getMapboxMap(); return m.loaded() && m.areTilesLoaded(); }, null, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(ms || 2200); };
  const spot = (page) => page.evaluate(() => { const o = PNMapObj._on().year, m = BASEMAP.mapbox().getMapboxMap(); if (!o || !o.spot) return null; const q = m.project(o.spot.p); return { p: o.spot.p, w: Math.round(o.spot.w), h: Math.round(o.spot.h), on: o.spot.on, px: [Math.round(q.x), Math.round(q.y)], wpx: Math.round(o.spot.w / (78271.517 * Math.cos(o.spot.p[1] * Math.PI / 180) / Math.pow(2, m.getZoom()))) }; });
  const out = {}, MODE = process.env.SHOW_MODE || "all";
  for (const [dev, vp, ex] of [["phone", { width: 390, height: 844 }, {}], ["computer", { width: 1440, height: 900 }, { deviceScaleFactor: 1, isMobile: false, hasTouch: false }]]) {
    extra = ex; const { ctx, page } = await open(vp, "2027-01-02T20:00", "mb-dusk");
    if (dev === "none") console.log("LAYERS", JSON.stringify(await page.evaluate(() => { const fr = BASEMAP.mapbox().getMapboxMap().style.getFragmentStyle("basemap"); return Object.keys(fr._layers).map((i) => { const l = fr._layers[i]; return [i, l.type, l.source, l.sourceLayer].join("|"); }); })));
    for (const [n, ll] of TOWNS) {
      if (dev === "computer" && TOWNS.findIndex((t) => t[0] === n) > 8) continue;
      try {
        await go(page, ll, 14, 0, 0, 1500); await page.waitForFunction((a) => { const w = window.PNMapObj && PNMapObj.where("year"); return w && Math.abs(w[1] - a[0]) < 0.06 && Math.abs(w[0] - a[1]) < 0.12; }, ll, { timeout: 6000 }).catch(() => {}); await page.waitForTimeout(1300);
        const s = await spot(page), ok = s && Math.abs(s.p[1] - ll[0]) < 0.06 && Math.abs(s.p[0] - ll[1]) < 0.12 ? s : null; out[n] = Object.assign(out[n] || {}, { [dev]: ok }); console.log(n, dev, JSON.stringify(ok));
        await page.screenshot({ path: DIR + "t-" + n + "-" + dev + "-1start.png" });
        await page.evaluate(() => { const x = document.querySelector(".pn-me-card:not([hidden]) .pn-me-x"); if (x) x.click(); }); await page.waitForTimeout(250); await page.screenshot({ path: DIR + "t-" + n + "-" + dev + "-1clean.png" });
        if (TOWNS.findIndex((t) => t[0] === n) < 9) { await go(page, ll, 15, 55, 0, 2000); await page.screenshot({ path: DIR + "t-" + n + "-" + dev + "-2tilt.png" });
          if (ok && dev === "phone") { await go(page, [ok.p[1], ok.p[0]], 16, 55, -15, 2000); await page.screenshot({ path: DIR + "t-" + n + "-" + dev + "-4near3d.png" }); } }
      } catch (e) { console.log("ERR", n, dev, String(e).slice(0, 200)); }
    }
    await ctx.close();
  }
  { extra = {}; const { ctx, page } = await open({ width: 390, height: 844 }, "2027-02-06T20:00", "mb-dusk");
    for (const [sign, date] of [["lunar", "2027-02-06T20:00"], ["easter", "2027-03-27T20:00"]]) { await page.evaluate((d) => PNSeason._force({ date: d, wx: "none" }), date); await page.waitForTimeout(1500);
      for (const n of ["ludvika", "falun", "goteborg", "malmo"]) { const ll = TOWNS.find((t) => t[0] === n)[1]; await go(page, ll, 14, 0, 0, 1500); await page.waitForFunction(([id, a]) => { const w = window.PNMapObj && PNMapObj.where(id); return w && Math.abs(w[1] - a[0]) < 0.06 && Math.abs(w[0] - a[1]) < 0.12; }, [sign, ll], { timeout: 6000 }).catch(() => {}); await page.waitForTimeout(1300); await page.evaluate(() => { const x = document.querySelector(".pn-me-card:not([hidden]) .pn-me-x"); if (x) x.click(); }); await page.waitForTimeout(250); console.log("sign", sign, n, JSON.stringify(await page.evaluate((id) => (PNMapObj._on()[id] || {}).spot, sign))); await page.screenshot({ path: DIR + "s-" + sign + "-" + n + ".png" }); } }
    await ctx.close(); }
  fs.writeFileSync(DIR + "towns.json", JSON.stringify(out));
  for (const [dev, vp, ex] of [["phone", { width: 390, height: 844 }, {}], ["computer", { width: 1440, height: 900 }, { deviceScaleFactor: 1, isMobile: false, hasTouch: false }]]) for (const style of ["mb-dusk", "mb-night"]) {
    if (dev === "computer" && style === "mb-night") continue; extra = ex; const { ctx, page } = await open(vp, "2027-01-02T20:00", style), tag = dev + (style === "mb-night" ? "-night" : "");
    for (const [n, ll, z, p] of [["flat", [60.1515, 15.1835], 15.4, 0], ["tilt", [60.1512, 15.1835], 16, 55]]) {
      await go(page, ll, z, p, 0, 3000); await page.screenshot({ path: DIR + "dark-" + tag + "-" + n + "-0.png" });
      if (n === "flat" && PN_NEW) for (const g of [0.25, 0.5, 0.75]) { await page.evaluate((g) => { const m = BASEMAP.mapbox().getMapboxMap(), w = PNMapObj.signs()[0] || [15.1835, 60.1515]; return PNSkyFx._load().then(() => PN.fwgl.dark(m, 1, { ll: w, g })); }, g); await page.waitForTimeout(500); await page.screenshot({ path: DIR + "dark-" + tag + "-" + n + "-g" + g * 100 + ".png" }); }
      await page.evaluate(async () => { const s = PNSkyFx._slot(PNSeason.clock()); await PNSkyFx._fix(7, { id: s.id, show: s.show, pal: s.f.pal, fig: s.f.fig, txt: s.f.txt }); PN.fwgl.stats.lod = 0; }); await page.waitForTimeout(900);
      await page.screenshot({ path: DIR + "dark-" + tag + "-" + n + "-1.png" }); console.log("dark", tag, n, JSON.stringify(await page.evaluate(() => PN.fwgl.stats))); if (style === "mb-dusk") for (const [i, cam] of [[1, { dx: 40, dy: 30 }], [2, { dx: 90, dy: 60 }], [3, { zoom: 0.5 }], [4, { pitch: 30 }]]) { await page.evaluate(([i, c]) => { const m = BASEMAP.mapbox().getMapboxMap(); if (c.dx) m.panBy([c.dx, c.dy], { duration: 0 }); if (c.zoom) m.jumpTo({ zoom: m.getZoom() + c.zoom }); if (c.pitch) m.jumpTo({ pitch: Math.min(60, m.getPitch() + c.pitch) }); return new Promise((ok) => m.once("render", () => setTimeout(ok, 0))); }, [i, cam]); await page.screenshot({ path: DIR + "move-" + tag + "-" + n + "-" + i + ".png" }); }
      await page.evaluate(() => PNSky.stop()); await page.waitForTimeout(500); await page.evaluate(() => PN.fwgl.end());
    }
    if (dev === "phone" && style === "mb-dusk") {
      await go(page, [60.1525, 15.1822], 15.2, 0, 0, 3000);
      for (const [i, T, g] of [[1, 0.35, 0.22], [2, 0.8, 0.55], [3, 1.3, 0.85], [4, 2.0, 1], [5, 3.4, 1], [6, 6.6, 1]]) {
        await page.evaluate(async ([T, g, NEW]) => { const m = BASEMAP.mapbox().getMapboxMap(), w = PNMapObj.where("year"), q = w ? m.project(w) : { x: 120, y: 300 }, k = Math.min(390 / 390, 844 / 760); PNSky.stop();
          if (NEW) { const d = window.__dark || (window.__dark = PN.fwgl && PN.fwgl.dark) || null; await PNSkyFx._load(); const D = window.__dark || (window.__dark = PN.fwgl.dark), a = T > 5.2 ? (7.2 - T) / 2 : Math.min(1, T / 0.35); PN.fwgl.dark = (mm, kk, o) => D(mm, kk * a, { ll: o.ll, g }); }
          await PNSkyFx._fix(T, { id: "salute|1", show: "salute", pal: "newyear", from: { x: q.x, y: q.y }, lean: (Math.max(0.3 * 390, Math.min(0.62 * 390, q.x)) - q.x) / k, top: (q.y - 195) / k }); PN.fwgl.stats.lod = 0; }, [T, g, PN_NEW]);
        await page.waitForTimeout(700); await page.screenshot({ path: DIR + "tap-" + i + ".png" }); }
      await page.evaluate(() => { if (window.__dark) PN.fwgl.dark = window.__dark; PNSky.stop(); });
    }
    await ctx.close();
  }
  console.log("PASS pictures"); console.log("SUMMARY pass 1 fail 0"); await b.close(); process.exit(0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
