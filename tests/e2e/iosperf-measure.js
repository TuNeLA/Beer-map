// iosperf (13 Dec 2026, logs2 item 5): measure the START of the app like a home-screen app on an iPhone. Numbers only, no
// PASS/FAIL (the CI checks are in iosperf-pw.js).
// usage: node iosperf-measure.js <port> <docs dir> <tag> [wk|cr] [runs=5]
//   <port>     the normal test server (tests/e2e/serve.py <port> docs): only its /config.js (staging) is read.
//   <docs dir> a docs/ folder (e.g. `git archive 1dc46eb docs | tar -x -C /tmp/x`). A clean folder (no ?v=) is stamped on a copy.
//   wk = Playwright WebKit with devices["iPhone 13 Pro Max"]; cr = Chromium, same screen + iPhone UA, CPU x2 (IOS_CPU) + "4G" (CDP).
//   [runs] default 5 · [nosw] = no service worker. <docs dir> may be git:<ref> (that commit's docs/).
// One install visit (the service worker fills its cache), then <runs> warm starts. Each start = a NEW browser process on the
// same profile (like iOS after the app was closed): the worker is stopped, the cache is kept.
// Supabase is a local emulator SERVER (fixtures/rpc.js answers + pins; config.js of the copy points at it) behind a fixed delay: env IOS_SRV_MS (server, default 200) +
// IOS_RTT_MS (network, default 120). Mapbox / tiles / other hosts: aborted (no token here; the map falls back, same for all).
// Output: one JSON line per run + a median line, also appended to $TEST_OUT/logs/iosperf-<tag>.json.
const pw = require("playwright");
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), { execFileSync } = require("child_process");
const RPCF = require("./fixtures/rpc.js");
const ENV = require("./env.js");
const [PORT = "8845", DOCS0, TAG = "x", ENG = "wk", RUNS0 = "5", MODE = ""] = process.argv.slice(2);   // MODE nosw = no service worker (every start from the network)
const MODES = String(MODE || "").split(","), HAS = (m) => MODES.indexOf(m) >= 0;
const RUNS = +RUNS0, SRV_MS = +(process.env.IOS_SRV_MS || 200), RTT_MS = +(process.env.IOS_RTT_MS || 120), SETTLE = +(process.env.IOS_SETTLE_MS || 25000);
const REPO = path.join(__dirname, "..", "..");
if (!DOCS0) { console.log("usage: node iosperf-measure.js <port> <docs dir> <tag> [wk|cr] [runs]"); process.exit(2); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const med = (a) => { const b = a.filter((x) => x != null && isFinite(x)).sort((x, y) => x - y); return b.length ? b[Math.floor((b.length - 1) / 2)] : null; };

/* ---------- the site: a stamped copy + a static server like GitHub Pages ---------- */
async function site() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pn-iosperf-")), dir = path.join(tmp, "site");
  if (/^git:/.test(DOCS0)) {   // git:<ref> = that commit's docs/ (CI has the full history)
    const ref = DOCS0.slice(4);
    try { execFileSync("git", ["-C", REPO, "cat-file", "-e", ref + "^{commit}"], { stdio: "pipe" }); } catch (e) { execFileSync("git", ["-C", REPO, "fetch", "-q", "--depth", "1", "origin", ref], { stdio: "pipe" }); }   // CI: a shallow clone
    execFileSync("sh", ["-c", 'git -C "$1" archive "$2" docs | tar -x -C "$3"', "_", REPO, ref, tmp]);
    fs.renameSync(path.join(tmp, "docs"), dir);
  } else fs.cpSync(path.resolve(DOCS0), dir, { recursive: true });
  const cfg = await new Promise((res, rej) => http.get("http://127.0.0.1:" + PORT + "/config.js", (r) => { let b = ""; r.on("data", (c) => (b += c)); r.on("end", () => res(b)); }).on("error", rej));
  // Supabase = the local emulator below (a real server: WebKit sends a request that passed the service worker past
  // Playwright's routes, so routes cannot mock it there). The staging anon key stays (public); nothing reaches staging.
  fs.writeFileSync(path.join(dir, "config.js"), cfg.replace(/SUPABASE_URL:\s*"[^"]*"/, 'SUPABASE_URL: "' + EMU.base + '"'));
  if (process.env.IOS_MARKS) marks(dir);
  patch(dir);
  const stamped = /\?v=[0-9a-f]{10}/.test(fs.readFileSync(path.join(dir, "index.html"), "utf8"));
  if (HAS("packed")) {   // the packed site (A5 / OWNER-INPUTS C4): bundle groups + minify + stamp, like the live build with PAGES_BUNDLE on
    if (stamped) execFileSync("node", [path.join(REPO, "scripts", "stamp.mjs"), dir, "--strip"], { stdio: "pipe" });
    execFileSync("node", [path.join(REPO, "scripts", "bundle.mjs"), dir, "--stamp"], { stdio: "pipe" });
  } else if (!stamped) execFileSync("node", [path.join(REPO, "scripts", "stamp.mjs"), dir], { stdio: "pipe" });
  const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json", png: "image/png",
    ico: "image/x-icon", svg: "image/svg+xml", woff2: "font/woff2", webmanifest: "application/manifest+json", jpg: "image/jpeg", webp: "image/webp", txt: "text/plain", geojson: "application/json" };
  const s = http.createServer((req, rs) => {
    let p; try { p = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch (e) { rs.writeHead(400); rs.end(); return; }
    if (p.endsWith("/")) p += "index.html";
    const f = path.join(dir, p);
    if (f.indexOf(dir) !== 0) { rs.writeHead(403); rs.end(); return; }
    fs.readFile(f, (err, buf) => {
      if (err) { rs.writeHead(404, { "Content-Type": "text/plain" }); rs.end("404"); return; }
      rs.writeHead(200, { "Content-Type": TYPES[path.extname(f).slice(1)] || "application/octet-stream", "Content-Length": buf.length, "Cache-Control": "max-age=600" });
      rs.end(buf);
    });
  });
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  return { dir, tmp, server: s, base: "http://127.0.0.1:" + s.address().port + "/" };
}

// IOS_MARKS=1: performance.mark("pn:<step>") at the start-up steps (a copy only; the stamp runs after, so hashes match)
function marks(dir) {
  const put = (f, pairs) => {
    const p = path.join(dir, f); if (!fs.existsSync(p)) return;
    let s = fs.readFileSync(p, "utf8");
    for (const [a, k, after] of pairs) { if (s.indexOf(a) < 0) { console.log("marks: not found in " + f + ": " + a.slice(0, 40)); continue; } const m = 'try{performance.mark("pn:' + k + '")}catch(e){};'; s = s.replace(a, after ? a + m : m + a); }
    fs.writeFileSync(p, s);
  };
  put("app.js", [["function start() {", "start", true], ['mods("init", appApi());', "init0", false], ['mods("init", appApi());', "init1", true],
    ["function startRest() {", "rest", true], ["if (window.SMOOTH && window.SMOOTH.afterPaint) window.SMOOTH.afterPaint(start)", "appjs", false]]);
  put("js/app-account.js", [["function trySignInOnce() {", "sess0", true], ["      if (res && res.data && res.data.session) return res;", "sess1", false],
    ["      PN.s.authed = true; PN.s.authedAt = Date.now();", "authed", false], ["  function flyttBoot() {", "flytt0", true]]);
  put("js/pnds.js", [["function hide() {", "splash", true]]);
}

// IOS_PATCH=early: experiment = the Supabase client (and its session restore) is made right after safety.js, long before app.js
function patch(dir) {
  const P = String(process.env.IOS_PATCH || "").split(",").concat(MODES);
  if (P.indexOf("early") >= 0) {
    const f = path.join(dir, "js", "safety.js");
    fs.appendFileSync(f, '\n;(function(){try{var a=JSON.parse(localStorage.getItem("olnu.auth")||"null");if(!a||!a.refresh_token||localStorage.getItem("olnu.flyttPending")||window.__pnEarly||!window.supabase||!window.OLNU_CONFIG)return;var CONFIG=window.OLNU_CONFIG;' +
      'window.__pnEarly=supabase.createClient(CONFIG.SUPABASE_URL,CONFIG.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,storageKey:"olnu.auth"}});performance.mark("pn:early")}catch(e){}})();\n');
    const g = path.join(dir, "js", "app-account.js");
    fs.writeFileSync(g, fs.readFileSync(g, "utf8").replace("  function makeClient() {\n    if (PN.s.client) return;", "  function makeClient() {\n    if (!PN.s.client && window.__pnEarly) PN.s.client = window.__pnEarly;\n    if (PN.s.client) return;"));
  }
}

/* ---------- Supabase emulator ---------- */
function fakeJwt(now) {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return b({ alg: "HS256", typ: "JWT" }) + "." + b({ sub: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", role: "authenticated", exp: Math.floor(now / 1000) + 86400, is_anonymous: true }) + ".sig";
}
const NOW = Date.now();
const SESSION = { access_token: fakeJwt(NOW), token_type: "bearer", expires_in: 86400, expires_at: Math.floor(NOW / 1000) + 86400, refresh_token: "rt-fake",
  user: { id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", aud: "authenticated", role: "authenticated", is_anonymous: true, app_metadata: {}, user_metadata: {}, created_at: new Date(NOW - 9e8).toISOString() } };
function pins(b) {
  const P = [[60.15124, 15.18797, 7], [60.14997, 15.18679, 5], [60.15098, 15.18663, 3], [60.15205, 15.18059, 2], [60.1545, 15.196, 4], [60.1462, 15.1801, 1]]
    .map((p, i) => ({ id: 500 + i, lat: p[0], lng: p[1], beer_count: p[2], precise: true, created_at: new Date(Date.now() - 3e6).toISOString(), is_mine: i === 1 }));
  b = b || {};
  return { v: 1, server_time: new Date().toISOString(), full: true, bbox: [(b.p_min_lat || 60.1) - 0.01, (b.p_min_lng || 15.1) - 0.01, (b.p_max_lat || 60.2) + 0.01, (b.p_max_lng || 15.3) + 0.01],
    pins: P, capped: false, pins_in_view: P.length, live_total: 23, checkins: [], rallies: [], heat: null,
    me: { beer_count: 5, other_count: 0, wait_seconds: 0, expires_at: new Date(Date.now() + 5 * 3600e3).toISOString(), total: 43 } };
}
function one(fn, a) {
  if (fn === "poll_v2") return pins(a);
  if (fn === "pn_sync" || fn === "rpc_bundle2") return undefined;
  const x = RPCF.answer(fn, a || {}, { now: Date.now() });
  return x === undefined ? [] : x;
}
function rpcAnswer(fn, body) {
  if (fn === "pn_sync" || fn === "rpc_bundle2") {
    const r = {};
    for (const c of (body && body.p_calls) || []) { const d = one(c.n, c.a); r[c.k] = fn === "pn_sync" ? { d, h: "h" + JSON.stringify(d).length } : { d }; }
    return fn === "pn_sync" ? { pn: 1, r } : r;
  }
  return one(fn, body);
}
const EMU = { base: "", log: [] };
function emulator() {
  const s = http.createServer((req, rs) => {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*, authorization, apikey, content-type, x-client-info, prefer, accept-profile, content-profile",
      "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS", "Access-Control-Max-Age": "600" };
    if (req.method === "OPTIONS") { setTimeout(() => { rs.writeHead(204, cors); rs.end(); }, RTT_MS); return; }
    let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
      const u = req.url, t0 = Date.now(), m = u.match(/rest\/v1\/rpc\/(\w+)/);
      let body = {}; try { body = JSON.parse(b || "{}"); } catch (e) {}
      const out = /\/auth\/v1\//.test(u) ? (/\/user/.test(u) ? SESSION.user : SESSION) : m ? rpcAnswer(m[1], body) : [];
      setTimeout(() => {
        if (m) EMU.log.push({ fn: m[1], n: (body.p_calls || []).length, ms: Date.now() - t0 });
        rs.writeHead(200, Object.assign({ "Content-Type": "application/json" }, cors)); rs.end(JSON.stringify(out));
      }, RTT_MS + (m ? SRV_MS : 40));
    });
  });
  return new Promise((r) => s.listen(0, "127.0.0.1", () => { EMU.base = "http://127.0.0.1:" + s.address().port; EMU.server = s; r(); }));
}
async function routes(ctx, log) {
  EMU.log = log;
  // Mapbox, tiles, CDN misses, fonts: nothing from the internet (same for every build)
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
}

/* ---------- what the page records (init script: before any app code) ---------- */
function probe() {
  const T = (window.__ip = { fetch: [], marks: {}, lcp: null, lcpEl: "", long: [], fcp: null });
  const mark = (k) => { if (T.marks[k] == null) T.marks[k] = Math.round(performance.now()); };
  const of = window.fetch;
  window.fetch = function (input, init) {
    const u = typeof input === "string" ? input : (input && input.url) || "";
    const fn = (u.match(/rpc\/(\w+)/) || [])[1] || (/\/auth\/v1\//.test(u) ? "auth" : "");
    const p = of.apply(this, arguments);
    if (fn) {
      const e = { fn, at: Math.round(performance.now()) };
      T.fetch.push(e);
      p.then((r) => { e.head = Math.round(performance.now()); }, () => { e.err = 1; });
    }
    return p;
  };
  T.lcpAll = [];
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { const el = e.element; T.lcpAll.push(Math.round(e.startTime) + ":" + (el ? el.tagName + (el.id ? "#" + el.id : "") + (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : "") : "?") + ":" + e.size); })).observe({ type: "largest-contentful-paint", buffered: true }); } catch (e) {}
  try { new PerformanceObserver((l) => { const x = l.getEntries(); const e = x[x.length - 1]; T.lcp = Math.round(e.startTime); const el = e.element; T.lcpEl = el ? (el.tagName + (el.id ? "#" + el.id : "") + (el.className && typeof el.className === "string" ? "." + el.className.split(" ").slice(0, 2).join(".") : "")) : (e.url || "?"); T.lcpSize = e.size; }).observe({ type: "largest-contentful-paint", buffered: true }); } catch (e) {}
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => T.long.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: "longtask", buffered: true }); } catch (e) {}
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (e.name === "first-contentful-paint") T.fcp = Math.round(e.startTime); })).observe({ type: "paint", buffered: true }); } catch (e) {}
  const iv = setInterval(() => {
    const PN = window.PN, s = PN && PN.s;
    if (s && s.authed) mark("authed");
    if (s && s.firstLoadDone === true) mark("firstLoad");
    if (document.readyState !== "loading" && !document.getElementById("pn-splash")) mark("splashGone");
    if (document.querySelector(".pill")) mark("pins");
    if (document.querySelector(".mapboxgl-canvas, .leaflet-tile-loaded, canvas.maplibregl-canvas")) mark("mapCanvas");
    if (performance.now() > 45000) clearInterval(iv);
  }, 25);
}
function seed({ SESSION }) {
  if (localStorage.getItem("olnu.name")) return;
  const S = (k, v) => localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
  S("olnu.name", "Anton"); S("olnu.age18", "1"); S("olnu.intro", "1"); S("olnu.newsPn", "1"); S("olnu.locOk", "1"); S("olnu.notifAsked", "1"); S("olnu.notifAskAt", String(Date.now()));
  S("olnu.guideSeen", String(Date.now())); S("olnu.installSeen", "1"); S("olnu.lang", "sv"); S("olnu.inst1", { n: 2, how: "test" });
  S("olnu.title", "Löjtnant Lager"); S("olnu.titleTotal", "43"); S("olnu.ladder", "11"); S("olnu.medalsSeeded", "1"); S("olnu.medalsMigrated", "1");
  S("olnu.auth", SESSION);
}
async function collect(page) {
  return page.evaluate(() => {
    const T = window.__ip || {}, n = performance.getEntriesByType("navigation")[0] || {};
    const res = performance.getEntriesByType("resource"), load = n.loadEventEnd || 0;
    const before = res.filter((r) => r.startTime < (load || 1e9));
    const sw = before.filter((r) => r.workerStart > 0);
    const own = before.filter((r) => r.name.indexOf(location.origin) === 0);
    const kinds = {}; own.forEach((r) => { const k = (r.name.split("?")[0].match(/\.(\w+)$/) || [])[1] || "x"; kinds[k] = (kinds[k] || 0) + 1; });
    const lastOwn = own.reduce((m, r) => Math.max(m, r.responseEnd), 0);
    const own2 = own.map((r) => [r.startTime, r.workerStart, r.responseStart, r.responseEnd]);
    const m = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? Math.round(b[Math.floor((b.length - 1) / 2)]) : null; };
    const swWait = m(own2.filter((x) => x[1] > 0).map((x) => x[1] - x[0])), dur = m(own2.map((x) => x[3] - x[0]));
    const slow = own.slice().sort((a, b) => b.responseEnd - a.responseEnd).slice(0, 4).map((r) => r.name.replace(location.origin, "").split("?")[0] + "@" + Math.round(r.responseEnd));
    const sync = T.fetch.filter((f) => f.fn === "pn_sync" || f.fn === "rpc_bundle2");
    const s0 = sync[0] || {};
    const syncRes = res.filter((r) => /rpc\/(pn_sync|rpc_bundle2)/.test(r.name))[0];
    const longSum = (T.long || []).filter((l) => l[0] < 8000).reduce((a, l) => a + l[1], 0);
    return { ctrl: !!(navigator.serviceWorker && navigator.serviceWorker.controller), ttfb: Math.round(n.responseStart || 0), dcl: Math.round(n.domContentLoadedEventEnd || 0), load: Math.round(load),
      fcp: T.fcp, lcp: T.lcp, lcpEl: T.lcpEl, req: before.length, own: own.length, viaSw: sw.length, kinds, lastOwn: Math.round(lastOwn),
      firstRpc: T.fetch.length ? T.fetch[0].at : null, firstRpcFn: T.fetch.length ? T.fetch[0].fn : "", sync1At: s0.at, sync1Head: s0.head, sync1Ms: s0.head && s0.at ? s0.head - s0.at : null,
      sync1Res: syncRes ? { start: Math.round(syncRes.startTime), reqStart: Math.round(syncRes.requestStart), respStart: Math.round(syncRes.responseStart), end: Math.round(syncRes.responseEnd), wk: Math.round(syncRes.workerStart) } : null,
      nSync: sync.length, nRpc: T.fetch.length, rpcs: T.fetch.slice(0, 12).map((f) => f.fn + "@" + f.at + (f.head ? "+" + (f.head - f.at) : "")), marks: T.marks, longN: (T.long || []).length, longSum,
      scripts: document.scripts.length, swWait, dur, slow, lcpAll: (T.lcpAll || []).join(" "),
      pm: performance.getEntriesByType("mark").filter((e) => /^pn:/.test(e.name)).map((e) => e.name.slice(3) + "@" + Math.round(e.startTime)).join(" ") };
  });
}

