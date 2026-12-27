// storefinal-pw.js — lane storefinal (22 Dec 2026): the store build rules (window.OLNU_STORE) and the native shell glue (android-cap/native/pn-native.js).
// Part 1, store flag: "Annat" gives one plain fact line and no clink; crossing 10 gives the care line with "Ta dig hem" (B2b); no text asks for a
//   picture of a drink, no "dricker nu", no hangover report, no "Wrapped" name; an avatar item behind a beer-count medal names the rank (A33);
//   the terms are one tap away. The web build keeps its texts (same mocks).
// Part 2, shell: a fake Capacitor (only what native-bridge.js gives) + the real pn-native.js, loaded as prepare-www.mjs loads it: no service worker, no
//   install guide, no update button, no Betaversion switch, public share links, share / save go to the plugins, the Android back button, links into the app,
//   Regler inside the app, iPhone position + haptics.
// 390 px, mocked Supabase (d2-helpers). Usage: node storefinal-pw.js <port>
const { ctxFor, boot, wait, clickJS } = require("./d2-helpers.js");
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 500)); };
const NATIVE = path.join(__dirname, "../../android-cap/native/pn-native.js");
const UA = { android: "Mozilla/5.0 (Linux; Android 16; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0 Mobile Safari/537.36",
  ios: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148" };
const wrapped = { kind: "month", from: "2026-10-01", nights: 6, bars: 4, beers: 31, home_nights: 5, skal_given: 7, skal_got: 3, best_evening: "2026-10-17", best_bars: 2, title: "Löjtnant Lager" };

function fakeShell(os) {   // runs in the page before every script
  const calls = window.__cap = [], lis = window.__capL = {};
  const p = (plug, m, ret) => (o) => { calls.push([plug, m, o || null]); return Promise.resolve().then(() => (typeof ret === "function" ? ret(o) : ret)); };
  const pos = () => ({ timestamp: 1, coords: { latitude: 60.1511, longitude: 15.1876, accuracy: 12 } });
  const Plugins = {
    App: { addListener: (ev, cb) => { lis[ev] = cb; return Promise.resolve(); }, getLaunchUrl: p("App", "getLaunchUrl", () => (sessionStorage.getItem("t.launch") ? { url: sessionStorage.getItem("t.launch") } : null)), minimizeApp: p("App", "minimizeApp") },
    Share: { share: p("Share", "share", () => { if (window.__cancel) throw new Error("Share canceled"); return {}; }) },
    Filesystem: { writeFile: p("Filesystem", "writeFile", (o) => ({ uri: "file:///cache/" + o.path })), rmdir: p("Filesystem", "rmdir", () => { throw new Error("no dir"); }) } };
  if (os === "ios") {
    Plugins.Haptics = { impact: p("Haptics", "impact") };
    Plugins.Geolocation = { getCurrentPosition: p("Geolocation", "getCurrentPosition", () => { if (window.__denied) throw Object.assign(new Error("Location permission request was denied."), { code: "OS-PLUG-GLOC-0003" }); return pos(); }),
      watchPosition: (o, cb) => { calls.push(["Geolocation", "watchPosition", o]); setTimeout(() => cb(pos()), 5); return "cb1"; }, clearWatch: p("Geolocation", "clearWatch"),
      checkPermissions: p("Geolocation", "checkPermissions", () => ({ location: window.__denied ? "denied" : "granted" })) };
  }
  window.Capacitor = { getPlatform: () => os, isNativePlatform: () => true, Plugins };
}

async function open(browser, o) {
  const { ctx, page } = await ctxFor(browser, { width: 390, height: 844 }, o.os ? { ua: UA[o.os] } : {});
  if (o.store) await ctx.addInitScript(() => { try { sessionStorage.setItem("olnu.store", "1"); } catch (e) {} });
  if (o.os) {
    await ctx.addInitScript(() => { try { localStorage.setItem("olnu.logCons", "0"); } catch (e) {} });   // docs/ still has pnlog.js: its question "Hjälp till?" (not in the package) must not open in the middle of the back test
    await ctx.addInitScript(fakeShell, o.os);
    if (o.launch) await ctx.addInitScript((u) => { try { if (!sessionStorage.getItem("t.launch")) sessionStorage.setItem("t.launch", u); } catch (e) {} }, o.launch);
    await page.route((u) => u.pathname === "/" || u.pathname === "/index.html", async (r) => {
      const res = await r.fetch(), t = await res.text();
      await r.fulfill({ response: res, body: t.replace('<script defer src="./config.js"></script>', '<script defer src="./config.js"></script>\n<script defer src="./js/pn-native.js"></script>') });
    });
    await page.route(/\/js\/pn-native\.js/, (r) => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(NATIVE, "utf8") }));
    await page.route(/\/config\.js/, async (r) => {   // what prepare-www.mjs storeConfig changes and a page can see
      const res = await r.fetch(), t = await res.text();
      await r.fulfill({ response: res, body: t.replace(/BETA_URL: "[^"]*"/, 'BETA_URL: ""').replace(/VAPID_PUBLIC_KEY: "[^"]*"/, 'VAPID_PUBLIC_KEY: ""') });
    });
  }
  let drinks = o.drinks || 7;
  const J = (r, d) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(d) });
  await page.route(/rest\/v1\/rpc\/post_other(_v2)?$/, (r) => J(r, { accepted: true, beer_count: drinks - 1, other_count: 1, drinks, lat: 60.1511, lng: 15.1876, wait_seconds: 600 }));
  await page.route(/rest\/v1\/rpc\/my_wrapped$/, (r) => J(r, wrapped));
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await boot(page);
  return { ctx, page, errs };
}
const REV = () => ({ rule: (window.OLNU_PEN.packs().find((p) => p.id === "skal") || {}).rule || "", het: window.MEDALS.storeHidden("het"), med: window.MEDALS.storeHidden("medevac"),
  pin: [...document.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")).find((x) => /^Plats för /.test(x)) || "" });
const closeSheet = async (page) => { await page.evaluate(() => { const s = document.getElementById("sheet"); if (s && !s.hidden) document.getElementById("sheet-close").click(); }); await wait(page, 900); };
const body = (page) => page.evaluate(() => document.getElementById("sheet-body").innerText);

async function annat(page) {   // log a glass of wine the way a person does; what the app says and plays
  await page.evaluate(() => { window.__cl = 0; const S = window.FX.sound, f = S.clink; S.clink = function () { window.__cl++; return f.apply(this, arguments); };
    window.__said = []; new MutationObserver((l) => l.forEach((m) => { const t = (m.target.nodeType === 3 ? m.target.parentNode : m.target); const x = t.closest && t.closest("#toasts"); if (x && x.innerText.trim()) window.__said.push(x.innerText.trim()); })).observe(document.getElementById("toasts"), { childList: true, subtree: true, characterData: true }); });
  await clickJS(page, "#btn-other"); await wait(page, 1200);
  await page.evaluate(() => { const b = [...document.querySelectorAll("#sheet-body button")].find((x) => /^\s*Vin\s*$/.test(x.innerText)); b.click(); });
  await wait(page, 2500);
  return page.evaluate(() => ({ said: [...new Set(window.__said)], last: document.getElementById("toasts").innerText.trim(), clink: window.__cl, actions: [...document.querySelectorAll("#toasts button")].map((b) => b.innerText.trim()) }));
}

(async () => {
  const browser = await chromium.launch({ executablePath: require("./env.js").CHROME });
  try {
    /* ---------- 1. store flag ---------- */
    let { ctx, page, errs } = await open(browser, { store: false });
    const w = await annat(page);
    ok("web: Annat clinks and has a line about the drink (as before)", w.clink > 0 && w.said.length > 0 && !w.said.some((s) => /^Vin loggat$/.test(s)), w);
    const wt = await page.evaluate(() => ({ g: window.I18N.t("drinkingOf", 3, 4).replace(/<[^>]+>/g, ""), sk: JSON.stringify(window.SKAL._texts), lock: window.AVATAR.lockText(window.AVATAR.LOCKS["nk:10"]), how: window.MEDALS.info("spoke").how }));
    ok("web: '3 av 4 dricker nu', the medal lock 'Tian' and the medal texts are unchanged; Skåltimmen asks for the place, not the drink (r-clean R-72: one copy for web and store)", /dricker nu/.test(wt.g) && !/dricka/.test(wt.sk) && /Tian/.test(wt.lock) && /^Drick en öl/.test(wt.how), wt);
    await page.evaluate(() => window.PRIVACY.showPrivacy()); await wait(page, 1200);
    ok("web: the privacy sheet is unchanged (no extra link)", !/pintsnow\.com\/regler/.test(await body(page)));
    ok("web: the privacy sheet still names the speed data that the web app may keep", /Snabbhetsdata: telefonmodell/.test(await body(page)) && /GitHub Pages/.test(await body(page)));
    const wr = await page.evaluate(REV);
    ok("web (review): penalty pack, medals and pin label as before", /ta en skvätt/.test(wr.rule) && !wr.het && !wr.med && /nästa öl/.test(wr.pin || "nästa öl"), wr);
    await ctx.close();

    ({ ctx, page, errs } = await open(browser, { store: true }));
    const s = await annat(page);
    ok("store: Annat = one plain fact, no clink, no joke", s.clink === 0 && s.said.some((x) => /^Vin loggat$/.test(x)), s);
    const c = await page.evaluate(() => [4, 5, 9, 10, 12, 15].map((n) => { const x = window.EXTRAS.storeCare(n, n - 1); return x && x.text + "|" + x.opts.action.label; }));
    ok("store: care line at 5 (water), 10 and 15 (the way home), nothing between", c[0] === null && /vatten.*Logga vatten/.test(c[1]) && c[2] === null && /följer dig hem.*Ta dig hem/.test(c[3]) && c[4] === null && c[5] === c[3], c);
    const st = await page.evaluate(() => {
      const A = window.AVATAR, keys = ["nk:10", "bg:38", "fp:11", "gl:20", "er:7", "hw:32"];
      return { g: window.I18N.t("drinkingOf", 3, 4).replace(/<[^>]+>/g, ""), f: window.I18N.t("friendsNow", 2), sk: JSON.stringify(window.SKAL._texts), how: window.MEDALS.CAT.map((x) => x[4]).filter((x) => /^(Drick|Ta) en öl|^En öl/.test(x)),
        locks: keys.map((k) => A.lockText(A.LOCKS[k])), open: keys.map((k) => A.unlocked(A.LOCKS[k], { r: 12, m: [] })), shut: keys.map((k) => A.unlocked(A.LOCKS[k], { r: 2, m: [] })), old: A.unlocked(A.LOCKS["hw:32"], { r: 1, m: ["m100"] }) };
    });
    ok("store: 'ute nu', never 'dricker nu'", /ute nu/.test(st.g) && /ute nu/.test(st.f) && !/dricker/.test(st.g + st.f), st);
    ok("store: Skåltimmen asks where you are, never for a drink or a glass; no other app's name", !/drick|glas|skumm|bereal/i.test(st.sk), st.sk.slice(0, 300));
    ok("store: no medal text tells you to drink", st.how.length === 0, st.how);
    const sr = await page.evaluate(REV);
    ok("store (review): the toast penalty asks for no sip, 'het' and 'medevac' (5 and 10 drinks in a night) are hidden, the pin label names no next beer", /Ingen behöver dricka/.test(sr.rule) && !/skvätt|klunk/.test(sr.rule) && sr.het && sr.med && !/öl/.test(sr.pin || ""), sr);
    const tk = await page.evaluate(() => window.NEWS._storeTx ? ["📺 Du har vin. Ölguden har startat en nedräkning till din nästa öl.", "🚨 Du har infiltrerat Pitchers. Smält in. Beställ en öl.", "🎖️ Status: törstig men stark.", "📺 Kvällen är lång. Drick vatten."].map((x) => window.NEWS._storeTx(x)) : null);
    ok("store (review): the ticker drops lines that ask for a drink, and keeps the care line", tk && tk.join() === "true,true,true,false", tk);
    ok("store: the 6 items behind a beer-count medal name a rank, open at it, and an old medal still opens them (A33)", st.locks.every((x) => /^Låses upp vid \S/.test(x) && !/Tian|Femtiolappen|Hundringen|eller\s*$/.test(x)) && st.open.every(Boolean) && !st.shut.some(Boolean) && st.old, st);
    await page.evaluate(() => window.AFTER.openWrapped ? window.AFTER.openWrapped("month", 1) : null);
    await page.evaluate(() => window.PN.showSettings("p")); await wait(page, 2000);
    const pr = await body(page);
    ok("store: Profil has no hangover report and no 'Wrapped'", !/bakis/i.test(pr) && !/wrapped/i.test(pr), pr.slice(0, 400)); await closeSheet(page);
    await page.evaluate(() => window.PRIVACY.showPrivacy()); await wait(page, 1200);
    ok("store: privacy sheet links the terms", /pintsnow\.com\/regler/.test(await body(page)));
    const dt = await page.evaluate(() => ({ a: window.DATING.allowed(), css: !!document.getElementById("oi-css"), core: !!(window.PN && window.PN.oiCore) }));
    ok("store: Öppen ikväll is not allowed and nothing of it is loaded", !dt.a && !dt.css && !dt.core, dt);
    const dt2 = await page.evaluate(() => { window.PN_BETA = "abc1234"; const r = window.DATING.allowed(); delete window.PN_BETA; return r; });
    ok("store: not even with beta code", dt2 === false);
    ok("store: no page errors", errs.length === 0, errs);
    await ctx.close();
    ({ ctx, page } = await open(browser, { store: true, drinks: 10 }));
    const s10 = await annat(page);
    ok("store: Annat as drink 10 = the care line with 'Ta dig hem', no takeover (B2b)", /följer dig hem/.test(s10.last) && s10.actions.some((x) => /Ta dig hem/i.test(x)) && s10.clink === 0 && (await page.evaluate(() => !document.querySelector(".fx-takeover"))), s10);
    await ctx.close();

    /* ---------- 2. Android shell ---------- */
    ({ ctx, page, errs } = await open(browser, { store: true, os: "android" }));
    const a = await page.evaluate(() => ({ sw: "serviceWorker" in navigator, sa: window.U.isStandalone(), base: window.OLNU_BASE(), cls: document.documentElement.className, banner: document.getElementById("install-banner").hidden, share: typeof navigator.share, google: !!document.querySelector(".acct-google") }));
    ok("shell: no service worker, counts as installed, links use the public address", !a.sw && a.sa && a.base === "https://pintsnow.com/" && /olnu-shell/.test(a.cls) && a.banner && a.share === "function", a);
    await page.evaluate(() => window.PN.showSettings("s")); await wait(page, 1200);
    const hub = await body(page);
    ok("shell: settings say nothing about push or the home screen", /Ljud och vibration/.test(hub) && !/Push|Hemskärm/.test(hub), hub);
    await closeSheet(page); await page.evaluate(() => window.PRIVACY.showPrivacy()); await wait(page, 1200);
    const pv = await body(page);
    ok("shell (review): the privacy sheet says what the native app does: error reports; no speed data, phone model, notice address or GitHub", /Felrapporter: felmeddelande/.test(pv) && /Reservkartan/.test(pv) && !/Snabbhetsdata|Telefonmodell och|notis-adress|GitHub|Google Fonts|Push-tjänst/.test(pv), (pv.match(/.{0,40}(Snabbhetsdata|Telefonmodell och|notis-adress|GitHub|Google Fonts|Push-tjänst).{0,60}/g) || []).concat(/Felrapporter: felmeddelande/.test(pv), /Reservkartan/.test(pv)));
    await closeSheet(page); await page.evaluate(() => window.JOIN.openApp()); await wait(page, 1200);
    const iv = await body(page);
    ok("shell (review): the invite sheet does not speak of the home screen", /Kompisen öppnar länken → går med/.test(iv) && !/hemskärm/i.test(iv), iv.slice(0, 400)); await closeSheet(page);
    await page.evaluate(() => window.PN.showSettings("s", "om")); await wait(page, 1500);
    const om = await body(page);
    ok("shell: Om appen has no 'Uppdatera nu', no Betaversion and no install guide", !/Uppdatera nu|Betaversion|hemskärm/i.test(om) && /Version/.test(om), om.slice(0, 400));
    await closeSheet(page);
    const sh = await page.evaluate(async () => {
      window.__cap.length = 0;
      const f = new File([new Uint8Array([1, 2, 3])], "PintsNow bild.jpg", { type: "image/jpeg" }), can = navigator.canShare({ files: [f] });
      await navigator.share({ files: [f], text: "Hej" });
      const file = window.__cap.slice(); window.__cap.length = 0;
      window.__cancel = true; let name = ""; try { await navigator.share({ url: "https://pintsnow.com/" }); } catch (e) { name = e.name; } window.__cancel = false; window.__cap.length = 0;
      const mk = () => { const x = document.createElement("a"); x.download = "kvall.png"; x.href = URL.createObjectURL(new Blob(["x"], { type: "image/png" })); return x; };
      const x1 = mk(); document.body.appendChild(x1); x1.click(); URL.revokeObjectURL(x1.href); x1.remove(); await new Promise((r) => setTimeout(r, 400));
      const in1 = window.__cap.map((c) => c[1]); window.__cap.length = 0; mk().click(); await new Promise((r) => setTimeout(r, 400));
      return { can, file, name, in1, in2: window.__cap.map((c) => c[1]) };
    });
    ok("shell: a shared picture goes through the cache folder to the share sheet", sh.can && sh.file.length === 2 && sh.file[0][2].path === "pn-share/PintsNow-bild.jpg" && sh.file[0][2].data === "AQID" && sh.file[1][2].files[0] === "file:///cache/pn-share/PintsNow-bild.jpg", sh.file);
    ok("shell: a cancelled share is an AbortError (the app then says nothing)", sh.name === "AbortError", sh.name);
    ok("shell: 'Spara' (a download link) opens the share sheet once, in the page or outside it", sh.in1.join() === "writeFile,share" && sh.in2.join() === "writeFile,share", sh);
    await page.evaluate(() => window.PRIVACY.showPrivacy()); await wait(page, 1000);
    const n0 = await page.evaluate(() => history.length);
    await page.evaluate(() => [...document.querySelectorAll("#sheet-body a")].find((x) => /regler/.test(x.href)).click()); await wait(page, 1200);
    const doc = await page.evaluate(() => { const d = document.querySelector(".pn-doc"); return d && { t: d.querySelector("b").innerText, inner: d.querySelector("iframe").contentDocument.body.innerText.slice(0, 200), here: location.pathname }; });
    ok("shell: Regler opens inside the app with a title", doc && doc.t === "Regler" && /Regler i PintsNow/.test(doc.inner) && doc.here === "/", doc);
    await page.evaluate(() => [...document.querySelector(".pn-doc iframe").contentDocument.querySelectorAll("a")].find((x) => /integritet/.test(x.href)).click()); await wait(page, 1000);
    ok("shell: a link in that page opens the next page in the same place", (await page.evaluate(() => document.querySelector(".pn-doc b").innerText)) === "Integritet");
    await page.evaluate(() => window.__capL.backButton({ canGoBack: true })); await wait(page, 800);
    const b1 = await page.evaluate(() => ({ doc: !!document.querySelector(".pn-doc"), sheet: !document.getElementById("sheet").hidden }));
    ok("shell: Android back closes only that page, the sheet stays", !b1.doc && b1.sheet, b1);
    await page.evaluate(() => window.PN_NATIVE.openPage("regler")); await wait(page, 600); await page.evaluate(() => document.querySelector(".pn-doc button").click()); await wait(page, 800);
    ok("shell: 'Klar' closes only that page, the sheet stays", await page.evaluate(() => !document.querySelector(".pn-doc") && !document.getElementById("sheet").hidden));
    await page.evaluate(() => window.__capL.backButton({ canGoBack: true })); await wait(page, 900);
    const b2 = await page.evaluate(() => ({ hidden: document.getElementById("sheet").hidden, title: document.getElementById("sheet").innerText.slice(0, 60), st: history.state, len: history.length, idx: window.navigation && navigation.currentEntry.index }));
    ok("shell: the next back closes the sheet", b2.hidden, b2);
    await page.evaluate(() => { window.__cap.length = 0; window.__capL.backButton({ canGoBack: false }); }); await wait(page, 100);
    ok("shell: back on the map puts the app in the background", (await page.evaluate(() => window.__cap.map((c) => c[1]).join())) === "minimizeApp");
    const rt = await page.evaluate(() => ["https://pintsnow.com/?join=ABC234", "https://pintsnow.com/", "https://evil.example/?join=ABC234", "https://pintsnow.com.evil.example/?join=A", "http://pintsnow.com/?join=ABC234", "https://pintsnow.com/regler.html?x=1", "https://pintsnow.com/?ev=abc#pn=secret"].map((u) => window.PN_NATIVE.route(u)));
    ok("shell: only a start-page link of pintsnow.com is routed, and never its #part", rt.join("|") === "?join=ABC234||||||?ev=abc", rt);
    ok("shell: native push is off (no fake switch)", await page.evaluate(() => window.PN_NATIVE.push === null && window.PUSH.supported() === false));
    ok("shell: no page errors", errs.length === 0, errs);
    const nav = page.waitForNavigation({ timeout: 8000 }).catch(() => null);
    await page.evaluate(() => { window.__capL.appUrlOpen({ url: "https://pintsnow.com/?join=ABC234" }); });
    await nav; await wait(page, 1500);
    ok("shell: a tapped invite link starts the app with it", await page.evaluate(() => /join=ABC234/.test(location.search) || /ABC234/.test(document.body.innerText) || /ABC234/.test(JSON.stringify(Object.assign({}, sessionStorage)))), await page.evaluate(() => location.href));
    await ctx.close();
    let seen = [];
    ({ ctx, page } = await (async () => { const x = await open(browser, { store: true, os: "android", launch: "https://pintsnow.com/?join=XYZ789" }); return x; })());
    seen = await page.evaluate(() => ({ n: performance.getEntriesByType("navigation")[0].name, got: sessionStorage.getItem("pn.link") }));
    ok("shell: a cold start from a link opens it once (no reload loop)", /\?join=XYZ789/.test(seen.n) && seen.got === "https://pintsnow.com/?join=XYZ789", seen);
    await ctx.close();

    /* ---------- 3. iPhone shell ---------- */
    ({ ctx, page, errs } = await open(browser, { store: true, os: "ios" }));
    const i = await page.evaluate(async () => {
      const get = (o) => new Promise((r) => navigator.geolocation.getCurrentPosition((p) => r({ lat: p.coords.latitude }), (e) => r({ code: e.code }), o));
      const out = { pos: await get({ enableHighAccuracy: true, timeout: 5000 }), perm: (await navigator.permissions.query({ name: "geolocation" })).state };
      window.__cap.length = 0; let n = 0; const id = navigator.geolocation.watchPosition(() => { n++; }); await new Promise((r) => setTimeout(r, 60)); navigator.geolocation.clearWatch(id); await new Promise((r) => setTimeout(r, 20));
      out.watch = { n, id: typeof id, calls: window.__cap.map((c) => c[1] + (c[2] && c[2].id ? ":" + c[2].id : "")) };
      window.__denied = true; out.denied = await get({}); out.perm2 = (await navigator.permissions.query({ name: "geolocation" })).state; window.__denied = false;
      window.__cap.length = 0; navigator.vibrate([20, 40, 30]); await new Promise((r) => setTimeout(r, 200)); out.hap = window.__cap.map((c) => c[2] && c[2].style);
      return out;
    });
    ok("iPhone: position, watch and permission come from the native plugin", i.pos.lat === 60.1511 && i.perm === "granted" && i.watch.n === 1 && i.watch.id === "number" && i.watch.calls.join() === "watchPosition,clearWatch:cb1", i);
    ok("iPhone: a refused permission is error code 1 (the app then offers to pick a place)", i.denied.code === 1 && i.perm2 === "denied", i);
    ok("iPhone: a vibration pattern becomes taps", i.hap.join() === "LIGHT,MEDIUM", i.hap);
    await clickJS(page, "#btn-groups"); await wait(page, 1200);
    ok("iPhone: no install guide text anywhere", !/hemskärm|Safari|Chrome/i.test(await page.evaluate(() => document.body.innerText)));
    ok("iPhone: no page errors", errs.length === 0, errs);
    await ctx.close();
  } catch (e) {
    fail++; console.log("FAIL exception", e && e.stack || e);
  } finally {
    await browser.close();
  }
  console.log(`\nstorefinal: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
