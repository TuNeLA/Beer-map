// bquiz (I-164 Wave B, 19 Dec 2026): 🧠 Gängkollen = a real quiz. Pure parts of docs/js/spel-quiz.js (questions, reveal
// beats, round board, awards) + the rules of supabase/migrations/0559_quiz_speed.sql. The server logic itself (deadline,
// locked answer, speed points, rank, awards, quiz_tick, quiz_more) runs on Postgres: supabase/tests/quizspeed-0559.test.sql.
// Fails on the old code (big-update 6f072758): no quiz_more facts, no beats / rows / awardList, the other product's shapes.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const plain = (x) => JSON.parse(JSON.stringify(x));   // vm arrays are from another realm
const deq = (a, b, m) => assert.deepEqual(plain(a), plain(b), m);
const rd = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
function quiz(o = {}) {
  const ctx = { PN: {}, Object, Math, Date, String, Promise, JSON };
  if (o.lang || o.store != null) ctx.window = { I18N: { lang: o.lang || "sv" }, OLNU_STORE: o.store == null ? null : o.store };
  vm.runInNewContext(rd("docs/js/spel-quiz.js"), ctx);
  return ctx.PN.spelQuiz;
}
const M = [{ k: "a", name: "Anton", meriter: 9, rank: 4, is_chief: true, is_owner: true, joined_at: "2026-01-01T10:00:00Z", home_town: "Ludvika" },
  { k: "l", name: "Lisa", meriter: 5, rank: 2, joined_at: "2026-02-01T10:00:00Z", home_town: "Falun" },
  { k: "o", name: "Oskar", meriter: 3, rank: 1, joined_at: "2026-03-01T10:00:00Z", home_town: "Falun" },
  { k: "i", name: "Ida", meriter: 1, rank: 0, joined_at: "2026-04-01T10:00:00Z" }];
const MORE = { v: 1, bars: [{ name: "Pitchers", n: 5 }, { name: "Bishops Arms", n: 2 }, { name: "Kebabhaket", n: 1 }],
  spread: [{ k: "l", name: "Lisa", n: 4 }, { k: "o", name: "Oskar", n: 2 }], medals: [{ k: "o", name: "Oskar", n: 6 }, { k: "a", name: "Anton", n: 3 }],
  days: [{ d: 6, n: 7 }, { d: 5, n: 4 }, { d: 3, n: 1 }] };
const DRINKY = /[Dd]ruck|drycker|Skärpning|flest öl|MINST|klunk|dricka|drick/;
const valid = (q) => q.o.length >= 2 && q.o.length <= 4 && q.a >= 0 && q.a < q.o.length && q.q.length >= 3 && q.q.length <= 160 && q.o.every((x) => x.length >= 1 && x.length <= 48);

test("T05-07: more question types from quiz_more (place, different places, medals, evening) + 'Högre eller lägre', all valid", () => {
  const Q = quiz(), seen = {};
  for (let i = 0; i < 60; i++) {
    const qs = Q.make({ v: 1, members: M, live_n: 2, out: [], first: [], first_ok: false }, MORE, { store: false });
    for (const q of qs) {
      assert.ok(valid(q), JSON.stringify(q));
      assert.doesNotMatch(q.q, DRINKY);
      if (/checkat in på flest kvällar/.test(q.q)) { seen.bar = 1; assert.equal(q.o[q.a], "Pitchers"); }
      if (/flest olika ställen/.test(q.q)) { seen.spread = 1; assert.equal(q.o[q.a], "Lisa"); }
      if (/flest medaljer/.test(q.q)) seen.medals = 1;
      if (/Vilken kväll går gänget/.test(q.q)) { seen.day = 1; assert.equal(q.o[q.a], "lördag"); }
      if (/fler eller färre/.test(q.q)) { seen.hl = 1; deq(q.o.slice().sort(), ["Fler", "Färre"]); }
      if (/Vem i gänget kommer från/.test(q.q)) { seen.town = 1; assert.match(q.q, /Ludvika/); assert.equal(q.o[q.a], "Anton"); }
      assert.doesNotMatch(q.q, /^Hur många poäng har/, "no number guess nobody can know (T05-07)");
    }
  }
  deq(Object.keys(seen).sort(), ["bar", "day", "hl", "medals", "spread", "town"]);
});

