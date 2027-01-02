// The map's ground colours (js/basemap.js LIST, js/seasonmap.js PAL). Lane ground, 1 Jan 2027, research T9-maps.
// Rule: amber is our colour for life and needs a dark ground. Streets stay in order, water is the darkest, no area shouts.
// Red on the colours of 31 Dec 2026: amber on land 2.6:1 (Skymning), 3.6 (Natt), 2.0 with snow; footpaths 4.5-6.2 against main roads 3.0.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { DOCS } from "./load.mjs";

const cut = (f, a, b) => { const s = fs.readFileSync(DOCS + "/js/" + f, "utf8"), i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i > 0 && j > i, f + ": " + a); return s.slice(i, j); };
const LIST = vm.runInNewContext(cut("basemap.js", "var STD =", "var BY = {}") + ";LIST").filter((s) => s.mb);
const PAL = vm.runInNewContext(cut("seasonmap.js", "var PAL =", "function palette(") + ";PAL");
const HOUSE = vm.runInNewContext(cut("map3d.js", "var HOUSE =", "var DARKISH") + ";HOUSE");
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const con = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// What the Standard style draws at dusk and night (its own rule, read from the style on 1 Jan 2027): [hue, colour, light] is taken away from our setting.
const CUT = { colorIndustrial: [0, 5, 12], colorCommercial: [24, 78, 20], colorEducation: [0, 40, 23], colorMedical: [0, 20, 20] };
const hsl = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16) / 255), x = Math.max(r, g, b), n = Math.min(r, g, b), d = x - n, l = (x + n) / 2; return [d ? 60 * (x === r ? ((g - b) / d + 6) % 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4) : 0, d ? 100 * d / (1 - Math.abs(2 * l - 1)) : 0, 100 * l]; };
const hex = ([h, s, l]) => { s /= 100; l /= 100; const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); }; return "#" + f(0) + f(8) + f(4); };
const drawn = (k, c) => { const q = hsl(c), d = CUT[k]; return hex([Math.max(0, q[0] - d[0]), Math.max(0, q[1] - d[1]), Math.max(0, q[2] - d[2])]); };
const AMBER = "#f5a623", GREEN = "#3ddc84";

const looks = [];
for (const s of LIST) { looks.push([s.id, s.look, s.cfg]); for (const k of Object.keys(PAL)) looks.push([s.id + " " + k, s.look, Object.assign({}, s.cfg, PAL[k][s.id])]); }

