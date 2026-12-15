// sweepI-pw.js — lane sweepI (15 Dec 2026, PLAN G28 G30 B7; G29 = durations, G31 = ownerfix-pw test fix, no check here). Mocked Supabase.
//   night  G30: Min kväll says only information: no "Uppdraget pågår: N avklarade", no "per timme" tile; the olglas / news-gt
//               "uppdrag utfört" / "avklarade" lines are gone (source check)
//   live   G28: LIVE is red on Lucia once the chaos alert is closed; amber only while the ticker is in the KAOS state (pnds.css)
//   plus   B7: at 360 px the chat mic + camera sit behind ONE "+" (44 px); at 390 / 428 they stay in the row; the map "i" has no ring
// Old code: night, plus and the "i" ring FAIL (checked on big-update ec6abbd1). 360 / 390 / 428 px Chromium, or iPhone 13 Pro Max (wk).
// Usage: node sweepI-pw.js <port> [wk|-] [part,part] [shot-tag]     (shot-tag: save pictures to $S/lanes/sweepI-shots/<tag>-<w>-*.png)
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const pw = require("playwright");
const fs = require("fs");
const path = require("path");
const WK = process.argv[3] === "wk";
const PARTS = (process.argv[4] && process.argv[4] !== "-" ? process.argv[4] : "night,live,plus").split(",");
const TAG = process.argv[5] || "";
const SHOTS = (process.env.SHOTS_DIR || require("./env.js").OUT + "sweepI-shots").replace(/\/?$/, "/");
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + (WK ? "[wk] " : "") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 500)); };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const iso = (m) => new Date(Date.now() - m * 60e3).toISOString();
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
async function step(name, f) { try { await f(); } catch (e) { fail++; console.log("FAIL " + (WK ? "[wk] " : "") + name + " threw: " + String(e && e.message).split("\n")[0]); } }
const shot = async (page, n, clip) => { if (!TAG) return; fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: SHOTS + TAG + "-" + n + ".png", ...(clip ? { clip } : {}) }).catch(() => {}); };
async function open(browser, vp, o = {}) {
  const { ctx, page } = await ctxFor(browser, vp, o);
  if (WK) await ctx.addInitScript((ua) => { try { Object.defineProperty(navigator, "userAgent", { get: () => ua }); } catch (e) {} }, IPHONE);
  if (o.route) await o.route(page);
  await boot(page);
  await page.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((t) => t.remove()));
  return { ctx, page };
}

