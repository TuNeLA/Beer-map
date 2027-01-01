// Lane storefinal (22 Dec 2026): the store package (android-cap/: Android + iOS). Static checks: no SDK, no network, no npm ci in android-cap/.
// What the app does with it: tests/e2e/storefinal-pw.js. The builds: .github/workflows/android-cap.yml and ios-cap.yml.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { storeConfig, storeIndex, storePrivacy, swap, OUT, LIBS } from "../../android-cap/scripts/prepare-www.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const rd = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const IOS = "android-cap/ios/App/App/";
const docs = execFileSync("git", ["-C", ROOT, "ls-files", "docs"], { encoding: "utf8", maxBuffer: 1 << 26 }).split("\n").filter(Boolean).map((f) => f.slice(5));

test("config.js of the store app: store + shell on, no Betaversion, no web push key, links use the public address", () => {
  const run = (code) => { const w = { location: { search: "", origin: "https://app.pintsnow.com", pathname: "/" }, document: { referrer: "", documentElement: { classList: { add() {} } } }, sessionStorage: { getItem: () => null, setItem() {} }, localStorage: { getItem: () => null } }; w.window = w; vm.runInNewContext(code, w); return w; };
  const src = rd("docs/config.js"), web = run(src), st = run(storeConfig(src));
  assert.equal(web.OLNU_SHELL, false); assert.ok(web.OLNU_CONFIG.BETA_URL && web.OLNU_CONFIG.VAPID_PUBLIC_KEY, "web build: as before");
  assert.equal(st.OLNU_STORE, true); assert.equal(st.OLNU_SHELL, true);
  assert.equal(st.OLNU_CONFIG.BETA_URL, ""); assert.equal(st.OLNU_CONFIG.VAPID_PUBLIC_KEY, "");
  assert.equal(st.OLNU_BASE(), "https://pintsnow.com/"); assert.equal(web.OLNU_BASE(), "https://app.pintsnow.com/");
  assert.equal(st.OLNU_CONFIG.SUPABASE_URL, web.OLNU_CONFIG.SUPABASE_URL);
  assert.equal(run(storeConfig(src, "pk.abc-1.DEF_2")).OLNU_CONFIG.MAPBOX_TOKEN, "pk.abc-1.DEF_2");
  assert.throws(() => storeConfig(src, "sk.secret"), /public Mapbox token/, "a secret token is refused");
  assert.throws(() => swap("a a", "a", "b", "x"), /exactly once/);
});

// 23 Dec: a web user who came from Gmail (referrer android-app://com.google.android.gm/) got the store texts for the whole session
test("the store flag on the web: only OUR Android package as the referrer, ?app= or Capacitor; every copy of the test is the same", () => {
  const src = rd("docs/config.js");
  const flag = (referrer, search = "", more = {}) => {
    const kept = {}, w = Object.assign({ location: { search, origin: "https://pintsnow.com", pathname: "/" }, document: { referrer, documentElement: { classList: { add() {} } } },
      sessionStorage: { getItem: (k) => kept[k] || null, setItem: (k, v) => { kept[k] = v; } }, localStorage: { getItem: () => null } }, more);
    w.window = w; vm.runInNewContext(src, w); return [w.OLNU_STORE, kept["olnu.store"] || null];
  };
  for (const r of ["android-app://com.google.android.gm/", "android-app://com.slack", "android-app://com.google.android.googlequicksearchbox/https/www.google.com", "android-app://se.olnu.application/", "android-app://com.evil.se.tunela.pintsnow/", "https://pintsnow.com/", ""])
    assert.deepEqual(flag(r), [false, null], "web: " + r);
  for (const r of ["android-app://se.tunela.pintsnow/", "android-app://se.tunela.pintsnow", "android-app://se.olnu.app/", "android-app://se.tunela.olnu/"]) assert.deepEqual(flag(r), [true, "1"], "ours: " + r);
  assert.deepEqual(flag("", "?app=android"), [true, "1"]); assert.deepEqual(flag("", "", { Capacitor: {} }), [true, "1"]);
  const ids = [rd("android-cap/android/app/build.gradle").match(/applicationId "([^"]+)"/)[1], ...JSON.parse(rd("docs/.well-known/assetlinks.json")).map((x) => x.target.package_name)];
  const res = ["config.js", "js/safety.js", "js/spel.js", "js/pnlog.js", "js/dating.js"].map((f) => { const m = rd("docs/" + f).match(/\/\^android-app:.*?\/(?=\.test)/g); assert.equal(m && m.length, 1, f); return m[0]; });
  assert.equal(new Set(res).size, 1, res.join("\n"));
  for (const id of ids.filter(Boolean)) assert.ok(new Function("return " + res[0])().test("android-app://" + id + "/"), id);
});

test("no page or file of the app builds a shared link from its own address (it exists only inside the app)", () => {
  for (const f of docs.filter((x) => /^(js\/[\w-]+|app)\.js$/.test(x) && !/handover|pnmove|dating/.test(x)))
    assert.ok(!/location\.origin\s*\+/.test(rd("docs/" + f)), f + ": use window.OLNU_BASE()");
});

