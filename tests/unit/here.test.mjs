// Lane locate (1 Jan 2027, research T17-location spec B): an old or a rough place is never "here".
// PN.herePlace() (js/locate.js) and the parts that send my place to other people or count metres from it:
// "Hämta mig" (js/skjuts.js), ride v2 (js/ride.js), "Hitta" (js/hitta.js), the invite (js/invite.js), SKÅL! (js/bold-bump.js).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { DOCS, functionSource, loadScript } from "./load.mjs";

const read = (f) => fs.readFileSync(path.join(DOCS, f), "utf8"), MIN = 60e3, now = () => Date.now();
const U = loadScript("js/util.js").U;
const LUD = { lat: 60.1496, lng: 15.1878 }, PIT = { lat: 60.14997, lng: 15.18679, name: "Pitchers" };
const plain = (o) => JSON.parse(JSON.stringify(o === undefined ? null : o));
// the page with my places: last = the place on the map (PN.s.lastLoc), gps = the newest reading ({acc, ago, seen}: its own time, and when the app got it)
function page(last, gps) {
  const W = loadScript("js/locate.js", { U, PN: { s: { lastLoc: last || null } } });
  if (gps) W.FASTPOS = { last: { pos: { coords: { latitude: gps.lat || LUD.lat, longitude: gps.lng || LUD.lng, accuracy: gps.acc }, timestamp: now() - gps.ago }, at: now() - (gps.seen == null ? gps.ago : gps.seen) } };
  return W;
}

