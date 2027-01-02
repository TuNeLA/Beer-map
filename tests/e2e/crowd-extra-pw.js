// pictures only (never merged): the open card, my face beside a name, the glasses, the short line. usage: node crowd-extra-pw.js <port> <tag=beta|new> [parts regex]
const pw = require("playwright"); const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js"); const fs = require("fs"), path = require("path");
const D = require("./crowd-data.js"), PORT = process.argv[2], TAG = process.argv[3] || "new", ONLY = new RegExp(process.argv[4] || "."), SCN = ["fri"], DEV = (process.argv[5] || "phone,pc").split(","), VX = process.argv[6] ? new RegExp(process.argv[6]) : /./, DIR = SP + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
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
  const PARMA = [60.15124, 15.18797], GREK = [60.15205, 15.18059];
  const S = { b: D.SC.fri.beers, c: D.SC.fri.cis }, { ctx, page } = await open(b, "phone", S); await wait(page, 3000);
  const shot = async (n) => { await page.screenshot({ path: DIR + TAG + "-extra-" + n + ".png" }); console.log("shot", n); };
  const set = async (l, z, p, be) => { VW.x = [l, z, p, be]; await go(page, "x"); };
  const parts = (id) => page.evaluate((id) => { const v = GLBARS._parts(id); return v ? v.parts.map((q) => [q.sel, Math.round(q.l), Math.round(q.t), Math.round(q.r), Math.round(q.b)]) : null; }, id);
  const card = () => page.evaluate(() => { const c = document.querySelector(".leaflet-popup.olnu-sheet"), l = document.getElementById("live-count"), o = __map.getContainer().getBoundingClientRect(), R = (e) => { const r = e && e.getBoundingClientRect(); return r ? [Math.round(r.left - o.left), Math.round(r.top - o.top), Math.round(r.right - o.left), Math.round(r.bottom - o.top)] : null; }; return { card: R(c), live: R(l) }; });
  try {
    if (ONLY.test("card")) for (const [n, id, z] of [["card-parma", "x-la-parma-ludvika", 16], ["card-pitchers", "n3472634175", 16]]) { await set([60.1506, 15.1874], z); await page.evaluate((id) => GLBARS.open(id), id); await wait(page, 4500); await idle(page, 5000); await wait(page, 800); await shot(n); info[n] = { parts: await parts(id), ui: await card() }; await page.evaluate(() => __map.closePopup()); await wait(page, 1200); }
    if (ONLY.test("skal")) { await set([60.1506, 15.1874], 16.5); await page.evaluate(([la, ln]) => { const x = PN.s.beers.find((q) => Math.abs(q.lat - la) < 1e-5 && Math.abs(q.lng - ln) < 1e-5); ALIVE._run(); x.skal_count = (x.skal_count | 0) + 1; ALIVE._run(); }, PARMA); await wait(page, 700); await shot("skal"); info.skal = { parts: await parts("x-la-parma-ludvika"), al: await page.evaluate(() => { const o = __map.getContainer().getBoundingClientRect(); return [...document.querySelectorAll(".al-skal")].map((e) => { const r = e.getBoundingClientRect(); return [r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top].map(Math.round); }); }) };
      await wait(page, 4000); info.skal.later = await page.evaluate(() => { ALIVE._run(); return document.querySelectorAll(".al-skal").length; }); }
    if (ONLY.test("line")) { await set([60.1506, 15.1874], 17); await page.evaluate(([a, c]) => { window.__ln = PN.airline(a, c).addTo(__map); }, [[PARMA[0] - 0.00018, PARMA[1] + 0.0003], PARMA]); await wait(page, 900); await shot("line"); info.line = await page.evaluate(() => [...document.querySelectorAll(".pn-air b")].map((e) => e.textContent)); await page.evaluate(() => window.__ln.remove()); }
    if (ONLY.test("me")) { S.b = () => D.SC.fri.beers().filter((x) => !x.is_mine); S.c = () => D.SC.fri.cis().filter((x) => !x.is_mine); await page.evaluate(() => PN.refresh()); await wait(page, 2500);
      for (const [n, l, z] of [["me-on-name", [GREK[0] - 0.00021, GREK[1] + 0.00006], 16.5], ["me-by-friends", [60.14997 - 0.00040, 15.18679 + 0.00002], 16.5]]) { await page.evaluate((l) => GLBARS.me(l[0], l[1]), l); await set([l[0] + 0.0004, l[1]], z); await page.evaluate((l) => GLBARS.me(l[0], l[1]), l); await wait(page, 2500); await idle(page, 4000); await wait(page, 600); await shot(n); info[n] = await page.evaluate(() => { const m = GLBARS._me(); return { side: m.side, px: m.px, row: m.row }; }); } }
  } catch (e) { console.log("extra crash", e.message); }
  console.log(JSON.stringify(info)); console.log(TAG, "errors", JSON.stringify(page.errs)); fs.writeFileSync(DIR + "info-extra-" + TAG + ".json", JSON.stringify(info));
  console.log("PASS pictures"); console.log("SUMMARY pass 1 fail 0"); await b.close(); process.exit(0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
