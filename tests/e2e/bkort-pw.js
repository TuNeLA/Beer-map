// lane bkort (games Wave B, I-164; ops plan/games/t2 T01, T19-12, T20-06): Skämskort. Checks against mocked rooms (spel_* and
// the 0560 RPCs olnu_kort_act / olnu_kort_info). Each check FAILS on the old code (big-update 6f072758: all answers at once, no
// step / react / write, no authors, "Välj 1 kort" for the judge, a capital letter mid-sentence).
// Screenshots (428x926) → $TEST_OUT/bkort/.  Usage: node bkort-pw.js <port> [chromium|webkit]
const { ctxFor, boot, wait, GID } = require("./ds-helpers.js");
const pw = require("playwright");
const ENG = ({ wk: "webkit" })[process.argv[3]] || process.argv[3] || "chromium";
const OUT = require("./env.js").OUT + "bkort/";
require("fs").mkdirSync(OUT, { recursive: true });
const J = (r, b, st) => r.fulfill({ status: st || 200, contentType: "application/json", body: JSON.stringify(b) });
let pass = 0, fail = 0;
const ok = (n, c, i) => { console.log((c ? "PASS " : "FAIL ") + "[" + ENG + "] " + n, c ? "" : (i === undefined ? "" : JSON.stringify(i).slice(0, 400))); c ? pass++ : fail++; };
const G = { id: GID, name: "Ludvika Lager" };
const R1 = "5e1a0000-0000-4000-8000-0000000560b0";
const VP = { width: 428, height: 926 };
const P = (k, name, o = {}) => Object.assign({ k, name, score: 0, is_me: k === "me", done: false, judge: false, on: true }, o);
function sview(o = {}, me = {}) {   // olnu_spel_view (0554 / 0557 keys)
  return Object.assign({ v: 1, now: new Date().toISOString(), id: R1, group_id: GID, game: "kort", phase: "lobby", round: 0, goal: 5, game_no: 1, pub: {}, closed: false,
    creator_k: "me", judge_on: true, v554: 1, v557: 1, deck: null, host_k: "me", host_away: false, min: 3, max: 10, reqs: [], watch: [],
    me: Object.assign({ k: "me", name: "Anton", score: 0, status: "in", seat: "play", hand: [], judge: false, mine: null, can_force: false }, me),
    players: [P("me", "Anton"), P("l", "Lisa"), P("o", "Oskar"), P("n", "Nisse")] }, o);
}
const ANS = [{ i: 0, cards: [2] }, { i: 1, cards: [130] }, { i: 2, cards: [10001] }];
const judgeV = (pub = {}, me = {}, o = {}) => sview(Object.assign({ v: 5, phase: "judge", round: 1, pub: Object.assign({ round: 1, black: 1, pick: 1, judge_k: "me", judge_name: "Anton",
  t0: new Date(Date.now() - 30000).toISOString(), t1: new Date(Date.now() - 1000).toISOString(), answers: ANS }, pub) }, o), Object.assign({ judge: true, can_force: true }, me));
const INFO = (o = {}) => Object.assign({ v: 5, game_no: 1, round: 1, phase: "judge", k560: 1, max: 3, mine_n: 0, authors: null, best: null,
  cards: [{ id: 10001, kind: "w", t: "Oskars dansmoves på Mallis", mine: false, gone: false, by: null }, { id: 10002, kind: "w", t: "Lisas karaokelåt", mine: false, gone: false, by: null }] }, o);
