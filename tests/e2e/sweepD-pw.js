// sweepD-pw.js — review13 lane D (13 Dec 2026): icons + one avatar. Each check FAILS on c78c333 and PASSES on lane/sweepD.
//   T-03  the SOS lifebuoy = SOS only: "Hämta mig" / "Kolla till" rows draw other icons; an SOS icon is red and >= 20 px
//   T-50  one emoji map: a leading 🚑 / 🚗 / 🚪 in chrome becomes check-on / car / door; the my-pin chip has PNI icons, no emoji
//   IC-08 checked in = pin-check (HUD chip, my-pin chip)
//   IC-12 a one-letter bar name: the crest shows the bar-type glyph (no lone "P" in a shield = parking); the type glyph shows once
//   T-55  bar card: crowd glass level follows the crowd word; the ✕ on the band is solid (WebKit); one Info text column
//   T-33  one person token (PN.pnav) on the bar sheet friend rows · T-51 drawn medal badges · T-56 small rank icon · IC-04 Ute
// Chromium (default) and WebKit (arg wk or WK=1, Playwright iPhone engine). Pictures: SHOTS=<dir>. Usage: node sweepD-pw.js <port> [wk]
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const pw = require("playwright");
const fs = require("fs");
const WK = !!process.env.WK || process.argv[3] === "wk", ENG = WK ? "webkit" : "chromium";
const SHOTS = process.env.SHOTS || "";
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + "[" + ENG + "] " + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 600)); };
const PARMA = "x-la-parma-ludvika", LL = [60.15124, 15.18797];
const shot = async (page, name, clip) => { if (SHOTS) await page.screenshot({ path: SHOTS + "/" + ENG + "-" + name + ".png", clip }).catch(() => {}); };

async function open(browser, o = {}) {
  const { ctx, page } = await ctxFor(browser, o.vp || { width: 390, height: 844 }, { reduced: true });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await boot(page);
  await page.waitForFunction(() => window.PNI && window.PNDS && PNDS._A && PNDS._A(), null, { timeout: 15000 }).catch(() => console.log("no PNDS"));
  await page.evaluate(() => { document.querySelectorAll(".toast, .dl-cap").forEach((t) => t.remove()); });
  return { ctx, page, errs };
}
// the app's own bar popup for La Parma with a changed name / kind (barcard-pw.js does the same)
async function barSheet(page, c) {
  await page.evaluate(() => { try { window.__map.closePopup(); } catch (e) {} });
  await wait(page, 250);
  await page.evaluate((ll) => window.__map.setView(ll, 17, { animate: false }), LL); await wait(page, 700);
  const r = await page.evaluate(([id, c]) => {
    let m = null; window.__map.eachLayer((l) => { const o = l.options && l.options.olnuC; if (o && o.bar && String(o.bar.id) === id) m = l; });
    if (!m) return "no marker";
    const o = m.options.olnuC, b = Object.assign({}, o.bar, c || {});
    L.popup({ offset: L.point(0, -10), className: "olnu-bar" }).setLatLng(m.getLatLng()).setContent(PNDS._A().barPopup(b, o.beers || [])).openOn(window.__map);
    return "popup";
  }, [PARMA, c || null]);
  await wait(page, 1400);
  await page.evaluate(() => document.querySelectorAll(".toast, .dl-cap").forEach((t) => t.remove()));
  return r;
}
const head = (page) => page.evaluate(() => {
  const pop = document.querySelector(".leaflet-popup:has(.pn-bc)"); if (!pop) return null;
  const cr = pop.querySelector(".pn-bc-crest"), chip = pop.querySelector(".pn-bc-chip"), x = pop.querySelector(".leaflet-popup-close-button");
  const xs = x && getComputedStyle(x), r = cr.getBoundingClientRect();
  return { letters: (cr.querySelector("b") || {}).textContent || "", crestGl: !!cr.querySelector("svg.pn-bc-cg"), chipGl: !!chip.querySelector("svg.pn-bc-gl"),
    chip: chip.textContent.trim(), xbg: xs && xs.backgroundColor, xop: xs && xs.opacity, crest: { x: r.left, y: r.top, w: r.width, h: r.height } };
});

