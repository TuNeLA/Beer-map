// Lane drinks2 (2 Jan 2027): what the reader "drinks" and the owner (I-192) found. Each test is red on the code of 03934aa1.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { DOCS, functionSource } from "./load.mjs";
const rd = (f) => fs.readFileSync(path.join(DOCS, f), "utf8");
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/* ---------- the pause: the time can be read at every level of the glass (owner I-192, reader drinks-g) ---------- */
test("the time on the glass: the drink is deeper behind the figures while its light edge passes them, and only then", () => {
  const src = rd("js/app-beer.js"), deep = vm.runInNewContext("(" + functionSource(src, "deepAt") + ")");
  assert.deepEqual(["14.0%", "36.0%", "38.5%", "41.0%", "50.0%", "62.0%", "69.0%", "90.0%"].map((f) => deep(f)), ["0.00", "0.00", "0.50", "1.00", "1.00", "1.00", "0.50", "0.30"]);
  assert.match(functionSource(src, "tickCooldown"), /setProperty\("--deep", deepAt\(fillAt\(left\)\)\)/);
  const css = rd("drinks.css").replace(/\/\*[\s\S]*?\*\//g, ""), rule = css.match(/#btn-beer\.cooldown:not\(\.undo\)::before\{([^}]*)\}/)[1];
  assert.match(rule, /opacity:var\(--deep,0\)/); assert.match(rule, /var\(--kd\)[^;]*var\(--fill,0%\)[^;]*transparent/, "only where there is drink"); assert.match(rule, /mask:radial-gradient/);
});
test("the time on the glass: cream on the deep colour of each drink >= 4.5:1", () => {
  const all = rd("drinks.css") + rd("season.css") + rd("styles.css"), hex = (n) => all.match(new RegExp(n + ":\\s*(#[0-9a-f]{6})", "i"))[1], foam = hex("--foam");
  for (const n of ["--mk-ol-d", "--mk-cider-d", "--mk-vin-d", "--mk-drink-d", "--ss-glogg-deep"]) { assert.ok(ratio(foam, hex(n)) >= 4.5, n + " " + ratio(foam, hex(n))); assert.ok(all.includes("--kd:var(" + n + ")"), n + " is used"); }
});
test("the time on the glass: the dark edge lies under ALL figures (each figure had its own stroke, and it cut a piece out of the one before it)", () => {
  const html = vm.runInNewContext("(" + functionSource(rd("js/app-beer.js"), "timeHTML") + ")", { U: { esc: (s) => s } })("5:23");
  assert.equal(html.replace(/<[^>]+>/g, ""), "5:23", "a screen reader and the tests read the time one time"); assert.deepEqual([...html.matchAll(/data-c="(.)"/g)].map((m) => m[1]), ["5", ":", "2", "3"]);
  const css = rd("beerui.css"); assert.match(css, /\.bt-t>span::before\{content:attr\(data-c\);[^}]*z-index:-1;[^}]*text-shadow:var\(--bu-edge-t\)/); assert.doesNotMatch(css, /#btn-beer\.cooldown:not\(\.undo\) #beer-label\{[^}]*text-stroke/);
});

/* ---------- the picture that one sends, page 2 of the report, "Ditt 2026": no strangers (reader pages-c) ---------- */
const at = (h, m) => new Date(Date.UTC(2027, 0, h >= 12 ? 15 : 16, h - 1, m)).toISOString();
// the real js/after2.js (and js/yearstory.js) with people that one can count: each drawn person says who it is
function report(o = {}) {
  const w = { localStorage: { getItem: () => null, setItem() {} }, location: { search: "", href: "http://x/", pathname: "/", hash: "" }, navigator: {}, history: { state: null }, console, Intl, Date, setTimeout, clearTimeout, URL, URLSearchParams, document: { addEventListener() {}, documentElement: { lang: "sv" } }, addEventListener() {} };
  w.window = w; const names = o.names || ["Anton", "Oskar", "Ida", "Lisa"], spec = (n) => ({ who: n });
  w.PN = { mod() {}, pnav: { col: () => 0, html: () => "" }, figure: { svg: (a) => `<svg viewBox="0 -14 200 214">[${a.who || "shape"}]</svg>`, blank: (x) => `<svg viewBox="0 -14 200 214">[blank ${x.letter}]</svg>` } };
  w.AVATAR = { me: () => ({ spec: spec("Anton") }), lookup: (k) => { const n = k.split("|")[3].replace("k-", ""); return n === "undefined" || (o.bare || []).includes(n) ? null : { a: spec(n) }; } };
  const c = vm.createContext(w); let txt = rd("js/after-content.js"); txt = txt.slice(txt.indexOf("/* lane:after A2 (10 Nov)")); vm.runInContext(txt, c); ["js/wedid.js", "js/after2.js", "js/yearstory.js"].forEach((f) => vm.runInContext(rd(f), c, { filename: f }));
  const P = { lat: 60.15, lng: 15.18, bar_id: "l", name: "La Parma" }, night = { v: 1, night: at(4, 0), evening: "2027-01-15", group: { id: "g1", name: "Ludvika Lager" }, groups: [], ghost_me: !!o.ghost,
    people: names.filter((n) => !(o.ghost && n === "Anton")).map((n, i) => ({ k: "k-" + n, name: n, is_me: n === "Anton", first_at: at(21, i), last_at: at(0, 10), bars: 1, home_at: at(1, 0), skal: 1, out: true })), stops: names.map((n, i) => Object.assign({ k: "k-" + n, at: at(22, i) }, P)), homes: [], prev: null };
  return { A: w.AFTER2, m: w.AFTER2._model(night), year: w.PN.yearStory };
}
const who = (figs) => Array.from(figs, (f) => (f.s || f).match(/\[(.*?)\]/)[1]);
test("the picture for the group chat: our own characters, I in the middle, each one time (before: four ready-made strangers in the dark)", () => {
  const { A, m } = report(), x = A._picFor(m, m.cards.length - 1, { places: true, to: "group" });
  assert.deepEqual(who(x.figs), ["Oskar", "Ida", "Anton", "Lisa"]); assert.ok(Array.from(x.figs).every((f) => !f.ink), "nobody is a shadow");
});
test("the picture for an other app: only I have a face, the others are shapes, as many as we were; also from the button on the page; Spökläge = I am not there either", () => {
  const { A, m } = report(); for (const o of [{ places: true }, { places: true, to: "other" }, undefined]) { const x = A._picFor(m, m.cards.length - 1, o); assert.deepEqual(who(x.figs), ["shape", "shape", "Anton", "shape"]); assert.deepEqual(Array.from(x.figs, (f) => !!f.ink), [true, true, false, true]); }
  const g = report({ ghost: true }); assert.deepEqual(who(g.A._picFor(g.m, g.m.cards.length - 1, { places: true }).figs), ["shape", "shape", "shape"]);
  assert.match(functionSource(rd("js/after2.js"), "shadow"), /"source-in"/, "a shape is one flat colour: no face can be seen in it"); assert.doesNotMatch(rd("js/after2.js") + rd("js/yearstory.js") + rd("after2.css"), /crowd\(|looks\.PEOPLE|a2-dark/, "the ready-made people are gone");
});
test("page 2 'Här var ni samlade': everybody who was out, as on the first page, so it never tells who was at which place", () => {
  const { A, m } = report({ names: ["Anton", "Oskar", "Ida", "Lisa", "Maja", "Elin", "Robban"] }), html = A._card(m.cards.find((c) => c.type === "we"), m), l = [...html.matchAll(/\[(\w+)\]/g)].map((x) => x[1]);
  assert.equal(l.length, 7); assert.deepEqual([...l].sort(), ["Anton", "Elin", "Ida", "Lisa", "Maja", "Oskar", "Robban"]); assert.equal(l.indexOf("Anton"), 5, "the middle of the front row"); assert.equal((html.match(/a2-figs/g) || []).length, 2, "two rows");
});
test("'Ditt 2026': my real friends stand beside me, two on each page; no friends = I stand alone; who has no character has the letter", () => {
  const all = (l, bare = []) => ({ n: Object.fromEntries(l.map((n) => [n, 1])), byName: Object.fromEntries(l.filter((n) => !bare.includes(n)).map((n) => [n, { name: n, a: { who: n } }])) });   // = the answer of AVATAR.forFriends()
  const f = (o, at) => [...(({ A }) => { A.art.know(all(o.friends, o.bare)); return A.art.friends(at); })(report(o)).matchAll(/\[(.*?)\]/g)].map((x) => x[1]);
  const four = { friends: ["Oskar", "Ida", "Lisa", "Maja"], bare: ["Maja"] }; assert.deepEqual([f(four, 0), f(four, 2)], [["Oskar", "Ida"], ["Lisa", "blank M"]]); assert.deepEqual(f({ friends: ["Oskar"] }, 2), ["Oskar"]); assert.deepEqual(f({ friends: [] }, 0), []);
  const w = report().year.pages({ kind: "year", from: "2026-01-01", nights: 9, skal_given: 3, skal_got: 1, fav_bar_id: "p", fav_bar_name: "Pitchers", fav_bar_nights: 4, bars: 2 }); assert.deepEqual(Array.from(w.cards, (c) => c.friends | 0).filter(Boolean), [1, 3]);
});
test("the share sheet says where the picture goes; a chat that does not answer never gives the picture with my friends to an other app", () => {
  const s = rd("js/after2.js"), send = functionSource(s, "sendShare"); assert.match(s, /data-a2="to" data-k=/); assert.match(functionSource(s, "closeShare"), /opt\.to = ""/); assert.equal((send.match(/deliver\(/g) || []).length, 2, "only the two buttons of 'Andra appar'");
});
