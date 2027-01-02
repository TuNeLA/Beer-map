// lane fixpeople (2 Jan 2027): a person is an id, never a name; an open card follows the truth; 10 drinks or more = no "Skåla", first "Hör av dig".
// The faults: plan/night-2jan/bugs/hunt-people.json (ops repo). The real files run here. Run: node --test tests/unit/people-truth.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { loadScript, functionSource, DOCS } from "./load.mjs";
import { makeWin } from "./minidom.mjs";

const read = (f) => fs.readFileSync(path.join(DOCS, f), "utf8").replace(/\/\/ <split:imports>[\s\S]*?\/\/ <\/split:imports>/g, "");
const fns = (file, names, env, out) => new Function(...Object.keys(env), names.map((n) => functionSource(read(file), n)).join("\n") + "\nreturn " + (out || "{ " + names.join(", ") + " }") + ";")(...Object.values(env));
const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));
const G = { id: "g1", name: "Ludvika Lager" }, PARMA = { lat: 60.15124, lng: 15.18797 }, PITCH = { lat: 60.14997, lng: 15.18679 }, FAR = { lat: 60.16, lng: 15.2 };
const ago = (min) => new Date(Date.now() - min * 6e4).toISOString();
const pin = (id, name, o) => Object.assign({ id, friend_name: name, ...PARMA, precise: true, beer_count: 2, other_count: 0, created_at: ago(60), shared_groups: [G] }, o);
const checkin = (name, o) => Object.assign({ name, is_friend: true, is_mine: false, bar_id: "x-la-parma-ludvika", bar_name: "La Parma", ...PARMA, created_at: ago(30) }, o);

// one phone: friendcard.js + friendlist.js + (profilecard.js when o.page) on one window. rpc = the answers of the server
function phone(o = {}) {
  const clock = { skew: 0 }, D = class extends Date { constructor(...a) { if (a.length) super(...a); else super(Date.now() + clock.skew); } static now() { return Date.now() + clock.skew; } };
  const calls = [], toasts = [], chats = [], rpc = (fn, p) => { calls.push([fn, p]); const a = (o.rpc || {})[fn]; return Promise.resolve(typeof a === "function" ? a(p) : a || { error: { message: "no_answer" } }); };
  const U = { ...loadScript("js/util.js").U, timeHM: () => "21:10", haversine: loadScript("js/util.js").U.haversine };
  const PN = { s: { beers: o.beers || [], checkins: o.checkins || [], firstLoadDone: o.loaded !== false, authed: true, markerById: {} }, U, LIVE: true, PUSH_ON: true, rpc, parseData: (x) => x, mod() {}, toast: (t, q) => { toasts.push([t, q || {}]); return null; },
    getName: () => "Anton", skalSend: o.skalSend, skalText: (r) => "fel:" + r.why, whenSend: () => Promise.resolve(true) };
  const w = makeWin({ Date: D, PN, U, I18N: { lang: "sv", L: (s) => s }, DM: { openWith: (p, n) => chats.push([p, n]), tipBeer: o.tipBeer, list: () => [] }, caches: o.caches, AVATAR: o.avatar, PNUI: { _ikv: () => ({ d: { people: o.ikv || [] } }) }, CustomEvent: class { constructor(t, i) { this.type = t; this.detail = i && i.detail; } } });
  w.document.dispatchEvent = (e) => (w.document._l[e.type] || []).forEach((f) => f(e));
  const sheet = w.document.createElement("div"), body = w.document.createElement("div"); sheet.setAttribute("id", "sheet"); body.setAttribute("id", "sheet-body"); sheet.appendChild(body); w.document.body.appendChild(sheet); sheet.hidden = true;
  if (o.signedIn !== false) w.localStorage.setItem("olnu.auth", "1");
  let onClose = null;
  PN.openSheet = (title, fill, q) => { if (onClose) onClose(); body.innerHTML = ""; sheet.hidden = false; onClose = q && q.onClose; w.title = title; fill(body); };
  PN.closeSheet = () => { sheet.hidden = true; body.innerHTML = ""; if (onClose) onClose(); onClose = null; };
  for (const f of ["js/friendcard.js", "js/friendlist.js"].concat(o.page ? ["js/profilecard.js"] : [])) loadScript(f, w);
  const F = PN.friendCard;
  if (o.page) w.PROFCARD.init({ LIVE: true, rpc, parseData: (x) => x, openSheet: PN.openSheet, closeSheet: PN.closeSheet, toast: PN.toast, getName: () => "Anton" });
  else w.PROFCARD = { open: (x) => { PN.openSheet(x.name, (b) => { const v = { o: x, page: w.document.createElement("div"), body: b }; b.appendChild(v.page); w.v = v; F.top(v); }, { onClose: () => F.closed() }); return true; }, _swap: (v, x) => w.PROFCARD.open(x) };
  const text = () => (body.textContent || "").replace(/\s+/g, " ").trim(), btn = (c) => body.querySelector(c), line = () => (body.querySelector(".fc-line") || { textContent: "" }).textContent;
  return { w, PN, F, clock, calls, toasts, chats, body, sheet, text, btn, line, poll: (beers, cis) => { PN.s.beers = beers; if (cis) PN.s.checkins = cis; PN.s.firstLoadDone = true; F.onPoll(); } };
}
const quickCache = (q) => ({ open: () => Promise.resolve({ match: () => Promise.resolve(q ? { text: () => Promise.resolve(JSON.stringify(q)) } : null), delete: () => Promise.resolve(true) }) });
const ntfQuick = (d) => { const q = fns("sw.js", ["ntfQuick"], {}).ntfQuick(d); return q && JSON.parse(JSON.stringify(Object.assign({ at: Date.now() }, q))); };

