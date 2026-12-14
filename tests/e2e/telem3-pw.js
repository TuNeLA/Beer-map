// telem3-pw.js — lane telem3 (13 Dec 2026; pintsnow-ops audit/logs2.md items 2, 3, 6, 9, 10, 12 + section 7 gaps 4-8).
// Mocked Supabase, 390 px. Chromium, and WebKit as an iPhone 13 Pro Max (the owner's phone). Usage: node telem3-pw.js <port> [part]
//  A  item 9: a click made by code (the iPhone haptic helper: hidden label + switch) logs no tap and no "set input";
//     the ÖL! switch overlay (input[data-haptic]) logs its button once
//  B  gap 5: a P0001 error gets a reason class from a fixed list (never the message text)
//  C  gap 4: net.fail keeps 2 per FUNCTION (a 2nd failing function is still seen)
//  D  gap 7: err.js has file + line + col + host; "Script error." is marked xo
//  E  gap 6: a sheet with an unknown title gets a stable key "#<class>" (sk), not "…"
//  F  gap 8: ver = "<git sha7>/<stamp hash>"
//  G  item 2: the real app holds the onboarding steps (ob.*) until "Ja"; "Nej" drops them. pub.open: an expired token is not "new"
//  H  item 3: map.hit per map tap (h, z, ms; never a position); map.sum counts it
//  I  item 6: game_poll not after every tap; the Spel card 20 s only with a live room; duel_poll 3 min with no duel
//  J  item 10 + dark features: no oi_* while bold_flags oi_dating = off; no my_founder while the switch is off; no moments_report
//     while after_flags moments = off
//  K  privacy: no event in any batch carries an id, a uuid, a name or a position
//  W  WebKit iPhone: ÖL! taps once, the haptic tick logs nothing, map.hit works
//  GL (needs MAPBOX_TEST_TOKEN, else skipped): a tap on a GL bar = map.hit gl-bar + its olnu layer + ms; a ring of taps around
//     a bar prints which taps miss (finger on a PintsNow layer, nothing opened) = the top miss
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const { chromium, webkit, devices } = require("playwright");
const PORT = process.argv[2] || 8843, PART = process.argv[3] || "";
const GID = "11111111-2222-3333-4444-555555555555", UID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 600)); };
const want = (p) => !PART || PART.split(",").includes(p);
const J = (r, body, status) => r.fulfill({ status: status || 200, contentType: "application/json", body: JSON.stringify(body) });

// one page with the usage log on, every pnlog_ingest batch kept, every RPC request counted
async function open(browser, o = {}) {
  const vp = o.vp || { width: 390, height: 844 };
  const { ctx, page } = await ctxFor(browser, vp, o);
  await ctx.addInitScript((o) => {
    try {
      if (sessionStorage.getItem("t3seed")) return; sessionStorage.setItem("t3seed", "1");
      if (o.store) { localStorage.setItem("olnu.store", "1"); localStorage.removeItem("olnu.logCons"); }
      else { localStorage.setItem("olnu.logMode", "on"); localStorage.setItem("olnu.logCons", "1"); }
      if (o.expired) { const a = JSON.parse(localStorage.getItem("olnu.auth") || "null"); if (a) { a.expires_at = Math.floor(Date.now() / 1000) - 600; localStorage.setItem("olnu.auth", JSON.stringify(a)); } }
      if (o.beta) window.PN_BETA = "abc1234";
    } catch (e) {}
  }, { store: !!o.store, expired: !!o.expired, beta: !!o.beta });
  const B = [], n = {}, pings = [], urls = [];
  page.on("request", (q) => {
    const u = q.url(), m = u.match(/\/rest\/v1\/rpc\/(\w+)/); urls.push(u);
    if (m) n[m[1]] = (n[m[1]] || 0) + 1;
    if (m && m[1] === "pnlog_ping") { try { pings.push(JSON.parse(q.postData() || "{}").p_k); } catch (e) {} }
  });
  await page.route(/rest\/v1\/rpc\/pnlog_ingest/, (r) => { try { B.push(JSON.parse(r.request().postData() || "{}").p); } catch (e) {} J(r, { ok: true, mode: o.store ? "optin" : "on", heavy: true }); });
  if (o.routes) await o.routes(page);
  if (o.noBoot) return { ctx, page, B, n, pings, urls };
  await boot(page);
  return { ctx, page, B, n, pings, urls };
}
// send what is queued and give back every event of every batch so far
async function evs(x) {
  await x.page.evaluate(async () => { for (let i = 0; i < 3; i++) { if (window.PNLOG.state().q === 0) break; await window.PNLOG.flush(); await new Promise((r) => setTimeout(r, 150)); } });
  await wait(x.page, 250);
  return [].concat(...x.B.map((b) => (b && b.ev) || []));
}
const named = (E, n) => E.filter((e) => e.n === n);

