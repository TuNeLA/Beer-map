// lane people (1 Jan 2027, research R1 6.4 + T6 S3): WHEN a friend lands on the map, and what the tag says. File: docs/js/landing.js.
// Old code (b6d196de): no landing.js. A new friend just stood there, one who moved jumped.
import test from "node:test";
import assert from "node:assert/strict";
import { loadScript } from "./load.mjs";

const BARS = { pit: { id: "pit", name: "Pitchers", lat: 60.14997, lng: 15.18679 }, par: { id: "par", name: "La Parma Pub & Restaurang", lat: 60.15124, lng: 15.18797 } };
const hav = (a, b, c, d) => Math.hypot((a - c) * 111320, (b - d) * 55400);
const MIN = 60e3;
function world(o = {}) {
  const st = { sheet: false, moving: false, hidden: false, up: 20000, cls: o.cls || "", clock: Date.parse("2027-01-15T20:00:00Z") };
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [st.clock])); } static now() { return st.clock; } }
  const doc = { addEventListener() {}, get hidden() { return st.hidden; }, get visibilityState() { return st.hidden ? "hidden" : "visible"; }, documentElement: { classList: { contains: () => st.moving } },
    getElementById: (id) => (id === "sheet" ? { hidden: !st.sheet } : null), querySelectorAll: (s) => (st.cls && s.includes(st.cls) ? [{ hidden: false, getClientRects: () => [1] }] : []), querySelector: () => null };
  const PN = { U: { drinks: (b) => b.beer_count | 0, haversine: hav, timeHM: (s) => s.slice(11, 16) }, s: { beers: [], checkins: [], lastLoc: null, markerById: {} },
    map: { on() {}, getZoom: () => o.zoom || 16, getCenter: () => ({ lat: 60.1500, lng: 15.1870 }), getBounds: () => ({ pad: () => ({ contains: (ll) => !(o.out && o.out(ll)) }) }), distance: (a, b) => hav(a.lat, a.lng, b[0], b[1]) } };
  const W = { PN, Date: Clock, I18N: { lang: o.lang || "sv" }, OLNU_STORE: !!o.store, performance: { now: () => st.up }, document: doc, matchMedia: () => ({ matches: !!o.reduced }), setTimeout: () => 0, clearTimeout() {},
    BARS: { byId: (id) => BARS[id] || null, assign: (l) => { const perBar = {}, rest = []; l.forEach((b) => { const k = b.precise && Object.keys(BARS).find((i) => hav(b.lat, b.lng, BARS[i].lat, BARS[i].lng) < 30); if (k) (perBar[k] = perBar[k] || { bar: BARS[k], beers: [] }).beers.push(b); else rest.push(b); }); return { perBar, rest }; } } };
  for (const f of ["js/bordet.js", "js/sincewhen.js", "js/landing.js"]) loadScript(f, W);
  const poll = (beers, cis, later) => { st.clock += later == null ? 15e3 : later; PN.s.beers = beers; PN.s.checkins = cis || []; PN.landing.data(); return Array.from(PN.landing._queue(), (x) => x.who.map((c) => c.name).join("+") + "@" + (x.who[0].bar ? x.who[0].bar.id : "free")); };
  const ago = (m) => new Date(st.clock - m * MIN).toISOString();
  const pin = (f, at, m, x = {}) => Object.assign({ id: f, friend_name: f, beer_count: 1, precise: true, created_at: ago(m == null ? 60 : m), lat: at.lat, lng: at.lng }, x);
  return { st, PN, W, poll, pin, ago, L: PN.landing, held: () => Object.keys(PN.bordet._held).join(" ") };
}
const FREE = { lat: 60.1470, lng: 15.1830 };

