// T14 (1 Jan 2027): "igår", "ikväll", "i natt": the day changes at 05:00 Swedish time in every list, as on the server (olnu_night_of). One helper: PN.since
// (docs/js/sincewhen.js). The test runs the REAL function of each file at a given time. Red on the old code: at 01:05 a message from 23:50 was "i går".
process.env.TZ = "Europe/Stockholm";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { DOCS, functionSource, loadScript } from "./load.mjs";

const T = (s) => Date.parse(s + (/^2027-(04|05|06|07|08|09)|^2027-10-([0-2]|30)|^2027-03-(28|29|3)/.test(s) ? "+02:00" : "+01:00"));   // Swedish clock -> ms
const clockOf = (now) => class extends Date { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } };
const hm = (x) => new Date(x).toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Stockholm" });
const U = { timeHM: hm, haversine: () => 0 };
const since = (now, lang) => loadScript("js/sincewhen.js", { Date: clockOf(now), I18N: { lang: lang || "sv" }, PN: { s: {}, U } }).PN.since;
// the function of a file with the small helpers that stand beside it
function real(file, name, now, more) {
  const src = fs.readFileSync(DOCS + "/js/" + file, "utf8"), c = vm.createContext(Object.assign({ Date: clockOf(now), U, L: (s) => s, sv: () => true, tl: (s) => s, srvSkew: 0, H: { dayText: (x) => x.slice(0, 10) }, window: { PN: { since: since(now) } } }, more));
  for (const n of ["hm", "hhmm", "wdays", "dayNo", "dayKey", "since", name]) { const s = functionSource(src, n); if (s) vm.runInContext(s, c); }
  for (const v of ["DAYS_SV", "MON_SV"]) { const m = new RegExp("var " + v + " = (\\[[^\\]]+\\])").exec(src); if (m) vm.runInContext("var " + v + " = " + m[1], c); }
  return c[name];
}
const iso = (s) => new Date(T(s)).toISOString();

// Friday 1 January 2027 -> Saturday 2 January. [file, function, the time of the thing, the clock now, the text]
const CASES = [
  ["dm.js", "ago", "2027-01-01T23:50", "2027-01-02T01:05", "23:50", "75 min old, the same night: not 'i går'"],
  ["dm.js", "ago", "2027-01-01T23:50", "2027-01-02T12:00", "igår", "the next day at 12: now it is yesterday"],
  ["dm.js", "ago", "2026-12-31T13:00", "2027-01-02T12:00", "tors", "47 h old is not yesterday"],
  ["dm.js", "ago", "2026-12-11T20:00", "2027-01-02T12:00", "11 dec", "three weeks old: a date, not 'fre'"],
  ["gpage.js", "ago", "2027-01-01T21:40", "2027-01-02T12:00", "igår", "'Senast: Lisa · 21:40' did not say which day"],
  ["inbox.js", "ago", "2027-01-01T23:50", "2027-01-02T01:05", "1 tim", "75 min old, the same night"],
  ["inbox.js", "ago", "2027-01-01T21:40", "2027-01-02T12:00", "igår 21:40", "yesterday with the time"],
  ["inbox.js", "when", "2027-01-02T01:30", "2027-01-01T23:00", "i natt 01:30", "in 2.5 h: not 'i morgon 01:30'"],
  ["inbox.js", "when", "2027-01-02T14:00", "2027-01-02T10:00", "idag 14:00", "14:00 is not 'ikväll'"],
  ["evlink.js", "when", "2027-01-02T01:30", "2027-01-01T23:00", "i natt 01:30", "the card of an event link"],
  ["evlink.js", "when", "2027-01-02T20:00", "2027-01-02T12:00", "ikväll 20:00", "the same as before"],
  ["evlink.js", "when", "2027-01-09T19:00", "2027-01-02T12:00", "lör 9/1 19:00", "the same as before"],
  ["barfoto.js", "hm", "2027-01-01T22:10", "2027-01-02T11:00", "igår 22:10", "a photo from last night was 'ikväll' for 14 h"],
  ["barfoto.js", "hm", "2027-01-02T01:10", "2027-01-02T11:00", "i natt 01:10", "01:10 last night"],
  ["near.js", "dayText", "2027-01-01T22:10", "2027-01-02T09:30", "igår", "'ikväll' was 12 h"],
  ["barinfo.js", "ago", "2027-01-01T23:00", "2027-01-02T14:00", "i går", "a price from yesterday evening was 'i dag'"],
  ["beerlib-pages.js", "ago", "2027-01-01T23:00", "2027-01-02T14:00", "i går", "a review from yesterday evening was 'i dag'"],
];
for (const [f, fn, t, now, want, why] of CASES) test(f + " " + fn + "(" + t.slice(5) + ") at " + now.slice(5) + " = " + want + "  (" + why + ")", () => assert.equal(real(f, fn, T(now))(iso(t)), want));

test("a chat: the talk of one night stays under one day line; the months are Swedish words (7 jul = Christmas)", () => {
  const at = T("2027-01-02T00:05"), lab = real("uxfix.js", "dayLabel", at); assert.equal(lab(iso("2027-01-01T23:58"), at), "Idag"); assert.equal(lab(iso("2027-01-02T00:03"), at), "Idag");
  const day = T("2027-07-07T12:00"); assert.equal(real("uxfix.js", "dayLabel", day)(iso("2027-07-01T12:00"), day), "Tors 1 juli"); assert.equal(real("uxfix.js", "dayLabel", day)(iso("2027-07-06T12:00"), day), "Igår");
});
test("inbox: a phone that is 10 minutes ahead shows the true age", () => {
  const phone = T("2027-01-01T20:10"); assert.equal(real("inbox.js", "ago", phone, { srvSkew: -10 * 60e3 })(iso("2027-01-01T19:55")), "5 min");
});
test("the border is 05:00 on the clock, also in the nights when the clock changes", () => {
  const S = since(T("2027-01-02T01:05")); assert.equal(S.nights(T("2027-01-01T05:00")), 0); assert.equal(S.nights(T("2027-01-01T04:59")), -1); assert.equal(S.nights(T("2027-01-02T20:00")), 1);
  const eve = (s, o) => S.eve(Date.parse(s + o)); assert.equal(eve("2027-10-31T04:30", "+01:00"), eve("2027-10-30T20:00", "+02:00"), "31 Oct 04:30 (winter time) is still the night of the 30th");
  assert.equal(eve("2027-03-28T05:30", "+02:00"), eve("2027-03-28T20:00", "+02:00"), "28 March 05:30 (summer time) is the new day");
});
test("after midnight 'i morgon' is the weekday: nobody knows which day it is at 01:05", () => {
  assert.equal(since(T("2027-01-02T01:05")).when(T("2027-01-02T20:00")), "lör 20:00"); assert.equal(since(T("2027-01-01T21:00")).when(T("2027-01-02T20:00")), "i morgon 20:00");
});
test("English", () => { const S = since(T("2027-01-02T12:00"), "en"); assert.equal(S.ago(T("2027-01-01T21:40")), "yesterday"); assert.equal(S.when(T("2027-01-02T20:00")), "tonight 20:00"); assert.equal(S.ago(T("2026-12-31T20:00")), "Thu"); });
test("no time = no text", () => { const S = since(T("2027-01-02T12:00")); assert.equal(S.ago(null), ""); assert.equal(S.when("x"), ""); });
test("the year stands there only when the date is not clear without it", () => { const S = since(T("2027-01-02T12:00")); assert.equal(S.ago(T("2026-12-11T20:00")), "11 dec"); assert.equal(S.ago(T("2025-12-11T20:00")), "11 dec 2025"); });
