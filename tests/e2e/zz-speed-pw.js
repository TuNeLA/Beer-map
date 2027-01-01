// numbers only (not a test): start, idle and pan of one build on a quiet machine. usage: node zz-speed-pw.js <port>
const { chromium } = require("playwright"); const { H, TOKEN, launchOpts } = require("./map3-lib.js"); const fs = require("fs"), { execSync } = require("child_process");
const PORT = process.argv[2]; const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const kids = (p) => { let a = []; try { a = execSync("pgrep -P " + p, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim().split("\n").filter(Boolean); } catch (e) {} return a.reduce((r, x) => r.concat([x], kids(x)), []); };
const cpu = () => kids(process.pid).reduce((s, p) => { try { const f = fs.readFileSync("/proc/" + p + "/stat", "utf8"), c = f.slice(f.lastIndexOf(")") + 2).split(" "); return s + (+c[11]) + (+c[12]); } catch (e) { return s; } }, 0) * 10;   // ms of all browser processes
(async () => {
  if (!TOKEN) { console.log("SKIP"); process.exit(0); }
  for (const slow of [4, 4, 4, 1, 1]) {
    const b = await chromium.launch(launchOpts([])), nc = b.newContext.bind(b); b.newContext = (o) => nc({ ...o, serviceWorkers: "block" });
    const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { roofs: true });
    await ctx.addInitScript(() => { window.PN_DEV = true; try { localStorage.setItem("olnu.mapStyle", "mb-night"); } catch (e) {} window.__lt = [0, 0]; try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { window.__lt[0]++; window.__lt[1] += e.duration; })).observe({ type: "longtask", buffered: true }); } catch (e) {} });
    await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN }));
    await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html"; const res = await fetch("http://127.0.0.1:" + PORT + p + u.search); await r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } }); });
    const c = await ctx.newCDPSession(page); await c.send("Performance.enable", { timeDomain: "threadTicks" }); await c.send("Emulation.setCPUThrottlingRate", { rate: slow });
    const M = async () => { const m = {}; (await c.send("Performance.getMetrics")).metrics.forEach((x) => { m[x.name] = x.value; }); return m; }, f = (x) => Math.round(x * 1000);
    const T = Date.now(), W = (fn, ms) => page.waitForFunction(fn, null, { timeout: ms || 90000, polling: 50 }).then(() => Date.now() - T, () => -1);
    await page.goto("https://tunela.github.io/Beer-map/?date=2027-01-15T21:40&wx=clear", { waitUntil: "commit" });
    const tBtn = W(() => window.PN && PN.s && document.getElementById("btn-beer") && document.getElementById("btn-beer").getClientRects().length && !document.getElementById("pn-splash")), tLoad = W(() => window.PN && PN.s && PN.s.firstLoadDone === true), tBars = W(() => window.GLBARS && GLBARS.on());
    const [btn, load, bars] = await Promise.all([tBtn, tLoad, tBars]); const m1 = await M(), lt1 = await page.evaluate(() => window.__lt.slice());
    await page.evaluate(() => { __map.setView([60.1515, 15.1835], 15, { animate: false }); }); await page.waitForTimeout(15000); const m2 = await M(), lt2 = await page.evaluate(() => window.__lt.slice());
    await c.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    const idle = async (ms) => { await page.evaluate(() => { const g = BASEMAP.mapbox().getMapboxMap(); window.__rn = 0; if (!window.__rh) { window.__rh = 1; g.on("render", () => { window.__rn++; }); } }); const a = await M(), x = cpu(); await page.waitForTimeout(ms); const b2 = await M(), y = cpu(); return { renders_per_s: Math.round(10 * await page.evaluate(() => window.__rn) / (ms / 1000)) / 10, main_ms_per_s: Math.round(f(b2.TaskDuration - a.TaskDuration) / (ms / 1000)), all_ms_per_s: Math.round((y - x) / (ms / 1000)) }; };
    const i1 = await idle(20000);
    await page.evaluate(() => { const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(55); }); await page.waitForTimeout(6000); const i3d = await idle(12000);
    await page.evaluate(() => { const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(0); }); await page.waitForTimeout(3000);
    const a = await M(), x = cpu(), fr = await page.evaluate(async () => { let n = 0, go = true, worst = 0, last = performance.now(); const t = () => { const q = performance.now(); worst = Math.max(worst, q - last); last = q; n++; if (go) requestAnimationFrame(t); }; requestAnimationFrame(t); for (const p of [[60.1535, 15.1900], [60.1490, 15.1800], [60.1470, 15.1950], [60.1508, 15.1868]]) { __map.panTo(p, { animate: true, duration: 0.9 }); await new Promise((r) => setTimeout(r, 1100)); } go = false; return [Math.round(n / 4.4), Math.round(worst)]; }), b3 = await M();
    await c.send("HeapProfiler.collectGarbage"); const h = await M();
    console.log("NUM " + JSON.stringify({ slow, button: btn, people: load, bars, start_main: f(m1.TaskDuration), start_script: f(m1.ScriptDuration), long_start: lt1.map(Math.round), calm_main: f(m2.TaskDuration), long_calm: lt2.map(Math.round), idle2d: i1, idle3d: i3d, pan_fps: fr[0], pan_worst_ms: fr[1], pan_main: f(b3.TaskDuration - a.TaskDuration), pan_all: cpu() - x, heap_mb: Math.round(h.JSHeapUsedSize / 1e5) / 10, nodes: h.Nodes, listeners: h.JSEventListeners }));
    await b.close();
  }
  console.log("PASS numbers"); console.log("SUMMARY pass 1 fail 0"); process.exit(0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