(async () => {
  const browser = WK ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: require("./env.js").CHROME });
  if (WK) {   // the owner's phone: iPhone 13 Pro Max (WebKit), not the Android UA of ctxFor; the service worker is blocked
    // (WebKit: page.route does not see the worker's requests, so the RPC mocks were skipped; same as sweep13c-pw.js)
    const dev = pw.devices["iPhone 13 Pro Max"], orig = browser.newContext.bind(browser);
    browser.newContext = (o) => orig(Object.assign({}, o, { userAgent: dev.userAgent, viewport: dev.viewport, deviceScaleFactor: dev.deviceScaleFactor, isMobile: true, hasTouch: true, serviceWorkers: "block" }));
  }
  // ---------- 1. bar card (IC-12, T-55) ----------
  {
    const { ctx, page, errs } = await open(browser);
    let s = await barSheet(page, { name: "Pitchers", vt: "pub" }); let h = await head(page);
    ok("IC-12: 'Pitchers' (one letter) -> the crest shows the pub glyph, not a lone 'P'", s === "popup" && h && h.crestGl && h.letters === "", h || s);
    ok("IC-12: the type glyph shows once: no glyph in the 'Pub' chip when the crest has it", h && !h.chipGl && /Pub/.test(h.chip), h);
    ok("T-55: the ✕ on the band is solid (alpha 1, opacity 1)", h && !/rgba\(.*,\s*0?\.\d+\)$/.test(h.xbg) && h.xop === "1", h);
    if (h) await shot(page, "barcard-pitchers", { x: 0, y: Math.max(0, h.crest.y - 40), width: 390, height: 300 });
    // T-55: the Info rows: icon column AND text column are the same for every row ("Kö och erbjudanden" text was 8 px left)
    const cols = await page.evaluate(() => {
      const info = document.querySelector(".leaflet-popup .pn-bs-info"); if (!info) return null;
      return [...info.querySelectorAll(":scope > *")].filter((e) => e.offsetParent).map((e) => {
        const i = e.querySelector("svg.pi"), tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue.trim() ? 1 : 3) }), t = tw.nextNode();
        let tx = null; if (t) { const rg = document.createRange(); rg.selectNodeContents(t); tx = Math.round(rg.getBoundingClientRect().left); }
        return { c: e.className.slice(0, 24), icon: i ? Math.round(i.getBoundingClientRect().left) : null, text: tx };
      });
    });
    ok("T-55: Info rows share one icon column and one text column (±1 px), Kö och erbjudanden included",
      cols && cols.length >= 2 && cols.some((c) => /pp-sec-bp|pp-fold/.test(c.c)) && cols.every((c) => Math.abs(c.icon - cols[0].icon) <= 1 && Math.abs(c.text - cols[0].text) <= 1), cols);
    // T-33: a friend face in the bar sheet = the ONE person token (PN.pnav): chat colour + green "out" ring, 40 px, initial
    const fav = await page.evaluate(() => { const e = document.querySelector(".leaflet-popup .pn-bs-fav"); if (!e) return null;
      const cs = getComputedStyle(e), r = e.getBoundingClientRect();
      return { pnav: e.classList.contains("pnav"), col: [...e.classList].some((c) => /^pnav-c\d+$/.test(c)), ring: /rgb\(61, 220, 132\)/.test(cs.boxShadow), w: Math.round(r.width), bg: cs.backgroundColor, t: e.textContent.trim().slice(0, 2) }; });
    ok("T-33: bar sheet friend face = PN.pnav (chat colour, green out ring, 40 px)", fav && fav.pnav && fav.col && fav.ring && fav.w === 40, fav);
    s = await barSheet(page, { name: "La Parma Pub & Restaurang", vt: "pub" }); h = await head(page);
    ok("IC-12 (owner A34 q2 kept): two initials stay in the crest ('LP'), the chip keeps its glyph", h && h.letters === "LP" && !h.crestGl && h.chipGl, h);
    // T-55: the crowd glass level follows the word (no 'usual' known): Livligt 3 and 7 are in the same band, Packat above both
    const g = await page.evaluate(() => {
      const A = PNDS._A && PNDS._A(), U = window.PNUI;
      const fill = (n) => { const d = document.createElement("div"); d.innerHTML = U && U.meterHTML ? U.meterHTML(n, null, 64, null, true) : "";
        const r = d.querySelector(".pn-beer rect"); return r ? +r.getAttribute("y") : null; };
      return { l3: fill(3), l7: fill(7), p8: fill(8), lu: fill(1), api: !!(U && U.meterHTML) };
    });
    ok("T-55: glass fill follows the word: Lugnt < Livligt (3..7 close together) < Packat", g.api && g.lu > g.l3 && g.l3 > g.p8 && Math.abs(g.l3 - g.l7) < Math.abs(g.l7 - g.p8) * 3 && g.l7 > g.p8, g);
    ok("no page errors (bar card)", errs.length === 0, errs);
    await ctx.close();
  }
  // ---------- 3. the chrome iconizer (pnds.js) uses the ONE map: 🚑 = check-on, 🚗 = car, 🚪 = door; the SOS icon is red, >= 20 px ----------
  {
    const { ctx, page, errs } = await open(browser);
    await page.evaluate(() => {
      const hud = document.getElementById("hud-x") || document.body;
      const b = document.createElement("button"); b.className = "hx-chip sd-t1"; b.textContent = "\u{1F691} Oskar"; hud.appendChild(b);
      const b2 = document.createElement("button"); b2.className = "hx-chip sd-t2"; b2.textContent = "\u{1F697} Jag kör"; hud.appendChild(b2);
      const b3 = document.createElement("button"); b3.className = "hx-chip sd-t3"; b3.textContent = "\u{1F6AA} Logga ut"; hud.appendChild(b3);
      // the real chip (skjuts.js hudChipsHTML) needs a live request; its text starts the same: "🚘 Hämta mig · …"
      const b4 = document.createElement("button"); b4.className = "hx-chip sd-t4"; b4.textContent = "\u{1F698} Hämta mig · 1 kommer"; hud.appendChild(b4);
      if (window.PNDS && PNDS.iconize) PNDS.iconize(hud);
    });
    await wait(page, 600);
    const c = await page.evaluate(() => {
      const ico = (s) => { const e = document.querySelector(s + " svg.pi"); return e ? [...e.classList].find((x) => /^pi-/.test(x) && x !== "pi-lead") : null; };
      return { t1: ico(".sd-t1"), t2: ico(".sd-t2"), t3: ico(".sd-t3"), t4: ico(".sd-t4") };
    });
    ok("T-03/T-50: 🚑 'Kolla till' chip = check-on (not the SOS lifebuoy)", c.t1 === "pi-check-on", c);
    ok("IC-13: 🚗 'Jag kör' = car (not the taxi)", c.t2 === "pi-car", c);
    ok("T-03: the 'Hämta mig' HUD chip = pickup (not the SOS lifebuoy)", c.t4 === "pi-pickup", c);
    ok("IC-08: 🚪 = door only for leaving / log out", c.t3 === "pi-door", c);
    const sos = await page.evaluate(() => {
      const box = document.createElement("div"); box.innerHTML = '<button class="btn" style="font-size:12px">' + PNI.svg("sos", "pi-lead") + "SOS</button>";
      document.body.appendChild(box); const sv = box.querySelector("svg"), r = sv.getBoundingClientRect(), col = getComputedStyle(sv).color;
      const red = getComputedStyle(document.documentElement).getPropertyValue("--ds-red-t").trim(); box.remove();
      const hex = (h) => { const n = parseInt(h.replace("#", ""), 16); return "rgb(" + (n >> 16 & 255) + ", " + (n >> 8 & 255) + ", " + (n & 255) + ")"; };
      return { w: r.width, h: r.height, col, want: red ? hex(red) : null };
    });
    ok("T-03: an SOS icon is red (--ds-red-t) and >= 20 px even in a 12 px button", sos.col === sos.want && sos.w >= 19.5 && sos.h >= 19.5, sos);
    // the Ikväll menu (pnikv.js): status "Ute" = night-out (not the beer mug, IC-04); "Hämta mig" = pickup (T-03)
    await page.evaluate(() => { try { window.PNIKV && PNIKV.open(); } catch (e) {} }); await wait(page, 900);
    const ik = await page.evaluate(() => {
      const m = document.getElementById("pn-ikm"); if (!m) return null;
      const st = [...m.querySelectorAll(".pn-ikm-s")].find((b) => /^\s*Ute\s*$/.test(b.textContent));
      const pk = [...m.querySelectorAll(".pn-ikm-row")].find((r) => /Hämta mig/.test(r.textContent));
      const nm = (e) => { const sv = e && e.querySelector("svg.pi"); return sv ? [...sv.classList].find((x) => /^pi-/.test(x) && x !== "pi-lead") : null; };
      return { ute: nm(st), pick: pk ? nm(pk) : "no row" };
    });
    if (ik) await shot(page, "ikvall-menu", { x: 0, y: 0, width: 390, height: 600 });
    ok("IC-04: the Ikväll menu status 'Ute' = night-out (not the beer mug)", ik && ik.ute === "pi-night-out", ik);
    ok("T-03: the Ikväll menu 'Hämta mig' row = pickup (not the SOS lifebuoy)", ik && (ik.pick === "pi-pickup" || ik.pick === "no row"), ik);
    ok("no page errors (iconizer)", errs.length === 0, errs);
    await ctx.close();
  }
  // ---------- 4. Grupper + Vänner: one person token (T-33): the "vänner ute nu" card and every Vänner row have a face ----------
  {
    const { ctx, page, errs } = await open(browser);
    await page.evaluate(() => document.getElementById("btn-groups").click()); await wait(page, 2200);
    const g = await page.evaluate(() => { const f = [...document.querySelectorAll(".pn-out .pn-out-faces > span")];
      return f.map((s) => (s.querySelector("img") ? "img" : s.querySelector(".pnav") ? "pnav" : s.querySelector("svg") ? "cap" : "?")); });
    ok("T-33: Grupper 'vänner ute nu' faces = character image or PN.pnav (no bottle caps)", g.length > 0 && g.every((x) => x === "img" || x === "pnav"), g);
    await page.evaluate(() => { const b = document.querySelector('.inv-tabs button[data-t="f"]'); if (b) b.click(); });
    await page.waitForSelector("#sheet-body .nr-flist > .nr-frow .nr-fmain", { timeout: 15000 }).catch(() => {});
    await wait(page, 800);
    const v = await page.evaluate(() => { const rows = [...document.querySelectorAll("#sheet-body .nr-flist > .nr-frow")];
      return { n: rows.length, faces: rows.map((r) => { const a = r.querySelector(":scope > .av"); return a ? (a.classList.contains("pnav") ? "pnav" : "av") : "none"; }) }; });
    await shot(page, "vanner", { x: 0, y: 0, width: 390, height: 844 });
    ok("T-33: every Vänner row has a face = PN.pnav (was: plain disc, none without a key)", v.n > 0 && v.faces.every((x) => x === "pnav"), v);
    const ad = await page.evaluate(() => { const e = document.createElement("span"); e.className = "av av-ph"; e.setAttribute("data-avk", "g|g9|n|Ida"); e.textContent = "I"; document.body.appendChild(e);
      return new Promise((res) => setTimeout(() => { const P = window.PN && PN.pnav; res({ pnav: e.classList.contains("pnav"), col: !!P && e.classList.contains("pnav-c" + P.col("Ida")) }); e.remove(); }, 300)); });
    ok("T-33: avatar.js placeholders (chat, Medlemmar) adopt the same colour", ad.pnav && ad.col, ad);
    ok("no page errors (people)", errs.length === 0, errs);
    await ctx.close();
  }
  // ---------- 2. Min uniform: drawn medal badges (T-51 / O-12), lock drawn (T-50); small rank icon (T-56) ----------
  {
    const { ctx, page, errs } = await open(browser);
    await page.evaluate(() => window.MEDALS && MEDALS.showMine()); await wait(page, 1800);
    const m = await page.evaluate(() => {
      const EMO = /\p{Extended_Pictographic}/u, lis = [...document.querySelectorAll("#sheet-body .medal-grid > .medal")];
      const lumOf = (c) => { const v = c.match(/\d+(\.\d+)?/g).slice(0, 3).map((x) => { x = +x / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      const cr = (a, b) => { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const out = { n: lis.length, on: 0, locked: 0, emoji: [], noSvg: [], lowContrast: [], lockNoIcon: [], lockText: [] };
      lis.forEach((li) => {
        const e = li.querySelector(".md-e"), bd = e && e.querySelector(".md-bd"), g = bd && bd.querySelector("svg.md-g, img[src*='img/medals/']"), name = (li.querySelector(".md-n") || {}).textContent;
        if (e && EMO.test(e.textContent)) out.emoji.push(name);
        if (!g) { out.noSvg.push(name); return; }
        if (li.classList.contains("on")) { out.on++; if (g.tagName === "IMG") { if (!g.naturalWidth && g.complete) out.noSvg.push(name); return; } const c = cr(getComputedStyle(g).color, getComputedStyle(bd).backgroundColor); if (c < 3) out.lowContrast.push([name, c.toFixed(2)]); }
        else { out.locked++; if (!bd.querySelector(".md-lk svg.pi-lock")) out.lockNoIcon.push(name); }
        const d = li.querySelector(".md-d"); if (d && /^\s*\p{Extended_Pictographic}/u.test(d.textContent)) out.lockText.push(name);
      });
      const R = window.RANKICO, s20 = R ? R.svg(14, 20) : "", s48 = R ? R.svg(14, 48) : "";
      out.rank = { small: /rk-s/.test(s20) && !/<text/.test(s20) && /d="M23\.7 9\.2/.test(s20) && !/rk-s/.test(s48), w20: (s20.match(/width="(\d+)"/) || [])[1], h20: (s20.match(/height="(\d+)"/) || [])[1] };
      return out;
    });
    ok("T-51: Min uniform lists medals (earned + locked)", m.n > 4 && m.on > 0 && m.locked > 0, m);
    ok("T-51: every medal is a drawn badge (medal art or a PNI glyph in a disc), no OS emoji", m.emoji.length === 0 && m.noSvg.length === 0, { emoji: m.emoji.slice(0, 5), noSvg: m.noSvg.slice(0, 5) });
    ok("T-51: earned badge glyph vs its disc colour >= 3:1", m.lowContrast.length === 0, m.lowContrast);
    ok("T-50: locked medal = a drawn lock on the badge, no '🔒' text", m.lockNoIcon.length === 0 && m.lockText.length === 0, { lockNoIcon: m.lockNoIcon.slice(0, 5), lockText: m.lockText.slice(0, 5) });
    ok("T-56: rank icon under 28 px = crest + count badge (a drawn 3 + mark, no <text>); 48 px keeps the full insignia; height = the size asked", m.rank.small && m.rank.h20 === "20", m.rank);
    const grid = await page.$("#sheet-body .medal-grid");
    if (grid && SHOTS) await grid.screenshot({ path: SHOTS + "/" + ENG + "-medals.png" }).catch(() => {});
    ok("no page errors (uniform)", errs.length === 0, errs);
    await ctx.close();
  }
  await browser.close();
  console.log(`\nsweepD ${ENG}: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
