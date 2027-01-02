// js/seasoncal.js (lane season, 1 Jan 2027): ONE table of days. The time is the phone's own clock, each look belongs to the right
// countries, and the movable days are right. All dates below are written by hand (sources: ops repo R3-seasons.md).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { loadScript, DOCS } from "./load.mjs";

const C = loadScript("js/seasoncal.js").PNCal;
const at = (iso, tz = "Europe/Stockholm", langs = ["sv", "en"]) => C.at(C.msOf(iso, tz), C.me(tz, langs));
const look = (...a) => { const s = at(...a); return [s.dress, s.color].join("/"); };
const signs = (iso, tz = "Europe/Stockholm", view = "", langs = ["sv", "en"]) => { const e = C.me(tz, langs); return C.signs(C.at(C.msOf(iso, tz), e), e, view).join("+"); };
const iso = (n) => new Date(n * 864e5).toISOString().slice(0, 10);

test("the movable days: Easter (west and Orthodox), first Advent, Midsummer Eve, Fettisdagen, 2026-2030 by hand", () => {
  const want = { 2026: ["2026-04-05", "2026-04-12", "2026-11-29", "2026-06-19", "2026-02-17"], 2027: ["2027-03-28", "2027-05-02", "2027-11-28", "2027-06-25", "2027-02-09"], 2028: ["2028-04-16", "2028-04-16", "2028-12-03", "2028-06-23", "2028-02-29"],
    2029: ["2029-04-01", "2029-04-08", "2029-12-02", "2029-06-22", "2029-02-13"], 2030: ["2030-04-21", "2030-04-28", "2030-12-01", "2030-06-21", "2030-03-05"] };
  for (const y in want) assert.deepEqual(["W+0", "O+0", "A+0", "M+0", "W-47"].map((r) => iso(C.day(r, +y))), want[y], y);
  assert.equal(iso(C.day("L+0", 2027)), "2027-02-06"); assert.equal(iso(C.day("K+0", 2027)), "2027-02-07", "Korea and Mongolia: one day later"); assert.equal(iso(C.day("L+14", 2027)), "2027-02-20", "the Lantern Festival");
  assert.ok(Number.isNaN(C.day("L+0", 2028)), "2028 has no row yet: add it by hand, with its own animal"); assert.equal(at("2028-01-26T20:00").key, "winter");
});

test("an other phone on the same second: each one has its own clock", () => {
  const ms = Date.parse("2026-12-31T23:10:00Z"), one = (tz) => { const s = C.at(ms, C.me(tz, ["en"])); return [s.p.d, s.p.h, s.key, s.map.fireworks].join(); };
  assert.equal(one("Europe/Stockholm"), "1,0,newyear,true"); assert.equal(one("America/New_York"), "31,18,newyear,false"); assert.equal(one("America/Los_Angeles"), "31,15,xmas,false"); assert.equal(one("Asia/Tokyo"), "1,8,newyear,false"); assert.equal(one("Pacific/Auckland"), "1,12,newyear,false"); assert.equal(one("Asia/Kolkata"), "1,4,newyear,false");
});

// the real thing, no test hook: a process whose time zone IS New York / Tokyo ... loads the two files like the page does
const phone = (tz, ms) => JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e",
  `import fs from "node:fs"; import { loadScript, DOCS } from ${JSON.stringify(new URL("./load.mjs", import.meta.url).href)};
   const cal = fs.existsSync(DOCS + "/js/seasoncal.js") ? loadScript("js/seasoncal.js").PNCal : undefined, S = loadScript("js/seasonclock.js", { PNCal: cal, navigator: { languages: ["en-US"] } }).PNSeason, s = S._at(${ms});
   console.log(JSON.stringify({ h: s.p.h, d: s.p.d, dress: s.dress, fw: s.map.fireworks, fire: s.map.fire && (!cal || cal.here(s.map.at.fire, S.phone(), "")), autumn: s.map.autumn }));`], { env: { ...process.env, TZ: tz }, encoding: "utf8" }));
