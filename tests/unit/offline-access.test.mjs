// Access guard (research T5-access 3.4, lane offline, 1 Jan 2027). It counts what a machine can see and stops NEW faults:
// pale text, fields and pictures without a name for VoiceOver, names that begin with an emoji, tiny text, pop-up texts that interrupt.
// It can NOT see if the app is good to use with the voice on: for that there is the 30-minute test in T5-access.md part 4.
// Red here? The message says file:line. Repair that line. LIMIT only goes down.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";

const LIMIT = {                                   // what stood in the app on 1 Jan 2027
  "text under 4.5:1": 0, "picture without alt": 0, "field without a name": 0, "pop-up texts interrupt": 0, "pinch zoom is blocked": 0, "page without a language": 0,
  "name begins with an emoji": 4,                 // basemap.js "Kartstil", wish.js "Önska" (titles, both languages)
  "edge of a field under 3:1": 2,                 // --ds-border-2 on a sheet and on a card. html with "more contrast" on has a stronger edge
  "no focus into the sheet": 1,                   // app-ui.js openSheet: the overlay work (T3) owns it
  "text under 12 px": 9
};

const DOCS = process.env.PN_DOCS || join(dirname(fileURLToPath(import.meta.url)), "..", "..", "docs");
const walk = (d, ext) => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (e.name === "docs" ? [] : walk(join(d, e.name), ext)) : e.name.endsWith(ext) ? [join(d, e.name)] : []);
function load() {
  const f = { js: {}, css: {}, html: {} }, put = (k, p) => { f[k][relative(DOCS, p)] = readFileSync(p, "utf8"); };
  walk(join(DOCS, "js"), ".js").concat(join(DOCS, "app.js")).forEach((p) => put("js", p)); walk(DOCS, ".css").forEach((p) => put("css", p)); put("html", join(DOCS, "index.html"));
  return f;
}

