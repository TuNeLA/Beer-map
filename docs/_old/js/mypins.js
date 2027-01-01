/* Öl Nu — 📍 MYPINS: "my" bars stay on the map at every zoom (CONTRACT "PIN-NIVÅER" → 📍 Mina ställen).
   window.MYPINS, in app.js mods(): init, onPoll. No RPC, no new button. Owner: "när man zoomar ut mycket ser man inte
   ställena, inte ens dom man ska till".
   My bars (one reason each, best first):
     🏃 my "Jag ä på väg" target (BARSPLUS.eta.mine) · 🪖 a call-out I made or said yes / maybe to (RALLY.list) ·
     🚪 the bar I am checked in at (olnu.checkin) · 👥 friends / group mates drinking there now (app beers with friend_name) ·
     📅 my "Går" events tonight (EVSHEET going state, event at a bar or with its own point) · 📍 the selected bar (open sheet).
   - js/tiers.js gives these bars the full pill whenever their marker is drawn (ignores cap and minimum zooms; map M3: not
     under the app UI, where only the pill hides). Zone labels (zones.js) step aside from these chips.
   - Where no marker of that bar shows (zoom < 13 for quiet bars, < 11 for every bar, or a dot hidden in the town view), a small
     labelled pin "🏃 Pitchers" is drawn in its own pane "mypins" (z 700: above the people count chips 600 and every bar pane).
     Max 8 pins in view; pins that would touch merge into the best one (with +N). Tap → zoom to the bar (z ≥ 16) and open its sheet.
   - Redrawn after each tier pass (js/tiers.js calls MYPINS.sync), on the poll and on moveend; diffed by id. */
