// lane people (1 Jan 2027, research R1 6.1 "Vännerna först"): who sits in the row of faces at a place, how big, where, and which
// friend a tap gives. Files: docs/js/mapart.js (faceGeo, friendRow), docs/js/bordet.js, docs/js/glhit.js (partAt, crowdFace).
// Old code (b6d196de): no faceGeo, no bordet.js, no partAt: everything here is red.
// Changed on purpose by lane crowd (2 Jan 2027, owner I-190 "I don't like that line", I-193 "I don't want things to cover too much", reader people-d): one small size, no table edge,
// the faces touch the sign, I am the last one. More rules of that day: crowd2.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { loadScript } from "./load.mjs";

const canvas = () => ({ getContext: () => ({ set font(v) { this._f = v; }, measureText(s) { return { width: String(s).length * (parseFloat(/(\d+)px/.exec(this._f || "14px")[1]) * 0.56) }; } }) });
const load = (o = {}) => {
  const w = loadScript("js/mapart.js", { document: { createElement: canvas, addEventListener() {}, getElementById: () => null, documentElement: { lang: "sv" } }, Path2D: function () {} });
  const PN = { U: { drinks: (b) => (b.beer_count | 0), haversine: (a, b, c, d) => Math.hypot((a - c) * 111320, (b - d) * 111320 * Math.cos(a * Math.PI / 180)) }, s: { lastLoc: o.loc || null } };
  const W = { PN, PNPINS: w.PNPINS, I18N: { lang: o.lang || "sv" } };
  const b = loadScript("js/bordet.js", W), h = loadScript("js/glhit.js", { PN });
  return { P: w.PNPINS, B: b.PN.bordet, H: h.PN.glhit, PN };
};
const t0 = Date.parse("2027-01-01T20:00:00Z"), iso = (m) => new Date(t0 - m * 60e3).toISOString();
const pin = (f, m, o = {}) => ({ id: f + m, friend_name: o.mine ? null : f, is_mine: !!o.mine, beer_count: o.n || 1, precise: true, created_at: iso(m), shared_groups: o.g ? [{ id: 1, name: "G" }] : [] });
const ci = (f, m, o = {}) => ({ bar_id: "b1", name: f, is_friend: !o.mine, is_mine: !!o.mine, created_at: iso(m) });
const bar = { id: "b1", lat: 60.15, lng: 15.18 };
const face = () => ({ img: null, k: "x" });
const keys = (l) => Array.from(l, (x) => x.key).join(" ");

test("one size table: every face is as big as the sign (31), up to 4 faces; from 5 friends 3 faces and +N, never +1; no face is a slice", () => {
  const { P } = load();
  const g = (n) => { const x = P.faceGeo(n); return [x.d, x.faces, x.rest]; };
  assert.deepEqual([1, 2, 3, 4, 5, 20].map(g), [[31, 1, 0], [31, 2, 0], [31, 3, 0], [31, 4, 0], [31, 3, 2], [31, 3, 17]]);
  for (let n = 1; n < 200; n++) for (const near of [false, true]) { const x = P.faceGeo(n, near); assert.ok(x.rest !== 1, n + " friends"); assert.ok(x.w <= (near ? 152 : 104), "row " + x.w); assert.equal(x.faces + x.rest, n); assert.ok(x.step / x.d >= 0.75, "three quarters of the width"); }
  assert.ok(31 * 0.875 >= 26 && 31 * 0.79 >= 24, "zoom 15: 27 px, zoom 13: 24 px (17 before 1 January, 30 to 38 in the beta)");
});

