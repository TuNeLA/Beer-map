// lane growth1 (15 Dec 2026): static checks for the ?src counter.
// 1. 0550_funnel_src.sql: additive, idempotent, safe definer, rate-limited, counts only day + step + n, listed in order.txt.
// 2. The client parts that must stay in place: srcount.js is loaded, the lazy start lets ?src through, the card function
//    passes src on, the shared group link carries src=invite.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const rd = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const SQL = "supabase/migrations/0550_funnel_src.sql";

test("0550: additive, no removing word anywhere, ends with olnu_strip_cr()", () => {
  const s = rd(SQL);
  assert.doesNotMatch(s, /\b(delete|drop|truncate)\b/i);
  assert.match(s.trim(), /select public\.olnu_strip_cr\(\);$/);
  assert.doesNotMatch(s, /\bcreate\s+table\b/i, "no new table: it writes into pn_funnel_daily (0540)");
  for (const m of s.matchAll(/create\s+(or replace\s+)?function\b/gi)) assert.ok(m[1], "create or replace: " + m[0]);
  assert.doesNotMatch(s, /\balter\s+table\b/i);
});

test("0550: funnel_src is a safe definer: fixed search_path, tag regex first, rate limit, grants anon + authenticated only", () => {
  const s = rd(SQL);
  const fn = s.match(/create or replace function public\.funnel_src\(p_src text\)[\s\S]*?\nend \$\$;/);
  assert.ok(fn, "funnel_src exists");
  const b = fn[0];
  assert.match(b, /security definer\s+set search_path = public/);
  const re = b.indexOf("p_src !~ '^[a-z0-9-]{1,24}$'"), firstWrite = b.search(/insert into|olnu_funnel_bump/);
  assert.ok(re > 0 && re < firstWrite, "the tag check comes before any write");
  assert.match(b, /olnu_gw_client_key\(\)/, "per-IP-key limit");
  assert.match(b, />= 60 then return false/); assert.match(b, />= 5000 then return false/);
  assert.match(b, /v_tags >= 30 then v_step := 's_other'/, "random tags cannot fill the table");
  assert.match(b, /exception when others then\s+return false/, "never breaks the app");
  assert.match(s, /revoke all on function public\.funnel_src\(text\) from public;/);
  assert.match(s, /grant execute on function public\.funnel_src\(text\) to anon/);
  assert.match(s, /grant execute on function public\.funnel_src\(text\) to authenticated/);
  // privacy: it writes only through olnu_funnel_bump (day + step + n) and the rate-limit rows
  const writes = [...b.matchAll(/insert into public\.(\w+)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(writes)], ["gw_link_hits"]);
  assert.doesNotMatch(b, /auth\.uid\(\)|lat|lng|user_id/, "no user id, no position");
});

test("order.txt: 0550 listed once, before 0436 (0436 stays last)", () => {
  const lines = rd("supabase/release/order.txt").split("\n").filter((l) => /^(base|release) /.test(l));
  assert.equal(lines.filter((l) => /^release 0550\b/.test(l)).length, 1);
  assert.match(lines[lines.length - 1], /^release 0436\b/);
});

test("client: srcount.js is loaded, the lazy start lets ?src through, the card passes src, invite links carry src=invite", () => {
  const html = rd("docs/index.html");
  assert.match(html, /<script defer src="\.\/js\/srcount\.js"><\/script>/);
  assert.ok(html.indexOf("./config.js") < html.indexOf("./js/srcount.js"), "after config.js");
  assert.match(rd("docs/js/srcount.js"), /RE = \/\^\[a-z0-9-\]\{1,24\}\$\//);
  assert.match(rd("docs/js/app-poll.js"), /utm_\\w\+\|src\)\$\//, "lazyStart() whitelist has src");
  const card = rd("supabase/functions/card/index.ts");
  assert.match(card, /\/\^\[a-z0-9-\]\{1,24\}\$\/\.test\(src0\)/);
  assert.match(card, /"src=" \+ src/);
  const join = rd("docs/js/join.js");
  assert.match(join, /"src=invite"/);
  assert.match(join, /var shareUrl = withSrc\(/);
});