test("guard (T05-12): two 'who has the most' questions never have the same answer (Oskar: most medals AND most places → asked once)", () => {
  const Q = quiz(), more = Object.assign({}, MORE, { spread: [{ k: "o", name: "Oskar", n: 9 }, { k: "l", name: "Lisa", n: 1 }] });
  for (let i = 0; i < 30; i++) {
    const qs = Q.make({ v: 1, members: M }, more, { store: false });
    const tops = qs.filter((q) => /flest medaljer|flest olika ställen|flest poäng i appen|högst grad/.test(q.q)).map((q) => q.o[q.a]);
    assert.equal(new Set(tops).size, tops.length, tops.join(","));
  }
});

test("guard (T05-07): a tie or too little data = no question (bars tie, 2 nights, one member with a town)", () => {
  const Q = quiz(), more = { v: 1, bars: [{ name: "A", n: 2 }, { name: "B", n: 2 }], days: [{ d: 5, n: 2 }], spread: [], medals: [] };
  for (let i = 0; i < 20; i++) {
    const qs = Q.make({ v: 1, members: M.slice(0, 2).map((x) => Object.assign({}, x, { home_town: null })) }, more, { store: false });
    assert.ok(!qs.some((q) => /checkat in på flest kvällar|Vilken kväll|kommer från/.test(q.q)), qs.map((q) => q.q).join(" | "));
  }
});

test("store build: no fixed fact about drinks (Systembolaget, folköl, pilsner, humle, lättöl); a web build may ask them", () => {
  const S = quiz({ store: true }), W = quiz({ store: false });
  let web = 0;
  for (let i = 0; i < 40; i++) {
    for (const q of S.make({ v: 1, members: [] })) assert.doesNotMatch(q.q, /Systembolaget|folköl|pilsner|humle|lättöl/, q.q);
    web += W.make({ v: 1, members: [] }).filter((q) => /Systembolaget|folköl|pilsner|humle|lättöl/.test(q.q)).length;
  }
  assert.ok(web > 0, "the web build still has them");
});

test("English: the new questions and the fixed Nordic facts have an English twin", () => {
  const Q = quiz({ lang: "en", store: false });
  const all = [];
  for (let i = 0; i < 40; i++) all.push(...Q.make({ v: 1, members: M }, MORE, { store: false }).map((q) => q.q));
  assert.ok(all.some((q) => /^Which evening does the gang/.test(q)) && all.some((q) => /has \d+ points in the app\. Does/.test(q)), all.slice(0, 5).join(" | "));
  assert.ok(!all.some((q) => /Vilken kväll|fler eller färre|Vilket år gick/.test(q)));
});

test("T05-10 / T19-05: the reveal beats come from the state only: build-up → right answer → bars (right first) → who picked what → fastest", () => {
  const Q = quiz();
  const pub = { q: { q: "Vem?", o: ["Anton", "Lisa", "Oskar"] }, res: { a: 1, picks: [{ i: 0, names: ["Oskar"] }, { i: 1, names: ["Lisa", "Anton"] }],
    pts: [{ k: "l", name: "Lisa", ok: true, p: 900, ms: 4000 }, { k: "a", name: "Anton", ok: true, p: 950, ms: 2000 }, { k: "o", name: "Oskar", ok: false, p: 0, ms: 1000 }] } };
  const b = Q.beats(pub);
  deq(b.map((x) => x.k), ["build", "focus", "bars", "chips", "line", "react"]);
  assert.match(b[1].text, /Lisa/); assert.equal(b[1].sub, "2 av 3 hade rätt");
  deq(b[2].rows.map((r) => r.n), [2, 1, 0]); assert.match(b[2].rows[0].name, /^B/);
  deq(b[3].items.map((x) => x.from + ">" + x.to), ["Oskar>Oskar: A", "Lisa>Lisa: B", "Anton>Anton: B"]);
  assert.equal(b[4].text, "Snabbast rätt: Anton på 2,0 s (+950)");
  assert.equal(JSON.stringify(Q.beats(pub)), JSON.stringify(b), "same state = same show on every phone");
  const none = Q.beats({ q: { o: ["x", "y"] }, res: { a: 0, picks: [] } });
  deq(none.map((x) => x.k), ["build", "focus", "react"]); assert.equal(none[1].sub, "Ingen hann svara");
});

