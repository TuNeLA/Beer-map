// lane bmdata (I-160, 17 Dec 2026): the beer catalogue (scripts/beer/build-catalog.mjs, countries.mjs), the shipped files
// (docs/data/beer/core.json, c/*.json), the server load files (scripts/beer-catalog-load.mjs) and the rules of 0552.
// The search itself runs on Postgres: supabase/tests/beersearch-0552.test.sql (CI job "schema").
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { buildCatalog, imgKey, imgPath, CAT_COLS } from "../../scripts/beer/build-catalog.mjs";
import { originCountry, brandCountry, breweryWordCountry, countryMap, soldIso } from "../../scripts/beer/countries.mjs";
import { audit } from "../../scripts/beer/checks.mjs";
import { serverRows, upsertSql } from "../../scripts/beer-catalog-load.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const D = path.join(ROOT, "docs/data/beer");
const rdj = (p) => JSON.parse(fs.readFileSync(path.join(D, p), "utf8"));
const old = rdj("beers.json"), core = rdj("core.json"), index = rdj("c/index.json").chunks, more = rdj("c/alias.json").alias;
const chunks = Object.fromEntries(Object.keys(index).map((k) => [k, rdj("c/" + k + ".json")]));
const I = Object.fromEntries(CAT_COLS.map((c, i) => [c, i]));

// ---------- the shipped files ----------
test("ids stay: every beers.json row is in core.json with the same data, every beers.json alias too", () => {
  assert.equal(old.rows.length, 1245, "beers.json is the old list (old clients read it)");
  const byId = new Map(core.rows.map((r) => [r[0], r]));
  for (const r of old.rows) {
    const c = byId.get(r[0]);
    assert.ok(c, "missing in core: " + r[0] + " " + r[1]);
    assert.deepEqual(c.slice(0, old.cols.length).filter((_, i) => old.cols[i] !== "credit"), r.filter((_, i) => old.cols[i] !== "credit"), r[0]);
    if (r[7]) assert.equal(c[I.credit], r[8], "a local photo keeps its credit: " + r[0]);
  }
  for (const [a, to] of Object.entries(old.alias)) assert.equal(core.alias[a], to, "alias " + a);
  assert.deepEqual(core.cols.slice(0, old.cols.length), old.cols, "core = the beers.json columns first");
});

test("core.json: size budget (<= 150 KB gzip), about 5 000 beers, all Swedish + all local photos", () => {
  const gz = gzipSync(fs.readFileSync(path.join(D, "core.json"))).length;
  assert.ok(gz <= 150000, "core.json gzip " + gz);
  assert.ok(core.rows.length >= 4500, "core rows " + core.rows.length);
  const ids = new Set(core.rows.map((r) => r[0]));
  const all = core.rows.concat(...Object.values(chunks).map((c) => c.rows));
  for (const r of all) if (r[I.country] === "SE" || r[I.group] === 0 || r[I.photo]) assert.ok(ids.has(r[0]), "Swedish / photo beer not in core: " + r[1]);
  for (const f of fs.readdirSync(path.join(D, "img"))) assert.ok(ids.has(f.replace(/\.jpg$/, "")), "a photo file with no core beer: " + f);
});

test("catalogue: about 9 000 beers, one place per id, aliases point to a beer, chunks match the index", () => {
  const seen = new Map();
  for (const [k, c] of Object.entries({ core, ...chunks })) for (const r of c.rows) {
    assert.ok(!seen.has(r[0]), r[0] + " in " + k + " and " + seen.get(r[0])); seen.set(r[0], k);
  }
  assert.ok(seen.size >= 9000, "catalogue " + seen.size);
  for (const [k, c] of Object.entries(chunks)) {
    assert.equal(index[k].n, c.rows.length, "index n " + k);
    assert.ok(gzipSync(JSON.stringify(c)).length < 60000, "chunk " + k + " is small");
    assert.ok(/^[a-z]{2}$/.test(k), "chunk name " + k);
    for (const r of c.rows) if (r[I.country] && k !== "xx") assert.equal(r[I.country].toLowerCase(), k, "chunk = country when known: " + r[1]);
    for (const [a, to] of Object.entries(c.alias)) { assert.equal(seen.get(to), k, "chunk alias target " + a); assert.ok(!seen.has(a), "alias is a row " + a); }
  }
  for (const [a, to] of Object.entries(core.alias)) { assert.equal(seen.get(to), "core", "core alias " + a); assert.ok(!seen.has(a)); }
  for (const [a, to] of Object.entries(more)) { assert.equal(seen.get(to), "core", "c/alias.json " + a); assert.ok(!seen.has(a)); }
});

