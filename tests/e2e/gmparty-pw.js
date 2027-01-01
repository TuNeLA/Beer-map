// lane gmparty, 17 Dec (owner I-161 / I-162, very angry): 🎲 Party rooms follow the standard game flow
// (pintsnow-ops plan/games/PLAN.md). Each check FAILS on the old code (bm-push big-update f138ca05) and PASSES on the new;
// lines marked "guard" were already right before. The server side (0555) is tested in supabase/tests/party-0555.test.sql.
// Mocked Supabase (party_* answers in the 0555 shape). Usage: node gmparty-pw.js <port> [chromium|wk]
//   (wk = WebKit, the iPhone engine, iPhone UA). env SHOTS=<dir>: pictures 428x926.
const pw = require("playwright");
const H = require("./ds-helpers.js");
const { wait, GID } = H;
const ENG = ({ wk: "webkit", webkit: "webkit" })[process.argv[3]] || "chromium", SHOTS = process.env.SHOTS || "";
let fails = 0, passes = 0;
const ok = (m, c, x) => { if (c) passes++; else fails++; console.log((c ? "PASS " : "FAIL ") + "[" + ENG + "] " + m, c || x === undefined ? "" : JSON.stringify(x).slice(0, 500)); };
const J = (r, b, st) => r.fulfill({ status: st || 200, contentType: "application/json", body: JSON.stringify(b) });
const ERR = (r, m) => J(r, { code: "P0001", message: m, details: null, hint: null }, 400);
const shot = async (page, n) => { if (!SHOTS) return; require("fs").mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: SHOTS + "/" + ENG + "-" + n + ".png" }); };
const G = { id: GID, name: "Ludvika Lager" }, RID = "9a170000-0000-4000-8000-0000000005a1";
const PP = (k, name, o = {}) => Object.assign({ k, name, is_host: false, status: "in", in_game: true, score: 0, wins: 0, is_me: false, done: false, need: false, on: true }, o);
// a party view (olnu_party_view shape + 0555 reqs / max). me = Anton (k "a") unless o.me says else
function pv(o = {}) {
  const me = Object.assign({ k: "a", name: "Anton", is_host: true, status: "in", in_game: true, score: 0, wins: 0, can_host: true }, o.me || {});
  const players = o.players || [PP("a", "Anton", { is_host: true }), PP("l", "Lisa"), PP("o", "Oskar")];
  players.forEach((p) => { p.is_me = p.k === me.k; });
  return Object.assign({ v: 1, now: new Date().toISOString(), id: RID, code: "WXYZ", game: "imposter", phase: "lobby", round: 0, step: 0, game_no: 1, opts: {},
    group_id: GID, closed: false, host_k: "a", host_name: "Anton", host_away: false, pub: {}, priv: {}, reqs: [], max: 16 }, o, { me, players });
}
// a2deliv: gameinvite.js (merged after this test was written) set PN.gameinvite on load and replaced the spy, so the 2 contract
// checks were red on big-update eef559d2 too. Keep the spy's announce; take every other function of the real module.
const spy = () => { window.PN = window.PN || {}; window.__ann = []; const fake = { announce: function (x) { window.__ann.push(x); } };
  Object.defineProperty(window.PN, "gameinvite", { configurable: true, get() { return fake; }, set(v) { Object.keys(v || {}).forEach((k) => { if (k !== "announce") fake[k] = v[k]; }); } });
  window.__toasts = []; const go = () => new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.classList && n.classList.contains("toast")) window.__toasts.push(n.textContent); }))).observe(document.getElementById("toasts"), { childList: true });
  if (document.getElementById("toasts")) go(); else document.addEventListener("DOMContentLoaded", go); };