(function () {
  "use strict";
  var A = null, map = null, layer = null, drawn = {}, raf = 0, MAX = 8, lastSig = "";
  var RANK = { eta: 6, rally: 5, ci: 4, friends: 3, go: 2, sel: 1 };
  // sweepD T-50/IC-08: PNI icons, not emoji, in this map chrome (checked in = pin-check; the door meant in AND out)
  var EMO = { eta: "walk", rally: "medal", ci: "pin-check", friends: "users", go: "calendar", sel: "pin" };
  function icons(names) { var P = window.PNI; return P ? String(names).split(" ").map(function (n) { return P.svg(n, "mp-i"); }).join("") : ""; }
  var CSS =
    ".leaflet-mypins-pane .mp-w{background:none;border:0}" +
    ".mp-pin{position:absolute;left:0;bottom:0;transform:translate(-50%,0);display:inline-flex;align-items:center;gap:3px;padding:2px 7px 2px 5px;" +
      "border-radius:12px;background:rgba(16,22,36,.95);border:1.5px solid var(--amber,#f5a623);color:#fff6e0;white-space:nowrap;" +
      "font:700 11px/1.25 var(--body,system-ui,sans-serif);box-shadow:0 2px 6px rgba(0,0,0,.55);cursor:pointer;max-width:150px}" +
    // map 25: the tail is ::before (pnds.css uses ::after as the invisible 44 px hit box: a tail there became a chip-wide band)
    ".mp-pin::before{content:\"\";position:absolute;left:50%;bottom:-6px;transform:translateX(-50%);border:6px solid transparent;border-top-color:var(--amber,#f5a623);border-bottom:0;pointer-events:none}" +
    ".mp-pin::after{border:0}" +
    ".mp-pin b{overflow:hidden;text-overflow:ellipsis;font-weight:700}" +
    ".mp-pin .mp-i{width:13px;height:13px;flex:none;vertical-align:-2px}.mp-pin>span{display:inline-flex;gap:1px}" +
    ".mp-pin.mp-eta{max-width:min(210px,70vw)}" +   // uifix4 I-95: room for "På väg till …"
    ".mp-pin.mp-friends{border-color:var(--green,#3ddc84)}.mp-pin.mp-friends::before{border-top-color:var(--green,#3ddc84)}" +
    ".leaflet-marker-icon.mp-under{visibility:hidden !important;pointer-events:none !important}" +   /* map 25: people under a my-pin chip */
    ".mp-more{font-style:normal;font-weight:700;color:var(--amber-2,#ffd27a);margin-left:2px}" +
    ".mp-dot{position:absolute;left:-4px;top:-4px;width:8px;height:8px;border-radius:50%;background:var(--amber,#f5a623);border:1.5px solid #fff;box-shadow:0 0 4px rgba(0,0,0,.6)}";
  function sv() { return !window.I18N || window.I18N.lang !== "en"; }
  function byId(id) { try { return id != null && window.BARS && window.BARS.byId ? window.BARS.byId(String(id)) || null : null; } catch (e) { return null; } }
  function spot(lat, lng) { try { return window.BARS && window.BARS.nearestSpot ? window.BARS.nearestSpot(+lat, +lng) : null; } catch (e) { return null; } }
  // {key: {id, lat, lng, name, why}}; key = bar id (or "p:lat,lng" for a place with no bar)
  function mine() {
    var out = {};
    var add = function (why, bar, lat, lng, name) {
      if (!bar && !(isFinite(lat) && isFinite(lng))) return;
      var k = bar ? String(bar.id) : "p:" + (+lat).toFixed(4) + "," + (+lng).toFixed(4), o = out[k];
      if (o && RANK[o.why] >= RANK[why]) return;
      out[k] = { id: bar ? String(bar.id) : null, lat: bar ? bar.lat : +lat, lng: bar ? bar.lng : +lng, name: (bar && bar.name) || name || "", why: why };
    };
    try { var e = window.BARSPLUS && window.BARSPLUS.eta && window.BARSPLUS.eta.mine && window.BARSPLUS.eta.mine();
      if (e && !e.arrived) add("eta", byId(e.bar_id) || spot(e.lat, e.lng), e.lat, e.lng, e.bar_name); } catch (x) {}
    try { (window.RALLY && window.RALLY.list ? window.RALLY.list() : []).forEach(function (r) {
      if (!(r.is_mine || r.my_answer === "yes" || r.my_answer === "maybe")) return;
      add("rally", byId(r.bar_id) || spot(r.lat, r.lng), r.lat, r.lng, r.place); }); } catch (x) {}
    try { var c = window.U && window.U.ls ? window.U.ls.getJSON("olnu.checkin", null) : null;
      if (c && c.until && Date.now() < c.until) add("ci", byId(c.id) || spot(c.lat, c.lng), c.lat, c.lng, c.name); } catch (x) {}
    try { (A && A.beers ? A.beers() : []).forEach(function (b) {
      if (!b.friend_name || !b.precise || b.snap === "area") return;
      var bar = byId(b.bar_id) || (b.snap ? null : spot(b.lat, b.lng)); if (bar) add("friends", bar); }); } catch (x) {}
    try {
      var ev = window.EVSHEET, rows = ev && ev._cache ? (ev._cache().rows || []) : [], gs = ev && ev._going ? ev._going() : null, now = Date.now();
      rows.forEach(function (r) {
        var s = gs && gs.by && gs.by[String(r.id)]; if (!s || !s.mine) return;
        var st = Date.parse(r.starts_at); if (!(st > now - 4 * 3600e3 && st < now + 16 * 3600e3)) return;   // tonight
        add("go", byId(r.bar_id), r.lat, r.lng, r.place || r.title);
      });
    } catch (x) {}
    try { var sel = document.querySelector(".cm.cm-sel[data-bar]"); if (sel) add("sel", byId(sel.getAttribute("data-bar"))); } catch (x) {}
    return out;
  }
  function ids() { var m = mine(), o = {}; Object.keys(m).forEach(function (k) { if (m[k].id) o[m[k].id] = m[k].why; }); return o; }
  // the bar's own marker is on screen (and not a hidden dot)?
  function shown(id) {
    if (!id || !map) return false;
    if (window.GLBARS && GLBARS.on && GLBARS.on() && GLBARS.shown) return GLBARS.shown(id);   // mbx: GL bars
    var ic = map.getContainer().querySelector('.cm[data-bar="' + String(id).replace(/["\\]/g, "") + '"]'); if (!ic) return false;
    try { return getComputedStyle(ic).opacity > 0.3; } catch (e) { return true; }
  }
  function label(x) {
    var n = String(x.name || (sv() ? "Hit" : "Here")); if (n.length > 18) n = n.slice(0, 17) + "…";
    // uifix4 I-95 (owner: "På väg till O'Learys"): my departure chip says what it is, not only "🏃 O'Learys". A merged chip
    // ("🏃👥 La Parma +1") keeps the short form. The tap opens the bar / place card with my "På väg" box (night3).
    var eta = x.why === "eta" && !x.whys, full = (sv() ? "På väg till " : "On the way to ") + String(x.name || "");
    if (eta) n = (sv() ? "På väg till " : "On the way to ") + n;
    return '<div class="mp-pin mp-' + x.why + '" title="' + window.U.esc(eta ? full : x.name || "") + '"' + (eta ? ' aria-label="' + window.U.esc(full) + '"' : "") +
      '><span aria-hidden="true">' + icons(x.whys || EMO[x.why]) + "</span><b>" + window.U.esc(n) + "</b>" +
      (x.more ? '<i class="mp-more">+' + x.more + "</i>" : "") + '</div><i class="mp-dot" aria-hidden="true"></i>';
  }
  function sync() {
    if (!map || !layer || !window.L) return;
    var m = mine(), W = map.getSize().x, H = map.getSize().y;
    var list = Object.keys(m).map(function (k) { var x = m[k]; x.k = k; x.p = map.latLngToContainerPoint([x.lat, x.lng]); return x; })
      .filter(function (x) { return x.p.x > -40 && x.p.y > -40 && x.p.x < W + 40 && x.p.y < H + 40 && !shown(x.id); })
      .sort(function (a, b) { return RANK[b.why] - RANK[a.why]; });
    var kept = [], want = {};
    list.forEach(function (x) {
      var near = null;
      kept.forEach(function (k) { if (!near && Math.abs(k.p.x - x.p.x) < 70 && Math.abs(k.p.y - x.p.y) < 26) near = k; });
      if (near) {   // one pin: [walk][users] "La Parma +1"
        near.more = (near.more || 0) + 1;
        var w0 = near.whys || EMO[near.why]; near.whys = (" " + w0 + " ").indexOf(" " + EMO[x.why] + " ") >= 0 ? w0 : w0 + " " + EMO[x.why]; return;
      }
      if (kept.length >= MAX) return;
      x.more = 0; x.whys = null; kept.push(x); want[x.k] = x;
    });
    Object.keys(drawn).forEach(function (k) {
      var d = drawn[k], w = want[k];
      if (!w) { layer.removeLayer(d.m); delete drawn[k]; return; }
      var wk = w.why + "|" + w.name + "|" + w.more + "|" + w.whys;
      if (d.key !== wk) { d.key = wk; d.m.setIcon(icon(w)); }
      d.m.setLatLng([w.lat, w.lng]); delete want[k];
    });
    Object.keys(want).forEach(function (k) {
      var x = want[k], mk = window.L.marker([x.lat, x.lng], { pane: "mypins", icon: icon(x), keyboard: true, title: x.name, bubblingMouseEvents: false, zIndexOffset: RANK[x.why] * 100 });
      mk.on("click", function () { go(x); });
      mk.addTo(layer); drawn[k] = { m: mk, key: x.why + "|" + x.name + "|" + x.more + "|" + x.whys };
    });
    later(60);   // map 25 (after the people markers of this move)
    // map M3: the zone labels step aside from these chips: tell zones.js when the chips changed
    var sig = Object.keys(drawn).map(function (k) { var d = drawn[k], ll = d.m.getLatLng(); return k + d.key + ll.lat.toFixed(5) + ll.lng.toFixed(5); }).join("|");
    if (sig !== lastSig) { lastSig = sig; try { if (window.ZONES && ZONES.relabel) ZONES.relabel(); } catch (e) {} }
  }
  // map 25: a people pin / cluster under a my-pin chip shows the same people: it hides behind the chip (one pill per bar)
  var unT = 0, unT2 = 0, unT3 = 0;
  // new / re-used people markers get their place one GL frame later: check again a bit after
  function later(ms) { clearTimeout(unT); clearTimeout(unT2); clearTimeout(unT3); unT = setTimeout(unstack, ms); unT2 = setTimeout(unstack, 450); unT3 = setTimeout(unstack, 1200); }
  // townfix (A19, owner 15 Nov): a people cluster / people pin never covers a town lantern (its number, its friends' faces) or my own
  // marker. It is moved a few px aside (CSS `translate`, so Leaflet's own transform is not touched); no free spot within 90 px = hidden.
  var DIRS = [[1, 0], [-1, 0], [0, -1], [0, 1], [0.7, -0.7], [-0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]];
  function hit(r, b, m) { return r[0] < b[2] + m && r[2] > b[0] - m && r[1] < b[3] + m && r[3] > b[1] - m; }
  function keepOut() {
    var out = [];
    try {
      if (!window.GLBARS || !GLBARS.on || !GLBARS.on() || !GLBARS.keepOut) return out;
      var c = map.getContainer().getBoundingClientRect();
      GLBARS.keepOut().forEach(function (o) { out.push([o.box[0] + c.left, o.box[1] + c.top, o.box[2] + c.left, o.box[3] + c.top]); });
    } catch (e) {}
    return out;
  }
  function aside(e, r0, boxes) {   // e = the .pn-cl / .pn-p, r0 = its rect now (with its own shift); → true when it had to hide
    var dx0 = +e.getAttribute("data-tf-dx") || 0, dy0 = +e.getAttribute("data-tf-dy") || 0, r = [r0.left - dx0, r0.top - dy0, r0.right - dx0, r0.bottom - dy0];
    var bad = boxes.filter(function (b) { return hit(r, b, 3); }), best = null, d, i;
    if (bad.length) {
      for (d = 6; d <= 90 && !best; d += 6) for (i = 0; i < DIRS.length && !best; i++) {
        var x = DIRS[i][0] * d, y = DIRS[i][1] * d, q = [r[0] + x, r[1] + y, r[2] + x, r[3] + y];
        if (!boxes.some(function (b) { return hit(q, b, 3); }) && q[0] > 0 && q[2] < innerWidth && q[1] > 0 && q[3] < innerHeight) best = [Math.round(x), Math.round(y)];
      }
    }
    var dx = best ? best[0] : 0, dy = best ? best[1] : 0;
    if (dx !== dx0 || dy !== dy0) { e.style.translate = dx || dy ? dx + "px " + dy + "px" : ""; e.setAttribute("data-tf-dx", dx); e.setAttribute("data-tf-dy", dy); }
    return bad.length > 0 && !best;
  }
  function unstack() {
    try {
      var chips = [].map.call(document.querySelectorAll(".leaflet-mypins-pane .mp-pin"), function (e) { return e.getBoundingClientRect(); }).filter(function (r) { return r.width > 0; });
      [].forEach.call(document.querySelectorAll(".leaflet-marker-icon.mp-under"), function (e) { e.classList.remove("mp-under"); });
      var ko = keepOut();
      [].forEach.call(document.querySelectorAll(".leaflet-marker-icon > .pn-cl, .leaflet-marker-icon > .pn-p"), function (e) {
        var r = e.getBoundingClientRect(); if (!r.width) return;
        if (chips.some(function (c) { return r.left < c.right + 4 && r.right > c.left - 4 && r.top < c.bottom + 10 && r.bottom > c.top - 10; })) { e.parentNode.classList.add("mp-under"); return; }
        if (aside(e, r, ko)) e.parentNode.classList.add("mp-under");   // nowhere to go: hidden, never over a lantern or my marker
      });
    } catch (e) {}
  }
  function icon(x) { return window.L.divIcon({ html: label(x), className: "mp-w", iconSize: [0, 0], iconAnchor: [0, 10] }); }
  // night3 I-95: a tap ALWAYS opens the bar card (with my "På väg" box: Framme! / Avbryt). It did nothing when the GL marker
  // click was a no-op, the marker was not drawn, its popup was already open (a click toggled it shut) or moveend never came.
  function barOpen(x) {   // a bar card is open at this place (the Leaflet popup; on a phone it is drawn as the bottom sheet)
    try {
      var pp = map._popup, ll = pp && map.hasLayer(pp) && pp.getLatLng(), el = pp && pp.getElement && pp.getElement();
      return !!(ll && el && /olnu-bar/.test(el.className) && Math.abs(ll.lat - x.lat) < 2e-4 && Math.abs(ll.lng - x.lng) < 2e-4);
    } catch (e) { return false; }
  }
  function showEta() {
    var b = document.querySelector(".leaflet-popup.olnu-bar .pp-sec-eta");
    if (b && b.scrollIntoView) try { b.scrollIntoView({ block: "nearest" }); } catch (e) {}
  }
  function go(x) {
    var z = Math.max(16, map.getZoom()), done = false, id = x.id ? String(x.id).replace(/["\\]/g, "") : "";
    if (barOpen(x)) { showEta(); return; }
    var tap = function () {
      if (done) return; done = true;
      var hit = false;
      try { if (x.id && window.GLBARS && GLBARS.on && GLBARS.on() && GLBARS.open && GLBARS.open(x.id)) hit = true; } catch (e) {}   // mbx: GL bars
      if (!hit) { var ic = id && map.getContainer().querySelector('.cm[data-bar="' + id + '"] .bar-ico'); if (ic) ic.dispatchEvent(new MouseEvent("click", { bubbles: true })); }
      setTimeout(function () {
        if (!barOpen(x)) { var bar = byId(x.id); if (bar && A && A.openBar) try { A.openBar(bar); } catch (e) {} }
        setTimeout(showEta, 400);
      }, 450);
    };
    map.once("moveend", function () { setTimeout(tap, 350); });
    setTimeout(tap, 1600);   // moveend did not come (the view was already there)
    map.setView([x.lat, x.lng], z);
  }
  function soon() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; try { sync(); } catch (e) {} }); }
  window.MYPINS = {
    init: function (api) {
      A = api; map = A.map;
      if (!map.getPane("mypins")) { map.createPane("mypins"); map.getPane("mypins").style.zIndex = 700; }
      var st = document.createElement("style"); st.id = "mypins-css"; st.textContent = CSS; document.head.appendChild(st);
      layer = window.L.layerGroup().addTo(map);
      map.on("moveend zoomend popupopen popupclose", soon);
      var pass = function () { if (!document.hidden) unstack(); };   // map 25 + townfix (lanterns too): slow safety pass (not per frame)
      if (window.PN && PN.idle) PN.idle.every(pass, 1500); else setInterval(pass, 1500);   // timers B10: sleeps while the map is out of sight
      // map 25 + townfix: a marker that is ADDED is checked at once (this callback runs before the next paint), so a re-drawn cluster never
      // shows for a few frames over a chip / lantern before the timers below catch it (the CI flake of the town-zoom test)
      if (window.MutationObserver) new MutationObserver(function (ms) {
        var add = ms.some(function (m) { return [].some.call(m.addedNodes, function (n) { return n.nodeType === 1 && (n.classList.contains("leaflet-marker-icon") || (n.querySelector && n.querySelector(".pn-cl, .pn-p"))); }); });
        if (add) unstack();
        later(80);
      }).observe(map.getContainer(), { childList: true, subtree: true });
      map.on("zoomend moveend", function () { unstack(); });
      soon();
    },
    onPoll: function () { soon(); },
    sync: soon, ids: ids, _mine: mine, _drawn: function () { return Object.keys(drawn); }
  };
})();
