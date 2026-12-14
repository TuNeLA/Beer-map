// Lane iosperf (13 Dec 2026, logs2 item 5: the start on an iPhone). node iosperf-pw.js <port> [wk]   (wk = WebKit, the iPhone engine)
// Mocked Supabase (ds-helpers), iOS UA. Numbers before/after: tests/e2e/iosperf-measure.js (iosperf-DONE.md).
//   1. plain start with a saved session: the Supabase client is made BEFORE DOMContentLoaded (js/authearly.js, right after
//      safety.js), app.js takes that same client (no 2nd client). (The order after safety.js: tests/unit/authearly.test.mjs.)
//      Old code: the client is made in app.js start(), after DOMContentLoaded → FAIL.
//      The auth steps take the in-tab lock (no navigator.locks request). Old code: one browser lock per getSession → FAIL.
//   2. the account-move flows keep the old order (no early client): a pending flyttkod export, a #pn= handover in the address.
//   3. a saved session that the server refuses (refresh 400): SIGNED_OUT still wipes the phone (x8 wipe "signout"), also when
//      it came before app.js listened (the replay in app-account.js makeClient).
//   4. the first poll goes out and the pins come (no start broken), no page error.
const { ctxFor, wait } = require("./ds-helpers.js");
const pw = require("playwright");
const WK = process.argv[3] === "wk";
const PORT = process.argv[2] || 8871, BASE = `http://127.0.0.1:${PORT}/`;
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + (WK ? "[wk] " : "") + m, x === undefined ? "" : JSON.stringify(x).slice(0, 600)); };

// before any app code: when is createClient called (and how often), when does DOMContentLoaded fire, X8.wipe calls
function spy() {
  const T = (window.__ios = { made: [], dcl: null, wipes: [], fetch: [], locks: 0 });
  try { const rq = navigator.locks.request.bind(navigator.locks); navigator.locks.request = function () { T.locks++; return rq.apply(null, arguments); }; } catch (e) {}
  document.addEventListener("DOMContentLoaded", () => { T.dcl = performance.now(); });
  let sb;
  Object.defineProperty(window, "supabase", { configurable: true, get() { return sb; }, set(v) {
    sb = v;
    if (v && v.createClient && !v.__ios) {
      const make = v.createClient; v.__ios = 1;
      // safety.js replaces createClient later (its POST gate): keep counting through a setter on the object
      let cur = function () { T.made.push(Math.round(performance.now())); return make.apply(this, arguments); };
      Object.defineProperty(v, "createClient", { configurable: true, get() { return cur; }, set(f) { const inner = f; cur = function () { return inner.apply(this, arguments); }; cur.__sf = inner.__sf; } });
    }
  } });
  let x8;
  Object.defineProperty(window, "X8", { configurable: true, get() { return x8; }, set(v) {
    x8 = v;
    if (v && v.wipe && !v.__ios) { const w = v.wipe; v.wipe = function (why) { T.wipes.push(why); return w.apply(this, arguments); }; v.__ios = 1; }
  } });
  const of = window.fetch;
  window.fetch = function (input) { const u = typeof input === "string" ? input : (input && input.url) || ""; const m = u.match(/rpc\/(\w+)/); if (m) T.fetch.push(m[1]); return of.apply(this, arguments); };
}
const state = (page) => page.evaluate(() => ({ locks: window.__ios.locks, made: window.__ios.made, dcl: window.__ios.dcl, wipes: window.__ios.wipes, fetch: window.__ios.fetch.slice(0, 30),
  why: window.AUTHEARLY ? window.AUTHEARLY.why() : "none", hasClient: !!(window.PN && PN.s && PN.s.client),
  pins: document.querySelectorAll(".pill").length, first: !!(window.PN && PN.s && PN.s.firstLoadDone === true) }));

