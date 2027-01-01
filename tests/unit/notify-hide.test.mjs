// 1 Jan 2027: press ÖL!, lock the phone = the friends were never told (the 2-minute timer stops with the page). Real app code.
import test from "node:test";
import assert from "node:assert/strict";
import { loadFunctions } from "./load.mjs";

function rig(o = {}) {
  const store = { "olnu.notifyAt": o.none ? null : String(Date.now() + (o.in == null ? 110e3 : o.in)) }, sent = [], sdk = [];
  const scope = { NOTIFY_KEY: "olnu.notifyAt", notifyTimer: null, undoing: !!o.undoing, PUSH_ON: o.push !== false, clearTimeout() {}, Date, JSON,
    U: { ls: { get: (k, d) => store[k] ?? d, del: (k) => { delete store[k]; } } }, document: { visibilityState: o.vis || "hidden" }, notifyGroup() { sdk.push(1); },
    window: { OLNU_CONFIG: { SUPABASE_URL: "https://x.test", SUPABASE_ANON_KEY: "anon" } }, localStorage: { getItem: () => (o.noAuth ? null : JSON.stringify({ access_token: "tok" })) },
    fetch: (u, q) => { sent.push([u, q]); return Promise.resolve({ ok: true }); } };
  return { hide: loadFunctions(["notifyOnHide"], scope).notifyOnHide, sent, sdk, store };
}
test("the phone is locked 10 s after ÖL!: one push, and it survives the page", () => {
  const r = rig(); r.hide(); r.hide(); assert.equal(r.sent.length, 1);
  const [u, q] = r.sent[0]; assert.equal(u, "https://x.test/functions/v1/notify-group"); assert.equal(q.keepalive, true); assert.equal(q.headers.Authorization, "Bearer tok"); assert.equal(r.store["olnu.notifyAt"], undefined, "no second push when he comes back");
});
test("nothing to tell: no drink, undone, still on the screen, an undo that runs, push switched off, an old drink", () => {
  for (const o of [{ none: 1 }, { vis: "visible" }, { undoing: 1 }, { push: false }, { in: -5 * 60e3 }]) { const r = rig(o); r.hide(); assert.equal(r.sent.length + r.sdk.length, 0, JSON.stringify(o)); }
});
test("no saved session to read: the normal way", () => { const r = rig({ noAuth: 1 }); r.hide(); assert.equal(r.sdk.length, 1); });