const RN = (P, n, more, extra) => P.barOps({ k: "pub", p: { n: "9" } }, "f", true, Object.assign({ faces: Array.from({ length: n }, (_, i) => ({ fi: i })), more: more || 0, name: { t: "Pitchers", pos: "b" } }, extra));
test("the row: one part for each face, the first friend on top, '+N' the last disc, the name of the bar below all of it, no line under the people", () => {
  const { P } = load(), r5 = RN(P, 3, 2), f = r5.parts.filter((q) => /data-fi/.test(q.sel)), nm = r5.parts.find((q) => q.sel === ".cm-lbl"), more = r5.parts.find((q) => q.sel.includes("cm-more"));
  assert.equal(Array.from(f, (q) => q.sel.match(/"(\d)"/)[1]).join(""), "210", "drawn last = on top"); assert.ok(more && more.bb[0] > f.find((q) => /"2"/.test(q.sel)).bb[0], "+N at the end of the row");
  assert.ok(f.concat([more]).every((q) => q.bb[1] >= 10 && q.bb[1] < 16 && q.bb[3] <= nm.bb[1]), "under the sign, over its edge, and over the name");
  const up = RN(P, 3, 0, { side: "u" }); assert.ok(up.parts.filter((q) => /data-fi/.test(q.sel)).every((q) => q.bb[3] <= -10 && q.bb[3] > -16), "the other side: over the sign, and they touch it too");
});

test("zoom 16 and nearer: up to six people all show, and at least 80 % of each face is free (5 friends were three faces and +2 on an empty screen)", () => {
  const { P } = load(), g = (n) => P.faceGeo(n, true);
  for (const n of [3, 4, 5, 6]) { const x = g(n); assert.deepEqual([x.faces, x.rest], [n, 0], n + " people"); }
  assert.deepEqual([7, 20].map((n) => { const x = g(n); return [x.faces, x.rest]; }), [[5, 2], [5, 15]]);
  // how much of the lower face does the one on top leave free (its dark gap of 1.5 px counts as covered)? counted in small steps
  const { d, step } = g(6), r = d / 2; let all = 0, free = 0; for (let x = -r; x <= r; x += 0.25) for (let y = -r; y <= r; y += 0.25) if (x * x + y * y <= r * r) { all++; if ((x + step) * (x + step) + y * y > (r + 1.5) * (r + 1.5)) free++; }
  assert.ok(free / all >= 0.8, "free: " + (free / all).toFixed(3));
});

test("I am the last one in the row and lie behind my friends; the tap in the overlap is the friend's", () => {
  const { P, H, B } = load(), row = [{ key: "me", me: true, name: "Du" }, { key: "ida", name: "Ida", fi: 0 }, { key: "lisa", name: "Lisa", fi: 1 }];
  assert.equal(keys(B.drawn(row, false)), "ida lisa me"); assert.equal(keys(B.drawn(row.concat([3, 4, 5, 6].map((i) => ({ key: "f" + i, name: "F" + i, fi: i }))), false)), "ida lisa me", "with seven people I still show (+4 is behind me)");
  const parts = P.barOps({ k: "pub" }, "f", true, { faces: [{ fi: 0 }, { me: true, tag: "Du" }], more: 0 }).parts, two = parts.filter((q) => q.pri === 1);
  assert.deepEqual(Array.from(two, (q) => q.sel), [".cm-me", '.cm-faces [data-fi="0"]'], "drawn first = behind");
  const me = two[0].bb, fr = two[1].bb; assert.ok(me[0] > fr[0] && me[0] < fr[2], "me at the right, and the two overlap");
  assert.match(H.partAt(parts, (fr[2] + me[0]) / 2, (me[1] + me[3]) / 2), /data-fi="0"/); assert.equal(H.partAt(parts, me[2] - 6, (me[1] + me[3]) / 2), ".cm-me");
});

test("a tap on the 2nd face is the 2nd friend, also where two faces overlap; '+N' answers on its own disc", () => {
  const { P, H } = load();
  const parts = P.barOps({ k: "pub" }, "f", true, { faces: [{ fi: 0 }, { fi: 1 }, { fi: 2 }], more: 4 }).parts, c = Array.from(P.slots(4, "b", 16)), fi = (s) => (/"(\d)"/.exec(s) || [0, "-"])[1], at = (i, dx, dy) => H.partAt(parts, c[i][0] + (dx || 0), c[i][1] + (dy || 0));
  assert.equal(fi(at(0)), "0"); assert.equal(fi(at(1, 3)), "1"); assert.equal(fi(at(2, 2, -6)), "2"); assert.equal(fi(at(1, -11)), "0", "in the overlap the face on top (the first) wins");
  assert.ok(at(3, 4).includes("cm-more"));
  // the town lantern at zoom 14: the same faces answer, the lantern itself does not
  const cr = [{ sel: ".bar-ico", bb: [-22, -22, 22, 22] }].concat(P.crowdOps(27, 3, { faces: [{ fi: 0 }, { fi: 1 }, { fi: 2 }], more: 4 }).parts), k = 0.833, q = Array.from(P.slots(4, "b", 22)), y = q[0][1] * k + 4;
  assert.equal(H.crowdFace(cr, q[1][0] * k + 2, y, k), 1); assert.equal(H.crowdFace(cr, 0, 0, k), null); assert.equal(H.crowdFace(cr, q[3][0] * k + 4, y, k), -1);
});

