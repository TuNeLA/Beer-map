// lane people (1 Jan 2027, research R1 6.1 "Vännerna först"): who sits in the row of faces at a place, how big, where, and which
// friend a tap gives. Files: docs/js/mapart.js (faceGeo, friendRow), docs/js/bordet.js, docs/js/glhit.js (partAt, crowdFace).
// Old code (b6d196de): no faceGeo, no bordet.js, no partAt: everything here is red.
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

test("one size table: 1 friend 44, 2 = 38, 3 = 34, 4 = 30; from 5 friends 3 faces and +N, never +1", () => {
  const { P } = load();
  const g = (n) => { const x = P.faceGeo(n); return [x.d, x.faces, x.rest]; };
  assert.deepEqual([1, 2, 3, 4, 5, 20].map(g), [[44, 1, 0], [38, 2, 0], [34, 3, 0], [30, 4, 0], [34, 3, 2], [34, 3, 17]]);
  for (let n = 1; n < 200; n++) { const x = P.faceGeo(n); assert.ok(x.rest !== 1, n + " friends"); assert.ok(x.w <= 85, "row " + x.w); assert.equal(x.faces + x.rest, n); }
  assert.ok(44 * 0.833 > 36 && 34 * 0.833 >= 28, "zoom 14: one friend 37 px, three 28 px (it was 17)");
});

test("the row: one part for each face in the order of the friends, +N on top, the table from 3 people, the name of the bar below all of it", () => {
  const { P } = load();
  const row = (n, more, extra) => P.barOps({ k: "pub", p: { n: "9" } }, "f", true, Object.assign({ faces: Array.from({ length: n }, (_, i) => ({ fi: i })), more: more || 0, name: { t: "Pitchers", pos: "b" } }, extra));
  const r5 = row(3, 2), f = r5.parts.filter((q) => /data-fi/.test(q.sel)), nm = r5.parts.find((q) => q.sel === ".cm-lbl"), more = r5.parts.find((q) => q.sel.includes("cm-more"));
  assert.equal(Array.from(f, (q) => q.sel.match(/"(\d)"/)[1]).join(""), "210"); assert.ok(more);
  assert.ok(f.every((q) => q.bb[1] >= 16 && q.bb[3] <= nm.bb[1]), "faces under the sign and over the name");
  assert.ok(more.bb[3] <= nm.bb[1] + 2, "+N does not cover the name");
  const table = (x) => x.ops.filter((o) => o.o === "rr" && o.h === 5).length;
  assert.deepEqual([table(row(1)), table(row(2)), table(row(3)), table(r5)], [0, 0, 1, 1]);
  const up = row(3, 0, { up: true });
  assert.ok(up.parts.filter((q) => /data-fi/.test(q.sel)).every((q) => q.bb[3] <= -16), "the other side: all faces above the sign");
});

test("zoom 16 and nearer: up to six people all show, and at least 70 % of each face is free (5 friends were three faces and +2 on an empty screen)", () => {
  const { P } = load(), g = (n) => P.faceGeo(n, true);
  for (const n of [3, 4, 5, 6]) { const x = g(n); assert.deepEqual([x.faces, x.rest], [n, 0], n + " people"); assert.ok(x.step / x.d >= 0.7, n + ": " + x.step / x.d); assert.ok(x.w <= 160, "row " + x.w); }
  assert.deepEqual([1, 2, 7, 20].map((n) => { const x = g(n); return [x.d, x.faces, x.rest]; }), [[44, 1, 0], [38, 2, 0], [34, 3, 4], [34, 3, 17]]);
});

test("my own face sits in the row but lies UNDER my friend's, and the tap in the overlap is the friend's", () => {
  const { P, H } = load(), parts = P.barOps({ k: "pub" }, "f", true, { faces: [{ me: true, tag: "Du" }, { fi: 0 }], more: 0 }).parts, two = parts.filter((q) => q.pri === 1);
  assert.deepEqual(Array.from(two, (q) => q.sel), [".cm-me", '.cm-faces [data-fi="0"]'], "drawn first = under");
  const me = two[0].bb, fr = two[1].bb; assert.ok(me[0] < fr[0] && me[2] > fr[0], "me at the left, and the two overlap");
  assert.match(H.partAt(parts, (fr[0] + me[2]) / 2, (me[1] + me[3]) / 2), /data-fi="0"/); assert.equal(H.partAt(parts, me[0] + 6, (me[1] + me[3]) / 2), ".cm-me");
});

