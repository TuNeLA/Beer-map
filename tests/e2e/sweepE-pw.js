// sweepE-pw.js — lane sweepE (review sweep 13 Dec 2026, TRIAGE lane E: structure = 4 hubs, one door per feature; owner O-7, O-8, O-9).
// T-07 ONE privacy sheet (the eye): Alla/Vänner/Spöke + Exakt/Område + Hemzon + Låt mig hittas; no SOS, no "Alla inställningar";
//      Profil and Inställningar › Integritet = one link row each; the dock "Exakt plats" is grey + "Spöke" in ghost mode (O-8).
// T-35 Min kväll: the chip = "Ute · 6" (status + count, the rail 🍺 is gone) and opens ONE sheet (status, Jag kör, Ta dig hem,
//      Hämta mig, timeline); "Gänget ikväll" (was "Ikväll?") has no status / Jag kör copies; the chip label does not flip.
// T-30 hubs: no 🏆, rail = eye · calendar · Sök · Lager; Lager = map layers only; Ta dig hem = the safety sheet (112, SOS).
// T-31 Profil = me: title "Du", no Vänner / help / bug rows, one Synlighet row; avatar aria "Du: …".
// T-37 Topplistor = Ute nu › Krogar ikväll: no Event / Pass tab, no name switch there; Meriter = Profil row; a group-list name
//      opens the person page (meriter_board_k, 0546).
// T-36 group page: Truppen / Ceremoni / Spotify Jam / Kvällens nota hidden by flag (O-9).
// T-32 / T-39 Sök: rail aria "Sök krog eller öl", camera on the Krogar tab too, the panel reaches the bottom (a large sheet).
// Door registry (tests/unit/doors.json): each privacy / status control shows in ONE hub only.
// Old code: every part FAILs (checked on big-update 5a03098). 390x844 (Chromium) or iPhone 13 Pro Max 428x926 (wk = WebKit), mocked Supabase.
// Usage: node sweepE-pw.js <port> [wk] [part,part]   parts: map,eye,night,hubs,du,top,group,sok
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const pw = require("playwright");
const fs = require("fs");
const WK = process.argv[3] === "wk";
const PARTS = (process.argv[4] || "map,eye,night,hubs,du,top,group,sok").split(",");
const SP = require("./env.js").OUT + "sweepE/";
fs.mkdirSync(SP, { recursive: true });
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + (WK ? "[wk] " : "") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 500)); };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const shot = (page, n) => page.screenshot({ path: SP + (WK ? "wk-" : "") + n + ".png" }).catch(() => {});
const VP = WK ? { width: 428, height: 926 } : { width: 390, height: 844 };

async function open(browser, o = {}) {
  const { ctx, page } = await ctxFor(browser, VP, o);
  if (WK) await ctx.addInitScript((ua) => { try { Object.defineProperty(navigator, "userAgent", { get: () => ua }); } catch (e) {} }, IPHONE);
  const calls = [];
  page.on("request", (q) => { const m = q.url().match(/rest\/v1\/rpc\/(\w+)/); if (m) { let b = null; try { b = JSON.parse(q.postData() || "null"); } catch (e) {} calls.push([m[1], b]); } });
  if (o.route) await o.route(page);
  await boot(page);
  await page.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((t) => t.remove()));
  return { ctx, page, calls };
}
async function step(name, f) {
  try { await f(); } catch (e) { fail++; console.log("FAIL " + (WK ? "[wk] " : "") + name + " threw: " + String(e && e.message).split("\n")[0]); }
}
const closeSheet = async (page) => { await page.evaluate(() => { const s = document.getElementById("sheet"); if (s && !s.hidden) document.getElementById("sheet-close").click(); }); await wait(page, 700); };
const click = async (page, sel, ms) => { const r = await page.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel); await wait(page, ms || 1100); return r; };
const title = (page) => page.evaluate(() => { const s = document.getElementById("sheet"); return s && !s.hidden ? document.getElementById("sheet-title").textContent.trim() : null; });
// visible = in layout and not display:none / hidden (a parked or .pn-gone block does not count)
const vis = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden").length, sel);
const rowTexts = (page) => page.evaluate(() => [...document.querySelectorAll("#sheet-body .ds-row-t > span:first-child, #sheet-body .ds-row-t > b")].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()));

