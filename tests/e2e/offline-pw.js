// lane offline (1 Jan 2027): nothing gets lost on a bad network. Real app, a small server that can be up, gone, overloaded or slow.
// usage: node offline-pw.js <port> [wk] [part,part…]    parts: cellar, nogps, slow, start, hemma, block, empty, never, down, voice, text
// Pictures: out/ui1-shots/offline (or SHOTS=<dir>). A pair: TAG=before with a server on the old code, TAG=after with the new code.
// The proven fault: 4 drinks logged in a cellar with no network: 1 arrives, 3 vanish without a word.
const H = require("./ds-helpers.js"), pw = require("playwright"), fs = require("fs"), { wait } = H;
const WK = process.argv.includes("wk"), ARG = process.argv.slice(2).filter((x) => x !== "wk");   // wk = WebKit, the engine of the iPhone
const PORT = ARG[0] || 8871, PARTS = (ARG[1] || (WK ? "voice,text" : "cellar,nogps,slow,start,hemma,block,empty,never,down,voice,text")).split(","), SHOTS = process.env.SHOTS || require("./env.js").OUT + "ui1-shots/offline" + (WK ? "-wk" : ""), TAG = process.env.TAG || "after";
let pass = 0, fail = 0; const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + (WK ? "[wk] " : "") + m + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 420))); c ? pass++ : fail++; };
const shot = async (p, n) => { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: SHOTS + "/" + n + "-" + TAG + ".png" }); };
const MIN = 60e3, J = (r, b, status) => r.fulfill({ status: status || 200, contentType: "application/json", body: JSON.stringify(b) });
const G = "11111111-2222-3333-4444-555555555555";

