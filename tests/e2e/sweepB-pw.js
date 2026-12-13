// sweepB-pw.js — review 13 Dec 2026, lane sweepB (TRIAGE lane B): pop-up budget (js/popq.js = PN.popq), start, ticker.
// Each check FAILS on the old code (origin/big-update c78c333) and PASSES on the new code, unless it says "guard".
// Chromium (Android 360 px) AND WebKit (iPhone 13 Pro Max UA, 428 px). Mocked Supabase (d2-helpers).
// Usage: node sweepB-pw.js <port> [chromium|webkit|both]   env SHOTS=<dir> = pictures for the contact sheet
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const pw = require("playwright");
const ENG = ({ wk: "webkit" })[process.argv[3]] || process.argv[3] || "both", SHOTS = process.env.SHOTS || "";
let pass = 0, fail = 0;
const ok = (eng, m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + "[" + eng + "] " + m, c || x === undefined ? "" : JSON.stringify(x).slice(0, 600)); };

// Pop-up logger: transient items that pop up (toast, caption, radar, tip banner, log note, takeover) with the time since the
// page start and since the last real tap. The ticker, the HUD chips and sheets are not pop-ups here.
const POPLOG = () => {
  window.__pops = []; window.__tap = -1e9; const seen = new Set();
  document.addEventListener("pointerdown", (e) => { if (e.isTrusted) window.__tap = performance.now(); }, true);
  const SEL = "#toasts > *, #dl-cap.dl-in, .dl-empty.dl-in, #install-banner, #pnlog-note, .takeover";
  const vis = (e) => { if (e.hidden || !e.isConnected) return false; const s = getComputedStyle(e); if (s.display === "none" || s.visibility === "hidden" || +s.opacity < 0.1) return false;
    const r = e.getBoundingClientRect(); return r.width > 10 && r.height > 10; };
  setInterval(() => { const now = performance.now(), cur = new Set();
    document.querySelectorAll(SEL).forEach((e) => { if (!vis(e)) return; const k = (e.id || e.className || "x") + "|" + (e.textContent || "").trim().slice(0, 50); cur.add(k);
      if (!seen.has(k)) { seen.add(k); window.__pops.push({ t: Math.round(now), k, cls: String(e.className || ""), txt: (e.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80), sinceTap: Math.round(now - window.__tap), keep: e.hasAttribute("data-keep") }); } });
    [...seen].forEach((k) => { if (!cur.has(k)) seen.delete(k); }); }, 50);
};
const pops = (page) => page.evaluate(() => window.__pops.slice());
const unasked = (list) => list.filter((p) => p.sinceTap > 1500 && !p.keep && !/af-med-cap|\berr\b/.test(p.cls));   // errors stay (rule 7)   // af-med-cap = the care call-out: safety, allowed (POPUP-RULES 5, 7)

async function open(B, eng, o = {}) {
  const vp = eng === "webkit" ? { width: 428, height: 926 } : { width: 360, height: 740 };
  const BB = eng === "webkit" ? { newContext: (op) => B.newContext({ ...op, userAgent: pw.devices["iPhone 13 Pro Max"].userAgent }) } : B;
  const { ctx, page } = await ctxFor(BB, vp, o);
  await ctx.addInitScript(POPLOG);
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  return { ctx, page, errs, vp };
}
const shot = async (page, eng, name) => { if (!SHOTS) return; require("fs").mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: SHOTS + "/" + eng + "-" + name + ".png" }); };
const tapEl = async (page, sel) => { const b = await page.locator(sel).first().boundingBox(); if (!b) return false; await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); return true; };
const sinceLoad = (page) => page.evaluate(() => performance.now());