const CTX = [];
// one block = one screen; a crash in a block is a FAIL of that block and the next block still runs (old-code proof per rule)
async function step(name, fn) {
  try { await fn(); } catch (e) { ok(name + ": no crash", false, String(e && e.message || e)); }
  while (CTX.length) await CTX.pop().close().catch(() => {});
}
async function open(browser, S, o = {}) {
  const { ctx, page } = await ctxFor(browser, VP, Object.assign({ ua: ENG === "webkit" ? "ios" : undefined }, o));
  CTX.push(ctx);
  S.calls = S.calls || [];
  await page.route(/rest\/v1\/rpc\/(spel_group|spel_open|spel_state|spel_act|olnu_kort_act|olnu_kort_info)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1];
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    S.calls.push([fn, b]);
    if (S[fn]) { const x = S[fn](b); return x && x.__err ? J(r, x.__err, x.__st || 400) : J(r, x); }
    switch (fn) {
      case "spel_group": return J(r, { room: null });
      case "spel_open": return J(r, sview());
      case "spel_state": { const v = S.view ? S.view() : sview(); return J(r, b.p_v && b.p_v >= v.v ? { same: true, v: b.p_v } : v); }
      case "spel_act": return J(r, S.view ? S.view() : sview());
      case "olnu_kort_info": return J(r, INFO());
      case "olnu_kort_act": return J(r, { view: S.view ? S.view() : sview() });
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
const roomIn = (page) => page.evaluate(([g, id]) => window.SPEL.play(g, { room: id, game: "kort" }), [G, R1]);
const acts = (S, fn, a) => S.calls.filter((c) => c[0] === fn && (!a || c[1].p_act === a));
const card = (page, deck, i) => page.evaluate(([d, x]) => String(window.SPEL_CARDS[d][x]), [deck, i]);

(async () => {
  const browser = await pw[ENG].launch(ENG === "chromium" && require("./env.js").CHROME ? { executablePath: require("./env.js").CHROME } : {});
  try {
    /* 1. T01-01 judge: "Läs upp" = ONE answer at a time; the judge's phone sends step 1 at once, "Nästa svar" = step 2 */
    await step("block 1", async () => {
      const S = { rv: null };
      S.view = () => judgeV(S.rv == null ? {} : { rv: S.rv });
      S.olnu_kort_act = (b) => { if (b.p_act === "step") S.rv = Math.max(S.rv || 1, +b.p_val); return { view: S.view() }; };
      const { ctx, page } = await open(browser, S);
      await roomIn(page); await until(page, () => !!document.querySelector("#sp.sp-p-judge .bk-cur"));
      await until(page, () => document.querySelectorAll("#sp .bk-cur").length === 1 && /1 av 3/.test((document.querySelector("#sp .bk-step") || {}).textContent || ""));
      ok("T01-01 judge: the phone sends step 1 at once (olnu_kort_act 'step' '1')", acts(S, "olnu_kort_act", "step").some((c) => c[1].p_val === "1"), S.calls.map((c) => c[0] + ":" + (c[1].p_act || "")));
      ok("T01-01 judge: ONE answer shows ('Läs upp svar 1 av 3'), not the list of all", (await cnt(page, "#sp .bk-cur")) === 1 && (await cnt(page, "#sp .sp-ans")) === 0 && /Läs upp svar 1 av 3/.test(await txt(page, "#sp .bk-step")), await txt(page, "#sp .sp-body"));
      ok("read: the card in focus is the whole sentence (no 2nd copy of the black card)", (await cnt(page, "#sp .sp-black")) === 0);
      await shot(page, "1-judge-read");
      await page.evaluate(() => document.querySelector("#sp .bk-next").click());
      await until(page, () => /2 av 3/.test((document.querySelector("#sp .bk-step") || {}).textContent || ""));
      ok("T01-01 judge: 'Nästa svar' = step 2 on every phone; answer 1 moves to 'Upplästa'", acts(S, "olnu_kort_act", "step").some((c) => c[1].p_val === "2") && (await cnt(page, "#sp .bk-read .sp-fill-card")) === 1, await txt(page, "#sp .bk-step"));
      ok("judge: 'Visa alla' skips to the pick (fast groups)", await vis(page, "#sp .bk-all"));
      S.rv = 4; await page.evaluate(() => document.querySelector("#sp .bk-all").click());
      await until(page, () => document.querySelectorAll("#sp .sp-answers[role=radiogroup] .sp-ans").length === 3);
      const crown = await txt(page, "#sp .sp-foot .sp-main");
      ok("T19-14 pick: 3 answers to choose + 'Kora vinnaren' (sentence case)", (await cnt(page, "#sp .sp-ans")) === 3 && /^Kora vinnaren$/.test(crown), crown);
      await page.evaluate(() => document.querySelectorAll("#sp .sp-ans")[1].click()); await wait(page, 200);
      await page.evaluate(() => document.querySelector("#sp .sp-foot .sp-main").click()); await wait(page, 400);
      ok("pick: the crown = spel_act 'best' with the answer index", acts(S, "spel_act", "best").some((c) => c[1].p_val === "1"), acts(S, "spel_act").map((c) => c[1]));
      await ctx.close();
    });
    /* 2. a player while the judge reads: the same card, reactions (counts only), never on your own answer */
    await step("block 2", async () => {
      const S = {};
      S.view = () => judgeV({ rv: 2, judge_k: "o", judge_name: "Oskar", re: { 0: { laugh: 2 } } }, { judge: false, can_force: false, mine: [130] });
      const { ctx, page } = await open(browser, S);
      await roomIn(page); await until(page, () => !!document.querySelector("#sp.sp-p-judge .bk-cur"));
      const head = await txt(page, "#sp .bk-step"), cur = await txt(page, "#sp .bk-cur"), w130 = await card(page, "white", 130);
      ok("T01-01 player: 'Oskar läser upp svar 2 av 3' + the same current card as the judge", /Oskar läser upp svar 2 av 3/.test(head) && cur.toLowerCase().includes(w130.toLowerCase().slice(0, 10)), { head, cur });
      ok("player: no step buttons (only the judge steps)", !(await vis(page, "#sp .bk-next")) && /läser upp/.test(await txt(page, "#sp .sp-foot")));
      const dis = await page.evaluate(() => [...document.querySelectorAll("#sp .bk-cur ~ .bk-react .gs-rb")].map((b) => b.disabled));
      ok("react: my own answer has no reaction buttons to tap (disabled)", dis.length === 4 && dis.every(Boolean), dis);
      const old = await txt(page, "#sp .bk-read .bk-re");
      ok("react: counts on the answers read so far (2 Haha on answer 1)", /2/.test(old), old);
      await shot(page, "2-player-read");
      await ctx.close();
      const S2 = { re: {} }; S2.view = () => judgeV({ rv: 1, judge_k: "o", judge_name: "Oskar", re: S2.re }, { judge: false, can_force: false, mine: [130] });
      S2.olnu_kort_act = (b) => { if (b.p_act === "react") S2.re = { 0: { laugh: 1 } }; return { view: Object.assign(S2.view(), { v: 6 }) }; };
      const o2 = await open(browser, S2);
      await roomIn(o2.page); await until(o2.page, () => !!document.querySelector("#sp .bk-cur ~ .bk-react .gs-rb"));
      await o2.page.evaluate(() => document.querySelector("#sp .bk-react .gs-rb[data-k=laugh]").click()); await wait(o2.page, 500);
      const rc = acts(S2, "olnu_kort_act", "react")[0];
      ok("react: a tap = olnu_kort_act 'react' (kind + answer index), the count shows at once", !!rc && rc[1].p_val === "laugh" && rc[1].p_data && rc[1].p_data.i === 0
        && /1/.test(await txt(o2.page, "#sp .bk-react .gs-rb[data-k=laugh]")), rc && rc[1]);
      await o2.ctx.close();
    });
    /* 3. an old judge phone (no 0560 step): a player waits a moment, then sees the old list */
    await step("block 3", async () => {
      const S = {};
      S.view = () => judgeV({ judge_k: "o", judge_name: "Oskar", t1: new Date(Date.now() - 300).toISOString() }, { judge: false, can_force: false });
      const { ctx, page } = await open(browser, S);
      await roomIn(page); await until(page, () => !!document.querySelector("#sp.sp-p-judge"));
      ok("no step yet: 'Oskar gör sig redo att läsa upp…' (no answer shown)", /gör sig redo/.test(await txt(page, "#sp .sp-body")) && (await cnt(page, "#sp .sp-fill-card")) === 0, await txt(page, "#sp .sp-body"));
      await ctx.close();
      const S2 = {}; S2.view = () => judgeV({ judge_k: "o", judge_name: "Oskar", t1: new Date(Date.now() - 9000).toISOString() }, { judge: false, can_force: false });
      const o2 = await open(browser, S2);
      await roomIn(o2.page); await until(o2.page, () => document.querySelectorAll("#sp .sp-ans").length === 3);
      ok("old judge phone (no step after 4 s): the old list of all answers", (await cnt(o2.page, "#sp .sp-ans")) === 3);
      await o2.ctx.close();
      const S3 = { rv: null }; S3.view = () => judgeV({});
      S3.olnu_kort_act = () => ({ __err: { code: "PGRST202", message: "Could not find the function public.olnu_kort_act" }, __st: 404 });
      const o3 = await open(browser, S3);
      await roomIn(o3.page); await until(o3.page, () => document.querySelectorAll("#sp .sp-ans").length === 3);
      ok("old server (no 0560): the judge gets the old list and can crown", (await cnt(o3.page, "#sp .sp-answers[role=radiogroup] .sp-ans")) === 3);
      await o3.ctx.close();
    });
    /* 4. result: the winner pops on every phone, then "Vem skrev vad?" with the writers (after the crown only) */
    await step("block 4", async () => {
      const S = {};
      const pub = { round: 1, black: 1, pick: 1, judge_k: "o", judge_name: "Oskar", answers: ANS, win: { i: 2, k: "l", name: "Lisa", cards: [10001], score: 2 }, re: { 2: { laugh: 3, wow: 1 } },
        board: [P("me", "Anton", { score: 1 }), P("l", "Lisa", { score: 2 }), P("o", "Oskar"), P("n", "Nisse")] };
      S.view = () => sview({ v: 7, phase: "result", round: 1, pub }, { mine: [130] });
      S.olnu_kort_info = () => INFO({ phase: "result", authors: [{ i: 0, k: "n", name: "Nisse" }, { i: 1, k: "me", name: "Anton", me: true }, { i: 2, k: "l", name: "Lisa" }],
        cards: [{ id: 10001, kind: "w", t: "Oskars dansmoves på Mallis", mine: false, gone: false, by: "Oskar" }] });
      const { ctx, page } = await open(browser, S);
      await roomIn(page); await until(page, () => !!document.querySelector("#sp .bk-authors"));
      await wait(page, 1500);
      const au = await txt(page, "#sp .bk-au-n");
      ok("T01-01 'Vem skrev vad?': every other answer with its writer (Nisse skrev · Du skrev)", /Vem skrev vad/.test(await txt(page, "#sp .bk-who")) && /Nisse skrev/.test(au) && /Du skrev/.test(au), au);
      ok("result: the shell reveal names the winner (focus beat)", /Lisa/.test(await txt(page, "#sp .bk-rv .gs-focus")), await txt(page, "#sp .bk-rv"));
      const by = await txt(page, "#sp .sp-win");
      ok("Skriv egna kort: a gang card shows its text + 'Gängkort' + 'Kortet skrevs av Oskar' after the crown", /dansmoves/.test(by) && /Gängkort/.test(by) && /skrevs av Oskar/.test(by), by);
      ok("info: olnu_kort_info is asked in the result phase", acts(S, "olnu_kort_info").length >= 1);
      await shot(page, "3-result-authors");
      await ctx.close();
    });
    /* 5. pick: the judge waits with a job (write a card); the sheet checks the text, writes, lists and reports cards */
    await step("block 5", async () => {
      const S = { n: 0 };
      S.view = () => sview({ v: 3, phase: "pick", round: 1, pub: { round: 1, black: 1, pick: 1, judge_k: "me", judge_name: "Anton", t0: new Date().toISOString() } }, { judge: true });
      S.olnu_kort_act = (b) => (b.p_act === "write" && S.n++ > 0 ? { __err: { code: "P0001", message: "too_many" } } : { view: S.view() });
      const { ctx, page } = await open(browser, S);
      await roomIn(page); await until(page, () => !!document.querySelector("#sp.sp-p-pick .bk-write"));
      ok("T01-07 judge waits with a job: 'Skriv ett eget kort medan du väntar'", /medan du väntar/.test(await txt(page, "#sp .bk-write")));
      const blk = await txt(page, "#sp .sp-black small");
      ok("T20-06 judge: the black card says 'Du är domare', not 'Välj 1 kort'", !/Välj 1 kort/.test(blk) && /domare/i.test(blk), blk);
      await page.evaluate(() => document.querySelector("#sp .bk-write").click());
      await until(page, () => !!document.querySelector(".bk-sheet textarea"));
      await page.fill(".bk-sheet textarea", "Drick en till"); await wait(page, 200);
      const m1 = await txt(page, ".bk-sheet .bk-msg"), d1 = await page.evaluate(() => document.querySelector(".bk-sheet .bk-go").disabled);
      ok("moderation: a drink push is stopped in the app ('Inget som säger åt någon att dricka', button off)", /dricka/.test(m1) && d1, m1);
      await page.fill(".bk-sheet textarea", "Ring mig 070-123 45 67"); await wait(page, 200);
      ok("moderation: a phone number is stopped", /telefonnummer/.test(await txt(page, ".bk-sheet .bk-msg")));
      await page.fill(".bk-sheet textarea", "Oskars dansmoves på Mallis"); await wait(page, 200);
      await shot(page, "4-write-sheet");
      await page.evaluate(() => document.querySelector(".bk-sheet .bk-go").click()); await wait(page, 600);
      const wc = acts(S, "olnu_kort_act", "write")[0];
      ok("write = olnu_kort_act 'write' {kind: 'w', t}", !!wc && wc[1].p_data.kind === "w" && wc[1].p_data.t === "Oskars dansmoves på Mallis", wc && wc[1]);
      await page.evaluate(() => document.querySelector('.bk-sheet .sp-seg [data-k="b"]').click());
      await page.fill(".bk-sheet textarea", "Det Lisa aldrig erkänner: ___."); await wait(page, 200);
      await page.evaluate(() => document.querySelector(".bk-sheet .bk-go").click()); await wait(page, 600);
      ok("a server 'too_many' shows 'Du har redan 3 kort i leken.'", /redan 3 kort/.test(await txt(page, ".bk-sheet .bk-msg")), await txt(page, ".bk-sheet .bk-msg"));
      await until(page, () => document.querySelectorAll(".bk-sheet .bk-rep").length >= 2);
      await page.evaluate(() => document.querySelectorAll(".bk-sheet .bk-rep")[1].click()); await wait(page, 500);
      const rp = acts(S, "olnu_kort_act", "report")[0];
      ok("report: 'Anmäl' on a gang card = olnu_kort_act 'report' with the card id", !!rp && rp[1].p_val === "10002", rp && rp[1]);
      await ctx.close();
    });
    /* 6. the hand: a gang card reads its text from olnu_kort_info; a reported card leaves the hand; T01-02 lower case mid-sentence */
    await step("block 6", async () => {
      const S = {};
      S.view = () => sview({ v: 3, phase: "pick", round: 1, pub: { round: 1, black: 1, pick: 1, judge_k: "o", judge_name: "Oskar", t0: new Date().toISOString() } }, { hand: [130, 2, 3, 10001, 10002, 4, 5] });
      S.olnu_kort_info = () => INFO({ phase: "pick", cards: [{ id: 10001, kind: "w", t: "Oskars dansmoves på Mallis", mine: false, gone: false }, { id: 10002, kind: "w", t: "Borta", mine: false, gone: true }] });
      const { ctx, page } = await open(browser, S);
      await roomIn(page); await until(page, () => /dansmoves/.test((document.querySelector("#sp .sp-hand") || {}).textContent || ""));
      const hand = await page.evaluate(() => [...document.querySelectorAll("#sp .sp-hand .sp-white")].map((b) => b.textContent));
      ok("hand: the gang card shows its text + 'Gängkort'; the reported card is gone (6 cards)", hand.length === 6 && hand.some((t) => /dansmoves/.test(t) && /Gängkort/.test(t)) && !hand.some((t) => /Borta/.test(t)), hand);
      await page.evaluate(() => document.querySelector("#sp .sp-hand .sp-white").click()); await wait(page, 300);
      const prev = await txt(page, "#sp .sp-fill-card.preview .sp-fill"), w130 = await card(page, "white", 130);
      ok("T01-02 the preview: the card starts in lower case inside the sentence", prev.length > 3 && prev.charAt(0) === w130.charAt(0).toLowerCase() && prev.charAt(0) !== prev.charAt(0).toUpperCase(), { prev, w130 });
      await shot(page, "5-hand-gangcard");
      await ctx.close();
    });
    /* 7. the end: "Kvällens bästa svar" (crowned answers, most reactions first) */
    await step("block 7", async () => {
      const S = {};
      const board = [P("me", "Anton", { score: 3 }), P("l", "Lisa", { score: 5 }), P("o", "Oskar", { score: 2 })];
      S.view = () => sview({ v: 9, phase: "end", round: 9, game_no: 2, players: board, pub: { board, aborted: false, black: 1, win: { i: 0, k: "l", name: "Lisa", cards: [2], score: 5 } } });
      S.olnu_kort_info = () => INFO({ phase: "end", game_no: 2, round: 9, best: [{ b: 1, c: [130], re: 4, r: 3, name: "Oskar" }, { b: 3, c: [2], re: 1, r: 9, name: "Lisa" }] });
      const { ctx, page } = await open(browser, S);
      await roomIn(page); await until(page, () => !!document.querySelector("#sp .bk-best"));
      const t = await txt(page, "#sp .bk-end");
      ok("T01-11 end: 'Kvällens bästa svar' lists the crowned answers with names and reactions", /Kvällens bästa svar/.test(t) && /Oskar · 4 reaktioner/.test(t) && /Lisa/.test(t), t);
      await shot(page, "6-end-best");
      await ctx.close();
    });
  } catch (e) { ok("no crash", false, String(e && e.stack || e)); }
  await browser.close();
  console.log("\nSUMMARY bkort-pw [" + ENG + "]: " + pass + " PASS, " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})();
