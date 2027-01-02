// Owner 2 Jan 2027 (I-200): "in Leksand, the Tegera Arena isn't like any color, and it's a flag instead of whatever we had in Ludvika ...
// there are bars inside of Tegera Arena". REAL Mapbox GL, a match in Ludvika only: both halls are drawn, lit ice and all, in the flat map and in
// 3D, and also at zoom 14, where the base map lifts its ground (2 Jan: they were under it). The sign has the puck and the name; a tap on the hall
// opens its card, with the bars inside. Old code: no ice in Leksand, no name, no bars. js/arena3d.js, js/arenapin.js.
// Needs MAPBOX_TEST_TOKEN (skips without it). usage: node arena-pw.js <port>   Mapbox map loads: 1. Pictures: out/ui1-shots/arena-t-*.png
const { chromium } = require("playwright");
const { H, TOKEN, launchOpts, closeCounted, SP } = require("./map3-lib.js");
const fs = require("fs");
const PORT = process.argv[2], DIR = SP + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 500))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const HIT = [60.1512, 15.20877], TEG = [60.735, 14.98638], at = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const game = (id, l, home, away, place, league) => ({ id, title: home + " – " + away, starts_at: at(46), ends_at: null, url: null, source: "swehockey", is_mine: false, pending: false, km: 1, kind: "sport", sport: "hockey", league, tv: false, town: "x", bar_id: null, ticket_url: null, place, lat: l[0], lng: l[1], home, away });
// how much lit ice is in the middle of the picture (80 x 80 device px round the point where the hall stands)
const ice = (page) => page.evaluate(() => new Promise((res) => { const m = BASEMAP.mapbox().getMapboxMap(), gl = m.painter.context.gl, c = m.getCanvas(), w = 80; m.once("render", () => { const px = new Uint8Array(w * w * 4);
  gl.readPixels(Math.round(c.width / 2 - w / 2), Math.round(c.height / 2 - w / 2), w, w, gl.RGBA, gl.UNSIGNED_BYTE, px); let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] > 185 && px[i + 1] > 205 && px[i + 2] > 215) n++; res(n); }); m.triggerRepaint(); setTimeout(() => res(-1), 6000); }));
