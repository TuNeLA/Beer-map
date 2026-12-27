// lane r-ci R-68: one issue per failing data job (scripts/ci/job-watch.mjs) and no silent green run.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { plan, tooOld, JOBS, titleOf } from "../../scripts/ci/job-watch.mjs";
const read = (p) => fs.readFileSync(new URL("../../" + p, import.meta.url), "utf8"), D = Date.parse("2026-12-27T12:00:00Z"), at = (d) => new Date(D - d * 864e5).toISOString();

test("a red job opens one issue, the next red run only adds a line, a green run closes it", () => {
  const a = plan("hours.yml", false, [], "Jobbet stannade med ett fel", "https://x/1", at(0)); assert.equal(a.open.title, 'Jobbet "Öppettiderna" fungerar inte');
  const is = [{ number: 7, title: a.open.title }, { number: 8, title: titleOf("bars.yml") }];
  assert.equal(plan("hours.yml", false, is, "x", "u", at(0)).comment.n, 7); assert.equal(plan("hours.yml", true, is, "", "u", at(0)).close.n, 7);
  assert.equal(plan("events.yml", true, is, "", "u", at(0)), null); assert.equal(plan("other.yml", false, is, "", "u", at(0)), null);
});
test("a job that does not run at all is found by its age", () => {
  assert.equal(tooOld("events.yml", [{ conclusion: "failure", created_at: at(1) }, { conclusion: "success", created_at: at(4) }], D), true);
  assert.equal(tooOld("hours.yml", [{ conclusion: "success", created_at: at(6) }], D), false); assert.equal(tooOld("buildings.yml", [{ conclusion: "failure", created_at: at(90) }], D), false);
});
test("every watched file exists and job-watch.yml names it as the file does", () => {
  const w = read(".github/workflows/job-watch.yml");
  for (const f of Object.keys(JOBS)) assert.ok(w.includes('"' + /^name: (.*)$/m.exec(read(".github/workflows/" + f))[1].trim() + '"'), f);
});
test("hours: no answer from the map servers = a red run (before: green, 4 of 9 weeks without new hours)", () => {
  const src = read("scripts/fetch-hours.mjs"), line = src.split("\n").find((l) => l.includes("Overpass unreachable")); assert.match(line, /process\.exit\(1\)/);
});
test("events: a part that did not go in = a red run", () => { assert.match(read("scripts/import-events.mjs"), /!sportOk \|\| !\(rows\.length \+ sport\.length\)[\s\S]{0,200}process\.exitCode = 1/); });
test("the scripts still parse", () => { for (const f of ["scripts/fetch-hours.mjs", "scripts/import-events.mjs", "scripts/ci/minutes.mjs"]) execFileSync(process.execPath, ["--check", new URL("../../" + f, import.meta.url).pathname]); });
