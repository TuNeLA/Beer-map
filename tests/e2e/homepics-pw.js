// Throw-away, CI only: pictures of lane home, after (this commit) and before (big-update without the lane). node homepics-pw.js <port>
const { execSync, spawnSync, spawn } = require("child_process"), path = require("path"), fs = require("fs"), OUT = require("./env.js").OUT, OLD = process.env.HOME_OLD || "a2149c77";
const DIR = OUT + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
const env = Object.assign({}, process.env, { HOME_E2E: __dirname + "/", HOME_SHOTS: DIR }); let bad = 0;
const run = (f, port, when) => { const r = spawnSync(process.execPath, [path.join(__dirname, "homepics", f), String(port), when], { env, encoding: "utf8", timeout: 400000 }); const t = (r.stdout || "") + (r.stderr || ""); console.log(t.slice(0, 9000)); const ok = r.status === 0 && !/FAILED|CRASH/.test(t); if (!ok && when === "after") bad++; console.log((ok || when !== "after" ? "PASS " : "FAIL ") + f + " " + when); };
run("shoot-a.js", process.argv[2], "after"); run("shoot-b.js", process.argv[2], "after");
let srv = null;
try {
  const root = path.resolve(__dirname, "../.."), full = execSync("git ls-remote origin refs/heads/big-update", { cwd: root, encoding: "utf8" }).split(/\s/)[0];
  execSync(`git fetch -q --depth=1 origin ${full} && rm -rf /tmp/oldsite && mkdir -p /tmp/oldsite && git archive ${full} docs | tar -x -C /tmp/oldsite`, { cwd: root, shell: "/bin/bash", stdio: "inherit" });
  srv = spawn("python3", [path.join(__dirname, "serve.py"), "18931", "/tmp/oldsite/docs"], { env: Object.assign({}, process.env, { PN_TARGET: "staging" }), stdio: "ignore" }); execSync("sleep 3");
  run("shoot-a.js", 18931, "before"); run("shoot-b.js", 18931, "before");
  const red = spawnSync(process.execPath, [path.join(__dirname, "home-pw.js"), "18931"], { env: process.env, encoding: "utf8", timeout: 420000 });   // the same test on the code without the lane: it must be red
  const o = (red.stdout || "").split("\n"); console.log("OLD CODE: " + o.filter((l) => /^PASS/.test(l)).length + " pass, " + o.filter((l) => /^FAIL/.test(l)).length + " fail"); o.filter((l) => /^FAIL/.test(l)).forEach((l) => console.log("old " + l.slice(0, 170)));
} catch (e) { console.log("info: no before pictures: " + String(e.message).slice(0, 300)); }
if (srv) srv.kill(); console.log("SUMMARY " + fs.readdirSync(DIR).length + " pictures"); process.exit(bad ? 1 : 0);
