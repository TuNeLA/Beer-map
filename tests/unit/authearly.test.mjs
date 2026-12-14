// iosperf (13 Dec 2026, logs2 item 5): js/authearly.js makes the Supabase client early ONLY on a plain start, with the SAME
// options as app-account.js makeClient. The account-move flows (flyttkod, moved account, handover) keep the old order.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadScript, DOCS } from "./load.mjs";

const SESSION = JSON.stringify({ access_token: "a", refresh_token: "r", expires_at: 9e9, user: { id: "u" } });
function run(o = {}) {
  const made = [];
  const store = Object.assign({ "olnu.auth": SESSION }, o.ls || {});
  const extra = {
    OLNU_CONFIG: o.cfg === undefined ? { SUPABASE_URL: "https://x.supabase.co", SUPABASE_ANON_KEY: "k" } : o.cfg,
    supabase: { createClient: (u, k, opts) => { const c = { u, k, opts, auth: { onAuthStateChange: (f) => { c.cb = f; } } }; made.push(c); return c; } },
    HANDOVER: { pending: () => o.handover || null },
  };
  const w = loadScript("js/authearly.js", Object.assign(extra, {
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem() {}, removeItem() {} },
    location: Object.assign({ href: "http://x/", search: "", pathname: "/", hash: "" }, o.loc || {}),
    document: { cookie: o.cookie || "", addEventListener() {}, visibilityState: "visible", documentElement: { lang: "sv" } },
  }));
  return { A: w.AUTHEARLY, made, w };
}

test("authearly: a plain start with a saved session makes the client once", () => {
  const { A, made } = run();
  assert.equal(A.why(), "");
  assert.equal(made.length, 1);
  assert.equal(A.take(), made[0]);
  assert.equal(A.take(), null, "taken once");
  assert.equal(made[0].cb, undefined, "no onAuthStateChange in authearly (each one = one more step under the auth lock)");
});

test("authearly: no client early in the account-move flows or without a session", () => {
  const cases = {
    no_session: { ls: { "olnu.auth": null } },
    no_refresh: { ls: { "olnu.auth": JSON.stringify({ access_token: "a" }) } },
    flyttPending: { ls: { "olnu.flyttPending": "{}" } },
    moved: { ls: { "olnu.moved": "1" } },
    urlFlytt: { loc: { search: "?flytt=abc" } },
    hashFlytt: { loc: { hash: "#flytt=abc" } },
    hashPn: { loc: { hash: "#pn=" + "a".repeat(43) } },
    handover: { handover: { secret: "s", from: "cookie" } },
    cookie: { cookie: "x=1; pn_ho=" + "b".repeat(43) },
    noCfg: { cfg: {} },
  };
  for (const [k, o] of Object.entries(cases)) {
    const { A, made } = run(o);
    assert.equal(made.length, 0, k);
    assert.notEqual(A.why(), "", k);
    assert.equal(A.take(), null, k);
  }
});

test("authearly: the same createClient options as app-account.js makeClient (its fallback literal = these minus the lock)", () => {
  const { made } = run();
  assert.equal(typeof made[0].opts.auth.lock, "function", "the in-tab lock");
  assert.equal(typeof made[0].opts.global.fetch, "function", "fetch of the moment (late wrappers, e.g. the /test/ panel)");
  const src = fs.readFileSync(path.join(DOCS, "js/app-account.js"), "utf8");
  const m = src.match(/function makeClient\(\) \{[\s\S]*?createClient\(CFG\.SUPABASE_URL, CFG\.SUPABASE_ANON_KEY, [^{]*\{\s*auth: \{([^}]*)\}/);
  assert.ok(m, "makeClient options found");
  const opts = {};
  m[1].split(",").forEach((p) => { const [k, v] = p.split(":").map((x) => x.trim()); opts[k] = v === "AUTH_KEY" ? "olnu.auth" : JSON.parse(v); });
  assert.match(src, /var AUTH_KEY = "olnu\.auth";/);
  assert.deepEqual(JSON.parse(JSON.stringify(made[0].opts.auth)), opts);   // JSON drops the lock function
  assert.match(src, /window\.AUTHEARLY && window\.AUTHEARLY\.opts \? window\.AUTHEARLY\.opts\(\)/, "makeClient uses AUTHEARLY.opts()");
});

test("authearly: the client's fetch is window.fetch at call time (a wrapper set after the client is made is used)", async () => {
  const { made, w } = run();
  const seen = [];
  w.fetch = (u, init) => { seen.push([u, init && init.method]); return Promise.resolve("ok"); };   // e.g. the /test/ panel, loaded later
  assert.equal(await made[0].opts.global.fetch("https://x.supabase.co/rest/v1/rpc/poll_v2", { method: "POST" }), "ok");
  assert.deepEqual(seen, [["https://x.supabase.co/rest/v1/rpc/poll_v2", "POST"]]);
});

test("authearly lock: one step at a time in call order, an error does not block the next, 'only if free' (0) rejects when busy", async () => {
  const { A } = run();
  const L = A.lock, log = [];
  const step = (n, ms, fail) => L("lock:olnu.auth", -1, () => new Promise((ok, no) => { log.push("in" + n); setTimeout(() => { log.push("out" + n); fail ? no(new Error("x" + n)) : ok(n); }, ms); }));
  const p1 = step(1, 30), p2 = step(2, 5, true), p3 = step(3, 1);
  let busy = null; try { await L("lock:olnu.auth", 0, async () => "never"); } catch (e) { busy = e; }
  assert.equal(await p1, 1); await assert.rejects(p2, /x2/); assert.equal(await p3, 3);
  assert.deepEqual(log, ["in1", "out1", "in2", "out2", "in3", "out3"]);
  assert.ok(busy && busy.isAcquireTimeout, "busy + acquireTimeout 0 → isAcquireTimeout");
  assert.equal(await L("lock:olnu.auth", 0, async () => "free"), "free", "free again after the chain");
  // nested calls do not come here: auth-js queues them itself while it holds the lock (pendingInLock)
});

test("authearly: loaded right after safety.js (its POST gate wraps createClient) and before app-account.js", () => {
  const html = fs.readFileSync(path.join(DOCS, "index.html"), "utf8");
  const i = (f) => html.indexOf('src="./js/' + f + '"');
  assert.ok(i("safety.js") > 0 && i("authearly.js") > i("safety.js"), "after safety.js");
  assert.ok(i("authearly.js") < i("app-account.js"), "before app-account.js");
  assert.ok(html.indexOf("supabase-js@") < i("authearly.js"), "after supabase-js");
  assert.ok(i("handover.js") < i("authearly.js"), "after handover.js");
});
