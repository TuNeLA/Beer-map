// growth1-pw.js — lane growth1 (15 Dec 2026): more new people without sales talk (owner default B8).
//   A  ?src=<tag> is counted ONCE per tag per phone per day (js/srcount.js -> funnel_src, migration 0550); bad tags never;
//      ?src is taken out of the address; a QR scan on a fresh phone stays account-free (app-poll.js lazy start) and sends
//      the count with the anon key.
//   B  group page "Bjud in" = ONE tap: navigator.share with the group link + ?src=invite and a short neutral text
//      (join.js shareGroup); cancel = nothing; no Web Share = the link is copied + the invite sheet opens. The invite
//      sheet's own link also carries ?src=invite.
//   W  the same in WebKit as an iPhone 13 Pro Max: the share call happens INSIDE the tap (iOS Safari allows it only there).
// 390 px, mocked Supabase (port B). Usage: node growth1-pw.js <port> [A,B,W]   (W needs the Playwright WebKit browser)
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const { chromium, webkit, devices } = require("playwright");
const PORT = process.argv[2] || 8871, BASE = `http://127.0.0.1:${PORT}/`;
const PARTS = (process.argv[3] || "A,B").split(",");
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 500)); };

// every funnel_src call of this page: { body, auth, key }
async function watchSrc(page) {
  const calls = [];
  await page.route(/\/rest\/v1\/rpc\/funnel_src/, (r) => {
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    const h = r.request().headers();
    calls.push({ body: b, bearer: String(h.authorization || "").replace(/^Bearer /, ""), key: h.apikey || "" });
    return r.fulfill({ status: 200, contentType: "application/json", body: "true" });
  });
  return calls;
}
// calls + want: wait until this many calls are there
async function openAt(page, qs, calls, want) {
  await page.goto(BASE + qs);
  await page.waitForFunction(() => window.PN && PN.srcount && document.readyState === "complete", null, { timeout: 15000 }).catch(() => console.log("no PN.srcount"));
  // srcount runs at idle time, 4 s at the latest, and takes ?src out of the address in the same moment. Wait for that (1.5 s was too short when the
  // machine had work: red two times on 1 Jan), then for the call.
  await page.waitForFunction(() => !new URLSearchParams(location.search).has("src"), null, { timeout: 8000, polling: 50 }).catch(() => {});
  for (const end = Date.now() + 5000; want && calls.length < want && Date.now() < end;) await wait(page, 50);
  await wait(page, 700);   // the answer is written down on the phone; a call too many shows here
}
const st = (page) => page.evaluate(() => ({ search: location.search, ls: localStorage.getItem("olnu.src") }));

