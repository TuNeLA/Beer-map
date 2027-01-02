// lane chat (1 Jan 2027, research R5-groups): the small repairs of part 4, new lines in the group chat, answer to one line, links.
// The real docs/ code in a vm. The browser part is tests/e2e/chat-pw.js.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { DOCS, loadScript, functionSource } from "./load.mjs";
const rd = (f) => fs.readFileSync(path.join(DOCS, f), "utf8");

/* ---------- part 4: small repairs ---------- */
test("F6: a friend who says no to a call-out gets a warm no, the same words in every dialect, and in English", () => {
  const src = rd("js/i18n.js"), lines = [...src.matchAll(/rallyNoToast: "([^"]+)"/g)].map((m) => m[1]);
  assert.equal(lines.length, 2); assert.doesNotMatch(src, /DIALEKT\.v\("rally\.no"/);
  for (const l of lines) { assert.doesNotMatch(l, /desert/i, l); assert.match(l, /vi ses nästa gång|see you next time/i, l); }
});
test("F6: the call-out does not ask who the real soldiers are", () => {
  const r = rd("js/rally.js"); assert.doesNotMatch(r, /t\("rallySent"\)/); assert.match(r, /Skickat till gruppen\./);
});
test("F4: the bill says \"la ut\" (then \"swisha mig\" makes sense) and asks nobody to buy a round", () => {
  const r = rd("js/rundan.js"); assert.doesNotMatch(r, /Jag bjöd på|I bought a round|Bjud på en runda|Buy a round/); assert.match(r, /Jag la ut för en runda/);
});
test("F1: \"Skapa event\" on the group page opens the form with the group chosen", () => {
  assert.match(rd("js/gpage.js"), /INVITE\.openCreate\(\{ g: g \}\)/);
  assert.match(rd("js/invite.js"), /pkBox\.__g = o\.g;[\s\S]*picker\(pkBox,/); assert.match(rd("js/invite.js"), /if \(box\.__g && String\(box\.__g\.id\) === String\(g\.id\)\) whole\(g, mem, true\)/);
});
test("F3: the call-out row stays under Ikväll when its emoji has become an icon", () => {
  const ctx = vm.createContext({}), row = (text) => ({ classList: { contains: (c) => c === "row" }, className: "row", textContent: text, querySelector: () => null });
  vm.runInContext(functionSource(rd("js/polish2.js"), "sectOf"), ctx);
  for (const t of ["🪖 Samla gänget", "Samla gänget", "Gather the gang", "🪖 Kalla in", "Kalla in", " Samla gruppen ", "Gather the group"]) assert.equal(ctx.sectOf(row(t)).join(), "1,2,1", t);   // under Ikväll, after the camera (order 11)
  assert.equal(ctx.sectOf(row("Något nytt"))[0], 4, "an unknown row stays under Gruppen");
});

/* ---------- F2: the push and the lists show words, not codes ---------- */
function pushWorker() {
  const on = {}, shown = [], mem = {};
  const cache = { match: (k) => Promise.resolve(mem[k] ? { text: () => Promise.resolve(mem[k]) } : undefined), put: (k, r) => r.text().then((t) => { mem[k] = t; }), delete: () => Promise.resolve(true) };
  const self = { addEventListener: (n, f) => { on[n] = f; }, navigator: { userAgent: "Chrome" }, location: { href: "https://x.test/sw.js" }, skipWaiting: () => Promise.resolve(),
    registration: { scope: "https://x.test/", showNotification: (t, o) => { shown.push({ t, o }); return Promise.resolve(); }, getNotifications: () => Promise.resolve(shown.length ? [{ body: shown.at(-1).o.body, data: shown.at(-1).o.data }] : []) },
    clients: { matchAll: () => Promise.resolve([]), claim: () => Promise.resolve() } };
  vm.runInNewContext(rd("sw.js"), vm.createContext({ self, caches: { open: () => Promise.resolve(cache), match: () => Promise.resolve(), keys: () => Promise.resolve([]) }, fetch: () => Promise.reject(new Error("offline")),
    Response: class { constructor(b) { this.b = String(b); } text() { return Promise.resolve(this.b); } }, Request: class {}, URL, Promise, JSON, Date, Math, setTimeout, clearTimeout, console, MessageChannel: class {} }));
  return { shown, push: async (d) => { const w = []; on.push({ data: { json: () => d, text: () => "" }, waitUntil: (p) => w.push(p) }); await Promise.all(w.map((p) => Promise.resolve(p).catch(() => {}))); await new Promise((r) => setTimeout(r, 5)); return shown.at(-1).o; } };
}
test("F2: a beer tip in a chat push reads \"Öltips: Name\", also when the server cut the code in the middle", async () => {
  const w = pushWorker(), tag = "olnu-msg-g1";
  assert.equal((await w.push({ title: "Oskar i Lager", body: "Öltips: Falcon Export [öl:falcon-export] Den var god", tag })).body, "Öltips: Falcon Export Den var god");
  assert.equal((await w.push({ title: "Oskar i Lager", body: "Öltips: Mariestads Export [öl:mariest…", tag: tag + "2" })).body, "Öltips: Mariestads Export");
  const two = await w.push({ title: "Oskar i Lager", body: "x", tag, renotify: true, stack: { title: "{n} nya i Lager", line: "Oskar: Öltips: Falcon [öl:falcon] God" } });
  assert.doesNotMatch(two.body, /\[öl:/); assert.match(two.body, /Oskar: Öltips: Falcon God/);
  assert.equal((await w.push({ title: "Lisa", body: "Ja!\u2064\u200c\u2060", tag: tag + "3" })).body, "Ja!", "the signs of an answer go too");
});

/* ---------- answer to one line + links (js/chatline.js) ---------- */
const CL = loadScript("js/chatline.js", { URL, OLNU_CONFIG: { SUPABASE_URL: "https://abc.supabase.co" }, location: { host: "localhost:1", href: "http://localhost:1/", search: "", pathname: "/", hash: "" } }).PN.chatline;
// what post_group_msg (0085) does with a text before it saves it
const server = (s) => s.replace(/[\x00-\x08\x0B-\x1F\x7F]/g, "").split("\u2063").join("").replace(/^ +| +$/g, "");
test("the number of the old line survives the server, and an old app shows only the words", () => {
  for (const id of [1, 3, 4, 63, 64, 1000, 4095, 4096, 123456789, 9007199254740991]) {
    const raw = "Kommer om fem" + CL.enc(id), d = CL.dec(server(raw));
    assert.equal(d.to, id); assert.equal(d.text, "Kommer om fem"); assert.equal(server(raw), raw);
    assert.equal(raw.replace(/[\u200b\u200c\u2060\u2061\u2064]/g, ""), "Kommer om fem", "nothing but signs that nobody sees");
  }
  assert.ok(CL.enc(99999).length <= 10, "at most 10 of the 140 signs");
});
test("a line without the signs, or with broken ones, is a normal line", () => {
  for (const t of ["Hej", "", "a\u2064b", "a\u2064", "\u200b\u2060", "x\u2064\u200b"]) { assert.equal(CL.dec(t).to, 0, JSON.stringify(t)); assert.equal(CL.dec(t).text, t); }
});
test("plain(): no beer code, no answer signs", () => {
  assert.equal(CL.plain("Öltips: Falcon Export [öl:falcon-export] Den var god" + CL.enc(77)), "Öltips: Falcon Export Den var god");
  assert.equal(CL.plain(null), "");
});
const links = (t) => Array.from(CL.parts(t)).filter((p) => p.href).map((p) => p.href);
test("links: only https and www, never http, javascript, data or a hidden address", () => {
  assert.deepEqual(links("Menyn: https://www.laparma.se/meny"), ["https://www.laparma.se/meny"]);
  assert.deepEqual(links("www.svt.se är bra"), ["https://www.svt.se/"]);
  for (const t of ["http://svt.se", "javascript:alert(1)", "data:text/html,<b>x", "https://bank.se@evil.com/x", "https://localhost/x", "https://127.0.0.1/", "kl.20 på Pitchers", "ftp://x.se", "https://", "HTTPS:evil"]) assert.deepEqual(links(t), [], t);
});
test("links: the stop of the sentence stays outside, the text is kept exactly", () => {
  for (const [t, u] of [["Se https://svt.se/sport.", "https://svt.se/sport"], ["(https://svt.se)", "https://svt.se/"], ["https://sv.wikipedia.org/wiki/Stout_(öl), bra", "https://sv.wikipedia.org/wiki/Stout_(%C3%B6l)"], ["a https://a.se/1 b https://b.se/2 c", "https://a.se/1"]]) {
    assert.equal(links(t)[0], u, t); assert.equal(Array.from(CL.parts(t)).map((p) => p.t).join(""), t);
  }
});
test("links: the eye sees the real address", () => {
  const show = (t) => Array.from(CL.parts(t)).find((p) => p.href).show;
  assert.equal(CL.brief("Menyn: https://www.laparma.se/meny. Öltips: Falcon [öl:falcon]" + CL.enc(812)), "Menyn: laparma.se/meny. Öltips: Falcon", "lists and toasts: words, a short address, no codes");
  assert.equal(show("https://www.laparma.se/meny"), "laparma.se/meny");
  assert.equal(show("https://www.svt.se/nyheter/lokalt/dalarna/en-mycket-lang-rubrik-om-ol"), "svt.se/…");
  assert.equal(show("https://ölbutiken.se/"), "ölbutiken.se");
  assert.match(show("https://swіsh.se/betala"), /^xn--/, "a Cyrillic letter that looks like an i");
});
test("links: PintsNow's own links open in the app", () => {
  const same = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);
  same(CL.inApp("https://pintsnow.com/?ev=ABC234&by=Anton"), { ev: "ABC234" });
  assert.equal(CL.here("https://localhost:1/?duel=ABCD2345"), true, "a duel link of this app opens here, not as a second PintsNow"); assert.equal(CL.here("https://localhost:1/"), false); assert.equal(CL.here("https://evil.se/?duel=ABCD2345"), false);
  same(CL.inApp("https://abc.supabase.co/functions/v1/card?t=ev&id=ABC234"), { ev: "ABC234" });
  same(CL.inApp("https://abc.supabase.co/functions/v1/card?t=join&id=XYZ789"), { join: "XYZ789" });
  same(CL.inApp("https://tunela.github.io/Beer-map/?join=XYZ789"), { join: "XYZ789" });
  for (const u of ["https://evil.com/?ev=ABC234", "https://pintsnow.com.evil.com/?ev=ABC234", "https://pintsnow.com/", "https://pintsnow.com/?ev=<script>"]) assert.equal(CL.inApp(u), null, u);
});

/* ---------- new lines (js/chatnew.js) ---------- */
function newLines(ls = {}) {
  const store = Object.assign({ "olnu.auth": JSON.stringify({ user: { id: "aaaaaaaa-1" } }) }, ls);
  const U = { ls: { getJSON: (k, d) => (k in store ? JSON.parse(store[k]) : d), setJSON: (k, v) => { store[k] = JSON.stringify(v); } } };
  const w = loadScript("js/chatnew.js", { U, localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } },
    document: { addEventListener() {}, querySelectorAll: () => [], hidden: false }, setTimeout, clearTimeout });
  return { C: w.PN.chatnew, store, w };
}
const line = (id, me, body) => ({ id, is_me: !!me, name: me ? "Anton" : "Oskar", body: body || "rad " + id, created_at: new Date().toISOString() });
test("new = lines of others after the last line I saw; my own line means that I was there; system lines do not count", () => {
  const { C } = newLines(), ids = (rows, from) => Array.from(C.fresh(rows, from)).map((m) => m.id);
  assert.deepEqual(ids([line(1), line(2), line(3)], 1), [2, 3]);
  assert.deepEqual(ids([line(1), line(2, true), line(3)], 0), [3]);
  assert.deepEqual(ids([line(1), line(2), line(3, true)], 0), []);
  assert.deepEqual(ids([line(4, false, "\u2063Lisa gick med")], 0), []);
});
async function polled(rowsBy, ls, push) {
  const t = newLines(ls), asked = [];
  const A = { LIVE: true, authed: () => true, toast: () => {}, rpc: (fn, p) => { asked.push([fn, p]); return Promise.resolve({ data: fn === "my_groups" ? Object.keys(rowsBy).map((id) => ({ id, name: id })) : rowsBy[p.p_group_id].filter((m) => m.id > p.p_after_id) }); } };
  const offers = []; t.w.PN.popq = { offer: (o) => offers.push(o) }; t.w.Notification = { permission: push ? "granted" : "default" };
  t.C.init(A); t.w.CHATNEW.onPoll(); await new Promise((r) => setTimeout(r, 20));
  return Object.assign(t, { asked, offers });
}
test("one calm line on the map: only for a fresh line, and never when the phone itself shows chat lines (push) or I turned them off", async () => {
  const rows = { g1: [line(5), line(6)] }, seen = { "olnu.chSeen": JSON.stringify({ u: "aaaaaaaa", s: { g1: 5 } }) };
  const a = await polled(rows, seen); assert.equal(a.offers.length, 1); assert.equal(a.offers[0].prio, "social", "it waits for the calm map like every other line (popq.js)");
  a.C.mark("g1", 6); assert.equal(a.offers[0].show(), false, "read in the meantime = it does not show");
  assert.equal((await polled(rows, seen, true)).offers.length, 0, "push is on");
  assert.equal((await polled(rows, Object.assign({ "olnu.pushPrefs": JSON.stringify({ off: ["chat"] }) }, seen))).offers.length, 0, "chat notices are off");
  assert.equal((await polled({ g1: [line(5), Object.assign(line(6), { created_at: new Date(Date.now() - 11 * 6e4).toISOString() })] }, seen)).offers.length, 0, "older than 10 minutes");
  assert.equal((await polled(rows)).offers.length, 0, "the first time");
});
test("the first time for a group nothing is new; later lines count; the mark is stored without any text", async () => {
  const a = await polled({ g1: [line(5), line(6)] });
  assert.equal(a.C.total(), 0); assert.equal(JSON.parse(a.store["olnu.chSeen"]).s.g1, 6); assert.doesNotMatch(a.store["olnu.chSeen"], /rad|Oskar/);
  const b = await polled({ g1: [line(5), line(6), line(7), line(8)] }, { "olnu.chSeen": a.store["olnu.chSeen"] });
  assert.equal(b.C.total(), 2); assert.deepEqual(JSON.parse(JSON.stringify(b.asked.find((x) => x[0] === "group_msgs")[1])), { p_group_id: "g1", p_after_id: 5 }, "only what is after the last line I saw (and that line)");
  b.C.mark("g1", 8); assert.equal(b.C.total(), 0, "read = the number is gone");
});
test("at most 3 groups are read with the map poll, and another account starts from nothing", async () => {
  const g = {}; for (const k of ["a", "b", "c", "d", "e"]) g[k] = [line(1)];
  assert.equal((await polled(g)).asked.filter((x) => x[0] === "group_msgs").length, 3);
  const x = await polled({ g1: [line(9)] }, { "olnu.chSeen": JSON.stringify({ u: "bbbbbbbb", s: { g1: 1 } }) });
  assert.equal(x.C.total(), 0); assert.equal(JSON.parse(x.store["olnu.chSeen"]).u, "aaaaaaaa");
});

