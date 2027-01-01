// pictures only (not a test, never merged): before / after of lane people on the real map. usage: node people-shots-pw.js <port> <part>
const { chromium } = require("playwright"); const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js"); const fs = require("fs"), path = require("path");
const D = require("./ppl-data.js"), SC = require("./ppl-scenes.js"), PORT = process.argv[2], PART = process.argv[3] || "night1", DIR = SP + "ui1-shots/", OLD = path.join(__dirname, "old-docs"); fs.mkdirSync(DIR, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(b) });
const LUD = [60.1508, 15.1868], BAR = [60.1502, 15.1874];
const VW = { z16: [BAR, 16], z166: [[60.1501, 15.1870], 16.6], z14: [LUD, 14], z13: [LUD, 13], z11: [LUD, 11], z15: [BAR, 15], z18: [[60.14985, 15.18679], 18], tilt: [[60.1503, 15.1874], 17, 58, -18], tiltn: [[60.1497, 15.1868], 17.4, 60, 20], pz16: [[60.1486, 15.1866], 16] };
const PARTS = {
  last: ["mb-night", [["n2", "z166"], ["since", "pz16"]]],
  night1: ["mb-night", [["fri", "z16 z14 z13 z11 z15 tilt"], ["pair", "z14 z15"], ["home", "z14"]]],
  night2: ["mb-night", [["n1", "z166"], ["n2", "z166"], ["n3", "z166 tilt"], ["n5", "z166 z18"], ["n20", "z166 z14 tilt"], ["two", "z16 z15 tilt"], ["since", "pz16"]]],
  dusk: ["mb-dusk", [["fri", "z16 z14 z13 tilt"], ["pair", "z14"], ["n3", "z166"], ["n20", "z166"], ["two", "z16"], ["since", "pz16"]]],
};
const WX = () => { const h = [], t0 = new Date(Date.now()); t0.setMinutes(0, 0, 0); t0.setHours(0); for (let i = 0; i < 48; i++) h.push(new Date(t0.getTime() + i * 3600e3).toISOString().slice(0, 16)); const a = (v) => h.map(() => v);
  return { latitude: 60.15, longitude: 15.19, timezone: "Europe/Stockholm", utc_offset_seconds: 3600, current: { time: new Date(Date.now()).toISOString().slice(0, 16), temperature_2m: -3, apparent_temperature: -7, weather_code: 2, cloud_cover: 55, is_day: 0, wind_speed_10m: 2.4, wind_gusts_10m: 5, precipitation: 0, snowfall: 0, snow_depth: 0, relative_humidity_2m: 84 },
    hourly: { time: h, temperature_2m: a(-3), apparent_temperature: a(-7), weather_code: a(2), precipitation: a(0), precipitation_probability: a(10), cloud_cover: a(55), wind_speed_10m: a(2.4), snow_depth: a(0), is_day: a(0), snowfall: a(0) },
    daily: { time: [0, 1, 2].map((d) => new Date(t0.getTime() + d * 864e5).toISOString().slice(0, 10)), sunrise: [0, 1, 2].map((d) => new Date(t0.getTime() + d * 864e5).toISOString().slice(0, 10) + "T08:58"), sunset: [0, 1, 2].map((d) => new Date(t0.getTime() + d * 864e5).toISOString().slice(0, 10) + "T15:28"), temperature_2m_max: [-1, 0, 1], temperature_2m_min: [-7, -6, -4], weather_code: [2, 3, 71] } }; };
