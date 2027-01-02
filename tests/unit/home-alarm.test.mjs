// Lane home, 1 Jan 2027 (T3 chapter 12): PN.alarm = the ONE box for "a person can get hurt" (js/alarm.js). Real files, home-rig.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { phone } from "./home-rig.mjs";
import { DOCS, loadFunctions } from "./load.mjs";

const src = (f) => fs.readFileSync(DOCS + "/js/" + f, "utf8");
const card = (p, title, kind) => p.PN.alarm.card({ kind, icon: "bell", title, btns: [{ t: "Stäng", fn() {} }] });

test("one at a time, the most dangerous first, and it says that more wait", () => {
  const p = phone(), A = p.PN.alarm; const q = A(card(p, "vän tyst", "quiet"), { key: "q", kind: "quiet" }); A(card(p, "vän SOS", "help"), { key: "h", kind: "help" });
  assert.match(p.card().textContent, /vän SOS/); assert.match(p.text(), /1 larm till väntar/);
  const a = A(card(p, "Är du hemma?", "ask"), { key: "a", kind: "ask" }); assert.match(p.card().textContent, /Är du hemma/); assert.match(p.text(), /2 larm till väntar/);
  const s = A(card(p, "Mitt SOS", "sos"), { key: "s", kind: "sos" }); assert.match(p.card().textContent, /Mitt SOS/);
  s(); assert.match(p.card().textContent, /Är du hemma/); a(); q(); assert.match(p.card().textContent, /vän SOS/); assert.doesNotMatch(p.text(), /väntar/);
});
test("the same alarm again takes the place of the old card", () => {
  const p = phone(); p.PN.alarm(card(p, "ett", "quiet"), { key: "x", kind: "quiet" }); const off = p.PN.alarm(card(p, "två", "quiet"), { key: "x", kind: "quiet" });
  assert.equal(p.PN.alarm._state().n, 1); assert.match(p.card().textContent, /två/); off(); assert.equal(p.PN.alarm._state().n, 0);
});
test("'seen' only when it was really in sight for a second", async () => {
  const p = phone(); let seen = 0; p.S.cover = true;
  p.PN.alarm(card(p, "vän tyst", "quiet"), { key: "q", kind: "quiet", seen: () => seen++ });
  await p.run(5000); assert.equal(seen, 0, "something lies over it");
  p.S.cover = false; p.doc.visibilityState = "hidden"; await p.run(5000); assert.equal(seen, 0, "the phone is in the pocket");
  p.doc.visibilityState = "visible"; await p.run(600); assert.equal(seen, 0); await p.run(1200); assert.equal(seen, 1); await p.run(5000); assert.equal(seen, 1);
});
test("an alarm under an other alarm is not seen", async () => {
  const p = phone(); let seen = 0; p.PN.alarm(card(p, "Är du hemma?", "ask"), { key: "a", kind: "ask" }); p.PN.alarm(card(p, "vän tyst", "quiet"), { key: "q", kind: "quiet", seen: () => seen++ });
  await p.run(5000); assert.equal(seen, 0);
});
test("buzz and tones: 3 times, 10 s between, and quiet when a hand touches the card", async () => {
  const buzz = (p) => p.log.filter((x) => x[0] === "vibrate" && Array.isArray(x[1])).length;
  const p = phone(); p.PN.alarm(card(p, "x", "ask"), { key: "a", kind: "ask", tones: true }); assert.equal(buzz(p), 1); await p.run(60000); assert.equal(buzz(p), 3);
  const t = phone(); t.PN.alarm(card(t, "x", "ask"), { key: "a", kind: "ask", tones: true }); (t.doc.body.all().find((e) => e.cls.has("al-host")).on.pointerdown || []).forEach((f) => f({})); await t.run(60000); assert.equal(buzz(t), 1);
});
test("Escape closes nothing, and no button has the focus when it opens", () => {
  const p = phone(); p.PN.alarm(card(p, "Är du hemma?", "ask"), { key: "a", kind: "ask" }); const host = p.doc.body.all().find((e) => e.cls.has("al-host")); let stop = 0;
  host.on.keydown.forEach((f) => f({ key: "Escape", preventDefault() { stop++; }, stopPropagation() {} })); assert.equal(stop, 1); assert.equal(p.PN.alarm._state().n, 1); assert.ok(p.doc.activeElement.cls.has("al-card"));
});
test("a friend's alarm is stored as 'seen' by the card, not before it (gw.js)", () => {
  const scope = { wt: { alerts: [{ walk_id: 3, name: "Oskar", alert_at: "x", ok_at: null }], seenAlert: {} }, frOpen: {}, lsSet() {}, toast: (t) => said.push(t), I18N: { L: (s) => s }, PN: { sos: { silent: (a, seen) => { given = seen; opened++; return () => { closed++; }; } } }, Date, JSON, Object }; let given = null, opened = 0, closed = 0; const said = [];
  const { friendAlarms } = loadFunctions(["friendAlarms"], scope);
  friendAlarms(); friendAlarms(); assert.equal(opened, 1); assert.deepEqual(Object.keys(scope.wt.seenAlert), [], "opened is not seen");
  given(); assert.deepEqual(Object.keys(scope.wt.seenAlert), ["a3@x"]);
  scope.wt.alerts[0].ok_at = "y"; friendAlarms(); friendAlarms(); assert.equal(closed, 1); assert.deepEqual(said, ["Oskar har svarat: allt är okej."]);
});
test("safety is a FLAG in the call, never a word in the text (popq.js, app-ui.js, filmcam.js)", () => {
  const w = { addEventListener() {}, setInterval() {}, setTimeout() {}, performance: { now: () => 0 }, PN: {} }; w.window = w; w.document = { addEventListener() {}, getElementById: () => null, querySelectorAll: () => [] }; w.sessionStorage = w.localStorage = { getItem: () => null, setItem() {} }; vm.createContext(w); vm.runInContext(src("popq.js"), w);
  const q = w.PN.popq; assert.equal(q.safe("Larm från stallet: hästen är hemma! SOS", {}), false, "a joke is no alarm"); assert.equal(q.safe("Oskar har svarat: allt är okej.", { kind: "safety" }), true);
  for (const id of ["hf-home-3", "gw-late", "ride-1", "sos-ok", "pk-2", "home-undo"]) assert.equal(q.flagged({ id }), true, id); assert.equal(q.flagged({ id: "homecoming" }), false); assert.equal(q.flagged({ cls: "promo" }), false); assert.equal(q.flagged(null), false);
  for (const f of ["popq.js", "app-ui.js"]) assert.doesNotMatch(src(f), /SAFE_RX/); assert.match(src("filmcam.js"), /popq\.flagged\(/, "the camera keeps the flagged lines");
});
test("every line of the way home, the SOS and the alarm clock has the flag", () => {
  for (const f of ["hemfolj.js", "hemma.js", "sos.js"]) for (const m of src(f).matchAll(/\b(?:A|api\(\)|a)\.toast\(/g)) {
    let i = m.index + m[0].length, d = 1; const s = src(f); while (d && i < s.length) { if (s[i] === "(") d++; if (s[i] === ")") d--; i++; } const call = s.slice(m.index, i);
    assert.ok(/kind: "safety"|err:|id: "(hf|gw|ride|rd|sos|pk|ah|home)-/.test(call), f + ": " + call.slice(0, 140));
  }
  assert.match(src("gw.js"), /Object\.assign\(\{ kind: "safety" \}, o\)/);
});
// ---------- "Är du hemma?" (js/hemma.js question, handed over by gw.js paintMine) ----------
function asked(o = {}) {
  const p = phone({ walk: { id: 9, live: true, group_id: "g1" }, ...o }), rpc = [], g = { skew: () => 0, tick: () => rpc.push("tick"), call: (n, b) => { rpc.push(n + JSON.stringify(b)); return Promise.resolve({ data: { walk_id: 9, due_at: new Date(p.now() + 15 * 60e3).toISOString() } }); }, data: (r) => r.data, set: (d) => rpc.push("set " + !!d) };
  const m = (x) => ({ walk_id: 9, due_at: "x", reminded_at: new Date(p.now() - 2000).toISOString(), alert_at: null, ...x }); return { p, rpc, g, m, q: (x) => p.PN.home.question(x === null ? null : m(x), g) };
}
test("Är du hemma?: 30 s count down, the answer first, then 15 min more, help and 112; it goes when the server says so", async () => {
  const a = asked(); a.q(); const t = () => a.p.card().textContent; assert.match(t(), /^Är du hemma\?Svara inom 28 s\. Annars får dina vänner ett larm med din senaste plats\.Ja, jag är hemmaPå väg, 15 min till/); assert.match(t(), /Jag behöver hjälpRing 112$/);
  await a.p.run(10000); assert.match(t(), /Svara inom 18 s/); a.q(); assert.equal(a.p.PN.alarm._state().n, 1, "the next poll draws no second card"); await a.p.run(20000); assert.ok(a.rpc.includes("tick"), "time is up: it asks the server at once"); a.q(null); assert.equal(a.p.card(), null);
});
test("'På väg, 15 min till' sets the clock again; 'Ja, jag är hemma' stops the alarm and ends the walk", async () => {
  const a = asked(); a.q(); a.p.btn(/^På väg, 15 min till/).click(); await a.p.settle(); assert.ok(a.rpc.some((x) => x === 'walk_timer_set{"p_walk_id":9,"p_minutes":15}')); assert.match(a.p.toasts[0].t, /Vi frågar igen kl 01:47/); assert.equal(a.p.toasts[0].kind, "safety"); assert.equal(a.p.card(), null);
  const b = asked(); b.q(); b.p.btn(/^Ja, jag är hemma/).click(); await b.p.settle(); assert.ok(b.rpc.some((x) => x.startsWith("walk_timer_ok"))); assert.equal(b.p.rpcs("walk_end").length, 1); assert.equal(b.p.card(), null, "no second question: I said it twice already");
});
test("no answer in time: the card stays and says it; 'Jag är okej' tells the group; closed once = it does not come back", async () => {
  const a = asked(); a.q(); a.q({ alert_at: "y" }); assert.match(a.p.card().textContent, /Dina vänner har fått ett larm/); assert.match(a.p.card().textContent, /Jag är okej/); assert.ok(a.p.btn(/^Ring 112/));
  a.p.btn(/^Jag är okej/).click(); await a.p.settle(); assert.ok(a.rpc.some((x) => x.startsWith("walk_timer_ok"))); assert.deepEqual(a.p.lines(), ["Jag är okej. Det var falskt larm."]); a.q({ alert_at: "y" }); assert.equal(a.p.card(), null);
});
test("my answer did not go through: the card comes back and says so (the clock on the server still runs); then it goes", async () => {
  const dead = { error: { message: "Failed to fetch" }, status: 0 };
  for (const [x, re] of [[undefined, /^På väg, 15 min till/], [{ alert_at: "y" }, /^Jag är okej/]]) {
    const a = asked(), call = a.g.call; a.q(x); a.g.call = () => Promise.resolve(dead); a.p.btn(re).click(); await a.p.settle();
    assert.match(a.p.card().textContent, /Ditt svar gick inte fram\. Tryck igen\./); assert.deepEqual(a.p.lines(), []); assert.equal(a.rpc.filter((y) => /^set/.test(y)).length, 0);
    a.g.call = call; a.p.btn(re).click(); await a.p.settle(); assert.equal(a.p.card(), null);
  }
});
test("'Ja, jag är hemma' right after the app was opened (it does not know the walk yet): the walk ends too", async () => {
  const a = asked({ walk: null }); a.q(); a.p.btn(/^Ja, jag är hemma/).click(); await a.p.settle(); assert.deepEqual(a.p.rpcs("walk_end").map((c) => c.body.p_id), [9]); assert.equal(a.p.rpcs("mark_home").length, 1);
});
test("the walk alarm is off only when the server says so", async () => {
  const go = async (answer) => { let pick; const said = [], el = () => ({ appendChild() {}, textContent: "" }), wt = { mine: { walk_id: 5, minutes: 20, due_at: "x" } };
    loadFunctions(["walkTimerNode"], { authed: () => true, off: {}, wt, h: el, MINS: [[0, "Av"], [20, "20 min"]], hm: () => "01:40", seg: (a, b, c, f) => { pick = f; return el(); }, call: () => Promise.resolve(answer), data: (r) => r.data, schedule() {}, toast: (t) => said.push(t), I18N: { L: (s) => s } }).walkTimerNode({ id: 5, live: true }); pick(0); await Promise.resolve(); await Promise.resolve(); return [said[0], !!wt.mine]; };
  assert.deepEqual(await go({ data: {} }), ["Larmet är av.", false]); const [t, on] = await go({ error: { message: "Failed to fetch" } }); assert.match(t, /Larmet är fortfarande på/); assert.equal(on, true);
});
test("'Jag behöver hjälp' on that card opens the SOS at once", async () => { const a = asked(); a.q(); a.p.btn(/^Jag behöver hjälp/).click(); await a.p.settle(); assert.match(a.p.card().textContent, /Skicka SOS\?/); });
// ---------- "Oskar har inte svarat" (js/sos.js silent) ----------
const quiet = async (o = {}) => {
  const p = phone({ fix: { lat: 60.148, lng: 15.185, acc: 10 }, rpc: { home_status: { data: [{ is_me: false, name: "Oskar Ek", group_id: "g1" }] }, rnd_group: { data: { members: o.members || [] } } } }); let seen = 0;
  p.w.HEMFOLJ._poll = () => ({ watching: [{ id: 3, name: o.name || "Oskar", live: true, group_name: "Gänget" }] });   // the walk says who he is: the alarm has only his first name
  const off = p.PN.sos.silent({ walk_id: 3, name: "Oskar", due_at: "2026-11-21T00:20:00Z", alert_at: "x", last_at: "2026-11-21T00:25:00Z", last_lat: 60.1511, last_lng: 15.1876 }, () => seen++); await p.settle(); return { p, off, seen: () => seen };
};
test("a friend does not answer: when, where, and clear buttons; 'Jag kollar till Oskar' tells the group", async () => {
  const a = await quiet(), t = a.p.card().textContent; assert.match(t, /Oskar har inte svaratSkulle vara hemma kl 01:20\./); assert.match(t, /Vid La ParmaLudvika · 370 m från dig · kl 01:25/); for (const b of [/^Jag kollar till Oskar/, /^Visa senaste plats/, /^Skriv till Oskar/, /^Ring 112/]) assert.ok(a.p.btn(b), String(b)); assert.equal(a.p.btn(/^Ring Oskar/), null);
  a.p.btn(/^Jag kollar till Oskar/).click(); await a.p.settle(); assert.deepEqual(a.p.lines(), ["Jag kollar till Oskar nu."]); assert.equal(a.seen(), 1); assert.equal(a.p.card(), null);
});
test("Ring Oskar comes first when the group has his number, and never when two people have that name", async () => {
  const one = await quiet({ members: [{ name: "Oskar", swish: "0701234567" }] }); assert.match(one.p.card().textContent, /Ring Oskar070-123 45 67Jag kollar till Oskar/); assert.equal(one.p.PN.alarm._state().n, 1); assert.equal(one.p.log.filter((x) => x[0] === "vibrate" && Array.isArray(x[1])).length, 1, "the new card does not buzz again");
  const two = await quiet({ members: [{ name: "Oskar", swish: "0701234567" }, { name: "Oskar", swish: "0707654321" }] }); assert.equal(two.p.btn(/^Ring Oskar/), null);
  const ek = await quiet({ name: "Oskar Ek", members: [{ name: "Oskar Ek", swish: "0701234567" }, { name: "Oskar Alm", swish: "0707654321" }] }); assert.match(ek.p.card().textContent, /^Oskar Ek har inte svarat.*Ring Oskar Ek070-123 45 67/, "two with that first name: the whole name says which one");
  one.off(); assert.equal(one.p.card(), null);
});
test("never the wrong Oskar: no number and no chat line when it is not sure which one it is", async () => {
  const H = "Hockeylaget", J = "Jobbet", rows = [{ group_id: "g1", name: "Oskar", is_me: false }, { group_id: "g2", name: "Oskar Nilsson", is_me: false }], rnd = { g1: [{ name: "Oskar", swish: "0701111111" }], g2: [{ name: "Oskar Nilsson", swish: "0702222222" }] };
  const go = async (walk, members = rnd) => { const p = phone({ groups: [{ id: "g1", name: H }, { id: "g2", name: J }], rpc: { home_status: { data: rows }, rnd_group: (b) => ({ data: { members: members[b.p_group_id] } }) } }); p.w.HEMFOLJ._poll = () => ({ watching: walk ? [{ id: 77, live: true, ...walk }] : [] });
    p.PN.sos.silent({ walk_id: 77, name: "Oskar", due_at: "2026-11-21T00:20:00Z", alert_at: "x" }, () => {}); await p.settle(); const r = p.btn(/^Ring Oskar/), told = /Gruppen får veta/.test(p.card().textContent); p.btn(/^Jag kollar till Oskar/).click(); await p.settle(); return [r && r.href, told, p.calls.filter((c) => c.rpc === "post_group_msg").map((c) => c.body.p_group_id).join()]; };
  assert.deepEqual(await go({ name: "Oskar", group_name: "Syjuntan" }), [null, false, ""], "the walk belongs to a group where I am not, and there are two");
  assert.deepEqual(await go(null), [null, false, ""], "we do not know the walk");
  assert.deepEqual(await go({ name: "Oskar Nilsson", group_name: "Syjuntan" }), ["tel:0702222222", true, "g2"], "his whole name is enough"); assert.deepEqual(await go({ name: "Oskar", group_name: H }), ["tel:0701111111", true, "g1"]);
  assert.deepEqual(await go({ name: "Oskar", group_name: H }, { g1: [{ name: "Oskar", swish: "0701111111" }, { name: "Oskar", swish: "" }] }), [null, true, "g1"], "two with that name, and only one of them has saved a number");
});
test("'Jag kollar till Oskar' did not reach the group: it says so", async () => {
  const a = await quiet(); await a.p.online(false); a.p.btn(/^Jag kollar till Oskar/).click(); await a.p.settle(); assert.match(a.p.toasts.at(-1).t, /Gruppen fick inte veta att du kollar/);
});
test("the metres are real: no fix = no metres, and they come when the GPS answers", async () => {
  const wait = [], p = phone({ fix: null, geo: { getCurrentPosition: (ok) => wait.push(ok) } }); p.A.lastLoc = () => ({ lat: 60.4856, lng: 15.4371 }); p.nav.permissions = { query: () => Promise.resolve({ state: "granted" }) };   // Borlänge, three days ago
  p.PN.sos.silent({ walk_id: 3, name: "Oskar", due_at: "2026-11-21T00:20:00Z", alert_at: "x", last_at: "2026-11-21T00:25:00Z", last_lat: 60.1511, last_lng: 15.1876 }, () => {}); await p.settle(); assert.doesNotMatch(p.card().textContent, /från dig/);
  const b = p.btn(/^Jag kollar till Oskar/); wait[0]({ coords: { latitude: 60.1529, longitude: 15.1876, accuracy: 12 } }); await p.settle(); assert.match(p.card().textContent, /Vid La ParmaLudvika · 200 m från dig/); assert.ok(b.isConnected, "no button moves");
});
test("a phone without popovers (iOS 16): after the last card nothing lies over the app, and the next alarm still comes", async () => {
  const p = phone(), host = () => p.doc.body.all().find((e) => e.cls.has("al-host")), card = () => p.PN.alarm.card({ kind: "quiet", icon: "bell", title: "Oskar har inte svarat", btns: [{ t: "Stäng", fn() {} }] });
  const off = p.PN.alarm(card(), { key: "x" }); await p.settle(); assert.ok(host()); off(); await p.settle(); assert.equal(host(), undefined, "an empty dark box at the top of all z-indexes = every tap is dead");
  p.PN.alarm(card(), { key: "y" }); await p.settle(); assert.ok(host()); assert.match(p.card().textContent, /Oskar har inte svarat/);
});
test("CSS: a selector that an old browser does not know stands alone in its rule (one unknown selector makes the whole list invalid)", () => {
  for (const f of fs.readdirSync(DOCS).filter((x) => x.endsWith(".css"))) for (const m of fs.readFileSync(DOCS + "/" + f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{/g)) if (/:popover-open|::backdrop/.test(m[1])) assert.ok(!m[1].includes(","), f + ": " + m[1].trim());
});
test("alarm.css: no class and no animation name of an other file (js/alive.js also had an 'alUp': the card came in at 60 % size and faded out)", () => {
  const mine = fs.readFileSync(DOCS + "/alarm.css", "utf8"), rest = fs.readdirSync(DOCS).filter((f) => f.endsWith(".css") && f !== "alarm.css").map((f) => fs.readFileSync(DOCS + "/" + f, "utf8")).concat(fs.readdirSync(DOCS + "/js").filter((f) => f.endsWith(".js")).map((f) => src(f))).join("\n");
  for (const m of mine.matchAll(/@keyframes ([\w-]+)/g)) assert.ok(!new RegExp("@keyframes\\s+" + m[1] + "\\b").test(rest), "animation " + m[1]);
  for (const c of new Set([...mine.matchAll(/\.((?:al|so|ca|hm1)-[\w-]+)/g)].map((m) => m[1]))) assert.ok(!new RegExp("\\." + c + "(?![\\w-])[^\\n]{0,80}\\{").test(rest), "class ." + c);
});
