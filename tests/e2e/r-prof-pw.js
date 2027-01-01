// r-prof-pw.js — lane r-prof (I-167): R-20 one pop-up at a time (a queue; never over its own sheet, never over a button), R-18 the question
// "Ute ikväll?" (card, off with one tap, the switch in Min kväll), R-35 the medal page (3 closest first, groups, no retired medal), R-37 small texts
// and the cut ring in Kvällsrapporten. 390 x 844, mocked Supabase, test clock Thursday 20:00 (fixed-clock.js).
// node r-prof-pw.js <port> [tag]    pictures: tests/e2e/out/ui1-shots/r-prof-<tag>*.png
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const { chromium } = require("playwright");
const fs = require("fs");
const SHOTS = require("./env.js").OUT + "ui1-shots/", TAG = process.argv[3] ? process.argv[3] + "-" : "";
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 700)); };
const J = (r, b, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(b) });
const shot = (page, n) => page.screenshot({ path: SHOTS + "r-prof-" + TAG + n + ".png" }).catch(() => {});
const at0 = new Date(Date.now() - 3600e3).toISOString();
const PROG = { pass: 4, ci: 9, town: 1, lan: 1, gang: 4, event: 0, host: 0, play: 3, win: 1, price: 0, home: 2, escort: 1, buddy: 2, ride: 0, driver: 0, water: 3, lask: 0, skal: 9, photo: 6, lucia: 0, jul: 0, nyar: 0, mids: 0 };

async function open(b, o = {}) {
  const { ctx, page } = await ctxFor(b, { width: 390, height: 844 }, { reduced: !!o.reduced, lang: o.lang, checkin: o.checkin, empty: !!o.ask || !!o.oldServer });
  const net = { set: [], seen: 0, get: 0, ikv: [], on: o.askOn !== false, ask: !!o.ask };
  await page.route(/rest\/v1\/rpc\/(ikvall_\w+|my_unlock_progress|my_passport|my_night_log)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let body = {}; try { body = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    if (fn === "ikvall_prompt_get") { net.get++; return J(r, o.oldServer ? { v: 1, on: false } : { v: 2, on: net.on, ask: net.ask && net.on && !net.seen }); }
    if (fn === "ikvall_prompt_set") { net.set.push(body.p_on); net.on = !!body.p_on; return J(r, { ok: true, on: net.on }); }
    if (fn === "ikvall_prompt_seen") { net.seen++; return J(r, { ok: true }); }
    if (fn === "ikvall_set") { net.ikv.push(body.p_st); return J(r, { ok: true, st: body.p_st }); }
    if (fn === "ikvall_status" && o.ask) return J(r, { v: 1, night: "x", mine: net.ikv[net.ikv.length - 1] || null, counts: { ute: 1, kanske: 0, hemma: 0 }, people: [{ name: "Lisa", st: "ute", friend: true }] });
    if (fn === "my_unlock_progress") return J(r, { v: 1, c: PROG });
    if (fn === "my_passport" && o.one) return J(r, { v: 1, nights_n: 1, bars: [{ bar_id: "n3472634175", name: "Pitchers", lat: 60.14997, lng: 15.18679, town: "Ludvika", nights: 1, first: at0, last: at0 }], towns: [{ town: "Ludvika", nights: 1, first: at0, last: at0 }] });
    if (fn === "my_night_log" && o.one) return J(r, { v: 1, night: new Date().toISOString(), evening: new Date().toISOString().slice(0, 10), tonight: true, source: "log", nights: [], stats: { drinks: 1, first_at: new Date().toISOString(), last_at: new Date().toISOString(), bars: 1, kinds: { beer: 1 }, hours: [] }, items: [{ at: new Date().toISOString(), kind: "beer", bar: "Pitchers" }] });
    return r.fallback();
  });
  if (o.ask) await ctx.addInitScript(() => { localStorage.removeItem("olnu.night"); });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await boot(page); await wait(page, 1500);
  return { ctx, page, net, errs };
}
// ---------- toasts ----------
const calm = (page, ms) => page.evaluate((ms) => { document.querySelectorAll("#toasts .toast").forEach((x) => x.remove()); PN.popq._reset(); PN.popq._idle(ms == null ? 60000 : ms); }, ms);
const tips = (page) => page.evaluate(() => [...document.querySelectorAll("#toasts .toast")].filter((x) => x.getClientRects().length && !/pn-toast-out/.test(x.className)).map((x) => x.querySelector(":scope > span").textContent));
const sheet = (page, title, html) => page.evaluate(([t, h]) => PN.openSheet(t, (b) => { b.innerHTML = h; }, { now: true }), [title, html]);
const close = (page) => page.evaluate(() => { if (!document.getElementById("sheet").hidden) PN.closeSheet(); });
// real taps lie more than 8 s back: the clock of the page goes on 9 s in one step
const later = (page) => page.evaluate(() => { const n = Date.now; if (!window.__skip) { window.__skip = 0; Date.now = () => n() + window.__skip; } window.__skip += 9000; });
const under = (page) => page.evaluate(() => {   // the buttons that a visible toast lies on
  const out = []; document.querySelectorAll("#toasts .toast").forEach((t) => { const r = t.getBoundingClientRect(); if (!r.height) return;
    for (let x = r.left + 3; x < r.right; x += 8) for (let y = r.top + 2; y < r.bottom; y += 6) { const e = document.elementsFromPoint(x, y).filter((n) => !document.getElementById("toasts").contains(n))[0], b = e && e.closest("button,input,textarea,[role=button]"); if (b && !b.closest(".leaflet-container, .mapboxgl-map") && out.indexOf(b.textContent.trim() || b.id) < 0) out.push(b.textContent.trim() || b.id); } });
  const b = document.getElementById("toasts").getBoundingClientRect(); return { on: out, top: Math.round(b.top), bottom: Math.round(b.bottom) }; });
