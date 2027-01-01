// lane hands (1 Jan 2027): js/hands.js (the real screen of an iPhone, left hand). Specs: research T1-buttons, R12-design 6.1, T2-structure 8.
// The same things in a browser: tests/e2e/hands-pw.js.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { loadScript, DOCS } from "./load.mjs";
const rd = (f) => readFileSync(DOCS + "/" + f, "utf8");
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36";

// a small page: a screen, a dock that ends at `end`, one field that may have the focus
function phone(o) {
  const cls = new Set(), store = Object.assign({}, o.store), on = {};
  const document = { hidden: false, activeElement: o.typing ? { tagName: "INPUT" } : { tagName: "BODY" }, addEventListener() {},
    documentElement: { clientHeight: o.end, classList: { contains: (c) => cls.has(c), toggle: (c, v) => { if (v === undefined ? !cls.has(c) : v) cls.add(c); else cls.delete(c); } } },
    querySelector: (s) => s === ".dock" ? { getClientRects: () => [1], getBoundingClientRect: () => ({ bottom: o.end }) } : null };
  const w = loadScript("js/hands.js", { document, navigator: { userAgent: o.ua || IPHONE, standalone: o.home }, screen: { height: o.screen }, innerHeight: o.ih || o.end, innerWidth: o.iw || 428,
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    location: { search: o.search || "" }, addEventListener: (n, f) => { on[n] = f; }, dispatchEvent() {}, setTimeout: () => 0, clearTimeout() {} });
  return { w, cls, store, o, document };
}

