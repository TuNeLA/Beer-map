// lane r-data (R-49): the hand list of Swedish beers (docs/data/beer/se.json) and its source file.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { readList, build } from "../../scripts/beer/build-se.mjs";
import { serverRows } from "../../scripts/beer-catalog-load.mjs";

const read = (p) => fs.readFileSync(new URL("../../" + p, import.meta.url), "utf8");
const list = readList(read("scripts/beer/se-beers.txt"));
const se = JSON.parse(read("docs/data/beer/se.json"));
const styles = new Set(JSON.parse(read("docs/data/beer/styles.json")).styles.map((s) => s.id));

test("se.json is what the hand list builds: 150+ beers, one id and one name each, a source for every row", () => {
  assert.deepEqual(se, build(list));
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
