// PNAV (docs/js/pnav.js, lane sweepD, review13 IC-03 / T-33): ONE person token everywhere.
import test from "node:test";
import assert from "node:assert/strict";
import { loadScript } from "./load.mjs";

const doc = () => ({ addEventListener() {}, getElementById: () => null, createElement: () => ({ set textContent(v) {}, set innerHTML(v) {}, firstChild: null }),
  head: { appendChild() {} }, documentElement: { lang: "sv", appendChild() {} } });
const load = (o) => {
  const w = loadScript("js/pnav.js", Object.assign({ document: doc(), setTimeout: () => 0 }, o || {}));
  return w.PN.pnav;
};

test("PNAV: initial = first letter (any alphabet), '?' when there is no name", () => {
  const P = load();
  assert.equal(P.initial("anton"), "A");
  assert.equal(P.initial("  Östen"), "Ö");
  assert.equal(P.initial("*Ida"), "I");
  assert.equal(P.initial(""), "?");
});

test("PNAV: the colour is stable per name and one of the 12 chat colours", () => {
  const P = load();
  assert.equal(P.col("Oskar"), P.col("oskar"));
  for (const n of ["Anton", "Ida", "Oskar", "Lisa", "Mo"]) assert.ok(P.col(n) >= 0 && P.col(n) < 12, n);
});

test("PNAV: the avatar key follows avatar.js (me / f|key / g|id|k|k / g|id|n|name)", () => {
  const P = load();
  assert.equal(P.avk({ me: true }), "me");
  assert.equal(P.avk({ key: "u7" }), "f|u7");
  assert.equal(P.avk({ g: "g1", k: "m2" }), "g|g1|k|m2");
  assert.equal(P.avk({ g: "g1", name: "Ida" }), "g|g1|n|Ida");
  assert.equal(P.avk({ name: "Ida" }), "");
});

test("PNAV: one markup: size class, colour, initial, status ring (out / not out / me / unknown)", () => {
  const P = load();
  const a = P.html({ name: "Ida", key: "k1", out: true }, 40);
  assert.match(a, /class="av pnav pnav-40 pnav-c\d+ av-ph av-pic pnav-out"/);
  assert.match(a, /data-avk="f\|k1"/);
  assert.match(a, />I<\/span>$/);
  assert.match(a, /aria-hidden="true"/);
  assert.match(P.html({ name: "Ida", out: false }, 22), /pnav-22 .*pnav-in/);
  assert.match(P.html({ me: true, myName: "Anton" }, 72), /pnav-72 .*pnav-me".*>A<\/span>$/);
  assert.doesNotMatch(P.html({ name: "Ida" }, 32), /pnav-(out|in|me)/);
  assert.match(P.html({ name: "Ida" }, 30), /pnav-32/, "sizes snap up to 22 / 32 / 40 / 72");
});

test("PNAV: opts.tap = a 44 px button with a name that opens the profile", () => {
  const opened = [];
  const P = load({ PROFCARD: { open: (o) => opened.push(o) } });
  const b = P.html({ name: "Ida", g: "g1", k: "m2" }, 32, { tap: true });
  assert.match(b, /^<span class="pnav-tap" role="button" tabindex="0" data-pnav-tap="1"/);
  assert.match(b, /aria-label="Visa profil: Ida"/);
  assert.equal(P.open({ name: "Ida", g: "g1", k: "m2" }), true);
  assert.deepEqual(JSON.parse(JSON.stringify(opened[0])), { name: "Ida", is_me: false, key: null, g: { id: "g1" }, k: "m2" });
  const P2 = load({ PN: { openProfile: (o) => opened.push(["hook", o.name]) } });
  assert.equal(P2.open({ name: "Mo" }), true, "PN.openProfile wins when it exists");
  assert.deepEqual(opened[1], ["hook", "Mo"]);
  assert.equal(load().open({ name: "x" }), false, "no profile page in this build = false");
});

test("PNAV: names are escaped", () => {
  const P = load();
  const s = P.html({ name: '<b>"x', g: "g1" }, 40, { tap: true });
  assert.ok(!/<b>/.test(s) && /&lt;b&gt;&quot;x/.test(s));
});

test("PNAV.adopt: avatar.js placeholders get the chat colour of the name (or key); 'me' and the Profil hero stay", () => {
  const P = load();
  const fake = (avk, avi) => { const c = new Set(["av", "av-ph"]); return { cls: c, getAttribute: (n) => (n === "data-avk" ? avk : n === "data-avi" ? avi : null), classList: { add: (...a) => a.forEach((x) => c.add(x)) } }; };
  const a = fake("g|g1|n|Ida", "I"), b = fake("g|g1|k|m7", "O"), me = fake("me", "A");
  P.adopt({ querySelectorAll: () => [a, b, me] });
  assert.ok(a.cls.has("pnav") && a.cls.has("pnav-c" + P.col("Ida")), "name from the key = the same colour as PN.pnav.html");
  assert.ok(b.cls.has("pnav") && [...b.cls].some((c) => /^pnav-c\d+$/.test(c)), "member key: a stable colour");
  assert.ok(!me.cls.has("pnav"), "me keeps its own look");
});
