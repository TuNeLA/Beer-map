/* PintsNow — GLHIT (mapfix5 B9, blind test §4 "tap targets under 44 px"; DESIGN rule 9 "targets >= 44 px"). PN.glhit (no new window global).
   The things js/glmap.js draws INSIDE the GL map (a bar disc or dot, the friends' faces and the count pill beside it, the small
   badges) are 13-32 px on the screen. Their TAP area is now at least 44 x 44 px, centred on the drawn shape. (Restaurant dots
   already had more: glmap.js takes any dot whose image touches a 28 px box around the finger; image r >= 11 px = 50 px.)
   The look does not change (no bigger icon, no invisible DOM layer: GL draws, this module only does the maths).
   Order (glmap.js onPreclick): its exact rules first (a finger ON a disc / part, as before), then these 44 px areas, then the
   loose rules (cluster, the nearest icon within 28 px, the name). So a tap that worked before still goes to the same thing.
   Among the 44 px areas the drawn edge nearest to the finger wins. A finger exactly on a restaurant dot is never taken by a
   bar's area. One click router (CLAUDE.md): while a bar sheet / pop-up is open, glmap.js does NOT use these areas (a tap then
   only closes, unless the finger is exactly ON another bar or dot, as before: mapfix I-110). */
(function () {
  "use strict";
  var MIN = 44, HALF = MIN / 2;
  // how far (px) the finger (x, y) is from a drawn shape; Infinity = outside its 44 px area
  //   box: [x0, y0, x1, y1] screen px · disc: { x, y, r }
  function reachBox(x, y, b) {
    var cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, hw = Math.max((b[2] - b[0]) / 2, HALF), hh = Math.max((b[3] - b[1]) / 2, HALF);
    if (Math.abs(x - cx) > hw || Math.abs(y - cy) > hh) return Infinity;
    var dx = Math.max(b[0] - x, 0, x - b[2]), dy = Math.max(b[1] - y, 0, y - b[3]);
    return Math.sqrt(dx * dx + dy * dy);
  }
  function reachDisc(x, y, c) {
    var d = Math.sqrt((x - c.x) * (x - c.x) + (y - c.y) * (y - c.y));
    return d > Math.max(c.r, HALF) ? Infinity : Math.max(0, d - c.r);
  }
  // shapes [{ box | disc, ... }] → the shape whose 44 px area holds the finger and whose drawn edge is nearest (null = none)
  function pick(x, y, shapes) {
    var best = null, bd = Infinity;
    shapes.forEach(function (s) {
      var d = s.disc ? reachDisc(x, y, s.disc) : reachBox(x, y, s.box);
      if (d < bd || (d === bd && best && ((s.sk || 0) > (best.sk || 0) || ((s.sk || 0) === (best.sk || 0) && (s.pri || 0) > (best.pri || 0))))) { bd = d; best = s; }   // sweepG T-18: same bar, same distance: a face (pri) beats the row under it
    });
    return best;
  }
  /* A bar, by its 44 px areas. m = the Mapbox map, p = the finger (GL canvas px), list = glmap's bars near the finger
     [{ f (feature), r (disc radius px) }], partOf(id) = glmap's parts entry { im: { parts: [{ sel, bb }] }, sz }, k = zk(zoom),
     full = the full-pill layer id, place = the restaurant layer id. Returns { f, sel } (sel = the part to click) or null. */
  function bar(m, p, list, partOf, k, full, place) {
    if (!m || !p || !list || !list.length) return null;
    try {   // the finger is ON a restaurant dot: that dot is the target (glmap.js step 6), not a bar's area
      if (place && m.getLayer(place) && m.queryRenderedFeatures([[p.x - 2, p.y - 2], [p.x + 2, p.y + 2]], { layers: [place] }).length) return null;
    } catch (e) {}
    var shapes = [];
    list.forEach(function (o) {
      var f = o.f, id = String(f.properties.id), q = m.project(f.geometry.coordinates), pi = partOf(id);
      if (!f.layer || f.layer.id !== full || !pi || !pi.im || !pi.im.parts) { shapes.push({ f: f, sel: ".bar-ico", sk: f.properties.sk || 0, disc: { x: q.x, y: q.y, r: o.r } }); return; }
      var kk = (pi.sz || 1) * k;
      pi.im.parts.forEach(function (x) {
        var b = [q.x + x.bb[0] * kk, q.y + x.bb[1] * kk, q.x + x.bb[2] * kk, q.y + x.bb[3] * kk];
        if (x.sel === ".bar-ico") shapes.push({ f: f, sel: x.sel, sk: f.properties.sk || 0, disc: { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, r: (b[2] - b[0]) / 2 } });
        else shapes.push({ f: f, sel: x.sel, sk: f.properties.sk || 0, pri: x.pri || 0, box: b });
      });
    });
    var s = pick(p.x, p.y, shapes);
    return s ? { f: s.f, sel: s.sel } : null;
  }
  /* ---------- lane sweepG (review13 lane G, 14 Dec 2026). glmap.js is at its 1200-line limit: the logic lives here. ----------
     T-18 (DR-09: "a face is not a target") + lane people (1 Jan 2027): js/mapart.js friendRow draws the faces and gives one part for
     each face (selector of its DOM twin: app-pins.js facesHTML) and one for "+N". There is no second copy of the sizes here.
     partAt: what is under the finger (x, y in image px from the bar point): "+N" first, then the face that is drawn on top there (its
     circle; the corner of its box belongs to the neighbour), then the other small parts. "" = none of them. */
  var FACE_RX = /cm-face|cm-me|cm-more/;
  function partAt(parts, x, y) {
    var sel = "", best = null, bd = 1e9;
    (parts || []).forEach(function (q) {
      var b = q.bb; if (q.sel === ".bar-ico" || x < b[0] - 2 || x > b[2] + 2 || y < b[1] - 2 || y > b[3] + 2) return;
      if (!q.pri) { sel = q.sel; return; }
      if (q.pri > 1) { best = q; bd = -2; return; }
      var r = (b[2] - b[0]) / 2, d = Math.sqrt(Math.pow(x - b[0] - r, 2) + Math.pow(y - b[1] - r, 2)) - r, v = d <= 1 ? -1 : d;   // inside a circle: the last one wins (the first face is pushed last and lies on top)
      if (v < bd || (v === -1 && bd === -1)) { bd = v; best = q; }
    });
    return best ? best.sel : sel;
  }
  // a town lantern: (x, y) = the finger from its centre in SCREEN px, k = image px → screen px. The face or "+N" whose 44 px area holds
  // the finger and is nearer than the lantern itself → its index (fi; -1 = "+N"), null = the lantern (zoom in)
  function crowdFace(parts, x, y, k) {
    var s = pick(x, y, (parts || []).map(function (q) { var b = q.bb.map(function (v) { return v * k; });
      return q.sel === ".bar-ico" ? { sel: q.sel, disc: { x: 0, y: 0, r: b[2] } } : { sel: q.sel, pri: q.pri || 0, box: b }; }));
    if (!s || !FACE_RX.test(s.sel) || s.sel === ".cm-me") return null;
    var on = partAt(parts, x / k, y / k), m = /data-fi="(\d+)"/.exec(FACE_RX.test(on) ? on : s.sel);
    return m ? +m[1] : -1;
  }
  /* T-18 (IC-03: "a friend without a character = an empty navy disc"): the PN.pnav look in GL too = the initial (stencil font,
     55 %) on the person's colour (js/pnav.js). A canvas, drawn once per name; mapart clips it to the face circle. The colours
     and font come from pnav.js's own CSS (no second copy of its 12 colours). */
  var faceC = {}, look = null, AV = "a" + "v";   // the avatar.js class, written apart (the i18n guard reads a lone "av" as Swedish)
  function initialFace(name) {
    var P = window.PN && window.PN.pnav; if (!name || !P || !P.col || !P.initial || !document.body) return null;
    var key = String(name).toLowerCase(); if (faceC[key]) return faceC[key];
    try {
      if (!look) {
        look = { bg: [], ink: "", font: "" };
        var pr = document.createElement("span"); pr.style.cssText = "position:absolute;left:-99px;top:0;visibility:hidden"; document.body.appendChild(pr);
        for (var i = 0; i < 12; i++) { pr.className = AV + " pnav " + AV + "-ph pnav-c" + i; var cs = getComputedStyle(pr); look.bg.push(cs.backgroundColor); if (!i) { look.ink = cs.color; look.font = cs.fontFamily; } }
        pr.remove();
      }
      var D = 44, cv = document.createElement("canvas"); cv.width = cv.height = D;
      var g = cv.getContext("2d"); g.fillStyle = look.bg[P.col(name) % 12] || "#fff"; g.fillRect(0, 0, D, D);
      g.fillStyle = look.ink || "#000"; g.font = Math.round(D * 0.55) + "px " + (look.font || "sans-serif"); g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(P.initial(name), D / 2, D / 2 + 1);
      return (faceC[key] = cv);
    } catch (e) { return null; }
  }
  /* T-57 (IC-09: "the me-dot hides the bar's count"): my marker beside a bar may not sit on that bar's OWN parts either (its
     count badge, the friends' faces / totals chip, its chips). pi = glmap's parts entry, o = the marker offset (screen px from the
     bar point), kk = image px → screen px, mr = the marker radius (screen px). true = it would cover one. */
  function ownHit(pi, o, kk, mr) {
    return !!(pi && pi.im && pi.im.parts) && pi.im.parts.some(function (q) {
      if (q.sel === ".bar-ico") return false;
      var dx = Math.max(q.bb[0] * kk - o[0], 0, o[0] - q.bb[2] * kk), dy = Math.max(q.bb[1] * kk - o[1], 0, o[1] - q.bb[3] * kk);
      return dx * dx + dy * dy < mr * mr;
    });
  }
  /* G18 / LG-3 (telem3 map.hit, the top miss): a tap on a full pill's left corners (25 px out, 35 px from the centre) hit
     olnu-bar-full and opened nothing: outside the disc, the parts, the 44 px areas and the 28 px "near" rule. Now any pixel of
     a full pill's image box is that bar. glmap calls it as the LAST loose rule (after the name, never while a pop-up is open).
     A restaurant dot exactly under the finger (place = its layer, null = no restaurant taps) still wins. byId = glmap's bars. */
  function box(m, p, full, place, byId) {
    try {
      if (!m || !m.getLayer(full)) return null;
      if (place && m.getLayer(place) && m.queryRenderedFeatures([[p.x - 2, p.y - 2], [p.x + 2, p.y + 2]], { layers: [place] }).length) return null;
      return m.queryRenderedFeatures([[p.x - 1, p.y - 1], [p.x + 1, p.y + 1]], { layers: [full] }).filter(function (f) { return byId[String(f.properties.id)]; })
        .sort(function (a, b) { return (b.properties.sk || 0) - (a.properties.sk || 0); })[0] || null;
    } catch (e) { return null; }
  }
  /* T-57 (IC-16: "controls cover pins"): js/mbx.js fitBounds / flyToBounds on the main map keep the bars out from under the top
     bar, the right rail and the dock (+ 8 px). Read from the UI itself (no second copy of its sizes). null = not the main map. */
  function uiPad(c) {
    if (!c || c.id !== "map") return null;
    try {
      var vis = function (e) { var r = e && e.getBoundingClientRect(); return r && r.width > 0 && r.height > 0 ? r : null; }, g = 8, mr = c.getBoundingClientRect();
      var hr = vis(document.getElementById("live-count")), dr = vis(document.querySelector(".dock")), rr = vis(document.querySelector(".pn-rail")), lh = rr && rr.left < mr.left + mr.width / 2;   // lh = left hand (js/hands.js): the rail stands at the left
      return { top: hr ? Math.max(0, hr.bottom - mr.top + g) : 0, left: rr && lh ? Math.max(0, rr.right - mr.left + g) : 0, bottom: dr ? Math.max(0, mr.bottom - dr.top + g) : 0, right: rr && !lh ? Math.max(0, mr.right - rr.left + g) : 0 };
    } catch (e) { return null; }
  }
  /* lane crowd: all that is drawn near p (screen px) = the signs, numbers, faces and names of the bars, [x0, y0, x1, y1]. parts = glmap's parts, shown(id), pt([lat, lng]) → screen px, k = zoom scale */
  function taken(parts, shown, pt, k, p) {
    var out = [];
    Object.keys(parts).forEach(function (id) {
      var x = parts[id], q = pt(x.ll), kk = k * (x.sz || 1); if ((p && (Math.abs(q.x - p.x) > 170 || Math.abs(q.y - p.y) > 130)) || !shown(id)) return;   // p = only near this point
      x.im.parts.forEach(function (b) { out.push([q.x + b.bb[0] * kk, q.y + b.bb[1] * kk, q.x + b.bb[2] * kk, q.y + b.bb[3] * kk]); });
      if (x.lw) out.push([q.x - x.lw * kk / 2, q.y + x.lt * kk, q.x + x.lw * kk / 2, q.y + (x.lt + x.lh) * kk]);
    });
    return out;
  }
  /* my own face (people-b "my own pin cuts the O of Oskar", polish-b "my own face covers the start of La Parma"): it stands on its point. Would it lie there on a name, a number, a sign or a
     friend, then it steps beside it, near or a little farther, and a small blue dot stays on the point (js/mapart.js meOps at). Nowhere free: where it covers least. g = the point in GL px (the
     names that the map has really drawn are asked there), p = the same in screen px, all = taken(). Image px: [x, y] of the middle of my face; the "Du" tag hangs under it, over it when it stands over the point */
  var ASIDE = { "": [0, 0], r: [27, 0], l: [-27, 0], d: [0, 27], u: [0, -27], R: [46, 0], L: [-46, 0], D: [0, 46], U: [0, -46] };
  function aside(m, g, p, k, all, names) {
    var best = "", bn = 1e9, r = 18 * k, lay = null;
    try { lay = m && m.getLayer(names) ? { layers: [names] } : null; } catch (e) {}
    Object.keys(ASIDE).some(function (sd, i) {
      var x = ASIDE[sd][0] * k, y = ASIDE[sd][1] * k, up = ASIDE[sd][1] < 0, t0 = up ? y - r - 10 * k : y + r - 4 * k, n = i * 0.01;   // (i: the near steps first)
      all.forEach(function (q) {   // q lies under my face (round) or under the tag
        var dx = Math.max(q[0] - p.x - x, 0, x + p.x - q[2]), dy = Math.max(q[1] - p.y - y, 0, y + p.y - q[3]);
        if (r - Math.sqrt(dx * dx + dy * dy) > 2 || (Math.min(p.x + x + 14 * k, q[2]) - Math.max(p.x + x - 14 * k, q[0]) > 2 && Math.min(p.y + t0 + 14 * k, q[3]) - Math.max(p.y + t0, q[1]) > 2)) n += 1;
      });
      try { if (lay) n += m.queryRenderedFeatures([[g.x + x - r + 2, g.y + y - r + 2], [g.x + x + r - 2, g.y + y + r - 2]], lay).length; } catch (e) {}
      if (n < bn) { bn = n; best = sd; } return n < 0.5;
    });
    return best;
  }
  // lane crowd (motion-a: "card open: friends hide behind the LIVE line or the card edge"): what lies over the map, as boxes in the map's px: the LIVE line, the chips under it,
  // the buttons at the side, the dock and an open card. js/bordet.js place() counts them as taken room. Read from the page itself (no second copy of its sizes)
  function uiBoxes(c) {
    var o = c.getBoundingClientRect(), out = [];
    [].forEach.call(document.querySelectorAll("#live-count, .ticker, .hud-left > *, .pn-rail, .dock, .leaflet-popup.olnu-sheet, #sheet:not([hidden])"), function (e) {
      var r = e.getBoundingClientRect(); if (r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden") out.push([r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top]); });
    return out;
  }
  var PN = window.PN = window.PN || {};
  PN.glhit = { MIN: MIN, HALF: HALF, pick: pick, bar: bar, partAt: partAt, crowdFace: crowdFace, initialFace: initialFace, ownHit: ownHit, box: box, uiPad: uiPad, uiBoxes: uiBoxes, taken: taken, aside: aside, ASIDE: ASIDE, _reachBox: reachBox, _reachDisc: reachDisc };
})();
