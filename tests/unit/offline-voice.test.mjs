// lane offline, access: js/say.js (one quiet voice for the pop-up texts) and js/textsize.js (the words follow the phone).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { makeWin } from "./minidom.mjs";
const DOCS = process.env.PN_DOCS || new URL("../../docs/", import.meta.url).pathname.replace(/\/$/, "");
const src = (f) => readFileSync(DOCS + "/js/" + f, "utf8"), nap = (ms) => new Promise((r) => setTimeout(r, ms));

// the page: #sheet with its two lines, #toasts, the two lines for the whole page; `seen` = the browser's news about #toasts
function page(lang) {
  const w = makeWin({ I18N: { lang: lang || "sv" } }), d = w.document, add = (to, id) => { const e = d.createElement("div"); e.setAttribute("id", id); to.appendChild(e); return e; };
  const sheet = add(d.body, "sheet"); sheet.hidden = true; add(sheet, "sheet-say"); add(sheet, "sheet-say-now");
  const toasts = add(d.body, "toasts"); add(d.body, "say"); add(d.body, "say-now");
  let cb = null; w.MutationObserver = class { constructor(f) { this.f = f; } observe(n) { if (n === toasts) cb = this.f; } };
  vm.runInNewContext(src("say.js"), w, { filename: "say.js" });
  const toast = (text, cls, btns) => {
    const t = d.createElement("div"); t.className = "toast" + (cls ? " " + cls : ""); const s = d.createElement("span"); s.textContent = text; t.appendChild(s);
    (btns || []).forEach((b) => { const e = d.createElement("button"); e.textContent = b; t.appendChild(e); });
    toasts.appendChild(t); if (cb) cb([{ target: toasts, addedNodes: [t] }]); return t;
  };
  return { w, d, sheet, toast, changed: (n) => cb([{ target: n, addedNodes: [] }]), of: (id) => d.getElementById(id).textContent };
}

test("a pop-up text goes to the quiet line, without the emoji, and only a moment later (the same words twice are read twice)", async () => {
  const p = page(); p.toast("🍺 Skål med Lisa! 👋🏽");
  assert.equal(p.of("say"), "", "empty first"); await nap(120);
  assert.equal(p.of("say"), "Skål med Lisa!"); assert.equal(p.of("say-now"), ""); assert.equal(p.of("sheet-say"), "");
});
test("with a sheet open the text is read inside the sheet (what stands outside an open window is silent)", async () => {
  const p = page(); p.sheet.hidden = false; p.toast("Sparat"); await nap(120);
  assert.equal(p.of("sheet-say"), "Sparat"); assert.equal(p.of("say"), "");
});
test("only a failed act and an alarm interrupt", async () => {
  const p = page(); p.toast("Kunde inte spara. Försök igen.", "err"); await nap(120); assert.equal(p.of("say-now"), "Kunde inte spara. Försök igen."); assert.equal(p.of("say"), "");
  const q = page(); q.toast("Dina vänner har fått ett larm."); await nap(120); assert.equal(q.of("say-now"), "Dina vänner har fått ett larm.");
  const r = page(); r.toast("Alarik har checkat in på Lärkan"); await nap(120); assert.equal(r.of("say-now"), "", "a name is no alarm"); assert.equal(r.of("say"), "Alarik har checkat in på Lärkan");
});
test("the buttons of the text are named", async () => {
  const p = page(); p.toast("Ölen är sparad.", "", ["Ångra"]); await nap(120); assert.equal(p.of("say"), "Ölen är sparad. Knapp: Ångra");
  const q = page("en"); q.toast("Anton opened a game", "", ["Join", "Not now"]); await nap(120); assert.equal(q.of("say"), "Anton opened a game. Buttons: Join, Not now");
});
test("the words of a text change in place ('Ölen räknas…' becomes the answer): read; a new icon or a new button word: not read", async () => {
  const p = page(), t = p.toast("Ölen räknas…"), s = t.querySelector("span"); await nap(120); assert.equal(p.of("say"), "Ölen räknas…");
  s.textContent = "Ölen är sparad."; p.changed(s); await nap(120); assert.equal(p.of("say"), "Ölen är sparad.");
  p.d.getElementById("say").textContent = "x"; const b = p.d.createElement("button"); b.textContent = "Ångra"; t.appendChild(b); p.changed(t); await nap(120); assert.equal(p.of("say"), "x");
});
test("drawn again at once = not read again; two texts in the same moment = both are read", async () => {
  const p = page(); p.toast("Sparat"); await nap(120); p.d.getElementById("say").textContent = "x"; p.toast("Sparat"); await nap(120); assert.equal(p.of("say"), "x");
  const q = page(); q.toast("Ett"); q.toast("Två"); await nap(120); assert.equal(q.of("say"), "Ett Två");
});

