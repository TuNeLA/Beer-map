// lane offline (1 Jan 2027): the ONE queue for drinks (docs/js/outbox.js + x8.js). Proven fault: 4 drinks from a cellar with no signal:
// 1 arrived, 3 were gone with no word. Node only: the REAL files, a clock that the test moves, and a small server with our real rules
// (post_beer_v2 / post_other_v2: one per 10 minutes; add_late_drinks 0567: max 5 + 5 in a call, 10 a night, same key = one add).
// The same test on the old code:  PN_DOCS=/path/to/old/docs node --test tests/unit/offline-outbox.test.mjs   (the first tests are red there)
import test from "node:test"; import assert from "node:assert/strict"; import vm from "node:vm"; import fs from "node:fs"; import path from "node:path";
import { fileURLToPath } from "node:url"; import { makeWin } from "./minidom.mjs";
process.env.TZ = "Europe/Stockholm";   // the texts show the clock of the phone; GitHub runs in UTC
const DOCS = process.env.PN_DOCS || fileURLToPath(new URL("../../docs", import.meta.url)), MIN = 60e3;
const src = (f) => { const p = path.join(DOCS, f); return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : ""; };
const T0 = Date.parse("2027-01-08T22:30:00Z");   // 23:30 in Ludvika

function server() {
  const s = { beers: 0, others: 0, beerAt: 0, otherAt: 0, pin: null, log: [], calls: [], keys: new Map(), net: "up", t: () => 0, gone: [] };
  const die = () => { throw new Error("Failed to fetch"); };
  const row = (kind, at, late) => s.log.push({ at: new Date(at).toISOString(), kind, late: !!late });
  const ok = (data) => ({ data, error: null, status: 200 }), err = (message, code, status) => ({ data: null, error: { message, code }, status });
  s.beer = (a) => {
    if (s.beerAt && s.t() - s.beerAt < 10 * MIN) return { accepted: false, wait_seconds: Math.ceil((s.beerAt + 10 * MIN - s.t()) / 1000) };
    s.beers++; s.beerAt = s.t(); s.pin = { lat: a.p_lat, hidden: !!a.p_hidden }; row("beer", s.t()); return { accepted: true, beer_count: s.beers, drinks: s.beers + s.others };
  };
  const fn = {
    post_other_v2: (a) => {
      if (s.otherAt && s.t() - s.otherAt < 10 * MIN) return ok({ accepted: false, wait_seconds: Math.ceil((s.otherAt + 10 * MIN - s.t()) / 1000) });
      s.others++; s.otherAt = s.t(); s.pin = { lat: a.p_lat }; row(a.p_kind, s.t()); return ok({ accepted: true, other_count: s.others, beer_count: s.beers, drinks: s.beers + s.others });
    },
    add_late_drinks: (a) => {
      const o = Object.values(a.p_others).reduce((x, y) => x + y, 0), n = a.p_beers + o;
      assert.ok(n >= 1 && a.p_beers <= 5 && o <= 5, "the real server refuses this set: " + JSON.stringify(a)); assert.match(a.p_key, /^[0-9a-f]{8}-[0-9a-f]{4}-4/);
      assert.ok(isFinite(a.p_lat) && isFinite(a.p_lng) && a.p_lat != null, "no_place");
      const was = s.keys.has(a.p_key), used = [...s.keys.values()].reduce((x, y) => x + y, 0);
      if (!was) { if (used + n > 10) return ok({ ok: false, reason: "limit", left: 10 - used });
        s.keys.set(a.p_key, n); s.beers += a.p_beers; s.others += o; for (let i = 0; i < a.p_beers; i++) row("beer", s.t(), 1); Object.entries(a.p_others).forEach(([k, c]) => { for (let i = 0; i < c; i++) row(k, s.t(), 1); }); }
      return ok({ ok: true, again: was, added: n, beer_count: s.beers, other_count: s.others, drinks: s.beers + s.others, before: s.beers + s.others - n, undo_until: new Date(s.t() + 2 * MIN).toISOString() });
    },
    my_night_log: () => ok({ items: s.log.map((x) => ({ ...x })), stats: { first_at: s.log[0] && s.log[0].at, last_at: s.log.length && s.log[s.log.length - 1].at, hours: [{ h: "23", n: s.log.length }] } }),
  };
  // net: "up" | "down" (nothing goes out) | "lost" (the server does it, the answer never comes) | { slow: ms }
  s.rpc = async (name, a) => {
    s.calls.push(name); if (s.net === "down") return err("TypeError: Failed to fetch", "", 0);
    if (s.gone.includes(name)) return err("Could not find the function public." + name, "PGRST202", 404);
    if (s.fail) return s.fail(name) || fn[name](a || {});
    const r = fn[name] ? fn[name](a || {}) : ok({}); if (s.net === "lost") return err("timeout"); return r;
  };
  s.post = async (it) => { s.calls.push("post_beer_v2"); if (s.net === "down") die(); const d = s.beer({ p_lat: it.lat, p_hidden: it.ghost }); if (s.net === "lost") return { kind: "net" }; return d.accepted ? { kind: "ok" } : { kind: "cooldown", wait: d.wait_seconds }; };
  s.n = (name) => s.calls.filter((c) => c === name).length;
  return s;
}
function phone(s, opt = {}) {
  let t = opt.at || T0, q = [], id = 0;
  class FD extends Date { constructor(...a) { a.length ? super(...a) : super(t); } static now() { return t; } }
  const w = makeWin({ Date: FD, Intl, crypto: globalThis.crypto, setTimeout: (f, ms) => { q.push({ id: ++id, at: t + (ms || 0), f }); return id; }, clearTimeout: (i) => { q = q.filter((x) => x.id !== i); }, setInterval: () => 0, clearInterval() {} });
  Object.assign(w._store, opt.store || {}); w.navigator.onLine = opt.online !== false; s.t = () => t;
  const ctx = vm.createContext(w); vm.runInContext(src("js/util.js"), ctx);
  w.toasts = []; w.PN = { s: { authed: true, meState: null }, mod() {}, rpc: s.rpc, parseData: (d) => d, toast: (m) => w.toasts.push(m), saveNight() {}, tickCooldown() {}, updateCounts() {}, refresh() {}, drinkFx: (...a) => { w.card = a; }, myNight: () => null, errMsg: (e, x) => x };
  w.micro = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };
  w.tick = async (ms) => { const end = t + ms; await w.micro(); for (;;) { const n = q.filter((x) => x.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0]; if (!n) break; q = q.filter((x) => x !== n); t = Math.max(t, n.at); n.f(); await w.micro(); } t = end; await w.micro(); };
  const ce = w.document.createElement; w.document.createElement = (k) => { const n = ce(k); if (k === "p") { const sp = ce("span"), i = ce("i"), qs = n.querySelector.bind(n); n.querySelector = (x) => (x === "span" ? sp : qs(x)); Object.defineProperty(n, "firstChild", { value: i }); w.line = () => (n.hidden ? "" : sp.textContent); } return n; };   // the small DOM does not read innerHTML
  w.line = () => ""; w.now = () => t;
  vm.runInContext(src("js/x8.js"), ctx); if (src("js/outbox.js")) vm.runInContext(src("js/outbox.js"), ctx);
  w.poll = () => w.X8.pollOk({ me: { beer_count: s.beers, other_count: s.others, beer_at: s.beerAt ? new Date(s.beerAt).toISOString() : null }, server_time: new Date(t).toISOString() });
  w.use = async (min) => { for (let m = 0; m < min * 2; m++) { if (s.net !== "down") w.poll(); else w.X8.pollFail(); await w.tick(30e3); } };
  w.X8.bind({ live: true, send: s.post });
  return w;
}
const spot = { lat: 60.1111, lng: 15.1, precise: true };
const cellar = async (s, w, taps) => { for (const k of taps) { w.X8.add(spot, false, w.now(), 0, k); await w.use(15); } };   // one tap each 15 minutes, no net
const off = (s, w) => { s.net = "down"; w.navigator.onLine = false; }, on = (s, w) => { s.net = "up"; w.navigator.onLine = true; w._fire("online"); };

