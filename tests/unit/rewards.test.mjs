// rewards.test.mjs (lane rewards, 1 Jan 2027). Real files, small fakes, no browser. Old code: REW_DOCS=<old docs folder>.
//   A  "Ditt 2026": in January every door opens the year that is over, never an empty 2027. The message about the year: all January.
//   B  no reward for the glass: no points and no buzz for a beer, no drinking joke on the rank card, no number of drinks in the year story or in a text or a picture to share
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { DOCS as D0 } from "./load.mjs";

const DOCS = process.env.REW_DOCS || D0, JS = path.join(DOCS, "js"), read = (f) => fs.readFileSync(path.join(JS, f), "utf8");
const tick = () => new Promise((r) => setImmediate(r)), tock = async () => { for (let i = 0; i < 6; i++) await tick(); };

// a page with almost nothing in it: what a file asks for at load or in a call gives an empty answer
function page(iso, lang) {
  const store = {}, off = Date.parse(iso) - Date.now(), R = Date, timers = [];
  class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }
  const el = (tag) => { const e = { tag, children: [], style: { setProperty() {}, removeProperty() {} }, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, setAttribute(k, v) { e["@" + k] = String(v); }, getAttribute: (k) => e["@" + k] ?? null, hasAttribute: (k) => "@" + k in e,
    appendChild: (c) => (e.children.push(c), c), insertBefore: (c) => (e.children.push(c), c), addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], remove() {}, closest: () => null, contains: () => false }; return e; };
  const sb = { console, Date: D, Intl, Math, JSON, Promise, Proxy, Reflect, Object, Array, String, Number, isFinite, parseInt, parseFloat, performance: { now: () => 0 },
    setTimeout: (f, ms) => timers.push([ms | 0, f]), clearTimeout: (n) => { if (timers[n - 1]) timers[n - 1][1] = () => {}; }, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0, fetch: () => Promise.reject(new Error("no network")),
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, CustomEvent: function () {}, MutationObserver: function () { this.observe = () => {}; this.disconnect = () => {}; },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, navigator: { language: "sv-SE", userAgent: "node" }, location: { pathname: "/", search: "", hash: "", href: "http://x/", hostname: "x", origin: "http://x" }, history: { replaceState() {} } };
  const body = el("body"); body.contains = () => true;
  sb.document = { readyState: "complete", addEventListener() {}, createElement: el, createTextNode: (t) => ({ t }), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], head: el("head"), body, documentElement: Object.assign(el("html"), { lang: "sv" }), scripts: [] };
  sb.window = sb.self = sb.globalThis = sb; if (lang) store["olnu.lang"] = lang; vm.createContext(sb);
  sb.run = (f) => vm.runInContext(read(f), sb, { filename: f }); sb.store = store; sb.el = el;
  sb.go = async (ms) => { const a = timers.filter((t) => t[0] <= ms && !t.done); a.forEach((t) => { t.done = 1; }); for (const t of a) t[1](); await tock(); };
  return sb;
}
const YEAR = { 2026: { nights: 31, beers: 96, bars: 9, towns: 3, skal_given: 21, skal_got: 16, home_nights: 27, fav_bar_id: "b1", fav_bar_name: "Pitchers", fav_bar_nights: 12, best_evening: "2026-08-14", best_bars: 3, title: "Löjtnant Lager" }, 2027: { nights: 0 } };
// the server: my_wrapped counts back from today's year, as the SQL does (0018_after.sql)
function server(sb, years, calls) {
  return (fn, p) => {
    calls.push([fn, p]);
    if (fn !== "my_wrapped") return Promise.resolve({ data: null, error: { code: "PGRST202", message: "Could not find the function" } });
    const y = +new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Stockholm", year: "numeric" }).format(new sb.Date()) - p.p_offset, d = p.p_kind === "year" ? Object.assign({ kind: "year", from: y + "-01-01", nights: 0 }, years[y]) : { kind: "month", from: "2026-12-01", nights: 2 };
    return Promise.resolve({ data: d, error: null });
  };
}
function after(iso, years) {
  const sb = page(iso), calls = [], shown = [], toasts = [];
  ["util.js", "dialekt.js", "after-content.js"].forEach(sb.run); sb.PN = sb.PN || {}; sb.PN.mod = () => {};
  sb.PN.popq = { offer: (o) => { if (sb.busyMap) sb.waits = o; else o.show(); return true; } };   // the one gate for what nobody asked for (js/popq.js, lane drinks2 2 Jan 2027); busyMap = a game, a page or a sheet is open
  sb.run("after.js");
  const api = { LIVE: true, authed: () => true, el: (t, a, k) => { const e = sb.el(t); Object.assign(e, a); (k || []).filter(Boolean).forEach((c) => e.appendChild(c)); return e; }, btn: (t, c, f) => ({ text: t, fn: f }), parseData: (x) => x, sheetOpen: () => false, closeSheet() {}, openSheet: (t) => shown.push(t),
    toast: (m, o) => toasts.push([m, o]), rpc: server(sb, years || YEAR, calls), map: { on() {} }, beers: () => [], bars: () => [], renderTicker() {}, updateCounts() {}, showGroups() {}, copyText() {} };
  sb.PN.yearStory = { show: (d) => { shown.push("story " + String(d.from).slice(0, 4)); return true; } };   // the look of lane pages, when it is there
  sb.AFTER.init(api);
  return { sb, calls, shown, toasts, years: () => shown.map((t) => (/20\d\d/.exec(t) || ["empty"])[0]) };
}

