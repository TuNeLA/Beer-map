// lane games (1 Jan 2027, R7-games 6.0-6.5): the rules of "Spela nu" and of the games on ONE phone, without a browser.
// Screens, taps and a whole game with 4 pretend players: tests/e2e/games-pw.js. Card texts: also tests/unit/content-safety.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const rd = (f) => fs.readFileSync(new URL("../../" + f, import.meta.url), "utf8");
const J = (x) => JSON.parse(JSON.stringify(x));   // vm arrays come from another realm
const noop = () => {};
function ctx(o = {}) {
  const ls = {}, c = { Math, Date, JSON, Object, Array, String, Number, Promise, RegExp, isFinite, parseInt, setTimeout: noop, clearTimeout: noop, setInterval: noop, clearInterval: noop, console,
    localStorage: { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } }, navigator: { onLine: true }, document: { addEventListener: noop, documentElement: {} }, addEventListener: noop, I18N: { lang: o.lang || "sv" } };
  c.window = c; c.PN = { mod: noop }; vm.createContext(c);
  vm.runInContext(rd("docs/js/spelnu.js"), c, { filename: "spelnu.js" }); vm.runInContext(rd("docs/js/onephone.js"), c, { filename: "onephone.js" });
  for (const f of ["party-imposter-words", "op-imp", "op-potatis", "op-tio", "op-tjugan-c", "op-tjugan", "op-smyg"]) vm.runInContext(rd("docs/js/" + f + ".js"), c, { filename: f });
  return c;
}
const C = ctx(), PN = C.PN, pure = (id) => PN.onephone._defs[id].pure;
function seeded(s) { return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }

/* ---------- which game stands on the tile ---------- */
test("the heading names the friends at my bar: Spela nu med Lisa och Oskar", () => {
  const t = PN.spelnu.title, e = ctx({ lang: "en" }).PN.spelnu.title;
  assert.equal(t([]), "Spela nu"); assert.equal(t(["Lisa"]), "Spela nu med Lisa"); assert.equal(t(["Lisa", "Oskar"]), "Spela nu med Lisa och Oskar");
  assert.equal(t(["Lisa", "Oskar", "Ida", "Bo"]), "Spela nu med Lisa, Oskar och 2 till"); assert.equal(PN.spelnu.list(["Anton", "Lisa", "Oskar", "Ida"], 4), "Anton, Lisa, Oskar och Ida"); assert.equal(e(["Lisa", "Oskar", "Ida"]), "Play now with Lisa, Oskar and 1 more");
});
test("Spela nu: the tile follows the evening (10 cases)", () => {
  const P = (o) => J(PN.spelnu.pick(Object.assign({ h: 20, net: true, lobby: null, resume: null, here: 0, bar: false, names: 0, last: {} }, o)));
  assert.deepEqual(P({ lobby: { room: "x" }, resume: "imposter", bar: true }), { k: "join" }, "a friend waits in a lobby: that first");
  assert.deepEqual(P({ lobby: { room: "x" }, net: false, bar: true }), { k: "one", id: "potatis" }, "offline: no lobby, a game on one phone");
  assert.deepEqual(P({ resume: "tjugan", bar: true, h: 2 }), { k: "resume", id: "tjugan" }, "an open round goes on, also at night");
  assert.equal(P({ h: 1, bar: true }), null, "01-05: nothing pushes you to play"); assert.equal(P({ h: 4 }), null); assert.notEqual(P({ h: 5 }), null); assert.notEqual(P({ h: 0 }), null);
  assert.deepEqual(P({ here: 3, bar: true }), { k: "room", id: "kort" }, "3 friends with the app at my bar: a game for all phones");
  assert.deepEqual(P({ here: 3, bar: true, last: { kort: 5 } }), { k: "room", id: "quiz" });
  assert.deepEqual(P({ here: 3, bar: true, net: false }), { k: "one", id: "potatis" }, "offline: one phone is enough");
  assert.deepEqual(P({ bar: true, last: { potatis: 9, imposter: 3, tio: 7, tjugan: 5 } }), { k: "one", id: "imposter" }, "the one played longest ago");
  assert.deepEqual(P({}), { k: "one", id: "tjugan" }, "at home, no names known: no game that needs a form");
  assert.deepEqual(P({ names: 4 }), { k: "one", id: "forfest" }, "at home with names"); assert.deepEqual(P({ names: 4, h: 23 }), { k: "one", id: "tjugan" }, "no new pre-party at 23");
});
test("every game on the tile has its files and the tags in index.html", () => {
  const html = rd("docs/index.html");
  for (const g of PN.spelnu.GAMES) { assert.ok(g.name && g.one && g.min && g.max >= g.min, g.id); for (const f of g.f || []) assert.match(html, new RegExp('<script type="text/x-lazy"[^>]* src="\\./js/' + f.replace(/\./g, "\\.") + '"'), f); }
  for (const f of ["onephone.css", "spelnu.css"]) assert.ok(html.includes('href="./' + f + '"'), f);
  assert.match(html, /<script defer src="\.\/js\/spelnu\.js"><\/script>/); assert.match(html, /data-demand="1" src="\.\/js\/onephone\.js"/);
});

