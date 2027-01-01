// Safety, 1 Jan 2027: "Hemma" on the "Följ mig hem" banner. One tap 2 km from home told everybody "is home", ended the sharing and
// switched the walk alarm off. Real app code (js/hemfolj.js confirmHome), no browser.
import test from "node:test";
import assert from "node:assert/strict";
import { loadFunctions } from "./load.mjs";

function rig(dist, o = {}) {
  let home = 0; const attr = {}, b = { isConnected: true, textContent: "Hemma", setAttribute(k, v) { attr[k] = v; }, getAttribute: (k) => attr[k] || null, removeAttribute(k) { delete attr[k]; } }, later = [];
  const scope = { home: () => (o.noHome ? null : { lat: 60, lng: 15 }), track: o.noFix ? null : { fix: { lat: 60, lng: 15, acc: o.acc || 10 } }, U: { haversine: () => dist }, arrive() { home++; }, L: (sv) => sv, box: null, banner() {}, setTimeout(f) { later.push(f); } };
  const { confirmHome } = loadFunctions(["confirmHome"], scope);
  return { tap: () => confirmHome(b), b, n: () => home, wait: () => later.splice(0).forEach((f) => f()) };
}
test("close to home: one tap", () => { const r = rig(120); r.tap(); assert.equal(r.n(), 1); });
test("2 km from home: the first tap only asks, the second one means it", () => {
  const r = rig(2000); r.tap(); assert.equal(r.n(), 0, "nobody is told, the alarm stays on"); assert.match(r.b.textContent, /Är du hemma/); r.tap(); assert.equal(r.n(), 1);
});
test("the question goes away after some seconds: a later tap asks again", () => { const r = rig(2000); r.tap(); r.wait(); r.tap(); assert.equal(r.n(), 0); });
test("no home saved or no position: it asks", () => { for (const o of [{ noHome: 1 }, { noFix: 1 }]) { const r = rig(0, o); r.tap(); assert.equal(r.n(), 0); } });
