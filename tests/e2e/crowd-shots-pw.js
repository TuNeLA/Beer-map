// pictures only (not a test, never merged): people and bars on the REAL map. usage: node crowd-shots-pw.js <port> <tag=live|beta|new|bg> [scenes] [devices] [views]
const pw = require("playwright"); const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js"); const fs = require("fs"), path = require("path");
const D = require("./crowd-data.js"), PORT = process.argv[2], TAG = process.argv[3] || "new", SCN = (process.argv[4] || "fri").split(","), DEV = (process.argv[5] || "phone,pc").split(","), VX = process.argv[6] ? new RegExp(process.argv[6]) : /./, DIR = SP + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(b) });
const MID = [60.1506, 15.1872];
const VW = { "z13-flat": [MID, 13], "z15-flat": [MID, 15], "z17-flat": [[60.1506, 15.1874], 17], "z13-3d": [MID, 13, 55, -20], "z15-3d": [MID, 15, 55, -20], "z17-3d": [[60.1506, 15.1874], 17, 55, -20], "z14-flat": [MID, 14], "z16-flat": [[60.1506, 15.1874], 16], "z16-3d": [[60.1506, 15.1874], 16, 55, -20], "z18-flat": [[60.15124, 15.18797], 18] };
const VP = { phone: { width: 390, height: 844 }, pc: { width: 1440, height: 900 } };
const wait = (p, ms) => p.waitForTimeout(ms);
const idle = (page, cap) => page.evaluate((cap) => new Promise((res) => { try { const g = BASEMAP.mapbox().getMapboxMap(), t = setTimeout(res, cap); g.once("idle", () => { clearTimeout(t); res(); }); g.triggerRepaint(); } catch (e) { res(); } }), cap || 9000).catch(() => {});
async function open(b, dev, S) {
  const { ctx, page } = await H.ctxFor(b, VP[dev], { roofs: true, trees: true, noSW: true, checkin: false });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem("pp")) { sessionStorage.setItem("pp", "1"); localStorage.setItem("olnu.mapStyle", "mb-dusk"); localStorage.setItem("olnu.ute.coach", "1"); } } catch (e) {} });
  const rpc = Object.assign({}, D.base(), { public_config: () => ({ v: 1, mapbox_token: TOKEN }), live_beers: () => S.b(), live_checkins: () => S.c(), live_others: () => [], heat_points: () => [], group_now: () => ({ v: 1, now: D.iso(0), members: 6, out: [], last: null }) });
  for (const k of Object.keys(rpc)) await page.route(new RegExp("rest/v1/rpc/" + k + "(\\?|$)"), (r) => { let body = {}; try { body = JSON.parse(r.request().postData() || "{}"); } catch (e) {} return J(r, rpc[k](body)); });
  const OLD = path.join(__dirname, "old-docs", TAG);
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    const f = path.join(OLD, p); if (p !== "/config.js" && fs.existsSync(f)) return r.fulfill({ status: 200, body: fs.readFileSync(f), headers: { "content-type": /\.css$/.test(p) ? "text/css" : /\.js$/.test(p) ? "text/javascript" : /\.json$/.test(p) ? "application/json" : "text/html" } });
    try { const x = await fetch("http://127.0.0.1:" + PORT + p + u.search); await r.fulfill({ status: x.status, body: Buffer.from(await x.arrayBuffer()), headers: { "content-type": x.headers.get("content-type") || "text/html" } }); } catch (e) { r.abort().catch(() => {}); } });
  page.errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) page.errs.push(e.message.slice(0, 200)); });
  await page.goto("https://tunela.github.io/Beer-map/?wx=clear", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded() && window.GLBARS && GLBARS.on() && PN.s && PN.s.firstLoadDone, null, { timeout: 60000 }).catch(() => console.log("  map not fully on"));
  await page.waitForFunction(() => !document.getElementById("pn-splash"), null, { timeout: 15000 }).catch(() => {});
  await page.addStyleTag({ content: "#toasts,#dl-cap,.dl-empty,.takeover,.mx-pop,.pn-saver{display:none !important}" }).catch(() => {});
  return { ctx, page };
}
const go = async (page, v) => { const [ll, z, pitch, be] = VW[v];
  await page.evaluate(([l, q, p, be]) => { try { __map.closePopup(); } catch (e) {} __map.setView(l, q, { animate: false }); const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(p || 0); g.setBearing(be || 0); }, [ll, z, pitch, be]);
  await page.waitForFunction(() => { const m = BASEMAP.mapbox().getMapboxMap(); return m.loaded() && m.areTilesLoaded(); }, null, { timeout: 20000 }).catch(() => {}); await idle(page, 6000);
  if (z >= 14) await page.waitForFunction(() => { try { const s = BASEMAP.mapbox().getMapboxMap().getSource("olnu-houses"); return s && s._data && s._data.features && s._data.features.length > 20; } catch (e) { return true; } }, null, { timeout: 9000, polling: 300 }).catch(() => {});
  await wait(page, 2200); await idle(page, 4000); };
