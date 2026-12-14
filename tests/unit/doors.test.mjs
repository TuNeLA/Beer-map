// sweepE T-30 (review13, owner O-7 14 Dec 2026): the door registry (tests/unit/doors.json). Each feature has ONE home; a
// second door only in context. The structure invited new doors (29 modules could add a HUD chip, 25 a group-page row):
// a NEW provider of a door hook fails here until it is in the registry (owner yes). The running app: tests/e2e/sweepE-pw.js.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const R = new URL("../../docs/", import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, R), "utf8");
const REG = JSON.parse(fs.readFileSync(new URL("./doors.json", import.meta.url), "utf8"));
const JS = fs.readdirSync(new URL("js/", R)).filter((f) => f.endsWith(".js") && !f.startsWith("app-"));
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\"'\w])\/\/.*$/gm, "$1");

test("every feature in the registry names exactly one home", () => {
  const ids = new Set();
  for (const f of REG.features) {
    assert.ok(f.id && typeof f.home === "string" && f.home.length > 3, JSON.stringify(f));
    assert.ok(!ids.has(f.id), "feature twice: " + f.id); ids.add(f.id);
    assert.ok(!Array.isArray(f.home), f.id + ": one home, not a list");
  }
});

for (const hook of Object.keys(REG.hooks)) {
  test("door hook " + hook + ": no provider outside the registry", () => {
    const re = new RegExp("\\b" + hook + "\\s*:\\s*(function|[a-zA-Z])");
    const now = JS.filter((f) => re.test(read("js/" + f))).sort();
    const extra = now.filter((f) => REG.hooks[hook].indexOf(f) < 0);
    assert.deepEqual(extra, [], "new door(s) on " + hook + ": " + extra.join(", ") + " (add to tests/unit/doors.json only with the owner's yes)");
  });
}

// The doors that A4 / TRIAGE O-7 removed stay removed (a check per door; each one failed on big-update 5a03098).
test("no 🏆 header door: #btn-top is never shown", () => {
  assert.match(read("pnds.css"), /html body #btn-top\{display:none !important\}/);
});
test("no rail 🍺: mycount.js builds no #pn-mine button (the count is in the Min kväll chip)", () => {
  const s = strip(read("js/mycount.js"));
  assert.ok(!/id\s*=\s*"pn-mine"/.test(s), "mycount.js still builds #pn-mine");
  assert.match(s, /PNIKV\.count/);
});
test("Lager holds map layers only (no Taxi, safety rows, bug tool or Event)", () => {
  const s = strip(read("js/pnui.js")), a = s.indexOf("function lagerRows("), b = s.indexOf("function moreDot(");
  const body = s.slice(a, b);
  assert.ok(a > 0 && b > a, "lagerRows not found");
  for (const bad of ["btn-taxi", "btn-evs", "safeRows", "KNAS", "HEMFOLJ", "openPickup"]) assert.ok(body.indexOf(bad) < 0, "Lager still has " + bad);
});
test("the eye sheet has no SOS and no 'Alla inställningar' row (SOS = Ta dig hem; one privacy door)", () => {
  const s = strip(read("js/pnvis.js")), a = s.indexOf("function fill()"), b = s.indexOf("function refill(");
  const body = s.slice(a, b);
  assert.ok(a > 0 && b > a);
  assert.ok(!/vis\.sos|openSos|vis\.all\b/.test(body), "eye sheet still has SOS / all settings");
});
test("Min kväll is a sheet (not a popover) and has no 'Vilka ska ut?' / 'Vem fixar nästa?' rows", () => {
  const s = strip(read("js/pnikv.js"));
  assert.match(s, /A\.openSheet\(NAME/);
  assert.ok(!/Vilka ska ut\?|GAMES\W+menuRows|openIkvall/.test(s), "Min kväll still links Vilka ska ut? / Vem fixar nästa?");
  assert.ok(!/document\.body\.appendChild\(menu\)/.test(s), "a popover menu is still built");
});
test("Profil holds no Vänner, help or bug rows (Profil = me)", () => {
  const s = strip(read("js/pnui.js")), a = s.indexOf("function shapeProfil("), b = s.indexOf("function hideLang(");
  const body = s.slice(a, b);
  assert.ok(a > 0 && b > a);
  for (const bad of ["openFriends", "WISH", "openBug", "Rapportera fel", "Namn, konto och mer"]) assert.ok(body.indexOf(bad) < 0, "Profil still has " + bad);
});
test("Topplistor: no Event / Pass tab and no name switch under Krogar", () => {
  const p2 = strip(read("js/polish2.js"));
  assert.ok(!/\["ev", "Event"\]|\["pass",/.test(p2), "Event / Pass tab still in polish2 TT");
  const b = strip(read("js/boards.js")), a = b.indexOf("topSheet: function"), e = b.indexOf("optinRow: function");
  assert.ok(a > 0 && e > a && b.slice(a, e).indexOf("optinRow()") < 0, "boards.js topSheet still adds the name switch");
});
test("group page: the 0-use doors hide behind a flag (O-9)", () => {
  const s = read("js/gpage.js");
  for (const k of Object.keys(REG.hidden_by_flag)) assert.ok(s.indexOf('"' + k + '"') > 0, "no flag " + k + " in gpage.js");
});