(async () => {
  await emulator();
  const S = await site();
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), "pn-iosperf-prof-"));
  const dev = pw.devices["iPhone 13 Pro Max"];
  const opts = ENG === "wk"
    ? Object.assign({}, dev, { serviceWorkers: HAS("nosw") ? "block" : "allow", locale: "sv-SE", geolocation: { latitude: 60.1511, longitude: 15.1876 }, permissions: ["geolocation"] })
    : { viewport: dev.viewport, deviceScaleFactor: dev.deviceScaleFactor, userAgent: dev.userAgent, isMobile: true, hasTouch: true, serviceWorkers: HAS("nosw") ? "block" : "allow", locale: "sv-SE",
      geolocation: { latitude: 60.1511, longitude: 15.1876 }, permissions: ["geolocation"], executablePath: ENV.CHROME, args: ["--ignore-certificate-errors"] };
  const launch = () => (ENG === "wk" ? pw.webkit : pw.chromium).launchPersistentContext(prof, opts);
  const out = [], log0 = [];
  // install visit (none without a service worker)
  if (!HAS("nosw")) {
    const ctx = await launch(); await ctx.addInitScript(seed, { SESSION }); await ctx.addInitScript(probe); await routes(ctx, log0);
    const page = ctx.pages()[0] || await ctx.newPage();
    await page.goto(S.base); await sleep(12000);
    await page.evaluate(() => navigator.serviceWorker && navigator.serviceWorker.ready).catch(() => {});
    await page.reload(); await sleep(8000);
    const c = await collect(page).catch((e) => ({ err: String(e) }));
    console.log("install", TAG, JSON.stringify({ ctrl: c.ctrl, load: c.load, req: c.req }));
    await ctx.close();
  }
  for (let i = 0; i < RUNS; i++) {
    const log = [];
    const ctx = await launch(); await ctx.addInitScript(probe); await routes(ctx, log);
    const page = ctx.pages()[0] || await ctx.newPage();
    if (process.env.IOS_DEBUG) { page.on("pageerror", (e) => console.log("PAGEERROR", String(e.message).slice(0, 200))); page.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE", m.text().slice(0, 200)); }); }
    if (ENG === "cr") {
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: +(process.env.IOS_CPU || 2) });
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 85, downloadThroughput: 9e6 / 8, uploadThroughput: 4.5e6 / 8 });   // "4G" (Lighthouse slow 4G is 150 ms / 1.6 Mbps)
    }
    await page.goto(S.base, { waitUntil: "commit" });
    await page.waitForFunction(() => window.__ip && window.__ip.marks.firstLoad != null && window.__ip.marks.splashGone != null, null, { timeout: SETTLE, polling: 100 }).catch(() => {});
    await sleep(2500);
    const c = await collect(page).catch((e) => ({ err: String(e) }));
    c.srv = log.slice(0, 6);
    if (process.env.IOS_DEBUG) c.dbg = await page.evaluate(() => ({ v2: window.PN && PN.s.pollV2, beers: window.PN && PN.s.beers && PN.s.beers.length, fl: window.PN && PN.s.firstLoadDone })).catch((e) => String(e));
    out.push(c);
    console.log("run", i + 1, TAG, JSON.stringify(c));
    await ctx.close();
  }
  const keys = ["swWait", "dur", "ttfb", "dcl", "load", "fcp", "lcp", "req", "viaSw", "lastOwn", "firstRpc", "sync1At", "sync1Ms", "longSum"];
  const m = { tag: TAG, eng: ENG, runs: RUNS, srv: SRV_MS, rtt: RTT_MS };
  keys.forEach((k) => (m[k] = med(out.map((o) => o[k]))));
  ["authed", "firstLoad", "splashGone", "pins", "mapCanvas"].forEach((k) => (m[k] = med(out.map((o) => o.marks && o.marks[k]))));
  m.lcpEl = out.map((o) => o.lcpEl).join(" | ");
  console.log("MEDIAN", JSON.stringify(m));
  fs.appendFileSync(path.join(ENV.OUT, "logs", "iosperf-" + TAG + ".json"), JSON.stringify({ at: new Date().toISOString(), median: m, runs: out }) + "\n");
  S.server.close(); EMU.server.close(); fs.rmSync(S.tmp, { recursive: true, force: true }); fs.rmSync(prof, { recursive: true, force: true });
})().catch((e) => { console.log("ERROR", e && e.stack || e); process.exit(1); });
