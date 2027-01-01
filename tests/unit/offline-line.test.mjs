// lane offline (1 Jan 2027): the ONE line on the map (docs/js/x8.js line()) and "is it my network or is it our server?" (askPage).
import test from "node:test"; import assert from "node:assert/strict"; import vm from "node:vm"; import fs from "node:fs"; import { fileURLToPath } from "node:url"; import { makeWin } from "./minidom.mjs";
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
  w.dead = async (min) => { for (let m = 0; m < min * 2; m++) { w.X8.pollFail(); await w.tick(30e3); } }; return w;
}
const json = (o) => async () => ({ ok: true, json: async () => o });

test("the words: my own things first, then whose fault, then the age of the data", () => {
  const X = phone(json({})).X8._line, b = { time: "21:14", taps: [] };
  const rows = [[{ came: 1 }, "1 dryck kom fram"], [{ came: 4, wait: 0, off: true }, "4 drycker kom fram"], [{ wait: 1, off: true }, "1 dryck väntar på nät · data från 21:14"], [{ wait: 2 }, "2 drycker väntar på nät"],
    [{ wait: 2, taps: ["Hemma"], off: true }, "Hemma och 2 drycker väntar på nät · data från 21:14"], [{ taps: ["Blockeringen"], stale: true }, "Blockeringen väntar på nät · data från 21:14"],
    [{ why: "down" }, "Servern är nere. Drycker sparas."], [{ why: "down", wait: 2 }, "Servern är nere. 2 drycker är sparade."], [{ why: "down", wait: 1 }, "Servern är nere. 1 dryck är sparad."], [{ why: "down", own: "Vi bygger om. Tillbaka 06:00.", wait: 1 }, "Vi bygger om. Tillbaka 06:00."],
    [{ busy: true, s: 20 }, "Servern är seg. Igen om 20 s"], [{ off: true }, "Offline · data från 21:14"], [{ off: true, time: "" }, "Offline · ingen täckning just nu"], [{ why: "weak", stale: true }, "Dåligt nät · data från 21:14"], [{ stale: true }, "Data från 21:14 · uppdaterar…"]];
  for (const [o, text] of rows) assert.equal(X({ ...b, ...o }), text);
  const E = phone(json({}), { lang: "en" }).X8._line; assert.equal(E({ ...b, wait: 2, taps: ["Home"] }), "Home and 2 drinks waiting for signal"); assert.equal(E({ ...b, why: "down" }), "Our server is down. Drinks are saved.");
});
test("our page answers and the database does not for 6 minutes: 'Servern är nere', asked at most once in 2 minutes, past every cache", async () => {
  const w = phone(json({ on: false })); w.poll(); await w.dead(6); assert.equal(w.line(), "Servern är nere. Drycker sparas."); assert.ok(w.asked.length >= 1 && w.asked.length <= 3, String(w.asked.length)); assert.match(w.asked[0][0], /^\.\/status\.json\?t=\d+$/); assert.equal(w.asked[0][1], "no-store");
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
