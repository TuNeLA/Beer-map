// gmspel (owner I-161 + I-162, 17 Dec 2026): 🎉 Spel rooms follow the standard flow (ops plan/games/PLAN.md). Client checks
// against mocked rooms (the server side, 0554, is checked on a local Postgres copy: ops handover/gmspel-out/sim/srv.js).
// Each check FAILS on the old code (big-update f138ca05) and PASSES on the new code.
// Usage: node gmspel-pw.js <port> [chromium|webkit]   (webkit = iPhone UA, the UI parts; PLAYWRIGHT_BROWSERS_PATH=/root/pw-wk)
const { ctxFor, boot, wait, GID } = require("./ds-helpers.js");
const pw = require("playwright");
const ENG = ({ wk: "webkit" })[process.argv[3]] || process.argv[3] || "chromium";
const J = (r, b, st) => r.fulfill({ status: st || 200, contentType: "application/json", body: JSON.stringify(b) });
let pass = 0, fail = 0;
const ok = (n, c, i) => { console.log((c ? "PASS " : "FAIL ") + "[" + ENG + "] " + n, c ? "" : (i === undefined ? "" : JSON.stringify(i).slice(0, 400))); c ? pass++ : fail++; };
const G = { id: GID, name: "Ludvika Lager" };
const R1 = "5e1a0000-0000-4000-8000-000000000001";
const VP = ENG === "webkit" ? { width: 428, height: 926 } : { width: 390, height: 844 };
const P = (k, name, o = {}) => Object.assign({ k, name, score: 0, is_me: k === "me", done: false, judge: false, on: true }, o);
// olnu_spel_view shape with the 0554 keys (v554, seat, host_k, host_away, reqs, watch)
function sview(o = {}, me = {}) {
  return Object.assign({ v: 1, now: new Date().toISOString(), id: R1, group_id: GID, game: "kort", phase: "lobby", round: 0, goal: 5, game_no: 1, pub: {}, closed: false,
    creator_k: "me", judge_on: false, v554: 1, host_k: "me", host_away: false, min: 3, max: 10, reqs: [], watch: [],
    me: Object.assign({ k: "me", name: "Anton", score: 0, status: "in", seat: "play", hand: [], judge: false, mine: null, can_force: false }, me),
    players: [P("me", "Anton"), P("l", "Lisa"), P("o", "Oskar")] }, o);
}
const kortPick = (o, me) => sview(Object.assign({ phase: "pick", round: 1, pub: { round: 1, black: 3, pick: 1, judge_k: "o", judge_name: "Oskar", t0: new Date().toISOString() } }, o),
  Object.assign({ hand: [1, 2, 3, 4, 5, 6, 7] }, me));
async function rooms(page, S) {
  await page.route(/rest\/v1\/rpc\/(spel_group|spel_open|spel_state|spel_act|spel_quiz_first|group_now|group_status_v3)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1];
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    S.calls.push([fn, b]);
    if (S[fn]) return J(r, S[fn](b));
    switch (fn) {
      case "spel_group": return J(r, { room: S.liveRoom || null });
      case "spel_open": return J(r, sview({ game: b.p_game || "kort" }));
      case "spel_state": return J(r, { same: true, v: b.p_v });
      case "spel_act": return J(r, b.p_act === "leave" ? { left: true } : sview());
      case "spel_quiz_first": return J(r, { v: 1, first: [] });
      case "group_now": return J(r, { v: 1, out: [] });
      case "group_status_v3": return J(r, []);
    }
    return r.fallback();
  });
}
async function open(browser, S, o = {}) {
  const { ctx, page } = await ctxFor(browser, VP, Object.assign({ ua: ENG === "webkit" ? "ios" : undefined }, o));
  await ctx.addInitScript(() => {
    window.__toasts = [];
    const go = () => new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.classList && n.classList.contains("toast")) window.__toasts.push(n.textContent); })))
      .observe(document.getElementById("toasts"), { childList: true });
    if (document.getElementById("toasts")) go(); else document.addEventListener("DOMContentLoaded", go);
  });
  await rooms(page, S);
  await boot(page);
  return { ctx, page };
}
const St = (o) => Object.assign({ calls: [] }, o || {});
const vis = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].some((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0; }), sel);
const txt = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((x) => x.textContent.replace(/\s+/g, " ").trim()).join(" | "), sel);
const play = (page, id) => page.evaluate(([g, w]) => window.SPEL.play(g, w), [G, id]);
const roomIn = (page) => page.evaluate((g) => window.SPEL.play(g, { room: "5e1a0000-0000-4000-8000-000000000001", game: "kort" }), G);
const tap = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);
const acts = (S, a) => S.calls.filter((c) => c[0] === "spel_act" && (!a || c[1].p_act === a));

