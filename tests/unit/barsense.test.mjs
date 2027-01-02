// lane bars (1 Jan 2027, R10 6.2): docs/js/barsense.js + docs/js/barsearch.js. The search understands a need, a town and a typing error.
// The real files with the real lists (bars.json, places, placeinfo) on a small fake page: type a word, read the rows.
// Old code: "pizza" in Ludvika showed Fagersta (37 km) first; "smedjebacken", "quiz", "taxi" and "picthers" gave nothing -> red there.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const DOCS = new URL("../../docs/", import.meta.url), LUDVIKA = { lat: 60.1496, lng: 15.1878 };
class El {
  constructor(t) { Object.assign(this, { tagName: t, className: "", childNodes: [], attrs: {}, l: {}, hidden: false, style: {}, value: "", html: "", parentNode: null }); }
  get children() { return this.childNodes.filter((c) => c instanceof El); } get firstChild() { return this.childNodes[0] || null; } get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(""); } set textContent(v) { this.childNodes = v === "" ? [] : [{ textContent: String(v) }]; }
  get innerHTML() { return this.html; } set innerHTML(v) { this.html = v; this.childNodes = []; if (/<span/.test(v)) this.appendChild(new El("span")); }
  insertAdjacentHTML() {} appendChild(c) { this.childNodes.push(c); c.parentNode = this; return c; }
  insertBefore(c, b) { const i = this.childNodes.indexOf(b); c.parentNode = this; this.childNodes.splice(i < 0 ? this.childNodes.length : i, 0, c); return c; }
  setAttribute(k, v) { this.attrs[k] = v; } getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; } removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, f) { (this.l[t] = this.l[t] || []).push(f); } removeEventListener() {} click() { this.fire("click"); } fire(t, e) { (this.l[t] || []).forEach((f) => f(Object.assign({ preventDefault() {}, stopPropagation() {} }, e))); }
  get classList() { const s = this, has = (c) => s.className.split(" ").includes(c), add = (c) => { if (!has(c)) s.className += " " + c; }, remove = (c) => { s.className = s.className.split(" ").filter((x) => x !== c).join(" "); }; return { add, remove, contains: has, toggle: (c, on) => (on ? add(c) : remove(c)) }; }
  all(f, o = []) { this.children.forEach((c) => { if (f(c)) o.push(c); c.all(f, o); }); return o; }
  querySelectorAll(q) { return this.all((c) => c.className.split(" ").includes(q.slice(1))); } querySelector(q) { return this.querySelectorAll(q)[0] || null; }
  focus() {} blur() { this.blurred = true; } remove() {} getBoundingClientRect() { return { top: 100 }; }
}
// o: me, events, places (answers of the place search), lang
async function app(o = {}) {
  const ls = {}, opened = [], body = new El("body"), now = Date.parse("2027-01-01T19:30:00+01:00"), me = o.me || LUDVIKA, file = (u) => new URL(String(u).replace(/^\.\//, ""), DOCS);
  class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } }
  const win = { I18N: { lang: o.lang || "sv", L: (s, e) => (o.lang === "en" ? e : s), add() {}, t: (k) => k }, localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = v; }, removeItem() {} }, navigator: { onLine: !o.offline, userAgent: "x" }, location: { search: "", hash: "", href: "http://x/" },
    history: { state: null, pushState() {}, back() {} }, innerHeight: 844, addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), setTimeout, clearTimeout, setInterval: (f, m) => { const t = setInterval(f, m); t.unref(); return t; }, clearInterval, console, Promise, Intl, isFinite, Math, JSON, Date: Clock,
    fetch: (u) => { const p = file(u); return Promise.resolve(fs.existsSync(p) && !(o.offline && /place/.test(String(u))) ? { ok: true, json: async () => JSON.parse(fs.readFileSync(p, "utf8")) } : { ok: false, status: 404 }); },
    document: { createElement: (t) => new El(t), createTextNode: (t) => ({ textContent: t }), body, head: new El("head"), documentElement: new El("html"), getElementById: () => null, querySelectorAll: () => [], querySelector: () => null, addEventListener() {}, removeEventListener() {}, visibilityState: "visible" },
    PNI: { svg: () => "" }, SPORT: { pubs: () => [] }, EVSHEET: { _cache: () => ({ rows: o.events || [] }), _inTime: (e, t) => t === "tonight", openDetail: (id) => opened.push("event " + id), open: () => opened.push("events") },
    SYSTEMET: { cardText: (s) => ({ title: "Systembolaget", state: "" }), openNearest: () => opened.push("sb") } };
  win.window = win; const ctx = vm.createContext(win), run = (f) => { if (fs.existsSync(file(f))) vm.runInContext(fs.readFileSync(file(f), "utf8"), ctx, { filename: f }); };
  run("js/util.js"); win.PN = Object.assign(win.PN || {}, { mod() {}, placeSearch: { engine: () => (o.places ? "mapbox" : "osm"), query: async () => o.places || [] } });
  ["js/cities.js", "js/mapart.js", "js/oppet.js", "js/bars.js", "js/placecard.js", "js/walktime.js", "js/barkit.js", "js/barsense.js", "js/barsearch.js"].forEach(run);
  win.OPPET.hemfardSheet = () => opened.push("home");
  const api = { lastLoc: () => me, map: { getCenter: () => me, on() {}, getZoom: () => 14 }, beers: () => [], checkins: () => [], openBar: (b) => opened.push("bar " + b.name), toast() {} };
  try { win.OPPET.init(api); } catch (e) { /* the HUD is not here */ }
  win.BARS.init({ map: null, onChange() {} });
  for (let i = 0; i < 60 && !((win.BARS.nearby(me.lat, me.lng, 500) || []).length && win.OPPET.sbList()); i++) await new Promise((r) => setTimeout(r, 20));
  if (o.friends) { win.PN.friendList = { out: () => o.friends }; win.PN.friendCard = { lineOf: (b, c) => ({ place: (c && c.bar_name) || "La Parma", since: "där sedan 21:10" }), open: (b) => { opened.push("friend " + b.friend_name); return true; } }; win.PROFCARD = { open: (x) => opened.push("page " + x.name) }; }
  win.BARSEARCH.init(api); win.BARSEARCH.open("bars");
  const panel = body.children.find((c) => c.className.includes("bs-panel")), one = (c) => panel.all((x) => x.className.split(" ").includes(c))[0], inp = one("bs-input"), list = one("bs-list"), msg = one("bs-msg");
  const look = () => ({ msg: msg.hidden ? "" : msg.textContent, heads: list.children.filter((l) => l.className === "bs-h").map((l) => l.textContent), says: list.children.filter((l) => l.className === "bs-load").map((l) => l.textContent),
    rows: list.querySelectorAll(".bs-hit").map((b) => ({ t: b.querySelector(".bs-t").textContent, s: b.querySelector(".bs-s") ? b.querySelector(".bs-s").childNodes.map((x) => x.textContent).join(" · ") : "", tap: () => b.fire("click") })), more: list.querySelectorAll(".bs-rest").map((b) => ({ t: b.textContent, tap: () => b.fire("click") })) });
  const ask = async (q) => { inp.value = q; inp.fire("input"); await new Promise((r) => setTimeout(r, 230)); for (let i = 0; i < 90 && /Letar/.test(look().says.join()); i++) await new Promise((r) => setTimeout(r, 50)); return look(); };
  return { win, opened, inp, list, ask, look, enter: () => { inp.fire("keydown", { key: "Enter" }); return look(); } };
}
const metres = (s) => { const m = /(\d+(?:,\d+)?) (km|m)\b/.exec(s); return m ? +m[1].replace(",", ".") * (m[2] === "km" ? 1000 : 1) : NaN; };

