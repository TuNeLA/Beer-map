// polish-pw.js — lane polish (1 Jan 2027): the list "Broken now" of the gallery. Real faces, no badge on a number, no broken rows, our own icons.
// usage: node polish-pw.js <port> [parts, comma list]
//   sheets  "16 dricker här" and Meddelanden with faces · "Skapa grupp" is quiet · the price row · "Vilken öl?" under the header · our icons on game buttons, faces and the whole title in a game
//   map     the glasses are not on the number · a bar beside my friends keeps its number · "Fågelvägen" is not on the friend · zoom 8: my kommun has its number, no chip on a chip, no lone dot
// Mocked Supabase; the map is the stub Mapbox style, or the real one with MAPBOX_TEST_TOKEN. Pictures: out/ui1-shots/polish-*.png. Old code: every check with [bug] is red.
const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js"), RPCF = require("./fixtures/rpc.js");
const pw = require("playwright"), fs = require("fs");
const PORT = process.argv[2] || 8902, PARTS = (process.argv[3] || "sheets,map").split(","), OUT = (process.env.TEST_OUT || SP) + "/ui1-shots/";
let pass = 0, fail = 0;
const ok = (m, c, x) => { console.log((c ? "PASS " : "FAIL ") + m + (c || x === undefined ? "" : " " + JSON.stringify(x).slice(0, 900))); c ? pass++ : fail++; };
const wait = (p, ms) => p.waitForTimeout(ms), J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const ago = (m) => new Date(Date.now() - m * 60e3).toISOString(), until = (p, f, a, ms) => p.waitForFunction(f, a, { timeout: ms || 12000, polling: 100 }).then(() => true, () => false);
const STYLE = { version: 8, name: "stub", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#3d4468" } }] };
const PARMA = [60.15124, 15.18797], LOBBY = [60.15098, 15.18663], PIT = [60.14997, 15.18679], G = [{ id: RPCF.GID, name: "Ludvika Lager" }];
const SPEC = { Anton: { v: 2, sk: 11, fs: 2, br: 6, hr: 4, hc: 11, fh: 2, gl: 3, up: 1, bg: 6, ns: 4 }, Oskar: { v: 2, sk: 10, fs: 2, ey: 2, br: 4, mt: 1, hr: 3, hc: 3, fh: 5, up: 2, uc: 4, bg: 8 },
  Lisa: { v: 2, sk: 10, fs: 1, ey: 9, br: 5, mt: 8, hr: 5, hc: 9, up: 18, uc: 13, bg: 5 }, Ida: { v: 2, sk: 4, fs: 1, ey: 7, br: 5, mt: 9, hr: 14, up: 17, uc: 7, bg: 7 } };
const pin = (id, f, ll, bar, o = {}) => Object.assign({ id, lat: ll[0], lng: ll[1], beer_count: 2, precise: true, snap: "bar", bar_id: bar, created_at: ago(30 + id % 40), friend_name: f, is_friend: !!f, skal_count: 0 }, f ? { shared_groups: G } : {}, o);
const more = (from, n, ll, bar, o) => Array.from({ length: n }, (_, i) => pin(from + i, null, ll, bar, o));
const scene = () => [pin(1, null, PIT, "n3472634175", { is_mine: true }), pin(11, "Oskar", PARMA, "x-la-parma-ludvika", { skal_count: 3 }), pin(12, "Lisa", PARMA, "x-la-parma-ludvika"), pin(13, "Ida", PARMA, "x-la-parma-ludvika")]
  .concat(more(20, 13, PARMA, "x-la-parma-ludvika"), more(40, 4, LOBBY, "x-lobbybaren-ludvika"), more(50, 8, PIT, "n3472634175"));
const DMS = [["Ida", "33333333-dddd-4444-8888-555555555555", 12], ["Oskar", "44444444-dddd-4444-8888-555555555555", 190]];
const KOM = [{ c: "2085", n: 24 }, { c: "2061", n: 6 }, { c: "2081", n: 18 }, { c: "2080", n: 31 }];

async function open(b, o = {}) {
  const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { noSW: true, checkin: false });
  await ctx.addInitScript((s) => { try { localStorage.setItem("olnu.map.ute", "0"); Object.keys(s || {}).forEach((k) => localStorage.setItem(k, s[k])); } catch (e) {} }, o.seed || null);
  const S = { beers: o.beers || scene() };
  await page.route(/rest\/v1\/rpc\/poll_v2\b/, (r) => J(r, { v: 2, pins: S.beers, checkins: [], bbox: [59, 14, 61, 17], live_total: 24, me: { beer_count: 2, other_count: 0, wait_seconds: 0 }, server_time: new Date().toISOString() }));
  await page.route(/rest\/v1\/rpc\/my_avatar/, (r) => J(r, { v: 1, spec: SPEC.Anton, seed: "5e3a91c2", facts: { r: 8, m: [] } }));
  await page.route(/rest\/v1\/rpc\/avatars_for/, (r) => { const g = (JSON.parse(r.request().postData() || "{}") || {}).p_group_id; S.av = (S.av || []).concat(g || "friends"); J(r, { v: 1, people: [{ k: "me", name: "Anton", is_me: true, a: SPEC.Anton, r: 8 }].concat(["Lisa", "Oskar", "Ida"].map((n) => ({ k: n.toLowerCase(), name: n, is_me: false, a: SPEC[n], r: 4, md: [] }))) }); });
  await page.route(/rest\/v1\/rpc\/my_dms\b/, (r) => J(r, { v: 1, now: new Date().toISOString(), unread: 0, threads: DMS.map(([n, id, m]) => Object.assign(RPCF.dmThread(id), { name: n, friends: true, last_id: 9, last_body: "Vi ses", last_at: ago(m), at: ago(m), last_me: false, unread: 0, out: true })) }));
  await page.route(/rest\/v1\/rpc\/zone_counts/, (r) => J(r, { v: 1, at: new Date().toISOString(), k: 2, total: 79, some: true, kommun: KOM, lan: [{ c: "20", n: 79, top: "2080" }] }));
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN || "pk.mapstubmapstubmapstubmapstub.stub" }));
  await page.route(/rest\/v1\/rpc\/post_beer_v2/, (r) => J(r, { accepted: true, beer_count: 3, drinks: 3, lat: PIT[0], lng: PIT[1], precise: true, expires_at: ago(-360), wait_seconds: 0, undo_until: ago(-2) }));
  if (!TOKEN) await page.route(/^https:\/\/(api|events)\.mapbox\.com\//, (r) => /\/styles\/v1\//.test(r.request().url()) ? J(r, STYLE) : r.fulfill({ status: 204, body: "" }));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
    const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    try { const x = await fetch("http://127.0.0.1:" + PORT + p + u.search); await r.fulfill({ status: x.status, body: Buffer.from(await x.arrayBuffer()), headers: { "content-type": x.headers.get("content-type") || "text/html" } }); } catch (e) { r.abort().catch(() => {}); }
  });
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message.slice(0, 200)); });
  await page.goto("https://tunela.github.io/Beer-map/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await until(page, () => window.GLBARS && GLBARS.on() && window.BASEMAP && BASEMAP.isMapbox(), null, 45000);
  await until(page, () => window.PN && PN.s && PN.s.firstLoadDone && PN.s.beers.length >= 6 && window.AVATAR && AVATAR._caches().length > 0, null, 30000);
  await until(page, () => window.__pnCalm === true && !document.getElementById("pn-splash") && performance.now() > 5200, null, 20000);
  await page.addStyleTag({ content: ".pn-beerok,#dl-cap,.dl-empty{display:none !important}" }).catch(() => {});
  return { ctx, page, errs, S };
}
const shot = async (page, n) => { fs.mkdirSync(OUT, { recursive: true }); await page.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((t) => t.remove())).catch(() => {}); await page.screenshot({ path: OUT + "polish-" + n + ".png" }); };
const shut = async (page) => { await page.evaluate(() => { try { PN.closeSheet(); } catch (e) {} try { __map.closePopup(); } catch (e) {} }); await wait(page, 700); };
const click = (page, s) => page.evaluate((q) => { const e = [...document.querySelectorAll(q)].find((x) => x.getClientRects().length); if (e) e.click(); return !!e; }, s);

