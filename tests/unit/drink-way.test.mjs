// The whole way of ONE drink, for ÖL! and for "Annat" (review of 1 January 2027, fault 17 and what stands next to it): tap > number > "Ångra" > GPS or no GPS >
// net or no net > app killed > app opened again > night over. Each drink arrives ONE time with the time of its tap, or the person is told.
// The real files and our real server rules: drink-way-rig.mjs. The table with the line of each test: lane DONE file, "Repairs after the review".
import test from "node:test";
import assert from "node:assert/strict";
import { life, again, server, drinksTonight, T0, BAR, HOME } from "./drink-way-rig.mjs";

const DRINKS = { "ÖL!": { tap: (w) => w.BEER(), n: (s) => s.beers, kind: "beer" }, Annat: { tap: (w) => w.DRINKS.take("vin"), n: (s) => s.others, kind: "vin" } };
const both = (name, f) => { for (const [who, d] of Object.entries(DRINKS)) test(who + ": " + name, () => f(d)); };
// Min kväll shows the time of the tap: js/outbox.js times() knows it for a drink that came afterwards
const shownAt = (s, w) => { const d = w.OUTBOX.times({ items: s.log.map((x) => ({ ...x })), stats: {} }); return d.items.map((i) => Math.round((Date.parse(i.at) - T0) / 1000)); };
const told = (w, ms) => { const d = new Date(ms), t = [d.getHours(), d.getMinutes()].map((x) => ("0" + x).slice(-2)).join(":"); assert.ok(w.toasts.some((x) => x.includes("från " + t + " räknades inte")), "told (" + t + "): " + w.toasts); };   // the text has the clock of the phone: this machine can stand in UTC
const NOPIN = "Räknad utan plats. Ingen pin på kartan.";