test("a tap on the 2nd face is the 2nd friend, also where two faces overlap; +N wins on its own badge", () => {
  const { P, H } = load();
  const parts = P.barOps({ k: "pub" }, "f", true, { faces: [{ fi: 0 }, { fi: 1 }, { fi: 2 }], more: 4 }).parts, g = P.faceGeo(7);
  const c = (i) => [-g.w / 2 + g.d / 2 + i * g.step, 19 + g.d / 2], fi = (s) => (/"(\d)"/.exec(s) || [0, "-"])[1];
  assert.equal(fi(H.partAt(parts, ...c(0))), "0"); assert.equal(fi(H.partAt(parts, c(1)[0] + 3, c(1)[1])), "1"); assert.equal(fi(H.partAt(parts, c(2)[0] + 2, c(2)[1] - 6)), "2");
  assert.equal(fi(H.partAt(parts, c(1)[0] - 8, c(1)[1])), "0", "in the overlap the face on top (the first) wins");
  const m = parts.find((q) => q.sel.includes("cm-more")).bb;
  assert.ok(H.partAt(parts, (m[0] + m[2]) / 2, (m[1] + m[3]) / 2).includes("cm-more"));
  // the town lantern at zoom 14: the same faces answer, the lantern itself does not
  const cr = [{ sel: ".bar-ico", bb: [-22, -22, 22, 22] }].concat(P.crowdOps(27, 3, { faces: [{ fi: 0 }, { fi: 1 }, { fi: 2 }], more: 4 }).parts), k = 0.833, y = (22 + 3 + 17) * k;
  assert.equal(H.crowdFace(cr, c(1)[0] * k + 2, y, k), 1); assert.equal(H.crowdFace(cr, 0, 0, k), null); assert.equal(H.crowdFace(cr, c(2)[0] * k + 12, y + 14, k), -1);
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

test("names: from zoom 14.5 for 1 or 2 people, one line; short names of bars", () => {
  const { B } = load(), r = [{ key: "a", name: "Oskar" }, { key: "b", name: "Alexandra" }];
  assert.equal(B.lines(r, 14.4).length, 0); assert.equal(B.lines(r, 15)[0][0], "Oskar & Alexand…"); assert.equal(B.lines(r.concat(r), 18).length, 0);
  assert.equal(B.shortName("La Parma Pub & Restaurang"), "La Parma"); assert.equal(B.shortName("Lobbybaren (Grand Hotel Elektra)"), "Lobbybaren");
  assert.equal(B.shortName("Grekiska Grill & Bar"), "Grekiska Grill & Bar"); assert.equal(B.shortName("Bar & Kök"), "Bar & Kök");
});

test("the free side: below; above when another friend's sign stands below; back when it is free again", () => {
  const { B } = load(), o = (placed, discs) => ({ id: "b1", p: { x: 200, y: 300 }, k: 0.875, s: { k: "pub", p: { n: "9" } }, mode: "f", hi: false, z: 15, ex: (e) => Object.assign(B.extra([{ key: "a", name: "O", row: {}, fi: 0 }, { key: "b", name: "L", row: {}, fi: 1 }, { key: "c", name: "E", row: {}, fi: 2 }], 15, face, e.up), e), name: "La Parma", placed, discs });
  const foot = (r) => Math.max(...r.boxes.map((b) => b[3]));
  assert.ok(foot(B.place(o([], []))) > 340);
  const sign = { id: "b2", w: 10, 0: 180, 1: 330, 2: 210, 3: 360 }, r = B.place(o([], [sign]));
  assert.ok(r.ex.up && r.boxes.every((b) => !(b[0] < 210 && b[2] > 180 && b[1] < 360 && b[3] > 330)), "nothing lies on the other sign");
  assert.ok(!B.place(o([], [])).ex.up, "free again: below");
});
