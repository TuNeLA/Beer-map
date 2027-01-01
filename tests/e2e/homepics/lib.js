// Pictures for lane home. Runs on the old and on the new code: node shoot-x.js <port> <before|after>
const T = "2026-11-21T00:32:00Z";   // Saturday 01:32 in Ludvika
if (process.env.PN_TEST_NOW !== T) {
  const r = require("child_process").spawnSync(process.execPath, process.argv.slice(1), { env: Object.assign({}, process.env, { PN_TEST_NOW: T }), stdio: "inherit" }); process.exit(r.status == null ? 1 : r.status);
}
const E2E = process.env.HOME_E2E || "/home/claude/lanes/home/tests/e2e/";
process.env.TEST_OUT = process.env.TEST_OUT || "/tmp/home-out/";
const H = require(E2E + "ds-helpers.js"); const { chromium } = require(process.env.HOME_E2E ? "playwright" : "/home/claude/lanes/home/node_modules/playwright");
const PORT = process.argv[2], WHEN = process.argv[3] || "after", DIR = process.env.HOME_SHOTS || "/home/claude/shots/home/";
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const G = "11111111-2222-3333-4444-555555555555", G2 = "22222222-2222-3333-4444-555555555555";
const iso = (m) => new Date(Date.now() - m * 60e3).toISOString();
const S = { calls: [], rpc: {}, fn: {}, msgs: [] };
async function open(b, o = {}) {
  const { ctx, page } = await H.ctxFor(b, o.vp || { width: 390, height: 844 }, o);
  if (o.geo === null) await ctx.clearPermissions(); else if (o.geo) await ctx.setGeolocation(o.geo);
  if (o.noGeo) await ctx.addInitScript(() => { navigator.geolocation.getCurrentPosition = (a, e) => setTimeout(() => e && e({ code: 2, message: "x" }), 30); navigator.geolocation.watchPosition = (a, e) => { setTimeout(() => e && e({ code: 2 }), 30); return 1; }; });
  if (o.home) await ctx.addInitScript((h) => { try { localStorage.setItem("olnu.home", JSON.stringify(h)); } catch (e) {} }, o.home);
  if (o.init) await ctx.addInitScript(o.init);
  await page.route(/rest\/v1\/rpc\/(\w+)/, (r) => {
    if (S.off) return r.abort("internetdisconnected");
    const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let body = {}; try { body = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    if (fn === "rpc_bundle2") return r.fallback();
    S.calls.push({ fn, body });
    const f = (o.rpc && o.rpc[fn]) || S.rpc[fn]; if (f === undefined) return r.fallback();
    return J(r, typeof f === "function" ? f(body) : f);
  });
  await page.route(/functions\/v1\/notify-group/, (r) => { if (S.off) return r.abort("internetdisconnected"); let body = {}; try { body = JSON.parse(r.request().postData() || "{}"); } catch (e) {} S.calls.push({ fn: "push", body }); return J(r, o.push ? o.push(body) : { sent: 4, failed: 0, status: 4 }); });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await H.boot(page);
  return { ctx, page, errs };
}
const shot = (p, n) => p.screenshot({ path: DIR + n + "-" + WHEN + ".png" }).then(() => console.log("shot", n + "-" + WHEN));
const noToast = (p) => p.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((t) => t.remove()));
module.exports = { H, chromium, PORT, WHEN, S, open, shot, noToast, J, G, G2, iso, wait: H.wait, launch: () => chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || (process.env.HOME_E2E ? undefined : "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome"), args: ["--no-sandbox", "--disable-dev-shm-usage"] }) };
