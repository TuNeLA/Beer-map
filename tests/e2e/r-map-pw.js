// r-map-pw.js — lane r-map (I-167): area colours on the sheet top (R-22), the skål chip beside the people number (R-30), people / bars
// signs (R-31), ONE door home: every way in 2 taps, a walk without a saved home (R-32), county names that never lie on each other (R-37).
// Real Mapbox when MAPBOX_TEST_TOKEN is set (CI: the pictures show the real map). Without it a STUB style, the SAME layers run.
// node r-map-pw.js <port>    pictures: tests/e2e/out/ui1-shots/r-map-*.png (this folder is in the CI artifact)
const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js");
const { chromium } = require("playwright");
const fs = require("fs");
const PORT = process.argv[2] || 8793, SHOTS = SP + "ui1-shots/";
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x !== undefined && !c ? " " + JSON.stringify(x).slice(0, 700) : "")); c ? pass++ : fail++; };
const J = (r, b, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(b) });
const STUB_TOKEN = "pk.mapstubmapstubmapstubmapstub.stub";
const STYLE = { version: 8, name: "stub", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#6a6790" } }] };
const LUD = [60.1505, 15.1872], GID = "11111111-2222-3333-4444-555555555555";
const LAN = [["01", 15], ["20", 12], ["14", 3], ["05", 4]];
const ZC = { v: 1, at: new Date().toISOString(), k: 3, total: 34, some: true, kommun: [{ c: "2085", n: 12, bar: "n3472634175" }, { c: "2061" }, { c: "2080", n: 4 }],
  lan: LAN.map(([c, n]) => ({ c, n })) };
const wait = (p, ms) => p.waitForTimeout(ms);
const shot = (p, n) => p.screenshot({ path: SHOTS + "r-map-" + n + ".png" }).catch((e) => console.log("no shot", n, e.message.slice(0, 80)));

async function open(b, o = {}) {
  const { ctx, page } = await H.ctxFor(b, o.vp || { width: 390, height: 844 }, { lang: o.lang, reduced: !!o.reduced, noSW: true });
  if (o.style) await ctx.addInitScript((s) => { try { localStorage.setItem("olnu.mapStyle", s); } catch (e) {} }, o.style);
  const net = { walk: [] };
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN || STUB_TOKEN }));
  await page.route(/rest\/v1\/rpc\/zone_counts/, (r) => J(r, ZC));
  await page.route(/rest\/v1\/rpc\/bold_flags_get/, (r) => J(r, { bold_hemlage: o.flag !== false, bold_krog: false, bold_skal_v2: false, bold_replay: false, bold_bump: false }));
  await page.route(/rest\/v1\/rpc\/drivers_for/, (r) => J(r, { v: 1, drivers: [{ name: "Lisa", k: "k1", is_me: false }] }));
  await page.route(/rest\/v1\/rpc\/friend_list/, (r) => J(r, { v: 1, people: [{ key: "k1", name: "Lisa", friend: true, groups: [{ id: GID, name: "Ludvika Lager" }] }], groups: [{ id: GID, name: "Ludvika Lager", n: 3 }] }));
  await page.route(/rest\/v1\/rpc\/walk_start/, (r) => { net.walk.push(JSON.parse(r.request().postData() || "{}"));
    net.mine = { id: 9, live: true, n: 1, watching: 0, started_at: new Date().toISOString(), ends_at: new Date(Date.now() + 72e5).toISOString() }; return J(r, net.mine); });
  await page.route(/rest\/v1\/rpc\/walk_poll/, (r) => J(r, { v: 1, now: new Date().toISOString(), mine: net.mine || null, watching: [] }));
  await page.route(/rest\/v1\/rpc\/walk_ping/, (r) => J(r, Object.assign({ ok: true }, net.mine)));
  if (!TOKEN) await page.route(/^https:\/\/(api|events)\.mapbox\.com\//, (r) => /\/styles\/v1\//.test(r.request().url()) ? J(r, STYLE) : r.fulfill({ status: 204, body: "" }));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
    const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    try { const res = await fetch("http://127.0.0.1:" + PORT + p + u.search);
      await r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } });
    } catch (e) { r.abort().catch(() => {}); }
  });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  const url = "https://tunela.github.io/Beer-map/";
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 }));
  await page.waitForFunction(() => window.GLBARS && GLBARS.on() && window.BASEMAP && BASEMAP.isMapbox(), null, { timeout: 45000 }).catch(() => console.log("GL not on"));
  await page.waitForFunction(() => window.ALIVE && window.__map && window.BOLD_HEM && window.BARS && BARS.byId("n3472634175") && window.PN && (PN.s.beers || []).length > 5, null, { timeout: 30000 }).catch(() => console.log("app late"));
  await wait(page, 5000);   // calm.js holds sheets in the first 4 s; the flags come with the first poll
  await page.evaluate(() => { window.BOLD.refresh(); __map.closePopup(); }); await wait(page, 900);
  return { ctx, page, net, errs };
}
const view = async (page, ll, z) => { await page.evaluate(([ll, z]) => __map.setView(ll, z, { animate: false }), [ll, z]); await wait(page, 900); };
const sheet = (page) => page.evaluate(() => { const s = document.getElementById("sheet"), h = s.querySelector(".sheet-head"), t = document.getElementById("sheet-title");
  return { open: !s.hidden, cls: [...s.classList].filter((c) => /^area-/.test(c)).join(), title: t.textContent.trim(), color: getComputedStyle(t).color, bg: getComputedStyle(h, "::before").backgroundImage.slice(0, 80), sub: (h.querySelector(".area-sub") || {}).textContent || "" }; });
