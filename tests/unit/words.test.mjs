// R15 (1 Jan 2027): word rules for EVERY text of the app (RULES §1.6 / §1.7): the LIVE ticker, toasts, profile, medals, all dialect packs.
// content-safety.test.mjs does the same for the game cards; those files are left out here.
//   1. a stranger never has a number of drinks in the ticker (real js/news.js build + the templates + the packs)
//   2. nobody is teased because the glass is not beer      3. no text pushes the next drink
//   4. facts: lillördag is Wednesday, the words over the Vasaloppet finish ...      5. wrong Swedish that came back more than one time
// A new bad line = one row in RULES, with the line itself as the sample (the self-check proves that the row catches it).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DOCS, loadScript } from "./load.mjs";

const JS = path.join(DOCS, "js"), PK = path.join(JS, "dialekt-packs");
const read = (p) => fs.readFileSync(p, "utf8");

// ---------- every string of js/*.js and the packs, as [place, text] ----------
const GAMES = /^(party|spel|forfest-content|games-content)/;   // content-safety.test.mjs reads these
// The jokes about other drinks: the code does not read them any more (js/drinks.js has the words; test below). Dead text, not shown.
const DEAD_ROW = /k: "(?:sidetrack|meSidetrack|anonSidetrack)/, DEAD_KEY = /^(?:live\.(?:me|anon)?sidetrack|drink\.|side\.)/i;
function strings() {
  const out = [];
  const one = (file, name, pack) => {
    let key = "";
    read(file).split("\n").forEach((l, i) => {
      const k = pack && /^\s{0,2}"([^"]+)":/.exec(l);
      if (k) key = k[1];
      if (/^\s*(\/\/|\*|\/\*)/.test(l) || (pack ? DEAD_KEY.test(key) : DEAD_ROW.test(l))) return;
      for (const m of l.matchAll(/"((?:[^"\\]|\\.)*)"/g)) if (m[1].length > 6) out.push([name + ":" + (i + 1), m[1]]);
    });
  };
  for (const f of fs.readdirSync(JS).filter((f) => f.endsWith(".js") && !GAMES.test(f))) one(path.join(JS, f), f, false);
  for (const f of fs.readdirSync(PK).filter((f) => f.endsWith(".js") && !f.endsWith("-lek.js"))) one(path.join(PK, f), f, true);
  return out;
}

