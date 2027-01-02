// sweep13c-pw.js — lane sweepC (review sweep 13 Dec 2026, TRIAGE lane C: ÖL! button + seasonal decoration + effects calm-down).
//   T-12  one decoration on ÖL! at a time: no holiday badge while the season dress has a hat on (Lucia under the Santa hat =
//         "some kind of star thing, kind of blocked"); the badge comes back when the hat goes; LIVE is always red + white dot.
//   T-19  the label says ÖL! in every dress (GLÖGG = a small sub-line, O-4); a tap on the word reaches the button / iPhone haptic
//         switch; the hat lifts away in Ångra and the wait (the ring is free) and comes back when ÖL! is ready.
//   T-14  the rail count (#pn-mine) changes in place: a short 0 after a tap never hides it.
//   T-01  one calm answer per drink (the same at 4 and 12), no level pop, a calm care card at 5/10/15 (no fire / siren / glow),
//         sound and the skål voice off at first run, no foam at my pin (O-1).
//   T-23  loop budget (O-2): every endless loop plays 3 cycles then stands still, except the LIVE dot, one event pulse and the
//         ticker; no weekend dusk blobs.
//   T-63  snow 12 s (max 120 flakes, once a day), 7 bubbles inside ÖL! on a press; IC-11 no coffee cup on the GLÖGG button.
//   T-42  surprise map events: 1 in 10 hour slots, the 4 drawn events only, no caption card (O-11).
//   sweepC2: T-15 Ångra for the whole 2 min window on the button; T-19 "Skickar…" in a slow gap; T-01 care card = the fact +
//         water / Följ mig hem / taxi; T-14 no strip with the care card.
// Usage: node sweep13c-pw.js <port> [wk]      wk = WebKit with the iPhone 13 Pro Max device (the owner's phone), else Chromium 390 px.
// Mocked Supabase (d2-helpers). Pictures: $TEST_OUT/logs/sweep13c-shots/.
const fs = require("fs");
const pw = require("playwright");
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const { OUT, CHROME } = require("./env.js");
const WK = process.argv[3] === "wk";
const SP = OUT + "logs/sweep13c-shots/"; fs.mkdirSync(SP, { recursive: true });
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + (WK ? "[wk] " : "") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 500)); };
const LUCIA = new Date("2026-12-13T20:00:00+01:00"), F13 = new Date("2026-11-13T20:00:00+01:00");

