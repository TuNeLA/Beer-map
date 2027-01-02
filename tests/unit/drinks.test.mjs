// Lane drinks (1 Jan 2027, research R6 6A-6D): docs/js/drinks.js, mainkind.js, waterglass.js with a fake clock and a fake server.
// Old code: the three files do not exist, "Alkoholfri" stayed in the number, the pause was a dead button: every test here is red.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { DOCS, functionSource, loadScript } from "./load.mjs";
import { world, El } from "./drinks-world.mjs";
const rd = (f) => fs.readFileSync(path.join(DOCS, f), "utf8");
const json = (x) => JSON.parse(JSON.stringify(x));

/* ---------- Annat: count at once, 5 s "Ångra", then one call ---------- */
test("a cider: the number at the tap, nothing is sent for 5 s, then exactly one post_other_v2 with the place of the tap", async () => {
  const w = world({ beers: 2 }); w.W.DRINKS.take("cider"); await w.settle();
  assert.deepEqual(w.count, ["early 3"]); assert.equal(w.W.DRINKS.held(), 1); assert.equal(w.n("post_other_v2"), 0);
  await w.go(4900); assert.equal(w.n("post_other_v2"), 0);
  await w.go(200); assert.deepEqual(json(w.calls.filter((c) => c[0] === "post_other_v2")), [["post_other_v2", { p_kind: "cider", p_lat: 60.15, p_lng: 15.19, p_precise: true }]]);
  assert.equal(w.count.at(-1), "ok 3"); assert.equal(w.W.DRINKS.held(), 0); assert.equal(w.toasts.length, 0, "the number is the answer, as for ÖL!");
  await w.go(60000); assert.equal(w.n("post_other_v2"), 1);
});
test("who starts the night with a cider gets 'Vem är du ute med?' too (it came only after a beer)", async () => {
  const w = world(), asked = []; w.W.FIRSTNIGHT = { want: (n) => { asked.push(n); return n === 1; }, show: () => asked.push("card") }; w.W.DRINKS.take("cider"); await w.go(6000); assert.deepEqual(asked, [1, "card"]);
});
test("'Ångra' at 4 s: nothing was ever sent, the number, the clock and my order go back, one calm line", async () => {
  const w = world({ beers: 2, ls: { "olnu.kinds": JSON.stringify({ c: { vin: 2 }, last: "vin", at: Date.parse("2026-11-13T19:00:00Z") }) } }); w.W.DRINKS.take("cider"); await w.go(4000);
  assert.ok(w.W.EXTRAS._other.left() > 600000); assert.equal(w.W.DRINKS.undo(), true); await w.go(60000);
  assert.equal(w.n("post_other_v2"), 0); assert.equal(w.count.at(-1), "settle"); assert.equal(w.W.EXTRAS._other.left(), 0); assert.equal(w.W.DRINKS.held(), 0);
  assert.deepEqual(w.toasts, ["Cidern togs bort."]); assert.equal(w.W.DRINKS.uses().last, "vin"); assert.equal(w.W.DRINKS.uses().c.cider, 0);
});
test("a double tap in the first 0.7 s does not undo, and no second drink starts while 'Ångra' is there", async () => {
  const w = world(); w.W.DRINKS.take("shot"); await w.go(300); assert.equal(w.W.DRINKS.undo(), false); assert.equal(w.W.DRINKS.take("vin"), false);
  await w.go(6000); assert.equal(w.n("post_other_v2"), 1);
});
test("slow GPS (no fresh position): the number comes at the tap, the drink goes when the place is known; 'Ångra' before that = nothing", async () => {
  const mk = () => { const w = world({ beers: 2 }); let give; w.W.FASTPOS = { fresh: () => null, forTap: () => new Promise((r) => { give = () => r({ coords: { latitude: 1, longitude: 2, accuracy: 9 } }); }) }; w.give = () => give(); return w; };
  const w = mk(); w.W.DRINKS.take("cider"); assert.deepEqual(w.count, ["early 3"], "at once, before the GPS"); await w.go(8000); assert.equal(w.n("post_other_v2"), 0); assert.equal(w.W.DRINKS.held(), 1); assert.equal(w.W.DRINKS.undoOf("annat"), null);
  w.give(); await w.go(100); assert.equal(w.n("post_other_v2"), 1); await w.go(20000); assert.equal(w.n("post_other_v2"), 1);
  const u = mk(); u.W.DRINKS.take("cider"); await u.go(2000); assert.equal(u.W.DRINKS.undo(), true); u.give(); await u.go(20000); assert.equal(u.n("post_other_v2"), 0);
  const c = mk(); c.spot = null; c.W.DRINKS.take("cider"); await c.go(1000); c.give(); await c.go(9000); assert.equal(c.n("post_other_v2"), 0); assert.equal(c.count.at(-1), "settle"); assert.equal(c.toasts.at(-1), "Inget loggat.");
});
test("the phone is locked at 1 s: the drink goes at once (a request that lives without the page), and only one time", async () => {
  const w = world(); w.W.DRINKS.take("vin"); await w.go(1000); await w.hide(); assert.equal(w.fetches.length, 1); assert.equal(w.fetches[0][1].keepalive, true);
  assert.match(w.fetches[0][0], /post_other_v2$/); await w.go(20000); assert.equal(w.fetches.length, 1); assert.equal(w.n("post_other_v2"), 0);
});
// The next four: lane fixdrinks (review 1 Jan 2027). There is ONE queue for drinks (js/outbox.js): drinks.js never sends an old drink itself. The whole way with the real queue: drink-way.test.mjs
test("killed in the 5 s: the next page gives the drink to the one queue, with its place and the time of the tap; a young one belongs to an other page", async () => {
  const a = world(); a.W.DRINKS.take("cider"); await a.go(1000); const kept = { ...a.ls }, tap = JSON.parse(kept["olnu.otherHold"]).at, on = (ms) => new Date(a.now + ms).toISOString();
  const b = world({ ls: kept, now: on(5 * 60e3) }); b.W.DRINKS.onPoll(); b.W.DRINKS.onPoll(); await b.go(60e3); assert.equal(b.box.length, 1); assert.deepEqual([b.box[0].kind, b.box[0].at, b.box[0].lat, b.box[0].noPlace], ["cider", tap, 60.15, false]); assert.equal(b.n("post_other_v2"), 0); assert.equal(b.ls["olnu.otherHold"], undefined);
  const c = world({ server: () => new Promise(() => {}) }); c.W.DRINKS.take("cider"); await c.go(5100); assert.equal(c.sent.length, 1); assert.equal(c.sent[0].open, true, "in the queue before it goes out"); assert.equal(c.ls["olnu.otherHold"], undefined, "on one paper, not on two");
  const y = world({ ls: kept, now: on(20e3) }); y.W.DRINKS.onPoll(); await y.go(1000); assert.equal(y.box.length, 0, "20 s old: an other open page may still have it");
});
test("no signal: the drink goes into the queue one time, the number keeps it, the text says so", async () => {
  const w = world({ stuck: true, server: () => "down" }); w.W.DRINKS.take("cider"); await w.go(6000); assert.equal(w.toasts.at(-1), "Drycken är sparad."); assert.ok(w.count.includes("stays")); assert.equal(w.W.DRINKS.held(), 1); assert.ok(w.box[0].sentAt > 0);
  assert.equal(w.ls["olnu.otherHold"], undefined, "it has left the paper"); for (let i = 0; i < 4; i++) { w.W.DRINKS.onPoll(); await w.go(30000); } assert.equal(w.box.length, 1);
});
test("no signal with the one queue of lane offline: the drink goes in there, also from a cellar with no GPS; the clock counts from the tap", async () => {
  const w = world(); w.offline = true; w.W.FASTPOS = { fresh: () => null, forTap: () => new Promise(() => {}) }; w.W.DRINKS.take("cider"); assert.equal(w.count.length, 1); await w.go(5100);
  assert.equal(w.box.length, 1); assert.equal(w.box[0].kind, "cider"); assert.equal(w.box[0].noPlace, true); assert.equal(w.toasts.at(-1), "Drycken är sparad."); assert.ok(w.W.EXTRAS._other.left() > 590000); await w.go(60000); assert.equal(w.box.length, 1);
  const s = world({ server: () => "down" }); s.W.DRINKS.take("vin"); await s.go(6000); assert.ok(s.box[0].sentAt > 0, "it went out and got no answer: the queue looks it up first");
});
test("a refusal by the 10-minute rule gives the time", async () => {
  const r = world({ server: () => ({ data: { accepted: false, wait_seconds: 300 } }) }); r.W.DRINKS.take("cider"); await r.go(6000); assert.equal(r.toasts.at(-1), "Paus. 5:00 kvar."); assert.equal(Math.round(r.W.EXTRAS._other.left() / 1000) >= 298, true);
});
test("an answer that comes late is still shown (app-ui.js holds back a plain line 2.5 s after the tap): care line, Spökläge, slow undo; 'saved' is said one time", async () => {
  const c = world({ store: true, others: 4 }); c.W.EXTRAS.storeCare = (t, was) => (was < 5 && t >= 5 ? { text: "Ett glas vatten nu?", opts: { cls: "water" } } : null); c.W.DRINKS.take("cider"); await c.go(9000); assert.equal(c.toasts.at(-1), "Ett glas vatten nu?"); assert.deepEqual(c.held, []);
  const g = world(); g.ghost = true; g.W.DRINKS.take("vin"); await g.go(9000); assert.equal(g.toasts.at(-1), "Spökläge"); assert.deepEqual(g.held, []);
  const u = world(); u.undoOpen = true; let cb = null; u.W.PN.beerUndo.quiet = (f) => { cb = f; }; u.W.DRINKS.beerWasFree(); await u.go(4000); cb(true); assert.equal(u.toasts.at(-1), "Alkoholfri öl. Räknas inte som alkohol."); cb(false); assert.match(u.toasts.at(-1), /räknas fortfarande i kvällens antal/); assert.deepEqual(u.held, []);
  const d = world({ stuck: true, server: (fn) => (fn === "post_other_v2" ? "down" : { data: {} }) }); d.W.DRINKS.take("cider"); await d.go(9000); for (let i = 0; i < 4; i++) { d.W.DRINKS.onPoll(); await d.go(30000); } assert.equal(d.toasts.filter((t) => /sparad/.test(t)).length, 1); assert.deepEqual(d.held, []);
});
test("the place rule of ÖL! holds for every drink: a rough or home place is never exact; Spökläge never makes a pin (before: a pin that a second call took away)", async () => {
  const w = world(); w.spot = { lat: 60.1, lng: 15.1, precise: false, home: true }; w.W.DRINKS.take("vin"); await w.go(6000); assert.equal(w.calls.find((c) => c[0] === "post_other_v2")[1].p_precise, false);
  const g = world(); g.ghost = true; let asked = 0; g.PN.getPosition = () => { asked++; return new Promise(() => {}); }; g.W.DRINKS.take("vin"); await g.go(6000); assert.equal(g.n("post_other_v2"), 0); assert.deepEqual([g.box[0].ghost, g.box[0].noPlace, g.box[0].kind], [true, true, "vin"]); assert.equal(asked, 0, "no place is read"); assert.equal(g.checkins.length, 0);
  const b = world(); b.spot = { lat: 60.1, lng: 15.1, precise: true, _ciBar: { id: "b1" }, _ciPick: true }; b.W.DRINKS.take("vin"); await b.go(6000); assert.equal(b.checkins.length, 1, "a pick in 'Var dricker du?' = checked in, as for ÖL!");
});

