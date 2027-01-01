// main-thread time for one picture of the show, CPU 4x slower: node perf.js <port> <label>
const { H, launchOpts } = require("./map3-lib.js"), { chromium } = require("playwright");
const PORT = process.argv[2]; const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const STYLE = { version: 8, name: "stub", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#3a3f6a" } }] };
async function one(LABEL, PRE) {
  const b = await chromium.launch(launchOpts()), { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { noSW: true });
  await ctx.addInitScript(() => { window.PN_DEV = true; });
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: "pk.mapstubmapstubmapstubmapstub.stub" }));
  await page.route(/^https:\/\/(api|events)\.mapbox\.com\//, (r) => /\/styles\/v1\//.test(r.request().url()) ? J(r, STYLE) : r.fulfill({ status: 204, body: "" }));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html"; try { const x = await fetch("http://127.0.0.1:" + PORT + (/^.(config\.js|bars\.json|places)/.test(p) ? "" : PRE) + p + u.search); await r.fulfill({ status: x.status, body: Buffer.from(await x.arrayBuffer()), headers: { "content-type": x.headers.get("content-type") || "text/html" } }); } catch (e) { r.abort().catch(() => {}); } });
  await page.goto("https://tunela.github.io/Beer-map/?light=0&date=2026-11-12T20:00", { waitUntil: "domcontentloaded", timeout: 170000 });
  await page.waitForFunction(() => window.GLBARS && GLBARS.on() && window.PNSkyFx && PNSky.ctx(), null, { timeout: 120000 }); await page.waitForTimeout(6000);
  const cdp = await ctx.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const r = await page.evaluate(async () => {
    const old = !PNSkyFx._fix, out = []; PNSky.stop(); const med = (a) => a.slice().sort((x, y) => x - y);
    for (const part of [["whole show", 0, 27], ["finale", old ? 23.5 : 17.8, old ? 30 : 23]]) {
      let sc; if (old) sc = PNSkyFx.fireworks(); else { sc = await PNSkyFx._fix(0, { id: "ny|51000001", show: "night", pal: "newyear", fig: ["2027"], txt: "2027" }); }
      PNSky.stop(); const ms = []; if (!old) { await new Promise((r) => setTimeout(r, 300)); sc.fix = 0; sc.draw(0, 1); await new Promise((r) => setTimeout(r, 300)); }
      for (let t = part[1]; t < part[2]; t += part[0] === "finale" ? 0.07 : 0.35) { const k = PNSky.ctx(); if (old) { k.g.setTransform(k.R, 0, 0, k.R, 0, 0); k.g.clearRect(0, 0, k.w, k.h); } else sc.fix = t; const t0 = performance.now(); sc.draw(t, 1); ms.push(performance.now() - t0); await new Promise((r) => requestAnimationFrame(r)); }
      const s = med(ms); out.push({ part: part[0], pictures: s.length, median: +s[s.length >> 1].toFixed(2), p95: +s[Math.floor(s.length * 0.95)].toFixed(2), max: +s[s.length - 1].toFixed(2) }); if (!old) PN.fwgl.end();
    }
    return { old, out, calls: old ? null : PN.fwgl.stats.calls };
  });
  console.log(LABEL + " " + JSON.stringify(r)); await b.close();
}
(async () => { for (const k of [1, 2]) { await one("new " + k, ""); await one("old " + k, "/_old"); } console.log("PASS timing written"); })().catch((e) => { console.error("FAIL", e.message); process.exit(1); });
