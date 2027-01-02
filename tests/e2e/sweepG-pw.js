// sweepG-pw.js — lane sweepG (review13 lane G, map, 14 Dec 2026). Mocked Supabase; the GL map is the stub Mapbox
// (or the real one with MAPBOX_TEST_TOKEN); "fb" = the raster map (no token).
// usage: node sweepG-pw.js <port> [parts, comma list] [wk]     (wk = WebKit, iPhone 13 Pro Max)
//   faces  T-18: a friend's face on a bar = its own target → that friend's card, also with 3+ friends; "+N" = "Här nu" list; PN.pnav faces
//   ute    "Ute nu" row → the friend card (lane card 1 Jan 2027: Skål in the row, the map goes to the friend)
//   t57    T-57: 1 px light ring on the map discs, map padding = dock + rail, my dot under the bar pills
//   card   T-62: the bar card opens at once (no wait for the camera), the fly is <= 500 ms
//   head   T-20 header "· nyss" (last known count, no "–") · T-60 header "Ludvika · 12" + icon under 380 px, rail captions
//   miss   LG-3 / G18: a tap on a GL full pill's image box corner (25 px out) opens the bar
//   relbl  iosperf: the kommun labels are placed again when a UI box over the map goes away
//   shots  pictures (SG_SHOTS=<dir>): 390x844 + 428x926 + 360x780
// Old code: faces, ute, t57, card, head, miss, relbl FAIL (see each check).
const { H, TOKEN, launchOpts } = require("./map3-lib.js");
const pw = require("playwright");
const PORT = process.argv[2] || 8871, PARTS = (process.argv[3] || "faces,ute,t57,card,head,miss,relbl").split(","), WK = process.argv[4] === "wk";
const BASE = "http://127.0.0.1:" + PORT + "/";
const SHOTS = process.env.SG_SHOTS || "";
let pass = 0, fail = 0;
const ok = (m, c, x) => { console.log((c ? "PASS " : "FAIL ") + (WK ? "[wk] " : "") + m + (c || x === undefined ? "" : " " + JSON.stringify(x).slice(0, 700))); c ? pass++ : fail++; };
const wait = (p, ms) => p.waitForTimeout(ms);
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const STUB_TOKEN = "pk.mapstubmapstubmapstubmapstub.stub";
const STYLE = { version: 8, name: "stub", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#1b2140" } }] };
const PIT = "n3472634175", PITLL = [60.14997, 15.18679], GREK = [60.15205, 15.18059], PARMA = [60.15124, 15.18797];
const GID = "11111111-2222-3333-4444-555555555555";
const ago = (m) => new Date(Date.now() - m * 60e3).toISOString();
let nid = 7000;
const P = (ll, o = {}) => Object.assign({ id: nid++, lat: ll[0], lng: ll[1], beer_count: o.n || 1, precise: true, created_at: ago(30), is_mine: !!o.mine, friend_name: o.f || null,
  skal_count: 0, i_skaled: false, shot_count: 0 }, o.g ? { shared_groups: o.g } : {});
// Pitchers: me + 3 friends (Ida, Oskar, Kalle) + Lisa checked in = 4 friends (3 faces + "+1"); La Parma: 1 friend (Maja); Grekiska: 2 strangers
function scene() {
  nid = 7000;
  return [P(PITLL, { mine: 1, n: 3 }), P(PITLL, { f: "Ida", n: 2, g: [{ id: GID, name: "Ludvika Lager" }] }), P(PITLL, { f: "Oskar", n: 2 }), P(PITLL, { f: "Kalle", n: 1 }),
    P(PITLL, {}), P(PITLL, { n: 2 }), P(PARMA, { f: "Maja", n: 2 }), P(PARMA, {}), P(PARMA, {}), P(GREK, {}), P(GREK, {})];
}
const CIS = [{ bar_id: PIT, bar_name: "Pitchers", lat: PITLL[0], lng: PITLL[1], name: "Lisa", is_mine: false, is_friend: true, created_at: ago(20) }];

async function open(b, mode, o = {}) {
  const vp = o.vp || { width: 390, height: 844 };
  const { ctx, page } = await H.ctxFor(b, vp, WK ? { ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", reduced: !!o.reduced } : { reduced: !!o.reduced });
  await ctx.addInitScript(() => { try { localStorage.setItem("olnu.map.ute", "0"); } catch (e) {} });
  if (o.init) await ctx.addInitScript(o.init);
  const S = { beers: o.beers || scene() };
  await page.route(/rest\/v1\/rpc\/live_beers/, (r) => S.down ? r.fulfill({ status: 503, contentType: "application/json", body: "{}" }) : J(r, S.beers));
  await page.route(/rest\/v1\/rpc\/live_others/, (r) => J(r, []));
  await page.route(/rest\/v1\/rpc\/live_checkins/, (r) => J(r, CIS));
  await page.route(/rest\/v1\/rpc\/heat_points/, (r) => J(r, []));
  if (o.hold) await page.route(/rest\/v1\/rpc\/zone_counts/, () => {});   // T-20: the count never comes
  else if (o.zc) await page.route(/rest\/v1\/rpc\/zone_counts/, (r) => J(r, { v: 1, at: new Date().toISOString(), k: 2, total: 19, some: true, kommun: [{ c: "2085", n: 12 }, { c: "1482", n: 3 }], lan: [{ c: "20", n: 12, top: "2085" }, { c: "14", n: 3 }] }));
  let url = BASE;
  if (mode === "gl") {
    await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN || STUB_TOKEN }));
    if (!TOKEN) await page.route(/^https:\/\/(api|events)\.mapbox\.com\//, (r) => /\/styles\/v1\//.test(r.request().url())
      ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(STYLE) }) : r.fulfill({ status: 204, body: "" }));
    await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
      const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
      try { const res = await fetch("http://127.0.0.1:" + PORT + p + u.search);
        await r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } });
      } catch (e) { r.abort().catch(() => {}); }
    });
    url = "https://tunela.github.io/Beer-map/";
  } else await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: "" }));
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push((e.message + " @ " + String(e.stack || "").split("\n").slice(1, 4).map((l) => l.trim().replace(/https?:\/\/[^/]+/, "")).join(" < ")).slice(0, 420)); });
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  if (mode === "gl") await page.waitForFunction(() => window.GLBARS && GLBARS.on() && window.BASEMAP && BASEMAP.isMapbox(), null, { timeout: 45000 }).catch(() => console.log("GL not on"));
  else await page.waitForFunction(() => window.__map && document.querySelectorAll(".pill, .cm").length > 2, null, { timeout: 30000 }).catch(() => console.log("no pins"));
  if (!o.toasts) await page.addStyleTag({ content: "#toasts{display:none !important}" }).catch(() => {});
  await wait(page, 2500);
  if (o.z !== null) await page.evaluate(([ll, z]) => { __map.closePopup(); __map.setView(ll, z, { animate: false }); }, [o.ll || [PITLL[0] - 0.0002, PITLL[1]], o.z || 17]);
  await page.waitForFunction(() => window.PN && PN.s && PN.s.beers && PN.s.beers.length >= 9, null, { timeout: 30000 }).catch(() => console.log("data late"));
  // calm.js holds a sheet that no real tap asked for in its first quiet window (a slow WebKit start is still inside it)
  await page.waitForFunction(() => window.__pnCalm === true && !document.getElementById("pn-splash") && performance.now() > 6000, null, { timeout: 20000, polling: 100 }).catch(() => console.log("calm late"));
  await wait(page, 2000);
  return { ctx, page, errs, S };
}
const shot = async (page, n) => { if (SHOTS) { await page.screenshot({ path: SHOTS.replace(/\/?$/, "/") + n + ".png" }); console.log("shot", n); } };

