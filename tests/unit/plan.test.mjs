// CI plan (scripts/ci/plan.mjs): the e2e matrix comes from tests/e2e/shards.txt; .ci-only cuts it on ci/ branches;
// --gate = the deploy gate; a docs-only / ops-only push starts no e2e runner. (lane cifast, finished by lane ci1)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { parseShards, parseOnly, plan, canSkipE2e, suites, durations, wallOf, wallOf2, expand, members, pack, onlyTests, needMapbox } from "../../scripts/ci/plan.mjs";

const TXT = "# c\nui-1 ^(a|b)$\n\nwebkit ^(w)$ chromium webkit par=1\nmain ^(main|sec)$ site=bundled gate   # the gate\n";
test("parseShards: name, regex, options (browsers, par, site, gate), comments and blanks skipped", () => {
  assert.deepEqual(parseShards(TXT), [
    { name: "ui-1", filter: "^(a|b)$", par: 2 }, { name: "webkit", filter: "^(w)$", par: 1, browsers: "chromium webkit" },
    { name: "main", filter: "^(main|sec)$", par: 2, site: "bundled", gate: true }]);
});
test("parseShards: duplicate, bad name, missing regex, bad regex, unknown option all fail", () => {
  assert.throws(() => parseShards("a ^(x)$\na ^(y)$"), /duplicate/);
  assert.throws(() => parseShards("a/b ^(x)$"), /bad name/);
  assert.throws(() => parseShards("a"), /no regex/);
  assert.throws(() => parseShards("a ^(x$"), /bad regex/);
  assert.throws(() => parseShards("a ^(x)$ par=0"), /unknown option/);
  assert.throws(() => parseShards("a ^(x)$ safari"), /unknown option/);
  assert.throws(() => parseShards("# nothing"), /no shards/);
});
test("plan: no .ci-only = every shard; .ci-only = only the named ones, in shards.txt order", () => {
  const s = parseShards(TXT);
  assert.equal(plan(s, null).include.length, 3);
  assert.deepEqual(plan(s, ["main", "ui-1"]).include.map((x) => x.name), ["ui-1", "main"]);
  assert.deepEqual(plan(s, parseOnly("ui-1 # mine\n\nunit\nbundle\n")).include.map((x) => x.name), ["ui-1"]);
});
test("plan: a typo or an empty .ci-only fails (never a silent run of 0 shards)", () => {
  const s = parseShards(TXT);
  assert.throws(() => plan(s, ["ui-11"]), /no such shard: ui-11/);
  assert.throws(() => plan(s, []), /lists no e2e shard/);
  assert.throws(() => plan(s, ["unit"]), /lists no e2e shard/);
});
test("canSkipE2e: only when EVERY changed file is docs-only / ops-only; no list = run", () => {
  assert.equal(canSkipE2e(["README.md", "ops/x.txt", "tests/e2e/CI-FOR-AGENTS.md", "android/app/build.gradle", "supabase/migrations/0520_x.sql", "scripts/dev/quick.sh", ".github/workflows/bars.yml"]), true);
  assert.equal(canSkipE2e(["README.md", "docs/js/pn.js"]), false);
  for (const f of ["docs/index.html", "docs/bars.json", "tests/e2e/main-pw.js", "tests/e2e/shards.txt", "scripts/bundle.mjs", "scripts/ci/plan.mjs", "package-lock.json", ".github/workflows/e2e.yml", ".github/workflows/tests.yml", ".github/workflows/pages-bundle.yml", "index.html"])
    assert.equal(canSkipE2e([f]), false, f);
  assert.equal(canSkipE2e([]), false);
  assert.equal(canSkipE2e(["", "  "]), false);
  assert.equal(canSkipE2e(undefined), false);
});
test("suites: reads `run`, `ENV=1 run`, `if …; then run` and the node-only lines of run-all.sh, once each, in order", () => {
  const s = suites(["run a $A a-pw.js", "NEEDS_MAPBOX=1 run glmap      $A glmap-pw.js mbx", "  # run no $B no-pw.js", "run a $B a-pw.js t",
    'if [ -f x ]; then run autoci $B ac-pw.js; else skip autoci "no"; fi', 'if [ -n "${P:-}" ]; then run smoke $B smoke-pw.js $P   # c',
    "[[ notif-sw =~ $FILTER ]] && { (cd $D && timeout 120 node notif-sw-test.js $REPO > x 2>&1); rc=$?"].join("\n"));
  assert.deepEqual(s.map((x) => x.name + ":" + x.file), ["a:a-pw.js", "glmap:glmap-pw.js", "autoci:ac-pw.js", "smoke:smoke-pw.js", "notif-sw:notif-sw-test.js"]);
});
test("wallOf: `par` workers take the suites in list order; an unknown suite counts 60 s", () => {
  const d = durations("# c\na 100\nb 300\nc 50\n");
  assert.equal(wallOf(["a", "b", "c"], d, 1), 450);
  assert.equal(wallOf(["a", "b", "c"], d, 2), 300);
  assert.equal(wallOf(["a", "x"], d, 1), 160);
});
test("the real shards.txt: parses, has the deploy gate on the built site, every regex is anchored", () => {
  const E = (f) => readFileSync(new URL("../e2e/" + f, import.meta.url), "utf8"), su = suites(E("run-all.sh")), all = su.map((x) => x.name);
  const s = expand(parseShards(E("shards.txt")), all, durations(E("durations.txt")), needMapbox(su));
  const sh = (n) => s.find((x) => new RegExp(x.filter).test(n)), heavy = (n) => !!sh(n).heavy && new RegExp(sh(n).heavy).test(n);
  for (const n of needMapbox(su)) assert.ok(heavy(n), n + " needs Mapbox, so it is heavy");
  for (const n of all.filter((x) => /-wk$/.test(x) && !/^timing/.test(sh(x).name))) assert.ok(heavy(n), n + " runs in WebKit, so it is heavy");
  assert.ok(!heavy("social-b") && heavy("map") && heavy("popfix-gl") && !heavy("popfix"));
  assert.ok(s.length >= 10 && s.length <= 20, "one wave of runners (GitHub: max 20 jobs at once): " + s.length + " shards");
  assert.ok(s.every((x) => /^\^\(.*\)\$$/.test(x.filter)));
  const g = s.filter((x) => x.gate);
  assert.ok(g.length >= 1 && g.every((x) => x.site === "bundled"));
  assert.ok(g.some((x) => new RegExp(x.filter).test("main")) && g.some((x) => new RegExp(x.filter).test("start1")), "main + start1 gate the deploy");
});
// ---- groups (1 Jan 2027): the computer packs the shards
const GT = "gate ^(main|sec)$ site=bundled gate\nslow* ^(t1|t2)$ par=1 split=2\nui* rest chromium webkit par=2 split=3\n";
const NAMES = ["a", "main", "b", "t1", "c", "sec", "d", "t2", "e", "f"], DUR = { a: 300, b: 200, c: 100, d: 100, e: 90, f: 10, t1: 50, t2: 70, main: 300, sec: 20 };
test("group: a new test that no line names goes to the `rest` group; every test is in exactly one shard", () => {
  const s = expand(parseShards(GT), NAMES.concat("new"), DUR), hit = NAMES.concat("new").map((n) => s.filter((x) => new RegExp(x.filter).test(n)).length);
  assert.deepEqual(hit, hit.map(() => 1));
  assert.match(s.find((x) => new RegExp(x.filter).test("new")).name, /^ui-0\d$/);
  assert.equal(s.length, 1 + 2 + 3);
});
test("group: the settings of the line go to each shard; the longest shard is first", () => {
  const s = expand(parseShards(GT), NAMES, DUR), wall = s.map((x) => wallOf(NAMES.filter((n) => new RegExp(x.filter).test(n)), DUR, x.par));
  assert.deepEqual(wall, [...wall].sort((a, b) => b - a));
  assert.ok(s.filter((x) => /^slow-/.test(x.name)).every((x) => x.par === 1) && s.filter((x) => /^ui-/.test(x.name)).every((x) => x.browsers === "chromium webkit"));
  assert.ok(s.find((x) => x.name === "gate").gate && s.every((x) => !("split" in x) && !("group" in x)));
});
test("group with `mapbox`: a test with NEEDS_MAPBOX=1 goes there by itself; a line that names the test wins", () => {
  const su = suites("run a $B a-pw.js\nNEEDS_MAPBOX=1 run newmap $A n-pw.js mbx\nNEEDS_MAPBOX=1 run t1 $A t-pw.js\nrun map $A map-pw.js t"), nm = su.map((x) => x.name);
  const m = members(parseShards("slow* ^(t1)$ par=1 split=1\nmap* ^(map)$ mapbox split=1\nui* rest split=1"), nm, needMapbox(su));
  assert.deepEqual(m, [["t1"], ["newmap", "map"], ["a"]]);
  assert.throws(() => parseShards("map ^(map)$ mapbox"), /unknown option/);
});
test("group with heavy=: every machine gets the same time of heavy tests and of the others; run-all.sh gets the list of its heavy ones", () => {
  const n = [], d = {}; for (let i = 0; i < 12; i++) { n.push("h" + i + "-wk", "u" + i, "v" + i); d["h" + i + "-wk"] = 100 + i * 10; d["u" + i] = 60 + i * 5; d["v" + i] = 90 - i * 3; }
  const txt = "all* rest par=3 split=4 heavy=-wk$", s = expand(parseShards(txt), n, d), L = s.map((x) => n.filter((y) => new RegExp(x.filter).test(y)));
  assert.equal(s.length, 4); assert.deepEqual(L.flat().sort(), [...n].sort());
  const hv = s.map((x, i) => L[i].filter((y) => new RegExp(x.heavy).test(y))), ht = hv.map((l) => wallOf(l, d, 1)), lt = L.map((l, i) => wallOf(l.filter((y) => !hv[i].includes(y)), d, 2));
  assert.ok(hv.flat().length === 12 && hv.flat().every((y) => /-wk$/.test(y)));
  assert.ok(Math.max(...ht) - Math.min(...ht) <= 30 && Math.max(...lt) - Math.min(...lt) <= 30, ht + " | " + lt);
  assert.deepEqual(s.map((x, i) => wallOf2(L[i], d, 3, hv[i])), ht.map((h, i) => Math.max(h, lt[i])));
  const few = expand(parseShards(txt), ["a-wk", "b", "c", "d", "e"], {}); assert.equal(few.filter((x) => x.heavy).length, 1, "a machine without a heavy test uses all places for the others");
  const own = onlyTests(parseShards(txt), n, d, ["h1-wk", "u1"]); assert.deepEqual(own.map((x) => [x.filter, x.heavy, x.par]), [["^(h1-wk|u1)$", "^(h1-wk)$", 3]]);
  assert.throws(() => parseShards("a* rest par=1 split=2 heavy=x"), /par=2 or more/); assert.throws(() => parseShards("a* rest par=3 split=2 heavy=("), /bad heavy regex/);
});
test("run-all.sh: one heavy test at a time, PAR-1 others beside it, each kind in list order, the ENV=... prefix stays", () => {
  const src = readFileSync(new URL("../e2e/run-all.sh", import.meta.url), "utf8"), d = mkdtempSync(join(tmpdir(), "lanes-"));
  const core = src.slice(src.indexOf("PAR=${PAR:-1};"), src.indexOf("skip() {")), ms = "date +%s%3N";
  const go = (env, slow = 1) => { const o = spawnSync("bash", ["-c", `LOG=${d}/x$RANDOM; mkdir -p $LOG; FILTER='.'\n${core}\nrun1() { echo "S $2 $(${ms}) \${WHO:-}"; sleep $3; echo "E $2 $(${ms})"; }
${["A", "h1", "B", "h2", "C", "D", "h3", "E"].map((n, i) => (n === "C" ? "WHO=env " : "") + "run " + n + " " + (((3 + (i % 3)) * slow) / 10).toFixed(1)).join("\n")}\nwait`.replaceAll("\\n", "\n")], { encoding: "utf8", env: { ...process.env, ...env } });
    assert.equal(o.status, 0, o.stderr); const ev = o.stdout.trim().split("\n").map((l) => l.split(" ")).sort((a, b) => a[2] - b[2] || (a[0] === "E" ? -1 : 1));
    let on = [], max = 0, maxH = 0, maxL = 0; const start = []; for (const [k, n, , who] of ev) { if (k === "S") { on.push(n); start.push(n); if (n === "C") assert.equal(who, "env"); } else on = on.filter((x) => x !== n);
      const h = on.filter((x) => /^h/.test(x)).length; max = Math.max(max, on.length); maxH = Math.max(maxH, h); maxL = Math.max(maxL, on.length - h); }
    return { n: start.length, max, maxH, maxL, heavy: start.filter((x) => /^h/.test(x)).join(""), light: start.filter((x) => !/^h/.test(x)).slice(-3).join("") }; };
  try {
    // Too many at once or a wrong order of the heavy ones = red at once. "Three ran together" and the order of the light ones need a machine that starts a
    // process in less than 0.1 s: beside 90 other test files it does not (2 of 4 runs red on 1 January). Then one more round, three times as slow.
    let r; for (const slow of [1, 3]) { r = go({ PAR: "3", HEAVY: "^h" }, slow); assert.ok(r.n === 8 && r.max <= 3 && r.maxH === 1 && r.maxL <= 2 && r.heavy === "h1h2h3", JSON.stringify(r)); if (r.max === 3 && r.maxL === 2 && r.light === "CDE") break; }
    assert.deepEqual(r, { n: 8, max: 3, maxH: 1, maxL: 2, heavy: "h1h2h3", light: "CDE" });
    const all = go({ PAR: "2", HEAVY: "" }); assert.ok(all.n === 8 && all.max === 2, JSON.stringify(all));
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test("pack: about the same length, in run order, the same answer each time", () => {
  const d = {}, n = Array.from({ length: 60 }, (_, i) => "s" + i); n.forEach((x, i) => (d[x] = 20 + (i * 37) % 140));
  const p = pack(n, d, 2, 6), w = p.map((b) => wallOf(b, d, 2));
  assert.ok(Math.max(...w) - Math.min(...w) <= 15, "walls " + w);
  assert.deepEqual(p.flat().sort(), [...n].sort()); assert.deepEqual(pack(n, d, 2, 6), p);
  p.forEach((b) => assert.deepEqual(b, [...b].sort((x, y) => n.indexOf(x) - n.indexOf(y))));
});
test("group: bad lines fail (no split, rest without *, two rest groups, split on a plain line)", () => {
  assert.throws(() => parseShards("ui* rest"), /needs split/); assert.throws(() => parseShards("ui rest"), /needs a group name/);
  assert.throws(() => parseShards("a* rest split=2\nb* rest split=2"), /only one group/); assert.throws(() => parseShards("a ^(x)$ split=2"), /unknown option/);
});
test(".ci-only with TEST names: only these tests, with the settings of their own line; max 4 shards", () => {
  const s = onlyTests(parseShards(GT), NAMES, DUR, ["t1", "main", "f"]);
  assert.deepEqual(s.map((x) => [x.name, x.filter, x.par, x.site || ""]), [["own-gate", "^(main)$", 2, "bundled"], ["own-slow", "^(t1)$", 1, ""], ["own-ui", "^(f)$", 2, ""]]);
  assert.ok(s.every((x) => !x.gate));
  assert.ok(onlyTests(parseShards(GT), NAMES, { a: 900, b: 900, c: 900, d: 900, e: 900, f: 900 }, ["a", "b", "c", "d", "e", "f"]).length <= 4);
});
test("cli: .ci-only may mix test names and shard names; a typo still fails; on big-update the file is ignored", () => {
  const ra = NAMES.map((n) => "run " + n + " $B " + n + "-pw.js").join("\n"), dt = Object.entries(DUR).map((x) => x.join(" ")).join("\n");
  const r = cli("refs/heads/ci/x-1", "t1\ngate\n", { txt: GT, runAll: ra, dur: dt });
  assert.deepEqual(r.names, ["own-slow", "gate"]);
  assert.equal(cli("refs/heads/ci/x-1", "t11\n", { txt: GT, runAll: ra, dur: dt }).code, 1);
  assert.equal(cli("refs/heads/big-update", "t1\n", { txt: GT, runAll: ra, dur: dt }).names.length, 6);
});
test("cli --count: the number of shards of a full run (release.sh compares it with the run)", () => {
  const ra = NAMES.map((n) => "run " + n + " $B " + n + "-pw.js").join("\n");
  assert.equal(cli("refs/heads/big-update", null, { txt: GT, runAll: ra, args: ["--count"] }).out.trim(), "6");
});
test("shard-guard passes on the repo (every *-pw.js in exactly one shard or on not-in-ci.txt)", () => {
  const r = spawnSync("node", [new URL("../../scripts/ci/shard-guard.mjs", import.meta.url).pathname, new URL("../..", import.meta.url).pathname], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr + r.stdout);
});

// the CLI, as the plan job runs it: ref rules, CR LF, empty file, --gate, changed files
function cli(ref, only, o = {}) {
  const d = mkdtempSync(join(tmpdir(), "plan-"));
  try {
    mkdirSync(join(d, "tests/e2e"), { recursive: true });
    writeFileSync(join(d, "tests/e2e/shards.txt"), o.txt || TXT);
    if (o.runAll) writeFileSync(join(d, "tests/e2e/run-all.sh"), o.runAll);
    if (o.dur) writeFileSync(join(d, "tests/e2e/durations.txt"), o.dur);
    if (only !== null) writeFileSync(join(d, ".ci-only"), only);
    const out = join(d, "out.txt"); writeFileSync(out, "");
    const env = { ...process.env, GITHUB_REF: ref, GITHUB_OUTPUT: out }; delete env.CHANGED_FILES;
    if (o.changed !== undefined) env.CHANGED_FILES = o.changed;
    const r = spawnSync("node", [new URL("../../scripts/ci/plan.mjs", import.meta.url).pathname, d, ...(o.args || [])], { env, encoding: "utf8" });
    const t = readFileSync(out, "utf8"), m = /matrix=(.*)/.exec(t), c = /count=(\d+)/.exec(t);
    return { code: r.status, m: m ? JSON.parse(m[1]).include : null, names: m ? JSON.parse(m[1]).include.map((x) => x.name) : null, count: c && c[1], err: r.stderr, out: r.stdout };
  } finally { rmSync(d, { recursive: true, force: true }); }
}
test("cli: .ci-only is read only on refs/heads/ci/*", () => {
  assert.deepEqual(cli("refs/heads/ci/x-1", "main\n").names, ["main"]);
  for (const ref of ["refs/heads/big-update", "refs/heads/main", "refs/pull/5/merge"]) assert.equal(cli(ref, "main\n").names.length, 3, ref);
});
test("cli: CR LF, spaces, comments and blank lines are trimmed", () => {
  assert.deepEqual(cli("refs/heads/ci/x-1", "  ui-1 \r\n\r\n# note\r\nmain\t# mine\r\n").names, ["ui-1", "main"]);
});
test("cli: an empty or blank .ci-only fails loudly (exit 1, no matrix)", () => {
  for (const c of ["", "\r\n\r\n", "   \n# only a comment\n"]) { const r = cli("refs/heads/ci/x-1", c); assert.equal(r.code, 1); assert.equal(r.names, null); }
});
test("cli: every matrix row has name, filter, par, browsers, bkey, site, heavy (the workflow reads them all)", () => {
  assert.deepEqual(cli("refs/heads/big-update", null).m, [
    { name: "ui-1", filter: "^(a|b)$", par: 2, browsers: "chromium", bkey: "chromium", site: "plain", heavy: "" },
    { name: "webkit", filter: "^(w)$", par: 1, browsers: "chromium webkit", bkey: "chromium-webkit", site: "plain", heavy: "" },
    { name: "main", filter: "^(main|sec)$", par: 2, browsers: "chromium", bkey: "chromium", site: "bundled", heavy: "" }]);
});
test("cli --gate: only the gate shards, .ci-only and the changed files are ignored; no gate shard = exit 1", () => {
  const r = cli("refs/heads/ci/x-1", "ui-1\n", { args: ["--gate"], changed: "README.md\n" });
  assert.deepEqual(r.names, ["main"]); assert.equal(r.count, "1");
  assert.equal(cli("refs/heads/main", null, { args: ["--gate"], txt: "a ^(x)$\n" }).code, 1);
});
test("cli: a docs-only push gives an empty matrix and count=0; one app file runs everything", () => {
  const r = cli("refs/heads/big-update", null, { changed: "README.md\nops/notes.md\n" });
  assert.equal(r.count, "0"); assert.deepEqual(r.names, []);
  assert.equal(cli("refs/heads/big-update", null, { changed: "README.md\ndocs/app.js\n" }).count, "3");
  assert.equal(cli("refs/heads/big-update", null, { changed: "" }).count, "3");
  assert.equal(cli("refs/heads/big-update", null).count, "3");
});
