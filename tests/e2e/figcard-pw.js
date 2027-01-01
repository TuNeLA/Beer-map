// throw-away (never in the lane): lane figure + lane card together: the friend card, "Visa hela profilen", a friend that is not out
const C = require("./card-pw.js"), pw = require("playwright"), path = require("path"), fs = require("fs"), { OUT } = require("./env.js"), { launchOpts } = require("./map3-lib.js");
const DIR = path.join(OUT, "ui1-shots"); fs.mkdirSync(DIR, { recursive: true }); const { wait } = C;
const ok = (m, c, x) => console.log((c ? "PASS " : "FAIL ") + m + (c || x === undefined ? "" : " " + JSON.stringify(x).slice(0, 500)));
const tap = (page, s) => page.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, s);
const look = (page) => page.evaluate(() => ({ figs: document.querySelectorAll("#sheet .fig-f svg").length, page: !!document.querySelector("#sheet .fig-page"), faces: [...document.querySelectorAll("#sheet .pc-page .av")].filter((e) => e.getClientRects().length && e.getBoundingClientRect().width > 50).length, full: !!document.querySelector(".pc-full:not([hidden])"), h: [...document.querySelectorAll("#sheet .fig-page")].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }) }));
(async () => {
  const b = await pw.chromium.launch(launchOpts());
  const { ctx, page, errs, S: ST } = await C.open(b); page.__people = ST.people; const shot = (n) => page.screenshot({ path: path.join(DIR, n + ".png") });
  await C.openFriend(page, 101); await wait(page, 900); await shot("m1-card-small"); ok("small card", true); console.log("SMALL", JSON.stringify(await look(page)));
  await tap(page, ".fc-more"); await wait(page, 1300); await shot("m2-card-full"); const f = await look(page); ok("the whole person in the whole profile", f.page && f.full && f.figs === 1, f); console.log("FULL", JSON.stringify(f));
  await tap(page, ".fig-page"); await wait(page, 620); await shot("m3-card-full-wave");
  await page.evaluate(() => { const s = document.getElementById("sheet-body"); s.scrollTop = 9999; }); await wait(page, 400); await shot("m4-card-full-end"); await C.close(page);
  await page.evaluate(() => PROFCARD.open({ key: "ik-nisse", name: "Ida" })); await wait(page, 1500); await shot("m5-not-out"); console.log("NOTOUT", JSON.stringify(await look(page))); await C.close(page);
  await page.evaluate(() => PROFCARD.open({ key: "ik-robban", name: "Robban" })); await wait(page, 1500); await shot("m6-robban");
  await C.close(page);
  // friends who are not out: away (no answer) and home; with my new style and without it
  const S = C.SPEC; for (const [n, spec, k] of [["Berit", S.Ida, "away"], ["Nisse", S.Robban, "home"]]) {
    page.__people[n] = { a: Object.assign({}, spec, { hi: 0 }), md: ["m10", "stammis"] };
    await page.evaluate((n) => PROFCARD.open({ key: "ik-" + n.toLowerCase(), name: n }), n); await wait(page, 1700); await shot("m7-" + k); const q = await look(page);
    console.log(k.toUpperCase(), await page.evaluate(() => document.querySelector(".pc-page").getAttribute("data-fc") + " " + document.querySelector(".pc-page").className), JSON.stringify(q)); ok(k + ": one picture of the person", q.figs === 1 && q.page && !(await page.evaluate(() => { const e = document.querySelector(".fc-her"); return !!(e && e.getClientRects().length); })), q);
    await page.evaluate(() => document.querySelector(".pc-page").classList.remove("has-fig")); await wait(page, 300); await shot("m8-" + k + "-old"); await C.close(page);
  }
  ok("no error in the page", errs.length === 0, errs); await ctx.close(); await b.close();
})().catch((e) => { ok("runs", false, String(e && e.stack)); process.exit(1); });
