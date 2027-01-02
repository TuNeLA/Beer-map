// Owner 31 Dec 2026: "buildings has been added but there is some overlap with the old ones", 1 Jan 2027: "you have removed the
// buildings that we actually got from Lantmäteriet ... It's not showing all the buildings". REAL Mapbox GL + the real roof generator:
// in Ludvika Mapbox's own houses are at opacity 0 AND every Lantmäteriet house in the view is drawn by us (the 31 Dec fix hid
// Mapbox's houses but still left out ours under them: this test fails on that version), outside the area Mapbox's are back.
// Needs MAPBOX_TEST_TOKEN (skips without it). usage: node houses-map-pw.js <port>   Mapbox map loads: 2. Pictures: out/ui1-shots/houses-*.png
const { chromium } = require("playwright");
const { H, TOKEN, launchOpts, closeCounted, SP } = require("./map3-lib.js");
const fs = require("fs");
const PORT = process.argv[2], TAG = process.argv[3] || "t", DIR = SP + "ui1-shots/";
fs.mkdirSync(DIR, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 500))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
async function settle(page, ms) {
  await page.waitForFunction(() => { try { const m = BASEMAP.mapbox().getMapboxMap(); return BASEMAP.loaded() && m.loaded() && m.areTilesLoaded(); } catch (e) { return true; } }, null, { timeout: 40000 }).catch(() => {});
  await page.waitForTimeout(ms || 1200);
}
// every solid of the data whose middle is in the view must be drawn by one of our layers
const missing = (page) => page.evaluate(async () => {
  const g = BASEMAP.mapbox().getMapboxMap(), b = __map.getBounds(), D = [0.02, 0.04], out = []; let n = 0;
  const ids = ["olnu-roofs-3d", "olnu-roofs-rest", "olnu-houses-3d", "olnu-houses-far", "olnu-bars-3d", "olnu-arena-3d", "olnu-bars-body", "olnu-bar-house"].filter((l) => g.getLayer(l) && g.getZoom() >= (g.getLayer(l).minzoom || 0) && g.getZoom() < (g.getLayer(l).maxzoom || 24));
  for (let y = Math.floor(b.getSouth() / D[0]); y <= Math.floor(b.getNorth() / D[0]); y++) for (let x = Math.floor(b.getWest() / D[1]); x <= Math.floor(b.getEast() / D[1]); x++) {
    const r = await fetch("./buildings3d/lm-" + y + "_" + x + ".json"); if (!r.ok) continue;
    for (const f of (await r.json()).features) {
      const q = f.geometry.coordinates[0]; let X = 0, Y = 0; for (let i = 0; i < q.length - 1; i++) { X += q[i][0]; Y += q[i][1]; } X /= q.length - 1; Y /= q.length - 1;
      if (!b.pad(-0.08).contains([Y, X]) || (window.LANDMARKS3D && LANDMARKS3D.owns([X, Y]))) continue; n++;   // owns: drawn by js/landmarks3d.js (test: trees-pw.js)
      if (g.getZoom() >= HOUSES3D.Z_MIN && MAP3D._stats().roofsOn && MAP3D._has(q[0])) continue;   // true roofs (js/houses-gl.js): not a layer that one can ask
      const pts = [g.project([X, Y])].concat(q.slice(0, 6).map((k) => g.project([k[0] + (X - k[0]) * 0.08, k[1] + (Y - k[1]) * 0.08])));
      if (!pts.some((k) => g.queryRenderedFeatures([[k.x - 2, k.y - 2], [k.x + 2, k.y + 2]], { layers: ids }).length)) out.push([+Y.toFixed(5), +X.toFixed(5), f.properties]);
    }
  }
  return { n, miss: out.length, list: out.slice(0, 5) };
});
const PIT = [60.14997, 15.18679];
async function open(b, style, tag) {
  const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { roofs: true });
  await ctx.addInitScript((s) => { try { localStorage.setItem("olnu.mapStyle", s); } catch (e) {} }, style);
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN }));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
    const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    const res = await fetch("http://127.0.0.1:" + PORT + p + u.search);
    r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } });
  });
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("console", (m) => { const t = m.text(); if ((m.type() === "error" && !/Failed to load resource|404|ERR_|net::/.test(t)) || /olnu (map3d|houses3d)|generate building|building-gen/.test(t)) errs.push(t.slice(0, 160)); });
  await page.goto("https://tunela.github.io/Beer-map/");
  await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => console.log("mapbox not loaded"));
  await settle(page, 2500);
  const view = async (ll, z, pitch, bearing, name) => {
    await page.evaluate(([l, q, p, be]) => { __map.setView(l, q, { animate: false }); const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(p); g.setBearing(be); }, [ll, z, pitch, bearing]);
    await settle(page, 2500); await page.waitForFunction((lud) => { const s = MAP3D._stats(); return s.lm ? (s.roofs && s.roofs.state === "no") || s.roofsOn : !lud; }, ll[0] > 60, { timeout: 20000 }).catch(() => {});   // in Ludvika our houses must come: wait for them (an empty list was "ready" before)
    await page.waitForTimeout(1500);
    if (name) await page.screenshot({ path: DIR + "houses-" + tag + "-" + name + ".png" }); return page.evaluate(() => MAP3D._stats());
  };
  const op = () => page.evaluate(() => { const f = BASEMAP.mapbox().getMapboxMap().style.getFragmentStyle("basemap"); return JSON.stringify(f.getPaintProperty("3d-building", "fill-extrusion-opacity")); });
  return { ctx, page, errs, view, op };
}
(async () => {
  if (!TOKEN) { console.log("SKIP no MAPBOX_TEST_TOKEN"); process.exit(0); }
  const b = await chromium.launch(launchOpts([]));
  const nc = b.newContext.bind(b); b.newContext = (o) => nc({ ...o, serviceWorkers: "block" });
  {
    const { ctx, page, errs, view, op } = await open(b, "mb-dusk", "dusk");
    let s = await view(PIT, 17, 0, 0, "1-2d"), o = await op();
    ok(o === "0", "Ludvika, Carlavägen: Mapbox's own houses are hidden", { o });
    ok(s.mbHid && s.lm > 1000, "the Lantmäteriet solids are there", { lm: s.lm, mbHid: s.mbHid });
    let m = await missing(page); ok(m.n > 30 && m.miss === 0, "EVERY Lantmäteriet house in the view is drawn (" + m.n + ")", m);
    ok(s.roofs && s.roofs.state === "ok" && s.roofsOn && s.roofs.way === "mesh" && s.roofs.mesh.tri > 500 && !s.roofs.mesh.err, "real roofs and windows are drawn, by our own layer", s.roofs);
    await view(PIT, 16, 0, 0, "2-2d-far"); m = await missing(page); ok(m.n > 150 && m.miss === 0, "zoom 16: every house is drawn (" + m.n + ")", m);
    await view(PIT, 17, 55, 0, "3-3d"); await view(PIT, 18, 60, -25, "4-pitchers"); await view([60.1503, 15.1905], 16, 58, 0, "5-town"); await view([60.1466, 15.1965], 17, 58, 0, "6-villas"); await view([60.1425, 15.1770], 16, 58, 0, "7-industry");
    await view([59.3326, 18.0649], 17, 0, 0, "8-stockholm"); o = await op();
    ok(/^\["interpolate"/.test(o), "Stockholm (no Lantmäteriet data): Mapbox's houses are back", { o });   // basemap.js buildingsNear() sets this value
    await view(PIT, 17, 0, 0); ok(await op() === "0", "back in Ludvika: hidden again"); m = await missing(page); ok(m.miss === 0 && await page.evaluate(() => MAP3D._stats().roofsOn), "and every house is there again with its roof (" + m.n + ")", m);
    ok(errs.length === 0, "no page / console errors", errs); await ctx.close();
  }
  {
    const { ctx, page, errs, view } = await open(b, "mb-night", "night");
    const s = await view(PIT, 17, 0, 0, "1-2d"); ok(s.roofsOn, "night style: roofs on", s.roofs); await view(PIT, 17, 55, 0, "3-3d"); await view([60.1503, 15.1905], 16, 58, 0, "5-town");
    ok(errs.length === 0, "night style: no errors", errs); await ctx.close();
  }
  console.log("SUMMARY pass " + pass + " fail " + fail); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
