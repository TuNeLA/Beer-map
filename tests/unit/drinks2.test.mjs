// Lane drinks2 (2 Jan 2027): what the reader "drinks" and the owner (I-192) found. Each test is red on the code of 03934aa1.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { DOCS, functionSource } from "./load.mjs";
import { world } from "./drinks-world.mjs";
const rd = (f) => fs.readFileSync(path.join(DOCS, f), "utf8");
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/* ---------- the pause: the time can be read at every level of the glass (owner I-192, reader drinks-g) ---------- */
test("the time on the glass: the drink is deeper behind the figures while its light edge passes them, and only then", () => {
  const src = rd("js/app-beer.js"), deep = vm.runInNewContext("(" + functionSource(src, "deepAt") + ")");
  assert.deepEqual(["14.0%", "36.0%", "38.5%", "41.0%", "50.0%", "62.0%", "69.0%", "90.0%"].map((f) => deep(f)), ["0.00", "0.00", "0.50", "1.00", "1.00", "1.00", "0.50", "0.30"]);
  assert.match(functionSource(src, "tickCooldown"), /setProperty\("--deep", deepAt\(fillAt\(left\)\)\)/);
  const css = rd("drinks.css").replace(/\/\*[\s\S]*?\*\//g, ""), rule = css.match(/#btn-beer\.cooldown:not\(\.undo\)::before\{([^}]*)\}/)[1];
  assert.match(rule, /opacity:var\(--deep,0\)/); assert.match(rule, /var\(--kd\)[^;]*var\(--fill,0%\)[^;]*transparent/, "only where there is drink"); assert.match(rule, /mask:radial-gradient/);
});
test("the time on the glass: cream on the deep colour of each drink >= 4.5:1", () => {
  const all = rd("drinks.css") + rd("season.css") + rd("styles.css"), hex = (n) => all.match(new RegExp(n + ":\\s*(#[0-9a-f]{6})", "i"))[1], foam = hex("--foam");
  for (const n of ["--mk-ol-d", "--mk-cider-d", "--mk-vin-d", "--mk-drink-d", "--ss-glogg-deep"]) { assert.ok(ratio(foam, hex(n)) >= 4.5, n + " " + ratio(foam, hex(n))); assert.ok(all.includes("--kd:var(" + n + ")"), n + " is used"); }
});
test("the time on the glass: the dark edge lies under ALL figures (each figure had its own stroke, and it cut a piece out of the one before it)", () => {
  const html = vm.runInNewContext("(" + functionSource(rd("js/app-beer.js"), "timeHTML") + ")", { U: { esc: (s) => s } })("5:23");
  assert.equal(html.replace(/<[^>]+>/g, ""), "5:23", "a screen reader and the tests read the time one time"); assert.deepEqual([...html.matchAll(/data-c="(.)"/g)].map((m) => m[1]), ["5", ":", "2", "3"]);
  const css = rd("beerui.css"); assert.match(css, /\.bt-t>span::before\{content:attr\(data-c\);[^}]*z-index:-1;[^}]*text-shadow:var\(--bu-edge-t\)/); assert.doesNotMatch(css, /#btn-beer\.cooldown:not\(\.undo\) #beer-label\{[^}]*text-stroke/);
});

test("a tap on the clock: only the time and the water, each time; no other question stands over it (before: three sentences, and a second box 'Bytt till La Parma?')", async () => {
  const w = world(); w.btn.classList.add("cooldown"); w.beerLeft = 462000; await w.press(); assert.equal(w.toasts[0], "Paus till 20:07."); assert.equal(w.last.action.label, "Ett glas vatten"); await w.go(9000); await w.press(); assert.equal(w.toasts.length, 2); assert.match(w.toasts[1], /^Paus till \d\d:\d\d\.$/);
  assert.match(rd("drinks.css"), /#toasts:has\(>\[data-id="wait"\]\)>\[data-id="ac-sug"\]\{display:none\}/); assert.match(rd("js/autoci.js"), /toastEl\(swap \? "Bytt till " \+ n \+ "\?" : "Är du på " \+ n \+ "\?", "ac-sug"\)/, "the id of that question");
});

/* ---------- the picture that one sends, page 2 of the report, "Ditt 2026": no strangers (reader pages-c) ---------- */
const at = (h, m) => new Date(Date.UTC(2027, 0, h >= 12 ? 15 : 16, h - 1, m)).toISOString();
// the real js/after2.js (and js/yearstory.js) with people that one can count: each drawn person says who it is
function report(o = {}) {
  const w = { localStorage: { getItem: () => null, setItem() {} }, location: { search: "", href: "http://x/", pathname: "/", hash: "" }, navigator: {}, history: { state: null }, console, Intl, Date, setTimeout, clearTimeout, URL, URLSearchParams, document: { addEventListener() {}, documentElement: { lang: "sv" } }, addEventListener() {} };
  w.window = w; const names = o.names || ["Anton", "Oskar", "Ida", "Lisa"], spec = (n) => ({ who: n });
  w.PN = { mod() {}, pnav: { col: () => 0, html: () => "" }, figure: { svg: (a) => `<svg viewBox="0 -14 200 214">[${a.who || "shape"}]</svg>`, blank: (x) => `<svg viewBox="0 -14 200 214">[blank ${x.letter}]</svg>` } };
  w.AVATAR = { me: () => ({ spec: spec("Anton") }), lookup: (k) => { const n = k.split("|")[3].replace("k-", ""); return n === "undefined" || (o.bare || []).includes(n) ? null : { a: spec(n) }; } };
  const c = vm.createContext(w); let txt = rd("js/after-content.js"); txt = txt.slice(txt.indexOf("/* lane:after A2 (10 Nov)")); vm.runInContext(txt, c); ["js/wedid.js", "js/after2.js", "js/yearstory.js"].forEach((f) => vm.runInContext(rd(f), c, { filename: f }));
  const P = { lat: 60.15, lng: 15.18, bar_id: "l", name: "La Parma" }, night = { v: 1, night: at(4, 0), evening: "2027-01-15", group: { id: "g1", name: "Ludvika Lager" }, groups: [], ghost_me: !!o.ghost,
    people: names.filter((n) => !(o.ghost && n === "Anton")).map((n, i) => ({ k: "k-" + n, name: n, is_me: n === "Anton", first_at: at(21, i), last_at: at(0, 10), bars: 1, home_at: at(1, 0), skal: 1, out: true })), stops: names.map((n, i) => Object.assign({ k: "k-" + n, at: at(22, i) }, P)), homes: [], prev: null };
  return { A: w.AFTER2, m: w.AFTER2._model(night), year: w.PN.yearStory };
}
const who = (figs) => Array.from(figs, (f) => (f.s || f).match(/\[(.*?)\]/)[1]);
test("the picture for the group chat: our own characters, I in the middle, each one time (before: four ready-made strangers in the dark)", () => {
  const { A, m } = report(), x = A._picFor(m, m.cards.length - 1, { places: true, to: "group" });
  assert.deepEqual(who(x.figs), ["Oskar", "Ida", "Anton", "Lisa"]); assert.ok(Array.from(x.figs).every((f) => !f.ink), "nobody is a shadow");
});
test("the picture for an other app: only I have a face, the others are shapes, as many as we were; also from the button on the page; Spökläge = I am not there either", () => {
  const { A, m } = report(); for (const o of [{ places: true }, { places: true, to: "other" }, undefined]) { const x = A._picFor(m, m.cards.length - 1, o); assert.deepEqual(who(x.figs), ["shape", "shape", "Anton", "shape"]); assert.deepEqual(Array.from(x.figs, (f) => !!f.ink), [true, true, false, true]); }
  const g = report({ ghost: true }); assert.deepEqual(who(g.A._picFor(g.m, g.m.cards.length - 1, { places: true }).figs), ["shape", "shape", "shape"]);
  assert.match(functionSource(rd("js/after2.js"), "shadow"), /"source-in"/, "a shape is one flat colour: no face can be seen in it"); assert.doesNotMatch(rd("js/after2.js") + rd("js/yearstory.js") + rd("after2.css"), /crowd\(|looks\.PEOPLE|a2-dark/, "the ready-made people are gone");
});
test("page 2 'Här var ni samlade': everybody who was out, as on the first page, so it never tells who was at which place", () => {
  const { A, m } = report({ names: ["Anton", "Oskar", "Ida", "Lisa", "Maja", "Elin", "Robban"] }), html = A._card(m.cards.find((c) => c.type === "we"), m), l = [...html.matchAll(/\[(\w+)\]/g)].map((x) => x[1]);
  assert.equal(l.length, 7); assert.deepEqual([...l].sort(), ["Anton", "Elin", "Ida", "Lisa", "Maja", "Oskar", "Robban"]); assert.equal(l.indexOf("Anton"), 5, "the middle of the front row"); assert.equal((html.match(/a2-figs/g) || []).length, 2, "two rows");
});
test("'Ditt 2026': my real friends stand beside me, two on each page; no friends = I stand alone; who has no character has the letter", () => {
  const all = (l, bare = []) => ({ n: Object.fromEntries(l.map((n) => [n, 1])), byName: Object.fromEntries(l.filter((n) => !bare.includes(n)).map((n) => [n, { name: n, a: { who: n } }])) });   // = the answer of AVATAR.forFriends()
  const f = (o, at) => [...(({ A }) => { A.art.know(all(o.friends, o.bare)); return A.art.friends(at); })(report(o)).matchAll(/\[(.*?)\]/g)].map((x) => x[1]);
  const four = { friends: ["Oskar", "Ida", "Lisa", "Maja"], bare: ["Maja"] }; assert.deepEqual([f(four, 0), f(four, 2)], [["Oskar", "Ida"], ["Lisa", "blank M"]]); assert.deepEqual(f({ friends: ["Oskar"] }, 2), ["Oskar"]); assert.deepEqual(f({ friends: [] }, 0), []);
  const w = report().year.pages({ kind: "year", from: "2026-01-01", nights: 9, skal_given: 3, skal_got: 1, fav_bar_id: "p", fav_bar_name: "Pitchers", fav_bar_nights: 4, bars: 2 }); assert.deepEqual(Array.from(w.cards, (c) => c.friends | 0).filter(Boolean), [1, 3]);
});
test("the share sheet says where the picture goes; a chat that does not answer never gives the picture with my friends to an other app", () => {
  const s = rd("js/after2.js"), send = functionSource(s, "sendShare"); assert.match(s, /data-a2="to" data-k=/); assert.match(functionSource(s, "closeShare"), /opt\.to = ""/); assert.equal((send.match(/deliver\(/g) || []).length, 2, "only the two buttons of 'Andra appar'");
});

/* ---------- the games (reader games-a, games-b, games-h) ---------- */
function nu(store = {}, here = []) {   // the real js/spelnu.js with a phone that knows little
  const got = [], w = { localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } }, navigator: { onLine: true }, document: { createElement: () => ({ setAttribute() {}, addEventListener() {}, appendChild() {} }), createTextNode: (t) => t }, console, Date, JSON, Math, Promise, setTimeout, clearTimeout };
  w.window = w; w.PN = { mod() {} }; w.FORFEST = { open: (g, o) => got.push(o) }; vm.runInContext(rd("js/spelnu.js"), vm.createContext(w), { filename: "spelnu.js" });
  w.SPELNU.init({ getName: () => "Anton", beers: () => [{ name: "Lisa", is_friend: true }, { name: "Ida", is_friend: true }, { name: "Okänd", is_friend: false }], checkins: () => (here[0] && here[0].bar_id ? here : here.length ? [{ is_mine: true, bar_id: "p", created_at: new Date().toISOString() }, ...here.map((n) => ({ is_friend: true, bar_id: "p", name: n, created_at: new Date().toISOString() }))] : []) });
  return { S: w.SPELNU, store, got, play: () => { w.SPELNU.play("forfest", { settle: (cb) => cb() }); return JSON.parse(JSON.stringify(got.at(-1))); } };
}
test("Förfest from 'Spela nu' never opens the old form with a grey button: names = a card, a known number = animals, nothing known = one question", () => {
  assert.deepEqual(nu({}, ["Lisa"]).play(), { now: ["Anton", "Lisa"] });
  const x = nu(); assert.deepEqual(x.play(), { ask: true }); x.S.setTable(4); assert.deepEqual(x.play(), { now: ["Räven", "Ugglan", "Björnen", "Grodan"], animals: true });
  assert.deepEqual(JSON.parse(x.store["olnu.op"]).table, { n: 4, names: null }, "the other games on one phone know the number too"); assert.match(rd("js/onephone.js"), /var ANIMALS = PN\.spelnu\.ANIMALS;/, "one list of animals");
});
test("Förfest with animals: the first card says who is who; the button in the form is never grey because of people", () => {
  const src = rd("js/forfest.js"), sv = src.slice(src.indexOf("sv: {"), src.indexOf("en: {")), word = (k) => sv.match(new RegExp("\\b" + k + ': "([^"]*)"'))[1];
  const seats = vm.runInNewContext("(" + functionSource(src, "seats") + ")", { T: (k, a, b) => word(k).replace("{0}", a).replace("{1}", b) });
  assert.equal(seats(["Räven", "Ugglan", "Björnen", "Grodan"]), "Räven håller telefonen. Till vänster sitter Ugglan, sen Björnen och Grodan."); assert.equal(seats(["Räven", "Ugglan", "Björnen"]), "Räven håller telefonen. Till vänster sitter Ugglan, sen Björnen."); assert.equal(seats(["Räven", "Ugglan"]), "Räven håller telefonen. Till vänster sitter Ugglan.");
  assert.match(functionSource(src, "goSec"), /active\(\)\.length < 2 && window\.PN && window\.PN\.spelnu\) \{[^}]*renderHowMany\(\)/s); assert.match(functionSource(src, "seatNow"), /seats\(names\)/);
  assert.match(functionSource(src, "formAgain"), /querySelector\("\.ff-modes"\)\) renderStart\(\)/, "a file that comes late never puts the form over the question"); assert.doesNotMatch(functionSource(src, "ensureContent"), /renderStart/);
});
test("no game has the pack 'Klassiskt · Ta en klunk'; who had it gets the tasks without drinks", () => {
  for (const f of ["js/spel.js", "js/forfest-content.js", "js/dialekt-packs/sv-neutral.js"]) assert.doesNotMatch(rd(f), /Klassiskt"|"tar en klunk"|"Ta en klunk|forfest\.drink\./, f);
  const s = rd("js/spel.js"), P = vm.runInNewContext("(function () { var PACKS = " + s.match(/var PACKS = (\{[\s\S]*?\n {2}\});/)[1] + "; " + s.match(/var PACK_ORDER = .*/)[0] + "\n" + ["packIds", "packOk"].map((n) => functionSource(s, n)).join("\n") + " return { ids: packIds(), ok: packOk, all: PACKS }; })()");
  assert.deepEqual(Array.from(P.ids), ["utm", "skal", "streck"]); assert.equal(P.ok("klunk"), "utm"); assert.equal(Object.keys(P.all).length, 3);
});
test("Min kväll: my evening stands right under my answer and over the games; one game + 'Fler spel' (all games), not six loud buttons and a row that opens my groups", () => {
  const f = functionSource(rd("js/pnikv.js"), "fill"), at = (s) => { const i = f.indexOf(s); assert.ok(i > 0, s); return i; };
  assert.ok(at('"pn-vis-note pn-ikm-note"') < at("if (eve) box.appendChild(eve)") && at("if (eve) box.appendChild(eve)") < at('"Ta dig hem"') && at('"Ta dig hem"') < at('"Hämta mig"') && at('"Hämta mig"') < at('"Jag kör ikväll"') && at('"Jag kör ikväll"') < at("GI.ikvRow"), "the order of the page");
  const s = rd("js/spelnu.js"), b = functionSource(s, "box"); assert.match(b, /if \(o && o\.hub\) kids\.push\(el\("div", \{ class: "sn-chips"/); assert.match(b, /sn-more[^}]*"Fler spel"[^}]*playRoom\(\)/); assert.match(functionSource(s, "tile"), /else r\.remove\(\)/); assert.match(functionSource(s, "hub"), /p\.k === "one" && ways && ways\[p\.id\]/, "the tile on the page with all games starts at once: never Imposter, which asks first");
  const u = rd("js/spel-ui.js"); assert.match(functionSource(u, "renderHub"), /gm\.id === "imposter"\) return/); assert.match(functionSource(u, "twoWays"), /"En telefon"[\s\S]*"Allas telefoner"/); assert.match(functionSource(u, "whichGroup"), /"Vilken grupp spelar\?"/); assert.match(rd("js/spel.js"), /open: function \(g, o\) \{ go\(g, null, o\); \}/, "the groups reach the page (before: thrown away)");
});

