// Lane party (1 Jan 2027): celebrations of people. PN.celebrate (js/celebrate.js), "Alla är hemma" (js/allhome.js), the sleeping effects
// (js/seasontap.js) and the one confetti (js/confetti.js).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadScript, DOCS } from "./load.mjs";

const src = (f) => fs.readFileSync(path.join(DOCS, f), "utf8");
const el = () => ({ querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, hidden: false, body: { appendChild() {} } });
const C = () => loadScript("js/celebrate.js", { document: el(), matchMedia: () => ({ matches: false }), setTimeout: () => 0, innerWidth: 390, innerHeight: 844 });

test("celebrate: there is no kind for a drink, and an unknown kind does nothing", () => {
  const w = C(), c = w.PN.celebrate;
  for (const k of ["beer", "drink", "ol", "skal", "cheers", "count", "five", ""]) { assert.equal(c({ kind: k, tap: true }), false, k); assert.equal(c.why(), "no such kind"); }
  assert.deepEqual(Object.keys(c.KINDS).sort(), ["ceremony", "friend", "game", "gang", "home", "horse", "hurra"]);
  // the files of the ÖL! button and of the drink count never call it, and never wake a drawn effect
  for (const f of ["js/app-beer.js", "js/mycount.js", "js/extras.js", "js/fx.js", "js/juice.js", "js/lateadd.js", "js/medals.js", "js/skal.js"]) assert.ok(!/PN\.celebrate|PN\.confetti|PNTapFx\.moment/.test(src(f)), f);
  assert.ok(/PNTapFx\.play\(host, true\)/.test(src("js/mycount.js")), "the ÖL! tap stays calm (T-01)");
});

test("celebrate: the budget. Once for each key in a night, 20 s between, 6 moments and 1 show in an evening; my own tap is always answered", () => {
  const c = C().PN.celebrate, m = { night: "x", keys: [], n: {} };
  assert.equal(c._allowed({ kind: "gang", key: 1 }, m, 1e6), "");
  m.keys.push("gang:1"); assert.equal(c._allowed({ kind: "gang", key: 1 }, m, 1e6), "once in a night"); assert.equal(c._allowed({ kind: "gang", key: 2 }, m, 1e6), "");
  m.n[2] = 6; assert.equal(c._allowed({ kind: "gang", key: 3 }, m, 1e6), "the evening is full"); assert.equal(c._allowed({ kind: "friend", key: 9, tap: true }, m, 1e6), "");
  m.n[3] = 1; assert.equal(c._allowed({ kind: "hurra", key: 1 }, m, 1e6), "the evening is full");
});

test("celebrate: one at a time, and nothing while Följ mig hem or an alarm runs", () => {
  const w = C(), c = w.PN.celebrate; assert.equal(c({ kind: "game", place: "here", tap: true, key: "a" }), true); assert.equal(c({ kind: "game", place: "here", tap: true, key: "b" }), false); assert.equal(c.why(), "one at a time");
  const d = el(); d.querySelector = (s) => (/hf-banner/.test(s) ? {} : null); const s = loadScript("js/celebrate.js", { document: d, matchMedia: () => ({ matches: false }), setTimeout: () => 0 }).PN.celebrate;
  assert.equal(s({ kind: "game", place: "here", tap: true }), false); assert.equal(s.why(), "not now");
});

/* ---------- Alla är hemma ---------- */
const NOW = Date.parse("2027-01-02T01:30:00Z"), at = (min) => new Date(NOW - min * 60e3).toISOString();
const P = (name, o = {}) => ({ group_id: "g1", group_name: "Torsdagsgänget", name, is_me: name === "Anton", was_out: true, live: false, home: true, home_at: at(20), night: "2027-01-01T04:00:00Z", beers: 3, others: 0, ...o });
const H = () => loadScript("js/allhome.js").PN.allHome;

test("everybody is home: only when it is sure for all", () => {
  const r = (rows) => H()._ready(rows, NOW), A = P("Anton"), B = P("Lisa"), K = P("Oskar");
  assert.equal(r([A, B, K]).length, 1);
  assert.equal(r([A, B, P("Oskar", { home: false, home_at: null })]).length, 0, "one is not home");
  assert.equal(r([A, B, P("Oskar", { live: true })]).length, 0, "one went out again");
  assert.equal(r([A, B, P("Oskar", { home_at: null })]).length, 0, "home without a time is a guess");
  assert.equal(r([A, B, P("Oskar", { home_at: at(1) })]).length, 0, "the last one can still undo");
  assert.equal(r([A, B, P("Oskar", { was_out: false, live: true, home: false, home_at: null })]).length, 0, "a live pin = out");
  assert.equal(r([P("Anton", { home_at: at(300) }), P("Lisa", { home_at: at(240) })]).length, 0, "old news");
  assert.equal(r([A]).length, 0, "one person is not a group"); assert.equal(r([B, K]).length, 0, "I was not out");
  assert.equal(r([]).length, 0); assert.equal(r(null).length, 0);
});

