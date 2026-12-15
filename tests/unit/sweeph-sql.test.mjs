// sweepH: SQL 0548 (G21 drivers_lask_for) and 0549 (G20 one "out" rule). Text checks; the CI job "schema" runs both files.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const rd = (f) => readFileSync(new URL("../../supabase/migrations/" + f, import.meta.url), "utf8");
const s48 = rd("0548_drivers_lask_for.sql"), s49 = rd("0549_one_out_rule.sql");
const order = readFileSync(new URL("../../supabase/release/order.txt", import.meta.url), "utf8").split("\n").filter((l) => /^(base|release) /.test(l));
const skj = readFileSync(new URL("../../docs/js/skjuts.js", import.meta.url), "utf8");
const warm = readFileSync(new URL("../../docs/js/warm.js", import.meta.url), "utf8");

test("0548 + 0549: no forbidden words, end with strip_cr", () => {
  for (const s of [s48, s49]) {
    assert.doesNotMatch(s, /\b(delete|drop|truncate)\b/i);
    assert.match(s.trim(), /select public\.olnu_strip_cr\(\);$/);
  }
});
test("0548 drivers_lask_for: definer, fixed search_path, auth + member check, blocked people out, grants", () => {
  assert.match(s48, /create or replace function public\.drivers_lask_for\(p_group_id uuid\)/i);
  assert.match(s48, /security definer\s+set search_path = public/i);
  assert.match(s48, /if v_uid is null then raise exception 'not_authenticated'/);
  assert.match(s48, /raise exception 'not_member'/);
  assert.match(s48, /olnu_ub_hidden\(v_uid, m\.user_id\)/);
  assert.match(s48, /public\.ride_lask l where l\.user_id = m\.user_id and l\.night = v_night/);
  assert.doesNotMatch(s48, /'lat'|'lng'|'at'/);   // a count only: no position, no time
  assert.match(s48, /revoke all on function public\.drivers_lask_for\(uuid\) from public, anon;/);
  assert.match(s48, /grant execute on function public\.drivers_lask_for\(uuid\) to authenticated;/);
});
test("0549 group_status_v2: live = olnu_friend_out, member check kept, old live rule gone, grants re-stated", () => {
  assert.match(s49, /create or replace function public\.group_status_v2\(p_group_id uuid\)/i);
  assert.match(s49, /SET search_path TO 'public'/);
  assert.match(s49, /raise exception 'not_member'/);
  assert.match(s49, /coalesce\(\(select po\.is_out from public\.olnu_friend_out\(gm\.user_id\) po limit 1\), false\)/);
  assert.doesNotMatch(s49, /coalesce\(b\.expires_at > now\(\) and not b\.stopped, false\)/);
  assert.match(s49, /revoke all on function public\.group_status_v2\(uuid\) from public, anon;/);
});
test("order.txt: 0548 and 0549 once each, before 0436 (last)", () => {
  for (const n of ["0548", "0549"]) assert.equal(order.filter((l) => new RegExp("^release " + n + "\\b").test(l)).length, 1);
  assert.match(order[order.length - 1], /^release 0436\b/);
});
test("skjuts.js: drivers_lask_for via A.rpc (a missing function never turns SKJUTS off), no emoji in the badge", () => {
  assert.match(skj, /A\.rpc\("drivers_lask_for"/);
  assert.doesNotMatch(skj, /call\("drivers_lask_for"/);
  const blk = skj.slice(skj.indexOf("sweepH G21 (review13 T-41)"), skj.indexOf("/* ---------- HUD chip"));
  assert.ok(blk.length > 200);
  assert.doesNotMatch(blk, /\p{Extended_Pictographic}/u);
  assert.match(blk, /pni\("drink"\)/);
});
test("drivers_lask_for reads as a READ for warm.js (else a group page open makes the whole screen cache dirty: inst-pw)", () => {
  const m = warm.match(/var READLIKE = (\/.*\/);/); assert.ok(m, "READLIKE in warm.js");
  const re = new Function("return " + m[1])();
  assert.ok(re.test("drivers_lask_for"));
});
