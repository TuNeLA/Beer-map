// rewards-pw.js — lane rewards (1 Jan 2027): "Ditt 2026" and no reward for the glass. Mocked Supabase, raster map (no token).
// usage: node rewards-pw.js <port> [parts, comma list] [wk = WebKit as an iPhone 13 Pro Max]      pictures: out/ui1-shots/rw-<nn>-<what>-<after>.png
//   door   1 January: my profile shows the door "Ditt 2026" on the first screen, the tile counts 2026, and every way to "the year" opens 2026
//   late   31 January: the message comes by itself, once, and opens 2026. 1 February: no door, the card counts this year
//   glass  a beer: no points message and no buzz for points after it
//   rank   the card "Befordrad!": its funny line is not about drinking more
//   mock   only with tests/e2e/old/ (a throw-away commit): one picture for the owner, C5 + C6 + C9 now and as a proposal
// With tests/e2e/old/docs/… (old copies of the changed files, only in a throw-away commit) the same pictures come from the old code too (…-before.png).
const H = require("./d2-helpers.js"), { chromium, webkit } = require("playwright"), fs = require("fs"), path = require("path"), { OUT, CHROME } = require("./env.js");
const ONLY = (process.argv[3] || "").split(",").filter((x) => x && x !== "wk"), WK = process.argv.includes("wk"), DIR = path.join(OUT, "ui1-shots"), OLD = path.join(__dirname, "old", "docs"); fs.mkdirSync(DIR, { recursive: true });
const { wait, settle } = H, js = H.clickJS, J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
let pass = 0, fail = 0;
const ok = (m, c, x) => { console.log((c ? "PASS " : "FAIL ") + (WK ? "[wk] " : "") + m + (c || x === undefined ? "" : " " + JSON.stringify(x).slice(0, 700))); c ? pass++ : fail++; };
const FACE = { v: 2, sk: 11, fs: 2, ey: 0, br: 6, mt: 0, hr: 4, hc: 11, fh: 2, gl: 3, up: 1, uc: 0, bg: 6, ns: 4 };
const Y26 = { nights: 31, beers: 96, others: 11, bars: 9, towns: 3, home_nights: 27, skal_given: 21, skal_got: 16, fav_bar_id: "n3472634175", fav_bar_name: "Pitchers", fav_bar_nights: 12, best_evening: "2026-08-14", best_bars: 3, top_type: "lager", top_type_n: 40, title: "Löjtnant Lager" };
const bars = ["Pitchers", "La Parma", "Bishops Arms", "Harrys", "Sankta Clara", "O'Learys"].map((n, i) => ({ bar_id: "b" + i, name: n, town: i < 4 ? "Ludvika" : "Borlänge", nights: 6 - i, first_at: "2026-10-1" + i + "T20:00:00Z" }));
const M = (m, c) => ({ medal: m, earned_at: "2026-12-05T21:00:00Z", count: c || 1 });
const MEDALS = [M("m1"), M("m10"), M("pluton"), M("krogrunda", 3), M("stammis"), M("hemvarn", 4), M("fortrupp", 2), M("radio"), M("vatten", 6), M("samman"), M("het", 3), M("medevac")];

