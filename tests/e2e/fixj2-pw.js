// lane fixJ, 17 Dec (owner iPhone 13 Pro Max, angry): I-157 + I-158. Each check FAILS on the old code and PASSES on the new.
// (File name fixj2: tests/e2e/fixj-pw.js exists from the 11 Nov lane; "fixJ-pw.js" would clash with it on Windows / macOS.)
//  K57  Min kväll (nightlog.js): each beer row names its beer: the style picked after the tap ("Lager"), the library beer
//       (name + its photo, or its mini bottle), and "Öl" for an old row with no kind. A check-in row stays as it was.
//  K58a "Var dricker du?" after the ÖL! tap: a tap on the bar (wh-main) = checked in there (check_in RPC), the phone shows it
//       AT ONCE (before the server answer), and the bar card shows "Checka ut", not "Checka in". (Old: no check_in at all.)
//  K58b an open bar card follows a check-in made elsewhere at once (status + Checka ut), before the server answer.
//  K58c a server "no" takes it back with ONE line, and the card shows "Checka in" again.
//  K58d "Är du på X? Checka in" in Spökläge: ONE clear line why, no check_in (old: a silent return).
//  K58e "Är du på X? Checka in" (normal): check_in, then the bar card shows "Checka ut".
// Mocked Supabase. Usage: node fixj2-pw.js <port> [chromium|wk]   (wk = WebKit, the iPhone engine, iPhone 13 Pro Max UA)
// env SHOTS=<dir>: pictures 428x926 of the history rows and of the bar card after "yes".
const pw = require("playwright");
const H = require("./ds-helpers.js");
const { wait } = H;
const ENG = ({ wk: "webkit", webkit: "webkit" })[process.argv[3]] || "chromium", SHOTS = process.env.SHOTS || "";
let fails = 0, passes = 0;
const ok = (m, c, x) => { if (c) passes++; else fails++; console.log((c ? "PASS " : "FAIL ") + "[" + ENG + "] " + m, c || x === undefined ? "" : JSON.stringify(x).slice(0, 600)); };
const J = (r, b, st) => r.fulfill({ status: st || 200, contentType: "application/json", body: JSON.stringify(b) });
const PARMA = { latitude: 60.15124, longitude: 15.18797 }, FAR = { latitude: 60.14390, longitude: 15.17600 };
const GREK = "x-grekiska-grill-bar-ludvika";
const shot = async (page, n) => { if (!SHOTS) return; require("fs").mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: SHOTS + "/" + ENG + "-" + n + ".png" }); };

async function open(browser, o = {}) {
  const { ctx, page } = await H.ctxFor(browser, { width: 428, height: 926 }, { checkin: false, ua: "ios" });
  const srv = { mine: null, calls: [], slow: o.slow || 0, refuse: !!o.refuse };
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.route(/rest\/v1\/rpc\/(check_in|check_out|live_checkins|post_beer_v2)\b/, async (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1];
    let body = {}; try { body = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    if (fn === "live_checkins") return J(r, srv.mine ? [Object.assign({ name: "Anton", is_mine: true, is_friend: false, created_at: new Date().toISOString() }, srv.mine)] : []);
    srv.calls.push({ fn, body });
    if (fn === "post_beer_v2") return J(r, { accepted: true, beer_count: 7, drinks: 7, lat: body.p_lat, lng: body.p_lng, precise: true, expires_at: new Date(Date.now() + 6 * 3600e3).toISOString(), wait_seconds: 0, undo_until: new Date(Date.now() + 120000).toISOString() });
    if (fn === "check_in") {
      if (srv.slow) await new Promise((res) => setTimeout(res, srv.slow));
      if (srv.refuse) return J(r, { code: "P0001", message: "invalid_bar" }, 400);
      srv.mine = { bar_id: body.p_bar_id, bar_name: body.p_bar_name, lat: body.p_lat, lng: body.p_lng };
      return J(r, { ok: true, bar_name: body.p_bar_name, wait_seconds: 0 });
    }
    srv.mine = null; return J(r, { ok: true });
  });
  if (o.night) await page.route(/rest\/v1\/rpc\/my_night_log\b/, (r) => J(r, o.night));
  if (o.ghost) await ctx.addInitScript(() => localStorage.setItem("olnu.ghostMode", "1"));
  if (o.init) await ctx.addInitScript(o.init);
  await ctx.setGeolocation(o.geo || FAR);
  await H.boot(page);
  await page.waitForFunction(() => window.PN && window.PN.openBar && window.BARS && window.BARS.byId("n3472634175") && document.getElementById("btn-beer"), null, { timeout: 15000 }).catch(() => console.log("app not ready"));
  await H.closeSheet(page); await wait(page, 300);
  await page.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((t) => t.remove()));
  return { ctx, page, srv, errs };
}
const calls = (srv, fn) => srv.calls.filter((c) => c.fn === fn);
const toasts = (page) => page.evaluate(() => [...document.querySelectorAll("#toasts .toast")].map((x) => x.textContent.replace(/\s+/g, " ").trim()).join(" | "));
async function card(page) {
  return page.evaluate(() => {
    const vis = (sel) => [...document.querySelectorAll(sel)].some((e) => { const r = e.getBoundingClientRect(); return e.isConnected && r.width > 0 && r.height > 0 && getComputedStyle(e).display !== "none" && getComputedStyle(e).visibility !== "hidden"; });   // not e.hidden: the card CSS shows a [hidden] .ci-btn
    return { checkIn: vis(".ci-btn"), out: vis(".ci-out"), here: vis(".ci-here"),
      text: ((document.querySelector(".ci-here") || {}).textContent || "") + " " + ((document.querySelector(".ci-out") || {}).textContent || "") };
  });
}
async function tapEl(page, sel) { const e = await page.$(sel); if (!e) return false; await e.scrollIntoViewIfNeeded().catch(() => {}); await e.tap(); return true; }
async function suggest(page, id) {
  await page.evaluate((id) => { if (window.PN && PN.popq) { PN.popq._reset(); PN.popq._idle(60000); } window.AUTOCI._suggest(window.BARS.byId(id)); }, id);
  await page.waitForSelector("#toasts .ac-yes", { timeout: 6000 }).catch(() => {});
}

