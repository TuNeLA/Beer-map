// sweepD (review13, 13 Dec): one icon meaning per icon + ONE emoji → icon map (PNI.EMOJI in docs/js/pnicons.js).
// T-03: the SOS lifebuoy means SOS only. T-50 / IC-07: the side maps in pnds.js, pnui.js and pnicons-more.js are merged.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { DOCS } from "./load.mjs";

const JS = path.join(DOCS, "js");
const src = (f) => fs.readFileSync(path.join(JS, f), "utf8");
function loadPNI() {
  const w = {}; w.window = w;
  const ctx = vm.createContext(w);
  for (const f of ["pnicons.js", "pnicons-more.js"]) vm.runInContext(src(f), ctx, { filename: f });
  return w.PNI;
}
const jsFiles = fs.readdirSync(JS).filter((f) => f.endsWith(".js"));
const strip = (k) => k.replace(/️/g, "");
// a leading emoji (with ZWJ parts) at the start of a label: L("…") / I18N.L("…") / T("…") / t("…")
const LABEL = /(?:\bL|\bI18N\.L|\bT|\bt)\(\s*(["'])\s*((?:\p{Extended_Pictographic})(?:️|‍\p{Extended_Pictographic}️?)*)/gu;

test("sweepD glyphs: the new one-meaning icons exist and differ from their neighbours", () => {
  const P = loadPNI();
  for (const n of ["car", "pickup", "check-on", "night-out", "pin-check", "route-home", "candle", "ghost", "lock"]) assert.ok(P.has(n), n + " exists");
  const d = (n) => JSON.stringify(P._I[n]);
  assert.notEqual(d("car"), d("taxi"), "car is not the taxi");
  assert.notEqual(d("pickup"), d("sos"), "pickup is not the lifebuoy");
  assert.notEqual(d("check-on"), d("chat"), "check-on is not the plain chat bubble");
  assert.notEqual(d("pin-check"), d("pin"), "checked in is not the plain pin");
});

test("T-03: the SOS lifebuoy is SOS only (never Hämta mig, Kolla till or a drink level)", () => {
  const P = loadPNI();
  const sosKeys = Object.keys(P.EMOJI).filter((k) => P.EMOJI[k] === "sos").map(strip);
  assert.deepEqual([...new Set(sosKeys)], ["\u{1F198}"], "only 🆘 maps to sos");
  assert.equal(P.emoji("\u{1F691}"), "check-on", "🚑 (Kolla till) = check-on");
  assert.equal(P.emoji("\u{1F698}"), "pickup", "🚘 (Hämta mig) = pickup");
  const bad = [];
  for (const f of jsFiles) {
    src(f).split("\n").forEach((line, i) => {
      if (/^\s*(\/\/|\/\*|\*)/.test(line)) return;   // comments
      const pick = /Hämta mig|hämta mig|Pick me up|pick me up|vill bli hämtad/.test(line);
      if (/"sos"/.test(line) && (pick || /Kolla till|Check on|\b(med|chaos-toast)\b/.test(line))) bad.push(f + ":" + (i + 1));
      if (pick && /\u{1F198}(?!\s*SOS)/u.test(line) && f !== "pnicons.js") bad.push(f + ":" + (i + 1) + " (🆘 = SOS; a pick-up line uses 🚘)");
    });
  }
  assert.deepEqual(bad, [], "a pick-up / check-on / drink-level line uses the SOS icon");
});

test("T-50: ONE emoji → icon map: no side map outside pnicons.js", () => {
  const PAIR = /["']\p{Extended_Pictographic}[️‍\p{Extended_Pictographic}]*["']\s*:\s*["'][a-z][a-z0-9-]*["']/u;
  const CP = /\[0x1F[0-9A-F]{3}, ["'][a-z-]+["']\]/;
  const side = jsFiles.filter((f) => f !== "pnicons.js" && (PAIR.test(src(f)) || CP.test(src(f))))
    // these hold emoji DATA (name → emoji art, reactions), not an emoji → icon map
    .filter((f) => !["games.js", "film.js"].includes(f));
  assert.deepEqual(side, [], "files with their own emoji → icon map");
});

test("T-50: every PNI.EMOJI value is a real glyph or \"\" (drop)", () => {
  const P = loadPNI();
  const bad = Object.entries(P.EMOJI).filter(([, v]) => v !== "" && !P.has(v));
  assert.deepEqual(bad, []);
  assert.ok(Object.keys(P.DOT).length >= 5, "status dots 🟢 🔴 🟡 ⚪ ⚫");
});

test("T-50: every leading emoji in a UI label is in the one map (icon, drop, or status dot)", () => {
  const P = loadPNI();
  const miss = {};
  for (const f of jsFiles) {
    const s = src(f); let m; LABEL.lastIndex = 0;
    while ((m = LABEL.exec(s))) {
      const e = m[2];
      if (P.emoji(e) !== null || strip(e) in P.DOT) continue;
      (miss[strip(e)] = miss[strip(e)] || new Set()).add(f);
    }
  }
  const list = Object.entries(miss).map(([k, v]) => k + " (" + [...v].join(", ") + ")");
  assert.deepEqual(list, [], "add these to PNI.EMOJI in pnicons.js (an icon name, or \"-\" to drop it in chrome)");
});
