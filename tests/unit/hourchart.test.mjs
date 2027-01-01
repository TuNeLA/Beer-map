// T14 (1 Jan 2027): the chart "drinks per hour" in Min kväll (docs/js/nightlog.js + .nl-hcol in docs/evx.css) must be true.
// The fault: the bars were a % of the 88 px box and then cut at 60 px: 2 of 3 = 59 px, 3 of 3 = 60 px. And an hour without a drink was not there:
// 21 and 01 stood side by side. The test draws the real sheet and measures the bars with the real CSS.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { DOCS } from "./load.mjs";
import { makeWin } from "./minidom.mjs";

const CSS = fs.readFileSync(DOCS + "/evx.css", "utf8"), BOX = 96 - 6 - 2;   // .nl-hours: height 96, padding-top 6, border 2 x 1
const cut = +(/\.nl-hcol i\{[^}]*max-height:(\d+)px/.exec(CSS) || [0, 1e9])[1];
const px = (i) => { const m = /height:([\d.]+)(px|%)/.exec(i.getAttribute("style")); return Math.min(cut, m[2] === "%" ? BOX * m[1] / 100 : +m[1]); };

async function chart(hours) {
  const w = makeWin({ I18N: { lang: "sv" }, DIALEKT: { list: (k, a) => a, v: (k, n, o, d) => d, t: (k, v, d) => d } }), D = w.document;
  w.U = { esc: String, missing: () => false };
  const el = (tag, at, kids) => { const e = D.createElement(tag); Object.entries(at || {}).forEach(([k, v]) => { if (k === "text") e.textContent = v; else if (k === "html") e.innerHTML = v; else if (k === "onclick") e.addEventListener("click", v); else e.setAttribute(k, v); });
    (kids || []).forEach((c) => c && e.appendChild(typeof c === "string" ? D.createTextNode(c) : c)); return e; };
  vm.runInContext(fs.readFileSync(DOCS + "/js/nightlog.js", "utf8"), vm.createContext(w), { filename: "nightlog.js" });
  const night = "2027-01-02T04:00:00Z", stats = { drinks: hours.reduce((a, h) => a + h.n, 0), bars: 1, kinds: {}, hours };
  w.NIGHTLOG.init({ el, LIVE: true, parseData: (x) => x, rpc: () => Promise.resolve({ data: { v: 1, night, evening: "2027-01-01", tonight: false, source: "log", items: [], nights: [], stats } }),
    openSheet: (t, f) => f(D.body), btn: (t) => el("button", { text: t }) });
  w.NIGHTLOG.open(null); await new Promise((r) => setTimeout(r, 20));
  return { cols: D.body.querySelectorAll(".nl-hcol").map((c) => ({ h: c.querySelector("span").textContent, n: +(c.querySelector("b") || { textContent: 0 }).textContent, px: px(c.querySelector("i")) })), box: D.body.querySelector(".nl-hours") };
}

test("the bars are in proportion: 1, 2 and 3 of 3", async () => {
  const { cols } = await chart([{ h: "20", n: 1 }, { h: "21", n: 2 }, { h: "22", n: 3 }]), [a, b, c] = cols.map((x) => x.px);
  assert.ok(Math.abs(b / c - 2 / 3) < 0.03, "2 of 3 is two thirds of 3 of 3, got " + b.toFixed(1) + " and " + c + " px"); assert.ok(Math.abs(a / c - 1 / 3) < 0.03, "1 of 3, got " + a.toFixed(1));
  assert.ok(c >= 48 && c + 14 + 17 <= BOX, "the highest bar fills the box and its number (14 px) and the hour (17 px) still fit: " + c);
});
test("a pause is in the picture: every hour from the first to the last, also over midnight", async () => {
  const { cols, box } = await chart([{ h: "21", n: 2 }, { h: "22", n: 1 }, { h: "01", n: 1 }]);
  assert.deepEqual(cols.map((c) => c.h + ":" + c.n), ["21:2", "22:1", "23:0", "00:0", "01:1"]); assert.equal(cols[2].px, 0, "no drink = no bar");
  assert.equal(box.getAttribute("aria-label"), "Drycker per timme: kl 21: 2, kl 22: 1, kl 01: 1");
});
test("one hour = no chart; a long day = every third hour has its name", async () => {
  assert.equal((await chart([{ h: "21", n: 4 }])).cols.length, 0);
  const { cols } = await chart([{ h: "12", n: 1 }, { h: "02", n: 1 }]); assert.equal(cols.length, 15); assert.deepEqual(cols.map((c) => c.h.trim()).filter(Boolean), ["12", "15", "18", "21", "00"]);
});