async function partA(browser) {
  // A1-A5: a phone with an account (seeded session)
  {
    const { ctx, page } = await ctxFor(browser, { width: 390, height: 844 });
    const calls = await watchSrc(page);
    await openAt(page, "?src=qr-a5", calls, 1);
    const s1 = await st(page);
    ok("A1 ?src=qr-a5 = one funnel_src call with p_src qr-a5", calls.length === 1 && calls[0].body.p_src === "qr-a5" && Object.keys(calls[0].body).length === 1, calls);
    ok("A1 ?src is taken out of the address", !/src=/.test(s1.search), s1);
    ok("A1 the phone keeps only day + tags (no id)", /^\{"d":"\d{4}-\d\d-\d\d","t":\["qr-a5"\]\}$/.test(s1.ls || ""), s1);
    await openAt(page, "?src=qr-a5");
    ok("A2 the same tag again the same day = no call", calls.length === 1, calls.length);
    await openAt(page, "?src=invite", calls, 2);
    ok("A3 another tag the same day = one call", calls.length === 2 && calls[1].body.p_src === "invite", calls);
    await page.evaluate(() => localStorage.setItem("olnu.src", JSON.stringify({ d: "2000-01-01", t: ["qr-a5", "invite"] })));
    await openAt(page, "?src=qr-a5", calls, 3);
    ok("A4 a new day = the tag counts again", calls.length === 3 && calls[2].body.p_src === "qr-a5", calls.length);
    const n0 = calls.length;
    for (const bad of ["QR-A5", "qr_a5", "a234567890123456789012345", "%3Cb%3E", "", "qr%20a5"]) await openAt(page, "?src=" + bad);
    ok("A5 bad tags (upper case, _, 25 chars, <b>, empty, space) = no call", calls.length === n0, calls.slice(n0));
    ok("A5 the tag test seam: only [a-z0-9-]{1,24}", await page.evaluate(() => [PN.srcount.tag("?src=qr-a5"), PN.srcount.tag("?src=QR"), PN.srcount.tag("?x=1")].join("|")) === "qr-a5||");
    await ctx.close();
  }
  // A6: a fresh phone scans the poster: the app starts account-free (lazy start, app-poll.js) and counts with the anon key.
  //   (Before growth1 an unknown ?src= made lazyStart() false = an account at once on every poster scan.)
  {
    const { ctx, page } = await ctxFor(browser, { width: 390, height: 844 }, { clean: true });
    await ctx.addInitScript(() => { document.addEventListener("DOMContentLoaded", () => { try { window.__lz0 = { lz: PN.lazyStart(), auth: !!localStorage.getItem("olnu.auth") }; } catch (e) { window.__lz0 = { err: String(e) }; } }); });
    const calls = await watchSrc(page);
    await page.route(/\/auth\/v1\/signup/, (r) => r.abort());   // the test env makes an account ~1 s after any start: keep this phone account-less
    await openAt(page, "?src=qr-a5", calls, 1);
    const lz = await page.evaluate(() => window.__lz0);
    ok("A6 fresh phone + ?src=qr-a5: the start is account-free (lazyStart() true)", lz && lz.lz === true && lz.auth === false, lz);
    ok("A6 fresh phone: one call, sent with the anon key", calls.length >= 1 && calls[0].body.p_src === "qr-a5" && calls[0].bearer === calls[0].key && calls[0].key.length > 20, calls.map((c) => ({ p: c.body.p_src, anon: c.bearer === c.key })));
    await ctx.close();
  }
}

// ---------- B: one-tap invite ----------
const SHARE_STUB = (mode) => {
  window.__shares = []; window.__tapSync = false;
  document.addEventListener("click", () => { window.__tapSync = true; }, true);
  window.addEventListener("click", () => { window.__tapSync = false; });   // after the button's own handler
  if (mode === "none") { try { Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); } catch (e) {} }
  else Object.defineProperty(navigator, "share", { configurable: true, value: (d) => { window.__shares.push({ title: d.title, text: d.text, url: d.url, sync: window.__tapSync }); return mode === "abort" ? Promise.reject(new DOMException("cancel", "AbortError")) : Promise.resolve(); } });
  window.__copied = [];
  try { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (t) => { window.__copied.push(t); return Promise.resolve(); } } }); } catch (e) {}
};
async function groupPage(browser, mode, o = {}) {
  const { ctx, page } = await ctxFor(browser, o.vp || { width: 390, height: 844 }, o);
  await ctx.addInitScript(SHARE_STUB, mode);
  await boot(page);
  await page.click("#btn-groups"); await wait(page, 1200);
  await page.evaluate(() => { const c = [...document.querySelectorAll(".glist .gcard")].find((x) => /Ludvika/.test(x.textContent)); if (c) c.click(); }); await wait(page, 2000);
  return { ctx, page };
}
const state = (page) => page.evaluate(() => ({ shares: window.__shares, copied: window.__copied, title: (document.getElementById("sheet-title") || {}).textContent || "",
  toasts: [...document.querySelectorAll(".toast")].map((t) => t.textContent.trim()).filter(Boolean) }));
const NO_PUSH = /\b(öl|öl!|drick|dricka|bärs|supa|shots?|fylla|runda|beer|drink)\b/i;
const linkOk = (u) => /src=invite/.test(u || "") && /(join|id)=ABC234/.test(u || "") && /by=Anton/.test(u || "");

