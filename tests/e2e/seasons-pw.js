// seasons-pw.js — lane seasons (owner 15 Nov 2026, I-115 / I-117 / I-120): the season look.
//  cal    each season starts and ends on the right dates (?date= / ?season= test hook, _force): dress, colour, GLÖGG, tap family
//  dress  the dressed ÖL! button: the hat sits centred on top (I-134; not on the label / Annat), GLÖGG is still ONE drink
//         (the same post_beer_v2 call as ÖL!), "Ångra" works and the timer runs while dressed, the "Vilken sort?" strip ends
//         above Annat
//  tap    the tap effect: today's family, behind the number, never the same one twice in a row, gone after its time;
//         reduced motion = no motion (one still mark); store build (OLNU_STORE) = no tap effect at all
//  map    GL: Christmas decorations are there and NOTHING covers a pin (bounding boxes of every drawn piece vs every bar icon,
//         bar name, my marker and DOM pin); the snow canvas has a hole at every pin; the 3D tree only in the tilted view;
//         store build keeps the map decorations; "Levande karta: av" = none
//  ends   every motion ends: snow 12 s (sweepC T-63, was 30), map twinkle 40 s, fireworks ~46 s (page clock)
// GL path: MAPBOX_TEST_TOKEN = the real Standard style; else a STUB Mapbox (like maplight-pw.js) + the __PN_SEASON_TILES hook
// (streets, a church, a park near the test bars). usage: node seasons-pw.js <port> [sections regex]
const { H, TOKEN, launchOpts } = require("./map3-lib.js");
const { chromium } = require("playwright");
const PORT = process.argv[2], ONLY = new RegExp(process.argv[3] || ".");
const BASE = "http://127.0.0.1:" + PORT + "/";
let pass = 0, fail = 0; const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x === undefined || (c && !process.env.SF_DEBUG) ? "" : " " + JSON.stringify(x).slice(0, 700))); c ? pass++ : fail++; };
const wait = (p, ms) => p.waitForTimeout(ms);
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const STUB_TOKEN = "pk.mapstubmapstubmapstubmapstub.stub";
const STYLE = { version: 8, name: "stub", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#2b3260" } }] };
const BAR = { parma: [60.15124, 15.18797], pitch: [60.14997, 15.18679], lobby: [60.15098, 15.18663], grek: [60.15205, 15.18059] };
const LUD = [60.1505, 15.1872];
const iso = (m) => new Date(Date.now() - m * 60e3).toISOString();
let nid = 9000;
const P = (ll, o = {}) => ({ id: nid++, lat: ll[0], lng: ll[1], beer_count: 1, precise: true, created_at: iso(30), is_mine: !!o.mine, friend_name: o.f || null, skal_count: 0, i_skaled: false, shot_count: 0 });
const crowd = () => { const b = []; for (let i = 0; i < 16; i++) b.push(P(BAR.parma, i === 0 ? { f: "Oskar" } : {})); for (let i = 0; i < 9; i++) b.push(P(BAR.pitch, i === 1 ? { f: "Ida" } : {})); for (let i = 0; i < 4; i++) b.push(P(BAR.lobby)); return b; };
// the town for the stub style: Storgatan through the bars (+ a side street), a church, a park
const TILES = () => (sl) => {
  const L = (c, name, cls) => ({ properties: { name, class: cls }, geometry: { type: "LineString", coordinates: c } });
  if (sl === "road") return [L([[15.1840, 60.1488], [15.1868, 60.1499], [15.1883, 60.1510], [15.1900, 60.1522]], "Storgatan", "pedestrian"), L([[15.1830, 60.1517], [15.1920, 60.1495]], "Eriksgatan", "street")];
  if (sl === "poi_label") return [{ properties: { maki: "religious-christian", name: "Kyrkan", class: "religion" }, geometry: { type: "Point", coordinates: [15.1883, 60.1532] } }];
  if (sl === "landuse") return [{ properties: { class: "park" }, geometry: { type: "Polygon", coordinates: [[[15.1795, 60.1470], [15.1825, 60.1470], [15.1825, 60.1484], [15.1795, 60.1484], [15.1795, 60.1470]]] } }];
  return [];
};

async function open(b, mode, o = {}) {
  const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { reduced: !!o.reduced, checkin: o.checkin });
  if (o.clock) await page.clock.install();
  const S = { beers: crowd(), posts: [], undos: 0 };
  await ctx.setGeolocation({ latitude: 60.14997, longitude: 15.18679 });   // at Pitchers (checked in there: no where-sheet)
  await page.route(/rest\/v1\/rpc\/live_beers/, (r) => J(r, S.beers));
  await page.route(/rest\/v1\/rpc\/live_others/, (r) => J(r, []));
  await page.route(/rest\/v1\/rpc\/post_beer_v2/, (r) => { S.posts.push(r.request().postDataJSON() || {}); J(r, { accepted: true, beer_count: 3, drinks: 3, lat: 60.14997, lng: 15.18679, precise: true,
    expires_at: new Date(Date.now() + 6 * 3600e3).toISOString(), wait_seconds: 0, undo_until: new Date(Date.now() + 10000).toISOString() /* sweepC2 T-15: Ångra lasts the server window; a 10 s window keeps this look test short */ }); });
  await page.route(/rest\/v1\/rpc\/undo_beer/, (r) => { S.undos++; J(r, { ok: true, undone: true }); });
  if (mode === "gl" && !TOKEN) await ctx.addInitScript(`window.__PN_SEASON_TILES = (${TILES.toString()})();`);
  const q = o.query || "";
  let url = BASE + q;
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
    url = "https://tunela.github.io/Beer-map/" + q;
  } else await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: "" }));
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message.slice(0, 200)); });
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  if (mode === "gl") await page.waitForFunction(() => window.GLBARS && GLBARS.on() && window.BASEMAP && BASEMAP.isMapbox(), null, { timeout: 45000 }).catch(() => console.log("GL not on"));
  else await page.waitForFunction(() => window.__map && document.querySelectorAll(".pill, .cm").length > 2, null, { timeout: 30000 }).catch(() => console.log("no pins"));
  await page.addStyleTag({ content: "#toasts{display:none !important}" }).catch(() => {});
  await page.evaluate(() => { window.__gm = () => BASEMAP.mapbox().getMapboxMap(); }).catch(() => {});
  await wait(page, 1500);
  return { ctx, page, errs, S };
}
const view = async (page, ll, z, ms) => { await page.evaluate(([ll, z]) => { __map.closePopup(); __map.setView(ll, z, { animate: false }); }, [ll, z]); await wait(page, ms || 1500); };
const force = (page, o) => page.evaluate((o) => PNSeason._force(o), o);
const inter = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