async function partA(browser) {
  const x = await open(browser);
  const { page } = x;
  await page.evaluate(() => {
    // the iPhone helper as fx.js iosTick builds it: a hidden label with a switch inside, clicked by code
    const l = document.createElement("label"); l.setAttribute("aria-hidden", "true");
    l.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
    const i = document.createElement("input"); i.type = "checkbox"; i.setAttribute("switch", ""); i.tabIndex = -1; l.appendChild(i); document.body.appendChild(l);
    for (let k = 0; k < 3; k++) l.click();
    // a button with the ÖL! switch overlay (fx.js hapticTrigger) on top
    const b = document.createElement("button"); b.type = "button"; b.id = "t3-olbtn"; b.textContent = "T3";
    b.style.cssText = "position:fixed;left:40px;top:160px;width:140px;height:60px;z-index:99999";
    const o = document.createElement("input"); o.type = "checkbox"; o.setAttribute("switch", ""); o.setAttribute("data-haptic", ""); o.setAttribute("aria-hidden", "true"); o.tabIndex = -1;
    o.style.cssText = "position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;z-index:1";
    b.appendChild(o); document.body.appendChild(b);
  });
  await page.mouse.click(110, 190); await wait(page, 200);
  const E = await evs(x), taps = named(E, "tap").map((e) => e.p.k), sets = named(E, "set").map((e) => e.p.k);
  ok("A1 a click made by code (the haptic helper) logs no tap (no 'label', no 'input')", !taps.some((k) => k === "label" || k === "input"), taps);
  ok("A2 the helper switch logs no 'set input on/off'", !sets.includes("input"), sets);
  ok("A3 a real tap on the switch overlay logs its button once", taps.filter((k) => k === "t3-olbtn").length === 1, taps);
  await x.ctx.close();
}

