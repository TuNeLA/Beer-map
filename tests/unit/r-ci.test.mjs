// lane r-ci (I-167): R-70 the outbox stops at 05:00 · R-63 faces are asked again after 10 minutes, a new member after 1.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const js = (f) => fs.readFileSync(new URL("../../docs/js/" + f, import.meta.url), "utf8");
const T = (s) => new Date(s).getTime();   // 2026-12-19: Swedish time = +01:00
const next5 = (d) => { const x = new Date((d ? +d : 0) + 3600e3), t = Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate(), 4); return new Date(x.getUTCHours() < 5 ? t : t + 864e5); };

function x8(q, at) {
  const store = { "olnu.x8.outbox": JSON.stringify(q) }, clock = { t: at }, sent = [], gone = [];
  class D extends Date { constructor(...a) { super(...(a.length ? a : [clock.t])); } static now() { return clock.t; } }
  const said = [], late = [], win = { crypto: globalThis.crypto, U: { next5am: next5, errCode: () => "", missing: () => false, ls: { getJSON: () => null, setJSON() {}, del() {} } }, addEventListener() {},
    PN: { s: { authed: true }, rpc: (n, a) => { if (n === "add_late_drinks") late.push(a.p_beers); return Promise.resolve({ data: { ok: true, added: 1 } }); }, toast: (m) => said.push(m) } };
  const ctx = { window: win, document: { addEventListener() {}, getElementById: () => null, querySelector: () => null, body: { classList: { add() {}, remove() {} } }, visibilityState: "visible" },
    navigator: { onLine: true }, localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    Date: D, setTimeout: (f, ms) => { if (!ms || ms === 1500 && /seen/.test(f)) { clock.t += ms || 0; f(); } return 1; }, clearTimeout() {}, setInterval: () => 1, clearInterval() {}, console, isFinite, Math, JSON, Promise };
  vm.runInNewContext(js("x8.js"), ctx); vm.runInNewContext(js("outbox.js"), ctx);   // lane offline (1 Jan 2027): the queue is js/outbox.js; x8.js gives it what an older version kept
  win.X8.bind({ live: true, send: (i) => { sent.push(i.id); return Promise.resolve({ kind: "ok" }); }, gone: (i) => gone.push(i.id) });
  return { X8: win.X8, clock, sent, gone, said, late, store };
}
const item = (id, at, o) => Object.assign({ id, at, lat: 60.15, lng: 15.18, precise: true, sent: 0, tries: 0, next: 0 }, o);

test("R-70: a beer tapped 04:40 with no net is not sent after 05:00; the person is told", async () => {
  const b = x8([item("a", T("2026-12-19T04:40:00+01:00"))], T("2026-12-19T05:30:00+01:00"));
  assert.equal(b.X8.count(), 0); await b.X8.flush("online");
  assert.deepEqual(b.sent, []); assert.deepEqual(b.gone, ["a"]); assert.equal(b.store["olnu.x8.outbox"], undefined);
});
test("R-70: before 05:00 the same beer is sent, and one tapped 05:05 also", async () => {
  const b = x8([item("a", T("2026-12-19T04:40:00+01:00"))], T("2026-12-19T04:58:00+01:00"));
  await b.X8.flush("online"); assert.deepEqual([b.late, b.sent], [[1], []], "older than 10 minutes: the late call"); assert.deepEqual(b.gone, []);
  const c = x8([item("b", T("2026-12-19T05:05:00+01:00"))], T("2026-12-19T05:30:00+01:00"));
  await c.X8.flush("online"); assert.deepEqual([c.late, c.gone], [[1], []]);
});
test("R-70: a beer that went out before 05:00 with no answer: no wrong 'did not count' line", () => {
  const b = x8([item("a", T("2026-12-19T04:58:00+01:00"), { sent: T("2026-12-19T04:58:00+01:00"), tries: 1 })], T("2026-12-19T05:01:00+01:00"));
  assert.equal(b.X8.count(), 0); assert.deepEqual(b.gone, []);
});

test("R-63: heat every 5th poll, old clouds once an hour, faces every 10 minutes (a person the list does not know: 1 minute)", () => {
  const core = js("app-core.js"), poll = +/POLL_MS = (\d+)/.exec(core)[1], heat = +/HEAT_MS = (\d+)/.exec(core)[1];
  assert.equal(heat / poll, 5);
  assert.match(js("social.js"), /ghostAt < 60 \* 60000/);
  const src = js("avatar.js"), cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
  const clock = { t: 1e6 };
  const f = vm.runInNewContext("(function () { " + /var TTL = [^;]*;/.exec(src)[0] + cut("  function index(list) {", "  function forGroup(gid) {") + " return { index, freshIdx, missed }; })()", { Date: { now: () => clock.t } });
  const d = f.index([{ k: "k1", name: "Ida", a: {} }, { k: "k2", name: "Olle" }]);
  f.missed(d, "kk2"); f.missed(d, "nIda"); clock.t += 9 * 60e3; assert.equal(f.freshIdx(d), true, "a person with no character is known");
  f.missed(d, "kk9"); assert.equal(f.freshIdx(d), false, "a new member: ask again");
});
