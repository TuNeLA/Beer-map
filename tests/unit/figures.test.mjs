// T14 (1 Jan 2027): a running clock must not move sideways. The UI font (Chakra Petch) had no "tnum" feature: "1" = 382 and "0" = 652 wide,
// so every `font-variant-numeric: tabular-nums` in our CSS did nothing. scripts/font-tnum.py adds the feature to the font files.
// This test reads the real .woff2 files the way a browser does (Node has brotli), no package needed.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import zlib from "node:zlib";
import { DOCS } from "./load.mjs";

const KNOWN = ("cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB").split(" ");
function open(file) {   // the WOFF2 table directory + the one brotli stream
  const b = fs.readFileSync(file), n = b.readUInt16BE(12), size = b.readUInt32BE(20), t = {};
  let p = 48, off = 0;
  const u128 = () => { let r = 0; for (let i = 0; i < 5; i++) { const c = b[p++]; r = r * 128 + (c & 127); if (!(c & 128)) break; } return r; };
  for (let i = 0; i < n; i++) {
    const f = b[p++], k = f & 63, tag = k === 63 ? b.subarray(p, p += 4).toString("latin1") : KNOWN[k] || "x" + k, orig = u128();
    const changed = tag === "glyf" || tag === "loca" ? f >> 6 !== 3 : f >> 6 !== 0, len = changed ? u128() : orig;
    t[tag] = { off, changed }; off += len;
  }
  return { d: zlib.brotliDecompressSync(b.subarray(p, p + size)), t };
}
function figures(file) {
  const { d, t } = open(file), u = (o) => d.readUInt16BE(o), cm = t.cmap.off, hm = t.hmtx, nh = u(t.hhea.off + 34);
  let map = 0; for (let i = 0; i < u(cm + 2); i++) { const s = cm + d.readUInt32BE(cm + 8 + i * 8); if (u(s) === 4) map = s; }
  const gid = (c) => { const n = u(map + 6) / 2; for (let i = 0; i < n; i++) if (c <= u(map + 14 + i * 2)) {
    const st = u(map + 16 + n * 2 + i * 2), dl = u(map + 16 + n * 4 + i * 2), at = map + 16 + n * 6 + i * 2, ro = u(at);
    return c < st ? 0 : ro ? (u(at + ro + (c - st) * 2) + dl) & 65535 : (c + dl) & 65535; } return 0; };
  const adv = (g) => (hm.changed ? u(hm.off + 1 + Math.min(g, nh - 1) * 2) : u(hm.off + Math.min(g, nh - 1) * 4));
  const gs = t.GSUB.off, scripts = gs + u(gs + 4), feats = gs + u(gs + 6), looks = gs + u(gs + 8), sub = {}, has = [];
  for (let i = 0; i < u(scripts); i++) {   // every script's default language must reach the feature
    const s = scripts + u(scripts + 2 + i * 6 + 4), ls = s + u(s), ok = []; for (let k = 0; k < u(ls + 4); k++) ok.push(d.toString("latin1", feats + 2 + u(ls + 6 + k * 2) * 6, feats + 6 + u(ls + 6 + k * 2) * 6));
    has.push(d.toString("latin1", scripts + 2 + i * 6, scripts + 6 + i * 6) + ":" + ok.includes("tnum"));
  }
  for (let i = 0; i < u(feats); i++) if (d.toString("latin1", feats + 2 + i * 6, feats + 6 + i * 6) === "tnum") {
    const f = feats + u(feats + 2 + i * 6 + 4); for (let k = 0; k < u(f + 2); k++) {
      const lk = looks + u(looks + 2 + u(f + 4 + k * 2) * 2), st = lk + u(lk + 6), cov = st + u(st + 2), ids = [];
      if (u(cov) === 1) for (let q = 0; q < u(cov + 2); q++) ids.push(u(cov + 4 + q * 2));
      else for (let q = 0; q < u(cov + 2); q++) for (let g = u(cov + 4 + q * 6); g <= u(cov + 6 + q * 6); g++) ids.push(g);
      ids.forEach((g, q) => { sub[g] = u(st) === 1 ? (g + u(st + 4)) & 65535 : u(st + 6 + q * 2); });
    } }
  return { has, plain: [..."0123456789"].map((c) => adv(gid(c.charCodeAt(0)))), tab: [..."0123456789"].map((c) => { const g = gid(c.charCodeAt(0)); return sub[g] ? adv(sub[g]) : 0; }) };
}

for (const w of [400, 600, 700]) test("Chakra Petch " + w + ": tabular-nums gives ten figures of one width", () => {
  const f = figures(DOCS + "/fonts/chakra-petch-" + w + "-latin.woff2");
  assert.ok(f.has.every((x) => /:true$/.test(x)), "the feature is in the font for every script: " + f.has);
  assert.equal(new Set(f.tab).size, 1, "one width, got " + f.tab); assert.equal(f.tab[0], Math.max(...f.plain), "the cell is as wide as the widest figure: nothing touches");
  assert.ok(f.plain[1] < f.plain[0], "normal text keeps the normal (narrow) 1");
});
test("the stencil font has its own tnum figures", () => { assert.equal(new Set(figures(DOCS + "/fonts/black-ops-one-400-latin.woff2").tab).size, 1); });
test("every running clock asks for figures of one width", () => {
  const css = fs.readdirSync(DOCS).filter((f) => f.endsWith(".css")).map((f) => fs.readFileSync(DOCS + "/" + f, "utf8")).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*tabular-nums[^{}]*)\}/g)].map((m) => m[1].split(",").map((s) => s.trim())).flat();
  for (const s of ["[data-cd]", "[data-skcd]", "[data-cr-mmss]", "[data-ends]", ".ny-chip", ".gs-tnum", ".sk-cd", ".cb-cd", ".evs-d-cd", ".kind-btn .kb-n"]) assert.ok(rules.includes(s), s + " has font-variant-numeric: tabular-nums");
});
// 2 Jan 2027 (independent review): the font got its wide figures, and the old `html{font-variant-numeric:tabular-nums}` then pulled EVERY number in
// the app apart ("Ring 1 1 2", "2 1 6 kr", "1 2 ute ikväll"). Wide figures are only for a number that changes each second.
test("a number that stands still keeps the normal figures", () => {
  const CLOCK = /\[data-(cd|skcd|cr-mmss|ends|left)|\.(ny-chip|gs-tnum|sk-cd|cb-cd|bsk-cd|evs-d-cd|eta-cd|inv-cd|al-n|gw-ov-n|vr-s|bt-t|hx-skal|hx-chief)\b|\.cooldown \.ol-t/;
  const css = fs.readdirSync(DOCS).filter((f) => f.endsWith(".css")).map((f) => fs.readFileSync(DOCS + "/" + f, "utf8")).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
  const bad = [...css.matchAll(/([^{}]+)\{([^{}]*tabular-nums[^{}]*)\}/g)].map((m) => m[1].trim()).filter((s) => !CLOCK.test(s));
  assert.deepEqual(bad, [], "no wide figures outside a running clock");
});