async function partBCDEF(browser) {
  const x = await open(browser, { routes: async (p) => {
    await p.route(/rest\/v1\/rpc\/t3_member/, (r) => J(r, { code: "P0001", message: "not_member", details: null, hint: null }, 400));
    await p.route(/rest\/v1\/rpc\/t3_free/, (r) => J(r, { code: "P0001", message: "Anna Andersson tog min öl vid Pitchers", details: null, hint: null }, 400));
    await p.route(/rest\/v1\/rpc\/t3_bad_a/, (r) => J(r, { code: "XX000", message: "boom" }, 400));
    await p.route(/rest\/v1\/rpc\/t3_bad_b/, (r) => J(r, { code: "XX000", message: "boom" }, 400));
  } });
  const { page } = x;
  await page.evaluate(async () => {
    const R = window.PN.rpc;
    await R("t3_member", { p_group_id: null }); await R("t3_free", {});
    for (let i = 0; i < 3; i++) await R("t3_bad_a", { p_i: i });
    await R("t3_bad_b", {});
    window.dispatchEvent(new ErrorEvent("error", { message: "t3 boom", filename: "https://cdn.example.org/lib/x.js?v=9", lineno: 12, colno: 34 }));
    window.dispatchEvent(new ErrorEvent("error", { message: "Script error.", filename: "", lineno: 0, colno: 0 }));
  });
  await wait(page, 300);
  // E: an unknown title (the sheet body has its own class) and a known one
  await page.evaluate(() => window.PN.openSheet("Zxq okänd rubrik 7", (b) => { const d = document.createElement("div"); d.className = "ds-sect t3-own-sheet"; d.innerHTML = "<p class='muted'>x</p>"; b.appendChild(d); }, { now: true }));
  await wait(page, 700);
  await page.evaluate(() => window.PN.closeSheet && window.PN.closeSheet());
  await wait(page, 500);
  const E = await evs(x);
  const er = named(E, "err.rpc"), rp = named(E, "rpc");
  const mem = er.find((e) => e.p.fn === "t3_member"), fr = er.find((e) => e.p.fn === "t3_free");
  ok("B1 P0001 not_member → err.rpc r = not_member", !!mem && mem.p.r === "not_member", er);
  ok("B2 P0001 with free text → r = other (the text is never logged)", !!fr && fr.p.r === "other", er);
  ok("B3 no batch carries the free text", !JSON.stringify(x.B).includes("Andersson"), "");
  const rpm = rp.find((e) => e.p.fn === "t3_member");
  ok("B4 the rpc action event has the same reason class", !!rpm && rpm.p.r === "not_member", rp);
  const nf = named(E, "net.fail").filter((e) => e.p.k === "rpc").map((e) => e.p.fn);
  ok("C1 net.fail names the function (fn) of a failing RPC", nf.includes("t3_bad_a"), nf);
  ok("C2 a 2nd failing function is still seen (2 per function, not 2 per status)", nf.includes("t3_bad_b"), nf);
  const js = named(E, "err.js"), b1 = js.find((e) => /t3 boom/.test(e.p.m)), se = js.find((e) => /Script error/.test(e.p.m));
  ok("D1 err.js: file + line, col and the host of a file from another site", !!b1 && b1.p.f === "x.js:12" && b1.p.col === 34 && b1.p.h === "cdn.example.org", js);
  ok("D2 'Script error.' (no file) is marked xo (muted cross-origin)", !!se && se.p.xo === true, js);
  const so = named(E, "sheet.open").find((e) => e.p.sk === "t3-own-sheet");
  ok("E1 a sheet with an unknown title: stable key s = #t3-own-sheet (not '…'), sk = t3-own-sheet", !!so && so.p.s === "#t3-own-sheet", named(E, "sheet.open"));
  const sc = named(E, "sheet.close").find((e) => e.p.s === "#t3-own-sheet");
  ok("E2 its close has the same key", !!sc, named(E, "sheet.close"));
  const v = await page.evaluate(() => window.PNLOG._ver ? [PNLOG._ver("olnu-b-1234567890", "21a058f"), PNLOG._ver("olnu-1234567890-store", ""), PNLOG._ver("", "21a058f")] : null);
  ok("F1 ver = <git sha7>/<stamp hash>; no sha = the stamp as before", !!v && v[0] === "21a058f/1234567890" && v[1] === "olnu-1234567890-store" && v[2] === "21a058f", v);
  const rc = await page.evaluate(() => window.PNLOG._reason ? [PNLOG._reason({ code: "P0001", message: "feature_off" }), PNLOG._reason({ code: "P0001", message: "invalid_kind" }), PNLOG._reason({ code: "42883", message: "x" })] : null);
  ok("B5 reason list: feature_off, invalid_kind; not a P0001 = no class", !!rc && rc[0] === "feature_off" && rc[1] === "invalid_kind" && rc[2] === "", rc);
  await x.ctx.close();
}

