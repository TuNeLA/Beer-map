// a1priv (I-164 Wave A, 18 Dec 2026): 🔒 game privacy + the C1 step 2 engine part, client checks against mocked rooms.
// The server side (0557: block + Spöke in spel_* / party_* reads, votes and joins, party code = members, removed member, quiz_facts)
// is checked on a local Postgres copy: supabase/tests/gamepriv-0557.test.sql.
// Each check FAILS on the old code (big-update eef559d2) and PASSES on the new code (lines marked "guard" pass on both).
// Usage: node a1priv-pw.js <port>
const { ctxFor, boot, wait, GID } = require("./ds-helpers.js");
const pw = require("playwright");
const J = (r, b, st) => r.fulfill({ status: st || 200, contentType: "application/json", body: JSON.stringify(b) });
let pass = 0, fail = 0;
const ok = (n, c, i) => { console.log((c ? "PASS " : "FAIL ") + n, c ? "" : (i === undefined ? "" : JSON.stringify(i).slice(0, 500))); c ? pass++ : fail++; };
const G = { id: GID, name: "Ludvika Lager" };
const R1 = "5e1a0000-0000-4000-8000-000000000001";
const P = (k, name, o = {}) => Object.assign({ k, name, score: 0, is_me: k === "me", done: false, judge: false, on: true }, o);
function sview(o = {}, me = {}) {
  return Object.assign({ v: 1, now: new Date().toISOString(), id: R1, group_id: GID, game: "kort", phase: "lobby", round: 0, goal: 5, game_no: 1, pub: {}, closed: false,
    creator_k: "me", judge_on: false, v554: 1, v557: 1, deck: null, host_k: "me", host_away: false, min: 3, max: 10, reqs: [], watch: [],
    me: Object.assign({ k: "me", name: "Anton", score: 0, status: "in", seat: "play", hand: [], judge: false, mine: null, can_force: false }, me),
    players: [P("me", "Anton"), P("l", "Lisa"), P("o", "Oskar")] }, o);
}
// quiz_facts (0557): Nisse is out (a player blocked him), Ida (Spöke) is in no tonight fact: the server leaves them out
const FACTS = { v: 1, n: 4, players: 3, live_n: 2, first_ok: true,
  members: [{ k: "a", name: "Anton", meriter: 9, rank: 4, is_chief: true, is_owner: true, joined_at: "2026-01-01T10:00:00Z", home_town: "Ludvika" },
    { k: "l", name: "Lisa", meriter: 5, rank: 2, joined_at: "2026-02-01T10:00:00Z", home_town: "Falun" },
    { k: "o", name: "Oskar", meriter: 3, rank: 1, joined_at: "2026-03-01T10:00:00Z" }, { k: "i", name: "Ida", meriter: 1, rank: 0, joined_at: "2026-04-01T10:00:00Z" }],
  out: [{ k: "o", name: "Oskar", place: "Pitchers" }], first: [{ k: "l", name: "Lisa", at: "2026-12-17T17:00:00Z" }, { k: "o", name: "Oskar", at: "2026-12-17T17:30:00Z" }] };
