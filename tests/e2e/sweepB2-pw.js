// sweepB2-pw.js — review 13 Dec 2026, lane sweepB2 (TRIAGE lane B, rest): toasts through PN.popq (step 8), the log note (T-05),
// start order + install guide after the first ÖL! (T-04), the Grupper | Vänner tab marker (AN-11).
// Each check FAILS on the old code (big-update 5a03098) and PASSES on the new code, unless it says "guard".
// Usage: node sweepB2-pw.js <port> [chromium|webkit]   (webkit = iPhone 13 Pro Max UA; PLAYWRIGHT_BROWSERS_PATH=/root/pw-wk)
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const { CHROME } = require("./env.js");
const pw = require("playwright");
const ENG = ({ wk: "webkit" })[process.argv[3]] || process.argv[3] || "chromium", PORT = process.argv[2];
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + "[" + ENG + "] " + m, c || x === undefined ? "" : JSON.stringify(x).slice(0, 600)); };
const VP = ENG === "webkit" ? { width: 428, height: 926 } : { width: 390, height: 844 };
const WKUA = ENG === "webkit" ? pw.devices["iPhone 13 Pro Max"].userAgent : undefined;
const SKIP = (process.env.B2_SKIP || "").split(",");   // e.g. B2_SKIP=toast,note,install runs only the tab check
const toastTxt = (page) => page.evaluate(() => [...document.querySelectorAll("#toasts .toast")].map((x) => x.textContent.trim()));
const has = (list, re) => list.some((x) => re.test(x));

async function open(B, o = {}) {
  const { ctx, page } = await ctxFor(B, VP, Object.assign({ noSW: true, ua: WKUA }, o));
  const errs = []; page.on("pageerror", (e) => { if (!/access control checks/.test(e.message)) errs.push(e.message); });
  return { ctx, page, errs };
}

