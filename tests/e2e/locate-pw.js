// locate-pw.js — lane locate (1 Jan 2027, research T9-maps): the locate button and the truth about my place on the map.
// A fake GPS (found, refused, never, rough, wobbling, walking) and a fake compass (Android, iPhone), stub Mapbox style, real mapbox-gl.
// Usage: node locate-pw.js <port> [part regex] [webkit]   env SHOTS=<dir>: pictures · PICS=1: also the before / after pictures of a failed GPS · LOOK=mb-night · MAPBOX_TEST_TOKEN: the real map (pictures in CI)
const { H, launchOpts, TOKEN } = require("./map3-lib.js"); const { chromium, webkit } = require("playwright"); const fs = require("fs");
const PORT = process.argv[2], ONLY = new RegExp(process.argv[3] || "."), SHOTS = process.env.SHOTS || (TOKEN ? require("./env.js").OUT + "ui1-shots/" : ""), LOOK = process.env.LOOK || "mb-dusk";
let pass = 0, fail = 0; const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x === undefined || c ? "" : " " + JSON.stringify(x).slice(0, 900))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const LAND = { "mb-dusk": "#443f66", "mb-night": "#2e3750" };
const ME = [60.1478, 15.1862], M = 1 / 111320, MIN = 60e3;   // a street south of the square: no bar icon under me

// how many are out (the number of a county / kommun on the map)
const ZC = { v: 1, at: new Date(Date.now()).toISOString(), k: 3, total: 214, some: true,
  kommun: [{ c: "0180", n: 96 }, { c: "2061" }, { c: "2080", n: 12 }, { c: "2081", n: 9 }, { c: "2085", n: 25, bar: "n3472634175" }, { c: "1480", n: 31 }, { c: "1280", n: 22 }, { c: "0380", n: 14 }, { c: "2480", n: 5 }],
  lan: [{ c: "01", n: 96, top: "0180" }, { c: "14", n: 31, top: "1480" }, { c: "20", n: 46, top: "2085" }, { c: "12", n: 22, top: "1280" }, { c: "03", n: 14, top: "0380" }, { c: "24", n: 5, top: "2480" }] };
