// lane bradar (I-164 Wave B, ops plan/games/t2/T10-vagen): Radarn = a team dial, fair points, more pairs.
// Static + pure checks (the browser checks are tests/e2e/bradar-pw.js; the server checks are supabase/tests/radarn-0563.test.sql).
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { DOCS } from "./load.mjs";

const ROOT = path.resolve(DOCS, "..");
const rd = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const SQL = rd("supabase/migrations/0563_radarn_team.sql");

// run the REAL party-vagen-pairs.js + party-vagen.js with a stub kit; returns the game object (with _t = pure parts)
function game(o = {}) {
  const noop = () => {};
  const sb = { console, setTimeout: () => 0, clearTimeout: noop, setInterval: () => 0, clearInterval: noop, Promise, JSON, Math, Date,
    document: { getElementById: () => null, querySelector: () => null, createElement: () => ({}), head: { appendChild: noop }, visibilityState: "visible" },
    matchMedia: () => ({ matches: false }), requestAnimationFrame: noop };
  sb.window = sb; sb.OLNU_STORE = !!o.store; sb.I18N = { lang: o.en ? "en" : "sv" };
  sb.PN = { load: () => Promise.resolve() };
  vm.createContext(sb);
  if (!o.noPairs) vm.runInContext(rd("docs/js/party-vagen-pairs.js"), sb);
  vm.runInContext(rd("docs/js/party-vagen.js"), sb);
  const used = [];
  const K = { H: noop, L: (s, e) => (o.en ? e : s), P: noop, act: noop, btn: noop, chipOpt: noop, el: noop, endHostFoot: noop, endPlayer: noop, progress: noop,
    render: noop, scoreboard: noop, winnerBanner: noop, toast: noop, C: { vagen: ["Kallt|Varmt", "Tyst|Högljutt", "Liten|Stor"] },
    pick: (id, arr, n) => { used.push([id, arr.length, n]); return arr.slice(0, n); } };
  const g = sb.PN.partyGames.vagen(K);
  g.__used = used; g.__sb = sb;
  return g;
}

