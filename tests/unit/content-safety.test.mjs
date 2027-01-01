// c1content (17 Dec 2026, test wave 2: T01-04, T01-05, T02-05, T03-01/08/09, T12-02/09, T13-02): game card text must keep the
// hard rules (RULES §1.6/§1.7): no text that tells someone to drink or to drink more, no real named people (the owner's name
// leaked into every group's Skämskort deck as white 470), no brands, nothing about children. Hangover and bad-night jokes stay OK.
// Runs the REAL docs/js/dialekt.js + spel-cards.js + forfest-content.js + games-content.js in one vm sandbox and reads every
// card through the content objects (as the app does, dialect Av = the def), and reads every dialect pack value raw.
// c2party (18 Dec 2026, T06-06, T06-08, T06-13, T07-04, T07-08, T08-14, T08-15, T09-07, T09-12, T10-05, T10-13): the same rules also
// run over docs/js/party-content.js (Imposter words, Östra lägret, Hatten, Flocken, Vågen/Radarn, shared lines) and over the dialect
// pack rows that the file still reads (a pack row for a key that the file no longer reads is dead and is not checked).
// It also checks: decks never shrink (the server deals by INDEX) and every card about drinking is in the store-build tag list.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { DOCS } from "./load.mjs";

const JS = path.join(DOCS, "js"), PK = path.join(JS, "dialekt-packs");
const noop = () => {};
function sandbox() {
  const store = {};
  const el = () => ({ appendChild: noop, setAttribute: noop, addEventListener: noop, querySelector: () => null, style: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false } });
  const sb = {
    console, setTimeout: () => 0, clearTimeout: noop, setInterval: () => 0, clearInterval: noop, Promise, JSON, Math, Date, Proxy, Reflect,
    performance: { now: () => 0 }, fetch: () => Promise.reject(new Error("no network in test")), requestAnimationFrame: () => 0,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    document: { readyState: "loading", addEventListener: noop, createElement: el, getElementById: () => null, head: el(), body: el(), querySelector: () => null, querySelectorAll: () => [], documentElement: Object.assign(el(), { lang: "sv" }) },
    addEventListener: noop, removeEventListener: noop, dispatchEvent: noop, CustomEvent: function () {}, navigator: { language: "sv-SE", userAgent: "node" },
    location: { pathname: "/", search: "", href: "http://x/", hostname: "x" }, history: { replaceState: noop },
  };
  sb.window = sb; sb.self = sb; sb.globalThis = sb;
  vm.createContext(sb);
  return sb;
}
const sb = sandbox();
if (!sb.PN) sb.PN = {};   // bquiz: js/spel-quiz.js (Gängkollen fixed facts) writes PN.spelQuiz
["util.js", "lang.js", "dialekt.js", "spel-cards.js", "forfest-content.js", "games-content.js", "spel-quiz.js"].forEach((f) => vm.runInContext(fs.readFileSync(path.join(JS, f), "utf8"), sb, { filename: f }));
const SPEL = sb.SPEL_CARDS, FF = sb.FORFEST_CONTENT, GC = sb.GAMES_CONTENT;

// every text as [id, text]
const texts = [];
function walk(id, x) {
  if (typeof x === "string") { texts.push([id, x]); return; }
  if (!x || typeof x !== "object") return;
  if (x.length != null) { for (let i = 0; i < x.length; i++) walk(id + "." + i, x[i]); return; }
  for (const k of Object.keys(x)) walk(id + "." + k, x[k]);
}
["white", "black", "vem", "aldrig", "hellre"].forEach((d) => walk("spel." + d, SPEL[d]));
Object.keys(FF).filter((k) => k !== "drink" && k !== "nodrink" && k !== "drinkIds").forEach((k) => walk("forfest." + k, FF[k]));   // drink / nodrink = the penalty words the engine swaps in
Object.keys(GC).filter((k) => k !== "missions" && k !== "bingoDrink").forEach((k) => walk("games." + k, GC[k]));
(GC.missions || []).forEach((m) => walk("games.missions." + m[0], m[3]));
walk("quiz.fixed", sb.PN.spelQuiz.texts());   // bquiz (I-164 Wave B): Gängkollen fixed facts (sv + en)
const packs = {};
for (const f of fs.readdirSync(PK).filter((f) => f.endsWith(".js"))) {
  const cap = {}, s2 = { window: { DIALEKT: { register: (n, P) => { cap.P = P; } } }, document: { addEventListener: noop } };
  vm.runInNewContext(fs.readFileSync(path.join(PK, f), "utf8"), s2, { filename: f });
  packs[f] = cap.P || {};
  for (const k of Object.keys(packs[f])) if (/^(spel|forfest|game)\./.test(k) && !/^forfest\.(drink|nodrink)\./.test(k)) walk("pack " + f + " " + k, packs[f][k]);
}

