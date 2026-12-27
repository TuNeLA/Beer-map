// r-join-pw.js (I-167, 26 Dec 2026): nobody loses the account, friends after a join, a useful quiet map.
//   A  "Uppdatera nu" with no server keeps the app (R-13)
//   B  10 January: "Ditt <last year>" in the profile opens that year (R-14)
//   C  invite link -> map: 6 steps, then the friends card: one tap asks everybody (R-16, R-19); the answer removed_member
//   D  iPhone: the guide after the first ÖL!, the banner and the invite card take the account to the home screen (R-10)
//   E  Messenger -> Safari -> home screen = one account (R-11)
//   F  save the account with e-mail; a new phone gets the same account (R-12)
//   G  the quiet map card has 3 things to do (R-17)
//   H  the Ikväll button (flag ikvTab, R-36)
// 390 px, mocked Supabase. Usage: node r-join-pw.js <port> [A,B,…] [wk]     (wk = WebKit as an iPhone 13 Pro Max)
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const { chromium, webkit, devices } = require("playwright");
const OUT = require("./env.js").OUT;
const PORT = process.argv[2] || 8871, BASE = `http://127.0.0.1:${PORT}/`;
const WK = process.argv.includes("wk"), PARTS = (process.argv[3] && process.argv[3] !== "wk" ? process.argv[3] : "A,B,C,D,E,F,G,H").split(",");
const IPH = devices["iPhone 13 Pro Max"].userAgent, MSG = IPH + " [FBAN/MessengerForiOS;FBAV/480.0.0.40.110;FBDV/iPhone14,3]";
const VP = { width: 390, height: 844 };
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 700)); };
const J = (r, b, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(b) });
const shot = (page, n) => page.screenshot({ path: OUT + "r-join-" + n + (WK ? "-wk" : "") + ".png" });
const GID = "11111111-2222-3333-4444-555555555555";
const text = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText : ""; }, sel);
const vis = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; }, sel);
const until = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms || 15000 }).then(() => true, () => false);

