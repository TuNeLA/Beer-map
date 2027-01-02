// bars-pw.js — lane bars (1 Jan 2027, R10 items 1, 2, 16, 17 + gallery bar-04 … bar-20, event-01 … event-12): the card of a bar knows where I am
// (js/barhere.js), the search understands a need, a town and a typing error (js/barsense.js), the event page has "Lägg i kalendern" (js/evmore.js).
// Old code: "Checka in" 57 km away and at a closed bar, "pizza" = Fagersta, "picthers" = nothing, no calendar button -> red there.
// 390 + 360 px, mocked Supabase (port B), test clock Thursday 20:00. Usage: node bars-pw.js <port> [card,search,event] [wk]
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const pw = require("playwright"), fs = require("fs");
const OUT = require("./env.js").OUT, SP = OUT + "ui1-shots/", ONLY = new RegExp((process.argv[3] || ".").replace(/,/g, "|")), WK = process.argv[4] === "wk", TAG = WK ? "wk-" : "";
fs.mkdirSync(SP, { recursive: true });
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 700)); };
const PARMA = "x-la-parma-ludvika", PITCH = "n3472634175", LL = [60.15124, 15.18797];
const OPEN = Array(7).fill("660-1500"), SHUT = Array(7).fill("");
const AT = { near: [60.15114, 15.18797], m140: [60.14998, 15.18797], m160: [60.1498, 15.18797], out: [60.1452, 15.1795], far: [60.6065, 15.6355] };

async function open(browser, vp, o = {}) {
  const { ctx, page } = await ctxFor(browser, vp, {}); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  // the two answers of this test are given in the page: in WebKit the service worker takes the requests before page.route sees them
  await ctx.addInitScript((ev) => { const f = window.fetch, J = (b) => Promise.resolve(new Response(JSON.stringify(b), { status: 200, headers: { "Content-Type": "application/json" } })); window.__sent = [];
    window.fetch = function (u, o) { const url = String(u && u.url || u); if (ev && /\/rpc\/events_near/.test(url)) return J(ev); if (/\/rpc\/cancel_eta/.test(url)) { window.__eta = null; return J({ ok: true }); } 
      if (/\/rpc\/check_in\b/.test(url)) { window.__ci = JSON.parse((o && o.body) || "{}"); return J({ ok: true, id: 5 }); }   // and from now on the list of the server has me there
      if (/\/rpc\/live_checkins\b/.test(url) && window.__ci) return J([{ bar_id: window.__ci.p_bar_id, bar_name: window.__ci.p_bar_name, lat: window.__ci.p_lat, lng: window.__ci.p_lng, name: "Anton", is_mine: true, is_friend: false, created_at: new Date().toISOString() }]); if (/\/rpc\/group_etas/.test(url)) return J(window.__eta ? [window.__eta] : []);
      if (!/\/rpc\/set_eta/.test(url)) return f.apply(this, arguments);
      const b = JSON.parse((o && o.body) || "{}"), n = Date.now(); window.__sent.push(b); return J(window.__eta = { ok: true, id: 9, bar_id: b.p_bar_id, bar_name: b.p_bar_name, lat: b.p_lat, lng: b.p_lng, minutes: b.p_minutes, eta_at: new Date(n + b.p_minutes * 60e3).toISOString(), created_at: new Date(n).toISOString(), is_me: true }); }; }, o.events || null);
  await boot(page); await page.waitForFunction(() => window.PNDS && PNDS.barSheet && PNDS._A && PNDS._A() && window.BARSEARCH && window.EVSHEET && window.BARS && BARS.byId("x-la-parma-ludvika"), null, { timeout: 20000 }).catch(() => console.log("app not ready"));
  await calm(page); return { ctx, page, errs };
}
const calm = (page) => page.evaluate(() => { document.querySelectorAll(".toast, .dl-cap").forEach((t) => t.remove()); });
const me = (page, ll) => page.evaluate((ll) => { window.__ll = ll; if (!FASTPOS._f0) { FASTPOS._f0 = FASTPOS.fresh; FASTPOS.fresh = function () { return window.__ll ? { coords: { latitude: __ll[0], longitude: __ll[1], accuracy: 12 }, timestamp: Date.now() } : null; }; } }, ll);
const hours = (page, h) => page.evaluate((h) => { for (const k in h) OPPET.setFix(k, h[k], "crowd"); }, h);
async function card(page, id) {
  await page.evaluate(() => { try { __map.closePopup(); } catch (e) {} }); await wait(page, 300);
  await page.evaluate(([id]) => { const b = BARS.byId(id); __map.setView([b.lat, b.lng], 17, { animate: false }); }, [id]); await wait(page, 600);
  await page.evaluate((id) => PN.openBar(BARS.byId(id)), id); await wait(page, 1500); await calm(page);
}
// the buttons that one sees in the box under the name, from the top to the bottom
const box = (page) => page.evaluate(() => {
  const act = [...document.querySelectorAll(".leaflet-popup .pp-act")].filter((e) => e.getClientRects().length)[0]; if (!act) return null;
  const W = innerWidth, vis = [...act.querySelectorAll("button, a")].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden"), R = (e) => e.getBoundingClientRect();
  const b = vis.map((e) => { const r = R(e), cs = getComputedStyle(e), sp = e.querySelector("span") || e; return { t: e.innerText.replace(/\s+/g, " ").trim(), w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left), y: Math.round(r.top), bg: cs.backgroundColor + cs.backgroundImage, cut: e.scrollWidth > e.clientWidth + 1 || sp.scrollWidth > sp.clientWidth + 1, out: r.left < 0 || r.right > W + 0.5, href: e.getAttribute("href") || "" }; }).sort((p, q) => p.y - q.y || p.x - q.x);
  const amber = (x) => /rgb\((2[0-9]{2}), (1[0-9]{2}), ([0-9]{1,2})\)/.test(x.bg), name = (document.querySelector(".leaflet-popup .pp-title") || {}).textContent;
  return { near: act.getAttribute("data-near"), t: b.map((x) => x.t), b, amber: b.filter(amber).map((x) => x.t), name, text: act.innerText.replace(/\s+/g, " ") };
});
const fine = (c) => !!c && c.b.every((x) => x.h >= 44 && !x.cut && !x.out) && c.amber.length <= 1;
const shot = (page, n) => page.screenshot({ path: SP + "bars-" + TAG + n + ".png" }).catch(() => {});