test("order: my group first, then the newest; it stays until somebody comes or goes", () => {
  const { B } = load();
  const c = () => ({ bar, beers: [pin("Oskar", 200), pin("Lisa", 90), pin("Ida", 150, { g: 1 })], cis: [ci("Oskar", 10)] });
  assert.equal(keys(B.friends(c())), "ida oskar lisa");
  const d = c(); d.cis.push(ci("Lisa", 2)); assert.equal(keys(B.friends(d)), "ida oskar lisa", "a new check-in of the same people moves nobody");
  const e = c(); e.beers.push(pin("Erik", 1)); assert.equal(keys(B.friends(e)), "ida erik oskar lisa", "Erik comes: the newest after my group");
});

test("one person = one face: a pin and a check-in of the same friend; strangers never", () => {
  const { B } = load();
  const f = B.friends({ bar, beers: [pin("Oskar", 30), { id: 9, precise: true, created_at: iso(5) }], cis: [ci("oskar", 20), ci("Lisa", 20), { bar_id: "b1", name: "Någon", is_friend: false, created_at: iso(3) }] });
  assert.equal(f.length, 2); assert.equal(f.filter((x) => x.key === "oskar").length, 1); assert.ok(f.find((x) => x.key === "oskar").ci);
});

test("two friends with the same name at one bar are two faces (a person has one pin for a night)", () => {
  const { B } = load(), f = B.friends({ bar, beers: [pin("Lisa", 30), pin("Lisa", 50), pin("Oskar", 20)], cis: [ci("Lisa", 10)] });
  assert.equal(f.length, 3); assert.equal(f.filter((x) => x.name === "Lisa").length, 2); assert.equal(f.filter((x) => x.ci).length, 1);
});

test("I sit in the row with my friends, not alone; my drink pin counts until I have moved on, my check-in until it ends", () => {
  const c = (o) => ({ bar, beers: [pin("Oskar", 30)].concat(o.pin ? [pin("Anton", 60, { mine: 1 })] : []), cis: o.ci ? [ci("Anton", 5, { mine: 1 })] : [] }), at = (lat, acc) => ({ loc: { lat, lng: 15.1801, acc } });
  for (const o of [{ ci: 1 }, { pin: 1 }]) { assert.equal(keys(load().B.rowOf(c(o))), "me oskar"); assert.equal(keys(load(at(60.1501, 12)).B.rowOf(c(o))), "me oskar"); }
  assert.equal(keys(load(at(60.1520, 12)).B.rowOf(c({ pin: 1 }))), "oskar", "220 m from my last drink: my live marker shows me");
  assert.equal(keys(load(at(60.1520, 12)).B.rowOf(c({ ci: 1 }))), "me oskar", "checked in here (owner 15 Nov, I-115): 'Du' stays at this bar");
  { const w = load(); w.PN.meAway = (ll) => ll[0] === bar.lat; assert.equal(keys(w.B.rowOf(c({ ci: 1 }))), "oskar", "lane locate is sure that I have left: I do not sit there any more"); }
  assert.equal(keys(load(at(60.1520, 400)).B.rowOf(c({ pin: 1 }))), "me oskar", "a rough fix says nothing (no live marker is drawn for a rough fix)");
  const { B } = load(); assert.deepEqual([[60.15, 15.18], [60.15001, 15.18], [60.1501, 15.18], null, null].map((l) => B.moved(l)), [true, false, true, true, false], "the rows are looked at again after 5 m, not at each GPS step");
  assert.equal(load().B.rowOf({ bar, beers: [], cis: [ci("Anton", 5, { mine: 1 })] }).length, 0, "no friend there: no row, my marker stands beside the sign");
});

