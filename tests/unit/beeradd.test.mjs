// lane bmadd (owner I-160 BM-add): the add-a-beer rules of docs/js/beeradd.js (BEERADD_RULES) give the SAME answers as
// beer_add in supabase/migrations/0553_user_beers.sql (the expected values below are the ones that
// supabase/tests/userbeers-0553.test.sql checks in Postgres), and the 0553 file follows the SQL rules of CLAUDE.md.
// Old code: no docs/js/beeradd.js and no 0553 file -> every test fails.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadScript } from "./load.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const R = loadScript("js/beeradd.js").BEERADD_RULES;
const plain = (x) => JSON.parse(JSON.stringify(x));   // objects from the vm sandbox have another Object prototype
const SQL = fs.readFileSync(path.join(ROOT, "supabase/migrations/0553_user_beers.sql"), "utf8");

test("fold and keys: the same as olnu_ub_fold / olnu_ub_key / olnu_ub_brew_key", () => {
  assert.equal(R.fold("Åbro Bryggeri – Ölstugan Æble Straße!"), "abro bryggeri olstugan aeble strasse");
  assert.equal(R.key("Heineken Beer 33cl"), "heineken");
  assert.equal(R.key("Guld Norrlands Öl 50 cl"), "guld norrlands");
  assert.equal(R.key("Beer 33 cl"), "");
  assert.equal(R.brewKey("Spendrups Bryggeri AB"), "spendrups");
  assert.equal(R.brewKey("Duvel Moortgat NV"), R.brewKey("Duvel Moortgat"));
});

test("lane bmadd2: Greek and Cyrillic names fold like olnu_ub_fold and are names (old: folded away = bad_name)", () => {
  assert.equal(R.fold("Пиво ЖИГУЛЁВСКОЕ Μύθος Ölstugan"), "пиво жигулевское μυθος olstugan");   // = userbeers-0553.test.sql
  assert.equal(R.key("Пиво Жигулёвское 0,5 l"), "жигулевское пиво");
  assert.equal(R.check({ name: "Жигулёвское", style: "lager", country: "RU" }).ok, true);
  assert.equal(R.check({ name: "Μύθος", style: "lager" }).ok, true);
  // the SQL fold keeps the same letters (a-z 0-9 α-ω а-я) and maps ё й and the Greek accents like NFD
  assert.ok(SQL.includes("'[^a-z0-9α-ωа-я]+'") && SQL.includes("'ёйάέήίόύώϊϋΐΰ'"));
});

