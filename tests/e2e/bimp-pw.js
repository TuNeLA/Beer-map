// lane bimp, 19 Dec 2026 (I-164 Wave B "best of the best"): Imposter rework + Krogspionen (ops plan/games/t2 T06, T17 §4.5, T19-05).
// Each check FAILS on the old code (big-update 6f072758) and PASSES on the new; "guard" lines were right before too.
// The server side (0562) is tested in supabase/tests/imposter-0562.test.sql. Mocked Supabase (party_* in the 0562 shape).
// Usage: node bimp-pw.js <port> [chromium|wk]   (wk = WebKit, the iPhone engine). env SHOTS=<dir>: pictures 428x926.
const pw = require("playwright");
const H = require("./ds-helpers.js");
const { wait, GID } = H;
const ENG = ({ wk: "webkit", webkit: "webkit" })[process.argv[3]] || "chromium", SHOTS = process.env.SHOTS || "";
let fails = 0, passes = 0;
const ok = (m, c, x) => { if (c) passes++; else fails++; console.log((c ? "PASS " : "FAIL ") + "[" + ENG + "] " + m, c || x === undefined ? "" : JSON.stringify(x).slice(0, 400)); };
const J = (r, b, st) => r.fulfill({ status: st || 200, contentType: "application/json", body: JSON.stringify(b) });
const shot = async (page, n) => { if (!SHOTS) return; require("fs").mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: SHOTS + "/" + ENG + "-" + n + ".png" }); };
const RID = "9a170000-0000-4000-8000-0000000562a1";
const PP = (k, name, o = {}) => Object.assign({ k, name, is_host: false, status: "in", in_game: true, score: 0, wins: 0, is_me: false, done: false, need: false, on: true }, o);
const iso = (ms) => new Date(Date.now() + ms).toISOString();
const ORDER = [{ k: "a", name: "Anton" }, { k: "l", name: "Lisa" }, { k: "o", name: "Oskar" }, { k: "n", name: "Nisse" }, { k: "i", name: "Ida" }];
// a party view (olnu_party_view + 0562 pub). me = Lisa (k "l", a player) unless o.me says else
function pv(o = {}) {
  const me = Object.assign({ k: "l", name: "Lisa", is_host: false, status: "in", in_game: true, score: 0, wins: 0, can_host: false }, o.me || {});
  const players = o.players || ORDER.map((p) => PP(p.k, p.name, { is_host: p.k === "a" }));
  players.forEach((p) => { p.is_me = p.k === me.k; });
  const pub = Object.assign({ v562: 1, cat: "Mat", mode: "word", typed: false, clues: [], vsec: 60, csec: 20, imp_n: 1, order: ORDER, rounds: 2, cycle: 1, hint: false }, o.pub || {});
  return Object.assign({ v: 1, now: new Date().toISOString(), id: RID, code: "WXYZ", game: "imposter", phase: "roles", round: 1, step: 0, game_no: 1, opts: { gi: "star" },
    group_id: GID, closed: false, host_k: "a", host_name: "Anton", host_away: false, priv: {}, reqs: [], max: 16 }, o, { me, players, pub });
}
async function open(browser, S) {
  const { ctx, page } = await H.ctxFor(browser, { width: 428, height: 926 }, { ua: "ios" });
  await ctx.addInitScript(() => { window.__toasts = []; const go = () => { const t = document.getElementById("toasts"); if (t) new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.classList && n.classList.contains("toast")) window.__toasts.push(n.textContent); }))).observe(t, { childList: true }); };
    if (document.getElementById("toasts")) go(); else document.addEventListener("DOMContentLoaded", go); });
  S.calls = [];
  await page.route(/rest\/v1\/rpc\/(party_mine|party_group|party_state|party_act|party_create|party_join)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1];
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    S.calls.push([fn, b]);
    if (fn === "party_mine") return J(r, { room: { id: RID } });
    if (fn === "party_group") return J(r, { room: null });
    const now = new Date().toISOString();   // like the server: the time of THIS answer (the phone clock offset comes from it)
    if (fn === "party_state") { const v = S.view; return J(r, v.v === b.p_v ? { same: true, v: v.v, host_away: false } : Object.assign({}, v, { now })); }
    if (fn === "party_act") return J(r, Object.assign({}, S.view, { v: 50 + S.calls.length, now }));
    return J(r, S.view);
  });
  await H.boot(page);
  await page.evaluate((id) => window.PARTY.open({ room: id }), RID);
  return { ctx, page };
}
const acts = (S, a) => S.calls.filter((c) => c[0] === "party_act" && (!a || c[1].p_act === a));
const txt = (page) => page.evaluate(() => { const r = document.getElementById("pt"); return r && !r.hidden ? r.innerText.replace(/\s+/g, " ") : ""; });
const until = (page, fn, arg, ms = 8000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 150 }).then(() => true, () => false);
const ptHas = (page, re) => until(page, (r) => { const p = document.getElementById("pt"); return !!p && !p.hidden && new RegExp(r).test(p.innerText); }, re);
const tap = (page, sel, re) => page.evaluate(([s, r]) => { const e = [...document.querySelectorAll(s)].find((x) => !x.disabled && new RegExp(r).test(x.textContent)); if (e) e.click(); return e ? e.textContent : null; }, [sel, re]);
// the card: hold (mouse down) and read; let go. gs-thump / pn-press = short tap animations (WebKit timing): not part of the look
async function card(page) {
  return page.evaluate(() => { const c = document.querySelector("#pt .pt-secret"); if (!c) return null; const cs = getComputedStyle(c);
<<<<<<< HEAD
    return { cls: c.className.split(/\s+/).filter((x) => !/^(gs-thump|pn-press)$/.test(x)).sort().join(" "), text: c.innerText.replace(/\s+/g, " "), bg: cs.backgroundImage + "|" + cs.backgroundColor, border: cs.borderColor, h: c.offsetHeight }; });   // the laid-out height: the press animation scales the picture of the card (WebKit: 2 runs red at the first try)
=======
    return { cls: c.className.split(/\s+/).filter((x) => !/^(gs-thump|pn-press)$/.test(x)).sort().join(" "), text: c.innerText.replace(/\s+/g, " "), bg: cs.backgroundImage + "|" + cs.backgroundColor, border: cs.borderColor, h: Math.round(c.getBoundingClientRect().height), oh: c.offsetHeight }; });