// ---------- the banned list ----------
const L = "\\p{L}\\p{N}_";
const word = (w, flags = "iu") => new RegExp("(?<![" + L + "])(?:" + w + ")(?![" + L + "])", flags);
const start = (w, flags = "iu") => new RegExp("(?<![" + L + "])(?:" + w + ")", flags);   // also compounds: "Spotifylista", "IKEA-byrå"
const WATER = /vatten/i;   // "ta en klunk vatten", "drick vatten": water is always OK
const RULES = [
  // drink rules and "one more" (T01-05, T02-05, T12-02)
  ["drink rule: dricker", word("dricker")],
  ["drink order: drick", word("drick"), WATER],
  ["drink rule: klunk", start("klunk"), WATER],
  ["drink rule: ta en klunk", /ta en klunk/i, WATER],
  ["drink rule: skåla", word("skåla|skålar|skålade|skålat|skålad")],
  ["one more: en till", word("en till")],
  ["one more: ta en till", /ta en till/i],
  ["round buying: bjuder", word("bjuder(?! in)"), WATER],
  // the owner's name (T01-04: white 470 "Anton dricker")
  ["owner name", word("Anton", "u")],
  // minors (T01-04): "barndom" (your own childhood) is fine
  ["minors: barn", new RegExp("(?<![" + L + "])(?:barn(?!dom)\\p{L}*|\\p{L}+barn(?:et|en|ens|ets|s)?)(?![" + L + "])", "iu")],   // not "gubbarna"
  ["minors: unge", word("unge|ungen|ungar|ungarna|ungjävel")],
  ["minors: tonåring", start("tonåring")],
  ["minors: N-åring", /\d+\s*-?\s*åring/i],
  ["minors: konfirmation", start("konfirm")],
  // real named people (T01-04 cards; T06-06 Kändisar list)
  ["real person", word("Ted Gärdestad|Gärdestad|Tomas Ledin|Ledin|Sweet Caroline|Gyllene Tider|Mora-Nisse|Carola|Kent|ABBA|Avicii|Zlatan|Ibrahimović|Thunberg|Zara Larsson|Skarsgård|Björn Borg|Kamprad|Pewdiepie|Robyn|Sarah Sjöström|Duplantis|Peter Forsberg|Astrid Lindgren|Leif GW|Taylor Swift|Beyoncé|Elon Musk|Musk|Obama|Trump|Messi|Ronaldo|Michael Jackson|Elvis|Madonna|Rihanna|Lady Gaga|Kardashian|Bezos|DiCaprio|Brad Pitt|Schwarzenegger|Mr Bean|Ed Sheeran|Zelmerlöw|Loreen|Lundqvist|Benny Andersson", "u")],
  // brands (T01-04)
  ["brand", start("McDonald|Dala-Demokraten|Spotify|TikTok|Snapchat|Discord|Twitch|IKEA|Ikea|Volvo|Triss|Roomba|Facebook|LinkedIn|Liseberg|Instagram|Tinder|Swish|Ramlösa", "u")],
  ["brand", word("Max|SL|ICA|Ica", "u")],
];
function hits(list) {
  const out = [];
  for (const [id, s] of list) for (const [name, re, exempt] of RULES) if (re.test(s) && !(exempt && exempt.test(s))) out.push(name + " | " + id + " | " + s);
  return out;
}

test("content safety: no drink rules, no owner name, no minors, no real people or brands in game cards (all decks + all dialect packs)", () => {
  assert.ok(texts.length > 3000, "read the cards (got " + texts.length + ")");
  const bad = hits(texts);
  assert.deepEqual(bad, [], bad.length + " banned lines:\n" + bad.join("\n"));
});

