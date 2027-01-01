// lane offline (1 Jan 2027): a failed load is never "empty", and every wait ends (docs/js/pnfill.js). Node only, the real file, a clock
// that the test moves. The eleven places in the app are checked with real sheets in tests/e2e/offline-pw.js (part "empty").
import test from "node:test"; import assert from "node:assert/strict"; import vm from "node:vm"; import fs from "node:fs"; import { fileURLToPath } from "node:url"; import { makeWin } from "./minidom.mjs";
const DOCS = fileURLToPath(new URL("../../docs/", import.meta.url)), src = (f) => fs.readFileSync(DOCS + f, "utf8");
function world(opt = {}) {
  let t = Date.parse("2027-01-08T20:40:00Z"), q = [], id = 0;
  class FD extends Date { constructor(...a) { a.length ? super(...a) : super(t); } static now() { return t; } }
  const w = makeWin({ I18N: { lang: opt.lang || "sv" }, Date: FD, setTimeout: (f, ms) => { q.push({ id: ++id, at: t + (ms || 0), f }); return id; }, clearTimeout: (i) => { q = q.filter((x) => x.id !== i); } });
  w.navigator.onLine = opt.online !== false; const dl = w.document._l; w.docFire = (e) => (dl[e] || []).forEach((f) => f({}));
  w.flushMicro = async () => { for (let i = 0; i < 25; i++) await Promise.resolve(); };
  w.tick = async (ms) => { const end = t + ms; await w.flushMicro(); for (;;) { const n = q.filter((x) => x.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0]; if (!n) break; q = q.filter((x) => x !== n); t = Math.max(t, n.at); n.f(); await w.flushMicro(); } t = end; await w.flushMicro(); };
  w.timers = () => q.length; vm.runInContext(src("js/pnfill.js"), vm.createContext(w)); return w;
}
const ok = (d) => ({ data: d, error: null, status: 200 }), dead = { data: null, error: { message: "timeout" } }, after = (ms, v) => (w) => new Promise((r) => w.setTimeout(() => r(v), ms));
function list(w, answers, extra = {}) {
  const box = w.document.createElement(extra.tag || "div"); w.document.body.appendChild(box); let calls = 0;
  const h = w.PN.fill(box, Object.assign({ what: ["eventen", "the events"], rows: 3, isEmpty: (d) => !d.length, none: { t: ["Inga event ikväll", "No events tonight"] }, draw: (d, b) => { b.textContent = "LISTA:" + d.join(","); },
    get: () => { const a = answers[Math.min(calls++, answers.length - 1)]; return typeof a === "function" ? a(w) : Promise.resolve(a); } }, extra));
  return { box, h, calls: () => calls, text: () => box.textContent, rows: () => !!box.querySelector(".pn-st-rows"), btn: () => box.querySelector("button") };
}

