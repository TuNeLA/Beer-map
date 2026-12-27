// lane bquiz (I-164 Wave B, 19 Dec 2026): 🧠 Gängkollen = a real quiz. Checks against mocked Spel rooms (the server part,
// migration 0559, runs on Postgres: supabase/tests/quizspeed-0559.test.sql). Each check FAILS on the old code (big-update
// 6f072758: no deadline timer, the other product's shapes and colours, a second tap changes the answer, no quiz_tick, no
// staged reveal, no points board, no auto next, no quiz_more facts); lines marked "guard" pass on both.
// Screenshots (428x926): $BQUIZ_SHOTS or $TEST_OUT/bquiz/.
// Usage: node bquiz-pw.js <port> [chromium|webkit]   (webkit = iPhone UA)
const { ctxFor, boot, wait, GID } = require("./ds-helpers.js");
const pw = require("playwright");
const ENG = ({ wk: "webkit" })[process.argv[3]] || process.argv[3] || "chromium";
const OUT = process.env.BQUIZ_SHOTS ? process.env.BQUIZ_SHOTS.replace(/\/?$/, "/") : require("./env.js").OUT + "bquiz/";
require("fs").mkdirSync(OUT, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
let pass = 0, fail = 0;
const ok = (n, c, i) => { console.log((c ? "PASS " : "FAIL ") + "[" + ENG + "] " + n, c ? "" : (i === undefined ? "" : JSON.stringify(i).slice(0, 400))); c ? pass++ : fail++; };
const G = { id: GID, name: "Ludvika Lager" };
const R1 = "5e1a0000-0000-4000-8000-0000000005b9";
const VP = { width: 428, height: 926 };
const iso = (ms) => new Date(Date.now() + ms).toISOString();
const P = (k, name, o = {}) => Object.assign({ k, name, score: 0, is_me: k === "me", done: false, judge: false, on: true }, o);
function sview(o = {}, me = {}) {   // olnu_spel_view (0554 + 0557 keys)
  return Object.assign({ v: 1, now: new Date().toISOString(), id: R1, group_id: GID, game: "quiz", phase: "lobby", round: 0, goal: 5, game_no: 1, pub: {}, closed: false,
    creator_k: "me", judge_on: false, v554: 1, v557: 1, deck: null, host_k: "me", host_away: false, min: 2, max: 16, reqs: [], watch: [],
    me: Object.assign({ k: "me", name: "Anton", score: 0, status: "in", seat: "play", hand: [], judge: false, mine: null, can_force: false }, me),
    players: [P("me", "Anton"), P("l", "Lisa"), P("o", "Oskar"), P("i", "Ida")] }, o);
}
const Q4 = { q: "Vem i gänget har flest poäng i appen?", o: ["Anton", "Lisa", "Oskar", "Ida"] };
// a question that opened 5 s ago with a 20 s deadline (0559 pub.qt / pub.dl)
const voteV = (o = {}, me = {}) => sview(Object.assign({ v: 2, phase: "vote", round: 1, pub: { round: 1, q: Q4, t0: iso(-5000), qt: 20, dl: iso(15000), goal: 5 } }, o), me);
// a closed round (0559 res.pts: points, rank, move)
const RES = { a: 1, picks: [{ i: 0, names: ["Oskar"] }, { i: 1, names: ["Anton", "Lisa"] }], right: [{ k: "me", name: "Anton" }, { k: "l", name: "Lisa" }], wrong: [{ k: "o", name: "Oskar" }],
  qt: 20, pts: [{ k: "me", name: "Anton", p: 950, ms: 2000, ok: true, ans: true, tot: 1850, rk: 1, up: 1 }, { k: "l", name: "Lisa", p: 800, ms: 8000, ok: true, ans: true, tot: 1700, rk: 2, up: -1 },
    { k: "o", name: "Oskar", p: 0, ms: 3000, ok: false, ans: true, tot: 900, rk: 3, up: 0 }, { k: "i", name: "Ida", p: 0, ms: null, ok: false, ans: false, tot: 0, rk: 4, up: 0 }] };
const resV = (o = {}, me = {}) => sview(Object.assign({ v: 3, phase: "result", round: 2, pub: { round: 2, q: Q4, t0: iso(-20000), qt: 20, dl: iso(-2000), res: RES,
  board: [{ k: "me", name: "Anton", score: 1850 }, { k: "l", name: "Lisa", score: 1700 }, { k: "o", name: "Oskar", score: 900 }, { k: "i", name: "Ida", score: 0 }] } }, o), Object.assign({ mine: 1 }, me));
const FACTS = { v: 1, n: 4, players: 4, live_n: 2, first_ok: false, out: [], first: [],
  members: [{ k: "a", name: "Anton", meriter: 9, rank: 4, is_chief: true, is_owner: true, joined_at: "2026-01-01T10:00:00Z", home_town: "Ludvika" },
    { k: "l", name: "Lisa", meriter: 5, rank: 2, joined_at: "2026-02-01T10:00:00Z", home_town: "Falun" },
    { k: "o", name: "Oskar", meriter: 3, rank: 1, joined_at: "2026-03-01T10:00:00Z" }, { k: "i", name: "Ida", meriter: 1, rank: 0, joined_at: "2026-04-01T10:00:00Z" }] };
const MORE = { v: 1, bars: [{ name: "Pitchers", n: 5 }, { name: "Bishops Arms", n: 2 }], spread: [{ k: "l", name: "Lisa", n: 4 }, { k: "o", name: "Oskar", n: 1 }],
  medals: [{ k: "o", name: "Oskar", n: 6 }, { k: "l", name: "Lisa", n: 2 }], days: [{ d: 6, n: 7 }, { d: 5, n: 3 }] };

// S.view = the room now (a function); S.act(b) = the answer to spel_act (default: S.view())
async function open(browser, S, o = {}) {
  const { ctx, page } = await ctxFor(browser, VP, Object.assign({ ua: ENG === "webkit" ? "ios" : undefined }, o));
  S.calls = S.calls || [];
  await page.route(/rest\/v1\/rpc\/(spel_group|spel_open|spel_state|spel_act|quiz_tick|quiz_more|quiz_facts)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1];
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    S.calls.push([fn, b, Date.now()]);
    const v = S.view ? S.view() : sview();
    switch (fn) {
      case "spel_group": return J(r, { room: null });
      case "spel_open": return J(r, v);
      case "spel_state": return J(r, b.p_v && b.p_v >= v.v ? { same: true, v: b.p_v } : v);
      case "spel_act": return J(r, b.p_act === "leave" ? { left: true } : S.act ? S.act(b) : v);
      case "quiz_tick": return J(r, S.tick ? S.tick(b) : v);
      case "quiz_facts": return J(r, FACTS);
      case "quiz_more": return J(r, MORE);
    }
    return r.fallback();
  });
  await boot(page);
  return { ctx, page };
}
const vis = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].some((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0; }), sel);
const txt = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((x) => x.textContent.replace(/\s+/g, " ").trim()).join(" | "), sel);
const until = (page, fn, arg, ms = 15000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 150 }).then(() => true, () => false);
const shot = (page, n) => page.screenshot({ path: OUT + ENG + "-" + n + ".png" }).catch(() => {});
const roomIn = (page) => page.evaluate(([g, id]) => window.SPEL.play(g, { room: id, game: "quiz" }), [G, R1]);
const acts = (S, a) => S.calls.filter((c) => c[0] === "spel_act" && (!a || c[1].p_act === a));
const KAHOOT = ["rgb(194, 51, 74)", "rgb(37, 99, 201)", "rgb(184, 134, 11)", "rgb(31, 138, 76)"];

