// nyfix-pw.js — owner 31 Dec 2026: "I see myself twice" (one marker for me), "2 ute doesn't fit good inside the button box", "add a new years countdown" (js/nycount.js).
// Stub Mapbox GL (like maplight-pw.js). Usage: node nyfix-pw.js <port>   env SHOTS=<dir>: pictures. Old code: the checks FAIL.
const { H, launchOpts } = require("./map3-lib.js"); const { chromium } = require("playwright");
const PORT = process.argv[2], SHOTS = process.env.SHOTS || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x === undefined || c ? "" : " " + JSON.stringify(x).slice(0, 700))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const STYLE = { version: 8, name: "stub", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#2b3260" } }] };
const ME = [60.1452, 15.1745], M = 1 / 110540, iso = (m) => new Date(Date.now() - m * 60e3).toISOString();
let nid = 9000;
const P = (ll, o = {}) => ({ id: nid++, lat: ll[0], lng: ll[1], beer_count: o.n || 1, precise: true, created_at: iso(o.min || 20), is_mine: !!o.mine, friend_name: o.f || null, skal_count: 0, i_skaled: false, shot_count: 0 });
async function open(b, beers, clock) {
  const { ctx, page } = await H.ctxFor(b, { width: 428, height: 926 }, { checkin: false });
  const S = { beers };
  await page.addInitScript(() => { window.__pos = [60.1511, 15.1876]; navigator.geolocation.getCurrentPosition = (f) => setTimeout(() => f({ coords: { latitude: window.__pos[0], longitude: window.__pos[1], accuracy: 20 }, timestamp: Date.now() }), 5); });
  if (clock) await page.addInitScript((t) => { const D0 = Date, off = new D0(t).getTime() - D0.now(); class D extends D0 { constructor(...a) { a.length ? super(...a) : super(D0.now() + off); } static now() { return D0.now() + off; } } window.Date = D; }, clock);
  await page.route(/rest\/v1\/rpc\/live_beers/, (r) => J(r, S.beers));
  await page.route(/rest\/v1\/rpc\/(live_others|live_checkins|heat_points)/, (r) => J(r, []));
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: "pk.mapstubmapstubmapstubmapstub.stub" }));
  await page.route(/^https:\/\/(api|events)\.mapbox\.com\//, (r) => /\/styles\/v1\//.test(r.request().url()) ? J(r, STYLE) : r.fulfill({ status: 204, body: "" }));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
    const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    try { const x = await fetch("http://127.0.0.1:" + PORT + p + u.search); await r.fulfill({ status: x.status, body: Buffer.from(await x.arrayBuffer()), headers: { "content-type": x.headers.get("content-type") || "text/html" } }); } catch (e) { r.abort().catch(() => {}); }
  });
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message.slice(0, 200)); });
  await page.goto("https://tunela.github.io/Beer-map/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => window.GLBARS && GLBARS.on() && window.PN && PN.refresh, null, { timeout: 45000 }).catch(() => console.log("GL not on"));
  await page.evaluate(() => { window.__gm = () => BASEMAP.mapbox().getMapboxMap(); });
  await page.waitForTimeout(2000);
  return { ctx, page, errs, S };
}
const shot = async (p, n) => { if (SHOTS) { require("fs").mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: SHOTS + "/" + n + ".png" }); } };
const me = async (page, ll) => { await page.evaluate((q) => { window.__pos = q; }, ll);
  await page.evaluate(() => { try { localStorage.removeItem("olnu.lastFix"); PN.s.lastLoc = null; } catch (e) {} return PN.locate({ precise: true, quiet: true }); }); await page.evaluate(([la, ln]) => __map.setView([la, ln], 17, { animate: false }), ll); await page.waitForTimeout(1500);
  await page.waitForFunction(() => !GLBARS._me().busy, null, { timeout: 15000 }).catch(() => {});
  return page.evaluate(() => { const g = __gm(), pins = [...document.querySelectorAll(".pn-p.pn-m")], s = GLBARS._me().sig, c = __map.getContainer().getBoundingClientRect(), q = __map.latLngToContainerPoint([PN.s.lastLoc.lat, PN.s.lastLoc.lng]);
    const r = pins[0] && pins[0].getBoundingClientRect(); return { blue: g.queryRenderedFeatures({ layers: ["olnu-me-pin"] }).length, sig: s, pins: pins.length, name: pins.map((p) => (p.querySelector(".pn-nm") || {}).textContent), n: pins.map((p) => (p.querySelector(".pn-c") || {}).textContent),
      d: r ? Math.round(Math.hypot(r.left + r.width / 2 - c.left - q.x, r.top + r.height / 2 - c.top - q.y)) : -1 }; }); };

