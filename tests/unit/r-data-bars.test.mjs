// lane r-data (R-46, R-47): hand-read opening hours and the bars that were missing in Dalarna.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { applyHand, readHand } from "../../scripts/hours-hand.mjs";

const json = (p) => JSON.parse(fs.readFileSync(new URL("../../" + p, import.meta.url), "utf8"));
const hours = json("docs/hours.json"), hand = readHand();
const bars = json("docs/bars.json"), extra = json("docs/bars-extra.json");

test("every hand row: a source, 7 valid days or null, a known bar", () => {
  const ids = new Set([...bars, ...extra].map((b) => b.id));
  for (const h of hand) {
    assert.match(h.src, /^https:\/\//, h.name);
    assert.ok(ids.has(h.id), "unknown bar " + h.id);
    if (h.w === null) continue;
    assert.equal(h.w.length, 7, h.name);
    for (const d of h.w) assert.match(d, /^(\d+-\d+)?$/, h.name);
    for (const d of h.w.filter(Boolean)) { const [a, b] = d.split("-").map(Number); assert.ok(a < b && b <= 1800, h.name + " " + d); }
  }
});
test("Pitchers Ludvika has its hours and the day they were read", () => {
  assert.deepEqual(hours.bars.n3472634175, ["660-1320", "660-1320", "660-1320", "660-1320", "660-1560", "900-1560", ""]);
  assert.equal(hours.chk.n3472634175, "2026-12-26");
  assert.ok(hours.bars["x-blackstone-ludvika"] && hours.bars["x-lobbybaren-ludvika"]);
});
test("Pitchers Falun: no old wrong times", () => { assert.equal(hours.bars.n3717482232, undefined); });
test("seasons: a row is left out before 'from' and after 'until', OSM stays", () => {
  const osm = { bars: { a: ["1-2"], b: ["1-2"] } };
  const rows = [{ id: "a", w: ["3-4"], from: "2027-01-11" }, { id: "b", w: ["3-4"], until: "2027-04-17" }];
  assert.deepEqual(applyHand(osm, rows, "2026-12-26").bars, { a: ["1-2"], b: ["3-4"] });
  assert.deepEqual(applyHand(osm, rows, "2027-05-01").bars, { a: ["3-4"], b: ["1-2"] });
});
test("the weekly hours job keeps the hand rows", () => {
  assert.match(fs.readFileSync(new URL("../../scripts/fetch-hours.mjs", import.meta.url), "utf8"), /applyHand\(\{ v: 1/);
});
test("Dalarna: the missing bars are in the list, the chain name is right", () => {
  const names = extra.map((b) => b.name);
  for (const n of ["The Kings Arms", "McGregors Sportbar", "O'Learys", "O'Learys Mora", "Charlies Bar", "Banken Bar & Brasserie", "SkiStar Lodge Bar",
    "Gustav Grill & Bar", "Lodgebaren (Experium)", "Wärsan (Tandådalens Wärdshus)"]) assert.ok(names.includes(n), n);
  assert.equal(bars.filter((b) => /Bishop Arms/.test(b.name || "")).length, 0);
  assert.equal(new Set(extra.map((b) => b.id)).size, extra.length);
});