test("a need: 'pizza' in Ludvika = the pizzerias here, not the one in Fagersta; Enter keeps the list", async () => {
  const a = await app(), r = await a.ask("pizza");
  assert.match(r.heads[0] || "", /^Pizza nära dig · \d+$/);
  assert.ok(r.rows.length >= 5 && r.rows.slice(0, 3).every((x) => metres(x.s) < 3000), JSON.stringify(r.rows.slice(0, 3)));
  const e = a.enter(); assert.equal(a.opened.length, 0); assert.equal(e.rows.length, r.rows.length); assert.ok(a.inp.blurred);
  const w = await a.ask("bästa pizzan falun"); assert.match(w.heads[0], /^Pizza i Falun/); assert.ok(w.rows.length >= 5 && w.rows.every((x) => !/\d (km|m)\b/.test(x.s)), "a town: no distance from its middle");
  const k = await a.ask("kebab"); assert.ok(k.rows.length >= 3 && /[Kk]ebab/.test(k.heads[0] + k.says[0]));
});

test("a town: its bars first, or its food places when it has no bar, and the way to the map", async () => {
  const a = await app(), f = await a.ask("falun");
  assert.match(f.heads[0], /^Krogar i Falun · \d+$/); assert.ok(f.rows.length >= 4); assert.match(f.rows[f.rows.length - 1].t, /^Visa Falun på kartan$/); assert.match(f.rows[f.rows.length - 1].s, /^5\d km bort$/);
  const s = await a.ask("smedjebacken"); assert.match(s.heads[0], /^(Ställen|Krogar) i Smedjebacken/); assert.ok(s.rows.length >= 3); assert.ok(s.rows.every((x) => x.s), "no row without a word about the place");
});