// page px of the map container's origin
const mapOrigin = (page) => page.evaluate(() => { const r = document.getElementById("map").getBoundingClientRect(); return { x: r.left, y: r.top }; });
const sheetState = (page) => page.evaluate(() => { const s = document.getElementById("sheet"), open = !!(s && !s.hidden), t = document.getElementById("sheet-title");
  const pc = open ? document.querySelector("#sheet-body .pc-page") : null;
  return { open, title: t ? t.textContent.trim() : "", pc: pc ? ((pc.querySelector(".pc-name") || {}).textContent || "") : "", rows: open ? [...document.querySelectorAll("#sheet-body .sg-hn-row")].map((r) => r.textContent.trim()) : [],
    pop: !!document.querySelector(".leaflet-popup") }; });
// A tap on a GL pill: first wait until the map has DRAWN this bar under the finger (WebKit without a graphics card: seconds after the data is there;
// a tap before that hits the empty map and nothing opens), then tap, then wait for the thing itself (max 8 s). why = for the FAIL line.
async function glTap(page, id, x, y, until) {
  const at = await page.evaluate(() => { const r = __map.getContainer().getBoundingClientRect(); return [r.left, r.top]; });
  const drawn = await page.waitForFunction(([id, x, y]) => { const g = BASEMAP.mapbox().getMapboxMap();
    return g.queryRenderedFeatures([[x - 4, y - 4], [x + 4, y + 4]]).some((f) => f.layer && f.layer.id === "olnu-bar-full" && String(f.properties.id) === id); }, [id, x - at[0], y - at[1]], { timeout: 20000, polling: 100 }).then(() => true, () => false);
  await page.mouse.click(x, y);
  const t0 = Date.now(), open = await page.waitForFunction(until, null, { timeout: 8000, polling: 50 }).then(() => true, () => false);
  await wait(page, 400);   // the sheet slides in
  return { drawn, open, ms: Date.now() - t0 - 400, why: open ? undefined : await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return { tap: GLBARS.stats && [GLBARS.stats.taps, GLBARS.stats.lastTap, GLBARS.stats.tapHow], calm: window.CALM && CALM._state && CALM._state(), top: e && (e.id || String(e.className)).slice(0, 40) }; }, [x, y]) };
}
const SHEET = () => { const s = document.getElementById("sheet"); return !!(s && !s.hidden); };
const closeAll = (page) => page.evaluate(() => { try { __map.closePopup(); } catch (e) {} const c = document.getElementById("sheet-close"); const s = document.getElementById("sheet"); if (c && s && !s.hidden) c.click(); });

