/* PintsNow — PN.we: what WE did, never what one person did (lane pages, 1 Jan 2027; research T15 3.5 A).
   The morning after, two screens told the whole group where each person was, minute by minute, and when each one went home: the night report
   (js/after2.js) and the night film (js/bold-replay.js, js/crew.js). In a small town this can hurt people. Now both read the night through this file.
   The rule: a place counts only when 3 or more were there at the same time. It says how many, where and a half hour. Never who.
     together(people, stops) → [{ id, name, n, t, lat, lng, ok, who }] oldest first. who = only for counting, no screen shows it
     hours(people, stops)    → how long 3 or more were at one place, in half hours
     night(d, people)        → { tog, hours } of an answer of after_report2. The server counts by the same rule (SQL 0630: d.places, d.hours) and sends
                               no rows of the others; an older server sends the stops of each person, and they are counted here
     film(d)                 → the answer of crew_replay with one traveller ("we") in place of the persons: no names, no homes, no single stops
   people = [{ k, out, last, home }] (times in ms), stops = [{ k, at, bar_id, name, lat, lng }]. A person is at a place from the first sign there
   until the next place, the way home or the last sign of the night. Pure: no DOM, no server. Test: tests/unit/pages-trust.test.mjs. */
(function () {
  "use strict";
  var PN = window.PN = window.PN || {}, MANY = 3, HALF = 30 * 60000, STAY = 20 * 60000;
  function ts(x) { var t = Date.parse(x || ""); return isFinite(t) ? t : null; }
  function stays(ps, stops) {
    var per = {}, bars = {};
    ps.forEach(function (p) { if (p.out) per[p.k] = { p: p, l: [] }; });
    (stops || []).forEach(function (s) {
      var id = String(s.bar_id || s.name || ""), t = ts(s.at), x = per[String(s.k)];
      if (!id || t == null || !x) return;
      x.l.push({ id: id, t: t });
      bars[id] = bars[id] || { id: id, name: String(s.name || ""), lat: +s.lat, lng: +s.lng, ok: s.lat != null && s.lng != null && isFinite(+s.lat) && isFinite(+s.lng), iv: [] };
    });
    Object.keys(per).forEach(function (k) {
      var x = per[k]; x.l.sort(function (a, b) { return a.t - b.t; });
      x.l.forEach(function (s, i) {
        var nx = x.l[i + 1], end = nx ? nx.t : Math.max(s.t + STAY, x.p.last || 0);
        if (x.p.home != null && x.p.home > s.t) end = Math.min(end, x.p.home);
        if (end > s.t) bars[s.id].iv.push({ k: k, a: s.t, b: end });
      });
    });
    return Object.keys(bars).map(function (id) { return bars[id]; });
  }
  function hereAt(b, t) { var who = {}; b.iv.forEach(function (q) { if (q.a <= t && q.b > t) who[q.k] = Math.max(who[q.k] || 0, q.b); }); return who; }
  // a rounded time: the first half hour while all of them were there, else the nearest one. Never the minute when somebody came
  function halfHour(a, b) { var up = Math.ceil(a / HALF) * HALF; return up <= b ? up : Math.round(a / HALF) * HALF; }
  function together(ps, stops) {
    return stays(ps, stops).map(function (b) {
      var top = null;
      b.iv.forEach(function (o) {
        var who = hereAt(b, o.a), ks = Object.keys(who), end = Math.min.apply(null, ks.map(function (k) { return who[k]; }));
        if (ks.length >= MANY && (!top || ks.length > top.n || (ks.length === top.n && o.a < top.a))) top = { n: ks.length, a: o.a, b: end, who: ks };
      });
      return top && { id: b.id, name: b.name, lat: b.lat, lng: b.lng, ok: b.ok, n: top.n, t: halfHour(top.a, top.b), who: top.who };
    }).filter(Boolean).sort(function (a, b) { return a.t - b.t; });
  }
  function hours(ps, stops) {
    var marks = [], bars = stays(ps, stops), sum = 0;
    bars.forEach(function (b) { b.iv.forEach(function (q) { marks.push(q.a, q.b); }); });
    marks.sort(function (a, b) { return a - b; });
    for (var i = 1; i < marks.length; i++) {
      var mid = (marks[i - 1] + marks[i]) / 2;
      if (marks[i] > marks[i - 1] && bars.some(function (b) { return Object.keys(hereAt(b, mid)).length >= MANY; })) sum += marks[i] - marks[i - 1];
    }
    return Math.round(sum / HALF) / 2;
  }
  function night(d, ps) {
    if (!Array.isArray(d.places)) return { tog: together(ps, d.stops), hours: hours(ps, d.stops), srv: false };
    return { srv: true, hours: +d.hours || 0, tog: d.places.map(function (x) { return { id: String(x.id), name: String(x.name || ""), lat: +x.lat, lng: +x.lng, ok: x.lat != null && x.lng != null, n: x.n | 0, t: ts(x.at), who: [] }; }) };
  }
  // crew_replay gives each member a trail, a name and a time at home. The film gets one traveller: the gang, from place to place
  function film(d) {
    d = d || {}; if (!d.available) return d;
    var last = {}, all = (d.points || []).filter(Boolean), pts = all.filter(function (x) { return x.kind !== "area" && x.bar_name; });
    all.forEach(function (x) { last[x.k] = Math.max(last[x.k] || 0, ts(x.at) || 0); });   // the last sign, also outside a bar: until then the person was at the last bar
    var ps = (d.members || []).map(function (m) { return { k: String(m.k), out: last[m.k] != null, last: last[m.k] || 0, home: ts(m.home_at || m.bye_at) }; });
    var tog = together(ps, pts.map(function (x) { return { k: x.k, at: x.at, bar_id: x.bar_name, name: x.bar_name, lat: x.lat, lng: x.lng }; })).filter(function (x) { return x.ok; });
    var top = tog.slice().sort(function (a, b) { return b.n - a.n; })[0], en = window.I18N && window.I18N.lang === "en";
    return { available: tog.length > 0, empty: !tog.length, we: 1, evening: d.evening, group_name: d.group_name, members: [{ k: "we", name: en ? "You" : "Ni", is_me: false }],
      points: tog.map(function (x) { return { k: "we", at: new Date(x.t).toISOString(), lat: x.lat, lng: x.lng, bar_name: x.name, kind: "ci", n: x.n }; }),
      summary: { members_out: d.summary && d.summary.members_out || ps.filter(function (p) { return p.out; }).length, bars: tog.length, top_bar: top ? top.name : "" } };
  }
  // a photo of the night pops up where the gang was, not where the person was who took it
  function shots(list) { return (list || []).map(function (p) { return { k: "we", at: p.at, kind: p.kind }; }); }
  PN.we = { MANY: MANY, together: together, hours: hours, night: night, film: film, shots: shots };
  if (PN.mod) PN.mod("we");
})();
