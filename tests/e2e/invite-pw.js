// invite-pw.js — lane invite, item E1 + lane r-group (I-167 R-24). Inviting from the map: Grupper → "Bjud in" (a small button under
// the groups; with more groups: which one) → Dela länk → the app. The owner chose the picture "your group first" (26 Dec 2026): the
// big card "Bjud in en kompis" with a pill per group (3 taps) is gone; the group page's own Bjud in is still ONE tap to the share sheet.
// The links are the JOIN sheet's (join.js); INVITE.quickLink makes the same link, so old and new app versions both open them.
// 390 px, mocked Supabase. Usage: node invite-pw.js <port>
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const { chromium } = require("playwright");
const env = require("./env.js");
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 500)); };

// share: "ok" (records the data), "abort" (the user closes the share sheet), "none" (no Web Share API: desktop)
async function open(browser, o = {}) {
  const { ctx, page } = await ctxFor(browser, { width: 390, height: 844 });
  await ctx.addInitScript((mode) => {
    window.__shared = []; window.__copied = [];
    try { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (t) => { window.__copied.push(t); return Promise.resolve(); } } }); } catch (e) {}
    if (mode === "none") { try { Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: undefined }); delete navigator.share; } catch (e) {} return; }
    navigator.share = (d) => { window.__shared.push(d); return mode === "abort" ? Promise.reject(Object.assign(new Error("x"), { name: "AbortError" })) : Promise.resolve(); };
  }, o.share || "ok");
  await ctx.addInitScript(() => { try { localStorage.setItem("olnu.pnOb", "1"); } catch (e) {} });   // no "Vem går du ut med?" sheet (pnui.js, 0 groups)
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  if (o.groups) await page.route(/rest\/v1\/rpc\/my_groups$/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(o.groups) }));
  await boot(page);
  await page.waitForFunction(() => window.INVITE && window.JOIN && document.getElementById("btn-groups"), null, { timeout: 15000 }).catch(() => console.log("no INVITE"));
  await wait(page, 300);
  // the app is Swedish only (i18n.js SAFE, owner 7 Nov); the en texts stay for later: force I18N.lang to check them
  if (o.lang === "en") await page.evaluate(() => Object.defineProperty(window.I18N, "lang", { configurable: true, get: () => "en" }));
  return { ctx, page, errs };
}
const vis = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => {
  const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden" && r.top >= 0 && r.bottom <= innerHeight;
}).map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent.trim(), aria: e.getAttribute("aria-label") || "", code: e.getAttribute("data-code"), w: r.width, h: r.height, l: r.left, r: r.right }; }), sel);
// From the map to the invite sheet of a group: Grupper, Bjud in, (which group). Returns the number of taps.
async function toInvite(page, code) {
  await page.tap("#btn-groups"); await wait(page, 1500);
  await page.tap(".grp-inv"); await wait(page, 900);
  if (await page.$(".jn-share")) return 2;
  await page.tap('.grp-ir[data-code="' + code + '"]'); await wait(page, 900);
  return 3;
}
const share = async (page) => { await page.evaluate(() => { window.__shared = []; }); await page.tap(".jn-share"); await wait(page, 500); return page.evaluate(() => window.__shared[0]); };
(async () => {
  const browser = await chromium.launch({ executablePath: env.CHROME,
    ...(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: "<-loopback>,127.0.0.1,localhost" } } : {}), args: ["--ignore-certificate-errors"] });
  try {
    // 1. the way from the map, one button in place of the card
    let { ctx, page, errs } = await open(browser);
    await page.tap("#btn-groups"); await wait(page, 1500);
    const inv = await vis(page, ".grp-inv"), old = await vis(page, ".inv-q");
    ok("E1 one visible button Bjud in on the first Grupper screen, 44 px or more; no big card", inv.length === 1 && inv[0].t === "Bjud in" && inv[0].h >= 44 && inv[0].l >= 0 && inv[0].r <= 390 && !old.length, { inv, old });
    await page.screenshot({ path: env.OUT + "invite-after-grupper.png" });
    await page.evaluate(() => document.getElementById("sheet-close").click()); await wait(page, 700);
    const taps = await toInvite(page, "XYZ789"), mine = await share(page);
    ok("E1 the 2nd group: its own link in 4 taps, then the app", taps === 3 && mine && /XYZ789/.test(mine.url) && /by=Anton/.test(mine.url), { taps, mine });
    ok("E1 share text names the group, no drink push", mine && /Jobbet/.test(mine.text) && !/(öl|beer|drick|drink|supa|full)\b/i.test(mine.text.replace(/PintsNow/g, "")), mine);

    // 2. the links = the JOIN sheet links (old + new versions read them)
    await page.evaluate(() => { window.__shared = []; window.JOIN.openGroup({ name: "Ludvika Lager", code: "ABC234" }, false); });
    await wait(page, 600);
    await page.evaluate(() => document.querySelector(".jn-share").click()); await wait(page, 200);
    const jn = await page.evaluate(() => window.__shared[0]), q1 = await page.evaluate(() => window.INVITE.quickLink({ code: "ABC234" }));
    ok("E1 the quick link is the same link as the JOIN sheet (Dela länk)", jn && jn.url === q1, { jn: jn && jn.url, q1 });
    const plain = await page.evaluate(() => { const C = window.CARDS, keep = C.on; C.on = () => false; const g = window.INVITE.quickLink({ code: "abc234" }), a = window.INVITE.quickLink(null); C.on = keep;
      const u = new URL(g), v = new URL(a); return { g, a, join: u.searchParams.get("join"), by: u.searchParams.get("by"), inv: v.searchParams.get("invite"), same: u.origin + u.pathname === location.origin + location.pathname }; });
    ok("E1 without the card: the old ?join=CODE&by= / ?invite=1 links (old site reads them)", plain.join === "ABC234" && plain.by === "Anton" && plain.inv === "1" && plain.same, plain);
    ok("E1 no page errors", errs.length === 0, errs);
    await ctx.close();

    // 3. the invite sheet has the QR and the group code
    ({ ctx, page, errs } = await open(browser));
    await toInvite(page, "ABC234");
    const qrs = await page.evaluate(() => ({ qr: !!document.querySelector(".jn-qr canvas, .jn-qr img"), code: (document.querySelector(".jn-code-v") || {}).textContent, share: !!document.querySelector(".jn-share") }));
    ok("E1 the invite sheet: QR + group code + Dela länk", qrs.qr && qrs.code === "ABC234" && qrs.share, qrs);
    await ctx.close();

    // 4. no group: the app link; Skapa grupp is the amber button
    ({ ctx, page, errs } = await open(browser, { groups: [] }));
    const zt = await toInvite(page, "").catch(() => 0), zs = await share(page);
    ok("E1 no group: Bjud in goes straight to the app's invite link", zt === 2 && zs && /invite/.test(zs.url) && /PintsNow/.test(zs.text), { zt, zs });
    await page.evaluate(() => document.getElementById("sheet-close").click()); await wait(page, 700); await page.tap("#btn-groups"); await wait(page, 1500);
    ok("no group: Skapa grupp is THE button", await page.evaluate(() => getComputedStyle(document.querySelector(".grp-new")).backgroundColor === "rgb(245, 166, 35)"));
    await page.screenshot({ path: env.OUT + "invite-after-nogroup.png" });
    await ctx.close();

    // 5. no Web Share API: copy text + link, ONE toast
    ({ ctx, page, errs } = await open(browser, { share: "none" }));
    await toInvite(page, "ABC234"); await page.tap(".jn-share"); await wait(page, 500);
    const cp = await page.evaluate(() => ({ c: window.__copied.slice(), toasts: [...document.querySelectorAll(".toast")].filter((t) => /kopierad/.test(t.textContent)).length }));
    ok("E1 no share API: the text + link is copied, one toast", cp.c.length === 1 && /ABC234/.test(cp.c[0]) && /Ludvika Lager/.test(cp.c[0]) && cp.toasts === 1, cp);
    await ctx.close();

    // 6. the user closes the share sheet: nothing else happens
    ({ ctx, page, errs } = await open(browser, { share: "abort" }));
    await toInvite(page, "ABC234"); await page.tap(".jn-share"); await wait(page, 500);
    const ab = await page.evaluate(() => ({ s: window.__shared.length, c: window.__copied.length, toasts: [...document.querySelectorAll(".toast")].filter((t) => /kopierad/.test(t.textContent)).length }));
    ok("E1 share closed (AbortError): no copy, no toast", ab.s === 1 && ab.c === 0 && ab.toasts === 0, ab);
    await ctx.close();

    // 7. English + a long group name
    ({ ctx, page, errs } = await open(browser, { lang: "en", groups: [{ id: "g9", name: "Den väldigt långa gruppen med ett namn som aldrig tar slut", code: "LNG234", member_count: 3, active_count: 0 }] }));
    await page.tap("#btn-groups"); await wait(page, 1500);
    const en = await page.evaluate(() => { const q = (s) => (document.querySelector(s) || {}).textContent, r = document.querySelector(".glist .grp").getBoundingClientRect(), n = document.querySelector(".grp .gname");
      return { inv: q(".grp-inv"), out: q(".grp .gout"), code: q(".grp-code"), l: r.left, r: r.right, cut: n.scrollWidth >= n.clientWidth && getComputedStyle(n).textOverflow === "ellipsis", sw: document.documentElement.scrollWidth }; });
    ok("E1 English texts", en.inv === "Invite" && /0 of 3 are out/.test(en.out) && en.code === "Have a code? Join", en);
    ok("E1 a long name stays inside the card (ellipsis), no side scroll", en.l >= 0 && en.r <= 390 && en.cut && en.sw <= 390, en);
    ok("E1 no page errors (en)", errs.length === 0, errs);
    await ctx.close();
  } catch (e) { fail++; console.log("FAIL exception", e && e.message); }
  await browser.close();
  console.log(`\n${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