async function start(browser, o = {}) {
  const { ctx, page } = await ctxFor(browser, { width: 428, height: 926 }, { ua: "ios" });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await ctx.addInitScript(spy);
  if (o.init) await ctx.addInitScript(o.init.fn, o.init.arg);
  if (o.routes) await o.routes(page);
  await page.goto(BASE + (o.hash || ""));
  await page.waitForFunction(() => window.PN && PN.s && (PN.s.firstLoadDone === true || PN.s.authed === false && performance.now() > 6000), null, { timeout: 15000, polling: 100 }).catch(() => {});
  await wait(page, o.settle || 1500);
  const s = await state(page);
  return { ctx, page, errs, s };
}

(async () => {
  const browser = WK ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: require("./env.js").CHROME, args: ["--ignore-certificate-errors"] });

  // 1 + 4. plain start
  {
    const { ctx, s, errs } = await start(browser);
    ok("1 plain start: the Supabase client is made before DOMContentLoaded (js/authearly.js)", s.made.length >= 1 && s.dcl != null && s.made[0] < s.dcl, { made: s.made, dcl: Math.round(s.dcl), why: s.why });
    ok("1 plain start: ONE client (app.js takes the early one)", s.made.length === 1 && s.hasClient, s.made);
    ok("1 plain start: the auth steps use the in-tab lock, not the browser lock (navigator.locks: each grant waited for a free main thread)", s.locks === 0, { locks: s.locks });
    ok("4 plain start: the first poll went out and the pins are drawn", s.first && s.fetch.length > 0 && s.pins > 0, { first: s.first, pins: s.pins, fetch: s.fetch.slice(0, 6) });
    ok("4 plain start: no page error", errs.length === 0, errs.slice(0, 3));
    await ctx.close();
  }

  // 2a. a pending flyttkod export: the old order (makeClient in flyttBoot after finishExport), no early client
  {
    const { ctx, s } = await start(browser, { init: { fn: () => { if (!sessionStorage.getItem("iosFP")) { sessionStorage.setItem("iosFP", "1"); localStorage.setItem("olnu.flyttPending", JSON.stringify({ kind: "test", at: Date.now() })); } }, arg: null }, settle: 800 });
    ok("2 pending flyttkod export: no early client (the old order)", s.why === "move" && (s.made.length === 0 || s.made[0] > s.dcl), { why: s.why, made: s.made, dcl: Math.round(s.dcl || 0) });
    await ctx.close();
  }
  // 2b. a #pn= handover in the address
  {
    const { ctx, s } = await start(browser, { hash: "#pn=" + "A".repeat(43), routes: (p) => p.route(/rpc\/handover_take\b/, (r) => r.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ code: "P0001", message: "bad" }) })), settle: 800 });
    ok("2 #pn= handover in the address: no early client (the old order)", s.why === "move" && (s.made.length === 0 || s.made[0] > s.dcl), { why: s.why, made: s.made, dcl: Math.round(s.dcl || 0) });
    await ctx.close();
  }

  // 3. the saved session is refused (expired access token, refresh 400 invalid_grant): SIGNED_OUT → x8 wipe "signout"
  {
    const expired = () => {
      if (sessionStorage.getItem("iosEX")) return; sessionStorage.setItem("iosEX", "1");
      const a = JSON.parse(localStorage.getItem("olnu.auth") || "{}"); a.expires_at = Math.floor(Date.now() / 1000) - 3600; a.expires_in = -3600;
      localStorage.setItem("olnu.auth", JSON.stringify(a));
    };
    const routes = (p) => p.route(/\/auth\/v1\/token/, (r) => r.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: "invalid_grant", error_description: "Invalid Refresh Token: Refresh Token Not Found", code: "refresh_token_not_found" }) }));
    const { ctx, s } = await start(browser, { init: { fn: expired, arg: null }, routes, settle: 2500 });
    ok("3 refused session: SIGNED_OUT still wipes the phone (x8 wipe signout)", s.wipes.indexOf("signout") >= 0, { wipes: s.wipes, why: s.why, made: s.made });
    await ctx.close();
  }

  await browser.close();
  console.log(`\n${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL crash", e && e.stack); process.exit(1); });
