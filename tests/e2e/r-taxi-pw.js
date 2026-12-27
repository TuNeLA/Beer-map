// r-taxi-pw.js — I-170 (owner 26 Dec 2026: "When I order a cab I find the number, but what is my location?"): the "Du är här"
// card (docs/js/pickup-here.js + pickup-here.css) on top of the "Ta dig hem" sheet (rundan.js taxiSheet).
// Mocked: Supabase (d2-helpers), Mapbox reverse geocoding and the static picture (a drawn test map, not a real one).
// Usage: node r-taxi-pw.js <port> [chromium|webkit]     PN_SHOTS=<folder> = save a picture of each state
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const pw = require("playwright");
const BR = process.argv[3] === "webkit" ? "webkit" : "chromium", SHOTS = process.env.PN_SHOTS || "";
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 700)); };
const TOK = "pk.eyJ1IjoidGVzdCJ9.dGVzdHRlc3R0ZXN0dGVzdA";   // a fake public token; only the mocked routes see it
const J = (r, b, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(b) });
const PITCH = [60.14997, 15.18679], NEAR = [60.15015, 15.18695];   // Pitchers · 22 m from it
const V = { width: 390, height: 844 };
// a drawn street map (test picture): the road runs through the middle
const PIC = (w, h) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#1d2b4a"/><g fill="#2b3d63"><rect x="14" y="12" width="92" height="46"/><rect x="126" y="10" width="70" height="50"/><rect x="${w - 120}" y="66" width="86" height="0"/><rect x="20" y="96" width="70" height="44"/><rect x="112" y="98" width="100" height="40"/><rect x="${w - 110}" y="98" width="80" height="44"/></g><g stroke="#4d639a" stroke-width="14"><path d="M0 78H${w}"/><path d="M${w - 134} 0V${h}"/></g><text x="24" y="82" font-family="sans-serif" font-size="11" fill="#dfe7ff">Fredsgatan</text><text x="6" y="${h - 6}" font-family="sans-serif" font-size="10" fill="#fff">TEST MAP</text></svg>`;
const feat = (name, nr, street, ll, acc) => ({ type: "Feature", geometry: { type: "Point", coordinates: [ll[1], ll[0]] },
  properties: { feature_type: "address", name, coordinates: { longitude: ll[1], latitude: ll[0], accuracy: acc || "rooftop" }, context: { address: { address_number: nr, street_name: street, name }, place: { name: "Ludvika" }, country: { name: "Sverige" } } } });
const strt = (name, ll) => ({ type: "Feature", geometry: { type: "Point", coordinates: [ll[1], ll[0]] }, properties: { feature_type: "street", name, context: { place: { name: "Ludvika" } } } });

