// T14 (1 Jan 2027): the time that is left is never more than it is. Events said "om 2 tim" for 1 h 31 min, the last bus counted the running minute as
// whole, the code resend stood still while the app slept, and "closes in" was an hour wrong in the two nights when the clock changes.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { DOCS, functionSource, loadScript } from "./load.mjs";

const src = (f) => fs.readFileSync(DOCS + "/js/" + f, "utf8");
const clockOf = (o) => class extends Date { constructor(...a) { if (a.length) super(...a); else super(o.now); } static now() { return o.now; } };
function real(file, names, scope) { const c = vm.createContext(scope); for (const n of names) { const s = functionSource(src(file), n); if (s) vm.runInContext(s, c); } return c[names[names.length - 1]]; }

test("events: 'om 1½ tim' for 1 h 31 min, half hours, rounded down", () => {
  const NOW = Date.parse("2027-01-02T17:00:00Z"), two = (k) => ({ now: "pågår nu", starting: "börjar nu", inMin: "om {n} min", inH: "om {n} tim", inD: "om {n} dagar" })[k];
  const cd = real("evsheet.js", ["hours", "countdown"], { Date: clockOf({ now: NOW }), two, fill: (s, o) => s.replace("{n}", o.n), endMs: () => NOW + 9e9, eveDiff: () => 0 });
  const at = (m) => cd({ starts_at: new Date(NOW + m * 60e3).toISOString() });
  assert.deepEqual([45, 60, 89, 91, 118, 120, 149, 209].map(at), ["om 45 min", "om 1 tim", "om 1½ tim", "om 1½ tim", "om 2 tim", "om 2 tim", "om 2½ tim", "om 3½ tim"]);
  for (let m = 60; m < 359; m++) { const t = /om (\d+)(½?) tim/.exec(at(m)), said = (+t[1] + (t[2] ? 0.5 : 0)) * 60; assert.ok(said <= m + 2, m + " min left, it says " + said); }
});
test("the last bus: rounded down to the minute, and no '1 h 0 min'", () => {
  const say = (iso) => real("lastbus.js", ["sthlmKeyMin", "keyMin", "inTxt"], { Date: clockOf({ now: Date.parse(iso) }), Intl, L: (s) => s })("2027-01-02 23:40");
  assert.equal(say("2027-01-02T22:38:59+01:00"), "om 1 h 1 min"); assert.equal(say("2027-01-02T22:40:01+01:00"), "om 59 min", "59 min 59 s is not an hour");
  assert.equal(say("2027-01-02T22:40:00+01:00"), "om 1 h"); assert.equal(say("2027-01-02T23:39:30+01:00"), "om 0 min"); assert.equal(say("2027-01-02T23:41:00+01:00"), "");
});
test("the wait for a new code goes on while the app sleeps (it counted its own ticks)", () => {
  const o = { now: 1e12 }, U = loadScript("js/util.js", { Date: clockOf(o) }).U, till = o.now + 60e3;
  assert.equal(U.secsTo(till), 60); o.now += 40e3; assert.equal(U.secsTo(till), 20, "40 s in Mail, no tick"); o.now += 99e3; assert.equal(U.secsTo(till), 0);
  assert.ok(!/left--/.test(src("account.js")), "account.js has no counter of its own"); assert.match(src("account.js"), /U\.secsTo\(till\)/);
});
test("closing time in the nights when the clock changes", () => {
  const O = loadScript("js/oppet.js", { U: { vInterval() {}, esc: String, haversine: () => 0 }, I18N: { lang: "sv" } }).OPPET, w = Array(7).fill("960-1620");   // 16:00-03:00
  const s = (iso) => { const x = O.status(w, Date.parse(iso)); return x.closeIn + " " + x.closeAt; };
  assert.equal(s("2027-03-28T01:30:00+01:00"), "30 03:00", "March: 02 -> 03, the bar closes in 30 min"); assert.equal(s("2027-10-31T01:30:00+02:00"), "150 03:00", "October: the hour 02-03 comes twice");
  assert.equal(s("2027-10-31T02:30:00+01:00"), "30 03:00"); assert.equal(s("2027-01-02T01:30:00+01:00"), "90 03:00", "a normal night"); assert.equal(s("2027-01-01T21:00:00+01:00"), "360 03:00");
});