test("catalogue: the data audit of checks.mjs is clean (dups, ABV, alcohol-free, styles, photo credit)", () => {
  const all = { cols: core.cols, rows: core.rows.concat(...Object.values(chunks).map((c) => c.rows)), alias: { ...core.alias, ...more } };
  for (const c of Object.values(chunks)) Object.assign(all.alias, c.alias);
  const p = audit(all, rdj("styles.json"), new Set(fs.readdirSync(path.join(D, "img"))));
  assert.deepEqual(p, []);
  for (const r of all.rows) {
    assert.ok(!(r[I.photo] && r[I.img]), "a local photo has no remote key: " + r[0]);
    if (r[I.img]) { assert.match(r[I.img], /^[a-z]+(_[a-z]{2,3})?\.\d+$/); assert.ok(r[I.credit], "a remote photo has a credit: " + r[0]); }
    assert.ok(r[I.country] === null || /^[A-Z]{2}$/.test(r[I.country]), "country ISO2 or null: " + r[0]);
  }
});

// ---------- the build rules, on a small research folder ----------
function research(world, se, wdOff) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bmcat-"));
  fs.mkdirSync(path.join(dir, "styles"), { recursive: true }); fs.mkdirSync(path.join(dir, "beers"));
  // the research style file, rebuilt from the shipped styles.json (only the fields the build reads)
  const st = rdj("styles.json").styles.map((x) => ({ id: x.id, name_sv: x.sv, name_en: x.en, family: x.fam, strength: { abv: x.abv } }));
  fs.writeFileSync(path.join(dir, "styles/styles.json"), JSON.stringify({ styles: st }));
  fs.writeFileSync(path.join(dir, "beers/credits.json"), JSON.stringify({ credits: [] }));
  fs.writeFileSync(path.join(dir, "beers/beers_se.json"), JSON.stringify({ beers: se }));
  fs.writeFileSync(path.join(dir, "beers/beers_world.json"), JSON.stringify({ beers: world }));
  return dir;
}
const B = (barcode, name, brand, x) => ({ barcode, name, brand, abv: null, alcohol_free: false, categories: ["en:beers"], style_guess: null,
  origin: null, countries: ["france"], image: null, other_barcodes: [], se_likely: false, completeness: 0.5, generic_name: null, ...x });

test("build: dedupe by EAN and by name + brewery, old ids and names never change, junk out, other EANs = aliases", () => {
  const se = [B("7310000000017", "Pripps Blå", "Pripps", { countries: ["sweden"] })];
  const world = [
    B("4000000000025", "Pripps Blå Lager", "Pripps"),                          // same core name? no: "lager" is a word -> own row
    B("4000000000032", "Pripps Blå", "Pripps", { completeness: 2 }),          // the same beer as the Swedish row: alias, the old row stays
    B("7310000000017", "Pripps Blå (world copy)", "Pripps"),                  // the same EAN: out
    B("5400000000040", "Pauwel Kwak", "Kwak", { other_barcodes: ["5400000000057"], image: { url_400: "https://images.openfoodfacts.org/images/products/540/000/000/0040/front_fr.17.400.jpg", uploader: "kiliweb" } }),
    B("5400000000064", "Pauwel Kwak", "Brouwerij Bosteels"),                  // the same beer (brand "Kwak" in the name): alias
    B("3000000000071", "Sauce à la bière", "Brasserie X"),                    // not a beer: out
    B("3000000000088", "Bière", "Brasserie X"),                               // no real name: out
    B("3000000000095", "Somersby Blackberry", "Carlsberg")                    // cider: out
  ];
  const cat = buildCatalog({ src: research(world, se), budget: 150000 });
  const ids = cat.rows.map((r) => r[0]).sort();
  assert.deepEqual(ids, ["4000000000025", "5400000000040", "7310000000017"]);
  const pr = cat.rows.find((r) => r[0] === "7310000000017");
  assert.equal(pr[1], "Pripps Blå"); assert.equal(pr[I.country], "SE");
  assert.equal(cat.alias["4000000000032"], "7310000000017");
  assert.equal(cat.alias["5400000000064"], "5400000000040");
  assert.equal(cat.alias["5400000000057"], "5400000000040", "an other EAN of a research row is an alias");
  const kw = cat.rows.find((r) => r[0] === "5400000000040");
  assert.equal(kw[I.img], "front_fr.17"); assert.equal(kw[I.credit], "kiliweb"); assert.equal(kw[I.photo], 0); assert.equal(kw[I.country], "BE");
  assert.equal(cat.wdN, 0, "no Wikidata rows without --wd");
});