async function rooms(page, S) {
  await page.route(/rest\/v1\/rpc\/(spel_group|spel_open|spel_state|spel_act|spel_quiz_first|group_now|group_status_v3|group_status_v2|quiz_facts)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1];
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    S.calls.push([fn, b]);
    if (S[fn]) return J(r, S[fn](b));
    switch (fn) {
      case "spel_group": return J(r, { room: null });
      case "spel_open": return J(r, sview({ game: b.p_game || "kort" }));
      case "spel_state": return J(r, { same: true, v: b.p_v });
      case "spel_act": return J(r, b.p_act === "leave" ? { left: true } : sview());
      case "quiz_facts": return J(r, FACTS);
      case "spel_quiz_first": return J(r, { v: 1, first: [{ name: "Nisse", at: "2026-12-17T16:00:00Z" }, { name: "Lisa", at: "2026-12-17T17:00:00Z" }] });
      case "group_now": return J(r, { v: 1, out: [{ name: "Ida", place: "Bishops", at: "2026-12-17T17:00:00Z" }] });
      case "group_status_v3": case "group_status_v2":
        return J(r, [{ name: "Anton", total: 90, beers: 2, meriter: 9 }, { name: "Ida", total: 40, beers: 6, meriter: 1 }, { name: "Nisse", total: 10, beers: 1, meriter: 2 }]);
    }
    return r.fallback();
  });
}
async function open(browser, S, o = {}) {
  const { ctx, page } = await ctxFor(browser, { width: 390, height: 844 }, o);
  await ctx.addInitScript((x) => {
    if (x.store) { window.OLNU_STORE = true; try { localStorage.setItem("olnu.store", "1"); } catch (e) {} }
    try { if (x.pack) localStorage.setItem("olnu.pack", JSON.stringify(x.pack)); } catch (e) {}
  }, { store: !!o.store, pack: o.pack || null });
  await rooms(page, S);
  await boot(page);
  return { ctx, page };
}
const St = (o) => Object.assign({ calls: [] }, o || {});
const vis = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].some((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0; }), sel);
const txt = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((x) => x.textContent.replace(/\s+/g, " ").trim()).join(" | "), sel);
const play = (page, id) => page.evaluate(([g, w]) => window.SPEL.play(g, w), [G, id]);
const roomIn = (page, game) => page.evaluate(([g, gm]) => window.SPEL.play(g, { room: "5e1a0000-0000-4000-8000-000000000001", game: gm }), [G, game || "kort"]);
const acts = (S, a) => S.calls.filter((c) => c[0] === "spel_act" && (!a || c[1].p_act === a));
const cards = (page) => page.evaluate(() => { const c = window.SPEL_CARDS || {}; return { drink: c.drink || {}, hot: c.hot || {}, n: { aldrig: (c.aldrig || []).length, vem: (c.vem || []).length, white: (c.white || []).length } }; });