test("content safety: the banned list itself works (self-check)", () => {
  const sample = [["x", "Notisen \"Anton dricker\" klockan 09"], ["x", "Den som ___ bjuder."], ["x", "En liten gubbe som säger \"en till\""],
    ["x", "Ett onlinespel där en 12-åring förolämpade min mamma"], ["x", "Gåshud av Kent-låtar"], ["x", "En Spotifylista"], ["x", "Ett dagisbarn"]];
  for (const x of sample) assert.ok(hits([x]).length > 0, "not caught: " + x[1]);
  const ok = [["x", "Alla tar en klunk vatten."], ["x", "Korv Stroganoff som smakar barndom"], ["x", "Bakfyllan från helvetet"], ["x", "{name} bjuder in till krogrunda."],
    ["x", "När trumpeten ljuder"], ["x", "Ge en skål i appen"], ["x", "max 3 kort"], ["x", "Vad gör gubbarna i skogen?"]];
  assert.deepEqual(hits(ok), []);
});

test("content safety: decks never shrink (the server and saved 'used' lists refer to card indexes)", () => {
  const MIN = { white: 707, black: 211, vem: 145, aldrig: 165, hellre: 120 };
  for (const d in MIN) assert.ok(SPEL[d].length >= MIN[d], "spel " + d + " has " + SPEL[d].length + " < " + MIN[d]);
  const FMIN = { mest: 52, aldrig: 52, utm: 58, kat: 35, virus: 27, rost: 31, duo: 37, kapten: 23, order: 32 };
  for (const d in FMIN) assert.ok(FF[d].length >= FMIN[d], "forfest " + d + " has " + FF[d].length + " < " + FMIN[d]);
  assert.ok(GC.missions.length >= 129 && GC.bingo.length >= 50, "games missions / bingo shrank");
  for (let i = 0; i < GC.missions.length; i++) assert.equal(GC.missions[i][0], "m" + String(i + 1).padStart(3, "0"), "mission ids stay in order");
});

// ---------- store builds: every card about drinking is tagged (a later lane filters by these tags) ----------
const DW = ["öl\\p{L}*", "\\p{L}*öl", "ÖL!", "drick\\p{L}*", "druck\\p{L}*", "drack", "drink\\p{L}*", "\\p{L}*dricka", "bärs", "full", "fullast", "fylla", "fyllan", "fylle\\p{L}+",
  "bakis\\p{L}*", "\\p{L}*bakfyll\\p{L}*", "shot\\p{L}*", "snaps\\p{L}*", "nubbe\\p{L}*", "sprit\\p{L}*", "hembränt", "\\p{L}*vin", "vinet", "\\p{L}*vinsglas", "bubbel", "champagne", "glögg",
  "cider", "pils\\p{L}*", "lager", "ipa", "whisky", "vodka", "tequila", "punsch", "systembolag\\p{L}*", "systemet", "\\p{L}*krog\\p{L}*", "bar", "baren", "\\p{L}*bartender\\p{L}*", "pub", "puben",
  "skål\\p{L}*", "\\p{L}*skål", "nykter\\p{L}*", "kröken", "bira", "berusad", "påfyllning", "afterwork", "förfest\\p{L}*", "efterfest\\p{L}*", "dörrvakt\\p{L}*", "utekväll\\p{L}*", "drinkar"];