/* ---------- faces: T-18 ---------- */
async function partFaces(b) {
  // GL: Pitchers = 4 friends (3 faces + "+1"): every face part leads to the "Här nu" list; La Parma = Maja alone: her profile
  let { ctx, page, errs } = await open(b, "gl");
  const o = await mapOrigin(page);
  const pp = await page.evaluate((id) => GLBARS._parts ? GLBARS._parts(id) : null, PIT);
  const fp = pp ? pp.parts.filter((q) => /cm-face|cm-more/.test(q.sel)) : [];
  // lane people (1 Jan 2027, R1 6.1): 4 friends = 4 faces under the sign (before: 2 faces in a totals chip)
  ok("T-18 GL: each face on the Pitchers pill is its own tap part (4 friends = 4 faces)", fp.filter((q) => /data-fi/.test(q.sel)).length === 4, pp && pp.parts.map((q) => q.sel));
  const dom = await page.evaluate((id) => { let el = null; __map.eachLayer((l) => { const c = l.options && l.options.olnuC; if (c && c.bar && String(c.bar.id) === id && l.getElement) el = l.getElement(); });
    return el ? [...el.querySelectorAll(".cm-faces [data-fi]")].map((e) => e.getAttribute("data-fi")) : null; }, PIT);
  ok("T-18 GL: the hidden marker has the face nodes the GL tap is sent to (4 faces + the \"+N\" node, index after the last friend)", dom && dom.length === 5 && dom.indexOf("4") >= 0, dom);
  const f0 = fp.find((q) => /data-fi="0"/.test(q.sel));
  const t1 = f0 ? await glTap(page, PIT, o.x + (f0.l + f0.r) / 2 - 3, o.y + (f0.t + f0.b) / 2, SHEET) : null;
  let st = await sheetState(page);
  // lane card (1 Jan 2027, R1 6.2): a face = THAT friend, also with 4 friends there (was: always the list). Only the "+N" disc opens the list.
  ok("T-18 GL: a tap on a face of a 4-friend bar opens that friend's card (not the bar card, not a list)", /Ida/.test(st.pc) && !st.pop, st);
  await closeAll(page); await wait(page, 900);
  await page.evaluate((id) => GLBARS.open(id, ".cm-faces .cm-more"), PIT); await wait(page, 1500); st = await sheetState(page);
  ok("T-18 GL: '+1' opens 'Här nu' with all 4", /Här nu/.test(st.title) && !st.pop && st.rows.length === 4, st);
  await shot(page, (WK ? "wk-" : "") + "t18-har-nu");
  // lane people: the order is my group first (Ida), then the newest (Lisa checked in 20 min ago, the pins are 30 min old)
  ok("T-18 'Här nu' lists the friends in face order (my group, then the newest)", st.rows.length === 4 && /Ida/.test(st.rows[0]) && /Lisa/.test(st.rows[1]) && /Incheckad/.test(st.rows[1]), st.rows);
  await page.evaluate(() => { const r = document.querySelector("#sheet-body .sg-hn-row"); if (r) r.click(); }); await wait(page, 1500);
  st = await sheetState(page);
  ok("T-18 a 'Här nu' row opens that person's profile", /Ida/.test(st.pc), st);
  await closeAll(page); await wait(page, 600); await closeAll(page); await wait(page, 600);
  await page.evaluate((ll) => __map.setView(ll, 17, { animate: false }), [PARMA[0] - 0.0002, PARMA[1]]); await wait(page, 1500);
  const pm = await page.evaluate(() => { const v = GLBARS._view() || []; const x = v.find((q) => /Parma/.test(q.name || "")); return x ? GLBARS._parts(x.id) : null; });
  const mf = pm ? pm.parts.find((q) => /data-fi="0"/.test(q.sel)) : null;
  const t2 = mf ? await glTap(page, "x-la-parma-ludvika", o.x + (mf.l + mf.r) / 2, o.y + (mf.t + mf.b) / 2, () => { const s = document.getElementById("sheet"); return !!(s && !s.hidden && document.querySelector("#sheet-body .pc-page .pc-name")); }) : null;
  st = await sheetState(page);
  ok("T-18 GL: a tap on the one friend's face opens her profile (Maja), not the bar card", /Maja/.test(st.pc) && !st.pop, { t2, st, mf });
  await shot(page, (WK ? "wk-" : "") + "t18-profile");
  await closeAll(page); await wait(page, 800);
  // one click router: with a bar pop-up open, a tap on a face only closes the pop-up
  await page.evaluate((id) => PN.openBarById(id, 0), "x-la-parma-ludvika"); await wait(page, 2500);
  await page.evaluate((ll) => __map.setView(ll, 17, { animate: false }), [PARMA[0] - 0.0002, PARMA[1]]); await wait(page, 1200);
  const pm2 = await page.evaluate(() => { const v = GLBARS._view() || []; const x = v.find((q) => /Parma/.test(q.name || "")); return x ? GLBARS._parts(x.id) : null; });
  const mf2 = pm2 ? pm2.parts.find((q) => /data-fi="0"/.test(q.sel)) : null;
  const popBefore = (await sheetState(page)).pop;
  if (mf2 && popBefore) { await page.mouse.click(o.x + (mf2.l + mf2.r) / 2, o.y + (mf2.t + mf2.b) / 2); await wait(page, 1200); }
  st = await sheetState(page);
  ok("T-18 one click router: a face tap with a bar pop-up open does not open a profile", popBefore && !st.pc, { popBefore, st, mf2: !!mf2 });
  ok("T-18 GL no page error", errs.length === 0, errs);
  await ctx.close();

  // raster: the DOM faces are targets (44 px), PN.pnav initials, the face opens the profile
  ({ ctx, page, errs } = await open(b, "fb", { ll: [PARMA[0] - 0.0002, PARMA[1]] }));
  const df = await page.evaluate(() => { const f = document.querySelector('[data-bar="x-la-parma-ludvika"] .cm-faces .cm-face'); if (!f) return null;
    const r = f.getBoundingClientRect(), cs = getComputedStyle(f), bf = getComputedStyle(f, "::before");
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, pe: cs.pointerEvents, hitW: r.width - parseFloat(bf.left) - parseFloat(bf.right), hitH: r.height - parseFloat(bf.top) - parseFloat(bf.bottom), dl: Math.round(((document.querySelector('[data-bar="x-la-parma-ludvika"] .bar-ico') || f).getBoundingClientRect().left - (r.right - parseFloat(bf.right)))), pnav: !!f.querySelector(".pnav") || !!f.querySelector(".bm-av"), name: f.getAttribute("aria-label") }; });
  ok("T-18 raster: a face is a target (pointer events, a 44 x 44 px hit area, not over the bar disc)", df && df.pe === "auto" && df.hitW >= 44 && df.hitH >= 44 && df.dl >= -1, df);
  ok("T-18 PNAV: a face with no character = the PN.pnav initial (not an empty disc)", df && df.pnav, df);
  if (df) { await page.mouse.click(df.x, df.y - 12); await wait(page, 1500); }
  st = await sheetState(page);
  ok("T-18 raster: a tap 12 px above the face (inside its 44 px area) opens the profile, not the bar card", /Maja/.test(st.pc) && !st.pop, st);
  // a FINGER tap on the bar's own disc (CDP touch: Chromium's touch adjustment once moved it onto the face area) = the bar card
  await closeAll(page); await wait(page, 800);
  const dc = await page.evaluate(() => { const d = document.querySelector('[data-bar="x-la-parma-ludvika"] .bar-ico'); if (!d) return null; const r = d.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; });
  if (dc && !WK) { const cdp = await ctx.newCDPSession(page); await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: dc.x, y: dc.y }] }); await wait(page, 30); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await wait(page, 2000); }
  else if (dc) { await page.touchscreen.tap(dc.x, dc.y); await wait(page, 2000); }
  st = await sheetState(page);
  ok("T-18 raster: a finger tap on the bar disc next to the faces opens the bar card (not a profile)", !!dc && !st.pc && !!(await page.evaluate(() => document.querySelector(".leaflet-popup .bs"))), { dc, st });
  ok("T-18 raster no page error", errs.length === 0, errs);
  await ctx.close();
}

