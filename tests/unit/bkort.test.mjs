// bkort (owner I-164 Wave B, ops plan/games/t2 T01): Skämskort. Pure parts of docs/js/spel-kort.js (PN.spelKort): the Swedish
// in the filled sentence (T01-02, T01-06), the moderation check of "Skriv egna kort" (the same rules as 0560 olnu_kort_bad), and
// the text rules of supabase/migrations/0560_kort_reveal.sql. The SQL behaviour runs in supabase/tests/kort-0560.test.sql.
// Old code: every test here fails (PN.spelKort, SPEL_CARDS.cap and 0560 do not exist).
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { DOCS } from "./load.mjs";

const ROOT = path.resolve(DOCS, "..");
const JS = path.join(DOCS, "js");
const noop = () => {};
function sandbox() {
  const el = () => ({ appendChild: noop, setAttribute: noop, addEventListener: noop, querySelector: () => null, style: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false } });
  const sb = { console, setTimeout: () => 0, clearTimeout: noop, setInterval: () => 0, clearInterval: noop, Promise, JSON, Math, Date, Proxy, Reflect,
    performance: { now: () => 0 }, fetch: () => Promise.reject(new Error("no network")), requestAnimationFrame: () => 0,
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop }, sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    document: { readyState: "loading", addEventListener: noop, createElement: el, getElementById: () => null, head: el(), body: el(), querySelector: () => null, querySelectorAll: () => [], documentElement: Object.assign(el(), { lang: "sv" }) },
    addEventListener: noop, removeEventListener: noop, dispatchEvent: noop, CustomEvent: function () {}, navigator: { language: "sv-SE", userAgent: "node" },
    location: { pathname: "/", search: "", href: "http://x/", hostname: "x" }, history: { replaceState: noop } };
  sb.window = sb; sb.self = sb; sb.globalThis = sb;
  vm.createContext(sb);
  return sb;
}
const sb = sandbox();
["util.js", "lang.js", "dialekt.js", "spel-cards.js", "spel-kort.js"].forEach((f) => vm.runInContext(fs.readFileSync(path.join(JS, f), "utf8"), sb, { filename: f }));
const KP = sb.PN && sb.PN.spelKort, CARDS = sb.SPEL_CARDS;
const SQL = fs.readFileSync(path.join(ROOT, "supabase/migrations/0560_kort_reveal.sql"), "utf8");

test("spel-kort.js gives the pure parts (PN.spelKort) and still registers the game", () => {
  assert.ok(KP && typeof KP.fixWhite === "function" && typeof KP.bad === "function" && typeof KP.fillParts === "function", "PN.spelKort missing");
  assert.equal(typeof sb.PN.spelGames.kort, "function");
  assert.equal(KP.OWN, 10000, "own cards start at 10000 (0560: built-in decks are < 5000)");
});

test("T01-02 Swedish: a white card starts in lower case inside a sentence (all first words, not only a fixed list)", () => {
  assert.equal(KP.fixWhite("Mitt nya band handlar om ", "Elgitarr i en fäbod"), "elgitarr i en fäbod");
  assert.equal(KP.fixWhite("Vad gjorde ni? Vi ", "Fel kön på toaletten"), "fel kön på toaletten");
  assert.equal(KP.fixWhite("Jag svarade ", "En stor stark"), "en stor stark");
  assert.equal(KP.fixWhite("Regel nummer ett: ", "Att vakna i ett badkar"), "att vakna i ett badkar");
  // the start of a sentence or a quote keeps its capital
  assert.equal(KP.fixWhite("", "En stor stark"), "En stor stark");
  assert.equal(KP.fixWhite("Klart. ", "En stor stark"), "En stor stark");
  assert.equal(KP.fixWhite("Han skrek: \"", "En stor stark"), "En stor stark");
  // a name keeps its capital: the cap list (keep = true), an inner capital (PintsNow), an acronym
  assert.equal(KP.fixWhite("Kvällens tema: ", "Allsång på Skansen", true), "Allsång på Skansen");
  assert.equal(KP.fixWhite("Det började med ", "PintsNow-appen som avslöjade allt"), "PintsNow-appen som avslöjade allt");
  assert.equal(KP.fixWhite("Det började med ", "SMS från exet"), "SMS från exet");
});