test("index.html of the store app: every script is a file of the app, dating is out, the glue loads right after config.js", () => {
  const out = storeIndex(rd("docs/index.html"));
  const srcs = [...out.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(srcs.length > 200); assert.deepEqual(srcs.filter((s) => !s.startsWith("./")), [], "script from another address");
  assert.equal(srcs[srcs.indexOf("./config.js") + 1], "./js/pn-native.js");
  assert.ok(!/dating/.test(out)); assert.ok(!/jsdelivr|cdnjs/.test(out));
  const csp = out.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, /script-src 'self' capacitor:\/\/app\.pintsnow\.com;/); assert.ok(!/unsafe/.test(csp));
  assert.ok(!/lägg appen på hemskärmen|Lägg till på hemskärmen/.test(out.slice(0, out.indexOf("</head>"))));
  for (const l of LIBS.slice(0, 3)) assert.ok(out.includes("./" + l.to), l.to);
});

test("files that a store app must not carry are left out, and nothing else", () => {
  const gone = docs.filter((f) => OUT.some((re) => re.test(f)));
  for (const f of ["js/dating.js", "js/dating-ui.js", "js/dating-core.js", "js/dating-logic.js", "js/dating-content.js", "dating.css", "stats.html", "flytta.html", "qr.html"]) assert.ok(gone.includes(f), f);
  assert.deepEqual(docs.filter((f) => /dating/.test(f) && !gone.includes(f)), []);
  for (const f of ["index.html", "app.js", "regler.html", "integritet.html", "radera.html", "js/safety.js"]) assert.ok(!gone.includes(f), f);
  const html = storeIndex(rd("docs/index.html"));
  assert.deepEqual(gone.filter((f) => html.includes('"./' + f + '"')), [], "index.html still loads a file that is left out");
});

