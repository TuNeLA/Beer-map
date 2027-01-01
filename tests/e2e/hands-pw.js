// hands-pw.js — lane hands (1 Jan 2027). Mocked Supabase, stub Mapbox style (no token, no billed map load).
// usage: node hands-pw.js <port> [parts, comma list]
//   rail    T1-buttons 4 + 18: the touch area of the 6 round map buttons (52 px, no gap, out to the glass), right and left hand, 360 / 390 / 430 px
//   iphone  R12-design 6.1: the page ends 47 px too early on the Home Screen → ÖL! stands 34 px lower; Safari, Android and a healthy page do not change
// Old code: each part fails (see the checks).
const { H, launchOpts } = require("./map3-lib.js"); const { chromium } = require("playwright");
const PORT = process.argv[2] || 8909, PARTS = (process.argv[3] || "rail,iphone").split(",");
let pass = 0, fail = 0; const ok = (m, c, x) => { console.log((c ? "PASS " : "FAIL ") + m + (c || x === undefined ? "" : " " + JSON.stringify(x).slice(0, 900))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) }), wait = (p, ms) => p.waitForTimeout(ms);
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1";
const STYLE = { version: 8, name: "stub", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#6a6790" } }] };

// o: { vp, ua, seed: { key: value }, init, rpc: { name: (body, call nr) => answer }, q, map: false = no GL map }
async function open(b, o = {}) {
  const { ctx, page } = await H.ctxFor(b, o.vp || { width: 390, height: 844 }, Object.assign({ checkin: false }, o));
  await ctx.addInitScript((s) => { try { if (sessionStorage.getItem("hd")) return; sessionStorage.setItem("hd", "1"); Object.keys(s).forEach((k) => localStorage.setItem(k, s[k])); } catch (e) {} }, o.seed || {});
  if (o.init) await ctx.addInitScript(o.init);
  const calls = {};
  for (const [fn, f] of Object.entries(o.rpc || {}))
    await page.route(new RegExp("rest/v1/rpc/" + fn + "(\\?|$)"), (r) => { let a = {}; try { a = JSON.parse(r.request().postData() || "{}"); } catch (e) {} (calls[fn] = calls[fn] || []).push(a); return J(r, f(a, calls[fn].length)); });
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: o.map === false ? "" : "pk.mapstubmapstubmapstubmapstub.stub" }));
  await page.route(/^https:\/\/(api|events)\.mapbox\.com\//, (r) => /\/styles\/v1\//.test(r.request().url()) ? J(r, STYLE) : r.fulfill({ status: 204, body: "" }));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
    const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    try { const x = await fetch("http://127.0.0.1:" + PORT + p + u.search); await r.fulfill({ status: x.status, body: Buffer.from(await x.arrayBuffer()), headers: { "content-type": x.headers.get("content-type") || "text/html" } }); } catch (e) { r.abort().catch(() => {}); }
  });
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message.slice(0, 200)); });
  await page.goto("https://tunela.github.io/Beer-map/" + (o.q || ""), { waitUntil: "domcontentloaded", timeout: 60000 });
  return { ctx, page, errs, calls };
}
const mapOn = (page) => page.waitForFunction(() => window.GLBARS && GLBARS.on() && document.getElementById("pn-search") && document.getElementById("pn-tilt") && !document.getElementById("pn-tilt").hidden &&
  !document.getElementById("pn-splash") && window.__pnCalm === true, null, { timeout: 45000 }).catch(() => console.log("map late"));

