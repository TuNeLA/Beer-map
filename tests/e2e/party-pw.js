// party-pw.js — lane party (1 Jan 2027): fireworks and celebrations of people. Stub Mapbox style, real mapbox-gl, mocked Supabase.
//   fw      two phones show the same rockets in the same second (old code: each phone had its own); a pin keeps its pixels; the show
//           follows the map; the clock starts it; a sheet, "Levande karta: av" and the end = nothing drawn; the flash rule on the pixels
//   sync    the map moves: rockets and free places stay on it (less than 2 px); the dark is a layer of the map, no bright box round a pin
//   rm      reduced motion = one still picture; "Dämpa blinkande ljus" = a row in Lager near a night with a show, no dark veil
//   people  the gang is together = faces + one confetti; a new friend = two faces + a drawn effect; the ÖL! tap = nothing of this
//   cer     the ceremony opens one medal at a time, mine last, with confetti; Hoppa över; the next time the list
//   home    "Alla är hemma" only with the switch on
//   gl      the drawing alone: on the chip and as plain lines (also in WebKit = the iPhone engine)
// Usage: node party-pw.js <port> [sections regex] [wk]   env SHOTS=<dir>: pictures
const { H, launchOpts } = require("./map3-lib.js"), { chromium } = require("playwright"), fs = require("fs");
const PORT = process.argv[2], ONLY = new RegExp(process.argv[3] || "."), SHOTS = process.env.SHOTS || "";
let pass = 0, fail = 0; const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x === undefined ? "" : " " + JSON.stringify(x).slice(0, 600))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const STYLE = { version: 8, name: "stub", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#3a3f6a" } }] };
const GID = "11111111-2222-3333-4444-555555555555", TOWN = [60.1512, 15.1872], T = (p, ms) => p.waitForTimeout(ms);
const shot = async (p, n) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: SHOTS + "/" + n + ".png" }); };

