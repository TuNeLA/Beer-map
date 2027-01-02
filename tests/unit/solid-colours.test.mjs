// Owner 2 Jan 2027 (I-202): "in Ludvika, you have some buildings that are actually colored, which I love it, you know." More real colours for the
// whole town, the same at every visit, and a warm bar house always wins. js/houses3d.js look() + skin(): pure, no browser.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadScript, DOCS } from "./load.mjs";

const start = (extra) => loadScript("js/houses3d.js", Object.assign({ Math, Date, performance: { now: () => 1 } }, extra)).HOUSES3D, H = start();
const houses = (H2 = H) => JSON.parse(fs.readFileSync(path.join(DOCS, "buildings3d/lm-3007_379.json"), "utf8")).features.map((f) => { H2.look(f); return f; }), TOWN = houses();
const DUSK = { base: "#5f5a84", dark: "dusk", hour: 20, bar: -1 }, NIGHT = { base: "#454f6d", dark: "night", hour: 20, bar: -1 };
const hsl = (c) => { const [r, g, b] = Array.from(c, (v) => v / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m; return { h: d ? (M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 : 0, s: M ? d / M : 0, l, lum: 0.2126 * r + 0.7152 * g + 0.0722 * b }; };
const share = (list, f) => list.filter(f).length / list.length;

test("the same house has the same colours at every visit, whatever was loaded before it", () => {
  const again = houses(start()).reverse().reverse(); TOWN.forEach((f, i) => assert.deepEqual([again[i].properties.cw, again[i].properties.cr], [f.properties.cw, f.properties.cr]));
  const H3 = start(), back = JSON.parse(fs.readFileSync(path.join(DOCS, "buildings3d/lm-3007_379.json"), "utf8")).features.reverse(); back.forEach((f) => H3.look(f)); back.reverse().forEach((f, i) => assert.equal(f.properties.cw, TOWN[i].properties.cw));
});
test("small homes: about a third Falu red, and at least seven wall colours; sheds: half of them red; each colour on the map at least 1 percent", () => {
  const homes = TOWN.filter((f) => f.properties.c === "b" && f.properties.h <= 9.5), sheds = TOWN.filter((f) => f.properties.c === "k"), red = (f) => f.properties.cw === 0;
  assert.ok(homes.length > 300, String(homes.length)); const r = share(homes, red); assert.ok(r > 0.2 && r < 0.42, "red homes " + r); const q = share(sheds, red); assert.ok(q > 0.38 && q < 0.62, "red sheds " + q);
  const n = {}; homes.forEach((f) => { n[f.properties.cw] = (n[f.properties.cw] || 0) + 1; }); assert.ok(Object.values(n).filter((v) => v > homes.length * 0.01).length >= 7, JSON.stringify(n));
});
test("blocks of flats in the same quarter look alike more often than blocks far apart", () => {
  const flats = TOWN.filter((f) => f.properties.c === "b" && f.properties.h > 9.5), at = (f) => f.geometry.coordinates[0][0]; let near = [0, 0], far = [0, 0];
  flats.forEach((a, i) => flats.slice(i + 1).forEach((b) => { const d = Math.hypot((at(a)[0] - at(b)[0]) * 55400, (at(a)[1] - at(b)[1]) * 110540), k = d < 60 ? near : d > 300 ? far : null; if (k) { k[1]++; if (a.properties.cw === b.properties.cw) k[0]++; } }));
  assert.ok(near[0] / near[1] > 2 * (far[0] / far[1]), near + " / " + far);
});
test("a garage has the colours of its house (the new tiles say which house it belongs to)", () => {
  const big = { geometry: TOWN[3].geometry, properties: { c: "b", h: 8 }, x: { list: [{ k: 1 }] } }, small = { geometry: TOWN[90].geometry, properties: { c: "k", h: 3 }, x: { list: [{ k: 1 }], of: big } }; H.look(small); assert.deepEqual([small.properties.cw, small.properties.cr], [big.properties.cw, big.properties.cr]);
});
test("a warm bar house is the strongest thing: no other wall or roof is a bright yellow or orange, evening and night, with and without snow", () => {
  for (const snow of [false, true]) {
    const S = snow ? start({ PNSeason: { off: () => false, light: () => false, now: () => ({ wx: { fallen: true } }) } }) : H;
    for (const o of [DUSK, NIGHT]) {
      const bar = [2, 3, 4].map((b) => S.skin(TOWN[0], Object.assign({}, o, { bar: b }))), lo = Math.min(...bar.flatMap((k) => [hsl(k.wall), hsl(k.roof)]).map((c) => c.s * c.l));
      bar.forEach((k) => { for (const c of [hsl(k.wall), hsl(k.roof)]) assert.ok(c.h > 24 && c.h < 44 && c.s > 0.6 && c.lum > 0.4, JSON.stringify(c)); });
      for (const f of TOWN) { const k = S.skin(f, o); for (const c of [hsl(k.wall), hsl(k.roof)]) { assert.ok(!(c.h > 15 && c.h < 65 && c.s > 0.5), "too much like a bar: " + JSON.stringify([f.properties, c])); assert.ok(c.s * c.l < lo * 0.8); assert.ok(c.lum < 0.86); } }
    }
  }
});
test("a restaurant has the same warm colour as a bar, weaker; more people = more light", () => {
  const k = [0, 1, 2, 3, 4].map((b) => H.skin(TOWN[0], Object.assign({}, DUSK, { bar: b }))), s = k.map((x) => hsl(x.wall).s * hsl(x.wall).l); assert.ok(s[0] < s[1] && s[1] < s[2] * 0.95, s.join()); for (let i = 1; i < 5; i++) { assert.ok(k[i].glow > k[i - 1].glow); assert.ok(k[i].lit >= k[i - 1].lit); } assert.ok(k.every((x) => Math.abs(hsl(x.wall).h - hsl(k[2].wall).h) < 16), k.map((x) => hsl(x.wall).h).join());
});
test("windows: about 60 percent of the homes have a lamp on in the evening, fewer lit windows late at night, none in a shed", () => {
  const at = (hour) => TOWN.filter((f) => f.properties.c !== "k").map((f) => H.skin(f, Object.assign({}, DUSK, { hour }))), a = at(20), b = at(3); assert.ok(share(a, (k) => k.lamp > 0) > 0.5 && share(a, (k) => k.lamp > 0) < 0.72); assert.ok(a.reduce((n, k) => n + k.lit, 0) > 2 * b.reduce((n, k) => n + k.lit, 0));
  for (const f of TOWN) if (f.properties.c === "k") assert.equal(H.skin(f, DUSK).lamp, 0);
});
