// pictures + numbers only (not a test): 2027 in other towns, on the real map. usage: node looks-map-pw.js <port>
const { chromium } = require("playwright"); const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js"); const fs = require("fs");
const PORT = process.argv[2], DIR = SP + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
const PN_NEW = fs.readFileSync(require("path").join(__dirname, "../../docs/js/fwgl.js"), "utf8").includes("dark: dark");
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const TOWNS = [["ludvika", [60.1496, 15.1878]], ["leksand", [60.7307, 14.9993]], ["falun", [60.6065, 15.6355]], ["borlange", [60.4858, 15.4371]], ["mora", [61.007, 14.543]], ["goteborg", [57.7089, 11.9746]], ["stockholm", [59.3293, 18.0686]], ["malmo", [55.605, 13.0038]], ["oslo", [59.9139, 10.7522]], ["uppsala", [59.8586, 17.6389]], ["linkoping", [58.4108, 15.6214]], ["lund", [55.7047, 13.191]], ["helsingborg", [56.0465, 12.6945]], ["umea", [63.8258, 20.263]], ["orebro", [59.2753, 15.2134]], ["jonkoping", [57.7826, 14.1618]], ["visby", [57.6348, 18.2948]], ["vasteras", [59.6099, 16.5448]], ["are", [63.399, 13.081]], ["ostersund", [63.1792, 14.6357]], ["smedjebacken", [60.1405, 15.4128]], ["kobenhavn", [55.6761, 12.5683]]];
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
  const OLD = require("path").join(__dirname, "olddocs"), TYPE = { html: "text/html", js: "text/javascript", css: "text/css", json: "application/json", svg: "image/svg+xml", png: "image/png", webp: "image/webp", woff2: "font/woff2" }; let root = "";   // the app before this lane, from the disk
  const open = async (vp, date, style) => {
    const { ctx, page } = await H.ctxFor(b, vp, { roofs: true });
    await ctx.addInitScript((s) => { window.PN_DEV = true; window.__PN_LIGHT = false; try { localStorage.setItem("olnu.mapStyle", s); localStorage.setItem("pn.fw.once", "2027-1-2"); } catch (e) {} }, style);
    await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN }));
    await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html"; if (root && p !== "/config.js") { try { return r.fulfill({ status: 200, body: fs.readFileSync(root + p), headers: { "content-type": TYPE[p.split(".").pop()] || "application/octet-stream" } }); } catch (e) { return r.fulfill({ status: 404, body: "" }); } } const res = await fetch("http://127.0.0.1:" + PORT + p + u.search); r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } }); });
    page.on("console", (m) => { const t = m.text(); if (/pn (mapobj|season|fw|dark)|olnu (map3d|houses3d)/.test(t)) console.log("LOG", t.slice(0, 200)); });
    await page.goto("https://tunela.github.io/Beer-map/?wx=none&date=" + date);
    await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => console.log("mapbox not loaded"));
    await page.addStyleTag({ content: "#toasts,#pnlog-note,.dl-cap,#dl-cap{display:none !important}" }).catch(() => {});
    return { ctx, page };
  };
  const go = async (page, ll, z, pitch, be, ms) => { await page.evaluate(([l, q, p, be]) => { __map.setView(l, q, { animate: false }); const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(p); g.setBearing(be || 0); }, [ll, z, pitch, be]); await page.waitForFunction(() => { const m = BASEMAP.mapbox().getMapboxMap(); return m.loaded() && m.areTilesLoaded(); }, null, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(ms || 2200); };
  const spot = (page) => page.evaluate(() => { const o = PNMapObj._on().year, m = BASEMAP.mapbox().getMapboxMap(); if (!o || !o.spot) return null; const q = m.project(o.spot.p); return { p: o.spot.p, w: Math.round(o.spot.w), h: Math.round(o.spot.h), on: o.spot.on, px: [Math.round(q.x), Math.round(q.y)], wpx: Math.round(o.spot.w / (78271.517 * Math.cos(o.spot.p[1] * Math.PI / 180) / Math.pow(2, m.getZoom()))) }; });
  // one film frame = one step of our own clock (33 ms): the timers and animation frames of the page run in the order of a real phone with 30 pictures a second
  const CLOCK = () => { const now0 = performance.now.bind(performance), raf0 = window.requestAnimationFrame.bind(window), caf0 = window.cancelAnimationFrame.bind(window); let vt = null, q = [], n = 1e9;
    performance.now = () => (vt == null ? now0() : vt); window.requestAnimationFrame = (f) => { if (vt == null) return raf0(f); q.push([++n, f]); return n; }; window.cancelAnimationFrame = (i) => { if (i > 1e9) q = q.filter((x) => x[0] !== i); else caf0(i); };
    window.__film = { on() { vt = now0(); }, off() { const L = q; vt = null; q = []; L.forEach((x) => raf0(x[1])); }, step(ms) { vt += ms; const L = q; q = []; L.forEach((x) => { try { x[1](vt); } catch (e) { console.log("film " + e); } }); return L.length; } }; };
  for (const [name, ll, z, p, T0, dir] of [["new-tilt", [60.1510, 15.1830], 15.2, 50, 17.9, ""], ["old-tilt", [60.1510, 15.1830], 15.2, 50, 17.9, OLD], ["new-flat", [60.1514, 15.1830], 14.8, 0, 17.9, ""], ["old-flat", [60.1514, 15.1830], 14.8, 0, 17.9, OLD]]) {
    if (dir && !fs.existsSync(dir)) continue; root = dir;
    const { ctx, page } = await open({ width: 390, height: 844 }, "2027-01-02T20:00", "mb-dusk"); await page.evaluate(CLOCK);
    await go(page, [60.1496, 15.1878], 14, 0, 0, 3500);   // the first look at the town: the year gets its place
    await go(page, [ll[0] + 0.002, ll[1] + 0.006], z, p, 0, 2500); await go(page, ll, z + 0.8, p, 0, 2500); await go(page, ll, z, p, 0, 3500);   // the tiles of the whole trip are there
    await page.evaluate(async (T) => { const s = PNSkyFx._slot(PNSeason.clock()); window.__sc = await PNSkyFx._fix(T, { id: s.id, show: s.show, pal: s.f.pal, fig: ["2027"], txt: s.f.txt }); PN.fwgl.stats.lod = 0; }, T0); await page.waitForTimeout(600);
    const N = 126, meta = await page.evaluate(async (N) => {
      const m = BASEMAP.mapbox().getMapboxMap(), c0 = m.getCenter(), z0 = m.getZoom(), W = 780, H = 1688, cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d"); window.__fr = []; let busy = 0;
      const cf = document.createElement("canvas"); cf.width = W; cf.height = H; const gf = cf.getContext("2d"); let nf = -1;   // a chip canvas is empty when it was not drawn in this step; the screen keeps its last picture, so do we
      const snap = () => { g.drawImage(m.getCanvas(), 0, 0, W, H); const e = document.querySelector(".ss-sky"), f = document.querySelector(".pn-fw"), put = (c, x) => { const r = x.getBoundingClientRect(); c.drawImage(x, r.left * 2, r.top * 2, r.width * 2, r.height * 2); };
        if (e && e.width) put(g, e); if (f && f.width && f.style.display !== "none") { if (PN.fwgl.stats.frames !== nf) { nf = PN.fwgl.stats.frames; gf.clearRect(0, 0, W, H); put(gf, f); } g.drawImage(cf, 0, 0); } };
      const lin = (t) => t, ez = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)); let on = 0; __film.on();
      for (let i = 0; i < N; i++) {
        if (i === 6) m.panBy([150, 110], { duration: 1100, easing: ez }); if (i === 42) m.panBy([-230, -150], { duration: 1100, easing: ez }); if (i === 78) m.easeTo({ center: c0, zoom: z0 + 0.7, duration: 1200, easing: ez });
        __sc.fix += 0.033; m.triggerRepaint(); __film.step(33); snap(); const b = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.92)); window.__fr.push(b);
      }
      __film.off(); return { n: window.__fr.length, z: m.getZoom(), dark: PN.fwgl.stats.dark || 0, lod: PN.fwgl.stats.lod };
    }, N); console.log("film", name, JSON.stringify(meta));
    for (let i = 0; i < meta.n; i++) { const s64 = await page.evaluate(async (i) => { const a = new Uint8Array(await window.__fr[i].arrayBuffer()); let s = ""; for (let k = 0; k < a.length; k += 32768) s += String.fromCharCode.apply(null, a.subarray(k, k + 32768)); return btoa(s); }, i); fs.writeFileSync(DIR + "film-" + name + "-" + String(i).padStart(3, "0") + ".jpg", Buffer.from(s64, "base64")); }
    await page.waitForTimeout(500); await page.screenshot({ path: DIR + "film-" + name + "-ui.png" }); await ctx.close();
  }
  root = "";
  for (const [dev, vp, ex] of [["phone", { width: 390, height: 844 }, {}], ["computer", { width: 1440, height: 900 }, { deviceScaleFactor: 1, isMobile: false, hasTouch: false }]]) for (const style of ["mb-dusk", "mb-night"]) {
    if (dev === "computer" && style === "mb-night") continue; extra = ex; const { ctx, page } = await open(vp, "2027-01-02T20:00", style), tag = dev + (style === "mb-night" ? "-night" : ""); await go(page, [60.1496, 15.1878], 14, 0, 0, 3000);
    for (const [n, ll, z, p] of dev === "phone" ? [["flat", [60.1514, 15.1830], 14.7, 0], ["tilt", [60.1512, 15.1828], 15.3, 50]] : [["flat", [60.1515, 15.1845], 15.3, 0], ["tilt", [60.1512, 15.1840], 15.8, 50]]) {
      await go(page, ll, z, p, 0, 3000); await page.screenshot({ path: DIR + "dark-" + tag + "-" + n + "-0.png" });
      if (n === "flat" && PN_NEW) for (const g of [0.25, 0.5, 0.75]) { await page.evaluate((g) => { const m = BASEMAP.mapbox().getMapboxMap(), w = PNMapObj.signs()[0] || [15.1835, 60.1515]; return PNSkyFx._load().then(() => PN.fwgl.dark(m, 1, { ll: w, g })); }, g); await page.waitForTimeout(500); await page.screenshot({ path: DIR + "dark-" + tag + "-" + n + "-g" + g * 100 + ".png" }); }
      for (const T of [16, 21.3]) { await page.evaluate(async (T) => { const s = PNSkyFx._slot(PNSeason.clock()); PNSky.stop(); await PNSkyFx._fix(T, { id: s.id, show: s.show, pal: s.f.pal, fig: ["2027"], txt: s.f.txt }); PN.fwgl.stats.lod = 0; }, T); await page.waitForTimeout(900); await page.screenshot({ path: DIR + "dark-" + tag + "-" + n + "-T" + Math.round(T) + ".png" }); await page.evaluate(() => PNSky.stop()); }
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