// ---------- a small server: one auth user per sign-up, refresh tokens that rotate and die on reuse, tickets, groups ----------
function server() {
  const S = { users: 0, rt: {}, tickets: {}, members: {}, calls: [], removed: false, dead: [] };
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const nowS = () => Math.floor(Date.now() / 1000);
  S.session = (u, email) => {
    const rt = "rt-" + u + "-" + Math.random().toString(36).slice(2, 10); S.rt[rt] = { u, used: false };
    const user = { id: u, aud: "authenticated", role: "authenticated", is_anonymous: !email, email: email || "", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
    return { access_token: b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: u, role: "authenticated", exp: nowS() + 3600, is_anonymous: !email }) + ".sig", token_type: "bearer", expires_in: 3600, expires_at: nowS() + 3600, refresh_token: rt, user };
  };
  S.uid = (r) => { try { return JSON.parse(Buffer.from(String(r.request().headers().authorization || "").split(".")[1], "base64url")).sub || ""; } catch (e) { return ""; } };
  S.count = (n) => S.calls.filter((c) => c.n === n);
  S.attach = async (page) => {
    await page.route(/\/auth\/v1\//, (r) => {
      const u = r.request().url(); let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
      if (/grant_type=refresh_token/.test(u)) {
        const t = S.rt[b.refresh_token];
        if (!t || t.used) { S.dead.push(b.refresh_token); return J(r, { code: "refresh_token_already_used", error_code: "refresh_token_already_used", msg: "Already Used" }, 400); }
        t.used = true; return J(r, S.session(t.u, S.email));
      }
      if (/\/signup/.test(u)) return J(r, S.session("user-" + (++S.users) + "-0000-4000-8000-000000000000"));
      if (/\/otp/.test(u)) { S.calls.push({ n: "otp", b }); return J(r, {}); }
      if (/\/verify/.test(u)) { S.calls.push({ n: "verify", b }); return b.token === "123456" ? J(r, S.session(S.mailUser, S.email)) : J(r, { code: "otp_expired", error_code: "otp_expired", msg: "Token has expired" }, 403); }
      if (/\/user/.test(u) && r.request().method() === "PUT") { S.calls.push({ n: "updateUser", b }); if (b.email) { S.mailUser = S.uid(r); S.email = b.email; } return J(r, S.session(S.uid(r)).user); }
      if (/\/settings/.test(u)) return J(r, { external: { email: true, google: false } });
      return J(r, S.session(S.uid(r) || "x").user);
    });
    const on = (n, fn) => page.route(new RegExp("rest/v1/rpc/" + n + "$"), (r) => { let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {} const u = S.uid(r); S.calls.push({ n, b, u }); return fn(r, b, u); });
    const group = { id: GID, name: "Ludvika Lager", code: "ABC234", member_count: 4, active_count: 2 };
    await on("handover_put", (r, b, u) => { if (S.tickets[b.p_id]) return J(r, { message: "bad_ticket" }, 400); S.tickets[b.p_id] = { box: b.p_box, u, src: b.p_src, takes: 0 }; return J(r, { ok: true }); });
    await on("handover_take", (r, b) => { const t = S.tickets[b.p_id]; if (!t || t.done || t.takes >= (t.src === "inapp" ? 1 : 3)) return J(r, { message: "handover_gone" }, 400); t.takes++; return J(r, { box: t.box, u: t.u }); });
    await on("handover_done", (r, b) => { if (S.tickets[b.p_id]) S.tickets[b.p_id].done = 1; return J(r, { ok: true }); });
    await on("handover_status", (r, b) => { const t = S.tickets[b.p_id]; return J(r, !t ? "unknown" : t.done ? "done" : t.takes ? "taken" : "open"); });
    await on("join_group", (r, b, u) => { if (S.removed) return J(r, { code: "P0001", message: "removed_member" }, 400); S.members[u] = b.p_display_name; return J(r, { id: GID, name: group.name, code: group.code }); });
    await on("my_groups", (r, b, u) => J(r, S.members[u] || S.allIn ? [group] : []));
    await on("join_preview", (r, b, u) => J(r, { ok: true, name: group.name, members: 3, removed: S.preRemoved || undefined, member: !!S.members[u], faces: ["Oskar", "Lisa", "Ida"], out: 2 }));
    await on("link_preview", (r) => J(r, { ok: true, kind: "join", name: group.name, members: 3, ute: 2, faces: [{ n: "Oskar" }, { n: "Lisa" }, { n: "Ida" }] }));
    await on("group_friend_states", (r) => J(r, { v: 1, states: [{ k: "bbbbbbbbbbbb", name: "Oskar", s: "none" }, { k: "cccccccccccc", name: "Lisa", s: "none" }, { k: "eeeeeeeeeeee", name: "Ida", s: "in" }, { k: "ffffffffffff", name: "Kim", s: "friend" }] }));
    await on("friend_request", (r, b) => J(r, { id: 7 + S.count("friend_request").length, status: b.p_k === "eeeeeeeeeeee" ? "accepted" : "pending", name: "x", already: false }));
    await on("account_config", (r) => J(r, { email: true, google: false }));
  };
  return S;
}
const auth = (page) => page.evaluate(() => { try { const a = JSON.parse(localStorage.getItem("olnu.auth") || "null"); return a && a.user ? a.user.id : ""; } catch (e) { return ""; } });
async function phone(browser, S, ua, o) {
  const { ctx, page } = await ctxFor(browser, VP, Object.assign({ ua, noSW: true, clean: true }, o || {}));
  await ctx.addInitScript((sa) => {
    window.__copied = [];
    try { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (t) => { window.__copied.push(String(t)); return Promise.resolve(); }, readText: () => Promise.resolve(window.__clip || "") } }); } catch (e) {}
    if (sa) try { Object.defineProperty(navigator, "standalone", { configurable: true, get: () => true }); } catch (e) {}
  }, !!(o && o.standalone));
  await S.attach(page);
  return { ctx, page };
}
const tap = async (page, sel) => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded().catch(() => {}); await l.click({ timeout: 8000 }); };
// the invite card: name, "Jag hänger med", birth year, "Fortsätt" (= in the group). Returns the taps it took.
async function join(page) {
  let n = 1;                                                              // 1 the link
  await page.fill("#jn-name", "Sam"); n++;                                // 2 the name
  await tap(page, ".jn-joinbtn"); n++;                                    // 3 Jag hänger med
  await page.evaluate(() => { const s = document.querySelector(".jn-age select"), i = document.querySelector(".jn-age input:not([type=checkbox])"); if (s) { s.value = "1995"; s.dispatchEvent(new Event("change", { bubbles: true })); } else if (i) { i.value = "1995"; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); } }); n++;   // 4 the year
  await wait(page, 300); await tap(page, ".jn-age-go"); n++;              // 5 Fortsätt
  await until(page, () => /Du (ä|är) med i/.test((document.querySelector(".jn-donebox") || {}).innerText || ""));
  return n;
}

async function partA(browser) {
  const { ctx, page } = await ctxFor(browser, VP, {});
  await boot(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => 1)); await wait(page, 2500);
  const names = () => page.evaluate(() => caches.keys().then((k) => k.filter((x) => /^olnu-/.test(x)).sort()));
  const before = await names();
  await page.evaluate(() => { window.__same = 1; PN.updateNow ? 0 : (window.__old = 1); });
  await ctx.setOffline(true);
  await page.evaluate(() => { document.getElementById("btn-settings").click(); }); await wait(page, 900);
  await page.evaluate(() => { { const t = document.querySelector('.pf-tabs [data-pf="s"]'); if (t) t.click(); } }); await wait(page, 600);
  await page.evaluate(() => { const b = [...document.querySelectorAll("#sheet-body button")].find((x) => /Uppdatera nu/.test(x.textContent)); if (b) b.click(); else PN.updateNow(); }); await wait(page, 1500);
  const st = await page.evaluate(() => ({ same: window.__same === 1, app: !!document.getElementById("btn-beer"), toast: (document.getElementById("toasts") || {}).innerText || "" })).catch((e) => ({ err: String(e).slice(0, 100) }));
  ok("A1 no network: the page stays and says so", st.same && st.app && /Ingen täckning/.test(st.toast), st);
  ok("A2 no network: the caches of the app are still there", before.length > 0 && JSON.stringify(await names().catch(() => [])) === JSON.stringify(before), before);
  await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {}); await wait(page, 1500);
  ok("A3 a new start without network still opens the app", await page.evaluate(() => !!document.getElementById("btn-beer")).catch(() => false));
  await ctx.setOffline(false); await page.goto(BASE); await wait(page, 4000);
  const nav = page.waitForURL(/[?&]v=\d+/, { timeout: 30000 }).then(() => true, () => false);
  await page.evaluate(() => { PN.updateNow(); });
  ok("A4 with network the update runs as before (one load at ?v=)", await nav);
  await ctx.close();
}

