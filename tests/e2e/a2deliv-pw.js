// a2deliv-pw.js — lane a2deliv (I-164 wave A, 18 Dec 2026): game invites arrive once, the host sees join requests, the phone
// stays awake. Findings: ops plan/games/t2 T15-01/03/07, T14-01/02/03, T18-01/02, T20-01. Each check FAILS on the old code
// (big-update eef559d2) and PASSES on the new; lines marked "(guard)" were right before. Server rules: supabase/tests/gamedeliv-0558.test.sql.
// The service worker push path (no double alert, no badge, pushsubscriptionchange): tests/unit/a2deliv-sw.test.mjs.
// Mocked Supabase. Usage: node a2deliv-pw.js <port> [chromium|wk]   (wk = WebKit, the iPhone engine)   env SHOTS=<dir>: pictures.
const pw = require("playwright");
const H = require("./ds-helpers.js");
const { wait, GID } = H;
const ENG = ({ wk: "webkit", webkit: "webkit" })[process.argv[3]] || "chromium", SHOTS = process.env.SHOTS || "";
let fails = 0, passes = 0;
const ok = (m, c, x) => { if (c) passes++; else fails++; console.log((c ? "PASS " : "FAIL ") + "[" + ENG + "] " + m, c || x === undefined ? "" : JSON.stringify(x).slice(0, 600)); };
const J = (r, b, st) => r.fulfill({ status: st || 200, contentType: "application/json", body: JSON.stringify(b) });
const RID = "5ec0c0de-0558-4aaa-8bbb-000000000001", PRID = "9a170000-0000-4000-8000-0000000005b1";
const shot = async (page, n) => { if (!SHOTS) return; require("fs").mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: SHOTS + "/" + ENG + "-" + n + ".png" }); };
const body = (r) => { try { return JSON.parse(r.request().postData() || "{}"); } catch (e) { return {}; } };
const until = (page, fn, arg, ms = 8000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 150 }).then(() => true, () => false);
const inv = (o = {}) => Object.assign({ id: 51, sys: "spel", group_id: GID, group_name: "Ludvika Lager", room: RID, code: null, game: "kort", host_name: "Anton",
  phase: "lobby", at: new Date().toISOString(), expires_at: new Date(Date.now() + 45 * 60e3).toISOString() }, o);
// a party view (olnu_party_view shape + 0555), copy of gmparty-pw.js pv()
const PP = (k, name, o = {}) => Object.assign({ k, name, is_host: false, status: "in", in_game: true, score: 0, wins: 0, is_me: false, done: false, need: false, on: true }, o);
function pv(o = {}) {
  const me = Object.assign({ k: "a", name: "Anton", is_host: true, status: "in", in_game: true, score: 0, wins: 0, can_host: true }, o.me || {});
  const players = o.players || [PP("a", "Anton", { is_host: true }), PP("l", "Lisa"), PP("o", "Oskar")];
  players.forEach((p) => { p.is_me = p.k === me.k; });
  return Object.assign({ v: 1, now: new Date().toISOString(), id: PRID, code: "WXYZ", game: "imposter", phase: "lobby", round: 0, step: 0, game_no: 1, opts: {},
    group_id: GID, closed: false, host_k: "a", host_name: "Anton", host_away: false, pub: {}, priv: {}, reqs: [], max: 16 }, o, { me, players });
}