test("everybody is home: the words never say more than we know", () => {
  const h = H(), one = (rows) => h._words(h._ready(rows, NOW)[0]);
  assert.equal(one([P("Anton"), P("Lisa"), P("Oskar")]).title, "Alla är hemma. Godnatt."); assert.equal(one([P("Anton"), P("Lisa"), P("Oskar")]).sub, "Lisa, Oskar och du");
  // Sara did not use the app tonight: we do not know where she is
  const s = one([P("Anton"), P("Lisa"), P("Sara", { was_out: false, home: false, home_at: null })]); assert.equal(s.title, "Lisa och du är hemma. Godnatt."); assert.ok(!/Alla/.test(s.title));
  const many = ["Lisa", "Oskar", "Ida", "Kalle", "Robban"].map((n) => P(n)); assert.equal(one([P("Anton"), ...many, P("Sara", { was_out: false, home: false })]).title, "Alla 6 som var ute är hemma. Godnatt.");
});

test("everybody is home: the switch is off until the home signal is repaired", () => {
  const w = loadScript("js/allhome.js"); let n = 0; w.PN.celebrate = () => { n++; return true; };
  const rows = [P("Anton"), P("Lisa")].map((r) => ({ ...r, home_at: new Date(Date.now() - 10 * 60e3).toISOString() }));
  assert.equal(w.PN.allHome.feed(rows), false); assert.equal(n, 0); w.PN.CFG = { allHome: true }; assert.equal(w.PN.allHome.feed(rows), true); assert.equal(n, 1);
  assert.ok(!/allHome/.test(src("config.js")), "not in config.js yet");
});

/* ---------- the drawn effects and the confetti ---------- */
test("the 28 sleeping effects play for people in every season; the five beer pieces never do", () => {
  const w = loadScript("js/seasontap.js", { PNSeason: { off: () => false, light: () => false, reduced: () => false, now: () => ({ tap: "normal", wx: {} }), testBuild: () => false } }), T = w.PNTapFx, seen = new Set();
  assert.deepEqual([...T.BEER].sort(), ["c2", "o1", "o3", "o4", "o5"]);
  for (const f of ["xmas", "newyear", "midsummer", "valborg", "spring", "autumn", "normal"]) { const p = [...T.people(f)]; assert.ok(p.length >= 6, f + " " + p); assert.ok(!p.some((id) => T.BEER.includes(id)), f); assert.equal(new Set(p).size, p.length); p.forEach((id) => seen.add(id)); }
  const all = [...T.ids()].filter((id) => !T.BEER.includes(id)); assert.equal(all.length, 28); assert.deepEqual(all.filter((id) => !seen.has(id)), []);
});

test("confetti: the same seed = the same paper; it shoots up, falls at an even speed, and carries the letters", () => {
  const c = loadScript("js/confetti.js", { matchMedia: () => ({ matches: false }) }).PN.confetti, p = c._pieces({ seed: 5, letters: ["A", "Lisa", "Ö"] }, 390, 844), q = c._pieces({ seed: 5, letters: ["A", "Lisa", "Ö"] }, 390, 844);
  assert.equal(JSON.stringify(p), JSON.stringify(q)); assert.deepEqual([...p].slice(0, 4).map((x) => x.l), ["A", "L", "Ö", ""]);
  const top = Math.min(...[...p].map((x) => Math.min(...[0.2, 0.4, 0.6, 0.8, 1].map((t) => c._place(x, t).y)))); assert.ok(top < 500 && top > -200, "it reaches the middle of the screen: " + top);
  for (const x of p) { const v = c._place(x, 3).y - c._place(x, 2.5).y; assert.ok(v > 40 && v < 110, "an even fall: " + v); }
  assert.ok([...p].every((x, i) => (i % 2 ? x.vx < 0 : x.vx > 0)), "both cannons shoot to the middle");
});