async function partB(browser) {
  const open = async (iso) => {
    const { ctx, page } = await ctxFor(browser, VP, { noSW: true });
    await ctx.addInitScript((at) => { const R = Date, off = at - R.now(); function D(...a) { return new.target ? Reflect.construct(R, a.length ? a : [R.now() + off], new.target) : new R(R.now() + off).toString(); } Object.setPrototypeOf(D, R); D.prototype = R.prototype; D.now = () => R.now() + off; window.Date = D; }, Date.parse(iso));
    const calls = [];
    await page.route(/rpc\/my_wrapped$/, (r) => { const b = JSON.parse(r.request().postData() || "{}"); calls.push(b); const y = b.p_offset === 1; return J(r, { kind: b.p_kind, from: b.p_kind === "year" ? (y ? "2026-01-01" : "2027-01-01") : "2026-12-01", nights: y ? 23 : 1, beers: 61, others: 4, bars: 9, towns: 3, skal_given: 5, skal_got: 7, fav_bar_name: "Pitchers", fav_bar_nights: 6, best_evening: "2026-08-14", top_type: "ipa", top_type_n: 9, title: "Löjtnant Lager" }); });
    await boot(page); await page.evaluate(() => document.getElementById("btn-settings").click()); await wait(page, 2200);
    return { ctx, page, calls };
  };
  {
    const { ctx, page, calls } = await open("2027-01-10T19:00:00Z");
    ok("B1 10 January: the profile has the button 'Ditt 2026'", /Ditt 2026/.test(await text(page, ".pf-wrap")) && await vis(page, ".pf-wrap"));
    await shot(page, "ditt-2026"); await tap(page, ".pf-wrap"); await wait(page, 1200);
    const t = await text(page, "#sheet-title"), b = await text(page, "#sheet-body");
    ok("B2 it opens 2026 (year, offset 1) with its numbers", calls.some((c) => c.p_kind === "year" && c.p_offset === 1) && /2026/.test(t) && /23/.test(b), { t, calls });
    await ctx.close();
  }
  {
    const { ctx, page } = await open("2026-11-12T19:00:00Z");
    ok("B3 November: no year button", !(await vis(page, ".pf-wrap")));
    await tap(page, ".pf-back-row"); await wait(page, 700);
    ok("B4 'Tillbakablick' opens month and year in one place", (await page.locator(".pf-back").count()) === 3 && /Tillbakablick/.test(await text(page, "#sheet-title")), await text(page, "#sheet-body"));
    await ctx.close();
  }
}

