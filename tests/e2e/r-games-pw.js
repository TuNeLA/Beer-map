// lane r-games (review 26 Dec 2026, R-38 .. R-45): the games are easy to find and easy to understand. Mocked rooms (spel_*, party_*,
// quiz_*). Each check FAILS on the old code (0016358f). Pure parts: tests/unit/r-games.test.mjs · SQL: supabase/tests/r-games-0600.test.sql
// Screenshots (390x844): $TEST_OUT/r-games/.  Usage: node r-games-pw.js <port> [chromium|wk] [only-regex]
const { ctxFor, boot, wait, GID, unmocked } = require("./ds-helpers.js");
const pw = require("playwright");
const ENG = ["wk", "webkit"].includes(process.argv[3]) ? "webkit" : "chromium", ONLY = new RegExp(process.argv[4] || ".");
const PORT = process.argv[2] || 8793, BASE = `http://127.0.0.1:${PORT}/`;
const OUT = require("./env.js").OUT + "r-games/"; require("fs").mkdirSync(OUT, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
let pass = 0, fail = 0;
const ok = (n, c, i) => { console.log((c ? "PASS " : "FAIL ") + "[" + ENG + "] " + n, c ? "" : (i === undefined ? "" : JSON.stringify(i).slice(0, 500))); c ? pass++ : fail++; };
const G = { id: GID, name: "Ludvika Lager" }, G2 = "22222222-2222-3333-4444-555555555555";
const R1 = "5e1a0000-0000-4000-8000-0000000000c0", RID = "9a170000-0000-4000-8000-0000000000c0", VP = { width: 390, height: 844 };
const P = (k, name, o = {}) => Object.assign({ k, name, score: 0, is_me: k === "me", done: false, judge: false, on: true }, o);
const FIVE = () => [P("me", "Anton"), P("l", "Lisa"), P("o", "Oskar"), P("i", "Ida"), P("n", "Nisse")];
const sview = (o = {}, me = {}) => Object.assign({ v: 1, now: new Date().toISOString(), id: R1, group_id: GID, game: "kort", phase: "lobby", round: 0, goal: 8, game_no: 1, pub: {}, closed: false,
  creator_k: "me", v554: 1, v557: 1, host_k: "me", host_away: false, min: 2, max: 16, reqs: [], watch: [], players: FIVE(),
  me: Object.assign({ k: "me", name: "Anton", score: 0, status: "in", seat: "play", hand: [], judge: false, mine: null, can_force: false }, me) }, o);
const PP = (k, name, o = {}) => Object.assign({ k, name, is_host: false, status: "in", in_game: true, score: 0, wins: 0, is_me: false, done: false, need: false, on: true }, o);
function pv(o = {}) {
  const me = Object.assign({ k: "a", name: "Anton", is_host: true, status: "in", in_game: true, score: 0, wins: 0, can_host: true }, o.me || {});
  const players = o.players || [PP("a", "Anton", { is_host: true }), PP("l", "Lisa"), PP("o", "Oskar")]; players.forEach((p) => { p.is_me = p.k === me.k; });
  return Object.assign({ v: 1, now: new Date().toISOString(), id: RID, code: "WXYZ", game: "imposter", phase: "lobby", round: 0, step: 0, game_no: 1, opts: {}, group_id: GID, closed: false,
    host_k: "a", host_name: "Anton", host_away: false, pub: {}, priv: {}, reqs: [], max: 16 }, o, { me, players });
}
const MEM = ["Anton", "Lisa", "Oskar", "Ida"].map((n, i) => ({ k: "k" + i, name: n, meriter: 9 - i, rank: 5 - i, joined_at: "2026-0" + (i + 1) + "-01T10:00:00Z", home_town: ["Ludvika", "Falun", "Mora", "Avesta"][i], is_chief: !i }));
async function open(browser, S = {}, o = {}) {
  const { ctx, page } = await ctxFor(browser, VP, Object.assign({ ua: ENG === "webkit" ? "ios" : undefined }, o));
  S.calls = S.calls || []; S.errs = []; page.on("pageerror", (e) => S.errs.push(e.message));
  await ctx.addInitScript(() => { window.__toasts = []; const go = () => new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.classList && n.classList.contains("toast")) window.__toasts.push(n.textContent); }))).observe(document.getElementById("toasts"), { childList: true });
    document.addEventListener("DOMContentLoaded", () => { if (document.getElementById("toasts")) go(); }); });
  await page.route(/rest\/v1\/rpc\/(spel_\w+|party_\w+|quiz_\w+|gissa_\w+|join_\w+|link_preview|group_now)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    if (S.dead && S.dead(fn, b)) return r.abort("internetdisconnected");
    S.calls.push([fn, b]);
    if (S[fn]) return J(r, S[fn](b));
    switch (fn) {
      case "spel_open": return J(r, sview({ game: b.p_game || "kort", group_id: b.p_group_id }));
      case "spel_state": return J(r, S.view ? S.view() : sview());
      case "spel_act": return J(r, b.p_act === "leave" ? { left: true } : S.view ? S.view() : sview());
      case "party_state": case "party_act": case "party_join": case "party_create": return J(r, S.pview ? S.pview() : pv());
      case "quiz_facts": return J(r, { v: 1, n: 4, members: MEM, live_n: 2, out: [], first: [], first_ok: false });
      case "quiz_more": return J(r, { v: 1, bars: [], spread: [], medals: [], days: [] });
      case "quiz_pool": return J(r, { v: 1, asked: [], quotes: [], own: [], mine_n: 0, max: 20 });
      case "quiz_asked_add": return J(r, { ok: true });
      case "group_now": return J(r, { v: 1, members: 4, out: [], last: null });
      case "spel_group": case "party_group": case "party_mine": case "spel_mine": return J(r, { room: null });
    }
    return r.fallback();
  });
  return { ctx, page };
}
const until = (page, fn, arg, ms = 15000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 100 }).then(() => true, () => false);
const txt = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((x) => x.textContent.replace(/\s+/g, " ").trim()).join(" | "), sel);
const cnt = (page, sel) => page.evaluate((s) => document.querySelectorAll(s).length, sel);
const click = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);
const shot = (page, n) => page.screenshot({ path: OUT + ENG + "-" + n + ".png" }).catch(() => {});
const room = (page, game) => page.evaluate(([g, id, gm]) => window.SPEL.play(g, { room: id, game: gm }), [G, R1, game]);
const names = (S, fn) => S.calls.filter((c) => c[0] === fn).map((c) => c[1]);

