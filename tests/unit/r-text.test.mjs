// lane r-text (I-167 R-51, R-52, R-53): standard Swedish on buttons, menus, labels, errors, safety and help; one name per thing.
// Dialect ("ä", "int'", "dä", "mä", "hä", "nån" on a button) lives only in the fun lines (FUN files, DIALEKT.list / DIALEKT.v
// lines) and in docs/js/dialekt-packs. A new text that breaks the rule fails here: write "är", "inte", "det", "med", "någon".
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const acorn = createRequire(import.meta.url)("acorn");
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");

// whole files with fun lines only (jokes, LIVE ticker, town facts, game cards)
const FUN = /^docs\/js\/(news-gt|news-more|delight-content|delight-more-content|town-facts|games-content|gang-content|levels-content|party-content|party-imposter-words|spel-cards|spel-gissa-cards|drink-lines|forfest-content|crew-content|dialekt)\.js$/;
// known exceptions (exact text). Only make this list shorter.
const KNOWN = new Set([
  "🏠 Lugn kväll hemma. Ölguden säger 'dä är inte fel, det'.",   // after-content.js: a quote
  // lines that another open lane owns; the coordinator changes them after both merges (r-text-DONE.md), then remove them here
  "Det gick int'. Försök igen.", "Larmet gick int' att sätta. Följ mig hem är på ändå.",
  "Kodnamn hemligt. Törsten ä int' dä.", "Lagom ä bäst. Fast int' ikväll.", "Kodnamn hemligt. Humöret ä int' dä.", "Lagom ä bäst. Även ikväll.", "Rapporterar från fronten, ä allt lugnt?"
]);
const EDGE = "(?<![\\p{L}\\p{N}_'’-])", END = "(?![\\p{L}\\p{N}_-])";
const DIALECT = new RegExp(EDGE + "(ä|dä|mä|hä|int['’]|va['’]|oxå|nåt|nån|nåns|nånting|nånstans)" + END, "iu");
const HARD = new RegExp(EDGE + "(ä|dä|mä|hä|int['’])" + END, "iu");
// R-52: names that are gone. The right name is in the message.
const OLD = [
  [/hemzon/i, "Hemma-område"], [/inkallelse|kalla in\b/i, "Samla gruppen / Samling"], [/flyttkod/i, "Kod till ny telefon"], [/vänkod/i, "Min kod"], [/gruppkod/i, "Gruppens kod"],
  [/hemfärd/i, "Ta dig hem"], [/kvällsrapport/i, "Kvällens rapport"], [/wrapped/i, "Tillbakablick"], [/förfestläge/i, "Förfest"], [/hitta kompisen/i, "Hitta kompis"],
  [/(?<![\p{L}])meriter(na)?(?![\p{L}])/iu, "Poäng"], [/(?<![\p{L}])(på (sin|er)( egen)? lur|era lurar)(?![\p{L}])/iu, "telefon"], [/(?<![\p{L}])din avatar/iu, "din karaktär"]
];
const OLD_OK = /^(olnu|top:|🏠 Operation Hemfärd|Ensam på kartan\? Kalla in förstärkning\.|Öl Wrapped$)/;   // two fun lines + after.js WRAPPED key; keys

