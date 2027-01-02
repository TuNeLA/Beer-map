// motion-pw.js — lane motion, 1 Jan 2027 (reports T6-motion + T1-buttons). Mocked Supabase, the REAL map library (stub style, or the
// real map with MAPBOX_TEST_TOKEN). usage: node motion-pw.js <port> [parts, comma list]
//   cam   the time of a flight comes from its length; "reduce motion" and 200 km = dark, jump, light; after ÖL! the map stands still when
//         my pin is in view and flies when it is not; the bar card and the map move as one thing
//   pins  the faces stay within 1/16 px of the map in each frame of a zoom (old: half a px = they shiver), sharp at rest
//   press ÖL! = one squash on one element + one canvas of bubbles; "Ångra" and the store build: no foam at all. Round map buttons grow with a
//         ring, rows press less. The pins pop with keyframes that an iPhone runs outside the page.
//   tap   iOS 27: a 6 px wobble is a tap, a 20 px move is a pan, a pinch zooms; Android and iOS 26: as before
//   pinch two fingers on a bubble: its faces come out while the fingers move, the map follows to the last move, and back again
// Pictures: env SHOTS=<dir> + part film. Each check is red on the code before 1 Jan 2027.
const { H, TOKEN, launchOpts } = require("./map3-lib.js");
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), ROOT = process.env.MO_ROOT || "";   // MO_ROOT=<docs dir>: read the files from the disk (a busy machine)
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".wasm": "application/wasm" };
const PORT = process.argv[2] || 8871, PARTS = (process.argv[3] || "cam,pins,tap,pinch,press").split(",");
let pass = 0, fail = 0;
const ok = (m, c, x) => { console.log((c ? "PASS " : "FAIL ") + m + (c && !process.env.MO_LOUD || x === undefined ? "" : " " + JSON.stringify(x).slice(0, 700))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const STYLE = { version: 8, name: "stub", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#1b2140" } }] };
const PIT = [60.14997, 15.18679], ago = (m) => new Date(Date.now() - m * 60e3).toISOString();
const IOS27 = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1";
let nid = 7000;
const P = (ll, o = {}) => Object.assign({ id: nid++, lat: ll[0], lng: ll[1], beer_count: 1, precise: true, created_at: ago(30), is_mine: !!o.mine, friend_name: o.f || null, skal_count: 0, i_skaled: false, shot_count: 0 }, {});
// 30 people out in the town (no bar near): each one is a pin of its own or a cluster, all in the page (not in the GL bar layers)
const NAMES = ["Ida", "Oskar", "Kalle", "Maja", "Lisa", "Nisse", "Sara", "Robban", "Elin", "Jonas"];
const people = () => { nid = 7000; const a = [P([PIT[0] + 0.0004, PIT[1] - 0.0029], { mine: 1 })];
  for (let i = 0; i < 29; i++) { const r = 0.0016 + 0.00062 * i, w = i * 2.39996; a.push(P([PIT[0] + r * Math.cos(w), PIT[1] + 2 * r * Math.sin(w)], { f: i % 3 ? null : NAMES[(i / 3) % 10 | 0] })); } return a; };

async function open(b, o = {}) {
  const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { reduced: !!o.reduced, ua: o.ua, checkin: !!o.checkin });
  await ctx.setGeolocation({ latitude: (o.geo || PIT)[0], longitude: (o.geo || PIT)[1] });
  await ctx.addInitScript(() => { try { localStorage.setItem("olnu.map.ute", "0"); localStorage.setItem("olnu.mapStyle", "mb-dusk"); } catch (e) {} });
  if (o.store) await ctx.addInitScript(() => { try { sessionStorage.setItem("olnu.store", "1"); } catch (e) {} });
  const srv = { calls: [], slow: o.slow || 0 };
  await page.route(/rest\/v1\/rpc\/live_beers/, (r) => J(r, o.beers || people()));
  await page.route(/rest\/v1\/rpc\/(live_others|heat_points)/, (r) => J(r, []));
  await page.route(/rest\/v1\/rpc\/live_checkins/, (r) => J(r, o.checkin ? [{ bar_id: "n3472634175", bar_name: "Pitchers", lat: PIT[0], lng: PIT[1], name: "Anton", is_mine: true, is_friend: false, created_at: ago(20) }] : []));
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN || "pk.mapstubmapstubmapstubmapstub.stub" }));
  await page.route(/rest\/v1\/rpc\/post_beer_v2/, async (r) => {
    let q = {}; try { q = JSON.parse(r.request().postData() || "{}"); } catch (e) {} srv.calls.push("post");
    if (srv.slow) await new Promise((z) => setTimeout(z, srv.slow));
    return J(r, { accepted: true, beer_count: 2, drinks: 2, lat: q.p_lat, lng: q.p_lng, precise: true, expires_at: new Date(Date.now() + 6 * 3600e3).toISOString(), wait_seconds: 0, undo_until: new Date(Date.now() + 120000).toISOString() });
  });
  await page.route(/rest\/v1\/rpc\/undo_beer/, (r) => { srv.calls.push("undo"); return J(r, { ok: true, beer_count: 1, undos_left: 2 }); });
  if (!TOKEN) await page.route(/^https:\/\/(api|events)\.mapbox\.com\//, (r) => /\/styles\/v1\//.test(r.request().url()) ? J(r, STYLE) : r.fulfill({ status: 204, body: "" }));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
    const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    if (ROOT) { const f = path.join(ROOT, decodeURIComponent(p)); return fs.existsSync(f) ? r.fulfill({ status: 200, body: fs.readFileSync(f), headers: { "content-type": MIME[path.extname(f)] || "application/octet-stream" } }) : r.fulfill({ status: 404, body: "" }); }
    try { const x = await fetch("http://127.0.0.1:" + PORT + p + u.search); await r.fulfill({ status: x.status, body: Buffer.from(await x.arrayBuffer()), headers: { "content-type": x.headers.get("content-type") || "text/html" } }); } catch (e) { r.abort().catch(() => {}); }
  });
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message.slice(0, 200)); });
  await page.goto("https://tunela.github.io/Beer-map/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => window.GLBARS && GLBARS.on() && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => console.log("GL not on"));
  await page.addStyleTag({ content: "#toasts{display:none !important}" }).catch(() => {});
  await page.waitForFunction(() => window.PN && PN.s && PN.s.beers && PN.s.beers.length >= 1 && window.__pnCalm === true && !document.getElementById("pn-splash") && performance.now() > 6000, null, { timeout: 25000, polling: 100 }).catch(() => console.log("start late"));
  await page.evaluate(() => { window.gm = () => BASEMAP.mapbox().getMapboxMap(); window.still2 = () => new Promise((r) => { let n = 0; (function f() { n = gm().isMoving() ? 0 : n + 1; n > 3 ? r() : requestAnimationFrame(f); })(); }); });
  await view(page, o.ll || PIT, o.z || 15);
  return { ctx, page, errs, srv };
}
async function view(page, ll, z) { await page.evaluate(([l, q]) => { __map.closePopup(); __map.setView(l, q, { animate: false }); }, [ll, z]); await page.waitForTimeout(900); }
// one camera call; the page writes down each place of the map until it stands still. → ms, number of different places, dip seen, last place
const fly = (page, call, arg, cap) => page.evaluate(([call, arg, cap]) => new Promise((res) => {
  const t0 = performance.now(), c0 = __map.getCenter(), z0 = __map.getZoom(), seen = []; let end = null, dip = 0, quiet = 0;
  const key = () => { const c = __map.getCenter(); return c.lat.toFixed(7) + "," + c.lng.toFixed(7) + "," + __map.getZoom().toFixed(4); };
  const k0 = key(); new Function("a", call)(arg);
  (function f() {
    const k = key(), t = performance.now() - t0; if (k !== (seen.length ? seen[seen.length - 1].k : k0)) { seen.push({ k, t }); end = t; quiet = 0; } else quiet++;
    const d = document.querySelector(".mbx-dip"); if (d) dip = Math.max(dip, +getComputedStyle(d).opacity);
    if (t > cap || (t > 700 && seen.length && quiet > 20 && !d)) { const c = __map.getCenter(); return res({ ms: end && Math.round(end - (seen.length > 1 ? 0 : 0)), first: seen.length ? Math.round(seen[0].t) : null, places: seen.length, dip: +dip.toFixed(2), dz: +(__map.getZoom() - z0).toFixed(2), km: +(__map.distance(c0, c) / 1000).toFixed(2), left: !!d }); }
    requestAnimationFrame(f);
  })();
}), [call, arg, cap || 4000]);
const N = (km) => [PIT[0] + km / 111.195, PIT[1]];

