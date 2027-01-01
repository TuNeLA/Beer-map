const { PORT, WHEN, S, open, shot, noToast, wait, launch, iso } = require("./lib.js");
(async () => {
  const b = await launch();
  const home = { lat: 60.1452, lng: 15.1801, r: 300, at: Date.now() };
  {
    const { ctx, page, errs } = await open(b, { home });
    await noToast(page); await shot(page, "01-map-late");
    await page.evaluate(() => document.getElementById("pn-ikv2").click()); await wait(page, 1400); await noToast(page);
    await shot(page, "02-min-kvall");
    await page.evaluate(() => { const c = document.getElementById("sheet-close"); c.click(); }); await wait(page, 500);
    await page.evaluate(() => document.getElementById("btn-taxi").click()); await wait(page, 1200); await noToast(page);
    await shot(page, "03-ta-dig-hem");
    await page.evaluate(() => { const c = document.getElementById("sheet-close"); c.click(); }); await wait(page, 500);
    // the tap
    await page.evaluate(() => document.getElementById("pn-ikv2").click()); await wait(page, 1000);
    await page.evaluate(() => { const x = document.querySelector(".hm1-b") || document.querySelector('.pn-ikm-s[data-st="hemma"]'); x.click(); }); await wait(page, 900); await noToast(page);
    await shot(page, "04-after-the-tap-far");
    if (WHEN === "after") { await page.evaluate(() => { const y = document.querySelector("#pn-alarm .al-pri"); if (y) y.click(); }); await wait(page, 1600); await shot(page, "05-home-card"); }
    console.log("calls", S.calls.filter((c) => /mark_home|stop_beer|check_out|ikvall_set|push/.test(c.fn)).map((c) => c.fn + JSON.stringify(c.body)).join(" | "));
    console.log("errors", errs);
    await ctx.close();
  }
  await b.close();
})().catch((e) => { console.error("CRASH", e); process.exit(1); });
