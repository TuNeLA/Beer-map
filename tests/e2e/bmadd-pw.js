// bmadd-pw.js — owner I-160 "beer menu 10x", lane bmadd: add a missing beer (docs/js/beeradd.js PN.beeradd.open) and the iPhone
// barcode reader (docs/js/barcode.js: ZXing WASM in a worker, used when there is no BarcodeDetector) hooked into js/beerscan.js.
// Checks: the form (pre-fill from the text / the EAN, 44 px, terms line before the first add), validation (no server call),
// the add (beer_add args -> MYBEER.pick -> set_beer_lib with the new id, one toast), dup from the server and from the library,
// a catalogue answer (lane bmadd2: src 'off' = the 0552 catalogue beer is picked, not kept as my added beer; also after the queue),
// server errors, the offline queue (picked at once with a phone id, sent when the net is back, the id replaced), Esc / ✕,
// English, the reader decodes 3 EAN-13 pictures drawn here (bars from tests/e2e/bmadd-ean.js, checked against bwip-js),
// and the scanner with a picture: an unknown EAN opens the add form with that EAN, a known EAN opens the beer page.
// Old code: no PN.beeradd, no BARCODE -> FAIL. 428x926, mocked Supabase.
// Usage: node bmadd-pw.js <port> [chromium|webkit]   (webkit = iPhone 13 Pro Max UA; BMADD_SHOTS=<dir> saves 428x926 @2x pictures)
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const { chromium, webkit, devices } = require("playwright");
const { modules } = require("./bmadd-ean.js");
const ENG = /^(wk|webkit|W)$/.test(process.argv[3] || "") ? "webkit" : "chromium";
const SHOTS = process.env.BMADD_SHOTS || "";
const NEW_ID = "u0k3x9q2m7a", DUP_ID = "u0dup00dup1", CAT_ID = "7350000000013";
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + "[" + ENG + "] " + m, c || x === undefined ? "" : JSON.stringify(x).slice(0, 500)); };
const shot = async (page, name) => { if (SHOTS) { await wait(page, 400); await page.screenshot({ path: SHOTS + "/" + ENG + "-" + name + ".png" }); } };

