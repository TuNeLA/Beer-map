// blek (I-164 Wave B, Kvällens lekar + Hemlig agent): docs/js/games.js + games-content.js against mocked RPCs (0565 shapes).
// T13-01 "Kvällens spår" (lek_feed: next crawl stop, bingo card, events, "Stämmer?"), T13-02 no mission that needs a drink log,
// T13-04 bingo claims ("Stämmer?", only counted squares make a line, untick by the ticker), T13-05 Hemlig agent back (no start
// button, auto text + group switch, faces vote, "Uppdrag klart"), T13-13 Ikväll row (GAMES.ikvRow). Server rules: supabase/tests/lek-0565.test.sql.
// Usage: node blek-pw.js <port> [chromium|wk]. Screenshots 428x926: $SHOTS (default tests/e2e/out/blek-shots).
const { ctxFor, boot, wait, GID } = require("./ds-helpers.js");
const pw = require("playwright");
const fs = require("fs");
const OUT = process.env.BLEK_SHOTS || require("./env.js").OUT + "blek-shots/";
const ENGINE = ["webkit", "wk"].includes(process.argv[3]) ? "webkit" : "chromium";   // wk = WebKit (iPhone UA; locally PLAYWRIGHT_BROWSERS_PATH=/root/pw-wk)
const J = (r, b, st) => r.fulfill({ status: st || 200, contentType: "application/json", body: JSON.stringify(b) });
const T0 = Date.now(), iso = (m) => new Date(T0 - m * 60e3).toISOString();   // stable times (a real server gives the same at each call)
let pass = 0, fail = 0;
const ok = (n, c, i) => { console.log(c ? "PASS" : "FAIL", "[" + ENGINE + "] " + n, c ? "" : (i === undefined ? "" : JSON.stringify(i).slice(0, 400))); c ? pass++ : fail++; };
const G = { id: GID, name: "Ludvika Lager" };
try { fs.mkdirSync(OUT, { recursive: true }); } catch (e) {}
const shot = (page, name) => page.screenshot({ path: OUT + ENGINE + "-" + name + ".png" });
const toastSpy = () => {
  window.__toasts = [];
  const go = () => new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.classList && n.classList.contains("toast")) window.__toasts.push(n.textContent); })))
    .observe(document.getElementById("toasts"), { childList: true });
  if (document.getElementById("toasts")) go(); else document.addEventListener("DOMContentLoaded", go);
};
const toasts = (page) => page.evaluate(() => window.__toasts || []);
const texts = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent.trim()), sel);

// game_poll: 4 missions given before 0565 (beer_type + skal_get need a drink log: never shown)
const POLL = () => ({ v: 1, night: iso(-300), me: { out: true, missions: [
  { slot: 1, id: "m001", kind: "checkin_bars", goal: 2, progress: 1, done: false },
  { slot: 2, id: "m088", kind: "beer_type", goal: 2, progress: 0, done: false },
  { slot: 3, id: "m029", kind: "skal_get", goal: 3, progress: 0, done: false },
  { slot: 4, id: "m017", kind: "skal_give", goal: 3, progress: 3, done: true, done_at: iso(30) }], done_n: 1, agent: [] },
  groups: [{ id: GID, name: G.name, crawl: null, bingo: { n: 80, ticks: 2, lines: 0 }, agent: { active: true }, agent_prev: null }] });