(async () => {
  const browser = await pw[ENG].launch(ENG === "chromium" && require("./env.js").CHROME ? { executablePath: require("./env.js").CHROME } : {});
  try {
    /* 1. guest lobby: no game content, no Start, GR-20 text */
    {
      const S = St({ spel_open: () => sview({ game: "vem", host_k: "l", creator_k: "l", players: [P("l", "Lisa"), P("me", "Anton")] }) });
      const { ctx, page } = await open(browser, S);
      await play(page, "vem"); await page.waitForSelector(".sp-p-lobby .sp-wait", { timeout: 20000 }).catch(() => {}); await wait(page, 500);
      ok("lobby (guest): no game content and no Start button (guard)", !(await vis(page, ".sp-white, .sp-black, .sp-opt, .sp-qo")) && !(await vis(page, ".sp-p-lobby .sp-main")), await txt(page, ".sp-foot"));
      const w = await txt(page, ".sp-warn");
      ok("GR-20 guest lobby: 'Säg till gänget', no '📣 Kalla in' (a guest has no such button)", /Säg till gänget/.test(w) && !/Kalla in/.test(w), w);
      const how = await txt(page, ".sp-how");
      // bgissa (I-164 Wave B): Vem is a guess mode now (points for a right guess, no penalty): the rules say so, still no Utmaning variant
      ok("GR-13 lobby rules: guess points, no penalty, not one Utmaning variant", /gissning/.test(how) && /Ingen tar straff/.test(how) && !/knäböj|komplimang|honnör/.test(how), how);
            await ctx.close();
    }
    /* 1b. GR-09: a tap on another game before the hub knows the live room = the server answer first, then a request choice */
    {
      const S = St({ liveRoom: { id: R1, game: "vem", phase: "vote", round: 3, n: 3, names: ["Lisa"], is_in: false, v554: 1, host_name: "Lisa", min: 3, max: 16, reqs: [] } });
      const { ctx, page } = await open(browser, S);
      await page.route(/rest\/v1\/rpc\/spel_group\b/, async (r) => { await new Promise((res) => setTimeout(res, 1500)); return J(r, { room: S.liveRoom }); });
      await play(page, "kort"); await wait(page, 4000);
      const ask = await txt(page, ".sp-ask");
      ok("GR-09 tap Skämskort while Vem i gänget runs: no spel_open, a box 'BE OM ATT HOPPA IN'", !S.calls.some((c) => c[0] === "spel_open") && /BE OM ATT HOPPA IN/.test(ask), { calls: S.calls.map((c) => c[0]), ask });
      await ctx.close();
    }
    /* 2. late join = request screen (no cards); 'no' = ask again */
    {
      const S = St({ spel_open: () => kortPick({ pub: {}, reqs: [], host_k: "l", creator_k: "l" }, { seat: "req", hand: [] }),
        liveRoom: { id: R1, game: "kort", phase: "pick", round: 2, n: 3, names: ["Lisa"], is_in: false, v554: 1, host_name: "Lisa", min: 3, max: 10, reqs: [] } });
      const { ctx, page } = await open(browser, S);
      await page.evaluate((g) => window.SPEL.open(g), G);
      await page.waitForSelector(".sp-live", { timeout: 20000 }).catch(() => {}); await wait(page, 300);
      const b = await txt(page, ".sp-live");
      ok("GR-10 hub banner of a running game: 'runda 2' + 'be om att hoppa in'", /runda 2/.test(b) && /be om att hoppa in/i.test(b), b);
      await tap(page, ".sp-live");
      await page.waitForSelector(".sp-reqhero", { timeout: 15000 }).catch(() => {}); await wait(page, 400);
      ok("GR-02 late joiner: 'Du har bett om att få hoppa in', no hand, no black card", /bett om att få hoppa in/.test(await txt(page, ".sp-body")) && !(await vis(page, ".sp-white, .sp-black")), await txt(page, ".sp-body"));
      ok("GR-02 the request opened with p_game null (never switches the game) (guard)", S.calls.some((c) => c[0] === "spel_open" && c[1].p_game === null));
      if (ENG === "chromium") await page.screenshot({ path: require("./env.js").OUT + "ui-testshots/gmspel-request.png" }).catch(() => {});
      S.spel_state = () => kortPick({ pub: {}, host_k: "l", creator_k: "l", v: 3 }, { seat: "no", hand: [] });
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await wait(page, 3500);
      ok("'Inte nu': 'Lisa släppte inte in dig just nu' + Fråga igen", /släppte inte in dig/.test(await txt(page, ".sp-body")) && await vis(page, ".sp-askagain"), await txt(page, ".sp-body"));
      await tap(page, ".sp-askagain"); await wait(page, 600);
      ok("Fråga igen = spel_act 'ask'", acts(S, "ask").length === 1, acts(S).map((c) => c[1].p_act));
      await ctx.close();
    }
    /* 3. host: ONE pop-up for a join request; Släpp in = spel_act let (k) */
    {
      const S = St({ spel_state: (b) => kortPick({ v: 2, reqs: [{ k: "n", name: "Nisse", at: "2026-12-17T21:16:00Z" }] }) });
      const { ctx, page } = await open(browser, S);
      await page.evaluate(() => { try { PN.popq._reset({ t: 60000 }); } catch (e) {} });   // the app is not in its first 10 s
      await roomIn(page);
      await page.waitForSelector(".sp-reqpop .sp-rq-let", { timeout: 20000 }).catch(() => {}); await wait(page, 600);
      const t = await txt(page, ".sp-reqpop");
      ok("GR-03 host pop-up: 'Nisse vill vara med' · Släpp in / Inte nu", /Nisse vill vara med/.test(t) && /Släpp in/.test(t) && /Inte nu/.test(t), t);
      await wait(page, 3000);
      ok("one pop-up per request (the poll does not stack a 2nd)", (await page.evaluate(() => document.querySelectorAll(".sp-reqpop").length)) === 1);
      await page.screenshot({ path: require("./env.js").OUT + "ui-testshots/gmspel-" + ENG + "-reqpop.png" }).catch(() => {});
      await tap(page, ".sp-reqpop .sp-rq-let"); await wait(page, 800);
      const let1 = acts(S, "let")[0];
      ok("Släpp in = spel_act 'let' with the k of the request", !!let1 && let1[1].p_val === "n", acts(S).map((c) => c[1]));
      await ctx.close();
    }
    /* 4. watcher: public state only */
    {
      const S = St({ spel_state: () => kortPick({ v: 2, watch: [{ k: "me", name: "Anton" }], host_k: "l", creator_k: "l" }, { seat: "watch", hand: [] }) });
      const { ctx, page } = await open(browser, S);
      await roomIn(page);
      await page.waitForSelector(".sp-watchnote", { timeout: 20000 }).catch(() => {}); await wait(page, 300);
      ok("watcher: 'Du tittar på … nästa runda', the black card, no hand, no play button", (await vis(page, ".sp-watchnote")) && (await vis(page, ".sp-black")) && !(await vis(page, ".sp-white, .sp-p-pick .sp-main")), await txt(page, ".sp-body"));
      await ctx.close();
    }
    /* 5. host-only steps; back keeps the seat */
    {
      const S = St({ spel_state: () => sview({ v: 2, phase: "result", round: 1, host_k: "l", creator_k: "l", pub: { win: { k: "o", name: "Oskar", cards: [1], score: 1 }, black: 3, board: [] } }) });
      const { ctx, page } = await open(browser, S);
      await roomIn(page);
      await page.waitForSelector(".sp-p-result .sp-foot", { timeout: 20000 }).catch(() => {}); await wait(page, 300);
      ok("GR-04 result (not host): no NÄSTA RUNDA, 'Väntar på Lisa'", !(await vis(page, ".sp-foot .sp-main")) && /Väntar på Lisa/.test(await txt(page, ".sp-foot")), await txt(page, ".sp-foot"));
      ok("GR-04 a non-host has no 🏁 Avsluta", !(await vis(page, ".sp-stop")));
      S.spel_state = () => sview({ v: 3, phase: "result", round: 1, host_k: "l", creator_k: "l", host_away: true, pub: { win: { k: "o", name: "Oskar", cards: [1], score: 1 }, black: 3, board: [] } });
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await wait(page, 3500);
      ok("host away 45 s: a seated player may go on (NÄSTA + note)", (await vis(page, ".sp-foot .sp-main")) && /Värden är borta/.test(await txt(page, ".sp-foot")), await txt(page, ".sp-foot"));
      // b0shell (T20-04): a game has ONE exit (‹), the ✕ is gone; ‹ leaves the room screen and keeps the seat
      await tap(page, ".sp-back"); await wait(page, 400); await tap(page, ".sp-leave-go"); await wait(page, 900);   // ‹ (and yes to a box, if any)
      ok("GR-08 ‹ from the room: no 'leave' and no box (the seat is kept)", acts(S, "leave").length === 0, acts(S).map((c) => c[1].p_act));
      await roomIn(page); await page.waitForSelector(".sp-leavebtn", { timeout: 15000 }).catch(() => {});
      await tap(page, ".sp-leavebtn"); await wait(page, 300);
      await tap(page, ".sp-leave-go"); await wait(page, 700);
      ok("'Lämna spelet' (with confirm) = the one way to leave", acts(S, "leave").length === 1);
      await ctx.close();
    }
    /* 6. host changes: a toast to everybody; Kör igen = a new lobby + invite */
    {
      let n = 0;
      const S = St({ spel_state: () => (++n < 2 ? sview({ v: 2, phase: "end", host_k: "l", creator_k: "l" }) : sview({ v: 3 + n, phase: "end", host_k: "o", creator_k: "o" })) });
      const { ctx, page } = await open(browser, S);
      await roomIn(page); await page.waitForFunction(() => (window.__toasts || []).some((x) => /är värd nu/.test(x)), null, { timeout: 25000, polling: 200 }).catch(() => {});   // the next poll of the game brings it (a fixed 6.5 s was too short on a busy machine)
      const ts = await page.evaluate(() => window.__toasts || []);
      ok("GR-07 the host role passed: toast 'Oskar är värd nu' (not only to the new host)", ts.some((x) => /Oskar är värd nu/.test(x)), ts);
      await ctx.close();
    }
    {
      const S = St({ spel_state: () => sview({ v: 2, phase: "end", round: 3, goal: 5, pub: { board: [{ k: "me", name: "Anton", score: 1 }, { k: "l", name: "Lisa", score: 0 }] } }),
        spel_act: (b) => b.p_act === "lobby" ? sview({ v: 5, phase: "lobby" }) : sview() });
      const { ctx, page } = await open(browser, S);
      await page.evaluate(() => { window.__inv = []; window.PN.gameinvite = { announce: (o) => window.__inv.push(o) }; });
      await roomIn(page); await page.waitForSelector(".sp-p-end .sp-body", { timeout: 20000 }).catch(() => {}); await wait(page, 500);
      const t = await txt(page, ".sp-body");
      ok("GR-11 ended before the goal: 'Spelet avbröts', no winner, no medal", /Spelet avbröts/.test(t) && !/vann|🥇/.test(t), t.slice(0, 200));
      if (ENG === "chromium") await page.screenshot({ path: require("./env.js").OUT + "ui-testshots/gmspel-aborted.png" }).catch(() => {});
      await page.evaluate(() => { const b = [...document.querySelectorAll(".sp-foot .sp-main")].find((x) => /Kör igen/.test(x.textContent)); if (b) b.click(); }); await wait(page, 900);
      ok("Kör igen = spel_act 'lobby' (a new lobby, not a started round)", acts(S, "lobby").length === 1 && acts(S, "start").length === 0, acts(S).map((c) => c[1].p_act));
      const inv = await page.evaluate(() => window.__inv);
      ok("Kör igen → PN.gameinvite.announce({sys:'spel', group, room, game})", inv.length === 1 && inv[0].sys === "spel" && inv[0].group === GID && inv[0].room === R1 && inv[0].game === "kort", inv);
      await ctx.close();
    }
    if (ENG === "chromium") {
      /* 7. B10: drink pack end = no "mest skyldiga"; GR-12 unanimous hellre = no skål */
      {
        const S = St({ spel_state: () => sview({ v: 2, game: "aldrig", phase: "end", round: 12, goal: 12, pub: { pen: "skal", board: [{ k: "me", name: "Anton", score: 5 }, { k: "l", name: "Lisa", score: 2 }] } }) });
        const { ctx, page } = await open(browser, S);
        await roomIn(page); await page.waitForSelector(".sp-p-end .sp-body", { timeout: 20000 }).catch(() => {}); await wait(page, 500);
        const t = await txt(page, ".sp-body");
        ok("B10 Skålstraff pack end: no 'mest skyldiga' and no ranking", !/mest skyldiga/.test(t) && !(await vis(page, ".sp-board")), t.slice(0, 200));
        S.spel_state = () => sview({ v: 3, game: "hellre", phase: "result", round: 2, goal: 12, pub: { pen: "utm", prompt: 0, res: { a: [{ k: "me", name: "Anton" }, { k: "l", name: "Lisa" }], b: [], drink: "b" } } });
        await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await wait(page, 3500);
        const h = await txt(page, "#sp.sp-p-result .sp-body");   // bgissa: the result is a staged reveal (no .sp-drink headline); read the whole result
        ok("GR-12 hellre, everybody on one side: no 'skål' text (Utmaning pack)", !!h && !/skål/i.test(h), h);
        await ctx.close();
      }
      /* 8. quiz: "Vem kom ut först ikväll?" = the first drink of tonight. a1priv (0557): the facts come from the server
         (quiz_facts: ordered by the first drink_log row, first_ok = 10 min apart), the build is PN.spelQuiz.make (js/spel-quiz.js);
         the old phone build (SPEL_UI._makeQs from group_status / group_now / spel_quiz_first) is gone. */
      {
        const S = St();
        const { ctx, page } = await open(browser, S);
        await play(page, "kort"); await page.waitForSelector(".sp-p-lobby", { timeout: 20000 }).catch(() => {});
        const r = await page.evaluate(() => {
          const Q = window.PN && PN.spelQuiz; if (!Q || !Q.make) return { none: 1 };
          const members = [{ k: "a", name: "oggelito", meriter: 3 }, { k: "b", name: "TuNe", meriter: 9 }, { k: "c", name: "Rothoff", meriter: 5 }];
          const first = [{ k: "a", name: "oggelito", at: "2026-12-17T16:45:00Z" }, { k: "b", name: "TuNe", at: "2026-12-17T17:06:00Z" }, { k: "c", name: "Rothoff", at: "2026-12-17T17:19:00Z" }];
          const qs = Q.make({ v: 1, members, first, first_ok: true }), q = qs.filter((x) => /kom ut först/.test(x.q))[0];
          const qs2 = Q.make({ v: 1, members, first, first_ok: false }).filter((x) => /kom ut först/.test(x.q));
          return { right: q ? q.o[q.a] : null, noServer: qs2.length, all: qs.map((x) => x.q) };
        });
        ok("quiz 'Vem kom ut först ikväll?' = oggelito (first drink 17:45, from the server facts)", r.right === "oggelito", r);
        ok("quiz: the server says the first two are too close (first_ok false) = no such question", r.noServer === 0, r);
        ok("quiz: no drink-count question at all (a1priv T05-05), no '(Skärpning!)'", !(r.all || []).some((q) => /drycker|druck|Skärpning|flest öl/.test(q)), r.all);
        await ctx.close();
      }
      /* 9. contract: PN.spel.openRoom(group, room) joins the live room (spel_open, p_game null) */
      {
        const S = St();
        const { ctx, page } = await open(browser, S);
        const has = await page.evaluate((g) => { if (!(window.PN && PN.spel && PN.spel.openRoom)) return false; PN.spel.openRoom(g, "5e1a0000-0000-4000-8000-000000000001"); return true; }, G);
        await page.waitForSelector(".sp-p-lobby", { timeout: 20000 }).catch(() => {});
        ok("PN.spel.openRoom(group, room) exists and joins (spel_open with p_game null)", has && S.calls.some((c) => c[0] === "spel_open" && c[1].p_game === null), S.calls.map((c) => c[0]));
        await ctx.close();
      }
      /* 10. GR-21: reduced motion = the quiz right answer does not pop */
      {
        let n = 0;
        const S = St({ spel_state: (b) => (n++ ? { same: true, v: 2 } : sview({ v: 2, game: "quiz", phase: "result", round: 1, goal: 5, pub: { q: { q: "Vem?", o: ["A", "B"] }, res: { a: 0, right: [], wrong: [] }, board: [] } })) });
        const { ctx, page } = await open(browser, S, { reduced: true });
        await roomIn(page); await page.waitForSelector(".sp-qo.right", { timeout: 20000 }).catch(() => {}); await wait(page, 100);
        const an = await page.evaluate(() => { const e = document.querySelector("#sp.sp-rv .sp-qo.right"); return e ? getComputedStyle(e).animationName : "missing (no reveal)"; });
        ok("GR-21 reduced motion: the quiz right answer (reveal) has no animation (guard: the global reduce rule also stops it)", an === "none", an);
        await ctx.close();
      }
    }
  } catch (e) { console.log("FAIL crash", e && e.stack || e); fail++; }
  await browser.close();
  console.log(`\nSUMMARY gmspel-pw [${ENG}]: ${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})();
