// what moves the camera after two fingers let go? usage: node pinch.js <docs dir>
process.env.MO_ROOT = require("path").join(__dirname, "../../docs");
const fs = require("fs"), path = require("path"), E2E = __dirname;
let src = fs.readFileSync(E2E + "/motion-pw.js", "utf8"); src = src.slice(0, src.indexOf("// one camera call; the page writes down")); src = src.replace('require("./map3-lib.js")', 'require("' + E2E + '/map3-lib.js")').replace('require("playwright")', 'require(require.resolve("playwright", { paths: ["' + E2E + '"] }))');
const M = new Function("require", "process", "__dirname", src + "\nreturn { open, launchOpts, chromium, PIT };")(require, process, E2E);
(async () => {
  const b = await M.chromium.launch(M.launchOpts()), o = await M.open(b, { z: 13.2 }), p = o.page, cdp = await o.ctx.newCDPSession(p), touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  await p.evaluate(() => { const g = gm(); window.__log = []; window.__t = performance.now(); const L = (s) => __log.push(Math.round(performance.now() - __t) + " " + s);
    ["easeTo", "flyTo", "jumpTo", "zoomTo", "setZoom", "panBy", "fitBounds", "stop"].forEach((k) => { const f = g[k]; g[k] = function (a) { L(k + " " + JSON.stringify(a && a.zoom != null ? { zoom: a.zoom, duration: a.duration } : a && typeof a === "object" ? Object.keys(a) : a) + " < " + (new Error().stack || "").split("\n").slice(2, 6).map((x) => (/([\w.-]+\.js)[^:]*:(\d+)/.exec(x) || []).slice(1, 3).join(":")).join(" < ")); return f.apply(this, arguments); }; });
    ["zoomstart", "zoomend", "movestart", "moveend"].forEach((k) => g.on(k, (e) => L(k + " z " + (g.getZoom() + 1).toFixed(3) + (e.originalEvent ? " by " + e.originalEvent.type : "")))); let last = ""; g.on("zoom", () => { const z = (g.getZoom() + 1).toFixed(3); if (z !== last) { last = z; L("z " + z); } });
    ["touchstart", "touchend", "click", "dblclick", "contextmenu"].forEach((k) => document.addEventListener(k, (e) => L("DOM " + k + " " + (e.target.className && e.target.className.toString().slice(0, 40)) + " touches " + (e.touches ? e.touches.length : "")), true)); });
  for (const at of [[195, 330], [150, 520]]) {
    const far = (d) => [[at[0], at[1]], [at[0], at[1] + d]];
    await p.evaluate((m) => { __log.push("=== " + m); }, "fingers apart at " + at);
    await touch("touchStart", [far(60)[0]]); await touch("touchStart", far(60)); for (let d = 80; d <= 260; d += 15) { await touch("touchMove", far(d)); await p.waitForTimeout(60); } await touch("touchEnd", []); await p.waitForTimeout(1200);
    await p.evaluate((m) => { __log.push("=== " + m); }, "fingers together");
    await touch("touchStart", [far(260)[0]]); await touch("touchStart", far(260)); for (let d = 245; d >= 60; d -= 15) { await touch("touchMove", far(d)); await p.waitForTimeout(60); } await touch("touchEnd", []); await p.waitForTimeout(1500);
    await p.evaluate(() => { __map.setView([60.14997, 15.18679], 13.2, { animate: false }); }); await p.waitForTimeout(900);
  }
  console.log((await p.evaluate(() => __log)).join("\n"));
  // the bar card, frame by frame: which boxes with the sign are on the screen?
  const fr = await p.evaluate(() => new Promise((res) => { const out = []; __map.closePopup(); __map.setView([60.15205, 15.18059], 15, { animate: false }); setTimeout(() => { let n = 0; const see = (t) => { const a = []; document.querySelectorAll(".bs, .bs-head, .pn-bs-ghost, .leaflet-popup, #sheet .bs").forEach((e) => { const r = e.getBoundingClientRect(); if (r.width < 5) return; let q = e, chain = []; while (q && q !== document.body && chain.length < 5) { chain.push(q.tagName.toLowerCase() + (q.id ? "#" + q.id : "") + "." + (q.className.baseVal === undefined ? q.className : "").toString().trim().split(/\s+/).join(".")); q = q.parentNode; } const c = getComputedStyle(e); a.push([Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height), "z" + c.zIndex, c.position, "op" + c.opacity, "tr" + c.translate, chain[0].slice(0, 80), "< " + (chain[1] || "").slice(0, 70)]); }); out.push({ t, a }); };
    PN.openBarById("n3472634175", 0); see("same task"); const t0 = performance.now(); (function f() { see(Math.round(performance.now() - t0)); if (++n < 8) requestAnimationFrame(f); else res(out); })(); }, 1500); }));
  fr.forEach((x) => { console.log("@" + x.t); x.a.forEach((y) => console.log("   " + JSON.stringify(y))); }); await p.screenshot({ path: require("./env.js").OUT + "ui1-shots/probe-end.png" }); console.log("PASS probe"); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
