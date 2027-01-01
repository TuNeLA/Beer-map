// a1priv (I-164 Wave A): the 🧠 quiz is built from the server facts (quiz_facts, 0557), never from the host's own reads;
// the 0557 file follows the SQL rules. Fails on the old code (no js/spel-quiz.js, no 0557, the drink questions in spel-ui.js).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const rd = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

function quiz() {
  const ctx = { PN: {}, Object, Math, Date, String, Promise, JSON };
  vm.runInNewContext(rd("docs/js/spel-quiz.js"), ctx);
  return ctx.PN.spelQuiz;
}
const M = [{ k: "a", name: "Anton", meriter: 9, rank: 4, is_chief: true, is_owner: true, joined_at: "2026-01-01T10:00:00Z", home_town: "Ludvika" },
  { k: "b", name: "Lisa", meriter: 5, rank: 2, joined_at: "2026-02-01T10:00:00Z" }, { k: "c", name: "Lisa", meriter: 3, rank: 1, joined_at: "2026-03-01T10:00:00Z" }];

test("spel-quiz: questions from the facts only, no drink count, no drink ranking (T05-05)", () => {
  const Q = quiz();
  for (let i = 0; i < 30; i++) {
    const qs = Q.make({ v: 1, members: M, live_n: 1, out: [{ k: "b", name: "Lisa", place: "Pitchers" }], first: [], first_ok: false });
    assert.ok(qs.length >= 3 && qs.length <= 30);
    for (const q of qs) {
      assert.ok(!/[Dd]ruck|drycker|Skärpning|flest öl|MINST/.test(q.q), q.q);
      assert.ok(q.o.length >= 2 && q.o.length <= 4 && q.a >= 0 && q.a < q.o.length, JSON.stringify(q));
    }
  }
});

test("spel-quiz: first out only with first_ok, wrong options only people out tonight (T05-03); equal names get a suffix (T05-14)", () => {
  const Q = quiz(), first = [{ k: "c", name: "Lisa", at: "2026-12-17T17:00:00Z" }, { k: "b", name: "Lisa", at: "2026-12-17T18:00:00Z" }];
  let seen = 0;
  for (let i = 0; i < 20; i++) {
    const f = Q.make({ v: 1, members: M, first, first_ok: true }).filter((q) => /kom ut först/.test(q.q))[0];
    assert.ok(f, "asked when first_ok");
    assert.equal(f.o.length, 2);
    assert.equal(f.o[f.a], "Lisa (2)");   // the 2nd "Lisa" in member order (k c) came out first
    seen++;
    assert.equal(Q.make({ v: 1, members: M, first, first_ok: false }).filter((q) => /kom ut först/.test(q.q)).length, 0);
  }
  assert.equal(seen, 20);
  // T05-12: "Vem startade gänget?" not with 3 members or fewer
  assert.ok(!Q.make({ v: 1, members: M }).some((q) => /startade gänget/.test(q.q)));
});

test("spel-ui / spel-quiz: no phone-side group reads for the quiz, no 'mest skyldiga', no store confetti (T05-02, T02-02, T19-09)", () => {
  const ui = rd("docs/js/spel-ui.js"), sq = rd("docs/js/spel-quiz.js");
  assert.match(sq, /api\.rpc\("quiz_facts", \{ p_room: room \}\)/);
  for (const s of [ui, sq]) assert.doesNotMatch(s, /"(group_status_v3|group_status_v2|group_now|spel_quiz_first)"/);
  assert.doesNotMatch(ui, /L\("[^"]*mest skyldiga/);
  assert.match(ui, /function burst\(set\) \{\n\s+if \(store\(\)\) return;/);
  assert.match(rd("docs/js/spel.js"), /spel-quiz\\\.js/);
  assert.match(rd("docs/index.html"), /<script type="text\/x-lazy" data-demand="1" src="\.\/js\/spel-quiz\.js"><\/script>/);
});

test("0557: SQL rules (additive words, strip_cr at the end, grants, safety block)", () => {
  const sql = rd("supabase/migrations/0557_game_privacy.sql");
  assert.doesNotMatch(sql, /\b(delete|drop|truncate)\b/i);
  assert.match(sql.trimEnd(), /select public\.olnu_strip_cr\(\);$/);
  assert.match(sql, /revoke all on function public\.quiz_facts\(uuid\) from anon/);
  assert.match(sql, /grant execute on function public\.quiz_facts\(uuid\) to authenticated/);
  assert.match(sql, /0557: % is not the expected source/);
  for (const f of ["spel_open", "spel_state", "spel_act", "olnu_spel_view", "spel_group", "party_join", "party_state", "party_act", "olnu_party_view", "party_group"]) {
    assert.match(sql, new RegExp("CREATE OR REPLACE FUNCTION public\\." + f + "\\("), f);
  }
  assert.match(rd("supabase/release/order.txt"), /release 0557 [\s\S]*release 0436\s*$/);
  assert.match(rd(".github/workflows/tests.yml"), /"0557_game_privacy gamepriv-0557"/);
});