async function partG(browser) {
  // the real app (store build: optin, no answer yet)
  for (const ans of ["yes", "no"]) {
    const x = await open(browser, { store: true });
    const { page } = x;
    const h = await page.evaluate(() => { PNLOG.event("ob.step", { k: "age", i: 2, ms: 900 }); PNLOG.event("ob.done", { k: "name", n: 4, sec: 30 }); const s = PNLOG.state(); return { hold: s.hold, mode: s.mode, full: s.full }; });
    if (ans === "yes") ok("G1 real app, no answer yet: ob.* wait in memory (hold), nothing sent", h.mode === "optin" && !h.full && h.hold >= 2, h);
    await page.evaluate(() => PNLOG._ask()); await wait(page, 700);
    await page.evaluate((a) => { const b = document.querySelector(a === "yes" ? ".pnlog-yes" : ".pnlog-no"); if (b) b.click(); }, ans);
    await wait(page, 400);
    const E = await evs(x), ob = E.filter((e) => /^ob\./.test(e.n)).map((e) => e.n);
    if (ans === "yes") ok("G2 'Ja' sends the held onboarding steps", ob.includes("ob.step") && ob.includes("ob.done"), ob);
    else ok("G3 'Nej' drops them (never sent)", ob.length === 0 && !JSON.stringify(x.B).includes("ob.step"), ob);
    await x.ctx.close();
  }
  {
    const x = await open(browser, { expired: true, noBoot: true });
    await x.page.goto(`http://127.0.0.1:${PORT}/`); await wait(x.page, 2500);
    const st = await x.page.evaluate(() => { const s = PNLOG.state(); return { acct: s.acct }; });
    ok("G4 a phone with an account (token expired) is no 'pub.open' (new visitor)", !x.pings.includes("pub.open") && st.acct === true, { pings: x.pings, st });
    await x.ctx.close();
  }
}

