// pictures of the arenas on the real map (not a test). usage: node arena-map-pw.js <port>
const { chromium } = require("playwright"); const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js"); const fs = require("fs");
const PORT = process.argv[2], DIR = SP + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const HIT = [60.1512, 15.20877], TEG = [60.735, 14.98638];
const at = (h) => new Date(Date.now() + h * 3600e3).toISOString();
const E = (o) => Object.assign({ ends_at: null, url: null, source: "swehockey", is_mine: false, pending: false, km: 1.2, sport: "hockey", league: "HockeyTrean", tv: false, town: "Ludvika", bar_id: null, ticket_url: null, kind: "sport" }, o);
// what he had on 2 January: a match in Ludvika within 7 days, nothing known about Leksand (the match list is for the place where he is)
const EV = [E({ id: 21, title: "Ludvika HF – Björbo IF", starts_at: at(46), place: "Hitachi Arena", lat: HIT[0], lng: HIT[1], home: "Ludvika HF", away: "Björbo IF" })];
const EVL = [E({ id: 31, title: "Leksands IF – Vimmerby HC", starts_at: at(47.5), place: "Tegera Arena", town: "Leksand", league: "HockeyAllsvenskan", lat: TEG[0], lng: TEG[1], home: "Leksands IF", away: "Vimmerby HC" })];   // 4 January, as the arena's own page says
const SETS = (fs.existsSync(__dirname + "/arena-sets.json") ? JSON.parse(fs.readFileSync(__dirname + "/arena-sets.json", "utf8")) : null) || [
  { vp: [390, 844], name: "phone", style: "mb-dusk", q: "date=2027-01-02T20:30&wx=clear", views: [
    ["lud", HIT, 14, 0, 0, "z14"], ["lud", HIT, 16, 0, 0, "z16-flat"], ["lud", HIT, 17, 0, 0, "z17-flat"], ["lud", HIT, 16, 55, 0, "z16-3d"], ["lud", HIT, 17, 55, 30, "z17-3d"],
    ["lek", TEG, 14, 0, 0, "z14"], ["lek", TEG, 16, 0, 0, "z16-flat"], ["lek", TEG, 17, 0, 0, "z17-flat"], ["lek", TEG, 16, 55, 0, "z16-3d"], ["lek", TEG, 17, 55, 30, "z17-3d"]] },
  { vp: [1440, 900], name: "computer", style: "mb-dusk", q: "date=2027-01-02T20:30&wx=clear", views: [
    ["lud", HIT, 16, 0, 0, "z16-flat"], ["lud", HIT, 17, 55, 30, "z17-3d"], ["lek", TEG, 16, 0, 0, "z16-flat"], ["lek", TEG, 17, 55, 30, "z17-3d"]] }];