test("THE FAULT: four beers from a cellar with no signal, then 2 minutes of network: all four count", async () => {
  const s = server(), w = phone(s); off(s, w); await cellar(s, w, ["", "", "", ""]); on(s, w); await w.use(2);
  assert.equal(s.beers, 4); assert.equal(w.X8.count(), 0); assert.equal(s.n("add_late_drinks"), 1, "in one call");
});
test("two beers, a wine and a shot: the same queue, the right kinds", async () => {
  const s = server(), w = phone(s); off(s, w); await cellar(s, w, ["", "vin", "", "shot"]); on(s, w); await w.use(2);
  assert.deepEqual([s.beers, s.others], [2, 2]); assert.deepEqual(s.log.map((x) => x.kind).sort(), ["beer", "beer", "shot", "vin"]);
});
test("the line says what waits, then that it arrived, then it goes away", async () => {
  const s = server(), w = phone(s); await w.use(1); assert.equal(w.line(), "");
  off(s, w); w._fire("offline"); await cellar(s, w, ["", ""]); assert.match(w.line(), /^2 drycker väntar på nät · data från 23:3\d$/);
  on(s, w); await w.tick(2500); assert.equal(w.line(), "2 drycker kom fram"); await w.use(1); assert.equal(w.line(), "");
});
const has = !!src("js/outbox.js"), T = (name, f) => test(name, { skip: has ? false : "the old code has no such queue" }, f);
T("a fresh beer goes the normal way, with its place; an old one never moves the pin", async () => {
  const s = server(), w = phone(s); off(s, w); w.X8.add(spot, false, w.now(), 0); await w.use(3); on(s, w); await w.use(1);
  assert.deepEqual([s.beers, s.n("post_beer_v2"), s.n("add_late_drinks"), s.pin.lat], [1, 1, 0, 60.1111]);
  const s2 = server(), w2 = phone(s2); off(s2, w2); w2.X8.add(spot, false, w2.now(), 0); await w2.use(12); on(s2, w2); await w2.use(1);
  assert.deepEqual([s2.beers, s2.n("post_beer_v2"), s2.pin], [1, 0, null]);
});
T("old and fresh together: the old ones first in one call, then the fresh beer with its pin", async () => {
  const s = server(), w = phone(s); off(s, w); await cellar(s, w, ["", "vin"]); w.X8.add(spot, false, w.now(), 0); await w.use(2); on(s, w); await w.tick(4000);
  assert.deepEqual([s.beers, s.others, w.X8.count()], [2, 1, 0]); assert.deepEqual(s.calls.filter((c) => /late|post/.test(c)).slice(-2), ["add_late_drinks", "post_beer_v2"]);
  assert.equal(w.line(), "3 drycker kom fram"); assert.ok(s.pin);
});
T("a cellar has no GPS: the beer is kept with no place and still counts; a place that comes later gives it a pin", async () => {
  const s = server(), w = phone(s); off(s, w); const r = w.OUTBOX.add({ noPlace: true, at: w.now() }); assert.ok(r.ok); await w.use(1); on(s, w); await w.use(1);
  assert.deepEqual([s.beers, s.pin], [1, null]);
  const s2 = server(), w2 = phone(s2); off(s2, w2); w2.OUTBOX.place(w2.OUTBOX.add({ noPlace: true, at: w2.now() }).id, spot); await w2.use(1); on(s2, w2); await w2.use(1);
  assert.deepEqual([s2.beers, s2.pin && s2.pin.lat], [1, 60.1111]);
});
T("the answer got lost but the beer arrived: never twice (fresh, and also after 10 minutes)", async () => {
  for (const wait of [1, 14]) {
    const s = server(), w = phone(s); await w.use(1); const id = w.OUTBOX.begin({ ...spot, at: w.now() }); s.net = "lost"; await s.post({ lat: 60.1 }); await w.tick(15e3); w.OUTBOX.keep(id);
    off(s, w); await w.use(wait); on(s, w); await w.use(3);
    assert.deepEqual([s.beers, w.X8.count()], [1, 0], wait + " min later"); assert.equal(s.n("add_late_drinks"), 0);
  }
});
T("the answer got lost and the beer did NOT arrive, a later beer did: the lost one is found in the night log and counted", async () => {
  const s = server(), w = phone(s); await w.use(1); const id = w.OUTBOX.begin({ ...spot, at: w.now() }); await w.tick(15e3); w.OUTBOX.keep(id); off(s, w); await w.use(14);
  on(s, w); s.beer({ p_lat: 60.1 });   // the person taps again before the queue could go out
  await w.use(3); assert.equal(s.beers, 2); assert.equal(w.X8.count(), 0); assert.ok(s.n("my_night_log") >= 1);
});
T("a wine whose answer got lost: looked up by kind and time, never twice, never lost", async () => {
  for (const arrived of [true, false]) {
    const s = server(), w = phone(s); await w.use(1); const id = w.OUTBOX.begin({ ...spot, kind: "vin", at: w.now() }); if (arrived) await s.rpc("post_other_v2", { p_kind: "vin", p_lat: 60.1 });
    await w.tick(15e3); w.OUTBOX.keep(id); off(s, w); await w.use(14); on(s, w); await w.use(3);
    assert.deepEqual([s.others, w.X8.count()], [1, 0], "arrived " + arrived);
  }
});
T("the phone dies in the second of the tap: the next start finds the beer on paper and counts it once", async () => {
  for (const arrived of [true, false]) {
    const s = server(), w = phone(s); await w.use(1); w.OUTBOX.begin({ ...spot, at: w.now() }); if (arrived) await s.post({ lat: 60.1 }); assert.equal(w.X8.count(), 0, "on its way is not waiting");
    const w2 = phone(s, { at: w.now() + 25 * MIN, store: w._store }); await w2.use(3); assert.deepEqual([s.beers, w2.X8.count()], [1, 0], "arrived " + arrived);
  }
});
T("the app dies in the middle of the late call: the next start sends the same key", async () => {
  const s = server(), w = phone(s); off(s, w); await cellar(s, w, ["", ""]); s.net = "lost"; w.navigator.onLine = true; w._fire("online"); await w.tick(1600);
  assert.equal(s.beers, 2); const w2 = phone(s, { at: w.now() + 2 * MIN, store: JSON.parse(JSON.stringify(w._store)) }); s.net = "up"; await w2.use(2);
  assert.deepEqual([s.beers, s.keys.size, w2.X8.count()], [2, 1, 0]);
});
T("a server that answers after 20 seconds: the tap times out, the beer lands late, it counts once", async () => {
  const s = server(), w = phone(s), seen = []; await w.use(1); const cap = w.X8.cap; w.X8.cap = () => { seen.push(w.OUTBOX.done()); cap(); };
  const id = w.OUTBOX.begin({ ...spot, at: w.now() }); await w.tick(15e3); assert.match(w.OUTBOX.keep(id).text, /^Ölen är sparad/); await w.tick(5e3); s.beer({ p_lat: 60.1 }); await w.use(15);
  assert.deepEqual([s.beers, w.X8.count()], [1, 0]); assert.ok(seen.includes(1), "it said 'sparad', so it also says '1 dryck kom fram'");
});
T("the words at the tap: whose fault it is, and no promise that an iPhone cannot keep", async () => {
  const s = server(), w = phone(s); off(s, w); const add = (k) => w.X8.add(spot, false, w.now(), 0, k).text;
  assert.equal(add(""), "Ölen är sparad. Den skickas när du har nät."); assert.equal(add("vin"), "2 drycker är sparade. Öppna appen när du har nät.");
  w.X8.why = () => "down"; assert.equal(add(""), "3 drycker är sparade. Servern är nere, de skickas sen."); const w2 = phone(server()); w2.X8.why = () => "down"; assert.equal(w2.X8.add(spot, false, w2.now(), 0, "").text, "Ölen är sparad. Den räknas så fort servern är igång igen.");
});
T("after 05:00: nothing counts in the new night, it is told once; a tap that may have arrived is not told", async () => {
  const s = server(), w = phone(s); off(s, w); await cellar(s, w, ["", "vin"]);
  const w2 = phone(s, { at: Date.parse("2027-01-09T09:00:00Z"), store: w._store }); on(s, w2); await w2.use(2);
  assert.deepEqual([s.beers, s.others, w2.X8.count()], [0, 0, 0]); assert.deepEqual(w2.toasts, ["2 drycker från i natt räknades inte. Natten tog slut klockan 05."]);
  const s3 = server(), w3 = phone(s3); w3.OUTBOX.keep(w3.OUTBOX.begin({ ...spot, at: w3.now() })); const w4 = phone(s3, { at: Date.parse("2027-01-09T09:00:00Z"), store: w3._store }); await w4.use(1); assert.deepEqual(w4.toasts, []);
});
T("the last 10 seconds before 05:00: nothing goes out (it could land in the next night)", async () => {
  const s = server(), at = Date.parse("2027-01-09T03:59:40Z"), w = phone(s, { at: at - 20 * MIN }); off(s, w); w.X8.add(spot, false, w.now(), 0); await w.tick(20 * MIN + 11e3);
  on(s, w); await w.tick(8e3); assert.equal(s.n("add_late_drinks"), 0); await w.use(2); assert.equal(s.beers, 0); assert.equal(w.toasts.length, 1);
});
T("the 10-minute wait counts from the tap, also while the beer waits here; no wait after the normal way", async () => {
  const s = server(), w = phone(s), at = w.now(); off(s, w); w.X8.add(spot, false, at, 0); await w.use(4); assert.equal(w.OUTBOX.tapAt(""), at); assert.equal(w.OUTBOX.tapAt("vin"), 0);
  await w.use(7); assert.equal(w.OUTBOX.tapAt(""), 0); w.X8.add(spot, false, w.now(), 0); on(s, w); await w.use(1); assert.equal(s.beers, 2); assert.equal(w.OUTBOX.tapAt(""), 0, "the server has the wait now");
});
T("max 10: the 11th is refused with words; 10 go in two calls of at most 5 + 5", async () => {
  const s = server(), w = phone(s); off(s, w); for (let i = 0; i < 10; i++) assert.ok(w.X8.add(spot, false, w.now() - (110 - 11 * i) * MIN, 0, i % 5 ? "" : "shot").ok); const r = w.X8.add(spot, false, w.now(), 0);
  assert.ok(r.full && /10 drycker väntar redan/.test(r.text)); await w.use(1); on(s, w); await w.use(2); assert.deepEqual([s.beers, s.others, w.X8.count()], [8, 2, 0]); assert.equal(s.n("add_late_drinks"), 2);
});
T("the server takes 10 a night afterwards: what fits goes, the rest is told", async () => {
  const s = server(), w = phone(s); s.keys.set("sheet", 8); off(s, w); await cellar(s, w, ["", "", "", ""]); on(s, w); await w.use(2);
  assert.deepEqual([s.beers, w.X8.count()], [2, 0]); assert.deepEqual(w.toasts, ["2 drycker fick inte plats. Max 10 i efterhand per kväll."]);
});
T("Ångra on a beer that still waits: gone, and so is its wait. A tap that may have arrived has no Ångra", async () => {
  const s = server(), w = phone(s); off(s, w); const r = w.X8.add(spot, false, w.now(), 0); assert.equal(r.undo.label, "Ångra"); r.undo.fn(); assert.deepEqual([w.X8.count(), w.OUTBOX.tapAt("")], [0, 0]);
  assert.equal(w.OUTBOX.keep(w.OUTBOX.begin({ ...spot, at: w.now() })).undo, null);
});
T("a server without add_late_drinks: one by one, as before", async () => {
  const s = server(), w = phone(s); s.gone = ["add_late_drinks"]; off(s, w); await cellar(s, w, ["", ""]); on(s, w); await w.use(1); assert.equal(s.beers, 1); await w.use(11); assert.equal(s.beers, 2); assert.equal(w.X8.count(), 0);
});
T("the phone says offline and the server answers: it goes out", async () => { const s = server(), w = phone(s, { online: false }); w.X8.add(spot, false, w.now(), 0); await w.use(2); assert.equal(s.beers, 1); });
T("the answer to an old question is no proof: asked before the phone said offline, in after it = still offline; asked after it = the flag is wrong", async () => {
  const w = phone(server()), t0 = w.now(); await w.tick(1000); w.navigator.onLine = false; w._fire("offline"); await w.tick(200);
  w.X8.netSeen({ data: {}, error: null, status: 200 }, t0); w.X8.pollOk(null, t0); assert.equal(w.X8.off(), true, "a question from before"); await w.tick(1000); const t1 = w.now(); await w.tick(300);
  w.X8.netSeen({ data: {}, error: null, status: 200 }, t1); assert.equal(w.X8.off(), false, "a question from after: the server answers, so there is a network");
  w.navigator.onLine = true; assert.equal(w.X8.off(), false);
});
T("a driver: nothing goes out", async () => { const s = server(), w = phone(s); w.SKJUTS = { driving: () => true }; w.X8.add(spot, false, w.now() - 20 * MIN, 0); await w.use(3); assert.equal(s.calls.length, 0); assert.equal(w.X8.count(), 1); });
T("a weak network for 20 minutes, and a server fault for an hour: a few calls, not a storm", async () => {
  const s = server(), w = phone(s); off(s, w); w.navigator.onLine = true; w.X8.add(spot, false, w.now() - 20 * MIN, 0); await w.use(20); assert.ok(s.n("add_late_drinks") >= 3 && s.n("add_late_drinks") <= 9, String(s.n("add_late_drinks")));
  const s2 = server(), w2 = phone(s2); s2.fail = (n) => (n === "add_late_drinks" ? { data: null, error: { message: "canceling statement due to statement timeout", code: "57014" }, status: 500 } : null); w2.X8.add(spot, false, w2.now() - 20 * MIN, 0); await w2.use(60);
  assert.ok(s2.n("add_late_drinks") <= 17, String(s2.n("add_late_drinks"))); assert.equal(w2.X8.count(), 1); s2.fail = null; await w2.use(6); assert.equal(s2.beers, 1);
});
T("two tabs: one of them sends", async () => {
  const s = server(), w = phone(s); off(s, w); w.X8.add(spot, false, w.now() - 20 * MIN, 0); const q = JSON.parse(w._store["olnu.outbox"]); q[0].lease = { by: "other", until: w.now() + 20e3 }; w._store["olnu.outbox"] = JSON.stringify(q);
  on(s, w); await w.tick(5e3); assert.equal(s.calls.length, 0); await w.use(1); assert.equal(s.beers, 1);
});
T("a hidden drink (Spöke) never makes a pin: beer p_hidden, a wine goes with the late ones", async () => {
  const s = server(), w = phone(s); off(s, w); w.X8.add(spot, true, w.now(), 0); w.X8.add(spot, true, w.now(), 0, "vin"); await w.use(1); on(s, w); await w.use(1);
  assert.deepEqual([s.beers, s.others, s.pin.hidden, s.n("post_other_v2")], [1, 1, true, 0]);
});
T("what the version before kept goes into the new queue, once", async () => {
  const s = server(), it = (m) => ({ id: "x8-" + m, at: T0 - m * MIN, lat: 60.1, lng: 15.1, precise: true, sent: 0, tries: 0, next: 0 }), w = phone(s, { store: { "olnu.x8.outbox": JSON.stringify([it(100), it(40)]) } });
  await w.use(1); assert.equal(s.beers, 2); assert.equal(w._store["olnu.x8.outbox"], undefined);
});
T("Min kväll shows the time of each tap, in order", async () => {
  const s = server(), w = phone(s), t1 = w.now(); off(s, w); await cellar(s, w, ["", "vin"]); on(s, w); await w.use(1); s.beerAt = 0; s.beer({});
  const d = w.OUTBOX.times((await s.rpc("my_night_log")).data); assert.deepEqual(d.items.map((i) => i.kind + " " + Math.round((Date.parse(i.at) - t1) / MIN) + " " + i.late), ["beer 0 false", "vin 15 false", "beer 31 false"]);
  assert.equal(Date.parse(d.stats.first_at), t1); assert.deepEqual(JSON.parse(JSON.stringify(d.stats.hours)), [{ h: "23", n: 2 }, { h: "00", n: 1 }]);
});
T("storage is full: the queue lives in memory, the tap still counts", async () => {
  const s = server(), w = phone(s); w.localStorage.setItem = () => { throw new Error("QuotaExceededError"); }; off(s, w); assert.ok(w.X8.add(spot, false, w.now() - 20 * MIN, 0).ok); assert.equal(w.X8.count(), 1); on(s, w); await w.use(1); assert.equal(s.beers, 1);
});