// open the app at a Swedish time. o.old = the old code, o.change = {file: (text) => text} for the proposal. S.beer = 1: the next answer of my_meriter has +5 for a beer
async function open(b, iso, o = {}) {
  const { ctx, page } = await H.ctxFor(b, WK ? { width: 428, height: 926 } : { width: 390, height: 844 }, { noSW: true, ua: WK ? "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1" : undefined });
  await ctx.addInitScript((at) => {
    const R = Date, off = at - R.now(); function D(...a) { return new.target ? Reflect.construct(R, a.length ? a : [R.now() + off], new.target) : new R(R.now() + off).toString(); }
    Object.setPrototypeOf(D, R); D.prototype = R.prototype; D.now = () => R.now() + off; window.Date = D;
    window.__buzz = []; try { Object.defineProperty(navigator, "vibrate", { configurable: true, value: (p) => (window.__buzz.push(p), true) }); } catch (e) {}
    try { localStorage.setItem("olnu.figHi", "1"); if (!localStorage.getItem("olnu.merLast")) localStorage.setItem("olnu.merLast", "40"); } catch (e) {}
  }, Date.parse(iso));
  const S = { calls: [], errs: [], beer: 0 }, year = +iso.slice(0, 4);
  await page.route(/rest\/v1\/rpc\/(\w+)$/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let p = {}; try { p = JSON.parse(r.request().postData() || "{}"); } catch (e) {} S.calls.push([fn, p]);
    if (fn === "my_wrapped") { const y = year - (p.p_offset | 0); return J(r, p.p_kind === "year" ? Object.assign({ kind: "year", from: y + "-01-01", nights: 0 }, y === 2026 ? Y26 : y === 2027 && o.nights ? { nights: o.nights, bars: 1, fav_bar_name: "Pitchers", fav_bar_nights: o.nights } : {}) : { kind: "month", from: "2026-12-01", nights: 6, bars: 3, title: "Löjtnant Lager" }); }
    if (fn === "my_avatar") return J(r, { v: 1, spec: FACE, seed: "5e3a91c0", facts: { r: 8, mer: 103, m: ["m1"] } });
    if (fn === "my_passport") return J(r, { v: 1, bars });
    if (fn === "my_medals") return J(r, MEDALS);
    if (fn === "my_stats") return J(r, { total: 43, week: 6, meriter: 103, title: "Löjtnant Lager" });
    if (fn === "my_meriter") { const e = S.beer === 1 ? [{ id: 42, kind: "drink", pts: 5 }] : []; if (S.beer) S.beer = 2; return J(r, { v: 1, meriter: S.beer ? 108 : 103, tonight: 1, rank: "Löjtnant Lager", last_id: S.beer ? 42 : 40, events: e }); }
    return r.fallback();
  });
  const from = (f) => (o.old && fs.existsSync(path.join(OLD, f)) ? path.join(OLD, f) : path.join(__dirname, "../../docs", f));
  await page.route((u) => /\.(js|css)$/.test(u.pathname) && ((o.old && fs.existsSync(path.join(OLD, u.pathname))) || !!(o.change && o.change[path.basename(u.pathname)])), (r) => {
    const f = new URL(r.request().url()).pathname, c = o.change && o.change[path.basename(f)], t = fs.readFileSync(from(f), "utf8");
    return r.fulfill({ status: 200, contentType: /css$/.test(f) ? "text/css" : "application/javascript", body: c ? c(t) : t });
  });
  page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) S.errs.push(e.message.slice(0, 200)); });
  await H.boot(page); page.S = S; return { ctx, page, S };
}
const shot = (page, n, old) => page.screenshot({ path: path.join(DIR, "rw-" + n + (old ? "-before" : "-after") + (WK ? "-wk" : "") + ".png") });
const prof = async (page) => { await page.evaluate(() => window.PN.showSettings("p")); await page.waitForSelector("#sheet-body .pf-tile", { timeout: 9000 }).catch(() => {}); await settle(page, 1800); };
// what the person reads after a tap: the full-screen story (js/after2.js) or the sheet
const reads = (page) => page.evaluate(() => { const a = document.querySelector(".a2:not([hidden])"), s = document.getElementById("sheet"); return a ? (a.getAttribute("aria-label") || "") + " " + a.innerText : s && !s.hidden ? s.innerText : ""; });
const story = async (page, sel) => { await js(page, sel); await page.waitForFunction(() => { const a = document.querySelector(".a2:not([hidden])"), s = document.getElementById("sheet-title"); return a || (s && /20\d\d|Wrapped|Tillbakablick ·|Ditt/.test(s.textContent)); }, null, { timeout: 8000 }).catch(() => {}); await settle(page, 1500); return reads(page); };
const close = async (page) => { await page.evaluate(() => { const a = document.querySelector(".a2:not([hidden])"); if (a && window.AFTER2 && AFTER2.closeStory) AFTER2.closeStory(); else document.getElementById("sheet-close").click(); }); await settle(page, 900); };
const is26 = (t) => /2026/.test(t) && !/2027/.test(t) && !/Ingen (utekväll|kväll ute)/.test(t);
const card = (page) => page.evaluate(() => { const d = document.querySelector("#sheet-body .pf-wrap"), r = d && d.getBoundingClientRect(), t = [...document.querySelectorAll("#sheet-body .pf-tile")].map((x) => x.innerText.replace(/\s+/g, " ").trim()), f = document.querySelector("#sheet-body .pf-fav"); return { door: d ? d.innerText.replace(/\s+/g, " ").trim() : "", top: r && Math.round(r.top), bottom: r && Math.round(r.bottom), h: d && d.offsetHeight, vh: innerHeight, tiles: t, fav: f ? f.innerText : "" }; });
const noErr = (page, w) => ok(w + ": no error in the page", page.S.errs.length === 0, page.S.errs);