test("build: Wikidata rows only with the flag, src = wd (group 4), a duplicate of an OFF beer is left out", () => {
  const src = research([], [B("7310000000017", "Pripps Blå", "Pripps", { countries: ["sweden"] })]);
  const wd = [{ qid: "Q111", name: "Noa Pecan Mud Cake", brewery: "Omnipollo", style: "imperial-stout", abv: 11, country: "SE" },
    { qid: "Q222", name: "Pripps Blå", brewery: "Pripps" }, { qid: "Q333", name: "X", brewery: "Y" }];
  const cat = buildCatalog({ src, wd });
  const w = cat.rows.filter((r) => r[I.group] === 4);
  assert.equal(w.length, 1); assert.equal(w[0][0], "wd111"); assert.equal(w[0][I.country], "SE"); assert.equal(w[0][I.style], "imperial-stout");
  assert.equal(w[0][I.abv], 11);
  const sr = serverRowsOf(cat);
  assert.equal(sr.find((r) => r.id === "wd111").src, "wd");
  assert.equal(sr.find((r) => r.id === "7310000000017").src, "off");
});
// the loader on a built catalogue (writes the files to a temp folder like the real build)
function serverRowsOf(cat) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bmload-"));
  fs.mkdirSync(path.join(dir, "c"));
  fs.writeFileSync(path.join(dir, "core.json"), JSON.stringify(cat.core));
  for (const [k, c] of Object.entries(cat.chunks)) fs.writeFileSync(path.join(dir, "c", k + ".json"), JSON.stringify(c));
  fs.writeFileSync(path.join(dir, "c/alias.json"), JSON.stringify(cat.restAlias));
  return serverRows(dir);
}

// ---------- country rules ----------
test("country: OFF origin text, brand list, Swedish breweries, brand rows, brewery word; never the EAN prefix", () => {
  assert.equal(originCountry("Flensburg,Schleswig-Holstein,Deutschland"), "DE");
  assert.equal(originCountry("Česká republika,České Budějovice"), "CZ");
  assert.equal(originCountry("en:italy"), "IT");
  assert.equal(originCountry("Bayern"), "DE");
  assert.equal(originCountry("Royaume-Uni"), "GB");
  assert.equal(originCountry("European Union"), null);
  assert.equal(originCountry("Belgique, France"), null, "two countries = not clear");
  assert.equal(originCountry("79 rue Saint-Maur"), null);
  assert.equal(brandCountry("Brooklyn Lager", "Carlsberg Sverige"), "US", "the brand in the name wins over the brewer");
  assert.equal(brandCountry("Heineken", "Hansa Borg"), "NL", "licence brewing keeps the brand country");
  assert.equal(brandCountry("Budweiser Budvar Original", ""), "CZ");
  assert.equal(brandCountry("Bud Light", ""), "US");
  assert.equal(brandCountry("Bavaria Weisse", "Some Brauerei"), null, "a common word matches only the brewery field");
  assert.equal(brandCountry("Premium", "Bavaria"), "NL");
  assert.equal(brandCountry("Pripps Blå", "Carlsberg Sverige"), "SE");
  assert.equal(breweryWordCountry("Browar Pinta"), "PL");
  assert.equal(breweryWordCountry("Brasserie X"), null, "French and Belgian: not clear");
  const m = countryMap([
    { id: "1", name: "Ale", brewery: "Tiny Bryggeri", origin: null },
    { id: "2", name: "Stout", brewery: "Hill Brewery", origin: "Ireland" },
    { id: "3", name: "Porter", brewery: "Hill Brewery", origin: null },
    { id: "7310000000017", name: "Okänd", brewery: "", origin: null }
  ], ["Tiny Bryggeri"]);
  assert.deepEqual(m.cc, { 1: "SE", 2: "IE", 3: "IE", 7310000000017: null });
  assert.equal(soldIso("united-kingdom"), "GB");
});

test("photo key and path (Open Food Facts image URL rule)", () => {
  assert.equal(imgKey({ image: { url_400: "https://images.openfoodfacts.org/images/products/407/270/000/3649/front_en.67.400.jpg" } }), "front_en.67");
  assert.equal(imgKey({ image: null }), "");
  assert.equal(imgPath("4072700003649"), "407/270/000/3649");
  assert.equal(imgPath("20001148"), "20001148");
  assert.equal(core.imgUrl, "https://images.openfoodfacts.org/images/products/{path}/{img}.400.jpg");
});