/* ---------- cal + dress + tap (raster map: no Mapbox needed) ---------- */
async function runUI(b) {
  if (ONLY.test("cal")) {
    const { ctx, page, errs } = await open(b, "fb", { query: "?date=2026-12-13T20:00" });
    const st = () => page.evaluate(() => { const s = PNSeason.now(); return { key: s.key, tap: s.tap, dress: PNDress.state().dress, color: PNDress.state().color, glogg: PNDress.state().glogg, label: PNDress.state().label, sub: PNDress.state().sub, lucia: s.map.lucia, adv: s.map.advent, fw: s.map.fireworks, show: !!PNSkyFx._slot(PNSeason.clock()), fire: s.map.fire, cls: document.body.className }; });
    let s = await st();
    ok(s.key === "lucia" && s.lucia && s.adv === 3 && s.dress === "santa" && s.glogg && s.label === "ÖL!" && s.sub === "GLÖGG" && /ss-c-xmas/.test(s.cls), "?date=2026-12-13T20:00: Lucia, 3rd Advent, Santa hat, the Christmas colour, ÖL! + GLÖGG line (sweepC T-19)", s);
    const C = [["2026-11-30T23:00", { key: "normal", dress: "", color: "", glogg: false, label: "ÖL!" }], ["2026-12-01T00:30", { key: "xmas", dress: "santa", glogg: true }],
      ["2026-12-27T20:00", { key: "xmas", dress: "santa", glogg: false, label: "ÖL!" }], ["2026-12-31T18:30", { key: "newyear", dress: "party", color: "newyear", glogg: false }],
      ["2027-01-01T00:05", { key: "newyear", fw: true, show: true }], ["2027-01-01T03:05", { key: "newyear", fw: false, show: false }], ["2027-01-01T14:55", { key: "newyear", show: false }], ["2027-01-01T15:05", { key: "newyear", show: true }],   // owner 1 Jan 2027: all of New Year's Day, fireworks 00-03 and 15-24 (show = js/seasonfw.js, from dusk; fw = the flag of the clock, from 17)
      ["2027-01-01T18:00", { key: "newyear", fw: true, show: true }], ["2027-01-02T03:05", { key: "xmas", fw: false, show: false }], ["2027-01-02T19:00", { key: "xmas", show: true }], ["2027-01-04T19:00", { key: "xmas", show: false }],
      ["2027-01-14T20:00", { key: "winter", dress: "", tap: "normal" }],
      ["2027-04-30T19:00", { key: "valborg", dress: "cap", color: "valborg", fire: true, tap: "valborg" }], ["2027-05-02T20:00", { key: "spring", dress: "", tap: "spring" }],
      ["2027-01-05T20:00", { key: "star", dress: "star", color: "ep", tap: "star" }], ["2027-01-13T20:00", { key: "knut", dress: "goat", color: "" }],   // the feasts of js/seasoncal.js; more of them: seasoncard-pw.js
      ["2027-06-25T22:00", { key: "midsummer", dress: "crown", color: "midsummer", tap: "midsummer" }], ["2026-10-10T20:00", { key: "autumn", dress: "leaves", color: "autumn", tap: "autumn" }]];
    for (const [d, want] of C) { await force(page, { date: d, wx: "none" }); await wait(page, 150); s = await st();
      const bad = Object.keys(want).filter((k) => s[k] !== want[k]); ok(!bad.length, "date " + d + ": " + JSON.stringify(want), { got: s, bad }); }
    await force(page, { date: "2027-02-12T20:00", wx: "snow" }); await wait(page, 150); s = await st();
    // lane olbtn (I-144 B4): the snow look of the day replaced the snow cap / white hair: "+snow:<look>", still no season hat in winter
    ok(/^\+snow:(clean|frost|beanie|frost\+beanie)$/.test(s.dress), "snow weather: the snow look of the day on the button, no season hat in winter", s);
    ok(errs.length === 0, "cal: no page error", errs);
    await ctx.close();
  }
  if (ONLY.test("dress")) {
    const { ctx, page, errs, S } = await open(b, "fb");
    // ÖL! on a normal day, then GLÖGG at Christmas: the same post_beer_v2 call (keys), one drink each
    await force(page, { season: "normal", wx: "none" }); await wait(page, 300);
    await page.click("#btn-beer"); await wait(page, 2500);
    const k0 = S.posts.length ? Object.keys(S.posts[0]).sort().join(",") : "";
    await page.evaluate(() => { const m = JSON.parse(localStorage.getItem("olnu.night") || "{}"); m.lastTap = 0; localStorage.setItem("olnu.night", JSON.stringify(m)); PN.tickCooldown(); });
    await page.evaluate(() => { try { PN.s.meState && (PN.s.meState.undo_until = null); } catch (e) {} });
    await force(page, { season: "xmas", wx: "none" }); await wait(page, 13000);   // the first "Ångra" window ends
    await page.evaluate(() => { const m = JSON.parse(localStorage.getItem("olnu.night") || "{}"); m.lastTap = 0; localStorage.setItem("olnu.night", JSON.stringify(m)); PN.tickCooldown(); });
    await wait(page, 300);
    const rest = await page.evaluate(() => { const rg = document.createRange(); rg.selectNodeContents(document.getElementById("beer-label")); const l = rg.getBoundingClientRect().toJSON(), o = document.getElementById("other-wrap"), c = document.createElement("canvas").getContext("2d"), fs = getComputedStyle(document.getElementById("beer-label")); c.font = fs.fontWeight + " " + fs.fontSize + " " + fs.fontFamily; const mt = c.measureText(document.getElementById("beer-label").textContent); l.ink = l.top + (l.height - mt.fontBoundingBoxAscent - mt.fontBoundingBoxDescent) / 2 + mt.fontBoundingBoxAscent - mt.actualBoundingBoxAscent;   /* the top of the painted letters; the line box is higher */ return { label: document.getElementById("beer-label").textContent, lr: l, dress: PNDress.rects(), annat: o && !o.hidden ? o.getBoundingClientRect().toJSON() : null, mug: !!document.querySelector("#btn-beer .ss-mug:not([hidden])"), sub: (document.querySelector("#btn-beer .ss-sub:not([hidden])") || {}).textContent || "" }; });
    ok(rest.label === "ÖL!" && !rest.mug && rest.sub === "GLÖGG", "Christmas: the button says ÖL! with the GLÖGG line (sweepC T-19, O-4; no mug since 2 Jan 2027, I-199: the real hat sits there)", rest);
    // the hat is a picture since 2 Jan 2027: PNDress.rects() gives what is drawn left of, over and right of the word
    const box = (q) => ({ l: q.left, r: q.right, t: q.top, b: q.bottom });
    ok(rest.dress.length >= 1 && rest.dress.every((q) => !inter(box(q), { l: rest.lr.left, r: rest.lr.right, t: rest.lr.ink, b: rest.lr.bottom })), "the Santa hat does not cover the label text", rest);
    // I-134 (lane btndress): the hat now sits centred ON the button, so its box corner can reach into Annat's 60 px BOX while the
    // drawn hat stays clear of the Annat circle. The exact pixel check is in btndress-pw.js; here: the hat box misses Annat's centre.
    ok(!rest.annat || rest.dress.every((q) => !inter(box(q), { l: (rest.annat.left + rest.annat.right) / 2 - 1, r: (rest.annat.left + rest.annat.right) / 2 + 1, t: (rest.annat.top + rest.annat.bottom) / 2 - 1, b: (rest.annat.top + rest.annat.bottom) / 2 + 1 })), "the hat does not reach the middle of Annat (pixel check: btndress-pw.js)", rest);
    await page.click("#btn-beer"); await wait(page, 2600);
    const k1 = S.posts.length > 1 ? Object.keys(S.posts[1]).sort().join(",") : "";
    ok(S.posts.length === 2 && k0 && k0 === k1, "GLÖGG is still ONE drink: the same post_beer_v2 call as ÖL! (" + k1 + ")", { n: S.posts.length, k0, k1 });
    const u = await page.evaluate(() => ({ cls: document.getElementById("btn-beer").className, label: document.getElementById("beer-label").textContent, dress: PNDress.state(), op: getComputedStyle(document.querySelector(".ss-dress")).opacity, strip: (document.querySelector(".bp-strip:not([hidden])") || { getBoundingClientRect: () => null }).getBoundingClientRect(), annat: (document.getElementById("other-wrap") || { getBoundingClientRect: () => null }).getBoundingClientRect() }));
    ok(/undo/.test(u.cls) && /Ångra/.test(u.label) && u.dress.shown && u.op === "0", "dressed: the button turns into Ångra after the tap, the hat lifts away (sweepC T-19)", u);
    ok(!u.strip || !u.annat || u.strip.bottom <= u.annat.top - 4, "the 'Vilken sort?' strip ends above Annat (was: it covered its top 14 px)", { strip: u.strip, annat: u.annat });
    await page.click("#btn-beer"); await wait(page, 1500);
    ok(S.undos === 1, "dressed: a tap on Ångra undoes (undo_beer called once)", S.undos);
    // the wait: the glass with the timer; the hat lifts away (T-19)
    await page.evaluate(() => { const m = JSON.parse(localStorage.getItem("olnu.night") || "{}"); m.lastTap = Date.now() - (window.U.COOLDOWN_MS - 300000); localStorage.setItem("olnu.night", JSON.stringify(m)); PN.tickCooldown(); });
    await wait(page, 1500);
    const w = await page.evaluate(() => ({ cls: document.getElementById("btn-beer").className, label: document.getElementById("beer-label").textContent, dress: PNDress.state().shown, op: getComputedStyle(document.querySelector(".ss-dress")).opacity }));
    ok(/cooldown/.test(w.cls) && /^\d:\d\d$/.test(w.label) && w.dress && w.op === "0", "dressed: the timer runs in the glass (" + w.label + "), the hat lifts away (sweepC T-19)", w);
    ok(errs.length === 0, "dress: no page error", errs);
    await ctx.close();
  }
  if (ONLY.test("rain")) {
    // I-131 (owner 18 Nov 01:21: "the rain doesn't rain in the correct way, it's like moving sideways"):
    // each drop must move along its own streak (head - tail), not across it.
    const { ctx, page } = await open(b, "raster", { query: "?season=normal&wx=none" });
    await page.waitForFunction(() => window.PNSky && PNSky.ctx && PNSky.ctx(), null, { timeout: 20000 }).catch(() => {});
    const r = await page.evaluate(() => {
      const c = PNSky.ctx(); if (!c || !PNSky._sc) return { err: "no sky" };
      const g = c.g, sc = PNSky._sc.rain(2, false), frames = [];
      for (const t of [5, 5.01]) { const mv = [], ln = []; g.moveTo = (x, y) => mv.push([x, y]); g.lineTo = (x, y) => ln.push([x, y]); sc.draw(t, 1); delete g.moveTo; delete g.lineTo; frames.push({ mv, ln }); }
      let bad = 0, n = 0, worst = 0;
      for (let i = 0; i < Math.min(frames[0].ln.length, frames[1].ln.length); i++) {
        const h1 = frames[0].mv[i], h2 = frames[1].mv[i], tl = frames[0].ln[i], dx = h2[0] - h1[0], dy = h2[1] - h1[1];
        if (!(dy > 0 && dy < 40 && Math.abs(dx) < 40)) continue;   // skip a drop that wrapped to the top
        const sx = h1[0] - tl[0], sy = h1[1] - tl[1], a = Math.abs(Math.atan2(dx, dy) - Math.atan2(sx, sy)) * 180 / Math.PI;
        n++; worst = Math.max(worst, a); if (a > 2) bad++;
      }
      return { n, bad, worst: Math.round(worst * 10) / 10 };
    });
    ok(!r.err && r.n > 20 && r.bad === 0, "rain: every drop falls along its streak (no sideways slide)", r);
    await ctx.close();
  }
  if (ONLY.test("tap")) {
    const { ctx, page, errs } = await open(b, "fb");
    for (const [season, fam] of [["xmas", "xmas"], ["newyear", "newyear"], ["midsummer", "midsummer"], ["valborg", "valborg"], ["autumn", "autumn"], ["normal", "normal"], ["spring", "spring"], ["star", "star"], ["knut", "goat"], ["lunar", "lantern"], ["semla", "semla"], ["heart", "heart"]]) {
      await force(page, { season, wx: "none" }); await wait(page, 100);
      const r = await page.evaluate(() => { document.querySelectorAll(".pm-burst,.ss-tap").forEach((x) => x.remove()); MYCOUNT._burst(3, 2); const h = document.querySelector(".pm-burst"), c = h && h.querySelector(".ss-tap"), kids = h ? [...h.children].map((x) => x.className) : [];
        return { fam: h && h.getAttribute("data-fam"), canvas: !!c, mark: !!(h && h.querySelector(".ss-mark")), order: kids, bits: h ? h.querySelectorAll(".pm-p").length : -1 }; });
      // sweepC T-01 (13 Dec, owner O-1): every drink gets the same calm answer: the count roll + ONE still season mark (no moving effect)
      ok(r.fam === fam && !r.canvas && r.mark && r.bits === 0, season + ": the calm " + fam + " season mark by the number, no moving tap effect, no bits (T-01)", r);
    }
    const rep = await page.evaluate(() => { let p = "", same = 0; for (let i = 0; i < 40; i++) { const x = PNTapFx._choose({ f: "xmas" }); if (x === p) same++; p = x; } return same; });
    ok(rep === 0, "never the same effect twice in a row (40 picks)", rep);
    // tapmix (owner A6 "different every time"): 8 picks on a normal day = all 8 different effects (5 normal + c1, c2, c3)
    const bagR = await page.evaluate(() => { PNTapFx._reset(); const a = []; for (let i = 0; i < 8; i++) a.push(PNTapFx._choose({ f: "normal" })); return a; });
    ok(new Set(bagR).size === 8 && ["c1", "c2", "c3"].every((x) => bagR.includes(x)), "normal day: 8 taps = 8 different effects, c1/c2/c3 included", bagR);
    await page.evaluate(() => { document.querySelectorAll(".pm-burst,.ss-tap").forEach((x) => x.remove()); MYCOUNT._burst(3, 2); });
    await wait(page, 2900);   // tapmix: c1-c3 run 2.0-2.2 s (+ one frame)
    ok(await page.evaluate(() => !document.querySelector(".ss-tap") && PNTapFx.running() === 0), "no moving tap effect runs (T-01)");
    const calm = await page.evaluate(() => { document.querySelectorAll(".pm-burst").forEach((x) => x.remove()); MYCOUNT._burst(9, 8); const h = document.querySelector(".pm-burst"); return { tap: !!h.querySelector(".ss-tap"), mark: !!h.querySelector(".ss-mark") }; });
    ok(!calm.tap && calm.mark, "at 9 drinks: the same calm answer as at 3 (one still season mark)", calm);
    ok(errs.length === 0, "tap: no page error", errs);
    await ctx.close();
    const rm = await open(b, "fb", { reduced: true });
    const r2 = await rm.page.evaluate(() => { PNSeason._force({ season: "xmas", wx: "none" }); MYCOUNT._burst(3, 2); const h = document.querySelector(".pm-burst"); return { tap: !!document.querySelector(".ss-tap"), mark: !!(h && h.querySelector(".ss-mark")) }; });
    ok(!r2.tap && r2.mark, "reduced motion: no moving effect, one still season mark", r2);
    await rm.ctx.close();
    const st = await open(b, "fb", { query: "?app=android" });
    const r3 = await st.page.evaluate(() => { PNSeason._force({ season: "xmas", wx: "none" }); MYCOUNT._burst(3, 2); return { store: !!window.OLNU_STORE, on: PNTapFx.on(), tap: !!document.querySelector(".ss-tap"), plays: PNTapFx.stats.plays, dress: PNDress.state().dress }; });
    ok(r3.store && !r3.on && !r3.tap && r3.plays === 0, "store build: no tap effect at all", r3);
    await st.ctx.close();
  }
}
const COOL = ["c1", "c2", "c3"];   // tapmix (owner A6, 17 Nov): the 3 cooler effects are in every family
const FAMS = { xmas: ["x1", "x2", "x3", "x4", "x5", ...COOL], newyear: ["n1", "n2", "n3", "n4", "n5", ...COOL], midsummer: ["m1", "m2", "m3", "m4", "m5", ...COOL], valborg: ["v1", "v2", "v3", "v4", "v5", ...COOL], autumn: ["a1", "a2", "a3", "a4", "a5", ...COOL], normal: ["o1", "o2", "o3", "o4", "o5", ...COOL], spring: ["o1", "o2", "o3", "o4", "o5", "v3", "v4", "v5", ...COOL] };
function PNfams(f) { return FAMS[f] || []; }

