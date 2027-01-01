// The four tests of the reviewer (1 January 2027, REVIEW-safety.md, faults 6, 16, 17, 18) for the files of lane drinks. They are red on coord/next f2d233b2.
// Number 2 is stricter than his: a wine from just before "Jag är hemma" never puts my pin up (he had it up and down again).
import test from "node:test";
import assert from "node:assert/strict";
import { loadFunctions } from "./load.mjs";
import { world } from "./drinks-world.mjs";

test("Spökläge: a wine never shows my pin, also when the phone is locked at once", async () => {
  const w = world({ outbox: true, now: "2026-11-13T22:00:00Z" }); w.ghost = true; w.W.FASTPOS = { fresh: () => ({}) };
  w.W.DRINKS.take("vin"); await w.go(2000); await w.hide(); await w.go(8000);
  assert.equal(w.n("post_other_v2") + w.fetches.length, 0, "post_other_v2 shows the pin until stop_beer comes"); assert.equal(w.box.length, 1);
});
test("a wine after 'Jag är hemma' = out again, as with a beer; a wine from just before it counts and never shows my pin", async () => {
  for (const after of [true, false]) {
    const w = world({ outbox: true, now: "2026-11-13T22:00:00Z" }), said = []; w.W.FASTPOS = { fresh: () => ({}) }; w.W.LATER = { onBeerAccepted: () => said.push("later") };
    const t = w.now + (after ? -60e3 : 60e3); w.PN.home = { state: () => ({ home: true, at: t }), onBeerAccepted: () => said.push("out"), drinksIn: () => said.push("again") };
    w.W.DRINKS.take("vin"); await w.go(8000);
    if (after) { assert.equal(w.n("post_other_v2"), 1); assert.equal(said[0], "out"); }
    else { assert.equal(w.n("post_other_v2") + w.fetches.length, 0); assert.equal(w.box.length, 1); assert.equal(w.box[0].noPlace, true); assert.deepEqual(said, []); }
  }
});
test("a wine of a killed app goes to the one queue, with or without a place", async () => {
  for (const pos of [true, false]) {
    const a = world({ outbox: true, now: "2026-11-13T22:00:00Z" }); a.W.FASTPOS = { fresh: () => (pos ? {} : null) }; if (!pos) a.PN.getPosition = () => new Promise(() => {}); a.W.DRINKS.take("vin"); await a.go(1000);
    const b = world({ outbox: true, now: "2026-11-14T01:30:00Z", ls: { ...a.ls } }); b.W.DRINKS.onPoll(); await b.go(3000);
    assert.equal(b.n("post_other_v2"), 0); assert.equal(b.box.length, 1, pos ? "with a place" : "no place"); assert.ok(!("olnu.otherHold" in b.ls));
  }
});
test("'Område' holds when the phone finds no place and I am checked in", async () => {
  const f = (prec) => loadFunctions(["noGpsSpot"], { PN: { s: { prec, lastLoc: null } }, postV2: "on", myCheckin: () => ({ name: "Pitchers", lat: 60.1, lng: 15.1 }), U: { ls: { getJSON: () => null } }, tl: (a) => a, locError() {} }).noGpsSpot({ code: 3 });
  assert.equal((await f("area")).precise, false); assert.equal((await f("exact")).precise, true);
});