async function open(b, o = {}) {
  const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { reduced: !!o.reduced, noSW: true });
  // what came on the screen is written down at once (a slow machine can be too late to look at a card that lives 3 s)
  await ctx.addInitScript(() => { window.__ev = []; const look = (n) => { if (n.nodeType !== 1) return; const c = String(n.className || ""), q = (s) => (n.querySelector(s) || {}).textContent;
    if (/\bpcl-card\b/.test(c)) setTimeout(() => __ev.push({ card: c.replace(/^pcl-card pcl-/, ""), t: q(".pcl-t"), s: q(".pcl-s"), faces: n.querySelectorAll(".pcl-face").length, pe: getComputedStyle(n).pointerEvents }), 0); else if (/\bpcl-conf\b/.test(c)) __ev.push({ conf: 1 }); else if (/\bss-tap\b/.test(c)) __ev.push({ fx: n.getAttribute("data-fx") }); else if (/near-confetti/.test(c)) __ev.push({ oldconf: 1 }); };
    const go = () => new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach(look))).observe(document.body, { childList: true, subtree: true }); if (document.body) go(); else document.addEventListener("DOMContentLoaded", go); });
  await ctx.addInitScript((o) => { window.PN_DEV = true; if (o.ls) for (const k in o.ls) localStorage.setItem(k, o.ls[k]); }, o);
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: "pk.mapstubmapstubmapstubmapstub.stub" }));
  for (const fn in o.rpc || {}) await page.route(new RegExp("rest/v1/rpc/" + fn + "(\\?|$)"), (r) => J(r, typeof o.rpc[fn] === "function" ? o.rpc[fn](r) : o.rpc[fn]));
  await page.route(/^https:\/\/(api|events)\.mapbox\.com\//, (r) => /\/styles\/v1\//.test(r.request().url()) ? J(r, STYLE) : r.fulfill({ status: 204, body: "" }));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
    const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    try { const x = await fetch("http://127.0.0.1:" + PORT + p + u.search); await r.fulfill({ status: x.status, body: Buffer.from(await x.arrayBuffer()), headers: { "content-type": x.headers.get("content-type") || "text/html" } }); } catch (e) { r.abort().catch(() => {}); }
  });
  // CDN_CACHE=<dir>: the map library comes from the disk (a busy machine with a slow network; CI does not set it)
  if (process.env.CDN_CACHE) await page.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com)\//, async (r) => {
    const u = r.request().url(), f = process.env.CDN_CACHE + "/" + u.replace(/[^\w.@-]+/g, "_"); fs.mkdirSync(process.env.CDN_CACHE, { recursive: true });
    if (!fs.existsSync(f)) { const x = await r.fetch(); if (!x.ok()) return r.abort(); fs.writeFileSync(f, await x.body()); }
    return r.fulfill({ status: 200, contentType: /\.css/.test(u) ? "text/css" : "text/javascript", headers: { "access-control-allow-origin": "*" }, body: fs.readFileSync(f) });
  });
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message.slice(0, 200)); }); page.on("console", (m) => { if (/pn fwgl|olnu popq/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await page.goto("https://tunela.github.io/Beer-map/?light=0" + (o.q || ""), { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForFunction(() => window.GLBARS && GLBARS.on() && window.PNSky && window.PNSkyFx && PNSky.ctx(), null, { timeout: 45000 }).catch(() => console.log("GL not on"));
  await page.addStyleTag({ content: "#toasts,#pnlog-note,.dl-cap,#dl-cap{display:none !important}" });
  await page.evaluate((ll) => { __map.setView(ll, 15.4, { animate: false }); }, TOWN); await T(page, 900);
  return { ctx, page, errs };
}
// hold the show of 1 January 20:00 at the second t. The old code has no numbers for a show: its own show is held at the same second
const hold = (page, t, iso) => page.evaluate(async ([t, iso]) => {
  const old = !PNSkyFx._fix; PNSky.stop();
  if (old) { const sc = PNSkyFx.fireworks(), d = sc.draw; sc.draw = () => d(t, 1); sc.dur = 1e9; PNSky.add(sc); }
  else { const s = PNSkyFx._slot((PNSeason._sthlmMs || PNSeason._wallMs)(iso)); await PNSkyFx._fix(t, { id: s.id, show: s.show, pal: s.f.pal, fig: s.f.fig, txt: s.f.txt }); PN.fwgl.stats.lod = 0; }   // lod 0 = all of it, also on a slow test machine
  await new Promise((r) => setTimeout(r, 500)); return !old;
}, [t, iso || "2027-01-01T20:00"]);
// where the show stands and what the map looks at (only for the message of a red test)
const where = async (p, q) => { const L = (x) => x.evaluate(() => { const m = BASEMAP.mapbox().getMapboxMap(), c = m.getCenter(), t = PNSkyFx.stats, f = PN.fwgl ? PN.fwgl.stats : {}; return { at: t.at, x: Math.round(t.x), y: Math.round(t.y), c: [c.lng.toFixed(5), c.lat.toFixed(5)], z: m.getZoom().toFixed(2), lod: f.lod, n: f.stars, pins: GLBARS.rects().length }; }).catch((e) => String(e)); return [await L(p), await L(q)]; };
// share of pixels that differ by more than 24 of 255 in two pictures of the same place
async function diff(page, a, b) {
  return page.evaluate(async ([a, b]) => { const px = async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
    const x = await px(a), y = await px(b); let n = 0; for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - y[i]) > 24 || Math.abs(x[i + 1] - y[i + 1]) > 24 || Math.abs(x[i + 2] - y[i + 2]) > 24) n++; return +(400 * n / x.length).toFixed(2); }, [a.toString("base64"), b.toString("base64")]);
}
const AREA = { x: 0, y: 200, width: 325, height: 295 };   // under the chips "Ute" and "Kolla till ..." (they come with a poll, not at the same second on two phones: 7.74 % of the old area)

// WCAG 2.3.1 on the real pixels: how many flashes in one second does a quarter of a field of 341 x 256 px see? (at most 3)
const flashes = (page, iso, from, to) => page.evaluate(async ([iso, from, to]) => {
  const old = !PNSkyFx._fix, SW = 98, SH = 211, c = document.createElement("canvas"); c.width = SW; c.height = SH; const g = c.getContext("2d", { willReadFrequently: true });
  let sc, cv, draw; PNSky.stop();
  if (old) { sc = PNSkyFx.fireworks(); draw = (t) => { const k = PNSky.ctx(); k.g.clearRect(0, 0, k.w, k.h); sc.draw(t, 1); cv = document.querySelector(".ss-sky"); }; }
  else { const s = PNSkyFx._slot((PNSeason._sthlmMs || PNSeason._wallMs)(iso)); sc = await PNSkyFx._fix(from, { id: s.id, show: s.show, pal: s.f.pal, fig: s.f.fig, txt: s.f.txt }); draw = (t) => { sc.fix = t; sc.draw(0, 1); cv = document.querySelector(".pn-fw"); }; }
  const lin = new Float32Array(256); for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  const N = SW * SH, ext = new Float32Array(N).fill(-1), dir = new Int8Array(N), hit = [], dt = 1 / 20;
  for (let t = from; t < to; t += dt) {
    draw(t); g.fillStyle = "#6a6790"; g.fillRect(0, 0, SW, SH); g.drawImage(cv, 0, 0, SW, SH); const d = g.getImageData(0, 0, SW, SH).data, h = [];
    for (let i = 0; i < N; i++) { const L = 0.2126 * lin[d[i * 4]] + 0.7152 * lin[d[i * 4 + 1]] + 0.0722 * lin[d[i * 4 + 2]], e = ext[i];
      if (e < 0) { ext[i] = L; continue; } const up = L > e;
      if (dir[i] === (up ? 1 : -1)) ext[i] = L; else if (Math.abs(L - e) >= 0.1 && Math.min(L, e) < 0.8) { dir[i] = up ? 1 : -1; ext[i] = L; h.push(i); } else if (dir[i] === 0) ext[i] = e; }
    hit.push(h);
  }
  const win = Math.round(1 / dt), cnt = new Uint8Array(N); let worst = 0, area = 0;
  for (let k = 0; k + win <= hit.length; k += 2) { cnt.fill(0); for (let j = k; j < k + win; j++) for (const i of hit[j]) cnt[i]++;
    for (let y = 30; y + 64 <= 160; y += 16) for (let x = 0; x + 85 <= SW; x += 12) { const v = []; for (let b = y; b < y + 64; b++) for (let a = x; a < x + 85; a++) v.push(cnt[b * SW + a] >> 1); v.sort((p, q) => q - p); worst = Math.max(worst, v[Math.floor(v.length / 4)]); area = Math.max(area, v.filter((n) => n > 0).length / v.length); } }
  if (!old) PNSky.stop(); return { worst, area: +area.toFixed(3) };
}, [iso, from, to]);

async function fw(b) {
  const A = await open(b, { q: "&date=2027-01-01T20:00" }), B = await open(b, { q: "&date=2027-01-01T20:07" });
  const isNew = await hold(A.page, 7); await hold(B.page, 7);
  // both shows are held at the second 7, so the rockets stand still; the map under them can still be loading: look again until both maps are ready
  // (a show stands on the map where the middle of the screen was at its first picture. On a fast machine the app still moves the map after that: hold it again)
  let d = 100; for (let i = 0; i < 8 && d >= 0.5; i++) { if (i) { await T(A.page, 1500); await hold(A.page, 7); await hold(B.page, 7); } d = await diff(A.page, await A.page.screenshot({ clip: AREA }), await B.page.screenshot({ clip: AREA })); }
  ok(d < 0.5, "two phones show the same rockets in the same second (pixels that differ: " + d + " %)", d < 0.5 ? undefined : await where(A.page, B.page)); await shot(A.page, "phone-a"); await shot(B.page, "phone-b"); await B.ctx.close();
  const { page, errs, ctx } = A;
  if (isNew) {
    // a pin keeps its own pixels while a shell is open over it
    const pin = await page.evaluate(() => { const r = GLBARS.rects().filter((q) => !q.lbl && q.t > 200 && q.b < 560 && q.l > 10 && q.r < 320).map((q) => ((GLBARS._parts(q.id) || {}).parts || []).filter((p) => p.sel === ".bar-ico")[0]).filter(Boolean)[0]; return r && { x: Math.round((r.l + r.r) / 2 - 7), y: Math.round((r.t + r.b) / 2 - 7), width: 14, height: 14 }; });   // the disc itself: the middle of the whole picture (with number and friends) can be empty, and since 2 Jan the dark ground shows through there
    if (pin) { const p1 = await page.screenshot({ clip: pin }); await page.evaluate(() => PNSky.stop()); await T(page, 500); const p0 = await page.screenshot({ clip: pin }); const q = await diff(page, p0, p1); ok(q < 2, "a pin keeps its pixels during the show", { pin, q }); } else ok(false, "a pin to look at");
    // it stands on the map: after a pan of 60 px the picture moved with it
    await hold(page, 7); const v0 = await page.evaluate(() => document.querySelector(".pn-fw") && PNSkyFx.stats.show); const s0 = await page.screenshot({ clip: { x: 60, y: 200, width: 200, height: 230 } });
    await page.evaluate(() => __map.panBy([-60, 0], { animate: false })); await T(page, 500); const s1 = await page.screenshot({ clip: { x: 120, y: 200, width: 200, height: 230 } }), mv = await diff(page, s0, s1); ok(v0 === "night" && mv < 4, "the show moves with the map (pan 60 px)", { v0, mv });
    // a sheet over the map: nothing is drawn; the clock goes on
    const on = () => page.evaluate(() => { const c = document.querySelector(".pn-fw"); return !!c && c.style.display !== "none"; });
    await page.evaluate(() => { document.getElementById("sheet").hidden = false; }); await T(page, 700); const s = await on(); await page.evaluate(() => { document.getElementById("sheet").hidden = true; }); await T(page, 700); ok(!s && await on(), "an open sheet hides the show, closed = it is back", s);
    await page.evaluate(() => { localStorage.setItem("pn_alive_off", "1"); PNSky._plan(); }); await T(page, 600); ok(!(await on()) && !(await page.evaluate(() => PNSky.add(PNSkyFx.fireworks()))), "Levande karta: av = no show"); await page.evaluate(() => localStorage.removeItem("pn_alive_off"));
    const f = await flashes(page, "2027-01-01T20:00", 17.5, 24.5), g = await flashes(page, "2027-01-01T00:00", 24, 32.5); ok(f.worst <= 3 && g.worst <= 3, "the flash rule on the pixels: never more than 3 flashes in a second for a quarter of the field of view", { evening: f, midnight: g });
    // by the clock: a new start, the show comes alone, its number and its second are the ones of the clock
    const C = await open(b, { q: "&date=2027-01-01T20:00" }); await C.page.waitForFunction(() => PNSkyFx.stats.plays > 0 && PNSkyFx.stats.t > 0, null, { timeout: 60000 }).catch(() => {});
    const k = await C.page.evaluate(() => { const n = PNSeason.clock(), s = PNSkyFx._slot(n); return { id: PNSkyFx.stats.id, want: s.id, t: PNSkyFx.stats.t, clock: (n - s.t0) / 1000, active: PNSky.active() }; }); ok(k.id === k.want && Math.abs(k.t - k.clock) < 3, "the clock starts the show, at the right second", k);
    // the phone was in the pocket: hidden = nothing is drawn; 15 minutes later the app comes back and the show that runs then starts at the right second
    const bk = await C.page.evaluate(async () => { const wait = (ms) => new Promise((r) => setTimeout(r, ms)), set = (v) => { Object.defineProperty(document, "hidden", { configurable: true, get: () => v }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v ? "hidden" : "visible" }); document.dispatchEvent(new Event("visibilitychange")); };
      set(true); await wait(400); PNSeason._force({ date: "2027-01-01T20:15" }); await wait(400); const off = PNSky.active().slice(); set(false); for (let i = 0; i < 60 && !(PNSky.active().includes("fireworks") && PNSkyFx.stats.id.endsWith("|" + PNSkyFx._slot(PNSeason.clock()).i)); i++) await wait(200);
      await wait(300); const n = PNSeason.clock(), s = PNSkyFx._slot(n); return { off, on: PNSky.active(), id: PNSkyFx.stats.id, want: s.id, t: PNSkyFx.stats.t, clock: (n - s.t0) / 1000 }; });
    ok(!bk.off.length && bk.on.includes("fireworks") && bk.id === bk.want && Math.abs(bk.t - bk.clock) < 3, "the app comes back from the background: the show that runs now starts, at the right second", bk);
    ok(C.errs.length === 0, "no errors (by the clock)", C.errs); await C.ctx.close();
    // the small salute of the golden year: from a point, no dark map; gone by itself
    await page.evaluate(() => { PNSky.stop(); PNSky.add(PNSkyFx.fireworks({ from: { x: 120, y: 420 } })); }); await T(page, 1500); const sa = await page.evaluate(() => ({ a: PNSky.active(), s: PNSkyFx.stats.show, two: PNSkyFx.fireworks({ from: { x: 9, y: 9 } }) })); ok(sa.a.includes("salute") && sa.s === "salute" && sa.two === null, "the salute from a point plays once at a time", sa); await shot(page, "salute");
    await page.waitForFunction(() => !PNSky.active().length, null, { timeout: 15000 }).catch(() => {}); await T(page, 500); ok(!(await on()), "after the end nothing is left on the map");
  } else { const f = await flashes(page, "", 23.5, 31); console.log("old show, flashes: " + JSON.stringify(f)); }
  ok(errs.length === 0, "no errors", errs); await ctx.close();
}

// owner 2 Jan 2027 (I-206): "when I move the map around, this darkening thing, it doesn't follow along that well". One step of the camera for each frame, 60 frames:
// after the frame, is what we drew where the map has it now? Old code: up to 90 px wrong in a zoom, 30 in a tilt. And the dark itself is a layer of the map, under the bars
async function sync(b) {
  const { ctx, page, errs } = await open(b, { q: "&date=2027-01-01T20:00" }); await hold(page, 7);
  const r = await page.evaluate(async () => {
    const m = BASEMAP.mapbox().getMapboxMap(), old = PN.fwgl.draw, out = {}; let last = null, n = 0;
    PN.fwgl.draw = function (pane, plan, t, a, v, holes) { n++; last = { x: v.x, y: v.y, h: holes.map((q) => [(q[0] + q[2]) / 2 + (v.dx || 0), (q[1] + q[3]) / 2 + (v.dy || 0)]) }; return old.apply(this, arguments); };
    const frame = (f) => new Promise((ok) => { m.once("render", () => setTimeout(ok, 0)); if (f) m.jumpTo(f); m.triggerRepaint(); }); for (let i = 0; i < 40 && !last; i++) await frame(); const g = m.unproject([last.x, last.y]), ll = [g.lng, g.lat], c = m.getCenter(), z = m.getZoom();
    const move = async (k, cam) => { let rock = 0, hole = 0; const n0 = n; for (let i = 1; i <= 20; i++) { await frame(cam(i)); const q = m.project(ll); rock = Math.max(rock, Math.hypot(q.x - last.x, q.y - last.y));
      GLBARS.rects().filter((x) => !x.lbl).forEach((x) => { const p = [(x.l + x.r) / 2, (x.t + x.b) / 2]; hole = Math.max(hole, last.h.reduce((a, h) => Math.min(a, Math.hypot(h[0] - p[0], h[1] - p[1])), 1e4)); }); } out[k] = { rock: +rock.toFixed(1), hole: +hole.toFixed(1), draws: n - n0 }; };
    await move("pan", (i) => ({ center: [c.lng + 0.00025 * i, c.lat + 0.00006 * i] })); await move("zoom", (i) => ({ zoom: z + 0.04 * i })); await move("tilt", (i) => ({ pitch: 2.5 * i })); await frame({ center: c, zoom: z, pitch: 0 });
    out.dark = PN.fwgl._dk && PN.fwgl._dk() ? { k: PN.fwgl._dk().k, layer: !!m.getLayer("pn-dark"), slot: m.getLayer("pn-dark") && m.getLayer("pn-dark").slot || "", drawn: PN.fwgl.stats.dark } : null; PN.fwgl.draw = old; return out;
  });
  for (const k of ["pan", "zoom", "tilt"]) ok(r[k].rock < 2 && r[k].hole < 2, "the map moves (" + k + "): rockets and free places less than 2 px wrong in each of 20 frames", r[k]);
  // the pixels: the ground is darker, the bar sign and its name are not (no box round them needed)
  const look = async () => page.evaluate(() => new Promise((ok) => { const m = BASEMAP.mapbox().getMapboxMap(), c = m.getCanvas(), k = c.width / c.clientWidth, b = window.__b = window.__b || GLBARS.rects().filter((q) => !q.lbl && q.t > 200 && q.b < 560 && q.l > 10 && q.r < 320).map((q) => ((GLBARS._parts(q.id) || {}).parts || []).filter((p) => p.sel === ".bar-ico")[0]).filter(Boolean)[0]; m.once("render", () => { const g = c.getContext("webgl2"), px = (x, y) => { const o = new Uint8Array(4); g.readPixels(Math.round(x * k), c.height - Math.round(y * k), 1, 1, g.RGBA, g.UNSIGNED_BYTE, o); return [...o]; }; ok({ pin: b && px((b.l + b.r) / 2, (b.t + b.b) / 2), by: b && px(b.l - 12, (b.t + b.b) / 2), far: px(30, 420) }); }); m.triggerRepaint(); }));
  await T(page, 1800); const on = await look(); await shot(page, "sync-dark");   // 1.8 s: the signs fade in after a jump of the camera
  await page.evaluate(() => PNSky.stop()); await page.waitForFunction(() => !BASEMAP.mapbox().getMapboxMap().getLayer("pn-dark"), null, { timeout: 8000 }).catch(() => {}); await T(page, 300); const off = await look(), lum = (p) => p[0] + p[1] + p[2];
  ok(r.dark && r.dark.layer && !r.dark.slot && r.dark.k === 1, "the dark is a layer of the map, over the base map and under our own layers", r.dark);
  ok(on.pin && lum(on.far) < 0.75 * lum(off.far) && lum(on.far) > 0.5 * lum(off.far) && Math.abs(lum(on.pin) - lum(off.pin)) < 12 && lum(on.by) < 0.85 * lum(off.by), "the town loses 25 to 50 % of its light, also 12 px beside a bar sign (no bright box; the warm light of a bar with people stays), and the sign keeps all of it", { on, off });
  ok(await page.evaluate(() => !BASEMAP.mapbox().getMapboxMap().getLayer("pn-dark")), "after the show the layer is gone"); ok(errs.length === 0, "no errors", errs); await ctx.close();
}

async function rm(b) {
  const { ctx, page, errs } = await open(b, { q: "&date=2027-01-01T20:00", reduced: true });
  await page.waitForFunction(() => PNSky.active().includes("fireworks") && document.querySelector(".pn-fw") && PN.fwgl.stats.frames > 0, null, { timeout: 60000, polling: 100 }).catch(() => {}); await shot(page, "still");
  const s = await page.evaluate(async () => { const f0 = PN.fwgl.stats.frames, on = PNSky.active().slice(); await new Promise((r) => setTimeout(r, 900)); return { show: PNSkyFx.stats.show, t: PNSkyFx.stats.t, on, more: PN.fwgl.stats.frames - f0 }; }); ok(s.show === "still" && s.on.includes("fireworks") && s.more <= 1, "reduced motion: one still picture", s);
  // where a person finds it: the sheet Lager, under "Levande karta" (the page Inställningar › Karta hides the rows of the map since December)
  await page.evaluate(() => { PNSky.stop(); document.getElementById("btn-more").click(); }); await page.waitForSelector("#sheet-body .pn-lg-dimfl", { timeout: 20000 }).catch(() => {}); await T(page, 600); await shot(page, "setting");
  const lg = await page.evaluate(() => { const r = document.querySelector("#sheet-body .pn-lg-dimfl"), a = document.querySelector("#sheet-body .pn-lg-alive"); if (!r || !a) return null; const q = r.getBoundingClientRect(), o = { h: Math.round(q.height), w: Math.round(q.width), under: a.nextElementSibling === r, t: r.textContent, was: r.getAttribute("aria-checked") }; r.click(); o.on = r.getAttribute("aria-checked"); o.ls = localStorage.getItem("pn_dimflash"); r.click(); o.off = localStorage.getItem("pn_dimflash"); return o; });
  ok(lg && lg.h >= 44 && lg.w > 200 && lg.under && /Dämpa blinkande ljus/.test(lg.t) && lg.was === "false" && lg.on === "true" && lg.ls === "1" && lg.off === null, "the setting stands in Lager under Levande karta, 44 px or higher, and works", lg);
  const far = await page.evaluate(() => { PNSeason._force({ date: "2027-03-20T20:00" }); const d = document.createElement("div"); PNSkyFx.lagerRow(d, () => document.createElement("b")); return d.children.length; });
  ok(far === 1, "the switch stands there the whole year, not only near a night with a show", far);
  ok(errs.length === 0, "no errors", errs); await ctx.close();
}

async function people(b) {
  const squads = [{ id: "sq1", group_id: GID, group_name: "Ludvika Lager", names: ["Anton", "Oskar", "Lisa", "Ida"], n: 4, kind: "bar", place: "Pitchers", at: new Date().toISOString(), nights: 3 }];
  const { ctx, page, errs } = await open(b, { q: "&date=2026-11-12T20:00", rpc: { near_poll: () => ({ v: 1, squads, friends_in: [], find_in: [] }) } });
  if (!(await page.evaluate(() => !!PN.celebrate))) {   // the code before 1 January 2027: a picture of its answer, and red
    await page.evaluate((s) => { [...document.querySelectorAll("style")].forEach((x) => { if (/#toasts,#pnlog-note/.test(x.textContent)) x.remove(); }); document.querySelectorAll(".toast").forEach((x) => x.remove()); NEAR._celebrate({ ...s, id: "sq2" }); }, squads[0]); await T(page, 1300); await shot(page, "gang"); ok(false, "one door for celebrations of people (none in this code)"); await ctx.close(); return;
  }
  // from the server's answer (near_poll) to the moment: it waits until the map is calm
  await page.waitForFunction(() => PN.celebrate.log.some((x) => x.kind === "gang" && String(x.key) === "sq1"), null, { timeout: 45000 }).catch(() => {}); ok(await page.evaluate(() => PN.celebrate.log.filter((x) => x.kind === "gang").length === 1), "the gang is together: the server says it, the moment comes once");
  await page.waitForFunction(() => !document.querySelector(".pcl-card,.pcl-conf"), null, { timeout: 12000 }).catch(() => {});
  await page.evaluate((s) => { __ev.length = 0; PN.celebrate._reset(); PN.popq._reset(); NEAR._celebrate({ ...s, id: "sq2" }); }, squads[0]); await page.waitForSelector(".pcl-card", { timeout: 30000 }).catch(() => {}); await T(page, 700);
  const g = await page.evaluate(() => ({ ev: __ev.slice(), n: PN.confetti.stats.n })), gc = g.ev.filter((x) => x.card)[0] || {};
  ok(gc.t === "Gänget är samlat!" && gc.s === "Ludvika Lager · du, Oskar, Lisa och Ida · Pitchers" && gc.faces === 4 && gc.pe === "none" && g.ev.filter((x) => x.conf).length === 1 && !g.ev.some((x) => x.oldconf), "the gang is together: faces, one line, one confetti, no tap is taken", g); await shot(page, "gang");
  await page.waitForFunction(() => !document.querySelector(".pcl-card") && !document.querySelector(".pcl-conf"), null, { timeout: 12000 }).catch(() => {}); ok(await page.evaluate(() => !document.querySelector(".pcl-card,.pcl-conf")), "it ends by itself");
  // a new friend: my own tap, also over a sheet
  await page.evaluate(() => { PN.celebrate._reset(); __ev.length = 0; PN.celebrate({ kind: "friend", key: "f1", tap: true, names: ["Anton", "Sara"], me: "Anton", title: "Du och Sara är vänner nu" }); }); await T(page, 650);
  const f = await page.evaluate(() => ({ ev: __ev.slice(), beer: PNTapFx.BEER })), fc = f.ev.filter((x) => x.card)[0] || {}, fx = f.ev.filter((x) => x.fx)[0]; ok(fc.t === "Du och Sara är vänner nu" && fc.faces === 2 && fx && !f.beer.includes(fx.fx), "a new friend: two faces and a drawn effect (not a beer one)", f);
  const box = await page.evaluate(() => { PN.celebrate._reset(); PN.celebrate({ kind: "friend", key: "f2", tap: true, names: ["Anton", "Ida"], me: "Anton", title: "Du och Ida är vänner nu" }); const r = document.querySelector(".pcl-card .ss-tap").getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }); ok(box.join() === "0,0,390,844", "the drawn effect fills the screen, so its middle is the faces", box); await shot(page, "friend"); await T(page, 3400);
  // the ÖL! tap: nothing of this
  await page.evaluate(() => { __ev.length = 0; PN.celebrate.log.length = 0; }); await page.evaluate(() => { const m = JSON.parse(localStorage.getItem("olnu.night") || "{}"); m.lastTap = 0; localStorage.setItem("olnu.night", JSON.stringify(m)); PN.tickCooldown && PN.tickCooldown(); }); await page.click("#btn-beer").catch(() => {}); await T(page, 2600);
  const d = await page.evaluate(() => ({ ev: __ev.slice(), log: PN.celebrate.log.length, marks: PNTapFx.stats.marks })); ok(!d.ev.length && !d.log, "the ÖL! tap starts no celebration, no confetti, no drawn effect", d);
  ok(errs.length === 0, "no errors", errs); await ctx.close();
}

const CER = { v: 1, phase: "done", group_name: "Ludvika Lager", night: "2026-11-11T16:00:00Z", evening: "2026-11-11", how: "all", voters_n: 4, results: [
  { cat: "hjalte", votes: 3, winners: [{ name: "Lisa" }] }, { cat: "dansgolv", votes: 2, winners: [{ name: "Anton", is_me: true }] }, { cat: "citat", votes: 2, winners: [{ name: "Oskar" }, { name: "Ida" }] }, { cat: "filosof", votes: 1, winners: [{ name: "Ida" }] }] };
async function cer(b) {
  const { ctx, page, errs } = await open(b, { q: "&date=2026-11-12T10:00", rpc: { ceremony_group: () => CER, ceremony_poll: () => ({ night: CER.night, groups: [{ group_id: GID, group_name: "Ludvika Lager", phase: "done", eligible: true, my_wins: ["dansgolv"] }] }) } });
  await page.evaluate((g) => { window.__cer = []; window.__t0 = performance.now(); setInterval(() => { const h = document.querySelector(".cer-rv-t"), w = document.querySelector(".cer-rv-w>b"), l = __cer[__cer.length - 1], x = h && { c: h.textContent, w: w ? w.textContent : "" }; if (x && (!l || l.c !== x.c || l.w !== x.w)) { x.conf = 0; __cer.push(x); } if (l && document.querySelector(".pcl-conf")) l.conf = 1; }, 40); }, GID);
  // the way of a person: the line "the ceremony is ready" (it does not say who won), its button, then the sheet without that line over it
  const say = await page.waitForSelector('#toasts [data-id="cer"] button', { timeout: 25000 }).then(() => page.evaluate(() => { const t = document.querySelector('#toasts [data-id="cer"]'), x = t.textContent; t.querySelector("button").click(); return x; })).catch(() => ""); if (!say) await page.evaluate((g) => CEREMONY.open(g, "Ludvika Lager"), GID);
  ok(say && !/Anton|Lisa|Oskar|Ida|Dansgolvet|hjälte/.test(say) && await page.evaluate(() => !document.querySelector('#toasts [data-id="cer"]')), "the line before the ceremony does not say who won, and it goes away", say);
  const at = (f, ms) => page.waitForFunction(f, null, { timeout: 20000, polling: 30 }).catch(() => {}).then(() => T(page, ms));
  await at(() => document.querySelector(".cer-rv-t, .cer-res"), 300); await shot(page, "reveal-0"); await at(() => document.querySelector(".cer-rv-w>b, .cer-res"), 350); await shot(page, "reveal-1"); const skip = await page.evaluate(() => { const b = document.querySelector(".cer-rv-skip"); return b && b.getBoundingClientRect().height; });
  if (SHOTS) { await at(() => document.querySelectorAll(".cer-rv-d i.on").length >= 2 && document.querySelector(".cer-rv-w>b"), 350); await shot(page, "reveal-2"); await at(() => document.querySelector(".cer-rv-c.me"), 350); await shot(page, "reveal-3"); }
  await at(() => document.querySelector(".cer-rv-c.me .cer-rv-w>b"), 650); await shot(page, "reveal-me");
  await page.waitForSelector(".cer-res", { timeout: 20000 }).catch(() => {}); await T(page, 400); await shot(page, "reveal-list");
  const r = await page.evaluate(() => ({ steps: __cer, list: document.querySelectorAll(".cer-res .cer-win").length, again: !!document.querySelector(".cer-again"), card: !!document.querySelector(".cer-card") })), names = r.steps.filter((x) => x.w);
  ok(names.length === 4 && names[3].w === "Du" && names.slice(0, 3).every((x) => x.w !== "Du"), "the ceremony: one medal at a time, my own comes last", names); ok(names.length === 4 && names[3].conf === 1 && !names.slice(0, 3).some((x) => x.conf), "confetti only for my own medal"); ok(skip >= 44, "Hoppa över is there from the start", skip); ok(r.list === 4 && r.again && r.card, "then the list, my card and Visa igen", { list: r.list, again: r.again });
  await page.evaluate((g) => { document.getElementById("sheet-close").click(); return new Promise((r) => setTimeout(() => { CEREMONY.open(g, "Ludvika Lager"); setTimeout(r, 1500); }, 700)); }, GID); ok(await page.evaluate(() => !document.querySelector("#cer-rv") && document.querySelectorAll(".cer-res .cer-win").length === 4), "the second time: the list at once");
  await page.evaluate(() => { const b = document.querySelector(".cer-again"); if (b) b.click(); }); await T(page, 500); const ag = await page.evaluate(() => !!document.querySelector("#cer-rv")); await page.evaluate(() => { const b = document.querySelector(".cer-rv-skip"); if (b) b.click(); }); await T(page, 300); ok(ag && await page.evaluate(() => !document.querySelector("#cer-rv") && document.querySelectorAll(".cer-res .cer-win").length === 4), "Visa igen plays it again, Hoppa över ends it");
  ok(errs.length === 0, "no errors", errs); await ctx.close();
}

async function home(b) {
  const at = (m) => new Date(Date.now() - m * 60e3).toISOString(), P = (name, o) => ({ group_id: GID, group_name: "Ludvika Lager", name, is_me: name === "Anton", was_out: true, live: false, home: true, home_at: at(12), night: at(600), beers: 2, others: 0, ...o }), rows = [P("Anton"), P("Lisa"), P("Oskar", { home_at: at(5) })];
  const { ctx, page, errs } = await open(b, { q: "&date=2026-11-13T01:10" });
  const off = await page.evaluate((r) => PN.allHome.feed(r), rows); ok(off === false, "everybody is home: the switch is off = nothing");
  await page.evaluate(() => { PN.CFG.allHome = true; }); await page.evaluate((r) => PN.allHome.feed(r.map((x) => ({ ...x, home_at: new Date(Date.now() - 6 * 60e3).toISOString() }))), rows);
  await page.waitForFunction(() => __ev.some((x) => /home/.test(x.card || "")) && PNSkyFx.stats.show === "calm", null, { timeout: 40000 }).catch(() => {});
  const h = await page.evaluate(() => ({ ev: __ev.slice(), show: PNSkyFx.stats.show })), hc = h.ev.filter((x) => x.card)[0] || {}; ok(hc.t === "Alla är hemma. Godnatt." && hc.s === "Lisa, Oskar och du" && hc.faces === 3 && h.show === "calm" && !h.ev.some((x) => x.conf || x.fx), "switch on: one golden crown, the faces, one line, no confetti", h); await shot(page, "home");
  ok(errs.length === 0, "no errors", errs); await ctx.close();
}

// the two drawing ways without the app: on the chip, and plain lines. Also in WebKit (the iPhone engine): the small chip programs must work there
async function gl(b) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 700 }, deviceScaleFactor: 2 }), page = await ctx.newPage(), errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (/pn fwgl/.test(m.text())) console.log("  " + m.text().slice(0, 400)); });
  await page.route("**/party-gl.html", (r) => r.fulfill({ contentType: "text/html", body: '<body style="margin:0;background:#3a3f6a"><div id="p" style="position:absolute;left:0;top:0"></div><script src="/js/fwplan.js"></script><script src="/js/fwgl.js"></script>' }));
  await page.goto("http://127.0.0.1:" + PORT + "/party-gl.html");
  const r = await page.evaluate(() => {
    const v = { x: 195, y: 560, k: 1, w: 390, h: 700, R: 2 }, c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true }); c.width = 390; c.height = 700;
    const webgl = !!document.createElement("canvas").getContext("webgl2"), lit = (f) => { g.clearRect(0, 0, 390, 700); const on = f(); const d = g.getImageData(0, 0, 390, 700).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 300) n++; return { on, n }; };
    const out = { webgl, kinds: {} }; PN.fw.KINDS.forEach((k) => { const p = PN.fw.make({ id: "gl", show: "one", shell: k, pal: "newyear" }); out.kinds[k] = lit(() => { const on = PN.fwgl.draw(document.getElementById("p"), p, k === "many" ? 2.2 : 1.6, 1, v, []); if (on) g.drawImage(document.querySelector(".pn-fw"), 0, 0, 390, 700); return on; }); });
    const p = PN.fw.make({ id: "gl", show: "one", shell: "peony", pal: "newyear" }); out.flat = lit(() => PN.fwgl.flat(g, p, 1.6, 1, v)); return out;
  });
  const bad = Object.keys(r.kinds).filter((k) => r.kinds[k].on !== r.webgl || (r.webgl && r.kinds[k].n < 150));
  ok(!bad.length, (r.webgl ? "on the chip" : "no WebGL 2 in this browser, so no drawing on the chip") + ": each kind of shell is drawn", r); ok(r.flat.on && r.flat.n > 300, "plain lines: the same stars without WebGL", r.flat); ok(!errs.length, "no errors", errs); await ctx.close();
}

(async () => {
  const WK = process.argv[4] === "wk", b = WK ? await require("playwright").webkit.launch() : await chromium.launch(launchOpts());
  for (const [n, f] of [["gl", gl], ["fw", fw], ["sync", sync], ["rm", rm], ["people", people], ["cer", cer], ["home", home]]) if (ONLY.test(n)) { console.log("--- " + n); try { await f(b); } catch (e) { ok(false, n + " crashed: " + String(e && e.message).slice(0, 300)); } }
  console.log(`SUMMARY pass ${pass} fail ${fail}`); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
