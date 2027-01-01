/* PintsNow — MAPFEEL (lane motion, 1 Jan 2027; T6-motion 2.14): how the map moves. Parts of the map class of js/mbx.js, kept apart
   because that file is at its size limit. No RPC, no button, no text.
   THE CAMERA. The way on the screen gives the time of a flight (flyMs): the next street 0.35 s, 3 km about 1 s, never over 1.4 s. A
   duration from the caller is not used any more: 40 places had about 1 s for 100 m and for 200 km.
   Too far to fly (about 20 km, or a dive from the whole country to one street), or a person who asked the phone for less motion: no
   flight, a DIP: the map goes dark, is there, comes back. Never "essential: true" in a camera call: that word switches the phone's own
   setting off, and a full-screen zoom is the strongest trigger for a dizzy person. */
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
