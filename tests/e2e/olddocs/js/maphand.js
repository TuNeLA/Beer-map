/* PintsNow — MAPHAND (lane locate, 1 Jan 2027; research T9-maps, number 18): while a FINGER moves the map, the round map buttons, Grupper
   and the place switch step back to 40 %, so you see what you move. ÖL! never fades, nor the top, the LIVE line, safety chips and the map
   credits. html.map-hand = a finger moves the map now (a flight that the app makes is not a finger: nothing blinks while the map follows me);
   html.map-back = they come back. Every button still takes a tap. CSS: locate.css. */
(function () {
  "use strict";
  var W = window, D = document, root = D.documentElement, PN = W.PN = W.PN || {}, on = false, t = 0, t2 = 0, HOLD = 350;
  function hand(e) {
    if (!e || !e.originalEvent) return;
    clearTimeout(t); t = setTimeout(rest, 4000); if (on) return;   // (4 s without a move: a finger that only rests there, or a lost moveend)
    on = true; clearTimeout(t2); root.classList.remove("map-back"); root.classList.add("map-hand");
  }
  function rest() {   // (two short drags in a row are one: they wait 350 ms)
    if (!on) return; clearTimeout(t);
    t = setTimeout(function () { on = false; root.classList.add("map-back"); root.classList.remove("map-hand"); t2 = setTimeout(function () { root.classList.remove("map-back"); }, 400); }, HOLD);
  }
  function start() {
    var m = PN.map || W.__map; if (!m || !m.on) { setTimeout(start, 300); return; }
    m.on("dragstart", hand); m.on("zoomstart", hand); m.on("drag", hand); m.on("zoom", hand); m.on("moveend", rest);
    D.addEventListener("visibilitychange", function () { if (D.hidden) rest(); });
  }
  W.MAPHAND = { init: start, on: function () { return on; } };
  if (PN.mod) PN.mod("MAPHAND");
})();
