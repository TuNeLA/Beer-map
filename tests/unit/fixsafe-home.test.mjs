// Lane fixsafe, 2 January 2027: what the bug hunt found in "hemma", Följ mig hem, auto-home and auto check-in (plan/night-2jan/bugs/hunt-safety.json in the ops repo: 1, 3 to 6, 13, 15 to 17, 19, 21 to 24, hunt-cross-6).
// Three rules: only the phone that logged the night is "me" · a locked phone sends at once what waits · no answer does not mean that it did not happen.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { phone, haversine, HOME } from "./home-rig.mjs";
import { DOCS, findFunction } from "./load.mjs";

const NOW = Date.parse("2026-11-21T00:32:00Z"), MIN = 60e3, H = 3600e3, PUB = { lat: 60.17, lng: 15.22 }, iso = (t) => new Date(t).toISOString(), WALK = ["util", "later", "alarm", "sos", "hemma", "hemfolj"];
const load = (p, f) => vm.runInContext(fs.readFileSync(DOCS + "/js/" + f + ".js", "utf8"), p.w, { filename: f + ".js" });
const lockable = (p, answer) => { p.kept = []; p.w.OLNU_CONFIG = { SUPABASE_URL: "https://x", SUPABASE_ANON_KEY: "k" }; p.store.set("olnu.auth", JSON.stringify({ access_token: "t" }));
  p.w.fetch = (u, x) => { assert.equal(x.keepalive, true); p.kept.push({ fn: u.split("/").pop(), body: JSON.parse(x.body) }); return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(answer || '{"sent":4}') }); }; return p; };
const fire = (p, hidden) => { p.doc.hidden = hidden; p.doc.visibilityState = hidden ? "hidden" : "visible"; (p.doc.on.visibilitychange || []).forEach((f) => f()); };
const slow = (p, f, ms = 350) => (b) => { const d = f(b); return new Promise((r) => p().w.setTimeout(() => r(d), ms)); };
const walker = (p) => { p.w.HEMFOLJ.init(p.A); p.nav.geolocation = { watchPosition: (ok, no) => { p.gps = (q, acc = 15) => ok({ coords: { latitude: q.lat, longitude: q.lng, accuracy: acc } }); p.nogps = no; return 1; }, clearWatch() { p.gps = null; }, getCurrentPosition() {} }; return p; };
const banner = (p) => { const b = p.doc.body.kids.find((e) => e.id === "hf-banner"); return b && !b.hidden ? b.getAttribute("data-html").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : ""; };