/* ---------- 1. the helper ---------- */
test("here: exact and 1 min old = here, with its accuracy and its time", () => {
  const at = now() - MIN, h = plain(page({ ...LUD, acc: 20, at }).PN.herePlace());
  assert.deepEqual(h, { ...LUD, acc: 20, at });
});
test("here: too old, too rough, no time, no accuracy, nothing at all = null", () => {
  const none = (l, o) => assert.equal(page(l).PN.herePlace(o), null, JSON.stringify(l));
  none(null); none({ ...LUD, acc: 20, at: now() - 3 * MIN }); none({ ...LUD, acc: 400, at: now() }); none({ ...LUD, acc: 20, at: 0 }); none({ ...LUD, acc: null, at: now() }); none({ ...LUD });
  none({ ...LUD, acc: 20, at: now() - 6 * MIN }, { maxAge: 5 * MIN });
});
test("here: the caller says how old (5 min for a pick-up) and how rough", () => {
  const l = { ...LUD, acc: 40, at: now() - 4 * MIN };
  assert.ok(page(l).PN.herePlace({ maxAge: 5 * MIN })); assert.equal(page(l).PN.herePlace({ maxAge: 5 * MIN, maxAcc: 30 }), null);
});
test("here: the newest exact place wins; a rough new reading does not push out an exact one", () => {
  const old = { ...PIT, acc: 20, at: now() - 1.5 * MIN };
  assert.equal(page(old, { acc: 15, ago: 10e3 }).PN.herePlace().lat, LUD.lat);
  assert.equal(page(old, { acc: 900, ago: 10e3 }).PN.herePlace().lat, PIT.lat);
});
test("here: a reading is as old as itself, not as new as the moment when the browser gave it", () => {
  assert.equal(page(null, { acc: 15, ago: 4 * MIN, seen: 0 }).PN.herePlace(), null);
});
test("here: a part that sets my place from the GPS keeps the accuracy and the time; any other point has none", () => {
  const W = page(null, { acc: 18, ago: 5e3 });
  const p = plain(W.PN.placeOf(LUD.lat, LUD.lng)); assert.equal(p.acc, 18); assert.ok(now() - p.at < 20e3 && p.at > 0);
  const q = plain(W.PN.placeOf(PIT.lat, PIT.lng)); assert.equal(q.acc, null); assert.equal(q.at, 0);
  assert.match(read("app.js"), /setLastLoc: function \(la, ln, acc, at\) \{ PN\.s\.lastLoc = PN\.placeOf/);
});

/* ---------- 2. "Hämta mig" ---------- */
const YEST = { ...LUD, acc: 20, at: now() - 24 * 60 * MIN };
// the real fix() of js/skjuts.js. gps = {acc} answers, null = never answers, "no" = an error. ci = my check-in
function pickup({ last, gps = null, ci = null }) {
  const src = read("js/skjuts.js"), W = page(last), fns = ["fix", "knownPlace"].map((n) => functionSource(src, n)).filter(Boolean).join("\n");
  const ctx = vm.createContext({ U, Date, Promise, isFinite, setTimeout, window: { PN: W.PN }, A: { lastLoc: () => last, myCheckin: () => ci },
    navigator: { geolocation: { getCurrentPosition(ok, err) { if (gps === "no") err({ code: 3 }); else if (gps) ok({ coords: { latitude: gps.lat || LUD.lat, longitude: gps.lng || LUD.lng, accuracy: gps.acc } }); } } } });
  vm.runInContext(fns, ctx); return (live) => ctx.fix(30, live).then(plain);
}
test("Hämta mig: no GPS answer and a place from yesterday = no place goes out (old: yesterday's place as 'here')", async () => {
  assert.equal(await pickup({ last: YEST })(), null);
  assert.equal(await pickup({ last: YEST, gps: "no" })(), null);
});
test("Hämta mig: no GPS answer, 3 min ago I was here = that place, with its accuracy", async () => {
  const p = await pickup({ last: { ...LUD, acc: 25, at: now() - 3 * MIN } })(); assert.equal(p.lat, LUD.lat); assert.equal(p.acc, 25);
});
test("Hämta mig: no GPS answer, checked in at Pitchers 1 h ago = Pitchers; 4 h ago = nothing", async () => {
  const ci = (h) => ({ ...PIT, at: now() - h * 60 * MIN });
  assert.equal((await pickup({ last: YEST, ci: ci(1) })()).bar, "Pitchers"); assert.equal(await pickup({ last: YEST, ci: ci(4) })(), null);
});
test("Hämta mig: a rough reading goes out with its accuracy, or as my bar when the bar lies inside the circle", async () => {
  const ci = { ...PIT, at: now() - 60 * MIN };
  assert.equal((await pickup({ last: null, gps: { acc: 600 } })()).acc, 600);
  assert.equal((await pickup({ last: null, gps: { acc: 600 }, ci })()).bar, "Pitchers");
  assert.equal((await pickup({ last: null, gps: { acc: 600, lat: 60.3, lng: 15.4 }, ci })()).acc, 600);
});
test("the car on the other one's map: no exact answer = nothing goes out, so it never jumps back", async () => {
  const last = { ...LUD, acc: 25, at: now() - 3 * MIN };
  for (const gps of [null, "no", { acc: 700 }]) assert.equal(await pickup({ last, gps })(true), null);
  assert.equal((await pickup({ last, gps: { acc: 12 } })(true)).acc, 12);
  assert.match(read("js/ride.js"), /fix\(3500, true\)/); assert.match(read("js/skjuts.js"), /fix\(6000, true\)\.then\(function \(p\) \{ if \(p && mineLive\(\)\) call\("pickup_ping"/);
});
test("ride v2: the form starts with no old place, and a rough one is not the place to meet", () => {
  const s = functionSource(read("js/ride.js"), "locate"); assert.match(s, /herePlace\(\{ maxAge: 5 \* 60e3 \}\)/); assert.match(s, /!\(p\.acc > 100\)/); assert.doesNotMatch(s, /lastLoc/);
});

/* ---------- 3. "Hitta", SKÅL!, the invite ---------- */
function myPos(last, gps) {
  const W = page(last), ctx = vm.createContext({ isFinite, Promise, setTimeout: (f) => setTimeout(f, 30), window: { PN: W.PN },
    A: { lastLoc: () => last, setLastLoc() {}, getPosition: () => gps === null ? new Promise(() => {}) : gps === "no" ? Promise.reject({ code: 3 }) : Promise.resolve({ coords: { latitude: LUD.lat, longitude: LUD.lng, accuracy: gps.acc } }) } });
  vm.runInContext(functionSource(read("js/hitta.js"), "myPos"), ctx); return ctx.myPos().then(plain);
}
test("Hitta: metres only from where I am now (old: from where I was 3 h ago)", async () => {
  const old = { ...PIT, acc: 20, at: now() - 180 * MIN };
  for (const gps of [null, "no", { acc: 800 }]) assert.equal(await myPos(old, gps), null);
  assert.equal((await myPos(old, { acc: 20 })).lat, LUD.lat); assert.equal((await myPos({ ...PIT, acc: 20, at: now() - MIN }, null)).lat, PIT.lat);
});
test("SKÅL!: an old place is not sent as '60 m, now'", () => {
  const cur = (last) => { const ctx = vm.createContext({ fix: null, Date, isFinite, window: { PN: page(last).PN }, A: { lastLoc: () => last } }); vm.runInContext(functionSource(read("js/bold-bump.js"), "curFix"), ctx); return plain(ctx.curFix()); };
  assert.equal(cur(YEST), null); assert.equal(cur({ ...LUD, acc: 33, at: now() - MIN }).acc, 33);
});
test("invite 'Där jag är nu' with a rough place: says so and saves nothing", async () => {
  const run = async (acc) => {
    const st = { lat: null, lng: null }, said = [], src = functionSource(read("js/invite.js"), "gpsPick");
    const ctx = vm.createContext({ st, gpsBusy: false, L: (s) => s, isBar: () => false, homeLabel: () => "Här", nearNamed: () => null, retitle() {}, drawWhere() {}, A: { toast: (t) => said.push(t), getPosition: () => Promise.resolve({ coords: { latitude: LUD.lat, longitude: LUD.lng, accuracy: acc } }) } });
    vm.runInContext(src, ctx); const ok = await new Promise((res) => ctx.gpsPick(null, null, res)); return { ok, lat: st.lat, said };
  };
  assert.deepEqual(await run(400), { ok: false, lat: null, said: ["Vi vet inte exakt var du är. Välj krog eller tryck på kartan."] });
  assert.equal((await run(15)).lat, LUD.lat);
});

/* ---------- 4. checked in, but gone ---------- */
const gone = (ciMin, beerMin) => { const W = page(null), st = W.LOCATE._st; W.PN.myCheckin = () => (ciMin == null ? null : { ...PIT, at: now() - ciMin * MIN }); W.PN.myBeer = () => (beerMin == null ? null : { updated_at: new Date(now() - beerMin * MIN).toISOString() });
  return (cur, state) => { st.s = state || "free"; st.cur = cur && { lat: 60.1478, lng: 15.1862, acc: 15, at: now() - MIN, k: "me", ...cur }; return W.PN.meAway([PIT.lat, PIT.lng]); }; };   // 240 m from Pitchers
test("checked in at Pitchers, 'find me' is on, an exact place 240 m away = I have left it (old: my face stayed at the bar)", () => {
  const f = gone(90); assert.equal(f({}, "follow"), true); assert.equal(f({}, "free"), true, "and it stays so when I drag the map");
});
test("one reading 240 m off means nothing by itself (a phone in a house); two, 45 s apart, do; 600 m does at once; back at the bar = at the bar", () => {
  const f = gone(90); assert.equal(f({ at: now() - 3 * MIN }), false); assert.equal(f({ at: now() - 2.8 * MIN }), false); assert.equal(f({ at: now() - MIN }), true);
  assert.equal(f({ lat: PIT.lat, lng: PIT.lng, at: now() - 0.5 * MIN }), false); assert.equal(f({ at: now() }), false, "then it starts again");
  assert.equal(gone(90)({ lat: 60.1446 }), true); assert.equal(gone(90)({ lat: 60.1446, k: "none", at: now() - 40 * MIN }), true, "also when that place is over 30 min old");
});
test("a place from before the check-in or the drink, a near one or a rough one says nothing", () => {
  assert.equal(gone(0.2)({}, "follow"), false); assert.equal(gone(90, 0.2)({}, "follow"), false);
  assert.equal(gone(90)({ lat: 60.1496 }, "follow"), false); assert.equal(gone(90)({ acc: 400, k: "rough" }, "follow"), false); assert.equal(gone(90)(null, "follow"), false);
});
