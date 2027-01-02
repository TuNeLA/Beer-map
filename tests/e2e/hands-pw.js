// hands-pw.js — lane hands (1 Jan 2027). Mocked Supabase, stub Mapbox style (no token, no billed map load).
// usage: node hands-pw.js <port> [parts, comma list] [wk]     wk = WebKit, the iPhone engine (no map there: 5 of the 6 round buttons)
//   rail    T1-buttons 4 + 18: the touch area of the 6 round map buttons (52 px, no gap, out to the glass), right and left hand, 360 / 390 / 430 px
//   iphone  R12-design 6.1: the page ends 47 px too early on the Home Screen → ÖL! stands 34 px lower; Safari, Android and a healthy page do not change
//   start   T1-buttons 15: "Kör!" and "Fortsätt" (invite page) are grey but alive: "Skriv året med fyra siffror."; 18+ stays closed (more: safe-pw.js)
//   clock   T1-buttons 3: a tap on the ÖL! clock says when the pause ends; a hold opens the sheet as before
//   voice   T1-buttons 12: hold + lift = sent; slide away = thrown away (the old code SENT it); tap = Släng / Skicka; a phone call = thrown away; 5 s = it waits
//   checkin T1-buttons 1: "Checka in" has Ångra for 10 s, the group hears of it after that; the phone is locked = at once; Ångra = never
//   small   Göm min pin has no chevron · a new pop-up text takes no tap for 350 ms, Ångra stays 10 s · red numbers are said aloud · − and + at the
//           home zone slider · 52 px rows in the map hold menu · iPhone: each switch has the tick overlay and still turns once
//   link    T2-structure 8: /?ikvall=1 on a closed app opens its page before the 4 quiet seconds are over
// Old code: each part fails (see the checks).
const { H, launchOpts } = require("./map3-lib.js"); const { chromium, webkit } = require("playwright");
const WK = process.argv[4] === "wk", PORT = process.argv[2] || 8909, PARTS = (process.argv[3] || "rail,iphone,start,clock,voice,checkin,small,link").split(",");
let pass = 0, fail = 0; const ok = (m, c, x) => { console.log((c ? "PASS " : "FAIL ") + (WK ? "[wk] " : "") + m + (c || x === undefined ? "" : " " + JSON.stringify(x).slice(0, 900))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) }), wait = (p, ms) => p.waitForTimeout(ms);
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1";
const STYLE = { version: 8, name: "stub", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#6a6790" } }] };

// o: { vp, ua, seed: { key: value }, init, rpc: { name: (body, call nr) => answer }, q, map: false = no GL map }
async function open(b, o = {}) {
  if (WK) { o.map = false; o.ua = o.ua || IPHONE; }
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
  const go = (ms) => page.goto("https://tunela.github.io/Beer-map/" + (o.q || ""), { waitUntil: "domcontentloaded", timeout: ms });
  await go(35000).catch(() => go(60000));   // the first page of a browser can hang on a busy machine: once more
  return { ctx, page, errs, calls };
}
const mapOn = (page) => page.waitForFunction((wk) => (wk || (window.GLBARS && GLBARS.on() && document.getElementById("pn-tilt") && !document.getElementById("pn-tilt").hidden)) && document.getElementById("pn-search") &&
  !document.getElementById("pn-splash") && window.__pnCalm === true, WK, { timeout: 45000 }).catch(() => console.log("map late"));

/* ---------- rail: the touch area and the left hand ---------- */
const MEASURE = () => {
  const IDS = ["pn-ghost", "pn-evs", "pn-search", "btn-more", "pn-tilt", "btn-locate"].filter((i) => { const e = document.getElementById(i); return e && e.getClientRects().length; }), W = innerWidth, r = {}, miss = [];
  const hit = (x, y) => { const e = document.elementFromPoint(x, y), b = e && e.closest("button"); return b ? b.id : e ? e.id || e.className || e.tagName : "none"; };
  IDS.forEach((id) => { const q = document.getElementById(id).getBoundingClientRect(); r[id] = { l: q.left, t: q.top, r: q.right, b: q.bottom, x: (q.left + q.right) / 2, y: (q.top + q.bottom) / 2 }; });
  const want = (ids, x, y, what) => { const h = hit(x, y); if (ids.indexOf(h) < 0) miss.push(what + " of " + ids[0] + " hits " + h); };
  IDS.forEach((id) => { const q = r[id];
    [[-24, -24], [24, -24], [-24, 24], [24, 24]].forEach((d) => want([id], q.x + d[0], q.y + d[1], "corner " + d));
    want([id], q.x < W / 2 ? 1 : W - 1, q.y, "the edge of the glass"); want([id], q.x, q.b - 2, "the lower rim"); });
  [["pn-ghost", "pn-evs"], ["pn-evs", "pn-search"], ["pn-search", "btn-more"], ["pn-tilt", "btn-locate"]].filter((p) => r[p[0]] && r[p[1]]).forEach((p) => want(p, r[p[0]].x, (r[p[0]].b + r[p[1]].t) / 2, "the gap under"));
  // what you see does not lie on each other
  const box = [], see = (s) => { const e = document.querySelector(s); if (!e || e.hidden || !e.getClientRects().length || getComputedStyle(e).visibility === "hidden") return; const q = e.getBoundingClientRect(); if (q.width) box.push([s, q.left, q.top, q.right, q.bottom]); };
  IDS.map((i) => "#" + i).concat(["#live-count", ".ticker", "#pn-ikv2", ".bm-mblogo", "#btn-attrib", "#btn-other", "#btn-beer", "#btn-groups", "#prec-seg", "#btn-ikv"]).forEach(see);
  const over = []; box.forEach((a, i) => box.slice(i + 1).forEach((c) => { if (c[0] === "#btn-attrib" && a[0] === ".bm-mblogo") return;   // the tap box of the (i) lies over the wordmark when Annat is near (pnds.js ds44)
    if (a[1] < c[3] - 1 && a[3] > c[1] + 1 && a[2] < c[4] - 1 && a[4] > c[2] + 1) over.push(a[0] + " on " + c[0]); }));
  return { miss, over, left: IDS.every((i) => r[i].x < W / 2), right: IDS.every((i) => r[i].x > W / 2), w: r["pn-ghost"].r - r["pn-ghost"].l, n: box.length, ids: IDS.length };
};
async function rail(b) {
  const { ctx, page, errs } = await open(b); await mapOn(page);
  for (const hand of ["right", "left"]) for (const w of [390, 360, 430]) {
    await page.evaluate((l) => { localStorage.setItem("olnu.lh", l ? "1" : "0"); document.documentElement.classList.toggle("pn-lh", l); window.dispatchEvent(new Event("resize")); }, hand === "left");
    await page.setViewportSize({ width: w, height: w === 360 ? 740 : w === 430 ? 932 : 844 }); await wait(page, 600);
    const m = await page.evaluate(MEASURE);
    ok(`${hand} hand, ${w} px: each of the ${m.ids} round buttons takes the tap at its 4 corners (24 px out), at the glass edge, at its lower rim and in the gaps`, m.miss.length === 0 && m.ids === (WK ? 5 : 6), m.miss);
    ok(`${hand} hand, ${w} px: the column stands at the ${hand} edge, still 44 px wide, and nothing lies on another thing (${m.n} things)`, m[hand] && Math.round(m.w) === 44 && m.over.length === 0, m);
  }
  // the map knows on which side the buttons are (js/glhit.js uiPad): never the whole width as padding
  const pad = await page.evaluate(() => PN.glhit ? PN.glhit.uiPad(document.getElementById("map")) : null);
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

/* ---------- start: the grey buttons answer ---------- */
async function start(b) {
  const look = (page, sel) => page.evaluate((s) => { const g = [...document.querySelectorAll(s)].find((x) => /Kör|Fortsätt/.test(x.textContent)), m = document.querySelector(".sf-age-msg"), y = document.getElementById("sf-age-year"), q = m && m.getBoundingClientRect(), f = y && y.getBoundingClientRect();
    return { grey: !!g && g.getAttribute("aria-disabled") === "true", dead: !!g && g.disabled, line: m ? m.textContent : "", under: !!(q && f && q.top >= f.bottom && q.top - f.bottom < 30), frame: y ? getComputedStyle(y).outlineStyle : "", age: localStorage.getItem("olnu.age18"), toast: document.querySelectorAll("#toasts .toast").length, year: !!y }; }, sel);
  // page.click() waits for a button that is not grey, so: a real touch in the middle, when the button stands still and nothing lies on it
  // (a sheet slides in first, a pop-up text can lie over the lowest button for some seconds)
  const tap = async (page, q) => {
    const at = () => page.evaluate((q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, h = document.elementFromPoint(x, y); return { x, y, free: !!h && e.contains(h), on: h ? h.tagName + "." + h.className : "" }; }, q);
    let r = null, t = 0;
    for (; t < 90; t++) {
      await page.evaluate((q) => { const e = document.querySelector(q); if (e) e.scrollIntoView({ block: "center" }); }, q); await wait(page, 130);
      const n = await at(), still = !!r && !!n && n.free && Math.abs(r.x - n.x) + Math.abs(r.y - n.y) < 1; if (n && !n.free && t % 20 === 0) console.log("  over " + q + ": " + n.on); r = n; if (still) break;
    }
    if (r) await page.touchscreen.tap(r.x, r.y); else console.log("  not there: " + q);
  };
  const skip = (page) => page.evaluate(() => { const x = [...document.querySelectorAll("button, a")].find((e) => /utan att installera/i.test(e.textContent)); if (x) x.click(); });
  let { ctx, page, errs } = await open(b, { clean: true, map: false, rpc: { safety_state: () => ({ v: 1, age_ok: null, terms_ver: 1, terms_at: null, store: "off", blocks: 0, notices: [] }), set_age_ok: () => ({ age_ok: true }) } });
  await page.waitForFunction(() => document.getElementById("sf-age-year") || [...document.querySelectorAll("button, a")].some((e) => /utan att installera/i.test(e.textContent)), null, { timeout: 30000 }).catch(() => {}); await skip(page);
  await page.waitForSelector("#sf-age-year", { timeout: 15000 }).catch(() => {}); await wait(page, 400);
  const sel = "#intro-body button", s0 = await look(page, sel); ok("start page: Kör! is grey and alive", s0.grey && !s0.dead, s0);
  await tap(page, "#intro-body .btn-amber"); await wait(page, 300);
  const s1 = await look(page, sel); ok("a tap with no year: 'Skriv året med fyra siffror.' right under the year (four digits: lane groupslib), no toast, the page stays", s1.line === "Skriv året med fyra siffror." && s1.under && !s1.toast && s1.year && s1.age === null, s1);
  await page.fill("#sf-age-year", "1990"); await wait(page, 200);
  const s2 = await look(page, sel); ok("born 1990: the line says my age and asks if it is right, Kör! is amber, nothing is decided before the button", !s2.grey && /^Du fyller \d\d i år\. Stämmer det\?$/.test(s2.line) && s2.age === null, s2);
  await page.click("#intro-body .btn-amber"); await wait(page, 700);
  ok("… and Kör! goes on", await page.evaluate(() => !document.getElementById("sf-age-year"))); ok("no errors", errs.length === 0, errs); await ctx.close();
  // the invite page
  ({ ctx, page, errs } = await open(b, { clean: true, map: false, q: "?join=ABC234&by=Lisa", rpc: { link_preview: () => ({ ok: true, kind: "join", name: "Ludvika Lager", members: 6, ute: 3, faces: [] }), join_preview: () => ({ ok: true, name: "Ludvika Lager", members: 6, member: false, out: 3, faces: [] }), join_group: () => ({ id: "11111111-2222-3333-4444-555555555555", name: "Ludvika Lager", code: "ABC234" }) } }));
  await page.waitForSelector(".jn-joinbtn", { timeout: 30000 }).catch(() => {}); await page.fill("#jn-name", "Nisse").catch(() => {}); await page.click(".jn-joinbtn").catch(() => {}); await page.waitForSelector(".jn-age-go", { timeout: 8000 }).catch(() => {});
  await tap(page, ".jn-age-go"); await wait(page, 300);
  const j1 = await look(page, ".jn-age button"); ok("invite page: a tap on the grey Fortsätt says what is missing; no join yet", j1.grey && !j1.dead && j1.line === "Skriv året med fyra siffror." && j1.year && j1.age === null, j1);
  await page.fill("#sf-age-year", "1990").catch(() => {}); await wait(page, 200); await page.click(".jn-age-go").catch(() => {}); await wait(page, 1200);
  ok("invite page: born 1990 → Fortsätt goes on", await page.evaluate(() => !document.querySelector(".jn-age"))); ok("no errors", errs.length === 0, errs); await ctx.close();
  // the same rule for two other grey buttons: "Skicka inbjudan" and "Lägg till ställe"
  ({ ctx, page, errs } = await open(b, { map: false, rpc: { invite_create: () => ({ id: 1 }), suggest_place: () => ({ ok: true }) } }));
  await page.waitForFunction(() => window.INVITE && INVITE.openCreate && window.PN && PN.s && PN.s.authed && window.__pnCalm === true, null, { timeout: 45000 }).catch(() => console.log("late")); await wait(page, 600);
  await page.evaluate(() => INVITE.openCreate({ custom: true, lat: 60.1511, lng: 15.1876 })); await page.waitForSelector(".inv-pk-row input", { timeout: 15000 }).catch(() => {});
  const grey = (q) => page.evaluate((q) => { const g = document.querySelector(q), p = g && g.previousElementSibling; return { grey: !!g && g.getAttribute("aria-disabled") === "true" && !g.disabled, line: p && p.classList.contains("hd-over") ? p.textContent : "" }; }, q);
  const i0 = await grey(".inv-send"); await tap(page, ".inv-send"); await wait(page, 300); const i1 = await grey(".inv-send");
  await page.evaluate(() => document.querySelector(".inv-pk-row input").click()); await wait(page, 200); const i2 = await grey(".inv-send");
  ok("Skicka inbjudan with nobody chosen: grey, a tap says 'Välj minst en person.'; one chosen = the line goes, the button is on", i0.grey && i1.line === "Välj minst en person." && !i2.grey && !i2.line, { i0, i1, i2 });
  await page.evaluate(() => { document.getElementById("sheet-close").click(); }); await wait(page, 600); await page.evaluate(() => MAPMENU.addPlace ? MAPMENU.addPlace(60.151, 15.187) : 0); await wait(page, 900);
  const q = "#sheet-body .btn-green", m0 = await grey(q); await tap(page, q); await wait(page, 300); const m1 = await grey(q);
  ok("Lägg till ställe with nothing filled in: a tap says what is missing, nothing is sent", m0.grey && m1.line === "Välj en typ och skriv ett namn.", { m0, m1 }); ok("no errors", errs.length === 0, errs); await ctx.close();
}

/* ---------- clock: a tap on the wait answers ---------- */
async function clock(b) {
  const { ctx, page, errs, calls } = await open(b, { map: false, cooldown: true });
  await page.waitForFunction(() => document.getElementById("btn-beer").classList.contains("cooldown") && !document.getElementById("pn-splash") && window.PN && PN.s && PN.s.authed, null, { timeout: 45000 }).catch(() => console.log("late")); await wait(page, 800);
  await page.evaluate(() => { document.getElementById("toasts").innerHTML = ""; window.__n = 0; new MutationObserver((m) => m.forEach((x) => { window.__n += [...x.addedNodes].filter((n) => n.classList && n.classList.contains("toast")).length; })).observe(document.getElementById("toasts"), { childList: true }); });
  const at = await page.evaluate(() => { const r = document.getElementById("btn-beer").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, dis: document.getElementById("btn-beer").disabled, t: document.getElementById("beer-label").textContent }; });
  const cdp = await ctx.newCDPSession(page), finger = async (ms, dx) => { await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: at.x, y: at.y }] }); if (dx) { await wait(page, 40); await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: at.x + dx, y: at.y }] }); } await wait(page, ms); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); };
  const toasts = () => page.evaluate(() => [...document.querySelectorAll("#toasts .toast")].map((x) => x.textContent.replace(/\s+/g, " ").trim()));
  const posts = () => Object.keys(calls).filter((k) => /post_beer/.test(k)).length;
  await finger(60); await wait(page, 500); const t1 = await toasts();
  // merged with lane drinks: the button is not "disabled" in the pause any more, it answers by itself ('Ett glas vatten' stands beside the line)
  // lane drinks2 (2 Jan 2027, readers hands-g + drinks-f): only the time and the water. 'Glömt en dryck?' stands in Min kväll
  ok("a tap on the clock (" + at.t + "): one line, 'Paus till 21:47.' + 'Ett glas vatten', no drink is sent", t1.length === 1 && /^Paus till \d\d:\d\d\. ?Ett glas vatten$/.test(t1[0]) && posts() === 0, { at, t1 });
  const want = await page.evaluate((t) => { const m = /(\d+):(\d\d)/.exec(t); return U.timeHM(Date.now() + (m[1] * 60 + +m[2]) * 1000); }, await page.evaluate(() => document.getElementById("beer-label").textContent));
  ok("the time in the line is the end of the clock", t1.length === 1 && t1[0].indexOf(want) >= 0, { want, t1 });
  await finger(60); await wait(page, 400); ok("a new tap does not put a second line there", (await toasts()).length === 1, await toasts());
  await page.evaluate(() => { document.getElementById("toasts").innerHTML = ""; }); await finger(60, 40); await wait(page, 400); ok("a finger that slides over the clock is no tap", (await toasts()).length === 0, await toasts());
  await finger(1000); await wait(page, 900); const sh = await page.evaluate(() => ({ open: !document.getElementById("sheet").hidden, t: document.getElementById("sheet-title").textContent, n: document.querySelectorAll("#toasts .toast").length }));
  ok("a hold still opens 'Glömt en dryck?', with no line", sh.open && /Glömt/.test(sh.t) && sh.n === 0, sh);
  ok("no errors", errs.length === 0, errs); await ctx.close();
}

