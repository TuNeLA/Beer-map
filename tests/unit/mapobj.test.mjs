// js/mapobj.js: every 3D sign on the map (owner 1 Jan 2027: "Maybe have some 2027 3D things on the map"): the place rules, drawing,
// motion, taps, lanterns, the mirror ball, cars, and the data files. Runs in about a second on a fake map, no browser. Which sign is
// on which day is the table of js/seasoncal.js (tests/unit/seasoncal.test.mjs); the real map: tests/e2e/mapobj-map-pw.js.
import fs from "node:fs"; import vm from "node:vm"; import test from "node:test"; import assert from "node:assert"; import { createRequire } from "node:module"; import { loadScript, DOCS } from "./load.mjs";
const src = fs.readFileSync(DOCS + "/js/mapobj.js", "utf8"), DATA = DOCS + "/season", CAL = loadScript("js/seasoncal.js").PNCal, ENV = CAL.me("Europe/Stockholm", ["sv"]), two2 = (n) => String(n).padStart(2, "0");
// a lake west of five bars, cut in two tiles that overlap (as querySourceFeatures gives it)
const LX = 111320 * Math.cos(60.15 * Math.PI / 180), box4 = (x0, y0, x1, y1) => ({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(([x, y]) => [15.18679 + x / LX, 60.14997 + y / 111400])] } }), water = [box4(-2000, 200, -700, 1500), box4(-720, 200, -290, 1500)];
// each check runs at once (the fake world moves on); node:test reports the results
const ok = (n, f) => { let err = null; try { f(); } catch (e) { err = e; } test(n, () => { if (err) throw err; }); };
function world(o = {}) {
  let T = 0, timers = [], rafs = [], id = 0; const ev = {}, mapEv = {}, toasts = [], cards = [], subs = [], paint = [], added = [];
  const S = { p: o.p || { y: 2027, mo: 1, d: 6, h: 20 }, red: !!o.red, off: false, alive: true, store: !!o.store };
  const m = { z: o.z || 13, S: {}, L: {}, hit: null, style: { getFragmentStyle: () => ({ _layers: { water: { source: "c", sourceLayer: "water" } }, querySourceFeatures: (s, q) => q.sourceLayer === "water" ? (o.water || water) : (o.parks || []) }) }, getZoom: () => m.z, isMoving: () => false, getCenter: () => ({ lat: 60.1496, lng: 15.1878 }), on: (e, f) => (ev[e] = ev[e] || []).push(f),
    getSource: (i) => m.S[i], addSource: (i, q) => { assert(!m.S[i], "source twice " + i); added.push(i); m.S[i] = { _data: q.data, n: 0, setData(d) { this._data = d; this.n++; } }; }, removeSource: (i) => { assert(!Object.values(m.L).some((l) => l.source === i), "source removed before its layer"); delete m.S[i]; }, getLayer: (i) => m.L[i], addLayer: (l) => { assert(!m.L[l.id], "layer twice " + l.id); m.L[l.id] = JSON.parse(JSON.stringify(l)); }, removeLayer: (i) => { assert(m.L[i]); delete m.L[i]; },
    setPaintProperty: (l, k, v) => { assert(m.L[l], "paint on a missing layer " + l); paint.push([T, l, k, v]); m.L[l].paint[k] = v; }, project: () => ({ x: 9, y: 9 }), queryRenderedFeatures: (b, q) => m.hit && q.layers.includes("pn-o-" + m.hit) ? [{ properties: { o: m.hit } }] : [] };
  const B = [[15.18679, 60.14997], [15.18663, 60.15098], [15.18797, 60.15124], [15.18059, 60.15205], [15.18507, 60.15038]].map((p, i) => ({ id: i, lng: p[0], lat: p[1] }));
  const w = { document: { hidden: false }, Promise, console, performance: { now: () => T }, requestAnimationFrame: (f) => { rafs.push({ id: ++id, f }); return id; }, cancelAnimationFrame: (i) => { rafs = rafs.filter((r) => r.id !== i); }, setTimeout: (f, d) => { timers.push({ id: ++id, f, at: T + (d || 0) }); return id; }, clearTimeout: (i) => { timers = timers.filter((t) => t.id !== i); }, setInterval: (f, d) => { timers.push({ id: ++id, f, at: T + d, every: d }); return id; }, clearInterval: (i) => { timers = timers.filter((t) => t.id !== i); },
    fetch: async (u) => { const f = DATA + "/" + u.replace("./season/", ""); return { ok: fs.existsSync(f), json: async () => JSON.parse(fs.readFileSync(f, "utf8")) }; }, BARS: { inBounds: (b) => B.filter((x) => b.contains(x)) }, BASEMAP: { isMapbox: () => true, mapbox: () => ({ getMapboxMap: () => m }) }, I18N: { lang: "sv" },
    PNSeason: { off: () => S.off, alive: () => S.alive, reduced: () => S.red, light: () => false, store: () => S.store, on: (f) => subs.push(f), clock: () => 0, now: () => Object.assign(CAL.at(CAL.msOf(`${S.p.y}-${two2(S.p.mo)}-${two2(S.p.d)}T${two2(S.p.h)}:00`, ENV.tz), ENV), { env: ENV }) },
    PNCal: CAL, PNHoliday: { tap: (id) => cards.push(id), piece: (k) => { cards.push("piece:" + k); return true; } } };
  w.window = w; vm.runInNewContext(src, Object.assign(w, { Math, Date, Object, Uint8Array, Int32Array, String, JSON, parseInt, Error }));
  const step = async (ms) => { const end = T + ms; while (T < end) { T += 16; const r = rafs; rafs = []; r.forEach((q) => q.f(T)); for (const t of [...timers]) if (timers.includes(t) && t.at <= T) { if (t.every) t.at += t.every; else timers = timers.filter((x) => x !== t); t.f(); } for (let i = 0; i < 6; i++) await null; } };
  const settle = async (ms = 2500) => { await new Promise((r) => setTimeout(r, 15)); await step(ms); await new Promise((r) => setTimeout(r, 15)); await step(ms); };
  return { w, m, S, O: w.PNMapObj, ev, mapEv, toasts, cards, subs, paint, added, step, settle, init: async () => { w.PNMapObj.init({ map: { on: (e, f) => { mapEv[e] = f; } }, toast: (t) => toasts.push(t) }); await step(600); await settle(); }, season: async () => { subs.forEach((f) => f()); await settle(); }, click: (q = {}) => mapEv.click({ latlng: { lat: 1, lng: 1 }, originalEvent: q }) };
}
const W0 = world();
ok("every sign of the calendar has a recipe, a size and a line or a card for a tap", () => { const ids = [...new Set(CAL._rows.map((r) => r.sign).filter(Boolean))]; assert(ids.length >= 14); ids.forEach((id) => { const q = W0.O._spec(id, { y: 2027, mo: 11, d: 28, h: 12 }); assert(q && q.items.length && q.widths.length && q.tap, id); q.items.forEach((i) => assert(i[0][0] === "#" || fs.existsSync(DATA + "/obj/" + i[0] + ".json"), id + " " + i[0])); }); });
// 2. Orthodox Christmas on the fake map
const a = world(); await a.init();
ok("6 January 20:00: one sign, two coins, on the water", () => { const o = a.O._on().orthojul; assert(o && o.spot, "no place"); assert.equal(o.spot.on, "water"); const f = a.m.S["pn-o-orthojul"]._data.features; assert.equal(f.length, 61 + 61); assert.equal(Object.keys(a.m.L).join(), "pn-o-orthojul,pn-o-orthojul-fx"); });
ok("it grew once to exactly 1", () => { const v = a.paint.filter((p) => p[1] === "pn-o-orthojul" && p[2].endsWith("vertical-scale")).map((p) => p[3]); assert(v[0] < 0.3 && v.at(-1) === 1 && Math.max(...v) > 1.02 && Math.max(...v) < 1.12, JSON.stringify([v[0], v.at(-1)])); });
const n1 = a.paint.length; await a.step(45000); const n2 = a.paint.length; await a.step(20000);
ok("lamps blink, then everything stands still after 40 s", () => { assert(n2 > n1 + 20); assert.equal(a.paint.length, n2); });
a.m.hit = "orthojul"; const q1 = {}; a.click(q1); a.click({});
ok("tap: one card (js/seasoncard.js), no toast, the tap is marked as used, a fast second tap is ignored", () => { assert.deepEqual(a.cards, ["orthojul"]); assert.equal(a.toasts.length, 0); assert.equal(q1._olnuGl, 1); });
const bt = world(); await bt.init(); bt.m.hit = "orthojul"; bt.click({ _olnuGl: 1 }); const none = bt.cards.length; bt.click({});
ok("a tap that a bar took does nothing; the next free tap works", () => { assert.equal(none, 0); assert.equal(bt.cards.length, 1); });
const dk = world({ p: { y: 2027, mo: 1, d: 10, h: 20 } }); await dk.init(); dk.m.L["pn-ss-deco"] = { id: "pn-ss-deco", source: "x", paint: {} }; dk.m.queryRenderedFeatures = (b, q) => (q.layers.includes("pn-ss-deco") ? [{ layer: { id: "pn-ss-deco" }, properties: { k: "tree" }, geometry: { coordinates: [15, 60] } }] : []); const dq = {}; dk.click({ _olnuGl: 1 }); const none2 = dk.cards.length; dk.click(dq);
ok("a tap on a small drawn piece (the town tree) gets an answer too, after the bars", () => { assert.equal(none2, 0); assert.deepEqual(dk.cards, ["piece:tree"]); assert.equal(dq._olnuGl, 1); });
a.m.S = {}; a.m.L = {}; a.ev["style.load"].forEach((f) => f()); await a.step(900);
ok("after a style change it is back at once, at full height", () => { assert.equal(a.m.L["pn-o-orthojul"].paint["fill-extrusion-vertical-scale"], 1); });
a.S.p = { y: 2027, mo: 1, d: 8, h: 5 }; await a.season();
ok("8 January 05:00: it sinks and is gone", () => { assert.equal(Object.keys(a.m.L).length + Object.keys(a.m.S).length, 0); });
const nx = world({ p: { y: 2027, mo: 1, d: 5, h: 20 } }); await nx.init(); const s1 = nx.O.where("star").slice(); nx.S.p = { y: 2027, mo: 1, d: 6, h: 20 }; await nx.season();
const nf = world({ p: { y: 2027, mo: 1, d: 6, h: 20 } }); await nf.init();
ok("the next feast: the old sign sinks and the new one takes the same place as after a new start, not a worse one beside it", () => { assert(!nx.O._on().star && s1); assert.deepEqual(nx.O.where("orthojul"), nf.O.where("orthojul")); });
// 3. switches
const r = world({ red: true }); await r.init();
ok("reduced motion: full height at once, no frame, no blink", () => { assert.equal(r.m.L["pn-o-orthojul"].paint["fill-extrusion-vertical-scale"], 1); assert.equal(r.paint.length, 0); assert.equal(r.O.stats.frames, 0); });
r.S.alive = false; await r.season(); ok("'Levande karta: av' takes everything away", () => assert.equal(Object.keys(r.m.L).length, 0));
const z = world({ z: 16 }); await z.init(); ok("zoomed in: no place from half-loaded tiles", () => assert.equal(Object.keys(z.m.L).length, 0)); z.m.z = 13; z.ev.idle.forEach((f) => f()); await z.step(400); ok("zoomed out: now it is drawn", () => assert(z.m.L["pn-o-orthojul"]));
const dry = world({ water: [] }); await dry.init(); ok("no water, no park: no sign and no error", () => assert.equal(Object.keys(dry.m.L).length, 0));
// 4. two signs never touch
const two = world({ p: { y: 2027, mo: 1, d: 2, h: 12 } }); await two.init(); await two.O.show({ id: "cup", items: [["trophy", 0, 0]], box: [130, 130], widths: [260, 200, 150], tap: ["Vinnare!", "Winner!"] }); await two.settle(300);
ok("a second sign keeps away from the first", () => { const o = two.O._on(), A = o.year.spot, B = o.cup.spot, dx = Math.abs(A.p[0] - B.p[0]) * 55408, dy = Math.abs(A.p[1] - B.p[1]) * 111400; assert(dx > (A.w + B.w) / 2 || dy > (A.h + B.h) / 2, JSON.stringify([dx, dy, A, B])); });
ok("the year sign has the same parts as the tested one (55)", () => assert.equal(two.m.S["pn-o-year"]._data.features.length, 55));
// 4b. a bar in the middle of a big field, houses all round: the sign keeps 60 m from the bar and 20 m from each house
const X = 111320 * Math.cos(60 * Math.PI / 180), sq = (h) => [[-h, -h], [h, -h], [h, h], [-h, h], [-h, -h]].map(([x, y]) => [15 + x / X, 60 + y / 111400]), field = [{ geometry: { type: "Polygon", coordinates: [sq(700)] } }];
const gap = (r, q) => Math.hypot(Math.max(0, Math.abs((r.p[0] - q[0]) * X) - r.w / 2), Math.max(0, Math.abs((r.p[1] - q[1]) * 111400) - r.h / 2));
const house = []; for (let y = -700; y <= 700; y += 40) for (let x = -700; x <= 300; x += 40) house.push([15 + x / X, 60 + y / 111400]);   // a town of houses, free land only in the east
const T0 = { c: [15, 60], water: [], parks: field, bars: [[15, 60]], houses: [], taken: [] }, O1 = { box: [130, 130], widths: [110] }, r1 = W0.O._place(O1, T0), r2 = W0.O._place(O1, Object.assign({}, T0, { bars: [], houses: house }));
ok("the sign keeps 90 m from a bar (its name has room)", () => { assert(r1 && r1.on === "park"); assert(gap(r1, [15, 60]) >= 90, "bar " + gap(r1, [15, 60])); });
ok("the sign keeps 20 m from houses", () => { assert(r2 && r2.on === "park"); assert(Math.min(...house.map((h) => gap(r2, h))) >= 20, "house " + Math.min(...house.map((h) => gap(r2, h)))); });
// 5. lanterns across a street, disco at a bar, store rule
await two.O.show({ id: "lan", items: [["lanterns", 0, 0]], box: [23, 7], scale: 1, many: [{ p: [15.186, 60.15], a: 0 }, { p: [15.186, 60.1503], a: 90 }] }); await two.settle(300);
ok("2 strings: each a wire + 3 lanterns of 7 slices; they float; the second is turned 90 degrees", () => { const f = two.m.S["pn-o-lan"]._data.features; assert.equal(f.length, 44); assert.equal(Math.min(...f.map((x) => x.properties.b)), 4); const wire = f.filter((x) => x.properties.c === "#3a2c3a").map((x) => { const r = x.geometry.coordinates[0], w = (k) => Math.max(...r.map((c) => c[k])) - Math.min(...r.map((c) => c[k])); return w(0) * LX > w(1) * 111400 ? "across" : "along"; }); assert.deepEqual(wire, ["across", "along"]); });
await two.O.show({ id: "lan2", items: [["lanterns", 0, 0]], box: [23, 7], scale: 1, warm: 1, many: [{ p: [15.186, 60.151], a: 0 }] }); await two.settle(300);
ok("a lit lantern glows orange, not pink; the other lamps get lighter as before", () => { const c2 = (id, c) => two.m.S["pn-o-" + id]._data.features.find((x) => x.properties.x && x.properties.c === c).properties.c2; assert.equal(c2("lan2", "#f5342f"), "#fb8041"); assert.equal(c2("lan", "#f5342f"), "#fba4a1"); });
await two.O.show({ id: "disco", items: [["disco", 0, 0]], box: [73, 73], scale: 1, fx: "fast", at: [15.18797, 60.15124], north: 30 }); await two.settle(300);
ok("disco ball: 30 m north of the bar, lowest mirror 27 m up", () => { const f = two.m.S["pn-o-disco"]._data.features.filter((x) => x.properties.h > 1); assert.equal(Math.min(...f.map((x) => x.properties.b)), 27); const la = f.flatMap((x) => x.geometry.coordinates[0].map((c) => c[1])), mid = (Math.min(...la) + Math.max(...la)) / 2; assert(Math.abs((mid - 60.15124) * 111400 - 30) < 0.5); });
// the live part: the ball goes to the fullest bar, moves at most every 10 minutes, and goes away
const lv = world({ p: { y: 2027, mo: 1, d: 20, h: 22 } }); let crowd = []; lv.w.BARLIGHT = { _state: () => ({ lit: crowd }) }; lv.w.BARS.byId = (i) => ({ id: i, name: "Bar " + i, lat: 60.15 + i / 1000, lng: 15.18 }); await lv.init();
ok("no full bar: no ball", () => assert(!lv.O._on().disco)); crowd = [{ id: 1, n: 16, lv: 3 }, { id: 2, n: 22, lv: 3 }, { id: 3, n: 9, lv: 2 }]; lv.O._live(); await lv.settle(300); ok("the ball is at the fullest bar (22 people)", () => assert.equal(lv.O._on().disco.bar, 2));
crowd = [{ id: 1, n: 30, lv: 3 }, { id: 2, n: 22, lv: 3 }]; lv.O._live(); await lv.settle(300); ok("it does not jump to an other bar within 10 minutes", () => assert.equal(lv.O._on().disco.bar, 2)); crowd = []; lv.O._live(); await lv.settle(600); ok("nobody left: the ball is gone", () => assert(!lv.O._on().disco && !lv.m.L["pn-o-disco"]));
// each town has its own place: the map flies to an other town with a lake, the sign comes along, and it is back at the first place later
const tw = world(); await tw.init(); const p1 = tw.O.where("orthojul").slice(), FAR = 0.2, ctr = tw.m.getCenter; tw.m.getCenter = () => ({ lat: 60.1496 + FAR, lng: 15.1878 }); tw.w.BARS.inBounds = (b) => [[15.18679, 60.14997 + FAR]].map((p, i) => ({ id: i, lng: p[0], lat: p[1] })).filter((x) => b.contains(x));
tw.m.style.getFragmentStyle = () => ({ _layers: { water: { source: "c", sourceLayer: "water" } }, querySourceFeatures: (s, q) => (q.sourceLayer === "water" ? [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [water[1].geometry.coordinates[0].map((c) => [c[0], c[1] + FAR])] } }] : []) }); tw.ev.idle.forEach((f) => f()); await tw.step(600); const p2 = tw.O.where("orthojul").slice(); tw.m.getCenter = ctr; tw.ev.idle.forEach((f) => f()); await tw.step(600);
ok("an other town gets its own place for the sign; back home it stands where it stood", () => { assert(Math.abs(p2[1] - p1[1] - FAR) < 0.02, JSON.stringify([p1, p2])); assert.deepEqual(tw.O.where("orthojul"), p1); });
const bu = world({ p: { y: 2027, mo: 1, d: 1, h: 20 } }); const shots = []; bu.w.PNSky = { add: (x) => shots.push(x) }; bu.w.PNSkyFx = { fireworks: (q) => q }; await bu.init(); bu.m.hit = "year"; bu.click({}); ok("a tap on the year sends up small rockets from the sign", () => assert.deepEqual(shots, [{ from: { x: 9, y: 9 } }]));
await two.O.show({ id: "horse", items: [["dala", 0, 0]], box: [130, 130], scale: 0.3, at: [15.18797, 60.15124], north: 42, lift: 20 }); await two.settle(300);
ok("the horse coin floats: everything between 20 and 25 m", () => { const f = two.m.S["pn-o-horse"]._data.features; assert.equal(Math.min(...f.map((x) => x.properties.b)), 20); assert(Math.max(...f.map((x) => x.properties.h)) < 25); });
const st = world({ store: true }); await st.init(); await st.O.show({ id: "mug", items: [["mug", 0, 0]], box: [130, 130], widths: [150], noStore: true }); await st.settle(100); ok("store build: no beer glass", () => assert(!st.O._on().mug));
// 6. a car
const c = world({ p: { y: 2027, mo: 1, d: 20, h: 22 }, z: 15 }); await c.init(); await c.O.show({ id: "car", items: [["taxi", 0, 0]], box: [10, 5], len: 10, scale: 2, keepPx: 34, at: [15.18, 60.15] }); await c.settle(300);
const len = () => { const f = c.m.S["pn-o-car"]._data.features.find((x) => x.properties.c === "#0a0f22").geometry.coordinates[0], X = 111320 * Math.cos(60.15 * Math.PI / 180); const xs = f.map((p) => p[0] * X), ys = f.map((p) => p[1] * 111400); return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; };
ok("car: at least 34 px long at GL zoom 15 (40 m, by hand: 34 x 1.189)", () => { const [l, w] = len(); assert(Math.abs(l - 39.6) < 1, "length " + l); assert(l > w); });
c.O.move("car", [15.18, 60.1509], 1000); await c.step(1400);
ok("car: drove 100 m north, points north, stands exactly on the point", () => { const [l, w] = len(); assert(w > l, "not turned"); assert.deepEqual(c.O._on().car.at, [15.18, 60.1509]); assert.equal(Math.round(c.O._on().car.turn), 90); });
const k0 = c.m.S["pn-o-car"].n; await c.step(5000); ok("car: no work when it stands still", () => assert.equal(c.m.S["pn-o-car"].n, k0));
c.m.z = 16.5; c.ev.zoomend.forEach((f) => f()); await c.step(300); ok("car: zoomed in, it goes back to its real scale (20 m)", () => assert(Math.abs(Math.max(...len()) - 19.6) < 1, String(len())));
// 7. Mapbox's own style check, all objects
const SPEC = process.env.MAPBOX_SPEC || "/tmp/mbgl/package/dist/style-spec/index.cjs", spec = fs.existsSync(SPEC) ? createRequire(import.meta.url)(SPEC) : null;   // mapbox-gl 3.32.0 from npm, if it is there
const okSpec = (n, f) => spec ? ok(n, f) : test(n, { skip: "mapbox-gl package not here" }, () => {});
okSpec("Mapbox 3.32.0 style check: no error", () => { const L = Object.values(two.m.L); assert(L.length >= 8); const er = (spec.validate || spec.default.validate)({ version: 8, lights: [{ id: "a", type: "ambient" }, { id: "d", type: "directional" }], sources: Object.fromEntries(Object.keys(two.m.S).map((i) => [i, { type: "geojson", data: { type: "FeatureCollection", features: [] } }])), layers: L }); assert.deepEqual(er.map((e) => e.message), []); });
const blink = two.paint.filter((p) => p[2] === "fill-extrusion-color"); okSpec("the blink colour rule passes the same check", () => { assert(blink.length > 0); const er = (spec.validate || spec.default.validate)({ version: 8, sources: { s: { type: "geojson", data: { type: "FeatureCollection", features: [] } } }, layers: [{ id: "x", type: "fill-extrusion", source: "s", paint: { "fill-extrusion-color": blink[0][3] } }] }); assert.deepEqual(er.map((e) => e.message), []); });
// 8. the data files
for (const f of fs.readdirSync(DATA + "/obj").filter((x) => x.endsWith(".json"))) ok("data " + f, () => {
  const raw = fs.readFileSync(DATA + "/obj/" + f, "utf8"), d = JSON.parse(raw); assert(raw.length < 25000, "over 25 KB"); assert(d.parts.length > 0 && d.box.length === 2);
  d.parts.forEach((p, i) => { assert(p.b >= 0 && p.b < p.h, "base/height in part " + i); assert(/^#[0-9a-f]{6}$/.test(p.c), "colour " + p.c); assert([undefined, 1, 2, 3].includes(p.x)); assert(p.e > 0 && p.e <= 1); p.r.forEach((r, k) => { assert(r.length >= 3); const a = r.reduce((s, q, j) => { const z = r[(j + 1) % r.length]; return s + q[0] * z[1] - z[0] * q[1]; }, 0); assert((a > 0) === (k === 0), "ring direction in part " + i); }); });
});