test("a phone in New York gets its fireworks at its own midnight, not at 18:00 (was: Stockholm time for the whole world)", () => {
  assert.equal(phone("America/New_York", Date.parse("2026-12-31T23:05:00Z")).fw, false, "18:05 in New York"); const n = phone("America/New_York", Date.parse("2027-01-01T05:05:00Z")); assert.equal(n.fw, true, "00:05 in New York"); assert.equal(n.h, 0);
});
test("no Valborg fire in Tokyo, no autumn leaves in Sydney in October (spring there)", () => {
  assert.equal(phone("Asia/Tokyo", Date.parse("2027-04-30T11:00:00Z")).fire, false); assert.equal(phone("Europe/Stockholm", Date.parse("2027-04-30T18:00:00Z")).fire, true);
  const s = phone("Australia/Sydney", Date.parse("2027-10-16T10:00:00Z")); assert.equal(s.autumn, false); assert.equal(s.dress, ""); assert.equal(phone("Europe/Stockholm", Date.parse("2027-10-16T18:00:00Z")).dress, "leaves");
});
test("a phone with no real time zone (UTC, a test machine) = Stockholm, our home", () => { for (const z of ["UTC", "Etc/UTC"]) assert.equal(phone(z, Date.parse("2027-01-01T20:00:00Z")).h, 21, z); });

