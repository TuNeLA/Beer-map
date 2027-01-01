// Lane locate (1 Jan 2027, research T9-maps): the heat counts people, the county colours, and the two zooms where the numbers were gone.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { DOCS, functionSource, loadFunctions, loadScript } from "./load.mjs";

const read = (f) => fs.readFileSync(path.join(DOCS, f), "utf8");

/* ---------- 1. heat = people ---------- */
const U = { drinks: (b) => (b.beer_count | 0) + (b.other_count | 0) };
const heat = (beers, trail) => loadFunctions(["heatData"], { beerOnly: () => beers, pinSpot: (b) => [b.lat, b.lng], U, PN: { s: { heatPoints: trail || null } }, HEAT_TRAIL_W: 0.3, window: {}, Math }).heatData();
test("heat: a friend with 8 beers glows like one person, not like 8 (old: weight 8)", () => {
  const one = heat([{ lat: 60, lng: 15, beer_count: 1 }]), eight = heat([{ lat: 60, lng: 15, beer_count: 6, other_count: 2 }]);
  assert.equal(eight.length, one.length); assert.equal(eight[0][2], one[0][2]);
  assert.equal(eight[0][2], 1);
});
test("heat: three people glow three times one person; the night's trail stays quiet", () => {
  const sum = (l) => l.reduce((a, p) => a + p[2], 0);
  assert.equal(sum(heat([1, 2, 9].map((n) => ({ lat: 60, lng: 15, beer_count: n })))), 3);
  assert.ok(sum(heat([], [[60, 15, 1]])) < 1);
});

/* ---------- 2. the colour of a county / kommun ---------- */
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lab = (rgb) => { const [R, G, B] = rgb.map(lin), f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116); const X = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047), Y = f(0.2126 * R + 0.7152 * G + 0.0722 * B), Z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883); return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]; };
function dE(p, q) {   // CIEDE2000
  const [L1, a1, b1] = lab(p), [L2, a2, b2] = lab(q), r = Math.PI / 180, C = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2, G = 0.5 * (1 - Math.sqrt(C ** 7 / (C ** 7 + 25 ** 7)));
  const A1 = (1 + G) * a1, A2 = (1 + G) * a2, c1 = Math.hypot(A1, b1), c2 = Math.hypot(A2, b2), ang = (a, b) => (Math.atan2(b, a) / r + 360) % 360, h1 = ang(A1, b1), h2 = ang(A2, b2);
  let dh = h2 - h1; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
  const dL = L2 - L1, dC = c2 - c1, dH = 2 * Math.sqrt(c1 * c2) * Math.sin((dh / 2) * r), Lm = (L1 + L2) / 2, CM = (c1 + c2) / 2, hm = Math.abs(h1 - h2) > 180 ? (h1 + h2 + 360) / 2 : (h1 + h2) / 2;
  const T = 1 - 0.17 * Math.cos((hm - 30) * r) + 0.24 * Math.cos(2 * hm * r) + 0.32 * Math.cos((3 * hm + 6) * r) - 0.2 * Math.cos((4 * hm - 63) * r);
  const SL = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2), SC = 1 + 0.045 * CM, SH = 1 + 0.015 * CM * T, RT = -2 * Math.sqrt(CM ** 7 / (CM ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((hm - 275) / 25) ** 2)) * r);
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}
// the dark ground of lane ground (js/basemap.js, 1 Jan 2027), without and with snow
const GROUND = { dusk: ["#443f66", "#2f5146"], night: ["#2e3750", "#29463e"], "dusk, snow": ["#484568", "#606383"], "night, snow": ["#343d53", "#4f5b72"] };
const Z = read("js/zones.js"), arr = (name) => JSON.parse("[" + new RegExp("var " + name + " = \\[(.*)\\];").exec(Z)[1] + "]");
const steps = (alpha) => { const c = arr("COL"), a = arr(alpha); return [0, 1, 2, 3].map((i) => [hex(i < 3 ? c[5 + 2 * i] : c[c.length - 1]), i < 3 ? a[5 + 2 * i] : a[a.length - 1]]); };
const on = (g) => ([f, a]) => f.map((x, i) => x * a + hex(g)[i] * (1 - a));
test("zones: two neighbour steps never look the same, and forest or land does not change the step (old: 7 apart, 30 by the ground)", () => {
  for (const al of ["ALPHA", "ALPHA_K"]) for (const k of Object.keys(GROUND)) {
    const [land, park] = GROUND[k], L = steps(al).map(on(land)), P = steps(al).map(on(park));
    L.forEach((c, i) => assert.ok(dE(c, i ? L[i - 1] : hex(land)) >= 10, al + ", " + k + ": step " + (i + 1) + " is only " + dE(c, i ? L[i - 1] : hex(land)).toFixed(1) + " from the one before"));
    L.forEach((c, i) => assert.ok(dE(c, P[i]) <= 15, al + ", " + k + ": step " + (i + 1) + " looks " + dE(c, P[i]).toFixed(1) + " different on forest"));
    L.forEach((c, i) => i && assert.ok(lab(c)[0] > lab(L[i - 1])[0], "light = more people"));
  }
});

