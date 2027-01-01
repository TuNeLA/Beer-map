// throw-away (never in the lane): the profile card with the rank bar, long words, 390 / 360 / 320 px, style versions side by side
const H = require("./d2-helpers.js"), { chromium } = require("playwright"), fs = require("fs"), path = require("path"), { OUT, CHROME } = require("./env.js"), { wait, settle } = H;
const DIR = path.join(OUT, "ui1-shots"); fs.mkdirSync(DIR, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const ANTON = { v: 2, sk: 11, fs: 2, ey: 0, br: 6, mt: 0, hr: 4, hc: 11, fh: 2, gl: 3, up: 1, uc: 0, bg: 6, ns: 4 };
const ago = (m) => new Date(Date.now() - m * 60e3).toISOString();
const RPC = (mer, none) => ({ my_avatar: () => ({ v: 1, spec: none ? null : ANTON, seed: "5e3a91c0", facts: { r: 8, mer, m: ["m1", "krogrunda"], gf: true } }), my_meriter: () => ({ v: 1, meriter: mer, tonight: 6, rank: "Löjtnant Lager" }),
  my_stats: () => ({ total: 43, week: 6, title: "Löjtnant Lager", meriter: mer }), my_wrapped: (b) => ({ v: 1, kind: b.p_kind || "year", nights: 31, beers: 96, others: 11, bars: 9, fav_bar_id: "n3472634175", fav_bar_name: "Pitchers", fav_bar_nights: 12 }),
  my_passport: () => ({ v: 1, nights_n: 31, towns: [{ town: "Ludvika", nights: 22 }], bars: [1, 2, 3, 4, 5, 6].map((i) => ({ id: "b" + i, name: "Bar " + i, town: "Ludvika", nights: i })) }) });
const V = { A: "", B: ".pf-hero:has(.fig-w):has(.pf-bar)>.pf-rank{grid-column:1/-1 !important;grid-row:auto !important}", D: ".pf-hero .fig-w~.pf-who{padding-top:0 !important}", E: ".pf-hero .fig-w~.pf-who{padding-top:8px !important}#sheet-body .pf-hero:has(.fig-w)>.pf-rank{gap:6px !important}" };
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, args: ["--lang=sv-SE"] });
  for (const [w, mer, vs, name, none] of [[390, 103, "ABDE", "Anton"], [390, 212, "ADE", "Maximiliana von Överberg"], [360, 212, "ADE", "Maximiliana von Överberg"], [360, 103, "ADE", "Anton"], [320, 212, "DE", "Anton"], [390, 103, "DE", "Anton", 1], [390, 2700, "DE", "Anton"]]) {
    const { ctx, page } = await H.ctxFor(b, { width: w, height: 844 }, {}); const R = RPC(mer, none);
    await ctx.route(/supabase\.(co|in)\//, (r) => J(r, []));
    await page.route(/rest\/v1\/rpc\/(\w+)/, (r) => { const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let body = {}; try { body = JSON.parse(r.request().postData() || "{}"); } catch (e) {} return R[fn] ? J(r, R[fn](body)) : r.fallback(); });
    await ctx.addInitScript((n) => { try { localStorage.setItem("olnu.figHi", "1"); localStorage.setItem("olnu.name", n); } catch (e) {} }, name);
    await H.boot(page); await page.addStyleTag({ content: "#toasts,.dl-cap{display:none !important}" });
    await page.evaluate(() => window.PN.showSettings("p")); await page.waitForSelector("#sheet-body .pf-hero", { timeout: 9000 }).catch(() => {}); await wait(page, 1800);
    for (const v of vs) {
      await page.evaluate((css) => { let s = document.getElementById("x-v"); if (!s) { s = document.createElement("style"); s.id = "x-v"; document.head.appendChild(s); } s.textContent = css; }, V[v]); await wait(page, 250);
      const c = await page.evaluate(() => { const r = document.querySelector(".pf-hero").getBoundingClientRect(); return { x: Math.max(0, r.left - 8), y: r.top - 6, width: Math.min(innerWidth, r.width + 16), height: Math.min(innerHeight - r.top, 420) }; });
      await page.screenshot({ path: path.join(DIR, ["wide", w, mer, none ? "none" : "me", v].join("-") + ".png"), clip: c });
      console.log("PASS", w, mer, v, JSON.stringify(await page.evaluate(() => { const q = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; }; return { hero: q(".pf-hero"), plate: q(".pf-hero .fig"), who: q(".pf-who"), rank: q(".pf-rank"), grid: q(".pf-grid") }; })));
    }
    await ctx.close();
  }
  await b.close(); console.log("figwide: done");
})();