/* ---------- the shell ---------- */
test("a card comes back only when all cards were seen, then the oldest third first", () => {
  const D = PN.onephone._pure.drawCard, ids = [...Array(30).keys()], seen = {}, r = seeded(7); let t = 1;
  for (let round = 0; round < 3; round++) { const got = new Set(); for (let i = 0; i < 30; i++) { const id = D(ids, round ? seen : seen, r); if (!round) assert.ok(!got.has(id), "twice: " + id); got.add(id); if (round) assert.ok(Object.values(seen).filter((x) => x < seen[id]).length < 10, "one of the 10 oldest"); seen[id] = t++; } }
});
test("whose: Swedish and English", () => {
  const g = PN.onephone._pure.gen; for (const [a, b] of [["Lisa", "Lisas"], ["Räven", "Rävens"], ["Nils", "Nils"], ["Max", "Max"], ["Åsa", "Åsas"]]) assert.equal(g(a), b);
  assert.equal(ctx({ lang: "en" }).PN.onephone._pure.gen("Nils"), "Nils's"); assert.equal(PN.onephone._pure.clean("  <b>Lisa \n Lisa Lisa Lisa"), "bLisa Lisa Lis".slice(0, 14));
});

/* ---------- Imposter ---------- */
test("Imposter: 10 000 deals: 1 imposter (3-7 people) or 2 (8-10), every seat equally often, nobody three times in a row", () => {
  const { deal, impN } = pure("imposter"), r = seeded(3);
  for (const n of [3, 5, 7, 8, 10]) {
    const hit = Array(n).fill(0), first = Array(n).fill(0), N = 10000; let prev = [];
    for (let i = 0; i < N; i++) { const d = J(deal(n, prev, r)); assert.equal(d.imps.length, n >= 8 ? 2 : 1); assert.equal(new Set(d.imps).size, d.imps.length); if (prev.length > 1) for (const x of d.imps) assert.ok(!(prev[0].includes(x) && prev[1].includes(x)), "three in a row"); d.imps.forEach((x) => hit[x]++); first[d.start]++; prev = prev.concat([d.imps]).slice(-2); }
    const want = N * impN(n) / n; hit.forEach((h) => assert.ok(Math.abs(h - want) < want * 0.09, n + " people: " + hit)); first.forEach((h) => assert.ok(Math.abs(h - N / n) < N / n * 0.12, "start " + first));
  }
});
test("Imposter: the 576 words: no word twice until all are used, and another category each round", () => {
  const { pickWord, norm } = pure("imposter"), cats = PN.impWords.cats, all = cats.reduce((a, c) => a + c.words.length, 0), used = [], r = seeded(11); let last = null;
  assert.equal(all, 576);
  for (let i = 0; i < 500; i++) { const w = pickWord(cats, "rnd", used, last, r); assert.ok(!used.includes(norm(w.word)), "twice: " + w.word); assert.notEqual(w.cat.id, last); last = w.cat.id; used.push(norm(w.word)); }
  const d = pickWord(cats, "djur", [], "djur", r); assert.equal(d.cat.id, "djur", "a picked category stays");
  assert.ok(pickWord(cats, "djur", cats.find((c) => c.id === "djur").words.map((x) => norm(x.split("|")[0])), null, r).word, "all used: it still gives a word");
});

/* ---------- Heta potatisen ---------- */
test("Heta potatisen: the stove time and the heat steps", () => {
  const { fuse, steps, heat, twistOn } = pure("potatis"), r = seeded(5);
  for (let n = 3; n <= 10; n++) { assert.ok(fuse(n, 0) >= 16000 && fuse(n, 0) <= Math.max(16000, 3500 * n * 0.7)); assert.equal(fuse(n, 1), Math.round(3500 * n * 2.2 < 16000 ? 16000 : 3500 * n * 2.2)); }
  let even = 0;
  for (let i = 0; i < 3000; i++) { const ms = fuse(3 + (i % 8), r()), s = J(steps(ms, r)); assert.equal(s.length, 4); for (let k = 1; k < 4; k++) assert.ok(s[k] >= s[k - 1]); assert.ok(ms - s[3] >= 2499 && ms - s[3] <= 8001, "last step " + (ms - s[3])); assert.equal(heat(0, s), 1); assert.equal(heat(ms, s), 5); const g = [s[0], s[1] - s[0], s[2] - s[1]]; if (Math.max(...g) - Math.min(...g) < 600) even++; }
  assert.ok(even < 200, "the steps are uneven, nobody can count (" + even + ")");
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 10].map(twistOn), [false, false, false, true, false, false, true, true]);
});
test("Heta potatisen: 45 categories or more, no double, all with an English twin", () => {
  const { CATS, TWISTS } = pure("potatis"); assert.ok(CATS.length >= 45); assert.equal(new Set(CATS.map((c) => c[0].toLowerCase())).size, CATS.length); for (const c of [...CATS, ...TWISTS]) assert.ok(c.length === 2 && c[0] && c[1]);
  const fest = rd("docs/js/forfest-content.js"); for (const c of CATS) assert.ok(!fest.includes("|" + c[0] + "|"), "also in Förfest: " + c[0]);
});