// the server has our real rules: one ÖL! / one Annat per 10 minutes, add_late_drinks (0567): same key = one add. t() = the clock of the phone.
async function server(page, o = {}) {
  const s = { net: o.net || "up", shift: 0, beers: o.beers | 0, others: 0, beerAt: 0, otherAt: 0, log: [], calls: [], keys: new Set(), slow: 0, blocked: [], walk: o.walk ? { v: 1, id: 7, live: true, n: 3, watching: 2, group_name: "Torsdagsgänget" } : null };
  const t = () => Date.now() + s.shift, iso = (ms) => new Date(ms).toISOString(), row = (kind, late) => s.log.push({ at: iso(t()), kind, bar: late ? null : "Pitchers", bar_id: null, area: null, ghost: false, type: null, beer: null, late: !!late });
  const wait10 = (at) => (at && t() - at < 10 * MIN ? Math.ceil((at + 10 * MIN - t()) / 1000) : 0), day = () => t() + 5 * 3600e3;
  const PINS = [["Oskar", 60.15124, 15.18797, 3], ["Lisa", 60.15205, 15.18059, 2], ["Ida", 60.14997, 15.18679, 1], [null, 60.1545, 15.196, 1], [null, 60.1462, 15.1801, 2]];
  const fn = {
    poll_v2: () => ({ v: 1, server_time: iso(t()), full: true, bbox: [59.5, 14.5, 60.8, 15.9], capped: false, pins_in_view: 5, live_total: 12, checkins: o.checkin ? [{ bar_id: "n3472634175", bar_name: "Pitchers", lat: 60.14997, lng: 15.18679, name: "Anton", is_mine: true, is_friend: false, created_at: iso(t() - 90 * MIN) }] : [],
      pins: PINS.filter((p) => !s.blocked.includes(p[0])).map((p, i) => ({ id: 5000 + i, lat: p[1], lng: p[2], beer_count: p[3], other_count: 0, precise: true, created_at: iso(t() - 40 * MIN), is_mine: false, is_friend: !!p[0], friend_name: p[0], skal_count: 0, i_skaled: false })),
      me: { id: 1, beer_count: s.beers, other_count: s.others, other_kind: null, hidden: false, ghost: false, expires_at: iso(day()), wait_seconds: wait10(s.beerAt), beer_at: s.beerAt ? iso(s.beerAt) : null, undo_until: null, undos_left: 3 } }),
    post_beer_v2: (b) => { const w = wait10(s.beerAt); if (!w) { s.beers++; s.beerAt = t(); row("beer"); } return { accepted: !w, wait_seconds: w, id: 1, lat: b.p_lat, lng: b.p_lng, beer_count: s.beers, drinks: s.beers + s.others, expires_at: iso(day()), undo_until: w ? null : iso(t() + 2 * MIN), undos_left: 3, hidden: !!b.p_hidden }; },
    post_other_v2: (b) => { const w = wait10(s.otherAt); if (!w) { s.others++; s.otherAt = t(); row(b.p_kind); } return { accepted: !w, wait_seconds: w, id: 1, lat: b.p_lat, lng: b.p_lng, beer_count: s.beers, other_count: s.others, drinks: s.beers + s.others, expires_at: iso(day()) }; },
    add_late_drinks: (b) => { const o = Object.values(b.p_others || {}).reduce((x, y) => x + y, 0), n = b.p_beers + o, was = s.keys.has(b.p_key);
      if (!was) { s.keys.add(b.p_key); s.beers += b.p_beers; s.others += o; for (let i = 0; i < b.p_beers; i++) row("beer", 1); Object.entries(b.p_others || {}).forEach(([k, c]) => { for (let i = 0; i < c; i++) row(k, 1); }); }
      return { ok: true, again: was, id: 1, added: n, beer_count: s.beers, other_count: s.others, drinks: s.beers + s.others, before: s.beers + s.others - n, expires_at: iso(day()), undo_until: iso(t() + 2 * MIN) }; },
    my_night_log: () => { const k = {}; s.log.forEach((x) => { k[x.kind] = (k[x.kind] || 0) + 1; }); return { v: 1, now: iso(t()), night: iso(day()), evening: iso(t()), tonight: true, source: "log", nights: [], items: s.log, stats: { drinks: s.log.length, logged: s.log.length, beers: s.beers, others: s.others, kinds: k, first_at: s.log[0] && s.log[0].at, last_at: s.log.length ? s.log[s.log.length - 1].at : null, bars: 1, checkins: 0, hours: [] } }; },
    walk_poll: () => ({ v: 1, mine: s.walk && s.walk.live ? s.walk : null, watching: [] }), walk_ping: () => s.walk, walk_end: () => { s.walk = Object.assign({}, s.walk, { live: false, end_reason: "home" }); return s.walk; },
    block_user: () => { s.blocked.push("Lisa"); return { ok: true, on: true, name: "Lisa", id: "x" }; },
  };
  await page.route(/supabase\.co\//, async (r) => {
    const m = r.request().url().match(/rpc\/(\w+)/), name = m ? m[1] : ""; let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    if (name && !/^(rpc_bundle2|pn_sync|pnlog_ingest)$/.test(name)) s.calls.push(name);
    if (s.net === "down") return r.abort("internetdisconnected");
    if (s.net === "504") return J(r, { code: "PGRST003", message: "timed out" }, 504);
    if (s.net === "fail" && name && !(o.keep || []).includes(name)) return J(r, { code: "", message: "upstream connect error" }, 502);
    if (fn[name]) { const d = fn[name](b); if (s.slow && /^post_/.test(name)) await new Promise((x) => setTimeout(x, s.slow)); return J(r, d).catch(() => {}); }
    return r.fallback();
  });
  return s;
}
async function open(browser, o = {}) {
  const { ctx, page } = await H.ctxFor(browser, { width: 390, height: 844 }, { checkin: !!o.checkin });   // not checked in = the tap asks "Var dricker du?"
  await ctx.addInitScript(([shift0]) => {   // a clock that the test can move: 15 minutes pass between two drinks
    const R = Date; let s = +(sessionStorage.getItem("__shift") || shift0); window.__move = (ms) => { s += ms; sessionStorage.setItem("__shift", String(s)); };
    function D(...a) { if (!new.target) return new R(R.now() + s).toString(); return Reflect.construct(R, a.length ? a : [R.now() + s], new.target); } Object.setPrototypeOf(D, R); D.prototype = R.prototype; Object.defineProperty(D, "now", { value: () => R.now() + s, writable: true, configurable: true }); window.Date = D;
    localStorage.setItem("olnu.logNote", "1"); localStorage.setItem("olnu.night", JSON.stringify({ count: 0, expires: D.now() + 5 * 3600e3, lastTap: 0 }));
  }, [0]);
  if (o.expired) await ctx.addInitScript(() => { if (sessionStorage.getItem("__exp")) return; sessionStorage.setItem("__exp", "1"); const a = JSON.parse(localStorage.getItem("olnu.auth")); a.expires_at = 1; a.expires_in = 0; localStorage.setItem("olnu.auth", JSON.stringify(a)); });   // opened after some hours: the key must be renewed first
  if (o.noGps) await ctx.addInitScript(() => { navigator.geolocation.getCurrentPosition = (a, e) => setTimeout(() => e && e({ code: 2, message: "no fix" }), 40); navigator.geolocation.watchPosition = () => 1; });
  const srv = await server(page, o), errs = []; page.on("pageerror", (e) => errs.push(e.message));
  if (o.noPlaces) await page.route(/127\.0\.0\.1:\d+\/places(\/|\.json)/, (r) => r.abort());
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.waitForFunction((dead) => window.__map && window.PN && PN.s && (dead || PN.s.firstLoadDone) && window.PNDS && PNDS._A && PNDS._A(), !!o.expired, { timeout: 30000 }).catch(() => console.log("slow start"));
  await page.evaluate(() => { window.__map.setView([60.1505, 15.1872], 15, { animate: false }); return window.OLNU_LAZY_NOW ? OLNU_LAZY_NOW() : null; });
  await wait(page, 4200);   // the calm window (js/calm.js) is over: a sheet opens at once
  await clean(page);
  return { ctx, page, srv, errs };
}
const clean = (page) => page.evaluate(() => { document.querySelectorAll("#toasts .toast,.pm-burst").forEach((t) => t.remove()); const s = document.getElementById("sheet"); if (s && !s.hidden) PNDS._A().closeSheet(); document.querySelectorAll(".sf-ov").forEach((x) => x.remove()); });
const line = (page) => page.evaluate(() => { const c = document.getElementById("x8-stale"); return c && !c.hidden && !c.classList.contains("x8-stale-out") ? c.textContent.trim() : ""; });
const toasts = (page) => page.evaluate(() => [...document.querySelectorAll("#toasts .toast")].map((t) => t.textContent.trim()).join(" | "));
const until = async (page, f, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await wait(page, 200); } return false; };
const move = async (page, srv, ms) => { srv.shift += ms; await page.evaluate((x) => window.__move(x), ms); };
const offline = async (ctx, srv) => { srv.net = "down"; await ctx.setOffline(true); }, online = async (ctx, srv) => { srv.net = "up"; await ctx.setOffline(false); };
const beer = async (page) => { await page.waitForFunction(() => { const b = document.getElementById("btn-beer"); return !b.disabled && !b.classList.contains("cooldown"); }, null, { timeout: 5000 }).catch(() => {});   // the button sees the moved clock within a second
  await page.evaluate(() => document.getElementById("btn-beer").click()); await wait(page, 700); };