/* ---------- 0,0! and LÄSK!: the friend who does not drink can be seen (reader drinks-c) ---------- */
test("0,0! asks one time 'Visa att du är ute?' after the line of the log. Yes = checked in at my bar, no drink is told; the next press does it without a question", async () => {
  const mk = (o = {}) => { const w = world({ now: "2026-11-13T20:00:00Z", ...o }); w.W.PRIVACY = { inHome: () => false }; w.spot = { lat: 60.15, lng: 15.19, precise: true, _ciBar: { id: "p", name: "Pitchers", lat: 60.15, lng: 15.19 }, _ciPick: true }; return w; };
  const w = mk(); w.W.MAINKIND.choose("ol0"); await w.press(); assert.equal(w.toasts[0], "Alkoholfri öl loggad · 1 ikväll"); assert.equal(w.sheet, undefined, "one box at a time"); assert.equal(w.checkins.length, 0); await w.go(6000);
  assert.equal(w.title, "Visa att du är ute?"); assert.match(w.sheet.textContent, /De ser inte vad du dricker/); assert.equal(w.checkins.length, 0, "nothing before the answer"); w.sheet.querySelector(".mk-out-y").click(); await w.go(1000);
  assert.deepEqual(w.checkins.map((b) => b.id), ["p"]); assert.equal(w.toasts.at(-1), "Nu ser dina vänner att du är på Pitchers."); assert.equal(w.n("post_beer_v2") + w.n("post_other_v2"), 0);
  w.title = ""; await w.go(60000); await w.press(); await w.go(9000); assert.equal(w.title, "", "asked one time"); assert.equal(w.checkins.length, 2); w.checkedIn = { id: "p" }; await w.go(60000); await w.press(); await w.go(9000); assert.equal(w.checkins.length, 2, "checked in already");
});
test("'Nej' and no answer: nothing is read and nothing is sent; no question at lunch, at home or in Spökläge; the switch stands in 'Stora knappen'", async () => {
  const run = async (f, now = "2026-11-13T20:00:00Z") => { const w = world({ now }); let read = 0; w.W.PRIVACY = { inHome: () => !!w.home }; const gp = w.PN.getPosition; w.PN.getPosition = () => { read++; return gp(); }; w.PN.s.lastLoc = { lat: 1, lng: 1 }; if (f) f(w); w.W.MAINKIND.choose("lask"); await w.press(); await w.go(7000); return { w, read: () => read }; };
  const a = await run(); a.w.sheet.querySelector(".mk-out-n").click(); await a.w.go(60000); await a.w.press(); await a.w.go(9000); assert.equal(a.read(), 0); assert.equal(a.w.checkins.length, 0); assert.equal(a.w.ls["olnu.mainkind.out"], "0");
  const q = (x) => x.w.title; assert.equal(q(await run((w) => { w.home = 1; })), undefined); assert.equal(q(await run((w) => { w.ghost = true; })), undefined);
  const s = world(); s.W.MAINKIND.choose("ol0"); s.W.MAINKIND.open(); const b = s.sheet.querySelector(".mk-out"); assert.equal(b.hidden, false); assert.equal(b.getAttribute("aria-checked"), "false"); b.click(); assert.equal(s.ls["olnu.mainkind.out"], "1"); assert.equal(b.getAttribute("aria-checked"), "true");
  const o = world(); o.W.MAINKIND.choose("vin"); o.W.MAINKIND.open(); assert.equal(o.sheet.querySelector(".mk-out").hidden, true, "VIN! puts a pin as ÖL! does: no switch");
});