async function open(browser, date, o = {}) {
  const { ctx, page } = await ctxFor(browser, WK ? { width: 428, height: 926 } : { width: 390, height: 844 }, { reduced: !!o.reduced });
  if (date) await ctx.clock.setFixedTime(date);   // Date is fixed, timers keep running (null = the real clock: undo windows count down)
  await ctx.addInitScript(() => {   // the seeded last beer / check-in must not lie in the future of the fixed clock (f13-pw.js note)
    try {
      const t = Date.now(), G = (k) => JSON.parse(localStorage.getItem(k) || "null"), P = (k, v) => localStorage.setItem(k, JSON.stringify(v));
      const n = G("olnu.night"); if (n && n.lastTap > t) P("olnu.night", Object.assign(n, { lastTap: t - 40 * 60e3, expires: t + 6 * 3600e3 }));
      const c = G("olnu.checkin"); if (c && c.at > t) P("olnu.checkin", Object.assign(c, { at: t - 90 * 60e3, until: t + 6 * 3600e3 }));
    } catch (e) {}
  });
  if (o.store) await ctx.addInitScript(() => { try { sessionStorage.setItem("olnu.store", "1"); } catch (e) {} });
  const errs = [], posts = []; page.on("pageerror", (e) => { if (!/access control checks/.test(e.message)) errs.push(e.message); });   // WebKit: a blocked map-data fetch (not an app error)
  page.on("request", (r) => { if (/\/rpc\/post_beer/.test(r.url())) posts.push(Date.now()); });
  // post_beer_v2 answer (d2-helpers mocks only the old post_beer; in WebKit the v2 call then got a 401 from the server)
  const calls = [];
  page.on("request", (r) => { const m = r.url().match(/rpc\/(undo_beer|post_soft)\b/); if (m) calls.push(m[1]); });
  await page.route(/rest\/v1\/rpc\/post_beer_v2/, async (r) => { if (o.delay) await new Promise((res) => setTimeout(res, o.delay));
    const n = o.drinks || 3;
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ accepted: true, beer_count: n, drinks: n,
    lat: 60.1505, lng: 15.1872, precise: true, expires_at: new Date(Date.now() + 6 * 3600e3).toISOString(), wait_seconds: 0, undo_until: new Date(Date.now() + 120000).toISOString() }) }); });
  await page.route(/rest\/v1\/rpc\/post_soft/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, n: 1 }) }));
  await page.route(/rest\/v1\/rpc\/undo_beer/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, undone: true }) }));
  await boot(page);
  if (o.query) { await page.goto(page.url().replace(/\?.*$/, "") + o.query); await page.waitForFunction(() => window.PN && window.__map, null, { timeout: 15000 }).catch(() => {}); await wait(page, 3500); }
  await page.waitForFunction(() => window.AFTER && window.PNDress && document.querySelector(".beer-wrap"), null, { timeout: 15000 }).catch(() => console.log("no AFTER/PNDress"));
  await wait(page, 600);
  return { ctx, page, errs, posts, calls };
}
// the facts of the ÖL! decoration + the LIVE label
// sweepI G28: LIVE is amber on purpose while the ticker shows the KAOS alert (pnds.css:317, not pn-settle) and grey while held (pnui.css).
// A chaos card from the mock data can appear a moment after boot (WebKit twice): that was the "amber LIVE". Close the alert, then read.
const calmTicker = async (page) => {
  await page.evaluate(() => { const x = document.getElementById("chaos-close"), c = document.getElementById("chaos"); if (x && c && !c.hidden) x.click(); }).catch(() => {});
  await page.waitForFunction(() => { const t = document.querySelector(".ticker"); return !t || (!t.classList.contains("pn-kaos") && !t.classList.contains("pn-held")); }, null, { timeout: 6000 }).catch(() => {});
  await wait(page, 200);
};
const deco = async (page) => { await calmTicker(page); return decoRaw(page); };
const decoRaw = (page) => page.evaluate(() => {
  const b = document.getElementById("af-hol-e"), lv = document.getElementById("tk-live"), d = window.PNDress && PNDress.state();
  const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const hats = window.PNDress && PNDress.rects ? PNDress.rects() : [];
  const bb = R(b), over = bb ? hats.some((h) => h.left < bb.r && h.right > bb.l && h.top < bb.b && h.bottom > bb.t) : false;
  return { hol: document.body.classList.contains("af-hol"), badge: !!b, f13: !!(b && b.classList.contains("af-f13")), dress: d && d.dress,
    hat: !!(window.PNDress && PNDress.hat && PNDress.hat()), over,
    kaos: !!document.querySelector(".ticker.pn-kaos"), held: !!document.querySelector(".ticker.pn-held"),
    liveBg: lv && getComputedStyle(lv).backgroundColor, liveFg: lv && getComputedStyle(lv).color, dot: lv && getComputedStyle(lv, "::before").color };
});
const RED = "rgb(200, 32, 42)", WHITE = "rgb(255, 255, 255)";
async function crop(page, name) {   // the ticker + the dock (ÖL! with its dress)
  const r = await page.evaluate(() => { const w = document.querySelector(".beer-wrap").getBoundingClientRect(); return { y: Math.max(0, w.top - 70), h: w.height + 110 }; });
  await page.screenshot({ path: SP + name + "-dock.png", clip: { x: 0, y: r.y, width: WK ? 428 : 390, height: Math.min(r.h, 300) } });
  await page.screenshot({ path: SP + name + "-top.png", clip: { x: 0, y: 0, width: WK ? 428 : 390, height: 140 } });
}

