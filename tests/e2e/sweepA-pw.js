// sweepA-pw.js — lane sweepA (review sweep 13 Dec 2026, TRIAGE lane A: sheets, flicker + the sheet system). Owner, iPhone 13 Pro
// Max: "a lot of unwanted pop-ups; menus show, disappear for a millisecond, and show again" (I-152). Checks, in item order:
//   AN-03  reduced motion: a sheet body never fades out after its content showed (no opacity transition on the hold).
//   DR-01 / AN-07  one open path: the sheet starts off screen (translateY(100%)), no scale, no overshoot; the h2 top only moves
//          one way during an open; the first frame has the final title (no "Topplista ikväll" → "Topplistor", no emoji → icon swap).
//   AN-02  a cache hit shows the real body in the first frame (no skeleton shell, no hold, no fade from 0); a cold open shows ONE
//          skeleton geometry and then the content with no blank frame between.
//   AN-01  Profil | Inställningar = panes of one sheet: a tab tap never blanks the body or the tab bar (same bar element).
//   AN-04  the settings rows are grouped before the first frame (no regroup after); the profile hero does not re-paint its
//          avatar / karaktär card (same nodes) when its data comes.
//   AN-05  a toast that a newer toast replaced never comes back.
//   UX-07  the map HUD chips and the LIVE ticker are under the sheet backdrop.
//   PR-12  Grupper: a failed first my_groups answer is retried once (skeleton row, not the error text).
//   AN-11  Profil | Inställningar: the selected tab and the pane change in the same frame.
//   DR-13  a settings page title = the row name; the sheet title is not repeated as the first tab.
//   DR-16  numbers (profile tiles) use the sans font with tabular figures, not the stencil font.
// Usage: node sweepA-pw.js <port> [wk]    wk = WebKit as an iPhone 13 Pro Max (the owner's phone), else Chromium 390x844.
// Mocked Supabase (d2-helpers). Pictures: $TEST_OUT/logs/sweepA-shots/.
const fs = require("fs");
const pw = require("playwright");
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const { OUT, CHROME } = require("./env.js");
const WK = process.argv[3] === "wk";
const ONLY = process.env.SWA_ONLY ? new RegExp(process.env.SWA_ONLY) : null;   // run one part: SWA_ONLY=AN-03
const SP = OUT + "logs/sweepA-shots/"; fs.mkdirSync(SP, { recursive: true });
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + (WK ? "[wk] " : "") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 700)); };
const part = (id) => !ONLY || ONLY.test(id);
const MINF = WK ? 1 : 3;   // headless WebKit paints few frames under load: a motion check needs fewer samples there