/* ---------- Tio blankt ---------- */
test("Tio blankt: hundredths, the words for a miss, the order", () => {
  const { cs, fmt, miss, grade, byRound, total } = pure("tio");
  assert.equal(cs(10004), 1000); assert.equal(cs(10006), 1001); assert.equal(fmt(1034), "10,34"); assert.equal(fmt(7), "0,07"); assert.equal(fmt(1000, "."), "10.00"); assert.equal(miss(966), 34);
  assert.deepEqual([1000, 1005, 985, 1050, 851, 1500].map(grade), [0, 1, 2, 3, 4, 5]);
  const t = [[1002, 1034, 980], [700, 1210, 1040], [991, 1005, 999]];
  assert.deepEqual(J(byRound(t, 1)).map((x) => x.i), [2, 0, 1]); assert.deepEqual(J(total(t)).map((x) => [x.i, x.m]), [[2, 15], [0, 56], [1, 550]]);
  assert.deepEqual(J(total([[1010, 1000], [1005, 1005]])).map((x) => x.i), [0, 1], "the same sum: the best single try wins");
});

/* ---------- Auktionen (id tjugan) ---------- */
test("Auktionen: 5 000 random games end: all places full, nobody pays more than 10, no card twice; at most 12 sales", () => {
  const G = pure("tjugan"), r = seeded(9), cards = PN.tjuganCards;
  for (let t = 0; t < 5000; t++) {
    const n = 2 + (t % 5), g = G.fresh(n, 21, r); let steps = 0, seen = new Set();
    while (!G.over(g)) {
      assert.ok(++steps < 60, "it ends"); const id = g.deck[g.at]; assert.ok(id != null, "a card is left"); assert.ok(!seen.has(id)); seen.add(id);
      const o = G.open(g); if (r() < 0.25) { if (!G.toss(g)) assert.ok(G.sell(g, G.lucky(g), 0)); continue; }
      const i = o[Math.floor(r() * o.length)], m = G.max(g, i); assert.ok(!G.sell(g, i, m + 1), "never more than you have"); assert.ok(G.sell(g, i, Math.floor(r() * (m + 1))));
    }
    for (let i = 0; i < n; i++) { assert.equal(g.got[i].length, G.need(n)); const paid = g.got[i].reduce((a, x) => a + x[1], 0); assert.ok(paid <= 10 && g.money[i] === 10 - paid); }
  }
  assert.deepEqual([2, 3, 4, 5, 6].map(G.need), [3, 2, 2, 2, 2], "two things each (reader games-f: twelve sales took ten minutes)");
  const g = G.fresh(4, 21, r); for (let k = 0; k < 2; k++) assert.ok(G.toss(g)); assert.equal(G.toss(g), false, "two throws in a game"); g.money = [3, 9, 9, 1]; g.got[1] = [[1, 1]]; assert.equal(G.lucky(g), 2, "most money, then fewest things"); g.got[2] = [[1, 1], [2, 1], [3, 1]]; assert.equal(G.sell(g, 2, 0), false, "full is full");
  assert.ok(cards.length >= 3); for (const c of cards) { assert.equal(c.c.length, 21, c.id); assert.equal(new Set(c.c.map((x) => x[0])).size, 21, "double in " + c.id); assert.ok(c.t.length === 2 && c.own.length === 2); for (const x of c.c) assert.ok(x.length === 2 && x[0].length <= 42, x[0]); }
});

