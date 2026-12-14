// sweepB (review 13 Dec 2026) T-02 / O-6: no drink count in a ticker headline (js/news.js countOk). The REAL Swedish and
// English templates are rendered with a count of 7 (i18n.js news, news-gt.js, levels-content.js at5/at10).
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { loadScript, DOCS } from "./load.mjs";

const U = loadScript("js/util.js").U;
const NEWS = loadScript("js/news.js", { U, I18N: { t: (k) => k } }).NEWS;
// DIALEKT stub: the template's own fallback text with the data filled in (no dialect pack)
const DIALEKT = { v: (k, i, d, fb) => String(fb).replace(/\{(\w+)\}/g, (m, x) => (d && d[x] != null ? d[x] : m)), list: (k, a) => a, form: (x) => x, within: (a, f) => f() };
function world(lang) {   // the language is fixed at load (lang.js): one sandbox per language (PN_DEV = the test flag)
  const st = { "olnu.lang": lang }, ls = { getItem: (k) => (k in st ? st[k] : null), setItem: (k, v) => { st[k] = String(v); }, removeItem: (k) => { delete st[k]; } };
  const document = { addEventListener() {}, visibilityState: "visible", documentElement: { lang: "sv", setAttribute() {}, classList: { add() {}, remove() {}, toggle() {} } }, createElement: () => ({ setAttribute() {} }), head: { appendChild() {} } };
  const w = loadScript("js/lang.js", { DIALEKT, PN_DEV: true, localStorage: ls, document });
  for (const f of ["js/i18n.js", "js/news-gt.js", "js/levels-content.js"]) vm.runInContext(fs.readFileSync(path.join(DOCS, f), "utf8"), vm.createContext(w));
  return w;
}
const WS = { sv: world("sv"), en: world("en") };
const COUNT_KINDS = ["hot", "med", "friendOut", "friendBeer", "meN", "fTitle", "groupTotal", "groupLeader"];
const D = { name: "Oskar", who: "Oskar", where: " vid Pitchers", n: 7, group: "Gänget", k: 3, title: "Löjtnant", rek: 2 };
function rendered(lang) {
  const W = WS[lang];
  assert.equal(W.I18N.lang, lang);
  const tpl = (W.I18N.t("news") || []).concat(W.NEWS_GT || []);
  const out = tpl.filter((x) => x && COUNT_KINDS.includes(x.k)).map((x) => ({ k: x.k, tx: String(x.f(D)) }));
  const lv = W.LEVEL_FRIEND_SV || {};
  (lv.at5 || []).forEach((l) => out.push({ k: "friendLv5", tx: l.replace(/\{name\}/g, "Oskar") }));
  (lv.at10 || []).forEach((l) => out.push({ k: "friendLv10", tx: l.replace(/\{name\}/g, "Oskar") }));
  return out;
}

test("O-6: countOk exists (news.js)", () => { assert.equal(typeof NEWS._countOk, "function"); });

test("O-6: no Swedish or English headline that passes shows the drink count", () => {
  for (const lang of ["sv", "en"]) {
    const all = rendered(lang);
    assert.ok(all.length > 30, lang + ": templates found " + all.length);
    const bad = all.filter((x) => NEWS._countOk(x.k, x.tx, D) && /(^|[^0-9])7([^0-9]|$)/.test(x.tx));
    assert.equal(bad.length, 0, lang + " " + JSON.stringify(bad));   // length: arrays from the vm realm have another prototype
    const lv = all.filter((x) => /^friendLv/.test(x.k) && NEWS._countOk(x.k, x.tx, D) && /\b(5|10|fem|tio)\b|kebab/i.test(x.tx));
    assert.equal(lv.length, 0, lang + " level lines " + JSON.stringify(lv));
  }
});

test("O-6: care lines without a number stay (med: 'kolla läget')", () => {
  const ok = rendered("sv").filter((x) => x.k === "med" && NEWS._countOk(x.k, x.tx, D));
  assert.ok(ok.length >= 1, "at least one care line");
  assert.ok(ok.every((x) => !/7/.test(x.tx)));
});

test("O-6: people and bar counts are not drink counts", () => {
  assert.equal(NEWS._countOk("townOut", "Ludvika just nu: 12 pers ute på 3 krogar.", { k: 12, b: 3 }), true);
  assert.equal(NEWS._countOk("checkinCrowd", "4 incheckade på Pitchers", { k: 4 }), true);
  assert.equal(NEWS._countOk("meN", "Öl nr 16 är din", { n: 6 }), true);   // a different number is not the count
  assert.equal(NEWS._countOk("meN", "Öl nr 6 är din", { n: 6 }), false);
  assert.equal(NEWS._countOk("random", "Oskar har nått kebabläget", {}), false);   // any kind
});