/* ---------- ute: the "Ute nu" row = the person profile; the map is its own button ---------- */
async function partUte(b) {
  const { ctx, page, errs } = await open(b, "gl");
  await page.evaluate(() => ZONES.openOut()); await wait(page, 1500);
  // lane card (1 Jan 2027, R4 6.3): one row per friend with Skål in the row; the map button is gone, because the friend card itself stands
  // over the live map and moves it to the friend (was: a row opened a page over the map, and the map had its own button).
  const r0 = await page.evaluate(() => { const rows = [...document.querySelectorAll("#sheet-body .fl-row")], g = rows[0] && rows[0].querySelector(".fl-go").getBoundingClientRect();
    return { n: rows.length, names: rows.map((r) => r.querySelector("b").textContent), go: rows.filter((r) => r.querySelector(".fl-go:not([hidden])")).length, gw: g ? Math.round(g.width) : 0, gh: g ? Math.round(g.height) : 0, face: !!document.querySelector("#sheet-body .fl-av .fc-face svg, #sheet-body .fl-av .fc-ini") }; });
  ok("Ute nu: friend rows, each with its answer button (44 px high)", r0.n >= 3 && r0.go === r0.n && r0.gw >= 44 && r0.gh >= 44, r0);
  ok("Ute nu: the row shows the friend's face (the character, else the letter on the person's colour)", r0.face, r0);
  await page.evaluate(() => document.querySelector("#sheet-body .fl-main").click()); await wait(page, 1800);
  const st = await sheetState(page), at = await page.evaluate((n) => { const b = PN.s.beers.find((x) => x.friend_name === n) || PN.s.checkins.find((x) => x.name === n), p = __map.latLngToContainerPoint([b.lat, b.lng]), r = __map.getContainer().getBoundingClientRect(), s = document.getElementById("sheet").getBoundingClientRect(); return { x: p.x + r.left, y: p.y + r.top, top: s.top, w: innerWidth }; }, r0.names[0]);
  ok("Ute nu: a row tap opens that person's card, and the friend stands on the map over it", st.pc && st.pc.indexOf(r0.names[0]) >= 0 && Math.abs(at.x - at.w / 2) < 40 && at.y > 60 && at.y < at.top, { st, at, n: r0.names[0] });
  ok("Ute nu no page error", errs.length === 0, errs);
  await ctx.close();
}