const closeAll = async (page) => { for (let i = 0; i < 3; i++) { await page.evaluate(() => { const c = document.getElementById("sheet-close"); if (c && !document.getElementById("sheet").hidden) c.click(); if (document.getElementById("bh-ov")) BOLD_HEM.close(); }); await wait(page, 450); } };
const meet = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1.5;   // the tap box of the number is 3 px bigger than the drawing

(async () => {
  const b = await chromium.launch(launchOpts());
  try {
    let { ctx, page, net, errs } = await open(b);
    /* ---------- R-22: the sheet top ---------- */
    const api = (t, a, sub) => page.evaluate(([t, a, sub]) => { window.BOLD.api().openSheet(t, (body) => { body.textContent = "x"; if (a) window.DS.area(a, sub); }, { now: true }); }, [t, a, sub]);
    await page.evaluate(() => document.getElementById("btn-groups").click()); await wait(page, 1500);
    let s = await sheet(page); await shot(page, "22-grupper");
    ok(s.open && s.cls === "area-group" && /gradient/.test(s.bg), "R-22 Grupper has the green top", s);
    await closeAll(page);
    await page.evaluate(() => { const e = document.getElementById("btn-evs"); if (e) e.click(); }); await wait(page, 1800);
    s = await sheet(page); await shot(page, "22-event"); ok(s.open && s.cls === "area-event", "R-22 Event has the plum top", s); await closeAll(page);
    await page.evaluate(() => { const e = document.getElementById("pn-ikv2"); if (e) e.click(); }); await wait(page, 1500);
    s = await sheet(page); await shot(page, "22-min-kvall"); ok(s.open && s.cls === "area-me", "R-22 Min kväll has the teal top", s); await closeAll(page);
    await api("Ludvika Lager", "group", "3 av 4 är ute"); await wait(page, 700);
    s = await sheet(page); await shot(page, "22-area-sub"); ok(s.cls === "area-group" && s.sub === "3 av 4 är ute", "R-22 DS.area gives a sheet its colour and the line under the title", s);
    await api("Något annat"); await wait(page, 400);
    s = await sheet(page); ok(s.cls === "" && s.sub === "" && /none/.test(s.bg), "R-22 the next sheet does not keep the colour or the line", s);
    for (const a of ["event", "bar", "safe", "beer", "me", "game"]) { await api("Prov " + a, a, "Rad under rubriken"); await wait(page, 250); await page.screenshot({ path: SHOTS + "r-map-22-top-" + a + ".png", clip: { x: 0, y: 844 - 260, width: 390, height: 260 } }).catch(() => {}); }
    await closeAll(page);

    /* ---------- R-30: the skål chip and the people number at three zoom levels ---------- */
    for (const z of [14, 15.5, 17]) {
      await view(page, [60.15124, 15.18797], z);
      const r = await page.evaluate(() => { ALIVE._fresh(); ALIVE._run(); const c = document.querySelector(".al-skal .al-chip"), inLantern = Object.values(GLBARS._crowds()).some((g) => g.ids.includes("x-la-parma-ludvika")); if (!c) return { inLantern };
        c.getAnimations().forEach((a) => a.cancel());   // the clink tilts the box: measure it at rest
        const ct = __map.getContainer().getBoundingClientRect(), q = c.getBoundingClientRect(), id = ALIVE._state().anim.filter((x) => /^skal/.test(x))[0].slice(5), p = GLBARS._parts(id);
        return { id, chip: { l: q.left - ct.left, t: q.top - ct.top, r: q.right - ct.left, b: q.bottom - ct.top }, parts: p && p.parts }; });
      await page.evaluate(() => { ALIVE._fresh(); ALIVE.refresh(); }); await wait(page, 150); await shot(page, "30-z" + z);
      const pills = (r.parts || []).filter((x) => x.sel === ".pill"), hit = pills.filter((x) => meet(x, r.chip || {}));
      if (z === 14) ok(r.inLantern && !r.chip, "R-30 z 14: inside a town lantern there is no chip on its number or faces", r);
      else ok(r.chip && pills.length && !hit.length, "R-30 z " + z + ": the chip is beside the people number and the friends row, not on them", { r, hit });
    }
    const n0 = await page.evaluate(() => { ALIVE._fresh(); ALIVE._run(); return document.querySelectorAll(".al-skal").length; });
    await wait(page, 5600);
    const n1 = await page.evaluate(() => document.querySelectorAll(".al-skal").length);
    ok(n0 >= 1 && n1 === 0, "R-30 after 5 s the chip is gone", { n0, n1 });

    /* ---------- R-32: one door home ---------- */
    await view(page, LUD, 15);
    const door = await page.evaluate(() => { BOLD_HEM._door(); const d = document.getElementById("bh-door"); if (!d) return null; const r = d.getBoundingClientRect(), m = [];
      document.querySelectorAll(".topbar button, .ticker, #pn-ikv2, .hud-left .hx-chip, .pn-rail, .dock button, #btn-locate, #btn-attrib, #other-wrap").forEach((e) => { const q = e.getBoundingClientRect();
        if (q.width && getComputedStyle(e).visibility !== "hidden" && Math.min(q.right, r.right) - Math.max(q.left, r.left) > 0 && Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > 0) m.push(e.id || e.className); });
      const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { h: r.height, w: r.width, l: r.left, t: r.top, vis: !d.hidden, on: m, top: !!(t && d.contains(t)) }; });
    await shot(page, "32-door");
    ok(door && door.vis && door.h >= 44 && door.w >= 44 && !door.on.length && door.top, "R-32 the Hem button is on the map, 44 px, on nothing else", door);
    if (door) { await page.touchscreen.tap(door.l + door.w / 2, door.t + door.h / 2); await wait(page, 1500); }
    const ways = await page.evaluate(() => { const o = document.getElementById("bh-ov"); if (!o) return null;
      return { t: [...o.querySelectorAll(".bh-b, .bh-drv, .bh-112")].map((x) => x.textContent.trim()), 
        // I-170: the "Du är här" card keeps buttons that are hidden until they are needed (no box): only what is on screen counts
        small: [...o.querySelectorAll("button, a")].filter((x) => x.getClientRects().length && x.getBoundingClientRect().height < 44).map((x) => x.className + " " + Math.round(x.getBoundingClientRect().height)),
        hid: [...o.querySelectorAll("button, a")].filter((x) => !x.getClientRects().length).map((x) => x.className + (x.closest("[hidden]") ? " [hidden]" : " ?")), w: o.querySelector(".bh-box").scrollWidth - o.querySelector(".bh-box").clientWidth,
        here: !!o.querySelector(".bh-here"), before: o.querySelector(".bh-here") && !!(o.querySelector(".bh-here").compareDocumentPosition(o.querySelector(".bh-list")) & 4) }; });
    await shot(page, "32-hem-nu");
    const has = (re) => !!ways && ways.t.some((x) => re.test(x));
    ok(has(/Följ mig hem/) && has(/taxi/i) && has(/Hämta mig/) && has(/Lisa kör ikväll/) && has(/Fler sätt hem/) && has(/112/), "R-32 tap 1 opens Ta dig hem with every way home (tap 2)", ways);
    ok(ways && !ways.small.length && ways.hid.every((x) => /hidden/.test(x)) && ways.w <= 0 && ways.here && ways.before, "R-32 all targets are 44 px, no sideways scroll, the place for the 'Du är här' card is above the ways", ways);
    // the card of lane r-taxi: a stand-in takes the hook; it keeps its node when the screen is painted again
    const hook = await page.evaluate(async () => { BOLD_HEM.close(); const real = PN.pickup, got = []; PN.pickup = { into: (h, m) => { got.push([h.className, m]); const i = document.createElement("i"); i.id = "tst-pu"; h.appendChild(i); } };
      await new Promise((r) => setTimeout(r, 500)); BOLD_HEM.open({}); const a = document.getElementById("tst-pu"); dispatchEvent(new Event("offline")); const same = a && a === document.getElementById("tst-pu"); PN.pickup = real; BOLD_HEM.close(); return { got, same }; });
    ok(hook.got.length === 1 && hook.got[0][0] === "bh-here" && hook.got[0][1] === "taxi" && hook.same, "R-32 hook: PN.pickup.into(.bh-here, 'taxi') once; the card stays after a repaint", hook);
    await wait(page, 700);
    // "Ta dig hem" (#btn-taxi) = the same screen; the old sheet is behind "Fler sätt hem"
    await page.evaluate(() => document.getElementById("btn-taxi").click()); await wait(page, 700);
    const same = await page.evaluate(() => !!document.getElementById("bh-ov") && document.getElementById("sheet").hidden);
    ok(same, "R-32 'Ta dig hem' opens the same screen");
    await page.evaluate(() => { const m = document.querySelector("#bh-ov .bh-more"); if (m) m.click(); }); await wait(page, 1500);
    s = await sheet(page); await shot(page, "32-fler-satt"); ok(s.open && /Ta dig hem/.test(s.title) && s.cls === "area-safe" && !(await page.$("#bh-ov")), "R-32 'Fler sätt hem' opens the full sheet (more numbers, Uber, SOS), with the blue top", s);
    await closeAll(page);
    // the walk with no saved home
    await page.evaluate(() => { localStorage.removeItem("olnu.home"); BOLD_HEM.open({}); }); await wait(page, 800);
    await page.evaluate(() => document.querySelector("#bh-ov .bh-pri").click()); await wait(page, 1800);
    const w0 = await page.evaluate(() => { const c = document.querySelector("#sheet-body .hf-people input[data-k]"); if (c) c.click(); const g = document.querySelector("#sheet-body .hf-go"); return { people: !!c, go: !!g && !g.disabled, txt: document.getElementById("sheet-body").innerText }; });
    await shot(page, "32-walk-no-home");
    ok(w0.people && w0.go && /trycker på Hemma/.test(w0.txt) && /Sätt hemma-område/.test(w0.txt), "R-32 Följ mig hem can start without a saved home", w0);
    await page.evaluate(() => { const g = document.querySelector("#sheet-body .hf-go"); if (g) g.click(); }); await wait(page, 2500);
    const bn = await page.evaluate(() => { const x = document.getElementById("hf-banner"); return x && !x.hidden ? x.innerText.replace(/\n+/g, " | ") : null; });
    await shot(page, "32-walk-banner");
    ok(net.walk.length === 1 && net.walk[0].p_home_lat === null && net.walk[0].p_home_lng === null && net.walk[0].p_keys[0] === "k1", "R-32 walk_start goes out with no home", net.walk);
    ok(bn && /Tryck Hemma när du är framme/.test(bn) && /Hemma/.test(bn), "R-32 the banner says: tap Hemma when you are there", bn);
    ok(!errs.length, "no page error", errs);
    await ctx.close();

    /* ---------- R-37 + R-31: far out (own page: no walk banner, no sheet) ---------- */
    ({ ctx, page, errs } = await open(b));
    for (const [n, ll, z] of [["z5", [62.2, 16.0], 5], ["z5.6", [60.3, 15.4], 5.6], ["z8", [60.3, 15.3], 8]]) {
      await view(page, ll, z);
      await page.waitForFunction(() => ZONES._counts() && ZONES._geo().l && ZONES._geo().k, null, { timeout: 45000 }).catch(() => console.log("borders late"));
      await page.evaluate(() => { ZONES._place(); }); await wait(page, TOKEN ? 4000 : 1200);
      const r = await page.evaluate((z) => { const m = BASEMAP.mapbox().getMapboxMap(), src = z < 6.6 ? "olnu-zl-pt" : "olnu-zk-pt", fs = m.getSource(src)._data.features, out = [];
        const size = (id) => { const i = m.style.getImage(id) || (m.style.imageManager && m.style.imageManager.getImage && m.style.imageManager.getImage(id)); return i ? [i.data.width / 2, i.data.height / 2] : null; };
        const ui = ZONES._uiRects(); let hid = 0, noSize = 0;
        fs.forEach((f) => { const p = f.properties; if (p.hid) { hid++; return; } const wh = size(z < 5.2 && !p.q ? p.ci : p.img), q = m.project(f.geometry.coordinates); if (!wh) { noSize++; return; }
          if (q.x < -100 || q.y < -100 || q.x > innerWidth + 100 || q.y > innerHeight + 100) return;
          const w = wh[0], h = wh[1], a = p.an; out.push(a === "top" ? { l: q.x - w / 2, t: q.y + 10, r: q.x + w / 2, b: q.y + 10 + h } : a === "right" ? { l: q.x - 10 - w, t: q.y - h / 2, r: q.x - 10, b: q.y + h / 2 }
            : a === "left" ? { l: q.x + 10, t: q.y - h / 2, r: q.x + 10 + w, b: q.y + h / 2 } : { l: q.x - w / 2, t: q.y - 10 - h, r: q.x + w / 2, b: q.y - 10 }); });
        return { out, hid, noSize, ui: ui.length }; }, z);
      const over = []; r.out.forEach((x, i) => r.out.slice(i + 1).forEach((y) => { if (meet(x, y)) over.push([x, y]); }));
      await shot(page, "37-" + n);
      ok(r.out.length >= 2 && !r.noSize && !over.length, "R-37 " + n + ": " + r.out.length + " names shown, none on another", { over, hid: r.hid, noSize: r.noSize });
    }
    await view(page, [62.2, 16.0], 5); await wait(page, 1500);   // mapfade.js sets its ramps at most once per 1.2 s
    const op = await page.evaluate(() => { const m = BASEMAP.mapbox().getMapboxMap(), p = m.getPaintProperty("olnu-zl-lblq", "icon-opacity"), z = m.getZoom(), s = p.slice(3); let v = s[1];
      for (let i = 0; i < s.length; i += 2) { if (z >= s[i]) v = i + 2 < s.length && z < s[i + 2] ? s[i + 1] + (s[i + 3] - s[i + 1]) * (z - s[i]) / (s[i + 2] - s[i]) : s[i + 1]; } return { z, v, p: JSON.stringify(p) }; });
    ok(op.v > 0.95, "R-37 the quiet county names have full strength in the whole-Sweden view", op);
    await view(page, [59.3345, 18.063], 13); await wait(page, TOKEN ? 4000 : 800); await shot(page, "31-sthlm-z13");
    const cl = await page.evaluate(() => { const c = GLBARS._cl(); return { on: c.on, dots: c.dots }; }); ok(cl.on && cl.dots > 20, "R-31 bar clusters are on (picture: two pins, no mug)", cl);
    await view(page, LUD, 14); await wait(page, TOKEN ? 3000 : 300); await shot(page, "23-dusk-z14");
    await view(page, LUD, 16); await wait(page, TOKEN ? 3000 : 300); await shot(page, "23-dusk-z16");
    ok(!errs.length, "no page error (far out)", errs);
    await ctx.close();
    if (TOKEN) { ({ ctx, page } = await open(b, { style: "mb-night" })); await view(page, LUD, 14); await wait(page, 3000); await shot(page, "23-night-z14"); await view(page, [60.3, 15.3], 8); await wait(page, 3000); await shot(page, "23-night-z8"); await ctx.close(); }

    /* ---------- English + a small phone ---------- */
    ({ ctx, page } = await open(b, { lang: "en", vp: { width: 360, height: 640 } }));
    await page.evaluate(() => BOLD_HEM._door()); await shot(page, "32-door-360-en");
    await page.evaluate(() => BOLD_HEM.open({})); await wait(page, 1200); await shot(page, "32-hem-360-en");
    const en = await page.evaluate(() => { const o = document.getElementById("bh-ov"); return { t: o ? o.innerText : "", w: o ? o.querySelector(".bh-box").scrollWidth - o.querySelector(".bh-box").clientWidth : -1 }; });
    const sos = await page.evaluate(async () => { const b = document.querySelector("#bh-ov .bh-112"), box = document.querySelector("#bh-ov .bh-box"), add = document.createElement("div"); add.style.cssText = "flex:none;height:300px"; box.insertBefore(add, box.children[1]);   // as long as with the "Du är här" card
      box.scrollTop = 0; const r = b.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); const o = { long: box.scrollHeight > box.clientHeight, b: r.bottom, h: innerHeight, top: !!(t && b.contains(t)) }; add.remove(); return o; });
    ok(sos.long && sos.b <= sos.h && sos.top, "R-32 'Ring 112' stays on the screen when the list is long", sos);
    ok(/^Get home/.test(en.t) && /Pick me up/.test(en.t) && /More ways home/.test(en.t) && !/[åäö]/i.test(en.t.replace(/Ludvika\w*|gänget|Lägret/gi, "")) && en.w <= 0, "R-32 English at 360 px: all texts in English, no sideways scroll", en);
    await ctx.close();
    /* ---------- the flag off = as before ---------- */
    ({ ctx, page } = await open(b, { flag: false }));
    await page.evaluate(() => { BOLD_HEM._door(); document.getElementById("btn-taxi").click(); }); await wait(page, 1200);
    s = await sheet(page); const off = await page.evaluate(() => ({ door: !!document.querySelector("#bh-door:not([hidden])"), ov: !!document.getElementById("bh-ov") }));
    ok(!off.door && !off.ov && s.open && /Ta dig hem/.test(s.title), "flag off: no button on the map, 'Ta dig hem' is the old sheet", { off, s });
    await ctx.close();
  } catch (e) { fail++; console.log("FAIL exception " + (e.stack || e.message).slice(0, 600)); }
  await b.close();
  console.log(`r-map: ${pass} pass, ${fail} fail${TOKEN ? "" : " (stub map)"}`);
  process.exit(fail ? 1 : 0);
})();