test("A: 1 January: 'the year' opens 2026, also where the door says 'this year'", async () => {
  const x = after("2027-01-01T12:00:00+01:00");
  x.sb.AFTER.openWrapped("year", 0); await tock();
  assert.deepEqual(x.years(), ["2026"], JSON.stringify(x.shown));
  x.sb.AFTER.openWrapped("year", 1); await tock();
  assert.deepEqual(x.years(), ["2026", "2026"]);
});
test("A: after the first night out of 2027 'this year so far' is 2027; 2026 stays one tap away", async () => {
  const x = after("2027-01-20T12:00:00+01:00", { 2026: YEAR[2026], 2027: { nights: 1, bars: 1 } });
  x.sb.AFTER.openWrapped("year", 0); await tock(); x.sb.AFTER.openWrapped("year", 1); await tock();
  assert.deepEqual(x.years(), ["2027", "2026"]);
});
test("A: the message about the year comes on any day of January, once; a month keeps its first 3 days", async () => {
  const day = async (iso) => { const x = after(iso); x.sb.AFTER.onAuthed(); await x.sb.go(4000); await x.sb.go(60000); return x; };
  for (const d of ["2027-01-01", "2027-01-03", "2027-01-10", "2027-01-31"]) {
    const x = await day(d + "T14:00:00+01:00");
    assert.ok(x.calls.some(([f, p]) => f === "my_wrapped" && p.p_kind === "year" && p.p_offset === 1), d + ": the year is asked for");
    assert.equal(x.sb.store["olnu.afWrapped"], "2027-1", d + ": and noted, so it comes once");
  }
  for (const d of ["2027-02-04", "2026-11-12"]) assert.ok(!(await day(d + "T14:00:00+01:00")).calls.some(([f]) => f === "my_wrapped"), d + ": no story");
  assert.ok((await day("2027-02-02T14:00:00+01:00")).calls.some(([f, p]) => f === "my_wrapped" && p.p_kind === "month"), "2 February: the month");
});

test("A: 'Ditt 2026 är klart' comes only in the daytime and only on the free map; a night out or a game does not eat it (lane drinks2; before: over the title of a game at 21:40)", async () => {
  for (const t of ["21:40", "02:10", "08:30", "18:00"]) { const n = after("2027-01-15T" + t + ":00+01:00"); n.sb.AFTER.onAuthed(); await n.sb.go(4000); await n.sb.go(60000); assert.deepEqual(n.toasts, [], t); assert.equal(n.sb.store["olnu.afWrapped"], undefined, t + ": it is still to come"); }
  const g = after("2027-01-16T13:00:00+01:00"); g.sb.busyMap = true; g.sb.AFTER.onAuthed(); await g.sb.go(4000); await g.sb.go(60000); assert.deepEqual(g.toasts, []); assert.equal(g.sb.store["olnu.afWrapped"], undefined);
  assert.equal(g.sb.waits.prio, "social", "social = the gate waits for an idle map"); g.sb.waits.show(); assert.equal(g.toasts.length, 1); assert.match(g.toasts[0][0], /^Ditt 2026 är klart\.$/); assert.equal(g.sb.store["olnu.afWrapped"], "2027-1");
});
test("A: a new user in January who was out yesterday: her profile says '1 kväll i år', and every door opens her 2027. No joke about the sofa (lane drinks2)", async () => {
  const none = { 2026: { nights: 0 }, 2027: { nights: 1, fav_bar_name: "Pitchers" } }, p = await hero("2027-01-10T12:00:00+01:00", none);
  assert.deepEqual(p.tile, ["1", "kväll i år"]); assert.deepEqual(p.opens, ["year", 0]); assert.match(p.fav, /Stamkrog i år: /); assert.equal(p.door, false);
  const x = after("2027-01-10T12:00:00+01:00", none); x.sb.AFTER.openWrapped("year", 1); await tock(); x.sb.AFTER.openWrapped("year", 0); await tock(); assert.deepEqual(x.years(), ["2027", "2027"]); assert.deepEqual(x.toasts, []);
  const z = after("2027-01-10T12:00:00+01:00", {}); z.sb.AFTER.openWrapped("year", 1); await tock(); assert.equal(z.shown.length, 0); assert.deepEqual(z.toasts.map((t) => t[0]), ["Här visas ditt år efter din första kväll ute."]);
  assert.equal((await hero("2027-01-10T12:00:00+01:00", {})).tile.join(" "), "0 kvällar i år"); for (const f of ["after.js", "yearstory.js", "profile.js"]) assert.doesNotMatch(read(f), /[Ss]offan tackar/);
});

