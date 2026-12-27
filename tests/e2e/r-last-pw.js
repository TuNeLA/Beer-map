// r-last-pw.js (lane r-last, I-167, 27 Dec 2026): the faults of the independent check (lanes/check-app.md).
//   night   1 + 3  01:40, bold_hemlage on: "Ta dig hem?" waits its turn, covers nothing, goes away for a sheet and for a bar card; the door
//                  "Hem", the care line and the beta notice do not lie on each other
//   toast   2      a pop-up that is on the map leaves the buttons free when a sheet or a bar card opens
//   host    5      the host of the group's room gets "Byt till …?", another player does not
//   texts   6 7 14 15 dialect   one name (Tillbakablick), the rail says Karta / Map, icons and colours, status texts without dialect
//   looks   8 9 11 12 13 16     solid start button, the beer line and the search, the Systembolaget card, the mug, cut texts, one colour per person
// Mocked Supabase, no real Mapbox (the free fallback map). 360 and 390 px. Usage: node r-last-pw.js <port> [part,part]
process.argv[2] = process.argv[2] || "8994";
const PORT = process.argv[2], ONLY = (process.argv[3] || "").split(",").filter(Boolean), part = (n) => !ONLY.length || ONLY.includes(n);
const { ctxFor, boot, wait, GID } = require("./ds-helpers.js");
const pw = require("playwright"), fs = require("fs");
const SHOTS = process.env.RL_SHOTS || require("./env.js").OUT + "r-last-shots/";
fs.mkdirSync(SHOTS, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 600)); };
const until = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms || 12000 }).then(() => true, () => false);
const shot = (page, n) => page.screenshot({ path: SHOTS + n + ".png" }).catch(() => {});
const VPS = [{ width: 360, height: 740 }, { width: 390, height: 844 }];
const NIGHT = new Date("2026-11-08T00:40:00Z");   // Sunday 01:40 in Stockholm

// Every button a person can see that lies under one of the floating things: { what, on, px }
const covered = (page, sel) => page.evaluate((sel) => {
  const seen = (e) => { if (!e || e.hidden || !e.getClientRects().length) return false; const s = getComputedStyle(e); return s.visibility !== "hidden" && s.display !== "none" && +s.opacity > 0.05; };
  const out = [], sheet = document.getElementById("sheet"), top = !sheet.hidden ? sheet : document.querySelector(".leaflet-popup.olnu-sheet");
  [...document.querySelectorAll(sel)].filter(seen).forEach((box) => {
    const b = box.getBoundingClientRect();
    [...document.querySelectorAll("button, a[href], input, select, textarea, [role=button], [role=switch]")].forEach((x) => {
      if (!seen(x) || box.contains(x) || x.contains(box) || x.closest(".leaflet-marker-icon, .leaflet-marker-pane, .leaflet-map-pane .cm, [inert]")) return;
      if (!sheet.hidden && !sheet.contains(x)) return;   // dimmed by the sheet: nobody taps there
      const r = x.getBoundingClientRect(), l = Math.max(r.left, b.left), t = Math.max(r.top, b.top), w = Math.min(r.right, b.right) - l, h = Math.min(r.bottom, b.bottom) - t;
      if (w <= 2 || h <= 2) return;
      // a button that is scrolled out of its box, or under the sheet / the bar card, is not in sight
      const st = document.elementsFromPoint(l + w / 2, t + h / 2).filter((e) => !box.contains(e)), ix = st.findIndex((e) => x === e || x.contains(e));
      const pe = getComputedStyle(x).pointerEvents === "none";
      if (ix > 0 && st[0] !== x && !x.contains(st[0]) && !st[0].contains(x)) return;
      if (ix < 0 && !pe) return;
      if (top && !top.contains(x) && top.contains(st[0])) return;
      out.push({ what: box.className || box.id, on: (x.textContent.trim() || x.getAttribute("aria-label") || x.id).slice(0, 40), px: Math.round(w) + "x" + Math.round(h) });
    });
  });
  return out;
}, sel);