async function sheets(b) {
  const { ctx, page, errs, S } = await open(b, { seed: { "olnu.beer.recent": JSON.stringify([["5410228158424", "Hoegaarden Blanche", "vete"], ["5740700992636", "Kronenbourg 1664", "lager"]].map((x, i) => ({ id: x[0], n: x[1], t: x[2], at: Date.now() - (i + 1) * 864e5, p: 1 }))) } });
  // the list of everybody at a bar
  await page.evaluate(() => { const per = BARS.assign(PN.s.beers).perBar; PN.openCrowd(per["x-la-parma-ludvika"].beers, per["x-la-parma-ludvika"].bar); });
  await until(page, () => document.querySelectorAll("#sheet-body .fl-av svg").length >= 3); await wait(page, 400); await shot(page, "crowd");
  const cr = await page.evaluate(() => { const q = (s) => document.querySelectorAll("#sheet-body " + s).length, t = document.getElementById("sheet").innerText; return { rows: q(".fl-row"), faces: q(".fl-row .fl-av svg"), skal: q(".fl-go"), heads: q(".pn-fh-s"), some: /Någon/.test(t), emoji: (t.match(/\p{Extended_Pictographic}/gu) || []).join(""), small: [...document.querySelectorAll("#sheet-body button")].filter((x) => x.getClientRects().length && x.offsetHeight < 44).map((x) => x.className) }; });
  ok("[bug] '16 dricker här': three friends with a face and Skål, 13 grey heads, no row 'Någon', no emoji, targets 44 px", cr.rows === 3 && cr.faces === 3 && cr.skal === 3 && cr.heads === 13 && !cr.some && !cr.emoji && !cr.small.length, cr);
  await click(page, ".crowd .pn-fh-s"); await until(page, () => !!document.querySelector(".pn-fh-menu"));
  ok("a tap on a grey head: the small menu stands over the sheet", await page.evaluate(() => { const m = document.querySelector(".pn-fh-menu .pn-fh-go"), r = m && m.getBoundingClientRect(); return !!r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest(".pn-fh-go") === m; }));
  await page.keyboard.press("Escape"); await wait(page, 400); await shut(page);
  // groups and messages
  await click(page, "#btn-groups"); await until(page, () => !!document.querySelector("#sheet-body li.gcard")); await wait(page, 400);
  const mk = await page.evaluate(() => { const x = [...document.querySelectorAll("#sheet-body .btn")].find((e) => /Skapa grupp/.test(e.textContent)); return x ? x.className : ""; });
  ok("[bug] 'Skapa grupp' is a quiet button for a person who has groups", /pn-demote/.test(mk), mk);
  await click(page, '.inv-tabs button[data-t="f"]'); await until(page, () => document.querySelectorAll("#sheet-body .dm-row").length === 2); const face = await until(page, () => document.querySelectorAll("#sheet-body .dm-row .dm-av svg").length === 2, null, 5000); await shot(page, "messages");
  ok("[bug] Meddelanden: the chats with my friends have their faces, and no server call for each chat", face && !(S.av || []).some((g) => DMS.some((d) => d[1] === g)), S.av); await shut(page);
  // the price of a beer: one row
  await page.evaluate(() => { const c = PN.s.barMarkers || {}; __map.setView([60.15124, 15.18797], 17, { animate: false }); const bar = BARS.byId("x-la-parma-ludvika"); window.__opened = !!(PN.openBar ? PN.openBar(bar) : GLBARS.open ? GLBARS.open("x-la-parma-ludvika") : c["x-la-parma-ludvika"] && c["x-la-parma-ludvika"].openPopup()); });
  const pr = await until(page, () => { document.querySelectorAll(".leaflet-popup details").forEach((d) => { d.open = true; }); const x = [...document.querySelectorAll(".leaflet-popup button")].find((e) => /Rapportera pris/.test(e.textContent)); if (x) x.click(); return !!x; }, null, 9000);
  await until(page, () => !!document.querySelector("#sheet-body .bi-krrow")); await wait(page, 500); await shot(page, "price");
  const kr = await page.evaluate(() => { const r = [...document.querySelectorAll("#sheet-body .bi-krrow .btn, #sheet-body .bi-krrow input")].map((e) => { const q = e.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.top + q.height / 2), Math.round(q.width)]; }); return r; });
  ok("[bug] Rapportera pris: −5, the number and +5 stand on one line, the buttons are equal", pr && kr.length === 3 && Math.abs(kr[0][1] - kr[2][1]) <= 1 && Math.abs(kr[0][1] - kr[1][1]) <= 1 && kr[0][0] < kr[1][0] && kr[1][0] < kr[2][0] && Math.abs(kr[0][2] - kr[2][2]) <= 1, { pr, kr }); await shut(page);
  // the question after ÖL!
  await page.evaluate(() => window.BARSPLUS.onBeerAccepted({ beer_count: 3 }, {}));   // the hook that js/app-beer.js calls after an accepted ÖL!
  const up = await until(page, () => { const s = document.querySelector(".bp-strip.bmp"); return s && !s.hidden && s.getAnimations().every((a) => a.playState !== "running"); }, null, 15000); await wait(page, 500); await shot(page, "pick");
  const pk = await page.evaluate(() => { const s = document.querySelector(".bp-strip.bmp"); if (!s) return null; const r = s.getBoundingClientRect(), add = s.querySelector(".bmp-add"), bd = s.querySelector(".bmp-body"), a = add && add.getBoundingClientRect(), h = document.querySelector(".topbar").getBoundingClientRect(), o = document.getElementById("other-wrap").getBoundingClientRect();
    return { top: Math.round(r.top), head: Math.round(h.bottom), bottom: Math.round(r.bottom), annat: Math.round(o.top), under: a ? Math.round(r.bottom - a.bottom) : null, scroll: bd.scrollHeight - bd.clientHeight, cut: [...s.querySelectorAll(".bp-tn")].filter((t) => t.scrollWidth > t.clientWidth + 1).map((t) => t.textContent), names: [...s.querySelectorAll(".bmp-card .bp-tn")].map((t) => { const g = document.createRange(); g.selectNodeContents(t); return [t.textContent, g.getClientRects().length]; }) }; });
  ok("[bug] 'Vilken öl?' starts under the header (logo, town, my face stay whole) and ends over ANNAT", up && pk && pk.top >= pk.head && pk.bottom <= pk.annat, pk);
  ok("[bug] all of it fits on a 390 x 844 phone: the yellow button has room under it, no name is cut or broken in a word", pk && pk.scroll <= 1 && pk.under >= 12 && !pk.cut.length && pk.names.every((n) => n[1] <= 2), pk);
  await click(page, ".bp-st-x"); await wait(page, 600);
  // games round one phone
  const table = { n: 4, names: ["Anton", "Lisa", "Oskar", "Ida"] };
  await page.evaluate(() => PN.spelnu.night && 1); await page.evaluate((t) => { const m = JSON.parse(localStorage.getItem("olnu.op") || "{}"); m.night = PN.spelnu.night(); m.games = {}; m.table = t; localStorage.setItem("olnu.op", JSON.stringify(m)); }, table);
  const game = async (id) => { await page.evaluate((x) => PN.spelnu.play(x), id); await page.waitForSelector("#op.op-" + id, { timeout: 15000 }).catch(() => {}); await wait(page, 900); };
  const btns = () => page.evaluate(() => [...document.querySelectorAll("#op button")].filter((x) => x.getClientRects().length).map((x) => { const c = (p) => { const v = getComputedStyle(x, p).content; return v === "none" || v === "normal" ? "" : v; }; return { t: x.textContent.trim().slice(0, 20), e: (c("::before") + c("::after") + x.textContent).match(/\p{Extended_Pictographic}/u) ? 1 : 0, svg: x.querySelectorAll("svg").length }; }));
  await game("potatis"); await page.evaluate(() => { const c = document.querySelector("#op .op-tcard, #op [data-cat], #op .op-main button"); if (c) c.click(); }); await until(page, () => /Tänd spisen/.test(document.getElementById("op").textContent), null, 6000); await wait(page, 500); await shot(page, "game-potatis");
  const g1 = await btns(); ok("[bug] Heta potatisen: our own flame on the amber button, no phone emoji on any button", g1.length > 1 && !g1.some((x) => x.e) && g1.some((x) => /Tänd spisen/.test(x.t) && x.svg === 1), g1);
  await page.evaluate(() => PN.onephone.close()); await wait(page, 700);
  await page.evaluate(() => { const A = PN.gameshell; window.__f = ["Lisa", "Kalle", "Anton"].map((n) => { const e = A.avatar(n); document.body.appendChild(e); return e; }); }); await until(page, () => !!__f[0].querySelector("svg") && !!__f[2].querySelector("svg"), null, 8000);
  const fc = await page.evaluate(() => { const r = window.__f.map((e) => !!e.querySelector("svg")); window.__f.forEach((e) => e.remove()); return r; });
  ok("[bug] a game round one phone: my friend and I have our faces, a guest has the letter", fc[0] && !fc[1] && fc[2], fc);
  ok("no page errors", !errs.length, errs); await ctx.close();
}

