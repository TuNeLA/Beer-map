// sweepF-pw.js — lane sweepF (review sweep 13 Dec 2026, source: pn-scratch/review13/TRIAGE.md lane F).
// T-06 Kalla in: "Skicka med min exakta plats" is OFF until the user ticks it; a rough fix (> 100 m) is never sent as a spot;
//      a neutral placeholder ("Alla till skyttegraven!", no "män").
// T-15 Min kväll: "Senaste ölen HH:MM · Ångra" on TOP while the server's 2 min are open; it goes when the window closes;
//      the driver sheet says the real rule (2 minutes after the tap).
// T-41 LÄSK! leaves a trace: Min kväll counts my driver sodas (my_soft_tonight.lask_drv, 0545; else the phone's own count).
// T-38 Event detail: a working back (header ‹; it was hidden by a 40 ms race), ONE "Jag går", "Bjud in" holds
//      "Bjud in gänget" (was "Vi går!") + "Välj vänner", "Visa på kartan", list toggle "Jag går" (was "Går").
// T-40 x8 words: server slow = "Servern är seg. Igen om N s" + "Försök nu" (44 px); the stale line only when the data is
//      older than 2 min ("Data från HH:MM · uppdaterar…").
// T-02 Skåltimmen tile + sheet: no "1/4 ikväll" counter; Förfest without the penalty table never falls back to "klunk".
// T-22 Beer library: a tapped row answers at once (pressed look) and a 2nd fast tap opens nothing more.
// Old code: every block FAILs (checked on c78c333). 390x844, mocked Supabase (port B).
// Usage: node sweepF-pw.js <port> [wk] [part,part]   wk = WebKit (the iPhone engine, iPhone UA). parts: rally,night,event,x8,skal,beer
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const pw = require("playwright");
const fs = require("fs");
const WK = process.argv[3] === "wk";
const PARTS = (process.argv[4] || "rally,night,event,x8,skal,beer").split(",");
const SP = require("./env.js").OUT + "sweepF/";
fs.mkdirSync(SP, { recursive: true });
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + (WK ? "[wk] " : "") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 500)); };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const shot = (page, n) => page.screenshot({ path: SP + (WK ? "wk-" : "") + n + ".png" }).catch(() => {});
const GID = "11111111-2222-3333-4444-555555555555";

async function open(browser, o = {}) {
  const { ctx, page } = await ctxFor(browser, { width: 390, height: 844 }, o);
  if (WK) await ctx.addInitScript((ua) => { try { Object.defineProperty(navigator, "userAgent", { get: () => ua }); } catch (e) {} }, IPHONE);
  const calls = [];
  page.on("request", (q) => { const m = q.url().match(/rest\/v1\/rpc\/(\w+)/); if (m) { let b = null; try { b = JSON.parse(q.postData() || "null"); } catch (e) {} calls.push([m[1], b]); } });
  if (o.route) await o.route(page);
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await boot(page);
  await page.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((t) => t.remove()));
  return { ctx, page, calls, errs };
}
async function step(name, f) {
  try { await f(); } catch (e) { fail++; console.log("FAIL " + (WK ? "[wk] " : "") + name + " threw: " + String(e && e.message).split("\n")[0]); }
}
const closeSheet = (page) => page.evaluate(() => { const s = document.getElementById("sheet"); if (s && !s.hidden) document.getElementById("sheet-close").click(); });
const toasts = (page) => page.evaluate(() => [...document.querySelectorAll("#toasts .toast")].map((x) => x.textContent.trim()));

