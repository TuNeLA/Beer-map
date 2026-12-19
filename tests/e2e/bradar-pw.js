// lane bradar (I-164 Wave B, ops plan/games/t2/T10-vagen): Radarn = a team dial, a fair dial, a reveal on every phone, a recap.
// Each check FAILS on the old code (big-update 6f072758: a private 0-100 slider that starts at 50, "LÅS GISSNING" at once, the
// reveal only on the host phone); lines marked "guard" were already right. The server side (0563) is supabase/tests/radarn-0563.test.sql.
// Mocked Supabase (party_* answers in the olnu_party_view shape + 0563 pub fields, olnu_vagen_dial).
// Usage: node bradar-pw.js <port> [chromium|wk]   (wk = WebKit, the iPhone engine, iPhone UA). env SHOTS=<dir>: pictures 428x926.
const pw = require("playwright");
const H = require("./ds-helpers.js");
const { wait, GID } = H;
const ENG = ({ wk: "webkit", webkit: "webkit" })[process.argv[3]] || "chromium", SHOTS = process.env.SHOTS || "";
let fails = 0, passes = 0;
const ok = (m, c, x) => { if (c) passes++; else fails++; console.log((c ? "PASS " : "FAIL ") + "[" + ENG + "] " + m, c || x === undefined ? "" : JSON.stringify(x).slice(0, 600)); };
const J = (r, b, st) => r.fulfill({ status: st || 200, contentType: "application/json", body: JSON.stringify(b) });
const shot = async (page, n) => { if (!SHOTS) return; require("fs").mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: SHOTS + "/" + ENG + "-" + n + ".png" }); };
const RID = "9a170000-0000-4000-8000-0000000005a3";
const PP = (k, name, o = {}) => Object.assign({ k, name, is_host: false, status: "in", in_game: true, score: 0, wins: 0, is_me: false, done: false, need: false, on: true }, o);
const SC = ["Kall soppa", "Varm soppa"];
// a Radarn view. me = Oskar (k "o", a guesser) unless o.me says else. Anton (a) hosts, Lisa (l) is the seer.
function pv(o = {}) {
  const me = Object.assign({ k: "o", name: "Oskar", is_host: false, status: "in", in_game: true, score: 0, wins: 0, can_host: false }, o.me || {});
  const players = o.players || [PP("a", "Anton", { is_host: true, need: true }), PP("l", "Lisa"), PP("o", "Oskar", { need: true }), PP("n", "Nisse", { need: true })];
  players.forEach((p) => { p.is_me = p.k === me.k; });
  const pub = Object.assign({ rounds: 3, psy_k: "l", psy_name: "Lisa", scale: SC, order: [] }, o.pub || {});
  return Object.assign({ v: 10, now: new Date().toISOString(), id: RID, code: "RADR", game: "vagen", phase: "guess", round: 1, step: 0, game_no: 1, opts: { mode: "lag" },
    group_id: GID, closed: false, host_k: "a", host_name: "Anton", host_away: false, priv: {}, reqs: [], max: 12 }, o, { me, players, pub });
}
const GUESS = { mode: "lag", rk: "dial:1:0", dial: null, hands: [] };