(async () => {
  if (!TOKEN) { console.log("SKIP no MAPBOX_TEST_TOKEN"); process.exit(0); }
  const b = await chromium.launch(launchOpts([])), nc = b.newContext.bind(b); b.newContext = (o) => nc({ ...o, serviceWorkers: "block" });
  const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { roofs: true }), errs = [], asked = [];
  page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (/olnu (arena|map3d)/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await ctx.addInitScript(() => { try { localStorage.setItem("olnu.mapStyle", "mb-dusk"); } catch (e) {} });
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN }));
  await page.route(/rest\/v1\/rpc\/events_near2\b/, (r) => { let q = {}; try { q = JSON.parse(r.request().postData() || "{}"); } catch (e) {} const lek = Math.abs((q.p_lat || 60.15) - TEG[0]) < 0.3; if (lek) asked.push([q.p_lat, q.p_lng]);
    J(r, { v: 1, server_time: new Date().toISOString(), events: [lek ? game(31, TEG, "Leksands IF", "Vimmerby HC", "Tegera Arena", "HockeyAllsvenskan") : game(21, HIT, "Ludvika HF", "Björbo IF", "Hitachi Arena", "HockeyTrean")] }); });
  let mine = { bar_id: "n3472634175", bar_name: "Pitchers", lat: 60.14997, lng: 15.18679 }; const sent = [];   // the fake server remembers my last check-in, as the real one
  await page.route(/rest\/v1\/rpc\/check_in\b/, (r) => { const q = JSON.parse(r.request().postData()); mine = { bar_id: q.p_bar_id, bar_name: q.p_bar_name, lat: q.p_lat, lng: q.p_lng }; sent.push(q.p_bar_name); J(r, { ok: true, bar_name: q.p_bar_name, wait_seconds: 0 }); });
  await page.route(/rest\/v1\/rpc\/live_checkins\b/, (r) => J(r, [Object.assign({ name: "Anton", is_mine: true, is_friend: false, created_at: new Date().toISOString() }, mine)]));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html"; const a = await fetch("http://127.0.0.1:" + PORT + p + u.search); r.fulfill({ status: a.status, body: Buffer.from(await a.arrayBuffer()), headers: { "content-type": a.headers.get("content-type") || "text/html" } }); });
  await page.goto("https://tunela.github.io/Beer-map/"); await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => console.log("mapbox not loaded"));
  const view = async (ll, z, pitch, name) => {
    await page.evaluate(([l, q, p]) => { try { __map.closePopup(); } catch (e) {} __map.setView(l, q, { animate: false }); const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(p); g.setBearing(0); }, [ll, z, pitch]);
    await page.waitForFunction(() => { try { const m = BASEMAP.mapbox().getMapboxMap(); return m.loaded() && m.areTilesLoaded(); } catch (e) { return false; } }, null, { timeout: 40000 }).catch(() => {}); await page.waitForTimeout(3000); await page.screenshot({ path: DIR + "arena-t-" + name + ".png" });
  };
  for (const [town, ll, id, name] of [["Leksand", TEG, "a-tegera-arena", "Tegera Arena"], ["Ludvika", HIT, "a-hitachi-arena", "Hitachi Arena"]]) {
    await view(ll, 14, 0, town + "-14"); let n = await ice(page); ok(n > 60, town + ", zoom 14: the lit ice of " + name + " stands over the lifted ground of the map", n);
    await view(ll, 16, 0, town + "-16"); n = await ice(page); const s = await page.evaluate(() => ARENA3D._state()); ok(n > 800 && s.ids.includes(id) && !s.err && s.tri < 3000, town + ", zoom 16, flat: the hall is drawn, cheap, with no error", { n, s });
    const pin = await page.evaluate((a) => { const e = [...document.querySelectorAll(".ap-pin")].find((x) => x.textContent.includes(a)); return e && { t: e.textContent.trim(), c: e.className, disc: !!e.querySelector("svg.pni-disc") }; }, name); ok(!!pin && /ap-hockey/.test(pin.c) && pin.disc && /\d\d:\d\d/.test(pin.t), town + ": the sign has the puck, the name and the match", pin);
    if (town === "Leksand") ok(asked.length === 1 && Math.hypot(asked[0][0] - ll[0], asked[0][1] - ll[1]) < 0.002, "Leksand: its matches are asked for once, with the arena's own place", asked);
    const cut = await page.evaluate((l) => { const m = BASEMAP.mapbox().getMapboxMap(); return { clip: m.getLayer("olnu-arena-clip") ? m.getLayer("olnu-arena-clip").slot : null, plain: LANDMARKS3D.owns([l[1], l[0]]) }; }, ll); ok(cut.clip === "top" && cut.plain, town + ": the plain block under the hall is cut away", cut);
    await view(ll, 17, 50, town + "-17-3d"); await page.mouse.click(195, 430); await page.waitForSelector(".ap-sec", { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(700); await page.screenshot({ path: DIR + "arena-t-" + town + "-card.png" });
    const c = await page.evaluate(() => { const r = document.querySelector(".ap-in"); return { match: (document.querySelector(".ap-who b") || {}).textContent, head: r ? r.querySelector(".ap-h").textContent : "", bars: r ? r.querySelectorAll("li").length : 0, flag: /Ingen match/.test(document.body.textContent) }; });
    ok(!!c.match && !c.flag && (town === "Leksand" ? c.bars === 8 && /Barer här inne/.test(c.head) : c.bars === 0), town + ", 3D: a tap on the hall opens its card" + (town === "Leksand" ? " with the eight bars inside" : ""), c);
    if (town === "Leksand") {   // I go there: a check-in in each row, one place at a time
      await page.evaluate(() => { __map.closePopup(); }); await page.waitForTimeout(900);
      const n8 = await page.evaluate(() => { PN.s.lastLoc = { lat: 60.7349, lng: 14.9861, acc: 12, at: Date.now() }; ARENAPIN.open("a-tegera-arena"); return document.querySelectorAll(".ap-in .ci-btn").length; }); await page.waitForTimeout(900);
      const rows = () => page.evaluate(() => { const g = document.querySelector(".pn-bs-act>.ci-btn"); return { out: [...document.querySelectorAll(".ap-in li")].map((l) => (l.querySelector("[data-ciout]") ? 1 : 0)).join(""), arena: g ? getComputedStyle(g).display : "gone", me: (JSON.parse(localStorage.getItem("olnu.checkin") || "{}")).id }; });
      if (n8 === 8) { await page.locator(".ap-in .ci-btn").nth(0).click(); await page.waitForTimeout(700); } const r1 = await rows(); if (n8 === 8) { await page.locator(".ap-in .ci-btn").nth(1).click(); await page.waitForTimeout(700); } const r2 = await rows();
      await page.screenshot({ path: DIR + "arena-t-Leksand-checkin.png" }); ok(n8 === 8 && r1.out === "10000000" && r1.me === "x-tegera-starbar" && r2.out === "00100000" && r2.me === "x-tegera-puckmunthe" && r2.arena === "none" && sent.join("|") === "Starbar, Tegera Arena|Puck Munthe, Tegera Arena", "Leksand, at the arena: a check-in in each of the eight bars, only one row says Checka ut", { n8, r1, r2, sent });
    }
  }
  ok(errs.length === 0, "no page errors, no draw errors", errs.slice(0, 3)); await closeCounted(ctx, page, "arena");
  console.log("SUMMARY pass " + pass + " fail " + fail); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
