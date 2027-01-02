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
  const calls = [], toasts = [], chats = [], rpc = (fn, p) => { calls.push([fn, p]); const a = (o.rpc || {})[fn]; return Promise.resolve(typeof a === "function" ? a(p) : a || { error: { message: "no_answer" } }); };
  const U = { ...loadScript("js/util.js").U, timeHM: () => "21:10", haversine: loadScript("js/util.js").U.haversine };
  const PN = { s: { beers: o.beers || [], checkins: o.checkins || [], firstLoadDone: o.loaded !== false, authed: true, markerById: {} }, U, LIVE: true, PUSH_ON: true, rpc, parseData: (x) => x, mod() {}, toast: (t, q) => { toasts.push([t, q || {}]); return null; },
    getName: () => "Anton", skalSend: o.skalSend, skalText: (r) => "fel:" + r.why, whenSend: () => Promise.resolve(true) };
  const w = makeWin({ PN, U, I18N: { lang: "sv", L: (s) => s }, DM: { openWith: (p, n) => chats.push([p, n]), tipBeer: o.tipBeer, list: () => [] }, caches: o.caches, AVATAR: o.avatar, PNUI: { _ikv: () => ({ d: { people: o.ikv || [] } }) }, CustomEvent: class { constructor(t, i) { this.type = t; this.detail = i && i.detail; } } });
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
  return { w, PN, F, calls, toasts, chats, body, sheet, text, btn, line, poll: (beers, cis) => { PN.s.beers = beers; if (cis) PN.s.checkins = cis; PN.s.firstLoadDone = true; F.onPoll(); } };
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
