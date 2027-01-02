/* Öl Nu — 🗺️ GLBARS: bar markers, heat and clouds drawn INSIDE the Mapbox GL map (CONTRACT "KARTSTIL 5 · GL-markörer").
   window.GLBARS. No mods hooks, no RPC, no new button. app.js calls GLBARS.attach() once, GLBARS.sync() after every tier pass
   (tiersNow: render, renderPlainBars, moveend, popupopen / popupclose) and GLBARS.heat() from renderHeat(); clouds.js calls
   GLBARS.clouds() from its redraw. Owner speed data: zoom was the #1 hang (hundreds of DOM markers + a heat canvas redrawn
   every zoom frame). In GL they move with the map in the same frame (zoom, pan, pinch), with no per-frame JS.
   - ON only while the Mapbox map is the base map and its style has loaded. Off (the silent raster fallback) = everything
     as before: Leaflet DOM markers, leaflet.heat canvas, the clouds canvas.
   - Model stays in app.js: the Leaflet bar markers (hotbars / bars panes) are still made, keep their popup, ids, olnuC
     composite and TIERS classes, but their panes are display:none (html[data-glbars]). This module mirrors them:
     each marker's icon HTML is parsed once (cached) into a state (type glyph, hot / lit ring, people pill with level /
     friend / me, crowd word, 🚶, 🏰 label, 👑, 🪖 n, 🚪 n, 📅 badge, price tag, name) and drawn on a canvas as ONE image
     per state (pixel ratio 2, cached by key, unused ones pruned). TIERS decides dot / full as before (tiers.js unchanged).
   - Layers (one GeoJSON source per kind, all above the Mapbox labels, under every remaining DOM marker):
       olnu-clouds (circle, blur 1, metres by zoom like clouds.js, alpha = age fade over 3 days) <
       olnu-heat (heatmap: radius = 10–500 m by zoom with the 40–46 px far-out floor, per-view colour scale like leaflet.heat) <
       olnu-bar-dot (dots; zoom rules of tiers.js: none < z12.5, empty ones from z14) <
       olnu-bar-lbl (name text of full pills; GL collision hides a label that would touch a pill or a higher label) <
       olnu-bar-full (full pills, highest priority on top; the selected bar 1.25× and on top).
   - Tap: Leaflet "preclick" (the DOM markers still above, e.g. people pins, take their own taps first) → queryRenderedFeatures
     (full: its box, dot: 44 × 44 px) → a click on the matching part of that bar's hidden marker (pill → 🍺 Folk här fold,
     🪖 → call-outs, 🚪 → check-ins, 👑 → stammis) = the normal bar sheet. map3d.js skips a tap that was used here.
   - Still DOM (drawn over the GL map, unchanged): people pins + clusters, 📍 mypins, 🏟️ arena chips, 🍽️ restaurant dots,
     📨 invite chips, me-dot, demo town pills. Static in GL: pill glow pulses, the 🪖 pulse (battery; ≤ 2 Hz rule kept). */