/* ---------- 3. a number that shows at one zoom shows at the next zoom too ---------- */
// js/mapfade.js on a small fake map: the two county layers meet at GL 4.2
function fade(layers) {
  const w = loadScript("js/mapfade.js", { setTimeout: () => 0, clearTimeout() {}, document: { addEventListener() {}, createElement: () => ({}), head: { appendChild() {} }, documentElement: {} } });
  const m = { style: {}, getLayer: (id) => layers[id], getPaintProperty: (id) => layers[id].o, setPaintProperty: (id, k, v) => { layers[id].o = v; } };
  w.MAPFADE.apply(m); w.MAPFADE.apply(m);
  return layers;
}
function at(o, z) {   // the opacity at a zoom (linear between the stops: enough for 0 and 1)
  if (o == null) return 1; if (typeof o === "number") return o;
  const s = o.slice(3); if (z <= s[0]) return s[1];
  for (let i = 2; i < s.length; i += 2) if (z <= s[i]) return s[i - 1] + (s[i + 1] - s[i - 1]) * (z - s[i - 2]) / (s[i] - s[i - 2]);
  return s[s.length - 1];
}
const num = (k, f) => +(new RegExp("\\b" + k + " = ([\\d.]+)").exec(f) || [])[1];
function KOM() {   // the kommun number: its zoom range and its opacity, as js/zones.js adds it
  const off = num("Z_TOWN", Z) || num("Z_OFF", Z), src = /id: L_KT,[\s\S]*?minzoom: ([^,]+), maxzoom: ([^,]+),[\s\S]*?"icon-opacity": (\[.*?\]) \}/.exec(Z), ev = (s) => Function("Z_KOM", "Z_TOWN", "Z_OFF", "return " + s)(num("Z_KOM", Z), off, off);
  return { off, minzoom: ev(src[1]), maxzoom: ev(src[2]), o: ev(src[3]) };
}
const inR = (l, z) => z >= (l.minzoom || 0) && z < (l.maxzoom == null ? 24 : l.maxzoom);
test("zoom 4 to 10.9: country, county chip, county label, kommun chips: always a number at 75 % or more (old: 0 at 4.8 and 5.2, 30 % at 6.6)", () => {
  const end = ["interpolate", ["linear"], ["zoom"], 5.35, 1, 5.7, 0], r37 = ["interpolate", ["linear"], ["zoom"], 4.2, 0, 4.38, 1, 5.35, 1, 5.7, 0];   // the label today, and with the waiting release (R-37)
  for (const own of [end, r37]) {
    const l = fade({ "olnu-zc-lbl": { type: "symbol", maxzoom: 3.8, o: undefined }, "olnu-zl-lblc": { type: "symbol", minzoom: 3.8, maxzoom: 4.2, o: undefined }, "olnu-zl-lbl": { type: "symbol", minzoom: 4.2, maxzoom: 5.75, o: own }, "olnu-zk-lbl": { type: "symbol", ...KOM() } });
    for (let z = 3.0; z < 9.9; z += 0.02) {
      const best = Math.max(...Object.keys(l).filter((k) => inR(l[k], z)).map((k) => at(l[k].o, z)));
      assert.ok(best > (z > 5.4 && z < 5.7 ? 0.74 : 0.99), "zoom " + (z + 1).toFixed(2) + ": the strongest number is at " + best.toFixed(2));
    }
  }
});
test("zoom 10 to 11: the kommun number stays until the bars with people come (old: gone from 10.1)", () => {
  const k = KOM(), max = k.maxzoom, o = k.o;
  assert.equal(k.off, num("HOT_ZOOM", read("js/app-core.js")), "the zones view ends where the bars with people start");
  for (let z = 7.1; z <= 11; z += 0.05) assert.ok(z - 1 < max && at(o, z - 1) > 0.99, "zoom " + z.toFixed(2) + ": the number is at " + at(o, z - 1).toFixed(2));
});

/* ---------- 4. names in the user's language ---------- */
test("the map asks for names in the user's language (old: no language = 'Norway', 'Finland')", () => {
  const opts = /var c = map\.getCenter\(\), opts = \{([\s\S]*?)\};/.exec(read("js/basemap.js"))[1];
  assert.match(opts, /language: sv\(\) \? "sv" : "en"/); assert.match(opts, /"Map\.Title": sv\(\) \? "Karta" : "Map"/);
});