test("a failed answer is never drawn as empty", async () => { const w = world(), l = list(w, [dead]); await w.tick(30000); assert.doesNotMatch(l.text(), /Inga event/); assert.match(l.text(), /Dåligt nätEventen kom inte fram\.Försök igen/); });
test("an empty answer is drawn as empty", async () => { const w = world(), l = list(w, [ok([])]); await w.tick(50); assert.match(l.text(), /Inga event ikväll/); assert.equal(l.btn(), null); });
test("a fast answer shows no grey rows; a slow one: rows at 0.3 s, words at 4 s, then the list", async () => {
  let w = world(), seen = false, l = list(w, [after(200, ok(["Quiz"]))]); for (let i = 0; i < 30; i++) { await w.tick(20); seen = seen || l.rows(); } assert.equal(seen, false); assert.match(l.text(), /LISTA:Quiz/);
  w = world(); l = list(w, [after(6000, ok(["Quiz"]))]); await w.tick(250); assert.equal(l.rows(), false); await w.tick(100); assert.equal(l.rows(), true); assert.equal(l.text(), ""); await w.tick(4000); assert.match(l.text(), /Det tar lite tid/); await w.tick(2000); assert.equal(l.text(), "LISTA:Quiz");
});
test("every wait ends: after 12 s words and a button; an answer after 14 s is still drawn; a server that never answers too", async () => {
  let w = world(), l = list(w, [after(14000, ok(["Quiz"]))]); await w.tick(12100); assert.match(l.text(), /Dåligt nät/); assert.ok(l.btn()); await w.tick(3000); assert.equal(l.text(), "LISTA:Quiz");
  w = world(); l = list(w, [() => new Promise(() => {})]); await w.tick(15000); assert.ok(l.btn()); assert.doesNotMatch(l.text(), /…$/);
});
test("two quiet tries heal a blip; a busy server gets ONE call, a server fault two", async () => {
  let w = world(), l = list(w, [dead, dead, ok(["Quiz"])]), bad = false; for (let i = 0; i < 60; i++) { await w.tick(100); bad = bad || /Dåligt|Kunde/.test(l.text()); } assert.equal(l.calls(), 3); assert.equal(bad, false); assert.match(l.text(), /LISTA/);
  w = world(); l = list(w, [{ data: null, status: 503, error: { code: "PGRST003", message: "timed out acquiring connection" } }]); await w.tick(30000); assert.equal(l.calls(), 1); assert.match(l.text(), /Servern är seg just nuFelet är hos oss/);
  w = world(); l = list(w, [{ data: null, status: 500, error: { code: "42703", message: "column does not exist" } }]); await w.tick(30000); assert.equal(l.calls(), 2); assert.match(l.text(), /Kunde inte hämta eventenFelet är hos oss, inte hos dig/);
});
test("the button asks again; the net comes back = it asks by itself", async () => {
  let w = world(), l = list(w, [dead, dead, dead, ok(["Quiz"])]); await w.tick(20000); l.btn().click(); await w.tick(50); assert.equal(l.calls(), 4); assert.match(l.text(), /LISTA/);
  w = world({ online: false }); l = list(w, [dead, dead, dead, ok(["Quiz"])]); await w.tick(20000); assert.match(l.text(), /Inget nätVi hämtar eventen när du har nät igen\./); w.navigator.onLine = true; w.docFire("pn:net"); await w.tick(1000); assert.match(l.text(), /LISTA/);
});
test("the sheet is closed: no more calls, no timers", async () => { const w = world(), l = list(w, [dead]); await w.tick(600); l.box.remove(); await w.tick(60000); w.docFire("pn:net"); await w.tick(5000); assert.ok(l.calls() <= 2); assert.equal(w.timers(), 0); });
test("a function that this server does not have: the part goes away", async () => { const w = world(); let hid = 0; const l = list(w, [{ data: null, error: { code: "PGRST202", message: "Could not find the function" } }], { hide: () => { hid++; } }); await w.tick(5000); assert.equal(hid, 1); assert.equal(l.calls(), 1); });
test("bad(): the last answer of a call decides; a missing function is not a fault", async () => {
  const w = world(), F = w.PN.fill; assert.equal(F.bad("my_inbox"), null); await F.watch("my_inbox", Promise.resolve(dead)); await w.flushMicro(); assert.equal(F.bad("x", "my_inbox"), dead); await F.watch("my_inbox", Promise.resolve(ok([]))); await w.flushMicro(); assert.equal(F.bad("my_inbox"), null);
  F.watch("old_fn", Promise.resolve({ error: { code: "PGRST202", message: "Could not find the function" } })); await w.flushMicro(); assert.equal(F.bad("old_fn"), null);
});
test("empty(): the fault with a button, else the empty text; in a <ul> it is a <li>; the fault heals by itself", async () => {
  const w = world(), F = w.PN.fill, box = w.document.createElement("ul"); w.document.body.appendChild(box); const none = () => { const n = w.document.createElement("li"); n.textContent = "Inga vänner än."; return n; }; let asked = 0;
  F.empty(box, ["friend_list"], { what: ["vännerna", "your friends"], fn: () => { asked++; } }, none); assert.equal(box.textContent, "Inga vänner än.");
  F.watch("friend_list", Promise.resolve(dead)); await w.flushMicro(); F.empty(box, ["friend_list"], { what: ["vännerna", "your friends"], fn: () => { asked++; } }, none);
  assert.equal(box.textContent, "Dåligt nätVännerna kom inte fram.Försök igen"); assert.equal(box.children.length, 1); assert.equal(box.children[0].tagName, "LI"); assert.equal(box.children[0].getAttribute("role"), "status"); w.docFire("pn:net"); assert.equal(asked, 1); w.docFire("pn:net"); assert.equal(asked, 1, "once for each card");
});
test("kinds and words: sv and en for each state, plain, no shout, no code, no blame", () => {
  const w = world(), k = w.PN.fill.kind, e = (m, x) => Object.assign({ error: { message: m } }, x), T = w.PN.fill._T;
  assert.equal(k(e("Load failed")), "slow"); assert.equal(k(e("x", { status: 503 })), "busy"); assert.equal(k(e("slow_down")), "limit"); assert.equal(k(e("walk_not_found")), "gone"); assert.equal(k(e("not_member")), "no"); assert.equal(k(e("no_session")), "session"); assert.equal(k(ok([])), "ok");
  for (const s in T) for (const p of T[s].slice(0, 3)) if (p) { assert.equal(p.length, 2, s); for (const x of p) { assert.doesNotMatch(x, /!|oops|hoppsan|int'|PGRST|HTTP/i, x); assert.ok(x.length <= 70, x); } }
});
test("the eleven places ask before they say 'empty' or 'Laddar…'", () => {
  const at = (f, a, b) => { const s = src("js/" + f), i = s.indexOf(a); assert.ok(i >= 0, f + ": " + a); assert.ok(s.slice(Math.max(0, i - 900), i + 900).includes(b), f + ": " + b); };
  at("safety.js", 'window.PN.fill(ul, { get: function () { return rpc("my_blocks"); }', "Du har inte blockerat någon."); at("inbox.js", 'fill.empty(box, ["my_inbox"]', "emptyState);"); at("evsheet.js", '["events_near2", "events_near3"]', "emptyState);"); at("invite.js", 'fill.bad("friend_list")', "Inga vänner än. Gå med i en grupp eller");
  at("evgroup.js", '["my_past_events"]', 'tx("pastEmpty")'); at("nearplaces.js", "B.placesIn(pos.lat", "emptyInto(list, step, function"); const fl = fs.existsSync(DOCS + "js/friendlist.js"); at(fl ? "friendlist.js" : "zones.js", fl ? "if (why) {" : "X8.stale()", "Ingen av dina vänner är ute just nu.");   // lane card moved "Ute nu" to js/friendlist.js
   at("barinfo.js", "Kunde inte hämta priset.", 'L("Laddar…", "Loading…")'); at("games.js", '["game_poll"]', 'T("loading")'); at("helg.js", '["helg_state"]', 'text: "…"'); at("gang.js", '["gang_group"]', 'T("loading")');
  assert.match(src("js/app-net.js"), /PN\.fill\.watch\(name, p\)/);
});

// 1 Jan 2027, evening: "Ingen ute än" stood in Grupper although the phone had no network, and SOS was not in "Ta dig hem" when the app had started without one
test("one question for 'do we know it?': old() knows off, slow and the first wait; each place that says 'not out' asks it", () => {
  const s = src("js/friendlist.js"), i = s.indexOf("function old()"), f = s.slice(i, s.indexOf("\n  }", i) + 4); assert.ok(i > 0);
  const ask = (W, PN, onLine) => vm.runInNewContext("(function () { " + f + " return old(); })()", { W, PN, navigator: { onLine } });
  const X = (off, stale) => ({ X8: { off: () => off, stale: () => stale } }), P = (done, bad) => ({ s: { firstLoadDone: done }, fill: { bad: () => bad } });
  assert.equal(ask(X(false, false), P(true, null), true), "", "fresh pins: we know it"); assert.equal(ask(X(false, false), P(true, {}), true), "", "one bad poll after a good one is no reason to say nothing");
  assert.equal(ask(X(false, false), P(true, null), false), "off"); assert.equal(ask(X(true, false), P(true, null), true), "off"); assert.equal(ask(X(false, true), P(true, null), true), "slow");
  assert.equal(ask(X(false, false), P(false, {}), true), "slow", "the server has never answered"); assert.equal(ask(X(false, false), P(false, null), true), "wait", "the first answer is on its way");
  for (const [file, lie] of [["pnds.js", "Ingen ute än"], ["invite.js", "Int' ute"], ["near.js", "Int' ute"], ["friendcard.js", "Inte ute just nu"]]) { const t = src("js/" + file), k = t.indexOf(lie); assert.ok(k > 0, file); assert.ok(t.slice(Math.max(0, k - 420), k).includes("riendList.old()"), file + ": asks before it says '" + lie + "'"); }
});

test("SOS and the chat do not wait for my own numbers: only an old server takes them away", () => {
  const s = src("js/social.js"); assert.match(s, /function sosOn\(\) \{ return !!\(A && A\.LIVE && v7 !== false\); \}/); const i = s.indexOf("function openChat(g) {"); assert.match(s.slice(i, i + 160), /if \(v7 === false \|\|/);
});