const wine = async (page) => { await page.evaluate(() => document.getElementById("btn-other").click()); await wait(page, 700); await page.evaluate(() => { const b = document.querySelector('#sheet [data-kind="vin"]'); if (b) b.click(); }); await until(page, async () => /spara/.test(await toasts(page)), 8000); await wait(page, 300); };   // lane drinks: 5 s of "Ångra" first

(async () => {
  const browser = WK ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: require("./env.js").CHROME, args: ["--ignore-certificate-errors"] });
  const part = async (n, f) => { if (!PARTS.includes(n)) return; try { await f(); } catch (e) { ok(false, n + ": crash " + String(e && e.message).slice(0, 300)); } };

  await part("cellar", async () => {   // ÖL!, wine, ÖL!, ÖL! in a cellar with no network, 15 minutes between two drinks. Then up the stairs for 2 minutes.
    const { ctx, page, srv, errs } = await open(browser, { checkin: true });
    const t0 = Date.now() + srv.shift; await offline(ctx, srv);
    await beer(page); const first = await toasts(page); await shot(page, "01-cellar-first"); await clean(page);
    await move(page, srv, 15 * MIN); await wine(page); const second = await toasts(page); await clean(page);
    for (let i = 0; i < 2; i++) { await move(page, srv, 15 * MIN); await beer(page); await clean(page); }
    await wait(page, 600); const waits = await line(page); await shot(page, "02-cellar-waiting");
    ok(/Ölen är sparad/.test(first) && /drycker är sparade/.test(second), "cellar: each tap says that it is saved", { first, second });
    ok(/^4 drycker väntar på nät · data från \d\d:\d\d$/.test(waits), "cellar: the line says what waits", waits);
    await move(page, srv, 12 * MIN); await online(ctx, srv);
    const came = []; await until(page, async () => { const l = await line(page); if (l && came[came.length - 1] !== l) came.push(l); if (/kom fram/.test(l)) await shot(page, "03-cellar-arrived"); return /kom fram/.test(l); }, 15000);
    if (!came.some((x) => /kom fram/.test(x))) await shot(page, "03-cellar-arrived");
    await move(page, srv, 2 * MIN); await wait(page, 3000);
    ok(srv.beers === 3 && srv.others === 1, "THE FAULT: 3 beers and 1 wine from the cellar, 2 minutes of network: all 4 count, each once", { beers: srv.beers, others: srv.others, calls: srv.calls.filter((c) => /post_|late/.test(c)) });
    ok(came.some((x) => x === "4 drycker kom fram"), "cellar: then a check, '4 drycker kom fram'", came);
    await wait(page, 5500); ok((await line(page)) === "", "cellar: the line goes away by itself", await line(page));
    await clean(page); await page.evaluate(() => NIGHTLOG.open()); await wait(page, 1500); await shot(page, "04-cellar-min-kvall");
    const times = await page.evaluate(() => [...document.querySelectorAll("#sheet .nl-it .nl-t")].map((x) => x.textContent)), hm = (ms) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
    ok(times.length === 4 && [0, 15, 30, 45].every((m, i) => times[i] === hm(t0 + m * MIN) || times[i] === hm(t0 + m * MIN + 30e3)), "cellar: Min kväll shows the time of each tap", { times, want: [0, 15, 30, 45].map((m) => hm(t0 + m * MIN)) });
    ok(errs.length === 0, "cellar: no page errors", errs); await ctx.close();
  });

  await part("nogps", async () => {   // the same cellar, and the phone finds no place either (it said "Hittade inte din plats. Gå utomhus…")
    const { ctx, page, srv } = await open(browser, { noGps: true }); await offline(ctx, srv); await beer(page); const t = await toasts(page); await clean(page); await move(page, srv, 15 * MIN); await wine(page); await clean(page);
    await move(page, srv, 12 * MIN); await online(ctx, srv); await until(page, async () => srv.beers + srv.others === 2, 15000);
    ok(/^Ölen är sparad/.test(t) && srv.beers === 1 && srv.others === 1, "no GPS is no reason to lose a drink", { t, beers: srv.beers, others: srv.others }); await ctx.close();
  });

  await part("slow", async () => {   // the server answers after 20 s: the phone gives up after 15 s, the beer lands at 20 s. One beer, not two, not none.
    const { ctx, page, srv } = await open(browser, { checkin: true }); srv.slow = 20000; await beer(page);
    const kept = await until(page, async () => /sparad/.test(await toasts(page)), 20000); srv.slow = 0;
    ok(kept, "slow server: after 15 s the tap is kept, with words", await toasts(page));
    await wait(page, 6000); await page.evaluate(() => PN.refresh()); await wait(page, 2500);
    ok(srv.beers === 1 && (await page.evaluate(() => X8.count())) === 0, "slow server: the beer counts once", { beers: srv.beers, left: await page.evaluate(() => X8.count()) }); await ctx.close();
  });

  await part("start", async () => {   // the app is opened after some hours and our server does not answer, not even the sign-in. A beer. Then the server is back. Nobody taps "Försök igen".
    const { ctx, page, srv } = await open(browser, { checkin: true, expired: true, net: "down" }); await beer(page);
    const kept = await until(page, async () => /Ölen är sparad/.test(await toasts(page)), 9000); ok(kept, "start with no sign-in: the tap is kept after 5 s (it was 'Ansluter…' and then nothing)", await toasts(page));
    const said = await until(page, async () => /^Servern är nere\. 1 dryck är sparad\./.test(await line(page)), 15000); ok(said, "start with no sign-in: the line says what is wrong", await line(page)); await shot(page, "14-start-no-server");
    await clean(page); for (let i = 0; i < 40 && !(await page.evaluate(() => !!document.querySelector("#x8-stale .x8-retry"))); i++) { await move(page, srv, 31e3); await wait(page, 1200); }   // the client tries for 30 s, 4 times: the clock goes faster
    const red = await page.evaluate(() => [...document.querySelectorAll("#toasts .toast.err")].map((t) => t.textContent)), again = await page.evaluate(() => !!document.querySelector("#x8-stale .x8-retry")); ok(red.length === 0 && again, "start with no sign-in: no red box that stays; the line has 'Försök nu'", { red, again });
    srv.net = "up"; await page.evaluate(() => window.dispatchEvent(new Event("online"))); await until(page, async () => srv.beers === 1 && (await page.evaluate(() => X8.count())) === 0, 20000); await wait(page, 600);
    ok(srv.beers === 1 && (await page.evaluate(() => PN.s.authed && X8.count() === 0)), "the server is back: the app signs in by itself and the beer counts, once", { beers: srv.beers, line: await line(page) }); await ctx.close();
  });

  await part("hemma", async () => {   // Följ mig hem, a bad network, "Hemma"
    const { ctx, page, srv } = await open(browser, { walk: true }); await until(page, () => page.evaluate(() => { const b = document.getElementById("hf-banner"); return !!b && !b.hidden; }), 6000);
    srv.net = "down"; await page.evaluate(() => { const b = document.querySelector('#hf-banner [data-home]'); b.click(); }); await wait(page, 300);
    await page.evaluate(() => { const b = document.querySelector('#hf-banner [data-home][data-sure]'); if (b) b.click(); }); const card = () => page.evaluate(() => (document.querySelector(".hm1-card") || {}).textContent || ""); await until(page, async () => /Skicka sms/.test(await card()), 6000); await wait(page, 400);
    const a = { t: await card(), more: await toasts(page), line: await line(page), banner: await page.evaluate(() => !document.getElementById("hf-banner").hidden) }; await shot(page, "05-hemma-no-net");
    // lane fixhome (1 Jan 2027): the same facts on the ONE card of "Jag är hemma" (with "Ångra"), and no second message that says the opposite
    ok(/(Ingen kontakt med servern|Inget nät\. Gruppen vet det inte än)\. Håll appen öppen, eller skicka sms\./.test(a.t) && /Skicka sms/.test(a.t) && /Ångra/.test(a.t) && !a.more && !a.banner && /^Hemma väntar på nät/.test(a.line), "Hemma with no network: kept, said once, a text message as the way around, the sharing stops here", a);
    await clean(page); srv.net = "up"; await page.evaluate(() => PN.refresh()); await until(page, async () => srv.calls.filter((c) => c === "walk_end").length > 1 && srv.walk.live === false, 8000);
    let told = ""; await until(page, async () => !!(told = await page.evaluate(() => (/[^.]*vet att du är hemma/.exec(document.body.innerText) || [""])[0].trim())), 8000);   // my line, or the card of lane home
    ok(srv.walk.live === false && !!told, "Hemma: the network is back, the server knows, the person is told", { live: srv.walk.live, told }); await ctx.close();
  });

  await part("block", async () => {
    const { ctx, page, srv } = await open(browser); srv.net = "down"; const names = () => page.evaluate(() => PN.s.beers.map((b) => b.friend_name).filter(Boolean).sort().join());
    await page.evaluate((g) => SAFETY.block({ kind: "person", group: g, k: "0123456789abcdef", name: "Lisa" }), G); await wait(page, 400); await page.evaluate(() => [...document.querySelectorAll(".sf-card button")].find((b) => /^Blockera$/.test(b.textContent.trim())).click());
    const at = await names(); await until(page, async () => (await toasts(page)).length > 0, 4000); await wait(page, 400); const t = await toasts(page); await shot(page, "06-block-no-net");
    ok(at === "Ida,Oskar", "Blockera with no network: the person is gone from this phone in the same moment", at);
    ok(/^Lisa är dold för dig\. Blockeringen går igenom när du har nät\./.test(t), "Blockera: it says the truth (hidden here, blocked when there is a network)", t);
    await clean(page); srv.net = "up"; await page.evaluate(() => PN.refresh()); await until(page, () => srv.blocked.length > 0, 8000); await wait(page, 900);
    ok(srv.blocked.length === 1 && /Lisa är blockerad/.test(await toasts(page)) && (await names()) === "Ida,Oskar", "Blockera: sent when the network is back, and only then 'är blockerad'", { n: srv.blocked.length, t: await toasts(page), names: await names() }); await ctx.close();
  });

  await part("empty", async () => {   // every call fails (502), the map poll works: no sheet may say "nothing here", none may say "Laddar…" for ever
    const { ctx, page, srv } = await open(browser, { keep: ["poll_v2"], net: "fail", noPlaces: true });
    const LIST = [["blockerade", () => SAFETY.blocked(), /Du har inte blockerat någon/, ".sf-card"], ["inkorg", () => INBOX.open(), /Inget väntar på dig/, "#inv-pane-i"], ["event", () => EVSHEET.open(), /Inga event|Inget på gång/, "#sheet-body"],
      ["vänner", () => INVITE.openCreate({}), /Inga vänner än/, "#sheet-body"], ["tidigare", () => EVGROUP.allPast(), /Inga tidigare|inga event/i, "#sheet-body"], ["ställen", () => { PNDS._A().setLastLoc(61.9, 13.2); NEARPLACES.open({}); }, /Inga ställen inom/, "#sheet-body"],
      ["spår", () => GAMES.openMe(), /Laddar|Hämtar/, "#sheet-body"], ["helg", () => HELG.open(), /^…$/, "#hs-root"], ["gäng", (g) => GANG.openGang({ id: g, name: "Torsdagsgänget" }, "citat"), /Laddar|Hämtar/, "#sheet-body .gg"]];
    for (const [n, f, lie, sel] of LIST) {
      await clean(page); await wait(page, 450); await page.evaluate("(" + f.toString() + ")(" + JSON.stringify(G) + ")").catch((e) => console.log(n, String(e.message).slice(0, 160)));
      const txt = () => page.evaluate((s) => { const x = document.querySelector(s); return x ? x.innerText.replace(/\s+/g, " ").trim() : "?"; }, sel);
      await until(page, async () => /Försök igen/.test(await txt()), n === "ställen" ? 6000 : 9000); const s = await txt(); if (/blockerade|event|inkorg/.test(n)) await shot(page, { blockerade: "07-blockerade-failed", event: "08-event-failed", inkorg: "09-inkorg-failed" }[n]);
      ok(/Försök igen/.test(s) && !lie.test(s), "a failed load is not 'empty' and the wait ends: " + n, s.slice(0, 170));
    }
    await clean(page); await wait(page, 400);   // the bar card: the price
    await page.evaluate(() => { const b = BARS.byId("n3472634175"); PNDS._A().openBar(b); }); await until(page, () => page.evaluate(() => /Kunde inte hämta priset/.test((document.querySelector(".bi-info") || {}).textContent || "")), 9000);
    const price = await page.evaluate(() => (document.querySelector(".bi-info") || {}).textContent || ""); ok(/Kunde inte hämta priset/.test(price) && !/Laddar…/.test(price), "the bar card: 'Kunde inte hämta priset', not 'Laddar…' for ever", price.slice(0, 200));
    await page.evaluate(() => __map.closePopup()); await clean(page); await wait(page, 400);
    await page.evaluate(() => SAFETY.blocked()); await until(page, () => page.evaluate(() => /Försök igen/.test((document.querySelector(".sf-card") || {}).textContent || "")), 9000); srv.net = "up";   // "Försök igen" works
    await page.evaluate(() => { const b = document.querySelector(".sf-card .pn-st-a"); if (b) b.click(); }); await wait(page, 900); const good = await page.evaluate(() => document.querySelector(".sf-card").innerText); ok(/Du har inte blockerat någon/.test(good), "'Försök igen' asks again, and only a real answer says 'empty'", good.replace(/\s+/g, " ").slice(0, 120));
    await clean(page); await offline(ctx, srv); await wait(page, 300); await page.evaluate(() => { for (let i = PN.s.beers.length - 1; i >= 0; i--) if (PN.s.beers[i].friend_name) PN.s.beers.splice(i, 1); document.getElementById("live-count").click(); }); await wait(page, 900);
    const out = await page.evaluate(() => document.getElementById("sheet-body").innerText.replace(/\s+/g, " ")); await shot(page, "10-ute-nu-no-net"); ok(!/Ingen av dina vänner är ute/.test(out) && /Vi vet inte vilka som är ute just nu/.test(out), "Ute nu with no network: 'we do not know', never 'nobody is out'", out.slice(0, 200));
    // the same words on the other three places that said "nobody" / "not out" (found 1 Jan 2027 in the evening: 15 doors with and without network)
    await clean(page); await wait(page, 500); await page.evaluate(() => document.getElementById("btn-groups").click()); await until(page, () => page.evaluate(() => !!document.querySelector("#inv-pane-g .pn-out")), 6000); await wait(page, 400);
    const g = await page.evaluate(() => document.querySelector("#inv-pane-g .pn-out").innerText.replace(/\s+/g, " ")); await shot(page, "12-grupper-no-net"); ok(/Vi vet inte vilka som är ute/.test(g) && /Inget nät/.test(g) && !/Ingen ute/.test(g), "the row in Grupper with no network: 'we do not know'", g);
    const w = await page.evaluate(() => { const o = { out: false, home_town: "", key: "k", name: "Lisa" }, t = (f) => { try { return f(); } catch (e) { return "ERR " + e.message; } }; return { inv: t(() => INVITE._status(o)), near: t(() => NEAR._row(o, () => {}).textContent), card: t(() => PN.friendCard.away("")) }; });
    ok(!/Int' ute/.test(w.inv + w.near) && !/Inte ute/.test(w.card) && /Vet inte/.test(w.inv) && /Vet inte/.test(w.near) && /Vi vet inte/.test(w.card), "a friend in Vänner, in Hitta and on the card with no network: never 'not out'", w); await ctx.close();
  });

  await part("never", async () => {   // the app starts, and the server has never answered (the phone thinks that it has network): no "nobody is out", no "Räknar…" for ever
    const { ctx, page, srv } = await open(browser, { net: "fail" }); await until(page, () => page.evaluate(() => !!(PN.fill && PN.fill.bad("poll_v2", "live_beers"))), 20000); await clean(page);
    await page.evaluate(() => document.getElementById("live-count").click()); await wait(page, 900); const o = await page.evaluate(() => document.getElementById("sheet-body").innerText.replace(/\s+/g, " ")); await shot(page, "13-never-ute-nu");
    ok(/Vi vet inte vilka som är ute just nu/.test(o) && /Försök igen/.test(o) && !/Ingen av dina vänner/.test(o) && !/Räknar…/.test(o), "the server never answered: Ute nu says 'we do not know', with a button, and does not count for ever", o.slice(0, 260));
    await clean(page); await wait(page, 400); await page.evaluate(() => document.getElementById("btn-groups").click()); await until(page, () => page.evaluate(() => /Kunde inte|Försök igen/.test((document.getElementById("sheet-body") || {}).innerText || "")), 9000);
    const g = await page.evaluate(() => document.getElementById("sheet-body").innerText.replace(/\s+/g, " ")); await shot(page, "14-never-grupper"); ok(!/Ingen ute/.test(g) && /Försök igen/.test(g), "… and Grupper does not say 'nobody' either", g.slice(0, 260));
    await clean(page); await wait(page, 300); await page.evaluate(() => document.getElementById("live-count").click()); await wait(page, 500); srv.net = "up"; await page.evaluate(() => { const b = document.querySelector("#sheet-body .pn-st-a"); if (b) b.click(); });
    const back = await until(page, () => page.evaluate(() => /Oskar/.test(document.getElementById("sheet-body").innerText)), 12000); ok(back, "the server is back: 'Försök igen' brings the friends", await page.evaluate(() => document.getElementById("sheet-body").innerText.slice(0, 120))); await ctx.close();
  });

  await part("down", async () => {   // our page answers, the database does not (504 on everything)
    const { ctx, page, srv } = await open(browser, { beers: 2, checkin: true }); await page.evaluate(() => { X8._staleAfter = 0; X8._busy({ min: 1500, jit: 0 }); }); srv.net = "504"; await beer(page); await wait(page, 500); await clean(page);
    for (let i = 0; i < 6 && !/nere/.test(await line(page)); i++) { await page.evaluate(() => { const b = document.querySelector(".x8-retry"); if (b) b.click(); else PN.refresh(); }); await wait(page, 2200); }
    await until(page, () => page.evaluate(() => !!document.querySelector("#x8-stale .x8-retry")), 5000);   // with the button beside it the words have the least room
    const l = await line(page), q = await page.evaluate(() => { const c = document.getElementById("x8-stale"), r = c.getBoundingClientRect(), s = c.querySelector("span"); return { btn: !!c.querySelector(".x8-retry"), in: r.right <= innerWidth && r.left >= 0, cut: s.scrollWidth > s.clientWidth + 1 || s.scrollHeight > s.clientHeight + 1, h: Math.round(r.height) }; }); await shot(page, "11-server-down");
    ok(/^Servern är nere\. 1 dryck är sparad\./.test(l) && q.in && !q.cut, "the server is down: the app says it by itself, one line, nothing cut", { l, q });
    srv.net = "up"; await page.evaluate(() => { const b = document.querySelector(".x8-retry"); if (b) b.click(); else PN.refresh(); }); await until(page, async () => (await line(page)) === "", 15000);
    ok((await line(page)) === "" && srv.beers === 3, "the server is back: the line goes away by itself, the beer is counted", { l: await line(page), beers: srv.beers }); await ctx.close();
  });

  await part("voice", async () => {   // VoiceOver / TalkBack: one line for the pop-up texts, in its turn; only a failed act interrupts
    const { ctx, page } = await open(browser); const at = (id) => page.evaluate((x) => (document.getElementById(x) || {}).textContent || "", id), say = async (m, o) => { await clean(page); await page.evaluate(([m, o]) => PN.toast(m, o), [m, o]); await wait(page, 250); };
    const live = await page.evaluate(() => [document.getElementById("toasts").getAttribute("aria-live"), document.getElementById("live-count").getAttribute("aria-live"), document.getElementById("map").getAttribute("role")]);
    ok(live[0] === null && live[1] === null && live[2] === "region", "voice: #toasts and the number at the top do not speak by themselves, the map has a role", live);
    await say("\u{1F37B} Skål med Lisa!", { urgent: 1 }); ok((await at("say")) === "Skål med Lisa!" && (await at("say-now")) === "", "voice: a pop-up text waits for its turn, no emoji", await at("say"));
    await say("Kunde inte spara.", { err: true }); ok((await at("say-now")) === "Kunde inte spara.", "voice: a failed act is said at once", await at("say-now"));
    const roles = await page.evaluate(() => [...document.querySelectorAll("#toasts .toast")].map((t) => t.getAttribute("role"))); ok(roles.length > 0 && roles.every((r) => r === null), "voice: the text itself has no role (else it is read twice)", roles);
    await page.evaluate(() => { document.querySelectorAll("#toasts .toast").forEach((t) => t.remove()); NIGHTLOG.open(); }); await wait(page, 900); await page.evaluate(() => PN.toast("Sparat.", { ok: true, urgent: 1 })); await wait(page, 250);
    const box = await page.evaluate(() => { const r = document.getElementById("sheet-say").getBoundingClientRect(); return [r.width, r.height, document.getElementById("sheet").scrollHeight - document.getElementById("sheet").clientHeight]; });
    ok((await at("sheet-say")) === "Sparat." && box[0] <= 1 && box[2] <= 1, "voice: with a sheet open the words come inside the sheet, and the eye sees nothing of it", { t: await at("sheet-say"), box }); await ctx.close();
  });

  await part("text", async () => {   // the phone has bigger text: the sheets grow, nothing is cut. The normal size = today's app, to the pixel.
    const { ctx, page } = await open(browser); const set = (f) => page.evaluate((x) => (window.PN.textsize ? PN.textsize._set(x) : 1), f);
    const look = () => page.evaluate(() => { const b = document.getElementById("sheet-body"), sh = document.getElementById("sheet").getBoundingClientRect(); b.scrollTop = 1e6; const last = [...b.children].filter((e) => e.getClientRects().length).pop(), end = last.getBoundingClientRect().bottom; b.scrollTop = 0;
      const t = [...b.querySelectorAll("*")].filter((e) => e.children.length === 0 && e.textContent.trim() && e.getClientRects().length), out = t.filter((e) => { const r = e.getBoundingClientRect(); return r.right > sh.right + 1 && !e.closest("[class*=scroll],.chips,.hscroll"); }).map((e) => e.textContent.trim().slice(0, 20));
      return { side: b.scrollWidth - b.clientWidth, end: Math.round(end - sh.bottom), cw: b.clientWidth, out: out.slice(0, 4), all: t.slice(0, 40).map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width)].join(); }).join("|") }; });
    const SHEETS = [["Ta dig hem", () => document.getElementById("btn-taxi").click()], ["Min kväll", () => NIGHTLOG.open()], ["Grupper", () => document.getElementById("btn-groups").click()], ["Inställningar", () => document.getElementById("btn-settings").click()], ["Event", () => EVSHEET.open()], ["Ute nu", () => document.getElementById("live-count").click()]];
    for (const [n, f] of SHEETS) {
      await set(1); await clean(page); await wait(page, 500); await page.evaluate("(" + f.toString() + ")()"); await wait(page, 1900);
      const a = await look(), f1 = await set(1.35); await wait(page, 300); const b = await look(); if (n === "Ta dig hem") await shot(page, "12-large-text-ta-dig-hem"); if (n === "Inställningar") await shot(page, "13-large-text-profil");
      await set(1); await wait(page, 300); const c = await look();
      ok(f1 === 1.21 && Math.abs(a.cw / b.cw - f1) < 0.03 && b.side <= 1 && b.out.length === 0 && b.end <= 1, "big text: '" + n + "' grows, nothing is cut, the last row can be reached", { f: f1, wide: [a.cw, b.cw], side: b.side, end: [a.end, b.end], out: b.out });
      ok(a.all === c.all, "the normal size: '" + n + "' is the same to the pixel", a.all === c.all ? undefined : [a.all.slice(0, 120), c.all.slice(0, 120)]);
    }
    await clean(page); await page.evaluate(() => PNDS._A().openBar(BARS.byId("n3472634175"))); await wait(page, 2400);   // the bar card: the same height, bigger words, the last row can be reached
    const card = () => page.evaluate(() => { const p = document.querySelector(".leaflet-popup"), c = p.querySelector(".leaflet-popup-content"), m = c.querySelector("details[data-fold=mer]>summary"), b = p.getBoundingClientRect(); c.scrollTop = 1e6; const r = { wide: c.clientWidth, top: Math.round(b.top), side: c.scrollWidth - c.clientWidth, end: m ? Math.round(m.getBoundingClientRect().bottom - b.bottom) : null }; c.scrollTop = 0; return r; });
    const a = await card(), f1 = await set(1.35); await wait(page, 300); const b = await card(); await shot(page, "15-large-text-bar-card"); await set(1); await wait(page, 300); const c = await card();
    ok(f1 === 1.21 && Math.abs(a.wide / b.wide - f1) < 0.03 && b.side <= 1 && Math.abs(b.top - a.top) <= 2 && b.end <= 0, "big text: the bar card grows inside its height", { a, b }); ok(JSON.stringify(a) === JSON.stringify(c), "the normal size: the bar card is the same", c);
    await ctx.close();
  });

  await browser.close(); console.log("offline: " + pass + " pass, " + fail + " fail"); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL crash " + (e && e.stack || e)); process.exit(1); });