const PIN = (id, ll, n, f, min) => { const t = new Date(Date.now() - (min || 40) * MIN).toISOString(); return { id, lat: ll[0], lng: ll[1], beer_count: n, precise: true, created_at: t, updated_at: t, is_mine: false, friend_name: f, skal_count: 0, i_skaled: false, shot_count: 0 }; };
// the fake phone: __geo.mode = ok | never | deny | fail; __geo.to(lat, lng, acc) = a new reading for every watch
function phone(o) {
  const g = window.__geo = { mode: o.mode || "ok", pos: null, w: {}, n: 0, asks: 0, log: [],
    fix(la, ln, acc) { return { coords: { latitude: la, longitude: ln, accuracy: acc, altitude: null, heading: null, speed: null }, timestamp: Date.now() }; },
    to(la, ln, acc) { g.pos = g.fix(la, ln, acc == null ? 12 : acc); if (g.mode === "ok") Object.values(g.w).forEach((f) => f.ok(g.pos)); },
    watches() { return Object.keys(g.w).length; } };
  if (o.at) g.pos = g.fix(o.at[0], o.at[1], o.at[2] == null ? 12 : o.at[2]);
  const late = (err, opt, still) => { if (opt && opt.timeout && isFinite(opt.timeout)) setTimeout(() => { if (g.mode === "never" && (!still || still())) err && err({ code: 3 }); }, opt.timeout); };   // no answer: the browser says "time-out", as a phone does
  const ans = (ok, err, t) => setTimeout(() => {
    if (g.mode === "ok" && g.pos) { const p = g.fix(g.pos.coords.latitude, g.pos.coords.longitude, g.pos.coords.accuracy); ok && ok(p); }
    else if (g.mode === "deny") err && err({ code: 1 }); else if (g.mode === "fail") err && err({ code: 3 });
  }, t);
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: {
    getCurrentPosition(ok, err, opt) { g.asks++; ans(ok, err, 30); late(err, opt); },
    watchPosition(ok, err, opt) { const id = ++g.n; g.w[id] = { ok, err }; ans((p) => { if (g.w[id]) ok(p); }, err, 60); late(err, opt, () => !!g.w[id]); return id; },
    clearWatch(id) { delete g.w[id]; } } });
  try { const q = navigator.permissions.query.bind(navigator.permissions); navigator.permissions.query = (d) => d && d.name === "geolocation" ? Promise.resolve({ state: o.perm || "granted", onchange: null }) : q(d); } catch (e) {}
  try { Object.defineProperty(ScreenOrientation.prototype, "angle", { configurable: true, get: () => 0 }); } catch (e) {}   // upright (WebKit without a screen says 90)
  const DO = window.DeviceOrientationEvent || function () {}; window.__comp = { asks: 0, on: null };
  if (o.ios) { DO.requestPermission = () => { __comp.asks++; return Promise.resolve(o.iosAnswer || "granted"); }; window.DeviceOrientationEvent = DO; }
  else try { delete DO.requestPermission; } catch (e) {}
  // a compass that points to h degrees, 20 times a second (none = no compass)
  __comp.point = (h, acc) => { clearInterval(__comp.on); if (h == null) return; __comp.on = setInterval(() => {
    const e = new Event(o.ios ? "deviceorientation" : "deviceorientationabsolute");
    if (o.ios) { e.webkitCompassHeading = h; e.webkitCompassAccuracy = acc == null ? 12 : acc; } else { e.absolute = true; e.alpha = (360 - h) % 360; e.beta = 20; e.gamma = 0; }
    window.dispatchEvent(e); }, 50); };
  if (!o.noCompass) __comp.point(40);
  if (o.lastMin != null && !sessionStorage.getItem("lm")) { sessionStorage.setItem("lm", "1"); localStorage.setItem("olnu.lastFix", JSON.stringify({ lat: o.lastAt[0], lng: o.lastAt[1], acc: 20, at: Date.now() - o.lastMin * 60e3 })); }   // my last place, on the clock of the page
  if (o.ls && !sessionStorage.getItem("lc")) { sessionStorage.setItem("lc", "1"); for (const k in o.ls) localStorage.setItem(k, o.ls[k]); }
  if (!o.tip) localStorage.setItem("olnu.locTip", "1");
}
async function open(b, o = {}) {
  const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { checkin: false, lang: o.en ? "en" : "sv", reduced: !!o.reduced, ua: o.ios ? "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1" : undefined });
  await page.addInitScript(phone, o);
  await page.addInitScript((look) => localStorage.setItem("olnu.mapStyle", look), LOOK);
  if (o.face !== false) await page.route(/rest\/v1\/rpc\/my_avatar\b/, (r) => J(r, { v: 1, spec: { v: 1, sk: 2, fs: 1, ey: 1, br: 1, mt: 0, hr: 2, hc: 1, fh: 1, hw: 0, gl: 0, up: 0, uc: 0, bg: 1 }, seed: "5e3a91c2", facts: { r: 8, m: [] } }));
  if (!o.people) await page.route(/rest\/v1\/rpc\/(live_beers|live_others|live_checkins|heat_points)/, (r) => J(r, []));
  if (o.beers) await page.route(/rest\/v1\/rpc\/live_beers/, (r) => J(r, o.beers));
  if (o.noci) await page.route(/rest\/v1\/rpc\/live_checkins/, (r) => J(r, []));   // the test data has me checked in at Pitchers for 90 min
  await page.route(/rest\/v1\/rpc\/zone_counts/, (r) => J(r, ZC));
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN || "pk.mapstubmapstubmapstubmapstub.stub" }));
  if (!TOKEN) await page.route(/^https:\/\/(api|events)\.mapbox\.com\//, (r) => /\/styles\/v1\//.test(r.request().url()) ? J(r, { version: 8, name: "stub", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": LAND[LOOK] } }] })
    : /building_gen/.test(r.request().url()) ? r.abort() : r.fulfill({ status: 204, body: "" }));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
    const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    try { const x = await fetch("http://127.0.0.1:" + PORT + p + u.search); await r.fulfill({ status: x.status, body: Buffer.from(await x.arrayBuffer()), headers: { "content-type": x.headers.get("content-type") || "text/html" } }); } catch (e) { r.abort().catch(() => {}); }
  });
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message.slice(0, 200)); });
  await page.goto("https://tunela.github.io/Beer-map/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => window.GLBARS && GLBARS.on() && window.PN && PN.s && PN.s.firstLoadDone !== false, null, { timeout: 45000 }).catch(() => console.log("GL not on"));
  await page.waitForTimeout(o.settle || 3000);
  return { ctx, page, errs };
}
const S = (page) => page.evaluate(() => {
  const b = document.getElementById("btn-locate"), c = __map.getCenter(), me = GLBARS._me(), q = (s) => [...document.querySelectorAll(s)].map((e) => e.textContent);
  const t = [...document.querySelectorAll("#toasts .toast")].map((e) => e.textContent), cs = getComputedStyle(b);
  return { s: b.getAttribute("data-lc"), pressed: b.getAttribute("aria-pressed"), busy: b.getAttribute("aria-busy"), label: b.getAttribute("aria-label"), bg: cs.backgroundColor, w: b.offsetWidth, h: b.offsetHeight,
    z: +__map.getZoom().toFixed(2), c: [+c.lat.toFixed(6), +c.lng.toFixed(6)], me: me.ll, img: me.img, dot: document.querySelectorAll(".me-dot").length, old: q(".lc-old"), rough: q(".lc-rough"), cone: document.querySelectorAll(".lc-cone").length,
    toast: t, watches: __geo.watches(), moving: document.documentElement.classList.contains("map-moving") };
});
const view = async (page, ll, z) => { await page.evaluate(([l, q]) => __map.setView(l, q, { animate: false }), [ll, z]); await page.waitForTimeout(500); };
const tap = (page) => page.evaluate(() => { const b = document.getElementById("btn-locate"); document.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); b.click(); });
const still = (page) => page.waitForFunction(() => !document.documentElement.classList.contains("map-moving"), null, { timeout: 8000 }).catch(() => {});
const until = (page, s, ms) => page.waitForFunction((x) => document.getElementById("btn-locate").getAttribute("data-lc") === x, s, { timeout: ms || 6000 }).then(() => true, () => false);
const m = (a, b) => Math.hypot((a[0] - b[0]) / M, (a[1] - b[1]) / M * Math.cos(a[0] * Math.PI / 180));
const shot = async (p, n, clip) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: SHOTS + "/" + n + ".png", clip }); };
const btnClip = async (p) => { const r = await p.evaluate(() => { const q = document.getElementById("btn-locate").getBoundingClientRect(); return { x: q.x, y: q.y }; }); return { x: r.x - 190, y: r.y - 70, width: 246, height: 150 }; };
const north = (ll, metres) => [ll[0] + metres * M, ll[1]];

