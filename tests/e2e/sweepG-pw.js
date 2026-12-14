// sweepG-pw.js — lane sweepG (review13 lane G, map, 14 Dec 2026). Mocked Supabase; the GL map is the stub Mapbox
// (or the real one with MAPBOX_TEST_TOKEN); "fb" = the raster map (no token).
// usage: node sweepG-pw.js <port> [parts, comma list] [wk]     (wk = WebKit, iPhone 13 Pro Max)
//   faces  T-18: a friend's face on a bar = its own target → the person profile; 3+ friends = "Här nu" list; PN.pnav faces
//   ute    "Ute nu" row → the person profile (+ a separate "Visa på kartan" button)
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
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message.slice(0, 200)); });
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  if (mode === "gl") await page.waitForFunction(() => window.GLBARS && GLBARS.on() && window.BASEMAP && BASEMAP.isMapbox(), null, { timeout: 45000 }).catch(() => console.log("GL not on"));
  else await page.waitForFunction(() => window.__map && document.querySelectorAll(".pill, .cm").length > 2, null, { timeout: 30000 }).catch(() => console.log("no pins"));
  if (!o.toasts) await page.addStyleTag({ content: "#toasts{display:none !important}" }).catch(() => {});
  await wait(page, 2500);
  if (o.z !== null) await page.evaluate(([ll, z]) => { __map.closePopup(); __map.setView(ll, z, { animate: false }); }, [o.ll || [PITLL[0] - 0.0002, PITLL[1]], o.z || 17]);
  await page.waitForFunction(() => window.PN && PN.s && PN.s.beers && PN.s.beers.length >= 9, null, { timeout: 30000 }).catch(() => console.log("data late"));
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
const closeAll = (page) => page.evaluate(() => { try { __map.closePopup(); } catch (e) {} const c = document.getElementById("sheet-close"); const s = document.getElementById("sheet"); if (c && s && !s.hidden) c.click(); });

/* ---------- faces: T-18 ---------- */
async function partFaces(b) {
  // GL: Pitchers = 4 friends (3 faces + "+1"): every face part leads to the "Här nu" list; La Parma = Maja alone: her profile
  let { ctx, page, errs } = await open(b, "gl");
  const o = await mapOrigin(page);
  const pp = await page.evaluate((id) => GLBARS._parts ? GLBARS._parts(id) : null, PIT);
  const fp = pp ? pp.parts.filter((q) => /cm-face|cm-more/.test(q.sel)) : [];
  ok("T-18 GL: each face on the Pitchers pill is its own tap part (the 2 faces in the totals chip)", fp.filter((q) => /data-fi/.test(q.sel)).length === 2, pp && pp.parts.map((q) => q.sel));
  const dom = await page.evaluate((id) => { let el = null; __map.eachLayer((l) => { const c = l.options && l.options.olnuC; if (c && c.bar && String(c.bar.id) === id && l.getElement) el = l.getElement(); });
    return el ? [...el.querySelectorAll(".cm-faces [data-fi]")].map((e) => e.getAttribute("data-fi")) : null; }, PIT);
  ok("T-18 GL: the hidden marker has the face nodes the GL tap is sent to", dom && dom.length === 4, dom);
  const f0 = fp.find((q) => /data-fi="0"/.test(q.sel));
  if (f0) { await page.mouse.click(o.x + (f0.l + f0.r) / 2 - 3, o.y + (f0.t + f0.b) / 2); await wait(page, 1500); }
  let st = await sheetState(page);
  ok("T-18 GL: a tap on a face of a 4-friend bar opens 'Här nu' (not the bar card)", /Här nu/.test(st.title) && !st.pop && st.rows.length === 4, st);
  ok("T-18 'Här nu' lists the friends in face order (pins, then the check-in)", st.rows.length === 4 && /Ida/.test(st.rows[0]) && /Lisa/.test(st.rows[3]) && /Incheckad/.test(st.rows[3]), st.rows);
  await page.evaluate(() => { const r = document.querySelector("#sheet-body .sg-hn-row"); if (r) r.click(); }); await wait(page, 1500);
  st = await sheetState(page);
  ok("T-18 a 'Här nu' row opens that person's profile", /Ida/.test(st.pc), st);
  await closeAll(page); await wait(page, 600); await closeAll(page); await wait(page, 600);
  await page.evaluate((ll) => __map.setView(ll, 17, { animate: false }), [PARMA[0] - 0.0002, PARMA[1]]); await wait(page, 1500);
  const pm = await page.evaluate(() => { const v = GLBARS._view() || []; const x = v.find((q) => /Parma/.test(q.name || "")); return x ? GLBARS._parts(x.id) : null; });
  const mf = pm ? pm.parts.find((q) => /data-fi="0"/.test(q.sel)) : null;
  if (mf) { await page.mouse.click(o.x + (mf.l + mf.r) / 2, o.y + (mf.t + mf.b) / 2); await wait(page, 1500); }
  st = await sheetState(page);
  ok("T-18 GL: a tap on the one friend's face opens her profile (Maja), not the bar card", /Maja/.test(st.pc) && !st.pop, { st, mf });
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
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, pe: cs.pointerEvents, hitW: r.width + parseFloat(bf.left) * -1 + parseFloat(bf.right) * -1, pnav: !!f.querySelector(".pnav") || !!f.querySelector(".bm-av"), name: f.getAttribute("aria-label") }; });
  ok("T-18 raster: a face is a target (pointer events, a 44 px hit area)", df && df.pe === "auto" && df.hitW >= 44, df);
  ok("T-18 PNAV: a face with no character = the PN.pnav initial (not an empty disc)", df && df.pnav, df);
  if (df) { await page.mouse.click(df.x, df.y - 12); await wait(page, 1500); }
  st = await sheetState(page);
  ok("T-18 raster: a tap 12 px above the face (inside its 44 px area) opens the profile, not the bar card", /Maja/.test(st.pc) && !st.pop, st);
  ok("T-18 raster no page error", errs.length === 0, errs);
  await ctx.close();
}

