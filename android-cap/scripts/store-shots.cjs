// PintsNow: the store pictures, made from the REAL store build (android-cap/www after prepare-www.mjs) with test data. No server is asked.
//   node android-cap/scripts/store-shots.cjs <out-dir>          (repo root; npm ci there; python3)
//   env PW_CHROMIUM_PATH (a Chrome binary), MAPBOX_TEST_TOKEN (without it: no map pictures; the other screens get a plain background)
// Test data: the group "Fredagsgänget" with invented first names, nobody has a drink count, no crowd at a bar, no brand, no real person.
// Out: raw/<ios|android>/*.png (1170x2532, only the screen) and per language ios-6.9 (1320x2868), ios-6.3 (1206x2622), play (1080x1920), + play-feature.png (1024x500).
// The app is in Swedish: the English set has English captions over the same Swedish screens (LISTING-EN.md says so).
const path = require("path"), fs = require("fs"), { spawn } = require("child_process");
const REPO = path.resolve(__dirname, "../.."), E2E = path.join(REPO, "tests/e2e/"), WWW = path.join(REPO, "android-cap/www"), PORT = process.env.SHOTS_PORT || "8796";
const OUT = path.resolve(process.argv[2] || path.join(REPO, "android-cap/smoke-out/shots")); process.argv[2] = PORT;
const TOKEN = process.env.MAPBOX_TEST_TOKEN || "";
const { ctxFor, boot, wait } = require(E2E + "d2-helpers.js"), { launchOpts } = require(E2E + "map3-lib.js"), { chromium } = require("playwright");
const GID = "11111111-2222-3333-4444-555555555555", ORIGIN = TOKEN ? "https://tunela.github.io/Beer-map/" : `http://127.0.0.1:${PORT}/`;   // the test token's URL list has that address
const iso = (m) => new Date(Date.now() - m * 60e3).toISOString();
const people = [["Erik", true], ["Sara", false], ["Johan", false], ["Mia", false], ["Ali", false]].map(([name, is_me], i) => ({ name, k: "k" + i, is_me, beers: 0, others: 0, other_kind: null, live: i < 4, total: 0, meriter: 20 - i, rank: i + 1, home_town: null, can_remove: false }));
const spot = [[59.3170, 18.0720], [59.3149, 18.0737], [59.3158, 18.0688], [59.3181, 18.0655]];
const pins = people.slice(0, 4).map((p, i) => ({ id: "s" + i, lat: spot[i][0], lng: spot[i][1], precise: true, beer_count: 1, other_count: 0, created_at: iso(30 + i * 9), updated_at: iso(12), expires_at: iso(-400), is_mine: p.is_me, friend_name: p.is_me ? null : p.name, skal_count: 0 }));
const DATA = {
  live_beers: () => (TOKEN ? pins : []), live_others: () => [], live_checkins: () => [], heat_points: () => [], ghost_points: () => [], bar_kings: () => [], beer_reactions: () => [], friend_totals: () => [],
  my_stats: () => ({ total: 0, week: 0, title: "Rekryt Lättöl", next_title: "Värnpliktig Veteöl", next_at: 4 }),
  my_groups: () => [{ id: GID, name: "Fredagsgänget", code: "ABC234", member_count: 5, active_count: 4 }],
  group_status: () => people, group_status_v2: () => people, group_status_v3: () => people, group_league: () => [],
  my_friends: () => ({ code: "K7Q2MXA", friends: people.slice(1).map((p) => ({ id: p.k, k: p.k, name: p.name })), incoming: [], outgoing: [] }),
  friend_list: () => ({ v: 1, people: people.slice(1).map((p) => ({ k: p.k, name: p.name, friend: true })), groups: [{ id: GID, name: "Fredagsgänget" }] }),
  group_msgs: (b) => (b.p_after_id > 0 ? [] : [["Sara", "Var ses vi ikväll?", 52], ["Johan", "Torget kl sju? Jag tar tåget 18.20", 47], ["Erik", "Perfekt. Jag bokar bord för fem", 44], ["Mia", "Kommer om tio minuter", 21], ["Ali", "Jag kör, så jag kan skjutsa hem två", 16], ["Erik", "Bästa Ali! Vi sitter vid fönstret", 9]].map(([name, body, m], i) => ({ id: i + 1, name, body, created_at: iso(m), is_me: name === "Erik" }))),
  ikvall_status: () => ({ v: 1, night: iso(-560), mine: "ute", counts: { ute: 3, kanske: 1, hemma: 0 }, people: [{ name: "Sara", st: "ute", friend: true }, { name: "Johan", st: "ute", friend: true }, { name: "Mia", st: "kanske", friend: true }] }),
  my_night_log: () => ({ v: 1, night: iso(0), evening: iso(0).slice(0, 10), tonight: true, source: "log", nights: [], events: [], beers: 0, others: 0 }),
  my_visibility: () => ({ v: 1, vis: "vanner", mode: "vanner", friends_only: true })
};
const SHOTS = [   // name, needs the map, how to open, sv caption, en caption
  ["01-karta", true, null, "Se var gänget är ikväll", "See where your crew is tonight"],
  ["02-min-kvall", false, () => window.PNIKV.open(), "Ute, kanske eller hemma?", "Out, maybe or home?"],
  ["03-chatt", false, () => window.SOCIAL.openChat({ id: "11111111-2222-3333-4444-555555555555", name: "Fredagsgänget" }), "Planera kvällen i gruppen", "Plan the night in your group"],
  ["04-folj-mig-hem", false, () => window.HEMFOLJ.open({}), "Låt vännerna följa dig hem", "Let friends follow you home"],
  ["05-spel", false, () => window.SPEL.open({ id: "11111111-2222-3333-4444-555555555555", name: "Fredagsgänget" }), "Åtta lekar för hela gänget", "Eight games for the whole crew"],
  ["06-avatar", false, () => window.AVWIZ.open(), "Skapa din egen karaktär", "Make your own character"],
  ["07-synlighet", false, () => window.PNVIS.open(), "Du bestämmer vem som ser dig", "You decide who sees you"]
];
const SIZES = { "ios-6.9": [1320, 2868], "ios-6.3": [1206, 2622], play: [1080, 1920] };
const BAD = /än så länge|[1-9]\d*\s*🍺|HOT|streak|rekord|MEDEVAC|\böl nr|Oskar|Anton|Lisa|Nisse|ABB|[1-9]\d*\s+drycker|webbapp/i;   // SCREENSHOTS.md: no counts, no other test names