// lek_feed (0565 shape)
function FEED(o = {}) {
  const g = Object.assign({ id: GID, name: G.name,
    crawl: { id: 7, n: 4, done_n: 2, done: false, by: "Lisa", is_mine: false, next: { i: 2, name: "Pitchers", lat: 60.1497, lng: 15.1876 } },
    bingo: { card: [0, 1, 2, 3, 4, 5, 6, 7, 8], n: 80, need: 2, lines: 0, full: false, counted: [4],
      claims: [{ idx: 1, sq: 1, state: "wait", name: "Lisa", is_me: false, at: iso(3), yes: 1, no: 0, mine: null },
               { idx: 2, sq: 2, state: "wait", name: "Anton", is_me: true, at: iso(5), yes: 0, no: 0, mine: null },
               { idx: 4, sq: 4, state: "ok", name: "Oskar", is_me: false, at: iso(40), yes: 2, no: 0, mine: true }] },
    agent: { active: true, auto: true, is_me: false, at: iso(60) }, agent_prev: { voting: true, revealed: false, votes: 1, needed: 2, is_agent: false, voted: false }, agent_auto: true,
    events: [{ t: "tick", at: iso(3), idx: 1, sq: 1, state: "wait", name: "Lisa", is_me: false },
             { t: "tick", at: iso(5), idx: 2, sq: 2, state: "wait", name: "Anton", is_me: true },
             { t: "mission", at: iso(20), m: "m001", name: "Oskar", is_me: false },
             { t: "agent", at: iso(60) }] }, o);
  return { v: 1, night: iso(-300), now: new Date().toISOString(), groups: [g] };
}
const GROUP = () => ({ v: 1, crawl: null, bingo: { card: [0, 1, 2, 3, 4, 5, 6, 7, 8], n: 80, ticks: [{ idx: 4, name: "Oskar", is_me: false }], lines: 0 },
  agent: { active: true, is_me: false, by: "Anton" }, agent_prev: { voting: true, revealed: false, votes: 1, needed: 4, is_agent: false, my_vote: null },
  members: [{ k: "a", name: "Anton", is_me: true }, { k: "l", name: "Lisa", is_me: false }, { k: "o", name: "Oskar", is_me: false }], points: [] });

async function rpcs(page, S) {
  await page.route(/rest\/v1\/rpc\/(game_poll|game_group|lek_feed|tick_bingo|lek_bingo_check|lek_set_agent_auto|lek_agent_done|vote_agent|game_home|start_agent|evg_lek)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1];
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    S.calls.push([fn, b]);
    switch (fn) {
      case "game_poll": return J(r, S.poll ? S.poll() : POLL());
      case "game_group": return J(r, S.group ? S.group() : GROUP());
      case "lek_feed": return J(r, S.feed ? S.feed() : FEED());
      case "tick_bingo": return J(r, { ok: true, claim: !!b.p_on, state: b.p_on ? "wait" : "off", lines: 0, new_bingo: false, new_full: false, ticked: [4] });
      case "lek_bingo_check": return J(r, { ok: true, state: b.p_ok ? "wait" : "no", lines: 0, new_bingo: false, new_full: false, ticked: [4] });
      case "lek_set_agent_auto": return J(r, { ok: true, agent_auto: b.p_on });
      case "lek_agent_done": return J(r, { ok: true, done_at: new Date().toISOString() });
      case "vote_agent": return J(r, { ok: true, already: false, revealed: false });
      case "game_home": return J(r, { ok: true });
      case "evg_lek": return J(r, { people: [], ticks: [] });
    }
    return J(r, { ok: true });
  });
}
async function open(browser, S, o = {}) {
  const { ctx, page } = await ctxFor(browser, { width: 428, height: 926 }, { ua: ENGINE === "webkit" ? "ios" : undefined });
  await ctx.addInitScript(toastSpy);
  if (o.store) await ctx.addInitScript(() => { try { sessionStorage.setItem("olnu.store", "1"); } catch (e) {} });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await rpcs(page, S);
  await boot(page);
  await page.waitForFunction(() => window.GAMES && window.GAMES.state() === "on", null, { timeout: 20000 }).catch(() => {});
  await page.waitForFunction(() => window.GAMES_CONTENT && window.GAMES_CONTENT.bingo, null, { timeout: 15000 }).catch(() => {});
  return { ctx, page, errs };
}
const St = (o) => Object.assign({ calls: [] }, o || {});
const called = (S, fn) => S.calls.filter((c) => c[0] === fn);
// onPoll with the clock moved on (the feed's 60 s throttle); the map is idle (no sheet open)
const pollFeed = (page, ms) => page.evaluate((m) => { const D = Date.now; Date.now = () => D() + m; try { window.GAMES.onPoll(); } finally { Date.now = D; } }, ms);

// wait until a toast with this text has shown (max 30 s), then 1.5 s more: a second copy would show too
const seen = async (page, re) => { await page.waitForFunction((x) => (window.__toasts || []).some((t) => new RegExp(x[0], x[1]).test(t)), [re.source, re.flags], { timeout: 30000 }).catch(() => {}); await wait(page, 1500); };

