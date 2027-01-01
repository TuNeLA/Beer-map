// pictures of lane party on the REAL map (throw-away, CI only). node party-pics-pw.js <port>
const { chromium } = require("playwright"); const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js"); const fs = require("fs");
const PORT = process.argv[2], DIR = SP + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) }); let pass = 0, fail = 0; const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 400))); c ? pass++ : fail++; };
const TOWN = [60.1515, 15.1835];
async function open(b, date, style) {
  const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, {});
  await ctx.addInitScript((s) => { window.PN_DEV = true; try { localStorage.setItem("olnu.mapStyle", s); } catch (e) {} }, style);
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN }));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html"; const x = await fetch("http://127.0.0.1:" + PORT + p + u.search); r.fulfill({ status: x.status, body: Buffer.from(await x.arrayBuffer()), headers: { "content-type": x.headers.get("content-type") || "text/html" } }); });
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message); }); page.on("console", (m) => { if (/pn fwgl/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await page.goto("https://tunela.github.io/Beer-map/?light=0&date=" + date);
  await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => console.log("mapbox not loaded"));
  await page.addStyleTag({ content: "#toasts,#pnlog-note,.dl-cap,#dl-cap{display:none !important}" });
  const view = (ll, z, p, be) => page.evaluate(([l, q, p, be]) => { __map.setView(l, q, { animate: false }); const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(p); g.setBearing(be || 0); }, [ll, z, p, be]);
  const T = (ms) => page.waitForTimeout(ms), shot = (n) => page.screenshot({ path: DIR + n + ".png" });
  return { ctx, page, errs, view, T, shot };
}
const fix = (page, t, o) => page.evaluate(async ([t, o]) => { if (!o) { const s = PNSkyFx._slot((PNSeason._sthlmMs || PNSeason._wallMs)("2027-01-01T20:00")); o = { id: s.id, show: s.show, pal: s.f.pal, fig: ["2027"], txt: "2027" }; } await PNSkyFx._fix(t, o); await new Promise((r) => setTimeout(r, 350)); }, [t, o || null]);
(async () => {
  if (!TOKEN) { console.log("SKIP no MAPBOX_TEST_TOKEN"); process.exit(0); }
  const b = await chromium.launch(launchOpts([])), nc = b.newContext.bind(b); b.newContext = (o) => nc({ ...o, serviceWorkers: "block" });
  const P = await open(b, "2027-01-01T20:00", "mb-dusk"), { page, view, T, shot, errs } = P; await view(TOWN, 15, 0);
  await page.waitForFunction(() => PNSkyFx.stats.plays > 0, null, { timeout: 60000 }).catch(() => {}); ok(await page.evaluate(() => PNSkyFx.stats.plays > 0), "the show starts by itself on the real map", await page.evaluate(() => PNSkyFx.stats)); await T(7000);
  for (const [i, t] of [[1, 1.05], [2, 2.15], [3, 5.4], [4, 13.3], [5, 16.3], [6, 20.6], [7, 23.4], [8, 24.8]]) { await fix(page, t); await shot("fw-evening-" + i); }
  for (const [i, t] of [18, 18.6, 19.2, 19.8, 20.4, 21, 21.7, 22.35, 23, 24.2].entries()) { await fix(page, t); await shot("fw-finale-" + (i + 1)); }
  const big = { id: "ny|mid", show: "big", pal: "newyear", txt: "2027", fig: ["2027"] }; for (const [i, t] of [[1, 1.25], [2, 2.4], [3, 18.2], [4, 20.6], [5, 27.2], [6, 32]]) { await fix(page, t, big); await shot("fw-midnight-" + i); }
  for (const [k, T0, R] of [["peony", [0.75, 1.17, 1.3, 1.7, 2.4, 2.9]], ["chrys", [0.75, 1.17, 1.3, 1.7, 2.5, 3.2]], ["willow", [0.75, 1.25, 1.7, 2.6, 3.6, 4.8], 124], ["palm", [0.75, 1.2, 1.5, 2, 2.7, 3.3]], ["ring", [0.75, 1.17, 1.35, 1.7, 2.3, 2.9]], ["cross", [0.75, 1.3, 1.75, 2, 2.3, 2.7]], ["strobe", [0.75, 1.3, 1.8, 2.1, 2.5, 3.4]], ["many", [0.75, 1.5, 1.95, 2.15, 2.5, 3]], ["heart", [0.75, 1.2, 1.4, 2, 3, 3.7]]]) for (let i = 0; i < 6; i++) { await fix(page, T0[i], { id: "kind-" + k, show: "one", shell: k, pal: "newyear", R }); await shot("fw-kind-" + k + "-" + i); }
  for (const [n, pal, t] of [["lunar", "lunar", 2.15], ["valborg", "valborg", 5.1]]) { const o = { id: n + "|7", show: "night", pal, fig: [n === "lunar" ? "flower" : "star"], txt: "2027" }; await fix(page, t, o); await shot("fw-" + n + "-1"); await fix(page, 16.2, o); await shot("fw-" + n + "-2"); await fix(page, 20.6, o); await shot("fw-" + n + "-3"); }
  await page.evaluate(() => PNSky.stop()); await view(TOWN, 15.2, 58, -12); await T(4000); for (const [i, t] of [[1, 2.15], [2, 13.3], [3, 16.3], [4, 23.3]]) { await fix(page, t); await shot("fw-tilt-" + i); }
  await page.evaluate(() => PNSky.stop()); await view(TOWN, 15, 0); await T(3000); const q = await page.evaluate(() => { const s = PNYearSign.spot(); if (!s) return null; const p = BASEMAP.mapbox().getMapboxMap().project(s.p); return { x: Math.max(70, p.x), y: p.y }; });
  if (q) for (const [i, t] of [[1, 0.6], [2, 1.15], [3, 1.9], [4, 3.2]]) { await page.evaluate(async ([t]) => { PNSky.stop(); await new Promise((r) => setTimeout(r, 300)); const s = PNYearSign.spot(), p = BASEMAP.mapbox().getMapboxMap().project(s.p), sc = PNSkyFx.fireworks({ from: { x: p.x, y: p.y } }); sc.fix = t; PNSky.add(sc); await new Promise((r) => setTimeout(r, 150)); sc.dur = 1e9; await new Promise((r) => setTimeout(r, 400)); }, [t]); await shot("fw-salute-" + i); }
  ok(errs.length === 0, "no errors", errs); await P.ctx.close();
  // people
  const N = await open(b, "2026-11-12T20:00", "mb-night"); await N.view([60.1508, 15.187], 15.6, 0); await N.T(5000);
  const film = async (n, ms) => { for (let i = 0; i < ms.length; i++) { await N.T(i ? ms[i] - ms[i - 1] : ms[0]); await N.shot(n + "-" + (i + 1)); } };
  await N.page.evaluate(() => { PN.celebrate({ kind: "gang", key: "x1", tap: true, names: ["Anton", "Oskar", "Lisa", "Ida"], me: "Anton", title: "Ludvika Lager är samlade", sub: "du, Oskar, Lisa och Ida · Pitchers" }); }); await film("pp-gang", [150, 400, 700, 1100, 1700, 2400]); await N.T(2500);
  for (const id of ["x2", "n5", "m1", "a3", "c1", "x5"]) { await N.page.evaluate((id) => { PN.celebrate._reset(); const f = PNTapFx.moment; PNTapFx.moment = (o) => f({ ...o, id }); PN.celebrate({ kind: "friend", key: id, tap: true, names: ["Anton", "Sara"], me: "Anton", title: "Du och Sara är vänner nu" }); PNTapFx.moment = f; }, id); await N.T(620); await N.shot("pp-friend-" + id); await N.T(3400); }
  await N.page.evaluate(() => { PN.celebrate._reset(); PN.celebrate({ kind: "home", key: "h1", tap: true, names: ["Lisa", "Oskar", "Anton"], me: "Anton", title: "Alla är hemma. Godnatt.", sub: "Lisa, Oskar och du" }); }); await film("pp-home", [500, 1100, 1700, 2300, 3200, 4200]);
  ok(N.errs.length === 0, "no errors (people)", N.errs); await N.ctx.close();
  console.log("SUMMARY pass " + pass + " fail " + fail); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