/* ---------- map (GL) ---------- */
// the screen box of each DRAWN decoration (queryRenderedFeatures), sizes as in seasonmap.js
const decoBoxes = (page) => page.evaluate(() => {
  const m = __gm(), z = m.getZoom(), SIZE = { tree: [100, 132], advent: [74, 84], lucia: [84, 76], pole: [72, 124], fire: [92, 112] };
  const s = [[13, 0.32], [15, 0.55], [17, 0.9], [19, 1.3]]; let k = 1.3; for (let i = 1; i < s.length; i++) if (z <= s[i][0]) { k = s[i - 1][1] + (s[i][1] - s[i - 1][1]) * (z - s[i - 1][0]) / (s[i][0] - s[i - 1][0]); break; }
  const out = [];
  m.queryRenderedFeatures({ layers: ["pn-ss-deco"].filter((l) => m.getLayer(l)) }).forEach((f) => { const p = m.project(f.geometry.coordinates), kk = f.properties.k, sz = SIZE[kk];
    if (sz) { const w = sz[0] * k * (f.properties.sz || 1), h = sz[1] * k * (f.properties.sz || 1); out.push({ k: kk, l: p.x - w / 2, r: p.x + w / 2, t: p.y - h, b: p.y }); } });
  return out;
});
// every pin box on screen: GL bar icons + names, my marker, every DOM marker (faces, people)
const pinBoxes = (page) => page.evaluate(() => {
  const out = GLBARS.rects().map((r) => ({ l: r.l, r: r.r, t: r.t, b: r.b, id: r.id }));
  const me = GLBARS._me(); if (me && me.px) out.push({ l: me.px.x - me.px.r, r: me.px.x + me.px.r, t: me.px.y - me.px.r, b: me.px.y + me.px.r, id: "me" });
  const c = __map.getContainer(), cr = c.getBoundingClientRect();
  c.querySelectorAll(".leaflet-marker-icon").forEach((el) => { if (el.offsetParent === null) return; const r = el.getBoundingClientRect(); if (r.width > 2 && r.width < 200) out.push({ l: r.left - cr.left, r: r.right - cr.left, t: r.top - cr.top, b: r.bottom - cr.top, id: "dom", cls: el.className.replace(/leaflet-\S+/g, "").trim().slice(0, 30) }); });
  return out;
});
// wait until the season map has DONE its work for this view (seasonsfix 24 Nov: fixed waits read the tree half-way:
// CI saw the tree culled at pitch 50 but read 'hidden' after the view was flat again). Map still + loaded, no build or pin
// check waiting (PNSeasonMap._pending), the build / cull counters still for 4 checks (600 ms), then 2 frames (drawn).
const settle = (page, ms) => page.evaluate((ms) => new Promise((res) => { const m = __gm(), t0 = Date.now(); let last = "", same = 0;
  const tick = () => { const s = PNSeasonMap.stats, k = s.builds + "," + (s.culls || 0), calm = m.loaded() && !m.isMoving() && !(PNSeasonMap._pending && PNSeasonMap._pending());
    same = calm && k === last ? same + 1 : 0; last = k;
    if (same >= 4 || Date.now() - t0 > ms) return requestAnimationFrame(() => requestAnimationFrame(() => res(same >= 4)));
    setTimeout(tick, 150); };
  tick(); }), ms || 12000);
