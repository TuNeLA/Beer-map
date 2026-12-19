// lane bflock (I-164 Wave B, 19 Dec 2026; ops plan/games/t2 T09 Flocken, T08 + T17 §4.1 Bluffen). Each check FAILS on the old code
// (big-update 6f072758) and PASSES on the new. The server side (0564) is tested in supabase/tests/flock-0564.test.sql.
// Mocked Supabase (party_* answers in the 0564 shape). Usage: node bflock-pw.js <port> [chromium|wk]   env SHOTS=<dir>: pictures 428x926.
const pw = require("playwright");
const H = require("./ds-helpers.js");
const { wait, GID } = H;
const ENG = ({ wk: "webkit", webkit: "webkit" })[process.argv[3]] || "chromium", SHOTS = process.env.SHOTS || "";
let fails = 0, passes = 0;
const ok = (m, c, x) => { if (c) passes++; else fails++; console.log((c ? "PASS " : "FAIL ") + "[" + ENG + "] " + m, c || x === undefined ? "" : JSON.stringify(x).slice(0, 500)); };
const J = (r, b, st) => r.fulfill({ status: st || 200, contentType: "application/json", body: JSON.stringify(b) });
const shot = async (page, n) => { if (!SHOTS) return; require("fs").mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: SHOTS + "/" + ENG + "-" + n + ".png" }); };
const RID = "9a170000-0000-4000-8000-0000000005b4";
const PP = (k, name, o = {}) => Object.assign({ k, name, is_host: false, status: "in", in_game: true, score: 0, wins: 0, is_me: false, done: false, need: false, on: true }, o);
const PLAYERS = () => [PP("a", "Anton", { is_host: true }), PP("l", "Lisa"), PP("o", "Oskar"), PP("n", "Nisse")];
function pv(o = {}, meK = "a") {
  const players = o.players || PLAYERS();
  players.forEach((p) => { p.is_me = p.k === meK; });
  const mp = players.find((p) => p.k === meK);
  const me = Object.assign({ k: meK, name: mp.name, is_host: mp.is_host, status: "in", in_game: true, score: mp.score, wins: 0, can_host: mp.is_host }, o.me || {});
  return Object.assign({ v: 1, now: new Date().toISOString(), id: RID, code: "WXYZ", game: "flocken", phase: "write", round: 1, step: 0, game_no: 1, opts: {},
    group_id: GID, closed: false, host_k: "a", host_name: "Anton", host_away: false, pub: {}, priv: {}, reqs: [], max: 16 }, o, { me, players });
}
const spy = () => { window.__toasts = []; const go = () => new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.classList && n.classList.contains("toast")) window.__toasts.push(n.textContent); }))).observe(document.getElementById("toasts"), { childList: true });
  if (document.getElementById("toasts")) go(); else document.addEventListener("DOMContentLoaded", go); };
async function open(browser, S) {
  const { ctx, page } = await H.ctxFor(browser, { width: 428, height: 926 }, { ua: "ios" });
  await ctx.addInitScript(spy);
  S.calls = [];
  await page.route(/rest\/v1\/rpc\/(party_mine|party_group|party_state|party_act|party_create|party_join)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1];
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    S.calls.push([fn, b]);
    if (fn === "party_mine") return J(r, { room: null });   // no "Du är med i partyrum" strip over the pictures
    if (fn === "party_group") return J(r, { room: null });
    const v = typeof S.view === "function" ? S.view(b) : S.view;
    if (fn === "party_state") return J(r, v && v.v === b.p_v ? { same: true, v: v.v, host_away: false } : v);
    return J(r, Object.assign({}, v, { v: 50 + S.calls.length }));
  });
  await H.boot(page);
  await page.evaluate((id) => window.PARTY.open({ room: id }), RID);
  await until(page, () => !!document.querySelector("#pt .pt-main"));
  return { ctx, page };
}
const acts = (S, a) => S.calls.filter((c) => c[0] === "party_act" && (!a || c[1].p_act === a));
const txt = (page) => page.evaluate(() => { const r = document.getElementById("pt"); return r && !r.hidden ? r.innerText.replace(/\s+/g, " ") : ""; });
const tap = (page, sel, re) => page.evaluate(([s, r]) => { const e = [...document.querySelectorAll(s)].find((x) => !x.disabled && new RegExp(r).test(x.textContent)); if (e) e.click(); return e ? e.textContent : null; }, [sel, re]);
const until = (page, fn, arg, ms = 8000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 150 }).then(() => true, () => false);
const ptHas = (page, re, ms) => until(page, (r) => { const p = document.getElementById("pt"); return !!p && !p.hidden && new RegExp(r).test(p.innerText); }, re, ms);

