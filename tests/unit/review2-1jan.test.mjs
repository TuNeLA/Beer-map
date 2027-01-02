// Second review, 1 January 2027: faults where two parts meet, found with random nights on ONE phone that has all the real files. Each test was red on
// coord/next b95d805c. The steps and the scripts: pintsnow-ops plan/night-1jan/REVIEW-safety-2.md.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { phone, world, HOME, LA_PARMA } from "./home-rig.mjs";
import { life, server, BAR } from "./drink-way-rig.mjs";
import { DOCS, functionSource } from "./load.mjs";
const src = (f) => fs.readFileSync(path.join(DOCS, "js", f), "utf8"), FAR = { lat: 60.1562, lng: 15.1795, acc: 20 };
const texts = (p) => p.toasts.map((x) => x.t).join(" | ");

// Följ mig hem with the real js/hemfolj.js and a server that ends the walk. slow = ms on the way to walk_end
async function walking(o = {}) {
  const S = { live: true, end: null, lines: [] }; let p; const mine = () => ({ id: 5, live: S.live, group_id: "g1", end_reason: S.end, n: 2 });
  p = phone({ files: ["later", "alarm", "hemma", "where", "sos", "care", "hemfolj"], ci: null, geo: { watchPosition: () => 1, clearWatch() {}, getCurrentPosition() {} }, fix: FAR, count: 3, store: o.store || {},
    rpc: { walk_poll: () => ({ data: { mine: mine(), watching: [] } }), walk_end: (b) => new Promise((ok) => p.w.setTimeout(() => { if (S.live) { S.live = false; S.end = b.p_reason; if (b.p_reason === "home") S.lines.push("Lisa är hemma."); } p.w.setTimeout(() => ok(o.lost ? { error: { message: "timeout" } } : { data: mine() }), o.lost ? 15e3 : 0); }, o.slow || 0)) } });
  Object.assign(p.w.U, { esc: String, missing: () => false }); p.w.PN.airline = () => ({ addTo() { return this; } }); p.w.HEMFOLJ.init(p.A); p.w.HEMFOLJ.onAuthed(); await p.run(3000); assert.equal(p.w.HEMFOLJ._mine().live, true);
  return { p, S, live: () => !!(p.w.HEMFOLJ._mine() && p.w.HEMFOLJ._mine().live) };
}
test("Följ mig hem: 'Ångra' while my 'hemma' is on its way. The server has ended the walk: I am told, and the group hears that I am not home", async () => {
  for (const o of [{ slow: 4000 }, { lost: true }]) {
    const { p, S, live } = await walking(o); p.w.PN.home.arrived("walk", { sure: true }); await p.run(1000); p.btn(/Ångra/).click(); await p.run(90e3);
    assert.deepEqual([S.live, S.end], [false, "home"]); assert.deepEqual(S.lines, ["Lisa är hemma."]); assert.equal(live(), false);
    assert.match(texts(p), /Delningen är av, och dina vänner tror att du är hemma/); assert.equal(p.toasts.find((x) => /Delningen är av/.test(x.t)).action.label, "Följ mig hem"); assert.ok(p.lines().some((x) => /^Jag är inte hemma än/.test(x)), "the group: " + p.lines());
  }
});
test("Följ mig hem: 'Ångra' in time. The walk goes on, and no word about it", async () => {
  const { p, S, live } = await walking(); await p.online(false); p.w.PN.home.arrived("walk", { sure: true }); await p.run(1000); p.btn(/Ångra/).click(); await p.run(2000); await p.online(true); await p.run(120e3);
  assert.equal(S.live, true); assert.equal(live(), true); assert.doesNotMatch(texts(p), /Delningen är av/); assert.equal(p.lines().length, 0);
});
test("'Jag är hemma', then one more drink whose answer is lost: I am out again. Never 'hemma' a second time, and my pin stays", async () => {
  for (const lost of ["answer", "request"]) {
    const { p, s, w } = world({ fix: FAR, row: { n: 3, o: 0, at: Date.parse("2026-11-21T00:32:00Z") - 40 * 60e3, stopped: false }, ci: null });
    w.PNHOME.arrived("night", { sure: true }); await p.run(5000); assert.equal(w.PNHOME.state().home, true); await p.run(15 * 60e3);
    const id = w.OUTBOX.begin({ lat: FAR.lat, lng: FAR.lng, precise: true, at: p.now() }); if (lost === "answer") await p.A.rpc("post_beer_v2", { p_hidden: false });
    await p.run(15e3); w.OUTBOX.keep(id); for (let i = 0; i < 12; i++) { w.X8.pollOk({ me: { beer_at: new Date(s.row.at).toISOString() }, server_time: new Date(p.now()).toISOString() }); w.PNHOME.onPoll(); w.OUTBOX.flush("poll"); await p.run(10e3); }
    assert.equal(s.row.n, 4, "the drink counts"); assert.equal(w.PNHOME.state().home, false, lost); assert.equal(s.row.stopped, false, "my pin"); assert.equal(s.seq.filter((x) => x === "mark_home").length, 1);
  }
});
test("Spökläge came on while 'Ångra' waited: my pin and my bar never come back by themselves", async () => {
  const p = phone(); let ghost = false; p.w.EXTRAS = { ghostOn: () => ghost }; p.PN.home.door().click(); await p.settle(); await p.run(3000); await p.online(false); p.btn(/Ångra/).click(); await p.run(3000); ghost = true; await p.online(true); await p.run(60e3);
  assert.equal(p.rpcs("show_pin").length, 0); assert.equal(p.rpcs("check_in").length, 0); assert.ok(p.rpcs("unmark_home").length, "the rest goes out");
  const q = phone(); let g2 = false; q.w.EXTRAS = { ghostOn: () => g2 }; q.PN.home.door().click(); await q.settle(); await q.run(3000); g2 = true; q.PN.home.undo({ quiet: true }); await q.run(5000); assert.equal(q.rpcs("show_pin").length, 0, "'Ut igen' in Spökläge");
});
test("Spökläge with no network: my pin and my check-in leave the map as soon as the net is back, and until then the app does not say 'ingen ser dig' only", async () => {
  const p = phone({ online: false }), store = {}, K = p.PN.later;
  const c = vm.createContext({ KEY: "olnu.vis", srv: false, W: (n) => (n === "LATER" ? K : null), api: () => p.A, mode: () => (store["olnu.ghostMode"] === "1" ? "spoke" : "alla"), ls: (k, v) => { if (v === undefined) return store[k]; store[k] = v; }, paint() {}, refill() {}, I18N: { L: (a) => a }, window: {}, Promise });
  vm.runInContext(functionSource(src("pnvis.js"), "setMode"), c); c.setMode("spoke"); await p.run(2000); assert.match(texts(p), /Din pin syns tills du har nät igen/);
  await p.online(true); await p.run(5000); assert.equal(p.rpcs("stop_beer").length, 1); assert.equal(p.rpcs("check_out").length, 1);
  await p.online(false); c.setMode("alla"); c.setMode("spoke"); await p.run(1000); c.setMode("alla"); await p.online(true); await p.run(20e3); assert.equal(p.rpcs("stop_beer").length, 1, "off again before the net came: nothing goes out");
});
for (const [who, tap] of [["ÖL!", (w) => w.BEER()], ["Annat", (w) => w.DRINKS.take("vin")]]) test(who + " waits for the net, and then I choose 'Område': the pin is rough when it arrives", async () => {
  const s = server(), w = life(s, { gps: { fresh: true } }); w.poll(); w.net(false); tap(w); await w.tick(9000); w.PN.s.prec = "area"; await w.tick(60e3); w.net(true); await w.tick(3000); await w.use(2);
  assert.equal(s.log.length, 1); assert.equal(s.pin.lat, BAR.lat); assert.equal(s.pin.exact, false);
});
test("only wine tonight, no pin and no check-in: 'Jag är hemma' is there", async () => {
  const p = phone({ beer: null, ci: null, count: 0 }); assert.equal(p.PN.home.door(), null, "not out"); p.PN.s.meState = { beer_count: 0, other_count: 4 }; assert.match(p.PN.home.door().textContent, /^Jag är hemma/); p.PN.home.door().click(); await p.run(3000); assert.equal(p.rpcs("mark_home").length, 1);
});
test("a block that waits for the net goes before my 'hemma': the person whom I have blocked does not read that I am home", async () => {
  const p = phone({ online: false }); p.PN.later.put("block", { kind: "person", ref: "k-per", group: "g1", name: "Per" }); await p.run(1000); p.PN.home.door().click(); await p.run(4000); const n = p.calls.length; await p.online(true); await p.run(10e3);
  const seq = p.calls.slice(n).filter((c) => c.net).map((c) => c.rpc || "push:" + c.push); assert.ok(seq.indexOf("block_user") >= 0 && seq.indexOf("block_user") < seq.indexOf("push:home"), seq.join(" > "));
});
test("'Jag är hemma' with no net until after 05:00: one line says that the group never heard it", async () => {
  const p = phone({ online: false }); p.PN.home.door().click(); await p.run(3.6 * 3600e3); await p.online(true); for (let i = 0; i < 3; i++) { p.w.PNHOME.onPoll(); await p.run(60e3); } assert.equal(p.toasts.filter((x) => /Gruppen fick inte veta att du kom hem i natt/.test(x.t)).length, 1, texts(p));
});
test("SOS with no place, then 'Stäng': the phone looks on, and my friends get the place when it comes. It is still open (lane safe, 2 Jan 2027): its own card comes back, and after 'Jag är okej nu' a new one can start", async () => {
  let ok; const p = phone({ beer: null, ci: null, fix: null, geo: { getCurrentPosition: (f) => { ok = f; } } }); p.PN.sos.open(); await p.settle(); p.btn(/^Skicka SOS/).click(); await p.run(4000); assert.equal(p.pushes("sos")[0].body.lat, 0);
  p.btn(/^Stäng/).click(); await p.run(6000); assert.equal(p.card(), null); ok({ coords: { latitude: LA_PARMA.lat, longitude: LA_PARMA.lng, accuracy: 12 } }); await p.run(200e3);
  assert.ok(p.lines().some((x) => /Nu är jag här: .*60\.1511,15\.1876/.test(x)), p.lines().join("|")); assert.equal(p.pushes("sos").length, 2, "the alarm once more, with the place"); assert.equal(p.card(), null, "the card stays away"); p.PN.sos.open(); await p.settle(); assert.match(p.card().textContent, /^Skickat till 4 telefoner/);
  p.btn(/^Jag är okej nu/).click(); await p.settle(); p.PN.sos.open(); await p.settle(); assert.match(p.card().textContent, /Skicka SOS\?/);
});
test("a new drink after a 'hemma' that still waits in Följ mig hem: the walk ends, and nobody reads 'hemma'", async () => {
  const p = phone({ online: false, walk: { id: 5, live: true, group_id: "g1" }, fix: FAR }); p.PN.home.arrived("walk", { sure: true }); await p.run(3000); p.PN.home.drank(p.now()); assert.equal(p.PN.home.state().home, false); await p.online(true); await p.run(10e3);
  assert.deepEqual(p.rpcs("walk_end").map((c) => c.body.p_reason), ["stop"]); assert.equal(p.pushes("walk_home").length, 0);
});
test("log-out: what waits on this phone goes out first, and the sheet says it", async () => {
  const acc = src("account.js"), seq = []; const Q = (n) => ({ flush: () => { seq.push(n); return Promise.resolve(); }, words: () => ["Hemma", "Blockeringen"], count: () => 2 });
  const w = { LATER: Q("later"), OUTBOX: Q("outbox"), X8: { wipe: () => { seq.push("wipe"); return Promise.resolve(); } } };
  const c = vm.createContext({ window: w, client: () => ({ auth: { signOut: () => { seq.push("signOut"); return Promise.resolve({}); } } }), A: {}, I: { L: (a) => a }, call: (f) => f(), lsSet() {}, document: { dispatchEvent() {} }, CustomEvent: class {}, location: { pathname: "/", replace: () => seq.push("reload") }, Promise, setTimeout, AUTH_KEY: "a", PEND_KEY: "b", GROUP_KEY: "c", NUDGE_KEY: "d" });
  vm.runInContext(functionSource(acc, "doLogout") + functionSource(acc, "waiting"), c); assert.equal(c.waiting(), "2 drycker, Hemma, Blockeringen"); c.doLogout(); for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); assert.deepEqual(seq, ["later", "outbox", "signOut", "wipe", "reload"]);
});
test("'Område', and the app remembers the bar that I picked before: no question, so the pin is rough. 'Exakt': exact", async () => {
  const at = (prec) => { const bar = { id: 1, name: "Pitchers", lat: BAR.lat, lng: BAR.lng }, c = vm.createContext({ window: { BARS: { nearby: () => [{ bar, d: 12 }] } }, WHERE_R: 400, WHERE_PLACE_R: 250, WHERE_ASK_M: 150, WHERE_STAY: 150, WHERE_KEY: "olnu.where", Date, Math, Promise, PN: { s: { prec } }, U: { haversine: () => 10, ls: { getJSON: () => ({ until: Date.now() + 1e6, atLat: 60.15, atLng: 15.18, bar }) } }, myNight: () => ({ count: 3 }) }); vm.runInContext(functionSource(src("app-checkin.js"), "askWhereList"), c); return c.askWhereList(60.15, 15.18, { lat: 60.15, lng: 15.18, precise: false }); };
  assert.equal((await at("area")).precise, false); assert.equal((await at("exact")).precise, true); assert.equal((await at("area"))._ciBar.name, "Pitchers");
});
test("two open pages of the app (a tab and the installed one): what I say in one page counts in the other one", async () => {
  const a = phone({ fix: FAR }), b = phone({ fix: FAR }); ["get", "set", "has", "delete"].forEach((k) => { b.store[k] = (...x) => a.store[k](...x); }); assert.equal(b.PN.home.state().home, false);
  a.PN.home.arrived("night", { sure: true }); await a.run(3000); assert.equal(b.PN.home.state().home, true, "said in the first page"); b.w.PNHOME.onBeerAccepted({}, {}); await b.run(3000); assert.equal(b.rpcs("unmark_home").length, 1, "a drink in the second page: out again"); assert.equal(a.PN.home.state().home, false);
});