/* ---------- 10 drinks or more: care, never "Skåla" ---------- */
test("care 1: the push 'Kolla läget med Erik' opens a card that says 'Hör av dig till Erik' from the first picture, never 'Skåla'", async () => {
  const q = ntfQuick({ url: "/?focus=81", tag: "olnu-81-f10", dg: "Kolla läget med Erik", body: "Ring eller gå dit. Vatten och en taxi hem hjälper." });
  const p = phone({ loaded: false, caches: quickCache(q) }); p.PN.s.pendingFocus = 81; p.F.boot(); await tick(5);
  assert.match(p.text(), /Hör av dig till Erik/); assert.doesNotMatch(p.text(), /Skåla/);
  const out = ntfQuick({ url: "/?focus=81", tag: "olnu-81-f1", dg: "Erik på Pitchers", body: "Sedan 21:04. Hänger du på?" });
  assert.equal(out.care, undefined, "the push about the first drink is no care push"); assert.equal(out.place, "Pitchers");
});
test("care 2: sw.js keeps the mark of the care push for the app", () => assert.match(read("sw.js"), /put\("\.\/__quick"[^\n]*care: data\.q\.care/));
test("care 14: the bar card: a friend at 10 or more has 'Hör av dig' and no Skål; the newest stands first, never the one with the most drinks", () => {
  const rows = [], mk = (tag, cls, html) => ({ html, appendChild(c) { rows.push(c.html); } }), F = phone().F;
  const env = { mk, esc: String, favAv: () => "", ico: () => "", I18N: { L: (s) => s }, window: { PN: { friendCard: F, friendList: { barFace: (n) => "[" + n + "]" } } } };
  fns("js/pnds.js", ["friendRows"], env).friendRows([pin(1, "Erik", { beer_count: 11, created_at: ago(200) }), pin(2, "Lisa", { beer_count: 4, created_at: ago(20) }), pin(3, "Ida", { created_at: ago(90) })], []);
  assert.deepEqual(rows.map((h) => /\[(\w+)\]/.exec(h)[1]), ["Lisa", "Ida", "Erik"]);
  assert.match(rows[2], /Hör av dig till Erik/); assert.doesNotMatch(rows[2], /data-skal|Skål/); assert.match(rows[2], /data-dmpin="1"/);
  assert.match(rows[0], /data-skal="2"/);
});
const crowd = (beers, F) => {   // the real skål door of app-crowd.js
  const sent = [], PN = { s: { beers, pollV2: "on", authed: true }, LIVE: true, friendCard: F }, mySkals = {}; let answer = null;
  const env = { PN, mySkals, U: { missing: () => false, errCode: (e) => e.message }, rpc: (fn, p) => { sent.push(p); return new Promise((ok) => { answer = ok; }); }, parseData: (x) => x, refresh: () => Promise.resolve(), t: () => "", tl: (s) => s,
    skalCount: (b) => b.skal_count | 0, document: { querySelectorAll: () => [], dispatchEvent() {} }, navigator: { onLine: true }, CustomEvent: class {}, window: {}, SKAL_WAIT: 15000 };
  const has = ["careFor"].filter((n) => functionSource(read("js/app-crowd.js"), n));
  return Object.assign(fns("js/app-crowd.js", ["skalPaint", "canSend", "whenSend", "skalSend", "skalFeel", "skalCall", "samePin", "beerById", "skalText"].concat(has), env), { PN, mySkals, sent, answer: (x) => answer(x) });
};
test("care 14b: no way in sends a skål to a friend at 10 or more (an old list, a push button)", async () => {
  const c = crowd([pin(1, "Erik", { beer_count: 10 }), pin(2, "Lisa")], phone().F);
  const r = await Promise.race([c.skalSend(c.PN.s.beers[0], {}), tick(20).then(() => ({ why: "sent" }))]);
  assert.equal(r.why, "care"); assert.equal(c.sent.length, 0); assert.match(c.skalText(r), /fråga hur det är/);
  c.skalSend(c.PN.s.beers[1], {}); await tick(5); assert.equal(c.sent.length, 1, "Lisa gets hers");
});
test("care map3d-1: the care card stands until its time is over; the holiday card and a map event wait behind it", () => {
  const box = { cls: "", classList: { add() {}, remove() {} }, hidden: true, offsetWidth: 1, style: {}, addEventListener() {}, setAttribute() {} }; let timers = [];
  const src = read("js/delight.js"), names = ["capCare", "caption", "capShow", "capNext"].filter((n) => functionSource(src, n));
  const env = { $: () => box, later: (f, ms) => timers.push([f, ms]), barOpen: () => false, capPlace() {}, mk: () => box, en: () => false, esc: String, capWords: String, document: { body: { appendChild() {} } }, window: {}, setTimeout: (f, ms) => timers.push([f, ms]) && timers.length, clearTimeout() {} };
  const D = new Function(...Object.keys(env), "var capQ = [], capCur = null;\n" + names.map((n) => functionSource(src, n)).join("\n") + "\nreturn { caption, capNext, up: () => capCur ? capCur.text : '' };")(...Object.values(env));
  D.caption({ text: "Oskar behöver en wingman", cls: "af-med-cap", ms: 6000, calm: 1, now: true });
  D.caption({ text: "Trettondag jul", cls: "dl-cap-hol", now: true, calm: 1, ms: 8000 }); assert.equal(D.up(), "Oskar behöver en wingman");
  D.caption({ text: "Bältdjur", ev: 1 }); assert.equal(D.up(), "Oskar behöver en wingman");
  D.capNext(); assert.equal(D.up(), "Trettondag jul", "the fun comes after it");
  D.caption({ text: "Lisa behöver en wingman", cls: "af-med-cap", ms: 6000, calm: 1, now: true }); assert.equal(D.up(), "Lisa behöver en wingman", "care goes over fun at once");
});

/* ---------- a person is an id, never a name ---------- */
const PEOPLE = [
  { key: "kA", friend_id: 31, friend: true, name: "Erik", out: true, groups: [G], find_key: "f31" },                                             // Erik A, out, in the group g1
  { key: "kB", friend_id: null, friend: false, name: "Erik", out: false, groups: [{ id: "g2", name: "Jobbet" }], find_key: "gg2:mB", add: { g: "g2", k: "mB" } },   // Erik B, at home, in g2
  { key: "kC", friend_id: 33, friend: true, name: "Erik", out: true, groups: [], find_key: "f33" },                                              // Erik C, a friend with no common group: he never has a named pin
  { key: "kL", friend_id: 34, friend: true, name: "Lisa", out: true, groups: [G], find_key: "f34" }];
const list = (people) => ({ data: { v: 1, people } });
const learn = (p) => Promise.resolve(p.F.folk && p.F.folk());   // (the old code has no folk(): there the test is red for what the card says)
test("name 2: three people called Erik, one is out: only his own card shows the place; the others show no place, no Skål and no 'Jag kommer'", async () => {
  const p = phone({ beers: [pin(11, "Erik", PITCH), pin(12, "Lisa")], rpc: { friend_list: list(PEOPLE) } }); await learn(p);
  const id = (o) => { const b = p.F.pinOf(o); return b && b.id; };
  assert.equal(id({ key: "kA", name: "Erik", live: true }), 11, "his own card, by the key");
  assert.equal(id({ fid: 31, name: "Erik", live: true }), 11); assert.equal(id({ g: G, k: "x", name: "Erik", live: true }), 11, "the only Erik in that group");
  assert.equal(id({ key: "kC", name: "Erik", live: true }), null, "a friend with no common group: the pin of the group mate is not his");
  assert.equal(id({ g: { id: "g2" }, k: "mB", name: "Erik", live: true }), null); assert.equal(id({ name: "Erik", friends: true, g: { id: "d", dm: true } }), null, "a chat with an Erik: two friends have that name");
  p.w.PROFCARD.open({ key: "kC", fid: 33, name: "Erik", live: true }); assert.match(p.text(), /Ute nu/); assert.doesNotMatch(p.text(), /Skåla|Jag kommer|sedan/);
});
test("name 2b: two members of ONE group with one name: no guess, also before friend_list is here", async () => {
  const two = [PEOPLE[0], { ...PEOPLE[1], groups: [G], find_key: "gg1:mB", add: { g: "g1", k: "mB" } }], beers = [pin(11, "Erik", PITCH)];
  const p = phone({ beers, avatar: { _caches: () => [{ n: { Erik: 2 }, byName: {}, byK: {} }] }, rpc: { friend_list: list(two) } });
  assert.equal(p.F.pinOf({ g: G, k: "mB", name: "Erik" }), null, "the names of the group (js/avatar.js) say that two are there"); await learn(p);
  assert.equal(p.F.pinOf({ g: G, k: "mB", name: "Erik" }), null); assert.equal(p.F.pinOf({ g: G, name: "Erik" }), null, "a name in the chat");
});
test("name 2c: the card was opened before friend_list was here: the wrong place goes as soon as it is known, and the right card keeps its place", async () => {
  const p = phone({ beers: [pin(11, "Erik", PITCH)], rpc: { friend_list: list(PEOPLE) } });
  p.w.PROFCARD.open({ key: "kC", fid: 33, name: "Erik", live: true }); await tick(5); assert.doesNotMatch(p.text(), /Skåla/);
  p.w.PROFCARD.open({ key: "kA", fid: 31, name: "Erik", live: true }); await tick(5); assert.match(p.text(), /Skåla med Erik/);
});
test("name 2d: a private message goes to the id of the person, never to an other one with the same name", async () => {
  const p = phone({ beers: [pin(11, "Erik", PITCH)], rpc: { friend_list: list(PEOPLE) } }); await learn(p);
  p.w.PROFCARD.open({ key: "kC", fid: 33, name: "Erik", live: true }); p.btn(".pc-dm").click(); await tick(5); assert.deepEqual(JSON.parse(JSON.stringify(p.chats.pop()[0])), { p_key: "kC" });
  await p.F.talk({ name: "Erik", b: p.PN.s.beers[0] }); assert.deepEqual(JSON.parse(JSON.stringify(p.chats.pop()[0])), { p_key: "kA" });
  await p.F.talk({ name: "Erik", ci: checkin("Erik") }); assert.equal(p.chats.length, 0, "a check-in has only a name, and three have it: no chat opens"); assert.match(p.toasts.pop()[0], /^Erik: Vi vet inte säkert vem det är/);
  assert.equal(await p.F.keyFor("Erik"), null); assert.equal(await p.F.keyFor("Lisa"), "kL");
});
test("name 11: a stranger in the chat of an event who has the name of my friend shows nothing of my friend (place, check-in, 'Hemma')", async () => {
  const ev = { g: { id: "ev1", name: "Pubquiz", ev: 1 }, name: "Oskar", is_me: false, noMsg: false }, ikv = [{ name: "Oskar", st: "hemma", friend: true }];
  const p = phone({ checkins: [checkin("Oskar")], ikv, rpc: { friend_list: list([{ key: "kO", friend_id: 5, friend: true, name: "Oskar", out: true, groups: [G] }]) } });
  p.w.PROFCARD.open(ev); await tick(5); assert.doesNotMatch(p.text(), /La Parma|Hemma|Hej/); p.F.known(p.w.v.fc, { known: false }); assert.doesNotMatch(p.text(), /La Parma|Hemma/);
  // a mate in an other group with the name of my friend: the check-in of my friend is not his
  assert.equal(p.F.ciOf({ g: { id: "g9" }, k: "x", name: "Oskar" }), null); assert.ok(p.F.ciOf({ key: "kO", name: "Oskar" }), "my friend himself");
  assert.match(read("js/social.js"), /PROFCARD\.open\(\{ g: \{ id: g\.id, name: g\.name, ev: g\.ev/, "the door says that it is an event");
});
test("name 2e: a name in a group chat that two members have opens nobody (it opened the first one)", async () => {
  const people = [{ k: "m1", name: "Erik" }, { k: "m2", name: "Erik" }, { k: "m3", name: "Lisa" }];
  const p = phone({ page: true, rpc: { avatars_for: { data: { people } }, person_profile: (q) => ({ data: { known: true, name: "x", key: "k" + q.p_k, groups: [] } }) } });
  p.w.PROFCARD.open({ g: G, name: "Erik", k: null, is_me: false }); await tick(20);
  assert.equal(p.calls.filter((c) => c[0] === "person_profile").length, 0); assert.match(p.text(), /Två i gruppen heter Erik/); assert.doesNotMatch(p.text(), /Skriv|Blockera|Lägg till/);
  p.w.PROFCARD.open({ g: G, name: "Lisa", k: null, is_me: false }); await tick(20); assert.equal(p.calls.filter((c) => c[0] === "person_profile").length, 1);
});
const bars = (PN) => loadScript("js/bars.js", { U: PN.U, PN, fetch: () => new Promise(() => {}), document: { addEventListener() {}, hidden: false } }).BARS;
test("name 19: the check-in of one Erik never moves the pin of the other Erik; with one Erik it does, as before", async () => {
  const A = pin(11, "Erik", PITCH), ci = checkin("Erik", { created_at: ago(30) }), at = async (people) => {
    const p = phone({ beers: [A], checkins: [ci], rpc: { friend_list: list(people) } }); await learn(p); const per = bars(p.PN).assign([A]).perBar, k = Object.keys(per)[0]; return [k ? per[k].bar.name : "", p.PN.friendList.out().length, p.F.ciList().length]; };
  assert.deepEqual(await at(PEOPLE), ["", 2, 1], "the pin stays at Pitchers, and 'Ute nu' has two rows"); assert.deepEqual(await at([PEOPLE[0], PEOPLE[3]]), ["La Parma", 1, 0]);
});
test("name 19b: two friends with one name are two rows in the bar card and two faces on the far map, each with its own card", () => {
  const A = pin(11, "Erik", { lat: 59.33, lng: 18.06 }), B = pin(12, "Erik"), rows = [], mk = (t, c, html) => ({ html, appendChild(x) { rows.push(x.html); } });
  fns("js/pnds.js", ["friendRows"], { mk, esc: String, favAv: () => "", ico: () => "", I18N: { L: (s) => s }, window: { PN: { friendCard: phone().F, friendList: { barFace: (n) => n } } } }).friendRows([A, B], []); assert.equal(rows.length, 2);
  const f = fns("js/zones.js", ["fdFriends"], { A: { beers: () => [A, B] } }).fdFriends(); assert.deepEqual(f.map((x) => [x.id, x.lat]), [[11, 59.33], [12, PARMA.lat]]);
});

/* ---------- a "no" is never silent, and a button of a push does something ---------- */
test("lost 3: a skål that did not go through is told also when the card is closed (toast with the name)", async () => {
  let end; const p = phone({ beers: [pin(12, "Ida")], skalSend: () => new Promise((ok) => { end = ok; }) });
  p.F.open(p.PN.s.beers[0]); p.btn(".fc-skal").click(); p.PN.closeSheet(); end({ ok: false, why: "net" }); await tick(5);
  assert.equal(p.toasts.length, 1); assert.match(p.toasts[0][0], /^Ida: .*Försök igen/); assert.equal(p.toasts[0][1].err, true);
  p.F.open(p.PN.s.beers[0]); p.btn(".fc-skal").click(); end({ ok: false, why: "net" }); await tick(5); assert.equal(p.toasts.length, 1, "the card is open: the answer stands in the card"); assert.match(p.line(), /Försök igen/);
});
test("lost 3b: 'Jag kommer' that failed is told when the card is closed; the rows of 'Ute nu' tell it in one toast", async () => {
  const p = phone({ beers: [pin(12, "Ida"), pin(13, "Lisa")], skalSend: () => Promise.resolve({ ok: false, why: "net" }) }); let end;
  p.PN.s.client = { functions: { invoke: () => new Promise((ok, no) => { end = no; }) } };
  p.F.open(p.PN.s.beers[0]); p.btn(".fc-come").click(); await tick(5); p.PN.closeSheet(); end(new Error("x")); await tick(5); assert.match((p.toasts.pop() || [""])[0], /^Ida: Kunde inte skicka/);
  p.PN.openSheet("Ute nu", (b) => p.PN.friendList.fill(b, p.PN.friendList.out())); p.btn(".fl-all").click(); p.PN.closeSheet(); await tick(450);
  assert.equal(p.toasts.length, 1); assert.match(p.toasts[0][0], /^(Ida, Lisa|Lisa, Ida): fel:net/);
});
test("lost 10: the button 'Jag kommer' in the push 'Erik är ute' (no bar in the text) is sent as soon as the first poll gives the place", async () => {
  const q = ntfQuick({ url: "/?focus=81", tag: "olnu-81-f1", dg: "Erik är ute", body: "Sedan 21:04. Hänger du på?" }), sent = [];
  const p = phone({ loaded: false, caches: quickCache(q) }); p.PN.s.client = { functions: { invoke: (n, x) => { sent.push(x.body); return Promise.resolve({ data: { sent: 1 } }); } } };
  p.PN.s.pendingFocus = 81; p.PN.s.pendingAct = "coming"; p.F.boot(); await tick(5); assert.equal(sent.length, 0);
  p.PN.s.beers = [pin(81, "Erik")]; p.PN.s.firstLoadDone = true; p.F.focus(81, p.PN.s.beers[0], "coming"); await tick(5);
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), [{ event: "coming", beer_id: 81 }]); assert.match(p.line(), /Erik vet att du kommer/);
  p.F.focus(81, p.PN.s.beers[0], "coming"); await tick(5); assert.equal(sent.length, 1, "once");
});
test("lost 13: a skål that failed can be sent again, also when a map poll came in between", async () => {
  const c = crowd([pin(81, "Lisa", { skal_count: 0 })], phone().F), b0 = c.PN.s.beers[0], p1 = c.skalSend(b0, {}); await tick(2);
  c.PN.s.beers = [pin(81, "Lisa", { skal_count: 0 })]; c.PN.s.beers.forEach((b) => { if (c.mySkals[b.id] != null) { b.i_skaled = true; b.skal_count = c.mySkals[b.id]; } });   // app-poll.js drawPoll
  c.answer({ error: { message: "timeout" } }); assert.equal((await p1).why, "net"); assert.equal(c.PN.s.beers[0].i_skaled, false); assert.equal(c.PN.s.beers[0].skal_count, 0);
  c.skalSend(c.PN.s.beers[0], {}); await tick(2); assert.equal(c.sent.length, 2, "the second tap goes out");
});

/* ---------- an open card or list follows the truth ---------- */
test("lie 9: 'Skriv' to a friend who has just gone home opens the chat by the key of the person", async () => {
  const p = phone({ beers: [pin(12, "Lisa")], rpc: { friend_list: list(PEOPLE) } }); p.F.onPoll(); p.PN.openSheet("Ute nu", (b) => p.PN.friendList.fill(b, p.PN.friendList.out()));
  const x = p.PN.friendList.out()[0]; p.PN.s.beers = [];   // the poll is in, the row is old
  p.PN.openSheet("Ute nu", (b) => p.PN.friendList.fill(b, [Object.assign({}, x, { b: Object.assign({}, x.b, { beer_count: 12 }) })])); p.btn(".fl-go").click(); await tick(5);
  assert.deepEqual(JSON.parse(JSON.stringify(p.chats.map((c) => c[0]))), [{ p_key: "kL" }]);
});
test("lie 9b: the chat door (js/dm.js): a dead pin is tried again by the key, and the words never say 'ni är inte vänner' about it", async () => {
  const asked = [], toasts = [], opened = [], keys = { 12: "kL" };
  const env = { off: false, A: { toast: (t) => toasts.push(t), parseData: (x) => x }, myName: () => "Anton", window: { PN: { friendCard: { idOf: (id) => Promise.resolve(keys[id] || null) } } }, codeOf: (e) => e.message, L: (s) => s, pick: (k) => "T:" + k, T: {}, byGid: () => null, TH: [], open: (t) => opened.push(t.group_id),
    rpc: (fn, q) => { asked.push(JSON.parse(JSON.stringify(q))); return Promise.resolve(q.p_key ? { data: { group_id: "d1" } } : { error: { message: "invalid_target" } }); } };
  const D = fns("js/dm.js", ["errText", "openWith"], env); D.openWith({ p_pin: "12" }, "Lisa", null); await tick(5);
  assert.deepEqual(opened, ["d1"]); assert.equal(asked[1].p_key, "kL"); assert.equal(asked[1].p_pin, undefined); assert.equal(toasts.length, 0);
  D.openWith({ p_pin: "99" }, "Nisse", null); await tick(5); assert.equal(toasts.length, 1); assert.doesNotMatch(toasts[0], /notFriend/); assert.equal(D.errText("not_friends"), "T:notFriend");
});
test("lie 4: a friend who has gone home is never 'Ute nu': from an old row, and when the next poll comes", () => {
  const p = phone({ beers: [] }); p.w.PROFCARD.open({ pin: "12", name: "Ida", is_me: false, live: true, g: G });
  assert.match(p.line(), /Ida är inte ute längre/); assert.doesNotMatch(p.text(), /Ute nu|Skåla/); p.poll([]); assert.match(p.line(), /Ida är inte ute längre/);
});
test("lie 4b: a friend who drives and leaves her bar: the open card says so at the next poll; when she goes on to an other bar, or takes a first drink, it follows her", () => {
  const maja = checkin("Maja"), p = phone({ checkins: [maja] }), open = () => p.w.PROFCARD.open({ name: "Maja", ci: 1, bar: maja.bar_id, is_me: false, live: true });
  open(); assert.match(p.line(), /La Parma/); p.poll([], [checkin("Maja", { bar_id: "x-pitchers", bar_name: "Pitchers", ...PITCH })]); assert.match(p.line(), /Pitchers/);
  p.poll([pin(21, "Maja", PITCH)], []); assert.match(p.text(), /Skåla med Maja/); p.poll([], []); assert.match(p.line(), /Maja är inte ute längre/);
  p.PN.s.checkins = [maja]; open(); p.poll([], []); assert.match(p.line(), /Maja är inte ute längre/); assert.doesNotMatch(p.text(), /Ute nu|Jag kommer/);
});
test("lie 4c: out, but with no pin that is surely this person: friend_list says when it is over", async () => {
  const me = { key: "kC", friend_id: 33, friend: true, name: "Kalle", out: true, groups: [] }, p = phone({ rpc: { friend_list: () => list([Object.assign({}, me)]) } });
  p.w.PROFCARD.open({ key: "kC", fid: 33, name: "Kalle", live: true }); await tick(5); assert.match(p.line(), /Ute nu/); p.poll([]); await tick(5); assert.match(p.line(), /Ute nu/, "still out");
  me.out = false; p.clock.skew = 90e3; p.poll([]); await tick(5); assert.match(p.line(), /Kalle är inte ute längre/);
});
test("lie 7: 'Ute nu' that stands open is built again when a poll says that somebody went home or came", async () => {
  const p = phone({ beers: [pin(12, "Ida"), pin(13, "Lisa")] }), FL = p.PN.friendList, draw = (b) => { if (!FL.fill(b, FL.out())) FL.empty(b); if (FL.keep) FL.keep(b, FL.out, draw); }; let n = 0;
  p.PN.openSheet("Ute nu", draw); assert.match(p.text(), /Ida/); p.poll([pin(13, "Lisa")]); assert.doesNotMatch(p.text(), /Ida/); assert.match(p.text(), /Lisa/);
  const row = p.btn(".fl-row"); p.poll([pin(13, "Lisa")]); assert.equal(p.btn(".fl-row"), row, "nothing new: the rows stand still"); p.poll([pin(13, "Lisa"), pin(14, "Maja")]); assert.match(p.text(), /Maja/);
  p.poll([]); assert.match(p.text(), /Ingen av dina vänner är ute just nu/); p.PN.openSheet("Annat", (b) => { n++; b.appendChild(p.w.document.createElement("p")); }); p.poll([pin(14, "Maja")]); assert.doesNotMatch(p.text(), /Maja/, "an other sheet is left alone"); assert.equal(n, 1);
  assert.match(read("js/zones.js"), /FL\.keep\(body, FL\.out, draw/, "the sheet of the town pill uses it");
});

/* ---------- the page of a person ---------- */
const goneErr = { error: { message: "invalid_target" } };
test("stuck 6: a push about a friend who has gone home ends in a card with words and a button, whatever answer comes first; 'Skriv' works", async () => {
  for (const first of ["poll", "profile"]) {
    const q = ntfQuick({ url: "/?focus=81", tag: "olnu-81-f1", dg: "Lisa på Pitchers", body: "Sedan 21:04." }); let answer;
    const p = phone({ page: true, loaded: false, caches: quickCache(q), rpc: { friend_list: list(PEOPLE), person_profile: () => new Promise((ok) => { answer = ok; }) } });
    p.PN.s.pendingFocus = 81; p.F.boot(); await tick(10); assert.match(p.text(), /Pitchers/);
    if (first === "poll") { p.poll([]); answer(goneErr); } else { answer(goneErr); await tick(5); p.poll([]); }
    await tick(5); assert.match(p.line(), /Lisa är inte ute längre/, first); assert.match(p.text(), /Skriv till Lisa/, first);
    p.btn(".fc-talk").click(); await tick(5); assert.deepEqual(JSON.parse(JSON.stringify(p.chats[0][0])), { p_key: "kL" }, first);
  }
});
test("stuck 6b: a person whom the server does not show any more: the small card opens and says so, with no Skål", async () => {
  const p = phone({ page: true, beers: [pin(9, "Nisse")], rpc: { friend_list: list([]), person_profile: goneErr } }); p.w.PROFCARD.open({ fid: 9, name: "Nisse", live: true }); assert.match(p.text(), /Skåla med Nisse/); await tick(5); assert.doesNotMatch(p.text(), /Skåla/);
  assert.match(p.text(), /Den här profilen går inte att visa/); assert.equal(p.btn(".pc-full").hidden, false);
});
test("wrong 12: after 'Blockera' the old buttons are gone; after 'Ta bort vän' nothing stands there twice", async () => {
  let d = { known: true, name: "Nisse", key: "kN", fr: "friend", fid: 7, dm: true, groups: [G], find_key: "f7" };
  const p = phone({ page: true, rpc: { friend_list: list([]), person_profile: () => ({ data: d }), friend_remove: { data: {} } } }); Object.assign(p.w, { INVITE: { openCreate() {} }, HITTA: { where() {} }, SAFETY: { block: (t) => t.onDone(), report() {} } });
  const n = (rx) => (p.text().match(rx) || []).length, go = (s) => p.btn(s).click();
  p.w.PROFCARD.open({ g: G, k: "m9", name: "Nisse" }); await tick(5); assert.equal(n(/Ni delar/g), 1); assert.equal(n(/Bjud in/g), 1);
  go(".pc-rm"); d = { ...d, fr: "none", add: { g: "g1", k: "m9" } }; go(".pc-rm-yes"); await tick(5); assert.equal(n(/Ni delar/g), 1, "'Ni delar' once"); assert.equal(n(/Lägg till vän/g), 1);
  d = { blocked: true, name: "Nisse", bid: "b1" }; go(".pc-block"); await tick(5);
  assert.match(p.text(), /Du har blockerat Nisse/); assert.match(p.text(), /Häv blockering/); assert.doesNotMatch(p.text(), /Lägg till vän|Bjud in|Hitta|Ni delar|Anmäl|Skriv/);
});

/* ---------- my own place ---------- */
// run one big function of an app part with a stand-in for everything that it calls
function whole(file, name, have) {
  const no = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === "then" ? undefined : no), apply: () => no });
  const env = new Proxy(have, { has: (t, k) => typeof k === "string", get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : k in globalThis ? globalThis[k] : no) });
  return new Function("env", "with (env) { " + functionSource(read(file), name) + "\nreturn " + name + "; }")(env);
}
const U0 = loadScript("js/util.js").U;
function locate() {
  const clock = { t: Date.now() }, on = {}, D = class extends Date { constructor(...a) { if (a.length) super(...a); else super(clock.t); } static now() { return clock.t; } };
  const map = { on() {}, getZoom: () => 15, getPane: () => ({ style: {} }), latLngToContainerPoint: () => ({ x: 195, y: 400 }), getSize: () => ({ x: 390, y: 844 }) };
  const PN = { s: { authed: true }, map, mod() {}, idle: { every() {} } }, icon = { addTo: () => ({ remove() {} }) };
  const w = loadScript("js/locate.js", { PN, U: U0, Date: D, FASTPOS: { last: null }, L: { marker: () => icon, divIcon: () => ({}) }, navigator: {}, setTimeout() {}, clearTimeout() {}, setInterval() {},
    document: { addEventListener(n, f) { (on[n] ||= []).push(f); }, getElementById: () => null, documentElement: { classList: { contains: () => false } }, hidden: false } });
  PN.showMe = (lat, lng, acc, at) => { PN.s.lastLoc = { lat, lng, acc, at }; w.LOCATE.mark(lat, lng, acc, at); }; w.LOCATE.init();
  return { w, PN, clock, on, fix: (p) => w.FASTPOS.onfix({ coords: { latitude: p.lat, longitude: p.lng, accuracy: 15 }, timestamp: clock.t }), cur: () => w.LOCATE._st.cur };
}
const HOME = { lat: 60.1474, lng: 15.1845 }, GRID = { lat: 60.145, lng: 15.18 };   // the server's grid point for an area pin
test("lie 8: after an ÖL! or Annat that is stored as an area my own marker follows me and gets old", () => {
  for (const [file, name, run] of [["js/app-beer.js", "beerDone", (f) => f({ ...GRID, beer_count: 1 }, { v2: true }, { ...HOME, precise: false }, false, 0, null)], ["js/drinks.js", "accepted", (f) => f({ ...HOME, precise: false, oc: 0 }, { ...GRID, other_count: 1 })]]) {
    const p = locate(); p.fix(HOME); assert.equal(p.cur().lat, HOME.lat);
    const api = { setLastLoc: (la, ln) => { p.PN.s.lastLoc = p.PN.placeOf(la, ln); } }, PN = new Proxy(p.PN, { get: (t, k) => (k in t ? t[k] : () => null) });
    run(whole(file, name, { PN, api: () => api, spoke: () => false, ghostNow: () => false, rpc: () => Promise.resolve({}) }));
    p.clock.t += 60 * 6e4; p.fix(PARMA); assert.equal(p.cur().lat, PARMA.lat, name + ": the next fix moves it"); p.clock.t += 120 * 6e4; p.w.LOCATE._beat(); assert.equal(p.cur().k, "none", name + ": two hours later it is not 'now'");
  }
});
test("wrong 16: 'Fortsätt med nytt konto' (no reload): my marker follows me again", () => {
  const p = locate(); p.fix(HOME); p.on["pn:forget-place"].forEach((f) => f()); assert.equal(p.cur(), null); p.fix(HOME); assert.equal(p.cur(), null, "signed out: nothing is kept");
  if (p.w.LOCATE.onAuthed) p.w.LOCATE.onAuthed(); p.PN.s.lastLoc = null; p.fix(PARMA); assert.equal(p.cur() && p.cur().lat, PARMA.lat);
});
test("lie 18: a drink at no bar, far from my check-in, ends the check-in (my friends saw me there until 05:00)", () => {
  const ran = (file, name, run) => { let n = 0; const PN = new Proxy({ s: {}, leftCheckin: () => { n++; return true; } }, { get: (t, k) => (k in t ? t[k] : () => null) }); run(whole(file, name, { PN, api: () => null, spoke: () => false, ghostNow: () => false, rpc: () => Promise.resolve({}) })); return n; };
  const beer = (spot, ghost) => ran("js/app-beer.js", "beerDone", (f) => f({ beer_count: 2 }, { v2: true }, spot, ghost, 1, null)), other = (h) => ran("js/drinks.js", "accepted", (f) => f(Object.assign({ oc: 0 }, h), { other_count: 1 }));
  assert.equal(beer({ ...FAR, precise: true }, false), 1); assert.equal(beer({ ...PARMA, _ciBar: { id: "x" } }, false), 0, "at a bar: the check-in goes there"); assert.equal(beer({ ...FAR }, true), 0, "Spökläge tells nobody");
  assert.equal(other({ ...FAR, precise: true }), 1); assert.equal(other({ ...PARMA, bar: { id: "x" } }), 0);
});
test("lie 18b: … only when the phone is sure: an exact place under 2 min old, more than 150 m away", () => {
  const go = (here) => { const sent = [], ls = { "olnu.checkin": { id: "x", ...PARMA, until: Date.now() + 1e7 } };
    const env = { PN: { s: { authed: true }, herePlace: () => here }, U: { haversine: U0.haversine, ls: { getJSON: (k) => ls[k] || null, del: (k) => { delete ls[k]; } } }, CI_KEY: "olnu.checkin", LIVE: true, ciGone: null, ciRedraw() {}, updateCounts() {}, refresh() {}, rpc: (f) => { sent.push(f); return Promise.resolve({}); } };
    fns("js/app-checkin.js", ["leftCheckin", "myCheckin"], env).leftCheckin(); return [sent.join(), !!ls["olnu.checkin"]]; };
  assert.deepEqual(go({ ...FAR, acc: 20 }), ["check_out", false]); assert.deepEqual(go(null), ["", true], "no exact place: nothing happens"); assert.deepEqual(go({ ...PITCH, acc: 20 }), ["", true], "160 m with an error of 20 m is not sure");
});

