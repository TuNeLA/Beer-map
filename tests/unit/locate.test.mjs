// Lane locate (1 Jan 2027, research T9-maps "The locate button: exact behaviour"): the rules of the button, the zoom, and how an old or
// a rough place may look. Pure functions of js/locate.js. The button in a real browser: tests/e2e/locate-pw.js.
import test from "node:test";
import assert from "node:assert/strict";
import { loadScript } from "./load.mjs";

const LC = loadScript("js/locate.js").LOCATE, MIN = 60e3;

test("locate: every state x every event (one table, no surprise)", () => {
  const want = {
    off: { tap: "seek", yes: "free" },
    free: { tap: "seek", no: "off" },
    seek: { tap: "free", fix: "follow", end: "free", no: "off", drag: "free", leave: "free", rest: "free" },
    follow: { tap: "dir", no: "off", drag: "free", leave: "free", rest: "free" },
    dir: { tap: "free", nocomp: "follow", no: "off", drag: "free", leave: "free", rest: "free" }
  };
  for (const s of Object.keys(want)) for (const ev of ["tap", "fix", "end", "no", "yes", "drag", "leave", "rest", "nocomp", "zoom", "tilt", "?"])
    assert.equal(LC.next(s, ev, true), want[s][ev] || s, s + " + " + ev);
});

test("locate: taps go round: free, seek, follow, direction, free. A phone without a compass: follow, then free", () => {
  let s = "free", seen = [s];
  for (const ev of ["tap", "fix", "tap", "tap"]) seen.push(s = LC.next(s, ev, true));
  assert.deepEqual(seen, ["free", "seek", "follow", "dir", "free"]);
  assert.equal(LC.next("follow", "tap", false), "free");
});

test("locate: zoom and tilt never stop the follow; a drag, a card, 10 quiet minutes do", () => {
  for (const s of ["follow", "dir"]) {
    for (const ev of ["zoom", "tilt"]) assert.equal(LC.next(s, ev, true), s);
    for (const ev of ["drag", "leave", "rest"]) assert.equal(LC.next(s, ev, true), "free");
  }
});

test("locate: the new zoom is at least 16 and never further out than mine", () => {
  for (const [now, z] of [[4, 16], [14, 16], [16, 16], [17.3, 17.3], [18, 18], [19, 19]]) assert.equal(LC.zoomFor(now), z);
});

test("locate: an exact place is me for 2 min, grey with its age to 30 min, then it is gone (a fix of last week was 'Du')", () => {
  assert.equal(LC.kind(20, 0), "me");
  assert.equal(LC.kind(100, 2 * MIN), "me");
  assert.equal(LC.kind(20, 2 * MIN + 1), "old");
  assert.equal(LC.kind(20, 30 * MIN), "old");
  assert.equal(LC.kind(20, 31 * MIN), "none");
  assert.equal(LC.kind(20, 3 * 60 * MIN), "none");
  assert.equal(LC.kind(20, 6 * 24 * 60 * MIN), "none");
  assert.equal(LC.kind(20, Infinity), "none", "unknown age");
});

test("locate: over 100 m is a circle, never a point; no accuracy = nothing", () => {
  assert.equal(LC.kind(101, 0), "rough");
  assert.equal(LC.kind(650, 10 * MIN), "rough");
  assert.equal(LC.kind(650, 31 * MIN), "none");
  for (const a of [null, undefined, "", NaN]) assert.equal(LC.kind(a, 0), "none");
});

test("locate: a rough reading does not push out an exact one that is under 2 min old", () => {
  const cur = { acc: 12, at: 1000 };
  assert.equal(LC.better(cur, { acc: 400, at: 1000 + MIN }), false);
  assert.equal(LC.better(cur, { acc: 400, at: 1001 + 2 * MIN }), true);
  assert.equal(LC.better(cur, { acc: 60, at: 1000 + MIN }), true, "exact: the newer one");
  assert.equal(LC.better({ acc: 400, at: 1000 }, { acc: 650, at: 2000 }), true);
  assert.equal(LC.better(null, { acc: 650, at: 2000 }), true);
});

test("locate: the cone is twice the compass error, 40 to 90 degrees; a bad compass gives no cone", () => {
  assert.equal(LC.coneWidth(null), 60);
  assert.equal(LC.coneWidth(5), 40);
  assert.equal(LC.coneWidth(30), 60);
  assert.equal(LC.coneWidth(45), 90);
  assert.equal(LC.coneWidth(46), null);
  assert.equal(LC.coneWidth(-1), null);
});

test("locate: the words, Swedish and English", () => {
  assert.equal(LC.tag("old", 12 * MIN), "För 12 min sen");
  assert.equal(LC.tag("rough", 0), "Ungefär här");
  assert.equal(LC.tag("rough", 12 * MIN), "Ungefär här för 12 min sen");
  assert.equal(LC.label("free", true), "Visa var jag är");
  assert.equal(LC.label("follow", true), "Kartan följer dig. Tryck för riktning.");
  assert.equal(LC.label("follow", false), "Kartan följer dig. Tryck för att sluta.");
  const EN = loadScript("js/locate.js", { I18N: { lang: "en" } }).LOCATE;
  assert.equal(EN.tag("old", 12 * MIN), "12 min ago");
  assert.equal(EN.tag("rough", 0), "About here");
  assert.equal(EN.label("dir", true), "Shows where you face. Tap to stop.");
});
