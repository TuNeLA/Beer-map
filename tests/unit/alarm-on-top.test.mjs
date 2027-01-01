// Safety (research T3, 1 Jan 2027): "Är du hemma?" gives 30 seconds, then the friends get an alarm. It lay UNDER eight of our own
// screens (the way-home screen, the camera, ...), so nobody could see it. It must be the highest thing in the app.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DOCS } from "./load.mjs";

test("the 'Är du hemma?' question lies above every other screen of the app", () => {
  const all = [];
  for (const f of fs.readdirSync(DOCS).filter((x) => x.endsWith(".css"))) for (const m of fs.readFileSync(DOCS + "/" + f, "utf8").matchAll(/([^{}]*)\{([^{}]*)\}/g)) { const z = /z-index:\s*(\d+)/.exec(m[2]); if (z) all.push([+z[1], m[1].trim().split("\n").pop(), f]); }
  for (const f of fs.readdirSync(DOCS + "/js").filter((x) => x.endsWith(".js"))) for (const m of fs.readFileSync(DOCS + "/js/" + f, "utf8").matchAll(/z-index:\s*(\d{4,})/g)) all.push([+m[1], "js", f]);
  // Lane home, 1 Jan 2027: the question lives in PN.alarm now (js/alarm.js: the browser's top layer). On a phone without popovers the box
  // .al-host must have the highest number; .gw-ov (the old box, a spare) comes next.
  const host = all.filter((x) => /(^|\s)\.al-host$/.test(x[1])), mine = all.filter((x) => /\.gw-ov$/.test(x[1])); assert.equal(host.length, 1); assert.equal(mine.length, 1);
  assert.deepEqual(all.filter((x) => x !== host[0] && x[0] >= host[0][0]), [], "these would cover the alarm");
  assert.deepEqual(all.filter((x) => x !== host[0] && x !== mine[0] && x[0] >= mine[0][0]), [], "these would cover the spare box");
});
