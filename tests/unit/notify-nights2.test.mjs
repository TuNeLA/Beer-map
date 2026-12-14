// nights2 (0541): runs supabase/tests/notify-nights2.test.mjs (notify-group: 1 "ute" push per night, weekly digest,
// held pushes to the in-app list) inside the unit job, so CI checks the edge function rules too.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
test("notify-group nights2 rules (supabase/tests/notify-nights2.test.mjs)", () => {
  const out = execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", join(root, "supabase/tests/notify-nights2.test.mjs")],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  assert.match(out, /nights2 notify: 7 tests ok/);
});