test("lane bmadd2: beer_add looks in the catalogue (0552) first, safe when 0552 is not there", () => {
  assert.match(SQL, /v_cat := public\.olnu_ub_cat\(v_name, v_brew, v_ean\);\n\s*if v_cat is not null then return v_cat; end if;/);
  assert.match(SQL, /if to_regclass\('public\.beer_catalog'\) is null then return null; end if;/);
  assert.ok(SQL.includes("'public.olnu_ub_cat(text, text, text)'"), "the helper has no grant");
  // the order: 0553 after 0552
  const lines = fs.readFileSync(path.join(ROOT, "supabase/release/order.txt"), "utf8").split("\n").map((l) => l.replace(/#.*/, "").trim());
  assert.ok(lines.indexOf("release 0553") > lines.indexOf("release 0552") && lines.indexOf("release 0552") >= 0);
});

test("EAN: check digit, UPC-A -> EAN-13, EAN-8 (olnu_ub_ean)", () => {
  assert.equal(R.ean("7310070006615"), "7310070006615");
  assert.equal(R.ean("7310070006617"), null);
  assert.equal(R.ean("036000291452"), "0036000291452");
  assert.equal(R.ean("96385074"), "96385074");
  assert.equal(R.ean("123"), null);
  assert.equal(R.ean("5411681014006"), null);
});

test("name and brewery rules (olnu_ub_bad): the server test cases", () => {
  const cases = [["D", "bad_name"], ["Köp på www.spam.se", "bad_name"], ["Ring 070-123 45 67", "bad_name"], ["Öl <script>", "bad_name"],
    ["Laaaaaager", "bad_name"], ["Test", "bad_word"], ["Fuck IPA", "bad_word"], ["x@y", "bad_name"],
    ["Duvel", null], ["Pilsner Urquell 4,4%", null], ["Brooklyn East IPA", null], ["Åbro Sommaröl", null], ["Mythos", null], ["Пиво Жигулёвское", null],
    ["Moby Dick IPA", null], ["1664 Blanc", null]];
  for (const [v, want] of cases) assert.equal(R.bad(v, "name"), want, v);
  assert.equal(R.bad("x@y", "brewery"), "bad_brewery");
});

test("check(): the order of the errors and the clean values for beer_add", () => {
  assert.deepEqual(plain(R.check({ name: "  Duvel  ", brewery: " Duvel  Moortgat ", style: "ALE", country: "be", ean: "5411681014005" })),
    { ok: true, err: null, field: null, v: { name: "Duvel", brewery: "Duvel Moortgat", style: "ale", country: "BE", ean: "5411681014005" } });
  assert.equal(R.check({ name: "Duvel", style: "wine" }).err, "bad_style");
  assert.equal(R.check({ name: "Duvel", style: "ale", country: "BEL" }).err, "bad_country");
  assert.equal(R.check({ name: "Duvel", style: "ale", ean: "5411681014006" }).err, "bad_ean");
  assert.equal(R.check({ name: "Beer 33 cl", style: "lager" }).err, "bad_name");
  assert.equal(R.check({ name: "", style: "" }).field, "name");
  assert.deepEqual(plain(R.KINDS), ["lager", "pilsner", "ipa", "apa", "stout", "vete", "ale", "sour", "alkfri", "annan"]);
  // the server has the same 10 kinds
  for (const k of R.KINDS) assert.ok(SQL.includes("'" + k + "'"), k);
});

test("same beer (dedupe): EAN, or name key + brewery key (an empty brewery matches any)", () => {
  assert.ok(R.same({ name: "DUVEL" }, { name: "Duvel", brewery: "Duvel Moortgat" }));
  assert.ok(R.same({ name: "duvel", brewery: "Duvel Moortgat NV" }, { name: "Duvel", brewery: "Duvel Moortgat" }));
  assert.ok(R.same({ name: "Duvel Belgian", ean: "5411681014005" }, { name: "x", ean: "5411681014005" }));
  assert.ok(!R.same({ name: "Juicy IPA", brewery: "Ringnes" }, { name: "Juicy IPA", brewery: "Carlsberg" }));
  assert.ok(R.same({ name: "Heineken Beer 33cl" }, { name: "Heineken" }));
});

test("0553: additive, idempotent, no forbidden words, ends with olnu_strip_cr", () => {
  assert.ok(!/\b(delete|drop|truncate)\b/i.test(SQL), "a forbidden SQL word");
  assert.match(SQL.trimEnd(), /select public\.olnu_strip_cr\(\);$/);
  for (const m of SQL.matchAll(/create (table|index)\s+(?!if not exists)/gi)) assert.fail("not idempotent: " + m[0]);
  assert.ok(!/create function/i.test(SQL) && !/create policy/i.test(SQL));
  assert.ok(!/alter table public\.(?!user_beer)/i.test(SQL), "changes another table");
});

test("0553: every security definer function has a fixed search_path and a caller check; RPCs not for anon", () => {
  const fns = [...SQL.matchAll(/create or replace function public\.(\w+)\(([^)]*)\)([\s\S]*?)\n\$\$;|create or replace function public\.(\w+)\(([^)]*)\)([\s\S]*?)end \$\$;/g)];
  const defs = fns.map((m) => ({ name: m[1] || m[4], body: m[3] || m[6] })).filter((f) => /security definer/.test(f.body));
  assert.ok(defs.length >= 6, "found " + defs.length);
  for (const f of defs) {
    assert.match(f.body, /set search_path = public/, f.name);
    assert.ok(/auth\.uid\(\)/.test(f.body) || /olnu_wd_owner_ok\(p_key\)/.test(f.body), f.name + ": no auth.uid() / owner key check");
  }
  for (const rpc of ["beer_add(text, text, text, text, text)", "beer_report(text, text)", "user_beers_for_me()", "user_beer_search(text, integer)"]) {
    assert.ok(SQL.includes("'public." + rpc + "'"), rpc + " in the grant list");
  }
  assert.match(SQL, /execute 'revoke all on function ' \|\| f \|\| ' from anon';\n\s*execute 'grant execute on function ' \|\| f \|\| ' to authenticated';/);
});

test("order.txt: 0553 is a release file before 0436 (0436 stays last)", () => {
  const lines = fs.readFileSync(path.join(ROOT, "supabase/release/order.txt"), "utf8").split("\n").map((l) => l.replace(/#.*/, "").trim()).filter(Boolean);
  assert.equal(lines[lines.length - 1], "release 0436");
  assert.ok(lines.includes("release 0553"));
});