/* ---------- the question about the word on the button (reader drinks-e) ---------- */
test("after the third cider one line asks 'Ska den stora knappen säga CIDER?'; the sheet Annat never gets a card that moves its tiles", async () => {
  const offers = [], w = world({ beers: 1, ls: { "olnu.kinds": JSON.stringify({ c: { cider: 2 }, last: "cider", at: Date.parse("2026-11-13T19:00:00Z") }) } }); w.W.PN.popq = { offer: (o) => { offers.push(o); return true; } };
  w.W.DRINKS.take("cider"); assert.equal(offers.length, 0); await w.go(6000); assert.equal(offers.length, 1, "when the drink is sent"); assert.equal(offers[0].prio, "social", "only on the free map");
  const n = w.toasts.length; offers[0].show(); assert.equal(w.toasts.length, n + 1); assert.equal(w.toasts.at(-1), "Ska den stora knappen säga CIDER?"); w.last.action.fn(); assert.equal(w.W.MAINKIND.own(), "cider");
  const s = world({ ls: { "olnu.kinds": JSON.stringify({ c: { cider: 9 }, last: "cider", at: Date.parse("2026-11-13T19:00:00Z") }) } }); s.W.DRINKS.open(); assert.doesNotMatch(s.sheet.textContent, /stora knappen/); assert.equal(s.sheet.querySelectorAll(".mk-card").length, 0);
});