async function partC(browser) {
  {
    const S = server(), { ctx, page } = await phone(browser, S, IPH);
    await page.goto(BASE + "?join=ABC234&by=Oskar"); await until(page, () => !!document.querySelector(".jn-joinbtn")); await wait(page, 1500);
    let n = await join(page);
    await shot(page, "joined"); await tap(page, ".jn-tomap"); n++;        // 6 Till kartan
    const free = await until(page, () => { const i = document.getElementById("intro"); return !document.getElementById("jn-wel") && i.hidden; }, null, 3000);
    ok("C1 link to map = " + n + " steps, no intro card and no location screen in between", free && n === 6, { n, intro: await text(page, "#intro-body") });
    const up = await until(page, () => /Välkommen i gänget/.test(document.getElementById("sheet-title").textContent) && !document.getElementById("sheet").hidden, null, 8000);
    const rows = await page.locator(".sg-meet").count();
    ok("C2 the friends card comes at once: 3 people who are not friends yet, all ticked", up && rows === 3 && /Lägg till 3 vänner/.test(await text(page, ".sg-meet-go")), { rows, t: await text(page, "#sheet-body") });
    await wait(page, 600); await shot(page, "friends-card");
    const h = await page.evaluate(() => [...document.querySelectorAll(".sg-meet, .sg-meet-go, .sg-meet-no")].map((x) => x.getBoundingClientRect().height));
    ok("C3 every row and button is 44 px or more", h.length > 3 && h.every((x) => x >= 44), h);
    await tap(page, ".sg-meet-go"); await wait(page, 1500);
    ok("C4 one tap asks all three", S.count("friend_request").map((c) => c.b.p_k[0]).join("") === "bce" && S.count("friend_request").every((c) => c.b.p_group_id === GID), S.count("friend_request"));
    ok("C5 the answer says what happened", /En ny vän\. Frågan är skickad till 2/.test(await text(page, "#toasts")), await text(page, "#toasts"));
    await page.evaluate(() => { PN.popq._idle(9000); document.getElementById("toasts").innerHTML = ""; document.querySelectorAll(".pn-prime [data-prime=no]").forEach((b) => b.click()); }); await wait(page, 2500);
    await page.evaluate(() => { document.querySelectorAll(".pn-prime [data-prime=no]").forEach((b) => b.click()); PN.popq._idle(9000); });
    const loc = await until(page, () => !!document.querySelector(".pn-loc"), null, 9000);
    ok("C6 the place question is a card on the map, not a screen", loc && await page.evaluate(() => document.querySelector(".pn-loc").getBoundingClientRect().height < 260 && document.getElementById("intro").hidden));
    await shot(page, "place-card");
    await page.evaluate(() => { const b = document.querySelector(".pn-loc-no"); if (b) b.click(); });
    ok("C7 'Inte nu' = asked once", await page.evaluate(() => !document.querySelector(".pn-loc") && localStorage.getItem("olnu.locAsk") === "1"));
    await ctx.close();
  }
  {
    const S = server(); S.removed = true; const { ctx, page } = await phone(browser, S, IPH);
    await page.goto(BASE + "?join=ABC234"); await until(page, () => !!document.querySelector(".jn-joinbtn")); await wait(page, 1500);
    await join(page).catch(() => 0); await wait(page, 800);
    const t = await text(page, ".jn-stat");
    ok("C8 the answer removed_member shows 'Fråga chefen', no retry loop", /Fråga chefen/.test(t) && S.count("join_group").length === 1, { t, n: S.count("join_group").length });
    await shot(page, "removed"); await ctx.close();
    const S3 = server(); S3.removed = S3.preRemoved = true; const y = await phone(browser, S3, IPH);
    await y.page.goto(BASE + "?kanal=stabil"); await until(y.page, () => window.PN && PN.s && PN.s.client); await y.page.evaluate(() => PN.signIn()); await until(y.page, () => PN.s.authed);
    await y.page.goto(BASE + "?join=ABC234"); await until(y.page, () => /Fråga chefen/.test((document.querySelector(".jn-stat") || {}).innerText || ""), null, 12000);
    ok("C9 join_preview removed:true says it before the tap", /Fråga chefen/.test(await text(y.page, ".jn-stat")) && await y.page.evaluate(() => { const b = document.querySelector(".jn-joinbtn"); return !b || b.disabled; }) && !S3.count("join_group").length, await text(y.page, "#jn-wel"));
    await y.ctx.close();
  }
}

