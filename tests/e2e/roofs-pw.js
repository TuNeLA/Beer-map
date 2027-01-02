// roofs-pw.js — owner 1 Jan 2027: "you have removed the buildings that we actually got from Lantmäteriet ... It's not showing all the
// buildings ... There shouldn't be buildings within buildings ... make sure that the buildings are the best".
// Stub Mapbox style (no token), real mapbox-gl 3.32 and the real roof generator (WASM: env ROOF_WASM=<file>, else api.mapbox.com).
// 2 Jan 2027: the first way is js/houses-gl.js (true roofs, no file from Mapbox), the second Mapbox's own building layer (pn_mesh = 0), the last plain
// blocks. And the trip of the owner (I-203): Ludvika, the edge of the town, Leksand, back: the roofs must be there again. Warm bar houses (I-197).
// Usage: node roofs-pw.js <port>   env SHOTS=<dir>: pictures
const { H, launchOpts } = require("./map3-lib.js"); const { chromium } = require("playwright"); const fs = require("fs");
const PORT = process.argv[2], SHOTS = process.env.SHOTS || "", WASM = process.env.ROOF_WASM || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x === undefined || c ? "" : " " + JSON.stringify(x).slice(0, 900))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
// like the real map: no 3D light (js/basemap.js look() takes it away) and the real land colours
const LAND = { "mb-dusk": "#6a6790", "mb-night": "#4a5678" }, styleOf = (k) => ({ version: 8, name: "stub", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": LAND[k] } }] });
async function open(b, o = {}) {
  const look = o.look || "mb-dusk";
  const { ctx, page } = await H.ctxFor(b, { width: 412, height: 860 }, { checkin: false, roofs: true });
  await page.addInitScript(([z, look, old]) => { navigator.geolocation.getCurrentPosition = (f) => setTimeout(() => f({ coords: { latitude: 60.1499, longitude: 15.1867, accuracy: 20 }, timestamp: Date.now() }), 5); localStorage.setItem("olnu.mapStyle", look); if (z) localStorage.setItem("pn_roofs", "0"); if (old) localStorage.setItem("pn_mesh", "0"); }, [!!o.off, look, o.mesh === false]);
  await page.route(/rest\/v1\/rpc\/(live_beers|live_others|live_checkins|heat_points)/, (r) => J(r, []));
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: "pk.mapstubmapstubmapstubmapstub.stub" }));
  await page.route(/^https:\/\/(api|events)\.mapbox\.com\//, (r) => {
    const u = r.request().url();
    if (/building_gen/.test(u)) return o.noWasm ? r.abort() : WASM ? r.fulfill({ status: 200, contentType: "application/wasm", headers: { "access-control-allow-origin": "*" }, body: fs.readFileSync(WASM) }) : r.continue();
    return /\/styles\/v1\//.test(u) ? J(r, styleOf(look)) : r.fulfill({ status: 204, body: "" });
  });
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
    const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    try { const x = await fetch("http://127.0.0.1:" + PORT + p + u.search); await r.fulfill({ status: x.status, body: Buffer.from(await x.arrayBuffer()), headers: { "content-type": x.headers.get("content-type") || "text/html" } }); } catch (e) { r.abort().catch(() => {}); }
  });
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message.slice(0, 200)); }); page.on("console", (m) => { if (/olnu (map3d|houses3d)|generate building|building-gen/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await page.goto("https://tunela.github.io/Beer-map/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => window.GLBARS && GLBARS.on() && window.MAP3D && MAP3D._on(), null, { timeout: 45000 }).catch(() => console.log("3D not on"));
  await page.evaluate(() => { window.__gm = () => BASEMAP.mapbox().getMapboxMap(); });
  return { ctx, page, errs };
}
const go = async (page, ll, z, pitch, bearing) => {
  await page.evaluate(([l, q, p, be]) => { __map.setView(l, q, { animate: false }); const g = __gm(); if (p != null) { g.setPitch(p); g.setBearing(be || 0); } }, [ll, z, pitch, bearing]);
  await page.waitForFunction(() => { const g = __gm(); return g.areTilesLoaded() && !g.isMoving(); }, null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(900);
  await page.waitForFunction(() => MAP3D._stats().lm > 0, null, { timeout: 20000 }).catch(() => console.log("no Lantmäteriet houses yet"));
  await page.waitForFunction(() => { const s = MAP3D._stats(); return (s.roofs && s.roofs.state === "no") || s.roofsOn || __gm().getZoom() < HOUSES3D.Z_MIN; }, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(500);
};
const st = (page) => page.evaluate(() => MAP3D._stats());
const shot = async (p, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: SHOTS + "/" + n + ".png" }); } };
// every solid of the data whose middle is in the view must be drawn by a roof layer or by a plain layer
const missing = (page) => page.evaluate(async () => {
  const g = __gm(), b = __map.getBounds(), c = b.getCenter(), D = [0.02, 0.04], seen = {}, out = [];
  const ids = ["olnu-roofs-3d", "olnu-roofs-rest", "olnu-houses-3d", "olnu-houses-far", "olnu-bars-3d", "olnu-arena-3d", "olnu-bars-body", "olnu-bar-house"].filter((l) => g.getLayer(l) && g.getZoom() >= (g.getLayer(l).minzoom || 0) && g.getZoom() < (g.getLayer(l).maxzoom || 24));
  let n = 0;
  for (let y = Math.floor(b.getSouth() / D[0]); y <= Math.floor(b.getNorth() / D[0]); y++) for (let x = Math.floor(b.getWest() / D[1]); x <= Math.floor(b.getEast() / D[1]); x++) {
    const r = await fetch("./buildings3d/lm-" + y + "_" + x + ".json"); if (!r.ok) continue;
    for (const f of (await r.json()).features) {
      const q = f.geometry.coordinates[0]; let X = 0, Y = 0; for (let i = 0; i < q.length - 1; i++) { X += q[i][0]; Y += q[i][1]; } X /= q.length - 1; Y /= q.length - 1;
      if (!b.pad(-0.08).contains([Y, X])) continue; if (window.LANDMARKS3D && LANDMARKS3D.owns([X, Y])) continue;   // the bell tower and friends are drawn by js/landmarks3d.js (test: trees-pw.js)
      const p = g.project([X, Y]); n++; if (g.getZoom() >= HOUSES3D.Z_MIN && MAP3D._stats().roofsOn && MAP3D._has(q[0])) continue;   // js/houses-gl.js: not a layer that one can ask
      // the middle of an L-shaped house can lie outside it: try its corners too
      const pts = [[p.x, p.y]].concat(q.slice(0, 6).map((k) => { const s = g.project([k[0] + (X - k[0]) * 0.08, k[1] + (Y - k[1]) * 0.08]); return [s.x, s.y]; }));
      if (!pts.some((k) => g.queryRenderedFeatures([[k[0] - 2, k[1] - 2], [k[0] + 2, k[1] + 2]], { layers: ids }).length)) out.push([+Y.toFixed(5), +X.toFixed(5), f.properties]);
    }
  }
  return { n, miss: out.length, list: out.slice(0, 6), ids };
});
const PIT = [60.14997, 15.18679];
const drawnNow = () => { const s = MAP3D._stats().roofs || {}; return s.way === "mesh" ? (MAP3D._stats().roofsOn ? s.mesh.houses : 0) : __gm().getLayer("olnu-roofs-3d") ? __gm().queryRenderedFeatures({ layers: ["olnu-roofs-3d"] }).length : 0; };
(async () => {
  const b = await chromium.launch(launchOpts());
  for (const way of ["mesh", "building"]) {
    const { ctx, page, errs } = await open(b, { mesh: way === "mesh" }); await page.evaluate((f) => { window.__drawn = (0, eval)("(" + f + ")"); }, drawnNow.toString());
    await go(page, PIT, 17); let s = await st(page);
    ok(s.roofs && s.roofs.state === "ok" && s.roofs.way === way && s.roofsOn, way + ": the roofs are on", s.roofs);
    let m = await missing(page); ok(m.n > 30 && m.miss === 0, way + ", zoom 17: every Lantmäteriet house in the view is drawn (" + m.n + ")", m); await shot(page, way + "-z17-2d");
    await go(page, PIT, 17, 60, -20); await shot(page, way + "-z17-3d"); await go(page, PIT, 18, 62, 35); await shot(page, way + "-z18-3d");
    // I-197: the house of a bar is warm, near and far; no slab on a roof; a tap on it opens the bar
    const w = await page.evaluate(() => { const g = __gm(), c = MAP3D._cand("n3472634175"), p = g.project(c.c, 6), s = MAP3D._stats(); return { kinds: [...new Set(s.bars.map((x) => x.split(":")[0]))], on: s.barsOn, at: MAP3D._bodyAt(p.x, p.y), cap: !!g.getLayer("olnu-bars-cap"), far: g.getLayer("olnu-bars-body").maxzoom }; });
    ok(w.on && w.kinds.indexOf("bar") >= 0 && w.kinds.indexOf("cap") < 0 && !w.cap && w.at === "n3472634175", way + ": Pitchers' house is warm, no slab, and a tap on it is Pitchers", w);
    await go(page, [60.1503, 15.1905], 16, 60, 10); await shot(page, way + "-z16-3d"); await go(page, PIT, 16, 0, 0); m = await missing(page); ok(m.n > 150 && m.miss === 0, way + ", zoom 16: every house is drawn (" + m.n + ")", m);
    await go(page, PIT, 15.1, 0, 0); m = await missing(page); ok(m.n > 300 && m.miss <= 1, way + ", zoom 15.1 (plain blocks): every house is drawn (" + m.n + ")", m); await shot(page, way + "-z15-2d");
    // battery (2 Jan 2027, also in the live app): with nobody touching the phone the houses made 2 to 4 new pictures a second, without end. A still map = no set call from them
    await go(page, PIT, 16.4, 50, 0); await page.waitForTimeout(3000);
    const rest = await page.evaluate(async () => { const g = __gm(), c = {}, keep = {}; let n = 0; ["setPaintProperty", "setLayoutProperty", "setLayerZoomRange"].forEach((k) => { keep[k] = g[k]; g[k] = function (id) { const w = ((new Error().stack || "").match(/(houses3d|houses-gl|map3d)\.js/) || [])[1]; if (w) { n++; const t = w + " " + k + " " + id; c[t] = (c[t] || 0) + 1; } return keep[k].apply(this, arguments); }; }); await new Promise((r) => setTimeout(r, 12000)); Object.keys(keep).forEach((k) => { g[k] = keep[k]; }); return { n, c }; });
    ok(rest.n === 0, way + ": 12 s with nobody touching the phone: the houses ask for no new picture", rest);
    // a long jump: plain blocks at once (no empty map while the roofs are made), then the roofs. Wait for the houses, not for a time.
    await go(page, PIT, 17, 0, 0);
    const jump = await page.evaluate(async (l) => {
      const t0 = performance.now(), was = MAP3D._stats().roofsOn; let plain = false; __map.setView(l, 17, { animate: false });
      while (performance.now() - t0 < 20000) { if (!MAP3D._stats().roofsOn) plain = true; else if (plain && __drawn() > 10) break; await new Promise((r) => setTimeout(r, 50)); }
      return { was, plain, on: MAP3D._stats().roofsOn, drawn: __drawn(), ms: Math.round(performance.now() - t0) };
    }, [60.1542, 15.2136]);
    ok(jump.was && jump.plain && jump.on && jump.drawn > 10, way + ": a jump of 1.6 km: plain blocks first, then the roofs", jump);
    m = await missing(page); ok(m.n > 10 && m.miss === 0, way + ", 1.6 km east: every house is drawn (" + m.n + ")", m);
    // I-203: the lake with the town at the edge of the picture (here the old code switched the roofs off for the visit), Leksand, back
    await page.evaluate(() => { __map.setView([60.1545, 15.1640], 16, { animate: false }); __gm().setPitch(55); }); await page.waitForTimeout(7000); await page.evaluate(() => __map.setView([60.7306, 15.0017], 16, { animate: false })); await page.waitForTimeout(2500);
    const back = await page.evaluate(async (l) => { const t0 = performance.now(); __map.setView(l, 16, { animate: false }); while (performance.now() - t0 < 25000 && !(MAP3D._stats().roofsOn && __drawn() > 10)) await new Promise((r) => setTimeout(r, 100)); return { ms: Math.round(performance.now() - t0), on: MAP3D._stats().roofsOn, drawn: __drawn(), roofs: MAP3D._stats().roofs }; }, PIT);
    ok(back.on && back.drawn > 10 && back.roofs.state === "ok", way + ": Ludvika, the lake, Leksand, back: the roofs and windows are there again", back);
    s = await st(page); ok(s.bars.filter((x) => /^house/.test(x)).length === 0, way + ": no second outline for a bar's house (the Lantmäteriet solid is the house)", s.bars.slice(0, 8));
    ok(s.roofs.ms < 60, way + ": building the set is quick", s.roofs); ok(errs.length === 0, way + ": no errors", errs); await ctx.close();
  }
  {
    const { ctx, page, errs } = await open(b, { noWasm: true, mesh: false }); await go(page, PIT, 17); const s = await st(page), m = await missing(page);
    ok(!s.roofsOn && m.n > 30 && m.miss === 0, "no roof generator: plain blocks, every house is drawn (" + m.n + ")", { s: s.roofs, m }); await shot(page, "plain");
    const said = errs.filter((e) => /plain blocks for \d+ s \(no roof file\)/.test(e)), other = errs.filter((e) => !said.includes(e)); ok(said.length >= 1 && other.length === 0, "the app says in the log why (a pause, not for the whole visit), no other errors", errs); await ctx.close();
  }
  console.log(`SUMMARY pass ${pass} fail ${fail}`); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
