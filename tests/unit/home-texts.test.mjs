// storefinalrev (23 Dec 2026): what the app says about the home address must be true. The home leaves the phone in four
// cases (Följ mig hem: 3 decimals · a ride with "Hem" · the last bus: about 500 m · the Uber link), so no text may say that
// it is kept "only on the phone". FAILS on da2c9c15 (integritet.html, v14.js, homezone.js, rundan.js, hemfolj.js, autohome.js).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const read = (f) => fs.readFileSync(new URL("../../docs/" + f, import.meta.url), "utf8");

test("no text says that the home is kept only on the phone, or that it never leaves it", () => {
  for (const f of ["integritet.html", "js/v14.js", "js/homezone.js", "js/rundan.js", "js/hemfolj.js", "js/autohome.js", "js/dialekt-packs/sv-neutral.js"]) {
    const m = read(f).match(/[^."]*(?:sparas bara på (?:din )?telefonen|Sparas bara på din telefon|Hemmet stannar på telefonen|kept on this phone(?: only)\b)[^."]*/i);
    assert.equal(m && m[0], null, f);
  }
});
test("the privacy page and the page in the app name every way the home leaves the phone", () => {
  for (const f of ["integritet.html", "js/v14.js"]) {
    const t = read(f);
    assert.match(t, /Följ mig hem \(avrundad till ungefär 100 m, till dem du väljer\), skjuts hem \(exakt, bara den som kör dig ser den\), sista bussen \(avrundad till ungefär 500 m\) och Uber hem \(exakt, till Uber\)/, f);
    assert.match(t, /Hemmets avrundade plats tas bort senast efter (<b>)?30 dagar/, f);
  }
  assert.match(read("integritet.html"), /place of your home rounded to about 100 m/);
});
test("walk_start gets the rounded home, never the exact one", () => {
  const s = read("js/hemfolj.js");
  assert.match(s, /p_home_lat: to\.lat, p_home_lng: to\.lng/);
  const f = new Function(s.match(/function sentHome\(h\) \{.*\}/)[0] + " return sentHome;")();
  assert.deepEqual(f({ lat: 60.14549, lng: 15.18045 }), { lat: 60.145, lng: 15.18 });
  assert.deepEqual(f({ lat: 68.3515, lng: 18.8015 }), { lat: 68.352, lng: 18.802 });
});
