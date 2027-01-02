// Lane home, 1 Jan 2027 (R8 2.2 + 6.A): ONE "I am home" (js/hemma.js). Since 12 November nobody could say it, and the morning box
// "Kom alla hem?" named friends who slept safely at home. The real files run in tests/unit/home-rig.mjs (no browser).
import test from "node:test";
import assert from "node:assert/strict";
import { phone, world, HOME, LA_PARMA } from "./home-rig.mjs";
import fs from "node:fs";
import vm from "node:vm";
import { loadFunctions, functionSource, DOCS } from "./load.mjs";

const H1 = 3600e3, FAR = { lat: 60.1562, lng: 15.1795 };   // 600 m from home, no bar there

test("one tap at home: my answer is Hemma, the group list, the pin, the check-in and ONE push", async () => {
  const p = phone();
  p.PN.home.door().click(); await p.settle();
  assert.equal(p.ikv(), "hemma");
  assert.deepEqual(["mark_home", "stop_beer", "check_out"].map((n) => p.rpcs(n).length), [1, 1, 1]);
  assert.equal(p.pushes("home").length, 1);
  assert.match(p.text(), /Gruppen vet att du är hemma/);
  await p.PN.home.arrived("night"); await p.run(60000);
  assert.equal(p.pushes("home").length, 1, "a second tap sends no second push");
});
// ---------- lane safe, 2 Jan 2027: the reader "safety", home-a and home-b ----------
const at = (t) => Date.parse(t), PUB_130M = { lat: 60.15114, lng: 15.18679, acc: 12 };   // 130 m from Pitchers, where I am checked in
test("'Jag är hemma' is big and first only from 22:00, near my home or on a walk. At 21:40 it is away", () => {
  const evening = at("2027-01-15T20:40:00Z"), late = at("2027-01-15T21:00:00Z"), far = { ...FAR, acc: 20 };
  assert.equal(phone({ now: evening, home: null, fix: far }).PN.home.door(), null, "21:40: it stood where 'Ute' and 'Kanske' stand in the app of today");
  const d = phone({ now: late, home: null, fix: far }).PN.home.door(); assert.match(d.textContent, /Jag är hemma/); assert.ok(d.cls.has("hm1-now"), "22:00");
  assert.ok(phone({ now: evening }).PN.home.door().cls.has("hm1-now"), "at my saved home"); assert.ok(phone({ now: evening, home: null, fix: far, walk: { id: 5, live: true } }).PN.home.door().cls.has("hm1-now"), "on a walk");
  assert.equal(phone({ beer: null, ci: null, count: 0 }).PN.home.door(), null, "not out tonight = no door");
});
test("Min kväll never shows two 'Hemma': the small one is there only while the big one is away", () => {
  const see = (o) => {
    const p = phone(o), D = p.doc, hud = D.createElement("div"), sheet = D.createElement("div"); hud.className = "hud-left"; D.body.appendChild(hud); D.body.appendChild(sheet);
    D.readyState = "complete"; D.getElementById = (id) => (id === "sheet" ? { hidden: false } : null); p.A.openSheet = (t, build) => { build(sheet); return true; }; p.PN.idle = { every() {} };
    vm.runInContext(fs.readFileSync(DOCS + "/js/pnikv.js", "utf8"), p.w); p.w.PNIKV.open();
    return [sheet.all().filter((e) => e.cls.has("hm1-b") || e.cls.has("hm1-done")).length, sheet.all().filter((e) => e.cls.has("pn-ikm-s")).map((e) => e.attr["data-st"])];
  };
  const far = { ...FAR, acc: 20 };
  assert.deepEqual(see({ now: at("2027-01-15T20:40:00Z"), home: null, fix: far }), [0, ["ute", "kanske", "hemma"]], "21:40, as in the app of today");
  assert.deepEqual(see({ now: at("2027-01-16T00:40:00Z"), home: null, fix: far }), [1, ["ute", "kanske"]], "01:40");
});
test("doubt(): one tap is enough only when the phone sees that I am at my saved home", () => {
  const d = phone().PN.home.doubt, fix = { lat: HOME.lat, lng: HOME.lng, acc: 20 }, far = { ...FAR, acc: 20 }, bar = { ...LA_PARMA };
  assert.equal(d({ via: "night", home: HOME, fix }), "");
  assert.equal(d({ via: "night", home: HOME, fix: far }), "far");
  assert.equal(d({ via: "night", home: null, fix: { ...LA_PARMA, acc: 20 }, bar }), "bar");
  assert.equal(d({ via: "night", home: null, fix: far, bar }), "unknown", "no saved home: the phone can not know it");
  assert.equal(d({ via: "night", home: HOME, fix: null }), "unknown", "no position: the phone can not know it");
  assert.equal(d({ via: "night", walk: true, home: null, fix: null }), "unknown", "it would switch the alarm off");
  assert.equal(d({ via: "seg", home: null, fix: null }), "unknown");
  const near = { lat: LA_PARMA.lat + 0.0013, lng: LA_PARMA.lng };   // I live 145 m from the bar where I am checked in
  assert.equal(d({ via: "night", home: near, fix: { ...LA_PARMA, acc: 20 }, bar }), "bar", "I still sit in the bar"); assert.equal(d({ via: "night", home: near, fix: { ...near, acc: 20 }, bar }), "", "and now I am at home");
});
test("no saved home and a wrong tap in the pub: nobody is told before I have answered, whatever button it was", async () => {
  for (const via of ["night", "seg", "hs", "stop"]) {
    const p = phone({ now: at("2027-01-15T20:40:00Z"), home: null, fix: PUB_130M }); p.PN.home.arrived(via); await p.run(3000);
    assert.match(p.card().textContent, /Är du hemma nu\?.*Säger du ja får gruppen veta att du är hemma\./, via); assert.deepEqual([p.rpcs("mark_home").length, p.rpcs("stop_beer").length, p.pushes("home").length], [0, 0, 0], via);
    p.btn(/^Nej, inte än/).click(); await p.run(3000); assert.equal(p.calls.filter((c) => c.rpc !== "my_groups").length, 0, via + ": 'Nej' leaves everything as it was");
  }
});
test("the phone says 'not home': ONE question first; no = nobody is told, yes = it goes", async () => {
  for (const yes of [false, true]) {
    const p = phone({ fix: { ...FAR, acc: 20 } });
    p.PN.home.door().click(); await p.settle();
    assert.equal(p.rpcs("mark_home").length, 0); assert.match(p.card().textContent, /Är du hemma nu\?/);
    assert.ok(!/\d+ (m|km)\b/.test(p.card().textContent), "the question does not say how far my home is");
    p.btn(yes ? /^Ja, jag är hemma/ : /^Nej, inte än/).click(); await p.settle();
    assert.equal(p.rpcs("mark_home").length, yes ? 1 : 0); assert.equal(p.pushes("home").length, yes ? 1 : 0);
  }
});
test("no network: it is kept, the card says so, and it is sent ONCE when the signal is back", async () => {
  const p = phone({ online: false });
  p.PN.home.door().click(); await p.settle();
  assert.match(p.text(), /Inget nät\. Gruppen vet det inte än\. Håll appen öppen, eller skicka sms\./); assert.equal(p.rpcs("mark_home").length, 0);
  await p.online(true); await p.run(3000);
  assert.equal(p.rpcs("mark_home").length, 1); assert.equal(p.pushes("home").length, 1);
  await p.online(true); await p.run(3000); assert.equal(p.pushes("home").length, 1);
});
test("the phone says 'offline' but the network works: 'Jag är hemma' goes out, also the end of the walk", async () => {
  const p = phone({ wrongFlag: true }); p.PN.home.door().click(); await p.run(1000); assert.equal(p.nav.onLine, false);
  assert.deepEqual([p.rpcs("mark_home").length, p.rpcs("stop_beer").length, p.pushes("home").length], [1, 1, 1]); assert.match(p.text(), /Gruppen vet att du är hemma/);
  const w = phone({ wrongFlag: true, walk: { id: 5, live: true, group_id: "g1" } }); w.PN.home.arrived("walk", { sure: true }); await w.run(1000);
  assert.equal(w.rpcs("walk_end").length, 1, "the alarm goes off"); assert.equal(w.rpcs("mark_home").length, 1);
});
test("no answer: the round ends at the first step (five steps of 15 s each would be a minute of 'Säger till gruppen')", async () => {
  const p = phone({ online: false }); p.PN.home.door().click(); await p.settle(); assert.equal(p.calls.length, 1); assert.equal(p.PN.home.state().pend, true);
});
const WALK = { id: 5, live: true, group_id: "g1" };
const offlineHome = async (o) => { const p = phone({ online: false, walk: { ...WALK }, ...o }); p.PN.home.arrived("walk", { sure: true }); await p.settle(); return p; };
test("'hemma' with no network in Följ mig hem, then the phone kills the app: the walk ends with the first contact, and the friends get their push", async () => {
  const a = await offlineHome(); assert.match(a.text(), /Inget nät\. Gruppen vet det inte än\. Håll appen öppen, eller skicka sms\./); assert.equal(a.S.ended, 1, "the sharing is over on this phone at once");
  const b = phone({ now: a.now() + 20 * 60e3, end: a.S.end, store: Object.fromEntries(a.store), walk: null });   // the new start does not know the walk yet: no walk_poll has been answered
  b.w.PNHOME.onAuthed(); await b.run(4000);
  assert.deepEqual(b.rpcs("walk_end").map((c) => [c.body.p_id, c.body.p_reason]), [[5, "home"]]); assert.deepEqual(b.pushes("walk_home").map((c) => c.body.walk_id), [5]);
  assert.deepEqual([b.rpcs("mark_home").length, b.rpcs("stop_beer").length, b.pushes("home").length], [1, 1, 0], "one push: to those who followed, as with a good network"); assert.equal(b.PN.home.state().pend, false);
  await b.run(30 * 60e3); assert.deepEqual([b.rpcs("walk_end").length, b.rpcs("mark_home").length, b.pushes("walk_home").length], [1, 1, 1], "once");
});
test("a new beer before the net is back: 'hemma' is forgotten, but the walk still ends (the friends must not get an alarm)", async () => {
  const p = await offlineHome({ fix: { ...FAR, acc: 20, at: Date.parse("2026-11-21T00:40:00Z") } }); p.w.PNHOME.onBeerAccepted({}, {}); assert.equal(p.PN.home.state().home, false); p.A.myNight = () => ({ count: 7, expires: p.S.end, lastTap: p.now() + 1 });
  await p.online(true); await p.run(4000); assert.equal(p.rpcs("walk_end").length, 1); assert.equal(p.rpcs("mark_home").length, 0, "out again"); assert.equal(p.PN.home.state().home, false);
});
test("the card never says 'they know' while the end of the walk still waits: no contact is no contact", async () => {
  const p = phone({ online: false, walk: { ...WALK } }); p.w.X8 = { off: () => false }; p.PN.home.arrived("walk", { sure: true }); await p.run(500); assert.match(p.text(), /Ingen kontakt med servern\. Håll appen öppen, eller skicka sms\./); assert.doesNotMatch(p.text(), /vet att du är hemma/);
  p.w.X8 = null; await p.online(true); await p.run(3000); assert.match(p.text(), /De som följde dig vet att du är hemma/);
  let open; const q = phone({ walk: { ...WALK }, wrongFlag: true, rpc: { walk_end: () => new Promise((r) => { open = () => r({ data: {} }); }) } }); q.w.X8 = { off: () => false }; q.PN.home.arrived("walk", { sure: true }); await q.run(500); assert.match(q.text(), /Säger till gruppen …/); open(); await q.settle(); assert.match(q.text(), /De som följde dig vet/);
});
test("a beer that had waited lands before the end of the walk: it is no new evening, 'hemma' is still marked", async () => {
  const p = phone({ online: false, walk: null }); p.w.LATER.put("walk", { id: 5 }); await p.settle(); p.A.myNight = () => ({ count: 7, expires: p.S.end, lastTap: p.now() + 2000 });   // app-hud.js saveNight: lastTap = when it landed
  await p.run(1000); await p.online(true); await p.run(4000); assert.equal(p.rpcs("walk_end").length, 1); assert.equal(p.rpcs("mark_home").length, 1); assert.equal(p.PN.home.state().home, true);
});
test("the clock of the phone is 2 hours behind: my check-in from before 'hemma' is not a new one; a real new one is", async () => {
  const at = Date.parse("2026-11-21T00:32:00Z"), ci = { id: "b1", name: "Pitchers", lat: 60.14997, lng: 15.18679, at: at - 50 * 60e3 }, p = phone({ now: at - 2 * H1, ci, rpc: { check_out: { error: { message: "500" } } } });   // the server still has it
  p.w.X8 = { off: () => false, server: () => ({ skew: 2 * H1 }) }; p.PN.home.arrived("night", { sure: true }); await p.settle(); p.w.PNHOME.onPoll(); await p.settle(); assert.equal(p.PN.home.state().home, true);
  await p.run(30 * 60e3); p.S.ci = { ...ci, id: "b2", at: p.now() + 2 * H1 - 60e3 }; p.w.PNHOME.onPoll(); await p.settle(); assert.equal(p.PN.home.state().home, false);
});
test("'Ångra' and 'Jag är hemma' again while the first call hangs: the second one goes out too", async () => {
  let open; let n = 0; const p = phone({ rpc: { mark_home: () => (n++ ? { data: { ok: true } } : new Promise((r) => { open = () => r({ data: { ok: true } }); })) } });
  p.PN.home.door().click(); await p.settle(); p.btn(/Ångra/).click(); await p.settle(); p.PN.home.arrived("night", { sure: true }); await p.settle(); open(); await p.run(500); assert.equal(p.PN.home.state().pend, false); assert.equal(p.pushes("home").length, 1);
});
test("Ångra before the net is back: the walk goes on as before, its end never goes out", async () => {
  const p = await offlineHome(); p.btn(/Ångra/).click(); await p.settle(); await p.online(true); await p.run(60e3);
  assert.equal(p.rpcs("walk_end").length, 0); assert.doesNotMatch(p.toasts.map((t) => t.t).join(" "), /Delningen är av/);
});
test("Följ mig hem: every own tap goes to the one 'Jag är hemma' (js/hemma.js); only the arrival by itself at the door calls the server from hemfolj.js", async () => {
  const src = (f) => functionSource(fs.readFileSync(DOCS + "/js/hemfolj.js", "utf8"), f), dead = { error: { message: "timeout" }, status: 0 };
  const go = (code) => { const p = phone({ online: false, walk: { ...WALK } }), out = []; Object.assign(p.w, { mine: { ...WALK }, onMine: (m) => out.push(m), A: { toast: (t) => out.push(t) }, L: (x) => x, dead, call: (n) => { out.push(n); return new Promise(() => {}); } }); vm.runInContext(src("keepHome") + src("arrive") + code, p.w); return [p, out]; };
  const [p, out] = go("; arrive(false, { sure: true })"); await p.settle(); assert.match(p.text(), /Skönt att du är hemmaInget nät\. Gruppen vet det inte än\. Håll appen öppen, eller skicka sms\..*Skicka smsGodnattInte hemma\?Ångra/); assert.equal(out.length, 0, "no second way out"); assert.ok(p.w.LATER.has("walk:5"));
  p.btn(/Ångra/).click(); await p.settle(); assert.ok(!p.w.LATER.has("walk:5"), "a wrong tap: the walk goes on, nobody hears 'hemma'"); assert.ok(p.S.walk, "also on this phone");
  const [q, o2] = go("; arrive(true); keepHome(5, dead)"); await q.settle(); assert.deepEqual(o2.slice(0, 2), ["walk_end", null]); assert.ok(q.w.LATER.has("walk:5")); assert.match(String(o2[2]), /Hemma\. Gruppen får veta det när du har nät/);
});
test("'Skicka sms' stands on the card only when there is no contact", async () => {
  const p = phone(); p.PN.home.door().click(); await p.settle(); assert.equal(p.btn(/Skicka sms/), null); const q = phone({ online: false }); q.PN.home.door().click(); await q.settle(); assert.ok(q.btn(/Skicka sms/)); await q.online(true); await q.run(3000); assert.equal(q.btn(/Skicka sms/), null);
});
test("'Ångra' while 'mark_home' is on its way: the server may get them in the wrong order, so it is taken back once more", async () => {
  let open; const p = phone({ rpc: { mark_home: () => new Promise((r) => { open = () => r({ data: { ok: true } }); }) } }); p.PN.home.door().click(); await p.settle(); p.btn(/Ångra/).click(); await p.settle(); const n = p.rpcs("unmark_home").length; open(); await p.run(100); assert.equal(p.rpcs("unmark_home").length, n + 1); assert.equal(p.PN.home.state().home, false);
  let o1, o2; const q = phone({ rpc: { stop_beer: () => new Promise((r) => { o1 = () => r({ data: null }); }), post_group_msg: () => new Promise((r) => { o2 = o2 || []; o2.push(() => r({ data: { id: 1 } })); }) } }); q.PN.home.done("walk", { walk: true, auto: true }); await q.settle(); q.btn(/Ångra/).click(); await q.settle();
  o1(); await q.settle(); o2.forEach((f) => f()); await q.run(500); assert.equal(q.rpcs("show_pin").length, 2, "the pin once more"); assert.equal(q.lines().length, 2, "but the line to the groups only once");
});
test("I have said 'hemma' and it waits: the alarm clock asks no question, it sends the answer", async () => {
  const p = await offlineHome(); await p.online(true); p.calls.length = 0;
  p.PN.home.question({ walk_id: 5, reminded_at: new Date(p.now()).toISOString() }, { skew: () => 0, tick() {}, call: () => Promise.resolve({}), data: () => null, set() {} }); await p.settle();
  assert.equal(p.card(), null); assert.equal(p.rpcs("walk_end").length, 1);
});
const MIN = 60e3, home = async (x) => { await x.p.PN.home.arrived("night", { sure: true }); await x.p.settle(); };
test("all drinks of the night waited for the net, then 'Jag är hemma': the group is told when the drinks are in (before, 'hemma' was lost)", async () => {
  const x = world({ online: false, count: 3 }); for (const m of [40, 25, 15]) x.w.OUTBOX.add({ noPlace: true, at: x.p.now() - m * MIN });
  await home(x); await x.p.online(true); await x.p.run(MIN);
  assert.ok(x.s.home > 0, "the group list and 'Kom alla hem?' know it"); assert.equal(x.s.row.n, 3); assert.match(x.p.text(), /Gruppen vet att du är hemma/); assert.equal(x.p.PN.home.state().pend, false);
  const late = x.s.seq.lastIndexOf("add_late_drinks"); assert.ok(x.s.seq.indexOf("push:home", late) > late, "the push goes after the drinks"); const n = x.s.seq.length; x.w.PNHOME.onPoll(); await x.p.run(30 * MIN); assert.equal(x.s.seq.length, n, "then it is quiet");
});
test("the first drinks of the night wait for the net and I am not checked in: I am out, so the button is there and 'hemma' arrives (before: nothing happened)", async () => {
  const x = world({ online: false, count: 0, beer: null, ci: null }); assert.equal(x.p.PN.home.door(), null); x.w.OUTBOX.add({ noPlace: true, at: x.p.now() - 15 * MIN }); assert.match(x.p.PN.home.door().textContent, /Jag är hemma/);
  await home(x); await x.p.online(true); await x.p.run(MIN); assert.ok(x.s.home > 0); assert.ok(x.s.seq.includes("push:home"));
});
test("js/outbox.js: a lost answer and then a clear 'not now': an older beer on the server does not make this one disappear", async () => {
  let n = 0; const T = Date.parse("2026-11-21T00:32:00Z"), x = world({ now: T, row: { n: 1, o: 0, at: T - 155e3, stopped: false } }), post = x.p.A.rpc; x.p.A.rpc = (f, b) => (f === "post_beer_v2" && !n++ ? Promise.resolve({ error: { message: "timeout" }, status: 0 }) : post(f, b));
  x.w.OUTBOX.add({ ...LA_PARMA, precise: true }); x.w.OUTBOX.flush("tap"); await x.p.run(30e3); const poll = () => { x.w.X8.pollOk({ me: { beer_at: new Date(x.s.row.at).toISOString() }, server_time: new Date(x.p.now()).toISOString() }); };
  for (let i = 0; i < 30; i++) { poll(); await x.p.run(30e3); } assert.equal(x.s.row.n, 2, "the drink counts"); assert.equal(x.w.OUTBOX.count(), 0);
});
test("the last beer at the bar waited for the net: it does not put my pin back after 'Jag är hemma', and the group gets ONE push", async () => {
  const x = world({ online: false, row: { n: 3, o: 0, at: Date.parse("2026-11-20T23:52:00Z"), stopped: false } }); x.w.OUTBOX.add({ ...LA_PARMA, precise: true, at: x.p.now() - 4 * MIN });
  await home(x); await x.p.online(true); await x.p.run(2 * MIN);
  assert.equal(x.s.row.n, 4, "the beer counts"); assert.equal(x.s.row.stopped, true, "no pin at the bar"); assert.equal(x.s.seq.filter((q) => q === "push:home").length, 1); assert.equal(x.p.PN.home.state().home, true);
});
test("the net comes while 'hemma' is on its way: the drinks are in after that round started, and it still goes once more", async () => {
  let open; const x = world({ online: false, count: 1, rpc: { stop_beer: () => new Promise((r) => { open = () => r({ data: null }); }) } }); x.w.OUTBOX.add({ noPlace: true, at: x.p.now() - 20 * MIN });
  await home(x); await x.p.online(true); await x.p.run(5000); assert.equal(x.s.row.n, 1); assert.equal(x.s.home, null); open(); await x.p.run(1000); assert.ok(x.s.home > 0);
});
test("a drink AFTER 'Jag är hemma' = out again, also when it waits for the net; a beer tapped BEFORE it is not", async () => {
  const bar = { fix: { ...FAR, acc: 20, at: Date.parse("2026-11-21T01:30:00Z") } }, x = world({ online: false, ...bar }); await home(x); await x.p.run(5 * MIN); x.w.OUTBOX.add({ ...LA_PARMA, precise: true }); assert.equal(x.p.PN.home.state().home, false);
  const y = world(bar); const id = y.w.OUTBOX.begin({ ...LA_PARMA, precise: true }); await y.p.run(3000); await home(y); await y.p.run(2000); y.w.OUTBOX.end(id); y.w.PNHOME.onBeerAccepted({}, {}); await y.p.run(1000);
  assert.equal(y.p.PN.home.state().home, true, "a slow answer"); assert.equal(y.s.seq.filter((q) => q === "stop_beer").length, 2, "the pin goes away again");
  await y.p.run(MIN); y.w.OUTBOX.end(y.w.OUTBOX.begin({ ...LA_PARMA, precise: true })); y.w.PNHOME.onBeerAccepted({}, {}); assert.equal(y.p.PN.home.state().home, false, "a new beer");
});
test("no network: ONE message. My answer 'Hemma' waits with the rest, no red 'Det gick int'' over the card; 'Ångra' takes it back the same way", async () => {
  const src = functionSource(fs.readFileSync(DOCS + "/js/pnui.js", "utf8"), "setIkv"); assert.match(src, /if \(!\(o && o\.local\)\) call\("ikvall_set"/);
  const st = (p) => p.rpcs("ikvall_set").map((c) => c.body.p_st), p = phone({ online: false }); p.PN.home.door().click(); await p.settle(); assert.equal(p.toasts.length, 0); assert.equal(p.ikv(), "hemma"); assert.match(p.text(), /Inget nät\. Gruppen vet det inte än/);
  await p.online(true); await p.run(3000); assert.deepEqual(st(p), ["hemma"]); assert.equal(p.PN.home.state().pend, false); await p.online(false); p.btn(/Ångra/).click(); await p.settle(); assert.equal(p.ikv(), "ute"); assert.ok(!p.toasts.some((t) => /Det gick int'/.test(t.t)));
  await p.online(true); await p.run(3000); assert.deepEqual(st(p), ["hemma", "ute"]); p.w.PNHOME.onPoll(); await p.run(60e3); assert.deepEqual(st(p), ["hemma", "ute"], "once");
  const a = phone({ online: false }); a.PN.home.quiet("hemma"); await a.settle(); assert.equal(a.toasts.length, 0, "auto-home: nobody tapped, so no red line"); assert.equal(a.ikv(), "hemma");
});
test("the signal comes back after 05:00: nothing old is sent", async () => {
  const p = phone({ online: false });
  p.PN.home.door().click(); await p.settle();
  await p.run(4 * 3600e3); await p.online(true); await p.run(3000);
  assert.equal(p.rpcs("mark_home").length, 0); assert.equal(p.pushes("home").length, 0);
});
test("at home all evening: 'Hemma' is only my answer, no push", async () => {
  const p = phone({ beer: null, ci: null, count: 0 });
  await p.PN.home.arrived("seg"); await p.settle();
  assert.equal(p.ikv(), "hemma"); assert.equal(p.calls.length, 0);
});
test("auto-home: the group list says hemma, but nobody gets a push", async () => {
  const p = phone(); p.PN.home.done("auto", { auto: true }); await p.settle();
  assert.equal(p.rpcs("mark_home").length, 1); assert.equal(p.pushes("home").length, 0);
});
test("the small 'Hemma' in Min kväll is the same thing when I was out tonight", async () => {
  const p = phone(); p.w.PNUI.setIkv("hemma"); await p.settle();
  assert.equal(p.rpcs("mark_home").length, 1); assert.equal(p.pushes("home").length, 1); assert.equal(p.ikv(), "hemma");
});
test("a live walk: my tap is written down before it goes out (js/later.js), then the walk ends and the alarm goes off", async () => {
  let paper = ""; const p = phone({ walk: { id: 5, live: true, group_id: "g1" }, rpc: { walk_end: () => { paper = p.store.get("olnu.later") || ""; return { data: {} }; } } }); p.PN.home.door().click(); await p.settle();
  assert.match(paper, /"walk:5"/, "the phone is locked in the next second: the next start must know it"); assert.equal(p.rpcs("walk_end").length, 1); assert.equal(p.rpcs("mark_home").length, 1); assert.equal(p.pushes("walk_home").length, 1); assert.equal(p.pushes("home").length, 0); assert.match(p.text(), /De som följde dig vet att du är hemma/);
});
test("Ångra: pin and check-in come back, and the groups that got the push are told", async () => {
  const p = phone(); p.PN.home.door().click(); await p.settle();
  p.btn(/Ångra/).click(); await p.settle();
  assert.equal(p.rpcs("show_pin").length, 1); assert.equal(p.rpcs("check_in").length, 1); assert.equal(p.ikv(), "ute");
  assert.deepEqual(p.lines(), ["Jag är inte hemma än. Det blev fel nyss.", "Jag är inte hemma än. Det blev fel nyss."]);
});
const NOT_YET = "Jag är inte hemma än. Det blev fel nyss.";
test("Ångra while the push is on its way: my friends can have it already, so the group is told", async () => {
  let p; p = phone({ push: (b) => (b.event === "home" ? new Promise((r) => p.w.setTimeout(() => r({ data: { sent: 4 } }), 5000)) : { data: { sent: 1 } }) });
  p.PN.home.door().click(); await p.settle(); await p.run(2000); p.btn(/Ångra/).click(); await p.run(10000);
  assert.deepEqual(p.lines(), [NOT_YET, NOT_YET]); assert.match(p.toasts.at(-1).t, /Vi har sagt till gruppen att du inte är hemma/); assert.equal(p.PN.home.state().home, false, "the late answer does not bring 'hemma' back");
});
test("Ångra with no network: the text says that the group still thinks I am home, and the line + my pin go out when the net is back, also after a restart", async () => {
  const p = phone(); p.PN.home.door().click(); await p.settle(); await p.online(false); p.btn(/Ångra/).click(); await p.settle();
  assert.match(p.toasts.at(-1).t, /gruppen tror att du är hemma\. Vi försöker igen/); assert.ok(p.toasts.at(-1).err); assert.equal(p.lines().length, 0);
  const q = phone({ now: p.now() + 60e3, end: p.S.end, store: Object.fromEntries(p.store) });
  for (const x of [p, q]) { await x.online(true); x.w.PNHOME.onAuthed(); await x.run(3000); assert.deepEqual(x.lines(), [NOT_YET, NOT_YET]); assert.equal(x.rpcs("show_pin").length, 1); assert.match(x.toasts.at(-1).t, /Nu vet gruppen att du inte är hemma/); x.w.PNHOME.onPoll(); await x.run(60e3); assert.equal(x.lines().length, 2, "once"); }
});
test("Ångra, or a new drink after 'hemma': the server forgets the 'hemma' too (unmark_home), also when the net was gone; an old server without it is fine", async () => {
  const say = (p) => p.calls.filter((c) => /mark_home/.test(c.rpc || "") && c.net).map((c) => c.rpc).join(" ");
  const a = phone(); a.PN.home.door().click(); await a.settle(); await a.online(false); a.btn(/Ångra/).click(); await a.settle(); await a.online(true); await a.run(3000); assert.equal(say(a), "mark_home unmark_home"); a.w.PNHOME.onPoll(); await a.run(H1 / 60); assert.equal(say(a), "mark_home unmark_home", "once");
  const b = phone({ fix: { ...FAR, acc: 20 } }); b.PN.home.arrived("night", { sure: true }); await b.settle(); b.w.PNHOME.onBeerAccepted({}, {}); await b.settle(); assert.equal(say(b), "mark_home unmark_home"); assert.equal(b.lines().length, 0);
  const s = phone(); s.PN.home.door().click(); await s.settle(); s.w.PNHOME.onBeerAccepted({}, {}); await s.settle(); assert.equal(s.PN.home.state().home, true, "one more on my own sofa: still home"); assert.equal(say(s), "mark_home mark_home"); assert.equal(s.rpcs("stop_beer").length, 2, "and no pin at my home");
  await s.run(60e3); s.PN.home.drank(s.now()); await s.settle(); assert.equal(s.PN.home.state().home, true); assert.equal(s.rpcs("stop_beer").length, 3, "the same for a cider (js/drinks.js calls drank())");
  const c = phone({ rpc: { unmark_home: { error: { code: "PGRST202", message: "missing" }, status: 404 } } }); c.w.U.missing = (e) => e.code === "PGRST202"; c.PN.home.door().click(); await c.settle(); c.btn(/Ångra/).click(); await c.settle(); c.w.PNHOME.onPoll(); await c.run(5000); assert.equal(say(c), "mark_home unmark_home");
  const d = phone({ online: false }); d.PN.home.door().click(); await d.settle(); d.btn(/Ångra/).click(); await d.settle(); await d.online(true); await d.run(5000); assert.doesNotMatch(say(d), /(^| )mark_home/); assert.equal(d.lines().length, 0);   // "hemma" had been tried, and a lost answer looks like no network: taking it back does no harm
});
test("the real 'Jag är hemma' after an 'Ångra': the server sends its push once a night, so the group gets a line", async () => {
  let n = 0; const p = phone({ push: (b) => ({ data: { sent: b.event === "home" && n++ ? 0 : 4 } }) }); p.PN.home.door().click(); await p.settle(); p.btn(/Ångra/).click(); await p.settle(); await p.run(H1); p.w.FASTPOS.last.at = p.now(); p.PN.home.door().click(); await p.settle();   // a fresh position at home: one tap
  assert.deepEqual(p.lines().slice(2), ["Nu är jag hemma.", "Nu är jag hemma."]); assert.match(p.text(), /Gruppen vet att du är hemma/);
});
test("Ångra before anything went out: the group hears nothing at all; a new 'Jag är hemma' stops a line that still waits", async () => {
  const p = phone({ online: false }); p.PN.home.door().click(); await p.settle(); p.btn(/Ångra/).click(); await p.settle(); assert.match(p.toasts.at(-1).t, /Ångrat\. Du är ute igen/); await p.online(true); await p.run(60e3); assert.equal(p.lines().length, 0); assert.equal(p.rpcs("show_pin").length, 0);
  const q = phone(); q.PN.home.door().click(); await q.settle(); await q.online(false); q.btn(/Ångra/).click(); await q.settle(); q.PN.home.arrived("night", { sure: true }); await q.settle(); await q.online(true); await q.run(60e3); assert.equal(q.lines().length, 0); assert.equal(q.PN.home.state().home, true);
});
test("the chip asks 'Hemma?' when it is late, I was out and I do not stand at a bar", () => {
  assert.equal(phone({ fix: { ...FAR, acc: 20 } }).PN.home.chip(), "Hemma?");
  assert.equal(phone({ fix: { ...LA_PARMA, acc: 20 } }).PN.home.chip(), "", "at a bar");
  assert.equal(phone({ now: Date.parse("2026-11-20T21:00:00Z"), fix: { ...FAR, acc: 20 } }).PN.home.chip(), "", "22:00");
  assert.equal(phone({ beer: null, ci: null, count: 0, fix: { ...FAR, acc: 20 } }).PN.home.chip(), "", "not out");
});
test("Ta dig hem: first when I am there, else after the ways home. The Hem screen asks for the first one only: it has the row when I am there", () => {
  const at = (o) => { const h = phone(o).PN.home, mk = (x) => x.title; return [h.row(mk, true), h.row(mk, false)]; };
  assert.deepEqual(at({}), ["Jag är hemma", null]); assert.deepEqual(at({ fix: { ...LA_PARMA, acc: 20 } }), [null, "Jag är hemma"]);
});
test("Kom alla hem?: a name only where somebody else in the group used the button", () => {
  const missingOf = phone().PN.home.missing;
  const x = (group_id, name, home, o) => ({ group_id, name, was_out: true, home, is_me: false, ...o });
  assert.deepEqual([...missingOf([x("a", "Lisa", false), x("a", "Oskar", false)])], [], "nobody in the group uses the button: no names");
  assert.deepEqual([...missingOf([x("a", "Lisa", true), x("a", "Oskar", false)])], ["Oskar"]);
  assert.deepEqual([...missingOf([x("a", "Jag", true, { is_me: true }), x("a", "Oskar", false)])], ["Oskar"], "a group of two: only my own tap can show that the group uses the button (changed on purpose, review fault 9)");
});
test("after auto-home at the door the button stays (nobody has been told), and my own tap tells the group", async () => {
  const q = phone(); q.PN.home.done("auto", { auto: true }); await q.settle(); assert.equal(q.pushes("home").length, 0); assert.match(q.PN.home.door().textContent, /Jag är hemmaGruppen får veta/);
  q.PN.home.door().click(); await q.settle(); assert.equal(q.pushes("home").length, 1); assert.match(q.PN.home.door().textContent, /Du är hemma/);
});
test("the group list: 'ej hemma än' only where somebody used the button, and never 'hemma' about a person who is out again", async () => {
  const say = async (list, name) => {
    const out = [], row = { querySelector: () => null, appendChild: (e) => out.push(e.text) }, scope = { A: { LIVE: true, el: (t, o) => o }, off: {}, document: { body: { contains: () => true } }, loadHome: () => Promise.resolve(list), L: (s) => s, hm: () => "01:20", window: { PN: phone().PN } };
    loadFunctions(["statusRow"], scope).statusRow({ id: "a" }, { name }, row); await Promise.resolve(); await Promise.resolve(); return out.join("");
  };
  const x = (name, o) => ({ group_id: "a", name, was_out: true, home: false, live: false, is_me: false, ...o }), lisa = x("Lisa", { home: true, home_at: "x" });
  assert.equal(await say([x("Oskar"), x("Ida")], "Oskar"), "", "nobody uses the button"); assert.match(await say([x("Oskar"), lisa], "Oskar"), /ej hemma än/);
  assert.match(await say([lisa], "Lisa"), /hemma 01:20/); assert.equal(await say([{ ...lisa, live: true }], "Lisa"), "");
});
test("logout and account deletion take the new data away too (x8.js wipe)", () => {
  const s = fs.readFileSync(DOCS + "/js/x8.js", "utf8"), ls = s.slice(s.indexOf("var WIPE_LS = ["), s.indexOf("];", s.indexOf("var WIPE_LS = ["))), pend = /var WIPE_PEND = (\/.*?\$\/)/.exec(s)[1];
  for (const f of ["hemma.js", "sos.js"]) for (const m of fs.readFileSync(DOCS + "/js/" + f, "utf8").matchAll(/"(olnu\.(?:home|sos)[A-Z]\w*)"/g)) assert.ok(ls.includes('"' + m[1] + '"'), m[1] + " (" + f + ") stays on the phone after logout");
  assert.match(pend, /\|sos\)/, "the kept SOS push (a friend's name and place)");
});
test("Ångra after Följ mig hem: it says that the sharing (and the alarm) is off, with a button to start it again", async () => {
  const p = phone({ walk: { id: 5, live: false, group_id: "g1" } }); p.PN.home.done("walk", { walk: true, auto: true }); await p.settle(); assert.match(p.text(), /De som följde dig vet att du är hemma/);
  p.btn(/Ångra/).click(); await p.settle(); assert.match(p.toasts[0].t, /Delningen är av/); assert.match(p.toasts[0].action.label, /Följ mig hem/); assert.equal(p.toasts.length, 1); assert.equal(p.lines().length, 2, "the groups are told");
});
test("a server that always fails: 4 quick tries, then only the minute poll; the card says the truth", async () => {
  const p = phone({ rpc: { mark_home: { error: { message: "500" } } } }); p.PN.home.door().click(); await p.settle(); assert.match(p.text(), /Ingen kontakt med servern\. Håll appen öppen, eller skicka sms\./); await p.run(10 * 60e3); assert.equal(p.rpcs("mark_home").length, 4);
  p.PN.home.onPoll(); await p.settle(); assert.equal(p.rpcs("mark_home").length, 5);
});
test("the question without a saved home does not say that we cannot see you when we can", async () => {
  const p = phone({ home: null, ci: null, fix: { ...FAR, acc: 15 } }); p.w.PNUI.setIkv("hemma"); await p.settle(); assert.match(p.card().textContent, /^Är du hemma nu\?Säger du ja får gruppen veta/);
  const q = phone({ home: null, ci: null, fix: null }); q.w.PNUI.setIkv("hemma"); await q.settle(); assert.match(q.card().textContent, /Vi kan inte se var du är\. Säger du ja/);
});