/* ---------- t57: disc ring, map padding, my marker off the bar's own count / faces ---------- */
const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
async function partT57(b) {
  const { ctx, page, errs } = await open(b, "gl");
  const ring = await page.evaluate(() => ["pn-ghost", "pn-evs", "btn-more", "pn-search", "pn-tilt", "btn-locate", "btn-other"].map((id) => {
    const e0 = document.getElementById(id), e = id === "btn-attrib" && e0 ? e0.querySelector(":scope > span") || e0 : e0; if (!e) return { id, none: 1 };
    const sh = getComputedStyle(e).boxShadow, m = /rgba?\(([^)]+)\)\s+0px\s+0px\s+0px\s+1px/.exec(sh);
    return { id, ring: m ? m[1].split(",").map(Number) : null }; }));
  const MAP = [27, 33, 64];   // the dusk map (#1b2140, the stub style here)
  const bad = ring.filter((r) => !r.none && (!r.ring || cr(MAP.map((v, i) => Math.round(v * (1 - (r.ring[3] == null ? 1 : r.ring[3])) + r.ring[i] * (r.ring[3] == null ? 1 : r.ring[3]))), MAP) < 3));
  ok("T-57 every map disc (rail, 3D, locate, Annat) has a 1 px light ring with >= 3:1 against the dusk map", ring.filter((r) => !r.none).length >= 6 && bad.length === 0, { bad, ring });
  // padding: a fit to two bars at the map's left/right edges keeps both out from under the rail, the top bar and the dock
  const fit = await page.evaluate(() => {
    __map.fitBounds([[60.1480, 15.1790], [60.1530, 15.1950]], { animate: false });
    const ct = __map.getContainer().getBoundingClientRect(), p = (ll) => { const q = __map.latLngToContainerPoint(ll); return { x: q.x + ct.left, y: q.y + ct.top }; };
    const rail = document.querySelector(".pn-rail").getBoundingClientRect(), dock = document.querySelector(".dock").getBoundingClientRect(), head = document.getElementById("live-count").getBoundingClientRect();
    return { a: p([60.1480, 15.1790]), b: p([60.1530, 15.1950]), railL: rail.left, dockT: dock.top, headB: head.bottom };
  });
  const inFree = (q) => q.x < fit.railL && q.y > fit.headB && q.y < fit.dockT && q.x > 0;
  ok("T-57 map padding: fitBounds keeps the bars left of the rail, under the top bar and above the dock", inFree(fit.a) && inFree(fit.b), fit);
  // lane people (1 Jan 2027): my position is next to La Parma and Maja is there: I sit in the row with her (one me). My marker beside a
  // bar with no friend (Grekiska) still covers nothing of it
  await page.evaluate((ll) => __map.setView(ll, 17, { animate: false }), [PARMA[0] - 0.0002, PARMA[1]]); await wait(page, 2500);
  const seat = await page.evaluate(() => { const m = GLBARS._me(), pp = m.row ? GLBARS._parts(m.row) : null; return { row: m.row, px: !!m.px, me: !!pp && pp.parts.some((q) => q.sel === ".cm-me"), drawn: __map.getMapboxMap().queryRenderedFeatures({ layers: ["olnu-me-pin"] }).length }; });
  ok("T-57 my position next to La Parma with a friend there: I am a face in her row, no second marker", seat.me && seat.px && seat.drawn === 0, seat);
  await page.evaluate((ll) => { GLBARS.me(ll[0], ll[1]); __map.setView([ll[0] - 0.0002, ll[1]], 17, { animate: false }); }, GREK); await wait(page, 2500);
  const me = await page.evaluate(() => { const m = GLBARS._me(), v = GLBARS._view() || [], x = v.find((q) => /Grekiska/.test(q.name || "")), pp = x ? GLBARS._parts(x.id) : null;
    if (!m.px || !pp) return { m: !!m.px, pp: !!pp };
    const c = m.px, r = c.r * 0.9, hits = pp.parts.filter((q) => q.sel !== ".bar-ico").filter((q) => { const dx = Math.max(q.l - c.x, 0, c.x - q.r), dy = Math.max(q.t - c.y, 0, c.y - q.b); return dx * dx + dy * dy < r * r; });
    return { why: m.why, cov: m.cov && m.cov.id, px: c, hits: hits.map((q) => q.sel) }; });
  ok("T-57 my marker beside Grekiska covers none of its own parts (count, faces, chips)", me.px && me.hits.length === 0, me);
  ok("T-57 no page error", errs.length === 0, errs);
  await ctx.close();
}

