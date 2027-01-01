// Lane messages (1 Jan 2027, research T3 chapter 4): js/msgs.js, the one place and the one clock for short messages.
// The pure rules here; the screen (no message on a button, in 20 states) is in tests/e2e/messages-pw.js.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { DOCS } from "./load.mjs";

const read = (f) => fs.readFileSync(DOCS + "/js/" + f, "utf8");
function load(o = {}) {
  const on = {}, doc = { hidden: false, readyState: "complete", body: { classList: { contains: () => false } }, documentElement: { classList: { toggle() {} }, style: { setProperty() {} } },
    getElementById: () => null, querySelectorAll: (s) => (o.boxes && o.boxes[s]) || [], addEventListener: (e, f) => { on[e] = f; }, elementFromPoint: () => o.top || null, elementsFromPoint: () => [],
    createElement: (t) => ({ tagName: t.toUpperCase(), cls: [], attr: {}, setAttribute(k, v) { this.attr[k] = v; }, classList: { add() {} }, firstChild: null }) };
  const w = { document: doc, PN: { s: o.s || {}, mod() {} }, U: { hourSthlm: () => (o.hour == null ? 23 : o.hour) }, addEventListener() {}, requestAnimationFrame: (f) => f(), setTimeout: () => 0, clearTimeout() {}, innerHeight: 844, performance, console };
  w.window = w; vm.createContext(w); vm.runInContext(read("msgs.js"), w);
  return { M: w.PN.msgs, doc, on, w };
}
const W18 = "Bara ägaren kan ändra roller i gruppen just nu fråga ägaren eller vänta tills någon annan gör det"; // 18 words

test("how long: by the words, slower at night, longer with a button, 4 to 14 s", () => {
  const { M } = load();
  assert.equal(W18.split(" ").length, 18);
  assert.equal(M.ms(W18, {}, 23), 9600); assert.equal(M.ms(W18, {}, 14), 6940); assert.equal(M.ms(W18, {}, 3), 9600);
  assert.equal(M.ms("Du är här", {}, 23), 4000); assert.equal(M.ms("Du är här", { ms: 1000 }, 23), 4000); assert.equal(M.ms("Oskar: var är ni nu då?", { action: { label: "Svara" } }, 23), 7000);
  assert.equal(M.ms(W18, { action: { label: "Svara" } }, 23), 11600); assert.equal(M.ms(W18 + " " + W18, {}, 23), 14000);
});
test("how long: a time in the call only makes it longer; exact and 0 stay; 'Ångra' has at least 10 s", () => {
  const { M } = load();
  assert.equal(M.ms(W18, { ms: 2500 }, 23), 9600); assert.equal(M.ms("Klart.", { ms: 12000 }, 23), 12000); assert.equal(M.ms("Klart.", { ms: 20000 }, 23), 20000);
  assert.equal(M.ms(W18, { ms: 0 }, 23), 0); assert.equal(M.ms(W18, { ms: 1500, exact: true }, 23), 1500);
  assert.equal(M.ms("Borttagen.", { ms: 6000, action: { label: "Ångra" } }, 14), 10000); assert.equal(M.ms("Removed.", { action: { label: "Undo" } }, 14), 10000);
});
test("where: the highest place where nothing can be tapped; an empty place a little lower is better than text", () => {
  const { M } = load(), F = { c: 0, s: 0, t: 0 }, T = { c: 0, s: 0, t: 8 }, B = { c: 3, s: 0, t: 0 }, P = { c: 0, s: 4, t: 0 }, many = (x, n) => Array(n).fill(x);
  const at = (rows, need = 3) => M.pick((i) => rows[i], need, rows.length).i;
  assert.equal(at([F, F, F, B, B, B]), 0, "over a sheet: the top of the screen");
  assert.equal(at([B, B, F, F, F, F, B]), 2, "a game: right under its top bar");
  assert.equal(at([B, T, T, T, T, F, F, F, B]), 5, "the empty strip under the title of the game");
  assert.equal(at([B, ...many(T, 40), F, F, F, B]), 1, "the empty strip is far down: the message stays at the top, it does not wander over the screen");
  assert.equal(at([B, P, P, P, T, T, T, B]), 4, "text is better than a thing that you can tap");
  const full = M.pick((i) => [B, B, T, B, B, { c: 1, s: 0, t: 0 }, T, B][i], 3, 8); assert.ok(full.c > 0 && full.i === 4, "no free place at all: the one with the fewest buttons");
  let asked = 0; M.pick(() => { asked++; return F; }, 7, 84); assert.equal(asked, 7, "free at the top: it does not measure the rest of the screen");
});
test("a dot: on for an event that you have not seen, gone when you have opened the list, back for a third event", () => {
  const { M, w } = load(), mem = {}, K = "olnu.evSeen"; w.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  assert.equal(M.fresh(K, []), false); assert.equal(M.fresh(K, ["a", "b"]), true); assert.equal(M.fresh(K, ["a", "b"]), true, "a look at the map is not a look at the list");
  assert.equal(M.fresh(K, ["a", "b"], true), false); assert.equal(M.fresh(K, ["a", "b"]), false); assert.equal(M.fresh(K, ["b"]), false); assert.equal(M.fresh(K, ["a", "b", "c"]), true);
  mem[K] = "{oops"; assert.equal(M.fresh(K, ["a"]), true); w.localStorage = { getItem() { throw new Error("private mode"); } }; assert.equal(M.fresh(K, ["a"]), true); assert.equal(M.fresh(K, ["a"], true), false);
});
test("who: a friend's name before ':' or a thing that a person does, never a word that only looks like a name", () => {
  const { M } = load(), N = ["Oskar", "Max", "Oskar B", "Ida"];
  assert.equal(M.whoIn("Oskar: var är ni?", N), "Oskar"); assert.equal(M.whoIn("\u{1F3E0} Oskar går hem. Följ med på kartan?", N), "Oskar"); assert.equal(M.whoIn("Oskar B vill bli din vän!", N), "Oskar B");
  assert.equal(M.whoIn("Ida behöver skjuts", N), "Ida"); assert.equal(M.whoIn("Max 5 önskningar per dag.", N), ""); assert.equal(M.whoIn("Idag är det quiz", N), ""); assert.equal(M.whoIn("Klart. Oskar: ja", N), "");
});
test("once: the same news stands in a box that is in sight = no message; under a window, or gone = the message shows", () => {
  const box = { getBoundingClientRect: () => ({ left: 10, top: 600, width: 300, height: 60 }), contains: (x) => x === box }, o = { boxes: { "#chief-banner": [box] }, top: box };
  const a = load(o); assert.equal(a.M.opts("Chefen vill se läget", { see: "#chief-banner", ms: 8000 }), null);
  o.top = {}; assert.ok(a.M.opts("Chefen vill se läget", { see: "#chief-banner", ms: 8000 }), "a sheet lies over the box");
  o.boxes = {}; assert.ok(a.M.opts("Chefen vill se läget", { see: "#chief-banner", ms: 8000 }), "no box");
  assert.equal(a.M.opts("Ingen data här ikväll än", { id: "pn-nodata" }), null, "the card of the empty map says it (js/mapempty.js)");
});
test("options: the call is not changed; a done thing gets the check icon", () => {
  const { M } = load(), o = { ms: 100 }, r = M.opts("Sparat.", o);
  assert.deepEqual(o, { ms: 100 }); assert.equal(r.ok, true); assert.equal(M.opts("Sparat.", { err: true }).ok, undefined); assert.equal(M.opts("Oskar går hem", {}).ok, undefined);
  assert.equal(M.opts("Länken är kopierad. Klistra in den i chatten.", {}).ok, true); assert.equal(M.opts("Länken gick inte att göra.", {}).ok, undefined);
  assert.equal(M.opts("Ölen är sparad. Den skickas när du har nät.", { cls: "x8-q" }).ok, undefined, "a beer that waits keeps its clock (lane offline)");
});
test("the clock stands while the app is hidden, and goes on after", () => {
  const { M, doc, on } = load(), log = [], el = { isConnected: true }, dead = { isConnected: false };
  M.clock(el, () => log.push("hold"), () => log.push("go")); M.clock(dead, () => log.push("dead"), () => log.push("dead"));
  doc.hidden = true; on.visibilitychange(); doc.hidden = false; on.visibilitychange(); assert.deepEqual(log, ["hold", "go"]);
  doc.hidden = true; M.clock(el, () => log.push("late"), () => {}); assert.equal(log.pop(), "late", "it came while the app was hidden");
});

