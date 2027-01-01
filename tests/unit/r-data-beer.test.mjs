// lane r-data (R-49): the hand list of Swedish beers (docs/data/beer/se.json) and its source file.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { readList, build } from "../../scripts/beer/build-se.mjs";
import { audit, sameBeer } from "../../scripts/beer/checks.mjs";
import { serverRows } from "../../scripts/beer-catalog-load.mjs";

const read = (p) => fs.readFileSync(new URL("../../" + p, import.meta.url), "utf8");
const list = readList(read("scripts/beer/se-beers.txt"));
const se = JSON.parse(read("docs/data/beer/se.json"));
const core = JSON.parse(read("docs/data/beer/core.json"));
const styleFile = JSON.parse(read("docs/data/beer/styles.json"));
const objs = (j) => j.rows.map((r) => Object.fromEntries(j.cols.map((c, i) => [c, r[i]])));
const styles = new Set(JSON.parse(read("docs/data/beer/styles.json")).styles.map((s) => s.id));

test("se.json is what the hand list builds: 150+ beers, one id and one name each, a source for every row", () => {
  assert.deepEqual(se, build(list, core));
  assert.ok(list.length >= 150, "beers " + list.length);
  assert.equal(new Set(list.map((b) => b.id)).size, list.length);
  assert.equal(new Set(list.map((b) => b.name.toLowerCase())).size, list.length);
  for (const b of list) assert.match(b.url, /^https:\/\//, b.name);
});
test("no strange alcohol value and only known styles", () => {
  for (const b of list) {
    assert.ok(b.style === "" || styles.has(b.style), b.name + " style " + b.style);
    if (b.abv == null) continue;
    assert.ok(b.abv >= 0 && b.abv <= 12, b.name);
    if (b.style === "folkol") assert.ok(b.abv <= 3.5, b.name);
    if (b.style === "lattol") assert.ok(b.abv <= 2.25, b.name);
    if (b.style === "alkoholfri") assert.ok(b.abv <= 0.5, b.name);
  }
});
test("Åbro Original and Falcon Bayerskt are in the list and in the server load rows", () => {
  const rows = serverRows();
  for (const n of ["Åbro Original", "Falcon Bayerskt"]) {
    assert.ok(list.find((b) => b.name === n && b.abv === 5.2), n);
    const r = rows.find((x) => x.n === n && x.src === "brewery");
    assert.ok(r && /^[0-9A-Za-z_-]{1,40}$/.test(r.id) && r.g === 0, n);
  }
});

// lane r-fix: the merge put "A Ship Full of IPA" (alcohol-free) in the list twice and "OMAKA A.K.A.I.P.A" in capitals (red: beer2, sweepf)
test("one beer = one row: a hand beer that core.json has too takes its bar code (id + photo); no name in capitals only", () => {
  const hand = objs(se), ids = new Set(hand.map((b) => b.id)), dup = [];
  for (const a of hand) for (const b of objs(core))   // two different stated strengths = two beers (Carlsberg Export 5,0 here, 4,8 abroad)
    if (!ids.has(b.id) && sameBeer(a, b) && !(a.abv != null && b.abv != null && a.abv !== b.abv)) dup.push(a.id + " = " + b.id + " " + b.name);
  assert.deepEqual(dup, []);
  assert.deepEqual(hand.filter((b) => b.name.length > 6 && b.name === b.name.toUpperCase() && /[A-ZÅÄÖ]{4}/.test(b.name)).map((b) => b.name), []);
  assert.deepEqual(audit(se, styleFile, null), []);
  const af = hand.find((b) => b.id === "7310401034799");
  assert.ok(af && af.af === 1 && af.photo === 1 && /Alkoholfri/.test(af.name));
});

async function library() {
  const DOCS = new URL("../../docs/", import.meta.url);
  const get = (u) => { const f = new URL(String(u).replace(/^\.\//, ""), DOCS); return Promise.resolve(fs.existsSync(f) ? { ok: true, json: () => Promise.resolve(JSON.parse(fs.readFileSync(f, "utf8"))) } : { ok: false, status: 404 }); };
  const win = { localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }, I18N: { lang: "sv" }, fetch: get };
  win.window = win;
  vm.runInNewContext(read("docs/js/beerlib.js"), { window: win, document: { createElement: () => ({}), getElementById: () => null }, fetch: get, Intl, Promise, setTimeout, clearTimeout });
  await win.BEERLIB.load();
  return win.BEERLIB;
}
test("the app search finds the hand list and puts it first", async () => {
  const B = await library();
  for (const n of ["Åbro Original", "Falcon Bayerskt"]) assert.equal(B.find(n).rows[0].name, n);
  assert.equal(B.find("falcon").rows[0].hand, 1);
  assert.equal(B.find("mariestads").rows[0].hand, 1);
  assert.equal(B.find("norrlands").rows[0].hand, 1);
});