// the tree now: the app's flag, the 3D layer, and what is DRAWN (rendered features of the drawn tree)
const treeNow = (page) => page.evaluate(() => { const m = __gm(), tr = PNSeasonMap.feats().filter((x) => x.k === "tree")[0];
  const drawn = m.getLayer("pn-ss-deco") ? m.queryRenderedFeatures({ layers: ["pn-ss-deco"] }).filter((f) => f.properties.k === "tree").length : 0;
  return { tree: !!tr, h: tr ? tr.h : -1, p: tr ? tr.p : null, model: PNSeasonMap.stats.model, vis: m.getLayer("pn-ss-tree3d") ? m.getLayoutProperty("pn-ss-tree3d", "visibility") : "none", drawn, pitch: Math.round(m.getPitch()), bearing: Math.round(m.getBearing()) }; });
async function runGL(b) {
  if (ONLY.test("map") || ONLY.test("sky")) {
    const { ctx, page, errs } = await open(b, "gl", { query: "?season=xmas&wx=none&light=0" });
    let worst = [], drawn = 0;
    await page.waitForFunction(() => window.PNSeasonMap && PNSeasonMap.stats.feats > 0, null, { timeout: 30000 }).catch(() => {});
    for (const z of [17, 16.5, 16, 15.5, 15]) {
      await view(page, LUD, z, 1500); await settle(page);
      const d = await decoBoxes(page), p = await pinBoxes(page); drawn = Math.max(drawn, d.length);
      d.forEach((x) => p.forEach((y) => { if (inter(x, y)) worst.push({ z, k: x.k, pin: y.id, cls: y.cls, deco: [x.l, x.t, x.r, x.b].map(Math.round), box: [y.l, y.t, y.r, y.b].map(Math.round) }); }));
    }
    const st = await page.evaluate(() => PNSeasonMap.stats);
    const fk = await page.evaluate(() => PNSeasonMap.feats().map((x) => x.k)), sl = await page.evaluate(() => STRINGS3D._state());
    ok(st.street && fk.includes("tree") && sl.wires > 5 && (st.churches === 0 || fk.some((k) => k === "advent" || k === "lucia")), "Christmas: the shopping street found in the map data (" + st.street + "), the tree, " + sl.wires + " strings of light over the street (I-198), candles at the churches found (" + st.churches + "), no hand list", { st, fk, sl });
    ok(drawn > 0, "Christmas decorations are drawn on the map (" + drawn + " pieces at most in one view)", drawn);
    ok(worst.length === 0, "NOTHING covers a pin: no drawn decoration box touches a bar icon, a bar name, my marker or a DOM pin (5 zooms)", worst.slice(0, 8));
    // a layer in a basemap slot ("middle": the park pattern, the 3D tree; "top": the strings of light beside Mapbox's own houses) is drawn under every root layer (all bar layers are root)
    const lay = await page.evaluate(() => { const S = __gm().getStyle().layers, L = S.map((l) => l.id), first = L.findIndex((id) => /^olnu-(place|bar-)/.test(id));
      return { ss: PNSeasonMap._layers().map((id) => { const l = S.find((x) => x.id === id); return { id, i: L.indexOf(id), slot: l && l.slot || "" }; }), first }; });
    const str = await page.evaluate(() => { const m = __gm(), L = m.style._order, l = m.getLayer(STRINGS3D.LAYER); return { slot: (l && l.slot) || "", i: L.indexOf(STRINGS3D.LAYER), first: L.findIndex((id) => /^olnu-(place|bar-)/.test(id)) }; });
    ok(str.i >= 0 && (/^(middle|top)$/.test(str.slot) || str.first < 0 || str.i < str.first), "the strings of light are UNDER the bar layers too: a bar, a name and a face are always in front", str);
    ok(lay.first < 0 || lay.ss.every((x) => x.slot === "middle" || x.slot === "bottom" || (x.i >= 0 && x.i < lay.first)), "every decoration layer is UNDER the bar layers", lay);
    // the 3D tree only in the tilted view. The rule holds in EVERY tilted view: the 3D tree shows exactly when the tree is not
    // hidden (its box touches no pin), the drawn tree never shows tilted. At least one tilted view (4 directions, z 17, then
    // z 18) must show the 3D tree. All read after the app settled in THAT view (old test: a fixed 800 ms, 'hidden' read flat).
    const t0 = await treeNow(page); if (t0.p) { await view(page, [t0.p[1], t0.p[0]], 17, 800); await settle(page); }
    const flat = await treeNow(page), tl = [];
    for (const z of [17, 18]) {
      if (tl.some((x) => x.vis === "visible")) break;
      if (z !== 17 && t0.p) { await view(page, [t0.p[1], t0.p[0]], z, 800); await settle(page); }
      for (const bearing of [0, 90, 180, 270]) {
        // at once (same task as pitchend, before any rebuild): the 3D tree must not show while the tree box touches a pin
        const early = await page.evaluate((bearing) => { const m = __gm(); m.setMaxPitch(70); m.jumpTo({ pitch: 50, bearing }); m.fire("pitchend");
          const tr = PNSeasonMap.feats().filter((x) => x.k === "tree")[0], P = PNSeasonMap.pins(); if (!tr) return { touch: false, vis: "none" };
          const s = [[13, 0.32], [15, 0.55], [17, 0.9], [19, 1.3]], z = m.getZoom(); let k = 1.3; for (let i = 1; i < s.length; i++) if (z <= s[i][0]) { k = s[i - 1][1] + (s[i][1] - s[i - 1][1]) * (z - s[i - 1][0]) / (s[i][0] - s[i - 1][0]); break; }
          const c = m.project(tr.p), w = 100 * k, h = 132 * k, x = [c.x - w / 2, c.y - h, c.x + w / 2, c.y];
          return { touch: P.some((r) => x[0] < r[2] && x[2] > r[0] && x[1] < r[3] && x[3] > r[1]), vis: m.getLayer("pn-ss-tree3d") ? m.getLayoutProperty("pn-ss-tree3d", "visibility") : "none" }; }, bearing);
        await settle(page); const t = await treeNow(page); t.z = z; t.early = early; tl.push(t);
        if (t.vis === "visible") break;
      }
    }
    await page.evaluate(() => { const m = __gm(); m.jumpTo({ pitch: 0, bearing: 0 }); m.fire("pitchend"); }); await settle(page);
    const back = await treeNow(page);
    const same = tl.every((t) => t.pitch >= 45 && t.drawn === 0 && (t.vis === "visible") === (t.h === 0) && !(t.early.touch && t.early.vis === "visible"));
    ok(flat.tree && flat.model && flat.vis !== "visible" && flat.h === 0 && flat.drawn > 0 && same && tl.some((t) => t.vis === "visible") && back.vis !== "visible" && back.h === 0 && back.drawn > 0,
      "the real 3D tree shows only in the tilted view, exactly when the tree touches no pin (and the drawn tree is shown flat)", { flat, tl, back });
    // the snow canvas: snow falls, and every pin centre stays clear (a hole)
    await view(page, LUD, 16, 1500);
    await force(page, { wx: "snow3" }); await wait(page, 3000);
    const sk = await page.evaluate(() => { const c = document.querySelector(".ss-sky"), g = c && c.getContext("2d"), R = c ? c.width / c.clientWidth : 1, rs = GLBARS.rects().filter((r) => !r.lbl);
      let sum = 0; if (g) { const d = g.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 64) sum += d[i]; }
      const at = rs.map((r) => { const x = Math.round((r.l + r.r) / 2 * R), y = Math.round((r.t + r.b) / 2 * R); return x > 0 && y > 0 && x < c.width && y < c.height ? g.getImageData(x, y, 1, 1).data[3] : 0; });
      return { active: PNSky.active(), sum, pins: rs.length, at, holes: PNSky.stats.holes }; });
    ok(sk.active.includes("snow") && sk.sum > 0, "snow weather: our own snow falls on the map", sk);
    ok(sk.pins > 0 && sk.at.every((a) => a === 0), "the snow canvas has a hole at every bar icon (nothing falls ON a pin)", sk);
    await force(page, { wx: "none" });
    ok(errs.length === 0, "map: no page error", errs);
    await ctx.close();
  }
  if (ONLY.test("map")) {
    const st = await open(b, "gl", { query: "?season=xmas&wx=none&app=android" });
    await view(st.page, LUD, 16, 2500);
    await st.page.waitForFunction(() => window.PNSeasonMap && PNSeasonMap.stats.feats > 0, null, { timeout: 30000 }).catch(() => {});
    const r = await st.page.evaluate(() => ({ store: !!window.OLNU_STORE, feats: PNSeasonMap.stats.feats, wires: STRINGS3D._state().wires }));
    ok(r.store && r.feats > 0, "store build: the map decorations stay (no drinking celebration in them)", r);
    await st.ctx.close();
    const off = await open(b, "gl", { query: "?season=xmas&wx=snow" });
    await off.page.evaluate(() => { localStorage.setItem("pn_alive_off", "1"); PNSeason._force({ season: "xmas", wx: "snow" }); PNSky._plan(); PNSeasonMap._build(); });
    await view(off.page, LUD, 16, 2000);
    const r2 = await off.page.evaluate(() => ({ feats: PNSeasonMap.stats.feats, wires: STRINGS3D._state().wires, sky: PNSky.active() }));
    ok(r2.feats === 0 && r2.wires === 0 && r2.sky.length === 0, "'Levande karta: av': no decorations and no snow", r2);
    await off.ctx.close();
  }
  // seasonsfix (24 Nov, CI run 45454158432: the tree on a DOM pin at z 15.5): a DOM pin that comes, moves or goes while the
  // map stands still (a poll, my position, Levande karta sparks) gives NO map "idle" when nothing else moves. Reduced motion =
  // no twinkle = no idle at all, so only a pin watch can see it. The tree must hide at once and come back when the pin goes.
  if (ONLY.test("map")) {
    const { ctx, page, errs } = await open(b, "gl", { reduced: true, query: "?season=xmas&wx=none&light=0" });
    await page.waitForFunction(() => window.PNSeasonMap && PNSeasonMap.stats.tree, null, { timeout: 30000 }).catch(() => {});
    await view(page, LUD, 16.5, 800); await settle(page);
    let t = await treeNow(page); if (t.p) { await view(page, [t.p[1] - 0.0004, t.p[0]], 16.5, 800); await settle(page); }
    const a = await treeNow(page), q = [];
    const pin = (ll) => page.evaluate((ll) => { if (!window.__xpin) window.__xpin = L.marker(ll, { interactive: false, icon: L.divIcon({ className: "x-pin", iconSize: [30, 30], iconAnchor: [15, 30] }) }).addTo(__map); else __xpin.setLatLng(ll); }, ll);
    if (a.p) {
      await pin([a.p[1], a.p[0]]); await wait(page, 300); await settle(page); q.push(["comes", await treeNow(page)]);
      await pin([a.p[1] + 0.01, a.p[0]]); await wait(page, 300); await settle(page); q.push(["moves away", await treeNow(page)]);
      await pin([a.p[1], a.p[0]]); await wait(page, 300); await settle(page); q.push(["moves on", await treeNow(page)]);
      await page.evaluate(() => { __map.removeLayer(__xpin); }); await wait(page, 300); await settle(page); q.push(["goes", await treeNow(page)]);
    }
    const want = [1, 0, 1, 0];
    ok(a.tree && a.h === 0 && a.drawn > 0 && q.length === 4 && q.every((x, i) => x[1].h === want[i] && (x[1].drawn > 0) === !want[i]),
      "a DOM pin that comes / moves onto / leaves the tree while the map stands still: the tree hides at once and comes back", { a, q: q.map((x) => [x[0], x[1].h, x[1].drawn]) });
    ok(errs.length === 0, "pin watch: no page error", errs);
    await ctx.close();
  }
  if (ONLY.test("ends")) {
    const { ctx, page, errs } = await open(b, "gl", { clock: true, query: "?season=xmas&wx=snow&light=0" });
    await view(page, LUD, 16, 2000);
    await page.waitForFunction(() => window.PNSky && PNSky.active().includes("snow") && PNSeasonMap.stats.anim > 0, null, { timeout: 30000 }).catch(() => {});
    const a0 = await page.evaluate(() => ({ sky: PNSky.active(), anim: PNSeasonMap.stats.anim }));
    for (let i = 0; i < 14; i++) await page.clock.fastForward(3000);   // 42 s: jump (fire each timer once), do not draw every frame
    await page.clock.runFor(100); await wait(page, 600);
    const a1 = await page.evaluate(() => { const c = document.querySelector(".ss-sky"), g = c.getContext("2d"), d = g.getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 3; i < d.length; i += 64) s += d[i]; return { sky: PNSky.active(), sum: s, anim: PNSeasonMap.stats.anim }; });
    await page.clock.fastForward(6000); await page.clock.runFor(100); await wait(page, 300);   // (the last step that was due sees the end and stops)
    const a2 = await page.evaluate(() => PNSeasonMap.stats.anim);
    await page.clock.fastForward(6000); await page.clock.runFor(100); await wait(page, 300);
    const a3 = await page.evaluate(() => PNSeasonMap.stats.anim);
    ok(a0.sky.includes("snow") && a1.sky.length === 0 && a1.sum === 0, "snow ends by 30 s (12 s since sweepC T-63; + fade): no scene, an empty canvas", { a0, a1 });
    ok(a1.anim > a0.anim && a2 - a1.anim <= 1 && a3 === a2, "the twinkle on the map stops by 40 s (no more steps)", { a0: a0.anim, a1: a1.anim, a2, a3 });
    await page.evaluate(() => { PNSeason._force({ season: "fireworks", wx: "none" }); PNSky.add(PNSkyFx.fireworks()); });
    await page.clock.runFor(1000); const f0 = await page.evaluate(() => PNSky.active());
    for (let i = 0; i < 16; i++) await page.clock.fastForward(3000); await page.clock.runFor(100); await wait(page, 400); const f1 = await page.evaluate(() => PNSky.active());
    ok(f0.includes("fireworks") && !f1.includes("fireworks"), "the fireworks show ends (about 46 s)", { f0, f1 });
    ok(errs.length === 0, "ends: no page error", errs);
    await ctx.close();
  }
}
(async () => {
  console.log("seasons " + (TOKEN ? "real token" : "stub GL"));
  const b = await chromium.launch(launchOpts(["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]));
  try { await runUI(b); } catch (e) { ok(false, "exception " + e.message.split("\n")[0]); }
  try { await runGL(b); } catch (e) { ok(false, "exception " + e.message.split("\n")[0]); }
  await b.close();
  console.log("\nseasons-pw: " + pass + " pass, " + fail + " fail");
  process.exit(fail ? 1 : 0);
})();