const HERD = { rk: null, prompt: "Ett djur?", rounds: 7, why: "herd", herd: 0, cow_new: false, merges: 0,
  groups: [{ a: "Hund", n: 3, who: [{ k: "a", name: "Anton" }, { k: "l", name: "Lisa" }, { k: "o", name: "Oskar" }] }, { a: "Katt", n: 1, who: [{ k: "n", name: "Nisse" }] }] };
const TIE = { rk: null, prompt: "En siffra?", rounds: 7, why: "tie", herd: null, cow_new: true, cow_k: "n", cow_name: "Nisse", merges: 0,
  groups: [{ a: "7", n: 2, who: [{ k: "a", name: "Anton" }, { k: "l", name: "Lisa" }] }, { a: "8", n: 1, who: [{ k: "o", name: "Oskar" }] }, { a: "Nio", n: 1, who: [{ k: "n", name: "Nisse" }] }] };

(async () => {
  const browser = await pw[ENG].launch();
  try {
    /* F1. T09-04/06/09: the player phone shows the reveal (bars), the reason and every group with names (old: only "Ingen poäng") */
    {
      const S = { view: pv({ phase: "score", pub: TIE }, "l") };
      const { ctx, page } = await open(browser, S);
      ok("T09-06 the staged reveal plays on the PLAYER phone (shell reveal)", await until(page, () => !!document.querySelector("#pt .gs-reveal")), await txt(page));
      ok("T09-09 the reason line: 'Lika stora grupper (2 mot 2)'", await ptHas(page, "Lika stora grupper \\(2 mot 2\\)"), await txt(page));
      ok("T09-04 the player sees the groups with names (Oskar, Nisse) and Kängan", await ptHas(page, "Anton, Lisa") && await ptHas(page, "Kängan"), await txt(page));
      await shot(page, "01-flocken-player-reveal");
      await ctx.close();
    }
    /* F2. T09-05: a soft timer from the server start (pub.t0, opts.ftime) on the player phone; host phone moves on at 0 */
    {
      const S = { view: pv({ phase: "write", opts: { ftime: 30 }, pub: { rk: "ans:1", prompt: "Ett husdjur?", rounds: 7, t0: Date.now() - 5000 } }, "l") };
      const { ctx, page } = await open(browser, S);
      ok("T09-05 the write step shows a timer (about 25 s left)", await until(page, () => { const t = document.querySelector("#pt .gs-timer .gs-tnum"); return !!t && /^2[3-6] s$/.test(t.textContent); }), await txt(page));
      await shot(page, "02-flocken-player-timer");
      await ctx.close();
      const S2 = { view: pv({ phase: "write", opts: { ftime: 20 }, pub: { rk: "ans:1", prompt: "Ett husdjur?", rounds: 7, t0: Date.now() - 19000 },
        players: [PP("a", "Anton", { is_host: true }), PP("l", "Lisa", { need: true, done: true }), PP("o", "Oskar", { need: true })] }) };
      const h = await open(browser, S2);
      ok("T09-05 at 0 the host phone moves on by itself (party_act next once)", await until(h.page, () => true) && await new Promise((res) => setTimeout(() => res(acts(S2, "next").length === 1), 3500)), acts(S2).map((c) => c[1].p_act));
      await h.ctx.close();
    }
    /* F3. T09-05: "Visa svaren" with answers missing asks first */
    {
      const S = { view: pv({ phase: "write", pub: { rk: "ans:1", prompt: "Ett husdjur?", rounds: 7 },
        players: [PP("a", "Anton", { is_host: true, status: "tv" }), PP("l", "Lisa", { need: true, done: true }), PP("o", "Oskar", { need: true }), PP("n", "Nisse", { need: true, done: true })] }) };
      const { ctx, page } = await open(browser, S);
      await until(page, () => !!document.querySelector("#pt .pt-foot .pt-go"));
      await tap(page, "#pt .pt-foot button", "Visa svaren"); await wait(page, 500);
      ok("T09-05 first tap with Oskar missing: no next, the button asks 'Visa ändå (1 saknas)'", acts(S, "next").length === 0 && await ptHas(page, "Visa ändå \\(1 saknas\\)"), await txt(page));
      await shot(page, "03-flocken-host-confirm");
      await tap(page, "#pt .pt-foot button", "Visa ändå"); await wait(page, 500);
      ok("T09-05 second tap → party_act next", acts(S, "next").length === 1, acts(S).map((c) => c[1].p_act));
      await ctx.close();
    }
    /* F4. T09 §4.1: the host merges two groups ("Slå ihop") → party_act fmerge "0,1" */
    {
      const S = { view: pv({ phase: "score", pub: TIE, players: [PP("a", "Anton", { is_host: true, status: "tv" }), PP("l", "Lisa"), PP("o", "Oskar"), PP("n", "Nisse")] }) };
      const { ctx, page } = await open(browser, S);
      ok("merge: the host has 'Slå ihop två svar' after the reveal", await ptHas(page, "Slå ihop två svar", 9000), await txt(page));
      await tap(page, "#pt button", "Slå ihop två svar"); await wait(page, 300);
      await tap(page, "#pt .pt-flm button", "^7 ×2"); await wait(page, 200);
      await shot(page, "04-flocken-host-merge");
      await tap(page, "#pt .pt-flm button", "^8 ×1"); await wait(page, 600);
      const m = acts(S, "fmerge")[0];
      ok("merge: two taps → party_act fmerge '0,1'", !!m && m[1].p_val === "0,1", acts(S));
      await ctx.close();
    }
    /* F5. "Välj ett": 4 buttons instead of typing; a tap sends the choice as the answer */
    {
      const S = { view: pv({ phase: "write", pub: { rk: "ans:2", prompt: "Bästa sås till pommes?", choices: ["Bearnaise", "Ketchup", "Majonnäs", "Aioli"], rounds: 7 } }, "l") };
      const { ctx, page } = await open(browser, S);
      ok("Välj ett: 4 choice buttons, no text box", await until(page, () => document.querySelectorAll("#pt .pt-flv button").length === 4 && !document.querySelector("#pt textarea")), await txt(page));
      await shot(page, "05-flocken-valj-ett");
      await tap(page, "#pt .pt-flv button", "Ketchup"); await wait(page, 500);
      const a = acts(S, "answer")[0];
      ok("Välj ett: a tap = party_act answer 'Ketchup'", !!a && a[1].p_val === "Ketchup", acts(S));
      await ctx.close();
    }
    /* F6. T09-07/08/12: the host start sends questions from the new file (tiers, Välj ett) + the timer option */
    {
      const S = { view: pv({ phase: "lobby", game: "flocken", round: 0, pub: {} }) };
      const { ctx, page } = await open(browser, S);
      await until(page, () => !!(window.PN && PN.partyQ && PN.partyQ.flocken));
      await tap(page, "#pt .pt-foot button", "Starta"); await wait(page, 800);
      const st = acts(S, "start")[0], d = st && st[1].p_data, Q = await page.evaluate(() => PN.partyQ.flocken.q.map((q) => q[1]));
      ok("T09-07 start: 7 questions from the new question file + opts.ftime 30", !!d && d.list.length === 7 && d.list.every((x) => Q.includes(x)) && d.opts.ftime === 30, d);
      ok("T09-07 start: 2 'Välj ett' rounds in a game of 7", !!d && d.list.filter((x) => /^v\|/.test(x)).length === 2, d && d.list);
      const used = await page.evaluate(() => JSON.parse(localStorage.getItem("olnu.flockUsed") || "{}"));
      ok("T09-08 the used questions are kept per group in localStorage (not only this session)", (used[GID] || []).length === 7, used);
      const storeOk = await page.evaluate(() => { window.OLNU_STORE = true; const g = PN.partyGames.flocken(null); const out = g._pickQ(40, "x"); window.OLNU_STORE = undefined;
        const A = PN.partyQ.flocken.q.filter((q) => q[2] === "a").map((q) => q[1]); return out.every((x) => !A.includes(x)); });
      ok("T09-12 a store build picks no drink question", storeOk);
      await ctx.close();
    }
    /* B1. Bluffen start: facts from the new file ("b|fact|truth|alts"), rounds + the timer option */
    {
      const S = { view: pv({ phase: "lobby", game: "hatten", round: 0, pub: {} }) };
      const { ctx, page } = await open(browser, S);
      await until(page, () => !!(window.PN && PN.partyQ && PN.partyQ.bluffen));
      await tap(page, "#pt .pt-foot button", "Starta"); await wait(page, 800);
      const st = acts(S, "start")[0], d = st && st[1].p_data;
      ok("T17 4.1 Bluffen start: 5 'b|' facts with a blank + opts.btime 60", !!d && d.list.length === 5 && d.list.every((x) => /^b\|[^|]*___[^|]*\|[^|]+\|/.test(x)) && d.opts.btime === 60, d);
      await ctx.close();
    }
    /* B2. Bluffen write: a fake that is the truth gets a message and is not sent; a real fake is sent */
    {
      const S = { view: pv({ game: "hatten", phase: "write", opts: { btime: 60 }, pub: { pk: "b", rk: "ans:1", rounds: 5, prompt: "Ett ___ betyder sextio stycken.", t0: Date.now() } }, "l") };
      const { ctx, page } = await open(browser, S);
      ok("B write: the fact, a hint and a timer", await ptHas(page, "sextio stycken") && await ptHas(page, "Hitta på ett svar") && await until(page, () => !!document.querySelector("#pt .gs-timer")), await txt(page));
      await shot(page, "06-bluffen-write");
      await page.fill("#pt textarea", "Skock"); await tap(page, "#pt .pt-write button", "Skicka"); await wait(page, 500);
      ok("T17 4.1 the truth as a bluff: 'Det är sanningen!' and no party_act answer", acts(S, "answer").length === 0 && await until(page, () => (window.__toasts || []).some((t) => /sanningen/.test(t))), acts(S));
      await page.fill("#pt textarea", "dussin"); await tap(page, "#pt .pt-write button", "Skicka"); await wait(page, 500);
      ok("B write: a real bluff is sent", (acts(S, "answer")[0] || [0, {}])[1].p_val === "dussin", acts(S));
      await ctx.close();
    }
    /* B3. T08-08: the vote screen shows the fact, my own bluff is locked, "Röst lagd. Du kan byta." after a vote */
    {
      const S = { view: pv({ game: "hatten", phase: "vote", pub: { pk: "b", rk: "best:1", rounds: 5, prompt: "Ett ___ betyder sextio stycken.", choices: [{ t: "tjog" }, { t: "skock" }, { t: "dussin" }] },
        priv: { my_slip: 2, mine: "1" } }, "l") };
      const { ctx, page } = await open(browser, S);
      ok("T08-08 vote: the fact is on top and 'Vad är sant?'", await ptHas(page, "sextio stycken") && await ptHas(page, "Vad är sant"), await txt(page));
      ok("T08-08 vote: my own bluff is locked, my vote is marked, 'Röst lagd. Du kan byta.'", await page.evaluate(() => { const b = [...document.querySelectorAll("#pt .pt-names button")];
        return b.length === 3 && b[2].disabled && b[1].classList.contains("on"); }) && await ptHas(page, "Röst lagd. Du kan byta"), await txt(page));
      await shot(page, "07-bluffen-vote");
      await tap(page, "#pt .pt-names button", "^tjog"); await wait(page, 400);
      ok("B vote: a tap = party_act best 0", (acts(S, "best")[0] || [0, {}])[1].p_val === "0", acts(S));
      await ctx.close();
    }
    /* B4. T08-03: the staged reveal on a PLAYER phone: each shown slip with its writer and who fell for it, the truth last */
    {
      const slips = [{ t: "gross", truth: false, n: 0, by: [{ k: "n", name: "Nisse" }], fooled: [] },
        { t: "tjog", truth: false, n: 1, by: [{ k: "o", name: "Oskar" }], fooled: [{ k: "l", name: "Lisa" }] },
        { t: "skock", truth: true, n: 2, found: [{ k: "a", name: "Anton" }, { k: "n", name: "Nisse" }] }];
      const S = { view: pv({ game: "hatten", phase: "reveal", step: 2, pub: { pk: "b", rk: null, rounds: 5, prompt: "Ett ___ betyder sextio stycken.", slip_n: 3, slips: slips.slice(0, 2) } }, "l") };
      const { ctx, page } = await open(browser, S);
      ok("T08-03 reveal on the player phone: 'Bluff av Oskar' + 'Gick på den: Lisa (du också!)'", await ptHas(page, "Bluff av Oskar") && await ptHas(page, "Gick på den: Lisa \\(du också!\\)"), await txt(page));
      S.view = pv({ game: "hatten", phase: "reveal", step: 3, v: 2, pub: { pk: "b", rk: null, rounds: 5, prompt: "Ett ___ betyder sextio stycken.", slip_n: 3, slips } }, "l");
      ok("T08-03 the next step shows the truth with who found it (+2)", await ptHas(page, "Sanningen", 9000) && await ptHas(page, "Hittade den \\(\\+2\\): Anton, Nisse"), await txt(page));
      await shot(page, "08-bluffen-reveal-player");
      await ctx.close();
    }
    /* B5. T08-05/06/10: the round result: my points, the best bluff (shared) or "Ingen krona" */
    {
      const S = { view: pv({ game: "hatten", phase: "score", pub: { pk: "b", rk: null, rounds: 5, prompt: "x ___", pts: [{ k: "l", name: "Lisa", pts: 3 }],
        best: [{ t: "tjog", n: 1, by: [{ k: "l", name: "Lisa" }] }, { t: "dussin", n: 1, by: [{ k: "a", name: "Anton" }] }] } }, "l") };
      const { ctx, page } = await open(browser, S);
      ok("T08-10 the player sees '+3 poäng den här rundan'", await ptHas(page, "\\+3 poäng den här rundan"), await txt(page));
      ok("T08-06 a tie is shared: 'Delad seger' with both bluffs", await ptHas(page, "Delad seger") && await ptHas(page, "tjog.*dussin"), await txt(page));
      await shot(page, "09-bluffen-score-shared");
      S.view = pv({ game: "hatten", phase: "score", v: 3, round: 2, pub: { pk: "b", rk: null, rounds: 5, prompt: "x ___", pts: [], best: [] } }, "l");
      ok("T08-05 nobody fooled: 'Ingen gick på någon bluff. Ingen krona.'", await ptHas(page, "Ingen krona", 9000), await txt(page));
      await ctx.close();
    }
    /* B6. T08-09: the host reveal plays by itself (auto-play is the default) and can pause */
    {
      const S = { view: pv({ game: "hatten", phase: "reveal", step: 0, players: [PP("a", "Anton", { is_host: true, status: "tv" }), PP("l", "Lisa"), PP("o", "Oskar")],
        pub: { pk: "b", rk: null, rounds: 5, prompt: "Ett ___ betyder sextio stycken.", slip_n: 3, slips: [] } }) };
      const { ctx, page } = await open(browser, S);
      ok("T08-09 host reveal: auto-play → party_act next within 4 s, with 'Pausa'", await ptHas(page, "Pausa") && await new Promise((res) => setTimeout(() => res(acts(S, "next").length >= 1), 4200)), acts(S));
      // the top bar title comes from party-ui.js GAMES (shared file): "Needs coordinator" in the DONE file renames it there
      ok("rename: the round says 'Bluffen · runda 1/5' (not 'NAMN I HATTEN · RUNDA')", await ptHas(page, "Bluffen · runda 1/5") && !/NAMN I HATTEN · RUNDA/i.test(await txt(page)), await txt(page));
      await shot(page, "10-bluffen-host-reveal");
      await ctx.close();
    }
  } catch (e) { ok("no crash", false, String(e && e.stack || e)); }
  await browser.close();
  console.log("SUMMARY bflock-pw [" + ENG + "]: " + passes + " PASS, " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})();
