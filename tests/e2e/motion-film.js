// motion-film.js — film strips and numbers for lane motion (1 Jan 2027). Not a test. usage: node motion-film.js <out dir> <label>:<docs dir> ... [-- scenes]
// Runs the SAME steps on each docs dir (old, new). The clock of the map library and every CSS animation are set by hand: frame t = exactly t ms.
// Real map when MAPBOX_TEST_TOKEN is set, else the stub style (houses, bars and faces are ours and are drawn).
const E2E = process.env.E2E || "/home/claude/lanes/motion/tests/e2e";
const { H, TOKEN, launchOpts } = require(E2E + "/map3-lib.js"); const { chromium } = require(require.resolve("playwright", { paths: [E2E] }));
const fs = require("fs"), path = require("path");
const OUT = process.argv[2], rest = process.argv.slice(3), cut = rest.indexOf("--"), ROOTS = (cut < 0 ? rest : rest.slice(0, cut)).map((x) => x.split(":")), ONLY = cut < 0 ? null : rest.slice(cut + 1);
fs.mkdirSync(OUT, { recursive: true });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".wasm": "application/wasm", ".glb": "model/gltf-binary" };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const STYLE = { version: 8, name: "stub", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#6a6790" } }] };
const PIT = [60.14997, 15.18679], GREK = [60.15205, 15.18059], ago = (m) => new Date(Date.now() - m * 60e3).toISOString();
let nid = 7000; const P = (ll, o = {}) => ({ id: nid++, lat: ll[0], lng: ll[1], beer_count: o.n || 1, precise: true, created_at: ago(o.m || 30), is_mine: !!o.mine, friend_name: o.f || null, skal_count: 0, i_skaled: false, shot_count: 0 });
// a garden party: 5 friends within 90 m (one bubble when zoomed out) + others in the town
const GARDEN = [60.1446, 15.1958];
const scene = () => { nid = 7000; return [P([GARDEN[0], GARDEN[1]], { f: "Ida", n: 2 }), P([GARDEN[0] + 0.0011, GARDEN[1] + 0.0020], { f: "Oskar", n: 3 }), P([GARDEN[0] - 0.0010, GARDEN[1] + 0.0021], { f: "Lisa" }), P([GARDEN[0] + 0.0010, GARDEN[1] - 0.0021], { f: "Kalle", n: 2 }), P([GARDEN[0] - 0.0011, GARDEN[1] - 0.0019], { f: "Maja" }),
  P([60.1561, 15.1812], { f: "Robban", n: 2 }), P([60.1545, 15.1966]), P([60.1500, 15.2110]), P([60.1400, 15.1830])]; };
async function open(b, root, o = {}) {
  const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { checkin: true });
  await ctx.setGeolocation({ latitude: PIT[0], longitude: PIT[1] });
  await ctx.addInitScript(() => { try { localStorage.setItem("olnu.map.ute", "0"); localStorage.setItem("olnu.mapStyle", "mb-dusk"); } catch (e) {}
    const st = window.setTimeout; window.setTimeout = function (f, ms, ...a) { return st.call(window, f, window.__hold && (ms === 540 || ms === 3000) ? 1e6 : ms, ...a); }; });   // __hold: the number of ÖL! stays on the screen while we take pictures
  await page.route(/rest\/v1\/rpc\/live_beers/, (r) => J(r, scene())); await page.route(/rest\/v1\/rpc\/(live_others|heat_points)/, (r) => J(r, []));
  await page.route(/rest\/v1\/rpc\/live_checkins/, (r) => J(r, [{ bar_id: "n3472634175", bar_name: "Pitchers", lat: PIT[0], lng: PIT[1], name: "Anton", is_mine: true, is_friend: false, created_at: ago(20) }]));
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN || "pk.mapstubmapstubmapstubmapstub.stub" }));
  await page.route(/rest\/v1\/rpc\/post_beer_v2/, async (r) => { let q = {}; try { q = JSON.parse(r.request().postData() || "{}"); } catch (e) {} await new Promise((z) => { o.go = z; if (!o.wait) z(); });
    return J(r, { accepted: true, beer_count: 2, drinks: 2, lat: q.p_lat, lng: q.p_lng, precise: true, expires_at: new Date(Date.now() + 6 * 3600e3).toISOString(), wait_seconds: 0, undo_until: new Date(Date.now() + 120000).toISOString() }); });
  if (!TOKEN) await page.route(/^https:\/\/(api|events)\.mapbox\.com\//, (r) => /\/styles\/v1\//.test(r.request().url()) ? J(r, STYLE) : r.fulfill({ status: 204, body: "" }));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, (r) => { let p = new URL(r.request().url()).pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html"; const f = path.join(root, decodeURIComponent(p));
    return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ status: 200, body: fs.readFileSync(f), headers: { "content-type": MIME[path.extname(f)] || "application/octet-stream" } }) : r.fulfill({ status: 404, body: "" }); });
  await page.goto("https://tunela.github.io/Beer-map/", { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForFunction(() => window.GLBARS && GLBARS.on() && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 60000 }).catch(() => console.log("GL not on"));
  await page.addStyleTag({ content: "#toasts,.pn-kaos,#install-banner{display:none !important}" });
  await page.waitForFunction(() => window.PN && PN.s && PN.s.beers && PN.s.beers.length >= 1 && window.__pnCalm === true && !document.getElementById("pn-splash") && performance.now() > 6000, null, { timeout: 30000, polling: 100 }).catch(() => console.log("start late"));
  await page.evaluate(() => { window.gm = () => BASEMAP.mapbox().getMapboxMap(); });
  return { ctx, page, o };
}
async function view(page, ll, z) {
  await page.evaluate(([l, q]) => { mapboxgl.restoreNow(); __map.closePopup(); __map.setView(l, q, { animate: false }); }, [ll, z]);
  await page.waitForTimeout(600); await page.waitForFunction(() => { const g = gm(); return g.areTilesLoaded() && !g.isMoving(); }, null, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(1500);
}
const freeze = () => { window.__T = performance.now(); mapboxgl.setNow(__T); document.getAnimations().forEach((a) => { try { a.pause(); a.__t0 = a.currentTime; } catch (e) {} }); };
const step = async (t) => { const fr = (n) => new Promise((r) => { (function f() { n-- > 0 ? requestAnimationFrame(f) : r(); })(); });
  document.getAnimations().forEach((a) => { try { a.pause(); a.currentTime = (a.__t0 || 0) + t; } catch (e) {} }); mapboxgl.setNow(__T + t); gm().triggerRepaint(); await fr(5); document.getAnimations().forEach((a) => { try { if (a.playState !== "paused") { a.pause(); a.currentTime = (a.__t0 || 0) + t; } } catch (e) {} }); await fr(1); };
// CLIP=1: one picture per 1/60 s (for a slow-motion clip) in place of the 6 frames
const dense = (ts) => process.env.CLIP ? Array.from({ length: Math.ceil(ts[ts.length - 1] / 16.667) + 1 }, (_, i) => Math.round(i * 16.667)) : ts;
async function film(page, label, name, times, start, arg) { times = dense(times);
  await page.evaluate(freeze); await page.evaluate(([fn, a]) => { (0, eval)("(" + fn + ")")(a); const t0 = performance.now();   // each animation that starts now is stopped at 0 ms
    return new Promise((r) => { (function f() { document.getAnimations().forEach((x) => { if (x.__t0 == null) { x.__t0 = 0; try { x.pause(); x.currentTime = 0; } catch (e) {} } }); performance.now() - t0 < 400 ? requestAnimationFrame(f) : r(); })(); }); }, [start.toString(), arg]);
  for (const t of times) { await page.evaluate(step, t); await page.screenshot({ path: OUT + "/" + name + "-" + label + "-" + String(t).padStart(4, "0") + ".png" }); }
  await page.evaluate(() => { mapboxgl.restoreNow(); document.getAnimations().forEach((a) => { try { a.play(); } catch (e) {} }); });
}
const SCENES = {
  bar: async (o, L) => { await view(o.page, GREK, 15); await film(o.page, L, "bar", [0, 50, 110, 200, 300, 450], () => PN.openBarById("n3472634175", 0)); await o.page.evaluate(() => __map.closePopup()); await o.page.waitForTimeout(600); },
  tapbar: async (o, L) => { const PARMA = [60.15124, 15.18797]; await view(o.page, [PARMA[0] + 0.0016, PARMA[1]], 16); const at = await o.page.evaluate((p) => { const q = __map.latLngToContainerPoint(p); return { x: q.x, y: q.y }; }, PARMA);
    await o.page.evaluate(() => { window.__once = () => { window.__po = 1; }; __map.on("popupopen", __once); }); await film(o.page, L, "tapbar", [0, 50, 110, 200, 300, 450], (q) => { const e = document.elementFromPoint(q.x, q.y); for (const t of ["mousedown", "mouseup", "click"]) e.dispatchEvent(new MouseEvent(t, { bubbles: true, clientX: q.x, clientY: q.y, view: window })); }, at);
    await o.page.evaluate(() => __map.closePopup()); await o.page.waitForTimeout(600); },
  cluster: async (o, L) => { await view(o.page, [GARDEN[0] + 0.0012, GARDEN[1] - 0.0012], 14); await film(o.page, L, "cluster", [0, 80, 160, 260, 400, 560, 800], () => { let c = null; __map.eachLayer((l) => { if (l._kids && l.zoomToBounds && l.getChildCount && l.getChildCount() >= 4) c = l; }); window.__cl = !!c; if (c) c.zoomToBounds({ padding: [40, 40] }); });
    console.log(L, "cluster", await o.page.evaluate(() => [window.__cl, __map.getZoom()])); },
  fly: async (o, L) => { await view(o.page, PIT, 15); await film(o.page, L, "fly", [0, 150, 300, 500, 800, 1200], (ll) => PN.flyTo(ll[0], ll[1], 16, null), [PIT[0] + 0.0165, PIT[1] + 0.004]); },
  press: async (o, L) => { const pg = o.page; o.o.wait = 1; await view(pg, PIT, 16); await pg.evaluate(() => { window.__hold = true; }); await pg.evaluate(freeze);
    await pg.evaluate(() => { document.getElementById("btn-beer").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1 })); }); const sh = async (t, n) => { await pg.evaluate(step, t); await pg.screenshot({ path: OUT + "/press-" + L + "-" + n + ".png" }); }; await sh(0, "0000"); await sh(100, "0100");
    await pg.evaluate(() => { const b = document.getElementById("btn-beer"); document.getAnimations().forEach((a) => { a.__t0 = (a.currentTime || 0); }); b.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1 })); b.click(); }); for (const t of dense([70, 160, 260, 400])) await sh(t, String(100 + t).padStart(4, "0")); o.o.wait = 0; if (o.o.go) o.o.go(); await pg.evaluate(() => { window.__hold = false; mapboxgl.restoreNow(); }); },
  beer: async (o, L) => { const pg = o.page; await view(pg, [PIT[0] + 0.0009, PIT[1] - 0.0006], 16.4); o.o.wait = 1; await pg.evaluate(() => { window.__hold = true; document.getElementById("btn-beer").click(); }); await pg.waitForTimeout(500);   // the number is up, the answer of the server comes now
    await pg.evaluate(freeze); await pg.screenshot({ path: OUT + "/beer-" + L + "-0000.png" }); o.o.wait = 0; await pg.evaluate(() => { new MutationObserver(() => { [...document.querySelectorAll("body > *")].forEach((e) => { if (e.id !== "map" && /Vilken öl\?|Vem är du ute med\?/.test(e.textContent || "") && e.children.length && !e.querySelector("#btn-beer")) e.style.visibility = "hidden"; }); }).observe(document.body, { childList: true, subtree: true, characterData: true }); }); o.o.go(); await pg.waitForTimeout(700); for (const t of dense([16, 120, 240, 400, 700]).filter((t) => t)) { await pg.evaluate(step, t); await pg.screenshot({ path: OUT + "/beer-" + L + "-" + String(t).padStart(4, "0") + ".png" }); }
    await pg.evaluate(() => { window.__hold = false; mapboxgl.restoreNow(); }); },
  round: async (o, L) => { const pg = o.page; await view(pg, PIT, 16); await pg.evaluate(() => { const b = document.querySelectorAll(".pn-rail")[2] || document.querySelector(".pn-rail"); b.classList.add("pn-press"); document.getElementById("btn-locate").classList.add("pn-press"); }); await pg.waitForTimeout(500); await pg.screenshot({ path: OUT + "/round-" + L + "-0000.png" }); await pg.evaluate(() => document.querySelectorAll(".pn-press").forEach((e) => e.classList.remove("pn-press"))); },
};
(async () => {
  const b = await chromium.launch(launchOpts());
  const FRESH = { beer: 1, press: 1 };   // a beer starts the clock: these two need a new page
  for (const [label, root] of ROOTS) { let o = null, used = 0;
    for (const n of ONLY || Object.keys(SCENES)) { try { if (!o || (FRESH[n] && used)) { if (o) await o.ctx.close(); o = await open(b, root); used = 0; } used = used || FRESH[n] ? 1 : 0; await SCENES[n](o, label); if (!FRESH[n]) used = 1; console.log("ok", label, n); } catch (e) { console.log("FAIL", label, n, String(e && e.message).slice(0, 300)); } } if (o) await o.ctx.close(); }
  await b.close();
})();
