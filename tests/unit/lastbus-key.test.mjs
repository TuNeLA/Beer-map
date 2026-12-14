// lastbus2: the Trafiklab key comes from Vault (SQL 0547) when the secret TRAFIKLAB_KEY is empty.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql = readFileSync(new URL("../../supabase/migrations/0547_lastbus_key.sql", import.meta.url), "utf8");
const ts = readFileSync(new URL("../../supabase/functions/lastbus/index.ts", import.meta.url), "utf8");
const order = readFileSync(new URL("../../supabase/release/order.txt", import.meta.url), "utf8").split("\n").filter((l) => /^(base|release) /.test(l));

test("0547 SQL: no forbidden words, no key value", () => {
  assert.doesNotMatch(sql, /delete|drop|truncate/i);
  assert.doesNotMatch(sql, /eyJ|[0-9a-f]{32}/i);
});
test("0547 SQL: definer, fixed search_path, service role check", () => {
  assert.match(sql, /security definer/i);
  assert.match(sql, /set search_path = ''/i);
  assert.match(sql, /auth\.role\(\)/);
  assert.match(sql, /raise exception/i);
  assert.match(sql, /vault\.decrypted_secrets where name = 'trafiklab_key'/);
  assert.match(sql, /create or replace function public\.lastbus_key\(\)/i);
});
test("0547 SQL: revoked from public, anon, authenticated; granted to service_role; ends with strip_cr", () => {
  assert.match(sql, /revoke execute on function public\.lastbus_key\(\) from public, anon, authenticated;/i);
  assert.match(sql, /grant execute on function public\.lastbus_key\(\) to service_role;/i);
  assert.match(sql.trim(), /select public\.olnu_strip_cr\(\);$/);
});
test("order.txt: 0547 listed once, 0436 stays last", () => {
  assert.equal(order.filter((l) => /^release 0547\b/.test(l)).length, 1);
  assert.match(order[order.length - 1], /^release 0436\b/);
});
test("lastbus: env first, then RPC lastbus_key with service role, cached, never logged", () => {
  assert.match(ts, /Deno\.env\.get\("TRAFIKLAB_KEY"\)/);
  assert.match(ts, /rpc\/lastbus_key/);
  assert.match(ts, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(ts, /SUPABASE_URL/);
  assert.match(ts, /^let vaultKey/m);
  assert.match(ts, /const key = await getKey\(\);\s*\n\s*if \(!key\) return out\(\{ ok: false, code: "no_key" \}\)/);
  assert.doesNotMatch(ts, /console\.log\([^)]*\b(key|srk|vaultKey)\b/);
});
