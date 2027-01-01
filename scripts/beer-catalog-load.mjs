#!/usr/bin/env node
// Load files for the server beer catalogue (lane bmdata, I-160): public.beer_catalog of migration 0552.
//   node scripts/beer-catalog-load.mjs [--out <dir>] [--rows 1500] [--one]
// Reads the app's own catalogue files (docs/data/beer/core.json, c/<cc>.json, c/alias.json; made by
// scripts/beer/build-catalog.mjs), so the server and the phone have the same beers and ids.
// Writes <out>/beer-catalog-NNN.sql (default out: $PN_SCRATCH/beer-load, else ./beer-load): idempotent upserts, one
// transaction each, safe to run again (a row that did not change is not written). --one = one file beer-catalog-all.sql.
// The coordinator runs them on staging, then on live, AFTER 0552 (RULES §5). The files are NOT committed (data dumps).
// The rows go in as base64 JSON: no quoting problems, and no beer name can look like SQL ("Drop Dead IPA").
// A beer that left the catalogue stays in the table (these files only add and update rows).
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(REPO, "docs/data/beer");
const COLS = "id, n, b, s, c, a, af, e, ea, p, i, cr, g, src";
const TYPES = "id text, n text, b text, s text, c text, a numeric, af smallint, e text, ea text[], p smallint, i text, cr text, g smallint, src text";
const SET = COLS.split(", ").filter((c) => c !== "id");

// the server rows of the catalogue files: [{ id, n, b, s, c, a, af, e, ea, p, i, cr, g, src }]
export function serverRows(dir) {
  const d = dir || DIR, files = [join(d, "core.json")];
  if (existsSync(join(d, "c"))) for (const f of readdirSync(join(d, "c")).sort()) if (/^[a-z]{2}\.json$/.test(f)) files.push(join(d, "c", f));
  const rows = [], alias = {};
  for (const f of files) {
    const j = JSON.parse(readFileSync(f, "utf8")), I = Object.fromEntries(j.cols.map((c, k) => [c, k]));
    Object.assign(alias, j.alias || {});
    for (const r of j.rows) rows.push({ r, I });
  }
  if (existsSync(join(d, "c/alias.json"))) Object.assign(alias, JSON.parse(readFileSync(join(d, "c/alias.json"), "utf8")).alias || {});
  const ea = {};
  for (const [a, to] of Object.entries(alias)) if (/^[0-9]{6,14}$/.test(a)) (ea[to] = ea[to] || []).push(a);
  const seen = new Set(), out = [];
  for (const { r, I } of rows) {
    const id = r[I.id];
    if (seen.has(id)) continue;
    seen.add(id);
    const photo = r[I.photo] ? 1 : r[I.img] ? 2 : 0, g = r[I.group];
    out.push({ id, n: String(r[I.name]).slice(0, 120), b: String(r[I.brewery] || "").slice(0, 80), s: r[I.style] || "", c: r[I.country] || null,
      a: r[I.abv] == null ? null : r[I.abv], af: r[I.af] ? 1 : 0, e: /^[0-9]{6,14}$/.test(id) ? id : null, ea: (ea[id] || []).sort(),
      p: photo, i: photo === 2 ? r[I.img] : "", cr: photo ? String(r[I.credit] || "").slice(0, 60) : "", g, src: g === 4 ? "wd" : "off" });
  }
  return out.concat(handRows(d, seen));
}

// R-49: the hand list of Swedish beers (se.json, scripts/beer/build-se.mjs): group 0, source = the brewery's own page
function handRows(d, seen) {
  if (!existsSync(join(d, "se.json"))) return [];
  const j = JSON.parse(readFileSync(join(d, "se.json"), "utf8")), I = Object.fromEntries(j.cols.map((c, k) => [c, k]));
  return j.rows.filter((r) => !seen.has(r[I.id])).map((r) => ({ id: r[I.id], n: r[I.name], b: r[I.brewery], s: r[I.style], c: "SE", a: r[I.abv], af: r[I.af],
    e: null, ea: [], p: 0, i: "", cr: "", g: 0, src: "brewery" }));
}

export function upsertSql(rows, label) {
  const b64 = Buffer.from(JSON.stringify(rows)).toString("base64");
  return "-- beer_catalog load " + label + " (" + rows.length + " rows) · scripts/beer-catalog-load.mjs · data: Open Food Facts, ODbL\n" +
    "-- Needs 0552. Idempotent upsert; a row that did not change is not written.\n" +
    "insert into public.beer_catalog as t (" + COLS + ")\n" +
    "select x.id, x.n, coalesce(x.b, ''), coalesce(x.s, ''), x.c, x.a, coalesce(x.af, 0), x.e, coalesce(x.ea, '{}'), coalesce(x.p, 0), coalesce(x.i, ''), coalesce(x.cr, ''), coalesce(x.g, 3), coalesce(x.src, 'off')\n" +
    "from jsonb_to_recordset(convert_from(decode('" + b64 + "', 'base64'), 'UTF8')::jsonb) as x(" + TYPES + ")\n" +
    "on conflict (id) do update set " + SET.map((c) => c + " = excluded." + c).join(", ") + ", updated_at = now()\n" +
    "where (" + SET.map((c) => "t." + c).join(", ") + ") is distinct from (" + SET.map((c) => "excluded." + c).join(", ") + ");\n" +
    "select public.olnu_strip_cr();\n";
}

function main() {
  const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
  const out = resolve(opt("--out") || (process.env.PN_SCRATCH ? join(process.env.PN_SCRATCH, "beer-load") : "beer-load"));
  const per = Number(opt("--rows")) || 1500, rows = serverRows();
  mkdirSync(out, { recursive: true });
  const files = [];
  if (args.includes("--one")) { writeFileSync(join(out, "beer-catalog-all.sql"), upsertSql(rows, "all")); files.push("beer-catalog-all.sql"); }
  else for (let k = 0; k * per < rows.length; k++) {
    const f = "beer-catalog-" + String(k + 1).padStart(3, "0") + ".sql";
    writeFileSync(join(out, f), upsertSql(rows.slice(k * per, (k + 1) * per), String(k + 1)));
    files.push(f);
  }
  console.log(rows.length + " rows (" + rows.filter((r) => r.ea.length).length + " with other EANs) -> " + files.length + " files in " + out);
  console.log("run in order: " + files.join(" ") + "   then: select count(*) from public.beer_catalog;  (expect " + rows.length + ")");
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