// Per-frame sampler of the sheet + a record of every Web Animation started on #sheet.
const INIT = () => {
  const W = window; W.__sa = { on: false, f: [], an: [] };
  const oa = Element.prototype.animate;
  Element.prototype.animate = function (kf, o) {
    if (this.id === "sheet") try { W.__sa.an.push({ kf: JSON.parse(JSON.stringify(kf)), dur: o && o.duration, ease: o && o.easing, t: performance.now() }); } catch (e) {}
    return oa.apply(this, arguments);
  };
  function eff(e) { let o = 1; for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === "none") return 0; o *= parseFloat(cs.opacity); } return o; }
  function s() {
    if (!W.__sa.on) return;
    const sh = document.getElementById("sheet"), b = document.getElementById("sheet-body"), h2 = document.getElementById("sheet-title");
    const f = { t: Math.round(performance.now() - W.__sa.t0) };
    if (sh && !sh.hidden) {
      const kids = [...b.children].filter((c) => !c.classList.contains("wm-shell") && c.getBoundingClientRect().height > 0);
      f.top = Math.round(h2.getBoundingClientRect().top * 10) / 10; f.title = h2.textContent; f.html = h2.innerHTML.length;
      f.bo = +eff(b).toFixed(2); f.shell = !!b.querySelector(":scope > .wm-shell"); f.cont = b.classList.contains("wm-cont");
      f.hold = b.classList.contains("wm-hold"); f.n = kids.length; f.vis = kids.length > 0 && getComputedStyle(kids[0]).visibility !== "hidden";
      const bar = b.querySelector(":scope > .pf-tabs"); f.bar = bar ? (bar.__saId || (bar.__saId = Math.random().toString(36).slice(2, 7))) : "";
      f.barOp = bar ? +eff(bar).toFixed(2) : -1; f.sec = b.querySelectorAll(":scope > section.ds-section").length;
      const sel = b.querySelector('.pf-tabs [aria-selected="true"]'); f.sel = sel ? sel.getAttribute("data-pf") : "";
      f.pane = b.querySelector(".set-hub") ? "s" : b.querySelector(".pf-hero, #set-name") ? "p" : "";
      const gc = b.querySelector(".gcard"); f.gc = gc && gc.getBoundingClientRect().height ? Math.round(gc.getBoundingClientRect().top - h2.getBoundingClientRect().top) : null;
      const av = b.querySelector(".pf-hero .pf-av"), hero = b.querySelector(".pf-hero");
      f.av = av ? (av.__saId || (av.__saId = Math.random().toString(36).slice(2, 7))) : ""; f.heroH = hero ? Math.round(hero.getBoundingClientRect().height) : 0;
      f.cta = !!b.querySelector(".pf-hero > .avw-cta");
      if (bar) {   // where the selection LOOKS to be: a visible marker, else the tab with a filled background (x centre)
        const mk = [...bar.querySelectorAll(".sa-mark, .pn-seg-mark")].find((m) => getComputedStyle(m).display !== "none" && m.getBoundingClientRect().width);
        const fill = [...bar.querySelectorAll("button")].find((x) => { const c = getComputedStyle(x).backgroundColor; return c && c !== "transparent" && !/rgba\(0, 0, 0, 0\)/.test(c); });
        const r = (mk || fill || bar).getBoundingClientRect(); f.vx = Math.round(r.left + r.width / 2);
      }
    }
    W.__sa.f.push(f); requestAnimationFrame(s);
  }
  W.__saStart = () => { W.__sa.f = []; W.__sa.an = []; W.__sa.t0 = performance.now(); W.__sa.on = true; requestAnimationFrame(s); };
  W.__saStop = () => { W.__sa.on = false; return { f: W.__sa.f.filter((x) => x.top !== undefined), an: W.__sa.an }; };
};