/* ---------- Följ mig hem ---------- */
function start(o = {}) {   // the real start sheet: two friends, one tap on "Starta"
  const s = { walk: null, starts: 0, timers: 0 }; let body; s.p = walker(phone({ files: WALK, ci: null, ...o, rpc: { friend_list: { data: { people: [{ key: "k1", name: "Ida", groups: [{ id: "g1", name: "Gänget" }] }, { key: "k2", name: "Oskar", groups: [{ id: "g1", name: "Gänget" }] }], groups: [{ id: "g1", name: "Gänget", n: 3 }] } },
    walk_poll: () => ({ data: { now: iso(s.p.now()), mine: s.walk, watching: [] } }), walk_ping: (b) => ({ data: { ...s.walk, ok: true } }), walk_start: (b) => { s.starts++; if (!(o.never)) s.walk = { id: 9, live: true, lat: b.p_lat, started_at: iso(s.p.now()), group_id: "g1", group_name: "Gänget", n: 2, watching: 0, ends_at: iso(s.p.now() + 2 * H) }; return o.lost ? new Promise((r) => s.p.w.setTimeout(() => r({ data: null, error: { message: "timeout" } }), 15000)) : { data: s.walk }; }, ...o.rpc } }));
  const { p } = s, El = p.doc.body.constructor; El.prototype.append = function (...k) { k.forEach((x) => x && this.appendChild(x)); }; p.doc.body.contains = (x) => x.isConnected;
  p.A.el = (t, a, kids) => { const e = p.doc.createElement(t); Object.entries(a || {}).forEach(([k, v]) => { if (k === "text") e.textContent = v; else if (k === "class") e.className = v; else if (k === "type" || k === "id") e[k] = v; else e.setAttribute(k, v); }); (kids || []).forEach((k) => k && e.appendChild(k)); return e; };
  p.A.btn = (t, c, f) => { const b = p.A.el("button", { text: t, class: c }); b.addEventListener("click", f); return b; }; p.A.openSheet = (t, f) => { body = p.doc.createElement("div"); p.doc.body.appendChild(body); f(body); }; p.A.closeSheet = () => { if (body) body.remove(); };
  p.A.getPosition = () => (o.denied ? Promise.reject({ code: 1 }) : Promise.resolve({ coords: { latitude: 60.1511, longitude: 15.1876, accuracy: 10 } })); p.w.GW = { walkStarted: () => { s.timers++; }, walkTimerNode: () => null, walkHome() {} }; p.nav.userAgent = "";
  s.go = async (ms = 3000) => { p.w.HEMFOLJ.onAuthed(); await p.run(500); p.w.HEMFOLJ.open({}); await p.run(500); body.all().filter((e) => e.tagName === "INPUT").forEach((b) => { b.checked = true; (b.on.change || []).forEach((f) => f()); }); body.all().filter((e) => e.cls.has("hf-go"))[0].click(); await p.run(ms); return s; }; return s;
}
test("1: the app is open on my tablet at home too: it never ends my walk, never sends its own place, and says where the place comes from", async () => {
  const sv = { live: true, by: "", pings: [] }, mine = () => ({ id: 5, live: sv.live, group_id: "g1", n: 2, watching: 1, started_at: iso(NOW), ends_at: iso(NOW + 2 * H), end_reason: sv.reason });
  const dev = (name, store) => walker(phone({ files: WALK, now: NOW, ci: null, fix: null, store, rpc: { walk_poll: () => ({ data: { mine: mine(), watching: [] } }), walk_ping: (b) => { sv.pings.push([name, b.p_lat]); return { data: { ...mine(), ok: true } }; }, walk_end: (b) => { sv.live = false; sv.reason = b.p_reason; sv.by = name; return { data: mine() }; } } }));
  const a = dev("phone", { "olnu.walkDev": '{"id":5}' }), b = dev("tablet", {}); for (const p of [a, b]) { p.w.HEMFOLJ.onAuthed(); await p.run(100); } assert.ok(a.gps, "my phone reads the GPS"); assert.equal(b.gps, undefined, "the tablet does not");
  for (let t = 0; t < 120; t++) { await a.run(1000); await b.run(1000); if (t % 5 === 0) a.gps({ lat: HOME.lat + 0.018, lng: HOME.lng }); } assert.equal(sv.live, true); assert.ok(sv.pings.length > 5 && sv.pings.every((x) => x[0] === "phone")); assert.match(banner(b), /Din plats kommer från telefonen där du startade\./); assert.match(banner(a), /2,0 km kvar/);
  b.w.HEMFOLJ._arrive(false, { sure: true }); await b.run(3000); assert.equal(sv.by, "tablet", "my own tap works there"); await a.run(15e3); const t = a.toasts.at(-1); assert.match(t.t, /En annan av dina enheter sa att du är hemma/); assert.equal(t.action.label, "Starta igen");
});
test("1: a walk that the version before this one started goes on after the update; my own 'Hemma' says nothing about an other device", async () => {
  const mine = { id: 5, live: true, n: 2, ends_at: iso(NOW + 2 * H) }, p = walker(phone({ files: WALK, now: NOW, ci: null, fix: null, store: { "olnu.walkMine": JSON.stringify({ id: 5, at: NOW }) }, rpc: { walk_poll: () => ({ data: { mine, watching: [] } }), walk_ping: { data: { ok: true } }, walk_end: () => { mine.live = false; mine.end_reason = "home"; return { data: mine }; } } }));
  p.w.HEMFOLJ.onAuthed(); await p.run(100); assert.ok(p.gps); for (let i = 0; i < 6; i++) { if (p.gps) p.gps(HOME, 10); await p.run(6000); } assert.equal(p.rpcs("walk_end").length, 1, "at the door for 20 s"); assert.ok(!p.toasts.some((t) => /annan av dina enheter/.test(t.t)));
});
test("5: Följ mig hem with no position: it never says 'vänner ser dig', the sign says what to do, and the friend reads 'ingen plats än'", async () => {
  const s = await start({ denied: true, fix: null }).go(); assert.match(s.p.toasts.at(-1).t, /vännerna ser inte var du är\. Slå på plats för appen\./); assert.ok(!s.p.toasts.some((t) => /vänner ser dig/.test(t.t))); s.p.nogps({ code: 1 }); assert.match(banner(s.p), /Vännerna ser inte var du är\. Slå på plats/);
  const f = phone({ files: WALK, ci: null, rpc: { walk_poll: () => ({ data: { mine: null, watching: [{ id: 9, name: "Lisa", live: true, lat: null, lng: null, acc: null, age_s: null, home_lat: 60.158, home_lng: 15.19 }] } }) } }); f.w.HEMFOLJ.init(f.A); f.w.HEMFOLJ.onAuthed(); await f.run(2000);
  assert.equal(f.toasts[0].t, "Lisa går hem. Vi har ingen plats än."); assert.equal(f.toasts[0].action, undefined, "no button that does nothing"); assert.match(f.w.HEMFOLJ.hudChipsHTML(), /Lisa går hem · ingen plats än/); f.w.HEMFOLJ.hudClick("walkw:9"); assert.match(f.toasts.at(-1).t, /ingen plats än/);
});
test("6: the GPS gives one reading and then nothing: the old place is not sent again as new, and the sign says from when it is", async () => {
  const at = []; let p; p = walker(phone({ files: WALK, now: NOW, ci: null, fix: null, store: { "olnu.walkDev": '{"id":5}' }, rpc: { walk_poll: () => ({ data: { mine: { id: 5, live: true, n: 2, watching: 1, ends_at: iso(NOW + 2 * H) }, watching: [] } }), walk_ping: () => { at.push(p.now()); return { data: { ok: true } }; } } }));
  p.w.HEMFOLJ.onAuthed(); await p.run(100); p.gps({ lat: 60.1511, lng: 15.1876 }); for (let i = 0; i < 30; i++) { await p.run(20e3); p.nogps({ code: 3 }); } assert.ok(at.length >= 2 && at.at(-1) - NOW <= 76e3, "the last ping is of the first minute"); assert.match(banner(p), /Ingen plats just nu\. Vännerna ser var du var kl \d\d:\d\d\./);
  const n = at.length; p.gps({ lat: 60.1521, lng: 15.1876 }); await p.run(5000); assert.equal(at.length, n + 1, "a new reading goes at once"); assert.doesNotMatch(banner(p), /Ingen plats/);
});
test("16: the answer of the start got lost: the app asks the server, finds the walk, and the friends get their push and I my alarm, once", async () => {
  const s = start({ lost: true }); await s.go(25e3); assert.equal(s.starts, 1); assert.equal(s.p.pushes("walk").length, 1); assert.equal(s.timers, 1); assert.ok(s.p.gps); assert.match(s.p.toasts.at(-1).t, /Följ mig hem är på\. 2 vänner ser dig\./); await s.p.run(MIN); assert.equal(s.p.pushes("walk").length, 1); assert.ok(!s.p.toasts.some((t) => /fel/.test(t.t)));
  const n = start({ lost: true, never: true }); await n.go(50e3); assert.match(n.p.toasts.at(-1).t, /Det gick inte fram\. Följ mig hem är inte på\. Försök igen\./); assert.equal(n.p.pushes("walk").length, 0);
  const d = start({ lost: true, never: true, rpc: { walk_poll: { error: { message: "timeout" } } } }); await d.go(50e3); assert.match(d.p.toasts.at(-1).t, /vet inte om Följ mig hem är på/, "no answer at all: no claim");
});
test("15: 'hemma' of earlier tonight is taken back when I start Följ mig hem, and my old pin stays away", async () => {
  const s = start(); await s.p.PN.home.arrived("night", { sure: true }); await s.p.run(5000); assert.equal(s.p.PN.home.state().home, true); await s.p.run(100 * MIN); await s.go(); assert.equal(s.p.PN.home.state().home, false); assert.equal(s.p.rpcs("unmark_home").length, 1); assert.equal(s.p.rpcs("show_pin").length, 0); assert.equal(s.p.ikv(), "ute");
});
const ended = (o) => { const p = walker(phone({ files: WALK, ci: null, fix: null, ...o, rpc: { walk_poll: () => ({ data: { mine: o.mine ? o.mine() : null, watching: [] } }), ...o.rpc } })); return p; };
test("24: the walk ended by itself in the night: the next day nobody gets 'Jag är inte hemma än'", async () => {
  const day = NOW + 9.5 * H, p = ended({ now: day, end: day + 17 * H, beer: null, count: 0, store: { "olnu.walkBack": JSON.stringify({ id: 5, at: NOW }) } }); p.w.HEMFOLJ.onAuthed(); p.w.PNHOME.onAuthed(); await p.run(5000); assert.equal(p.lines().length + p.pushes("msg").length, 0); assert.equal(p.toasts.length, 0); assert.equal(p.store.get("olnu.walkBack"), undefined);
});
test("19: 'Ångra' while 'Hemma' was on its way, and the phone is locked before the line is written down: the note stays, and the group hears it at the next start", async () => {
  const o = { store: { "olnu.walkBack": JSON.stringify({ id: 5, at: NOW - 5000 }), "olnu.homeSaid": JSON.stringify({ n: NOW + 3 * H, at: NOW - 5000, undone: 1, mark: 1, st: "ute" }) }, mine: () => ({ id: 5, live: false, end_reason: "home" }) };
  const a = ended({ ...o, rpc: { unmark_home: () => new Promise(() => {}) } }); a.w.PNHOME.onAuthed(); await a.run(900); a.w.HEMFOLJ.onAuthed(); await a.run(3000); assert.equal(a.lines().length, 0, "the first part of 'Ångra' still hangs"); assert.ok(a.store.get("olnu.walkBack"), "so the note must stay");
  const b = ended({ ...o, now: a.now() + MIN, store: Object.fromEntries(a.store) }); b.w.PNHOME.onAuthed(); b.w.HEMFOLJ.onAuthed(); await b.run(5000); assert.deepEqual(b.lines(), ["Jag är inte hemma än. Det blev fel nyss.", "Jag är inte hemma än. Det blev fel nyss."]); assert.equal(b.store.get("olnu.walkBack"), undefined);
});

