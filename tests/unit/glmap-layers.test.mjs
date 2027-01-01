// The far view belongs to the numbers of the towns (js/zones.js). GL can keep an old tile after a fast zoom out: then an icon of the street view
// takes the place of a number (seen two times: a lantern, and on 1 January 2027 food icons under my marker hid "Stockholm 15 ute").
// So every symbol layer of js/glmap.js that takes part in the collisions has a lowest zoom of its own.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DOCS } from "./load.mjs";

const src = fs.readFileSync(DOCS + "/js/glmap.js", "utf8"), places = fs.readFileSync(DOCS + "/js/places.js", "utf8");
const num = (s, n) => { const m = s.match(new RegExp("\\b" + n + " = ([\\d.]+)")); assert.ok(m, n); return +m[1]; };
test("no icon of the street view can hide a number of the far view: each symbol layer of the bars and the food has a minzoom", () => {
  const all = [...src.matchAll(/addLayer\(\{ id: (\w+), type: "symbol", source: (SRC_B|SRC_CL)(.{0,60})/g)]; assert.ok(all.length >= 9, "found " + all.length);
  for (const m of all) assert.match(m[3], /^, minzoom: /, m[1] + " has no minzoom");
});
test("the food icons start where js/places.js starts to draw them (GL zoom = Leaflet zoom - 1)", () => {
  assert.equal(num(src, "PLACE_MINZ"), num(places, "NM_Z") - 1); assert.ok(num(src, "PLACE_MINZ") > num(src, "ZONE_Z") - 1, "over the zoom of the numbers");
});
