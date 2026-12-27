// R-64: one owner of the Back button. js/sheetnav.js runs against a fake browser whose history.go() is slow, as in real life.
// Old code (before R-64): the 80 ms test fails (Back leaves the app, or closes nothing).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const ROOT = new URL("../../", import.meta.url);
const SRC = fs.readFileSync(new URL("docs/js/sheetnav.js", ROOT), "utf8");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// slow = ms from history.go() to the popstate. first = an entry of another site under the app (a web tab).
function browser(slow) {
  const ls = {}, list = [{ out: true }, { st: null }]; let i = 1;
  const b = { left: false, len: () => list.length, idx: () => i, state: () => list[i].st };
  const el = () => ({ hidden: true, scrollTop: 0, dataset: {}, style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, addEventListener() {}, querySelector: () => null, contains: () => false });
  const nodes = { sheet: el(), "sheet-body": el(), backdrop: el() };
  const go = (n) => { const to = i + n; setTimeout(() => { if (to < 0 || to >= list.length) return; i = to; if (list[i].out) { b.left = true; return; }
    (ls.popstate || []).slice().forEach((f) => f({ state: list[i].st })); }, slow); };
  const win = { addEventListener: (k, f) => (ls[k] = ls[k] || []).push(f), removeEventListener: (k, f) => { ls[k] = (ls[k] || []).filter((x) => x !== f); }, matchMedia: () => ({ matches: false }) };
  const ctx = { window: win, document: { getElementById: (id) => nodes[id] || null, addEventListener() {}, querySelector: () => null, body: { contains: () => false } },
    history: { get state() { return list[i].st; }, go, back: () => go(-1), pushState: (st) => { list.length = i + 1; list.push({ st }); i++; }, replaceState: (st) => { list[i] = { st }; } },
    setTimeout, clearTimeout, setInterval, clearInterval, Date, console };
  vm.runInNewContext(SRC, ctx);
  const N = win.SHEETNAV;
  // the same order of hooks as js/app-ui.js openSheet / closeSheet
  const app = {
    openSheet(t, build, o) { const s = nodes.sheet, r = N.willOpen(t, build, o || {}, !s.hidden); if (r) { t = r[0]; build = r[1]; } s.hidden = false; app.title = t; N.didOpen(t, build, o || {}); },
    closeSheet(r) { if (N.willClose(r)) return; nodes.sheet.hidden = true; app.title = null; N.didClose(); }
  };
  N.init(app);
  return Object.assign(b, { N, app, open: () => !nodes.sheet.hidden, back: () => go(-1), hist: ctx.history });
}
const A = () => 1, B = () => 2;

for (const gap of [0, 5, 80, 150]) test("50 times close + open with " + gap + " ms between, slow browser: Back closes the sheet, then nothing is left over", async () => {
  const b = browser(90);
  b.app.openSheet("Meny", A);
  for (let k = 0; k < 50; k++) { b.app.closeSheet(); await sleep(gap); b.app.openSheet("Meny", A); await sleep(gap ? 10 : 0); }
  await sleep(500);
  assert.equal(b.left, false, "the app did not leave its own page");
  assert.equal(b.idx(), 2, "one step for one open sheet");
  b.back(); await sleep(250);
  assert.equal(b.open(), false, "one Back closes the sheet"); assert.equal(b.left, false); assert.equal(b.idx(), 1);
});

test("close with ✕ right after an open never leaves the app", async () => {
  const b = browser(60);
  for (const gap of [60, 5, 80, 30, 0, 100, 20, 60]) { b.app.openSheet("Meny", A); await sleep(gap); b.app.closeSheet(); await sleep(gap); }
  await sleep(300);
  assert.equal(b.left, false); assert.equal(b.idx(), 1);
});

test("two sheets and a panel on top: Back takes them in the order they opened", async () => {
  const b = browser(5), seen = [];
  b.app.openSheet("Meny", A); b.app.openSheet("Vänner", B);
  b.N.layer(() => { seen.push("panel"); }, "x");
  b.back(); await sleep(30); assert.deepEqual(seen, ["panel"]); assert.equal(b.app.title, "Vänner");
  b.back(); await sleep(30); assert.equal(b.app.title, "Meny");
  b.back(); await sleep(30); assert.equal(b.open(), false); assert.equal(b.idx(), 1); assert.equal(b.left, false);
});

test("a panel that says true stays open and Back works again (Lämna spelet?)", async () => {
  const b = browser(5); let ask = 0, mid = true;
  b.N.layer(() => { if (mid) { ask++; return true; } }, "game");
  b.back(); await sleep(30); b.back(); await sleep(30);
  assert.equal(ask, 2); assert.equal(b.idx(), 2); assert.equal(b.left, false);
  mid = false; b.back(); await sleep(30); assert.equal(b.idx(), 1); assert.equal(b.N._nav().want, 0);
});

test("panel closes and opens a sheet in the same tap: no history move at all", async () => {
  const b = browser(40), l = b.N.layer(() => {}, "search");
  const len = b.len(); l.done(); b.app.openSheet("Bar", A); await sleep(120);
  assert.equal(b.len(), len); assert.equal(b.idx(), 2); b.back(); await sleep(120); assert.equal(b.open(), false); assert.equal(b.idx(), 1);
});

test("the address was cleaned with replaceState(null) while a sheet was open: Back still closes one thing at a time", async () => {
  const b = browser(5);
  b.app.openSheet("Meny", A); b.hist.replaceState(null); b.app.openSheet("Vänner", B);
  b.back(); await sleep(30); assert.equal(b.app.title, "Meny"); b.back(); await sleep(30); assert.equal(b.open(), false); assert.equal(b.left, false);
});

test("no other file moves the history", () => {
  const dir = new URL("docs/js/", ROOT), bad = [];
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith(".js") || f === "sheetnav.js") continue;
    fs.readFileSync(new URL(f, dir), "utf8").split("\n").forEach((l, i) => {
      if (/history\s*\.\s*(pushState|back|forward|go)\s*\(/.test(l.replace(/\/\/.*$/, "")) && !(f === "pnui.js" && /^\s*history\.back\(\);$/.test(l))) bad.push(f + ":" + (i + 1));   // pnui.js: only when sheetnav.js is missing
    });
  }
  assert.deepEqual(bad, [], "use SHEETNAV.layer(onBack, name) in js/sheetnav.js");
});
