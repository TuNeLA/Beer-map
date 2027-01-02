// lane polish (1 Jan 2027): the list "Broken now" of the gallery. One rule = one test. Run: node --test tests/unit/polish.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { loadScript, loadFunctions, DOCS } from "./load.mjs";

const read = (f) => fs.readFileSync(path.join(DOCS, f), "utf8");

/* ---------- a face by name (js/pnav.js byName + known; js/avatar.js index, lookup) ---------- */
const pnav = loadScript("js/pnav.js", { document: { addEventListener() {}, getElementById: () => null, createElement: () => ({}), head: { appendChild() {} } }, setTimeout: () => 0 }).PN.pnav;
const { index } = loadFunctions(["index"], {}), byName = pnav.byName;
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
  const P = pnav;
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

/* ---------- no badge on a number ---------- */
const ctx2d = new Proxy({}, { get: (_, k) => k === "measureText" ? (t) => ({ width: String(t).length * 7 }) : () => {}, set: () => true });
const art = loadScript("js/mapart.js", { document: { addEventListener() {}, documentElement: { lang: "sv" }, createElement: () => ({ getContext: () => ctx2d }) } }).PNPINS;
const busy = (n, x) => Object.assign({ k: "pub", name: "", p: { n, l: 2 } }, x), part = (ops, sel) => ops.parts.filter((p) => p.sel === sel).map((p) => p.bb)[0];
const touch = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
// lane crowd (2 Jan 2027, owner I-191): the glasses have no fixed place any more, js/alive.js spot() asks what is really drawn there
test("the glasses on the map: free of the disc, of the number on either side, of the crown and of my friends", () => {
  const S = loadScript("js/alive.js", { document: { getElementById: () => null, addEventListener() {} } }).ALIVE._spot, p = { x: 200, y: 200 }; let shown = 0;
  for (const n of [4, 16, 120]) for (const cl of [0, 1]) for (const king of [0, 1]) for (const faces of [0, 1, 4]) {
    const o = art.barOps(busy(n, { king }), "f", true, { cl, lv: 3, faces: Array.from({ length: faces }, (_, i) => ({ fi: i })) }), boxes = o.parts.map((q) => [p.x + q.bb[0], p.y + q.bb[1], p.x + q.bb[2], p.y + q.bb[3]]), d = S(p, 1, boxes);
    if (!d) continue; shown++; const g = [p.x + d[0] - 9, p.y + d[1] - 9, p.x + d[0] + 9, p.y + d[1] + 9]; for (const b of boxes) assert.ok(!touch(g, b), `n ${n} side ${cl} king ${king} faces ${faces}`);
  }
  assert.ok(shown > 24, "they do come up at most bars: " + shown + " of 36");
});
test("a bar beside my friends keeps its number: where it has room, else on the other side of the disc; no room at all = a dot", () => {
  const w = loadScript("js/bordet.js", { PNPINS: art, PN: {} }), B = w.PN.bordet, s = busy(4), p = { x: 100, y: 100 };
  const ask = (blocks, id = Math.random()) => B.numberSide({ id, s, mode: "f", hi: true, p, k: 1, q: 2, ex: () => ({}), free: (b) => !blocks.some((c) => touch(b, c)) });
  const right = ask([]); assert.ok(!right.ex.cl, "free: the number stays at the right");
  const num = right.boxes[1], row = [118, num[1], num[2] + 60, num[3] + 40];   // a row of faces: it starts 2 px beside the disc
  const left = ask([row]); assert.equal(left.ex.cl, 1); assert.ok(left.boxes[1][2] < 100, "the number stands left of the middle"); assert.match(left.ex.fk, /cl$/, "an other picture, so an other key");
  assert.equal(ask([row, [0, 0, 99, 99]]), null, "both sides are taken"); assert.equal(ask([[95, 95, 105, 105]]), null, "something stands on the disc itself");
  assert.equal(B.numberSide({ s: { k: "pub" }, mode: "f", p, k: 1, q: 2, ex: () => ({}), free: () => true }), null, "nobody there: no number to save");
  const near = [num[2] - 4, num[1], num[2] + 60, num[3]], off = [num[2] + 1, num[1], num[2] + 60, num[3]];   // 4 px on the number: to the left; then 1 px beside it: it stays there, no jumping on a small zoom
  assert.equal(ask([near], "a").left, 1); assert.equal(B.numLeft("a"), true, "the map asks again as long as the number stands at the left"); assert.equal(ask([off], "a").left, 1, "it stays"); assert.equal(ask([off], "b").left, 0, "a bar that was never left stays right"); assert.equal(ask([], "a").left, 0, "much room: back to the normal place"); assert.equal(B.numLeft("a"), false);
  assert.match(read("js/glmap.js"), /!room \|\| \(BD\(\) && BD\(\)\.numLeft\(id\)\)/, "js/glmap.js sync() asks also when the whole picture has room");
});
test("'Fågelvägen' never lies on one of the two ends", () => {
  const A = loadScript("js/airline.js", { PN: {} }).PN.airline, d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const me = { x: 76, y: 652 }, lisa = { x: 185, y: 415 }, s = A._spot(me, lisa, 390, 844);   // friend-05 of the gallery: 42 px from her bar before
  assert.ok(d(s, lisa) >= 90 && d(s, me) >= 50, JSON.stringify(s));
  const near = A._spot({ x: 200, y: 400 }, { x: 200, y: 330 }, 390, 844); assert.ok(near.y > 440, "a very short line: under my own marker, " + near.y);
  const far = A._spot({ x: 200, y: 300 }, { x: 200, y: -900 }, 390, 844); assert.ok(far.y >= 150 && far.y <= 300, "the friend is outside: on the part that is in view");
});
test("the numbers of the kommuner: a label can stand at a corner or over my own face; the box is the one that the map draws", () => {
  const src = read("js/zones.js"), OFF = (0, eval)("(" + /var OFF = (\{[^\n]*\});/.exec(src)[1] + ")"), { sideBox } = loadFunctions(["sideBox"], { OFF }), q = { x: 100, y: 100 }, wh = [80, 44];
  const b = (a) => { const r = sideBox(q, wh, a); return [r.l, r.t, r.r, r.b]; };
  assert.deepEqual(b("bottom"), [60, 46, 140, 90]); assert.deepEqual(b("top"), [60, 110, 140, 154]); assert.deepEqual(b("right"), [10, 78, 90, 122]); assert.deepEqual(b("left"), [110, 78, 190, 122], "the four old sides did not move");
  assert.deepEqual(b("bottom-left"), [110, 48, 190, 92]); assert.ok(b("far")[3] <= 100 - 30, "over a marker of 40 px");
  for (const k of Object.keys(OFF)) assert.ok(k === "bottom" || new RegExp(k === "far" ? "OFF\\.far" : 'OFF(\\.' + k + '|\\["' + k + '"\\])').test(src.slice(src.indexOf('"icon-offset"'))), "the map layer knows " + k);
});

