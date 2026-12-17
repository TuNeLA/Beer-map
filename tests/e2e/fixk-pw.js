// lane fixK, 17 Dec (owner iPhone 13 Pro Max, Safari PWA): I-159 the beer menu (Sök > Öl tab, #bs-beer) moved sideways.
// Owner: "the whole list can be pushed left/right; it must scroll only up/down. The rows of beers (rails) must scroll left/right.
// Once a sideways swipe on a beer rail moved the whole list instead of the rail."
// Cause: each family rail (.bl-car) has margin 0 -16px (made for a 16 px gutter), but the Öl panel has a 12 px gutter. The rails
// stuck out 4 px on the right, so the panel (overflow-y:auto = overflow-x:auto too) could scroll 4 px sideways. A swipe at the
// end of a rail chained on to the panel (no overscroll-behavior-x on the rail), so the whole list moved.
// Each check FAILS on the old code and PASSES on the new code:
//  K1 the panel has no sideways overflow: scrollWidth <= clientWidth, overflow-x is hidden.
//  K2 the panel cannot be moved sideways: scrollLeft = 60 by script stays 0; a sideways swipe on a heading (Chromium: a real
//     touch drag; WebKit: scrollBy, no touch drag there) leaves scrollLeft 0.
//  K3 a sideways swipe on a rail moves the rail, not the panel; at the end of the rail, more swipes do not move the panel
//     (overscroll-behavior-x: contain on the rail).
//  K4 a mostly-vertical swipe that starts on a rail scrolls the list up/down (Chromium touch drag), the rail stays.
//  K5 every other sideways row inside a vertical list keeps the swipe too (overscroll-behavior-x: contain): chips, "På kran",
//     story, avatar tabs/colours, nights, bar photos, Meriter groups, event friends/chips, group members; .bf-scroll and
//     #sheet-body clip sideways.
// Mocked Supabase. Usage: node fixk-pw.js <port> [chromium|wk]   (wk = WebKit, the iPhone engine, iPhone 13 Pro Max UA, 428x926)
// env SHOTS=<dir>: a picture of the panel after a sideways swipe.
const pw = require("playwright");
const H = require("./ds-helpers.js");
const { wait } = H;
const ENG = ({ wk: "webkit", webkit: "webkit" })[process.argv[3]] || "chromium", SHOTS = process.env.SHOTS || "";
let fails = 0, passes = 0;
const ok = (m, c, x) => { if (c) passes++; else fails++; console.log((c ? "PASS " : "FAIL ") + "[" + ENG + "] " + m, c || x === undefined ? "" : JSON.stringify(x).slice(0, 600)); };
const shot = async (page, n) => { if (!SHOTS) return; require("fs").mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: SHOTS + "/" + ENG + "-" + n + ".png" }); };

async function open(browser) {
  const { ctx, page } = await H.ctxFor(browser, { width: 428, height: 926 }, { ua: "ios" });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.route(/rest\/v1\/rpc\/(beerlib_\w+)\b/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
  await H.boot(page);
  await page.evaluate(() => window.BARSEARCH.open("beer"));
  await page.waitForFunction(() => document.querySelectorAll("#bs-beer [data-bl-car]").length >= 2, null, { timeout: 15000 }).catch(() => {});
  await wait(page, 600);
  return { ctx, page, errs };
}
const geo = (page) => page.evaluate(() => {
  const b = document.getElementById("bs-beer"), cs = b ? getComputedStyle(b) : {};
  const rails = [...document.querySelectorAll("#bs-beer [data-bl-car]")];
  let anc = window.scrollX; for (let e = b && b.parentElement; e; e = e.parentElement) anc += e.scrollLeft;   // the sheet, body, html
  return b ? { anc, sw: b.scrollWidth, cw: b.clientWidth, sl: b.scrollLeft, st: b.scrollTop, sh: b.scrollHeight, ch: b.clientHeight, ox: cs.overflowX, oy: cs.overflowY,
    rails: rails.length, obx: rails.map((r) => getComputedStyle(r).overscrollBehaviorX), rsl: rails.map((r) => r.scrollLeft) } : null;
});
// a point inside an element (center or a fraction), in page CSS px
const at = (page, sel, fx, fy) => page.evaluate(({ sel, fx, fy }) => {
  const e = document.querySelector(sel); if (!e) return null; e.scrollIntoView({ block: "center", inline: "nearest" });
  const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width * fx), y: Math.round(r.top + r.height * fy) };
}, { sel, fx, fy });
// Chromium: a real finger drag (CDP touch events: the compositor scrolls, with scroll chaining and overscroll-behavior).
// (Input.synthesizeScrollGesture with "touch" does not scroll in headless Chromium: probe 17 Dec, rail stayed at 0.)
async function swipe(page, cdp, p, dx, dy) {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y }] });
  for (let i = 1; i <= 12; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: p.x + dx * i / 12, y: p.y + dy * i / 12 }] }); await wait(page, 16); }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await wait(page, 600);
}
// WebKit: Playwright has no touch drag and no wheel in mobile WebKit ("Mouse wheel is not supported in mobile WebKit").
// So: scrollBy on the scroller under the point (the rail, else the panel). It shows what can move; it does not chain.
async function nudge(page, p, dx, dy) {
  await page.evaluate(({ p, dx, dy }) => {
    const h = document.elementFromPoint(p.x, p.y), r = (h && h.closest("[data-bl-car]")) || document.getElementById("bs-beer");
    r.scrollBy({ left: dx, top: dy, behavior: "instant" });
  }, { p, dx, dy });
  await wait(page, 400);
}

