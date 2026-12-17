// a2deliv (I-164 wave A): the service worker push path for game invites, in a fake worker (node:vm). No browser, no real push.
// T15-03: an invite that reaches a visible, focused app shows NO OS notice (the app gets "olnu-push"); Apple WebKit still shows it
//         (Safari revokes push for a silent push). Other pushes always show.
// T15-12: an invite never raises the app badge.
// T15-05: "pushsubscriptionchange" subscribes again with the old key and parks ./__pushsub for push.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const SRC = fs.readFileSync(new URL("../../docs/sw.js", import.meta.url), "utf8");

function worker(o = {}) {
  const listeners = {}, shown = [], posted = [], stored = {}, subs = [];
  const client = { url: "https://x.test/docs/", visibilityState: o.visible ? "visible" : "hidden", focused: !!o.focused,
    postMessage: (m) => posted.push(m), focus: () => Promise.resolve(client) };
  const cache = {
    match: (k) => Promise.resolve(stored[k] != null ? { text: () => Promise.resolve(stored[k]), json: () => Promise.resolve(JSON.parse(stored[k])) } : undefined),
    put: (k, r) => r.text().then((t) => { stored[k] = t; }),
    delete: (k) => { delete stored[k]; return Promise.resolve(true); }
  };
  const self = {
    addEventListener: (n, f) => { listeners[n] = f; },
    navigator: { userAgent: o.ua || "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
      setAppBadge: (n) => { stored.badgeSet = n; return Promise.resolve(); } },
    registration: { scope: "https://x.test/docs/",
      showNotification: (t, opts) => { shown.push({ t, opts }); return Promise.resolve(); },
      getNotifications: () => Promise.resolve([]),
      pushManager: { subscribe: (x) => { subs.push(x); return Promise.resolve({ endpoint: "https://push.test/new" }); } } },
    clients: { matchAll: () => Promise.resolve(o.noClient ? [] : [client]), claim: () => Promise.resolve(), openWindow: () => Promise.resolve() },
    location: { href: "https://x.test/docs/sw.js" }, skipWaiting: () => Promise.resolve()
  };
  const ctx = { self, caches: { open: () => Promise.resolve(cache), match: () => Promise.resolve(undefined), keys: () => Promise.resolve([]), delete: () => Promise.resolve(true) },
    Response: class { constructor(b) { this.b = String(b); } text() { return Promise.resolve(this.b); } json() { return Promise.resolve(JSON.parse(this.b)); } clone() { return this; } },
    fetch: () => Promise.reject(new Error("offline")), Request: class { constructor(u) { this.url = u; } }, URL, Promise, JSON, Date, Math, String, Array, Object,
    MessageChannel: class { constructor() { this.port1 = {}; this.port2 = {}; } }, setTimeout, clearTimeout, console };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  async function fire(name, ev) {
    const waits = [];
    ev.waitUntil = (p) => waits.push(p);
    listeners[name](ev);
    await Promise.all(waits.map((p) => Promise.resolve(p).catch(() => {})));
    await new Promise((r) => setTimeout(r, 5));
  }
  return { fire, shown, posted, stored, subs, listeners };
}
const invite = { title: "Anton öppnade Skämskort", body: "Gå med i Gänget.", url: "/?mgame=g&room=r", tag: "olnu-spel-00000000-0000-4000-8000-000000000001", renotify: true };
const push = (d) => ({ data: { json: () => d, text: () => JSON.stringify(d) } });

test("T15-03: a game invite to a visible, focused app = no OS notice, the app gets olnu-push", async () => {
  const w = worker({ visible: true, focused: true });
  await w.fire("push", push(invite));
  assert.equal(w.shown.length, 0, "no OS notice while the user looks at the app");
  assert.ok(w.posted.some((m) => m.type === "olnu-push" && m.tag === invite.tag), "the window is told at once");
});
test("T15-03: app hidden (or no window) = the OS notice shows as before", async () => {
  const w = worker({ visible: false, focused: false });
  await w.fire("push", push(invite));
  assert.equal(w.shown.length, 1);
  assert.equal(w.shown[0].opts.tag, invite.tag);
  const w2 = worker({ noClient: true });
  await w2.fire("push", push(invite));
  assert.equal(w2.shown.length, 1);
});
test("T15-03: iPhone / Safari (Apple WebKit) always shows the notice (Safari revokes silent push)", async () => {
  const w = worker({ visible: true, focused: true, ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Mobile/15E148 Safari/604.1" });
  await w.fire("push", push(invite));
  assert.equal(w.shown.length, 1);
});
test("T15-03: other pushes (chat) still show while the app is visible", async () => {
  const w = worker({ visible: true, focused: true });
  await w.fire("push", push({ title: "Lisa", body: "hej", url: "/?chat=1", tag: "olnu-chat-1" }));
  assert.equal(w.shown.length, 1);
});
test("T15-12: a game invite never raises the app badge; a chat push does", async () => {
  const w = worker({ visible: false });
  await w.fire("push", push(invite));
  assert.equal(w.stored["./__badge"], undefined, "no badge count for an invite");
  await w.fire("push", push({ title: "Lisa", body: "hej", url: "/?chat=1", tag: "olnu-chat-1" }));
  assert.equal(w.stored["./__badge"], "1");
});
test("T15-05: pushsubscriptionchange subscribes again with the old key and parks ./__pushsub", async () => {
  const w = worker({ visible: true, focused: true });
  assert.equal(typeof w.listeners.pushsubscriptionchange, "function", "handler exists");
  await w.fire("pushsubscriptionchange", { oldSubscription: { options: { applicationServerKey: "KEY" } } });
  assert.equal(w.subs.length, 1);
  assert.equal(w.subs[0].applicationServerKey, "KEY");
  assert.equal(w.subs[0].userVisibleOnly, true);
  assert.equal(JSON.parse(w.stored["./__pushsub"]).ok, true);
  assert.ok(w.posted.some((m) => m.type === "olnu-pushsub"));
});
test("T15-05: push.js saves at once when the flag is parked (skips the 12 h throttle)", () => {
  const js = fs.readFileSync(new URL("../../docs/js/push.js", import.meta.url), "utf8");
  assert.match(js, /cc\.match\("\.\/__pushsub"\)/);
  assert.match(js, /if \(!changed && uid && last && last\.s === stamp/);
  assert.match(js, /e\.data\.type === "olnu-pushsub"/);
  assert.match(js, /\["spel", L2\("Spelinbjudningar", "Game invites"\)/, "Notiskoll row for kind spel");
});
