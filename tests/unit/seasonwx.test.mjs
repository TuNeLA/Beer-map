// The weather of the season clock (research T13, 1 Jan 2027). Faults: after a cold start the app showed no weather for up to 60 s (the
// clock starts before js/ute.js and looked only once a minute), and the white town turned dark and white again, because an answer
// older than 30 min counted as no weather. Nothing here forces the weather (the tests before did, so no test could see it).
import test from "node:test";
import assert from "node:assert/strict";
import { loadScript } from "./load.mjs";
const CAL = loadScript("js/seasoncal.js").PNCal, MIN = 60e3, H = 60 * MIN, SNOW = { t: -4, code: 73, pr: 1, day: false, cloud: 100, p2: 80, sd: 8 };
const store = (c) => { const s = c ? { "olnu.ute.wx": JSON.stringify(c) } : {}; return { getItem: (k) => (k in s ? s[k] : null), setItem: (k, v) => { s[k] = String(v); }, removeItem: (k) => { delete s[k]; } }; };
const at = (age, d = SNOW, cell = "60.1,15.2") => ({ cell, at: Date.now() - age, d });
// the page: seasonclock.js runs, js/ute.js is not there yet (or: it is there and says where the phone is)
const clock = (saved, UTE) => loadScript("js/seasonclock.js", { PNCal: CAL, localStorage: store(saved), UTE }).PNSeason;
const wx = (s) => { const w = s.now().wx; return [w.snow, w.rain, w.fog, w.clear, w.fallen].join(); };

test("a cold start: the last answer on the phone counts at once, before js/ute.js runs", () => { const s = clock(at(1 * MIN)); assert.equal(wx(s), "2,0,false,false,true"); assert.equal(s.now().snowcap, true); assert.notEqual(s.now().snowlook, ""); assert.equal(wx(clock(null)), "0,0,false,false,false", "a new phone: no weather yet"); });
test("no flicker: 40 minutes old = no change; 90 minutes old = only the snow on the ground; 13 hours old = nothing", () => {
  assert.equal(wx(clock(at(40 * MIN))), "2,0,false,false,true"); assert.equal(wx(clock(at(74 * MIN))), "2,0,false,false,true"); assert.equal(wx(clock(at(90 * MIN))), "0,0,false,false,true"); assert.equal(wx(clock(at(11 * H))), "0,0,false,false,true"); assert.equal(wx(clock(at(13 * H))), "0,0,false,false,false");
  const clear = { ...SNOW, code: 0, cloud: 0, sd: 0 }; assert.equal(wx(clock(at(40 * MIN, clear))), "0,0,false,true,false"); assert.equal(wx(clock(at(90 * MIN, clear))), "0,0,false,false,false", "an old clear sky is not a clear sky (northern lights)");
});
test("never the weather of an other town; a position that is not known yet changes nothing", () => {
  const ute = (cell, cur) => ({ current: () => cur || null, cell: () => cell }); assert.equal(wx(clock(at(5 * MIN), ute("59.3,18.1"))), "0,0,false,false,false"); assert.equal(wx(clock(at(5 * MIN), ute("60.1,15.2"))), "2,0,false,false,true"); assert.equal(wx(clock(at(5 * MIN), ute(""))), "2,0,false,false,true", "js/ute.js runs, but has no position yet");
});
test("an answer that comes now is shown now: js/ute.js tells the season clock", async () => {
  const w = { U: { ls: { getJSON: () => null, setJSON() {} }, vInterval() {}, esc: (s) => s }, I18N: { lang: "sv" }, AbortController: undefined, setTimeout: () => 0, clearTimeout() {}, Date, Promise, Intl, isFinite, document: { hidden: false, addEventListener() {} } };
  let told = 0; w.PNSeason = { check: () => { told++; } }; w.fetch = async () => ({ ok: true, json: async () => ({ current: { time: "2027-01-10T20:00", temperature_2m: -4, weather_code: 73, precipitation: 1, cloud_cover: 100, is_day: 0, snow_depth: 0.08 }, hourly: {} }) });
  // 20:00 in Stockholm, and 03:00: the night before 05:00 is read too (the snow look was gone from about 02:30)
  for (const iso of ["2027-01-10T19:00:00Z", "2027-01-10T02:00:00Z"]) { class D2 extends Date { constructor(...a) { super(...(a.length ? a : [Date.parse(iso)])); } static now() { return Date.parse(iso); } }
    told = 0; const u = loadScript("js/ute.js", { ...w, Date: D2 }).UTE; u.init({ map: { getCenter: () => ({ lat: 60.15, lng: 15.19 }) }, lastLoc: () => null, updateCounts() {} }); assert.equal(u.cell(), "60.2,15.2"); u.onPoll(); await new Promise((r) => setTimeout(r, 20)); assert.equal(told, 1, iso); assert.equal(u.current().d.sd, 8); }
});
