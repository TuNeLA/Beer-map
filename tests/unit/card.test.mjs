// lane card (1 Jan 2027): the rules of the friend card, without a browser. Files: docs/js/friendcard.js, skalfx.js, app-crowd.js.
// Run: node --test tests/unit/card.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadScript, loadFunctions, DOCS } from "./load.mjs";

const w = loadScript("js/friendcard.js", { U: { timeHM: () => "21:10", drinks: (b) => (b.beer_count | 0) + (b.other_count | 0), esc: (s) => String(s) } });
const F = w.PN.friendCard;
const plain = (o) => JSON.parse(JSON.stringify(o));
const pin = (id, name, o = {}) => Object.assign({ id, friend_name: name, lat: 60.15, lng: 15.18, precise: true, beer_count: 2, created_at: "2026-11-12T19:00:00Z" }, o);

test("who: the pin by its id; an id that is gone is NOT looked up by name (an other Erik could be out)", () => {
  const beers = [pin(1, "Erik"), pin(2, "Lisa")];
  assert.equal(F.pinOf({ pin: "2", name: "Lisa" }, beers).id, 2);
  assert.equal(F.pinOf({ pin: "99", name: "Erik" }, beers), null);
});
test("who: by name only when exactly one live friend has it (two friends called Erik = no guess)", () => {
  assert.equal(F.pinOf({ key: "k1", name: " lisa " }, [pin(1, "Erik"), pin(2, "Lisa")]).id, 2);
  assert.equal(F.pinOf({ key: "k1", name: "Erik" }, [pin(1, "Erik"), pin(3, "Erik")]), null);
  assert.equal(F.pinOf({ key: "k1", name: "Erik", live: false }, [pin(1, "Erik")]), null, "the row says this Erik is not out");
});
test("who: a stranger with my friend's name never shows my friend's place (a chat, a friend request, an other group)", () => {
  const ida = [pin(1, "Ida", { shared_groups: [{ id: "g1", name: "A" }] })];
  assert.equal(F.pinOf({ g: { id: "d9", dm: true }, name: "Ida", noMsg: true, live: true }, ida), null, "a chat with an other Ida");
  assert.equal(F.pinOf({ fid: 5, name: "Ida" }, ida), null, "a friend request from an other Ida");
  assert.equal(F.pinOf({ g: { id: "g2" }, k: "x", name: "Ida" }, ida), null, "Ida in a group that my friend Ida is not in");
  assert.equal(F.pinOf({ g: { id: "g1" }, k: "x", name: "Ida" }, ida).id, 1, "the group we share");
  assert.equal(F.pinOf({ g: { id: "d1", dm: true }, friends: true, name: "Ida", noMsg: true }, ida).id, 1, "the chat with my friend Ida");
  assert.equal(F.ciOf({ fid: 5, name: "Ida" }, [{ name: "Ida", is_friend: true, bar_name: "X" }]), null);
});
test("who: never my own pin, a demo pin or a stranger", () => {
  assert.equal(F.pinOf({ pin: "1", name: "Anton" }, [pin(1, null, { is_mine: true })]), null);
  assert.equal(F.pinOf({ pin: "1", name: "Erik" }, [pin(1, "Erik", { _demo: true })]), null);
  assert.equal(F.pinOf({ pin: "1" }, [pin(1, null)]), null);
  assert.equal(F.pinOf({ is_me: true, name: "Erik" }, [pin(1, "Erik")]), null);
});
test("what: a friend at a bar gets Skål, Jag kommer, Skriv", () => {
  assert.deepEqual(plain(F.plan({ pin: true, precise: true, n: 2, write: true })), { kind: "out", main: "skal", come: true, write: true });
  assert.equal(F.plan({ pin: true, precise: true, skaled: true, write: true }).main, "skaled");
});
test("what: only the area is known = no 'Jag kommer' (where to?)", () => {
  const p = F.plan({ pin: true, precise: false, n: 1, write: true });
  assert.equal(p.come, false); assert.equal(p.main, "skal"); assert.equal(p.write, true);
});
test("what: 10 drinks or more = no Skål, 'Hör av dig' (care)", () => {
  assert.equal(F.plan({ pin: true, precise: true, n: 9, write: true }).main, "skal");
  const p = F.plan({ pin: true, precise: true, n: 10, write: true });
  assert.equal(p.main, "check"); assert.equal(p.write, false, "not two chat buttons"); assert.equal(p.care, true, "the card offers 'Jag kollar läget'");
});
test("what: at home or not out = no Skål and no 'Jag kommer'", () => {
  for (const s of [{ home: true, pin: true, precise: true, write: true }, { write: true }]) { const p = F.plan(s); assert.equal(p.main, "write"); assert.equal(p.come, false); }
  assert.equal(F.plan({}).main, null, "a stranger with no chat: no button at all");
});
// polish2 (2 Jan 2027, an independent reader: "the friend who drives us home gets the poorest card"): she had only "Skriv"
test("what: a friend who only checked in (she drives) gets a greeting without a glass, 'Jag kommer' and 'Skriv'", () => {
  assert.deepEqual(plain(F.plan({ ci: true, write: true })), { kind: "ci", main: "greet", come: true, write: true });
  assert.deepEqual(plain(F.plan({ ci: true, write: false })), { kind: "ci", main: null, come: false, write: false }, "no chat possible: no button that fails");
});
test("where: a rough pin never names a bar; the line says only the town", () => {
  w.BARS = { assign: () => ({ perBar: { b1: { bar: { id: "b1", name: "La Parma" } } } }), describe: () => ({ kind: "town", name: "Ludvika" }) };
  assert.equal(F.lineOf(pin(1, "Maja", { precise: false }), null).place, "Ute i Ludvika");
  assert.deepEqual(plain(F.lineOf(pin(1, "Maja"), null)), { place: "La Parma", since: "ute sedan 21:10", exact: true });
  w.PN.s = { beers: [], checkins: [{ name: "Maja", is_friend: true, bar_name: "La Parma", created_at: "x" }] };
  assert.equal(F.lineOf(pin(1, "Maja"), null).since, "där sedan 21:10", "checked in there: the time is about the place");
  assert.equal(F.lineOf(pin(1, "Maja", { precise: false }), null).place, "Ute i Ludvika", "a rough pin: not even the check-in bar");
  w.PN.s = undefined;
});
test("where: a check-in counts only where the pin stands now (Maja has gone on from La Parma to Pitchers)", () => {
  w.BARS = { assign: () => ({ perBar: { b2: { bar: { id: "b2", name: "Pitchers" } } } }), describe: () => null };
  w.PN.s = { beers: [], checkins: [{ name: "Maja", is_friend: true, bar_name: "La Parma", lat: 60.1535, lng: 15.18, created_at: "2026-11-12T19:00:00Z" }] };
  assert.deepEqual(plain(F.lineOf(pin(1, "Maja"), null)), { place: "Pitchers", since: "ute sedan 21:10", exact: true }, "390 m away: the old bar says nothing");
  w.PN.s.checkins.push({ name: "Maja", is_friend: true, bar_name: "Pitchers", lat: 60.1501, lng: 15.18, created_at: "2026-11-12T20:00:00Z" });
  assert.deepEqual(plain(F.lineOf(pin(1, "Maja"), null)), { place: "Pitchers", since: "där sedan 21:10", exact: true });
  w.PN.s = undefined;
});
test("since when: with lane people's PN.since its words stand in the card too (one answer in the whole app)", () => {
  w.BARS = { assign: () => ({ perBar: { b1: { bar: { id: "b1", name: "La Parma Pub & Restaurang" } } } }), describe: () => ({ kind: "town", name: "Ludvika" }) };
  const got = []; let say = (x, p) => p + " · sen 21:35"; w.PN.since = { list: (x, p) => { got.push(x.name); return say(x, p); } };
  assert.deepEqual(plain(F.lineOf(pin(1, "Maja"), null)), { place: "La Parma", since: "sen 21:35", exact: true }); assert.equal(got[0], "Maja");
  say = () => "ungefär här · ute sen 19:10"; assert.deepEqual(plain(F.lineOf(pin(1, "Maja", { precise: false }), null)), { place: "Ute i Ludvika", since: "sen 19:10", exact: false });
  say = (x, p) => p; assert.equal(F.lineOf(pin(1, "Maja"), null).since, "", "no valid time = no text");
  w.PN.since = undefined;
});
test("where: a rough place is never shown closer than the town", () => {
  assert.equal(F.zoomFor({}, 17, false), 13.5); assert.equal(F.zoomFor({}, 8, false), 11.5);
  assert.equal(F.zoomFor({}, 12, true), 15); assert.equal(F.zoomFor({}, 16.3, true), 16.3);
});
test("the next friend: the same bar first, then the nearest, then the newest", () => {
  const a = pin(1, "Lisa"), b = pin(2, "Oskar"), c = pin(3, "Ida", { lat: 60.16 }), d = pin(4, "Robban", { lat: 60.155 }), bar = (x) => (x.id < 3 ? "parma" : "");
  assert.deepEqual(plain(F.order([c, d, b, a], a, bar).map((x) => x.friend_name)), ["Lisa", "Oskar", "Robban", "Ida"]);
});
test("'Jag kommer': the words say only what is true (F1: it said 'vet att du kommer' also when no push was sent)", () => {
  assert.match(F.comeText({ sent: 1 }, null, "Lisa").text, /^Lisa vet att du kommer$/);
  assert.match(F.comeText({ sent: 2 }, null, "Lisa", "ca 8 min promenad").text, /vet att du kommer · ca 8 min promenad/);
  for (const d of [{ sent: 0, failed: 0, reason: "no_subs" }, { sent: 0, failed: 1 }, { sent: 0 }]) { const t = F.comeText(d, null, "Lisa"); assert.equal(t.ok, false); assert.doesNotMatch(t.text, /vet att du kommer/); assert.match(t.text, /Skriv i stället/); }
  assert.match(F.comeText({ sent: 0, reason: "already_sent" }, null, "Lisa").text, /vet redan/);
  assert.match(F.comeText({ sent: 0, reason: "no_beer" }, null, "Lisa").text, /inte ute längre/);
  assert.match(F.comeText(null, { message: "timeout" }, "Lisa").text, /Försök igen/);
});
test("the bar name: a list of kinds after the name goes, the name itself never", () => {
  assert.equal(F.shortBar("La Parma Pub & Restaurang"), "La Parma"); assert.equal(F.shortBar("Lobbybaren (Grand Hotel Elektra)"), "Lobbybaren");
  for (const n of ["Pitchers", "The Bar", "Öl & Mat", "Kök & Bar Nobel", "Bar Nobel", "Grekiska Grill & Bar", "Bar & Kök"]) assert.equal(F.shortBar(n), n);
});

