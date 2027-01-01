// gminvite-pw.js — owner I-161 (17 Dec 2026: "I got NO invite when a friend started a group game"), review GR-01/05/17.
// docs/js/gameinvite.js + moments.js. Three phones on one mocked server (428x926, iPhone 13 Pro Max size):
//   host Anton opens a lobby → PN.gameinvite.announce() → game_invite + notify-group {event:"game", invite_id} (fast path);
//   member Lisa: the pop-up "Anton öppnade Skämskort · Gå med · Inte nu" comes with the next map poll (no own timer: perf gate),
//     tap Gå med = into the room (spel_open join), the same invite never pops up twice;
//   blocked Kalle: the server gives him no invite (0556 SQL test proves the rule); his phone asks and shows nothing;
//   deep link /?mgame=<group>&room=<room> (the push) = straight into the room (old code: the hub), params removed;
//   the group page room card shows Spel rooms too ("Spel · Skämskort", "Lobby – väntar på spelare").
// Old code: every check FAILS (no gameinvite.js: announce missing, no pop-up, no game_invites_for_me poll, deep link = hub).
// Mocked Supabase. Usage: node gminvite-pw.js <port> [chromium|wk]   (wk = WebKit, the iPhone engine)   env SHOTS=<dir>: pictures.
const pw = require("playwright");
const H = require("./ds-helpers.js");
const { wait } = H;
const ENG = ({ wk: "webkit", webkit: "webkit" })[process.argv[3]] || "chromium", SHOTS = process.env.SHOTS || "";
const BASE = `http://127.0.0.1:${process.argv[2] || 8793}/`;
let fails = 0, passes = 0;
const ok = (m, c, x) => { if (c) passes++; else fails++; console.log((c ? "PASS " : "FAIL ") + "[" + ENG + "] " + m, c || x === undefined ? "" : JSON.stringify(x).slice(0, 600)); };
const J = (r, b, st) => r.fulfill({ status: st || 200, contentType: "application/json", body: JSON.stringify(b) });
const GID = H.GID, RID = "5ec0c0de-0556-4aaa-8bbb-000000000001";
const shot = async (page, n) => { if (!SHOTS) return; require("fs").mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: SHOTS + "/" + ENG + "-" + n + ".png" }); };
const body = (r) => { try { return JSON.parse(r.request().postData() || "{}"); } catch (e) { return {}; } };

async function phone(browser, srv, who, o = {}) {
  const { ctx, page } = await H.ctxFor(browser, { width: 428, height: 926 }, { checkin: false, ua: ENG === "webkit" ? "ios" : undefined });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  // count every game pop-up that ever reaches the screen
  await ctx.addInitScript(() => {
    window.__giN = 0; window.__giLog = []; const seen = new WeakSet();   // distinct pop-up elements (a toast that waits and comes back = the same one)
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1 && n.classList.contains("gi-pop") && !n.classList.contains("pn-toast-out")) { /* pn-toast-out = the fade-out copy (pnds.js) */ window.__giLog.push(n.getAttribute("data-gi") + "@" + Math.round(performance.now())); if (!seen.has(n)) { seen.add(n); window.__giN++; } } })))
      .observe(document, { childList: true, subtree: true });
  });
  await page.route(/rest\/v1\/rpc\/(game_invite|game_invites_for_me|spel_open|spel_group)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1], b = body(r);
    srv.calls.push({ who, fn, b, t: Date.now() });
    if (fn === "game_invite") {
      const inv = { id: 41, sys: "spel", group_id: GID, group_name: "Ludvika Lager", room: RID, code: null, game: "kort", host_name: "Anton", phase: "lobby",
        at: new Date().toISOString(), expires_at: new Date(Date.now() + 45 * 60e3).toISOString() };
      srv.invites = [inv];
      return J(r, { ok: true, id: 41, n: 2, expires_at: inv.expires_at });
    }
    if (fn === "game_invites_for_me") return J(r, { v: 1, list: o.blocked || o.host ? [] : srv.invites });   // the server leaves Kalle and the host out (0556)
    if (fn === "spel_group") return J(r, o.live ? { v: 1, room: { id: RID, game: "kort", phase: "lobby", round: 0, n: 2, names: ["Anton", "Ida"], is_in: false } } : { v: 1, room: null });
    return r.fallback();
  });
  await page.route(/functions\/v1\/notify-group/, (r) => { srv.push.push({ who, b: body(r) }); return J(r, { sent: 1, failed: 0 }); });
  return { ctx, page, errs };
}
const giCalls = (srv, who, fn) => srv.calls.filter((c) => c.who === who && c.fn === fn);

