// Lane pages, 1 Jan 2027 (research T15 3.5 A): the morning report tells what WE did, never where one person was.
// Old report: "23:40 Oskar drog vidare till Lobbybaren", "00:40 Anton hemma", "Oskar · Hemma 02:41 · släckte lyset",
// "Robban · Spöket · sågs aldrig", names on each picture that can be shared. In a small town this can hurt people.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { DOCS } from "./load.mjs";

const at = (h, m) => new Date(Date.UTC(2027, 0, h >= 12 ? 15 : 16, h - 1, m)).toISOString();   // Swedish time, the night of Fri 15 Jan 2027 (CET = UTC + 1)
const PI = { bar_id: "p", name: "Pitchers", lat: 60.1499, lng: 15.1867 }, LA = { bar_id: "l", name: "La Parma", lat: 60.1509, lng: 15.1886 }, LO = { bar_id: "o", name: "Lobbybaren", lat: 60.1531, lng: 15.1932 };
const P = (name, first, last, home, o) => Object.assign({ k: "k-" + name, name, is_me: name === "Anton", first_at: first, last_at: last, first_place: "Pitchers", bars: 2, said_ute: true, said_at: at(18, 30), home_at: home, skal: 1, driver: false, out: !!first }, o);
function night(o = {}) {
  return Object.assign({ v: 1, night: at(4, 0), evening: "2027-01-15", group: { id: "g1", name: "Ludvika Lager" }, groups: [],
    people: [P("Anton", at(20, 47), at(0, 10), at(0, 40)), P("Oskar", at(21, 1), at(2, 10), at(2, 41)), P("Ida", at(21, 30), at(0, 50), at(1, 0)), P("Lisa", at(22, 0), at(23, 50), at(0, 20)),
      P("Robban", null, null, null, { said_at: at(18, 30) })],
    stops: [["Anton", at(20, 47), PI], ["Oskar", at(21, 1), LA], ["Ida", at(21, 30), LA], ["Lisa", at(21, 58), LA], ["Anton", at(22, 4), LA], ["Oskar", at(23, 40), LO], ["Ida", at(0, 5), LO]].map(([k, t, b]) => Object.assign({ k: "k-" + k, at: t }, b)),
    homes: [{ lat: 60.156, lng: 15.177 }], prev: { evening: "2027-01-08", n_out: 3, bars: 2, last_home: at(1, 30) }, ghost_me: false }, o);
}
// the real files in a sandbox: the texts of js/after-content.js and the report js/after2.js
function load() {
  const w = { localStorage: { getItem: () => null, setItem() {} }, location: { search: "", href: "http://x/", pathname: "/", hash: "" }, navigator: {}, history: { state: null }, console, Intl, Date, setTimeout, clearTimeout, URL, URLSearchParams,
    document: { addEventListener() {}, documentElement: { lang: "sv" } }, addEventListener() {} };
  w.window = w;
  const c = vm.createContext(w);
  for (const f of ["js/after-content.js", "js/wedid.js", "js/after2.js"]) {
    if (f === "js/wedid.js" && !fs.existsSync(path.join(process.env.PAGES_DOCS || DOCS, f))) continue;   // the old code
    let src = fs.readFileSync(path.join(process.env.PAGES_DOCS || DOCS, f), "utf8");
    if (f === "js/after-content.js") src = src.slice(src.indexOf("/* lane:after A2 (10 Nov)"));   // only the texts of the report
    vm.runInContext(src, c, { filename: f });
  }
  return w.AFTER2;
}
// everything that a page of the report can show, as one text per page
const words = (c) => [c.kick, c.title, c.sub, c.line, c.punch].concat(c.lines || [], (c.items || []).map((x) => x.text || ""), (c.items || []).map((x) => (x.place ? "" : x.name || ""))).filter(Boolean).join(" | ");
const NAMES = /Anton|Oskar|Ida|Lisa|Robban/, CLOCK = /\b([01]\d|2[0-3]):[0-5]\d\b/, PLACE = /Pitchers|La Parma|Lobbybaren/;

