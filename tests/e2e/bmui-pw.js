// bmui-pw.js — lane bmui (owner I-160 "beer menu 10x", plan/beermenu ux-review BM-01..20), 428x926, mocked Supabase.
// Usage: node bmui-pw.js <port> [wk]   (SHOTS=<dir> also saves a picture of every new screen)
// P  the "Vilken öl?" panel after ÖL! (BM-01): search field + camera, "Senast du valde", "Eller bara sorten" (10 kinds),
//    no timer (BM-10), a pick of my beer = no toast and no medal call (BM-11), a kind = one line, Esc closes, typed text
//    finds a typo ("Menade du", BM-04) and an EAN, "Välj" picks, the row text opens the beer page in pick mode (BM-12),
//    "Valt här ikväll" = names only, A-Ö (BM-08), "Lägg till" calls PN.beeradd.open only when it is there (BM-02).
// H  the Öl tab home (BM-09): Mina öl, Bläddra (4 tiles), Smak, then the styles; no empty "+" slots; Länder / a country,
//    Bryggerier / a brewery (BM-07); the beer page shows brewery + country links and the photo's name (BM-18); 13 px notes (BM-19).
// S  search in the Öl tab: typo, EAN, and the server (beer_search 0552) when the phone has few hits.
// Old code: the panel, the tiles, the pages and the server search do not exist -> those checks FAIL.
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const pw = require("playwright");
const PORT = process.argv[2] || "8896", WK = process.argv[3] === "wk", SHOTS = process.env.SHOTS || "";
const BLANC = "5740700980176", HEIN = "7310401006697", KRON = "5740700992636";
const J = (r, body, status) => r.fulfill({ status: status || 200, contentType: "application/json", body: JSON.stringify(body) });
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, c || x === undefined ? "" : JSON.stringify(x).slice(0, 700)); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: SHOTS + "/" + name + ".png" }).catch(() => {}); };

async function open(browser, o = {}) {
  const { ctx, page } = await ctxFor(browser, { width: 428, height: 926 }, { noSW: WK, ua: WK ? "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" : undefined });   // WebKit: page.route misses requests that pass a service worker
  const errs = [], calls = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.route(/rest\/v1\/rpc\/(beerlib_\w+|set_beer_type|set_beer_lib|post_beer_v2|beer_search|award_medals)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1];
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    calls.push([fn, b]);
    if (fn === "beerlib_favs_mine") return J(r, o.favs || []);
    if (fn === "beerlib_beer_get") return J(r, { my_stars: null, fav_slot: null, n: 0, avg: null, reviews: [] });
    if (fn === "set_beer_type" || fn === "set_beer_lib") return J(r, { ok: true });
    if (fn === "beer_search") return J(r, o.search ? o.search(b) : []);
    if (fn === "post_beer_v2") return J(r, { accepted: true, beer_count: 7, drinks: 7, lat: b.p_lat, lng: b.p_lng, precise: true, expires_at: new Date(Date.now() + 6 * 3600e3).toISOString(),
      wait_seconds: 0, undo_until: new Date(Date.now() + 120000).toISOString() });
    return J(r, {});
  });
  if (o.seed) await ctx.addInitScript((s) => { for (const k in s) localStorage.setItem(k, JSON.stringify(s[k])); }, o.seed);
  await boot(page);
  await page.evaluate(() => { window.__toasts = []; const t = PN.toast; PN.toast = function (m, x) { window.__toasts.push(String(m)); return t.apply(this, arguments); };
    window.__awards = 0; if (window.MEDALS && MEDALS.award) { const a = MEDALS.award; MEDALS.award = function () { window.__awards++; return a.apply(this, arguments); }; } });
  return { ctx, page, errs, calls };
}
// R-29 (I-167): after ÖL! the panel starts as one slim line; "Sök" opens the full panel (r-bar-pw.js tests the line)
const openFull = async (page) => { await page.waitForFunction(() => { const s = document.querySelector(".bp-strip.bmp"); return s && !s.hidden && s.querySelector("[data-bmp-full]"); }, null, { timeout: 10000 }).catch(() => {}); await page.evaluate(() => { const b = document.querySelector(".bp-strip [data-bmp-full]"); if (b) b.click(); }); };
const panelUp = (page) => page.waitForFunction(() => { const s = document.querySelector(".bp-strip.bmp"); return s && !s.hidden && s.querySelector(".bmp-q"); }, null, { timeout: 10000 }).catch(() => {});
const panelClosed = (page) => page.waitForFunction(() => { const s = document.querySelector(".bp-strip"); return !s || s.hidden; }, null, { timeout: 6000 }).catch(() => {});
const tapBeer = async (page) => { await page.evaluate(() => document.getElementById("btn-beer").click()); await openFull(page); await panelUp(page); await wait(page, 400); };
// the panel again after the same beer (a 2nd ÖL! tap would be ÅNGRA): barsplus's own hook, as app-beer.js calls it
const again = async (page) => { await page.evaluate(() => window.BARSPLUS.onBeerAccepted({ beer_count: 7 }, {})); await openFull(page); await panelUp(page); await wait(page, 400); };
const type = (page, sel, v) => page.evaluate(([s, x]) => { const i = document.querySelector(s); i.value = x; i.dispatchEvent(new Event("input", { bubbles: true })); }, [sel, v]);
const recent = (ids) => ids.map((x, i) => ({ id: x[0], n: x[1], t: x[2], at: Date.now() - (i + 1) * 864e5, p: 1 }));

