// lane groupslib (1 Jan 2027): the 18+ question with four digits, "Mina grupper", the faces on the invite page, the title of the group
// views and the beer library. Run: node --test tests/unit/groupslib.test.mjs. A small DOM (below) stands in for the browser.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const DOCS = new URL("../../docs/", import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, DOCS), "utf8");

/* ---------- a small DOM: only what safety.js uses ---------- */
function makeDoc() {
  const doc = { activeElement: null, hidden: false, readyState: "complete", addEventListener() {}, removeEventListener() {} };
  const one = (e, s) => { const m = /^([a-z]*)((?:[.#][\w-]+|\[[\w-]+(?:="[^"]*")?\])*)$/i.exec(s.trim()); if (!m) return false;
    if (m[1] && e.tagName !== m[1].toUpperCase()) return false;
    return (m[2].match(/[.#][\w-]+|\[[^\]]+\]/g) || []).every((p) => p[0] === "." ? e.className.split(/\s+/).includes(p.slice(1)) : p[0] === "#" ? e.id === p.slice(1)
      : (([, k, v]) => v === undefined ? e.hasAttribute(k) : e.getAttribute(k) === v)(/^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(p))); };
  const hit = (e, s) => s.split(",").some((x) => one(e, x));
  class El {
    constructor(t) { this.tagName = String(t).toUpperCase(); this.children = []; this.parentNode = null; this.at = {}; this.ls = []; this.value = ""; this.checked = false; this.disabled = false; this.own = ""; this.style = {}; }
    get className() { return this.at.class || ""; } set className(v) { this.at.class = String(v); }
    get id() { return this.at.id || ""; } set id(v) { this.at.id = v; }
    get hidden() { return "hidden" in this.at; } set hidden(v) { if (v) this.at.hidden = ""; else delete this.at.hidden; }
    get classList() { const e = this, l = () => e.className.split(/\s+/).filter(Boolean); return { add: (...c) => { e.className = [...new Set([...l(), ...c])].join(" "); }, remove: (...c) => { e.className = l().filter((x) => !c.includes(x)).join(" "); },
      contains: (c) => l().includes(c), toggle: (c, on) => { const has = l().includes(c), w = on === undefined ? !has : !!on; if (w && !has) e.className = [...l(), c].join(" "); if (!w && has) e.className = l().filter((x) => x !== c).join(" "); return w; } }; }
    setAttribute(k, v) { this.at[k] = String(v); if (k === "value") this.value = String(v); if (k === "disabled") this.disabled = true; } getAttribute(k) { return k in this.at ? this.at[k] : null; } hasAttribute(k) { return k in this.at; } removeAttribute(k) { delete this.at[k]; if (k === "disabled") this.disabled = false; }
    appendChild(c) { return this.insertBefore(c, null); }
    insertBefore(c, ref) { if (c.parentNode) c.remove(); const i = ref ? this.children.indexOf(ref) : this.children.length; this.children.splice(i, 0, c); c.parentNode = this; return c; }
    removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parentNode = null; return c; } remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    get textContent() { return this.own + this.children.map((c) => c.textContent).join(" "); } set textContent(v) { this.children = []; this.own = String(v); }
    set innerHTML(v) { this.textContent = String(v).replace(/<[^>]*>/g, ""); } get innerHTML() { return this.textContent; }
    get nextElementSibling() { const s = this.parentNode ? this.parentNode.children : []; return s[s.indexOf(this) + 1] || null; }
    get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === doc.body; }
    contains(x) { for (let n = x; n; n = n.parentNode) if (n === this) return true; return false; }
    all() { return this.children.flatMap((c) => [c, ...(c.all ? c.all() : [])]); }
    querySelectorAll(s) { return this.all().filter((e) => e.tagName && hit(e, s)); } querySelector(s) { return this.querySelectorAll(s)[0] || null; }
    closest(s) { for (let n = this; n && n.tagName; n = n.parentNode) if (hit(n, s)) return n; return null; }
    addEventListener(t, fn, cap) { this.ls.push([t, fn, !!cap]); } removeEventListener(t, fn, cap) { this.ls = this.ls.filter((l) => !(l[0] === t && l[1] === fn && l[2] === !!cap)); }
    dispatchEvent(e) { const path = []; for (let n = this; n; n = n.parentNode) path.push(n); let stop = false; e.target = this; e.preventDefault = () => { e.defaultPrevented = true; }; e.stopPropagation = e.stopImmediatePropagation = () => { stop = true; };
      for (const cap of [true, false]) for (const n of cap ? [...path].reverse() : path) { if (stop) return !e.defaultPrevented; for (const l of [...n.ls]) if (l[0] === e.type && l[2] === cap) l[1].call(n, e); } return !e.defaultPrevented; }
    click() { if (!this.disabled) this.dispatchEvent({ type: "click" }); } focus() { doc.activeElement = this; } blur() { doc.activeElement = null; } select() {} setSelectionRange() {}
  }
  doc.createElement = (t) => new El(t); doc.createTextNode = (t) => ({ textContent: String(t), parentNode: null, remove() {} });
  doc.body = new El("body"); doc.documentElement = new El("html"); doc.head = new El("head");
  doc.querySelector = (s) => doc.body.querySelector(s); doc.querySelectorAll = (s) => doc.body.querySelectorAll(s); doc.getElementById = (i) => doc.body.querySelector("#" + i);
  return doc;
}
const NOW_Y = +new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", year: "numeric" }).format(new Date());

// one page of the app with the 18+ question and its own amber button. lang: "sv" | "en"
async function agePage(lang) {
  const kv = {}, box = (o) => ({ getItem: (k) => (k in o ? o[k] : null), setItem: (k, v) => { o[k] = String(v); }, removeItem: (k) => { delete o[k]; } });
  const document = makeDoc(), win = { document, localStorage: box(kv), sessionStorage: box({}), I18N: { lang: lang || "sv" }, U: { esc: String }, location: { search: "" }, addEventListener() {} };
  win.window = win;
  class Event { constructor(t) { this.type = t; } }
  vm.runInNewContext(read("js/safety.js"), Object.assign(win, { Event, Promise, setTimeout, clearTimeout, setInterval: () => 0, Intl, console }));
  const cb = document.createElement("input"), go = document.createElement("button"), pane = document.createElement("div"); let ran = 0;
  go.textContent = "Kör!"; go.addEventListener("click", () => { if (cb.checked) ran++; });
  const w = win.SAFETY.ageWidget(cb); pane.appendChild(w); pane.appendChild(go); document.body.appendChild(pane);
  await Promise.resolve(); await Promise.resolve();
  const field = w.querySelector(".sf-age-in") || w.querySelector("select");
  return { win, document, kv, cb, go, w, field, ran: () => ran, SAFETY: win.SAFETY,
    write(v) { field.focus(); field.value = String(v); field.dispatchEvent(new Event("input")); field.dispatchEvent(new Event("change")); },
    shut: () => !!document.body.querySelector(".sf-block"), page: () => (document.body.querySelector(".sf-ov") || { textContent: "" }).textContent };
}

test("18+: a year in the field decides nothing, only the button does (before: one tap on a wrong row closed the app for 24 hours)", async () => {
  const p = await agePage();
  p.write(NOW_Y - 12);
  assert.equal(p.shut(), false, "the app closed before the button"); assert.equal(p.kv["olnu.ageNo"], undefined); assert.equal(p.cb.checked, false);
  p.write("1990");   // a mistake can be corrected
  p.go.click();
  assert.equal(p.ran(), 1, "the page goes on with the same tap"); assert.equal(p.cb.checked, true); assert.equal(p.kv["olnu.age18"], "1"); assert.equal(p.shut(), false);
  assert.equal(p.kv["olnu.agePend"], JSON.stringify({ y: 1990, b: null }), "the server gets the same answer as before (set_age_ok)");
});

test("18+: the limit is not on the screen before the answer, in Swedish and English", async () => {
  for (const lang of ["sv", "en"]) {
    const p = await agePage(lang);
    assert.ok(p.field && p.field.tagName === "INPUT", "one field, no list of years");
    assert.ok(!/18|eighteen|arton/i.test(p.w.textContent), p.w.textContent);
    for (const e of [p.w, ...p.w.all()]) for (const v of Object.values(e.at || {})) assert.ok(!/18/.test(v), "attribute " + v);
  }
  const v14 = read("js/v14.js"), texts = [...v14.matchAll(/ageText: "([^"]*)"/g)].map((m) => m[1]);
  assert.ok(texts.length >= 1, "ageText"); texts.forEach((t) => assert.ok(!/18/.test(t), t));
});

test("18+: four digits show the age, the same line for every year and before the button (a wrong digit closed the app for an adult, and nothing had shown it)", async () => {
  const p = await agePage(), line = () => p.w.querySelector(".sf-age-msg").textContent;
  for (const age of [12, 17, 18, 27, 64]) { p.write(NOW_Y - age); assert.equal(line(), "Du fyller " + age + " i år. Stämmer det?"); assert.equal(p.shut(), false); assert.equal(p.kv["olnu.ageNo"], undefined); }
  p.write("201"); assert.equal(line(), ""); p.write("1890"); assert.equal(line(), ""); p.write(NOW_Y); assert.equal(line(), "");
  p.write("1990"); p.go.click(); assert.equal(line(), "Välkommen in."); assert.equal(p.ran(), 1);
  const e = await agePage("en"); e.write(NOW_Y - 30); assert.equal(e.w.querySelector(".sf-age-msg").textContent, "You turn 30 this year. Is that right?");
});

test("18+: too young = a kind page, no way to guess the limit, and the answer is kept as before", async () => {
  const p = await agePage();
  p.write(NOW_Y - 15); p.go.click();
  assert.equal(p.ran(), 0); assert.equal(p.cb.checked, false); assert.ok(p.shut()); assert.ok(+p.kv["olnu.ageNo"] > 0); assert.equal(p.kv["olnu.age18"], undefined);
  assert.match(p.page(), /Vi ses när du har fyllt 18\./); assert.ok(!/24|i morgon|fel år|försök igen/i.test(p.page()), p.page());
});

test("18+: 18 this year = one more question; both answers work", async () => {
  const a = await agePage(); a.write(NOW_Y - 18); a.go.click();
  const bd = a.w.querySelector(".sf-age-bd"); assert.equal(bd.hidden, false); assert.equal(a.ran(), 0); assert.equal(a.shut(), false);
  bd.querySelector('[data-bd="1"]').click();
  assert.equal(a.ran(), 1); assert.equal(a.kv["olnu.agePend"], JSON.stringify({ y: NOW_Y - 18, b: true }));
  const b = await agePage(); b.write(NOW_Y - 18); b.go.click(); b.w.querySelector('[data-bd="0"]').click();
  assert.equal(b.ran(), 0); assert.ok(b.shut()); assert.ok(+b.kv["olnu.ageNo"] > 0);
});

test("18+: the button is grey but alive: fewer than four digits or a strange year says what is missing", async () => {
  const p = await agePage();
  assert.equal(p.go.getAttribute("aria-disabled"), "true"); assert.equal(p.go.disabled, false);
  p.go.click(); assert.match(p.w.textContent, /Skriv året med fyra siffror\./);
  p.write("199"); p.go.click(); assert.match(p.w.textContent, /Skriv året med fyra siffror\./);
  p.write("1890"); assert.equal(p.go.getAttribute("aria-disabled"), "false"); p.go.click(); assert.match(p.w.textContent, /Kolla året\./);
  assert.equal(p.ran(), 0); assert.equal(p.shut(), false); assert.equal(p.kv["olnu.ageNo"], undefined);
});

test("18+: the rule as a table (year now = 2027)", async () => {
  const s = (await agePage()).SAFETY._ageStep;
  for (const [year, had, want] of [["", null, "short"], ["200", null, "short"], ["20091", null, "short"], ["1919", null, "check"], ["2027", null, "check"], ["2031", null, "check"],
    ["1920", null, "in"], ["2008", null, "in"], ["2009", null, "ask"], ["2009", true, "in"], ["2009", false, "out"], ["2010", null, "out"], ["2026", null, "out"]]) assert.equal(s(year, had, 2027), want, year + " " + had);
});

/* ---------- who sees you ---------- */
function load(file, extra) { const win = Object.assign({ addEventListener() {}, document: { readyState: "complete", getElementById: () => null, querySelector: () => null } }, extra); win.window = win; vm.runInNewContext(read(file), win); return win; }

test("Synlighet: the choice says 'Mina grupper' and names them with their size; friends without a group see only the area", () => {
  const packs = {}, V = load("js/viswho.js", { DIALEKT: { register: (l, p) => { packs[l] = p; } } }).VISWHO;
  assert.equal(packs["sv-neutral"]["vis.vanner"], "Mina grupper"); assert.equal(packs["en-neutral"]["vis.vanner"], "My groups");
  const gs = [{ name: "Ludvika Lager", member_count: 6 }, { name: "Jobbet", member_count: 11 }, { name: "Brännboll", member_count: 4 }], line = (m, g, e) => V.words(m, g, e).join("");
  assert.equal(line("vanner", gs.slice(0, 2)), "Ludvika Lager (6) och Jobbet (11) ser din pin och ditt namn. Vänner utanför dina grupper ser bara området eller krogen, utan namn. Andra ser ingenting.");
  assert.match(line("vanner", gs), /^Ludvika Lager \(6\), Jobbet \(11\) och 1 till ser din pin/);
  assert.match(line("vanner", null), /^Dina grupper ser din pin/); assert.match(line("vanner", []), /^Du är inte med i någon grupp\. Ingen ser din pin/);
  assert.match(line("alla", gs.slice(0, 1)), /^Ludvika Lager \(6\) ser din pin och ditt namn\. Alla andra ser bara området eller krogen, utan namn\.$/);
  assert.match(line("vanner", gs.slice(0, 1), true), /^Ludvika Lager \(6\) sees your pin and your name\./);
});

/* ---------- group pages and the invite page ---------- */
test("a group page names its view: 'Ikväll', 'Om gruppen', else the group", () => {
  const T = load("js/grouplook.js").GROUPLOOK.titleOf;
  assert.deepEqual(["home", "plus", "info"].map((v) => T(v, "Ludvika Lager", false)), ["Ludvika Lager", "Ikväll", "Om gruppen"]);
  assert.deepEqual(["home", "plus", "info"].map((v) => T(v, "Ludvika Lager", true)), ["Ludvika Lager", "Tonight", "About the group"]);
});

test("invite page: the friend who invites stands first, at most four, a green ring only for people who are out", () => {
  const P = (d) => load("js/joinlook.js").JOINLOOK.people(d).map((x) => x.n + (x.out ? "*" : "")).join(" ");
  assert.equal(P({ by: "Lisa", faces: ["Oskar", "Lisa", "Ida", "Rolf"], out: 3 }), "Lisa* Oskar* Ida* Rolf");
  assert.equal(P({ by: "Lisa", faces: ["O", "L", "I", "R"], out: 1 }), "Lisa O* L I");   // letters only: nobody is counted as Lisa
  assert.equal(P({ by: "", faces: [], out: 0 }), ""); assert.equal(P({ by: "Lisa", faces: [], out: 0 }), "Lisa");
  assert.equal(P({ by: "Lisa", faces: ["Lisa", "Ida"], out: 0, ev: { yes: 5 } }), "Lisa Ida");
});

/* ---------- the beer library ---------- */
const lib = (() => {
  const win = { localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, I18N: { lang: "sv" }, fetch: (u) => { const f = new URL(String(u).replace(/^\.\//, ""), DOCS);
    return Promise.resolve(fs.existsSync(f) ? { ok: true, status: 200, json: () => Promise.resolve(JSON.parse(fs.readFileSync(f, "utf8"))) } : { ok: false, status: 404, json: () => Promise.reject(new Error("404")) }); } };
  win.window = win; vm.runInNewContext(read("js/beerlib.js"), { window: win, document: { createElement: () => ({}), getElementById: () => null }, fetch: win.fetch, Intl, Promise, setTimeout, clearTimeout });
  return win.BEERLIB;
})();

test("breweries: every row has a name, a count and a beer for the picture; more than 400 have a land", async () => {
  await lib.load(); const l = lib.breweryList();
  assert.ok(l.length > 300, "breweries " + l.length); assert.ok(l.every((x) => x.b && x.b.name), "a beer for each picture");
  assert.ok(l.filter((x) => x.cc).length > 400, "land on " + l.filter((x) => x.cc).length + " of " + l.length);
});

test("a brewery has one spelling (two rows before: 'Brutal Brewing' and 'Brutal brewing', 'A. Le Coq' and 'A.LeCoq'); names that start with a number stand last", async () => {
  const d = await lib.load(), by = {}, key = (n) => n.normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "");
  d.beers.forEach((b) => { const k = b.brewery && key(b.brewery); if (k) (by[k] = by[k] || new Set()).add(b.brewery); });
  const first = lib.breweryList().findIndex((x) => /^[0-9]/.test(x.name)); assert.ok(first > 500 && lib.breweryList().slice(first).every((x) => /^[0-9]/.test(x.name)), "the first number is row " + first);
  assert.deepEqual(Object.values(by).filter((s) => s.size > 1).map((s) => [...s].join(" / ")), []);
});

test("every land in the library has a flag", async () => {
  const d = await lib.load(), css = read("beerlib.css"), lands = [...new Set(d.beers.map((b) => b.country).filter(Boolean))];
  assert.ok(lands.length > 30); assert.deepEqual(lands.filter((c) => !css.includes("[data-cc=" + c + "]")), []);
});

test("drawn icons: a page that never rests keeps the phone emoji for at most 300 ms (before: until the page was quiet)", () => {
  const src = read("js/pnds.js"), a = src.indexOf("/* ds12 icons START"), b = src.indexOf("/* ds12 icons END"); assert.ok(a > 0 && b > a);
  let now = 1000, id = 0, timers = [], change = null; const runs = [];
  const document = { readyState: "complete", body: {}, querySelectorAll: () => { runs.push(now); return []; }, addEventListener() {} };
  class MutationObserver { constructor(fn) { change = fn; } observe() {} }
  vm.runInNewContext(src.slice(a, b), { window: { MutationObserver }, MutationObserver, document, NodeFilter: {}, Date: { now: () => now }, Math,
    setTimeout: (fn, ms) => { timers.push({ id: ++id, at: now + (ms || 0), fn }); return id; }, clearTimeout: (x) => { timers = timers.filter((t) => t.id !== x); } });
  const node = { nodeType: 1, closest: () => null }, from = now; runs.length = 0;
  for (; now < from + 1000; now += 10) { if ((now - from) % 20 === 0) change([{ target: node }]); const due = timers.filter((t) => t.at <= now); timers = timers.filter((t) => t.at > now); due.forEach((t) => t.fn()); }
  assert.ok(runs.length >= 3 && runs[0] - from <= 300, "runs at " + runs.map((x) => x - from).join(", "));
  assert.ok(runs.length <= 6, "not more than about 4 times in a second: " + runs.length);
});