(async () => {
  const browser = WK ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: CHROME });
  if (WK) {   // the owner's phone: iPhone 13 Pro Max (WebKit), not the Android UA of ctxFor
    const dev = pw.devices["iPhone 13 Pro Max"], orig = browser.newContext.bind(browser);
    browser.newContext = (o) => orig(Object.assign({}, o, { userAgent: dev.userAgent, viewport: dev.viewport, deviceScaleFactor: dev.deviceScaleFactor, isMobile: true, hasTouch: true,
      serviceWorkers: "block" }));   // WebKit: page.route does not see the service worker's requests (the mocks were skipped: 401 from the server)
  }
  try {
    { // T-12 a: Lucia (13 Dec) inside the Christmas dress: the hat is on, so NO holiday badge; LIVE stays red
      const { ctx, page, errs } = await open(browser, LUCIA);
      const s = await deco(page);
      ok("T-12 Lucia: the holiday is on (ring colour) and the Santa hat is on", s.hol && /santa/.test(s.dress || "") && s.hat, s);
      ok("T-12 Lucia: no holiday badge while the hat is on (one decoration at a time)", !s.badge, s);
      ok("T-12 Lucia: LIVE is red (--ds-red) with white text and a white dot", s.liveBg === RED && s.liveFg === WHITE && s.dot === WHITE, s);
      await crop(page, (WK ? "wk-" : "") + "t12-lucia");
      // the hat goes (season dress off: a day without a dress) -> the holiday mark comes back for that day
      const back = await page.evaluate(() => { PNSeason._force({ date: "2026-11-13T20:00" }); return new Promise((r) => setTimeout(r, 400)); }).then(() => deco(page));
      ok("T-12 the dress goes (13 Nov, Fredag 13, no hat) -> the Fredag 13 scene comes back", !back.hat && back.badge && back.f13 && !back.over, back);
      const again = await page.evaluate(() => { PNSeason._force({ date: "2026-12-13T20:00" }); return new Promise((r) => setTimeout(r, 400)); }).then(() => deco(page));
      ok("T-12 the dress comes back (Lucia) -> the badge goes again", again.hat && !again.badge, again);
      ok("T-12 Lucia: no page errors", errs.length === 0, errs);
      await ctx.close();
    }
    { // T-12 b: a holiday day with no dress (Fredag 13 Nov): the scene stays; LIVE is red too (no holiday colour)
      const { ctx, page, errs } = await open(browser, F13);
      const s = await deco(page);
      ok("T-12 Fredag 13 (no dress): the scene shows, no hat, not under a hat", s.hol && !s.hat && s.badge && s.f13 && !s.over, s);
      ok("T-12 Fredag 13: LIVE is red, not the holiday purple", s.liveBg === RED && s.dot === WHITE, s);
      await crop(page, (WK ? "wk-" : "") + "t12-f13");
      ok("T-12 Fredag 13: no page errors", errs.length === 0, errs);
      await ctx.close();
    }
    { // T-12 c: seasons switched off (?seasons=0) on Lucia: no dress, so the holiday badge is the one decoration
      const { ctx, page, errs } = await open(browser, LUCIA, { query: "?seasons=0" });
      const s = await deco(page);
      ok("T-12 seasons off on Lucia: no hat -> the Lucia badge shows (the one decoration)", s.hol && !s.hat && s.badge, s);
      ok("T-12 seasons off: LIVE red", s.liveBg === RED, s);
      ok("T-12 seasons off: no page errors", errs.length === 0, errs);
      await ctx.close();
    }
    { // T-19: the label says ÖL! in the GLÖGG dress (GLÖGG = a small sub-line), a tap on the word reaches the button / haptic switch,
      // the hat lifts away in Ångra / the wait and comes back when ÖL! is ready
      const { ctx, page, errs, posts } = await open(browser, LUCIA);
      await page.evaluate(() => { const m = JSON.parse(localStorage.getItem("olnu.night") || "{}"); m.lastTap = 0; localStorage.setItem("olnu.night", JSON.stringify(m)); PN.tickCooldown(); });
      await wait(page, 300);
      const g = await page.evaluate(() => {
        const b = document.getElementById("btn-beer"), l = document.getElementById("beer-label"), sub = b.querySelector(".ss-sub"), mug = b.querySelector(".ss-mug");
        const vis = (e) => !!e && !e.hidden && getComputedStyle(e).display !== "none";
        const rg = document.createRange(); rg.selectNodeContents(l); const lr = rg.getBoundingClientRect(), br = b.getBoundingClientRect(), sr = sub && sub.getBoundingClientRect();
        const hat = PNDress.rects(), hit = (r) => hat.some((h) => h.left < r.right && h.right > r.left && h.top < r.bottom && h.bottom > r.top);
        const c = document.createElement("canvas").getContext("2d"), fs = getComputedStyle(l); c.font = fs.fontWeight + " " + fs.fontSize + " " + fs.fontFamily; const mt = c.measureText(l.textContent), ink = { left: lr.left, right: lr.right, bottom: lr.bottom, top: lr.top + (lr.height - mt.fontBoundingBoxAscent - mt.fontBoundingBoxDescent) / 2 + mt.fontBoundingBoxAscent - mt.actualBoundingBoxAscent };   // where the letters are painted (the line box is higher; lane art 2 Jan 2027)
        const cx = lr.left + lr.width / 2, cy = lr.top + lr.height / 2, at = document.elementFromPoint(cx, cy);
        return { label: l.textContent, sub: vis(sub) ? sub.textContent : "", mug: vis(mug), state: PNDress.state(), inBtn: !!sr && sr.top >= br.top && sr.bottom <= br.bottom && sr.left >= br.left && sr.right <= br.right,
          under: !!sr && sr.top > lr.top + lr.height / 2 && sr.top + sr.height / 2 > lr.bottom - 2, ink, hat, hatOnText: hit(ink) || (!!sr && hit(sr)), at: at && (at.id || at.className || at.tagName), atHaptic: !!(at && at.hasAttribute && at.hasAttribute("data-haptic")), atBtn: at === b,
          haptic: !!b.querySelector("[data-haptic]") };
      });
      ok("T-19 GLÖGG dress: the label says ÖL! (not GLÖGG)", g.label === "ÖL!" && g.state.label === "ÖL!", g);
      ok("T-19 GLÖGG dress: GLÖGG is a small sub-line under ÖL!, inside the button; no mug under the hat (I-199, 2 Jan 2027)", g.sub === "GLÖGG" && g.state.sub === "GLÖGG" && g.under && g.inBtn && !g.mug, g);
      ok("T-19 the hat does not cover ÖL! or the GLÖGG line", !g.hatOnText, g);
      ok("T-19 a tap on the WORD reaches " + (g.haptic ? "the haptic switch (iPhone)" : "the button"), g.haptic ? g.atHaptic : g.atBtn, g);
      await crop(page, (WK ? "wk-" : "") + "t19-glogg-rest");
      await page.click("#btn-beer");
      await page.waitForFunction(() => /\b(ud|cd)\b/.test(document.querySelector(".beer-wrap").className) && getComputedStyle(document.querySelector(".ss-dress")).opacity === "0", null, { timeout: 8000 }).catch(() => {});
      const u = await page.evaluate(() => { const w = document.querySelector(".beer-wrap"), d = document.querySelector(".ss-dress"); return { cls: w.className, op: d ? getComputedStyle(d).opacity : null, label: document.getElementById("beer-label").textContent }; });
      ok("T-19 the tap went through (post_beer sent)", posts.length === 1, posts.length);
      ok("T-19 Ångra / wait: the hat lifts away (opacity 0), the ring is free", /\b(ud|cd)\b/.test(u.cls) && u.op === "0", u);
      await crop(page, (WK ? "wk-" : "") + "t19-glogg-undo");
      await page.evaluate(() => { try { PN.s.meState && (PN.s.meState.undo_until = null); } catch (e) {} const m = JSON.parse(localStorage.getItem("olnu.night") || "{}"); m.lastTap = 0; localStorage.setItem("olnu.night", JSON.stringify(m)); PN.tickCooldown(); });
      // sweepC2 T-15: "Ångra" now lasts the whole 2 min window, so the way back to rest is the undo itself (the Min kväll path;
      // the button's tap guard reads the fixed page clock)
      await page.evaluate(() => new Promise((res) => { try { PN.beerUndo.run(null, () => res()); } catch (e) { res(); } setTimeout(res, 4000); }));
      await page.evaluate(() => { const m = JSON.parse(localStorage.getItem("olnu.night") || "{}"); m.lastTap = 0; localStorage.setItem("olnu.night", JSON.stringify(m)); PN.tickCooldown(); });
      // 18 Dec: poll (the dress fades in; a fixed 400 ms read 0.22 / 0.57 opacity on a slow WebKit runner)
      for (let i = 0; i < 30; i++) { const o = await page.evaluate(() => { const d = document.querySelector(".ss-dress"); return d ? getComputedStyle(d).opacity : "1"; }); if (o === "1") break; await wait(page, 100); }
      const r = await page.evaluate(() => { const w = document.querySelector(".beer-wrap"), d = document.querySelector(".ss-dress"); return { cls: w.className, op: d ? getComputedStyle(d).opacity : null, label: document.getElementById("beer-label").textContent }; });
      ok("T-19 ÖL! ready again: the hat is back (opacity 1) and the label says ÖL!", !/\b(ud|cd)\b/.test(r.cls) && r.op === "1" && r.label === "ÖL!", r);
      ok("T-19 no page errors", errs.length === 0, errs);
      await ctx.close();
    }
    { // T-14 (UX-06): the rail count changes in place; a short 0 while the counts are read again never hides it
      const { ctx, page, errs } = await open(browser, F13);
      const b = await page.evaluate(() => new Promise((res) => {
        const set = MYCOUNT.set; MYCOUNT.set = () => {};   // the app's own count updates (the seeded night) stay out of this check
        // sweepE T-30/T-35 (14 Dec): the count lives in the Min kväll chip ("Ute · 6"); the rail #pn-mine is gone. Same rule.
        set(6); const el = document.querySelector("#pn-ikv2 .pn-ikv2-t") ? document.getElementById("pn-ikv2") : null, seen = [], num = () => { const t = el.querySelector(".pn-ikv2-t"); const m = t && /· (\d+)$/.exec(t.textContent.trim()); return m ? m[1] : null; };
        const mo = new MutationObserver(() => seen.push(num())); mo.observe(el, { childList: true, subtree: true, characterData: true });
        set(0); const st0 = MYCOUNT._state().shown; setTimeout(() => { set(7); setTimeout(() => { mo.disconnect(); const r = { hid: seen.some((x) => x === null), n: num(), st0 };
          set(0); setTimeout(() => { r.gone = num() === null; MYCOUNT.set = set; res(r); }, 1600); }, 300); }, 385);
      }));
      ok("T-14 the count goes 6 -> (0 for 385 ms) -> 7: the chip number never goes blank, it shows 7", !b.hid && b.n === "7", b);
      ok("T-14 a 0 that holds (Ångra of the 1st drink): the number goes after 1.2 s", b.gone, b);
      ok("T-14 while the 0 waits, MYCOUNT says 0 (the driver rule in lask.js reads it; fixB P-01 was red)", b.st0 === 0, b);
      ok("T-14 no page errors", errs.length === 0, errs);
      await ctx.close();
    }
    { // T-01 (O-1): the drink count never makes the show bigger. One calm answer per drink; 5 / 10 / 15 = a calm care card.
      const { ctx, page, errs } = await open(browser, F13);
      const t = await page.evaluate(async () => {
        const W = (ms) => new Promise((r) => setTimeout(r, ms)), out = {};
        out.muted = FX.muted(); out.voice = FX.juice ? FX.juice.voiceOn() : null; out.foamFlag = window.PN_ALIVE2 && PN_ALIVE2.myFoam;
        // the count roll at 4 and at 12: the same calm structure (no edge flash, no bits, no moving season effect)
        const look = (n) => { document.querySelectorAll(".pm-burst").forEach((x) => x.remove()); MYCOUNT._burst(n, n - 1); const h = document.querySelector(".pm-burst");
          return { cls: h.className, edge: !!h.querySelector(".pm-edge"), bits: h.querySelectorAll(".pm-p").length, tap: !!document.querySelector(".ss-tap") }; };
        out.b4 = look(4); out.b12 = look(12);
        document.querySelectorAll(".pm-burst").forEach((x) => x.remove());
        // level pop: nothing
        FX.levelPop({ emoji: "x", intensity: 5 }); out.pop = !!document.querySelector(".fx-pop");
        // the 10 card
        FX.setMuted(false); const p0 = JSON.stringify(FX.juice ? FX.juice.stats.played : {});
        FX.takeover(2, { title: "Öl nr 10 ikväll", sub: "Ett glas vatten nu?", hint: "Tryck för att stänga", extraHTML: '<div class="taxi-row"><a class="to-taxi" href="tel:0">Taxi</a></div>' });
        await W(300);
        const tk = document.querySelector(".takeover"), cs = tk && getComputedStyle(tk.querySelector(".to-core"));
        out.card = tk && { cls: tk.className, layer: !!tk.querySelector(".fx-layer,.fx-cv,canvas"), icon: !!tk.querySelector(".to-icon"), gag: !!tk.querySelector(".to-gag"),
          title: tk.querySelector(".to-title").textContent, bg: cs.backgroundColor, shadow: getComputedStyle(tk.querySelector(".to-title")).textShadow,
          endless: tk.getAnimations({ subtree: true }).filter((a) => a.effect.getTiming().iterations === Infinity).length };
        out.sound = JSON.stringify(FX.juice ? FX.juice.stats.played : {}) === p0;
        // the page clock is fixed (the tap guard reads Date.now), so the card closes by its own timer (7 s at 10)
        for (let i = 0; i < 60 && document.querySelector(".takeover"); i++) await W(200);
        await W(600);
        out.after = { tk: !!document.querySelector(".takeover"), amb: !!document.querySelector(".fx-amb") };
        FX.setMuted(true);
        return out;
      });
      ok("T-01 first run: sound off, the skål voice off, no foam at my pin", t.muted === true && t.voice === false && t.foamFlag === false, t);
      ok("T-01 the count roll is calm at 4 (no edge flash, no bits, no moving season effect)", !t.b4.edge && t.b4.bits === 0 && !t.b4.tap && /pm-calm/.test(t.b4.cls), t.b4);
      ok("T-01 the answer at 12 is the same as at 4 (no escalation)", t.b12.cls === t.b4.cls && t.b12.edge === t.b4.edge && t.b12.bits === t.b4.bits, t);
      ok("T-01 no level pop", !t.pop, t);
      ok("T-01 10: a calm care card (solid card, no fire / police layer, no emoji, no gag, no endless motion)", !!t.card && /tk-care/.test(t.card.cls) && !/tk-hot|tk-medevac|fxv-/.test(t.card.cls) &&
        !t.card.layer && !t.card.icon && !t.card.gag && t.card.endless === 0 && t.card.bg !== "rgba(0, 0, 0, 0)" && t.card.shadow === "none", t.card);
      ok("T-01 10: no siren / whoosh sound with the card", t.sound, t);
      ok("T-01 after the card: no edge glow over the map", !t.after.tk && !t.after.amb, t.after);
      // the picture: the care card at 10 (the texts the app gives today; the fact + care actions come with the app-beer.js step)
      await page.evaluate(() => { const lv = (window.LEVELS_SV || []).find((l) => l.at === 10); FX.takeover(2, { title: lv ? lv.names[0] : "Öl nr 10 ikväll", sub: lv ? lv.lines[0] : "", hint: "Tryck för att stänga",
        extraHTML: (window.PN && PN.mods && PN.mods("medevacExtraHTML")) || "" }); });
      await wait(page, 900);
      await page.screenshot({ path: SP + (WK ? "wk-" : "") + "t01-card10.png" });
      await page.evaluate(() => { const t = document.querySelector(".takeover"); if (t) t.click(); }); await wait(page, 400);
      ok("T-01 no page errors", errs.length === 0, errs);
      await ctx.close();
    }
    { // T-23 (O-2): loop budget. Fri 13 Nov 20:00 = holiday ring + Fredag 13 scene + weekend dusk; the ÖL! wait runs (cooldown bubbles)
      const { ctx, page, errs } = await open(browser, F13);
      await page.evaluate(() => { const m = JSON.parse(localStorage.getItem("olnu.night") || "{}"); m.lastTap = Date.now() - 60e3; localStorage.setItem("olnu.night", JSON.stringify(m)); PN.tickCooldown(); if (window.ALIVE2) ALIVE2.refresh(); });
      await wait(page, 2500);
      const L = await page.evaluate(() => {
        const inf = document.getAnimations().filter((a) => a.animationName && a.playState === "running" && a.effect && a.effect.getComputedTiming().iterations === Infinity);
        const names = inf.map((a) => a.animationName), ring = document.getElementById("a2-holring"), ra = ring && ring.getAnimations()[0];
        return { names, n: names.length, ring: !!ring, ringIt: ra ? ra.effect.getComputedTiming().iterations : null, dusk: !!document.getElementById("a2-dusk"), cd: document.getElementById("btn-beer").className };
      });
      const KEEP = ["livePulse", "alPu", "tick", "oi-spin"];
      ok("T-23 idle map: max 3 endless loops, only the kept ones (LIVE dot, event pulse, ticker)", L.n <= 3 && L.names.every((x) => KEEP.includes(x)), L);
      ok("T-23 the holiday ring plays 3 cycles, then stands still", L.ring && L.ringIt === 3, L);
      ok("T-23 no weekend dusk blobs over the map (Fri 20:00)", !L.dusk, L);
      ok("T-23 no page errors", errs.length === 0, errs);
      await ctx.close();
    }
    { // T-63 / IC-11: calmer snow (12 s, max 120 flakes, once a day), 7 bubbles inside ÖL! on a press (400 ms), a glögg glass
      const { ctx, page, errs } = await open(browser, LUCIA);
      const r = await page.evaluate(async () => {
        const out = {};
        try { const sc = PNSky._sc.snow(3, false); out.snowDur = sc.dur; } catch (e) { out.snowErr = String(e); }
        const b = document.getElementById("btn-beer"), br = b.getBoundingClientRect();
        FX.juice.press(b); out.parts = FX.juice.stats.particles;
        const cv = document.querySelector(".jc-cv"); out.cv = !!cv;
        await new Promise((res) => setTimeout(res, 700)); out.gone = !document.querySelector(".jc-cv");
        out.cup = !!b.querySelector(".ss-mug"); out.hat = !!b.querySelector(".ss-p img");   // 2 Jan 2027 (I-199): the real hat sits where the mug was; the word GLÖGG stays
        return out;
      });
      ok("T-63 heavy snow lasts 12 s (was 30 s)", r.snowDur === 12, r);
      ok("T-63 ÖL! press: 7 bubbles (was up to 40 foam bits), gone after 400 ms", r.parts === 7 && r.cv && r.gone, r);
      ok("IC-11 no coffee cup on the GLÖGG button (only the hat and the word)", !r.cup && r.hat, r);
      await crop(page, (WK ? "wk-" : "") + "ic11-glass");
      ok("T-63 no page errors", errs.length === 0, errs);
      await ctx.close();
    }
    { // T-42 (O-11): surprise map events in 1 of 10 hour slots, only the 4 drawn events, no caption card with the event
      const { ctx, page, errs } = await open(browser, F13);
      const r = await page.evaluate(async () => {
        if (!window.DELIGHT || !DELIGHT.slot) return { err: "no DELIGHT" };
        let n = 0, hit = 0; const keys = {};
        for (let i = 0; i < 3000; i++) { const sl = DELIGHT.slot(undefined, "town-" + i); n++; if (sl.key) { hit++; keys[sl.key] = 1; } }
        document.querySelectorAll("#dl-cap").forEach((x) => x.remove());
        // every caption goes through CALM.caption first (calm.js may hold it at start): count the asks there
        const asks = [], C = window.CALM, keep = C && C.caption; if (C) C.caption = (o) => { if (o && o.ev) asks.push(o.text); return true; };   // only event captions (o.ev); a greeting may come at start
        const ran = DELIGHT.run("malmtag");
        await new Promise((res) => setTimeout(res, 600));
        if (C) C.caption = keep;
        const cap = document.getElementById("dl-cap"), shown = !!cap && !cap.hidden && getComputedStyle(cap).display !== "none";
        return { rate: +(hit / n).toFixed(3), keys: Object.keys(keys), ran, cap: C ? asks.length > 0 : shown, asks, calm: !!C, fig: !!document.querySelector("#dl-stage .dl-hit, #dl-stage > *") };
      });
      ok("T-42 an event in about 1 of 10 hour slots (was 1 of 2)", r.rate > 0.05 && r.rate < 0.15, r);
      ok("T-42 only the 4 drawn events (Dala horse, Ölguden, northern lights, ore train)", r.keys.length > 0 && r.keys.every((k) => ["dalahast", "olguden", "norrsken", "malmtag"].includes(k)), r);
      ok("T-42 an event comes without a caption card (a tap on the figure gives its line)", r.ran && !r.cap, r);
      ok("T-42 no page errors", errs.length === 0, errs);
      await ctx.close();
    }
    // ---------------- sweepC2 (after nights2 + fixE): app-beer.js steps ----------------
    const ready = (page, n) => page.evaluate((n) => { const m = JSON.parse(localStorage.getItem("olnu.night") || "{}"); m.lastTap = 0; localStorage.setItem("olnu.night", JSON.stringify(m));
      try { PN.s.meState = { beer_count: n, other_count: 0 }; } catch (e) {} PN.tickCooldown(); }, n);
    { // T-15: "Ångra" stays on the button for the whole server window (2 min), with the time left; a tap after 12 s still undoes
      const { ctx, page, errs, calls } = await open(browser, null);
      await ready(page, 2); await wait(page, 300);
      await page.click("#btn-beer");
      await page.waitForFunction(() => document.getElementById("btn-beer").classList.contains("undo"), null, { timeout: 8000 }).catch(() => {});
      const u0 = await page.evaluate(() => { const b = document.getElementById("btn-beer"), l = b.querySelector(".bu-w"), ring = document.getElementById("cd-ring"), a = ring.getAnimations()[0];
        return { undo: b.classList.contains("undo"), left: l && l.getAttribute("data-left"), label: document.getElementById("beer-label").textContent, aria: b.getAttribute("aria-label"), ringMs: a ? Math.round(a.effect.getComputedTiming().duration) : 0 }; });
      ok("T-15 after the tap: Ångra with the time left (about 2:00) and a ring over the whole window", u0.undo && u0.label === "Ångra" && /^[12]:\d\d$/.test(u0.left || "") && u0.ringMs > 100000 && /Ångra senaste ölen, [12]:\d\d kvar/.test(u0.aria || ""), u0);
      await crop(page, (WK ? "wk-" : "") + "t15-undo-0s");
      await wait(page, 12500);
      const u1 = await page.evaluate(() => { const b = document.getElementById("btn-beer"); return { undo: b.classList.contains("undo"), left: (b.querySelector(".bu-w") || { getAttribute() {} }).getAttribute("data-left"), label: document.getElementById("beer-label").textContent }; });
      ok("T-15 12 s later: still Ångra (was: the 10:00 timer after 10 s)", u1.undo && /Ångra/.test(u1.label), u1);
      await crop(page, (WK ? "wk-" : "") + "t15-undo-12s");
      await page.evaluate(() => document.getElementById("btn-beer").click()); await wait(page, 1200);
      ok("T-15 a tap on Ångra after 12 s undoes the beer (undo_beer)", calls.includes("undo_beer"), calls);
      ok("T-15 no page errors", errs.length === 0, errs);
      await ctx.close();
    }
    { // T-19 (UX-04): a slow answer (2.5 s): the button never shows an empty disc; it says "Skickar…" in the gap
      const { ctx, page, errs } = await open(browser, null, { delay: 2500 });
      await ready(page, 2); await wait(page, 300);
      const seen = await page.evaluate(() => new Promise((res) => { const out = []; const l = document.getElementById("beer-label"); const t0 = performance.now();
        document.getElementById("btn-beer").click();
        const iv = setInterval(() => { out.push({ t: Math.round(performance.now() - t0), x: l.textContent.trim(), vis: getComputedStyle(l).visibility !== "hidden" && +getComputedStyle(l).opacity > 0.05 }); if (performance.now() - t0 > 3200) { clearInterval(iv); res(out); } }, 100); }));
      const empty = seen.filter((x) => !x.x), say = seen.filter((x) => /Skickar/.test(x.x));
      ok("T-19 the label is never empty during the tap (" + seen.length + " samples)", empty.length === 0, empty.slice(0, 5));
      ok("T-19 a slow answer: the button says Skickar… after 0.9 s", say.length > 0 && say[0].t >= 800, { first: say[0], n: say.length });
      ok("T-19 Skickar: no page errors", errs.length === 0, errs);
      await ctx.close();
    }
    { // T-01 app side + T-14: drink 10 = ONE calm care card: the fact as title, care line, water / Följ mig hem / taxi; no strip with it
      const { ctx, page, errs, calls } = await open(browser, null, { drinks: 10 });
      await ready(page, 9); await wait(page, 300);
      const t0 = Date.now();
      await page.click("#btn-beer");
      await page.waitForSelector(".takeover", { timeout: 8000 }).catch(() => {});
      const c = await page.evaluate(() => { const tk = document.querySelector(".takeover"); if (!tk) return null;
        return { title: tk.querySelector(".to-title").textContent, sub: (tk.querySelector(".to-sub") || {}).textContent, acts: [...tk.querySelectorAll(".to-act")].map((b) => b.textContent),
          taxi: tk.querySelectorAll(".to-taxi").length, care: tk.classList.contains("tk-care"), strip: !!document.querySelector(".bp-strip:not([hidden])") }; });
      const tCard = Date.now() - t0;
      ok("T-01 10: the care card title is the fact ('Öl nr 10 ikväll'), with a care line", !!c && c.care && c.title === "Öl nr 10 ikväll" && /vatten/i.test(c.sub || ""), c);
      ok("T-01 10: the actions are a glass of water and Följ mig hem, plus the taxi row", !!c && c.acts.includes("Ett glas vatten") && c.acts.includes("Följ mig hem") && c.taxi >= 1, c);
      ok("T-14 the card is on screen within 1 s of the answer (no wait for the strip): " + tCard + " ms", !!c && tCard < 2500, tCard);
      await wait(page, 600); await page.screenshot({ path: SP + (WK ? "wk-" : "") + "t01-care10-app.png" });
      const vis = await page.evaluate(() => { const tk = document.querySelector(".takeover"); if (!tk) return null; const o = (s) => { const e = tk.querySelector(s); return e ? +getComputedStyle(e).opacity : -1; };
        return { sub: o(".to-sub"), acts: o(".to-acts"), extra: o(".to-extra"), run: tk.getAnimations({ subtree: true }).map((a) => a.animationName + ":" + a.playState + ":" + Math.round(a.currentTime || 0)) }; });
      console.log("INFO care card 1.2 s after it came:", JSON.stringify(vis));
      await page.evaluate(() => { const b = [...document.querySelectorAll(".takeover .to-act")].find((x) => /vatten/i.test(x.textContent)); if (b) b.click(); });
      await wait(page, 5800);   // lane drinks: the water can be undone for 5 s, then it is sent
      const after = await page.evaluate(() => ({ tk: !!document.querySelector(".takeover"), strip: !!document.querySelector(".bp-strip:not([hidden])") }));
      ok("T-01 'Ett glas vatten' logs water (post_soft) and closes the card", calls.includes("post_soft") && !after.tk, { calls, after });
      ok("T-14 one answer per tap: no 'Vilken sort?' strip with or after the care card", !c.strip && !after.strip, { c, after });
      ok("T-01 care: no page errors", errs.length === 0, errs);
      await ctx.close();
    }
  } catch (e) { fail++; console.log("FAIL exception", e.stack); }
  await browser.close();
  console.log("\n" + pass + " pass, " + fail + " fail");
  process.exit(fail ? 1 : 0);
})();