async function open(browser, vp, o = {}) {
  const { ctx, page } = await ctxFor(browser, vp, { lang: o.lang });
  if (o.at) await ctx.clock.install({ time: o.at });
  if (o.init) await ctx.addInitScript(o.init);
  await page.route(/rest\/v1\/rpc\/bold_flags_get$/, (r) => J(r, { bold_hemlage: !!o.hem, bold_krog: false, bold_skal_v2: false, bold_replay: false, bold_bump: false }));
  for (const [n, a] of Object.entries(o.rpc || {})) await page.route(new RegExp("rest/v1/rpc/" + n + "$"), (r) => { let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {} return J(r, a(b)); });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await boot(page);
  await until(page, () => window.BOLD && window.BOLD_HEM && window.__map && window.PN && PN.popq, null, 20000);
  await page.evaluate(() => window.BOLD.refresh()); await wait(page, 900);
  return { ctx, page, errs };
}
const closeSheet = async (page) => { await page.evaluate(() => { const s = document.getElementById("sheet"); if (!s.hidden) document.getElementById("sheet-close").click(); }); await wait(page, 700); };
const clear = (page) => page.evaluate(() => { document.getElementById("toasts").innerHTML = ""; document.querySelectorAll("#dl-cap, #pnlog-note, .pn-me-card, .pn-ask, .pn-loc").forEach((e) => e.remove()); });
const bar = (page) => page.evaluate(() => { const A = window.BOLD.api(); A.openBar(BARS.byId("x-la-parma-ludvika") || BARS.byId("n3472634175")); });

