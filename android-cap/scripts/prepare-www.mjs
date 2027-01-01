// PintsNow store build (Android + iOS): make android-cap/www from the repo's docs/. The repo's docs/ is never changed.
//   node android-cap/scripts/prepare-www.mjs        (run from anywhere, after npm ci in android-cap/)
// Steps:
//   1. copy docs/ to a NEW android-cap/www (the old www is replaced; it is a build output, see .gitignore)
//   2. take out what a store app must not carry: the dating feature, the owner's statistics pages, the address-move pages (OUT below)
//   3. config.js: the store flag is forced on (OLNU_STORE, class olnu-store) + OLNU_SHELL; no Betaversion switch (BETA_URL ""), no web push
//      key; optional Mapbox token from the environment PN_MAPBOX_TOKEN (iPhone needs its own token, see README "Mapbox")
//   4. the 4 libraries that the web loads from a CDN come from node_modules into www/vendor/. The file must have the same SRI hash as
//      docs/ asks for (= the same bytes). Why: Apple 2.5.2 (no code from the network) and the app starts without a network.
//   5. native/pn-native.js → www/js/, loaded right after config.js
//   6. scripts/strip-logging.py: crash reports only (owner decision 8 Nov 2026); it also stamps ?v= and sw.js VERSION ("-store")
//   7. checks. Exit 1 = do not build.
import { cpSync, existsSync, readFileSync, writeFileSync, rmSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const CAP = resolve(HERE, "..");
const REPO = resolve(CAP, "..");
const WWW = join(CAP, "www");
const die = (m) => { console.error("prepare-www FAILED: " + m); process.exit(1); };
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: "utf8", cwd: REPO });
  if (r.status !== 0) die(cmd + " " + args.join(" ") + "\n" + (r.stderr || r.stdout).slice(0, 1500));
  return r.stdout;
};
// Replace a text that must be there exactly n times. docs/ changed = this fails loud (no silent web build in a store app).
export function swap(src, from, to, what, n = 1) {
  if (src.split(from).length !== n + 1) throw new Error(what + ": must be there exactly " + (n === 1 ? "once" : n + " times") + ": " + from.trim());
  return src.split(from).join(to);
}

// The exact text in docs/config.js that this step changes.
// The flag is forced just before it is published (after the detection in config.js), so nothing in config.js can turn it off.
export const FLAG_OLD = "  window.OLNU_STORE = s;\n";
export const FLAG_NEW = "  s = true; try { sessionStorage.setItem(\"olnu.store\", \"1\"); } catch (e) {}   // android-cap prepare-www.mjs: store build (F1)\n" + FLAG_OLD;
const SHELL_OLD = "  window.OLNU_SHELL = !!window.Capacitor;\n", SHELL_NEW = "  window.OLNU_SHELL = true;   // android-cap prepare-www.mjs\n";

export function storeConfig(src, token, noServer) {
  let s = swap(src, FLAG_OLD, FLAG_NEW, "config.js");
  if (noServer) s = s.replace(/^  SUPABASE_URL: "[^"]*"/m, "  SUPABASE_URL: \"\"");   // test builds on GitHub only (PN_NO_SERVER=1): no account on the live server
  s = swap(s, SHELL_OLD, SHELL_NEW, "config.js");
  for (const k of ["BETA_URL", "VAPID_PUBLIC_KEY"]) {
    const m = s.match(new RegExp("^  " + k + ": \"[^\"]*\"", "m"));
    if (!m) throw new Error("config.js: " + k + " is missing");
    s = s.replace(m[0], "  " + k + ": \"\"");
  }
  if (token) {
    if (!/^pk\.[\w.-]+$/.test(token)) throw new Error("PN_MAPBOX_TOKEN is not a public Mapbox token (pk.…)");
    s = swap(s, "  MAPBOX_TOKEN: \"\"", "  MAPBOX_TOKEN: \"" + token + "\"", "config.js");
  }
  return s;
}

