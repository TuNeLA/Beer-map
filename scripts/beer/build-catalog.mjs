#!/usr/bin/env node
// Beer catalogue (lane bmdata, I-160, 17 Dec 2026): ALL clean Open Food Facts beer rows, not only the 1 245 of beers.json.
//   node scripts/beer/build-catalog.mjs [research dir] [--wd <wikidata.json>] [--core <n>] [--budget <bytes gzip>]
//   research dir: $PN_BEER_SRC or ../pintsnow-ops/research/beer-library (the same input as build-data.mjs).
// Writes (the app reads them; the server table is loaded from the same files by scripts/beer-catalog-load.mjs):
//   docs/data/beer/core.json      the beers a phone keeps (about 6 000, <= 150 KB gzip): every row of beers.json (Sweden,
//                                 Nordic, likely in Sweden) + the most useful other beers (near Sweden, photo, data, big brand)
//   docs/data/beer/c/<cc>.json    the other beers, one file per country (cc = the beer's country, else the main country
//                                 where it is sold, lower case); countries with few beers share c/xx.json
//   docs/data/beer/c/index.json   { cc: { n, kb } } so the app knows which chunk files exist
//   docs/data/beer/c/alias.json   the other aliases (other EANs of a core beer that is not in beers.json): for the scanner when
//                                 an EAN is not in core.json, and for the server load
// Row shape = beers.json "cols" + country (ISO2 or null) + img (Open Food Facts photo key, remote, see "imgUrl").
// The source of a row is its group: "wd" = Wikidata, every other group = Open Food Facts (the server table has a src column).
// beers.json is NOT changed here (old clients read it; scripts/beer/build-data.mjs writes it).
// Rules:
// - ids never change: the old rows are built first and a new row never replaces or renames them (build-data.mjs beers()).
//   A new duplicate (same EAN, or the same name + brewery: checks.mjs sameBeer) becomes an alias of the kept row.
// - country: scripts/beer/countries.mjs (brand, Swedish brewery list, OFF origin text; else null; never the EAN prefix).
// - photos: the 1 040 local photos stay (photo = 1). No new photo files. Other rows with an OFF front photo get img = its
//   key ("front_fr.17"); the app may load it lazily from Open Food Facts, one at a time (OFF asks that), and must show the
//   credit (CC BY-SA, the uploader is in "credit"). URL: imgUrl with {path} = the code split 3/3/3/rest when longer than 8.
// - Wikidata (owner B9 #2 waits for a legal check): only with --wd <file>, src = "wd", id "wd<Q number>", group "wd".
//   File shape: { rows: [{ qid: "Q123", name, brewery, style (our style id or ""), abv, country (ISO2), af }] }.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, unlinkSync, statSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { styles, beers, COLS, plausibleAbv, tidyName } from "./build-data.mjs";
import { sameBeer, nameKey } from "./checks.mjs";
import { countryMap, soldIso } from "./countries.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../..");
export const CAT_COLS = COLS.concat(["country", "img"]);
export const GROUPS = ["se", "nordic", "world_se_likely", "world", "wd"];
export const IMG_URL = "https://images.openfoodfacts.org/images/products/{path}/{img}.400.jpg";
const SRC_TEXT = "Open Food Facts (openfoodfacts.org): data ODbL, photos CC BY-SA";
const I = Object.fromEntries(CAT_COLS.map((c, i) => [c, i]));
// how near a country is to a Swedish bar (core pick); the rest 0
const NEAR = { SE: 6, NO: 4, DK: 4, FI: 4, IS: 3, DE: 3, GB: 3, IE: 3, BE: 3, NL: 3, CZ: 3, PL: 2, EE: 2, LV: 2, LT: 2, US: 2, AT: 2, MX: 2, IT: 1, ES: 1, FR: 1, JP: 1 };
const MIN_CHUNK = 10;

const idOf = (s) => String(s || "").replace(/[^0-9A-Za-z_-]/g, "").slice(0, 40);
const clean = (s, max) => String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max || 80);
export function imgKey(b) {
  const m = b && b.image && /\/([a-z]+(?:_[a-z]{2,3})?\.\d+)\.400\.jpg$/.exec(b.image.url_400 || "");
  return m ? m[1] : "";
}
export function imgPath(code) {
  const c = String(code);
  return c.length <= 8 ? c : [c.slice(0, 3), c.slice(3, 6), c.slice(6, 9), c.slice(9)].filter(Boolean).join("/");
}