async function open(browser, S, o = {}) {
  const { ctx, page } = await H.ctxFor(browser, { width: 428, height: 926 }, { ua: "ios", reduced: !!o.reduced });
  if (o.store) await ctx.addInitScript(() => { window.OLNU_STORE = true; try { localStorage.setItem("olnu.store", "1"); } catch (e) {} });
  S.calls = [];
  await page.route(/rest\/v1\/rpc\/(party_mine|party_group|party_state|party_act|party_create|party_join|olnu_vagen_dial)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1];
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    S.calls.push([fn, b, Date.now()]);
    const view = typeof S.view === "function" ? S.view(b) : S.view;
    if (fn === "party_mine") return J(r, { room: null });   // no "in a party room" strip over the screen (the test opens the room by id)
    if (fn === "party_group") return J(r, { room: null });
    if (fn === "party_state") return J(r, view && view.v === b.p_v ? { same: true, v: view.v, host_away: false } : view);
    if (fn === "olnu_vagen_dial") return J(r, { ok: true, v: view.v + 1, val: +b.p_val, n: 1 });
    if (fn === "party_act") return J(r, S.actView ? S.actView(b) : Object.assign({}, view, { v: view.v }));
    return J(r, view);
  });
  await H.boot(page);
  await page.evaluate((id) => window.PARTY.open({ room: id }), RID);
  return { ctx, page };
}
const calls = (S, fn, act) => S.calls.filter((c) => c[0] === fn && (!act || c[1].p_act === act));
const txt = (page) => page.evaluate(() => { const r = document.getElementById("pt"); return r && !r.hidden ? r.innerText.replace(/\s+/g, " ") : ""; });
// one block = one step: an error in a block (e.g. the old code has no dial) is a FAIL of that block, the next blocks still run
const step = async (n, f) => { try { await f(); } catch (e) { ok("block " + n + " stopped: " + e.message, false); } };
const until = (page, fn, arg, ms = 8000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 100 }).then(() => true, () => false);
const ptHas = (page, re, ms) => until(page, (r) => { const p = document.getElementById("pt"); return !!p && !p.hidden && new RegExp(r).test(p.innerText); }, re, ms);
// the dial: {bar: rect, thumb: rect|null, shown, val, lock: {text, disabled}}
const dialInfo = (page) => page.evaluate(() => {
  const bar = document.querySelector("#pt .rd-dial:not(.ro) .rd-bar") || document.querySelector("#pt .rd-bar"), th = bar && bar.querySelector(".rd-thumb");
  const rr = (n) => { const r = n.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2 }; };
  const lock = document.querySelector("#pt .rd-lock");
  return { bar: bar ? rr(bar) : null, thumb: th && !th.hidden ? rr(th) : null, val: th && !th.hidden ? +(th.querySelector(".rd-tv") || {}).textContent : null,
    lock: lock ? { text: lock.textContent, disabled: lock.disabled } : null, old: !!document.querySelector("#pt .pt-range") };
});

