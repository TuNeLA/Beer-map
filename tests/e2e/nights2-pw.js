// nights2-pw.js — lane nights2 (13 Dec 2026, /home/claude/pintsnow-ops/audit/logs2.md items 1 + 4).
//   1. The 1st drink of the night of a person WITHOUT a group: ONE calm card "Vem är du ute med?" (js/firstnight.js):
//      create a group → the invite sheet (join.js), "Jag har en kod" → the join form, "Jag är själv" / ✕ → closed;
//      the push question in the card (only where web push works). It replaces the other answers of the tap: no
//      "Vilken sort?" strip, no "Öl nr 1" toast. Max once per 7 days, max 2 times per phone. People in a group: no card.
//   4. The in-app list: Grupper → Inkorg shows "Missade notiser" (my_ntf_feed: what push held back); the red count has them.
// Mocked Supabase (ds-helpers), 390 x 844 (+ 360 x 740 pictures). Usage: node nights2-pw.js <port> [wk]  (wk = WebKit, iPhone UA)
// Pictures: SHOTS=<dir> (optional). Every check marked [bug] FAILS on 21a058f (big-update before this lane) and PASSES now.
const { ctxFor, boot, wait } = require("./ds-helpers.js");
const pw = require("playwright");
const WK = process.argv[3] === "wk";
const SHOTS = process.env.SHOTS ? process.env.SHOTS.replace(/\/?$/, "/") : "";
if (SHOTS) require("fs").mkdirSync(SHOTS, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
let pass = 0, fail = 0;
const ok = (n, c, i) => { console.log(c ? "PASS" : "FAIL", n, c || i === undefined ? "" : JSON.stringify(i).slice(0, 600)); c ? pass++ : fail++; };
const tag = WK ? "wk-" : "";
const shot = async (page, n) => { if (SHOTS) await page.screenshot({ path: SHOTS + tag + n + ".png" }); };
const GROUPS = [{ id: "11111111-2222-3333-4444-555555555555", name: "Ludvika Lager", code: "ABC234", member_count: 4, active_count: 3 }];
const FEED = [
  { id: 3, kind: "ute", title: "Lisa är ute", body: "Pitchers · kl 21:40", url: "/", why: "ute1", at: new Date(Date.now() - 50 * 60e3).toISOString(), seen: false },
  { id: 2, kind: "digest", title: "Oskar checkade in", body: "kl 21:10 · Ludvika Lager", url: "/", why: "week", at: new Date(Date.now() - 80 * 60e3).toISOString(), seen: false },
  { id: 1, kind: "ute", title: "Nisse är ute", body: "La Parma · kl 20:05", url: "/", why: "cap", at: new Date(Date.now() - 2 * 864e5).toISOString(), seen: true }];

async function open(browser, o = {}) {
  const vp = o.vp || { width: 390, height: 844 };
  const { ctx, page } = await ctxFor(browser, vp, { reduced: o.reduced !== false, ua: WK ? "ios" : undefined });
  const st = page.__fx = { rpcs: [], n: o.first || 1, created: null, seen: 0, groups: o.groups ? GROUPS : [] };
  // the start sheet "Vem går du ut med?" (pnui.js onboarding, once per phone) was seen and closed ("Bara kika runt"):
  // the person this lane is for logs the 1st night alone
  // (+ the one-time beta privacy note was seen: it waits for a calm moment and would only cover the pictures)
  await ctx.addInitScript(() => { try { if (!localStorage.getItem("olnu.pnOb")) localStorage.setItem("olnu.pnOb", String(Date.now() - 864e5)); localStorage.setItem("olnu.logNote", "1"); } catch (e) {} });
  if (o.init) await ctx.addInitScript(o.init);
  page.on("request", (q) => { const m = q.url().match(/rpc\/(\w+)/); if (m) st.rpcs.push(m[1]); });
  await page.route(/rest\/v1\/rpc\/(my_groups|post_beer_v2|create_group|my_ntf_feed|ntf_feed_seen)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    if (fn === "my_groups") return J(r, st.groups);
    if (fn === "create_group") { st.created = b; st.groups = [{ id: "99999999-2222-3333-4444-555555555555", name: b.p_name, code: "QWE234", member_count: 1, active_count: 1 }]; return J(r, st.groups[0]); }
    if (fn === "my_ntf_feed") return J(r, { v: 1, items: o.feed || [] });
    if (fn === "ntf_feed_seen") { st.seen++; return J(r, { ok: true, n: 2 }); }
    const n = st.n++;
    return J(r, { accepted: true, beer_count: n, drinks: n, lat: 60.15, lng: 15.187, precise: true, expires_at: new Date(Date.now() + 6 * 3600e3).toISOString(),
      wait_seconds: 0, undo_until: new Date(Date.now() + 120000).toISOString() });
  });
  page.__errs = []; page.on("pageerror", (e) => page.__errs.push(e.message));
  await boot(page);
  await page.waitForFunction(() => window.PN && PN.s && window.BARSPLUS && window.INBOX, null, { timeout: 15000 }).catch(() => console.log("modules missing"));
  await page.evaluate(() => { document.querySelectorAll("#toasts .toast, .dl-cap").forEach((t) => t.remove()); try { sessionStorage.removeItem("pn.prompted"); } catch (e) {} if (window.PNPROMPT) PNPROMPT._m = null; });
  await wait(page, 300);
  return { ctx, page, st };
}
// a new ÖL! tap: the "Ångra" state of the last tap is over first (a click in it would be an undo), no cooldown
const tap = (page) => page.evaluate(() => {
  try { if (PN.undoSync) PN.undoSync({}); } catch (e) {}
  const n = JSON.parse(localStorage.getItem("olnu.night") || "{}"); if (n.lastTap) { n.lastTap = Date.now() - 3600e3; localStorage.setItem("olnu.night", JSON.stringify(n)); }
  PN.s.lastAcceptAt = 0; document.getElementById("btn-beer").click();
});
const cardInfo = (page) => page.evaluate(() => {
  const c = document.querySelector(".fn2"); if (!c) return { up: false };
  const r = (e) => { const q = e.getBoundingClientRect(); return { l: Math.round(q.left), t: Math.round(q.top), r: Math.round(q.right), b: Math.round(q.bottom), w: Math.round(q.width), h: Math.round(q.height) }; };
  const btns = [...c.querySelectorAll("button")].map((b) => ({ x: b.textContent.trim(), a: b.getAttribute("aria-label"), ...r(b) }));
  const beer = r(document.getElementById("btn-beer"));
  return { up: true, title: (c.querySelector(".fn2-t") || {}).textContent, sub: (c.querySelector(".fn2-s") || {}).textContent, box: r(c), btns, beer,
    role: c.getAttribute("role"), push: !!c.querySelector(".fn2-push"), vw: innerWidth, vh: innerHeight, primary: c.querySelectorAll(".ds-btn-primary").length };
});
const toasts = (page) => page.evaluate(() => [...document.querySelectorAll("#toasts .toast")].map((x) => x.innerText.replace(/\s+/g, " ").trim()).join(" | "));
const stripUp = (page) => page.evaluate(() => { const s = document.querySelector(".bp-strip"); return !!(s && !s.hidden); });