/* ---------- the small rows: motion-e, pages-i, games-f, games-g, the beer-only missions ---------- */
test("ÖL! has one clear press (8 %), on the button only; reduced motion = still", () => {
  const j = rd("juice.css"), d = rd("pnds.css"); assert.match(j, /\.beer-wrap\.jc-pop>#btn-beer\{animation:jcPop/); assert.match(j, /@keyframes jcPop\{0%\{scale:\.92;[^}]*\}24%\{scale:1\.08 \.92;/);
  assert.match(d, /#btn-beer\.pn-squash\{scale:\.92;/); assert.match(d, /@keyframes pnRel\{from\{scale:\.92;/, "the three parts of one press start at the same size"); assert.match(j, /prefers-reduced-motion:reduce\)\{\.beer-wrap\.jc-pop>#btn-beer\{animation:none\}/);
});
test("a promotion asks for nothing: no 'Var bor du mest?' in the card; the home town has its row in the profile", () => {
  const f = functionSource(rd("js/medals.js"), "levelUp"); assert.doesNotMatch(f, /hemstad|HOMETOWN\b|mx-ht|onShow/); assert.match(f, /"Befordrad!"/); assert.doesNotMatch(rd("medals.css"), /mx-ht/); assert.match(rd("js/profile.js"), /data-pf="town"[\s\S]{0,120}Välj hemstad/);
});
test("no mission is for beer drinkers only: 'bara öl i loggen', 'Inga shots, inget vin' are missions for everybody", () => {
  const w = { DIALEKT: { list: (a, b) => b || a } }; w.window = w; vm.runInContext(rd("js/games-content.js"), vm.createContext(w)); const M = w.GAMES_CONTENT.missions, pack = rd("js/dialekt-packs/sv-neutral.js");
  const bad = M.filter((m) => /bara öl|inget vin|inga shots|till öl hela|första ölen|mellan ölen|varje öl|annan dryck/i.test(m[3])).map((m) => m[0]); assert.deepEqual([...bad], []); assert.ok(!M.some((m) => m[1] === "other_none"), "no mission wins when nobody takes a cider");
  for (const m of M) assert.ok(pack.includes('"game.mission.' + m[0] + '": ' + JSON.stringify(m[3])), m[0] + " says the same in the neutral pack");
});
test("the auction is short: 10 kronor = 10 fingers, two things each; without names it says who is which animal", () => {
  const s = rd("js/op-tjugan.js"); assert.match(s, /MONEY = 10, TOP = 10, THROWS = 2/); assert.match(s, /return n <= 2 \? 3 : 2;/); assert.match(functionSource(s, "sShow"), /first && !s\.names \? who\(\) : null/); assert.match(functionSource(s, "who"), /håller i telefonen, sedan medurs/);
  const g = nu().S.game("tjugan"); assert.equal(g.name, "Auktionen", "a game with 10 kronor is not called Tjugan"); assert.doesNotMatch(rd("js/spelnu.js") + s.replace(/\/\*[\s\S]*?\*\//g, ""), /Tjugan|Tjugo|20 låtsas/);
});
test("the quiet hunt: one tap for each friend who is out (my own bar first, never a stranger), and it says on which phone the hunt lives", () => {
  const now = new Date().toISOString(), c = (name, bar, o) => Object.assign({ name, bar_id: bar, is_friend: true, created_at: now }, o), w = nu({}, [c("Anton", "a", { is_mine: true, is_friend: false }), c("Lisa", "b"), c("Oskar", "a"), c("Kalle K", "a", { is_friend: false })]).S;
  assert.deepEqual([...w.here().names], ["Oskar"]); assert.deepEqual([...w.mates()], ["Oskar", "Lisa", "Ida"], "my bar, then the others on the map");
  const o = rd("js/onephone.js"), y = rd("js/op-smyg.js"); assert.match(functionSource(o, "suggest"), /\[myName\(\)\]\.concat\(PN\.spelnu\.mates\(\)/); assert.match(functionSource(o, "nameScreen"), /AVATAR\.forFriends\(\)/); assert.match(functionSource(y, "face"), /Säg inget\. Jakten finns i \{0\}\./); assert.match(functionSource(y, "sGo"), /Jakten finns bara där\./);
});
test("the group's yellow paper: the quote of the night is the headline; no line calls the gang a visitor in its own town", () => {
  const w = { localStorage: { getItem: () => null, setItem() {} }, location: { search: "", hash: "" }, navigator: {}, console, Intl, Date, Math, setTimeout, clearTimeout, document: { addEventListener() {}, documentElement: {}, readyState: "complete" }, addEventListener() {}, DIALEKT: { list: (k, d) => d, v: (k, i, v, d) => d, register() {}, t: (k, v, d) => d } };
  w.window = w; w.U = { ls: { get: (k, d) => d, set() {}, getJSON: (k, d) => d, setJSON() {} }, esc: String, timeHM: (x) => x.slice(11, 16), TOWN_DEFAULT: null, townName: () => "Ludvika" };
  const c = vm.createContext(w); vm.runInContext(rd("js/gang-content.js"), c); vm.runInContext(rd("js/gang.js"), c); const paper = (i, q) => w.GANG._paperModel({ night: new Date(Date.UTC(2027, 0, 1 + i, 4)).toISOString(), town: "Ludvika", out_n: 9, takeovers: ["La Parma"], crawl_done: true, quotes: q ? [{ body: q, who: "Oskar" }] : [], members: [] }, { id: "g1", name: "Ludvika Lager" });
  for (let i = 0; i < 40; i++) { const m = paper(i, "Vem tog min mössa?"); assert.match(m.big, /VEM TOG MIN MÖSSA\?/, m.big); assert.ok(!/fick besök/i.test(m.small.join()), m.small.join()); assert.ok(!/citat|hört i natt/i.test(paper(i).big)); }
  for (const f of fs.readdirSync(path.join(DOCS, "js/dialekt-packs")).filter((x) => /^sv-/.test(x))) assert.doesNotMatch(rd("js/dialekt-packs/" + f), /\{town\} fick besök av \{group\}/, f);
});
test("the medal ceremony has two doors that stay all day: a row in Inkorgen and one on the last page of the report; neither says who won; the medals are drawn", () => {
  const store = {}, w = { localStorage: { getItem: () => null, setItem() {} }, console, Date, JSON, Math, Promise, setTimeout, clearTimeout, setInterval() {}, clearInterval() {}, document: { getElementById: () => null, hidden: false } }; w.window = w;
  w.U = { esc: String, ls: { getJSON: (k, d) => (k in store ? JSON.parse(store[k]) : d), setJSON: (k, v) => { store[k] = JSON.stringify(v); } }, missing: () => false, errCode: () => "" }; w.DIALEKT = { list: (k, d) => d, v: (k, i, v, d) => d };
  const c = vm.createContext(w); vm.runInContext(rd("js/ceremony.js"), c); const C = w.CEREMONY, night = "2027-01-16T04:00:00+00:00"; let groups = [];
  C.init({ LIVE: true, authed: () => true, rpc: () => Promise.resolve({ data: { night, opens_at: "2027-01-16T05:00:00Z", closes_at: "2027-01-16T17:00:00Z", groups } }), parseData: (d) => d, updateCounts() {}, toast() {} });
  const day = async (g) => { groups = [Object.assign({ group_id: "g", group_name: "Ludvika Lager", eligible: true, my_done: false, my_wins: ["stil"] }, g)]; await C.refresh(); return JSON.parse(JSON.stringify(C.inbox())); };
  return (async () => {
    let d = await day({ phase: "open" }); assert.equal(d.length, 1); assert.match(d[0].title, /Rösta fram/); assert.equal(d[0].at, "2027-01-16T05:00:00Z");
    assert.equal((await day({ phase: "open", my_done: true })).length, 0, "I have voted: nothing waits for me"); assert.equal((await day({ phase: "before" })).length, 0); assert.equal((await day({ phase: "done", eligible: false })).length, 0, "I was not out");
    d = await day({ phase: "done" }); assert.match(d[0].title, /är klar/); assert.ok(Date.parse(d[0].at) <= Date.parse("2027-01-16T17:00:00Z")); assert.ok(!/Stil|vann du|Du /.test(d[0].title + d[0].sub), "it does not say that I won"); const first = d[0].at; await new Promise((r) => setTimeout(r, 15)); assert.equal((await day({ phase: "done" }))[0].at, first, "it does not get new again");
    const box = rd("js/inbox.js"), a = rd("js/after2.js"), cer = rd("js/ceremony.js"); assert.match(box, /localItems\(\)\.concat\(cerItems\(\)/); assert.match(functionSource(box, "row"), /x\.type === "cer"/); assert.match(functionSource(a, "cerDoor"), /Date\.parse\(d\.night\) === Date\.parse\(m\.night\)/, "not on the report of an older night"); assert.match(functionSource(a, "cardHTML"), /cerRow\(m\)/);
    for (const f of ["reveal", "renderResults", "render"]) assert.doesNotMatch(functionSource(cer, f), /text: c\.e\b|\)\.e;/, f + " shows the picture of the phone's emoji"); const M = rd("js/medals.js"); for (const x of C.CATS) assert.ok(M.includes("cer_" + x[0] + ":"), x[0]);
  })();
});

/* ---------- drinks-b: a wine can be taken back as long as a beer, when the server says so (undo_until + undo_other) ---------- */
test("a server with undo_other: 'Ångra' for 2 minutes after a wine: 10 s on the small button, then the first row of the sheet; one call, the number, the pause and my order go back", async () => {
  const w = world({ undoOther: true, beers: 1 }), D = w.W.DRINKS; D.take("vin"); await w.go(6000); assert.equal(w.n("post_other_v2"), 1);
  assert.equal(D.undoOf("annat").the, "vinet"); await w.go(5000); assert.equal(D.undoOf("annat"), null, "after 10 s the small button is the door to water again"); assert.ok(w.ls["olnu.otherCd"], "the pause runs");
  D.open(); const b = w.sheet.querySelectorAll(".dk-undo")[0]; assert.equal(b.textContent, "Ångra vinet"); assert.equal(w.sheet.querySelectorAll("button")[0], b, "the first thing in the sheet"); await w.go(90000); b.click(); await w.go(100);
  assert.equal(w.n("undo_other"), 1); assert.equal(w.PN.s.meState.other_count, 0); assert.equal(w.ls["olnu.otherCd"], undefined, "no pause of a drink that did not happen"); assert.equal(w.toasts.at(-1), "Vinet togs bort."); assert.equal(D.uses().c.vin, 0);
  D.open(); assert.equal(w.sheet.querySelectorAll(".dk-undo").length, 0);
});
test("my big button is CIDER!: 'Ångra' stands on it for the whole 2 minutes; after that, after an ÖL! and without the new server nothing stands there", async () => {
  const w = world({ undoOther: true }), D = w.W.DRINKS; D.take("cider", { via: "main" }); await w.go(60000); assert.equal(D.undoOf("main").the, "cidern"); assert.equal(D.undoOf("annat"), null); await w.go(70000); assert.equal(D.undoOf("main"), null); assert.equal(D.undo(), false); assert.equal(w.n("undo_other"), 0);
  const x = world({ undoOther: true }); x.W.DRINKS.take("cider", { via: "main" }); await x.go(8000); x.W.DRINKS.flush(); assert.equal(x.W.DRINKS.undoOf("main"), null, "ÖL! came after it");
  const old = world(); old.W.DRINKS.take("cider", { via: "main" }); await old.go(4000); assert.ok(old.W.DRINKS.undoOf("main")); await old.go(2000); assert.equal(old.W.DRINKS.undoOf("main"), null, "a server without undo_other: 5 s, as before");
  const no = world({ undoOther: true }); no.W.DRINKS.take("vin"); await no.go(6000); no.noNet = true; no.W.DRINKS.undo(); await no.go(50); assert.match(no.toasts.at(-1), /Försök igen/); assert.ok(no.W.DRINKS.undoOf("annat"), "no net: it can be tried again"); no.noNet = "down"; no.W.DRINKS.undo(); await no.go(50); assert.equal(no.W.DRINKS.undoOf("annat").busy, false, "a request that dies does not leave the button busy"); no.noNet = false; no.W.DRINKS.undo(); await no.go(50); assert.equal(no.toasts.at(-1), "Vinet togs bort.");
  const late = world({ undoOther: "late" }); late.W.DRINKS.take("vin"); await late.go(6000); late.W.DRINKS.undo(); await late.go(50); assert.match(late.toasts.at(-1), /längre/); assert.equal(late.PN.s.meState.other_count, 1, "the drink stays");
});
test("the second drink with that server: 'Ångra' never goes away while the drink is on its way, and a tap in that moment takes it back", async () => {
  const w = world({ undoOther: true }), D = w.W.DRINKS; D.take("cider", { via: "main" }); await w.go(6000); assert.equal(w.ls["olnu.undoOther"], "1"); w.now += 11 * 60e3; await w.go(0);
  const rpc = w.PN.rpc; let go; w.PN.rpc = (fn, a) => (fn === "post_other_v2" ? new Promise((r) => { go = () => r(rpc(fn, a)); }) : rpc(fn, a));   // a slow answer
  D.take("cider", { via: "main" }); await w.go(1000); const a = D.undoOf("main"); assert.equal(a.end - a.at, 120000, "the ring and the time count to the real end"); await w.go(5000);
  assert.ok(D.undoOf("main"), "on its way: still Ångra, no 9:59 in between"); D.undo(); await w.go(50); assert.equal(w.n("undo_other"), 0); go(); await w.go(50); assert.equal(w.n("undo_other"), 1); assert.equal(w.toasts.at(-1), "Cidern togs bort."); assert.equal(D.undoOf("main"), null);
});
test("the glass of the pause keeps the colour of the drink that started it, also when I choose an other button; then the button has my colour again", async () => {
  const w = world({ ls: { "olnu.mainkind": "cider" } }), b = w.btn; w.W.MAINKIND.choose("cider"); w.W.DRINKS.take("cider", { via: "main" }); await w.go(6000);
  w.W.MAINKIND.choose("vin"); assert.equal(b.at["data-mk"], "cider", "my cider does not turn into wine"); await w.go(4 * 60e3); w.W.MAINKIND.look(); assert.equal(b.at["data-mk"], "cider");
  await w.go(7 * 60e3); w.W.MAINKIND.look(); assert.equal(b.at["data-mk"], "vin", "the pause is over: VIN!"); w.W.DRINKS.take("shot"); await w.go(6000); w.W.MAINKIND.look(); assert.equal(b.at["data-mk"], "drink", "a shot has the colour of a drink");
  w.W.MAINKIND.choose("ol0"); assert.equal(b.at["data-mk"], "ol0", "0,0! has no pause"); assert.match(functionSource(rd("js/app-beer.js"), "tickCooldown"), /MAINKIND\.look\(\)/);
});
test("a game of the night in the report: one plain sentence, and the friend stands on the page", () => {
  const w = { localStorage: { getItem: () => null, setItem() {} }, location: { search: "", hash: "" }, navigator: {}, console, Intl, Date, Math, setTimeout, clearTimeout, setInterval() {}, document: { addEventListener() {}, documentElement: {} }, addEventListener() {} }; w.window = w; vm.runInContext(rd("js/moments.js"), vm.createContext(w));
  const L1 = "aaaaaaaaaaaa", I1 = "bbbbbbbbbbbb", card = (q, v, picks = []) => JSON.parse(JSON.stringify(w.MOMENTS.reportCards({ d: { moments: [{ kind: "vad", q, answer: { v }, picks, opts: [{ v }], names: { [L1]: "Lisa", [I1]: "Ida" } }] } })[0]));
  const c = card("first_home", L1, [{ k: I1, right: true }]); assert.deepEqual(c.lines, ["Lisa gick hem först.", "Ida gissade rätt."]); assert.equal(c.sub, ""); assert.equal(c.k, L1);
  assert.deepEqual(card("bars", "3+").lines, ["Det blev 3 krogar eller fler.", "Ingen gissade rätt."]); assert.equal(card("skal_n", "10_25").lines[0], "Gänget fick 10–25 skål."); assert.match(functionSource(rd("js/after2.js"), "picHTML"), /c\.type === "list" && c\.k/);
});
test("a night without alcohol is 'Din morgon', never 'Bakisrapporten', with the calm lines", () => {
  const w = { Intl, Date, Math, AFTER_CONTENT: { hangover: { headline: ["Bakisen är verklig."], tips: ["Resorb."] } } }; w.window = w; vm.runInContext(rd("js/morningpaper.js"), vm.createContext(w)); const p = (d) => JSON.stringify(w.PN.morningPaper.pages(Object.assign({ evening: "2027-01-15", bars: 1 }, d)));
  assert.match(p({ beers: 0, others: 0 }), /"kick":"Din morgon"/); assert.doesNotMatch(p({ beers: 0, others: 0 }), /[Bb]akis|Resorb/); assert.match(p({ beers: 2 }), /"kick":"Bakisrapporten"/); assert.match(rd("js/after.js"), /morningPaper\.dry\(d\) \? L\("Din morgon är klar\."/);
});
test("'Kvällens spår': the list with 'Stämmer?' stands first when a friend waits, decided one time for each opening", () => {
  const s = rd("js/games.js"), f = vm.runInNewContext("(function () { var feed = F; " + functionSource(s, "canCheck") + functionSource(s, "asked") + " return asked(); })", { F: { groups: [{ bingo: { claims: [{ state: "wait", is_me: false }] } }] } }); assert.equal(f(), true);
  assert.match(functionSource(s, "renderMe"), /if \(v\.askFirst == null && feed\) v\.askFirst = asked\(\);[\s\S]*v\.askFirst \? \[trailEvents, trailCards\] : \[trailCards, trailEvents\]/); assert.match(functionSource(s, "trailEvents"), /b\.q - a\.q \|\|/);
});
test("Min kväll of a person who drinks no alcohol: her own number and the places, never '0 drycker' and '– första'; what the phone knows comes at once", () => {
  const s = rd("js/nightlog.js"), d = functionSource(s, "draw"), f = functionSource(s, "softLine"); assert.match(d, /dry = d\.tonight && !n/); assert.match(d, /if \(dry\) grid\.setAttribute\("data-dry", "1"\)/, "an evening with beer never gets the number of the water first (tests/e2e/fixB-pw.js P-17)"); assert.match(d, /dry \? \[\] : \[\[String\(n\)/); assert.match(d, /dry && !nb \? \[\]/);
  assert.match(f, /L\("utan alkohol", "no alcohol"\)/); assert.ok(f.indexOf("put({});") > 0 && f.indexOf("put({});") < f.indexOf('A.rpc("my_soft_tonight"'), "nothing jumps when the server answers");
});
test("Tio blankt: one round is a whole game with a winner; 'En runda till' goes on and adds up (three rounds were long)", () => {
  const s = rd("js/op-tio.js"), f = functionSource(s, "sRound"); assert.doesNotMatch(s, /ROUNDS|Tre rundor/); assert.match(f, /"En runda till"/); assert.match(f, /K\.ended\(s\.n\); K\.s = s;/, "over: the sheet does not say Fortsätt"); assert.match(f, /many \? total\(s\.t\) : byRound\(s\.t, 0\)/);
  assert.match(functionSource(s, "draw"), /ph === "round" \|\| ph === "end"/, "a game that was open during the update ends well");
});
test("the top list of towns counts 'personer', not 'soldater'", () => {
  const a = functionSource(rd("js/after.js"), "leagueBox"); assert.doesNotMatch(a, /soldat(er)?\b(?!er)[^_"]* (·|per|för)/); assert.match(a, /" personer · "/); assert.doesNotMatch(rd("js/dialekt-packs/sv-neutral.js").match(/"after\.(poang_per_aktiv|for_fa_soldater)": "[^"]*"/g).join(), /: "[^"]*soldat/);
});