const ROWS = Array.from({ length: 14 }, (_, i) => '<button type="button" class="btn btn-block" style="margin:0 0 8px">Svar ' + (i + 1) + "</button>").join("");

async function popups(b) {
  const { ctx, page, errs } = await open(b);
  const three = () => page.evaluate(() => {
    PN.toast("Lisa behöver skjuts", { id: "rd-o-7", ms: 2500, exact: true, news: true, action: { label: "Visa", fn() {} } });
    PN.toast("Dags att gissa: vem går hem först?", { cls: "mo-toast", ms: 2500, exact: true, action: { label: "Svara", fn() {} } });
    PN.toast("Oskar bjöd in dig: Förfest hos mig, kl 20", { ms: 2500, exact: true, news: true, action: { label: "Svara", fn() {} } });
  });
  // 1. one at a time on the map, none is lost
  await calm(page); await later(page); await three(); await wait(page, 400);
  let t = await tips(page); await shot(page, "20-map-one"); ok("R-20 a ride, a moment and an invite in the same second: ONE pop-up on the map", t.length === 1, t);
  const seen = new Set(t); let most = t.length;
  for (let i = 0; i < 24 && seen.size < 3; i++) { await wait(page, 500); const x = await tips(page); most = Math.max(most, x.length); x.forEach((y) => seen.add(y)); }
  ok("R-20 the other two come after it, one by one: none is lost, never two at once", seen.size === 3 && most === 1, { seen: [...seen], most });
  // 2. over another sheet they wait; they come when it is closed
  await calm(page); await later(page); await sheet(page, "Inställningar", ROWS); await wait(page, 600); await three(); await wait(page, 1200);
  t = await tips(page); await shot(page, "20-sheet-open"); ok("R-20 a sheet is open: no pop-up lies over it", t.length === 0, t);
  await close(page); await page.evaluate(() => PN.popq._idle(60000)); await wait(page, 1500);
  t = await tips(page); ok("R-20 the sheet is closed: the first one comes", t.length === 1, t);
  // 3. never over its own sheet: not shown, not later either
  await calm(page); await later(page);
  await page.evaluate(() => PN.openSheet("Dags att gissa", (b) => { b.innerHTML = '<div class="mo" data-mo="4"><button class="btn">Lisa</button><button class="btn">Oskar</button></div>'; }, { now: true })); await wait(page, 500);
  await page.evaluate(() => PN.toast("Dags att gissa: vem går hem först?", { cls: "mo-toast", ms: 2500, action: { label: "Svara", fn() {} } })); await wait(page, 500);
  t = await tips(page); ok("R-20 a moment pop-up does not come over the moment itself", t.length === 0, t);
  await close(page); await page.evaluate(() => PN.popq._idle(60000)); await wait(page, 1500);
  t = await tips(page); ok("R-20 … and not after it either (it is seen)", t.length === 0, t);
  // 4. on screen, then its own sheet opens: the pop-up goes. An urgent ride (skjuts / ride v2) too
  for (const [n, id, txt, title, html, cls] of [["a ride call", "rd-call", "Lisa vill ringa dig", "Skjuts", '<div class="rd"><button class="btn">Ring</button></div>', ""], ["Hämta mig", "pk-in-3", "Lisa undrar: Skjuts?", "Lisa undrar: Skjuts?", '<div class="pk"><button class="btn">Jag kommer</button></div>', "pk-toast"], ["an invite", "", "Oskar bjöd in dig: Förfest hos mig, kl 20", "Förfest hos mig", "<button class='btn'>Ja</button>", ""]]) {
    await calm(page); await later(page);
    await page.evaluate(([id, txt, cls]) => PN.toast(txt, { id: id || undefined, cls, ms: 9000, urgent: !!id, news: !id, action: { label: "Visa", fn() {} } }), [id, txt, cls]); await wait(page, 300);
    const a = await tips(page); await sheet(page, title, html); await wait(page, 500); t = await tips(page);
    ok("R-20 " + n + ": the pop-up goes when its own sheet opens", a.length === 1 && t.length === 0, { a, t }); await close(page); await wait(page, 300);
  }
  // 5. another person's Hämta mig over my own ride sheet: an alarm still shows, and not on a button
  await sheet(page, "Kör inte ikväll", ROWS); await wait(page, 700); await calm(page); await later(page);
  await page.evaluate(() => PN.toast("Oskar: Kan någon hämta mig?", { id: "pk-in-9", cls: "pk-toast", ms: 9000, urgent: true, action: { label: "Visa", fn() {} } })); await wait(page, 700);
  t = await tips(page); let u = await under(page); await shot(page, "20-alarm-over-sheet");
  ok("R-20 an alarm shows over another sheet", t.length === 1, t); ok("R-20 … and it lies on no button", u.on.length === 0, u);
  await calm(page); await page.evaluate(() => PN.toast("Det gick inte. Försök igen.", { err: true, ms: 9000 })); await wait(page, 700);
  u = await under(page); ok("R-20 an error over a sheet full of buttons lies on no button", u.on.length === 0 && u.top >= 0, u);
  await page.evaluate(() => { document.getElementById("sheet-body").innerHTML = "<p>Text</p>" + "<p>Rad</p>".repeat(20); }); await calm(page);
  await page.evaluate(() => { document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); PN.toast("Sparat.", { ok: true, ms: 9000 }); }); await wait(page, 700);
  u = await under(page); ok("R-20 a sheet with only text: the message stands over the sheet, not on its last lines (lane messages, 1 Jan 2027: one place, js/msgs.js)", u.top < 60 && u.on.length === 0, u);
  // 6. the answer to a tap is never held
  await calm(page); await page.evaluate(() => { document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); PN.toast("Incheckad på Pitchers", { ms: 9000, action: { label: "Ångra", fn() {} } }); }); await wait(page, 300);
  t = await tips(page); ok("R-20 the answer to my own tap shows at once, also in a sheet", t.length === 1, t);
  ok("no page errors (pop-ups)", errs.length === 0, errs); await ctx.close();
}