async function open(browser, o = {}) {
  const { ctx, page } = await ctxFor(browser, o.vp || V, { checkin: !!o.checkin, reduced: true, noSW: BR === "webkit" });   // WebKit: page.route misses requests that pass a service worker
  const errs = [], geo = [], pics = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await ctx.addInitScript(({ at, acc, state, mode }) => {   // the phone's position service: every ask is written down
    const G = window.__G = { at, acc, asks: 0, state, mode, t: 0 };
    const pos = () => ({ coords: { latitude: G.at[0], longitude: G.at[1], accuracy: G.acc }, timestamp: Date.now() });
    const g = navigator.geolocation;
    const get = (res, rej, op) => { if (!(op && op.timeout === 20000)) G.asks++;   // 20000 = the background fix of fastpos.js
      setTimeout(() => { if (G.mode === "denied") rej && rej({ code: 1 }); else if (G.mode === "none") rej && rej({ code: 3 }); else if (G.mode !== "hang") res(pos()); }, G.t); };
    Object.defineProperty(g, "getCurrentPosition", { configurable: true, writable: true, value: get });
    Object.defineProperty(g, "watchPosition", { configurable: true, writable: true, value: () => 1 });
    if (navigator.permissions) navigator.permissions.query = (d) => Promise.resolve({ state: d.name === "geolocation" ? G.state : "granted", addEventListener() {} });
    if (G.state === "prompt") { try { localStorage.removeItem("olnu.locOk"); } catch (e) {} }
    navigator.share = (d) => { window.__shared = d; return Promise.resolve(); };
  }, { at: o.at || NEAR, acc: o.acc === undefined ? 9 : o.acc, state: o.state || "granted", mode: o.mode || "" });
  if (!o.checkin) await page.route(/rest\/v1\/rpc\/live_checkins/, (r) => J(r, []));
  await page.route(/api\.mapbox\.com\/search\/geocode\/v6\/reverse/, async (r) => {
    const u = new URL(r.request().url()), at = [+u.searchParams.get("latitude"), +u.searchParams.get("longitude")];
    geo.push(at); if (o.slow) await new Promise((q) => setTimeout(q, o.slow));
    if (o.geoFail) return J(r, { message: "x" }, 500);
    return J(r, { type: "FeatureCollection", features: o.feats ? o.feats(at, geo.length) : [feat("Fredsgatan 12", "12", "Fredsgatan", at), strt("Fredsgatan", at)] }).catch(() => {});
  });
  await page.route(/api\.mapbox\.com\/styles\/v1\/.*\/static\//, (r) => { const u = r.request().url(), m = u.match(/static\/([-\d.]+),([-\d.]+),([\d.]+)\/(\d+)x(\d+)@2x/); pics.push({ lng: +m[1], lat: +m[2], z: +m[3], w: +m[4] });
    return r.fulfill({ status: 200, contentType: "image/svg+xml", body: PIC(+m[4], +m[5]) }).catch(() => {}); });
  await boot(page);
  await page.waitForFunction(() => window.PN && window.PN.pickup && window.RUNDAN && window.EXTRAS, null, { timeout: 15000 }).catch(() => console.log("PN.pickup missing"));
  await page.evaluate((t) => { if (t) localStorage.setItem("olnu.mbToken", t); else localStorage.removeItem("olnu.mbToken"); }, o.noTok ? "" : TOK);
  return { ctx, page, errs, geo, pics };
}
const taxi = async (page, ms) => { await page.evaluate(() => document.getElementById("btn-taxi").click()); await wait(page, ms || 1600); };
const card = (page) => page.evaluate(() => {
  const q = (s) => { const e = document.querySelector(".pu " + s); return e && e.getClientRects().length ? e.textContent.replace(/\s+/g, " ").trim() : ""; };
  const line = document.querySelector(".pu .pu-line"), top = document.querySelector(".pu .pu-top"), b = document.getElementById("sheet-body"); if (!top) return { none: true };
  const r = top.getBoundingClientRect(), rg = document.createRange(); rg.selectNodeContents(line); const tr = rg.getBoundingClientRect();
  const taps = [...document.querySelectorAll(".pu button")].filter((e) => e.getClientRects().length).map((e) => { const x = e.getBoundingClientRect(); return { t: e.textContent || e.className, w: Math.round(x.width), h: Math.round(x.height), l: x.left, r: x.right }; });
  return { lab: q(".pu-lab"), name: q(".pu-name"), line: q(".pu-line"), near: q(".pu-near"), warn: q(".pu-warn"), coord: q(".pu-coord"), help: q(".pu-help"), go: q(".pu-go"), map: !!document.querySelector(".pu .pu-map img") && document.querySelector(".pu .pu-map").getClientRects().length > 0,
    pin: !!(document.querySelector(".pu .pu-pin") && document.querySelector(".pu .pu-pin").getClientRects().length), ring: !!document.querySelector(".pu .pu-ring").getClientRects().length, back: q(".pu-back"), unsure: top.classList.contains("pu-unsure"),
    nb: ((line.querySelector(".pu-nr") || {}).textContent || "") === "Fredsgatan 12,", icons: document.querySelectorAll(".pu .pu-warn svg").length, fs: parseFloat(getComputedStyle(line).fontSize), cut: tr.left < r.left || tr.right > r.right + 1 || tr.bottom > r.bottom + 1 || line.scrollWidth > line.clientWidth + 1, first: b.firstElementChild.className, topH: Math.round(r.height), top: Math.round(r.top),
    body: Math.round(b.getBoundingClientRect().top), pos: getComputedStyle(top).position, small: taps.filter((x) => x.h < 44 || x.w < 44), out: taps.filter((x) => x.l < 0 || x.r > innerWidth), hs: b.scrollWidth - b.clientWidth, asks: window.__G.asks, cards: document.querySelectorAll(".pu").length,
    emoji: (document.querySelector(".pu").textContent.match(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu) || []).join("") };
});
const shot = async (page, n) => { if (SHOTS) { await page.screenshot({ path: SHOTS + "/" + n + ".png" }); console.log("shot " + n); } };
const okBox = (n, s) => ok(n + ": nothing cut, 44 px, no sideways scroll, no emoji, one card", !s.cut && s.fs >= 28 && !s.small.length && !s.out.length && s.hs <= 0 && !s.emoji && s.cards === 1, s);