const UA = { ios: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  android: "Mozilla/5.0 (Linux; Android 16; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0 Mobile Safari/537.36" };   // some texts differ per phone
async function screens(browser, raw, os) {
  const { ctx, page } = await ctxFor(browser, { width: 390, height: 844 }, { checkin: false, ua: UA[os] });
  await ctx.addInitScript(({ c, os }) => {
    window.Capacitor = { getPlatform: () => os, isNativePlatform: () => true, Plugins: {} };
    if (sessionStorage.getItem("shots")) return; sessionStorage.setItem("shots", "1");
    localStorage.setItem("olnu.name", "Erik"); localStorage.setItem("olnu.visMode", "vanner"); ["olnu.night", "olnu.nightlog", "olnu.checkin"].forEach((k) => localStorage.removeItem(k));
    localStorage.setItem("olnu.home", JSON.stringify({ lat: c[0], lng: c[1], r: 300 }));   // a park, not a house
    localStorage.setItem("olnu.chaosOff", "1");
  }, { c: [59.3125, 18.0905], os });
  await ctx.setGeolocation({ latitude: spot[0][0], longitude: spot[0][1] });
  await page.route(/rest\/v1\/rpc\/(\w+)/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    if (fn === "public_config" && TOKEN) return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ v: 1, mapbox_token: TOKEN }) });
    return DATA[fn] ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(DATA[fn](b)) }) : r.fallback();
  });
  await ctx.route((u) => u.hostname !== "127.0.0.1" && !/\.supabase\.co$/.test(u.hostname) && !(TOKEN && /(^|\.)mapbox\.com$/.test(u.hostname)), (r) => r.abort());
  if (TOKEN) await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
    const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    const res = await fetch("http://127.0.0.1:" + PORT + p + u.search);
    r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } });
  });
  await page.goto(ORIGIN); await page.waitForFunction(() => !!window.__map, null, { timeout: 40000 }); await wait(page, 5000);
  await page.addStyleTag({ content: "#toasts,.ticker,#chaos,#rally,.dl-cap{visibility:hidden!important}" + (TOKEN ? "" : "#map{visibility:hidden!important}") });
  await page.evaluate((c) => window.__map.setView(c, 15, { animate: false }), [59.3164, 18.0705]); await wait(page, TOKEN ? 9000 : 1500);
  let bad = 0; const done = [];
  for (const [name, map, open] of SHOTS) {
    if (map && !TOKEN) { console.log("SKIP " + name + " (needs MAPBOX_TEST_TOKEN)"); continue; }
    if (open) { await page.evaluate(open); await wait(page, 2600); }
    if (name === "06-avatar") for (let i = 0; i < 4; i++) { await page.evaluate(() => { const b = [...document.querySelectorAll("#sheet button")].find((x) => /^\s*(Nästa|Maskulin)/.test(x.innerText)); if (b) b.click(); }); await wait(page, 900); }
    const vis = await page.evaluate(() => { const r = document.querySelector(".sp-root:not([hidden])"), s = document.getElementById("sheet"); return r ? r.innerText : s && !s.hidden ? s.innerText : document.body.innerText; });
    if (BAD.test(vis)) { bad++; console.log("FAIL " + name + ": " + vis.match(BAD)[0]); }
    await page.screenshot({ path: path.join(raw, os, name + ".png") }); done.push(name); console.log("ok " + os + " " + name);
    if (name === "05-spel") { await page.evaluate(() => history.back()); await wait(page, 1200); }
    await page.evaluate(() => { const s = document.getElementById("sheet"); if (s && !s.hidden) document.getElementById("sheet-close").click(); if (window.PNVIS.close) window.PNVIS.close(); }); await wait(page, 1000);
  }
  await ctx.close(); return { done, bad };
}

