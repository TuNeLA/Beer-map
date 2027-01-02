// lane offline (1 Jan 2027): "Hemma" and "Blockera" stay on the phone until the server says yes (docs/js/later.js). Node only, the real
// file, a clock that the test moves. The wiring in hemfolj.js, safety.js and dm.js is checked with the real functions.
import test from "node:test"; import assert from "node:assert/strict"; import vm from "node:vm"; import fs from "node:fs"; import { fileURLToPath } from "node:url";
import { makeWin } from "./minidom.mjs"; import { functionSource } from "./load.mjs";
const DOCS = fileURLToPath(new URL("../../docs/", import.meta.url)), src = (f) => fs.readFileSync(DOCS + f, "utf8"), MIN = 60e3;
const T0 = Date.parse("2027-01-08T23:40:00Z"), ok = (d) => ({ data: d, error: null, status: 200 }), dead = { data: null, error: { message: "TypeError: Failed to fetch" }, status: 0 };
function phone(answer, opt = {}) {
  let t = opt.at || T0, q = [], id = 0;
  class FD extends Date { constructor(...a) { a.length ? super(...a) : super(t); } static now() { return t; } }
  const w = makeWin({ Date: FD, Intl, setTimeout: (f, ms) => { q.push({ id: ++id, at: t + (ms || 0), f }); return id; }, clearTimeout: (i) => { q = q.filter((x) => x.id !== i); } });
  Object.assign(w._store, opt.store || {}); const ctx = vm.createContext(w); vm.runInContext(src("js/util.js"), ctx);
  w.sent = []; w.toasts = []; w.pushes = [];
  w.PN = { s: { authed: opt.authed !== false, client: { functions: { invoke: (n, o) => { w.pushes.push(o.body); return Promise.resolve(); } } } }, PUSH_ON: true, mod() {}, parseData: (d) => d, toast: (m, o) => w.toasts.push((o && o.err ? "ERR " : "") + m), rpc: async (fn, a) => { w.sent.push([fn, a]); return answer(fn, a, t); } };
  w.micro = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
  w.tick = async (ms) => { const end = t + ms; await w.micro(); for (;;) { const n = q.filter((x) => x.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0]; if (!n) break; q = q.filter((x) => x !== n); t = Math.max(t, n.at); n.f(); await w.micro(); } t = end; await w.micro(); };
  vm.runInContext(src("js/later.js"), ctx); w.log = []; w.LATER.on((ev, j) => w.log.push(ev + ":" + j.kind)); w.run = (code) => vm.runInContext(code, ctx); return w;
}
const calls = (w) => w.sent.map((x) => x[0]);

