/* PintsNow — MAPFEEL (lane motion, 1 Jan 2027; T6-motion 2.14): how the map moves. Parts of the map class of js/mbx.js, kept apart
   because that file is at its size limit. No RPC, no button, no text.
   THE CAMERA. The way on the screen gives the time of a flight (flyMs): up to 1 km 0.35 s, 3 km 0.7 s, never over 1.4 s. A
   duration from the caller is not used any more: 40 places had about 1 s for 100 m and for 200 km.
   Too far to fly (about 20 km, or a dive from the whole country to one street), or a person who asked the phone for less motion: no
   flight, a DIP: the map goes dark, is there, comes back. Never "essential: true" in a camera call: that word switches the phone's own
   setting off, and a full-screen zoom is the strongest trigger for a dizzy person.
   THE BUBBLES (T6 S5). A bubble of people opens WHILE you zoom, with a tap or with two fingers, and closes the same way.
   THE FINGER (T1-buttons 2). iOS 27 seems to drop the click of a tap when code cancelled a touchmove of this tap, even a move of less than
   1 px (react-remove-scroll #174, maplibre-gl-js #8602, WebKit 322561: read by title only). Mapbox cancels EVERY touchmove. So on iOS 27
   the map library does not see a finger before it has gone SLIP px; then it is a pan and every move passes. Any other phone: no listener,
   nothing changes. PROBABLE, not proven on a phone: compare map.hit with ux.rage by iOS version in our log after the release. */
