// throw-away (ci/ branch only): party-pw.js against the code before lane party (docs/_old). Red is expected, so this wrapper ends with 0.
const { spawnSync } = require("child_process"), r = spawnSync("node", ["party-pw.js", process.argv[2], "fw|people|cer"], { cwd: __dirname, encoding: "utf8", env: { ...process.env, PRE: "/_old" }, maxBuffer: 1e8 });
console.log(r.stdout + r.stderr); const f = (r.stdout.match(/^FAIL /gm) || []).length; console.log("old code: exit " + r.status + ", FAIL lines " + f); process.exit(r.status && f ? 0 : 1);