// the whole catalogue in memory. opts: { src, wd (rows of a Wikidata file), coreMax, budget }
export function buildCatalog(opts) {
  const o = { ...opts }; o.src = o.src || srcDir();
  const st = styles(o.src), { rows: base, alias, meta } = beers(st, { src: o.src, all: true });
  const rows = base.map((r) => r.concat([null, ""]));
  const byId = new Map(rows.map((r) => [r[0], r]));
  // the other barcodes of a merged research row are the same beer: aliases (the scanner and the server find them)
  for (const [id, m] of Object.entries(meta)) for (const x of m.b.other_barcodes || []) {
    const k = idOf(x), to = alias[id] || id;
    if (k && !byId.has(k) && !alias[k] && byId.has(to)) alias[k] = to;
  }
  const seList = existsSync(join(o.src, "breweries.json")) ? JSON.parse(readFileSync(join(o.src, "breweries.json"), "utf8")).breweries.map((b) => b.name) : [];
  const { cc, how } = countryMap(rows.map((r) => ({ id: r[0], name: r[1], brewery: r[2], origin: meta[r[0]].b.origin })), seList);
  for (const r of rows) {
    r[I.country] = cc[r[0]];
    const k = r[I.photo] ? "" : imgKey(meta[r[0]].b);
    if (k) { r[I.img] = k; r[I.credit] = clean(meta[r[0]].b.image.uploader, 40) || "openfoodfacts-contributors"; }
  }
  const wdN = addWikidata(rows, byId, o.wd, st);
  // core = every old row (groups 0-2) + the most useful others, as many as fit the budget
  const brandN = new Map();
  for (const r of rows) if (r[2]) brandN.set(r[2].toLowerCase(), (brandN.get(r[2].toLowerCase()) || 0) + 1);
  const oldBrands = new Set(rows.filter((r) => r[I.group] < 3 && r[2]).map((r) => r[2].toLowerCase()));
  const score = (r) => {
    const b = (meta[r[0]] || {}).b || {}, sold = b.countries || [];
    return (NEAR[r[I.country]] || 0) + (r[I.img] ? 2 : 0) + (r[I.abv] != null ? 1 : 0) + (r[I.style] ? 1 : 0) + (r[I.conf] === 3 ? 0.5 : 0) +
      Math.min(3, Math.log2(1 + (brandN.get(String(r[2]).toLowerCase()) || 0))) + Math.min(2, Math.max(0, sold.length - 1)) +
      (sold.includes("sweden") ? 3 : 0) + (oldBrands.has(String(r[2]).toLowerCase()) ? 2 : 0) + (b.completeness || 0);
  };
  const old = rows.filter((r) => r[I.group] < 3), rest = rows.filter((r) => r[I.group] >= 3).map((r) => [score(r), r]).sort((a, b) => b[0] - a[0] || (a[1][1] < b[1][1] ? -1 : 1)).map((x) => x[1]);
  // core aliases: only those of the old rows (the phone scanner); the others go to c/alias.json and the chunks
  const oldIds = new Set(old.map((r) => r[0])), coreAlias = {}, moreAlias = {};
  for (const [a, to] of Object.entries(alias)) (oldIds.has(to) ? coreAlias : moreAlias)[a] = to;
  let n = Math.max(0, Math.min(rest.length, (o.coreMax || 6000) - old.length)), core;
  for (;;) {   // shrink until the gzip budget holds
    core = pack(old.concat(rest.slice(0, n)), coreAlias);
    if (gz(core) <= (o.budget || 150000) || n === 0) break;
    n = Math.max(0, n - 100);
  }
  const inCore = new Set(core.rows.map((r) => r[0]));
  const groups = {};
  for (const r of rows) if (!inCore.has(r[0])) {
    const b = (meta[r[0]] || {}).b || {};
    const key = (r[I.country] || soldIso((b.countries || [])[0]) || "xx").toLowerCase();
    (groups[key] = groups[key] || []).push(r);
  }
  for (const k of Object.keys(groups)) if (k !== "xx" && groups[k].length < MIN_CHUNK) { (groups.xx = groups.xx || []).push(...groups[k]); delete groups[k]; }
  const chunks = {};
  for (const [k, list] of Object.entries(groups)) chunks[k] = pack(list, moreAlias, k);
  const restAlias = {};
  for (const [a, to] of Object.entries(moreAlias)) if (inCore.has(to)) restAlias[a] = to;
  return { rows, alias, core, chunks, restAlias: { v: 1, src: SRC_TEXT, note: "EAN -> core.json id (not in core.json alias)", alias: restAlias }, how, wdN };
}
function srcDir() { return process.env.PN_BEER_SRC || join(REPO, "../pintsnow-ops/research/beer-library"); }
const byName = (a, b) => a[1].localeCompare(b[1], "sv");
function pack(list, alias, cc) {
  const ids = new Set(list.map((r) => r[0])), al = {};
  for (const [a, to] of Object.entries(alias)) if (ids.has(to)) al[a] = to;
  const out = { v: 1, src: SRC_TEXT, cols: CAT_COLS, groups: GROUPS, rows: list.slice().sort(byName), alias: al };
  if (cc) out.cc = cc;
  else Object.assign(out, { imgUrl: IMG_URL, imgPath: "the code split 3/3/3/rest when longer than 8 digits", chunks: "c/index.json" });
  return out;
}
export const gz = (obj) => gzipSync(Buffer.from(JSON.stringify(obj))).length;