// Not in a store app. dating*: Öppen ikväll is beta only (js/dating.js has its own gate; here the code is not even in the package).
// stats*: the owner's page. flytta / karta3d / qr / 404 / og-image / docs/: web address pages and pictures for link previews.
export const OUT = [/^js\/dating[\w-]*\.js$/, /^dating\.css$/, /^stats[\w-]*\.(js|html)$/, /^flytta\.html$/, /^js\/karta3d\.js$/, /^karta3d\.html$/, /^404\.html$/, /^qr\.html$/, /^DIALEKT\.md$/, /^og-image\.png$/, /^docs\//, /^\.well-known\//];

// file in node_modules, its web address in docs/, its place in www/
export const LIBS = [
  ["mapbox-gl/dist/mapbox-gl.js", "https://cdn.jsdelivr.net/npm/mapbox-gl@3.32.0/dist/mapbox-gl.js"],
  ["mapbox-gl/dist/mapbox-gl.css", "https://cdn.jsdelivr.net/npm/mapbox-gl@3.32.0/dist/mapbox-gl.css"],
  ["@supabase/supabase-js/dist/umd/supabase.js", "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js"],
  ["qrcodejs/qrcode.min.js", "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"],
  ["html2canvas/dist/html2canvas.min.js", "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"]
].map(([file, url]) => ({ file, url, to: "vendor/" + file.split("/").pop() }));
const MB = "https://cdn.jsdelivr.net/npm/mapbox-gl@\" + MB_VER + \"/dist/";   // js/basemap.js builds the address from MB_VER

export function storeIndex(html) {
  let s = html;
  for (const l of LIBS) s = s.split(l.url).join("./" + l.to);
  s = s.replace(/<(?:link|script)[^>]*"\.\/vendor\/[^>]*>/g, (t) => t.replace(/ (?:integrity|crossorigin)="[^"]*"/g, ""));   // own files: the hash was checked at build time (main)
  s = s.replace(/<link rel="(?:preconnect|dns-prefetch)" href="https:\/\/(?:cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|server\.arcgisonline\.com)"[^>]*>\n?/g, "");
  // script-src: only the app's own files. capacitor://…: WebKit is not clear about 'self' for an own scheme, so the address is written out.
  s = s.replace(/script-src 'self'[^;]*;/, "script-src 'self' capacitor://app.pintsnow.com;").replace("worker-src 'self' blob:", "worker-src 'self' capacitor://app.pintsnow.com blob:");
  s = s.replace(/<!--[^>]*js\/dating\.js[\s\S]*?-->\n?/, "");
  s = swap(s, "<script defer src=\"./js/dating.js\"></script>\n", "", "index.html");
  s = swap(s, "<script defer src=\"./config.js\"></script>\n", "<script defer src=\"./config.js\"></script>\n<script defer src=\"./js/pn-native.js\"></script>\n", "index.html");
  // web texts for link previews and "add to home screen"
  s = s.replace(/<meta (?:property="og:|name="twitter:)[^>]*>\n?/g, "").replace(/<meta name="description"[^>]*>\n?/, "").replace(/<link rel="manifest"[^>]*>\n?/, "");
  return s;
}

// The privacy page inside the store app says what THIS app does: no speed data, no usage log, no position log, no Betaversion, no code CDN.
// (The page on pintsnow.com covers the web app too and says the same about the store apps in its beta part.) A missing text = stop.
export function storePrivacy(html) {
  const cut = (s, re, to, what) => { if (!re.test(s)) throw new Error("integritet.html: " + what + " not found (text changed?)"); return s.replace(re, to); };
  let s = html;
  s = cut(s, /<tr><td>Snabbhetsdata:[\s\S]*?<\/tr>/, "<tr><td>Felrapporter: felmeddelande, var i koden, appversion</td><td>Hitta buggar (6.1 f)</td><td>30 dagar</td></tr>", "row Snabbhetsdata");
  s = cut(s, /<tr><td>Användning:[\s\S]*?<\/tr>\n?/, "", "row Användning");
  s = cut(s, /<tr><td>Positionslogg[\s\S]*?<\/tr>\n?/, "", "row Positionslogg");
  s = cut(s, /(<li><b>GitHub Pages<\/b> – visar) själva appen/, "$1 webbplatsen pintsnow.com", "GitHub Pages");   // the app's files are in the app
  s = cut(s, /<li><b>jsDelivr<\/b>[\s\S]*?<\/li>\n?/, "", "jsDelivr");
  s = cut(s, / och Google Fonts ser din IP-adress när de skickar kartbilder och typsnitt\./, " ser din IP-adress när de skickar kartbilder.", "Google Fonts");
  s = cut(s, / speed data \(device model, browser, load time, errors\),/, " error reports (message, code location, app version),", "speed data (en)");
  s = cut(s, / During the beta: usage events[^.]*\./, "", "During the beta (en)");
  s = cut(s, /; device model and browser are removed after 30 days/, "", "device model (en)");
  s = cut(s, /<p><b>🧪 Betaversion \(frivillig\):[\s\S]*?<\/p>\n?/, "", "Betaversion");
  return cut(s, / The optional 🧪 Beta channel logs[^<]*/, "", "Beta channel (en)");
}

function files(dir, base = "") {
  return readdirSync(dir).flatMap((n) => { const p = join(dir, n), r = base + n; return statSync(p).isDirectory() ? files(p, r + "/") : [r]; });
}

// js/ and html of the finished folder: no address of a code CDN may be left (Apple 2.5.2)
export function leftovers(www) {
  const bad = [];
  for (const f of files(www)) {
    if (!/\.(js|html|css)$/.test(f) || f.startsWith("vendor/")) continue;
    const t = readFileSync(join(www, f), "utf8");
    if (f !== "sw.js" && /https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|unpkg\.com|esm\.sh)\//.test(t)) bad.push(f + ": code from a CDN");
    if (/pintsnow-beta\/"/.test(t)) bad.push(f + ": beta address");
  }
  return bad;
}

function main() {
  if (!existsSync(join(REPO, "docs", "index.html"))) die("no docs/index.html next to android-cap/");
  rmSync(WWW, { recursive: true, force: true });
  cpSync(join(REPO, "docs"), WWW, { recursive: true });
  let gone = 0;
  for (const f of files(WWW)) if (OUT.some((re) => re.test(f))) { rmSync(join(WWW, f)); gone++; }
  const edit = (f, fn) => { try { writeFileSync(join(WWW, f), fn(readFileSync(join(WWW, f), "utf8"))); } catch (e) { die(e.message); } };
  const web = ["index.html", "js/basemap.js", "js/boot.js", "js/knas.js"].map((f) => readFileSync(join(WWW, f), "utf8")).join("\n");
  mkdirSync(join(WWW, "vendor"), { recursive: true });
  for (const l of LIBS) {
    const p = join(CAP, "node_modules", l.file);
    if (!existsSync(p)) die("run npm ci in android-cap/ first: " + l.file + " is missing");
    const b = readFileSync(p), sri = "sha384-" + createHash("sha384").update(b).digest("base64");
    if (web.indexOf(sri) < 0) die(l.file + " is not the file that the web app uses (" + sri + "). Same version in docs/ and android-cap/package.json?");
    writeFileSync(join(WWW, l.to), b);
  }
  edit("config.js", (s) => storeConfig(s, process.env.PN_MAPBOX_TOKEN || "", process.env.PN_NO_SERVER === "1"));
  edit("index.html", storeIndex);
  edit("js/basemap.js", (s) => swap(s, MB, "./vendor/", "js/basemap.js", 2));
  edit("js/boot.js", (s) => swap(s, LIBS[3].url, "./" + LIBS[3].to, "js/boot.js"));
  edit("js/knas.js", (s) => swap(s, LIBS[4].url, "./" + LIBS[4].to, "js/knas.js"));
  cpSync(join(CAP, "native", "pn-native.js"), join(WWW, "js", "pn-native.js"));
  process.stdout.write(run("python3", ["-I", join(REPO, "scripts", "strip-logging.py"), WWW]));
  edit("integritet.html", storePrivacy);
  process.stdout.write(run("node", [join(REPO, "scripts", "stamp.mjs"), WWW, "--suffix", "-store"]));
  run("python3", ["-I", join(REPO, "scripts", "strip-logging.py"), WWW, "--check"]);
  process.stdout.write(run("node", [join(REPO, "scripts", "stamp.mjs"), WWW, "--check"]));
  const ver = (readFileSync(join(WWW, "sw.js"), "utf8").match(/^var VERSION = "([^"]*)";/m) || [])[1] || "";
  if (!/-store$/.test(ver)) die("sw.js VERSION is not a store stamp: " + ver);
  if (readFileSync(join(WWW, "config.js"), "utf8").indexOf(FLAG_NEW) < 0) die("store flag missing in www/config.js");
  const bad = leftovers(WWW);
  if (bad.length) die(bad.join("\n"));
  console.log("prepare-www ok: " + WWW + " (VERSION " + ver + ", OLNU_STORE on, " + gone + " web-only files out, " + LIBS.length + " libraries local, Mapbox token " + (process.env.PN_MAPBOX_TOKEN ? "from PN_MAPBOX_TOKEN" : "from the server") + (process.env.PN_NO_SERVER === "1" ? ", NO SERVER: a test build, never for a store" : "") + ")");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
