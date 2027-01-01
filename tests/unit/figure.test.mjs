// Lane figure (1 Jan 2027): the character. Runs the REAL docs/ files in a vm, no browser.
//   FIG_DOCS=<other docs folder> node --test tests/unit/figure.test.mjs   runs the same checks on other code (to see them fail on the old code)
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { DOCS as HERE } from "./load.mjs";

const DOCS = process.env.FIG_DOCS || HERE;
function load(extra) {
  const w = { console, Math, JSON, Date, Object, Array, String, Number, parseInt, isFinite, RegExp, Promise, setTimeout, clearTimeout, localStorage: { getItem: () => null, setItem() {} },
    document: { addEventListener() {}, querySelectorAll() { return []; }, querySelector() { return null; } }, U: { esc: String, n1: (s) => s, ls: { get: () => null, set() {} } }, I18N: { lang: "sv" }, PN: { mod() {} } };
  w.window = w; Object.assign(w, extra || {});
  const ctx = vm.createContext(w);
  for (const f of ["avatar.js", "hockey-shirts.js", "unlock-parts.js", "avatar-parts3.js", "avatar-figure.js"]) {
    const p = path.join(DOCS, "js", f);
    if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, "utf8"), ctx, { filename: f });
  }
  return w;
}
const SKINS = [8, 9, 10, 11, 3, 13, 4, 15, 16, 17];   // the 10 real skin tones, light to deep
const BASE = { v: 2, sk: 9, hr: 2, hc: 0, ey: 0, br: 1, mt: 0, up: 0, uc: 0, bg: 12 };
const lin = (x) => (x > 0.04045 ? Math.pow((x + 0.055) / 1.055, 2.4) : x / 12.92);
const lumi = (h) => { const n = parseInt(h.slice(1), 16); return 0.2126 * lin((n >> 16) / 255) + 0.7152 * lin(((n >> 8) & 255) / 255) + 0.0722 * lin((n & 255) / 255); };
const contrast = (a, b) => { const x = lumi(a), y = lumi(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const layer = (A, s, name) => A._layers(s, {})[name] || "";
// every colour that the art of one part has and that the same face without that part does not have
const colours = (s) => [...s.matchAll(/(?:fill|stroke)="(#[0-9a-f]{6})"/g)].map((m) => m[1]);
const added = (A, spec, k, i, none) => { const a = colours(layer(A, { ...spec, [k]: none }, "face")), b = colours(layer(A, { ...spec, [k]: i }, "face")); a.forEach((c) => { const at = b.indexOf(c); if (at >= 0) b.splice(at, 1); }); return b; };

test("A: every mouth can be seen on each real skin tone (a dark line on dark skin had a contrast of 1.2)", () => {
  const A = load().AVATAR, bad = [];
  for (const sk of SKINS) for (let mt = 0; mt <= 21; mt++) {
    if (mt === 11 || mt === 12) continue;   // the kiss and the whistle are a small pink ring on all skins
    const c = Math.max(...added(A, { ...BASE, sk, ck: 1 }, "mt", mt, 11).map((x) => contrast(x, A.PAL.SKIN[sk])));
    if (!(c >= (mt === 8 || mt === 9 ? 1.5 : 2.3))) bad.push("skin " + sk + " mouth " + mt + " " + c.toFixed(2));   // 8 and 9 = lips: a colour area, not a line
  }
  assert.deepEqual(bad, []);
  for (const sk of SKINS) { const m = /M44,56 Q50,61 56,56" fill="none" stroke="(#[0-9a-f]{6})"/.exec(layer(A, { ...BASE, sk }, "face")); assert.ok(m && contrast(m[1], A.PAL.SKIN[sk]) >= 2.5, "the normal smile on skin " + sk); }
});

test("A: brows and eyes that are only lines can be seen on each real skin tone", () => {
  const A = load().AVATAR, bad = [];
  for (const sk of SKINS) {
    for (const hc of [0, 1, 2]) for (const br of [1, 4, 5, 6]) { const c = Math.max(...added(A, { ...BASE, sk, hc, ck: 1 }, "br", br, 0).map((x) => contrast(x, A.PAL.SKIN[sk]))); if (!(c >= 1.5)) bad.push("skin " + sk + " hair " + hc + " brows " + br + " " + c.toFixed(2)); }
    for (const ey of [1, 3, 11, 16, 17, 18]) { const c = Math.max(...added(A, { ...BASE, sk, ck: 1 }, "ey", ey, 6).filter((x) => x !== "#6fc3ff").map((x) => contrast(x, A.PAL.SKIN[sk]))); if (!(c >= 2.3)) bad.push("skin " + sk + " eyes " + ey + " " + c.toFixed(2)); }
  }
  assert.deepEqual(bad, []);
});
