// Lane motion, 1 Jan 2027: PN.mo (js/mo.js): springs as lists of stops, tokens as functions. Values by hand: T6-motion 2.2.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { page, REPO } from "./motion-lib.mjs";

test("PN.mo.spring: starts at 0, ends at 1, the overshoot is small for a control and larger for a reward", () => {
  const { win } = page(), SP = win.PN.mo.SP, top = (s) => (Math.max(...s.k) - 1) * 100;
  for (const [n, want] of [["press", 1.5], ["pop", 4.6], ["reward", 9.5]]) {
    assert.ok(Math.abs(SP[n].k[0]) < 1e-9 && SP[n].k.at(-1) === 1, n); assert.ok(Math.abs(top(SP[n]) - want) < 0.7, n + " overshoot " + top(SP[n]).toFixed(2) + " %");
    assert.ok(Math.abs(SP[n].k.at(-2) - 1) < 0.02, n + ": almost at rest before the last stop (no jump at the end)");
  }
  assert.ok(Math.max(...win.PN.mo.spring(0.3, 0, 400, 20).k) <= 1, "bounce 0 never goes over");
});
test("PN.mo.go: keyframes with the plain word linear (the iPhone runs them outside the page); nothing with reduced motion", () => {
  const { win } = page(), calls = [], el = { animate: (k, o) => (calls.push([k, o]), { ok: 1 }) };
  assert.ok(win.PN.mo.go(el, "scale", 0.94, 1, "press").ok); const [k, o] = calls[0];
  assert.equal(o.easing, "linear"); assert.equal(o.duration, 300); assert.equal(k.length, 13); assert.equal(k[0].scale, "0.9400"); assert.equal(k[12].scale, "1.0000");
  win.PN.mo.go(el, "translate", -28, 0, "pop"); assert.equal(calls[1][0][0].translate, "0 -28.0000px"); win.PN.mo.go(el, "rotate", 9, 0, "reward"); assert.equal(calls[2][0][0].rotate, "9.0000deg");
  assert.equal(page({ still: true }).win.PN.mo.go(el, "scale", 0.94, 1, "press"), null); assert.equal(calls.length, 3);
});
test("PN.mo.curve: a token as a function (the camera moves with the curve of the card)", () => {
  const c = page().win.PN.mo.curve("--e-in"), f = page().win.PN.mo._bezier(0.25, 0.1, 0.25, 1);
  assert.equal(c(0), 0); assert.equal(c(1), 1); assert.ok(Math.abs(c(0.181) - 0.7625) < 0.01); assert.ok(Math.abs(f(0.5) - 0.8024) < 0.002, "the CSS keyword ease at 50 % = 0.8024");
  assert.equal(page().win.PN.mo.curve("--nope"), undefined);
});
test("ÖL!: one press. No DOM foam from pnds.js (store builds and 'Ångra' had it), one element, the wait ring rests", () => {
  const rd = (f) => fs.readFileSync(path.join(REPO, f), "utf8"), code = (s) => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  assert.doesNotMatch(code(rd("docs/js/pnds.js")), /pn-foam|pn-spring/);
  assert.match(rd("docs/juice.css"), /\.beer-wrap\.jc-pop>#btn-beer\{animation:jcPop/); assert.doesNotMatch(rd("docs/juice.css"), /\.beer-wrap\.jc-pop\{/);
  assert.match(rd("docs/styles.css"), /\.beer-wrap\.cd \.cd-ring\{opacity:0;transition:none\}/);
});
