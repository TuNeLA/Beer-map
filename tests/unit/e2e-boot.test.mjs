// T16 (1 Jan 2027): a page start in the browser tests waits for the app and not for 3.5 s.
// 1. calm.js really lets a sheet through after ONE trusted key (and not after a script event): the rule that the helper uses.
// 2. ready() in both helpers presses that key before it waits, and never sleeps 3.5 s.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { spawnSync } from "node:child_process";

const ROOT = new URL("../../", import.meta.url).pathname, E2E = ROOT + "tests/e2e/";
function calmPage() {
  const L = {}; let clock = 1e12;
  const el = () => ({ hidden: true, style: {}, classList: { add() {}, remove() {}, contains: () => false }, appendChild() {}, setAttribute() {}, addEventListener() {}, querySelector: () => null });
  const document = { hidden: false, addEventListener(ev, fn) { (L[ev] = L[ev] || []).push(fn); }, getElementById: () => ({ hidden: true }), querySelector: () => null, querySelectorAll: () => [], createElement: el, body: el(), documentElement: el(), head: el() };
  class D extends Date { constructor(...a) { super(...(a.length ? a : [clock])); } static now() { return clock; } }
  const w = { document, location: { search: "", hostname: "x" }, localStorage: { getItem: () => null, setItem() {} }, navigator: {}, Date: D, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, console, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
  w.window = w; vm.createContext(w); vm.runInContext(readFileSync(ROOT + "docs/js/calm.js", "utf8"), w);
  try { w.CALM.init({ openSheet() {}, toast() {}, map: null, $: () => null }); } catch (e) { /* the map part needs a real page */ }
  return { held: () => w.CALM.sheet("Inställningar", () => {}, {}), key: (trusted) => (L.keydown || []).forEach((f) => f({ isTrusted: trusted })), tick: (ms) => { clock += ms; } };
}
test("calm.js: 1 s after the start a script click is held, after one real key it is not", () => {
  let p = calmPage(); p.tick(1000); assert.equal(p.held(), true);
  p = calmPage(); p.tick(1000); p.key(true); p.tick(50); assert.equal(p.held(), false);
  p = calmPage(); p.tick(1000); p.key(false); p.tick(50); assert.equal(p.held(), true, "an event made by a script is not a person");
  p = calmPage(); p.tick(4100); assert.equal(p.held(), false, "after 4 s nothing is held");
});
for (const h of ["ds-helpers.js", "d2-helpers.js"]) {
  const run = (set) => {
    const env = { ...process.env }; delete env.PN_BOOT_SLEEP; delete env.PN_BOOT_KEY; Object.assign(env, set);
    const r = spawnSync("node", ["-e", `
      const calls = [], page = { goto: async () => { calls.push("goto"); }, keyboard: { press: async (k) => { calls.push("key " + k); } }, waitForTimeout: async (ms) => { calls.push("sleep " + ms); },
        evaluate: async () => { calls.push("evaluate"); return true; }, waitForFunction: async (f, a) => { calls.push("wait " + JSON.stringify(a)); } };
      require(${JSON.stringify(E2E + h)}).boot(page).then(() => console.log("CALLS " + JSON.stringify(calls)));`], { encoding: "utf8", env });
    return JSON.parse((/CALLS (.*)/.exec(r.stdout) || [0, "null"])[1]) || assert.fail(r.stderr);
  };
  test(h + ": PN_BOOT_SLEEP=0 = one real key, then named waits, no sleep over 300 ms", () => {
    const c = run({ PN_BOOT_SLEEP: "0" }), t = c.join(" | ");
    assert.ok(c.includes("key Shift") && c.indexOf("key Shift") < c.length - 3, t);
    assert.ok(c.filter((x) => /^sleep/.test(x)).every((x) => +x.slice(6) <= 300), t);
    assert.ok(c.includes("wait [false,-100]"), "the 4 s quiet window is not waited for: " + t);
  });
  test(h + ": without the switch nothing changes (3.5 s); PN_BOOT_KEY=0 keeps the old named wait", () => {
    const o = run({}); assert.ok(o.includes("sleep 3500") && !o.some((x) => /^key/.test(x)), o.join(" | "));
    const c = run({ PN_BOOT_SLEEP: "0", PN_BOOT_KEY: "0" }); assert.ok(c.includes("wait [false,4000]") && !c.some((x) => /^key/.test(x)), c.join(" | "));
  });
}
