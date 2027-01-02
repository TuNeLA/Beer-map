// lane crowd (2 Jan 2027, owner I-190, I-191, I-193, I-196): the people and the bars on the map. Each test is red on the old code (03934aa1), but the one of the town lantern (a guard for the new places beside it).
// Files: docs/js/mapart.js (the look), docs/js/bordet.js (the place), docs/js/alive.js (the cheers), docs/js/avpins.js (the picture of a face).
import test from "node:test";
import assert from "node:assert/strict";
import { loadScript } from "./load.mjs";

const canvas = () => ({ getContext: () => ({ set font(v) { this._f = v; }, measureText(s) { return { width: String(s).length * (parseFloat(/(\d+)px/.exec(this._f || "14px")[1]) * 0.56) }; } }) });
const art = () => loadScript("js/mapart.js", { document: { createElement: canvas, addEventListener() {}, getElementById: () => null, documentElement: { lang: "sv" } }, Path2D: function () {} }).PNPINS;

/* ---------- I-196: "the circle is an ellipse instead of a circle" ---------- */
test("my character has a size of its own: a drawing with no width and height may be 300 x 150 for a browser, and on a canvas the face is squeezed", () => {
  const AVATAR = { on: () => true, me: () => ({ spec: { v: 2 }, seed: "x", facts: { r: 1 } }), svg: () => '<svg viewBox="12 8 76 76" xmlns="http://www.w3.org/2000/svg"><circle r="5"/></svg>', _caches: () => [] };
  const W = loadScript("js/avpins.js", { AVATAR, setTimeout: () => 0, clearTimeout() {}, document: { getElementById: () => null, createElement: () => ({}), head: { appendChild() {} } } });
  const svg = decodeURIComponent(W.AVPINS.url({ is_mine: true }).replace(/^data:[^,]*,/, "")), w = /^<svg [^>]*\bwidth="(\d+)"/.exec(svg), h = /^<svg [^>]*\bheight="(\d+)"/.exec(svg);
  assert.ok(w && h, "the drawing says its size"); assert.equal(w[1], h[1], "square"); assert.match(svg, /viewBox="12 8 76 76"/);
});
test("a face is the middle square of its picture, never squeezed (also when a browser says 300 x 150)", () => {
  const P = art(), calls = [], g = { drawImage: (...a) => calls.push(a.slice(1)) };
  P.drawFace(g, { naturalWidth: 300, naturalHeight: 150 }, 50, 40, 10); P.drawFace(g, { width: 44, height: 44 }, 0, 0, 10);
  assert.deepEqual(calls, [[75, 0, 150, 150, 40, 30, 20, 20], [0, 0, 44, 44, -10, -10, 20, 20]]);
});

