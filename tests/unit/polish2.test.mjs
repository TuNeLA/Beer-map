// lane polish2 (2 Jan 2027): the faults that independent readers found in the friend card, the bar card, the group page, the search, the events
// and the start. One rule = one test. Run: node --test tests/unit/polish2.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadScript, loadFunctions, DOCS } from "./load.mjs";

const read = (f) => fs.readFileSync(path.join(DOCS, f), "utf8");
const U = loadScript("js/util.js").U;

/* ---------- 1 the price on the bar card is the price of THIS bar ---------- */
const PRICES = [{ bar_id: "n1", kr: 79, n: 4 }, { bar_id: "lobby", kr: 92, n: 2 }, { bar_id: "a", kr: 75 }, { bar_id: "b", kr: 78 }, { bar_id: "c", kr: 72, n: 1 }];
async function priceOf(id, rows) {
  const PN = { LIVE: true, s: { authed: true }, rpc: async () => ({ data: rows || PRICES }), parseData: (d) => d };
  const P = loadScript("js/placecard.js", { U, I18N: { lang: "sv" }, PN, fetch: async () => ({ ok: false, status: 404 }), setTimeout: () => 0 }).PN.placecard;
  return { P, lv: await P.price({ id, type: "pub", lat: 60.15, lng: 15.187 }) };
}
test("bar card: the number is the price of this bar (92), not the average of the town (78)", async () => {
  const { P, lv } = await priceOf("lobby");
  assert.equal(lv.kr, 92);
  const t = P.priceHTML(lv).replace(/<[^>]*>/g, "");
  assert.match(t, /^Stor stark 92 kr dyrare än snittet$/);
  assert.doesNotMatch(P.priceHTML(lv), /78|\$/, "no second number beside a bar, and no dollar signs");
});
test("bar card: one guest only = 'ca'; too few bars to compare = the price alone; no price = nothing", async () => {
  const one = await priceOf("c"); assert.match(one.P.priceText(one.lv), /^Stor stark ca 72 kr$/);
  const few = await priceOf("lobby", PRICES.slice(0, 2)); assert.equal(few.P.priceHTML(few.lv).replace(/<[^>]*>/g, ""), "Stor stark 92 kr");
  const none = await priceOf("x"); assert.equal(none.lv, null); assert.equal(none.P.priceHTML(null), "");
});

/* ---------- 4 the friend card ---------- */
const ME = { lat: 60.15, lng: 15.187 };
function friendCard(extra) {
  const w = loadScript("js/friendcard.js", Object.assign({ U: { timeHM: () => "21:10", drinks: (b) => b.beer_count | 0, esc: String },
    WALKTIME: loadScript("js/walktime.js", { U: { haversine: U.haversine }, setInterval: () => 0 }).WALKTIME }, extra || {}));
  w.WALKTIME.here = () => ME; w.BARS = { assign: () => ({ perBar: {} }), describe: () => null };
  return w;
}
test("friend card: how far it is stands in the line from the start; never for a rough place; far away in km", () => {
  const F = friendCard().PN.friendCard;
  assert.equal(F.farOf({ lat: 60.1516, lng: 15.187, precise: true }), "3 min");
  assert.equal(F.farOf({ lat: 60.1516, lng: 15.187, precise: false }), "", "a rough place has no minutes");
  assert.equal(F.farOf({ lat: 60.15005, lng: 15.187, precise: true }), "", "beside me: nothing");
  assert.equal(F.farOf({ lat: 60.4843, lng: 15.434, precise: true }), "40 km");
});
test("friend card: 'sedan' says what it is about: 'där sedan' at the place, 'ute sedan' for the first drink", () => {
  const w = friendCard(), F = w.PN.friendCard, b = { id: 1, friend_name: "Maja", lat: 60.15, lng: 15.187, precise: true, created_at: "x" };
  w.PN.s = { beers: [b], checkins: [] }; w.BARS.assign = () => ({ perBar: { p: { bar: { id: "p", name: "La Parma Pub & Restaurang" } } } });
  assert.equal(F.lineOf(b, null).since, "ute sedan 21:10");
  w.PN.s.checkins = [{ name: "Maja", is_friend: true, bar_name: "La Parma", lat: 60.15, lng: 15.187, created_at: "y" }];
  assert.equal(F.lineOf(b, null).since, "där sedan 21:10");
});
test("friend card: a friend who only checked in is in the row of friends ('1 av 3'), once, with the place", () => {
  const F = friendCard().PN.friendCard, ci = (name, o) => Object.assign({ name, is_friend: true, bar_name: "Lobbybaren", lat: 60.151, lng: 15.1866, created_at: "x" }, o);
  const beers = [{ id: 1, friend_name: "Oskar", lat: 60, lng: 15 }];
  const l = F.ciList(beers, [ci("Lisa"), ci("Lisa"), ci("Oskar"), ci("Anton", { is_mine: true }), ci("Nils", { is_friend: false }), ci("Ida", { lat: null })]);
  assert.deepEqual(Array.from(l, (x) => [x.id, x.friend_name, x.precise]), [["ci:lisa", "Lisa", true]]);
});

