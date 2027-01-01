/* PintsNow — SINCE WHEN (lane people, 1 Jan 2027; research R1-snapmap 6.3). PN.since (no window global).
   One answer to "since when?" for the map, the lists and the cards. Before: two places said "sedan 19:10" and "här sedan 19:10" and meant
   the first drink of the night, also when the friend had gone to another bar at 21:35. Now the text says what we really know:
     place  the time at THIS place: the friend's check-in here, or this phone saw the friend come here (js/bordet.js, from poll to poll)
     night  only the first drink of the night (created_at): "ute sen 19:10". Never "här", never "20 min"
     rough  an area pin (over 100 m): "ungefär här"
     last   one drink, no check-in, nothing seen since, more than 3 h ago: that drink is the last sign for sure: "sist 19:10" (pale on the
            map). With more drinks a later sign exists that the poll does not tell: then it stays "night"
   No valid time = no text: a wrong time is worse than none. No timer: the texts change with the poll and with the map (steps of 10 min,
   half hours from 1 h). x = a pin (live_beers row) or a person in a row { b: pin, ci: check-in, name }. */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {};
  var MIN = 60e3, NEAR_M = 80, LAST_MS = 3 * 3600e3, MAX_MS = 24 * 3600e3, seen = {};
  function T(sv, en) { return W.I18N && W.I18N.lang === "en" ? en : sv; }
  function key(n) { return String(n || "").trim().toLowerCase(); }
  function ms(x) { var t = x && x.created_at ? Date.parse(x.created_at) : NaN; return isFinite(t) && t > 0 ? t : 0; }
  function ok(t, now) { return t > 0 && t <= now + 2 * MIN && now - t < MAX_MS; }   // a clock that is a little wrong is fine, a day is not
  function dist(a, b) { try { return PN.U.haversine(+a.lat, +a.lng, +b.lat, +b.lng); } catch (e) { return Infinity; } }
  // the newest check-in of this friend that stands where the pin stands
  function checkin(b) {
    var best = null; ((PN.s && PN.s.checkins) || []).forEach(function (c) {
      if (c && c.is_friend && key(c.name) === key(b.friend_name) && isFinite(+c.lat) && dist(c, b) <= NEAR_M && ms(c) > ms(best)) best = c; });
    return best;
  }
  function of(x, now) {
    if (!x) return { at: 0, kind: "" }; now = now || Date.now();
    var b = x.b !== undefined ? x.b : x, ci = x.ci !== undefined ? x.ci : b && b.friend_name ? checkin(b) : null, s = seen[key(x.name || b && b.friend_name)];
    var at = ms(ci), t0 = ms(b);
    if (s && s.at > at && b && (s.id === String(b.id))) at = s.at;   // this phone saw the friend come here after that
    if (ok(at, now)) return { at: at, kind: "place" };
    if (b && b.precise === false) return { at: ok(t0, now) ? t0 : 0, kind: "rough" };
    if (!ok(t0, now)) return { at: 0, kind: "" };
    var one = (b.beer_count | 0) === 1 && !(b.other_count | 0) && !(b.shot_count | 0) && !b._nc;
    return { at: t0, kind: one && now - t0 > LAST_MS ? "last" : "night" };
  }
  function hm(t) { return PN.U.timeHM(new Date(t).toISOString()); }
  // how long: step = true on the map (10 min), exact in a card
  function dur(d, step) {
    var m = Math.max(0, Math.floor(d / MIN)); if (m < 10) return T("nyss", "just now");
    if (m < 60) return (step ? Math.floor(m / 10) * 10 : m) + " min";
    var h = Math.floor(m / 30) / 2; return Math.floor(h) + (h % 1 ? "½" : "") + " h";
  }
  function out(t, short) { return T(short ? "ute sen " : "ute sedan ", "out since ") + hm(t); }   // the map has little room: "sen"; a card and a list write "sedan"
  function last(t) { return T("sist ", "last ") + hm(t); }
  // the map: under the name, from zoom 16
  function map(x, now) {
    now = now || Date.now(); var s = of(x, now);
    return s.kind === "place" ? dur(now - s.at, true) : s.kind === "night" ? out(s.at, true) : s.kind === "last" ? last(s.at) : s.kind === "rough" ? T("ungefär här", "roughly here") : "";
  }
  // a card or a list row that already says the place: "här sedan 21:35" only when we know it
  function line(x, now) {
    var s = of(x, now);
    return s.kind === "place" ? T("här sedan ", "here since ") + hm(s.at) : s.kind === "night" ? out(s.at) : s.kind === "last" ? last(s.at) : s.kind === "rough" ? T("ungefär här", "roughly here") + (s.at ? " · " + out(s.at) : "") : "";
  }
  // a list row with the place: "La Parma · sedan 21:35"
  function list(x, place, now) {
    var s = of(x, now); if (!place || s.kind === "rough") return line(x, now);
    return place + (s.kind === "place" ? " · " + T("sedan ", "since ") + hm(s.at) : s.at ? " · " + line(x, now) : "");
  }
  // js/bordet.js saw the friend's pin come to a place between two polls (now = the time of the poll)
  function saw(name, id, now) { seen[key(name)] = { id: String(id), at: now || Date.now() }; }
  PN.since = { of: of, map: map, line: line, list: list, dur: dur, saw: saw, NEAR_M: NEAR_M, _reset: function () { seen = {}; } };
})();
