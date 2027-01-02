// Lane fixsafe, 2 January 2027: what the bug hunt found in the SOS (plan/night-2jan/bugs/hunt-safety.json in the ops repo: 2, 7 to 12, 14, 18, 20). The real files run in home-rig.mjs.
// Rule: no repair may make an alarm weaker or later. So each test also says that the alarm goes out, and when.
import test from "node:test";
import assert from "node:assert/strict";
import { phone, haversine, HOME } from "./home-rig.mjs";

const NOW = Date.parse("2026-11-21T00:32:00Z"), MIN = 60e3, H = 3600e3, HEAD = "\u{1F198} SOS. ", OUT = { lat: 60.17012, lng: 15.22034, acc: 10 }, FILES = ["util", "later", "alarm", "hemma", "where", "sos", "care"];
const text = (p) => (p.card() ? p.card().textContent : ""), okays = (p) => p.lines().filter((l) => /^Jag är okej nu/.test(l)).length;
const gps = () => { const g = { wait: [], asked: 0, getCurrentPosition: (ok, no) => { g.asked++; g.wait.push([ok, no]); }, fix: (o) => { const l = g.wait; g.wait = []; l.forEach((x) => x[0]({ coords: { latitude: o.lat, longitude: o.lng, accuracy: o.acc } })); } }; return g; };
const allow = (p) => { p.nav.permissions = { query: () => Promise.resolve({ state: "granted" }) }; return p; };
const tap = async (p, ms = 4000) => { p.PN.sos.open(); await p.settle(); p.btn(/^Skicka SOS/).click(); await p.run(ms); return p; };
// The phone is locked: the page hears "hidden", and then no timer runs. kept = the calls that outlive the page (fetch keepalive)
const lockable = (p) => { p.kept = []; p.w.OLNU_CONFIG = { SUPABASE_URL: "https://x", SUPABASE_ANON_KEY: "k" }; p.store.set("olnu.auth", JSON.stringify({ access_token: "t" }));
  p.w.fetch = (u, x) => { assert.equal(x.keepalive, true); p.kept.push({ fn: u.split("/").pop(), body: JSON.parse(x.body) }); return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('{"sent":4}') }); }; return p; };
const fire = (p, hidden) => { p.doc.hidden = hidden; p.doc.visibilityState = hidden ? "hidden" : "visible"; (p.doc.on.visibilitychange || []).forEach((f) => f()); };
const lock = async (p) => { fire(p, true); await p.settle(); };
const wake = async (p, at, ms = 5000) => { p.setNow(at); fire(p, false); await p.run(ms); };
const limits = (o = {}) => { const s = { sos: -1e12, msg: {}, log: [] }; s.push = (b) => { const t = s.p.now(); if (b.event === "sos") { if (t - s.sos < 180e3) return { data: { sent: 0, reason: "slow_down" } }; s.sos = t; s.log.push(["alarm", t, b]); return { data: { sent: 4 } }; }
  if (b.event === "msg") { if (t - (s.msg[b.group_id] ?? -1e12) < 30e3) return { data: { sent: 0, reason: "slow_down" } }; s.msg[b.group_id] = t; s.log.push(["msg", t, b]); } return { data: { sent: 4 } }; }; s.p = allow(phone({ beer: null, ci: null, fix: OUT, groups: [{ id: "g1", name: "Gänget" }], push: s.push, ...o })); return s; };   // notify-group: one alarm in 180 s, one chat push in 30 s for a group