(async () => {
  const browser = WK ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: require("./env.js").CHROME });
  if (WK) {   // WebKit: page.route does not see the service worker's requests (the mocks were skipped: "Kunde int' hämta loggen"); same fix as sweep13c-pw.js
    const orig = browser.newContext.bind(browser);
    browser.newContext = (o) => orig(Object.assign({}, o, { serviceWorkers: "block" }));
  }
  try {
    // ---------- G30: Min kväll texts ----------
    if (PARTS.includes("night")) await step("night", async () => {
      const log = { v: 1, night: iso(0), evening: iso(0).slice(0, 10), tonight: true, source: "log", nights: [],
        stats: { drinks: 6, first_at: iso(190), last_at: iso(1), per_hour: 1.9, bars: 2, kinds: { beer: 6 }, hours: [] },
        items: [190, 150, 100, 60, 20, 1].map((m) => ({ at: iso(m), kind: "beer", bar: "Pitchers", ghost: false })) };
      const { ctx, page } = await open(browser, { width: 390, height: 844 }, { route: async (p) => { await p.route(/rest\/v1\/rpc\/my_night_log\b/, (r) => J(r, log)); } });
      for (let i = 0; i < 12; i++) {   // the lead line is picked at random: look at many draws
        await page.evaluate(() => window.NIGHTLOG.open("n" + Math.random()));
        await page.waitForFunction(() => document.querySelectorAll("#sheet-body .nl-it").length >= 2, null, { timeout: 8000 }).catch(() => {});
        await wait(page, 150);
        const t = await page.evaluate(() => { const r = document.querySelector("#sheet-body .nl"); return { lead: (r.querySelector(".nl-lead") || {}).textContent || "", all: r.textContent, tiles: r.querySelectorAll(".nl-stat").length }; });
        const bad = /uppdrag|avklarad|mission|zero regrets|noll i ångern|per timme|per hour/i.test(t.lead + " " + t.all);
        if (bad || t.tiles !== 3 || !/\b6\b/.test(t.lead)) { ok("G30 Min kväll: neutral lead with the count, 3 tiles, no pace tile (draw " + i + ")", false, t); break; }
        if (i === 11) ok("G30 Min kväll: 12 draws, every lead is plain information with the count (6), 3 tiles, no 'per timme' / 'uppdrag' / 'avklarade'", true);
        if (i === 0) await shot(page, "min-kvall", null);
        await page.evaluate(() => { const s = document.getElementById("sheet-close"); if (s) s.click(); }); await wait(page, 150);
      }
      await ctx.close();
      // source check: no drink line says "mission done / avklarade" (olglas glass toy, group ticker, Min kväll)
      const root = path.join(__dirname, "..", "..", "docs", "js"), bad = [];
      const files = [path.join(root, "nightlog.js"), path.join(root, "olglas.js"), path.join(root, "news-gt.js")];
      for (const dir of fs.readdirSync(path.join(root, "dialekt-packs"))) files.push(path.join(root, "dialekt-packs", dir));
      for (const f of files) { const s = fs.readFileSync(f, "utf8"); [/Uppdraget pågår/, /öl avklarade/, /Uppdraget utfört/, /Torrlägg skärmen/, /Mission complete, corporal/, /Mission running/, /noll i ångern/, /per_hour/].forEach((re) => { if (re.test(s)) bad.push(path.basename(f) + " " + re); }); }
      ok("G30 source: none of the old 'uppdrag / avklarade / per timme' drink lines is left", bad.length === 0, bad);
    });

    // ---------- G28: LIVE red ----------
    if (PARTS.includes("live")) await step("live", async () => {
      const { ctx, page } = await open(browser, { width: 390, height: 844 });
      await page.evaluate(() => { const x = document.getElementById("chaos-close"), c = document.getElementById("chaos"); if (x && c && !c.hidden) x.click(); });
      await page.waitForFunction(() => { const t = document.querySelector(".ticker"); return !t || (!t.classList.contains("pn-kaos") && !t.classList.contains("pn-held")); }, null, { timeout: 6000 }).catch(() => {});
      const base = await page.evaluate(() => getComputedStyle(document.getElementById("tk-live")).backgroundColor);
      ok("G28 LIVE is red when the ticker is not in the KAOS / held state", base === "rgb(200, 32, 42)", base);
      await ctx.close();
    });

    // ---------- B7: chat "+" at 360 px, map "i" without a ring ----------
    if (PARTS.includes("plus")) for (const w of [360, 390, 428]) await step("plus-" + w, async () => {
      const { ctx, page } = await open(browser, { width: w, height: w === 360 ? 780 : w === 390 ? 844 : 926 });
      await shot(page, w + "-map");
      const at = await page.evaluate(() => { const b = document.getElementById("btn-attrib"), s = b && b.querySelector(":scope > span"), r = b && b.getBoundingClientRect();
        const c = s && s.querySelector("svg circle:first-of-type"), g = s && s.querySelector("svg");
        return s ? { bw: getComputedStyle(s).borderTopWidth, bs: getComputedStyle(s).boxShadow, ring: !!c && getComputedStyle(c).display !== "none", glyph: !!g, tap: Math.round(r.width), x: Math.max(0, r.left - 12), y: Math.max(0, r.top - 12) } : null; });
      ok("B7 " + w + " px: the map 'i' has no ring (no border, no ring shadow, the icon circle is hidden), still a 44 px tap area", !!at && parseFloat(at.bw) === 0 && !/0px 0px 0px 1px/.test(at.bs) && !at.ring && at.glyph && at.tap >= 44, at);
      if (at) await shot(page, w + "-info-i", { x: at.x, y: at.y, width: 80, height: 80 });
      await page.evaluate(() => window.SOCIAL && SOCIAL.openChat({ id: "11111111-2222-3333-4444-555555555555", name: "Ludvika Lager" })); await wait(page, 1800);
      await page.evaluate(() => {   // the mic and the camera come late (server checks): put them in so the check does not wait for them
        const r = document.querySelector("#sheet-body .chat-input"); if (!r) return;
        if (!r.querySelector(".af-mic")) { const m = document.createElement("button"); m.type = "button"; m.className = "af-mic"; m.textContent = "mic"; m.setAttribute("aria-label", "mic"); r.insertBefore(m, r.lastChild); }
        if (!r.querySelector(".ph-btn")) { const m = document.createElement("button"); m.type = "button"; m.className = "ph-btn"; m.textContent = "cam"; m.setAttribute("aria-label", "cam"); r.insertBefore(m, r.lastChild); }
      }); await wait(page, 300);
      const st = () => page.evaluate(() => { const r = document.querySelector("#sheet-body .chat-input"); if (!r) return null;
        const q = (s) => { const e = r.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(), cs = getComputedStyle(e); return { w: Math.round(b.width), h: Math.round(b.height), vis: cs.display !== "none" && b.width > 0, top: Math.round(b.top), left: Math.round(b.left) }; };
        const f = r.querySelector(".inp, input, textarea").getBoundingClientRect();
        return { plus: q(".ck-plus"), mic: q(".af-mic"), cam: q(".ph-btn"), field: Math.round(f.width), open: r.classList.contains("ck-more"), row: Math.round(r.getBoundingClientRect().top), vw: innerWidth, over: document.documentElement.scrollWidth > innerWidth + 1 }; });
      let s = await st();
      await shot(page, w + "-chat");
      if (w === 360) {
        ok("B7 360 px: ONE '+' (44 px) is in the row; mic and camera are hidden", !!s && !!s.plus && s.plus.vis && s.plus.w >= 44 && s.plus.h >= 44 && s.mic && !s.mic.vis && s.cam && !s.cam.vis, s);
        await page.evaluate(() => document.querySelector("#sheet-body .chat-input .ck-plus").click()); await wait(page, 200);
        s = await st(); await shot(page, w + "-chat-open");
        ok("B7 360 px: tap '+' = the mic and the camera show, 44 px each, above the row, not over the '+'", !!s && s.open && s.mic.vis && s.cam.vis && s.mic.w >= 44 && s.cam.w >= 44 && s.mic.h >= 44 && s.mic.top < s.row && s.cam.top < s.row && s.cam.left > s.mic.left, s);
        await page.evaluate(() => document.querySelector("#sheet-body .chat-input .ck-plus").click()); await wait(page, 200);
        s = await st();
        ok("B7 360 px: tap '+' again = hidden again; no sideways scroll", !!s && !s.open && !s.mic.vis && !s.cam.vis && !s.over, s);
      } else {
        ok("B7 " + w + " px: no '+'; mic and camera stay in the row", !!s && (!s.plus || !s.plus.vis) && s.mic.vis && s.cam.vis && !s.over, s);
      }
      await ctx.close();
    });
  } finally { await browser.close(); }
  console.log("\nsweepI: " + pass + " pass, " + fail + " fail");
  process.exit(fail ? 1 : 0);
})();
