// mycount-pw.js — I-102 (owner 14 Nov 2026: "hard to see how many beers you've drunk", picked B + D): docs/js/mycount.js +
// docs/mycount.css. B = tonight's count in the Min kväll chip (sweepE 14 Dec: was the #pn-mine rail button; tap = Min kväll). D = the count burst on my accepted ÖL!
// (not for outbox beers, not when 5/10/15 takeovers play, calm at 8+, no particles under reduced motion, OFF in store builds).
// 390 px, mocked Supabase (port B). Usage: node mycount-pw.js <port>
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const { chromium } = require("playwright");
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 400)); };

async function open(browser, o = {}) {
  const { ctx, page } = await ctxFor(browser, { width: 390, height: 844 }, { reduced: !!o.reduced });
  if (o.store) await ctx.addInitScript(() => { try { sessionStorage.setItem("olnu.store", "1"); } catch (e) {} });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await boot(page);
  await page.waitForFunction(() => window.MYCOUNT && document.getElementById("btn-more"), null, { timeout: 15000 }).catch(() => console.log("no MYCOUNT"));
  await wait(page, 400);
  return { ctx, page, errs };
}

(async () => {
  const browser = await chromium.launch();
  try {
    // B: the rail button
    let { ctx, page, errs } = await open(browser);
    const b = await page.evaluate(async () => {
      const r = (e) => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom, w: q.width, h: q.height }; };
      // sweepC T-14: a 0 hides the button only when it holds 1.2 s (a short 0 while the counts are read again never hides it);
      // the app's own count updates (the seeded night) stay out of this check while it waits
      const set = MYCOUNT.set; MYCOUNT.set = () => {};
      set(0); await new Promise((res) => setTimeout(res, 1400)); MYCOUNT.set = set;
      // sweepE T-30/T-35 (review13, owner O-7): the count is in the Min kväll chip ("Ute · 6"), no rail 🍺 button any more.
      // Was: #pn-mine under ⋯ (position, 44 px, grows left). Now: the chip label carries the number and the chip opens Min kväll.
      const chip = document.getElementById("pn-ikv2"), lab = () => chip.querySelector(".pn-ikv2-t").textContent.trim();
      const out = { mine: !!document.getElementById("pn-mine"), l0: lab() };
      MYCOUNT.set(3); out.l3 = lab(); out.aria = chip.getAttribute("aria-label"); out.me = r(chip);
      MYCOUNT.set(150); out.l150 = lab();
      chip.click(); const sh = document.getElementById("sheet"); out.opened = !sh.hidden && document.getElementById("sheet-title").textContent === "Min kväll" ? 1 : 0;
      if (!sh.hidden) document.getElementById("sheet-close").click();
      return out;
    });
    ok("B no rail count button (sweepE: the count is in the chip)", !b.mine, b);
    ok("B 0 = no number in the chip (after 1.2 s, T-14)", !/\d/.test(b.l0), b);
    ok("B the chip shows 3", / · 3$/.test(b.l3) && /3 drycker/.test(b.aria), b);
    ok("B the chip is a 44 px target", b.me.h >= 44 && b.me.w >= 44, b);
    ok("B caps at 99+", / · 99\+$/.test(b.l150), b);
    ok("B tap opens Min kväll", b.opened === 1, b);

    // D: the burst
    const d = await page.evaluate(() => {
      MYCOUNT.set(3); MYCOUNT.onBeerAccepted({}, { total: 4 });
      const h = document.querySelector(".pm-burst");
      return { host: !!h, aria: h && h.getAttribute("aria-hidden"), parts: document.querySelectorAll(".pm-burst .pm-p").length, fx: !!document.querySelector(".pm-burst .ss-tap"), edge: !!document.querySelector(".pm-burst .pm-edge"),
        num: h && h.querySelector(".pm-new").textContent, old: h && h.querySelector(".pm-old") && h.querySelector(".pm-old").textContent,
        pe: h && getComputedStyle(h).pointerEvents, hold: MYCOUNT._state().hold };
    });
    ok("D burst shows the new number, old rolls away", d.host && d.num === "4" && d.old === "3", d);
    // sweepC T-01 (13 Dec, owner O-1): ONE calm answer for every drink: the number roll only (was: edge flash + season effect up to 7)
    ok("D burst is calm at 4: the number roll only (no edge flash, no season effect, no bits), aria-hidden, no taps", !d.edge && !d.fx && d.parts === 0 && d.aria === "true" && d.pe === "none", d);
    ok("D holds the button until the number lands", d.hold === true, d);
    await page.evaluate(() => MYCOUNT.set(4));
    await wait(page, 2000);
    const d2 = await page.evaluate(() => ({ left: document.querySelectorAll(".pm-burst").length, st: MYCOUNT._state() }));
    ok("D cleans up and lands on the button", d2.left === 0 && d2.st.hold === false && d2.st.shown === d2.st.want, d2);
    const d3 = await page.evaluate(() => {
      const c = () => document.querySelectorAll(".pm-burst").length;
      MYCOUNT.set(4); MYCOUNT.onBeerAccepted({}, { total: 5 }); const t5 = c();
      MYCOUNT.onBeerAccepted({}, { total: 5, queued: true }); const q = c();
      MYCOUNT.set(8); MYCOUNT.onBeerAccepted({}, { total: 9 }); const calm = document.querySelector(".pm-burst.pm-calm"); const cp = document.querySelectorAll(".pm-burst .pm-p").length;
      return { t5, q, calm: !!calm, cp };
    });
    ok("D skips the 5 takeover and outbox beers", d3.t5 === 0 && d3.q === 0, d3);
    ok("D is calm at 8+ (no bits), the same as at 4 (T-01)", d3.calm && d3.cp === 0, d3);
    await wait(page, 2000);
    // I-104: the count + burst at the TAP; the server answer only confirms (no 2nd burst); no answer → back quietly
    const e1 = await page.evaluate(() => {
      document.querySelectorAll(".pm-burst").forEach((x) => x.remove());
      MYCOUNT.set(2); MYCOUNT.early(3);
      const at = document.querySelectorAll(".pm-burst").length;
      MYCOUNT.onBeerAccepted({}, { total: 3 }); const after = document.querySelectorAll(".pm-burst").length;
      MYCOUNT.settle(); return { at, after, st: MYCOUNT._state() };
    });
    ok("I-104 early burst at the tap, the answer adds no 2nd burst", e1.at === 1 && e1.after === 1 && e1.st.want === 3, e1);
    await wait(page, 2000);
    const e2 = await page.evaluate(() => {
      MYCOUNT.set(3); MYCOUNT.early(4); const b = document.querySelectorAll(".pm-burst").length;
      MYCOUNT.settle();   // refused / outbox / error
      const m = document.querySelector("#pn-ikv2 .pn-ikv2-t");
      return { b, left: document.querySelectorAll(".pm-burst").length, n: m.textContent.trim(), st: MYCOUNT._state() };
    });
    ok("I-104 no answer → burst gone, count back", e2.b === 1 && e2.left === 0 && / · 3$/.test(e2.n) && e2.st.hold === false, e2);
    ok("I-104 FASTPOS loaded", await page.evaluate(() => !!(window.FASTPOS && FASTPOS.forTap)));
    await wait(page, 3200);
    ok("no page errors", errs.length === 0, errs);
    await ctx.close();

    // reduced motion: no bits, no fly
    ({ ctx, page, errs } = await open(browser, { reduced: true }));
    const r = await page.evaluate(() => { MYCOUNT.set(1); MYCOUNT.onBeerAccepted({}, { total: 2 }); return { host: !!document.querySelector(".pm-burst.pm-rm"), parts: document.querySelectorAll(".pm-p").length }; });
    ok("reduced motion: fade only, no bits", r.host && r.parts === 0, r);
    await ctx.close();

    // store build: B stays, D is off
    ({ ctx, page, errs } = await open(browser, { store: true }));
    const s = await page.evaluate(() => { MYCOUNT.set(2); const c = document.getElementById("pn-ikv2"), v = !!c && / · 2$/.test(c.textContent.trim()); MYCOUNT.onBeerAccepted({}, { total: 3 }); return { v, store: !!window.OLNU_STORE, burst: document.querySelectorAll(".pm-burst").length }; });
    ok("store: the count yes (in the chip, sweepE), burst no", s.store && s.v && s.burst === 0, s);
    await ctx.close();
  } catch (e) { fail++; console.log("FAIL crash", e.message); }
  await browser.close();
  console.log("mycount: " + pass + " pass, " + fail + " fail");
  process.exit(fail ? 1 : 0);
})();
