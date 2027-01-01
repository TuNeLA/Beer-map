// maplabels-pw.js — lane maplabels (owner 13 Dec 2026, I-150: "when you zoom, things disappear the millisecond you zoom,
// and the text underneath as well"). Research + causes: lanes/maplabels-RESEARCH.md (ops handover). Checks:
//   fade  every GL symbol layer of ours that has a zoom range fades over the last 0.5 zoom level (no one-frame cut);
//         the collision fade is >= 300 ms (Mapbox default; 180 + the zoom-out speed-up was ~0 ms)
//   hyst  pill hysteresis: where a pill became a dot (zoom out in 0.05 steps), a zoom back and forth by 0.05 does not
//         flip it between pill and dot (it needs more room to come back than it had when it went)
//   keep  a redraw with the same data keeps the people pin / cluster ELEMENTS (before: all removed and made again = blink)
// Real Mapbox when MAPBOX_TEST_TOKEN is set (CI). Without it: a STUB Mapbox (blank style): the same GL bar layers run.
// node maplabels-pw.js <port> [tag] [only: regex fade|hyst|keep] [browser: chromium|webkit]
const { H, TOKEN, launchOpts, closeCounted } = require("./map3-lib.js");
const pw = require("playwright");
const PORT = process.argv[2], TAG = process.argv[3] || "t", ONLY = new RegExp(process.argv[4] || "."), BR = process.argv[5] || process.env.PW_BROWSER || "chromium";
const MODE = TOKEN ? "real" : "stub";
let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); c ? pass++ : fail++; };
const wait = (p, ms) => p.waitForTimeout(ms);
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const STUB_TOKEN = "pk.mapstubmapstubmapstubmapstub.stub";
const STYLE = { version: 8, name: "stub", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#2b3260" } }] };
const LUD = [60.1505, 15.1872];

async function open(b, vp) {
  const { ctx, page } = await H.ctxFor(b, vp, {});
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: TOKEN || STUB_TOKEN }));
  if (!TOKEN) await page.route(/^https:\/\/(api|events)\.mapbox\.com\//, (r) => /\/styles\/v1\//.test(r.request().url())
    ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(STYLE) }) : r.fulfill({ status: 204, body: "" }));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
    const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    try { const res = await fetch("http://127.0.0.1:" + PORT + p + u.search);
      await r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } });
    } catch (e) { r.abort().catch(() => {}); }   // a closed page / a reset local socket: never crash the run
  });
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message); });
  await page.goto("https://tunela.github.io/Beer-map/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => window.GLBARS && GLBARS.on() && window.BASEMAP && BASEMAP.isMapbox(), null, { timeout: 45000 }).catch(() => console.log("GL not on"));
  await page.addStyleTag({ content: "#toasts{display:none !important}" }).catch(() => {});
  await page.evaluate(() => { window.__ml = { gm: () => BASEMAP.mapbox().getMapboxMap() }; });
  return { ctx, page, errs };
}
async function idle(page, ms) {
  await page.waitForFunction(() => { const g = __ml.gm(); return g.loaded() && !g.isMoving(); }, null, { timeout: 20000 }).catch(() => {});
  await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
  if (ms) await wait(page, ms);
}
async function view(page, z, ms) { await page.evaluate(([ll, z]) => { __map.closePopup(); __map.setView(ll, z, { animate: false }); }, [LUD, z]); await idle(page, ms == null ? 400 : ms); }

