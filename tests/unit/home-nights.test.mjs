// Lane fixhome, 1 Jan 2027: 60 random nights for "Jag är hemma". js/hemma.js + js/outbox.js + js/later.js (the real files) against one small server
// with the rules of supabase/schema. The net goes and comes, answers get lost, the phone kills the app, the offline flag is wrong. I tap drinks,
// "Jag är hemma" and "Ångra" in any order. At the end the net is good: then phone, server and group must all say what I said last.
// It found 9 faults in half an hour that no single test had shown. More nights: node tests/unit/home-nights.test.mjs 3000 · one night: ... 1 <seed>
import test from "node:test";
import { phone } from "./home-rig.mjs";
const N = +process.argv[2] || 60, only = process.argv[3];
async function nights() {
const T0 = Date.parse("2026-11-20T21:00:00Z"), END = Date.parse("2026-11-21T04:00:00Z"), FAR = { lat: 60.1562, lng: 15.1795, acc: 20 };
function rnd(seed) { let a = seed * 2654435761 >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let bad = 0; const stat = {};
for (let seed = only ? +only : 1; seed <= (only ? +only : N); seed++) {
  const R = rnd(seed), pick = (a) => a[Math.floor(R() * a.length)], trace = [];
  const walk0 = R() < 0.5, lossy = R() < 0.5 ? 0.12 : 0, wrong = R() < 0.2;
  const S = { row: R() < 0.7 ? { n: 2, o: 0, at: T0 - 3600e3, stopped: false } : null, home: null, walk: walk0, ci: true, claimed: false, heard: [], lines: [], log: [], ikv: "ute", taps: 0 }; if (S.row) S.log.push({ kind: "beer", at: new Date(S.row.at).toISOString() });
  let now = T0, p, W; const drinks = () => (S.row ? S.row.n + S.row.o : 0);
  const srv = {
    post_beer_v2: (b) => { const r = (S.row = S.row || { n: 0, o: 0, at: 0, stopped: true }); if (r.at && p.now() - r.at < 600e3) return { accepted: false, wait_seconds: Math.ceil((600e3 - (p.now() - r.at)) / 1000) }; r.n++; r.at = p.now(); r.stopped = !!b.p_hidden; S.log.push({ kind: "beer", at: new Date(p.now()).toISOString() }); return { accepted: true, beer_count: r.n }; },
    add_late_drinks: (b) => { S.keys = S.keys || {}; if (!S.keys[b.p_key]) { S.keys[b.p_key] = 1; S.row = S.row || { n: 0, o: 0, at: 0, stopped: true }; S.row.n += b.p_beers; S.row.o += Object.values(b.p_others).reduce((x, y) => x + y, 0); } return { ok: true, beer_count: S.row.n, other_count: S.row.o, drinks: drinks(), before: 0, undo_until: new Date(p.now() + 120e3).toISOString() }; },
    my_night_log: () => ({ items: S.log.slice() }),
    mark_home: () => { if (!drinks()) return { ok: false, reason: "no_night" }; S.home = S.home || p.now(); return { ok: true }; }, unmark_home: () => { S.home = null; return { ok: true }; },
    stop_beer: () => { if (S.row) S.row.stopped = true; return null; }, show_pin: () => { if (S.row) S.row.stopped = false; return { ok: true }; },
    check_out: () => { S.ci = false; return null; }, check_in: () => { S.ci = true; return { ok: true }; }, walk_end: () => { S.walk = false; return { id: 5, live: false }; },
    my_groups: () => [{ id: "g1", name: "G" }], post_group_msg: (b) => { S.lines.push(b.p_body); S.heard.push(/inte hemma/.test(b.p_body) ? "nothome" : /Nu är jag hemma/.test(b.p_body) ? "home" : "line"); return { id: 1 }; }, ikvall_set: (b) => { S.ikv = b.p_st; return { ok: true }; },
  };
  const lose = (x) => (lossy && R() < lossy ? { error: { message: "timeout" }, status: 0 } : x), go = (k, f) => (b) => lose({ data: f(b || {}) });   // lost = the server has done it, the phone does not know
  let first = true;
  function boot(store, net, ikv) {
    p = phone({ now, end: END, online: net, wrongFlag: wrong, ikv, fix: { ...FAR, at: now }, files: ["x8", "outbox", "later", "alarm", "hemma", "where", "sos", "care"], store, walk: S.walk && first ? { id: 5, live: true, group_id: "g1" } : null, beer: S.row && !S.row.stopped ? { id: 7, lat: 60.15, lng: 15.18, precise: true, created_at: new Date(T0).toISOString() } : null, count: drinks(),
      ci: S.ci ? { id: "b1", name: "Pitchers", lat: 60.14997, lng: 15.18679, at: T0 - 60e3 } : null, rpc: Object.fromEntries(Object.entries(srv).map(([k, f]) => [k, go(k, f)])),
      push: (b) => { if (b.event === "walk_home" && !S.walk && !S.walkTold) { S.walkTold = 1; S.heard.push("walk_home"); } if (b.event === "home") { if (!drinks() || S.claimed) return lose({ data: { sent: 0 } }); S.claimed = true; S.heard.push("home"); return lose({ data: { sent: 4 } }); } return { data: { sent: 1 } }; } });
    W = p.w; Object.assign(W.PN, { myNight: () => ({}), saveNight() {}, tickCooldown() {}, updateCounts() {}, refresh() {} }); W.PN.s.beers = []; W.EXTRAS = { ghostOn: () => false, applyText() {} };
    const rpc0 = p.A.rpc; p.A.rpc = (n, b) => rpc0(n, b).then((r) => { if (!r.error && n === "stop_beer") p.S.beer = null; if (!r.error && n === "show_pin" && S.row) p.S.beer = { id: 7, lat: 60.15, lng: 15.18, precise: true }; if (!r.error && n === "check_out") p.S.ci = null; return r; });
    if (S.walk && p.S.walk) p.store.set("olnu.walkMine", JSON.stringify({ id: 5 }));
    W.HEMFOLJ._arrive = () => { p.A.rpc("walk_end", { p_id: 5, p_reason: "home" }).then((r) => { if (r.error) { W.PN.home.kept(); return; } p.A.invoke("notify-group", { event: "walk_home", walk_id: 5 }); p.S.walk = null; p.store.delete("olnu.walkMine"); W.PN.home.done("walk", { walk: true, auto: false }); }); };
    p.A.myNight = () => ({ count: drinks(), expires: END });
    W.OUTBOX.bind({ live: true, send: (it) => p.A.rpc("post_beer_v2", { p_hidden: it.ghost }).then((r) => (r.error ? { kind: "net" } : r.data.accepted ? (p.S.beer = { id: 7, lat: 60.15, lng: 15.18, precise: true }, W.PNHOME.onBeerAccepted(r.data, { queued: true }), { kind: "ok" }) : { kind: "cooldown", wait: r.data.wait_seconds })) });
    W.PNHOME.onAuthed(); first = false;
  }
  const poll = async () => { if (!net) return; W.X8.pollOk({ me: { beer_at: S.beerAt || (S.row && S.row.at ? new Date(S.row.at).toISOString() : null) }, server_time: new Date(p.now()).toISOString() }); p.S.beer = S.row && !S.row.stopped ? { id: 7, lat: 60.15, lng: 15.18, precise: true } : null; if (!p.w.LATER.has("walk:5")) { p.S.walk = S.walk ? { id: 5, live: true, group_id: "g1" } : null; if (p.S.walk) p.store.set("olnu.walkMine", JSON.stringify({ id: 5 })); else p.store.delete("olnu.walkMine"); } W.PNHOME.onPoll(); W.LATER.onPollData(); W.OUTBOX.flush("poll"); await p.settle(); };
  let net = R() < 0.6, want = "out", toldBefore = 0; boot({}, net, "ute"); await p.settle();
  for (let i = 0, n = 6 + Math.floor(R() * 12); i < n; i++) {
    const op = pick(["net", "time", "time", "drink", "drink", "hemma", "hemma", "undo", "kill", "poll"]);
    if (op === "net") { net = !net; await p.online(net); } if (op === "time") await p.run(pick([1e3, 5e3, 30e3, 120e3, 11 * 60e3]));
    if (op === "drink" && W.OUTBOX.count() < 9 && p.now() - (S.tap || 0) > 601e3) { S.tap = p.now(); const r = W.OUTBOX.add({ lat: 60.15, lng: 15.18, precise: true, kind: pick(["", "", "vin"]) ? "" : "" }); if (r.ok) { S.taps++; want = "out"; W.OUTBOX.flush("tap"); } await p.run(1500); }
    if (op === "hemma") { await W.PN.home.arrived("night", { sure: true }); await p.run(pick([5, 300, 3000])); want = "home"; }
    if (op === "undo" && W.PN.home.state().home) { W.PN.home.undo(); want = "out"; await p.run(pick([5, 300, 3000])); }
    if (op === "kill") { now = p.now() + pick([1e3, 60e3, 900e3]); const st = Object.fromEntries(p.store), ik = p.ikv(); boot(st, net, ik); await p.run(pick([0, 2000])); }
    if (op === "poll") await poll();
    now = p.now(); trace.push(op + (net ? "" : "*") + ":" + want);
  }
  net = true; await p.online(true); for (let i = 0; i < 90; i++) { await poll(); await p.run(20e3); }
  const st = W.PN.home.state(), err = [], last = S.heard.filter((x) => x !== "line").pop(), e = (c, t) => { if (c) err.push(t); };
  e((want === "home") !== st.home, "phone says " + st.home); e(st.pend, "still pending"); e(W.OUTBOX.count() > 0, "drinks left " + W.OUTBOX.count());
  if (want === "home" && drinks()) { e(!S.home, "server: not home"); e(!S.row.stopped, "pin is up"); e(S.ikv !== "hemma", "ikv " + S.ikv); if (walk0) e(S.walk, "walk is live"); if (!S.heard.some((x) => /home$/.test(x) && x !== "nothome")) e(true, "nobody heard it"); if (last === "nothome") e(true, "the group thinks that I am not home"); }
  if (want === "out") { e(!!S.home, "server: home"); }
  e(S.heard.filter((x) => x === "walk_home").length > 1, "two walk pushes"); e(drinks() !== S.taps + (S.log[0] && Date.parse(S.log[0].at) < T0 ? 2 : 0), "drinks " + drinks() + " taps " + S.taps);
  if (err.length) { bad++; err.forEach((x) => { const k = x.replace(/\d+/g, "#"); stat[k] = (stat[k] || 0) + 1; }); if (bad <= 6) console.log("seed", seed, { walk0, lossy, wrong }, err.join("; "), "|", trace.join(" "), "|", S.heard.join(",")); }
}
  if (bad) throw new Error(bad + " of " + N + " nights end wrong: " + JSON.stringify(stat));
}
test(N + " random nights: at the end the phone, the server and the group say what I said last", nights);
