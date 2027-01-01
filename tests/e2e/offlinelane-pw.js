// throw-away: the lane alone (docs-lane/), all parts. Pictures: out/ui1-shots/offline-lane
const { spawn, spawnSync } = require("child_process"), path = require("path"), R = path.join(__dirname, "..", "..");
const s = spawn("python3", [path.join(__dirname, "serve.py"), "8898", path.join(R, "docs-lane")], { env: Object.assign({}, process.env, { PN_TARGET: "staging" }), stdio: "ignore" });
setTimeout(() => { const run = (a, d) => { const r = spawnSync(process.execPath, [path.join(__dirname, "offline-pw.js"), "8898"].concat(a), { env: Object.assign({}, process.env, { SHOTS: require("./env.js").OUT + "ui1-shots/" + d }), encoding: "utf8", maxBuffer: 1e8 }); console.log(r.stdout); return r.status; };
  const a = run([], "offline-lane"), b = run(["wk"], "offline-lane-wk"); s.kill(); process.exit(a || b ? 1 : 0); }, 2500);
