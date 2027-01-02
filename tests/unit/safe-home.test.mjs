// Lane safe, 2 January 2027: the way home, check-in, no network, Grupper without an answer, a rough place. Real files or real functions, no browser.
// Each test is red on the code before (03934aa1). The list of the faults: pintsnow-ops plan/night-2jan/FIXLIST.md, part "safe".
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { phone, HOME, LA_PARMA, haversine } from "./home-rig.mjs";
import { DOCS, loadFunctions, functionSource } from "./load.mjs";

const at = Date.parse, src = (f) => fs.readFileSync(DOCS + "/" + f, "utf8"), FAR = { lat: 60.1562, lng: 15.1795, acc: 20 };
const code = (f) => src(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'])\/\/.*$/gm, "$1");

// ---------- Ta dig hem: 112 and SOS on top (home-c, offline-f) ----------
const sheet = (o = {}) => {   // the real homeSafety / two112 (js/safety.js) in the small DOM
  const p = phone(o), D = p.doc, h = (tag, a, kids) => { const e = D.createElement(tag); Object.entries(a || {}).forEach(([k, v]) => { if (k === "text" || k === "html") e.own = String(v).replace(/<[^>]*>/g, "|"); else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k === "class") e.className = v; else e.setAttribute(k, v); }); (kids || []).forEach((x) => e.appendChild(x)); return e; };
  const body = h("div"); D.body.appendChild(body); body.appendChild(h("section", { class: "hs", text: "taxi, Uber, Fler taxibolag" }));
  Object.assign(p.w, { h, ic: () => "", A: p.A, wrapSos() {}, SOCIAL: { sosBlock: (c) => { if (o.noSos) return; const b = h("button", { class: "sos-btn", onclick: () => p.PN.sos.open() }); c.appendChild(b); } } }); p.w.U.esc = (x) => x;
  vm.runInContext(functionSource(src("js/safety.js"), "two112") + functionSource(src("js/safety.js"), "homeSafety") + "; window.__hs = homeSafety;", p.w); p.w.__hs(body); return { p, body, two: body.children[0] };
};
test("Ta dig hem: the first thing is 'Ring 112' and 'SOS', two big buttons side by side, with and without a network", async () => {
  for (const o of [{}, { online: false }, { fix: null, home: null }]) {
    const { p, two } = sheet(o); assert.ok(two.cls.has("hs-two")); assert.equal(two.children.length, 2); assert.equal(two.children[0].attr.href, "tel:112"); assert.match(two.children[0].own, /Ring 112/); assert.match(two.children[1].own, /SOS.*Larmar dina grupper/);
    two.children[1].click(); await p.settle(); assert.match(p.card().textContent, /^Skicka SOS\?/);
  }
  const one = sheet({ noSos: true }).two; assert.ok(one.cls.has("hs-one")); assert.equal(one.children.length, 1, "no account: 112 alone, over the whole width");
  const css = src("safety.css"); assert.match(css, /\.hs-two\{position:sticky/, "they stay when the sheet scrolls"); assert.match(css, /\.hs-b\{[^}]*min-height:80px/);
});
test("while my SOS is open the button in Ta dig hem says so, and a tap opens its card, no second question", async () => {
  const a = phone({ fix: { ...FAR, acc: 10 } }); a.PN.sos.open(); await a.settle(); a.btn(/^Skicka SOS/).click(); await a.run(4000); const { p, two } = sheet({ store: Object.fromEntries(a.store) }); p.PN.sos._wake(); await p.settle(); void two;
  const s = sheet({ store: Object.fromEntries(a.store) }); s.p.PN.sos._wake(); await s.p.settle(); s.p.w.__hs(s.body); const b = s.body.children[0].children[1]; assert.match(b.own, /SOS pågår/); assert.ok(b.cls.has("hs-on")); b.click(); await s.p.settle(); assert.match(s.p.card().textContent, /^Skickat till 4 telefoner/);
});
test("the order of the rows: the address and more taxi firms come last, and only one row has a house (reader: two houses)", () => {
  const s = src("js/rundan.js"), f = functionSource(s, "paintHome"), i = (x) => { const n = f.indexOf(x); assert.ok(n > 0, x); return n; };
  assert.ok(i("row(homeRow, true)") < i("if (walk)") && i('"hsSplit"') < i("row(homeRow, false)") && i("row(homeRow, false)") < i("rnd-savehome") && i("rnd-savehome") < i('T("hsMore")'));
  assert.match(functionSource(s, "taxiSheet"), /homeSafety\(body\)/); assert.match(src("js/hemfolj.js"), /row\(\{ icon: "route-home", cls: "hf-taxi"/); assert.match(src("js/hemma.js"), /make\(\{ icon: "home", cls: "hs-athome"/);
  assert.match(src("js/bold-hem.js"), /"route-home", w \?/); assert.match(src("js/bold-hem.js"), /two112\(close\)/, "the Hem screen has the same pair");
});

// ---------- "Jag är hemma" (home-b + the last reader) ----------
test("I stand in a bar where I did not check in, and my home is round the corner: it asks. A closed bar does not count", async () => {
  const near = { lat: LA_PARMA.lat + 0.0013, lng: LA_PARMA.lng }, o = { now: at("2027-01-15T20:45:00Z"), home: near, ci: null, fix: { ...LA_PARMA, acc: 15 } };   // 145 m from home, 21:45
  const p = phone(o); p.PN.home.arrived("hs"); await p.settle(); assert.match(p.card().textContent, /Är du hemma nu\?Telefonen tror att du är på La Parma\./); assert.equal(p.rpcs("mark_home").length, 0);
  const q = phone(o); q.w.OPPET = { barStatus: () => ({ open: false }) }; q.PN.home.arrived("hs"); await q.settle(); assert.equal(q.card(), null); assert.equal(q.rpcs("mark_home").length, 1, "the bar has closed and I am at my saved home");
  const r = phone({ ...o, fix: { ...near, acc: 15 } }); r.PN.home.arrived("hs"); await r.settle(); assert.equal(r.card(), null, "at my door: one tap");
});
test("'Jag är hemma' with no network: it says that the group does not know it, and 'Skicka sms' is the big button (offline-b)", async () => {
  const p = phone({ online: false }); p.PN.home.door().click(); await p.settle(); assert.match(p.text(), /Inget nät\. Gruppen vet det inte än\. Håll appen öppen, eller skicka sms\./); assert.doesNotMatch(p.text(), /Sparat|när du har täckning/);
  const sms = p.btn(/^Skicka sms/), ok = p.btn(/^Godnatt/); assert.ok(sms.cls.has("btn-amber")); assert.ok(!ok.cls.has("btn-amber"), "one amber button"); assert.match(p.PN.home.door().textContent, /Inte skickat än\. Håll appen öppen\./);
  await p.online(true); await p.run(3000); assert.equal(p.btn(/^Skicka sms/), null); assert.ok(p.btn(/^Godnatt/).cls.has("btn-amber")); assert.match(p.text(), /Gruppen vet att du är hemma/); assert.ok(p.doc.body.all().find((e) => e.cls.has("hm1-way")).style.minHeight, "its place stays free: 'Ångra' does not come under the finger");
});

// ---------- Följ mig hem: who sees me, and a rough place (home-i + the blind user test) ----------
const walk = (names, scope) => loadFunctions(names, { L: (s) => s, Math, ...scope });
test("the sign 'Följ mig hem: på' says who sees me. Never '0 vänner': it says what it means and what to do", () => {
  const { eyes } = walk(["eyes"]); assert.equal(eyes({ n: 2, watching: 1 }), "1 av 2 vänner tittar nu"); assert.equal(eyes({ n: 1, watching: 1 }), "Din vän tittar nu"); assert.equal(eyes({ n: 3, watching: 0 }), "Ingen tittar just nu. 3 vänner kan se dig");
  for (const m of [{}, { n: 0, watching: 0 }]) { assert.equal(eyes(m), "Ingen vän ser dig än. Skriv till någon också."); assert.doesNotMatch(eyes(m), /0/); }
  const s = src("js/hemfolj.js"); assert.match(functionSource(s, "banner"), /Följ mig hem: på/); assert.match(functionSource(s, "banner"), /eyes\(mine\)/); assert.match(functionSource(s, "walkSheet"), /homeSafety\(body\)/);
});
test("a friend who walks home with a rough place: the size and the age stand on the map", () => {
  const ringOf = (w) => ({ r: w.acc + 62 }), dist = (d) => (d < 1000 ? Math.round(d / 10) * 10 + " m" : (d / 1000).toFixed(1).replace(".", ",") + " km"), { roughly } = walk(["roughly"], { ringOf, dist });
  assert.equal(roughly({ acc: 400, age_s: 130 }), "inom 500 m · för 2 min sedan"); assert.equal(roughly({ acc: 120, age_s: 12 }), "inom 200 m · nyss"); assert.equal(roughly({ acc: 2400, age_s: 300 }), "inom 2,5 km · för 5 min sedan"); assert.equal(roughly({ acc: 400 }), "inom 500 m");
  assert.match(functionSource(src("js/hemfolj.js"), "draw"), /aboutHTML\(w\)/); assert.match(src("alarm.css"), /\.hf-about\{[^}]*place-content:center/, "the words stand on the middle of the ring, not beside it");
});
test("the files about safety speak plain Swedish: no joke lines, no dialect", () => {
  for (const f of ["js/hemfolj.js", "js/hemma.js", "js/sos.js", "js/care.js", "js/alarm.js", "js/where.js", "js/skjuts.js"]) { const s = code(f); for (const w of [/soldat/i, /Eskorten|Hemmarschen|basen\b|Uppdraget/i, /(?<![\p{L}"])ä(?![\p{L}"])/u]) assert.doesNotMatch(s, w, f); }
  assert.doesNotMatch(code("js/bold-hem.js"), /Basen/);
});

// ---------- check-in (hands-e) ----------
test("check-in: the text is true while 'Ångra' stands there, and it is never a joke", () => {
  const run = (groups, push) => loadFunctions(["ciText"], { tl: (s) => s, PUSH_ON: push !== false, window: { WARM: { get: () => groups } } }).ciText("La Parma");
  assert.equal(run({ data: [{ id: 1 }] }), "Incheckad på La Parma. Gruppen får veta om 10 s."); assert.equal(run(null), "Incheckad på La Parma. Gruppen får veta om 10 s."); assert.equal(run({ data: [] }), "Incheckad på La Parma.", "no group: nobody is told");
  assert.equal(run({ data: [{ id: 1 }] }, false), "Incheckad på La Parma."); assert.doesNotMatch(src("js/app-checkin.js"), /ciToasts|Math\.random/); assert.doesNotMatch(src("js/i18n.js"), /ciToasts/);
});
test("a retry of an old check-in never wins over what I did in the two minutes between", () => {
  const sent = [], go = (ci) => { const { moveCheckin } = loadFunctions(["moveCheckin"], { myCheckin: () => ci, LIVE: true, PN: { s: { authed: true } }, window: {}, rpc: (n, b) => { sent.push(b.p_bar_id); return new Promise(() => {}); }, t: (x) => x, CI_KEY: "k", U: { ls: { getJSON: () => null, setJSON() {}, del() {} } }, nightEnd: () => 0, ciRedraw() {}, updateCounts() {}, isFinite, String, Date }); moveCheckin({ id: "a", name: "Pitchers", lat: 60, lng: 15 }, true, true, null); };
  go({ id: "b" }); go(null); assert.deepEqual(sent, [], "I am at an other bar now, or nowhere"); go({ id: "a" }); assert.deepEqual(sent, ["a"]);
});

// ---------- old data (last-e, offline-d) ----------
test("Grupper with no answer: the rows say how many members, never how many are out", () => {
  const row = (old, g) => { let html = ""; const el = (t, a) => { if (a && a.class === "gsub") html = a.html; return { addEventListener() {} }; }; vm.runInNewContext(functionSource(src("js/app-groups.js"), "groupCard") + "; groupCard(g);", { g, el, mods() {}, showGroupPage() {}, t: (k, a, b) => a + " av " + b + " dricker nu", I18N: { L: (s) => s }, PN: { s: {}, friendList: { old: () => old } } }); return html; };
  const g = { name: "Ludvika Lager", active_count: 3, member_count: 4 }; assert.match(row("", g), /● .*3 av 4 dricker nu/); for (const why of ["off", "slow", "wait"]) assert.equal(row(why, g), "4 medlemmar"); assert.equal(row("off", { ...g, member_count: 1 }), "1 medlem");
  assert.match(src("js/app-groups.js"), /PN\.fill\.say\(list, r \|\| "server", \{ t: \["Kunde inte hämta dina grupper"/, "a real button 'Försök igen', not dead text");
});
test("the friends card above the groups says the time of old data too, and nothing in it is green then", () => {
  const card = (asOf) => { const seen = [], h = (t, a, kids) => ({ cls: (a || {}).class || "", text: (a || {}).text || "", kids: kids || [], appendChild() {}, addEventListener() {} });
    const r = vm.runInNewContext(functionSource(src("js/pnds.js"), "outCard") + "; outCard();", { h, window: { X8: { asOf: () => asOf }, PN: { pnav: { html: (o) => { seen.push(o.out); return ""; } } } }, outPeople: () => ({ live: [{ name: "Oskar" }, { name: "Lisa" }], plan: [], mine: "ute" }), W: () => null, I18N: { L: (x) => x }, safe: (f, d) => { try { return f(); } catch (e) { return d; } }, names: () => "Oskar och Lisa", ic: () => "", evening: () => true }); return { cls: r.cls, title: r.kids[1].kids[0].text, rings: seen }; };
  assert.deepEqual(card(""), { cls: "pn-out", title: "2 vänner ute nu", rings: [true, true] }); assert.deepEqual(card("21:40"), { cls: "pn-out pn-none", title: "2 vänner ute kl 21:40", rings: [undefined, undefined] });
});
test("'Ute nu' with old data says its time under the title", () => {
  const f = functionSource(src("js/zones.js"), "openOut"); assert.match(f, /window\.X8\.asOf\(\)/); assert.match(f, /"Läget kl " \+ as/); assert.match(f, /as \? "Mest folk kl " \+ as : "Mest folk just nu"/);
  const asOf = (ago) => { const now = at("2027-01-15T20:42:30Z"), s = src("js/x8.js"), i = s.indexOf("asOf: function"), body = s.slice(s.indexOf("{", i), s.indexOf("},", i) + 1); return vm.runInNewContext("(function () " + body + ")()", { snapOn: false, snapTime: 0, lastGood: ago === null ? 0 : now - ago, now: () => now, hhmm: (ms) => new Date(ms).toISOString().slice(11, 16) }); };
  assert.equal(asOf(60e3), ""); assert.equal(asOf(150e3), "20:40"); assert.equal(asOf(null), "");
});

// ---------- a place in words (js/where.js) ----------
test("where: the nearest road with a name within 60 m, the bar first, the town last; nothing known = no words, never a guess", () => {
  const p = phone(), W = p.PN.where, road = (n, d) => ({ n, c: [[15.18, 60.15 + d / 111320], [15.19, 60.15 + d / 111320]] });
  assert.equal(W.nearest([road("Storgatan", 40), road("Fredsgatan", 15), road("", 1)], 60.15, 15.185), "Fredsgatan"); assert.equal(W.nearest([road("Storgatan", 80)], 60.15, 15.185), "", "80 m away is an other street");
  W._roads = () => [road("Carlavägen", 5)]; const x = W.of(60.15, 15.178); assert.deepEqual([x.head, x.rest, x.text, x.near], ["Ludvika", "", "Ludvika", "i Ludvika"]);
  const y = W.of(60.15, 15.1805); assert.deepEqual([y.head, y.rest, y.near], ["Carlavägen", "Ludvika", "vid Carlavägen, Ludvika"]); const z = W.of(LA_PARMA.lat, LA_PARMA.lng); assert.deepEqual([z.bar, z.head], ["La Parma", "Vid La Parma"]); p.PN.towns = null; assert.equal(W.of(61, 15).text, ""); void HOME; void haversine;
});

// ---------- an off button (the last reader, pair map-07) ----------
test("an off button has no glow: it must not look as if it worked", () => {
  for (const r of src("grouplook.css").split("}")) if (/btn-amber/.test(r) && /box-shadow/.test(r)) assert.match(r, /btn-amber:not\(:disabled\)/);
});

// ---------- small things of the same reader ----------
test("the chip 'Kolla till Robban' is read aloud as it stands, no joke about kebab", () => {
  const l = src("js/after.js").split("\n").find((x) => x.includes("hx-chip af-chip-med")); assert.match(l, /aria-label="' \+ esc\(L\("Kolla till ", "Check on "\) \+ m\.friend_name/); assert.doesNotMatch(l, /medAsk/);
});
test("a message about a block never shows the face of the blocked person", () => {
  const s = src("js/msgs.js"), c = vm.createContext({ plain: (x) => x }); vm.runInContext(s.match(/var ACTS = .*;/)[0] + s.match(/var NOFACE = .*?;/)[0] + functionSource(s, "whoIn") + "; this.who = whoIn;", c);
  for (const t of ["Lisa är blockerad.", "Lisa är dold för dig. Blockeringen går igenom när du har nät. Låt appen vara öppen.", "Lisa is blocked."]) assert.equal(c.who(t, ["Lisa"]), "", t); assert.equal(c.who("Lisa är hemma.", ["Lisa"]), "Lisa");
});
test("'Jag är hemma' while my SOS is open: home is not 'okay'. The card asks, and one tap opens my SOS with 'Jag är okej nu'", async () => {
  const p = phone(); p.PN.sos.open(); await p.settle(); p.btn(/^Skicka SOS/).click(); await p.run(4000); p.btn(/^Stäng/).click(); await p.settle(); p.PN.home.door().click(); await p.settle(); assert.match(p.text(), /Gruppen vet att du är hemma/); assert.equal(p.PN.sos.chip(), "SOS pågår");
  p.btn(/^Ditt SOS pågår\. Är du okej\?/).click(); await p.settle(); assert.match(p.card().textContent, /^Skickat till 4 telefoner/); assert.ok(p.btn(/^Jag är okej nu/)); const q = phone(); q.PN.home.door().click(); await q.settle(); assert.equal(q.btn(/Ditt SOS pågår/), null);
});