// CI probe (throw-away): what does the real Mapbox say in Sweden? No token is printed.
const TOK2 = require("./env.js").MAPBOX_TOKEN;
async function probe(browser) {
  if (!TOK2) { console.log("PROBE no token"); return; }
  const fs = require("fs"); const dir = require("path").join(__dirname, "out", "ui1-shots"); fs.mkdirSync(dir, { recursive: true });
  const { ctx, page } = await ctxFor(browser, V, { checkin: false, reduced: true });
  await page.goto("http://127.0.0.1:" + process.argv[2] + "/privat-404-probe").catch(() => {});
  const pts = { ludvika_pitchers: PITCH, stureplan: [59.33565, 18.0735], avenyn: [57.7003, 11.9755], ludvika_villa: [60.1452, 15.1801], landet: [60.21, 15.05], malmo: [55.6059, 13.0007] };
  for (const [n, p] of Object.entries(pts)) {
    const r = await page.evaluate(async ([p, t]) => { const r = await fetch(`https://api.mapbox.com/search/geocode/v6/reverse?longitude=${p[1]}&latitude=${p[0]}&language=sv&types=address,street,locality,place&access_token=${t}`); const j = await r.json().catch(() => ({}));
      return { st: r.status, f: (j.features || []).map((f) => ({ t: f.properties.feature_type, n: f.properties.name, a: f.properties.coordinates && f.properties.coordinates.accuracy, c: f.geometry.coordinates, ca: f.properties.context && f.properties.context.address, pl: f.properties.context && f.properties.context.place && f.properties.context.place.name, lo: f.properties.context && f.properties.context.locality && f.properties.context.locality.name })) }; }, [p, TOK2]).catch((e) => String(e.message).split("\n")[0].replace(/pk\.\S+/g, "pk"));
    console.log("PROBE " + n + " " + JSON.stringify(r));
  }
  for (const [st, z] of [["streets-v12", 16], ["streets-v12", 16.6], ["navigation-night-v1", 15.2], ["dark-v11", 15.2], ["navigation-day-v1", 16], ["standard", 16]]) { const b = await page.evaluate(async ([p, t, st, z]) => { const r = await fetch(`https://api.mapbox.com/styles/v1/mapbox/${st}/static/${p[1]},${p[0]},${z}/358x160@2x?access_token=${t}`); if (!r.ok) return "http " + r.status; const u = new Uint8Array(await r.arrayBuffer()); let s = ""; u.forEach((x) => s += String.fromCharCode(x)); return "b64" + btoa(s); }, [PITCH, TOK2, st, z]).catch(() => "err");
    if (b.startsWith("b64")) { fs.writeFileSync(dir + "/probe-" + st + "-" + z + ".png", Buffer.from(b.slice(3), "base64")); console.log("PROBE static " + st + " ok"); } else console.log("PROBE static " + st + " " + b); }
  await ctx.close();
}