/* ---------- 5. a straight line says that it is one ---------- */
test("airline: 'Fågelvägen 140 m', thin dashes, and the words stand on the part of the line that is in view", () => {
  const A = loadScript("js/airline.js", { PN: {} }).PN.airline, E = loadScript("js/airline.js", { PN: {}, I18N: { lang: "en" } }).PN.airline;
  assert.deepEqual([3, 137, 999, 1249, 12600].map(A.words), ["Fågelvägen 10 m", "Fågelvägen 140 m", "Fågelvägen 1,0 km", "Fågelvägen 1,2 km", "Fågelvägen 13 km"]);
  assert.equal(E.words(1249), "Straight line 1.2 km");
  assert.ok(A.LOOK.weight <= 2, "never as thick as a route");
  const box = [0, 0, 100, 100], m = (p, q) => A._middle(p, q, ...box);
  assert.deepEqual([m({ x: 20, y: 50 }, { x: 80, y: 50 })].map((r) => [r.x, r.y, r.len])[0], [50, 50, 60], "all in view: the middle");
  const r = m({ x: 50, y: 50 }, { x: 50, y: 1050 }); assert.ok(Math.abs(r.y - 75) < 0.01 && r.x === 50, "the far end is outside: the middle of the visible part, " + r.y);
  assert.equal(m({ x: -50, y: 10 }, { x: -50, y: 90 }), null, "nothing of it in view: no words");
});

/* ---------- 6. search where the map is ---------- */
const BARS = [["Pub Ett", 60.150, 15.188], ["Pub Två", 60.152, 15.19], ["Söder Pub", 59.317, 18.07], ["Pub Söder Tre", 59.319, 18.075], ["Gubbpubben", 59.318, 18.07], ["Bishops Pub", 57.7, 11.97]].map(([name, lat, lng], i) => ({ id: "b" + i, name, lat, lng }));
const hav = (a, b, c, d) => Math.hypot((a - c) * 111320, (b - d) * 111320 * Math.cos(a * Math.PI / 180));
const inFile = (f, names, scope) => { const src = read(f), ctx = vm.createContext(scope); names.forEach((n) => { const x = functionSource(src, n); if (x) vm.runInContext(x, ctx); }); return ctx; };   // (these names are in other files too)
const hits = (me, center, zoom) => inFile("js/barsearch.js", ["norm", "startsWord", "score", "town", "origin", "dist", "away", "ownHits"], { Math, String,
  W: { U: { haversine: hav }, BARS: { each: (f) => BARS.forEach((b) => { delete b._bsRaw; f(b); }) } }, MAX_OWN: 12, FAR_M: 5000, HERE_Z: 9,
  A: { lastLoc: () => me, map: { getZoom: () => zoom, getCenter: () => ({ lat: center[0], lng: center[1] }), getBounds: () => ({ getWest: () => center[1] - 0.04 }) } } }).ownHits("pub");
test("search: with the map over Stockholm the pubs of Stockholm come first, then mine (old: mine first)", () => {
  const me = { lat: 60.15, lng: 15.187 }, sthlm = hits(me, [59.3168, 18.072], 14).map((h) => [h.bar.name, h.here]);
  assert.equal(sthlm.slice(0, 2).map((x) => x[0]).sort().join(), "Pub Söder Tre,Söder Pub");
  assert.ok(sthlm.slice(0, 2).every((x) => x[1]) && sthlm.slice(2).every((x) => !x[1]));
  assert.ok(sthlm.findIndex((x) => x[0] === "Gubbpubben") > 1, "a weak match (inside a word) does not jump the queue");
  for (const [c, z] of [[[60.151, 15.19], 14], [[59.3168, 18.072], 6]]) assert.ok(hits(me, c, z).every((h) => !h.here), "my own town, or the whole country in view: as before");
  assert.equal(hits(me, [60.151, 15.19], 14)[0].bar.name, "Pub Ett");
});

/* ---------- 7. the number of a kommun stands at its town ---------- */
test("zones: the number of a kommun stands at the town, not in the middle of the forest (old: Ludvika 17 km off, Kiruna 50 km)", () => {
  const list = loadScript("js/cities.js", { U: { haversine: hav } }).CITIES.list, K = JSON.parse(read("zones/kommuner.json")).features.map((f) => f.properties), by = (n) => K.find((k) => k.n === n);
  const at2 = (n, c) => { const r = inFile("js/zones.js", ["townAt"], { window: { CITIES: { list }, BARS: { byId: (id) => (id === "b" ? { lat: 59.24, lng: 17.98 } : null) } } }).townAt(by(n), c); return [r[1], r[0]]; };
  for (const [n, lat, lng] of [["Ludvika", 60.1496, 15.1878], ["Kiruna", 67.8558, 20.2253], ["Stockholm", 59.3293, 18.0686]]) assert.ok(hav(...at2(n), lat, lng) < 500, n + ": " + at2(n));
  assert.equal(at2("Huddinge", { bar: "b" }).join(), "59.24,17.98", "no town of that name in the list: its busiest bar");
  assert.equal(at2("Huddinge", {}).join(), by("Huddinge").y + "," + by("Huddinge").x, "nothing known: the middle, as before");
});