async function phone(browser, S) {
  const { ctx, page } = await H.ctxFor(browser, { width: 390, height: 844 }, { checkin: false, ua: ENG === "webkit" ? "ios" : undefined });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await ctx.addInitScript(() => {
    // OS notices of the service worker (sw is blocked in tests): a fake registration counts close() per tag (T15-03)
    window.__closed = []; window.__ntf = [];
    const reg = { getNotifications: (o) => Promise.resolve(window.__ntf.filter((n) => !o || !o.tag || n.tag === o.tag)), addEventListener() {}, removeEventListener() {},
      update: () => Promise.resolve(), active: null, waiting: null, installing: null, scope: location.origin + "/" };
    try { if (navigator.serviceWorker) navigator.serviceWorker.getRegistration = () => Promise.resolve(reg); } catch (e) {}
    window.__mkNtf = (tag) => { window.__ntf.push({ tag, close() { window.__closed.push(tag); } }); };
    window.__toasts = [];
    const go = () => new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.classList && n.classList.contains("toast") && !n.classList.contains("pn-toast-out")) window.__toasts.push(n.textContent); })))
      .observe(document.getElementById("toasts"), { childList: true });
    if (document.getElementById("toasts")) go(); else document.addEventListener("DOMContentLoaded", go);
  });
  S.calls = S.calls || [];
  await page.route(/rest\/v1\/rpc\/(game_invite|game_invites_for_me|game_mutes_mine|game_mute|spel_group|party_group|party_mine|party_state|spel_open)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1], b = body(r);
    S.calls.push({ fn, b });
    if (fn === "game_invite") return J(r, S.announce || { ok: true, id: 61, n: 2 });
    if (fn === "game_invites_for_me") return J(r, { v: 2, list: S.list || [], reqs: S.reqs || [] });
    if (fn === "game_mute") { if (b.p_on != null) S.muted = !!b.p_on; return J(r, { ok: true, muted: !!S.muted }); }
    if (fn === "game_mutes_mine") return J(r, { v: 1, groups: S.muted ? [GID] : [] });
    if (fn === "spel_group") return J(r, { v: 1, room: S.spelRoom || null });
    if (fn === "party_group") return J(r, { v: 1, room: null });
    if (fn === "party_mine") return J(r, { room: S.partyMine || null });
    if (fn === "party_state") return J(r, S.view || pv());
    return r.fallback();
  });
  await H.boot(page);
  await page.waitForFunction(() => window.PN && window.PN.s && window.PN.s.authed, null, { timeout: 20000 }).catch(() => {});
  await page.evaluate(() => { if (window.PN.popq) window.PN.popq._reset(); if (window.PN.gameinvite && window.PN.gameinvite._reset) window.PN.gameinvite._reset(); });
  return { ctx, page, errs };
}
const calls = (S, fn) => S.calls.filter((c) => c.fn === fn);
// Close the sheet and wait until its step in the browser history has landed (popstate; 2 s at most). A game that opens before that is closed again by
// this late step: in WebKit (iPhone) 3 of 10 times. That is a fault of the app in a window of about 0.1-0.3 s; coord-r26 repairs it (R-64, one owner of Back).
const closeSheet = (page) => page.evaluate(() => new Promise((done) => {
  const c = document.getElementById("sheet-close"), s = document.getElementById("sheet"); if (!c || !s || s.hidden) { done(); return; }
  const end = () => setTimeout(done, 100); addEventListener("popstate", end, { once: true }); setTimeout(end, 2000); c.click();
}));
const popInfo = (page) => page.evaluate(() => { const e = document.querySelector("#toasts .gi-pop"); if (!e) return null;
  const b = e.querySelector(".btn:not(.gi-no)"), q = b ? b.getBoundingClientRect() : null, hit = q ? document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2) : null;
  return { t: (e.querySelector("span") || e).textContent, onTop: !!(hit && b && (hit === b || b.contains(hit))), hit: hit ? (hit.id || hit.className || hit.tagName) : null,
    z: getComputedStyle(document.getElementById("toasts")).zIndex, up: document.documentElement.className.indexOf("gi-up") >= 0 }; });