test("2: the phone is locked one second after 'Skicka SOS': the alarm and the chat lines go out at that moment, in a way that outlives the page", async () => {
  const p = lockable(allow(phone({ files: FILES, beer: null, ci: null, fix: { ...OUT, at: NOW - 10 * MIN }, geo: gps() }))); await tap(p, 1000); assert.equal(p.kept.length + p.pushes("sos").length, 0, "it still waits for a better place");
  await lock(p); assert.deepEqual(p.kept.filter((c) => c.fn === "notify-group").map((c) => [c.body.event, c.body.lat, c.body.lng]), [["sos", OUT.lat, OUT.lng]]); assert.equal(p.kept.filter((c) => c.fn === "post_group_msg").length, 2);
  await wake(p, NOW + 5 * H); assert.equal(p.kept.length + p.pushes("sos").length, 3, "nothing goes out a second time in the morning"); assert.match(text(p), /^Skickat till 4 telefoner/);
});
test("2: no keepalive on this phone: the alarm still goes out at the moment of the lock, the normal way", async () => {
  const p = allow(phone({ beer: null, ci: null, fix: { ...OUT, at: NOW - 10 * MIN }, geo: gps() })); await tap(p, 1000); await lock(p); assert.equal(p.pushes("sos").length, 1); assert.equal(p.lines().length, 2);
});
test("8: no network, the phone is locked, she opens the app the next day: nothing goes out by itself. It asks", async () => {
  const p = allow(phone({ beer: null, ci: null, fix: OUT, online: false })); await tap(p, 30e3); assert.match(text(p), /^Inget nät/); await lock(p); const n = p.tries("sos").length; p.setNow(NOW + 9 * H); await p.online(true); await wake(p, NOW + 9 * H); assert.equal(p.pushes("sos").length + p.lines().length, 0, "after " + n + " tries in the night"); assert.match(text(p), /^Skicka SOS\?.*Ditt SOS kl 01:32 gick aldrig iväg/);
  p.btn(/^Skicka SOS/).click(); await p.run(4000); assert.equal(p.pushes("sos").length, 1, "a tap sends it");
});
test("8: the app stays open with no network for two hours: it goes on trying, as the card says", async () => {
  const p = allow(phone({ beer: null, ci: null, fix: OUT, online: false })); await tap(p); await p.run(2 * H); await p.online(true); await p.run(40e3); assert.equal(p.pushes("sos").length, 1);
});
test("8: somebody can have got it (no answer came): the next day it stays open and asks, and 'Jag är okej nu' tells the group", async () => {
  let down = true; const p = allow(phone({ beer: null, ci: null, fix: OUT, rpc: { post_group_msg: () => (down ? { error: { message: "timeout" } } : { data: { id: 1 } }) }, push: () => (down ? { error: { message: "timeout" } } : { data: { sent: 4 } }) })); await tap(p); const n = p.pushes("sos").length; down = false;
  await wake(p, NOW + 9 * H); assert.equal(p.pushes("sos").length, n); assert.match(text(p), /^Behöver du fortfarande hjälp\?Ditt SOS är från kl 01:32\./); assert.equal(p.PN.sos.chip(), "SOS inte skickat");
  p.btn(/^Jag är okej nu/).click(); await p.settle(); assert.equal(okays(p), 2); assert.equal(p.PN.sos.chip(), "");
});
test("8: the second alarm that was planned for the night does not go out the next morning, and no new place either", async () => {
  const geo = gps(), p = allow(phone({ beer: null, ci: null, fix: { lat: 60.15, lng: 15.1868, acc: 15, at: NOW - 20 * MIN }, geo })); await tap(p); geo.fix(OUT); await p.settle(); await p.run(20e3); assert.equal(p.pushes("sos").length, 1); const l = p.lines().length;
  await wake(p, NOW + 9 * H); geo.fix({ ...HOME, acc: 10 }); await p.run(10e3); assert.equal(p.pushes("sos").length, 1); assert.equal(p.lines().length, l, "her home does not go into a chat at 10 in the morning"); assert.match(text(p), /^Skickat till/, "still open, until she says that she is okay");
});
test("7: I move while the card is open: the friends get the new place, the line has no push of its own, and the alarm goes again only after 500 m and 3 minutes", async () => {
  const geo = gps(), p = allow(phone({ beer: null, ci: null, fix: null, geo, groups: [{ id: "g1", name: "Gänget" }] })), at = (m) => ({ lat: 60.15112 + m / 111200, lng: 15.18761, acc: 10 }); p.PN.sos.open(); await p.settle(); geo.fix(at(0)); await p.settle(); p.btn(/^Skicka SOS/).click(); await p.run(4000);
  for (let m = 1; m <= 10; m++) { await p.run(MIN); geo.fix(at(m * 333)); await p.settle(); }
  const last = p.pushes("sos").at(-1).body, real = at(3330), line = /q=([\d.]+),([\d.]+)/.exec(p.lines().at(-1));
  assert.ok(haversine(+line[1], +line[2], real.lat, real.lng) < 700, "the newest line is at most 2 minutes old"); assert.ok(haversine(last.lat, last.lng, real.lat, real.lng) < 1400, "and the last alarm at most 3 minutes");
  assert.ok(p.lines().length <= 6, "one line in 2 minutes at most: " + p.lines().length); assert.ok(p.pushes("sos").length <= 4, "alarms: " + p.pushes("sos").length); assert.equal(p.pushes("msg").length, 0, "no push for each line");
  p.btn(/^Stäng/).click(); await p.settle(); const n = geo.asked; await p.run(5 * MIN); assert.equal(geo.asked, n, "the card is away: my place is not read any more");
});
test("7: I stand still: no new line, no new alarm. And the card never says 'De ser var du är' about an old reading", async () => {
  const geo = gps(), p = allow(phone({ beer: null, ci: null, fix: OUT, geo })); await tap(p); for (let m = 0; m < 10; m++) { await p.run(MIN); geo.fix({ ...OUT, lat: OUT.lat + 0.0005 }); await p.settle(); }
  assert.equal(p.lines().length, 2); assert.equal(p.pushes("sos").length, 1); await p.run(MIN); assert.match(text(p), /De ser var du är\./); await p.run(6 * MIN); assert.match(text(p), /De ser var du var kl 01:\d\d\./);
});
test("10: three groups, and 'Jag är okej nu' arrives in one: the card says who does not know it, and it goes on until all have it, once each", async () => {
  const got = { g1: [], g2: [], g3: [] }; let bad = false; const p = phone({ fix: OUT, groups: [{ id: "g1", name: "Gänget" }, { id: "g2", name: "Jobbet" }, { id: "g3", name: "Familjen" }], rpc: { post_group_msg: (b) => { if (bad && b.p_group_id !== "g1") return { error: { message: "timeout" } }; got[b.p_group_id].push(b.p_body); return { data: { id: 1 } }; } } });
  await tap(p); bad = true; p.btn(/^Jag är okej nu/).click(); await p.settle(); assert.match(text(p), /^Alla vet det inte änJobbet och Familjen tror att du behöver hjälp/); assert.equal(p.PN.sos.chip(), "SOS pågår"); assert.ok(!p.toasts.some((t) => /vet att du är okej/.test(t.t)));
  const q = phone({ now: p.now() + 5 * MIN, store: Object.fromEntries(p.store), groups: [{ id: "g1", name: "Gänget" }, { id: "g2", name: "Jobbet" }, { id: "g3", name: "Familjen" }], rpc: { post_group_msg: (b) => { got[b.p_group_id].push(b.p_body); return { data: { id: 1 } }; } } }); q.w.PNSOS.init(q.A); await q.run(2000);
  for (const g in got) assert.equal(got[g].filter((l) => /^Jag är okej nu/.test(l)).length, 1, g + ": once, also after a restart of the app"); assert.match(q.toasts.at(-1).t, /Gruppen vet att du är okej/); assert.equal(q.PN.sos.chip(), "");
});
test("10: the better place did not reach one group: it gets the line too", async () => {
  const geo = gps(), got = []; let n = 0; const p = allow(phone({ beer: null, fix: null, geo, rpc: { post_group_msg: (b) => { if (/Nu är jag/.test(b.p_body)) { if (b.p_group_id === "g2" && n++ < 2) return { error: { message: "timeout" } }; got.push(b.p_group_id); } return { data: { id: 1 } }; } } }));
  await tap(p, 6000); geo.fix(OUT); await p.settle(); await p.run(40e3); assert.deepEqual(got, ["g1", "g2"]);
});
test("11: a new SOS 10 s after 'Jag är okej nu': the server says 'not now', and the app sends the chat push after 30 s and the alarm after 3 minutes, by itself", async () => {
  const s = limits(), p = s.p; await tap(p, 40e3); p.btn(/^Jag är okej nu/).click(); await p.run(10e3); const t = p.now(); s.log.length = 0; await tap(p); assert.match(text(p), /^Ditt nya SOS väntar.*senast kl 01:3\d/); assert.equal(p.PN.sos.chip(), "SOS pågår", "the line is in the chat: somebody can have it");
  await p.run(5 * MIN); const msg = s.log.find((x) => x[0] === "msg"), al = s.log.find((x) => x[0] === "alarm"); assert.ok(msg && msg[1] - t < 45e3, "the chat push"); assert.ok(al && al[1] - s.p.now() < 0 && al[1] - t < 200e3, "the alarm"); assert.equal(s.log.filter((x) => x[0] === "alarm").length, 1); assert.match(text(p), /^SOS är skickat|^Skickat till/);
  assert.equal(p.lines().filter((l) => l.startsWith(HEAD)).length, 2, "one line for each SOS");
});
test("12: the chat rules are not accepted: the second alarm has the right place, not the old one again", async () => {
  const geo = gps(), p = allow(phone({ beer: null, fix: null, geo })); p.w.SAFETY = { needTerms: () => true }; await tap(p, 6000); geo.fix(OUT); await p.settle(); for (let i = 0; i < 50; i++) { geo.fix(OUT); await p.run(5000); }
  const l = p.pushes("sos").map((c) => [c.body.lat, c.body.lng]); assert.equal(l.length, 2); assert.ok(haversine(l[1][0], l[1][1], OUT.lat, OUT.lng) < 5, "60.17 and not Pitchers: " + l);
});
test("14: 'Jag går dit' before her group is known (a slow network): the line goes as soon as it is", async () => {
  const S = "60.15112,15.18763", sent = [], line = { id: 40, name: "Lisa", is_me: false, created_at: new Date(NOW).toISOString(), body: HEAD + "Jag behöver hjälp. Jag är här: https://maps.google.com/?q=" + S + " Ring mig." }; let p;
  const slow = (f) => (b) => new Promise((r) => p.w.setTimeout(() => r({ data: f(b) }), 4000)); p = phone({ now: NOW + 20e3, rpc: { my_groups: slow(() => [{ id: "g1", name: "Gänget" }]), group_msgs: slow((b) => (!b.p_after_id ? [line] : [])), post_group_msg: (b) => { sent.push(b.p_body); return { data: { id: 41 } }; }, rnd_group: slow(() => ({ members: [] })) } });
  p.PN.sos.link(S, { title: "\u{1F198} Lisa behöver hjälp!", tag: "olnu-sos-" + NOW, url: "/?sos=" + S, at: NOW }); await p.run(2000); p.btn(/^Jag går dit/).click(); await p.run(MIN); assert.deepEqual(sent, ["Jag går till Lisa nu."]); assert.match(text(p), /Du är på vägLisa och gruppen vet det/);
});
test("18: 'Jag är okej nu' 15 s after 'Nu är jag här': the server refuses that push, so it goes again when the 30 s are over", async () => {
  const geo = gps(), s = limits({ fix: null, geo, ci: undefined }), p = s.p; await tap(p, 6000); geo.fix(OUT); await p.settle(); await p.run(15e3); p.btn(/^Jag är okej nu/).click(); const t = p.now(); await p.run(5 * MIN);
  const m = s.log.filter((x) => x[0] === "msg"); assert.equal(m.length, 2); assert.ok(m[1][1] >= t && m[1][1] - t < 35e3, "within 35 s after 'okej'"); assert.equal(okays(p), 1, "one line");
});
test("20: the chat rules are not accepted: 'Jag är okej nu' shows them, and then the group hears it. 'Inte nu' = the card says why", async () => {
  let ok = false, asked = 0, answer = false; const p = phone({ fix: OUT }); p.w.SAFETY = { needTerms: () => !ok, ensureTerms: () => { asked++; assert.equal(p.card(), null, "the SOS card does not lie over the rules"); ok = answer; return Promise.resolve(answer); } }; await tap(p);
  p.btn(/^Jag är okej nu/).click(); await p.settle(); assert.equal(asked, 1); assert.match(text(p), /^Gruppen vet det inte än.*Godkänn reglerna för chatten/); await p.run(10 * MIN); assert.equal(asked, 1, "never a sheet by itself"); answer = true; p.btn(/^Försök igen/).click(); await p.settle(); assert.equal(okays(p), 2); assert.equal(p.PN.sos.chip(), "");
});
test("9: the phone throws the app away while I call her: after the restart her card is there again with the place, and it makes no sound", async () => {
  const S = "60.15803,15.19004", url = "https://x/sos-" + NOW + "/__sos", files = { [url]: { title: "\u{1F198} Lisa behöver hjälp!", tag: "olnu-sos-" + NOW, url: "/?sos=" + S, at: NOW } };
  const caches = { open: () => Promise.resolve({ keys: () => Promise.resolve(Object.keys(files).map((u) => ({ url: u }))), match: (r) => Promise.resolve({ json: () => Promise.resolve({ ...files[r.url] }) }), delete: (r) => { delete files[r.url]; return Promise.resolve(true); } }) };
  const line = { id: 40, name: "Lisa", is_me: false, created_at: new Date(NOW).toISOString(), body: HEAD + "Jag behöver hjälp. Platsen finns i larmet. Ring mig." }, okay = { id: 41, name: "Lisa", is_me: false, created_at: new Date(NOW + 3 * MIN).toISOString(), body: "Jag är okej nu. Tack för att ni kollade." }; let all = [line];
  const o = (now, store) => ({ now, store, rpc: { group_msgs: (b) => ({ data: b.p_group_id === "g1" ? all.filter((m) => m.id > (b.p_after_id || 0)) : [] }) } }), start = async (t, prev) => { const p = phone(o(t, prev ? Object.fromEntries(prev.store) : {})); p.w.caches = caches; p.w.PNSOS.onAuthed(); await p.run(5000); return p; };
  const a = await start(NOW + 20e3), b = await start(NOW + 2 * MIN, a); assert.match(text(b), /^Lisa behöver hjälp/); assert.ok(b.btn(/^Visa vägen/)); assert.equal(b.PN.alarm._state().beats, 0, "I have heard it before");
  all = [line, okay]; await b.run(8000); assert.match(text(b), /^Lisa är okej nu/); await b.settle(); const c = await start(NOW + 4 * MIN, b); assert.equal(c.card(), null, "she is okay: no card at the next start"); assert.equal(Object.keys(files).length, 0, "and no place of her on my phone");
});