/* ---------- card: T-62 the bar card at once, the camera <= 500 ms ---------- */
async function partCard(b) {
  const { ctx, page, errs } = await open(b, "gl", { ll: GREK, z: 15 });
  await page.evaluate(() => { window.__sgMoves = 0; __map.on("moveend", () => { window.__sgEnd = performance.now(); }); });
  const r = await page.evaluate((id) => new Promise((res) => {
    const t0 = performance.now(); let tc = null; window.__sgEnd = 0; const g = BASEMAP.mapbox().getMapboxMap(), f0 = g.flyTo; window.__sgDur = null; g.flyTo = function (o) { if (window.__sgDur == null) window.__sgDur = o && o.duration; return f0.apply(this, arguments); };
    PN.openBarById(id, 0);
    (function f() { const pp = document.querySelector(".leaflet-popup .bs, .olnu-sheet .bs"); if (pp && tc == null) tc = performance.now() - t0;
      if (performance.now() - t0 > 3000) { const q = __map.latLngToContainerPoint([60.14997, 15.18679]), ct = __map.getContainer().getBoundingClientRect(), sh = document.querySelector(".olnu-sheet");
        return res({ card: tc, dur: window.__sgDur, flyEnd: window.__sgEnd ? window.__sgEnd - t0 : null, z: __map.getZoom(), y: Math.round(q.y + ct.top), x: Math.round(q.x + ct.left), sheetTop: sh ? Math.round(sh.getBoundingClientRect().top) : null }); }
      requestAnimationFrame(f); })();
  }), PIT);
  ok("T-62 the bar card is there within 600 ms of openBar (no wait for the camera; was > 1.1 s)", r.card != null && r.card <= 600, r);
  ok("T-62 the camera flight is asked for <= 500 ms (motion token --m-6; was 900 ms and the card after it)", r.dur != null && r.dur <= 500, r);
  ok("T-62 the camera still goes to the bar at z >= 17, the bar in view above the card", r.z >= 16.99 && r.x > 0 && r.x < 390 && r.y > 60 && (r.sheetTop == null || r.y < r.sheetTop), r);
  ok("T-62 no page error", errs.length === 0, errs);
  await ctx.close();
  // reduced motion: a jump (card + view at once)
  const o2 = await open(b, "gl", { ll: GREK, z: 15, reduced: true });
  const c2 = await o2.page.evaluate((id) => { PN.openBarById(id, 0); return !!document.querySelector(".leaflet-popup .bs, .olnu-sheet .bs"); }, PIT); await wait(o2.page, 900);
  const r2 = await o2.page.evaluate((id) => { const q = __map.latLngToContainerPoint([60.14997, 15.18679]), sh = document.querySelector(".olnu-sheet");
    return { card: !!document.querySelector(".leaflet-popup .bs, .olnu-sheet .bs"), z: __map.getZoom(), y: Math.round(q.y), x: Math.round(q.x), sheetTop: sh ? Math.round(sh.getBoundingClientRect().top) : null }; }, PIT);
  r2.at0 = c2;
  ok("T-62 reduced motion: card and view at once (no flight), the bar above the card", c2 && r2.card && r2.z >= 16.99 && r2.x > 0 && r2.x < 390 && r2.y > 60 && (r2.sheetTop == null || r2.y < r2.sheetTop), r2);
  await o2.ctx.close();
}