async function open(browser, S) {
  const { ctx, page } = await H.ctxFor(browser, { width: 428, height: 926 }, { ua: "ios" });
  await ctx.addInitScript(spy);
  S.calls = [];
  await page.route(/rest\/v1\/rpc\/(party_mine|party_group|party_state|party_act|party_create|party_join)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1];
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    S.calls.push([fn, b]);
    if (fn === "party_mine") return J(r, { room: S.mine || null });
    if (fn === "party_group") return J(r, { room: S.group || null });
    if (fn === "party_state") { const v = typeof S.view === "function" ? S.view(b) : S.view; return J(r, v && v.v === b.p_v && !v.req ? { same: true, v: v.v, host_away: false } : v); }
    if (S.err && S.err[fn]) return ERR(r, S.err[fn]);
    if (fn === "party_act") return J(r, S.actView ? S.actView(b) : Object.assign({}, typeof S.view === "function" ? S.view(b) : S.view, { v: 50 + S.calls.length }));
    if (fn === "party_create") return J(r, S.createView || pv());
    return J(r, S.joinView || pv({ me: { k: "l", name: "Lisa", is_host: false, can_host: false } }));
  });
  await H.boot(page);
  return { ctx, page };
}
const calls = (S, fn, act) => S.calls.filter((c) => c[0] === fn && (!act || c[1].p_act === act));
const txt = (page) => page.evaluate(() => { const r = document.getElementById("pt"); return r && !r.hidden ? r.innerText.replace(/\s+/g, " ") : ""; });
const tap = (page, sel, re) => page.evaluate(([s, r]) => { const e = [...document.querySelectorAll(s)].find((x) => !x.disabled && new RegExp(r).test(x.textContent)); if (e) e.click(); return e ? e.textContent : null; }, [sel, re]);
const until = (page, fn, arg, ms = 8000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 150 }).then(() => true, () => false);
const ptHas = (page, re) => until(page, (r) => { const p = document.getElementById("pt"); return !!p && !p.hidden && new RegExp(r).test(p.innerText); }, re);

