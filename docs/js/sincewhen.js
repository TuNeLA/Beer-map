/* PintsNow — SINCE WHEN (lane people, 1 Jan 2027; research R1-snapmap 6.3). PN.since (no window global).
   One answer to "since when?" for the map, the lists and the cards. Before: two places said "sedan 19:10" and "här sedan 19:10" and meant
   the first drink of the night, also when the friend had gone to another bar at 21:35. Now the text says what we really know:
     place  the time at THIS place: the friend's check-in here, or this phone saw the friend come here (js/bordet.js, from poll to poll)
     night  only the first drink of the night (created_at): "ute sen 19:10". Never "här", never "20 min"
     rough  an area pin (over 100 m): "ungefär här"
     last   one drink, no check-in, nothing seen since, more than 3 h ago: that drink is the last sign for sure: "sist sedd 19:10" (pale on the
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
    var one = !b.is_mine && (b.beer_count | 0) === 1 && !(b.other_count | 0) && !(b.shot_count | 0) && !b._nc;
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
  function last(t) { return T("sist sedd ", "last seen ") + hm(t); }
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

  /* ---------- T14 (1 Jan 2027): which day? The day changes at 05:00 (clock in Stockholm), the rule of the server (olnu_night_of): at 01:05 it is
     still the same evening. Every list and card asks here. Before, each file had its own border: 00:00 (dm, inbox, evlink, the chat: at 01:05 a
     message from 23:50 was "i går"), 48 h = "i går", 14 h and 12 h = "ikväll" (the next morning too), 24 h = "i dag". ---------- */
  function days() { return T(["sön", "mån", "tis", "ons", "tors", "fre", "lör"], ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]); }
  function months() { return T(["jan", "feb", "mars", "apr", "maj", "juni", "juli", "aug", "sep", "okt", "nov", "dec"], ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]); }
  var fmt = null, DAY = 864e5;
  function num(x) { return typeof x === "number" ? x : Date.parse(x || ""); }
  // the clock on the wall: { n: number of the calendar day, h: hour }. Read from the clock, not "minus 5 hours": right also in the two nights when the clock changes
  function wall(t) {
    var p = {}, d = new Date(t);
    try {
      if (!fmt) fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Stockholm", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
      fmt.formatToParts(d).forEach(function (x) { p[x.type] = +x.value; });
    } catch (e) { p = { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour: d.getHours() }; }
    return { n: Date.UTC(p.year, p.month - 1, p.day) / DAY, h: p.hour % 24 };
  }
  function eve(x) { var w = wall(num(x)); return w.n - (w.h < 5 ? 1 : 0); }   // the number of the evening it belongs to (two times of one night = the same number)
  function nights(x, now) { return eve(x) - eve(now || Date.now()); }   // 0 = this day or night, -1 = yesterday, 1 = tomorrow
  function wday(n) { return days()[new Date(n * DAY).getUTCDay()]; }
  function date(n, now) { var d = new Date(n * DAY); return d.getUTCDate() + " " + months()[d.getUTCMonth()] + (Math.abs(n - eve(now || Date.now())) > 300 ? " " + d.getUTCFullYear() : ""); }   // the year only when it is not clear
  // the day before a clock time: "ikväll 20:00", "i natt 01:10", "igår 21:40", "i morgon 19:00", "tors 22:10", "lör 9/1 19:00". A clock time after midnight
  // gets the weekday of the calendar, and after midnight "i morgon" is the weekday too (at 01:05 nobody knows which day "i morgon" is)
  function when(x, now) {
    var t = num(x); if (!isFinite(t)) return ""; now = now || Date.now();
    var w = wall(t), q = wall(now), k = nights(t, now), late = w.h < 5, d = new Date(w.n * DAY), s = "";
    if (k === 0) s = late ? T("i natt", "tonight") : w.h < 16 ? T("idag", "today") : T("ikväll", "tonight");
    else if (k === -1 && (!late || (q.h >= 5 && q.h < 16))) s = late ? T("i natt", "last night") : T("igår", "yesterday");
    else if (k === 1 && !late) s = q.h < 5 ? wday(w.n) : T("i morgon", "tomorrow");
    else s = wday(w.n) + (k < 0 && k > -7 ? "" : " " + d.getUTCDate() + "/" + (d.getUTCMonth() + 1));
    return s + " " + hm(t);
  }
  // how old, short, for a list row: "nyss", "12 min", "23:50", "igår", "tors", "4 dec". Less than 6 h = the clock time, never "igår"
  function ago(x, now) {
    var t = num(x); if (!isFinite(t)) return ""; now = now || Date.now();
    var m = Math.floor((now - t) / MIN), k = nights(t, now), n = eve(t);
    return m < 1 ? T("nyss", "just now") : m < 60 ? m + " min" : k >= 0 || m < 360 ? hm(t) : k === -1 ? T("igår", "yesterday") : k > -7 ? wday(n) : date(n, now);
  }
  PN.since = { of: of, map: map, line: line, list: list, dur: dur, saw: saw, NEAR_M: NEAR_M, _reset: function () { seen = {}; },
    eve: eve, nights: nights, when: when, ago: ago, wday: wday, date: date };
})();