test("T01-02 Swedish: 'Ingen ___', 'mer ___', 'min ___' drop the En/Ett of the card", () => {
  assert.equal(KP.fixWhite("Ny regel: Ingen ", "En krabba i bastun"), "krabba i bastun");
  assert.equal(KP.fixWhite("Festen behöver mer ", "Ett partytält i november"), "partytält i november");
  assert.equal(KP.fixWhite("VEM HAR TAGIT MIN ", "En kebabtallrik"), "kebabtallrik");
  assert.equal(KP.fixWhite("Vi gick utan ", "En jacka"), "en jacka", "'utan' takes an article");
});

test("fillParts: two blanks in order, no blank = the answer follows, empty blanks show _____", () => {
  const t = (p) => p.map((x) => x.t).join("");
  assert.equal(t(KP.fillParts("Först ___, sen ___. Klassisk fredag.", ["Ett gruppfoto", "En kebab"])), "Först ett gruppfoto, sen en kebab. Klassisk fredag.");
  assert.equal(t(KP.fillParts("___ är kvällens tema.", ["En stor stark"])), "En stor stark är kvällens tema.");
  assert.equal(t(KP.fillParts("Vad hände i Sälen?", ["En krabba"])), "Vad hände i Sälen? En krabba");
  assert.equal(t(KP.fillParts("Ingen ___ här.", null)), "Ingen _____ här.");
});

test("T01-02 whole deck: inside a sentence no white card keeps a capital, except the cap list and inner capitals", () => {
  const cap = new Set((CARDS.cap && CARDS.cap.white) || []), bad = [];
  assert.ok(cap.size >= 8, "SPEL_CARDS.cap.white lists the cards that start with a name");
  for (const i of cap) assert.match(String(CARDS.white[i]), /^\p{Lu}/u, "cap " + i + " starts with a capital");
  for (let i = 0; i < CARDS.white.length; i++) {
    const w = String(CARDS.white[i]), out = KP.fixWhite("Jag svarade ", w, cap.has(i)), first = (w.match(/^\S+/) || [""])[0];
    if (/^\p{Lu}/u.test(out) && !cap.has(i) && !/\p{Lu}/u.test(first.slice(1))) bad.push(i + " " + w);
  }
  assert.deepEqual(bad, []);
});