/* ---------- rail: the touch area and the left hand ---------- */
const MEASURE = () => {
  const IDS = ["pn-ghost", "pn-evs", "pn-search", "btn-more", "pn-tilt", "btn-locate"], W = innerWidth, r = {}, miss = [];
  const hit = (x, y) => { const e = document.elementFromPoint(x, y), b = e && e.closest("button"); return b ? b.id : e ? e.id || e.className || e.tagName : "none"; };
  IDS.forEach((id) => { const q = document.getElementById(id).getBoundingClientRect(); r[id] = { l: q.left, t: q.top, r: q.right, b: q.bottom, x: (q.left + q.right) / 2, y: (q.top + q.bottom) / 2 }; });
  const want = (ids, x, y, what) => { const h = hit(x, y); if (ids.indexOf(h) < 0) miss.push(what + " of " + ids[0] + " hits " + h); };
  IDS.forEach((id) => { const q = r[id];
    [[-24, -24], [24, -24], [-24, 24], [24, 24]].forEach((d) => want([id], q.x + d[0], q.y + d[1], "corner " + d));
    want([id], q.x < W / 2 ? 1 : W - 1, q.y, "the edge of the glass"); want([id], q.x, q.b - 2, "the lower rim"); });
  [["pn-ghost", "pn-evs"], ["pn-evs", "pn-search"], ["pn-search", "btn-more"], ["pn-tilt", "btn-locate"]].forEach((p) => want(p, r[p[0]].x, (r[p[0]].b + r[p[1]].t) / 2, "the gap under"));
  // what you see does not lie on each other
  const box = [], see = (s) => { const e = document.querySelector(s); if (!e || e.hidden || !e.getClientRects().length || getComputedStyle(e).visibility === "hidden") return; const q = e.getBoundingClientRect(); if (q.width) box.push([s, q.left, q.top, q.right, q.bottom]); };
  IDS.map((i) => "#" + i).concat(["#live-count", ".ticker", "#pn-ikv2", ".bm-mblogo", "#btn-attrib", "#btn-other", "#btn-beer", "#btn-groups", "#prec-seg", "#btn-ikv"]).forEach(see);
  const over = []; box.forEach((a, i) => box.slice(i + 1).forEach((c) => { if (c[0] === "#btn-attrib" && a[0] === ".bm-mblogo") return;   // the tap box of the (i) lies over the wordmark when Annat is near (pnds.js ds44)
    if (a[1] < c[3] - 1 && a[3] > c[1] + 1 && a[2] < c[4] - 1 && a[4] > c[2] + 1) over.push(a[0] + " on " + c[0]); }));
  return { miss, over, left: IDS.every((i) => r[i].x < W / 2), right: IDS.every((i) => r[i].x > W / 2), w: r["pn-ghost"].r - r["pn-ghost"].l, n: box.length };
};
async function rail(b) {
  const { ctx, page, errs } = await open(b); await mapOn(page);
  for (const hand of ["right", "left"]) for (const w of [390, 360, 430]) {
    await page.evaluate((l) => { localStorage.setItem("olnu.lh", l ? "1" : "0"); document.documentElement.classList.toggle("pn-lh", l); window.dispatchEvent(new Event("resize")); }, hand === "left");
    await page.setViewportSize({ width: w, height: w === 360 ? 740 : w === 430 ? 932 : 844 }); await wait(page, 600);
    const m = await page.evaluate(MEASURE);
    ok(`${hand} hand, ${w} px: each round button takes the tap at its 4 corners (24 px out), at the glass edge, at its lower rim and in the gaps`, m.miss.length === 0, m.miss);
    ok(`${hand} hand, ${w} px: the column stands at the ${hand} edge, still 44 px wide, and nothing lies on another thing (${m.n} things)`, m[hand] && Math.round(m.w) === 44 && m.over.length === 0, m);
  }
  // the map knows on which side the buttons are (js/glhit.js uiPad): never the whole width as padding
  const pad = await page.evaluate(() => PN.glhit.uiPad(document.getElementById("map")));
  ok("left hand: the free part of the map starts to the right of the buttons", pad && pad.left > 50 && pad.left < 80 && pad.right === 0, pad);
  // the first 3 nights a word stands under each button: the column of word + button has no gap either
  await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => document.body.classList.add("mn-rail-lbl")); await wait(page, 300);
  const gaps = await page.evaluate(() => { const ids = ["pn-ghost", "pn-evs", "pn-search", "btn-more"], q = ids.map((i) => document.getElementById(i).getBoundingClientRect()), bad = [];
    for (let i = 0; i < 3; i++) for (let y = q[i].top; y < q[i + 1].bottom; y += 2) { const e = document.elementFromPoint(q[i].left + 22, y), b = e && e.closest("button"); if (!b || ids.indexOf(b.id) < 0) bad.push([ids[i], Math.round(y)]); } return bad; });
  ok("with the words under the buttons: no gap between them", gaps.length === 0, gaps);
  ok("no errors", errs.length === 0, errs); await ctx.close();
}