/* ---------- Smygjakten ---------- */
test("Smygjakten: the first deal is one circle for 3 to 10 people, with a different mission each", () => {
  const G = pure("smyg"), r = seeded(21);
  for (let t = 0; t < 400; t++) { const n = 3 + (t % 8), s = G.circle(n, r); let i = 0, k = 0; do { i = s.tgt[i]; k++; } while (i !== 0 && k < 50); assert.equal(k, n, "one circle"); assert.equal(new Set(s.mis).size, n); }
});
test("Smygjakten: after each win, catch, leave and late friend everybody hunts a living person, never himself, fairly; points are right; no mission twice while new ones are left", () => {
  const G = pure("smyg"), r = seeded(33);
  for (let t = 0; t < 400; t++) {
    const s = G.circle(3 + (t % 8), r), had = new Set(s.mis); let pts = 0;
    for (let k = 0; k < 28; k++) {
      const a = J(G.alive(s)), i = a[Math.floor(r() * a.length)], old = s.tgt[i], x = r(), cards = s.mis.slice();
      if (x < 0.5) { G.win(s, i, r); pts++; if (a.length > 2) assert.notEqual(s.tgt[i], old, "a new target"); }
      else if (x < 0.8) { const by = a.filter((j) => j !== i)[0]; G.caught(s, i, by, r); pts++; }
      else if (x < 0.9 && a.length > 3) { const l = J(G.leave(s, i, r)); for (const j of l) assert.notEqual(s.tgt[j], i); assert.equal(s.tgt.filter((q) => q === i).length, 0, "nobody hunts who went home"); }
      else if (a.length < 10) assert.equal(G.join(s, r), s.n - 1);
      for (const j of G.alive(s)) { assert.ok(s.tgt[j] != null && s.tgt[j] !== j && !s.gone[s.tgt[j]], "target of " + j); if (s.mis[j] !== cards[j]) { if (had.size < G.MISSIONS.length) assert.ok(!had.has(s.mis[j]), "mission twice"); had.add(s.mis[j]); } }
      const h = J(G.alive(s)).map((j) => G.hunters(s, j)); assert.ok(Math.max(...h) <= 4, "nobody is hunted by all: " + h);
      assert.equal(new Set(J(G.alive(s)).map((j) => s.mis[j])).size, G.alive(s).length, "no two people with the same mission");
    }
    assert.equal(s.pts.reduce((a, b) => a + b, 0), pts);
  }
});
test("Smygjakten: a mission is never about drinking, touching, secrets, love, the phone's contents or strangers", () => {
  const { MISSIONS } = pure("smyg"); assert.ok(MISSIONS.length >= 32); assert.equal(new Set(MISSIONS.map((m) => m[0])).size, MISSIONS.length);
  for (const [sv, en] of MISSIONS) { assert.ok(sv && en); assert.doesNotMatch(sv, /drick|dricka|öl\b|skål|kyss|kram|rör|hemlig|ex-?(pojk|flick)?|kär|sms|mejl|lösenord|främling|servitör|bartender|okänd|sjuk|lön/i, sv); }
});

test("Imposter: each of our words stands on one line of a 360 px phone, and the size says nothing about the role", () => {
  const { wsize } = pure("imposter"), all = J(PN.impWords.cats.flatMap((c) => c.words.map((w) => w.split("|")[0]))); assert.ok(all.length >= 500);
  for (const w of all) { const n = Math.max(...w.split(/[\s-]+/).map((x) => x.length)); assert.ok(n * wsize(w) * 0.58 <= 284, w + " " + wsize(w)); }
  const src = rd("docs/js/op-imp.js"); assert.match(src, /class: "op-word", style: "font-size:" \+ wsize\(s\.word\)/, "the imposter's question marks have the size of the real word");
});

/* ---------- the small tasks, and the texts of all five games ---------- */
test("the tasks for the one who lost: never a drink (water is fine), no touch, no money, no strangers; passing is always free", () => {
  const T = PN.onephone.TASKS; assert.ok(T.bar.length >= 8 && T.home.length >= 8 && T.all.length >= 5);
  for (const k of Object.keys(T)) for (const [sv, en] of T[k]) { assert.ok(sv && en, sv); assert.doesNotMatch(sv, /drick|klunk|öl\b|skål|svep|betala|pengar|kyss|kram|personal|bartender|främling|filma/i, sv); }
  assert.match(rd("docs/js/onephone.js"), /foot: \[sec\(L\("Passa", "Pass"\), o\.on\)\]/);
});
test("no game tells anybody to drink, and no text calls a person drunk or sober", () => {
  for (const f of ["onephone", "spelnu", "op-imp", "op-potatis", "op-tio", "op-tjugan", "op-tjugan-c", "op-smyg"]) {
    const src = rd("docs/js/" + f + ".js").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n"]*$/gm, "");
    assert.doesNotMatch(src, /drick |dricker|klunk|skåla|svep|botten upp|full som|berusad|nykter|drunk|sober|take a sip|shots?\b/i, f);
    assert.doesNotMatch(src, /"Full"|([Ää]r|[Bb]lir|[Bb]lev) (du |ni |hen |\{0\} )?full[^a-zåäö]/, f + ": \"full\" about a person means drunk; a finished list is \"klar\"");
  }
});
