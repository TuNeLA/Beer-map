// js/arenapin.js, with the real js/util.js and js/bars.js (owner 2 Jan 2027, I-200). What he saw in Leksand: no colour and "a flag". The
// matches came only for the place where he was (Ludvika, 45 km away), so the app said nothing or something false about Tegera Arena.
// Old code: no ask for an arena far away, "Ingen match" with no list, no name on the sign, no bars inside -> every test here is red.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadScript, DOCS } from "./load.mjs";

const DOC = JSON.parse(fs.readFileSync(path.join(DOCS, "arenas.json"), "utf8")), one = (id) => DOC.a.find((a) => a.id === id), TEG = one("a-tegera-arena"), HIT = one("a-hitachi-arena");
const HOME = { lat: 60.15, lng: 15.19 }, wait = (ms) => new Promise((r) => setTimeout(r, ms || 15)), iso = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const match = (id, a, h, x) => Object.assign({ id, sport: "hockey", title: "A – B", home: "Hemma", away: "Borta", place: a.name, lat: a.lat, lng: a.lng, starts_at: iso(h) }, x);
const text = (h) => h.replace(/<svg[\s\S]*?<\/svg>|<span class="ap-i"[\s\S]*?<\/span>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
// the app round it: the map looks at `at`, EVSHEET has the list of my own place (Ludvika), the server answers with `far`
async function app(o) {
  const calls = [], pins = [], layer = (l) => ({ clearLayers() { l.length = 0; }, addLayer(x) { l.push(x); }, addTo() { return this; } }), el = { style: {}, querySelectorAll: () => [] }, at = o.at || TEG, z = o.z || 16;
  const box = { contains: (p) => Math.abs(p[0] - at.lat) < 0.01 && Math.abs(p[1] - at.lng) < 0.02, pad() { return this; } };
  const map = { getZoom: () => z, getCenter: () => ({ lat: at.lat, lng: at.lng }), getBounds: () => box, getPane: () => el, createPane() {}, on() {} };
  const L = { layerGroup: () => layer(pins), svg: () => ({}), polygon: () => ({ addTo() { return this; }, on() {} }), divIcon: (i) => i, marker: (ll, i) => ({ ll, html: i.icon.html, on() {} }), latLngBounds: () => ({}), point: () => ({}) };
  const U = loadScript("js/util.js").U; U.vInterval = () => 0;
  const w = loadScript("js/bars.js", { U, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, fetch: (u) => Promise.resolve({ ok: /(arenas|bars)\.json/.test(u), json: () => Promise.resolve(/arenas/.test(u) ? JSON.parse(JSON.stringify(DOC)) : [{ id: "n1", name: "Kroken", lat: 60.14, lng: 15.18, type: "bar" }]) }), document: { addEventListener() {}, visibilityState: "visible", createElement: () => ({ style: {} }), head: { appendChild() {} } } });
  w.BARS.init({ map: null, onChange() {} }); for (let i = 0; i < 50 && !w.BARS.arenas().length; i++) await wait(5);
  Object.assign(w, { L, I18N: { lang: o.lang || "sv" }, DIALEKT: { list: (k, d) => d }, EVSHEET: { _cache: () => (o.list === null ? {} : { rows: o.list || [], at: 1, key: HOME.lat + "," + HOME.lng }) }, PN: { checkinBtnHTML: (b) => '<button class="ci-btn" data-ci="' + b.id + '">Checka in</button>' } });
  const vm = await import("node:vm"); vm.runInContext(fs.readFileSync(path.join(DOCS, "js/arenapin.js"), "utf8"), w, { filename: "arenapin.js" });
  const api = { LIVE: true, map, authed: () => o.authed !== false, me: () => ({ lat: TEG.lat, lng: TEG.lng }), lastLoc: () => (o.me === undefined ? HOME : o.me), beers: () => [], checkins: () => o.checkins || [], el() {}, parseData: (d) => d, rpc: (n, a) => { calls.push({ n, a: JSON.parse(JSON.stringify(a)) }); return wait(8).then(() => (o.far === "down" ? { error: { message: "x" } } : { data: { events: o.far || [] } })); } };
  w.ARENAPIN.init(api); const P = w.ARENAPIN;
  return { w, P, calls, pins, draw: async () => { P._draw(true); await wait(); }, card: (id) => P.barPopupHTML(w.BARS.byId(id)), pin: (n) => pins.map((p) => p.html).find((h) => h.includes('aria-label="' + n)) };
}

test("Tegera Arena seen from Ludvika: its matches are asked for with the arena's own point, never with mine, and once", async () => {
  const a = await app({ list: [match(1, HIT, 30)], far: [match(2, TEG, 60)] }); await a.draw();
  assert.deepEqual(a.calls, [{ n: "events_near2", a: { p_lat: TEG.lat, p_lng: TEG.lng, p_days: 7 } }]);
  assert.match(text(a.pin("Tegera Arena")), /^Tegera Arena (sön|mån|tis|ons|tor|fre|lör) \d\d:\d\d$/); assert.match(a.pin("Tegera Arena"), /ap-hockey ap-week ap-named/);
  await a.draw(); await a.draw(); assert.equal(a.calls.length, 1, "not again within 20 minutes"); assert.deepEqual(Object.keys(a.P._matches()).sort(), ["a-hitachi-arena", "a-tegera-arena"], "both halls have their match now");
});
test("an arena that the list of my place covers is not asked for; nobody signed in = no call", async () => {
  const a = await app({ at: HIT, list: [match(1, HIT, 30)] }); await a.draw(); assert.equal(a.calls.length, 0); assert.match(text(a.pin("Hitachi Arena")), /^Hitachi Arena \S+ \d\d:\d\d$/);
  const b = await app({ authed: false }); await b.draw(); assert.equal(b.calls.length, 0);
});
test("'Ingen match den här veckan' is said only when the app knows it", async () => {
  const a = await app({ far: [] }), no = /Ingen match den här veckan/; assert.doesNotMatch(a.card("a-tegera-arena"), no, "no answer yet"); await wait(); assert.match(a.card("a-tegera-arena"), no, "the server said: none"); assert.match(a.card("a-hitachi-arena"), no, "in my own list");
  const b = await app({ far: "down" }); b.card("a-tegera-arena"); await wait(); assert.doesNotMatch(b.card("a-tegera-arena"), no, "the server did not answer"); const c = await app({ list: null }); assert.doesNotMatch(c.card("a-hitachi-arena"), no, "no list at all");
  const full = Array.from({ length: 150 }, (_, i) => ({ id: 1000 + i, kind: "quiz", title: "Quiz", place: "Kroken", lat: HOME.lat, lng: HOME.lng, starts_at: iso(1 + i / 5) })), d = await app({ list: full, far: full }); await wait();
  for (const id of ["a-hitachi-arena", "a-tegera-arena"]) assert.doesNotMatch(d.card(id), no, "150 rows end after 31 hours: the rest of the week is not known (a big city)");
});
test("the name is on the sign from zoom 15; farther away it is the small sign", async () => {
  const a = await app({ z: 15 }), b = await app({ z: 14 }); await a.draw(); await b.draw(); assert.match(a.pin("Tegera Arena"), /<b class="ap-nm">Tegera Arena<\/b>/); assert.doesNotMatch(b.pin("Tegera Arena"), /ap-nm/);
});
test("'Barer här inne': all eight, where each is and when it opens; no check-in button from 45 km away", async () => {
  const a = await app({}), h = a.card("a-tegera-arena"), t = text(h); assert.match(t, /Barer här inne 8/); assert.equal((h.match(/<li class="ap-b/g) || []).length, 8); assert.equal((h.match(/ data-more/g) || []).length, 5); assert.match(t, /Visa 5 till/); assert.doesNotMatch(h, /data-ci=/);
  for (const b of TEG.in) { assert.ok(t.includes(b.n), b.n); assert.ok(t.includes(b.w[0]), b.w[0]); } assert.match(t, /Öppnar (1 timme|\d(,\d)? timmar) före match/); assert.doesNotMatch(t, /Närmaste krog|\{n\}|undefined|null/);
  const e = text((await app({ lang: "en" })).card("a-tegera-arena")); assert.match(e, /Bars in here 8/); assert.match(e, /Show 5 more/); assert.match(e, /Opens (1 hour|\d(\.\d)? hours) before the match/); assert.doesNotMatch(e, /före|timm|Öppnar|våning/);
  assert.doesNotMatch((await app({ at: HIT })).card("a-hitachi-arena"), /Barer här inne/, "no source for Hitachi Arena: nothing is said");
  assert.equal((await app({ me: null })).card("a-tegera-arena").match(/data-ci=/g).length, 8, "my place is not known: the buttons are there, as on each bar");
});
test("at the arena each bar has its own check-in, and the arena counts the people of its bars", async () => {
  const ci = [{ bar_id: "x-tegera-sportbaren" }, { bar_id: "x-tegera-sportbaren" }, { bar_id: "a-tegera-arena" }], a = await app({ me: { lat: TEG.lat, lng: TEG.lng }, checkins: ci }), h = a.card("a-tegera-arena");
  assert.deepEqual(h.match(/data-ci="[^"]+"/g).map((x) => x.slice(9, -1)), TEG.in.map((b) => b.id)); assert.match(text(h), /Sportbaren 2 här/); await a.draw(); assert.match(text(a.pin("Tegera Arena")), /3$/, "the sign: two in the bar and one in the hall");
  assert.equal(a.w.BARS.canonId("x-tegera-starbar"), "a-tegera-arena"); assert.equal(a.w.BARS.byId("x-tegera-starbar").name, "Tegera Arena", "a friend in Starbar: a tap opens the card of the arena"); assert.equal(a.w.BARS.canonId("x-unknown"), "x-unknown");
});
test("the card and the crest of an arena show the sign of its sport; the flag only when no sport is known", () => {
  const art = loadScript("js/mapart.js", { document: { addEventListener() {}, createElement: () => ({ style: {} }) } }), w = loadScript("js/barcard.js", { PNVTYPE: art.PNVTYPE, PNPINS: art.PNPINS, PNGLYPHS: art.PNGLYPHS, I18N: { lang: "sv" }, OLNU_CONFIG: {}, PNDS: { barSheet: (h) => h }, setInterval: () => 0, clearInterval() {} }), B = w.PN.barcard;
  const g = (s) => B.theme({ id: "a-x", name: "Tegera Arena", arena: true, type: "arena", s }); assert.equal(g("hockey").k, "hockey"); assert.equal(g("fotboll").k, "fotboll"); assert.equal(g(null).k, "arena"); for (const s of ["hockey", "fotboll", null]) { assert.equal(g(s).theme, "arena"); assert.equal(g(s).label, "Arena", String(s)); }
  assert.ok(art.PNGLYPHS.G.hockey && art.PNGLYPHS.G.fotboll, "both signs are drawn by us");
});