/* ---------- rows, icons, words ---------- */
test("the card 'Dagens order': words only, the punctuation stays", () => {
  const plain = loadFunctions(["capWords"], {}).capWords;
  assert.equal(plain("😎 Fredag. Ölguden har tagit på sig solglasögonen."), "Fredag. Ölguden har tagit på sig solglasögonen.");
  assert.equal(plain("🛋️ Söndag. Soffan har ringt."), "Söndag. Soffan har ringt."); assert.equal(plain("Vi ses 🎉!"), "Vi ses!"); assert.equal(plain("Kl 22, 3 st. 50 %"), "Kl 22, 3 st. 50 %");
});
test("the name of a beer on a card: no word breaks without a hyphen", () => {
  const { cardName } = loadFunctions(["cardName"], { esc: (s) => String(s) });
  assert.equal(cardName("Kronenbourg 1664"), '<span class="bp-tn">Kronenbourg 1664</span>');
  assert.match(cardName("Weihenstephaner Hefe"), /class="bp-tn long">Weihenste\u00adphaner Hefe</); assert.match(cardName("Spaten Münchner Hell"), /class="bp-tn">/);
});
test("the price level alone on its line has words; beside the kind of food only the signs", () => {
  const scope = { L: (s) => s, esc: (s) => String(s), cuisineHTML: (i) => (i && i.c ? "PIZZA" : ""), hoursHTML: (x) => x, hoursText: () => "", statusFor: () => null, DOT: "·" }, f = loadFunctions(["priceHTML", "priceWords", "lineInner"], scope);
  const lv = { lvl: 2, sym: "$$", med: 78 };
  assert.match(f.lineInner({}, null, lv, false), /\$\$.*Stor stark: nära snittet här \(78 kr\)/); assert.doesNotMatch(f.lineInner({}, { c: "pizza" }, lv, false), /Stor stark: nära/);
});
test("game buttons: every icon name of the one-phone games has a picture of ours, or the button has only its words", () => {
  const c = vm.createContext({}); c.window = c; for (const f of ["js/pnicons.js", "js/pnicons-more.js"]) vm.runInContext(read(f), c, { filename: f });
  const P = c.PNI, src = read("js/gameshell.js"), ICON = (0, eval)("(" + /var ICON = (\{[\s\S]*?\});/.exec(src)[1] + ")");
  for (const [k, v] of Object.entries(ICON)) assert.ok(P.has(v), k + " -> " + v);
  const used = ["onephone", "op-imp", "op-potatis", "op-smyg", "op-tio", "op-tjugan"].flatMap((f) => [...read("js/" + f + ".js").matchAll(/(?:"data-gia?"|gi): (?:loud\(\) \? )?"([a-z]+)"/g)].map((m) => m[1]));
  for (const n of ["fire", "again", "point", "hand", "ok", "no", "right"]) assert.ok(used.includes(n) && ICON[n], n);
});
test("a help text begins with a capital letter when nothing stands before it", () => {
  const m = /m === "on" \? I18N\.L\("([^"]+)", "([^"]+)"\) : I18N\.L\("([^"]+)", "([^"]+)"\)\) \+ I18N\.L\("([^"]+)", "([^"]+)"/.exec(read("js/pnlog.js")).slice(1);
  assert.match(m[0] + m[4], /^Under betan: din position max/); assert.match(m[2] + m[4], /^Din position max/); assert.match(m[3] + m[5], /^Your position at most/);
});
test("events: one family of icons, every kind has a picture of ours, no emoji", () => {
  const c = vm.createContext({ document: { addEventListener() {}, createElement: () => ({ getContext: () => ctx2d }) } }); c.window = c; for (const f of ["js/mapart.js", "js/pnicons.js", "js/pnicons-more.js"]) vm.runInContext(read(f), c, { filename: f });
  const src = read("js/evsheet.js"), ICON = (0, eval)("(" + /var ICON = (\{[^\n]*?\});/.exec(src)[1] + ")");
  for (const [k, v] of Object.entries(Object.assign({ tv: "tv" }, ICON))) assert.ok(c.PNI.has(v) && /<svg/.test(c.PNI.svg(v)), k + " -> " + v);
});
test("invitation: the number of people has a drawn icon from the first paint, and again after a new count", () => {
  const mem = { textContent: "👥 6 i gänget redan", innerHTML: "", words: "", querySelector() { return this.innerHTML ? {} : null; }, appendChild(n) { this.words += n.t; } };
  const big = { getAttribute: () => "", setAttribute() {}, appendChild() {}, innerHTML: "", textContent: "" };
  const root = { querySelector: (s) => (s === ".jn-card > .jn-big" ? big : s === ".jn-mem" ? mem : null), classList: { contains: () => false } };
  let again = null;
  const W = { PNI: { svg: (n) => "<svg data-i=" + n + ">" }, MutationObserver: class { constructor(f) { again = f; } observe() {} }, document: { createTextNode: (t) => ({ t }), addEventListener() {} } }; W.window = W;
  vm.runInNewContext(read("js/joinlook.js"), W);
  W.JOINLOOK.paint(root, { faces: [], by: "" });
  assert.match(mem.innerHTML, /data-i=users/); assert.equal(mem.words, " 6 i gänget redan");
  Object.assign(mem, { textContent: "👥 7 i gänget", innerHTML: "", words: "" }); again();   // js/join.js writes the whole line again
  assert.match(mem.innerHTML, /data-i=users/); assert.equal(mem.words, " 7 i gänget");
});
test("Öppen ikväll: the last buttons of a long page are a fixed foot, and Stopp + Anmäl are in it", () => {
  const src = read("js/dating-ui.js"), line = (k) => src.split("\n").find((l) => l.includes(k));
  assert.match(src, /class: "oi-foot", "data-sheet-foot": ""/); assert.match(src, /if \(p\) head\(f, p, true\);/);
  for (const k of ["oi-next", "oi-okgo"]) assert.match(line(k), /root\.appendChild\(foot\(.*, p\)\);$/, k);
  assert.match(line('T("justStop")'), /foot\(\[sos, msg, btns\(/, "the report: Ring 112 and the message stand over the buttons, always in sight"); assert.match(line("oi-step-yes"), /foot\(btns\(/);
  assert.match(read("js/sheetfade.js"), /SOLID = "[^"]*\[data-sheet-foot\]/, "the soft edge ends above the foot");
});