async function mapPoint(page, dx, dy) {   // a spot on the map with nothing on it (no pill, no marker, no control)
  return page.evaluate(([dx, dy]) => {
    const c = window.__map.getContainer().getBoundingClientRect();
    for (let y = c.top + 200 + dy; y < c.bottom - 260; y += 23) for (let x = c.left + 40 + dx; x < c.right - 40; x += 29) {
      const el = document.elementFromPoint(x, y);
      if (el && el.closest("#map") && !el.closest(".pill, .leaflet-marker-icon, .leaflet-interactive, .leaflet-control, .leaflet-popup, .marker-cluster, [class*='-pin'], [class*='-mk'], button")) return { x, y };
    }
    return null;
  }, [dx || 0, dy || 0]);
}
async function partH(browser, tag) {
  const x = await open(browser, tag === "webkit" ? webkitOpts() : {});
  const { page } = x;
  const e1 = await mapPoint(page);
  if (e1) { await page.mouse.click(e1.x, e1.y); await wait(page, 1900); }
  const pin = await page.evaluate(() => { const p = [...document.querySelectorAll("#map .pill")].find((q) => { const r = q.getBoundingClientRect(); return r.top > 150 && r.bottom < innerHeight - 260 && r.left > 10 && r.right < innerWidth - 10; }); if (!p) return null; const r = p.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (pin) { await page.mouse.click(pin.x, pin.y); await wait(page, 1900); }
  await page.evaluate(() => window.PNLOG_HOOKS._sum(false));
  const E = await evs(x), mh = named(E, "map.hit"), ms = named(E, "map.sum");
  const emp = mh.find((e) => e.p.h === "empty" || e.p.h === "close"), pp = mh.find((e) => e.p.h === "pin" || e.p.h === "bar");   // a DOM pill = a bar (raster map) or a beer pin
  ok(tag + "  H1 a tap on an empty map spot = one map.hit h=empty with zoom, no ms (nothing opened; no position)", !!e1 && !!emp && typeof emp.p.z === "number" && emp.p.ms == null && !("lat" in emp.p) && !("lng" in emp.p), { e1, mh });
  ok(tag + " H2 a tap on a pill = map.hit h=bar|pin with ms (tap → open)", !!pin && !!pp && pp.p.ms >= 0, { pin, mh });
  const keys = [...new Set([].concat(...mh.map((e) => Object.keys(e.p))))];
  ok(tag + " H3 map.hit has only h, s, l, how, z, ms", keys.every((k) => ["h", "s", "l", "how", "z", "ms"].includes(k)), keys);
  ok(tag + " H4 map.sum still counts the taps", ms.length >= 1 && ms.some((e) => (e.p.pin || 0) + (e.p.bg || 0) + (e.p.pop || 0) >= 1), ms);
  await x.ctx.close();
}

async function partI(browser) {
  const x = await open(browser, { routes: async (p) => {
    await p.route(/rest\/v1\/rpc\/game_poll/, (r) => J(r, { v: 1, night: new Date().toISOString(), me: { out: true, missions: [{ slot: 1, id: "m1", kind: "water", goal: 1, progress: 0, done: false }], done_n: 0, water: 0, guess_open: false }, groups: [] }));
  } });
  const { page, n } = x;
  await wait(page, 600);
  const g0 = n.game_poll || 0;
  await page.evaluate(() => { const b = document.createElement("button"); b.type = "button"; b.id = "t3-any"; b.textContent = "any"; b.style.cssText = "position:fixed;left:30px;top:200px;width:120px;height:50px;z-index:99999"; document.body.appendChild(b); });
  await page.click("#t3-any"); await wait(page, 6800);   // old code: soon(3000) + up to 3 s in the poll bundle
  ok("I1 a tap on any button no longer asks game_poll 3 s later (no game sheet open)", (n.game_poll || 0) === g0, { g0, now: n.game_poll });
  await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 50000; try { window.GAMES.onPoll(); } finally { Date.now = real; } }); await wait(page, 3500);
  ok("I2 the map poll does not ask game_poll while no game sheet is open", (n.game_poll || 0) === g0, { g0, now: n.game_poll });
  await page.evaluate(() => window.GAMES.openMe()); await wait(page, 3500);
  ok("I3 opening my missions asks game_poll at once", (n.game_poll || 0) === g0 + 1 && await page.evaluate(() => !!(GAMES._viewOn && GAMES._viewOn())), { g0, now: n.game_poll });
  await page.evaluate(() => window.PN.closeSheet && window.PN.closeSheet()); await wait(page, 400);
  // the Spel card: catch its 20 s timer, then run it with the clock moved on (no live room / a live room)
  const sp = async (off, live) => {
    const before = n.spel_group || 0;
    await page.evaluate(([off, live]) => {
      const row = document.querySelector("#t3-wrap .sp-gi"); if (live) row._room = { id: 9, game: "skam", n: 2 }; else row._room = null;
      const real = Date.now; Date.now = () => real() + off; try { window.__t3tick(); } finally { Date.now = real; }
    }, [off, live]);
    await wait(page, 400);
    return (n.spel_group || 0) - before;
  };
  await page.evaluate((gid) => {
    const w = document.createElement("div"); w.id = "t3-wrap"; w.style.cssText = "position:fixed;left:0;top:120px;width:300px;z-index:99999;background:#000"; document.body.appendChild(w);
    const si = window.setInterval; window.setInterval = function (fn, ms) { const id = si.apply(window, arguments); if (ms === 20000) window.__t3tick = fn; return id; };
    try { window.SPEL.groupItem({ id: gid, name: "Ludvika Lager" }, w); } finally { window.setInterval = si; }
  }, GID);
  await wait(page, 500);
  const s1 = await sp(21000, false), s2 = await sp(125000, false), s3 = await sp(150000, true);
  ok("I4 Spel card with no live room: no spel_group after 20 s", s1 === 0, { s1 });
  ok("I5 … but after 2 min", s2 === 1, { s2 });
  ok("I6 a live room keeps the 20 s refresh", s3 === 1, { s3 });
  // duel_poll: no duel = 3 min
  const d0 = n.duel_poll || 0;
  await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 30000; try { window.DUEL.onPoll(); } finally { Date.now = real; } }); await wait(page, 3500);
  const d1 = (n.duel_poll || 0) - d0;
  await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 185000; try { window.DUEL.onPoll(); } finally { Date.now = real; } }); await wait(page, 400);
  await wait(page, 3100);
  const d2 = (n.duel_poll || 0) - d0 - d1;
  ok("I7 no duel: duel_poll not after 30 s, but after 3 min", d1 === 0 && d2 === 1, { d1, d2 });
  await x.ctx.close();
}