/* ---------- the alarm time of the walk (gw.js) ---------- */
function clock(lost) {
  const sv = { due: 0, rem: 0, alert: 0, sets: 0 }, st = () => (sv.due ? { walk_id: 5, minutes: 20, due_at: iso(sv.due), reminded_at: sv.rem ? iso(sv.rem) : null, alert_at: sv.alert ? iso(sv.alert) : null, now: iso(sv.p.now()) } : null);
  sv.turn = () => { const t = sv.p.now(); if (sv.due && !sv.rem && t >= sv.due) sv.rem = t; else if (sv.rem && !sv.alert && t >= sv.rem + 30e3) sv.alert = t; };
  sv.p = phone({ files: ["util", "later", "alarm", "sos", "hemma"], now: NOW, ci: null, rpc: { walk_timer_set: (b) => { sv.sets++; if (lost !== "before") { sv.due = sv.p.now() + b.p_minutes * MIN; sv.rem = sv.alert = 0; } return lost ? new Promise((r) => sv.p.w.setTimeout(() => r({ data: null, error: { message: "timeout" } }), 12000)) : { data: st() }; }, walk_timer_tick: () => { sv.turn(); return { data: { v: 1, mine: st(), alerts: [], push: [] } }; }, walk_timer_ok: () => { sv.due = 0; return { data: { ok: true } }; }, knuff_inbox: { data: [] } } });
  const { w, A } = sv.p; w.location = { search: "", pathname: "/", hash: "" }; w.HEMFOLJ = { _mine: () => ({ id: 5, live: true, group_id: "g1" }), _poll: () => ({ watching: [] }), _track: () => null }; w.DIALEKT = { register() {}, t: (k, v, d) => d || k, has: () => false, list: () => [], pick: () => "", one: () => "", v: () => "" }; w.I18N.L = (s) => s; load(sv.p, "gw"); w.GW.init(A); sv.start = () => { w.GW._wt().pick = 20; w.GW.walkStarted({ id: 5, live: true }); }; return sv;
}
test("16: the server has set the alarm and its answer got lost: no false 'gick inte att sätta', and after 20 minutes my phone asks 'Är du hemma?' before my friends get an alarm", async () => {
  const sv = clock("after"); sv.start(); await sv.p.run(15e3); assert.match(sv.p.toasts.at(-1).t, /^Larm kl 01:52 om du inte hört av dig\./); assert.equal(sv.sets, 1, "it is not set a second time"); await sv.p.run(20 * MIN); assert.match(sv.p.card().textContent, /^Är du hemma\?/); assert.equal(sv.alert, 0);
  const no = clock("before"); no.start(); await no.p.run(80e3); assert.match(no.p.toasts.at(-1).t, /Larmet är inte satt\. Följ mig hem är på ändå\./); assert.ok(no.sets > 1, "it tries again by itself");
});