async function partCam(b) {
  const { ctx, page, errs, srv } = await open(b, { checkin: 1 });   // checked in at Pitchers: no "Var dricker du?" after ÖL!
  const ask = (ll, z) => page.evaluate(([l, q]) => { const g = gm(), f0 = g.flyTo; let o = null; g.flyTo = function (x) { o = o || x; return this; }; PN.flyTo(l[0], l[1], q, null); g.flyTo = f0; return o ? { ms: o.duration, ess: !!o.essential } : { ms: 0 }; }, [ll, z]);
  const near = await ask(N(0.15), 15), mid = await ask(N(3), 15);
  ok("a flight of 150 m takes 0.35 s, 3 km about 0.7 s (was 1.2 s for both), and it never says 'essential'", near.ms === 350 && mid.ms > 600 && mid.ms < 800 && !near.ess && !mid.ess, { near, mid });
  await view(page, PIT, 15);
  const r1 = await fly(page, "PN.flyTo(a[0], a[1], 15, null)", N(1.5));
  ok("1.5 km: a real flight (places on the way), no dark", r1.places > 1 && r1.dip === 0 && Math.abs(r1.km - 1.5) < 0.02, r1);
  await view(page, PIT, 15);
  const r2 = await fly(page, "PN.flyTo(a[0], a[1], 16, null)", [59.3326, 18.0649]);
  ok("200 km: no flight: one jump in the dark, then light again", r2.places === 1 && r2.dip > 0.9 && !r2.left && r2.km > 150, r2);
  // the bar card and the map: one time, one curve. The clock of the map library and the animation of the card are set by hand.
  const pg = page, PARMA = [60.15124, 15.18797]; await view(pg, [PARMA[0] + 0.0016, PARMA[1]], 16); await pg.waitForTimeout(700);
  await pg.evaluate(() => { window.__gh = 0; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.classList && n.classList.contains("pn-bs-ghost")) __gh++; }))).observe(document.body, { childList: true }); });
  const at = await pg.evaluate((p) => { window.__y = () => __map.latLngToContainerPoint(p).y; window.__sh = () => document.querySelector(".olnu-sheet .leaflet-popup-content-wrapper"); window.__up = () => { const r = __sh().getBoundingClientRect(); return (innerHeight - r.top) / r.height; };
    __map.on("popupopen", window.__pf = () => { const a = window.__a = __sh() && (__sh().getAnimations()[0] || __sh().parentNode.getAnimations()[0]); window.__T = performance.now(); mapboxgl.setNow(__T); if (a) { a.pause(); a.currentTime = 0; } }); const q = __map.latLngToContainerPoint(p), c = __map.getContainer().getBoundingClientRect(); return { x: q.x + c.left, y: q.y + c.top }; }, PARMA);
  await pg.mouse.click(at.x, at.y); await pg.waitForFunction(() => window.__a, null, { timeout: 8000 }).catch(() => {});
  const s6 = await pg.evaluate(async () => {
    const fr = async (n) => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r)); }, a = window.__a, out = {}; if (!a) { mapboxgl.restoreNow(); return { none: 1 }; }
    await fr(6); const y0 = __y(); out.y0 = Math.round(y0);
    for (const t of [110, 220]) { a.currentTime = t; mapboxgl.setNow(__T + t); gm().triggerRepaint(); await fr(4); const x = __sh().parentNode.querySelector(".leaflet-popup-close-button").getBoundingClientRect(); out[t] = { card: +__up().toFixed(3), y: __y(), x: Math.round(x.top - __sh().getBoundingClientRect().top) }; }
    a.finish(); mapboxgl.setNow(__T + 3000); gm().triggerRepaint(); await fr(4); mapboxgl.restoreNow(); const y1 = __y(); out.y1 = Math.round(y1);
    for (const t of [110, 220]) { out[t].map = +((y0 - out[t].y) / (y0 - y1)).toFixed(3); delete out[t].y; } return out;
  });
  ok("a tap on a bar: the card and the map move as one thing: after 110 and 220 ms both have done the same share of the way (+-5 %)", !s6.none && s6.y0 - s6.y1 > 60 && [110, 220].every((t) => Math.abs(s6[t].card - s6[t].map) <= 0.05), s6);
  ok("and the round X of the card comes up with it (it hung in the air)", !s6.none && s6[110].x === s6[220].x && s6[110].x > 0 && s6[110].x < 60, s6);
  const g0 = await pg.evaluate(() => { const n = __gh; __map.off("popupopen", __pf); __map.closePopup(); return n; }); await pg.waitForTimeout(500); const g1 = await pg.evaluate(() => __gh);
  ok("the closing copy of the card comes when it closes, not when it opens (each opened card had a second card that slid down beside it)", g0 === 0 && g1 === 1, { opened: g0, closed: g1 });
  // after ÖL!: my pin in view = the map stands still
  await page.evaluate(() => { window.__cam = []; const g = gm(); ["jumpTo", "easeTo", "flyTo"].forEach((k) => { const f = g[k]; g[k] = function (o) { __cam.push([k, o && o.duration]); return f.apply(this, arguments); }; }); });
  const beer = async (ll) => { await page.evaluate(() => { PN.s.cooldownUntil = 0; try { localStorage.removeItem("olnu.night"); } catch (e) {} }); await view(page, ll, 15.3); const n = srv.calls.length; await page.evaluate(() => { __cam.length = 0; window.__c0 = __map.getCenter(); document.getElementById("btn-beer").click(); });
    for (let i = 0; i < 60 && srv.calls.length === n; i++) await page.waitForTimeout(100); await page.waitForTimeout(1600);
    return { posted: srv.calls.length - n, ...(await page.evaluate((p) => ({ cam: __cam.slice(), m: Math.round(__map.distance(__c0, __map.getCenter())), me: Math.round(__map.distance(__map.getCenter(), p)) }), PIT)) }; };
  const b1 = await beer([PIT[0] + 0.0012, PIT[1] + 0.0006]);
  ok("after ÖL! with my pin in view: the map does not move at all (was a jump)", b1.posted === 1 && b1.m === 0, b1);
  await ctx.close();
  // far from my place: a flight, not a jump
  const o2 = await open(b, { checkin: 1 });
  await o2.page.evaluate(() => { window.__cam = []; const g = gm(); ["jumpTo", "easeTo", "flyTo"].forEach((k) => { const f = g[k]; g[k] = function (o) { __cam.push([k, o && o.duration]); return f.apply(this, arguments); }; }); });
  await view(o2.page, N(1.6), 15.3); await o2.page.evaluate(() => { __cam.length = 0; document.getElementById("btn-beer").click(); });
  for (let i = 0; i < 60 && !o2.srv.calls.length; i++) await o2.page.waitForTimeout(100); await o2.page.waitForTimeout(2000);
  const b2 = await o2.page.evaluate((p) => ({ cam: __cam.slice(), me: Math.round(__map.distance(__map.getCenter(), p)) }), PIT);
  ok("after ÖL! with my pin out of view: a flight to it (was a jump)", b2.cam.length === 1 && b2.cam[0][0] === "flyTo" && b2.cam[0][1] >= 350 && b2.me < 5, b2);
  ok("cam: no page error", errs.length === 0 && o2.errs.length === 0, errs.concat(o2.errs));
  await o2.ctx.close();
  const o3 = await open(b, { reduced: true });
  const r3 = await fly(o3.page, "PN.flyTo(a[0], a[1], 15, null)", N(0.6));
  ok("'reduce motion' on the phone: no flight for 600 m, one jump in the dark (was a 1.2 s zoom flight)", r3.places === 1 && r3.dip > 0.5 && !r3.left && Math.abs(r3.km - 0.6) < 0.02, r3);
  const r4 = await fly(o3.page, "__map.flyTo(a, 15); __map.setView([60.15, 15.19], 15, { animate: false })", N(2), 1500);
  ok("a newer camera move wins over a dip that waits", r4.places <= 2 && r4.km < 0.7, r4);
  await o3.ctx.close();
}