test("libraries: the same versions as the web app loads, exact pins, one Capacitor version", () => {
  const pkg = JSON.parse(rd("android-cap/package.json")), all = { ...pkg.dependencies, ...pkg.devDependencies };
  for (const [n, v] of Object.entries(all)) assert.match(v, /^\d+\.\d+\.\d+$/, n + " is not an exact version");
  for (const n of ["android", "ios", "cli"]) assert.equal(all["@capacitor/" + n], all["@capacitor/core"]);
  for (const l of LIBS) { const [, name, v] = l.url.match(/(?:npm|libs)\/(@?[\w-]+(?:\/supabase-js)?)[@/](\d+\.\d+\.\d+)\//); assert.equal(all[name], v, name + " in android-cap/package.json"); }
  assert.ok(!all["@capacitor/push-notifications"], "native push is not in the app (README 'Native push'): without Firebase it crashes at register()");
});

test("the store texts say that only error reports are sent (strip-logging.py --check guards it)", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pn-strip-"));
  try {
    fs.mkdirSync(path.join(dir, "js"));
    for (const f of ["index.html", "integritet.html", "sw.js", "js/i18n.js", "js/app-account.js", "js/pnlog.js", "js/pnlog-crash.js", "js/pnlog-hooks.js"]) fs.copyFileSync(path.join(ROOT, "docs", f), path.join(dir, f));
    const py = (...a) => execFileSync("python3", ["-I", path.join(ROOT, "scripts/strip-logging.py"), dir, ...a], { encoding: "utf8", stdio: "pipe" });
    assert.throws(() => py("--check"), (e) => /app use is logged/.test(e.stdout));
    py(); py("--check");
    const t = fs.readFileSync(path.join(dir, "js/i18n.js"), "utf8");
    const pr = storePrivacy(fs.readFileSync(path.join(dir, "integritet.html"), "utf8")).replace(/<[^>]+>/g, " ");
    assert.ok(!/betan|Betaversion|beta channel|During the beta|jsDelivr|Positionslogg|telefonmodell|device model/i.test(pr), "the page in the app speaks of things that this app does not do");
    assert.ok(/Radera/.test(pr) && /Mapbox/.test(pr) && /Felrapporter/.test(pr));
    assert.ok(!/hur appen används|how the app is used/.test(t)); assert.ok(/Vi sparar bara felrapporter/.test(t) && /We only keep error reports/.test(t));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* ---------------- Android ---------------- */
test("Android: permissions match the features; no backup of the login; invite links only for the start page", () => {
  const m = rd("android-cap/android/app/src/main/AndroidManifest.xml");
  const perms = [...m.matchAll(/<uses-permission android:name="([^"]+)"(?! tools)/g)].map((x) => x[1].split(".").pop()).filter((x) => x !== "AD_ID").sort();
  assert.deepEqual(perms, ["ACCESS_COARSE_LOCATION", "ACCESS_FINE_LOCATION", "CAMERA", "INTERNET", "MODIFY_AUDIO_SETTINGS", "RECORD_AUDIO", "VIBRATE"]);
  assert.match(m, /AD_ID" tools:node="remove"/);
  assert.match(m, /android:allowBackup="false"/); assert.match(rd("android-cap/android/app/src/main/res/xml/data_extraction_rules.xml"), /<device-transfer>/);
  assert.match(m, /android:screenOrientation="portrait"/);
  assert.match(m, /autoVerify="true"[\s\S]*android:host="pintsnow\.com"[\s\S]*android:path="\/"/);
});

/* ---------------- iOS ---------------- */
const plist = (s) => Object.fromEntries([...s.matchAll(/<key>([^<]+)<\/key>\s*(?:<string>([^<]*)<\/string>|<(true|false)\/>)/g)].map((m) => [m[1], m[3] ? m[3] === "true" : m[2]]));
const strings = (s) => Object.fromEntries([...s.matchAll(/^"([^"]+)" = "([^"]*)";$/gm)].map((m) => [m[1], m[2]]));

test("iOS: bundle id, iOS 15, iPhone only, portrait, no background mode, no encryption question", () => {
  const p = rd("android-cap/ios/App/App.xcodeproj/project.pbxproj"), i = rd(IOS + "Info.plist"), d = plist(i);
  assert.equal((p.match(/PRODUCT_BUNDLE_IDENTIFIER = se\.tunela\.pintsnow;/g) || []).length, 2);
  assert.deepEqual([...new Set(p.match(/IPHONEOS_DEPLOYMENT_TARGET = [\d.]+/g))], ["IPHONEOS_DEPLOYMENT_TARGET = 15.0"]);
  assert.deepEqual([...new Set(p.match(/TARGETED_DEVICE_FAMILY = [^;]+/g))], ["TARGETED_DEVICE_FAMILY = 1"]);
  assert.equal(d.ITSAppUsesNonExemptEncryption, false);
  assert.ok(!/UIBackgroundModes|NSLocationAlways|NSUserTracking|NSAllowsArbitraryLoads/.test(i));
  assert.match(i, /<key>UISupportedInterfaceOrientations<\/key>\s*<array>\s*<string>UIInterfaceOrientationPortrait<\/string>\s*<\/array>/);
  assert.ok(!/DEVELOPMENT_TEAM = \w/.test(p), "no team id in git");
  for (const f of ["PrivacyInfo.xcprivacy in Resources", "InfoPlist.strings in Resources"]) assert.equal(p.split(f).length - 1, 2, f + " must be declared and in the build phase");
});

test("iOS: every permission question exists in Swedish and English and names the use", () => {
  const d = plist(rd(IOS + "Info.plist")), sv = strings(rd(IOS + "sv.lproj/InfoPlist.strings")), en = strings(rd(IOS + "en.lproj/InfoPlist.strings"));
  const keys = Object.keys(d).filter((k) => /UsageDescription$/.test(k)).sort();
  assert.deepEqual(keys, ["NSCameraUsageDescription", "NSLocationWhenInUseUsageDescription", "NSMicrophoneUsageDescription", "NSPhotoLibraryAddUsageDescription"]);
  for (const k of keys) { assert.equal(sv[k], d[k], k + ": sv = Info.plist"); assert.ok(en[k] && en[k].length > 30 && en[k] !== sv[k], k + ": en"); }
});

test("iOS: privacy manifest is complete and names no tracking", () => {
  const x = rd(IOS + "PrivacyInfo.xcprivacy");
  assert.match(x, /<key>NSPrivacyTracking<\/key>\s*<false\/>/);
  const types = [...x.matchAll(/<string>NSPrivacyCollectedDataType([A-Z]\w+)<\/string>/g)].map((m) => m[1]).filter((t) => !/^Purpose/.test(t));
  for (const t of ["PreciseLocation", "CoarseLocation", "UserID", "EmailAddress", "Name", "PhoneNumber", "PhotosorVideos", "AudioData", "EmailsOrTextMessages", "OtherUserContent", "OtherFinancialInfo", "Contacts", "CrashData"]) assert.ok(types.includes(t), t);   // Contacts: Apple counts the social graph (friends, groups)
  assert.match(x, /NSPrivacyAccessedAPICategoryUserDefaults[\s\S]*CA92\.1/); assert.match(x, /NSPrivacyAccessedAPICategoryFileTimestamp[\s\S]*C617\.1/);
});

test("iOS: app icon is 1024 px without transparency", () => {
  const b = fs.readFileSync(path.join(ROOT, IOS, "Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png"));
  assert.equal(b.readUInt32BE(16), 1024); assert.equal(b.readUInt32BE(20), 1024); assert.equal(b[25], 2, "colour type 2 = RGB, no alpha");
});

test("iOS workflow: signing only with secrets, no secret value in the file, never on a normal push", () => {
  const w = rd(".github/workflows/ios-cap.yml");
  for (const s of ["IOS_TEAM_ID", "ASC_KEY_ID", "ASC_ISSUER_ID", "ASC_KEY_P8_B64"]) assert.ok(w.includes("secrets." + s), s);
  assert.ok(!/BEGIN (EC )?PRIVATE KEY/.test(w));
  assert.match(w, /CODE_SIGNING_ALLOWED=NO/); assert.match(w, /inputs\.testflight/);
});
