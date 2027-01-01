// seasoncard-pw.js (owner 1 Jan 2027: "You can prepare for Chinese New Year. You can prepare for the Slavic Christmas or New Year's"):
// what a user sees and can do on the feast days of January and February: js/seasoncal.js, js/seasoncard.js, js/mapobj.js, js/seasonmap.js.
//  star   6 January 20:00: the star hat and the green button, the sign on the water, ONE card by itself (not in the first 10 s, once a
//         day), a tap on it = the sheet: picture, three lines, greetings with the right letters, a tap sends one, "Visa på kartan"
//  knut   13 January 20:00: the goat hat, no lights, the tree lies on the street; a tap throws it out, and it stays away
//  lunar  6 February 20:00: the lion, strings of lanterns over the street and none at a bar's door, the red envelope and its wish
//  show   the first star lights up over the star on the lake when it is dark (once a day); 20 February: paper lanterns rise
//  days   the looks of each day; the semla and the hearts; a phone in Moscow and one in Seoul; reduced motion; Levande karta off
// Stub Mapbox (no token) + the __PN_SEASON_TILES hook. usage: node seasoncard-pw.js <port> [sections regex]   env SHOTS=<dir>: pictures
const { H, launchOpts } = require("./map3-lib.js"); const { chromium } = require("playwright"); const fs = require("fs");
const PORT = process.argv[2], ONLY = new RegExp(process.argv[3] || "."), SHOTS = process.env.SHOTS || (process.env.CI ? require("./env.js").OUT + "ui1-shots" : "");
let pass = 0, fail = 0; const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x === undefined || c ? "" : " " + JSON.stringify(x).slice(0, 900))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) }), wait = (p, ms) => p.waitForTimeout(ms);
const STYLE = { version: 8, name: "stub", sources: { lake: { type: "geojson", data: { type: "Polygon", coordinates: [[[15.165, 60.1496], [15.1795, 60.1496], [15.1812, 60.1526], [15.1806, 60.1562], [15.165, 60.1562], [15.165, 60.1496]]] } } }, layers: [{ id: "bg", type: "background", paint: { "background-color": "#6a6790" } }, { id: "lake", type: "fill", source: "lake", paint: { "fill-color": "#2a78e8" } }] };
// the town for the stub map: Storgatan past the bars, a side street, a church, a park, the lake in the west
const TILES = () => (sl) => {
  const L = (c, name, cls) => ({ properties: { name, class: cls, iso_3166_1: "SE" }, geometry: { type: "LineString", coordinates: c } });
  if (sl === "road") return [L([[15.1840, 60.1488], [15.1868, 60.1499], [15.1883, 60.1510], [15.1900, 60.1522]], "Storgatan", "pedestrian"), L([[15.1830, 60.1517], [15.1920, 60.1495]], "Eriksgatan", "street")];
  if (sl === "poi_label") return [{ properties: { maki: "religious-christian", name: "Kyrkan", class: "religion" }, geometry: { type: "Point", coordinates: [15.1883, 60.1532] } }];
  if (sl === "water") return [{ properties: {}, geometry: { type: "Polygon", coordinates: [[[15.165, 60.1496], [15.1795, 60.1496], [15.1812, 60.1526], [15.1806, 60.1562], [15.165, 60.1562], [15.165, 60.1496]]] } }];
  return [];
};
const TOWN = [60.1524, 15.1805], BAR = [60.14997, 15.18679];
async function open(b, query, o = {}) {
  const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { reduced: !!o.reduced, checkin: false });
  await ctx.addInitScript(`window.PN_DEV = true; window.__PN_SEASON_TILES = (${TILES.toString()})(); window.__sent = []; Object.defineProperty(navigator, "share", { configurable: true, value: (o) => { window.__sent.push(o.text); return Promise.resolve(); } });`);
  if (o.init) await ctx.addInitScript(o.init);
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: "pk.mapstubmapstubmapstubmapstub.stub" }));
  await page.route(/^https:\/\/(api|events)\.mapbox\.com\//, (r) => (/\/styles\/v1\//.test(r.request().url()) ? J(r, STYLE) : r.fulfill({ status: 204, body: "" })));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    try { const x = await fetch("http://127.0.0.1:" + PORT + p + u.search); await r.fulfill({ status: x.status, body: Buffer.from(await x.arrayBuffer()), headers: { "content-type": x.headers.get("content-type") || "text/html" } }); } catch (e) { r.abort().catch(() => {}); } });
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message.slice(0, 200)); }); page.on("console", (m) => { if (/pn (mapobj|season)/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  const go = () => page.goto("https://tunela.github.io/Beer-map/" + query, { waitUntil: "domcontentloaded", timeout: 60000 }).then(() => page.waitForFunction(() => window.GLBARS && GLBARS.on() && window.PNHoliday && window.PNMapObj, null, { timeout: 45000 }).catch(() => console.log("GL not on"))); await go();
  await page.evaluate(() => { window.__gm = () => BASEMAP.mapbox().getMapboxMap(); });
  return { ctx, page, errs, go };
}
const view = async (page, ll, z, pitch, ms) => { await page.evaluate(([l, q, p]) => { __map.closePopup(); __map.setView(l, q, { animate: false }); __gm().setPitch(p || 0); }, [ll, z, pitch]); await wait(page, ms || 1600); };
const shot = async (p, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: SHOTS + "/" + n + ".png" }); } };
const cardNow = (page) => page.evaluate(() => { const c = document.getElementById("dl-cap"); return c && c.classList.contains("dl-in") && c.classList.contains("dl-cap-hol") ? c.textContent : ""; });
const put = (page, id) => page.waitForFunction((id) => PNMapObj.where(id), id, { timeout: 15000 }).then(() => true, () => false);
const tapAt = async (page, ll, dx, dy) => { const p = await page.evaluate((w) => { const q = __gm().project(w), r = __map.getContainer().getBoundingClientRect(); return { x: q.x + r.left, y: q.y + r.top }; }, ll); await page.mouse.click(p.x + (dx || 0), p.y + (dy || 0)); await wait(page, 300); return p; };
const calm = (page) => page.evaluate(() => { PN.popq._reset(); PN.popq._idle(9000); });   // as if the app was open and nobody touched it for a while