/* ---------- lines arrive at once (js/live.js) ---------- */
function liveWith(cfg) {
  const el = { appendChild() {}, set textContent(v) {} };
  return loadScript("js/live.js", { OLNU_CONFIG: cfg, sessionStorage: { getItem: () => null, setItem() {} }, document: { addEventListener() {}, createElement: () => el, head: el, documentElement: el, hidden: false }, setInterval: () => 0, clearInterval() {}, setTimeout, clearTimeout }).PN.chatLive;
}
test("config: group chats get the live nudge too, and one line turns it off again", () => {
  const g = { id: "g1" }, dm = { id: "d1", dm: {} };
  assert.match(rd("config.js"), /^\s*groupLive: true,/m);
  assert.equal(liveWith({ dmLive: true, groupLive: true }).enabled(g), true);
  assert.equal(liveWith({ dmLive: true }).enabled(g), false, "without the line: as before");
  assert.equal(liveWith({ dmLive: true }).enabled(dm), true);
  assert.equal(liveWith({ groupLive: true }).enabled(g), false, "the main switch off = no socket at all");
});
test("the chat card of the group page listens to the same nudge", async () => {
  const CLv = liveWith({ dmLive: true, groupLive: true }), on = []; let n = 0, alive = true;
  CLv._transport = (gid, h) => { on.push([gid, h]); return { leave() {} }; };
  assert.equal(CLv.watch({ id: "G1" }, () => alive, () => n++), true); assert.equal(on[0][0], "g1");
  on[0][1].state("up"); on[0][1].msg({ i: 9 }); await new Promise((r) => setTimeout(r, 80)); assert.equal(n, 1);
  alive = false; on[0][1].msg({ i: 10 }); await new Promise((r) => setTimeout(r, 80)); assert.equal(n, 1, "a closed page reads nothing");
});

/* ---------- the plan of tonight on the group page (js/gplan.js) ---------- */
test("the group page shows the group's own next plan of tonight, not a cancelled one, one I said no to, or next week's", () => {
  const P = loadScript("js/gplan.js").PN.gplan, now = Date.parse("2026-11-13T18:00:00Z"), at = (h) => new Date(now + h * 36e5).toISOString();
  const x = (o) => Object.assign({ id: 1, title: "Pitchers", group_name: "Lager", live: true, status: "open", my_answer: "none", starts_at: at(2) }, o);
  assert.equal(P.pick([x({ id: 1, starts_at: at(5) }), x({ id: 2 })], "Lager", now).id, 2);
  assert.equal(P.pick([x({ starts_at: at(-2) })], "Lager", now).id, 1, "it goes on");
  for (const o of [{ group_name: "Jobbet" }, { live: false }, { status: "cancelled" }, { my_answer: "no" }, { starts_at: at(30) }, { starts_at: at(-4) }]) assert.equal(P.pick([x(o)], "Lager", now), null, JSON.stringify(o));
});
