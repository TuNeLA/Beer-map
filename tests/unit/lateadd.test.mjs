// lateadd (owner 26 Dec 2026): hold ÖL! = add forgotten drinks. Text rules of 0567 + the client wiring.
// The SQL behaviour runs in the CI job "schema" (supabase/tests/lateadd-0567.test.sql), the gesture in tests/e2e/lateadd-pw.js.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { functionSource } from "./load.mjs";
const root = fileURLToPath(new URL("../../", import.meta.url));
const rd = (f) => readFileSync(root + f, "utf8");
const sql = rd("supabase/migrations/0567_late_drinks.sql");
const order = rd("supabase/release/order.txt").split("\n").filter((l) => /^(base|release) /.test(l));

test("0567: additive, no forbidden words, fixed search_path, rights, ends with strip_cr", () => {
  assert.doesNotMatch(sql, /\b(delete|drop|truncate)\b/i);
  assert.match(sql.trim(), /select public\.olnu_strip_cr\(\);$/);
  for (const f of sql.split(/create or replace function /).slice(1)) assert.match(f.slice(0, f.indexOf("$$")), /security definer set search_path = public/);
  assert.match(sql, /revoke all on table public\.beer_late from public, anon, authenticated;/);
  for (const f of ["add_late_drinks(uuid, int, jsonb, float8, float8)", "undo_late_drinks(bigint)"]) assert.ok(sql.includes(`revoke all on function public.${f} from public, anon;`), f);
});
test("order.txt: 0567 once, 0436 last; the CI job runs its test", () => {
  assert.equal(order.filter((l) => /^release 0567\b/.test(l)).length, 1);
  assert.match(order[order.length - 1], /^release 0436\b/);
  assert.ok(rd(".github/workflows/tests.yml").includes('"0567_late_drinks lateadd-0567"'));
});
test("one hold gesture on ÖL!: lateadd.js is loaded, the old holds of delight.js are gone", () => {
  assert.match(rd("docs/index.html"), /<script defer src="\.\/js\/lateadd\.js"><\/script>/);
  assert.doesNotMatch(rd("docs/js/delight.js"), /hookLongPress|hookGlassPress/);
  assert.match(rd("docs/js/nightlog.js"), /onclick: window\.LATEADD\.open/);
});
// lane fixdrinks (review 1 Jan 2027, the same fault as SOS): some phones say "offline" while the server answers (js/x8.js off()). Then "Glömt en dryck?" never went out.
test("'Glömt en dryck?' goes out when the phone's offline flag is wrong; with no net it says so and nothing goes out", async () => {
  for (const off of [false, true]) {
    const calls = [], said = [], W = { X8: { off: () => off } }, PN = { s: { authed: true }, rpc: (n, a) => { calls.push([n, a.p_beers]); return new Promise(() => {}); } };
    vm.runInNewContext("(" + functionSource(rd("docs/js/lateadd.js"), "send") + ")", { W, PN, U: { ls: { setJSON() {}, del() {} } }, PAPER: "p", L: (a) => a, navigator: { onLine: false }, Promise, rough: () => ({ lat: 60, lng: 15 }), sums: () => ({ beers: 1, others: 0, all: 1 }), fail: (st, p, t) => said.push(t) })({ n: { ol: 1 }, key: "k" }, () => {});
    await new Promise((r) => setImmediate(r)); assert.deepEqual(JSON.stringify(calls), off ? "[]" : '[["add_late_drinks",1]]'); assert.equal(said.length, off ? 1 : 0);
  }
});
