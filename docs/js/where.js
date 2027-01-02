/* PintsNow — PN.where (lane safe, 2 January 2027): a place in words, for a person who must find somebody or tell 112 where they are:
   "La Parma, Engelbrektsgatan, Ludvika". Before, the cards of an SOS had a bar when one was within 70 m, and else only two long numbers.
   - bar: our own bars and restaurants (js/bars.js around), the nearest one within 70 m.
   - street: the nearest road WITH A NAME within 60 m, out of the map tiles that this phone has loaded already (the same source as
     js/barlight.js). Nothing is asked from a server: the place of a friend is told to nobody. No tile of that place yet = no street, never a guess.
   - town: js/towns.js.
   PN.where = { of(lat, lng) → { bar, street, town, head, rest, text, near }, street(lat, lng), nearest(lines, lat, lng), soon(lat, lng, cb) }
   head = the first thing that a person looks for, rest = the others, text = all of it, near = all of it in a sentence ("vid La Parma, Ludvika"). */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {}, BAR_M = 70, STREET_M = 60, TRIES = 8, GAP_MS = 1500;
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function safe(f, d) { try { var v = f(); return v === undefined ? d : v; } catch (e) { return d; } }

  // Pure (tests/unit/safe-sos.test.mjs). lines = [{ n: name, c: [[lng, lat], …] }]. The nearest one with a name, at most STREET_M away, or "".
  function nearest(lines, lat, lng) {
    var kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 110540, best = STREET_M, name = "";
    lines.forEach(function (l) {
      if (!l.n || !l.c) return;
      for (var i = 0; i < l.c.length - 1; i++) {
        var ax = (l.c[i][0] - lng) * kx, ay = (l.c[i][1] - lat) * ky, dx = (l.c[i + 1][0] - l.c[i][0]) * kx, dy = (l.c[i + 1][1] - l.c[i][1]) * ky;
        var t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))), d = Math.sqrt((ax + dx * t) * (ax + dx * t) + (ay + dy * t) * (ay + dy * t));
        if (d < best) { best = d; name = l.n; }
      }
    });
    return name;
  }
  // The roads with a name near this point, out of the loaded tiles. [] = the map engine is away, or that part of the map is not loaded.
  function roads(lat, lng) {
    var m = safe(function () { return W.BASEMAP.gl(); }, null), dy = 0.0012, dx = dy / Math.max(0.2, Math.cos(lat * Math.PI / 180)), out = []; if (!m) return out;
    var fr = safe(function () { return m.style.getFragmentStyle("basemap"); }, null), all = safe(function () { return (fr || m.style)._layers; }, {}), id = Object.keys(all || {}).filter(function (k) { return all[k] && all[k].sourceLayer === "road" && all[k].source; })[0];
    if (!id) return out;
    (safe(function () { return (fr || m).querySourceFeatures(all[id].source, { sourceLayer: "road", filter: ["has", "name"] }); }, []) || []).forEach(function (f) {
      var g = safe(function () { return f.geometry; }, null), n = f.properties && f.properties.name; if (!g || !n) return;
      (g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : []).forEach(function (c) {
        var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; c.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
        if (x0 < lng + dx && x1 > lng - dx && y0 < lat + dy && y1 > lat - dy) out.push({ n: String(n).slice(0, 40), c: c });
      });
    });
    return out;
  }
  function street(lat, lng) { return nearest((PN.where._roads || roads)(lat, lng), lat, lng); }
  function bar(lat, lng) {
    var r = safe(function () { return W.BARS.around(lat, lng, BAR_M); }, null), l = r ? (r.bars || []).concat(r.places || []).sort(function (a, b) { return a.d - b.d; })[0] : null;
    return l && l.bar && l.bar.name ? String(l.bar.name) : "";
  }
  function of(lat, lng) {
    var b = bar(lat, lng), s = street(lat, lng), t = safe(function () { return PN.towns.areaNow(lat, lng); }, ""), all = [b, s, typeof t === "string" ? t : ""].filter(Boolean);
    return { bar: b, street: s, town: all[all.length - 1] === t ? t : "", head: b ? L("Vid ", "At ") + b : all[0] || "", rest: all.slice(1).join(", "), text: all.join(", "),
      near: !all.length ? "" : b || s ? L("vid ", "at ") + all.join(", ") : L("i ", "in ") + all[0] };
  }
  // The list of towns is loaded on demand, and the map has perhaps just flown there: its tiles come in the next seconds. cb each time that the
  // words have become better, until the street and the town are known. → stop()
  function soon(lat, lng, cb) {
    var n = 0, tm = 0, was = of(lat, lng).text;
    safe(function () { PN.towns.ready(); });
    (function look() { var t = of(lat, lng); if (t.text !== was) { was = t.text; cb(); } if (!(t.street && t.town) && ++n < TRIES) tm = setTimeout(look, GAP_MS); })();
    return function () { n = TRIES; clearTimeout(tm); };
  }
  PN.where = { of: of, street: street, nearest: nearest, soon: soon, _roads: null };
})();
