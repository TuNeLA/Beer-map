// lane polish (1 Jan 2027): the list "Broken now" of the gallery. One rule = one test. Run: node --test tests/unit/polish.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadScript, loadFunctions, DOCS } from "./load.mjs";

const read = (f) => fs.readFileSync(path.join(DOCS, f), "utf8");

/* ---------- a face by name (js/avatar.js byName + js/pnav.js known) ---------- */
const { index, byName } = loadFunctions(["index", "byName"], { caches: () => [] });
const ida = { a: { hr: 1 }, k: "k1", name: "Ida" }, ida2 = { a: { hr: 9 }, k: "k2", name: "Ida" };
test("face by name: a friend, then a group mate; the same person in both lists is one person", () => {
  const friends = index([ida, { a: { hr: 2 }, k: "k3", name: "Oskar" }]), grp = index([{ ...ida, k: "g7" }, { a: { hr: 3 }, k: "g8", name: "Robban" }]);
  assert.equal(byName("Ida", [friends, grp]).a.hr, 1);
  assert.equal(byName("Robban", [friends, grp]).a.hr, 3);
  assert.equal(byName("Kalle", [friends, grp]), null);
});
test("face by name: two people with one name = the letter, never the wrong face (also when one of them has no character)", () => {
  assert.equal(byName("Ida", [index([ida, ida2])]), null, "two in one list");
  assert.equal(byName("Ida", [index([ida]), index([ida2])]), null, "my friend Ida and an other Ida in a group");
  assert.equal(byName("Ida", [index([{ k: "k1", name: "Ida" }]), index([ida2])]), null, "my friend Ida has no character: not the face of the other one");
  assert.equal(byName("Ida", [index([ida, { is_me: true, a: { hr: 5 }, name: "Ida" }])]).a.hr, 1, "my own name does not count");
});
test("face by name: only for somebody I know; the key has the chat's own group first", () => {
  const P = loadScript("js/pnav.js", { document: { addEventListener() {}, getElementById: () => null, createElement: () => ({}), head: { appendChild() {} } }, setTimeout: () => 0 }).PN.pnav;
  assert.equal(P.avk({ name: "Ida" }), "", "a name alone is never enough");
  assert.equal(P.avk({ name: "Ida", known: true }), "n||Ida");
  assert.equal(P.avk({ name: "Ida", g: "d1", known: true }), "n|d1|Ida");
  assert.equal(P.avk({ name: "Ida", key: "k1", known: true }), "f|k1", "the real key wins");
  assert.match(P.html({ name: "Ida", known: true }, 40), /data-avk="n\|\|Ida"/);
});
test("Meddelanden: a friend has the face of the friend list; a stranger has the letter", () => {
  const src = read("js/dm.js");
  assert.match(src, /known: !!t\.friends/);
  assert.doesNotMatch(src, /"dm-av"[^\n]*\}, \{ noLoad: true \}\),/, "the old row that never looked for a face");
});

/* ---------- "16 dricker här" (js/app-crowd.js openCrowd) ---------- */
function crowdSheet(list, bar) {
  const out = { rows: null, html: [], title: "" };
  const el = (tag, a, kids) => { const n = { tag, a: a || {}, kids: [], appendChild(k) { this.kids.push(k); return k; }, set innerHTML(v) { out.html.push(v); }, get innerHTML() { return ""; } }; if (a && a.html) out.html.push(a.html); if (a && a.text) out.html.push(a.text); (kids || []).forEach((k) => k && n.kids.push(k)); return n; };
  const scope = { el, U: { esc: (s) => String(s), drinks: () => 2, timeHM: () => "21:10" }, t: (k, n) => k + ":" + n, tl: (s) => s, skalCount: (b) => b.skal_count | 0,
    window: { BARS: { describe: (x) => (x.precise ? { kind: "bar", name: "La Parma" } : { kind: "town", name: "Ludvika" }) }, PNI: { has: () => true, svg: (n) => "<svg " + n + "/>" }, GPAGE: { colorOf: () => 3 } },
    openSheet: (title, fn) => { out.title = title; out.body = el("body"); fn(out.body); },
    PN: { since: { line: () => "ute sedan 21:10" }, friendCard: { faceHTML: (n, me) => "FACE " + n + (me ? " me" : "") }, friendList: { fill: (b, fr, o) => { out.rows = fr; out.o = o; } } } };
  loadFunctions(["crowdSort", "fhIc", "fhGroups", "fhCol", "fhLabel", "fhDone", "fhStranger", "fhMore", "crowdMe", "crowdAnon", "openCrowd"], scope).openCrowd(list, bar);
  out.text = out.html.join("\n"); return out;
}
const P = (id, o) => Object.assign({ id, lat: 60.15, lng: 15.18, precise: true, created_at: "2027-01-15T19:0" + (id % 10) + ":00Z", beer_count: 2 }, o);
test("the crowd list: friends go to the one list with faces and Skål, strangers are grey heads with no name and no number", () => {
  const c = crowdSheet([P(1), P(2, { friend_name: "Oskar", shared_groups: [{ id: "g1", name: "Ludvika Lager" }] }), P(3, { friend_name: "Lisa" }), P(4), P(5, { is_mine: true, skal_count: 3 })], { id: "b", name: "La Parma" });
  assert.deepEqual([...c.rows.map((x) => x.name)], ["Oskar", "Lisa"]);
  assert.match(c.rows[0].here, /Ludvika Lager/, "at one bar the row says the shared group"); assert.equal(c.rows[1].here, "");
  assert.match(c.text, /FACE Du me/); assert.match(c.text, /3 skål/);
  assert.equal((c.text.match(/pn-fh-s"/g) || []).length, 2, "one grey head for each stranger"); assert.match(c.text, /2 andra/);
  assert.doesNotMatch(c.text, /Någon<|\p{Extended_Pictographic}/u);
  assert.equal(c.title, "crowdTitle:5");
});
test("the crowd list: a bubble says the place in each row, and a rough pin never names a bar", () => {
  const c = crowdSheet([P(1, { friend_name: "Oskar" }), P(2, { precise: false })], null);
  assert.equal(c.rows[0].here, null); assert.match(c.text, /where_town:Ludvika/); assert.doesNotMatch(c.text, /La Parma/);
});
test("the crowd list: only strangers, and more than 40 of them", () => {
  const c = crowdSheet(Array.from({ length: 57 }, (_, i) => P(i)), { name: "X" });
  assert.equal(c.rows, null); assert.match(c.text, /57 här just nu/); assert.match(c.text, /\+17</);
});
test("no emoji in the title of the crowd list (sv + en)", () => {
  for (const m of read("js/i18n.js").matchAll(/crowdTitle: function \(n\) \{ return ([^;]*);/g)) assert.doesNotMatch(m[1], /\p{Extended_Pictographic}/u);
});