(async () => {
  const browser = await pw[ENG].launch(ENG === "chromium" ? { executablePath: require("./env.js").CHROME, args: ["--ignore-certificate-errors"] } : {});

  // ---------- K57 · Min kväll names the beer of each drink ----------
  {
    const iso = (m) => new Date(Date.now() - m * 60e3).toISOString();
    const night = { v: 1, night: iso(0), evening: iso(0).slice(0, 10), tonight: true, source: "log", nights: [],
      stats: { drinks: 4, first_at: iso(200), last_at: iso(20), bars: 1, kinds: { beer: 4 }, hours: [] },
      items: [
        { at: iso(200), kind: "beer", bar: "Pitchers", ghost: false },                                   // an old row: no style, no beer
        { at: iso(160), kind: "checkin", bar: "Pitchers", ghost: false },
        { at: iso(150), kind: "beer", bar: "Pitchers", ghost: false, type: "lager" },                    // a style only
        { at: iso(90), kind: "beer", bar: "Pitchers", ghost: false, type: "stout", beer: "7310070752116" },   // library beer with a photo
        { at: iso(20), kind: "beer", bar: "Pitchers", ghost: false, type: "lager", beer: "8008440544018" }] };   // library beer, no photo
    const t = await open(browser, { night });
    await t.page.evaluate(() => window.NIGHTLOG.open(null));
    await t.page.waitForSelector("#sheet-body .nl-it", { timeout: 8000 }).catch(() => {});
    await t.page.waitForFunction(() => !document.querySelector("[data-nl-lib]"), null, { timeout: 8000 }).catch(() => {});
    await wait(t.page, 600);
    const rows = await t.page.evaluate(() => [...document.querySelectorAll("#sheet-body .nl-it")].map((li) => ({
      b: (li.querySelector(".nl-x b") || {}).textContent, s: (li.querySelector(".nl-x small") || {}).textContent || "",
      img: !!li.querySelector(".nl-e img.nl-bph"), bottle: !!li.querySelector(".nl-e .mb-svg"), icon: !!li.querySelector(".nl-e svg") })));
    ok("K57 old row with no kind = 'Öl'", rows[0] && rows[0].b === "Öl", rows[0]);
    ok("K57 check-in row unchanged", rows[1] && /^Checkade in på Pitchers/.test(rows[1].b), rows[1]);
    ok("K57 style row = 'Lager' with the style icon", rows[2] && rows[2].b === "Lager" && rows[2].icon && /Pitchers/.test(rows[2].s), rows[2]);
    ok("K57 library beer row = its name, style on the small line, its photo", rows[3] && rows[3].b === "D. Carnegie & Co. Porter" && /^Stout\/Porter · /.test(rows[3].s) && rows[3].img, rows[3]);
    ok("K57 library beer with no photo = its name + its mini bottle", rows[4] && rows[4].b === "0.0 Super Dry Lager" && /^Lager · /.test(rows[4].s) && rows[4].bottle, rows[4]);
    ok("K57 no count text added to the rows (information only)", rows.every((r) => !/(skål|mer|fler|another)/i.test(r.b + r.s)), rows);
    await shot(t.page, "k57-history");
    ok("K57 no page errors", t.errs.length === 0, t.errs);
    await t.ctx.close();
  }

  // ---------- K58a · "Var dricker du?" pick = checked in, at once ----------
  {
    const t = await open(browser, { geo: PARMA, slow: 1500 });
    await t.page.evaluate(() => document.getElementById("btn-beer").click());
    await t.page.waitForSelector("#sheet-body .wh-main", { timeout: 8000 }).catch(() => console.log("no where sheet"));
    await wait(t.page, 700);
    const picked = await t.page.evaluate(() => (document.querySelector("#sheet-body .wh-main") || {}).textContent || "");
    await tapEl(t.page, "#sheet-body .wh-main");
    await wait(t.page, 900);   // the server answer takes 1.5 s
    const early = await t.page.evaluate(() => JSON.parse(localStorage.getItem("olnu.checkin") || "null"));
    ok("K58a the phone shows the check-in at once (before the server answer)", !!early && /la-parma/.test(early.id) && calls(t.srv, "check_in").length <= 1, { picked, early });
    await wait(t.page, 2500);
    const ci = calls(t.srv, "check_in");
    ok("K58a tap on the bar in 'Var dricker du?' = check_in at that bar", calls(t.srv, "post_beer_v2").length === 1 && ci.length === 1 && /la-parma/.test(ci[0].body.p_bar_id), { picked, ci: ci.map((c) => c.body.p_bar_id) });
    const id = await t.page.evaluate(() => (JSON.parse(localStorage.getItem("olnu.checkin") || "null") || {}).id || "");
    await H.closeSheet(t.page); await wait(t.page, 300);
    await t.page.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((x) => x.remove()));
    await t.page.evaluate((id) => window.PN.openBar(window.BARS.byId(id || "x-la-parma-ludvika")), id);
    await wait(t.page, 1800);
    const c = await card(t.page);
    ok("K58a the bar card shows 'Checka ut' and no 'Checka in'", c.out && !c.checkIn, c);
    await shot(t.page, "k58a-card-after-pick");
    ok("K58a no page errors", t.errs.length === 0, t.errs);
    await t.ctx.close();
  }

  // ---------- K58b + K58c · an open bar card follows at once; a server "no" takes it back with one line ----------
  for (const refuse of [false, true]) {
    const t = await open(browser, { slow: 1500, refuse, geo: { latitude: 60.15205, longitude: 15.18059 } });   // lane bars (1 Jan 2027): far away the big button is "Visa vägen"; here I stand at Grekiska
    await t.page.evaluate((id) => window.PN.openBar(window.BARS.byId(id)), GREK);
    await wait(t.page, 1800);
    const before = await card(t.page);
    await t.page.evaluate((id) => window.PN.moveCheckin(window.BARS.byId(id), false, true), GREK);
    await wait(t.page, 400);
    const at = await card(t.page);
    if (!refuse) {
      ok("K58b open card: 'Checka in' before", before.checkIn && !before.out, before);
      ok("K58b open card shows 'Checka ut' at once (before the server answer)", at.out && !at.checkIn, at);
      await shot(t.page, "k58b-card-open");
    } else {
      await wait(t.page, 2200);
      const after = await card(t.page), tx = await toasts(t.page);
      ok("K58c server 'no' → the card shows 'Checka in' again", after.checkIn && !after.out, after);
      ok("K58c server 'no' → ONE line why", tx.split(" | ").filter(Boolean).length === 1 && /checka in/i.test(tx), tx);
      ok("K58c server 'no' → nothing stored", await t.page.evaluate(() => !localStorage.getItem("olnu.checkin")));
    }
    await t.ctx.close();
  }

  // ---------- K58d · "Är du på X?" in Spökläge: one clear line ----------
  {
    const t = await open(browser, { ghost: true });
    await suggest(t.page, GREK);
    const shown = await toasts(t.page);
    const tapped = await tapEl(t.page, "#toasts .ac-yes");
    await wait(t.page, 1200);
    const tx = await toasts(t.page);
    ok("K58d ghost: 'Checka in' gives ONE line why (Spökläge), no check_in", tapped && calls(t.srv, "check_in").length === 0 && tx.split(" | ").filter(Boolean).length === 1 && /Spökläge/.test(tx), { shown, tx, calls: t.srv.calls.length });
    await t.ctx.close();
  }

  // ---------- K58e · "Är du på X?" yes → checked in, the card shows it ----------
  {
    const t = await open(browser, {});
    await suggest(t.page, GREK);
    await shot(t.page, "k58e-question");
    const tapped = await tapEl(t.page, "#toasts .ac-yes");
    await wait(t.page, 1500);
    const ci = calls(t.srv, "check_in");
    ok("K58e yes → check_in at Grekiska", tapped && ci.length === 1 && ci[0].body.p_bar_id === GREK, ci);
    await t.page.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((x) => x.remove()));
    await t.page.evaluate((id) => window.PN.openBar(window.BARS.byId(id)), GREK);
    await wait(t.page, 1800);
    const c = await card(t.page);
    ok("K58e the bar card shows 'Checka ut' after yes", c.out && !c.checkIn, c);
    await shot(t.page, "k58e-card-after-yes");
    await t.ctx.close();
  }

  await browser.close();
  console.log(`\nfixj2 [${ENG}]: ${passes} pass, ${fails} fail`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