test("iPhone: the page is 40-70 px too short only on the Home Screen, in portrait (13 Pro Max, 12, 15, 16 Pro)", () => {
  const S = phone({ screen: 926, end: 879, home: true }).w.HANDS.iosShort;
  for (const [sh, end] of [[926, 879], [844, 797], [852, 793], [874, 812]]) assert.equal(S(sh, end, true, true), true, sh + "/" + end);
  for (const [sh, end] of [[844, 844], [926, 926], [844, 664], [428, 926], [667, 647]]) assert.equal(S(sh, end, true, true), false, sh + "/" + end);
  assert.equal(S(926, 879, false, true), false, "Safari with its bars"); assert.equal(S(926, 879, true, false), false, "landscape");
});
test("iPhone: the class comes only with the bug; never in Safari, on Android, in landscape, or when it is switched off", () => {
  const has = (o) => phone(o).cls.has("ios-short");
  assert.equal(has({ screen: 926, end: 879, home: true }), true);
  assert.equal(has({ screen: 926, end: 926, home: true }), false, "Apple repaired it");
  assert.equal(has({ screen: 926, end: 879, home: false }), false); assert.equal(has({ screen: 926, end: 879, home: undefined }), false);
  assert.equal(has({ screen: 926, end: 879, home: true, ua: ANDROID }), false); assert.equal(has({ screen: 926, end: 879, home: undefined, ua: ANDROID }), false);
  assert.equal(has({ screen: 926, end: 428, home: true, ih: 428, iw: 926 }), false, "landscape");
  assert.equal(has({ screen: 926, end: 879, home: true, store: { "olnu.iosfit": "0" } }), false, "the switch");
});
test("iPhone: while a text field has the focus (the keyboard) the class does not change", () => {
  const p = phone({ screen: 926, end: 879, home: true }); assert.equal(p.cls.has("ios-short"), true);
  p.document.activeElement = { tagName: "TEXTAREA" }; p.o.end = 543; p.w.HANDS.fit(); assert.equal(p.cls.has("ios-short"), true, "the keyboard is up");
  p.document.activeElement = { tagName: "BODY" }; p.o.end = 926; p.w.HANDS.fit(); assert.equal(p.cls.has("ios-short"), false, "a healthy page again");
});
test("left hand: olnu.lh = 1 gives the class before the first picture; nothing else does", () => {
  assert.equal(phone({ screen: 844, end: 844, store: { "olnu.lh": "1" }, ua: ANDROID }).cls.has("pn-lh"), true);
  assert.equal(phone({ screen: 844, end: 844, ua: ANDROID }).cls.size, 0);
  const html = rd("index.html"); assert.ok(html.indexOf("./js/hands.js") < html.indexOf("./js/pnds.js") && html.indexOf("./js/hands.js") > html.indexOf("./js/boot.js"));
  assert.ok(html.indexOf("./hands.css") < html.indexOf("./ds.css"), "before ds.css, else js/ds.js moves the file and loads it twice");
});
test("the touch area: 52 px, square, out to the edge of the glass on both sides", () => {
  const css = rd("hands.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.match(css, /\.pn-rail::before,#btn-more\.pn-more::before,#btn-locate::before\{[^}]*inset:-5px calc\(-1px - var\(--pn-edge\) - var\(--sar,0px\)\) -5px -5px/);
  assert.match(css, /html\.pn-lh body :is\(\.pn-rail,#btn-more\.pn-more,#btn-locate\)::before\{inset:-5px -5px -5px calc\(-1px - var\(--pn-edge\) - var\(--sal,0px\)\)\}/);
});
test("left hand: ?hand=left is the way to try it; ?hand=right goes back", () => {
  const p = phone({ screen: 844, end: 844, ua: ANDROID, search: "?hand=left" }); assert.equal(p.cls.has("pn-lh"), true); assert.equal(p.store["olnu.lh"], "1");
  const q = phone({ screen: 844, end: 844, ua: ANDROID, search: "?hand=right", store: { "olnu.lh": "1" } }); assert.equal(q.cls.has("pn-lh"), false); assert.equal("olnu.lh" in q.store, false);
});

/* ---------- voice: nothing is sent when the finger slides away ---------- */
const V = loadScript("js/voicerec.js", {}).VOICEREC;
test("voice: lift = send, slid away = throw away, a short tap = the two buttons, a phone call = throw away", () => {
  assert.equal(V._verdict(900, false, false), "send"); assert.equal(V._verdict(4900, true, false), "throw"); assert.equal(V._verdict(120, false, false), "lock");
  assert.equal(V._verdict(120, true, false), "throw"); assert.equal(V._verdict(900, false, true), "throw"); assert.equal(V._verdict(120, false, true), "throw");
});
test("voice: away starts at 64 px and ends at 48 px (no flicker at the edge)", () => {
  assert.equal(V._isAway(63, false), false); assert.equal(V._isAway(64, false), true); assert.equal(V._isAway(50, true), true); assert.equal(V._isAway(47, true), false);
});
test("voice: after.js has no pointerleave any more (it sent the recording), and the recording waits for the decision", () => {
  const s = rd("js/after.js"); assert.doesNotMatch(s, /pointerleave/); assert.match(s, /ctl\.ended\(function \(\) \{ post\(dur, mime\); \}\)/);
});

/* ---------- links: one list of names ---------- */
const at = (search) => { const w = { location: { href: "http://x/" + search, search, pathname: "/", hash: "" }, URLSearchParams }; return w; };
function calm(search) {
  const w = loadScript("js/links.js", Object.assign(at(search), { setInterval: () => 1, clearInterval() {} }));
  vm.runInContext(rd("js/calm.js"), w.__ctx || (w.__ctx = vm.createContext(w)), { filename: "calm.js" });
  w.CALM.init({ openSheet() {}, toast() {} }); return w;
}
const SEVEN = ["ikvall", "evs", "pickup", "friend", "friends", "find", "helg"];
test("links: a page that a push opened is not held for 4 s (the 7 names that calm.js did not know, and the old ones)", () => {
  for (const n of SEVEN.concat(["join", "chat", "rally", "bar", "focus", "sos", "ev", "inv", "walk", "skal", "film", "mom", "replay"])) assert.equal(calm("?" + n + "=1").CALM.sheet("T", () => {}, {}), false, n);
  assert.equal(calm("").CALM.sheet("T", () => {}, {}), true, "no link: an automatic sheet waits as before"); assert.equal(calm("?v=123&src=ig").CALM.sheet("T", () => {}, {}), true, "?v= and ?src= are no links");
});
test("links: every name that the server puts in a push is in the list", () => {
  const ts = readFileSync(DOCS + "/../supabase/functions/notify-group/index.ts", "utf8"), L = loadScript("js/links.js", at("")).PN.linkNames;
  const names = [...new Set([...ts.matchAll(/[`"']\/\?([a-z]+)=/g)].map((m) => m[1]))]; assert.ok(names.length > 12, names.join());
  assert.deepEqual(names.filter((n) => L.indexOf(n) < 0), []);
});
test("links: calm, pnui, install1 and firstnight ask js/links.js and have no own list", () => {
  for (const f of ["calm", "pnui", "install1", "firstnight"]) { const s = rd("js/" + f + ".js"); assert.match(s, /PN\.fromLink\(/, f); assert.doesNotMatch(s, /\[\?&\]\([a-z|]*(join|flytt)[a-z|]*\)=/, f); }
  const html = rd("index.html"); assert.ok(html.indexOf("./js/links.js") > 0 && html.indexOf("./js/links.js") < html.indexOf("./js/calm.js"));
  const w = loadScript("js/links.js", at("?inv=12")); assert.equal(w.PN.fromLink("join", "j"), false); assert.equal(w.PN.fromLink("inv"), true); assert.equal(w.PN.fromLink(), true);
});

/* ---------- words ---------- */
test("the ÖL! clock says when the pause ends, and never asks for the next one", () => {
  const s = rd("js/lateadd.js"), m = /function clock\(\)[\s\S]*?\n  \}/.exec(s)[0]; assert.match(m, /"Paus till "/); assert.doesNotMatch(m, /nästa|igen|next|again/i);
});
test("18+: a tap on the grey start button never opens the app", () => {
  const s = rd("js/app-account.js"), g = [...s.matchAll(/var go = btn\(t\("introGo"\)[\s\S]*?\n        \}\);/g)].map((m) => m[0]); assert.equal(g.length, 2);
  for (const b of g) assert.ok(b.indexOf("if (!cb.checked)") > 0 && b.indexOf("if (!cb.checked)") < b.indexOf("AGE_KEY"), "the check comes before olnu.age18 is written");
  assert.match(rd("js/join.js"), /if \(!cb\.checked\) \{ window\.HANDS\.askYear\(go\); return; \}/);
});