both("net and GPS: one drink, one request, a pin at the bar", async (d) => {
  const s = server(), w = life(s); w.poll(); d.tap(w); await w.tick(9000); await w.use(2); assert.equal(d.n(s), 1); assert.equal(s.log.length, 1); assert.equal(s.pin.lat, BAR.lat); assert.equal(s.pin.seen, true); assert.equal(w.paper(), 0); assert.equal(w.OUTBOX.count(), 0);
});
both("the phone goes into the pocket before the GPS has answered, and the app is killed: the drink counts at the next start, with the time of the tap", async (d) => {
  const s = server(), w = life(s, { gps: { ms: Infinity } }); w.poll(); d.tap(w); await w.tick(1000); await w.lock(); const store = w.kill(); assert.equal(d.n(s), 0);
  const b = await again(s, store, 40); assert.equal(d.n(s), 1, "it was gone with no word"); assert.equal(s.kinds(), d.kind); assert.ok(Math.abs(shownAt(s, b)[0]) <= 2, "22:04, not 22:44: " + shownAt(s, b)); assert.ok(!s.pin || !s.pin.seen, "no pin: the place is not known"); await b.use(5); assert.equal(s.log.length, 1, "one time");
});
both("killed while 'Var dricker du?' stands open: it counts with no place", async (d) => {
  const s = server(), w = life(s, { gps: { fresh: true }, ask: true }); w.poll(); d.tap(w); await w.tick(4000); assert.equal(w.asked.length, 1); await w.lock(); const store = w.kill();
  await again(s, store, 15); assert.equal(d.n(s), 1); assert.equal(s.log.length, 1);
});
both("✕ on 'Var dricker du?' = no drink, now and after the next start", async (d) => {
  const s = server(), w = life(s, { gps: { fresh: true }, ask: true }); w.poll(); d.tap(w); await w.tick(1000); await w.pick(null); await w.tick(9000); assert.equal(w.paper(), 0); await again(s, w.kill(), 15); assert.equal(s.log.length, 0);
});
both("killed in the seconds of 'Ansluter…': it counts, one time", async (d) => {
  const s = server(), w = life(s, { authed: false, sign: new Promise(() => {}) }); d.tap(w); await w.tick(1500); const store = w.kill(); await again(s, store, 15); assert.equal(d.n(s), 1); assert.equal(s.log.length, 1);
});
both("the sign-in comes in time: one drink, the normal way", async (d) => {
  const s = server(); let yes; const w = life(s, { authed: false, sign: new Promise((r) => { yes = r; }) }); d.tap(w); await w.tick(1500); w.PN.s.authed = true; yes(); await w.tick(9000); await w.use(2); assert.equal(d.n(s), 1); assert.equal(s.log.length, 1); assert.equal(s.pin.seen, true); assert.equal(w.paper(), 0);
});
both("location is switched off, the net is good: it counts with no pin, and one line says so", async (d) => {
  const s = server(), w = life(s, { gps: { err: 1, ms: 50 } }); w.poll(); d.tap(w); await w.tick(9000); assert.equal(d.n(s), 1, "a person with location off could log beer, never wine"); assert.deepEqual(w.toasts, [NOPIN]); assert.equal(w.last.action.label, "Slå på"); assert.ok(!s.pin || !s.pin.seen); await w.use(3); assert.equal(s.log.length, 1);
});
both("no GPS but checked in: it counts at my bar, and the line says so", async (d) => {
  const s = server(), w = life(s, { gps: { err: 3, ms: 14500 }, ci: true }); w.poll(); d.tap(w); await w.tick(25e3); assert.equal(d.n(s), 1); assert.equal(s.pin.lat, BAR.lat); assert.equal(s.pin.seen, true); assert.deepEqual(w.toasts, ["Räknad på Pitchers. Telefonen hittar dig inte just nu."]);
});
both("no GPS, checked in, and I chose 'Område': the pin stays rough (review fault 16)", async (d) => {
  for (const [prec, exact] of [["area", false], ["exact", true]]) { const s = server(), w = life(s, { gps: { err: 3, ms: 2000 }, ci: true }); w.PN.s.prec = prec; w.poll(); d.tap(w); await w.tick(9000); assert.equal(d.n(s), 1); assert.equal(s.pin.exact, exact, prec); }
});
both("the phone sleeps with the tap open and wakes up at home 90 minutes later: the time of the tap, and never a pin at home", async (d) => {
  const s = server(), o = { gps: { ms: 2000 } }, w = life(s, o); w.poll(); d.tap(w); await w.tick(200); await w.lock(); await w.sleep(90 * 60e3); o.where = HOME; await w.open(); await w.tick(9000); await w.use(3);
  assert.equal(d.n(s), 1); assert.equal(s.log.length, 1); assert.ok(Math.abs(shownAt(s, w)[0]) <= 2, "the tap was 22:04: " + shownAt(s, w)); assert.ok(!s.pin || !s.pin.seen || s.pin.lat !== HOME.lat, JSON.stringify(s.pin));
});
both("no net, killed, opened with net after an hour: one drink, the time of the tap", async (d) => {
  const s = server(), w = life(s, { online: false, gps: { ms: Infinity } }); s.net = "down"; d.tap(w); await w.tick(9000); assert.ok(w.toasts.some((t) => /sparad/.test(t)), "told: " + w.toasts); const store = w.kill(); s.net = "up";
  const b = await again(s, store, 60); assert.equal(d.n(s), 1); assert.equal(s.log.length, 1); assert.ok(Math.abs(shownAt(s, b)[0]) <= 2);
});
both("the request went out and the app was killed: not two, not none", async (d) => {
  for (const net of ["lost", "down"]) {   // lost = the server has it, the answer never came
    const s = server(), w = life(s, { gps: { fresh: true } }); w.poll(); await w.tick(100); s.net = net; d.tap(w); await w.tick(5200); const store = w.kill(); s.net = "up"; assert.equal(s.log.length, net === "lost" ? 1 : 0);
    await again(s, store, 20, { use: 4 }); assert.equal(s.log.length, 1, net);
  }
});
both("in the pocket with a slow GPS, the page lives: with its pin when the place comes in time, else it counts with no pin a few seconds later", async (d) => {
  for (const [ms, seen] of [[2500, true], [Infinity, false]]) { const s = server(), w = life(s, { gps: { ms } }); w.poll(); d.tap(w); await w.tick(300); await w.lock(); await w.tick(12e3); if (d.kind === "beer" && !seen) { assert.equal(w.paper(), 1, "ÖL! waits 20 s for its place: it stands on paper"); await w.tick(12e3); }
    assert.equal(d.n(s), 1, "ms " + ms); assert.equal(!!(s.pin && s.pin.seen), seen); assert.equal(w.paper(), 0); await w.open(); await w.use(3); assert.equal(s.log.length, 1); }
});
both("the GPS is slow (12 s) and the phone is in the hand: one drink, with its pin", async (d) => {
  const s = server(), w = life(s, { gps: { ms: 12e3 } }); w.poll(); d.tap(w); await w.tick(20e3); assert.equal(d.n(s), 1); assert.equal(s.pin.lat, BAR.lat); await w.use(2); assert.equal(s.log.length, 1); assert.equal(w.paper(), 0);
});
both("'Var dricker du?' stood open for 3 minutes and an other page of the app took the drink: the pick does not count it again", async (d) => {
  const s = server(), a = life(s, { gps: { fresh: true }, ask: true }); a.poll(); d.tap(a); await a.tick(1000); const b = life(s, { store: a._store, at: s.now + 3 * 60e3 }); b.poll(); await b.tick(3000); b.poll(); await b.tick(3000); assert.equal(s.log.length, 1);
  Object.keys(a._store).forEach((k) => delete a._store[k]); Object.assign(a._store, b._store); await a.pick({}); await a.tick(9000); assert.equal(s.log.length, 1, "two pages, one drink");
});
both("the page sleeps with the GPS open, an other page of the app takes the drink, then the first one wakes up: one drink", async (d) => {
  const s = server(), a = life(s, { gps: { ms: 3000 } }); a.poll(); d.tap(a); await a.tick(1000); await a.lock(); const b = life(s, { store: a._store, at: s.now + 3 * 60e3 }); b.poll(); await b.tick(3000); b.poll(); await b.tick(3000); assert.equal(s.log.length, 1);
  Object.keys(a._store).forEach((k) => delete a._store[k]); Object.assign(a._store, b._store); await a.sleep(4 * 60e3); await a.open(); await a.tick(9000); await a.use(12); assert.equal(s.log.length, 1, "two pages, one drink");
});
test("a wine and an ÖL! in the same sleeping page, both taken by an other page: two drinks, not four", async () => {
  const s = server(), a = life(s, { gps: { ms: 9000 } }); a.poll(); a.DRINKS.take("vin"); await a.tick(1000); a.BEER(); await a.tick(1000); await a.lock(); assert.equal(a.paper(), 2);
  const b = life(s, { store: a._store, at: s.now + 3 * 60e3 }); b.poll(); await b.tick(3000); b.poll(); await b.tick(3000); assert.equal(s.kinds().split(",").sort().join(), "beer,vin");
  Object.keys(a._store).forEach((k) => delete a._store[k]); Object.assign(a._store, b._store); await a.sleep(4 * 60e3); await a.open(); await a.tick(30e3); await a.use(12); assert.equal(s.kinds().split(",").sort().join(), "beer,vin");
});
both("a drink that waits: my number, the ring and the line say the same (it counts), with no net and with a server that is down; then it arrives and nothing jumps", async (d) => {
  for (const net of ["down", "sick", "off"]) {
    const s = server(), w = life(s, { gps: { fresh: true } }); s.beers = 2; s.others = 1; w.poll(); assert.equal(w.shown, 3); if (net === "off") w.net(false); else s.net = net; const seen = [], f = w.PN.updateCounts; w.PN.updateCounts = () => { f(); seen.push(w.shown); };
    d.tap(w); await w.tick(9000); w.PN.updateCounts(); assert.equal(w.shown, 4, net + ": the number keeps it"); assert.ok(d.kind === "beer" ? w.beerLeft() > 580e3 : w.EXTRAS._other.left() > 580e3, net + ": the ring runs from the tap");
    const line = w.toasts.find((x) => /sparad/.test(x)); assert.equal(line, (d.kind === "beer" ? "Ölen" : "Drycken") + " är sparad. " + (net === "sick" ? "Den räknas så fort servern är igång igen." : "Den skickas när du har nät."), net);
    if (net === "off") w.net(true); s.net = "up"; seen.length = 0; await w.use(3); assert.equal(s.log.length, 1); assert.deepEqual([...new Set(seen)], [4], net + ": " + seen); }
});
both("the server had it and the answer got lost: the number never says one too many", async (d) => {
  const s = server(), w = life(s, { gps: { fresh: true } }); s.beers = 2; w.poll(); s.net = "lost"; d.tap(w); await w.tick(9000); s.net = "up"; const seen = [], f = w.PN.updateCounts; w.PN.updateCounts = () => { f(); seen.push(w.shown); }; for (let i = 0; i < 12; i++) { w.poll(); await w.tick(10e3); } assert.deepEqual([...new Set(seen)], [3]); assert.equal(s.log.length, 1);
});
both("the queue is full (10 drinks wait): the person is told", async (d) => {
  const s = server(), w = life(s, { online: false }); s.net = "down"; for (let i = 0; i < 10; i++) w.OUTBOX.add({ kind: "", noPlace: true, at: w.now() }); delete w._store["olnu.outbox.tap"]; d.tap(w); await w.tick(9000); assert.ok(w.toasts.some((t) => /10 drycker väntar redan/.test(t)), String(w.toasts)); assert.equal(w.paper(), 0);
});
test("Annat: 'Ångra' while the GPS still looks: nothing counts, now and after the next start; a new drink can start at once", async () => {
  const s = server(), w = life(s, { gps: { ms: 9000 } }); w.poll(); w.DRINKS.take("vin"); await w.tick(2000); assert.equal(w.DRINKS.undo(), true); await w.tick(15e3); assert.equal(s.log.length, 0); assert.equal(w.paper(), 0);
  w.DRINKS.take("cider"); await w.tick(16e3); assert.equal(s.kinds(), "cider"); await again(s, w.kill(), 15); assert.equal(s.log.length, 1);
});
test("ÖL!: a GPS that never answers: the beer counts after 20 s, the button is free, and the queue does not wait behind it", async () => {
  const s = server(), w = life(s, { gps: { ms: Infinity } }); w.poll(); w.OUTBOX.add({ kind: "vin", noPlace: true, at: w.now() }); w.BEER(); await w.tick(30e3); await w.use(2); assert.equal(w.PN.s.busy, false); assert.equal(s.kinds(), "beer,vin"); assert.ok(w.toasts.includes(NOPIN));
});
test("Annat: locked at once, the request hangs: 15 s later the queue has the drink, and the next one can start", async () => {
  const s = server(), w = life(s, { gps: { fresh: true } }); w.poll(); w.DRINKS.take("vin"); await w.tick(500); s.net = "hang"; await w.lock(); await w.tick(16e3); await w.open(); s.net = "up"; assert.equal(w.OUTBOX.count(), 1); await w.use(3); assert.equal(s.kinds(), "vin"); await w.tick(10 * 60e3); assert.equal(w.DRINKS.take("cider"), true);
});
test("Annat: a GPS that never answers does not block the next drink", async () => {
  const s = server(), w = life(s, { gps: { ms: Infinity } }); w.poll(); w.DRINKS.take("vin"); await w.tick(40e3); assert.equal(s.others, 1); assert.equal(w.toasts.at(-1), NOPIN); await w.tick(10 * 60e3); assert.equal(w.DRINKS.take("cider"), true); await w.tick(40e3); assert.equal(s.kinds(), "vin,cider");
});
test("Annat: the number stays up on the way through the queue (no 3 > 2 > 3)", async () => {
  const s = server(), w = life(s, { gps: { err: 1, ms: 50 } }); s.beers = 2; w.poll(); w.DRINKS.take("vin"); const seen = []; const f = w.PN.updateCounts; w.PN.updateCounts = () => { f(); seen.push(w.shown); }; for (let i = 0; i < 30; i++) { await w.tick(500); w.PN.updateCounts(); } assert.deepEqual([...new Set(seen)], [3]);
});
test("Annat in Spökläge, the phone is locked at once and the app is killed: it counts, and there never was a pin (before: a pin until 05:00)", async () => {
  const s = server(), w = life(s, { ghost: true, gps: { fresh: true } }); w.poll(); w.DRINKS.take("vin"); await w.tick(1000); await w.lock(); await w.tick(50); const store = w.kill(); await again(s, store, 15, { ghost: true }); assert.equal(s.others, 1); assert.ok(!s.pin || !s.pin.seen, JSON.stringify(s.pin)); assert.equal(s.n("post_other_v2"), 0);
});
test("Annat after 'Jag är hemma': I am out again, as after a beer (hemma.js and later.js hear it)", async () => {
  const s = server(), w = life(s, { gps: { fresh: true } }), heard = []; w.poll(); w.PN.home = { state: () => ({ home: true, at: T0 - 60e3 }), onBeerAccepted: (d, o) => heard.push("home " + !!o.queued) }; w.LATER = { onBeerAccepted: () => heard.push("later") };
  w.DRINKS.take("vin"); await w.tick(9000); assert.equal(s.others, 1); assert.deepEqual(heard, ["home false", "later"]);
  // the home module with its own door for this (lane fixhome): the time of the tap decides, not the last beer
  const s2 = server(), v = life(s2, { gps: { fresh: true } }), got = []; v.poll(); v.PN.home = { state: () => ({ home: true, at: T0 - 60e3 }), drank: (at) => got.push(at), onBeerAccepted: () => assert.fail("drank() is the door") }; v.DRINKS.take("vin"); await v.tick(9000); assert.deepEqual(got, [T0]);
});
test("Annat: 'Jag är hemma' while the answer is on its way: 'hemma' goes once more, and my pin goes", async () => {
  for (const two of [true, false]) { const s = server(), w = life(s, { gps: { fresh: true } }); let at = 0, again = 0; w.poll(); w.PN.home = { state: () => ({ home: !!at, at: at || null }), onBeerAccepted: () => assert.fail("still at home") }; if (two) w.PN.home.drinksIn = () => { again++; w.PN.rpc("stop_beer"); };
    const rpc = w.PN.rpc; w.PN.rpc = (n, a) => (n === "post_other_v2" ? new Promise((res) => { rpc(n, a).then((r) => w.setTimeout(() => res(r), 2000)); }) : rpc(n, a)); w.DRINKS.take("vin"); await w.tick(5500); assert.equal(s.pin.seen, true); at = w.now(); await w.tick(5000); assert.equal(s.pin.seen, false); assert.equal(again, two ? 1 : 0); assert.equal(s.others, 1); }
});
both("'Jag är hemma' a few seconds after the tap: the drink counts and my pin does not come up again", async (d) => {
  const s = server(), w = life(s, { gps: { ms: 3000 } }); let at = 0; w.PN.home = { state: () => ({ home: !!at, at: at || null }), onBeerAccepted: () => assert.fail("still at home") }; w.poll(); d.tap(w); await w.tick(1000); at = w.now(); w.PN.rpc("stop_beer"); await w.tick(20e3); await w.use(2); assert.equal(d.n(s), 1); assert.equal(s.log.length, 1); assert.ok(!s.pin || !s.pin.seen, JSON.stringify(s.pin));
});
both("'Jag kör ikväll' sees a drink that still waits on this phone: no net, and killed before the GPS answered", async (d) => {
  const s = server(), w = life(s, { online: false, gps: { ms: Infinity } }); s.net = "down"; d.tap(w); await w.tick(9000); w.MYCOUNT._state = () => ({ shown: 0, want: 0 }); assert.equal(drinksTonight(w), 1, "a beer from a cellar, and the driver mode was open");
  const a = life(server(), { gps: { ms: Infinity } }); a.poll(); d.tap(a); await a.tick(1000); const b = life(server(), { store: a.kill(), at: T0 + 20e3 }); b.poll(); assert.equal(drinksTonight(b), 1, "on paper"); assert.equal(drinksTonight(life(server())), 0, "sober");
});
both("log-out with a drink on paper: it never goes out on the next account", async (d) => {
  const s = server(), w = life(s, { gps: { ms: Infinity } }); w.poll(); d.tap(w); await w.tick(1000); const b = life(s, { store: w.kill(), at: s.now + 20e3 }); b._store["olnu.op"] = "[\"Lisa\"]"; b._store["olnu.kinds"] = "{}"; b.X8.wipe("logout"); assert.deepEqual(Object.keys(b._store).filter((k) => /Hold|soft|kinds|mainkind|olnu\.op|outbox/.test(k)), []);
  await again(s, b.kill(), 15); assert.equal(s.log.length, 0, "an other person's drink");
});
test("Annat: log-out in the 5 s of 'Ångra' (the page reloads): nothing goes out on the next account", async () => {
  const s = server(), w = life(s, { gps: { fresh: true } }); w.poll(); w.DRINKS.take("vin"); await w.tick(3000); w.X8.wipe("logout"); delete w._store["olnu.auth"]; await w.lock(); await w.tick(50); const store = w.kill(); assert.deepEqual(Object.keys(store).filter((k) => /Hold|outbox/.test(k)), []);
  await again(s, store, 15); assert.equal(s.log.length, 0, "an other person's drink");
});
for (const [name, gps] of [["with a known place", { fresh: true }], ["the GPS is slow", { ms: 3000 }]]) both("Spökläge comes on a second after the tap, " + name + ": the drink counts, and there is no pin", async (d) => {
  const s = server(), w = life(s, { gps }); w.poll(); d.tap(w); await w.tick(1000); const gone = d.n(s); w._store["olnu.ghostMode"] = "1"; await w.tick(20e3); await w.use(2); assert.equal(d.n(s), 1);
  if (!gone) assert.ok(!s.pin || !s.pin.seen, JSON.stringify(s.pin));   // ÖL! with a known place was at the server before the switch: the switch itself takes that pin away (stop_beer, js/pnvis.js)
  assert.equal(s.n("post_other_v2"), 0);
});
both("Spökläge comes on while the answer is on its way: the drink counts, my pin goes, and I am not checked in where I sit", async (d) => {
  const s = server(), w = life(s, { gps: { fresh: true } }), ci = []; w.poll(); w.PN.moveCheckin = (b) => ci.push(b); const ask = w.PN.askWhere; w.PN.askWhere = (p, q) => ask(p, q).then((x) => Object.assign(x, { _ciBar: { id: "p", name: "Pitchers" }, _ciPick: true }));
  s.slow = 2000; d.tap(w); await w.tick(d.kind === "beer" ? 500 : 5500); assert.equal(s.pin.seen, true); w._store["olnu.ghostMode"] = "1"; await w.tick(8000); await w.use(2); assert.equal(d.n(s), 1); assert.ok(s.pin && !s.pin.seen, JSON.stringify(s.pin)); assert.deepEqual(ci, []);
});
both("waits for the net with a known place, Spökläge comes on, and the net comes 4 minutes after the tap: it counts, and there never is a pin", async (d) => {
  const s = server(), w = life(s, { gps: { fresh: true } }); w.poll(); w.net(false); d.tap(w); await w.tick(9000); w._store["olnu.ghostMode"] = "1"; await w.tick(4 * 60e3); const n0 = s.n("post_other_v2"); w.net(true); await w.tick(3000); await w.use(3);
  assert.equal(d.n(s), 1); assert.ok(!s.pin || !s.pin.seen, JSON.stringify(s.pin)); assert.equal(s.n("post_other_v2"), n0, "this way has no 'hidden'");
});
both("tapped at 04:59:58: it never counts as the first drink of the next night; the person is told", async (d) => {
  const five = Date.parse("2027-01-09T04:00:00Z"), s = server(), w = life(s, { at: five - 2000, gps: { ms: 4000 } }); w.poll(); d.tap(w); await w.tick(60e3); await w.use(2); assert.equal(s.log.length, 0); told(w, five - 2000);
});
both("the request never arrived, the app was killed, and a new drink comes right after the restart: both count", async (d) => {
  const s = server(), w = life(s, { gps: { fresh: true } }); w.poll(); await w.tick(100); s.net = "hang"; d.tap(w); await w.tick(5200); const store = w.kill(); s.net = "up"; assert.equal(s.log.length, 0);
  const b = life(s, { store, at: s.now + 25 * 60e3, gps: { fresh: true } }); await b.tick(1000); b.poll(); await b.tick(3000); d.tap(b); await b.tick(9000); await b.use(25); assert.equal(d.n(s), 2, "the new one was taken for the old one"); assert.equal(s.log.length, 2);
});
both("never opened again that night: the person is told the next day, and nothing counts in the new night", async (d) => {
  const s = server(), w = life(s, { gps: { ms: Infinity } }); w.poll(); d.tap(w); await w.tick(1000); const store = w.kill(); const b = await again(s, store, 14 * 60); assert.equal(s.log.length, 0); told(b, T0);
});

