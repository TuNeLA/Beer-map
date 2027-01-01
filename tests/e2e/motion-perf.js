// motion-perf.js — numbers for lane motion (1 Jan 2027). Not a test. usage: node motion-perf.js <out.json> old:<docs dir> new:<docs dir> [rounds]
// CPU slowed 4x. Old and new take turns (old, new, old, new ...) so that a busy machine hurts both the same.
process.argv.splice(2, 0, "/tmp/mo-perf");
const E2E = process.env.E2E || "/home/claude/lanes/motion/tests/e2e", fs = require("fs"), path = require("path");
let src = fs.readFileSync(path.join(__dirname, "motion-film.js"), "utf8"); src = src.slice(0, src.indexOf("const SCENES = {"));   // open(), view() and the scene of the film
const OUTJ = process.argv[3], ROUNDS = +(process.argv[6] || 5); process.argv = [process.argv[0], process.argv[1], "/tmp/mo-perf", process.argv[4], process.argv[5]];
const M = new Function("require", "process", "__dirname", src + "\nreturn { open, view, launchOpts, chromium, ROOTS, PIT, GREK, H, J, P, ago };")(require, process, __dirname);
const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; }, pc = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
const many = () => { const a = []; for (let i = 0; i < 30; i++) { const r = 0.0016 + 0.00062 * i, w = i * 2.39996; a.push(M.P([M.PIT[0] + r * Math.cos(w), M.PIT[1] + 2 * r * Math.sin(w)], { f: i % 3 ? null : "Ida" + i })); } return a; };
const JOBS = {
  "open a bar card": { view: [M.GREK, 15], run: () => PN.openBarById("n3472634175", 0), ms: 900, after: () => __map.closePopup() },
  "fly 2 km": { view: [M.PIT, 15], run: (p) => PN.flyTo(p[0] + 0.018, p[1], 16, null), ms: 1600 },
  "zoom 2 steps, 30 pins": { view: [M.PIT, 14], run: () => gm().easeTo({ zoom: gm().getZoom() + 2, duration: 1000 }), ms: 1500, many: 1 },
  // the same two steps with two fingers (real touch events from the page, one move per frame): the new code makes new groups on the way
  "two fingers zoom 2 steps, 30 pins": { view: [M.PIT, 14], run: () => { const cv = document.querySelector(".mapboxgl-canvas"), T = (id, x, y) => new Touch({ identifier: id, target: cv, clientX: x, clientY: y }), at = (d) => [T(1, 195 - d / 2, 420 - d / 3), T(2, 195 + d / 2, 420 + d / 3)];
    const ev = (n, l, c) => cv.dispatchEvent(new TouchEvent(n, { bubbles: true, cancelable: true, touches: l, targetTouches: l, changedTouches: c || l })), t0 = performance.now(); ev("touchstart", at(70));
    (function f() { const k = Math.min(1, (performance.now() - t0) / 1000), l = at(70 * Math.pow(4, k)); ev("touchmove", l); if (k < 1) requestAnimationFrame(f); else ev("touchend", [], l); })(); }, ms: 1700, many: 1 },
};
(async () => {
  const b = await M.chromium.launch(M.launchOpts()), pages = [], res = {};
  for (const [label, root] of M.ROOTS) { const o = await M.open(b, root, { flat: 1 }); await o.page.route(/rest\/v1\/rpc\/live_beers/, (r) => M.J(r, many())); await o.page.evaluate(() => PN.refresh && PN.refresh()); await o.page.waitForTimeout(2500);
    const cdp = await o.ctx.newCDPSession(o.page); await cdp.send("Performance.enable", { timeDomain: "threadTicks" }); pages.push({ label, ...o, cdp }); }
  const met = async (c) => Object.fromEntries((await c.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  for (let k = 0; k < ROUNDS; k++) for (const p of pages) { await p.page.bringToFront();
    for (const [name, j] of Object.entries(JOBS)) {
      await M.view(p.page, ...j.view); await p.cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 }); const m0 = await met(p.cdp);
      const fr = await p.page.evaluate(([fn, ms, a]) => new Promise((done) => { const d = []; let last = performance.now(), t0 = last, end = 0; (0, eval)("(" + fn + ")")(a);
        (function f(t) { const n = performance.now(); d.push(n - last); last = n; if (gm().isMoving()) end = n - t0; if (n - t0 < ms) requestAnimationFrame(f); else done({ d: d.slice(1), end }); })(); }), [j.run.toString(), j.ms, M.PIT]);
      const m1 = await met(p.cdp); await p.cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 }); if (j.after) await p.page.evaluate("(" + j.after.toString() + ")()");
      const r = ((res[name] = res[name] || {})[p.label] = res[name][p.label] || { f: [], worst: [], n: [], cpu: [], style: [], script: [], end: [] });
      r.f.push(...fr.d); r.worst.push(Math.max(...fr.d)); r.n.push(fr.d.length); r.end.push(fr.end); r.cpu.push((m1.TaskDuration - m0.TaskDuration) * 1000); r.style.push((m1.RecalcStyleDuration + m1.LayoutDuration - m0.RecalcStyleDuration - m0.LayoutDuration) * 1000); r.script.push((m1.ScriptDuration - m0.ScriptDuration) * 1000);
    } }
  const out = {}; for (const [n, v] of Object.entries(res)) { out[n] = {}; for (const [l, r] of Object.entries(v)) out[n][l] = { "median frame ms": +med(r.f).toFixed(1), "95 % of frames under ms": +pc(r.f, 0.95).toFixed(1), "worst frame ms (median of rounds)": +med(r.worst).toFixed(1), "map moves ms": Math.round(med(r.end)), "main thread CPU ms": Math.round(med(r.cpu)), "style + layout ms": +med(r.style).toFixed(1), "script ms": Math.round(med(r.script)) }; }
  console.log("PERF " + JSON.stringify(out, null, 1)); if (OUTJ) fs.writeFileSync(OUTJ, JSON.stringify(out, null, 1)); await b.close();
})().catch((e) => { console.error("perf crash", e); process.exit(1); });
