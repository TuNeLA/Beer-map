// drinks-pw.js — lane drinks (1 Jan 2027, research R6 6A-6D, owner question I-163 "we drink cider"). 390 x 844, mocked Supabase.
// free   an alcohol-free beer is no alcohol: its own tile; ÖL! + "Alkoholfri" leaves the number (one undo_beer, one post_soft) and "Jag kör" works
// annat  the sheet "Annan dryck": my last choice first, equal tiles, 44 px+; a cider = the number at once, "Ångra" 5 s on the small button, one call, no joke
// main   the big button says CIDER! / VIN! / DRINK! / 0,0! / LÄSK!: fits in the circle at 390 and 320 px and under every season hat, one press logs that drink,
//        never a beer; Inställningar has the row; one line asks about the word after the third cider
// wait   the pause: the glass fills up with the timer, a tap gives ONE line with the time and water as its button, blue water pours in, no foam at the end
// store  store build: no number that flies, one plain fact
// lost   review 1 Jan 2027: a wine and an ÖL! are on paper from the tap. The GPS still looks and the page dies: both count at the next start, one time, with no pin.
//        Location switched off: a wine counts, and one line says so
// Old code: no sheet tiles for 0,0, no "Ångra", a dead pause: the checks fail, the pictures are the "before".
// Usage: node drinks-pw.js <port> [part,part…] [wk]   wk = WebKit (the iPhone engine; no hats)   env SHOTS=<dir> TAG=before|after: pictures.
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const { launchOpts } = require("./map3-lib.js");
const { chromium, webkit } = require("playwright");
const ARGS = process.argv.slice(3), WK = ARGS.includes("wk"), IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1";
const PARTS = (ARGS.filter((a) => a !== "wk")[0] || "free,annat,main,wait,store,lost").split(","), SHOTS = process.env.SHOTS || "", TAG = process.env.TAG || "after";
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 700)); };
const J = (r, b, st) => r.fulfill({ status: st || 200, contentType: "application/json", body: JSON.stringify(b) });
const PITCH = { latitude: 60.14997, longitude: 15.18679 }, iso = (m) => new Date(Date.now() - m * 60e3).toISOString();
const shot = async (p, n, clip) => { if (SHOTS) { require("fs").mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${n}-${TAG}.png`, clip }); console.log("shot " + n); } };

async function open(browser, o = {}) {
  const { ctx, page } = await ctxFor(browser, { width: o.w || 390, height: o.h || 844 }, { reduced: !!o.reduced, checkin: o.checkin, noSW: WK || !!o.gps, ua: WK ? IOS : undefined });   // o.gps: that part reloads the page, and a page behind the service worker can go past the fake server
  await ctx.setGeolocation(PITCH);
  if (o.store) await ctx.addInitScript(() => { try { sessionStorage.setItem("olnu.store", "1"); } catch (e) {} });
  if (o.ls) await ctx.addInitScript((ls) => { if (sessionStorage.getItem("dk")) return; sessionStorage.setItem("dk", "1"); Object.keys(ls).forEach((k) => localStorage.setItem(k, typeof ls[k] === "string" ? ls[k] : JSON.stringify(ls[k]))); }, o.ls);
  // o.gps: "deny" = the phone says no to the place, "never" = it looks and never answers (js/fastpos.js wraps what stands here)
  if (o.gps) await ctx.addInitScript((g) => { const G = navigator.geolocation; G.getCurrentPosition = (ok, err) => { if (g === "deny") setTimeout(() => err && err({ code: 1, message: "denied" }), 20); }; G.watchPosition = () => 1; }, o.gps);
  const errs = [], calls = [], srv = { beers: o.beers == null ? 2 : o.beers, others: o.others || 0, v: 0, l: 0, last: 0, kind: "cider" }, exp = new Date(Date.now() + 6 * 3600e3).toISOString();
  page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message); });
  await page.route(/rest\/v1\/rpc\/(live_beers|live_others|post_beer_v2|undo_beer|post_other_v2|post_soft|my_soft_tonight|set_beer_type|driver_set|my_night_log|add_late_drinks)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let q = {}; try { q = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    if (!/^live_|^my_/.test(fn)) calls.push([fn, q]);
    const mine = srv.beers + srv.others > 0;
    if (fn === "live_beers") return J(r, [mine ? { id: 9001, lat: 60.14997, lng: 15.18679, beer_count: srv.beers, precise: true, created_at: iso(40), is_mine: true, friend_name: null, skal_count: 0, i_skaled: false, shot_count: 0 } : null,
      { id: 9002, lat: 60.15124, lng: 15.18797, beer_count: 0, precise: true, created_at: iso(30), is_mine: false, friend_name: "Lisa", skal_count: 0, i_skaled: false, shot_count: 0 }].filter(Boolean));
    if (fn === "live_others") return J(r, [srv.others ? { beer_id: 9001, other_count: srv.others, other_kind: srv.kind } : null, { beer_id: 9002, other_count: 2, other_kind: "cider" }].filter(Boolean));
    if (fn === "post_beer_v2") { srv.beers++; return J(r, { accepted: true, beer_count: srv.beers, drinks: srv.beers + srv.others, lat: q.p_lat, lng: q.p_lng, precise: true, expires_at: exp, wait_seconds: 0, undo_until: new Date(Date.now() + 120000).toISOString() }); }
    if (fn === "undo_beer") { srv.beers--; return J(r, { ok: true, beer_count: srv.beers, undos_left: 2 }); }
    if (fn === "post_other_v2") { srv.others++; srv.kind = q.p_kind; return J(r, { accepted: true, beer_count: srv.beers, other_count: srv.others, drinks: srv.beers + srv.others, wait_seconds: 0, lat: q.p_lat, lng: q.p_lng }); }
    if (fn === "add_late_drinks") { const o = Object.values(q.p_others || {}).reduce((x, y) => x + y, 0), before = srv.beers + srv.others; srv.beers += q.p_beers; srv.others += o; return J(r, { ok: true, added: q.p_beers + o, beer_count: srv.beers, other_count: srv.others, drinks: srv.beers + srv.others, before, undo_until: new Date(Date.now() + 120000).toISOString() }); }
    if (fn === "post_soft") { if (q.p_kind === "vatten") srv.v++; else srv.l++; return J(r, { ok: true, kind: q.p_kind, n: q.p_kind === "vatten" ? srv.v : srv.l, vatten: srv.v, lask: srv.l }); }
    if (fn === "my_soft_tonight") return J(r, { vatten: srv.v, lask: srv.l, lask_drv: 0 });
    if (fn === "my_night_log") return J(r, { v: 1, night: exp, evening: iso(0).slice(0, 10), tonight: true, source: "log", nights: [], stats: { drinks: srv.beers + srv.others, beers: srv.beers, bars: 1, kinds: {}, hours: [] }, items: [] });
    return J(r, { ok: true, on: !!q.p_on });
  });
  await boot(page);
  await page.waitForFunction(() => window.PN && window.PN.tickCooldown && window.MYCOUNT && window.EXTRAS, null, { timeout: 15000 }).catch(() => console.log("app not ready"));
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await wait(page, 500); await clean(page);
  return { ctx, page, errs, calls, srv };
}
const clean = (page) => page.evaluate(() => document.querySelectorAll("#toasts .toast, .dl-cap, .pn-popq").forEach((x) => x.remove()));
const n = (c, fn) => c.filter((x) => x[0] === fn).length;
const js = (page, s) => page.evaluate((q) => { const e = document.querySelector(q); if (e) e.click(); return !!e; }, s);
const toasts = (page) => page.evaluate(() => [...document.querySelectorAll("#toasts .toast")].filter((t) => t.getBoundingClientRect().height > 0 && !t.classList.contains("pn-out")).map((t) => t.textContent.trim()));
const chip = (page) => page.evaluate(() => (/· (\d+)$/.exec(((document.querySelector("#pn-ikv2 .pn-ikv2-t") || {}).textContent || "").trim()) || [])[1] || "0");
const big = (page) => page.evaluate(() => { const b = document.getElementById("btn-beer"), l = document.getElementById("beer-label"), w = document.querySelector(".wg");
  return { t: l.textContent, aria: b.getAttribute("aria-label") || "", cls: b.className, dis: b.disabled, fill: b.style.getPropertyValue("--fill"), wet: b.classList.contains("wg-on"), n: w ? w.getAttribute("data-n") : null, bub: getComputedStyle(b.querySelector(".pn-cdbub")).display }; });
const small = (page) => page.evaluate(() => ({ t: document.getElementById("other-label").textContent, aria: document.getElementById("btn-other").getAttribute("aria-label"), ud: document.getElementById("other-wrap").classList.contains("ol-ud") }));
const ends = async (page) => { await page.waitForFunction(() => document.getElementById("beer-label").textContent === "ÖL!", null, { timeout: 9000 }).catch(() => {}); await wait(page, 600); };   // the end of the pause itself, not a fixed time (a slow machine stood at 0:01)
const clock = (page, left) => page.evaluate((left) => { const m = JSON.parse(localStorage.getItem("olnu.night") || "{}"); m.count = 2; m.expires = Date.now() + 6 * 3600e3; m.lastTap = Date.now() - (window.U.COOLDOWN_MS - left) + 400; localStorage.setItem("olnu.night", JSON.stringify(m)); window.PN.tickCooldown(); }, left);
// the word inside the circle: the corners of the drawn text lie inside the round button
const fit = (page) => page.evaluate(() => { const b = document.getElementById("btn-beer").getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(document.getElementById("beer-label")); const t = r.getBoundingClientRect(), R = b.width / 2 - 3, cx = b.left + b.width / 2, cy = b.top + b.height / 2, fs = parseFloat(getComputedStyle(document.getElementById("beer-label")).fontSize);
  const h = fs * 0.36, far = Math.max(...[t.left, t.right].map((x) => Math.hypot(x - cx, h))); const k2 = getComputedStyle(document.getElementById("btn-beer")).getPropertyValue("--k2").trim(), c = document.createElement("i"); c.style.color = k2; document.body.appendChild(c); const own = getComputedStyle(document.getElementById("btn-beer")).backgroundImage.includes(getComputedStyle(c).color); c.remove();   // own = the colour of my drink is on the button
  return { ok: far <= R - 6 && t.width > 10, own, far: Math.round(far), R: Math.round(R), w: Math.round(t.width), fs }; });
const zero = (page) => page.waitForFunction(() => !/· \d+$/.test(((document.querySelector("#pn-ikv2 .pn-ikv2-t") || {}).textContent || "").trim()), null, { timeout: 5000 }).catch(() => {});   // undo_beer answers, then js/mycount.js lets the 0 wait 1.2 s
const DOCK = { x: 30, y: 590, width: 330, height: 254 };

const P = {
  async free(b) {
    let { ctx, page, errs, calls, srv } = await open(b, { beers: 0, others: 0, ls: { "olnu.night": { count: 0, expires: Date.now() + 6 * 3600e3, lastTap: 0 } } });
    await js(page, "#btn-other"); await wait(page, 900);
    const has = await page.evaluate(() => { const t = document.querySelector('[data-soft="ol0"]'); return t ? { h: t.getBoundingClientRect().height, t: t.textContent } : null; });
    ok("free: 'Alkoholfri öl' is a tile of its own, 44 px+", !!has && has.h >= 44 && /Alkoholfri öl/.test(has.t), has);
    await js(page, '[data-soft="ol0"]'); await wait(page, 500); await shot(page, "03-alkoholfri");
    ok("free: one plain line with tonight's number and 'Ångra', the count stays 0", (await toasts(page)).join("|") === "Alkoholfri öl loggad · 1 ikvällÅngra" && await chip(page) === "0", await toasts(page));
    await wait(page, 5600); ok("free: sent as 'no alcohol' (post_soft), never as a drink", n(calls, "post_soft") === 1 && n(calls, "post_beer_v2") + n(calls, "post_other_v2") === 0, calls);
    await clean(page);
    // ÖL! and then "Alkoholfri" in the strip
    if (!has) { await js(page, "#sheet-close"); await wait(page, 600); }   // old code: no tile, the sheet is still open
    await js(page, "#btn-beer"); await wait(page, 2600);
    ok("free: ÖL! counts first", await chip(page) === "1" && srv.beers === 1, await chip(page));
    await js(page, '.bp-strip [data-bmp-full]'); await wait(page, 500); await js(page, '.bp-strip [data-bpt="alkfri"]'); await wait(page, 1900); await shot(page, "04-ol-och-alkoholfri");
    await zero(page); const after = { chip: await chip(page), t: await toasts(page), b: await big(page), drink: await page.evaluate(() => window.LASK.drinksTonight()) };
    ok("free: 'Alkoholfri' after ÖL! takes the beer out of the number: 1 undo_beer, no pause, one true line", n(calls, "undo_beer") === 1 && srv.beers === 0 && after.chip === "0" && !/cooldown/.test(after.b.cls) && after.t.join("|") === "Alkoholfri öl. Räknas inte som alkohol.", after);
    await page.evaluate(() => window.SKJUTS && window.SKJUTS.setDriver(true)); await wait(page, 900);
    ok("free: 'Jag kör ikväll' works (no sheet 'Kör inte ikväll')", after.drink === 0 && n(calls, "driver_set") === 1 && !(await page.evaluate(() => !!document.querySelector(".mn-block"))), { drink: after.drink, calls: calls.map((c) => c[0]) });
    for (let i = 0; i < 40 && n(calls, "post_soft") < 2; i++) await wait(page, 500);   // the server takes one soft drink in 20 s: the second one waits for that
    ok("free: and it is logged as no alcohol", n(calls, "post_soft") === 2, calls.map((c) => c[0]));
    await page.evaluate(() => window.SKJUTS && window.SKJUTS.setDriver(false)); await wait(page, 500); await clean(page); await page.evaluate(() => window.NIGHTLOG.open()); await wait(page, 1300); await shot(page, "05-min-kvall");
    const nl = await page.evaluate(() => (document.querySelector(".nl") || {}).textContent || "");
    ok("free: 'Min kväll' names them", /^Ingen alkohol ikväll\.2utan alkohol/.test(nl) && /2 alkoholfria öl/.test(nl) && !/0drycker|–första/.test(nl), nl.slice(0, 200));
    // the third time: the server takes only 3 beers back in a night, so the same line offers 0,0! on the button
    await js(page, "#sheet-close"); await wait(page, 600); await clean(page); await js(page, "#btn-beer"); await wait(page, 2600); await js(page, '.bp-strip [data-bmp-full]'); await wait(page, 500); await js(page, '.bp-strip [data-bpt="alkfri"]'); await wait(page, 2100); await zero(page); await shot(page, "06-byt-till-00"); const c3 = await chip(page);   // js/mycount.js lets a 0 wait 1.2 s before the number goes
    const t3 = (await toasts(page)).join("|"); await js(page, "#toasts .toast button"); await wait(page, 500); const b3 = await big(page);
    ok("free: the third time the same line offers 'Byt till 0,0!', then the button says 0,0!", t3 === "Alkoholfri öl. Räknas inte som alkohol.Byt till 0,0!" && b3.t === "0,0!" && srv.beers === 0 && c3 === "0", { t3, b: b3.t, c3 });
    ok("free: no page errors", errs.length === 0, errs); await ctx.close();
  },
  async annat(b) {
    let { ctx, page, errs, calls } = await open(b, { beers: 2, ls: { "olnu.kinds": { c: { cider: 2 }, last: "cider", at: Date.now() - 864e5 } } });
    await js(page, "#btn-other"); await wait(page, 1000); await shot(page, "01-annat");
    const s = await page.evaluate(() => { const q = (x) => [...document.querySelectorAll(x)].filter((e) => e.getBoundingClientRect().height > 0), r = (e) => e.getBoundingClientRect();
      const t = q(".dk-grid .kind-btn"); return { first: (q(".dk-last")[0] || {}).textContent, order: t.map((e) => e.getAttribute("data-soft") || e.getAttribute("data-kind")), w: new Set(t.map((e) => Math.round(r(e).width))).size, h: new Set(t.map((e) => Math.round(r(e).height))).size, min: Math.min(...t.map((e) => Math.min(r(e).height, r(e).width))), over: document.getElementById("sheet-body").scrollWidth - document.getElementById("sheet-body").clientWidth, text: (document.getElementById("sheet-body") || {}).textContent }; });
    ok("annat: my last choice first (Cider, 'Senast'), then six tiles of the same size", /^Cider/.test(s.first || "") && /Senast/.test(s.first || "") && s.order.join() === "ol0,vatten,lask,cider,vin,drink" && s.w === 1 && s.h === 1 && s.min >= 44 && s.over <= 0, s);
    ok("annat: no 'sidospår', no joke, no 'inga märken' in the sheet", !/sidosp|ölgud|streak|märken/i.test(s.text || ""), s.text);
    await js(page, ".dk-more"); await wait(page, 200); ok("annat: 'Fler' shows the other six", await page.evaluate(() => [...document.querySelectorAll(".kind-btn[data-kind]")].filter((e) => e.getBoundingClientRect().height > 0).length) === 9); await shot(page, "01b-annat-fler");
    await js(page, '.dk-last'); if (!s.first) await js(page, '.kind-btn[data-kind="cider"]');
    await wait(page, 420); await shot(page, "02a-cider-svar"); const c3 = await chip(page), t3 = await toasts(page);
    await wait(page, 1400); const u = await small(page); await shot(page, "02b-cider-angra");
    ok("annat: a cider = the number at once, no text pop-up, nothing sent yet", t3.length === 0 && await chip(page) === "3" && n(calls, "post_other_v2") === 0, { c3, t3, calls: calls.map((c) => c[0]) });
    ok("annat: the small button is 'Ångra' (aria 'Ångra cidern')", u.t === "Ångra" && u.aria === "Ångra cidern" && u.ud, u);
    await js(page, "#btn-other"); await wait(page, 500); ok("annat: 'Ångra' = 0 calls, the number goes back, one calm line", n(calls, "post_other_v2") === 0 && (await toasts(page)).join() === "Cidern togs bort.", { t: await toasts(page), c: await chip(page) });
    await wait(page, 1500); ok("annat: the count is 2 again and there is no pause", await chip(page) === "2" && (await small(page)).t === "Annat", [await chip(page), await small(page)]);
    await clean(page); await js(page, "#btn-other"); await wait(page, 900); await js(page, '.kind-btn[data-kind="vin"]'); await wait(page, 7000);
    ok("annat: no 'Ångra' = exactly one call, the count stays, the small clock runs, no joke", n(calls, "post_other_v2") === 1 && await chip(page) === "3" && /^9:5\d$/.test((await small(page)).t) && !/Vin|ölgud/i.test((await toasts(page)).join()), { c: calls.map((c) => c[0]), chip: await chip(page), s: await small(page), t: await toasts(page) });
    await clean(page); await js(page, "#btn-other"); await wait(page, 900); await shot(page, "01c-annat-paus");
    ok("annat: in the pause alcohol is grey and says how long, water works", await page.evaluate(() => [...document.querySelectorAll(".kind-btn[data-kind]")].every((e) => e.disabled) && [...document.querySelectorAll("[data-soft]")].every((e) => !e.disabled) && /Paus\. 9:\d\d kvar\./.test(document.getElementById("sheet-body").textContent)));
    ok("annat: no page errors", errs.length === 0, errs); await ctx.close();
  },
  async main(b) {
    let { ctx, page, errs, calls } = await open(b, { beers: 1, ls: { "olnu.kinds": { c: { cider: 3 }, last: "cider", at: Date.now() - 864e5 } } });
    await shot(page, "10-knapp-ol", DOCK);
    // lane drinks2 (2 Jan 2027, reader drinks-e): no card in the sheet (it moved all tiles 140 px). One line with a button, on the free map, after a log
    await js(page, "#btn-other"); await wait(page, 900); await shot(page, "11-annat-utan-fraga"); ok("main: no question in the sheet Annat", await page.evaluate(() => !!document.querySelector(".dk") && !/stora knappen/.test(document.getElementById("sheet-body").textContent))); await js(page, "#sheet-close"); await wait(page, 700); await clean(page);
    await page.evaluate(() => { PN.popq._reset(); PN.popq._idle(20000); MAINKIND.line(); }); await wait(page, 700); await shot(page, "11b-fragan", DOCK);
    ok("main: after 3 ciders one line asks 'Ska den stora knappen säga CIDER?'", (await toasts(page)).join() === "Ska den stora knappen säga CIDER?Ja, byt", await toasts(page)); await js(page, '#toasts [data-id="mk-offer"] .btn');
    await wait(page, 900); let g = await big(page);
    ok("main: 'Ja, byt' = the button says CIDER! (name 'Logga en cider')", g.t === "CIDER!" && g.aria === "Logga en cider", g); await clean(page); await wait(page, 200); await shot(page, "12-knapp-cider", DOCK);
    await page.click("#btn-beer"); await wait(page, 420); await shot(page, "13a-cider-tryck"); await wait(page, 1300); g = await big(page); await shot(page, "13b-cider-angra", DOCK);
    ok("main: one press = the number at once + 'Ångra' on the big button, no beer, no pop-up", await chip(page) === "2" && g.t === "Ångra" && /^Ångra cidern, 0:0\d kvar$/.test(g.aria) && n(calls, "post_beer_v2") === 0 && (await toasts(page)).length === 0, { g, c: await chip(page), t: await toasts(page) });
    await wait(page, 5000); g = await big(page); ok("main: then 1 post_other_v2 {cider} and the pause in the colour of cider", n(calls, "post_other_v2") === 1 && calls.find((c) => c[0] === "post_other_v2")[1].p_kind === "cider" && /^9:5\d$/.test(g.t), { g, calls }); await shot(page, "13c-cider-paus", DOCK);
    ok("main: Annat shows no second clock", (await small(page)).t === "Annat", await small(page));
    await js(page, "#btn-other"); await wait(page, 900); ok("main: beer is the first tile with alcohol", await page.evaluate(() => (document.querySelector(".kind-btn[data-kind]") || { getAttribute() {} }).getAttribute("data-kind")) === "ol"); await shot(page, "14-annat-ol-forst"); await js(page, "#sheet-close"); await wait(page, 500);
    await page.evaluate(() => { localStorage.removeItem("olnu.otherCd"); });
    // Inställningar
    await page.evaluate(() => PN.showSettings ? PN.showSettings("s") : document.getElementById("btn-settings").click()); await wait(page, 1000); await js(page, '[data-pf="s"]'); await wait(page, 600); await shot(page, "15-installningar");
    const row = await page.evaluate(() => (document.querySelector(".set-r-knapp") || {}).textContent || ""); ok("main: Inställningar has the row 'Stora knappen'", /Stora knappen/.test(row) && /CIDER!/.test(row), row);
    await js(page, ".set-r-knapp"); await wait(page, 900); await shot(page, "16-valj-knapp");
    const six = await page.evaluate(() => [...document.querySelectorAll(".mk-o")].map((e) => [e.textContent, e.getAttribute("aria-checked"), Math.round(e.getBoundingClientRect().height)]));
    ok("main: six choices with their own button, cider is marked", six.length === 6 && six.filter((x) => x[1] === "true").length === 1 && six[1][1] === "true" && six.every((x) => x[2] >= 52), six);
    await js(page, '.mk-o[data-mkk="vin"]'); await wait(page, 300); await js(page, "#pn-back"); await wait(page, 900);
    const bk = await page.evaluate(() => { const h = document.querySelector(".set-hub"); return { hub: !!h && h.getBoundingClientRect().height > 0, row: (document.querySelector(".set-r-knapp") || {}).textContent || "" }; });
    ok("main: ‹ leads back to Inställningar, and the row says the new word", bk.hub && /Säger VIN!/.test(bk.row), bk);
    await js(page, "#sheet-close"); await wait(page, 500);
    for (const [k, word] of [["vin", "VIN!"], ["drink", "DRINK!"], ["ol0", "0,0!"], ["lask", "LÄSK!"], ["cider", "CIDER!"]]) {
      await page.evaluate((k) => window.MAINKIND && window.MAINKIND.choose(k), k); await wait(page, 350); g = await big(page); const f = await fit(page); ok("main: " + word + " stands on the button and fits in the circle (390)", g.t === word && f.ok, { g: g.t, f }); if (k !== "cider") await shot(page, "12-knapp-" + k, DOCK);
    }
    // the driver's LÄSK! and back
    await page.evaluate(() => { window.MAINKIND && window.MAINKIND.choose("lask"); window.__d = true; const S = window.SKJUTS; S.__dr = S.driving; S.driving = () => window.__d; window.LASK.sync(); window.MAINKIND && window.MAINKIND.paint(); }); await wait(page, 1200);
    const d1 = await page.evaluate(() => [document.body.classList.contains("mn-lask"), document.body.classList.contains("mk-on"), document.getElementById("beer-label").textContent]); await page.evaluate(() => { window.__d = false; window.LASK.sync(); window.MAINKIND && window.MAINKIND.paint(); }); await wait(page, 1200);
    const d2 = await page.evaluate(() => [document.body.classList.contains("mn-lask"), document.body.classList.contains("mk-on"), document.getElementById("beer-label").textContent]); ok("main: 'Jag kör ikväll' wins while it is on, then my button is back", d1.join() === "true,false,LÄSK!" && d2.join() === "false,true,LÄSK!", { d1, d2 });
    ok("main: no page errors", errs.length === 0, errs); await ctx.close();
    // every word under every hat, 390 and 320 px
    for (const w of WK ? [] : [390, 320]) {
      ({ ctx, page, errs } = await open(b, { w, h: w === 390 ? 844 : 640, beers: 0 })); const bad = [], H = w === 390 ? 844 : 640;
      for (const [s, sn] of [["xmas", "clean"], ["newyear", "clean"], ["valborg", "clean"], ["midsummer", "clean"], ["autumn", "clean"], ["normal", "beanie"], ["normal", "frost"]]) {
        await page.evaluate(([s, sn]) => { window.PNSeason._force({ season: s, wx: s === "normal" ? "snow" : "none", snow: s === "normal" ? sn : "" }); window.PNDress.place(); }, [s, sn]);
        for (const k of ["cider", "vin", "drink", "ol0", "lask"]) {
          await page.evaluate((k) => window.MAINKIND && window.MAINKIND.choose(k), k); await wait(page, 60); const f = await fit(page), g2 = await big(page);
          const hat = await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById("beer-label")); const t = r.getBoundingClientRect(), fs = parseFloat(getComputedStyle(document.getElementById("beer-label")).fontSize), top = t.top + t.height / 2 - fs * 0.38; return window.PNDress.rects().filter((q) => q.bottom > top + 2 && q.top < t.bottom && q.height < 90 && q.right > t.left && q.left < t.right).length; });
          if (!f.ok || g2.t === "ÖL!" || hat || !f.own) bad.push([s, k, f, hat, g2.t]);
          if (SHOTS && process.env.HATS) await page.screenshot({ path: `${SHOTS}/hat-${w}-${s}${s === "normal" ? "-" + sn : ""}-${k}.png`, clip: { x: w / 2 - 75, y: H - 235, width: 150, height: 190 } });
        }
      }
      ok("main: 5 words x 7 season looks at " + w + " px: each word fits in the circle in its own colour and no hat lies on it", bad.length === 0, bad.slice(0, 4)); await ctx.close();
    }
  },
  async wait(b) {
    let { ctx, page, errs, calls } = await open(b, { beers: 2 });
    await clock(page, 462000); await wait(page, 300); let g = await big(page); await shot(page, "20-paus", DOCK);
    const f1 = g.fill; await clock(page, 30000); await wait(page, 200); const f2 = (await big(page)).fill; await shot(page, "21-paus-slut", DOCK);
    ok("wait: the glass fills up with the timer (about 32 % at 7:42, 88 % at 0:30; owner 2 Jan 2027), no rising bubbles", Math.abs(parseFloat(f1) - 32) < 1.5 && Math.abs(parseFloat(f2) - 88) < 1.5 && g.bub === "none", { f1, f2, bub: g.bub });
    await clock(page, 462000); await wait(page, 200); await page.click("#btn-beer", { timeout: 3000 }).catch(() => {}); await wait(page, 500); let t = await toasts(page); await shot(page, "22-paus-tryck");
    ok("wait: a tap gives ONE line: the time in the text, water as the button", t.length === 1 && /^Paus till \d\d:\d\d\..*Ett glas vatten$/.test(t[0]) && calls.length === 0, { t, calls });
    for (let i = 0; i < 4; i++) await page.click("#btn-beer", { timeout: 1000 }).catch(() => {}); await wait(page, 200); ok("wait: 4 angry taps = still one line, nothing logged", (await toasts(page)).length === 1 && calls.length === 0, { t: await toasts(page), calls });
    await js(page, "#toasts .toast button"); const film = []; if (SHOTS) for (const ms of [0, 90, 90, 120, 150]) { await wait(page, ms); film.push((await page.screenshot({ clip: { x: 120, y: 690, width: 150, height: 150 } })).toString("base64")); }
    await wait(page, 700); g = await big(page); t = await toasts(page); await shot(page, "23-paus-vatten"); await shot(page, "24-paus-vatten-nara", DOCK);
    if (film.length) require("fs").writeFileSync(`${SHOTS}/film-${TAG}.json`, JSON.stringify(film));
    ok("wait: blue water under my drink, the clock goes on, one line with 'Ångra'", g.wet && g.n === "1" && /^7:\d\d$/.test(g.t) && t.join("|") === "Vatten loggat · 1 glas ikvällÅngra", { g, t });
    await wait(page, 5200); ok("wait: one post_soft {vatten}, no drink", n(calls, "post_soft") === 1 && calls[0][1].p_kind === "vatten" && calls.length === 1, calls);
    // the end: no foam, no jump
    await page.evaluate(() => { window.__c = []; const w = document.querySelector(".beer-wrap"), q = document.getElementById("btn-beer"); new MutationObserver(() => window.__c.push(w.className + "|" + q.className)).observe(w, { attributes: true, subtree: true, attributeFilter: ["class"] }); });
    await clock(page, 1400); await ends(page); g = await big(page); const cs = await page.evaluate(() => window.__c.join(" "));
    ok("wait: it ends in silence: ÖL! is back, no foam over the rim, no jump, no water left", g.t === "ÖL!" && !g.dis && !g.wet && !/spill|ready-pop/.test(cs), { g, cs: cs.slice(-200) });
    // the hold still opens "Glömt en dryck?"
    await clock(page, 400000); const r = await page.evaluate(() => { const q = document.getElementById("btn-beer").getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }); await clean(page); await page.mouse.move(r[0], r[1]); await page.mouse.down(); await wait(page, 950); await page.mouse.up(); await wait(page, 700);
    ok("wait: the hold is still 'Glömt en dryck?', and only that", await page.evaluate(() => !!document.querySelector(".la")) && (await toasts(page)).length === 0, await toasts(page));
    ok("wait: no page errors", errs.length === 0, errs); await ctx.close();
  },
  async store(b) {
    const { ctx, page, errs, calls } = await open(b, { beers: 1, store: true });
    // first the end of the pause, while no "Ångra" is open: the old code let foam run over the rim in the store build too (pintSpill)
    await page.evaluate(() => { window.__c = []; const w = document.querySelector(".beer-wrap"), q = document.getElementById("btn-beer"); new MutationObserver(() => window.__c.push(w.className + "|" + q.className)).observe(w, { attributes: true, subtree: true, attributeFilter: ["class"] }); });
    await clock(page, 1400); await ends(page); const cs = await page.evaluate(() => window.__c.join(" "));
    ok("store: no foam at the end of the pause", /cooldown/.test(cs) && !/spill|ready-pop/.test(cs), cs.slice(-240));
    await page.evaluate(() => window.MAINKIND && window.MAINKIND.choose("cider")); await wait(page, 300);
    await page.click("#btn-beer"); await wait(page, 600); const t = await toasts(page), burst = await page.evaluate(() => document.querySelectorAll(".pm-burst, .jc-cv").length); await shot(page, "30-store-cider");
    ok("store: one plain fact 'Cider loggad.', no number that flies, no bubbles", t.join("|") === "Cider loggad." && burst === 0, { t, burst });
    await wait(page, 6000); ok("store: one call", n(calls, "post_other_v2") === 1, calls); ok("store: no page errors", errs.length === 0, errs); await ctx.close();
  },
  async lost(b) {
    let ctx, page, errs, calls, srv;
    for (const ci of [true, false]) {   // location is switched off: checked in at Pitchers = it counts there; not checked in = it counts with no pin. One line says so
      ({ ctx, page, errs, calls, srv } = await open(b, { beers: 1, gps: "deny", checkin: ci }));
      if (!ci) { await page.route(/rest\/v1\/rpc\/live_checkins\b/, (r) => J(r, [])); await page.evaluate(() => { localStorage.removeItem("olnu.checkin"); window.PN.s.checkins = []; }); }
      await js(page, "#btn-other"); await wait(page, 900); await js(page, '.kind-btn[data-kind="vin"]'); await wait(page, 1200); const up = await chip(page); await wait(page, 6500); const t = await toasts(page); await shot(page, ci ? "40-utan-gps-incheckad" : "41-utan-plats");
      ok(`lost: location is switched off${ci ? ", checked in" : ""}: a wine counts all the same, and one line says so`, up === "2" && srv.others === 1 && n(calls, ci ? "post_other_v2" : "add_late_drinks") === 1 && n(calls, ci ? "add_late_drinks" : "post_other_v2") === 0 && t.length === 1
        && (ci ? /^Räknad på Pitchers\. Telefonen hittar dig inte just nu\./ : /^Räknad utan plats\. Ingen pin på kartan\./).test(t[0]), { up, t, calls: calls.map((c) => c[0]), srv });
      ok("lost: the number stays", await chip(page) === "2", await chip(page)); ok("lost: no page errors (1)", errs.length === 0, errs); await ctx.close();
    }
    ({ ctx, page, errs, calls, srv } = await open(b, { beers: 0, gps: "never", ls: { "olnu.night": { count: 0, expires: Date.now() + 6 * 3600e3, lastTap: 0 } } }));
    await js(page, "#btn-other"); await wait(page, 900); await js(page, '.kind-btn[data-kind="vin"]'); await wait(page, 700); await js(page, "#btn-beer"); await wait(page, 700);
    // the page dies here (an iPhone in the pocket). Two minutes go: the tap gets older
    const paper = await page.evaluate(() => ["olnu.otherHold", "olnu.beerHold"].map((k) => { const h = JSON.parse(localStorage.getItem(k) || "null"); if (h) { h.at -= 120000; h.tap -= 120000; localStorage.setItem(k, JSON.stringify(h)); } return !!h; }));
    ok("lost: both taps stand on paper before the place is known, nothing is sent", paper.join() === "true,true" && srv.beers + srv.others === 0, { paper, srv });
    await page.reload(); await page.waitForFunction(() => window.PN && window.OUTBOX && window.DRINKS, null, { timeout: 15000 }).catch(() => {}); for (let i = 0; i < 40 && srv.beers + srv.others < 2; i++) await wait(page, 500); await wait(page, 2500); await shot(page, "42-nasta-start");
    ok("lost: the next start counts both, one time, with no pin", srv.beers === 1 && srv.others === 1 && n(calls, "post_other_v2") + n(calls, "post_beer_v2") === 0, { srv, calls: calls.map((c) => c[0]) });
    ok("lost: nothing is left on paper", await page.evaluate(() => !localStorage.getItem("olnu.otherHold") && !localStorage.getItem("olnu.beerHold") && window.OUTBOX.count() === 0)); ok("lost: no page errors (2)", errs.length === 0, errs); await ctx.close();
  }
};
(async () => {
  const browser = WK ? await webkit.launch() : await chromium.launch(typeof launchOpts === "function" ? launchOpts() : launchOpts);
  for (const p of PARTS) { try { await P[p](browser); } catch (e) { ok(p + ": ran to the end", false, String(e && e.message).slice(0, 400)); } }
  console.log(`SUMMARY pass ${pass} fail ${fail}`); await browser.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