// what is drawn: every sign, face, number and name (CSS px on the screen)
const look = (page) => page.evaluate(() => { const g = BASEMAP.mapbox().getMapboxMap(), out = { zoom: __map.getZoom(), pitch: g.getPitch(), bars: [], dom: [] };
  try { (GLBARS._view() || []).forEach((v) => { const p = GLBARS._parts(v.id), m = GLBARS._marker(v.id), ll = m && m.getLatLng(), q = ll && g.project([ll.lng, ll.lat]); out.bars.push({ id: v.id, name: v.name, x: +v.x.toFixed(1), y: +v.y.toFixed(1), gx: q && +q.x.toFixed(1), gy: q && +q.y.toFixed(1), full: v.full, n: v.n, lbl: v.lbl, shown: v.shown, parts: p && p.parts.map((a) => [a.sel, +a.l.toFixed(1), +a.t.toFixed(1), +a.r.toFixed(1), +a.b.toFixed(1)]) }); }); } catch (e) { out.err = e.message; }
  try { const pl = g.queryRenderedFeatures({ layers: ["olnu-place"] }); out.places = pl.map((f) => { const q = g.project(f.geometry.coordinates); return [f.properties.id, +q.x.toFixed(1), +q.y.toFixed(1)]; }); } catch (e) {}
  document.querySelectorAll(".al-m, .pn-p, .pn-cl, .ap-pin").forEach((e) => { const r = e.getBoundingClientRect(); if (r.width) out.dom.push([e.className.slice(0, 40), Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]); });
  try { const c = GLBARS._crowds(); out.crowds = Object.keys(c).map((k) => ({ id: k, n: c[k].n, ll: c[k].ll, nf: c[k].nf })); } catch (e) {}
  return out; });
const bare = (page, on) => page.evaluate((on) => { const m = BASEMAP.mapbox().getMapboxMap(), ids = (m.getStyle().layers || []).map((l) => l.id).filter((i) => /^olnu-(bar|place|me|heat|clouds)/.test(i));
  ids.forEach((i) => { try { m.setLayoutProperty(i, "visibility", on ? "none" : "visible"); } catch (e) {} }); document.querySelectorAll(".leaflet-marker-pane,.leaflet-alive-pane,.leaflet-pane[class*=pins],.leaflet-zones-pane").forEach((e) => { e.style.visibility = on ? "hidden" : ""; }); return ids.length; }, on);
(async () => {
  if (!TOKEN) { console.log("SKIP"); process.exit(0); }
  const b = await pw.chromium.launch(launchOpts(["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])), info = {};
  for (const dev of DEV) {
    const S = { b: D.SC[SCN[0]].beers, c: D.SC[SCN[0]].cis }, t0 = Date.now(), { ctx, page } = await open(b, dev, S); await wait(page, 3000);
    for (const k of SCN) {
      S.b = D.SC[k].beers; S.c = D.SC[k].cis; await page.evaluate(() => { try { PN.landing && PN.landing._reset(); PN.since && PN.since._reset(); } catch (e) {} return PN.refresh(); }).catch(() => {}); await wait(page, 2500);
      for (const v of Object.keys(VW)) { if (!VX.test(v)) continue; await go(page, v); const n = (TAG === "bg" ? "bg" : TAG + "-" + k) + "-" + dev + "-" + v;
        info[n] = await look(page).catch((e) => ({ err: e.message })); if (TAG === "bg") { await bare(page, true); await idle(page, 4000); await wait(page, 300); }
        await page.screenshot({ path: DIR + n + ".png" }); if (TAG === "bg") await bare(page, false); console.log(n, Math.round((Date.now() - t0) / 1000) + " s"); }
    }
    console.log(TAG, dev, "errors", JSON.stringify(page.errs)); await ctx.close();
  }
  fs.writeFileSync(DIR + "info-" + TAG + "-" + SCN.join("_") + "-" + DEV.join("_") + ".json", JSON.stringify(info));
  console.log("PASS pictures"); console.log("SUMMARY pass 1 fail 0"); await b.close(); process.exit(0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