async function question(b) {
  let { ctx, page, net, errs } = await open(b, { ask: true, checkin: false });
  await page.waitForFunction(() => !document.querySelector("#toasts .toast"), null, { timeout: 15000 }).catch(() => {});
  const go = async () => { await page.evaluate(() => { PN.popq._reset(); PN.popq._idle(60000); if (window.PNIKV._ask) PNIKV._ask.tick(); }); await page.waitForSelector(".pn-ask", { timeout: 6000 }).catch(() => {}); await wait(page, 500); };
  await go(); await shot(page, "18-card");
  const c = await page.evaluate(() => { const e = document.querySelector(".pn-ask"); if (!e) return null; const r = e.getBoundingClientRect(), dock = document.querySelector(".dock-row").getBoundingClientRect(), ol = document.getElementById("btn-beer").getBoundingClientRect();
    return { txt: e.innerText.replace(/\s+/g, " "), b: [...e.querySelectorAll("button")].map((x) => { const q = x.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height)]; }), free: r.bottom <= ol.top && r.top > 0, n: document.querySelectorAll(".pn-ask").length, me: [...document.querySelectorAll(".pn-me-card")].filter((x) => x.getClientRects().length).length }; });
  ok("R-18 Thursday evening, no answer: the card asks with Ute, Kanske, Hemma", !!c && /Ute ikväll\?/.test(c.txt) && /Ute Kanske Hemma|Ute.*Kanske.*Hemma/.test(c.txt), c);
  ok("R-18 every button is 44 px or more, the card does not cover ÖL!, no other card beside it", !!c && c.b.every((x) => x[1] >= 44 && x[0] >= 44) && c.free && c.me === 0, c);
  ok("R-18 the server is told, so no push comes after the card", net.seen === 1, net);
  await page.evaluate(() => { const e = document.querySelector('.pn-ask [data-st="kanske"]'); if (e) e.click(); }); await wait(page, 900); await shot(page, "18-answer");
  const a = await page.evaluate(() => ({ card: !!document.querySelector(".pn-ask"), chip: (document.querySelector("#pn-ikv2 .pn-ikv2-t") || {}).textContent, toasts: [...document.querySelectorAll("#toasts .toast")].length }));
  ok("R-18 one tap answers: status Kanske, the card is gone, one line as the answer", net.ikv.includes("kanske") && !a.card && /Kanske/.test(a.chip) && a.toasts === 1, { a, net });
  await ctx.close();
  // off with one tap
  ({ ctx, page, net, errs } = await open(b, { ask: true, checkin: false }));
  await go(); await page.evaluate(() => { const e = document.querySelector(".pn-ask-off"); if (e) e.click(); }); await wait(page, 900); await shot(page, "18-off");
  let t = await tips(page); const u = await under(page); ok("R-20 on the map a toast stands above the card at the bottom, on no button", u.on.length === 0, u);
  ok("R-18 'Fråga inte mer' = off with one tap, with Ångra", net.set[0] === false && !(await page.$(".pn-ask")) && t.length === 1, { net, t });
  await page.evaluate(() => { const e = document.querySelector("#toasts .toast .btn"); if (e) e.click(); }); await wait(page, 500); ok("R-18 Ångra turns it on again", net.set[1] === true, net);
  await page.evaluate(() => { document.querySelectorAll("#toasts .toast").forEach((x) => x.remove()); document.getElementById("pn-ikv2").click(); }); await wait(page, 1500); await shot(page, "18-switch");
  const s = await page.evaluate(() => { const r = document.querySelector(".pn-ikm-ask"); if (!r) return null; r.scrollIntoView({ block: "center" }); const v = r.getAttribute("aria-checked"); r.click(); return { v, h: r.offsetHeight, t: r.innerText }; }); await wait(page, 500);
  ok("R-18 Min kväll has the switch, it shows the state and turns the question off", !!s && s.v === "true" && s.h >= 44 && net.set[2] === false, { s, net });
  await close(page); await wait(page, 500); await go(); ok("R-18 off: no card", !(await page.$(".pn-ask")), net);
  // the push button "Fråga inte mer" while the app is open
  await page.evaluate(() => { navigator.serviceWorker.dispatchEvent(new MessageEvent("message", { data: { type: "olnu-open", url: "/?askoff=1" } })); }); const n0 = net.set.length; await wait(page, 2500);
  ok("R-18 the push button 'Fråga inte mer' turns it off", net.set.length === n0 + 1 && net.set[n0] === false, net);
  ok("no page errors (question)", errs.length === 0, errs); await ctx.close();
  // an answer is there already / an old server
  ({ ctx, page, net } = await open(b, { oldServer: true, checkin: false })); await go();
  ok("R-18 an old server: no card and no switch", !(await page.$(".pn-ask")) && (await page.evaluate(() => { document.getElementById("pn-ikv2").click(); return new Promise((r) => setTimeout(() => r(!document.querySelector(".pn-ikm-ask")), 900)); })), net); await ctx.close();
}