/* ---------- the rest ---------- */
test("battery 5: the QR reader does not load: the camera is shut when the phone gives it later; a second tap leaves no first camera running", async () => {
  const cams = [], toasts = [], node = () => ({ hidden: false, innerHTML: "", appendChild() {}, play() {}, setAttribute() {} }); let reader = () => Promise.reject(new Error("offline")); const give = [];
  const env = { A: { el: node, toast: (t) => toasts.push(t) }, U: {}, L: (s) => s, document: { body: { contains: () => true }, getElementById: () => ({ hidden: false }) }, qrReader: () => reader(), setTimeout: () => 1, clearTimeout() {},
    navigator: { mediaDevices: { getUserMedia: () => new Promise((ok) => give.push(() => { const t = { on: true, stop() { this.on = false; } }; cams.push(t); ok({ getTracks: () => [t] }); })) } } };
  const S = new Function(...Object.keys(env), "var scan = null, scanNo = 0;\n" + ["codeFrom", "stopScan", "startScan"].map((n) => functionSource(read("js/near.js"), n)).join("\n") + "\nreturn { startScan, stopScan };")(...Object.values(env));
  S.startScan(node(), () => {}); await tick(2); give.shift()(); await tick(2); assert.equal(cams[0].on, false, "the box is hidden, so the camera is off"); assert.equal(toasts.length, 1);
  reader = () => new Promise(() => {}); S.startScan(node(), () => {}); S.startScan(node(), () => {}); give.shift()(); give.shift()(); await tick(2); assert.deepEqual(cams.slice(1).map((c) => c.on), [false, true]); S.stopScan(); assert.equal(cams[2].on, false);
});
test("wrong 17: a photo that did not come is asked for again at the next draw; a collage with a hole is not offered to share", async () => {
  let drawn = [], net = "bad", asked = [], share = 0; const wait = () => tick(25);
  const ctx = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === "measureText" ? () => ({ width: 50 }) : k === "createLinearGradient" ? () => ({ addColorStop() {} }) : k === "drawImage" ? (i) => drawn.push(i.src) : () => {}), set: (t, k, v) => ((t[k] = v), true) });
  const node = (tag) => ({ tag, children: [], style: {}, classList: { add() {}, toggle() {} }, setAttribute() {}, appendChild(c) { if (c.tag === "button") share++; this.children.push(c); return c; }, insertBefore(c) { this.children.splice(1, 0, c); }, addEventListener() {}, getContext: ctx, toBlob(f) { f({ size: 1 }); } });
  class Im { constructor() { this.width = this.height = 10; } set src(v) { this._s = v; setTimeout(() => this.onload(), 1); } get src() { return this._s; } }
  const w = loadScript("js/bold-skal.js", { U: U0, BOLD: { on: () => true, add() {} }, document: { createElement: node, addEventListener() {} }, Image: Im, File: class {}, navigator: {} });
  const h = { id: 1, mine: true, group_name: "Ludvika Lager", posts: ["Anna", "Erik", "Ida"].map((name, i) => ({ photo_id: i + 1, name, in_time: true, rank: i + 1, sec: 20 })) };
  const photo = (id) => { asked.push(id); return net === "bad" && id === 2 ? Promise.reject(new Error("timeout")) : Promise.resolve("blob:" + id); };
  w.BOLD_SKAL.collage(node("div"), h, photo); await wait(); assert.equal(share, 0, "not with a hole"); net = "good"; asked = []; drawn = [];
  w.BOLD_SKAL.collage(node("div"), h, photo); await wait(); assert.deepEqual(drawn, ["blob:1", "blob:2", "blob:3"]); assert.equal(share, 1); asked = []; w.BOLD_SKAL.collage(node("div"), h, photo); await wait(); assert.deepEqual(asked, [], "all are there: the same collage stays");
  net = "bad"; h.id = 2; for (let i = 0; i < 9; i++) { w.BOLD_SKAL.collage(node("div"), h, photo); await wait(); } assert.equal(asked.length, 21, "a photo that never comes: 1 + 6 tries, then the collage stays"); assert.equal(share, 2);
});
test("wrong 15: my own row never says that I was 'sist sedd'", () => {
  const S = loadScript("js/sincewhen.js", { PN: { U: { ...U0, timeHM: () => "18:20" }, s: { checkins: [] } }, I18N: { lang: "sv" } }).PN.since, b = { id: 5, precise: true, beer_count: 1, other_count: 0, created_at: ago(200) };
  assert.equal(S.line({ ...b, is_mine: true }), "ute sedan 18:20"); assert.equal(S.line({ ...b, friend_name: "Ida" }), "sist sedd 18:20", "a friend: as before");
});
test("lie map3d-5: our database stops a call after 8 s: the list says that the fault is ours, not 'Dåligt nät'", () => {
  const w = makeWin({ PN: {} }); loadScript("js/pnfill.js", w); const k = w.PN.fill.kind;
  assert.equal(k({ error: { code: "57014", message: "canceling statement due to statement timeout" }, status: 500 }), "busy"); assert.equal(k({ error: { code: "55P03", message: "canceling statement due to lock timeout" }, status: 500 }), "busy"); assert.equal(k({ error: { code: "53300", message: "too many connections" }, status: 500 }), "busy");
  assert.equal(k({ error: { message: "timeout" } }), "slow", "no answer in 15 s: the net"); assert.equal(k({ error: { message: "Failed to fetch" }, status: 0 }), "slow");
});