async function partJ(browser) {
  // dating flag off (the live state): no dating files, no oi_state, no settings row
  const x = await open(browser, { beta: true, routes: async (p) => {
    await p.route(/rest\/v1\/rpc\/bold_flags_get/, (r) => J(r, { bold_bump: false, bold_krog: false, oi_dating: false }));
  } });
  const { page, n, urls } = x;
  await wait(page, 500);
  const al = await page.evaluate(() => { try { return [window.BOLD.on("oi_dating"), Object.keys(BOLD.flags()).length, window.DATING.allowed()]; } catch (e) { return String(e); } });
  await page.evaluate(() => { const bs = document.createElement("div"); bs.className = "bs"; bs.innerHTML = '<div class="ci-out" data-ciout="n3472634175"></div>'; document.body.appendChild(bs); });
  await wait(page, 1500);
  ok("J1 oi_dating = off: DATING.allowed() is false", Array.isArray(al) && al[0] === false && al[1] > 0 && al[2] === false, al);
  ok("J2 … a check-in card loads no dating file and asks no oi_state", !urls.some((u) => /dating-core\.js/.test(u)) && !n.oi_state, { core: urls.filter((u) => /dating/.test(u)), oi: n.oi_state });
  // Founder off (no switch): no my_founder; moments off: no moments_report
  const f0 = n.my_founder || 0, m0 = n.moments_report || 0;
  await page.evaluate(async (gid) => { const b = window.MISC.founderBadge(); document.body.appendChild(b); await window.MOMENTS.reportData(gid, null); }, GID);
  await wait(page, 600);
  ok("J3 the Founder switch is off: the badge asks no my_founder", (n.my_founder || 0) === f0, { f0, now: n.my_founder });
  ok("J4 after_flags moments = off: the morning report asks no moments_report", (n.moments_report || 0) === m0, { m0, now: n.moments_report });
  await x.ctx.close();
  // controls: the switch / flag on = the calls as before
  const y = await open(browser, { beta: true });
  await y.page.evaluate(() => { window.PN_CFG = Object.assign(window.PN_CFG || {}, { founder: true }); document.body.appendChild(window.MISC.founderBadge()); });
  await wait(y.page, 700);
  const da = await y.page.evaluate(() => window.DATING.allowed());
  ok("J5 control: PN_CFG.founder = true asks my_founder; oi_dating on = dating allowed (beta)", (y.n.my_founder || 0) === 1 && da === true, { mf: y.n.my_founder, da });
  await y.ctx.close();
}

async function partK(browser) {
  const x = await open(browser, { routes: async (p) => {
    await p.route(/rest\/v1\/rpc\/t3_member/, (r) => J(r, { code: "P0001", message: "not_member" }, 400));
  } });
  const { page } = x;
  const e1 = await mapPoint(page);
  if (e1) { await page.mouse.click(e1.x, e1.y); await wait(page, 1700); }
  for (const id of ["btn-beer", "btn-groups", "btn-settings"]) { await page.evaluate((id) => { const b = document.getElementById(id); if (b) b.click(); }, id); await wait(page, 900); await page.evaluate(() => window.PN.closeSheet && window.PN.closeSheet()); await wait(page, 300); }
  await page.evaluate(async () => { await window.PN.rpc("t3_member", { p_group_id: "11111111-2222-3333-4444-555555555555" }); window.dispatchEvent(new ErrorEvent("error", { message: "t3 at 60.15124,15.18797", filename: "http://127.0.0.1/js/x.js", lineno: 1 })); });
  await page.evaluate(() => window.PNLOG_HOOKS._sum(false));
  const E = await evs(x), s = JSON.stringify(E);
  const POSK = ["la", "ln", "lat", "lng", "lon", "cx", "cy", "uid", "user", "name", "text", "gid"];
  const badKey = E.filter((e) => e.n !== "map.cam" && Object.keys(e.p || {}).some((k) => POSK.includes(k))).map((e) => e.n);
  ok("K1 no event carries a uuid (user or group id)", !/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(s), s.match(/[0-9a-f]{8}-[0-9a-f-]{27}/i));
  ok("K2 no event carries a position key or a name / id key", badKey.length === 0, badKey);
  ok("K3 no number with 4+ decimals (a coordinate) in any event", !/\d\.\d{4,}/.test(s), s.match(/.{30}\d\.\d{4,}.{10}/));
  ok("K4 the batch has events from all the new code (map.hit, err.rpc with r, sheet.open with sk)", named(E, "map.hit").length >= 1 && named(E, "err.rpc").some((e) => e.p.r) && named(E, "sheet.open").some((e) => e.p.sk), [...new Set(E.map((e) => e.n))]);
  await x.ctx.close();
}