/* ---------- "Jag är hemma" ---------- */
const late = (o) => { let p; const s = (f) => slow(() => p, f); p = phone({ files: ["util", "later", "alarm", "sos", "hemma"], now: NOW + H, fix: { ...HOME, acc: 12 }, rpc: { mark_home: s(() => ({ data: { ok: true } })), stop_beer: s(() => { p.S.beer = null; return { data: null }; }), check_out: s(() => { p.S.ci = null; return { data: {} }; }), walk_end: s(() => ({ data: { id: 5, live: false } })) }, push: s(() => ({ data: { sent: 4 } })), ...o }); return p; };
test("13: 'Jag är hemma', and the phone is locked half a second later: the push, the check-out and my answer go out at that moment", async () => {
  const p = lockable(late()); p.PN.home.done("night", { push: true }); await p.run(500); assert.equal(p.pushes("home").length, 0); fire(p, true); await p.settle(); assert.deepEqual(p.kept.map((c) => c.fn + (c.body.event ? ":" + c.body.event : "")).sort(), ["check_out", "ikvall_set", "notify-group:home"]);
  p.setNow(NOW + 9 * H); fire(p, false); await p.run(5000); assert.equal(p.pushes("home").length, 0, "nothing comes in the morning");
  const q = late(); q.PN.home.done("night", { push: true }); await q.run(5000); assert.equal(q.pushes("home").length, 1, "the phone stays on: one push as before"); assert.equal(q.rpcs("mark_home").length, 1);
});
test("13: the same in Följ mig hem: the people who follow get their push, also when the phone is locked before the walk has its answer", async () => {
  const p = lockable(late({ walk: { id: 5, live: true, group_id: "g1" } })); p.PN.home.done("walk", { push: true }); await p.run(100); fire(p, true); await p.settle(); assert.deepEqual(p.kept.filter((c) => c.fn === "notify-group").map((c) => [c.body.event, c.body.walk_id]), [["walk_home", 5]]);
});
test("13: 'Jag är okej nu' and the phone is locked before the line has its answer: the push to the friends goes at that moment, and only once", async () => {
  let p; p = lockable(phone({ files: ["util", "later", "alarm", "sos", "hemma"], fix: { ...PUB, acc: 10 }, rpc: { post_group_msg: (b) => (/okej/.test(b.p_body) ? new Promise((r) => p.w.setTimeout(() => r({ data: { id: 1 } }), 350)) : { data: { id: 1 } }) } })); p.PN.sos.open(); await p.settle(); p.btn(/^Skicka SOS/).click(); await p.run(MIN);
  p.btn(/^Jag är okej nu/).click(); await p.run(200); fire(p, true); await p.settle(); assert.equal(p.kept.filter((c) => c.body.event === "msg").length, 2); await p.run(5000); assert.equal(p.kept.filter((c) => c.body.event === "msg").length + p.pushes("msg").length, 2);
});
test("17: the push 'hemma' reached my friends and its answer got lost: 'Ångra' tells them that I am not home", async () => {
  let n = 0; const p = phone({ fix: { lat: 60.1562, lng: 15.1795, acc: 20 }, push: (b) => (b.event !== "home" ? { data: { sent: 1 } } : n++ ? { data: { sent: 0 } } : { data: null, error: { message: "timeout" } }) }); await p.PN.home.arrived("night", { sure: true }); await p.run(25e3); assert.equal(n, 2); p.PN.home.undo(); await p.run(5000); assert.equal(p.lines().filter((l) => /inte hemma än/.test(l)).length, 2);
});