// the home-screen app: its own storage; it gets the address (or the clipboard) that Safari had
async function homeApp(browser, S, url) {
  const { ctx, page } = await phone(browser, S, IPH, { standalone: true });
  await page.goto(url); await until(page, () => !!localStorage.getItem("olnu.auth"), null, 15000); await wait(page, 2500);
  return { ctx, page };
}
async function partD(browser) {
  {
    const S = server(); S.allIn = true; const { ctx, page } = await phone(browser, S, IPH, { install: true });
    await ctx.addInitScript(() => { ["olnu.age18", "olnu.intro", "olnu.locOk", "olnu.newsPn"].forEach((k) => localStorage.setItem(k, "1")); if (!localStorage.getItem("olnu.name")) localStorage.setItem("olnu.name", "Sam"); });
    await page.goto(BASE + "?kanal=stabil"); await until(page, () => window.PN && PN.s && PN.s.client); await page.evaluate(() => PN.signIn()); await until(page, () => PN.s.authed);
    const u = await auth(page);
    await page.evaluate(() => INSTALL1.show({ beer: true })); await until(page, () => { const b = document.querySelector(".pn-home-go"); return b && !b.disabled; });
    ok("D1 the guide after the first ÖL! starts with 'Gör klart för hemskärmen' and 4 steps", /Gör klart för hemskärmen/.test(await text(page, "#ux-inst")) && (await page.locator("#ux-inst .mn-inst-step").count()) === 4);
    await shot(page, "guide"); await tap(page, ".pn-home-go"); await wait(page, 700);
    ok("D2 after the tap the steps are still there", await vis(page, "#ux-inst .mn-inst-steps") && /Klart!/.test(await text(page, ".pn-home-go")));
    await shot(page, "guide-ready");
    const url = await page.evaluate(() => location.href), h = await homeApp(browser, S, url);
    ok("D3 the new icon has the same account, name and group", (await auth(h.page)) === u && u && (await h.page.evaluate(() => localStorage.getItem("olnu.name"))) === "Sam", { u, h: await auth(h.page) });
    ok("D4 no second account was made", S.users === 1, S.users);
    // back in Safari after 10 s: the account is over there now
    await page.evaluate(() => { PN.s.flyttHiddenAt = Date.now() - 11000; document.dispatchEvent(new Event("visibilitychange")); }); await wait(page, 1500);
    ok("D5 back in Safari: 'Du använder appen på hemskärmen nu', and the old key is never used again", /hemskärmen/.test(await text(page, "#intro-body")) && !S.dead.length, { t: await text(page, "#intro-body"), dead: S.dead });
    await h.ctx.close(); await ctx.close();
  }
  {   // never installed: the account must stay
    const S = server(); S.allIn = true; const { ctx, page } = await phone(browser, S, IPH, { install: true });
    await ctx.addInitScript(() => { ["olnu.age18", "olnu.intro", "olnu.locOk", "olnu.newsPn"].forEach((k) => localStorage.setItem(k, "1")); localStorage.setItem("olnu.name", "Sam"); });
    await page.goto(BASE + "?kanal=stabil"); await until(page, () => window.PN && PN.s && PN.s.client); await page.evaluate(() => PN.signIn()); await until(page, () => PN.s.authed);
    const u = await auth(page); await page.evaluate(() => PN.showInstallGuide()); await until(page, () => { const b = document.querySelector("#sheet .pn-home-go"); return b && !b.disabled; });
    await shot(page, "guide-settings"); await tap(page, "#sheet .pn-home-go"); await wait(page, 600);
    await page.evaluate(() => { PN.s.flyttHiddenAt = Date.now() - 60000; document.dispatchEvent(new Event("visibilitychange")); }); await wait(page, 1500);
    ok("D6 'Gör klart' without an install: a minute in another app does not take the account away", (await auth(page)) === u && u && await page.evaluate(() => !PN.s.movedState), await auth(page));
    await page.reload(); await wait(page, 4000);
    ok("D7 the same after a reload", (await auth(page)) === u, await auth(page));
    await page.evaluate(() => { const a = JSON.parse(localStorage.getItem("olnu.auth")); a.expires_at = Math.floor(Date.now() / 1000) + 100; localStorage.setItem("olnu.auth", JSON.stringify(a)); PN.rpc("my_groups", {}); }); await wait(page, 1500);
    ok("D8 the session is about to end and nobody took the account: it goes on here, the key is dead", (await auth(page)) === u && await page.evaluate(() => !localStorage.getItem("olnu.flyttPending") && !/flytt=/.test(location.search)));
    await ctx.close();
  }
  {
    const S = server(), { ctx, page } = await phone(browser, S, IPH);
    await page.goto(BASE + "?join=ABC234"); await until(page, () => !!document.querySelector(".jn-joinbtn")); await wait(page, 1500); await join(page);
    const u = await auth(page); await tap(page, ".jn-instsum"); await until(page, () => { const b = document.querySelector(".jn-iosprep"); return b && !b.disabled; }); await tap(page, ".jn-iosprep"); await wait(page, 700);
    ok("D9 invite card: the steps stay open after 'Gör klart'", await page.evaluate(() => document.querySelector(".jn-instfold").open) && await vis(page, ".jn-instfold .jn-steps"));
    await shot(page, "invite-steps");
    const h = await homeApp(browser, S, await page.evaluate(() => location.href));
    ok("D10 installed after an invite: same account and group", (await auth(h.page)) === u && S.users === 1 && !!S.members[u], { u, users: S.users });
    await h.ctx.close(); await ctx.close();
  }
}