test("T01-02 / T01-06 card text: the 6 'Ingen/mer/min ___' prompts take any card, 4 typos fixed (same index)", () => {
  const B = CARDS.black, W = CARDS.white;
  for (const i of [13, 95, 147, 151, 164, 187]) assert.doesNotMatch(String(B[i]), /(?:^|[\s"])(Ingen|Inga|mer|MIN) ___/u, "black " + i + ": " + B[i]);
  assert.equal(String(W[176]), "Exets nya som är snyggare än jag");
  assert.equal(String(W[317]), "Min underbara dubbelhaka-selfie");
  assert.equal(String(W[435]), "Fiskpinnar och hårt bröd");
  assert.equal(String(W[466]), "Kvällsbingot där alla rutor handlar om mig");
  assert.ok(W.length >= 707 && B.length >= 211, "decks never shrink");
});

// the SAME samples run on the server in supabase/tests/kort-0560.test.sql (olnu_kort_bad)
const OK = [["Oskars dansmoves på Mallis", "w"], ["Det Lisa aldrig erkänner: ___.", "b"], ["Ta en klunk vatten", "w"], ["Korv som smakar barndom", "w"],
  ["Vad gör gubbarna i skogen?", "w"], ["Sju öl och 100 000 kr", "w"], ["Lisa bjuder in till bastu", "w"]];
const NO = [["x", "w", "length"], ["Kort ___ och ___ här", "b", "blanks"], ["Ett ___ kort", "w", "blanks"], ["Kolla www.exempel.se", "w", "link"],
  ["Ring 070-123 45 67", "w", "number"], ["En 12-åring på bussen", "w", "minor"], ["Grannens ungar", "w", "minor"], ["Drick en till", "w", "drink"],
  ["Den som ___ BJUDER", "b", "drink"], ["Din blatte", "w", "slur"], ["En tolvåring", "w", "minor"], ["Mejla mig på oskar@exempel.com", "w", "link"]];
test("Skriv egna kort: the moderation check (length, blanks, links, numbers, minors, drink push, slurs)", () => {
  for (const [t, k] of OK) assert.equal(KP.bad(t, k), null, "OK line stopped: " + t);
  for (const [t, k, why] of NO) assert.equal(KP.bad(t, k), why, "not stopped as " + why + ": " + t);
  assert.equal(KP.norm("  Det   Lisa aldrig erkänner: _____ <b>"), "Det Lisa aldrig erkänner: ___ b", "spaces, the blank and <> are cleaned");
});

test("Skriv egna kort: the app and the server (0560 olnu_kort_bad) stop the same words", () => {
  const js = fs.readFileSync(path.join(JS, "spel-kort.js"), "utf8");
  const n = (s) => s.replace(/\?:/g, "").replace(/\\p\{L\}|\[a-zåäö\]/g, "L").replace(/\\\\/g, "\\");
  // each list from its first word to its end: the app = ")(?![", the server = ")' || e"
  for (const first of ["neger|", "drick|", "barn(?!dom)"]) {
    const i = js.indexOf(first), j = SQL.indexOf(first);
    assert.ok(i > 0 && j > 0, "both have the list " + first);
    assert.equal(n(js.slice(i, js.indexOf(")(?![", i))), n(SQL.slice(j, SQL.indexOf(")' || e", j))), "the same list (" + first + ")");
  }
});

test("0560 SQL text rules: additive, closed helpers, fixed search_path, membership checks, ends with olnu_strip_cr", () => {
  assert.doesNotMatch(SQL, /\b(delete|drop|truncate)\b/i);
  assert.match(SQL.trim(), /select public\.olnu_strip_cr\(\);$/);
  assert.doesNotMatch(SQL, /create or replace function public\.(spel_act|spel_state|spel_open|olnu_spel_view|olnu_spel_round|olnu_spel_auto|olnu_spel_close|olnu_spel_board)\(/,
    "no shared function is replaced");
  const fns = SQL.split(/create or replace function /).slice(1);
  assert.equal(fns.length, 5);
  for (const f of fns) if (/security definer/.test(f.slice(0, 300))) assert.match(f.slice(0, 300), /set search_path = public/, f.slice(0, 60));
  for (const name of ["olnu_kort_info", "olnu_kort_act"]) {
    const f = fns.find((x) => x.startsWith("public." + name + "("));
    assert.match(f, /public\.olnu_uid\(\)/); assert.match(f, /olnu_gp_member\(r\.group_id, v_uid\)/); assert.match(f, /me\.status <> 'in'/); assert.match(f, /olnu_party_lim/);
    assert.match(f, name === "olnu_kort_info" ? /olnu_ub_hidden/ : /return jsonb_build_object\('view', public\.olnu_spel_view\(p_room, v_uid\)\)/, name + " keeps the 0557 block rule (own check / the scrubbed view)");
  }
  assert.match(SQL, /revoke all on table public\.spel_kort_cards from public, anon, authenticated;/);
  assert.match(SQL, /revoke all on table public\.spel_kort_reports from public, anon, authenticated;/);
  assert.match(SQL, /revoke all on function public\.olnu_kort_mix\(uuid\) from public, anon, authenticated;/);
  assert.match(SQL, /revoke all on function public\.olnu_kort_act\(uuid, text, text, jsonb\) from public, anon;/);
  assert.match(SQL, /grant execute on function public\.olnu_kort_info\(uuid\) to authenticated;/);
  assert.match(SQL, /'by', case when v_show/, "the writer of a card shows only after the crown");
});