(async () => {
  const browser = await (WK ? pw.webkit : pw.chromium).launch(WK ? {} : { executablePath: require("./env.js").CHROME });
  let ctx, page, errs, calls;
  const ONLY = (process.env.ONLY || "").split(",").filter(Boolean);   // ONLY=H,S runs some parts (local work); CI runs all
  const part = async (name, fn) => { if (ONLY.length && !ONLY.some((p) => name.indexOf(p) === 0)) return; try { await fn(); } catch (e) { fail++; console.log("FAIL " + name + " exception", e && e.message); } if (ctx) await ctx.close().catch(() => {}); ctx = null; };

  await part("P panel", async () => {
    ({ ctx, page, errs, calls } = await open(browser, { seed: { "olnu.beer.recent": recent([[BLANC, "1664 Blanc Wheat Beer", "vete"], [HEIN, "Heineken", "lager"]]) } }));
    await tapBeer(page);
    const a = await page.evaluate(() => {
      const s = document.querySelector(".bp-strip:not([hidden])"); if (!s) return null;
      const r = s.getBoundingClientRect(), body = s.querySelector(".bmp-body"), cs = body ? getComputedStyle(body) : {};
      return { title: (s.querySelector(".bmp-t") || {}).textContent, q: !!s.querySelector(".bmp-q"), cam: !!s.querySelector("[data-bmp-cam]"), kinds: s.querySelectorAll(".bmp-kinds [data-bpt]").length,
        cards: [...s.querySelectorAll(".bmp-rail [data-bpf]")].map((b) => b.getAttribute("data-bpf")), lbl: (s.querySelector(".bp-st-lbl") || {}).textContent, bar: !!s.querySelector(".bp-st-bar"),
        role: s.getAttribute("role"), over: (() => { const u = document.getElementById("btn-beer").getBoundingClientRect(); return r.bottom > u.top + 2; })(), ox: cs.overflowX, small: [...s.querySelectorAll("button")].filter((b) => { const q = b.getBoundingClientRect(); return q.width && (q.height < 44 || q.width < 44); }).map((b) => b.className),
        add: !!s.querySelector("[data-bmp-add]"), strips: document.querySelectorAll(".bp-strip:not([hidden])").length };
    });
    ok("P1 BM-01 after ÖL!: ONE panel 'Vilken öl? valfritt' with a search field and a camera button", !!a && /^Vilken öl\?/.test(a.title) && a.q && a.cam && a.strips === 1 && a.role === "dialog", a);
    ok("P1 BM-06 'Senast du valde' = my last beers, newest first, 1 tap", !!a && a.cards[0] === BLANC && a.cards[1] === HEIN && /^Senast du valde/.test(a.lbl), a);
    ok("P1 'Eller bara sorten': the 10 kinds", !!a && a.kinds === 10, a);
    ok("P1 the panel ends above the dock: ÅNGRA / the ÖL! button stay in reach; its list scrolls only up/down (I-159)", !!a && !a.over && (a.ox === "hidden" || a.ox === "clip"), a);
    ok("P1 every button is a 44 px target", !!a && a.small.length === 0, a && a.small);
    // 18 Dec (coordinator): bmadd2 (PN.beeradd) is merged now, so the add button must show exactly when PN.beeradd exists
    const hasAdd = await page.evaluate(() => !!(window.PN && window.PN.beeradd && window.PN.beeradd.open));
    ok("P1 the add button shows only when PN.beeradd exists (no dead end button)", !!a && a.add === hasAdd, { add: a && a.add, hasAdd });
    await shot(page, "01-panel-after-beer");
    // BM-10: no timer
    ok("P2 BM-10 no time bar", !!a && !a.bar, a);
    await wait(page, 13500);
    ok("P2 BM-10 still open after 13 s (no auto close)", await page.evaluate(() => { const s = document.querySelector(".bp-strip"); return !!s && !s.hidden; }));
    // a pick of my recent beer
    await page.evaluate((id) => document.querySelector(".bp-strip [data-bpf='" + id + "']").click(), HEIN);
    await panelClosed(page); await wait(page, 1800);
    const b = await page.evaluate(() => ({ now: JSON.parse(localStorage.getItem("olnu.beer.now") || "null"), toasts: window.__toasts.slice(), awards: window.__awards, label: document.getElementById("beer-label").textContent,
      rec: JSON.parse(localStorage.getItem("olnu.beer.recent") || "[]").map((x) => x.id) }));
    const sbt = calls.filter((c) => c[0] === "set_beer_type");
    ok("P3 a card pick: my beer now + its kind to the server, the panel closes", b.now && b.now.id === HEIN && sbt.length === 1 && sbt[0][1].p_type === "lager", { b, sbt });
    ok("P3 BM-11 the ÖL! button is the confirmation: no toast, no medal call", b.toasts.length === 0 && b.awards === 0, b);
    ok("P3 the pick moves to the front of my history (no count)", b.rec[0] === HEIN && b.rec[1] === BLANC && b.rec.length === 2, b.rec);
    ok("P no page errors", errs.length === 0, errs);
  });

  await part("P kind + search", async () => {
    ({ ctx, page, errs, calls } = await open(browser));
    await tapBeer(page);
    const e0 = await page.evaluate(() => ({ rail: !!document.querySelector(".bp-strip .bmp-rail"), kinds: document.querySelectorAll(".bp-strip [data-bpt]").length }));
    ok("P4 a new user: no history row, the kinds", !e0.rail && e0.kinds === 10, e0);
    await type(page, ".bmp-q", "hieneken");
    await page.waitForFunction(() => !!document.querySelector(".bmp-res [data-bmp-pick]"), null, { timeout: 15000 }).catch(() => {});
    await wait(page, 600);
    const s = await page.evaluate(() => ({ head: (document.querySelector(".bmp-res .bp-st-lbl") || {}).textContent, first: (document.querySelector(".bmp-res .bmp-rt b") || {}).textContent, home: document.querySelector(".bmp-home").hidden,
      v: (document.querySelector(".bmp-res .bmp-v") || {}).textContent }));
    ok("P5 BM-04 a typo in the panel: 'Menade du …' with Heineken first and a 'Välj' button", /^Menade du/.test(s.head) && /^Heineken/.test(s.first) && s.home && s.v === "Välj", s);
    await shot(page, "02-panel-typo");
    await type(page, ".bmp-q", HEIN);
    await page.waitForFunction(() => /Streckkod/.test((document.querySelector(".bmp-res .bp-st-lbl") || {}).textContent || ""), null, { timeout: 8000 }).catch(() => {});
    const e = await page.evaluate(() => [...document.querySelectorAll(".bmp-res .bmp-rt b")].map((b) => b.textContent));
    ok("P6 an EAN in the field = that beer", e.length === 1 && /Heineken/.test(e[0]), e);
    await page.evaluate(() => document.querySelector(".bmp-res [data-bmp-pick]").click());
    await panelClosed(page); await wait(page, 800);
    const now = await page.evaluate(() => JSON.parse(localStorage.getItem("olnu.beer.now") || "null"));
    ok("P6 'Välj' picks at once", now && now.id === HEIN, now);
    // a kind chip: one line (not in a store build), no medal call
    await again(page);
    await page.evaluate(() => { window.__toasts = []; document.querySelector(".bp-strip [data-bpt='ipa']").click(); });
    await panelClosed(page); await wait(page, 2200);
    const k = await page.evaluate(() => ({ t: window.__toasts.slice(), a: window.__awards, now: localStorage.getItem("olnu.beer.now") }));
    ok("P7 BM-11 a kind: at most one line, no medal call; another kind = not my exact beer any more", k.t.length <= 1 && k.a === 0 && !k.now, k);
    // Esc closes
    await again(page);
    await page.keyboard.press("Escape"); await panelClosed(page);
    ok("P8 Esc closes the panel", await page.evaluate(() => { const s = document.querySelector(".bp-strip"); return !s || s.hidden; }));
    ok("P no page errors (search)", errs.length === 0, errs);
  });

  await part("P pick mode + tonight + add", async () => {
    ({ ctx, page, errs, calls } = await open(browser));
    // BM-08: 3+ people tonight at my bar (MYBEER.tonight: own pin exact + group mates' beers; stubbed here: the panel part)
    await page.evaluate(([a, b]) => { window.MYBEER.tonight = () => ({ bar: { id: 1, name: "Pitchers" }, ids: [b, a] }); }, [BLANC, KRON]);
    await page.evaluate(() => { window.__adds = []; PN.beeradd = { open: (o) => window.__adds.push(o) }; });
    await tapBeer(page);
    await page.waitForFunction(() => { const t = document.querySelector(".bmp-tonight"); return t && !t.hidden; }, null, { timeout: 10000 }).catch(() => {});
    const t = await page.evaluate(() => { const s = document.querySelector(".bmp-tonight"); return s && !s.hidden ? { lbl: s.querySelector(".bp-st-lbl").textContent, n: [...s.querySelectorAll(".bp-tn")].map((x) => x.textContent), txt: s.textContent } : null; });
    ok("P9 BM-08 'Valt här på Pitchers ikväll': names only, A-Ö, no numbers", !!t && /Valt här på Pitchers ikväll/.test(t.lbl) && t.n.length === 2 && t.n[0].localeCompare(t.n[1], "sv") < 0 && !/\d+ (st|gånger|personer)/.test(t.txt), t);
    await shot(page, "03-panel-tonight");
    await type(page, ".bmp-q", "Zzyzx Okänd Öl");
    await page.waitForFunction(() => !!document.querySelector(".bmp-res [data-bmp-add]"), null, { timeout: 10000 }).catch(() => {});
    const miss = await page.evaluate(() => ({ none: (document.querySelector(".bmp-none") || {}).textContent, add: (document.querySelector(".bmp-res [data-bmp-add]") || {}).textContent }));
    ok("P10 BM-02 a miss never ends there: 'Inte i listan? Lägg till på 2 tryck'", /Ingen öl/.test(miss.none || "") && /Lägg till/.test(miss.add || ""), miss);
    await shot(page, "04-panel-miss-add");
    await page.evaluate(() => document.querySelector(".bmp-res [data-bmp-add]").click());
    await panelClosed(page);
    await page.waitForFunction(() => window.__adds.length > 0, null, { timeout: 3000 }).catch(() => {});
    const ad = await page.evaluate(() => window.__adds.map((o) => ({ q: o.q, ean: o.ean, from: o.from, pick: typeof o.onPick })));
    ok("P10 the add form opens with the typed name (PN.beeradd.open, lane bmadd2)", ad.length === 1 && ad[0].q === "Zzyzx Okänd Öl" && ad[0].pick === "function", ad);
    // BM-12: a result row opens the beer page with "Jag dricker den här" as the one amber button
    await again(page);
    await type(page, ".bmp-q", "1664 blanc");
    await page.waitForFunction(() => !!document.querySelector(".bmp-res [data-bmp-open]"), null, { timeout: 10000 }).catch(() => {});
    await page.evaluate((id) => document.querySelector(".bmp-res [data-bmp-open='" + id + "']").click(), BLANC);
    await page.waitForFunction(() => { const s = document.getElementById("sheet"); return s && !s.hidden && document.querySelector("#sheet-body [data-bl-now]"); }, null, { timeout: 10000 }).catch(() => {});
    await wait(page, 500);
    const bp = await page.evaluate(() => { const p = [...document.querySelectorAll("#sheet-body .bl-acts .bl-btn.p")]; const im = document.querySelector("#sheet-body .bl-big img:not(.bl-pic-bg)");
      return { amber: p.map((x) => x.textContent.trim()), first: (document.querySelector("#sheet-body .bl-acts .bl-btn") || {}).textContent, alt: im && im.alt, brew: !!document.querySelector("#sheet-body [data-bl-brew]"), back: !document.getElementById("pn-back").hidden }; });
    ok("P11 BM-12 from the panel: 'Jag dricker den här' is the ONE amber button, first", bp.amber.length === 1 && /Jag dricker den här/.test(bp.amber[0]) && /Jag dricker den här/.test(bp.first), bp);
    ok("P11 BM-18 the big photo says the beer's name; the brewery is a link", /1664 Blanc/.test(bp.alt || "") && bp.brew, bp);
    await shot(page, "05-beer-page-pick-mode");
    await page.evaluate(() => document.querySelector("#sheet-body [data-bl-now]").click());
    await page.waitForFunction(() => document.getElementById("sheet").hidden, null, { timeout: 6000 }).catch(() => {});
    await wait(page, 800);
    const pk = await page.evaluate(() => ({ now: JSON.parse(localStorage.getItem("olnu.beer.now") || "null"), sheet: !document.getElementById("sheet").hidden, toasts: window.__toasts.length }));
    ok("P12 the pick from the beer page: my beer now, the sheet closes, no toast", pk.now && pk.now.id === BLANC && !pk.sheet && pk.toasts === 0, pk);
    ok("P no page errors (pick mode)", errs.length === 0, errs);
  });

  await part("H home", async () => {
    ({ ctx, page, errs, calls } = await open(browser, { seed: { "olnu.beer.recent": recent([[KRON, "Kronenbourg 1664", "lager"]]) } }));
    await page.evaluate(() => { PN.beeradd = { open: () => {} }; window.BARSEARCH.open("beer"); });
    await page.waitForFunction(() => !!document.querySelector("#bs-beer [data-bl-go]"), null, { timeout: 15000 }).catch(() => {});
    await wait(page, 600);
    const h = await page.evaluate(() => {
      const b = document.getElementById("bs-beer");
      return { order: [...b.querySelectorAll(".bl-h")].map((x) => x.firstChild.textContent.trim()).slice(0, 5), tiles: [...b.querySelectorAll("[data-bl-go]")].map((x) => x.getAttribute("data-bl-go")),
        mine: [...b.querySelectorAll(".bl-mine [data-bl-beer]")].map((x) => x.getAttribute("data-bl-beer")), empty: b.querySelectorAll(".bl-fav.empty,[data-bl-add]").length, add: !!b.querySelector("[data-bl-addbeer]"),
        flags: b.querySelectorAll("[data-bl-go='countries'] .bl-cf").length, note: parseFloat(getComputedStyle(b.querySelector(".bl-note")).fontSize), sw: b.scrollWidth, cw: b.clientWidth,
        tilesTop: Math.round(b.querySelector("[data-bl-go]").getBoundingClientRect().top) };
    });
    ok("H1 BM-09 top: Mina öl, Bläddra, Smak, then the styles", h.order.join("|") === "Mina öl|Bläddra|Smak|Stilar per familj|Öl", h.order);
    ok("H1 4 tiles: Här ikväll, Stilar, Länder, Bryggerier (flags drawn, no emoji)", h.tiles.join(",") === "here,styles,countries,breweries" && h.flags >= 3, h);
    ok("H1 Mina öl shows my last pick; no empty '+' slots; 'Saknas en öl?' is there", h.mine[0] === KRON && h.empty === 0 && h.add, h);
    ok("H1 the tiles are on the first screen", h.tilesTop < 700, h.tilesTop);
    ok("H1 BM-19 notes are 13 px or more", h.note >= 13, h.note);
    ok("H1 I-159 the list does not overflow sideways", h.sw <= h.cw, h);
    await shot(page, "06-menu-home");
    // Länder
    await page.evaluate(() => document.querySelector("#bs-beer [data-bl-go='countries']").click());
    await page.waitForFunction(() => /Länder/.test((document.getElementById("sheet-title") || {}).textContent || "") && document.querySelector("#sheet-body [data-bl-cc]"), null, { timeout: 10000 }).catch(() => {});
    const c = await page.evaluate(() => ({ first: (document.querySelector("#sheet-body [data-bl-cc]") || { getAttribute: () => null }).getAttribute("data-bl-cc"), n: document.querySelectorAll("#sheet-body [data-bl-cc]").length,
      back: !document.getElementById("pn-back").hidden }));
    ok("H2 BM-07 Länder: Sverige first, many countries, a back (‹) to the Öl tab", c.first === "SE" && c.n >= 20 && c.back, c);
    await shot(page, "07-countries");
    await page.evaluate(() => document.querySelector("#sheet-body [data-bl-cc='DE']").click());
    await page.waitForFunction(() => /Tyskland/.test((document.getElementById("sheet-title") || {}).textContent || "") && document.querySelector("#sheet-body .bl-row[data-bl-beer]"), null, { timeout: 10000 }).catch(() => {});
    const de = await page.evaluate(() => ({ head: (document.querySelector("#sheet-body .bl-cch b") || {}).textContent, n: +((document.querySelector("#sheet-body .bl-cch em") || {}).textContent || 0) }));
    ok("H2 a country page: 'Öl från Tyskland' with core + its chunk (c/de.json)", /Öl från Tyskland/.test(de.head || "") && de.n > 300, de);
    await shot(page, "08-country");
    await page.evaluate(() => PN.closeSheet()); await wait(page, 600);
    // Bryggerier
    await page.evaluate(() => window.BARSEARCH.open("beer"));
    await page.waitForFunction(() => !!document.querySelector("#bs-beer [data-bl-go='breweries']"), null, { timeout: 10000 }).catch(() => {});
    await page.evaluate(() => document.querySelector("#bs-beer [data-bl-go='breweries']").click());
    await page.waitForFunction(() => !!document.querySelector("#sheet-body .bl-brrow"), null, { timeout: 10000 }).catch(() => {});
    await type(page, "#sheet-body .bl-bq", "spendrups"); await wait(page, 500);
    await page.evaluate(() => { const r = document.querySelector("#sheet-body .bl-brrow"); if (r) r.click(); });
    await page.waitForFunction(() => /Spendrups/i.test((document.getElementById("sheet-title") || {}).textContent || "") && document.querySelector("#sheet-body .bl-row[data-bl-beer]"), null, { timeout: 10000 }).catch(() => {});
    const br = await page.evaluate(() => ({ t: document.getElementById("sheet-title").textContent, n: document.querySelectorAll("#sheet-body .bl-row[data-bl-beer]").length }));
    ok("H3 BM-07 Bryggerier: search, then a brewery page with its beers", /Spendrups/i.test(br.t) && br.n >= 2, br);
    await shot(page, "09-brewery");
    // a beer page: brewery + country links
    await page.evaluate(() => document.querySelector("#sheet-body .bl-row[data-bl-beer]").click());
    await page.waitForFunction(() => !!document.querySelector("#sheet-body .bl-bh"), null, { timeout: 10000 }).catch(() => {});
    await wait(page, 400);
    const bp = await page.evaluate(() => ({ brew: !!document.querySelector("#sheet-body .bl-bh [data-bl-brew]"), cc: (document.querySelector("#sheet-body .bl-bh [data-bl-cc]") || { getAttribute: () => null }).getAttribute("data-bl-cc"),
      amber: [...document.querySelectorAll("#sheet-body .bl-acts .bl-btn.p")].map((x) => x.textContent.trim()) }));
    ok("H4 the beer page: the brewery and the country are links; outside a pick 'Tipsa en vän' stays the amber button", bp.brew && bp.cc === "SE" && bp.amber.length === 1 && /Tipsa/.test(bp.amber[0]), bp);
    await shot(page, "10-beer-page");
    ok("H no page errors", errs.length === 0, errs);
  });

  await part("S search", async () => {
    ({ ctx, page, errs, calls } = await open(browser, { search: (b) => /zzq/.test(b.q || "") ? [{ id: "4000000000017", n: "Zzq Server Lager", b: "Serverbryggeriet", s: "ljus-lager", c: "DE", a: 5, e: "4000000000017", p: 0, src: "off" }] : [] }));
    await page.evaluate(() => window.BARSEARCH.open("beer"));
    await page.waitForFunction(() => !!document.querySelector("#bs-beer [data-bl-go]"), null, { timeout: 15000 }).catch(() => {});
    await type(page, "#bs-q", "staropramn");
    await page.waitForFunction(() => /Menade du/.test(document.getElementById("bs-beer").textContent), null, { timeout: 8000 }).catch(() => {});
    const s1 = await page.evaluate(() => (document.querySelector("#bs-beer .bl-list .bl-row b") || {}).textContent);
    ok("S1 BM-04 a typo in the Öl tab: 'Menade du …' with Staropramen first", /^Staropramen/.test(s1 || ""), s1);
    await shot(page, "11-menu-typo");
    await type(page, "#bs-q", "zzq server");
    await page.waitForFunction(() => /Zzq Server Lager/.test(document.getElementById("bs-beer").textContent), null, { timeout: 8000 }).catch(() => {});
    const s2 = await page.evaluate(() => ({ row: (document.querySelector("#bs-beer .bl-list .bl-row b") || {}).textContent }));
    const bs = calls.filter((c) => c[0] === "beer_search");
    ok("S2 few hits on the phone: the server search (beer_search 0552) adds its rows", /Zzq Server Lager/.test(s2.row || "") && bs.length >= 1 && bs[0][1].lim === 20, { s2, bs });
    ok("S2 one call per words (no call per letter)", bs.filter((c) => c[1].q === "zzq server").length === 1, bs);
    ok("S no page errors", errs.length === 0, errs);
  });

  await browser.close();
  console.log(`\nbmui${WK ? "-wk" : ""}: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