// ---------- the rules: [name, test, a real line that was in the app] ----------
const rx = (re) => (s) => re.test(s);
const RULES = [
  // nobody is teased because the glass is not beer
  ["tease: soda", rx(/beställt en (?:fanta|läsk)[^"]*utredning|ordered a fanta/i), "📺 Hemlig källa: nån har beställt en Fanta. Utredning pågår."],
  ["tease: cider", rx(/cider räknas int|ta en cider\. svaret var/i), "📺 Ölguden svarar på tittarfrågor: Nej, cider räknas int'."],
  ["tease: only beer is right", rx(/resten (?:är|ä) bara dryck/i), "📺 Ölguden har en enda regel: öl ä öl. Resten ä bara dryck."],
  // no push for the next drink
  ["push: order a beer", rx(/beställ en öl|det öl som gäller/i), "🚨 Du har infiltrerat {bar}. Smält in. Beställ en öl."],
  ["push: a task for each beer", rx(/vid varje öl(?!\p{L})/iu), "🎖️ Du har tagit {bar}. Rapportera läget vid varje öl."],
  ["push: the glass / the tap waits", rx(/glaset väntar|\{b\}\. ölen väntar|kranen kan int(?:e|'|’) vänta/i), "🎖️ Order till {group}: mönstra! Kranen kan int' vänta för evigt."],
  ["push: drink what is left", rx(/ingen öl ska stå|rekommendation: en kall/i), "🎖️ Ölguden har talat: ingen öl ska stå bortglömd ikväll."],
  ["push: one more", rx(/uppdraget: en till|mission: one more|nästa (?:är|ä) en öl|next one is a beer/i), "Uppdraget: en till. Sen hem. Kanske."],
  ["push: it is never the last one", rx(/blir int(?:e|'|’) den sista|nån sa \\"bara en öl/i), "📺 BREAKING: nån har sagt \\\"en sista\\\". Det blir int' den sista."],
  ["push: the button starts the night", rx(/måste trycka på knappen\.|en enda knapptryckning|ta på jackan, kör/i), "🚨 {group} ä kvar på basen. Tryck på knappen, ta på jackan, kör."],
  ["push: hurry, the shop closes", rx(/hinner alla\?|ölen du ska dricka/i), "{tid} tills Systembolaget stänger. Köerna växer. Hinner alla?"],
  ["push: buy a round", rx(/bjud på en runda|rundan (?:är|ä) räddad|bjuder väl på nästa|buys a round/i), "👑 Segern är din. Bjud på en runda, kanske?"],
  ["push: a skill, a roll or a quest for drinking", rx(/dryckesegenskap|törstslaget|släck törsten|minuter mellan ölen|första modiga soldaten/i), "🎲 Du slog en naturlig 20 på törstslaget!"],
  ["push: the next round", rx(/till baren, marsch|köper rundan\. utför|gänget (?:är|ä) törstigt|får la ta första rundan/i), "{n} – fram med Swishen! Gänget är törstigt."],
  ["push: a beer as the prize for coming along", rx(/följer m(?:ed|ä) får en kall/i), "📅 Ska på {titel} {nar} ({plats}). Den som följer med får en kall."],
  ["push: a prize for the most drinks", rx(/(?<!\p{L})TÖRSTIGAST(?!\p{L})/u), "TÖRSTIGAST"],
  ["untrue: the drink of a named friend", rx(/\{name\}.*(?:törstig ut|torr strupe|beställt en stor stark)|\{name\} beställt första rundan/i), "📺 {name} har gått in på {bar} och beställt en stor stark. Klassiker."],
  ["push: moderation, but not tonight", rx(/lagom (?:är|ä) bäst\. fast/i), "Lagom ä bäst. Fast int' ikväll."],
  ["push (en)", rx(/time to start\?|only the strongest|best beer is the one/i), "🌙 It is 2 o'clock. Only the strongest are left."],
  // facts
  ["fact: lillördag is Wednesday", (s) => /torsdag/i.test(s) && /lillördag/i.test(s) && !/i går|bestämt/i.test(s), "📅 Torsdag. Lillördag, säger kartan. Kartan har rätt."],
  ["fact: 'I fäders spår för framtids segrar'", rx(/framtida segrar|fädrens spår/i), "📺 I fädrens spår för framtids segrar, står det i Vasaloppets mål."],
  ["fact: the Falun mine closed in 1992", rx(/gruva har varit öppen sen/i), "📺 Falu gruva har varit öppen sen 1200-talet."],
  ["a joke that the dialect layer breaks (ä → är → ä)", rx(/(?:är|ä) betyder (?:är|ä)(?!\p{L})/iu), "📺 Dalmålsskolan, lektion 1: är betyder är. Lektion 2: inte betyder inte."],
  // Swedish
  ["sv: lillördag has 2 l", rx(/lilllördag/i), "🤔 Onsdag… Lilllördag? Med frågetecken."],
  ["sv: en röstskål", rx(/(?<!\p{L})ett röstskål/iu), "🎙️ {name} har skickat ett röstskål."],
  ["sv: inget krångel", rx(/ingen krångel/i), "🍺 Lager. Ingen krångel, bara öl."],
  ["sv: lövet var format", rx(/lövet var formad/i), "🍂 Lövet var formad som en ölsejdel."],
  ["sv: pappershatt", rx(/papperhatt/i), "🦞 Du fick en papperhatt."],
  ["sv: klockan är jämn", rx(/för att det (?:är|ä) timme/i), "Eller för att det är timme."],
  ["sv: a space before %", rx(/\{p\}%/), "☀️ Ölprognos för {stad}: {n} ute, risk för kaos {p}%."],
];
const hits = (list) => list.flatMap(([id, s]) => RULES.filter((r) => r[1](s)).map((r) => r[0] + " | " + id + " | " + s));

test("words: no tease, no push for the next drink, right facts, right Swedish (all js files + all dialect packs)", () => {
  const all = strings();
  assert.ok(all.length > 15000, "read the texts (got " + all.length + ")");
  const bad = hits(all);
  assert.deepEqual(bad, [], bad.length + " bad lines:\n" + bad.join("\n"));
});
test("words: each rule catches the line that it was made for (self-check)", () => {
  for (const r of RULES) assert.ok(r[1](r[2]), r[0] + " does not catch: " + r[2]);
});
test("words: good lines pass (self-check)", () => {
  const ok = ["📅 Torsdag. Lillördag var i går. Kartan försov sig.", "📅 Torsdag. Glenn har bestämt att det ä lillördag. Ingen säger emot Glenn.", "📅 Onsdag. Lillördag på Söder.",
    "📺 Hemlig källa: nån har beställt en läsk. Det är kvällens chaufför. Applåder.", "🏠 {name} har tryckt på knappen. Kvällens viktigaste tryck.", "Dalarnas ölskål"];
  assert.deepEqual(hits(ok.map((s) => ["x", s])), []);
});

// ---------- 1. a stranger never has a number ----------
test("ticker: news.js writes no number of drinks for a stranger, also when a template asks for it", () => {
  const U = loadScript("js/util.js").U;
  const bar = { id: "b1", name: "Pitchers", lat: 60.15, lng: 15.19 };
  const beers = [7, 8, 9].map((n, i) => ({ id: "s" + i, lat: 60.15, lng: 15.19 + i / 1e5, beer_count: n, created_at: "2027-01-02T19:00:00Z", precise: true }));
  const lone = [{ id: "s9", lat: 60.2, lng: 15.3, beer_count: 3, created_at: "2027-01-02T19:00:00Z" }];
  const news = [{ k: "barStranger", f: (d) => "STRANGER " + d.anon + " " + d.bar + " " + (d.n == null ? "" : "N" + d.n) }, { k: "anon", f: (d) => "LONE " + d.stad + " " + (d.n == null ? "" : "N" + d.n) }];
  const W = loadScript("js/news.js", { U, I18N: { lang: "sv", t: (k) => (k === "news" ? news : k === "newsAnon" ? ["Nån"] : k) },
    BARS: { assign: () => ({ perBar: { b1: { bar, beers } } }), byId: () => bar, describe: () => ({ kind: "at", name: bar.name }) }, CITIES: { nearest: () => ({ name: "Ludvika" }) } });
  let seen = 0;
  for (let i = 0; i < 40; i++) {
    const out = W.NEWS.build(beers.concat(lone), { center: { lat: 60.15, lng: 15.19 }, now: new Date("2027-01-02T20:00:00Z") }).map((x) => x.text);
    seen += out.filter((t) => /STRANGER|LONE/.test(t)).length;
    for (const t of out) assert.ok(!/N\d/.test(t), "a number of a stranger in the ticker: " + t);
  }
  assert.ok(seen > 0, "the stranger lines still show (without a number)");
});
test("ticker: the lines about a stranger have no number in them (sv, en, all packs)", () => {
  const DIALEKT = { v: (k, i, v, def) => String(def).replace(/\{(\w+)\}/g, (m, x) => (v && v[x] != null ? v[x] : "")), list: (k, a) => a, t: (k) => k };
  for (const lang of ["sv", "en"]) {
    const W = loadScript("js/i18n.js", { DIALEKT, I18N: { lang } });
    const rows = W.I18N.t("news").filter((x) => x.k === "barStranger" || x.k === "anon");
    assert.ok(rows.length >= 2, lang + ": rows found");
    for (const r of rows) {
      const s = r.f({ anon: "Nån", bar: "Pitchers", stad: "Ludvika", n: 7 });
      assert.ok(!/\d|undefined|öl nr|beer no/.test(s), lang + ": " + s);
    }
  }
  for (const f of fs.readdirSync(PK).filter((f) => f.endsWith(".js"))) {
    let key = "";
    for (const l of read(path.join(PK, f)).split("\n")) {
      const k = /^\s{0,2}"([^"]+)":/.exec(l); if (k) key = k[1];
      if (key === "live.barStranger" || key === "live.anon") assert.ok(!/\{n\}/.test(l), f + " " + key + ": " + l.trim());
    }
  }
});
// Lane pages, 1 Jan 2027: the long newspaper (timeline + awards per person, `_storyModel`) is gone: it told who was where and when. So no award at all now.
test("group paper: no award for the most drinks, no award for one person at all", () => {
  const U = loadScript("js/util.js").U, I18N = { lang: "sv", t: (k) => k, L: (x) => x }, DIALEKT = { v: (k, i, v, def) => String(def), list: (k, a) => a, t: (k) => k };
  const GANG_CONTENT = loadScript("js/gang-content.js", { DIALEKT, I18N }).GANG_CONTENT, G = loadScript("js/gang.js", { U, I18N, DIALEKT, GANG_CONTENT, APP: {} }).GANG;
  assert.equal(G._storyModel, undefined, "the long paper with its awards is back"); assert.equal(GANG_CONTENT.story, undefined, "its texts are back");
  const night = { night: "2027-01-02T04:00:00Z", group_name: "Gänget", town: "Ludvika", out_n: 3,
    members: [["Kim", 7], ["Lo", 2], ["Bo", 1]].map(([name, drinks]) => ({ name, out: true, drinks, bars: 1, bar_names: ["Pitchers"], skal: 2 })) };
  const m = G._paperModel(night, { id: "g1", name: "Gänget" }), t = [m.big].concat(m.small).join(" | ");
  assert.ok(m.big && !/drycker|törstig|undefined/i.test(t) && !/\b(Kim|Lo|Bo)\b/i.test(t) && !/\b7\b/.test(t), t);
});
test("ticker: the jokes about other drinks stay unused", () => {
  const src = read(path.join(JS, "news.js"));
  assert.ok(!/add\(\s*"(?:sidetrack|meSidetrack|anonSidetrack)/.test(src), "news.js adds a sidetrack line again");
});

test("we promise only what is true: a push can come at night (quiet hours are off at first), and a report is read by one man", () => {
  for (const f of ["push.js", "firstnight.js"]) assert.ok(!/Aldrig mitt i natten|Never in the middle of the night/.test(fs.readFileSync(path.join(DOCS, "js", f), "utf8")), f);
  for (const f of ["js/safety.js", "regler.html"]) assert.ok(!/inom 24 timmar/.test(fs.readFileSync(path.join(DOCS, f), "utf8")), f);
});

test("an icon is drawn, never written: no text: \"<svg …\" (1 January: a row of events showed the code of its icon)", () => {
  const bad = [];
  for (const f of fs.readdirSync(JS)) if (f.endsWith(".js")) read(path.join(JS, f)).split("\n").forEach((l, i) => { if (/\btext: *(?:[^,{}]*\+ *)?(?:pni|icon|P\.svg|PNI\.svg)\(|\btext: *ICON\b|textContent *= *(?:pni|icon|P\.svg|(?:window\.)?PNI\.svg)\(/.test(l)) bad.push(f + ":" + (i + 1)); });
  assert.deepEqual(bad, []);
});