(async () => {
  console.log("MODE " + MODE + " · " + BR + (MODE === "stub" ? " (no MAPBOX_TEST_TOKEN: blank stub basemap, real GL layers)" : ""));
  const b = BR === "webkit" ? await pw.webkit.launch() : await pw.chromium.launch(launchOpts([]));
  try {
    const { ctx, page, errs } = await open(b, { width: 390, height: 844 });
    await view(page, 16, 2500);

    /* ---------- fade: no one-frame cut at a layer's zoom edge ---------- */
    if (ONLY.test("fade")) {
      await page.waitForTimeout(1600);   // (mapfade.js sets the ramps at most once per 1.2 s, when the map is still)
      const r = await page.evaluate(() => {
        const g = __ml.gm(), RE = /^(olnu-(bar|place|zl|zc|zk)|pn-sb-pin$)/, out = [];
        // a zoom-only icon-opacity at zoom z: evaluate the interpolate stops (the ramps use plain numbers or one data value)
        const at = (p, z) => {
          if (p == null) return 1; if (typeof p === "number") return p;
          if (!Array.isArray(p) || p[0] !== "interpolate" || !Array.isArray(p[2]) || p[2][0] !== "zoom") return null;
          const st = []; for (let i = 3; i < p.length; i += 2) st.push([p[i], typeof p[i + 1] === "number" ? p[i + 1] : 0.5]);
          if (z <= st[0][0]) return st[0][1]; if (z >= st[st.length - 1][0]) return st[st.length - 1][1];
          for (let i = 1; i < st.length; i++) if (z <= st[i][0]) { const [a, va] = st[i - 1], [c, vc] = st[i]; return va + (vc - va) * (z - a) / (c - a); }
          return null; };
        g.getStyle().layers.forEach((l) => {
          if (l.type !== "symbol" || !RE.test(l.id)) return;
          const lo = l.minzoom || 0, hi = l.maxzoom == null ? 24 : l.maxzoom; if (lo <= 0 && hi >= 24) return;
          const p = g.getPaintProperty(l.id, "icon-opacity"); if (p === 0) return;   // an invisible blocker layer
          const w = Math.min(0.5, (hi - lo) / ((lo > 0 && hi < 24) ? 3 : 2)), e = [];
          if (lo > 0) e.push({ edge: "min " + lo, at: at(p, lo + 0.01), mid: at(p, lo + w) });
          if (hi < 24) e.push({ edge: "max " + hi, at: at(p, hi - 0.01), mid: at(p, hi - w) });
          out.push({ id: l.id, e });
        });
        return { layers: out, fade: g._fadeDuration != null ? g._fadeDuration : null };
      });
      const cuts = [], hand = [];
      // lane locate (1 Jan 2027, T9-maps gap a): where one number layer ENDS and the next one BEGINS at the same zoom (country → counties 3.8, chip →
      // label 4.2) both are at full strength: the sign changes its form (Mapbox fades the new one in, 300 ms). With both ramps at 0 there, the
      // numbers of all counties were gone between zoom 5 and 5.5. An edge with no partner still goes to 0.
      const other = (e) => (/^min/.test(e.edge) ? "max" : "min") + e.edge.slice(3);
      r.layers.forEach((l) => l.e.forEach((e) => {
        if (e.at != null && e.at < 0.1 && e.mid != null && e.mid > 0.3) return;
        const next = /^olnu-z[lck]-/.test(l.id) && e.at > 0.95 && r.layers.find((q) => q.id !== l.id && /^olnu-z[lck]-/.test(q.id) && q.e.some((x) => x.edge === other(e) && x.at > 0.95));
        if (next) hand.push(l.id + " " + e.edge + " ↔ " + next.id); else cuts.push(l.id + " " + e.edge + " (" + e.at + " → " + e.mid + ")"); }));
      console.log("fade: handovers at full strength: " + (hand.join(" · ") || "none"));
      console.log("fade: " + r.layers.length + " ranged layers: " + r.layers.map((l) => l.id).join(" "));
      ok(r.layers.length >= 8, "fade: the GL bar / place / zone layers with a zoom range are there (" + r.layers.length + ")");
      ok(!cuts.length, "fade: each layer edge goes from ~0 at the edge to its full opacity 0.5 zoom level inside (no one-frame cut) " + (cuts.slice(0, 6).join(" · ") || "all ramped"));
      ok(r.fade >= 300, "fade: symbol collision fade >= 300 ms (fadeDuration " + r.fade + ")");
    }

    /* ---------- hyst: at the edge where a pill became a dot, a small zoom back and forth does not flip it ---------- */
    if (ONLY.test("hyst")) {
      // state per bar in view: 1 = pill, 2 = dot by the overlap rule (sync demotion), 0 = dot by its tier · lane polish (1 Jan 2027): 3 = pill with its number on
      // the LEFT side (js/bordet.js numberSide): a bar with people steps aside like that first, and is a dot only when both sides are taken. So 1 -> 3 is the overlap rule too
      const state = async () => page.evaluate(() => { const o = {}; (GLBARS._view() || []).forEach((v) => { const p = v.full && GLBARS._parts(v.id), n = p && p.parts.find((q) => q.sel === ".pill"); o[v.id] = v.full ? (n && (n.l + n.r) / 2 < p.x ? 3 : 1) : v.dem ? 2 : 0; }); return o; });
      let prev = null, hit = null; const out = {};
      // from z17.6 (was 16.0): the rows of friends need more room now (lane people 1 Jan 2027), so the bar between them is a dot at z16 already
      await view(page, 17.65, 250); await page.evaluate(() => { try { PN.bordet._reset(); } catch (e) {} });   // forget the side from the first zoom of the page: every number starts at the right
      for (let z = 17.6; z >= 14.0 - 1e-9 && !hit; z -= 0.05) {
        const zz = +z.toFixed(2); await view(page, zz, 250); const s = await state();
        if (prev) Object.keys(s).forEach((id) => { if (!hit && prev[id] === 1 && s[id] > 1) hit = { id, zd: zz, s: s[id] }; });
        prev = out[zz] = s;
      }
      // lane polish: a number that has room beside the row of faces stays now, so nobody may step aside on the whole way out ("none"). That is fine too
      const people = Object.values(out[17.6] || {}).filter((v) => v === 1).length, calm = people >= 3 && Object.values(out).every((o) => Object.values(o).every((v) => v < 2));
      ok(!!hit || calm, "hyst: zooming out from z17.6 in 0.05 steps, a pill becomes a dot, or its number goes to the other side, by the overlap rule (" + (hit ? hit.id + " at z" + hit.zd : "none: " + people + " bars keep their number") + ")");
      if (!hit) {   // on the way back a row of faces may stand on another side, so a number may too. But nobody goes to and fro: at most one change for each bar, and none on a small zoom in and out
        const ch = {}, seq = []; let last = null;
        for (let z = 15.7; z <= 16.5; z += 0.05) { await view(page, +z.toFixed(2), 250); const s = await state(); if (last) Object.keys(s).forEach((id) => { if (last[id] !== undefined && last[id] !== s[id]) ch[id] = (ch[id] || 0) + 1; }); last = s; }
        for (let i = 0; i < 3; i++) for (const z of [16.05, 16]) { await view(page, z, 250); seq.push(JSON.stringify(await state())); }
        ok(Object.values(ch).every((n) => n < 2) && new Set(seq).size === 1, "hyst: the way back: no number goes to and fro " + JSON.stringify(ch) + (new Set(seq).size === 1 ? "" : " " + seq.join(" ").slice(0, 300)));
      }
      if (hit) {
        const seq = [hit.s];
        for (let i = 0; i < 3; i++) for (const dz of [0.05, 0]) { await view(page, +(hit.zd + dz).toFixed(2), 250); seq.push((await state())[hit.id]); }
        const flips = seq.filter((v, i) => i && (v === 1) !== (seq[i - 1] === 1)).length;
        console.log("hyst: " + hit.id + " demoted at z" + hit.zd + "; back and forth z" + hit.zd + " <-> z" + (hit.zd + 0.05).toFixed(2) + ": states " + seq.join(""));
        ok(flips === 0, "hyst: zoom back and forth by 0.05 at that edge: the bar stays as it is, no flicker (flips " + flips + ", states " + seq.join("") + ")");
      }
    }

    /* ---------- keep: a redraw keeps the people pin elements ---------- */
    if (ONLY.test("keep")) {
      await view(page, 10.8, 1500);   // under HOT_ZOOM (11): every person is a people pin / cluster (DOM)
      const tag = await page.evaluate(() => { const els = [...document.querySelectorAll(".leaflet-marker-icon")].filter((e) => e.isConnected && (e.classList.contains("olnu-cl") || e.querySelector(".pill")) && !e.closest(".leaflet-bars-pane,.leaflet-hotbars-pane"));
        els.forEach((e, i) => { e.__mlTag = "k" + i; }); return els.length; });
      await page.evaluate(() => TIERS._app.render());
      await wait(page, 300);
      const r = await page.evaluate(() => { const els = [...document.querySelectorAll(".leaflet-marker-icon")].filter((e) => e.isConnected && (e.classList.contains("olnu-cl") || e.querySelector(".pill")) && !e.closest(".leaflet-bars-pane,.leaflet-hotbars-pane"));
        return { n: els.length, kept: els.filter((e) => e.__mlTag).length }; });
      console.log("keep: people pins / clusters before " + tag + ", after redraw " + r.n + ", same elements " + r.kept);
      ok(tag >= 1, "keep: people pins / clusters on the map at z10.8 (" + tag + ")");
      ok(r.n === tag && r.kept === tag, "keep: a redraw with the same data keeps every people pin / cluster element (kept " + r.kept + " of " + tag + ", now " + r.n + ")");
      // the same after a data refresh with one person more: the old ones stay, one new one comes
      const r2 = await page.evaluate(() => { const b0 = PN.s.beers[0]; PN.s.beers = PN.s.beers.concat([Object.assign({}, b0, { id: 999999, lat: +b0.lat + 0.2, lng: +b0.lng + 0.2 })]);
        TIERS._app.render(); return new Promise((res) => setTimeout(() => { const els = [...document.querySelectorAll(".leaflet-marker-icon")].filter((e) => e.isConnected && (e.classList.contains("olnu-cl") || e.querySelector(".pill")) && !e.closest(".leaflet-bars-pane,.leaflet-hotbars-pane"));
          res({ n: els.length, kept: els.filter((e) => e.__mlTag).length }); }, 300)); });
      ok(r2.kept === tag, "keep: new data (one more person) keeps the old pins (kept " + r2.kept + " of " + tag + ", now " + r2.n + ")");
    }
    ok(errs.length === 0, "no page errors " + JSON.stringify(errs.slice(0, 3)));
    await closeCounted(ctx, page, "maplabels-" + TAG);
  } catch (e) { ok(false, "run: " + (e && e.message || e).split("\n")[0]); }
  await b.close();
  console.log("RESULT " + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