>>>>>>> opsbak/codelane/coord-r26
}
async function blk(name, fn) { try { await fn(); } catch (e) { ok(name + ": exception " + e.message.split("\n")[0], false); } }
async function hold(page) {
  const b = await page.locator("#pt .pt-secret").first().boundingBox({ timeout: 5000 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await wait(page, 250);
  // storefinalrev 23 Dec: measure the card at REST. Each tap runs the same thump (scale 1.03, then the 0.96 press). On a busy WebKit
  // runner it still ran after 250 ms, so one card was measured at 227 px and the other at 211 px (layout height 220 for both).
  await until(page, () => { const c = document.querySelector("#pt .pt-secret"); return !!c && !c.getAnimations().length; }, null, 3000);
}

(async () => {
  const browser = await pw[ENG].launch();
  try {
    /* 1. T06-01 / T06-04: one neutral card, hold to see, let go = hidden, hidden again after 4 s; crew and imposter look the same */
    const seen = {};
    for (const role of ["crew", "imp"]) await blk("card " + role, async () => {
      const S = { view: pv({ phase: "roles", pub: { rk: "ready" }, priv: role === "imp" ? { imp: true, imp_n: 1 } : { imp: false, word: "Hamburgare" },
        players: ORDER.map((p) => PP(p.k, p.name, { is_host: p.k === "a", need: true })) }) };
      const { ctx, page } = await open(browser, S);
      await until(page, () => !!document.querySelector("#pt .pt-secret"));
      const closed = await card(page);
      ok("T06-01 " + role + ": the closed card shows no word and no role", !!closed && !/Hamburgare|IMPOSTER|\?\?\?\?\?/i.test(closed.text) && /Håll nere/.test(closed.text), closed);
      const btn0 = await page.evaluate(() => { const b = [...document.querySelectorAll("#pt .pt-go")].find((x) => /sett mitt kort/.test(x.textContent)); return b ? b.disabled : null; });
      ok("T06-01 " + role + ": 'Jag har sett mitt kort' is off until the card was seen", btn0 === true, btn0);
      await hold(page);
      const open1 = await card(page);
      seen[role] = open1;
      ok("T06-01 " + role + ": holding shows " + (role === "imp" ? "????? (no IMPOSTER text)" : "the word"), !!open1 && (role === "imp" ? /\?\?\?\?\?/.test(open1.text) && !/IMPOSTERN/.test(open1.text) : /Hamburgare/.test(open1.text)), open1);
      if (role === "imp") await shot(page, "01-card-held-imposter"); else await shot(page, "01-card-held-crew");
      await page.mouse.up(); await wait(page, 200);
      const rel = await card(page);
      ok("T06-01 " + role + ": let go = hidden again", !!rel && !/Hamburgare|\?\?\?\?\?/.test(rel.text), rel);
      ok("T06-01 " + role + ": after one look the button is on", await until(page, () => { const b = [...document.querySelectorAll("#pt .pt-go")].find((x) => /sett mitt kort/.test(x.textContent)); return b && !b.disabled; }));
      if (role === "crew") {
        await hold(page); await wait(page, 4300);
        const late = await card(page);
        ok("T06-01 crew: the card hides by itself after 4 s (finger still down)", !!late && !/Hamburgare/.test(late.text), late);
        await page.mouse.up();
      }
      await ctx.close();
    });
    ok("T06-01 crew and imposter cards look the same (class, background, border, height)", !!seen.crew && !!seen.imp && seen.crew.cls === seen.imp.cls && seen.crew.bg === seen.imp.bg
      && seen.crew.border === seen.imp.border && Math.abs(seen.crew.h - seen.imp.h) <= 4 && seen.crew.oh === seen.imp.oh, seen);
    // storefinalrev 23 Dec: a long word goes on 2 lines. With hints on, the crew card was then 24 px taller than the imposter card.
    for (const ph of ["roles", "clue"]) for (const hint of [false, true]) await blk("long word " + ph, async () => {
      const got = {};
      for (const role of ["crew", "imp"]) {
        const S = { view: pv({ phase: ph, pub: { rk: "ready", hint, turn_k: "o", turn_name: "Oskar", clue_round: 1 }, priv: role === "imp" ? { imp: true, imp_n: 1, hint: hint ? "sjuk" : null } : { imp: false, word: "Tandläkarmottagning" },
          players: ORDER.map((p) => PP(p.k, p.name, { is_host: p.k === "a", need: true })) }) };
        const { ctx, page } = await open(browser, S);
        await until(page, () => !!document.querySelector("#pt .pt-secret"));
        const shut = await card(page); await hold(page);
        got[role] = Object.assign(await card(page), { shut: shut && shut.oh });
        await page.mouse.up(); await ctx.close();
      }
      ok("T06-01 a long word (" + ph + ", hints " + (hint ? "on" : "off") + "): both cards have one height, open and closed", /Tandläkar/.test(got.crew.text) && /\?{5}/.test(got.imp.text) && got.crew.cls === got.imp.cls
        && got.crew.oh === got.imp.oh && got.crew.shut === got.crew.oh && got.imp.shut === got.imp.oh, got);
    });

    /* 2. T06-03 / T06-07: lobby: hints off by default, words from the new clean list; Krogspionen mode */
    await blk("block 97", async () => {
      const S = { view: pv({ phase: "lobby", pub: {}, me: { k: "a", name: "Anton", is_host: true, can_host: true }, players: ORDER.map((p) => PP(p.k, p.name, { is_host: p.k === "a", in_game: false })) }) };
      const { ctx, page } = await open(browser, S);
      await page.evaluate(() => localStorage.setItem("olnu.party", JSON.stringify({ hint: true, cat: "rnd" })));   // an OLD stored "hint: true" must not turn hints on
      await until(page, () => !!document.querySelector("#pt .imp-set"), null, 15000);
      ok("T20-12 lobby: the Imposter settings sit under one 'Inställningar' row", await page.evaluate(() => { const d = document.querySelector("#pt details.imp-set"); return !!d && !d.open && /Inställningar/.test(d.querySelector("summary").textContent); }));
      await page.evaluate(() => { const d = document.querySelector("#pt details.imp-set"); if (d) { d.querySelector("summary").click(); d.scrollIntoView({ block: "start" }); } });
      await wait(page, 300); await shot(page, "02-lobby");
      await tap(page, "#pt .pt-foot button", "Starta"); await wait(page, 800);
      const st = acts(S, "start")[0], dt = st && st[1].p_data || {};
      ok("T06-03 start: hint OFF by default (also with an old stored 'hint: true')", dt.opts && dt.opts.hint === false, dt.opts);
      const W = await page.evaluate(() => (window.PN && PN.impWords && PN.impWords.cats || []).map((c) => c.words).flat());
      ok("T06-06/08 start: the words come from the new clean list (party-imposter-words.js)", (dt.list || []).length >= 30 && dt.list.every((x) => W.includes(x)), (dt.list || []).slice(0, 4));
      // Krogspionen
      await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("olnu.party") || "{}"); p.impMode = "krog"; localStorage.setItem("olnu.party", JSON.stringify(p)); });
      S.view = Object.assign({}, S.view, { v: 77 }); await wait(page, 3000);
      ok("T17 Krogspionen: the mode chip and its rule show", await ptHas(page, "Krogspionen") && await ptHas(page, "spionen"), (await txt(page)).slice(0, 300));
      await page.evaluate(() => { const d = document.querySelector("#pt .imp-how"); if (d) d.scrollIntoView({ block: "start" }); });
      await wait(page, 300); await shot(page, "03-lobby-krog");
      await tap(page, "#pt .pt-foot button", "Starta"); await wait(page, 800);
      const k2 = acts(S, "start")[1], kd = k2 && k2[1].p_data || {};
      ok("T17 Krogspionen start: mode krog, place rows 'Place|Role;Role…', no hint", kd.opts && kd.opts.mode === "krog" && kd.opts.hint === false && (kd.list || []).length >= 10
        && kd.list.every((x) => /^[^|]+\|[^|]+;[^|]+/.test(x)), kd.opts);
      await ctx.close();
    });

    /* 3. T06-11 + T06-05: typed clues, a turn clock, the word itself is stopped on the phone */
    await blk("block 124", async () => {
      const S = { view: pv({ phase: "clue", step: 1, priv: { imp: false, word: "Hamburgare" }, pub: { typed: true, csec: 40, turn_k: "l", turn_name: "Lisa", turn_at: iso(-3000), clue_round: 1,
        clues: [{ k: "a", name: "Anton", w: "Grill", c: 1 }] } }) };
      const { ctx, page } = await open(browser, S);
      await until(page, () => !!document.querySelector("#pt textarea"));
      ok("T06-11 my typed turn: a text box + a clock + the clues so far", await page.evaluate(() => !!document.querySelector("#pt textarea") && !!document.querySelector("#pt .gs-timer") && /Grill/.test((document.querySelector("#pt .imp-clues") || {}).textContent || "")));
      await shot(page, "04-typed-turn");
      await page.fill("#pt textarea", "en hamburgare"); await page.keyboard.press("Enter"); await wait(page, 500);
      ok("T06-11 the word itself is stopped on the phone (no call, a toast)", acts(S, "clue").length === 0 && await until(page, () => (window.__toasts || []).some((t) => /ordet/.test(t))), acts(S));
      await page.fill("#pt textarea", "Bröd"); await page.keyboard.press("Enter"); await wait(page, 600);
      const c = acts(S, "clue")[0];
      ok("T06-11 a clue is sent: party_act clue 'Bröd'", !!c && c[1].p_val === "Bröd", acts(S).map((x) => [x[1].p_act, x[1].p_val]));
      await ctx.close();
    });
    await blk("block 138", async () => {   // host big screen: the clue list + the clock; "Rösta nu" uses the new act
      const S = { view: pv({ phase: "clue", step: 2, me: { k: "a", name: "Anton", is_host: true, can_host: true }, pub: { typed: true, turn_k: "o", turn_name: "Oskar", turn_at: iso(-1000),
        clues: [{ k: "a", name: "Anton", w: "Grill", c: 1 }, { k: "l", name: "Lisa", w: "Bröd", c: 1 }] } }) };
      const { ctx, page } = await open(browser, S);
      ok("T06-11 big screen: clues in order (Grill, Bröd) + a turn clock", await until(page, () => /Grill.*Bröd/.test((document.querySelector("#pt .imp-clues") || {}).textContent || "") && !!document.querySelector("#pt .gs-timer")));
      await shot(page, "05-host-clues");
      await tap(page, "#pt .pt-foot button", "Rösta nu"); await wait(page, 600);
      ok("T06-02 'Rösta nu' → party_act imp tovote (the server starts the vote clock)", acts(S, "imp").some((x) => x[1].p_val === "tovote"), acts(S).map((x) => [x[1].p_act, x[1].p_val]));
      await ctx.close();
    });

    /* 4. T06-02: the host cannot count before all voted or the clock is over; at 0 the phones send timeup */
    await blk("block 150", async () => {
      const need = (n) => ORDER.map((p, i) => PP(p.k, p.name, { is_host: p.k === "a", need: true, done: i < n }));
      const S = { view: pv({ phase: "vote", me: { k: "a", name: "Anton", is_host: true, can_host: true, in_game: false, status: "tv" }, players: need(2), pub: { rk: "vote:1", vote_end: iso(60000) } }) };
      const { ctx, page } = await open(browser, S);
      await until(page, () => !!document.querySelector("#pt .imp-count"));
      const b1 = await page.evaluate(() => { const b = document.querySelector("#pt .imp-count"); return b ? { d: b.disabled, t: b.textContent } : null; });
      ok("T06-02 2 of 5 voted, clock running → 'Räkna rösterna' is off and says 2 av 5", !!b1 && b1.d === true && /2 av 5/.test(b1.t), b1);
      await shot(page, "06-host-vote-wait");
      S.view = pv(Object.assign({}, S.view, { v: 80, players: need(2), pub: { rk: "vote:1", vote_end: iso(-1000) } }));
      ok("T06-02 the clock is over → the count button is on", await until(page, () => { const b = document.querySelector("#pt .imp-count"); return b && !b.disabled && /Räkna/.test(b.textContent); }, null, 9000));
      await ctx.close();
    });
    await blk("block 162", async () => {
      const S = { view: pv({ phase: "vote", priv: { imp: false, word: "Pizza" }, pub: { rk: "vote:1", vote_end: iso(1500), vsec: 45 } }) };
      const { ctx, page } = await open(browser, S);
      await until(page, () => document.querySelectorAll("#pt .pt-nb").length > 0, null, 20000);   // the vote screen is up (a busy box boots slowly)
      ok("T06-02 a player: at 0 the phone sends party_act imp timeup (a sleeping host does not stall the room)", await (async () => {
        for (let i = 0; i < 60; i++) { if (acts(S, "imp").some((x) => x[1].p_val === "timeup")) return true; await wait(page, 250); } return false; })(), acts(S).map((x) => [x[1].p_act, x[1].p_val]));
      await ctx.close();
    });
    await blk("block 170", async () => {   // a re-vote shows only the tied players
      const S = { view: pv({ phase: "vote", priv: { imp: false, word: "Pizza" }, pub: { rk: "vote:1b", revote: true, tied: [{ k: "o", name: "Oskar" }, { k: "n", name: "Nisse" }], vote_end: iso(30000) } }) };
      const { ctx, page } = await open(browser, S);
      await until(page, () => document.querySelectorAll("#pt .pt-nb").length > 0);
      const names = await page.evaluate(() => [...document.querySelectorAll("#pt .pt-names:not(.imp-places) .pt-nb")].map((b) => b.textContent));
      ok("T06-02 re-vote: only the tied players can get a vote (Oskar, Nisse)", JSON.stringify(names) === JSON.stringify(["Oskar", "Nisse"]), names);
      await shot(page, "07-revote");
      await ctx.close();
    });

    /* 5. T19-05: the vote reveal plays on EVERY phone, one beat per host step */
    await blk("block 181", async () => {
      const tally = { n: 5, votes: [], counts: [{ k: "n", name: "Nisse", n: 3 }, { k: "o", name: "Oskar", n: 2 }], top: ["n"] };
      const S = { view: pv({ phase: "result", pub: { tally, out_k: "n", out_name: "Nisse", out_imp: true, after: "guess", rv: 1 } }) };
      const { ctx, page } = await open(browser, S);
      ok("T19-05 a player phone shows the reveal itself (bars), not 'look at the host screen'", await until(page, () => !!document.querySelector("#pt .gs-reveal .gs-bars")) && !/Värdens skärm/.test(await txt(page)), await txt(page));
      ok("T19-05 at step 1 the name of the one who is out is not shown yet", !/ÅKER UT|Åker ut/i.test(await page.evaluate(() => (document.querySelector("#pt .gs-reveal") || {}).textContent || "")));
      S.view = pv(Object.assign({}, S.view, { v: 90, pub: Object.assign({}, S.view.pub, { rv: 3 }) }));
      ok("T19-05 step 3 (host moved it) → Nisse + '…och VAR impostern!' on the player phone", await ptHas(page, "VAR impostern") && /Nisse/.test(await txt(page)), await txt(page));
      await wait(page, 700); await shot(page, "08-reveal-player");
      await ctx.close();
      const S2 = { view: pv({ phase: "result", me: { k: "a", name: "Anton", is_host: true, can_host: true }, pub: { tally, out_k: "n", out_name: "Nisse", out_imp: true, after: "guess", rv: 0 } }) };
      const h = await open(browser, S2);
      await until(h.page, () => !!document.querySelector("#pt .imp-step"));
      await tap(h.page, "#pt .pt-foot button", "Visa rösterna"); await wait(h.page, 500);
      ok("T19-05 the host's step button → party_act imp step", acts(S2, "imp").some((x) => x[1].p_val === "step"), acts(S2).map((x) => [x[1].p_act, x[1].p_val]));
      await h.ctx.close();
    });

    /* 6. Krogspionen in the round: the crew card shows the place + my role; the caught spy picks the place from the list */
    await blk("block 200", async () => {
      const S = { view: pv({ phase: "roles", pub: { rk: "ready", mode: "krog", cat: "Krogspionen" }, priv: { imp: false, word: "Bowlinghallen", role: "Banvakten" } }) };
      const { ctx, page } = await open(browser, S);
      await until(page, () => !!document.querySelector("#pt .pt-secret"));
      await hold(page);
      const c = await card(page);
      ok("T17 Krogspionen crew card: the place + 'Din roll: Banvakten'", !!c && /Bowlinghallen/.test(c.text) && /Din roll: Banvakten/.test(c.text), c);
      await shot(page, "09-krog-card");
      await page.mouse.up();
      await ctx.close();
      const places = ["Puben", "Bowlinghallen", "Pizzerian", "Biografen", "Taxikön"];
      const S2 = { view: pv({ phase: "guess", pub: { rk: "guess:1", mode: "krog", cat: "Krogspionen", places, guesser_k: "l", guesser_name: "Lisa" }, priv: { imp: true } }) };
      const g = await open(browser, S2);
      await until(g.page, () => document.querySelectorAll("#pt .imp-places .pt-nb").length === 5);
      await shot(g.page, "10-krog-guess");
      await tap(g.page, "#pt .imp-places .pt-nb", "Pizzerian"); await wait(g.page, 500);
      ok("T17 the caught spy taps a place → party_act guess 'Pizzerian'", acts(S2, "guess").some((x) => x[1].p_val === "Pizzerian"), acts(S2).map((x) => [x[1].p_act, x[1].p_val]));
      await g.ctx.close();
    });

    /* 7. T06-10: the end screen: the word, the imposter, the fun line from public facts */
    await blk("block 221", async () => {
      const S = { view: pv({ phase: "end", me: { k: "a", name: "Anton", is_host: true, can_host: true }, pub: { win: "imp", word: "Hamburgare", imps: [{ k: "n", name: "Nisse" }],
        awards: [{ t: "bluff", k: "n", name: "Nisse", n: 1 }], winners: [{ k: "n", name: "Nisse" }] },
        players: ORDER.map((p) => PP(p.k, p.name, { is_host: p.k === "a", score: p.k === "n" ? 3 : 0 })) }) };
      const { ctx, page } = await open(browser, S);
      ok("T06-10 end: the word, the imposter and 'Bästa bluff: Nisse (bara 1 röst)'", await ptHas(page, "Bästa bluff: Nisse") && /Hamburgare/.test(await txt(page)), await txt(page));
      ok("guard: the host gets Kör igen / Byt spel", /Kör igen/.test(await txt(page)) && /Byt spel/.test(await txt(page)));
      await wait(page, 600); await shot(page, "11-end-host");
      await ctx.close();
    });
  } catch (e) { ok("exception " + e.message, false, (e.stack || "").split("\n").slice(0, 3)); }
  console.log(`bimp-pw [${ENG}]: ${passes} pass, ${fails} fail`);
  await browser.close();
  process.exit(fails ? 1 : 0);
})();