async function partE(browser) {
  const S = server(), m = await phone(browser, S, MSG);
  await m.page.goto(BASE + "?join=ABC234&by=Oskar"); await until(m.page, () => !!document.querySelector(".jn-joinbtn")); await wait(m.page, 1500); await join(m.page);
  await m.page.evaluate(() => localStorage.setItem("olnu.home", JSON.stringify({ lat: 60.1, lng: 15.1, r: 150, ar: 150 })));
  const u = await auth(m.page);
  await shot(m.page, "messenger"); await tap(m.page, ".pn-saf-go"); await until(m.page, () => window.__copied.length > 0);
  const link = await m.page.evaluate(() => window.__copied[0] || "");
  ok("E1 Messenger: one tap copies a link; the key is only after #", /\?join=ABC234#pn=[A-Za-z0-9_-]{43}&via=app$/.test(link), link.replace(/pn=[^&]*/, "pn=…"));
  ok("E2 nothing secret in the address of Messenger's own browser", !/pn=|flytt=/.test(await m.page.evaluate(() => location.href)));
  ok("E3 the server gets a locked box only (no refresh token, no name, no home)", Object.values(S.tickets).every((t) => !/rt-|Sam/.test(Buffer.from(String(t.box), "base64url").toString("latin1"))) && S.count("handover_put")[0].b.p_src === "inapp");
  await shot(m.page, "messenger-copied");
  const s = await phone(browser, S, IPH), urls = []; s.page.on("request", (r) => urls.push(r.url() + " " + (r.postData() || "")));
  await s.page.addInitScript(() => { window.__h0 = []; const t = setInterval(() => { window.__h0.push(location.hash); if (window.PN && PN.acct) { clearInterval(t); } }, 5); });
  await s.page.goto(BASE + link.slice(link.indexOf("?"))); await until(s.page, () => !!localStorage.getItem("olnu.auth")); await wait(s.page, 4000);
  ok("E4 Safari has the same person", (await auth(s.page)) === u && u && S.users === 1, { u, s: await auth(s.page), users: S.users });
  const sec = (link.match(/pn=([^&]*)/) || [])[1];
  ok("E5 the key is gone from the address and was in no request", !/pn=/.test(await s.page.evaluate(() => location.href)) && !urls.some((x) => x.indexOf(sec) >= 0), await s.page.evaluate(() => location.hash));
  ok("E6 the group is there: the card says so", /Du (ä|är) med i/.test(await text(s.page, ".jn-donebox")), await text(s.page, "#jn-wel"));
  ok("E7 Hemzon came along (inside the locked box)", await s.page.evaluate(() => /60\.1/.test(localStorage.getItem("olnu.home") || "")));
  await shot(s.page, "safari-after");
  const x = await phone(browser, S, IPH); await x.page.goto(BASE + link.slice(link.indexOf("?"))); await wait(x.page, 5000);
  ok("E8 the link works one time", (await auth(x.page)) !== u && /gått ut eller är redan använd/.test(await text(x.page, "#toasts")), await text(x.page, "#toasts")); await x.ctx.close();
  await until(s.page, () => !!document.querySelector(".jn-instsum")); await tap(s.page, ".jn-instsum"); await until(s.page, () => { const b = document.querySelector(".jn-iosprep"); return b && !b.disabled; }); await tap(s.page, ".jn-iosprep"); await wait(s.page, 600);
  const h = await homeApp(browser, S, await s.page.evaluate(() => location.href));
  ok("E9 Messenger > Safari > home screen = one person", (await auth(h.page)) === u && !S.dead.length, { h: await auth(h.page), users: S.users, dead: S.dead });
  await h.ctx.close();
  // Safari with its own account keeps it: the Messenger ticket is not used
  const S2 = server(), a = await phone(browser, S2, IPH); await a.page.goto(BASE + "?kanal=stabil"); await until(a.page, () => window.PN && PN.s && PN.s.client); await a.page.evaluate(() => PN.signIn()); await until(a.page, () => PN.s.authed); const mine = await auth(a.page);
  await a.page.goto("about:blank"); await a.page.goto(BASE + "?join=ABC234#pn=" + "A".repeat(43) + "&via=app"); await wait(a.page, 4000);
  ok("E10 a browser that has an account keeps it", (await auth(a.page)) === mine && !S2.count("handover_take").length && !/pn=/.test(await a.page.evaluate(() => location.href)));
  await a.ctx.close(); await s.ctx.close(); await m.ctx.close();
}

async function partG(browser) {
  const S = server(); S.allIn = true;
  const { ctx, page } = await ctxFor(browser, VP, { empty: true, checkin: false, noSW: true });
  await S.attach(page);
  const T0 = Date.now(), posts = [];
  await page.route(/rpc\/events_near[23]?$/, (r) => J(r, { v: 1, server_time: new Date(T0).toISOString(), events: [{ id: 501, title: "Quiz", type: "quiz", starts_at: new Date(T0 + 90 * 60e3).toISOString(), place: "Pitchers", town: "Ludvika", lat: 60.14997, lng: 15.18679, km: 0.2, going: 0 }] }));
  await page.route(/rpc\/post_group_msg$/, (r) => { posts.push(JSON.parse(r.request().postData() || "{}")); return J(r, { id: 9 }); });
  await page.goto(BASE); await until(page, () => window.__map && PN.s && PN.s.firstLoadDone && PN.s.lastPollAt > 0 && window.OPPET, null, 30000);
  await page.evaluate(() => { __map.setView([60.1505, 15.1872], 15, { animate: false }); }); await wait(page, 5000);
  await page.evaluate(() => { const w = Array(7).fill("600-1440"), all = {}; BARS.around(60.1505, 15.1872, 2000).bars.slice(0, 4).forEach((x) => { OPPET.setFix(String(x.bar.id), w, "crowd"); }); PN.mapEmpty._reset(); PN.mapEmpty.check(); }); await wait(page, 500);
  const st = () => page.evaluate(() => { const c = document.querySelector(".pn-me-card"); if (!c || c.hidden) return null; const v = (s) => { const e = c.querySelector(s); return e && e.getClientRects().length ? { t: e.innerText.replace(/\s+/g, " ").trim(), h: e.getBoundingClientRect().height } : null; }; return { t: c.querySelector(".pn-me-t").textContent, ev: v(".pn-me-ev"), bars: v(".pn-me-bars"), ask: v(".pn-me-ask"), b: c.getBoundingClientRect().bottom, dock: document.querySelector(".dock").getBoundingClientRect().top }; });
  let c = await st(); await shot(page, "quiet-map");
  ok("G1 the quiet map card has 3 things to do: tonight's event, open bars, ask the crew", !!c && /Lugnt på kartan/.test(c.t) && c.ev && /^Quiz \d\d:\d\d Pitchers/.test(c.ev.t) && c.bars && /krogar är öppna nu/.test(c.bars.t) && c.ask && /Fråga gänget: ute ikväll\?/.test(c.ask.t), c);
  ok("G2 every row is 44 px or more and the card is above the dock", !!c && c.ev && c.bars && c.ask && c.ev.h >= 44 && c.bars.h >= 44 && c.ask.h >= 44 && c.b <= c.dock + 1, c);
  await tap(page, ".pn-me-ask"); await wait(page, 1200); await shot(page, "ask-crew");
  ok("G3 the button shows who gets the question before it is sent", /Fråga gänget/.test(await text(page, "#sheet-title")) && /3 personer får frågan/.test(await text(page, "#sheet-body")) && !posts.length, await text(page, "#sheet-body"));
  await tap(page, ".pn-ask-g"); await wait(page, 1500);
  ok("G4 one tap on the group sends one line to its chat", posts.length === 1 && posts[0].p_group_id === GID && posts[0].p_body === "Ute ikväll?" && /Frågan är skickad till Ludvika Lager/.test(await text(page, "#toasts")), { posts, t: await text(page, "#toasts") });
  await page.evaluate(() => { document.getElementById("toasts").innerHTML = ""; PN.mapEmpty._reset(); PN.mapEmpty.check(); }); await wait(page, 400);
  await tap(page, ".pn-me-ask"); await wait(page, 1000);
  ok("G5 the same group is asked once per night", await page.evaluate(() => { const b = document.querySelector(".pn-ask-g"); return !!b && b.disabled && /Du har frågat ikväll/.test(b.innerText); }));
  await page.evaluate(() => PN.closeSheet()); await wait(page, 900); await page.evaluate(() => { PN.mapEmpty._reset(); PN.mapEmpty.check(); }); await wait(page, 300);
  await tap(page, ".pn-me-bars"); await wait(page, 1200);
  ok("G6 the bars row opens the nearest bars", /Ställen nära dig/.test(await text(page, "#sheet-title")), await text(page, "#sheet-title"));
  await page.evaluate(() => PN.closeSheet()); await wait(page, 900); await page.evaluate(() => { PN.mapEmpty._reset(); PN.mapEmpty.check(); }); await wait(page, 300);
  await tap(page, ".pn-me-ev"); await wait(page, 1500);
  ok("G7 the event row opens the event", /Quiz/.test(await text(page, "#sheet")), (await text(page, "#sheet")).slice(0, 200));
  await page.evaluate(() => PN.closeSheet()); await wait(page, 900);
  await page.evaluate(() => { PN.mapEmpty._reset(); __map.setView([60.2300, 15.3500], 14, { animate: false }); }); await wait(page, 1200); await page.evaluate(() => PN.mapEmpty.check()); c = await st();
  ok("G8 somewhere else on the map only the title line shows (it never covers what I went to look at)", !!c && !!c.t && !c.ev && !c.bars && !c.ask, c);
  if (c) await tap(page, ".pn-me-hd"); await wait(page, 300); c = await st();
  ok("G9 a tap on the title opens the rest", !!c && !!c.ask, c);
  await ctx.close();
}

async function partF(browser) {
  const S = server(); S.allIn = true;
  const start = async (o) => {
    const { ctx, page } = await phone(browser, S, IPH);
    await ctx.addInitScript((n) => { if (sessionStorage.getItem("f")) return; sessionStorage.setItem("f", "1"); ["olnu.age18", "olnu.intro", "olnu.locOk", "olnu.newsPn", "olnu.notifAsked"].forEach((k) => localStorage.setItem(k, "1")); localStorage.setItem("olnu.name", "Sam"); if (n) localStorage.setItem("olnu.nights", JSON.stringify(n)); }, o.nights);
    await page.goto(BASE + "?kanal=stabil"); await until(page, () => window.PN && PN.s && PN.s.client); await page.evaluate(() => PN.signIn()); await until(page, () => PN.s.authed);
    await until(page, () => window.ACCOUNT && ACCOUNT.on(), null, 8000); await wait(page, 1500);
    return { ctx, page };
  };
  const nudge = async (page) => { await page.evaluate(() => { document.getElementById("toasts").innerHTML = ""; document.querySelectorAll(".pn-prime,.pn-loc").forEach((x) => x.remove()); PN.popq._reset(); PN.popq._idle(9000); ACCOUNT.onPoll(); }); await wait(page, 700); return text(page, "#sheet:not([hidden]) #sheet-title"); };
  let a = await start({ nights: ["2026-11-07"] });
  ok("F1 after one night: no question", !/Spara kontot/.test(await nudge(a.page))); await a.ctx.close();
  a = await start({ nights: ["2026-11-06", "2026-11-07"] });
  ok("F2 after the second night: 'Spara kontot'", /Spara kontot/.test(await nudge(a.page)) && /Du har 2 kvällar i loggen/.test(await text(a.page, "#sheet-body")), await text(a.page, "#sheet"));
  await shot(a.page, "save-account"); await a.page.evaluate(() => PN.closeSheet()); await wait(a.page, 900);
  ok("F3 asked once", !/Spara kontot/.test(await nudge(a.page)));
  const u = await auth(a.page); await a.page.evaluate(() => ACCOUNT.openSave()); await until(a.page, () => !!document.querySelector(".acct-email"));
  await a.page.fill(".acct-email", "sam@example.com"); await a.page.press(".acct-email", "Enter"); await until(a.page, () => !!document.querySelector(".acct-code")); await a.page.fill(".acct-code", "123456"); await until(a.page, () => /Kontot är sparat/.test(document.getElementById("sheet-body").innerText));
  ok("F4 e-mail + code = the same account, saved", (await auth(a.page)) === u && /Kontot är sparat/.test(await text(a.page, "#sheet-body")) && await a.page.evaluate(() => ACCOUNT.saved()), await text(a.page, "#sheet-body")); await a.ctx.close();
  S.allIn = false;   // the new phone has no groups of its own
  const b = await phone(browser, S, IPH); await b.ctx.addInitScript(() => { ["olnu.age18", "olnu.intro", "olnu.newsPn"].forEach((k) => localStorage.setItem(k, "1")); });
  await b.page.goto(BASE + "?kanal=stabil"); await until(b.page, () => window.ACCOUNT && window.PN && PN.s && PN.s.client && ACCOUNT.on(), null, 12000); await wait(b.page, 1500);
  await b.page.evaluate(() => ACCOUNT.openLogin()); await until(b.page, () => !!document.querySelector(".acct-email")); await b.page.fill(".acct-email", "sam@example.com"); await b.page.press(".acct-email", "Enter");
  await until(b.page, () => !!document.querySelector(".acct-code")); await b.page.fill(".acct-code", "123456"); await wait(b.page, 5000);
  ok("F5 a new phone + the e-mail code = the same person", (await auth(b.page)) === u, { u, b: await auth(b.page) }); await b.ctx.close();
}

async function partH(browser) {
  const T0 = Date.now(), evs = { v: 1, server_time: new Date(T0).toISOString(), events: [{ id: 501, title: "Quiz", type: "quiz", starts_at: new Date(T0 + 60 * 60e3).toISOString(), place: "Pitchers", town: "Ludvika", km: 0.2, going: 0 }, { id: 502, title: "Ludvika HF - Borlänge", type: "hockey", starts_at: new Date(T0 + 30 * 60e3).toISOString(), place: "Hitachi Arena", town: "Ludvika", km: 1, going: 0 }] };
  const open = async (on) => {
    const { ctx, page } = await ctxFor(browser, VP, { noSW: true });
    // The switch is ON in docs/config.js since the merge (27 Dec 2026), so "off" sets the config value to false: both states stay tested.
    if (!on) await ctx.addInitScript(() => { let v; Object.defineProperty(window, "OLNU_CONFIG", { configurable: true, get: () => v, set: (x) => { v = Object.assign({}, x, { ikvTab: false }); } }); });
    await page.route(/rpc\/events_near[23]?$/, (r) => J(r, evs)); await boot(page); await wait(page, 2500); return { ctx, page };
  };
  let x = await open(false);
  ok("H1 switch off (config ikvTab false): the dock is as before", await vis(x.page, "#prec-seg") && !(await x.page.locator("#btn-ikv").count())); await shot(x.page, "dock-before"); await x.ctx.close();
  x = await open(true); const p = x.page;
  const g = await p.evaluate(() => { const r = (s) => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return { l: q.left, r: q.right, t: q.top, w: q.width, h: q.height }; }; return { i: r("#btn-ikv"), g: r("#btn-groups"), b: r("#btn-beer"), w: innerWidth }; });
  ok("H2 switch on: 'Ikväll' has the thumb place, as big as Grupper, clear of ÖL!", !!g.i && !(await vis(p, "#prec-seg")) && Math.abs(g.i.w - g.g.w) < 2 && Math.abs(g.i.h - g.g.h) < 2 && Math.abs((g.w - g.i.r) - g.g.l) < 2 && g.i.l > g.b.r, g);
  await shot(p, "dock-after"); await tap(p, "#btn-ikv"); await wait(p, 1200); await shot(p, "tonight");
  const t = await text(p, "#sheet-body");
  ok("H3 the sheet has events, games, my night and the way to the location choice", ["Min kväll", "Quiz", "Alla event", "Spel", "Synlighet"].every((w) => t.indexOf(w) >= 0), t);
  await tap(p, ".pn-tn-vis"); await wait(p, 1000);
  ok("H4 the location choice is under the eye", /Exakt plats/.test(await text(p, "#sheet-body")), await text(p, "#sheet-body"));
  await x.ctx.close();
}

const RUN = { A: partA, B: partB, C: partC, D: partD, E: partE, F: partF, G: partG, H: partH };
module.exports = { RUN, server, phone, ok, wait, until, text, vis, tap, shot, auth, J, VP, BASE, IPH, GID };
if (require.main === module) (async () => {
  let b; try { b = WK ? await webkit.launch() : await chromium.launch({ executablePath: require("./env.js").CHROME }); } catch (e) { console.log("SKIP: no browser " + String(e.message || e).split("\n")[0]); process.exit(WK ? 0 : 1); }
  for (const p of PARTS) { if (!RUN[p]) continue; try { await RUN[p](b); } catch (e) { ok(p + " no crash", false, String(e && e.stack || e)); } }
  await b.close();
  console.log(`\nr-join: ${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0);
})();