const wait = (p, ms) => p.waitForTimeout(ms);
async function open(b, tag, style, S, film) {
  const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { roofs: true, noSW: true, checkin: false });
  await ctx.addInitScript((s) => { try { if (!sessionStorage.getItem("pp")) { sessionStorage.setItem("pp", "1"); localStorage.setItem("olnu.mapStyle", s); localStorage.setItem("olnu.ute.coach", "1"); } } catch (e) {} }, style);
  await page.route(/open-meteo\.com/, (r) => J(r, WX()));
  const rpc = Object.assign({}, D.base(), { public_config: () => ({ v: 1, mapbox_token: TOKEN }), live_beers: () => S.b(), live_checkins: () => S.c(), live_others: () => [], heat_points: () => [], group_now: () => ({ v: 1, now: D.iso(0), members: 6, out: [], last: null }) });
  for (const k of Object.keys(rpc)) await page.route(new RegExp("rest/v1/rpc/" + k + "(\\?|$)"), (r) => { let body = {}; try { body = JSON.parse(r.request().postData() || "{}"); } catch (e) {} return J(r, rpc[k](body)); });
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    const f = path.join(OLD, p); if (tag === "old" && fs.existsSync(f)) return r.fulfill({ status: 200, body: fs.readFileSync(f), headers: { "content-type": /\.css$/.test(p) ? "text/css" : /\.js$/.test(p) ? "text/javascript" : "text/html" } });
    try { const x = await fetch("http://127.0.0.1:" + PORT + p + u.search); await r.fulfill({ status: x.status, body: Buffer.from(await x.arrayBuffer()), headers: { "content-type": x.headers.get("content-type") || "text/html" } }); } catch (e) { r.abort().catch(() => {}); } });
  page.errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) page.errs.push(e.message.slice(0, 200)); });
  await page.goto("https://tunela.github.io/Beer-map/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded() && window.GLBARS && GLBARS.on() && PN.s && PN.s.firstLoadDone, null, { timeout: 60000 }).catch(() => console.log("  map not fully on"));
  await page.waitForFunction(() => !document.getElementById("pn-splash"), null, { timeout: 15000 }).catch(() => {});
  if (film) await page.addStyleTag({ content: "#toasts,#dl-cap,.dl-empty,.takeover,.mx-pop{display:none !important}.ticker,.hud-left,.pn-rail{visibility:hidden !important}" }).catch(() => {});
  return { ctx, page };
}
const idle = (page, cap) => page.evaluate((cap) => new Promise((res) => { try { const g = BASEMAP.mapbox().getMapboxMap(), t = setTimeout(res, cap); g.once("idle", () => { clearTimeout(t); res(); }); g.triggerRepaint(); } catch (e) { res(); } }), cap || 9000).catch(() => {});
const go = async (page, v) => { const [ll, z, pitch, be] = Array.isArray(v) ? v : VW[v];
  await page.evaluate(([l, q, p, be]) => { try { __map.closePopup(); } catch (e) {} __map.setView(l, q, { animate: false }); const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(p || 0); g.setBearing(be || 0); }, [ll, z, pitch, be]);
  await page.waitForFunction(() => { const m = BASEMAP.mapbox().getMapboxMap(); return m.loaded() && m.areTilesLoaded(); }, null, { timeout: 15000 }).catch(() => {}); await idle(page, 6000);
  if (z >= 14) await page.waitForFunction(() => { try { const s = BASEMAP.mapbox().getMapboxMap().getSource("olnu-houses"); return s && s._data && s._data.features && s._data.features.length > 20; } catch (e) { return true; } }, null, { timeout: 9000, polling: 300 }).catch(() => {});
  await wait(page, 1500); await idle(page, 3000); };