function webkitOpts() {
  const d = devices["iPhone 13 Pro Max"];
  return { vp: d.viewport, ua: d.userAgent, noSW: true };   // WebKit: requests through the service worker skip page.route (the mocks)
}
async function partW(browser) {
  const x = await open(browser, webkitOpts());
  const { page } = x;
  const ios = await page.evaluate(() => !!(window.U && U.isIOS && U.isIOS()));
  const ov = await page.evaluate(() => !!document.querySelector("#btn-beer input[data-haptic]"));
  // a button that asks for a haptic tick in its tap (fx.js vibrate → iosTick on an iPhone)
  await page.evaluate(() => { const b = document.createElement("button"); b.type = "button"; b.id = "t3-tick"; b.textContent = "tick"; b.style.cssText = "position:fixed;left:30px;top:200px;width:120px;height:50px;z-index:99999"; b.addEventListener("click", () => window.FX && FX.vibrate && FX.vibrate(15)); document.body.appendChild(b); });
  await page.tap("#t3-tick"); await wait(page, 300);
  const bb = await page.evaluate(() => { const r = document.getElementById("btn-beer").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.touchscreen.tap(bb.x, bb.y); await wait(page, 1500);
  const E = await evs(x), taps = named(E, "tap").map((e) => e.p.k);
  ok("W1 WebKit iPhone: the app sees an iPhone and the ÖL! button has the switch overlay", ios && ov, { ios, ov });
  ok("W2 the haptic tick logs no 'label' / 'input' tap", !taps.some((k) => k === "label" || k === "input"), taps);
  ok("W3 one ÖL! tap = one btn-beer tap", taps.filter((k) => k === "btn-beer").length === 1, taps);
  ok("W4 the tick button is logged once", taps.filter((k) => k === "t3-tick").length === 1, taps);
  await x.ctx.close();
}

async function partGL() {
  const { TOKEN, launchOpts, ghPage } = require("./map3-lib.js");
  if (!TOKEN) { console.log("SKIP GL part: no MAPBOX_TEST_TOKEN"); return; }
  const b = await chromium.launch(launchOpts([]));
  try {
    const { ctx, page } = await ghPage(b, PORT, { vp: { width: 390, height: 844 }, style: "mb-night" });
    const B = []; await page.route(/rest\/v1\/rpc\/pnlog_ingest/, (r) => { try { B.push(JSON.parse(r.request().postData() || "{}").p); } catch (e) {} J(r, { ok: true, mode: "on" }); });
    await page.waitForFunction(() => window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded() && window.GLBARS && GLBARS.on(), null, { timeout: 45000 }).catch(() => console.log("GL not ready"));
    await page.addStyleTag({ content: "#toasts{display:none !important}" }).catch(() => {});
    const LL = [60.15124, 15.18797];
    await page.evaluate((ll) => window.__map.setView(ll, 17, { animate: false }), LL);
    await page.waitForFunction(() => { try { const m = BASEMAP.mapbox().getMapboxMap(); return m.loaded() && m.areTilesLoaded() && !m.isMoving(); } catch (e) { return true; } }, null, { timeout: 40000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const pt = await page.evaluate((ll) => { const p = window.__map.latLngToContainerPoint(ll), c = window.__map.getContainer().getBoundingClientRect(); return { x: c.left + p.x, y: c.top + p.y }; }, LL);
    const hits = [];
    // the bar itself, then a ring of taps at 12, 24, 36 px around it (each tap: close what opened, then the next)
    const ring = [[0, 0]]; for (const r of [12, 24, 36]) for (let a = 0; a < 8; a++) ring.push([Math.round(r * Math.cos(a * Math.PI / 4)), Math.round(r * Math.sin(a * Math.PI / 4))]);
    for (const [dx, dy] of ring) {
      // an open bar pans the map: close it, put the same view back, and find the bar's screen point again before each tap
      await page.evaluate((ll) => { try { window.__map.closePopup(); } catch (e) {} if (window.PN && PN.closeSheet) PN.closeSheet(); window.__map.setView(ll, 17, { animate: false }); }, LL);
      await page.waitForFunction(() => { try { const m = BASEMAP.mapbox().getMapboxMap(); return m.loaded() && !m.isMoving(); } catch (e) { return true; } }, null, { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(700);
      Object.assign(pt, await page.evaluate((ll) => { const p = window.__map.latLngToContainerPoint(ll), c = window.__map.getContainer().getBoundingClientRect(); return { x: c.left + p.x, y: c.top + p.y }; }, LL));
      const n0 = B.length; await page.mouse.click(pt.x + dx, pt.y + dy); await page.waitForTimeout(1800);
      await page.evaluate(() => window.PNLOG.flush()); await page.waitForTimeout(300);
      const h = [].concat(...B.slice(n0).map((q) => q.ev || [])).filter((e) => e.n === "map.hit").map((e) => e.p);
      hits.push({ dx, dy, h: h[0] || null });
    }
    const c = hits[0].h;
    ok("GL1 a tap on a GL bar = map.hit gl-bar with its olnu layer and ms", !!c && c.h === "gl-bar" && /^olnu-/.test(c.l || "") && c.ms >= 0, hits[0]);
    const miss = hits.filter((x) => x.h && x.h.h === "empty" && /^olnu-/.test(x.h.l || ""));
    console.log("GL taps around La Parma (dx,dy → h/l/how/ms): " + hits.map((x) => x.dx + "," + x.dy + "→" + (x.h ? [x.h.h, x.h.l || "-", x.h.how || "-", x.h.ms == null ? "-" : x.h.ms].join("/") : "none")).join(" | "));
    console.log("GL MISSES (finger on a PintsNow layer, nothing opened): " + (miss.length ? miss.map((x) => x.dx + "," + x.dy + " " + x.h.l).join(" | ") : "none"));
    ok("GL2 every ring tap got exactly one map.hit", hits.every((x) => x.h), hits.filter((x) => !x.h));
    await ctx.close();
  } finally { await b.close(); }
}

(async () => {
  const CH = require("./env.js").CHROME;
  if (want("A") || want("B") || want("G") || want("H") || want("I") || want("J") || want("K")) {
    const browser = await chromium.launch({ executablePath: CH });
    try {
      if (want("A")) await partA(browser);
      if (want("B")) await partBCDEF(browser);
      if (want("G")) await partG(browser);
      if (want("H")) await partH(browser, "chromium");
      if (want("I")) await partI(browser);
      if (want("J")) await partJ(browser);
      if (want("K")) await partK(browser);
    } catch (e) { ok("no crash", false, String(e && e.stack || e)); } finally { await browser.close(); }
  }
  if (want("W")) {
    let wk = null;
    try { wk = await webkit.launch(); } catch (e) { console.log("SKIP WebKit: " + String(e.message || e).split("\n")[0]); }
    if (wk) {
      try { await partW(wk); await partH(wk, "webkit"); } catch (e) { ok("webkit no crash", false, String(e && e.stack || e)); } finally { await wk.close(); }
    }
  }
  if (want("GL")) { try { await partGL(); } catch (e) { ok("GL no crash", false, String(e && e.stack || e)); } }
  console.log(`\ntelem3: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
