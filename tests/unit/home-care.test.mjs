// Lane home, 1 Jan 2027 (R8 idea 5 + table 4.3): "Går hen att väcka?" comes first in Kompisvakt (js/care.js), and only advice that an official
// Swedish page gives. The old help for a friend at 10+ said "ta ett snack, bjud på vatten" and nothing about a friend who cannot be woken.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { phone, haversine } from "./home-rig.mjs";
import { DOCS, loadFunctions } from "./load.mjs";

const src = (f) => fs.readFileSync(path.join(DOCS, "js", f), "utf8"), care = () => src("care.js");
const sheet = (o = {}, m = {}) => {
  const p = phone({ files: ["later", "alarm", "hemma", "where", "sos", "care", "sincewhen"], ...o }); p.PN.U = { haversine, timeHM: (iso) => p.PN.home.hhmm(Date.parse(iso)) }; let title = ""; const body = p.doc.createElement("div"); p.doc.body.appendChild(body); const A = { openSheet: (t, f) => { title = t; f(body); }, closeSheet() {}, flyTo() {}, btn: (t, c, f) => { const b = p.doc.createElement("button"); b.className = c; b.textContent = t; b.addEventListener("click", f); return b; } };
  const claimed = []; p.PN.care.sheet({ id: 5, friend_name: "Oskar", beer_count: 11, lat: 60.1511, lng: 15.1876, created_at: "2026-11-20T23:52:00Z", ...m }, { A, claim: (x) => claimed.push(x), mine: !!o.mine });
  return { p, body, title, claimed, link: () => body.all().find((e) => e.tagName === "A" && e.href === "tel:112") };
};