/* ---------- voice: the finger on the microphone ---------- */
const GID = "11111111-2222-3333-4444-555555555555";
async function voice(b) {
  const { ctx, page, errs, calls } = await open(b, { map: false, rpc: { post_voice: (a, n) => ({ id: n, left: 9 }), group_voices: () => [] } });
  await ctx.grantPermissions(["microphone", "geolocation"]).catch(() => {});
  await page.waitForFunction(() => window.SOCIAL && SOCIAL.openChat && window.PN && PN.s && PN.s.authed && window.__pnCalm === true, null, { timeout: 45000 }).catch(() => console.log("late"));
  await page.evaluate((g) => { localStorage.setItem("olnu.terms", "1"); if (window.SAFETY) SAFETY.needTerms = () => false; SOCIAL.openChat({ id: g, name: "Ludvika Lager" }); }, GID); await page.waitForSelector(".af-mic", { timeout: 15000 }).catch(() => {}); await wait(page, 900);
  const at = await page.evaluate(() => { const r = document.querySelector(".af-mic").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }), cdp = await ctx.newCDPSession(page);
  const t = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" || type === "touchCancel" ? [] : [{ x: x == null ? at.x : x, y: y == null ? at.y : y }] });
  const posts = () => (calls.post_voice || []).length, look = () => page.evaluate(() => { const r = document.querySelector(".vr-bar"), m = document.querySelector(".af-mic"); return { bar: r ? r.innerText.replace(/\s+/g, " ").trim() : "", btn: r ? [...r.querySelectorAll("button")].map((x) => x.textContent + " " + Math.round(x.getBoundingClientRect().height) + (x.scrollWidth > x.clientWidth + 1 ? " cut" : "") + (/^rgb\(245, 166, 35\)/.test(getComputedStyle(x).backgroundColor) ? " amber" : "")) : [], rec: m.classList.contains("rec"), bin: !!m.querySelector(".vr-bin svg"), toast: [...document.querySelectorAll("#toasts .toast")].map((x) => x.textContent.trim()).join(" | ") }; });
  const clear = () => page.evaluate(() => { document.getElementById("toasts").innerHTML = ""; });
  const recOn = () => page.waitForFunction(() => document.querySelector(".af-mic").classList.contains("rec"), null, { timeout: 6000 }).catch(() => console.log("  no recording"));
  // 1. hold, slide 80 px up, lift
  await t("touchStart"); await recOn(); await wait(page, 700); const v0 = await look(); await t("touchMove", at.x, at.y - 30); await t("touchMove", at.x, at.y - 80); await wait(page, 150); const v1 = await look(); await t("touchEnd"); await wait(page, 900); const v2 = await look();
  ok("hold: a line over the field says how to throw it away", /Dra för att slänga/.test(v0.bar) && /\d s/.test(v0.bar), v0);
  ok("80 px away: the button is a bin and the line says 'Släpp för att slänga'", v1.bin && /Släpp för att slänga/.test(v1.bar), v1);
  ok("lift out there: NOTHING is sent, 'Slängt.', the line is gone", posts() === 0 && /Slängt/.test(v2.toast) && !v2.bar && !v2.rec, { n: posts(), v2 });
  // 2. slide out and back, lift on the button
  await clear(); await t("touchStart"); await recOn(); await wait(page, 500); await t("touchMove", at.x - 90, at.y); await wait(page, 120); await t("touchMove", at.x - 10, at.y); await wait(page, 250); const v3 = await look(); await t("touchEnd"); await wait(page, 1200);
  ok("slide out and back: it records on, and the lift on the button sends it once", !v3.bin && v3.rec && posts() === 1, { n: posts(), v3 });
  // 3. a short tap = two buttons; Släng, then Skicka
  await clear(); await t("touchStart"); await wait(page, 70); await t("touchEnd"); await recOn(); await wait(page, 400); const v4 = await look();
  ok("a short tap: it records on with Släng and Skicka (44 px, the words are not cut, Skicka is amber); the click of that same tap presses none of them, nothing is sent", v4.btn.length === 2 && /^Släng 4[4-9]$/.test(v4.btn[0]) && /^Skicka 4[4-9] amber$/.test(v4.btn[1]) && posts() === 1, v4);
  await page.click(".vr-no").catch(() => {}); await wait(page, 700); ok("… Släng: nothing is sent", posts() === 1 && !(await look()).bar, { n: posts() });
  await clear(); await t("touchStart"); await wait(page, 70); await t("touchEnd"); await recOn(); await wait(page, 900); await page.click(".vr-yes").catch(() => {}); await wait(page, 1200); ok("… Skicka: it is sent once", posts() === 2, { n: posts() });
  // 4. the phone takes the finger away (a call comes in)
  await clear(); await t("touchStart"); await recOn(); await wait(page, 800); await t("touchCancel"); await wait(page, 900); ok("a phone call: thrown away, never sent", posts() === 2 && !(await look()).rec, { n: posts(), v: await look() });
  // 5. more than 5 s: the recording is full and waits for the finger
  await clear(); await t("touchStart"); await recOn(); await wait(page, 5600); const v5 = await look(), n5 = posts(); await t("touchEnd"); await wait(page, 1200);
  ok("after 5 s it waits ('Släpp för att skicka'), and the lift sends it", n5 === 2 && /Släpp för att skicka/.test(v5.bar) && posts() === 3, { n5, n: posts(), v5 });
  ok("no errors", errs.length === 0, errs); await ctx.close();
}

