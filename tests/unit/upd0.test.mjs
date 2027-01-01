// lane polish2 (2 Jan 2027), owner I-195: "It says that I have the beta on, but I don't see the 3D button. Let's refresh. Okay, now it works."
// docs/js/upd0.js with a clock and a browser of our own: the newest version comes by itself, at the first moment when nobody has a hand on the app.
// UPD0_FILE=<file> runs the same checks on an other copy (the old code: the checks marked OLD RED fail there).
// Run: node --test tests/unit/upd0.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const SRC = fs.readFileSync(process.env.UPD0_FILE || new URL("../../docs/js/upd0.js", import.meta.url), "utf8");
const KANAL = fs.readFileSync(new URL("../../docs/js/kanal.js", import.meta.url), "utf8");

/* a small browser. o: { found: ms until the server says "newer", inst: ms from there until the new version is complete, search, splash: ms until the
   map has painted (then js/pnds.js takes the splash away, unless UPD0.holding()), beta: { mine, theirs() }, net: "off" } */
function world(o = {}) {
  let now = 1e12, t0 = now, id = 0; const q = [], L = { doc: {}, win: {}, sw: {} }, ss = Object.assign({}, o.ss), log = [];
  const on = (k) => (ev, f) => (L[k][ev] = L[k][ev] || []).push(f), fire = (k, ev, x) => (L[k][ev] || []).forEach((f) => f(x || {}));
  const later = (f, ms, every) => { q.push({ id: ++id, at: now + Math.max(0, ms || 0), f, every }); return id; }, drop = (n) => { const i = q.findIndex((x) => x.id === n); if (i >= 0) q.splice(i, 1); };
  const el = (id0) => { const e = { id: id0, className: "", style: {}, hidden: true, _small: { textContent: "Laddar PintsNow…" }, appendChild() {}, setAttribute() {}, querySelector: (s) => (s === "small" ? e._small : null), querySelectorAll: () => e.fields || [] }; return e; };
  const E = { "pn-splash": el("pn-splash"), sheet: el("sheet"), intro: el("intro") }; if (o.beta) E["olnu-beta"] = { textContent: "BETA " + o.beta.mine };
  const body = { appendChild(c) { if (c.id) { E[c.id] = c; c.parentNode = { removeChild() { delete E[c.id]; } }; } } };
  const document = { hidden: !!o.hidden, body, activeElement: null, addEventListener: on("doc"), getElementById: (k) => E[k] || null, querySelector: (s) => (E._q && E._q[s]) || null, createElement: () => el("") };
  const reg = { active: {}, installing: null, waiting: null, _l: [], addEventListener(ev, f) { if (ev === "updatefound") this._l.push(f); }, asks: 0,
    update() { this.asks++; return new Promise((ok, no) => { if (o.found == null) { later(o.never ? () => {} : () => ok(reg), 200); return; }
      later(() => { if (reg.installing || reg.waiting || reg.done) return ok(reg); newer(); ok(reg); }, o.found); }); } };
  function newer() {
    const w = { state: "installing", _l: [], addEventListener(ev, f) { this._l.push(f); }, postMessage(m) { if (m.type === "pn-skip" && !w.skip) { w.skip = 1; later(() => { reg.waiting = null; reg.active = w; reg.done = 1; fire("sw", "controllerchange"); }, o.swap || 300); } } };
    reg.installing = w; reg._l.forEach((f) => f()); later(() => { w.state = "installed"; reg.installing = null; reg.waiting = w; w._l.forEach((f) => f()); }, o.inst == null ? 1500 : o.inst);
  }
  const serviceWorker = { controller: o.first ? null : {}, addEventListener: on("sw"), getRegistration: async () => reg, register: async () => reg };
  const W = { navigator: { serviceWorker, onLine: true, connection: o.conn }, document, location: { search: o.search || "", hash: "", href: "https://x.test/app/", hostname: "x.test", reload() { log.push({ at: now - t0, hidden: document.hidden, cover: !!E["pn-splash"] }); } },
    sessionStorage: { getItem: (k) => (k in ss ? ss[k] : null), setItem: (k, v) => { ss[k] = String(v); }, removeItem: (k) => { delete ss[k]; } }, localStorage: { getItem: () => null, setItem() {} }, addEventListener: on("win"), PN: { s: {} },
    setTimeout: (f, ms) => later(f, ms), clearTimeout: drop, setInterval: (f, ms) => later(f, ms, ms), clearInterval: drop, performance: { now: () => now - t0 }, Date: class extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } },
    fetch: async () => ({ ok: true, text: async () => `<b id="olnu-beta">BETA ${o.beta.theirs()}</b>` }), console };
  W.window = W; vm.createContext(W); vm.runInContext(SRC, W);
  if (o.beta) W.KANAL = { running: () => true, base: () => "https://x.test/beta/", sha: () => o.beta.mine };
  const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
  const w = { W, E, log, ss, reg, newer, doc: document, at: () => now - t0, held: 0,
    touch() { fire("doc", "pointerdown"); }, hide(v) { document.hidden = v; fire("doc", "visibilitychange"); }, load() { fire("win", "load"); },
    async run(ms) { const end = now + ms; await flush(); for (;;) { q.sort((a, b) => a.at - b.at || a.id - b.id); const x = q[0]; if (!x || x.at > end || log.length) break; now = Math.max(now, x.at); if (x.every) x.at = now + x.every; else q.shift(); x.f(); await flush(); } if (!log.length) now = end; } };
  // js/pnds.js ds37: the splash goes when the map has painted, unless UPD0 holds it
  const paint = o.splash == null ? 1500 : o.splash; (function ds37() { if (now - t0 >= paint && !(W.UPD0 && W.UPD0.holding && W.UPD0.holding())) { delete E["pn-splash"]; w.gone = now - t0; return; } later(ds37, 60); })();
  later(() => w.load(), 900);
  return w;
}