(async () => {
  const browser = WK ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: require("./env.js").CHROME });
  // WebKit: page.route() does not see the requests a service worker makes (the mocks were missed: 401 from staging).
  // The same as ds-helpers.js: no service worker in the WebKit run.
  if (WK) { const nc = browser.newContext.bind(browser); browser.newContext = (o) => nc(Object.assign({}, o, { serviceWorkers: "block" })); }
  try {
    // ---------- T-06 Kalla in ----------
    if (PARTS.includes("rally")) await step("rally", async () => {
      const { ctx, page, calls } = await open(browser, { route: (p) => p.route(/rest\/v1\/rpc\/create_rally\b/, (r) => J(r, { id: 77 })) });
      const form = async () => {
        await closeSheet(page); await wait(page, 400);
        await page.evaluate(() => window.RALLY.hudClick("rally"));
        await page.waitForSelector("#rally-inp", { timeout: 8000 }); await wait(page, 400);
        return page.evaluate(() => { const c = document.getElementById("rally-loc"), i = document.getElementById("rally-inp"), l = c && c.closest("label");
          return { checked: c && c.checked, ph: i && i.placeholder, label: l ? l.textContent.trim() : "" }; });
      };
      let f = await form();
      ok("T-06 the location box is OFF when the form opens (exact spot only by an act)", f.checked === false, f);
      ok("T-06 neutral placeholder: 'Alla till skyttegraven!' (no 'män')", f.ph === "Alla till skyttegraven!" && !/män/.test(f.ph), f);
      ok("T-06 the box says it is the EXACT spot", /exakta plats/.test(f.label), f);
      await shot(page, "rally-form");
      // no tick → no position in the post
      const send = async () => { const n0 = calls.length; await page.evaluate(() => { const b = [...document.querySelectorAll("#sheet-body .btn-amber")].pop(); b.click(); }); await wait(page, 1500); return calls.slice(n0).filter((c) => c[0] === "create_rally").map((c) => c[1]); };
      let sent = await send();
      ok("T-06 sent without the tick: no p_lat / p_lng", sent.length === 1 && sent[0].p_lat == null && sent[0].p_lng == null, sent);
      // tick + an exact fix → the spot goes
      await ctx.setGeolocation({ latitude: 60.1511, longitude: 15.1876, accuracy: 20 });
      await form(); await page.evaluate(() => document.getElementById("rally-loc").click());
      sent = await send();
      ok("T-06 ticked + an exact fix (20 m): the spot is sent", sent.length === 1 && Math.abs(sent[0].p_lat - 60.1511) < 1e-4, sent);
      await ctx.close();
      // tick + a rough fix (500 m; a new phone session, so no cached exact fix) → no spot, one toast that says so
      const R = await open(browser, { route: async (p) => { await p.context().setGeolocation({ latitude: 60.1511, longitude: 15.1876, accuracy: 500 });
        await p.route(/rest\/v1\/rpc\/create_rally\b/, (r) => J(r, { id: 78 })); } });
      const n1 = R.calls.length;
      await R.page.evaluate(() => window.RALLY.hudClick("rally"));
      await R.page.waitForSelector("#rally-inp", { timeout: 8000 }); await wait(R.page, 400);
      await R.page.evaluate(() => { document.querySelectorAll("#toasts .toast").forEach((t) => t.remove()); document.getElementById("rally-loc").click(); });
      await R.page.evaluate(() => { const b = [...document.querySelectorAll("#sheet-body .btn-amber")].pop(); b.click(); }); await wait(R.page, 2000);
      sent = R.calls.slice(n1).filter((c) => c[0] === "create_rally").map((c) => c[1]);
      const tt = await toasts(R.page);
      ok("T-06 ticked + a ROUGH fix (500 m): no spot is sent (it can leak a home)", sent.length === 1 && sent[0].p_lat == null, sent);
      ok("T-06 … and the one toast says the position was too rough", tt.length === 1 && /för osäker/.test(tt[0]), tt);
      await R.ctx.close();
    });

    // ---------- T-15 Min kväll undo row + T-41 LÄSK! count ----------
    if (PARTS.includes("night")) await step("night", async () => {
      const iso = (m) => new Date(Date.now() - m * 60e3).toISOString();
      let soft = { vatten: 0, lask: 0, lask_drv: 3 };
      const log = { v: 1, night: iso(0), evening: iso(0).slice(0, 10), tonight: true, source: "log", nights: [],
        stats: { drinks: 3, first_at: iso(90), last_at: iso(1), per_hour: 1.5, bars: 1, kinds: { beer: 3 }, hours: [] },
        items: [90, 45, 1].map((m) => ({ at: iso(m), kind: "beer", bar: "Pitchers", ghost: false })) };
      const { ctx, page, calls, errs } = await open(browser, { route: async (p) => {
        await p.route(/rest\/v1\/rpc\/my_night_log\b/, (r) => J(r, log));
        await p.route(/rest\/v1\/rpc\/my_soft_tonight\b/, (r) => J(r, soft));
      } });
      const openLog = async (key) => {
        await closeSheet(page); await wait(page, 500);
        await page.evaluate((k) => window.NIGHTLOG.open(k), key);
        await page.waitForFunction(() => document.querySelectorAll("#sheet-body .nl-it").length >= 2, null, { timeout: 8000 }).catch(() => {});
        await wait(page, 600);
      };
      const st = () => page.evaluate(() => {
        const root = document.querySelector("#sheet-body .nl"), top = root && root.querySelector(".nl-last"), lead = root && root.querySelector(".nl-lead"), u = top && top.querySelector(".nl-undo");
        const r = u && u.getBoundingClientRect(), soft = root && root.querySelector(".nl-soft");
        return { top: !!top, before: !!(top && lead && (top.compareDocumentPosition(lead) & Node.DOCUMENT_POSITION_FOLLOWING)), txt: top ? top.textContent : "", h: r ? r.height : 0, w: r ? r.width : 0,
          rowUndo: document.querySelectorAll("#sheet-body .nl-it .nl-undo").length, soft: soft ? soft.textContent : "" };
      });
      // window open (server "me" says until +100 s) → the row on top
      await page.evaluate(() => { window.PN.s.meState = Object.assign(window.PN.s.meState || {}, { undo_until: new Date(Date.now() + 100000).toISOString() }); });
      await openLog("n1");
      let s = await st();
      ok("T-15 Min kväll: 'Senaste ölen HH:MM · Ångra' on top, before the count line", s.top && s.before && /Senaste ölen \d\d:\d\d/.test(s.txt) && /2 minuterna/.test(s.txt), s);
      ok("T-15 … one undo only (not also on the timeline row), a 44 px target", s.rowUndo === 0 && s.h >= 44 && s.w >= 44, s);
      ok("T-41 Min kväll counts my LÄSK! taps as a driver (lask_drv 3 → '3 läsk')", /Utan alkohol ikväll: 3 läsk/.test(s.soft), s.soft);
      await shot(page, "minkvall-undo");
      // the window closes while the sheet is open → the row goes by itself
      await page.evaluate(() => { window.PN.s.meState.undo_until = null; });
      await wait(page, 2600);
      s = await st();
      ok("T-15 the row goes by itself when the window closes", !s.top, s);
      // tap Ångra → undo_beer
      await page.evaluate(() => { window.PN.s.meState.undo_until = new Date(Date.now() + 100000).toISOString(); });
      await openLog("n2");
      const n0 = calls.filter((c) => c[0] === "undo_beer").length;
      await page.evaluate(() => document.querySelector("#sheet-body .nl-last .nl-undo").click());
      await wait(page, 1500);
      ok("T-15 the top 'Ångra' sends undo_beer", calls.filter((c) => c[0] === "undo_beer").length === n0 + 1, calls.map((c) => c[0]).slice(-6));
      // old server (no lask_drv): the phone's own count from the LÄSK! answer (olnu.laskN)
      soft = { vatten: 1, lask: 0 };
      await page.evaluate(() => localStorage.setItem("olnu.laskN", JSON.stringify({ n: 2, at: Date.now() })));
      await page.evaluate(() => { window.PN.s.meState.undo_until = null; });
      await openLog("n3");
      s = await st();
      ok("T-41 server without 0545: the phone's own LÄSK! count shows ('1 vatten · 2 läsk')", /1 vatten · 2 läsk/.test(s.soft), s.soft);
      // the driver block sheet: the real rule
      await closeSheet(page); await wait(page, 500);
      const t = await page.evaluate(() => { window.LASK.drinksTonight = () => 3; window.LASK.driverBlock(); return new Promise((r) => setTimeout(() => r([...document.querySelectorAll("#sheet-body .mn-block-sub")].map((x) => x.textContent).join(" | ")), 900)); });
      ok("T-15 driver sheet (window closed): 'the first 2 minutes after the tap'", /första 2 minuterna efter trycket/.test(t), t);
      ok("night: no page errors", errs.length === 0, errs);
      await ctx.close();
    });

    // ---------- T-38 event detail + "Jag går" ----------
    if (PARTS.includes("event")) await step("event", async () => {
      const day = (d, hh) => { const t = new Date(); t.setDate(t.getDate() + d); t.setHours(hh, 0, 0, 0); return t.toISOString(); };
      const EV = [{ id: 9100, kind: "quiz", title: "Pubquiz", place: "Pitchers", bar_id: "n3472634175", lat: 60.14997, lng: 15.18679, starts_at: day(0, 23) },
        { id: 9101, kind: "music", title: "Trubadur Kalle", place: "Pitchers", bar_id: "n3472634175", lat: 60.14997, lng: 15.18679, starts_at: day(1, 21) }];
      const { ctx, page, errs } = await open(browser, { route: (p) => p.route(/rest\/v1\/rpc\/(events_near2|events_near3)\b/, (r) => J(r, { v: 1, server_time: new Date().toISOString(), events: EV })) });
      await page.evaluate(() => window.EVSHEET.open()); await wait(page, 1500);
      const rowT = await page.evaluate(() => [...document.querySelectorAll("#sheet-body .evs-gar")].map((b) => b.textContent.trim()));
      ok("T-40 list toggle says 'Jag går' (was 'Går')", rowT.length > 0 && rowT.every((x) => /^(✓ )?Jag går$/.test(x)), rowT);
      await shot(page, "event-list");
      await page.evaluate(() => window.EVSHEET.openDetail("9100")); await wait(page, 1200);
      const d = await page.evaluate(() => {
        const b = document.getElementById("pn-back"), det = document.querySelector("#sheet-body .evs-detail");
        const btns = det ? [...det.querySelectorAll("button, a.ds-btn")].filter((x) => x.getClientRects().length).map((x) => x.textContent.trim()) : [];
        return { back: !!(b && !b.hidden && b.getClientRects().length), btns };
      });
      ok("T-38 the detail has a visible back (header ‹)", d.back, d);
      ok("T-38 ONE 'Jag går'; no 'Vi går!'; 'Visa på kartan'; 'Bjud in'", d.btns.filter((x) => /Jag går/.test(x)).length === 1 && !d.btns.some((x) => /Vi går/.test(x)) && d.btns.includes("Visa på kartan") && d.btns.includes("Bjud in"), d.btns);
      await shot(page, "event-detail");
      await page.evaluate(() => { const b = document.querySelector("#sheet-body .evs-detail .evs-inv"); if (b) b.click(); }); await wait(page, 500);
      const inv = await page.evaluate(() => [...document.querySelectorAll("#sheet-body .evs-d-invrow button")].map((x) => { const r = x.getBoundingClientRect(); return { t: x.textContent.trim(), h: r.height }; }));
      ok("T-38 'Bjud in' holds 'Bjud in gruppen' + 'Välj vänner' (44 px)", inv.length === 2 && inv[0].t === "Bjud in gruppen" && inv[1].t === "Välj vänner" && inv.every((x) => x.h >= 44), inv);
      await shot(page, "event-invite");
      await page.evaluate(() => document.getElementById("pn-back").click()); await wait(page, 900);
      const back = await page.evaluate(() => ({ det: !!document.querySelector("#sheet-body .evs-detail"), list: document.querySelectorAll("#sheet-body .evs-hero, #sheet-body .evs-row").length, open: !document.getElementById("sheet").hidden }));
      ok("T-38 header ‹ goes back to the list (sheet stays open)", !back.det && back.list > 0 && back.open, back);
      ok("event: no page errors", errs.length === 0, errs);
      await ctx.close();
    });

    // ---------- T-40 x8 words ----------
    if (PARTS.includes("x8")) await step("x8", async () => {
      const { ctx, page } = await open(browser);
      // two failed polls with FRESH data → no line (a short blip says nothing)
      let c = await page.evaluate(() => { window.X8.pollOk(null); window.X8.pollFail(); window.X8.pollFail(); const e = document.getElementById("x8-stale"); return { on: !!(e && !e.hidden), stale: window.X8.stale() }; });
      ok("T-40 failed polls with data < 2 min old: no stale line", !c.on && !c.stale, c);
      // older than the limit → "Data från HH:MM · uppdaterar…"
      c = await page.evaluate(() => { window.X8._staleAfter = 0; window.X8.pollFail(); const e = document.getElementById("x8-stale"); return { on: !!(e && !e.hidden), t: e ? e.textContent.trim() : "" }; });
      ok("T-40 old data: 'Data från HH:MM · uppdaterar…'", c.on && /^Data från \d\d:\d\d · uppdaterar…$/.test(c.t), c);
      await page.evaluate(() => { window.X8._staleAfter = null; window.X8.pollOk(null); });
      await wait(page, 400);
      // server busy (2 timeouts) → countdown + "Försök nu". The server stays slow during the check (every RPC = 504), else
      // the app's own next poll ends the busy mode at once (that is right: a good answer = not busy).
      await page.route(/rest\/v1\/rpc\//, (rt) => rt.fulfill({ status: 504, contentType: "application/json", body: JSON.stringify({ code: "PGRST003", message: "timeout" }) }));
      c = await page.evaluate(() => {
        window.X8._busy({ min: 40000, jit: 0 });
        const r = { error: { code: "PGRST003", message: "timeout" }, status: 504 };
        window.X8.netSeen(r); window.X8.netSeen(r);
        const e = document.getElementById("x8-stale"), b = e && e.querySelector(".x8-retry"), q = b && b.getBoundingClientRect();
        return { t: e ? e.querySelector("span").textContent : "", btn: b ? b.textContent : "", h: q ? q.height : 0, pe: e ? getComputedStyle(e).pointerEvents : "" };
      });
      ok("T-40 busy: 'Servern är seg. Igen om N s'", /^Servern är seg\. Igen om \d+ s$/.test(c.t), c);
      ok("T-40 busy: a 'Försök nu' button, 44 px, the line takes taps", c.btn === "Försök nu" && c.h >= 44 && c.pe === "auto", c);
      await shot(page, "x8-busy");
      // the line follows the real back-off (each new busy answer starts it again, so compare with X8.busyLeft, not a clock)
      await wait(page, 2200);
      const cd = await page.evaluate(() => ({ t: document.querySelector("#x8-stale span").textContent, left: Math.ceil(window.X8.busyLeft() / 1000) }));
      const sec = +((cd.t.match(/om (\d+) s/) || [])[1]);
      ok("T-40 busy: the seconds follow the real wait (1 s steps)", isFinite(sec) && Math.abs(sec - cd.left) <= 1, cd);
      const r = await page.evaluate(() => { let n = 0; const k = window.PN.refresh; window.PN.refresh = function () { n++; return Promise.resolve(); }; document.querySelector(".x8-retry").click(); window.PN.refresh = k; return { n, left: window.X8.busyLeft() }; });
      ok("T-40 'Försök nu' = one poll now (the back-off ends)", r.n === 1 && r.left === 0, r);
      await ctx.close();
    });

    // ---------- T-02 Skåltimmen counter + Förfest fallback ----------
    if (PARTS.includes("skal")) await step("skal", async () => {
      const { ctx, page } = await open(browser, { route: (p) => p.route(/rest\/v1\/rpc\/skal_state\b/, (r) => J(r, { group_id: GID, can_start: true, random_on: false, used: 1, max: 4,
        next_at: new Date().toISOString(), now: new Date().toISOString() })) });
      await page.evaluate((gid) => { const w = document.createElement("div"); w.id = "sf-sk"; document.body.appendChild(w); window.SKAL.groupItem({ id: gid, name: "Ludvika Lager" }, w); }, GID);
      await wait(page, 1500);
      const tile = await page.evaluate(() => { const s = document.querySelector("#sf-sk .sk-gs"); return s ? s.textContent : null; });
      ok("T-02 Skåltimmen tile: no 'N/4 ikväll' counter", tile !== null && !/\d\/\d/.test(tile) && !/ikväll/.test(tile), tile);
      await page.evaluate(() => document.querySelector("#sf-sk .sk-gbtn").click()); await wait(page, 1500);
      const help = await page.evaluate(() => { const h = document.querySelector("#sheet-body .sk-help"); return h ? h.textContent : null; });
      ok("T-02 Skåltimmen sheet: the limit as a rule, no '1/4'", help === "Max 4 per kväll, en per 30 min.", help);
      await closeSheet(page); await wait(page, 500);
      // Förfest without OLNU_PEN (an old cache): never "klunk"
      await page.evaluate(() => window.OLNU_LAZY_NOW && window.OLNU_LAZY_NOW()); await wait(page, 1500);
      const ff = await page.evaluate(() => {
        if (!window.FORFEST || !window.FORFEST._pen) return { none: true };
        try { localStorage.removeItem("olnu.forfest"); } catch (e) {}
        const keep = window.OLNU_PEN; window.OLNU_PEN = null;
        window.FORFEST.open(null);
        const out = []; for (let i = 0; i < 40; i++) for (const k of ["k1", "k2", "d3"]) out.push(JSON.stringify(window.FORFEST._pen(k)));
        window.OLNU_PEN = keep; const nodrink = window.FORFEST._state().nodrink;   // read before close: since R-64 the game closes at once
        window.FORFEST.close && window.FORFEST.close();
        return { nodrink, klunk: out.filter((x) => /klunk(?! vatten)|klunkar/.test(x)).length, n: out.length };   // "en klunk vatten" = water
      });
      ok("T-02 Förfest without the penalty table: 'Utan dricka' on from the start, never a drink 'klunk' (water is fine)", !ff.none && ff.nodrink === true && ff.klunk === 0 && ff.n === 120, ff);
      await ctx.close();
    });

    // ---------- T-22 beer library tap ----------
    if (PARTS.includes("beer")) await step("beer", async () => {
      const { ctx, page, errs } = await open(browser);
      await page.evaluate(() => { localStorage.setItem("olnu.barsearch.tab", "beer"); document.getElementById("pn-search").click(); }); await wait(page, 1200);
      await page.evaluate(() => { const b = document.querySelector('[data-bs-tab="beer"]'); if (b) b.click(); }); await wait(page, 2500);
      const r = await page.evaluate(() => {
        const row = document.querySelector("#bs-beer .bl-list .bl-row"); if (!row || !window.BEERLIB) return { none: true };
        let n = 0; const keep = window.BEERLIB.beer; window.BEERLIB.beer = function () { n++; };
        row.click(); const look = row.classList.contains("bl-tapped") && row.getAttribute("aria-busy") === "true";
        row.click(); row.click();
        window.BEERLIB.beer = keep;
        return { n, look, chips: document.querySelectorAll("#bs-beer .bl-list .bl-guess").length, note: !!document.querySelector("#bs-beer .bl-guess-n") };
      });
      ok("T-22 a beer row answers the tap at once (pressed + aria-busy)", r.look === true, r);
      ok("T-22 three fast taps open ONE page", r.n === 1, r);
      ok("T-65 no '?' guess chip on the list rows, no note", r.chips === 0 && r.note === false, r);
      await page.evaluate(() => { const l = document.querySelector("#bs-beer .bl-list"); if (l) l.scrollIntoView({ block: "start" }); }); await wait(page, 1400);
      await shot(page, "beer-list");
      const names = await page.evaluate(async () => { const d = await window.BEERLIB.load(); return d.beers.filter((b) => /ship full of ipa/i.test(b.name) && b.af).map((b) => b.name); });
      ok("T-65 the alcohol-free 'A Ship Full of IPA' is ONE row", names.length === 1, names);
      ok("beer: no page errors", errs.length === 0, errs);
      await ctx.close();
    });
  } catch (e) { fail++; console.log("FAIL crash", e.stack || e.message); }
  await browser.close();
  console.log("sweepF" + (WK ? " [wk]" : "") + ": " + pass + " pass, " + fail + " fail");
  process.exit(fail ? 1 : 0);
})();
