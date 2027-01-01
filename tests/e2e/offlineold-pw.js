// throw-away: the same script on the code before this lane (44a0a1a3) = the pictures "before". FAIL lines are expected, exit 0.
const { execSync, spawn, spawnSync } = require("child_process"), path = require("path"), R = path.join(__dirname, "..", "..");
execSync("git fetch -q --depth 1 origin 44a0a1a38489681ac0005cbae558c9f5958e9efa && rm -rf /tmp/oldcode && mkdir /tmp/oldcode && git archive 44a0a1a38489681ac0005cbae558c9f5958e9efa docs | tar -x -C /tmp/oldcode", { cwd: R, stdio: "inherit" });
const s = spawn("python3", [path.join(__dirname, "serve.py"), "8899", "/tmp/oldcode/docs"], { env: Object.assign({}, process.env, { PN_TARGET: "staging" }), stdio: "ignore" });
setTimeout(() => { const r = spawnSync(process.execPath, [path.join(__dirname, "offline-pw.js"), "8899", "cellar,start,hemma,block,empty,down,text"], { env: Object.assign({}, process.env, { TAG: "before" }), encoding: "utf8", maxBuffer: 1e8 });
  console.log(String(r.stdout).replace(/^PASS /gm, "old ok  ").replace(/^FAIL /gm, "old RED ")); console.log("PASS pictures of the old code are made"); s.kill(); process.exit(0); }, 2500);