async function star(b) {
  const { ctx, page, errs, go } = await open(b, "?date=2027-01-06T20:00&wx=none&light=0"); await view(page, TOWN, 14.8);
  const d = await page.evaluate(() => PNDress.state()); ok(d.dress === "star" && d.color === "ep" && d.label === "ÖL!", "6 January: the star hat and the green button, the label stays ÖL!", d);
  ok(await put(page, "orthojul"), "the sign lies on the water near the bars"); await wait(page, 1800); await shot(page, "star-town");
  const up = () => page.waitForFunction(() => { const c = document.getElementById("dl-cap"); return c && c.classList.contains("dl-cap-hol") && c.classList.contains("dl-in"); }, null, { timeout: 20000 }).catch(() => {}); await up();
  if (!(await cardNow(page))) { const q = await page.evaluate(() => ({ s: PN.popq._state(), log: PN.popq._log.map((x) => x.key + "@" + x.t) })); console.log("popq", JSON.stringify(q)); ok(q.s.auto > 0 && q.s.q.includes("hol:0"), "news of friends came first: the card waits for its turn", q);   // the next one may come 2 minutes later: the test does not wait for that
    await calm(page); await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await up(); } const c1 = await cardNow(page), t = await page.evaluate(() => Math.round(performance.now()));
  ok(/Ortodox julafton/.test(c1) && /Första stjärnan är tänd/.test(c1) && t > 10000, "one card comes by itself, not in the first 10 s", { c1, t }); await wait(page, 400); await shot(page, "star-card");
  ok(await page.evaluate(() => /^url\("?data:image\/png/.test(getComputedStyle(document.getElementById("dl-cap"), "::before").backgroundImage)), "the card has its small picture"); await page.evaluate(() => PNHoliday.show("orthoeve", false)); await wait(page, 400);
  await page.click("#dl-cap"); await page.waitForSelector(".hol-hi .ds-row", { timeout: 6000 }).catch(() => {}); await wait(page, 900);
  const s = await page.evaluate(() => { const q = (x) => [...document.querySelectorAll(x)], cv = document.querySelector(".hol-pic"), g = cv && cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; g && i < g.length; i += 400) if (g[i + 3] > 200) n++;
    return { title: document.getElementById("sheet-title").textContent, li: q(".hol-li").length, hi: q(".hol-hi b").map((x) => x.lang + ":" + x.textContent), small: q(".hol-hi .ds-row, .hol-go").filter((x) => x.getBoundingClientRect().height < 44).length, px: n, wide: document.getElementById("sheet-body").scrollWidth <= document.getElementById("sheet-body").clientWidth }; });
  ok(s.title === "Ortodox julafton" && s.li === 3 && s.px > 200 && s.small === 0 && s.wide, "a tap on the card: a sheet with a picture, three lines, rows of 44 px or more, nothing cut", s);
  ok(s.hi.length === 7 && s.hi.includes("ru:С Рождеством!") && s.hi.includes("sr:Срећан Божић!") && s.hi.includes("ka:გილოცავთ შობას!"), "the greetings with their own letters, each marked with its language", s.hi); await shot(page, "star-sheet");
  await page.click(".hol-hi li:nth-child(2) .ds-row"); await wait(page, 300); ok((await page.evaluate(() => __sent.join())) === s.hi[1].slice(3), "a tap on a greeting opens the phone's share sheet with that text"); await page.evaluate(() => { const g = document.querySelector(".hol-go"); g && g.scrollIntoView({ block: "center" }); }); await wait(page, 300); await shot(page, "star-sheet2");
  await page.click(".hol-go"); await wait(page, 1500); const at = await page.evaluate(() => { const c = __map.getCenter(), w = PNMapObj.where("orthojul"); return { hid: document.getElementById("sheet").hidden, d: Math.abs(c.lat - w[1]) + Math.abs(c.lng - w[0]), z: __map.getZoom() }; }); ok(at.hid && at.d < 0.001 && at.z > 15, "'Visa på kartan': the sheet closes and the sign is in the middle", at); await shot(page, "star-near");
  await calm(page); await page.evaluate(() => { const c = document.getElementById("dl-cap"); c && c.remove(); PNHoliday._offer(); }); await wait(page, 1500); ok(!(await cardNow(page)), "the card comes once a day");
  const w = await page.evaluate(() => PNMapObj.where("orthojul")); await wait(page, 3200); const n0 = await page.evaluate(() => document.getElementById("toasts").children.length); await tapAt(page, [w[0] - 110 / 55408, w[1]]); const c2 = await cardNow(page); ok(/Första stjärnan/.test(c2) && (await page.evaluate(() => document.getElementById("toasts").children.length)) === n0, "a tap on the sign: the same card, no second text", c2);
  await page.evaluate(() => PNSeason._force({ date: "2027-01-08T06:00" })); await wait(page, 1500); ok(await page.evaluate(() => !__gm().getLayer("pn-o-orthojul") && PNDress.state().dress === "santa"), "8 January 05:00: the sign is gone, Santa is back until Knut");
  ok(errs.length === 0, "star: no page errors", errs); await go(); await calm(page); await wait(page, 2500); ok(!(await cardNow(page)), "also not again after a new start on the same day"); await ctx.close();
}
async function knut(b) {
  const { ctx, page, errs } = await open(b, "?date=2027-01-13T20:00&wx=none&light=0"); await view(page, TOWN, 14.8); ok(await put(page, "knut"), "13 January: the straw goat and the thrown-out tree lie on the water"); await wait(page, 1800); await shot(page, "knut-town");
  await view(page, [60.1497, 15.1858], 17, 0, 1200); await page.waitForFunction(() => PNSeasonMap.feats().some((x) => x.k === "treedown") && !PNSeasonMap._pending(), null, { timeout: 15000 }).catch(() => {}); const f = await page.evaluate(() => ({ k: PNSeasonMap.feats().map((x) => x.k + x.h), bulbs: PNSeasonMap.stats.bulbs, p: (PNSeasonMap.feats().filter((x) => x.k === "treedown")[0] || {}).p, d: PNDress.state().dress }));
  ok(f.d === "goat" && f.k.some((x) => /^treedown/.test(x)) && f.bulbs === 0 && !f.k.some((x) => /^tree\d/.test(x)), "the goat hat, the lights are out and the tree lies on the street", f);
  const eat = f.p && (await page.evaluate((p) => Math.round(Math.min(...BARS.around(p[1], p[0], 300).places.map((x) => Math.hypot((x.bar.lng - p[0]) * 55408, (x.bar.lat - p[1]) * 111400)))), f.p)); ok(eat >= 31, "the tree lies 32 m from each restaurant: a finger on the tree does not open a restaurant", eat);
  if (f.p) { await view(page, [f.p[1] + 0.00012, f.p[0]], 17.6, 0, 1500); await page.waitForFunction(() => __gm().queryRenderedFeatures({ layers: ["pn-ss-deco"] }).length > 0, null, { timeout: 15000 }).catch(() => {}); await shot(page, "knut-tree"); const q = await page.evaluate((w) => { const q = __gm().project(w), r = __map.getContainer().getBoundingClientRect(); return { x: q.x + r.left, y: q.y + r.top - 16 }; }, f.p); await page.mouse.click(q.x, q.y); ok(await page.evaluate(() => !PNSeasonMap.feats().some((x) => x.k === "treedown") && PNSky.active().includes("treeout")), "a tap: the tree flies, and at the same moment the lying one leaves the street (never two trees)"); await wait(page, 300);
    for (let i = 0; i < 3; i++) await shot(page, "knut-throw-" + i); const c = await cardNow(page); ok(/Ut med granen!/.test(c), "a tap on the tree: it flies out, one text", { c, q });
    await wait(page, 2500); ok(await page.evaluate(() => !PNSeasonMap.feats().some((x) => x.k === "treedown") && localStorage.getItem("pn.knut") === "2027"), "the tree is gone, and it stays away this year"); }
  ok(errs.length === 0, "knut: no page errors", errs); await ctx.close();
}
async function lunar(b) {
  const { ctx, page, errs } = await open(b, "?date=2027-02-05T20:00&wx=none&light=0"); await view(page, TOWN, 14.8); ok(await put(page, "lunar"), "5 February: the gate and the goat lie on the water"); await wait(page, 1800); await shot(page, "lunar-town");
  await view(page, [60.1508, 15.1878], 17, 0, 1200); await page.waitForFunction(() => PNMapObj._on().lanterns && __gm().getLayer("pn-o-lanterns"), null, { timeout: 15000 }).catch(() => {}); const l = await page.evaluate(() => { const o = PNMapObj._on().lanterns, X = 111320 * Math.cos(60.15 * Math.PI / 180); return o && { n: o.many.length, near: Math.min(...o.many.map((q) => Math.min(...BARS.inBounds(__map.getBounds().pad(1), 400).map((b) => Math.hypot((b.lng - q.p[0]) * X, (b.lat - q.p[1]) * 111400))))), drawn: !!__gm().getLayer("pn-o-lanterns"), d: PNDress.state() }; });
  ok(l && l.n >= 4 && l.near >= 21 && l.drawn && l.d.dress === "lion" && l.d.color === "ln", "the lion on the red button, strings of lanterns over the shopping street, 22 m or more from each bar", l); await shot(page, "lunar-street");
  const lan = () => page.evaluate(() => JSON.stringify(PNMapObj._on().lanterns && PNMapObj._on().lanterns.many.map((q) => q.p))), l0 = await lan(); await page.evaluate(() => { const f = window.__PN_SEASON_TILES; window.__PN_SEASON_TILES = (sl) => (sl === "road" ? f(sl).slice(1) : f(sl)); });   // far out on the lake only a side street is loaded
  await view(page, [60.1530, 15.1700], 16, 0, 2500); await view(page, [60.1508, 15.1878], 17, 0, 2500); const l1 = await lan(); ok(l1 === l0, "a look at the lake does not move the lanterns to an other street", [l0.slice(0, 80), String(l1).slice(0, 80)]);
  await view(page, [60.1508, 15.1878], 17.2, 58, 2600); await shot(page, "lunar-street-3d");
  await page.evaluate(() => PNHoliday.sheet("lunar")); await page.waitForSelector(".hol-env", { timeout: 6000 }).catch(() => {}); await wait(page, 900); await shot(page, "lunar-env-1"); await page.click(".hol-env"); await wait(page, 380); await shot(page, "lunar-env-2"); await wait(page, 1100); await shot(page, "lunar-env-3");
  const e = await page.evaluate(() => { const c = document.querySelector(".hol-env-card"), b = c.querySelector("b"), r = c.getBoundingClientRect(), q = document.querySelector(".hol-env").getBoundingClientRect(); return { t: c.textContent, lang: b.lang, in: r.top >= q.top && r.bottom <= q.bottom && r.left >= q.left && r.right <= q.right, op: getComputedStyle(c).opacity, top: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest(".hol-env-card") === c, hi: [...document.querySelectorAll(".hol-hi b")].map((x) => x.textContent) }; });
  ok(/新年快乐/.test(e.t) && /Gott nytt år/.test(e.t) && e.lang === "zh-Hans" && e.in && e.op === "1" && e.top, "the red envelope opens: the wish of the day in front, inside its box", e); ok(e.hi.includes("Chúc mừng năm mới!") && e.hi.includes("새해 복 많이 받으세요!"), "greetings for China, Vietnam, Korea and Mongolia", e.hi);
  await page.click(".hol-env"); await wait(page, 300); ok(/新年快乐 Gott nytt år/.test(await page.evaluate(() => __sent.join())), "a second tap sends the wish on"); ok(errs.length === 0, "lunar: no page errors", errs); await ctx.close();
}
async function show(b) {
  const run = (page, id) => page.waitForFunction((id) => PNSky.stats.started.includes(id), id, { timeout: 25000 }).then(() => true, () => false);
  { const { ctx, page, errs } = await open(b, "?date=2027-01-05T20:00&wx=none&light=0"); await view(page, TOWN, 14.8); await put(page, "star"); ok(await run(page, "firststar"), "5 January 20:00: the first star lights up over the star on the lake"); await wait(page, 2600); await shot(page, "first-star");
    const r = await page.evaluate(() => ({ n: PNSky.stats.started.filter((x) => x === "firststar").length, k: localStorage.getItem("pn.show"), again: PNSeasonShow._want(PNSeason.now(), __gm()) })); await page.waitForFunction(() => !PNSky.active().includes("firststar"), null, { timeout: 15000 }).catch(() => {}); await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await wait(page, 5500);
    ok(r.n === 1 && r.k === "2027-1-5star" && (await page.evaluate(() => PNSky.stats.started.filter((x) => x === "firststar").length)) === 1 && !(await page.evaluate(() => PNSky.active().includes("firststar"))), "it ends by itself and comes once a day", r);
    await page.evaluate(() => PNSeason._force({ date: "2027-01-06T13:00" })); ok((await page.evaluate(() => PNSeasonShow._want(PNSeason.now(), __gm()))) === "", "not in daylight (6 January 13:00)"); ok(errs.length === 0, "first star: no page errors", errs); await ctx.close(); }
  { const { ctx, page, errs } = await open(b, "?date=2027-02-20T19:00&wx=none&light=0"); await view(page, TOWN, 14.8); ok(await run(page, "lanterns"), "20 February: paper lanterns rise over the town"); for (const i of [1, 2, 3]) { await wait(page, 3500); await shot(page, "lantern-night-" + i); } ok(errs.length === 0, "lantern night: no page errors", errs); await ctx.close(); }
}
async function days(b) {
  const { ctx, page, errs } = await open(b, "?date=2027-02-09T18:00&wx=none&light=0"); await view(page, TOWN, 14.8, 0, 2500); await shot(page, "semla-town"); const f = (o) => page.evaluate((o) => { PNSeason._force(Object.assign({ tz: "", langs: null }, o)); return [PNDress.state().dress, PNDress.state().color].join(); }, o);
  ok((await f({ date: "2027-02-09T18:00" })) === "semla,semla", "9 February: the semla"); await page.evaluate(() => PNHoliday.sheet("semla")); await wait(page, 1200); await shot(page, "semla-sheet"); await page.evaluate(() => document.getElementById("sheet-close").click()); await wait(page, 700);
  ok((await f({ date: "2027-02-14T20:00" })) === "hearts,heart", "14 February: the hearts"); await wait(page, 2600); await shot(page, "heart-town"); ok((await f({ date: "2027-02-12T20:00" })) === ",", "a day with only a card keeps the normal button");
  ok((await f({ date: "2027-01-13T20:00", tz: "Europe/Moscow", langs: ["ru"] })) === "party,newyear", "the Old New Year on a phone in Moscow"); const own = await page.evaluate(() => [PNHoliday.own("oldny"), PNHoliday.own("orthojul"), PNHoliday.own("semla")]); ok(own[0] === "Со старым Новым годом!" && own[1] === "С Рождеством!" && own[2] === "", "a Russian phone gets its own greeting first", own);
  ok((await f({ date: "2027-02-06T20:00", tz: "Asia/Seoul", langs: ["ko"] })) === "pouch,ln" && (await page.evaluate(() => PNHoliday.own("seollal"))) === "새해 복 많이 받으세요!", "Seollal on a phone in Seoul: the pouch, one day later than in China"); await shot(page, "seollal");
  await page.evaluate(() => localStorage.setItem("pn_alive_off", "1")); await f({ date: "2027-02-06T20:00" }); await wait(page, 1500); const off = await page.evaluate(() => Object.keys(PNMapObj._on())); ok(off.length === 0, "Levande karta off: no sign, no lanterns", off); ok(errs.length === 0, "days: no page errors", errs); await ctx.close();
  const r = await open(b, "?date=2027-01-06T20:00&wx=none&light=0", { reduced: true }); await view(r.page, TOWN, 14.8); await put(r.page, "orthojul"); await wait(r.page, 600); const rm = await r.page.evaluate(() => ({ v: __gm().getPaintProperty("pn-o-orthojul", "fill-extrusion-vertical-scale"), fr: PNMapObj.stats.frames })); ok(rm.v === 1 && rm.fr === 0, "reduced motion: the sign stands there at once, nothing moves", rm); await r.ctx.close();
}
(async () => {
  const b = await chromium.launch(launchOpts());
  for (const [n, f] of [["star", star], ["knut", knut], ["lunar", lunar], ["show", show], ["days", days]]) if (ONLY.test(n)) { try { await f(b); } catch (e) { ok(false, n + " crashed: " + String(e && e.message).slice(0, 300)); } }
  console.log(`SUMMARY pass ${pass} fail ${fail}`); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