/* ---------- water, soda, alcohol-free ---------- */
test("water: one plain line with the number and 'Ångra', sent after 5 s, never in the count", async () => {
  const w = world({ beers: 3 }); w.W.DRINKS.soft("vatten"); assert.equal(w.toasts[0], "Vatten loggat · 1 glas ikväll"); assert.equal(w.last.action.label, "Ångra");
  await w.go(4900); assert.equal(w.n("post_soft"), 0); await w.go(200); assert.deepEqual(json(w.calls.at(-1)), ["post_soft", { p_kind: "vatten" }]); assert.deepEqual(w.count, []); assert.equal(w.W.DRINKS.held(), 0);
});
test("water: 'Ångra' = 0 calls and the number goes back; a second log within 20 s waits, it is not lost", async () => {
  const w = world(); w.W.DRINKS.soft("vatten"); w.last.action.fn(); await w.go(30000); assert.equal(w.n("post_soft"), 0); assert.equal(w.W.DRINKS.waters(), 0); assert.equal(w.toasts.at(-1), "Vattnet togs bort.");
  w.W.DRINKS.soft("vatten"); await w.go(6000); assert.equal(w.W.DRINKS.soft("vatten"), false); assert.match(w.toasts.at(-1), /Vänta en halv minut/);
  w.W.DRINKS.soft("ol0", { force: true }); await w.go(60000); assert.equal(w.n("post_soft"), 2); assert.equal(w.ls["olnu.softq"], undefined);
});
test("water: the button 'Ångra' stands exactly as long as it works (js/msgs.js gives every 'Ångra' 10 s, the undo has 5 s: 5 s with a dead button)", async () => {
  const m = {}; vm.runInNewContext(functionSource(rd("js/msgs.js"), "words") + functionSource(rd("js/msgs.js"), "ms") + "m.ms = ms;", { m, hour: () => 23, UNDO: /^(Ångra|Undo)$/, Math, String });
  const w = world(); w.W.DRINKS.soft("vatten"); assert.equal(m.ms(w.toasts[0], w.last, 23), 5000); const undo = w.last.action.fn; await w.go(4900); undo(); await w.go(30000); assert.equal(w.n("post_soft"), 0, "it works to the end");
});
test("water on paper from the tap: an app that is killed in the 5 s of 'Ångra' loses nothing; after 'Ångra' nothing is left", async () => {
  const a = world(); a.W.DRINKS.soft("vatten"); await a.go(1000); const b = world({ ls: { ...a.ls }, now: new Date(a.now + 60e3).toISOString() }); b.W.DRINKS.onPoll(); await b.go(30000); assert.equal(b.n("post_soft"), 1); assert.equal(b.ls["olnu.softq"], undefined);
  const c = world(); c.W.DRINKS.soft("vatten"); c.W.DRINKS.onPoll(); await c.go(1000); assert.equal(c.n("post_soft"), 0, "a poll does not send it while 'Ångra' stands"); c.last.action.fn(); assert.equal(c.ls["olnu.softq"], undefined);
});
test("no signal: water waits in the phone and goes out later; the night before is not sent", async () => {
  const w = world(); w.offline = true; w.W.DRINKS.soft("vatten"); await w.go(6000); assert.equal(w.n("post_soft"), 0); assert.match(w.toasts.at(-1), /Ingen täckning/); w.offline = false; w.W.DRINKS.onPoll(); await w.go(1000); assert.equal(w.n("post_soft"), 1);
  const o = world({ ls: { "olnu.softq": JSON.stringify([{ k: "vatten", at: Date.parse("2026-11-12T20:00:00Z") }]) } }); o.W.DRINKS.onPoll(); await o.go(1000); assert.equal(o.n("post_soft"), 0);
});
test("an alcohol-free beer is no alcohol: its own line, never in the number, 'Min kväll' names it and does not call it soda", async () => {
  const w = world(); w.W.DRINKS.soft("ol0"); assert.equal(w.toasts[0], "Alkoholfri öl loggad · 1 ikväll"); await w.go(30000); assert.deepEqual(json(w.calls.filter((c) => c[0] === "post_soft")), [["post_soft", { p_kind: "lask" }]]); assert.deepEqual(w.count, []);
  w.W.DRINKS.soft("lask"); await w.go(30000); w.W.DRINKS.soft("vatten"); await w.go(30000);
  assert.deepEqual(json(w.W.DRINKS.softParts(w.soft.vatten, w.soft.lask, 0)), ["1 vatten", "1 läsk", "1 alkoholfri öl"]);
  assert.deepEqual(json(w.W.DRINKS.softParts(0, 0, 2)), ["1 vatten", "3 läsk", "1 alkoholfri öl"], "the driver's soda counts too");
  assert.deepEqual(json(world().W.DRINKS.softParts(0, 0, 0)), []);
});
test("ÖL! and then 'Alkoholfri': the beer is taken back in silence, the number is true and I can drive", async () => {
  const w = world({ beers: 1 }); w.undoOpen = true; assert.equal(w.W.DRINKS.beerWasFree(), true); await w.go(30000);
  assert.equal(w.undone, 1); assert.equal(w.PN.s.meState.beer_count, 0); assert.equal(w.n("post_soft"), 1); assert.deepEqual(w.toasts, ["Alkoholfri öl. Räknas inte som alkohol."], "one line, not two"); assert.equal(w.n("set_beer_type"), 0);
});
test("the third 'Alkoholfri' after ÖL!: the same toast offers 0,0! on the button (the server takes back 3 beers a night); never more than 2 times", async () => {
  const run = async (ol0, asked) => { const w = world({ ls: { "olnu.kinds": JSON.stringify({ c: { ol0 }, last: "ol0", at: Date.parse("2026-11-13T19:00:00Z") }), "olnu.mainkind.asked": String(asked) } }); w.undoOpen = true; w.W.DRINKS.beerWasFree(); await w.go(10); return w; };
  assert.equal((await run(1, 0)).last.action, null); assert.equal((await run(5, 2)).last.action, null); const w = await run(2, 0); assert.equal(w.toasts.length, 1); assert.equal(w.toasts[0], "Alkoholfri öl. Räknas inte som alkohol."); assert.equal(w.last.action.label, "Byt till 0,0!");
  w.last.action.fn(); assert.equal(w.W.MAINKIND.own(), "ol0"); assert.equal(w.toasts.at(-1), "Klart. Du kan byta i Inställningar.");
});
test("too late to take it back: the text tells the truth", () => {
  const w = world({ beers: 1 }); w.undoOpen = false; assert.equal(w.W.DRINKS.beerWasFree(), false); assert.deepEqual(w.toasts, ["Ändrad till alkoholfri. Den räknas fortfarande i kvällens antal."]); assert.equal(w.undone, 0);
});
test("barsplus.js: the sort 'Alkoholfri' goes to js/drinks.js first, and there is no second toast", () => {
  const run = (free) => { const out = []; const f = vm.runInNewContext("(" + functionSource(rd("js/barsplus.js"), "setType") + ")", { hideStrip() {}, myNow: () => null, U: { ls: { set() {} } }, TYPE_KEY: "k", A: { toast: (s) => out.push("toast " + s) }, t: () => ({ alkfri: ["x"], ipa: ["y"] }), pick: (k, l) => l[0], I: { lang: "sv" }, codeOf: () => "",
    call: (fn, a) => { out.push(fn + " " + a.p_type); return { then: (g) => g({}) }; }, window: { FX: { vibrate() {} }, DRINKS: { beerWasFree: () => free } } }); f("alkfri"); return out; };
  assert.deepEqual(run(true), []); assert.deepEqual(run(false), ["set_beer_type alkfri"]);
});