(async () => {
  const b = process.argv[4] === "webkit" ? await webkit.launch() : await chromium.launch(launchOpts());   // webkit = the iPhone engine
  if (ONLY.test("walk")) {   // found → follows a person who walks → a drag ends it; direction; the watch is never left on
    const { ctx, page, errs } = await open(b, { at: ME });
    await view(page, north(ME, 60), 18); let s = await S(page);
    ok(s.s === "free" && s.label === "Visa var jag är" && s.w === 44 && s.h === 44 && s.watches === 0, "free: today's target, 44 px, no GPS watch", s);
    await shot(page, "state-1-free", await btnClip(page));
    await page.evaluate(() => { __geo.mode = "never"; }); await tap(page); await page.waitForTimeout(250); s = await S(page);
    ok(s.s === "seek" && s.busy === "true" && s.label === "Letar efter dig. Tryck för att sluta.", "a tap: the ring turns, aria-busy", s);
    await shot(page, "state-2-seek", await btnClip(page));
    await page.evaluate((p) => { __geo.mode = "ok"; __geo.to(p[0], p[1]); }, ME); await until(page, "follow"); await page.waitForTimeout(900); await still(page); s = await S(page);
    ok(s.z === 18 && m(s.c, ME) < 3, "a tap at zoom 18 stays at zoom 18 (old: 14), I am in the middle", s);
    ok(s.s === "follow" && s.pressed === "true" && s.bg === "rgb(74, 163, 255)" && s.watches === 1 && !!s.me, "follow: blue, aria-pressed, one watch", s);
    await page.waitForFunction(() => /för riktning/.test(document.getElementById("btn-locate").title), null, { timeout: 4000 }).catch(() => {}); const lb = await page.evaluate(() => document.getElementById("btn-locate").title);   // polish2: the direction is offered when the compass has answered one time
    ok(lb === "Kartan följer dig. Tryck för riktning.", "follow: the label says what the next tap does", lb);
    await shot(page, "state-3-follow", await btnClip(page));
    // a walk: 3 m a step. The map stands still until I am 30 % of the screen width from the middle, then it comes along
    let p = ME, jumps = 0, maxOff = 0, c0 = s.c;
    for (let i = 0; i < 26; i++) { p = north(p, 3); await page.evaluate((q) => __geo.to(q[0], q[1], 8), p); await page.waitForTimeout(130);
      const t = await S(page); if (m(t.c, c0) > 5) { jumps++; await still(page); c0 = (await S(page)).c; } maxOff = Math.max(maxOff, m(t.c, p)); }
    await still(page); s = await S(page);
    ok(jumps >= 1 && jumps <= 3, "78 m of walking: the map came along " + jumps + " times (not at each step)", jumps);
    ok(maxOff < 60 && m(s.me, p) < 12 && s.z === 18 && s.s === "follow", "my marker is at the walker, always in view", { s, p, maxOff });
    // zoom does not stop it
    await page.evaluate(() => __map.setZoom(16.5, { animate: false })); await page.waitForTimeout(400); s = await S(page);
    ok(s.s === "follow" && s.watches === 1, "a zoom does not stop the follow", s);
    // direction
    await tap(page); await page.waitForTimeout(700); s = await S(page);
    const cone = () => page.evaluate(() => { const e = document.querySelector(".lc-cone"); return e ? +(/rotate\(([-\d.]+)deg/.exec(e.style.transform) || [0, 999])[1] : null; });
    let a = await cone(); ok(s.s === "dir" && a != null && Math.abs(a - 40) < 6, "second tap: a cone points to 40° (the compass says 40°)", { s: s.s, a, screen: await page.evaluate(() => [screen.orientation && screen.orientation.angle, window.orientation]) });
    await shot(page, "state-4-dir", await btnClip(page)); await shot(page, "dir-full");
    await page.evaluate(() => __comp.point(350));
    for (let i = 0; i < 30; i++) { await page.waitForTimeout(200); a = await cone(); if (i >= 6 && Math.abs(((a - 350) % 360 + 540) % 360 - 180) < 8) break; }   // the cone turns softly: on a slow machine it takes longer
    ok(Math.abs(((a - 350) % 360 + 540) % 360 - 180) < 8 && a < 40 && a > -40, "the phone turns to 350°: the cone goes the short way round", a);
    await tap(page); await page.waitForTimeout(300); s = await S(page);
    ok(s.s === "free" && s.cone === 0 && s.watches === 0, "third tap: free, no cone, the GPS watch is off", s);
    // a finger drags the map
    await tap(page); await until(page, "follow"); await still(page); await page.mouse.move(195, 420); await page.mouse.down(); await page.mouse.move(150, 360, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(400); s = await S(page);
    ok(s.s === "free" && s.watches === 0, "a drag: free, the watch is off", s);
    await page.evaluate((q) => __geo.to(q[0], q[1], 8), north(p, 40)); await page.waitForTimeout(500); const c1 = (await S(page)).c;
    ok(m(c1, s.c) < 1, "after the drag the map stays where I put it", { c1, c: s.c });
    // somebody else in the app asks the GPS: my marker moves, the map does not
    const q2 = north(p, 90); await page.evaluate((q) => { __geo.to(q[0], q[1], 9); navigator.geolocation.getCurrentPosition(() => {}); }, q2); await page.waitForTimeout(900); s = await S(page);
    ok(m(s.me, q2) < 3 && m(s.c, c1) < 1, "a fix of another part of the app moves my marker, not the map", s);
    // a sheet, and the hidden app
    await tap(page); await until(page, "follow"); await page.evaluate(() => PN.openSheet("Test", (x) => { x.textContent = "x"; }, { now: true })); await page.waitForTimeout(700); s = await S(page);
    ok(s.s === "free" && s.watches === 0, "a sheet opens: free, the watch is off", s);
    await page.evaluate(() => PN.closeSheet()); await page.waitForTimeout(700); await tap(page); await until(page, "follow");
    const hide = (h) => page.evaluate((v) => { Object.defineProperty(document, "hidden", { configurable: true, get: () => v }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v ? "hidden" : "visible" }); document.dispatchEvent(new Event("visibilitychange")); }, h);
    await hide(true); const h1 = await S(page); await hide(false); await page.waitForTimeout(400); const h2 = await S(page);
    ok(h1.watches === 0 && h2.watches === 1 && h2.s === "follow", "the app is hidden: no GPS; back after a moment: it goes on", { h1: h1.watches, h2: h2.watches, s: h2.s });
    await page.evaluate(() => { LOCATE._st.woke = 0; LOCATE._st.rest.at = Date.now() - 10 * 60e3 - 1; LOCATE._beat(); }); s = await S(page);
    ok(s.s === "free" && s.watches === 0, "10 min without 30 m: it stops by itself (battery)", s);
    ok(errs.length === 0, "no page errors", errs); await ctx.close();
  }
  if (ONLY.test("wobble")) {   // a phone on a table: the readings jump 15 m around the truth
    const { ctx, page } = await open(b, { at: ME, noCompass: true }); await view(page, ME, 17); await tap(page); await until(page, "follow"); await page.waitForTimeout(900); await still(page);
    const c0 = (await S(page)).c, pos = []; let far = 0, r = 7;
    for (let i = 0; i < 30; i++) { r = (r * 16807) % 2147483647; const an = r % 628 / 100, d = 5 + r % 11, q = [ME[0] + d * M * Math.cos(an), ME[1] + d * M * Math.sin(an) / Math.cos(ME[0] * Math.PI / 180)];
      await page.evaluate((x) => __geo.to(x[0], x[1], 20), q); await page.waitForTimeout(110); const t = await S(page); pos.push(t.me.join()); far = Math.max(far, m(t.me, ME)); }
    const s = await S(page), steps = pos.filter((x, i) => i && x !== pos[i - 1]).length;
    ok(m(s.c, c0) < 1, "a wobbling GPS: the map does not move", { c: s.c, c0 }); ok(steps <= 8 && far < 14, "my marker is calm: " + steps + " small steps for 30 readings, never over " + Math.round(far) + " m off", { steps, far });
    await page.waitForTimeout(2600); await tap(page); await page.waitForTimeout(200); const s2 = await S(page);
    ok(s2.s === "free", "a phone without a compass: the second tap ends the follow (no empty direction state)", s2.s); await ctx.close();
  }
  if (ONLY.test("fail")) {   // the GPS gives no answer. Old code: a fix of 3 h ago was drawn as "Du", and nobody said that the search had failed
    for (const [name, ageMin] of [["12 min", 12], ["3 h", 180]]) {
      const { ctx, page } = await open(b, { at: ME, mode: "never", ls: { "olnu.lastFix": JSON.stringify({ lat: ME[0], lng: ME[1], acc: 20, at: new Date("2026-11-12T19:00:00Z").getTime() - ageMin * MIN }) } });
      await view(page, north(ME, 300), 15); await tap(page); await page.waitForTimeout(1500); await still(page); let s = await S(page);
      await page.evaluate(() => { if (window.LOCATE) LOCATE.RULES.TRY = 12e3; });
      if (ageMin === 12) {
        ok(!s.me && s.dot === 0 && /^För 1[2-5] min sen$/.test(s.old[0] || ""), "a place 12 min old: a grey dot that says so, no 'Du'", s);
        ok(m(s.c, ME) < 30 && s.z === 16, "the map goes there at once", s);
        await page.waitForTimeout(3200); s = await S(page); await shot(page, "gps-fail-12min");
        ok(s.toast.some((t) => /Hittar dig inte just nu\. Visar var du var för 1[2-5] min sen\./.test(t)), "after 4 s it says that it cannot find me, and what it shows", s.toast);
      } else {
        ok(!s.me && s.dot === 0 && !s.old.length, "a place 3 h old: no 'Du', no dot (old code: 'Du')", s);
        await page.waitForTimeout(11200); s = await S(page); await shot(page, "gps-fail-3h");
        ok(s.s === "free" && s.watches === 0 && s.toast.some((t) => /lång tid/.test(t)), "after 12 s: the error text, free, the watch is off", s);
      }
      await ctx.close();
    }
  }
  if (ONLY.test("deny")) {
    const { ctx, page } = await open(b, { at: ME, mode: "deny", perm: "prompt" }); await view(page, ME, 15); await tap(page); await page.waitForTimeout(700); const s = await S(page);
    ok(s.s === "off" && s.watches === 0 && s.label === "Platstjänster är avstängda. Tryck för hjälp.", "refused: the button is off (a line through it)", s);
    ok(s.toast.some((t) => /Plats är avstängd/.test(t) && /Chrome/.test(t)), "and the help for this phone shows", s.toast); await shot(page, "state-0-off", await btnClip(page)); await shot(page, "off-full");
    await page.evaluate((p) => { __geo.mode = "ok"; __geo.to(p[0], p[1]); }, ME); await tap(page); ok(await until(page, "follow"), "turned on in the settings: the next tap works (no reload)"); await ctx.close();
  }
  if (ONLY.test("rough")) {   // over 100 m: a circle with words, never a point
    const { ctx, page } = await open(b, { at: [ME[0], ME[1], 400] }); await view(page, north(ME, 200), 18); await page.evaluate(() => { if (window.LOCATE) LOCATE.RULES.TRY = 4500; }); await tap(page); await page.waitForTimeout(3600); await still(page); let s = await S(page);
    ok(!s.me && s.dot === 0 && s.rough[0] === "Ungefär här", "a reading of 400 m: a circle that says 'Ungefär här', no point", s);
    const r = await page.evaluate(() => { const g = BASEMAP.mapbox().getMapboxMap(), c = g.getSource("mbx-overlayPane"), f = c && (c._data.features || [])[0]; if (!f) return null; const q = f.geometry.coordinates[0].map((x) => g.project(x)), xs = q.map((p) => p.x), ys = q.map((p) => p.y); return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys), lw: f.properties.lw }; });
    ok(r && r.l >= 0 && r.r <= 390 && r.t >= 60 && r.b <= 760 && r.lw === 2, "the whole circle is in view and has an edge", r); await shot(page, "rough-full");
    ok(await page.evaluate(() => GLBARS.on() && document.querySelectorAll("svg.mbx-svg > *").length) === 0, "no ghost of the circle from the start picture (js/mbx.js kept the raster map's drawing on top)");
    ok(await until(page, "free", 5000) && (await S(page)).watches === 0, "no better reading: free, the watch is off");
    await page.evaluate((p) => __geo.to(p[0], p[1], 15), ME); await tap(page); await until(page, "follow"); await page.waitForTimeout(1000); await still(page); s = await S(page);
    ok(!!s.me && !s.rough.length && s.z >= 16, "then an exact reading: me, the circle words are gone", s); await ctx.close();
  }
  if (ONLY.test("iphone")) {   // the compass question: only at the second tap, and after a no never again
    for (const ans of ["granted", "denied"]) {
      const { ctx, page } = await open(b, { at: ME, ios: true, iosAnswer: ans, tip: ans === "granted" }); await view(page, ME, 17); await tap(page); await until(page, "follow"); await page.waitForTimeout(700); let s = await S(page);
      ok(await page.evaluate(() => __comp.asks) === 0, "iPhone: no compass question at the first tap");
      if (ans === "granted") ok(s.toast.filter((t) => /Tryck igen för riktning/.test(t)).length === 1, "the first time it says what a second tap does", s.toast);
      await tap(page); for (let i = 0; i < 20; i++) { await page.waitForTimeout(200); s = await S(page); if (i > 2 && (ans !== "granted" || s.cone === 1)) break; } const n = await page.evaluate(() => __comp.asks);
      if (ans === "granted") { ok(n === 1 && s.s === "dir" && s.cone === 1, "iPhone says yes: the cone", { n, s: s.s, cone: s.cone }); await tap(page); await tap(page); await until(page, "follow"); await tap(page); await page.waitForTimeout(400); ok(await page.evaluate(() => __comp.asks) === 1, "one question, not one per round"); }
      else { ok(n === 1 && s.s === "follow" && !s.toast.some((t) => /Riktning|kompass/i.test(t)), "iPhone says no: the map still follows me, and no text about a direction (locate-a)", s);
        await tap(page); await page.waitForTimeout(300); s = await S(page); ok(s.s === "free", "then the next tap ends the follow", s.s); await tap(page); await until(page, "follow"); await tap(page); await page.waitForTimeout(300); ok(await page.evaluate(() => __comp.asks) === 1 && (await S(page)).s === "free", "it never asks again"); }
      await ctx.close();
    }
  }
  if (ONLY.test("zoom")) {   // a number that shows at one zoom shows at the next zoom too; names in Swedish; the heat counts people
    const { ctx, page, errs } = await open(b, { at: ME, people: true }); const tag = (await page.evaluate(() => !!window.LOCATE)) ? "after" : "before", LUD = [60.15, 15.19];
    const idle = (ms) => page.evaluate((t) => new Promise((res) => { const g = BASEMAP.mapbox().getMapboxMap(); let d = false; const f = () => { if (!d) { d = true; res(); } }; g.once("idle", f); g.triggerRepaint(); setTimeout(f, t); }), ms || 9000);
    await view(page, [61.5, 15.5], 5); await page.waitForFunction(() => window.ZONES && ZONES._counts() && ZONES._geo().l && ZONES._geo().k, null, { timeout: 45000 }).catch(() => console.log("no zones")); await idle(); await page.waitForTimeout(1500);
    for (const [n, ll, z] of [["10-names-z4.6", [61, 15], 4.6], ["11-zoom-5.2", [61.5, 15.5], 5.21], ["12-zoom-8", [60.3, 15.3], 8], ["13-zoom-9.5", LUD, 9.5], ["14-zoom-10.3", LUD, 10.3], ["15-zoom-10.3-stockholm", [59.33, 18.06], 10.3], ["16-zoom-11", LUD, 11]]) {
      await view(page, ll, z); await idle(); await page.waitForTimeout(900);
      if (z === 10.3) { const q = await page.evaluate(() => { const g = BASEMAP.mapbox().getMapboxMap(); return { chip: g.queryRenderedFeatures({ layers: ["olnu-zk-lbl"].filter((l) => g.getLayer(l)) }).map((f) => f.properties.k), pins: [...document.querySelectorAll(".pn-cl,.pn-p")].filter((e) => e.getBoundingClientRect().width).length }; });
        ok(q.chip.includes(ll === LUD ? "2085" : "0180") && q.pins === 0, "zoom 10.3 " + (ll === LUD ? "Ludvika" : "Stockholm") + ": ONE number for the town, the kommun chip (old: gone from 10.1, and loose pins)", q);
        // the faces of my friends stand on the same point: they may not lie on the chip
        const over = await page.evaluate(() => { const g = BASEMAP.mapbox().getMapboxMap(), cv = g.getCanvas().getBoundingClientRect(), on = []; document.querySelectorAll(".nm-fd").forEach((e) => { const r = e.getBoundingClientRect(); for (let y = r.top + 5; y < r.bottom; y += 4) for (let x = r.left + 2; x < r.right; x += 6) if (g.queryRenderedFeatures([x - cv.left, y - cv.top], { layers: ["olnu-zk-lbl"] }).length) { on.push([e.textContent, Math.round(y - r.top)]); return; } }); const m = GLBARS._me(), d = document.querySelector(".nm-fd"), r = d && d.getBoundingClientRect(); return { n: document.querySelectorAll(".nm-fd").length, on, me: m.px && r ? Math.round(r.top - (cv.top + m.px.y + m.px.r)) : null }; });
        if (ll === LUD) ok(over.n > 0 && over.on.length === 0 && over.me >= 3, "zoom 10.3 Ludvika: the chip, me, my friends: one under the other, nobody lies on somebody", over); }
      if (SHOTS) await shot(page, n + "-" + tag);
    }
    // the strongest number at every zoom (what the real GL layers say)
    const gap = await page.evaluate(() => { const g = BASEMAP.mapbox().getMapboxMap(), ids = ["olnu-zc-lbl", "olnu-zl-lblc", "olnu-zl-lbl", "olnu-zk-lbl", "olnu-bar-crowd"].filter((i) => g.getLayer(i)), low = [];
      const op = (id, z) => { const l = g.getLayer(id); if (z < (l.minzoom || 0) || z >= (l.maxzoom == null ? 24 : l.maxzoom) || (id === "olnu-bar-crowd" && z < 10)) return 0; let o = g.getPaintProperty(id, "icon-opacity"); if (o == null) return 1; if (typeof o === "number") return o; const s = o.slice(3); if (z <= s[0]) return s[1]; for (let i = 2; i < s.length; i += 2) if (z <= s[i]) return s[i - 1] + (s[i + 1] - s[i - 1]) * (z - s[i - 2]) / (s[i] - s[i - 2]); return s[s.length - 1]; };
      for (let z = 3; z <= 11.5; z += 0.02) { const m = Math.max(...ids.map((i) => op(i, z))); if (m < (z > 5.4 && z < 5.7 ? 0.75 : 0.95)) low.push([+(z + 1).toFixed(2), +m.toFixed(2)]); } return { ids, n: low.length, low: low.filter((x, i) => i % 5 === 0) }; });
    ok(gap.ids.length === 5 && gap.n === 0, "zoom 4 to 12.5: there is always a number on the map (old: holes at 4.8, at 5.2 and from 10.1 to 11)", gap);
    const lang = await page.evaluate(() => { const g = BASEMAP.mapbox().getMapboxMap(); return { l: g.getLanguage(), c: g.getCanvas().getAttribute("aria-label") }; });
    ok(lang.l === "sv" && lang.c === "Karta", "map names in Swedish, and 'Karta' for a screen reader (old: English names, 'Map')", lang);
    ok(errs.length === 0, "no page errors", errs); await ctx.close();
  }
  if (ONLY.test("left")) {   // I am checked in at Pitchers since 90 min, and I stand 240 m away: "find me" shows where I am (old: my face stayed at the bar, the map flew to an empty street)
    const { ctx, page, errs } = await open(b, { at: ME, people: true }); await view(page, ME, 17);
    const at = () => page.evaluate((me) => { const g = BASEMAP.mapbox().getMapboxMap(), o = GLBARS._me(), c = __map.latLngToContainerPoint(me); let f = null; try { f = g.querySourceFeatures("olnu-me")[0]; } catch (e) {} return { ci: !!(PN.myCheckin && PN.myCheckin()), bar: o.at && o.at.id, px: o.px && [Math.round(o.px.x - c.x), Math.round(o.px.y - c.y)], k: f && f.properties.k, s: window.LOCATE ? LOCATE.state() : "" }; }, ME);
    await tap(page); await page.waitForTimeout(1800); await still(page); await page.waitForTimeout(900); const a = await at();
    ok(a.ci && a.px && Math.abs(a.px[0]) < 6 && Math.abs(a.px[1]) < 6, "checked in, but 240 m away: my face stands where I am", a); await shot(page, "05-left-the-bar-" + (a.s ? "after" : "before"));
    // back at the bar: my face goes back to its sign
    await page.evaluate(() => __geo.to(60.14999, 15.1868, 10)); await page.waitForTimeout(1800); const c = await at();
    ok(c.ci && (!c.px || Math.hypot(c.px[0], c.px[1]) > 60), "back at Pitchers: my face stands at the bar again", c); ok(errs.length === 0, "no page errors", errs); await ctx.close();
  }
  if (ONLY.test("here")) {   // "Hämta mig" with a phone that gives no place, and a place from yesterday (research T17, spec B)
    const t0 = new Date("2026-11-12T19:00:00Z").getTime(), sent = [], run = async (min, text, where) => {
      const { ctx, page } = await open(b, { at: ME, mode: "never", noci: 1, people: true, beers: [], lastMin: min, lastAt: ME });
      await page.route(/rest\/v1\/rpc\/(friend_list|pickup_start|pickup_poll)\b/, (r) => { const fn = /rpc\/(\w+)/.exec(r.request().url())[1]; if (fn === "friend_list") return J(r, { v: 1, people: [{ key: "k1", name: "Lisa", groups: [] }], groups: [] });
        if (fn === "pickup_poll") return J(r, { v: 1, mine: null, incoming: [], driving: false }); const q = JSON.parse(r.request().postData() || "{}"); sent.push(q); return J(r, { id: 7, kind: "hamta", live: true, created_at: new Date(t0).toISOString(), ends_at: new Date(t0 + 36e5).toISOString(), n: 1, has_pos: q.p_lat != null, answers: [] }); });
      await page.evaluate(() => { localStorage.removeItem("olnu.checkin"); SKJUTS.openPickup({}); }); await page.waitForSelector(".pk-chip", { timeout: 8000 }).catch(() => {});
      await page.evaluate(() => { document.querySelector(".pk-chip").click(); document.querySelector(".pk-go").click(); }).catch(() => {}); const n = sent.length;
      for (let i = 0; i < 40 && sent.length === n; i++) await page.waitForTimeout(300);
      await page.waitForFunction((x) => new RegExp(x).test((document.querySelector("#sheet-body .pk") || {}).textContent || ""), text.source, { timeout: 8000 }).catch(() => {});   // the sheet comes after the answer of the server
      const q = sent[n] || null, t = await page.evaluate(() => (document.querySelector("#sheet-body .pk") || {}).textContent || ""); ok(q && (where ? Math.abs(q.p_lat - ME[0]) < 1e-4 && q.p_acc === 20 : q.p_lat === null && q.p_lng === null) && text.test(t), "'Hämta mig', no GPS answer, a place " + (where ? min + " min old: it goes out with ±20 m" : "from yesterday: NO place goes out, and it says so (old: yesterday's place)"), { q, t });
      if (!where) await shot(page, "06-hamta-mig-" + (await page.evaluate(() => (window.LOCATE ? "after" : "before")))); await ctx.close();
    };
    await run(24 * 60, /Vi vet inte var du är\. Berätta det i chatten\.[\s\S]*Skriv var du står/); await run(3, /Din position delas till/, true);
  }
  if (SHOTS && process.env.PICS && ONLY.test("pics")) {   // the same four views on the old and on the new code (the owner decides with his eyes)
    const t0 = new Date("2026-11-12T19:00:00Z").getTime(), fr = [PIN(11, [60.15124, 15.18797], 3, "Oskar"), PIN(12, [60.15126, 15.18799], 2, "Lisa"), PIN(13, [60.14997, 15.18679], 2, "Ida"), PIN(14, [60.14998, 15.1868], 1, null), PIN(15, [60.1545, 15.196], 4, "Robban")];
    const list = [["01-tap-at-zoom-18", { at: ME }, 18, 2600], ["02-gps-fails-3h", { at: ME, mode: "never", lastMin: 180, lastAt: ME, noci: 1 }, 15, 13200], ["03-gps-fails-12min", { at: ME, mode: "never", lastMin: 12, lastAt: ME, noci: 1 }, 15, 5200], ["04-rough-400m", { at: [ME[0], ME[1], 400], noci: 1 }, 16.4, 4800]];
    for (const [n, o, z, ms] of list) {
      const { ctx, page } = await open(b, { ...o, people: true, beers: fr }); const tag = (await page.evaluate(() => !!window.LOCATE)) ? "after" : "before";
      await view(page, north(ME, 70), z); await page.waitForTimeout(900); if (z === 18) await shot(page, n + "-0-start"); await tap(page); await page.waitForTimeout(ms); await shot(page, n + "-" + tag); await ctx.close();
    }
  }
  if (ONLY.test("misc")) {   // a finger moves the map: the buttons step back · a straight line says so · search where the map is
    const { ctx, page, errs } = await open(b, { at: ME, people: true }); const tag = (await page.evaluate(() => !!window.LOCATE)) ? "after" : "before";
    await view(page, [60.1505, 15.1875], 15); const op = () => page.evaluate(() => { const o = (q) => { let e = document.querySelector(q), v = 1; while (e && e !== document.documentElement) { v *= +getComputedStyle(e).opacity; e = e.parentElement; } return +v.toFixed(2); }; return { loc: o("#btn-locate"), rail: o("#pn-evs"), lager: o("#btn-more"), grp: o("#btn-groups"), annat: o("#btn-other"), ol: o("#btn-beer"), live: o(".ticker"), hand: document.documentElement.classList.contains("map-hand") }; });
    await page.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((e) => e.remove()));
    await page.mouse.move(195, 420); await page.mouse.down(); for (let i = 1; i <= 8; i++) { await page.mouse.move(195 - i * 7, 420 - i * 4); await page.waitForTimeout(60); }
    let a = await op(); for (let i = 0; i < 20 && Math.abs(a.loc - 0.4) > 0.05; i++) { await page.waitForTimeout(150); a = await op(); } await shot(page, "20-finger-" + tag); await page.mouse.up();
    ok([a.loc, a.rail, a.lager, a.grp, a.annat].every((x) => Math.abs(x - 0.4) < 0.05), "a finger moves the map: the buttons are at 40 %", a); ok(a.ol === 1 && a.live === 1, "ÖL! and the LIVE line stay", a);
    await page.waitForTimeout(600); let c = await op(); for (let i = 0; i < 30 && (c.hand || c.loc !== 1 || c.annat !== 1); i++) { await page.waitForTimeout(200); c = await op(); } ok([c.loc, c.rail, c.lager, c.grp, c.annat].every((x) => x === 1) && !c.hand, "the finger is up: they are back", c);
    await page.evaluate(() => __map.flyTo([60.1475, 15.19], 15.4, { duration: 0.9 })); await page.waitForTimeout(400); ok((await op()).loc === 1, "the app moves the map: nothing fades"); await page.waitForTimeout(1200);
    // "Hitta" a friend whose pin I see
    const who = await page.evaluate(() => { const b = PN.s.beers.filter((x) => x.friend_name && x.precise !== false).sort((p, q) => q.lat - p.lat)[0]; HITTA.where(null, b.friend_name); return b.friend_name; }); await page.waitForTimeout(2600); await still(page);
    await page.evaluate(() => __map.setZoom(15.6, { animate: false })); await page.waitForTimeout(900);
    const ln = await page.evaluate(() => { const g = BASEMAP.mapbox().getMapboxMap(), d = (g.getSource("mbx-overlayPane") || {})._data, f = d ? d.features.filter((x) => x.geometry.type === "LineString") : []; return { words: [...document.querySelectorAll(".pn-air")].map((e) => e.textContent), lw: f.map((x) => x.properties.lw), ld: f.map((x) => x.properties.ld), dash: g.getLayer("mbx-overlayPane-line") ? g.getPaintProperty("mbx-overlayPane-line", "line-dasharray") : null }; });
    console.log("line", JSON.stringify(ln)); await shot(page, "21-hitta-" + tag); ok(ln.words.length === 1 && /^Fågelvägen \d/.test(ln.words[0]) && ln.lw.every((w) => w <= 2), "'Hitta " + who + "': a thin line that says 'Fågelvägen' (old: a thick dashed line like a route, no words)", ln);
    const dx = ln.dash || [], pat = dx[0] === "match" ? (dx[dx.indexOf(ln.ld[0], 2) + 1] || [])[1] : dx[1]; ok(ln.ld[0] > 0 && pat && pat[1] > 0, "the line is dashed on the map (old: every dashed line that came after the start was solid)", { ld: ln.ld, dash: ln.dash });
    // the map shows Stockholm, I am in Ludvika
    await view(page, [59.3168, 18.0720], 14); await page.waitForTimeout(1500); await page.evaluate(() => BARSEARCH.open("bars")); await page.waitForTimeout(900);
    const heads = () => page.evaluate(() => [...document.querySelectorAll("#bs-list .bs-h")].map((e) => e.textContent)); const h0 = await heads(); await shot(page, "22-search-empty-" + tag);
    ok(h0[0] === "Här på kartan" && h0.length >= 2, "search with the map over Stockholm: first what is there, then near me (old: only near me)", h0);
    await page.fill("#bs-q", "pub"); await page.waitForTimeout(900); const own = await page.evaluate(() => BARSEARCH._own("pub")), h1 = await heads(); await shot(page, "23-search-pub-" + tag);
    ok(own[0] && own[0].here && own[0].d > 150e3 && h1[0] === "Här på kartan" && h1[1] === "Andra ställen", "'pub': the pubs of Stockholm first, then the others (old: the pubs round my sofa)", { own: own.slice(0, 4), h1 });
    await page.evaluate(() => { BARSEARCH.close(); __map.setView([60.15, 15.187], 14, { animate: false }); }); await page.waitForTimeout(600); ok(await page.evaluate(() => BARSEARCH._own("pub").every((x) => !x.here)), "the map over my own town: as before, no headings");
    ok(errs.length === 0, "no page errors", errs); await ctx.close();
  }
  if (ONLY.test("heat")) {   // one friend with 8 beers and one friend with 1 beer: the same glow
    const { ctx, page } = await open(b, { at: ME, people: true, beers: [PIN(1, [60.1545, 15.1790], 8, "Robban"), PIN(2, [60.1545, 15.1990], 1, "Ida")] }); const tag = (await page.evaluate(() => !!window.LOCATE)) ? "after" : "before";
    await view(page, [60.1535, 15.1890], 13.4); await page.waitForTimeout(2500);
    const w = await page.evaluate(() => { const g = BASEMAP.mapbox().getMapboxMap(), id = Object.keys(g.style._mergedLayers || g.style._layers).find((l) => /^olnu-heat/.test(l)), src = id && g.getLayer(id).source, d = src && g.getSource(src)._data; return d ? d.features.map((f) => [+f.geometry.coordinates[0].toFixed(4), f.properties.w]) : null; });
    const q = (x) => ((w || []).find((y) => y[0] === x) || [])[1];
    ok(q(15.179) === 1 && q(15.199) === 1, "the heat counts people: 8 beers and 1 beer glow the same (old: 8 and 1)", w); await shot(page, "17-heat-" + tag); await ctx.close();
  }
  if (ONLY.test("english")) { const { ctx, page } = await open(b, { at: ME, en: true }); await tap(page); await until(page, "follow"); const s = await S(page); ok(/^The map follows you/.test(s.label), "English labels", s.label);
    ok(await page.evaluate(() => { const g = BASEMAP.mapbox().getMapboxMap(); return g.getLanguage() === "en" && g.getCanvas().getAttribute("aria-label") === "Map"; }), "English map names");
    // reduced motion: the map jumps, no ring runs out from my marker
    await page.emulateMedia({ reducedMotion: "reduce" }); await tap(page); await page.waitForTimeout(200); if ((await S(page)).s !== "free") await tap(page); await view(page, north(ME, 900), 17);
    const q = await page.evaluate((me) => new Promise((res) => { document.getElementById("btn-locate").click(); const t = setInterval(() => { if (document.getElementById("btn-locate").getAttribute("data-lc") !== "follow") return; clearInterval(t); setTimeout(() => { const c = __map.getCenter(); res({ off: Math.round(Math.abs(c.lat - me[0]) * 111320), ping: document.querySelectorAll(".lc-ping").length, anim: getComputedStyle(document.querySelector("#btn-locate .lc-rg")).animationName }); }, 60); }, 10); setTimeout(() => res(null), 9000); }), ME);
    ok(q && q.off < 5 && q.ping === 0 && q.anim === "none", "reduced motion: the map is there at once, nothing moves", q); await ctx.close(); }
  console.log(`SUMMARY pass ${pass} fail ${fail}`); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
