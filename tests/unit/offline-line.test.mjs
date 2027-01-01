// lane offline (1 Jan 2027): the ONE line on the map (docs/js/x8.js line()) and "is it my network or is it our server?" (askPage).
import test from "node:test"; import assert from "node:assert/strict"; import vm from "node:vm"; import fs from "node:fs"; import { fileURLToPath } from "node:url"; import { makeWin } from "./minidom.mjs"; import { functionSource } from "./load.mjs";
process.env.TZ = "Europe/Stockholm";   // the texts show the clock of the phone; GitHub runs in UTC
const DOCS = fileURLToPath(new URL("../../docs/", import.meta.url)), src = (f) => fs.readFileSync(DOCS + f, "utf8"), T0 = Date.parse("2027-01-08T20:14:00Z");
function phone(fetch, opt = {}) {
  let t = T0, q = [], id = 0;
  class FD extends Date { constructor(...a) { a.length ? super(...a) : super(t); } static now() { return t; } }
  const w = makeWin({ Date: FD, Intl, Event: class { constructor(n) { this.type = n; } }, I18N: { lang: opt.lang || "sv" }, setTimeout: (f, ms) => { q.push({ id: ++id, at: t + (ms || 0), f }); return id; }, clearTimeout: (i) => { q = q.filter((x) => x.id !== i); }, setInterval: () => 0, clearInterval() {} });
  w.navigator.onLine = opt.online !== false; w.asked = []; w.net = []; w.document.dispatchEvent = (e) => w.net.push(e.type); w.fetch = (u, o) => { w.asked.push([u, o && o.cache]); return fetch(u); };
  const ctx = vm.createContext(w); vm.runInContext(src("js/util.js"), ctx);
  const ce = w.document.createElement; w.document.createElement = (k) => { const n = ce(k); if (k === "p") { const sp = ce("span"), i = ce("i"), qs = n.querySelector.bind(n); n.querySelector = (x) => (x === "span" ? sp : qs(x)); Object.defineProperty(n, "firstChild", { value: i }); w.line = () => (n.hidden || n.classList.contains("x8-stale-out") ? "" : sp.textContent); } return n; };
  w.line = () => ""; w.micro = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
  w.tick = async (ms) => { const end = t + ms; await w.micro(); for (;;) { const n = q.filter((x) => x.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0]; if (!n) break; q = q.filter((x) => x !== n); t = Math.max(t, n.at); n.f(); await w.micro(); } t = end; await w.micro(); };
  vm.runInContext(src("js/x8.js"), ctx); w.X8.bind({ live: true, send: () => {} }); w.poll = () => w.X8.pollOk({ me: {}, server_time: new Date(t).toISOString() });
  w.now = () => t; w.run = (code) => vm.runInContext(code, ctx);
  w.dead = async (min) => { for (let m = 0; m < min * 2; m++) { w.X8.pollFail(); await w.tick(30e3); } }; return w;
}
const json = (o) => async () => ({ ok: true, json: async () => o });