test("drafts: the box closes by mistake, the text is still there; sent or a day old = gone", () => {
  const mem = {}, W = { PN: { mod() {} }, localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => { delete mem[k]; } }, Event: class { constructor(t) { this.type = t; } } };
  let now = 1e12; W.Date = class extends Date { static now() { return now; } }; W.window = W; vm.createContext(W); vm.runInContext(read("draft.js"), W);
  const field = () => ({ value: "", f: [], addEventListener(e, f) { this.f.push(f); }, dispatchEvent() { this.f.forEach((f) => f()); }, type(t) { this.value = t; this.dispatchEvent(); } });
  const a = field(); W.PN.draft(a, "bug"); a.type("Knappen gör inget"); const b = field(); W.PN.draft(b, "bug"); assert.equal(b.value, "Knappen gör inget");
  const other = field(); W.PN.draft(other, "wish"); assert.equal(other.value, "", "each box has its own text");
  W.PN.draft(null, "bug"); const c = field(); W.PN.draft(c, "bug"); assert.equal(c.value, "", "it was sent");
  c.type("Gammal"); now += 25 * 3600e3; const d = field(); W.PN.draft(d, "bug"); assert.equal(d.value, ""); assert.deepEqual(Object.keys(mem), [], "nothing old stays on the phone");
  // logout: another person may take this phone
  a.type("Ring mig på 070"); other.type("Fler krogar"); assert.equal(Object.keys(mem).length, 2); W.PN.draft.wipe(); assert.deepEqual(Object.keys(mem), [], "logout takes the texts away");
  assert.match(read("x8.js"), /function wipe\(why\)[\s\S]{0,1200}PN\.draft\.wipe\(\)/, "x8.js wipe() calls it");
});