/* ---------- iphone: the real screen ---------- */
async function iphone(b) {
  const geo = (page) => page.evaluate(() => ({ on: document.documentElement.classList.contains("ios-short"), sab: getComputedStyle(document.documentElement).getPropertyValue("--sab").trim(), beer: document.getElementById("btn-beer").getBoundingClientRect().bottom, end: innerHeight }));
  const HOME = () => { Object.defineProperty(navigator, "standalone", { get: () => true }); Object.defineProperty(screen, "height", { get: () => 926 }); };
  const safe = async (ctx, page) => { const c = await ctx.newCDPSession(page); await c.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 47, topMax: 47, bottom: 34, bottomMax: 34, left: 0, leftMax: 0, right: 0, rightMax: 0 } }); await wait(page, 500); };
  const one = async (o) => { const { ctx, page } = await open(b, Object.assign({ map: false }, o)); await page.waitForFunction(() => window.PN && PN.s && !document.getElementById("pn-splash"), null, { timeout: 45000 }).catch(() => console.log("late")); await safe(ctx, page); return { ctx, page }; };
  let { ctx, page } = await one({ vp: { width: 428, height: 879 }, ua: IPHONE, init: HOME });
  const a = await geo(page); ok("13 Pro Max on the Home Screen (879 of 926 px): the class is on and the room for the home bar is 0", a.on && a.sab === "0px", a);
  await page.evaluate(() => { localStorage.setItem("olnu.iosfit", "0"); window.HANDS && HANDS.fit(); }); await wait(page, 300);
  const off = await geo(page); ok("switched off = as before; switched on = ÖL! stands 34 px lower", !off.on && off.sab === "34px" && Math.round(a.beer - off.beer) === 34, { a, off });
  await page.evaluate(() => { localStorage.removeItem("olnu.iosfit"); window.HANDS && HANDS.fit(); }); await wait(page, 300);
  // a sheet goes down to the glass: the page behind it (the band of 47 px) gets the colour of the sheet
  const col = () => page.evaluate(() => [getComputedStyle(document.documentElement).backgroundColor, getComputedStyle(document.getElementById("sheet")).backgroundColor]);
  const c0 = await col(); await page.evaluate(() => document.getElementById("btn-settings").click()); await page.waitForFunction(() => !document.getElementById("sheet").hidden, null, { timeout: 8000 }).catch(() => {}); await wait(page, 300);
  const c1 = await col(); ok("the band under an open sheet has the colour of the sheet, and the dark colour without one", c1[0] === c1[1] && c0[0] !== c1[0], { c0, c1 });
  // Apple repairs the bug: the page is as high as the screen → the class goes by itself
  await page.evaluate(() => document.getElementById("sheet-close").click()); await page.setViewportSize({ width: 428, height: 926 }); await wait(page, 700);
  const h = await geo(page); ok("a healthy page (926 of 926 px): no class, 34 px for the home bar", !h.on && h.sab === "34px", h); await ctx.close();
  for (const [name, o] of [["Safari with its bars", { vp: { width: 428, height: 879 }, ua: IPHONE, init: () => Object.defineProperty(screen, "height", { get: () => 926 }) }], ["Android", { vp: { width: 428, height: 879 }, init: () => Object.defineProperty(screen, "height", { get: () => 926 }) }]]) {
    const x = await one(o), g = await geo(x.page); ok(name + ": nothing changes", !g.on && g.sab === "34px", g); await x.ctx.close();
  }
}

(async () => {
  const b = await chromium.launch(launchOpts()), all = { rail, iphone };
  for (const p of PARTS) { const t = Date.now(); await all[p](b).catch((e) => ok(p + " crashed", false, String(e).slice(0, 300))); console.log(`  ${p} ${Math.round((Date.now() - t) / 1000)} s`); }
  console.log(`SUMMARY pass ${pass} fail ${fail}`); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
