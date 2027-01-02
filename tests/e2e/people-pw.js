// people-pw.js — lane people (1 Jan 2027, research R1 6.1 / 6.3 / 6.4, T6 S3): my friends are the main thing on the map.
//   size   zoom 14: two friends 300 m apart = two faces (before: one number), faces under the town lantern, a stranger = a dot of 18 px
//   tap    the 2nd face = the 2nd friend (bar row, town lantern, row of free friends); "+N" = the list; 44 px around a dot
//   card   a card is open: my friends at that bar stand between the LIVE line and the card (lane crowd, 2 Jan)
//   since  "20 min" for a check-in here, "ute sen" when only the night is known, never on a rough place; names from zoom 14.5
//   land   a friend new at a bar in the next poll = ONE face that falls + ONE tag, then the row has one face more; the third friend = the
//          lamp once; 12 at once = 3 landings at most; not over a sheet; reduced motion / store build: no fall, the tag stays
//   move   a free friend glides (many small steps), a rough one does not; one who goes fades away
// Real Mapbox GL with MAPBOX_TEST_TOKEN (CI), else a stub style. usage: node people-pw.js <port> [parts regex]   Pictures: out/ui1-shots/people-*.png
const { H, TOKEN, launchOpts } = require("./map3-lib.js"); const { chromium } = require("playwright"); const fs = require("fs");
const PORT = process.argv[2], ONLY = new RegExp(process.argv[3] || "."), DIR = require("./env.js").OUT + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x === undefined || c ? "" : " " + JSON.stringify(x).slice(0, 700))); c ? pass++ : fail++; };
const wait = (p, ms) => p.waitForTimeout(ms), J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const STYLE = { version: 8, name: "stub", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#2b3260" } }] };
const PIT = "n3472634175", PAR = "x-la-parma-ludvika", BL = { [PIT]: [60.14997, 15.18679], [PAR]: [60.15124, 15.18797] }, AWAY = [60.1452, 15.1745];
const iso = (m) => new Date(Date.now() - m * 60e3).toISOString();
const P = (id, ll, f, o = {}) => ({ id, lat: ll[0], lng: ll[1], beer_count: o.n || 2, precise: o.precise !== false, created_at: iso(o.m == null ? 70 : o.m), is_mine: !!o.mine, friend_name: f || null, skal_count: 0, i_skaled: false, shot_count: 0 });
const CI = (bar, f, m) => ({ bar_id: bar, bar_name: bar === PIT ? "Pitchers" : "La Parma Pub & Restaurang", lat: BL[bar][0], lng: BL[bar][1], name: f, is_mine: false, is_friend: true, created_at: iso(m) });
const folk = (bar, n, id) => Array.from({ length: n }, (_, i) => P(id + i, BL[bar]));
async function open(b, o = {}) {
  const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { reduced: !!o.reduced, checkin: false, noSW: true });
  const S = { beers: o.beers || [], cis: o.cis || [] };
  await ctx.setGeolocation({ latitude: AWAY[0], longitude: AWAY[1] });
  if (o.store) await ctx.addInitScript(() => { try { sessionStorage.setItem("olnu.store", "1"); } catch (e) {} });
  await page.route(/rest\/v1\/rpc\/live_beers/, (r) => J(r, S.beers)); await page.route(/rest\/v1\/rpc\/live_checkins/, (r) => J(r, S.cis)); await page.route(/rest\/v1\/rpc\/(live_others|heat_points)/, (r) => J(r, []));
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN || "pk.mapstubmapstubmapstubmapstub.stub" }));
  if (!TOKEN) await page.route(/^https:\/\/(api|events)\.mapbox\.com\//, (r) => /\/styles\/v1\//.test(r.request().url()) ? J(r, STYLE) : r.fulfill({ status: 204, body: "" }));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    try { const x = await fetch("http://127.0.0.1:" + PORT + p + u.search); await r.fulfill({ status: x.status, body: Buffer.from(await x.arrayBuffer()), headers: { "content-type": x.headers.get("content-type") || "text/html" } }); } catch (e) { r.abort().catch(() => {}); } });
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message.slice(0, 200)); }); page.on("console", (m) => { if (/olnu (landing|glmap|onPoll)/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await page.goto("https://tunela.github.io/Beer-map/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => window.GLBARS && GLBARS.on() && PN.s && PN.s.firstLoadDone, null, { timeout: 45000 }).catch(() => console.log("GL not on"));
  await page.addStyleTag({ content: "#toasts,#dl-cap,.dl-empty,.takeover,.mx-pop{display:none !important}" }).catch(() => {});
  // a spy on the one door of a face tap (app-crowd.js mapFaces): which friend, or the list. And a log of what the landing puts on the map
  await page.evaluate(() => { window.__gm = () => BASEMAP.mapbox().getMapboxMap(); window.__tap = []; PN.mapFaces = function (fr, i) { __tap.push(i < 0 || i >= fr.length ? "list " + fr.length : fr[i].name); return true; };
    window.__ld = { face: 0, tag: [], lamp: 0, out: 0, drop: 0, say: 0, max: 0 }; const seen = {}, C = __map.getContainer();   // one count for each element
    const q = (k, s, fn) => C.querySelectorAll(s).forEach((e) => { const w = seen[k] = seen[k] || new WeakSet(); if (!w.has(e)) { w.add(e); fn ? fn(e) : __ld[k]++; } });
    const look = () => { q("face", ".ld-at:not(.ld-out) > .ld-f"); q("lamp", ".ld-lamp"); q("out", ".ld-out"); q("drop", ".pn-p.ld-in"); q("say", ".pn-p.ld-say"); q("tag", ".ld-tag", (e) => __ld.tag.push(e.textContent)); __ld.max = Math.max(__ld.max, C.querySelectorAll(".ld-at:not(.ld-out) > .ld-f").length); };
    new MutationObserver(look).observe(C, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] }); });
  return { ctx, page, errs, S };
}
const rest = async (page) => { await page.evaluate(() => new Promise((res) => { const g = __gm(), t = setTimeout(res, 6000); g.once("idle", () => { clearTimeout(t); res(); }); g.triggerRepaint(); })); await wait(page, 400); };
const view = async (page, ll, z) => { await page.evaluate(([l, z]) => { __map.closePopup(); __map.setView(l, z, { animate: false }); }, [ll, z]); await wait(page, 700); await rest(page); };
const shot = (page, n) => page.screenshot({ path: DIR + "people-" + n + ".png" }).catch(() => {});
const poll = async (page, S) => { const k = (l) => l.map((b) => b.id + ":" + b.lat + "," + b.lng).sort().join("|"), want = k(S.beers);   // js/smooth.js gives a read answer again for 3 s: ask until the map has the new data
  for (let i = 0; i < 12; i++) { await page.evaluate(() => PN.refresh()); if (await page.evaluate(() => PN.s.beers.map((b) => b.id + ":" + b.lat + "," + b.lng).sort().join("|")) === want) return; await wait(page, 600); } console.log("poll: no new data"); };
const at = (page, id, sel) => page.evaluate(([id, sel]) => { const c = __map.getContainer().getBoundingClientRect(), gid = Object.keys(GLBARS._crowds()).find((g) => GLBARS._crowds()[g].ids.includes(id)), v = GLBARS._parts(gid || id); if (!v) return null;
  const q = v.parts.filter((x) => x.sel.includes(sel)).pop(); return q ? { x: c.left + (q.l + q.r) / 2, y: c.top + (q.t + q.b) / 2, w: q.r - q.l } : null; }, [id, sel]);
const faces = (page, id) => page.evaluate((id) => { const v = GLBARS._parts(id); return v ? v.parts.filter((x) => /data-fi/.test(x.sel) && Math.abs((x.r - x.l) - (x.b - x.t)) < 0.5).length + (v.parts.some((x) => /cm-more/.test(x.sel)) ? 100 : 0) : -1; }, id);
// the DOM face that falls and the face in the picture that takes its place: how far from each other (px)
const gap = (page, id, name) => page.evaluate(([id, name]) => { const e = document.querySelector(".ld-at:not(.ld-out) > .ld-f"); if (!e) return -1; const a = e.parentElement.getBoundingClientRect(), c = __map.getContainer().getBoundingClientRect(), cr = GLBARS._crowds(), g = Object.keys(cr).find((k) => cr[k].ids.includes(id)), v = GLBARS._parts(g || id);
  const i = g ? cr[g].known.findIndex((f) => f.name === name) : (v.row.find((f) => f.name === name) || {}).fi, q = v.parts.filter((x) => x.sel.includes('data-fi="' + i + '"') && Math.abs((x.r - x.l) - (x.b - x.t)) < 0.5)[0]; return q ? +Math.hypot(a.left - c.left - (q.l + q.r) / 2, a.top - c.top - (q.t + q.b) / 2).toFixed(1) : -2; }, [id, name]);
const landed = (page) => page.waitForFunction(() => !Object.keys(PN.bordet._held).length, null, { timeout: 4000, polling: 50 }).catch(() => {});
const ready = async (page) => { await page.waitForFunction(() => performance.now() > 10500 && !document.documentElement.classList.contains("map-moving"), null, { timeout: 30000 }).catch(() => {}); await page.evaluate(() => { PN.popq._reset(); const s = __ld; s.face = s.lamp = s.out = s.drop = s.say = s.max = 0; s.tag = []; }); };

async function sizes(b) {
  const { ctx, page, errs, S } = await open(b, { beers: [P(1, [60.1478, 15.1840], "Oskar"), P(2, [60.1492, 15.1888], "Lisa"), P(3, [60.1462, 15.1801]), P(4, [60.1482, 15.1842], "Ida", { precise: false, m: 30 })] });
  await view(page, [60.1490, 15.1868], 14);
  const r = await page.evaluate(() => ({ f: [...document.querySelectorAll(".pn-p.pn-f")].map((e) => Math.round(e.getBoundingClientRect().width)), s: [...document.querySelectorAll(".pn-p.pn-s")].map((e) => Math.round(e.getBoundingClientRect().width)),
    rows: [...document.querySelectorAll(".pn-mates")].map((e) => e.querySelectorAll(".pn-rf").length), num: [...document.querySelectorAll(".pn-cl:not(.pn-mates)")].map((e) => e.textContent), hit: [...document.querySelectorAll(".pn-p.pn-s")].map((e) => parseFloat(getComputedStyle(e, "::after").width)) }));
  ok(r.f.length === 1 && r.rows.join() === "2" && r.num.length === 0, "zoom 14: Lisa 300 m away = a face of her own, Oskar and Ida (30 m) = a row of two faces; no number melts friends", r);
  ok(r.f.every((w) => w === 32) && r.s.length === 1 && r.s[0] === 18 && r.hit[0] >= 44, "a friend 32 px (38 px before 2 January: too big), a stranger a dot of 18 px with 44 px to tap", r);
  const t = await page.evaluate(() => { const q = [...document.querySelectorAll(".pn-rf")].map((e) => { const r = e.getBoundingClientRect(); return [r.left + r.width * 0.7, r.top + r.height / 2]; }); return q; });
  for (const p of t) { await page.mouse.click(p[0], p[1]); await wait(page, 250); }
  const tap = await page.evaluate(() => __tap.splice(0)); ok(tap.length === 2 && tap.includes("Oskar") && tap.includes("Ida") && tap[0] !== tap[1], "a tap on each face of the row = that friend", tap);
  await shot(page, "1-free-z14");
  await view(page, [60.1490, 15.1868], 16.2); const n = await page.evaluate(() => [...document.querySelectorAll(".pn-p.pn-f")].map((e) => e.querySelector(".pn-nm").textContent + " | " + (e.querySelector(".pn-tm") || { dataset: {} }).dataset.t + " | " + getComputedStyle(e.querySelector(".pn-tag")).display));
  ok(n.some((x) => /^Lisa \| ute sen \d\d:\d\d \| block/.test(x)) && n.some((x) => /^Ida \| ungefär här/.test(x)), "zoom 16: the name and since when: only the night is known = 'ute sen', a rough place = 'ungefär här'", n);
  // lane crowd (owner 2 Jan 2027, I-191 "nothing covers a number or a name"): Nils stands in the street 40 m from Pitchers, on the screen exactly on its number of people: he steps aside
  S.beers = [...folk(PIT, 6, 100), P(9, [60.15022, 15.18729], "Nils")]; await poll(page, S); await view(page, [60.1502, 15.1871], 15.2); await page.waitForFunction(() => document.querySelectorAll(".pn-p.pn-f").length === 1, null, { timeout: 6000 }).catch(() => {}); await wait(page, 1900);
  const side = (sel) => page.evaluate(([id, sel]) => { const o = __map.getContainer().getBoundingClientRect(), e = document.querySelector(".pn-p.pn-f"), r = e && e.getBoundingClientRect(), v = GLBARS._parts(id), n = v && v.parts.find((q) => q.sel === sel); if (!r || !n) return null;
    const f = [r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top].map(Math.round), b = [n.l, n.t, n.r, n.b].map(Math.round); return { f, b, on: Math.min(f[2], b[2]) - Math.max(f[0], b[0]) > 1 && Math.min(f[3], b[3]) - Math.max(f[1], b[1]) > 1, seen: getComputedStyle(e.parentNode).visibility !== "hidden", far: Math.hypot(+e.getAttribute("data-tf-dx") || 0, +e.getAttribute("data-tf-dy") || 0) }; }, [PIT, sel]), nx = await side(".pill");
  ok(nx && !nx.on && nx.seen && nx.far > 0 && nx.far <= 60, "a friend in the street does not lie on the number of the bar beside him, he stands a little aside", nx); await shot(page, "1-beside-number");
  await view(page, [60.1502, 15.1871], 13.3); await wait(page, 1900); const nz = await side(".bar-ico"); ok(nz && !nz.on && nz.seen && nz.far > 0, "zoom 13: he does not hide the sign of the bar either", nz); await view(page, [60.1502, 15.1871], 15.2);
  // a reader: "a restaurant is missing": what has no room for its icon is a small dot
  const pd = await page.evaluate(() => { const g = __gm(), q = (l) => (g.getLayer(l) ? new Set(g.queryRenderedFeatures({ layers: [l] }).map((f) => f.properties.id)).size : -1); return { dots: q("olnu-pdot"), icons: q("olnu-place"), places: (GLBARS.stats || {}).places }; });
  ok(pd.dots >= 0 && pd.dots >= pd.icons, "every restaurant in view is on the map: an icon, or a small dot", pd);
  ok(errs.length === 0, "size: no page error", errs); await ctx.close();
}
async function taps(b) {
  const many = ["Oskar", "Lisa", "Ida", "Maja", "Robban", "Elin", "Erik"], { ctx, page, errs, S } = await open(b, { beers: [...many.map((f, i) => P(10 + i, BL[PIT], f, { m: 60 + i })), ...folk(PIT, 4, 100), ...folk(PAR, 5, 200), P(50, BL[PAR], "Sara", { m: 20 })], cis: [CI(PIT, "Oskar", 24)] });
  const order = async (id) => page.evaluate((id) => { const g = Object.keys(GLBARS._crowds()).find((k) => GLBARS._crowds()[k].ids.includes(id)); return (g ? GLBARS._crowds()[g].known : GLBARS._parts(id).row).filter((f) => !f.me).map((f) => f.name); }, id);
  for (const [z, nm] of [[14, "town lantern"], [16.4, "bar"]]) {
    await view(page, [60.1502, 15.1871], z); const o = await order(PIT), out = [];
    for (const s of ['data-fi="0"', 'data-fi="1"', 'data-fi="2"', "cm-more"]) { const q = await at(page, PIT, s); if (!q) { out.push("none"); continue; } await page.mouse.click(q.x + (s === "cm-more" ? 2 : 1), q.y - 3); await wait(page, 500); out.push((await page.evaluate(() => __tap.splice(0))).join("+")); if (s === 'data-fi="1"') ok(q.w >= 25, nm + " z" + z + ": a face is at least 25 px on the screen (17 before 1 January; 37 was too big for the owner): " + Math.round(q.w)); }
    ok(out[0] === o[0] && out[1] === o[1] && out[2] === o[2] && /^list [78]$/.test(out[3]), nm + " z" + z + ": a tap on face 1, 2, 3 = friend 1, 2, 3; '+N' = the list", { out, o });
    await shot(page, "2-seven-z" + Math.round(z));
  }
  ok(o1(await order(PIT)) === "Oskar", "order: the newest at the place first (Oskar checked in 24 min ago)", await order(PIT));
  const one = await page.evaluate((id) => GLBARS._img(id) && GLBARS._img(id).parts.map((q) => q.sel), PAR); ok(one && one.includes(".cm-lbl"), "the name of the bar is a part of the friends' picture (never hidden by the map)", one);
  ok(errs.length === 0, "tap: no page error", errs); await ctx.close();
}
const o1 = (a) => a[0];
async function landing(b) {
  const two = () => [P(10, BL[PIT], "Oskar"), P(11, BL[PIT], "Lisa", { m: 50 }), ...folk(PIT, 3, 100), ...folk(PAR, 4, 200)];
  const { ctx, page, errs, S } = await open(b, { beers: two() }); await view(page, [60.1500, 15.1870], 16.4); await ready(page);
  ok(await faces(page, PIT) === 2 && (await page.evaluate(() => __ld.face)) === 0, "setup: two friends at Pitchers, the first poll is no arrival");
  S.beers = [...two(), P(12, BL[PIT], "Ida", { m: 0.4 })]; await poll(page, S); await page.waitForFunction(() => __ld.face > 0, null, { timeout: 8000 }).catch(() => {});
  const a = await page.evaluate(() => ({ ld: JSON.parse(JSON.stringify(__ld)), held: Object.keys(PN.bordet._held).length })); await landed(page); const g1 = await gap(page, PIT, "Ida"); ok(g1 >= 0 && g1 <= 3, "the face falls on the place that the picture gives it: " + g1 + " px"); await page.waitForFunction(() => __ld.tag.length > 0 && !Object.keys(PN.bordet._held).length, null, { timeout: 8000 }).catch(() => {}); const sh = await page.waitForFunction((id) => GLBARS.shows(id), PIT, { timeout: 6000, polling: 100 }).then(() => true, () => false); ok(sh, "the map itself shows the new row (two data updates 0,45 s apart; sent again: " + await page.evaluate(() => GLBARS.stats.refit || 0) + ")"); await wait(page, 300); await shot(page, "3-third-friend");
  const c = await page.evaluate(() => JSON.parse(JSON.stringify(__ld)));
  ok(c.face === 1 && c.lamp === 1, "a friend new at a bar in the next poll: one face falls; he is the third: the lamp goes on", { a, c });
  ok(c.tag.length === 1 && c.tag[0] === "Tre vänner på Pitchers", "one tag over the sign: 'Tre vänner på Pitchers'", c.tag); ok(await faces(page, PIT) === 3, "after the landing the row has three faces");
  const open1 = await page.evaluate(() => { const n = document.querySelectorAll(".ld-tag").length; L.popup().setLatLng([60.1500, 15.1850]).setContent("x").openOn(__map); return [n, document.querySelectorAll(".ld-tag").length]; }); ok(open1[1] === 0, "a card opens: the tag goes at once, it never lies on a card", open1); await page.evaluate(() => __map.closePopup());
  await wait(page, 5600); const d = await page.evaluate(() => ({ fx: document.querySelectorAll(".ld-fx").length, live: PN.landing._live() })); ok(d.fx === 0 && d.live === 0, "5 s later: nothing of it is left on the map", d);
  await poll(page, S); await wait(page, 900); ok((await page.evaluate(() => __ld.face + __ld.lamp)) === 2, "the next poll with the same people: no landing, no breath");
  const s1 = await page.evaluate(() => PN.since.map(GLBARS._parts("n3472634175").row.find((f) => f.name === "Ida"))); ok(s1 === "nyss", "this phone saw Ida come: 'nyss' without a check-in", s1);
  // not over a sheet: she is simply there
  await page.evaluate(() => { const s = document.getElementById("sheet"); s.hidden = false; }); S.beers = [...S.beers, P(13, BL[PAR], "Maja", { m: 0.4 })]; await poll(page, S); await wait(page, 900);
  ok((await page.evaluate(() => __ld.face)) === 1 && await faces(page, PAR) === 1, "while a sheet is open: no landing, the face is there at once"); await page.evaluate(() => { document.getElementById("sheet").hidden = true; });
  // zoomed out: the lantern over two bars. The newcomer's place is counted over all its people
  await view(page, [60.1503, 15.1871], 14); await page.evaluate(() => PN.popq._reset()); S.beers = [...S.beers, P(14, BL[PAR], "Sara", { m: 0.3 })]; await poll(page, S); await page.waitForFunction(() => __ld.face > 1, null, { timeout: 5000 }).catch(() => {}); await landed(page); const g2 = await gap(page, PAR, "Sara"), many = await page.evaluate(() => Object.values(GLBARS._crowds()).map((c) => c.known.map((f) => f.name).join())[0]);
  ok(g2 >= -2 && g2 <= 3 && g2 !== -1, "under the town lantern: she falls on her own place (or on '+N') " + g2, { many }); await shot(page, "3-town"); await wait(page, 1500); await view(page, [60.1500, 15.1870], 16.4);
  // 12 friends at once at 12 places / 2 bars: at most 3 landings at a time
  await wait(page, 500); const L0 = await page.evaluate(() => { PN.popq._reset(); __ld.face = __ld.max = 0; __ld.tag = []; return PN.landing.stats.landed; });
  S.beers = [...S.beers, ...Array.from({ length: 12 }, (_, i) => P(300 + i, i < 2 ? BL[i ? PAR : PIT] : [60.1485 + (i % 4) * 0.0009, 15.1835 + Math.floor(i / 4) * 0.0016], "Vän " + String.fromCharCode(65 + i), { m: 0.4 }))]; await poll(page, S); await wait(page, 2600);
  const e = await page.evaluate(() => ({ landed: PN.landing.stats.landed, max: __ld.max, held: Object.keys(PN.bordet._held).length })); ok(e.landed - L0 <= 3 && e.landed - L0 >= 1 && e.held === 0, "12 friends at once: at most 3 landings, the others are simply there", e);
  // one goes: his face fades away; the row has one less
  S.beers = S.beers.filter((x) => x.friend_name !== "Lisa"); const out0 = await page.evaluate(() => __ld.out); await poll(page, S); await wait(page, 700); ok((await page.evaluate(() => __ld.out)) === out0 + 1, "a friend who goes fades from her place in the row");
  ok(errs.length === 0, "land: no page error", errs); await ctx.close();
}
// lane crowd (2 Jan 2027, a reader: "card open: friends hide behind the LIVE line or the card edge")
async function card(b) {
  const { ctx, page, errs } = await open(b, { beers: [P(10, BL[PIT], "Oskar"), P(11, BL[PIT], "Lisa", { m: 50 }), P(12, BL[PIT], "Ida", { m: 40 }), ...folk(PIT, 6, 100), ...folk(PAR, 4, 200)] });
  for (const ll of [[60.1500, 15.1870], [60.1521, 15.1850], [60.1484, 15.1890]]) {
    await view(page, ll, 16); await page.evaluate((id) => GLBARS.open(id), PIT); await page.waitForFunction(() => !!document.querySelector(".leaflet-popup.olnu-sheet .bs"), null, { timeout: 9000 }).catch(() => {});
    let last = ""; for (let i = 0; i < 20; i++) { await wait(page, 300); const s = await page.evaluate((id) => { const v = GLBARS._parts(id), c = document.querySelector(".leaflet-popup.olnu-sheet"); return v && c ? [v.x, v.y, c.getBoundingClientRect().top].map(Math.round).join() : ""; }, PIT); if (s && s === last && i > 4) break; last = s; }
    const r = await page.evaluate((id) => { const o = __map.getContainer().getBoundingClientRect(), v = GLBARS._parts(id), c = document.querySelector(".leaflet-popup.olnu-sheet"), t = document.querySelector(".ticker"); if (!v || !c) return null;
      const top = t.getBoundingClientRect().bottom - o.top, bot = c.getBoundingClientRect().top - o.top, p = v.parts.filter((q) => /data-fi|cm-more|\.pill|bar-ico|cm-lbl/.test(q.sel)); return { top: Math.round(top), bot: Math.round(bot), from: Math.round(Math.min(...p.map((q) => q.t))), to: Math.round(Math.max(...p.map((q) => q.b))), n: p.filter((q) => /data-fi|cm-more/.test(q.sel)).length }; }, PIT);
    ok(r && r.bot - r.top > 60 && r.n >= 2 && r.from >= r.top - 1 && r.to <= r.bot + 1, "a card is open: the sign, its number, its name and my friends stand between the LIVE line and the card", r);
    if (ll[0] === 60.15) await shot(page, "4-card-open"); await page.evaluate(() => __map.closePopup()); await wait(page, 600);
  }
  ok(errs.length === 0, "card: no page error", errs); await ctx.close();
}
async function calm(b) {
  for (const [nm, o] of [["reduced motion", { reduced: true }], ["store build", { store: true }]]) {
    const base = [P(10, BL[PIT], "Oskar"), ...folk(PIT, 3, 100)], { ctx, page, errs, S } = await open(b, Object.assign({ beers: base }, o)); await view(page, [60.1500, 15.1870], 16.4); await ready(page);
    S.beers = [...base, P(11, BL[PIT], "Lisa", { m: 0.4 })]; await poll(page, S); await wait(page, 500);
    const r = await page.evaluate(() => ({ ld: __ld, held: Object.keys(PN.bordet._held).length })), n = await faces(page, PIT);
    ok(r.ld.face === 0 && r.ld.lamp === 0 && n === 2 && r.held === 0, nm + ": no fall and no light, the row is right at once", { r, n }); ok(r.ld.tag.join() === "Lisa på Pitchers", nm + ": the tag stays (who and where)", r.ld.tag); ok(errs.length === 0, nm + ": no page error", errs); await ctx.close();
  }
}
async function moves(b) {
  const m0 = (ll, o) => [P(10, ll, "Maja", o), P(11, [60.1470, 15.1872], "Elin", { precise: false }), ...folk(PIT, 3, 100)], { ctx, page, errs, S } = await open(b, { beers: m0([60.1478, 15.1840]) }); await view(page, [60.1488, 15.1868], 15.4); await ready(page);
  await page.evaluate(() => { const m = PN.s.markerById[10], r = PN.s.markerById[11]; window.__pos = []; window.__rough = 0; window.__fr = 0; window.__frOn = true; (function f() { if (__pos.length && __pos.length < 400) __fr++; if (__frOn) requestAnimationFrame(f); })(); const f = m.setLatLng, g = r.setLatLng; m.setLatLng = function (l) { const a = f.apply(this, arguments), p = __map.latLngToContainerPoint(this.getLatLng()); __pos.push([p.x, p.y]); return a; }; r.setLatLng = function () { __rough++; return g.apply(this, arguments); }; });
  S.beers = m0([60.1490, 15.1885]); S.beers[1].lat += 0.0006; await poll(page, S); await wait(page, 2200);
  const r = await page.evaluate(() => { const p = __pos, d = p.slice(1).map((q, i) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1])), m = PN.s.markerById[10].getLatLng(); return { n: p.length, frames: __fr, far: Math.hypot(p[p.length - 1][0] - p[0][0], p[p.length - 1][1] - p[0][1]), back: p.some((q, i) => i && q[0] < p[i - 1][0] - 0.5), end: [m.lat, m.lng], rough: __rough, gl: PN.landing.stats.glides, maxStep: Math.max(...d) }; });
  // one step for each frame of the machine: a busy machine makes 3 frames in the second of the glide (red on 1 January beside three other maps)
  ok(r.n >= Math.min(4, Math.max(2, r.frames - 1)) && !r.back && Math.abs(r.end[1] - 15.1885) < 1e-6 && r.gl === 1, "a friend who moves glides there in small steps and ends on the right place", r); ok(r.rough === 1, "a friend with a rough place does not glide (one step)", r);
  S.beers = S.beers.slice(1); await poll(page, S); await wait(page, 700);
  ok(await page.evaluate(() => __ld.out === 1 && !document.querySelector(".ld-out") && ![...document.querySelectorAll(".pn-nm")].some((e) => e.textContent === "Maja")), "a friend who goes home fades away in 200 ms", await page.evaluate(() => __ld));
  S.beers = [...S.beers, P(20, [60.1487, 15.1870], "Nils", { m: 0.4 })]; await page.evaluate(() => PN.popq._reset()); await poll(page, S); await wait(page, 1700);
  ok(await page.evaluate(() => __ld.drop === 1 && __ld.say === 1 && !document.querySelector(".ld-in, .ld-wait") && !!document.querySelector(".pn-p.ld-say")), "a friend who comes out drops in on his place, the name stays a moment", await page.evaluate(() => __ld));
  ok(errs.length === 0, "move: no page error", errs); await ctx.close();
}
(async () => {
  console.log("people " + (TOKEN ? "real Mapbox" : "stub GL")); const b = await chromium.launch(launchOpts(["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]));
  for (const [k, f] of [["size", sizes], ["tap", taps], ["land", landing], ["card", card], ["calm", calm], ["move", moves]]) if (ONLY.test(k)) { try { await f(b); } catch (e) { ok(false, k + " crash " + String(e && e.message).split("\n")[0]); } }
  console.log("SUMMARY pass " + pass + " fail " + fail); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
