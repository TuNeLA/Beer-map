// lane bmui (I-160 BM-ui, ux-review BM-04/07/14): the ranked beer search of docs/js/beerlib.js on the REAL catalogue
// (docs/data/beer/core.json + styles.json, read from disk by a fake fetch). Old code: no find(), it reads beers.json (1 245
// rows), and the substring search finds no typo, no EAN alias and no country -> these tests fail.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const DOCS = new URL("../../docs/", import.meta.url);
function boot() {
  const ls = {};
  const win = {
    localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } },
    I18N: { lang: "sv" },
    fetch: (u) => {
      const f = new URL(String(u).replace(/^\.\//, ""), DOCS);
      if (!fs.existsSync(f)) return Promise.resolve({ ok: false, status: 404, json: () => Promise.reject(new Error("404")) });
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(fs.readFileSync(f, "utf8"))) });
    },
  };
  win.window = win;
  const doc = { createElement: () => ({}), getElementById: () => null };
  vm.runInNewContext(fs.readFileSync(new URL("js/beerlib.js", DOCS), "utf8"), { window: win, document: doc, fetch: win.fetch, Intl, Promise, setTimeout, clearTimeout });
  return { B: win.BEERLIB, win };
}
const { B, win: W0 } = boot();
const d = await B.load();
const first = (q) => (B.find(q).rows[0] || {}).name || "";

test("the library reads core.json (5 100 beers, countries), not the old 1 245 rows", () => {
  assert.ok(d.beers.length >= 5000, "beers " + d.beers.length);
  assert.ok(d.beers.filter((b) => b.country === "SE").length > 20);
  assert.ok(d.byId["5740700980176"], "an old beers.json id (1664 Blanc) is still there");
});

test("typos find the beer and say so (Menade du)", () => {
  const r = B.find("hieneken");
  assert.match(r.rows[0].name, /^Heineken/);
  assert.equal(r.strong, 0, "a typo is not a strong hit");
  assert.ok(r.sug.length >= 1 && r.sug.length <= 3);
  assert.match(first("heinken"), /^Heineken/);
  assert.match(first("staropramen"), /^Staropramen/);
});

test("exact name first, the shorter name before its variants, Swedish letters fold", () => {
  assert.equal(first("Heineken"), "Heineken");
  const a = B.find("pripps bla").rows[0], b = B.find("pripps blå").rows[0];
  assert.ok(a && b && a.id === b.id && /pripps bl/i.test(a.name), a && a.name);
});

test("EAN: exact id, UPC-A with a leading 0, and another EAN of the same beer (alias)", () => {
  assert.match(B.find("7310401006697").rows[0].name, /Heineken/);
  const upc = d.beers.find((x) => /^0[0-9]{12}$/.test(x.id));
  assert.ok(upc, "a beer with a UPC-A code");
  assert.equal(B.find(upc.id.slice(1)).rows[0].id, upc.id);
  const al = Object.entries(JSON.parse(fs.readFileSync(new URL("data/beer/core.json", DOCS), "utf8")).alias).find(([a, to]) => d.byId[to] && a.length >= 8);
  assert.equal(B.find(al[0]).rows[0].id, al[1]);
  assert.equal(B.find("7310401006697 ").ean, "7310401006697");
});

test("brewery, style and country words find beers", () => {
  const m = B.find("mikkeller").rows;
  assert.ok(m.length >= 3 && m.slice(0, 3).every((b) => /mikkeller/i.test(b.brewery + " " + b.name)));
  const sv = B.find("sverige").rows;
  assert.ok(sv.length >= 20 && sv.slice(0, 20).every((b) => b.country === "SE"), "country word -> its beers");
  const ipa = B.find("ipa").rows;
  assert.ok(ipa.length > 50);
});

test("same name + brewery = one row; nothing ranks by strength or rating", () => {
  for (const q of ["guinness", "norrlands guld", "carlsberg"]) {
    const keys = B.find(q).rows.map((b) => b._nm + "|" + b._br);
    assert.equal(new Set(keys).size, keys.length, q);
  }
  const src = fs.readFileSync(new URL("js/beerlib.js", DOCS), "utf8");
  const fn = src.slice(src.indexOf("function tie("), src.indexOf("function fold("));
  assert.ok(!/abv|stars|avg|rating/.test(fn), "the tie-break uses no strength / rating");
});

test("countries and breweries for the browse pages", () => {
  const cs = B.countryList();
  assert.ok(cs.length >= 20 && cs.every((c) => /^[A-Z]{2}$/.test(c.cc) && c.n > 0));
  assert.equal(B.ccName("SE"), "Sverige");
  assert.match(B.flag("SE"), /class="bl-cf" data-cc="SE"/);
  assert.equal(B.flag("<x>"), "");
  const br = B.breweryList();
  assert.ok(br.length > 100 && br.every((x) => x.n >= 2));
  const num = (x) => /^[0-9]/.test(x.k);   // lane groupslib: A-Ö first, then the names that start with a number (the list began with "11 Paralleli", "1664", "1897")
  assert.ok(br.every((x, i) => i === 0 || (num(br[i - 1]) === num(x) ? br[i - 1].k <= x.k : num(x))), "A-Ö");
});

test("the typo distance: swaps count 1, a word start counts", () => {
  assert.equal(B._lev("hieneken", "heineken", 2), 1);
  assert.equal(B._lev("abc", "abc", 1), 0);
  assert.ok(B._lev("lager", "stout", 2) > 2);
});

test("few hits: findMore asks beer_search once and its rows open like library rows (EAN, user beers)", async () => {
  const calls = [];
  W0.PN = { rpc: (fn, p) => { calls.push([fn, p]); return Promise.resolve({ data: [{ id: "u_test1", n: "Min Testöl Zz", b: "Hemma", s: "ipa", c: "SE", p: 0, src: "user" }], error: null }); } };
  const n = await B.findMore("testöl zz");
  assert.equal(n, 1);
  assert.equal(JSON.stringify(calls[0]), JSON.stringify(["beer_search", { q: "testöl zz", country: null, lim: 20 }]));
  assert.equal(await B.findMore("testöl zz"), 0, "the same words are not asked twice");
  const r = B.find("testol zz").rows[0];
  assert.equal(r && r.id, "u_test1");
  assert.equal(B.kindOf(r), "ipa", "a user beer keeps its kind");
  W0.PN = { rpc: () => Promise.resolve({ data: null, error: { code: "PGRST202", message: "Could not find the function" } }) };
  assert.equal(await B.findMore("zzzz qqqq"), 0, "an old server: quiet");
  delete W0.PN;
});
