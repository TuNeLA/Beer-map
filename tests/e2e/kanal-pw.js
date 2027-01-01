// kanal-pw.js — I-168 (owner 26 Dec 2026: "make sure that people that have beta on, it remains on even after update").
// Real service workers, mocked Supabase. Stable app, beta build and a beta that never starts, each on its own local port.
//   K1 beta on = beta code · K2 a new version of BOTH builds: still beta · K3 a beta that does not start: the normal app + a toast,
//   but the choice stays (rest) · K4 the pause is over: beta again · K5 a phone where the OLD safety net turned it off: on again ·
//   K6 the phone lost the record: on again from the next start · K7 turned off by the user: stays off.
// Old code: K3, K4, K5, K6 FAIL.   usage: node kanal-pw.js [port: not used]   KANAL_DOCS=<dir> tests another docs/ folder.
const H = require("./ds-helpers.js");
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { execFileSync } = require("child_process");
const REPO = path.join(__dirname, "..", ".."), DOCS = path.resolve(process.env.KANAL_DOCS || path.join(REPO, "docs"));
let pass = 0, fail = 0;
const ok = (m, c, x) => { console.log((c ? "PASS " : "FAIL ") + m + (c || x === undefined ? "" : " " + JSON.stringify(x).slice(0, 600))); c ? pass++ : fail++; };
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "pn-kanal-"));
const CFG = fs.readFileSync(path.join(DOCS, "config.js"), "utf8").replace(/wcdskpcevbhouvbytkhv/g, "vdtmzsxajpvzwwbhnfmr");
function build(tag, beta) {
  const dir = path.join(TMP, tag); fs.cpSync(DOCS, dir, { recursive: true }); fs.writeFileSync(path.join(dir, "config.js"), CFG);
  const ix = path.join(dir, "index.html"); let h = fs.readFileSync(ix, "utf8").replace("<head>", '<head>\n<meta name="pn-build" content="' + tag + '">');
  if (beta) h = h.replace(/<body([^>]*)>/, '<body$1>\n<div id="olnu-beta" hidden>BETA ' + tag + "</div>");
  if (tag === "broken") h = h.replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/g, "");
  fs.writeFileSync(ix, h); fs.appendFileSync(path.join(dir, "js", "pn.js"), "\n// build " + tag + "\n");
  execFileSync("node", [path.join(REPO, "scripts", "stamp.mjs"), dir], { stdio: "pipe" });
  return dir;
}
const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json", png: "image/png",
  ico: "image/x-icon", svg: "image/svg+xml", woff2: "font/woff2", webmanifest: "application/manifest+json", jpg: "image/jpeg", webp: "image/webp", txt: "text/plain" };
