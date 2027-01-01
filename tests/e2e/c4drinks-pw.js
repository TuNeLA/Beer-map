// lane c4drinks: I-33 one PNI.kind everywhere, I-35 beer-style picker icons + >= 44 px, I-26 Sidospår buttons hold the icon,
// I-34 ÅNGRA never covers Annat (d-beer I-114: "Ångra" is the ÖL! button itself for 10 s; before: a chip exactly over Annat), I-44 Swish link per platform (Android intent / iPhone https / PC QR).
// Usage: node c4drinks-pw.js <port>
const { ctxFor, boot, wait } = require("./ds-helpers.js");
const pw = require("playwright");
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, x === undefined ? "" : JSON.stringify(x).slice(0, 600)); };

// Pixel difference of the icon drawings at 28 px: every pair must differ clearly.
async function minDiff(page, names, same = []) {
  return page.evaluate(async ([names, same]) => {
    const px = [];
    for (const n of names) {
      const x = window.PNI.kind(n, "").replace(/currentColor/g, "#000").replace(/width="24" height="24"/, 'width="28" height="28"').replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ');   // c4fix: an SVG file (data: URL) needs xmlns, inline HTML SVG does not
      const img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(x); await img.decode();
      const c = document.createElement("canvas"); c.width = 28; c.height = 28; const g = c.getContext("2d"); g.drawImage(img, 0, 0, 28, 28);
      const a = g.getImageData(0, 0, 28, 28).data, m = []; for (let i = 3; i < a.length; i += 4) m.push(a[i] > 60 ? 1 : 0); px.push(m);
    }
    let minD = 1, pair = "", sameD = {};
    for (let i = 0; i < px.length; i++) for (let j = i + 1; j < px.length; j++) {
      let u = 0, n = 0; for (let k = 0; k < px[i].length; k++) { if (px[i][k] || px[j][k]) u++; if (px[i][k] !== px[j][k]) n++; }
      const v = u ? n / u : 0, pn = names[i] + "/" + names[j];
      if (same.indexOf(pn) >= 0) { sameD[pn] = v; continue; }
      if (v < minD) { minD = v; pair = pn; }
    }
    return { minD, pair, sameD };
  }, [names, same]);
}
async function open(browser, o = {}) {
  const { ctx, page } = await ctxFor(browser, { width: 390, height: 844 }, o);
  await page.route(/rest\/v1\/rpc\/(post_beer_v2|post_beer)$/, (r) => J(r, { accepted: true, wait_seconds: 0, id: 77, beer_count: 4, is_new: false,
    expires_at: new Date(Date.now() + 6 * 3600e3).toISOString(), undo_until: new Date(Date.now() + 120e3).toISOString(), milestone: null, hidden: false, lat: 60.15, lng: 15.18, precise: true }));
  await boot(page);
  await page.evaluate(() => document.querySelectorAll(".toast, .dl-cap").forEach((t) => t.remove()));
  return { ctx, page };
}

