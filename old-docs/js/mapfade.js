/* PintsNow — MAPFADE (lane maplabels, owner 13 Dec 2026, I-150: "when you zoom, things disappear the millisecond you
   zoom, and the text underneath as well"). window.MAPFADE. No RPC, no new button, no text.
   Research: $S/lanes/maplabels-RESEARCH.md (Mapbox style spec, Mapbox collision wiki, CACM map-consistency study).
   1. Fade, never cut. A GL symbol layer of ours with a minzoom / maxzoom was switched on or off in ONE frame. Each one now
      gets an icon-opacity ramp over the last FADE_Z zoom level inside its range (0 at the edge, its own opacity inside).
      The layer range does not change: nothing new is drawn where it was hidden before. Zoom-only interpolate (not
      data-driven); a layer that already has a zoom ramp of its own keeps it. The ramp uses cubic-bezier: smooth, and it
      marks OUR ramp, so a layer cloned from a ramped layer (glmap.js clEnsure) gets a new ramp for its own range.
   2. Hysteresis for the pill <-> dot rule (glmap.js sync): a pill that was shown in the last tier pass may overlap a
      neighbour by KEEP_PX more before it becomes a dot. A dot becomes a pill only with the normal rule. So a small zoom
      back and forth at the edge does not flip a bar between pill and dot.
   4. HANDOVER (lane locate, T9-maps gap a): a number that shows at one zoom shows at the next zoom too. The county chip (to zoom 5.2) and the
      county label (from 5.2) both had a ramp to 0 there, so at 5.2 no county had a number; the same at 4.8 (country → counties); at 6.6 (counties →
      kommuner) both were at 30 %.
      (Gap b, the town number at 10.1 to 11: js/zones.js Z_TOWN.)
   Reduced motion: the ramps are a state per zoom, not an animation (a still map shows a still picture). */
