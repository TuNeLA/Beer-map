// mbx copy of zones-pw.js: a friend / me cluster is marked .cl-f on the marker (new .pn-cl markup)
// 🗺️ KARTZONER test: lazy borders, län / kommun layers, counts (mocked zone_counts), "några", top bar line, tap = zoom in,
// handover to bars at z ≥ 10.5, Mapbox loads = 1. Mocked server (d2-helpers) + the real Mapbox token origin (map3-lib).
// node zones-pw.js <port> [tag]   → zones-<tag>-*.png
const { chromium } = require("playwright");
const { H, TOKEN, launchOpts, closeCounted, SP } = require("./map3-lib.js");
const PORT = process.argv[2], TAG = process.argv[3] || "t";
const ZC = { v: 1, at: new Date().toISOString(), k: 3, total: 23, some: true,
  kommun: [{ c: "0180", n: 15 }, { c: "2061" }, { c: "2080" }, { c: "2085", n: 5, bar: "n3472634175" }, { c: "1480", n: 3 }],
  lan: [{ c: "01", n: 15, top: "0180" }, { c: "14", n: 3, top: "1480" }, { c: "20", n: 8, top: "2085" }] };
let fails = 0;
const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x !== undefined ? " " + JSON.stringify(x) : "")); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(launchOpts([]));
  const nc = b.newContext.bind(b); b.newContext = (o) => nc({ ...o, serviceWorkers: "block" });
  const { ctx, page } = await H.ctxFor(b, { width: 412, height: 915 }, {});
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem("m3")) { sessionStorage.setItem("m3", 1); localStorage.setItem("olnu.mapStyle", "mb-dusk"); } } catch (e) {} });
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ v: 1, mapbox_token: TOKEN }) }));
  const zc = []; let geoReq = [];
  await page.route(/rest\/v1\/rpc\/zone_counts/, (r) => { zc.push({ t: Date.now(), body: r.request().postData() }); r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(ZC) }); });
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
    const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    if (/\/zones\//.test(p)) geoReq.push({ p, t: Date.now() });
    const res = await fetch("http://127.0.0.1:" + PORT + p + u.search);
    r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } });
  });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.goto("https://tunela.github.io/Beer-map/");
  await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => console.log("mapbox not loaded"));
  await H.wait(page, 3000);
  ok(geoReq.length === 0, "no border file at boot (zoom 14)", geoReq.map((x) => x.p));
  ok(zc.length <= 1, "zone_counts at boot (zoom 14): at most one (fixM T-15: the top bar pill names the kommun at every zoom)", zc.length);
  const pill = () => page.evaluate(() => document.getElementById("live-count").textContent);
  const shot = (n) => page.screenshot({ path: SP + "zones-" + TAG + "-" + n + ".png" }).then(() => console.log("shot", SP + "zones-" + TAG + "-" + n + ".png"));
  const view = (ll, z) => page.evaluate(([ll, z]) => new Promise((res) => { __map.once("moveend", () => setTimeout(res, 50)); __map.setView(ll, z, { animate: false }); setTimeout(res, 3000); }), [ll, z]);
  const rendered = (layers) => page.evaluate((ls) => { const m = BASEMAP.mapbox().getMapboxMap(); return m.queryRenderedFeatures({ layers: ls.filter((l) => m.getLayer(l)) }).length; }, layers);

  // 1) whole Sweden (a1map I-11: z < 4.8 = the Nordic view with one country chip; the län chips are at 4.8–5.2)
  await view([62.6, 16.4], 5.0);
  await page.waitForFunction(() => ZONES._counts() && ZONES._geo().l && ZONES._geo().k, null, { timeout: 45000 }).catch(() => console.log("counts / borders late"));
  await H.wait(page, 1500);
  const g = await page.evaluate(() => ZONES._geo());
  ok(g.l && g.k, "borders loaded after zoom-out", g);
  ok(zc.length === 1, "one zone_counts call", zc.length);
  ok(/Sverige · 23 ute( ikväll)?$/.test(await pill()), "top bar Sverige", await pill());
  ok((await rendered(["olnu-zl-fill"])) >= 15, "län fills drawn", await rendered(["olnu-zl-fill"]));
  // suite: the busy labels are images drawn at run time; under load they are placed a few seconds after the fills. Poll ≤ 10 s (same rule).
  await page.waitForFunction(() => { const m = BASEMAP.mapbox().getMapboxMap(); const l = m.queryRenderedFeatures({ layers: ["olnu-zl-lblc", "olnu-zl-lblq"] }).map((f) => f.properties.l);
    return ["01", "14", "20"].every((c) => l.includes(c)) && l.length >= 6; }, null, { timeout: 10000 }).catch(() => {});
  const ll = await page.evaluate(() => { const m = BASEMAP.mapbox().getMapboxMap(); return m.queryRenderedFeatures({ layers: ["olnu-zl-lblc", "olnu-zl-lblq"] }).map((f) => f.properties.l); });
  // zonesfix: on a fail, say WHY a busy label is not drawn (source props, image, its sides vs the app UI boxes, the HUD on screen)
  const why = ["01", "14", "20"].every((c) => ll.includes(c)) ? null : await page.evaluate(() => {
    const m = BASEMAP.mapbox().getMapboxMap(), cv = m.getCanvas().getBoundingClientRect(), out = { z: +__map.getZoom().toFixed(2), labels: [] };
    const fs = m.querySourceFeatures("olnu-zl-pt").filter((f) => ["01", "14", "20"].includes(f.properties.l));
    const seen = {}; fs.forEach((f) => { const p = f.properties; if (seen[p.l]) return; seen[p.l] = 1; const q = m.project(f.geometry.coordinates);
      out.labels.push({ l: p.l, an: p.an, hid: p.hid, ci: p.ci, hasCi: !!p.ci && m.hasImage(p.ci), q: [Math.round(q.x), Math.round(q.y)] }); });
    out.ui = (ZONES._uiRects() || []).map((r) => [r.l, r.t, r.r, r.b].map(Math.round));
    out.hud = [...document.querySelectorAll(".topbar, .ticker, .hud-left > *, .pn-rail, #btn-more, #btn-heat, #btn-ghostpins, #btn-taxi, #btn-evs, #btn-locate, #btn-attrib, #other-wrap, .dock, #chaos, #rally")]
      .filter((e) => !e.hidden && e.getBoundingClientRect().width).map((e) => { const r = e.getBoundingClientRect(); return (e.id || e.className.split(" ")[0]) + ":" + [r.left - cv.left, r.top - cv.top, r.right - cv.left, r.bottom - cv.top].map(Math.round).join(","); });
    out.pins = document.querySelectorAll(".leaflet-mypins-pane .mp-pin, .leaflet-invites-pane .leaflet-marker-icon > *, .leaflet-frdots-pane .nm-fd").length;
    out.canvas = [Math.round(cv.width), Math.round(cv.height)];
    const o1 = out.labels.find((x) => x.l === "01");   // what GL draws where the Stockholm chip should be (any layer)
    if (o1) out.near01 = [...new Set(m.queryRenderedFeatures([[o1.q[0] - 90, o1.q[1] - 70], [o1.q[0] + 90, o1.q[1] + 70]]).map((f) => (f.layer && f.layer.id || f.sourceLayer || f.source || "?") + (f.properties && f.properties.l ? ":" + f.properties.l : "")))];
    return out; });
  // zonesfix: is it stuck, or late? the same query after a repaint + 1 s, and after a 1 px move and back
  const again = why ? await page.evaluate(async () => { const m = BASEMAP.mapbox().getMapboxMap(), q = () => m.queryRenderedFeatures({ layers: ["olnu-zl-lblc", "olnu-zl-lblq"] }).map((f) => f.properties.l).includes("01");
    const r = {}; m.triggerRepaint(); await new Promise((z) => setTimeout(z, 1000)); r.afterRepaint = q();
    __map.panBy([1, 0], { animate: false }); await new Promise((z) => setTimeout(z, 600)); __map.panBy([-1, 0], { animate: false }); await new Promise((z) => setTimeout(z, 1000)); r.afterMove = q(); return r; }) : null;
  if (why) why.again = again;
  ok(["01", "14", "20"].every((c) => ll.includes(c)) && ll.length >= 6, "län labels: all busy ones + some quiet names", why ? { ll, why } : ll);
  const st = await page.evaluate(() => { const m = BASEMAP.mapbox().getMapboxMap(); return [1, 14, 20, 25].map((id) => (m.getFeatureState({ source: "olnu-zl", id }) || {}).lv); });
  ok(st[0] === 3 && st[1] === 2 && st[2] === 2 && st[3] === 0, "län levels Stockholm 15=3, VG 3=2, Dalarna 8=2, Norrbotten 0", st);
  // zonesfix (CI red ~1 in 3 runs: "län labels" without the busy Stockholm chip). The diagnosis (near01 in the fail output): GL
  // bar markers of the people in Ludvika drawn next to it at the whole-Sweden zoom: a town lantern (olnu-bar-crowd), or with that
  // gone the full pill + its name (olnu-bar-full / -lbl). They sit over the zone labels and block them. The app makes no people
  // bars below Leaflet 11 (HOT_ZOOM) and the zones view owns the map below 10.5, so these were left over from a town zoom.
  // Forced here: the app's people bars built as at zoom 14, then the GL pass at the real zoom 5. No bar marker may be drawn.
  await page.waitForFunction(() => window.PN && PN.s && PN.s.beers && PN.s.beers.length > 0, null, { timeout: 15000 }).catch(() => {});
  const lt = await page.evaluate(async () => {
    const m = BASEMAP.mapbox().getMapboxMap(), idle = () => new Promise((r) => { const t = setTimeout(r, 4000); m.once("idle", () => { clearTimeout(t); r(); }); m.triggerRepaint(); });
    const BAR = ["olnu-bar-full", "olnu-bar-fri", "olnu-bar-lbl", "olnu-bar-crowd"].filter((l) => m.getLayer(l));
    // 19 Nov (flake gate, 2 runs in a row: setup src 0): the GeoJSON worker can be later than 2 idles on a busy runner. Up to
    // 3 rounds until the source holds the bars; the checks below run on the same state as before.
    let src = 0;
    for (let k = 0; k < 3 && !src; k++) {
      const gz = __map.getZoom; __map.getZoom = () => 14; try { PN.render(); } finally { __map.getZoom = gz; }   // people bars of a town zoom, still in the list
      GLBARS.sync(); await idle(); await new Promise((r) => setTimeout(r, 800 + 700 * k)); await idle();
      src = ((m.getSource("olnu-bars")._data || {}).features || []).filter((f) => f.properties.t === 1 || f.properties.t === 3).length;   // the app's data. Since 1 January no layer of this source is drawn in the far view (the food icons got a minzoom), so the map does not even load its tiles
    }
    const out = { z: +__map.getZoom().toFixed(2), src, tile: m.querySourceFeatures("olnu-bars").length, drawn: m.queryRenderedFeatures({ layers: BAR }).map((f) => f.layer.id), l: m.queryRenderedFeatures({ layers: ["olnu-zl-lblc", "olnu-zl-lblq"] }).map((f) => f.properties.l) };
    PN.render(); GLBARS.sync(); await idle();   // back to the real state of zoom 5
    return out;
  });
  ok(lt.src > 0, "setup: the GL bar source holds people pills / lanterns at the whole-Sweden zoom (left over from a town zoom)", lt);
  ok(lt.drawn.length === 0 && lt.tile === 0, "zones view (whole Sweden): no bar pill, name or town lantern is drawn over the zone labels, and no icon of the street view is loaded", lt);
  ok(lt.l.includes("01"), "zones view: the busy Stockholm chip is drawn even with people bars left over from a town zoom", lt);
  await shot("sverige");
  // 2) Dalarna (län level)
  await view([60.75, 14.9], 6.2); await H.wait(page, 1500);
  ok(/Dalarna · 8 ute( ikväll)?$/.test(await pill()), "top bar Dalarna", await pill());
  const cl = await page.evaluate(() => { const v = [...document.querySelectorAll(".olnu-cl")].filter((e) => e.offsetParent); return { shown: v.length, stranger: v.filter((e) => !e.querySelector(".pf,.pm") && !e.classList.contains("cl-f")).length, all: document.querySelectorAll(".olnu-cl").length }; });
  ok(cl.stranger === 0 && cl.all > 0, "zones on: stranger count circles hidden, friends / me kept", cl);
  await shot("dalarna");
  // 3) kommun level at Ludvika
  await view([60.2, 15.15], 8.2); await H.wait(page, 2500);
  ok(/Ludvika · 5 ute( ikväll)?$/.test(await pill()), "top bar Ludvika", await pill());
  const kl = await rendered(["olnu-zk-lbl"]);
  ok(kl >= 2, "kommun labels (Ludvika + some)", kl);
  ok((await rendered(["olnu-zl-lbl", "olnu-zl-lblq"])) === 0, "län labels gone at kommun level");
  const wide = await page.evaluate(() => { const e = document.getElementById("live-count"); return e.scrollWidth <= e.clientWidth + 1; });
  ok(wide, "top bar line fits (no ellipsis) for Ludvika");
  await shot("ludvika-z8");
  await view([60.135, 15.42], 8.2); await H.wait(page, 1200);
  ok(/Smedjebacken · några( ute)?( ikväll)?$/.test(await pill()), "några (1–2) shown as words", await pill());
  // 4) handover: z 11 = zones invisible; fixM T-15: the top bar keeps ONE meaning: the kommun under the centre + its count
  await view([60.15, 15.187], 11); await H.wait(page, 2500);
  ok(/^Ludvika · (\d+|några)( ute)?( ikväll)?$|^Ludvika · lugnt/.test((await pill()).replace(/\u00a0/g, " ").trim()), "zoomed in: the pill still names the kommun (no world counter)", await pill());
  const cl11 = await page.evaluate(() => [...document.querySelectorAll(".olnu-cl")].filter((e) => e.offsetParent).length);
  ok(cl11 > 0 && !(await page.evaluate(() => document.documentElement.hasAttribute("data-zones"))), "z11: count circles back", cl11);
  ok((await rendered(["olnu-zk-fill", "olnu-zk-lbl", "olnu-zl-fill"])) === 0, "no zone layers at z11");
  await view([60.15, 15.187], 10); await H.wait(page, 2000);
  await shot("handover-z10");
  // 5) tap a län = zoom to it; tap a kommun = zoom in
  await view([62.6, 16.4], 4.4); await H.wait(page, 1500);
  const pt = await page.evaluate(() => { const p = __map.latLngToContainerPoint([61.7, 13.3]); return { x: p.x, y: p.y }; });
  const settle = () => page.evaluate(() => new Promise((res) => { let t = setTimeout(res, 8000); __map.once("moveend", () => { clearTimeout(t); setTimeout(res, 600); }); }));
  let st1 = settle(); await page.mouse.click(pt.x, pt.y); await st1;
  const z1 = await page.evaluate(() => ({ z: __map.getZoom(), c: __map.getCenter(), last: ZONES.stats.lastTap }));
  ok(z1.z >= 6.6 && z1.last === "Dalarna", "tap Dalarna → kommun level", z1);
  // a point in Ludvika kommun, at least 60 px from the town (its people pins / 📍 chip are DOM and take the tap)
  const pt2 = await page.evaluate(() => { const t = __map.latLngToContainerPoint([60.15, 15.19]);
    for (let la = 60.0; la <= 60.42; la += 0.03) for (let ln = 14.15; ln <= 15.25; ln += 0.05) { const z = ZONES._zoneAt(la, ln), p = __map.latLngToContainerPoint([la, ln]);
      if (z.k === "Ludvika" && Math.hypot(p.x - t.x, p.y - t.y) > 60 && p.y > 330 && p.y < 1300 / 2 + 300) return { x: p.x, y: p.y, la, ln }; } return null; });
  console.log("tap point", JSON.stringify(pt2));
  // CI (2026-11-08): right after the fly-in GL may not have drawn the kommun fill at the tap yet; the app then finds the
  // kommun in JS (zones.js tapZone → zoneAt). Log which way it went; both must zoom in.
  const glHit = (p) => page.evaluate((p) => { const m = BASEMAP.mapbox().getMapboxMap(); const q = m.project([p.ln, p.la]); return m.queryRenderedFeatures([q.x, q.y], { layers: ["olnu-zk-fill"] }).length; }, p);
  console.log("GL kommun fill at the tap point before the tap:", await glHit(pt2));
  // how far the tap gets: map preclick events (__pc), zones.js onPreclick calls (pre), last skip reason (skip), what is under the finger
  await page.evaluate(() => { window.__pc = 0; if (!window.__pcOn) { window.__pcOn = 1; __map.on("preclick", () => window.__pc++); } });
  const under = await page.evaluate((p) => { const out = []; for (let e = document.elementFromPoint(p.x, p.y); e && out.length < 5; e = e.parentElement) out.push(e.tagName + "." + String(e.className).slice(0, 40) + (e.id ? "#" + e.id : "") + (e.children.length ? "" : " '" + (e.textContent || "").slice(0, 30) + "'")); return out.join(" < "); }, pt2);
  const pre0 = await page.evaluate(() => ZONES.stats.pre || 0);
  st1 = settle(); await page.mouse.click(pt2.x, pt2.y); await st1;
  const z2 = await page.evaluate((pre0) => ({ z: __map.getZoom(), last: ZONES.stats.lastTap, js: ZONES.stats.tapJs || 0, pc: window.__pc, pre: (ZONES.stats.pre || 0) - pre0, skip: ZONES.stats.skip || null }), pre0);
  z2.under = under;
  ok(z2.z > z1.z + 0.5 && z2.last === "Ludvika", "tap Ludvika → zoom in", z2);
  await shot("tap-ludvika");
  // same tap when GL has drawn nothing there (forced): the JS border lookup still zooms into Ludvika
  await view([z1.c.lat, z1.c.lng], z1.z); await H.wait(page, 800);
  await page.waitForFunction(() => { const m = BASEMAP.mapbox().getMapboxMap(); return !m.isMoving() && m.areTilesLoaded(); }, null, { timeout: 15000 }).catch(() => {});   // a tap on a map that still moves stops the map, it does not choose
  const pt3 = await page.evaluate((p) => { const q = __map.latLngToContainerPoint([p.la, p.ln]); return { x: q.x, y: q.y }; }, pt2);
  await page.evaluate(() => { const m = BASEMAP.mapbox().getMapboxMap(), q = m.queryRenderedFeatures;
    m.queryRenderedFeatures = function (a, o) { if (o && o.layers && o.layers.indexOf("olnu-zk-fill") >= 0 && Array.isArray(a)) { m.queryRenderedFeatures = q; return []; } return q.apply(this, arguments); }; });
  const js0 = await page.evaluate(() => ZONES.stats.tapJs || 0);
  st1 = settle(); await page.mouse.click(pt3.x, pt3.y); await st1;
  const z3 = await page.evaluate((pre0) => ({ z: __map.getZoom(), last: ZONES.stats.lastTap, js: ZONES.stats.tapJs || 0, pc: window.__pc, pre: (ZONES.stats.pre || 0) - pre0, skip: ZONES.stats.skip || null }), pre0);
  ok(z3.z > z1.z + 0.5 && z3.last === "Ludvika" && z3.js === js0 + 1, "kommun not drawn yet at the tap → still zooms into Ludvika (JS lookup)", z3);
  // 6) counts are cached: moving around within 60 s asks no more; hidden = no ask
  const n0 = zc.length;
  await view([59.33, 18.06], 8); await view([57.7, 11.97], 8); await H.wait(page, 1000);
  const gaps = zc.slice(1).map((x, i) => x.t - zc[i].t);
  // the rule is about the asks of js/zones.js. The test server knows no bundle, so a number that the poll plan asks ahead (app-net.js planStart, in the bundle of each poll) comes here as a call of its own: after 2 minutes of test a third call 33 s later (red on a slow machine)
  const asks = await page.evaluate(() => ZONES.stats.asks), sec = Math.round((Date.now() - zc[0].t) / 1000);
  ok(asks <= 1 + Math.floor(sec / 55), "zone_counts at most once per 60 s (shared cache)", { asks, sec, calls: zc.length, gapsS: gaps.map((g) => Math.round(g / 1000)) });
  await view([59.33, 18.06], 8.4); await H.wait(page, 1500); await shot("stockholm-z8");
  const sz = await page.evaluate(() => performance.getEntriesByType("resource").filter((e) => /\/zones\//.test(e.name)).map((e) => ({ n: e.name.split("/").pop(), kb: Math.round((e.encodedBodySize || e.transferSize) / 1024) })));
  console.log("border files", JSON.stringify(sz), "gzip on GitHub Pages ≈ 51 + 13 KB");
  const credit = await page.evaluate(() => (document.querySelector("#attrib-pop .zn-credit") || {}).textContent || "");
  ok(/SCB/.test(credit), "SCB credit in ⓘ", credit);
  ok(!errs.length, "no page errors", errs.slice(0, 3));
  console.log("loads", await closeCounted(ctx, page, "zones-" + TAG));
  await b.close();
  console.log(fails ? "FAILS " + fails : "ALL PASS");
})();