(async () => {
  const B = await pw[ENG].launch(ENG === "chromium" && CHROME ? { executablePath: CHROME } : {});
  try {
    // ---------- 1. Toasts through PN.popq (step 8) ----------
    if (!SKIP.includes("toast")) {
      const { ctx, page, errs } = await open(B);
      await boot(page);
      await wait(page, 8500);   // no tap / key for 8 s: a toast now is "nobody asked for it"
      await page.evaluate(() => { PN.popq._reset({ t: 1000 }); PN.popq._idle(60000); document.querySelectorAll("#toasts .toast").forEach((x) => x.remove()); PN.toast("Kvällens nyhet A"); });
      await wait(page, 1500);
      ok("T-13/8 first 10 s: a plain toast nobody tapped for does not show", !has(await toastTxt(page), /nyhet A/), await toastTxt(page));
      await wait(page, 8500);   // the app is 10 s old now (_reset t = 1000 ms)
      await page.evaluate(() => PN.popq._idle(60000));
      await wait(page, 1200);
      ok("T-13/8 after 10 s, idle map: the held toast shows (one pop-up)", has(await toastTxt(page), /nyhet A/), await toastTxt(page));
      await page.evaluate(() => { document.querySelectorAll("#toasts .toast").forEach((x) => x.remove()); PN.popq._idle(60000); PN.toast("Kvällens nyhet B"); });
      await wait(page, 3000);
      ok("T-13/8 budget: a 2nd plain toast within 2 min is held, not shown", !has(await toastTxt(page), /nyhet B/) && (await page.evaluate(() => PN.popq.waiting("toast:Kvällens nyhet B"))), await toastTxt(page));
      await page.evaluate(() => { document.querySelectorAll("#toasts .toast").forEach((x) => x.remove()); PN.popq._reset({ t: 1000 }); PN.toast("Fel B", { err: true }); });
      await wait(page, 300);
      ok("guard: an error shows at once, also in the first 10 s", has(await toastTxt(page), /Fel B/), await toastTxt(page));
      await page.evaluate(() => { document.querySelectorAll("#toasts .toast").forEach((x) => x.remove()); PN.popq._reset({ t: 1000 }); });
      await page.touchscreen.tap(8, VP.height / 2);   // a real tap; the answer to it comes at once
      await page.evaluate(() => PN.toast("Svar på ditt tryck"));
      await wait(page, 300);
      ok("guard: the answer to the user's own tap shows at once (not held 10 s)", has(await toastTxt(page), /Svar på ditt tryck/), await toastTxt(page));
      await page.evaluate(() => { document.querySelectorAll("#toasts .toast").forEach((x) => x.remove()); PN.popq._reset({ t: 1000 }); const d = document.createElement("div"); d.id = "b2dlg"; d.setAttribute("role", "dialog"); d.style.cssText = "position:fixed;left:0;top:0;width:50px;height:50px"; document.body.appendChild(d); });
      await wait(page, 8500);   // no tap for 8 s again
      await page.evaluate(() => PN.toast("Inne i spelet"));
      await wait(page, 400);
      ok("guard: a toast while a dialog / game room is open is in context: shows at once (not held until it closes)", has(await toastTxt(page), /Inne i spelet/), await toastTxt(page));
      await page.evaluate(() => document.getElementById("b2dlg").remove());
      ok("no page errors (toasts)", errs.length === 0, errs.slice(0, 3));
      await ctx.close();
    }
    // ---------- 2. T-05 the log note: two equal buttons, no auto-hide, one pop-up for popq ----------
    if (!SKIP.includes("note")) {
      const { ctx, page, errs } = await open(B);
      await boot(page);
      await page.waitForSelector("#pnlog-note", { timeout: 40000 }).catch(() => {});   // it comes by itself, through PN.popq (not before 10 s)
      await page.waitForFunction(() => PN.popq.busy(), null, { timeout: 2500, polling: 50 }).catch(() => {});   // it fades in: a slow machine draws the first frame late
      const g = await page.evaluate(() => { const n = document.getElementById("pnlog-note"); if (!n) return null; const bs = [...n.querySelectorAll("button")];
        return { n: bs.length, bg: bs.map((b) => getComputedStyle(b).backgroundColor), col: bs.map((b) => getComputedStyle(b).color), h: bs.map((b) => Math.round(b.getBoundingClientRect().height)), busy: PN.popq.busy(), q: PN.popq._log.some((x) => x.key === "pnlog-note"), t: Math.round(performance.now()) }; });
      ok("T-05 the note has two buttons with the SAME look (no amber primary vs text link)", !!g && g.n === 2 && g.bg[0] === g.bg[1] && g.col[0] === g.col[1] && g.h.every((h) => h >= 44), g);
      ok("T-05 the note came through PN.popq (in its log, after 10 s) and holds the slot", !!g && g.q && g.busy === true && g.t >= 9800, [g, await page.evaluate(() => ({ st: PN.popq._state(), log: PN.popq._log.slice(-6), op: (getComputedStyle(document.getElementById("pnlog-note") || document.body).opacity) }))]);
      await wait(page, 15500);
      ok("T-05 no auto-hide: the note is still there after 15 s (old: gone after 12 s)", !!(await page.$("#pnlog-note")));
      await page.evaluate(() => (document.querySelector("#pnlog-note .pnlog-note-ok") || { click() {} }).click()); await wait(page, 500);
      ok("T-05 OK closes it and frees the slot", !(await page.$("#pnlog-note")) && (await page.evaluate(() => PN.popq._state().cur !== "pnlog-note")), await page.evaluate(() => ({ s: PN.popq._state(), tb: document.getElementById("toasts").innerHTML.slice(0, 200) })));
      ok("no page errors (note)", errs.length === 0, errs.slice(0, 3));
      await ctx.close();
    }
    // ---------- 3. T-04 first open: intro first, the install guide after the first ÖL! ----------
    if (!SKIP.includes("install")) {
      const { ctx, page, errs } = await open(B, { clean: true, install: true });
      await page.goto(`http://127.0.0.1:${PORT}/`); await wait(page, 3500);
      const a = await page.evaluate(() => ({ guide: !!document.getElementById("ux-inst"), intro: !document.getElementById("intro").hidden, owed: localStorage.getItem("olnu.i1wait"), owns: !!(INSTALL1.owns && INSTALL1.owns()) }));
      ok("T-04 start: the intro (18+) shows first, no install guide before it", a.intro && !a.guide, a);
      ok("T-04 the guide is owed (flag) and the old install banner stays quiet", a.owed === "1" && a.owns, a);
      await page.evaluate(() => { for (const [k, v] of [["olnu.intro", "1"], ["olnu.age18", "1"], ["olnu.locOk", "1"]]) localStorage.setItem(k, v); document.getElementById("intro").hidden = true; PN.popq._reset(); PN.popq._idle(60000); INSTALL1.onBeerAccepted(); });
      await wait(page, 1800);
      const c0 = await page.evaluate(() => ({ guide: !!document.getElementById("ux-inst"), t: (document.getElementById("i1-ask") || { innerText: "" }).innerText.replace(/\s+/g, " ").trim(), h: [...document.querySelectorAll("#i1-ask button")].map((x) => Math.round(x.getBoundingClientRect().height)) }));
      ok("start-f after the first ÖL!: a small card over the map, no full page; 2 buttons of 44 px", !c0.guide && /Inte nu Visa hur$/.test(c0.t) && c0.h.length === 2 && c0.h.every((x) => x >= 44), c0); await page.evaluate(() => { const x = document.querySelector("#i1-ask .i1-yes"); if (x) x.click(); }); await wait(page, 500);
      const b = await page.evaluate(() => ({ guide: !!document.getElementById("ux-inst"), pitch: !!document.querySelector("#ux-inst .mn-inst-pitch"), h: ((document.querySelector("#ux-inst h2") || {}).textContent || ""), owed: localStorage.getItem("olnu.i1wait"), skip: !!document.querySelector("#ux-inst .mn-inst-skip") }));
      ok("T-04 'Visa hur': the install guide shows (steps, no pitch, 'Fortsätt utan' link)", b.guide && !b.pitch && /hemskärmen/.test(b.h) && b.skip && b.owed === "", b);
      await page.evaluate(() => document.querySelector("#ux-inst .mn-inst-skip").click()); await wait(page, 500);
      await page.evaluate(() => { PN.popq._reset(); INSTALL1.onBeerAccepted(); }); await wait(page, 1500);
      ok("T-04 the guide does not come again on the next beer", !(await page.$("#ux-inst")));
      ok("no page errors (install)", errs.length === 0, errs.slice(0, 3));
      await ctx.close();
    }
    // ---------- 4. AN-11 Grupper | Vänner: the selection moves one way ----------
    if (ENG === "chromium") {
      const { ctx, page, errs } = await open(B);
      await page.addInitScript(() => {
        window.__v = []; let on = false;
        window.__vStart = () => { window.__v = []; on = true; (function s() { if (!on) return; const bar = document.querySelector("#sheet-body .inv-tabs");
          if (bar) { const mk = [...bar.querySelectorAll(".pn-seg-mark")].find((m) => m.getBoundingClientRect().width);
            const fill = [...bar.querySelectorAll("button")].find((x) => { const c = getComputedStyle(x).backgroundColor; return c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c); });
            const r = (mk || fill || bar).getBoundingClientRect(); window.__v.push(Math.round(r.left + r.width / 2)); }
          requestAnimationFrame(s); })(); };
        window.__vStop = () => { on = false; return window.__v; };
        // the marker must exist when the click has been handled (same task as the tap): old code made it one task later (setTimeout 0),
        // so one frame could show the NEW tab selected before the marker started at the OLD tab
        window.__mk = [];
        document.addEventListener("click", () => { const bar = document.querySelector("#sheet-body .inv-tabs"); if (bar) window.__mk.push({ mark: !!bar.querySelector(".pn-seg-mark"), anim: bar.classList.contains("pn-seg-anim") }); }, false);
      });
      await boot(page);
      await page.evaluate(() => document.getElementById("btn-groups").click()); await wait(page, 1800);
      const has2 = await page.evaluate(() => !!document.querySelector("#sheet-body .inv-tabs"));
      ok("AN-11 the Grupper sheet has the Grupper | Vänner tabs", has2);
      for (const [lab, re] of [["Vänner", /Vänner|Friends/], ["Grupper", /Grupper|Groups/]]) {
        await page.evaluate(() => window.__vStart());
        const b = await page.evaluate((r) => { const e = [...document.querySelectorAll("#sheet-body .inv-tabs button")].find((x) => new RegExp(r).test(x.textContent)); if (!e) return null; const q = e.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; }, re.source);
        if (b) await page.touchscreen.tap(b[0], b[1]);
        await wait(page, 900);
        const vx = await page.evaluate(() => window.__vStop());
        const dir = Math.sign(vx[vx.length - 1] - vx[0]); let back = null;
        for (let i = 1; i < vx.length; i++) if (Math.sign(vx[i] - vx[i - 1]) === -dir && Math.abs(vx[i] - vx[i - 1]) > 4) { back = { i, from: vx[i - 1], to: vx[i] }; break; }
        const mk = await page.evaluate(() => window.__mk.splice(0));
        ok(`AN-11 tab → ${lab}: the marker starts in the tap's own task (marker + animation class exist when the click is done)`, mk.length >= 1 && mk[mk.length - 1].mark && mk[mk.length - 1].anim, mk);
        ok(`AN-11 tab → ${lab}: the selection moves one way (no new → old → new blink)`, !!b && vx.length >= 3 && dir !== 0 && !back, { back, vx: vx.slice(0, 30) });
        await wait(page, 200);
      }
      ok("no page errors (tabs)", errs.length === 0, errs.slice(0, 3));
      await ctx.close();
    }
  } finally { await B.close(); }
  console.log(`sweepB2: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