test("a good network: sent at once, nothing stays, no extra line (the tap has its own answer)", async () => {
  const w = phone(() => ok({ ok: true })), r = await w.LATER.put("walk", { id: 7 }); assert.equal(r.state, "sent"); assert.deepEqual(w.LATER.list(), []);
  assert.deepEqual(JSON.parse(JSON.stringify(w.sent)), [["walk_end", { p_id: 7, p_reason: "home", p_line: "{n} är hemma." }]]); assert.deepEqual(w.toasts, []);
  assert.deepEqual(JSON.parse(JSON.stringify(w.pushes)), [{ event: "walk_home", walk_id: 7 }], "the friends get their push");
});
test("Hemma with no network: kept, on the line, sent after the next good poll, told once", async () => {
  let net = false; const w = phone(() => (net ? ok({}) : dead)), r = await w.LATER.put("walk", { id: 7 }); assert.equal(r.state, "kept"); assert.deepEqual([...w.LATER.words()], ["Hemma"]); assert.ok(w.LATER.has("walk:7"));
  net = true; w.LATER.onPollData(); await w.tick(10); assert.deepEqual([...w.LATER.list()], []); assert.deepEqual(w.toasts, ["Gruppen vet att du är hemma."]); assert.equal(w.pushes.length, 1); assert.deepEqual(w.log, ["kept:walk", "later:walk"]);
});
test("the app was closed: it goes out at the next start", async () => {
  const a = phone(() => dead); await a.LATER.put("block", { kind: "person", group: "g1", k: "abc", name: "Lisa" }); const b = phone(() => ok({ ok: true }), { at: T0 + 60 * MIN, store: a._store });
  await b.tick(3000); assert.deepEqual(calls(b), ["block_user"]); assert.deepEqual(b.toasts, ["Lisa är blockerad."]);
});
test("Hemma waits for my drinks: the server needs a night before mark_home", async () => {
  const w = phone(() => ok({})); let n = 2; w.OUTBOX = { count: () => n, flush() {} }; assert.equal((await w.LATER.put("home")).state, "kept"); w.LATER.flush("poll"); await w.tick(10); assert.deepEqual(calls(w), []);
  n = 0; w.LATER.flush("drinks"); await w.tick(10); assert.deepEqual(calls(w), ["mark_home"]);
});
test("too late: told once, never in silence", async () => {
  const w = phone(() => dead); await w.LATER.put("walk", { id: 7 }); await w.tick(3.1 * 3600e3); w.LATER.flush("poll"); await w.tick(10);
  assert.deepEqual(w.toasts, ["ERR Gruppen fick inte veta att du är hemma. Skriv till dem."]); assert.deepEqual([...w.LATER.list()], []);
});
test("the server says no: the job ends, the caller gets the reason; slow_down is not a no", async () => {
  const w = phone(() => ({ data: null, error: { code: "P0001", message: "invalid_target" }, status: 400 })), r = await w.LATER.put("block", { kind: "msg", ref: 5, name: "Lisa" }); assert.equal(r.state, "no"); assert.equal(r.error.message, "invalid_target"); assert.deepEqual([...w.LATER.list()], []); assert.deepEqual(w.toasts, []);
  const w2 = phone(() => ({ data: null, error: { code: "P0001", message: "slow_down" }, status: 400 })); assert.equal((await w2.LATER.put("block", { kind: "msg", ref: 5 })).state, "kept");
});
test("about 7 tries in 20 minutes, not a loop; signed out = nothing goes out", async () => {
  const w = phone(() => dead); await w.LATER.put("walk", { id: 7 }); await w.tick(20 * MIN); assert.ok(w.sent.length >= 5 && w.sent.length <= 9, String(w.sent.length));
  const o = phone(() => ok({}), { authed: false }); assert.equal((await o.LATER.put("home")).state, "kept"); await o.tick(5 * MIN); assert.equal(o.sent.length, 0);
});
test("a new beer after Hemma: I am out again, so Hemma and the hidden pin do not go out later", async () => {
  const w = phone(() => dead); await w.LATER.put("home"); await w.LATER.put("stop"); await w.LATER.put("walk", { id: 7 }); w.LATER.onBeerAccepted({}, { queued: true }); assert.equal(w.LATER.list().length, 3); w.LATER.onBeerAccepted({}, {}); assert.deepEqual([...w.LATER.list()].map((j) => j.kind), ["walk"]);
});
test("a blocked person is hidden on this phone at once: pins and check-ins, also from the saved map", async () => {
  const w = phone(() => dead); w.document.querySelectorAll = () => []; w.PN.render = () => { w.drawn = 1; }; w.PN.updateCounts = () => {}; w.PN.s.beers = [{ friend_name: "Lisa" }, { friend_name: "Oskar" }, { is_mine: true }]; w.PN.s.checkins = [{ name: "Lisa" }, { name: "Oskar" }];
  const S = src("js/safety.js"); w.run("var t1 = [], A = null, authorOf = function () { return ''; }, toast = function (m) { t1.push(m); }, missing = function () { return false; }, code = function () { return ''; }, data = function (r) { return r.data; };" + ["hideHere", "afterBlock", "doBlock", "maskPins"].map((n) => functionSource(S, n)).join("\n"));
  let closed = 0; w.onDone = () => { closed++; }; w.run("doBlock({ kind: 'person', group: 'g1', k: 'abc', name: 'Lisa', onDone: window.onDone })"); assert.deepEqual(w.PN.s.beers.map((b) => b.friend_name), ["Oskar", undefined], "in the same moment"); await w.tick(10);
  assert.deepEqual(w.PN.s.checkins.map((c) => c.name), ["Oskar"]); assert.equal(closed, 1); assert.match(w.run("t1[0]"), /^Lisa är dold för dig\. Blockeringen går igenom när du har nät\./);
  assert.deepEqual([...w.run("maskPins([{ friend_name: 'Lisa', beer_count: 3 }, { friend_name: 'Oskar', beer_count: 2 }])")].map((p) => p.friend_name), ["Oskar"]); assert.equal(w.LATER.hides("Oskar"), false);
});
test("Följ mig hem: a network fault keeps Hemma and ends the sharing here; a no of the server is still a red line", () => {
  const S = src("js/hemfolj.js"), w = phone(() => dead); w.run("var ended = [], said = [], A = { toast: function (m, o) { said.push([m, o.action && o.action.label]); } }, L = function (s) { return s; }, onMine = function (m) { ended.push(m); };" + functionSource(S, "keepHome"));
  assert.equal(w.run("keepHome(7, { error: { message: 'timeout' } })"), true); assert.ok(w.LATER.has("walk:7")); assert.equal(w.run("ended.length"), 1); assert.deepEqual([...w.run("said[0]")], ["Hemma. Gruppen får veta det när du har nät. Låt appen vara öppen.", "Skicka sms"]);
  assert.equal(w.run("keepHome(8, { error: { message: 'walk_not_found' }, status: 400 })"), false); assert.match(functionSource(S, "onMine"), /LATER\.has\("walk:" \+ m\.id\)/);
});
test("Följ mig hem: the hook stands in call(): 'Hemma' with no answer is kept, the red line of arrive() never comes; 'Avbryt' and a real no go on as before", async () => {
  const S = src("js/hemfolj.js"), run = async (reason, error) => { const w = phone(() => dead); w.run("var off = false, kept = [], U = { missing: function () { return false; } }, A = { LIVE: true, authed: function () { return true; }, rpc: function () { return Promise.resolve({ error: " + JSON.stringify(error) + " }); } }, keepHome = function (id, r) { if (!/timeout/.test(r.error.message)) return false; kept.push(id); return true; };" + functionSource(S, "call"));
    return [await Promise.race([w.run("call('walk_end', { p_id: 7, p_reason: '" + reason + "' })").then(() => "answer"), new Promise((r) => setTimeout(() => r("quiet"), 30))]), [...w.run("kept")].join()]; };
  assert.deepEqual(await run("home", { message: "timeout" }), ["quiet", "7"]); assert.deepEqual(await run("stop", { message: "timeout" }), ["answer", ""]); assert.deepEqual(await run("home", { message: "walk_not_found" }), ["answer", ""]);
});
test("with lane home in the app the card 'Du är hemma' says it: no second line beside it", async () => {
  for (const card of [true, false]) { let net = false; const w = phone(() => (net ? ok({ id: 7, live: false }) : dead)), got = []; w.PN.home = { done: (via, o) => { got.push([via, o.walk]); return card; } };
    await w.LATER.put("walk", { id: 7 }); net = true; await w.LATER.flush("poll"); await w.tick(3000); assert.deepEqual(got, [["walk", true]]); assert.equal(w.toasts.length, card ? 0 : 1); }
});
test("PN.later.put('drink') goes into the one queue", async () => { const w = phone(() => dead); let got = null; w.OUTBOX = { add: (o) => { got = o; return { ok: true, n: 1 }; }, flush() {}, count: () => 1 }; const r = await w.LATER.put("drink", { kind: "vin", at: 5 }); assert.equal(r.state, "kept"); assert.equal(got.kind, "vin"); });