const DRE = new RegExp("(?<![\\p{L}])(" + DW.join("|") + ")(?![\\p{L}])", "giu");
const NOT = /^(pingvin|öland\p{L}*|\p{L}*pöl|mjöl\p{L}*|vin(d|ter|ka|n)\p{L}*|\p{L}*vin(d|ter)\p{L}*|lagerf\p{L}*)$/iu;
const isDrink = (s) => { DRE.lastIndex = 0; let m; while ((m = DRE.exec(s))) if (!NOT.test(m[1])) return true; return false; };
function drinkCards() {   // deck -> Set of indexes whose def text or any dialect variant is about drinking
  const T = {}; const add = (d, i, s) => { if (isDrink(s)) (T[d] = T[d] || new Set()).add(+i); };
  for (const [id, s] of texts) {
    let m;
    if ((m = /^spel\.(white|black|vem|aldrig)\.(\d+)$/.exec(id))) add("spel." + m[1], m[2], s);
    else if ((m = /^spel\.hellre\.(\d+)\.[01]$/.exec(id))) add("spel.hellre", m[1], s);
    else if ((m = /^pack \S+ spel\.(white|black|vem|aldrig)\.(\d+)(\.|$)/.exec(id))) add("spel." + m[1], m[2], s);
    else if ((m = /^pack \S+ spel\.hellre\.(\d+)\.[ab]/.exec(id))) add("spel.hellre", m[1], s);
    else if ((m = /^forfest\.(mest|aldrig|utm|kat|virus|rost|duo|kapten|order)\.(\d+)$/.exec(id))) add("forfest." + m[1], m[2], s);
    else if ((m = /^pack \S+ forfest\.(mest|aldrig|utm|kat|virus|rost|duo|kapten|order)\.(\d+)(\.|$)/.exec(id))) add("forfest." + m[1], m[2], s);
    // bforfest: the new cards (FORFEST_CONTENT.more[type] = [sv, en] pairs) have the ids after the base list
    else if ((m = /^forfest\.more\.(mest|aldrig|utm|kat|virus|rost|duo|kapten|order)\.(\d+)\.[01]$/.exec(id))) add("forfest." + m[1], FF[m[1]].length + +m[2], s);
    else if ((m = /^games\.bingo\.(\d+)$/.exec(id))) add("games.bingo", m[1], s);
    else if ((m = /^pack \S+ game\.bingo\.(\d+)(\.|$)/.exec(id))) add("games.bingo", m[1], s);
  }
  return T;
}

test("store builds: every card about drinking is in the deck's drink tag list (SPEL_CARDS.drink, FORFEST_CONTENT.drinkIds, GAMES_CONTENT.bingoDrink)", () => {
  assert.ok(SPEL.drink && FF.drinkIds && GC.bingoDrink, "tag lists exist");
  const T = drinkCards(), miss = [];
  for (const d of ["white", "black", "vem", "aldrig", "hellre"]) {
    const tag = new Set(SPEL.drink[d] || []);
    for (const i of T["spel." + d] || []) if (!tag.has(i)) miss.push("SPEL_CARDS.drink." + d + " needs " + i);
    for (const i of tag) assert.ok(Number.isInteger(i) && i >= 0 && i < SPEL[d].length, "bad index " + d + " " + i);
  }
  const fid = new Set(FF.drinkIds);
  for (const k of Object.keys(T).filter((k) => k.startsWith("forfest."))) for (const i of T[k]) if (!fid.has(k.slice(8) + ":" + i)) miss.push("FORFEST_CONTENT.drinkIds needs " + k.slice(8) + ":" + i);
  for (const id of fid) { const [t, i] = id.split(":"); assert.ok(FF[t] && +i < FF[t].length + ((FF.more || {})[t] || []).length, "bad forfest id " + id); }
  const bd = new Set(GC.bingoDrink);
  for (const i of T["games.bingo"] || []) if (!bd.has(i)) miss.push("GAMES_CONTENT.bingoDrink needs " + i);
  assert.deepEqual(miss, [], miss.join("\n"));
  for (const i of SPEL.hot.aldrig) assert.ok(i < SPEL.aldrig.length, "hot index " + i);
});


// ---------- c2party: docs/js/party-content.js ----------
const psb = { window: {}, console };
psb.window = psb; psb.DIALEKT = { list: (spec, defs, opt) => { (psb.__rec = psb.__rec || []).push({ spec, defs, opt }); return defs; } };
vm.createContext(psb);
vm.runInContext(fs.readFileSync(path.join(JS, "party-content.js"), "utf8"), psb, { filename: "party-content.js" });
const PC = psb.PARTY_CONTENT;
const ptexts = [];
const pwalk = (id, x) => { const keep = texts.length; walk(id, x); while (texts.length > keep) ptexts.push(texts.pop()); };
pwalk("party.cats", PC.cats.map((c) => [c.name, c.words]));
["survivor", "hatten", "flocken", "vagen"].forEach((k) => pwalk("party." + k, PC[k]));
pwalk("party.lines", PC.lines);
// the pack rows that party-content.js still reads (the key list comes from the DIALEKT.list calls)
const activeKeys = new Set();
for (const { spec, defs, opt } of psb.__rec || []) {
  if (typeof spec === "string") { if (spec.indexOf("{") < 0) activeKeys.add(spec); else for (let i = 0; i < defs.length; i++) activeKeys.add(spec.replace("{i}", i)); }
  else for (const i of Object.keys(spec)) { const k = spec[i]; (Array.isArray(k) ? k.filter((c) => typeof c !== "string").map((c) => c[0]) : [k]).forEach((x) => activeKeys.add(String(x).split("#")[0])); }
}
for (const f of Object.keys(packs)) for (const k of Object.keys(packs[f])) if (activeKeys.has(k)) pwalk("party pack " + f + " " + k, packs[f][k]);

