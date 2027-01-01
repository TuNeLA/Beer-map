// T16 (1 Jan 2027): no browser test sees the real weather, the real northern lights or the real map tiles.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { crc32, inflateSync } from "node:zlib";

const require = createRequire(import.meta.url), ROOT = new URL("../../", import.meta.url).pathname;
const O = require(ROOT + "tests/e2e/outside.js");
const cut = (f, re) => (re.exec(readFileSync(ROOT + f, "utf8")) || assert.fail("not found in " + f + ": " + re))[0];

test("the fixed weather, read by the app's own code = dry, dark, cloudy, no snow, no rain, no fog", () => {
  const parse = new Function(cut("docs/js/ute.js", /function parse\(j\) \{[\s\S]*?\n  \}/) + "; return parse;")();
  const wxOf = new Function(cut("docs/js/seasonclock.js", /var SNOW = [\s\S]*?function wxOf\(d\) \{[\s\S]*?\n  \}/) + "; return wxOf;")();
  const d = parse(JSON.parse(O.answer("https://api.open-meteo.com/v1/forecast?latitude=60.1&longitude=15.2").body));
  assert.deepEqual(d, { t: 6, code: 3, pr: 0, day: false, cloud: 100, p2: 0, sd: 0 });
  assert.deepEqual(wxOf(d), { snow: 0, rain: 0, fog: false, clear: false, fallen: false, code: 3 });
  assert.equal(wxOf(parse({ current: { ...O.WEATHER.current, weather_code: 73, snow_depth: 0.12 } })).snow, 2, "a snow day is another look: the reason for this file");
});
test("every outside data host of the app has an answer, or is on the list of hosts that may go on", () => {
  const GO_ON = /jsdelivr|cdnjs|mapbox|supabase|openfoodfacts|google|tunela\.github\.io/;   // libraries, real Mapbox (map tests), mocked by the helpers
  const src = ["docs/js/ute.js", "docs/js/seasonclock.js", "docs/js/basemap.js", "docs/js/bars.js", "docs/js/after.js"].map((f) => readFileSync(ROOT + f, "utf8")).join("\n");
  const urls = [...src.matchAll(/"(https:\/\/[^"\s]+)"/g)].map((m) => m[1].replace("{s}", "a")).filter((u) => /\/v1\/|\.json|interpreter|\/tile|MapServer|arcgis|cartocdn/i.test(u));
  assert.ok(urls.length >= 5, "found " + urls.length);
  assert.deepEqual(urls.filter((u) => !O.HOSTS.test(u + "/") && !GO_ON.test(u)), []);
});
test("tiles are a picture, overpass is an empty list, other hosts are not touched", () => {
  const t = O.answer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/15/9000/17000");
  assert.equal(t.contentType, "image/png"); assert.equal(t.body.subarray(1, 4).toString(), "PNG");
  const idat = t.body.indexOf("IDAT"), n = t.body.readUInt32BE(idat - 4);   // a whole PNG: the check sum and the pixel are right
  assert.equal(crc32(t.body.subarray(idat, idat + 4 + n)), t.body.readUInt32BE(idat + 4 + n)); assert.equal(inflateSync(t.body.subarray(idat + 4, idat + 4 + n)).length, 4);
  assert.deepEqual(JSON.parse(O.answer("https://overpass-api.de/api/interpreter").body), { elements: [] });
  for (const u of ["http://127.0.0.1:8871/bars.json", "https://api.mapbox.com/styles/v1/x", "https://cdn.jsdelivr.net/npm/mapbox-gl@3.32.0/dist/mapbox-gl.js", "https://x.supabase.co/rest/v1/rpc/a"]) assert.equal(O.answer(u), null, u);
});
test("fixed-clock.js puts the guard on each new context, one time; PN_OUTSIDE=real takes it away", () => {
  const run = (env) => JSON.parse(spawnSync("node", ["-e", `
    const M = require("module"), load = M._load, calls = [];
    class Browser { async _innerNewContext() { return { addInitScript: async () => calls.push("init"), route: async (re) => calls.push("route " + re.test("https://api.open-meteo.com/v1/forecast")), on() {} }; } async newContext() { return this._innerNewContext(); } }
    class BT { async launch() { return new Browser(); } async launchPersistentContext() { return { addInitScript: async () => calls.push("init"), route: async () => calls.push("route p"), on() {}, pages: () => [] }; } }
    M._load = function (r) { return r === "playwright" ? { chromium: new BT(), webkit: new BT() } : load.apply(this, arguments); };
    require(${JSON.stringify(ROOT + "tests/e2e/fixed-clock.js")});
    const pw = require("playwright");
    (async () => { const b = await pw.chromium.launch(); await b.newContext(); await (await pw.webkit.launch()).newContext(); await pw.chromium.launchPersistentContext("x"); console.log("CALLS " + JSON.stringify(calls)); })();`],
  { encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "", PN_TEST_NOW: "", ...env } }).stdout.replace(/^[\s\S]*CALLS /, ""));
  assert.deepEqual(run({}), ["init", "route true", "init", "route true", "init", "route p"]);
  assert.deepEqual(run({ PN_OUTSIDE: "real" }), ["init", "init", "init"]);
});