test("the words: my own things first, then whose fault, then the age of the data", () => {
  const X = phone(json({})).X8._line, b = { time: "21:14", taps: [] };
  const rows = [[{ came: 1 }, "1 dryck kom fram"], [{ came: 4, wait: 0, off: true }, "4 drycker kom fram"], [{ wait: 1, off: true }, "1 dryck väntar på nät · data från 21:14"], [{ wait: 2 }, "2 drycker väntar på nät"],
    [{ wait: 2, taps: ["Hemma"], off: true }, "Hemma och 2 drycker väntar på nät · data från 21:14"], [{ taps: ["Blockeringen"], stale: true }, "Blockeringen väntar på nät · data från 21:14"],
    [{ why: "down" }, "Servern är nere. Det du loggar sparas."], [{ why: "down", wait: 2 }, "Servern är nere. 2 drycker är sparade."], [{ why: "down", wait: 1 }, "Servern är nere. 1 dryck är sparad."], [{ why: "down", own: "Vi bygger om. Tillbaka 06:00.", wait: 1 }, "Vi bygger om. Tillbaka 06:00."],
    [{ busy: true, s: 20 }, "Servern är seg. Igen om 20 s"], [{ off: true }, "Offline · data från 21:14"], [{ off: true, time: "" }, "Offline · ingen täckning just nu"], [{ why: "weak", stale: true }, "Dåligt nät · data från 21:14"], [{ stale: true }, "Data från 21:14 · uppdaterar…"]];
  for (const [o, text] of rows) assert.equal(X({ ...b, ...o }), text);
  const E = phone(json({}), { lang: "en" }).X8._line; assert.equal(E({ ...b, wait: 2, taps: ["Home"] }), "Home and 2 drinks waiting for signal"); assert.equal(E({ ...b, why: "down" }), "Our server is down. Drinks are saved.");
});
test("our page answers and the database does not for 6 minutes: 'Servern är nere', asked at most once in 2 minutes, past every cache", async () => {
  const w = phone(json({ on: false })); w.poll(); await w.dead(6); assert.equal(w.line(), "Servern är nere. Det du loggar sparas."); assert.ok(w.asked.length >= 1 && w.asked.length <= 3, String(w.asked.length)); assert.match(w.asked[0][0], /^\.\/status\.json\?t=\d+$/); assert.equal(w.asked[0][1], "no-store");
});
test("a short blip (2 failed polls, data under 2 minutes old) says nothing and asks nothing", async () => { const w = phone(json({})); w.poll(); await w.dead(1); assert.equal(w.line(), ""); assert.equal(w.asked.length, 0); });
test("our page does not answer either, or hangs: a weak network, not our fault", async () => {
  for (const f of [async () => { throw new Error("Load failed"); }, () => new Promise(() => {}), async () => ({ ok: false }), async () => ({ ok: true, json: async () => { throw new Error("a login page of the bar"); } })]) { const w = phone(f); w.poll(); await w.dead(6); assert.equal(w.line(), "Dåligt nät · data från 21:14"); }
});
test("a planned stop: the owner's own words", async () => { const w = phone(json({ on: true, sv: "Vi bygger om. Tillbaka 06:00.", en: "Back at 06:00." })); w.poll(); await w.dead(6); assert.equal(w.line(), "Vi bygger om. Tillbaka 06:00."); });
test("the server is back: the line goes away by itself, and the lists are told", async () => {
  const w = phone(json({ on: false })); w.poll(); await w.dead(6); w.net.length = 0; w.poll(); await w.tick(1000); assert.equal(w.line(), ""); assert.equal(w.X8.why(), ""); assert.deepEqual(w.net, ["pn:net"]); w.poll(); assert.equal(w.net.length, 1, "only after a fault");
});
test("the phone is offline: it says offline, and our page is not asked", async () => { const w = phone(json({}), { online: false }); await w.dead(6); assert.match(w.line(), /^Offline/); assert.equal(w.asked.length, 0); });
test("the flag of the phone is wrong: an answer after it said offline is the better proof", async () => { const w = phone(json({}), { online: false }); assert.equal(w.X8.off(), true); w.poll(); assert.equal(w.X8.off(), false); await w.tick(61e3); assert.equal(w.X8.off(), true); w._fire("offline"); w.poll(); assert.equal(w.X8.off(), false); await w.tick(5); w._fire("offline"); assert.equal(w.X8.off(), true, "a new offline after the last answer"); });
test("docs/status.json is there, off, and sw.js lets it through to the network", () => {
  assert.deepEqual(JSON.parse(src("status.json")), { on: false, sv: "", en: "" }); const sw = src("sw.js"), a = sw.indexOf("status\\.json"), b = sw.indexOf("if (!e.__stable) { e.respondWith(kanalRoute("); assert.ok(a > 0 && a < b, "before the beta route and every cache rule");
});