const PARTY_RULES = [
  ["beer joke / drink reward", /skyll på ölen|och en öl|ladda ölen|håll i ölen|och ölen\b|som ölen|bara öl\b|lite öl|bjuda\b/i],
  ["who voted you / revenge (the vote is secret)", /röstade ut dig|hämnden|hämnas/i],
  ["aims at one person (weakest, worst, first to die, target)", /svagaste|sämst story|måltavla|dö först|sämst statsminister|usel soldat|gravsten|sälja ut|ungdomen|fyllot|snålaste|tråkigaste kraften/i],
  ["more real people", word("Carl Larsson|Anders Zorn|Håkan Hellström|Hellström|Veronica Maggio|Lasse Stefanz|Sabaton|Rammstein|Beatles|Nirvana|Darin|Ultima Thule|Dancing Queen|Queen|Kardashian|Pewdiepie|Greta", "u")],
  ["more brands", start("Marabou|Coca-Cola|Pepsi|Burger King|Nike|Adidas|Tesla|Google|Netflix|Lego|Ferrari|Rolex|Gucci|Red Bull|Clas Ohlson|Coop|Postnord|Oatly|Polarbröd|Kalles Kaviar|Fazer|Zalando|Amazon|Disney|Playstation|Nintendo|Husqvarna|Klarna|Ericsson|Electrolux|Samsung|H&M|Kopparbergs|Mora-kniv|Apple|Netto|Willys|Lidl|Hemköp", "u")],
  ["minors: tonår", start("tonår")],
];
function phits(list) {
  const out = [];
  for (const [id, s0] of list) {
    // "Max tre ord" = at most (not the brand); "bjuder på fika" = a coffee, not a round of drinks
    const s = s0.replace(/\bMax(?=\s+(?:\d+|ett|två|tre|fyra|fem|sex)\b)/g, "max").replace(/bjuder(?= på (?:kaffe|fika|brunch|räkmack))/gi, "fixar");
    void s0; for (const [name, re, exempt] of [...RULES, ...PARTY_RULES]) if (re.test(s) && !(exempt && exempt.test(s))) out.push(name + " | " + id + " | " + s0);
  }
  return out;
}
// lane games (1 Jan 2027): the cards of the games on ONE phone (js/op-*.js, js/onephone.js): the same rules
{
  const osb = { window: {}, document: { addEventListener: noop, documentElement: {} }, addEventListener: noop, localStorage: { getItem: () => null, setItem: noop }, setTimeout: noop, clearTimeout: noop, I18N: { lang: "sv" } };
  osb.window = osb; osb.PN = {}; vm.createContext(osb);
  ["spelnu.js", "onephone.js", "op-potatis.js", "op-tjugan-c.js", "op-smyg.js"].forEach((f) => vm.runInContext(fs.readFileSync(path.join(JS, f), "utf8"), osb, { filename: f }));
  const defs = osb.PN.onephone._defs;
  pwalk("op.potatis", [defs.potatis.pure.CATS, defs.potatis.pure.TWISTS]); pwalk("op.tjugan", osb.PN.tjuganCards.map((c) => [c.t, c.own, c.c])); pwalk("op.smyg", defs.smyg.pure.MISSIONS); pwalk("op.tasks", osb.PN.onephone.TASKS);
  assert.ok(ptexts.filter((x) => x[0].startsWith("op.")).length > 800, "the one-phone cards are read");
}

