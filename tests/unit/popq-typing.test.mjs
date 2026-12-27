// lane r-fix (27 Dec 2026): PN.popq thought that the user was typing for the rest of the visit when the focus stayed on a tick box
// or on a field that is not on screen any more (iPhone / WebKit after the start card). No calm pop-up showed. Found by blek-wk.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../../docs/js/popq.js", import.meta.url), "utf8");
function popq(active) {
  const body = { tagName: "BODY" };
  const document = { body, activeElement: active || body, hidden: false, addEventListener() {}, getElementById: () => null, querySelectorAll: () => [] };
  const window = { PN: {}, performance: { now: () => 60000 } };
  vm.runInNewContext(src, { window, document, PN: window.PN, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, setInterval: () => 1, clearInterval() {}, console, Date, performance: window.performance });
  return window.PN.popq;
}
const field = (tagName, type, onScreen) => ({ tagName, type, getClientRects: () => ({ length: onScreen ? 1 : 0 }) });

test("a tick box with the focus, or a text field that is gone from the screen, is not typing", () => {
  assert.equal(popq(field("INPUT", "checkbox", true)).idle(), true);
  assert.equal(popq(field("INPUT", "checkbox", false)).idle(), true);
  assert.equal(popq(field("INPUT", "text", false)).idle(), true);
});
test("a text field on screen is typing: calm pop-ups wait", () => {
  for (const f of [field("INPUT", "text", true), field("INPUT", "search", true), field("TEXTAREA", "", true), field("SELECT", "", true)]) {
    const P = popq(f); assert.equal(P.idle(), false); assert.equal(P.inCtx(), true);
  }
});