(async () => {
  const browser = await pw[ENG].launch();
  try {
    /* 1. GR-23: the hub chose the game → one tap = a lobby (no start screen, no name step) + the group invite (contract) */
    {
      const S = { view: pv() };
      const { ctx, page } = await open(browser, S);
      await page.evaluate(() => { localStorage.setItem("olnu.party", JSON.stringify({ game: "flocken" })); });
      await page.evaluate((g) => window.PARTY.open({ group: g }), G);
      await until(page, () => !!document.querySelector("#pt .pt-bigcode, #pt .pt-hero"));
      await wait(page, 600);
      ok("GR-23 hub tap → party_create at once with the hub's game (no start screen)", calls(S, "party_create").length === 1 && calls(S, "party_create")[0][1].p_game === "flocken"
        && await page.evaluate(() => !!document.querySelector("#pt .pt-bigcode") && !document.querySelector("#pt .pt-hero")), S.calls.map((c) => c[0]));
      const ann = await page.evaluate(() => window.__ann || []);
      ok("contract: lobby open → PN.gameinvite.announce({sys:'party', group, room, game, code})", ann.length === 1 && ann[0].sys === "party" && ann[0].group === GID && ann[0].room === RID && ann[0].code === "WXYZ", ann);
      ok("contract: PN.party.openRoom(code) exists", await page.evaluate(() => !!(window.PN && PN.party && typeof PN.party.openRoom === "function")));
      // GR-14: two asks in the warm window: the old warm.js served the 2nd from its cache (a stale "no room" for up to 20 min)
      const nets = await page.evaluate(async (g) => {
        if (!window.WARM || !WARM.rpc) return -1;
        let n = 0; const raw = () => { n++; return Promise.resolve({ data: { room: null }, error: null, status: 200 }); };
        if (WARM.openWin) WARM.openWin(60000);
        await WARM.rpc("party_group", { p_group_id: g }, raw); await new Promise((r) => setTimeout(r, 300)); await WARM.rpc("party_group", { p_group_id: g }, raw);
        return n;
      }, GID);
      ok("GR-14: party_group is no warm.js cached read (2 asks = 2 server calls)", nets === 2, nets);
      await shot(page, "01-hub-tap-lobby");
      await ctx.close();
    }
    /* 2. GR-03: the group's game runs → "ask to join" → request → the host lets in → watch, seat next game */
    {
      const S = { group: { id: RID, code: "WXYZ", game: "imposter", phase: "vote", round: 2, n: 3, host_name: "Anton", is_in: false, is_host: false },
        joinView: { req: { status: "ask", name: "Nisse" }, v: 7, id: RID, code: "WXYZ", game: "imposter", phase: "vote", round: 2, group_id: GID, host_name: "Anton", closed: false } };
      S.view = S.joinView;
      const { ctx, page } = await open(browser, S);
      await page.evaluate((g) => window.PARTY.open({ group: g }), G);
      ok("GR-03 a running game → 'Be om att få vara med' (no join before the host OK)", await ptHas(page, "Be om att få vara med") && calls(S, "party_join").length === 0, await txt(page));
      await shot(page, "02-ask");
      await tap(page, "#pt button", "Be om att få vara med");
      ok("GR-03 after the ask: 'Väntar på att Anton släpper in dig'", await ptHas(page, "Väntar på att Anton"), await txt(page));
      await shot(page, "03-asked");
      S.view = pv({ v: 9, phase: "vote", me: { k: "n", name: "Nisse", is_host: false, status: "wait", in_game: false, can_host: false },
        players: [PP("a", "Anton", { is_host: true }), PP("l", "Lisa"), PP("o", "Oskar"), PP("n", "Nisse", { status: "wait", in_game: false })], pub: { rk: "vote:1" } });
      ok("GR-03 let in → watch screen (seat at the next game) + one toast", await ptHas(page, "nästa spel") && await until(page, () => (window.__toasts || []).some((t) => /insläppt/.test(t))), await txt(page));
      await shot(page, "04-let-in");
      await ctx.close();
    }
    /* 3. GR-03 host: one request card, "Släpp in" = party_act let */
    {
      const S = { mine: { id: RID }, view: pv({ phase: "clue", reqs: [{ k: "n", name: "Nisse", at: new Date().toISOString() }], pub: { rk: null, turn_k: "l", turn_name: "Lisa", order: [] } }) };
      const { ctx, page } = await open(browser, S);
      await page.evaluate((id) => window.PARTY.open({ room: id }), RID);
      ok("GR-03 host gets the card 'Nisse vill vara med'", await until(page, () => /Nisse vill vara med/.test((document.querySelector("#pt .pt-req") || {}).textContent || "")), await txt(page));
      await shot(page, "05-host-request");
      await tap(page, "#pt .pt-req button", "Släpp in"); await wait(page, 600);
      const let1 = calls(S, "party_act", "let")[0];
      ok("GR-03 'Släpp in' → party_act let with the request key", !!let1 && let1[1].p_val === "n", S.calls.filter((c) => c[0] === "party_act"));
      await ctx.close();
    }
    /* 4. GR-15: the host is a player: his own card shows by itself when the round needs his answer */
    {
      const S = { view: pv({ phase: "roles", pub: { rk: "ready", cat: "Mat", emo: "", order: [] }, priv: { imp: false, word: "Pizza" },
        players: [PP("a", "Anton", { is_host: true, need: true }), PP("l", "Lisa", { need: true }), PP("o", "Oskar", { need: true })] }) };
      const { ctx, page } = await open(browser, S);
      await page.evaluate((id) => window.PARTY.open({ room: id }), RID);
      ok("GR-15 host in the need list → 'Jag har sett mitt kort' without the Min lapp tap", await until(page, () => [...document.querySelectorAll("#pt .pt-go")].some((b) => /sett mitt kort/.test(b.textContent))), await txt(page));
      await shot(page, "06-host-own-turn");
      await ctx.close();
    }
    /* 5. GR-16: an accepted late joiner sees the end result; no drink jokes in the wait lines */
    {
      const S = { view: pv({ phase: "end", me: { k: "n", name: "Nisse", is_host: false, status: "wait", in_game: false, can_host: false },
        pub: { winners: [{ k: "l", name: "Lisa" }], word: "Pizza", imps: [{ k: "o", name: "Oskar" }] },
        players: [PP("a", "Anton", { is_host: true }), PP("l", "Lisa", { score: 3, wins: 1 }), PP("o", "Oskar"), PP("n", "Nisse", { status: "wait", in_game: false })] }) };
      const { ctx, page } = await open(browser, S);
      await page.evaluate((id) => window.PARTY.open({ room: id }), RID);
      ok("GR-16 late joiner on the end screen sees the winner + 'Du är med i nästa spel', not I RESERVEN", await ptHas(page, "Du är med i nästa spel") && /Lisa/.test(await txt(page)) && !/RESERVEN/.test(await txt(page)), await txt(page));
      await shot(page, "07-late-end");
      const bad = await page.evaluate(() => { const L = (window.PARTY_CONTENT || {}).lines || {}, out = [];
        ["wait", "out", "jury", "lobby", "voteNow", "win"].forEach((k) => { for (let i = 0; i < (L[k] || []).length; i++) { const s = String(L[k][i]); if (/baren|ölen|en öl\b|hämta en runda|bjuder på en öl/i.test(s)) out.push(s); } }); return out; });
      ok("GR-16 no party line pushes drinking (wait, out, jury, lobby, vote, win)", bad.length === 0, bad);
      await ctx.close();
    }
    /* 6. early end: host → Avbryt spelet → confirm → 'abort'; the end shows "Spelet avbröts", no winner */
    {
      const S = { view: pv({ phase: "clue", pub: { rk: null, turn_k: "l", turn_name: "Lisa", order: [] } }) };
      S.actView = (b) => b.p_act === "abort" ? pv({ v: 60, phase: "end", pub: { aborted: true, winners: [] } }) : pv({ v: 61, phase: "lobby" });
      const { ctx, page } = await open(browser, S);
      await page.evaluate((id) => window.PARTY.open({ room: id }), RID);
      // b0shell: wait for the ROOM top bar (the Meny button), not the loading bar: one more lazy file per game made the race visible
      await until(page, () => !!document.querySelector("#pt .pt-top [aria-label='Meny']"));
      // 18 Dec: a first "Meny" tap can land on the old top bar (seen in WebKit): tap again until an enabled "Avbryt spelet" shows
      for (let i = 0; i < 5; i++) { await tap(page, ".pt-top button", "Meny"); if (await until(page, () => [...document.querySelectorAll(".pt-menu button")].some((b) => !b.disabled && /Avbryt spelet/.test(b.textContent)), null, 1500)) break; }
      const hit = await tap(page, ".pt-menu button", "Avbryt spelet");
      await until(page, () => !!document.querySelector(".pt-ask"), null, 5000);
      ok("early end asks first (no act before the confirm)", !!hit && await page.evaluate(() => !!document.querySelector(".pt-ask")) && calls(S, "party_act").length === 0, { hit, c: calls(S, "party_act") });
      await tap(page, ".pt-ask button", "Avbryt spelet");
      for (let i = 0; i < 40 && !calls(S, "party_act", "abort").length; i++) await wait(page, 100);
      ok("early end → party_act 'abort' (server: no winner, no results)", calls(S, "party_act", "abort").length === 1, calls(S, "party_act").map((c) => c[1].p_act));
      S.view = S.actView({ p_act: "abort" });
      ok("early end → 'Spelet avbröts', no winner line", await ptHas(page, "Spelet avbröts") && !/VANN|VINNARE/.test(await txt(page)), await txt(page));
      await shot(page, "08-aborted");
      await tap(page, "#pt .pt-foot button", "Kör igen"); await wait(page, 800);
      ok("Kör igen = back to the lobby (same players) + the invite again", calls(S, "party_act", "lobby").length === 1 && (await page.evaluate(() => (window.__ann || []).length)) === 1, { a: calls(S, "party_act").map((c) => c[1].p_act), ann: await page.evaluate(() => window.__ann) });
      await ctx.close();
    }
    /* 7. GR-07: a quiet host keeps the role; players only see a calm line; the host who comes back late is told */
    {
      const S = { view: pv({ phase: "clue", me: { k: "l", name: "Lisa", is_host: false, can_host: false }, pub: { rk: null, turn_k: "o", turn_name: "Oskar", order: [] },
        players: [PP("a", "Anton", { is_host: true, on: false }), PP("l", "Lisa"), PP("o", "Oskar")] }) };
      const { ctx, page } = await open(browser, S);
      await page.evaluate((id) => window.PARTY.open({ room: id }), RID);
      ok("GR-07 player sees 'Anton är borta en stund' and no take-over button", await ptHas(page, "borta en stund") && !/Du kan styra/.test(await txt(page)), await txt(page));
      await shot(page, "09-host-away");
      await ctx.close();
      const S2 = { view: pv({ phase: "clue", pub: { rk: null, turn_k: "o", turn_name: "Oskar", order: [] } }) };
      const o2 = await open(browser, S2);
      await o2.page.evaluate((id) => window.PARTY.open({ room: id }), RID);
      await until(o2.page, () => !!document.querySelector("#pt .pt-top [aria-label='Meny']"));   // b0shell: the first view (Anton hosts) is drawn, then the host changes
      S2.view = pv({ v: 5, phase: "clue", host_k: "l", host_name: "Lisa", me: { is_host: false, can_host: false }, pub: { rk: null, turn_k: "o", turn_name: "Oskar", order: [] },
        players: [PP("a", "Anton"), PP("l", "Lisa", { is_host: true }), PP("o", "Oskar")] });
      // a2deliv (T18-02, brief I-164 wave A): the text is now "Du är inte värd längre. Lisa tog över." (also after a reload)
      ok("GR-07 the old host is told: 'Du är inte värd längre. Lisa tog över.'", await until(o2.page, () => (window.__toasts || []).some((t) => /inte värd längre\. Lisa tog över/.test(t)), null, 20000), await o2.page.evaluate(() => window.__toasts));
      await o2.ctx.close();
    }
    /* 8. GR-19: max players per game (Radarn 12) */
    {
      const ps = [PP("a", "Anton", { is_host: true, in_game: false })];
      for (let i = 0; i < 12; i++) ps.push(PP("p" + i, "Spelare " + i, { in_game: false }));
      const S = { view: pv({ game: "vagen", max: 12, players: ps, me: { in_game: false } }) };
      const { ctx, page } = await open(browser, S);
      await page.evaluate((id) => window.PARTY.open({ room: id }), RID);
      await until(page, () => !!document.querySelector("#pt .pt-foot .pt-go"));
      const st = await page.evaluate(() => { const b = [...document.querySelectorAll("#pt .pt-foot .pt-go")].find((x) => /STARTA|Starta/.test(x.textContent)); return b ? b.disabled : null; });   // b0shell T19-14: sentence case
      ok("GR-19 Radarn with 13 players: START is off + 'Max 12'", st === true && /Max 12/.test(await txt(page)), { st, t: (await txt(page)).slice(-300) });
      await ctx.close();
    }
    /* 9. GR-18: the server says age_blocked → a clear 18+ line */
    {
      const S = { view: pv(), err: { party_join: "age_blocked" } };
      const { ctx, page } = await open(browser, S);
      await page.evaluate(() => window.PN && PN.party && PN.party.openRoom ? PN.party.openRoom("wxyz") : window.PARTY.open({ code: "WXYZ" }));
      ok("contract: openRoom(code) joins by the code (party_join WXYZ, no extra tap)", await until(page, () => true, null, 5000) && await (async () => { for (let i = 0; i < 40 && !calls(S, "party_join").length; i++) await wait(page, 200); await wait(page, 800); return calls(S, "party_join").length === 1 && calls(S, "party_join")[0][1].p_code === "WXYZ"; })(), S.calls);
      ok("GR-18 age_blocked → toast 'bara för 18+'", await until(page, () => (window.__toasts || []).some((t) => /18\+/.test(t))), await page.evaluate(() => window.__toasts));
      await ctx.close();
    }
  } catch (e) { ok("exception " + e.message, false, (e.stack || "").split("\n").slice(0, 3)); }
  console.log(`gmparty [${ENG}]: ${passes} pass, ${fails} fail`);
  await browser.close();
  process.exit(fails ? 1 : 0);
})();