test("two styles, each with snow, autumn and spring colours", () => { assert.equal(LIST.length, 2); assert.equal(looks.length, 8); });
for (const [name, look, c] of looks) test(name + ": dark ground for the amber, streets in order, quiet areas", () => {
  assert.ok(con(AMBER, c.colorLand) >= 4.4, "amber on land " + con(AMBER, c.colorLand).toFixed(2));
  assert.ok(con(GREEN, c.colorLand) >= 5, "friend green on land " + con(GREEN, c.colorLand).toFixed(2));
  assert.ok(con(AMBER, c.colorWater) >= 7, "amber on water"); assert.ok(lum(c.colorWater) < lum(c.colorLand), "water is darker than land");
  assert.ok(con(c.colorRoadLabels, c.colorRoads) >= 3, "street name on its street " + con(c.colorRoadLabels, c.colorRoads).toFixed(2));
  assert.ok(con(c.colorPlaceLabels, c.colorLand) >= 7, "town name on land");
  const main = con(look.amber[0], c.colorLand), street = con(c.colorRoads, c.colorLand), path = con(look.path, c.colorLand);
  assert.ok(main > street && street >= path && path > 1.12, `main road ${main.toFixed(2)} > street ${street.toFixed(2)} >= footpath ${path.toFixed(2)}`);
  for (const k of Object.keys(CUT)) { const see = drawn(k, c[k]); assert.ok(con(see, c.colorLand) <= 1.16, k + " is drawn as " + see + ": " + con(see, c.colorLand).toFixed(2) + " against the land"); }
  const g = hsl(c.colorGreenspace), yard = hex([g[0], Math.max(0, g[1] - 8), Math.max(0, g[2] - 3)]);   // js/basemap.js YARD
  assert.ok(con(yard, c.colorGreenspace) <= 1.25, "the churchyard is nearly a park: " + yard + " " + con(yard, c.colorGreenspace).toFixed(2));
  assert.ok(lum(yard) >= lum(c.colorLand) || con(yard, c.colorLand) <= 1.15, "the churchyard is no black patch: " + yard + " " + con(yard, c.colorLand).toFixed(2));
  assert.ok(con(look.sand, c.colorLand) <= 1.6 && con(AMBER, look.sand) >= 3, "the beach is a hint, amber stays the brightest: " + con(look.sand, c.colorLand).toFixed(2) + " " + con(AMBER, look.sand).toFixed(2));
});
test("our houses have the same colour as the map's own houses, a little lighter than the land", () => {
  for (const s of LIST) { assert.equal(HOUSE[s.id], s.cfg.colorBuildings); const x = con(HOUSE[s.id], s.cfg.colorLand); assert.ok(x > 1.3 && x < 2, s.id + " " + x.toFixed(2)); }
});
test("the style's own rule for a churchyard and a beach is replaced, all others stay", () => {
  const box = vm.runInNewContext(cut("basemap.js", "var YARD =", "function look(") + ";({ YARD, groundExpr })"), plain = (x) => JSON.parse(JSON.stringify(x));
  const m = (sand) => ["match", ["get", "class"], "wood", "#111111", "cemetery", ["hsla", 1, 2, 3, 1], ["parking", "sand"], "#222222", "sand", sand, "#333333"];
  const src = ["let", "h_colorGreenspace", 1, ["interpolate", ["linear"], ["measure-light", "brightness"], 0.1, m("hsl(52, 65%, 75%)"), 0.3, m("hsl(52, 65%, 86%)")]], was = plain(src), o = plain(box.groundExpr(src, "#4b4b50"));
  for (const i of [4, 6]) { const q = o[3][i]; assert.deepEqual(q[5], plain(box.YARD)); assert.equal(q[9], "#4b4b50"); assert.equal(q[3], "#111111"); assert.deepEqual(q[6], ["parking", "sand"]); assert.equal(q[7], "#222222"); assert.equal(q[10], "#333333"); }
  assert.deepEqual(plain(src), was, "the saved rule of the style stays as it was"); assert.equal(plain(box.groundExpr(src, null))[3][4][9], "hsl(52, 65%, 75%)", "no sand colour given = the style's own");
});

