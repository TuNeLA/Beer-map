// Fixed test clock for every e2e test (lane relgreen, 13 Dec 2026).
// Why: in December the ÖL! button says "GLÖGG" (season dress, js/seasonclock.js) and 5 CI shards went red only because of
// the date. A test must not depend on today's date. Remove when: never.
// What: the clock starts at PN_TEST_NOW (default 2026-11-12T19:00:00Z = Thursday 12 Nov 20:00 Europe/Stockholm: no holiday,
// no Advent, not the outdoor months) and then RUNS ON (an offset, not a frozen clock: timers, animations and waits stay real).
// The SAME offset is used in Node (mock data made with Date.now() in d2-helpers / ds-helpers) and in every page (an init
// script on each new browser context, registered first, so a test's own Date override, ?date= or page.clock still wins).
// Loaded by: run-all.sh (NODE_OPTIONS --require) and env.js / d2-helpers.js / ds-helpers.js (direct runs). Loads once.
// Also in the init script: the browser's own notice "ResizeObserver loop completed with undelivered notifications." is not reported as a page
// error (a size changed inside a size callback, the rest comes in the next frame: no fault; 25 tests had their own filter, 100 had none).
// A test about a season sets its own date (?date=… test hook, PNSeason._force, page.clock). PN_TEST_NOW=real = the real clock.
// 1 Jan 2027 (lane season): no real weather either. js/ute.js asks Open-Meteo, and the season clock uses the answer at once now: on a
// snow day in Ludvika the ÖL! button got snow in the middle of a test. A test sets its own weather: ?wx=snow, PNSeason._force, UTE._set.
"use strict";
const DEFAULT_NOW = "2026-11-12T19:00:00Z";
if (!global.__pnFixedClock) {
  const want = String(process.env.PN_TEST_NOW || DEFAULT_NOW).trim();
  const RD = Date;
  if (want === "real") global.__pnFixedClock = { off: 0, now: null, real: () => RD.now() };
  else {
    const at = RD.parse(want);
    if (!isFinite(at)) throw new Error("fixed-clock: PN_TEST_NOW is not a date: " + want);
    const off = at - RD.now();
    // the same function runs in Node and (as source) in the page: Date with an offset; new Date(x) with arguments is unchanged
    const install = (g, off) => {
      const R = g.Date;
      if (R.__pnOff !== undefined) return;
      function PD(...a) {
        if (!new.target) return new R(R.now() + off).toString();
        return Reflect.construct(R, a.length ? a : [R.now() + off], new.target);
      }
      Object.setPrototypeOf(PD, R);
      PD.prototype = R.prototype;
      // not enumerable (like the real Date.now): page.clock copies the enumerable statics of Date onto its fake Date and
      // would keep our now() in place of its own (alive2 Fri 20:00 went to Thu, CI ci/relgreen-1)
      Object.defineProperty(PD, "now", { value: () => R.now() + off, writable: true, configurable: true, enumerable: false });
      Object.defineProperty(PD, "__pnOff", { value: off, configurable: true, enumerable: false });
      g.Date = PD;
      // performance.timeOrigin moves with it, so Date.now() = timeOrigin + performance.now() still holds (start1 U7 compares them)
      try {
        const P = g.performance && Object.getPrototypeOf(g.performance), d = P && Object.getOwnPropertyDescriptor(P, "timeOrigin");
        if (d && d.get) Object.defineProperty(P, "timeOrigin", { get() { return d.get.call(this) + off; }, configurable: true, enumerable: d.enumerable });
      } catch (e) { /* keep the real one */ }
    };
    install(global, off);
    global.__pnFixedClock = { off, now: at, real: () => RD.now() };
    // every browser context gets the same offset first. newContext and newPage both go through Browser._innerNewContext
    // (playwright 1.56). The client classes are not exported: patch the Browser prototype from the first launched browser.
    try {
      const src = "(" + install.toString() + ")(globalThis, " + off + ");" + "(" + function (g) {
        const f = g.fetch; if (!f || f.__pnDry) return;
        g.fetch = function (u, o) { return /^https:\/\/api\.open-meteo\.com\//.test(String((u && u.url) || u)) ? Promise.resolve(new g.Response("{}")) : f.call(this, u, o); };
        g.fetch.__pnDry = true;
      }.toString() + ")(globalThis);" +
         'if (typeof addEventListener === "function") addEventListener("error", function (e) { if (/^ResizeObserver loop /.test(e.message || "")) e.preventDefault(); }, true);';
      const pw = require("playwright");
      const patchBrowser = (br) => {
        const P = Object.getPrototypeOf(br), inner = P && P._innerNewContext;
        if (!inner || inner.__pnFixed) return;
        P._innerNewContext = async function (...a) {
          const ctx = await inner.apply(this, a);
          await ctx.addInitScript({ content: src });
          await require("./outside.js").guard(ctx);   // T16: fixed weather, aurora and map tiles too
          return ctx;
        };
        P._innerNewContext.__pnFixed = true;
      };
      const BT = Object.getPrototypeOf(pw.chromium);
      if (!BT.launch.__pnFixed) {
        const launch = BT.launch, persist = BT.launchPersistentContext;
        // PW_CHROMIUM_PATH (a browser of this machine, see env.js) also for a test that starts Chromium without a path. In CI it is not set.
        const at = (bt, a) => (process.env.PW_CHROMIUM_PATH && bt.name && bt.name() === "chromium" && !(a[0] && a[0].executablePath) ? [{ ...a[0], executablePath: process.env.PW_CHROMIUM_PATH }, ...a.slice(1)] : a);
        BT.launch = async function (...a) { const br = await launch.apply(this, at(this, a)); patchBrowser(br); return br; };
        BT.launchPersistentContext = async function (...a) {
          const ctx = await persist.apply(this, a);
          await ctx.addInitScript({ content: src });
          await require("./outside.js").guard(ctx);
          for (const pg of ctx.pages()) await pg.evaluate(src).catch(() => {});   // the first page is already open
          return ctx;
        };
        BT.launch.__pnFixed = true;
      }
    } catch (e) { /* no playwright here (unit use): Node clock only */ }
  }
}
module.exports = global.__pnFixedClock;
