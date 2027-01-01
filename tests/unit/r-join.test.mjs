// r-join (I-167): red days at Systembolaget (R-15). The real docs/js files in a vm (tests/unit/load.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { loadScript } from "./load.mjs";

const U = { esc: (s) => String(s), ls: { get: (k, d) => d, set() {} }, haversine: () => 9e9 };
const oppet = () => loadScript("js/oppet.js", { U, I18N: { lang: "sv" }, fetch: () => new Promise(() => {}) });
const W = ["600-1140", "600-1140", "600-1140", "600-1140", "600-1140", "600-900", ""];   // Mo-Fr 10-19, Sa 10-15, Su closed
const at = (s) => Date.parse(s);

// Every public holiday + the two closed eves, as printed in the Swedish calendar.
const CAL = {
  2026: ["01-01", "01-06", "04-03", "04-05", "04-06", "05-01", "05-14", "05-24", "06-06", "06-19", "06-20", "10-31", "12-24", "12-25", "12-26"],
  2027: ["01-01", "01-06", "03-26", "03-28", "03-29", "05-01", "05-06", "05-16", "06-06", "06-25", "06-26", "11-06", "12-24", "12-25", "12-26"],
  2028: ["01-01", "01-06", "04-14", "04-16", "04-17", "05-01", "05-25", "06-04", "06-06", "06-23", "06-24", "11-04", "12-24", "12-25", "12-26"],
  2029: ["01-01", "01-06", "03-30", "04-01", "04-02", "05-01", "05-10", "05-20", "06-06", "06-22", "06-23", "11-03", "12-24", "12-25", "12-26"],
  2030: ["01-01", "01-06", "04-19", "04-21", "04-22", "05-01", "05-30", "06-09", "06-06", "06-21", "06-22", "11-02", "12-24", "12-25", "12-26"],
};
test("R-15 red days 2026-2030 are the calendar's; New Year's Eve is a short day, not a closed one", () => {
  const O = oppet().OPPET;
  for (const y of Object.keys(CAL)) {
    const d = O.redDays(+y), closed = Object.keys(d).filter((k) => !d[k].cap).sort();
    assert.deepEqual(closed, CAL[y].map((x) => y + "-" + x).sort(), y);
    assert.equal(d[y + "-12-31"].cap, 900);
  }
});
test("R-15 store status: closed on 26 December and 1 January, 15:00 on New Year's Eve, normal days unchanged", () => {
  const O = oppet().OPPET, st = (iso) => O.status(O.sbWeek(W, at(iso)), at(iso));
  const box = st("2026-12-26T13:00:00+01:00");   // a Saturday: the old code said "Öppet till 15:00"
  assert.equal(box.open, false); assert.equal(box.opensAt, "10:00"); assert.equal(box.opensDow, 0); assert.equal(box.opensDay, 2);
  const ny = st("2027-01-01T13:00:00+01:00");
  assert.equal(ny.open, false); assert.equal(ny.opensDow, 5);
  assert.equal(st("2026-12-31T12:00:00+01:00").closeAt, "15:00");
  assert.equal(st("2026-12-31T15:30:00+01:00").open, false);
  assert.equal(st("2026-12-23T18:00:00+01:00").closeAt, "19:00");
  assert.equal(st("2026-12-23T20:00:00+01:00").opensDow, 0, "Wed 23 Dec after closing: next is Mon 28 Dec");
  assert.equal(st("2026-11-10T12:00:00+01:00").closeAt, "19:00");
  assert.equal(O.sbWeek(W, at("2026-11-10T12:00:00+01:00")), W, "a week with no red day is the same array");
});
test("R-15 the card text: Stängt (röd dag), the eve by name, Kolla tiderna the day before", () => {
  const w = oppet();
  const S = loadScript("js/systemet-pins.js", { U, I18N: { lang: "sv" }, OPPET: w.OPPET }).SYSTEMET;
  const s = { name: "Systembolaget Ludvika", lat: 60.1, lng: 15.1, w: W, addr: "" }, c = (iso) => S.cardText(s, at(iso));
  assert.equal(c("2026-12-26T13:00:00+01:00").state, "Stängt (röd dag) – öppnar mån 10:00");
  assert.equal(c("2026-12-26T13:00:00+01:00").open, false);
  assert.match(c("2027-01-01T13:00:00+01:00").state, /^Stängt \(röd dag\) – öppnar i morgon 10:00$/);
  assert.match(c("2026-12-24T11:00:00+01:00").state, /^Stängt \(julafton\)/);
  assert.equal(c("2026-12-23T12:00:00+01:00").check, "Kolla tiderna: i morgon är det julafton.");
  assert.equal(c("2026-12-31T12:00:00+01:00").state, "Öppet till 15:00");
  assert.equal(c("2026-12-31T12:00:00+01:00").special, true);
  assert.equal(c("2026-11-10T12:00:00+01:00").check, "");
  assert.equal(c("2026-11-11T20:00:00+01:00").state, "Stängt – öppnar i morgon 10:00");
});