(async () => {
  const browser = WK ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: require("./env.js").CHROME });
  if (WK) { const nc = browser.newContext.bind(browser); browser.newContext = (o) => nc(Object.assign({}, o, { serviceWorkers: "block" })); }
  try {
    const { ctx, page, calls } = await open(browser, {
      route: (p) => p.route(/rest\/v1\/rpc\/meriter_board_k\b/, (r) => J(r, [
        { rank: 1, name: "Oskar", meriter: 14, title: "Korpral Kask", is_me: false, home_town: null, k: "k-oskar" },
        { rank: 2, name: "Anton", meriter: 9, title: "Löjtnant Lager", is_me: true, home_town: null, k: "k-me" }])) });

    // ---------- T-30 the map screen ----------
    if (PARTS.includes("map")) await step("map", async () => {
      const m = await page.evaluate(() => {
        const r = (id) => { const e = document.getElementById(id); return e && e.getClientRects().length ? Math.round(e.getBoundingClientRect().top) : null; };
        const c = document.getElementById("pn-ikv2");
        return { top: r("btn-top"), mine: r("pn-mine"), ghost: r("pn-ghost"), evs: r("pn-evs"), search: r("pn-search"), more: r("btn-more"),
          chip: c ? c.textContent.trim() : null, chipAria: c ? c.getAttribute("aria-label") : null, ava: document.getElementById("btn-settings").getAttribute("aria-label") };
      });
      ok("T-30 no 🏆 in the header (Topplistor = Ute nu › Krogar ikväll)", m.top === null, m);
      ok("T-30 no rail 🍺 count button (the count is in the Min kväll chip)", m.mine === null, m);
      ok("T-30 rail order eye · calendar · Sök · Lager", m.ghost !== null && m.evs !== null && m.search !== null && m.more !== null && m.ghost < m.evs && m.evs < m.search && m.search < m.more, m);
      ok("T-35 the chip = status + tonight's count ('Ute · 6')", /^Ute · 6$/.test(m.chip || ""), m);
      ok("T-35 the chip opens a dialog named Min kväll", /^Min kväll: Ute, 6 drycker ikväll/.test(m.chipAria || ""), m);
      ok("T-31 the avatar says Du (it said Inställningar / Profil och inställningar)", /^Du: profil och inställningar$/.test(m.ava || ""), m);
      // T-35 (UX-06): one state source: the label never flips (Ute → Ikväll? → Ute) during 6 s and a poll
      const seen = await page.evaluate(() => new Promise((res) => { const c = document.getElementById("pn-ikv2"), l = []; let n = 0;
        const iv = setInterval(() => { const t = c ? c.textContent.trim() : ""; if (l[l.length - 1] !== t) l.push(t); if (++n > 60) { clearInterval(iv); res(l); } }, 100);
        try { PNDS._A().refresh(); } catch (e) {} }));
      ok("T-35 the chip label does not flip in 6 s with a poll", seen.length === 1, seen);
      await shot(page, "map");
    });

    // ---------- T-07 the one privacy sheet + O-8 ----------
    if (PARTS.includes("eye")) await step("eye", async () => {
      await click(page, "#pn-ghost");
      const e = await page.evaluate(() => ({ inSheet: !!document.querySelector("#sheet-body #pn-vis"), pop: !!document.querySelector("body > #pn-vis"),
        seg: document.querySelectorAll("#sheet-body .pn-vis-seg [data-vis]").length, prec: document.querySelectorAll("#sheet-body [data-prec]").length,
        home: !!document.querySelector("#sheet-body .mn-vis-home"), sos: /SOS/.test(document.getElementById("sheet-body").textContent),
        all: /Alla inställningar/.test(document.getElementById("sheet-body").textContent),
        precT: [...document.querySelectorAll("#sheet-body [data-prec]")].map((x) => x.textContent.trim()) }));
      const t = await title(page);
      ok("T-07/T-32 the eye opens a sheet 'Synlighet' (not a popover)", t === "Synlighet" && e.inSheet && !e.pop, { t, e });
      ok("T-07 the sheet has Alla/Vänner/Spöke + Exakt/Område + Hemma-område", e.seg >= 2 && e.prec === 2 && e.home, e);
      ok("T-07 the place choice says 'Exakt plats' | 'Bara område' (words, not keys)", e.precT.join("|") === "Exakt plats|Bara område", e.precT);
      ok("T-07 no SOS and no 'Alla inställningar' in the eye sheet", !e.sos && !e.all, e);
      await shot(page, "eye");
      // O-8: Spöke → the dock "Exakt plats" says Spöke in grey; its tap opens Synlighet and changes nothing
      await click(page, '#sheet-body .pn-vis-seg [data-vis="spoke"]', 600);
      const g = await page.evaluate(() => { const b = document.querySelector('#prec-seg > button[aria-checked="true"]');
        return { cls: document.documentElement.classList.contains("pn-spoke"), after: b ? getComputedStyle(b, "::after").content : "", dis: [...document.querySelectorAll("#sheet-body [data-prec]")].every((x) => x.disabled), prec: PN.s.prec }; });
      ok("O-8 Spöke: the dock says 'Exakt plats Spöke' and the sheet's Exakt/Område is off", g.cls && /Spöke/.test(g.after) && g.dis, g);
      await closeSheet(page);
      await page.evaluate(() => document.querySelector('#prec-seg > button[aria-checked="true"]').click()); await wait(page, 1000);
      const g2 = await page.evaluate(() => ({ prec: PN.s.prec }));
      ok("O-8 a tap on the grey dock opens Synlighet and does not switch the place", (await title(page)) === "Synlighet" && g2.prec === g.prec, { g, g2 });
      await shot(page, "eye-spoke");
      await click(page, '#sheet-body .pn-vis-seg [data-vis="alla"]', 600);
      await closeSheet(page);
    });

    // ---------- T-35 Min kväll + Ta dig hem ----------
    if (PARTS.includes("night")) await step("night", async () => {
      await click(page, "#pn-ikv2", 1500);
      const n = await page.evaluate(() => { const b = document.getElementById("sheet-body"); return { st: b.querySelectorAll("[data-st]").length, drv: !!b.querySelector(".pn-ikm-sw"),
        home: !!b.querySelector(".pn-ikm-home"), pick: !!b.querySelector(".pn-ikm-pick"), log: !!b.querySelector(".pn-mk-night .nl"), txt: b.textContent }; });
      ok("T-35 the chip opens ONE sheet 'Min kväll' (status, Jag kör, Ta dig hem, Hämta mig)", (await title(page)) === "Min kväll" && n.st === 3 && n.drv && n.home && n.pick, n.txt.slice(0, 200));
      ok("T-35 the count + timeline are in the same sheet", n.log, n.txt.slice(0, 200));
      ok("T-35 no 'Vilka ska ut?' / 'Vem fixar nästa?' in Min kväll", !/Vilka ska ut|Vem fixar/.test(n.txt), n.txt.slice(0, 300));
      await shot(page, "minkvall");
      await click(page, "#sheet-body .pn-ikm-home", 1500);
      const h = await page.evaluate(() => ({ t: document.getElementById("sheet-title").textContent, n112: !!document.querySelector("#sheet-body .hs-112") }));
      ok("T-30 Ta dig hem = the safety sheet with Ring 112", /Ta dig hem/.test(h.t) && h.n112, h);
      await shot(page, "tadighem");
      await closeSheet(page);
      await page.evaluate(() => PNUI.openIkvall()); await wait(page, 1200);
      const gi = await page.evaluate(() => { const b = document.getElementById("sheet-body"); return { st: b.querySelectorAll(".pn-ikv-seg, [data-st]").length, drv: /Jag kör/.test(b.textContent), row: !!b.querySelector(".pn-ikv-tomk") }; });
      ok("T-35 'Gruppen ikväll' (was Ikväll?) = who is out; no 2nd status control / Jag kör", (await title(page)) === "Gruppen ikväll" && gi.st === 0 && !gi.drv && gi.row, gi);
      await closeSheet(page);
    });

    // ---------- T-30 Lager + door registry ----------
    if (PARTS.includes("hubs")) await step("hubs", async () => {
      await click(page, "#btn-more");
      const rows = await rowTexts(page);
      ok("T-30 ⋯ is 'Visa på kartan' (map layers)", (await title(page)) === "Visa på kartan" && rows.includes("Värme") && rows.includes("Kartstil"), rows);
      ok("T-30 Lager has no Taxi / Följ mig hem / Hämta mig / Något knas? / Event / Ställen nära dig", !rows.some((r) => /Taxi|Följ mig hem|Hämta mig|knas|^Event|nära dig/.test(r)), rows);
      await shot(page, "lager");
      await closeSheet(page);
    });

    // ---------- T-31 Du = Profil | Inställningar ----------
    if (PARTS.includes("du")) await step("du", async () => {
      await click(page, "#btn-settings", 1600);
      const p = await page.evaluate(() => { const b = document.getElementById("sheet-body"), vis = (s) => [...b.querySelectorAll(s)].filter((e) => e.getClientRects().length).length;
        return { rows: [...b.querySelectorAll(".pn-pf .ds-row-t > span:first-child")].map((e) => e.textContent.trim()), link: vis(".pn-vsm-vis"), sw: vis(".pn-vsm-ghost, .pn-vsm-exact, .pn-vsm-home"),
          seg: vis(".pn-vis-seg"), tabs: [...b.querySelectorAll(".pf-tabs [role=tab]")].map((e) => e.textContent.trim()), txt: b.textContent }; });
      ok("T-31 the sheet title is the hub 'Du'; the tabs say Profil | Inställningar", (await title(page)) === "Du" && p.tabs.length === 2, p.tabs);
      ok("T-31 Profil = me: no Vänner, Önska or Rapportera fel rows", !p.rows.some((r) => /^Vänner$|Önska|Rapportera fel/.test(r)) && !/Namn, konto och mer/.test(p.txt), p.rows);
      ok("T-07 Profil has ONE Synlighet row and no privacy switches", p.link === 1 && p.sw === 0 && p.seg === 0, p);
      await shot(page, "du");
      await page.evaluate(() => document.querySelector('#sheet-body [data-pf="s"]').click()); await wait(page, 1200);
      await click(page, "#sheet-body .set-r-synl", 900);
      const i = { link: await vis(page, "#sheet-body .mn-vis-link"), seg: await vis(page, "#sheet-body .pn-vis-seg"), sos: await vis(page, "#sheet-body .sos-block"), optin: await vis(page, "#sheet-body .bd-optin") };
      ok("T-07 Inställningar › Integritet: ONE Synlighet row, no 2nd control, no SOS, no top-list switch", i.link === 1 && i.seg === 0 && i.sos === 0 && i.optin === 0, i);
      await shot(page, "integritet");
      await click(page, "#sheet-body .g-back", 500); await click(page, "#sheet-body .set-r-karta", 900);
      const k = { t: await title(page), map: await page.evaluate(() => [...document.querySelectorAll("#sheet-body .bm-seg, #sheet-body .bm-seg2, #sheet-body .bm-row, #sheet-body .sb-switch, #sheet-body .pl-switch, #sheet-body .bi-switch, #sheet-body .al-row")]
        .filter((e) => !e.closest(".pn-lang") && e.getClientRects().length).length),   // the language switch reuses the Kartstil classes
        lang: await vis(page, "#sheet-body .pn-lang") };
      ok("T-30 'Karta & dialekt' = 'Dialekt & språk' with no map layers (they live in Lager); Språk stays when it is on", k.t === "Dialekt & språk" && k.map === 0, k);
      await closeSheet(page);
    });

    // ---------- T-37 Topplistor + Meriter ----------
    if (PARTS.includes("top")) await step("top", async () => {
      // the row must be there in the SAME frame as the town sheet (nothing pops in later)
      const same = await page.evaluate(() => new Promise((res) => { document.getElementById("live-count").click();
        requestAnimationFrame(() => res(!!document.querySelector("#sheet-body .bd-town-top"))); }));
      ok("T-37 Ute nu has the 'Krogar ikväll' row in its first frame", same, same);
      await wait(page, 900); await click(page, "#sheet-body .bd-town-top", 1500);
      const t = await page.evaluate(() => { const b = document.getElementById("sheet-body"), v = (s) => [...b.querySelectorAll(s)].filter((e) => e.getClientRects().length).length;
        return { tabs: v(".tt-bar [role=tab]"), ev: v('.tt-bar [data-t="ev"], .tt-bar [data-t="pass"], .ev-box, .ps-toprow'), optin: v(".bd-optin"), list: !!b.querySelector("ol.toplist") }; });
      ok("T-37 Krogar ikväll: the bar list, no Event / Pass tab, no name switch", t.list && t.ev === 0 && t.optin === 0 && t.tabs <= 1, t);
      await shot(page, "krogar");
      await closeSheet(page);
      await page.evaluate(() => MERITER.openMine()); await wait(page, 1800);
      const m = await page.evaluate(() => ({ rows: [...document.querySelectorAll("#sheet-body .mer-prow")].map((e) => e.textContent.trim()) }));
      ok("T-37 Profil › Poäng: the group list names are buttons (meriter_board_k)", (await title(page)) === "Poäng" && m.rows.length >= 1 && calls.some((c) => c[0] === "meriter_board_k"), m);
      const n0 = calls.length;
      await click(page, "#sheet-body .mer-prow:not(.mine)", 1800);
      const pc = calls.slice(n0).filter((c) => c[0] === "person_profile");
      ok("T-37 a name in the group list opens the person page (person_profile with the member key)", pc.length >= 1 && pc[0][1] && pc[0][1].p_k === "k-oskar", { pc, t: await title(page) });
      await shot(page, "meriter-person");
      await closeSheet(page); await closeSheet(page);
    });

    // ---------- T-36 group page flags ----------
    if (PARTS.includes("group")) await step("group", async () => {
      await click(page, "#btn-groups", 1600);
      await page.evaluate(() => { const g = document.querySelector("#sheet-body .gitem:not(.gcard) .gmain, #sheet-body .gitem .gname"); if (g) g.click(); }); await wait(page, 1600);
      const g = await page.evaluate(() => { const w = document.querySelector("#sheet-body .gpg"); if (!w) return null;
        const views = {}; ["home", "plus", "info"].forEach((v) => { w.setAttribute("data-gv", v); views[v] = [...w.querySelectorAll(".cr-gi, .cer-gi, .jam-host")].filter((e) => e.getClientRects().length).length; });
        w.setAttribute("data-gv", "home"); return { views, ok: !!w.querySelector(".cr-gi, .cer-gi, .rnd-gi, .jam-host") }; });
      ok("T-36 Truppen / Ceremoni / Spotify Jam are hidden (Kvällens nota is back: R-67, the one money list) on the group page (flag, code kept)", g && Object.values(g.views).every((n) => n === 0), g);
      await shot(page, "group");
      await closeSheet(page);
    });

    // ---------- T-39 / T-32 Sök ----------
    if (PARTS.includes("sok")) await step("sok", async () => {
      const aria = await page.evaluate(() => document.getElementById("pn-search").getAttribute("aria-label"));
      await click(page, "#pn-search", 900);
      const s = await page.evaluate(() => { const c = document.getElementById("bs-cam"), p = document.getElementById("bs-panel"), tab = document.querySelector("#bs-panel [aria-selected=true]");
        return { cam: !!(c && !c.hidden && c.getClientRects().length), tab: tab && tab.getAttribute("data-bs-tab"), bottom: p ? Math.round(innerHeight - p.getBoundingClientRect().bottom) : null }; });
      ok("T-39 the rail Sök says 'Sök krog eller öl'", aria === "Sök krog eller öl", aria);
      ok("T-39 the camera shows on the Krogar tab too (empty field)", s.tab === "bars" && s.cam, s);
      ok("T-32 Sök is a large sheet (reaches the bottom)", s.bottom !== null && Math.abs(s.bottom) <= 1, s);
      await shot(page, "sok");
      await page.keyboard.press("Escape"); await wait(page, 500);
    });
    await ctx.close();
  } finally { await browser.close(); }
  console.log(`\n${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
