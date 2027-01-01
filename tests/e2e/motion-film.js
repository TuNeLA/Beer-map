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
  const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { checkin: true, roofs: !o.flat });   // o.flat: no roofs (the speed test: no graphics card here)
  await ctx.setGeolocation({ latitude: PIT[0], longitude: PIT[1] });
  await ctx.addInitScript(() => { try { localStorage.setItem("olnu.map.ute", "0"); localStorage.setItem("olnu.mapStyle", "mb-dusk"); } catch (e) {}
    // THE FILM CLOCK. window.__V = null: everything runs as usual. __V = { t0, t, q }: performance.now, setTimeout and the time of requestAnimationFrame stand still; VSTEP(t) moves them.
    const P = performance, now0 = P.now.bind(P), st0 = window.setTimeout.bind(window), ct0 = window.clearTimeout.bind(window), raf0 = window.requestAnimationFrame.bind(window); let nq = 0, late = []; window.__V = null;   // late = real timers from before the film (the 30 s poll): they wait until the film is over
    P.now = () => (window.__V ? window.__V.t0 + window.__V.t : now0());
    window.setTimeout = (f, ms, ...a) => { const V = window.__V; if (!V) return st0(() => { if (window.__V) late.push([f, a]); else if (typeof f === "function") f(...a); }, ms); const id = -(++nq); V.q.push({ id, f, a, at: V.t + (+ms || 0) }); return id; };
    const si0 = window.setInterval.bind(window); window.setInterval = (f, ms, ...a) => si0(() => { if (!window.__V && typeof f === "function") f(...a); }, ms);   // no poll in the middle of a film
    window.clearTimeout = (id) => { if (id < 0) { const V = window.__V; if (V) V.q = V.q.filter((x) => x.id !== id); } else ct0(id); };
    window.requestAnimationFrame = (f) => raf0((ts) => f(window.__V ? window.__V.t0 + window.__V.t : ts));
    const fr = (n) => new Promise((r) => { (function f() { n-- > 0 ? raf0(f) : r(); })(); });
    const anims = (t) => document.getAnimations().forEach((x) => { try { if (x.__v0 == null) { x.__v0 = t; x.pause(); } const e = x.effect.getComputedTiming().endTime; if (x.playState === "finished") return; if (t - x.__v0 >= e) x.finish(); else x.currentTime = t - x.__v0; } catch (e) {} });
    window.VSTART = () => { window.__V = { t0: now0(), t: 0, q: [] }; mapboxgl.setNow(window.__V.t0); document.getAnimations().forEach((x) => { try { x.pause(); x.__v0 = -(+x.currentTime || 0); } catch (e) {} }); };
    window.VCATCH = (ms) => new Promise((r) => { const a = now0(); (function f() { anims(window.__V.t); now0() - a < ms ? raf0(f) : r(); })(); });   // stop each new animation at its first frame
    window.VSTEP = async (t) => { const V = window.__V;
      for (;;) { const n = V.q.filter((x) => x.at <= t).sort((a, b) => a.at - b.at)[0]; if (!n) break; V.q = V.q.filter((x) => x !== n); V.t = Math.max(V.t, n.at); mapboxgl.setNow(V.t0 + V.t); try { typeof n.f === "function" ? n.f(...n.a) : 0; } catch (e) { console.log("film timer", e && e.message); } await fr(1); anims(V.t); }
      V.t = t; mapboxgl.setNow(V.t0 + t); gm().triggerRepaint(); anims(t); await fr(4); anims(t); await fr(2); };
    window.VEND = () => { const V = window.__V; window.__V = null; mapboxgl.restoreNow(); if (V) V.q.forEach((x) => st0(x.f, 0, ...x.a)); late.splice(0).forEach((x) => st0(x[0], 0, ...x[1])); document.getAnimations().forEach((a) => { try { a.play(); } catch (e) {} }); };
  });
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
  await page.addStyleTag({ content: "#toasts,.pn-kaos,#install-banner,.dl-cap-greet{display:none !important}" });
  await page.waitForFunction(() => window.PN && PN.s && PN.s.beers && PN.s.beers.length >= 1 && window.__pnCalm === true && !document.getElementById("pn-splash") && performance.now() > 6000, null, { timeout: 30000, polling: 100 }).catch(() => console.log("start late"));
  await page.evaluate(() => { window.gm = () => BASEMAP.mapbox().getMapboxMap(); });
  return { ctx, page, o };
}
async function view(page, ll, z) {
  await page.evaluate(([l, q]) => { mapboxgl.restoreNow(); __map.closePopup(); __map.setView(l, q, { animate: false }); }, [ll, z]);
  await page.waitForTimeout(600); await page.waitForFunction(() => { const g = gm(); return g.areTilesLoaded() && !g.isMoving(); }, null, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(1500);
}
// CLIP=1: one picture per 1/60 s (for a slow-motion clip) in place of the 6 frames
const dense = (ts) => process.env.CLIP ? Array.from({ length: Math.ceil(ts[ts.length - 1] / 16.667) + 1 }, (_, i) => Math.round(i * 16.667)) : ts;
// at = { 500: async () => … }: a thing that happens at 500 ms of the film (the answer of the server)
async function film(page, label, name, times, start, arg, at = {}) {
  const hooks = Object.keys(at).map(Number).sort((a, b) => a - b); await page.evaluate(() => VSTART()); await page.evaluate(([fn, a]) => { (0, eval)("(" + fn + ")")(a); return VCATCH(250); }, [start.toString(), arg]);
  for (const t of dense(times)) { while (hooks.length && hooks[0] < t) { const h = hooks.shift(); await page.evaluate((x) => VSTEP(x), h); await at[h](); await page.evaluate(() => VCATCH(450)); }
    await page.evaluate((x) => VSTEP(x), t); await page.screenshot({ path: OUT + "/" + name + "-" + label + "-" + String(t).padStart(4, "0") + ".png" }); }
  await page.evaluate(() => VEND());
}
const SCENES = {
  bar: async (o, L) => { await view(o.page, GREK, 15); await film(o.page, L, "bar", [0, 50, 110, 200, 300, 450], () => { PN.openBarById("n3472634175", 0); }); await o.page.evaluate(() => __map.closePopup()); await o.page.waitForTimeout(600); },
  tapbar: async (o, L) => { const PARMA = [60.15124, 15.18797]; await view(o.page, [PARMA[0] + 0.0016, PARMA[1]], 16); const at = await o.page.evaluate((p) => { const q = __map.latLngToContainerPoint(p); return { x: q.x, y: q.y }; }, PARMA);
    await film(o.page, L, "tapbar", [0, 50, 110, 200, 300, 450], (q) => { const e = document.elementFromPoint(q.x, q.y); for (const t of ["mousedown", "mouseup", "click"]) e.dispatchEvent(new MouseEvent(t, { bubbles: true, clientX: q.x, clientY: q.y, view: window })); }, at);
    await o.page.evaluate(() => __map.closePopup()); await o.page.waitForTimeout(600); },
  cluster: async (o, L) => { await view(o.page, [GARDEN[0] + 0.0012, GARDEN[1] - 0.0012], 14); await film(o.page, L, "cluster", [0, 80, 160, 260, 400, 600], () => { let c = null; __map.eachLayer((l) => { if (l._kids && l.zoomToBounds && l.getChildCount && l.getChildCount() >= 4) c = l; }); window.__cl = !!c; if (c) c.zoomToBounds({ padding: [40, 40] }); });
    console.log(L, "cluster", await o.page.evaluate(() => [window.__cl, __map.getZoom()])); },
  // two fingers spread over the bubble in 0.8 s, then they let go (the white rings are the fingers)
  pinch: async (o, L) => { const pg = o.page, cdp = await o.ctx.newCDPSession(pg); await view(pg, GARDEN, 15); const c = await pg.evaluate((g) => { const q = __map.latLngToContainerPoint(g); return { x: q.x, y: q.y }; }, GARDEN), at = {};
    const pts = (d) => [[c.x - d * 0.5, c.y + d * 0.5], [c.x + d * 0.5, c.y - d * 0.5]], touch = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p.map(([x, y], i) => ({ x, y, id: i })) });
    const dots = (p) => pg.evaluate((p) => { document.querySelectorAll(".film-f").forEach((e) => e.remove()); p.forEach(([x, y]) => { const e = document.createElement("div"); e.className = "film-f"; e.style.cssText = "position:fixed;z-index:99999;pointer-events:none;width:44px;height:44px;border-radius:50%;border:3px solid #fff;background:rgba(255,255,255,.25);left:" + (x - 25) + "px;top:" + (y - 25) + "px"; document.body.appendChild(e); }); }, p);
    at[1] = async () => { await touch("touchStart", [pts(55)[0]]); await touch("touchStart", pts(55)); await dots(pts(55)); };
    for (let i = 1; i <= 10; i++) at[i * 80] = async () => { const p = pts(55 + i * 12); await touch("touchMove", p); await dots(p); };
    at[840] = async () => { await touch("touchEnd", []); await dots([]); };
    await film(pg, L, "pinch", [0, 200, 400, 600, 800, 1100], () => {}, null, at); console.log(L, "pinch", await pg.evaluate(() => __map.getZoom())); },
  fly: async (o, L) => { await view(o.page, PIT, 15); await film(o.page, L, "fly", [0, 120, 240, 400, 600, 1000], (ll) => { PN.flyTo(ll[0], ll[1], 15, null); }, [PIT[0] + 0.0062, PIT[1] + 0.004]); },   // a friend 700 m away
  far: async (o, L) => { await view(o.page, PIT, 15); await film(o.page, L, "far", [0, 60, 130, 260, 600, 1200], (ll) => { PN.flyTo(ll[0], ll[1], 15, null); }, [59.3327, 18.0645]); },   // Stockholm
  press: async (o, L) => { const pg = o.page; o.o.wait = 1; await view(pg, PIT, 16); await film(pg, L, "press", [0, 100, 160, 230, 320, 520], () => { const b = document.getElementById("btn-beer"), e = (n) => b.dispatchEvent(new PointerEvent(n, { bubbles: true, pointerId: 1 })); e("pointerdown"); setTimeout(() => { e("pointerup"); b.click(); }, 100); }); o.o.wait = 0; if (o.o.go) o.o.go(); },
  beer: async (o, L) => { const pg = o.page; await view(pg, [PIT[0] + 0.0009, PIT[1] - 0.0006], 16.4); o.o.wait = 1;
    // the optional question "Vilken öl?" lies over the map: hidden in both films, the map is the subject
    await pg.evaluate(() => { new MutationObserver(() => { [...document.querySelectorAll("body > *")].forEach((e) => { if (e.id !== "map" && /Vilken öl\?|Vem är du ute med\?/.test(e.textContent || "") && e.children.length && !e.querySelector("#btn-beer")) e.style.visibility = "hidden"; }); }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
    await film(pg, L, "beer", [0, 300, 480, 520, 620, 1000], () => { document.getElementById("btn-beer").click(); }, null, { 500: async () => { o.o.wait = 0; o.o.go(); } }); },
  round: async (o, L) => { const pg = o.page; await view(pg, PIT, 16); await pg.evaluate(() => { const b = document.querySelectorAll(".pn-rail")[2] || document.querySelector(".pn-rail"); b.classList.add("pn-press"); document.getElementById("btn-locate").classList.add("pn-press"); }); await pg.waitForTimeout(700); await pg.screenshot({ path: OUT + "/round-" + L + "-0000.png" }); await pg.evaluate(() => document.querySelectorAll(".pn-press").forEach((e) => e.classList.remove("pn-press"))); },
};
(async () => {
  const b = await chromium.launch(launchOpts());
  const FRESH = { beer: 1, press: 1 };   // a beer starts the clock: these two need a new page
  for (const [label, root] of ROOTS) { let o = null, used = 0;
    for (const n of ONLY || Object.keys(SCENES)) { try { if (!o || (FRESH[n] && used)) { if (o) await o.ctx.close(); o = await open(b, root); used = 0; } used = used || FRESH[n] ? 1 : 0; await SCENES[n](o, label); if (!FRESH[n]) used = 1; console.log("ok", label, n); } catch (e) { console.log("FAIL", label, n, String(e && e.message).slice(0, 300)); } } if (o) await o.ctx.close(); }
  await b.close();
})();