test("0563 SQL rules: additive words, strip_cr at the end, no shared function replaced, grants, the dial checks", () => {
  assert.doesNotMatch(SQL, /\b(delete|drop|truncate)\b/i);
  assert.match(SQL.trimEnd(), /select public\.olnu_strip_cr\(\);$/);
  const fns = [...SQL.matchAll(/create or replace function public\.(\w+)\(/gi)].map((m) => m[1]);
  assert.deepEqual(fns, ["olnu_vagen_pts", "olnu_vagen_next", "olnu_vagen_dial"], "only NEW olnu_vagen_* functions");
  for (const f of fns) assert.match(SQL, new RegExp("function public\\." + f + "\\([^)]*\\)\\s*\\n?returns [\\s\\S]{0,80}set search_path = public", "i"), f + " has a fixed search_path");
  assert.match(SQL, /revoke all on function public\.olnu_vagen_next\(uuid\) from public, anon, authenticated;/);
  assert.match(SQL, /revoke all on function public\.olnu_vagen_dial\(uuid, text\) from public, anon;\ngrant execute on function public\.olnu_vagen_dial\(uuid, text\) to authenticated;/);
  const dial = SQL.slice(SQL.indexOf("function public.olnu_vagen_dial"));
  for (const re of [/olnu_uid\(\)/, /olnu_party_lim\(v_uid, 'dial'/, /olnu_gp_member\(r\.group_id, v_uid\)/, /me\.k is not distinct from r\.pub->>'psy_k'/, /r\.phase <> 'guess'/])
    assert.match(dial, re, "dial check " + re);
  // the hook line the coordinator adds is written in the header, exactly once
  assert.match(SQL, /"if r\.game = 'vagen' then return public\.olnu_vagen_next\(p_room\); end if;   -- bradar 0563"/);
});

test("T10-04: the points: 4 / 3 / 2 bands, no 1-point band, no value = 0; the phone and the server use the same bands", () => {
  const { pts, BANDS } = game()._t;
  assert.deepEqual([pts(50, 47), pts(50, 53), pts(50, 42), pts(50, 37), pts(50, 36), pts(50, 25), pts(null, 50)], [4, 4, 3, 2, 0, 0, 0]);
  assert.deepEqual(JSON.parse(JSON.stringify(BANDS)), [[3, 4], [8, 3], [13, 2]]);
  assert.match(SQL, /<= 3 then 4 when abs\(p_val - p_tg\) <= 8 then 3 when abs\(p_val - p_tg\) <= 13 then 2 else 0/);
  // always 50 (never touch) over every target 5..95: the old bands gave 1.23 per round, the new ones far less, and the team gets 0
  let sum = 0; for (let t = 5; t <= 95; t++) sum += pts(50, t);
  assert.ok(sum / 91 < 0.9, "always-50 average " + (sum / 91).toFixed(2));
});

test("T10-05: 150+ pairs in 8 packs, each 'A|B' in sv + en, max 90 chars (server list), no doubles", () => {
  const g = game(), V = g.__sb.PN.vagenPairs, all = [];
  assert.equal(V.packs.length, 8);
  for (const p of V.packs) {
    const list = V.pairs[p.id];
    assert.ok(list && list.length >= 15, p.id + " has " + (list || []).length);
    assert.ok(p.sv && p.en, p.id + " names");
    for (const [sv, en] of list) {
      assert.match(sv, /^[^|]+\|[^|]+$/, sv); assert.match(en, /^[^|]+\|[^|]+$/, en);
      assert.ok(sv.length <= 90, sv);
      all.push(sv);
    }
  }
  assert.ok(all.length >= 150, "pairs " + all.length);
  assert.equal(new Set(all.map((s) => s.toLowerCase())).size, all.length, "a pair is twice in the list");
});

test("T10-05: start deals exactly the played pairs (rounds), mode lag by default, a theme deals from its pack only", () => {
  const g = game();
  const d1 = { opts: {} }; g.start(d1, {}, ["A", "B", "C", "D", "E"]);
  assert.equal(d1.list.length, 5); assert.equal(d1.opts.mode, "lag"); assert.equal(d1.opts.rounds, 5);
  assert.deepEqual(JSON.parse(JSON.stringify(g.__used[0])), ["vagen2:mix", g._t.packList("mix").length, 5]);
  const d2 = { opts: {} }; g.start(d2, { vmode: "solo", vpack: "food", vrounds: 6 }, ["A", "B", "C"]);
  assert.equal(d2.opts.mode, "solo"); assert.equal(d2.list.length, 6);
  const food = g.__sb.PN.vagenPairs.pairs.food.map((x) => x[0]);
  assert.ok(d2.list.every((s) => food.includes(s)), "food pack only");
  const d3 = { opts: {} }; g.start(d3, {}, ["A", "B"]);   // the server needs 3+ pairs
  assert.equal(d3.list.length, 3);
});

test("store builds: the bar pack is not offered and not dealt in 'Blandat'; without the pair file the old list still works", () => {
  const s = game({ store: true }), V = s.__sb.PN.vagenPairs;
  assert.ok(!s._t.packs().some((p) => V.drinkPacks.includes(p.id)));
  const bar = new Set(V.drinkPacks.flatMap((id) => V.pairs[id].map((x) => x[0])));
  assert.ok(s._t.packList("mix").every((x) => !bar.has(x[0])));
  assert.ok(s._t.packList("nightout").every((x) => !bar.has(x[0])), "a stored bar pick falls back to the mix");
  assert.ok(game()._t.packs().some((p) => p.id === "nightout"), "the normal build has it");
  const n = game({ noPairs: true });
  assert.deepEqual(JSON.parse(JSON.stringify(n._t.packList("mix"))), [["Kallt|Varmt", null], ["Tyst|Högljutt", null], ["Liten|Stor", null]]);
});

test("English: the scale shows in English through the pair file (the server keeps the Swedish text)", () => {
  const g = game({ en: true });
  assert.deepEqual(JSON.parse(JSON.stringify(g._t.trScale(["Tjock soppa", "Tunn soppa"]))), ["Thick soup", "Thin soup"]);
  assert.deepEqual(JSON.parse(JSON.stringify(g._t.trScale(["Okänd", "Text"]))), ["Okänd", "Text"]);
  assert.deepEqual(JSON.parse(JSON.stringify(game()._t.trScale(["Tjock soppa", "Tunn soppa"]))), ["Tjock soppa", "Tunn soppa"]);
});

test("T10-11: no 'Vågen' in the Radarn files", () => {
  for (const f of ["docs/js/party-vagen.js", "docs/js/party-vagen-pairs.js", "supabase/migrations/0563_radarn_team.sql"]) assert.doesNotMatch(rd(f), /Vågen/i, f);
});

test("0563 runs in the release rehearsal and its SQL test runs in CI", () => {
  assert.match(rd("supabase/release/order.txt"), /release 0563 [\s\S]*release 0436\s*$/);
  assert.match(rd(".github/workflows/tests.yml"), /"0563_radarn_team radarn-0563"/);
  // 1 Jan 2027: every test of run-all.sh is in exactly one shard (scripts/ci/shard-guard.mjs proves it), so its line there is enough
  assert.match(rd("tests/e2e/run-all.sh"), /^run bradar\s/m);
  assert.match(rd("tests/e2e/run-all.sh"), /^run bradar-wk\s/m);
});