/* ---------- the row of friends at a bar ---------- */
const bordet = (o = {}) => {
  const P = art(), PN = { U: { drinks: (b) => b.beer_count | 0, haversine: (a, b, c, d) => Math.hypot((a - c) * 111320, (b - d) * 111320 * Math.cos(a * Math.PI / 180)) }, s: {}, since: { of: () => ({ kind: "place" }), map: () => "20 min" }, map: { getBounds: () => null, getContainer: () => null } };
  if (o.ui) PN.glhit = { uiBoxes: () => o.ui };
  const W = { PN, PNPINS: P, I18N: { lang: "sv" }, BARS: { placesInBounds: () => o.places || [] }, PLACES: { _on: () => !!o.places } };
  return { P, B: loadScript("js/bordet.js", W).PN.bordet, PN };
};
const hit = (a, b, g = 0) => a[0] < b[2] - g && a[2] > b[0] + g && a[1] < b[3] - g && a[3] > b[1] + g;
// how deep lie two parts on each other (px)? round = a sign, a face, a lantern; the corner of a box round them is empty. Own code, not the one of bordet.js
const near = (c, r, b) => r - Math.hypot(Math.max(b[0] - c[0], 0, c[0] - b[2]), Math.max(b[1] - c[1], 0, c[1] - b[3])), mid = (b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], rad = (b) => (b[2] - b[0]) / 2, round = (b) => Math.abs(b[2] - b[0] - b[3] + b[1]) < 0.5;
const deep = (a, b) => (!hit(a, b) ? 0 : round(a) && round(b) ? rad(a) + rad(b) - Math.hypot(mid(a)[0] - mid(b)[0], mid(a)[1] - mid(b)[1]) : round(a) ? near(mid(a), rad(a), b) : round(b) ? near(mid(b), rad(b), a) : Math.min(a[2], b[2]) - Math.max(a[0], b[0]) < Math.min(a[3], b[3]) - Math.max(a[1], b[1]) ? Math.min(a[2], b[2]) - Math.max(a[0], b[0]) : Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const people = (n, more, me) => ({ faces: Array.from({ length: n }, (_, i) => (me && i === n - 1 ? { me: true, tag: "Du", n: 2 } : { fi: i, n: 2 })), more: more || 0 });

test("I-190: no orange line under the people, no light cone over it, at a bar, under a town lantern and in a row of free friends", () => {
  const P = art();
  for (const n of [1, 2, 3, 4]) for (const x of [P.barOps({ k: "pub", p: { n: "9" }, hot: true }, "f", true, Object.assign({ lv: 3 }, people(n, 0))), P.crowdOps(29, 3, people(n, 2))]) {
    assert.ok(!x.ops.some((o) => o.o === "cn"), "no cone"); assert.ok(!x.ops.some((o) => o.o === "rr" && /^#F5A623$/i.test(o.fill) && o.w > 3 * o.h), n + " people: no bar of amber");
  }
  const W = loadScript("js/mapart.js", { document: { createElement: canvas, getElementById: () => ({}), addEventListener() {}, documentElement: { lang: "sv" } }, Path2D: function () {} });
  assert.ok(!/pn-tbl/.test(W.PNPINS.rowHTML([{ k: "a" }, { k: "b" }, { k: "c" }], "", 3)));
});
test("I-191: nothing lies on the number of people: no face, no name, no small sign, for 1 to 20 friends, on every side", () => {
  const P = art();
  for (const num of ["3", "16", "120"]) for (const l of [0, 2]) for (const side of ["b", "r", "l", "u"]) for (const near of [false, true]) for (const N of [1, 2, 3, 4, 6, 20]) for (const pos of side === "b" ? ["b", "r", "l"] : ["b"]) {
    const g = P.faceGeo(N, near), e = Object.assign(people(g.faces, g.rest, N % 2 === 0), { side, near, counts: N < 3, lines: [["Ida, Lisa & Oskar", ""]], name: { t: "Lobbybaren", pos } });
    for (const s of [{}, { ev: "x" }, { rl: ["3", 1] }, { cf: 1 }, { ci: "4" }, { king: 1 }]) {
      const ps = P.barOps(Object.assign({ k: "pub", hot: true, p: { n: num, l } }, s), "f", near, e).parts, no = ps.find((q) => q.sel === ".pill").bb, what = [side, N, near, pos, Object.keys(s)].join();
      for (const q of ps) if (q.sel !== ".pill" && q.sel !== ".bar-ico") assert.ok(!hit(q.bb, no, 2.9), q.sel + " lies on the number: " + what);   // (2.9 = the empty edge of the tap boxes)
    }
  }
});
test("I-191: the number in the middle of a town lantern stays free too (faces beside it lay against the 20)", () => {
  const P = art();
  for (const [n, lv] of [[5, 1], [12, 2], [28, 3], [120, 3]]) for (const side of ["b", "r", "l", "u"]) for (const N of [1, 2, 4, 9]) {
    const g = P.faceGeo(N, false), x = P.crowdOps(n, lv, Object.assign({ side }, people(g.faces, g.rest))), t = x.ops.find((o) => o.o === "t" && o.t === String(n)), gl = x.ops.find((o) => o.o === "g" && o.n === "people");
    const no = [gl.x, -8, t.x + String(n).length * t.px * 0.56, 8]; for (const q of x.parts) assert.ok(!hit(q.bb, no, -1), q.sel + " lies on the number " + n + ", side " + side + ", " + N + " friends");
  }
});
test("I-193, people-g: the faces touch the sign of their bar on every side: friends belong to their bar", () => {
  const P = art();
  for (const side of ["b", "r", "l", "u"]) for (const sh of side === "b" ? [0, 0.5, -0.5, 1, -1] : [0]) for (const n of [1, 2, 3, 4, 6]) for (const [R, rx] of [[16], [22, 22]]) {
    const near = Math.min(...Array.from(P.slots(n, side, R, sh, rx), (c) => Math.hypot(c[0], c[1]))) - R - 31 / 2; assert.ok(near < 0 && near > -10, side + sh + " " + n + ": " + near);
  }
});
test("live-c: the small blue dot on a number only when nothing else on the map shows me", () => {
  const P = art(), blue = (e) => P.barOps({ k: "pub", hot: true, p: { n: "9", m: true } }, "f", true, e).ops.filter((o) => o.o === "c" && o.r === 3.5 && o.fill === "#4AA3FF").length;
  assert.equal(blue({ noMe: true }), 0, "my face is on the map"); assert.equal(blue({}), 1, "no place, no check-in: the dot says that my drink is here");
});

/* ---------- where it stands: the real bars of Ludvika (the readers' picture: Lisa and Oskar stood at the roundabout) ---------- */
const BAR = { parma: [60.15124, 15.18797, "La Parma Pub & Restaurang"], pitch: [60.14997, 15.18679, "Pitchers"], lobby: [60.15098, 15.18663, "Lobbybaren (Grand Hotel Elektra)"], grek: [60.15205, 15.18059, "Grekiska Grill & Bar"] };
const BAR3 = (id) => ({ lat: BAR[id][0], lng: BAR[id][1] });
const ZK = (z) => (z >= 16 ? 1 : z >= 15 ? 0.875 + (z - 15) * 0.125 : 0.875);
function town(z, who, o = {}) {
  const { P, B } = bordet(o), k = ZK(z), mpp = 156543.03 * Math.cos(60.15 * Math.PI / 180) / 2 ** z; let pt = (b) => ({ x: 195 + (b.lng - 15.1874) * 111320 * Math.cos(60.15 * Math.PI / 180) / mpp, y: 420 - (b.lat - 60.1506) * 111320 / mpp });
  const fr = (names) => names.map((n, i) => (n === "Du" ? { key: "me", me: true, name: "Du", row: {} } : { key: n, name: n, fi: i, n: 2, row: {} }));
  if (o.places) { const f = pt; pt = (b) => { const q = o.places.find((x) => x.at && x.lat === b.lat && x.lng === b.lng); return q ? q.at : f(b); }; }
  if (o.tilt) { const f = pt; pt = (b) => ({ x: f(b).x, y: 420 + (f(b).y - 420) * 0.5 }); }   // a tilted map: the same streets are half as high
  const T = o.bars || BAR, list = Object.keys(T).map((id) => { const w = who[id] || [0, []]; return { c: { bar: { id, lat: T[id][0], lng: T[id][1] } }, s: { k: "pub", name: T[id][2], p: w[0] ? { n: String(w[0]), q: w[0] < 3 } : null }, row: fr(w[1]), full: true, pin: w[0] > 0, prio: w[0], n: w[0] }; });
  const groups = B.crowds ? B.crowds(list, z, { all: o.tilt ? 15.7 : 14.9, at: pt, step: (n) => (n >= 15 ? 3 : n >= 8 ? 2 : n >= 3 ? 1 : 0) }) : [];
  const out = B.layAll({ list, groups, z, k, mode: "f", hi: z >= 16, at: pt, far: () => false, wide: o.wide, me: o.me, best: (a, b) => b.prio - a.prio, ext: (x, sd, few) => B.extra(x.row, z, () => ({ k: "x" }), sd, few), faceOf: () => ({ k: "x" }), tone: () => "", badges: () => "" });
  const signs = list.filter((x) => !x.cg).map((x) => { const p = pt(x.c.bar); return { id: x.c.bar.id, b: [p.x - 16 * k, p.y - 16 * k, p.x + 16 * k, p.y + 16 * k] }; });
  return { out, signs, groups, k, pt, side: (id) => B.side(id), box: (o) => o.pl.boxes.map((b) => [b[0], b[1], b[2], b[3]]) };
}
const FRI = { parma: [16, ["Du", "Oskar", "Lisa", "Ida"]], pitch: [9, ["Maja"]], lobby: [4, []], grek: [2, []] }, TWO = { parma: [7, ["Lisa", "Oskar"]], pitch: [5, ["Du", "Ida"]], lobby: [3, []], grek: [1, []] };
test("people-g: in Ludvika the friends stand under the sign of their bar at zoom 15, 16, 17 and 18, never on the sign, the number or the name of an other bar", () => {
  for (const [nm, who] of [["friday", FRI], ["two and two", TWO]]) for (const z of [15, 15.5, 16, 16.6, 17, 18]) {
    const t = town(z, who), A = t.out[0], B2 = t.out[1]; assert.equal(t.side("parma") + t.side("pitch"), "bb", nm + " z" + z + ": one place for the faces, under the sign");
    for (const a of t.box(A)) for (const b of t.box(B2)) assert.ok(!hit(a, b, 1), nm + " z" + z + ": two bars with friends lie on each other " + a + " / " + b);
    for (const o of [A, B2]) for (const s of t.signs) if (s.id !== o.id) for (const b of t.box(o).slice(1)) assert.ok(!hit(b, s.b, 4), nm + " z" + z + ": " + o.id + " lies on the sign of " + s.id);
  }
});
test("I-191: friends in all three bars round the square, from zoom 14.6 to 18, flat and tilted: nobody lies on the sign, the number, the name or the friends of an other bar", () => {
  const FULL = { parma: [24, ["Ida", "Lisa", "Oskar", "Maja", "Elin", "Nisse"]], pitch: [12, ["Du", "Robban", "Sara"]], lobby: [4, ["Kim"]], grek: [2, []] };
  for (const tilt of [false, true]) for (const [nm, who] of [["friday", FRI], ["two and two", TWO], ["full", FULL]]) for (let z = 14.6; z <= 18; z += 0.1) {
    const t = town(z, who, { tilt }), at = nm + (tilt ? " tilted" : "") + " z" + z.toFixed(1) + ": ";
    for (const a of t.out) { assert.ok(a.pl.cost < 9, at + a.id + " lies on something: " + a.pl.cost);
      for (const b of t.out) if (a !== b) for (const p of a.pl.boxes) for (const q of b.pl.boxes) if (!p.small && !q.small) assert.ok(deep(p, q) < 1.6, at + a.id + " and " + b.id);
      for (const s of t.signs) if (s.id !== a.id) for (const p of a.pl.boxes) assert.ok(p.small || deep(p, s.b) < 1.6, at + a.id + " lies on the sign of " + s.id); }
  }
  const t = town(15, FULL); assert.equal(Array.from(t.groups, (g) => Array.from(g.mem, (x) => x.c.bar.id).sort().join()).join("|"), "lobby,parma", "31 px apart and friends in both: one lantern, until there is room for two rows"); assert.equal(town(15.8, FULL).groups.length, 0);
  assert.equal(town(15, FRI).groups.length, 0, "friends in only one of them: two signs");
});
test("I-191: a row with its name beside it is long: it does not lie on a sign 210 px away either (found with 120 random towns)", () => {
  const bars = { a: [60.1494931, 15.1870305, "Bishops Arms"], b: [60.1495426, 15.18955, "Pitchers"], c: [60.1489123, 15.1880908, "La Parma Pub & Restaurang"], d: [60.151975, 15.1840055, "Kvarnen"], e: [60.1514036, 15.1838239, "O'Learys"], f: [60.1505482, 15.1903584, "Lion Bar"], g: [60.1510778, 15.1896914, "Grekiska Grill & Bar"], h: [60.1505061, 15.1859475, "Harrys"] };
  const t = town(16, { a: [9, []], b: [10, []], c: [14, ["Sara", "Ida"]], d: [16, []], e: [18, []], f: [5, ["Oskar"]], g: [7, ["Maja", "Elin", "Nisse"]], h: [6, []] }, { bars });
  for (const o of t.out) for (const s of t.signs) if (s.id !== o.id && Math.hypot(mid(s.b)[0] - o.p.x, mid(s.b)[1] - o.p.y) > 60) for (const b of o.pl.boxes) assert.ok(b.small || deep(b, s.b) < 1.6, o.id + " lies on the sign of " + s.id);
});
test("no place goes away because of my friends: a restaurant right under the sign = the faces stand beside the sign; restaurants on all sides = they keep their one place", () => {
  const at = (dx, dy) => { const mpp = 156543.03 * Math.cos(60.15 * Math.PI / 180) / 2 ** 17; return { id: "r" + dx + dy, lat: BAR.grek[0] - dy * mpp / 111320, lng: BAR.grek[1] + dx * mpp / 111320 / Math.cos(60.15 * Math.PI / 180) }; }, G = { grek: [5, ["Lisa", "Oskar"]] };
  const t = town(17, G, { places: [at(0, 34)] }); assert.match(t.side("grek"), /[rl]/); assert.equal(town(17, G, { places: [] }).side("grek"), "b");
  assert.equal(town(17, G, { places: [at(0, 34), at(34, 0), at(-34, 0), at(0, -34)] }).side("grek"), "b");
  // beside the faces it keeps its icon (no cost); so near that only its point is free it is a small dot: the friends do not jump away for that
  const side = (x, y) => { const q = town(17, G, { places: [at(x, y)] }); return [q.side("grek"), +q.out[0].pl.cost.toFixed(2)]; }; const far = side(62, 20); assert.equal(far[0], "b"); assert.ok(far[1] < 0.1, "room for its icon: " + far[1]); const near = side(50, 26); assert.equal(near[0], "b"); assert.ok(near[1] > 0 && near[1] < 1.3, "a little cost: " + near[1]);
});
test("motion-a: the LIVE line and an open card are taken room: the friends of a bar close over the card stand where one sees them", () => {
  const y = 420 - (BAR.grek[0] - 60.1506) * 111320 / (156543.03 * Math.cos(60.15 * Math.PI / 180) / 2 ** 16), G = { grek: [5, ["Lisa", "Oskar", "Ida"]] };
  const free = town(16, G), card = town(16, G, { ui: [[-900, y + 24, 900, 2000]] }); assert.equal(free.side("grek"), "b"); assert.notEqual(card.side("grek"), "b");
  assert.ok(card.box(card.out[0]).filter((b) => b[3] - b[1] > 30).every((b) => b[3] <= y + 24), "every face is over the card");
});

/* ---------- my own face, and the straight line ---------- */
test("I-191: a person in the street may not cover any sign, number, name or face that the map draws (js/mypins.js asks for the list)", () => {
  const H = loadScript("js/glhit.js", { PN: {} }).PN.glhit, part = (sel, ...bb) => ({ sel, bb }), parts = { busy: { ll: [0, 0], sz: 1, lw: 60, lh: 18, lt: 20, im: { parts: [part(".bar-ico", -16, -16, 16, 16), part(".pill", 0, -26, 30, 0)] } }, away: { ll: [5, 5], sz: 1, im: { parts: [part(".bar-ico", -16, -16, 16, 16)] } }, hidden: { ll: [0, 0], sz: 1, im: { parts: [part(".bar-ico", -16, -16, 16, 16)] } } };
  const all = H.taken(parts, (id) => id !== "hidden", (l) => ({ x: l[0] * 1000, y: l[1] * 1000 }), 1), near = H.taken(parts, (id) => id !== "hidden", (l) => ({ x: l[0] * 1000, y: l[1] * 1000 }), 1, { x: 0, y: 0 });
  assert.equal(all.length, 4, "the sign, the number and the name of the busy bar, and the sign far away"); assert.deepEqual(Array.from(all[1]), [0, -26, 30, 0]); assert.deepEqual(Array.from(all[2]), [-30, 20, 30, 38]); assert.equal(near.length, 3);
});
test("people-b, polish-b: my face stands on its point; would it lie on a name or a friend there, it steps beside it (near, or a little farther), never on the next sign", () => {
  const H = loadScript("js/glhit.js", { PN: {} }).PN.glhit, p = { x: 100, y: 100 }, none = { getLayer: () => null }, mine = (sd) => { const d = H.ASIDE[sd]; return [100 + d[0] - 18, 100 + d[1] - 18, 100 + d[0] + 18, 100 + d[1] + 18]; };
  assert.equal(H.aside(none, p, p, 1, [], "n"), "", "nothing there: on the point");
  const sign = [84, 57, 116, 89], name = [40, 91, 160, 109], two = [40, 91, 160, 127];   // I stand on the name under a sign ("Grekiska Grill & Bar"; the pictures of 2 January: my face went up and hid the sign)
  for (const [nm, t] of [["one line", name], ["two lines", two]]) { const sd = H.aside(none, p, p, 1, [sign, t], "n"); assert.ok(sd, nm + ": not on the name"); for (const q of [sign, t]) assert.ok(deep(mine(sd), q) <= 2, nm + ": " + sd + " lies on " + q); }
  assert.equal(H.aside(none, p, p, 1, [name], "n"), "d"); assert.equal(H.aside(none, p, p, 1, [two, sign], "n"), "D", "a name of two lines: one step farther");
  const m = { getLayer: () => true, queryRenderedFeatures: (b) => (hit([b[0][0], b[0][1], b[1][0], b[1][1]], [70, 60, 160, 140]) && b[0][0] < 90 ? [1] : []) }; assert.equal(H.aside(m, p, p, 1, [], "n"), "r", "the map says where it has drawn a name");
  const P = art(), x = P.meOps({ img: {}, tag: "Du", at: H.ASIDE.r }); assert.deepEqual([x.x, x.y], Array.from(H.ASIDE.r), "the picture stands where the place finder says"); assert.ok(x.ops.some((o) => o.o === "c" && o.x === 0 && o.fill === "#4AA3FF"), "a small blue dot stays on the point"); assert.equal(P.meOps({ img: {}, tag: "Du" }).x, 0); assert.equal(P.meOps({ img: {} }).r, 18, "36 px, 44 in the beta");
});
test("people-b: my own face in the street is taken room: the names of my friends at the bar make room for it; a name beside the faces is not cut by the edge of the screen", () => {
  const G = { parma: [5, ["Lisa", "Oskar"]] }, t0 = town(17, G), o0 = t0.out[0], nm = o0.pl.boxes.find((b) => b.nm), me = { x: (nm[0] + nm[2]) / 2, y: (nm[1] + nm[3]) / 2 }, t = town(17, G, { me });
  assert.equal(o0.pl.ex.name.pos, "b"); for (const b of t.out[0].pl.boxes) assert.ok(b.small || deep([me.x - 19, me.y - 19, me.x + 19, me.y + 29], [b[0], b[1], b[2], b[3]]) < 1.6, "free of my face");
  const p = t0.pt(BAR3("parma")), place = (wide) => town(17, G, { places: [{ id: "r", lat: 0, lng: 0, at: { x: p.x, y: (nm[1] + nm[3]) / 2 } }], wide }).out[0];   // a restaurant where the name would stand
  assert.equal(place(0).pl.ex.name.pos, "r", "with room the name goes beside the faces"); const cut = place(Math.round(p.x + 62)); assert.ok(cut.pl.boxes.every((b) => b.small || b[2] <= p.x + 64), "at the edge of the screen it goes to the other side"); assert.notEqual(cut.pl.ex.name.pos, "r");
});
test("polish-b: no words on a line of less than 60 m ('Fågelvägen 30 m' covered a bar and a face)", () => {
  const made = []; function Group() {} Group.prototype = { initialize() {}, onAdd() {}, onRemove() {}, addLayer(l) { if (l.tx) made.push(l.tx); }, removeLayer() {} };
  const L = { LayerGroup: Object.assign(Group, { extend(o) { function C(...a) { this.initialize(...a); } C.prototype = Object.assign(Object.create(Group.prototype), o); return C; } }), polyline: () => ({ setLatLngs() {} }), latLng: (a) => ({ lat: a[0], lng: a[1] }), divIcon: (o) => o, marker: (q, o) => ({ tx: o.icon.html }) };
  const U = { haversine: (a, b, c, d) => Math.hypot((a - c) * 111320, (b - d) * 55000) }, A = loadScript("js/airline.js", { PN: {}, L, U }).PN.airline, m = { getSize: () => ({ x: 390, y: 844 }), on() {}, latLngToContainerPoint: (l) => ({ x: 195, y: 300 + (l.lat - 60) * 111320 * 3 }), containerPointToLatLng: () => ({}) };
  const draw = (metres) => { made.length = 0; const l = A([60, 15], [60 + metres / 111320, 15]); l._map = m; l.onAdd(m); return made.slice(); };
  assert.equal(draw(30).length, 0); assert.equal(draw(59).length, 0); assert.match(draw(78)[0] || "", /Fågelvägen 80 m/);
});

/* ---------- two proven faults (the bug hunt of 2 January, also in the live app) ---------- */
test("hunt-map3d-6: the switch 'Levande karta' tells the holiday signs, the ski tracks and the snow colours at once, off and on (not at the next full hour)", () => {
  const store = {}, localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } }, base = { localStorage, setInterval: () => 0, setTimeout: () => 0, clearTimeout() {}, CustomEvent: function () {} };
  const S = loadScript("js/seasonclock.js", Object.assign({}, base, { location: { hostname: "localhost", pathname: "/", search: "" }, document: { addEventListener() {}, dispatchEvent() {}, hidden: false, documentElement: { lang: "sv" } } })).PNSeason, seen = []; S.on(() => seen.push(S.alive()));
  const A = loadScript("js/alive.js", Object.assign({}, base, { PNSeason: S })).ALIVE; A.setOff(true); assert.deepEqual(seen, [false]); A.setOff(false); assert.deepEqual(seen, [false, true]); S.check(); assert.equal(seen.length, 2, "nothing new: nobody is called");
});
test("hunt-people-19: two friends with one name are two people: two faces at the bar, two in the number, and never the face of the other one", () => {
  const at = (m) => new Date(Date.UTC(2027, 0, 15, 20, m)).toISOString(), pinA = { id: 11, friend_name: "Erik", beer_count: 2, created_at: at(0) }, pinB = { id: 12, friend_name: "Erik", beer_count: 1, created_at: at(10) }, ci = { name: "Erik", is_friend: true, bar_id: "x", created_at: at(30) };
  const world = (n) => { const { P, B, PN } = bordet(), W = { PN, PNPINS: P, I18N: { lang: "sv" }, BARS: {}, AVATAR: { on: () => true, _caches: () => [{ n: { Erik: n, Lisa: 1 }, byName: { Erik: { a: { v: 1 }, seed: "e" }, Lisa: { a: { v: 2 }, seed: "l" } } }], svg: () => '<svg viewBox="0 0 1 1"></svg>' } }; return { W, B: loadScript("js/bordet.js", W).PN.bordet }; };
  const bar = (B, beers, cis) => Array.from(B.friends({ bar: { id: "x", lat: 60, lng: 15 }, beers, cis }), (f) => [f.b ? f.b.id : null, !!f.ci]).sort();
  const one = world(1).B, two = world(2), K = (B) => loadScript("js/mapart.js", { PN: { bordet: B }, document: { createElement: canvas, getElementById: () => null, addEventListener() {}, documentElement: { lang: "sv" } }, Path2D: function () {} }).PNCROWD;
  assert.deepEqual(bar(one, [pinA], [ci]), [[11, true]], "one Erik: his pin and his check-in are one face"); assert.equal(K(one).people([pinA], [ci]), 1);
  assert.deepEqual(bar(two.B, [pinA], [ci]), [[11, false], [null, true]].sort(), "two Eriks: one has a pin, the other one drives and is checked in"); assert.equal(K(two.B).people([pinA], [ci]), 2);
  const keys = Array.from(two.B.friends({ bar: { id: "x", lat: 60, lng: 15 }, beers: [pinA], cis: [ci] }), (f) => f.key); assert.equal(new Set(keys).size, 2, "each has his own key");
  assert.deepEqual(bar(two.B, [pinA, pinB], [ci]).map((x) => x[0]), [11, 12], "never three"); for (const B of [one, two.B]) assert.equal(K(B).people([pinA, pinB], [ci]), 2, "two pins are two people, also before the lists are there"); assert.equal(K(two.B).people([{ is_mine: true }, { is_mine: true }, {}], [{ is_mine: true }]), 2, "I am one");
  const A = (n) => { const w = world(n).W; loadScript("js/pnav.js", Object.assign(w, { document: { getElementById: () => ({}), addEventListener() {}, head: null, documentElement: { lang: "sv" } }, MutationObserver: function () { this.observe = () => {}; }, setTimeout: () => 0, clearTimeout() {} })); return loadScript("js/avpins.js", w).AVPINS; };
  assert.match(A(1).url(pinA), /^data:/); assert.equal(A(2).url(pinA), "", "whose face? The letter, never the wrong one"); assert.match(A(2).url({ friend_name: "Lisa" }), /^data:/);
  assert.equal(A(1).faces([pinA, pinB], 2).split("<img").length - 1, 2, "a group of two pins shows two faces");
});
