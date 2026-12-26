// lane r-map (I-167): area colours (R-22), map colours (R-23), counts and icons on the map (R-30, R-31), the door home (R-32).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadScript } from "./load.mjs";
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

test("R-23: calm water and parks in both map styles", () => {
  const js = read("docs/js/basemap.js");
  assert.match(js, /id: "mb-dusk"[^\n]*colorWater: "#16315f", colorGreenspace: "#3f6156"/);
  const night = /id: "mb-night"[^\n]*colorWater: "(#[0-9a-f]{6})", colorGreenspace: "(#[0-9a-f]{6})"/.exec(js);
  // saturation of the colour (max - min of r, g, b): the old night water had 169, the old park 63
  const sat = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return Math.max(...v) - Math.min(...v); };
  assert.ok(sat(night[1]) < 100 && sat(night[2]) < 45, night.slice(1).join(" "));
});

test("R-30: the skål chip shows 5 s, comes back only for a new skål, and a busy bar gets its sparks back", () => {
  const A = loadScript("js/alive.js").ALIVE, plain = (x) => JSON.parse(JSON.stringify(x));
  const sk = (id, n) => ({ k: "skal", id, lat: 60, lng: 15, n }), T = 1e12;
  const go = (list, shown, rises, t) => plain(A._skalOnce(list, shown, rises, t)).map((s) => s.k + ":" + s.id);
  assert.deepEqual(go([sk("a", 4)], {}, {}, T), ["skal:a"], "first time");
  assert.deepEqual(go([sk("a", 4)], { a: T - 4000 }, {}, T), ["skal:a"], "still inside 5 s");
  assert.deepEqual(go([sk("a", 4)], { a: T - 5000 }, {}, T), [], "after 5 s it is gone");
  assert.deepEqual(go([sk("a", 7)], { a: T - 60000 }, {}, T), ["lively:a"], "7 people: the sparks");
  assert.deepEqual(go([sk("a", 4)], { a: T - 60000 }, { a: T - 10 }, T), ["skal:a"], "a new skål");
});

test("R-31: the mug is beers. Counts of people have the people sign, a group of bars has two pins", () => {
  const z = read("docs/js/zones.js"), g = read("docs/js/glmap.js"), m = read("docs/js/mapart.js");
  assert.ok(!/gl\(g, "pub"/.test(z), "no mug in the zone labels");
  assert.equal((z.match(/gl\(g, "people"/g) || []).length, 2, "label + chip");
  const cl = g.slice(g.indexOf("function clOps("), g.indexOf("function clStep("));
  assert.ok(/n: "bars"/.test(cl) && !/n: "pub"/.test(cl), "bar cluster");
  const G = loadScript("js/mapart.js").PNGLYPHS.G;
  assert.ok(G.bars && G.bars.some((l) => l.k === "b"), "the glyph exists, with its cut-outs");
  assert.ok(!/\u{1F37A} Ute ikv/u.test(read("docs/js/app-pins.js")), "a stranger's card has no mug");
  assert.ok(/glyph\(ops, "pub", tx/.test(m), "the friends' beer total keeps the mug");
});

test("R-32: Följ mig hem sends no home when none is saved; the server takes it", () => {
  const h = read("docs/js/hemfolj.js"), sql = read("supabase/migrations/0616_walk_without_home.sql");
  assert.match(h, /to = h \? sentHome\(h\) : \{ lat: null, lng: null \}/);
  assert.match(sql, /\(p_home_lat is null\) <> \(p_home_lng is null\)/);
  assert.ok(!/\b(delete|drop|truncate)\b/i.test(sql));
  const b = read("docs/js/bold-hem.js");
  assert.ok(!/menuRow/.test(b), "no second row in Min kväll");
});