async function card1(browser) {
  // the push question shows only where web push works: make it "default" + supported in both engines, and count enable()
  const init = () => {
    try { Object.defineProperty(window, "Notification", { configurable: true, value: Object.assign(function () {}, { permission: "default", requestPermission: () => Promise.resolve("granted") }) }); } catch (e) {}
    window.addEventListener("DOMContentLoaded", () => setTimeout(() => {
      if (!window.PUSH) return;
      PUSH.supported = () => true; window.__en = 0;
      PUSH.enable = () => { window.__en++; return Promise.resolve("on"); };
    }, 0));
  };
  const { ctx, page, st } = await open(browser, { init });
  await shot(page, "before-tap-map");
  await tap(page);
  await page.waitForSelector(".fn2", { timeout: 8000 }).catch(() => {});
  await wait(page, 1600);   // the strip would come 900 ms after the answer
  const c = await cardInfo(page);
  await shot(page, "after-1st-ol-card");
  ok("[bug] 1st drink of the night, no group: the card 'Vem är du ute med?' shows", c.up && c.title === "Vem är du ute med?" && c.role === "dialog", c);
  ok("[bug] the card is on screen, above ÖL! (never over it), max 460 px wide", c.up && c.box.l >= 0 && c.box.r <= c.vw && c.box.b < c.beer.t && c.box.w <= 460, c);
  ok("[bug] one primary button; every button >= 44 px", c.up && c.primary === 1 && c.btns.every((b) => b.h >= 44 && b.w >= 44), c.btns);
  ok("[bug] buttons: Bjud in gruppen, Jag har en kod, Jag är själv, ✕ Stäng", c.up && ["Bjud in gruppen", "Jag har en kod", "Jag är själv"].every((t) => c.btns.some((b) => b.x === t)) && c.btns.some((b) => b.a === "Stäng"), c.btns);
  ok("[bug] the push question is in the card (push works, not answered)", c.push, c);
  const t1 = await toasts(page), s1 = await stripUp(page);
  ok("[bug] one answer per tap: no 'Vilken sort?' strip, no 'Öl nr' toast", !s1 && !/Öl nr/.test(t1), { s1, t1 });
  const wording = await page.evaluate(() => document.querySelector(".fn2").innerText);
  ok("no drinking push in the card (no count, no cheer)", !/\d|skål|drick|öl nr|nästa/i.test(wording), wording);
  ok("[bug] the prompt slot of this session is taken (no install card / push ask after it)", await page.evaluate(() => sessionStorage.getItem("pn.prompted") === "firstnight"));
  // push
  await page.evaluate(() => document.querySelector(".fn2-pb").click());
  await wait(page, 400);
  const p = await page.evaluate(() => ({ en: window.__en, txt: (document.querySelector(".fn2-push") || {}).innerText || "" }));
  await shot(page, "after-card-push-on");
  ok("[bug] 'Slå på' asks for push (PUSH.enable) and says 'Notiser är på'", p.en === 1 && /Notiser är på/.test(p.txt), p);
  // create a group → the invite sheet
  await page.evaluate(() => document.querySelector(".fn2-inv").click());
  await page.waitForFunction(() => { const s = document.getElementById("sheet"); return s && !s.hidden && document.querySelector(".jn-inv"); }, null, { timeout: 8000 }).catch(() => {});
  await wait(page, 700);
  const g = await page.evaluate(() => ({ card: !!document.querySelector(".fn2"), sheet: !!document.querySelector(".jn-inv"), share: !!document.querySelector(".jn-share"),
    txt: (document.querySelector(".jn-inv") || {}).innerText || "" }));
  await shot(page, "after-invite-sheet");
  ok("[bug] 'Bjud in gruppen' makes the group 'Antons gäng' and opens the invite sheet (QR, code, Dela länk)",
    st.created && st.created.p_name === "Antons gäng" && !g.card && g.sheet && g.share && /QWE234/.test(g.txt), { created: st.created, g });
  await page.evaluate(() => { const b = document.getElementById("sheet-close"); if (b) b.click(); });
  await wait(page, 600);
  ok("no page errors", page.__errs.length === 0, page.__errs);
  await ctx.close();
}