(async () => {
  const browser = await pw.chromium.launch(require("./env.js").CHROME ? { executablePath: require("./env.js").CHROME } : {});
  try {
    /* 1. T05-01/02/05: the quiz is built from quiz_facts (the server, for the players), not from the host's own group reads */
    {
      const S = St({ spel_open: () => sview({ game: "quiz", min: 2, max: 16 }), spel_act: () => sview({ game: "quiz", min: 2, max: 16 }) });
      const { ctx, page } = await open(browser, S, { pack: "klunk" });
      await play(page, "quiz"); await page.waitForSelector(".sp-p-lobby .sp-main", { timeout: 20000 }).catch(() => {}); await wait(page, 400);
      const c0 = S.calls.length;
      // r-games R-44: a game picks 8 questions at random from a bigger pool. 15 starts (the mock stays in the lobby): every check below
      // looks at ALL questions of all starts, so a private fact has 15 chances to show.
      for (let i = 0; i < 15; i++) { await page.waitForSelector(".sp-p-lobby .sp-foot .sp-main:not([disabled])", { timeout: 5000 }).catch(() => {}); await page.evaluate(() => { const b = document.querySelector(".sp-p-lobby .sp-foot .sp-main"); if (b) b.click(); });
        const n = i + 1; for (let k = 0; k < 40 && acts(S, "start").length < n; k++) await wait(page, 100); }
      const qs = acts(S, "start").flatMap((s) => s[1].p_data && s[1].p_data.qs || []), all = qs.map((q) => q.q + " " + q.o.join(" ")).join(" | ");
      const used = S.calls.slice(c0).map((c) => c[0]);
      ok("T05-02 quiz: the questions come from quiz_facts(room) (not the host's group_status / spel_quiz_first reads)",
        used.includes("quiz_facts") && !used.some((f) => /group_status|spel_quiz_first/.test(f)) && S.calls.some((c) => c[0] === "quiz_facts" && c[1].p_room === R1), used);
      ok("T05-01/02 quiz: no blocked (Nisse) or Spöke tonight (Ida at Bishops) fact in the questions", qs.length >= 3 && !/Nisse|Bishops/.test(all), all.match(/.{0,80}(Nisse|Bishops).{0,80}/) || all.slice(0, 400));
      ok("T05-05 quiz: no drink-ranking question (flest / minst / mest ikväll / drycker)", qs.length >= 3 && !/[Dd]ruck|drycker|Skärpning|flest öl|MINST/.test(all), all.slice(0, 400));
      const f = qs.filter((q) => /kom ut först/.test(q.q))[0];
      ok("T05-03 quiz: 'Vem kom ut först ikväll?' = the server's first (Lisa), wrong options only people out tonight", !!f && f.o[f.a] === "Lisa" && f.o.length === 2 && f.o.includes("Oskar"), f);
      await ctx.close();
    }
    /* 1b. quiz_facts missing (old server) = no game, no fall-back to the leaking phone reads */
    {
      const S = St({ spel_open: () => sview({ game: "quiz", min: 2, max: 16 }), spel_act: () => sview({ game: "quiz", min: 2, max: 16 }) });
      const { ctx, page } = await open(browser, S);
      await page.route(/rest\/v1\/rpc\/quiz_facts\b/, (r) => { S.calls.push(["quiz_facts", {}]); return J(r, { code: "PGRST202", message: "Could not find the function" }, 404); });
      await play(page, "quiz"); await page.waitForSelector(".sp-p-lobby .sp-main", { timeout: 20000 }).catch(() => {}); await wait(page, 400);
      const c0 = S.calls.length;
      await page.evaluate(() => { const b = document.querySelector(".sp-p-lobby .sp-foot .sp-main"); if (b) b.click(); }); await wait(page, 1500);
      const used = S.calls.slice(c0).map((c) => c[0]);
      ok("quiz without quiz_facts: no start and no group reads (no fall-back)", acts(S, "start").length === 0 && !used.some((f) => /group_status|spel_quiz_first/.test(f)), used);
      await ctx.close();
    }
    /* 2. quiz result: a wrong answer costs points only, never a sip (T05-05, T18) */
    {
      const S = St({ spel_state: () => sview({ v: 2, game: "quiz", phase: "result", round: 1, goal: 5, pub: { pen: "klunk", q: { q: "Vem?", o: ["Anton", "Lisa"] }, res: { a: 0, right: [{ k: "l", name: "Lisa" }], wrong: [{ k: "me", name: "Anton" }] }, board: [] } }, { mine: "1" }) });
      const { ctx, page } = await open(browser, S, { pack: "klunk" });
      await roomIn(page, "quiz"); await page.waitForSelector(".sp-qo.right", { timeout: 20000 }).catch(() => {}); await wait(page, 300);
      const t = await txt(page, ".sp-body");
      ok("T05-05 quiz wrong answer (Klassiskt pack): no 'klunk', no penalty", /Fel/.test(t) && !/klunk|straff/i.test(t), t.slice(0, 300));
      await ctx.close();
    }
    /* 3. C1 step 2: the deck. Start sends the deck kind and the FILTERED count; a drink / hot line is never dealt */
    {
      const S = St({ spel_open: () => sview({ game: "aldrig", min: 2, max: 16 }), spel_act: () => sview({ game: "aldrig", min: 2, max: 16 }) });
      const { ctx, page } = await open(browser, S, { pack: "utm" });
      await play(page, "aldrig"); await page.waitForSelector(".sp-p-lobby .sp-main", { timeout: 20000 }).catch(() => {}); await wait(page, 400);
      await page.evaluate(() => { const b = document.querySelector("#sp .sp-body"); if (b) b.click(); });   // bgissa: the first tap in the games sheet loads the Gissa gänget cards
      await page.waitForFunction(() => window.SPEL_CARDS && window.SPEL_CARDS.__gissa, null, { timeout: 10000 }).catch(() => {});   // bgissa: they join the decks before the start (js/spel-gissa.js merge)
      const hotBtn = await vis(page, ".sp-hot");
      await page.evaluate(() => { const b = document.querySelector(".sp-p-lobby .sp-foot .sp-main"); if (b) b.click(); }); await wait(page, 1200);
      const c = await cards(page), d = (acts(S, "start")[0] || [0, {}])[1].p_data || {};
      const nAld = c.n.aldrig - new Set([...(c.drink.aldrig || []), ...(c.hot.aldrig || [])]).size;
      ok("C1 aldrig start: deck {dry, hot:false} and np = the deck without drink and hot lines", !!d.deck && d.deck.dry === true && d.deck.hot === false && d.np === nAld && nAld < c.n.aldrig, { deck: d.deck, np: d.np, want: nAld, all: c.n.aldrig });
      ok("T03-04 / T20-05 aldrig lobby: the host can opt in to the hot lines (off by default)", hotBtn && !(await page.evaluate(() => JSON.parse(localStorage.getItem("olnu.spel.hot") || "false"))), hotBtn);
      const k = await page.evaluate(() => { const U = window.SPEL_UI; if (!U || !U._deck) return null; return { dry: U._deck("vem", { dry: true, hot: false }), wet: U._deck("vem", { dry: false, hot: false }), kung: U._deck("aldrig", { dry: true, hot: false }) }; });
      const bad = (l, ids) => (l || []).filter((i) => ids.includes(i));
      // bgissa (T02-03): the 12 Vem prompts that single out one person are opt-in (SPEL_CARDS.hot.vem), so the wet deck is the full deck minus them
      ok("C1 store / no-drink pack: no SPEL_CARDS.drink card in the deck (vem)", !!k && bad(k.dry, c.drink.vem || []).length === 0 && k.wet.length === c.n.vem - new Set(c.hot.vem || []).size, k && { dry: k.dry.length, wet: k.wet.length });
      ok("T11-11 Kungaleken card 10 list: no drink and no hot 'Jag har aldrig' line", !!k && bad(k.kung, (c.drink.aldrig || []).concat(c.hot.aldrig || [])).length === 0 && k.kung.length > 50, k && k.kung.length);
      await ctx.close();
    }
    /* 3b. the dealt index maps through the room's deck: dealt index j of a dry room = the j-th NON-drink line */
    {
      const S = St();
      const { ctx, page } = await open(browser, S);
      await play(page, "kort"); await page.waitForSelector(".sp-p-lobby", { timeout: 20000 }).catch(() => {});
      await page.evaluate(() => { const b = document.querySelector("#sp .sp-body"); if (b) b.click(); });   // bgissa: the first tap in the games sheet loads the Gissa gänget cards
      await page.waitForFunction(() => window.SPEL_CARDS && window.SPEL_CARDS.__gissa, null, { timeout: 10000 }).catch(() => {});   // bgissa: merged decks
      const c = await cards(page), j = (c.drink.vem || [])[0];
      // bgissa (T02-03): the dry deck also leaves out the opt-in (hot) Vem prompts
      const want = await page.evaluate(([dr, j]) => { const v = window.SPEL_CARDS.vem, no = dr.concat((window.SPEL_CARDS.hot || {}).vem || []), l = []; for (let i = 0; i < v.length; i++) if (!no.includes(i)) l.push(i); return v[l[j]]; }, [c.drink.vem || [], j]);
      S.spel_state = () => sview({ v: 2, game: "vem", phase: "vote", round: 1, goal: 12, deck: { dry: true, hot: false }, pub: { prompt: j, pen: "utm" } });
      await roomIn(page, "vem"); await page.waitForSelector(".sp-p-vote .sp-prompt", { timeout: 20000 }).catch(() => {}); await wait(page, 300);
      const t = await txt(page, ".sp-prompt");
      ok("C1 a dry room shows the dealt card from the filtered deck (never the drink line at the raw index)", j != null && !!want && t.trim() === String(want).trim(), { t, want, j });
      await ctx.close();
    }
    /* 4. Passa on every poll card (T03-04, T20-05) */
    {
      const S = St({ spel_state: () => sview({ v: 2, game: "aldrig", phase: "vote", round: 1, goal: 12, pub: { prompt: 1, pen: "utm" } }) });
      const { ctx, page } = await open(browser, S);
      await roomIn(page, "aldrig"); await page.waitForSelector(".sp-p-vote .sp-pass", { timeout: 20000 }).catch(() => {}); await wait(page, 300);   // bgissa: drawn after the card merge
      const has = await vis(page, ".sp-pass");
      await page.evaluate(() => { const b = document.querySelector(".sp-pass"); if (b) b.click(); }); await wait(page, 700);
      await page.evaluate(() => { const b = document.querySelector(".gg-skip"); if (b) b.click(); }); await wait(page, 700);   // bgissa: Passa, then the guess step ("Hoppa över gissningen")
      ok("T03-04 aldrig: a 'Passa' button sends vote 'p'", has && acts(S, "vote").some((c) => c[1].p_val === "p"), acts(S).map((c) => c[1].p_val));
      await ctx.close();
    }
    /* 5. T03-01: "Jag har" on a drink-tagged line never gives a drink penalty (an old room with the full deck, Klassiskt) */
    {
      const S = St();
      const { ctx, page } = await open(browser, S, { pack: "klunk" });
      await play(page, "kort"); await page.waitForSelector(".sp-p-lobby", { timeout: 20000 }).catch(() => {});
      const di = (await cards(page)).drink.aldrig[0];
      S.spel_state = () => sview({ v: 3, game: "aldrig", phase: "result", round: 2, goal: 12, pub: { prompt: di, pen: "klunk", res: { yes: [{ k: "me", name: "Anton" }, { k: "l", name: "Lisa" }], no: [{ k: "o", name: "Oskar" }] }, board: [] } });
      await roomIn(page, "aldrig"); await page.waitForSelector(".sp-p-result .gg-a", { timeout: 20000 }).catch(() => {}); await wait(page, 300);   // bgissa: the result is a staged reveal (.gg-a), no .sp-drink headline
      const t = await txt(page, ".sp-body");
      ok("T03-01 aldrig drink line + Klassiskt: 'Anton, Lisa har gjort det', no 'klunk' and no 'straffet'", /har gjort det/.test(t) && !/klunk|straffet/i.test(t), t.slice(0, 300));
      await ctx.close();
    }
    /* 6. T02-02 / T03-02: a poll game ends calm: no "kvällens mest skyldiga", no ranking, no medal (Utmaning pack too) */
    {
      const S = St({ spel_state: () => sview({ v: 2, game: "vem", phase: "end", round: 12, goal: 12, pub: { pen: "utm", aborted: false, board: [{ k: "me", name: "Anton", score: 5 }, { k: "l", name: "Lisa", score: 2 }] } }) });
      const { ctx, page } = await open(browser, S, { pack: "utm" });
      await roomIn(page, "vem"); await page.waitForSelector(".sp-p-end .sp-body", { timeout: 20000 }).catch(() => {}); await wait(page, 300);
      const t = await txt(page, ".sp-body");
      ok("T02-02 vem end (Utmaning): no 'mest skyldiga', no ranking board, no medal", !/mest skyldiga|🥇/.test(t) && !(await vis(page, ".sp-board")), t.slice(0, 300));
      await ctx.close();
    }
    /* 7. T19-09: no confetti in a store build (a Skämskort win) */
    {
      let n = 0;
      const S = St({ spel_state: () => (n++ ? { same: true, v: 3 } : sview({ v: 3, game: "kort", phase: "end", round: 6, goal: 5, pub: { pen: "utm", aborted: false, black: 1,
        win: { i: 0, k: "me", name: "Anton", cards: [2], score: 5 }, board: [{ k: "me", name: "Anton", score: 5 }, { k: "l", name: "Lisa", score: 2 }] } })) });
      const { ctx, page } = await open(browser, S, { store: true });
      await page.evaluate(() => { window.__burst = 0; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((x) => { if (x.classList && x.classList.contains("sp-burst")) window.__burst++; }))).observe(document.body, { childList: true, subtree: true }); });
      await roomIn(page, "kort"); await page.waitForSelector(".sp-p-end", { timeout: 20000 }).catch(() => {}); await wait(page, 600);
      const b = await page.evaluate(() => window.__burst);
      const end = await vis(page, ".sp-p-end");
      ok("T19-09 store build: a Skämskort win shows no confetti", end && b === 0, { end, b });
      await ctx.close();
    }
    /* 8. T11-03: Kungaleken penalty words vary (a seed per card, not 0).
       bforfest (19 Dec): Kungaleken is the Kungen mode of Förfest now (js/forfest.js + js/spel-kung.js), not a Spel room screen. */
    {
      const S = St();
      const { ctx, page } = await open(browser, S, { pack: "utm" });
      await page.evaluate(() => window.FORFEST.open(null, { mode: "kung" }));
      await page.waitForFunction(() => document.querySelector(".ff-gob:not([disabled])") && window.PN && PN.forfestKung, null, { timeout: 20000 }).catch(() => {});
      for (const n of ["Lisa", "Oskar"]) await page.evaluate((n) => { const i = document.querySelector(".ff-inp"); i.value = n; i.form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true })); }, n);   // 2 guests
      await page.evaluate(() => window.FORFEST._guard(0));
      await page.evaluate(() => document.querySelector(".ff-gob") && document.querySelector(".ff-gob").click()); await wait(page, 300);
      const seen = await page.evaluate(async () => {
        const out = new Set();
        for (let i = 0; i < 53; i++) {
          const b = document.querySelector(".ff-next"); if (!b || b.disabled) break;
          b.click(); await new Promise((r) => setTimeout(r, 20));
          document.querySelectorAll(".ff-card .ff-pen").forEach((r) => { const m = /knäböj|honnör|komplimang|planka|armhävningar|stjärnhopp|tupp|robotdans|skämt|alfabetet/.exec(r.textContent); if (m) out.add(m[0]); });
        }
        return [...out];
      });
      ok("T11-03 Kungaleken: more than one Utmaning penalty word over the deck (old: always 'knäböj')", seen.length > 1, seen);
      await ctx.close();
    }
  } catch (e) { console.log("FAIL crash", e && e.stack || e); fail++; }
  await browser.close();
  console.log(`\nSUMMARY a1priv-pw: ${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})();
