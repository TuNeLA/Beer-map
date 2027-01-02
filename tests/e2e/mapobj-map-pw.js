// js/mapobj.js + js/seasoncal.js on the REAL Mapbox map (owner 1 Jan 2027: "Maybe have some 2027 3D things on the map" / "You can
// prepare for Chinese New Year. You can prepare for the Slavic Christmas"). The golden year lies on the lake 1-3 January (tap = one
// bounce, one text, a small salute), then the signs of the next weeks: one page, the clock jumps from day to day (PNSeason._force).
// Each sign stands on water or in a park, near the bars, never on a bar. Needs MAPBOX_TEST_TOKEN (skips without it).
// usage: node mapobj-map-pw.js <port> [pics] [regex: year|0104|0105 ... |night|ball|towns]   Mapbox map loads: 3 (pics: 4). Pictures: out/ui1-shots/obj-<day>-<view>-<style>.png.
// "pics" = every view of every day in two styles, cards, sheets and films (10 minutes); without it only the checks (3 minutes).
const { chromium } = require("playwright");
const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js");
const fs = require("fs");
const PORT = process.argv[2], PICS = process.argv[3] === "pics", ONLY = new RegExp(process.argv[4] || "."), DIR = SP + "ui1-shots/";
fs.mkdirSync(DIR, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 500))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
async function open(b, date, style, crowd) {
  const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { roofs: PICS }); await ctx.setGeolocation({ latitude: 60.14997, longitude: 15.18679 });   // at the bar where I am checked in: no "other bar?" question
  if (crowd) { await page.route(/rest\/v1\/rpc\/live_beers/, (r) => J(r, CROWD())); await page.route(/rest\/v1\/rpc\/live_others/, (r) => J(r, [])); }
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
const TOWN = [60.1527, 15.1812], STREET = [60.1508, 15.1876], LAKE = [60.15433, 15.17801], LANTERNS = [60.1518, 15.1883], TREE = [60.1496, 15.1853];   // LAKE = where the signs lie, for the "near" picture on a build without them
const CROWD = () => { const b = []; for (let i = 0; i < 17; i++) b.push({ id: 9100 + i, lat: 60.15124, lng: 15.18797, beer_count: 1, precise: true, created_at: new Date(Date.now() - 20 * 60e3).toISOString(), is_mine: false, friend_name: i === 0 ? "Oskar" : null, skal_count: 0, i_skaled: false, shot_count: 0 }); return b; };   // 17 people at one bar
// one sign: where it lies and what is drawn there (null on a build without js/mapobj.js: then this script only takes the pictures)
const sign = (page, id) => page.evaluate((id) => { if (!window.PNMapObj) return null; const g = BASEMAP.mapbox().getMapboxMap(), o = PNMapObj._on()[id]; if (!o || !o.spot) return { ids: Object.keys(PNMapObj._on()) };
  const q = g.project(o.spot.p), w = o.spot.w / 2, near = BARS.inBounds(__map.getBounds(), 400).map((b) => { const dx = Math.abs(b.lng - o.spot.p[0]) * 111320 * Math.cos(o.spot.p[1] * Math.PI / 180) - w, dy = Math.abs(b.lat - o.spot.p[1]) * 111400 - o.spot.h / 2; return Math.max(dx, dy); });
  return { on: o.spot.on, p: o.spot.p, w: Math.round(o.spot.w), h: Math.round(o.spot.h), drawn: g.queryRenderedFeatures([[q.x - 6, q.y - 6], [q.x + 6, q.y + 6]], { layers: ["pn-o-" + id] }).length, bar: Math.round(Math.min(...near)), ids: Object.keys(PNMapObj._on()) }; }, id);