// ---------- server load files ----------
test("load files: every catalogue beer once, EAN + other EANs, photo kind, base64 only (no SQL words from beer names)", () => {
  const rows = serverRows();
  // R-49 (26 Dec): the load also carries the hand list of Swedish beers (se.json), source "brewery"
  // r-fix (27 Dec): a hand beer that is already in core.json has the SAME id there (one beer = one row), so it is not loaded twice
  const lib = new Set(core.rows.concat(...Object.values(chunks).map((c) => c.rows)).map((r) => r[0]));
  const n = core.rows.length + Object.values(chunks).reduce((s, c) => s + c.rows.length, 0) + rdj("se.json").rows.filter((r) => !lib.has(r[0])).length;
  assert.equal(rows.length, n);
  assert.equal(new Set(rows.map((r) => r.id)).size, n);
  const bg = rows.find((r) => r.id === "5701598035874");
  assert.ok(bg.ea.includes("5701598035881"), "the alias EAN of Burgenfels");
  assert.equal(rows.find((r) => r.id === "7310401006697").p, 1);
  assert.ok(rows.some((r) => r.p === 2 && r.i && r.cr));
  for (const r of rows) { assert.ok(r.n.length <= 120 && r.b.length <= 80 && r.cr.length <= 60 && r.i.length <= 40); assert.ok(r.e === null || /^\d{6,14}$/.test(r.e)); }
  const sql = upsertSql([{ id: "1234567", n: "Drop Dead IPA; delete it", b: "O'Hara", s: "", c: null, a: null, af: 0, e: "1234567", ea: [], p: 0, i: "", cr: "", g: 3, src: "off" }], "t");
  assert.doesNotMatch(sql, /\b(delete|drop|truncate)\b/i);
  assert.match(sql, /on conflict \(id\) do update set/);
  assert.match(sql, /is distinct from/);
  assert.match(sql.trim(), /select public\.olnu_strip_cr\(\);$/);
});

// ---------- 0552 file rules ----------
const SQL = fs.readFileSync(path.join(ROOT, "supabase/migrations/0552_beer_catalog_search.sql"), "utf8");
test("0552: additive, idempotent, no removing word anywhere, ends with olnu_strip_cr()", () => {
  assert.doesNotMatch(SQL, /\b(delete|drop|truncate)\b/i);
  assert.match(SQL.trim(), /select public\.olnu_strip_cr\(\);$/);
  for (const m of SQL.matchAll(/create\s+(or replace\s+)?function\b/gi)) assert.ok(m[1], "create or replace: " + m[0]);
  for (const m of SQL.matchAll(/create\s+(unique\s+)?index\s+(if not exists\s+)?/gi)) assert.ok(m[2], "index if not exists");
  for (const m of SQL.matchAll(/create\s+table\s+(if not exists\s+)?/gi)) assert.ok(m[1], "table if not exists");
  for (const m of SQL.matchAll(/create\s+extension\s+(if not exists\s+)?/gi)) assert.ok(m[1], "extension if not exists");
  assert.doesNotMatch(SQL, /alter\s+table\s+(?!public\.beer_catalog enable row level security)/i, "no change to another table");
});
test("0552: beer_search is a safe public definer: fixed search_path, rate limit, grants anon + authenticated, no user data", () => {
  const fn = SQL.match(/create or replace function public\.beer_search\([\s\S]*?\nend \$\$;/)[0];
  assert.match(fn, /security definer\s+set search_path = public, pg_temp/);
  assert.match(fn, /olnu_gw_client_key\(\)/); assert.match(fn, />= 1500 then return/); assert.match(fn, />= 200000 then return/);
  assert.match(fn, /least\(greatest\(coalesce\(lim, 20\), 1\), 50\)/, "lim 1-50");
  assert.doesNotMatch(fn, /auth\.uid\(\)|user_id|lat\b|lng\b/);
  const writes = [...fn.matchAll(/insert into public\.(\w+)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(writes)], ["gw_link_hits"]);
  assert.match(SQL, /revoke all on function public\.beer_search\(text, text, integer\) from public;/);
  assert.match(SQL, /grant execute on function public\.beer_search\(text, text, integer\) to anon/);
  assert.match(SQL, /grant execute on function public\.beer_search\(text, text, integer\) to authenticated/);
  assert.match(SQL, /alter table public\.beer_catalog enable row level security;\s+revoke all on table public\.beer_catalog from public, anon, authenticated;/);
  assert.doesNotMatch(SQL, /create policy/i, "no direct read: only the function");
});
test("order.txt: 0552 listed once, before 0436 (0436 stays last); the CI job runs the search test", () => {
  const lines = fs.readFileSync(path.join(ROOT, "supabase/release/order.txt"), "utf8").split("\n").filter((l) => /^(base|release) /.test(l));
  assert.equal(lines.filter((l) => /^release 0552\b/.test(l)).length, 1);
  assert.match(lines[lines.length - 1], /^release 0436\b/);
  const ci = fs.readFileSync(path.join(ROOT, ".github/workflows/tests.yml"), "utf8");
  assert.match(ci, /beersearch-0552\.test\.sql/);
});