test("trust: no page has the name of a person together with a clock time or a place", () => {
  const m = load()._model(night());
  for (const c of m.cards) {
    const t = words(c);
    assert.ok(!(NAMES.test(t) && CLOCK.test(t)), "a name and a time: " + t);
    assert.ok(!(NAMES.test(t) && PLACE.test(t)), "a name and a place: " + t);
  }
  for (const p of m.people) assert.ok(!CLOCK.test(p.aw.name + p.aw.fact + p.aw.line) && !PLACE.test(p.aw.fact), p.name + ": " + p.aw.fact);
});
test("trust: nobody gets a title for not coming, and nobody is told that somebody stayed home", () => {
  const m = load()._model(night());
  assert.ok(!m.people.some((p) => p.name === "Robban"), "Robban said yes and never came: he is not in the report");
  assert.ok(!m.cards.some((c) => NAMES.test(words(c)) && /Spöket|sågs aldrig/.test(words(c))));
});
test("trust: a place comes only when 3 or more were there at the same time, with a rounded time and no name", () => {
  const A = load(), m = A._model(night());
  const line = m.tog && Array.from(m.tog, (x) => x.n + " " + x.name + " " + A.when(x.t));
  assert.deepEqual(line, ["4 La Parma 22:30"]);   // Oskar, Ida, Lisa, Anton. Pitchers (1 person) and Lobbybaren (2 persons) never show
  const html = A._card(m.cards.find((c) => c.type === "we"), m);
  assert.match(html, /Ni var 4 på La Parma vid 22:30/);
  assert.ok(!NAMES.test(html) && !/Pitchers|Lobbybaren/.test(JSON.stringify(m.cards.filter((c) => c.type !== "hero").map(words)) + html));
});
test("trust: 2 people at one place = no place at all, 3 = one line", () => {
  const A = load(), two = night(); two.people = two.people.slice(0, 2); two.stops = [["Anton", 0], ["Oskar", 5]].map(([k, x]) => Object.assign({ k: "k-" + k, at: at(21, 30 + x) }, PI));
  const m2 = A._model(two);
  assert.ok(!PLACE.test(JSON.stringify(m2.cards.map(words))) && !(m2.tog || ["old code"]).length, "two people at Pitchers: " + JSON.stringify(m2.cards.map(words)));
  const three = night(); three.people = three.people.slice(0, 3); three.stops = [["Anton", 0], ["Oskar", 5], ["Ida", 9]].map(([k, x]) => Object.assign({ k: "k-" + k, at: at(22, 50 + x) }, PI));
  const m3 = A._model(three);
  assert.equal(m3.tog.length, 1); assert.equal(m3.tog[0].n, 3); assert.equal(A.when(m3.tog[0].t), "23");   // "Ni var 3 på Pitchers vid 23"
});
test("trust: who left before the others came is not counted", () => {
  const A = load(), d = night(); d.people = d.people.slice(0, 3);
  d.stops = [Object.assign({ k: "k-Anton", at: at(21, 0) }, PI), Object.assign({ k: "k-Anton", at: at(21, 30) }, LA), Object.assign({ k: "k-Oskar", at: at(22, 0) }, PI), Object.assign({ k: "k-Ida", at: at(22, 10) }, PI)];
  assert.equal(A._model(d).tog.length, 0);
});
test("trust: a friend's page has no picture to share, and the other pictures have no name, no home and no drinks", () => {
  const A = load(), m = A._model(night());
  assert.equal(typeof A._picFor, "function", "the old report shares each page with names on");
  m.cards.forEach((c, i) => {
    const x = A._picFor(m, i); if (!x) return;
    const t = [x.title, x.sub].concat(x.rows.map((r) => r.join(" "))).join(" | ");
    assert.ok(!NAMES.test(t) && !/\böl\b|hem \d|Ludvika Lager/i.test(t), c.type + ": " + t);
  });
  assert.equal(A._picFor(m, m.cards.findIndex((c) => c.type === "hero" && c.p.name === "Oskar")), null, "Oskar is on that page: no picture");
});