test("my live position on a sign: I sit down only at the nearest sign and only when a friend is there", () => {
  const { B } = load(), at = (x) => x.pt, it = (id, x, row) => ({ id, pt: { x, y: 0 }, row });
  let l = [it("a", 20, [{ key: "oskar" }]), it("b", 90, [{ key: "lisa" }])];
  assert.equal(B.seat(l, "row", { x: 0, y: 0 }, at), true); assert.equal(keys(l[0].row), "me oskar"); assert.equal(keys(l[1].row), "lisa");
  l = [it("a", 12, []), it("b", 25, [{ key: "lisa" }])];
  assert.equal(B.seat(l, "row", { x: 0, y: 0 }, at), false, "I stand at the empty place beside it"); assert.equal(keys(l[1].row), "lisa");
  // checked in at a, the phone says b: the check-in decides (owner 15 Nov, I-115)
  l = [Object.assign(it("a", 150, [{ key: "oskar" }]), { me: true }), it("b", 2, [{ key: "lisa" }])]; assert.equal(B.seat(l, "row", { x: 0, y: 0 }, at), true); assert.equal(keys(l[0].row), "me oskar"); assert.equal(keys(l[1].row), "lisa");
  l = [Object.assign(it("a", 150, []), { me: true }), it("b", 2, [{ key: "lisa" }])]; assert.equal(B.seat(l, "row", { x: 0, y: 0 }, at), false, "no friend at my bar: I stand beside its sign"); assert.equal(keys(l[1].row), "lisa");
  const g = [Object.assign(it("cr:b", 2, []), { fr: [{ key: "lisa" }] })]; assert.equal(B.seat(g, "fr", { x: 0, y: 0 }, at), false); assert.equal(keys(g[0].fr), "lisa", "nor under a lantern that my bar is not in");
});

test("names: from zoom 14.5 for 1 or 2 people on one line, from 16.5 for more; I come last; short names of bars", () => {
  const { B, PN } = load(), r = [{ key: "a", name: "Oskar" }, { key: "b", name: "Alexandra" }], me = { key: "me", me: true, name: "Du" }, L = (l) => JSON.stringify(l);
  assert.equal(B.lines(r, 14.4).length, 0); assert.equal(B.lines(r, 15)[0][0], "Oskar & Alexandra"); assert.equal(B.lines([me, r[0]], 15)[0][0], "Oskar & du"); assert.equal(B.lines([me, r[0]], 16)[0][0], "Oskar", "from zoom 16 my face has its own 'Du'");
  const four = [me].concat(["Ida", "Lisa", "Oskar"].map((n) => ({ key: n, name: n }))); assert.equal(B.lines(four, 16).length, 0); assert.equal(B.lines(four, 17)[0][0], "Ida, Lisa & Oskar"); assert.equal(B.lines(four.concat(["Alexandra", "Robban"].map((n) => ({ key: n, name: n }))), 17)[0][0], "Ida, Lisa, Oskar +2");
  PN.since = { of: (f) => ({ kind: f.k }), map: (f) => f.s }; const A = { key: "a", name: "Oskar", k: "place", s: "20 min" }, N = { key: "b", name: "Lisa", k: "night", s: "ute sen 19:10" };
  assert.equal(L(B.lines([A], 16)), '[["Oskar","20 min"]]'); assert.equal(L(B.lines([N], 16)), '[["Lisa",""],["","ute sen 19:10"]]', "a long time gets its own line"); assert.equal(L(B.lines([A, N], 16)), '[["Oskar & Lisa",""]]'); assert.equal(L(B.lines([A, N], 17)), '[["Oskar","20 min"],["Lisa",""]]');
  assert.equal(B.shortName("La Parma Pub & Restaurang"), "La Parma"); assert.equal(B.shortName("Lobbybaren (Grand Hotel Elektra)"), "Lobbybaren");
  assert.equal(B.shortName("Grekiska Grill & Bar"), "Grekiska Grill & Bar"); assert.equal(B.shortName("Bar & Kök"), "Bar & Kök");
});