async function cardRules(browser) {
  // a person in a group: no card, the normal answer (strip) stays
  let { ctx, page, st } = await open(browser, { groups: true });
  await tap(page);
  await page.waitForFunction(() => { const s = document.querySelector(".bp-strip"); return s && !s.hidden; }, null, { timeout: 6000 }).catch(() => {});
  const a = { card: (await cardInfo(page)).up, strip: await stripUp(page), g: await page.evaluate(() => localStorage.getItem("olnu.fn2g")) };
  ok("in a group: no card, 'Vilken sort?' strip as before, remembered (no 2nd my_groups ask)", !a.card && a.strip && a.g === "1", a);
  await ctx.close();
  // a sheet is open (e.g. the start sheet): no card on top of it
  ({ ctx, page, st } = await open(browser));
  await page.evaluate(() => { const b = document.getElementById("btn-groups"); if (b) b.click(); });
  await page.waitForFunction(() => !document.getElementById("sheet").hidden, null, { timeout: 8000 }).catch(() => {});
  await tap(page); await wait(page, 1800);
  ok("a sheet is open: no card over it", st.rpcs.includes("post_beer_v2") && !(await cardInfo(page)).up, st.rpcs.slice(-5));
  await ctx.close();
  // not the 1st drink of the night: no card
  ({ ctx, page, st } = await open(browser, { first: 2 }));
  await tap(page); await wait(page, 1800);
  ok("2nd drink of the night (no group): no card", st.rpcs.includes("post_beer_v2") && !(await cardInfo(page)).up, st.rpcs.slice(-5));
  await ctx.close();
  // "Jag är själv" closes it; 7 days quiet; then once more; then never (max 2)
  ({ ctx, page, st } = await open(browser));
  await tap(page); await page.waitForSelector(".fn2", { timeout: 8000 }).catch(() => {});
  await page.evaluate(() => { const b = [...document.querySelectorAll(".fn2 button")].find((x) => x.textContent.trim() === "Jag är själv"); if (b) b.click(); });
  await wait(page, 500);
  const s1 = await page.evaluate(() => ({ up: !!document.querySelector(".fn2"), st: FIRSTNIGHT._state().s }));
  ok("[bug] 'Jag är själv' closes the card; shown once (n 1)", !s1.up && s1.st.n === 1 && s1.st.at > 0, s1);
  const again = async (ageDays) => {
    await page.evaluate((d) => { const s = JSON.parse(localStorage.getItem("olnu.fn2")); s.at = Date.now() - d * 864e5; localStorage.setItem("olnu.fn2", JSON.stringify(s));
      sessionStorage.removeItem("pn.prompted"); if (window.PNPROMPT) PNPROMPT._m = null;
      const n = JSON.parse(localStorage.getItem("olnu.night") || "{}"); n.lastTap = Date.now() - 3600e3; localStorage.setItem("olnu.night", JSON.stringify(n)); }, ageDays);
    page.__fx.n = 1;
    await page.waitForFunction(() => !PN.s.busy, null, { timeout: 8000 }).catch(() => {});
    await tap(page);
    const up = await page.waitForSelector(".fn2", { timeout: 4000 }).then(() => true, () => false);
    await page.evaluate(() => FIRSTNIGHT.close());
    await wait(page, 300);
    return up;
  };
  // again(): the ÖL! wait (cooldown) between the taps is skipped (olnu.night lastTap 1 h ago)
  const in3 = await again(3);
  ok("[bug] 3 days later (new night, 1st drink): no card (7 days quiet)", !in3, in3);
  const in8 = await again(8);
  ok("[bug] 8 days later: the card once more (n 2)", in8 && (await page.evaluate(() => FIRSTNIGHT._state().s.n)) === 2, in8);
  const in20 = await again(20);
  ok("[bug] after 2 times: never again", !in20, in20);
  ok("no page errors", page.__errs.length === 0, page.__errs);
  await ctx.close();
}

