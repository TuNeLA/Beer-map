/* PintsNow — AIRLINE (lane locate, 1 Jan 2027; research T9-maps 8). ONE look for a STRAIGHT line between two points on the map:
   thin dashes and the words "Fågelvägen 140 m". Why: "Hitta" and the finder drew a thick dashed line through houses and lakes, and
   it looked like a way to walk. A way to walk = round dots (js/crew.js). window.PN.airline(a, b, opts) → a layer with setLatLngs():
   a, b = [lat, lng]; opts.words = false: no words (a mini map that already shows the distance). No RPC, no button. */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {}, cls = null;
  var LOOK = { color: "#fff6e5", weight: 2, opacity: 0.9, dashArray: "5 6", lineCap: "butt", interactive: false };
  function en() { return W.I18N && W.I18N.lang === "en"; }
  function far(m) { return m < 995 ? Math.max(10, Math.round(m / 10) * 10) + " m" : (m < 10000 ? (m / 1000).toFixed(1) : String(Math.round(m / 1000))).replace(".", en() ? "." : ",") + " km"; }
  function words(m) { return (en() ? "Straight line " : "Fågelvägen ") + far(m); }
  // the part of the line that is on the screen (Liang–Barsky): the words stand in the middle of it. null = nothing of it is in view
  function middle(p, q, x0, y0, x1, y1) {
    var t0 = 0, t1 = 1, dx = q.x - p.x, dy = q.y - p.y, e = [[-dx, p.x - x0], [dx, x1 - p.x], [-dy, p.y - y0], [dy, y1 - p.y]];
    for (var i = 0; i < 4; i++) {
      var d = e[i][0], r = e[i][1]; if (d === 0) { if (r < 0) return null; continue; }
      var t = r / d; if (d < 0) { if (t > t1) return null; if (t > t0) t0 = t; } else { if (t < t0) return null; if (t < t1) t1 = t; }
    }
    var k = (t0 + t1) / 2; return { x: p.x + dx * k, y: p.y + dy * k, len: Math.sqrt(dx * dx + dy * dy) * (t1 - t0) };
  }
  function make() {
    var L = W.L, G = L.LayerGroup.prototype;
    return L.LayerGroup.extend({
      initialize: function (a, b, o) { G.initialize.call(this); this._ab = [a, b]; this._o = o || {}; this._ln = L.polyline([a, b], LOOK); this.addLayer(this._ln); },
      setLatLngs: function (ab) { this._ab = ab; this._ln.setLatLngs(ab); this._say(); return this; },
      onAdd: function (m) { G.onAdd.call(this, m); m.on("moveend", this._say, this); this._say(); },
      onRemove: function (m) { m.off("moveend", this._say, this); G.onRemove.call(this, m); },
      _say: function () {
        var m = this._map; if (!m || this._o.words === false) return;
        var a = L.latLng(this._ab[0]), b = L.latLng(this._ab[1]), s = m.getSize(), q = middle(m.latLngToContainerPoint(a), m.latLngToContainerPoint(b), 40, 150, s.x - 60, Math.max(220, s.y - 345));   // free of the top, the rail, and a message over the dock
        if (this._tx) { this.removeLayer(this._tx); this._tx = null; }
        if (!q || q.len < 24) return;
        this._tx = L.marker(m.containerPointToLatLng([q.x, q.y]), { interactive: false, keyboard: false, icon: L.divIcon({ className: "pn-air", html: "<b>" + words(W.U.haversine(a.lat, a.lng, b.lat, b.lng)) + "</b>", iconSize: [0, 0], iconAnchor: [0, 0] }) });
        this.addLayer(this._tx);
      }
    });
  }
  PN.airline = function (a, b, o) { cls = cls || make(); return new cls(a, b, o); };
  PN.airline.words = words; PN.airline._middle = middle; PN.airline.LOOK = LOOK;
})();
