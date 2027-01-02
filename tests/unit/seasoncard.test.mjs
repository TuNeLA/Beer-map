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
    I18N: { lang: "sv", L: (a) => a }, PNCal: CAL, DELIGHT: { caption: (o) => shown.push([Math.round(T / 1000), o.head, o.text]) }, PNSeason: { off: () => false, on() {}, clock, phone: () => env, now: () => CAL.at(clock(), env), _parts: (ms) => CAL.parts(ms, env.tz) } };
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
// what a tap says must be true at that hour (bug hunt 2 Jan 2027: hunt-map3d-4, -9, -10). The calendar itself is the judge
const said = (date, f, set) => { const a = world(date); if (set) set(a.w); f(a.w.PNHoliday); return a.shown.at(-1).slice(1); };
test("the star on the lake: 'red day tomorrow' only on the evening before, never on 6 January itself", () => {
  const star = (d, set) => said(d, (H) => H.tap("star"), set), abroad = (w) => { const e = CAL.me("Europe/Berlin", ["de"]); w.PNSeason.phone = () => e; w.PNSeason.now = () => CAL.at(w.PNSeason.clock(), e); };
  assert.match(star("2027-01-05T19:00")[1], /Röd dag i morgon/);
  for (const h of ["09:00", "12:00", "15:30"]) { const s = CAL.at(CAL.msOf("2027-01-06T" + h, "Europe/Stockholm"), CAL.me("Europe/Stockholm", ["sv"])); assert(CAL.signs(s, CAL.me("Europe/Stockholm", ["sv"]), "SE").includes("star"), "the sign stands at " + h);
    const q = star("2027-01-06T" + h), b = star("2027-01-06T" + h, abroad); assert.doesNotMatch(q.join(), /i morgon|[Ii]morgon|afton!/); assert.equal(q[0], "Trettondag jul"); assert.match(q[1], /^Röd dag/); assert.doesNotMatch(b.join(), /i morgon|[Ii]morgon|Röd dag/); }   // no holiday in Berlin
});
test("the red lanterns: the text says as many nights as the calendar has", () => {
  const e = CAL.me("Europe/Stockholm", ["sv"]), on = (d, h) => CAL.at(CAL.msOf("2027-02-" + String(d).padStart(2, "0") + "T" + h, e.tz), e).map.lanterns; let n = 0; for (let d = 3; d < 19; d++) if (on(d, "21:00")) n++;
  const t = said("2027-02-06T20:00", (H) => H.tap("lanterns"))[1]; assert.equal(n, 3); assert.match(t, /i tre kvällar/); assert.match(t, /20 februari kommer de tillbaka/); assert(on(20, "18:00") && !on(21, "12:00"));
});
test("the town tree: 13 January in the Nordic countries, 6 January in the others, as the calendar takes it away", () => {
  for (const [v, tz] of [["SE", "Europe/Stockholm"], ["NO", "Europe/Oslo"], ["FI", "Europe/Helsinki"], ["DK", "Europe/Copenhagen"], ["DE", "Europe/Berlin"], ["GB", "Europe/London"]]) {
    const e = CAL.me(tz, ["en"]); let last = 0; for (let d = 3; d < 20; d++) { const s = CAL.at(CAL.msOf("2027-01-" + String(d).padStart(2, "0") + "T12:00", tz), e); if (s.map.tree && CAL.here(s.map.at.tree, e, v)) last = d; }
    const t = said("2027-01-05T20:00", (H) => H.piece("tree"), (w) => { w.PNMapObj = { _view: () => v }; })[1]; assert.match(t, new RegExp("den " + last + " januari"), v + " " + last + ": " + t); }
});