/* ---------- the other doors to the same night: the film, the group's paper, the page of an old event ---------- */
const read = (f) => fs.readFileSync(path.join(process.env.PAGES_DOCS || DOCS, f), "utf8");
test("trust: the night film has one traveller (the gang) and only places where 3 or more were", () => {
  const w = {}; w.window = w; vm.runInContext(read("js/wedid.js"), vm.createContext(Object.assign(w, { Date, Math, Object, String })), { filename: "wedid.js" });
  const d = night(), pts = d.stops.map((s) => ({ k: s.k, at: s.at, lat: s.lat, lng: s.lng, bar_name: s.name, kind: "ci" })).concat([{ k: "k-Lisa", at: at(0, 30), lat: 60.15, lng: 15.17, bar_name: "Hemma", kind: "area" }]);
  const f = w.PN.we.film({ available: true, evening: d.evening, group_name: "Ludvika Lager", members: d.people.map((p) => ({ k: p.k, name: p.name, is_me: p.is_me, home_at: p.home_at })), points: pts, summary: { members_out: 4, bars: 3, first_at: at(20, 47), last_at: at(2, 10), torch: 2 } });
  const t = JSON.stringify(f);
  assert.ok(!NAMES.test(t) && !/home_at|Hemma|Pitchers|Lobbybaren/.test(t), t);
  assert.equal(f.members.length, 1); assert.deepEqual(JSON.parse(JSON.stringify(f.points.map((p) => p.bar_name))), ["La Parma"]);
  assert.equal(w.PN.we.film({ available: true, members: [], points: [] }).available, false);   // nothing together = no film
  for (const file of ["js/bold-replay.js", "js/crew.js"]) {   // each reader of crew_replay goes through the filter
    const src = read(file), calls = src.split(/rpc\("crew_replay"|call\("crew_replay"/).length - 1, safe = src.split("PN.we.film(").length - 1;
    assert.ok(calls > 0 && safe >= calls, file + ": " + calls + " calls, " + safe + " with the filter");
  }
});
function gang() {
  const w = { localStorage: { getItem: () => null, setItem() {} }, location: { search: "", hash: "" }, navigator: {}, console, Intl, Date, Math, setTimeout, clearTimeout, document: { addEventListener() {}, documentElement: {}, readyState: "complete" }, addEventListener() {},
    DIALEKT: { list: (k, d) => d, v: (k, i, v, d) => d, register() {}, t: (k, v, d) => d } };
  w.window = w; w.U = { ls: { get: (k, d) => d, set() {}, getJSON: (k, d) => d, setJSON() {} }, esc: String, timeHM: (x) => x.slice(11, 16), TOWN_DEFAULT: null, townName: () => "Ludvika" };
  const c = vm.createContext(w); vm.runInContext(read("js/gang-content.js"), c); vm.runInContext(read("js/gang.js"), c); return w.GANG;
}
test("trust: the group's paper (a picture that can be shared) has no name, no time and no number of drinks, on 40 nights", () => {
  const G = gang();
  for (let i = 0; i < 40; i++) {
    const m = G._paperModel({ night: new Date(Date.UTC(2027, 0, 1 + i, 4)).toISOString(), town: "Ludvika", group_name: "Ludvika Lager", out_n: 4, quotes: [{ body: "Jag tar bara en", who: "Oskar" }], mt: [{ names: ["Ida"], q: "x" }],
      members: [["Anton", 2], ["Oskar", 11], ["Ida", 4], ["Lisa", 0]].map(([name, drinks], k) => ({ name, out: true, drinks, bars: 2 + k, bar_names: ["La Parma", k ? "Lobbybaren" : "Pitchers"], skal: 3, eta_max: 40, rallies: 1, kebab: "Grekiska Grill", first_at: at(20, 47 + k), home_at: at(0, 40 + k) })) }, { id: "g1", name: "Ludvika Lager" });
    const t = [m.big].concat(m.small).join(" | ");
    assert.ok(!/Anton|Oskar|Ida|Lisa/i.test(t) && !CLOCK.test(t) && !/Ludvika Lager|dryck/i.test(t), t);
  }
});
test("trust: the page of an old event does not rank people by drinks and tells no time of a person", () => {
  const src = read("js/evgroup.js"), recap = src.slice(src.indexOf("function drawRecap"), src.indexOf("function blob("));
  assert.ok(recap.length > 500 && !/drinks|home_at|first_at/.test(recap), "drawRecap reads " + (recap.match(/\.(drinks|home_at|first_at)/g) || []).join(" "));
});
test("trust: the games of the night do not bring a time or a missing friend back into the report", () => {
  const w = { localStorage: { getItem: () => null, setItem() {} }, location: { search: "", hash: "" }, navigator: {}, console, Intl, Date, Math, setTimeout, clearTimeout, setInterval() {}, document: { addEventListener() {}, documentElement: {} }, addEventListener() {} };
  w.window = w; vm.runInContext(read("js/moments.js"), vm.createContext(w));
  const r = (q, v, o) => Object.assign({ kind: q === "first_home" ? "vad" : "halvtid", q, answer: { v }, picks: [], opts: [{ v }], members: [{ k: "k-Lisa", name: "Lisa" }], people: [{ k: "k-Lisa", name: "Lisa" }] }, o);
  const cards = w.MOMENTS.reportCards({ d: { moments: [r("first_home", "k-Lisa"), r("last_home_t", "01_02"), r("all_come", "no"), { kind: "bord", mission: 1, bar_name: "Pitchers", done_at: at(23, 10), done_by: "Oskar" }] } });
  const t = JSON.stringify(cards); assert.equal(cards.length, 2, t); assert.ok(!/Pitchers|Oskar|\d\d:\d\d/.test(t), t);
  const gone = (names) => JSON.stringify(w.MOMENTS.reportCards({ d: { moments: [r("first_home", "333333333333", { names, picks: [{ k: "222222222222", right: true }] })] } }));
  assert.equal(gone({}), "[]"); assert.match(gone({ 333333333333: "Lisa" }), /Lisa/); assert.ok(!/\?\s*hade/.test(gone({ 333333333333: "Lisa" })));   // the friend left the group: no page "Svar: ?"
});
