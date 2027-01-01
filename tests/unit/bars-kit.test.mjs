// lane bars (1 Jan 2027): the visible faults of the gallery bar-01 … bar-20, event-01 … event-12.
// Old code: js/barkit.js and js/evmore.js do not exist, evsheet.js says "1 träffar" and "I morgon 19:00 i morgon" -> red there.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const DOCS = new URL("../../docs/", import.meta.url), read = (f) => fs.readFileSync(new URL(f, DOCS), "utf8");
function kit(o = {}) {
  const win = Object.assign({ I18N: { lang: o.lang || "sv" }, U: { isIOS: () => !!o.ios }, TextEncoder, PN: o.PN || {} }, o.win || {});
  vm.runInNewContext(read("js/barkit.js"), { window: win, document: { querySelectorAll: () => [] }, setTimeout });
  return win.PN.barkit;
}
const EV = read("js/evsheet.js"), line = (re) => { const m = re.exec(EV); assert.ok(m, String(re)); return m[0]; };
const fill = new Function(line(/function fill\(s, o\) \{.*\}(?=\s*(\/\/.*)?\n)/) + "; return fill;")();

test("event-06: '1 träff', '2 träffar', '1 result', '2 results' (before: '1 träffar')", () => {
  const sN = new Function("return " + line(/\["\{n\} träff[^\n]*\]/))();
  assert.equal(fill(sN[0], { n: 1, q: "leksand" }), "1 träff för \u201dleksand\u201d · 30 dagar");
  assert.equal(fill(sN[0], { n: 2, q: "leksand" }), "2 träffar för \u201dleksand\u201d · 30 dagar");
  assert.equal(fill(sN[1], { n: 1, q: "x" }), "1 result for \u201cx\u201d · 30 days");
  assert.equal(fill(sN[1], { n: 0, q: "x" }), "0 results for \u201cx\u201d · 30 days");
});

test("event-05, event-11: 'i morgon' never stands twice: the countdown of tomorrow is empty, the other days keep theirs", () => {
  const src = line(/function countdown\(e\) \{[\s\S]*?\n {2}\}/);
  const run = (min, dd) => new Function("two", "fill", "endMs", "eveDiff", src + "; return countdown;")(
    (k) => ({ now: "pågår nu", starting: "börjar nu", inMin: "om {n} min", inH: "om {n} tim", tomorrow: "i morgon", inD: "om {n} dagar" })[k], fill, () => Date.now() + 9e9, () => dd)({ starts_at: new Date(Date.now() + min * 60e3).toISOString() });
  assert.equal(run(20, 0), "om 20 min");
  assert.equal(run(22 * 60, 1), "");
  assert.equal(run(7 * 1440, 7), "om 7 dagar");
});

test("event-12: karaoke is not a quiz", () => {
  const inType = new Function("sportOf", "isNight", line(/function inType\(e, t\) \{[\s\S]*?\n {2}\}/) + "; return inType;")(() => null, () => true);
  assert.equal(inType({ kind: "karaoke" }, "quiz"), false);
  assert.equal(inType({ kind: "karaoke" }, "karaoke"), true);
  assert.equal(inType({ kind: "karaoke" }, "all"), true);
  assert.equal(inType({ kind: "quiz" }, "quiz"), true);
  assert.equal(inType({ kind: "quiz" }, "karaoke"), false);
  const win = { PN: {}, I18N: { lang: "sv" } }; vm.runInNewContext(read("js/evmore.js"), { window: win, document: { readyState: "loading", addEventListener() {} } });
  const T = { types: [["all", "Alla", "All"], ["quiz", "M Quiz", "M Quiz"], ["live", "x", "x"]], show: ["P Visa på kartan", "P Show"], arenaShow: ["Visa arenan", "Show the arena"], whatTxt: {} };
  assert.equal(win.PN.evmore.words(T), true); assert.equal(win.PN.evmore.words(T), false);   // once
  assert.deepEqual([...T.types.map((t) => t[0])], ["all", "quiz", "karaoke", "live"]);
  assert.match(T.types[2][1], /^M Karaoke$/); assert.match(T.types[1][1], / Quiz$/);
  assert.equal(T.arenaShow[0], "P Visa arenan");
  assert.doesNotMatch(T.tvNoPub.join(" "), /\p{Extended_Pictographic}/u);
});

test("bar-04 … bar-17, event-02: the name on the sign, never 'Restaur…'; what is left is still a name", () => {
  const K = kit();
  const want = { "La Parma Pub & Restaurang": "La Parma", "Lobbybaren (Grand Hotel Elektra)": "Lobbybaren", "Grekiska Grill & Bar": "Grekiska Grill & Bar", "Pitchers": "Pitchers", "Bar & Kök": "Bar & Kök",
    "Bryggan Bar och Restaurang": "Bryggan", "The Pub & Grill": "The Pub & Grill", "Blackstone Steakhouse": "Blackstone Steakhouse", "": "" };
  for (const n of Object.keys(want)) assert.equal(K.short(n), want[n], n);
  assert.equal(kit({ PN: { bordet: { shortName: () => "map rule" } } }).short("X"), "map rule");   // one rule for the whole app
});

test("the way there: Apple Maps on an iPhone, Google elsewhere; on foot up to 2 km, then by bus or train, never by car", () => {
  const p = { lat: 60.15124, lng: 15.18797 };
  assert.equal(kit({ ios: true }).dir(p, 500), "https://maps.apple.com/?daddr=60.15124,15.18797&dirflg=w");
  assert.equal(kit({ ios: true }).dir(p, 9000), "https://maps.apple.com/?daddr=60.15124,15.18797&dirflg=r");
  assert.equal(kit().dir(p, 2000), "https://www.google.com/maps/dir/?api=1&destination=60.15124,15.18797&travelmode=walking");
  assert.equal(kit().dir(p, 2001), "https://www.google.com/maps/dir/?api=1&destination=60.15124,15.18797&travelmode=transit");
  assert.equal(kit().dir(p), "https://www.google.com/maps/dir/?api=1&destination=60.15124,15.18797");
  assert.equal(kit().tel("+46 240-101 00"), "tel:+4624010100");
});

test("'Lägg i kalendern': a right calendar file (RFC 5545): UTC times, escaped text, lines of at most 75 bytes", () => {
  const e = { id: 501, title: "\u{1F3A4} Pubquiz, omgång 3; final", kind: "quiz", starts_at: "2027-01-15T21:00:00Z", place: "La Parma Pub & Restaurang", town: "Ludvika", lat: 60.15124, lng: 15.18797 };
  const t = kit().ics(e, Date.parse("2027-01-15T20:40:00Z")), l = t.split("\r\n");
  assert.equal(l[0], "BEGIN:VCALENDAR"); assert.equal(l[l.length - 2], "END:VCALENDAR");
  assert.ok(l.includes("DTSTART:20270115T210000Z") && l.includes("DTEND:20270116T000000Z") && l.includes("DTSTAMP:20270115T204000Z"), t);
  assert.ok(l.includes("SUMMARY:Pubquiz\\, omgång 3\\; final"), t);
  assert.ok(l.includes("LOCATION:La Parma Pub & Restaurang\\, Ludvika") && l.includes("GEO:60.15124;15.18797") && l.includes("UID:event-501@pintsnow.com"), t);
  const long = kit().ics(Object.assign({}, e, { title: "Å".repeat(90) })).split("\r\n");
  assert.ok(long.every((x) => Buffer.byteLength(x) <= 75), "a line over 75 bytes"); assert.equal(long.join("\r\n").replace(/\r\n /g, "").includes("SUMMARY:" + "Å".repeat(90)), true);
  assert.equal(kit().ics({ title: "x" }), "");
});

// ---- R10 item 18, 19 and gallery bar-16
function hours(now) {
  class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } }
  const win = { I18N: { lang: "sv", add() {} }, PN: { mod() {} }, navigator: {}, location: { search: "" }, localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, matchMedia: () => ({ matches: false }),
    document: { addEventListener() {}, querySelectorAll: () => [], documentElement: {}, body: {} }, setTimeout, clearTimeout, setInterval: () => 0, clearInterval, Intl, Date: Clock, console };
  win.window = win; const ctx = vm.createContext(win); ["js/util.js", "js/oppet.js", "js/barkit.js", "js/systemet-pins.js"].forEach((f) => vm.runInContext(read(f), ctx, { filename: f }));
  return win;
}

test("R10 item 18: a closed shop has no pin at night; 2 h before it opens it is back; unknown hours keep their pin", () => {
  const W = ["600-1140", "600-1140", "600-1140", "600-1140", "600-1140", "600-900", ""], s = { lat: 60.1, lng: 15.1, w: W }, at = (iso) => hours(Date.parse(iso)).SYSTEMET.helps(s, Date.parse(iso));
  assert.equal(at("2026-11-12T13:00:00+01:00"), true); assert.equal(at("2026-11-12T20:00:00+01:00"), false); assert.equal(at("2026-11-13T07:30:00+01:00"), false);
  assert.equal(at("2026-11-13T08:30:00+01:00"), true); assert.equal(at("2026-11-15T13:00:00+01:00"), false, "Sunday");
  assert.equal(hours(Date.parse("2026-11-12T20:00:00+01:00")).SYSTEMET.helps({ lat: 1, lng: 1, w: null }, Date.parse("2026-11-12T20:00:00+01:00")), true);
});

test("gallery bar-16: the hours of the week: equal days together, today marked", () => {
  const w = hours(Date.parse("2026-11-12T20:00:00+01:00")), K = w.PN.barkit; w.OPPET.hoursFor = () => ["", "", "960-1440", "960-1440", "900-1560", "900-1560", "0-1440"];
  assert.deepEqual(JSON.parse(JSON.stringify(K.week({ id: 1 }))), [{ d: "mån–tis", t: "stängt", now: false }, { d: "ons–tor", t: "16:00–24:00", now: true }, { d: "fre–lör", t: "15:00–02:00", now: false }, { d: "sön", t: "dygnet runt", now: false }]);
  assert.match(K.weekHTML({ id: 1 }), /bk-wr bk-now"><span>ons–tor<\/span><span>16:00–24:00/); w.OPPET.hoursFor = () => null; assert.equal(K.weekHTML({ id: 1 }), "");
});

test("R10 item 19: the name on the sign beats OpenStreetMap, and only for the bars in the list", async () => {
  const { applyBars, HAND } = await import("../../scripts/bars-hand.mjs"), list = JSON.parse(read("bars.json")), now = applyBars(list), by = (id) => now.find((b) => b.id === id);
  assert.equal(by("n35137777").name, "S3"); assert.equal(by("n35137777").vt, "olbar"); assert.equal(by("n35176983").name, "Lips Bar"); assert.ok(!("why" in by("n35176983")));
  assert.equal(now.filter((b, i) => b !== list[i]).length, Object.keys(HAND).length); assert.match(fs.readFileSync(new URL("../../scripts/fetch-bars.mjs", import.meta.url), "utf8"), /applyBars\(bars\)/);
});
