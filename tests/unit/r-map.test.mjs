// lane r-map (I-167): area colours (R-22), map colours (R-23), counts and icons on the map (R-30, R-31), the door home (R-32).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../../" + p, import.meta.url), "utf8");
const lum = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const AREAS = ["group", "event", "bar", "safe", "beer", "me", "game"];

test("R-22: every area has its tokens, readable text on both stops and a visible card edge", () => {
  const css = read("docs/ds.css");
  const tok = Object.fromEntries([...css.matchAll(/--area-([a-z0-9-]+):(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
  const card = /--ds-card:(#[0-9a-f]{6})/.exec(css)[1];
  for (const a of AREAS) {
    for (const stop of ["-bg", "-bg2"]) assert.ok(contrast(tok[a + "-fg"], tok[a + stop]) >= 4.5, a + stop);
    assert.ok(contrast(tok[a + "-line"], card) >= 3, a + "-line");
    assert.match(css, new RegExp("\\.area-" + a + "\\{"));
  }
  assert.equal(new Set(AREAS.map((a) => tok[a + "-bg"])).size, AREAS.length, "seven different colours");
  assert.ok(contrast("#ffffff", tok["event-hero"]) >= 4.5 && contrast("#ffffff", tok["event-hero2"]) >= 4.5);
});
