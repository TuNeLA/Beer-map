// lane bars (1 Jan 2027, R10 6.1): docs/js/barhere.js. The buttons of the bar card follow where I am.
// Old code: the file does not exist; the card always said "Checka in", also 12 km away and at a closed bar -> every test is red there.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = (f) => fs.readFileSync(new URL("../../docs/" + f, import.meta.url), "utf8");
const R = 6371000, hav = (a, b, c, d) => { const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const PARMA = { id: "parma", name: "La Parma Pub & Restaurang", type: "pub", lat: 60.15124, lng: 15.18797 }, PITCH = { id: "pitch", name: "Pitchers", type: "pub", lat: 60.14997, lng: 15.18679 };
const LOBBY = { id: "lobby", name: "Lobbybaren (Grand Hotel Elektra)", type: "bar", lat: 60.15098, lng: 15.18663 }, GREK = { id: "grek", name: "Grekiska Grill & Bar", type: "restaurant", lat: 60.1511, lng: 15.1867 };
const OPEN = (closeIn, closeAt) => ({ known: true, open: true, closeIn, closeAt: closeAt || "01:00" }), SHUT = { known: true, open: false, opensAt: "16:00" };
// o: me {lat, lng, acc} | null · st: bar id -> status · night: my drinks · lang · ios · etas · events
function load(o = {}) {
  const st = o.st || { parma: OPEN(200), pitch: OPEN(200), lobby: SHUT, grek: OPEN(200) }, bars = [PARMA, PITCH, LOBBY, GREK];
  const win = { I18N: { lang: o.lang || "sv" }, U: { haversine: hav, isIOS: () => !!o.ios }, FASTPOS: { fresh: () => (o.me ? { coords: { latitude: o.me.lat, longitude: o.me.lng, accuracy: o.me.acc || 10 } } : null), warm() {} },
    BARS: { around: (la, ln, m) => ({ bars: bars.map((b) => ({ bar: b, d: hav(la, ln, b.lat, b.lng) })).filter((x) => x.d <= m), places: [] }), canonId: (x) => x, byId: (id) => bars.find((b) => b.id === id) },
    OPPET: Object.assign({ barStatus: (b) => st[b.id] || null, hemfardSheet() {} }, o.red ? { redDays: () => o.red } : {}), PN: { myNight: () => (o.night ? { count: o.night } : null) },
    BARSPLUS: { eta: { forBar: () => o.etas || [] } } };
  const doc = { addEventListener() {} }, ctx = { window: win, document: doc, setTimeout, clearTimeout, Intl, Date };
  vm.runInNewContext(read("js/walktime.js"), Object.assign({ setInterval, clearInterval, isFinite }, ctx, { document: { addEventListener() {}, querySelectorAll: () => [] } }));
  vm.runInNewContext(read("js/barkit.js"), ctx); vm.runInNewContext(read("js/barhere.js"), ctx);
  return win.PN.barhere;
}
const HAS = { ci: true, eta: true, inv: true }, at = (m) => ({ lat: PARMA.lat - m / 111195, lng: PARMA.lng });
const keys = (html) => [...html.matchAll(/data-(?:bhr|invbar)="([^"]+)"/g)].map((m) => m[1]);

test("the state: near, outside, far, closed, checked in, no good position", () => {
  const S = load().stateOf;
  assert.equal(S(20, false, false), "in"); assert.equal(S(150, false, false), "in"); assert.equal(S(151, false, false), "out");
  assert.equal(S(5000, false, false), "out"); assert.equal(S(5001, false, false), "far"); assert.equal(S(null, false, false), "none");
  assert.equal(S(20, true, false), "shut"); assert.equal(S(20, true, true), "mine"); assert.equal(S(9e5, false, true), "mine");
});

test("'På väg' says the minutes that the friends get: my time on foot, up to the next step that the server knows", () => {
  const { step } = load();
  assert.deepEqual([1, 5, 6, 10, 11, 16, 30].map(step), [5, 5, 10, 10, 15, 20, 30]); assert.equal(step(31), null);
  const h = (d, min) => ({ d, min });
  const t = load().partsHTML("out", PARMA, h(600, 10), HAS);
  assert.match(t, /data-bhr="eta" data-min="10"[^>]*>.*<span>På väg · 10 min<\/span>/);
  assert.deepEqual(keys(t), ["eta", "way", "time", "ci", "parma"]); assert.match(t, /class="bhr-b bhr-inv bhr-later" data-invbar="parma"/);   // "Bjud in hit" waits, hidden, for the check-in
  assert.match(load({ lang: "en" }).partsHTML("out", PARMA, h(600, 10), HAS), /Coming · 10 min/);
  assert.deepEqual(keys(load().partsHTML("out", PARMA, h(4000, null), HAS)), ["time", "way", "ci", "parma"]);   // too far to walk: the person picks the time
});

test("every card outside the door has the way there; iPhone = Apple Maps", () => {
  for (const s of ["out", "far", "shut", "none"]) assert.ok(keys(load().partsHTML(s, PARMA, { d: 600, min: 10 }, HAS)).includes("way"), s);
  assert.match(load({ ios: true }).partsHTML("far", PARMA, { d: 12000 }, HAS), /href="https:\/\/maps\.apple\.com\/\?daddr=60\.15124,15\.18797&amp;dirflg=r"/);
  assert.match(load().partsHTML("far", PARMA, { d: 12000 }, HAS), /class="bhr-b bhr-way bhr-amber"/);   // far: the way IS the amber button
  assert.deepEqual(keys(load().partsHTML("far", PARMA, { d: 12000 }, HAS)), ["way", "parma", "time"]);
  assert.deepEqual(keys(load().partsHTML("in", PARMA, { d: 20 }, HAS)), ["parma"]);   // at the door: "Checka in" (the old button) + Bjud in hit
  assert.deepEqual(keys(load().partsHTML("in", PARMA, { d: 55 }, HAS)), ["parma", "time"]);   // polish2 (user test): in the next house = "Jag är på väg" is there too
});

test("a closed bar names the nearest bar that is open for 45 more minutes, never a closed one, never a restaurant", () => {
  const near = { lat: LOBBY.lat, lng: LOBBY.lng };
  let B = load({ me: near }), n = B.nextOpen(LOBBY, near);
  assert.equal(n.bar.id, "parma"); assert.equal(n.me, true); assert.match(B.nextText(n, near), /^Öppet till 01:00 · ca? ?\d+ min$|^Öppet till 01:00 · \d+ min$|precis intill$/);
  B = load({ me: near, st: { parma: OPEN(44), pitch: OPEN(45), lobby: SHUT, grek: OPEN(300) } }); assert.equal(B.nextOpen(LOBBY, near).bar.id, "pitch");
  B = load({ st: { parma: SHUT, pitch: SHUT, lobby: SHUT, grek: OPEN(300) } }); assert.equal(B.nextOpen(LOBBY, null), null);
  assert.match(B.partsHTML("shut", LOBBY, { d: null, next: null }, HAS), /Inget annat är öppet i närheten\./);
  B = load(); n = B.nextOpen(LOBBY, null); assert.equal(n.me, false); assert.match(B.nextText(n, null), /härifrån$/);   // no position: from the closed bar
  const t = B.partsHTML("shut", LOBBY, { d: 20, next: n, o: null }, HAS);
  assert.match(t, /<b>La Parma<\/b>/); assert.deepEqual(keys(t), ["open", "way", "ci"]);   // polish2: closed for tonight = no "Bjud in hit"
  assert.deepEqual(keys(B.partsHTML("shut", LOBBY, { d: 900, next: n, o: null }, HAS)), ["open", "way"]);   // not at the door: no "Checka in ändå"
  assert.deepEqual(keys(B.partsHTML("shut", LOBBY, { d: 900, next: n, o: null, later: true }, HAS)), ["open", "way", "lobby"]);   // it opens later today: a place to meet tonight
});

test("10 drinks or more at a closed bar: the way home, never another bar", () => {
  const t = load().partsHTML("shut", LOBBY, { d: 20, home: true, next: null }, HAS);
  assert.match(t, /Ta dig hem/); assert.ok(!keys(t).includes("open"));
});

test("what is coming, while it is calm: friends by name, others only from 3, nothing at a full bar", () => {
  const { soonText } = load(), r = (name) => ({ name });
  assert.equal(soonText([r("Oskar")], null, 0), "Oskar är på väg");
  assert.equal(soonText([r("Oskar"), r("Ida")], { title: "Pubquiz", n: 7 }, 1), "Oskar och Ida är på väg · 7 går på Pubquiz");
  assert.equal(soonText([], { title: "Pubquiz", n: 2 }, 0), ""); assert.equal(soonText([r("Oskar")], null, 3), "");
  assert.equal(load({ lang: "en" }).soonText([r("Oskar")], { title: "Quiz", n: 3 }, 0), "Oskar is on the way · 3 go to Quiz");
});

test("a red day and the evening before it: the hours can be others (list of js/oppet.js; without it no line)", () => {
  const red = { "2027-01-06": { n: "trettondagen" } }, B = load({ red });
  assert.equal(B.redText(Date.parse("2027-01-05T20:00:00Z")), "I morgon är det trettondagen. Öppettiderna kan vara annorlunda.");
  assert.equal(B.redText(Date.parse("2027-01-06T20:00:00Z")), "I dag är det trettondagen. Öppettiderna kan vara annorlunda.");
  assert.equal(B.redText(Date.parse("2027-01-07T01:00:00Z")), "I dag är det trettondagen. Öppettiderna kan vara annorlunda.");   // the night still belongs to the day before
  assert.equal(B.redText(Date.parse("2027-01-08T20:00:00Z")), ""); assert.equal(load().redText(Date.parse("2027-01-06T20:00:00Z")), "");
});

test("no emoji, no push to drink, tokens only, still with reduced motion (no animation at all)", () => {
  const js = read("js/barhere.js").replace(/\/\*[\s\S]*?\*\//g, ""), css = read("barhere.css");
  assert.doesNotMatch(js, /\p{Extended_Pictographic}/u); assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ""), /#[0-9a-f]{3,8}\b|animation|transition/i);
  assert.doesNotMatch(js, /skål|en öl till|en till öl/i);
});