/* ---------- random nights: taps of both sorts; at random moments no net, lost answers, a slow, silent or refused GPS, lock, sleep, kill, restart ---------- */
function rnd(seed) { let a = seed >>> 0; const f = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.of = (l) => l[Math.floor(f() * l.length)]; return f; }
async function night(seed) {
  const r = rnd(seed), s = server(), taps = [], story = []; const opt = () => ({ gps: r.of([{ fresh: true }, { ms: 300 }, { ms: 2500 }, { ms: 9000 }, { ms: Infinity }, { err: 1, ms: 30 }, { err: 3, ms: 14500 }]), ghost: r() < 0.15, ci: r() < 0.3, ask: false });
  let o = opt(), w = life(s, o); w.poll(); const say = (x) => story.push(Math.round((s.now - T0) / 1000) + "s " + x);
  const open = async (store, min) => { o = opt(); w = life(s, { ...o, store, at: s.now + min * 60e3, online: s.net !== "down" }); say("open " + JSON.stringify(o.gps) + (o.ghost ? " ghost" : "") + " net " + s.net); await w.tick(1500); w.poll(); };
  for (let i = 0; i < 4; i++) {
    const net = r.of(["up", "up", "down", "lost", "hang"]); if ((net === "down") !== (s.net === "down")) w.net(net !== "down"); s.net = net; say("net " + net);
    for (const who of r() < 0.5 ? ["ÖL!"] : r() < 0.6 ? ["Annat"] : ["Annat", "ÖL!"]) {
      const yes = who === "ÖL!" ? !w.PN.s.busy && w.beerLeft() === 0 : true, was = s.now, got = DRINKS[who].tap(w); if (who === "ÖL!" ? yes : got) { taps.push([DRINKS[who].kind, was]); say("TAP " + who); } await w.tick(r.of([0, 400, 3000]));
    }
    const what = r.of(["stay", "stay", "lock", "sleep", "kill", "lock+kill"]); await w.tick(r.of([0, 50, 1000, 4000, 7000, 20000])); say(what);
    if (/lock|sleep/.test(what)) { await w.lock(); await w.tick(r.of([0, 1000, 5000])); } if (what === "sleep") { await w.sleep(r.of([20, 300, 3000]) * 1000); await w.open(); }
    if (/kill/.test(what)) await open(w.kill(), r.of([0.2, 2, 12, 40])); else if (what === "lock") await w.open();
    for (let m = 0; m < 24; m++) { w.poll(); await w.tick(30e3); }
  }
  if (s.net !== "up") w.net(true); s.net = "up"; w._store["olnu.ghostMode"] = "0"; for (let m = 0; m < 50; m++) { w.poll(); await w.tick(30e3); }
  return { s, w, taps, story };
}
test("random nights: every accepted tap counts exactly one time, as the right sort, and nothing is left behind", async () => {
  const from = +process.env.SEED || 1, n = process.env.SEED ? 1 : +process.env.NIGHTS || 12; let all = 0;   // NIGHTS=1000 for a long run on a free machine, SEED=17 for one night
  for (let seed = from; seed < from + n; seed++) { const { s, w, taps, story } = await night(seed), want = taps.map((t) => t[0]).sort().join(), have = s.log.map((x) => x.kind).sort().join(); all += taps.length; assert.equal(have, want, "night " + seed + "\n" + story.join("\n")); assert.equal(w.paper() + w.OUTBOX.count(), 0, "night " + seed); }
  assert.ok(all > n * 2, String(all));
});