// Wikidata rows (behind --wd; none now). A row that is the same beer as a row we have is left out (the OFF row has the EAN).
function addWikidata(rows, byId, wd, st) {
  if (!wd || !wd.length) return 0;
  const byKey = new Map();
  for (const r of rows) { const k = nameKey(r[1]); (byKey.get(k) || byKey.set(k, []).get(k)).push(r); }
  let n = 0;
  for (const w of wd) {
    const id = "wd" + String(w.qid || "").replace(/^Q/i, "").replace(/\D/g, ""), name = tidyName(clean(w.name)), brewery = tidyName(clean(w.brewery, 60));
    if (id === "wd" || byId.has(id) || (name.match(/\p{L}/gu) || []).length < 2) continue;
    const k = nameKey(name), same = (byKey.get(k) || []).some((r) => sameBeer({ name, brewery }, { name: r[1], brewery: r[2] }));
    if (same) continue;
    const style = w.style && st.byId[w.style] ? w.style : "", af = w.af ? 1 : 0;
    const abv = plausibleAbv({ name, abv: typeof w.abv === "number" ? w.abv : null, alcohol_free: !!af }, style ? st.byId[style] : null);
    const row = [id, name, brewery, style, style ? 1 : 0, abv, af, 0, "", 4, 0, /^[A-Z]{2}$/.test(w.country || "") ? w.country : null, ""];
    rows.push(row); byId.set(id, row); (byKey.get(k) || byKey.set(k, []).get(k)).push(row); n++;
  }
  return n;
}

function main() {
  const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
  const src = resolve(args.find((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--"))) || srcDir());
  if (!existsSync(join(src, "beers/beers_world.json"))) { console.error("no research data at " + src); process.exit(2); }
  const wd = opt("--wd") ? JSON.parse(readFileSync(opt("--wd"), "utf8")).rows : null;
  const cat = buildCatalog({ src, wd, coreMax: Number(opt("--core")) || 6000, budget: Number(opt("--budget")) || 150000 });
  const OUT = join(REPO, "docs/data/beer"), CD = join(OUT, "c");
  mkdirSync(CD, { recursive: true });
  const today = new Date().toISOString().slice(0, 10);
  const write = (p, obj) => {   // keep "made" when nothing else changed (no churn in git)
    const prev = existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null;
    const made = prev && JSON.stringify({ ...prev, made: undefined }) === JSON.stringify({ ...obj, made: undefined }) ? prev.made : today;
    writeFileSync(p, JSON.stringify({ v: obj.v, made, ...obj }));
  };
  write(join(OUT, "core.json"), cat.core);
  const index = {};
  for (const [k, c] of Object.entries(cat.chunks).sort()) { write(join(CD, k + ".json"), c); index[k] = { n: c.rows.length, kb: Math.round(gz(c) / 100) / 10 }; }
  for (const f of readdirSync(CD)) if (f !== "index.json" && f !== "alias.json" && !index[f.replace(/\.json$/, "")]) unlinkSync(join(CD, f));   // a country with no rows left
  write(join(CD, "index.json"), { v: 1, note: "kb = gzip size; alias.json = more EANs of core beers", chunks: index });
  write(join(CD, "alias.json"), cat.restAlias);
  const byC = new Map();
  for (const r of cat.rows) byC.set(r[I.country] || "none", (byC.get(r[I.country] || "none") || 0) + 1);
  const g = [0, 0, 0, 0, 0]; cat.rows.forEach((r) => g[r[I.group]]++);
  console.log("catalogue " + cat.rows.length + " beers (" + GROUPS.map((x, i) => x + " " + g[i]).join(", ") + "), alias " + Object.keys(cat.alias).length +
    (cat.wdN ? ", wikidata " + cat.wdN : ""));
  console.log("country found by: " + Object.entries(cat.how).map(([k, v]) => k + " " + v).join(", "));
  console.log("top countries: " + [...byC].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, v]) => k + " " + v).join(", "));
  console.log("core.json " + cat.core.rows.length + " beers, " + (statSync(join(OUT, "core.json")).size / 1e3).toFixed(0) + " KB, gzip " + (gz(cat.core) / 1e3).toFixed(1) + " KB" +
    " · photos local " + cat.core.rows.filter((r) => r[I.photo]).length + ", remote " + cat.core.rows.filter((r) => r[I.img]).length);
  console.log("chunks " + Object.keys(index).length + ": " + Object.entries(index).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => k + " " + v.n + "/" + v.kb + "KB").join(", "));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