async function cards(browser, vp) {
  const w = vp.width, { ctx, page, errs } = await open(browser, vp), both = (h) => hours(page, { [PARMA]: h, [PITCH]: OPEN });   // before each card: the list of the server replaces the test's hours
  await both(OPEN); await me(page, AT.near); await card(page, PARMA); let c = await box(page); await shot(page, w + "-card-in");
  ok(`${w} at the bar: the amber button is Checka in, and no directions`, c && c.near === "in" && c.amber.join() === "Checka in" && !c.t.some((t) => /Visa vägen|På väg/.test(t)), c); ok(`${w} at the bar: 44 px, nothing cut, one amber button`, fine(c), c);
  await page.evaluate(() => { const b = document.querySelector(".leaflet-popup .bhr-inv"); if (b) b.click(); }); await page.waitForSelector("#sheet-body .inv-sum", { timeout: 8000 }).catch(() => {}); await wait(page, 900); await shot(page, w + "-invite-fast");   // bars-i
  const inv = () => page.evaluate(() => { const B = document.getElementById("sheet-body"), V = (s) => [...B.querySelectorAll(s)].some((e) => e.getClientRects().length > 0), g = B.querySelector(".inv-send"); return { sum: (B.querySelector(".inv-sum") || { innerText: "" }).innerText.replace(/\s+/g, " "), title: V(".inv-title"), where: V(".inv-sel"), now: ((B.querySelector('.inv-wq [data-w="now"]') || {}).getAttribute || (() => "")).call(B.querySelector('.inv-wq [data-w="now"]'), "aria-checked"), low: g ? Math.round(innerHeight - g.getBoundingClientRect().bottom) : null }; });
  const i1 = await inv(); ok(`${w} "Bjud in hit" is filled in (Öl, this bar, Nu): only the friends and Skicka are left, and Skicka is on the screen`, /^Öl på La Parma Nu Ändra$/.test(i1.sum) && !i1.title && !i1.where && i1.now === "true" && i1.low >= 0, i1);
  await page.evaluate(() => { const b = document.querySelector("#sheet-body .inv-sum"); if (b) b.click(); }); const i2 = await inv(); ok(`${w} "Ändra" opens the fields`, !i2.sum && i2.title && i2.where, i2); await page.evaluate(() => PN.closeSheet ? PN.closeSheet() : document.getElementById("sheet-close").click()); await wait(page, 500);
  await both(OPEN); await me(page, AT.out); await card(page, PARMA); c = await box(page); await shot(page, w + "-card-out");
  ok(`${w} 800 m away: the amber button says when I come, beside it Visa vägen`, c && c.near === "out" && /^På väg · (5|10|15|20|30) min$/.test(c.amber[0] || "") && c.t.includes("Visa vägen") && c.t.includes("Checka in ändå"), c); ok(`${w} 800 m away: 44 px, nothing cut, one amber button`, fine(c), c);
  const way = c && c.b.find((x) => x.t === "Visa vägen"); ok(`${w} Visa vägen = a link to the map app, on foot`, way && /^https:\/\/(maps\.apple\.com|www\.google\.com\/maps)\//.test(way.href) && /walking|dirflg=w/.test(way.href), way);
  if (w === 390) {
    const low = (k) => page.evaluate((k) => { const b = document.querySelector('.leaflet-popup .bhr-low [data-bhr="' + k + '"]'); if (b) b.click(); return !!b; }, k), chips = () => page.evaluate(() => [...document.querySelectorAll(".leaflet-popup .eta-chip")].filter((e) => e.getClientRects().length).map((e) => Math.round(e.getBoundingClientRect().height)));
    await low("time"); await wait(page, 300); const open5 = await chips(); await low("time"); await wait(page, 300); const shut0 = await chips();
    ok(`"Annan tid" opens the five times (44 px) and closes them again`, open5.length === 5 && open5.every((h) => h >= 44) && shut0.length === 0, { open5, shut0 });
    const min = +(/(\d+) min/.exec((c && c.amber[0]) || "") || [])[1]; await page.evaluate(() => { const b = document.querySelector('.leaflet-popup [data-bhr="eta"]'); if (b) b.click(); }); await page.waitForFunction(() => window.__sent.length > 0, null, { timeout: 5000 }).catch(() => {}); await wait(page, 600); await calm(page); const t = await page.evaluate(() => document.querySelector(".leaflet-popup .pp-act").innerText), sent = await page.evaluate(() => window.__sent); await shot(page, w + "-card-told");
    ok(`one tap tells the group the same minutes as the button says`, sent.length === 1 && sent[0].p_minutes === min && sent[0].p_bar_id === PARMA, sent); ok(`the card answers: when I am there, and no second "På väg" button`, /framme om \d+ min/i.test(t) && !/På väg · \d+ min/.test(t), t);
    await page.evaluate(() => { const x = [...document.querySelectorAll(".leaflet-popup .eta-x")].filter((e) => e.getClientRects().length)[0]; if (x) x.click(); }); await wait(page, 700); await calm(page); c = await box(page); ok("Avbryt brings the button back", c && /^På väg · \d+ min$/.test(c.amber[0] || ""), c && c.t);
  }
  await both(OPEN); await me(page, AT.far); await card(page, PARMA); c = await box(page); await shot(page, w + "-card-far");
  ok(`${w} 57 km away: the amber button is Visa vägen, no Checka in`, c && c.near === "far" && c.amber.join() === "Visa vägen" && !c.t.some((t) => /^Checka in/.test(t)), c); ok(`${w} 57 km away: 44 px, nothing cut, one amber button`, fine(c), c);
  await me(page, AT.near); await both(SHUT); await card(page, PARMA); c = await box(page); await shot(page, w + "-card-shut");
  ok(`${w} closed: the amber button names a bar that is open now and until when`, c && c.near === "shut" && /^Öppet till \d\d:\d\d · .+ Pitchers$/.test(c.amber[0] || ""), c); ok(`${w} closed: 44 px, nothing cut, one amber button`, fine(c), c);
  await page.evaluate(() => { const b = document.querySelector('.leaflet-popup [data-bhr="open"]'); if (b) b.click(); }); await wait(page, 1600); c = await box(page);
  ok(`${w} a tap on it opens the card of that bar`, c && /Pitchers/.test(c.name || ""), c && c.name);
  await both(OPEN); await me(page, null); await card(page, PARMA); c = await box(page);
  ok(`${w} no good position: the two old buttons, and Visa vägen`, c && c.near === "none" && c.t[0] === "Checka in" && /på väg/i.test(c.t[1] || "") && c.t[2] === "Visa vägen", c); ok(`${w} no good position: 44 px, nothing cut`, fine(c), c);
  if (w === 390) {   // I walk 20 m while the card is open and the map redraws: nothing moves under the finger
    await both(OPEN); await me(page, AT.m140); await card(page, PARMA); const a = await box(page); await me(page, AT.m160);
    const again = await page.evaluate((id) => { const d = document.createElement("div"); d.innerHTML = PNDS._A().barPopup(BARS.byId(id), []); const e = d.querySelector(".pp-act"); return e && e.getAttribute("data-near"); }, PARMA);
    ok("140 m, then 160 m with the card open: the buttons stay", a && a.near === "in" && again === "in", { a: a && a.near, again }); await card(page, PARMA); const b = await box(page); ok("the next card knows the new distance", b && b.near === "out", b && b.near);
    await both(OPEN); await me(page, AT.out); await card(page, PARMA);
    await page.evaluate(() => { const b = document.querySelector('.leaflet-popup .bhr-low [data-bhr="ci"]'); if (b) b.click(); }); await page.waitForFunction(() => document.querySelector(".leaflet-popup .pp-act .ci-out"), null, { timeout: 6000 }).catch(() => {}); await wait(page, 500); await calm(page); const i = await box(page);
    ok(`"Checka in ändå" checks me in: Checka ut + Bjud in hit, no "På väg"`, i && i.t.some((t) => /Checka ut/.test(t)) && i.t.includes("Bjud in hit") && !i.t.some((t) => /På väg|Visa vägen/.test(t)), i && i.t);
  }
  ok(`${w} cards: no page errors`, errs.length === 0, errs); await ctx.close();
}

// the lines under the buttons: nobody knows the hours = "Ring"; a red day = the hours can be others (the list of red days is in the coming release)
async function lines(browser, vp) {
  const w = vp.width, { ctx, page, errs } = await open(browser, vp);
  await page.evaluate(() => { OPPET._set({ bars: {}, age: {}, nm: [] }); OPPET.redDays = () => ({ "2026-11-12": { n: "testdagen" } }); }); await me(page, AT.near); await card(page, PITCH);
  await page.waitForFunction(() => document.querySelector(".leaflet-popup .bhr-call"), null, { timeout: 6000 }).catch(() => {});
  const l = await page.evaluate(() => { const e = document.querySelector(".leaflet-popup .bhr-lines"), a = e && e.querySelector(".bhr-call"), r = a && a.getBoundingClientRect(); return { t: e && e.innerText.replace(/\s+/g, " "), href: a && a.getAttribute("href"), h: r && Math.round(r.height), out: !!r && r.right > innerWidth }; }); await shot(page, w + "-card-lines");
  ok("hours unknown: 'Vi vet inte när de har öppet' + Ring (44 px, the bar's number)", l && /Vi vet inte när de har öppet\. Ring/.test(l.t || "") && /^tel:\+?\d{6,}/.test(l.href || "") && l.h >= 44 && !l.out, l);
  const side = await page.evaluate(() => [...document.querySelectorAll(".leaflet-popup .bhr-lines .bhr-l")].map((p) => { const a = p.querySelector("svg").getBoundingClientRect(), b = p.querySelector("span").getBoundingClientRect(); return a.right <= b.left + 1 && a.top < b.bottom && a.bottom > b.top; }));
  ok("the picture of a line stands beside its words, not over them", side.length === 2 && side.every(Boolean), side);
  ok("a red day says that the hours can be others", l && /I dag är det testdagen\. Öppettiderna kan vara annorlunda\./.test(l.t || ""), l);
  ok(`${w} lines: no page errors`, errs.length === 0, errs); await ctx.close();
}

async function search(browser, vp) {
  const w = vp.width, { ctx, page, errs } = await open(browser, vp); await me(page, AT.near);
  await page.evaluate((ll) => { try { PN.setLastLoc && PN.setLastLoc(ll[0], ll[1]); } catch (e) {} BARSEARCH.open("bars"); }, AT.near); await wait(page, 500);
  const ask = async (q, n) => {
    await page.fill("#bs-q", q); await wait(page, 450); await page.waitForFunction(() => !/Letar/.test(document.getElementById("bs-list").innerText), null, { timeout: 8000 }).catch(() => {}); if (n) await shot(page, w + "-search-" + n);
    return page.evaluate(() => { const V = (e) => e.getClientRects().length > 0, l = document.getElementById("bs-list"); return { msg: [...document.querySelectorAll("#bs-panel .bs-msg")].filter(V).map((e) => e.innerText).join(" "), heads: [...l.querySelectorAll(".bs-h")].map((e) => e.innerText), says: [...l.querySelectorAll(".bs-load")].map((e) => e.innerText),
      rows: [...l.querySelectorAll(".bs-hit")].map((e) => ({ t: e.querySelector(".bs-t").innerText, s: (e.querySelector(".bs-s") || {}).innerText || "", h: Math.round(e.getBoundingClientRect().height), cut: e.querySelector(".bs-t").scrollWidth > e.querySelector(".bs-t").clientWidth + 1 })), wide: l.scrollWidth > l.clientWidth + 1 }; });
  };
  const chips = await page.evaluate(() => [...document.querySelectorAll("#bs-list .bs-chip")].map((e) => { const r = e.getBoundingClientRect(); return { t: e.innerText.trim(), h: Math.round(r.height), out: r.right > innerWidth, y: Math.round(r.top) }; })); await shot(page, w + "-search-empty");
  ok(`${w} nothing typed: words to tap (Öppet nu, Mat ...), 44 px, in at most 2 lines`, chips.length >= 3 && chips[0].t === "Öppet nu" && chips.every((c) => c.h >= 44 && !c.out) && new Set(chips.map((c) => c.y)).size <= 2, chips);
  const all = [], see = async (q, n) => { const r = await ask(q, n); all.push([q, r]); return r; }, m = (s) => { const x = /(\d+(?:,\d+)?) (km|m)\b/.exec(s.replace(/\s/g, " ")); return x ? +x[1].replace(",", ".") * (x[2] === "km" ? 1000 : 1) : NaN; };
  let r = await see("pizza", "pizza"); ok(`${w} "pizza" = the pizzerias near me, not the one 37 km away`, /^Pizza nära dig/.test(r.heads[0] || "") && r.rows.length >= 5 && r.rows.slice(0, 3).every((x) => m(x.s) < 3000), r);
  await page.press("#bs-q", "Enter"); await wait(page, 300); ok(`${w} Enter on "pizza" keeps the list`, await page.evaluate(() => !!document.getElementById("bs-panel") && document.querySelectorAll("#bs-list .bs-hit").length >= 5));
  r = await see("picthers", "typo"); ok(`${w} "picthers" → Menade du Pitchers? and the bar`, /^Menade du Pitchers\?/.test(r.heads[0] || "") && /^Pitcher/.test((r.rows[0] || {}).t || ""), r);
  r = await see("falun", "town"); ok(`${w} "falun" = the bars of Falun, and the way to the map`, /^Krogar i Falun/.test(r.heads[0] || "") && r.rows.length >= 4 && /Visa Falun på kartan/.test(r.rows[r.rows.length - 1].t), r);
  r = await see("öl", "beer"); ok(`${w} "öl": first the beer library, never O'Learys`, (r.rows[0] || {}).t === "Sök öl" && !r.rows.some((x) => /Learys/i.test(x.t)), r);
  for (const q of ["öppet nu", "quiz", "match", "taxi", "sushi", "systemet", "smedjebacken", "vin", "mat"]) await see(q, /öppet|mat|sushi/.test(q) ? q.slice(0, 3).replace("ö", "o") : "");
  const empty = all.filter(([, x]) => !x.rows.length).map(([q]) => q), small = all.flatMap(([q, x]) => x.rows.filter((z) => z.h < 44 || z.cut).map((z) => q + ": " + z.t)), wide = all.filter(([, x]) => x.wide).map(([q]) => q);
  ok(`${w} no word gives an empty list`, empty.length === 0, empty); ok(`${w} every row is 44 px or more and no name is cut`, small.length === 0, small); ok(`${w} the list is not wider than the panel`, wide.length === 0, wide);
  await page.fill("#bs-q", ""); await wait(page, 400); await page.evaluate(() => [...document.querySelectorAll("#bs-list .bs-chip")].find((e) => /Mat/.test(e.textContent)).click()); await wait(page, 900); ok(`${w} a tap on "Mat" answers`, await page.evaluate(() => document.getElementById("bs-q").value === "Mat" && /^Mat nära dig/.test((document.querySelector("#bs-list .bs-h") || {}).innerText || "")));
  await ask("pitch", "names"); await page.press("#bs-q", "Enter"); await wait(page, 1900); const c = await box(page); ok(`${w} Enter on "pitch" opens the card of the first row`, c && /Pitchers/.test(c.name || ""), c && c.name);
  ok(`${w} search: no page errors`, errs.length === 0, errs); await ctx.close();
}

async function events(browser, vp) {
  const w = vp.width, h = (n) => new Date(Date.now() + n * 3600e3).toISOString();
  const EV = { v: 1, events: [{ id: 501, kind: "quiz", title: "Pubquiz", bar_id: PARMA, place: "La Parma Pub & Restaurang", town: "Ludvika", lat: LL[0], lng: LL[1], starts_at: h(1.5), source: "import" }, { id: 502, kind: "karaoke", title: "Karaoke på Lobbybaren", place: "Lobbybaren (Grand Hotel Elektra)", town: "Ludvika", lat: 60.15098, lng: 15.18663, starts_at: h(40), source: "import" }] };
  const { ctx, page, errs } = await open(browser, vp, { events: EV }); await page.evaluate(() => EVSHEET.open()); await wait(page, 1500); await calm(page); await shot(page, w + "-event-list");
  const list = await page.evaluate(() => document.getElementById("sheet-body").innerText); ok(`${w} the event list shows the quiz`, /Pubquiz/.test(list), list.slice(0, 300)); ok(`${w} no "1 träffar", no second "i morgon"`, !/\b1 träffar/.test(list) && !/i morgon[^\n]*\n?[^\n]*i morgon \d/i.test(list));
  await page.evaluate(() => EVSHEET.openDetail(501)); await wait(page, 1300); await calm(page); await shot(page, w + "-event-page");
  ok(`${w} the page of an event of tonight has no calendar button (bars-g)`, await page.evaluate(() => !!document.querySelector("#sheet-body .evs-detail") && !document.querySelector("#sheet-body .evs-cal")));
  await page.evaluate(() => EVSHEET.openDetail(502)); await wait(page, 1300); await calm(page); await shot(page, w + "-event-page-later");
  const cal = await page.evaluate(() => { const b = [...document.querySelectorAll("#sheet-body .evs-cal")].filter((e) => e.getClientRects().length)[0]; if (!b) return null; const r = b.getBoundingClientRect(); return { t: b.innerText.trim(), h: Math.round(r.height), cut: b.scrollWidth > b.clientWidth + 1 }; });
  ok(`${w} the event page has "Lägg i kalendern", 44 px`, cal && /Lägg i kalendern/.test(cal.t) && cal.h >= 44 && !cal.cut, cal);
  if (cal && !WK) {
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }).catch(() => null), page.evaluate(() => [...document.querySelectorAll("#sheet-body .evs-cal")].filter((e) => e.getClientRects().length)[0].click())]);
    const t = dl ? fs.readFileSync(await dl.path(), "utf8") : ""; ok(`${w} the tap gives a calendar file with the event`, dl && /\.ics$/.test(dl.suggestedFilename()) && /BEGIN:VEVENT[\s\S]*SUMMARY:Karaoke[\s\S]*END:VEVENT/.test(t), { f: dl && dl.suggestedFilename(), t: t.slice(0, 200) });
    const said = await page.evaluate(() => [...document.querySelectorAll("#sheet-body .evs-cal")].filter((e) => e.getClientRects().length)[0].innerText.trim()); ok(`${w} ... and the button says what happened`, /^Sparat\. Öppna filen\.$/.test(said), said);
  }
  ok(`${w} events: no page errors`, errs.length === 0, errs); await ctx.close();
}

(async () => {
  const browser = await (WK ? pw.webkit : pw.chromium).launch(!WK && require("./env.js").CHROME ? { executablePath: require("./env.js").CHROME } : {});
  try {
    for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 740 }]) { if (WK && vp.width === 360) continue;
      if (ONLY.test("card")) { await cards(browser, vp); if (vp.width === 390) await lines(browser, vp); } if (ONLY.test("search")) await search(browser, vp); if (ONLY.test("event")) await events(browser, vp); }
  } catch (e) { fail++; console.log("FAIL crashed: " + String(e && e.stack).slice(0, 900)); } finally { await browser.close(); }
  console.log("bars-pw: " + pass + " pass, " + fail + " fail"); process.exit(fail ? 1 : 0);
})();