async function inbox(browser) {
  const { ctx, page, st } = await open(browser, { groups: true, feed: FEED });
  await page.evaluate(() => INBOX._loadFeed(true));
  await wait(page, 500);
  const badge = await page.evaluate(() => { const b = document.getElementById("ib-badge"); return b && !b.hidden ? b.textContent : ""; });
  ok("[bug] unseen held notices join the red count on Grupper", +badge >= 2, badge);
  await page.evaluate(() => INBOX.open());
  await page.waitForSelector("#sheet-body .ib-feed", { timeout: 8000 }).catch(() => {});
  await wait(page, 800);
  const f = await page.evaluate(() => {
    const s = document.querySelector("#sheet-body .ib-feed"); if (!s) return { up: false };
    const rows = [...s.querySelectorAll(".ib-ntf")];
    return { up: true, h: s.querySelector(".ib-fh").textContent, n: rows.length, t: rows.map((r) => r.querySelector(".ib-t").textContent),
      minH: Math.min(...rows.map((r) => r.querySelector(".ib-main").getBoundingClientRect().height)), empty: !!document.querySelector("#sheet-body .ib-empty") };
  });
  await shot(page, "after-inkorg-missade");
  ok("[bug] Inkorg shows 'Missade notiser' with the 3 held notices (newest first)", f.up && f.h === "Missade notiser" && f.n === 3 && f.t[0] === "Lisa är ute", f);
  ok("[bug] no 'Inget väntar på dig' when there are held notices; rows >= 44 px", f.up && !f.empty && f.minH >= 44, f);
  ok("[bug] opening the tab marks them seen (ntf_feed_seen once)", st.seen === 1, st.seen);
  ok("no page errors", page.__errs.length === 0, page.__errs);
  await ctx.close();
}

async function pictures(browser) {
  if (!SHOTS) return;
  // 360 x 740 (small Android) and the English twin
  const { ctx, page } = await open(browser, { vp: { width: 360, height: 740 } });
  await tap(page); await page.waitForSelector(".fn2", { timeout: 8000 }).catch(() => {}); await wait(page, 1500);
  const c = await cardInfo(page);
  ok("360 x 740: the card fits, above ÖL!", c.up && c.box.r <= 360 && c.box.b < c.beer.t, c);
  await shot(page, "after-1st-ol-card-360");
  await ctx.close();
}

(async () => {
  const browser = WK ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: require("./env.js").CHROME, args: ["--ignore-certificate-errors"] });
  for (const [n, fn] of [["card1", card1], ["cardRules", cardRules], ["inbox", inbox], ["pictures", pictures]]) {
    try { await fn(browser); } catch (e) { fail++; console.log("FAIL crash " + n, e.message); }
  }
  await browser.close();
  console.log("nights2" + (WK ? " (webkit)" : "") + ": " + pass + " pass, " + fail + " fail");
  process.exit(fail ? 1 : 0);
})();
