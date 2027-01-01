// research T12 (1 Jan 2027): the switch "Vibration" (Inställningar) did not stop six places: both skål screens, the party games, the friend
// row and Följ mig hem talked to the motor themselves. Now all go through FX.vibrate (js/juice.js asks the switch there).
// Only an alarm may shake a phone that is set to still: alarm.js, gw.js ("Är du hemma?") and sos.js.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import { functionSource, DOCS } from "./load.mjs";
const rd = (f) => readFileSync(DOCS + "/js/" + f, "utf8");
const run = (f, name, on) => { const got = [], nav = { vibrate: (p) => { got.push(p); return true; } }, w = { navigator: nav, FX: { vibrate: (p) => { if (on) nav.vibrate(p); } } }; w.window = w; const c = vm.createContext(w); vm.runInContext(functionSource(rd(f), name), c); w[name]([40, 40, 80]); return got; };
test("Vibration off = still, on = the same buzz as before", () => {
  for (const [f, n] of [["bold-bump.js", "vib"], ["bump.js", "vib"], ["spel-ui.js", "buzz"], ["party-ui.js", "buzz"]]) { assert.deepEqual(run(f, n, false), [], f); assert.equal(JSON.stringify(run(f, n, true)), "[[40,40,80]]", f); }
});
test("nobody else talks to the motor: FX first, or it is an alarm", () => {
  const bad = []; for (const f of readdirSync(DOCS + "/js").filter((x) => x.endsWith(".js") && !["fx.js", "juice.js", "alarm.js", "gw.js", "sos.js"].includes(x))) rd(f).split("\n").forEach((l, i) => { if (/navigator\.vibrate\(/.test(l) && !/FX\.vibrate/.test(l) && !/^\s*(\/\/|\*)/.test(l)) bad.push(f + ":" + (i + 1)); });
  assert.deepEqual(bad, []);
});