test("T05-09/10: round board rows (rank, +points, move) and the end awards (skill only; a hidden name = no award)", () => {
  const Q = quiz();
  const r = Q.rows([{ k: "l", name: "Lisa", rk: 1, up: 1, p: 900, tot: 1850 }, { k: "a", name: "Anton", rk: 2, up: -1, p: 0, tot: 1000 }, { k: "x", name: null }], "a");
  deq(r.map((x) => [x.rk, x.name, x.p, x.tot, x.move, x.me]), [[1, "Lisa", 900, 1850, "↑1", false], [2, "Anton", 0, 1000, "↓1", true]]);
  const aw = Q.awardList({ fast: { k: "l", name: "Lisa", ms: 4000 }, streak: { k: "o", name: null, n: 3 }, pct: 67, n: 6 });
  deq(aw.map((x) => x.title + "|" + x.name + "|" + x.sub), ["Blixten|Lisa|snabbast rätt: 4,0 s i snitt", "Gängkoll|67 % rätt|hela gänget"]);
  for (const x of aw) assert.doesNotMatch(x.title + x.name + x.sub, /druck|drick|öl|sämst|sist/i);
  deq(Q.awardList(null), []);
});

test("T05-04: the time left comes from the SERVER clock (d.now + time since the poll), not the phone clock", () => {
  const Q = quiz(), now = Date.parse("2026-12-19T20:00:00Z");
  const d = { now: "2026-12-19T20:00:00Z", pub: { dl: "2026-12-19T20:00:15Z" } };
  const recv = Date.now() - 3000;   // the poll answer came 3 s ago
  const left = Q.leftMs(d, recv);
  assert.ok(left > 11500 && left <= 12100, String(left));
  assert.equal(Q.leftMs({ now: d.now, pub: {} }, recv), null, "old server: no deadline");
  assert.ok(now > 0);
});

test("T18-06 own look + wiring: no other product's shapes or colour classes; quiz_tick at 0; the shell reveal; tokens only", () => {
  const s = rd("docs/js/spel-quiz.js");
  assert.doesNotMatch(s, /[▲◆●■]/, "no triangle / diamond / circle / square");
  assert.doesNotMatch(s, /sp-qo"\s*\+\s*i|sp-qo[0-3]/, "no sp-qo0..3 colour classes (red, blue, yellow, green)");
  assert.doesNotMatch(s, /#[0-9a-fA-F]{3,8}\b/, "no raw hex colour");
  assert.match(s, /rpc\("quiz_tick", \{ p_room: d\.id \}\)/);
  assert.match(s, /rpc\("quiz_more", \{ p_room: room \}\)/);
  assert.match(s, /\.reveal\(\{ key: "gk:"/);
  assert.match(s, /var\(--pn-acc-skal\)/);
});

test("0559 SQL rules: additive, idempotent, no shared function replaced, definer functions locked down", () => {
  const sql = rd("supabase/migrations/0559_quiz_speed.sql");
  assert.doesNotMatch(sql, /\b(delete|drop|truncate)\b/i);
  assert.match(sql.trim(), /select public\.olnu_strip_cr\(\);$/);
  const shared = ["spel_act", "spel_state", "spel_open", "olnu_spel_view", "olnu_spel_round", "olnu_spel_auto", "olnu_spel_close", "olnu_spel_board", "quiz_facts"];
  const made = [...sql.matchAll(/create or replace function public\.(\w+)/g)].map((m) => m[1]);
  for (const f of shared) assert.ok(!made.includes(f), "replaces shared " + f);
  for (const f of made) assert.match(f, /^(olnu_quiz_|quiz_)/, f);
  for (const f of ["quiz_tick", "quiz_more"]) {
    const body = sql.slice(sql.indexOf("function public." + f + "("));
    assert.match(body.slice(0, 300), /security definer set search_path = public/);
    assert.match(body.slice(0, 900), /olnu_gp_member\(r\.group_id, v_uid\)/);
    assert.match(sql, new RegExp("revoke all on function public\\." + f + "\\(uuid\\) from public, anon;"));
    assert.match(sql, new RegExp("grant execute on function public\\." + f + "\\(uuid\\) to authenticated;"));
  }
  assert.match(sql, /create or replace trigger olnu_quiz_input before insert or update on public\.spel_inputs/);
  assert.match(sql, /create or replace trigger olnu_quiz_room before update on public\.spel_rooms\s+for each row when \(new\.game = 'quiz'/);
  assert.ok(fs.existsSync(path.join(ROOT, "supabase/tests/quizspeed-0559.test.sql")));
  assert.match(rd("supabase/release/order.txt"), /^release 0559 /m);
});
