// lane telem3 (13 Dec 2026, audit/logs2.md gap 7 + item 2): static checks.
// 1. err.js "Script error." = a muted error from a script of another site. Every external script must load with
//    crossorigin="anonymous" (index.html tags and the code that adds a <script> for a CDN file), else its errors hide file + line.
// 2. 0540 (server funnel counters): additive, idempotent, privacy-safe (day + step + count only), never callable as an RPC.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const rd = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

test("gap 7: every external <script src> and script preload in index.html has crossorigin", () => {
  const html = rd("docs/index.html");
  const tags = [...html.matchAll(/<script\b[^>]*\bsrc="https?:\/\/[^"]+"[^>]*>/g), ...html.matchAll(/<link\b[^>]*\bas="script"[^>]*\bhref="https?:\/\/[^"]+"[^>]*>/g)].map((m) => m[0]);
  assert.ok(tags.length >= 2, "mapbox-gl + supabase-js are external");
  for (const t of tags) assert.match(t, /\bcrossorigin(="anonymous")?\b/, t);
});

test("gap 7: code that adds a <script> for a CDN file sets crossOrigin", () => {
  const dir = path.join(ROOT, "docs/js");
  const bad = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".js"))) {
    const s = fs.readFileSync(path.join(dir, f), "utf8");
    // a script element whose src is a constant http(s) URL in the same file: the same statement must set crossOrigin
    for (const m of s.matchAll(/createElement\("script"\)[^;]*;[^\n]*\.src\s*=\s*([A-Z_][A-Z0-9_]*)\b[^\n]*/g)) {
      const name = m[1], def = new RegExp("\\b" + name + "\\s*=\\s*\"https?:").test(s);
      if (def && !/crossOrigin\s*=/.test(m[0])) bad.push(f + ": " + m[0].slice(0, 120));
    }
  }
  assert.deepEqual(bad, []);
});

test("item 2: 0540 is additive, idempotent and ends with olnu_strip_cr()", () => {
  const f = fs.readdirSync(path.join(ROOT, "supabase/migrations")).find((x) => x.startsWith("0540_"));
  assert.ok(f, "0540 file exists");
  const s = rd("supabase/migrations/" + f);
  assert.doesNotMatch(s, /\b(delete|drop|truncate)\b/i);
  assert.match(s.trim(), /select public\.olnu_strip_cr\(\);$/);
  assert.match(s, /create table if not exists public\.pn_funnel_daily/);
  for (const m of s.matchAll(/create\s+(or replace\s+)?(function|trigger)\b/gi)) assert.ok(m[1], "every function / trigger is create or replace: " + m[0]);
});

test("item 2: 0540 counts only day + step + n, and the counter functions are not RPCs", () => {
  const f = fs.readdirSync(path.join(ROOT, "supabase/migrations")).find((x) => x.startsWith("0540_"));
  const s = rd("supabase/migrations/" + f);
  const cols = s.match(/create table if not exists public\.pn_funnel_daily \(([\s\S]*?)\n\);/)[1];
  const names = cols.split("\n").map((l) => l.trim().split(/\s+/)[0]).filter((x) => x && !/^primary$/i.test(x));
  assert.deepEqual(names, ["day", "step", "n"], "no user id, no group id, no position");
  for (const fn of ["olnu_funnel_bump(text)", "olnu_funnel_trg()"]) assert.ok(s.includes("'public." + fn + "'"), fn + " is in the revoke loop");
  assert.match(s, /revoke all on function ' \|\| f \|\| ' from public/);
  assert.match(s, /from anon/); assert.match(s, /from authenticated/);
  for (const m of s.matchAll(/create or replace function public\.(\w+)[\s\S]*?\$\$;?\s*$/gm)) assert.match(m[0], /security definer[\s\S]*set search_path = public/, m[1]);
  assert.match(s, /olnu_wd_owner_ok\(p_key\)/, "owner_funnel checks the owner key");
});