/* ---------- my button ---------- */
test("who wins: driver > my button > my beer > ÖL!", () => {
  const w = world(), M = w.W.MAINKIND; assert.equal(M.active(), "ol"); assert.equal(M.face(), null, "nothing chosen = ÖL!, nothing changes");
  w.W.MYBEER = { current: () => ({ t: "ipa" }), sync() {}, clear() {} }; assert.equal(M.face(), null);
  w.W.MYBEER.current = () => ({ t: "alkfri" }); assert.equal(M.active(), "ol0", "my beer now is alcohol-free: a press is not alcohol"); assert.equal(M.face().word, null, "its own name stays");
  for (const [k, word] of [["cider", "CIDER!"], ["vin", "VIN!"], ["drink", "DRINK!"], ["ol0", "0,0!"], ["lask", "LÄSK!"]]) { M.choose(k); assert.equal(M.face().word, word); assert.equal(w.btn.at["data-mk"], k); assert.ok(M.owns()); }
  w.W.SKJUTS = { driving: () => true }; assert.equal(M.face(), null, "LÄSK! of the driver (js/lask.js) wins"); const t0 = w.ticks; M.paint(); assert.equal(w.btn.at["data-mk"], undefined); assert.equal(w.ticks, t0 + 1, "word, name and clock come with the look"); M.paint(); assert.equal(w.ticks, t0 + 1, "no work when nothing changed");
  w.W.SKJUTS = null; M.choose("ol"); assert.equal(w.ls["olnu.mainkind"], undefined); assert.equal(M.owns(), false);
});
test("CIDER!: one press = one cider, no beer; 'Ångra' stands on the big button; then the pause answers, it logs nothing", async () => {
  const w = world(); w.W.MAINKIND.choose("cider"); assert.equal(await w.press(), true, "app-beer.js never sees the press"); assert.equal(w.pressed, 1, "the same feeling as ÖL!"); await w.go(1000);
  assert.ok(w.W.MAINKIND.face().undo); assert.equal(w.W.MAINKIND.face().undo.the, "cidern"); assert.equal(w.W.DRINKS.undoOf("annat"), null); await w.go(5000); assert.equal(w.n("post_other_v2"), 1); assert.equal(w.n("post_beer_v2"), 0);
  assert.ok(w.W.MAINKIND.face().left > 590000); await w.press(); assert.match(w.toasts.at(-1), /^Paus till \d\d:\d\d\./); await w.go(8000); assert.equal(w.n("post_other_v2"), 1);
});
test("one press = one tick: the iPhone switch over the round buttons ticks by itself, so our code does not tick too; a tile in the sheet does", async () => {
  for (const ios of [false, true]) {
    const w = world(); let n = 0; w.W.U.isIOS = () => ios; w.W.FX.vibrate = () => { n++; }; const ticks = async (f) => { n = 0; await f(); return n; }, own = ios ? 0 : 1;
    w.W.MAINKIND.choose("ol0"); assert.equal(await ticks(() => w.press()), own, "0,0!"); await w.go(30000); w.W.MAINKIND.choose("cider"); await w.press(); await w.go(1000); assert.equal(await ticks(() => w.press()), own, "Ångra"); await w.go(1000);
    w.btn.classList.add("cooldown"); w.beerLeft = 300000; assert.equal(await ticks(() => w.press()), own, "the pause"); w.btn.classList.remove("cooldown"); await w.go(30000); assert.equal(await ticks(() => { w.W.DRINKS.choose("vatten"); }), 1, "a tile");
  }
});
test("our own code presses the button for a beer ('ÖL!' on the group page): that stays a beer", () => {
  const w = world(); w.W.MAINKIND.choose("cider"); const e = { target: w.btn, isTrusted: false, stopImmediatePropagation() { this.stopped = true; } }; w.click(e); assert.ok(!e.stopped); assert.equal(w.W.DRINKS.held(), 0);
});
test("a beer right after a cider: the cider goes out at once, both count", async () => {
  const w = world({ beers: 1 }); w.W.DRINKS.take("cider"); await w.go(1000); w.PN.s.busy = true; w.W.DRINKS.flush(); await w.go(100); assert.equal(w.n("post_other_v2"), 1); assert.deepEqual(w.count, ["early 2"], "the number belongs to the beer now"); assert.equal(w.W.DRINKS.undo(), false);
});
test("0,0! and LÄSK!: no pause, never alcohol, and only I see them: no place is read, no check-in, the request has only the kind", async () => {
  for (const [k, sent] of [["ol0", "lask"], ["lask", "lask"]]) {
    const w = world(); let asked = 0; w.W.PN.askWhere = w.W.PN.getPosition = () => { asked++; return Promise.resolve(null); }; w.W.MAINKIND.choose(k); await w.press(); await w.go(30000);
    assert.equal(JSON.stringify(w.calls.filter((c) => c[0] !== "my_soft_tonight")), JSON.stringify([["post_soft", { p_kind: sent }]])); assert.equal(asked, 0); assert.equal(w.checkins.length, 0); assert.deepEqual(w.count, []); assert.equal(w.W.MAINKIND.face().left, 0);
    await w.press(); await w.go(30000); assert.equal(w.n("post_soft"), 2, "no 10-minute pause");
  }
});
test("the question about the word on the button comes after 3 of the same kind, 2 times at most; water and shots do not ask", () => {
  const o = world().W.MAINKIND._offer, c = (x) => ({ c: x });
  assert.equal(o(c({ cider: 2 }), 0, "ol"), ""); assert.equal(o(c({ cider: 3 }), 0, "ol"), "cider"); assert.equal(o(c({ cider: 3, vin: 5 }), 1, "ol"), "vin"); assert.equal(o(c({ cider: 9 }), 2, "ol"), "", "shown 2 times at most"); assert.equal(o(c({ cider: 9 }), 0, "vin"), "", "I chose already"); assert.equal(o(c({ vatten: 9, shot: 9 }), 0, "ol"), "");
});
test("the sheet: my last choice first, then equal tiles; my own use orders them; beer is a tile when my button is not beer", async () => {
  const w = world({ ls: { "olnu.kinds": JSON.stringify({ c: { shot: 4, cider: 1 }, last: "vatten", at: Date.parse("2026-11-13T19:00:00Z") }) } }); w.W.DRINKS.open();
  const ks = (q) => w.sheet.querySelectorAll(q).map((b) => b.at["data-kind"] || b.at["data-soft"] || b.at["data-last"]);
  assert.equal(w.title, "Annan dryck"); assert.deepEqual(ks(".dk-last"), ["vatten"]); assert.deepEqual(ks("[data-soft]"), ["ol0", "vatten", "lask"]); assert.deepEqual(ks("[data-kind]").slice(0, 3), ["shot", "cider", "vin"]); assert.equal(ks("[data-kind]").length, 9);
  w.W.MAINKIND.choose("cider"); w.W.DRINKS.open(); assert.deepEqual(ks("[data-kind]").slice(0, 3), ["ol", "shot", "vin"]); w.sheet.querySelector('[data-kind="ol"]').click(); assert.equal(w.beer, 1);
  const p = world({ ls: { "olnu.otherCd": String(Date.parse("2026-11-13T20:06:20Z")), "olnu.kinds": JSON.stringify({ c: {}, last: "vin", at: Date.parse("2026-11-13T19:00:00Z") }) } }); p.W.DRINKS.open();
  assert.ok(p.sheet.querySelectorAll("[data-kind]").every((b) => b.disabled), "alcohol waits"); assert.ok(p.sheet.querySelectorAll("[data-soft]").every((b) => !b.disabled), "water works"); assert.match(p.sheet.textContent, /Paus\. 6:20 kvar\./); assert.equal(p.sheet.querySelectorAll(".dk-last").length, 0);
});

