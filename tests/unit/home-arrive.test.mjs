// SAFETY (research T17 spec A + the hard rule in CLAUDE.md, 1 Jan 2027): Följ mig hem never says "Lisa är hemma" too early, and a rough
// position is never an exact pin. The REAL functions of docs/js/hemfolj.js (and sos.js blur) run here, no browser.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { functionSource, DOCS } from "./load.mjs";
import { phone, haversine } from "./home-rig.mjs";

const HOME = { lat: 60.158, lng: 15.19 }, M = 1 / 111195, sos = phone().PN.sos, src = fs.readFileSync(DOCS + "/js/hemfolj.js", "utf8");
const consts = (/var DOOR_M = [^;]+;/.exec(src) || [""])[0], rough = +(/ROUGH_M = (\d+)/.exec(src) || [0, 100])[1];
const K = Object.fromEntries([...consts.matchAll(/([A-Z_]+) = ([\d.e]+)/g)].map((m) => [m[1], +m[2]]));
const has = (n) => new RegExp("function " + n + "\\(").test(src);
const loadFunctions = (names, scope, file) => { const c = vm.createContext(Object.assign({ console }, scope)), s = file ? fs.readFileSync(DOCS + "/js/" + file, "utf8") : src; names.forEach((n) => vm.runInContext(functionSource(s, n), c)); Object.assign(scope, { ctx: c }); return Object.fromEntries(names.map((n) => [n, c[n]])); };   // of THIS file (draw() lives in many)

// steps = [metres from the door, accuracy, second] → the second when the friends are told "hemma", or null
function walkHome(steps, o = {}) {
  let told = null; const mine = { live: true }, T0 = 1e9;
  const scope = { ...K, now: 0, home: () => HOME, mine, track: { fix: null, near: 0, homeAt: 0, homeLast: 0, closeAt: 0, sentAt: 0 }, U: { haversine }, arrive: () => { if (told === null) told = (scope.track.fix.at - T0) / 1000; }, Math, Date: { now: () => scope.now } };
  const fns = loadFunctions(["arrivedCheck"].concat(has("inside") ? ["inside"] : []), scope);
  for (const [d, acc, t] of steps) { scope.now = T0 + t * 1000; scope.track.fix = { lat: HOME.lat + d * M, lng: HOME.lng, acc, at: scope.now }; fns.arrivedCheck(); }
  return o.scope ? { scope, fns } : told;
}