(async () => {
  const browser = await pw[ENGINE].launch(ENGINE === "chromium" ? { executablePath: require("./env.js").CHROME, args: ["--ignore-certificate-errors"] } : {});
  try {
    /* ---------- 1. Kvällens spår (openMe) ---------- */
    {
      const S = St();
      const { ctx, page, errs } = await open(browser, S);
      await page.evaluate(() => window.GAMES.openMe()); await wait(page, 1500);
      const title = await page.evaluate(() => document.getElementById("sheet-title").textContent);
      ok("T13-01 the missions sheet is 'Kvällens spår'", /Kvällens spår/.test(title), title);
      ok("T13-01 the sheet asks lek_feed", called(S, "lek_feed").length >= 1, S.calls.map((c) => c[0]));
      const big = await texts(page, "#sheet-body .gm-tr-big");
      ok("T13-01 crawl card: 'Nästa: Pitchers'", big.some((t) => /Nästa: Pitchers/.test(t)), big);
      const k = await texts(page, "#sheet-body .gm-tr-k");
      ok("T13-01 crawl card: stop 3 of 4 · bingo card 0 lines 1 of 9", k.some((t) => /stopp 3 av 4/.test(t)) && k.some((t) => /Bingo · 0 rader · 1 av 9/.test(t)), k);
      const mini = await page.evaluate(() => [...document.querySelectorAll("#sheet-body .gm-tr-mini span")].map((s) => s.className));
      ok("T13-04 mini card: 1 counted + 2 waiting squares", mini.filter((c) => c === "on").length === 1 && mini.filter((c) => c === "wait").length === 2, mini);
      const ev = await texts(page, "#sheet-body .gm-tr-e .gm-tr-x");
      ok("T13-01 'I gruppen just nu': Lisa's tick, my tick, Oskar's mission, the agent", ev.length === 4 && /^Lisa bockade/.test(ev[0]) && /^Du bockade/.test(ev[1]) && /^Oskar klarade/.test(ev[2]) && /agent/i.test(ev[3]), ev);
      ok("T13-01 the agent event names nobody", !/Anton|Lisa|Oskar/.test(ev[3] || ""), ev[3]);
      const q = await page.evaluate(() => [...document.querySelectorAll("#sheet-body .gm-tr-e")].map((li) => li.querySelectorAll(".gm-tr-cb").length));
      ok("T13-04 'Stämmer?' buttons only on the other's waiting tick (not on mine)", q[0] === 2 && q[1] === 0, q);
      const ms = await texts(page, "#sheet-body .gm-m .gm-m-t");
      ok("T13-02 no mission that needs a drink log (beer_type, skal_get hidden): 2 missions", ms.length === 2, ms);
      const chip = await page.evaluate(() => window.GAMES.hudChipsHTML());
      ok("T13-02 HUD chip counts the shown missions only (1/2)", /1\/2/.test(chip), chip);
      await shot(page, "1-kvallens-spar");
      // tap "Stämmer"
      await page.evaluate(() => { const b = document.querySelector("#sheet-body .gm-tr-cb.yes"); if (b) b.click(); }); await wait(page, 1200);
      const ch = called(S, "lek_bingo_check");
      ok("T13-04 'Stämmer' from the feed = lek_bingo_check(group, 1, true)", ch.length === 1 && ch[0][1].p_idx === 1 && ch[0][1].p_ok === true && ch[0][1].p_group_id === GID, ch);
      const ts = await toasts(page);
      ok("one text pop-up for that tap", ts.filter((t) => /Tack/.test(t)).length === 1, ts);
      ok("no page errors", errs.length === 0, errs);
      await ctx.close();
    }

    /* ---------- 2. Bingo tab: claims ---------- */
    {
      const S = St();
      const { ctx, page, errs } = await open(browser, S);
      await page.evaluate((g) => window.GAMES.openGroup(g, "bingo"), G); await wait(page, 1800);
      const tabs = await texts(page, ".gm-tab");
      ok("tabs: Runda, Bingo, Agent (Sugen + Gissa cut; the agent is back)", tabs.length === 3 && tabs.some((t) => /Agent/.test(t)) && !tabs.some((t) => /Sugen|Gissa/.test(t)), tabs);
      const sq = await page.evaluate(() => [...document.querySelectorAll("#sheet-body .gm-sq")].map((b) => b.className.replace("gm-sq", "").trim()));
      ok("T13-04 squares: 1 counted (on), Lisa's claim waits, my claim waits (me)", sq[4] === "on" && sq[1] === "wait" && sq[2] === "wait me", sq);
      const w = await page.evaluate(() => (document.querySelectorAll("#sheet-body .gm-sq")[1].querySelector(".gm-sqw") || {}).textContent);
      ok("T13-04 a waiting square says who and 'väntar'", /Lisa · väntar/.test(w || ""), w);
      const chk = await texts(page, "#sheet-body .gm-tr-ev .gm-tr-x");
      ok("T13-04 'Att kolla' lists the others' waiting ticks only", chk.length === 1 && /Lisa/.test(chk[0]), chk);
      const hint = await page.evaluate(() => [...document.querySelectorAll("#sheet-body .gm-note")].map((e) => e.textContent).join(" | "));
      ok("T13-04 hint: a tick counts when 2 more say Stämmer", /2 till i gruppen säger/.test(hint), hint);
      await shot(page, "2-bingo-claims");
      // my claim: tap = take it back (p_on false)
      await page.evaluate(() => document.querySelectorAll("#sheet-body .gm-sq")[2].click()); await wait(page, 1200);
      let tb = called(S, "tick_bingo");
      ok("untick by the ticker: my waiting claim → tick_bingo(p_on false)", tb.length === 1 && tb[0][1].p_idx === 2 && tb[0][1].p_on === false, tb);
      // empty square: a claim + one toast
      await page.evaluate(() => document.querySelectorAll("#sheet-body .gm-sq")[0].click()); await wait(page, 1200);
      tb = called(S, "tick_bingo");
      const ts = await toasts(page);
      ok("an empty square: tick_bingo(p_on true) + 'väntar på att gruppen säger Stämmer'", tb.length === 2 && tb[1][1].p_on === true && ts.some((t) => /väntar på att gruppen/.test(t)), { tb, ts });
      // Oskar's counted square: no untick, the toast offers "Stämmer inte"
      await page.evaluate(() => { window.__toasts = []; document.querySelectorAll("#sheet-body .gm-sq")[4].click(); }); await wait(page, 800);
      const t2 = await page.evaluate(() => [...document.querySelectorAll("#toasts .toast")].map((t) => t.textContent));
      ok("a counted square of another: only Oskar can take it back, the toast offers 'Stämmer inte'", called(S, "tick_bingo").length === 2 && t2.some((t) => /Bara Oskar/.test(t) && /Stämmer inte/.test(t)), t2);
      ok("no page errors", errs.length === 0, errs);
      await ctx.close();
    }

    /* ---------- 3. Agent tab ---------- */
    {
      const S = St();
      const { ctx, page, errs } = await open(browser, S);
      await page.evaluate((g) => window.GAMES.openGroup(g, "agent"), G); await wait(page, 1800);
      const btns = await texts(page, "#sheet-body .gm-pane button");
      ok("T13-05 no 'Starta hemlig agent' button", !btns.some((t) => /Starta|Start secret/.test(t)), btns);
      const faces = await page.evaluate(() => [...document.querySelectorAll("#sheet-body .gm-face")].map((b) => [b.querySelector(".gm-av").textContent, b.querySelector(".gm-avn").textContent]));
      ok("T13-05 morning vote: faces (initial + name), not me", JSON.stringify(faces) === JSON.stringify([["L", "Lisa"], ["O", "Oskar"]]), faces);
      const notes = await page.evaluate(() => document.querySelector("#sheet-body .gm-pane").textContent);
      ok("T13-05 votes needed = the members who were out (feed 'needed' 2, not game_group's 'every member' 4)", /1\/2 har röstat/.test(notes) && /alla som var ute/.test(notes), notes.slice(0, 300));
      ok("T13-05 an auto agent shows no 'Startad av' name", !/Startad av/.test(notes), notes.slice(0, 300));
      const sw = await page.evaluate(() => { const b = document.querySelector("#sheet-body .gm-tr-sw"); return b ? [b.getAttribute("aria-checked"), b.textContent] : null; });
      ok("T13-05 group switch 'Hemlig agent i gruppen: På'", !!sw && sw[0] === "true" && /På/.test(sw[1]), sw);
      await shot(page, "3-agent-vote");
      await page.evaluate(() => document.querySelector("#sheet-body .gm-tr-sw").click()); await wait(page, 1200);
      const sa = called(S, "lek_set_agent_auto");
      ok("switch off = lek_set_agent_auto(group, false)", sa.length === 1 && sa[0][1].p_on === false && sa[0][1].p_group_id === GID, sa);
      await page.evaluate(() => document.querySelector("#sheet-body .gm-face").click()); await wait(page, 1000);
      const va = called(S, "vote_agent");
      ok("a face tap votes (vote_agent with the member key)", va.length === 1 && va[0][1].p_member === "l", va);
      ok("no page errors", errs.length === 0, errs);
      await ctx.close();
    }
    {
      // I am the agent: private card + "Uppdrag klart"
      const S = St({ group: () => Object.assign(GROUP(), { agent: { active: true, is_me: true, mission: 5 }, agent_prev: null }),
        feed: () => { const f = FEED(); f.groups[0].agent = { active: true, auto: true, is_me: true, mission: 5, done: false, at: iso(60) }; return f; } });
      const { ctx, page, errs } = await open(browser, S);
      await wait(page, 1500);
      await page.evaluate(() => window.GAMES.onPoll()); await wait(page, 500);   // the app's own first poll (CI: it comes early)
      ok("perf: no lek_feed in the sign-in burst (the first one waits 25 s)", called(S, "lek_feed").length === 0, S.calls.map((c) => c[0]));
      // R-20 (r-prof, 27 Dec): a line with a button that nobody tapped for waits for its turn (one pop-up at a time, a calm map)
      await page.evaluate(() => { window.__pj = []; const n = () => Math.round(performance.now());
        ["pointerdown","keydown","touchstart","wheel","click","pointerup"].forEach((e) => document.addEventListener(e, (x) => window.__pj.push([n(), e, x.isTrusted, (x.target && (x.target.id || x.target.className || x.target.tagName)) + ""]), true));
        const v = (e) => e && e.getClientRects().length && getComputedStyle(e).visibility !== "hidden";
        setInterval(() => window.__pj.push([n(), PN.popq.idle(), "in:" + PN.popq.inCtx(), "sheet:" + !document.getElementById("sheet").hidden, "act:" + (document.activeElement && (document.activeElement.id || document.activeElement.tagName)), "strip:" + !!(window.OLNU_STRIP && OLNU_STRIP.up()), "intro:" + !(document.getElementById("intro") || { hidden: true }).hidden, "vis:" + document.visibilityState, [...document.querySelectorAll(".leaflet-popup, .mapboxgl-popup, [role=dialog]:not(#sheet), [role=alertdialog]")].filter(v).map((e) => (e.id || e.className) + "|" + e.textContent.slice(0, 40))]), 2500); });
      await pollFeed(page, 61000); await seen(page, /hemlig agent i Ludvika Lager/i);
      const ts0 = await toasts(page); (await page.evaluate(() => window.__pj)).forEach((x) => console.log("STATE", JSON.stringify(x)));
      ok("T13-05 private role: the agent gets ONE toast with the mission", ts0.filter((t) => /hemlig agent i Ludvika Lager/i.test(t)).length === 1,
        { ts0, q: await page.evaluate(() => [PN.popq._state(), PN.popq._log.map((x) => x.t + " " + x.key.slice(0, 30) + " " + x.prio), [...document.querySelectorAll("#toasts > *")].map((e) => e.textContent.slice(0, 40))]) });
      await page.evaluate((g) => window.GAMES.openGroup(g, "agent"), G); await wait(page, 1800);
      const sec = await texts(page, "#sheet-body .gm-secret");
      ok("T13-05 the agent sees the secret card + 'Uppdrag klart'", sec.length === 1 && /Uppdrag klart/.test(sec[0]), sec);
      await shot(page, "4-agent-me");
      await page.evaluate(() => document.querySelector("#sheet-body .gm-agdone").click()); await wait(page, 1200);
      ok("'Uppdrag klart' = lek_agent_done(group)", called(S, "lek_agent_done").length === 1, S.calls.map((c) => c[0]));
      const mark = await texts(page, "#sheet-body .gm-secret .gm-done");
      ok("then: 'Du har sagt: uppdrag klart.'", mark.some((t) => /uppdrag klart/.test(t)), mark);
      ok("no page errors", errs.length === 0, errs);
      await ctx.close();
    }

    /* ---------- 4. Feed toasts + light poll + Ikväll row ---------- */
    {
      let n = 0;
      const S = St({ feed: () => { n++; const f = FEED(); if (n >= 2) f.groups[0].events.unshift({ t: "tick", at: iso(0), idx: 6, sq: 6, state: "wait", name: "Oskar", is_me: false });
        if (n >= 2) f.groups[0].bingo.claims.push({ idx: 6, sq: 6, state: "wait", name: "Oskar", is_me: false, at: iso(0), yes: 0, no: 0, mine: null }); return f; } });
      const { ctx, page, errs } = await open(browser, S);
      await wait(page, 1500);
      await pollFeed(page, 61000); await wait(page, 1500);
      const first = (await toasts(page)).filter((t) => /bockade/.test(t));
      ok("first feed of a session: old events give no toast storm (max 1, never my own)", first.length <= 1 && !first.some((t) => /^Du bockade/.test(t)), first);
      await page.evaluate(() => { window.__toasts = []; });
      // the map is idle and I am out tonight: onPoll asks the feed (60 s throttle → force the clock)
      const before = called(S, "lek_feed").length;
      await pollFeed(page, 200000); await seen(page, /Oskar bockade/);   // the toast queue shows one toast at a time (R-20: when the map is calm)
      ok("light poll: map idle + out tonight → lek_feed", called(S, "lek_feed").length === before + 1, called(S, "lek_feed").length);
      const ts = await toasts(page);
      ok("a new tick by Oskar → ONE toast 'Oskar bockade …' with a 'Stämmer?' action", ts.filter((t) => /Oskar bockade/.test(t) && /Stämmer\?/.test(t)).length === 1, ts);
      const row = await page.evaluate(() => { const r = window.GAMES.ikvRow((i, t, s, f) => { const b = document.createElement("button"); b.textContent = t + "|" + s + "|" + i; b.onclick = f; return b; }, (fn) => fn); return r ? r.textContent : null; });
      ok("T13-13 GAMES.ikvRow: 'Kvällens spår' row for the Ikväll menu", /^Kvällens spår\|Bingo, krogrunda/.test(row || ""), row);
      await page.evaluate(() => window.GAMES.markHome()); await wait(page, 600);
      ok("GAMES.markHome() → game_home (home mission with no drink)", called(S, "game_home").length === 1, S.calls.map((c) => c[0]));
      ok("no page errors", errs.length === 0, errs);
      await ctx.close();
    }
    {
      // nothing lives tonight and I am not out: no timed feed call (telem3 load rule)
      const S = St({ poll: () => { const p = POLL(); p.me.out = false; return p; },
        feed: () => { const f = FEED({ crawl: null, agent: null, agent_prev: null, events: [] }); f.groups[0].bingo.claims = []; return f; } });
      const { ctx, page } = await open(browser, S);
      await wait(page, 1200);
      const before = called(S, "lek_feed").length;
      await pollFeed(page, 61000); await wait(page, 1000);
      ok("light poll: nothing live + not out → no lek_feed call", called(S, "lek_feed").length === before, called(S, "lek_feed").length);
      await ctx.close();
    }

    /* ---------- 5. Store build ---------- */
    {
      const S = St();
      const { ctx, page } = await open(browser, S, { store: true });
      const st = await page.evaluate(() => !!window.OLNU_STORE);
      await page.evaluate(() => window.GAMES.openMe()); await wait(page, 1500);
      const ic = await page.evaluate(() => [...document.querySelectorAll("#sheet-body .gm-m .gm-m-e")].map((e) => e.textContent));
      ok("store build: no beer-glass icon on a skål mission", st && ic.length === 2 && !ic.some((t) => /\u{1F37B}|\u{1F37A}/u.test(t)), { st, ic });
      // bingo square 3 (bingoDrink) is never shown in a store build
      const sq = await page.evaluate(() => { const C = window.GAMES_CONTENT; return { drink: C.bingo[3], n: C.bingo.length }; });
      S.group = () => Object.assign(GROUP(), { bingo: { card: [3, 4, 24, 29, 34, 39, 0, 1, 2], n: 80, ticks: [], lines: 0 } });
      await page.evaluate((g) => window.GAMES.openGroup(g, "bingo"), G); await wait(page, 1800);
      const shown = await texts(page, "#sheet-body .gm-sq .gm-sqt");
      ok("store build: bingo squares about the bar are swapped (bingoDrink)", shown.length === 9 && !shown.includes(sq.drink), { shown, drink: sq.drink });
      ok("content: 80 bingo squares (T13-12: fewer repeats)", sq.n >= 80, sq.n);
      await ctx.close();
    }
  } catch (e) {
    console.log("FAIL [" + ENGINE + "] crash", e && e.stack ? e.stack.split("\n").slice(0, 3).join(" ") : e); fail++;
  } finally {
    await browser.close();
  }
  console.log(`SUMMARY blek-pw [${ENGINE}]: ${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})();