test("a typing error: bars, a need and a town", async () => {
  const a = await app(), p = await a.ask("picthers");
  assert.match(p.heads[0] || "", /^Menade du Pitchers\?$/); assert.match(p.rows[0].t, /^Pitcher/); assert.match(p.rows[0].s, /Ludvika/);
  const z = await a.ask("piza"); assert.match(z.msg, /Visar träffar för “Pizza”/); assert.match(z.heads[0], /^Pizza nära dig/);
  const t = await a.ask("smedjebaken"); assert.match(t.heads[0], /Smedjebacken/);
  const n = await a.ask("bishop arms falun"); assert.match(n.rows[0].t, /Bishops? Arms/); assert.match(n.rows[0].s, /Falun/);
  for (const [q, re] of [["la prama", /^La Parma/], ["grekska", /^Grekiska/], ["blackstoen", /^Blackstone/], ["lobybaren", /^Lobbybaren/], ["engleska", /^Engelska/], ["olerys", /^O'Learys/], ["bishop ams", /Bishops? Arms/]]) { const r = await a.ask(q); assert.match((r.rows[0] || {}).t || "", re, q); assert.match(r.heads[0], /^Menade du /); }
  const g = await a.ask("storgatan"); assert.equal(g.heads.length, 0, "a street name is no typing error: " + g.heads);
});

test("a street that the place search knows is not a typing error", async () => {
  const a = await app({ places: [{ title: "Pichters väg", lat: 60.15, lng: 15.19, sub: "Ludvika" }] }); await a.ask("pichters"); await new Promise((r) => setTimeout(r, 420));
  const r = a.look(); assert.deepEqual(r.heads, ["Platser"]); assert.equal(r.rows[0].t, "Pichters väg");
});

test("'öl' is not O'Learys; 'bar' is the bar here before a name in another town", async () => {
  const a = await app(), o = await a.ask("öl");
  assert.equal(o.rows[0].t, "Sök öl"); assert.ok(!o.rows.some((x) => /Learys|^The old/i.test(x.t)), o.rows.map((x) => x.t).join()); assert.ok(o.rows.length >= 2, "never only a sentence");
  const b = await a.ask("bar"); assert.match(b.rows[0].s, /Ludvika/);
});

test("names: a chain shows its 3 nearest and the rest on a tap; Enter opens the first row", async () => {
  const a = await app(), r = await a.ask("pitch");
  assert.equal(r.rows.length, 3); assert.match(r.rows[0].s, /Ludvika/); assert.match(r.more[0].t, /^Visa \d+ till$/);
  r.more[0].tap(); const all = a.look(); assert.ok(all.rows.length > 6); assert.ok(all.heads.includes("Längre bort"));
  a.enter(); await new Promise((x) => setTimeout(x, 30)); assert.deepEqual(a.opened, ["bar Pitchers"]);
});

test("events, the way home, open now and things that are not here: never an empty list", async () => {
  const ev = (id, kind, h, x) => Object.assign({ id, kind, title: "Fredagsquiz", place: "Pitchers", lat: 60.1499, lng: 15.1868, starts_at: new Date(Date.parse("2027-01-01T19:30:00+01:00") + h * 3600e3).toISOString() }, x);
  const a = await app({ events: [ev(7, "quiz", 1.5), ev(8, "quiz", 24 * 9), ev(9, "karaoke", 3), ev(10, "quiz", 2, { lat: 59.33, lng: 18.06 })] }), q = await a.ask("quiz");
  assert.equal(q.heads[0], "Quiz nära dig · 1"); assert.match(q.rows[0].s, /^ikväll 21:00 · Pitchers · \d+ m$/);
  q.rows[0].tap(); await new Promise((x) => setTimeout(x, 20)); assert.deepEqual(a.opened, ["event 7"]);
  const b = await app(), h = await b.ask("taxi"); assert.equal(h.rows[0].t, "Ta dig hem"); h.rows[0].tap(); await new Promise((x) => setTimeout(x, 20)); assert.deepEqual(b.opened, ["home"]);
  const d = await app(), far = await d.ask("shuffle bar"); assert.ok(far.rows.some((x) => x.t === "Shuffle Bar"), "the very name that was typed is there, however far: " + far.rows.map((x) => x.t));
  const c = await app(), n = await c.ask("sushi"); assert.match(n.says[0], /^Ingen sushi inom 15 km\. Närmast:$/); assert.ok(metres(n.rows[0].s) > 15000);
  for (const w of ["öppet nu", "match", "vin", "systemet", "uteservering", "quiz"]) { const r = await c.ask(w); assert.ok(r.rows.length >= 1, w + ": " + JSON.stringify(r)); }
  const e = await app({ lang: "en" }), t = await e.ask("open now"); assert.ok(!/[åäö]/.test(t.says.concat(t.heads).join()), t.says.concat(t.heads).join());
});

test("nothing typed: words to tap, and only words that have an answer", async () => {
  const at = (h) => new Date(Date.parse("2027-01-01T19:30:00+01:00") + h * 3600e3).toISOString(), chips = (a) => a.list.querySelectorAll(".bs-chip").map((b) => b.textContent);
  const a = await app({ events: [{ id: 1, kind: "sport", sport: "hockey", title: "Leksands IF – Mora IK", town: "Leksand", lat: 60.73, lng: 14.99, starts_at: at(44) }, { id: 2, kind: "sport", title: "Arsenal – Chelsea", tv: true, starts_at: at(20) }] });
  assert.deepEqual(chips(a).slice(0, 3), ["Öppet nu", "Mat", "Match"]); assert.ok(!chips(a).includes("Quiz"), "no quiz this week = no word for it");
  a.list.querySelectorAll(".bs-chip")[2].fire("click"); await new Promise((r) => setTimeout(r, 260)); const m = a.look(); assert.match(m.heads[0], /^Matcher nära dig · [12]$/); assert.equal(a.inp.value, "Match");
  const t = await a.ask("leksand"); assert.ok(t.heads.includes("På gång i Leksand")); assert.ok(t.rows.some((x) => /^Leksands IF/.test(x.t)) && !t.rows.some((x) => /^Arsenal/.test(x.t)));
  assert.ok(!chips(await app()).includes("Match"));
});

test("offline: no 'Ingen pizza' when the app could not look; the bars of bars.json are still found", async () => {
  const a = await app({ offline: true }), r = await a.ask("pizza"); assert.match(r.says[0] || "", /^Du är offline/); assert.ok(!/Ingen pizza/.test(r.says.join()));
  const p = await a.ask("pitch"); assert.match(p.rows[0].t, /^Pitchers/);
});

test("a fault in the new part never leaves an empty search: barsearch.js draws its plain list, and the error is reported", async () => {
  const a = await app(), S = a.win.PN.barsense, list = { innerHTML: "half a list" }, thrown = [], t0 = a.win.setTimeout; a.win.setTimeout = (f) => { try { f(); } catch (e) { thrown.push(e); } };
  assert.equal(S.paint({ ui: { list }, st: null }), false); assert.equal(list.innerHTML, ""); assert.equal(thrown.length, 1); assert.equal(S.chips({ ui: null }), undefined); a.win.setTimeout = t0;
  S.paint = () => false; const r = await a.ask("pitch"); assert.match(r.rows[0].t, /^Pitchers/); assert.equal(r.heads.length, 0);   // the old list
});

test("the rules: two swapped letters are one error; short words must be right; a word is a need from 4 letters", async () => {
  const S = (await app()).win.PN.barsense, n = (await app()).win.BARSEARCH._norm;
  assert.equal(S.edits("prama", "parma", 1), 1); assert.equal(S.edits("pitchers", "picthers", 2), 1); assert.equal(S.edits("abc", "xyz", 1), 2);
  assert.equal(S.needWord("piz"), ""); assert.equal(S.needWord("pizz"), "pizza"); assert.equal(S.needWord("ol"), "beer"); assert.equal(S.needWord("pitchers"), "");
  assert.equal(S.parse("krog köpsmans", n), null); assert.equal(S.parse("The", n), null); assert.equal(S.parse("öppet nu nära mig", n).need, "open"); assert.equal(S.parse("vin borlänge", n).town.name, "Borlänge");
  assert.deepEqual(["pub quiz", "krog med uteservering", "match på tv", "var finns öppna krogar", "sport bar"].map((q) => (S.parse(q, n) || {}).need), ["quiz", "outdoor", "sport", "open", "sport"]); assert.equal(S.parse("karaoke baren visby", n), null); assert.equal(S.parse("pizza quiz", n), null);
  assert.equal(S.meant("olk", n), null); assert.equal(S.meant("kebba", n).q, "kebab"); assert.equal(S.nameGap(["lobyb"], "lobbybaren grand hotel elektra", ""), 1.5); assert.equal(S.nameGap(["stortorget"], "stortorgskallaren", ""), Infinity);
});

// ---------- polish2 (2 Jan 2027): what the independent reader typed ----------
test("'uber' and 'bolt' = the way home, not the bar Suber in Göteborg", async () => {
  const a = await app(); for (const q of ["uber", "bolt"]) { const r = await a.ask(q); assert.equal(r.rows[0].t, "Ta dig hem", q); assert.ok(!r.rows.some((x) => /Suber/.test(x.t)), q); }
});
test("'kebab' shows what there is: no 'Ingen kebab' when pizzerias are near", async () => {
  const a = await app(), r = await a.ask("kebab"); assert.ok(r.rows.length >= 3); assert.ok(!/Ingen kebab/.test(r.says.join() + r.msg), r.says.join());
});
test("'toalett' and 'nattmat' answer with places that are open now, or say that the hours are missing; never an empty list", async () => {
  const a = await app(); for (const q of ["toalett", "nattmat", "toa"]) { const r = await a.ask(q); assert.ok(r.rows.length >= 1, q); assert.match(r.heads[0], /öppet nu|Öppet nu|Öppettider saknas/, q); assert.ok(!/Hittade inget|Ingen krog i appen/.test(r.msg), q); }
});
test("a friend by name comes first, with the place; the tap opens her card; her name is not sent to the place service", async () => {
  const a = await app({ friends: [{ name: "Lisa", ci: { bar_name: "Lobbybaren" } }, { name: "Oskar", b: { friend_name: "Oskar" } }], places: [{ title: "Lisa gata", lat: 60, lng: 15 }] }), r = await a.ask("lisa");
  assert.equal(r.heads[0], "Vänner"); assert.equal(r.rows[0].t, "Lisa"); assert.match(r.rows[0].s, /Lobbybaren · där sedan 21:10/); assert.ok(!r.rows.some((x) => x.t === "Lisa gata"));
  r.rows[0].tap(); assert.deepEqual(a.opened, ["page Lisa"]);
  const b = await app({ friends: [{ name: "Oskar", b: { friend_name: "Oskar" } }] }), o = await b.ask("osk"); o.rows[0].tap(); assert.deepEqual(b.opened, ["friend Oskar"]);
  const c = await app({ friends: [{ name: "Oskar", b: { friend_name: "Oskar" } }] }); await c.ask("oskar"); c.enter(); assert.deepEqual(c.opened, ["friend Oskar"], "Enter opens the friend");
});
