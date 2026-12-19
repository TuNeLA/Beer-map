// bforfest (games Wave B, 19 Dec 2026; ops plan/games/t2 T11 Kungaleken + T12 Förfestläget): ONE Förfest game with modes.
// Runs the REAL docs/js/dialekt.js + forfest-content.js + spel-kung.js + forfest.js in a vm sandbox and checks the pure parts:
// levels (Mild / Mellan / Het), themes (Mix / Armé), honest pools (seen, store, never again), penalties with no repeat,
// and the Kungen engine (turn order, rules strip memory, no repeats, 4 crowns, the hat). Every check fails on the old code
// (old forfest.js has no FORFEST._pure, old spel-kung.js has no PN.forfestKung).
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { DOCS } from "./load.mjs";

const JS = path.join(DOCS, "js");
const noop = () => {};
function sandbox() {
  const store = {};
  const el = () => ({ appendChild: noop, setAttribute: noop, addEventListener: noop, querySelector: () => null, style: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false } });
  const sb = {
    console, setTimeout: () => 0, clearTimeout: noop, setInterval: () => 0, clearInterval: noop, Promise, JSON, Math, Date, Proxy, Reflect,
    performance: { now: () => 0 }, fetch: () => Promise.reject(new Error("no network")), requestAnimationFrame: () => 0,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    document: { readyState: "loading", addEventListener: noop, createElement: el, getElementById: () => null, head: el(), body: el(), querySelector: () => null, querySelectorAll: () => [], documentElement: Object.assign(el(), { lang: "sv" }) },
    addEventListener: noop, removeEventListener: noop, dispatchEvent: noop, CustomEvent: function () {}, navigator: { language: "sv-SE", userAgent: "node" },
    location: { pathname: "/", search: "", href: "http://x/", hostname: "x" }, history: { replaceState: noop, pushState: noop },
  };
  sb.window = sb; sb.self = sb; sb.globalThis = sb; sb.PN = {};
  vm.createContext(sb);
  return sb;
}
const sb = sandbox();
["util.js", "lang.js", "dialekt.js", "forfest-content.js", "spel-kung.js", "forfest.js"].forEach((f) => vm.runInContext(fs.readFileSync(path.join(JS, f), "utf8"), sb, { filename: f }));
const C = sb.FORFEST_CONTENT, P = sb.FORFEST && sb.FORFEST._pure, KG = sb.PN.forfestKung;
const SRC = fs.readFileSync(path.join(JS, "forfest.js"), "utf8");

test("Förfest: the pure parts and the Kungen engine exist (old code: none)", () => {
  assert.ok(P && P.pool && P.cardsOf, "FORFEST._pure");
  assert.ok(KG && KG.engine, "PN.forfestKung (js/spel-kung.js)");
});

test("levels: u = Mild, h = Het, else Mellan; themes: Mix = u/k, Armé = s (T12-06)", () => {
  assert.equal(P.levelOf("uks"), 1); assert.equal(P.levelOf("ks"), 2); assert.equal(P.levelOf("s"), 2); assert.equal(P.levelOf("hks"), 3);
  assert.ok(P.themeOk("uks", "mix") && P.themeOk("k", "mix") && !P.themeOk("s", "mix"));
  assert.ok(P.themeOk("s", "arme") && P.themeOk("hks", "arme") && !P.themeOk("u", "arme"));
});

test("new cards: ids go on after the base list, every one has sv + en and a level letter", () => {
  const sv = P.cardsOf(C, "sv"), en = P.cardsOf(C, "en");
  assert.equal(sv.length, en.length);
  for (const t of Object.keys(C.more)) {
    C.more[t].forEach((pair, j) => {
      assert.ok(Array.isArray(pair) && pair.length === 2, t + " " + j + " is [sv, en]");
      const id = t + ":" + (C[t].length + j), a = sv.find((c) => c.id === id), b = en.find((c) => c.id === id);
      assert.ok(a && b, "card " + id);
      assert.equal(a.modes, b.modes, "same modes " + id);
      assert.equal(a.lvl, 3, "the new cards are Het " + id);
      assert.notEqual(a.text, b.text, "English differs " + id);
      if (a.end) assert.ok(b.end && a.n === b.n, "virus end + N in both " + id);
    });
  }
});

