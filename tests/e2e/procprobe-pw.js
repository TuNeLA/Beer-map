// Probe (agent process, 2 Jan 2027, throw-away): how long does one start of the app take in a test, before the fixed sleep of boot()?
const { ctxFor } = require("./ds-helpers.js"), { CHROME } = require("./env.js"), pw = require("playwright"), os = require("os");
(async () => {
  const t00 = performance.now(), b = await pw.chromium.launch({ executablePath: CHROME }); console.log("browser start ms", Math.round(performance.now() - t00), "CPUs", os.cpus().length, os.cpus()[0].model, "load", os.loadavg()[0].toFixed(1));
  const L = [], R = [];
  for (let i = 0; i < 6; i++) {
    const { ctx, page } = await ctxFor(b, { width: 390, height: 844 }), t0 = performance.now(); await page.goto("http://127.0.0.1:" + (process.argv[2] || 8871) + "/index.html"); const l = performance.now() - t0;
    await page.waitForFunction(() => window.__map && window.PN && window.PN.s && window.PN.s.firstLoadDone === true, null, { timeout: 60000, polling: 50 }); const r = performance.now() - t0; L.push(l); R.push(r); await ctx.close();
  }
  const m = (a) => Math.round([...a].sort((x, y) => x - y)[a.length >> 1]); console.log("each start, ms: load", L.map(Math.round).join(" "), "| ready", R.map(Math.round).join(" ")); console.log("PASS probe: middle load " + m(L) + " ms, app ready " + m(R) + " ms"); await b.close();
})().catch((e) => { console.log("FAIL probe " + String(e).slice(0, 300)); process.exit(1); });