(async () => {
  const browser = await pw[ENG].launch(ENG === "chromium" && require("./env.js").CHROME ? { executablePath: require("./env.js").CHROME } : {});
  const part = async (id, fn) => { if (!ONLY.test(id)) return; try { await fn(); } catch (e) { ok(id + " no crash", false, String((e && e.stack) || e)); } };

  await part("R-38", async () => {
    for (const [g, re] of [["aldrig", /Gissa sen hur många/], ["hellre", /Gissa sen vad de flesta väljer/], ["quiz", /500–1000 poäng/]]) {
      const S = { view: () => sview({ game: g }) }, { ctx, page } = await open(browser, S); await boot(page);
      await room(page, g); await until(page, () => !!document.querySelector("#sp.sp-p-lobby .sp-how"));
      const t = (await txt(page, "#sp .sp-one")) + " " + (await txt(page, "#sp .sp-how"));
      ok("R-38 " + g + ": the lobby says the real rules, no penalty", re.test(t) && !/tar straffet|ta straffet|minsta sidan tar|öl genom/.test(t) && /Inga straff/.test(t), t);
      if (g === "quiz") ok("R-38 Gängkollen: no Straffpaket to pick", (await cnt(page, "#sp .sp-packs")) === 0 && !/Straffpaket/.test(await txt(page, "#sp .sp-body")));
      await shot(page, "38-" + g); await ctx.close();
    }
  });

  await part("R-39", async () => {
    const S = {}, { ctx, page } = await open(browser, S); await boot(page);
    // the map: "Ute" chip → Spel → a game = the lobby. 2 groups (the shared my_groups fixture: Ludvika Lager 3 out, Jobbet 0 out)
    await page.evaluate(() => window.PNIKV.open()); await until(page, () => !!document.querySelector("#sheet [data-gi-spel]")); await wait(page, 800);   // the sheet's own history entry lands first (a person is not faster)
    await click(page, "#sheet [data-gi-spel]");
    ok("R-39 'Spel' on the map opens the games at once, also with 2 groups", await until(page, () => !!document.querySelector("#sp.sp-hub .sp-card")));
    const h = await page.evaluate(() => ({ chips: [...document.querySelectorAll("#sp .sp-gchip")].map((b) => [b.textContent, b.getAttribute("aria-checked"), Math.round(b.getBoundingClientRect().height)]),
      ids: [...document.querySelectorAll("#sp .sp-cards > .sp-card")].map((c) => c.getAttribute("data-g")), t: document.querySelector("#sp .sp-gpick").textContent }));
    ok("R-39 the hub asks 'Vilken grupp?': the group that is out is picked, 44 px chips", /Vilken grupp\?/.test(h.t) && h.chips.length === 2 && /Ludvika Lager.*3 ute/.test(h.chips[0][0]) && h.chips[0][1] === "true" && h.chips[1][1] === "false" && h.chips.every((c) => c[2] >= 44), h);
    ok("R-39 order: Förfest, Skämskort, Imposter first", JSON.stringify(h.ids.slice(0, 3)) === JSON.stringify(["forfest", "kort", "imposter"]) && h.ids.length === 8, h.ids);
    await shot(page, "39-hub"); await click(page, '#sp .sp-card[data-g="kort"]');
    ok("R-39 3 taps from the map: the lobby is open (spel_open in the picked group)", (await until(page, () => !!document.querySelector("#sp.sp-p-lobby"))) && names(S, "spel_open").some((b) => b.p_group_id === GID && b.p_game === "kort"), names(S, "spel_open"));
    await page.evaluate(() => window.SPEL_UI.close()); await wait(page, 700);
    await page.evaluate((a) => window.SPEL.open({ id: a[0], name: "Ludvika Lager" }, { groups: [{ id: a[0], name: "Ludvika Lager", out: 3 }, { id: a[1], name: "Jobbet", out: 0 }] }), [GID, G2]);
    await until(page, () => !!document.querySelector("#sp .sp-gchip")); await click(page, '#sp .sp-gchip[data-gid="' + G2 + '"]'); await wait(page, 300);
    ok("R-39 another chip = the other group (bar title + the server is asked again)", /Jobbet/.test(await txt(page, "#sp .sp-top-t small")) && (await until(page, () => true)) && (await (async () => { await wait(page, 600); return names(S, "spel_group").some((b) => b.p_group_id === G2); })()));
    await click(page, '#sp .sp-card[data-g="imposter"]');
    ok("R-39 Imposter: no extra 'Så spelar ni' tap before the lobby", (await until(page, () => !!document.querySelector("#pt .pt-join"), null, 8000)) && names(S, "party_create").some((b) => b.p_group_id === G2 && b.p_game === "imposter"), names(S, "party_create"));
    ok("R-39 no page errors", S.errs.length === 0, S.errs);
    await ctx.close();
    // "Spela?": my check-in + two friends at the same bar
    const S2 = {}, o2 = await open(browser, S2); const at = (m) => new Date(Date.now() - m * 60e3).toISOString(), ci = (name, mine, m) => ({ bar_id: "n3472634175", bar_name: "Pitchers", lat: 60.14997, lng: 15.18679, name, is_mine: !!mine, is_friend: !mine, created_at: at(m) });
    let list = [ci("Anton", 1, 60), ci("Lisa", 0, 30)];
    await o2.page.route(/rest\/v1\/rpc\/live_checkins\b/, (r) => J(r, list)); S2.group_now = (b) => ({ v: 1, members: 4, out: b.p_group_id === G2 ? [{ name: "Lisa" }, { name: "Oskar" }] : [], last: null });
    await boot(o2.page); const feed = (l) => o2.page.evaluate((x) => { PN.s.checkins = x; window.GAMEINVITE._play(); }, l);
    await feed(list); await wait(o2.page, 1500);
    ok("R-39 'Spela?': not with one friend", !(await cnt(o2.page, "#gi-play")));
    list = list.concat([ci("Oskar", 0, 10)]); if (await o2.page.evaluate(() => !!(window.PN.popq && PN.popq._reset))) await o2.page.evaluate(() => PN.popq._reset());
    await feed(list); await until(o2.page, () => !!document.getElementById("gi-play"), null, 25000);
    const c = await txt(o2.page, "#gi-play");
    ok("R-39 'Spela?' when 3 of us are at the same bar: the names and the place", /Spela\?/.test(c) && /Lisa och Oskar är också på Pitchers/.test(c), c);
    await shot(o2.page, "39-spela-card"); await click(o2.page, "#gi-play .gi-ban-go"); await until(o2.page, () => !!document.querySelector("#sp .sp-gchip.on"));
    ok("R-39 Spela = the hub, with the group they are in picked", (await o2.page.evaluate(() => (document.querySelector("#sp .sp-gchip.on") || { getAttribute() {} }).getAttribute("data-gid"))) === G2);
    await o2.page.evaluate(() => window.SPEL_UI.close()); await wait(o2.page, 700); await feed(list); await wait(o2.page, 1200);
    ok("R-39 'Spela?' comes once per check-in", !(await cnt(o2.page, "#gi-play")));
    await o2.ctx.close();
  });

  await part("R-40", async () => {
    const S = {}, { ctx, page } = await open(browser, S); await boot(page);
    await page.evaluate(() => { const Q = window.QRCode; window.__qr = []; window.QRCode = function (el, o) { window.__qr.push(o.text); return new Q(el, o); }; window.QRCode.CorrectLevel = Q.CorrectLevel; });
    await page.evaluate((id) => window.PARTY.open({ room: id }), RID); await until(page, () => !!document.querySelector("#pt .pt-jg"));
    const qr = await page.evaluate(() => window.__qr);
    ok("R-40 party lobby: the QR code holds the group code AND the room code", qr.length > 0 && qr.every((u) => /[?&]join=ABC234&party=WXYZ/.test(u)), qr);
    ok("R-40 the lobby says what the scan does", /går med i Ludvika Lager/.test(await txt(page, "#pt .pt-jg")));
    await shot(page, "40-party-lobby"); await page.evaluate(() => window.PARTY_UI.close()); await wait(page, 700);
    await room(page, "kort"); await until(page, () => !!document.querySelector("#sp .sp-qr"));
    ok("R-40 a Spel lobby has a QR code too (?join=…&spel=1)", (await page.evaluate(() => window.__qr)).some((u) => /[?&]join=ABC234&spel=1/.test(u)), await page.evaluate(() => window.__qr));
    await ctx.close();
    // a new phone: scan → the welcome card joins the group → the room opens by itself
    for (const [q, kind] of [["party=WXYZ", "party"], ["spel=1", "spel"]]) {
      let member = false; const S2 = { party_join: () => pv({ me: { k: "g", name: "Gäst", is_host: false, can_host: false }, players: [PP("a", "Anton", { is_host: true }), PP("l", "Lisa"), PP("g", "Gäst")] }),
        spel_group: () => ({ room: { id: R1, game: "kort", phase: "lobby", n: 2, min: 3, is_in: false, v554: 1, names: ["Anton"], host_name: "Anton" } }),
        link_preview: () => ({ ok: true, kind: "join", name: "Ludvika Lager", members: 3, ute: 1, faces: [{ n: "Lisa" }] }), join_preview: () => ({ ok: true, name: "Ludvika Lager", members: 3, member, out: 1, faces: ["L"] }),
        join_group: () => { member = true; return { id: GID, name: "Ludvika Lager", code: "ABC234" }; } };
      const o = await open(browser, S2, { clean: true }); let order = [];
      await o.ctx.addInitScript(() => { try { localStorage.setItem("olnu.name", "Gäst"); localStorage.setItem("olnu.age18", "1"); localStorage.setItem("olnu.intro", "1"); } catch (e) {} });
      await o.page.route(/rest\/v1\/rpc\/my_groups\b/, (r) => J(r, member ? [{ id: GID, name: "Ludvika Lager", code: "ABC234", member_count: 4, active_count: 1 }] : []));
      await o.page.goto(BASE + "?join=ABC234&" + q);
      await o.page.waitForSelector(".jn-joinbtn", { timeout: 20000 }).catch(() => {}); await wait(o.page, 3500);
      const early = S2.calls.some((c) => c[0] === "party_join" || c[0] === "spel_open");
      await o.page.click(".jn-joinbtn").catch(() => {}); await until(o.page, () => window.JOIN._state().joined, null, 10000);
      await o.page.evaluate(() => { const b = document.querySelector(".jn-tomap") || document.querySelector(".jn-skip"); if (b) b.click(); });   // join.js closes the card by itself with the r-join hook
      const inn = await until(o.page, (k) => (k === "party" ? !!document.querySelector("#pt .pt-hello") : !!document.querySelector("#sp.sp-p-lobby")), kind, 25000);
      order = S2.calls.map((c) => c[0]).filter((f) => /join_group|party_join|spel_open/.test(f));
      ok("R-40 " + kind + ": a new phone scans, joins the group, then sits in the room", !early && inn && order[0] === "join_group" && order.length >= 2, { early, inn, order });
      await shot(o.page, "40-guest-" + kind); await o.ctx.close();
    }
    // an old link (only the room code) says what to do, no dead end
    const S3 = {}, o3 = await open(browser, S3); await o3.page.route(/rest\/v1\/rpc\/party_join\b/, (r) => r.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ code: "P0001", message: "not_member" }) }));
    await boot(o3.page); await o3.page.evaluate(() => window.PARTY.open({ code: "WXYZ" })); await until(o3.page, () => !!document.querySelector("#pt .pt-nomem"), null, 8000);
    ok("R-40 not in the group: 'Be värden visa QR-koden', not a list of games to host", /visa QR-koden/.test(await txt(o3.page, "#pt")) && !(await cnt(o3.page, "#pt .pt-gcard")));
    await o3.ctx.close();
  });

  await part("R-41", async () => {
    let dead = false, voted = null, guessed = null;
    const S = { dead: () => dead, view: () => sview({ game: "aldrig", phase: "vote", round: 1, v: voted ? 3 : 2, pub: { prompt: 3, t0: new Date().toISOString() }, players: FIVE().map((p) => Object.assign(p, { done: p.k === "me" && !!voted })) }, { mine: voted }) };
    const { ctx, page } = await open(browser, S);
    S.gissa_guess = (b) => { if (b.p_val != null) guessed = b.p_val; return { ok: true, g: guessed }; };
    S.spel_act = (b) => { if (b.p_act === "vote") voted = b.p_val; return S.view(); };
    await boot(page); await room(page, "aldrig"); await until(page, () => !!document.querySelector("#sp .sp-yn")); await wait(page, 400);
    ok("R-41 a good network: no line", !(await cnt(page, "#sp .gs-net")));
    dead = true; const t0 = Date.now();
    await click(page, "#sp .sp-y"); await until(page, () => !!document.querySelector("#sp .gg-guess"), null, 3000); await click(page, '#sp .gg-g[data-g="2"]');
    const bar = await until(page, () => { const b = document.querySelector("#sp .gs-net"); return !!b && /Dåligt nät, försöker igen/.test(b.textContent); }, null, 9000);
    let lie = false; while (Date.now() - t0 < 12000) { if (/Klart!/.test(await txt(page, "#sp .sp-body"))) lie = true; await wait(page, 500); }
    const t = await txt(page, "#sp");
    ok("R-41 12 s without network: 'Dåligt nät, försöker igen' on the screen", bar && /Dåligt nät/.test(t), t.slice(0, 200));
    ok("R-41 never 'Klart!' before the server has the answer; the answer is kept", !lie && /Skickar ditt svar/.test(t) && /sparat här/.test(t) && voted === null, t.slice(0, 300));
    await shot(page, "41-dead"); dead = false;
    const done = await until(page, () => /Klart!/.test((document.querySelector("#sp .gg-done") || {}).textContent || ""), null, 9000);
    ok("R-41 the network is back: the vote and the guess arrive by themselves, then 'Klart!'", done && voted === "y" && guessed === "2", { done, voted, guessed });
    ok("R-41 the line goes away", await until(page, () => !document.querySelector("#sp .gs-net"), null, 6000));
    await shot(page, "41-back"); await page.evaluate(() => window.SPEL_UI.close()); await wait(page, 600);
    // the quiz: a tap says "Skickar", not "Låst"
    let q = null; dead = false; const qv = () => sview({ game: "quiz", phase: "vote", round: 1, v: q ? 5 : 4, pub: { q: { q: "Vem?", o: ["Lisa", "Ida"] }, t0: new Date().toISOString(), qt: 20, dl: new Date(Date.now() + 20000).toISOString() } }, { mine: q });
    S.view = qv; S.spel_act = (b) => { if (b.p_act === "vote") q = b.p_val; return qv(); };
    await room(page, "quiz"); await until(page, () => !!document.querySelector("#sp .gk-o")); dead = true; await click(page, "#sp .gk-o"); await wait(page, 1500);
    const h = await txt(page, "#sp .sp-body"); dead = false;
    ok("R-41 Gängkollen: 'Skickar svar A' while it waits, 'Låst: svar A' when it is there", /Skickar svar A/.test(h) && !/Låst/.test(h) && (await until(page, () => /Låst: svar A/.test(document.querySelector("#sp .sp-body").textContent), null, 9000)) && q === "0", h.slice(0, 200));
    await page.evaluate(() => window.SPEL_UI.close()); await wait(page, 600);
    // a party room: the same line, the answer goes again
    let ans = null; const fl = () => pv({ game: "flocken", phase: "write", round: 1, v: ans ? 9 : 8, pub: { prompt: "Bästa glassen?", rounds: 7 }, priv: { mine: ans }, me: { k: "l", name: "Lisa", is_host: false, can_host: false }, players: [PP("a", "Anton", { is_host: true, need: true }), PP("l", "Lisa", { need: true, done: !!ans }), PP("o", "Oskar", { need: true })] });
    S.pview = fl; S.party_act = (b) => { if (b.p_act === "answer") ans = b.p_val; return fl(); };
    await page.evaluate((id) => window.PARTY.open({ room: id }), RID); await until(page, () => !!document.querySelector("#pt .pt-ta")); dead = true;
    await page.fill("#pt .pt-ta", "Päron"); await click(page, "#pt .pt-write .pt-go");
    const pb = await until(page, () => /Dåligt nät, försöker igen/.test((document.querySelector("#pt .gs-net") || {}).textContent || ""), null, 9000); await shot(page, "41-party"); dead = false;
    ok("R-41 party room: the line in words, and the answer arrives after the gap", pb && (await until(page, () => /Ditt svar: «Päron»/.test(document.querySelector("#pt").textContent), null, 9000)) && ans === "Päron", { pb, ans });
    ok("R-41 no page errors", S.errs.length === 0, S.errs); await ctx.close();
  });

  await part("R-42", async () => {
    const S = {}, { ctx, page } = await open(browser, S);
    await page.route(/rest\/v1\/rpc\/my_groups\b/, (r) => J(r, [])); await ctx.addInitScript(() => { localStorage.removeItem("olnu.ff"); }); await boot(page);
    await page.evaluate(() => window.SPEL.open(null)); await until(page, () => !!document.querySelector("#sp .sp-nog"));
    await until(page, () => !!window.FORFEST_CONTENT && !!(window.PN && PN.forfestKung && PN.gameshell), null, 15000); await wait(page, 800);
    const need = await page.evaluate(() => [...document.querySelectorAll("#sp .sp-card.sp-need")].map((c) => c.getAttribute("data-g")));
    ok("R-42 no group: the hub opens; only the 3 room games need a group", JSON.stringify(need.sort()) === JSON.stringify(["gissa", "kort", "quiz"]), need);
    await click(page, '#sp .sp-card[data-g="kort"]'); await wait(page, 300);
    ok("R-42 a game that needs a group says so, with a way on", /spelas i en grupp/.test(await txt(page, "#sp .sp-needbox")) && /Skapa grupp/.test(await txt(page, "#sp .sp-needbox")) && !names(S, "spel_open").length); await click(page, "#sp .sp-needbox .sp-ask-no");
    // the service worker keeps every js / css file of index.html (sw.js precache); it is blocked in tests, so the two styles are loaded here
    await page.evaluate(() => Promise.all(["forfest.css", "gameshell.css"].map((f) => { const n = document.querySelector('link[rel="x-lazy-css"][href*="' + f + '"]').getAttribute("href"); if (document.querySelector('link[rel="stylesheet"][href="' + n + '"]')) return 0;
      return new Promise((r) => { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = n; l.onload = l.onerror = r; document.head.appendChild(l); }); })));
    await ctx.setOffline(true);
    await click(page, '#sp .sp-card[data-g="forfest"]'); await wait(page, 250);
    ok("R-42 one tap: no mode question in the hub", !(await cnt(page, "#sp .sp-modebox")));
    ok("R-42 Förfest opens with no group and no network", await until(page, () => { const r = document.getElementById("ff"); return !!r && !r.hidden && !!r.querySelector(".ff-gob"); }, null, 8000));
    for (const n of ["Lisa", "Oskar"]) { await page.evaluate((x) => { document.querySelector("#ff .ff-inp").value = x; document.querySelector("#ff .ff-add button").click(); }, n); await wait(page, 100); }
    const st = await page.evaluate(() => ({ h: document.querySelector("#ff .ff-h1").textContent, more: document.querySelector("#ff .ff-more") && !document.querySelector("#ff .ff-more").open, sum: (document.querySelector("#ff .ff-more summary") || {}).textContent, modes: document.querySelectorAll("#ff .ff-mode").length }));
    ok("R-42 one name, one choice: 3 lägen on the screen, level + penalty folded with their value", st.h === "Förfest" && st.more === true && /Mellan/.test(st.sum) && st.modes === 3, st);
    await shot(page, "42-start"); await page.evaluate(() => window.FORFEST._guard(0)); await click(page, "#ff .ff-gob"); await wait(page, 300);
    for (let i = 0; i < 6; i++) { await click(page, "#ff .ff-next"); await wait(page, 60); }
    ok("R-42 'Avsluta' is in the game", /Avsluta/.test(await txt(page, "#ff .ff-top"))); await click(page, "#ff .ff-end"); await wait(page, 400);
    const e = await txt(page, "#ff .ff-card");
    ok("R-42 Avsluta = the summary now (cards, minutes), with Spela igen / Klart", /Leken är slut/.test(e) && /6 kort på \d+ min/.test(e) && /Spela igen/.test(e) && /Klart/.test(e), e);
    ok("R-42 an ended game is not offered as 'Fortsätt'", (await page.evaluate(() => localStorage.getItem("olnu.ffSave"))) === null);
    await shot(page, "42-summary"); await ctx.setOffline(false); ok("R-42 no page errors", S.errs.length === 0, S.errs); await ctx.close();
  });

  await part("R-43", async () => {
    const board = FIVE(); board[0].score = 3;
    const S = { view: () => sview({ phase: "end", round: 3, goal: 3, players: board, pub: { board, aborted: false } }) }, { ctx, page } = await open(browser, S); await boot(page);
    await room(page, "kort"); await until(page, () => !!document.querySelector("#sp .gs-podium")); await wait(page, 600);
    const r = await page.evaluate(() => ({ pods: document.querySelectorAll("#sp .gs-pod:not(.empty)").length, li: [...document.querySelectorAll("#sp .gs-li span")].map((s) => s.textContent), ti: document.querySelectorAll("#sp .gs-title").length }));
    ok("R-43 3-0-0-0-0: 1 on the podium + the 4 others in the list", r.pods === 1 && r.li.length === 4 && ["Lisa", "Oskar", "Ida", "Nisse"].every((n) => r.li.some((t) => t.includes(n))) && r.ti === 1, r);
    await shot(page, "43-end"); await ctx.close();
  });

  await part("R-44", async () => {
    const asked = [], started = [], own = []; let phase = "lobby", no = 1;
    const S = { view: () => sview({ game: "quiz", phase, game_no: no, round: phase === "lobby" ? 0 : 1, v: no * 10 + (phase === "lobby" ? 0 : 1), pub: phase === "lobby" ? {} : { q: { q: "?", o: ["a", "b"] }, t0: new Date().toISOString() } }),
      quiz_pool: () => ({ v: 1, asked: asked.slice(), quotes: [{ id: 7, k: "k1", name: "Lisa", body: "Bilen är vilse, inte jag" }], own: own.slice(), mine_n: own.length, max: 20 }),
      quiz_asked_add: (b) => { asked.unshift(...b.p_keys); return { ok: true }; }, quiz_own_add: (b) => { own.push({ id: 50, q: b.p_q, o: b.p_o, mine: true }); return { ok: true, id: 50 }; } };
    S.spel_act = (b) => { if (b.p_act === "start") { started.push(b.p_data.qs); phase = "vote"; } if (b.p_act === "lobby") { phase = "lobby"; no++; } return S.view(); };
    const { ctx, page } = await open(browser, S); await boot(page); await page.evaluate(() => localStorage.removeItem("olnu.quizAsked"));
    await room(page, "quiz"); await until(page, () => !!document.querySelector("#sp .gk-write")); await click(page, "#sp .gk-write"); await until(page, () => !!document.querySelector(".gk-sheet"));
    const fill = (sel, v) => page.evaluate(([s, x]) => { const e = document.querySelector(s); e.value = x; e.dispatchEvent(new Event("input", { bubbles: true })); }, [sel, v]);
    await fill(".gk-q", "Vad ska vi dricka nu då?"); await fill(".gk-r", "Bosse"); await fill(".gk-w", "Misse");
    ok("R-44 own question: a text that tells someone to drink is stopped", (await page.evaluate(() => document.querySelector(".gk-go").disabled)) && /säger åt någon att dricka/.test(await txt(page, ".gk-msg")), await txt(page, ".gk-msg"));
    await fill(".gk-q", "Vad heter Oskars katt?"); await shot(page, "44-own"); await click(page, ".gk-go"); await until(page, () => /Dina frågor \(1\)/.test((document.querySelector(".gk-sheet") || {}).textContent || ""));
    ok("R-44 own question: saved (quiz_own_add), and in my list", own.length === 1 && own[0].o[0] === "Bosse", own); await click(page, ".gk-close");
    for (let g = 0; g < 3; g++) {
      await until(page, () => !!document.querySelector("#sp.sp-p-lobby .gs-main:not([disabled])")); await click(page, "#sp .sp-foot .gs-main"); await until(page, () => !!document.querySelector("#sp.sp-p-vote")); await wait(page, 300);
      phase = "lobby"; no++; await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
    }
    const all = started.flat().map((q) => q.q);
    ok("R-44 three games in a row, 8 questions each: 0 repeats", started.length === 3 && all.length === 24 && new Set(all).size === 24, all);
    ok("R-44 'Vem sa det?' from Citatboken and the gang's own question came up", all.some((q) => /^Vem sa det\? ”Bilen är vilse/.test(q)) && all.includes("Vad heter Oskars katt?"), all);
    ok("R-44 each started game is remembered in the group (quiz_asked_add), and only q / o / a go to spel_act", asked.length === 24 && started.flat().every((q) => Object.keys(q).sort().join() === "a,o,q"), asked.length);
    ok("R-44 no page errors", S.errs.length === 0, S.errs); await ctx.close();
  });

  await part("R-45", async () => {
    const S = {}, { ctx, page } = await open(browser, S); await boot(page);
    await page.evaluate((g) => window.SPEL.open(g), G); await until(page, () => !!document.querySelector("#sp .sp-card"));
    const hub = await txt(page, "#sp .sp-cards"); ok("R-45 the hub says 'Värdens mobil mitt på bordet', never storskärm", /Värdens mobil mitt på bordet/.test(hub) && !/storskärm/i.test(hub) && !/Förfestläget|Kungaleken|Östra lägret/.test(hub), hub.slice(0, 300));
    await page.evaluate(() => window.SPEL_UI.close()); await wait(page, 600);
    await page.evaluate((id) => window.PARTY.open({ room: id }), RID); await until(page, () => !!document.querySelector("#pt .pt-pick"));
    ok("R-45 party lobby: Östra lägret is not there, 4 games", (await cnt(page, "#pt .pt-pg")) === 4 && !/Östra/.test(await txt(page, "#pt .pt-pick")));
    await page.evaluate(() => window.PARTY_UI.close()); await wait(page, 600);
    const res = { a: [{ k: "me", name: "Anton" }], b: [{ k: "o", name: "Oskar" }, { k: "l", name: "Lisa" }], pass: 0, gs: { v: 1, truth: "b", ng: 2, right: [{ k: "l", name: "Lisa", p: 1 }], wrong: [] } };
    S.view = () => sview({ game: "hellre", phase: "vote", round: 1, pub: { prompt: 4, t0: new Date().toISOString() } }); await room(page, "hellre"); await until(page, () => document.querySelectorAll("#sp .sp-two .gg-ab").length === 2);
    const ab = await page.evaluate(() => ({ ab: [...document.querySelectorAll("#sp .sp-two .gg-ab")].map((x) => x.textContent).join(""), tl: document.querySelector("#sp .gs-timer .gs-tl").getBoundingClientRect().left }));
    ok("R-45 Hellre: the options are marked A and B", ab.ab === "AB", ab); ok("R-45 the timer text is inside the margins (was x = 0)", ab.tl >= 12, ab);
    await page.evaluate(() => window.SPEL_UI.close()); await wait(page, 600);
    S.view = () => sview({ game: "hellre", phase: "result", round: 1, pub: { prompt: 4, res, rv: 0 } }); await room(page, "hellre"); await until(page, () => !!document.querySelector("#sp .gs-chips .gs-h"));
    const hx = await page.evaluate(() => { const h = document.querySelector("#sp .gs-chips .gs-h"); return getComputedStyle(h).textAlign; });
    ok("R-45 'Så svarade ni' stands on the left", hx === "left" || hx === "start", hx); await page.evaluate(() => window.SPEL_UI.close());
    ok("R-45 no page errors", S.errs.length === 0, S.errs); await ctx.close();
  });
  await browser.close();
  console.log("\nSUMMARY r-games-pw [" + ENG + "]: " + pass + " PASS, " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})();