(async () => {
  const browser = await pw[BR].launch();
  if (BR === "chromium") await probe(browser).catch((e) => console.log("PROBE crash"));
  const sec = async (name, o, fn) => { let x; try { x = await open(browser, o); await fn(x); ok(name + ": no page errors", x.errs.length === 0, x.errs); } catch (e) { ok(name + " (crashed: " + String(e.message).split("\n")[0] + ")", false); } if (x) await x.ctx.close().catch(() => {}); };
  try {
    await sec("good GPS", {}, async ({ page, geo, pics }) => {
      ok("nothing is asked before the sheet opens", geo.length === 0 && pics.length === 0, geo);
      await taxi(page); let s = await card(page);
      ok("good GPS: 'Säg till taxin:' + 'Fredsgatan 12, Ludvika' + 'vid Pitchers', no warning, first on the sheet", s.lab === "Säg till taxin:" && s.line === "Fredsgatan 12, Ludvika" && s.near === "vid Pitchers" && s.nb && !s.warn && !s.unsure && /\bpu\b/.test(s.first), s);
      ok("good GPS: a map picture with the pin, no accuracy circle; one address call, one picture", s.map && s.pin && !s.ring && geo.length === 1 && pics.length === 1, { s, geo, pics });
      okBox("good GPS", s); await shot(page, "01-good-gps");
      const call = await page.evaluate(() => { const c = document.querySelector("#sheet-body .hs-call").getBoundingClientRect(); return { b: c.bottom, h: innerHeight, amber: [...document.querySelectorAll("#sheet-body .btn-amber")].filter((e) => e.getClientRects().length).length }; });
      ok("the amber call button is still on the first screen, and still the only amber one", call.b <= call.h && call.amber === 1, call);
      await page.evaluate(() => { document.querySelector("#sheet-body .hs-more").click(); document.getElementById("sheet-body").scrollTop = 420; }); await wait(page, 300);
      s = await card(page);
      const free = await page.evaluate(() => { const b = document.getElementById("sheet-body"), t = document.querySelector(".pu .pu-top").getBoundingClientRect(), r = document.querySelector("#sheet-body .hs-sub").getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { sc: b.scrollTop, under: r.top < t.bottom, hit: !!(e && e.closest(".hs-sub")), href: document.querySelector("#sheet-body .hs-sub").getAttribute("href") }; });
      ok("the address stays on top while the numbers scroll; a number is one tap (tel:)", s.pos === "sticky" && Math.abs(s.top - s.body) <= 17 && free.sc > 100 && !free.under && free.hit && /^tel:\+46/.test(free.href), { s, free }); await shot(page, "02-scrolled-numbers");
      // back from the call: the same words, no new question to Mapbox
      const n = geo.length;
      await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); window.__G.at = [60.1545, 15.196]; });
      await wait(page, 500); await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); document.dispatchEvent(new Event("visibilitychange")); }); await wait(page, 900);
      s = await card(page); ok("back from the call: the card is there with the same words, no new address call", s.line === "Fredsgatan 12, Ludvika" && s.cards === 1 && geo.length === n, { s, n: geo.length });
      const w = await page.evaluate(() => { let c = null; const k = window.PN.copyText; window.PN.copyText = (t) => { c = t; }; const b = [...document.querySelectorAll(".pu .pu-acts button")]; b.find((x) => /Kopiera/.test(x.textContent)).click(); b.find((x) => /Skicka/.test(x.textContent)).click(); window.PN.copyText = k; return { c, s: window.__shared && window.__shared.text }; });
      ok("Kopiera adressen / Skicka platsen give the same words (+ a map link when sent)", w.c === "Fredsgatan 12, Ludvika (vid Pitchers)" && /^Jag är här: Fredsgatan 12, Ludvika \(vid Pitchers\)\nhttps:\/\/www\.google\.com\/maps\/search\/\?api=1&query=60\.15015,15\.18695$/.test(w.s), w);
      await page.evaluate(() => { const a = document.querySelector("#sheet-body .hs-112"); a.addEventListener("click", (e) => e.preventDefault()); a.click(); }); await wait(page, 200);
      s = await card(page); ok("a tap on Ring 112: 'Säg till 112:' + the coordinates", s.lab === "Säg till 112:" && s.coord === "Koordinater: 60.15015, 15.18695" && s.line === "Fredsgatan 12, Ludvika", s); await shot(page, "03-112");
    });
    await sec("30 m", { acc: 60 }, async ({ page }) => { await taxi(page); const s = await card(page);
      ok("GPS 60 m: the address + 'Ungefär här. Kolla skylten på huset.', a circle on the map", s.line === "Fredsgatan 12, Ludvika" && s.warn === "Ungefär här. Kolla skylten på huset." && s.unsure && s.ring && s.pin, s); okBox("GPS 60 m", s); await shot(page, "04-gps-60m"); });
    await sec("bad GPS", { acc: 240 }, async ({ page }) => { await taxi(page); const s = await card(page);
      ok("GPS 240 m: only 'Nära Fredsgatan, Ludvika', no house number, no bar, no pin, 'Kolla gatuskylten'", s.line === "Nära Fredsgatan, Ludvika" && !/\d/.test(s.line) && !s.near && !s.pin && s.ring && s.warn === "Vi vet bara ungefär. Kolla gatuskylten." && !s.coord, s); okBox("GPS 240 m", s); await shot(page, "05-gps-240m"); });
    await sec("very bad GPS", { acc: 1500 }, async ({ page }) => { await taxi(page); const s = await card(page); ok("GPS 1500 m: only the town", s.line === "Ludvika" && s.unsure && !s.pin, s); });
    await sec("interpolated", { feats: (at) => [feat("Fredsgatan 12", "12", "Fredsgatan", at, "interpolated"), strt("Fredsgatan", at)] }, async ({ page }) => { await taxi(page); const s = await card(page);
      ok("good GPS but Mapbox only guesses the house: the warning shows, not an exact look", s.line === "Fredsgatan 12, Ludvika" && /^Ungefär här/.test(s.warn) && s.unsure, s); });
    await sec("GPS gets better", { acc: 180 }, async ({ page, geo }) => {
      await page.evaluate(() => { window.__G.t = 700; }); await taxi(page, 1100); const a = await card(page); await page.evaluate(() => { window.__G.acc = 8; }); await wait(page, 1500); const b = await card(page);
      ok("first a rough answer (no number), then the exact one takes over", a.line === "Nära Fredsgatan, Ludvika" && b.line === "Fredsgatan 12, Ludvika" && !b.warn && b.pin && geo.length <= 2, { a, b, n: geo.length }); });
    await sec("old place", {}, async ({ page }) => {
      await page.evaluate((p) => { window.__G.mode = "hang"; window.FASTPOS.last = { pos: { coords: { latitude: p[0], longitude: p[1], accuracy: 9 } }, at: Date.now() - 4 * 60e3 }; }, NEAR);
      await taxi(page); const s = await card(page); ok("4 minutes old place: shown at once, marked as old", s.line === "Fredsgatan 12, Ludvika" && /^Här var du nyss/.test(s.warn), s); });
    await sec("loading", { }, async ({ page }) => {
      await page.evaluate(() => { window.__G.mode = "hang"; window.FASTPOS.last = null; }); await taxi(page, 900); let s = await card(page);
      ok("no place yet: 'Letar upp var du är …', no address, the call button works", s.line === "Letar upp var du är …" && !s.warn && (await page.evaluate(() => /^tel:|maps/.test(document.querySelector(".hs-call").getAttribute("href")))), s); await shot(page, "06-loading"); });
    await sec("no answer", { }, async ({ page }) => {
      await page.evaluate(() => { window.__G.mode = "none"; window.FASTPOS.last = null; }); await taxi(page, 900); let s = await card(page);
      ok("the phone finds nothing: says so + what to do + Försök igen", s.line === "Vi hittar inte var du är" && /^Kolla gatuskylten/.test(s.help) && s.go === "Försök igen", s); await shot(page, "07-not-found");
      await page.evaluate(() => { window.__G.mode = ""; document.querySelector(".pu .pu-go").click(); }); await wait(page, 1200); s = await card(page); ok("Försök igen works", s.line === "Fredsgatan 12, Ludvika", s); });
    await sec("no permission", { state: "denied", mode: "denied" }, async ({ page, geo }) => { await taxi(page); const s = await card(page);
      ok("location is off: 'Slå på plats så visar vi adressen' + how, no address, no call", s.line === "Slå på plats så visar vi adressen" && /Behörigheter/.test(s.help) && s.go === "Försök igen" && geo.length === 0 && !s.map, s); await shot(page, "08-location-off"); });
    await sec("never asked", { state: "prompt" }, async ({ page }) => {
      await page.evaluate(() => { localStorage.removeItem("olnu.locOk"); window.FASTPOS.last = null; window.__G.asks = 0; }); await taxi(page); let s = await card(page);
      ok("never asked before: say why first, the phone is not asked yet", s.go === "Slå på plats" && s.help === "Ingen annan i appen ser den här." && s.asks === 0, s); await shot(page, "09-ask-first");
      await page.evaluate(() => document.querySelector(".pu .pu-go").click()); await wait(page, 1200); s = await card(page); ok("one tap: the address", s.line === "Fredsgatan 12, Ludvika" && s.asks >= 1, s); });
    await sec("offline", { }, async ({ page, ctx, geo }) => {
      await page.evaluate(() => window.PN.towns.ready()); await ctx.setOffline(true); await wait(page, 300); await taxi(page); let s = await card(page);
      ok("offline: the nearest bar + town + coordinates from our own data", s.line === "Vid Pitchers, Ludvika" && s.coord === "Koordinater: 60.15015, 15.18695" && /^Inget nät/.test(s.warn) && s.icons === 1 && !s.map && geo.length === 0, s); okBox("offline", s); await shot(page, "10-offline");
      await ctx.setOffline(false); await wait(page, 1500); s = await card(page); ok("the network is back: the address comes by itself", s.line === "Fredsgatan 12, Ludvika", s); });
    await sec("Mapbox down", { geoFail: true }, async ({ page }) => { await taxi(page); const s = await card(page); ok("the address service fails: own data, says so", s.line === "Vid Pitchers, Ludvika" && /^Gatan gick inte att hämta/.test(s.warn) && !!s.coord, s); });
    await sec("no token", { noTok: true }, async ({ page, geo, pics }) => { await taxi(page); const s = await card(page); ok("no map token: own data, no calls, no empty map box", s.line === "Vid Pitchers, Ludvika" && !s.map && geo.length === 0 && pics.length === 0, s); });
    await sec("at a bar", { checkin: true, at: [60.15010, 15.18700], acc: 30 }, async ({ page, geo }) => { await taxi(page); let s = await card(page);
      ok("checked in at Pitchers (fix 19 m away): the bar's name first + the address of the bar's own place, no warning", s.name === "Pitchers" && s.line === "Fredsgatan 12, Ludvika" && !s.near && !s.warn && geo.length === 1 && Math.abs(geo[0][0] - PITCH[0]) < 1e-5, { s, geo }); okBox("at a bar", s); await shot(page, "11-at-a-bar"); });
    await sec("left the bar", { checkin: true, at: [60.1545, 15.1960], acc: 10 }, async ({ page }) => { await taxi(page); const s = await card(page); ok("checked in, but 700 m away now: my real place, not the bar", !s.name && s.line === "Fredsgatan 12, Ludvika", s); });
    await sec("checked in, no GPS", { checkin: true, state: "denied", mode: "denied" }, async ({ page }) => { await taxi(page); const s = await card(page); ok("checked in and location off: the bar, 'Enligt din incheckning'", s.name === "Pitchers" && s.line === "Fredsgatan 12, Ludvika" && /^Enligt din incheckning/.test(s.warn), s); await shot(page, "12-checkin-no-gps"); });
    // long address, small phone, large text
    const LONG = (at) => [feat("Norra Järnvägsgatan 112B", "112B", "Norra Järnvägsgatan", at)];
    await sec("360 px", { vp: { width: 360, height: 640 }, feats: LONG }, async ({ page }) => { await taxi(page); const s = await card(page); ok("360x640, long address: whole", s.line === "Norra Järnvägsgatan 112B, Ludvika", s); okBox("360x640", s); const cb = await page.evaluate(() => document.querySelector("#sheet-body .hs-call").getBoundingClientRect().bottom); ok("360x640: the call button is on the first screen", cb <= 640, cb); await shot(page, "13-360-long");
      const r = await page.evaluate(() => { const b = document.getElementById("sheet-body"); b.scrollTop = 99999; const l = b.querySelector(".hs-sosrow").getBoundingClientRect(), e = document.elementFromPoint(l.left + 80, l.top + l.height / 2); return !!(e && e.closest(".hs-sosrow")); }); ok("360x640: the last row can be reached under the sticky card", r); });
    await sec("large text", { vp: { width: 360, height: 640 }, feats: LONG }, async ({ page }) => {
      await page.addStyleTag({ content: "html:root,html body{--fs-14:21px;--fs-16:24px;--fs-18:27px;--fs-22:33px;--fs-28:42px;--fs-34:51px}" }); await taxi(page); const s = await card(page);
      ok("360x640, text 150 %: whole, and the card lets go (the numbers stay reachable)", s.line === "Norra Järnvägsgatan 112B, Ludvika" && (s.topH <= 640 * 0.42 || s.pos === "static"), s); okBox("large text", s); await shot(page, "14-360-large-text"); });
    // the pin
    await sec("moved pin", { feats: (at) => { const w = at[1] > 15.1873; return [w ? feat("Storgatan 3", "3", "Storgatan", at) : feat("Fredsgatan 12", "12", "Fredsgatan", at)]; } }, async ({ page, geo }) => {
      await taxi(page); const box = () => page.evaluate(() => { const m = document.querySelector(".pu .pu-map"); m.scrollIntoView({ block: "center" }); const r = m.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
      let b = await box(); const n = geo.length, drag = async (dx) => { await page.mouse.move(b.x + b.w / 2, b.y + b.h / 2 - 14); await page.mouse.down(); for (let i = 1; i <= 6; i++) await page.mouse.move(b.x + b.w / 2 + dx * i / 6, b.y + b.h / 2 - 14); await page.mouse.up(); await wait(page, 900); };
      await drag(60); ok("the pin is locked until 'Flytta nålen'", geo.length === n && (await card(page)).line === "Fredsgatan 12, Ludvika", geo);
      await page.evaluate(() => document.querySelector(".pu .pu-move").click()); await wait(page, 200); await shot(page, "15-move-pin"); b = await box(); await drag(70); let s = await card(page);
      ok("drag the pin: the address follows (one new call), no GPS warning, the sheet did not move or close", s.line === "Storgatan 3, Ludvika" && !s.warn && geo.length === n + 1 && geo[n][1] > 15.1873 && s.back === "Till min plats", { s, geo });
      const m = (geo[n][1] - NEAR[1]) * 111320 * Math.cos(60.15 * Math.PI / 180); ok("70 px to the right = about 42 m east (zoom 16)", m > 36 && m < 48, m);
      const t = await page.evaluate(() => window.PN.pickup.text()); ok("copy and send use the moved place", /^Storgatan 3, Ludvika/.test(t), t);
      await page.evaluate(() => { document.querySelector(".pu .pu-move").click(); document.getElementById("sheet-body").scrollTop = 0; }); await wait(page, 300); await shot(page, "16-pin-moved");
      await page.evaluate(() => document.querySelector(".pu .pu-back").click()); await wait(page, 1000); s = await card(page); ok("'Till min plats' takes it back", s.line === "Fredsgatan 12, Ludvika" && !s.back, s);
      await page.evaluate(() => { document.querySelector(".pu .pu-move").click(); document.querySelector(".pu .pu-pin").focus(); }); for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowRight"); await wait(page, 1600); s = await card(page); ok("the arrow keys move the pin too", s.line === "Storgatan 3, Ludvika", s); });
    // SOS / Hem-läge doors (social.js + bold-hem.js: one line each, added by the coordinator)
    await sec("other doors", {}, async ({ page }) => {
      const has = await page.evaluate(async () => { const g = async (f) => /PN\.pickup/.test(await (await fetch("./js/" + f)).text()); return { sos: await g("social.js"), hem: await g("bold-hem.js") }; });
      if (has.sos) { await page.evaluate(() => { const h = document.createElement("div"); window.__h = h; document.getElementById("btn-settings"); window.PN.openSheet("SOS", (b) => window.SOCIAL.sosBlock(b)); }); await wait(page, 600); await page.evaluate(() => document.querySelector("#sheet-body .sos-btn").click()); await wait(page, 1500); const s = await card(page); ok("SOS question: the card 'Säg till 112:' + coordinates", s.lab === "Säg till 112:" && s.line === "Fredsgatan 12, Ludvika" && !!s.coord && s.cards === 1, s); await shot(page, "17-sos"); await page.evaluate(() => document.getElementById("sheet-close").click()); await wait(page, 500); } else console.log("SKIP SOS door: the line in social.js is not there yet");
      if (has.hem) { const on = await page.evaluate(() => { const o = window.BOLD.on; window.BOLD.on = (k) => k === "bold_hemlage" || o.call(window.BOLD, k); return window.BOLD_HEM.open({}); }); await wait(page, 1600); const s = await page.evaluate(() => { const o = document.querySelector(".bh-ov"), l = o && o.querySelector(".pu-line"); return { l: l && l.textContent.replace(/\s+/g, " "), fits: o && [...o.querySelectorAll(".bh-112")].every((e) => { const r = e.getBoundingClientRect(); return r.right <= innerWidth && r.height >= 40; }), hs: o && o.scrollWidth - o.clientWidth, b112: o && o.querySelector(".bh-112").getBoundingClientRect().bottom - innerHeight }; }); ok("Hem-läge: the card is on top, Ring 112 is still on the first screen", on && s.l === "Fredsgatan 12, Ludvika" && s.fits && s.b112 <= 0 && s.hs <= 0, s); await shot(page, "18-hemlage"); } else console.log("SKIP Hem-läge door: the line in bold-hem.js is not there yet");
    });
  } catch (e) { fail++; console.log("FAIL exception", e && e.stack || e); }
  await browser.close();
  console.log(`r-taxi: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