test("the first data is no news; the friend who is new at a bar in the next poll lands, and only he is held back in the picture", () => {
  const w = world(), a = w.pin("Oskar", BARS.pit); assert.deepEqual(w.poll([a]), []); assert.equal(w.held(), "");
  assert.deepEqual(w.poll([a, w.pin("Ida", BARS.pit, 0.2)]), ["Ida@pit"]); assert.equal(w.held(), "pit|ida"); assert.ok(w.L.did("Ida"), "the old 'new pin' pop (alive2.js) leaves her alone"); assert.ok(!w.L.did("Oskar"));
  assert.equal(w.PN.since.map({ b: w.PN.s.beers[1], name: "Ida", ci: null }, w.st.clock), "nyss", "this phone saw her come: the time at the place is known without a check-in");
  w.L.go(); assert.deepEqual(w.poll(w.PN.s.beers.slice()), [], "the same people again: nothing");
});
test("[bug] the friends come first, the list of bars a little later: nobody moved, so nobody 'arrives' and no face is held back", () => {
  const w = world(), full = w.W.BARS.assign, all = () => [w.pin("Ida", BARS.pit, 60), w.pin("Oskar", BARS.pit, 50), w.pin("Lisa", BARS.pit, 40)], ci = () => [{ bar_id: "pit", name: "Lisa", is_friend: true, lat: BARS.pit.lat, lng: BARS.pit.lng, created_at: new Date(Date.parse("2027-01-15T19:30:00Z")).toISOString() }];
  w.W.BARS.assign = (l) => ({ perBar: {}, rest: l }); assert.deepEqual(w.poll(all(), ci()), []);
  w.W.BARS.assign = full; assert.deepEqual(w.poll(all(), ci(), 26e3), [], "26 s later the bars are known"); assert.equal(w.held(), ""); assert.ok(!w.L.did("Ida"));
  w.W.BARS.assign = (l) => ({ perBar: {}, rest: l }); assert.deepEqual(w.poll(all(), ci()), []); w.W.BARS.assign = full; w.poll(all(), ci());
  assert.deepEqual(w.poll([w.pin("Ida", BARS.par, 60), ...all().slice(1)], ci()), ["Ida@par"], "a real move is still news");
  const v = world(); v.poll([v.pin("Ida", FREE, 60)]); assert.deepEqual(v.poll([v.pin("Ida", FREE, 60)], [{ bar_id: "pit", name: "Ida", is_friend: true, lat: BARS.pit.lat, lng: BARS.pit.lng, created_at: v.ago(0) }]).length, 0, "her pin stays on the street: no landing at the bar from a check-in alone");
});
test("from one bar to an other = a landing at the new bar; from a bar to the street = no landing (the map's own fade)", () => {
  const w = world(); w.poll([w.pin("Ida", BARS.pit), w.pin("Oskar", BARS.pit)]); assert.deepEqual(w.poll([w.pin("Ida", BARS.par), w.pin("Oskar", BARS.pit)]), ["Ida@par"]);
  assert.equal(w.held(), "par|ida"); assert.deepEqual(w.poll([w.pin("Ida", FREE), w.pin("Oskar", BARS.pit)]), []); assert.equal(w.held(), "", "a landing that never started does not keep her out of the row");
});
test("a pin that some polls missed is no news (back within 10 min at the same place); after that it is", () => {
  const w = world(), a = () => [w.pin("Ida", BARS.pit), w.pin("Oskar", BARS.pit)], alone = () => [w.pin("Oskar", BARS.pit)]; w.poll(a()); w.poll(alone()); assert.deepEqual(w.poll(a()), []);
  for (let i = 0; i < 6; i++) w.poll(alone(), [], 2 * MIN); assert.deepEqual(w.poll(a()), ["Ida@pit"]);
  w.poll(alone()); assert.deepEqual(w.poll([w.pin("Ida", BARS.par), ...alone()]), ["Ida@par"], "back at an other bar = she came there");
});
test("a pin of 19:10 that shows up for the first time (a new friend, or she was hidden) is not an arrival, and we do not claim a time at the place", () => {
  const w = world(); w.poll([]); assert.deepEqual(w.poll([w.pin("Ida", BARS.pit, 70)]), []); assert.equal(w.PN.since.of({ b: w.PN.s.beers[0], name: "Ida", ci: null }, w.st.clock).kind, "night");
});
test("a rough place (over 100 m) never lands: a fall says 'exactly here'", () => {
  const w = world(); w.poll([]); assert.deepEqual(w.poll([w.pin("Ida", FREE, 0.2, { precise: false })]), []); assert.equal(w.held(), "");
});
test("an old story is not told as news: 10 minutes without a poll, then she only stands there; with a check-in of 5 minutes she lands", () => {
  const w = world(); w.poll([]); assert.deepEqual(w.poll([w.pin("Ida", BARS.pit, 60)], [], 10 * MIN), []);
  const v = world(); v.poll([]); v.st.clock += 10 * MIN; assert.deepEqual(v.poll([v.pin("Ida", BARS.pit, 60)], [{ bar_id: "pit", name: "Ida", is_friend: true, lat: BARS.pit.lat, lng: BARS.pit.lng, created_at: v.ago(5) }]), ["Ida@pit"]);
});
test("12 friends in one poll: 3 landings at most, the ones in the middle of the screen; the other nine are simply there", () => {
  const w = world(); w.poll([]); const q = w.poll(Array.from({ length: 12 }, (_, i) => w.pin("V" + i, { lat: 60.1500 + (i + 2) * 0.0004, lng: 15.1870 }, 0.2)).concat([]));
  assert.equal(q.length, 3); assert.deepEqual(q.map((x) => x.split("@")[0]), ["V0", "V1", "V2"]);
  const v = world(); v.poll([]); assert.deepEqual(v.poll(["A", "B", "C", "D"].map((n) => v.pin(n, BARS.pit, 0.2))), ["A+B+C+D@pit"], "four friends who come to one bar together = one landing"); 
});
test("never in the first 10 s, over a sheet, while the map moves, in the background, or when somebody walks home or needs a pickup", () => {
  for (const [k, set] of [["start", (s) => { s.up = 9000; }], ["sheet", (s) => { s.sheet = true; }], ["moving", (s) => { s.moving = true; }], ["hidden", (s) => { s.hidden = true; }], ["safety", (s) => { s.cls = ".hx-walk"; }], ["safety", (s) => { s.cls = ".pk-pin"; }], ["card", (s) => { s.cls = ".leaflet-popup"; }]]) {
    const w = world(); w.poll([]); set(w.st); assert.deepEqual(w.poll([w.pin("Ida", BARS.pit, 0.2)]), [], k); assert.equal(w.L.stats.skip, k); assert.equal(w.held(), "", k + ": she is in the picture at once"); assert.ok(!w.L.did("Ida"));
  }
});
test("out of the screen or far out (under zoom 11): nothing plays", () => {
  const w = world({ out: () => true }); w.poll([]); assert.deepEqual(w.poll([w.pin("Ida", BARS.pit, 0.2)]), []); assert.equal(w.held(), "");
  const v = world({ zoom: 10 }); v.poll([]); assert.deepEqual(v.poll([v.pin("Ida", BARS.pit, 0.2)]), []);
});
test("reduced motion and store builds: no face is held back (nothing falls), the tag may still come", () => {
  for (const o of [{ reduced: true }, { store: true }]) { const w = world(o); w.poll([]); assert.deepEqual(w.poll([w.pin("Ida", BARS.pit, 0.2)]), ["Ida@pit"]); assert.equal(w.held(), ""); }
});
test("two friends with the same name: nobody can say who moved, so the map tells no news about them", () => {
  const w = world(), L = (id, at) => Object.assign(w.pin("Lisa", at, 60), { id }); w.poll([L(1, BARS.pit), L(2, BARS.par)]); assert.deepEqual(w.poll([L(2, BARS.par)]), [], "the first Lisa went home: the other one did not 'come' to La Parma");
  assert.deepEqual(w.poll([L(2, BARS.par), L(3, BARS.pit)]), []);
});
test("the tag says who and where, in a few words", () => {
  const who = (...n) => n.map((x) => ({ name: x, bar: BARS.pit })), sv = world().L._text, en = world({ lang: "en" }).L._text, X = (w, n1) => ({ who: w, n1, bar: null });
  assert.equal(sv(X(who("Lisa"), 1), {}), "Lisa på Pitchers"); assert.equal(sv(X(who("Lisa", "Erik"), 2), {}), "Lisa och Erik på Pitchers"); assert.equal(sv(X(who("Lisa", "Erik", "Ida"), 3), {}), "Lisa +2 på Pitchers");
  assert.equal(sv(X(who("Ida"), 3), {}, true), "Tre vänner på Pitchers", "the third friend at the table"); assert.equal(sv(X(who("Ida"), 4), {}, false), "Ida på Pitchers");
  assert.equal(sv(X(who("Ida"), 1), { me: true }), "Ida är här", "I sit there too"); assert.equal(en(X(who("Ida", "Lisa"), 2), { me: true }), "Ida and Lisa are here"); assert.equal(en(X(who("Ida"), 3), {}, true), "Three friends at Pitchers");
  assert.equal(sv({ who: [{ name: "Lisa", bar: BARS.par }], n1: 1 }, {}), "Lisa på La Parma");
});
