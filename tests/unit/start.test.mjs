// lane start (1 Jan 2027, research R11-start 6.1 to 6.5): the first minutes of a new person.
// 1 the install steps of THIS iPhone (js/util.js iosDoor, js/getapp.js list). The same in a browser: tests/e2e/start-pw.js.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { loadScript, DOCS } from "./load.mjs";
import { makeWin } from "./minidom.mjs";
const rd = (f) => readFileSync(DOCS + "/" + f, "utf8");
const IP = (os, ver, tail) => `Mozilla/5.0 (iPhone; CPU iPhone OS ${os} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${ver ? "Version/" + ver + " " : ""}Mobile/15E148${tail === undefined ? " Safari/604.1" : tail}`;
const S27 = IP("18_7", "27.2"), S26 = IP("18_7", "26.6"), S18 = IP("18_7", "18.7"), S17 = IP("17_5", "17.5");
const CHROME = IP("27_2", "", " CriOS/141.0.7390.41 Safari/604.1"), MSG = IP("18_7", "", " [FBAN/MessengerForiOS;FBAV/540.0;FBBV/1]"), FB = IP("18_7", "", " [FBAN/FBIOS;FBAV/540.0;FBBV/1]");
const INSTA = IP("18_7", "", " Instagram 400.0.0 (iPhone14,3)"), SNAP = IP("18_7", "", " Snapchat/13.50 (like Safari/8618)"), TIK = IP("18_7", "", " musical_ly_41 BytedanceWebview/d8a21c6");
const IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15";
const AMSG = "Mozilla/5.0 (Linux; Android 15; SM-S938B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/141.0 Mobile Safari/537.36 [FB_IAB/MESSENGER;FBAV/540.0;]";
const U = loadScript("js/util.js").U, LINK = "https://tunela.github.io/Beer-map/?join=ABC234&by=Lisa&src=saf";

// a page with js/util.js + js/getapp.js. later = the timers that wait; run() lets them go
function page(ua, o) {
  const later = [], w = makeWin(Object.assign({ navigator: { userAgent: ua, onLine: true }, location: { hostname: "tunela.github.io", search: "", href: "https://tunela.github.io/", pathname: "/" }, setTimeout: (f, t) => { later.push([f, t]); return later.length; }, clearTimeout: (i) => { if (i) later[i - 1] = null; } }, o));
  const c = vm.createContext(w); ["js/util.js", "js/getapp.js"].forEach((f) => vm.runInContext(rd(f), c, { filename: f }));
  return { w, G: w.PN.getapp, later, run: () => later.splice(0).forEach((x) => x && x[0]()) };
}
const words = (n) => n.all().filter((x) => x.classList.contains("mn-inst-step")).map((x) => x.textContent);

/* ---------- 1. the steps ---------- */
test("where Dela is: the real version of Safari, not the number after iPhone OS", () => {
  const T = [[S27, 27, "menu"], [S26, 26, "dots"], [S18, 18, "share"], [S17, 17, "share"], [CHROME, 27, "top"], [IPAD, 27, "top"], [IP("18_7", "", ""), 0, "menu"], ["", 0, "menu"]];
  for (const [ua, n, door] of T) { assert.equal(U.iosMajor(ua), n, ua); assert.equal(U.iosDoor(ua), door, ua); }
});
test("Safari 27 (two of three iPhones in Sweden): three lines left of the address, then Dela, then Lägg till på hemskärmen", () => {
  const { G } = page(S27), l = G.list({}), t = words(l);
  assert.equal(l.getAttribute("data-door"), "menu"); assert.equal(t.length, 4);
  assert.match(t[0], /Tryck på\s+till vänster om adressen/); assert.match(t[0], /Ser du den inte\? Tryck på adressen först\./); assert.match(t[1], /Tryck på\s+Dela$/);
  assert.match(t[2], /Lägg till på hemskärmen.*den runda pilen/); assert.match(t[3], /Tryck Lägg till.*Öppna som webbapp/);
  assert.doesNotMatch(l.textContent, /nere i mitten/, "the button of iOS 18 is not there"); assert.match(l.textContent, /Har din Safari en egen Dela-knapp/);
});
test("Safari 26: three dots right of the address. Safari 18: Dela in the middle. Chrome and iPad: next to the address", () => {
  const first = (ua) => words(page(ua).G.list({}))[0], n = (ua) => words(page(ua).G.list({})).length;
  assert.match(first(S26), /till höger om adressen/); assert.match(first(S18), /Dela nere i mitten/); assert.match(first(CHROME), /Dela vid adressen/); assert.match(first(IPAD), /Dela vid adressen/);
  assert.deepEqual([S27, S26, S18, CHROME].map(n), [4, 4, 3, 3]);
});
test("the account comes along: the last row says what to open, and says the code only as plan B; English has the same rows", () => {
  const { G } = page(S27), t = words(G.list({ open: "group" }));
  assert.equal(t.length, 5); assert.match(t[4], /Öppna PintsNow från hemskärmen.*Namn och grupp följer med\. Frågar appen efter en kod\? Tryck Klistra in\./);
  assert.match(words(G.list({ open: "ev" }))[4], /Ditt svar följer med/);
  const en = page(S27, { I18N: { lang: "en" } }).G;
  for (const door of ["menu", "dots", "share", "top"]) { const a = G.rows(door, { open: "me" }), b = en.rows(door, { open: "me" }); assert.equal(a.length, b.length, door); b.forEach((r) => assert.doesNotMatch(r.join(" "), /[åäöÅÄÖ]/, r.join(" "))); }
});
test("one list for every place: no own copy of the steps and no jumping arrow in the guide, in Inställningar and in the texts", () => {
  assert.match(rd("js/app-settings.js"), /PN\.getapp\.list\(/); assert.match(rd("js/install1.js"), /G\.list\(/); assert.match(rd("js/join.js"), /G\.list\(/);
  assert.doesNotMatch(rd("js/i18n.js"), /guideIos|Tryck på Dela → Lägg till/); assert.doesNotMatch(rd("js/app-settings.js"), /guide-arrow|guideIos/); assert.doesNotMatch(rd("js/install1.js"), /mn-inst-arrow/);
  for (const f of ["join.css", "pnds.css", "styles.css"]) assert.doesNotMatch(rd(f), /jn-arrow|mn-inst-arrow|guide-arrow/, f);
  const html = rd("index.html"); assert.ok(html.indexOf("./js/getapp.js") > html.indexOf("./js/util.js") && html.indexOf("./js/getapp.js") < html.indexOf("./js/join.js"), "the invite card is built when join.js loads");
});