(function () {
  "use strict";
  var A = null, map = null, on = false, gm = null, hooked = null, layersReady = false;
  var SRC_B = "olnu-bars", SRC_H = "olnu-heat", SRC_C = "olnu-clouds";
  var L_PLACE = "olnu-place", L_PDOT = "olnu-pdot", L_DOTB1 = "olnu-bar-dotb1", L_DOTB2 = "olnu-bar-dotb2", L_DOT = "olnu-bar-dot", L_DOTE = "olnu-bar-dote", L_LBL = "olnu-bar-lbl", L_FULL = "olnu-bar-full", L_HEAT = "olnu-heat", L_CLOUD = "olnu-clouds";
  var L_CROWD = "olnu-bar-crowd", L_FRI = "olnu-bar-fri", L_FRB = "olnu-bar-frb";   // maplight: the town-view "town crowd" lanterns (bars with people that would sit on each other) · lane people: the full pill of a bar where a friend is, above every other bar layer
  // maplight (I-115): is the map light on (js/barlight.js; kill switch PN.CFG.barlight / ?barlight=0)? Off = the look before it.
  function BL() { var b = window.BARLIGHT; return b && b.on && b.on() ? b : null; }
  // mbx: images at the phone's own pixel ratio (2 or 3): crisp on 3x screens (was always 2x)
  var R = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1))), FONT = '"Chakra Petch", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  var EMPTY = { type: "FeatureCollection", features: [] };
  var stats = { syncs: 0, ms: 0, last: 0, feats: 0, imgs: 0, made: 0, taps: 0, heatPts: 0, cloudPts: 0 };

  function bm() { return window.BASEMAP; }
  function glm() { try { var b = bm(); return b && b.isMapbox() && b.mapbox() ? b.mapbox().getMapboxMap() : null; } catch (e) { return null; } }

  /* ---------- marker HTML → state (cached) ---------- */
  var box = document.createElement("div"), stCache = new Map();
  function txt(el) { return el ? String(el.textContent || "").replace(/\s+/g, " ").trim() : ""; }
  function parse(html, cls) {
    var k = cls + "|" + html, s = stCache.get(k); if (s) return s;
    box.innerHTML = html;
    var q = function (sel) { return box.querySelector(sel); };
    var ico = q(".bar-ico"), pill = q(".pill"), m = ico && /ic-t-([\w-]+)/.exec(ico.className);
    s = { k: m ? m[1] : "pub", hot: /\bcm-hot\b/.test(cls), lit: /\bcm-lit\b/.test(cls), name: txt(q(".cm-lbl")).slice(0, 40) };
    if (pill) {
      var pc = pill.className;
      s.p = { l: /\bp2\b/.test(pc) ? 2 : /\bp1\b/.test(pc) ? 1 : 0, f: /\bpf\b/.test(pc), m: /\bpm\b/.test(pc), a: /\bpa\b/.test(pc),
        n: txt(pill.querySelector(".pn")), e: !!pill.querySelector(".pe"), o: txt(pill.querySelector(".po")), u: !!pill.querySelector(".pe-ppl"), q: /\bpq\b/.test(pc), ft: txt(pill.querySelector(".pft")) };   // ds31 friends' totals   // gw: pq = < 3 people
      var cr = pill.querySelector(".bm-crowd"); if (cr) s.cw = [txt(cr), (/\bc(\d)\b/.exec(cr.className) || [0, 2])[1]];
      if (pill.querySelector(".bm-q")) s.q = 1;
      var fl = pill.querySelector(".bm-flag"); if (fl) s.fl = [txt(fl), /\bmine\b/.test(fl.className) ? 1 : 0];
    }
    if (q(".cm-king")) s.king = 1;
    var cf = q(".cm-flag"); if (cf) s.cf = /\bmine\b/.test(cf.className) ? 2 : 1;
    var rl = q(".cm-rally"); if (rl) s.rl = [txt(rl.querySelector("b")), /\bme\b/.test(rl.className) ? 1 : 0];
    var ci = q(".cm-ci"); if (ci) s.ci = txt(ci.querySelector("b"));
    var ev = q(".bi-ev"); if (ev) s.ev = txt(ev).slice(0, 4);
    var tg = q(".bi-tag"); if (tg) s.tg = txt(tg).slice(0, 12);
    box.innerHTML = "";
    if (stCache.size > 3000) stCache.clear();
    stCache.set(k, s);
    return s;
  }

  /* map BR1: the glyph = the venue type (bar.vt, else window.PNVTYPE from type + name); the state from the marker HTML is
     shared (cached): a typed copy per (state, type), so images stay shared by bars with the same look */
  var vtCache = typeof WeakMap === "function" ? new WeakMap() : null;
  function withVt(s, bar) {
    if (!bar || bar.arena || bar.place || !vtCache) return s;
    var V = window.PNVTYPE, k = bar.vt || (V && V.of ? (bar.vt = V.of(bar)) : null); if (!k || k === s.k) return s;
    var m = vtCache.get(s); if (!m) { m = {}; vtCache.set(s, m); }
    return m[k] || (m[k] = Object.assign({}, s, { k: k }));
  }
  // name badges: s uteservering (in season, Apr–Sep; olnu.map.ute = 1 / 0 for tests) · n live music · h HBTQ+ · r rooftop
  function season() { try { var v = localStorage.getItem("olnu.map.ute"); if (v === "1") return true; if (v === "0") return false; } catch (e) {} var mo = new Date().getMonth() + 1; return mo >= 4 && mo <= 9; }
  var ROOF_RX = /(takterrass|rooftop|roof ?top|sky ?bar)/i;
  function attrsOf(b, sun) {
    if (!b || b.arena || b.place) return ""; var a = "";
    if (sun && (b.outdoor === 1 || b.outdoor === true || b.type === "biergarten")) a += "s";
    if (b.live) a += "n"; if (b.lgbtq) a += "h"; if (b.roof || ROOF_RX.test(b.name || "")) a += "r";
    return a.slice(0, 2);
  }
  /* ---------- drawing (canvas, CSS px around the bar point) ---------- */
  var glyphs = {};
  function glyph(k) {
    if (glyphs[k]) return glyphs[k];
    var ty = window.ICONS && window.ICONS.type ? window.ICONS.type(k) : { g: "beer-stein", c: "#E58A00" };
    var raw = (window.ICONS && window.ICONS._glyphs && window.ICONS._glyphs[ty.g + "-f"]) || "", ps = [], re = /\sd="([^"]+)"/g, mm;
    while ((mm = re.exec(raw))) { try { ps.push(new Path2D(mm[1])); } catch (e) {} }
    return (glyphs[k] = { c: ty.c, p: ps });
  }
  var mc = document.createElement("canvas").getContext("2d");
  function tw(s, font) { mc.font = font; return mc.measureText(s).width; }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function chip(ops, parts, sel, cx, cy, text, o) {   // small dark chip with emoji + number (🪖 3, 🚪 2)
    var f = "700 12px " + FONT, w = Math.ceil(tw(text, f)) + 10, h = 18, x = cx - w / 2, y = cy - h / 2;
    if (o && o.right) x = o.right - w;
    var bb = [x, y, x + w, y + h];
    ops.push({ bb: bb, fn: function (g) {
      rr(g, x, y, w, h, 9); g.fillStyle = "rgba(10,15,28,.92)"; g.fill();
      g.lineWidth = 1.5; g.strokeStyle = o && o.col || "rgba(255,255,255,.55)"; g.stroke();
      g.font = f; g.fillStyle = "#fff"; g.textBaseline = "middle"; g.textAlign = "center"; g.fillText(text, x + w / 2, y + h / 2 + 0.5);
    } });
    if (sel) parts.push({ sel: sel, bb: bb });
  }
  function emoji(ops, parts, sel, cx, cy, e, size) {
    var bb = [cx - size / 2 - 1, cy - size / 2 - 1, cx + size / 2 + 1, cy + size / 2 + 1];
    ops.push({ bb: bb, fn: function (g) {
      g.font = size + "px " + FONT; g.textAlign = "center"; g.textBaseline = "middle";
      g.shadowColor = "rgba(0,0,0,.9)"; g.shadowBlur = 2; g.shadowOffsetY = 1; g.fillText(e, cx, cy); g.shadowColor = "transparent"; g.shadowBlur = 0; g.shadowOffsetY = 0;
    } });
    if (sel) parts.push({ sel: sel, bb: bb });
  }
  // mapart (js/mapart.js, window.PNPINS): the new marker art, same input / output as build() / buildLabel() below
  function GH() { return window.PN && window.PN.glhit && window.PN.glhit.partAt ? window.PN.glhit : null; } function art() { var P = window.PNPINS; if (P && P.build && P.setRatio && !P._r) { P.setRatio(R); P._r = R; } return P && P.build ? P : null; }
  function build(s, mode, hi, extra) {
    var P = art();
    if (P) { try { var r = P.build(s, mode, hi, extra); stats.made++; return { data: r.data, ox: r.ox, oy: r.oy, bottom: r.bottom, parts: r.parts }; }   // (one part per face: mapart.js friendRow)
      catch (e) { if (extra && extra.faces && extra.faces.some(function (f) { return f.img; })) throw e; } }
    return build0(s, mode, hi);
  }
  // mode: "d" dot · "f" full · "x" full in the town view (z < 12.5: no disc, like .olnu-zxlo)
  function build0(s, mode, hi) {
    var ops = [], parts = [], full = mode !== "d", D = hi ? 32 : 24, gs = hi ? 18 : 14;   // map B9: dot = full disc
    if (mode !== "x") {
      var gl = glyph(s.k), ring = s.hot ? "#ffc24d" : s.lit ? "#3ddc84" : null, rad = D / 2;
      ops.push({ bb: [-rad - 3, -rad - 3, rad + 3, rad + 4], fn: function (g) {
        g.beginPath(); g.arc(0, 1, rad + (ring ? 2.5 : 1), 0, 6.2832); g.fillStyle = "rgba(0,0,0,.45)"; g.fill();
        if (ring) { g.beginPath(); g.arc(0, 0, rad + 2, 0, 6.2832); g.fillStyle = ring; g.fill(); }
        g.beginPath(); g.arc(0, 0, rad, 0, 6.2832); g.fillStyle = "#fff"; g.fill();
        g.beginPath(); g.arc(0, 0, rad - (full ? 2 : 1.6), 0, 6.2832); g.fillStyle = gl.c; g.fill();
        g.save(); g.translate(-gs / 2, -gs / 2); g.scale(gs / 256, gs / 256); g.fillStyle = "#fff"; gl.p.forEach(function (p) { g.fill(p); }); g.restore();
      } });
      parts.push({ sel: ".bar-ico", bb: [-rad, -rad, rad, rad] });
    }
    if (full) {
      if (s.p) {
        var p = s.p, py = hi ? 30 : 23, fB = "700 13px " + FONT, segs = [];
        if (p.q) segs.push([I18N.L("Lugnt", "Chill"), "#cfc6b4"]);   // gw: honest crowd, no count below 3
        else if (p.n && p.n !== "0") { segs.push([p.n, p.m ? "#ffe08a" : "#ffc24d"]); if (p.e) segs.push([p.u ? " 👥" : " 🍺", "#fff"]); if (p.o) segs.push([" " + p.o, "#d9b8ff"]); }
        else if (p.o) segs.push([p.o.replace(/^·\s*/, ""), "#d9b8ff"]);
        else segs.push([p.n || "0", "#ffc24d"]);
        var tws = segs.map(function (x) { return tw(x[0], fB); }), tot = tws.reduce(function (a, b) { return a + b; }, 0);
        var pw = Math.ceil(tot) + 16, ph = 24, px = -pw / 2, top = py - ph / 2;
        ops.push({ bb: [px - 4, top - 4, px + pw + 4, top + ph + 6], fn: function (g) {
          rr(g, px, top, pw, ph, 12);
          g.fillStyle = p.m ? "rgba(58,38,0,.95)" : "rgba(24,18,6,.95)";
          if (p.l === 1) { g.shadowColor = "rgba(255,122,26,.85)"; g.shadowBlur = 8; }
          else if (p.l === 2) { g.shadowColor = "rgba(255,59,59,.8)"; g.shadowBlur = 10; }
          else { g.shadowColor = "rgba(0,0,0,.5)"; g.shadowBlur = 5; g.shadowOffsetY = 2; }
          g.fill(); g.shadowColor = "transparent"; g.shadowBlur = 0; g.shadowOffsetY = 0;
          if (p.l === 2) { rr(g, px - 2, top - 2, pw + 4, ph + 4, 14); g.lineWidth = 2; g.strokeStyle = "#fff"; g.stroke(); }
          rr(g, px, top, pw, ph, 12); g.lineWidth = p.l === 2 ? 2 : 1.5; g.strokeStyle = p.l === 2 ? "#ff3b3b" : p.l === 1 ? "#ff7a1a" : "#f5a623";
          if (p.a) g.setLineDash([3, 2]); g.stroke(); g.setLineDash([]);
          if (p.f) { rr(g, px + 1.5, top + 1.5, pw - 3, ph - 3, 10.5); g.lineWidth = 2; g.strokeStyle = "#3ddc84"; g.stroke(); }
          g.font = fB; g.textBaseline = "middle"; g.textAlign = "left";
          var x = px + 8; segs.forEach(function (sg, i) { g.fillStyle = sg[1]; g.fillText(sg[0], x, py + 0.5); x += tws[i]; });
          if (p.f) { g.beginPath(); g.arc(px + pw - 1, top + 1, 4, 0, 6.2832); g.fillStyle = "#3ddc84"; g.fill(); g.lineWidth = 1.5; g.strokeStyle = "#0a0f1c"; g.stroke(); }
        } });
        parts.push({ sel: ".pill", bb: [px, top, px + pw, top + ph] });
        if (s.cw) {
          var fC = "700 12px " + FONT, cw = tw(s.cw[0], fC), cx0 = px + pw + 4, col = s.cw[1] === "1" ? "#8fd19e" : s.cw[1] === "3" ? "#ff6b5b" : "#ffc24d";
          ops.push({ bb: [cx0 - 1, py - 10, cx0 + cw + 11, py + 10], fn: function (g) {
            rr(g, cx0, py - 9, cw + 10, 18, 4); g.fillStyle = "rgba(10,15,28,.88)"; g.fill(); g.lineWidth = 1; g.strokeStyle = col; g.stroke();
            g.font = fC; g.textBaseline = "middle"; g.textAlign = "left"; g.fillStyle = col; g.fillText(s.cw[0], cx0 + 5, py + 0.5);
          } });
          parts.push({ sel: ".pill", bb: [cx0, py - 9, cx0 + cw + 10, py + 9] });   // glfix: the crowd word is part of the pill tap
        }
        if (s.q) emoji(ops, parts, ".pill", px + pw + 2, top - 4, "🚶", 12);
        if (s.fl) chip(ops, parts, ".pill", 0, py, s.fl[0], { right: px - 4, col: s.fl[1] ? "#3ddc84" : "#f5a623" });
      }
      if (mode !== "x") {
        var r2 = D / 2;
        if (s.king) emoji(ops, parts, ".cm-king", -r2 + 1, -r2 - 2, "👑", hi ? 14 : 13);
        if (s.ev) emoji(ops, parts, null, -r2 - 1, -r2 + 4, s.ev, hi ? 13 : 11);
        if (s.cf) chip(ops, parts, ".cm-flag", r2 + 12, hi ? -2 : 4, "🏰", { col: s.cf === 2 ? "#3ddc84" : null });
        if (s.ci) chip(ops, parts, ".cm-ci", 0, 0, "🚪" + s.ci, { right: -r2 - 4 });
        if (s.tg) {
          var fT = "700 10px " + FONT, tgw = Math.ceil(tw(s.tg, fT)) + 8, tx = -r2 + D * 0.62, ty = -r2 - 9;
          ops.push({ bb: [tx, ty, tx + tgw, ty + 14], fn: function (g) {
            rr(g, tx, ty, tgw, 14, 7); g.fillStyle = "#f5a623"; g.fill(); g.font = fT; g.fillStyle = "#241300"; g.textBaseline = "middle"; g.textAlign = "left"; g.fillText(s.tg, tx + 4, ty + 7.5);
          } });
        }
      }
      if (s.rl) chip(ops, parts, ".cm-rally", (mode === "x" ? 0 : D / 2) + 14, mode === "x" ? 0 : -D / 2, "🪖" + s.rl[0], { col: s.rl[1] ? "#3ddc84" : "#ff7a1a" });
    }
    var b = [1e9, 1e9, -1e9, -1e9];
    ops.forEach(function (o) { b[0] = Math.min(b[0], o.bb[0]); b[1] = Math.min(b[1], o.bb[1]); b[2] = Math.max(b[2], o.bb[2]); b[3] = Math.max(b[3], o.bb[3]); });
    if (!ops.length) b = [-1, -1, 1, 1];
    var ox = Math.ceil(-b[0]) + 1, oy = Math.ceil(-b[1]) + 1, W = Math.ceil(b[2]) + ox + 1, H = Math.ceil(b[3]) + oy + 1;
    var cv = document.createElement("canvas"); cv.width = W * R; cv.height = H * R;
    var g = cv.getContext("2d"); g.scale(R, R); g.translate(ox, oy);
    ops.forEach(function (o) { g.save(); o.fn(g); g.restore(); });
    stats.made++;
    return { data: g.getImageData(0, 0, W * R, H * R), ox: ox, oy: oy, bottom: b[3], parts: parts };
  }
  // the name under a full pill (GL text needs glyphs the Standard root style does not have: drawn as an image, same font as before)
  function buildLabel(name, at, tone) {
    var P = art();
    if (P) { try { var r = P.buildLabel(name, at, tone); stats.made++; return { data: r.data, w: r.data.width / R, h: r.data.height / R }; } catch (e) {} }
    var f = "600 13px " + FONT, t = name, w = tw(t, f);
    while (w > 140 && t.length > 3) { t = t.slice(0, -2).replace(/\s+$/, "") + "…"; w = tw(t, f); }
    var W = Math.ceil(w) + 6, Hh = 18, cv = document.createElement("canvas"); cv.width = W * R; cv.height = Hh * R;
    var g = cv.getContext("2d"); g.scale(R, R); g.font = f; g.textAlign = "center"; g.textBaseline = "middle";
    g.lineJoin = "round"; g.lineWidth = 3.2; g.strokeStyle = "rgba(0,0,0,.88)"; g.strokeText(t, W / 2, Hh / 2 + 0.5);
    g.fillStyle = "#f3f0e8"; g.fillText(t, W / 2, Hh / 2 + 0.5);
    stats.made++;
    return { data: g.getImageData(0, 0, W * R, Hh * R), w: W };
  }
  var lwCache = {};
  function labelW(name) {   // the drawn width of a name image (CSS px), for rects()
    if (lwCache[name]) return lwCache[name];
    var k0 = keyOf(name, "l", 0); if (imgs[k0] && imgs[k0].w) return (lwCache[name] = imgs[k0].w);
    var f = "600 13px " + FONT, t = name, w = tw(t, f);
    while (w > 140 && t.length > 3) { t = t.slice(0, -2).replace(/\s+$/, "") + "…"; w = tw(t, f); }
    if (Object.keys(lwCache).length > 2000) lwCache = {};
    return (lwCache[name] = Math.ceil(w) + 6);
  }
  function label(m, name, at, tone) {   // maplight: tone "w" = a busy bar (lantern step 2-3), "q" = nobody there
    var k = keyOf(name + (at ? "|" + at : "") + (tone ? "~" + tone : ""), "l", 0), im = imgs[k];   // map BR1: + name badges
    if (!im) { im = imgs[k] = buildLabel(name, at, tone); im.k = k; }
    if (!m.hasImage(k)) m.addImage(k, im.data, { pixelRatio: R });
    return im;
  }
  // GeoJSON properties cannot carry arrays into the GL tiles (they arrive as strings): icon offsets are an index into a
  // small table that the layers read through a "match" expression (re-set only when a new offset shows up).
  var offs = [], offIx = {}, offsDirty = false;
  function offIndex(x, y) {
    var k = x + "," + y; if (offIx[k] != null) return offIx[k];
    offIx[k] = offs.length; offs.push([x, y]); offsDirty = true; return offIx[k];
  }
  function offExpr() {
    var e = ["match", ["get", "oi"]];
    offs.forEach(function (o, i) { e.push(i, ["literal", o]); });
    e.push(["literal", [0, 0]]);
    return offs.length ? e : ["literal", [0, 0]];
  }
  var imgs = {}, IMG_MAX = 240;   // glfix: a full pill image is ~130 KB (pixel ratio 2) here AND in Mapbox's atlas: keep fewer unused ones
  function keyOf(s, mode, hi, extra) {
    // mapart P1: the name is NOT on the bar image (the label is its own image) → not in the key, so bars with the same
    // state share one image (was one image per bar: 655 images, ~58 ms per sync)
    var str = JSON.stringify(Object.assign({}, s, { name: 0 })) + mode + (hi ? 1 : 0) + (extra && extra.sel ? "s" : "") +
      (extra && extra.lv ? "L" + extra.lv : "") + (extra && extra.noMe && s.p && s.p.m ? "o" : "") + (extra && extra.fk ? "F" + extra.fk : ""), h = 2166136261;   // maplight: lantern step, faces
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return "gb" + (h >>> 0).toString(36) + str.length.toString(36);
  }
  function image(m, s, mode, hi, extra) {
    var k = keyOf(s, mode, hi, extra), im = imgs[k];
    if (!im) {
      try { im = build(s, mode, hi, extra); }
      catch (e) { faceBad = true; im = build(s, mode, hi, Object.assign({}, extra, { faces: (extra.faces || []).map(function () { return {}; }) })); }   // a browser that will not read a face image back: person glyphs
      imgs[k] = im; im.k = k;
    }
    if (!m.hasImage(k)) m.addImage(k, im.data, { pixelRatio: R });
    return im;
  }

  /* ---------- layers ---------- */
  // leaflet.heat gradient, shifted down: one lone point (weight ≥ 0.42 × intensity × the 0.4 kernel peak ≈ 0.2) = amber, as before
  var DOT_Z = 12.5, DOTE_Z = 14;   // Leaflet zooms (tiers.js): dots from 12.5, empty dots from 14
  // map B9: dot sprites are drawn at the full disc size (28): icon-size follows the full images' zoom tiers (town view 24,
  // Leaflet z >= 16 32), × 1.25 for the selected bar. So a dot and a full pill of the same zoom have the same icon.
  // map M2 (owner: "sizes jump in steps"): every bar image is drawn ONCE at the z >= 16 size; ONE smooth ramp scales them all
  // (dots, pills, badges, names, cluster dots). ZK = [GL zoom, scale]; zk(Leaflet zoom) is the same ramp in JS (taps, boxes).
  var ZK = [[11, 0.75], [14, 0.875], [15, 1]];
  function zk(zl) { var g = zl - 1, i; if (g <= ZK[0][0]) return ZK[0][1];
    for (i = 1; i < ZK.length; i++) if (g <= ZK[i][0]) return ZK[i - 1][1] + (ZK[i][1] - ZK[i - 1][1]) * (g - ZK[i - 1][0]) / (ZK[i][0] - ZK[i - 1][0]);
    return ZK[ZK.length - 1][1]; }
  var ICON_Z = ["interpolate", ["linear"], ["zoom"]]; ZK.forEach(function (s) { ICON_Z.push(s[0], ["*", s[1], ["get", "sz"]]); });
  var DOT_SIZE = ICON_Z;
  // mapart P6: one warm hue family, a little softer at the top so pills stay readable over the hottest cells
  var HEAT_COL = ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(90,35,0,0)", 0.02, "rgba(90,35,0,0)", 0.08, "rgba(194,101,10,0.42)",
    0.2, "rgba(245,166,35,0.70)", 0.4, "rgba(255,122,26,0.80)", 0.68, "rgba(255,72,60,0.85)", 1, "rgba(255,236,200,0.88)"];
  // maplight (I-115): with the street light on, the cloud is ONE amber hue and only for the zoomed-out view: it fades out
  // from GL zoom 13.6 to 14.6 (Leaflet 14.6-15.6); at street zoom the street light, the halo and the lantern pin say it.
  var HEAT_COL_1 = ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(245,166,35,0)", 0.02, "rgba(245,166,35,0)", 0.08, "rgba(245,166,35,0.10)",
    0.25, "rgba(245,166,35,0.38)", 0.6, "rgba(255,190,90,0.62)", 1, "rgba(255,214,140,0.78)"];
  var HEAT_OP = ["interpolate", ["linear"], ["zoom"], 8.4, 0.12, 9.6, 1, 12, 1, 14, 0.6, 15, 0.45, 16, 0];   // ds44: no heat blob over the lit houses (Leaflet ≥ 17)
  var HEAT_OP_1 = ["interpolate", ["linear"], ["zoom"], 8.4, 0.12, 9.6, 1, 13.6, 1, 14.6, 0];
  /* ---------- mapart P2: the static marker images (dots, dot badges, place dots) from one sprite sheet ---------- */
  /* mbx: the static images (dots per type and state, dot badges) are drawn HERE from the same PNPINS art as the full markers,
     at this phone's pixel ratio. Before, a prebuilt sprite sheet had dots for 8 bar types only: every other type (restaurant,
     café, fast food, arenas …) fell back to the beer dot, so Blackstone (a restaurant) was a beer zoomed out and a
     restaurant zoomed in (owner 2026-11-07). Now every type has its own dot from the same source field (bar.type). */
  var spr = { ok: false, p: null, names: {}, sheet: null };
  function symmetric(ops) { var P = window.PNPINS, b = P.bboxOf(ops), m = Math.ceil(Math.max(-b[0], -b[1], b[2], b[3])); return [-m, -m, m, m]; }
  function loadSprite(m) {
    var P = window.PNPINS, G = window.PNGLYPHS; if (!P || !G || !P.barOps || !P.raster) return;
    if (!spr.sheet) {
      var imgs0 = {}, cats = (G.CATS || []).concat(G.PLACES || [], G.ARENAS || []);
      var put = function (n, ops) { var r = P.raster(ops, R, symmetric(ops)); imgs0[n] = { data: r.canvas.getContext("2d").getImageData(0, 0, r.canvas.width, r.canvas.height), pixelRatio: R }; };
      // a1map I-08: the quiet dot's image = its disc (+ the 1 px edge), no shadow margin: GL collision then hides a quiet dot only
      // when the discs really touch (the margin made a 36 px box round a 28 px disc: icons hid while there was room)
      var tight = function (n, ops) { var e = window.PNTOKENS.size.dot / 2 + window.PNTOKENS.size.edge, r = P.raster(ops, R, [-e, -e, e, e]);
        imgs0[n] = { data: r.canvas.getContext("2d").getImageData(0, 0, r.canvas.width, r.canvas.height), pixelRatio: R }; };
      cats.forEach(function (c) {
        tight("dot-" + c + "-quiet", P.barOps({ k: c }, "d", false).ops);
        put("dot-" + c + "-busy", P.barOps({ k: c, p: {}, hot: true }, "d", false).ops);
        put("dot-" + c + "-lit", P.barOps({ k: c, lit: true }, "d", false).ops);
      });
      ["friend", "friend-l", "king", "king-l", "stammis", "stammis-l", "event", "queue"].forEach(function (k) { var o = P.badgeOps(k).ops; if (o.length) put("badge-" + k, o); });
      spr.sheet = imgs0; spr.put = put; stats.sprite = Object.keys(imgs0).length;
    }
    addSprite(m); spr.ok = true;
  }
  function addSprite(m) {   // (again after a style reload)
    var sh = spr.sheet; if (!sh || !m) return;
    Object.keys(sh).forEach(function (n) {
      spr.names[n] = 1;
      try { if (!m.hasImage(n)) m.addImage(n, sh[n].data, { pixelRatio: sh[n].pixelRatio }); } catch (x) {}
    });
  }
  // the dot sprite of a bar: navy disc, ring by state, category glyph (mapart tokens.typeMap) · maplight: + the lantern step (lv 1-3): that dot is drawn when a bar first needs it (14 types x 3 steps would be 42 idle images)
  function dotName(s, lv, m) {
    var P = window.PNPINS, c = P && P.cat ? P.cat(s.k) : "pub", st = (s.p || s.hot) ? "busy" : s.lit ? "lit" : "quiet", n = "dot-" + c + "-" + (lv ? "l" + lv + "-" + (s.lit && !s.p ? "lit" : "busy") : st);   // (the state stays the last word of the name: tests and B9 read it)
    if (lv && !spr.names[n] && spr.put && m) {
      try { spr.put(n, P.barOps(s.lit && !s.p ? { k: c, lit: true } : { k: c, p: {}, hot: true }, "d", false, { lv: lv }).ops); spr.names[n] = 1;
        if (!m.hasImage(n)) m.addImage(n, spr.sheet[n].data, { pixelRatio: spr.sheet[n].pixelRatio }); stats.sprite++; } catch (e) {}
    }
    return spr.names[n] ? n : "";
  }
  function ensure(m) {
    if (!m || !m.style || !m.style._loaded) return false;
    try {
      // glfix perf: points need no deeper tiles than GL 14 (Leaflet 15): deeper zooms over-zoom that tile, so a zoom-in cuts no
      // new tiles in the worker and does not re-place every symbol per level (Mapbox: lower maxzoom for point sources)
      [SRC_C, SRC_H, SRC_B].forEach(function (id) { if (!m.getSource(id)) m.addSource(id, { type: "geojson", data: EMPTY, buffer: 64, tolerance: 0, maxzoom: 14 }); });
      if (!m.getLayer(L_CLOUD)) m.addLayer({ id: L_CLOUD, type: "circle", source: SRC_C,
        paint: { "circle-color": "#c8d4ea", "circle-blur": 1, "circle-opacity": ["*", 0.62, ["get", "a"]], "circle-radius": 9, "circle-pitch-alignment": "map",
          "circle-emissive-strength": 1 } });
      if (!m.getLayer(L_HEAT)) m.addLayer({ id: L_HEAT, type: "heatmap", source: SRC_H,
        paint: { "heatmap-color": BL() ? HEAT_COL_1 : HEAT_COL, "heatmap-radius": 40, "heatmap-intensity": 1.25, "heatmap-weight": 1,
          "heatmap-opacity": BL() ? HEAT_OP_1 : HEAT_OP } });
      // maplight: the street light (slot "middle") and the halo (under every bar layer, over the cloud)
      if (BL()) try { window.BARLIGHT.ensure(m, m.getLayer(L_PLACE) ? L_PLACE : m.getLayer(L_DOTE) ? L_DOTE : undefined); } catch (e) {}
      var common = { "icon-image": ["get", "img"], "icon-anchor": "top-left", "icon-offset": offExpr(), "icon-size": ICON_Z,   // map M2
        "icon-allow-overlap": true, "icon-padding": 0, "symbol-sort-key": ["get", "sk"], "symbol-z-order": "auto",
        "icon-rotation-alignment": "viewport", "icon-pitch-alignment": "viewport" };
      // tiers.js zoom rules (Leaflet zoom = GL zoom + 1): no dots under z12.5, empty ones from z14 at 0.82. glfix: two layers with
      // a minzoom and CONSTANT paint (was one data-driven icon-opacity): no filter / paint work below the zoom, and no
      // per-feature paint arrays (Mapbox re-evaluated those on a light change against a stale GeoJSON tile: "feature index out of bounds")
      loadSprite(m); if (spr.sheet) addSprite(m);
      // mapart P2: dots = sprite images, centred on the bar point (no offset table); z ≥ 16 = icon-size 1.2 (no "hi" images).
      // mapart P3b: EVERY bar has its dot (full ones too, under the bigger full disc): when GL collision hides a pill, the dot stays.
      var dotLay = { "icon-image": ["get", "di"], "icon-anchor": "center", "icon-size": DOT_SIZE, "icon-allow-overlap": true, "icon-ignore-placement": true,
        "icon-padding": 0, "symbol-sort-key": ["get", "sk"], "symbol-z-order": "auto", "icon-rotation-alignment": "viewport", "icon-pitch-alignment": "viewport" };
      // a1map I-27: a bar's dot lives in ONE layer at every zoom and tier. "Pin" bars (people / check-ins / call-outs / 👑 / 📅:
      // they can be full pills zoomed out) keep their dot here (dh 1, always drawn); quiet bars have their dot in the cluster
      // source (cdote) whatever their tier. A tier change only adds / removes the pill over the dot: the icon never blinks.
      var isBar = ["all", ["<=", ["get", "t"], 1], ["==", ["get", "dh"], 1]];
      if (!m.getLayer(L_DOT)) m.addLayer({ id: L_DOT, type: "symbol", source: SRC_B, minzoom: DOT_Z - 1, filter: ["all", isBar, ["==", ["get", "e"], 0]],
        layout: dotLay, paint: { "icon-emissive-strength": 1 } });
      // 👑 / 📅 pins with nobody there: always drawn too (the quiet bars thin out in the cluster source, a1map I-08)
      if (!m.getLayer(L_DOTE)) m.addLayer({ id: L_DOTE, type: "symbol", source: SRC_B, minzoom: DOT_Z - 1, filter: ["all", isBar, ["==", ["get", "e"], 1]],
        layout: dotLay, paint: { "icon-opacity": 0.82, "icon-emissive-strength": 1 } }, L_DOT);
      // mapart P2: dot badges as 2 cheap layers (only on bars shown as a dot): friend here · crown (👑) / stammis
      var badge = function (id, img, filt, off) { if (!m.getLayer(id)) m.addLayer({ id: id, type: "symbol", source: SRC_B, minzoom: DOT_Z - 1, filter: ["all", ["==", ["get", "t"], 0], filt],
        layout: { "icon-image": img, "icon-anchor": "center", "icon-offset": off, "icon-size": DOT_SIZE, "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-padding": 0,
          "icon-rotation-alignment": "viewport", "icon-pitch-alignment": "viewport" }, paint: { "icon-emissive-strength": 1 } }, m.getLayer(L_LBL) ? L_LBL : undefined); };
      if (spr.sheet) {   // (only with the sprite images there; ensure() runs again when the sprite has loaded)
      // map B9: badge places on the 28 px dot disc (one size for quiet and busy dots)
      badge(L_DOTB1, "badge-friend", ["==", ["get", "bf"], 1], ["literal", [12, 12]]);   // map M2: on the 32 px image disc
      badge(L_DOTB2, ["get", "b2"], ["!=", ["get", "b2"], ""], ["match", ["get", "b2"], "badge-king", ["literal", [0, -18]], ["literal", [-12, 12]]]);
      }
      // restaurant dots (places.js) in GL, UNDER every bar layer and placed last: GL collision hides one that would touch a
      // pill or a name (same source as the bars: cross-source collisions are off in basemap.js)
      if (!m.getLayer(L_PLACE)) m.addLayer({ id: L_PLACE, type: "symbol", source: SRC_B, minzoom: PLACE_MINZ, filter: ["==", ["get", "t"], 2],
        layout: { "icon-image": ["get", "img"], "icon-anchor": "top-left", "icon-offset": offExpr(), "icon-allow-overlap": false, "icon-ignore-placement": false,
          "icon-padding": 0, "icon-rotation-alignment": "viewport", "icon-pitch-alignment": "viewport",
          "icon-size": ["interpolate", ["linear"], ["zoom"], 13, 0.6, 14, 0.8, 15, 1] }, paint: { "icon-emissive-strength": 1 } }, L_DOTE);   // c2speed I-50: small from Leaflet 14, full size from 16
      // crowd (2 Jan 2027, a reader: "a restaurant is missing"): an icon that has no room is still a small dot. It lies under the icons, so one sees it only then
      if (!m.getLayer(L_PDOT)) m.addLayer({ id: L_PDOT, type: "circle", source: SRC_B, minzoom: 14, filter: ["in", ["get", "t"], ["literal", [2, 6]]],
        paint: { "circle-radius": 2.8, "circle-color": "rgb(201,208,230)", "circle-stroke-width": 1.4, "circle-stroke-color": "rgb(10,15,36)", "circle-emissive-strength": 1, "circle-pitch-alignment": "viewport" } }, L_PLACE);
      // names: placed after the full pills (layer above = placed first), so a name that would touch a pill or a
      // higher-priority name is left out (the old placeLabels rule); dots never block a name (they ignore placement)
      if (!m.getLayer(L_LBL)) m.addLayer({ id: L_LBL, type: "symbol", source: SRC_B, minzoom: ZONE_Z - 1, filter: ["all", ["==", ["get", "t"], 1], ["!=", ["get", "li"], ""]],
        layout: { "icon-image": ["get", "li"], "icon-anchor": "top", "icon-offset": JSON.parse(JSON.stringify(offExpr()).replace('["get","oi"]', '["get","lo"]')), "icon-allow-overlap": false, "icon-ignore-placement": false,
          "icon-padding": 0, "symbol-sort-key": ["-", 0, ["get", "sk"]], "icon-rotation-alignment": "viewport", "icon-pitch-alignment": "viewport", "icon-size": ICON_Z },   // map M2: the name scales with its pill
        paint: { "icon-emissive-strength": 1 } });
      // mapart P3b: full pills are boxes on their REAL image (a name, layer under it, may not touch any pill or a better name).
      // a1map I-08: the pill never hides by GL collision (that hid the whole bar while there was room): sync() demotes a pill
      // that would touch another pill or another bar's icon to its dot at each tier pass; the icons (placed first) always win.
      if (!m.getLayer(L_FULL)) m.addLayer({ id: L_FULL, type: "symbol", source: SRC_B, minzoom: ZONE_Z - 1, filter: ["all", ["==", ["get", "t"], 1], ["!=", ["get", "nf"], 1]],   // zonesfix: not in the zones view
        layout: Object.assign({}, common, { "icon-allow-overlap": true, "icon-ignore-placement": false, "symbol-sort-key": ["get", "sk"] }), paint: { "icon-emissive-strength": 1 } });
      clEnsure(m);   // ds30: dot bars cluster when zoomed out
      // maplight: the town-crowd lanterns (zoomed out), over the pills · lane people: they and the bars with my friends stand above
      // the quiet dots and the cluster capsules too (a capsule "3" lay on the faces). L_FRB = the room it takes (blocks below, t 5), not seen, UNDER the dots: a name never touches the faces, but a restaurant beside them keeps its icon
      if (!m.getLayer(L_FRI)) [L_FRB, L_FRI].forEach(function (id) { m.addLayer({ id: id, type: "symbol", source: SRC_B, minzoom: ZONE_Z - 1, filter: id === L_FRB ? ["==", ["get", "t"], 5] : ["all", ["==", ["get", "t"], 1], ["==", ["get", "nf"], 1]],
        layout: Object.assign({}, common, { "icon-allow-overlap": true, "icon-ignore-placement": id === L_FRI }), paint: { "icon-emissive-strength": 1, "icon-opacity": id === L_FRI ? 1 : 0 } }, id === L_FRI ? undefined : L_FULL); }); else m.moveLayer(L_FRI);
      if (m.getLayer(L_CROWD)) m.moveLayer(L_CROWD); else m.addLayer({ id: L_CROWD, type: "symbol", source: SRC_B, minzoom: ZONE_Z - 1, filter: ["==", ["get", "t"], 3],   // zonesfix: not in the zones view
        layout: Object.assign({}, common, { "icon-allow-overlap": true, "icon-ignore-placement": false }), paint: { "icon-emissive-strength": 1 } });
      meEnsure(m);   // a1map I-28 → maplight: my marker, the TOP layer
      return true;
    } catch (e) { try { console.warn("olnu glmap", e && e.message); } catch (x) {} return false; }
  }

  /* ---------- bars ---------- */
  var peeking = false, meOn = false, byId = {}, lastSig = "", parts = {}, placeFeats = [], placeTap = null, placeById = {}, crowds = {}, crowdOf = {};
  function centred(im) {   // a dot image (canvas fallback when the sprite is not there) re-padded so the bar point is its centre
    if (im.cen) return im.cen;
    var W = im.data.width, H = im.data.height, ax = im.ox * R, ay = im.oy * R, hw = Math.ceil(Math.max(ax, W - ax)), hh = Math.ceil(Math.max(ay, H - ay));
    var cv = document.createElement("canvas"); cv.width = hw * 2; cv.height = hh * 2; cv.getContext("2d").putImageData(im.data, hw - ax, hh - ay);
    return (im.cen = cv.getContext("2d").getImageData(0, 0, hw * 2, hh * 2));
  }
  /* a1map I-08: which icon wins when two icons touch: live crowd first (barPrio), then open now, then the type:
     bar > pub > nightclub > restaurant > café (the rank stays < 1, so it never beats a person) */
  var RANK = { bar: 6, cocktail: 6, vinbar: 6, olbar: 6, sportsbar: 6, hotellbar: 6, spelbar: 6, nation: 6, karaoke: 6, livescen: 6,
    pub: 5, biergarten: 5, nightclub: 4, restbar: 3, restaurant: 3, cafe: 2, fastfood: 1, kebab: 1 }, openC = {};
  function rankOf(bar, s) {
    var P = window.PNPINS, k = P && P.cat ? P.cat(s.k) : s.k, id = String(bar.id), o = openC[id], now = Date.now();
    if (!o || now - o[0] > 60000) {
      var v = 0; try { var st = window.OPPET && window.OPPET.barStatus ? window.OPPET.barStatus(bar) : null; v = st && st.open ? 0.5 : 0; } catch (e) {}
      o = openC[id] = [now, v];
    }
    return o[1] + (RANK[k] || 0) * 0.07;
  }
  // a1map I-08: the icon discs (70 % core, container px) a full pill may not cover: pins from DOT_Z, quiet dots where they are
  // single (no clusters, Leaflet z >= 15)
  function szOf(x) { return x.sel && !x.row.length ? 1.25 : 1; }   // the bar whose card is open is bigger; with my friends it keeps its size (an amber outline), so that all of them fit over the card
  function icoDiscs(list, z, size) {
    var out = [], k = zk(z) * 16 * 0.7;
    list.forEach(function (x) {
      if (!(x.pin ? z >= DOT_Z : z >= CL_MAXZ + 2)) return;
      var p = map.latLngToContainerPoint([+x.c.bar.lat, +x.c.bar.lng]), r = k * szOf(x);
      if (p.x < -40 || p.y < -40 || p.x > size.x + 40 || p.y > size.y + 40) return;
      out.push({ id: x.c.bar.id, w: x.row.length ? 10 : x.pin ? 3 : 1, 0: p.x - r, 1: p.y - r, 2: p.x + r, 3: p.y + r });   // w: how bad it is when a friends' row covers it
    });
    return out;
  }
  /* ---------- maplight: the people I know at a bar (faces beside the disc) + the town-crowd groups ---------- */
  var faceC = {}, faceT = 0, faceBad = false;
  function hash36(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  // a person's character (js/avpins.js gives an SVG data URL) as a loaded image; null until it has loaded (then one redraw)
  function faceImg(url) {
    if (!url || faceBad) return null;
    var f = faceC[url];
    if (!f) {
      f = faceC[url] = { img: new Image(), ok: false };
      f.img.onload = function () { f.ok = true; clearTimeout(faceT); faceT = setTimeout(function () { lastSig = ""; meSig = ""; sync(); }, 80); };
      f.img.onerror = function () { f.bad = true; };
      try { f.img.src = url; } catch (e) { f.bad = true; }
    }
    return f.ok ? f.img : null;
  }
  function faceOf(row) {   // row = a pin or a check-in of a friend / me
    var u = ""; try { u = window.AVPINS && window.AVPINS.url ? window.AVPINS.url(row) : ""; } catch (e) {}
    var img = faceImg(u) || (!faceBad && row && row.friend_name && GH() ? GH().initialFace(row.friend_name) : null); return { img: img, k: (u && faceImg(u) ? hash36(u) : row && row.friend_name && img ? "i" + hash36(String(row.friend_name).toLowerCase()) : u ? hash36(u) : "0") + (img ? 1 : 0) };
  }
  /* The room that a bar with my friends takes on the map: one empty picture for each real part (sign, number, row of faces, name, names). The whole picture is a rectangle, and its empty
     corners took the icons of restaurants away (a reader: "a restaurant is missing"). Steps of 4 px = few pictures and few offsets */
  function blocks(m, im) {
    if (!im.blk) { var g = {}; im.parts.forEach(function (q, i) { var k = q.small === 2 ? "n" + i : q.small ? "who" : q.pri === 1 ? "row" : q.sel, o = g[k], b = q.bb; g[k] = o ? [Math.min(o[0], b[0]), Math.min(o[1], b[1]), Math.max(o[2], b[2]), Math.max(o[3], b[3])] : b; });
      im.blk = Object.keys(g).map(function (k) { var b = g[k], x = Math.ceil(b[0] / 4) * 4, y = Math.ceil(b[1] / 4) * 4; return { x: x, y: y, w: Math.max(4, Math.floor(b[2] / 4) * 4 - x), h: Math.max(4, Math.floor(b[3] / 4) * 4 - y) }; }); }
    return im.blk.map(function (b) { var k = "blk" + b.w + "x" + b.h; if (!m.hasImage(k)) m.addImage(k, { width: b.w, height: b.h, data: new Uint8Array(b.w * b.h * 4) }, { pixelRatio: 1 }); return { k: k, o: offIndex(b.x, b.y) }; });
  }
  function BD() { return window.PN && PN.bordet; }   // lane people: who sits in the row at a bar, the order, the names and the time, the side = js/bordet.js
  function ext(x, side, few) { var e = BD() && BD().extra(x.row, map.getZoom(), faceOf, side, few) || {}; e.sel = x.sel; e.lv = x.lv; e.noMe = meOn; return e; }   // noMe (live-c): my face is on the map: no blue dot on a number
  // the town view (bars that lie on each other are one lantern) = js/bordet.js crowds(). Below zoom CROWD_Z all of them
  var CROWD_Z = 14.9, PLACE_MINZ = 12, ZONE_Z = 10.5;   // zonesfix: below Leaflet 10.5 (zones.js Z_OFF) the zones view shows the people: no pill / name / lantern (a stale one hid the busy Stockholm chip). Food icons: from Leaflet 13 (js/places.js NM_Z) = GL 12; an old tile kept six of them in the country view, under my marker, and "Stockholm 15 ute" had no room (1 January, real map)
  function crowdGroups(list, z) {
    var tilt = false; try { tilt = gm.getPitch() > 20; } catch (e) {}
    return BD() && BL() && z >= ZONE_Z ? BD().crowds(list, z, { all: CROWD_Z + (tilt ? 0.8 : 0), at: function (b) { return map.latLngToContainerPoint([+b.lat, +b.lng]); }, step: BL().step }) : [];
  }
  function crowdImage(m, g) {
    var P = art(), ex = g.ex || {}, k = "cr|" + (g.n >= 3 ? g.n : 0) + "|" + g.lv + "|" + (ex.fk || ""), im = imgs[k];
    if (!im && P && P.crowdOps) {
      var mk = function (e) { var x = P.crowdOps(g.n, g.lv, e), r = P.raster(x.ops, R); return { data: r.canvas.getContext("2d").getImageData(0, 0, r.canvas.width, r.canvas.height), ox: r.ox, oy: r.oy, bottom: r.bottom, r: x.r, k: k,
        parts: [{ sel: ".bar-ico", bb: [-x.r, -x.r, x.r, x.r] }].concat(x.parts) }; };
      try { im = mk(ex); } catch (e) { faceBad = true; try { im = mk(Object.assign({}, ex, { faces: (ex.faces || []).map(function () { return {}; }) })); } catch (e2) { im = null; } }
      if (im) { imgs[k] = im; stats.made++; }
    }
    if (im && !m.hasImage(k)) m.addImage(k, im.data, { pixelRatio: R });
    return im || null;
  }
  var sendAt = {}, sendT = {}; function send(m, id, feats) { var t = performance.now(), d = { type: "FeatureCollection", features: feats }, go = function () { try { if (m === gm) m.getSource(id).setData(d); } catch (e) {} }; go(); clearTimeout(sendT[id]); if (t - (sendAt[id] || -1e9) < 1500) sendT[id] = setTimeout(go, 900); sendAt[id] = t; }   // Mapbox 3.32 mixes up two sends that come close together when the last one leaves a tile empty: the older answer waits for its images, comes later and stays (an icon that nobody can take away: 2 of 12 tries). So after a burst the last data goes out one more time
  function sync() {
    if (!on || !A) return;
    var m = gm; if (!m || !layersReady) return;
    var t0 = performance.now(), z = map.getZoom(), hi = z >= 16, xlo = z < 12.5, feats = [], cfeats = [], used = {}, n = 0, list = [], sun = season(), lt = BL();
    byId = {}; parts = {}; meAt = null; meRow = ""; meOn = false;
    (A.layers || []).forEach(function (ly) {
      if (!ly || !ly.eachLayer) return;
      ly.eachLayer(function (mk) {
        var c = mk.options && mk.options.olnuC, io = mk.options && mk.options.icon && mk.options.icon.options; if (!c || !c.bar || !io) return;
        var ic = mk.getElement && mk.getElement(), s = withVt(parse(io.html || "", io.className || ""), c.bar);   // map BR1
        var empty = !((c.beers && c.beers.length) || (c.rallies && c.rallies.length) || (c.cis && c.cis.length));
        var row = BD() ? BD().rowOf(c) : []; list.push({ mk: mk, c: c, s: s, row: row, me: (c.cis || []).some(function (q) { return q && q.is_mine; }), full: mk._olnuTier === "f" || (!mk._olnuHud && (row.length > 0 || (z >= CROWD_Z && !!s.p && !s.p.q))), sel: !!(ic && ic.classList.contains("cm-sel")), prio: (mk.options.olnuPrio || 0),
          empty: empty, pin: !empty || !!s.king || !!s.ev,   // a1map I-27: a pin can be a full pill zoomed out: never clustered
          n: lt ? lt.nOf(c.bar.id) : 0, lv: lt ? lt.lvOf(c.bar.id) : 0 });   // maplight: people, crowd step · row = the people I know there (a friend's bar is never a dot) · full: js/tiers.js, and every bar with a number of people: below it is a dot only when its number has no room (a reader: "Lobbybaren loses its number 4")
      });
    });
    var myP = meLL ? map.latLngToContainerPoint(meLL) : null, sat = !!BD() && BD().seat(list, "row", myP, function (x) { return map.latLngToContainerPoint([+x.c.bar.lat, +x.c.bar.lng]); }), groups = crowdGroups(list, z);   // lane people: my live position stands on a sign where my friends are: I sit in their row
    if (BD() && !sat) sat = BD().seat(groups, "fr", myP, function (g) { return map.latLngToContainerPoint([g.lat, g.lng]); });   // maplight: town view
    var mine = list.some(function (x) { return x.me || (x.row[0] && x.row[0].me); }); try { mine = mine || !!(window.PN && PN.meMerged && PN.meMerged()); } catch (e) {} meOn = !!meLL || mine;   // is my face somewhere on the map? mine = at a bar, or my drink pin is me
    // mapart P3b: walk the full pills best first; a pill whose real image box (−2 px) touches one already placed shows as a dot.
    // The selected bar is never demoted. Only pills near the view count (off-screen ones keep their tier).
    var size = map.getSize(), placed = [], demoted = 0, discs = icoDiscs(list.filter(function (x) { return !x.cg; }), z, size), MF = window.MAPFADE; if (MF) MF.begin();   // maplabels: pill hysteresis
    var tone = function (x) { return !lt ? "" : x.lv >= 2 ? "w" : x.n < 1 && !x.s.p ? "q" : ""; }, name = function (x) { return x.s.name && !x.row.length ? label(m, x.s.name, attrsOf(x.c.bar, sun), tone(x)) : null; };   // maplight: a busy bar's name is warm, an empty bar's name is quiet
    var best = function (a, b) { return (b.sel ? 1 : 0) - (a.sel ? 1 : 0) || b.prio - a.prio; }, boxOf = function (p, im, k, q) { var W = im.data.width / R, H = im.data.height / R; return [p.x - im.ox * k + q, p.y - im.oy * k + q, p.x + (W - im.ox) * k - q, p.y + (H - im.oy) * k - q]; };
    var at = function (b) { return map.latLngToContainerPoint([+b.lat, +b.lng]); }, farOff = function (p) { return p.x < -150 || p.y < -150 || p.x > size.x + 150 || p.y > size.y + 150; }, md = xlo ? "x" : "f", kz = zk(z);
    // lane crowd: first the bars and the lanterns where my friends are, all together: the faces touch their sign, and nothing covers a number, a name or a place (js/bordet.js layAll)
    var fb = BD() ? BD().layAll({ list: list, groups: groups, z: z, k: kz, mode: md, hi: hi, at: at, far: farOff, wide: size.x, me: sat || mine ? null : myP, best: best, ext: ext, faceOf: faceOf, tone: tone, badges: function (x) { return attrsOf(x.c.bar, sun); } }) : [];
    fb.forEach(function (o) { if (o.g) { o.g.ex = o.pl.ex; return; } o.x.ex = o.pl.ex; o.x.im = image(m, o.x.s, md, hi, o.pl.ex); if (!farOff(o.p)) o.pl.boxes.forEach(function (b) { placed.push(b); }); if (MF) MF.keep(o.id); });
    groups.forEach(function (g) { g.im = crowdImage(m, g); if (!g.im) { g.mem.forEach(function (y) { y.cg = null; }); return; } placed.push(boxOf(at(g), g.im, kz, 2)); });
    list.filter(function (x) { return x.full && !x.cg && !x.im; }).sort(best).forEach(function (x) {
      var p = at(x.c.bar), k = (x.sel ? 1.25 : 1) * kz, id = String(x.c.bar.id), q = MF ? MF.inset(id) : 2, away = farOff(p);   // map M2 · maplabels: a pill shown last pass keeps more room
      x.im = image(m, x.s, xlo ? "x" : "f", hi, ext(x)); if (away) return;
      var bs = [boxOf(p, x.im, k, q)], free = function (b) { var hit = function (o) { return String(o.id) !== id && b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]; }; return !placed.some(hit) && !discs.some(hit); };
      var room = free(bs[0]); if (!x.sel && (!room || (BD() && BD().numLeft(id)))) { var nr = BD() ? BD().numberSide({ id: id, s: x.s, mode: xlo ? "x" : "f", hi: hi, p: p, k: k, q: q, ex: function () { return ext(x); }, free: free }) : null; if (!nr && !room) { x.full = false; demoted++; return; } if (nr) { x.im = image(m, x.s, xlo ? "x" : "f", hi, nr.ex); bs = nr.boxes; } }   // a1map I-08: + another bar's icon · lane polish: its number may still have room
      bs.forEach(function (b) { placed.push(b); }); if (MF) MF.keep(id);
    });
    list.forEach(function (x) {
      var s = x.s, c = x.c, mk = x.mk, full = x.full, sel = x.sel, mode = full ? (xlo ? "x" : "f") : "d";
      var id = String(c.bar.id); byId[id] = mk; if (x.cg) return;   // maplight: inside a town-crowd lantern (drawn below)
      var im = full ? (x.im || image(m, s, mode, hi, x.ex || ext(x))) : null, di = spr.ok ? dotName(s, x.lv, m) : "";
      if (!di) {   // no sprite (yet): the canvas dot, centred
        var dk = keyOf(s, "d", hi, { lv: x.lv }), dimg = image(m, s, "d", hi, { lv: x.lv }); used[dimg.k] = 1; di = dk + "c";
        if (!m.hasImage(di)) m.addImage(di, centred(dimg), { pixelRatio: R }); used[di] = 1;
        if (!im) im = dimg;
      } else if (!im) {   // a sprite dot (map B9 + M2: Ø 32 image px, the full disc; zk() scales it; the box is centred on the point)
        var dr = 16;
        im = { k: di, ox: dr, oy: dr, bottom: dr, parts: [{ sel: ".bar-ico", bb: [-dr, -dr, dr, dr] }], data: { width: 2 * dr * R, height: 2 * dr * R } };
      }
      used[im.k] = 1; var empty = x.empty, pin = x.pin || !cl.on, rk = rankOf(c.bar, s);   // a1map I-08: + type / open rank (< 1)
      var prio = x.prio + rk + (full ? 10000 : 0) + (sel ? 1e6 : 0), busy = !!(s.p || s.hot);
      if (full && x.row[0] && x.row[0].me) meRow = id; else if (x.me) meAt = { id: id, ll: [+c.bar.lat, +c.bar.lng], r: 16, sz: szOf(x) };   // lane people: I sit in the row · I-28: I am checked in here
      // the name sits 3 px under its own pill image: the pills are GL collision boxes (mapart P3b), a name that touched its own box was always hidden
      var lblTop = Math.max(18, Math.ceil(im.bottom) + 1);   // just clear of its own image box (GL collision); image px (M2)
      parts[id] = { im: im, sz: szOf(x), ll: [+c.bar.lat, +c.bar.lng], t: full ? 1 : 0, e: empty ? 1 : 0, s: s, sel: sel, dem: x.full !== (mk._olnuTier === "f"),
        lt: lblTop, lw: 0, lh: 0, pin: pin, lv: x.lv, n: x.n, nf: x.row.length, row: x.row };
      var at = full && s.name ? attrsOf(c.bar, sun) : "", lim = full ? name(x) : null, li = lim ? lim.k : "";
      if (lim) { parts[id].lw = lim.w; parts[id].lh = lim.h || 18; parts[id].at = at; }
      if (li) used[li] = 1; var g = { type: "Point", coordinates: [+c.bar.lng, +c.bar.lat] };
      if (pin || full) feats.push({ type: "Feature", id: ++n, geometry: g,
        properties: { id: id, t: full ? 1 : 0, dh: pin ? 1 : 0, img: full ? im.k : "", di: di, oi: full ? offIndex(-im.ox, -im.oy) : 0, sz: szOf(x), e: empty ? 1 : 0, sk: prio, skf: -prio,
          bf: s.p && s.p.f ? 1 : 0, bs: busy ? 1 : 0, b2: s.king && spr.ok && (!empty || z >= DOTE_Z) ? "badge-king" : "",
          li: li, lo: offIndex(0, lblTop), lv: x.lv, nf: full && x.row.length ? 1 : 0 } });
      if (full && x.row.length) blocks(m, im).forEach(function (b, i) { feats.push({ type: "Feature", id: ++n, geometry: g, properties: { id: "blk:" + id + ":" + i, t: 5, img: b.k, di: "", oi: b.o, sz: szOf(x), e: 0, sk: prio, bf: 0, b2: "", li: "", lo: 0, nf: 0 } }); });
      // a1map I-27: the quiet bar's dot = zoom-free data (no tier, no zoom in it): a zoom never re-sends this source
      if (!pin) cfeats.push({ type: "Feature", geometry: g, properties: { id: id, t: 0, dh: 1, di: di, sz: sel ? 1.25 : 1, e: 1, sk: x.prio + rk + (sel ? 1e6 : 0), bf: 0, bs: busy ? 1 : 0, b2: "" } });
    });
    // maplight: one lantern per town-crowd group (t 3); its members have no pin of their own while they are in it
    crowds = {}; crowdOf = {};
    groups.forEach(function (g) {
      var im = g.im; if (!im) return;
      used[im.k] = 1; crowds[g.id] = { known: g.known, ll: [g.lat, g.lng], n: g.n, lv: g.lv, r: im.r, ids: g.mem.map(function (y) { return String(y.c.bar.id); }), nf: g.fr.length };
      g.mem.forEach(function (y) { crowdOf[String(y.c.bar.id)] = g.id; });
      if (g.fr[0] && g.fr[0].me) meRow = g.id; else if (g.me) meAt = { id: g.id, ll: [g.lat, g.lng], r: im.r, sz: 1 };
      parts[g.id] = { im: im, sz: 1, ll: [g.lat, g.lng], t: 1, e: 0, s: { k: "pub", name: "" }, sel: false, dem: false, lt: 0, lw: 0, lh: 0, pin: true, crowd: 1, lv: g.lv, n: g.n };
      feats.push({ type: "Feature", id: ++n, geometry: { type: "Point", coordinates: [g.lng, g.lat] },
        properties: { id: g.id, t: 3, dh: 0, img: im.k, di: "", oi: offIndex(-im.ox, -im.oy), sz: 1, e: 0, sk: 20000 + g.n, skf: -20000 - g.n, bf: 0, bs: 1, b2: "", li: "", lo: 0, lv: g.lv } });
    });
    if (peeking) return; placeFeats.forEach(function (f) { f.id = ++n; feats.push(f); used[f.properties.img] = 1; });
    stats.demoted = demoted; stats.crowds = groups.length; if (offsDirty) {   // a new offset: the layers' offset tables first (the label layer reads its own row "lo")
      offsDirty = false; lastSig = "";
      try { var oe = offExpr(); m.setLayoutProperty(L_FULL, "icon-offset", oe); m.setLayoutProperty(L_PLACE, "icon-offset", oe); [L_CROWD, L_FRI, L_FRB].forEach(function (id) { if (m.getLayer(id)) m.setLayoutProperty(id, "icon-offset", oe); });
        m.setLayoutProperty(L_LBL, "icon-offset", JSON.parse(JSON.stringify(oe).replace('["get","oi"]', '["get","lo"]'))); } catch (e) {}
    }
    clSplit(m, cfeats);   // ds30 + a1map I-27
    syncZ = z; try { if (!meAt && meLL) meCov = meCover(m); } catch (e) {} meDraw(m); meCheck();   // maplight: the icons just drawn decide where I stand ·   // a1map I-28 + hotfix1 I-63 (re-check after this redraw)
    var sig = feats.map(function (f) { var p = f.properties; return p.id + p.img + p.di + p.t + p.sz + p.e + p.li + p.lo + p.bf + p.b2 + p.oi; }).join("|");
    if (sig !== lastSig) {
      lastSig = sig; send(m, SRC_B, feats);
      stats.sets = (stats.sets || 0) + 1;
      // places.js (restaurant dots) and others re-run their layout against the new GL pills
      try { document.dispatchEvent(new CustomEvent("glbars:sync")); } catch (e) {}
    }
    var keys = Object.keys(imgs);
    if (keys.length > IMG_MAX) keys.forEach(function (k) { if (!used[k] && !used[k + "c"]) { try { if (m.hasImage(k)) m.removeImage(k); if (m.hasImage(k + "c")) m.removeImage(k + "c"); } catch (e) {} delete imgs[k]; } });
    var ms = performance.now() - t0; stats.syncs++; stats.ms += ms; stats.last = ms; stats.feats = feats.length; stats.imgs = Object.keys(imgs).length;
  }
  /* ---------- restaurant dots (places.js) in GL ---------- */
  // list = [{id, lat, lng, type, name, lbl, nm}] (what places.js decided to show); tap(id) = places.js openPlace
  // map BR1: nattmat and kebab / pizza / grill places get the döner glyph
  var KEBAB_RX = /(kebab|kebap|d[öo]ner|falafel|pizz|gatuk[öo]k|shawarma|gyros|grill(?!bar)|korv)/i;
  function placeImage(m, p) {
    var pk = p.nm ? "kebab" : /^(fast_food|fastfood)$/.test(p.type) && KEBAB_RX.test(p.name || "") ? "kebab" : p.type;
    var P = art(), k = "pl|" + pk + "|" + (p.lbl ? p.name : ""), im = imgs[k];
    if (!im && P) {
      try {
        var ops = P.placeOps(pk).ops.slice();
        if (p.lbl && p.name) P.labelOps(String(p.name), true).ops.forEach(function (o) { var q = Object.assign({}, o); q.y = (q.y || 0) + Math.round((window.PNTOKENS ? window.PNTOKENS.size.placeDot : 16) / 2) + 1; ops.push(q); });   // ownerfix 3: under the disc
        var r = P.raster(ops, R); im = imgs[k] = { data: r.canvas.getContext("2d").getImageData(0, 0, r.canvas.width, r.canvas.height), ox: r.ox, oy: r.oy, k: k };
      } catch (e) { im = null; }
    }
    if (!im) return null;
    if (!m.hasImage(k)) m.addImage(k, im.data, { pixelRatio: R });
    return im;
  }
  function setPlaces(list, tap) {
    if (!on || !gm || !layersReady) return false;
    placeTap = tap || placeTap; placeById = {}; placeFeats = [];
    (list || []).forEach(function (p) {
      if (p.dot) { placeFeats.push({ type: "Feature", geometry: { type: "Point", coordinates: [+p.lng, +p.lat] }, properties: { id: String(p.id), t: 6, img: "", oi: 0, e: 0, sz: 1 } }); return; }   // no room for its icon: L_PDOT
      var im = placeImage(gm, p); if (!im) return; placeById[String(p.id)] = p;
      placeFeats.push({ type: "Feature", geometry: { type: "Point", coordinates: [+p.lng, +p.lat] }, properties: { id: String(p.id), t: 2, img: im.k, oi: offIndex(-im.ox, -im.oy), e: 0, sz: 1 } });
    });
    stats.places = placeFeats.length;
    sync();
    return true;
  }

  /* ---------- heat ---------- */
  var heatPts = null, heatSig = "", heatLat = null, heatPaintKey = "", rawPeak = 0;
  function mpp(zl, lat) { return 156543.03 * Math.cos(lat * Math.PI / 180) / Math.pow(2, zl); }
  function heatPaint() {
    var m = gm; if (!on || !m || !layersReady || !A) return;
    var z = map.getZoom(), lat = map.getCenter().lat, size = map.getSize(), pts = heatPts || [];
    // the view's hottest cell (same grid idea as app.js leaflet.heat _peakFor): colour scale + far-out floor
    var Rpx = A.heatRadiusPx ? A.heatRadiusPx(z, lat, rawPeak) : 40, gsz = Math.max(2, Rpx / 2), cells = {}, peak = 0;
    for (var i = 0; i < pts.length; i++) {
      var p = map.latLngToContainerPoint([pts[i][0], pts[i][1]]);
      if (p.x < -Rpx || p.y < -Rpx || p.x > size.x + Rpx || p.y > size.y + Rpx) continue;
      var k = Math.floor(p.x / gsz) + "_" + Math.floor(p.y / gsz);
      cells[k] = (cells[k] || 0) + (+pts[i][2] || 1); if (cells[k] > peak) peak = cells[k];
    }
    rawPeak = peak;
    var P = Math.max(4, peak), floor = Math.min(46, 40 + 2 * Math.sqrt(peak));
    var key = Math.round(P * 10) + "|" + Math.round(floor) + "|" + Math.round(lat * 4);
    if (key === heatPaintKey) return;
    heatPaintKey = key;
    var stops = [];
    for (var zl = 3; zl <= 21.01; zl += 0.5) {
      var meters = A.heatMeters ? A.heatMeters(zl) : 170;
      stops.push(zl - 1, +Math.max(floor, meters / mpp(zl, lat)).toFixed(2));
    }
    var W = function (g) { return ["max", 0.42, ["min", 1, ["/", ["^", ["/", ["get", "w"], P], g], 0.6]]]; };   // 0.42 = leaflet.heat minOpacity
    try {
      m.setPaintProperty(L_HEAT, "heatmap-radius", ["interpolate", ["exponential", 2], ["zoom"]].concat(stops));
      m.setPaintProperty(L_HEAT, "heatmap-weight", ["interpolate", ["linear"], ["zoom"], 10, W(0.5), 13, W(1)]);
    } catch (e) {}
  }
  function heatData(force) {
    var m = gm; if (!on || !m || !layersReady) return;
    var pts = heatPts || [], sig = pts.length + ":" + pts.map(function (p) { return p[0] + "," + p[1] + "," + p[2]; }).join(";");
    if (sig === heatSig && !force) { heatPaint(); return; }   // glfix: the same points (every poll / pan) = no setData, no re-tiling
    var feats = pts.map(function (p) { return { type: "Feature", geometry: { type: "Point", coordinates: [+p[1], +p[0]] }, properties: { w: +p[2] || 1 } }; });
    stats.heatPts = feats.length;
    try { m.getSource(SRC_H).setData({ type: "FeatureCollection", features: feats }); heatSig = sig; } catch (e) {}
    heatPaintKey = ""; heatPaint();
  }

  /* ---------- clouds ---------- */
  var cloudPts = null, cloudLat = null;
  function cloudPaint() {
    var m = gm; if (!on || !m || !layersReady) return;
    var lat = map.getCenter().lat; if (cloudLat != null && Math.abs(lat - cloudLat) < 0.25) return;
    cloudLat = lat;
    var C = window.CLOUDS || {}, MM = C.M_MAX || 300, Mm = C.M_MIN || 10, Rm = C.R_MIN || 9, stops = [];
    for (var zl = 3; zl <= 21.01; zl += 0.5) {
      var base = MM * Math.pow(2, -0.72 * Math.max(0, zl - 12)), mp = mpp(zl, lat);
      stops.push(zl - 1, ["max", Rm, ["/", ["max", Mm, ["min", MM, ["*", base, ["get", "s"]]]], mp]]);
    }
    try { m.setPaintProperty(L_CLOUD, "circle-radius", ["interpolate", ["exponential", 2], ["zoom"]].concat(stops)); } catch (e) {}
  }
  function cloudData() {
    var m = gm; if (!on || !m || !layersReady) return;
    var pts = cloudPts || [];
    stats.cloudPts = pts.length;
    var feats = pts.map(function (p) { var w = +p.w || 1; return { type: "Feature", geometry: { type: "Point", coordinates: [+p.lng, +p.lat] },
      properties: { s: Math.max(0.55, Math.min(1, 0.55 + 0.15 * Math.sqrt(w))), a: +p.a || 0.6 } }; });
    try { m.getSource(SRC_C).setData({ type: "FeatureCollection", features: feats }); } catch (e) {}
    cloudLat = null; cloudPaint();
  }

  /* ds30 barcl START — owner 2026-11-08: "zoomed out only some bars show; zoom in and more come". Bars that are a DOT (not a
     full pill) now go into a Mapbox GL cluster source (supercluster in the map's worker: no per-frame JS, they move with the
     map in the same frame). Zoomed out they merge into ONE marker per area: navy capsule + foam ring + bar glyph + count, a
     second capsule behind it (stack cue, like the people cluster). Busy bar inside = amber ring, friend inside = green dot.
     Full pills (friends / people / check-ins / call-outs: tiers.js priority) stay out of it, always on top.
     Tap a cluster = zoom in to where it splits (getClusterExpansionZoom). From Leaflet z15 (GL 14) every bar is its own dot
     again. The dot / badge layers are clones of the old ones on the cluster source (same images, same rules). */
  var SRC_CL = "olnu-bars-cl", L_CL = "olnu-bar-cl", L_CDOT = "olnu-bar-cdot", L_CDOTE = "olnu-bar-cdote", L_CB1 = "olnu-bar-cdotb1", L_CB2 = "olnu-bar-cdotb2";
  var L_CDOTF = "olnu-bar-cdotf";   // map B8: empty dots from Leaflet z16, always drawn (they block names, names never hide them)
  var L_BLK = "olnu-bar-blk";   // a1map I-08: invisible pin discs (collision only)
  var CL_IDS = [L_CDOTE, L_CDOT, L_CB1, L_CB2, L_CL, L_BLK];   // cifix3: L_CDOTF is no layer any more (a1map I-27): only real ids here
  // cifix3: ONE list of every GL venue layer: the BAREA editor hide/restore (editVis) and _layers() use it
  function venueIds() { return [L_PLACE, L_PDOT, L_DOT, L_DOTE, L_DOTB1, L_DOTB2, L_LBL, L_FULL, L_FRB, L_FRI, L_CROWD].concat(CL_IDS); }
  // c12fix: CL_MAXZ 13 = clusters up to Leaflet 14 (c2speed had 12): at 12 the overlapping quiet dots at Leaflet 14 hid by collision
  // with no cluster badge, so bars vanished (the owner's I-08). CL_R 30 (c2speed I-51) stays: only overlapping pins merge.
  var CL_MAXZ = 13, CL_MINZ = 9, CL_R = 30;   // c2speed I-51 (was 13 / 52): clusters up to Leaflet 13, one dot per bar from 14; only overlapping pins merge. Was:   // GL zooms (Leaflet = GL + 1): clusters up to Leaflet 14, one dot per bar from Leaflet 15
  var cl = { on: false, sig: "", feats: [], seen: null, seenAt: 0, hooked: null, made: 0 };
  function clOps(n, busy, friend) {
    var T = window.PNTOKENS, K = T.col, ops = [], t = n > 999 ? (Math.floor(n / 100) / 10).toString().replace(".", ",") + "k" : String(n);
    // a1map I-09 (owner: "the cluster is smaller than one pin"): never smaller than a bar pin (Ø 32) and a step bigger with the
    // count: 2–4 = 34 px · 5–9 = 38 px · 10+ = 42 px high (ring, navy body, glyph + count: the pin look)
    var st = clStep(n), px = st[2], h = st[0], g = st[1], tw0 = window.PNPINS && window.PNPINS._tw ? Math.ceil(window.PNPINS._tw(t, px, 700)) : t.length * 8;
    var w = Math.max(h + 10, 8 + g + 4 + tw0 + 10), x = Math.round(-w / 2), y = -h / 2, ring = busy ? K.amber : K.foam;
    // ds44: no stack cue (owner: it read as a ghost pill behind the cluster) — one capsule
    // the front capsule: ink hairline, ring, navy body, bar glyph + the count
    ops.push({ o: "rr", x: x - 1, y: y - 1, w: w + 2, h: h + 2, r: h / 2 + 1, fill: K.edge, sh: true });
    ops.push({ o: "rr", x: x, y: y, w: w, h: h, r: h / 2, fill: ring });
    ops.push({ o: "rr", x: x + 2, y: y + 2, w: w - 4, h: h - 4, r: h / 2 - 2, fill: K.navy2 });
    ops.push({ o: "g", n: "pub", x: x + 8, y: -g / 2, s: g, fg: T.tint.pub, bg: K.navy2 });
    ops.push({ o: "t", x: x + 8 + g + 4, y: 0, t: t, px: px, wt: 700, fill: K.foam });
    if (friend) {   // a friend at a bar inside: the green friend badge, top-right (same badge as on a dot)
      var bx = x + w - 4, by = y + 3;
      ops.push({ o: "c", x: bx, y: by, r: 8, fill: K.edge }); ops.push({ o: "c", x: bx, y: by, r: 7, fill: K.foam });
      ops.push({ o: "c", x: bx, y: by, r: 5.5, fill: K.green }); ops.push({ o: "g", n: "person", x: bx - 4.5, y: by - 4.5, s: 9, fg: K.greenInk, bg: K.green });
    }
    return ops;
  }
  function clStep(n) { return n >= 10 ? [42, 22, 16] : n >= 5 ? [38, 20, 15] : [34, 18, 14]; }   // [height, glyph, text px]
  function clImage(m, id) {
    var q = /^pncl-(\d+)-([01])([01])$/.exec(id || ""), P = window.PNPINS; if (!q || !P || !P.raster || m.hasImage(id)) return;
    try {
      var ops = clOps(+q[1], q[2] === "1", q[3] === "1"), b = P.bboxOf(ops), e = Math.ceil(Math.max(-b[0], -b[1], b[2], b[3]));
      var r = P.raster(ops, R, [-e, -e, e, e]);   // square and centred on the point
      m.addImage(id, r.canvas.getContext("2d").getImageData(0, 0, r.canvas.width, r.canvas.height), { pixelRatio: R }); cl.made++;
    } catch (x) {}
  }
  function clEnsure(m) {
    try {
      if (cl.hooked !== m) { cl.hooked = m; m.on("styleimagemissing", function (e) { if (e && /^pncl-/.test(e.id)) clImage(m, e.id); }); m.on("zoom", clZoomRule); }
      if (!m.getSource(SRC_CL)) {
        m.addSource(SRC_CL, { type: "geojson", data: EMPTY, cluster: true, clusterRadius: CL_R, clusterMaxZoom: CL_MAXZ, clusterMinPoints: 2, maxzoom: 15,
          buffer: 64, tolerance: 0, clusterProperties: { f: ["+", ["get", "bf"]], b: ["+", ["get", "bs"]] } });
        cl.sig = "";
      }
      var byL = {}; ((m.getStyle() || {}).layers || []).forEach(function (l) { byL[l.id] = l; });
      var un = ["!", ["has", "point_count"]];
      var clone = function (src, id) {   // the old dot / badge layer, on the cluster source, single points only
        var o = byL[src]; if (!o || m.getLayer(id)) return;
        var c = JSON.parse(JSON.stringify(o)); c.id = id; c.source = SRC_CL; c.minzoom = CL_MINZ; delete c.maxzoom; delete c.slot;
        c.filter = o.filter ? ["all", un, o.filter] : un;
        // map B8: the dots are placed BEFORE the names (layer above = placed first) and block them (still always drawn):
        // a long name that would cover another bar's icon hides, the icon stays (badges keep ignoring placement)
        if (/cdote?$/.test(id)) c.layout["icon-ignore-placement"] = false;
        if (id === L_CDOTE) {   // a1map I-08 / I-27: ONE layer for the quiet dots at every zoom (no cdote → cdotf hand-off at z16):
          // they hide only when their disc touches a better icon (no padding; bar > pub > nightclub > restaurant > café),
          // never under a pill or a name; from Leaflet z16 every one is drawn (map B8: clZoomRule switches the overlap rule)
          c.layout["icon-allow-overlap"] = false; c.layout["icon-padding"] = 0; c.layout["symbol-sort-key"] = ["-", 0, ["get", "sk"]];
          c.paint = { "icon-opacity": 0.82, "icon-emissive-strength": 1 };
        }
        m.addLayer(c);   // a1map I-08: above the pills: placed first, so a pill or a name never hides an icon
      };
      clone(L_DOTE, L_CDOTE); clone(L_DOT, L_CDOT); clone(L_DOTB1, L_CB1); clone(L_DOTB2, L_CB2);
      if (!m.getLayer(L_CL)) m.addLayer({ id: L_CL, type: "symbol", source: SRC_CL, minzoom: CL_MINZ, filter: ["has", "point_count"],
        layout: { "icon-image": ["concat", "pncl-", ["to-string", ["get", "point_count"]], "-", ["case", [">", ["get", "b"], 0], "1", "0"], ["case", [">", ["get", "f"], 0], "1", "0"]],
          "icon-anchor": "center", "icon-allow-overlap": true, "icon-ignore-placement": false, "icon-padding": 0, "symbol-sort-key": ["get", "point_count"],
          "icon-rotation-alignment": "viewport", "icon-pitch-alignment": "viewport" }, paint: { "icon-emissive-strength": 1 } });   // map B8: a name never covers a cluster
      // a1map I-08: the pins' discs (drawn under the pills) as invisible boxes placed first: a quiet dot never sits on a pin
      if (!m.getLayer(L_BLK) && byL[L_DOT]) { var bk = JSON.parse(JSON.stringify(byL[L_DOT])); bk.id = L_BLK; bk.filter = byL[L_DOT].filter.slice(0, 2);
        bk.layout["icon-ignore-placement"] = false; bk.paint = { "icon-opacity": 0 }; m.addLayer(bk); }
      clZoomRule();
      cl.on = !!(m.getSource(SRC_CL) && m.getLayer(L_CL) && m.getLayer(L_CDOT));
    } catch (e) { cl.on = false; try { console.warn("olnu glmap cl", e && e.message); } catch (x) {} }
    return cl.on;
  }
  // map B8 kept: from Leaflet z16 (GL 15) no quiet dot is left out; below that they thin out by collision (one layer, a1map I-27)
  var clOver = null;
  function clZoomRule() {
    var m = gm || cl.hooked; if (!m || !m.getLayer || !m.getLayer(L_CDOTE)) return;
    var v = m.getZoom() >= 15; if (v === clOver && m.getLayoutProperty(L_CDOTE, "icon-allow-overlap") === v) return;
    clOver = v; try { m.setLayoutProperty(L_CDOTE, "icon-allow-overlap", v); } catch (e) {}
  }
  // sync(): the quiet bars' dots live in the cluster source; pins, full pills + places stay in the main source
  function clSplit(m, dots) {   // a1map I-27: the quiet bars' dots (zoom-free properties: a zoom alone never re-sends them)
    if (!cl.on || !m.getSource(SRC_CL)) return;
    var sig = dots.map(function (f) { var p = f.properties; return p.id + p.di + p.e + p.bf + p.bs + p.b2 + p.sz + "~" + p.sk + "~" + f.geometry.coordinates[0] + "," + f.geometry.coordinates[1]; }).join("|");
    if (sig !== cl.sig) { cl.sig = sig; cl.feats = dots; cl.seenAt = 0; send(m, SRC_CL, dots); stats.clSets = (stats.clSets || 0) + 1; }
    stats.clDots = dots.length;
  }
  // which dot bars are drawn on their own right now (not inside a cluster, not thinned out): cached 250 ms
  function clShown(id) {
    if (!cl.on || !gm) return false;
    if (!cl.seen || performance.now() - cl.seenAt > 250) {
      cl.seen = {}; cl.seenAt = performance.now();
      try { gm.queryRenderedFeatures({ layers: [L_CDOT, L_CDOTE, L_CDOTF].filter(function (l) { return gm.getLayer(l); }) }).forEach(function (f) { cl.seen[String(f.properties.id)] = 1; }); } catch (e) {}
    }
    return !!cl.seen[String(id)];
  }
  function clTap(m, p, e) {
    var best = null, bd = 1e9;
    try {
      m.queryRenderedFeatures([[p.x - 24, p.y - 24], [p.x + 24, p.y + 24]], { layers: [L_CL] }).forEach(function (f) {
        var q = m.project(f.geometry.coordinates), d = Math.abs(q.x - p.x) + Math.abs(q.y - p.y); if (d < bd) { bd = d; best = f; }
      });
    } catch (x) { return false; }
    if (!best) return false;
    var c = best.geometry.coordinates.slice(), n = best.properties.point_count, src = m.getSource(SRC_CL), done = false;
    var go = function (err, ez) {
      if (done) return; done = true;
      var z = m.getZoom(), to = Math.min(Math.max(isFinite(ez) && !err ? ez + 0.3 : z + 2, z + 1), CL_MAXZ + 1.5);
      var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
      m.easeTo({ center: c, zoom: to, duration: still ? 0 : 420 });
    };
    try { var pr = src.getClusterExpansionZoom(best.properties.cluster_id, go); if (pr && pr.then) pr.then(function (z) { go(null, z); }, function () { go(1); }); } catch (x) { go(1); }
    setTimeout(function () { go(1); }, 600);   // no answer from the worker: zoom in 2 steps
    stats.taps++; stats.lastTap = "cluster:" + n; tapAt = performance.now();
    if (e.originalEvent) e.originalEvent._olnuGl = 1;
    return true;
  }
  /* ds30 barcl END */
  /* maplight (owner 15 Nov 2026, I-115: "when a bar covers you, you get completely removed from the map, and there's a blue
     outline perfectly on that beer thing"). New rule: I am ALWAYS visible. My marker (js/mapart.js meOps: my character in a
     blue ring + a "Du" tag; without a character the blue target dot) is ONE symbol in the TOP GL layer, above every bar,
     food and cluster icon. It never hides an icon either: when it would sit on one (I am checked in there, or my position
     is on the icon), it stands BESIDE that icon: on its left; when another icon or a name is in the way there, above it
     (never on the people count at the right, never on the friends row under it). No ring round the bar icon any more. History: a1map I-28 put the dot under the icons, hotfix1
     I-63 added the ring only when covered. app-map.js showMe() calls GLBARS.me(); the DOM me-dot is hidden while GL draws.
     meCheck(): after the bars redraw, on moveend and on a new position; one debounced check, no per-frame work. */
  var seatT = 0, SRC_ME = "olnu-me", L_ME = "olnu-me-pin", meLL = null, meAt = null, meRow = "", meSig = "", meCov = null, meChkT = 0, meOffSig = "", meR = 18, meBot = 28, meSd = "", meVerT = 0, meTry = 0, syncZ = -1, meWhy = "";
  function L1(sv, en) { return window.I18N && window.I18N.lang === "en" ? en : sv; }
  function meImage(m, tag, sd) {   // my marker image: "a" = my character, "d" = the dot; with or without the "Du" tag; sd = beside its point (meAside)
    var P = art(); if (!P || !P.meOps) return "";
    var f = faceOf({ is_mine: true }), t = tag || f.img ? L1("Du", "You") : "", k = "pn-me-" + (f.img ? "a" + f.k : "d") + (t ? "-" + t : "") + (f.img && sd ? "@" + sd : "");
    if (!m.hasImage(k)) {
      var mk = function (img) { var x = P.meOps({ img: img, tag: t, at: sd && GH() ? GH().ASIDE[sd] : null }), b = P.bboxOf(x.ops), e = Math.ceil(Math.max(-b[0], -b[1], b[2], b[3])), r = P.raster(x.ops, R, [-e, -e, e, e]);   // square, centred on the point
        m.addImage(k, r.canvas.getContext("2d").getImageData(0, 0, r.canvas.width, r.canvas.height), { pixelRatio: R }); return x.r; };
      try { mk(f.img); } catch (e) { faceBad = true; try { k = "pn-me-d" + (t ? "-" + t : ""); if (!m.hasImage(k)) mk(null); } catch (e2) { return ""; } }
    }
    meR = /^pn-me-a/.test(k) ? 18 : 11; if (!f.img) meSd = ""; meBot = t ? meR + 10 : meR;   // (the tag hangs 10 px under the circle)
    return k;
  }
  function shownPart(id, z) { var x = parts[String(id)]; return !!x && (!!x.t || (x.pin ? z >= DOT_Z : clShown(id))); }
  // the drawn icon my marker would sit on (my position on a bar / town-crowd / food / cluster icon), or null
  function meCover(m) {
    if (!meLL) return null;
    var z = map.getZoom(), k = zk(z), p = m.project([meLL[1], meLL[0]]), best = null, bd = 1e9, was = meCov ? meCov.id : null;
    var test = function (id, ll, rImg, sz, q) {   // on the icon = my centre inside its disc + 60 % of mine (stays until clear of it: no flicker)
      var d = Math.sqrt((q.x - p.x) * (q.x - p.x) + (q.y - p.y) * (q.y - p.y)), lim = rImg * sz * k + meR * k * (was === id ? 1.05 : 0.6);
      if (d < lim && d < bd) { bd = d; best = { id: id, ll: ll, r: rImg, sz: sz }; }
    };
    Object.keys(parts).forEach(function (id) {
      var x = parts[id]; if (!shownPart(id, z)) return;
      test(id, x.ll, x.crowd ? x.im.r : 16, x.sz, m.project([x.ll[1], x.ll[0]]));
    });
    if (best) return best;
    var B = 30, lays = [L_PLACE, L_CL].filter(function (l) { return m.getLayer(l); }), gz = m.getZoom();   // GL tells what it drew LAST: after a jump to zoom 8 a food icon of the street view pushed me 31 px (9 km) north and hid the number of my town. Only what is on the map now counts.
    m.queryRenderedFeatures([[p.x - B, p.y - B], [p.x + B, p.y + B]], { layers: lays }).forEach(function (f) {
      if (!f.layer || (f.layer.id === L_PLACE ? !placeById[String(f.properties.id)] : gz < CL_MINZ)) return; var c = f.geometry.coordinates, pk = gz <= 13 ? 0.6 : gz >= 15 ? 1 : gz <= 14 ? 0.6 + 0.2 * (gz - 13) : 0.8 + 0.2 * (gz - 14);
      var rPx = f.layer.id === L_PLACE ? 11 * pk : clStep(f.properties.point_count || 2)[0] / 2 + 4;
      test((f.layer.id === L_PLACE ? "pl:" : "cl:") + (f.properties.id || f.properties.cluster_id), [c[1], c[0]], rPx / k, 1, m.project(c));
    });
    return best;
  }
  function meCheck() {   // debounced, after GL has drawn the new bars / view (no per-frame work)
    clearTimeout(meChkT); clearTimeout(meIdleT); meGen++; meBusy = true;   // a newer check replaces one that waits for idle
    meChkT = setTimeout(function () {
      if (!on || !gm || !layersReady || !gm.getSource(SRC_ME)) { meBusy = false; return; }
      if (Math.abs(map.getZoom() - syncZ) > 0.01) { lastSig = ""; sync(); return; }   // the icons are from another zoom (town lanterns!): redraw them first (sync checks me again)
      meIdle(gm, function (final) {
        var c = null; try { c = meAt && !(window.PN && PN.meAway && PN.meAway(meAt.ll)) ? null : meCover(gm); } catch (e) {}
        meCov = c; if (final) meBusy = false;
        meDraw(gm);   // (the bar images do not change: my marker finds its own free side, mePlace)
      });
    }, 250);
  }
  // flakefix: mePlace() asks GL which names are DRAWN; 250 ms after new bar data a slow phone had not placed them (my marker hid a
  // name). GL idle now: decide; else at its next "idle" (no forced frame), a first side after 1.5 s. meBusy: no final side yet.
  var meBusy = false, meIdleT = 0, meBusyT = 0, meGen = 0; function meIdle(m, fn) {
    var gen = ++meGen, idled = false, run = function (final) { if (gen !== meGen) return; if (m === gm) fn(final); else meBusy = false; };
    clearTimeout(meIdleT); clearTimeout(meBusyT);
    var st = m._pnIdle; if (!st) { st = m._pnIdle = { r: 1, i: 0 }; m.on("render", function () { st.r = performance.now(); }); m.on("idle", function () { st.i = performance.now(); }); }
    try { if (st.i >= st.r && m.loaded() && !m.isMoving()) { run(true); return; } } catch (e) { run(true); return; }
    meIdleT = setTimeout(function () { run(false); }, 1500); meBusyT = setTimeout(function () { if (gen === meGen) meBusy = false; }, 10000);
    m.once("idle", function () { if (!idled) { idled = true; clearTimeout(meIdleT); run(true); } }); if (st.r === 1) m.triggerRepaint();   // (state not known yet)
  }
  function meEnsure(m) {
    try {
      if (!m.getSource(SRC_ME)) { m.addSource(SRC_ME, { type: "geojson", data: EMPTY }); meSig = ""; meOffSig = ""; }
      if (!m.getLayer(L_ME)) { m.addLayer({ id: L_ME, type: "symbol", source: SRC_ME,
        layout: { "icon-image": ["get", "img"], "icon-anchor": "center", "icon-size": ICON_Z, "icon-allow-overlap": true, "icon-ignore-placement": true,
          "icon-rotation-alignment": "viewport", "icon-pitch-alignment": "viewport" }, paint: { "icon-emissive-strength": 1, "icon-translate": [0, 0] } }); meOffSig = ""; }
      else { var ls = (m.getStyle().layers || []); if (ls.length && ls[ls.length - 1].id !== L_ME) m.moveLayer(L_ME); }   // a layer that came later: my marker stays the top layer
    } catch (e) { try { console.warn("olnu glmap me", e && e.message); } catch (x) {} }
  }
  // where I stand at an icon (screen px from its centre): on its LEFT; when another icon or a bar / place NAME is in the way
  // there, ABOVE it (my tag just over the disc). Never on the right (the people count) and never below (friends, the name).
  function mePlace(at, z) {
    var k = zk(z) * (at.sz || 1), c = map.latLngToContainerPoint(at.ll), L = [-Math.round((at.r + 2 + meR) * k), 0], U = [0, -Math.round((at.r + 1 + meBot) * k)];
    var hit = function (o) { return Object.keys(parts).some(function (id) {
      if (id === String(at.id) || !shownPart(id, z)) return false;
      var q = map.latLngToContainerPoint(parts[id].ll), rr = (parts[id].crowd ? parts[id].im.r : 16) * parts[id].sz * zk(z) + meR * k * 0.8;
      return Math.abs(q.x - c.x - o[0]) < rr && Math.abs(q.y - c.y - o[1]) < rr; }); };
    // a name there: my marker is on top and would hide it (owner pictures 15 Nov). One query, only here: no per-frame work.
    var name = function (o) { var g = gm, rr = meR * k * 0.9, q = g ? g.project([at.ll[1], at.ll[0]]) : c, x = q.x + o[0], y = q.y + o[1];   // (GL canvas px: not always the Leaflet container's)
      try { return !!g && g.queryRenderedFeatures([[x - rr, y - rr], [x + rr, y + rr]], { layers: [L_LBL, L_PLACE].filter(function (l) { return g.getLayer(l); }) }).length > 0; } catch (e) { return false; } };   // (its own name too)
    var own = function (o) { return !!GH() && GH().ownHit(parts[String(at.id)], o, k, meR * k * 0.9); }, L2 = [L[0], -Math.round((meR + 4) * k)];   // sweepG T-57 (IC-09): not on this bar's own count / faces either (glhit.js ownHit) · T-18: a face with no character = the PN.pnav initial (faceOf)
    if (!hit(L) && !name(L) && !own(L)) { meWhy = "left"; return L; } if (!hit(U) && !name(U) && !own(U)) { meWhy = "above"; return U; }
    if (!hit(L2) && !own(L2)) { meWhy = "left-up"; return L2; } meWhy = "both taken"; return !hit(L) ? L : !hit(U) ? U : L;   // both taken: never on an icon if one side is free of icons
  }
  // lane crowd: all that is drawn near p (screen px), me = my own marker too (js/glhit.js taken) · does my face stand on its point, or beside it because a name, a number or a friend is there (js/glhit.js aside)?
  function taken(p, z, me) { var q = me && window.GLBARS._me().px, out = GH() ? GH().taken(parts, function (id) { return shownPart(id, z); }, function (l) { return map.latLngToContainerPoint(l); }, zk(z), p) : []; if (q) out.push([q.x - q.r, q.y - q.r, q.x + q.r, q.y + q.r + 10]); return out; }
  function meAside(m, ll, z) { var p = map.latLngToContainerPoint(ll); return GH() ? GH().aside(m, m.project([ll[1], ll[0]]), p, zk(z), taken(p, z), L_LBL) : ""; }
  function meDraw(m) {
    if (!m || !m.getSource || !m.getSource(SRC_ME)) return;
    var z = map.getZoom(), mrg = false; try { mrg = !!(window.PN && PN.meMerged && PN.meMerged()) || (!!meRow && z >= ZONE_Z && !!parts[meRow]); } catch (e) {}   // my own drink pin IS me (app-pins.js) · lane people: or I sit in a friends' row (js/bordet.js)
    if (meCov && meLL) {   // the icon I stood beside is gone, or I have walked away from it: at once (the full check follows)
      var p0 = map.latLngToContainerPoint(meLL), p1 = map.latLngToContainerPoint(meCov.ll), far = Math.sqrt((p0.x - p1.x) * (p0.x - p1.x) + (p0.y - p1.y) * (p0.y - p1.y));
      if (far > (meCov.r * (meCov.sz || 1) + meR * 1.05) * zk(z) + 2 || (!/^(pl|cl):/.test(meCov.id) && !shownPart(meCov.id, z))) meCov = null;
    }
    var mb = meAt && !(window.PN && PN.meAway && PN.meAway(meAt.ll)) ? meAt : null, at = mb && shownPart(mb.id, z) ? mb : meCov, ll = mrg ? null : at ? at.ll : meLL || (mb ? mb.ll : null), f = [], off = [0, 0];   // lane locate: meAway = checked in here, but I have left (js/locate.js)
    if (ll) {
      meSd = at ? "" : meAside(m, ll, z); var img = meImage(m, !!(at || mb), meSd);
      // beside the icon: a PAINT translate in screen px (a layout offset made GL show the old feature with the new offset
      // for a frame: it reloads the tile with the new data). Set again on moveend (the icons scale with the zoom).
      if (at) off = mePlace(at, z);
      if (img) f.push({ type: "Feature", geometry: { type: "Point", coordinates: [ll[1], ll[0]] }, properties: { k: at ? "at" : "me", img: img, sz: at ? at.sz || 1 : 1, at: at ? String(at.id) : "" } });
    }
    var os = off.join(), sig = JSON.stringify(f);
    try {
      var vis = f.length ? "visible" : "none"; if (m.getLayer(L_ME) && (m.getLayoutProperty(L_ME, "visibility") || "visible") !== vis) m.setLayoutProperty(L_ME, "visibility", vis); if (os !== meOffSig && m.getLayer(L_ME)) { meOffSig = os; if (window.ZONES && window.ZONES.relabel) window.ZONES.relabel(); /* lane polish: my marker stepped aside: the numbers of the kommuner look for a free side again */ m.setPaintProperty(L_ME, "icon-translate", off); }   // lane people: I sit in a row = my own layer is off. After a flight GL can keep an old tile with my dot: I was on the map twice
      if (sig !== meSig) { meSig = sig; m.getSource(SRC_ME).setData({ type: "FeatureCollection", features: f }); meTry = 0; meVerify(m, sig); }
    } catch (e) {}
  }
  function seatPx() {   // lane people: my face in a friends' row, where it is drawn (screen px)
    var x = meRow && parts[meRow], q = x && map.getZoom() >= ZONE_Z ? x.im.parts.filter(function (q) { return q.sel === ".cm-me"; })[0] : null, c = q && map.latLngToContainerPoint(x.ll), k = zk(map.getZoom()) * (x && x.sz || 1);
    return q ? { x: c.x + (q.bb[0] + q.bb[2]) / 2 * k, y: c.y + (q.bb[1] + q.bb[3]) / 2 * k, r: (q.bb[2] - q.bb[0]) / 2 * k } : null; }
  // "always visible" safety net: 0.8 s after new data, is the marker GL holds the one we sent? If not (a tile load that
  // overtook a newer one), send it once more (at most 3 times).
  function meVerify(m, sig) {
    clearTimeout(meVerT);
    meVerT = setTimeout(function () {
      if (sig !== meSig || gm !== m || !m.getSource(SRC_ME)) return;
      try { var want = JSON.parse(sig)[0], got = m.querySourceFeatures(SRC_ME)[0], g = got && got.geometry.coordinates, w = want && want.geometry.coordinates;
        var same = !want === !got && (!want || (got.properties.img === want.properties.img && Math.abs(g[0] - w[0]) < 2e-5 && Math.abs(g[1] - w[1]) < 2e-5));
        if (!same && meTry++ < 3) { stats.meFix = (stats.meFix || 0) + 1; m.getSource(SRC_ME).setData({ type: "FeatureCollection", features: want ? [want] : [] }); meVerify(m, sig); }
      } catch (e) {}
    }, 800);
  }
  /* ---------- tap ---------- */
  var synth = false, tapAt = -1e9;
  // map B8 (owner 2026-11-09: a long name of bar A reaching toward bar B stole the tap from B's icon): ICONS decide.
  //   1. the finger is on a bar's disc (its radius + 6 px): the nearest disc wins, full pill or dot;
  //   2. a direct hit on a full pill's count badge / chip (± 2 px): best priority first (the "Folk här" folds);
  //   3. a bar cluster; 4. the nearest icon centre within 28 px; 5. the name label (fallback only); 6. a restaurant dot.
  var TAP_NEAR = 28, TAP_DISC = 6;
  function icoR(id) {   // a bar's drawn disc radius (CSS px), from its image parts
    var x = parts[String(id)], b = x && x.im && x.im.parts.filter(function (q) { return q.sel === ".bar-ico"; })[0];
    return (b ? (b.bb[2] - b.bb[0]) / 2 : 14) * (x && x.sz || 1) * zk(map.getZoom());   // map M2
  }
  function strictHit(m, p, z, pop) {   // relfix: tap rules 1-2 + the 44 px areas (not with a pop-up open); onPreclick + tapThrough. p = GL px
    var hit = null, how = "", g44 = null, B = TAP_NEAR + 6, near = {}; var lays = [L_FULL, L_FRI].concat(z >= DOT_Z || cl.on ? (cl.on ? [L_DOT, L_DOTE, L_CDOT, L_CDOTE, L_CDOTF] : [L_DOT, L_DOTE]) : []).filter(function (l) { return m.getLayer(l); });   // near: bar id -> { f, d (px from its icon centre), r (disc radius) }; a full pill beats its own dot
    m.queryRenderedFeatures([[p.x - B, p.y - B], [p.x + B, p.y + B]], { layers: lays }).forEach(function (f) {
      if (!f.layer) return; if (f.layer.id === L_FRI) f = { properties: f.properties, geometry: f.geometry, source: f.source, layer: { id: L_FULL } };   // (a friends' pill = a full pill)
      if (f.layer.id !== L_FULL && z < DOT_Z && f.source !== SRC_CL) return; var id = String(f.properties.id); if (!byId[id]) return;   // hidden by the zoom rule
      var q = m.project(f.geometry.coordinates), d = Math.sqrt((q.x - p.x) * (q.x - p.x) + (q.y - p.y) * (q.y - p.y)), o = near[id];
      if (!o || (f.layer.id === L_FULL && o.f.layer.id !== L_FULL)) near[id] = { f: f, d: d, r: icoR(id) };
    });
    var list = Object.keys(near).map(function (k) { return near[k]; }).sort(function (a, b) { return a.d - b.d; }), onDisc = list.filter(function (o) { return o.d <= o.r + TAP_DISC; })[0];
    if (onDisc) { hit = onDisc.f; how = "disc"; } if (!hit) list.forEach(function (o) {   // 2: a full pill's count badge / chip
      var pi0 = o.f.layer.id === L_FULL && parts[String(o.f.properties.id)]; if (!pi0) return;
      var k0 = pi0.sz * zk(z), bp0 = m.project(o.f.geometry.coordinates), dx0 = (p.x - bp0.x) / k0, dy0 = (p.y - bp0.y) / k0;   // map M2
      if (!pi0.im.parts.some(function (x) { return x.sel !== ".bar-ico" && dx0 >= x.bb[0] - 2 && dx0 <= x.bb[2] + 2 && dy0 >= x.bb[1] - 2 && dy0 <= x.bb[3] + 2; })) return;
      if (!hit || o.f.properties.sk > hit.properties.sk) { hit = o.f; how = "part"; }
    }); g44 = !hit && !pop && window.PN && PN.glhit ? PN.glhit.bar(m, p, list, function (i) { return parts[i]; }, zk(z), L_FULL, L_PLACE) : null; if (g44) { hit = g44.f; how = "44"; } return { list: list, hit: hit, how: how, g44: g44 }; }   // mapfix5 B9: the 44 px hit areas (js/glhit.js; not while a pop-up is open: that tap only closes, I-110)
  function onPreclick(e) {
    if (!on || synth || !gm || !layersReady || !e || !e.latlng) return;
    var m = gm, z = map.getZoom();
    // mapfix I-110 (owner 2026-11-14: "a tap outside the bar pop-up opens the same bar again; only the X closes it"): while a
    // pop-up is open, a tap only closes it (the pop-up's own preclick + mbx.js _click do that). One exception: the finger is
    // ON another bar's disc / pill part, or ON another restaurant dot: that switches. Never the loose rules (cluster, the
    // nearest icon within 28 px, the name) and never the open bar itself.
    var pop = e._pnPop !== undefined ? e._pnPop : (map._popup && map._popup._map ? map._popup : null);
    var popKey = pop && pop._source && pop._source.options ? String(pop._source.options.olnuKey || "") : "", popId = /^[hp]./.test(popKey) ? popKey.slice(1) : null;
    try {
      var p = m.project([e.latlng.lng, e.latlng.lat]), hit = null, how = "", sh, list, g44;
      // maplight: a tap on a town-crowd lantern = zoom in to where its bars stand apart (never while a pop-up is open: that tap only closes)
      if (!pop && m.getLayer(L_CROWD)) {
        var cf = null, cd = 1e9;
        m.queryRenderedFeatures([[p.x - 26, p.y - 26], [p.x + 26, p.y + 26]], { layers: [L_CROWD] }).forEach(function (f) {
          var q0 = m.project(f.geometry.coordinates), d0 = Math.abs(q0.x - p.x) + Math.abs(q0.y - p.y); if (d0 < cd) { cd = d0; cf = f; } });
        if (cf) {
          var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches, cr = crowds[cf.properties.id], cq = m.project(cf.geometry.coordinates), fi = cr && cr.known.length && GH() ? GH().crowdFace(parts[cf.properties.id].im.parts, p.x - cq.x, p.y - cq.y, zk(z)) : null;
          stats.taps++; stats.lastTap = "crowd:" + cf.properties.id; stats.tapHow = "crowd"; tapAt = performance.now();
          if (e.originalEvent) e.originalEvent._olnuGl = 1;
          if (fi != null && PN.mapFaces) { stats.tapHow = "crowd-face"; PN.mapFaces(cr.known, fi < 0 ? cr.known.length : fi, null); return; }   // lane people: a friend's face under the lantern = that friend
          m.easeTo({ center: cf.geometry.coordinates.slice(), zoom: Math.max(CROWD_Z - 0.9, m.getZoom() + 1), duration: still ? 0 : 420 });
          return;
        }
      }
      sh = strictHit(m, p, z, pop); list = sh.list; g44 = sh.g44; hit = sh.hit; how = sh.how;   // rules 1-2 + the 44 px areas (relfix: shared with tapThrough)
      var own = !!(pop && hit && String(hit.properties.id) === popId);   // mapfix I-110: the open bar itself = close only
      if (own) hit = null;
      if (!pop && !hit && cl.on && clTap(m, p, e)) return;   // ds30 (!pop: the loose rules 3-5 are off while a pop-up is open)
      if (!pop && !hit && list.length && list[0].d <= TAP_NEAR) { hit = list[0].f; how = "near"; }
      if (!pop && !hit && m.getLayer(L_LBL)) {   // 5: the name, only when no icon is near
        var lf = m.queryRenderedFeatures([[p.x - 3, p.y - 3], [p.x + 3, p.y + 3]], { layers: [L_LBL] })[0];
        if (lf && byId[String(lf.properties.id)]) { hit = lf; how = "name"; }
      }
      if (!pop && !hit && GH() && (hit = GH().box(m, p, L_FRI, placeTap ? L_PLACE : null, byId) || GH().box(m, p, L_FULL, placeTap ? L_PLACE : null, byId))) how = "box"; if (!hit && !own && placeTap) {   // sweepG G18: the full pill's image box (glhit.js box) · a restaurant dot
        var pf = m.queryRenderedFeatures([[p.x - 14, p.y - 14], [p.x + 14, p.y + 14]], { layers: [L_PLACE] })[0]   /* ownerfix 3: bigger dot, bigger box */, pl = pf && placeById[String(pf.properties.id)];
        var pll = pl && pop && !pop._source && pop.getLatLng ? pop.getLatLng() : null;   // mapfix I-110: the open place itself = close only
        if (pll && Math.abs(pll.lat - pl.lat) < 1e-6 && Math.abs(pll.lng - pl.lng) < 1e-6) pl = null;
        if (pl) { stats.taps++; stats.lastTap = "place:" + pl.id; if (e.originalEvent) e.originalEvent._olnuGl = 1; synth = true; try { placeTap(pl); } finally { synth = false; } return; }
      }
      if (!hit) { if (pop) { stats.lastTap = "close"; stats.tapHow = "close"; } return; }
      var id = String(hit.properties.id), mk = byId[id], el = mk && mk.getElement && mk.getElement(); if (!el) return;
      // which part was tapped (same folds as a tap on the DOM marker)
      var bp = m.project([mk.getLatLng().lng, mk.getLatLng().lat]), pi = parts[id], kk = (pi ? pi.sz : 1) * zk(z), dx = (p.x - bp.x) / kk, dy = (p.y - bp.y) / kk, sel = how === "44" ? g44.sel : ".bar-ico";
      if (hit.properties.t === 1 && pi && GH()) sel = GH().partAt(pi.im.parts, dx, dy) || sel;
      if (pop && /cm-face|cm-more/.test(sel)) { stats.lastTap = "close"; stats.tapHow = "close"; return; } var tgt = el.querySelector(sel) || el;   // sweepG T-18: one click router: with a pop-up open a face tap only closes
      stats.taps++; stats.lastTap = id + sel; stats.tapHow = how; tapAt = performance.now();
      if (e.originalEvent) e.originalEvent._olnuGl = 1;   // map3d.js: this tap is used
      synth = true;
      // glfix: our own click event, flagged too: it bubbles to the map, and map3d.js (3D house tap → BARLIT.open → a 2nd click
      // on the same marker) must skip it, else Leaflet toggles the just-opened popup closed again
      // d4map: _pnTap = a finger tap (app-pins.js paints the tap ring first and builds the sheet after that frame)
      try { var ev = new MouseEvent("click", { bubbles: true, cancelable: true, view: window }); ev._olnuGl = 1; if (e.originalEvent && e.originalEvent.isTrusted) ev._pnTap = 1; tgt.dispatchEvent(ev); } finally { synth = false; }
    } catch (x) {}
  }

  /* ---------- on / off ---------- */
  var CSS = "html[data-glbars] .leaflet-bars-pane,html[data-glbars] .leaflet-hotbars-pane{display:none}" +
    "html[data-glbars] .me-dot{display:none !important}" +   // a1map I-28: GL draws it (meEnsure)
    // mbx declutter: zoomed out (zones on) the DOM chips may not fight the zone labels: 📍 my-place pins = icon only,
    // arena chips and call-out labels hidden (zone labels + friend faces carry the view)
    "html[data-zones] .mp-pin b,html[data-zones] .mp-pin .mp-more,html[data-zones] .rl-pin-lbl{display:none}" +
    "html[data-zones] .mp-pin{padding:2px 4px;gap:0}html[data-zones] .leaflet-arenapins-pane{display:none}" +
    // nightmap I-81: the arena chip keeps its own size (pnds.css .ap-pin{position:relative} collapsed it to 13 px wide);
    // an icon-only chip = one round disc at every zoom
    ".leaflet-arenapins-pane .ap-pin{position:absolute;width:max-content;box-sizing:border-box}.leaflet-arenapins-pane .ap-pin .ap-i{flex:0 0 auto;display:flex;align-items:center;justify-content:center}" +
    ".leaflet-arenapins-pane .ap-pin.ap-quiet:not(:has(>:not(.ap-i))){width:24px;height:24px;padding:0;gap:0;justify-content:center;border-radius:50%}" +
    ".leaflet-arenapins-pane .ap-pin.ap-quiet:not(:has(>:not(.ap-i))) .ap-i .pni-disc,.leaflet-arenapins-pane .ap-pin.ap-quiet:not(:has(>:not(.ap-i))) .ap-i .ic-disc{margin:0;width:18px;height:18px}";
  function setOn(v) {
    if (on === v) return;
    on = v;
    var de = document.documentElement;
    if (v) de.setAttribute("data-glbars", ""); else de.removeAttribute("data-glbars");
    // mbx: the DOM twins of the GL bars never enter the DOM while GL draws them (hundreds of nodes less)
    try { if (map && map.setVirtualPane) { map.setVirtualPane("bars", v); map.setVirtualPane("hotbars", v); } } catch (e) {}
    lastSig = ""; heatPaintKey = ""; cloudLat = null; heatSig = "";
    try { if (A && A.renderHeat) A.renderHeat(); } catch (e) {}      // heat moves between leaflet.heat and GL
    try { var c = window.CLOUDS && window.CLOUDS._last; if (c && c._map) c.redraw(); else { cloudPts = null; cloudData(); } } catch (e) {}
    if (v) sync();
    try { if (A && A.labels) A.labels(); } catch (e) {}
  }
  function check() {
    var m = glm();
    if (!m) { layersReady = false; setOn(false); return; }
    if (m !== hooked) {
      hooked = m;
      m.on("style.load", function () { if (glm() === m) { layersReady = false; lastSig = ""; heatSig = ""; heatPaintKey = ""; cloudLat = null; imgs = {}; setTimeout(check, 0); } });
    }
    gm = m;
    if (!m.style || !m.style._loaded) { m.once("style.load", function () { setTimeout(check, 0); }); return; }
    layersReady = ensure(m);
    if (!layersReady) { setOn(false); return; }
    if (on) { lastSig = ""; sync(); heatData(true); cloudData(); } else setOn(true);
    editOn = !editOn; editVis();
  }

  var editOn = false;
  function editVis() {
    var v = document.body.classList.contains("ba-edit"); if (v === editOn && layersReady) return;
    editOn = v; if (!gm || !layersReady) return;
    venueIds().forEach(function (id) { try { gm.setLayoutProperty(id, "visibility", v ? "none" : "visible"); } catch (e) {} });
  }
  /* ---------- mbx: 🆘 Hämta mig / 🚗 Skjuts? requests on the map (js/skjuts.js data; coordinator request 2026-11-07) ----------
     A live request sent TO me that has a position = one small DOM pin above everything (pane "pickup", z 720), at every zoom
     (also when zoomed out: somebody needs a ride). Tap = the request sheet (SKJUTS.hudClick). Read-only: no RPC here, the
     rows come from SKJUTS' own poll; checked every 5 s while the page is visible, redrawn only when they change. */
  var pkLayer = null, pkSig = "", PK_CSS = ".pk-pin{position:absolute;left:0;top:0;transform:translate(-50%,-100%);display:flex;align-items:center;gap:4px;padding:3px 9px 3px 4px;" +
    "border-radius:14px;background:#0A0F24;border:2px solid #FF5A4E;color:#FFF6E5;font:700 12px/1.2 var(--body,'Chakra Petch',system-ui,sans-serif);white-space:nowrap;" +
    "box-shadow:0 2px 8px rgba(0,0,0,.6);cursor:pointer;max-width:170px}" +
    ".pk-pin::after{content:'';position:absolute;left:50%;bottom:-7px;transform:translateX(-50%);border:6px solid transparent;border-top-color:#FF5A4E;border-bottom:0}" +
    ".pk-pin b{overflow:hidden;text-overflow:ellipsis}.pk-pin .pk-i{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;background:#FF5A4E;font-size:12px}" +
    ".pk-pin.pk-sk{border-color:#4AA3FF}.pk-pin.pk-sk::after{border-top-color:#4AA3FF}.pk-pin.pk-sk .pk-i{background:#2B6FD6}" +
    ".pk-pin .pk-r{position:absolute;left:14px;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;box-shadow:0 0 0 2px rgba(255,90,78,.7);opacity:0;pointer-events:none}" +
    "@media (prefers-reduced-motion:no-preference){.pk-pin:not(.pk-sk) .pk-r{animation:pkRing 1.8s var(--e-in) infinite}}" +
    "@keyframes pkRing{0%{opacity:.9;transform:scale(.8)}100%{opacity:0;transform:scale(1.9)}}";
  function pkRows() {
    try { var P = window.SKJUTS && window.SKJUTS._poll && window.SKJUTS._poll(); return P && P.incoming ? P.incoming.filter(function (x) { return x && x.live && x.lat != null && isFinite(+x.lat) && isFinite(+x.lng) && x.my_ans !== "kan_inte"; }) : []; }
    catch (e) { return []; }
  }
  function pkSync() {
    if (!map || !window.L || document.hidden) return;
    var rows = pkRows(), sig = rows.map(function (x) { return x.id + ":" + (+x.lat).toFixed(5) + "," + (+x.lng).toFixed(5) + ":" + x.kind + ":" + x.name; }).join("|");
    if (sig === pkSig) return; pkSig = sig;
    if (!pkLayer) {
      if (!map.getPane("pickup")) { map.createPane("pickup"); map.getPane("pickup").style.zIndex = 720; }
      pkLayer = L.layerGroup().addTo(map);
      var st = document.createElement("style"); st.id = "pk-pins-css"; st.textContent = PK_CSS; document.head.appendChild(st);
    }
    pkLayer.clearLayers();
    rows.forEach(function (x) {
      var sk = x.kind === "skjuts", nm = String(x.name || "").slice(0, 20).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
      var mk = L.marker([+x.lat, +x.lng], { pane: "pickup", keyboard: true, title: (sk ? "Skjuts? " : "Hämta mig: ") + (x.name || ""), zIndexOffset: 9000,
        icon: L.divIcon({ className: "pk-mk", iconSize: [0, 0], iconAnchor: [0, 0],
          html: '<div class="pk-pin' + (sk ? " pk-sk" : "") + '"><span class="pk-r"></span><span class="pk-i" aria-hidden="true">' + (sk ? "🚗" : "🆘") + "</span><b>" + nm + "</b></div>" }) });
      mk.on("click", function () { try { window.SKJUTS.hudClick("pk-in:" + x.id); } catch (e) {} });
      pkLayer.addLayer(mk);
    });
    stats.pickups = rows.length;
  }

  window.GLBARS = {
    attach: function (o) {
      A = o; map = o.map;
      try { if (window.BARLIGHT && window.BARLIGHT.attach) window.BARLIGHT.attach({ map: map }); } catch (e) {}   // maplight
      var st = document.createElement("style"); st.id = "glmap-css"; st.textContent = CSS; document.head.appendChild(st);
      document.addEventListener("basemap:change", function () { setTimeout(check, 0); });
      map.on("preclick", onPreclick);
      // glfix: the selected bar (cm-sel, set by app.js after the tier pass) is full + 1.25× at once, not at the next pan
      map.on("popupopen popupclose", function () { if (on) setTimeout(function () { lastSig = ""; sync(); }, 0); });
      map.on("moveend", function () { if (on) { heatPaint(); cloudPaint(); meCheck(); } });   // hotfix1 I-63: meCheck
      // ✏️ BAREA editor (body.ba-edit) hides the marker panes: the GL bar layers hide with them
      if (window.MutationObserver) new MutationObserver(editVis).observe(document.body, { attributes: true, attributeFilter: ["class"] });
      setTimeout(check, 0);
      if (window.PN && PN.idle) PN.idle.every(pkSync, 5000); else setInterval(pkSync, 5000); document.addEventListener("visibilitychange", function () { if (!document.hidden) setTimeout(pkSync, 300); });   // coordfix: PN.idle = no 5 s wake while covered / hidden
    },
    on: function () { return on; },
    sync: sync,
    // a1map I-28: app-map.js showMe(): my position (drawn in GL under the bar icons while GL is on). true = GL draws it.
    me: function (lat, lng) { meLL = lat != null && lng != null && isFinite(+lat) && isFinite(+lng) ? [+lat, +lng] : null;   /* mapfix5 B11: me(null) = no dot (was [0, 0]) */ if (on && gm && layersReady) { meDraw(gm); meCheck(); if (BD() && BD().moved(meLL) && Object.keys(parts).some(function (k) { return parts[k].nf; })) { clearTimeout(seatT); seatT = setTimeout(sync, 300); } } return on; },   // (friends' rows: do I sit down or leave?)
    // tests: my marker. at = the icon I am checked in at, cov = the icon my position is on (I stand beside it), px = where it is drawn
    _me: function () {
      var o = { ll: meLL, at: meAt, cov: meCov, sig: meSig, layers: [L_ME], img: "", px: seatPx(), r: meR, why: meWhy, busy: meBusy, row: meRow };   // busy: a check waits for GL idle · row: I sit in the friends' row of this bar / lantern
      try { var f = JSON.parse(meSig || "[]")[0]; if (f && gm) { var p = gm.project(f.geometry.coordinates), k = zk(map.getZoom()) * (f.properties.sz || 1), off = meOffSig.split(",");   // the offset is screen px (paint translate)
        o.img = f.properties.img; o.k = f.properties.k; o.px = { x: p.x + (+off[0] || 0) + GH().ASIDE[meSd][0] * k, y: p.y + (+off[1] || 0) + GH().ASIDE[meSd][1] * k, r: meR * k }; o.side = meSd; } } catch (e) {}
      return o;
    },
    zk: zk, taken: function (p) { return on ? taken(p, map.getZoom(), true) : []; }, _crowds: function () { return crowds; },
    // townfix (A19): what a person or a group of people (DOM markers) must not cover, in container px: every town lantern, every sign of a bar with people (a dot too), its number, its name and my friends' faces (the real
    // parts: lane crowd, I-191 "nothing covers a number or a name"), and my own marker (disc + "Du" tag). mypins.js moves such a marker a few px aside
    keepOut: function () {
      var z = map.getZoom(), m = null, out = GH() ? GH().taken(parts, function (id) { return (!!parts[id].t || parts[id].pin) && shownPart(id, z); }, function (l) { return map.latLngToContainerPoint(l); }, zk(z)).map(function (b) { return { box: b }; }) : [];
      try { m = this._me(); if (m && m.px && m.ll) { var q = m.px, rr = m.r + 2; out.push({ what: "me", box: [q.x - rr, q.y - rr, q.x + rr, q.y + rr + 10] }); } } catch (e) {}
      return out;
    },
    // app.js renderHeat: pts = [[lat, lng, w]…] or null (heat off). true = drawn in GL (leaflet.heat stays off the map).
    heat: function (pts) { if (!on) return false; heatPts = pts || null; heatData(); return true; },
    // clouds.js redraw: the snapped points {lat, lng, w, a}. true = drawn in GL (the canvas stays empty).
    clouds: function (pts) { if (!on) return false; if (pts !== cloudPts) { cloudPts = pts || null; cloudData(); } else cloudPaint(); return true; },
    stats: stats,
    // glfix: what the GL bars cover on screen (container px), for places.js obstacles: full = its image box (disc, pill,
    // crowd word, badges) + its name; dot = the disc. Dots hidden by the zoom rules are left out.
    rects: function () {
      var out = []; if (!on || !map) return out;
      var z = map.getZoom(), size = map.getSize();
      Object.keys(parts).forEach(function (id) {
        var x = parts[id], im = x.im; if (!x.t && (x.pin ? z < DOT_Z : !clShown(id))) return;
        var p = map.latLngToContainerPoint(x.ll); if (p.x < -120 || p.y < -120 || p.x > size.x + 120 || p.y > size.y + 120) return;
        var k = x.sz * zk(z), W = im.data.width / R, H = im.data.height / R;   // map M2
        if (x.nf) { im.parts.forEach(function (q) { out.push({ l: p.x + q.bb[0] * k, t: p.y + q.bb[1] * k, r: p.x + q.bb[2] * k, b: p.y + q.bb[3] * k, id: id, t1: x.t }); }); return; }   // lane crowd: the real parts, not the whole picture: a restaurant beside my friends keeps its place
        out.push({ l: p.x - im.ox * k, t: p.y - im.oy * k, r: p.x + (W - im.ox) * k, b: p.y + (H - im.oy) * k, id: id, t1: x.t });
        if (x.t && x.lw) out.push({ l: p.x - x.lw * k / 2, t: p.y + x.lt * k, r: p.x + x.lw * k / 2, b: p.y + (x.lt + (x.lh || 18)) * k, id: id, lbl: 1 });
      });
      return out;
    },
    _parts: function (id) { var x = parts[String(id)]; if (!x || !map) return null; var p = map.latLngToContainerPoint(x.ll), k = x.sz * zk(map.getZoom()); return { x: p.x, y: p.y, t: x.t, row: x.row || [], parts: x.im.parts.map(function (q) { return { sel: q.sel, l: p.x + q.bb[0] * k, t: p.y + q.bb[1] * k, r: p.x + q.bb[2] * k, b: p.y + q.bb[3] * k }; }) }; },   // sweepG test hook: one bar's tap parts (map px)
    _view: function () {   // test hook: every GL bar in view as the tiers tests need it
      if (!on || !map || !gm) return null;
      var z = map.getZoom(), size = map.getSize(), placed = {};
      try { gm.queryRenderedFeatures({ layers: [L_LBL] }).forEach(function (f) { placed[f.properties.id] = 1; }); } catch (e) {}
      var out = [];
      Object.keys(parts).forEach(function (id) {
        var x = parts[id], p = map.latLngToContainerPoint(x.ll); if (x.crowd || p.x < 0 || p.y < 0 || p.x > size.x || p.y > size.y) return;
        var ico = x.im.parts.filter(function (q) { return q.sel === ".bar-ico"; })[0], s = x.s;
        out.push({ id: id, full: !!x.t, empty: !!x.e, sel: x.sel, x: p.x, y: p.y, n: s.p ? +s.p.n || 0 : 0, friend: !!(s.p && s.p.f), crowd: !!s.cw,
          lv: x.lv || 0, pill: !!(x.t && s.p), dem: !!x.dem, icoW: ico ? +((ico.bb[2] - ico.bb[0]) * x.sz * zk(z)).toFixed(1) : 0, lbl: !!placed[id] || !!(x.t && x.nf), name: s.name,
          shown: !!x.t || (x.pin ? z >= DOT_Z : clShown(id)) });
      });
      return out;
    },
    _layers: function () { return [L_CLOUD, L_HEAT, L_PLACE, L_DOTE, L_DOT, L_DOTB1, L_DOTB2, L_LBL, L_FULL, L_FRI, L_CROWD].concat(cl.on ? CL_IDS : []).filter(function (id) { return !gm || gm.getLayer(id); }); },
    _cl: function () { return { on: cl.on, dots: cl.feats.length, ids: cl.feats.map(function (f) { return f.properties.id; }).sort().join(), made: cl.made, maxz: CL_MAXZ + 1, src: SRC_CL, layer: L_CL, step: clStep }; },   // ds30 tests (+ a1map I-09)
    // places.js: the restaurant dots it chose (GL draws them under the bars); false = GL is off (keep the DOM dots)
    places: setPlaces,
    tappedAt: function () { return tapAt; },   // map3d.js: a map click right after a GL bar tap (same finger) is that tap, not a tap on the 3D house under it
    // mbx: is this bar drawn in GL right now (full, or a dot the zoom rules show)? (mypins.js: else it draws its own chip)
    shown: function (id) {
      var x = parts[String(id)]; if (on && !x && crowdOf[String(id)]) x = parts[crowdOf[String(id)]];   // maplight: inside a town-crowd lantern = drawn (mypins.js draws no chip of its own over it)
      if (!on || !x || !map) return false;
      var z = map.getZoom(); if (!x.t && (x.pin ? z < DOT_Z : !clShown(id))) return false;
      var p = map.latLngToContainerPoint(x.ll), s = map.getSize(); return p.x >= -20 && p.y >= -20 && p.x <= s.x + 20 && p.y <= s.y + 20;
    },
    // relfix (CI B8 red, 13 Dec): a card over the map (caption, js/delight.js) took the tap of the bar icon UNDER it (DESIGN rule 9: 44 px). Now the bar gets it when the finger is on its disc / part / 44 px area (exact rules only). true = a bar took it
    tapThrough: function (oe) { try { var c = gm.getCanvas().getBoundingClientRect(), p = { x: oe.clientX - c.left, y: oe.clientY - c.top }; if (!on || !layersReady || !oe.detail || (map._popup && map._popup._map) || p.x < 0 || p.y < 0 || p.x > c.width || p.y > c.height || !strictHit(gm, p, map.getZoom(), null).hit) return false;   // detail 0 = keyboard
      map._click(map._mouseEvent("click", oe)); return !!oe._olnuGl; } catch (e) { return false; } },   // the same router as a map tap: onPreclick picks the same bar
    shows: function (id, fix) { var k = crowdOf[id] || String(id), x = parts[k], f = null; try { f = gm.querySourceFeatures(SRC_B, { filter: ["==", ["get", "id"], k] })[0]; } catch (e) {} if (!x || (f && f.properties.img === x.im.k)) return true; if (fix) { stats.refit = (stats.refit || 0) + 1; lastSig = ""; sync(); } return false; },   // lane people: is the new picture of this bar really on the map? Two setData close together can leave the first one there on a slow phone (meVerify has the same fight); fix = send it again
    peek: function () { var s = [byId, parts, meAt, meRow, crowds, crowdOf], o; peeking = true; try { sync(); } finally { peeking = false; } o = { parts: parts, crowds: crowds, crowdOf: crowdOf }; byId = s[0]; parts = s[1]; meAt = s[2]; meRow = s[3]; crowds = s[4]; crowdOf = s[5]; return o; },   // lane people: the next picture, calculated but not drawn (js/landing.js: where will the newcomer sit?)
    _pkSync: function () { pkSig = "-"; pkSync(); return stats.pickups || 0; },
    open: function (id, sel) {   // mbx: open a bar's sheet the way a tap on it does (mypins / barlit used to click the DOM marker, which is virtual now)
      var mk = byId[String(id)], el = mk && mk.getElement && mk.getElement(); if (!el) return false;
      var tgt = el.querySelector(sel || ".bar-ico") || el; synth = true;
      try { var ev = new MouseEvent("click", { bubbles: true, cancelable: true, view: window }); ev._olnuGl = 1; tgt.dispatchEvent(ev); } finally { synth = false; }
      return true;
    },
    spriteOk: function () { return spr.ok; },
    _check: check,
    _feats: function () { try { return gm.getSource(SRC_B)._data.features.concat(cl.feats).map(function (f) { return f.properties; }); } catch (e) { return []; } },
    _marker: function (id) { return byId[String(id)] || null; },
    _vt: function (id) { var x = parts[String(id)]; return x ? { k: x.s.k, at: x.at || "" } : null; },   // map BR1 tests
    _img: function (id) { var x = parts[String(id)]; return x ? { k: x.im.k, ox: x.im.ox, oy: x.im.oy, bottom: x.im.bottom, parts: x.im.parts } : null; }
  };
})();
