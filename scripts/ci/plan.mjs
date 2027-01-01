// CI plan (lane cifast, finished by lane ci1): prints the e2e matrix as JSON from tests/e2e/shards.txt.
//   one line per shard:  <name> <regex for run-all.sh> [options]
//   options: chromium|webkit|firefox (browsers to install, default chromium) · par=N (tests at once inside the shard, default 2)
//            site=bundled (the shard serves the BUILT site: scripts/build-site.mjs --bundle on) · gate (also runs before a live deploy)
//   a GROUP = a name that ends with * : `all* rest par=3 split=15`. The computer packs the tests of the group into `split` shards of
//            the same length (all-01, all-02 …) with the times of durations.txt. `rest` = every test that no other line takes.
//            So a new test needs ONE line in run-all.sh and no line here: no merge conflict and no shard that is too long.
//            option `mapbox` of a group: every test with NEEDS_MAPBOX=1 in run-all.sh belongs to it by itself, and is heavy.
//            option `heavy=<regex>` of a group: these tests need 2-4 CPUs (map drawing in software, WebKit). With par=N a machine runs
//            1 heavy test and N-1 others at the same time, never two heavy ones (run-all.sh, env HEAVY). Each machine gets the same
//            time of heavy tests and the same time of the others.
//   node scripts/ci/plan.mjs [root]            normal run: every shard
//   node scripts/ci/plan.mjs [root] --gate     only the `gate` shards (.github/workflows/pages-bundle.yml: the deploy gate)
//   node scripts/ci/plan.mjs [root] --count    only the number of shards of a full run (release.sh: did EVERY shard run?)
//   node scripts/ci/plan.mjs [root] --times    table: expected minutes per shard from tests/e2e/durations.txt (no output file)
//   ci/<agent>-<n> branch + .ci-only           only the shards OR TESTS named in .ci-only (one name per line; # comments ok).
//                                              A test name (`mapfix`) runs only that test: about 1-3 min, not the 10 min of a shard.
// Rules: .ci-only is read ONLY on refs/heads/ci/* (a leaked file never cuts a run on big-update, main or a PR; the unit job fails there).
//   Lines are trimmed (CR LF, spaces, # comments). An empty .ci-only or an unknown name FAILS the job: never a silent skip-all (false green).
//   Skip rule (B1 path filter): when EVERY changed file of the push (env CHANGED_FILES, one per line) is docs-only or ops-only
//   (SKIP_E2E below), the matrix is empty and count=0: the e2e job does not start. No list, or one other file = run everything.
// Writes `matrix=<json>` and `count=<n>` to $GITHUB_OUTPUT (when set) and prints a summary. Exit 1 on a bad file or a typo in .ci-only.
// No dependencies. Used by the "plan" job in .github/workflows/e2e.yml; unit test: tests/unit/plan.test.mjs.
import { readFileSync, existsSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const OTHER_JOBS = new Set(["unit", "quality", "schema"]);   // always run; allowed in .ci-only, ignored here
const BROWSERS = new Set(["chromium", "webkit", "firefox"]);
// files that cannot change an e2e result (the app, the tests, the build scripts and the workflows are NOT here)
export const SKIP_E2E = [/\.md$/i, /^ops\//, /^android\//, /^supabase\//, /^scripts\/dev\//, /^scripts\/bots\//, /^\.github\/workflows\/(android|bars|bots|buildings|deploy-functions|events|hours|reminders|secrets)\.yml$/];
export const DEFAULT_PAR = 2;

export function parseShards(text) {
  const out = [], seen = new Set();
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/\s+#.*$/, "").trim();
    if (!line || line[0] === "#") return;
    const [name, filter, ...rest] = line.split(/\s+/);
    const at = "shards.txt line " + (i + 1) + ": ";
    const group = /^[A-Za-z0-9_-]+\*$/.test(name || "");
    if (!group && !/^[A-Za-z0-9_-]+$/.test(name)) throw new Error(at + "bad name " + JSON.stringify(name));
    if (!filter) throw new Error(at + "shard " + name + " has no regex");
    if (filter === "rest" && !group) throw new Error(at + "`rest` needs a group name with * (" + name + ")");
    try { new RegExp(filter); } catch (e) { throw new Error(at + "bad regex for " + name); }
    if (seen.has(name)) throw new Error(at + "duplicate shard " + name);
    seen.add(name);
    const s = { name, filter, par: DEFAULT_PAR }, br = [];
    for (const o of rest) {
      if (BROWSERS.has(o)) br.push(o);
      else if (/^par=[1-8]$/.test(o)) s.par = Number(o.slice(4));
      else if (o === "site=bundled") s.site = "bundled";
      else if (o === "gate") s.gate = true;
      else if (group && /^split=([1-9]|1[0-9]|20)$/.test(o)) s.split = Number(o.slice(6));
      else if (group && o === "mapbox") s.mapbox = true;
      else if (group && /^heavy=\S+$/.test(o)) { s.heavy = o.slice(6); try { new RegExp(s.heavy); } catch (e) { throw new Error(at + "bad heavy regex for " + name); } }
      else throw new Error(at + "unknown option " + JSON.stringify(o) + " for " + name);
    }
    if (br.length) s.browsers = br.join(" ");
    if (group) { s.name = name.slice(0, -1); s.group = true; if (!s.split) throw new Error(at + "group " + name + " needs split=N"); if (s.heavy && s.par < 2) throw new Error(at + "heavy= needs par=2 or more"); }
    out.push(s);
  });
  if (!out.length) throw new Error("shards.txt has no shards");
  if (out.filter((s) => s.filter === "rest").length > 1) throw new Error("shards.txt: only one group may be `rest`");
  return out;
}
// Which tests belong to each line of shards.txt (`rest` = the tests that no other line takes). names = all tests in run-all.sh order.
// need = the names with NEEDS_MAPBOX=1: they go to the group with the option `mapbox`, unless another line names them.
export function members(shards, names, need = new Set()) {
  const re = shards.map((s) => (s.filter === "rest" ? null : new RegExp(s.filter))), named = (n) => re.some((r) => r && r.test(n));
  const mb = shards.findIndex((s) => s.mapbox);
  return shards.map((s, i) => names.filter((n) => (named(n) ? !!re[i] && re[i].test(n) : mb >= 0 && need.has(n) ? i === mb : !re[i])));
}
// Pack tests into n shards with about the same wall time. run-all.sh runs the tests of a shard in file order, so the real order
// counts (wallOf): first the longest test to the emptiest shard, then move or swap tests out of the longest shard while it helps.
export function pack(names, dur, par, n) {
  const t = (x) => (dur[x] === undefined ? 60 : dur[x]), at = new Map(names.map((x, i) => [x, i]));
  const bins = Array.from({ length: Math.min(n, names.length) }, () => []), load = bins.map(() => 0);
  for (const x of [...names].sort((a, b) => t(b) - t(a) || at.get(a) - at.get(b))) { const i = load.indexOf(Math.min(...load)); bins[i].push(x); load[i] += t(x); }
  const wall = (b) => wallOf([...b].sort((a, c) => at.get(a) - at.get(c)), dur, par);
  let w = bins.map(wall);
  for (let step = 0; step < 400; step++) {
    const top = w.indexOf(Math.max(...w)); let best = null;
    for (const x of bins[top]) for (let j = 0; j < bins.length; j++) if (j !== top) for (const y of [null, ...bins[j]]) {
      const a = bins[top].filter((q) => q !== x).concat(y === null ? [] : [y]), b = bins[j].filter((q) => q !== y).concat([x]);
      if (!a.length) continue;
      const wa = wall(a), wb = wall(b), m = Math.max(wa, wb);
      if (m < w[top] && (!best || m < best.m)) best = { m, j, a, b, wa, wb };
    }
    if (!best) break;
    bins[top] = best.a; bins[best.j] = best.b; w[top] = best.wa; w[best.j] = best.wb;
  }
  return bins.map((b) => [...b].sort((a, c) => at.get(a) - at.get(c))).filter((b) => b.length);
}
const rx = (names) => "^(" + names.join("|") + ")$";
// the heavy tests of a group; the wall time of a list with 1 place for heavy tests and par-1 for the others
const heavyIn = (s, names, need = new Set()) => (s.heavy ? names.filter((n) => new RegExp(s.heavy).test(n) || (s.mapbox && need.has(n))) : []);
export const wallOf2 = (names, dur, par, heavy) => (heavy.length ? Math.max(wallOf(heavy, dur, 1), wallOf(names.filter((n) => !heavy.includes(n)), dur, par - 1)) : wallOf(names, dur, par));
// one shard of a group: p = its tests. heavy = the list for run-all.sh
function shardOf(s, name, p, heavy) { const { group, split, filter, name: n0, mapbox, heavy: h0, ...keep } = s, h = p.filter((x) => heavy.includes(x)); return { name, filter: rx(p), ...keep, ...(s.heavy ? { heavy: h.length ? rx(h) : "" } : {}) }; }
// groups -> real shards. The longest shard comes first: GitHub starts the jobs in this order, so a shard that must wait is a short one.
export function expand(shards, names, dur, need) {
  if (!shards.some((s) => s.group)) return shards;
  const mine = members(shards, names, need), out = [];
  shards.forEach((s, i) => {
    if (!s.group) { out.push({ s, sec: wallOf(mine[i], dur, s.par) }); return; }
    const H = heavyIn(s, mine[i], need), at = new Map(mine[i].map((x, k) => [x, k]));
    let bins = H.length ? null : pack(mine[i], dur, s.heavy ? s.par - 1 : s.par, s.split);
    if (!bins) {   // the same time of heavy tests for each machine, and the same time of the others: two packings, the longest of one goes with the shortest of the other
      const W = (b, q) => wallOf(b, dur, q), a = pack(H, dur, 1, s.split).sort((x, y) => W(y, 1) - W(x, 1)), b = pack(mine[i].filter((x) => !H.includes(x)), dur, s.par - 1, s.split).sort((x, y) => W(x, s.par - 1) - W(y, s.par - 1));
      bins = Array.from({ length: Math.max(a.length, b.length) }, (_, k) => (a[k] || []).concat(b[k] || []).sort((x, y) => at.get(x) - at.get(y)));
    }
    bins.forEach((p, k) => out.push({ s: shardOf(s, s.name + "-" + String(k + 1).padStart(2, "0"), p, H), sec: wallOf2(p, dur, s.par, p.filter((x) => H.includes(x))) }));
  });
  return out.sort((a, b) => b.sec - a.sec).map((x) => x.s);
}
// .ci-only with test names: only those tests, with the settings of their own line (par, site); max `n` shards
export function onlyTests(shards, names, dur, want, need, n = 4) {
  const mine = members(shards, names, need), out = [];
  shards.forEach((s, i) => {
    const w = mine[i].filter((x) => want.includes(x)), H = heavyIn(s, w, need); if (!w.length) return;
    const sum = w.reduce((a, x) => a + (dur[x] === undefined ? 60 : dur[x]), 0), k = Math.max(1, Math.min(n, w.length, Math.ceil(sum / s.par / 180)));
    const { gate, ...t } = s;
    pack(w, dur, s.par, k).forEach((p, j) => out.push(shardOf(t, "own-" + s.name + (k > 1 ? "-" + (j + 1) : ""), p, H)));
  });
  return out;
}
export function parseOnly(text) {
  return text.split(/\r?\n/).map((l) => l.replace(/#.*/, "").trim()).filter(Boolean);
}
// only = null (run all) or the list of names from .ci-only
export function plan(shards, only) {
  if (only === null) return { include: shards, note: "all shards" };
  const names = new Set(shards.map((s) => s.name));
  const want = only.filter((n) => !OTHER_JOBS.has(n) && n !== "bundle");   // "bundle": the old bundle job, now the gate shards
  const unknown = want.filter((n) => !names.has(n));
  if (unknown.length) throw new Error(".ci-only names no such shard: " + unknown.join(", ") + " (see tests/e2e/shards.txt)");
  const include = shards.filter((s) => want.includes(s.name));
  if (!include.length) throw new Error(".ci-only lists no e2e shard (one shard name per line, see tests/e2e/shards.txt)");
  return { include, note: ".ci-only: " + include.map((s) => s.name).join(", ") };
}
// true = every changed file is docs-only / ops-only: e2e can be skipped. An empty or missing list = false (run).
export function canSkipE2e(files) {
  const f = (files || []).map((x) => x.trim()).filter(Boolean);
  return f.length > 0 && f.every((x) => SKIP_E2E.some((re) => re.test(x)));
}
// run-all.sh: the suite names in file order, with the line of each (`run <name> …` and the `[[ <name> =~ $FILTER ]]` unit lines)
export function suites(runAll) {
  const out = [];
  runAll.split(/\r?\n/).forEach((l, i) => {
    const m = /^(?:if .*?; then |[A-Z_]+=\S+ )*run\s+([A-Za-z0-9_-]+)\s+\S+\s+([^\s;]+)/.exec(l.trim()) || /^\[\[ ([A-Za-z0-9_-]+) =~ \$FILTER \]\] && \{.*?node (\S+)/.exec(l.trim());
    if (m && !out.some((s) => s.name === m[1])) out.push({ name: m[1], file: m[2], line: i + 1, ...(/^(?:\S+=\S+ )*NEEDS_MAPBOX=1 /.test(l.trim()) ? { mapbox: true } : {}) });
  });
  return out;
}
export const needMapbox = (all) => new Set(all.filter((s) => s.mapbox).map((s) => s.name));
export function durations(text) {
  const d = {};
  text.split(/\r?\n/).forEach((l) => { const m = /^([A-Za-z0-9_-]+)\s+(\d+)/.exec(l.trim()); if (m) d[m[1]] = Number(m[2]); });
  return d;
}
// expected wall seconds of one shard: `par` workers take the suites in run-all.sh order (what run-all.sh does)
export function wallOf(names, dur, par) {
  const w = new Array(Math.max(1, par)).fill(0);
  for (const n of names) { const i = w.indexOf(Math.min(...w)); w[i] += dur[n] === undefined ? 60 : dur[n]; }
  return Math.max(...w);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const args = process.argv.slice(2), root = args.find((a) => !a.startsWith("--")) || ".";
    const ref = process.env.GITHUB_REF || "";
    const lines = parseShards(readFileSync(join(root, "tests/e2e/shards.txt"), "utf8"));
    const ra = join(root, "tests/e2e/run-all.sh"), all = existsSync(ra) ? suites(readFileSync(ra, "utf8")) : [], tests = all.map((s) => s.name), need = needMapbox(all);
    // the times: the newest run wins (PN_DURATIONS = a file that the workflow restored from the cache), then the file in git
    const dur = {}; for (const f of [join(root, "tests/e2e/durations.txt"), process.env.PN_DURATIONS || ""]) if (f && existsSync(f)) Object.assign(dur, durations(readFileSync(f, "utf8")));
    const shards = expand(lines, tests, dur, need);
    if (args.includes("--count")) { console.log(shards.length); process.exit(0); }
    if (args.includes("--times")) {
      let worst = 0, sum = 0;
      console.log("shard         par  tests  sum s  heavy  wall s  (+ ~45 s setup)");
      for (const s of shards) {
        const re = new RegExp(s.filter), names = all.filter((x) => re.test(x.name)).map((x) => x.name);
        const hv = s.heavy ? names.filter((n) => new RegExp(s.heavy).test(n)) : [], tot = names.reduce((a, n) => a + (dur[n] === undefined ? 60 : dur[n]), 0), wall = wallOf2(names, dur, s.par, hv);
        worst = Math.max(worst, wall); sum += tot;
        console.log(s.name.padEnd(13) + String(s.par).padStart(4) + String(names.length).padStart(7) + String(tot).padStart(7) + String(wallOf(hv, dur, 1)).padStart(7) + String(wall).padStart(8) + (wall > 480 ? "  OVER 8 min" : "") + (names.some((n) => dur[n] === undefined) ? "  (no time for: " + names.filter((n) => dur[n] === undefined).join(", ") + ")" : ""));
      }
      console.log(shards.length + " shards, " + Math.round(sum / 60) + " test minutes, longest shard " + Math.round((worst + 45) / 60 * 10) / 10 + " min with setup");
      process.exit(0);
    }
    let p;
    if (args.includes("--gate")) {
      const include = shards.filter((s) => s.gate);
      if (!include.length) throw new Error("shards.txt has no `gate` shard (the deploy gate would test nothing)");
      p = { include, note: "deploy gate: " + include.map((s) => s.name).join(", ") };
    } else {
      const f = join(root, ".ci-only");
      const only = ref.startsWith("refs/heads/ci/") && existsSync(f) ? parseOnly(readFileSync(f, "utf8")) : null;
      const own = only ? only.filter((n) => tests.includes(n) && !shards.some((s) => s.name === n)) : [];
      if (own.length) {
        const rest = only.filter((n) => !own.includes(n)), named = rest.some((n) => !OTHER_JOBS.has(n) && n !== "bundle") ? plan(shards, rest).include : [];
        p = { include: onlyTests(lines, tests, dur, own, need).concat(named), note: ".ci-only, tests: " + own.join(", ") + (named.length ? "; shards: " + named.map((s) => s.name).join(", ") : "") };
      } else p = plan(shards, only);
      if (only === null && process.env.CHANGED_FILES !== undefined && canSkipE2e(process.env.CHANGED_FILES.split(/\r?\n/))) p = { include: [], note: "e2e skipped: only docs / ops files changed" };
    }
    const include = p.include.map((s) => ({ name: s.name, filter: s.filter, par: s.par, browsers: s.browsers || "chromium", bkey: (s.browsers || "chromium").replace(/\s+/g, "-"), site: s.site || "plain", heavy: s.heavy || "" }));   // bkey: the browser list for a cache key (no spaces)
    console.log("plan: " + include.length + " of " + shards.length + " e2e shards (" + p.note + ")");
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, "matrix=" + JSON.stringify({ include }) + "\ncount=" + include.length + "\n");
    else console.log(JSON.stringify({ include }));
  } catch (e) { console.error("plan FAILED: " + e.message); process.exit(1); }
}