test("Het is opt-in: Mild and Mellan never deal a level-3 card; Het adds them (T12 #2)", () => {
  const all = P.cardsOf(C, "sv");
  const mild = P.pool(all, { mode: "mix", spice: 1 }), mid = P.pool(all, { mode: "mix", spice: 2 }), het = P.pool(all, { mode: "mix", spice: 3 });
  assert.ok(mild.length > 100 && mild.every((c) => c.lvl === 1), "Mild = level 1 only (" + mild.length + ")");
  assert.ok(mid.every((c) => c.lvl <= 2) && mid.length > mild.length);
  assert.ok(het.length > mid.length && het.some((c) => c.lvl === 3));
  assert.ok(P.pool(all, { mode: "arme", spice: 2 }).every((c) => /s/.test(c.modes)), "Armé = the army theme");
});

test("honest pools (T12-01, T12-08): seen, store/no-drink tags and 'never again' are out of the count", () => {
  const all = P.cardsOf(C, "sv");
  const drink = {}; C.drinkIds.forEach((id) => { drink[id] = 1; });
  const base = P.pool(all, { mode: "mix", spice: 2 });
  const dry = P.pool(all, { mode: "mix", spice: 2, dry: true, drink });
  assert.ok(dry.length < base.length && dry.every((c) => !drink[c.id]), "dry = no drink-tagged card");
  const seen = {}; base.slice(0, 50).forEach((c) => { seen[c.id] = 1; });
  assert.equal(P.pool(all, { mode: "mix", spice: 2, seen }).length, base.length - 50, "seen cards are gone from the count");
  const ban = { [base[0].id]: 1 };
  assert.equal(P.pool(all, { mode: "mix", spice: 2, ban }).length, base.length - 1, "a banned card is gone");
  // the old bug: one shared "used" list made the next mode end early while the start screen promised more
  const arme = P.pool(all, { mode: "arme", spice: 2, seen });
  assert.equal(arme.length, P.pool(all, { mode: "arme", spice: 2 }).filter((c) => !seen[c.id]).length);
});

test("seen cards expire after 30 days (prune)", () => {
  const out = P.prune({ a: 100, b: 129, c: 131 }, 160);
  assert.deepEqual(Object.keys(out), ["c"], "31 and 60 days old are gone, 29 days old stays");
});

test("penalties: no repeat among the last 10 when the list is long enough (T12-05)", () => {
  const list = Array.from({ length: 14 }, (_, i) => ["p" + i, "P" + i]), recent = [];
  const got = []; for (let i = 0; i < 40; i++) got.push(P.pickPen(list, recent)[0]);
  for (let i = 0; i < got.length; i++) assert.ok(!got.slice(Math.max(0, i - 10), i).includes(got[i]), "repeat at " + i + ": " + got.slice(Math.max(0, i - 10), i + 1));
  const nd = [].concat(C.nodrink.k1.length, C.penMore.k1.length);
  assert.ok(nd[0] + nd[1] >= 20, "Utmaning k1 has 20+ texts");
});

test("no Systemet line on the Förfest start screen (T12-03) and no shared session-only 'used' list (T12-08)", () => {
  assert.ok(!/forfestNode/.test(SRC), "forfest.js must not call OPPET.forfestNode");
  assert.ok(!/sessionStorage/.test(SRC), "seen cards live in localStorage (30 days), not sessionStorage");
  assert.ok(/p\.id !== "streck"/.test(SRC), "Skamstreck is hidden in Förfest (no tally, no shame list: T12-04)");
});

// ---------- Kungen ----------
function kung(players, seed = 1) {
  let s = seed; const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const fill = (t, a, b) => [{ t: t.replace(/\{a\}/g, a).replace(/\{b\}/g, b).replace(/\{[kKdD][123]\}/g, "PEN") }];
  const E = KG.engine({ K: C.kung, lang: () => "sv", players: () => players, fill, aldrig: () => ["Jag har aldrig A.", "Jag har aldrig B.", "Jag har aldrig C."], rnd });
  return { E, g: E.fresh() };
}
const txt = (c) => c.parts.map((x) => x.t).join("");

test("Kungen: names + turn order, the deck ends on the 4th king with 'Kung: <name>' and the hat notes (T11-01, T11-07, T11-09)", () => {
  const ps = ["Lisa", "Oskar", "Nisse"];
  for (let seed = 1; seed < 30; seed++) {
    const { E, g } = kung(ps, seed); const cards = [];
    let c; while ((c = E.draw(g))) cards.push(c);
    assert.equal(g.kings, 4, "4 kings");
    cards.forEach((x, i) => { assert.equal(x.who, ps[i % 3], "turn " + i); assert.equal(x.next, ps[(i + 1) % 3]); });
    const last = cards[cards.length - 1];
    assert.ok(last.last && last.r === 12 && g.king === last.who, "the 4th king ends it");
    assert.ok(last.list && last.list.length === 3, "the hat has the 3 notes of kings 1-3");
    assert.equal(E.draw(g), null, "no card after the 4th king");
  }
});