(function () {
  "use strict";
  var W = window, MBX = W.MBX, L = MBX.L, DU = L.DomUtil;
  function still() { try { return !!W.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }

  /* ---------- time and curve ---------- */
  // px = the way on the screen at the start zoom, a / b = the long side of the view before / after in the same px. S = the length of the
  // best zoom + pan path (van Wijk and Nuij 2003, rho 1.42: the path that Mapbox flies) → ms. 0 = too far: no flight.
  var FLY = MBX.FLY = { rho: 1.42, speed: 2.4, min: 350, max: 1400, far: 4.2 };
  MBX.flyMs = function (px, a, b) {
    var r = FLY.rho, S;
    function f(w, sg) { var q = (b * b - a * a + sg * Math.pow(r, 4) * px * px) / (2 * w * r * r * px); return Math.log(Math.sqrt(q * q + 1) - q); }
    S = px < 1 ? Math.abs(Math.log(b / a)) / r : (f(b, -1) - f(a, 1)) / r;
    return !isFinite(S) || S > FLY.far ? 0 : Math.round(Math.max(FLY.min, Math.min(FLY.max, S / FLY.speed * 1000)));
  };
  // { easing: "--e-in" } → the curve of that token for the map library (js/mo.js); nothing = the library's own slow in, slow out
  MBX.easeOf = function (o) { var f = o && o.easing && W.PN && W.PN.mo ? W.PN.mo.curve(o.easing) : null; return f ? { easing: f } : {}; };

  /* ---------- a bubble opens WHILE the map zooms (T6 S5) ---------- */
  // Before: the flight, then the faces. Now the groups of the zoom we fly to are made at the tap (js/mbx.js _run with zt): the faces come out
  // of the bubble, and the zoom itself pulls them apart. No second drawing at the end (the same zoom = the same groups). Tilted map: as before.
  // They land in the free part of the map, a whole face away from the chips, the rail and the dock, as large as they fit (steps of 1/4 zoom).
  L.ClusterMarker.include({
    zoomToBounds: function () {
      var g = this._group, m = g._map, b = this.getBounds(), u = m && m._pad(), f = 34, z = m && m.getZoom(), v; if (!m) return;
      v = m._boundsView(b, { paddingTopLeft: [u.left + f, Math.max(u.top + f, 150 + f)], paddingBottomRight: [u.right + f, u.bottom + f] }); if (!v) return;
      if (v.z <= z) v = { c: b.getCenter(), z: Math.min(m.getMaxZoom(), z + 1) };
      if (m._gl && !(W.PNTILT && W.PNTILT.pitched(m))) g._run(false, v.z);
      m.flyTo(v.c, v.z);
    }
  });
  function onScreen(m, x) { var p = m.latLngToContainerPoint(x.getLatLng()), s = m.getSize(), e = 40; return p.x > -e && p.y > -e && p.x < s.x + e && p.y < s.y + e; }   // the others need no motion = less work
  // a new face (or bubble): zoom in = it pops out of the bubble, 25 ms after the one before it (8 steps at most); else it fades in (js/mapfade.js). → the next number
  MBX.faceIn = function (m, x, open, i) {
    var el = x._icon, cl = open ? "mbx-open" : "mbx-in"; if (!el || !x._mounted || !onScreen(m, x)) return i;
    el.style.setProperty("--i", Math.min(7, i)); el.classList.add(cl); el.addEventListener("animationend", function () { el.classList.remove(cl); }, { once: true }); return i + 1;
  };
  // a bubble that opens goes out in 150 ms (it still moves with the map), then it is gone
  MBX.bubbleOut = function (m, c) {
    if (!c._icon || !c._mounted || still() || !onScreen(m, c)) { m.removeLayer(c); return; }
    c._icon.classList.add("mbx-out"); setTimeout(function () { m.removeLayer(c); }, 170);
  };
  // zoom out: a face (or a small bubble) that goes into the bubble "to" moves 30 % of the way to it and fades in 150 ms. A copy does it
  // (it moves with the map too); the pin itself is gone at once, so nothing waits and nothing must be undone. 12 at a time.
  var nJoin = 0;
  MBX.join = function (m, x, to) {
    var el = x._icon, o = x.options.icon && x.options.icon.options, g, a, b; if (!to || !el || !o || o.iconUrl || !x._mounted || nJoin > 11 || still() || !onScreen(m, x)) return;
    a = m.latLngToContainerPoint(x.getLatLng()); b = m.latLngToContainerPoint(to.getLatLng()); nJoin++;
    g = L.marker(x.getLatLng(), { icon: L.divIcon(L.extend({}, o, { html: el.innerHTML, className: el.className.replace(/leaflet-\S+|mbx-\S+/g, "") + " mbx-join" })), pane: x.options.pane, interactive: false, keyboard: false }).addTo(m);
    g._icon.setAttribute("aria-hidden", "true"); g._icon.style.setProperty("--jx", Math.round((b.x - a.x) * 0.3) + "px"); g._icon.style.setProperty("--jy", Math.round((b.y - a.y) * 0.3) + "px");
    setTimeout(function () { nJoin--; m.removeLayer(g); }, 170);
  };
  // The fingers (or the wheel) zoom: new groups at each 0.6 zoom step, 0.18 s apart at least (each time = new faces in the page = work for the
  // phone). Before: nothing until the fingers let go. Not for flights from code (no originalEvent), not for the tilted map, not on a phone where
  // the last grouping took over 6 ms.
  L.MarkerClusterGroup.include({
    _live: function (e) {
      var m = this._map, t = performance.now(), c = MBX.stats.lastCluster;
      if (!e || !e.originalEvent || !m || this._zt || this._z == null || Math.abs(m.getZoom() - this._z) < 0.6 || t - (this._tl || 0) < 180 || (c && c.ms > 6) || (W.PNTILT && W.PNTILT.pitched(m))) return;
      this._tl = t; this._run(false);
    }
  });

  /* ---------- the finger ---------- */
  MBX.fingers = function (gl) { var box = gl.getContainer(); MBX.holdFingers(box); MBX.tapGuard(box); MBX.keepZoom(gl); };
  // mapbox-gl 3.32.0 takes back the last step of a two-finger zoom when the fingers let go (HandlerManager sets tr.zoom = _originalZoom: the zoom
  // BEFORE that step; it is meant for a pan over hills). One step on a slow phone is 10 to 25 % of the picture: the map twitches back. Here that
  // value follows the zoom. A private field of the library: gone in a later version = nothing happens (motion-pw.js "pinch" sees it).
  MBX.keepZoom = function (gl) { gl.on("zoom", function () { var h = gl.handlers; if (h && h._originalZoom != null) h._originalZoom = gl.getZoom(); }); };
  // A finger that began on a face or a bubble sends all its moves to THAT element. Out of the page = the map hears no more of the finger, and the
  // zoom stops dead. So an element under a finger stays in the page (hidden) until the fingers are gone, and the marker gets a new one.
  var under = [], parked = [];
  MBX.holdFingers = function (box) {
    var o = { capture: true, passive: true };
    function look(e) { under = Array.prototype.map.call(e.touches, function (t) { return t.target; }); if (!e.touches.length) parked.splice(0).forEach(function (el) { DU.remove(el); }); }
    ["touchstart", "touchend", "touchcancel"].forEach(function (t) { box.addEventListener(t, look, o); });
  };
  MBX.held = function (x) {
    var el = x._icon; if (!el || !under.some(function (t) { return el === t || el.contains(t); })) return false;
    el.style.visibility = "hidden"; parked.push(el); x._icon = null; x._initIcon(); return true;
  };
  var SLIP = 10;
  function ios27() {
    var n = navigator, ua = n.userAgent || "", v;
    if (!/iPhone|iPad|iPod/.test(ua) && !(n.platform === "MacIntel" && n.maxTouchPoints > 1)) return false;
    v = /Version\/(\d+)/.exec(ua); if (v) return +v[1] >= 27;   // Safari says its version (the number after "iPhone OS" stands still at 18 since iOS 26)
    try { return W.CSS.supports("appearance", "base-select"); } catch (e) { return false; }   // the Home Screen app says no version: this CSS came with Safari 27
  }
  MBX.tapGuard = function (box) {
    if (!ios27()) return false;
    var x0 = 0, y0 = 0, hide = false, o = { capture: true, passive: true };   // capture on the parent of the map library's own box: we run first
    box.addEventListener("touchstart", function (e) {
      var t = e.touches[0]; hide = e.touches.length === 1 && !(e.target.closest && e.target.closest(".leaflet-popup")); x0 = t.clientX; y0 = t.clientY;
    }, o);
    box.addEventListener("touchmove", function (e) {
      var t = e.touches[0];
      if (hide && e.touches.length === 1 && Math.hypot(t.clientX - x0, t.clientY - y0) <= SLIP) e.stopPropagation(); else hide = false;
    }, o);
    return (MBX.stats.tapGuard = true);
  };

  L.Map.include({
    _camTok: 0,   // counts the camera moves (js/mbx.js too): a newer move wins over a dip that still waits
    // o.sync = ms of a card that opens at the same time: a short way takes the card's time and curve (o.easing), so both move as one thing
    _fly: function (ll, zoom, o) {
      var self = this, cam = { center: [ll.lng, ll.lat], zoom: Math.max(0, zoom - 1) }, ms = still() ? 0 : this._flyMs(ll, zoom);
      if (!ms) return this._dip(function () { if (self._gl) self._gl.jumpTo(cam); });
      if (o.sync && ms <= o.sync * 1.35) { ms = o.sync; L.extend(cam, MBX.easeOf(o)); }
      this._camTok++; cam.duration = ms; this._gl.flyTo(cam);
      return this;
    },
    _flyMs: function (ll, zoom) {
      var s = this.getSize(), z = this.getZoom(), p = this.project(ll, z), a = Math.max(s.x, s.y, 1);
      return MBX.flyMs(p.distanceTo(this.project(this.getCenter(), z)), a, a / Math.pow(2, zoom - z));
    },
    // dark in --m-2 (100 ms), the jump, light again in --m-4 when the new tiles are there (waits 0.4 s at most). A newer camera move wins.
    _dip: function (jump) {
      var self = this, tok = ++this._camTok, el = DU.create("div", "mbx-dip", this._container), t0 = 0;
      function finger(e) { if (e.originalEvent) self._camTok++; }   // the person moves the map in these 0.1 s: no jump
      this.on("movestart", finger); el.setAttribute("aria-hidden", "true"); void el.offsetWidth; el.classList.add("on");
      function light() { el.classList.remove("on"); setTimeout(function () { DU.remove(el); }, 240); }
      function ready() {
        var gl = self._gl, ok = true; try { ok = !gl || gl.areTilesLoaded(); } catch (e) {}
        if (ok || performance.now() - t0 > 400) light(); else setTimeout(ready, 50);
      }
      setTimeout(function () { self.off("movestart", finger); if (tok !== self._camTok) { light(); return; } jump(); t0 = performance.now(); setTimeout(ready, 60); }, 110);
      return this;
    },
    // show a place: nothing moves when it stands in the free part of the map already (not under the top bar, the rail or the dock)
    showAt: function (ll, minZoom) {
      ll = L.latLng(ll); if (!ll) return this;
      var p = this.latLngToContainerPoint(ll), s = this.getSize(), u = this._pad(), z = this.getZoom(), g = 24;
      if (z >= minZoom && p.x >= u.left + g && p.x <= s.x - u.right - g && p.y >= u.top + g && p.y <= s.y - u.bottom - g) return this;
      return this.flyTo(ll, Math.max(z, minZoom));
    }
  });
})();
