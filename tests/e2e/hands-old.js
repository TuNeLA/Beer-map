const { spawn, spawnSync } = require("child_process"), path = require("path"), P = 8891;
const srv = spawn("python3", [path.join(__dirname, "serve.py"), String(P), path.join(__dirname, "old/docs")], { stdio: "ignore", env: Object.assign({}, process.env, { PN_TARGET: "staging" }) });
setTimeout(() => { const r = spawnSync("node", [path.join(__dirname, "hands-pw.js"), String(P)], { encoding: "utf8", maxBuffer: 5e7 }); srv.kill();
  const o = String(r.stdout || ""), red = (o.match(/^FAIL /gm) || []).length; console.log(o.replace(/^PASS /gm, "old ok  ").replace(/^FAIL /gm, "old RED ").replace(/^SUMMARY/gm, "old summary")); console.log((red > 10 ? "PASS" : "FAIL") + " the old code is measured: " + red + " red"); process.exit(0); }, 2500);