test("a bad reading never says 'hemma': 140 m from the door with ±400 m, and 100 m with ±120 m", () => {
  assert.equal(walkHome([[140, 400, 0], [140, 400, 1], [140, 400, 30], [140, 400, 60]]), null);
  assert.equal(walkHome([[100, 120, 0], [100, 120, 1], [100, 120, 30]]), null);
  assert.equal(walkHome([[5, 120, 0], [5, 120, 30]]), null, "also at the door: we do not know it");
});
test("a good reading 58 m from the door is not home", () => { assert.equal(walkHome([[58, 10, 0], [58, 10, 1], [58, 10, 30]]), null); });
test("at the door for 20 s with a good reading = home", () => {
  assert.equal(walkHome([[30, 10, 0], [30, 10, 1], [30, 10, 10]]), null, "only 10 s"); assert.equal(walkHome([[30, 10, 0], [20, 12, 10], [10, 15, 20]]), 20);
});
test("a bad reading between two good ones changes nothing; walking on starts over; a long silence starts over", () => {
  assert.equal(walkHome([[30, 10, 0], [30, 300, 10], [30, 10, 21]]), 21); assert.equal(walkHome([[30, 10, 0], [90, 10, 10], [30, 10, 21]]), null);
  assert.equal(walkHome([[30, 10, 0], [30, 10, 600]]), null); assert.equal(walkHome([[30, 10, 0], [30, 10, 600], [30, 10, 621]]), 621);
});
test("no live walk or no saved home: nothing", () => {
  const { scope, fns } = walkHome([[10, 10, 0]], { scope: true }); scope.mine.live = false; scope.track.homeAt = 1; let n = 0; scope.ctx.arrive = () => n++; fns.arrivedCheck(); assert.equal(n, 0);
});
test("indoors with no good reading for 2 minutes: the banner asks 'Inne? Tryck Hemma.'", () => {
  const { scope, fns } = walkHome([[120, 15, 0]], { scope: true }); scope.track.closeAt = scope.now; assert.equal(fns.inside(), false); scope.now += 121e3; assert.equal(fns.inside(), true); assert.match(src, /if \(inside\(\)\) sub = L\("Inne\? Tryck Hemma\."/);
});

// ---------- a rough place is never an exact pin ----------
function pinger(fix, sentAt = 0) {
  const out = [], scope = { ...K, ROUGH_M: rough, MOVE_M: 10, PING_MS: 15000, U: { haversine }, Date: { now: () => 1e9 }, track: { fix: { at: 1e9, ...fix }, sent: null, sentAt }, mine: { id: 1, live: true }, call: (n, b) => { out.push(b); return { then() {} }; }, window: { PN: { sos } }, Math, Object };
  loadFunctions(["maybePing"].concat(["isRough", "soft"].filter(has)), scope).maybePing(false); return out;
}
test("SEND: a reading worse than 100 m goes out rounded, with its accuracy, never as an exact point", () => {
  const exact = pinger({ lat: 60.15112, lng: 15.18761, acc: 20 }); assert.deepEqual([exact[0].p_lat, exact[0].p_lng, exact[0].p_acc], [60.15112, 15.18761, 20]);
  for (const acc of [101, 400, 800, 3000]) { const [b] = pinger({ lat: 60.15112, lng: 15.18761, acc }); assert.equal(b.p_acc, acc); assert.ok(haversine(b.p_lat, b.p_lng, 60.15112, 15.18761) > 5, "moved off the exact point (" + acc + ")"); assert.equal(sos.read(b.p_lat + "," + b.p_lng).kind, "area"); }
});
test("SEND: a good place of the last minute is not replaced by a bad one; after a minute a ring is better than silence", () => {
  assert.equal(pinger({ lat: 60.151, lng: 15.187, acc: 800 }, 1e9 - 20e3).length, 0); assert.equal(pinger({ lat: 60.151, lng: 15.187, acc: 800 }, 1e9 - 61e3).length, 1); assert.equal(pinger({ lat: 60.151, lng: 15.187, acc: 20 }, 1e9 - 20e3).length, 1);
});
test("SEND: the start of a walk follows the same rule", () => {
  const { softPos } = loadFunctions(["softPos", "soft", "isRough"], { ROUGH_M: rough, window: { PN: { sos } } });
  const good = { coords: { latitude: 60.15112, longitude: 15.18761, accuracy: 30 } }, bad = { coords: { latitude: 60.15112, longitude: 15.18761, accuracy: 500 } };
  assert.equal(softPos(good), good); assert.equal(softPos(null), null); const b = softPos(bad).coords; assert.ok(haversine(b.latitude, b.longitude, 60.15112, 15.18761) > 5); assert.equal(b.accuracy, 500); assert.match(src, /pos = softPos\(pos\);/);
});
function map(w) {
  const on = []; const thing = (k) => (ll, o) => { const x = { k, ll, o, addTo() { on.push(x); return x; }, on() { return x; }, setLatLng(p) { x.ll = p; return x; }, setRadius(r) { x.o.radius = r; return x; }, setLatLngs() { return x; }, getElement: () => null }; return x; };
  const layers = {}, scope = { ROUGH_M: rough, A: { map: {} }, P: { watching: [w] }, layers, esc: (s) => s, initial: () => "L", info() {}, L: (s) => s, U: { haversine }, window: { PN: { sos, airline: (x, y) => thing("line")([x, y]) }, L: { circle: thing("circle"), marker: thing("marker"), polyline: thing("line"), divIcon: (o) => o, layerGroup: () => ({ addTo() { return this; }, remove() { on.length = 0; } }) } }, String, Object, Math, sv: () => true };
  const { draw } = loadFunctions(["draw", "isRough", "ringOf", "roughly", "aboutHTML", "dist"].filter(has), scope); draw(); return { on, draw, scope };
}
const lisa = { id: 4, name: "Lisa", live: true, lat: 60.15112, lng: 15.18761, acc: 15, age_s: 3, home_lat: 60.158, home_lng: 15.19 };
test("SHOW: a good place = a pin; worse than 100 m = a ring with 'ungefär här', no pin, no line, not the exact point", () => {
  const good = map(lisa); assert.ok(good.on.some((x) => x.k === "marker" && x.o.icon.className === "hf-pin")); assert.ok(good.on.some((x) => x.k === "line"));
  const bad = map({ ...lisa, acc: 800 }), pin = bad.on.filter((x) => x.k === "marker" && x.o.icon.className === "hf-pin"), ring = bad.on.find((x) => x.k === "circle" && x.o.className === "hf-ring"), says = bad.on.find((x) => x.k === "marker" && x.o.icon.className === "hf-about");
  assert.equal(pin.length, 0, "no exact pin"); assert.ok(ring && ring.o.radius >= 800); assert.match(ring.o.color, /^#[0-9a-f]{6}$/i, "the map wants a real colour");
  assert.ok(Math.abs(haversine(says.ll[0], says.ll[1], ring.ll[0], ring.ll[1]) - ring.o.radius) < ring.o.radius * 0.02, "the words stand at the top of the ring, clear of the bars in it"); assert.match(says.o.icon.html, /<b>Lisa, ungefär här<\/b><small>inom 2,5 km · nyss<\/small>/); assert.ok(!bad.on.some((x) => x.k === "line")); assert.ok(!bad.on.some((x) => x.ll[0] === 60.15112));
});
test("SHOW: the pin turns into a ring and back when the accuracy changes", () => {
  const m = map({ ...lisa }), cls = () => m.on.filter((x) => x.k === "marker").map((x) => x.o.icon.className).join(); assert.match(cls(), /hf-pin/);
  m.scope.P.watching[0].acc = 400; m.draw(); assert.match(cls(), /hf-about/); assert.doesNotMatch(cls(), /hf-pin/); m.scope.P.watching[0].acc = 12; m.draw(); assert.match(cls(), /hf-pin/); assert.doesNotMatch(cls(), /hf-about/);
});
test("the friend's alarm 'har inte svarat': a rough last place is 'ungefär', with how wrong it can be", async () => {
  const say = (o, acc) => { const p = phone({ fix: { lat: 60.148, lng: 15.185, acc: 10 } }); if (acc) p.w.HEMFOLJ._poll = () => ({ watching: [{ id: 3, acc }] }); p.PN.sos.silent({ walk_id: 3, name: "Oskar", due_at: "2026-11-21T00:20:00Z", alert_at: "x", last_at: "2026-11-21T00:25:00Z", last_lat: 60.1511, last_lng: 15.1876, ...o }, () => {}); return p.card().textContent; };
  assert.match(say({}, 20), /370 m från dig|3[5-9]0 m från dig/); assert.doesNotMatch(say({}, 20), /ngefär/); assert.match(say({}, 800), /Ungefär .*Ungefärlig plats\. Den kan vara 5 km fel/);
  assert.match(say({ last_lat: 60.15, last_lng: 15.19 }), /Ungefärlig plats\. Den kan vara 1 km fel/, "the walk is over: the numbers themselves say it"); assert.match(say({ last_lat: null }), /Vi har ingen plats/);
});
test("a live walk: auto-home does not switch the alarm off from 150 m (autohome.js)", () => {
  const a = fs.readFileSync(DOCS + "/js/autohome.js", "utf8"); const { walkOn } = loadFunctions(["walkOn"], { window: { HEMFOLJ: { _mine: () => ({ live: true }) } } }, "autohome.js"); assert.equal(walkOn(), true); assert.match(a, /if \(walkOn\(\)\) \{ st\.run = null; st\.why = "walk"; return; \}/);
  assert.match(a, /if \(saidHome\(\)\) \{ st\.run = null; st\.why = "said"; return; \}/, "and no second 'Välkommen hem' after my own tap");
});
test("auto-home (nobody tapped): my own answer at the edge of the home zone, but 'hemma' for the friends only after two readings at the door", async () => {
  const at = (m, acc = 20) => ({ lat: HOME.lat + m * M, lng: HOME.lng, acc });
  const go = async (...steps) => { const p = phone({ files: ["later", "alarm", "hemma", "where", "sos", "care", "autohome"], home: HOME, fix: null }); for (const s of steps) { p.w.AUTOHOME._fix(s); await p.run(60e3); } return p; };
  const told = (p) => [p.ikv(), p.rpcs("check_out").length, p.rpcs("mark_home").length, p.rpcs("stop_beer").length, p.pushes("home").length];
  assert.deepEqual(told(await go(at(140), at(140), at(140), at(138), at(141))), ["hemma", 1, 0, 0, 0], "140 m from the door, still: she may sit in the snow. The friends read 'ej hemma än', and her last pin stays");
  assert.deepEqual(told(await go(at(140), at(140), at(140), at(20), at(140), at(15), at(139))), ["hemma", 1, 0, 0, 0], "one reading that jumps to the door is not the door");
  assert.deepEqual(told(await go(at(140), at(140), at(140), at(5, 200), at(5, 200), at(5, 200))), ["hemma", 1, 0, 0, 0], "a bad reading is not the door");
  assert.deepEqual(told(await go(at(140), at(60), at(10), at(8), at(9))), ["hemma", 1, 1, 1, 0], "at the door: the group list says it, no push");
  const back = await go(at(140), at(140), at(140)); back.w.AUTOHOME._undo(); await back.settle(); for (let i = 0; i < 3; i++) { back.w.AUTOHOME._fix(at(5)); await back.run(60e3); } assert.equal(back.rpcs("mark_home").length, 0, "Ångra holds");
});