const F = (f) => "data:font/woff2;base64," + fs.readFileSync(path.join(WWW, "fonts", f)).toString("base64");
const css = () => `@font-face{font-family:BO;src:url(${F("black-ops-one-400-latin.woff2")})}@font-face{font-family:CP;font-weight:600;src:url(${F("chakra-petch-600-latin.woff2")})}*{margin:0;box-sizing:border-box}body{background:linear-gradient(180deg,#1b2a66 0,#0a0f1c 62%);overflow:hidden;position:relative;width:100vw;height:100vh}`;
const img = (p) => "data:image/png;base64," + fs.readFileSync(p).toString("base64");
async function compose(browser, raw, names) {
  const ctx = await browser.newContext({ deviceScaleFactor: 1 }), page = await ctx.newPage();
  for (const [li, lang] of [[3, "sv"], [4, "en"]]) for (const [size, [w, h]] of Object.entries(SIZES)) {
    const dir = path.join(OUT, lang, size); fs.mkdirSync(dir, { recursive: true }); await page.setViewportSize({ width: w, height: h });
    for (const s of SHOTS) {
      if (!names.includes(s[0])) continue;
      const u = w / 100, top = h * 0.165, sw = size === "play" ? 76 : 86;
      await page.setContent(`<style>${css()}h1{position:absolute;top:0;left:${6 * u}px;right:${6 * u}px;height:${top}px;display:flex;align-items:center;justify-content:center;text-align:center;font:600 ${(size === "play" ? 6.6 : 7.4) * u}px/1.18 CP;color:#fff;text-wrap:balance}
        .ph{position:absolute;top:${top}px;left:${(100 - sw) / 2 * u}px;width:${sw * u}px;border-radius:${7 * u}px;overflow:hidden;border:${0.7 * u}px solid #2b3a6b;box-shadow:0 ${2 * u}px ${8 * u}px rgba(0,0,0,.55)}.ph img{display:block;width:100%}</style><h1>${s[li]}</h1><div class="ph"><img src="${img(path.join(raw, size === "play" ? "android" : "ios", s[0] + ".png"))}"></div>`);
      await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: path.join(dir, s[0] + ".png"), type: "png" });
    }
  }
  await page.setViewportSize({ width: 1024, height: 500 });
  for (const [lang, t] of [["sv", "Se var gänget är ikväll"], ["en", "See where your crew is tonight"]]) {
    await page.setContent(`<style>${css()}body{background:linear-gradient(110deg,#1b2a66 0,#0a0f1c 70%);display:flex;align-items:center;gap:56px;padding:0 72px}img{width:236px;height:236px;border-radius:52px}b{display:block;font:400 76px/1.1 BO;color:#f5a623}span{display:block;margin-top:18px;font:600 40px/1.25 CP;color:#fff}</style><img src="${img(path.join(WWW, "icons/icon-512.png"))}"><div><b>PintsNow</b><span>${t}</span></div>`);
    await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: path.join(OUT, lang, "play-feature.png") });
  }
  await ctx.close();
}

(async () => {
  const raw = path.join(OUT, "raw"); ["ios", "android"].forEach((o) => fs.mkdirSync(path.join(raw, o), { recursive: true }));
  const srv = spawn("python3", [E2E + "serve.py", PORT, WWW], { stdio: "ignore", env: Object.assign({}, process.env, { PN_TARGET: "staging" }) });
  let browser, code = 0;
  try {
    await new Promise((r) => setTimeout(r, 1200));
    browser = await chromium.launch(launchOpts(["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]));
    const r = await screens(browser, raw, "ios"), a = await screens(browser, raw, "android"); await compose(browser, raw, r.done);
    r.bad += a.bad; code = r.bad ? 1 : 0; console.log("store-shots: " + r.done.length + " screens, " + r.bad + " with a text that must not show · " + OUT);
  } catch (e) { code = 1; console.log("FAIL", e && e.stack || e); } finally { if (browser) await browser.close(); srv.kill(); }
  process.exit(code);
})();
