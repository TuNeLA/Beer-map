// lane b0shell (games Wave B step 0, owner go 18 Dec, B11): the shared game shell (js/gameshell.js + gameshell.css) and the
// split of the game rooms into one file per game. Checks against mocked rooms (spel_* and party_* RPCs). Each check FAILS on
// the old code (big-update 3b3b7ee7: no PN.gameshell, ✕ + Avsluta in the top bar, a flat hub list, a text end screen).
// Screenshots (428x926): hub, lobby, reveal, results → $TEST_OUT/b0shell/.
// Usage: node b0shell-pw.js <port> [chromium|webkit]   (webkit = iPhone UA; locally PLAYWRIGHT_BROWSERS_PATH=/root/pw-wk)
const { ctxFor, boot, wait, GID } = require("./ds-helpers.js");
const pw = require("playwright");
const ENG = ({ wk: "webkit" })[process.argv[3]] || process.argv[3] || "chromium";
const OUT = require("./env.js").OUT + "b0shell/";
require("fs").mkdirSync(OUT, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
let pass = 0, fail = 0;
const ok = (n, c, i) => { console.log((c ? "PASS " : "FAIL ") + "[" + ENG + "] " + n, c ? "" : (i === undefined ? "" : JSON.stringify(i).slice(0, 400))); c ? pass++ : fail++; };
const G = { id: GID, name: "Ludvika Lager" };
const R1 = "5e1a0000-0000-4000-8000-0000000000b0", RID = "9a170000-0000-4000-8000-0000000000b0";
const VP = { width: 428, height: 926 };
const P = (k, name, o = {}) => Object.assign({ k, name, score: 0, is_me: k === "me", done: false, judge: false, on: true }, o);
function sview(o = {}, me = {}) {   // olnu_spel_view (0554 keys)
  return Object.assign({ v: 1, now: new Date().toISOString(), id: R1, group_id: GID, game: "kort", phase: "lobby", round: 0, goal: 5, game_no: 1, pub: {}, closed: false,
    creator_k: "me", judge_on: false, v554: 1, host_k: "me", host_away: false, min: 3, max: 10, reqs: [], watch: [],
    me: Object.assign({ k: "me", name: "Anton", score: 0, status: "in", seat: "play", hand: [], judge: false, mine: null, can_force: false }, me),
    players: [P("me", "Anton"), P("l", "Lisa"), P("o", "Oskar")] }, o);
}
const PP = (k, name, o = {}) => Object.assign({ k, name, is_host: false, status: "in", in_game: true, score: 0, wins: 0, is_me: false, done: false, need: false, on: true }, o);
function pv(o = {}) {   // olnu_party_view
  const me = Object.assign({ k: "a", name: "Anton", is_host: true, status: "in", in_game: true, score: 0, wins: 0, can_host: true }, o.me || {});
  const players = o.players || [PP("a", "Anton", { is_host: true }), PP("l", "Lisa"), PP("o", "Oskar")];
  players.forEach((p) => { p.is_me = p.k === me.k; });
  return Object.assign({ v: 1, now: new Date().toISOString(), id: RID, code: "WXYZ", game: "imposter", phase: "lobby", round: 0, step: 0, game_no: 1, opts: {},
    group_id: GID, closed: false, host_k: "a", host_name: "Anton", host_away: false, pub: {}, priv: {}, reqs: [], max: 16 }, o, { me, players });
}
async function open(browser, S, o = {}) {
  const { ctx, page } = await ctxFor(browser, VP, Object.assign({ ua: ENG === "webkit" ? "ios" : undefined }, o));
  await ctx.addInitScript(() => { window.__vib = []; try { navigator.vibrate = (p) => { window.__vib.push(p); return true; }; } catch (e) {} });
  S.calls = S.calls || [];
  await page.route(/rest\/v1\/rpc\/(spel_group|spel_open|spel_state|spel_act|party_mine|party_group|party_state|party_act|party_join)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1];
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    S.calls.push([fn, b]);
    if (S[fn]) return J(r, S[fn](b));
    switch (fn) {
      case "spel_group": return J(r, { room: null });
      case "spel_open": return J(r, sview({ game: b.p_game || "kort" }));
      case "spel_state": { const v = S.spel_open ? S.spel_open(b) : sview(); return J(r, b.p_v && b.p_v >= v.v ? { same: true, v: b.p_v } : v); }
      case "spel_act": return J(r, b.p_act === "leave" ? { left: true } : sview());
      case "party_mine": case "party_group": return J(r, { room: null });
      case "party_state": { const v = S.pview; return J(r, v && v.v === b.p_v ? { same: true, v: v.v } : v); }
      case "party_act": return J(r, S.pview);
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
const roomIn = (page, game) => page.evaluate(([g, id, gm]) => window.SPEL.play(g, { room: id, game: gm }), [G, R1, game || "kort"]);

(async () => {
  const browser = await pw[ENG].launch(ENG === "chromium" && require("./env.js").CHROME ? { executablePath: require("./env.js").CHROME } : {});
  try {
    /* 1. the hub follows the SYNTHESIS §1 line-up, grouped by how you play; Gissa gänget + Förfest = one card with modes */
    {
      const S = {};
      const { ctx, page } = await open(browser, S);
      await page.evaluate((g) => window.SPEL.open(g), G);
      await until(page, () => document.querySelectorAll("#sp .sp-card[data-g]").length > 5);
      await wait(page, 600);
      const ids = await page.evaluate(() => [...document.querySelectorAll("#sp .sp-cards > .sp-card[data-g]")].map((c) => c.getAttribute("data-g")));
      ok("hub order = the line-up (Gängkollen, Skämskort, Gissa gänget, Radarn, Flocken, Bluffen, Förfest; Kvällens lekar lives in Ikväll, blek T13-13)",
        JSON.stringify(ids) === JSON.stringify(["quiz", "kort", "gissa", "vagen", "flocken", "hatten", "forfest"]), ids);
      ok("Imposter stands on the page one time: among the games for one phone, and it asks 'one phone or all?' (reader games-b, 2 Jan 2027)", await page.evaluate(() => document.querySelectorAll('#sp [data-g="imposter"]').length === 1 && !!document.querySelector('#sp .sn-hub .sn-chip[data-g="imposter"]')));
      ok("hub: no own card for vem / aldrig / hellre / kung, Östra lägret parked (hidden)", !["vem", "aldrig", "hellre", "kung", "survivor", "spin", "duel"].some((g) => ids.includes(g)), ids);
      const grp = await txt(page, "#sp .sp-grp");
      // blek (T13-13): Kvällens lekar moved to Ikväll, so the "Hela kvällen" group is gone from the hub
      ok("hub: 3 group headings by how you play (no Hela kvällen: lekar live in Ikväll)", (await cnt(page, "#sp .sp-grp")) === 3 && /egna telefoner/.test(grp) && /storskärm/.test(grp) && /går runt/.test(grp) && !/Hela kvällen/.test(grp), grp);
      await shot(page, "1-hub");
      await page.evaluate(() => document.querySelector('#sp .sp-card[data-g="gissa"]').click()); await wait(page, 400);
      const modes = await page.evaluate(() => [...document.querySelectorAll("#sp .sp-modebox .sp-mode")].map((b) => b.getAttribute("data-g")));
      ok("Gissa gänget opens a mode pick: vem, aldrig, hellre", JSON.stringify(modes.sort()) === JSON.stringify(["aldrig", "hellre", "vem"]), modes);
      await shot(page, "1b-gissa-modes");
      await page.evaluate(() => document.querySelector('#sp .sp-modebox .sp-mode[data-g="vem"]').click());
      ok("a mode = the room game (spel_open p_game vem)", await until(page, () => true) && await (async () => { await wait(page, 1500); return S.calls.some((c) => c[0] === "spel_open" && c[1].p_game === "vem"); })(), S.calls.map((c) => c[0] + ":" + (c[1].p_game || "")));
      await page.evaluate((g) => { window.SPEL_UI.close(); }, G); await wait(page, 600);
      await page.evaluate((g) => window.SPEL.open(g), G); await until(page, () => !!document.querySelector('#sp .sp-card[data-g="forfest"]')); await wait(page, 400);
      await page.evaluate(() => document.querySelector('#sp .sp-card[data-g="forfest"]').click()); await wait(page, 400);
      const fm = await page.evaluate(() => [...document.querySelectorAll("#sp .sp-modebox .sp-mode")].map((b) => b.getAttribute("data-g")));
      ok("Förfest card covers Förfestläget + Kungaleken", JSON.stringify(fm) === JSON.stringify(["forfest", "kung"]), fm);
      await ctx.close();
    }
    /* 2. host lobby: one exit, rail, seats, "Starta med 3"; the game modules are loaded (one file per game) */
    {
      const S = {};
      const { ctx, page } = await open(browser, S);
      await roomIn(page); await until(page, () => !!document.querySelector("#sp.sp-p-lobby .gs-seats")); await wait(page, 500);
      const top = await page.evaluate(() => ({ back: !!document.querySelector("#sp .sp-top .sp-back"), x: !!document.querySelector("#sp .sp-top .sp-x"), stop: !!document.querySelector("#sp .sp-top .sp-stop"),
        rail: [...document.querySelectorAll("#sp .gs-rail .gs-rs")].map((r) => r.className), chip: (document.querySelector("#sp .gs-chip") || {}).textContent }));
      ok("T20-04 one exit: ‹ only (no ✕), no Avsluta in the lobby", top.back && !top.x && !top.stop, top);
      ok("phase rail: 4 steps, Lobby = now", top.rail.length === 4 && /now/.test(top.rail[0]), top.rail);
      ok("live chip says who is here ('3 här')", /3 här/.test(top.chip || ""), top.chip);
      const seats = await page.evaluate(() => [...document.querySelectorAll("#sp .gs-seat")].map((s) => s.textContent.replace(/\s+/g, " ").trim()));
      ok("T19-10 seats: avatar + name, värd for the host, redo for the others", seats.length === 3 && /Anton.*värd/.test(seats[0]) && /Lisa.*redo/.test(seats[1]), seats);
      const start = await txt(page, "#sp .sp-foot .sp-main");
      ok("T19-10/T19-14 host button 'Starta med 3' (sentence case, the count)", /Starta med 3/.test(start), start);
      const mods = await page.evaluate(() => ["kort", "vem", "aldrig", "hellre", "quiz", "kung"].filter((g) => !(window.PN && PN.spelGames && PN.spelGames[g])));
      ok("split: every Spel game has its module (PN.spelGames)", mods.length === 0, mods);
      const snd = await page.evaluate(() => { const b = document.querySelector("#sp.sp-p-lobby .gs-sound"); return b ? { p: b.getAttribute("aria-pressed"), t: b.textContent } : null; });
      ok("T19-01 the ONE sound toggle in the lobby, off by default", !!snd && snd.p === "false" && /Ljud av/.test(snd.t), snd);
      await shot(page, "2-lobby-host");
      await ctx.close();
    }
    /* 3. guest lobby: a waiting card that says who and what to do; no menu */
    {
      const S = { spel_open: () => sview({ host_k: "l", creator_k: "l", players: [P("l", "Lisa"), P("me", "Anton")] }) };
      const { ctx, page } = await open(browser, S);
      await roomIn(page); await until(page, () => !!document.querySelector("#sp.sp-p-lobby .gs-wait")); await wait(page, 300);
      const w = await txt(page, "#sp .sp-foot .gs-wait");
      ok("T19-13 guest lobby wait: 'Väntar på värden (Lisa)' + what to do", /Väntar på värden \(Lisa\)/.test(w) && /Läs hur man spelar/.test(w), w);
      ok("guest: no ⋯ menu", !(await vis(page, "#sp .sp-top .gs-menu-b")));
      const seats = await page.evaluate(() => [...document.querySelectorAll("#sp .gs-seat")].map((s) => s.className));
      ok("guest seats: 2 players + 1 dashed free seat (min 3)", seats.length === 3 && seats.filter((c) => /empty/.test(c)).length === 1, seats);
      await shot(page, "3-lobby-guest");
      await ctx.close();
    }
    /* 4. running room: host menu has Avsluta för alla; a soft timer in the answer phase */
    {
      const pick = (o, me) => sview(Object.assign({ phase: "pick", round: 1, pub: { round: 1, black: 3, pick: 1, judge_k: "o", judge_name: "Oskar", t0: new Date().toISOString() } }, o), Object.assign({ hand: [1, 2, 3, 4, 5, 6, 7] }, me));
      const S = { spel_open: () => pick() };
      const { ctx, page } = await open(browser, S);
      await roomIn(page); await until(page, () => !!document.querySelector("#sp.sp-p-pick .sp-hand")); await wait(page, 400);
      const tm = await page.evaluate(() => { const t = document.querySelector("#sp .gs-timer"); return t ? t.textContent : null; });
      ok("T19-04 soft timer in the answer phase ('Svara · 25 s')", !!tm && /Svara/.test(tm) && /\d+ s/.test(tm), tm);
      await page.evaluate(() => document.querySelector("#sp .gs-menu-b").click()); await wait(page, 200);
      const m = await page.evaluate(() => [...document.querySelectorAll("#sp .gs-menu:not([hidden]) button")].map((b) => b.textContent));
      ok("T20-04 host: ⋯ Meny holds 'Avsluta för alla' (.sp-stop)", m.some((t) => /Avsluta för alla/.test(t)) && (await cnt(page, "#sp .gs-menu .sp-stop")) === 1, m);
      await ctx.close();
      const S2 = { spel_open: () => pick({ host_k: "l", creator_k: "l" }) };
      const o2 = await open(browser, S2);
      await roomIn(o2.page); await until(o2.page, () => !!document.querySelector("#sp.sp-p-pick")); await wait(o2.page, 400);
      ok("T20-04 guest: no menu, no Avsluta", !(await vis(o2.page, "#sp .gs-menu-b")) && (await cnt(o2.page, "#sp .sp-stop")) === 0);
      await o2.ctx.close();
    }
    /* 5. results: points game = podium + fun titles + Kör igen / Byt spel; guest = a waiting card; poll game = calm */
    {
      const board = [P("me", "Anton", { score: 3 }), P("l", "Lisa", { score: 5 }), P("o", "Oskar", { score: 2 }), P("n", "Nisse", { score: 1 })];
      const end = (o) => sview(Object.assign({ phase: "end", round: 8, goal: 5, game_no: 2, players: board, pub: { board, aborted: false } }, o));
      const S = { spel_open: () => end() };
      const { ctx, page } = await open(browser, S);
      await roomIn(page); await until(page, () => !!document.querySelector("#sp.sp-p-end .gs-podium")); await wait(page, 900);
      const r = await page.evaluate(() => ({ hero: (document.querySelector("#sp .gs-hero") || {}).textContent, pods: [...document.querySelectorAll("#sp .gs-pod:not(.empty)")].map((p) => p.textContent),
        titles: [...document.querySelectorAll("#sp .gs-title")].map((t) => t.textContent), foot: [...document.querySelectorAll("#sp .sp-foot button")].map((b) => b.textContent), all: document.querySelector("#sp").innerText }));
      ok("T19-08 winner line 'Lisa vann!' + podium of 3 (2nd, 1st, 3rd)", /Lisa vann!/.test(r.hero) && r.pods.length === 3 && /Lisa/.test(r.pods[1]) && /Anton/.test(r.pods[0]), r);
      ok("T19-08 3 fun titles, none about drinks or penalties", r.titles.length === 3 && !r.titles.some((t) => /drick|öl|skyldig|straff|klunk/i.test(t)), r.titles);
      ok("the 4th player is in the list under the podium", /Nisse/.test(r.all), r.all.slice(0, 300));
      ok("host: 'Kör igen' + 'Byt spel'", r.foot.some((t) => /^Kör igen$/.test(t.trim())) && r.foot.some((t) => /Byt spel/.test(t)), r.foot);
      ok("haptic 'win' on the result (navigator.vibrate [20,40,20])", ENG === "webkit" || (await page.evaluate(() => (window.__vib || []).some((p) => Array.isArray(p) && p.join() === "20,40,20"))), await page.evaluate(() => window.__vib));
      await shot(page, "5-results-host");
      await page.evaluate(() => { const b = [...document.querySelectorAll("#sp .sp-foot .sp-main")].find((x) => /Kör igen/.test(x.textContent)); if (b) b.click(); }); await wait(page, 900);
      ok("Kör igen = spel_act 'lobby'", S.calls.some((c) => c[0] === "spel_act" && c[1].p_act === "lobby"), S.calls.filter((c) => c[0] === "spel_act").map((c) => c[1].p_act));
      await ctx.close();
      const S2 = { spel_open: () => end({ host_k: "l", creator_k: "l" }) };
      const o2 = await open(browser, S2);
      await roomIn(o2.page); await until(o2.page, () => !!document.querySelector("#sp.sp-p-end .gs-wait")); await wait(o2.page, 400);
      const w = await txt(o2.page, "#sp .sp-foot");
      ok("T19-13 guest end: 'Väntar på värden (Lisa)' + 'kör igen eller byt spel', no host buttons", /Väntar på värden \(Lisa\)/.test(w) && /kör igen eller byt spel/.test(w) && !(await vis(o2.page, "#sp .sp-foot .sp-main")), w);
      await shot(o2.page, "5b-results-guest");
      await o2.ctx.close();
      const S3 = { spel_open: () => end({ game: "vem" }) };
      const o3 = await open(browser, S3);
      await roomIn(o3.page, "vem"); await until(o3.page, () => !!document.querySelector("#sp.sp-p-end .gs-hero")); await wait(o3.page, 400);
      const t3 = await o3.page.evaluate(() => document.querySelector("#sp").innerText);
      ok("a poll game ends calm: no podium, no titles, no ranking, no 'mest skyldiga'", !(await vis(o3.page, "#sp .gs-podium, #sp .gs-title, #sp .sp-board")) && !/skyldig/.test(t3), t3.slice(0, 200));
      await o3.ctx.close();
    }
    /* 6. the staged reveal: a timeline on every phone, a host-driven step, reduced motion = all at once and still */
    {
      const S = {};
      const { ctx, page } = await open(browser, S);
      await roomIn(page); await until(page, () => !!(window.PN && PN.gameshell && document.querySelector("#sp .sp-body"))); await wait(page, 300);
      const BEATS = [{ k: "build", text: "Vem i gänget kommer först att somna på festen?" }, { k: "focus", kick: "Flest röster fick", name: "Oskar", sub: "Utmaning: 10 stjärnhopp" },
        { k: "bars", rows: [{ name: "Oskar", n: 3 }, { name: "Lisa", n: 1 }, { name: "Anton", n: 0 }] }, { k: "line", text: "Röstningen var nästan enig." },
        { k: "chips", title: "Så röstade ni", items: [{ from: "Anton", to: "Oskar" }, { from: "Lisa", to: "Oskar" }, { from: "Oskar", to: "Lisa" }, { from: "Nisse", to: "Oskar" }] }, { k: "react" }];
      const first = await page.evaluate((beats) => {
        // a stage of its own (a room poll redraw must not touch the demo); the look = a room body
        const body = document.createElement("div"); body.id = "b0demo";
        body.style.cssText = "position:fixed;inset:0;z-index:99999;overflow:auto;padding:24px 16px;background:var(--ds-bg);font-family:var(--ds-sans);color:var(--ds-text)";
        document.body.appendChild(body); window.__vib = [];
        const r = PN.gameshell.reveal({ key: "b0-test", beats, cls: "sp-reveal-demo" }); body.appendChild(r);
        return document.querySelectorAll(".sp-reveal-demo .gs-beat").length;
      }, BEATS);
      ok("reveal starts with the build-up only (1 beat)", first === 1, first);
      await until(page, () => document.querySelectorAll(".sp-reveal-demo .gs-beat").length === 6, null, 9000);
      const fin = await page.evaluate(() => ({ n: document.querySelectorAll(".sp-reveal-demo .gs-beat").length, focus: (document.querySelector(".sp-reveal-demo .gs-focus h2") || {}).textContent, vib: window.__vib }));
      ok("reveal plays every beat (build → focus → bars → line → chips → reactions)", fin.n === 6 && fin.focus === "Oskar", fin);
      ok("one haptic on the focus beat", ENG === "webkit" || fin.vib.some((p) => p === 18), fin.vib);
      await shot(page, "6-reveal");
      const redraw = await page.evaluate((beats) => { const b = document.getElementById("b0demo"); b.innerHTML = ""; b.appendChild(PN.gameshell.reveal({ key: "b0-test", beats })); return { n: b.querySelectorAll(".gs-beat").length, anim: b.querySelectorAll(".gs-beat.in").length }; }, BEATS);
      ok("a redraw (poll) keeps the reveal clock: all beats at once, no new animation", redraw.n === 6 && redraw.anim === 0, redraw);
      const host = await page.evaluate((beats) => { const b = document.getElementById("b0demo"); b.innerHTML = ""; b.appendChild(PN.gameshell.reveal({ key: "b0-step", beats, step: 1 })); return b.querySelectorAll(".gs-beat").length; }, BEATS);
      ok("host-driven: step 1 shows exactly 2 beats on every phone", host === 2, host);
      await ctx.close();
      const o2 = await open(browser, {}, { reducedMotion: "reduce" });
      await o2.page.emulateMedia({ reducedMotion: "reduce" });
      await roomIn(o2.page); await until(o2.page, () => !!(window.PN && PN.gameshell && document.querySelector("#sp .sp-body")));
      const rm = await o2.page.evaluate((beats) => { const b = document.querySelector("#sp .sp-body"); b.innerHTML = ""; b.appendChild(PN.gameshell.reveal({ key: "b0-rm", beats })); return { n: b.querySelectorAll(".gs-beat").length, anim: b.querySelectorAll(".gs-beat.in").length }; }, BEATS);
      ok("reduced motion: every beat at once, no animation class", rm.n === 6 && rm.anim === 0, rm);
      await o2.ctx.close();
    }
    /* 7. sound off by default (the one "Ljud" switch, olnu.mute); the shell toggle flips the same setting */
    {
      const { ctx, page } = await open(browser, {});
      await roomIn(page); await until(page, () => !!(window.PN && PN.gameshell));
      const s = await page.evaluate(() => { const S = PN.gameshell.sound, a = S.on(); const b = S.toggle(); document.body.appendChild(b); b.click(); const c = S.on(), m = localStorage.getItem("olnu.mute"); b.click(); return { a, c, m, d: S.on(), pressed: b.getAttribute("aria-pressed") }; });
      ok("sound: off by default; the toggle turns the app sound on and off (olnu.mute)", s.a === false && s.c === true && /0/.test(s.m) && s.d === false && s.pressed === "false", s);
      await ctx.close();
    }
    /* 8. party rooms use the same shell: one exit, ⋯ Meny, rail; player lobby seats + waiting card; end = results */
    {
      const S = { pview: pv({ phase: "clue", pub: { rk: null, turn_k: "l", turn_name: "Lisa", order: [] } }) };
      const { ctx, page } = await open(browser, S);
      await page.evaluate((id) => window.PARTY.open({ room: id }), RID);
      await until(page, () => !!document.querySelector("#pt .pt-top [aria-label='Meny']")); await wait(page, 300);
      const top = await page.evaluate(() => ({ btn: [...document.querySelectorAll("#pt .pt-top > button")].map((b) => b.getAttribute("aria-label")), rail: document.querySelectorAll("#pt .gs-rail .gs-rs").length,
        mods: ["imposter", "survivor", "hatten", "flocken", "vagen"].filter((g) => !(PN.partyGames && PN.partyGames[g])) }));
      ok("party top bar: one exit (‹ 'Stäng') + Meny, no ✕ text button", JSON.stringify(top.btn) === JSON.stringify(["Stäng", "Meny"]), top.btn);
      ok("party rail (4 steps) + every party game has its module", top.rail === 4 && top.mods.length === 0, top);
      await ctx.close();
      const S2 = { pview: pv({ me: { k: "l", name: "Lisa", is_host: false, can_host: false } }) };
      const o2 = await open(browser, S2);
      await o2.page.evaluate((id) => window.PARTY.open({ room: id }), RID);
      await until(o2.page, () => !!document.querySelector("#pt .pt-hello")); await wait(o2.page, 300);
      const lp = await o2.page.evaluate(() => ({ seats: document.querySelectorAll("#pt .gs-seat").length, w: (document.querySelector("#pt .gs-wait") || {}).textContent }));
      ok("party player lobby: shell seats + 'Väntar på värden (Anton)'", lp.seats === 3 && /Väntar på värden \(Anton\)/.test(lp.w || ""), lp);
      await o2.ctx.close();
      const ps = [PP("a", "Anton", { is_host: true, score: 4 }), PP("l", "Lisa", { score: 6 }), PP("o", "Oskar", { score: 1 })];
      const S3 = { pview: pv({ phase: "end", game: "flocken", players: ps, me: { k: "l", name: "Lisa", is_host: false, can_host: false }, pub: { winners: [{ k: "l", name: "Lisa" }] } }) };
      const o3 = await open(browser, S3);
      await o3.page.evaluate((id) => window.PARTY.open({ room: id }), RID);
      await until(o3.page, () => !!document.querySelector("#pt .gs-podium")); await wait(o3.page, 500);
      const e = await o3.page.evaluate(() => ({ pods: document.querySelectorAll("#pt .gs-pod:not(.empty)").length, w: (document.querySelector("#pt .gs-wait") || {}).textContent, t: document.querySelector("#pt").innerText }));
      ok("party player end: podium + 'Väntar på värden (Anton)'", e.pods === 3 && /Väntar på värden \(Anton\)/.test(e.w || "") && /DU VANN/.test(e.t), e);
      await shot(o3.page, "8-party-end");
      await o3.ctx.close();
    }
  } catch (e) { ok("no crash", false, String(e && e.stack || e)); }
  await browser.close();
  console.log("\nSUMMARY b0shell-pw [" + ENG + "]: " + pass + " PASS, " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})();
