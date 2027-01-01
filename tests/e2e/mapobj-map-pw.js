// js/mapobj.js + js/seasoncal.js on the REAL Mapbox map (owner 1 Jan 2027: "Maybe have some 2027 3D things on the map" / "You can
// prepare for Chinese New Year. You can prepare for the Slavic Christmas"). The golden year lies on the lake 1-3 January (tap = one
// bounce, one text, a small salute), then the signs of the next weeks: one page, the clock jumps from day to day (PNSeason._force).
// Each sign stands on water or in a park, near the bars, never on a bar. Needs MAPBOX_TEST_TOKEN (skips without it).
// usage: node mapobj-map-pw.js <port>   Mapbox map loads: 2. Pictures: out/ui1-shots/obj-<day>-<view>-<style>.png
const { chromium } = require("playwright");
const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js");
const fs = require("fs");
const PORT = process.argv[2], DIR = SP + "ui1-shots/";
fs.mkdirSync(DIR, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 500))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
async function open(b, date, style) {
  const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, {});
  await ctx.addInitScript((s) => { window.PN_DEV = true; window.__PN_LIGHT = false; try { localStorage.setItem("olnu.mapStyle", s); } catch (e) {} }, style);
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN }));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
    const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    const res = await fetch("http://127.0.0.1:" + PORT + p + u.search);
    r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } });
  });
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message); }); page.on("console", (m) => { const t = m.text(); if (/olnu (map3d|houses3d)|pn (mapobj|season)/.test(t)) errs.push(t.slice(0, 160)); });
  await page.goto("https://tunela.github.io/Beer-map/?date=" + date);
  await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => console.log("mapbox not loaded"));
  const T = (ms) => page.waitForTimeout(ms);
  const view = async (ll, z, pitch, bearing, ms) => { await page.evaluate(([l, q, p, be]) => { __map.setView(l, q, { animate: false }); const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(p); g.setBearing(be || 0); }, [ll, z, pitch, bearing]); await T(ms || 2600); };
  const shot = (n) => page.screenshot({ path: DIR + "obj-" + n + ".png" });
  return { ctx, page, errs, view, shot, T };
}
const TOWN = [60.1527, 15.1812], STREET = [60.1508, 15.1876];
// one sign: where it lies and what is drawn there (null on a build without js/mapobj.js: then this script only takes the pictures)
const sign = (page, id) => page.evaluate((id) => { if (!window.PNMapObj) return null; const g = BASEMAP.mapbox().getMapboxMap(), o = PNMapObj._on()[id]; if (!o || !o.spot) return { ids: Object.keys(PNMapObj._on()) };
  const q = g.project(o.spot.p), w = o.spot.w / 2, near = BARS.inBounds(__map.getBounds(), 400).map((b) => { const dx = Math.abs(b.lng - o.spot.p[0]) * 55408 - w, dy = Math.abs(b.lat - o.spot.p[1]) * 111400 - o.spot.h / 2; return Math.max(dx, dy); });
  return { on: o.spot.on, p: o.spot.p, w: Math.round(o.spot.w), h: Math.round(o.spot.h), drawn: g.queryRenderedFeatures([[q.x - 6, q.y - 6], [q.x + 6, q.y + 6]], { layers: ["pn-o-" + id] }).length, bar: Math.round(Math.min(...near)), ids: Object.keys(PNMapObj._on()) }; }, id);
async function year(b) {
  const { ctx, page, errs, view, shot, T } = await open(b, "2027-01-01T20:00", "mb-dusk");
  await view(TOWN, 14.8, 0, 0, 9000); await shot("0101-evening-dusk");
  await page.waitForFunction(() => window.PNMapObj && PNMapObj._on().year && PNMapObj._on().year.spot, null, { timeout: 30000 }).catch(() => {});
  const s = await sign(page, "year");
  ok(!s || (s.on === "water" && s.w > 400 && s.bar >= 50), "the year 2027 lies on the water near the bars, 50 m or more from each bar", s);
  await T(2500); await shot("0101-flat-dusk"); await view(TOWN, 14.8, 55); await shot("0101-tilt-dusk");
  if (s && s.p) {
    await view([s.p[1], s.p[0]], 16, 58, -18); await shot("0101-near-dusk"); const q = await sign(page, "year"); ok(q.drawn > 0, "it is drawn there", q);
    const p = await page.evaluate((w) => { const q = BASEMAP.mapbox().getMapboxMap().project(w); return { x: q.x, y: q.y }; }, s.p);
    await page.mouse.click(p.x, p.y); await T(900); await shot("0101-tap1-dusk"); const toast = await page.evaluate(() => document.getElementById("toasts").textContent); ok(/Välkommen till 2027/.test(toast), "a tap = one text", { toast });
    await T(900); await shot("0101-tap2-dusk");
  }
  return { ctx, page, errs, view, shot, T };
}
const DAYS = [["0104", "2027-01-04T20:00", ""], ["0105", "2027-01-05T20:00", "star"], ["0106", "2027-01-06T20:00", "orthojul"], ["0113", "2027-01-13T20:00", "knut"], ["0206", "2027-02-06T20:00", "lunar"], ["0209", "2027-02-09T20:00", "semla"], ["0214", "2027-02-14T20:00", "heart"]];
(async () => {
  if (!TOKEN) { console.log("SKIP no MAPBOX_TEST_TOKEN"); process.exit(0); }
  const b = await chromium.launch(launchOpts([])), nc = b.newContext.bind(b); b.newContext = (o) => nc({ ...o, serviceWorkers: "block" });
  for (const style of ["mb-dusk", "mb-night"]) {
    const st = style.slice(3), X = st === "dusk" ? await year(b) : await open(b, "2027-01-04T20:00", style), { ctx, page, errs, view, shot, T } = X;
    for (const [day, date, id] of DAYS) {
      await view(TOWN, 14.8, 0, 0, 800); await page.evaluate((d) => PNSeason._force({ date: d, wx: "none" }), date); await T(4200); await shot(day + "-flat-" + st);
      const s = await sign(page, id || "year");
      if (!id) ok(!s || !s.on, st + " " + day + ": the year is gone", s); else ok(!s || (s.on && s.bar >= 50 && s.ids.length <= 4), st + " " + day + ": the sign " + id + " stands free, 50 m or more from each bar", s);
      await view(TOWN, 14.8, 55); await shot(day + "-tilt-" + st); const q = id && (await sign(page, id)); if (q && q.p) { await view([q.p[1], q.p[0]], 16.2, 52, -12); await shot(day + "-near-" + st); }
      await view(STREET, 17.2, 58, 0, 3200); await shot(day + "-street-" + st);
    }
    ok(errs.length === 0, st + ": no page errors", errs); await ctx.close();
  }
  console.log("SUMMARY pass " + pass + " fail " + fail); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