async function map(b) {
  const { ctx, page, errs } = await open(b);
  const view = async (ll, z) => { await page.evaluate(([ll, z]) => { __map.closePopup(); __map.setView(ll, z, { animate: false }); }, [ll, z]); await wait(page, 1800); };
  const box = (id, sel) => page.evaluate(([id, sel]) => { const p = GLBARS._parts(id), o = __map.getContainer().getBoundingClientRect(); return p ? { t: p.t, l: p.parts.filter((x) => x.sel.indexOf(sel) >= 0).map((x) => [x.l + o.left, x.t + o.top, x.r + o.left, x.b + o.top]) } : null; }, [id, sel]);
  const hit = (a, c) => a[0] < c[2] && a[2] > c[0] && a[1] < c[3] && a[3] > c[1];
  for (const z of [16, 17]) {
    await view([60.1510, 15.1874], z); await until(page, () => { const p = GLBARS._parts("x-la-parma-ludvika"); return !!p && p.parts.filter((x) => x.sel.indexOf("data-fi") >= 0).length === 3; }, null, 12000); await wait(page, 500); await shot(page, "map-z" + z);
    // lane crowd (I-191): the glasses come only when somebody says skål now
    await page.evaluate(([la, ln]) => { const b = PN.s.beers.find((x) => Math.abs(x.lat - la) < 1e-4 && Math.abs(x.lng - ln) < 1e-4); ALIVE._run(); b.skal_count = (b.skal_count | 0) + 1; ALIVE._run(); }, PARMA);
    const g = await page.evaluate(() => [...document.querySelectorAll(".al-skal")].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })), n = await box("x-la-parma-ludvika", ".pill"), d = await box("x-la-parma-ludvika", ".bar-ico");
    ok("[bug] z" + z + ": a new skål: the glasses come up beside the sign, not on the number of people", g.length > 0 && n && n.l.length === 1 && g.every((c) => !hit(c, n.l[0]) && !hit(c, [d.l[0][0] + 2, d.l[0][1] + 2, d.l[0][2] - 2, d.l[0][3] - 2])), { g, n, d });
    const lo = await box("x-lobbybaren-ludvika", ".pill"), fr = await box("x-la-parma-ludvika", "data-fi"), pi = await box("n3472634175", ".pill");
    ok("[bug] z" + z + ": the bars beside my friends keep their number, and it does not touch a face", lo && lo.t === 1 && lo.l.length === 1 && pi && pi.l.length === 1 && fr.l.length === 3 && !fr.l.some((f) => hit(lo.l[0], [f[0] + 2, f[1] + 2, f[2] - 2, f[3] - 2])), { lo, pi, fr });
  }
  // the line to a friend
  await view([60.1502, 15.1871], 17); await page.evaluate(([a, c]) => { window.__ln = PN.airline(a, c).addTo(__map); }, [[60.14997, 15.18679], PARMA]); await wait(page, 500); await shot(page, "line");
  const ln = await page.evaluate(() => { const e = document.querySelector(".pn-air b"), r = e && e.getBoundingClientRect(); return r ? [r.left, r.top, r.right, r.bottom] : null; }), all = await box("x-la-parma-ludvika", "");
  ok("[bug] 'Fågelvägen' does not lie on the friends at the bar", ln && all && !all.l.some((f) => hit(ln, f)), { ln, all }); await page.evaluate(() => window.__ln.remove());
  // the numbers of the kommuner
  await view([60.25, 15.35], 8); await until(page, () => document.documentElement.hasAttribute("data-zones") && !!document.querySelector(".nm-fd"), null, 15000); await wait(page, 2500); await shot(page, "kommun");
  const zn = await page.evaluate(() => { const g = BASEMAP.mapbox().getMapboxMap(), cv = g.getCanvas().getBoundingClientRect(), R = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
    const seen = [...new Set(g.queryRenderedFeatures({ layers: ["olnu-zk-lbl"] }).map((f) => String(f.properties.k)))], me = GLBARS._me(), L = ZONES._boxes ? ZONES._boxes() : [];
    return { seen, chips: [...document.querySelectorAll(".nm-fd")].map(R), labels: L.map((x) => [x.k, [x.b.l + cv.left, x.b.t + cv.top, x.b.r + cv.left, x.b.b + cv.top]]), me: me && me.px ? [me.px.x - me.px.r + cv.left, me.px.y - me.px.r + cv.top, me.px.x + me.px.r + cv.left, me.px.y + me.px.r + cv.top] : null, dots: [...document.querySelectorAll(".leaflet-mypins-pane .mp-dot")].filter((e) => e.getClientRects().length).length }; });
  ok("[bug] zoom 8: my own kommun (Ludvika) and the next one (Smedjebacken) show their number", zn.seen.includes("2085") && zn.seen.includes("2061"), zn);
  ok("[bug] zoom 8: no number lies under the chip of my friends or under my face, and no lone amber dot is on it", zn.labels.length >= 2 && zn.chips.length > 0 && zn.labels.every((l) => zn.chips.every((c) => !hit(l[1], c)) && (!zn.me || !hit(l[1], zn.me))) && zn.dots === 0, zn);
  // GL answers with what it drew last. On a slow phone that is a food icon of the street view: my face stood 31 px (9 km) north of my place, on the number of my town (red on GitHub, 1 January)
  await page.evaluate(() => { const g = BASEMAP.mapbox().getMapboxMap(), q = g.queryRenderedFeatures.bind(g); window.__asked = 0;
    g.queryRenderedFeatures = (b, o) => { if (o && o.layers && o.layers.indexOf("olnu-place") >= 0) { window.__asked++; return [{ layer: { id: "olnu-place" }, properties: { id: "gone" }, geometry: { type: "Point", coordinates: [15.1849, 60.1484] } }]; } return q(b, o); };
    const m = GLBARS._me(); GLBARS.me(m.ll[0], m.ll[1]); });
  await until(page, () => window.__asked > 0 && !GLBARS._me().busy, null, 12000); await wait(page, 300);
  const st = await page.evaluate(() => { const m = GLBARS._me(), p = BASEMAP.mapbox().getMapboxMap().project([m.ll[1], m.ll[0]]); return { asked: window.__asked, cov: m.cov, off: m.px && [Math.round(m.px.x - p.x), Math.round(m.px.y - p.y)] }; });
  ok("[bug] zoom 8: a food icon that is not on the map any more does not push my face away from my place", st.asked > 0 && !st.cov && st.off && Math.abs(st.off[0]) <= 1 && Math.abs(st.off[1]) <= 1, st);
  // two sends to the map close together, the last one with nothing: Mapbox 3.32 kept the first (4 of 18 tries): an icon that nobody can take away. glmap.js send() sends the last data once more
  await view([60.1660, 15.1560], 16);
  const ghosts = await page.evaluate(async () => { const m = BASEMAP.mapbox().getMapboxMap(), sl = (ms) => new Promise((r) => setTimeout(r, ms)), c = __map.getCenter(), ty = ["restaurant", "cafe", "fast_food"], left = () => m.querySourceFeatures("olnu-bars").filter((f) => f.properties.t === 2 && /^zz/.test(f.properties.id)).length, out = []; let k = 0;
    for (const gap of [0, 5, 0, 20, 0, 5, 0, 5, 0, 20]) { GLBARS.places([0, 1, 2].map((i) => ({ id: "zz" + ++k, lat: c.lat + 0.0003 * i, lng: c.lng + 0.0004 * i, type: ty[i], name: "Ställe " + k, lbl: true }))); if (gap) await sl(gap); GLBARS.places([]); await sl(700); for (let n = 0; n < 20 && left(); n++) await sl(150); out.push(left()); }
    return out; });
  ok("[bug] food icons that come and go at once do not stay on the map (10 tries)", ghosts.every((n) => n === 0), ghosts);
  ok("[bug] nobody 'arrives' when only our list of bars came in (30 s after each start: three friends fell on the map, 'Oskar +2 är här')", await page.evaluate(() => PN.landing.stats.landed === 0 && PN.landing.stats.tags === 0), await page.evaluate(() => PN.landing.stats));
  ok("no page errors", !errs.length, errs); await ctx.close();
}

(async () => {
  const b = await pw.chromium.launch(launchOpts(["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]));
  for (const [n, f] of [["sheets", sheets], ["map", map]]) if (PARTS.includes(n)) try { await f(b); } catch (e) { ok(n + " ran to the end", false, String(e && e.stack || e).slice(0, 700)); }
  await b.close(); console.log("polish: " + pass + " pass, " + fail + " fail"); process.exit(fail ? 1 : 0);
})();