async function partPins(b) {
  const { ctx, page, errs } = await open(b, { z: 14.6 });
  const r = await page.evaluate(() => new Promise((res) => {
    const g = gm(), t0 = performance.now(), rows = []; g.easeTo({ zoom: g.getZoom() + 0.35, duration: 1600, easing: (x) => x });
    const ms = Object.values(__map._dom).filter((o) => o._mounted && o._icon && o.options.interactive !== false);
    const dist = () => ms.filter((o) => o._mounted && o._map).map((o) => { const w = g.project([o._latlng.lng, o._latlng.lat]), m = /translate3d\((-?[\d.]+)px, ?(-?[\d.]+)px/.exec(o._icon.style.transform); return m ? Math.max(Math.abs(w.x - m[1]), Math.abs(w.y - m[2])) : 0; });
    const each = () => rows.push(Math.max(...dist())); g.on("move", each);   // after mbx.js has placed the pins of this frame
    (function f() { if (performance.now() - t0 < 1600 || g.isMoving()) return requestAnimationFrame(f);
      g.off("move", each); requestAnimationFrame(() => requestAnimationFrame(() => { const px = ms.filter((o) => o._mounted && o._map).map((o) => /translate3d\((-?[\d.]+)px, ?(-?[\d.]+)px/.exec(o._icon.style.transform)).filter(Boolean).flatMap((m) => [+m[1], +m[2]]), d = devicePixelRatio;
        res({ n: ms.length, frames: rows.length, worst: +Math.max(...rows).toFixed(3), mean: +(rows.reduce((a, x) => a + x, 0) / rows.length).toFixed(3), sharp: px.every((v) => Math.abs(v * d - Math.round(v * d)) < 1e-3), rest: +Math.max(...dist()).toFixed(3) }); })); })();
  }));
  ok("the faces move with the map: never more than 1/16 px beside their place in a slow zoom (was up to half a px)", r.n >= 8 && r.frames >= 4 && r.worst <= 0.07, r);
  ok("at rest each face stands on a whole screen pixel (sharp), at most half a screen pixel from its place", r.sharp && r.rest <= 0.35, r);   // half a screen pixel is 0.25 px; the last tiny step of the map can add 0.02 (rounding to whole CSS px, the fault, gives up to 0.5)
  ok("pins: no page error", errs.length === 0, errs);
  await ctx.close();
}

async function partTap(b) {
  const probe = (page) => page.evaluate(() => {
    const cv = document.querySelector(".mapboxgl-canvas"), out = {};
    const t = (x, y) => new Touch({ identifier: 1, target: cv, clientX: x, clientY: y }), ev = (n, x, y) => { const e = new TouchEvent(n, { bubbles: true, cancelable: true, touches: n === "touchend" ? [] : [t(x, y)], targetTouches: n === "touchend" ? [] : [t(x, y)], changedTouches: [t(x, y)] }); cv.dispatchEvent(e); return e.defaultPrevented; };
    ev("touchstart", 180, 420); out.px3 = ev("touchmove", 183, 420); out.px6 = ev("touchmove", 186, 420); ev("touchend", 186, 420);
    ev("touchstart", 180, 420); out.px20 = ev("touchmove", 200, 420); ev("touchend", 200, 420); return out;
  });
  const o = await open(b, { ua: IOS27, z: 15 }), p = o.page, cdp = await o.ctx.newCDPSession(p);
  const a = await probe(p); await view(p, PIT, 15);
  ok("iOS 27: the map library does not cancel the small moves of a tap (3 and 6 px), and it does take a pan (20 px)", a.px3 === false && a.px6 === false && a.px20 === true, a);
  const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  // a real finger on a face
  const pin = await p.evaluate(() => { const r = [...document.querySelectorAll(".leaflet-marker-icon.leaflet-interactive")].map((e) => { const c = e.firstElementChild || e, q = c.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2, w: q.width, e }; }).filter((q) => q.w > 10 && q.x > 60 && q.x < 300 && q.y > 200 && q.y < 560).filter((q) => q.e.contains(document.elementFromPoint(q.x, q.y)));
    window.__clicks = 0; window.__mapClicks = 0; r.forEach((q) => q.e.addEventListener("click", () => __clicks++)); __map.on("click", () => __mapClicks++); window.__c0 = __map.getCenter(); return r[0] ? { x: r[0].x, y: r[0].y, n: r.length } : null; });
  const px = () => p.evaluate(() => { const q = __map.latLngToContainerPoint(__c0), s = __map.getSize(); return Math.round(Math.hypot(q.x - s.x / 2, q.y - s.y / 2)); });
  if (!pin) ok("a face to tap", false, pin); else {
    await touch("touchStart", [[pin.x, pin.y]]); await touch("touchMove", [[pin.x + 3, pin.y + 1]]); await touch("touchMove", [[pin.x + 5, pin.y + 3]]); await p.waitForTimeout(120); const mv = await px(); await touch("touchEnd", []); await p.waitForTimeout(500);
    const q = await p.evaluate(() => ({ clicks: __clicks })); q.moved = mv;
    ok("iOS 27: a finger that wobbles 6 px on a face = one tap, and the map under it stands still", q.clicks === 1 && q.moved === 0, q);
    await p.evaluate(() => { __map.closePopup(); const s = document.getElementById("sheet-close"); if (s && !document.getElementById("sheet").hidden) s.click(); }); await p.waitForTimeout(700); await view(p, PIT, 15); await p.evaluate(() => { __clicks = 0; __c0 = __map.getCenter(); });
    await touch("touchStart", [[pin.x, pin.y]]); for (const d of [4, 9, 14, 20]) { await touch("touchMove", [[pin.x + d, pin.y]]); await p.waitForTimeout(30); } await p.waitForTimeout(150); const during = await px(); await touch("touchEnd", []); await p.waitForTimeout(600);
    const w = await p.evaluate(() => ({ clicks: __clicks })); w.moved = during;
    ok("iOS 27: a 20 px move is a pan: the map follows the whole way, no tap", w.clicks === 0 && w.moved >= 18 && w.moved <= 22, w);
  }
  await view(p, PIT, 15); const z0 = await p.evaluate(() => __map.getZoom());
  await touch("touchStart", [[150, 400]]); await touch("touchMove", [[152, 400]]); await touch("touchStart", [[152, 400], [240, 460]]); for (let i = 1; i <= 8; i++) { await touch("touchMove", [[152 - i * 6, 400 - i * 4], [240 + i * 6, 460 + i * 4]]); await p.waitForTimeout(20); } await touch("touchEnd", []); await p.waitForTimeout(500);
  const z1 = await p.evaluate(() => __map.getZoom()); ok("iOS 27: a pinch still zooms", z1 - z0 > 0.4, { z0, z1 });
  ok("tap: no page error", o.errs.length === 0, o.errs); await o.ctx.close();
  const q = await open(b), s = await probe(q.page), g = await q.page.evaluate(() => !!MBX.stats.tapGuard);   // iOS 26 and the Home Screen app: tests/unit/motion-pins.test.mjs
  ok("Android: nothing changes (the library sees each move, as before)", s.px3 === true && s.px20 === true && !g, { s, g }); await q.ctx.close();
}

// two fingers, the first one ON a bubble (that is where a person zooms in). Old code: the bubble stays shut until the fingers let go.
async function partPinch(b) {
  const o = await open(b, { z: 13.2 }), p = o.page, cdp = await o.ctx.newCDPSession(p), touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  // the largest bubble with room for the second finger: 60 to 260 px away, on the map the whole way (not on a button, a chip or the dock)
  const at = await p.evaluate(() => { const c = [], free = (x, y) => { const e = document.elementFromPoint(x, y); return !!(e && e.closest(".mapboxgl-canvas-container") && !e.closest(".leaflet-popup")); };
    window.__cam = []; const g = gm(); ["easeTo", "flyTo", "jumpTo"].forEach((k) => { const f = g[k]; g[k] = function (a) { __cam.push(k + " " + (a && a.zoom != null ? "z " + (a.zoom + 1).toFixed(2) : "") + " " + ((new Error().stack || "").split("\n")[2] || "").replace(/.*\/js\//, "").trim()); return f.apply(this, arguments); }; });
    __map.eachLayer((l) => { if (!l.getChildCount || !l._group || !l._mounted) return; const r = [...l._icon.querySelectorAll("*")].map((e) => e.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0]; if (!r) return; const x = r.left + r.width / 2, y = r.top + r.height / 2;
      for (let a = 0; a < 16; a++) { const dx = Math.cos(a * Math.PI / 8), dy = Math.sin(a * Math.PI / 8); let good = free(x, y); for (let d = 60; good && d <= 260; d += 20) good = free(x + dx * d, y + dy * d); if (good) { c.push({ l, n: l.getChildCount(), x, y, dx, dy }); break; } } });
    c.sort((a, b) => b.n - a.n); const f = c[0]; if (!f) return null; window.__g = f.l._group; window.__bub = f.l._icon; window.__n = () => ({ faces: Object.keys(__g._shown).length, bubbles: Object.keys(__g._clusters).length, z: +__map.getZoom().toFixed(2) }); return { n: f.n, x: f.x, y: f.y, dx: f.dx, dy: f.dy }; });
  if (!at) { ok("a bubble to pinch", false, at); return o.ctx.close(); }
  const n = () => p.evaluate(() => __n()), far = (d) => [[at.x, at.y], [at.x + at.dx * d, at.y + at.dy * d]], a = await n(), seen = [], rest = () => p.waitForFunction(() => !gm().isMoving() && !document.querySelector(".mbx-out,.mbx-join"), null, { timeout: 5000 }).catch(() => {});
  await touch("touchStart", [far(60)[0]]); await touch("touchStart", far(60)); const on = await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return !!(e && __bub.contains(e)); }, [at.x, at.y]);
  for (let d = 80; d <= 260; d += 15) { await touch("touchMove", far(d)); await p.waitForTimeout(60); seen.push(await n()); }
  const last = seen[seen.length - 1], first = seen.find((q) => q.faces > a.faces), late = first && seen.slice(seen.indexOf(first) + 1), gone = await p.evaluate(() => ({ inPage: __bub.isConnected, hidden: __bub.style.visibility }));
  ok("two fingers on a bubble: faces come out while the fingers still move (was: when they let go)", on && !!first, { on, n: at.n, a, seen });
  ok("and the map follows the fingers to the last move, also after the bubble under the finger is gone", !!late && late.length > 2 && late.every((q, i) => !i || q.z > late[i - 1].z) && last.z - a.z > 1.5, { last, gone });
  await touch("touchEnd", []); await p.waitForTimeout(600); await rest(); const e = await p.evaluate(() => ({ ...__n(), old: __bub.isConnected, left: document.querySelectorAll(".mbx-out,.mbx-join").length }));
  ok("fingers up: the same faces stay, nothing of the old bubble is left in the page", e.faces >= last.faces && !e.old && e.left === 0, e);
  ok("and the map does not twitch back (mapbox-gl takes back the last step of a pinch)", e.z >= last.z - 0.02, { last, e });
  const out = []; await p.evaluate(() => { __cam.length = 0; }); await touch("touchStart", [far(260)[0]]); await touch("touchStart", far(260)); for (let d = 245; d >= 60; d -= 15) { await touch("touchMove", far(d)); await p.waitForTimeout(60); out.push(await p.evaluate(() => ({ ...__n(), go: document.querySelectorAll(".mbx-join").length }))); }
  const back = out[out.length - 1]; await touch("touchEnd", []); await p.waitForTimeout(600); await rest(); const end = await p.evaluate(() => ({ ...__n(), left: document.querySelectorAll(".mbx-out,.mbx-join").length, cam: __cam.slice(0, 6) }));
  ok("fingers together: the faces go into the bubbles while the fingers still move, and no copy stays", back.faces < e.faces && back.bubbles >= 1 && out.some((q) => q.go > 0) && end.left === 0, { at, e, back, end, go: out.map((q) => q.go) });
  ok("and the map stays where the fingers left it", end.z <= back.z + 0.02 && end.z > back.z - 0.6, { back, end });
  ok("pinch: no page error", o.errs.length === 0, o.errs); await o.ctx.close();
}

async function partPress(b) {
  // every frame after the tap: what moves on the button and on the box round it, how many bubble things there are
  const tap = (page, ms) => page.evaluate((ms) => new Promise((res) => {
    const b = document.getElementById("btn-beer"), w = b.parentNode, o = document.getElementById("btn-other"), out = { cv: 0, foam: 0, btn: [], box: 0, other: 0, wide: 0 }, t0 = performance.now(), ow = o.getBoundingClientRect().left, pd = (n) => b.dispatchEvent(new PointerEvent(n, { bubbles: true, pointerId: 1 }));
    pd("pointerdown"); setTimeout(() => { void getComputedStyle(b).scale; b.getAnimations().forEach((a) => a.finish()); const c = getComputedStyle(b); out.down = c.scale + " / " + c.translate; out.ring = Math.round(w.querySelector(".cd-svg").getBoundingClientRect().top); pd("pointerup"); b.click();
      (function f() { out.cv = Math.max(out.cv, document.querySelectorAll(".jc-cv").length); out.foam = Math.max(out.foam, document.querySelectorAll(".pn-foam").length);
        b.getAnimations().forEach((a) => { if (a.animationName && out.btn.indexOf(a.animationName) < 0) out.btn.push(a.animationName); }); out.box = Math.max(out.box, w.getAnimations().length); out.other = Math.max(out.other, Math.abs(o.getBoundingClientRect().left - ow));
        if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(out); })(); }, 130);
  }), ms);
  const o = await open(b, { checkin: 1 }), p = o.page;
  const a = await tap(p, 900);
  ok("ÖL!: the finger sinks the button 3 px to .92 (one clear press, 8 %)", a.down === "0.92 / 0px 3px", a);
  ok("ÖL!: one canvas of bubbles, no DOM foam, ONE squash on the button, the box round it and Annat stand still", a.cv === 1 && a.foam === 0 && a.btn.join() === "jcPop" && a.box === 0 && a.other < 0.5, a);
  await p.waitForFunction(() => document.getElementById("btn-beer").classList.contains("undo"), null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(2700);   // the Ångra state takes no tap in its first 2.5 s (lane messages)
  const u = await tap(p, 700); await p.waitForTimeout(400);
  ok("Ångra: no foam, no canvas (regret is no party)", o.srv.calls.indexOf("undo") > 0 && u.cv === 0 && u.foam === 0 && u.btn.indexOf("jcPop") < 0, { u, calls: o.srv.calls });
  const pr = await p.evaluate(async () => { const fr = (n) => new Promise((r) => { (function f() { n-- > 0 ? requestAnimationFrame(f) : r(); })(); }), one = async (e) => { e.classList.add("pn-press"); e.getAnimations().forEach((a) => a.finish()); await fr(2); const c = getComputedStyle(e), q = { s: +new DOMMatrix(c.transform).a.toFixed(3), ring: c.outlineWidth + " " + c.outlineColor }; e.classList.remove("pn-press"); await fr(2); return q; };
    const row = document.createElement("button"); row.className = "btn btn-block"; row.textContent = "x"; document.body.appendChild(row); const nb = document.createElement("button"); nb.className = "btn"; nb.textContent = "x"; document.body.appendChild(nb);
    const out = { rail: await one(document.querySelector(".pn-rail")), locate: await one(document.getElementById("btn-locate")), row: await one(row), btn: await one(nb), sel: getComputedStyle(nb).userSelect || getComputedStyle(nb).webkitUserSelect }; row.remove(); nb.remove(); return out; });
  ok("three presses: a round map button grows to 1.08 with an 8 px ring, a normal one .96, a wide one .985; no text selection", pr.rail.s === 1.08 && pr.locate.s === 1.08 && /^8px rgba\(245, 166, 35, 0\.28/.test(pr.rail.ring) && pr.row.s === 0.985 && pr.btn.s === 0.96 && pr.sel === "none", pr);
  const pop = await p.evaluate(() => { const d = document.createElement("div"); d.className = "pn-p pn-pop"; document.body.appendChild(d); const a = d.getAnimations()[0], k = a ? a.effect.getKeyframes() : [], t = ["--e-spring", "--e-pop"].map((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim()); d.remove(); return { n: a && a.animationName, top: Math.max(...k.map((x) => +x.scale || 0)), t, lin: k.some((x) => /linear\(/.test(x.easing)) }; });
  ok("pins: the pop (106 %) is in keyframes, no curve with linear() or past 1", pop.n === "pnPop" && pop.top === 1.06 && !pop.lin && pop.t.every((x) => x === "cubic-bezier(.16,1,.3,1)"), pop);
  ok("press: no page error", o.errs.length === 0, o.errs); await o.ctx.close();
  const s = await open(b, { checkin: 1, store: 1 }), q = await tap(s.page, 900); await s.page.waitForTimeout(600);
  ok("store build: the button sinks and comes back; no foam, no canvas, no squash", s.srv.calls.length === 1 && q.cv === 0 && q.foam === 0 && q.btn.indexOf("jcPop") < 0 && /^0\.92/.test(q.down), { q, calls: s.srv.calls }); await s.ctx.close();
}

(async () => {
  const b = await chromium.launch(launchOpts());
  const all = { cam: partCam, pins: partPins, press: partPress, pinch: partPinch, tap: partTap };
  for (const n of PARTS) if (all[n]) { const t = Date.now(); try { await all[n](b); } catch (e) { ok(n + " ran", false, String(e && e.stack).slice(0, 500)); } console.log("  (" + n + " " + Math.round((Date.now() - t) / 1000) + " s)"); }
  await b.close();
  console.log("SUMMARY pass " + pass + " fail " + fail); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