(async () => {
  const b = await chromium.launch(launchOpts());
  {
    const { ctx, page, errs } = await open(b, [P([ME[0] + 25 * M, ME[1]], { mine: true, n: 3 }), P([60.1600, 15.2000], { f: "Erik" }), P([60.1650, 15.2050], { f: "Oskar", min: 50 }), P([60.1500, 15.2100], { f: "Gammal", min: 300 }), P([60.1550, 15.2150], { f: "Tio", n: 11 })]);
    let m = await me(page, ME);
    ok(m.pins === 1 && m.blue === 0 && m.sig === "[]", "my drink 25 m from me: ONE marker of me, no blue one beside it", m);
    ok(m.d <= 3 && m.name[0] === "Du" && m.n[0] === "3", "it stands at my live position, says Du and keeps the count", m);
    await shot(page, "me-near");
    m = await me(page, [ME[0] + 60 * M, ME[1]]);
    ok(m.pins === 1 && m.blue === 0 && m.d <= 3, "I walk 60 m (35 m from the drink): still one marker, it follows me", m);
    m = await me(page, [ME[0] + 250 * M, ME[1]]);
    ok(m.blue === 1 && m.pins === 1 && m.name[0] === "Senaste", "225 m away: the blue marker is me, the old pin says Senaste (no second Du)", m);
    ok(await page.evaluate(() => !!document.querySelector(".pn-p.pn-m .pn-last") && !document.querySelector(".pn-p.pn-m .pn-d img, .pn-p.pn-m .pn-d svg")), "the old pin is a clock: no face, no inline SVG (speed rule, glfix-avpins)");
    await shot(page, "me-far");
    ok(await page.evaluate(() => document.querySelector(".pn-p.pn-m") && __map && true) && errs.length === 0, "no page errors", errs);

    const care = await page.evaluate(() => (document.querySelector(".hud-left:not(.open) .af-chip-med") || {}).textContent || null);
    ok(!!care, "a friend at 10+: the 'Kolla till' chip shows", care);
    await ctx.close();
  }
  {
    const { ctx, page, errs } = await open(b, [P([60.1600, 15.2000], { f: "Erik" }), P([60.1650, 15.2050], { f: "Oskar", min: 50 }), P([60.1500, 15.2100], { f: "Gammal", min: 300 })]);
    // Grupper
    const g = await page.evaluate(() => { const bd = document.getElementById("groups-badge"); bd.hidden = false; bd.textContent = "2"; return new Promise((r) => setTimeout(() => { const B = document.getElementById("btn-groups").getBoundingClientRect(), o = document.querySelector("#btn-groups .pn-gout").getBoundingClientRect(), i = document.querySelector("#btn-groups .side-ico").getBoundingClientRect(); r({ t: document.querySelector("#btn-groups .pn-gout").textContent, top: i.top - B.top, bottom: B.bottom - o.bottom, h: B.height }); }, 1200)); });
    ok(/^\d ute$/.test(g.t) && g.bottom >= 10 && Math.abs(g.top - g.bottom) <= 6, "Grupper: '2 ute' has at least 10 px under it, even space top and bottom", g);
    ok(errs.length === 0, "no page errors", errs);
    await ctx.close();
  }
  {
    const { ctx, page, errs } = await open(b, [P([60.16, 15.2], { f: "Tio", n: 11 })], "2026-12-31T23:59:30+01:00");
    const ny = () => page.evaluate(() => ({ c: (document.querySelector(".ny-chip") || {}).textContent, b: (document.querySelector(".ny-big") || {}).textContent, fw: PNSeason.now().map.fireworks }));
    let s = await ny(); const over = await page.evaluate(() => { const a = document.querySelector(".ny-chip"); if (!a) return null; const r = a.getBoundingClientRect(); return [...document.querySelectorAll(".hud-left button, .locate-btn, .map-chip, .ticker, .rail button")].filter((x) => x.getClientRects().length).filter((x) => { const q = x.getBoundingClientRect(); return q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top; }).map((x) => x.className || x.id); });
    ok(/^Nyår 0:\d\d$/.test(s.c || "") || /^\d+$/.test(s.b || ""), "31 Dec 23:59: the countdown shows", s);
    ok(!over || !over.length, "the chip covers no other chip or button", over);
    await shot(page, "ny-chip");
    await page.waitForFunction(() => /^[1-5]$/.test((document.querySelector(".ny-big") || {}).textContent || ""), null, { timeout: 40000 }).then(() => ok(true, "the last seconds are big digits"), () => ok(false, "the last seconds are big digits"));
    await page.waitForFunction(() => /Gott nytt/.test((document.querySelector(".ny-big") || {}).textContent || ""), null, { timeout: 12000 }).catch(() => {});
    s = await ny(); ok(s.b === "Gott nytt år!" && s.fw, "00:00: Gott nytt år! and the fireworks window is open", s);
    await page.waitForTimeout(4000); ok(await page.evaluate(() => !!document.querySelector(".ss-sky")), "the fireworks canvas runs"); await shot(page, "ny-00");
    await page.waitForTimeout(7000); s = await ny(); ok(!s.b && !s.c, "it goes away by itself", s);
    ok(errs.length === 0, "no page errors", errs); await ctx.close();
  }
  console.log(`SUMMARY pass ${pass} fail ${fail}`); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