test("the tile 'Öl' waits for the beer's own pause and says how long; the other tiles do not wait for it", async () => {
  const w = world(); w.W.MAINKIND.choose("cider"); w.beerLeft = 250000; w.W.DRINKS.open(); const ol = w.sheet.querySelector('[data-kind="ol"]'), cider = w.sheet.querySelector('[data-kind="vin"]');
  assert.equal(ol.disabled, true); assert.match(ol.textContent, /Öl · 4:10$/); assert.ok(!cider.disabled); w.beerLeft = 0; await w.go(1100); assert.equal(ol.disabled, false); assert.match(ol.textContent, /Öl$/);
});
test("the tile 'Öl' keeps its beer glass: js/pnui.js draws every [data-kind] chip again with PNI.kind (it became a plus)", () => {
  const w = world(), I = { beer: ["b"], "k-annat": ["+"] }, KIND = { annat: "k-annat", cider: "k-cider" }, seen = []; w.W.PNI = { _I: I, KIND, kind: (k) => { seen.push(k); return KIND[k] || KIND.annat; }, svg: (n) => n };
  assert.equal(w.W.DRINKS.icon("ol"), "beer"); assert.equal(w.W.PNI.kind("ol"), "beer", "the second pass too"); assert.equal(w.W.DRINKS.icon("ol0"), "k-ol0");
});

