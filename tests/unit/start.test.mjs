// lane start (1 Jan 2027, research R11-start 6.1 to 6.5): the first minutes of a new person.
// 1 the install steps of THIS iPhone (js/util.js iosDoor, js/getapp.js list) · 2 one tap out of Messenger (U.leaveUrl, leave) · 3 a friend right after the join (js/joinfirst.js) · 4 when the home screen question comes (js/install1.js) · 5 the whole glass of an iPhone, beta only (js/hands.js). The same in a browser: tests/e2e/start-pw.js.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { loadScript, DOCS } from "./load.mjs";
import { makeWin } from "./minidom.mjs";
const rd = (f) => readFileSync(DOCS + "/" + f, "utf8");
const IP = (os, ver, tail) => `Mozilla/5.0 (iPhone; CPU iPhone OS ${os} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${ver ? "Version/" + ver + " " : ""}Mobile/15E148${tail === undefined ? " Safari/604.1" : tail}`;
const S27 = IP("18_7", "27.2"), S26 = IP("18_7", "26.6"), S18 = IP("18_7", "18.7"), S17 = IP("17_5", "17.5");
const CHROME = IP("27_2", "", " CriOS/141.0.7390.41 Safari/604.1"), MSG = IP("18_7", "", " [FBAN/MessengerForiOS;FBAV/540.0;FBBV/1]"), FB = IP("18_7", "", " [FBAN/FBIOS;FBAV/540.0;FBBV/1]");
const INSTA = IP("18_7", "", " Instagram 400.0.0 (iPhone14,3)"), SNAP = IP("18_7", "", " Snapchat/13.50 (like Safari/8618)"), TIK = IP("18_7", "", " musical_ly_41 BytedanceWebview/d8a21c6");
const IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15";
const AMSG = "Mozilla/5.0 (Linux; Android 15; SM-S938B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/141.0 Mobile Safari/537.36 [FB_IAB/MESSENGER;FBAV/540.0;]";
const U = loadScript("js/util.js").U, LINK = "https://tunela.github.io/Beer-map/?join=ABC234&by=Lisa&src=saf";

// a page with js/util.js + js/getapp.js. later = the timers that wait; run() lets them go
function page(ua, o) {
  const later = [], w = makeWin(Object.assign({ navigator: { userAgent: ua, onLine: true }, location: { hostname: "tunela.github.io", search: "", href: "https://tunela.github.io/", pathname: "/" }, setTimeout: (f, t) => { later.push([f, t]); return later.length; }, clearTimeout: (i) => { if (i) later[i - 1] = null; } }, o));
  const c = vm.createContext(w); ["js/util.js", "js/getapp.js"].forEach((f) => vm.runInContext(rd(f), c, { filename: f }));
  return { w, G: w.PN.getapp, later, run: () => later.splice(0).forEach((x) => x && x[0]()) };
}
const words = (n) => n.all().filter((x) => x.classList.contains("mn-inst-step")).map((x) => x.textContent);

