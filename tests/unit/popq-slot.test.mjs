// PN.popq (docs/js/popq.js): one pop-up at a time, also on a slow phone. 1 Jan 2027: the log note was on its way (it fades in, nothing
// drawn after 1.5 s), POPQ took it for gone, and "Dagens order" came over it. Node only, the real file, a clock that the test moves.
import test from "node:test"; import assert from "node:assert/strict"; import vm from "node:vm"; import fs from "node:fs"; import { fileURLToPath } from "node:url";
const SRC = fs.readFileSync(fileURLToPath(new URL("../../docs/js/popq.js", import.meta.url)), "utf8");
function world() {
  let t = Date.parse("2027-01-08T20:40:00Z"); class FD extends Date { constructor(...a) { a.length ? super(...a) : super(t); } static now() { return t; } }
  const store = {}, doc = { hidden: false, activeElement: null, body: { className: "" }, addEventListener() {}, getElementById: () => null, querySelectorAll: () => [] };
  const w = { document: doc, Date: FD, console, setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, sessionStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } }, getComputedStyle: (e) => e.st };
  w.window = w; vm.runInContext(SRC, vm.createContext(w)); w.PN.popq._reset({ t: 60000 }); w.PN.popq._idle(60000); w.go = (ms) => { t += ms; }; return w;
}
const box = (opacity) => ({ nodeType: 1, isConnected: true, hidden: false, st: { display: "block", visibility: "visible", opacity } });
const note = (w, el) => w.PN.popq.offer({ key: "note", prio: "social", cap: false, ms: 15000, show: () => el }), tip = (w) => w.PN.popq.take({ key: "tip", prio: "tip", cap: false });

test("a pop-up that is not drawn yet holds its place: the next one does not come over it", () => {
  const w = world(), el = box("0"); note(w, el); assert.equal(w.PN.popq._state().cur, "note"); w.go(1500);
  assert.equal(w.PN.popq.busy(), true, "1.5 s, nothing drawn yet"); assert.equal(tip(w), false, "the tip waits"); el.st.opacity = "1"; w.go(6000); assert.equal(w.PN.popq.busy(), true, "on the screen"); assert.equal(tip(w), false);
  w.go(8000); assert.equal(w.PN.popq.busy(), false, "after its 15 s others may come");
});
test("a pop-up that never comes, or has gone, gives its place back", () => {
  let w = world(), el = box("0"); note(w, el); w.go(4100); assert.equal(w.PN.popq.busy(), false, "never drawn: free after 4 s");
  w = world(); el = box("1"); note(w, el); w.go(900); assert.equal(w.PN.popq.busy(), true); el.st.opacity = "0"; w.go(300); assert.equal(w.PN.popq.busy(), false, "it was there and faded out: free at once");
  w = world(); el = box("0"); note(w, el); w.go(600); el.isConnected = false; assert.equal(w.PN.popq.busy(), false, "taken away before it was drawn");
  w = world(); el = box("0"); note(w, el); w.go(600); el.hidden = true; assert.equal(w.PN.popq.busy(), false);
});
