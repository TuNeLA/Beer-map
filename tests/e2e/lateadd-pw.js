// lateadd-pw.js — owner 26 Dec 2026: "if I hold the beer button I can add extra drinks that I've forgotten to add".
// docs/js/lateadd.js: a hold (0.5 s, real touch) opens "Glömt en dryck?" when ÖL! is ready, in the wait and in Ångra; the
// press logs and undoes nothing; a short tap is still a beer; a hold on a sheet over the dock does nothing. Save = one RPC,
// plain line + Ångra, no new wait; a failed send keeps the sheet and the same key; 5 / 10 / 15 = the care card first;
// limit; Min kväll has the door and names the late rows. Old code: every hold check FAILS (no sheet).
// Mocked Supabase. Usage: node lateadd-pw.js <port> [wk]   (wk = WebKit, the iPhone engine, with a pressed pointer)   env SHOTS=<dir>: pictures.
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const pw = require("playwright");
const WK = process.argv[3] === "wk";
const SHOTS = process.env.SHOTS || "";
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 700)); };
const J = (r, body, st) => r.fulfill({ status: st || 200, contentType: "application/json", body: JSON.stringify(body) });
const shot = async (p, n) => { if (SHOTS) { require("fs").mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: SHOTS + "/" + n + ".png" }); } };

async function open(browser, o = {}) {
  const { ctx, page } = await ctxFor(browser, { width: o.w || 390, height: o.h || 844 }, { noSW: WK, ua: WK ? "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1" : undefined });
  await ctx.setGeolocation({ latitude: 60.14997, longitude: 15.18679 });
  const errs = [], calls = [], srv = { beers: 6, others: 1, net: false, limit: null };
  page.on("pageerror", (e) => errs.push(e.message));
  const until = () => new Date(Date.now() + 120000).toISOString(), exp = new Date(Date.now() + 6 * 3600e3).toISOString();
  await page.route(/rest\/v1\/rpc\/(post_beer_v2|undo_beer|add_late_drinks|undo_late_drinks|my_night_log)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    calls.push([fn, b]);
    if (fn === "post_beer_v2") { srv.beers++; return J(r, { accepted: true, beer_count: srv.beers, drinks: srv.beers + srv.others, lat: b.p_lat, lng: b.p_lng, expires_at: exp, wait_seconds: 0, undo_until: until() }); }
    if (fn === "undo_beer") { srv.beers--; return J(r, { ok: true, beer_count: srv.beers, undos_left: 2 }); }
    if (fn === "my_night_log") return J(r, { v: 1, night: exp, evening: "2026-01-01", tonight: true, source: "log", nights: [], stats: { drinks: 2, beers: 2, bars: 1, kinds: { beer: 2 }, hours: [] },
      items: [{ at: new Date(Date.now() - 36e5).toISOString(), kind: "beer", bar: "Pitchers", late: false }, { at: new Date().toISOString(), kind: "beer", late: true }] });
    if (fn === "undo_late_drinks") { srv.beers = srv.was[0]; srv.others = srv.was[1]; return J(r, { ok: true, beer_count: srv.beers, other_count: srv.others, drinks: srv.beers + srv.others, expires_at: exp }); }
    if (srv.net) return J(r, { code: "XX000", message: "boom" }, 500);
    if (srv.limit != null) return J(r, { ok: false, reason: "limit", left: srv.limit });
    const add = Object.values(b.p_others || {}).reduce((a, x) => a + x, 0), before = srv.beers + srv.others;
    srv.was = [srv.beers, srv.others]; srv.beers += b.p_beers; srv.others += add;
    return J(r, { ok: true, id: 9, added: b.p_beers + add, before, beer_count: srv.beers, other_count: srv.others, drinks: srv.beers + srv.others, expires_at: exp, undo_until: until() });
  });
  await boot(page);
  await page.waitForFunction(() => window.LATEADD || (window.PN && window.PN.tickCooldown), null, { timeout: 15000 });
  await wait(page, 800);
  const cdp = WK ? null : await ctx.newCDPSession(page);
  const press = async (ms, sel, dy) => {   // a real finger
    const p = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel || "#btn-beer");
    if (WK) {
      await page.mouse.move(p.x, p.y); await page.mouse.down();
      if (dy) await page.mouse.move(p.x, p.y + dy);
      await wait(page, ms); await page.mouse.up(); await wait(page, 700);
      return;
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [p] });
    if (dy) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: p.x, y: p.y + dy }] });
    await wait(page, ms);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await wait(page, 700);
  };
  return { ctx, page, errs, calls, srv, press };
}
const n = (c, fn) => c.filter((x) => x[0] === fn).length;
const sheet = (page) => page.evaluate(() => { const s = document.getElementById("sheet"); return s && !s.hidden && document.querySelector(".la") ? { t: document.getElementById("sheet-title").textContent, save: document.querySelector(".la-save").textContent, ol: document.querySelector('[data-late="ol"] .la-n').textContent } : null; });
const click = (page, s) => page.evaluate((q) => document.querySelector(q).click(), s);
const plus = (page, k) => click(page, `[data-late="${k}"] .la-b:last-child`);
const toasts = (page) => page.evaluate(() => [...document.querySelectorAll("#toasts .toast")].map((x) => x.textContent.trim()));
const close = async (page) => { await click(page, "#sheet-close"); await wait(page, 700); };

