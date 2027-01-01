// lane b0shell (games Wave B step 0): the pure parts of the game shell (js/gameshell.js) and the split wiring.
// Fails on the old code: no js/gameshell.js, no per-game files, the loaders and index.html do not name them.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const rd = (f) => fs.readFileSync(new URL("../../" + f, import.meta.url), "utf8");
function shell(lang) {
  const ctx = { PN: {}, I18N: { lang: lang || "sv" }, Math, Date, String, Object, Array, JSON, setTimeout, clearTimeout };
  ctx.window = ctx;
  vm.runInNewContext(rd("docs/js/gameshell.js"), ctx);
  return ctx.PN.gameshell;
}
const SPEL = ["spel-kort.js", "spel-gissa.js", "spel-kung.js"], PARTY = ["party-imposter.js", "party-survivor.js", "party-hatten.js", "party-flocken.js", "party-vagen.js"];

test("gameshell: phaseOf maps both room systems onto Lobby · Svara · Avslöja · Ställning", () => {
  const S = shell();
  assert.deepEqual(["lobby", "pick", "vote", "clue", "write", "judge", "result", "reveal", "score", "end"].map(S.phaseOf),
    ["lobby", "answer", "answer", "answer", "answer", "reveal", "reveal", "reveal", "score", "score"]);
  assert.equal(S.phaseOf("something-new"), "answer");
});

test("gameshell: the reveal timeline grows beat by beat; reduced motion = all at once", () => {
  const S = shell(), beats = [{ k: "build" }, { k: "focus" }, { k: "bars", rows: [{}, {}, {}] }, { k: "line" }, { k: "chips" }, { k: "react" }];
  const t = S.plan(beats, false);
  assert.equal(t[0], 0);
  for (let i = 1; i < t.length; i++) assert.ok(t[i] > t[i - 1], "beat " + i + " after beat " + (i - 1));
  assert.ok(t[t.length - 1] <= 5000, "the whole reveal is short (T10-02: about 4 s)");
  assert.deepEqual(S.plan(beats, true), [0, 0, 0, 0, 0, 0]);
});

test("gameshell: podium order (2nd, 1st, 3rd), ties share a place", () => {
  const S = shell(), L = [{ name: "Anton", score: 3 }, { name: "Lisa", score: 5 }, { name: "Oskar", score: 2 }, { name: "Nisse", score: 1 }];
  const J = (x) => JSON.parse(JSON.stringify(x));   // vm arrays come from another realm
  assert.deepEqual(J(S.podium(L).map((x) => x && x.p.name)), ["Anton", "Lisa", "Oskar"]);
  const tie = S.podium([{ name: "A", score: 4 }, { name: "B", score: 4 }, { name: "C", score: 1 }]);
  assert.deepEqual(J(tie.map((x) => x && x.place)), [1, 1, 3]);
  assert.deepEqual(J(S.podium([{ name: "A", score: 2 }]).map((x) => x && x.p.name)), [null, "A", null]);
});

test("gameshell: fun titles come from the scores only (no drink, no penalty words), the same on every phone, sv + en", () => {
  const L = [{ k: "a", name: "Anton", score: 3 }, { k: "l", name: "Lisa", score: 5 }, { k: "o", name: "Oskar", score: 2 }, { k: "n", name: "Nisse", score: 1 }];
  for (const lang of ["sv", "en"]) {
    const S = shell(lang);
    for (let seed = 0; seed < 12; seed++) {
      const t = S.titles(L, seed);
      assert.equal(t[0].name, "Lisa");
      assert.equal(JSON.stringify(t), JSON.stringify(S.titles(L, seed)), "deterministic");
      for (const x of t) assert.doesNotMatch(x.title, /drick|druck|öl\b|klunk|skål|straff|skyldig|drink|sip|beer|penalt|guilty/i);
    }
  }
  assert.equal(shell().titles([{ name: "A", score: 0 }, { name: "B", score: 0 }], 1).length, 0, "nobody scored = no titles");
  assert.match(shell().titles([{ name: "A", score: 2 }, { name: "B", score: 2 }], 0)[0].title, /Delad/);
});

test("split: one file per game, loaded by the room loaders and named in index.html; no emoji strings in the game files", () => {
  const html = rd("docs/index.html");
  for (const f of SPEL.concat(PARTY, ["gameshell.js"])) assert.match(html, new RegExp('<script type="text/x-lazy" data-demand="1" src="\\./js/' + f.replace(/[.-]/g, "\\$&") + '"></script>'), f);
  assert.match(html, /<link rel="x-lazy-css" href="\.\/gameshell\.css">/);
  const sj = rd("docs/js/spel.js"), pj = rd("docs/js/party.js");
  for (const f of SPEL.concat(["gameshell.js"])) assert.ok(sj.includes('"' + f + '"'), "spel.js loads " + f);
  for (const f of PARTY.concat(["gameshell.js"])) assert.ok(pj.includes('"' + f + '"'), "party.js loads " + f);
  const EMO = /[\p{Emoji_Presentation}\p{Extended_Pictographic}]/u;
  for (const f of SPEL.concat(PARTY, ["gameshell.js"])) {
    const strs = rd("docs/js/" + f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "").match(/"(?:[^"\\\n]|\\.)*"/g) || [];
    assert.deepEqual(strs.filter((s) => EMO.test(s)), [], f + ": icons are CSS (gameshell.css [data-gi])");
  }
  // every icon name a game file uses has a CSS rule
  const css = rd("docs/gameshell.css"), used = new Set();
  for (const f of SPEL.concat(PARTY, ["gameshell.js", "spel-ui.js", "party-ui.js"])) for (const m of rd("docs/js/" + f).matchAll(/"data-gia?":\s*(?:[^,}]*?\?\s*)?"([a-z0-9-]+)"(?!\s*\+)(?:\s*:\s*"([a-z0-9-]+)")?/g)) { used.add(m[1]); if (m[2]) used.add(m[2]); }
  for (const n of used) assert.match(css, new RegExp('\\[data-gia?="' + n + '"\\]'), "gameshell.css has the icon " + n);
});

test("hub: the line-up of SYNTHESIS §1 (Gissa gänget = 3 modes, Förfest = forfest + kung, Östra lägret parked)", () => {
  const ui = rd("docs/js/spel-ui.js");
  // r-games R-39 (review 26 Dec 2026): Förfest, Skämskort, Imposter first
  assert.match(ui, /var LINEUP = \["forfest", "kort", "imposter", "quiz", "gissa", "flocken", "hatten", "vagen", "lek"\]/);
  for (const g of ["vem", "aldrig", "hellre"]) assert.match(ui, new RegExp('\\{ id: "' + g + '", hide: 1, mode2: "gissa"'));
  assert.match(ui, /\{ id: "kung", hide: 1, mode2: "forfest"/);
  assert.match(ui, /\{ id: "survivor", hide: 1,/);
});