(async () => {
  const browser = await pw[ENG].launch(ENG === "chromium" ? { executablePath: require("./env.js").CHROME, args: ["--ignore-certificate-errors"] } : {});
  let ctx, page, errs;
  const part = async (name, fn) => { try { await fn(); } catch (e) { fails++; console.log("FAIL [" + ENG + "] " + name + " exception", e && e.message); } await ctx.close().catch(() => {}); };
  const cdpOf = async (p) => ENG === "chromium" ? p.context().newCDPSession(p) : null;
  const move = async (cdp, p, dx, dy) => { if (cdp) await swipe(page, cdp, p, dx, dy); else await nudge(page, p, -dx, -dy); };

  await part("K1 K2 panel", async () => {
    ({ ctx, page, errs } = await open(browser));
    const g = await geo(page);
    ok("K0 the Öl tab is open with family rails", g && g.rails >= 2, g);
    ok("K1 the panel has no sideways overflow (scrollWidth <= clientWidth)", g && g.sw <= g.cw, g && { sw: g.sw, cw: g.cw });
    ok("K1 the panel is overflow-x hidden (only up/down)", g && (g.ox === "hidden" || g.ox === "clip"), g && g.ox);
    const s = await page.evaluate(() => { const b = document.getElementById("bs-beer"); b.scrollLeft = 60; const v = b.scrollLeft; b.scrollLeft = 0; return v; });
    ok("K2 the panel cannot be moved sideways by script (scrollLeft stays 0)", s === 0, s);
    const cdp = await cdpOf(page);
    const p = await at(page, "#bs-beer .bl-h", 0.5, 0.5);
    await move(cdp, p, -260, 0);
    const g2 = await geo(page);
    ok("K2 a sideways swipe on the list leaves it in place (scrollLeft 0)", g2 && g2.sl === 0, g2 && g2.sl);
    ok("K2 ... and nothing around it moves sideways (sheet, body, page)", g2 && g2.anc === 0, g2 && g2.anc);
    await shot(page, "after-side-swipe");
    ok("no page errors", errs.length === 0, errs);
  });

  await part("K3 rail", async () => {
    ({ ctx, page, errs } = await open(browser));
    const cdp = await cdpOf(page);
    const obx = (await geo(page)).obx;
    ok("K3 each rail keeps its sideways swipe (overscroll-behavior-x: contain)", obx.length >= 2 && obx.every((v) => v === "contain" || v === "none"), obx);
    const p = await at(page, "#bs-beer [data-bl-car]", 0.5, 0.5);
    await move(cdp, p, -220, 0);
    const g = await geo(page);
    ok("K3 a sideways swipe on a rail moves the rail", g.rsl[0] > 20, g.rsl);
    ok("K3 ... and not the list", g.sl === 0, g.sl);
    // to the end of the rail, then swipe on: the list must not take the swipe
    await page.evaluate(() => { const r = document.querySelector("#bs-beer [data-bl-car]"); r.style.scrollSnapType = "none"; r.scrollLeft = r.scrollWidth; });
    await wait(page, 200);
    const p2 = await at(page, "#bs-beer [data-bl-car]", 0.5, 0.5);
    for (let i = 0; i < 3; i++) await move(cdp, p2, -260, 0);
    const g2 = await geo(page);
    ok("K3 a swipe at the end of a rail does not move the list", g2.sl === 0, g2.sl);
    ok("K3 ... nor anything around it", g2.anc === 0, g2.anc);
  });

  if (ENG === "chromium") await part("K4 vertical on a rail", async () => {
    ({ ctx, page, errs } = await open(browser));
    const cdp = await cdpOf(page);
    await page.evaluate(() => { document.getElementById("bs-beer").scrollTop = 0; });
    const sel = "#bs-beer [data-bl-car]";
    const p = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; }, sel);
    const g0 = await geo(page);
    await swipe(page, cdp, p, -25, -300);   // mostly up (the finger goes up = the list scrolls down)
    const g = await geo(page);
    ok("K4 a mostly-vertical swipe on a rail scrolls the list up/down", g.st > g0.st + 100, { before: g0.st, after: g.st });
    ok("K4 ... and the list does not move sideways", g.sl === 0, g.sl);
  });

  await part("K5 other rows", async () => {
    ({ ctx, page, errs } = await open(browser));
    const r = await page.evaluate(() => {
      const out = {}, host = document.getElementById("bs-beer");
      const rows = ["bl-chips", "bl-car", "bl-tap-row", "af-story", "ave-tabs", "ave-subs", "ave-colrow", "avw-colrow", "avw-quick", "nl-nights",
        "bf-strip", "mer-groups", "evs-fr-row", "evs-chips", "pn-gp-mem-l"];
      for (const c of rows) { const e = document.createElement("div"); e.className = c; host.appendChild(e); out[c] = getComputedStyle(e).overscrollBehaviorX; e.remove(); }
      const f = document.createElement("div"); f.className = "bf-scroll"; document.body.appendChild(f); out["bf-scroll overflow-x"] = getComputedStyle(f).overflowX; f.remove();
      const sb = document.getElementById("sheet-body"); out["#sheet-body overflow-x"] = sb ? getComputedStyle(sb).overflowX : "none";
      return out;
    });
    const bad = Object.entries(r).filter(([k, v]) => / overflow-x$/.test(k) ? v !== "hidden" && v !== "clip" : v !== "contain");
    ok("K5 every sideways row inside a vertical list keeps its swipe, and those lists clip sideways", bad.length === 0, bad);
  });

  await browser.close();
  console.log("\n" + ENG + ": " + passes + " pass, " + fails + " fail");
  process.exit(fails ? 1 : 0);
})();
