// c1content (17 Dec 2026, test wave 2: T01-04, T01-05, T02-05, T03-01/08/09, T12-02/09, T13-02): game card text must keep the
// hard rules (RULES §1.6/§1.7): no text that tells someone to drink or to drink more, no real named people (the owner's name
// leaked into every group's Skämskort deck as white 470), no brands, nothing about children. Hangover and bad-night jokes stay OK.
// Runs the REAL docs/js/dialekt.js + spel-cards.js + forfest-content.js + games-content.js in one vm sandbox and reads every
// card through the content objects (as the app does, dialect Av = the def), and reads every dialect pack value raw.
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
["util.js", "lang.js", "dialekt.js", "spel-cards.js", "forfest-content.js", "games-content.js"].forEach((f) => vm.runInContext(fs.readFileSync(path.join(JS, f), "utf8"), sb, { filename: f }));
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
const NOT = /^(öland\p{L}*|\p{L}*pöl|mjöl\p{L}*|vin(d|ter|ka|n)\p{L}*|\p{L}*vin(d|ter)\p{L}*|lagerf\p{L}*)$/iu;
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
  for (const id of fid) { const [t, i] = id.split(":"); assert.ok(FF[t] && +i < FF[t].length, "bad forfest id " + id); }
  const bd = new Set(GC.bingoDrink);
  for (const i of T["games.bingo"] || []) if (!bd.has(i)) miss.push("GAMES_CONTENT.bingoDrink needs " + i);
  assert.deepEqual(miss, [], miss.join("\n"));
  for (const i of SPEL.hot.aldrig) assert.ok(i < SPEL.aldrig.length, "hot index " + i);
});