const fx = loadScript("js/skalfx.js").PN.skalfx;
test("the character that raises the glass is still me: only eyes, brows, mouth and hand change", () => {
  const me = { v: 3, sk: 2, ey: 0, br: 6, mt: 0, hr: 3, hw: 4, gl: 3, fh: 2, hi: 6, bg: 5 };
  for (const k of Object.keys(fx.MOOD)) { const s = fx.mood(me, k); for (const p of Object.keys(me)) if (!["ey", "br", "mt", "hi"].includes(p)) assert.equal(s[p], me[p], k + "." + p); }
  assert.equal(me.ey, 0, "the saved character itself is not changed");
});
test("each mood uses parts that exist in the avatar maker", () => {
  const src = fs.readFileSync(path.join(DOCS, "js/avatar.js"), "utf8"), N = {};
  for (const k of ["ey", "br", "mt", "hi"]) { const i = src.indexOf("    " + k + ": [["), body = src.slice(i + 6 + k.length, src.indexOf("]],", i) + 2); N[k] = (0, eval)(body.trim().replace(/,$/, "")).length; }
  for (const [m, o] of Object.entries(fx.MOOD)) for (const [k, v] of Object.entries(o)) assert.ok(v >= 0 && v < N[k], m + "." + k + " = " + v + " of " + N[k]);
});
test("the glass: my own drink, else a pint; the driver has water; a store build has no glass", () => {
  assert.equal(fx.glassOf({ hi: 6 }, false, false), 6); assert.equal(fx.glassOf({ hi: 5 }, false, false), 1, "a guitar is not a glass");
  assert.equal(fx.glassOf({ hi: 6 }, true, false), 16); assert.equal(fx.glassOf({ hi: 6 }, false, true), 0);
});