// the server: beer_add answers from window-side state kept here; every call is recorded
async function open(browser, o = {}) {
  const d = devices["iPhone 13 Pro Max"];
  const { ctx, page } = await ctxFor(browser, { width: 428, height: 926 }, { noSW: true, lang: o.lang, ua: ENG === "webkit" ? d.userAgent : undefined });
  const calls = [];
  const srv = { mode: o.mode || "new" };
  await page.route(/rest\/v1\/rpc\/(beer_add|set_beer_lib|beer_report|user_beer_search|user_beers_for_me)$/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)$/)[1];
    let body = {}; try { body = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    calls.push({ fn, body });
    const J = (s, b) => r.fulfill({ status: s, contentType: "application/json", body: JSON.stringify(b) });
    if (fn === "beer_add") {
      if (srv.mode === "slow") return J(400, { code: "P0001", message: "slow_down" });
      if (srv.mode === "dup") return J(200, { id: DUP_ID, status: "dup", dup_id: DUP_ID, live: true, n: "Duvel", b: "Duvel Moortgat", s: "ale", c: "BE", e: null, src: "user" });
      // lane bmadd2: the server found the beer in the catalogue (0552): src 'off', s = a catalogue style id
      if (srv.mode === "cat") return J(200, { id: CAT_ID, status: "dup", dup_id: CAT_ID, live: true, n: "Katalogöl Special", b: "Katalogbryggeriet", s: "ljus-lager", af: 0, a: 5.2, c: "SE", e: CAT_ID, src: "off" });
      return J(200, { id: NEW_ID, status: "mine", dup_id: null, live: false, n: body.p_name, b: body.p_brewery, s: body.p_style, c: body.p_country, e: body.p_ean });
    }
    if (fn === "set_beer_lib") return J(200, { ok: true, beer: body.p_beer });
    return J(200, []);
  });
  // the scanner: no camera here (getUserMedia says no) -> "Välj en bild"; no BarcodeDetector (WebKit has none; Chromium on Linux
  // has none either: removed to be sure) -> js/barcode.js
  await ctx.addInitScript(() => {
    try { delete window.BarcodeDetector; } catch (e) {} window.BarcodeDetector = undefined;
    const md = navigator.mediaDevices;
    if (md) md.getUserMedia = () => { const e = new Error("no camera"); e.name = "NotAllowedError"; return Promise.reject(e); };
    window.__toasts = [];
  });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await boot(page);
  await page.waitForFunction(() => window.PN && PN.beeradd && window.MYBEER, null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => { const t = PN.toast; PN.toast = function (m, o) { window.__toasts.push(String(m)); return t.apply(this, arguments); }; });
  return { ctx, page, calls, srv, errs };
}
const form = (page) => page.evaluate(() => {
  const r = (e) => e.getBoundingClientRect(), x = document.getElementById("bad");
  if (!x) return null;
  return { title: (x.querySelector(".bad-title") || {}).textContent, name: x.querySelector('input[name="name"]').value, brew: x.querySelector('input[name="brewery"]').value,
    ean: (x.querySelector(".bad-ean") || {}).textContent || "", kinds: [...x.querySelectorAll("[data-bad-kind]")].map((b) => b.textContent),
    kindOn: [...x.querySelectorAll('[data-bad-kind][aria-checked="true"]')].map((b) => b.getAttribute("data-bad-kind")),
    cc: [...x.querySelectorAll("[data-bad-cc]")].map((b) => b.getAttribute("data-bad-cc")), more: !!x.querySelector('[data-bad="more"]'),
    terms: !!x.querySelector(".bad-terms"), err: x.querySelector(".bad-err").textContent, go: x.querySelector(".bad-go").textContent,
    small: [...x.querySelectorAll("button")].filter((b) => b.offsetParent).map((b) => ({ t: b.textContent.trim() || b.getAttribute("aria-label"), h: r(b).height, w: r(b).width })).filter((b) => b.h < 44 || b.w < 44),
    dialog: x.getAttribute("role"), z: +getComputedStyle(x).zIndex };
});
const fillAdd = async (page, o) => {
  if (o.name != null) await page.fill('#bad input[name="name"]', o.name);
  if (o.brew != null) await page.fill('#bad input[name="brewery"]', o.brew);
  if (o.kind) await page.click('[data-bad-kind="' + o.kind + '"]');
  if (o.cc) await page.click('[data-bad-cc="' + o.cc + '"]');
};
const go = (page) => page.click("#bad .bad-go");
const gone = (page) => page.waitForFunction(() => !document.getElementById("bad"), null, { timeout: 5000 }).then(() => true, () => false);
const mine = (page) => page.evaluate(() => { const c = window.MYBEER.current(); return c ? c.id : null; });
// an EAN-13 picture as a PNG (base64), drawn in the page: white, the 95 modules 3 px wide, quiet zones
const eanPng = (page, code) => page.evaluate((m) => {
  const c = document.createElement("canvas"); c.width = 420; c.height = 240; const g = c.getContext("2d");
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, 420, 240); g.fillStyle = "#000000";
  const x0 = (420 - 95 * 3) / 2; for (let i = 0; i < 95; i++) if (m[i] === "1") g.fillRect(x0 + i * 3, 40, 3, 160);
  return c.toDataURL("image/png").split(",")[1];
}, modules(code));