(async () => {
  const browser = await pw[ENG].launch();
  try {
    /* 1. T10-04 / T10-07 / T10-08 / T10-01: the team dial: no thumb and no lock before a touch; a tap sets it ON the bar; the move goes
       to the server; the dial sits in the thumb zone; the lock sends the dial value */
    await step(1, async () => {
      const S = { view: pv({ pub: GUESS }) };
      const { ctx, page } = await open(browser, S);
      await until(page, () => !!document.querySelector("#pt .rd-bar, #pt .pt-range"));
      await wait(page, 400);
      let di = await dialInfo(page);
      ok("T10-04 no free points: no thumb before the first touch and the lock is off ('Vrid radarn först')", !di.old && !di.thumb && di.lock && di.lock.disabled && /först|first/.test(di.lock.text), di);
      ok("T10-08 the dial sits in the lower half of the 926 px screen (thumb zone)", !!di.bar && di.bar.y > 926 * 0.45, di.bar);
      await shot(page, "01-team-dial-empty");
      // a tap at 30 % of the bar
      await page.mouse.click(di.bar.x + di.bar.w * 0.3, di.bar.y + di.bar.h / 2);
      await wait(page, 700);
      di = await dialInfo(page);
      const sent = calls(S, "olnu_vagen_dial").map((c) => +c[1].p_val);
      ok("T10-01 a tap on the bar moves the ONE team dial: olnu_vagen_dial(30)", sent.length >= 1 && Math.abs(sent[sent.length - 1] - 30) <= 1 && calls(S, "olnu_vagen_dial")[0][1].p_room === RID, sent);
      ok("T10-07 the thumb sits ON the bar: thumb centre = the value's point on the bar (±2 px)", !!di.thumb && Math.abs(di.thumb.cx - (di.bar.x + di.bar.w * di.val / 100)) <= 2 && Math.abs(di.val - 30) <= 1, di);
      ok("T10-04 after a touch the lock is on: 'Lås på 30'", di.lock && !di.lock.disabled && /30/.test(di.lock.text), di.lock);
      // a drag from 30 to 62: every move goes out (throttled), the last one at once on release
      await page.mouse.move(di.bar.x + di.bar.w * 0.3, di.bar.y + di.bar.h / 2);
      await page.mouse.down();
      for (let i = 1; i <= 8; i++) { await page.mouse.move(di.bar.x + di.bar.w * (0.3 + 0.04 * i), di.bar.y + di.bar.h / 2); await wait(page, 60); }
      await page.mouse.up();
      await wait(page, 500);
      const sent2 = calls(S, "olnu_vagen_dial").map((c) => +c[1].p_val);
      ok("T10-01 a drag sends the dial on the way (throttled) and the end value on release (62)", Math.abs(sent2[sent2.length - 1] - 62) <= 1 && sent2.length >= 3 && sent2.length <= 8, sent2);
      await shot(page, "02-team-dial-moved");
      await page.evaluate(() => { const b = document.querySelector("#pt .rd-lock"); if (b) b.click(); });
      await wait(page, 500);
      const lk = calls(S, "party_act", "slide");
      ok("T10-01 the lock sends the team dial value (party_act slide 62)", lk.length === 1 && Math.abs(+lk[0][1].p_val - 62) <= 1, lk.map((c) => c[1]));
      await ctx.close();
    });
    /* 2. T10-01: another phone turns the dial → this phone shows it within ~1.5 s (1 s poll while the team turns), with the hands */
    await step(2, async () => {
      const S = { view: pv({ pub: Object.assign({}, GUESS, { dial: { val: 20, k: "n", name: "Nisse", n: 1 }, hands: [{ k: "n", name: "Nisse" }] }) }) };
      const { ctx, page } = await open(browser, S);
      await until(page, () => !!document.querySelector("#pt .rd-thumb:not([hidden]), #pt .pt-range"));
      await wait(page, 1200);
      const t0 = Date.now();
      S.view = pv({ v: 11, pub: Object.assign({}, GUESS, { rk: "dial:1:2", dial: { val: 70, k: "a", name: "Anton", n: 2 }, hands: [{ k: "n", name: "Nisse" }, { k: "a", name: "Anton" }] }) });
      const moved = await until(page, () => { const t = document.querySelector("#pt .rd-thumb .rd-tv"); return !!t && t.textContent === "70"; }, null, 4000);
      const dt = Date.now() - t0;
      ok("T10-01 a move from another phone shows here in under 1.8 s (the room poll is 2.5 s)", moved && dt < 1800, { moved, dt });
      ok("T10-01 'Vid ratten' shows who turned the dial (2 avatars)", await until(page, () => document.querySelectorAll("#pt .rd-hands .gs-av").length === 2, null, 2000), await txt(page));
      await shot(page, "03-team-dial-live");
      await ctx.close();
    });
    /* 3. T10-06: the host is the seer → his own target + 'Ledtråden är sagd', no 'Alla gissar' trap */
    await step(3, async () => {
      const S = { view: pv({ phase: "clue", me: { k: "a", name: "Anton", is_host: true, can_host: true }, priv: { target: 40 },
        pub: { rk: null, psy_k: "a", psy_name: "Anton" }, players: [PP("a", "Anton", { is_host: true }), PP("l", "Lisa"), PP("o", "Oskar"), PP("n", "Nisse")] }) };
      const { ctx, page } = await open(browser, S);
      await ptHas(page, "siaren|Siare");
      await wait(page, 400);
      const t = await txt(page);
      const zone = await page.evaluate(() => !!document.querySelector("#pt .rd-z4"));
      ok("T10-06 host = seer: the host phone shows the target bands + 'Ledtråden är sagd', no 'Alla gissar'", zone && /Du är siaren/.test(t) && /Ledtråden är sagd/.test(t) && !/Alla gissar/.test(t), t.slice(0, 300));
      await shot(page, "04-host-seer-clue");
      await page.evaluate(() => { const b = [...document.querySelectorAll("#pt button")].find((x) => /Ledtråden är sagd/.test(x.textContent)); if (b) b.click(); });
      await wait(page, 400);
      ok("T10-06 'Ledtråden är sagd' on the host phone = party_act done", calls(S, "party_act", "done").length === 1, S.calls.filter((c) => c[0] === "party_act").map((c) => c[1]));
      await ctx.close();
    });
    /* 4. the seer during the guess: the target AND the live team dial, read only */
    await step(4, async () => {
      const S = { view: pv({ me: { k: "l", name: "Lisa" }, priv: { target: 40 }, pub: Object.assign({}, GUESS, { dial: { val: 55, k: "o", name: "Oskar", n: 3 } }) }) };
      const { ctx, page } = await open(browser, S);
      await ptHas(page, "pokeransikte");
      await wait(page, 300);
      const r = await page.evaluate(() => ({ zone: !!document.querySelector("#pt .rd-z4"), val: (document.querySelector("#pt .rd-thumb:not([hidden]) .rd-tv") || {}).textContent, slider: !!document.querySelector("#pt [role=slider]") }));
      ok("seer view: the target bands + the team dial at 55, and no slider for the seer", r.zone && r.val === "55" && !r.slider, r);
      await shot(page, "05-seer-guess");
      await ctx.close();
    });
    /* 5. T10-02: the reveal on a PLAYER phone (not only the host): sweep, bands, BULLSEYE, team score */
    await step(5, async () => {
      const S = { view: pv({ phase: "score", pub: { mode: "lag", rk: null, target: 40, team_val: 41, team_pts: 4, psy_pts: 4, team: 4, team_max: 4, guesses: [], hands: [{ k: "o", name: "Oskar" }, { k: "n", name: "Nisse" }],
        hist: [{ r: 1, scale: SC, target: 40, val: 41, pts: 4, psy_k: "l", psy_name: "Lisa", mode: "lag" }] } }) };
      const { ctx, page } = await open(browser, S);
      await until(page, () => !!document.querySelector("#pt .rd-bar, #pt .pt-stage"));
      const t0 = Date.now();
      const early = await page.evaluate(() => { const p = document.querySelector("#pt .rd-pts"); return p ? getComputedStyle(p.parentNode).visibility : "none"; });
      const got = await until(page, () => { const p = document.querySelector("#pt .rd-pts"); return !!p && /BULLSEYE/.test(p.textContent) && getComputedStyle(p.parentNode).visibility === "visible"; }, null, 5000);
      ok("T10-02 the reveal plays on a player phone: the points are hidden first, then 'BULLSEYE!' (staged, under 3 s)", early === "hidden" && got && Date.now() - t0 < 3000, { early, got, dt: Date.now() - t0, t: (await txt(page)).slice(0, 200) });
      await wait(page, 1200);
      const r = await page.evaluate(() => ({ z: document.querySelectorAll("#pt .rd-z").length, needle: !!document.querySelector("#pt .rd-needle"), t: document.getElementById("pt").innerText }));
      ok("T10-02 the target wedge (3 bands), the team needle and 'Lagpoäng 4 / 4' on the player phone", r.z === 3 && r.needle && /Lagpoäng\s*4 \/ 4/.test(r.t), r);
      await shot(page, "06-reveal-player");
      await ctx.close();
    });
    /* 6. reduced motion: the same reveal at once, no sweep */
    await step(6, async () => {
      const S = { view: pv({ phase: "score", pub: { mode: "lag", rk: null, target: 40, team_val: 49, team_pts: 2, psy_pts: 2, team: 2, team_max: 4, guesses: [], hands: [] } }) };
      const { ctx, page } = await open(browser, S, { reduced: true });
      await until(page, () => !!document.querySelector("#pt .rd-pts, #pt .pt-stage"));
      const r = await page.evaluate(() => { const p = document.querySelector("#pt .rd-pts"); return { vis: p ? getComputedStyle(p.parentNode).visibility : "none", t: p ? p.textContent : "", sweep: !!document.querySelector("#pt .rd-sweep") }; });
      ok("reduced motion: the points show at once ('+2'), no sweep", r.vis === "visible" && r.t === "+2" && !r.sweep, r);
      await ctx.close();
    });
    /* 7. T10-03 + Var och en: names in rows, nearest first (no labels on top of each other); the solo dial has no thumb before a touch */
    await step(7, async () => {
      const S = { view: pv({ phase: "score", opts: { mode: "solo" }, pub: { mode: "solo", rk: null, target: 40, psy_pts: 3, guesses: [
        { k: "n", name: "Nisse", val: 47, pts: 3 }, { k: "o", name: "Oskar", val: 42, pts: 4 }, { k: "a", name: "Anton", val: 95, pts: 0 }] } }) };
      const { ctx, page } = await open(browser, S, { reduced: true });
      await until(page, () => document.querySelectorAll("#pt .rd-row").length > 0 || !!document.querySelector("#pt .pt-stage"));
      await wait(page, 300);
      const r = await page.evaluate(() => ({ rows: [...document.querySelectorAll("#pt .rd-row > span:not(.gs-av)")].map((s) => s.textContent), mine: (document.querySelector("#pt .rd-pts") || {}).textContent,
        labels: [...document.querySelectorAll("#pt .rd-bar .rd-gm")].map((g) => g.textContent) }));
      ok("T10-03 the names are in rows under the dial, nearest first (Oskar 42, Nisse 47, Anton 95, then the seer)", JSON.stringify(r.rows.slice(0, 3)) === JSON.stringify(["Oskar", "Nisse", "Anton"]) && /Lisa/.test(r.rows[3] || ""), r);
      ok("T10-03 the marks on the bar are 1-letter avatars (no name labels that overlap); my result 'BULLSEYE!'", r.labels.every((x) => x.length === 1) && r.labels.length === 3 && /BULLSEYE/.test(r.mine || ""), r);
      await shot(page, "07-reveal-solo-rows");
      await ctx.close();
      const S2 = { view: pv({ opts: { mode: "solo" }, pub: { mode: "solo", rk: "slide:1" } }) };
      const o2 = await open(browser, S2);
      await until(o2.page, () => !!document.querySelector("#pt .rd-bar, #pt .pt-range"));
      await wait(o2.page, 300);
      const di = await dialInfo(o2.page);
      ok("T10-04 Var och en: no thumb at 50 and no lock before a touch", !di.old && !di.thumb && di.lock && di.lock.disabled, di);
      await o2.ctx.close();
    });
    /* 8. T10-12: the end: the team score, the awards, the round recap (from pub.hist) */
    await step(8, async () => {
      const hist = [{ r: 1, scale: SC, target: 40, val: 41, pts: 4, psy_k: "l", psy_name: "Lisa", mode: "lag" }, { r: 2, scale: ["Tyst film", "Högljudd film"], target: 70, val: 60, pts: 2, psy_k: "n", psy_name: "Nisse", mode: "lag" },
        { r: 3, scale: ["Liten hund", "Stor hund"], target: 20, val: 50, pts: 0, psy_k: "a", psy_name: "Anton", mode: "lag" }];
      const S = { view: pv({ phase: "end", round: 3, pub: { mode: "lag", rk: null, team: 6, team_max: 12, hist, winners: [{ k: "a", name: "Anton" }, { k: "l", name: "Lisa" }, { k: "o", name: "Oskar" }, { k: "n", name: "Nisse" }] } }) };
      const { ctx, page } = await open(browser, S);
      await ptHas(page, "Lagpoäng|DU VANN|Inte den");
      await wait(page, 300);
      const t = await txt(page);
      ok("T10-12 the end shows 'Lagpoäng 6 / 12', 'Bästa siaren Lisa', 1 bullseye and 3 recap rows", /Lagpoäng\s*6 \/ 12/.test(t) && /Bästa siaren\s*Lisa/.test(t)
        && await page.evaluate(() => document.querySelectorAll("#pt .rd-recap li").length === 3), t.slice(0, 400));
      ok("guard: a guest waits for the host (no 'Kör igen' on a guest phone)", /Väntar på värden/.test(t) && !/Kör igen/.test(t), t.slice(-200));
      await shot(page, "08-end-team");
      await ctx.close();
    });
    /* 9. T10-05 + lobby: mode + theme chips; start deals only the played pairs from the new pair file; store build: no bar pack */
    await step(9, async () => {
      const ps = [PP("a", "Anton", { is_host: true, in_game: false }), PP("l", "Lisa", { in_game: false }), PP("o", "Oskar", { in_game: false })];
      const S = { view: pv({ phase: "lobby", round: 0, players: ps, me: { k: "a", name: "Anton", is_host: true, can_host: true, in_game: false }, pub: {} }) };
      S.view.pub = {};
      const { ctx, page } = await open(browser, S);
      await until(page, () => !!document.querySelector("#pt .pt-opts"));
      const chips = await until(page, () => /Vardag/.test((document.querySelector("#pt .pt-opts") || {}).innerText || ""), null, 6000);
      const t = await page.evaluate(() => (document.querySelector("#pt .pt-opts") || {}).innerText || "");
      ok("lobby: 'Läge' (Lag: en radar / Var och en) and 'Tema' chips from the pair file (Vardag … Krogen)", chips && /Lag: en radar/.test(t) && /Var och en/.test(t) && /Krogen/.test(t), t);
      await shot(page, "09-lobby-host");
      await page.evaluate(() => { const b = [...document.querySelectorAll("#pt .pt-foot .pt-go")].find((x) => /Starta/.test(x.textContent)); if (b) b.click(); });
      await wait(page, 600);
      const st = calls(S, "party_act", "start")[0], data = st && st[1].p_data;
      ok("T10-05 start: mode lag, 3 rounds = exactly 3 pairs dealt (not 12), each 'A|B' from the pair file", !!data && data.opts.mode === "lag" && data.list.length === 3
        && data.list.every((s) => /\|/.test(s)) && await page.evaluate((l) => { const all = []; Object.values(PN.vagenPairs.pairs).forEach((p) => p.forEach((x) => all.push(x[0]))); return l.every((s) => all.includes(s)); }, data.list), data);
      await ctx.close();
      const o2 = await open(browser, { view: S.view }, { store: true });
      await until(o2.page, () => /Vardag/.test((document.querySelector("#pt .pt-opts") || {}).innerText || ""), null, 6000);
      const t2 = await o2.page.evaluate(() => (document.querySelector("#pt .pt-opts") || {}).innerText || "");
      ok("store build: the bar pack 'Krogen' is not offered", /Vardag/.test(t2) && !/Krogen/.test(t2), t2);
      await o2.ctx.close();
    });
    /* 10. T10-11: the name 'Vågen' is gone from the game screens */
    await step(10, async () => {
      const S = { view: pv({ phase: "clue", pub: { rk: null } }) };
      const { ctx, page } = await open(browser, S);
      await ptHas(page, "Siaren|siaren");
      const t = await txt(page);
      ok("T10-11 no 'Vågen' in the Radarn screens; the clue screen says 'Siaren Lisa säger en ledtråd' + the team hint", !/Vågen/i.test(t) && /Lisa/.test(t) && /EN radar tillsammans/.test(t), t.slice(0, 300));
      await shot(page, "10-guesser-clue");
      await ctx.close();
    });
  } catch (e) { ok("exception " + e.message, false, (e.stack || "").split("\n").slice(0, 3)); }
  console.log(`SUMMARY bradar-pw [${ENG}]: ${passes} PASS, ${fails} FAIL`);
  await browser.close();
  process.exit(fails ? 1 : 0);
})();
