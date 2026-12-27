// r-ci-pw.js — I-167 R-64: one owner of the Back button (docs/js/sheetnav.js), in a real browser with a slow phone (4x CPU).
// A: 50 times close + open with 80 ms between · B: 30 ms and 0 ms · C: ✕ right after an open never leaves the app
// D: panels (search, bar face menu stand-in, Hem nu?, Spel) take Back in the order they opened, over a sheet too.
// Mocked Supabase. Usage: node r-ci-pw.js <port>
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const { chromium } = require("playwright");
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 400)); };
const st = (page) => page.evaluate(() => ({ open: !document.getElementById("sheet").hidden, title: document.getElementById("sheet-title").textContent,
  depth: SHEETNAV.depth(), nav: SHEETNAV._nav ? SHEETNAV._nav() : null, at: history.state && history.state.olnuNav || 0, len: history.length, here: location.pathname, bs: document.body.classList.contains("bs-on") }));
const back = async (page) => { await page.evaluate(() => history.back()); await wait(page, 700); };

(async () => {
  const browser = await chromium.launch({ executablePath: require("./env.js").CHROME });
  const { ctx, page } = await ctxFor(browser, { width: 390, height: 844 }, {});
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  let gone = 0; page.on("framenavigated", (f) => { if (f === page.mainFrame() && !/^http:\/\/127/.test(f.url())) gone++; });
  try {
    await boot(page); await wait(page, 500);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    // the calm hold and the lazy styles are not the subject: opts.now opens at once
    await page.evaluate(() => {
      window.__a = (b) => { b.appendChild(document.createElement("p")).textContent = "A"; };
      window.__loop = async (n, gap) => { const z = (ms) => new Promise((r) => setTimeout(r, ms));
        for (let i = 0; i < n; i++) { PN.closeSheet(); if (gap) await z(gap); PN.openSheet("Prov A", window.__a, { now: true }); await z(gap ? 40 : 0); } };
    });
    const len0 = await page.evaluate(() => history.length);
    for (const [n, gap] of [[50, 80], [25, 30], [25, 0]]) {
      await page.evaluate(() => PN.openSheet("Prov A", window.__a, { now: true })); await wait(page, 300);
      await page.evaluate(([n, gap]) => window.__loop(n, gap), [n, gap]); await wait(page, 900);
      let s = await st(page);
      ok(`${n} x close + open, ${gap} ms: the sheet is open on step 1`, s.open && s.at === 1 && s.len <= len0 + 1, s);
      await back(page); s = await st(page);
      ok(`${n} x ${gap} ms: one Back closes the sheet and stays in the app`, !s.open && s.at === 0 && s.here === "/" && !gone, s);
      if (s.open) { await page.evaluate(() => PN.closeSheet()); await wait(page, 500); }
    }
    await page.evaluate(async () => { const z = (ms) => new Promise((r) => setTimeout(r, ms));
      for (const g of [60, 5, 80, 30, 0, 100, 20, 60]) { PN.openSheet("Prov A", window.__a, { now: true }); await z(g); PN.closeSheet(); await z(g); } });
    await wait(page, 900); let s = await st(page);
    ok("✕ right after an open, 8 times: still in the app, nothing left over", s.here === "/" && !s.open && s.at === 0 && !gone, s);

    // D: a panel over a sheet, then the sheet
    if (await page.evaluate(() => !!SHEETNAV.layer)) {
      await page.evaluate(() => { PN.openSheet("Prov A", window.__a, { now: true }); window.__l = 0; window.__stay = true; SHEETNAV.layer(() => { window.__l++; return window.__stay; }, "prov"); });
      await back(page); await back(page); s = await st(page);
      ok("a game that asks 'Lämna?' stays, and Back asks again", (await page.evaluate(() => window.__l)) === 2 && s.open && s.at === 2, s);
      await page.evaluate(() => { window.__stay = false; }); await back(page); s = await st(page); ok("then Back closes the panel, the sheet stays", s.open && s.at === 1, s);
      await back(page); s = await st(page); ok("then Back closes the sheet", !s.open && s.at === 0, s);
      // the real search panel: open from the map, Back closes it; sheet → search in one tap leaves one step
      await page.evaluate(() => BARSEARCH.open("bars")); await wait(page, 500); s = await st(page); ok("search: open, one step", s.bs && s.at === 1, s);
      await back(page); s = await st(page); ok("search: Back closes it", !s.bs && s.at === 0, s);
      await page.evaluate(() => { PN.openSheet("Prov A", window.__a, { now: true }); }); await wait(page, 300);
      await page.evaluate(() => BARSEARCH.open("bars")); await wait(page, 800); s = await st(page); ok("sheet → search: the sheet is gone, the panel has one step", s.bs && !s.open && s.at === 1, s);
      await back(page); s = await st(page); ok("… and one Back is back on the map", !s.bs && !s.open && s.at === 0 && s.here === "/", s);
    } else ok("SHEETNAV.layer exists", false);
    ok("no page errors", !errs.length, errs);
  } catch (e) { ok("the test ran to its end", false, String(e && e.stack || e)); }
  await browser.close();
  console.log(`\nr-ci: ${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0);
})();