(async () => {
  const browser = await pw[ENG].launch(ENG === "chromium" ? { executablePath: require("./env.js").CHROME, args: ["--ignore-certificate-errors"] } : {});
  try {
    /* 1. T15-01: the invite pop-up is not stuck behind a waiting "social" pop-up, and it shows over a game room */
    {
      const S = {};
      const { ctx, page, errs } = await phone(browser, S);
      // the user types (not idle), so a social pop-up (medal news) waits for an idle map; the invite must not wait behind it
      await page.evaluate(() => { const i = document.createElement("input"); i.id = "fake-typing"; i.setAttribute("style", "position:fixed;top:0;left:0;width:10px;height:10px;opacity:.01"); document.body.appendChild(i); i.focus(); });
      await page.evaluate(() => { window.PN.popq.offer({ key: "medal-news", prio: "social", wait: 600000, show: () => window.PN.toast("3 nya medaljer", { calm: 1 }) }); });
      await page.evaluate(() => { const d = document.createElement("div"); d.id = "fake-room"; d.setAttribute("style", "position:fixed;inset:0;z-index:2150;background:rgb(10,15,28)"); document.body.appendChild(d); });
      await page.evaluate(() => window.__mkNtf("olnu-spel-5ec0c0de-0558-4aaa-8bbb-000000000001"));
      S.list = [inv()];
      await page.evaluate(() => window.PN.gameinvite.poll());
      await until(page, () => !!document.querySelector("#toasts .gi-pop"), null, 6000);
      const p = await popInfo(page);
      ok("T15-01: the invite pops up at once while the user types, although a social pop-up waits first (own prio 'live')", !!p && p.t === "Anton öppnade Skämskort" &&
        !(await page.evaluate(() => window.__toasts.some((t) => /3 nya medaljer/.test(t)))), { p, st: await page.evaluate(() => window.PN.popq._state()) });
      await page.evaluate(() => { const i = document.getElementById("fake-typing"); if (i) i.remove(); });
      // lane messages (1 Jan 2027): a box that comes takes no tap in its first 350 ms (pn-arm), so nobody hits it by mistake
      await until(page, () => !document.querySelector("#toasts .gi-pop.pn-arm"), null, 3000); const p2 = await popInfo(page);
      ok("T15-01: the pop-up is on top of a game room screen (Gå med can be tapped)", !!p2 && p2.onTop, p2);
      await shot(page, "popup-over-room");
      ok("T15-03: the OS notice of the same room is closed when the pop-up shows", await page.evaluate(() => window.__closed.indexOf("olnu-spel-5ec0c0de-0558-4aaa-8bbb-000000000001") >= 0), await page.evaluate(() => window.__closed));
      await page.evaluate(() => { const r = document.getElementById("fake-room"); if (r) r.remove(); });
      // 2. T14-03 / T15-01 net: the pop-up goes, a banner stays while the lobby is open
      await page.evaluate(() => { const e = document.querySelector("#toasts .gi-pop"); if (e) e.remove(); document.documentElement.classList.remove("gi-up"); });
      await page.evaluate(() => window.PN.gameinvite.poll());
      await until(page, () => !!document.getElementById("gi-ban"), null, 4000);
      const ban = await page.evaluate(() => { const b = document.getElementById("gi-ban"); if (!b) return null; const r = b.getBoundingClientRect(), go = b.querySelector(".gi-ban-go"), x = b.querySelector(".gi-ban-x");
        return { t: b.textContent, h: Math.round(r.height), go: go && Math.round(go.getBoundingClientRect().height), x: x && Math.round(x.getBoundingClientRect().width), bottom: Math.round(innerHeight - r.bottom) }; });
      ok("T14-03: a banner 'Anton väntar i Skämskort · Spel i Ludvika Lager · Gå med' stays on the map while the lobby is open", !!ban && /Anton väntar i Skämskort/.test(ban.t) && /Spel i Ludvika Lager/.test(ban.t) && ban.go >= 44 && ban.x >= 44, ban);
      await shot(page, "banner");
      await page.evaluate(() => { const x = document.querySelector("#gi-ban .gi-ban-x"); if (x) x.click(); });
      ok("T14-03: ✕ on the banner = gone for this room (guard on old code: there is no banner)", await page.evaluate(() => !document.getElementById("gi-ban")));
      S.list = [];
      // 3. mute: the 2nd "Inte nu" for one group offers "Tysta spel från Ludvika Lager?" → game_mute(group, true)
      await page.evaluate(() => window.PN.popq._reset());
      S.list = [inv({ id: 52, room: "5ec0c0de-0558-4aaa-8bbb-000000000002" })];
      await page.evaluate(() => window.PN.gameinvite.poll());
      await until(page, () => !!document.querySelector("#toasts .gi-pop .gi-no"), null, 6000);
      await page.evaluate(() => document.querySelector("#toasts .gi-pop .gi-no").click());
      await page.evaluate(() => window.PN.popq._reset());
      S.list = [inv({ id: 53, room: "5ec0c0de-0558-4aaa-8bbb-000000000003" })];
      await page.evaluate(() => window.PN.gameinvite.poll());
      await until(page, () => !!document.querySelector("#toasts .gi-pop .gi-no"), null, 6000);
      await page.evaluate(() => document.querySelector("#toasts .gi-pop .gi-no").click());
      await until(page, () => [...document.querySelectorAll("#toasts .toast")].some((t) => /Tysta spel från Ludvika Lager\?/.test(t.textContent)), null, 3000);
      const mq = await page.evaluate(() => { const t = [...document.querySelectorAll("#toasts .toast")].find((x) => /Tysta spel från/.test(x.textContent)); const b = t && t.querySelector("button"); if (b) b.click(); return t ? t.textContent : null; });
      await wait(page, 800);
      const mc = calls(S, "game_mute").filter((c) => c.b.p_on === true)[0];
      ok("T15-06: 2nd 'Inte nu' for a group → 'Tysta spel från Ludvika Lager?' → Tysta = game_mute(group, true)", !!mq && !!mc && mc.b.p_group === GID, { mq, mc });
      ok("T15-06: exactly one mute question, only after the 2nd 'Inte nu' (never automatic)", (await page.evaluate(() => window.__toasts.filter((t) => /Tysta spel/.test(t)).length)) === 1, await page.evaluate(() => window.__toasts));
      // 4. T14-02: a "Kör igen" invite over the night cap is never dropped silently (the host sees one line)
      S.announce = { ok: false, reason: "night_cap" };
      await page.evaluate((g) => window.PN.gameinvite.announce({ sys: "spel", group: g, room: "5ec0c0de-0558-4aaa-8bbb-000000000009", game: "kort" }), GID);
      await wait(page, 600);
      ok("T14-02: night_cap → the host sees 'Inbjudan skickades inte …' (no silent drop)", await page.evaluate(() => window.__toasts.some((t) => /Inbjudan skickades inte/.test(t))), await page.evaluate(() => window.__toasts));
      S.announce = null;
      ok("no page errors (1)", errs.length === 0, errs);
      await ctx.close();
    }

    /* 5. T14-01: the host sees join requests from the map (both systems) */
    {
      const S = {};
      const { ctx, page, errs } = await phone(browser, S);
      S.reqs = [{ sys: "party", room: PRID, code: "WXYZ", group_id: GID, group_name: "Ludvika Lager", game: "imposter", k: "n", name: "Nisse", at: new Date().toISOString() }];
      await page.evaluate(() => window.PN.gameinvite.poll());
      await until(page, () => [...document.querySelectorAll("#toasts .toast")].some((t) => /Nisse vill vara med i Imposter/.test(t.textContent)), null, 25000);   // popq: 10 s quiet after the start + one other line (8 s) can come first
      const pr = await page.evaluate(() => { const t = [...document.querySelectorAll("#toasts .toast")].find((x) => /Nisse vill vara med/.test(x.textContent)); return t ? { t: t.textContent, b: [...t.querySelectorAll("button")].map((b) => b.textContent) } : null; });
      ok("T14-01: party host on the map gets 'Nisse vill vara med i Imposter · Visa'", !!pr && pr.b.indexOf("Visa") >= 0, pr);
      await shot(page, "host-request-party");
      await page.evaluate(() => { const t = [...document.querySelectorAll("#toasts .toast")].find((x) => /Nisse vill vara med/.test(x.textContent)); if (t) t.remove(); window.PN.popq._reset(); });
      S.reqs = [{ sys: "spel", room: RID, code: null, group_id: GID, group_name: "Ludvika Lager", game: "kort", k: "k3", name: "Lisa", at: new Date().toISOString() }];
      await page.evaluate(() => window.PN.gameinvite.poll());
      await until(page, () => !!document.querySelector(".sp-reqpop"), null, 6000);
      const sr = await page.evaluate(() => { const e = document.querySelector(".sp-reqpop"); return e ? e.innerText.replace(/\s+/g, " ") : null; });
      ok("T14-01: Spel host on the map (no room screen, no session mark) gets 'Lisa vill vara med · Släpp in / Inte nu'", !!sr && /Lisa/.test(sr) && /Släpp in/.test(sr), sr);
      await page.evaluate(() => window.PN.gameinvite.poll()); await wait(page, 800);
      ok("T14-01: the same request pops up once (guard)", await page.evaluate(() => document.querySelectorAll(".sp-reqpop").length) <= 1);
      ok("no page errors (2)", errs.length === 0, errs);
      await ctx.close();
    }

    /* 6. T15-07: a tap on an old invite = "Spelet är slut", not the game picker */
    {
      const S = {};
      const { ctx, page, errs } = await phone(browser, S);
      await page.evaluate(([g, r]) => window.PN.gameinvite.route("/?mgame=" + g + "&room=" + r), [GID, RID]);
      await until(page, () => { const t = document.getElementById("sheet-title"); return !!t && /Spelet är slut/.test(t.textContent); }, null, 8000);
      const st = await page.evaluate(() => ({ t: (document.getElementById("sheet-title") || {}).textContent, b: document.getElementById("sheet-body") ? document.getElementById("sheet-body").innerText.replace(/\s+/g, " ") : "", spel: !!(window.SPEL_UI && window.SPEL_UI.isOpen && window.SPEL_UI.isOpen()) }));
      ok("T15-07: Spel push for a closed room → 'Spelet är slut' + Öppna spel (no hub, no room)", /Spelet är slut/.test(st.t || "") && /Öppna spel/.test(st.b) && !st.spel, st);
      await shot(page, "spelet-ar-slut");
      await closeSheet(page);
      await page.evaluate(() => window.PN.gameinvite.route("/?party=QQQQ"));
      await until(page, () => { const t = document.getElementById("sheet-title"); return !!t && /Spelet är slut/.test(t.textContent) && !document.getElementById("sheet").hidden; }, null, 8000);
      const pt = await page.evaluate(() => ({ t: (document.getElementById("sheet-title") || {}).textContent, pt: document.documentElement.classList.contains("pt-on") }));
      ok("T15-07: Party push for a code that is gone → 'Spelet är slut' (no party game picker)", /Spelet är slut/.test(pt.t || "") && !pt.pt, pt);
      // a live room still opens (guard)
      await closeSheet(page);
      S.spelRoom = { id: RID, game: "kort", phase: "lobby", round: 0, n: 2, names: ["Anton", "Ida"], is_in: false };
      const n0 = calls(S, "spel_open").length;
      await page.evaluate(([g, r]) => window.PN.gameinvite.route("/?mgame=" + g + "&room=" + r), [GID, RID]);
      await until(page, () => window.SPEL_UI && window.SPEL_UI.isOpen && window.SPEL_UI.isOpen(), null, 25000);
      for (let i = 0; i < 60 && calls(S, "spel_open").length <= n0; i++) await wait(page, 50);   // the screen opens first, its question to the server follows (3 s at most)
      ok("T15-07: a live room still opens straight in", calls(S, "spel_open").length > n0, { calls: calls(S, "spel_open"), open: await page.evaluate(() => !!(window.SPEL_UI && window.SPEL_UI.isOpen())), h: await page.evaluate(() => history.state) });
      ok("no page errors (3)", errs.length === 0, errs);
      await ctx.close();
    }

    /* 7. T20-01: the live game card is FIRST on the group page; "Spel" from the map (Min kväll); mute row in Om gruppen */
    {
      const S = { spelRoom: { id: RID, game: "kort", phase: "lobby", round: 0, n: 2, names: ["Anton", "Ida"], is_in: false, host_name: "Anton" } };
      const { ctx, page, errs } = await phone(browser, S);
      await H.clickJS(page, "#btn-groups");
      await until(page, () => !!document.querySelector("#sheet .gcard"), null, 8000);
      await page.evaluate(() => { const c = [...document.querySelectorAll("#sheet .gcard")].find((x) => /Ludvika Lager/.test(x.textContent)); if (c) c.click(); });
      await until(page, () => !!document.querySelector("#sheet .sp-gi.sp-live"), null, 10000);
      await wait(page, 800);
      const lay = await page.evaluate(() => {
        const top = (s) => { const e = document.querySelector(s); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return r.height ? Math.round(r.top) : null; };
        return { room: top("#sheet .sp-gi.sp-live"), t: (document.querySelector("#sheet .sp-gi.sp-live") || {}).innerText, name: top("#sheet .gmain"), inv: top("#sheet .pn-gp-inv"), code: top("#sheet .pn-gp-code"), now: top("#sheet .gpg-now"), chat: top("#sheet .gpg-chat"), spel: top("#sheet .sp-gi"), sheetTop: Math.round(document.getElementById("sheet-body").getBoundingClientRect().top) };
      });
      const below = [lay.now, lay.chat].filter((x) => x != null);
      ok("T20-01: the live game card is the first card on the group page (right under the head with Kod / Bjud in, above Gänget and the chat; top < 420 px)",
        lay.room != null && lay.name != null && lay.room > lay.name && below.length >= 2 && below.every((y) => lay.room < y) && lay.room < 420, lay);
      await shot(page, "group-live-first");
      // the "Spelinbjudningar" switch in Om gruppen (game_mute read on open)
      const mr = await page.evaluate(() => { const r = document.querySelector("#sheet .g-gmute"); return r ? { t: r.textContent, hidden: r.hidden, sw: (r.querySelector(".switch") || {}).getAttribute && r.querySelector(".switch").getAttribute("aria-checked") } : null; });
      ok("T15-06: Om gruppen has 'Spelinbjudningar' (switch on = not muted)", !!mr && /Spelinbjudningar/.test(mr.t) && !mr.hidden && mr.sw === "true" && calls(S, "game_mutes_mine").length >= 1 && !calls(S, "game_mute").length, { mr, mute: calls(S, "game_mute") });   // the read is game_mutes_mine (warm.js: a write name dirties the screen cache)
      await page.evaluate(() => { const s = document.querySelector("#sheet .g-gmute .switch"); if (s) s.click(); });
      await wait(page, 600);
      ok("T15-06: the switch off = game_mute(group, true)", calls(S, "game_mute").some((c) => c.b.p_on === true && c.b.p_group === GID), calls(S, "game_mute"));
      await page.evaluate(() => { const c = document.getElementById("sheet-close"); if (c) c.click(); });
      await wait(page, 600);
      // Spel from the map: the Min kväll sheet has one game and the button "Fler spel" (reader games-a, 2 Jan 2027; before: a row "Spel")
      const opened = await page.evaluate(() => !!(window.PNIKV && window.PNIKV.open && window.PNIKV.open()));
      await until(page, () => !!document.querySelector("#sheet [data-gi-spel]"), null, 5000);
      const row = await page.evaluate(() => { const r = document.querySelector("#sheet [data-gi-spel]"); return r ? { t: r.innerText.replace(/\s+/g, " "), h: Math.round(r.getBoundingClientRect().height) } : null; });
      ok("T20-01: the way to all games in Min kväll (the map's top-left chip): the button 'Fler spel', 44 px+", opened && !!row && /^(Fler|Alla) spel$/.test(row.t.trim()) && row.h >= 44, { opened, row });
      await shot(page, "min-kvall-spel");
      ok("no page errors (4)", errs.length === 0, errs);
      await ctx.close();
    }

    /* 8. T18-01 / T18-02: the wake lock helper + the party host toast */
    {
      const S = {};
      const { ctx, page, errs } = await phone(browser, S);
      const wl = await page.evaluate(async () => {
        if (!window.PN.wakelock) return { missing: true };
        let n = 0; const fake = { release() {}, addEventListener() {} };
        Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: () => { n++; return Promise.resolve(fake); } } });
        window.PN.wakelock._reset(); window.PN.wakelock.on("party", { note: true });
        await new Promise((r) => setTimeout(r, 100));
        const held = window.PN.wakelock.state().held;
        Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: () => Promise.reject(Object.assign(new Error("no"), { name: "NotAllowedError" })) } });
        if (window.PN.popq) window.PN.popq._reset();
        window.PN.wakelock._reset({ apple: false }); window.PN.wakelock.on("party", { note: true });
        await new Promise((r) => setTimeout(r, 300));
        const noteAndroid = window.__toasts.some((t) => /Skärmen kan somna/.test(t));
        window.PN.wakelock._reset({ apple: true }); window.PN.wakelock.on("party", { note: true });
        await new Promise((r) => setTimeout(r, 600));
        return { n, held, noteAndroid, failed: window.PN.wakelock.state().failed, toasts: window.__toasts.slice() };
      });
      ok("T18-02: PN.wakelock takes the screen lock for a room", !wl.missing && wl.n === 1 && wl.held === true, wl);
      ok("T18-02: lock refused (old iOS) → one line 'Skärmen kan somna. Sätt Autolås på Aldrig …' (iPhone only; Android: no line)", !wl.missing && wl.failed === "NotAllowedError" && !wl.noteAndroid && wl.toasts.some((t) => /Skärmen kan somna/.test(t)), wl);
      await page.evaluate(() => { window.PN.wakelock && window.PN.wakelock._reset(); });
      // the host's phone slept, the app reloaded, Lisa took over: the old host is told
      S.view = pv({ host_k: "l", host_name: "Lisa", me: { k: "a", is_host: false, can_host: false }, players: [PP("a", "Anton"), PP("l", "Lisa", { is_host: true }), PP("o", "Oskar")] });
      await page.evaluate((id) => { localStorage.setItem("olnu.party.host", id); window.__toasts.length = 0; window.PARTY.open({ room: id }); }, PRID);
      await until(page, () => window.__toasts.some((t) => /värd/.test(t)), null, 12000);
      const ht = await page.evaluate(() => window.__toasts.slice());
      ok("T18-02: back after a sleep / reload, no longer host → 'Du är inte värd längre. Lisa tog över.'", ht.some((t) => /Du är inte värd längre\. Lisa tog över\./.test(t)), ht);
      await shot(page, "party-host-moved");
      ok("no page errors (5)", errs.length === 0, errs);
      await ctx.close();
    }
  } catch (e) { ok("run without a crash", false, String(e && e.stack || e)); }
  await browser.close();
  console.log(`a2deliv: ${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})();