/* ---------- checkin: Ångra for 10 s, then the group hears of it ---------- */
async function checkin(b) {
  let nr = 0, mine = null, late = null;   // late = an answer of the server that was already on its way at "Ångra"
  const { ctx, page, errs, calls } = await open(b, { map: false, rpc: { check_out: () => { late = mine; mine = null; return { ok: true }; }, live_checkins: () => { const x = late || mine; late = null; return x ? [x] : []; },
    check_in: (a) => { mine = { bar_id: a.p_bar_id, bar_name: a.p_bar_name, lat: a.p_lat, lng: a.p_lng, name: "Anton", is_mine: true, is_friend: false, created_at: new Date().toISOString() }; return { ok: true, bar_name: a.p_bar_name }; } } }), sent = [];
  await page.route(/functions\/v1\/notify-group/, (r) => { let a = {}; try { a = JSON.parse(r.request().postData() || "{}"); } catch (e) {} if (a.event === "checkin") sent.push({ bar: a.bar, at: Date.now() }); return J(r, {}); });
  await page.waitForFunction(() => window.PN && PN.s && PN.s.authed && PN.doCheckin && window.__pnCalm === true && PN.s.client && PN.s.client.functions, null, { timeout: 45000 }).catch(() => console.log("late"));
  await page.evaluate(() => { PN.PUSH_ON = true; });   // the link of app-checkin.js was read at start: see pushOn below
  const pushOn = await page.evaluate(() => !!(window.PNTEST_PUSH || PN.PUSH_ON));
  const press = async () => { nr++; await page.evaluate((i) => { localStorage.removeItem("olnu.checkin"); document.getElementById("toasts").innerHTML = ""; const h = document.createElement("div"); h.id = "ci-test" + i; h.innerHTML = PN.checkinBtnHTML({ id: "n3472634175", name: "Pitchers", lat: 60.14997, lng: 15.18679 }); document.body.appendChild(h); PN.doCheckin(h.querySelector(".ci-btn")); }, nr); await wait(page, 500); return Date.now(); };
  const st = () => page.evaluate(() => ({ here: !!localStorage.getItem("olnu.checkin"), toast: [...document.querySelectorAll("#toasts .toast")].map((x) => x.textContent.replace(/\s+/g, " ").trim()).join(" | "), undo: [...document.querySelectorAll("#toasts .toast .btn")].map((x) => x.textContent).join() }));
  const undo = () => page.evaluate(() => { const x = [...document.querySelectorAll("#toasts .toast .btn")].find((e) => e.textContent === "Ångra"); if (x) x.click(); return !!x; });
  await press(); const c0 = await st(); ok("Checka in: checked in at once, one TRUE line with 'Ångra'", c0.here && c0.undo === "Ångra" && /^Incheckad på Pitchers\. Gruppen får veta om 10 s\./.test(c0.toast), c0);
  await wait(page, 4500); const asks = () => (calls.live_checkins || []).length, a0 = asks(), hit = await undo(); await wait(page, 700); const c1 = await st();
  for (let i = 0; i < 30 && asks() === a0; i++) await wait(page, 200); await wait(page, 400); c1.here = c1.here || (await st()).here; c1.asks = asks() - a0;
  ok("Ångra after 5 s: not checked in any more (also when an old answer of the server comes in after it), the server hears it, one calm line", hit && !c1.here && c1.asks > 0 && (calls.check_out || []).length === 1 && /Ångrat\. Gruppen får inget veta\./.test(c1.toast), { c1, out: calls.check_out });
  await wait(page, 6500); ok("… and the group never hears of it", sent.length === 0, sent);
  const t1 = await press(); await wait(page, 7000); const early = sent.length, c2 = await st(); await wait(page, 5500);
  ok("no Ångra: the line stays for 10 s and the group hears of it once, after about 10 s (not at once)", early === 0 && c2.undo === "Ångra" && (pushOn ? sent.length === 1 && sent[0].at - t1 > 8000 && sent[0].bar === "Pitchers" : true), { pushOn, early, sent: sent.map((x) => x.at - t1), c2 });
  const n0 = sent.length; await press(); await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" }); document.dispatchEvent(new Event("visibilitychange")); }); await wait(page, 700);
  ok("the phone is locked before that: it goes at that moment", pushOn ? sent.length === n0 + 1 : true, { pushOn, n: sent.length - n0 });
  ok("no errors", errs.length === 0, errs); await ctx.close();
}

