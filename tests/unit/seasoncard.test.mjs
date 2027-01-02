// js/seasoncard.js + the real js/popq.js on a fake clock: when the holiday card comes by itself (owner 1 Jan 2027: cards for the
// feasts, but "a lot of pop-ups you just don't want"). One card a day, never in the first 10 s, and friends' news go first. No browser.
import fs from "node:fs"; import vm from "node:vm"; import test from "node:test"; import assert from "node:assert"; import { loadScript, DOCS } from "./load.mjs";
const CAL = loadScript("js/seasoncal.js").PNCal, read = (f) => fs.readFileSync(DOCS + "/js/" + f, "utf8");
function world(date, store = {}) {
  let T = 0, id = 0, timers = []; const shown = [], tab = {}, cap = { nodeType: 1, isConnected: true, hidden: false, classList: { contains: () => true } }, ls = (o) => ({ getItem: (k) => (k in o ? o[k] : null), setItem: (k, v) => { o[k] = String(v); }, removeItem: (k) => { delete o[k]; } });
  class FD extends Date { constructor(...a) { super(...(a.length ? a : [T])); } static now() { return T; } }
  const env = CAL.me("Europe/Stockholm", ["sv"]), t0 = CAL.msOf(date, env.tz), clock = () => t0 + T;
  const d = { hidden: false, readyState: "complete", body: { className: "" }, activeElement: null, documentElement: { style: { setProperty() {} } }, addEventListener() {}, createElement: () => ({ style: {}, setAttribute() {}, getContext: () => ({ drawImage() {} }), toDataURL: () => "data:," }), getElementById: (i) => (i === "dl-cap" && shown.length ? cap : null), querySelectorAll: () => [], querySelector: () => null };
  const w = { document: d, Date: FD, Math, JSON, String, Array, Object, Promise, console, performance: { now: () => T }, getComputedStyle: () => ({ display: "", visibility: "", opacity: "1" }), localStorage: ls(store), sessionStorage: ls(tab),
    setTimeout: (f, ms) => { timers.push({ id: ++id, f, at: T + (ms || 0) }); return id; }, clearTimeout: (i) => { timers = timers.filter((t) => t.id !== i); }, setInterval: (f, ms) => { timers.push({ id: ++id, f, at: T + ms, every: ms }); return id; }, clearInterval: (i) => { timers = timers.filter((t) => t.id !== i); },
    I18N: { lang: "sv", L: (a) => a }, PNCal: CAL, DELIGHT: { caption: (o) => shown.push([Math.round(T / 1000), o.head]) }, PNSeason: { off: () => false, on() {}, clock, phone: () => env, now: () => CAL.at(clock(), env), _parts: (ms) => CAL.parts(ms, env.tz) } };
  w.window = w; vm.createContext(w); vm.runInContext(read("popq.js"), w); vm.runInContext(read("seasoncard.js"), w); w.PNHoliday.init({ toast() {}, map: {} });
  const run = (ms) => { const end = T + ms; while (T < end) { T += 100; for (const t of [...timers]) if (timers.includes(t) && t.at <= T) { if (t.every) t.at += t.every; else timers = timers.filter((x) => x !== t); t.f(); } } };
  return { w, shown, store, run };
}
test("5 January: the card comes by itself after the quiet start, once", () => {
  const a = world("2027-01-05T18:00"); a.run(9000); assert.equal(a.shown.length, 0); a.run(20000); assert.equal(a.shown.length, 1, JSON.stringify(a.shown)); assert.equal(a.shown[0][1], "Trettondagsafton"); assert(a.shown[0][0] >= 10); a.run(900000); assert.equal(a.shown.length, 1);
  const b = world("2027-01-05T22:00", a.store); b.run(60000); assert.equal(b.shown.length, 0, "not again on the same day"); const c = world("2027-01-06T18:00", a.store); c.run(60000); assert.equal(c.shown.length, 1, "the next day has its own card");
});
test("news of a friend come first: the card waits its two minutes and is not lost", () => {
  const b = world("2027-01-13T19:00"); b.run(9900);
  b.w.PN.popq.offer({ key: "news", prio: "social", what: "news", ms: 6000, show: () => null }); b.run(100000); assert.equal(b.shown.length, 0, "too early: " + JSON.stringify(b.shown)); b.run(60000); assert.equal(b.shown.length, 1, "the card was dropped"); assert(b.shown[0][0] >= 130, String(b.shown[0][0])); assert.equal(b.shown[0][1], "Tjugondag Knut");
});
test("'Dagens order' asks 3 s after the start: on a feast day the one tip of the session is the feast", () => {
  const a = world("2027-01-05T18:00"), other = []; a.run(3500); a.w.PN.popq.offer({ key: "cap:Dagens order", prio: "tip", wait: 300000, ms: 6500, show: () => { other.push(1); return null; } }); a.run(40000);
  assert.deepEqual(a.shown.map((x) => x[1]), ["Trettondagsafton"]); assert.equal(other.length, 0);
});
test("a day without a feast: no card", () => { const a = world("2027-01-20T19:00"); a.run(200000); assert.equal(a.shown.length, 0); });
test("the greetings stand in the order of the alphabet, the phone's own language first", () => {
  const a = world("2027-01-07T12:00"), H = a.w.PNHoliday, names = () => Array.from(H._order(H._x.orthojul.hi), (g) => g[1]).join(); assert.equal(names(), "amhariska,arabiska,belarusiska,georgiska,makedonska,ryska,serbiska");
  a.w.PNSeason.phone = () => CAL.me("Europe/Belgrade", ["sr", "en"]); assert.equal(names().split(",")[0], "serbiska"); assert.equal(names().split(",").length, 7);
});
test("each greeting in an other language says how it sounds, in letters that a Swede can read (review 2 Jan 2027, season-c)", () => {
  const X = world("2027-01-07T12:00").w.PNHoliday._x; let n = 0;
  for (const id of Object.keys(X)) for (const g of X[id].hi) { if (g[0] === "sv") { assert.equal(g[4], undefined); continue; } n++; assert.ok(g[4] && /^[a-zåäöáéíóú -]+$/.test(g[4]), id + " " + g[1] + ": " + g[4]); }
  assert.ok(n >= 25, String(n)); assert.match(read("seasoncard.js"), /Säg hej till en vän\. Tryck på en hälsning/); assert.doesNotMatch(read("seasoncard.js"), /L\("Säg det så här/);
});
test("5 January: the card says what helps, nobody walks with a star in Ludvika today (season-a)", () => {
  const x = world("2027-01-05T18:00").w.PNHoliday._x.star; assert.equal(x.text, "God trettondagsafton! Röd dag i morgon."); assert.match(x.li[0], /^Stjärnan hör till stjärngossarna\. Förr gick de/);
});