// ---------- daylight (reader ground-a, 2 Jan 2027: "also darker on a sunny terrace, where she needs more light") ----------
const day = (o = {}) => {   // the real code of basemap.js with a clock, a place and the real sun of js/alive.js
  const src = cut("basemap.js", "var STD =", "/* ---------- Mapbox token"), sunSrc = cut("alive.js", "function sunAlt(", "function isNight("), now = { ms: o.ms };
  const c = vm.createContext({ window: { PNSeason: { clock: () => now.ms }, ALIVE: {} } }); vm.runInContext(sunSrc + "; window.ALIVE._sunAlt = sunAlt;" + src, c); c.map = { getCenter: () => o.at || { lat: 60.15, lng: 15.19 } }; c.cur = o.style || "mb-dusk";
  c.to = (iso) => { now.ms = Date.parse(iso); c.sun = vm.runInContext("sunNow()", c); return c.sun; }; c.look = (k, v) => vm.runInContext(`tone(${JSON.stringify(k)}, ${JSON.stringify(v)})`, c); return c;
};
test("the ground is light from sunrise to sunset and dark after it: a July noon, a January afternoon, two late evenings", () => {
  const d = day(), L = "#443f66"; for (const t of ["2027-07-10T12:00+02:00", "2027-01-10T12:00+01:00", "2027-04-10T15:00+02:00"]) { assert.ok(d.to(t) > 0.9, t + " " + d.sun); assert.ok(lum(d.look("colorLand", L)) > lum(L) * 2, "about two times as light"); }
  for (const t of ["2027-07-10T23:30+02:00", "2027-01-10T17:00+01:00", "2027-01-10T22:00+01:00"]) { assert.equal(d.to(t), 0, t); assert.equal(d.look("colorLand", L), L, "the evening colours are untouched"); }
  const half = d.to("2027-01-10T14:50+01:00"); assert.ok(half > 0 && half < 1, "half an hour before sunset it is between: " + half);
});
test("it moves softly: never more than a small step in five minutes, also at sunset", () => {
  const d = day(); let old = null, steps = 0; for (let m = 0; m < 24 * 60; m += 5) { const t = new Date(Date.parse("2027-04-20T00:00+02:00") + m * 60000).toISOString(); d.to(t); const c = d.look("colorLand", "#443f66"); if (old) { const x = [1, 3, 5].map((i) => Math.abs(parseInt(c.substr(i, 2), 16) - parseInt(old.substr(i, 2), 16))); assert.ok(Math.max(...x) <= 8, t + " " + old + " -> " + c); if (c !== old) steps++; } old = c; } assert.ok(steps >= 20, steps + " steps");
});
test("by day: the same order of the streets, a calm lake, areas quiet, names readable; snow, autumn and spring get their day too", () => {
  const d = day(); d.to("2027-07-10T12:00+02:00"); const S = LIST.find((s) => s.id === "mb-dusk"), T = (k, v) => d.look(k, v), sets = [["day", S.cfg], ...Object.keys(PAL).map((k) => ["day " + k, Object.assign({}, S.cfg, PAL[k]["mb-dusk"])])];
  for (const [name, c] of sets) {
    const land = T("colorLand", c.colorLand), street = con(T("colorRoads", c.colorRoads), land), path = con(T("path", S.look.path), land), main = con(T("amber0", S.look.amber[0]), land); assert.ok(main > street && street >= path * 0.97 && path > 1.12, `${name}: ${main.toFixed(2)} > ${street.toFixed(2)} >= ${path.toFixed(2)}`);
    assert.ok(con(AMBER, land) >= 2.3 && con(c.colorPlaceLabels, land) >= 4, name + ": amber " + con(AMBER, land).toFixed(2)); assert.ok(lum(T("colorWater", c.colorWater)) < lum(land), name + ": the lake is darker than the land");
    for (const k of Object.keys(CUT)) { const see = drawn(k, T(k, c[k])); assert.ok(con(see, land) <= 1.22, name + " " + k + " " + see + " " + con(see, land).toFixed(2)); }
    const h = con(T("colorBuildings", c.colorBuildings), land); assert.ok(h > 1.2 && h < 2.1, name + ": houses a little lighter than the land " + h.toFixed(2));
  }
  assert.ok(lum(T("colorLand", PAL.snow["mb-dusk"].colorLand)) > lum(T("colorLand", S.cfg.colorLand)), "snow is lighter than bare ground, also by day");
});
test("Natt stays dark at noon, and no sun known = the evening ground", () => {
  const n = day({ style: "mb-night" }); n.to("2027-07-10T12:00+02:00"); assert.equal(n.look("colorLand", "#2e3750"), "#2e3750");
  const x = day(); x.window.ALIVE = {}; assert.equal(vm.runInContext("sunNow()", x), 0); assert.equal(x.look("colorLand", "#443f66"), "#443f66");
});
test("a module that asks for an evening colour by day gets it in daylight, and reads back what it asked for", () => {
  const src = fs.readFileSync(DOCS + "/js/basemap.js", "utf8"), i = src.indexOf("function daylight("), j = src.indexOf("function shine(", i), d = day(); d.to("2027-07-10T12:00+02:00"); assert.ok(i > 0 && j > i);
  vm.runInContext(src.slice(i, j), d); const got = {}, m = { setConfigProperty(id, k, v) { got[k] = v; }, getConfigProperty: (id, k) => got[k] }; d.m = m; vm.runInContext("lit(LIST[0]); daylight(m)", d);
  m.setConfigProperty("basemap", "colorLand", "#484568"); assert.equal(got.colorLand, d.look("colorLand", "#484568")); assert.notEqual(got.colorLand, "#484568"); assert.equal(m.getConfigProperty("basemap", "colorLand"), "#484568", "js/seasonmap.js keeps this to go back later");
  m.setConfigProperty("basemap", "show3dLandmarks", false); assert.equal(got.show3dLandmarks, false); assert.equal(m.getConfigProperty("basemap", "show3dLandmarks"), false);
});
test("the light follows the sun where the person is, not the place she looks at", () => {
  const d = day(); d.to("2027-01-10T22:00+01:00"); assert.equal(d.sun, 0); d.map = { getCenter: () => ({ lat: 40.7, lng: -74 }) }; assert.equal(d.to("2027-01-10T20:00+01:00"), 0, "New York has sun now, but she sits in a dark pub in Ludvika");
  d.map = { getCenter: () => ({ lat: 59.3, lng: 18.1 }) }; assert.ok(d.to("2027-01-10T12:00+01:00") > 0.9); assert.ok(Math.abs(vm.runInContext("home.lng", d) - 18.1) < 1e-9, "a trip to Stockholm is a small step: the light follows");
});