// the phone: iPhone = the size of font:-apple-system-body; Android = env(preferred-text-scale)
function phone(o) {
  const w = makeWin({ innerWidth: o.width || 390, innerHeight: 844, CSS: { supports: (k, v) => !!o.ios && v === "-apple-system-body" } }), root = w.document.documentElement, props = {};
  root.style = { setProperty: (k, v) => { props[k] = v; }, removeProperty: (k) => { delete props[k]; } };
  w.getComputedStyle = (e) => ({ fontSize: (/-apple-system-body/.test(e.style.cssText) ? o.ios : 100 * (o.android || 1)) + "px" });
  vm.runInNewContext(src("textsize.js"), w, { filename: "textsize.js" });
  return { w, o, props, big: () => root.classList.contains("pn-ts"), ts: w.PN.textsize };
}
test("the normal text size changes nothing: no class, no zoom (iPhone, Android, old phones, smaller text)", () => {
  for (const o of [{ ios: 17 }, { ios: 14 }, { android: 1 }, { android: 0.85 }, {}]) { const p = phone(o); assert.equal(p.ts.value(), 1); assert.equal(p.big(), false); assert.deepEqual(p.props, {}); }
});
test("bigger text on the phone = bigger words, never narrower than the 320 px layout, never over 1.35", () => {
  assert.equal(phone({ ios: 19 }).ts.value(), 1.11); assert.equal(phone({ ios: 21 }).ts.value(), 1.21); assert.equal(phone({ ios: 53 }).ts.value(), 1.21, "390 / 320");
  assert.equal(phone({ ios: 53, width: 430 }).ts.value(), 1.34); assert.equal(phone({ ios: 53, width: 1000 }).ts.value(), 1.35); assert.equal(phone({ ios: 53, width: 320 }).ts.value(), 1);
  const a = phone({ android: 1.15 }); assert.equal(a.ts.value(), 1.15); assert.equal(a.big(), true); assert.equal(a.props["--pn-ts"], "1.15"); assert.equal(a.props["--pn-ts-h"], "844px");
  a.w.innerHeight = 500; a.w._fire("resize"); assert.equal(a.props["--pn-ts-h"], "500px", "the keyboard, or the bar of Safari");
});
test("back from the phone's settings: the new size at once; back to normal = the app of today", () => {
  const p = phone({ ios: 17 }); p.o.ios = 21; p.w.document._l.visibilitychange.forEach((f) => f()); assert.equal(p.ts.value(), 1.21); assert.equal(p.big(), true);
  p.o.ios = 17; p.w.document._l.visibilitychange.forEach((f) => f()); assert.equal(p.ts.value(), 1); assert.equal(p.big(), false); assert.deepEqual(p.props, {});
});
test("the style rules for big text stand behind html.pn-ts only, and the chat is left out", () => {
  const css = readFileSync(DOCS + "/ds.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, ""), rules = css.match(/[^{}]*\{[^{}]*zoom:[^{}]*\}/g) || [];
  assert.ok(rules.length >= 1); rules.forEach((r) => assert.match(r.trim(), /^html\.pn-ts /)); assert.match(css, /#sheet-body:not\(:has\(\.chat-list\)\)/);
});
