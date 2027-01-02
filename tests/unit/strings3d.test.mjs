// js/strings3d.js: the strings of light that hang between the houses (owner 2 Jan 2027, I-198: "they're laying on the ground ... Could we make them
// hang between the buildings with a curve?"). Real app code and the real houses of Ludvika, no browser. Pictures of the real map: see the ops repo.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadScript, DOCS } from "./load.mjs";

const D = Math.PI / 180, CIRC = 40075016.69, mx = (l) => l / 360 + 0.5, my = (l) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (l * D) / 2)) / (2 * Math.PI);
const O = [15.1868, 60.15], C = CIRC * Math.cos(O[1] * D), M = (p) => [(mx(p[0]) - mx(O[0])) * C, -(my(p[1]) - my(O[1])) * C];
const box = (r) => r.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [1e9, 1e9, -1e9, -1e9]), house = (r, h) => ({ r, h, b: box(r) });
const rect = (x0, y0, x1, y1, h) => house([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], h), hyp = Math.hypot;
const edge = (r, p) => { let b = 1e9; for (let i = 1; i < r.length; i++) { const a = r[i - 1], dx = r[i][0] - a[0], dy = r[i][1] - a[1], q = dx * dx + dy * dy, u = q ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / q)) : 0; b = Math.min(b, hyp(p[0] - a[0] - dx * u, p[1] - a[1] - dy * u)); } return b; };
const inside = (r, p) => { let c = false; for (let i = 1; i < r.length; i++) if ((r[i][1] > p[1]) !== (r[i - 1][1] > p[1]) && p[0] < ((r[i - 1][0] - r[i][0]) * (p[1] - r[i][1])) / (r[i - 1][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const len = (w) => hyp(w.a[0] - w.b[0], w.a[1] - w.b[1]), S = (extra) => loadScript("js/strings3d.js", Object.assign({ Math, Float32Array }, extra)).STRINGS3D, plan = (I) => S()._plan(Object.assign({ houses: [], roads: [], bars: [], tree: null, from: null }, I));
const low = (w) => { let z = 99; for (let t = 0; t <= 1; t += 0.05) z = Math.min(z, w.a[2] + (w.b[2] - w.a[2]) * t - w.sag * 4 * t * (1 - t)); return z; };
// Storgatan as the map tiles give it (OpenStreetMap): eight pieces, one of them two times
const STOR = [[[15.181974, 60.147086], [15.182789, 60.147698]], [[15.183781, 60.148453], [15.183256, 60.148045]], [[15.188593, 60.1521], [15.188679, 60.152175]], [[15.184962, 60.149366], [15.185981, 60.150143], [15.187048, 60.150912]], [[15.187048, 60.150912], [15.18811, 60.1517], [15.188679, 60.152175]],
  [[15.184962, 60.149366], [15.18398, 60.148597]], [[15.183781, 60.148453], [15.183256, 60.148045]], [[15.182419, 60.147423], [15.182789, 60.147698]]].map((l) => l.map(M));
const LUDVIKA = () => { const H = [], dir = path.join(DOCS, "buildings3d"); for (const f of fs.readdirSync(dir)) if (/^lm-3007_379\.json$/.test(f)) JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).features.forEach((x) => { const p = x.properties; H.push(house(x.geometry.coordinates[0].map(M), p.r === 1 || p.r === 2 ? p.h - 3.6 : p.r === 4 ? p.h - 1 : p.h)); }); return H; };

test("Ludvika: the wires go from wall to wall over Storgatan, 3.4 to 6.6 m up, never higher than the wall, never through a house", () => {
  const houses = LUDVIKA(), p = plan({ lines: STOR, houses }); assert.ok(p.wires.length >= 24 && p.wires.length <= 46, p.wires.length + " wires"); assert.ok(p.walls >= p.wires.length * 0.5, p.walls + " of " + p.wires.length + " from wall to wall");
  p.wires.forEach((w) => {
    [[w.a, w.pa], [w.b, w.pb]].forEach(([h, pole]) => { assert.ok(h[2] >= 3.4 && h[2] <= 6.61, "height " + h[2]); const near = houses.filter((o) => edge(o.r, h) < 0.3); if (pole) { assert.ok(!houses.some((o) => inside(o.r, h)), "no pole in a house"); return; } assert.ok(near.length, "a hook sits on a wall"); assert.ok(near.some((o) => h[2] <= o.h - 0.39), "not higher than the wall"); });
    assert.ok(len(w) > 5 && len(w) < 31, "length " + len(w)); assert.ok(w.sag >= 0.5 && low(w) >= 2.8, "a curve, and a bus can pass under it: " + low(w).toFixed(1));
    for (let t = 0.08; t < 0.93; t += 0.04) { const q = [w.a[0] + (w.b[0] - w.a[0]) * t, w.a[1] + (w.b[1] - w.a[1]) * t], z = w.a[2] + (w.b[2] - w.a[2]) * t - w.sag * 4 * t * (1 - t); assert.ok(!houses.some((o) => o.h > z && inside(o.r, q)), "no house in the way"); }
  });
});
test("the wires make a zigzag: each wire starts where the last one ends, and the hooks stand 18 to 30 m apart on the same side", () => {
  const p = plan({ lines: STOR, houses: LUDVIKA() }), k = (q) => q.map((v) => v.toFixed(2)).join(), at = {}; p.wires.forEach((w) => [w.a, w.b].forEach((h) => { at[k(h)] = (at[k(h)] || 0) + 1; }));
  assert.ok(Object.values(at).filter((n) => n === 2).length >= p.wires.length * 0.8, "most hooks hold two wires"); assert.ok(Object.values(at).every((n) => n <= 2));
  const q = plan({ lines: [[[0, 0], [300, 0]]], houses: [rect(-20, 7, 320, 20, 12), rect(-20, -20, 320, -7, 12)] }), up = q.wires.flatMap((w) => [w.a, w.b]).filter((h) => h[1] > 0).map((h) => h[0]).sort((a, b) => a - b).filter((x, i, l) => !i || x - l[i - 1] > 0.1);
  up.slice(1).forEach((x, i) => assert.ok(x - up[i] >= 18 && x - up[i] <= 30, "hooks " + (x - up[i]).toFixed(1) + " m apart")); assert.equal(q.poles.length, 0);
});
test("no houses are known: thin poles, 15 m apart over the street, at the part with the bars", () => {
  const p = plan({ lines: [[[0, 0], [900, 0]]], bars: [[400, 10], [430, -12], [470, 14]] }); assert.ok(p.wires.length >= 5, p.wires.length + " wires"); assert.equal(p.walls, 0); assert.ok(p.poles.length >= p.wires.length);
  p.poles.forEach((q) => { assert.ok(Math.abs(Math.abs(q.p[1]) - 7) < 1, "beside the street"); assert.ok(q.p[0] > 330 && q.p[0] < 540, "near the bars: " + q.p[0]); }); p.wires.forEach((w) => assert.ok(low(w) > 3.1));
});
test("one side open: wall on one side, poles on the other; a low house gets a pole in front of it, not a wire over its roof", () => {
  const p = plan({ lines: [[[0, 0], [200, 0]]], houses: [rect(0, 8, 200, 20, 9)] }); assert.ok(p.wires.length > 10 && p.wires.every((w) => !!w.pa !== !!w.pb)); p.poles.forEach((q) => assert.ok(q.p[1] < -4));
  const l = plan({ lines: [[[0, 0], [200, 0]]], houses: [rect(0, 5, 200, 15, 3), rect(0, -15, 200, -5, 3)] }); assert.ok(l.wires.length > 10); assert.equal(l.walls, 0, "3 m is too low for a hook"); l.poles.forEach((q) => { assert.ok(Math.abs(q.p[1]) < 5 && Math.abs(q.p[1]) > 3, "in front of the house: " + q.p[1]); assert.ok(q.p[2] < 5, "low houses, low poles"); });
});
test("a street with a square in the middle: both parts get wires, and nothing hangs over the square", () => {
  const houses = [rect(0, 7, 120, 20, 9), rect(0, -20, 120, -7, 9), rect(260, 7, 380, 20, 9), rect(260, -20, 380, -7, 9)], p = plan({ lines: [[[0, 0], [150, 0]], [[190, 30], [230, 12], [250, 0], [380, 0]]], houses }), x = p.wires.map((w) => (w.a[0] + w.b[0]) / 2);
  assert.ok(x.filter((v) => v < 125).length >= 6 && x.filter((v) => v > 255).length >= 6, x.map(Math.round).join()); assert.ok(!x.some((v) => v > 150 && v < 235));
});
test("a side street: no pole stands on the road, the wire goes over it or stops", () => {
  const houses = [rect(0, 7, 90, 20, 9), rect(110, 7, 200, 20, 9), rect(0, -20, 200, -7, 9)], road = [[100, 0], [100, 60]], p = plan({ lines: [[[0, 0], [200, 0]]], houses, roads: [road] });
  assert.ok(p.wires.length > 10); p.poles.forEach((q) => assert.ok(edge(road, q.p) >= 4.5, "pole " + q.p)); p.wires.forEach((w) => assert.ok(len(w) < 31));
});
test("a wide avenue (44 m, two lanes): from wall to wall, higher up; the second lane gives no second row", () => {
  const houses = [rect(0, 30, 400, 45, 18), rect(0, -29, 400, -14, 18)], p = plan({ lines: [[[0, 0], [400, 0]], [[0, 12], [400, 12]]], houses }); assert.ok(p.wires.length >= 10 && p.wires.length <= 30, p.wires.length + " wires"); assert.equal(p.walls, p.wires.length);
  p.wires.forEach((w) => { assert.ok(w.a[2] > 7 && w.a[2] < 11); assert.ok(low(w) > 4.5); });
});
test("the pieces of the map tiles become one line: cut pieces, the same piece two times, pieces that overlap", () => {
  const J = S()._join, l = J([[[0, 0], [100, 0]], [[90, 0], [210, 3]], [[0, 0], [100, 0]], [[330, 6], [205, 3]]]); assert.equal(l.length, 1); const x = l[0].map((p) => p[0]); assert.ok(Math.min(...x) === 0 && Math.max(...x) === 330);
  assert.equal(J([[[0, 0], [100, 0]], [[0, 200], [100, 200]]]).length, 2, "two streets with the same name stay two");
});
test("a part of the avenue that the map data leaves out: the line goes on when the next piece lies straight ahead, not round a corner; no wire lies over a wire of an other part", () => {
  const J = S()._join; assert.equal(J([[[0, 0], [200, 0]], [[310, 3], [520, 5]]]).length, 1); assert.equal(J([[[0, 0], [200, 0]], [[310, 60], [520, 60]]]).length, 2, "beside the line"); assert.equal(J([[[0, 0], [200, 0]], [[420, 0], [620, 0]]]).length, 2, "too far");
  const houses = [rect(0, 30, 400, 45, 18), rect(0, -30, 400, -14, 18)], p = plan({ lines: [[[0, 0], [400, 0]], [[100, 19.5], [300, 19.5]]], houses }), m = p.wires.map((w) => [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2]); let close = 0; m.forEach((a, i) => m.forEach((b, j) => { if (j > i && hyp(a[0] - b[0], a[1] - b[1]) < 9) close++; })); assert.ok(p.wires.length >= 10); assert.equal(close, 0);
});
test("no pole stands in the middle of a crossing with a wide road", () => {
  const houses = [rect(0, 7, 80, 20, 9), rect(120, 7, 200, 20, 9), rect(0, -20, 80, -7, 9), rect(120, -20, 200, -7, 9)], road = [[100, -60], [100, 60]]; plan({ lines: [[[0, 0], [200, 0]]], houses, roads: [road], big: [road] }).poles.forEach((q) => assert.ok(edge(road, q.p) >= 9, "pole " + q.p));
});
test("nothing hangs in the Christmas tree, and where a better street goes the lights of the other one stop", () => {
  const houses = [rect(0, 9, 300, 20, 9), rect(0, -20, 300, -9, 9)], tree = [150, 0], d = (w, q) => edge([w.a, w.b], q);
  plan({ lines: [[[0, 0], [300, 0]]], houses, tree }).wires.forEach((w) => assert.ok(d(w, tree) >= 5));
  plan({ lines: [[[0, 0], [300, 0]]], houses, cross: [[[150, -100], [150, 100]]] }).wires.forEach((w) => assert.ok(Math.abs((w.a[0] + w.b[0]) / 2 - 150) >= 13));
});
test("more map comes: the wires stay where they are, and the street goes on", () => {
  const houses = LUDVIKA(), a = plan({ lines: [STOR[3], STOR[4]], houses }), b = plan({ lines: STOR, houses, from: a.from }), k = (w) => [w.a[0], w.a[1], w.b[0], w.b[1]].map((v) => v.toFixed(1)).join(), B = b.wires.map(k);
  assert.ok(b.wires.length > a.wires.length); assert.ok(a.wires.filter((w) => B.includes(k(w))).length >= a.wires.length * 0.8, "the same wires as before");
});

/* ---------- life: a flat fake map and a fake graphics card that counts ---------- */
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), FEATS = () => JSON.parse(fs.readFileSync(path.join(DOCS, "buildings3d/lm-3007_379.json"), "utf8")).features;
const LINES = [[[15.184962, 60.149366], [15.185981, 60.150143], [15.187048, 60.150912]], [[15.187048, 60.150912], [15.18811, 60.1517], [15.188679, 60.152175]], [[15.184962, 60.149366], [15.18398, 60.148597]]];
function start(o = {}) {
  const draws = [], gl = new Proxy({ drawingBufferWidth: 780, drawingBufferHeight: 1688 }, { get: (t, k) => (k in t ? t[k] : k === "isContextLost" ? () => false : k === "drawArraysInstanced" ? (...a) => draws.push(a) : k === "getShaderParameter" ? () => true : k === "getProgramParameter" ? () => 0 : /^[A-Z_0-9]+$/.test(String(k)) ? 1 : () => ({})) });
  const layers = {}, ev = {}, src = { "olnu-houses": { _data: { features: o.feats || FEATS() } } }, clicks = [], cards = []; let clock = 1000;
  const m = { layers, ev, src, painted: 0, moved: 0, style: { _order: [] }, zoom: 16, pitch: 0, getZoom: () => m.zoom, getPitch: () => m.pitch, getBearing: () => 0, getCenter: () => ({ lng: 15.1865, lat: 60.1502 }), getContainer: () => ({ clientWidth: 390, clientHeight: 844 }), getSource: (id) => src[id],
    getLayer: (id) => layers[id], addLayer(l) { layers[l.id] = l; m.style._order.push(l.id); }, removeLayer(id) { delete layers[id]; }, moveLayer(id) { m.moved++; m.style._order = m.style._order.filter((x) => x !== id).concat(id); }, on(e, f) { (ev[e] = ev[e] || []).push(f); }, fire(e) { (ev[e] || []).forEach((f) => f()); }, triggerRepaint() { m.painted++; }, isMoving: () => false };
  const kit = Object.assign({}, loadScript("js/trees3d.js", { Math, Float32Array }).TREES3D.kit, { map: () => m, std: () => true });
  const w = loadScript("js/strings3d.js", { Math, Float32Array, Date, setTimeout, clearTimeout, TREES3D: { kit }, performance: { now: () => clock }, BASEMAP: { current: () => "mb-night" }, PNSeason: { reduced: () => !!o.reduced }, PNHoliday: { tap: (k) => cards.push(k) } });
  w.STRINGS3D.init({ map: { on: (e, f) => clicks.push(f) } });
  const street = (x) => Object.assign({ key: "Storgatan0", lines: LINES, roads: [], bars: [], tree: null, lanterns: false, tiles: () => [] }, x);
  const frame = () => { draws.length = 0; const a = m.painted; layers["olnu-strings"].render(gl, kit ? matrix(m) : null); return { draws: draws.slice(), again: m.painted > a }; };
  return { w, m, S3: w.STRINGS3D, street, frame, tick: (ms) => { clock += ms; }, clicks, cards, draws };
}
// the matrix that mapbox-gl gives a custom layer for a flat view: mercator 0-1 -> clip
function matrix(m) { const W = 512 * 2 ** m.zoom, c = m.getCenter(), x = mx(c.lng), y = my(c.lat); return [2 * W / 390, 0, 0, 0, 0, -2 * W / 844, 0, 0, 0, 0, 0.001, 0, -x * 2 * W / 390, y * 2 * W / 844, 0, 1]; }

test("drawing: one layer under the bars with the depth of the houses, 2 draw calls, little data; the street lights up once, then no repaint", async () => {
  const { m, S3, street, frame, tick } = start(); S3.show([street()]); await wait(60); const l = m.layers["olnu-strings"], s = S3._state(); assert.ok(l && l.type === "custom" && l.renderingMode === "3d" && l.slot === "middle");
  assert.ok(s.on && s.wires > 20 && s.walls > s.wires / 2 && s.bytes < 60000 && s.err === "", JSON.stringify(s)); let f = frame(); assert.equal(f.draws.length, 2); assert.deepEqual(f.draws.map((d) => d[3]), [s.wires + s.poles, s.wires]); assert.ok(f.draws.reduce((n, d) => n + d[2] / 3 * d[3], 0) < 12000, "triangles"); assert.ok(f.again, "it lights up");
  tick(800); assert.ok(frame().again); tick(900); assert.ok(!frame().again, "1.6 s later it is lit"); tick(5000); assert.ok(!frame().again && frame().draws.length === 2, "still: no repaint");
  S3.hide(); S3.show([street()]); await wait(60); assert.ok(!frame().again, "once in a visit: off and on again gives no second show");
  m.zoom = 14.5; assert.equal(frame().draws.length, 0, "not from far away"); m.zoom = 16; S3.hide(); assert.equal(frame().draws.length, 0, "the season is over"); assert.equal(S3._state().on, false);
});
test("reduced motion: the lights are on at once", async () => { const { S3, street, frame } = start({ reduced: true }); S3.show([street()]); await wait(60); assert.ok(!frame().again); });
test("no work while nothing changes, and a worse look at the town never takes wires away", async () => {
  const { m, S3, street } = start(); S3.show([street()]); await wait(60); const a = S3._state(); for (let i = 0; i < 4; i++) { S3.show([street()]); await wait(25); } assert.equal(S3._state().plans, a.plans, "the same street is not planned again");
  m.src["olnu-houses"]._data = { features: FEATS() }; m.fire("idle"); await wait(120); assert.equal(S3._state().plans, a.plans, "the same houses came again"); m.src["olnu-houses"]._data = { features: [] }; m.fire("idle"); await wait(120); assert.equal(S3._state().wires, a.wires, "the house files went away: the wires stay");
});
test("the houses come later than the streets: no poles that turn into walls", async () => {
  const { m, S3, street, tick } = start({ feats: [] }); S3.show([street()]); await wait(80); assert.equal(S3._state().on, false, "it waits"); m.src["olnu-houses"]._data = { features: FEATS() }; tick(1000); await wait(1000); const s = S3._state(); assert.ok(s.on && s.walls > 10, JSON.stringify(s));
});
test("Mapbox's own houses are used where we have none; a house of 3 m gets a pole", async () => {
  const H = FEATS().map((f) => ({ geometry: f.geometry, properties: { height: 12, min_height: 0, underground: "false" } })), a = start({ feats: [] }); a.S3.show([a.street({ tiles: (l) => (l === "building" ? H : []) })]); await wait(80); assert.equal(a.S3._state().on, false, "ours may still come"); for (let i = 0; i < 2; i++) { a.tick(900); await wait(930); } assert.ok(a.S3._state().walls > 10); assert.match(a.S3._state().streets[0], /mapbox$/);
  const L3 = H.map((f) => ({ geometry: f.geometry, properties: { height: 3 } })), b = start({ feats: [] }); b.S3.show([b.street({ tiles: () => L3 })]); await wait(80); for (let i = 0; i < 2; i++) { b.tick(900); await wait(930); } assert.equal(b.S3._state().walls, 0); assert.ok(b.S3._state().poles > 10);
});
test("our houses come after the ones of Mapbox: the wires go to the real walls at once, also when the map never gets idle", async () => {
  const L3 = FEATS().map((f) => ({ geometry: f.geometry, properties: { height: 3 } })), { m, S3, street, tick } = start({ feats: [] }); S3.show([street({ tiles: () => L3 })]); await wait(60); for (let i = 0; i < 2; i++) { tick(900); await wait(930); } assert.equal(S3._state().walls, 0);
  m.src["olnu-houses"]._data = { features: FEATS() }; (m.ev.sourcedata || []).forEach((f) => f({ sourceId: "olnu-houses", isSourceLoaded: true })); await wait(150); assert.ok(S3._state().walls > 10, JSON.stringify(S3._state()));
});
test("the house of a bar counts, also when it stands only in the source of the bars; the warm part of a house hangs as high as the house", async () => {
  const c = (f) => { const b = box(f.geometry.coordinates[0]); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }, all = start(); all.S3.show([all.street()]); await wait(60); const w = all.S3._now().wires.find((x) => !x.pa && !x.pb), deg = (p) => [(all.S3._now().O[0] + p[0] / all.S3._now().C - 0.5) * 360, 0], lng = deg(w.a)[0];
  const H = FEATS(), M0 = H.map((f) => f.geometry.coordinates[0].map(M)), hook = M([lng, 60.15]), y = w.a[1] + (-(my(60.1502) - my(O[1])) * C), k = M0.reduce((b, r, i) => { const d = edge(r, [hook[0], y]); return d < b.d ? { d, i } : b; }, { d: 9 }).i, f = H[k]; assert.ok(f, "the house of the first hook");
  const bars = (p) => ({ _data: { features: [{ geometry: f.geometry, properties: p }, { geometry: { type: "Point", coordinates: c(f) }, properties: { k: "glow" } }] } }), rest = H.filter((x) => x !== f), at = (S) => { const q = S.S3._now().wires; return q.some((x) => [[x.a, x.pa], [x.b, x.pb]].some(([p, pole]) => !pole && hyp(p[0] - w.a[0], p[1] - w.a[1]) < 1)); };
  const none = start({ feats: rest }); none.S3.show([none.street()]); await wait(60); assert.ok(!at(none), "without the house: no hook there");
  for (const p of [{ k: "house", h: 9 }, { k: "bar", h: 13 }]) { const s = start({ feats: rest }); s.m.src["olnu-bars3d"] = bars(p); s.S3.show([s.street()]); await wait(60); assert.ok(at(s), "a hook on the house of the bar: " + p.k); }
  const warm = start(); warm.m.src["olnu-bars3d"] = bars({ k: "bar", h: 5 }); warm.S3.show([warm.street()]); await wait(60); assert.deepEqual(JSON.stringify(warm.S3._now().wires), JSON.stringify(all.S3._now().wires), "the warm part takes nothing away");
});
test("our files fill only the gaps (satellite map, edge of our area): Mapbox's houses and ours count together", async () => {
  const F = FEATS(), ours = F.filter((f) => LINES.some((l) => edge(l.map(M), M(f.geometry.coordinates[0][0])) < 15)).slice(0, 8), T = F.map((f) => ({ geometry: f.geometry, properties: { height: 12 } })), a = start({ feats: ours }); a.S3.show([a.street({ tiles: (l) => (l === "building" ? T : []) })]); await wait(60); for (let i = 0; i < 2; i++) { a.tick(900); await wait(930); }
  const s = a.S3._state(); assert.match(s.streets[0], /mapbox$/); assert.ok(s.walls > 10 && s.walls > s.poles, JSON.stringify(s));
});
test("where Mapbox's own houses stand, the lights are drawn after them in the tilted view: a wall does not paint over the end of a wire", async () => {
  const T = FEATS().map((f) => ({ geometry: f.geometry, properties: { height: 12 } })), a = start({ feats: [] }), slot = () => a.m.layers["olnu-strings"].slot; let sets = 0; a.m.setSlot = (id, s) => { sets++; a.m.layers[id].slot = s; }; a.S3.show([a.street({ tiles: (l) => (l === "building" ? T : []) })]); await wait(60); for (let i = 0; i < 2; i++) { a.tick(900); await wait(930); }
  assert.ok(a.S3._state().on); assert.equal(slot(), "middle", "flat: the names of the streets stay above the lights"); a.m.pitch = 50; a.m.fire("pitch"); assert.equal(slot(), "top"); a.m.pitch = 55; a.m.fire("pitch"); assert.equal(sets, 1, "once, not in each frame"); a.m.pitch = 0; a.m.fire("pitch"); assert.equal(slot(), "middle");
  const b = start(); b.m.setSlot = a.m.setSlot; b.S3.show([b.street()]); await wait(60); b.m.pitch = 50; b.m.fire("pitch"); assert.equal(b.m.layers["olnu-strings"].slot, "middle", "our own houses stand in the same slot");
});
test("a street is planned when one sees it from near by, and no more than 12 streets stay", async () => {
  const { m, S3, street } = start(), box = (x, y, d) => () => ({ getWest: () => x - d, getEast: () => x + d, getSouth: () => y - d / 2, getNorth: () => y + d / 2 }); m.getBounds = box(15.3, 60.15, 0.01); S3.show([street()]); await wait(60); assert.equal(S3._state().plans, 0, "far away"); m.getBounds = box(15.1868, 60.1504, 0.01); m.zoom = 13.5; S3.show([street()]); await wait(60); assert.equal(S3._state().plans, 0, "too high up");
  m.zoom = 16; m.fire("idle"); await wait(120); assert.ok(S3._state().wires > 20, "now one sees it"); for (let i = 1; i < 16; i++) { S3.show([street({ key: "S" + i })]); await wait(25); } assert.ok(S3._state().streets.length <= 12 && S3._state().bytes < 60000, String(S3._state().streets.length));
});
test("the layer stays the last one in its slot: houses or trees that come later do not hide the lights", async () => {
  const { m, S3, street } = start(); S3.show([street()]); await wait(60); m.addLayer({ id: "olnu-trees", slot: "middle" }); m.fire("idle"); assert.equal(m.style._order.at(-1), "olnu-strings"); const n = m.moved; m.fire("idle"); assert.equal(m.moved, n, "not moved again");
});
test("Lunar New Year: lanterns on the same wires; a tap on one opens the card once, and not from above", async () => {
  const { m, S3, street, frame, clicks, cards } = start({ reduced: true }); S3.show([street({ lanterns: true })]); await wait(60); assert.ok(S3._state().lanterns); frame(); const w = S3._now().wires[10], W = 512 * 2 ** m.zoom / (CIRC * Math.cos(60.1502 * D)), p = [(w.a[0] + w.b[0]) / 2 * W + 195, 422 - (w.a[1] + w.b[1]) / 2 * W], e = () => ({ originalEvent: {}, containerPoint: { x: p[0], y: p[1] } });
  clicks[0](e()); assert.equal(cards.length, 0, "flat map: no lanterns, no card"); m.pitch = 40; frame(); const used = e(); used.originalEvent._olnuGl = 1; clicks[0](used); assert.equal(cards.length, 0, "a bar took this tap"); const q = e(); clicks[0](q); assert.deepEqual(cards, ["lanterns"]); assert.equal(q.originalEvent._olnuGl, 1); clicks[0](e()); assert.equal(cards.length, 1, "one text");
  const far = () => { const d = S3._now().data, n = S3._state().wires, k = []; for (let i = 0; i < n; i++) k.push(d[i * 10 + 1] + d[i * 10 + 5]); return k.every((v, i) => !i || v <= k[i - 1] + 1e-3); }; frame(); assert.ok(far(), "the far wires are drawn first: a lantern hides the lights behind it");
  const at = S3.where(); assert.ok(Math.abs(at[0] - 15.1865) < 0.004 && Math.abs(at[1] - 60.1505) < 0.003, "Visa på kartan: " + at); S3.show([street()]); await wait(60); assert.ok(!S3._state().lanterns && S3._state().on, "the next season: bulbs again");
});

/* ---------- which streets (js/seasonmap.js) ---------- */
test("the shopping street: bars, restaurants and cafés count, a tram stop never, a piece that comes from two tiles counts once; the back street of an avenue gets no lights of its own", () => {
  const w = loadScript("js/seasonmap.js", { Math, PNSeason: { now: () => ({}), on() {} } }), kx = 111320 * Math.cos(60 * D), L = (name, cls, pts, type) => ({ properties: { name, class: cls, type }, geometry: { type: "LineString", coordinates: pts.map((p) => [15 + p[0] / kx, 60 + p[1] / 110540]) } }), at = (x, y, id) => [15 + x / kx, 60 + y / 110540, id];
  const bars = [at(50, 8, "b1"), at(150, 8, "b2")], eat = [20, 60, 90, 120, 170, 210].map((x, i) => at(x, -9, "e" + i)).concat([at(20, 420, "f1")]), ave = L("Storgatan", "street", [[0, 0], [300, 0]]), back = L("Bakgatan", "street", [[0, 35], [300, 35]]), far = L("Långa vägen", "street", [[0, 400], [900, 400]]), stop = L("A", "pedestrian", [[0, 3], [60, 3]], "platform");
  const one = w.PNSeasonMap._streets([far, back, stop, stop, stop, ave], bars, eat), two = w.PNSeasonMap._streets([far, back, stop, ave, ave, ave], bars, eat); assert.equal(one[0].name, "Storgatan"); assert.ok(!one.some((o) => o.name === "A")); assert.equal(Math.round(one[0].score), Math.round(two[0].score)); assert.equal(one[0].score > 250, true);
  const st = one[0]; st.key = "x"; assert.deepEqual([...w.PNSeasonMap._sides(one, st)].map((o) => o.name), [], "Bakgatan has only the bars of Storgatan");
});
test("one street has one key, as the shopping street and as the second one, and when it is read again: never two strings of light, one over the other", () => {
  const w = loadScript("js/seasonmap.js", { Math, PNSeason: { now: () => ({}), on() {} } }).PNSeasonMap, kx = 111320 * Math.cos(57.7 * D), L = (name, pts) => ({ properties: { name, class: "street" }, geometry: { type: "LineString", coordinates: pts.map((p) => [12 + p[0] / kx, 57.7 + p[1] / 110540]) } }), at = (x, y, id) => [12 + x / kx, 57.7 + y / 110540, id];
  const ave = L("Avenyn", [[0, 0], [0, 600]]), king = L("Kungsgatan", [[-300, 900], [300, 900]]), many = (n, f) => Array.from({ length: n }, (_, i) => f(i)), B1 = many(12, (i) => at(8, 40 + i * 40, "a" + i)).concat(many(9, (i) => at(-250 + i * 50, 908, "k" + i))), B2 = B1.slice(0, 9).concat(many(14, (i) => at(-280 + i * 40, 892, "q" + i)), B1.slice(12));
  const see = (bars, C) => { const all = w._streets([ave, king], bars, []), st = w._shop(all[0], C); return [st].concat([...w._sides(all, st)]).map((o) => [o.name, o.key]); }, a = see(B1, [12, 57.7027]), b = see(B2, [12, 57.7081]), c = see(B1, [12, 57.7027]);
  assert.deepEqual(a.map((o) => o[0]), ["Avenyn", "Kungsgatan"]); assert.deepEqual(b.map((o) => o[0]), ["Kungsgatan", "Avenyn"]); const key = (l, n) => l.filter((o) => o[0] === n)[0][1]; ["Avenyn", "Kungsgatan"].forEach((n) => { assert.equal(key(a, n), key(b, n)); assert.equal(key(a, n), key(c, n)); }); assert.notEqual(key(a, "Avenyn"), key(a, "Kungsgatan"));
});
test("the life is round a square: the tree can stand there, the lights hang in the best street beside it, never over the square", () => {
  const w = loadScript("js/seasonmap.js", { Math, PNSeason: { now: () => ({}), on() {} } }).PNSeasonMap, kx = 111320 * Math.cos(59.9 * D), L = (name, cls, pts) => ({ properties: { name, class: cls }, geometry: { type: "LineString", coordinates: pts.map((p) => [16 + p[0] / kx, 59.9 + p[1] / 110540]) } }), at = (x, y, id) => [16 + x / kx, 59.9 + y / 110540, id];
  const all = w._streets([L("Stora torget", "pedestrian", [[0, 0], [70, 0], [70, 60], [0, 60], [0, 0]]), L("Norrbygatan", "pedestrian", [[70, 30], [260, 30]]), L("Lilla Torg", "pedestrian", [[300, 0], [340, 0], [340, 40], [300, 40], [300, 0]]), L("Ekgatan", "street", [[-900, 0], [-400, 0]])], [at(10, 5, "b1")], [at(60, 8, "e1"), at(20, 52, "e2"), at(330, 5, "e3"), at(310, 30, "e4")]);
  assert.equal(all[0].name, "Stora torget"); const st = w._shop(all[0], [16, 59.9]), names = [...w._sides(all, st)].map((o) => o.name); assert.equal(names[0], "Norrbygatan"); assert.ok(!names.some((n) => /torg/i.test(n)), String(names));
});
test("the best street: a long footpath between homes, a road with much traffic and a road that is only long do not win; in a village the old name decides", () => {
  const S = () => loadScript("js/seasonmap.js", { Math, PNSeason: { now: () => ({}), on() {} } }).PNSeasonMap, kx = 111320 * Math.cos(60 * D), L = (name, cls, y, n) => ({ properties: { name, class: cls }, geometry: { type: "LineString", coordinates: [[15, 60 + y / 110540], [15 + n / kx, 60 + y / 110540]] } }), at = (x, y, id) => [15 + x / kx, 60 + y / 110540, id], first = (roads, bars, eat) => S()._streets(roads, bars, eat)[0].name;
  assert.equal(first([L("Myntvägen", "pedestrian", 0, 700), L("Västra Långgatan", "street", 400, 500)], [at(50, 405, "b1")], [at(90, 405, "e1"), at(130, 395, "e2")]), "Västra Långgatan");
  const row = (y, n, k) => Array.from({ length: n }, (_, i) => at(20 + i * 40, y + 5, k + i)); assert.equal(first([L("Sveavägen", "secondary", 0, 900), L("Nybrogatan", "street", 400, 600)], row(0, 8, "a"), row(400, 14, "c")), "Nybrogatan"); assert.equal(first([L("Ekstigen", "street", 0, 900), L("Kyrkogatan", "street", 400, 300)], [], []), "Kyrkogatan"); assert.equal(first([L("Karl Johans gate", "pedestrian", 0, 700), L("Torggata", "pedestrian", 400, 500)], [], []), "Karl Johans gate", "no place is known: the longest pedestrian street");
});
