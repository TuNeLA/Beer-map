// bimp (I-164 Wave B, ops plan/games/t2 T06 + T17 §4.5): Imposter words + the pure parts of docs/js/party-imposter.js.
// Each check fails on the old code (no party-imposter-words.js; the old start sent hint on by default, the whole category with
// no memory, 2 imposters from 5 players).
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { DOCS } from "./load.mjs";

const JS = path.join(DOCS, "js");
function box(o = {}) {
  const store = Object.assign({}, o.ls || {});
  const sb = { console, Date, Math, JSON, Promise, setTimeout: () => 0, clearTimeout: () => {},
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    document: { querySelector: () => null, addEventListener: () => {} } };
  sb.window = sb; sb.PN = { partyGames: {} }; sb.OLNU_STORE = !!o.store; sb.__store = store;
  if (o.bars) sb.BARS = { nearby: () => o.bars.map((n, i) => ({ bar: { name: n }, d: i * 100 })) };
  if (o.bars) sb.MBX = { main: { getCenter: () => ({ lat: 60.15, lng: 15.19 }) } };
  vm.createContext(sb);
  if (o.words !== false) vm.runInContext(fs.readFileSync(path.join(JS, "party-imposter-words.js"), "utf8"), sb);
  vm.runInContext(fs.readFileSync(path.join(JS, "party-imposter.js"), "utf8"), sb);
  const K = { L: (s) => s, el: () => ({}), rnd: (a) => a[0], shuffle: (a) => a, R: { d: { group_id: "g1" } }, C: { cats: [] }, render: () => {} };
  return { sb, g: sb.PN.partyGames.imposter(K), store };
}
const norm = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");

test("words: 16 categories x 36, no word twice in the file, every row has a hint that does not hold the word (T06-08)", () => {
  const W = box().sb.PN.impWords;
  assert.ok(W && W.cats.length >= 16, "categories");
  const seen = new Map(), bad = [];
  for (const c of W.cats) {
    assert.ok(c.words.length >= 36, c.id + " has " + c.words.length);
    assert.ok(c.sv && c.en && c.gi, c.id + " needs sv, en and a CSS icon name");
    for (const r of c.words) {
      const [w, h] = r.split("|");
      if (!h || !w) bad.push("no hint: " + r);
      if (seen.has(norm(w))) bad.push("twice: " + w + " (" + seen.get(norm(w)) + ", " + c.id + ")");
      seen.set(norm(w), c.id);
      if (h && (norm(h).includes(norm(w).slice(0, 4)) || norm(w).includes(norm(h)))) bad.push("hint gives the word: " + r);
      if (w.length > 40 || h.length > 40) bad.push("too long: " + r);
    }
  }
  assert.deepEqual(bad, []);
});
test("Krogspionen places: 30+, 3-6 roles each, rows fit the server (90 chars), real-bar roles fit a 40-char bar name", () => {
  const W = box().sb.PN.impWords, bad = [];
  assert.ok(W.places.length >= 30);
  for (const [row] of W.places) {
    const [pl, roles] = row.split("|"), n = (roles || "").split(";").filter(Boolean).length;
    if (n < 3 || n > 6) bad.push(row + " has " + n + " roles");
    if (row.length > 90 || pl.length > 40) bad.push("too long: " + row);
  }
  assert.ok(40 + 1 + W.barRoles.length <= 90, "bar roles " + W.barRoles.length);
  assert.deepEqual(bad, []);
});
test("start: hint OFF unless the host turned it on, 2 imposters asked = 2 asked (the server deals 1 under 6), typed clues + vote time (T06-03, T06-09, T06-11)", () => {
  const { g } = box(), d = { opts: {}, list: [] };
  g.start(d, { cat: "mat", hint: true });   // the OLD pref key "hint" (default true before) must not turn it on
  assert.equal(d.opts.hint, false);
  assert.equal(d.opts.mode, "word");
  assert.equal(d.opts.cat, "Mat");
  assert.ok(d.list.length >= 36 && d.list.every((x) => /\|/.test(x)), "the category words");
  const d2 = { opts: {}, list: [] };
  g.start(d2, { cat: "mat", impHint: true, imp: 2, impClues: "type", impVsec: 90 });
  assert.deepEqual([d2.opts.hint, d2.opts.imp, d2.opts.clues, d2.opts.vsec], [true, 2, "type", 90]);
});
test("start: words the group already had tonight are not sent again (T06-07)", () => {
  const W = box().sb.PN.impWords, mat = W.cats.find((c) => c.id === "mat").words;
  const used = mat.slice(0, 20).map((r) => norm(r.split("|")[0]));
  const { g } = box({ ls: { "olnu.impUsed": JSON.stringify({ g1: { t: Date.now(), w: used } }) } }), d = { opts: {}, list: [] };
  g.start(d, { cat: "mat" });
  assert.equal(d.list.length, mat.length - 20);
  assert.ok(d.list.every((r) => !used.includes(norm(r.split("|")[0]))));
  // fewer than 10 left: the whole list again (the night goes on)
  const all = mat.slice(0, 30).concat(mat.slice(30, 33)).map((r) => norm(r.split("|")[0]));
  const b = box({ ls: { "olnu.impUsed": JSON.stringify({ g1: { t: Date.now(), w: all } }) } }), d3 = { opts: {}, list: [] };
  b.g.start(d3, { cat: "mat" });
  assert.equal(d3.list.length, mat.length);
});
test("Krogspionen start: the nearest real bars + night places; a store build gets no mode, no bars, no drink places (T17 §4.5)", () => {
  const { g, sb } = box({ bars: ["Bar Ett", "Puben|X", "Bar Tre"] }), d = { opts: {}, list: [] };
  g.start(d, { impMode: "krog", hint: true, impHint: true, impClues: "type" });
  assert.equal(d.opts.mode, "krog");
  assert.equal(d.opts.clues, "say", "Krogspionen: questions are spoken, never typed");
  assert.equal(d.opts.hint, false, "no hint in Krogspionen");
  assert.ok(d.list.length >= 10 && d.list.length <= 16, "10-16 rows, got " + d.list.length);
  assert.ok(d.list[0].startsWith("Bar Ett|") && d.list.some((r) => r.startsWith("Puben X|")), "real bars first, | in a name is cleaned");
  assert.ok(d.list.every((r) => r.length <= 90 && r.split("|").length === 2));
  const st = box({ bars: ["Bar Ett"], store: true }), d2 = { opts: {}, list: [] };
  st.g.start(d2, { impMode: "krog", cat: "djur" });
  assert.equal(d2.opts.mode, "word", "store build: classic only");
  void sb;
});
test("vote reveal text: a tie says re-vote between the tied players; caught / not caught lines (T06-02)", () => {
  const { g } = box(), t = g._t;
  assert.match(t.verdict({ out_k: null, after: "revote", ties: [{ name: "Lisa" }, { name: "Oskar" }] }).sub, /igen mellan Lisa och Oskar/);
  assert.match(t.verdict({ out_k: "k", out_name: "Nisse", out_imp: true, after: "guess" }).line, /VAR impostern/);
  assert.match(t.verdict({ out_k: "k", out_name: "Nisse", out_imp: false, after: "end" }).line, /Impostern vinner/);
  assert.equal(t.voteSecs({ vsec: 60 }), 60);
  assert.equal(t.voteSecs({ vsec: 45, revote: true }), 30, "a re-vote gets half the time, at least 30 s (server: the same)");
});