// a normal Saturday night, 17 people at one bar: the mirror ball floats beside it (how full a PLACE is, never how much anyone drank)
async function ball(b) {
  const { ctx, page, errs, view, shot } = await open(b, "2027-01-23T22:00", "mb-dusk", true); await view([60.1513, 15.1879], 17, 58, 0, 9000); const s = await page.evaluate(() => window.PNMapObj && { bar: (PNMapObj._on().disco || {}).bar, drawn: !!BASEMAP.mapbox().getMapboxMap().getLayer("pn-o-disco"), lit: BARLIGHT._state().lit.map((x) => [x.n, x.lv]) });
  ok(!s || (s.bar && s.drawn), "17 people at one bar: the mirror ball is there", s); await shot("ball-3d-dusk"); await view([60.1513, 15.1879], 16.6, 0, 0, 3000); await shot("ball-flat-dusk"); ok(errs.length === 0, "ball: no page errors", errs); await ctx.close();
}
// other towns: the sign finds its own water or park there, free of bars (bars.json = all of Sweden)
async function towns(b) {
  const { ctx, page, errs, view, shot } = await open(b, "2027-02-05T21:00", "mb-dusk");
  for (const [n, ll] of [["stockholm", [59.3275, 18.0686]], ["uppsala", [59.8586, 17.6389]], ["goteborg", [57.7045, 11.967]], ["falun", [60.6065, 15.631]], ["borlange", [60.4845, 15.434]]].slice(0, PICS ? 5 : 2)) {
    await view(ll, 14.4, 0, 0, 4500); await page.waitForFunction(([a, o]) => { const w = window.PNMapObj && PNMapObj.where("lunar"); return !window.PNMapObj || (w && Math.abs(w[1] - a) < 0.05 && Math.abs(w[0] - o) < 0.1); }, ll, { timeout: 15000 }).catch(() => {});
    const s = await sign(page, "lunar"); const see = s && s.p && (await page.evaluate((w) => { const q = BASEMAP.mapbox().getMapboxMap().project(w), c = __map.getContainer(); return { x: Math.round(q.x), y: Math.round(q.y), in: q.x > 8 && q.y > 60 && q.x < c.clientWidth - 30 && q.y < c.clientHeight - 200 }; }, s.p)); ok(!s || (s.on && s.bar >= 50 && see && see.in && Math.abs(s.p[1] - ll[0]) < 0.05), n + ": the sign stands on free water or in a park, 50 m or more from each bar, and one sees it at once", [s, see]);   // 2 Jan 2027 (owner: "what about other cities?"): in the middle of a large town each park lies beside a pub, so 50 m and not 85 if (s && s.p) await view([s.p[1], s.p[0]], 14.6, 0, 0, 3500); await shot("town-" + n + "-dusk");
  }
  ok(errs.length === 0, "towns: no page errors", errs); await ctx.close();
}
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
    let toast = ""; await page.mouse.click(p.x, p.y); await page.waitForFunction(() => document.getElementById("toasts").textContent || false, null, { timeout: 15000, polling: 100 }).then((h) => h.jsonValue()).then((t) => { toast = t; }).catch(() => {});   // read it when it comes: a picture takes longer than the 4 s of the text on a busy machine
    await T(600); await shot("0101-tap1-dusk"); ok(/Välkommen till 2027/.test(toast), "a tap = one text", { toast });
    await T(900); await shot("0101-tap2-dusk");
  }
  return { ctx, page, errs, view, shot, T };
}
// [day, clock, sign, card, GL zoom of the near picture: two signs side by side need more room]
const DAYS = [["0104", "2027-01-04T20:00", "", "", 16.2], ["0105", "2027-01-05T20:00", "star", "star", 16.2], ["0106", "2027-01-06T20:00", "orthojul", "orthoeve", 15.75], ["0113", "2027-01-13T20:00", "knut", "knut", 15.75], ["0206", "2027-02-06T20:00", "lunar", "lunar", 15.7], ["0209", "2027-02-09T20:00", "semla", "semla", 16.2], ["0214", "2027-02-14T20:00", "heart", "heart", 16.2]];
const px = (page, w) => page.evaluate((w) => { const q = BASEMAP.mapbox().getMapboxMap().project(w), r = __map.getContainer().getBoundingClientRect(); return { x: q.x + r.left, y: q.y + r.top }; }, w);
// Knut: the tree lies on the street; a tap throws it out (on a build without js/mapobj.js: the picture of the lit tree)
async function tree(X, st, now) {
  const { page, view, shot, T } = X, at = () => page.evaluate(() => { const x = PNSeasonMap.feats().filter((f) => /^tree/.test(f.k))[0]; return x && x.p; }); let t = await at(); ok(!!t, st + " 0113: the town tree is on the street", t); if (!t) return;
  for (let i = 0; i < 3; i++) { await view([t[1], t[0]], 17.1, 0, 0, 3200); const u = await at(); if (!u || Math.hypot(u[0] - t[0], u[1] - t[1]) < 1e-5) break; t = u; }   // the pins of the near view can move it to an other street: go after it
  await shot("0113-tree-" + st);   // where the tree IS: its place depends on the pins at the start (140 m from the old fixed point = not on the screen, 1 Jan 2027)
  if (st !== "dusk" || !now) return; const p = await px(page, t);
  // for the film the flight stands still at six moments (a slow machine without a graphics card shows only one picture of it)
  if (PICS) await page.evaluate(() => { const add = PNSky.add; window.__T = 0.02; PNSky.add = (sc) => { const d = sc.draw; return add(sc.id === "treeout" ? Object.assign({}, sc, { dur: 60, draw: () => d(window.__T, 1) }) : sc); }; });
  await page.mouse.click(p.x, p.y - 16);
  if (PICS) { for (const [i, t] of [0.08, 0.3, 0.5, 0.7, 0.9, 1.3].entries()) { await page.evaluate((t) => { window.__T = t; }, t); await T(450); await shot("0113-throw-" + (i + 1)); } await page.evaluate(() => PNSky.stop("treeout")); }
  await page.waitForFunction(() => !PNSeasonMap.feats().some((f) => /^tree/.test(f.k)), null, { timeout: 30000, polling: 200 }).catch(() => {});   // the flight of the tree takes as long as the machine needs
  ok(await page.evaluate(() => !PNSeasonMap.feats().some((f) => /^tree/.test(f.k))), "a tap throws the tree out"); await page.evaluate(() => { const s = document.getElementById("sheet"); if (s && !s.hidden) document.getElementById("sheet-close").click(); });
}
// the card of the day over the map, and its sheet (pictures)
async function card(X, day, id) {
  const { page, shot, T } = X; if (!(await page.evaluate((id) => !!(window.PNHoliday && PNHoliday.show(id)), id))) return shot(day + "-card-dusk"); await T(900); await shot(day + "-card-dusk");
  await page.evaluate((id) => { const c = document.getElementById("dl-cap"); c && c.remove(); PNHoliday.sheet(id); }, id); await T(1800); await shot(day + "-sheet-dusk"); await page.evaluate(() => { const b = document.getElementById("sheet-body"); b.scrollTop = b.scrollHeight; const p = b.closest(".sheet"); if (p) p.scrollTop = p.scrollHeight; }); await T(500); await shot(day + "-sheet2-dusk");
  if (day === "0206") { await page.evaluate(() => { const b = document.querySelector(".hol-env"); b && b.scrollIntoView({ block: "center" }); }); await T(300); await page.evaluate(() => document.querySelector(".hol-env").click()); for (let i = 1; i <= 4; i++) await shot("0206-env-" + i); }
  await page.evaluate(() => document.getElementById("sheet-close").click()); await T(700);
}
// the two quiet moments in the sky (js/seasonshow.js), some frames of each
async function sky(X) {
  const { page, view, shot, T } = X, w = await page.evaluate(() => window.PNSeasonShow && PNMapObj.where("star")); await view(TOWN, 14.8, 0, 0, 1500); await shot("0105-first-0"); if (!w) return;
  await page.evaluate((w) => PNSky.add(PNSeasonShow._star(() => BASEMAP.mapbox().getMapboxMap().project(w))), w); for (let i = 1; i <= 4; i++) { await shot("0105-first-" + i); await T(500); } await T(6000);
}
async function night(X) {
  const { page, view, shot, T } = X; await view(TOWN, 14.8, 0, 0, 800); await page.evaluate(() => PNSeason._force({ date: "2027-02-20T19:00", wx: "none" })); await T(4200); if (await page.evaluate(() => !!window.PNSeasonShow)) await page.evaluate(() => PNSky.add(PNSeasonShow._lanterns(false)));
  for (let i = 0; i <= 4; i++) { await shot("0220-night-" + i); await T(1800); }
}
async function day(X, st, d) {
  const [n, date, id, text, near] = d, { page, view, shot, T } = X; await view(TOWN, 14.8, 0, 0, 800); await page.evaluate((d) => { localStorage.setItem("pn.show", d.slice(0, 10).split("-").map(Number).join("-") + "star"); PNSeason._force({ date: d, wx: "none" }); }, date); await T(4200); await shot(n + "-flat-" + st);   // the first star has its own film: sky()
  const s = await sign(page, id || "year"); if (n === "0104") { const c = await page.evaluate(() => window.PNMapObj && PNMapObj._view()); ok(c == null || c === "SE", st + ": the map itself says which country the town is in", c); }
  if (!id) ok(!s || !s.on, st + " " + n + ": the year is gone", s); else ok(!s || (s.on && s.bar >= 85 && s.ids.length <= 4), st + " " + n + ": the sign " + id + " stands free, 85 m or more from each bar", s);
  const lan = /^02/.test(n) && (await page.evaluate(() => (window.STRINGS3D ? STRINGS3D.where() : window.PNMapObj && PNMapObj.where && PNMapObj.where("lanterns")))); if (lan) { X.lan = X.lan || lan; ok(Math.hypot((lan[0] - X.lan[0]) * 55408, (lan[1] - X.lan[1]) * 111400) < 60, st + " " + n + ": the lanterns hang over the same street every day", [lan, X.lan, await page.evaluate(() => PNSeasonMap.stats.street)]); }
  if (PICS) {
    await view(TOWN, 14.8, 55); await shot(n + "-tilt-" + st); const q = id && (await sign(page, id)); await view(q && q.p ? [q.p[1], q.p[0]] : LAKE, near, 52, -12); await shot(n + "-near-" + st); if (st === "dusk") { await view(STREET, 17.2, 58, 0, 3200); await shot(n + "-street-" + st); }
    if (/^02/.test(n)) { await view(LANTERNS, 18, 60, 20, 3200); await shot(n + "-lanterns-" + st); }
    if (st === "dusk" && text) { await view(TOWN, 14.8, 0, 0, 1500); await card(X, n, text); } if (st === "dusk" && n === "0105") await sky(X);
  }
  if (n === "0113") await tree(X, st, !!s);
}
(async () => {
  if (!TOKEN) { console.log("SKIP no MAPBOX_TEST_TOKEN"); process.exit(0); }
  const b = await chromium.launch(launchOpts([])), nc = b.newContext.bind(b); b.newContext = (o) => nc({ ...o, serviceWorkers: "block" });
  for (const style of PICS ? ["mb-dusk", "mb-night"] : ["mb-dusk"]) {
    const st = style.slice(3), X = st === "dusk" && ONLY.test("year") ? await year(b) : await open(b, "2027-01-04T20:00", style);
    for (const d of DAYS) if (ONLY.test(d[0])) await day(X, st, d); if (PICS && st === "dusk" && ONLY.test("night")) await night(X);
    ok(X.errs.length === 0, st + ": no page errors", X.errs); await X.ctx.close();
  }
  if (ONLY.test("ball")) await ball(b); if (ONLY.test("towns")) await towns(b);
  console.log("SUMMARY pass " + pass + " fail " + fail); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