async function open(browser, o = {}) {
  const { ctx, page } = await ctxFor(browser, WK ? { width: 428, height: 926 } : { width: 390, height: 844 }, { reduced: !!o.reduced, noSW: true });
  await page.addInitScript(INIT);
  const errs = []; page.on("pageerror", (e) => { if (!/access control checks/.test(e.message)) errs.push(e.message); });
  if (o.route) await o.route(page);
  await boot(page);
  await page.evaluate(() => { for (const s of ["#install-close", ".mn-note-ok"]) { const e = document.querySelector(s); if (e) e.click(); } });
  await wait(page, 500);
  return { ctx, page, errs };
}
async function tap(page, sel) {
  const b = await page.evaluate((s) => { const e = typeof s === "string" ? document.querySelector(s) : null; if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, sel);
  if (!b) return false; await page.touchscreen.tap(b[0], b[1]); return true;
}
async function tapText(page, sel, re) {
  const b = await page.evaluate(([s, r]) => { const e = [...document.querySelectorAll(s)].find((x) => new RegExp(r).test(x.textContent.trim()) && x.getBoundingClientRect().width > 0); if (!e) return null;
    const q0 = e.getBoundingClientRect(); if (q0.bottom > innerHeight - 8 || q0.top < 0) e.scrollIntoView({ block: "center" }); const q = e.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; }, [sel, re]);
  if (!b) return false; await page.touchscreen.tap(b[0], b[1]); return true;
}
async function closeSheet(page) {
  await page.evaluate(() => { const c = document.getElementById("sheet-close"), s = document.getElementById("sheet"); if (c && s && !s.hidden) c.click(); });
  await wait(page, 650);
}
// record a tap (or an action) for ms, and on a slow machine until MINF frames with real content (of this pane) are painted, 10 s at most:
// headless WebKit beside a heavy map test painted not one frame in 1.5 s, and "nothing seen" is not "wrong"
async function rec(page, act, ms, pane) {
  await page.evaluate(() => window.__saStart());
  await act();
  await wait(page, ms || 1500);
  await page.waitForFunction(([n, p]) => window.__sa.f.filter((x) => x.top !== undefined && x.vis && x.n > 0 && !x.shell && !x.hold && (!p || x.pane === p)).length >= n, [MINF, pane || ""], { timeout: 10000, polling: 100 }).catch(() => {});
  return page.evaluate(() => window.__saStop());
}
// after the first frame with visible content, any frame with body opacity < 1 = a blink
function dipAfterContent(f) {
  let seen = false;
  for (const x of f) { if (x.bo >= 0.99 && x.vis && x.n > 0 && !x.shell) seen = true; else if (seen && x.bo < 0.99) return x; }
  return null;
}
// the h2 top only moves one way (its value only goes down: the sheet rises) during an open
function backStep(f) { let prev = null; for (const x of f) { if (prev !== null && x.top > prev + 1) return { t: x.t, from: prev, to: x.top }; prev = x.top; } return null; }

(async () => {
  const browser = WK ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: CHROME });
  if (WK) {   // the owner's phone: iPhone 13 Pro Max (WebKit)
    const dev = pw.devices["iPhone 13 Pro Max"], orig = browser.newContext.bind(browser);
    browser.newContext = (o) => orig(Object.assign({}, o, { userAgent: dev.userAgent, viewport: dev.viewport, deviceScaleFactor: dev.deviceScaleFactor, isMobile: true, hasTouch: true, serviceWorkers: "block" }));
  }
  try {
    if (part("AN-03")) { // ---- AN-03 reduced motion: open Profil twice, no frame with body opacity < 1 after the first content ----
      const { ctx, page, errs } = await open(browser, { reduced: true });
      for (const k of [1, 2]) {
        const r = await rec(page, () => tap(page, "#btn-settings"), 1600);
        const d = dipAfterContent(r.f);
        ok("AN-03 reduced motion: Profil open #" + k + " never fades out after its content showed", r.f.length > 0 && !d, { dip: d, n: r.f.length, first: r.f.slice(0, 6) });
        await closeSheet(page);
      }
      const r2 = await rec(page, () => tap(page, "#btn-groups"), 1600);
      ok("AN-03 reduced motion: Grupper open never fades out after its content showed", r2.f.length > 0 && !dipAfterContent(r2.f), { dip: dipAfterContent(r2.f) });
      ok("AN-03 no page errors", errs.length === 0, errs.slice(0, 3));
      await ctx.close();
    }
    if (part("DR-01") || part("AN-02")) { // ---- DR-01 / AN-07 one open path + AN-02 cache hit = real body in frame 1 ----
      const { ctx, page, errs } = await open(browser);
      // sweepE T-30/T-35 (14 Dec): no 🏆 and no rail 🍺 any more; their sheets open from the town pill (Ute nu) and the Min kväll chip
      const S = [["Grupper", "#btn-groups"], ["Du", "#btn-settings"], ["Ute nu", "#live-count"], ["Event", "#pn-evs"], ["Min kväll", "#pn-ikv2"]];
      for (const [name, sel] of S) {
        for (const k of [1, 2]) {
          let tapped = false;
          const r = await rec(page, async () => { tapped = await tap(page, sel); }, 1500);
          if (!tapped) { console.log("INFO no " + sel); break; }
          const a = r.an[0], kf0 = a && a.kf[0] ? String(a.kf[0].transform || "") : "", ease = a ? String(a.ease || "") : "";
          const nums = (/\(([^)]*)\)/.exec(ease) || [, ""])[1].split(",").map(Number);
          const over = /^cubic-bezier/.test(ease) ? nums[1] > 1 || nums[3] > 1 || nums[1] < 0 || nums[3] < 0 : /^linear\(/.test(ease) ? nums.some((v) => v > 1) : true;
          const h = await page.evaluate(() => document.getElementById("sheet").offsetHeight);
          const px = /translateY\((-?[\d.]+)px\)/.exec(kf0);
          const offScreen = /translateY\(100%\)/.test(kf0) || (px && +px[1] >= h - 2);
          if (part("DR-01")) {
            ok(`DR-01 ${name} #${k}: the open slide starts off screen (translateY(100%)), no scale`, !!a && offScreen && !/scale/.test(JSON.stringify(a.kf)), { kf: a && a.kf, h });
            ok(`DR-01 ${name} #${k}: the slide easing has no overshoot (AN-07)`, !!a && !over, { ease, dur: a && a.dur });
            const back = backStep(r.f), first = r.f[0], last = r.f[r.f.length - 1];
            ok(`DR-01 ${name} #${k}: the h2 top only moves up during the open (never down again)`, r.f.length >= Math.min(2, MINF) && !back, { back, frames: r.f.length });
            ok(`DR-01 ${name} #${k}: the first painted frame is low (the sheet was not painted open first)`, !!first && !!last && (WK || first.top >= last.top + 150), { first: first && first.top, last: last && last.top });
            const titles = [...new Set(r.f.map((x) => x.title))];
            ok(`DR-01 ${name} #${k}: one title from the first frame (no rename, no emoji → icon swap)`, titles.length === 1 && !/[\u{1F300}-\u{1FAFF}]/u.test(titles[0]) && titles[0] !== "Topplista ikväll", titles);
          }
          if (part("AN-02") && k === 2) {
            const f0 = r.f[0];
            ok(`AN-02 ${name}: 2nd open (cache hit) shows the real body in the first frame (no skeleton shell, no hold)`, !!f0 && !f0.shell && !f0.hold && f0.n > 0 && f0.vis && f0.bo >= 0.99, { f0 });
            const dip = r.f.find((x) => x.bo < 0.99 || x.shell);
            ok(`AN-02 ${name}: 2nd open never shows a blank or skeleton frame`, !dip, dip);
            if (name === "Grupper") {   // nothing is put in above the list after the first frame (the "N vänner ute nu" card came 60 ms late)
              const gs = [...new Set(r.f.map((x) => x.gc))];
              ok("AN-02 Grupper: 2nd open, the group list is in its place from the first frame (no late insert above it)", gs.length === 1 && gs[0] !== null, gs);
            }
          }
          await closeSheet(page);
        }
      }
      if (part("AN-02")) {   // a cold open: data on the network. ONE skeleton geometry, then the content with no blank frame
        await page.evaluate(() => {
          const b = document.createElement("button"); b.id = "sa-cold"; b.textContent = "kall"; b.style.cssText = "position:fixed;left:150px;top:420px;z-index:5000;width:90px;height:44px";
          b.onclick = () => window.PN.openSheet("sweepA kall", (body) => { const ul = document.createElement("ul"); body.appendChild(ul);
            window.WARM.rpc("my_stats", { sa: Math.random() }, () => new Promise((r) => setTimeout(() => r({ data: [], error: null }), 900))).then(() => {
              for (let i = 0; i < 4; i++) ul.appendChild(document.createElement("li")).textContent = "rad " + i; }); });
          document.body.appendChild(b);
        });
        for (const k of [1, 2]) {
          const r = await rec(page, () => tap(page, "#sa-cold"), 1700);
          const held = r.f.filter((x) => x.hold), cont = held.every((x) => x.cont && x.bo >= 0.99);
          const blank = r.f.find((x) => x.bo < 0.99 || (!x.hold && !x.vis));
          const end = r.f[r.f.length - 1];
          ok(`AN-02 cold open #${k}: skeleton rows (one geometry, opacity 1) while the data is on its way`, held.length > 0 && cont && !r.f.some((x) => x.shell), { held: held.length, f: r.f.slice(0, 3) });
          ok(`AN-02 cold open #${k}: rows → content with no blank frame (no fade from 0)`, !blank && end && !end.hold && end.vis, { blank, end });
          await closeSheet(page);
        }
      }
      ok("DR-01 / AN-02 no page errors", errs.length === 0, errs.slice(0, 3));
      await ctx.close();
    }
    if (part("AN-04")) { // ---- AN-04 no regroup after the first frame; the profile hero keeps its avatar + card nodes ----
      const { ctx, page, errs } = await open(browser);
      for (const k of [1, 2]) {
        const r = await rec(page, () => tap(page, "#btn-settings"), 1500);
        const vis = r.f.filter((x) => x.bo >= 0.99 && !x.hold && x.vis);
        const secs = [...new Set(vis.map((x) => x.sec))], avs = [...new Set(vis.map((x) => x.av).filter(Boolean))], hh = [...new Set(vis.map((x) => x.heroH))];
        ok(`AN-04 Profil open #${k}: the rows are grouped in the first visible frame (no regroup after)`, vis.length >= MINF && secs.length === 1 && secs[0] > 0, { secs, n: vis.map((x) => x.n).join(",") });
        ok(`AN-04 Profil open #${k}: the hero keeps one avatar node and one height while in view`, avs.length === 1 && hh.length === 1, { avs, hh });
        await closeSheet(page);
      }
      await tap(page, "#btn-settings"); await wait(page, 1200);
      const r2 = await rec(page, () => tapText(page, "#sheet-body > .pf-tabs button", "^Inställningar$"), 1200, "s");
      const v2 = r2.f.filter((x) => x.pane === "s"), s2 = [...new Set(v2.map((x) => x.sec))];
      ok("AN-04 Inställningar: grouped in its first frame (no regroup after)", v2.length >= MINF && s2.length === 1, { s2 });
      ok("AN-04 no page errors", errs.length === 0, errs.slice(0, 3));
      await ctx.close();
    }
    if (part("AN-05")) { // ---- AN-05 a toast that a newer toast replaced never comes back ----
      const { ctx, page, errs } = await open(browser);
      const seen = await page.evaluate(() => new Promise((res) => {
        const log = [], box = document.getElementById("toasts");
        const mo = new MutationObserver(() => { [...box.children].forEach((x) => { const t = x.textContent; if (log[log.length - 1] !== t) log.push(t); }); });
        mo.observe(box, { childList: true, subtree: true });
        document.dispatchEvent(new Event("pointerdown"));   // a tap: the next toast is its answer (rank 1)
        window.PN.toast("sweepA svar A");
        setTimeout(() => window.PN.toast("sweepA larm B", { urgent: true, ms: 900 }), 1500);
        setTimeout(() => { mo.disconnect(); res({ log, now: [...box.children].map((x) => x.textContent) }); }, 6500);
      }));
      const iB = seen.log.indexOf("sweepA larm B"), back = iB >= 0 && seen.log.slice(iB + 1).some((t) => /svar A/.test(t));
      ok("AN-05 toast A (answer), then urgent B: B shows, A does not come back after B", seen.log[0] === "sweepA svar A" && iB > 0 && !back, seen);
      const err = await page.evaluate(() => new Promise((res) => {
        const log = [], box = document.getElementById("toasts");
        const mo = new MutationObserver(() => { [...box.children].forEach((x) => { const t = x.textContent.trim(); if (t && log[log.length - 1] !== t) log.push(t); }); });
        mo.observe(box, { childList: true, subtree: true });
        window.PN.toast("sweepA fel E", { err: true, ms: 1500, exact: true });   // exact: stay as long as ms says (js/msgs.js: else a message stays 4 s at least)
        setTimeout(() => window.PN.toast("sweepA fel F", { err: true, ms: 900, exact: true }), 300);
        setTimeout(() => { mo.disconnect(); res(log); }, 4000);
      }));
      ok("AN-05 an error (rank 3) that a newer error replaced may still wait and come back", err.some((x) => /fel F/.test(x)) && err.findIndex((x) => /fel E/.test(x)) < err.findIndex((x) => /fel F/.test(x)) && err.slice(err.findIndex((x) => /fel F/.test(x)) + 1).some((x) => /fel E/.test(x)), err);
      ok("AN-05 no page errors", errs.length === 0, errs.slice(0, 3));
      await ctx.close();
    }
    if (part("UX-07")) { // ---- UX-07 the map HUD is under the sheet backdrop; a tall bar sheet hides the HUD chips ----
      const { ctx, page, errs } = await open(browser);
      const hits = (sels) => page.evaluate((ss) => ss.map((s) => { const e = document.querySelector(s); if (!e) return s + ":none"; const r = e.getBoundingClientRect(); if (!r.width) return s + ":hidden";
        const h = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 12)); return s + ":" + (h && (h.id || String(h.className)).slice(0, 20)) + ":" + getComputedStyle(e).opacity; }), sels);
      await tap(page, "#btn-groups"); await wait(page, 1200);
      const h1 = await hits([".hud-left", ".ticker", "#tk-live"]);
      ok("UX-07 #sheet open: the HUD chips and the LIVE ticker are under the backdrop", h1.every((x) => /:backdrop:|:sheet|:hidden|:none/.test(x)), h1);
      await closeSheet(page);
      const pin = await page.evaluate(() => { const e = [...document.querySelectorAll(".leaflet-marker-icon.cm, .pill, [data-bar]")].find((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.top > 260 && r.top < 700; }); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
      if (pin) await page.touchscreen.tap(pin[0], pin[1]);
      await wait(page, 1500);
      const hasBar = await page.evaluate(() => !!document.querySelector("body > .leaflet-popup.olnu-sheet"));
      if (!hasBar) ok("UX-07 a bar sheet opens from a bar pin (test setup)", false, { pin });
      else {
        await page.evaluate(() => { const c = document.querySelector("body > .leaflet-popup.olnu-sheet .leaflet-popup-content"); const pp = c.closest(".leaflet-popup"); pp.style.setProperty("max-height", "30vh", "important"); pp.style.setProperty("overflow", "hidden", "important"); });   // a low bar sheet (the iPhone 13 Pro Max one is over half the screen already)
        await page.waitForFunction(() => !document.documentElement.classList.contains("pn-bar-tall"), null, { timeout: 2500, polling: 100 }).catch(() => {});
        await wait(page, 300);
        const low = await page.evaluate(() => { const h = document.querySelector(".hud-left"); return { op: getComputedStyle(h).opacity, tall: document.documentElement.classList.contains("pn-bar-tall"), top: Math.round(document.querySelector("body > .leaflet-popup.olnu-sheet").getBoundingClientRect().top) }; });
        await page.evaluate(() => { const c = document.querySelector("body > .leaflet-popup.olnu-sheet .leaflet-popup-content"); const pp = c.closest(".leaflet-popup"); pp.style.removeProperty("max-height"); pp.style.removeProperty("overflow"); c.style.minHeight = "72vh"; });   // a tall bar sheet (folds open)
        await page.waitForFunction(() => document.documentElement.classList.contains("pn-bar-tall"), null, { timeout: 2500, polling: 100 }).catch(() => {});
        await wait(page, 500);   // the fade (--m-3)
        const tall = await page.evaluate(() => { const h = document.querySelector(".hud-left"), r = document.querySelector(".pn-rail"); return { op: getComputedStyle(h).opacity, pe: getComputedStyle(h).pointerEvents, rail: r ? getComputedStyle(r).opacity : "none", top: Math.round(document.querySelector("body > .leaflet-popup.olnu-sheet").getBoundingClientRect().top) }; });
        ok("UX-07 a bar sheet under half the screen keeps the HUD", low.op === "1" && !low.tall, low);
        ok("UX-07 a bar sheet over half the screen hides the HUD chips and the rail (no chip floats next to it)", tall.op === "0" && tall.pe === "none" && (tall.rail === "0" || tall.rail === "none"), tall);
        await page.evaluate(() => { const c = document.querySelector("body > .leaflet-popup.olnu-sheet .leaflet-popup-content"); c.style.minHeight = ""; const pp = c.closest(".leaflet-popup"); pp.style.setProperty("max-height", "30vh", "important"); pp.style.setProperty("overflow", "hidden", "important"); });
        await page.waitForFunction(() => !document.documentElement.classList.contains("pn-bar-tall"), null, { timeout: 2500, polling: 100 }).catch(() => {});
        await wait(page, 500);
        const back = await page.evaluate(() => getComputedStyle(document.querySelector(".hud-left")).opacity);
        ok("UX-07 the HUD comes back when the bar sheet is low again", back === "1", back);
      }
      ok("UX-07 no page errors", errs.length === 0, errs.slice(0, 3));
      // the shared filter in fixed-clock.js: the browser's ResizeObserver notice is no page error (this check was red for it), a real error still is
      const n0 = errs.length;
      const seen = await page.evaluate(() => new Promise((res) => {
        let n = 0, i = 0; const on = (e) => { if (/^ResizeObserver loop/.test(e.message)) n++; }; addEventListener("error", on);
        const d = document.createElement("div"); d.style.cssText = "position:fixed;left:0;top:0;width:10px;height:10px;opacity:0"; document.body.appendChild(d);
        new ResizeObserver(() => { if (i++ < 3) d.style.width = (11 + i) + "px"; }).observe(d);
        const end = Date.now() + 5000; (function look() { if (!n && Date.now() < end) return setTimeout(look, 50); removeEventListener("error", on); d.remove(); setTimeout(() => { throw new Error("sweepA: a real error"); }, 0); setTimeout(() => res(n), 300); })();
      }));
      await wait(page, 200);
      ok("the browser's ResizeObserver notice is not counted as a page error, a real error is", seen > 0 && errs.length === n0 + 1 && /a real error/.test(errs[n0]), { seen, errs: errs.slice(n0) });
      await ctx.close();
    }
    if (part("PR-12")) { // ---- PR-12 Grupper: a failed first my_groups answer is retried once; skeleton, not the error text ----
      let failUntil = 0, calls = 0;   // every my_groups answer fails until failUntil (the tap's prefetch and the sheet's own call)
      const route = (page) => page.route(/rest\/v1\/rpc\/my_groups\b/, (r) => { calls++; if (Date.now() < failUntil) return r.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ code: "P0001", message: "not ready" }) }); return r.fallback(); });
      const { ctx, page, errs } = await open(browser, { route });
      for (const [ms, label] of [[700, "a failed first answer"], [6000, "a failed answer and a failed retry"]]) {
        await page.evaluate(() => { if (window.WARM) window.WARM.clear(); });
        failUntil = Date.now() + ms; calls = 0;
        await page.evaluate(() => { window.__pr12 = []; const t0 = performance.now(); (function f() { const b = document.getElementById("sheet-body"); if (b) { const err = [...b.querySelectorAll("li.muted")].some((x) => /gick fel|went wrong/i.test(x.textContent)); window.__pr12.push({ t: Math.round(performance.now() - t0), err, cards: b.querySelectorAll(".gcard").length, skel: !!b.querySelector("li.sm-skel, li.muted") }); } if (performance.now() - t0 < 3200) requestAnimationFrame(f); })(); });
        await tap(page, "#btn-groups"); await wait(page, 3400);
        const fr = await page.evaluate(() => window.__pr12);
        const sawErr = fr.some((x) => x.err), end = fr[fr.length - 1] || {};
        if (ms < 1000) ok("PR-12 Grupper after " + label + ": no error text, the groups come (2 calls)", !sawErr && end.cards > 0 && calls >= 2, { sawErr, end, calls });
        else ok("PR-12 Grupper after " + label + ": the error text shows (only after the retry)", end.err && calls >= 2, { end, calls });
        await closeSheet(page);
      }
      ok("PR-12 no page errors", errs.length === 0, errs.slice(0, 3));
      await ctx.close();
    }
    if (part("DR-16") || part("DR-13")) { // ---- DR-16 numbers font; DR-13 a settings page title = its row name ----
      const { ctx, page, errs } = await open(browser);
      await tap(page, "#btn-settings"); await wait(page, 1400);
      const pf = await page.evaluate(() => [...document.querySelectorAll("#sheet-body .pf-hero .pf-tile b")].map((b) => { const cs = getComputedStyle(b); return { t: b.textContent, f: cs.fontFamily, w: cs.fontWeight, num: cs.fontVariantNumeric }; }));
      if (part("DR-16")) ok("DR-16 Profil tiles: numbers in Chakra Petch 700 tabular (not Black Ops One)", pf.length > 0 && pf.every((x) => /Chakra Petch/.test(x.f.split(",")[0]) && +x.w >= 700 && /tabular-nums/.test(x.num)), pf);
      if (part("DR-13")) {
        await tapText(page, "#sheet-body > .pf-tabs button", "^Inställningar$"); await wait(page, 800);
        const rows = await page.evaluate(() => [...document.querySelectorAll(".set-hub > .ds-row")].filter((r) => r.getBoundingClientRect().height > 0).map((r) => (r.querySelector(".ds-row-t > span") || r).textContent.trim()));
        const bad = [];
        for (const name of rows) {
          if (/Bjud in/.test(name)) continue;   // opens its own sheet
          const ok1 = await tapText(page, ".set-hub > .ds-row .ds-row-t > span", "^" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$"); await wait(page, 500);
          const st = await page.evaluate(() => { const h = document.getElementById("sheet-title"); return { title: h.textContent, cut: h.scrollWidth > h.clientWidth + 1 }; });
          if (!ok1 || st.title !== name || st.cut) bad.push({ name, st });
          await tapText(page, "#sheet-body .g-back, #pn-back", "."); await wait(page, 500);
          const back = await page.evaluate(() => !!document.querySelector(".set-hub:not([hidden])"));
          if (!back) { await page.evaluate(() => { const b = document.querySelector("#sheet-body .g-back:not([hidden])") || document.querySelector("#pn-back:not([hidden])"); if (b) b.click(); }); await wait(page, 900); }   // lane drinks: "Stora knappen" is a sheet of its own, its ‹ is in the header (an icon)
        }
        ok("DR-13 every Inställningar page title = its row name, on one line (" + rows.length + " rows)", rows.length >= 6 && bad.length === 0, { bad, rows });
      }
      await closeSheet(page);
      if (part("DR-16")) {
        await tap(page, "#pn-ikv2"); await wait(page, 1300);   // sweepE T-35: Min kväll = the chip (the rail 🍺 is gone)
        const nl = await page.evaluate(() => [...document.querySelectorAll("#sheet-body .nl-stat b")].map((b) => getComputedStyle(b).fontFamily.split(",")[0]));
        ok("DR-16 Min kväll tiles: numbers in Chakra Petch", nl.length > 0 && nl.every((f) => /Chakra Petch/.test(f)), nl);
        await closeSheet(page);
      }
      ok("DR-16 / DR-13 no page errors", errs.length === 0, errs.slice(0, 3));
      await ctx.close();
    }
    if (part("AN-01") || part("AN-11")) { // ---- AN-01 Profil | Inställningar = panes of one sheet; AN-11 marker in the same frame ----
      const { ctx, page, errs } = await open(browser);
      await tap(page, "#btn-settings"); await wait(page, 1500);
      for (const [to, lab] of [["s", "Inställningar"], ["p", "Profil"], ["s", "Inställningar"]]) {
        const before = await page.evaluate(() => { const b = document.querySelector("#sheet-body > .pf-tabs"); if (b && !b.__saId) b.__saId = Math.random().toString(36).slice(2, 7); return b ? b.__saId : ""; });
        const r = await rec(page, () => tapText(page, "#sheet-body > .pf-tabs button", "^" + lab + "$"), 900, to);
        const bad = r.f.find((x) => x.bar !== before || x.barOp < 0.99 || x.bo < 0.99 || x.hold || x.n < 2);
        const end = r.f[r.f.length - 1] || {};
        if (part("AN-01")) {
          ok(`AN-01 tab → ${lab}: the body and the tab bar never blank (same bar element, opacity 1, no hold)`, r.f.length >= MINF && !bad, { bad, before });
          ok(`AN-01 tab → ${lab}: the ${lab} pane is in, its tab selected, title in place`, end.pane === to && end.sel === to && end.title === "Du", end);   // sweepE T-31: the hub title stays "Du" (the tabs say Profil | Inställningar)
          const sw = r.f.findIndex((x) => x.pane === to), one = sw >= 0 && r.f.slice(sw).every((x) => x.pane === to);
          ok(`AN-01 tab → ${lab}: one swap (old pane → new pane, no step between)`, one && sw >= 0 && r.f.slice(0, sw).every((x) => x.pane && x.pane !== to), r.f.map((x) => x.pane).join(""));
        }
        if (part("AN-11") && !WK) {   // headless WebKit paints too few frames for a motion check; the order check below runs there too
          const vx = r.f.filter((x) => x.vx !== undefined).map((x) => x.vx), dir = Math.sign(vx[vx.length - 1] - vx[0]);
          let backw = null; for (let i = 1; i < vx.length; i++) if (Math.sign(vx[i] - vx[i - 1]) === -dir && Math.abs(vx[i] - vx[i - 1]) > 4) { backw = { i, from: vx[i - 1], to: vx[i] }; break; }
          ok(`AN-11 tab → ${lab}: the selection moves one way only, from the old tab to the new one (no jump back to the old tab)`, vx.length >= MINF && dir !== 0 && !backw, { backw, vx: vx.slice(0, 24) });
        }
        if (part("AN-11")) {
          const sw = r.f.findIndex((x) => x.pane === to);
          ok(`AN-11 tab → ${lab}: the tab state (aria-selected) and the pane change in the same frame`, sw >= 0 && r.f[sw].sel === to && r.f.slice(0, sw).every((x) => x.sel !== to), r.f.map((x) => x.sel + x.pane).join(" "));
        }
        await wait(page, 300);
      }
      ok("AN-01 no page errors", errs.length === 0, errs.slice(0, 3));
      await ctx.close();
    }
  } catch (e) { fail++; console.log("FAIL exception", e && e.stack ? e.stack.split("\n").slice(0, 4).join(" | ") : e); }
  await browser.close();
  console.log(`sweepA${WK ? " [wk]" : ""}: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