/* ---------- the sign-in got no answer (the app was opened in a cellar, or our server is down) ---------- */
// Before: a red box until the person tapped "Försök igen". The net came back and nothing happened, and the drinks stayed on the phone.
const sign = (w, ok) => { w.PN = { s: { authed: false } }; w.tries = []; w.again = () => { w.tries.push(w.now()); if (ok()) { w.PN.s.authed = true; w.poll(); } else w.X8.signFail(w.again); }; w.X8.signFail(w.again); };
test("no answer to the sign-in: the calm line, and it tries again by itself, slower and slower", async () => {
  const w = phone(json({ on: false })); sign(w, () => false); await w.tick(3000); assert.equal(w.line(), "Servern är nere. Det du loggar sparas."); await w.tick(10 * 60e3);
  assert.ok(w.tries.length >= 5 && w.tries.length <= 9, w.tries.length + " tries in 10 minutes"); assert.ok(w.tries[0] - T0 < 20e3);
});
test("the net is back, or the app is opened again: the sign-in starts at once, then the line goes and it stops", async () => {
  for (const wake of [(w) => w._fire("online"), (w) => w.document._l.visibilitychange.forEach((f) => f())]) {
    let up = false; const w = phone(json({}), { online: false }); sign(w, () => up); await w.tick(60e3); assert.match(w.line(), /^Offline/); w.tries.length = 0;
    up = true; w.navigator.onLine = true; wake(w); await w.tick(1500); assert.equal(w.tries.length, 1); await w.tick(10 * 60e3); assert.equal(w.tries.length, 1, "signed in: no more tries"); assert.equal(w.line(), "");
  }
});
test("10 seconds of silence at the start: the line says so, before the last try has failed", async () => { const w = phone(json({})); w.PN = { s: { authed: false } }; w.X8.signStart(); await w.tick(9e3); assert.equal(w.line(), ""); await w.tick(3e3); assert.equal(w.line(), "Servern är nere. Det du loggar sparas."); });
test("a tap on ÖL! before the sign-in is ready: 5 seconds, then it is kept with the time of the tap; in time = the normal tap. Never both", async () => {
  const S = src("js/app-beer.js"); for (const [ms, want, acc] of [[2000, "go", 1], [5600, "keep", 1], [null, "keep", 1], [9000, "go", 0]]) {   // acc 0: no account yet, a question can be on the screen
    const w = phone(json({})); if (acc) w._store["olnu.auth"] = JSON.stringify({ user: { id: "aaaaaaaa-1" } }); w.PN = { s: { authed: false, busy: false } }; let ok; w.signIn = () => new Promise((r) => { ok = r; }); w.got = [];
    w.run("var LIVE = true, t = function (k) { return k; }, toast = function (m) { got.push(/^Ansluter/.test(m) ? 'connecting' : m); }, tl = function (s) { return s; }, cooldownLeft = function () { return 0; }, setBusy = function (v) { PN.s.busy = v; }, queueBeer = function (at) { got.push('keep ' + at); }, tapAt = 0, askWhere = 0, noGpsSpot = 0, paper = function () {}, locError = 0, clearUndo = function () {}, $ = function () {}, tapPos = function () { return new Promise(function () {}); }; window.FX = { unlock: function () { got.push('go'); }, juice: { press: function () {} } };" + functionSource(S, "beerTap"));
    w.run("beerTap()"); assert.equal(w.PN.s.busy, true); w.run("beerTap()"); if (ms != null) { await w.tick(ms); w.PN.s.authed = true; ok(); } await w.tick(20e3);
    assert.deepEqual(w.got, ["connecting", want === "go" ? "go" : "keep " + T0], "the answer after " + ms); assert.equal(w.PN.s.busy, want === "go", "kept: the button is free again");
  }
});
test("app-account.js: an account on this phone and no answer = no red box; a new person gets the box with 'Försök igen'; both try again by themselves", async () => {
  const S = src("js/app-account.js"), run = async (acc, err) => { const w = phone(json({})); w.out = []; w.run("var PN = window.PN = { s: { client: {} } }, signingIn = null, X8 = { signStart: function () { out.push('start'); }, signFail: function () { out.push('again'); } }, wait = function () { return Promise.resolve(); }, t = function (k) { return k; }, toastClear = function () {}, toast = function (m) { out.push(m); }, storedAuth = function () { return " + acc + "; }, trySignInOnce = function () { return Promise.reject(" + err + "); };" + functionSource(S, "authRetryable") + functionSource(S, "signIn")); await w.run("signIn()"); return w.out.join(); };
  assert.equal(await run("{}", "{ status: 504, message: 'x' }"), "start,again"); assert.equal(await run("{}", "{ name: 'AuthRetryableFetchError' }"), "start,again"); assert.equal(await run("null", "{ message: 'Failed to fetch' }"), "again,authFail", "no account: the line does not say 'Servern är nere' while a question is open");
  assert.equal(await run("{}", "{ status: 400, message: 'bad' }"), "start,authFail", "a real no of the server is still told");
});
test("which answer means 'not now' (the tap is kept) and which one is a real no", () => {
  const X = phone(json({})).X8, E = (message, code) => ({ message, code });
  for (const [e, st] of [[E("timed out", "PGRST003"), 504], [E("Could not query the database", "PGRST002"), 503], [E("upstream connect error", ""), 502], [E("timeout"), undefined], [E("TypeError: Failed to fetch", ""), 0], [E("canceling statement", "57014"), 500], [E("Load failed"), 0]]) assert.equal(X.isNet(e, st), true, e.message + " " + st);
  for (const [e, st] of [[E("outside_sweden", "P0001"), 400], [E("duplicate key", "23505"), 409], [E("permission denied", "42501"), 403], [E("Could not find the function", "PGRST202"), 404], [null, 200]]) assert.equal(!!X.isNet(e, st), false, e && e.message);
});
test("log out: what waits on this phone goes with the account", async () => { const w = phone(json({})); ["olnu.outbox", "olnu.outbox.tap", "olnu.outbox.times", "olnu.later"].forEach((k) => { w._store[k] = "[1]"; }); w.caches = undefined; try { await w.X8.wipe("signout"); } catch (e) {} assert.deepEqual(Object.keys(w._store).filter((k) => /outbox|later/.test(k)), []); });
