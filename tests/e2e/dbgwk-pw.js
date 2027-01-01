// throw-away: how often, and why, does a message stand on a card over the dock in WebKit? node dbgwk-pw.js <port> webkit <boots>
const pw = require("playwright"), E = require("./env.js"), H = require("./ds-helpers.js"); const { wait } = H, ENG = process.argv[3] || "webkit", N = +(process.argv[4] || 8);
let pass = 0, fail = 0;
(async () => {
  const browser = await (ENG === "chromium" ? pw.chromium.launch({ executablePath: E.CHROME }) : pw[ENG].launch());
  for (let i = 0; i < N; i++) {
    const { ctx, page } = await H.ctxFor(browser, { width: 390, height: 844 }); const errs = []; page.on("pageerror", (e) => errs.push(String(e.message).slice(0, 200))); await H.boot(page);
    await page.evaluate(() => { document.querySelectorAll("#toasts .toast, .dl-cap, #pnlog-note").forEach((t) => t.remove()); });
    const dock = await page.evaluate(() => Math.min(document.getElementById("btn-beer").getBoundingClientRect().top, document.querySelector(".side-btn").getBoundingClientRect().top));
    await page.evaluate(() => { const box = document.getElementById("toasts"), R = document.documentElement, t0 = performance.now(); window.__s = []; let last = "";
      const snap = () => { const t = box.firstElementChild, r = t && t.getBoundingClientRect(), d = document.getElementById("msg-t"); let on = "";
        if (r && d) { const q = d.getBoundingClientRect(); on = q.top < r.bottom && q.bottom > r.top ? "ON" : "free"; }
        const k = [t ? Math.round(r.top) : "-", t ? Math.round(r.height) : "", on, [...R.classList].filter((c) => /^msg/.test(c)).join("+"), [...box.classList].filter((c) => /^msg/.test(c)).join("+"), window.SMOOTH && SMOOTH.closing() ? "closing" : "", PN.msgs.win(), box.getAnimations ? box.getAnimations().length : ""].join("|");
        if (k !== last) { last = k; window.__s.push(Math.round(performance.now() - t0) + " " + k); } };
      let dirty = false; new MutationObserver(() => { dirty = true; }).observe(box, { childList: true });   // the messages changed after the frame: that state was not painted yet
      const loop = () => { requestAnimationFrame(() => { dirty = false; setTimeout(() => { if (!dirty) snap(); loop(); }, 0); }); }; loop(); });   // only what was painted
    for (let j = 0; j < 4; j++) {
      const say = () => page.evaluate(() => { document.querySelectorAll("#toasts .toast").forEach((t) => t.remove()); PN.toast("Ida: Är ni kvar på Pitchers?", { urgent: true, ms: 9000, id: "dm-1", action: { label: "Svara", fn() {} } }); });
      await page.evaluate(() => { window.__s.push("-- plain"); }); await say(); await wait(page, 1100);
      if (j % 2) { await page.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((t) => t.remove())); await wait(page, 500); }   // odd rounds: no old message. Even rounds: the old one slides away, then the new one comes
      await page.evaluate((h) => { window.__s.push("-- card"); const d = document.createElement("div"); d.id = "msg-t"; d.style.cssText = "position:fixed;left:12px;right:12px;bottom:" + (h + 4) + "px;height:90px;z-index:1003;background:#123"; d.innerHTML = '<button style="width:100%;height:90px">Ja</button>'; document.body.appendChild(d); }, 844 - dock);
      await wait(page, j % 2 ? 300 : 0); await page.evaluate(() => { document.querySelectorAll("#toasts .toast").forEach((t) => t.remove()); window.__s.push("-- say"); PN.toast("Ida: Är ni kvar på Pitchers?", { urgent: true, ms: 9000, id: "dm-1", action: { label: "Svara", fn() {} } }); }); await page.waitForFunction(() => !!document.querySelector("#toasts .toast"), null, { timeout: 9000, polling: 100 }); await wait(page, 1100);
      const r = await page.evaluate(() => { const t = document.querySelector("#toasts .toast").getBoundingClientRect(), q = document.getElementById("msg-t").getBoundingClientRect(), s = window.__s; window.__s = []; document.getElementById("msg-t").remove(); const say = s.slice(s.lastIndexOf("-- say")); return { bad: (q.top < t.bottom && q.bottom > t.top) || say.some((x) => /\|ON\|/.test(x)), top: Math.round(t.top), card: Math.round(q.top), s }; });
      if (r.bad) fail++; else pass++; console.log((r.bad ? "FAIL" : "PASS") + " boot " + i + " round " + j + " top " + r.top + " card " + r.card + (r.bad || j === 0 && i === 0 ? "\n      " + r.s.join("\n      ") : "")); if (errs.length) console.log("ERRS " + JSON.stringify(errs.splice(0)));
    }
    await ctx.close();
  }
  console.log("dbgwk: " + pass + " pass, " + fail + " fail"); await browser.close(); process.exit(fail ? 1 : 0);
})();