test("the question is the first thing in the sheet, before 'Jag kollar', the map and the taxi", () => {
  const s = sheet(); assert.match(s.title, /Kompisvakt: Oskar/); assert.ok(s.body.children[0].cls.has("ca")); assert.match(s.body.children[0].textContent, /^Går Oskar att väcka\? Andas Oskar normalt\?JaNej, eller jag är osäker/);
  assert.match(s.body.textContent, /Oskar har loggat 11 drycker\. Pinnen står vid La Parma, Ludvika, ute sedan 00:52\./); s.p.btn(/^Jag kollar till Oskar/).click(); assert.equal(s.claimed.length, 1);
});
test("the time of the FIRST drink is never the time of the last one: no 'Sist' (review of 1 Jan 2027, fault 4)", () => {
  const t = (m) => { const s = sheet({}, { created_at: "2026-11-20T18:10:00Z", ...m }); return s.body.textContent; };   // first drink 19:10, now 01:32, 11 drinks
  assert.match(t(), /Ute sedan 19:10|ute sedan 19:10/); assert.doesNotMatch(t(), /Sist|kl 19:10/); assert.match(t({ precise: false }), /har loggat 11 drycker\. Ute sedan 19:10\./); assert.match(t({ created_at: null }), /11 drycker\. Pinnen står vid La Parma, Ludvika\./);
});
test("wine and cider count too: the number in the card, and the card itself from 10 drinks (the server counts them the same way)", () => {
  assert.match(sheet({}, { beer_count: 10, other_count: 4 }).body.textContent, /har loggat 14 drycker/);
  const scope = { medPins: null, off: { claim_medevac: true }, U: { drinks: (b) => (b.beer_count | 0) + (b.other_count | 0) }, medSeen: () => ({}) }, run = loadFunctions(["scanMedevac"], scope), pin = (o) => ({ id: 5, friend_name: "Lisa", ...o });
  const seen = (b) => { run.scanMedevac([b]); return run.ctx.medPins.length; }; assert.deepEqual([seen(pin({ beer_count: 0, other_count: 10 })), seen(pin({ beer_count: 9, other_count: 0 })), seen(pin({ beer_count: 10 })), seen(pin({ beer_count: 9, other_count: 4, is_mine: true }))], [1, 0, 1, 0]);
});
test("No, or not sure: 112 at once, stay, and where WE are (my own good place, never the friend's old pin)", () => {
  const s = sheet({ fix: { lat: 60.14997, lng: 15.18679, acc: 15 } }); assert.equal(s.link(), undefined, "no 112 button before the answer: one filled button"); s.p.btn(/^Nej, eller jag är osäker/).click();
  assert.match(s.link().textContent, /Ring 112 nu/); assert.match(s.body.textContent, /Stanna hos Oskar\./); assert.match(s.body.textContent, /Säg var ni är: Pitchers, Ludvika\. 60\.14997, 15\.18679/);
  const r = sheet({ fix: { lat: 60.14997, lng: 15.18679, acc: 900 } }); r.p.btn(/^Nej/).click(); assert.ok(r.link()); assert.doesNotMatch(r.body.textContent, /Säg var ni är/, "a rough place would send the ambulance to the wrong street");
});
test("'osäker' has one meaning on the card: 112. 1177 is for a person who is worried when it is not urgent (reader 'safety' 4, 2 Jan 2027)", () => {
  const s = sheet(), t = () => s.body.textContent; assert.match(t(), /Inte akut men orolig\? Ring 1177/); s.p.btn(/^Nej, eller jag är osäker/).click(); assert.match(t(), /Ring 112 nu/);
  assert.doesNotMatch(t(), /Osäker\?/); assert.equal((t().match(/osäker/gi) || []).length, 1, "only on the button that leads to 112"); assert.match(s.p.PN.care.dizzy().at(-1), /Blir det värre\? Ring 112\. Inte akut men orolig\? Ring 1177\./);
});
test("Yes: do not leave them, take them into the warmth, and when to call 112", () => {
  const s = sheet(); s.p.btn(/^Ja$/).click(); for (const t of ["Lämna inte Oskar ensam.", "Ta med Oskar in i värmen.", "Går Oskar inte att väcka, eller är Oskar frusen och förvirrad? Ring 112."]) assert.ok(s.body.textContent.includes(t), t);
  s.p.btn(/^Nej/).click(); assert.ok(s.link()); assert.doesNotMatch(s.body.textContent, /Ta med hen in i värmen/, "the other answer takes its place");
});
test("after 'Jag kollar' the same card comes again, for the moment when I stand there", () => {
  const s = sheet({ mine: true }); assert.match(s.body.children[0].textContent, /Gruppen vet att du kollar till Oskar\./); assert.match(s.body.textContent, /Går Oskar att väcka/); assert.equal(s.p.btn(/^Jag kollar till/), null);
  assert.match(src("after.js"), /if \(d\.ok\) \{\s*openMedSheet\(b, true\);/); assert.doesNotMatch(src("after.js"), /Ta med ett glas vatten/);
});
test("it works with no network and in English", () => {
  const s = sheet({ online: false, lang: "en" }); s.p.btn(/^No, or I am not sure/).click(); assert.match(s.link().textContent, /Call 112 now/); assert.equal(s.p.calls.length, 0);
});
test("only proven advice: each line of advice names its source, and the sources are official", () => {
  const block = care().slice(care().indexOf("var LINES = {"), care().indexOf("  function T(k)")), K = phone().PN.care;
  for (const k of ["q", "call", "stay", "alone", "warm", "worse", "unsure"]) assert.match(block.split("\n").find((l) => new RegExp("^\\s*" + k + ": |, " + k + ": ").test(l)) || "", /\/\/ .*\[[1-9]\]/, k + " has no source");
  const urls = [...care().slice(0, care().indexOf("(function")).matchAll(/https:\/\/www\.([a-z0-9.]+)\//g)].map((m) => m[1]); assert.ok(urls.length >= 4); assert.deepEqual([...new Set(urls)].sort(), ["1177.se", "sosalarm.se", "umo.se"]);
  const all = Object.values(K.LINES).flat().concat(K.dizzy()).join(" ");
  assert.doesNotMatch(all, /vatten|water|(?<!\p{L})(ät|mat)(?!\p{L})|food|kaffe|dusch|promenad|frisk|fresh|sidan|kräk|vomit/iu, "not proven for a friend who may be unconscious: a nurse or a doctor must add it");
  assert.doesNotMatch(all, /\p{Extended_Pictographic}/u); assert.doesNotMatch(all, /(?<!\p{L})(ä|int'|nåt|nån|dä|soldat|truppen)(?!\p{L})/iu, "plain Swedish"); for (const v of Object.values(K.LINES)) assert.equal(v.length, 2);
});
test("the sources are read again once a year", () => {
  const m = (Date.now() - Date.parse(phone().PN.care.CHECKED)) / (30.44 * 86400e3); if (m > 12) console.warn("care.js: the official pages were read " + Math.round(m) + " months ago. Read them again and change CHECKED.");
  assert.ok(m < 18, "the health advice in js/care.js is older than 18 months: read the sources again");
});
test("the risky sentences are gone", () => {
  const packs = fs.readdirSync(DOCS + "/js/dialekt-packs").map((f) => src("dialekt-packs/" + f)).join("\n"), i18n = src("i18n.js");
  assert.doesNotMatch(packs, /varmt i glaset|Ambulanshelikoptern/); assert.doesNotMatch(i18n, /MEDEVAC/); assert.doesNotMatch(src("crew-content.js"), /gärna ute i friska luften|fresh air helps/);
  assert.doesNotMatch(src("crew.js"), /T\("snurrTips"\)/, "'sit outside in the fresh air' is not read any more, in no dialect"); assert.match(src("crew.js"), /PN\.care\.dizzy\(\)/); assert.match(src("crew.js"), /PN\.care\.short\(\)/);
  assert.doesNotMatch(src("after.js"), /bjud på vatten\. Den som trycker/);
});
