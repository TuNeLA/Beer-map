// lane people (1 Jan 2027, research R1 6.3): "since when" tells only what we know. File: docs/js/sincewhen.js (PN.since).
// The fault: "first drink 19:10, check-in 21:35 at an other bar" was "sedan 19:10" / "här sedan 19:10" (app-crowd.js, gw.js).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadScript, DOCS } from "./load.mjs";

const at = (hm) => Date.parse("2027-01-01T" + hm + ":00Z"), iso = (hm) => new Date(at(hm)).toISOString();
const load = (cis, lang) => loadScript("js/sincewhen.js", { I18N: { lang: lang || "sv" }, PN: { s: { checkins: cis || [] },
  U: { timeHM: (s) => s.slice(11, 16), haversine: (a, b, c, d) => Math.hypot((a - c) * 111320, (b - d) * 55400) } } }).PN.since;
const PARMA = { lat: 60.15124, lng: 15.18797 }, PIT = { lat: 60.14997, lng: 15.18679 };
const pin = (o) => Object.assign({ id: 7, friend_name: "Lisa", beer_count: 2, precise: true, created_at: iso("19:10") }, PARMA, o);
const ci = (bar, hm, o) => Object.assign({ name: "Lisa", is_friend: true, bar_name: "La Parma", created_at: iso(hm) }, bar, o);

const CASES = [   // what we know, the clock, the map, the card
  ["a check-in at the place, 5 min", pin(), [ci(PARMA, "21:35")], "21:40", "nyss", "här sedan 21:35"],
  ["a check-in at the place, 27 min (the map: steps of 10)", pin(), [ci(PARMA, "21:35")], "22:02", "20 min", "här sedan 21:35"],
  ["a check-in at the place, 1 h 40 (half hours)", pin(), [ci(PARMA, "21:35")], "23:15", "1½ h", "här sedan 21:35"],
  ["the old check-in is at ANOTHER bar: it says nothing about this one", pin(), [ci(PIT, "19:20")], "22:00", "ute sen 19:10", "ute sedan 19:10"],
  ["two check-ins: the one where the pin stands", pin(), [ci(PIT, "19:20"), ci(PARMA, "21:35")], "22:05", "30 min", "här sedan 21:35"],
  ["only the first drink", pin(), [], "20:00", "ute sen 19:10", "ute sedan 19:10"],
  ["a rough place", pin({ precise: false }), [], "20:00", "ungefär här", "ungefär här · ute sedan 19:10"],
  ["one drink, no sign for more than 3 h: the last sign", pin({ beer_count: 1 }), [], "22:30", "sist sedd 19:10", "sist sedd 19:10"],
  ["more drinks: a later sign exists that we do not know", pin({ beer_count: 3 }), [], "23:30", "ute sen 19:10", "ute sedan 19:10"],
  ["no valid time: no text", pin({ created_at: null }), [], "20:00", "", ""],
  ["somebody else's check-in there", pin(), [ci(PARMA, "21:35", { name: "Ida" })], "22:00", "ute sen 19:10", "ute sedan 19:10"],
];
for (const [what, b, cis, clock, map, line] of CASES) test("since when: " + what + " -> " + (map || "(nothing)"), () => {
  const S = load(cis); assert.equal(S.map(b, at(clock)), map); assert.equal(S.line(b, at(clock)), line);
});
test("this phone saw her come: the time at the place, without a check-in; another pin of hers = forgotten", () => {
  const S = load([]); S.saw("Lisa", 7, at("21:40")); assert.equal(S.map(pin(), at("21:52")), "10 min"); assert.equal(S.map(pin({ id: 8 }), at("21:52")), "ute sen 19:10");
});
test("English and the list row", () => {
  const E = load([ci(PARMA, "21:35")], "en"); assert.equal(E.map(pin(), at("21:36")), "just now"); assert.equal(E.list(pin(), "La Parma", at("22:30")), "La Parma · since 21:35");
  assert.equal(load([ci(PARMA, "21:35")]).list(pin(), "La Parma", at("22:30")), "La Parma · sedan 21:35"); assert.equal(load([]).list(pin(), "La Parma", at("22:30")), "La Parma · ute sedan 19:10");
});
test("no list says 'here since' + the first drink of the night any more (gw.js took the first check-in it found, also of another bar)", () => {
  const src = (f) => fs.readFileSync(DOCS + "/js/" + f, "utf8");
  assert.ok(!/"här sedan "/.test(src("app-crowd.js")), "app-crowd.js: 'här sedan' + created_at");
  assert.ok(/function friendSince\(b\) \{\s*var S = W\("PN"\)/.test(src("gw.js")), "gw.js asks PN.since");
});