test("the star 5-8 January: first and last minute, the same look for everybody", () => {
  for (const tz of ["Europe/Stockholm", "Europe/Moscow", "America/New_York", "Asia/Tokyo"]) { assert.notEqual(look("2027-01-05T14:59", tz), "star/ep"); assert.equal(look("2027-01-05T15:00", tz), "star/ep", tz); assert.equal(look("2027-01-08T04:59", tz), "star/ep"); assert.notEqual(look("2027-01-08T05:00", tz), "star/ep"); }
  assert.equal(look("2027-01-05T14:59"), "santa/xmas"); assert.equal(look("2027-01-08T05:00"), "santa/xmas", "Sweden: Santa is back until Knut"); assert.equal(look("2027-01-08T05:00", "America/New_York", ["en"]), "/", "elsewhere Christmas ends at Epiphany");
  assert.equal(signs("2027-01-05T20:00"), "star"); assert.equal(signs("2027-01-06T15:59"), "star"); assert.equal(signs("2027-01-06T16:00"), "orthojul"); assert.equal(signs("2027-01-07T23:59"), "orthojul"); assert.equal(signs("2027-01-08T05:00"), "");
});
test("7 January and the Old New Year belong to the phones that keep them; in Ukraine the country counts, not the language", () => {
  const mine = (i, tz, l) => at(i, tz, l).cards.map((c) => c.id + (c.mine ? "!" : "")).join();
  assert.equal(mine("2027-01-06T17:00", "Europe/Moscow", ["ru"]), "orthoeve!"); assert.equal(mine("2027-01-06T17:00", "Europe/Belgrade", ["sr"]), "orthoeve!"); assert.equal(mine("2027-01-06T17:00"), "trettondag,orthoeve", "Sweden: our own red day first, the guest after it"); assert.equal(mine("2027-01-06T10:00"), "trettondag"); assert.equal(mine("2027-01-06T10:00", "America/New_York", ["en"]), ""); assert.equal(mine("2027-01-06T17:00", "Europe/Stockholm", ["sv-SE", "ru"]), "orthoeve!,trettondag", "a Russian speaker in Sweden");
  assert.equal(mine("2027-01-06T17:00", "Europe/Kyiv", ["ru", "uk"]), "orthoeve", "Ukraine: most people keep 25 December"); assert.equal(at("2027-01-13T20:00", "Europe/Kyiv", ["ru"]).key, "normal");
  assert.equal(look("2027-01-13T20:00", "Europe/Moscow", ["ru"]), "party/newyear"); assert.equal(signs("2027-01-13T20:00", "Europe/Moscow", "RU", ["ru"]), "oldny"); assert.equal(at("2027-01-14T00:30", "Europe/Moscow", ["ru"]).map.fireworks, true); assert.equal(at("2027-01-14T01:00", "Europe/Moscow", ["ru"]).map.fireworks, false);
});
test("Knut 13 January 18:00 - 05:00: the goat in the north, the tree on the street, the lights out", () => {
  assert.equal(look("2027-01-13T17:59"), "santa/xmas"); assert.equal(look("2027-01-13T18:00"), "goat/"); assert.equal(look("2027-01-14T04:59"), "goat/"); assert.equal(look("2027-01-14T05:00"), "/"); assert.equal(look("2027-01-13T20:00", "Europe/Helsinki", ["fi"]), "goat/"); assert.equal(look("2027-01-13T20:00", "America/New_York", ["en"]), "/");
  const a = at("2027-01-13T17:59").map, b = at("2027-01-13T18:00").map; assert.deepEqual([a.tree, a.lights, a.treeout], [true, true, false]); assert.deepEqual([b.tree, b.lights, b.treeout], [false, false, true]); assert.equal(signs("2027-01-13T20:00"), "knut"); assert.equal(signs("2027-01-13T20:00", "Europe/Stockholm", "ES"), "", "a Swede who looks at a town in Spain: no goat there");
});
test("the Lunar New Year 2027: eve 5 February; Korea and Mongolia one day later and with their own hat; lanterns to the 20th", () => {
  assert.equal(look("2027-02-05T17:59"), "/"); assert.equal(look("2027-02-05T18:00"), "lion/ln"); assert.equal(look("2027-02-06T04:59"), "lion/ln"); assert.equal(look("2027-02-06T12:00"), "/", "6 February is the day of the Sami: no lion in Sweden before 18:00"); assert.equal(look("2027-02-06T12:00", "America/New_York", ["en"]), "lion/ln"); assert.equal(look("2027-02-06T18:00"), "lion/ln"); assert.equal(look("2027-02-07T04:59"), "lion/ln"); assert.equal(look("2027-02-07T05:00"), "/"); assert.equal(look("2027-02-05T20:00", "Asia/Seoul", ["ko"]), "/"); assert.equal(look("2027-02-06T18:00", "Asia/Seoul", ["ko"]), "pouch/ln"); assert.equal(look("2027-02-07T20:00", "Asia/Ulaanbaatar", ["mn"]), "pouch/ln"); assert.equal(look("2027-02-07T20:00", "Asia/Shanghai", ["zh"]), "/");
  const l = (i) => at(i).map.lanterns; assert.deepEqual(["2027-02-05T17:59", "2027-02-05T18:00", "2027-02-08T04:59", "2027-02-09T20:00", "2027-02-14T20:00", "2027-02-20T23:00", "2027-02-21T05:00"].map(l), [false, true, true, false, false, true, false], "three evenings and the Lantern Festival, not sixteen days"); const c12 = (tz, la) => at("2027-02-12T20:00", tz, la).cards.map((c) => c.id).join(); assert.equal(c12(), "", "nobody in Ludvika knows renri"); assert.equal(c12("Asia/Shanghai", ["zh"]), "renri");
  assert.equal(at("2027-02-06T00:30", "Asia/Shanghai", ["zh"]).map.fireworks, true); assert.equal(at("2027-02-06T00:30", "Asia/Seoul", ["ko"]).map.fireworks, false); assert.equal(at("2027-02-07T00:30", "Asia/Seoul", ["ko"]).map.fireworks, true); assert.equal(at("2027-02-06T00:30").map.fireworks, false, "Sweden sleeps");
  assert.equal(at("2027-02-06T12:00").cards.map((c) => c.id).join(), "sami,lunar", "6 February: the Sámi national day comes first in Sweden"); assert.equal(at("2027-02-06T12:00", "America/New_York", ["en"]).cards[0].id, "lunar");
});
test("Fettisdagen and 14 February", () => {
  assert.equal(look("2027-02-09T04:59"), "/"); assert.equal(look("2027-02-09T05:00"), "semla/semla"); assert.equal(look("2027-02-10T05:00"), "/"); assert.equal(look("2028-02-29T12:00"), "semla/semla", "2028: on the leap day"); assert.equal(look("2027-02-09T12:00", "America/New_York", ["en"]), "/"); assert.equal(signs("2027-02-09T12:00", "Europe/Stockholm", "FR"), "");
  assert.equal(look("2027-02-09T12:00", "Europe/Copenhagen", ["da"]), "/", "in Denmark and Norway the buns come on the Sunday before"); assert.equal(look("2027-02-09T12:00", "Europe/Tallinn", ["et"]), "semla/semla");
  assert.equal(look("2027-02-14T12:00"), "hearts/heart"); assert.equal(look("2027-02-14T12:00", "Asia/Tokyo", ["ja"]), "hearts/heart"); assert.equal(look("2027-02-15T05:00"), "/");
});
test("the rest of the year keeps its signs, and only where they belong", () => {
  const want = [["2027-01-01T00:00", "year"], ["2027-01-03T23:59", "year"], ["2027-01-04T00:00", ""], ["2027-03-25T14:59", ""], ["2027-03-25T15:00", "easter"], ["2027-03-29T23:00", "easter"], ["2027-03-30T00:00", ""], ["2027-06-24T12:00", ""], ["2027-06-25T12:00", "maypole"], ["2027-06-26T12:00", "maypole"], ["2027-08-06T20:00", ""], ["2027-08-07T20:00", "moon"], ["2027-08-15T20:00", ""],
    ["2027-08-28T20:00", "moon"], ["2027-10-29T20:00", "pumpkin"], ["2027-11-01T04:00", "pumpkin"], ["2027-11-28T12:00", "advent"], ["2027-11-29T12:00", ""], ["2027-12-13T12:00", "lucia"], ["2027-12-24T12:00", ""]];
  for (const [i, s] of want) assert.equal(signs(i), s, i); assert.equal(signs("2027-06-25T12:00", "Asia/Tokyo", "", ["ja"]), "", "no maypole in Tokyo"); assert.equal(signs("2027-06-25T12:00", "Asia/Tokyo", "SE", ["ja"]), "maypole", "a Japanese guest who looks at Ludvika sees it"); assert.equal(signs("2027-10-30T20:00", "Asia/Riyadh", "", ["ar"]), ""); assert.equal(signs("2027-03-28T12:00", "Europe/Belgrade", "RS", ["sr"]), "", "Easter in Serbia is on 2 May"); assert.equal(signs("2027-03-28T12:00", "Europe/Athens", "", ["el"]), "");
});
test("the countdown: everybody at New Year, the Old New Year in Moscow, the Lunar New Year in Shanghai and Seoul", () => {
  const m = (i, tz, l) => { const e = C.me(tz, l), q = C.midnight(C.msOf(i, tz), e); return [new Date(q.ms).toISOString().slice(0, 16), q.id, (q.ms - q.from) / 36e5].join(); };
  assert.equal(m("2026-12-31T19:00", "America/New_York", ["en"]), "2027-01-01T05:00,newyear,6"); assert.equal(m("2026-12-31T19:00", "Europe/Stockholm", ["sv"]), "2026-12-31T23:00,newyear,6"); assert.equal(m("2026-12-31T19:00", "Australia/Sydney", ["en"]), "2026-12-31T13:00,newyear,6");
  assert.equal(m("2027-01-13T22:00", "Europe/Moscow", ["ru"]), "2027-01-13T21:00,oldny,2"); assert.equal(m("2027-01-13T22:00", "Europe/Stockholm", ["sv"]), "2027-12-31T23:00,newyear,6"); assert.equal(m("2027-02-05T22:00", "Asia/Shanghai", ["zh"]), "2027-02-05T16:00,lunar,2"); assert.equal(m("2027-02-06T22:00", "Asia/Seoul", ["ko"]), "2027-02-06T15:00,seollal,2");
  const e = C.me("Europe/Stockholm", ["sv"]), t = C.msOf("2027-01-01T00:00", "Europe/Stockholm"); assert.equal(C.midnight(t + 30000, e).ms, t, "it stays for a minute after 00:00"); assert.ok(C.midnight(t + 61000, e).ms > t + 3e10);
});
test("wall time and summer time: 28 March and 31 October 2027 (the hour 02-03 is gone, then it comes twice)", () => {
  assert.equal(C.msOf("2027-03-28T03:30", "Europe/Stockholm"), Date.parse("2027-03-28T01:30:00Z")); assert.equal(C.msOf("2027-10-31T12:00", "Europe/Stockholm"), Date.parse("2027-10-31T11:00:00Z")); assert.equal(C.msOf("2027-06-25T21:00", "Europe/Stockholm"), Date.parse("2027-06-25T19:00:00Z")); assert.equal(C.parts(Date.parse("2026-12-31T23:30:00Z"), "Europe/Stockholm").h, 0);
});
test("the table itself: each look has a hat, a colour and a mark that exist; each card has its text; no holiday text names a drink", () => {
  const read = (f) => fs.readFileSync(DOCS + "/" + f, "utf8"), dress = read("js/seasondress.js"), css = read("season.css"), tapjs = read("js/seasontap.js"), card = (lang) => loadScript("js/seasoncard.js", { I18N: { lang } }).PNHoliday, X = card("sv"), E = card("en");
  C._rows.forEach((r) => { if (r.look) { const [h, c, m] = r.look; if (h) assert.ok(new RegExp("\\b" + h + ": \\[-").test(dress), "hat " + h); if (c) assert.ok(css.includes("body.ss-c-" + c + " #btn-beer"), "colour " + c); assert.ok(new RegExp("\\b" + m + ": \\[").test(tapjs), "mark " + m); }
    if (r.card) assert.ok(X._x[r.card], "card " + r.card); });
  const all = JSON.stringify([X._x, X._piece, E._x, E._piece]); assert.ok(!/\b(öl|beer|skål|cheers|vodka|drick|drink|dricka)\b/i.test(all), "no drink word"); Object.keys(X._x).forEach((id) => { const x = X._x[id], e = E._x[id]; assert.ok(x.head !== e.head && x.text !== e.text && x.text.length <= 74 && e.text.length <= 80, id); x.li.forEach((l, i) => assert.ok(l && e.li[i] && l !== e.li[i], id)); x.hi.forEach((h) => assert.ok(h.length >= 3 && h[1] && h[2], id)); });
});
// contrast of the label on the middle colour of each new button look (WCAG AA 4.5:1)
test("the four new button colours: the label reads (4.5:1 or more)", () => {
  const css = fs.readFileSync(DOCS + "/season.css", "utf8"), v = (n) => new RegExp("--ss-" + n + ": ?(#[0-9a-f]{6})").exec(css)[1], lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((s, x, i) => s + x * [0.2126, 0.7152, 0.0722][i], 0);
  for (const k of ["ep", "ln", "se", "he"]) { const a = lum(v(k + "-ink")), b = lum(v(k + "-2")), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); assert.ok(r >= 4.5, k + " " + r.toFixed(2)); }
});

test("Easter (I-199, 2 January 2027): the nest hat from Maundy Thursday 15:00 to the end of Easter Monday; not on a Greek phone, which has its Easter later", () => {
  assert.equal(look("2027-03-25T14:00"), "/"); assert.equal(look("2027-03-25T16:00"), "easter/"); assert.equal(look("2027-03-28T20:00"), "easter/"); assert.equal(look("2027-03-29T23:00"), "easter/"); assert.equal(look("2027-03-30T08:00"), "/");
  assert.equal(look("2027-03-28T20:00", "Europe/Athens", ["el"]), "/"); assert.equal(at("2027-04-02T20:00").dress, "", "in 2026 Easter was in April: the day moves with the year"); assert.equal(look("2026-04-05T20:00"), "easter/");
});