function server(root) {
  const o = { root };
  return new Promise((res) => {
    const s = http.createServer((req, rs) => {
      let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
      const f = path.join(o.root, p); if (f.indexOf(o.root) !== 0) { rs.writeHead(403); rs.end(); return; }
      fs.readFile(f, (err, buf) => {
        const h = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-cache" };
        if (err) { rs.writeHead(404, h); rs.end("404"); return; }
        rs.writeHead(200, Object.assign(h, { "Content-Type": TYPES[path.extname(f).slice(1)] || "application/octet-stream", "Content-Length": buf.length })); rs.end(buf);
      });
    });
    s.listen(0, "127.0.0.1", () => { o.http = s; o.url = "http://127.0.0.1:" + s.address().port + "/"; res(o); });
  });
}
const NOW = Date.now(), iso = (m) => new Date(NOW - m * 60e3).toISOString();
const fakeJwt = () => { const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return b({ alg: "HS256", typ: "JWT" }) + "." + b({ sub: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", role: "authenticated", exp: Math.floor(NOW / 1000) + 86400, is_anonymous: true }) + ".sig"; };
const SESSION = { access_token: fakeJwt(), token_type: "bearer", expires_in: 86400, expires_at: Math.floor(NOW / 1000) + 86400, refresh_token: "rt-fake",
  user: { id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", aud: "authenticated", role: "authenticated", is_anonymous: true, app_metadata: {}, user_metadata: {}, created_at: iso(9999) } };
async function swCtx(browser, B) {
  const ctx = await browser.newContext({ serviceWorkers: "allow", viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "sv-SE", isMobile: true, hasTouch: true,
    geolocation: { latitude: 60.1511, longitude: 15.1876 }, permissions: ["geolocation"],
    userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36" });
  await ctx.addInitScript(({ SESSION, BETA }) => {

    try { navigator.serviceWorker.addEventListener("controllerchange", () => { window.__cc = (window.__cc || 0) + 1; }); } catch (e) {}
    if (localStorage.getItem("t.seeded")) return;
    localStorage.setItem("t.seeded", "1");
    const S = (k, v) => localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
    S("olnu.name", "Anton"); S("olnu.age18", "1"); S("olnu.intro", "1"); S("olnu.newsPn", "1"); S("olnu.notifAsked", "1"); S("olnu.notifAskAt", String(Date.now()));
    S("olnu.guideSeen", String(Date.now())); S("olnu.installSeen", "1"); S("olnu.lang", "sv"); S("olnu.inst1", { n: 2, how: "test" }); S("olnu.flyttAsked", "1");
    S("olnu.pnAha", "1"); S("olnu.betaUrl", BETA); S("olnu.pnOb", "1"); S("olnu.terms", "1"); S("olnu.auth", SESSION); S("olnu.uid", SESSION.user.id);
  }, { SESSION, BETA: B.url });
  const page = await ctx.newPage();
  page.errs = [];
  page.on("pageerror", (e) => page.errs.push(String(e.message).slice(0, 140)));
  await H.mock(page);
  // the worker states, from the browser (stopped / starting / running; installed / activated / redundant)
  const cdp = await ctx.newCDPSession(page); await cdp.send("ServiceWorker.enable");
  page.sw = {};
  cdp.on("ServiceWorker.workerVersionUpdated", (ev) => ev.versions.forEach((v) => { const st = v.status + "/" + v.runningStatus;
    if (process.env.SWFIX_DEBUG && page.sw[v.versionId] !== st) console.log("  sw", (Date.now() % 100000) / 1000, "v" + v.versionId, st); page.sw[v.versionId] = st; }));
  if (process.env.SWFIX_DEBUG) page.on("console", (m) => { if (/upd|swfix/i.test(m.text())) console.log("  con", (Date.now() % 100000) / 1000, m.text().slice(0, 160)); });
  return { ctx, page, cdp };
}
async function until(page, fn, arg, ms) {
  const end = Date.now() + (ms || 60000);
  while (Date.now() < end) {
    let v = false; try { v = await page.evaluate(fn, arg); } catch (e) {}
    if (v) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}
const firstLoad = (page, ms) => page.waitForFunction(() => window.PN && PN.s && PN.s.firstLoadDone, null, { timeout: ms || 40000 }).then(() => true, () => false);
const cacheReady = (page, v) => until(page, (v) => !!navigator.serviceWorker.controller && caches.has(v).then((h) => h && caches.open(v).then((c) => c.match("./index.html")).then((r) => !!r)), v, 90000);
async function stopWorkers(cdp) { try { await cdp.send("ServiceWorker.stopAllWorkers"); return true; } catch (e) { return false; } }

const rec = (page) => page.evaluate(() => caches.open("olnu-pending").then((c) => c.match("./__kanal")).then((r) => r ? r.json() : null));
const setRec = (page, r) => page.evaluate((r) => caches.open("olnu-pending").then((c) => r ? c.put("./__kanal", new Response(JSON.stringify(r))) : c.delete("./__kanal")), r);
const code = (page) => page.evaluate(() => ({ beta: !!document.getElementById("olnu-beta"), build: (document.querySelector("meta[name=pn-build]") || {}).content }));
const start = async (page, url) => { await page.goto(url).catch(() => {}); await firstLoad(page); await page.waitForTimeout(2500); };

(async () => {
  const A = await server(build("a1")), B = await server(build("b1", true)), X = await server(build("broken", true));
  const browser = await chromium.launch({ executablePath: require("./env.js").CHROME || undefined });
  const { ctx, page } = await swCtx(browser, B);
  try {
    await start(page, A.url);
    await until(page, () => !!navigator.serviceWorker.controller, null, 60000);
    await setRec(page, { ch: "beta", url: B.url, at: Date.now(), by: "user" });
    await start(page, A.url); let c = await code(page);
    ok("K1 beta on: the app runs the beta code", c.beta && c.build === "b1", c);
    A.root = build("a2"); B.root = build("b2", true);
    await start(page, A.url); await page.waitForTimeout(4000); await start(page, A.url); c = await code(page);
    ok("K2 after an update of both builds: still the beta, the new one", c.beta && c.build === "b2", c);

    await setRec(page, { ch: "beta", url: X.url, at: Date.now(), by: "user" });
    await page.goto(A.url).catch(() => {});
    await until(page, () => !document.getElementById("olnu-beta") && !!window.PN, null, 75000);
    await firstLoad(page); c = await code(page);
    ok("K3 a beta that does not start: the normal app comes by itself", !c.beta && c.build === "a2", c);
    const said = await until(page, () => /Betan startade inte i tid/.test(document.body.innerText), null, 15000);
    let r = await rec(page);
    ok("K3 the choice stays on, with a pause", !!r && r.ch === "beta" && r.rest > Date.now(), r);
    ok("K3 the toast says that the beta stays on", said);
    await start(page, A.url); c = await code(page);
    ok("K3 in the pause: the normal app, the toast comes once", !c.beta && !(await page.evaluate(() => /Betan startade inte i tid/.test(document.body.innerText))), c);
    r = await rec(page); if (r && r.ch === "beta") await setRec(page, Object.assign(r, { url: B.url, rest: Date.now() - 1000 }));
    await start(page, A.url); c = await code(page);
    ok("K4 the pause is over: the beta is back", c.beta && c.build === "b2", { c, r: await rec(page) });
    r = await rec(page); ok("K4 a good start clears the pause", !!r && !r.rest && !r.falls && !r.pend, r);

    await setRec(page, { ch: "stable", at: Date.now(), by: "timeout", fell: Date.now() - 9e5, was: B.url });
    await start(page, A.url); c = await code(page);
    ok("K5 turned off by the old safety net: on again", c.beta, c);
    await setRec(page, { ch: "stable", at: Date.now(), by: "crash", fell: Date.now() - 9e5, fellShown: Date.now() });
    await start(page, A.url); await start(page, A.url); c = await code(page);
    ok("K5 the same, a record without the address: on again from the second start", c.beta, c);
    await setRec(page, null);
    await start(page, A.url); await start(page, A.url); c = await code(page);
    ok("K6 the phone lost the record: on again from the second start", c.beta, c);

    await setRec(page, { ch: "stable", at: Date.now(), by: "user" }); await page.evaluate(() => localStorage.removeItem("olnu.kanal"));
    await start(page, A.url); await start(page, A.url); c = await code(page);
    ok("K7 turned off by the user: stays off", !c.beta, c);
    ok("no page errors", page.errs.length === 0, page.errs);
  } catch (e) { ok("the test ran to the end", false, String(e && e.stack).slice(0, 400)); }
  await ctx.close(); await browser.close(); [A, B, X].forEach((s) => s.http.close());
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log("SUMMARY pass " + pass + " fail " + fail); process.exit(fail ? 1 : 0);
})();