async function partB(browser) {
  {
    const { ctx, page } = await groupPage(browser, "ok");
    const t0 = (await state(page)).title;
    await page.click(".pn-gp-inv"); await wait(page, 700);
    const s = await state(page);
    const sh = s.shares[0] || {};
    ok("B1 one tap on Bjud in = one navigator.share call", s.shares.length === 1, s);
    ok("B1 the shared link = the group link + by + src=invite", linkOk(sh.url), sh.url);
    ok("B1 the text: short, neutral, names the group, no emoji, nothing about drinking", /Ludvika Lager/.test(sh.text) && /PintsNow/.test(sh.text) && sh.text.length <= 90 && !/\p{Extended_Pictographic}/u.test(sh.text) && !NO_PUSH.test(sh.text), sh.text);
    ok("B1 the share call is inside the tap (iOS needs that)", sh.sync === true, sh);
    ok("B1 no extra sheet, no copy, no toast", s.title === t0 && s.copied.length === 0 && s.toasts.length === 0, { t0, s });
    await ctx.close();
  }
  {
    const { ctx, page } = await groupPage(browser, "abort");
    const t0 = (await state(page)).title;
    await page.click(".pn-gp-inv"); await wait(page, 700);
    const s = await state(page);
    ok("B2 cancel in the share sheet = nothing else happens", s.shares.length === 1 && s.copied.length === 0 && s.title === t0 && s.toasts.length === 0, s);
    await ctx.close();
  }
  {
    const { ctx, page } = await groupPage(browser, "none");
    await page.click(".pn-gp-inv"); await wait(page, 1200);
    const s = await state(page);
    ok("B3 no Web Share: the text + link is copied", s.copied.length >= 1 && linkOk(s.copied[0]) && /Ludvika Lager/.test(s.copied[0]), s.copied);
    ok("B3 no Web Share: the invite sheet opens (QR + code) and ONE toast says copied", /Bjud in/.test(s.title) && s.toasts.filter((t) => /kopierad/i.test(t)).length === 1, s);
    const u = await page.evaluate(() => JOIN._shareUrl({ code: "ABC234", name: "Ludvika Lager" }));
    ok("B4 JOIN._shareUrl = the same link with src=invite", linkOk(u), u);
    // the invite sheet's own "Dela länk": the same src=invite link
    await page.evaluate(() => { const c = window.__copied; c.length = 0; const b = document.querySelector(".jn-copy"); if (b) b.click(); });
    await wait(page, 500);
    const c2 = await page.evaluate(() => window.__copied.slice());
    ok("B4 the invite sheet's Kopiera länk = the link with src=invite", c2.length === 1 && /src=invite/.test(c2[0]) && /(join|id)=ABC234/.test(c2[0]), c2);
    await ctx.close();
  }
}

async function partW(browser) {
  const d = devices["iPhone 13 Pro Max"], o = { vp: d.viewport, ua: d.userAgent, noSW: true };   // WebKit: a service worker skips page.route
  {
    const { ctx, page } = await ctxFor(browser, o.vp, o);
    const calls = await watchSrc(page);
    await openAt(page, "?src=qr-a5", calls, 1); await openAt(page, "?src=qr-a5");
    ok("W1 WebKit: ?src=qr-a5 twice the same day = one call", calls.length === 1 && calls[0].body.p_src === "qr-a5", calls);
    await ctx.close();
  }
  {
    const { ctx, page } = await groupPage(browser, "ok", o);
    const b = await page.evaluate(() => { const r = document.querySelector(".pn-gp-inv").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height }; });
    await page.touchscreen.tap(b.x, b.y); await wait(page, 700);
    const s = await state(page), sh = s.shares[0] || {};
    ok("W2 WebKit iPhone: a tap on Bjud in = navigator.share inside the tap, src=invite link", s.shares.length === 1 && sh.sync === true && linkOk(sh.url), s);
    ok("W2 Bjud in is a 44 px target", b.h >= 44, b);
    await ctx.close();
  }
}

(async () => {
  if (PARTS.includes("A") || PARTS.includes("B")) {
    const browser = await chromium.launch();
    try {
      if (PARTS.includes("A")) await partA(browser);
      if (PARTS.includes("B")) await partB(browser);
    } catch (e) { ok("no crash", false, String(e && e.stack || e)); } finally { await browser.close(); }
  }
  if (PARTS.includes("W")) {
    let wk = null;
    try { wk = await webkit.launch(); } catch (e) { console.log("SKIP WebKit: " + String(e.message || e).split("\n")[0]); }
    if (wk) { try { await partW(wk); } catch (e) { ok("webkit no crash", false, String(e && e.stack || e)); } finally { await wk.close(); } }
  }
  console.log(`\ngrowth1: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