(async () => {
  const browser = await pw.chromium.launch({ executablePath: require("./env.js").CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const run = async (n, fn) => { try { await fn(); } catch (e) { fail++; console.log("FAIL exception in " + n, e.stack.split("\n").slice(0, 4).join(" ")); } };
  if (part("night")) for (const vp of VPS) await run("night", async () => {
    const w = vp.width, { ctx, page, errs } = await open(browser, vp, { at: NIGHT, hem: true });
    /* 3: the left column */
    const boxes = () => page.evaluate(() => ["#bh-door", "#dl-cap", "#pnlog-note", "#pn-ikv2"].map((s) => { const e = document.querySelector(s); if (!e || e.hidden || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { s, t: Math.round(r.top), b: Math.round(r.bottom), l: Math.round(r.left), r: Math.round(r.right) }; }).filter(Boolean));
    const meet = (l) => l.flatMap((a, i) => l.slice(i + 1).filter((b) => Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1 && Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1).map((b) => a.s + " on " + b.s));
    await clear(page); await page.evaluate(() => { BOLD_HEM._door(); window.DELIGHT.caption({ text: "Oskar är på 10+. Någon som kollar läget?", cls: "af-med-cap", ms: 60000 }); });
    await until(page, () => { const c = document.getElementById("dl-cap"); return c && c.classList.contains("dl-in"); }, null, 9000); await wait(page, 500);
    let b = await boxes(); await shot(page, "3-care-" + w);
    ok(b.some((x) => x.s === "#bh-door") && b.some((x) => x.s === "#dl-cap") && !meet(b).length, w + " px, fault 3: the door Hem and the care line are apart", b);
    await clear(page);
    await page.evaluate(() => { const c = document.createElement("div"); c.id = "pnlog-note"; c.className = "pnlog-note mn-note"; c.innerHTML = '<p class="mn-note-t">Under betan sparar vi din position (max 1/min) och vad du trycker på i 30 dagar. Inga namn.</p><div class="mn-note-row"><button class="mn-note-off">Stäng av position</button><button class="mn-note-off">OK</button></div>'; document.body.appendChild(c); });
    await wait(page, 500); b = await boxes(); await shot(page, "3-beta-" + w);
    ok(b.some((x) => x.s === "#bh-door") && b.some((x) => x.s === "#pnlog-note") && !meet(b).length, w + " px, fault 3: the door Hem and the beta notice are apart", b);
    /* 1: the card */
    const ask = async () => { await clear(page); await page.evaluate(() => { localStorage.removeItem("olnu.bhSug"); localStorage.removeItem("olnu.home"); BOLD.api().setLastLoc(60.14997, 15.18679); PN.popq._reset(); PN.popq._idle(60000); BOLD_HEM._suggest(); }); return until(page, () => document.querySelector(".bh-sug:not(.bh-out)"), null, 9000); };
    const up = () => page.evaluate(() => !!document.querySelector(".bh-sug:not(.bh-out)"));
    ok(await ask(), w + " px, fault 1: the card comes on a free map at 01:40", await page.evaluate(() => ({ s: BOLD_HEM._state(), q: PN.popq._state() })));
    await wait(page, 500); await shot(page, "1-map-" + w);
    ok(await up() && !(await covered(page, ".bh-sug")).length, w + " px, fault 1: on the map it covers no button (Annat, locate, dock)", await covered(page, ".bh-sug"));
    ok(await page.evaluate(() => PN.popq._state().cur === "bh-sug" && !PN.popq.allowed("social")), w + " px, fault 1: it is the ONE pop-up of the queue", await page.evaluate(() => PN.popq._state()));
    await page.evaluate(() => document.getElementById("btn-groups").click()); await wait(page, 1200); await shot(page, "1-groups-" + w);
    ok(!(await up()) && await page.evaluate(() => !document.getElementById("sheet").hidden), w + " px, fault 1: gone when a sheet opens");
    await page.evaluate(() => BOLD_HEM._suggest()); await wait(page, 700);
    ok(!(await up()), w + " px, fault 1: it does not come over an open sheet");
    await closeSheet(page);
    ok(await ask(), w + " px, fault 1: it can come again on the free map");
    await bar(page); await wait(page, 1300); await shot(page, "1-bar-" + w);
    ok(!(await up()) && await page.evaluate(() => document.body.classList.contains("barsheet-open")), w + " px, fault 1: gone when a bar card opens");
    ok(!errs.length, w + " px, night: no page error", errs);
    await ctx.close();
  });
  if (part("toast")) for (const vp of VPS) await run("toast", async () => {
    const w = vp.width, { ctx, page } = await open(browser, vp);
    const toast = (m, o) => page.evaluate(([m, o]) => { document.getElementById("toasts").innerHTML = ""; if (o.action) o.action = { label: "Visa", fn: () => {} }; BOLD.api().toast(m, Object.assign({ ms: 20000, urgent: true }, o)); }, [m, o || {}]);
    const there = () => page.evaluate(() => !!document.querySelector("#toasts > .toast"));
    await clear(page); await toast("Oskar är på 10. Vem ritar planen hem med hen?"); await wait(page, 500);
    await page.evaluate(() => BOLD.api().openSheet("Välkommen i gruppen!", (body) => {
      body.innerHTML = "<p>Bli vän med alla i Ludvika Lager, så ser ni varandra även utanför gruppen.</p>" + ["Anton", "Oskar", "Nisse", "Ida"].map((n) => '<button type="button" class="btn btn-block" style="min-height:64px;margin:0">' + n + "</button>").join("") +
        '<button type="button" class="btn btn-amber btn-block">Lägg till 4 vänner</button><button type="button" class="btn btn-block btn-ghost">Inte nu</button>'; }, { now: true }));
    await wait(page, 1700); await shot(page, "2-sheet-" + w);
    let c = await covered(page, "#toasts > .toast"); ok(await there() && !c.length, w + " px, fault 2: the pop-up that was on the map covers no button of the new sheet", c);
    await closeSheet(page); await clear(page); await toast("5 medaljer upplåsta", { action: true }); await wait(page, 500);
    await bar(page); await wait(page, 1900); await shot(page, "2-bar-" + w);
    c = await covered(page, "#toasts > .toast"); ok(await there() && await page.evaluate(() => document.body.classList.contains("barsheet-open")) && !c.length, w + " px, fault 2: it covers no button of the bar card", c);
    await page.evaluate(() => __map.closePopup()); await wait(page, 900); await shot(page, "2-back-" + w);
    c = await covered(page, "#toasts > .toast"); ok(!c.length, w + " px, fault 2: back on the map it is above the dock again", c);
    await ctx.close();
  });
  if (part("host")) await run("host", async () => {
    const sw = []; let me = "Anton";
    const room = () => ({ id: "99999999-0000-4000-8000-000000000001", game: "kort", phase: "lobby", round: 0, n: 2, min: 3, max: 10, is_in: true, seat: "play", v554: 1, names: ["Anton", "Lisa"], host_name: me, reqs: [] });
    const { ctx, page } = await open(browser, VPS[1], { rpc: { spel_group: () => ({ room: room() }), spel_open: (b) => { sw.push(b); return null; }, party_group: () => ({ room: null }) } });
    const pick = async () => { await page.evaluate((g) => window.SPEL.open({ id: g, name: "Ludvika Lager", member_count: 4 }), GID); await until(page, () => /Gängkollen/.test((document.getElementById("sp") || {}).textContent || ""), null, 15000); await wait(page, 1500);
      await page.evaluate(() => { const t = [...document.querySelectorAll("#sp button")].find((x) => /^\W*Gängkollen/.test(x.textContent.trim())); if (t) t.click(); }); await until(page, () => document.querySelector("#sp .sp-ask"), null, 8000); await wait(page, 300);
      return page.evaluate(() => { const a = document.querySelector("#sp .sp-ask"); return a ? a.innerText.replace(/\n+/g, " | ") : ""; }); };
    let t = await pick(); await shot(page, "5-host");
    ok(/Byt till Gängkollen\?/i.test(t) && !/tjata på värden/.test(t), "fault 5: the host is asked 'Byt till Gängkollen?'", t);
    await page.evaluate(() => { const b = document.querySelector("#sp .sp-ask-sw"); if (b) b.click(); }); await wait(page, 900);
    ok(sw.length === 1 && sw[0].p_game === "quiz", "fault 5: the tap switches the room's game", sw);
    me = "Lisa"; await page.evaluate(() => { try { SPEL_UI.close(); } catch (e) {} }); await wait(page, 900);
    t = await pick(); ok(/Bara värden byter spel/.test(t) && !/Byt till/i.test(t), "fault 5: another player still reads that the host switches", t);
    await ctx.close();
  });
  if (part("texts")) await run("texts", async () => {
    const W = { kind: "year", from: "2026-01-01", nights: 23, beers: 61, others: 4, bars: 9, towns: 3, skal_given: 5, skal_got: 7, fav_bar_name: "Pitchers", fav_bar_nights: 6, best_evening: "2026-08-14", top_type: "ipa", top_type_n: 9, title: "Löjtnant Lager" };
    const fresh = () => { localStorage.setItem("olnu.railNights", "[]"); };
    const { ctx, page } = await open(browser, VPS[1], { init: fresh, rpc: { my_wrapped: () => W, ikvall_status: () => ({ night: "2026-11-07", mine: null, people: [{ name: "Lisa", st: "ute" }], counts: { ute: 1, kanske: 0, hemma: 0 } }) } });
    const rail = (p) => p.evaluate(() => { const l = document.querySelector("#btn-more .mn-rail-l"); if (!l) return null; return { t: l.textContent, after: getComputedStyle(l, "::after").content, fs: parseFloat(getComputedStyle(l).fontSize) }; });
    let r = await rail(page); await shot(page, "7-rail");
    ok(r && r.t === "Karta" && !/Lager/.test(r.after) && r.fs >= 11, "fault 7: the word under the map button is Karta", r);
    ok(await page.evaluate(() => DS.areaOf("Ikväll") === "event" && DS.areaOf("Ingen fick ditt SOS") === "safe" && DS.areaOf("Ditt SOS gick inte iväg") === "safe" && DS.areaOf("SOS Bröderna") === null), "fault 15: Ikväll is event, the SOS answers are safe, a group with SOS in its name is not");
    await page.evaluate(() => { const b = document.getElementById("btn-ikv"); if (b) b.click(); }); await wait(page, 1500); await shot(page, "15-ikvall");
    ok(await page.evaluate(() => document.getElementById("sheet").classList.contains("area-event")), "fault 15: the Ikväll sheet has the plum top"); await closeSheet(page);
    await page.evaluate(() => AFTER.openWrapped("year", 0)); await until(page, () => !document.getElementById("sheet").hidden); await wait(page, 900); await shot(page, "6-tillbakablick");
    const t = await page.evaluate(() => { const c = document.querySelector("#sheet-body canvas"); return { title: document.getElementById("sheet-title").textContent, aria: c ? c.getAttribute("aria-label") : "" }; });
    ok(/Tillbakablick · 2026/.test(t.title) && !/Wrapped/i.test(t.title + t.aria), "fault 6: the sheet and the picture say Tillbakablick", t); await closeSheet(page);
    await page.evaluate(() => PNUI.openIkvall()); await until(page, () => document.querySelector("#sheet-body .pn-ikv")); await wait(page, 900);
    const gh = await page.evaluate(() => { const g = document.querySelector(".pn-ikv-gh"), a = document.createElement("i"); a.innerHTML = PNI.svg("night-out"); return !!g && !!g.querySelector("svg") && g.querySelector("svg").innerHTML === a.firstChild.innerHTML; });
    await page.evaluate(() => { if (!document.querySelector(".pn-ikv-b")) PNUI.setIkv("ute"); }); await until(page, () => document.querySelector(".pn-ikv-b")); await wait(page, 700); await shot(page, "14-gruppen-ikvall");
    const ic = await page.evaluate(() => { const g = (e) => (e && e.querySelector("svg") ? e.querySelector("svg").innerHTML : "-"), a = document.createElement("i"); a.innerHTML = PNI.svg("night-out"); return { ute: g(document.querySelector(".pn-ikv-b.pn-ute")) === g(a), t: (document.querySelector(".pn-ikv-b.pn-ute") || {}).textContent }; });
    ok(ic.ute && gh, "fault 14: Ute has the walking person (my answer, the list of friends)", { ic, gh }); await closeSheet(page);
    const d = await page.evaluate(async () => { DIALEKT.setMode("auto"); DIALEKT.preview("sv-dalarna"); await new Promise((res) => { let n = 0; const iv = setInterval(() => { if ((DIALEKT._packs()["sv-dalarna"] || {})["ci.toast"] || ++n > 60) { clearInterval(iv); res(); } }, 200); });
      const T = I18N.t; return { pack: !!DIALEKT._packs()["sv-dalarna"]["ci.toast"], ci: T("ciDone"), side: T("otherInfo"), far: DIALEKT.v("loc.far", 0, null, "Du är för långt bort."), fun: DIALEKT.v("grp.empty", 0, null, "x", 8) }; });
    ok(d.pack && d.ci === "✅ Du är incheckad här" && /^Räknas inte som öl\..*inga medaljer/.test(d.side) && d.far === "Du är för långt bort." && d.fun !== "x", "R-51: Dialekt on in Dalarna: status texts are standard Swedish, fun lines are not", d);
    await ctx.close();
    const en = await open(browser, VPS[1], { lang: "en", init: fresh }); r = await rail(en.page);
    ok(r && r.t === "Map" && !/Lager|Layers/.test(r.after), "fault 7: in English the word is Map", r); await en.ctx.close();
  });
  if (part("looks")) for (const vp of VPS) await run("looks", async () => {
    const w = vp.width, G5 = ["Anton", "Oskar", "Nisse", "Ida", "Lisa"];
    const { ctx, page, errs } = await open(browser, vp, { rpc: { group_friend_states: () => ({ states: G5.map((n, i) => ({ k: "m" + i, name: n, s: "none" })) }), group_status_v3: () => G5.map((n, i) => ({ k: "m" + i, name: n, live: i > 2 })),
      post_beer_v2: (b) => ({ accepted: true, beer_count: 3, drinks: 3, lat: b.p_lat, lng: b.p_lng, precise: true, expires_at: new Date(Date.now() + 216e5).toISOString(), wait_seconds: 0, undo_until: new Date(Date.now() + 12e4).toISOString() }), set_beer_type: () => ({ ok: true }),
      city_league: () => [{ rank: 1, town: "Ludvika", is_mine: true, users: 8, nights: 8, home: 0, points: 13 }] } });
    /* 12 */
    await clear(page); await page.evaluate(() => __map.setView([60.1506, 15.1874], 16, { animate: false })); await wait(page, 1500); await shot(page, "12-label-" + w);
    const mug = await page.evaluate(() => [...document.querySelectorAll(".cm .pill .pft")].map((x) => ({ svg: !!x.querySelector("svg"), t: x.textContent.trim() })));
    ok(mug.length > 0 && mug.every((x) => x.svg && /^\d/.test(x.t)), w + " px, fault 12: the friends' number has a mug on the fallback map", mug);
    /* 8 */
    await page.evaluate(() => { FORFEST.open(); }); await until(page, () => document.querySelector(".ff-gob"), null, 15000); await wait(page, 900);
    const g = await page.evaluate(() => { const b = document.querySelector(".ff-gob"); b.disabled = true; const s = getComputedStyle(b), rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number), lum = (c) => { const v = rgb(c).slice(0, 3).map((x) => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }; const a = lum(s.color), z = lum(s.backgroundColor), al = rgb(s.backgroundColor)[3]; return { op: +s.opacity, alpha: al === undefined ? 1 : al, cr: (Math.max(a, z) + .05) / (Math.min(a, z) + .05) }; });
    await wait(page, 250); await shot(page, "8-forfest-" + w);
    ok(g.op === 1 && g.alpha === 1 && g.cr >= 4.5, w + " px, fault 8: the grey start button is solid and its text is readable", g);
    await page.evaluate(() => FORFEST.close()); await wait(page, 900);
    /* 9 */
    await clear(page); await page.evaluate(() => document.getElementById("btn-beer").click()); await until(page, () => { const s = document.querySelector(".bp-strip"); return s && !s.hidden; }); await wait(page, 700);
    const slim = await page.evaluate(() => { const s = document.querySelector(".bp-strip"); return !!s && s.classList.contains("bp-slim") && !s.hidden; });
    await page.evaluate(() => BARSEARCH.open("bars")); await wait(page, 900); await shot(page, "9-search-" + w);
    ok(slim && await page.evaluate(() => { const s = document.querySelector(".bp-strip"); return !!document.querySelector(".bs-panel") && (!s || s.hidden); }), w + " px, fault 9: the beer line goes when the search opens", { slim });
    await page.evaluate(() => { const x = document.querySelector(".bs-close"); if (x) x.click(); }); await wait(page, 600); await clear(page);
    /* 11 */
    await until(page, () => window.SYSTEMET && SYSTEMET._stores(), null, 15000);
    await page.evaluate(() => SYSTEMET.openNearest({ lat: 60.1499, lng: 15.1870 })); await until(page, () => document.querySelector(".sb-pop")); await wait(page, 1300); await shot(page, "11-systemet-" + w);
    const sb = await page.evaluate(() => { const p = document.querySelector(".sb-pop"); if (!p) return null; const r = p.getBoundingClientRect(), x = p.querySelector(".leaflet-popup-close-button"), q = x.getBoundingClientRect(), hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      return { l: Math.round(r.left), r: Math.round(r.right), x: !!hit && (hit === x || x.contains(hit)), rail: [...document.querySelectorAll(".pn-rail, #btn-more, .locate-btn")].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect()).filter((e) => e.left < r.right - 1 && e.right > r.left && e.top < r.bottom && e.bottom > r.top).length }; });
    ok(sb && sb.x && !sb.rail && sb.l >= 0, w + " px, fault 11: the Systembolaget card is left of the round buttons, its X can be tapped", sb);
    await page.evaluate(() => __map.closePopup()); await wait(page, 500);
    /* 13 */
    await bar(page); await wait(page, 1300);
    await page.evaluate(() => { const b = [...document.querySelectorAll(".leaflet-popup button, .leaflet-popup [role=button]")].find((x) => /Stor stark/.test(x.textContent)); if (b) b.click(); }); await wait(page, 1500); await shot(page, "13-pris-" + w);
    const cut = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).map((e) => ({ t: e.textContent.trim().slice(0, 50), cut: [e, ...e.querySelectorAll("*")].some((n) => n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflowX !== "visible") })), sel);
    let c = await cut("#sheet-body button, #sheet-body [role=radio]");
    ok(c.some((x) => /Stor stark/.test(x.t)) && !c.some((x) => x.cut), w + " px, fault 13: 'Stor stark' is whole on the price form", c); await closeSheet(page);
    await page.evaluate(() => { __map.closePopup(); document.getElementById("btn-top").click(); }); await until(page, () => document.querySelector(".af-lrow .top-sub"), null, 10000); await wait(page, 500);
    await page.evaluate(() => { const e = document.querySelector(".af-lrow"); if (e) e.scrollIntoView({ block: "center" }); }); await shot(page, "13-topp-" + w);
    c = await cut(".af-lrow .top-sub"); ok(c.length && !c.some((x) => x.cut) && /hemma säkert/.test(c[0].t), w + " px, fault 13: the town row in Topplistor is whole", c); await closeSheet(page);
    await page.evaluate((g) => SOCIAL.openChat({ id: g, name: "Ludvika Lager" }), GID); await until(page, () => document.querySelector(".chat-inp")); await wait(page, 700); await shot(page, "13-chat-" + w);
    const ph = await page.evaluate(() => { const i = document.querySelector(".chat-inp"), s = getComputedStyle(i), c = document.createElement("canvas").getContext("2d"); c.font = s.fontWeight + " " + s.fontSize + " " + s.fontFamily; return { t: i.placeholder, need: Math.ceil(c.measureText(i.placeholder).width), has: i.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) }; });
    ok(ph.need <= ph.has, w + " px, fault 13: the words in the chat field are whole", ph); await closeSheet(page);
    /* 16 */
    await page.evaluate((g) => { localStorage.removeItem("olnu.sg.met"); SUGGEST.afterJoin({ id: g, name: "Ludvika Lager" }); }, GID); await until(page, () => document.querySelector(".sg-meet")); await wait(page, 900); await shot(page, "16-join-" + w);
    const col = await page.evaluate(() => { const o = {}; document.querySelectorAll(".sg-meet").forEach((r) => { o[r.querySelector("b").textContent] = getComputedStyle(r.querySelector(".sg-face")).backgroundColor; });
      const T = (h) => { const i = document.createElement("i"); i.innerHTML = h; document.body.appendChild(i); const c = getComputedStyle(i.firstElementChild).backgroundColor; i.remove(); return c; };
      const want = {}; Object.keys(o).forEach((n) => { want[n] = T(PN.pnav.html({ name: n }, 40)); });
      const host = document.createElement("div"); host.innerHTML = '<ul><li id="rl-f"><span class="nr-fmain"></span></li></ul>'; document.body.appendChild(host); AVATAR.friendRow({ key: "k-lisa", name: "Lisa" }, document.getElementById("rl-f")); PN.pnav.adopt(host);
      const f = host.querySelector(".av"), fc = f ? getComputedStyle(f).backgroundColor : ""; host.remove();
      const cap = document.createElement("i"); cap.innerHTML = PNUI.capSVG("Lisa", 32); cap.style.color = cap.querySelector("polygon").getAttribute("fill"); document.body.appendChild(cap); const cc = getComputedStyle(cap).color; cap.remove();
      return { join: o, want, friend: fc, cap: cc }; });
    ok(Object.keys(col.join).length === 5 && Object.keys(col.join).every((n) => col.join[n] === col.want[n]) && col.friend === col.want.Lisa && col.cap === col.want.Lisa, w + " px, fault 16: one person, one colour (join card, Vänner, caps)", col);
    ok(!errs.length, w + " px, looks: no page error", errs);
    await ctx.close();
  });
  await browser.close();
  console.log(`r-last: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