/* ---------- head: T-20 "· nyss" before the first count, T-60 one line at 360 ---------- */
async function partHead(b) {
  const last = (n) => () => { try { localStorage.setItem("olnu.zn.last", JSON.stringify({ nm: "Ludvika", n: 12, some: true, at: Date.now() - 20 * 60e3 })); } catch (e) {} };
  // the count does not come (zone_counts hangs): the last known count + "nyss", not "–"
  let o = await open(b, "gl", { init: last(), z: 15, ll: [60.1505, 15.1872], hold: 1 });
  let h = await o.page.evaluate(() => { const e = document.getElementById("live-count"); return { txt: e.textContent.replace(/\s+/g, " ").trim(), counts: !!ZONES._counts() }; });
  ok("T-20 header before the first count: the last count + 'nyss' (not '–')", !h.counts ? /12/.test(h.txt) && /nyss/.test(h.txt) && !/–/.test(h.txt) : true, h);
  ok("T-20 (the count really was not there yet in this check)", !h.counts, h);
  await o.ctx.close();
  // T-60: at 360 px "Ludvika · 12" + the people icon on ONE line; the words stay for screen readers
  for (const W of [360, 390]) {
    o = await open(b, "gl", { vp: { width: W, height: W === 360 ? 780 : 844 }, z: 15, ll: [60.1505, 15.1872], zc: 1 });
    h = await o.page.evaluate(() => { const e = document.getElementById("live-count"), nm = e.querySelector(".zn-pn"), r = e.getBoundingClientRect();
      return { txt: e.textContent.replace(/\s+/g, " ").trim(), aria: e.getAttribute("aria-label"), two: e.classList.contains("zn-2l"), h: Math.round(r.height), cut: nm ? nm.scrollWidth > nm.clientWidth + 1 : null, vis: (e.innerText || "").replace(/\s+/g, " ").trim() }; });
    if (W === 360) ok("T-60 360 px: the header is ONE line 'Ludvika · N ute' (no wrap), the name whole", !h.two && /Ludvika/.test(h.txt) && /\d/.test(h.vis) && !h.cut && /\bute\b/.test(h.aria || ""), h);
    else ok("T-60 390 px: one line with 'ute'", !h.two && /\bute\b/.test(h.vis), h);
    if (W === 360) {
      const lg = await o.page.evaluate(() => ["Ludvika", "Borlänge", "Hedemora", "Avesta", "Smedjebacken", "Vansbro"].map((n) => { ZONES._fitPill(n, 12, true); const e = document.getElementById("live-count"), nm = e.querySelector(".zn-pn");
        const out = { n, two: e.classList.contains("zn-2l"), aria: e.getAttribute("aria-label"), cut: nm ? nm.scrollWidth > nm.clientWidth + 1 : null }; ZONES._pillOff(); return out; }));
      ok("T-60 360 px, town names of every length: Ludvika on ONE line, no name ever cut, 'ute' always stays (long names may take 2 lines)", !lg.find((x) => x.n === "Ludvika").two && lg.every((x) => !x.cut && /\bute\b/.test(x.aria || "")), lg);
      console.log("T-60 two lines (font dependent): " + lg.filter((x) => x.two).map((x) => x.n).join(", "));
    }
    await shot(o.page, (WK ? "wk-" : "") + "head-" + W);
    await o.ctx.close();
  }
}

