// PintsNow store apps: smoke test of the finished web files (android-cap/www, after prepare-www.mjs) in Chrome at phone size.
//   node android-cap/scripts/smoke-www.cjs [out-dir]        (from the repo root; needs `npm ci` in the root for Playwright, python3)
//   env PW_CHROMIUM_PATH = a Chrome binary (empty = Playwright's own)
// A fake native shell (Android, then iPhone) + the mocked server of tests/e2e/d2-helpers.js. Every other address is blocked, so nothing can
// reach the live or the staging server, and the app must start without a network. Red when: a page error, a console error of the app, code or a
// style asked from another address, a screen that does not open, or a word that a store build must not show.
const path = require("path"), fs = require("fs"), { spawn } = require("child_process");
const REPO = path.resolve(__dirname, "../.."), E2E = path.join(REPO, "tests/e2e/"), WWW = path.join(REPO, "android-cap/www"), PORT = process.env.SMOKE_PORT || "8797";
const OUT = path.resolve(process.argv[2] || path.join(REPO, "android-cap/smoke-out"));
if (!fs.existsSync(path.join(WWW, "js/pn-native.js"))) { console.error("run prepare-www.mjs first"); process.exit(2); }
process.argv[2] = PORT;   // d2-helpers.js reads its port from here
const { ctxFor, boot, wait, clickJS } = require(E2E + "d2-helpers.js"), { chromium } = require("playwright");
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, c || x === undefined ? "" : JSON.stringify(x).slice(0, 700)); };
const UA = { android: "Mozilla/5.0 (Linux; Android 16; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0 Mobile Safari/537.36",
  ios: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148" };
// words that must not be on a screen of a store build: dating, beta, donations, web install, drink praise / races / penalties
const BAD = /Öppen ikväll|dejt|Betaversion|Ko-?fi|donera|hemskärm|Uppdatera nu|dricker nu|HOT STREAK|MEDEVAC|bakisrapport|törstigaste|\bklunk|nästa öl|flest öl|visa din dricka|Hundringen|Tusenåringen|BeReal|Wrapped|om du säger ja|en webbapp|webbläsar|skvätt|nästa öl|Snabbhetsdata:|telefonmodell|visar själva appen/i;

function shell(os) {
  const no = () => Promise.resolve({}), pos = { timestamp: 1, coords: { latitude: 60.1511, longitude: 15.1876, accuracy: 12 } };
  const Plugins = { App: { addListener: no, getLaunchUrl: () => Promise.resolve(null), minimizeApp: no }, Share: { share: no }, Filesystem: { writeFile: () => Promise.resolve({ uri: "file:///x" }), rmdir: () => Promise.reject(new Error("no dir")) } };
  if (os === "ios") Object.assign(Plugins, { Haptics: { impact: no }, Geolocation: { getCurrentPosition: () => Promise.resolve(pos), watchPosition: (o, cb) => { setTimeout(() => cb(pos), 5); return "1"; }, clearWatch: no, checkPermissions: () => Promise.resolve({ location: "granted" }) } });
  window.Capacitor = { getPlatform: () => os, isNativePlatform: () => true, Plugins };
}
async function start(browser, os, clean) {
  const { ctx, page } = await ctxFor(browser, { width: 390, height: 844 }, { ua: UA[os], clean, install: clean });
  await ctx.addInitScript(shell, os);
  const code = [], errs = [];
  await ctx.route((u) => u.hostname !== "127.0.0.1" && !/\.supabase\.co$/.test(u.hostname), (r) => { const q = r.request(); if (/script|stylesheet|document/.test(q.resourceType())) code.push(q.url()); r.abort(); });
  page.on("pageerror", (e) => errs.push("page: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push("console: " + m.text().slice(0, 300)); });
  page.on("response", (r) => { if (r.status() === 404 && r.url().includes("127.0.0.1")) errs.push("404: " + r.url()); });
  return { ctx, page, code, errs };
}

async function run(browser, os) {
  const dir = path.join(OUT, os); fs.mkdirSync(dir, { recursive: true });
  /* a new phone: what a person (and a store reviewer) sees first */
  let { ctx, page, code, errs } = await start(browser, os, true);
  await page.goto(`http://127.0.0.1:${PORT}/`); await wait(page, 6000);
  const first = await page.evaluate(() => document.body.innerText); await page.screenshot({ path: path.join(dir, "00-first-start.png") });
  ok(os + ": first start asks for the birth year and shows no web install guide", /född/i.test(first) && !BAD.test(first), first.slice(0, 500));
  ok(os + ": first start: no errors, no code from the network", !errs.length && !code.length, { errs, code });
  await ctx.close();

  ({ ctx, page, code, errs } = await start(browser, os, false));
  await boot(page);
  const all = {};
  const see = async (n, min) => { const t = await page.evaluate(() => { const s = document.getElementById("sheet"), r = document.querySelector(".sp-root:not([hidden]), .pt-root:not([hidden]), .ff-root:not([hidden]), .pn-doc"); return (r ? r.innerText + "\n" : "") + (s && !s.hidden ? s.innerText : r ? "" : document.body.innerText); }); all[n] = t; await page.screenshot({ path: path.join(dir, n + ".png") }); ok(os + ": " + n, t.trim().length > (min || 30), t); };
  const close = async () => { await page.evaluate(() => { const s = document.getElementById("sheet"); if (s && !s.hidden) document.getElementById("sheet-close").click(); }); await wait(page, 900); };
  const st = await page.evaluate(() => ({ store: window.OLNU_STORE, shell: window.OLNU_SHELL, dating: typeof window.DATING, sw: "serviceWorker" in navigator, map: !!document.querySelector("#map canvas, #map .leaflet-pane, #map > *"), log: Object.keys(window).filter((k) => /PNLOG_HOOKS/.test(k)) }));
  ok(os + ": store + shell on, no dating code, no service worker, no usage logging, the map area is there", st.store && st.shell && st.dating === "undefined" && !st.sw && st.map && !st.log.length, st);
  await see("01-map");
  await clickJS(page, "#btn-beer"); await wait(page, 2500); await see("02-ol");
  await clickJS(page, "#btn-other"); await wait(page, 1500); await see("03-annat"); await close();
  await clickJS(page, "#btn-top"); await wait(page, 2000); await see("04-topplistor"); await close();
  await clickJS(page, "#btn-groups"); await wait(page, 1500); await see("05-grupper");
  await page.evaluate(() => { const g = [...document.querySelectorAll("#sheet-body button, #sheet-body [role=button]")].find((x) => /^\s*Ludvika Lager\s*\n/.test(x.innerText)); if (g) g.click(); }); await wait(page, 2500); await see("06-grupp"); await close();
  await page.evaluate(() => window.PN.showSettings("p")); await wait(page, 2000); await see("07-profil");
  await page.evaluate(() => window.PN.showSettings("s")); await wait(page, 1200); await see("08-installningar");
  for (const k of ["konto", "synl", "notis", "plats", "karta", "hjalp", "om"]) { await page.evaluate((x) => window.PN.showSettings("s", x), k); await wait(page, 1200); await see("09-" + k); }
  ok(os + ": the account can be deleted in the app", /Radera mitt konto/.test(all["09-konto"])); await close();
  await page.evaluate(() => window.MEDALS.showMine()); await wait(page, 2000); await see("10-uniform"); await close();
  await page.evaluate(() => window.PRIVACY.showPrivacy()); await wait(page, 1200); await see("11-integritet"); await close();
  await page.evaluate(() => window.JOIN.openApp()); await wait(page, 1500); await see("14-bjud-in"); await close();
  await page.evaluate(() => window.FORFEST.open({ id: "11111111-2222-3333-4444-555555555555", name: "Ludvika Lager" })); await wait(page, 2500); await see("15-forfest"); await page.evaluate(() => history.back()); await wait(page, 900); await close();
  all["16-labels"] = await page.evaluate(() => [...document.querySelectorAll("[aria-label]")].filter((e) => e.getClientRects().length).map((e) => e.getAttribute("aria-label")).join("\n"));   // what a screen reader says on the map
  for (const p of ["regler", "integritet", "radera"]) { await page.evaluate((x) => window.PN_NATIVE.openPage(x), p); await wait(page, 1200); all["12-" + p] = await page.evaluate(() => document.querySelector(".pn-doc iframe").contentDocument.body.innerText); ok(os + ": page " + p, all["12-" + p].length > 400); await page.evaluate(() => window.PN_NATIVE.closePage(false)); await wait(page, 700); }
  await page.evaluate(() => window.SPEL.open({ id: "11111111-2222-3333-4444-555555555555", name: "Ludvika Lager" })); await wait(page, 2500); await see("13-spel");
  ok(os + ": the game hub lists the games", ["Skämskort", "Gissa gänget", "Gängkollen", "Imposter", "Bluffen", "Flocken", "Förfest", "Radarn"].every((g) => all["13-spel"].includes(g)), all["13-spel"]);
  const bad = Object.keys(all).map((k) => { const m = all[k].match(BAD); return m && k + ": " + all[k].slice(Math.max(0, m.index - 40), m.index + 60).replace(/\n/g, " | "); }).filter(Boolean);
  ok(os + ": no word that a store build must not show, on " + Object.keys(all).length + " screens", !bad.length, bad);
  ok(os + ": no errors", !errs.length, [...new Set(errs)]);
  ok(os + ": no script, style or page from another address", !code.length, code);
  fs.writeFileSync(path.join(dir, "texts.txt"), Object.entries(all).map(([k, v]) => "##### " + k + "\n" + v).join("\n\n"));
  await ctx.close();
}

(async () => {
  const srv = spawn("python3", [E2E + "serve.py", PORT, WWW], { stdio: "ignore", env: Object.assign({}, process.env, { PN_TARGET: "staging" }) });
  let browser = null;
  try {
    await new Promise((r) => setTimeout(r, 1200));
    browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined });
    await run(browser, "android"); await run(browser, "ios");
  } catch (e) { fail++; console.log("FAIL exception", e && e.stack || e); } finally { if (browser) await browser.close(); srv.kill(); }
  console.log(`\nsmoke-www: ${pass} pass, ${fail} fail · pictures in ${OUT}`);
  process.exit(fail ? 1 : 0);
})();