// my profile card as text
async function hero(iso, years, lang) {
  const sb = page(iso, lang), calls = [], opened = [];
  ["util.js"].forEach(sb.run); if (lang) sb.I18N = { lang, rank: (t) => t, L: (s, e) => e }; sb.PN = sb.PN || {};
  sb.AFTER = { openWrapped: (k, o) => opened.push([k, o]) }; sb.PNI = { svg: (n) => "<svg data-i='" + n + "'></svg>" };
  sb.run("profile.js");
  const box = sb.el("div"); let html = "", gone = false, click = null; const wrap = { remove() { gone = true; } };
  Object.defineProperty(box, "innerHTML", { get: () => html, set: (v) => { html = v; gone = false; } });
  box.querySelector = (q) => (q === ".pf-wrap" && /class="pf-wrap"/.test(html) && !gone ? wrap : null); box.addEventListener = (e, f) => { if (e === "click") click = f; };
  sb.PROFIL.init({ LIVE: true, authed: () => true, el: () => box, parseData: (x) => x, getName: () => "Anton", rpc: server(sb, years || YEAR, calls) });
  sb.PROFIL.profileHead(sb.el("div")); const first = { door: /class="pf-wrap"/.test(html) && !gone }; await tock();
  const tap = (k) => { opened.length = 0; click({ target: { closest: () => ({ disabled: false, getAttribute: () => k }) } }); return opened[0] || null; };
  const tile = /data-pf="(\w+)"[^>]*><b>(\d+)<\/b><span>((?:kväll|night)[^<]*)</.exec(html) || [];
  return { first, door: /class="pf-wrap"/.test(html) && !gone, title: (/pf-wrap-t"><b>([^<]*)/.exec(html) || [])[1], tile: [tile[2], tile[3]], opens: tile[1] ? tap(tile[1]) : null, doorOpens: tap("wrap"), fav: (/class="pf-fav">[^<]*<b>/.exec(html) || [""])[0], html, sb };
}
test("A: 1, 10 and 31 January: the profile has the door 'Ditt 2026', the numbers are 2026 and the tile opens 2026", async () => {
  for (const d of ["2027-01-01T00:30:00+01:00", "2027-01-10T12:00:00+01:00", "2027-01-31T23:30:00+01:00"]) {
    const p = await hero(d);
    assert.ok(p.first.door && p.door, d + ": the door stands there from the first picture"); assert.equal(p.title, "Ditt 2026"); assert.deepEqual(p.doorOpens, ["year", 1]);
    assert.deepEqual(p.tile, ["31", "kvällar 2026"], d); assert.deepEqual(p.opens, ["year", 1], d + ": the tile opens the year that it counts"); assert.match(p.fav, /Stamkrog 2026: /);
  }
  assert.deepEqual((await hero("2027-01-10T12:00:00+01:00", null, "en")).tile, ["31", "nights in 2026"]);
});
test("A: who opened the year from the profile does not get the message about it afterwards", async () => {
  const x = after("2027-01-10T12:00:00+01:00"); x.sb.AFTER.onAuthed(); await x.sb.go(0);
  x.sb.AFTER.openWrapped("year", 1); await tock(); await x.sb.go(4000); await x.sb.go(60000);
  assert.equal(x.shown.length, 1); assert.deepEqual(x.toasts.filter(([m]) => /2026/.test(m)), [], JSON.stringify(x.toasts));
  const y = after("2027-01-10T12:00:00+01:00"); y.sb.AFTER.onAuthed(); await y.sb.go(4000); await y.sb.go(60000);
  assert.equal(y.toasts.filter(([m]) => /2026/.test(m)).length, 1, "who did not: one message"); y.toasts.find(([m]) => /2026/.test(m))[1].action.fn(); assert.equal(y.years().at(-1), "2026");
});
test("the line under my name never asks for one more drink", async () => {
  for (const lang of [null, "en"]) for (let i = 0; i < 60; i++) { const p = await hero("2026-12-12T21:00:00+01:00", null, lang), t = (/class="pf-line">([^<]*)/.exec(p.html) || [])[1]; assert.ok(t); assert.doesNotMatch(t, /en till|int(&#39;|')? ikväll|one more/i); }
});
test("A: from 1 February the card is as before: this year, no door", async () => {
  const p = await hero("2027-02-01T00:10:00+01:00", { 2027: { nights: 4, fav_bar_name: "Pitchers" }, 2026: YEAR[2026] });
  assert.equal(p.door, false); assert.deepEqual(p.tile, ["4", "kvällar i år"]); assert.deepEqual(p.opens, ["year", 0]); assert.match(p.fav, /Stamkrog i år: /);
});
test("A: no night out in 2026 (a new user): no door to an empty year, and the phone remembers it", async () => {
  const none = { 2026: { nights: 0 }, 2027: { nights: 1 } }, p = await hero("2027-01-10T12:00:00+01:00", none);
  assert.equal(p.door, false); assert.equal(p.sb.store["olnu.pfYear"], "2026:0");
});

/* ---------- B: no reward for the glass ---------- */
// my_meriter answers; what the phone says and how it buzzes 1.4 s later
async function points(events) {
  const sb = page("2026-12-12T21:00:00+01:00"), said = [], buzz = [];
  ["util.js", "dialekt.js"].forEach(sb.run); sb.FX = { vibrate: (p) => buzz.push(p) };
  sb.store[(/LAST_KEY = "([^"]+)"/.exec(read("meriter.js")) || [])[1]] = "40";
  sb.run("meriter.js");
  sb.MERITER.init({ LIVE: true, authed: () => true, parseData: (x) => x, updateCounts() {}, toast: (m) => said.push(m), rpc: () => Promise.resolve({ data: { meriter: 103, last_id: 44, events }, error: null }), el: (t) => sb.el(t) });
  if (sb.MERITER.onAuthed) sb.MERITER.onAuthed(); if (sb.MERITER.onPoll) sb.MERITER.onPoll([]); await tock(); for (let i = 0; i < 4; i++) await sb.go(4000);
  return { said, buzz };
}
test("B, C1: a beer gives no points pop-up and no buzz; the night with friends still does", async () => {
  const beer = await points([{ id: 41, kind: "drink", pts: 5 }]);
  assert.deepEqual(beer, { said: [], buzz: [] }, "a beer alone: silence");
  const both = await points([{ id: 41, kind: "drink", pts: 5 }, { id: 42, kind: "squad", pts: 10 }]);
  assert.equal(both.said.length, 1); assert.match(both.said[0], /^\+10 (meriter|poäng)/, "only the 10 for the squad: " + both.said[0]);
});

// the lines of the rank card: the built-in list (plain Swedish) and each region pack
function rankLines() {
  const sb = page("2026-12-12T21:00:00+01:00"); ["util.js", "dialekt.js"].forEach(sb.run);
  const dir = path.join(JS, "dialekt-packs"), raw = {};
  for (const f of fs.readdirSync(dir).filter((f) => /^sv-.*\.js$/.test(f))) { const cap = {}; vm.runInNewContext(fs.readFileSync(path.join(dir, f), "utf8"), { window: { DIALEKT: { register: (n, P) => { cap.P = P; } } }, document: { addEventListener() {} } }); raw[f.slice(0, -3)] = (cap.P || {})["medal.levelup"] || []; }
  sb.PN = { mod() {} }; sb.run("medals.js");
  return { app: [...sb.MEDALS.LEVEL_LINES], raw };
}
const DRINKY = /törst|dryckesegenskap|kall öl|ölaura|mellan ölen känns|ta en öl/i;
test("B, C11: no joke on the rank card says that you drink more or better, also not in a dialect", () => {
  const { app, raw } = rankLines();
  assert.ok(app.length >= 30, "the other jokes stay: " + app.length); assert.deepEqual(app.filter((t) => DRINKY.test(t)), []);
  for (const k of Object.keys(raw)) assert.deepEqual([...raw[k]].map((x) => (typeof x === "string" ? x : x.t || "")).filter((t) => DRINKY.test(t)), [], k);
  assert.equal(raw["sv-dalarna"].length, app.length, "Dalarna is read row by row: the two lists keep the same length");
});

// C8 + C10: what a person can send to others, and the year
const GLASS = /[🍺🍻🔥🚁]|\b(öl|beers?|drycker|drinks)\b/iu, exists = (f) => fs.existsSync(path.join(JS, f));
test("B, C8: the text of my night has no row of beers, no fire, no helicopter and no number of drinks", () => {
  const sb = page("2026-12-12T09:00:00+01:00"); sb.run("util.js"); sb.run("koden.js");
  for (const drinks of [0, 1, 5, 11]) { const t = sb.KODEN.text({ evening: "2026-12-11", out: true, drinks, bars: 3, skal_given: 3, skal_got: 4, home: true }); assert.doesNotMatch(t, GLASS, t); assert.ok(!t.includes("11") && /3/.test(t) && /7/.test(t), t); }
});
test("B, C8: the picture of the morning with the box 'Öl' first is gone", () => {
  assert.doesNotMatch(read("after.js"), /\[L\("Öl", "Beers"\)/); assert.doesNotMatch(read("after.js"), /HANGOVER/);
});
function year(d, lang) {
  assert.ok(exists("yearstory.js"), "the old look: '96 öl loggade' stands on page 1 and page 5");
  const sb = page("2027-01-01T12:00:00+01:00"); ["util.js", "dialekt.js", "after-content.js"].forEach(sb.run); if (lang) sb.I18N = { lang }; sb.PN = { mod() {} }; sb.run("yearstory.js");
  const w = sb.PN.yearStory.pages(Object.assign({ kind: "year", from: "2026-01-01" }, d)), t = []; w.cards.forEach((c) => { ["kick", "title", "sub", "punch", "note"].forEach((k) => c[k] && t.push(c[k])); (c.stats || []).forEach((s) => t.push(s[0] + " " + s[1])); });
  return { w, all: t.join(" | "), kinds: [...w.cards].map((c) => c.kick) };
}
test("B, C10: no number of beers in 'Ditt 2026', with 1, 3, 5 and 31 nights, Swedish and English", () => {
  for (const lang of [null, "en"]) for (const nights of [1, 3, 5, 31]) for (let i = 0; i < 40; i++) {   // the funny lines are picked by chance: many tries
    const { all } = year(Object.assign({}, YEAR[2026], { nights, beers: 96, others: 11, fav_bar_nights: Math.ceil(nights / 3) }), lang);
    assert.doesNotMatch(all.replace(/Ölgud\w*/g, ""), GLASS, all); assert.doesNotMatch(all, /\b96\b/, all); assert.doesNotMatch(all, /(^|\| )\p{Ll}/u, "a sentence begins with a capital letter: " + all); assert.match(all, /\b2026\b/);
  }
});
test("A: a small year has fewer pages and right words; 'tryggt hemma' of 2026 is not shown (the button had no door)", () => {
  const one = year({ nights: 1, bars: 1, home_nights: 1, fav_bar_id: "b", fav_bar_name: "Pitchers", fav_bar_nights: 1, best_evening: "2026-12-12", title: "Menig Mellanöl" });
  assert.ok(!/1 kvällar/.test(one.all) && /1 kväll ute/.test(one.all), one.all); assert.deepEqual(one.kinds.filter((k) => /Stamkrogen|Bästa kvällen/.test(k)), [], "no regular bar and no best night out of one night");
  const big = year(YEAR[2026]); assert.ok(big.kinds.includes("Stamkrogen") && big.kinds.includes("Bästa kvällen")); assert.doesNotMatch(big.all, /tryggt hemma|jag är hemma|27/);
  assert.match(year(Object.assign({}, YEAR[2026], { from: "2027-01-01" })).all, /27 gånger tryggt hemma/, "from 2027 the button works, so the number is right");
});