const parts = {
  async door(b) {
    if (fs.existsSync(OLD)) {   // pictures of the old code
      const { ctx, page } = await open(b, "2027-01-01T14:00:00+01:00", { old: 1 }); await prof(page); await shot(page, "01-profile", 1);
      await story(page, '#sheet-body .pf-tile[data-pf="year"]'); await shot(page, "02-the-tile", 1); await close(page); await prof(page);
      await page.evaluate(() => { const r = document.querySelector("#sheet-body .pn-pf"); if (r) r.scrollIntoView({ block: "center" }); }); await wait(page, 400); await shot(page, "03-rows", 1); await ctx.close();
    }
    const { ctx, page } = await open(b, "2027-01-01T14:00:00+01:00"); await prof(page); await shot(page, "01-profile");
    const c = await card(page);
    ok("1 January: the door 'Ditt 2026' stands on the first screen of my profile, 44 px or higher", /^Ditt 2026/.test(c.door) && c.bottom <= c.vh && c.h >= 44, c);
    ok("1 January: the card counts 2026 (31 nights, Pitchers), not an empty 2027", c.tiles.some((t) => /31 kvällar 2026/.test(t)) && /Stamkrog 2026: Pitchers/.test(c.fav) && !c.tiles.some((t) => /i år/.test(t)), c);
    let t = await story(page, "#sheet-body .pf-wrap"); await shot(page, "02-the-story"); ok("the door opens 2026, and it stays open", is26(t) && /Ditt 2026|Ditt år/.test(t), t.slice(0, 200));
    await page.goBack(); await settle(page, 900); ok("Android back closes the story, the app stays", await page.evaluate(() => !document.querySelector(".a2:not([hidden])") && !!document.getElementById("map")), await reads(page));
    await prof(page); t = await story(page, '#sheet-body .pf-tile[data-pf="wrap"]'); await shot(page, "02-the-tile"); ok("the tile '31 kvällar 2026' opens 2026", is26(t), t.slice(0, 200)); await close(page);
    await prof(page); await page.evaluate(() => { const r = document.querySelector("#sheet-body .pn-pf"); if (r) r.scrollIntoView({ block: "center" }); }); await wait(page, 400); await shot(page, "03-rows");
    await js(page, "#sheet-body .pf-back-row"); await settle(page, 900); await shot(page, "03b-look-back");
    const rows = await page.evaluate(() => [...document.querySelectorAll("#sheet-body .pf-back")].map((x) => x.innerText.trim())); ok("'Tillbakablick' has 'Ditt 2026' as the first row", rows[0] === "Ditt 2026" && rows.length >= 3, rows);
    const extra = await page.evaluate(() => [...document.querySelectorAll("#sheet-body > *")].filter((e) => e.offsetHeight && !e.querySelector(".pf-back")).map((e) => e.innerText.slice(0, 60))); ok("'Tillbakablick' has only its rows (no 'Konto & Swish, Logga ut' from Profil under them)", extra.length === 0, extra);
    t = await page.evaluate(() => { const e = [...document.querySelectorAll("#sheet-body .pf-back")].pop(); e.click(); return e.innerText; }); await page.waitForTimeout(600); await settle(page, 1500); const r = await reads(page);
    ok("'" + t.trim() + "' before the first night of 2027 opens 2026, never an empty year", is26(r), r.slice(0, 200));
    noErr(page, "door"); await ctx.close();
  },
  async late(b) {
    if (fs.existsSync(OLD)) { const { ctx, page } = await open(b, "2027-01-01T14:00:00+01:00", { old: 1 }); await page.waitForFunction(() => /Wrapped/.test(document.getElementById("toasts").textContent), null, { timeout: 20000, polling: 200 }).catch(() => {}); await shot(page, "04-message", 1); await ctx.close(); }
    { const { ctx, page } = await open(b, "2027-01-31T14:00:00+01:00", { nights: 3 });
      const seen = await page.waitForFunction(() => [...document.querySelectorAll("#toasts .toast, #toasts > *")].some((x) => /2026/.test(x.textContent)), null, { timeout: 30000, polling: 200 }).then(() => true, () => false);
      await shot(page, "04-message"); ok("31 January: the message about 2026 comes by itself", seen);
      const t = await page.evaluate(() => { const e = [...document.querySelectorAll("#toasts .toast, #toasts > *")].find((x) => /2026/.test(x.textContent)), a = e && e.querySelector("button, .toast-act"); if (a) a.click(); return !!a; }); await page.waitForTimeout(800); await settle(page, 1500);
      ok("its button opens 2026", t && is26(await reads(page)), (await reads(page)).slice(0, 200)); ok("it is noted, so it comes once", await page.evaluate(() => localStorage.getItem("olnu.afWrapped")) === "2027-1");
      await close(page); await prof(page); const c = await card(page); ok("31 January: the door is still there", /^Ditt 2026/.test(c.door), c); noErr(page, "late"); await ctx.close(); }
    { const { ctx, page } = await open(b, "2027-02-01T14:00:00+01:00", { nights: 3 }); await prof(page); const c = await card(page); await shot(page, "05-february");
      ok("1 February: no door, the card counts this year", !c.door && c.tiles.some((t) => /3 kvällar i år/.test(t)), c); await ctx.close(); }
  },
  async glass(b) {
    const run = async (old) => {
      const { ctx, page, S } = await open(b, "2026-12-12T21:00:00+01:00", { old });
      await page.evaluate(() => { window.__buzz.length = 0; window.__said = []; new MutationObserver(() => [...document.querySelectorAll("#toasts > *")].forEach((x) => window.__said.push(x.textContent))).observe(document.getElementById("toasts"), { childList: true, subtree: true }); });
      S.beer = 1; await page.evaluate(() => window.MERITER.onBeerAccepted());
      // the old code buzzes 1.4 s after the answer, or up to 9 s later while another message stands there
      await page.waitForFunction(() => window.__buzz.some((p) => JSON.stringify(p) === "[30,30,30]"), null, { timeout: old ? 16000 : 9000, polling: 200 }).catch(() => {});
      const r = await page.evaluate(() => ({ buzz: window.__buzz.filter((p) => JSON.stringify(p) === "[30,30,30]").length, said: window.__said.filter((t) => /\+\d+ (merit|poäng)/i.test(t)) })); r.told = S.beer === 2;
      noErr(page, "glass" + (old ? " (old code)" : "")); await ctx.close(); return r;
    };
    if (fs.existsSync(OLD)) console.log("NOTE old code after a beer: " + JSON.stringify(await run(1)));
    const r = await run(0); ok("a beer: no points message and no buzz for points (the phone did ask for the points)", r.told && r.buzz === 0 && r.said.length === 0, r);
  },
  async rank(b) {
    if (WK) return;
    // all lines except one count as "seen", so the card takes that one: on the old code the joke about ten minutes between beers
    const card = async (old, i) => { const { ctx, page } = await open(b, "2026-12-12T21:00:00+01:00", { old }); await page.evaluate((i) => { const n = window.MEDALS.LEVEL_LINES.length; localStorage.setItem("olnu.lvlSeen", JSON.stringify([...Array(n).keys()].filter((x) => x !== i))); window.MEDALS.levelUp("Fänrik Folköl", "Löjtnant Lager", 103); }, i);
      await page.waitForSelector(".mx-pop .mx-line", { timeout: 20000 }).catch(() => {}); await settle(page, 1200); await shot(page, "06-rank-card", old); const t = await page.evaluate(() => (document.querySelector(".mx-pop .mx-line") || {}).textContent || ""); await ctx.close(); return t; };
    if (fs.existsSync(OLD)) console.log("NOTE old rank card: " + await card(1, 35));
    const t = await card(0, 28); ok("the rank card has a funny line, not about drinking", t.length > 8 && !/törst|dryckesegenskap|kall öl|ölaura|mellan ölen känns|ta en öl/i.test(t), t);
  },
  async mock(b) {
    if (!fs.existsSync(OLD) || WK) return;
    const OLDS = "{ kung: 1, liga: 1, uggla: 1, dagsljus: 1, tisdag: 1, spoke: 1, sidospar: 1, sommelier: 1 }", change = {
      "medals.js": (t) => t.replace(/function storeHidden\(id\) \{[^\n]*\}/, "var OLDM = " + OLDS + "; function storeHidden(id) { return id === 'het' || id === 'medevac' || !!(BEER_COUNT[id] && window.OLNU_STORE); }")
        .replace("if (!m || !window.OLNU_STORE) return m;", "if (!m) return m;").replace("return (!c[6] || m[c[0]]) && !storeHidden(c[0]);", "return (m[c[0]] || (!c[6] && !OLDM[c[0]])) && !storeHidden(c[0]);")
        .replace("if (m[c[0]] || c[6] || storeHidden(c[0])) return;", "if (m[c[0]] || c[6] || OLDM[c[0]] || storeHidden(c[0])) return;").replace(/\(o\.total != null \? L\(" · "[^)]*\)[^)]*\)[^)]*\) : ""\)/, '""'),
      "profile.js": (t) => t.replace(/    if \(st\) tiles\.push\(tile\("total"[^\n]*\n/, "") };
    const crop = {}, ring = (page, q) => page.evaluate((q) => { const e = [...document.querySelectorAll(q)]; e.forEach((x) => { x.style.outline = "3px solid #ff5a5a"; x.style.outlineOffset = "-3px"; x.style.setProperty("border-radius", "14px", "important"); }); return e.length; }, q);
    for (const k of ["now", "new"]) {
      const { ctx, page } = await open(b, "2026-12-12T15:00:00+01:00", k === "new" ? { change } : {});
      await prof(page); if (k === "now") await ring(page, '#sheet-body .pf-tile[data-pf="total"]'); crop[k + 1] = (await (await page.$("#sheet-body .pf-hero")).screenshot()).toString("base64");
      await page.evaluate(() => window.MEDALS.showMine()); await page.waitForSelector("#sheet-body .uni-ribbon .rb", { timeout: 9000 }).catch(() => {}); await settle(page, 1800);
      await page.evaluate(() => { document.getElementById("sheet-body").scrollTop = 0; const t = [...document.querySelectorAll(".uni-box *")].find((x) => /drycker totalt/.test(x.textContent) && !x.children.length); const u = document.querySelector(".uni-sub"); if (u) u.style.padding = "9px 0"; if (t) t.innerHTML = t.textContent.replace(/ · (\d+ drycker totalt)/, ' · <span style="outline:3px solid #ff5a5a;outline-offset:3px;border-radius:6px">$1</span>'); });
      crop[k + 4] = (await (await page.$("#sheet-body .uni-sub")).screenshot()).toString("base64");
      if (k === "now") await page.evaluate(() => { const r = [...document.querySelectorAll(".uni-ribbon .rb, .uni-ribbon [data-md]")].filter((x) => /^(het|medevac)$/.test(x.getAttribute("data-md") || "")); r.forEach((x) => { x.style.outline = "3px solid #fff"; x.style.outlineOffset = "-3px"; x.style.zIndex = 2; }); });
      crop[k + 2] = (await (await page.$("#sheet-body .uni-ribbon")).screenshot()).toString("base64");
      const t = await page.evaluate(() => { const a = [...document.querySelectorAll("#sheet-body .medal")], i = a.findIndex((x) => /Kom hem säkert/.test(x.textContent)); if (i < 0) return null; a[i].scrollIntoView({ block: "start" }); const s = document.getElementById("sheet-body"); s.scrollTop -= 20; return a.slice(i, i + 5).map((x) => x.innerText.replace(/\s+/g, " ")); });
      if (k === "now") await page.evaluate(() => [...document.querySelectorAll("#sheet-body .medal")].filter((x) => /Dagsljus|Nattugglan|Tisdagst/.test(x.textContent)).forEach((x) => { x.style.outline = "3px solid #ff5a5a"; x.style.outlineOffset = "-5px"; x.style.borderRadius = "14px"; }));
      await wait(page, 500); const q = await page.evaluate(() => { const a = [...document.querySelectorAll("#sheet-body .medal")], i = a.findIndex((x) => /Kom hem säkert/.test(x.textContent)), r = a[i].getBoundingClientRect(), e = a[i + 3].getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: e.bottom - r.top }; });
      crop[k + 3] = (await page.screenshot({ clip: q })).toString("base64"); console.log("NOTE mock " + k + ": " + JSON.stringify(t)); ok("mock " + k + ": the page works", page.S.errs.length === 0 && !!t, page.S.errs); await ctx.close();
    }
    const font = (w, f) => "@font-face{font-family:CP;font-weight:" + w + ";src:url(data:font/woff2;base64," + fs.readFileSync(path.join(__dirname, "../../docs/fonts", f)).toString("base64") + ")}";
    const pg = await (await b.newContext({ viewport: { width: 900, height: 1200 }, deviceScaleFactor: 2 })).newPage(), img = (s) => '<img src="data:image/png;base64,' + s + '">';
    const row = (n, t, s, keys) => "<section><h2><i>" + n + "</i>" + t + "</h2><p>" + s + '</p><div class="g">' + ["now", "new"].map((k) => "<figure><figcaption>" + (k === "now" ? "Now" : "Proposal") + "</figcaption>" + keys.map((x) => img(crop[k + x])).join("") + "</figure>").join("") + "</div></section>";
    await pg.setContent("<style>" + font(400, "chakra-petch-400-latin.woff2") + font(600, "chakra-petch-600-latin.woff2") + "body{margin:0;background:#0a0f1c;color:#eef0ec;font:400 21px/30px CP,sans-serif;width:900px}main{padding:32px}h1{font:600 34px/42px CP;margin:0 0 20px}section{background:#121a2a;border-radius:20px;padding:24px;margin:0 0 20px}h2{font:600 25px/34px CP;margin:0;display:flex;gap:12px;align-items:center}h2 i{flex:none;font-style:normal;display:grid;place-items:center;width:36px;height:36px;border-radius:50%;background:#f5a623;color:#241300;font-size:20px}p{margin:6px 0 16px 48px;color:#c9d0cd}.g{display:grid;grid-template-columns:1fr 1fr;gap:24px;align-items:start}figure{margin:0;display:grid;gap:12px;justify-items:center}figcaption{justify-self:start;font-weight:600;color:#c9d0cd}figure:last-child figcaption{color:#4fe08f}img{max-width:100%;display:block;border-radius:12px}</style><main><h1>No reward for the glass: 3 questions, yes or no</h1>" +
      row(1, "Take away the number of drinks?", "From your profile and from under your rank. It stays in Mina kvällar, where only you see it.", [1, 4]) + row(2, "Hide the red medals for 5 and 10 drinks in one night?", "Today your whole group sees them. The other medals stay.", [2]) +
      row(3, "Stop the 6 medals for when and what you drink?", "Before 16, after 01, on a Tuesday, in secret, 5 kinds of beer, other alcohol. If you have one, you keep it.", [3]) + "</main>");
    await wait(pg, 800); await (await pg.$("main")).screenshot({ path: path.join(DIR, "rw-10-three-questions.png") });
  },
};
(async () => {
  const b = await (WK ? webkit : chromium).launch(WK ? {} : { executablePath: CHROME, args: ["--no-sandbox"] });
  for (const k of Object.keys(parts)) if (!ONLY.length || ONLY.includes(k)) { try { await parts[k](b); } catch (e) { ok(k + ": the part ran to its end", false, String(e && e.stack || e).slice(0, 600)); } }
  await b.close(); console.log("\nrewards: " + pass + " pass, " + fail + " fail"); process.exit(fail ? 1 : 0);
})();