const clean = (page) => page.evaluate(() => { document.querySelectorAll("#dl-cap,.dl-empty,.takeover,.mx-pop").forEach((x) => { x.style.display = "none"; }); document.querySelectorAll(".toast").forEach((x) => x.remove()); const t = document.getElementById("toasts"); if (t) t.innerHTML = ""; });
async function stills(b) {
  const [style, list] = PARTS[PART];
  for (const tag of (process.argv[6] || "old,new").split(",")) {
    const S = { b: SC[list[0][0]].beers, c: SC[list[0][0]].cis }, t0 = Date.now(), { ctx, page } = await open(b, tag, style, S); await wait(page, 2500);
    for (const [k, vs] of list) {
      S.b = SC[k].beers; S.c = SC[k].cis; await page.evaluate(() => { try { PN.landing && PN.landing._reset(); PN.since && PN.since._reset(); } catch (e) {} return PN.refresh(); }); await wait(page, 1800);
      for (const v of vs.split(" ")) { await go(page, v); await clean(page); await page.screenshot({ path: DIR + k + "-" + v + "-" + style.slice(3) + "-" + tag + ".png" }); }
      console.log(PART, tag, k, Math.round((Date.now() - t0) / 1000) + " s");
    }
    console.log(tag, "errors", JSON.stringify(page.errs)); await ctx.close();
  }
}
/* films: the landing's own timers and animations run on a clock that this script moves by hand (one picture for each time) */
async function films(b) {
  const { PIT } = SC._ids, B = SC._B, P = SC._P, CI = SC._CI, style = process.argv[4] || "mb-night";
  const two = () => [P(B.pitch, { f: "Oskar", n: 2, m: 60, id: 6000 }), P(B.pitch, { f: "Lisa", n: 1, m: 48, id: 6001 }), ...SC._many(B.pitch, 5, 5100), ...SC._many(B.parma, 6, 5000)], Ida = () => P(B.pitch, { f: "Ida", n: 1, m: 0.3, id: 6002 }), c2 = () => [CI(PIT, "Oskar", 50), CI(PIT, "Lisa", 40)];
  const ONLYF = new RegExp(process.argv[5] || "."), F = {
    first: [[60.1500, 15.18679], 16.6, () => two().slice(2), () => [...two().slice(2), P(B.pitch, { f: "Lisa", n: 1, m: 0.3, id: 6001 })], () => [], [0, 260, 400, 520, 700, 900, 1300]],
    third: [[60.1500, 15.18679], 16.6, two, () => [...two(), Ida()], c2, [0, 260, 400, 520, 700, 900, 1300]],
    town: [[60.1506, 15.1868], 14, two, () => [...two(), Ida()], () => [], [0, 300, 430, 520, 660, 1300]],
    free: [[60.1490, 15.1868], 15.4, () => SC._many(B.pitch, 5, 5100), () => [...SC._many(B.pitch, 5, 5100), P([60.14835, 15.1860], { f: "Maja", n: 1, m: 0.3, id: 6005 })], () => [], [0, 260, 400, 500, 640, 900, 1300]],
    glide: [[60.1490, 15.1868], 15.4, () => [P([60.1478, 15.1840], { f: "Maja", n: 2, m: 70, id: 6005 })], () => [P([60.1490, 15.1885], { f: "Maja", n: 2, m: 70, id: 6005 })], () => [], [0, 150, 300, 450, 600, 760, 1200], 1],
    goes: [[60.1500, 15.18679], 16.6, () => [...two(), Ida()], two, c2, [0, 60, 120, 180, 400], 1],
  };
  for (const k of Object.keys(F)) if (ONLYF.test(k)) for (const tag of (process.argv[6] || "old,new").split(",")) {
    const [ll, z, a, bb, cis, frames, raf] = F[k], S = { b: a, c: cis }, { ctx, page } = await open(b, tag, style, S, true); await go(page, [ll, z]);
    await page.waitForFunction(() => performance.now() > 11000 && !document.documentElement.classList.contains("map-moving"), null, { timeout: 30000 }).catch(() => {}); await wait(page, 800);
    await page.evaluate(() => {
      const R = window.setTimeout, C = window.clearTimeout, RA = window.requestAnimationFrame, F = window.__film = { on: false, t: 0, q: [], r: [], n: 0, now: 0 };
      window.setTimeout = function (f, ms) { if (F.on && /landing\.js/.test(new Error().stack || "")) { F.q.push({ f, at: F.t + (ms || 0), id: -(++F.n) }); return -F.n; } return R.apply(window, arguments); };
      window.clearTimeout = function (id) { if (id < 0) { F.q = F.q.filter((x) => x.id !== id); return; } return C.call(window, id); };
      window.requestAnimationFrame = function (f) { if (F.on && /landing\.js/.test(new Error().stack || "")) { F.r.push(f); return -1; } return RA.call(window, f); };
      F.hold = () => document.getAnimations().forEach((a) => { const e = a.effect && a.effect.target; if (!e || !e.closest || !e.closest(".ld-fx, .ld-in, .ld-say")) return; if (a.__b == null) { a.__b = F.t; a.pause(); } a.currentTime = Math.max(0, F.now - a.__b); });
      F.go = (t) => { F.now = t; for (;;) { const d = F.q.filter((x) => x.at <= t).sort((a, c) => a.at - c.at)[0]; if (!d) break; F.q = F.q.filter((x) => x !== d); F.t = d.at; F.now = d.at; d.f(); F.hold(); F.now = t; } F.t = t; const r = F.r; F.r = []; r.forEach((f) => f(1000 + t)); F.hold(); };
    });
    const shot = (n) => page.screenshot({ path: DIR + "film-" + k + "-" + style.slice(3) + "-" + tag + "-" + n + ".png" });
    await clean(page); await shot("before"); S.b = bb; await page.evaluate(() => { __film.on = true; try { PN.popq._reset(); } catch (e) {} });
    { const k = (l) => l.map((x) => x.id + ":" + x.lat + "," + x.lng).sort().join("|"), want = k(S.b()); for (let i = 0; i < 14; i++) { await page.evaluate(() => PN.refresh()); if (await page.evaluate(() => PN.s.beers.map((x) => x.id + ":" + x.lat + "," + x.lng).sort().join("|")) === want) break; await wait(page, 500); } }   // js/smooth.js gives an answer again for 3 s
    if (tag === "old") { await idle(page, 4000); await wait(page, 1500); await shot(1300); await ctx.close(); continue; }
    await page.waitForFunction(() => PN.landing._live() > 0 || PN.landing.stats.glides > 0 || PN.landing.stats.left > 0, null, { timeout: 8000 }).catch(() => console.log("no landing", k));
    for (const t of frames) { await page.evaluate((t) => __film.go(t), t); if (t >= 450 || raf) await idle(page, 2500); await page.evaluate(() => __film.hold()); await shot(("000" + t).slice(-4)); }
    console.log("film", k, JSON.stringify(await page.evaluate(() => ({ s: PN.landing.stats, live: PN.landing._live(), held: Object.keys(PN.bordet._held) }))), JSON.stringify(page.errs)); await ctx.close();
  }
}
(async () => {
  if (!TOKEN) { console.log("SKIP"); process.exit(0); }
  const b = await chromium.launch(launchOpts(["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]));
  if (PART === "film") await films(b); else await stills(b);
  console.log("PASS pictures"); console.log("SUMMARY pass 1 fail 0"); await b.close(); process.exit(0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