(async () => {
  const browser = await pw[ENG].launch(ENG === "chromium" ? { executablePath: require("./env.js").CHROME, args: ["--ignore-certificate-errors"] } : {});
  const srv = { calls: [], push: [], invites: [] };
  try {
    const host = await phone(browser, srv, "host", { host: true }), mem = await phone(browser, srv, "lisa"), blk = await phone(browser, srv, "kalle", { blocked: true });
    await Promise.all([H.boot(host.page), H.boot(mem.page), H.boot(blk.page)]);
    await Promise.all([host, mem, blk].map((p) => p.page.waitForFunction(() => window.PN && window.PN.s && window.PN.s.authed, null, { timeout: 20000 }).catch(() => {})));

    // 1. the host opens a lobby (what spel.js / party.js call after their open RPC said ok)
    const t0 = Date.now();
    const an = await host.page.evaluate((a) => window.PN.gameinvite.announce({ sys: "spel", group: a.g, room: a.r, game: "kort" }), { g: GID, r: RID }).catch((e) => ({ err: String(e.message || e) }));
    await wait(host.page, 800);
    const gi = giCalls(srv, "host", "game_invite")[0];
    ok("host: announce → game_invite(group, 'spel', room, game) → ok", an && an.ok === true && gi && gi.b.p_group === GID && gi.b.p_sys === "spel" && gi.b.p_room === RID && gi.b.p_game === "kort", { an, gi });
    const pu = srv.push.find((x) => x.who === "host" && x.b.event === "game");
    ok("host: the push goes at once: notify-group {event:'game', invite_id: 41} (fast path, no queue)", !!pu && pu.b.invite_id === 41 && Object.keys(pu.b).length === 2, srv.push);

    // 2. Lisa gets the pop-up with the next map poll; Kalle (blocked) asks and gets nothing
    await mem.page.waitForSelector("#toasts .gi-pop", { timeout: 40000 }).catch(() => {});
    const dt = Math.round((Date.now() - t0) / 100) / 10;
    await wait(mem.page, 200);   // js/say.js writes the words for the voice a moment after the pop-up
    const pop = await mem.page.evaluate(() => { const e = document.querySelector("#toasts .gi-pop"); if (!e) return null;
      const r = e.getBoundingClientRect(), bs = [...e.querySelectorAll("button")].map((b) => { const q = b.getBoundingClientRect(); return { t: b.textContent, h: Math.round(q.height) }; });
      return { t: e.querySelector("span").textContent, bs, bottom: Math.round(window.innerHeight - r.bottom), said: document.getElementById("say").textContent }; });
    ok("Lisa: the pop-up '" + "Anton öppnade Skämskort" + "' with Gå med + Inte nu (44 px), seconds after the lobby opened: " + dt, !!pop && pop.t === "Anton öppnade Skämskort" &&
      pop.bs.length === 2 && pop.bs[0].t === "Gå med" && pop.bs[1].t === "Inte nu" && pop.bs.every((b) => b.h >= 44) && pop.said === "Anton öppnade Skämskort. Knappar: Gå med, Inte nu", pop);
    ok("Lisa: it came with a map poll within 35 s (ride the 30 s poll bundle; 0 extra requests)", !!pop && dt <= 35, { dt });
    await shot(mem.page, "popup");
    const kal = await blk.page.evaluate(() => ({ n: window.__giN, toasts: [...document.querySelectorAll("#toasts .toast")].map((x) => x.textContent) }));
    ok("Kalle (blocked): his phone asked game_invites_for_me and shows no pop-up", giCalls(srv, "kalle", "game_invites_for_me").length >= 1 && kal.n === 0, { kal, asks: giCalls(srv, "kalle", "game_invites_for_me").length });
    ok("host: no pop-up for the own game", await host.page.evaluate(() => window.__giN) === 0);

    // 3. tap Gå med = into the room (fallback until GM-spel exports PN.spel.openRoom: SPEL.play join = spel_open with no game)
    const n0 = giCalls(srv, "lisa", "spel_open").length;
    await mem.page.evaluate(() => { const b = document.querySelector("#toasts .gi-pop .btn:not(.gi-no)"); if (b) b.click(); });
    await mem.page.waitForFunction(() => window.SPEL_UI && window.SPEL_UI.isOpen && window.SPEL_UI.isOpen(), null, { timeout: 15000 }).catch(() => {});
    await wait(mem.page, 1500);
    const so = giCalls(srv, "lisa", "spel_open").slice(n0)[0];
    const inUi = await mem.page.evaluate(() => !!(window.SPEL_UI && window.SPEL_UI.isOpen && window.SPEL_UI.isOpen()));
    ok("Lisa: tap Gå med opens the room (spel_open of the group, join = no game switch)", !!so && so.b.p_group_id === GID && so.b.p_game == null && inUi, { so, inUi });
    await shot(mem.page, "joined");
    // one pop-up per invite: ask again, nothing new
    await mem.page.evaluate(() => window.PN.gameinvite && window.PN.gameinvite.poll());
    await wait(mem.page, 2500);
    ok("Lisa: the same invite never pops up twice", await mem.page.evaluate(() => window.__giN) === 1, await mem.page.evaluate(() => [window.__giN, window.__giLog]));
    for (const p of [host, mem, blk]) ok(p === host ? "host: no page errors" : p === mem ? "Lisa: no page errors" : "Kalle: no page errors", p.errs.length === 0, p.errs);
    await Promise.all([host.ctx.close(), mem.ctx.close(), blk.ctx.close()]);

    // 4. the push link (GR-17): /?mgame=<group>&room=<room> = straight into the live room, not the hub
    const dl = await phone(browser, srv, "deep", { live: true });
    await dl.page.goto(BASE + "?mgame=" + GID + "&room=" + RID);
    await dl.page.waitForFunction(() => window.SPEL_UI && window.SPEL_UI.isOpen && window.SPEL_UI.isOpen(), null, { timeout: 30000 }).catch(() => {});
    await wait(dl.page, 1500);
    const so2 = giCalls(srv, "deep", "spel_open")[0];
    const st = await dl.page.evaluate(() => ({ q: location.search, open: !!(window.SPEL_UI && window.SPEL_UI.isOpen && window.SPEL_UI.isOpen()) }));
    ok("deep link: opens the room (spel_group → spel_open join), not the hub", !!so2 && so2.b.p_group_id === GID && so2.b.p_game == null && st.open, { so2, st, calls: srv.calls.filter((c) => c.who === "deep").map((c) => c.fn) });
    ok("deep link: mgame + room removed from the address", !/mgame=|room=/.test(st.q), st);
    await shot(dl.page, "deeplink");
    // 5. the group page room card shows Spel rooms (was: Party only)
    const rc = await dl.page.evaluate(async (g) => { const b = window.MOMENTS.roomCard({ id: g, name: "Ludvika Lager" }); document.body.appendChild(b);
      await new Promise((r) => setTimeout(r, 1200)); return { t: b.isConnected ? b.textContent : "(removed)", hidden: b.hidden }; }, GID);
    ok("room card: 'Spel · Skämskort' + 'Lobby – väntar på spelare · 2 med'", /Spel · Skämskort/.test(rc.t) && /Lobby – väntar på spelare · 2 med/.test(rc.t) && !rc.hidden, rc);
    ok("deep link: no page errors", dl.errs.length === 0, dl.errs);
    await dl.ctx.close();
  } catch (e) { ok("run without a crash", false, String(e && e.stack || e)); }
  await browser.close();
  console.log(`gminvite: ${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})();