async function medals(b) {
  const { ctx, page, errs } = await open(b);
  await page.evaluate(() => MEDALS.showMine()); await wait(page, 2000); await shot(page, "35-medals-1");
  const m = await page.evaluate(() => { const b = document.getElementById("sheet-body"), near = [...b.querySelectorAll(".md-near:not(.md-wait)")], hd = [...b.querySelectorAll(".md-fh")];
    return { h: b.scrollHeight, screens: +(b.scrollHeight / innerHeight).toFixed(2), near: near.map((x) => [x.dataset.near, x.querySelector(".md-nn").textContent, x.innerText.replace(/\s+/g, " ")]), groups: hd.map((x) => x.innerText.replace(/\s+/g, " ")), open: hd.filter((x) => x.getAttribute("aria-expanded") === "true").length,
      small: hd.filter((x) => x.offsetHeight < 44).length, ret: [...b.querySelectorAll(".medal:not(.on) .md-n")].map((x) => x.textContent).filter((x) => /Barkungen|Ligamästare/.test(x)), had: [...b.querySelectorAll(".medal.on .md-n")].some((x) => /Barkungen/.test(x.textContent)), other: [...b.querySelectorAll("#md-g-rest .md-n")].map((x) => x.textContent), h3: [...b.querySelectorAll("h3")].map((x) => x.textContent) }; });
  console.log("INFO medal page", JSON.stringify(m));
  ok("R-35 the page is under 3 screens", m.screens < 3, m.screens);
  ok("R-35 the 3 closest come first, with progress, most done first", m.near.length === 3 && m.near.every((x) => /^\d+\/\d+$/.test(x[1])) && m.near[0][1] === "4/5", m.near);
  ok("R-35 the closest medals never ask for a drink, a skål or a date", m.near.length === 3 && !m.near.some((x) => /öl\b|dryck|skål/i.test(x[2])), m.near);
  ok("R-35 the rest is in closed groups with a count, 44 px or more", m.groups.length >= 6 && m.open === 0 && m.small === 0 && m.groups.every((x) => /\d+ (av \d+|medalj)/.test(x)), m.groups);
  ok("R-35 a medal that nobody can get any more shows only to people who have it", m.ret.length === 0 && m.had, m);
  await page.evaluate(() => { const b = document.getElementById("sheet-body"), h = b.querySelectorAll(".md-fh")[1]; if (h) { h.click(); h.scrollIntoView({ block: "start" }); } }); await wait(page, 600); await shot(page, "35-medals-2");
  const g = await page.evaluate(() => { const b = document.getElementById("sheet-body"), rb = b.querySelector('.uni-ribbon [data-md="hemvarn"]'); if (rb) rb.click(); return new Promise((r) => setTimeout(() => { const c = b.querySelector('.medal[data-md="hemvarn"]'), q = c && c.getBoundingClientRect(); r({ rb: !!rb, h: q && q.height, y: q && q.top }); }, 900)); });
  ok("R-35 a tap on a ribbon opens its group and goes to the medal", g.rb && g.h > 40 && g.y > 0 && g.y < 844, g);
  await page.evaluate(() => MEDALS.openMember({ id: "11111111-2222-3333-4444-555555555555", name: "Ludvika Lager" }, { name: "Oskar", is_me: false, total: 312, meriter: 40 }, null)); await wait(page, 1500); await shot(page, "35-medals-friend");
  const f = await page.evaluate(() => { const b = document.getElementById("sheet-body"); return { near: b.querySelectorAll(".md-near").length, locked: b.querySelectorAll(".medal:not(.on)").length, on: b.querySelectorAll(".medal.on").length }; });
  ok("R-35 a friend's page shows only what the friend has", f.near === 0 && f.locked === 0 && f.on === 10, f);
  ok("no page errors (medals)", errs.length === 0, errs); await ctx.close();
}