async function main(browser) {
  // ---------- 1. the module, the form, pre-fill ----------
  let { ctx, page, calls, srv, errs } = await open(browser);
  const m0 = await page.evaluate(() => ({ api: !!(window.PN && PN.beeradd && PN.beeradd.open), css: !!document.querySelector('link[rel="stylesheet"][href*="beeradd.css"]'), bc: !!window.BARCODE }));
  ok("PN.beeradd is there after the start; its CSS and the barcode reader are not loaded yet", m0.api && !m0.css && !m0.bc, m0);
  await page.evaluate(() => PN.beeradd.open({ q: "  Hieneken   Extra Cold " }));
  await page.waitForSelector("#bad .bad-go", { timeout: 5000 }).catch(() => {});
  let f = await form(page);
  ok("open({q}): the sheet 'Lägg till en öl' (dialog, above the search panel), name from the text, cleaned", f && f.title === "Lägg till en öl" && f.dialog === "dialog" && f.z > 1450 && f.name === "Hieneken Extra Cold", f);
  ok("10 kinds (Lager … Annan), none chosen; country: Sverige first + 2 + 'Annat land …'", f && f.kinds.length === 10 && f.kinds[0] === "Lager" && f.kindOn.length === 0 && f.cc[0] === "SE" && f.cc.length === 3 && f.more, f);
  ok("before the first add: the terms line; button 'Lägg till och välj'; every button at least 44 px", f && f.terms && f.go === "Lägg till och välj" && f.small.length === 0, f);
  await shot(page, "01-form-prefilled");
  // validation: no kind, empty name, junk, link -> a message and NO server call
  await go(page); f = await form(page);
  ok("validation: no kind -> 'Välj en sort.', no server call", f && f.err === "Välj en sort." && !calls.some((c) => c.fn === "beer_add"), f && f.err);
  await fillAdd(page, { name: "", kind: "pilsner" }); await go(page); f = await form(page);
  const inv = await page.evaluate(() => document.querySelector('#bad input[name="name"]').getAttribute("aria-invalid"));
  ok("validation: empty name -> the name message, the field marked", f && /Skriv ölens namn/.test(f.err) && inv === "true", { err: f && f.err, inv });
  await fillAdd(page, { name: "test" }); await go(page); f = await form(page);
  ok("validation: a junk name -> 'Det namnet går inte att använda.'", f && f.err === "Det namnet går inte att använda.", f && f.err);
  await fillAdd(page, { name: "Köp på www.x.se" }); await go(page); f = await form(page);
  ok("validation: a link -> the name message; still no beer_add call", f && /Skriv ölens namn/.test(f.err) && !calls.some((c) => c.fn === "beer_add"), f && f.err);
  await shot(page, "02-form-validation");
  await page.click('#bad [data-bad="more"]'); await wait(page, 150);
  f = await form(page);
  ok("'Annat land …' shows all 20 countries (flags drawn in CSS, no emoji)", f && f.cc.length === 20 && !f.more, f && f.cc);
  await page.keyboard.press("Escape"); const esc1 = await gone(page);
  ok("Esc closes the sheet", esc1);
  // pre-fill from an EAN (scan) and from a typed EAN
  await page.evaluate(() => PN.beeradd.open({ ean: "5411681014005" })); await wait(page, 200); f = await form(page);
  ok("open({ean}): the barcode line, the name empty (focus there)", f && /5411681014005/.test(f.ean) && f.name === "" && (await page.evaluate(() => document.activeElement && document.activeElement.name)) === "name", f);
  await page.click('#bad [data-bad="noean"]'); f = await form(page);
  ok("the barcode can be removed", f && f.ean === "", f);
  await page.click('#bad .bad-x'); await gone(page);
  await page.evaluate(() => PN.beeradd.open({ q: "4006381333931" })); await wait(page, 200); f = await form(page);
  ok("open({q: 13 digits}): the digits become the barcode, not the name", f && /4006381333931/.test(f.ean) && f.name === "", f);
  await page.click('#bad .bad-x'); await gone(page);

  // ---------- 2. the add: beer_add -> my beer now (the "Jag dricker den här" path) ----------
  await page.evaluate(() => PN.beeradd.open({ q: "Ludvika Hembrygd" })); await wait(page, 200);
  await fillAdd(page, { brew: "Ludvika Mikrobryggeri", kind: "lager", cc: "SE" });
  const n0 = await page.evaluate(() => window.__toasts.length);
  await go(page); const closed = await gone(page); await wait(page, 600);
  const add = calls.filter((c) => c.fn === "beer_add").pop(), lib = calls.filter((c) => c.fn === "set_beer_lib").pop();
  ok("beer_add gets the cleaned values", add && add.body.p_name === "Ludvika Hembrygd" && add.body.p_brewery === "Ludvika Mikrobryggeri" && add.body.p_style === "lager" && add.body.p_country === "SE" && add.body.p_ean === null, add);
  const a2 = await page.evaluate(() => ({ cur: window.MYBEER.current(), mine: PN.beeradd.mine()[0], toasts: window.__toasts.slice(-2), btn: document.getElementById("btn-beer").classList.contains("mb-on") }));
  ok("then the form closes and the new beer is my beer now (MYBEER), also in my list", closed && a2.cur && a2.cur.id === NEW_ID && a2.mine && a2.mine.id === NEW_ID && a2.mine.st === "mine", a2);
  ok("set_beer_lib is called with the new id (my pin / my night, the same path as a library pick)", lib && lib.body.p_beer === NEW_ID, lib);
  ok("exactly ONE toast for the tap", (await page.evaluate(() => window.__toasts.length)) - n0 === 1, a2.toasts);
  await page.evaluate(() => PN.beeradd.open({ q: "Annan öl" })); await wait(page, 150); f = await form(page);
  ok("after the first add: no terms line any more; my last country first in the row", f && !f.terms && f.cc[0] === "SE", f);
  await page.click('#bad .bad-x'); await gone(page);
  // onPick given (lane BM-ui panel): no toast, the caller gets the beer
  await page.evaluate(() => { window.__picked = null; PN.beeradd.open({ q: "Panel Pale", onPick: (b) => { window.__picked = b; } }); }); await wait(page, 150);
  await fillAdd(page, { kind: "apa" }); const n1 = await page.evaluate(() => window.__toasts.length);
  await go(page); await gone(page); await wait(page, 300);
  const pk = await page.evaluate(() => ({ p: window.__picked, n: window.__toasts.length }));
  ok("open({onPick}): the caller gets the beer, no toast of ours", pk.p && pk.p.id === NEW_ID && pk.n === n1, pk);

  // ---------- 3. dup: from the server, from the library ----------
  srv.mode = "dup";
  await page.evaluate(() => PN.beeradd.open({ q: "duvel" })); await wait(page, 150);
  await fillAdd(page, { kind: "ale" }); await go(page); await gone(page); await wait(page, 300);
  ok("server says dup: the existing beer is picked (its id and name)", (await page.evaluate(() => { const c = window.MYBEER.current(); return c && c.id + "|" + c.n; })) === DUP_ID + "|Duvel");
  srv.mode = "new";
  await page.evaluate(() => PN.beerlib().then((B) => B.load())); await page.waitForFunction(() => window.BEERLIB && window.BEERLIB.data && window.BEERLIB.data(), null, { timeout: 15000 }).catch(() => {});
  const nAdd = calls.filter((c) => c.fn === "beer_add").length;
  await page.evaluate(() => PN.beeradd.open({ q: "Kronenbourg 1664" })); await wait(page, 150);
  await fillAdd(page, { kind: "lager" }); await go(page); await gone(page); await wait(page, 300);
  ok("a beer that the library has: no beer_add, the library beer is picked", calls.filter((c) => c.fn === "beer_add").length === nAdd && (await mine(page)) === "5740700992636", await mine(page));
  // lane bmadd2: a catalogue answer (src 'off'): that beer is picked, its kind from the catalogue style, NOT in my added beers,
  // one toast "Den fanns redan". Old code: the catalogue beer went into my added beers as a user beer with the form's kind.
  srv.mode = "cat";
  const nT = await page.evaluate(() => window.__toasts.length);
  await page.evaluate(() => PN.beeradd.open({ q: "Katalogöl Special" })); await wait(page, 150);
  await fillAdd(page, { kind: "ipa" }); await go(page); await gone(page); await wait(page, 300);
  const ct = await page.evaluate(() => ({ cur: window.MYBEER.current(), mine: PN.beeradd.mine().map((b) => b.id), toasts: window.__toasts.slice(-2), n: window.__toasts.length }));
  ok("catalogue answer: the catalogue beer is my beer now (its id, name), kind from its style (ljus-lager -> lager)", ct.cur && ct.cur.id === CAT_ID && ct.cur.n === "Katalogöl Special" && ct.cur.t === "lager", ct);
  ok("catalogue answer: not kept as one of my added beers", ct.mine.indexOf(CAT_ID) < 0, ct.mine);
  ok("catalogue answer: ONE toast, 'Den fanns redan …'", ct.n - nT === 1 && /^Den fanns redan/.test(ct.toasts[ct.toasts.length - 1] || ""), ct.toasts);
  await shot(page, "05-catalogue-dup");
  // offline, then the server says catalogue: the phone id becomes the catalogue id, not a user beer
  await ctx.setOffline(true); await wait(page, 150);
  await page.evaluate(() => PN.beeradd.open({ q: "Katalogöl Special" })); await wait(page, 150);
  await fillAdd(page, { kind: "ipa" }); await go(page); await gone(page); await wait(page, 300);
  const cq = await page.evaluate(() => ({ cur: window.MYBEER.current(), q: PN.beeradd._state().q.length }));
  await ctx.setOffline(false); await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.waitForFunction(() => PN.beeradd._state().q.length === 0, null, { timeout: 8000 }).catch(() => {});
  const cq2 = await page.evaluate(() => ({ cur: window.MYBEER.current(), mine: PN.beeradd.mine().map((b) => b.id), q: PN.beeradd._state().q.length }));
  ok("offline add, then the server says catalogue: the phone id becomes the catalogue beer; no phone beer, no user beer left", cq.q === 1 && cq.cur && /^u_/.test(cq.cur.id)
    && cq2.q === 0 && cq2.cur && cq2.cur.id === CAT_ID && !cq2.mine.some((i) => /^u_/.test(i) || i === CAT_ID), { cq, cq2 });
  srv.mode = "new";
  const brews = await page.evaluate(async () => { PN.beeradd.open({ q: "x" }); await new Promise((r) => setTimeout(r, 300)); const n = document.querySelectorAll("#bad-brews option").length; PN.beeradd.close(); return n; });
  ok("the brewery field suggests the library's breweries", brews > 20, brews);
  await gone(page);

  // ---------- 4. server errors ----------
  srv.mode = "slow";
  await page.evaluate(() => PN.beeradd.open({ q: "Slow Stout" })); await wait(page, 150);
  await fillAdd(page, { kind: "stout" }); await go(page); await wait(page, 600); f = await form(page);
  ok("slow_down from the server: the form stays, a clear message", f && /många öl idag/.test(f.err), f && f.err);
  await page.click('#bad .bad-x'); await gone(page);
  srv.mode = "new";

  // ---------- 5. offline: kept on the phone, picked at once, sent later ----------
  await ctx.setOffline(true); await wait(page, 200);
  const nOff = calls.filter((c) => c.fn === "beer_add").length;
  await page.evaluate(() => PN.beeradd.open({ q: "Offline Lager" })); await wait(page, 150);
  await fillAdd(page, { kind: "lager", cc: "SE" }); await go(page); await gone(page);
  await page.waitForFunction(() => { const c = window.MYBEER.current(); return !!c && /^u_/.test(c.id || ""); }, null, { timeout: 5000 }).catch(() => {});
  const o1 = await page.evaluate(() => ({ q: PN.beeradd._state().q, cur: window.MYBEER.current(), t: window.__toasts.slice(-1)[0], on: navigator.onLine }));
  ok("offline: no server call, 1 beer in the queue, picked at once with a phone id u_…", calls.filter((c) => c.fn === "beer_add").length === nOff && o1.q.length === 1 && o1.cur && /^u_/.test(o1.cur.id) && o1.cur.n === "Offline Lager", o1);
  ok("offline: the toast says it is sent later", /Sparad i telefonen/.test(o1.t || ""), o1.t);
  await shot(page, "03-offline-picked");
  await ctx.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.waitForFunction(() => PN.beeradd._state().q.length === 0, null, { timeout: 8000 }).catch(() => {});
  const o2 = await page.evaluate(() => ({ q: PN.beeradd._state().q.length, cur: window.MYBEER.current(), ids: PN.beeradd.mine().map((b) => b.id) }));
  const sent = calls.filter((c) => c.fn === "beer_add").pop();
  ok("back online: the queue is sent (same values), the queue is empty", o2.q === 0 && sent && sent.body.p_name === "Offline Lager" && sent.body.p_country === "SE", { o2, sent });
  ok("the phone id is replaced by the server id (my beer now + my list)", o2.cur && o2.cur.id === NEW_ID && !o2.ids.some((i) => /^u_/.test(i)), o2);
  ok("no page errors", errs.length === 0, errs);
  await ctx.close();

  // ---------- 6. English ----------
  ({ ctx, page, calls, srv, errs } = await open(browser, { lang: "en" }));
  await page.evaluate(() => PN.beeradd.open({ q: "Mythos" })); await wait(page, 200); f = await form(page);
  ok("English: 'Add a beer', 'Add and choose', 'Other country …', kinds in English", f && f.title === "Add a beer" && f.go === "Add and choose" && f.kinds.indexOf("Wheat beer") >= 0, f);
  await ctx.close();

  // ---------- 7. the barcode reader: 3 EAN-13 pictures, no BarcodeDetector ----------
  ({ ctx, page, calls, srv, errs } = await open(browser));
  const codes = ["5411681014005", "7310070006615", "4006381333931"];
  const rd = await page.evaluate(async (mods) => {
    const n = document.querySelector('script[type="text/x-lazy"][src*="js/barcode.js"]');
    await PN.load(n ? n.getAttribute("src") : "./js/barcode.js", { test: () => !!window.BARCODE });
    const det = await BARCODE.detector(), out = [];
    for (const m of mods) {
      const c = document.createElement("canvas"); c.width = 420; c.height = 240; const g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, 420, 240); g.fillStyle = "#000";
      const x0 = (420 - 95 * 3) / 2; for (let i = 0; i < 95; i++) if (m[i] === "1") g.fillRect(x0 + i * 3, 40, 3, 160);
      out.push(det ? await det.detect(c) : null);
    }
    return { bd: typeof window.BarcodeDetector, det: !!det, out, url: BARCODE._state().url };
  }, codes.map(modules));
  ok("no BarcodeDetector in this browser: the ZXing reader starts (worker from its own URL)", rd.bd === "undefined" && rd.det && /js\/barcode-worker\.js/.test(rd.url), rd);
  codes.forEach((c, i) => ok("the reader decodes EAN-13 " + c, rd.out[i] && rd.out[i][0] && rd.out[i][0].rawValue === c && rd.out[i][0].format === "ean_13", rd.out[i]));
  // T4 forms: the same reader reads a QR code when it is asked to ("Skanna QR-kod" in Lägg till vän; an iPhone has no BarcodeDetector)
  const rows = /const ROWS = "([^"]+)"/.exec(require("fs").readFileSync(require("path").join(__dirname, "../unit/forms.test.mjs"), "utf8"))[1].split(" ").map((x) => parseInt(x, 36).toString(2).padStart(33, "0"));
  const qr = await page.evaluate(async (rows) => {
    const c = document.createElement("canvas"), g = c.getContext("2d"); c.width = c.height = 328; g.fillStyle = "#fff"; g.fillRect(0, 0, 328, 328); g.fillStyle = "#0b1030";
    rows.forEach((r, y) => [...r].forEach((v, x) => { if (v === "1") g.fillRect((x + 4) * 8, (y + 4) * 8, 8, 8); }));
    const d = await BARCODE.detector("qr"); return d ? d.detect(c) : null;
  }, rows);
  ok("T4: the reader decodes our friend QR code", qr && qr[0] && qr[0].rawValue === "https://tunela.github.io/Beer-map/docs/?friend=K7Q2MXA" && qr[0].format === "qr_code", qr);

  // ---------- 8. the scanner with a picture: unknown EAN -> the add form; known EAN -> the beer page ----------
  const scanFile = async (code) => {
    await page.evaluate(() => window.BARSEARCH.open()); await wait(page, 300);
    await page.click("#bs-tab-beer"); await page.waitForSelector("#bs-beer .bl-row", { timeout: 15000 }).catch(() => {});
    await page.click("#bs-cam"); await page.waitForSelector("#bsc .bsc-file", { state: "attached", timeout: 15000 }).catch(() => {});
    await page.waitForFunction(() => window.BEERSCAN && window.BEERSCAN._state().st === "nocam", null, { timeout: 15000 }).catch(() => {});
    const png = await eanPng(page, code);
    await page.setInputFiles("#bsc .bsc-file", { name: "beer.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  };
  await scanFile("4006381333931");
  await page.waitForSelector("#bad .bad-go", { timeout: 20000 }).catch(() => {});
  f = await form(page);
  const sc = await page.evaluate(() => ({ scan: !!document.getElementById("bsc"), st: window.BEERSCAN && window.BEERSCAN._state() }));
  ok("scanner + picture with an UNKNOWN EAN (read by the ZXing reader): the scanner closes, the add form opens with that EAN", f && /4006381333931/.test(f.ean) && !sc.scan && sc.st && sc.st.det, { f, sc });
  await shot(page, "04-scan-unknown-add");
  await page.click('#bad .bad-x'); await gone(page); await wait(page, 500);
  // the label text matches no beer: "Inte i listan? Lägg till ölen" opens the form with the read words as the name
  await page.click("#bs-cam"); await page.waitForFunction(() => window.BEERSCAN && window.BEERSCAN._state().st === "nocam", null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => window.BEERSCAN._text("Plonkety Zyxwq"));
  await page.waitForSelector('#bsc [data-bsc="add"]', { timeout: 5000 }).catch(() => {});
  const addB = await page.evaluate(() => { const b = document.querySelector('#bsc [data-bsc="add"]'); return b ? { t: b.textContent, h: b.getBoundingClientRect().height } : null; });
  ok("label text with no match: an 'Inte i listan? Lägg till ölen' button (44 px)", addB && addB.t === "Inte i listan? Lägg till ölen" && addB.h >= 44, addB);
  if (addB) await page.click('#bsc [data-bsc="add"]');
  await page.waitForSelector("#bad .bad-go", { timeout: 5000 }).catch(() => {});
  f = await form(page);
  ok("… it opens the add form with the read words as the name", f && /plonkety/i.test(f.name) && !(await page.evaluate(() => !!document.getElementById("bsc"))), f && f.name);
  await page.click('#bad .bad-x').catch(() => {}); await gone(page); await wait(page, 500);
  await page.evaluate(() => { if (window.BARSEARCH && window.BARSEARCH.close) window.BARSEARCH.close(); }); await wait(page, 300);
  await scanFile("5740700992636");   // Kronenbourg 1664 (in the library)
  await page.waitForFunction(() => { const s = document.getElementById("sheet"); return s && !s.hidden; }, null, { timeout: 20000 }).catch(() => {});
  const known = await page.evaluate(() => ({ t: (document.getElementById("sheet-title") || {}).textContent, add: !!document.getElementById("bad") }));
  ok("scanner + picture with a KNOWN EAN: the beer page (no add form)", known.t === "Kronenbourg 1664" && !known.add, known);
  ok("no page errors (reader part)", errs.length === 0, errs);
  await ctx.close();
}

(async () => {
  let browser = null;
  try { browser = ENG === "webkit" ? await webkit.launch() : await chromium.launch({ executablePath: require("./env.js").CHROME }); }
  catch (e) { console.log("FAIL [" + ENG + "] browser start: " + String(e.message || e).split("\n")[0]); process.exit(1); }
  try { await main(browser); } catch (e) { ok("no crash", false, String(e && e.stack || e)); }
  finally { await browser.close(); }
  console.log(`\nbmadd-pw [${ENG}]: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
