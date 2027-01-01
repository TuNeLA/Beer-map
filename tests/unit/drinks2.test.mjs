// Lane drinks2 (2 Jan 2027): what the reader "drinks" and the owner (I-192) found. Each test is red on the code of 03934aa1.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { DOCS, functionSource } from "./load.mjs";
const rd = (f) => fs.readFileSync(path.join(DOCS, f), "utf8");
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/* ---------- the pause: the time can be read at every level of the glass (owner I-192, reader drinks-g) ---------- */
test("the time on the glass: the drink is deeper behind the figures while its light edge passes them, and only then", () => {
  const src = rd("js/app-beer.js"), deep = vm.runInNewContext("(" + functionSource(src, "deepAt") + ")");
  assert.deepEqual(["14.0%", "36.0%", "38.5%", "41.0%", "50.0%", "62.0%", "69.0%", "90.0%"].map((f) => deep(f)), ["0.00", "0.00", "0.50", "1.00", "1.00", "1.00", "0.50", "0.30"]);
  assert.match(functionSource(src, "tickCooldown"), /setProperty\("--deep", deepAt\(fillAt\(left\)\)\)/);
  const css = rd("drinks.css").replace(/\/\*[\s\S]*?\*\//g, ""), rule = css.match(/#btn-beer\.cooldown:not\(\.undo\)::before\{([^}]*)\}/)[1];
  assert.match(rule, /opacity:var\(--deep,0\)/); assert.match(rule, /var\(--kd\)[^;]*var\(--fill,0%\)[^;]*transparent/, "only where there is drink"); assert.match(rule, /mask:radial-gradient/);
});
test("the time on the glass: cream on the deep colour of each drink >= 4.5:1", () => {
  const all = rd("drinks.css") + rd("season.css") + rd("styles.css"), hex = (n) => all.match(new RegExp(n + ":\\s*(#[0-9a-f]{6})", "i"))[1], foam = hex("--foam");
  for (const n of ["--mk-ol-d", "--mk-cider-d", "--mk-vin-d", "--mk-drink-d", "--ss-glogg-deep"]) { assert.ok(ratio(foam, hex(n)) >= 4.5, n + " " + ratio(foam, hex(n))); assert.ok(all.includes("--kd:var(" + n + ")"), n + " is used"); }
});
test("the time on the glass: the dark edge lies under ALL figures (each figure had its own stroke, and it cut a piece out of the one before it)", () => {
  const html = vm.runInNewContext("(" + functionSource(rd("js/app-beer.js"), "timeHTML") + ")", { U: { esc: (s) => s } })("5:23");
  assert.equal(html.replace(/<[^>]+>/g, ""), "5:23", "a screen reader and the tests read the time one time"); assert.deepEqual([...html.matchAll(/data-c="(.)"/g)].map((m) => m[1]), ["5", ":", "2", "3"]);
  const css = rd("beerui.css"); assert.match(css, /\.bt-t>span::before\{content:attr\(data-c\);[^}]*z-index:-1;[^}]*text-shadow:var\(--bu-edge-t\)/); assert.doesNotMatch(css, /#btn-beer\.cooldown:not\(\.undo\) #beer-label\{[^}]*text-stroke/);
});
