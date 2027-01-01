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

/* ---------- "Glömt en dryck?" (js/lateadd.js): the same rule. Killed while the answer is on its way = sent again at the next start, with the same key ---------- */
const late = (o = {}) => { const w = world({ now: "2026-11-13T22:00:00Z", files: ["lateadd"], ...o }); w.W.crypto = globalThis.crypto; w.PN.saveNight = () => {}; w.PN.beerUndo = { drop() {} }; w.W.X8.off = () => !!w.offline; return w; };
const srv = () => { const keys = {}, s = { n: 0, hang: false, lost: false, fn: (fn, a) => { if (fn !== "add_late_drinks") return { data: {} }; if (s.hang) return new Promise(() => {}); const again = a.p_key in keys; if (!again) { keys[a.p_key] = 1; s.n += a.p_beers; } return s.lost ? new Promise(() => {}) : { data: { ok: true, again, id: 7, added: a.p_beers, beer_count: s.n, other_count: 0, drinks: s.n, before: s.n - a.p_beers } }; } }; return s; };
const add = async (w) => { w.W.LATEADD.open(); w.sheet.querySelector(".la-save").click(); await w.go(1000); };
test("'Glömt en dryck?' killed on its way: it counts one time at the next start, and the person reads it", async () => {
  for (const how of ["hang", "lost"]) {   // it never arrived · it arrived and the answer got lost
    const s = srv(); s[how] = true; const a = late({ server: s.fn }); await add(a); assert.equal(s.n, how === "lost" ? 1 : 0);
    s[how] = false; const b = late({ server: s.fn, ls: { ...a.ls }, now: "2026-11-13T22:20:00Z" }); b.W.LATEADD.onPoll(); await b.go(2000); b.W.LATEADD.onPoll(); await b.go(60e3); b.W.LATEADD.onPoll(); await b.go(2000);
    assert.equal(s.n, 1, how); assert.equal(b.n("add_late_drinks"), 1); assert.deepEqual(b.toasts, ["La till 1 dryck. 1 i kväll."]);
  }
});
test("'Glömt en dryck?' with an answer: one call, nothing stays on paper; after 05:00 nothing goes out", async () => {
  const s = srv(), a = late({ server: s.fn }); await add(a); a.W.LATEADD.onPoll(); await a.go(60e3); a.W.LATEADD.onPoll(); await a.go(1000); assert.equal(a.n("add_late_drinks"), 1); assert.ok(!("olnu.lateHold" in a.ls));
  s.hang = true; const b = late({ server: s.fn }); await add(b); s.hang = false; const c = late({ server: s.fn, ls: { ...b.ls }, now: "2026-11-14T12:00:00Z" }); c.W.LATEADD.onPoll(); await c.go(2000); assert.equal(c.n("add_late_drinks"), 0); assert.ok(!("olnu.lateHold" in c.ls)); assert.equal(s.n, 1);
});