function literals(src) {
  const out = [];
  const visit = (n, fun) => {
    if (!n || typeof n.type !== "string") return;
    if (n.type === "CallExpression" && n.callee.type === "MemberExpression" && n.callee.object.name === "DIALEKT") fun = true;
    if (n.type === "BinaryExpression" && /^[!=]==?$/.test(n.operator)) return;   // a compare: a key
    const s = n.type === "Literal" ? (typeof n.value === "string" ? n.value : null) : n.type === "TemplateElement" ? n.value.cooked : null;
    if (s && /\p{L}/u.test(s) && !/^[a-z0-9_.,:#/ -]*[_.:#/-][a-z0-9_.,:#/ -]*$/.test(s) && !/^[a-z]+$/.test(s) && !/^[A-Z0-9_]+$/.test(s)) out.push({ s: s.trim(), fun, line: n.loc.start.line });
    for (const k of Object.keys(n)) {
      if (k === "loc") continue;
      const v = n[k];
      if (Array.isArray(v)) v.forEach((c) => c && typeof c.type === "string" && visit(c, fun)); else if (v && typeof v.type === "string") visit(v, fun);
    }
  };
  visit(acorn.parse(src, { ecmaVersion: 2022, locations: true, allowHashBang: true }), false);
  return out;
}
const files = () => fs.readdirSync(path.join(ROOT, "docs", "js")).filter((f) => f.endsWith(".js")).map((f) => "docs/js/" + f).concat("docs/app.js").filter((f) => !FUN.test(f));
let cache = null;
const all = () => cache || (cache = files().flatMap((f) => literals(fs.readFileSync(path.join(ROOT, f), "utf8")).map((x) => ({ f, ...x }))));
const text = (s) => s.replace(/<[^>]*>|<[^>]*$|^[^<]*="[^>]*>/g, " ");   // HTML pieces: only the words

test("the dialect rule finds what it must find (and leaves standard words)", () => {
  for (const s of ["Du ä inne", "Kan int'", "Kunde int’ ladda", "Dä gick bra", "Snacka mä truppen", "Välj nån"]) assert.ok(DIALECT.test(s), s);
  for (const s of ["Du är inne", "Kan inte", "Det gick bra", "Välj någon", "en interiör", "Säkert"]) assert.ok(!DIALECT.test(s), s);
});

test("R-51: no dialect in buttons, menus, labels, errors, safety and help texts (fun lines and packs only)", () => {
  const bad = all().filter((x) => !KNOWN.has(x.s) && (x.fun ? HARD : DIALECT).test(text(x.s)) && !/^(Nån|va\?)$/.test(x.s));   // "Nån" = i18n newsAnon, the ticker's unknown person
  assert.deepEqual(bad.map((x) => `${x.f}:${x.line} ${x.s.slice(0, 120)}`), [], "Write standard Swedish: är, inte, det, med, någon, något. A joke goes in a FUN file or in docs/js/dialekt-packs.");
});

test("R-51: the legal and safety pages use standard Swedish", () => {
  for (const f of ["regler.html", "index.html", "qr.html"]) {
    const t = fs.readFileSync(path.join(ROOT, "docs", f), "utf8").replace(/<!--[\s\S]*?-->/g, " ").replace(/^\s*\/\/.*$/gm, " ");
    assert.equal((t.match(HARD) || [null])[0], null, f);
  }
});

test("R-52: one name per thing: the old names are gone from the app texts", () => {
  const bad = [];
  for (const x of all()) {
    if (x.fun || OLD_OK.test(x.s)) continue;
    for (const [re, want] of OLD) if (re.test(text(x.s))) bad.push(`${x.f}:${x.line} "${x.s.slice(0, 90)}" -> ${want}`);
  }
  assert.deepEqual(bad, []);
});

test("R-53: the new fun lines are in the ticker and none is in there twice", () => {
  const rd = (f) => fs.readFileSync(path.join(ROOT, "docs", "js", f), "utf8");
  const src = rd("i18n.js").split("DIALEKT.v(").filter((s) => /^"live\./.test(s)).map((s) => s.split("\n")[0]).join("\n") + rd("news-gt.js") + rd("news-more.js").split("\n").filter((l) => !/k: "friendBeer"/.test(l)).join("\n");
  for (const s of ["”gästgäst”", "41 svarta jackor", "Den har väjningsplikt men inte lust", "sen 1989", "Vi gissar bara", "Uppdraget slutfört"]) assert.ok(src.includes(s), s);
  const lines = [...src.matchAll(/"((?:📺|🎖️|🚕|🧦|🌭|🫎|🐴|💧|🏠|📡|🗺️|🧥) (?:[^"\\]|\\.){12,})"/gu)].map((m) => m[1]);
  const seen = new Set(), twice = lines.filter((s) => (seen.has(s) ? true : (seen.add(s), false)));
  assert.deepEqual(twice, []);
});