test("content safety (party): no drink rules or beer jokes, no real people or brands, nothing that aims at one person, in party-content.js and the pack rows it reads", () => {
  assert.ok(ptexts.length > 1700, "read the party content (got " + ptexts.length + ")");
  const bad = phits(ptexts);
  assert.deepEqual(bad, [], bad.length + " banned party lines:\n" + bad.join("\n"));
});
test("content safety (party): the party banned list works (self-check)", () => {
  for (const s of ["Förlust. Skyll på ölen.", "Ni vann! Fira med vatten. Och en öl.", "Lova att bjuda någon på en runda", "Kom ihåg vem som röstade ut dig…", "Donald Trump|hår",
    "Zlatan Ibrahimović|fotboll", "Spotify|lyssna", "Vem är lägrets svagaste länk?", "Håkan Hellström|göteborg", "Hämnden serveras kall", "…en till på Ida!"])
    assert.ok(phits([["x", s]]).length > 0, "not caught: " + s);
  assert.deepEqual(phits([["x", "Förlust. Skyll på vädret."], ["x", "Sagofigurer: Pippi Långstrump|häst"], ["x", "Drick vatten och sätt dig."], ["x", "…ytterligare en röst på Ida!"]]), []);
});
test("content safety (party): party decks never shrink (the server deals by index)", () => {
  const MIN = { survivor: 42, hatten: 90, flocken: 83, vagen: 62 };
  for (const d in MIN) assert.ok(PC[d].length >= MIN[d], "party " + d + " has " + PC[d].length + " < " + MIN[d]);
  assert.ok(PC.cats.length >= 15, "party categories shrank");
  for (const c of PC.cats) assert.ok(c.words.length >= 42, "category " + c.id + " has " + c.words.length + " words");
});
test("store builds (party): every party text about drinking is in PARTY_CONTENT.drink (cats = whole categories, words/flocken/hatten/survivor/vagen = indexes)", () => {
  const D = PC.drink; assert.ok(D && Array.isArray(D.cats), "PARTY_CONTENT.drink exists");
  const miss = [], has = (arr, i) => (arr || []).includes(i);
  PC.cats.forEach((c) => { if (D.cats.includes(c.id)) return; c.words.forEach((w, i) => { if (isDrink(w) && !has((D.words || {})[c.id], i)) miss.push("words." + c.id + " needs " + i + " (" + w + ")"); }); });
  ["survivor", "hatten", "flocken", "vagen"].forEach((k) => PC[k].forEach((s, i) => { if (isDrink(String(s)) && !has(D[k], i)) miss.push(k + " needs " + i + " (" + s + ")"); }));
  assert.deepEqual(miss, [], miss.join("\n"));
  for (const id of D.cats) assert.ok(PC.cats.some((c) => c.id === id), "bad drink cat " + id);
});