test("Kungen: the rules strip remembers Tummästare / Frågemästare / Kompisar / Ny regel and replaces or ends them (T11-02)", () => {
  const { E, g } = kung(["Lisa", "Oskar", "Nisse", "Bo"], 7);
  let tums = 0, regel = null, c;
  while ((c = E.draw(g))) {
    const kinds = g.rules.map((r) => r.k);
    assert.ok(kinds.filter((k) => k === "tum").length <= 1 && kinds.filter((k) => k === "fraga").length <= 1 && kinds.filter((k) => k === "buddy").length <= 1, "one of each");
    if (c.kind === "tum") { tums++; assert.equal(g.rules.find((r) => r.k === "tum").who, c.who, "a new five takes over"); }
    if (c.kind === "buddy") { const b = g.rules.find((r) => r.k === "buddy"); assert.ok(b.mate && b.mate !== b.who, "a buddy is another player"); }
    if (c.kind === "regel" && !regel) { regel = c.rule; E.setText(g, c.rule, "Ingen säger <b>ja</b>"); assert.equal(g.rules.find((r) => r.id === regel).text, "Ingen säger bja/b", "typed text is cleaned"); }
  }
  assert.ok(tums >= 1);
});

test("Kungen: a typed rule ends after 12 cards; Passa stops the rule of that card (T11-02, T12-10)", () => {
  const { E, g } = kung(["A", "B", "C"], 3);
  g.deck = g.deck.filter((x) => x[0] !== 12);   // no kings: the game runs to the deck end
  g.deck.push([10, 0]);                          // J on top
  const j = E.draw(g); assert.equal(j.kind, "regel");
  for (let i = 0; i < 11; i++) { E.draw(g); }
  assert.ok(g.rules.some((r) => r.id === j.rule), "still on after 11 more cards");
  const c12 = E.draw(g); assert.ok(!g.rules.some((r) => r.id === j.rule) && c12.ended.length === 1, "gone on card 12, the card says so");
  g.deck.push([4, 1]);
  const five = E.draw(g); E.pass(g, five); assert.ok(!g.rules.some((r) => r.k === "tum"), "pass = the rule does not start");
});

test("Kungen: no repeat of rule texts, categories, rhymes or 'Jag har aldrig' lines in one game (T11-04, T11-05)", () => {
  const { E, g } = kung(["A", "B"], 11);
  g.deck = []; for (let i = 0; i < 40; i++) g.deck.push([6, i % 4]);   // 40 sevens
  const cats = []; for (let i = 0; i < 32; i++) cats.push(E.draw(g).extra);
  assert.equal(new Set(cats).size, 32, "32 sevens = 32 different categories");
  const { E: E2, g: g2 } = kung(["A", "B"], 5);
  g2.deck = []; for (let i = 0; i < 4; i++) g2.deck.push([0, i]);
  const v = []; for (let i = 0; i < 4; i++) v.push(txt(E2.draw(g2)));
  assert.equal(new Set(v).size, 4, "4 aces = 4 different Fanfar texts");
  const { E: E3, g: g3 } = kung(["A", "B"], 9);
  g3.deck = [[9, 0], [9, 1], [9, 2]];
  assert.equal(new Set([E3.draw(g3).extra, E3.draw(g3).extra, E3.draw(g3).extra]).size, 3, "3 tens = 3 different lines");
});

test("Kungen content: 13 ranks with sv + en, no drink words in the rhyme and category lists (T11-12), Kompis shares one penalty (T11-13)", () => {
  assert.equal(C.kung.ranks.length, 13);
  C.kung.ranks.forEach((r) => r.v.forEach((p) => assert.ok(Array.isArray(p) && p.length === 2 && p[0] && p[1], r.r)));
  const words = C.kung.cats.concat(C.kung.rhymes).map((p) => p[0]).join(" | ");
  assert.ok(!/\b(Öl|Ölmärken|Skål|Snus|Fest|full)\b/i.test(words), words);
  assert.ok(/delat på två/.test(C.kung.ranks[7].v[0][0]), "Kompis: one penalty shared, not doubled");
  assert.ok(!C.kung.ranks[9].v.some((p) => /\{k1\}|\{K1\}/.test(p[0])), "Jag har aldrig: no penalty for a confession (T11-11)");
});