// WCAG contrast of two colours [r, g, b] in 0..1
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), lin = (v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const light = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const over = (fg, a, bg) => fg.map((v, i) => v * a + bg[i] * (1 - a));

function scan(f) {
  const out = {}, hit = (k, where, what) => (out[k] = out[k] || []).push(where + "  " + String(what).replace(/\s+/g, " ").trim().slice(0, 100));
  const line = (s, i) => s.slice(0, i).split("\n").length;
  // 1. the colour tokens
  const ds = f.css["ds.css"], tok = (n) => { const m = new RegExp("--ds-" + n + ":(#[0-9a-fA-F]{6})").exec(ds); assert.ok(m, "ds.css has the token --ds-" + n); return hex(m[1]); };
  const pairs = ["text", "text-2", "muted", "amber-t", "green-t", "red-t", "blue-t"].flatMap((t) => ["bg", "sheet", "card", "raised"].map((g) => [t, g]))
    .concat([["on-amber", "amber"], ["on-green", "green"], ["on-red", "red"], ["on-blue", "blue"]]);
  for (const [t, g] of pairs) { const v = ratio(tok(t), tok(g)); if (v < 4.5) hit("text under 4.5:1", "ds.css", t + " on " + g + " = " + v.toFixed(2)); }
  const edge = /--ds-border-2:\s*rgba\(255,\s*255,\s*255,\s*([\d.]+)\)/.exec(ds);
  if (edge) for (const g of ["sheet", "card"]) { const v = ratio(over([1, 1, 1], +edge[1], tok("bg")), tok(g)); if (v < 3) hit("edge of a field under 3:1", "ds.css", "--ds-border-2 on " + g + " = " + v.toFixed(2)); }
  // 2. names for the voice
  const EMO = /^(?:\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}])/u;
  for (const [name, s] of Object.entries({ ...f.js, ...f.html })) {
    const at = (m, k, t) => hit(k, name + ":" + line(s, m.index), t);
    for (const m of s.matchAll(/(?:["']?aria-label["']?\s*[:=,]\s*|(?<![\w-])title\s*[:=]\s*)["'`]([^"'`]+)["'`]/g)) if (EMO.test(m[1].trim())) at(m, "name begins with an emoji", m[1]);
    for (const m of s.matchAll(/<(input|textarea|select)\b[^>]*>/g)) {
      if (/type=\\?["']?(hidden|checkbox|radio|file|range|submit|button)/.test(m[0]) || !/placeholder=/.test(m[0]) || /aria-label|id=/.test(m[0])) continue;
      if (!/<label\b[^]*$/.test(s.slice(Math.max(0, m.index - 220), m.index).split("</label>").pop())) at(m, "field without a name", m[0]);
    }
    for (const m of s.matchAll(/el\("(input|textarea)",\s*\{([^{}]*)\}/g)) if (/placeholder:/.test(m[2]) && !/aria-label|\bid:/.test(m[2])) at(m, "field without a name", m[2]);
    for (const m of s.matchAll(/<img\s+[^>]*>/g)) if (!/\balt=/.test(m[0])) at(m, "picture without alt", m[0]);
    for (const m of s.matchAll(/el\("img",\s*\{([^{}]*)\}/g)) if (!/\balt:/.test(m[1])) at(m, "picture without alt", m[1]);
  }
  // 3. the page and the pop-up texts (js/say.js is the only voice)
  const html = f.html["index.html"], ui = f.js["js/app-ui.js"];
  if (/id="toasts"[^>]*aria-live/.test(html)) hit("pop-up texts interrupt", "index.html", "#toasts has aria-live: js/say.js reads the texts, in their turn");
  for (const [name, s] of Object.entries(f.js)) if (/getElementById\("toasts"\)[^]{0,120}setAttribute\("aria-live"/.test(s)) hit("pop-up texts interrupt", name, "#toasts gets aria-live by code");
  if (/el\.setAttribute\("role", opts\.err/.test(ui)) hit("pop-up texts interrupt", "js/app-ui.js", "toast(): a role on each text = read twice");
  if (/name="viewport"[^>]*(user-scalable=no|maximum-scale=1)/.test(html)) hit("pinch zoom is blocked", "index.html", "viewport");
  if (!/<html[^>]*\blang=/.test(html)) hit("page without a language", "index.html", "<html>");
  if (!/#sheet-title"?\)?\.focus|sheet-title[^;]{0,60}\.focus\(/.test(ui)) hit("no focus into the sheet", "js/app-ui.js", "openSheet");
  // 4. the size of the text
  for (const [name, css] of Object.entries(f.css)) { const s = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
    for (const m of s.matchAll(/font(?:-size)?:\s*(?:[^;{}]*?\s)?(\d+(?:\.\d+)?)px/g)) if (+m[1] > 0 && +m[1] < 12) hit("text under 12 px", name + ":" + line(s, m.index), m[0]); }
  return out;
}

const F = load(), NOW = scan(F);
for (const [k, max] of Object.entries(LIMIT)) test("access: " + k + " (allowed " + max + ")", () => {
  const h = NOW[k] || [];
  assert.ok(h.length <= max, h.length + " × " + k + ", allowed " + max + ":\n  " + h.join("\n  "));
});
test("access: the guard has no rule without a limit", () => assert.deepEqual(Object.keys(NOW).filter((k) => !(k in LIMIT)), []));

// the guard itself: each rule finds its fault
const change = (k, name, from, to) => { const g = { js: { ...F.js }, css: { ...F.css }, html: { ...F.html } }; assert.ok(g[k][name].match(from), name + " has " + from); g[k][name] = g[k][name].replace(from, to); return scan(g); };
test("guard: a paler grey is found", () => assert.match((change("css", "ds.css", /--ds-muted:#[0-9a-fA-F]{6}/, "--ds-muted:#6b7280")["text under 4.5:1"] || []).join(), /muted on raised = /));
test("guard: a new field with only a grey hint is found", () => assert.equal((change("js", "js/events.js", /"aria-label": two\("repNote"\), /, "")["field without a name"] || []).length, (NOW["field without a name"] || []).length + 1));
test("guard: a live pop-up box is found", () => assert.equal((change("html", "index.html", /id="toasts" class="toasts"[^>]*>/, 'id="toasts" class="toasts" aria-live="assertive">')["pop-up texts interrupt"] || []).length, 1));
test("guard: 11 px text is found", () => assert.equal(change("css", "ds.css", /$/, "\n.x{font-size:11px}")["text under 12 px"].length, NOW["text under 12 px"].length + 1));