/* ---------- ute: the "Ute nu" row = the person profile; the map is its own button ---------- */
async function partUte(b) {
  const { ctx, page, errs } = await open(b, "gl");
  await page.evaluate(() => ZONES.openOut()); await wait(page, 1500);
  const r0 = await page.evaluate(() => { const rows = [...document.querySelectorAll("#sheet-body .pn-un-row")], m = [...document.querySelectorAll("#sheet-body .zn-un-map")];
    const mr = m[0] && m[0].getBoundingClientRect();
    return { n: rows.length, names: rows.map((r) => r.querySelector(".ds-row-t span").textContent), maps: m.length, mw: mr ? Math.round(mr.width) : 0, mh: mr ? Math.round(mr.height) : 0, pnav: !!document.querySelector("#sheet-body .pn-un-av .pnav") }; });
  ok("Ute nu: friend rows + one 'Visa på kartan' button (44 px) per row", r0.n >= 3 && r0.maps === r0.n && r0.mw >= 44 && r0.mh >= 44, r0);
  ok("Ute nu: the row avatar is the PN.pnav token", r0.pnav, r0);
  const c0 = await page.evaluate(() => __map.getCenter());
  await page.evaluate(() => document.querySelector("#sheet-body .pn-un-row").click()); await wait(page, 1500);
  const st = await sheetState(page), c1 = await page.evaluate(() => __map.getCenter());
  ok("Ute nu: a row tap opens that person's profile (not close + pan)", st.pc && st.pc.indexOf(r0.names[0]) >= 0 && Math.abs(c0.lat - c1.lat) < 1e-6, { st, c0, c1, n: r0.names[0] });
  await page.evaluate(() => { const c = document.getElementById("sheet-close"); if (c) c.click(); }); await wait(page, 800);
  await page.evaluate(() => ZONES.openOut()); await wait(page, 1500);
  await page.evaluate(() => document.querySelector("#sheet-body .zn-un-map").click()); await wait(page, 2000);
  const st2 = await sheetState(page), c2 = await page.evaluate(() => __map.getCenter());
  ok("Ute nu: 'Visa på kartan' closes the sheet and flies to the friend", !st2.open && (Math.abs(c2.lat - c0.lat) > 1e-5 || Math.abs(c2.lng - c0.lng) > 1e-5), { st2, c0, c2 });
  ok("Ute nu no page error", errs.length === 0, errs);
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
  const all = { faces: partFaces, ute: partUte, shots: partShots };
  for (const n of PARTS) if (all[n]) await run(n, all[n]);
  await b.close();
  console.log("\nsweepG-pw: " + pass + " pass, " + fail + " fail");
  process.exit(fail ? 1 : 0);
})();