// ---------- bflock (19 Dec 2026, T09-07/T09-12, T08, T17 4.1): docs/js/party-flocken-q.js (Flocken questions) + docs/js/party-bluffen-q.js
// (Bluffen true facts), new files: the same banned lists, every line about drinks has the tag "a" (store builds leave it out).
const qsb = { window: {}, console }; qsb.window = qsb; vm.createContext(qsb);
["party-flocken-q.js", "party-bluffen-q.js"].forEach((f) => vm.runInContext(fs.readFileSync(path.join(JS, f), "utf8"), qsb, { filename: f }));
const FQ = qsb.PN.partyQ.flocken.q, BQ = qsb.PN.partyQ.bluffen.facts;
const qtexts = [];
FQ.forEach((q, i) => String(q[1]).split("|").forEach((t, j) => { if (!(j === 0 && t === "v")) qtexts.push(["flocken-q." + i, t]); }));
BQ.forEach((f, i) => f.slice(0, 3).forEach((t) => String(t).split(";").forEach((x) => { if (x) qtexts.push(["bluffen-q." + i, x]); })));
test("content safety (bflock): Flocken questions + Bluffen facts keep the banned lists", () => {
  assert.ok(qtexts.length > 400, "read the new content (got " + qtexts.length + ")");
  const bad = phits(qtexts);
  assert.deepEqual(bad, [], bad.length + " banned lines:\n" + bad.join("\n"));
});
test("store builds (bflock): every Flocken question / Bluffen fact about drinks has the tag a", () => {
  const miss = [];
  FQ.forEach((q, i) => { if (isDrink(String(q[1]).replace(/^v\|/, "")) && q[2] !== "a") miss.push("flocken-q " + i + " " + q[1]); });
  BQ.forEach((f, i) => { if (isDrink(f.slice(0, 3).join(" ")) && f[3] !== "a") miss.push("bluffen-q " + i + " " + f[0]); });
  assert.deepEqual(miss, [], miss.join("\n"));
});
test("content shape (bflock): tiers 1-3, Välj ett = 4 choices, a fact has a blank and a truth, sizes never shrink", () => {
  assert.ok(FQ.length >= 175, "flocken-q " + FQ.length);
  assert.ok(BQ.length >= 105, "bluffen-q " + BQ.length);
  FQ.forEach((q, i) => {
    assert.ok([1, 2, 3].includes(q[0]), "tier " + i);
    if (/^v\|/.test(q[1])) assert.equal(q[1].split("|").length, 6, "4 choices " + i);
    assert.ok(q[1].length <= 150, "length " + i);
  });
  BQ.forEach((f, i) => { assert.ok(/___/.test(f[0]) && f[1] && !/\|/.test(f.join("")), "fact " + i); assert.ok(("b|" + f.slice(0, 3).join("|")).length <= 160, "len " + i); });
});
// ---------- bgissa (I-164 Wave B, 19 Dec 2026): docs/js/spel-gissa-cards.js, the new Gissa gänget cards ----------
// The same banned list (drink rules, owner name, minors, real people, brands) + NO drink word at all (the new cards need no
// store tag) + no Vem prompt that aims at one person in a bad way (T02-02/T02-03) + no copy of an old card + the soft list
// (T02-03: old Vem prompts that single out one person) points at real old prompts.
const gsb = sandbox();
vm.runInContext(fs.readFileSync(path.join(JS, "spel-gissa-cards.js"), "utf8"), gsb, { filename: "spel-gissa-cards.js" });
const GG = gsb.PN && gsb.PN.spelGissaCards;
const gtexts = [];
["vem", "aldrig", "hellre"].forEach((d) => { const keep = texts.length; walk("gissa." + d, GG[d]); while (texts.length > keep) gtexts.push(texts.pop()); });
test("content safety (Gissa gänget new cards): no banned words, no drink words, no 'aims at one person', no copies, soft list valid", () => {
  assert.ok(GG && GG.vem.length >= 30 && GG.aldrig.length >= 30 && GG.hellre.length >= 30, "the new decks are there");
  const bad = hits(gtexts);
  assert.deepEqual(bad, [], bad.join("\n"));
  const drink = gtexts.filter(([, s]) => isDrink(s)).map(([id, s]) => id + " | " + s);
  assert.deepEqual(drink, [], "drink words in new cards:\n" + drink.join("\n"));
  const aim = gtexts.filter(([id, s]) => /^gissa\.vem/.test(id) && /sämst|svagast|dö först|dör först|jobbigast|fulast|dummast|tråkigast|snålast|skämmig|\bex\b|förälsk|otrogen|utkastad|åker fast/i.test(s));
  assert.deepEqual(aim, [], "Vem prompts must be kind or neutral");
  assert.ok(GG.vem.every((s) => /^Vem i gänget… .+\?$/.test(s)) && GG.aldrig.every((s) => /^Jag har aldrig .+\.$/.test(s)), "the card shape of each deck");
  assert.ok(GG.hellre.every((p) => Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === "string" && x.length >= 8 && x.length <= 70)), "hellre = [A, B]");
  const norm = (s) => String(s).toLowerCase().replace(/[^a-zåäö0-9 ]/g, "").trim();
  for (const d of ["vem", "aldrig"]) { const old = new Set(SPEL[d].map(norm)); const dup = [...GG[d].filter((s) => old.has(norm(s)))]; assert.deepEqual(dup, [], d + " copies an old card"); }
  const oldH = new Set(SPEL.hellre.map((p) => norm(p.join("|"))));
  assert.deepEqual([...GG.hellre.filter((p) => oldH.has(norm(p.join("|"))))].map(String), [], "hellre copies an old card");
  const all = [].concat(GG.vem, GG.aldrig, GG.hellre.map((p) => p.join("|"))).map(norm);
  assert.equal(new Set(all).size, all.length, "no card twice in the new file");
  assert.equal(GG.soft.vem.length, 12);
  for (const i of GG.soft.vem) assert.ok(/ex |hemlig|sämst|dör först|utkastad|åker fast|förälsk|gubbe|skämmiga/.test(SPEL.vem[i] || ""), "soft.vem " + i + " = " + SPEL.vem[i]);
});
// ---------- bradar (19 Dec 2026, T10-05): docs/js/party-vagen-pairs.js, the Radarn scale pairs (sv + en) ----------
const vsb = { window: {}, console };
vsb.window = vsb;
vm.createContext(vsb);
vm.runInContext(fs.readFileSync(path.join(JS, "party-vagen-pairs.js"), "utf8"), vsb, { filename: "party-vagen-pairs.js" });
const VP = vsb.PN && vsb.PN.vagenPairs;
const vtexts = [];
if (VP) for (const k of Object.keys(VP.pairs)) VP.pairs[k].forEach((x, i) => { vtexts.push(["radarn." + k + "." + i + ".sv", x[0]]); vtexts.push(["radarn." + k + "." + i + ".en", x[1]]); });
test("content safety (Radarn pairs): no drink rules or beer jokes, no real people or brands, nothing that aims at one person, nothing about minors", () => {
  assert.ok(VP && vtexts.length >= 300, "read the Radarn pairs (got " + vtexts.length + ")");
  const bad = phits(vtexts);
  assert.deepEqual(bad, [], bad.length + " banned Radarn lines:\n" + bad.join("\n"));
});
test("store builds (Radarn pairs): every pair about drinking or bars is in a pack of PN.vagenPairs.drinkPacks (left out of store builds)", () => {
  const miss = [];
  for (const k of Object.keys(VP.pairs)) {
    if (VP.drinkPacks.includes(k)) continue;
    VP.pairs[k].forEach((x, i) => { if (isDrink(x[0])) miss.push(k + "." + i + " (" + x[0] + ")"); });
  }
  assert.deepEqual(miss, [], miss.join("\n"));
  for (const id of VP.drinkPacks) assert.ok(VP.pairs[id], "bad drink pack " + id);
});
// ---------- bimp (I-164 Wave B, T06-06/07/08, T17 §4.5): docs/js/party-imposter-words.js (Imposter words + Krogspionen places) ----------
const isb = { window: {}, console };
isb.window = isb;
vm.createContext(isb);
vm.runInContext(fs.readFileSync(path.join(JS, "party-imposter-words.js"), "utf8"), isb, { filename: "party-imposter-words.js" });
const IW = isb.PN && isb.PN.impWords;
const itexts = [];
const iwalk = (id, x) => { const keep = texts.length; walk(id, x); while (texts.length > keep) itexts.push(texts.pop()); };
if (IW) {
  IW.cats.forEach((c) => iwalk("imp." + c.id, [c.sv, c.en, c.words]));
  IW.places.forEach((p, i) => iwalk("imp.places." + i, p[0]));
  iwalk("imp.barRoles", IW.barRoles);
}
test("content safety (imposter words): no drink rules, no real people or brands, nothing about minors, in party-imposter-words.js", () => {
  assert.ok(IW && itexts.length > 600, "read the imposter words (got " + itexts.length + ")");
  const bad = phits(itexts);
  assert.deepEqual(bad, [], bad.length + " banned imposter lines:\n" + bad.join("\n"));
});
test("store builds (imposter words): no word is about drinking; every Krogspionen place about drinking has d = 1", () => {
  const miss = [];
  IW.cats.forEach((c) => c.words.forEach((w, i) => { if (isDrink(w)) miss.push("word " + c.id + "." + i + " (" + w + ")"); }));
  IW.places.forEach((p, i) => { if (isDrink(p[0]) && p[1] !== 1) miss.push("place " + i + " needs d = 1 (" + p[0] + ")"); });
  assert.deepEqual(miss, [], miss.join("\n"));
  assert.ok(IW.places.filter((p) => !p[1]).length >= 16, "a store build keeps 16+ places");
});
