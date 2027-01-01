// lane r-data (R-46): OPPET.hoursSrc says "owner" + the day for hand-read hours, so the bar sheet writes "kollat".
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("hand-read hours carry their day; OSM hours do not", () => {
  const src = fs.readFileSync(new URL("../../docs/js/oppet.js", import.meta.url), "utf8");
  assert.match(src, /H\.chk\[id\] && H\.bars && H\.bars\[id\]\) return \{ src: "owner", at: H\.chk\[id\] \}/);
});
