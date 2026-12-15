// scripts/sql/newest-def.mjs (G32): newest function definition from migrations, else the snapshot.
import test from "node:test";
import assert from "node:assert/strict";
import { newestDefs, findDefs } from "../../scripts/sql/newest-def.mjs";

test("group_status_v2: newest is 0549 and keeps olnu_ub_hidden", () => {
  const r = newestDefs("group_status_v2");
  assert.equal(r.length, 1);
  assert.equal(r[0].snapshot, false);
  assert.match(r[0].file, /0549_one_out_rule\.sql$/);
  assert.ok(r[0].def.includes("olnu_ub_hidden"));
  assert.ok(r[0].files.length >= 2, "lists all files that define it");
});

test("function only in the snapshot: from snapshot", () => {
  const r = newestDefs("owner_vitals");
  assert.ok(r.length >= 1);
  assert.ok(r.every((x) => x.snapshot && x.file.startsWith("supabase/schema/functions/")));
});

test("overloads are printed each; args filter works", () => {
  const t = "create or replace function public.f(a int) returns int language sql as $$ select 1; $$;\n" +
    "create OR replace function public.f(a text, b int default 2) returns int language sql as $x$ select 2; $x$;";
  const d = findDefs(t, "f");
  assert.equal(d.length, 2);
  assert.ok(d[1].def.endsWith("$x$;"));
});