/* ---------- small ---------- */
async function small(b) {
  let { ctx, page, errs } = await open(b, { map: false });
  await page.waitForFunction(() => window.PN && PN.s && PN.s.authed && PN.s.firstLoadDone && window.__pnCalm === true && window.PNVIS && window.HOMEZONE, null, { timeout: 45000 }).catch(() => console.log("late")); await wait(page, 800);
  // Göm min pin
  await page.evaluate(() => PNVIS.open()); await wait(page, 900);
  const g = await page.evaluate(() => { const r = document.querySelector(".mn-vis-hide"), h = document.querySelector(".mn-vis-home"); return { row: !!r, chev: !!(r && r.querySelector(".ds-chev")), word: r ? (r.querySelector(".hd-do") || {}).textContent : "", home: !!(h && h.querySelector(".ds-chev")) }; });
  ok("Göm min pin acts at once: no chevron, the word 'Göm'; a row that opens more keeps its chevron", g.row && !g.chev && g.word === "Göm" && g.home, g);
  await page.evaluate(() => document.getElementById("sheet-close").click()); await wait(page, 600);
  // a new pop-up text: no tap in the first 350 ms; Ångra stays 10 s
  const pop = (label, ms) => page.evaluate(([label, ms]) => { window.__hit = 0; document.getElementById("toasts").innerHTML = ""; PN.toast("Text " + Math.random(), { id: "t" + Math.random(), ms, action: { label, fn: () => { window.__hit++; }, stay: true } });
    const b = document.querySelector("#toasts .toast .btn"), r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(e && e.closest(".btn") === b); }, [label, ms]);   // does a tap hit its button right now?
  const where = () => page.evaluate(() => { const r = document.querySelector("#toasts .toast .btn").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  const h0 = await pop("Visa", 9000); await wait(page, 600); const p1 = await where(); await page.mouse.click(p1[0], p1[1]); const h1 = await page.evaluate(() => window.__hit);
  ok("a pop-up text that has just come takes no tap; 0.6 s later it does", h0 === false && h1 === 1, { h0, h1 });
  await page.evaluate(() => { window.__tm = []; const s = window.setTimeout; window.setTimeout = function (f, ms) { window.__tm.push(ms); return s.apply(window, arguments); }; }); await pop("Ångra", 5000); await pop("Visa", 5000);
  const tm = await page.evaluate(() => window.__tm.filter((x) => x === 10000 || x === 5000)); ok("Ångra stays 10 s, another button as long as its caller says", tm.indexOf(10000) >= 0 && tm.indexOf(5000) > tm.indexOf(10000), tm);
  // the red numbers are said aloud
  const nm = await page.evaluate(() => { const g = document.getElementById("btn-groups"); g.setAttribute("data-ib", "1"); HANDS.groupsName(); const a = g.getAttribute("aria-label"); g.setAttribute("data-ib", "3"); PN.updateCounts(); const c = g.getAttribute("aria-label"); g.removeAttribute("data-ib"); HANDS.groupsName(); return [a, c, g.getAttribute("aria-label")]; });
  ok("Grupper: the red number is in the spoken name", /1 nytt i inkorgen$/.test(nm[0]) && /3 nya i inkorgen$/.test(nm[1]) && !/inkorgen/.test(nm[2]) && /^Grupper|^Gäng/.test(nm[2]), nm);
  const ev = await page.evaluate(async () => { const e = document.getElementById("pn-evs"), b = document.querySelector("#btn-evs .evs-badge"); if (!e || !b) return null; const was = [b.hidden, b.textContent]; b.hidden = false; b.textContent = "2"; dispatchEvent(new Event("resize")); await new Promise((r) => setTimeout(r, 300)); const a = e.getAttribute("aria-label"); b.hidden = was[0]; b.textContent = was[1]; return a; });
  ok("the calendar: its red dot is in the spoken name", ev === null || ev === "Event ikväll, något nytt", ev);
  // − and + at the slider
  await page.evaluate(() => HOMEZONE.open()); await page.waitForSelector("#hz-r", { timeout: 8000 }).catch(() => {}); await wait(page, 700);
  const hz = await page.evaluate(() => { const r = document.getElementById("hz-r"), s = [...document.querySelectorAll(".hd-step")], v = () => document.querySelector(".hz2-rv").textContent, a = v(); s[1].click(); const b = v(); s[0].click(); const c = v(); r.value = r.min; r.dispatchEvent(new Event("input")); const q = s.map((x) => x.getBoundingClientRect()), body = document.getElementById("sheet-body");
    return { n: s.length, names: s.map((x) => x.getAttribute("aria-label")), a, b, c, low: s[0].disabled, w: q.map((x) => Math.round(x.width) + "x" + Math.round(x.height)), track: Math.round(r.getBoundingClientRect().width), fits: body.scrollHeight <= body.clientHeight + 1, over: document.documentElement.scrollWidth > innerWidth }; });
  ok("home zone: − and + (44 px) give the next step, and everything still fits on one screen", hz.n === 2 && hz.names.join() === "Mindre område,Större område" && hz.a !== hz.b && hz.a === hz.c && hz.low && hz.w.every((x) => x === "44x44") && hz.track > 90 && hz.fits && !hz.over, hz);
  await page.evaluate(() => document.getElementById("sheet-close").click()); await wait(page, 500);
  // the menu after a hold on the map
  const lp = await page.evaluate(async () => { MAPMENU.open({ lat: 60.1511, lng: 15.1876 }); await new Promise((r) => setTimeout(r, 700)); return [...document.querySelectorAll(".lp-b")].map((x) => Math.round(x.getBoundingClientRect().height)); });
  ok("the menu after a hold on the map: each row is 52 px or more", lp.length >= 2 && lp.every((h) => h >= 52), lp); ok("no errors", errs.length === 0, errs); await ctx.close();
  // iPhone: the tick overlay on the switches: a real tap turns the switch once
  ({ ctx, page, errs } = await open(b, { map: false, ua: IPHONE }));
  await page.waitForFunction(() => window.PN && PN.s && PN.s.authed && window.__pnCalm === true, null, { timeout: 45000 }).catch(() => console.log("late")); await wait(page, 500);
  await page.evaluate(() => document.getElementById("btn-settings").click()); await wait(page, 900); await page.evaluate(() => document.querySelector('.pf-tabs [data-pf="s"]').click()); await wait(page, 900); await page.evaluate(() => document.querySelector(".set-r-notis").click()); await wait(page, 1200);
  const sw = await page.evaluate(() => { const r = [...document.querySelectorAll("#sheet-body .toggle-row")].find((x) => x.getClientRects().length && /^Ljud/.test(x.textContent.trim())), s = r && r.querySelector(".switch"), i = s && s.querySelector("[data-haptic]"); if (!s) return null; s.id = "hd-sw"; s.scrollIntoView({ block: "center" }); const q = s.getBoundingClientRect(), o = i && i.getBoundingClientRect(); return { on: s.getAttribute("aria-checked"), over: !!i, w: o && Math.round(o.width), h: o && Math.round(o.height), x: q.left + q.width / 2, y: q.top + q.height / 2, rows: document.querySelectorAll(".ds-row > [data-haptic]").length }; });
  // an open page rests: on 1 January the "(c) OpenStreetMap" of "Om appen" was drawn again every 80 ms (js/pnds.js), and the overlay never came
  const rests = await page.evaluate(() => new Promise((res) => { let last = performance.now(), n = 0; const t0 = last, mo = new MutationObserver((l) => { n += l.length; last = performance.now(); }); mo.observe(document.getElementById("sheet"), { childList: true, subtree: true, characterData: true });
    const iv = setInterval(() => { const t = performance.now(); if (t - last > 600 || t - t0 > 5000) { clearInterval(iv); mo.disconnect(); res({ rest: t - last > 600, n }); } }, 50); }));
  ok("an open settings page comes to rest: nothing in it is drawn again and again", rests.rest, rests);
  if (sw) { await page.touchscreen.tap(sw.x, sw.y); await wait(page, 400); }
  const on1 = await page.evaluate(() => (document.getElementById("hd-sw") || { getAttribute() {} }).getAttribute("aria-checked"));
  ok("iPhone: a switch has the tick overlay (60 x 48, only on the switch, not on a row), and a tap turns it once", sw && sw.over && sw.w === 60 && sw.h === 48 && sw.rows === 0 && on1 !== sw.on, { sw, on1 }); ok("no errors", errs.length === 0, errs); await ctx.close();
}

/* ---------- link: a push opens its page at once ---------- */
// Nobody touches the phone after a push. Playwright runs each page.evaluate as the finger of a user (the mocked server uses it too), and CALM never holds
// a page that a finger asked for: so userActivation says "no finger" here, as on a real phone. Without this the old code is green.
async function link(b) {
  const WATCH = () => { Object.defineProperty(Navigator.prototype, "userActivation", { configurable: true, get: () => ({ isActive: false, hasBeenActive: false }) });
    const t = setInterval(() => { const s = document.getElementById("sheet"); if (window.CALM && !window.__c0) window.__c0 = performance.now(); if (window.PN && PN.s && PN.s.authed && !window.__auth) window.__auth = performance.now(); if (s && !s.hidden) { window.__open = performance.now(); window.__title = document.getElementById("sheet-title").textContent.trim(); clearInterval(t); } }, 20); };
  for (const [q, title] of [["?ikvall=1", /Gänget ikväll/], ["?friends=1", /./]]) {
    const { ctx, page, errs } = await open(b, { map: false, q, init: WATCH }); await wait(page, 7000);
    await page.waitForFunction(() => window.__open, null, { timeout: 30000 }).catch(() => {});
    const r = await page.evaluate(() => ({ c0: Math.round(window.__c0), auth: Math.round(window.__auth || 0), open: Math.round(window.__open || 0), t: window.__title })), after = r.open - r.c0;
    const slow = r.auth - r.c0 > 3000;   // a very slow machine: the session came after the quiet seconds, so the wait cannot be seen
    ok(`/${q}: "${r.t}" opens ${after} ms after the start, not after the 4 quiet seconds` + (slow ? " (slow machine: not measured)" : ""), !!r.open && title.test(r.t) && (slow || after < 3900), r); ok("no errors", errs.length === 0, errs); await ctx.close();
  }
}

(async () => {
  const b = WK ? await webkit.launch() : await chromium.launch(launchOpts(["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])), all = { rail, iphone, start, clock, voice, checkin, small, link };
  for (const p of PARTS) { const t = Date.now(); await all[p](b).catch((e) => ok(p + " crashed", false, String(e).slice(0, 300))); console.log(`  ${p} ${Math.round((Date.now() - t) / 1000)} s`); }
  console.log(`SUMMARY pass ${pass} fail ${fail}`); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