test("OLD RED: a start shows the newest version: one reload under the same splash, within a few seconds, no help from the user", async () => {
  const all = world({ found: 300, inst: 2200 }); await all.run(60e3); assert.equal(all.log.length, 1, "a minute after the start the newest version is there");
  const w = world({ found: 300, inst: 2200 }); await w.run(1900);
  assert.equal(w.W.UPD0.holding(), true); assert.ok(w.E["pn-splash"], "the splash is still there: nobody sees the old version"); assert.equal(w.E["pn-splash"]._small.textContent, "Hämtar nya versionen…");
  await w.run(30e3);
  assert.equal(w.log.length, 1, "one reload"); assert.ok(w.log[0].at < 4000, "after " + w.log[0].at + " ms"); assert.equal(w.gone, undefined, "the app was never opened twice for the eye (I-107)");
});
test("no newer version: the splash goes as always; a server that does not answer holds it 1.5 s at most", async () => {
  let w = world({}); await w.run(8000); assert.equal(w.log.length, 0); assert.ok(w.gone < 1600, String(w.gone));
  w = world({ never: true, splash: 300 }); await w.run(8000); assert.equal(w.log.length, 0); assert.ok(w.gone < 1700, String(w.gone));
});
test("a long download: the app opens after 6 s with the old version, and the new one comes when nobody has touched it for a while", async () => {
  const w = world({ found: 300, inst: 12e3 }); await w.run(11e3);
  assert.equal(w.log.length, 0); assert.ok(w.gone >= 5900 && w.gone < 6200, String(w.gone)); assert.equal(w.W.UPD0.holding(), false);
  await w.run(20e3); assert.equal(w.log.length, 1); assert.ok(w.log[0].cover, "under the splash");
});
test("a tap on the splash gives the app at once, and the version does not come under the hand", async () => {
  const w = world({ found: 300, inst: 2200 }); await w.run(1800); w.touch(); await w.run(200);
  assert.ok(w.gone < 2100, "the splash went with the tap: " + w.gone);
  for (let i = 0; i < 12; i++) { await w.run(5000); w.touch(); }
  assert.equal(w.log.length, 0, "a minute of use: no reload"); await w.run(50e3); assert.equal(w.log.length, 1, "45 s without a hand: now");
});
test("a start from a link (a push about a friend) never waits and never reloads in the start", async () => {
  const w = world({ found: 300, inst: 2200, search: "?sos=12" }); await w.run(5000); assert.equal(w.log.length, 0); assert.ok(w.gone < 1600);
});
test("a slow line (2g, 3g, data saver) does not hold the start", async () => {
  for (const conn of [{ effectiveType: "3g" }, { effectiveType: "slow-2g" }, { saveData: true }]) { const w = world({ found: 300, inst: 20e3, conn }); await w.run(3000); assert.ok(w.gone < 1600, JSON.stringify(conn)); }
});
test("OLD RED: a tab that stays open (a computer) gets the new version by itself, and never with something in progress", async () => {
  const open = async () => { const w = world({}); await w.run(20e3); w.touch(); w.newer(); await w.run(2000); return w; };
  let w = await open(); await w.run(60e3); assert.equal(w.log.length, 1, "nobody there for 45 s");
  for (const [k, set] of [["a sheet is open", (x) => { x.E.sheet.hidden = false; }], ["a bar card is open", (x) => { x.E._q = { ".leaflet-popup": {} }; }], ["a game is open", (x) => { x.E._q = { ".takeover": {} }; }],
    ["somebody writes", (x) => { x.doc.activeElement = { tagName: "INPUT", value: "hej" }; }], ["the undo button is there", (x) => { x.W.PN.s.undoEl = {}; }], ["Följ mig hem is on", (x) => { x.W.HEMFOLJ = { _mine: () => ({ live: true }) }; }]]) {
    w = await open(); set(w); await w.run(120e3); assert.equal(w.log.length, 0, k);
  }
  w = await open(); w.E.sheet.hidden = false; await w.run(31 * 60e3); assert.equal(w.log.length, 1, "a page that was left open for half an hour, with no words in it");
  w = await open(); w.E.sheet.hidden = false; w.E.sheet.fields = [{ type: "text", value: "Vi ses" }]; await w.run(31 * 60e3); assert.equal(w.log.length, 0, "words that are not sent stay");
});
test("OLD RED: a hidden tab takes the new version where nobody sees it", async () => {
  const w = world({}); await w.run(20e3); w.touch(); w.hide(true); w.newer(); await w.run(10e3); assert.equal(w.log.length, 0, "not at once: a short look at an other window");
  await w.run(30e3); assert.equal(w.log.length, 1); assert.equal(w.log[0].hidden, true);
});
test("back after 3 min with a version that is ready: at once, under the splash; after 1 min not at once", async () => {
  let w = world({}); await w.run(20e3); w.touch(); w.newer(); await w.run(2000); w.E.sheet.hidden = false; w.hide(true); await w.run(180e3); assert.equal(w.log.length, 0, "a sheet was open");
  w.E.sheet.hidden = true; w.hide(false); await w.run(1000); assert.equal(w.log.length, 1); assert.ok(w.log[0].cover);
});
test("loop guard: two versions in a row = one reload by itself in 10 minutes", async () => {
  const w = world({ found: 300, inst: 1000, ss: { "pn.upd.at": String(1e12 - 60e3) } }); await w.run(5 * 60e3); assert.equal(w.log.length, 0); assert.ok(w.gone < 1700, "and the start does not wait");
});
test("OLD RED: the beta inside the normal app finds a newer beta (the worker of the normal app never tells it)", async () => {
  let theirs = "aaaaaaa1"; const w = world({ beta: { mine: "aaaaaaa1", theirs: () => theirs } }); await w.run(60e3); w.touch(); assert.equal(w.log.length, 0);
  theirs = "bbbbbbb2"; await w.run(12 * 60e3); assert.equal(w.log.length, 1, "found by the 10 min look, one reload");
  const again = world({ beta: { mine: "aaaaaaa1", theirs: () => "bbbbbbb2" }, ss: { "pn.upd.beta": "bbbbbbb2" } }); await again.run(30 * 60e3); assert.equal(again.log.length, 0, "the reload did not bring it (no network): never a loop");
  assert.match(KANAL, /base: function \(\) \{ return BETA; \}/);
});
test("the map stays where the person had it after such a reload; a normal start goes to me as before", () => {
  let w = world({ ss: { "pn.upd.why": "quiet|1" } }); assert.equal(w.W.UPD0.again, "quiet");
  w = world({ ss: { "pn.upd.why": "boot|1" } }); assert.equal(w.W.UPD0.again, "");
  assert.match(fs.readFileSync(new URL("../../docs/js/app-map.js", import.meta.url), "utf8"), /stay = opts\.quiet && window\.UPD0 && window\.UPD0\.again/);
});