(async () => {
  const browser = WK ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: require("./env.js").CHROME });
  {
    const { ctx, page, errs, calls, press, srv } = await open(browser);
    await press(900);
    let s = await sheet(page);
    ok("ÖL! ready: a hold opens 'Glömt en dryck?' with 1 beer chosen", !!s && s.t === "Glömt en dryck?" && s.ol === "1" && s.save === "Lägg till 1 dryck", s);
    ok("the hold logged no beer", n(calls, "post_beer_v2") === 0, calls.map((c) => c[0]));
    if (!s) { console.log(`SUMMARY pass ${pass} fail ${fail + 1}`); await browser.close(); process.exit(1); }
    await plus(page, "ol"); await plus(page, "vin");
    s = await sheet(page);
    ok("+ on Öl and Vin: 'Lägg till 3 drycker'", s.save === "Lägg till 3 drycker", s);
    await shot(page, "sheet");
    const lay = await page.evaluate(() => ({ wide: document.querySelector(".la").scrollWidth <= document.querySelector(".la").clientWidth + 1, h: [...document.querySelectorAll(".la-b")].filter((b) => b.offsetParent).every((b) => b.offsetHeight >= 44 && b.offsetWidth >= 44) }));
    ok("buttons are 44 px and nothing overflows", lay.wide && lay.h, lay);
    srv.net = true; await click(page, ".la-save"); await wait(page, 900);
    ok("a failed send keeps the sheet and the numbers", (await sheet(page) || {}).save === "Lägg till 3 drycker", await sheet(page));
    srv.net = false; const cd0 = await page.evaluate(() => JSON.parse(localStorage.getItem("olnu.night")).lastTap);
    await click(page, ".la-save"); await wait(page, 1500);
    const a = calls.filter((c) => c[0] === "add_late_drinks").map((c) => c[1]);
    ok("save: beers 2, others {vin: 1}; the retry has the same key", a.length === 2 && a[1].p_beers === 2 && JSON.stringify(a[1].p_others) === '{"vin":1}' && a[0].p_key === a[1].p_key && /^[0-9a-f-]{36}$/.test(a[1].p_key), a);
    ok("7 → 10 drinks: the care card shows", await page.evaluate(() => /10/.test((document.querySelector(".fx-takeover, .takeover, #takeover, [class*=takeover]") || {}).textContent || "")), await toasts(page));
    ok("the wait did not start", await page.evaluate((c) => JSON.parse(localStorage.getItem("olnu.night")).lastTap === c && !document.getElementById("btn-beer").classList.contains("cooldown"), cd0));
    ok("no page errors", errs.length === 0, errs);
    await ctx.close();
  }
  {
    const { ctx, page, errs, calls, press, srv } = await open(browser);
    srv.beers = 1; srv.others = 0;
    await press(550); await wait(page, 1500);   // I-167 R-55: a slow tap (under 0.7 s) is a beer; the hold was 0.5 s
    ok("a slow tap (0.55 s) is still a beer", n(calls, "post_beer_v2") === 1 && !(await sheet(page)), calls.map((c) => c[0]));
    ok("the button is Ångra now", await page.evaluate(() => document.getElementById("btn-beer").classList.contains("undo")));
    await press(900);
    ok("a hold on Ångra opens the sheet and undoes nothing", !!(await sheet(page)) && n(calls, "undo_beer") === 0, calls.map((c) => c[0]));
    await click(page, ".la-save"); await wait(page, 1200);
    let t = await toasts(page);
    ok("one plain line + Ångra", t.some((x) => /^La till 1 dryck\. 3 i kväll\./.test(x) && /Ångra/.test(x)), t);
    ok("'Vilken öl?' of the beer before is closed (a pick would land on the forgotten beer)", await page.evaluate(() => !window.OLNU_STRIP.up()));
    ok("after a forgotten beer the button is the wait timer (undo closed)", await page.evaluate(() => { const b = document.getElementById("btn-beer"); return b.classList.contains("cooldown") && !b.classList.contains("undo") && !b.disabled; }));   // lane drinks: the pause answers a tap (js/waterglass.js)
    await shot(page, "toast");
    await page.evaluate(() => { const b = [...document.querySelectorAll("#toasts .toast button")].find((x) => /Ångra/.test(x.textContent)); if (b) b.click(); }); await wait(page, 900);
    t = await toasts(page);
    ok("Ångra takes it back", n(calls, "undo_late_drinks") === 1 && t.some((x) => /Borttaget\. 2 i kväll/.test(x)), t);
    await press(900);
    ok("in the wait a hold opens the sheet", !!(await sheet(page)));
    await page.evaluate(() => { const b = document.querySelector('[data-late="ol"] .la-b'); b.click(); });
    ok("0 chosen: nothing to save", await page.evaluate(() => document.querySelector(".la-save").disabled));
    for (let i = 0; i < 7; i++) await plus(page, "ol");
    ok("max 5 beers at once", (await sheet(page)).ol === "5");
    srv.limit = 2; await click(page, ".la-save"); await wait(page, 700);
    t = await toasts(page);
    ok("the night limit is said in plain words, the sheet stays", t.some((x) => /Du kan lägga till 2 till i kväll/.test(x)) && !!(await sheet(page)), t);
    await close(page);
    await press(900, "#btn-beer", 40);
    ok("a finger that moves away is no hold", !(await sheet(page)));
    ok("no page errors", errs.length === 0, errs);
    await ctx.close();
  }
  {
    const { ctx, page, calls, press } = await open(browser, { w: 360, h: 640 });
    await page.evaluate(() => window.NIGHTLOG && window.NIGHTLOG.open()); await wait(page, 1500);
    const nl = await page.evaluate(() => ({ door: (document.querySelector(".nl-late") || {}).textContent, rows: [...document.querySelectorAll(".nl-it")].map((x) => x.textContent) }));
    ok("Min kväll: the door 'Glömt en dryck? Lägg till' and the late row", nl.door === "Glömt en dryck? Lägg till" && nl.rows.length === 2 && /Tillagd i efterhand/.test(nl.rows[1]) && !/Tillagd/.test(nl.rows[0]), nl);
    await shot(page, "night");
    await press(900);
    ok("a hold through a sheet over the dock does nothing", !(await sheet(page)) && n(calls, "post_beer_v2") === 0);
    await page.evaluate(() => { const b = document.querySelector(".nl-late"); if (b) b.click(); }); await wait(page, 800);
    ok("the door opens the same sheet", !!(await sheet(page)));
    await click(page, ".la-open"); await wait(page, 200);
    ok("Fler sorter shows the rest; the save button stays in view (360x640)", await page.evaluate(() => { const r = document.querySelector(".la-save").getBoundingClientRect(); return [...document.querySelectorAll(".la-row")].filter((x) => x.offsetParent).length === 10 && r.bottom <= innerHeight && r.top > 0; }));
    await shot(page, "small");
    await ctx.close();
  }
  console.log(`SUMMARY pass ${pass} fail ${fail}`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