/* ---------- skalSend: at once, and back ---------- */
function crowd(answer, o = {}) {
  const ev = [], b = pin(7, "Lisa", { skal_count: 1 }), log = [];
  const btn = { attrs: {}, innerHTML: "Skål", disabled: false, classList: { contains: () => false, toggle() {} }, hasAttribute(k) { return k in this.attrs; }, getAttribute(k) { return this.attrs[k]; }, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; }, set textContent(v) { this.innerHTML = v; } };
  const scope = { document: { querySelectorAll: () => [btn], dispatchEvent: (e) => { ev.push(e.detail); } }, CustomEvent: function (t, x) { this.detail = x.detail; }, navigator: { onLine: o.onLine !== false }, window: { FX: { sound: { clink: () => log.push("clink") }, vibrate: () => log.push("buzz"), store: () => !!o.store } },
    PN: { s: { authed: o.authed !== false, beers: [b] }, LIVE: true }, U: { errCode: (e) => (e && e.message) || "" }, mySkals: {}, SKAL_WAIT: 300, setInterval, clearInterval, Date, Promise, Math, String, Object,
    skalCount: (x) => x.skal_count | 0, t: (k, n) => k + ":" + n, tl: (s) => s, parseData: (d) => d, beerById: (id) => (String(id) === "7" ? b : null), refresh: () => { log.push("refresh"); }, skalCall: () => { log.push("call"); return answer(); } };
  const f = loadFunctions(["careFor", "skalPaint", "canSend", "whenSend", "skalSend", "skalFeel", "skalText"], scope);
  return { f, b, btn, ev, log, scope };
}
test("skål: 'Skålat' stands in the same moment as the tap, before the server answers", async () => {
  let done; const c = crowd(() => new Promise((r) => { done = r; }));
  const p = c.f.skalSend(c.b, { calm: true });
  assert.equal(c.b.i_skaled, true); assert.equal(c.btn.disabled, true); assert.equal(c.btn.innerHTML, "skaled:2"); assert.deepEqual(plain(c.ev), [{ id: "7", on: true, n: 2 }]); assert.ok(c.log.includes("clink"));
  await null; await null; done({ data: { skal_count: 5 } }); const r = await p; assert.equal(r.ok, true); assert.equal(c.b.skal_count, 5);
});
test("skål: the server's no takes it back (button, count, event) and says why", async () => {
  const c = crowd(() => Promise.resolve({ error: { message: "timeout" } })), r = await c.f.skalSend(c.b, {});
  assert.equal(r.ok, false); assert.equal(r.why, "net"); assert.equal(c.b.i_skaled, false); assert.equal(c.b.skal_count, 1); assert.equal(c.btn.innerHTML, "Skål"); assert.equal(c.btn.disabled, false);
  assert.deepEqual(plain(c.ev.map((e) => e.on)), [true, false]); assert.match(c.f.skalText(r), /Försök igen/);
  assert.equal((await crowd(() => Promise.resolve({ error: { message: "beer_not_found" } })).f.skalSend(pin(7, "Lisa"), {})).why, "gone");
  const rej = crowd(() => Promise.reject(new Error("x"))); assert.equal((await rej.f.skalSend(rej.b, {})).ok, false, "a rejected call never escapes");
});
test("skål: one tap = one call, also when the finger taps three times", async () => {
  const c = crowd(() => Promise.resolve({ data: { skal_count: 2 } })); await Promise.all([c.f.skalSend(c.b, {}), c.f.skalSend(c.b, {}), c.f.skalSend(c.b, {})]);
  assert.equal(c.log.filter((x) => x === "call").length, 1);
});
test("skål: no network = it does not say 'Skålat'; it waits, then says that it was not sent", async () => {
  const c = crowd(() => Promise.resolve({ data: {} }), { onLine: false }); let w0 = 0;
  const r = await c.f.skalSend(c.b, { wait: () => { w0++; } });
  assert.equal(w0, 1); assert.equal(r.why, "offline"); assert.ok(!c.b.i_skaled); assert.equal(c.log.length, 0); assert.match(c.f.skalText(r), /Ingen täckning/);
});
test("skål: the app is still starting (a push opened the card): sent when the session is there", async () => {
  const c = crowd(() => Promise.resolve({ data: { skal_count: 2 } }), { authed: false }); setTimeout(() => { c.scope.PN.s.authed = true; }, 60);
  const r = await c.f.skalSend(c.b, { wait() {} }); assert.equal(r.ok, true); assert.equal(c.b.i_skaled, true); assert.equal(c.log.filter((x) => x === "call").length, 1);
});
test("skål: a store build makes no clink", async () => {
  const c = crowd(() => Promise.resolve({ data: {} }), { store: true }); await c.f.skalSend(c.b, {}); assert.ok(!c.log.includes("clink"));
});
// a skål to me: the number from the server, the names as soon as the server sends them (my own pin: skal_by)
function told(pin, o = {}) {
  const said = [], store = o.store || {}, scope = { prevMySkal: o.prev === undefined ? null : o.prev, SEEN_K: "olnu.skalSeen", myBeer: () => pin, skalCount: (b) => b.skal_count | 0, beerById: (id) => (o.pins || []).find((x) => String(x.id) === String(id)) || null,
    U: { ls: { getJSON: (k, d) => (k in store ? store[k] : d), setJSON: (k, v) => { store[k] = plain(v); } } }, tl: (sv) => sv, t: (k, n) => k + ":" + n, toast: (m, q) => { said.push(m + (q && q.action ? " [" + q.action.label + "]" : "")); return null; }, PN: { s: { firstLoadDone: true } }, window: { FX: { vibrate() {} } } };
  loadFunctions(["careFor", "skalNames", "skalAlert", "skalTell"], scope).skalAlert(); return { said, store };
}
test("a skål to me while the app was closed is told once at the next start (F2: it was never told)", () => {
  const r = told({ id: 7, skal_count: 4 }, { store: { "olnu.skalSeen": { id: "7", n: 1 } } }); assert.deepEqual(r.said, ["3 nya skål sen sist"]); assert.deepEqual(r.store["olnu.skalSeen"], { id: "7", n: 4 });
  assert.deepEqual(told({ id: 7, skal_count: 2 }, { store: { "olnu.skalSeen": { id: "7", n: 1 } } }).said, ["1 ny skål sen sist"]);
  assert.deepEqual(told({ id: 7, skal_count: 4 }, { store: { "olnu.skalSeen": { id: "7", n: 4 } } }).said, [], "nothing new");
  assert.deepEqual(told({ id: 9, skal_count: 2 }, { store: { "olnu.skalSeen": { id: "7", n: 1 } } }).said, [], "an other night: the old number says nothing");
  assert.deepEqual(told({ id: 7, skal_count: 3 }).said, [], "the first start with this version");
});
test("a skål to me: today only the number; with skal_by the name, and 'Skåla tillbaka' when that friend is out and I have not said skål", () => {
  const lisa = { id: 101, friend_name: "Lisa" };
  assert.deepEqual(told({ id: 7, skal_count: 2 }, { prev: 1 }).said, ["skalUp:1"]);
  assert.deepEqual(told({ id: 7, skal_count: 2, skal_by: [{ n: "Lisa", id: 101 }] }, { prev: 1, pins: [lisa] }).said, ["Lisa skålar med dig [Skåla tillbaka]"]);
  assert.deepEqual(told({ id: 7, skal_count: 2, skal_by: [{ n: "Lisa", id: 101 }] }, { prev: 1, pins: [{ ...lisa, i_skaled: true }] }).said, ["Lisa skålar med dig"]);
  assert.deepEqual(told({ id: 7, skal_count: 3, skal_by: [{ n: "Lisa", id: null }, { n: "Oskar", id: null }, { n: "Ida", id: null }] }, { prev: 1 }).said, ["Lisa och Oskar skålar med dig"], "only the new ones");
});
