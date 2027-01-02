// trees-pw.js — owner 1 Jan 2027: "You have to make sure that the buildings are the best" -> the next step: every real tree (js/trees3d.js).
// 2 Jan 2027 (I-207, reader trees-a): real 3D shapes drawn as pictures, 4 triangles for a tree; no bare trees on the flat map.
// Part 1: stub Mapbox style (no token), real mapbox-gl 3.32. Part 2: the REAL Mapbox map, only with MAPBOX_TEST_TOKEN (the map has no 3D
// light there: a layer that needs it is black, seen on the houses on 1 Jan 2027).
// Usage: node trees-pw.js <port>   env ROOF_WASM=<file> (else api.mapbox.com), SHOTS=<dir>: pictures. Mapbox map loads: 1
const { H, TOKEN, launchOpts } = require("./map3-lib.js"); const { chromium } = require("playwright"); const fs = require("fs");
const PORT = process.argv[2], SHOTS = process.env.SHOTS || "", WASM = process.env.ROOF_WASM || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x === undefined || c ? "" : " " + JSON.stringify(x).slice(0, 700))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const STYLE = { version: 8, name: "stub", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#6a6790" } }] };
async function open(b, real) {
  const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { checkin: false, roofs: true, trees: true });
  await page.addInitScript(() => {
    window.PN_DEV = true; window.__PN_LIGHT = false; localStorage.setItem("olnu.mapStyle", "mb-dusk"); window.__tri = 0;
    navigator.geolocation.getCurrentPosition = (f) => setTimeout(() => f({ coords: { latitude: 60.1499, longitude: 15.1867, accuracy: 20 }, timestamp: Date.now() }), 5);
    const P = WebGL2RenderingContext.prototype, o = P.drawArraysInstanced; P.drawArraysInstanced = function (m, f, n, c) { window.__tri += (m === 5 ? n - 2 : n / 3) * c; return o.apply(this, arguments); };
  });
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: real ? TOKEN : "pk.mapstubmapstubmapstubmapstub.stub" }));
  if (!real) await page.route(/^https:\/\/(api|events)\.mapbox\.com\//, (r) => {
    const u = r.request().url(); if (/building_gen/.test(u)) return WASM ? r.fulfill({ status: 200, contentType: "application/wasm", headers: { "access-control-allow-origin": "*" }, body: fs.readFileSync(WASM) }) : r.continue();
    return /\/styles\/v1\//.test(u) ? J(r, STYLE) : r.fulfill({ status: 204, body: "" });
  });
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
    const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    try { const x = await fetch("http://127.0.0.1:" + PORT + p + u.search); await r.fulfill({ status: x.status, body: Buffer.from(await x.arrayBuffer()), headers: { "content-type": x.headers.get("content-type") || "text/html" } }); } catch (e) { r.abort().catch(() => {}); }
  });
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message.slice(0, 200)); }); page.on("console", (m) => { if (/pn trees3d|tree shader|olnu map3d|INVALID_(OPERATION|VALUE|ENUM)/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await page.goto("https://tunela.github.io/Beer-map/?date=2027-01-10T19:30&wx=clear", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => window.MAP3D && MAP3D._on() && window.TREES3D, null, { timeout: 60000 }).catch(() => console.log("3D not on"));
  await page.evaluate(() => {
    window.__gm = () => BASEMAP.mapbox().getMapboxMap();
    window.__grab = () => new Promise((done) => { const g = __gm(); g.once("render", () => { const gl = g.painter.context.gl, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, a = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); done(a); }); g.triggerRepaint(); });
    // the picture with trees against the same picture without: how much changed, and the colour of what the trees put there
    window.__trees = async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms)); window.__tri = 0; const a = await __grab(), tri = window.__tri; localStorage.setItem("pn_trees", "0"); TREES3D._update(); await wait(120); const b = await __grab(); localStorage.removeItem("pn_trees"); TREES3D._update(); await wait(60);
      let n = 0, s = [0, 0, 0], black = 0; for (let i = 0; i < a.length; i += 4) { if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) < 24) continue; n++; s[0] += a[i]; s[1] += a[i + 1]; s[2] += a[i + 2]; if (a[i] + a[i + 1] + a[i + 2] < 36) black++; }
      return { share: +(n / (a.length / 4)).toFixed(4), mean: s.map((v) => Math.round(v / Math.max(1, n))), black: +(black / Math.max(1, n)).toFixed(3), tri: Math.round(tri) };
    };
  });
  return { ctx, page, errs };
}
const go = async (page, ll, z, pitch) => {
  await page.evaluate(([l, q, p]) => { __map.setView(l, q, { animate: false }); __gm().setPitch(p); }, [ll, z, pitch]);
  await page.waitForFunction(() => { const g = __gm(), t = TREES3D._state(), s = MAP3D._stats(); return g.areTilesLoaded() && !g.isMoving() && ((t.on && t.art) || t.err || (g.getPitch() < 20 && t.feeds === 0)) && (s.roofsOn || (s.roofs && s.roofs.state === "no") || g.getZoom() < 14.3); }, null, { timeout: 30000 }).catch(() => console.log("wait out")); await page.waitForTimeout(500);
};
const st = (page) => page.evaluate(() => TREES3D._state());
const shot = async (p, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: SHOTS + "/trees-" + n + ".png" }); } };
const PARK = [60.1523, 15.1838], TOWN = [60.14997, 15.18679], VILLAS = [60.1466, 15.1965], lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
(async () => {
  const b = await chromium.launch(launchOpts());
  {
    const { ctx, page, errs } = await open(b, false); let s, d;
    // January, flat map (the start map): no trees, and nothing of them is loaded (reader trees-a: "pink dust over every park")
    const got = []; page.on("request", (r) => { if (/\/trees\//.test(r.url())) got.push(r.url().split("/").pop()); });
    await go(page, PARK, 17, 0); s = await st(page); d = await page.evaluate(() => __trees()); ok(!s.on && d.share === 0 && d.tri === 0 && got.length === 0, "January, flat map: no trees and no tree file", { on: s.on, d, got }); await shot(page, "0-flat-january");
    await go(page, PARK, 17, 55); await page.waitForTimeout(1100); s = await st(page); d = await page.evaluate(() => __trees()); await shot(page, "1-park");
    ok(s.on && s.n > 300 && d.share > 0.02, "the lake park has its trees (" + s.n + " trees, " + Math.round(d.share * 100) + " % of the picture)", { s, d });
    ok(d.black < 0.02 && lum(d.mean) > 45, "the trees have light: not black", d); const winter = d;
    await go(page, VILLAS, 16, 55); await page.waitForTimeout(1100); d = await page.evaluate(() => __trees()); s = await st(page); ok(s.n > 1000 && d.tri > 8000 && d.tri <= 39600, "villas, zoom 16, tilted: " + s.n + " trees, " + d.tri + " triangles (limit 38 400; was 51 000)", { s, d }); ok(s.ms < 60, "picking them is quick (" + s.ms + " ms)", s.ms);
    await go(page, TOWN, 17, 50);
    const near = await page.evaluate(() => { const t = TREES3D._drawn(), l = []; BARS.each((x) => { if (Math.abs(x.lat - 60.15) < 0.01 && Math.abs(x.lng - 15.187) < 0.02) l.push(x); }); let min = 1e9; t.forEach((q) => l.forEach((x) => { min = Math.min(min, Math.hypot((q[0] - x.lng) * 55400, (q[1] - x.lat) * 111400)); })); return { trees: t.length, spots: l.length, min: +min.toFixed(1) }; });
    ok(near.trees > 30 && near.spots > 5 && near.min >= 19.5, "no tree within 20 m of a bar or restaurant (nearest " + near.min + " m)", near);
    await go(page, [60.1542, 15.2136], 17, 50); s = await st(page); ok(s.n > 20, "1.6 km east: the next trees are there (" + s.n + ")", s);
    // js/landmarks3d.js: the red bell tower in place of the plain house
    await go(page, [60.1528, 15.1877], 18, 50); await page.waitForFunction(() => window.LANDMARKS3D && LANDMARKS3D._state().on && __gm().getLayer("olnu-landmarks"), null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(700);
    const bell = await page.evaluate(async () => {
      const at = [15.187684, 60.152942], g = __gm(), a = await __grab(), w = g.painter.context.gl.drawingBufferWidth, h = g.painter.context.gl.drawingBufferHeight, p = g.project(at), k = w / g.getContainer().clientWidth, mid = (r) => { let x = 0, y = 0; for (let i = 0; i + 1 < r.length; i++) { x += r[i][0]; y += r[i][1]; } return [x / (r.length - 1), y / (r.length - 1)]; };
      let red = 0; for (let y = -40; y < 6; y++) for (let x = -16; x < 16; x++) { const i = ((h - 1 - Math.round((p.y + y) * k)) * w + Math.round((p.x + x) * k)) * 4; if (a[i] > a[i + 1] * 1.7 && a[i] > a[i + 2] * 1.5 && a[i] > 60) red++; }
      const src = ["olnu-roofs", "olnu-roofs-rest", "olnu-houses"].map((s) => g.getSource(s)).filter(Boolean).flatMap((s) => s._data.features), dbl = src.filter((f) => f.geometry.type === "Polygon" && Math.hypot((mid(f.geometry.coordinates[0])[0] - at[0]) * 55400, (mid(f.geometry.coordinates[0])[1] - at[1]) * 110540) < 2).length;
      return { red, dbl, st: LANDMARKS3D._state() };
    });
    ok(bell.red > 60, "the red bell tower is drawn (" + bell.red + " red points)", bell); ok(bell.dbl === 0, "and the plain house under it is gone", bell); await shot(page, "6-bell");
    await page.evaluate(() => PNSeason._force({ wx: "snowfall" })); await go(page, PARK, 17, 55); d = await page.evaluate(() => __trees()); ok(lum(d.mean) > lum(winter.mean) + 25, "snow has fallen: the trees are white (" + Math.round(lum(winter.mean)) + " -> " + Math.round(lum(d.mean)) + ")", d); await shot(page, "3-snow");
    // js/skitracks.js: the lit ski track at Biskopsnäset, only while snow lies on the ground
    const ski = () => page.evaluate(() => { const g = __gm(), l = ["olnu-ski-line", "olnu-ski-lamp"].filter((x) => g.getLayer(x) && g.getLayoutProperty(x, "visibility") === "visible"); return l.map((x) => [x, g.queryRenderedFeatures({ layers: [x] }).length]); });
    await go(page, [60.1650, 15.2075], 16, 50); await page.waitForFunction(() => __gm().getLayer("olnu-ski-lamp") && __gm().areTilesLoaded(), null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(500); let k = await ski(); ok(k.length === 2 && k.every((x) => x[1] > 0), "snow: the ski track is there, with its lamps in the evening", k); await shot(page, "7-ski");
    await page.evaluate(() => PNSeason._force({ date: "2027-07-10T21:00", wx: "clear" })); await go(page, PARK, 17, 55); s = await st(page); d = await page.evaluate(() => __trees()); ok(/\|2\|false/.test(s.key) && d.mean[1] > d.mean[0] + 15 && d.mean[1] > d.mean[2] + 15, "July: green leaves", { key: s.key, d }); await shot(page, "4-july"); await go(page, PARK, 17, 0); d = await page.evaluate(() => __trees()); ok(d.share > 0.01 && d.mean[1] > d.mean[0] + 10, "July: the flat map shows the crowns from above", d); await shot(page, "2-flat-july"); k = await ski(); ok(k.length === 0, "July: no ski track", k);
    await page.evaluate(() => BASEMAP.set("mb-night")); await page.waitForFunction(() => /^mb-night/.test(TREES3D._state().key || ""), null, { timeout: 15000 }).catch(() => {}); s = await st(page); ok(/^mb-night/.test(s.key) && s.on, "the night look has its own colours", s.key);
    ok(errs.length === 0, "no errors", errs); errs.length = 0;
    // iPhone: the page comes back from the background without its graphics memory
    await page.evaluate(async () => { const gl = __gm().painter.context.gl, x = gl.getExtension("WEBGL_lose_context"); x.loseContext(); await new Promise((r) => setTimeout(r, 400)); x.restoreContext(); }); await page.waitForTimeout(1200); await go(page, PARK, 17, 55);
    d = await page.evaluate(() => __trees()).catch((e) => ({ share: 0, e: String(e) })); ok(d.share > 0.02, "the graphics memory was lost and came back: the trees are there again", d);
    ok(!errs.some((e) => !/object does not belong to this context/.test(e)), "and no errors of ours", errs); await ctx.close();   // that one line = Mapbox throws its old objects away
  }
  if (!TOKEN) console.log("no MAPBOX_TEST_TOKEN: the real map is not tested here");
  else {
    const { ctx, page, errs } = await open(b, true); await page.waitForFunction(() => BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => console.log("no real map")); await go(page, PARK, 17, 55); await page.waitForTimeout(1500);
    const d = await page.evaluate(() => __trees()), s = await st(page); ok(s.on && d.share > 0.02 && d.black < 0.02 && lum(d.mean) > 45, "REAL map: the trees are drawn and have light", { s, d });
    const ord = await page.evaluate(() => { const o = __gm().style.order || []; return { trees: o.findIndex((k) => /olnu-trees/.test(k)), roofs: o.findIndex((k) => /olnu-(houses-gl|roofs-3d)/.test(k)), credit: (document.querySelector("#attrib-pop") || {}).textContent || "" }; }); ok(/Boverket/.test(ord.credit), "the credit is in the map's info box", ord); ok(ord.trees < 0 || ord.roofs < 0 || ord.trees > ord.roofs, "drawn after the houses", ord);
    await shot(page, "5-real"); ok(errs.length === 0, "REAL map: no errors", errs); await ctx.close();
  }
  console.log(`SUMMARY pass ${pass} fail ${fail}`); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