/* ---------- auto-home, auto check-in, the pin that follows ---------- */
const auto = (o) => { const p = phone({ files: ["util", "later", "alarm", "sos", "hemma", "autohome"], now: Date.parse("2026-11-20T17:30:00Z"), end: Date.parse("2026-11-21T04:00:00Z"), ci: null, beer: null, count: 0, ...o }); p.w.PN.s.checkins = []; p.stay = async (q, min, acc = 12) => { for (let i = 0; i < min; i++) { p.w.FASTPOS.last = { at: p.now(), pos: { coords: { latitude: q.lat, longitude: q.lng, accuracy: acc } } }; p.w.AUTOHOME._fix({ lat: q.lat, lng: q.lng, acc }); await p.run(MIN); } }; return p; };
test("3: one beer at home before I go out is no coming home; and when I do come home at 02:30 the group list says it", async () => {
  const T = Date.parse("2026-11-20T17:30:00Z"), p = auto({ count: 1, beer: { id: 7, ...HOME, precise: false, created_at: iso(T - 20e3) } }); p.w.U.meLog("post_beer_v2"); await p.stay(HOME, 5); assert.equal(p.rpcs("mark_home").length + p.rpcs("stop_beer").length, 0); assert.equal(p.PN.home.state().home, false); assert.equal(p.toasts.length, 0);
  p.setNow(T + 2.5 * H); p.w.U.meLog("post_beer_v2"); p.S.beer = { id: 8, ...PUB, precise: true, created_at: iso(p.now()) }; await p.stay(PUB, 3); p.setNow(T + 8 * H); await p.stay(HOME, 5); assert.equal(p.rpcs("mark_home").length, 1); assert.equal(p.S.beer, null); assert.match(p.toasts.at(-1).t, /^Välkommen hem/); await p.stay(HOME, 10); assert.equal(p.rpcs("mark_home").length, 1, "once");
});
test("3: home for an hour, then out again and a new drink: the second time that I come home counts too", async () => {
  const p = auto({ count: 2, ci: { id: "b1", name: "Pitchers", ...PUB, at: Date.parse("2026-11-20T17:00:00Z") } }); p.w.U.meLog("check_in"); await p.stay(PUB, 2); await p.stay(HOME, 5); assert.equal(p.rpcs("mark_home").length, 1); await p.run(H); p.w.U.meLog("post_beer_v2"); p.S.beer = { id: 9, ...PUB, precise: true, created_at: iso(p.now()) }; await p.stay(PUB, 1); p.w.PNHOME.onBeerAccepted({ beer_count: 3 }, {}); await p.settle(); assert.equal(p.PN.home.state().home, false);
  await p.run(H); await p.stay(HOME, 5); assert.equal(p.rpcs("mark_home").length, 2); assert.equal(p.PN.home.state().home, true);
});
test("4: my tablet at home with the app open: it says no 'hemma', checks me out of no bar and moves no pin while I am at the pub", async () => {
  const T = Date.parse("2026-11-20T22:10:00Z"), p = auto({ now: T, ci: { id: "b1", name: "Pitchers", ...PUB, at: T - 30 * MIN }, beer: { id: 7, ...PUB, precise: true, created_at: iso(T - 10 * MIN) } }); p.w.PN.s.meState = { beer_at: iso(T - 10 * MIN) }; p.w.PN.s.checkins = [{ is_mine: true, created_at: iso(T - 30 * MIN) }];
  assert.equal(p.w.U.meHere(), -1); await p.stay(HOME, 6); assert.deepEqual(p.calls, []); assert.equal(p.w.AUTOHOME.state().why, "other_phone"); p.w.U.meLog("post_beer_v2"); assert.equal(p.w.U.meHere(), 1); p.w.PN.s.meState = { beer_at: iso(p.now() + 10 * MIN) }; assert.equal(p.w.U.meHere(), -1, "then my phone logs the next one");
  let ci = { id: "b1", name: "Pitchers", ...PUB, at: T - 30 * MIN }; const sit = async (mark) => { const q = phone({ files: ["util"], now: T, beer: null, count: 0, ci: null, geo: { getCurrentPosition(ok) { ok({ coords: { latitude: HOME.lat, longitude: HOME.lng, accuracy: 30 } }); } }, rpc: { check_out: { data: { ok: true } }, pin_follow: { data: { ok: true, moved: true, lat: HOME.lat, lng: HOME.lng } } } }), w = q.w;
    q.store.set("olnu.locOk", "1"); w.PN.s.checkins = []; if (mark) w.U.meLog("check_in"); q.A.myCheckin = () => ci; q.A.toastClear = () => {}; q.A.me = () => ({ id: 9, beer_count: 3, other_count: 0, expires_at: iso(T + 6 * H), beer_at: iso(T - 10 * MIN), ...PUB }); q.A.myBeer = () => ({ is_mine: true, ...PUB }); w.BARS = { around: () => ({ bars: [], places: [] }) }; w.PRIVACY.inHome = () => false; w.navigator.permissions = null;
    load(q, "autoci"); load(q, "pinfolj"); w.AUTOCI.init(q.A); w.PINFOLJ.init(q.A); await q.settle(); for (let m = 0; m < 6; m++) { w.AUTOCI._tick(); await q.settle(); q.setNow(q.now() + MIN); } return [q.rpcs("check_out").length > 0, q.rpcs("pin_follow").length > 0]; };
  assert.deepEqual(await sit(false), [false, false], "the laptop at home"); assert.deepEqual(await sit(true), [true, true], "the phone that checked in and really left: as before");
});
const BAR = { id: "b1", name: "Pitchers", type: "pub", lat: 60.14997, lng: 15.18679 };
async function flat(down) {   // 6 minutes in a flat over the bar: the app checks me in by itself
  const sv = { ci: null, down: false, push: [] }, T = Date.parse("2026-11-20T20:00:00Z"), p = lockable(phone({ files: ["util", "later"], now: T, beer: null, count: 0, ci: null, geo: { getCurrentPosition(ok) { ok({ coords: { latitude: BAR.lat, longitude: BAR.lng, accuracy: 9 } }); } }, push: (b) => { sv.push.push(b.event); return { data: {} }; }, rpc: { check_in: () => { sv.ci = "Pitchers"; return { data: { ok: true, bar_name: "Pitchers" } }; }, check_out: () => { if (sv.down) return { error: { message: "timeout" } }; sv.ci = null; return { data: { ok: true } }; } } }));
  const w = p.w; w.PN.s.checkins = []; p.store.set("olnu.autoCi", "1"); p.store.set("olnu.locOk", "1"); Object.assign(p.A, { getName: () => "Anton", nightEnd: () => T + 8 * H, toastClear() {}, myCheckin: () => { const c = p.store.get("olnu.checkin"); return c ? JSON.parse(c) : null; } }); w.BARS = { around: () => ({ bars: [{ bar: BAR, d: 2 }], places: [] }), byId: () => BAR }; w.PRIVACY.inHome = () => false; w.navigator.permissions = null; w.FX = { vibrate() {} }; w.CustomEvent = function () {}; p.doc.dispatchEvent = () => {}; w.I18N.L = (s) => s;
  load(p, "autoci"); w.AUTOCI.init(p.A); await p.settle(); for (let m = 0; m < 9 && !sv.ci; m++) { w.AUTOCI._tick(); await p.settle(); if (!sv.ci) p.setNow(p.now() + MIN); } sv.t = p.toasts.at(-1); sv.p = p; sv.undo = async () => { sv.down = down; sv.t.action.fn(); await p.settle(); }; return sv;
}
test("21: 'Ångra' on an automatic check-in: the friends have not heard of it yet, and it is taken back also on a bad network", async () => {
  const a = await flat(false); assert.match(a.t.t, /^Incheckad på Pitchers/); assert.deepEqual(a.push, [], "no push while 'Ångra' stands there"); await a.undo(); await a.p.run(MIN); assert.deepEqual(a.push, []); assert.equal(a.ci, null);
  const b = await flat(true); await b.undo(); assert.match(b.p.toasts.at(-1).t, /^Ångrat här\. Dina vänner kan se dig på Pitchers tills du har nät/); assert.equal(b.p.A.myCheckin(), null); b.down = false; await b.p.run(MIN); assert.equal(b.ci, null, "the server has it as soon as the net is back"); assert.deepEqual(b.push, []);
  const c = await flat(false); await c.p.run(9000); assert.deepEqual(c.push, ["checkin"], "no 'Ångra': the push after 8 s, one"); const d = await flat(false); fire(d.p, true); assert.deepEqual(d.p.kept.map((x) => x.body.event), ["checkin"], "the phone is locked: at that moment");
});