async function run(eng) {
  const B = await pw[eng].launch(eng === "chromium" && process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
  try {
    // ---------- 1. Start: nothing that nobody tapped for in the first 10 s (POPUP-RULES 5), the install hint waits (T-13) ----------
    let { ctx, page } = await open(B, eng);
    await page.goto(`http://127.0.0.1:${process.argv[2]}/`);
    // a caption card nobody tapped for (a tip, as delight.js / the town facts make them) as soon as the app can show one
    await page.waitForFunction(() => window.DELIGHT && DELIGHT.caption && window.CALM && performance.now() > 2500, null, { timeout: 20000, polling: 50 });
    // + a town fact card ("VISSTE DU?", calm.js): the old code showed it at once
    const tCall = await page.evaluate(() => { try { DELIGHT.caption({ head: "TEST", text: "Testrad: tips utan tryck", ms: 4000 }); } catch (e) {} try { window.__map && window.__map.setView([60.1505, 15.1872], 16, { animate: false }); CALM.fact(true); } catch (e) {} return Math.round(performance.now()); });
    console.log("INFO [" + eng + "] tip caption asked at " + tCall + " ms after start");
    await wait(page, 700); await shot(page, eng, "start-info-line");
    await page.waitForFunction(() => performance.now() > 9300, null, { timeout: 15000 });
    let p = await pops(page);
    console.log("INFO [" + eng + "] pop-ups up to 9.3 s: " + JSON.stringify(p.map((x) => x.t + "ms " + x.txt.slice(0, 40))));
    // not counted yet: #pnlog-note (pnlog.js = lane step 4, after fixE) and plain toasts (app-ui.js toast() = step 8, after lane A)
    const early = unasked(p).filter((x) => x.t < 9300 && !/pnlog-note/.test(x.k) && !/^toast\b/.test(x.cls));
    ok(eng, "T-13 start: 0 pop-ups nobody tapped for in the first 10 s (POPUP-RULES 5; toasts join in step 8)", tCall < 8500 && early.length === 0, { tCall, early });
    if (eng === "webkit") ok(eng, "T-13 iPhone: the install hint is not up in the first 10 s", !p.some((x) => /install-banner/.test(x.k) && x.t < 9300), p);
    await page.waitForFunction(() => performance.now() > 12500, null, { timeout: 15000 });
    p = await pops(page);
    // the tip is not lost silently: it showed after 10 s, or it still waits for an idle map, or the manager logged why it was dropped
    // (max 1 tip per session: another tip, e.g. the install hint, may have had the slot)
    const held = await page.evaluate(() => PN.popq ? { wait: PN.popq.waiting("cap:TEST"), log: PN.popq._log.filter((x) => /TEST/.test(x.key) || /TEST/.test(x.what)).map((x) => x.t + " " + x.what), all: PN.popq._log.map((x) => x.t + " " + x.key + " " + x.what), st: PN.popq._state() } : null);
    ok(eng, "T-13 a held tip shows after the quiet start, or waits, or is dropped by the 1-tip budget (never before 10 s)", !!held && !p.some((x) => /Testrad/.test(x.txt) && x.t < 9800) &&
      (p.some((x) => /Testrad/.test(x.txt) && x.t >= 9800) || held.wait || held.log.some((l) => /1 tip per session/.test(l))),
      { held, pops: p.map((x) => x.t + "ms " + x.txt.slice(0, 30)), q: await page.evaluate(() => PN.popq && { st: PN.popq._state(), log: PN.popq._log.slice(-6) }) });
    const st = await page.evaluate(() => PN.popq && PN.popq._state());
    ok(eng, "T-13 PN.popq exists and runs (one manager)", !!st && typeof st.t === "number", st);
    await shot(page, eng, "start-12s");
    await ctx.close();

    // ---------- 2. The manager: one at a time, priority, 1 tip per session, safety never waits ----------
    ({ ctx, page } = await open(B, eng));
    await boot(page);
    const m = await page.evaluate(async () => {
      if (!PN.popq) return { missing: true, quiet: [], safeAt: [], order: [] };
      const Q = PN.popq, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), shown = [];
      document.querySelectorAll("#toasts > *").forEach((x) => x.remove());
      const mk = (k) => () => { shown.push(k); const d = document.createElement("div"); d.className = "pq-t t-" + k; d.textContent = k; d.style.cssText = "position:fixed;left:10px;top:200px;width:100px;height:40px"; document.body.appendChild(d); setTimeout(() => d.remove(), 700); return d; };
      Q._reset({ t: 0 }); Q._idle(60000);
      Q.offer({ key: "s1", prio: "social", show: mk("s1") });
      await sleep(1200); const quiet = shown.slice();
      Q.offer({ key: "safe", prio: "safety", show: mk("safe") }); const safeAt = shown.slice();
      await sleep(900);   // the safety item is gone before the next round (the reset forgets it)
      Q._reset(); Q._idle(60000);
      Q.offer({ key: "tip1", prio: "tip", show: mk("tip1") }); Q.offer({ key: "soc", prio: "social", cap: false, show: mk("soc") }); Q.offer({ key: "mine", prio: "mine", show: mk("mine") });
      let both = 0; for (let i = 0; i < 80 && shown.indexOf("tip1") < 0; i++) { await sleep(100); Q._idle(60000); if (document.querySelectorAll(".pq-t").length > 1) both++; }
      const tip2 = Q.offer({ key: "tip2", prio: "tip", show: mk("tip2") });
      await sleep(1200);
      return { quiet, safeAt, order: shown.slice(), both, tip2 };
    });
    ok(eng, "popq: nothing but safety in the first 10 s", m.quiet.length === 0 && m.safeAt.indexOf("safe") >= 0, m);
    ok(eng, "popq: priority mine > social > tip, one at a time", m.order.join(",") === "safe,mine,soc,tip1" && m.both === 0, m);
    ok(eng, "popq: max 1 tip per session (a 2nd tip is dropped)", m.tip2 === false && m.order.indexOf("tip2") < 0, m);
    await ctx.close();

    // ---------- 3. UX-02: no question over an open sheet (autoci "Bytt till X?"); it waits for an idle map ----------
    ({ ctx, page } = await open(B, eng));
    await boot(page);
    await page.waitForFunction(() => performance.now() > 10500, null, { timeout: 15000 });
    await tapEl(page, "#btn-settings"); await page.waitForFunction(() => !document.getElementById("sheet").hidden, null, { timeout: 5000 }).catch(() => {});
    await page.evaluate(() => { document.querySelectorAll("#toasts > *").forEach((x) => x.remove()); if (PN.popq) PN.popq._reset();
      // the old code has no test hook: it showed the question as this toast at once (autoci.js toastEl)
      if (AUTOCI._suggest) AUTOCI._suggest({ id: "x-la-parma-ludvika", name: "La Parma", lat: 60.15124, lng: 15.18797 }, true);
      else PN.toast("Bytt till La Parma?", { id: "ac-sug", ms: 20000, cls: "ac-toast", action: { label: "x", fn: function () {} } }); });
    await wait(page, 1500);
    const over = await page.evaluate(() => ({ sheet: !document.getElementById("sheet").hidden, q: [...document.querySelectorAll("#toasts > *")].map((x) => x.textContent).join(" | ") }));
    ok(eng, "UX-02 'Bytt till La Parma?' does not pop up over the open sheet", over.sheet && !/La Parma/.test(over.q), over);
    await shot(page, eng, "sheet-question");
    await page.evaluate(() => document.getElementById("sheet-close").click());
    await page.waitForFunction(() => /La Parma/.test(document.getElementById("toasts").textContent), null, { timeout: 9000 }).catch(() => {});
    const later = await page.evaluate(() => ({ t: document.getElementById("toasts").textContent, q: PN.popq && PN.popq._state(), log: PN.popq && PN.popq._log.slice(-5) }));
    ok(eng, "UX-02 the question shows once the map is idle", /La Parma/.test(later.t), later);
    await ctx.close();

    // ---------- 4. T-20 KAOS: never the amber KAOS tag over an empty bar ----------
    ({ ctx, page } = await open(B, eng));
    await boot(page);
    const k = await page.evaluate(async () => {
      document.documentElement.classList.remove("pn-settle");
      const ral = document.getElementById("rally"); if (ral) ral.hidden = true;   // the mock call-out (Oskar) takes the ticker place: not this check
      const c = document.getElementById("chaos"); document.getElementById("chaos-head").textContent = ""; document.getElementById("chaos-facts").textContent = ""; c.hidden = false;
      const tk = document.querySelector(".ticker"), vp = tk.querySelector(".tk-viewport"), lv = tk.querySelector(".tk-live");
      for (let i = 0; i < 15; i++) { await new Promise((r) => setTimeout(r, 100)); void tk.offsetWidth; if (i >= 3 && getComputedStyle(vp).visibility === "visible") break; }   // WebKit: :has() may settle a frame late
      const x = tk.querySelector(".pn-kaos-x");
      return { cls: tk.classList.contains("pn-kaos"), vp: getComputedStyle(vp).visibility, tag: getComputedStyle(lv, "::after").content, x: x ? getComputedStyle(x).display : "none" };
    });
    await shot(page, eng, "kaos-empty");
    k.full = await page.evaluate(async () => {
      const c = document.getElementById("chaos"), tk = document.querySelector(".ticker"), vp = tk.querySelector(".tk-viewport"), lv = tk.querySelector(".tk-live");
      document.getElementById("chaos-head").textContent = "Kaos i Ludvika!"; c.hidden = true; await new Promise((r) => setTimeout(r, 100)); c.hidden = false;
      await new Promise((r) => setTimeout(r, 400));
      return { vp: getComputedStyle(vp).visibility, tag: getComputedStyle(lv, "::after").content, line: (tk.querySelector(".pn-kaos-line span") || {}).textContent };
    });
    // the CSS guard (pnds.css :has) — WebKit settles :has() late, so the CSS part is checked in Chromium; the JS part below in both
    if (eng === "chromium") ok(eng, "T-20 KAOS CSS: an empty KAOS line keeps the normal ticker (no amber tag, no ✕)", k.vp === "visible" && !/KAOS/.test(k.tag) && k.x === "none", k);
    // the real cause (DR-10): the KAOS headline comes from the lazy text file; while it is "" KAOS must not start (app-ticker.js)
    await page.evaluate(() => { const c = document.getElementById("chaos"); c.hidden = true; document.getElementById("chaos-head").textContent = ""; });
    const kj = await page.evaluate(async () => {
      const C = window.CHAOS, comp = C.compute, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      C.compute = () => ({ on: false, out: 0, hot: 0 }); try { PN.evalChaos(false); } catch (e) {} await sleep(200);
      I18N.add({ sv: { chaosLines: [] }, en: { chaosLines: [] } });
      C.compute = comp; try { PN.evalChaos(false); } catch (e) {} await sleep(500);
      const tk = document.querySelector(".ticker");
      return { chaos: !document.getElementById("chaos").hidden, head: document.getElementById("chaos-head").textContent, kaos: tk.classList.contains("pn-kaos") && getComputedStyle(tk.querySelector(".tk-viewport")).visibility === "hidden" };
    });
    ok(eng, "T-20 KAOS does not start while its text is missing (no empty KAOS bar on the iPhone start)", !kj.chaos && !kj.kaos, kj);
    ok(eng, "T-20 guard: KAOS with its text still shows the KAOS line", k.full.vp === "hidden" && /KAOS/.test(k.full.tag) && /Kaos i Ludvika/.test(k.full.line), k);
    await ctx.close();

    // ---------- 5. T-50 + O-6: ticker = one drawn icon per type, no drink count in a headline ----------
    ({ ctx, page } = await open(B, eng));
    await boot(page);
    await page.waitForFunction(() => document.querySelectorAll("#ticker-track .tk-item").length >= 2, null, { timeout: 15000 }).catch(() => {});
    const tk = await page.evaluate(() => [...document.querySelectorAll("#ticker-track .tk-item")].map((e) => ({ ico: !!e.querySelector(".tk-ico svg"), t: e.textContent.trim(), c: e.className })));
    const emo = /^(\p{Extended_Pictographic}|\p{Regional_Indicator})/u;
    ok(eng, "T-50 every ticker line has a drawn type icon and no leading emoji", tk.length >= 2 && tk.every((x) => x.ico && !emo.test(x.t)), tk.slice(0, 6));
    await shot(page, eng, "ticker");
    const cnt = await page.evaluate(() => {
      const L = NEWS.last(), named = (L.beers || []).filter((b) => b.is_mine || b.friend_name), bad = [], seen = [];
      for (let i = 0; i < 25; i++) (NEWS.build(L.beers, L.ctx) || []).forEach((x) => {
        seen.push(x.text);
        named.forEach((b) => { const nm = b.is_mine ? "(Du|You)" : b.friend_name, n = b.beer_count | 0;
          if (n >= 1 && new RegExp(nm).test(x.text) && new RegExp("(^|[^0-9])" + n + "([^0-9]|$)").test(x.text)) bad.push(x.text); });
        if (/kebabläget|öl nr \d|beer no\. \d/i.test(x.text)) bad.push(x.text);
      });
      return { bad: [...new Set(bad)], n: seen.length, named: named.map((b) => (b.friend_name || "me") + ":" + b.beer_count) };
    });
    ok(eng, "O-6 no headline (25 builds) says a named person's drink count", cnt.n > 20 && cnt.bad.length === 0, cnt);
    await ctx.close();

    // ---------- 6. T-04: no people data before 18+ is confirmed; the legal line is 2 short lines ----------
    ({ ctx, page } = await open(B, eng, { clean: true }));
    await boot(page, { clean: true });
    await page.waitForFunction(() => { const i = document.getElementById("intro"); return i && !i.hidden && document.getElementById("sf-age-year"); }, null, { timeout: 15000 }).catch(() => {});
    const aw = await page.evaluate(() => {
      const v = (s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).visibility : "none"; };
      const pr = document.querySelector(".intro-priv");
      return { intro: !document.getElementById("intro").hidden, ticker: v(".ticker"), map: v("#map > *"), hud: v(".hud-left"), priv: pr ? pr.textContent : "", privH: pr ? pr.getBoundingClientRect().height : 0, lh: pr ? parseFloat(getComputedStyle(pr).lineHeight) || 18 : 18 };
    });
    ok(eng, "T-04 behind the age card: no map pins, no ticker, no HUD (people data waits for 18+)", aw.intro && aw.ticker === "hidden" && aw.map === "hidden" && aw.hud === "hidden", aw);
    ok(eng, "T-04 the legal line under the age question is short (≤ 3 lines) and keeps the start state + opt-in", aw.privH > 0 && aw.privH <= aw.lh * 3 + 2 && /vänner och gänget/.test(aw.priv) && /säger ja/.test(aw.priv), aw);
    await shot(page, eng, "age-wall");
    await page.selectOption("#sf-age-year", "1995").catch(() => {}); await wait(page, 300);
    await page.evaluate(() => { const b = [...document.querySelectorAll("#intro-body button")].find((x) => !x.disabled && /btn-amber/.test(x.className)); if (b) b.click(); });
    await page.waitForFunction(() => !document.documentElement.classList.contains("pn-age-wait"), null, { timeout: 4000 }).catch(() => {});
    const aw2 = await page.evaluate(() => ({ wait: document.documentElement.classList.contains("pn-age-wait"), ticker: getComputedStyle(document.querySelector(".ticker")).visibility }));
    ok(eng, "T-04 after 18+ yes: the map and the ticker are back", !aw2.wait && aw2.ticker === "visible", aw2);
    await ctx.close();

    // ---------- 7. UX-05 guard: a real tap in the first seconds opens its sheet at once (CALM holds nothing) ----------
    ({ ctx, page } = await open(B, eng));
    await page.goto(`http://127.0.0.1:${process.argv[2]}/`);
    await page.waitForFunction(() => document.readyState === "complete" && document.getElementById("btn-settings"), null, { timeout: 20000 });
    await wait(page, 600);
    const t0 = await sinceLoad(page);
    await tapEl(page, "#btn-settings");
    const op = await page.evaluate((tt) => new Promise((res) => { const go = () => { const s = document.getElementById("sheet"); if (s && !s.hidden) return res({ ms: Math.round(performance.now() - tt), at: Math.round(tt), held: CALM._state().held }); if (performance.now() - tt > 8000) return res({ ms: -1, held: CALM._state().held }); requestAnimationFrame(go); }; go(); }), t0);
    ok(eng, "UX-05 guard: a real tap " + op.at + " ms after start opens the sheet, CALM holds nothing", op.ms >= 0 && op.held.length === 0, op);
    console.log("INFO [" + eng + "] tap→sheet " + op.ms + " ms at " + op.at + " ms after start (main-thread time; start speed = lane iosperf)");
    await ctx.close();
  } finally { await B.close(); }
}

(async () => {
  for (const e of ENG === "both" ? ["chromium", "webkit"] : [ENG]) {
    try { await run(e); } catch (x) { fail++; console.log("FAIL [" + e + "] crashed: " + (x && x.stack || x)); }
  }
  console.log(`\nsweepB: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