/* ---------- random nights with TWO open pages of one phone (a tab and the installed app): they share the storage, one of them sleeps with a tap open and wakes up later ---------- */
async function twoPages(seed) {
  const r = rnd(seed), s = server(), taps = [], story = [], gps = () => r.of([{ fresh: true }, { ms: 300 }, { ms: 3000 }, { ms: 9000 }, { ms: Infinity }, { err: 1, ms: 30 }]), P = [life(s, { gps: gps() }), life(s, { gps: gps() })], sleeps = [false, false];
  let t = T0; const say = (x) => story.push(Math.round((t - T0) / 1000) + "s " + x);
  const share = (i) => { const a = P[i]._store, b = P[1 - i]._store; Object.keys(b).forEach((k) => { if (!(k in a)) delete b[k]; }); Object.assign(b, a); };   // what one page wrote, the other one reads
  const step = async (ms, by = 500) => { for (const end = t + ms; t < end;) { t += by; for (const i of [0, 1]) if (!sleeps[i]) { await P[i].tick(Math.max(0, t - P[i].now())); share(i); } s.now = t; } };
  const poll = () => [0, 1].forEach((i) => { if (!sleeps[i]) { P[i].poll(); share(i); } });
  for (let n = 0; n < 4; n++) {
    const net = r.of(["up", "up", "up", "down", "lost"]), i = r.of([0, 1]), w = P[i], who = r.of(["ÖL!", "Annat", "both"]); if ((net === "down") !== (s.net === "down")) P.forEach((x) => x.net(net !== "down")); s.net = net; say("net " + net);
    if (who !== "ÖL!" && w.DRINKS.take("vin")) { taps.push("vin"); say("TAP vin, page " + i); share(i); await step(1000); }
    if (who !== "Annat" && !w.PN.s.busy && w.beerLeft() === 0) { w.BEER(); await w.micro(); taps.push("beer"); say("TAP beer, page " + i); share(i); }
    await step(r.of([0, 500, 2000, 6000]));
    if (r() < 0.7) { await w.lock(); share(i); sleeps[i] = true; say("sleep " + i); await step(r.of([30, 90, 240, 900]) * 1000); for (let m = 0; m < 6; m++) { poll(); await step(10e3); } sleeps[i] = false; say("awake " + i); await w.sleep(t - w.now()); await w.open(); share(i); }
    for (let m = 0; m < 24; m++) { poll(); await step(30e3, 5000); }
  }
  if (s.net !== "up") P.forEach((x) => x.net(true)); s.net = "up"; for (let m = 0; m < 40; m++) { poll(); await step(30e3, 5000); }
  return { s, taps, story };
}
test("random nights with two open pages: every accepted tap counts exactly one time", async () => {
  const n = +process.env.NIGHTS || 2; for (let seed = 1; seed <= n; seed++) { const { s, taps, story } = await twoPages(seed); assert.equal(s.log.map((x) => x.kind).sort().join(), taps.sort().join(), "night " + seed + "\n" + story.join("\n")); }
});