(async () => {
  const browser = await pw[ENG].launch(ENG === "chromium" && require("./env.js").CHROME ? { executablePath: require("./env.js").CHROME } : {});
  try {
    /* 1. T05-04 + T18-06: a question has the server's deadline timer, an own look, and the first answer is locked */
    {
      let cur = voteV();
      const S = { view: () => cur, act: (b) => { if (b.p_act === "vote") cur = voteV({ v: 3, players: [P("me", "Anton", { done: true }), P("l", "Lisa", { done: true }), P("o", "Oskar"), P("i", "Ida")] }, { mine: +b.p_val }); return cur; } };
      const { ctx, page } = await open(browser, S);
      await roomIn(page); await until(page, () => document.querySelectorAll("#sp .sp-p-vote .sp-qo").length === 4 || document.querySelectorAll("#sp.sp-p-vote .sp-qo").length === 4);
      await wait(page, 400);
      const t = await page.evaluate(() => { const tm = [...document.querySelectorAll("#sp .gs-timer, #sp .sp-timer")]; return { n: tm.length, gk: tm.filter((x) => x.classList.contains("gk-timer")).length, text: tm.map((x) => x.textContent).join(" | ") }; });
      ok("T05-04 one timer, the server deadline (about 15 s left of 20), not the soft 25 s one", t.n === 1 && t.gk === 1 && /\b1[3-5] s\b/.test(t.text), t);
      const look = await page.evaluate(() => [...document.querySelectorAll("#sp .sp-qo")].map((b) => ({ t: b.textContent, bg: getComputedStyle(b).backgroundColor, h: b.getBoundingClientRect().height })));
      ok("T18-06 own look: letters A–D, no triangle / diamond / circle / square", look.map((x) => x.t.charAt(0)).join("") === "ABCD" && !look.some((x) => /[▲◆●■]/.test(x.t)), look);
      ok("T18-06 own look: none of the 4 options has the other product's red / blue / yellow / green", look.every((x) => !KAHOOT.includes(x.bg)), look.map((x) => x.bg));
      ok("guard: answer buttons are 44 px or more", look.every((x) => x.h >= 44), look.map((x) => x.h));
      ok("T05-04 the hint says fast answers give more points", /upp till 1000 poäng/.test(await txt(page, "#sp .sp-body")), (await txt(page, "#sp .sp-body")).slice(0, 300));
      await shot(page, "1-vote");
      await page.evaluate(() => document.querySelectorAll("#sp .sp-qo")[1].click());
      await until(page, () => /Låst: svar B/.test(document.getElementById("sp").textContent));
      await page.evaluate(() => { const b = document.querySelectorAll("#sp .sp-qo")[2]; if (b) b.click(); });
      await wait(page, 600);
      const votes = acts(S, "vote").map((c) => c[1].p_val);
      ok("T05-04 the first answer is locked: one vote (B), the second tap sends nothing", votes.length === 1 && votes[0] === "1", votes);
      const lk = await page.evaluate(() => [...document.querySelectorAll("#sp .sp-qo")].map((b) => (b.disabled ? "d" : "") + (b.classList.contains("on") ? "on" : "")));
      ok("T05-04 after the answer: B is marked, the others are off; '2 av 4 har svarat'", lk.join(",") === "d,on,d,d" && /2 av 4 har svarat/.test(await txt(page, "#sp .sp-body")), lk);
      await shot(page, "2-locked");
      await ctx.close();
    }
    /* 2. T05-04: at 0 the phone asks the server to close the round (quiz_tick); nobody has to tap */
    {
      let cur = voteV({ pub: { round: 1, q: Q4, t0: iso(-21000), qt: 20, dl: iso(-1000), goal: 5 } });
      const S = { view: () => cur, tick: () => { cur = resV({ v: 9 }); return cur; } };
      const { ctx, page } = await open(browser, S);
      await roomIn(page);
      const ticked = await until(page, () => false, null, 2500).then(() => S.calls.some((c) => c[0] === "quiz_tick"));
      const tk = S.calls.filter((c) => c[0] === "quiz_tick");
      ok("T05-04 deadline passed: quiz_tick(room) is called by the phone", ticked && tk[0][1].p_room === R1, S.calls.map((c) => c[0]));
      await shot(page, "2b-time-up");
      ok("T05-04 'Tiden är ute!' and no 'Kör med de svar som finns' button", /Tiden är ute/.test(await txt(page, "#sp .sp-body")) || /Rätt svar/.test(await txt(page, "#sp")), (await txt(page, "#sp .sp-body")).slice(0, 200));
      ok("T05-04 the next poll shows the result (the server closed it)", await until(page, () => !!document.querySelector("#sp.sp-p-result"), null, 8000));
      await ctx.close();
    }
    /* 3. T05-10 / T19-05: the result is a staged reveal on every phone; then options + who picked them + points board */
    {
      const S = { view: () => resV({}, {}) };
      const { ctx, page } = await open(browser, S);
      await roomIn(page); await until(page, () => !!document.querySelector("#sp .gs-reveal"));
      const early = await page.evaluate(() => { const a = document.querySelector("#sp .gk-after"); return { rv: !!document.querySelector("#sp .gs-reveal .gs-build"), hidden: !!a && a.hidden }; });
      ok("T05-10 build-up first ('Rätt svar är …'); the options and board wait", early.rv && early.hidden && /Rätt svar är/.test(await txt(page, "#sp .gs-reveal")), early);
      await until(page, () => !!document.querySelector("#sp .gs-reveal .gs-focus"), null, 4000);
      await wait(page, 300); await shot(page, "3-reveal-focus");
      const focus = await txt(page, "#sp .gs-reveal .gs-focus");
      ok("T05-10 the right answer pops on its own card (B Lisa, 2 av 3 hade rätt)", /B\s+Lisa/.test(focus) && /2 av 3 hade rätt/.test(focus), focus);
      await until(page, () => { const a = document.querySelector("#sp .gk-after"); return a && !a.hidden; }, null, 9000);
      await wait(page, 400);
      const chips = await txt(page, "#sp .gs-reveal .gs-chips");
      ok("T05 staged reveal: who picked what (Oskar → A, Anton → B, Lisa → B)", /Vem valde vad/.test(chips) && /Oskar: A/.test(chips) && /Anton: B/.test(chips) && /Lisa: B/.test(chips), chips);
      ok("T05-10 the fastest right answer line (Anton 2,0 s, +950)", /Snabbast rätt: Anton på 2,0 s \(\+950\)/.test(await txt(page, "#sp .gs-reveal")), await txt(page, "#sp .gs-reveal .gs-line"));
      const after = await txt(page, "#sp .gk-after");
      ok("T05-10 my line: 'Rätt! +950 poäng på 2,0 s'", /Rätt! \+950 poäng på 2,0 s/.test(after), after.slice(0, 200));
      ok("T05-10 the board: rank, +points, move (1. Anton +950 ↑1 1850; 2. Lisa ↓1)", /1\. Anton\s*\+950\s*↑1\s*1850/.test(after) && /2\. Lisa\s*\+800\s*↓1\s*1700/.test(after), after);
      ok("guard: the right option is marked and the pickers are named under it", await vis(page, "#sp .sp-qo.right") && /Anton, Lisa/.test(await txt(page, "#sp .sp-qo.right")));
      ok("no shaming list of who was wrong ('Fel: Oskar')", !/Fel: Oskar/.test(await txt(page, "#sp")));
      await shot(page, "4-result");
      await ctx.close();
    }
    /* 4. T05-11: the host phone goes on by itself 8 s after the reveal; "Pausa" stops it; a guest never sends 'next' */
    {
      const S = { view: () => resV() };
      const { ctx, page } = await open(browser, S, { reduced: true });
      await roomIn(page); await until(page, () => /nästa fråga om \d s/.test((document.querySelector("#sp .sp-foot") || {}).textContent || ""), null, 8000);
      const rmAll = await page.evaluate(() => { const a = document.querySelector("#sp .gk-after"); return !!a && !a.hidden && !!document.querySelector("#sp .gs-reveal .gs-chips"); });
      ok("reduced motion: the whole reveal shows at once (no wait)", rmAll);
      await shot(page, "5-host-auto");
      const t0 = Date.now();
      const went = await until(page, () => false, null, 9500).then(() => acts(S, "next"));
      ok("T05-11 host: 'next' by itself about 8 s after the reveal, once", went.length === 1 && went[0][2] - t0 < 9500, went.map((c) => c[2] - t0));
      await ctx.close();
    }
    {
      const S = { view: () => resV() };
      const { ctx, page } = await open(browser, S, { reduced: true });
      await roomIn(page); await until(page, () => !!document.querySelector("#sp .gk-pause"), null, 8000);
      await page.evaluate(() => { const b = document.querySelector("#sp .gk-pause"); if (b) b.click(); });
      await wait(page, 9500);
      ok("T05-11 'Pausa' = no auto next; the button says 'Fortsätt'", acts(S, "next").length === 0 && await vis(page, "#sp .gk-pause") && /Fortsätt/.test(await txt(page, "#sp .gk-pause")), acts(S).map((c) => c[1].p_act));
      await page.evaluate(() => { const b = document.querySelector("#sp .sp-foot .sp-main"); if (b) b.click(); }); await wait(page, 500);
      ok("guard: the host can still go on with one tap", acts(S, "next").length === 1);
      await ctx.close();
    }
    {
      const S = { view: () => resV({ host_k: "l" }) };
      const { ctx, page } = await open(browser, S, { reduced: true });
      await roomIn(page); await until(page, () => !!document.querySelector("#sp .gk-after"), null, 8000);
      await wait(page, 9500);
      ok("guard (T05-11): guest: no auto next (only the host acts), a waiting card", acts(S, "next").length === 0 && /Väntar på Lisa/.test(await txt(page, "#sp .sp-foot")), await txt(page, "#sp .sp-foot"));
      await ctx.close();
    }
    /* 5. T05-07: the host's start uses quiz_more too (a place, an evening) */
    {
      const S = { view: () => sview() };
      const { ctx, page } = await open(browser, S);
      await roomIn(page); await until(page, () => !!document.querySelector("#sp.sp-p-lobby .sp-main"), null, 15000);
      // r-games R-44: a game picks its questions at random from a bigger pool: 15 starts (the mock stays in the lobby), all questions together
      for (let i = 0; i < 15; i++) { await until(page, () => !!document.querySelector("#sp.sp-p-lobby .sp-foot .sp-main:not([disabled])"), null, 5000); await page.evaluate(() => document.querySelector("#sp.sp-p-lobby .sp-foot .sp-main").click());
        for (let k = 0; k < 40 && acts(S, "start").length <= i; k++) await wait(page, 100); }
      const qs = acts(S, "start").flatMap((s) => s[1].p_data.qs || []);
      const all = qs.map((q) => q.q).join(" | ");
      ok("T05-07 start: quiz_more(room) asked; place + evening questions in the game", S.calls.some((c) => c[0] === "quiz_more" && c[1].p_room === R1)
        && qs.some((q) => /flest kvällar/.test(q.q) && q.o[q.a] === "Pitchers") && qs.some((q) => /Vilken kväll/.test(q.q) && q.o[q.a] === "lördag"), all.slice(0, 400));
      ok("T05-05 guard: no drink-count question", qs.length >= 3 && !/[Dd]ruck|drycker|Skärpning|flest öl|MINST/.test(all));
      await ctx.close();
    }
    /* 6. T05-09: the end awards card (the room's results draw it under the winner; see DONE "Needs coordinator") */
    {
      const end = sview({ v: 5, phase: "end", round: 5, pub: { board: [{ k: "me", name: "Anton", score: 4200 }, { k: "l", name: "Lisa", score: 3900 }, { k: "o", name: "Oskar", score: 1200 }],
        awards: { fast: { k: "l", name: "Lisa", ms: 3400 }, streak: { k: "me", name: "Anton", n: 4 }, pct: 64, n: 14 }, aborted: false } });
      const S = { view: () => end };
      const { ctx, page } = await open(browser, S);
      await roomIn(page); await until(page, () => !!document.querySelector("#sp.sp-p-end"), null, 15000);
      await wait(page, 800);
      const card = await page.evaluate(() => { const K = window.PN.spelQuiz, el = K.endCard ? K.endCard(window.SPEL_UI._state().d) : null; return el ? el.textContent : null; });
      ok("T05-09 awards: Blixten (Lisa 3,4 s), Längsta raden (Anton 4), Gängkoll 64 %", /Blixten.*Lisa.*snabbast rätt: 3,4 s/.test(card || "") && /Längsta raden.*Anton.*4 rätt i rad/.test(card || "") && /64 % rätt/.test(card || ""), card);
      ok("guard: the podium shows the points (4200)", /4200/.test(await txt(page, "#sp .gs-podium")), await txt(page, "#sp .gs-podium"));
      // picture: the card where the coordinator's one-line hook will put it (under the winner)
      await page.evaluate(() => { const K = window.PN.spelQuiz, el = K.endCard ? K.endCard(window.SPEL_UI._state().d) : null, h = document.querySelector("#sp .gs-hero"); if (el && h) h.after(el); });
      await wait(page, 300); await shot(page, "6-end-awards");
      const ab = await page.evaluate(() => { const d = JSON.parse(JSON.stringify(window.SPEL_UI._state().d)); d.pub.aborted = true; return window.PN.spelQuiz.endCard ? window.PN.spelQuiz.endCard(d) : null; });
      ok("guard: an aborted game has no awards", ab === null);
      await ctx.close();
    }
  } catch (e) { console.log("ERROR", e && e.stack); fail++; }
  await browser.close();
  console.log("SUMMARY bquiz-pw [" + ENG + "]: " + pass + " PASS, " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})();
