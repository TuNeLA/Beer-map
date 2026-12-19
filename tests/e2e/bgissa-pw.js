// lane bgissa (I-164 Wave B, 19 Dec 2026): Gissa gänget = Vem i gänget? + Jag har aldrig + Hellre eller? as ONE guessing game.
// Checks against mocked rooms (spel_* + the new gissa_guess / gissa_step RPCs of 0561). The server rules (points only for good
// guesses, no point for the smaller side / "Jag har" / the most named, block rules) are checked in supabase/tests/gissa-0561.test.sql.
// Each check FAILS on the old code (big-update 6f072758: answer only, no guess, a flat result with "tar straffet", a shame list,
// no new cards) and PASSES on the new code (lines marked "guard" pass on both).
// Screenshots (428x926) → $TEST_OUT/bgissa/<engine>-*.png
// Usage: node bgissa-pw.js <port> [chromium|webkit]   (wk = webkit, iPhone UA)
const { ctxFor, boot, wait, GID } = require("./ds-helpers.js");
const pw = require("playwright");
const ENG = ({ wk: "webkit" })[process.argv[3]] || process.argv[3] || "chromium";
const OUT = require("./env.js").OUT + "bgissa/";
require("fs").mkdirSync(OUT, { recursive: true });
const J = (r, b, st) => r.fulfill({ status: st || 200, contentType: "application/json", body: JSON.stringify(b) });
let pass = 0, fail = 0;
const ok = (n, c, i) => { console.log((c ? "PASS " : "FAIL ") + "[" + ENG + "] " + n, c ? "" : (i === undefined ? "" : JSON.stringify(i).slice(0, 500))); c ? pass++ : fail++; };
const G = { id: GID, name: "Ludvika Lager" };
const R1 = "5e1a0000-0000-4000-8000-0000000005c1";
const VP = { width: 428, height: 926 };
const P = (k, name, o = {}) => Object.assign({ k, name, score: 0, is_me: k === "me", done: false, judge: false, on: true }, o);
function sview(o = {}, me = {}) {
  return Object.assign({ v: 2, now: new Date().toISOString(), id: R1, group_id: GID, game: "hellre", phase: "vote", round: 1, goal: 8, game_no: 1, pub: { prompt: 3, pen: "utm", t0: new Date().toISOString() },
    closed: false, creator_k: "me", judge_on: false, v554: 1, v557: 1, deck: { dry: true, hot: false }, host_k: "me", host_away: false, min: 3, max: 16, reqs: [], watch: [],
    me: Object.assign({ k: "me", name: "Anton", score: 0, status: "in", seat: "play", hand: [], judge: false, mine: null, can_force: false }, me),
    players: [P("me", "Anton"), P("l", "Lisa"), P("o", "Oskar")] }, o);
}
async function open(browser, S, o = {}) {
  const { ctx, page } = await ctxFor(browser, VP, Object.assign({ ua: ENG === "webkit" ? "ios" : undefined }, o));
  await ctx.addInitScript((x) => { if (x.reduce) { const mm = window.matchMedia; window.matchMedia = (q) => /reduce/.test(q) ? { matches: true, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} } : mm.call(window, q); } }, { reduce: !!o.reduce });
  S.calls = S.calls || [];
  await page.route(/rest\/v1\/rpc\/(spel_group|spel_open|spel_state|spel_act|gissa_guess|gissa_step|game_invites_for_me)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1];
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    S.calls.push([fn, b]);
    if (fn === "gissa_guess" || fn === "gissa_step") {
      if (S.old) return J(r, { code: "PGRST202", message: "Could not find the function public." + fn }, 404);
      if (fn === "gissa_guess") return J(r, b.p_val == null ? { ok: true, g: S.myGuess == null ? null : S.myGuess } : { ok: true, g: b.p_val });
      S.rv = b.p_step; return J(r, S.view());
    }
    if (S[fn]) return J(r, S[fn](b));
    switch (fn) {
      case "spel_group": return J(r, { room: null });
      case "game_invites_for_me": return J(r, { v: 1, invites: [], reqs: [] });
      case "spel_open": case "spel_state": { const v = S.view(); return J(r, fn === "spel_state" && b.p_v && b.p_v >= v.v ? { same: true, v: b.p_v } : v); }
      case "spel_act": return J(r, b.p_act === "leave" ? { left: true } : S.view(b));
    }
    return r.fallback();
  });
  await boot(page);
  return { ctx, page };
}
const vis = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].some((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0; }), sel);
const txt = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((x) => x.textContent.replace(/\s+/g, " ").trim()).join(" | "), sel);
const cnt = (page, sel) => page.evaluate((s) => document.querySelectorAll(s).length, sel);
const until = (page, fn, arg, ms = 15000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 150 }).then(() => true, () => false);
const shot = (page, n) => page.screenshot({ path: OUT + ENG + "-" + n + ".png" }).catch(() => {});
const roomIn = (page, game) => page.evaluate(([g, id, gm]) => window.SPEL.play(g, { room: id, game: gm }), [G, R1, game]);
const click = (page, sel) => page.evaluate((s) => { const b = document.querySelector(s); if (b) b.click(); return !!b; }, sel);
const calls = (S, fn) => S.calls.filter((c) => c[0] === fn);
const waitFor = async (f, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (f()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
const voted = (S, v) => calls(S, "spel_act").some((c) => c[1].p_act === "vote" && c[1].p_val === v);
const NOPEN = /straff|klunk|skamlista|mest skyldiga|skål/i;
// a result view: res + gs (the 0561 shape), rv = the host's reveal step
function result(game, res, o = {}) {
  return (S) => () => sview(Object.assign({ v: 10 + (S.rv | 0), game, phase: "result", round: o.round || 2, goal: o.goal || 8,
    pub: { prompt: o.prompt || 3, pen: "utm", res, rv: S.rv | 0, board: o.board || [{ k: "o", name: "Oskar", score: 3 }, { k: "me", name: "Anton", score: 2 }, { k: "l", name: "Lisa", score: 0 }],
      gstat: o.gstat || null } }, o.view || {}), o.me || { mine: "a" });
}

(async () => {
  const browser = await pw[ENG].launch(ENG === "chromium" && require("./env.js").CHROME ? { executablePath: require("./env.js").CHROME } : {});
  try {
    /* 1. the new cards: added to the END of the decks once; the 12 "aims at one person" Vem prompts are opt-in only (T02-03) */
    {
      const S = { view: () => sview({ game: "vem", phase: "lobby", round: 0, pub: {}, min: 3 }) };
      const { ctx, page } = await open(browser, S);
      const boot0 = await page.evaluate(() => [...performance.getEntriesByType("resource")].some((r) => /spel-gissa-cards/.test(r.name)));
      ok("the cards file is NOT fetched at boot (pack P2: no extra network file on a normal visit)", !boot0, boot0);
      await roomIn(page, "vem"); await until(page, () => !!document.querySelector("#sp.sp-p-lobby .sp-foot .sp-main"));
      await page.evaluate(() => document.querySelector("#sp .sp-body").click());   // the first tap in the games sheet loads the cards
      await until(page, () => !!(window.SPEL_CARDS && window.SPEL_CARDS.__gissa)); await wait(page, 300);
      const c = await page.evaluate(() => { const s = window.SPEL_CARDS, g = (window.PN && PN.spelGissaCards) || { vem: [], aldrig: [], hellre: [], soft: { vem: [] } };
        return { vem: s.vem.length, aldrig: s.aldrig.length, hellre: s.hellre.length, gv: g.vem.length, ga: g.aldrig.length, gh: g.hellre.length, last: s.vem[s.vem.length - 1], glast: g.vem[g.vem.length - 1],
          soft: (g.soft.vem || []).every((i) => (s.hot.vem || []).includes(i)), nsoft: (g.soft.vem || []).length }; });
      ok("new cards: 30+ per deck, added at the END of SPEL_CARDS.vem / aldrig / hellre (old indexes stay)", c.gv >= 30 && c.ga >= 30 && c.gh >= 30 && c.vem === 145 + c.gv && c.aldrig === 165 + c.ga && c.hellre === 120 + c.gh && c.last === c.glast, c);
      ok("T02-03: the 12 Vem prompts that single out one person are opt-in (SPEL_CARDS.hot.vem)", c.soft && c.nsoft === 12, c);
      await until(page, () => !!document.querySelector("#sp.sp-p-lobby .sp-foot .sp-main:not([disabled])")); await wait(page, 300);
      await click(page, "#sp.sp-p-lobby .sp-foot .sp-main"); await until(page, () => true, null, 100); await wait(page, 1500);
      const st = calls(S, "spel_act").filter((x) => x[1].p_act === "start")[0];
      const want = await page.evaluate(() => { const s = window.SPEL_CARDS, no = new Set([].concat(s.drink.vem || [], s.hot.vem || [])); let n = 0; for (let i = 0; i < s.vem.length; i++) if (!no.has(i)) n++; return n; });
      ok("vem start: np = the deck with the new cards, without drink and opt-in prompts", !!st && st[1].p_data.np === want && c.vem > 145 && c.nsoft === 12, { np: st && st[1].p_data.np, want });
      await ctx.close();
    }
    /* 2. hellre: answer in secret, then guess the gang; the guess goes BEFORE the answer */
    {
      const S = { view: () => sview() };
      const { ctx, page } = await open(browser, S);
      await roomIn(page, "hellre"); await until(page, () => !!document.querySelector("#sp.sp-p-vote .sp-opt-a")); await wait(page, 300);
      ok("hellre vote: step line 'Svara i hemlighet. Sen gissar du gänget.'", /Sen gissar du gänget/.test(await txt(page, ".sp-body")), await txt(page, ".sp-body"));
      await shot(page, "1-hellre-answer");
      await click(page, ".sp-two .sp-opt-a"); await wait(page, 400);
      ok("hellre: a tap on A shows the guess step ('Vad väljer de flesta?') and sends nothing yet", await vis(page, ".gg-guess") && /Vad väljer de flesta/.test(await txt(page, ".gg-guess")) && calls(S, "spel_act").length === 0,
        { calls: S.calls.map((c) => c[0] + ":" + (c[1].p_act || "")) });
      await shot(page, "2-hellre-guess");
      await click(page, '.gg-guess .gg-g[data-g="b"]'); await waitFor(() => voted(S, "a"));
      const iG = S.calls.findIndex((c) => c[0] === "gissa_guess" && c[1].p_val === "b"), iV = S.calls.findIndex((c) => c[0] === "spel_act" && c[1].p_act === "vote" && c[1].p_val === "a");
      ok("hellre: guess 'b' (gissa_guess) is sent BEFORE the answer 'a' (spel_act vote)", iG >= 0 && iV > iG, S.calls.map((c) => c[0] + ":" + (c[1].p_val || c[1].p_act || "")));
      S.view = () => sview({ v: 3, players: [P("me", "Anton", { done: true }), P("l", "Lisa"), P("o", "Oskar")] }, { mine: "a" });
      await page.evaluate(() => window.SPEL_UI && window.SPEL_UI._state && (window.SPEL_UI._state().v = 0)); await wait(page, 3200);
      const t = await txt(page, ".gg-done");
      ok("hellre done: 'Ditt svar' + 'Din gissning' + a Change button", /Ditt svar/.test(t) && /Din gissning/.test(t) && await vis(page, ".gg-change"), t);
      await shot(page, "3-hellre-done");
      await ctx.close();
    }
    /* 3. aldrig: clear buttons (T03-07), Passa, the count guess 0..n; skip the guess = the answer only */
    {
      const S = { view: () => sview({ game: "aldrig", pub: { prompt: 2, pen: "utm", t0: new Date().toISOString() }, players: [P("me", "Anton"), P("l", "Lisa"), P("o", "Oskar"), P("n", "Nisse")] }) };
      const { ctx, page } = await open(browser, S);
      await roomIn(page, "aldrig"); await until(page, () => !!document.querySelector("#sp.sp-p-vote .sp-y")); await wait(page, 300);
      const t = await txt(page, ".sp-body");
      ok("T03-07 aldrig: 'Har du gjort det?' + 'Det har jag gjort' / 'Aldrig gjort' + Passa", /Har du gjort det\?/.test(t) && /Det har jag gjort/.test(t) && /Aldrig gjort/.test(t) && await vis(page, ".sp-pass"), t.slice(0, 300));
      await click(page, ".sp-yn .sp-y"); await wait(page, 400);
      ok("aldrig guess: 'Hur många av er 4 har gjort det?' with 0..4", /Hur många av er 4 har gjort det/.test(await txt(page, ".gg-guess")) && (await cnt(page, ".gg-seg .gg-g")) === 5, await txt(page, ".gg-guess"));
      await shot(page, "4-aldrig-guess");
      const skip = await vis(page, ".gg-skip");
      await click(page, ".gg-skip"); await waitFor(() => voted(S, "y"));
      ok("aldrig: 'Hoppa över gissningen' sends the answer only", skip && calls(S, "gissa_guess").filter((c) => c[1].p_val != null).length === 0 && calls(S, "spel_act").some((c) => c[1].p_act === "vote" && c[1].p_val === "y"), S.calls.map((c) => c[0]));
      await ctx.close();
    }
    /* 4. vem: vote on the others; guess may name me ("Du") */
    {
      const S = { view: () => sview({ game: "vem", pub: { prompt: 0, pen: "utm", t0: new Date().toISOString() } }) };
      const { ctx, page } = await open(browser, S);
      await roomIn(page, "vem"); await until(page, () => !!document.querySelector("#sp.sp-p-vote .sp-name")); await wait(page, 300);
      ok("guard: vem vote grid = the others (no own name)", (await txt(page, ".sp-names")).indexOf("Anton") < 0, await txt(page, ".sp-names"));
      await click(page, '.sp-names .sp-name'); await wait(page, 400);
      const g = await txt(page, ".gg-guess .sp-names");
      ok("vem guess: 'Vem tror du att gänget väljer?' with every player, me = 'Du'", /Vem tror du att gänget väljer/.test(await txt(page, ".gg-guess")) && /Du/.test(g) && /Lisa/.test(g) && /Oskar/.test(g), g);
      await shot(page, "5-vem-guess");
      await click(page, '.gg-guess .gg-g[data-g="me"]'); await waitFor(() => voted(S, "l"));
      ok("vem: guess 'me' then the vote on Lisa", calls(S, "gissa_guess").some((c) => c[1].p_val === "me") && calls(S, "spel_act").some((c) => c[1].p_act === "vote" && c[1].p_val === "l"), S.calls.map((c) => c[0] + ":" + (c[1].p_val || "")));
      await ctx.close();
    }
    /* 5. old server (no gissa_guess): the answer still goes; the next answer needs one tap */
    {
      const S = { old: true, view: () => sview() };
      const { ctx, page } = await open(browser, S);
      await roomIn(page, "hellre"); await until(page, () => !!document.querySelector("#sp.sp-p-vote .sp-opt-a")); await wait(page, 300);
      await click(page, ".sp-two .sp-opt-b"); await until(page, () => !!document.querySelector(".gg-guess")); await click(page, '.gg-guess .gg-g[data-g="a"]'); await waitFor(() => voted(S, "b"));
      ok("guard: old server (gissa_guess 404): the answer is still sent", calls(S, "spel_act").some((c) => c[1].p_act === "vote" && c[1].p_val === "b"), S.calls.map((c) => c[0]));
      S.view = () => sview({ v: 5, round: 2 }); await page.evaluate(() => (window.SPEL_UI._state().v = 0)); await wait(page, 3200);
      await click(page, ".sp-two .sp-opt-a"); await waitFor(() => voted(S, "a"));
      ok("guard: old server: after the 404 an answer is ONE tap (no guess step)", !(await vis(page, ".gg-guess")) && calls(S, "spel_act").some((c) => c[1].p_act === "vote" && c[1].p_val === "a"), S.calls.map((c) => c[0] + ":" + (c[1].p_val || "")));
      await ctx.close();
    }
    /* 6. hellre result: the answers (timeline), the host's step, then who guessed right + points; no penalty words */
    {
      const S = { rv: 0 };
      const res = { a: [{ k: "me", name: "Anton" }, { k: "l", name: "Lisa" }], b: [{ k: "o", name: "Oskar" }], pass: 0,
        gs: { v: 1, truth: "a", ng: 3, np: 3, right: [{ k: "o", name: "Oskar", p: 2 }, { k: "me", name: "Anton", p: 1 }], wrong: [{ k: "l", name: "Lisa" }],
          g: [{ k: "me", name: "Anton", g: "a", ok: true }, { k: "l", name: "Lisa", g: "b", ok: false }, { k: "o", name: "Oskar", g: "a", ok: true }], story_k: null, story_name: null } };
      S.view = result("hellre", res)(S);
      const { ctx, page } = await open(browser, S);
      await roomIn(page, "hellre"); await until(page, () => !!document.querySelector("#sp.sp-p-result .gg-a")); await wait(page, 4200);
      const t = await txt(page, "#sp");
      ok("hellre result: reveal of the answers ('Flest valde', 2 of 3, who picked A/B), no penalty or shame words", /Flest valde/.test(t) && /2 av 3/.test(t) && /Så svarade ni/.test(t) && !NOPEN.test(t), t.slice(0, 400));
      ok("hellre result step 0: the host has 'Vem gissade rätt?', the guess part is not shown yet", await vis(page, ".gg-step") && !(await vis(page, ".gg-b")), await txt(page, ".sp-foot"));
      await shot(page, "6-hellre-reveal");
      await click(page, ".gg-step"); await wait(page, 600);
      ok("host step: gissa_step(room, 1)", calls(S, "gissa_step").some((c) => c[1].p_step === 1 && c[1].p_room === R1), S.calls.map((c) => c[0]));
      await until(page, () => !!document.querySelector(".gg-b .gs-chips")); await wait(page, 3600);
      const t2 = await txt(page, "#sp");
      ok("step 1 on this phone: '2 av 3 gissade rätt', 'Rätt svar', points chips (+2 Oskar), my line 'Du gissade rätt! +1'",
        /2 av 3 gissade rätt/.test(t2) && /Rätt svar/.test(t2) && /\+2/.test(await txt(page, ".gg-b .gs-chips")) && /Du gissade rätt! \+1/.test(await txt(page, ".gg-you")), t2.slice(0, 500));
      ok("step 1: the score list is points ('Ställning'), not 'Kvällens skamlista'; then NÄSTA RUNDA", /Ställning/.test(await txt(page, ".sp-board h3")) && !NOPEN.test(t2) && /NÄSTA RUNDA/.test(await txt(page, ".sp-foot")), await txt(page, ".sp-board h3"));
      await shot(page, "7-hellre-guessers");
      await ctx.close();
    }
    /* 7. a guest at step 0 waits for the host (same show on every phone); a guest at step 1 sees the same guess part */
    {
      const S = { rv: 0 };
      const res = { a: [{ k: "me", name: "Anton" }], b: [{ k: "o", name: "Oskar" }, { k: "l", name: "Lisa" }], gs: { v: 1, truth: "b", ng: 2, np: 3, right: [{ k: "o", name: "Oskar", p: 1 }], wrong: [{ k: "me", name: "Anton" }], g: [] } };
      S.view = result("hellre", res, { view: { host_k: "l", creator_k: "l" } })(S);
      const { ctx, page } = await open(browser, S);
      await roomIn(page, "hellre"); await until(page, () => !!document.querySelector("#sp.sp-p-result .gg-a")); await wait(page, 1500);
      ok("guest step 0: the answers are shown, no step button, a waiting card for the host", await vis(page, ".gg-a") && !(await vis(page, ".gg-step")) && /Lisa/.test(await txt(page, ".sp-foot")), await txt(page, ".sp-foot"));
      S.rv = 1; await page.evaluate(() => (window.SPEL_UI._state().v = 0)); await wait(page, 3200);
      await until(page, () => !!document.querySelector(".gg-b")); await wait(page, 2500);
      ok("guest step 1 (from the poll): the guess part + 'Fel gissning den här gången.'", await vis(page, ".gg-b") && /Fel gissning/.test(await txt(page, ".gg-you")), await txt(page, ".sp-body"));
      await ctx.close();
    }
    /* 8. aldrig result: count reveal, story offer (pass is OK), no penalty */
    {
      const S = { rv: 1 };
      const res = { yes: [{ k: "me", name: "Anton" }, { k: "l", name: "Lisa" }], no: [{ k: "o", name: "Oskar" }], pass: 1,
        gs: { v: 1, truth: "2", ng: 3, np: 4, right: [{ k: "l", name: "Lisa", p: 1 }], wrong: [{ k: "me", name: "Anton" }, { k: "o", name: "Oskar" }], g: [], story_k: "l", story_name: "Lisa" } };
      S.view = result("aldrig", res, { prompt: 2, me: { mine: "y" } })(S);
      const { ctx, page } = await open(browser, S, { reduce: true });
      await roomIn(page, "aldrig"); await until(page, () => !!document.querySelector("#sp.sp-p-result .gg-b")); await wait(page, 800);
      const t = await txt(page, "#sp");
      ok("aldrig result: '2 av 3' have done it, the names, '1 passade.', 'Rätt svar: 2'", /2 av 3/.test(t) && /Har gjort det: Anton, Lisa/.test(t) && /1 passade/.test(t) && /Rätt svar: 2/.test(t), t.slice(0, 500));
      ok("T03 'berätta': 'Lisa, vill du berätta? … Pass är helt okej.' and no penalty / sip words", /Lisa, vill du berätta\?/.test(t) && /Pass är helt okej/.test(t) && !NOPEN.test(t), t.slice(0, 500));
      ok("reduced motion: every beat is there at once (no wait)", (await cnt(page, ".gg-a .gs-beat")) >= 4 && (await cnt(page, ".gg-b .gs-beat")) >= 4, await cnt(page, ".gs-beat"));
      await shot(page, "8-aldrig-story");
      await ctx.close();
    }
    /* 9. vem result: "Gänget valde", no penalty, no "mest skyldiga" (T02-02); the last round shows the game titles */
    {
      const S = { rv: 1 };
      const res = { counts: [{ k: "l", name: "Lisa", n: 2 }, { k: "o", name: "Oskar", n: 1 }], n: 3, top: ["l"], pass: 0,
        gs: { v: 1, truth: ["l"], ng: 3, np: 3, right: [{ k: "me", name: "Anton", p: 1 }], wrong: [{ k: "l", name: "Lisa" }, { k: "o", name: "Oskar" }], g: [] } };
      const gstat = [{ k: "me", name: "Anton", r: 5, g: 8, odd: 0, maj: 0, n: 8 }, { k: "l", name: "Lisa", r: 2, g: 8, odd: 0, maj: 0, n: 8 }, { k: "o", name: "Oskar", r: 3, g: 8, odd: 0, maj: 0, n: 8 }];
      S.view = result("vem", res, { prompt: 0, round: 8, goal: 8, gstat, me: { mine: "l" } })(S);
      const { ctx, page } = await open(browser, S, { reduce: true });
      await roomIn(page, "vem"); await until(page, () => !!document.querySelector("#sp.sp-p-result .gg-b")); await wait(page, 800);
      const t = await txt(page, "#sp");
      ok("vem result: 'Gänget valde' Lisa + 'Ingen tar straff', no 'tar straffet' / 'mest skyldiga'", /Gänget valde/.test(t) && /Ingen tar straff/.test(t) && !/tar straffet|Straffet|mest skyldiga|skamlista/i.test(t), t.slice(0, 400));
      ok("last round: 'Kvällens titlar' with 'Tankeläsaren' = Anton (5 rätt), and SE SLUTRESULTATET", /Kvällens titlar/.test(t) && /Tankeläsaren/.test(await txt(page, ".gg-titles")) && /Anton/.test(await txt(page, ".gg-titles")) && /SLUTRESULTATET/.test(await txt(page, ".sp-foot")), await txt(page, ".gg-titles"));
      ok("API for the end screen hook: endCard(d) + scored(d)", await page.evaluate(() => { const m = window.PN.spelGames.vem; const a = m && m({}); return !!(a && a.endCard && a.scored); }), "");
      await shot(page, "9-vem-titles");
      await ctx.close();
    }
    /* 10. after a reload in the answer phase: my guess comes back from the server (gissa_guess with no value) */
    {
      const S = { myGuess: "b", view: () => sview({ v: 7, players: [P("me", "Anton", { done: true }), P("l", "Lisa"), P("o", "Oskar")] }, { mine: "a" }) };
      const { ctx, page } = await open(browser, S);
      await page.addInitScript(() => { try { sessionStorage.removeItem("olnu.gissa"); } catch (e) {} });
      await roomIn(page, "hellre"); await until(page, () => !!document.querySelector(".gg-myguess")); await wait(page, 1500);
      ok("reload: 'Din gissning' = the server's guess (B side)", calls(S, "gissa_guess").some((c) => c[1].p_val == null) && /Din gissning: (?!Ingen)/.test(await txt(page, ".gg-myguess")), await txt(page, ".gg-done"));
      await ctx.close();
    }
  } catch (e) { ok("no crash", false, String(e && e.stack || e)); }
  await browser.close();
  console.log("\nSUMMARY bgissa-pw [" + ENG + "]: " + pass + " PASS, " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})();
