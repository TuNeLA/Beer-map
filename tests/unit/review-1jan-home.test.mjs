// Review of 1 January 2027 (pintsnow-ops/plan/night-1jan/REVIEW-safety.md): the reviewer's own tests for the files of lane home. They are red on
// coord/next f2d233b2. Three were changed on purpose, because the repair says or does a little more than his patch (the reason stands there).
// The details of each fault are tested in home-one, home-sos, home-alarm, home-arrive and home-care. The drinks: lane fixdrinks.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DOCS } from "./load.mjs";
import { phone } from "./home-rig.mjs";

test("alarm box on a phone without popovers: after the last card nothing of it stays over the app", async () => {
  const css = fs.readFileSync(path.join(DOCS, "alarm.css"), "utf8"), hide = [...css.matchAll(/([^{}]+)\{display:none\}/g)].map((m) => m[1].replace(/\/\*[\s\S]*?\*\//g, "").trim()).filter((s) => /pn-alarm-on/.test(s));
  assert.equal(hide.length, 1); assert.doesNotMatch(hide[0], /:popover-open/, "one unknown selector kills the whole rule");
  const p = phone(), off = p.PN.alarm(p.PN.alarm.card({ kind: "quiet", title: "x", btns: [] }), { key: "x" }); await p.settle(); off(); await p.settle();
  assert.equal(p.doc.body.all().filter((e) => e.cls.has("al-host")).length, 0);
});
test("SOS goes out although the phone says that it is offline", async () => {
  const p = phone({ online: false }); p.A.invoke = (n, b) => { p.calls.push({ push: b.event, body: b }); return Promise.resolve({ data: { sent: 4 } }); };
  p.PN.sos.open(); await p.settle(); p.btn(/^Skicka SOS/).click(); await p.run(8000);
  assert.equal(p.pushes("sos").length, 1); assert.match(p.card().textContent, /Skickat till 4/);
});
test("two friends need help: the second SOS waits under the first and comes after it, also with two unknown places", async () => {   // changed: a button with his name in place of "Ett SOS till väntar"
  for (const [a, b] of [["60.15110,15.18761", "60.16001,15.20003"], ["0.00000,0.00000", "0.00000,0.00000"]]) {
    const p = phone({ beer: null, ci: null }), t = p.now(), k = (n, s, at) => ({ title: "! " + n + " behöver hjälp", tag: "olnu-sos-" + at, url: "/?sos=" + s, at });
    p.PN.sos.link(a, k("Lisa", a, t - 60e3)); await p.run(200); p.PN.sos.link(b, k("Oskar", b, t)); await p.run(200);
    assert.match(p.card().textContent, /^Lisa behöver hjälp.*Visa larmet från Oskar/); p.btn(/^Stäng/).click(); await p.run(200);
    assert.match(p.card().textContent, /^Oskar behöver hjälp/);
  }
});
test("no metres from a place that is old or a stand-in", async () => {
  const p = phone({ beer: null, ci: null, fix: null }); p.A.lastLoc = () => ({ lat: 60.48, lng: 15.43 });
  p.PN.sos.link("60.15110,15.18761", { title: "! Lisa behöver hjälp", tag: "olnu-sos-" + p.now(), url: "/?sos=60.15110,15.18761", at: p.now() }); await p.run(200);
  assert.doesNotMatch(p.card().textContent, /från dig/);
});
test("'Jag är hemma' offline in a walk: after a restart the walk still ends", async () => {
  const walk = { id: 5, live: true, group_id: "g1" }, a = phone({ online: false, walk }); await a.PN.home.arrived("walk", { sure: true }); await a.settle();
  const b = phone({ walk: null, store: Object.fromEntries(a.store) }); b.w.PNHOME.onAuthed(); await b.run(5000);
  assert.deepEqual(b.rpcs("walk_end").map((c) => c.body.p_id), [5]);
});
test("after auto-home my own tap still counts: the button is there, the group list and the push go out", async () => {   // changed: done("auto") is only called at the door now (home-arrive), and there it does write "hemma"
  const p = phone(); p.PN.home.done("auto", { auto: true }); await p.settle(); assert.equal(p.pushes("home").length, 0); const n = p.rpcs("mark_home").length;
  const b = p.PN.home.door(); assert.match(b.textContent, /^Jag är hemma/); b.click(); await p.settle();
  assert.equal(p.rpcs("mark_home").length, n + 1); assert.equal(p.pushes("home").length, 1); assert.match(p.PN.home.door().textContent, /^Du är hemma/);
});
test("my drinks that waited are in: 'hemma' is said again, and my pin goes away again", async () => {
  const p = phone(); p.PN.home.done("night", { push: true }); await p.settle(); const n = p.calls.length; p.PN.home.drinksIn(); await p.settle();
  assert.deepEqual(p.calls.slice(n).map((c) => c.rpc || c.push), ["mark_home", "stop_beer", "ikvall_set"], "+ my answer 'Hemma': a beer that arrives sets it to 'Ute' (pnui.js)");
});
test("'Ångra' and 'Jag är okej nu' say that the group knows only when it does", async () => {   // changed: both go on trying, so the words say that too, and the SOS card stays open
  const p = phone(); p.PN.home.done("night", { push: true }); await p.settle(); await p.online(false); p.PN.home.undo(); await p.run(1000);
  assert.match(p.toasts.at(-1).t, /gruppen tror att du är hemma\. Vi försöker igen/);
  const q = phone({ beer: null, ci: null }); q.PN.sos.open(); await q.settle(); q.btn(/^Skicka SOS/).click(); await q.run(8000); await q.online(false); q.btn(/^Jag är okej nu/).click(); await q.run(1000);
  assert.match(q.card().textContent, /Gruppen vet det inte än/); assert.ok(!q.toasts.some((t) => /vet att du är okej/.test(t.t)));
});
test("one key has one owner: the list of Skåltimmen and the event chats that I have read", () => {
  const src = (f) => fs.readFileSync(path.join(DOCS, "js", f), "utf8");
  assert.doesNotMatch(src("app-crowd.js"), /SEEN_K = "olnu\.skalSeen"/); assert.doesNotMatch(src("evsheet.js"), /fresh\("olnu\.evSeen"/);
  for (const f of ["app-crowd.js", "evsheet.js"]) for (const m of src(f).matchAll(/(?:SEEN_K = |fresh\()"(olnu\.\w+)"/g)) assert.match(src("x8.js"), new RegExp('lsSet\\("' + m[1].replace(".", "\\.") + '", null\\)'), m[1] + " stays on the phone after logout");
});
