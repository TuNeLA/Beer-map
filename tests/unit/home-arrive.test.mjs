// SAFETY (research T17 spec A, 1 Jan 2027): Följ mig hem never says "Lisa är hemma" too early. The REAL functions of docs/js/hemfolj.js run here, no browser.
// (Lane home has the full version of this file, with the rough place that is never a pin: take that one in the merge.)
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadFunctions, DOCS } from "./load.mjs";

const HOME = { lat: 60.158, lng: 15.19 }, M = 1 / 111195, src = fs.readFileSync(DOCS + "/js/hemfolj.js", "utf8");
const K = Object.fromEntries([...((/var DOOR_M = [^;]+;/.exec(src) || [""])[0]).matchAll(/([A-Z_]+) = ([\d.e]+)/g)].map((m) => [m[1], +m[2]]));
const haversine = (a, b, c, d) => Math.hypot((a - c) / M, ((b - d) / M) * Math.cos((a * Math.PI) / 180));
// steps = [metres from the door, accuracy, second] -> the second when the friends are told "hemma", or null
function walkHome(steps) {
  let told = null; const T0 = 1e9, scope = { ...K, home: () => HOME, mine: { live: true }, track: { fix: null, near: 0, homeAt: 0, homeLast: 0, closeAt: 0 }, U: { haversine }, arrive: () => { if (told === null) told = (scope.track.fix.at - T0) / 1000; } };
  const f = loadFunctions(["arrivedCheck"], scope);
  for (const [d, acc, t] of steps) { scope.track.fix = { lat: HOME.lat + d * M, lng: HOME.lng, acc, at: T0 + t * 1000 }; f.arrivedCheck(); }
  return told;
}
test("a bad reading never says 'hemma': 140 m from the door with ±400 m, and 100 m with ±120 m", () => {
  assert.equal(walkHome([[140, 400, 0], [140, 400, 1], [140, 400, 30], [140, 400, 60]]), null);
  assert.equal(walkHome([[100, 120, 0], [100, 120, 1], [100, 120, 30]]), null);
  assert.equal(walkHome([[5, 120, 0], [5, 120, 30]]), null, "also at the door: we do not know it");
});
test("a good reading 58 m from the door is not home", () => { assert.equal(walkHome([[58, 10, 0], [58, 10, 1], [58, 10, 30]]), null); });
test("at the door for 20 s with a good reading = home; walking on or a long silence starts over", () => {
  assert.equal(walkHome([[30, 10, 0], [30, 10, 1], [30, 10, 10]]), null, "only 10 s"); assert.equal(walkHome([[30, 10, 0], [20, 12, 10], [10, 15, 20]]), 20);
  assert.equal(walkHome([[30, 10, 0], [30, 300, 10], [30, 10, 21]]), 21, "a bad reading between two good ones changes nothing");
  assert.equal(walkHome([[30, 10, 0], [90, 10, 10], [30, 10, 21]]), null); assert.equal(walkHome([[30, 10, 0], [30, 10, 600]]), null);
});
test("a live walk: auto-home (150 m, 2 minutes) does not switch its alarm off", () => {
  const { walkOn } = loadFunctions(["walkOn"], { window: { HEMFOLJ: { _mine: () => ({ live: true }) } } }); assert.equal(walkOn(), true);
  assert.match(fs.readFileSync(DOCS + "/js/autohome.js", "utf8"), /if \(walkOn\(\)\) \{ st\.run = null/);
});
// Privacy (1 Jan 2027, found by lane drinks): a cider from "Annat", logged at home with "Exakt plats", got an exact pin on the home.
test("Annat: an exact pin only with 'Exakt plats', away from home and with a reading of 100 m or better", () => {
  const ok = (prec, home, acc) => loadFunctions(["exactOk"], { A: { prec: () => prec }, window: { PRIVACY: { inHome: () => home } } }).exactOk({ coords: { latitude: 60.15, longitude: 15.19, accuracy: acc } });
  assert.deepEqual([ok("exact", false, 20), ok("exact", true, 20), ok("exact", false, 400), ok("area", false, 20), ok("exact", false, undefined)], [true, false, false, false, true]);
  const x = fs.readFileSync(DOCS + "/js/extras.js", "utf8"); assert.match(x, /p_precise: exactOk\(pos\)/); assert.match(x, /acc: pos\.coords\.accuracy \}\);/, "a drink that waits for the network keeps its accuracy");
});
test("the care card about a friend is not hidden by Skåltimmen or a film row", () => {
  const css = fs.readFileSync(DOCS + "/polish2.css", "utf8"), rule = css.split("\n").find((l) => /#sk-banner:not\(\[hidden\]\)\) \.dl-cap/.test(l)); assert.ok(rule); assert.doesNotMatch(rule, /\.dl-cap[,{]/, "every .dl-cap in the rule leaves .af-med-cap out");
});
