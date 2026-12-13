// lane sweepF (review13 T-65 / UX-18, 13 Dec): two ALCOHOL-FREE rows of one beer were two list rows ("A ship full of IPA" af +
// "A Ship Full of IPA Alcohol Free" af; Heineken 0.0 x 5; Carlsberg Alkoholfri ...). scripts/beer/checks.mjs afKey() leaves the
// alcohol-free words out between two af rows; build-data.mjs keeps every brewery of a group (a later row still matches).
// Old code: afKey does not exist (import fails) and the shipped data has the two A Ship Full of IPA af rows.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { afKey, afSays, sameBeer, coreKey } from "../../scripts/beer/checks.mjs";

const beers = JSON.parse(fs.readFileSync(new URL("../../docs/data/beer/beers.json", import.meta.url), "utf8"));
const rows = beers.rows.map((r) => Object.fromEntries(beers.cols.map((c, i) => [c, r[i]])));

test("afKey: the alcohol-free words and a 0 / 0,0 go; other words and numbers stay", () => {
  assert.equal(afKey("A Ship Full of IPA Alcohol Free"), afKey("A ship full of IPA"));
  assert.equal(afKey("Heineken 0.0"), "heineken");
  assert.equal(afKey("Leffe blonde sans alcool"), afKey("Leffe Blonde 0,0%"));
  assert.notEqual(afKey("Nanny State 0,5"), afKey("Nanny State"), "0,5 is a strength word that stays (5)");
  assert.equal(afSays("Uten IPA 6stk x 0,33"), false, "a lone 0 does not say alcohol-free");
  assert.equal(afSays("Erdinger Alkoholfrei"), true);
});

test("sameBeer: two af rows match without the af words; an af row and a normal row never", () => {
  assert.equal(sameBeer({ name: "A ship full of IPA", brewery: "Brutal Brewing", af: 1 }, { name: "A Ship Full of IPA Alcohol Free", brewery: "Brutal Brewing", af: 1 }), true);
  assert.equal(sameBeer({ name: "Heineken", brewery: "Heineken", af: 0 }, { name: "Heineken 0.0", brewery: "Heineken", af: 1 }), false);
  assert.equal(sameBeer({ name: "Ship Full Of IPA", brewery: "Brutal Brewing", af: 0 }, { name: "A ship full of IPA", brewery: "Brutal Brewing", af: 1 }), false);
});

test("the shipped data: one alcohol-free A Ship Full of IPA, one alcohol-free Heineken, the name says alcohol-free", () => {
  const ship = rows.filter((r) => r.af && /ship full of ipa/i.test(r.name));
  assert.equal(ship.length, 1, ship.map((r) => r.name).join(", "));
  const hk = rows.filter((r) => r.af && afKey(r.name) === "heineken");
  assert.equal(hk.length, 1, hk.map((r) => r.name).join(", "));
  const erd = rows.filter((r) => r.af && coreKey(r.name).startsWith("erdinger") && afKey(r.name) === "erdinger");
  assert.ok(erd.every((r) => afSays(r.name)), erd.map((r) => r.name).join(", "));
});