(async () => {
  if (!TOKEN) { console.log("SKIP"); process.exit(0); }
  const b = await chromium.launch(launchOpts([])), nc = b.newContext.bind(b); b.newContext = (o) => nc({ ...o, serviceWorkers: "block" });
  for (const S of SETS) {
    const { ctx, page } = await H.ctxFor(b, { width: S.vp[0], height: S.vp[1] }, { roofs: true, trees: true });
    await ctx.addInitScript((s) => { window.PN_DEV = true; try { localStorage.setItem("olnu.mapStyle", s); } catch (e) {} }, S.style);
    await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN }));
    await page.route(/rest\/v1\/rpc\/(events_near2|events_near)\b/, (r) => { let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {} const l = S.ev === "none" ? [] : Math.abs((b.p_lat || 60.15) - TEG[0]) < 0.3 ? EVL : EV; return /events_near2/.test(r.request().url()) ? J(r, { v: 1, server_time: new Date().toISOString(), events: l }) : J(r, l); });
    await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html"; const res = await fetch("http://127.0.0.1:" + PORT + p + u.search); r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } }); });
    await page.goto("https://tunela.github.io/Beer-map/?" + S.q);
    await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => {});
    await page.waitForTimeout(4000);
    for (const [town, ll, z, pitch, be, n] of S.views) {
      await page.evaluate(([l, q, p, be]) => { try { __map.closePopup(); } catch (e) {} __map.setView(l, q, { animate: false }); const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(p); g.setBearing(be || 0); }, [ll, z, pitch, be]);
      await page.waitForFunction(() => { const m = BASEMAP.mapbox().getMapboxMap(); return m.loaded() && m.areTilesLoaded(); }, null, { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(4200);
      await page.screenshot({ path: DIR + "arena-" + town + "-" + n + "-" + S.name + (S.tag ? "-" + S.tag : "") + ".png" });
      console.log(town, n, S.name, JSON.stringify(await page.evaluate(() => { const s = window.MAP3D ? MAP3D._stats() : {}; return { arenas: s.arenas, mbHas: s.mbHas, mbHid: s.mbHid, houses: s.houses, lm: s.lm, arena3d: window.ARENA3D ? ARENA3D._state() : null, lm3d: window.LANDMARKS3D ? LANDMARKS3D._state() : null, pins: [...document.querySelectorAll(".ap-pin")].map((e) => e.getAttribute("aria-label") + " | " + e.className) }; })).slice(0, 1500));
    }
    if (S.cost) for (const [nm, ll, z, pi] of [["lek z17 3D", TEG, 17, 55], ["lud z17 3D", HIT, 17, 55], ["lek z16 flat", TEG, 16, 0]]) {
      await page.evaluate(([l, z, p]) => { __map.setView(l, z, { animate: false }); const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(p); g.setBearing(0); }, [ll, z, pi]); await page.waitForTimeout(6000);
      console.log("COST", nm, JSON.stringify(await page.evaluate(async () => { const m = BASEMAP.mapbox().getMapboxMap(), gl = m.painter.context.gl, px = new Uint8Array(4); const run = (n) => new Promise((res) => { let k = 0, t0 = 0; const T = []; const step = () => { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); if (t0) T.push(t - t0); t0 = t; if (++k > n) { m.off("render", step); T.sort((a, b) => a - b); res(+T[T.length >> 1].toFixed(1)); } else m.triggerRepaint(); }; m.on("render", step); m.triggerRepaint(); setTimeout(() => res(-1), 60000); });
        const im = m.style.getLayer("olnu-arenas").implementation, R = im.render; let cpu = []; im.render = function () { const t = performance.now(); R.apply(this, arguments); cpu.push(performance.now() - t); }; const on = await run(24); cpu.sort((a, b) => a - b); const c = +cpu[cpu.length >> 1].toFixed(2); im.render = function () {}; const off = await run(24); im.render = R; return { frameWith: on, frameWithout: off, scriptMs: c, st: ARENA3D._state(), heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : 0 }; })));
    }
    if (S.probe) {   // why is the hall not drawn at zoom 14?
      const pic = async (n) => { await page.waitForTimeout(1800); await page.screenshot({ path: DIR + "probe-" + n + ".png", clip: { x: 95, y: 320, width: 200, height: 200 } }); };
      const st = () => page.evaluate(() => { const m = BASEMAP.mapbox().getMapboxMap(), im = m.style.getLayer("olnu-arenas"); if (!im) return { none: 1, names: m.style.order.length }; if (!window.__hook) { window.__hook = 1; const I = im.implementation, r = I.render; I.render = function (gl, M) { window.__n = (window.__n || 0) + 1; const d = gl.getParameter(gl.DEPTH_RANGE); window.__d = [m.getZoom(), d[0], d[1], gl.isEnabled(gl.DEPTH_TEST), gl.getParameter(gl.DEPTH_FUNC), gl.isEnabled(gl.STENCIL_TEST), gl.isEnabled(gl.SCISSOR_TEST), gl.getParameter(gl.FRAMEBUFFER_BINDING) ? 1 : 0]; r.apply(this, arguments); window.__e = gl.getError(); }; } m.triggerRepaint(); const o = m.style.order, i = o.findIndex((x) => /olnu-arenas/.test(x)); return { i, n: o.length, near: o.slice(Math.max(0, i - 3), i + 4), cam: m.getCamera ? JSON.stringify(m.getCamera()) : "", vis: m.style._layers ? 1 : 0 }; });
      for (const [nm, ll] of [["lud", HIT], ["lek", TEG]]) {
        await page.evaluate((l) => { __map.setView(l, 14, { animate: false }); const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(0); g.setBearing(0); }, ll); await page.waitForTimeout(4500); console.log("PROBE", nm, JSON.stringify(await st())); await pic(nm + "-a"); console.log("PROBE", nm, JSON.stringify(await page.evaluate(() => [window.__n, window.__d, window.__e])));
        await page.evaluate(() => { const m = BASEMAP.mapbox().getMapboxMap(); window.__clip = m.getLayer("olnu-arena-clip") ? 1 : 0; if (window.__clip) m.removeLayer("olnu-arena-clip"); }); await pic(nm + "-b-noclip");
        await page.evaluate(() => { const m = BASEMAP.mapbox().getMapboxMap(); try { m.setSlot("olnu-arenas", "top"); } catch (e) { window.__s = e.message; } }); await pic(nm + "-c-top");
        for (const z of [14.2, 14.4, 14.6, 15]) { await page.evaluate(([l, z]) => { __map.setView(l, z, { animate: false }); }, [ll, z]); await pic(nm + "-d-z" + z); }
        console.log("PROBE", nm, JSON.stringify(await page.evaluate(() => [window.__n, window.__d, window.__e, window.__s])));
      }
    }
    if (S.bisect) {   // which layer of the map hides the hall at zoom 14?
      const look = () => page.evaluate(() => new Promise((res) => { const m = BASEMAP.mapbox().getMapboxMap(), gl = m.painter.context.gl, c = m.getCanvas(); m.once("render", () => { const w = 80, px = new Uint8Array(w * w * 4); gl.readPixels(Math.round(c.width / 2 - w / 2), Math.round(c.height / 2 - w / 2), w, w, gl.RGBA, gl.UNSIGNED_BYTE, px); let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 2] > 170 && px[i + 1] > 110 && px[i] < 215) n++; res(n); }); m.triggerRepaint(); setTimeout(() => res(-1), 4000); }));
      await page.evaluate((l) => { __map.setView(l, 14, { animate: false }); const g = BASEMAP.mapbox().getMapboxMap(); g.setPitch(0); g.setBearing(0); }, TEG); await page.waitForTimeout(6000);
      console.log("BISECT start", await look());
      const types = await page.evaluate(() => { const m = BASEMAP.mapbox().getMapboxMap(), z = m.getZoom(), T = {}; m.style.order.forEach((f) => { const l = m.style._mergedLayers ? m.style._mergedLayers[f] : null; if (!l || f.indexOf("olnu-arenas") === 0) return; if (l.minzoom && z < l.minzoom) return; if (l.maxzoom && z >= l.maxzoom) return; if (l.visibility === "none") return; (T[l.type] = T[l.type] || []).push(f); }); window.__T = T; return Object.keys(T).map((k) => k + ":" + T[k].length); });
      console.log("BISECT types", types.join(" "));
      const set = (ids, v) => page.evaluate(([ids, v]) => { const m = BASEMAP.mapbox().getMapboxMap(); ids.forEach((f) => { const l = m.style._mergedLayers[f]; if (!l) return; if (v === "none") { l.__v = l.isHidden; l.isHidden = () => true; } else if (l.__v) { delete l.isHidden; l.__v = null; } }); }, [ids, v]);
      for (const k of types.map((x) => x.split(":")[0])) { const ids = await page.evaluate((k) => window.__T[k], k); await set(ids, "none"); await page.waitForTimeout(250); const n = await look(); console.log("BISECT without", k, n); if (n > 60) { await set(ids, "visible"); for (const id of ids) { await set([id], "none"); await page.waitForTimeout(120); const q = await look(); if (q > 60) console.log("BISECT CULPRIT", id.replace("\u001f", " of "), q, JSON.stringify(await page.evaluate((f) => { const l = BASEMAP.mapbox().getMapboxMap().style._mergedLayers[f]; return { type: l.type, min: l.minzoom, max: l.maxzoom, src: l.source, sl: l.sourceLayer, slot: l.slot }; }, id))); await set([id], "visible"); } } else await set(ids, "visible"); }
      await page.evaluate(() => { const m = BASEMAP.mapbox().getMapboxMap(); m.setCamera({ "camera-projection": "perspective" }); }); await page.waitForTimeout(600); console.log("BISECT perspective camera", await look());
      await page.evaluate(() => { const m = BASEMAP.mapbox().getMapboxMap(); m.setCamera({ "camera-projection": "orthographic" }); __map.setView([60.735, 14.98638], 14, { animate: false }); m.setPitch(50); }); await page.waitForTimeout(1500); console.log("BISECT pitch 50", await look());
    }
    if (S.dbg) console.log("DEBUG white block", JSON.stringify(await page.evaluate(() => { const m = BASEMAP.mapbox().getMapboxMap(), fr = m.style.getFragmentStyle("basemap"), o = {}; Object.keys(fr._layers).filter((i) => /build|underground|struct|clip|landuse|indoor/.test(i)).forEach((i) => { const l = fr._layers[i], k = { "fill-extrusion": "fill-extrusion-color", fill: "fill-color", building: "building-color" }[l.type]; let c = null; try { c = k ? fr.getPaintProperty(i, k) : null; } catch (e) {} o[i] = l.type + " z" + l.minzoom + " " + String(JSON.stringify(c)).slice(0, 160) + " " + String(JSON.stringify(l.filter || null)).slice(0, 200); }); return o; })).slice(0, 5000));
    if (S.sat) { await page.evaluate(() => { const m = BASEMAP.mapbox().getMapboxMap(); document.querySelectorAll("#app > *, body > *").forEach((e) => { if (!e.querySelector(".mapboxgl-map, .leaflet-container") && !e.classList.contains("leaflet-container")) e.style.visibility = "hidden"; }); m.setStyle("mapbox://styles/mapbox/satellite-v9"); m.setPitch(0); m.setBearing(0); }); await page.waitForTimeout(3000);
      for (const [n, ll] of [["lek", TEG], ["lud", HIT]]) { await page.evaluate((l) => { __map.setView(l, 18, { animate: false }); }, ll); await page.waitForTimeout(6000); await page.screenshot({ path: DIR + "sat-" + n + ".png" }); } }
    await ctx.close();
  }
  console.log("PASS pictures"); console.log("SUMMARY pass 1 fail 0"); await b.close(); process.exit(0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