(function () {
  "use strict";
  var W = window, D = document;
  var FADE_Z = 0.5, KEEP_PX = 5, EASE = ["cubic-bezier", 0.42, 0, 0.58, 1];
  var ID_RE = /^(olnu-(bar|place|zl|zc|zk)|pn-sb-pin$)/;
  var stats = { runs: 0, ramped: 0, layers: {} }, bases = {};
  function baseOfLayer(id) { return bases[id]; }   // x8.js: the layer's own opacity under our ramp (its dim = 0.6 x this)

  function gm() { try { var mb = W.BASEMAP && W.BASEMAP.mapbox && W.BASEMAP.mapbox(); return mb && mb.getMapboxMap ? mb.getMapboxMap() : null; } catch (e) { return null; } }
  function hasZoom(x) { return Array.isArray(x) && (x[0] === "zoom" || x.some(hasZoom)); }
  function ours(p) { return Array.isArray(p) && p[0] === "interpolate" && Array.isArray(p[1]) && p[1][0] === "cubic-bezier" && Array.isArray(p[2]) && p[2][0] === "zoom"; }
  // the layer's own opacity inside its range: a number, a data expression, or (our ramp, maybe copied) the value inside it
  function baseOf(p) {
    if (p == null) return 1;
    if (!ours(p)) return p;
    for (var i = 4; i < p.length; i += 2) if (p[i] !== 0) return p[i];
    return 0;
  }
  function ramp(lo, hi, base) {
    var both = lo > 0 && hi < 24, w = Math.min(FADE_Z, (hi - lo) / (both ? 3 : 2)), out = ["interpolate", EASE, ["zoom"]];   // stops strictly ascending
    if (lo > 0) out.push(lo, 0, lo + w, base);
    if (hi < 24) out.push(hi - w, base, hi, 0);
    return out;
  }
  // 4. the country chip, the county chip, the county label, then the kommun chips (js/zones.js): each one is at full strength until the next one
  // is there (at a border of two layers the map fades the new signs in by itself, 300 ms)
  function full() { return [0, 1, 24, 1]; }
  var OVER = { "olnu-zc-lbl": full, "olnu-zl-lblc": full, "olnu-zl-lbl": function (lo, hi) { return [hi - 0.25, 1, hi, 0]; } };
  // a layer with its OWN zoom ramp (plain numbers) that is still cut at an edge: put a 0 stop at that edge, the ramp stays
  function edges(m, id, p, lo, hi) {
    if (p[0] !== "interpolate" || !Array.isArray(p[2]) || p[2][0] !== "zoom") return 0;
    var st = p.slice(3), i; for (i = 0; i < st.length; i++) if (typeof st[i] !== "number") return 0;
    var q = p.slice(0, 3), s = st.slice(), ch = false;
    if (lo > 0 && s[0] > lo + 0.01 && s[1] > 0) { s = [lo, 0, Math.min(lo + FADE_Z, (lo + s[0]) / 2), s[1]].concat(s); ch = true; }
    var L = s.length;
    if (hi < 24 && s[L - 2] < hi - 0.01 && s[L - 1] > 0) { s = s.concat([Math.max(hi - FADE_Z, (hi + s[L - 2]) / 2), s[L - 1], hi, 0]); ch = true; }
    if (!ch) return 0;
    try { m.setPaintProperty(id, "icon-opacity", q.concat(s)); stats.layers[id] = [lo, hi]; return 1; } catch (e) { return 0; }
  }
  // The layers we look at: a fixed list + glmap.js's own list. NO getStyle(): it copies the whole real Mapbox style
  // (hundreds of layers); on CI one copy right after a tap split a double tap (mapfix I-108). getLayer / getPaintProperty
  // read one layer each: cheap.
  var IDS = ["olnu-place", "olnu-zl-lblq", "olnu-zl-lbl", "olnu-zl-lblc", "olnu-zc-lbl", "olnu-zk-lbl", "pn-sb-pin"];
  function ids() {
    var out = IDS.slice(); try { if (W.GLBARS && W.GLBARS._layers) W.GLBARS._layers().forEach(function (id) { if (out.indexOf(id) < 0) out.push(id); }); } catch (e) {}
    ["dote", "dot", "dotb1", "dotb2", "lbl", "full", "crowd", "cdote", "cdot", "cdotb1", "cdotb2", "cl"].forEach(function (k) { if (out.indexOf("olnu-bar-" + k) < 0) out.push("olnu-bar-" + k); });
    return out;
  }
  function apply(m) {
    m = m || gm(); if (!m || !m.getLayer || !m.style) return 0;
    var n = 0; stats.runs++;
    ids().forEach(function (id) {
      var l; try { l = m.getLayer(id); } catch (e) { l = null; }
      if (!l || l.type !== "symbol" || !ID_RE.test(id)) return;
      if (m.__x8dim && m.__x8dim[id]) return;   // x8.js saved view (A4b) dims this layer with a plain number: leave it
      var lo = l.minzoom || 0, hi = l.maxzoom == null ? 24 : l.maxzoom; if (lo <= 0 && hi >= 24) return;
      var p; try { p = m.getPaintProperty(id, "icon-opacity"); } catch (e) { return; }
      var ov = OVER[id] && ["interpolate", EASE, ["zoom"]].concat(OVER[id](lo, hi));
      if (ov) { bases[id] = 1; if (JSON.stringify(ov) !== JSON.stringify(p)) try { m.setPaintProperty(id, "icon-opacity", ov); n++; stats.layers[id] = [lo, hi]; } catch (e) {} return; }
      if (p != null && !ours(p) && hasZoom(p)) { n += edges(m, id, p, lo, hi); return; }   // its own zoom ramp (zones.js län names): add the missing edge
      var base = baseOf(p); if (base === 0) return;       // an invisible layer (glmap.js blockers)
      bases[id] = typeof base === "number" ? base : 1;
      var want = ramp(lo, hi, base);
      if (JSON.stringify(want) === JSON.stringify(p)) return;
      try { m.setPaintProperty(id, "icon-opacity", want); n++; stats.layers[id] = [lo, hi]; } catch (e) {}
    });
    stats.ramped += n;
    return n;
  }
  // "styledata" can come often (paint changes of other modules): at most one pass per GAP ms, never while the map
  // moves (no work in a gesture), in idle time where the browser has it.
  var hooked = null, tmr = 0, last = 0, GAP = 1200;
  function soon() {
    if (tmr) return;
    tmr = setTimeout(function () {
      tmr = 0; var m = hooked; if (!m) return;
      if (m.isMoving && m.isMoving()) { m.once("idle", soon); return; }
      var wait = last + GAP - Date.now(); if (wait > 0) { tmr = setTimeout(function () { tmr = 0; soon(); }, wait); return; }
      last = Date.now();
      if (W.requestIdleCallback) W.requestIdleCallback(function () { apply(m); }, { timeout: 1000 }); else apply(m);
    }, 60);
  }
  function hook() {
    var m = gm(); if (!m || m === hooked || !m.on) return !!m;
    hooked = m; m.on("styledata", soon); soon(); return true;
  }

  // 2. pill hysteresis: glmap.js sync() calls begin() once per pass, keep(id) for each pill it shows, inset(id) for the box
  var prev = {}, cur = {};
  function begin() { prev = cur; cur = {}; }
  function keep(id) { cur[String(id)] = 1; }
  function inset(id) { return prev[String(id)] ? 2 + KEEP_PX : 2; }

  // 3. a NEW people pin / cluster (mbx.js MarkerClusterGroup adds .mbx-in) fades in; a kept one does not change at all.
  //    Motion tokens (pnds.css); reduced motion = no fade.
  (function () { var s = D.createElement("style"); s.id = "mapfade-css";
    s.textContent = ".leaflet-marker-icon.mbx-in{animation:mbxIn var(--m-3) var(--e-std) both}@keyframes mbxIn{from{opacity:0}}" +
      "@media (prefers-reduced-motion:reduce){.leaflet-marker-icon.mbx-in{animation:none}}";
    (D.head || D.documentElement).appendChild(s); })();

  D.addEventListener("basemap:change", function () { setTimeout(hook, 0); });
  var tries = 0; (function retry() { if (!hook() && tries++ < 60) setTimeout(retry, 500); })();

  W.MAPFADE = { apply: apply, base: baseOfLayer, begin: begin, keep: keep, inset: inset, stats: stats, FADE_Z: FADE_Z, KEEP_PX: KEEP_PX, _ramp: ramp, _hook: hook };
  if (W.PN && W.PN.mod) W.PN.mod("MAPFADE");
})();