(async () => {
  const browser = await pw.chromium.launch();
  const TYPES = ["lager", "pilsner", "ipa", "apa", "stout", "vete", "ale", "sour", "alkfri", "annan"];
  const SIDE = ["rom", "vin", "cider", "drink", "shot", "whisky", "grogg", "bubbel", "annat"];
  {
    const { ctx, page } = await open(browser);
    /* ---- I-35: ten own icons, all different from each other and from the Sidospår set ---- */
    // c4fix: "annan" (other beer style) and "annat" (other side drink) share the dashed "other" ring on purpose (same meaning, never in
    // the same picker): that one pair must still differ (dots vs plus), every other pair >= 0.3 as before.
    const all = await minDiff(page, TYPES.concat(SIDE), ["annan/annat"]);
    ok(all.minD >= 0.3 && all.sameD["annan/annat"] >= 0.15, "19 drink icons clearly different at 28 px (annan/annat: same 'other' ring, own mark)", all);
    // c4fix: was `a && b || c` (precedence) and missed icons drawn only with circles (annan): now each style has its own PNI drawing
    ok(await page.evaluate((T) => { const K = window.PNI.KIND; return T.every((k) => K[k] && /^k-/.test(K[k]) && window.PNI.has(K[k]) && /<(path|rect|circle)/.test(window.PNI.kind(k))) && new Set(T.map((k) => K[k])).size === T.length; }, TYPES), "every beer style has its own PNI icon");
    /* ---- I-35: the picker: icons, no emoji, buttons >= 44 px ---- */
    await page.evaluate(() => window.BARSPLUS.onBeerAccepted({ beer_count: 4 })); await wait(page, 2000);
    await page.evaluate(() => { const b = document.querySelector("[data-bmp-full]"); if (b) b.click(); }); await wait(page, 500);   // R-29: the slim line first; "Sök" = the full panel
    const p = await page.evaluate(() => {
      const bs = [...document.querySelectorAll(".bp-strip .bp-tc")];
      return { n: bs.length, h: bs.map((b) => Math.round(b.getBoundingClientRect().height)), w: bs.map((b) => Math.round(b.getBoundingClientRect().width)),
        ic: bs.map((b) => { const s = b.querySelector("svg"); return s ? Math.round(s.getBoundingClientRect().width) : 0; }),
        emoji: bs.some((b) => /\p{Extended_Pictographic}/u.test(b.textContent)), svgs: new Set(bs.map((b) => b.querySelector("svg") && b.querySelector("svg").innerHTML)).size,
        x: Math.round(document.querySelector(".bp-st-x").getBoundingClientRect().height) };
    });
    ok(p.n === 10 && p.svgs === 10 && !p.emoji, "picker: 10 buttons, 10 different PNI icons, no emoji", p);
    ok(p.h.every((h) => h >= 44) && p.w.every((w) => w >= 44) && p.x >= 44, "picker buttons and close >= 44 px", [p.h, p.w, p.x]);
    ok(p.ic.every((w) => w >= 24), "picker icons >= 24 px", p.ic);
    await page.screenshot({ path: (process.env.TEST_OUT || "/tmp/") + "c4drinks-picker.png" });
    await page.evaluate(() => { const x = document.querySelector(".bp-st-x"); if (x) x.click(); }); await wait(page, 400);
    /* ---- I-26: Sidospår buttons hold the icon with padding ---- */
    await page.evaluate(() => document.getElementById("btn-other").click()); await wait(page, 1500);
    await page.evaluate(() => { const m = document.querySelector(".dk-more"); if (m) m.click(); }); await wait(page, 200);   // lane drinks: six kinds stand behind "Fler"
    const k = await page.evaluate(() => [...document.querySelectorAll(".kind-btn[data-kind]")].map((b) => {
      const r = b.getBoundingClientRect(), i = b.querySelector(".kb-e svg").getBoundingClientRect(), n = b.querySelector(".kb-n").getBoundingClientRect();
      return { h: Math.round(r.height), top: Math.round(i.top - r.top), bot: Math.round(r.bottom - n.bottom), sz: Math.round(i.height), inside: i.top >= r.top && n.bottom <= r.bottom };
    }));
    ok(k.length === 9 && k.every((b) => b.h >= 64 && b.inside && b.top >= 8 && b.bot >= 6 && b.sz >= 28), "Sidospår: icon + label fit with padding, buttons tall", k[0]);
    await page.screenshot({ path: (process.env.TEST_OUT || "/tmp/") + "c4drinks-sidospar.png" });
    await ctx.close();
  }
  /* ---- I-34 → d-beer I-114 (owner 15 Nov: the undo "covers the Annat choice"): "Ångra" is the ÖL! button, Annat stays free ---- */
  {
    const { ctx, page } = await open(browser);
    await page.evaluate(() => document.getElementById("btn-beer").click()); await wait(page, 1800);
    const u = await page.evaluate(() => {
      const f = document.querySelector(".undo-fab"), o = document.getElementById("btn-other"), bb = document.getElementById("btn-beer"); if (!o) return { o: false };
      const b = o.getBoundingClientRect(), e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height * 0.6);
      return { fab: !!f, undo: bb.classList.contains("undo"), label: document.getElementById("beer-label").textContent.trim(), top: !!(e && (e === o || o.contains(e))) };
    });
    ok(u.undo && u.label === "Ångra" && !u.fab, "Ångra is the ÖL! button (no floating undo chip)", u);
    ok(u.top, "Annat is the element on top at its own place (not covered)", u);
    await page.screenshot({ path: (process.env.TEST_OUT || "/tmp/") + "c4drinks-undo.png" });
    await wait(page, 10500);
    // sweepC2 T-15 (13 Dec): "Ångra" stays for the whole server window (2 min), not 10 s
    ok(await page.evaluate(() => !!document.querySelector("#btn-beer.undo") && document.getElementById("beer-label").textContent.trim() === "Ångra"), "Ångra is still the ÖL! button after 10 s (T-15: 2 min window)");
    await ctx.close();
  }
  /* ---- I-44: Swish per user agent ---- */
  for (const [ua, want] of [["android", "intent"], ["ios", "https"], ["desktop", "qr"]]) {
    const { ctx, page } = await open(browser, { ua: ua === "ios" ? "ios" : undefined });
    const r = await page.evaluate((ua) => {
      if (ua === "desktop") Object.defineProperty(navigator, "userAgent", { configurable: true, get: () => "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/141.0 Safari/537.36" });
      const S = window.RUNDAN._swish, to = { swish: "0701234567", name: "Lisa" };
      const n = S.ctl(to, 170, "PintsNow - Kvällens nota", "btn", "Swisha");
      return { plat: S.platform(), tag: n.tagName, href: n.getAttribute("href"), sw: n.getAttribute("data-sw"), link: n.getAttribute("data-link"), https: S.https(to.swish, 72.5, "x"), https0: S.https(to.swish, 170, "x"),
        gang: window.GANG && window.GANG._swishUrl ? window.GANG._swishUrl(to.swish, 170, "x") : null, qr: !!n.querySelector(".rnd-qr") };
    }, ua);
    console.log(ua, JSON.stringify(r).slice(0, 400));
    const Q = "sw=46701234567&amt=170.0&msg=PintsNow%20-%20Kv%C3%A4llens%20nota";   // c4fix: was "K%C3%A4llens" (typo: the message is "Kvällens")
    ok(r.https0.indexOf("amt=170.0&") > 0 && r.https.indexOf("amt=72.50&") > 0 && r.https.indexOf("edit=") < 0, "amount always has a decimal point, no edit param", [r.https0, r.https]);
    ok(r.gang && (want === "intent" ? /^intent:\/\/app\.swish\.nu\//.test(r.gang) : /^https:\/\/app\.swish\.nu\/1\/p\/sw\/\?sw=46701234567&amt=170\.0&/.test(r.gang)), "group debts (gang.js) build the same link", r.gang);
    if (want === "intent") {
      ok(r.plat === "android" && r.tag === "A" && r.href === "intent://app.swish.nu/1/p/sw/?" + Q + "#Intent;scheme=https;package=se.bankgirot.swish;S.browser_fallback_url=" +
        encodeURIComponent("https://app.swish.nu/1/p/sw/?" + Q) + ";end", "Android: explicit intent with package + https fallback", r.href);
    } else if (want === "https") {
      ok(r.plat === "ios" && r.tag === "A" && r.href === "https://app.swish.nu/1/p/sw/?" + Q, "iPhone: https link", r.href);
    } else {
      ok(r.plat === "desktop" && r.tag === "DIV" && r.qr && r.link === "https://app.swish.nu/1/p/sw/?" + Q && !r.href, "PC: QR code of the https link, no link", r);
    }
    await ctx.close();
  }
  await browser.close();
  console.log("c4drinks: " + pass + " pass, " + fail + " fail");
  process.exit(fail ? 1 : 0);
})();