/* ---------- the pause ---------- */
test("a tap on the clock: one line with the time in it and water as its button; no drink is logged", async () => {
  const w = world(); w.btn.classList.add("cooldown"); w.beerLeft = 462000; assert.equal(await w.press(), true); assert.equal(w.toasts.length, 1); assert.match(w.toasts[0], /^Paus till 20:07\./); assert.equal(w.last.id, "wait"); assert.equal(w.last.action.label, "Ett glas vatten");
  await w.press(); assert.equal(w.last.id, "wait", "a new tap = the same line again"); await w.go(3000); assert.equal(w.calls.length, 0);
  w.last.action.fn(); assert.equal(w.toasts.at(-1), "Vatten loggat · 1 glas ikväll"); await w.go(6000); assert.deepEqual(w.calls.map((c) => c[0]), ["post_soft"]);
});
test("water pours into the glass of this pause only, and goes with 'Ångra'", async () => {
  const w = world(), full = 600000, paint = (left) => w.W.WATERGLASS.paint(w.btn, left, full), on = () => w.btn.classList.contains("wg-on");
  paint(400000); assert.equal(on(), false); w.W.DRINKS.soft("vatten"); paint(399000); assert.equal(on(), true); assert.equal(w.btn.querySelector(".wg").at["data-n"], "1"); w.last.action.fn(); paint(398000); assert.equal(on(), false);
  await w.go(30000); w.W.DRINKS.soft("vatten"); paint(300000); assert.equal(on(), true); paint(0); assert.equal(on(), false); await w.go(700000); paint(590000); assert.equal(on(), false, "a new pause starts with my drink only");
});
test("finger down in the pause, up after it = nothing (water or a clock can never become a beer)", async () => {
  const w = world(); w.btn.classList.add("cooldown"); w.beerLeft = 300; w.down(); w.btn.classList.remove("cooldown"); assert.equal(await w.press(false), true); assert.equal(w.toasts.length, 0); assert.equal(await w.press(), false, "the next press is a normal ÖL!");
});
test("the big button: the glass fills up with the timer, the pause is not a dead button, no foam at its end (store and web)", () => {
  const s = rd("js/app-beer.js"), f = functionSource(s, "tickCooldown"); assert.doesNotMatch(s, /pintSpill|ready-pop|"spill"/); assert.match(f, /setProperty\("--fill", fillAt\(left\)\)/);
  const at = new Function("U", functionSource(s, "fillAt") + "; return fillAt;")({ COOLDOWN_MS: 600000 });   // owner 2 Jan 2027: "I like it when it fills up gradually with the timer"
  assert.deepEqual([at(600000), at(450000), at(300000), at(30000), at(0), at(700000)], ["14.0%", "33.5%", "53.0%", "88.1%", "92.0%", "14.0%"]); assert.doesNotMatch(f, /btnEl\.disabled = true;\s*\n\s*setLabel\(timeHTML/); assert.match(functionSource(s, "setBusy"), /b\.disabled = v;/);
});

/* ---------- words ---------- */
test("no text about an other drink says 'sidospår', jokes about it, or calls for a next beer", () => {
  for (const lang of ["sv", "en"]) {
    const w = world({ lang }), all = []; const walk = (v) => { if (typeof v === "string") all.push(v); else if (typeof v === "function") all.push(String(v("3", "cider"))); else if (v && typeof v === "object") Object.values(v).forEach(walk); };
    walk(w.STR[lang]); w.W.DRINKS.news.forEach((n) => all.push(n.f({ name: "Lisa", drink: "cider", stad: "Ludvika" }))); assert.ok(all.length > 30, String(all.length));
    for (const s of all) assert.doesNotMatch(s, /sidosp|side track|ölgud|beer god|svik|betray|nästa|next|pirat|på riktigt|really\?/i, s);
  }
  for (const f of ["js/i18n.js", "js/after-content.js", "js/medals.js"]) assert.doesNotMatch(rd(f), /otherToasts: DIALEKT|side\.toast|DRINK_LINES|"Sidospår", "D(u|rack)/, f);
  assert.equal(fs.existsSync(path.join(DOCS, "js/drink-lines.js")), false); assert.doesNotMatch(rd("js/news.js"), /add\("(me|anon)?[sS]idetrack/);
});
test("no text says ÖL! about a night or a button that is not ÖL!: the driver rule after a cider, and my beer while the button says CIDER!", () => {
  const w = world(), said = []; w.W.DIALEKT = { register: (l, p) => said.push(l, p["ride.drunk"]) }; w.W.PN.s.meState.other_count = 0; w.W.DRINKS.onPoll(); assert.equal(said.length, 0, "only beers tonight: the old words are true"); w.W.PN.s.meState.other_count = 1; w.W.DRINKS.onPoll(); w.W.DRINKS.onPoll(); assert.deepEqual(said, ["sv-neutral", "Du har loggat alkohol ikväll. Kör inte bil."]);
  for (const [own, want] of [[false, /ÖL!-knappen visar nu BLANC/], [true, /Sparat som din öl nu/]]) { const out = []; const f = vm.runInNewContext("(" + functionSource(rd("js/beerlib-pages.js"), "nowTap") + ")", { W: { MYBEER: { current: () => null, pick: () => ({ look: { sn: "BLANC" } }) }, MAINKIND: { owns: () => own } }, B: { _kind: () => "", lookOf: () => null }, H: { toast: (s) => out.push(s) }, tl: (s) => s }); f({ id: 1, name: "x" }); assert.match(out[0], want); }
  assert.match(functionSource(rd("js/beeradd.js"), "pick"), /MAINKIND\.owns\(\)/);
});
test("the number of a night with cider is 'Dryck nr 5', not 'Öl nr 5'", () => {
  const src = rd("js/app-beer.js"), f = (o) => vm.runInNewContext("(" + functionSource(src, "levelToast") + ")", { tl: (s) => s, othersNow: () => o }); assert.equal(f(0)(5), "Öl nr 5 ikväll"); assert.equal(f(2)(5), "Dryck nr 5 ikväll");
});
test("the colour of my button wins over every season look and my beer (Christmas painted CIDER! red, dark on red)", () => {
  const ids = (sel) => (sel.match(/#[\w-]+/g) || []).length, paints = (css) => [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /background[^;]*!important/.test(m[2])).flatMap((m) => m[1].split(/,(?![^(]*\))/)).map((x) => x.trim()).filter((x) => /#btn-beer(?![\w-])[^ >]*$/.test(x));
  const mine = paints(rd("drinks.css")), others = ["season.css", "mybeer.css", "beerui.css"].flatMap((f) => paints(rd(f))); assert.ok(mine.length >= 3 && others.length >= 3, mine.length + " " + others.length);
  assert.ok(Math.min(...mine.map(ids)) > Math.max(...others.map(ids)), JSON.stringify({ mine, others }));
});
test("the words on the button can be read: ink on the body and on the light spot >= 4.5:1, body >= 7:1 (docs/drinks.css)", () => {
  const css = rd("drinks.css"), hex = (n) => css.match(new RegExp(n + ":(#[0-9A-F]{6})", "i"))[1], lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  for (const k of ["cider", "vin", "drink", "ol0", "lask"]) { assert.ok(ratio(hex(`--mk-${k}-ink`), hex(`--mk-${k}-2`)) >= 7, k + " " + ratio(hex(`--mk-${k}-ink`), hex(`--mk-${k}-2`))); assert.ok(ratio(hex(`--mk-${k}-ink`), hex(`--mk-${k}-1`)) >= 4.5, k + " light"); }
});