/* ---------- the rest ---------- */
test("22: an alarm over the introduction answers a tap: its holder never gets 'inert'", () => {
  const src = fs.readFileSync(DOCS + "/js/app-account.js", "utf8"), keep = /var INERT_KEEP = (\{[^}]*\})/.exec(src)[1]; assert.equal(new Function("return " + keep)()["pn-alarm"], 1); assert.match(findFunction("introInert").src, /INERT_KEEP\[n\.id\]/); assert.match(fs.readFileSync(DOCS + "/js/alarm.js", "utf8"), /host\.id = "pn-alarm"/);
});
test("23: nobody touches the alarm: the screen may go dark after 5 minutes. A touch lights it again. My own SOS keeps it for an hour", async () => {
  const held = {}, p = phone({ fix: { ...PUB, acc: 10 } }); p.PN.wakelock = { on: (k) => { held[k] = 1; }, off: (k) => { delete held[k]; } }; const off = p.PN.alarm(p.PN.alarm.card({ kind: "quiet", title: "x" }), { key: "a", kind: "quiet", tones: true });
  await p.run(4 * MIN); assert.ok(held.alarm); await p.run(2 * MIN); assert.equal(held.alarm, undefined); const host = p.doc.body.all().find((e) => e.id === "pn-alarm"); host.on.pointerdown.forEach((f) => f({})); assert.ok(held.alarm); off(); assert.equal(held.alarm, undefined); await p.run(MIN);
  p.PN.sos.open(); await p.settle(); p.btn(/^Skicka SOS/).click(); await p.run(30 * MIN); assert.ok(held.alarm, "it reads my place and tries again only while the app runs"); await p.run(45 * MIN); assert.equal(held.alarm, undefined);
});
test("hunt-cross-6: 'Blockera' goes out twice (wifi to 4G): the first answer 'yes' counts, and no red line comes after it", async () => {
  let n = 0, p; p = phone({ files: ["later"], rpc: { block_user: () => { const first = !n++; return new Promise((r) => p.w.setTimeout(() => r(first ? { error: { message: "timeout" } } : { data: { ok: true, name: "Lisa" } }), first ? 15000 : 1000)); } } });
  let got = null; p.w.LATER.put("block", { kind: "person", ref: "x", name: "Lisa" }).then((r) => { got = r; }); await p.run(3000); p.w.LATER.flush("online"); await p.run(20e3); assert.equal(n, 2); assert.equal(got.state, "sent"); assert.equal(got.data.name, "Lisa"); assert.equal(p.w.LATER.list().length, 0);
});