/* ---------- 5 the group page and a friend's question ---------- */
test("a friend's question on the map is short: 'Oskar: Pubquiz?', no time, a long name or title is cut by us, not by the edge", () => {
  const { askText } = loadFunctions(["askText"], { L: (s) => s, shortTitle: (x) => x.title });
  assert.equal(askText({ creator_name: "Oskar Berg", title: "Pubquiz" }), "Oskar: Pubquiz?");
  assert.equal(askText({ creator_name: "", title: "Pubquiz" }), "Din kompis: Pubquiz?");
  const long = askText({ creator_name: "Alexanderina", title: "Afterwork med bingo" }); assert.ok(long.length <= 27, long); assert.match(long, /…$/);
});
test("group page: new lines = the chat is the first card; the plan has the short name of the bar", () => {
  assert.match(read("js/gpage.js"), /chatnew\.n\(String\(g\.id\)\) > 0\) wrap\.classList\.add\("gpg-new"\)/); assert.match(read("chat.css"), /\.gpg-new\[data-gv="home"\]>\.gpg-chat\{order:-9 !important\}/);
  assert.match(read("js/gplan.js"), /place = K\.short\(place\)/);
});
/* ---------- 6 words: the call-out and Skåltimmen ---------- */
test("the call-out has plain words: one careless tap sends 'Vi är här. Kom!', no soldiers and no trench on a button or in an answer", () => {
  const w = loadScript("js/i18n.js", { DIALEKT: new Proxy({ v: (k, i, o, d) => d, list: (a, b) => b }, { get: (t, k) => t[k] || (() => "") }) }), t = w.I18N.t;
  assert.equal(t("rallyPh"), "Vi är här. Kom!"); assert.match(t("rallyBtn"), /Samla gänget$/); assert.match(t("rallyTitle"), /Samla gänget$/);
  for (const k of ["rallyBtn", "rallyTitle", "rallyPh", "rallySend", "rallyDefault", "rallySent", "rallySentRough", "rallySlow", "rallyGone", "rallyYesToast", "rallyMaybeToast", "rallyClose", "rallyClosed", "rallyNobody", "rallyHide", "rallyMine"]) assert.doesNotMatch(String(t(k)), /soldat|skyttegrav|general|inkallelse|förstärkning/i, k);
});
test("Skåltimmen: one rule in the whole app, about where you are, never about what you drink", () => {
  const src = read("js/skal.js").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(src, /var ALERT = "Skåltimmen! 3 min – visa var ni är"/); assert.match(src, /var RULE = \["Alla får 3 minuter att visa var de är\./);
  assert.doesNotMatch(src, /[Vv]isa (?:din|sin) dricka|[Vv]isa drickan|show your drink|[Gg]laset i kameran|vad dricker du/);
});
test("'Lägg i kalendern' only for an other day: not for a quiz in 18 minutes, not for 00:30 tonight, yes for tomorrow evening", () => {
  const s = read("js/evmore.js"), a = s.indexOf("function later("), b = s.indexOf("function calendar(", a), later = new Function(s.slice(a, b) + "; return later;")();
  const now = new Date(2027, 0, 15, 21, 40).getTime(), at = (d, h, m) => new Date(2027, 0, d, h, m).toISOString();
  assert.equal(later(at(15, 21, 58), now), false); assert.equal(later(at(16, 0, 30), now), false); assert.equal(later(at(16, 19, 0), now), true);
  const night = new Date(2027, 0, 16, 1, 0).getTime(); assert.equal(later(at(16, 19, 0), night), false); assert.equal(later(at(17, 19, 0), night), true); assert.equal(later("", now), false);
});
test("an event link: after a yes the first button is 'Till kartan'; the code and the install steps are in the fold (static)", () => {
  const s = read("js/join.js"); assert.match(s, /ev \? evAns : ARR\.kind === "join" && joined/); assert.match(s, /ev \? L\("Till kartan", "To the map"\)/); assert.doesNotMatch(s, /Du ä anmäld/);
});
test("Sweden from far away: 'Oskar +3' turns its words to the left when they lie on the place of a number; else they stay (last-c)", () => {
  const s = read("js/zones.js"), a = s.indexOf("function turn(c, list)"), b = s.indexOf("function fdSide()", a), turn = new Function(s.slice(a, b) + "; return turn;")();
  const chip = { l: 169, r: 297, t: 597, b: 637 }, sthlm = [{ l: 212, r: 362, t: 559, b: 589 }, { l: 259, r: 315, t: 587, b: 621 }];   // the picture of the reader, in CSS px
  assert.equal(turn(chip, sthlm), true); assert.equal(turn(chip, []), false, "nothing in the way: as before");
  assert.equal(turn(chip, sthlm.concat([{ l: 80, r: 160, t: 600, b: 630 }])), false, "the left is not better"); assert.equal(turn({ l: 40, r: 168, t: 597, b: 637 }, [{ l: 100, r: 160, t: 600, b: 630 }]), false, "no room on the left");
});