/* ---------- miss: G18 / LG-3 the full pill's image-box corners ---------- */
async function partMiss(b) {
  const { ctx, page, errs } = await open(b, "gl");
  const o = await mapOrigin(page);
  const cand = await page.evaluate(() => { const rs = GLBARS.rects() || [], v = GLBARS._view() || [];
    return v.filter((x) => x.full).map((x) => { const own = rs.filter((r) => String(r.id) === String(x.id) && !r.lbl), im = own.length ? { l: Math.min(...own.map((r) => r.l)), t: Math.min(...own.map((r) => r.t)), r: Math.max(...own.map((r) => r.r)), b: Math.max(...own.map((r) => r.b)) } : null;   /* lane crowd: a bar with my friends gives its real parts, not one box */ const pp = GLBARS._parts(x.id); return { id: x.id, name: x.name, x: x.x, y: x.y, im, parts: pp ? pp.parts : [] }; }); });
  // a point in the image box that no older rule takes: > 30 px from every bar centre (disc + 6, the 28 px "near" rule), outside
  // every part's 44 px area (glhit.js) — like the telem3 corners (-25, +-25) on La Parma
  let tgt = null;
  const out44 = (x, y, q) => { const cx = (q.l + q.r) / 2, cy = (q.t + q.b) / 2; return Math.abs(x - cx) > Math.max((q.r - q.l) / 2, 22) + 1 || Math.abs(y - cy) > Math.max((q.b - q.t) / 2, 22) + 1; };
  for (const c of cand) { if (!c.im) continue;
    for (let y = c.im.t + 3; y < c.im.b - 3 && !tgt; y += 2) for (let x = c.im.l + 3; x < c.im.r - 3 && !tgt; x += 2) {
      if (cand.some((d) => Math.hypot(d.x - x, d.y - y) < 31)) continue;
      if (!cand.every((d) => d.parts.every((q) => out44(x, y, q)))) continue;
      tgt = { id: c.id, name: c.name, x, y, dx: Math.round(x - c.x), dy: Math.round(y - c.y) }; }
    if (tgt) break; }
  ok("G18 setup: a corner point in a full pill's image box, off its parts", !!tgt, cand.map((c) => ({ id: c.id, im: c.im, n: c.parts.length })));
  if (tgt) {
    await page.mouse.click(o.x + tgt.x, o.y + tgt.y); await wait(page, 1800);
    const st = await page.evaluate(() => ({ how: GLBARS.stats.tapHow, last: GLBARS.stats.lastTap, pop: !!document.querySelector(".leaflet-popup .bs, .olnu-sheet .bs") }));
    ok("G18 a tap on the corner of a full pill's image box (" + tgt.dx + "," + tgt.dy + ") opens that bar", st.pop && String(st.last).indexOf(String(tgt.id)) === 0, { st, tgt });
  }
  ok("G18 no page error", errs.length === 0, errs);
  await ctx.close();
}

/* ---------- relbl: the kommun labels are placed again when a UI box over the map goes away ---------- */
async function partRelbl(b) {
  const { ctx, page, errs } = await open(b, "gl", { z: 7.2, ll: [58.25, 12.3], zc: 1 });
  await wait(page, 2500);
  const hidN = () => page.evaluate(() => { const g = BASEMAP.mapbox().getMapboxMap(); let n = 0, all = 0;
    ["olnu-zk-pt", "olnu-zl-pt"].forEach((id) => { const s = g.getSource(id), d = s && s._data; ((d && d.features) || []).forEach((f) => { all++; if (f.properties && f.properties.hid) n++; }); }); return { n, all }; });
  const h0 = await hidN();
  // a UI box over the whole map (a big caption) → every label in view is hidden; then the box goes away
  await page.evaluate(() => { window.__sgSafe = TIERS.safeRects; TIERS.safeRects = (m) => { const s = m.getSize(); return [{ l: -500, t: -500, r: s.x + 500, b: s.y + 500 }]; }; ZONES._place(); });
  const h1 = await hidN();
  await page.evaluate(() => { TIERS.safeRects = window.__sgSafe; });
  await wait(page, 1800);
  const h2 = await hidN();
  ok("relbl setup: labels in view and a full-screen UI box hides them", h0.all > 0 && h1.n > h0.n, { h0, h1 });
  ok("relbl the UI box gone: the labels are placed again within 1.8 s (no wait for the next poll)", h2.n <= h0.n, { h0, h1, h2, st: await page.evaluate(() => ZONES.stats.uiReplace || 0) });
  ok("relbl no page error", errs.length === 0, errs);
  await ctx.close();
}

/* ---------- shots: the same state before and after (the picture set for T-57 and T-60) ---------- */
async function partShots(b) {
  for (const vp of [{ width: 390, height: 844 }, { width: 428, height: 926 }, { width: 360, height: 780 }]) {
    const { ctx, page } = await open(b, "gl", { vp, z: 16.6 });
    await shot(page, (WK ? "wk-" : "") + "map-" + vp.width);
    await ctx.close();
  }
}

(async () => {
  const b = await (WK ? pw.webkit : pw.chromium).launch(WK ? {} : launchOpts());
  const run = async (n, fn) => { if (!PARTS.includes(n)) return; try { await fn(b); } catch (e) { ok(n + " ran", false, String(e && e.stack).slice(0, 400)); } };
  const all = { faces: partFaces, ute: partUte, t57: partT57, card: partCard, head: partHead, miss: partMiss, relbl: partRelbl, shots: partShots };
  for (const n of PARTS) if (all[n]) await run(n, all[n]);
  await b.close();
  console.log("\nsweepG-pw: " + pass + " pass, " + fail + " fail");
  process.exit(fail ? 1 : 0);
})();