async function small(b) {
  const { ctx, page, errs } = await open(b, { one: true });
  const heads = await page.evaluate(async () => { const out = []; for (let i = 0; i < 12; i++) { NIGHTLOG.open(null); await new Promise((r) => setTimeout(r, 220)); if (/1 ställen/.test([...document.querySelectorAll(".nl-stat")].map((x) => x.innerText.replace(/\s+/g, " ")).join())) out.push("1 drycker 1 ställen"); out.push((document.querySelector(".nl-lead") || {}).textContent + " | " + ((document.querySelector(".nl-stat") || {}).innerText || "").replace(/\s+/g, " ")); } return [...new Set(out)]; });
  await shot(page, "37-one-drink"); ok("R-37 one drink: never '1 drycker' / '1 drycker loggade'", heads.length > 1 && !heads.some((x) => /\b1 drycker|loggade/.test(x)) && heads.every((x) => /\| 1 dryck$/i.test(x)), heads);
  await close(page); await wait(page, 500);
  await page.evaluate(() => PASSPORT.open ? PASSPORT.open() : PASSPORT.openSheet()); await wait(page, 1500); await shot(page, "37-passport");
  const p = await page.evaluate(() => (document.querySelector(".ps-stats") || {}).innerText || ""); ok("R-37 passport: 1 krog, 1 stad, 1 land, 1 kväll", /1\s*krog\b/i.test(p) && /1\s*stad\b/i.test(p) && /1\s*kväll\b/i.test(p), p);
  await close(page); await wait(page, 500);
  const at = (m) => new Date(Date.now() - 86400000 + m * 60000).toISOString();
  await page.route(/rest\/v1\/rpc\/after_report2\b/, (r) => J(r, { v: 1, night: at(600), evening: at(0).slice(0, 10), group: { id: "11111111-2222-3333-4444-555555555555", name: "Ludvika Lager" }, groups: [{ id: "11111111-2222-3333-4444-555555555555", name: "Ludvika Lager", n: 3, me: true }],
    people: ["Anton", "Oskar", "Lisa"].map((n, i) => ({ k: "k" + i, name: n, is_me: !i, first_at: at(20 + i * 20), last_at: at(300 + i * 30), first_place: "Pitchers", bars: i + 1, said_ute: true, said_at: at(-60), home_at: at(380 + i * 30), skal: i, driver: false, out: true })),
    stops: [0, 1, 2].map((i) => ({ k: "k" + i, at: at(20 + i * 20), bar_id: "n3472634175", name: "Pitchers", lat: 60.14997, lng: 15.18679 })), homes: [], prev: null, ghost_me: false, bets: [], missions: [], agent: null }));
  await page.evaluate(() => AFTER2.openFor("11111111-2222-3333-4444-555555555555")); await wait(page, 1800);
  let ring = null; for (let i = 0; i < 12 && !ring; i++) { ring = await page.evaluate(() => { const a = document.querySelector(".a2-card .a2-av-big"); if (!a) return null; const q = a.getBoundingClientRect(), c = a.closest(".a2-card").getBoundingClientRect(); return { left: q.left - c.left, top: q.top - c.top, x: q.left }; }); if (!ring) { await page.evaluate(() => { const n = document.querySelector('.a2 [data-a2="next"]'); if (n) n.click(); }); await wait(page, 500); } }
  await shot(page, "37-ring"); ok("R-37 Kvällens rapport: the ring (7 px) round the avatar is not cut", !!ring && ring.left >= 7 && ring.x >= 7, ring);
  ok("no page errors (small)", errs.length === 0, errs); await ctx.close();
}

(async () => {
  const b = await chromium.launch({ executablePath: require("./env.js").CHROME });
  const only = process.argv[4];
  try { for (const [n, f] of [["popups", popups], ["question", question], ["medals", medals], ["small", small]]) if (!only || only === n) await f(b).catch((e) => ok(n + " ran to the end", false, e.message)); }
  finally { await b.close(); }
  console.log(`\nr-prof: ${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0);
})();