/* ---------- 1. the steps ---------- */
test("where Dela is: the real version of Safari, not the number after iPhone OS", () => {
  const T = [[S27, 27, "menu"], [S26, 26, "dots"], [S18, 18, "share"], [S17, 17, "share"], [CHROME, 27, "top"], [IPAD, 27, "top"], [IP("18_7", "", ""), 0, "menu"], ["", 0, "menu"]];
  for (const [ua, n, door] of T) { assert.equal(U.iosMajor(ua), n, ua); assert.equal(U.iosDoor(ua), door, ua); }
});
test("Safari 27 (two of three iPhones in Sweden): three lines left of the address, then Dela, then Lägg till på hemskärmen", () => {
  const { G } = page(S27), l = G.list({}), t = words(l);
  assert.equal(l.getAttribute("data-door"), "menu"); assert.equal(t.length, 4);
  assert.match(t[0], /Tryck på de tre strecken till vänster om adressen/, "a screen reader hears the name of the button"); assert.match(t[0], /Ser du den inte\? Tryck på adressen först\./); assert.match(t[1], /Tryck på\s+Dela$/);
  assert.match(t[2], /Lägg till på hemskärmen.*den runda pilen/); assert.match(t[3], /Tryck Lägg till.*Öppna som webbapp/);
  assert.doesNotMatch(l.textContent, /nere i mitten/, "the button of iOS 18 is not there"); assert.match(l.textContent, /Ser du en Dela-knapp i Safari/);
});
test("Safari 26: three dots right of the address. Safari 18: Dela in the middle. Chrome and iPad: next to the address", () => {
  const first = (ua) => words(page(ua).G.list({}))[0], n = (ua) => words(page(ua).G.list({})).length;
  assert.match(first(S26), /till höger om adressen/); assert.match(first(S18), /Dela nere i mitten/); assert.match(first(CHROME), /Dela vid adressen/); assert.match(first(IPAD), /Dela vid adressen/);
  assert.deepEqual([S27, S26, S18, CHROME].map(n), [4, 4, 3, 3]);
});
test("the account comes along: the last row says what to open, and says the code only as plan B; English has the same rows", () => {
  const { G } = page(S27), t = words(G.list({ open: "group" }));
  assert.equal(t.length, 5); assert.match(t[4], /Öppna PintsNow från hemskärmen.*Namn och grupp följer med\. Frågar appen efter en kod\? Tryck Klistra in\./);
  assert.match(words(G.list({ open: "ev" }))[4], /Ditt svar följer med/);
  const en = page(S27, { I18N: { lang: "en" } }).G;
  for (const door of ["menu", "dots", "share", "top"]) { const a = G.rows(door, { open: "me" }), b = en.rows(door, { open: "me" }); assert.equal(a.length, b.length, door); b.forEach((r) => assert.doesNotMatch(r.join(" "), /[åäöÅÄÖ]/, r.join(" "))); }
});
test("one list for every place: no own copy of the steps and no jumping arrow in the guide, in Inställningar and in the texts", () => {
  assert.match(rd("js/app-settings.js"), /PN\.getapp\.list\(/); assert.match(rd("js/install1.js"), /G\.list\(/); assert.match(rd("js/join.js"), /G\.list\(/);
  assert.doesNotMatch(rd("js/i18n.js"), /guideIos|Tryck på Dela → Lägg till/); assert.doesNotMatch(rd("js/app-settings.js"), /guide-arrow|guideIos/); assert.doesNotMatch(rd("js/install1.js"), /mn-inst-arrow/);
  for (const f of ["join.css", "pnds.css", "styles.css"]) assert.doesNotMatch(rd(f), /jn-arrow|mn-inst-arrow|guide-arrow/, f);
  const html = rd("index.html"); assert.ok(html.indexOf("./js/getapp.js") > html.indexOf("./js/util.js") && html.indexOf("./js/getapp.js") < html.indexOf("./js/join.js"), "the invite card is built when join.js loads");
});

/* ---------- 2. out of Messenger ---------- */
test("the address that opens the phone's own browser, 9 names", () => {
  assert.equal(U.leaveUrl(LINK, MSG), "x-safari-https://tunela.github.io/Beer-map/?join=ABC234&by=Lisa&src=saf"); assert.equal(U.leaveUrl(LINK, FB), U.leaveUrl(LINK, MSG));
  assert.equal(U.leaveUrl(LINK, INSTA), "instagram://extbrowser/?url=" + encodeURIComponent(LINK));
  assert.equal(U.leaveUrl(LINK, AMSG), "intent://tunela.github.io/Beer-map/?join=ABC234&by=Lisa&src=saf#Intent;scheme=https;S.browser_fallback_url=" + encodeURIComponent(LINK) + ";end", "no package: the person's own browser, not always Chrome");
  for (const ua of [SNAP, TIK, S27, CHROME, ""]) assert.equal(U.leaveUrl(LINK, ua), "", ua || "no name");
  assert.equal(U.leaveUrl(LINK + "#pn=KEY&via=app", AMSG), "", "Android: a # would break the intent address, so the copy steps"); assert.match(U.leaveUrl(LINK + "#pn=KEY&via=app", MSG), /^x-safari-https:.*#pn=KEY&via=app$/);
  assert.equal(U.leaveUrl("javascript:alert(1)", MSG), ""); assert.equal(U.leaveUrl("", MSG), "");
});
test("Messenger: one button; still here after 2.5 s = plan B with the copy button, and never a word that it worked", () => {
  const p = page(MSG), went = []; p.w.U.leave = (x) => { went.push(x); return true; };
  const n = p.G.leave({ link: LINK, app: "Messenger", stay() {} }); p.w.document.body.appendChild(n);
  const go = n.querySelector(".ga-go"), st = n.querySelector(".ga-st"); assert.equal(go.textContent, "Öppna i Safari"); assert.ok(go.classList.contains("btn-amber")); assert.equal(n.querySelector(".ga-copy"), null); assert.equal(n.querySelector(".ga-stay").textContent, "Fortsätt här");
  go.click(); go.click(); assert.deepEqual(went, [LINK], "one tap = one try"); assert.equal(st.textContent, "Öppnar Safari…"); assert.equal(p.later.filter(Boolean)[0][1], 2500);
  p.run(); assert.equal(st.textContent, "Safari öppnades inte. Gör så här:"); assert.match(n.textContent, /uppe i hörnet.*Menyn i Messenger.*Välj Öppna i Safari/); assert.ok(n.querySelector(".ga-copy").classList.contains("btn-amber")); assert.ok(!go.classList.contains("btn-amber"), "one amber button");
});
test("plan B, the menu of Messenger: it opens the address of the page, so the invite stands in it again; a link with a key never does", async () => {
  const at = [], p = page(MSG, { history: { state: null, replaceState: (a, b, u) => at.push(u) } }); p.w.U.leave = () => false; const n = p.G.leave({ link: LINK, app: "Messenger", stay() {} }); p.w.document.body.appendChild(n);
  n.querySelector(".ga-go").click(); assert.deepEqual(at, [LINK]); n.querySelector(".ga-stay").click(); assert.deepEqual(at, [LINK, "/"]);
  at.length = 0; const k = p.G.leave({ make: () => Promise.resolve(LINK + "#pn=KEY&via=app"), why: "Ditt namn följer med." }); p.w.document.body.appendChild(k); assert.match(k.textContent, /Ditt namn följer med/); k.querySelector(".ga-go").click(); await new Promise((r) => setTimeout(r, 0)); k.querySelector(".ga-go").click();
  assert.deepEqual(at, []); assert.ok(k.querySelector(".ga-copy")); assert.doesNotMatch(k.textContent, /uppe i hörnet/, "the menu would open the page without the account");
  const a = page(AMSG).G.leave({ make: () => Promise.resolve(LINK + "#pn=KEY&via=app") }); a.querySelector(".ga-go").click(); await new Promise((r) => setTimeout(r, 0)); assert.ok(a.querySelector(".ga-copy"), "Android and a key after #: the copy button at once"); assert.equal(a.querySelector(".ga-st").textContent, "", "'Ett ögonblick…' goes away");
});
test("Messenger: the page lost the screen = no plan B, no claim; back later the button says 'igen'", () => {
  const p = page(MSG); p.w.U.leave = () => true; const n = p.G.leave({ link: LINK, app: "Messenger" }); p.w.document.body.appendChild(n);
  n.querySelector(".ga-go").click(); p.w._fire("blur"); p.run();
  assert.equal(n.querySelector(".ga-st").textContent, ""); assert.equal(n.querySelector(".ga-go").textContent, "Öppna i Safari igen"); assert.equal(n.querySelector(".ga-copy"), null); assert.doesNotMatch(n.textContent, /öppnades/);
});
test("Snapchat and TikTok: no known way out, so the copy steps stand there at once", () => {
  for (const ua of [SNAP, TIK]) { const n = page(ua).G.leave({ link: LINK, app: "Snapchat" }); assert.equal(n.querySelector(".ga-go"), null); assert.ok(n.querySelector(".ga-copy")); assert.match(n.textContent, /Menyn i Snapchat/); assert.doesNotMatch(n.textContent, /öppnades inte/, "nobody tried"); }
});
test("release 26: the first tap makes the link, the second opens Safari; a link that could not be made says so", async () => {
  const p = page(MSG), went = []; p.w.U.leave = (x) => { went.push(x); return true; };
  let n = p.G.leave({ make: () => Promise.resolve(LINK + "#pn=KEY&via=app") }); p.w.document.body.appendChild(n); const go = n.querySelector(".ga-go");
  go.click(); assert.ok(go.disabled); await new Promise((r) => setTimeout(r, 0)); assert.equal(go.textContent, "Öppna Safari nu"); assert.equal(went.length, 0); go.click(); assert.deepEqual(went, [LINK + "#pn=KEY&via=app"]);
  n = p.G.leave({ make: () => Promise.reject({ code: "net" }) }); n.querySelector(".ga-go").click(); await new Promise((r) => setTimeout(r, 0)); assert.match(n.textContent, /Det gick inte just nu/); assert.ok(!n.querySelector(".ga-go").disabled);
});

/* ---------- 3. after the join: a friend ---------- */
// a page with the real friend card rules and js/joinfirst.js; go(ms) moves the clock. The invite page = done line, "Till kartan", the fold
const GID = "11111111-2222-3333-4444-555555555555", G1 = [{ id: GID, name: "Ludvika Lager" }];
const live = (id, name, o) => Object.assign({ id, friend_name: name, is_friend: true, lat: 60.15, lng: 15.187, precise: true, beer_count: 1, created_at: "2027-01-01T20:0" + (id % 10) + ":00Z", shared_groups: G1 }, o);
function joined(o) {
  o = o || {}; let t = 1.8e12, q = []; class FD extends Date { constructor(...a) { a.length ? super(...a) : super(t); } static now() { return t; } }
  const w = makeWin({ Date: FD, setTimeout: (f, ms) => { q.push([t + (ms || 0), f]); return q.length; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, CustomEvent: class { constructor(n, d) { this.type = n; Object.assign(this, d); } }, Event: class { constructor(n) { this.type = n; } } });
  w.document.dispatchEvent = () => {}; w.document.head = w.document.body;
  const c = vm.createContext(w); w.PN = { s: { beers: o.beers || [], checkins: [], lastPollAt: 0 }, mod() {} };
  w.BARS = { describe: () => ({ kind: "town", name: "Ludvika" }), assign: (l) => ({ perBar: l[0].bar ? { x: { bar: { id: "x", name: l[0].bar } } } : {} }) };
  ["js/util.js", "js/friendcard.js", "js/joinfirst.js"].forEach((f) => vm.runInContext(rd(f), c, { filename: f }));
  const asked = []; w.PN.friendCard.focus = (id, b, a) => { asked.push([id, b && b.friend_name, a]); return !!b; };
  const act = w.document.createElement("div"); act.className = "jn-act"; w.document.body.appendChild(act); let closed = 0;
  const el = (cls, tag) => { const n = w.document.createElement(tag || "div"); n.className = cls; act.appendChild(n); return n; };
  const done = el("jn-donebox"), h1 = w.document.createElement("p"); h1.className = "jn-done-h"; done.appendChild(h1); const go = el("jn-tomap btn-amber ds-btn-primary", "button"), fold = el("jn-instfold");
  const api = { rpc: (fn) => { asked.push([fn]); return Promise.resolve({ data: [{ id: GID, code: "ABC234" }] }); }, parseData: (x) => x, toast: (m) => asked.push(["toast", m]) };
  const place = (x) => w.PN.joinFirst.place(Object.assign({ act, id: GID, code: "ABC234", name: "Ludvika Lager", adult: true, close: () => { closed++; }, api }, x));
  return { w, act, go, fold, asked, place, closed: () => closed, text: () => act.all().filter((n) => n.classList.contains("jf")).map((n) => n.textContent).join("|"), big: () => act.querySelector(".jf-go"),
    move: (ms) => { const end = t + ms; for (;;) { const n = q.filter((x) => x && x[0] <= end).sort((a, b) => a[0] - b[0])[0]; if (!n) break; q[q.indexOf(n)] = null; t = Math.max(t, n[0]); n[1](); } t = end; }, poll: (beers) => { if (beers) w.PN.s.beers = beers; w.PN.s.lastPollAt = t; } };
}
test("one friend of the group is out: her face, the place and ONE amber button; the tap closes the page and opens her card with the skål, once", () => {
  const p = joined(); p.place(); assert.equal(p.w.PN.joinFirst.state(), "look"); assert.equal(p.act.childNodes[1].className, "jf jf-look", "the row stands from the start"); assert.equal(p.go.textContent, "Se gruppen på kartan"); assert.ok(p.go.classList.contains("btn-amber"));
  p.move(500); p.poll([live(1, "Lisa", { bar: "Pitchers" }), live(2, "Kalle", { shared_groups: [{ id: "other", name: "Jobbet" }] }), live(3, null)]); p.move(500);
  assert.equal(p.text(), "LLisa är utePitchers"); assert.match(p.big().textContent, /Skåla med Lisa$/); assert.ok(p.big().classList.contains("btn-amber")); assert.ok(!p.go.classList.contains("btn-amber")); assert.equal(p.go.textContent, "Till kartan");
  assert.deepEqual(p.act.children.map((n) => n.className.split(" ")[0]), ["jn-donebox", "jf", "btn", "jn-tomap", "jn-instfold"]); assert.ok(p.act.classList.contains("pn-arm"), "a button that has just come takes no tap"); p.move(600); assert.ok(!p.act.classList.contains("pn-arm"));
  p.big().click(); assert.equal(p.closed(), 1); p.move(300); assert.deepEqual(p.asked, [[1, "Lisa", "skal"]]);
});
test("inside Messenger after a join (release 26): the map is quiet and 'Öppna i Safari' is the amber button; a friend who is out comes before both", () => {
  const at = (beers) => { const p = joined({ beers }), s = p.w.document.createElement("button"); s.className = "btn ga-go btn-amber ds-btn-primary"; p.act.appendChild(s); p.place(); const look = [p.go, s].map((x) => x.classList.contains("btn-amber")); p.move(10); return [look, [p.go, s, p.big()].map((x) => !!x && x.classList.contains("btn-amber"))]; };
  assert.deepEqual(at([]), [[false, true], [false, true, false]]); assert.deepEqual(at([live(1, "Lisa")]), [[false, true], [false, false, true]]);
});
test("more friends: the newest first, 'och N till'; who has had 10 or more gets no skål button; a rough pin gives only the town", () => {
  let p = joined({ beers: [live(1, "Oskar"), live(4, "Lisa", { beer_count: 11 }), live(3, "Ida", { bar: "La Parma" }), live(2, "Robban")] }); p.place(); p.move(10);
  assert.match(p.text(), /Ida och 3 till är uteIda är på La Parma$/); assert.match(p.big().textContent, /Skåla med Ida/); assert.doesNotMatch(p.act.textContent, /\b(1|11|2) (öl|drink)/);
  p = joined({ beers: [live(4, "Lisa", { beer_count: 11 })] }); p.place(); p.move(10); assert.match(p.text(), /Lisa är ute/); assert.equal(p.big(), null, "care, not a skål"); assert.ok(p.go.classList.contains("btn-amber"));
  p = joined({ beers: [live(5, "Lisa", { precise: false, bar: "Pitchers" }), live(6, "Ida", { precise: false })] }); p.place(); p.move(10); assert.match(p.text(), /Ida och Lisa är uteUte i Ludvika/); assert.doesNotMatch(p.text(), /Pitchers/);
});
test("nobody is out: the page says so after the server's answer, and 'Säg hej i gruppen'; no answer in 6 s = no claim at all", () => {
  let p = joined(); p.place(); p.move(600); p.poll([]); p.move(400); assert.equal(p.w.PN.joinFirst.state(), "look", "a second answer may still come"); p.move(1600);
  assert.equal(p.text(), "Ingen i Ludvika Lager är ute just nu."); assert.match(p.act.querySelector(".jf-hi").textContent, /Säg hej i gruppen/); assert.ok(p.go.classList.contains("btn-amber")); assert.equal(p.big(), null);
  p = joined(); p.place({ out: 2 }); p.move(600); p.poll([]); p.move(2000); assert.equal(p.w.PN.joinFirst.state(), "dunno", "the top of the page says '2 ute nu': never 'Ingen är ute' under it");
  p = joined(); p.place(); p.move(7000); assert.equal(p.w.PN.joinFirst.state(), "dunno"); assert.doesNotMatch(p.act.textContent, /Ingen|ingen/); assert.equal(p.act.querySelector(".jf-hi"), null);
});
test("no name before the 18+ answer, nothing for a game link; an old member gets the group by its code", async () => {
  let p = joined({ beers: [live(1, "Lisa")] }); p.place({ adult: false }); p.move(8000); assert.equal(p.text(), ""); p.w.PN.gameLink = { party: true }; p.place(); assert.equal(p.text(), "");
  p = joined({ beers: [live(1, "Lisa")] }); p.place({ id: "" }); await new Promise((r) => setTimeout(r, 5)); p.move(900); assert.deepEqual(p.asked[0], ["my_groups"]); assert.match(p.text(), /Lisa är ute/);
});

/* ---------- 4. when the home screen question comes ---------- */
// js/install1.js on an iPhone with a small popq that keeps the offers. fire = an event of the app; night(n) = n nights later
function guide(o) {
  o = o || {}; let t = o.t || Date.parse("2027-01-08T20:00:00Z"); class FD extends Date { constructor(...a) { a.length ? super(...a) : super(t); } static now() { return t; } }
  const offers = [], later = [], store = o.store || {}, ses = o.ses || {}, mem = (s) => ({ getItem: (k) => (k in s ? s[k] : null), setItem: (k, v) => { s[k] = String(v); }, removeItem: (k) => { delete s[k]; } });
  const w = makeWin({ Date: FD, Intl, navigator: { userAgent: o.ua || S27, standalone: !!o.standalone, onLine: true }, location: { hostname: "tunela.github.io", origin: "https://tunela.github.io", pathname: "/", search: "", href: "https://tunela.github.io/" }, localStorage: mem(store), sessionStorage: mem(ses),
    setTimeout: (f, ms) => { later.push([f, ms]); return later.length; }, clearTimeout() {} });
  w.PN = { mod() {}, fromLink: () => false, popq: { offer: (x) => { offers.push(x); return true; } } }; w.JOIN = { handled: () => !!o.handled, cardOn: () => !!o.card };
  const c = vm.createContext(w); ["js/util.js", "js/getapp.js", "js/install1.js"].forEach((f) => vm.runInContext(rd(f), c, { filename: f }));
  return { w, offers, store, fire: (n, d) => (w.document._l[n] || []).forEach((f) => f({ type: n, detail: d })), start: () => later.filter((x) => x[1] === 3000).forEach((x) => x[0]()), up: () => w.document.getElementById("ux-inst"), card: () => w.document.getElementById("i1-ask"), press: (c) => w.document.getElementById("i1-ask").querySelector(c).click() };
}
test("invited people get the guide too: owed from the join, and the first skål brings it once, with the group as the reason", () => {
  const p = guide({ handled: true, store: { "olnu.jn.done": "ABC234" } });
  p.fire("pn:group-joined", { name: "Ludvika Lager" }); assert.equal(p.offers.length, 0, "not at the join itself"); p.fire("pn:skal", { id: "1", on: false }); assert.equal(p.offers.length, 0, "a skål that was taken back"); p.fire("pn:skal", { id: "1", on: true });
  assert.equal(p.offers.length, 1); assert.equal(p.offers[0].prio, "social"); assert.ok(p.offers[0].show());
  // start-f (2 Jan 2027): first a small card over the map, no steps and no full page; "Visa hur" opens the page with the steps
  assert.equal(p.up(), null, "no full page"); assert.match(p.card().textContent, /^Få en notis när Ludvika Lager drar ut\s*På iPhone går det bara från hemskärmen\.\s*Inte nu\s*Visa hur$/); p.press(".i1-yes"); assert.equal(p.card(), null);
  const g = p.up(); assert.equal(g.querySelector("h2").textContent, "Lägg PintsNow på hemskärmen");
  assert.match(g.textContent, /Då får du en notis när Ludvika Lager drar ut\. På iPhone går det bara från hemskärmen\./); assert.match(g.textContent, /till vänster om adressen/); assert.doesNotMatch(g.textContent, /10 sekunder|nere i mitten/);
  p.fire("pn:skal", { id: "2", on: true }); assert.equal(p.offers.length, 1, "once");
  assert.match(rd("js/drinks.js"), /INSTALL1\.onBeerAccepted\(\)/, "after Annat too: who drinks cider or nothing gets the same question");
});
test("'Skåla med Lisa' on the invite page comes before the join event (her card is open first): the guide comes all the same", () => {
  const p = guide(); p.fire("pn:skal", { id: "1", on: true }); assert.equal(p.offers.length, 0); p.fire("pn:group-joined", { name: "Ludvika Lager" }); assert.equal(p.offers.length, 1);
  const q = guide(); q.fire("pn:skal", { id: "1", on: true }); q.fire("pn:skal", { id: "1", on: false }); q.fire("pn:group-joined", { name: "Ludvika Lager" }); assert.equal(q.offers.length, 0, "the server said no to that skål");
});
test("never: installed, a desktop, or while the invite page is open; not in the same visit as the question about notices", () => {
  const run = (o) => { const p = guide(o); p.fire("pn:group-joined", { name: "Ludvika Lager" }); p.fire("pn:skal", { id: "1", on: true }); return p; };
  assert.equal(run({ standalone: true }).offers.length, 0); assert.equal(run({ ua: "Mozilla/5.0 (X11; Linux x86_64) Chrome/141.0 Safari/537.36" }).offers.length, 0); assert.equal(run({ card: true }).offers.length, 0);
  assert.equal(run({ store: { "olnu.inst1": JSON.stringify({ n: 1, how: "done", k: "2027-01-08" }) } }).offers.length, 0, "installed from this browser");
  const p = run({ ses: { "pn.prompted": "push" } }); assert.equal(p.offers.length, 1); assert.equal(p.offers[0].show(), false); assert.equal(p.store["olnu.i1wait"], "1", "still owed: an other visit");
});
test("'Fortsätt utan att installera': nothing more this night, once more on a later night, then never by itself", () => {
  const p = guide(); p.fire("pn:group-joined", { name: "Ludvika Lager" }); p.fire("pn:skal", { on: true }); p.offers[0].show(); p.w.INSTALL1._close(); p.fire("pn:skal", { on: true }); assert.equal(p.offers.length, 1);
  const q = guide({ store: p.store, t: Date.parse("2027-01-09T20:00:00Z") }); q.fire("pn:skal", { on: true }); assert.equal(q.offers.length, 1); q.offers[0].show(); q.press(".i1-yes"); assert.match(q.up().textContent, /Andra kvällen/); q.w.INSTALL1._close();
  const r = guide({ store: q.store, t: Date.parse("2027-01-10T20:00:00Z") }); r.fire("pn:skal", { on: true }); r.start(); assert.equal(r.offers.length, 0);
});
test("the small card: 'Inte nu' counts as seen this night, and it comes once more on a later night (start-f)", () => {
  const p = guide(); p.fire("pn:group-joined", { name: "Ludvika Lager" }); p.fire("pn:skal", { on: true }); p.offers[0].show(); p.press(".i1-no"); assert.equal(p.card(), null); assert.equal(p.up(), null);
  const s = JSON.parse(p.store["olnu.inst1"]); assert.equal(s.n, 1); assert.equal(s.how, "skip"); p.fire("pn:skal", { on: true }); assert.equal(p.offers.length, 1, "nothing more this night");
  const q = guide({ store: p.store, t: Date.parse("2027-01-09T20:00:00Z") }); q.fire("pn:skal", { on: true }); assert.equal(q.offers.length, 1); q.offers[0].show(); q.press(".i1-no"); assert.equal(JSON.parse(q.store["olnu.inst1"]).n, 2);
  const a = guide({ ua: "Mozilla/5.0 (Linux; Android 15; SM-S938B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36" }); a.fire("pn:group-joined", { name: "Ludvika Lager" }); a.fire("pn:skal", { on: true }); a.offers[0].show(); assert.match(a.card().textContent, /^Lägg PintsNow på hemskärmen\s*Då öppnar du kartan med ett tryck\./, "Android gets notices without the icon too: we do not say that it must");
});
test("came back on an other night and has done nothing yet: one tip; the same night: nothing", () => {
  const p = guide(); p.fire("pn:group-joined", { name: "Ludvika Lager" }); const same = guide({ store: p.store }); same.start(); assert.equal(same.offers.length, 0);
  const q = guide({ store: p.store, t: Date.parse("2027-01-09T18:00:00Z") }); q.start(); assert.equal(q.offers.length, 1); assert.equal(q.offers[0].prio, "tip"); q.offers[0].show(); assert.match(q.card().textContent, /Få en notis när vännerna drar ut/); q.press(".i1-yes"); assert.equal(q.up().querySelector("h2").textContent, "Lägg PintsNow på hemskärmen");
  const r = guide({ store: q.store, t: Date.parse("2027-01-09T19:00:00Z") }); r.start(); assert.equal(r.offers.length, 0);
});
test("joined by a link and the app was closed before the event: the guide is owed at the next start, and the next skål brings it", () => {
  const p = guide({ store: { "olnu.jn.done": "ABC234", "olnu.intro": "1" } }); p.start(); assert.equal(p.offers.length, 0, "not at the start"); assert.equal(p.store["olnu.i1wait"], "1"); assert.ok(p.w.INSTALL1.owns(), "the old banner at the top stays quiet"); p.fire("pn:skal", { on: true }); assert.equal(p.offers.length, 1);
  const q = guide({ store: { "olnu.jn.done": "ABC234", "olnu.i1wait": "", "olnu.inst1": JSON.stringify({ n: 2, how: "skip", k: "2027-01-02" }) } }); q.start(); q.fire("pn:skal", { on: true }); assert.equal(q.offers.length, 0, "shown two times already: never again by itself");
});
test("the old sheet never opens by itself: docs/app.js does not know it any more (Inställningar opens it)", () => {
  assert.doesNotMatch(rd("app.js"), /showInstallGuide|guideSeen/); assert.match(rd("js/app-settings.js"), /t\("guideTitle"\), "", showInstallGuide/);
});

/* ---------- 5. the whole glass (only in the beta) ---------- */
function glass(o) {
  const cls = new Set(), later = [], on = {}, n = { end: 879 }, store = o.store || {};
  const document = { hidden: false, activeElement: { tagName: "BODY" }, addEventListener: (k, f) => { on[k] = f; }, getElementById: (id) => (id === "olnu-beta" && o.beta ? {} : null), querySelector: (s) => s === ".dock" ? { getClientRects: () => [1], getBoundingClientRect: () => ({ bottom: n.end }) } : null,
    documentElement: { get clientHeight() { return n.end; }, get scrollHeight() { return n.scroll || n.end; }, classList: { contains: (c) => cls.has(c), add: (c) => { cls.add(c); if (c === "ios-full" && o.works) n.end = o.works; }, remove: (c) => { cls.delete(c); if (c === "ios-full") n.end = 879; }, toggle: (c, v) => { if (v === undefined ? !cls.has(c) : v) cls.add(c); else cls.delete(c); } } } };
  const w = { document, navigator: { userAgent: o.ua || S27, standalone: o.home }, screen: { height: 926 }, get innerHeight() { return n.end; }, innerWidth: 428, localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem() {}, removeItem() {} }, location: { search: "" }, addEventListener() {}, dispatchEvent() {}, Event: class {}, setTimeout: (f, t) => { later.push([f, t]); return 1; }, clearTimeout() {} };
  w.window = w; if (o.later) w.PN = null; const c = vm.createContext(w); vm.runInContext(rd("js/hands.js"), c, { filename: "hands.js" });
  return { cls, on, w, wait: () => later.splice(0).forEach((x) => x[0]()) };
}
test("the whole glass: only in the beta, only the app on the Home Screen of an iPhone; olnu.iosfull = 0 switches it off", () => {
  const has = (o) => glass(o).cls.has("ios-full"); assert.equal(has({ home: true, beta: true }), true); assert.equal(has({ home: true, beta: false }), false, "live: as lane hands left it");
  assert.equal(has({ home: false, beta: true }), false, "a Safari tab"); assert.equal(has({ home: undefined, beta: true, ua: AMSG }), false); assert.equal(has({ home: true, beta: true, store: { "olnu.iosfull": "0" } }), false);
});
test("the whole glass: when it works the old half goes (ios-short), when the height is wrong we go back to it", () => {
  let p = glass({ home: true, beta: true, works: 926 }); p.wait(); assert.deepEqual([...p.cls], ["ios-full"]);
  p = glass({ home: true, beta: true, works: 973 }); p.wait(); assert.deepEqual([...p.cls], ["ios-short"], "higher than the screen");
  p = glass({ home: true, beta: true }); assert.ok(p.cls.has("ios-short")); p.wait(); assert.ok(p.cls.has("ios-short"), "nothing changed on the phone: the first half stays");
  assert.match(rd("hands.css"), /@media \(display-mode:standalone\) and \(orientation:portrait\)\{html\.ios-full\{min-height:min\(100lvh/);
});
test("the queue for calm pop-ups: a tick box that has the focus is no typing (an iPhone leaves it there after the tick of a skål, and then no question ever came)", () => {
  const a = { tagName: "INPUT", type: "checkbox" }, doc = { addEventListener() {}, getElementById: () => null, querySelectorAll: () => [], body: { className: "" }, activeElement: a, hidden: false };
  const w = loadScript("js/popq.js", { document: doc, performance: { now: () => 60000 }, getComputedStyle: () => ({}), setInterval: () => 0, clearInterval() {}, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
  assert.equal(w.PN.popq.idle(), true); doc.activeElement = { tagName: "INPUT", type: "text", getClientRects: () => [1] }; assert.equal(w.PN.popq.idle(), false, "a text field on the screen"); doc.activeElement = doc.body; assert.equal(w.PN.popq.idle(), true);
});
