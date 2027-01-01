/* PintsNow — BORDET ("the table", lane people, 1 Jan 2027; research R1-snapmap 6.1 "Vännerna först", 6.4). PN.bordet (no window global).
   People are the main thing on a map of people. This module decides WHO sits in the row of faces at a place and in which order:
   js/glmap.js (GL picture of a bar / a town lantern), js/app-pins.js (the hidden DOM twin that a face tap is sent to) and the DOM rows
   of friends who stand close together all ask here, so face number 2 on the screen is friend number 2 in the list.
   The look and the sizes: js/mapart.js (faceGeo, friendRow, rowHTML). The time ("20 min"): js/sincewhen.js.
   Rules: a rough place is never in a bar's row (js/bars.js assign: only an exact pin or a check-in) · strangers never have a face ·
   I sit in the row too when I am there with a friend (owner 31 Dec: "I see myself twice" = one marker for me). */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {};
  var NAME_Z = 14.5, HI_Z = 16, NEAR_PX = 44, ME_M = 80;
  function en() { return !!(W.I18N && W.I18N.lang === "en"); }
  function key(n) { return String(n || "").trim().toLowerCase(); }
  function drinks(b) { try { return b && !b._nc ? PN.U.drinks(b) : 0; } catch (e) { return 0; } }
  function ms(x) { var t = x && x.created_at ? Date.parse(x.created_at) : NaN; return isFinite(t) ? t : 0; }
  // the time a friend has been at this place, as far as we know it (only for the order; the text is PN.since)
  function atOf(f) { return Math.max(ms(f.ci), f.ci ? 0 : ms(f.b)); }

  /* ---------- who sits here ---------- */
  var order = {};   // place id -> { sig, keys }: the order changes only when somebody comes or goes
  function sorted(id, list) {
    var sig = list.map(function (f) { return f.key; }).sort().join("|"), o = order[id];
    if (!o || o.sig !== sig) {
      var a = list.slice().sort(function (x, y) { return (y.g ? 1 : 0) - (x.g ? 1 : 0) || atOf(y) - atOf(x) || (x.key < y.key ? -1 : 1); });   // my group first, then the newest
      if (Object.keys(order).length > 400) order = {};
      o = order[id] = { sig: sig, keys: a.map(function (f) { return f.key; }) };
    }
    return list.sort(function (x, y) { return o.keys.indexOf(x.key) - o.keys.indexOf(y.key); });
  }
  // c = app-pins.js composite { bar, beers, cis } → my friends there, each once: [{ key, name, b (pin), ci (check-in), n, g, row }]
  function friends(c) {
    if (!c) return []; if (c._bdFr) return c._bdFr;
    var by = {}, out = [];
    (c.beers || []).forEach(function (b) {
      if (!b || !b.friend_name || b.is_mine) return; var k = key(b.friend_name); if (by[k]) k += "#" + b.id; if (by[k]) return;   // one pin = one person and night: two friends with one name are two faces
      out.push(by[k] = { key: k, name: b.friend_name, b: b, ci: null, n: drinks(b), g: !!(b.shared_groups && b.shared_groups.length), row: { friend_name: b.friend_name } });
    });
    (c.cis || []).forEach(function (q) {
      if (!q || !q.is_friend || q.is_mine || !q.name) return; var k = key(q.name);
      if (!by[k]) out.push(by[k] = { key: k, name: q.name, b: null, ci: q, n: 0, g: false, row: { friend_name: q.name } });
      else if (!by[k].ci || ms(q) > ms(by[k].ci)) by[k].ci = q;
    });
    return (c._bdFr = sorted(c.bar && c.bar.id != null ? String(c.bar.id) : "-", out));
  }
  // lane locate (js/locate.js PN.meAway): checked in here, but the phone is sure that I have left. Without that module the check-in stands
  function left(p) { try { return !!(PN.meAway && p && PN.meAway([+p.lat, +p.lng])); } catch (e) { return false; } }
  /* Do I sit here too? My check-in decides (owner 15 Nov, I-115: checked in = "Du" at that bar), until it ends. My drink pin counts
     while I have not moved on. (Or my live position stands on the sign: seat() below.) Then my own marker is not drawn a second time:
     I am the first face, blue ring and "Du". Only with a friend there: alone I stand beside the sign as before. Only my own phone draws
     me: this tells nobody where I am. */
  function meHere(c) {
    var mine = function (x) { return x && x.is_mine; }, b = (c.beers || []).filter(mine)[0], ci = (c.cis || []).filter(mine)[0], l = PN.s && PN.s.lastLoc;
    if (ci && left(c.bar)) ci = null;
    if (!b && !ci) return null;
    if (!ci && l && l.acc != null && l.acc <= 100 && isFinite(l.lat) && isFinite(l.lng) && PN.U.haversine(+l.lat, +l.lng, +c.bar.lat, +c.bar.lng) > ME_M) return null;   // I have moved on: my live marker shows me (a rough fix says nothing about that)
    return me(b, ci);
  }
  function me(b, ci) { return { key: "me", me: true, name: en() ? "You" : "Du", b: b || null, ci: ci || null, n: drinks(b), row: { is_mine: true } }; }
  // the row that is drawn: me first, then my friends (without the ones who are on their way in: the landing below)
  function rowOf(c) {
    var fr = friends(c), id = c.bar && c.bar.id != null ? String(c.bar.id) : "", m;
    fr.forEach(function (f, i) { f.fi = i; });
    fr = fr.filter(function (f) { return !held[id + "|" + f.key]; });
    m = fr.length ? meHere(c) : null;
    return m ? [m].concat(fr) : fr;
  }
  /* My live position (pt, screen px) stands on a sign: two signs on one spot. When that sign is the nearest one and my friends are there,
     I sit down in their row (it lets go a little later than it takes: no flicker when the GPS moves). items = glmap's bars or its
     lanterns, k = the field with the row, at(x) = the sign on the screen. → true when I sit somewhere */
  var nearId = "", seatLL = null, ciAt = false;
  // js/glmap.js me(): has my position moved so far (5 m) that the rows must be looked at again? No redraw for each small GPS step
  function moved(ll) {
    if (ll && seatLL ? PN.U.haversine(ll[0], ll[1], seatLL[0], seatLL[1]) < 5 : !ll && !seatLL) return false;
    seatLL = ll ? [ll[0], ll[1]] : null; return true;
  }
  function seat(items, k, pt, at) {
    if (items.some(function (x) { return x[k][0] && x[k][0].me; })) return true;
    var at0 = items.filter(function (x) { return x.me && !left(x.c ? x.c.bar : x); })[0]; if (k === "row") ciAt = !!at0;   // I am checked in here: a live position on an other sign does not move me
    if (at0) { if (!at0[k].length) return false; at0[k] = [me()].concat(at0[k]); return true; }
    if (k !== "row" && ciAt) return false;   // (the bar of my check-in stands alone, no lantern over it)
    if (!pt || !items.some(function (x) { return x[k].length; })) return false;
    var best = null, bd = 1e9;
    items.forEach(function (x) { var q = at(x), d = Math.sqrt((q.x - pt.x) * (q.x - pt.x) + (q.y - pt.y) * (q.y - pt.y)); if (d < bd) { bd = d; best = x; } });
    var id = best ? String(best.id || best.c.bar.id) : "";
    if (!best || !best[k].length || bd > (nearId === id ? NEAR_PX : NEAR_PX * 0.75)) return false;
    nearId = id; best[k] = [me()].concat(best[k]); return true;
  }

  /* ---------- how it is drawn: the "extra" of mapart.js barOps / crowdOps ---------- */
  function short(n, max) { n = String(n || "").trim(); return n.length > max ? n.slice(0, max - 1).replace(/\s+$/, "") + "…" : n; }
  // the name tag: [[name, time]]. From zoom 14.5 the names of 1 or 2 people; from zoom 16 also since when (js/sincewhen.js). "ute sen 19:10" is
  // long: one friend gets it on a line of its own, with two friends only a time at this place stands behind the name
  function lines(row, z, now) {
    if (z < NAME_Z || !row.length || row.length > 2) return [];
    var two = row.length > 1, t = z < HI_Z ? [] : row.map(function (f) { var k = f.me || !PN.since ? "" : PN.since.of(f, now).kind; return k && (!two || k === "place" || k === "last") ? { k: k, s: PN.since.map(f, now) } : null; });
    if (!two) return t[0] && t[0].s ? t[0].k === "place" ? [[short(row[0].name, 10), t[0].s]] : [[short(row[0].name, 12), ""], ["", t[0].s]] : [[short(row[0].name, 12), ""]];
    if (t.some(Boolean)) return row.map(function (f, i) { return [short(f.name, 10), t[i] ? t[i].s : ""]; });
    return [[row.map(function (f) { return short(f.name, 8); }).join(" & "), ""]];
  }
  function pale(f, now) { return !f.me && !!PN.since && PN.since.of(f, now).kind === "last"; }   // no sign for 3 h, and we are sure
  // the bar's name under a friends' row: one short line. "La Parma Pub & Restaurang" → "La Parma", "Lobbybaren (Grand Hotel Elektra)" →
  // "Lobbybaren". Only a pair of type words at the end goes ("Grekiska Grill & Bar" stays: what is left must be 2 words or more, or 6 letters)
  var PAIR_RX = /[\s,]+(?:pub|bar|restaurang|restaurant|krog|k[öo]k|matsal|kafé|café|cafe|grill|pizzeria|nattklubb|ölhall|vinbar|steakhouse)\s*(?:&|och|and|\+)\s*(?:pub|bar|restaurang|restaurant|krog|k[öo]k|matsal|kafé|café|cafe|grill|pizzeria|nattklubb|ölhall|vinbar|steakhouse)\s*$/i;
  function shortName(name) {
    var n = String(name || "").replace(/\s*\([^)]*\)\s*$/, "").trim() || String(name || ""), a = n.replace(PAIR_RX, "").trim();
    return a && a !== n && (/\s/.test(a) || a.length >= 6) && !/^(grekiska|italienska|turkiska|kinesiska|svenska|lilla|stora|gamla|nya)$/i.test(a) ? a : n;
  }
  // row = rowOf(c) or a town lantern's people; faceOf(row) = glmap.js (the loaded character, or the initial)
  function extra(row, z, faceOf, up) {
    if (!row || !row.length || !W.PNPINS || !W.PNPINS.faceGeo) return null;
    var hi = z >= HI_Z, g = W.PNPINS.faceGeo(row.length, hi), now = Date.now(), ls = lines(row, z, now);
    var faces = row.slice(0, g.faces).map(function (f) { var x = faceOf(f.row) || {}; return { img: x.img, k: x.k, me: !!f.me, tag: f.me ? f.name : "", fi: f.fi, n: hi ? f.n : 0, pale: pale(f, now) }; });
    return { faces: faces, more: g.rest, lines: ls, counts: hi, up: !!up,
      fk: faces.map(function (f) { return f.k + (f.me ? "m" : f.fi) + (f.pale ? "p" : "") + (hi && g.faces < 3 ? "n" + f.n : ""); }).join(".") + "+" + g.rest + (up ? "^" : "") + ls.map(function (l) { return "~" + l.join("·"); }).join("") };
  }

  /* ---------- the free side ----------
     The row stands below the sign with the bar's name under it. When another sign, another row or a lantern stands there: above the
     sign, or the name beside it. The name is a part of the picture (never hidden by the map, never covered). o = { id, p (the sign,
     screen px), k (image px → screen px), s, mode, hi, z, ex({ up }) → extras, name, at, tone, placed, discs (boxes; w = weight) }
     → { ex, boxes (screen px) }. Cheap: barOps only lists the shapes, nothing is drawn here. */
  var PLACES = [[0, "b"], [1, "b"], [0, "r"], [1, "r"], [0, "l"], [1, "l"]], sides = {};
  function place(o) {
    var P = W.PNPINS, was = sides[o.id] | 0, best = null, nm = o.name ? { t: shortName(o.name), at: o.at, tone: o.tone } : null;
    for (var i = 0; i < PLACES.length; i++) {
      if (PLACES[i][1] !== "b" && !nm) continue;
      var e = o.ex({ up: !!PLACES[i][0], name: nm ? { t: nm.t, at: nm.at, tone: nm.tone, pos: PLACES[i][1] } : null }), c = 0, m = i === was ? -3 : 3;   // the place it has needs less room: no jumping on a small zoom
      var bx = P.barOps(o.s, o.mode, o.hi, e).parts.map(function (q) { var b = q.bb.map(function (v) { return v * o.k; }), r = [o.p.x + b[0], o.p.y + b[1], o.p.x + b[2], o.p.y + b[3]]; r.nm = q.sel === ".cm-lbl"; return r; });
      bx.forEach(function (b) {
        var g = m + (b.nm ? 5 * o.k : 0), over = function (q) { return String(q.id) !== o.id && b[0] - g < q[2] && b[2] + g > q[0] && b[1] - g < q[3] && b[3] + g > q[1]; };
        c += o.placed.filter(over).length * 10 + o.discs.filter(over).reduce(function (a, q) { return a + (b.nm ? Math.max(4, q.w) : q.w); }, 0);
      });
      e.fk = (e.fk || "") + (nm ? "@" + PLACES[i][1] + nm.t + "|" + (nm.at || "") + "|" + (nm.tone || "") : "");
      if (!best || c < best.c) best = { c: c, i: i, ex: e, boxes: bx };
      if (!c) break;
    }
    if (best.i) sides[o.id] = best.i; else delete sides[o.id];
    return best;
  }

  /* lane polish (1 Jan 2027): a bar next to a bar with my friends lost its number: the box round its whole picture touched the row of faces, and
     js/glmap.js sync() made it a plain dot. Now the real parts are asked (the disc, the number, the crown): the number stays where it has room, or it
     goes to the other side of the disc. Only when the disc itself is in the way, or both sides are taken, it is a dot as before (null).
     o = { id, s, mode, hi, p (screen px), k (scale), q (px that two pictures may overlap), ex() = the extra of this bar, free(box) } → { ex, boxes }.
     The side it has needs less room than the other one: no jumping on a small zoom (js/glmap.js asks also when the whole picture has room, as long as
     the number stands at the left: numLeft). */
  var numL = {};
  function numberSide(o) {
    var P = W.PNPINS, was = numL[o.id] ? 1 : 0, r = null; if (!P || !P.barOps || !o.s.p || o.s.p.q) return null;
    [0, 1].forEach(function (i) {   // 0 = at the right (the normal place), 1 = at the left
      if (r) return; var e = o.ex(); if (i) { e.cl = 1; e.fk = (e.fk || "") + "cl"; }
      var ps = P.barOps(o.s, o.mode, o.hi, e).parts, box = function (x, q) { var b = x.bb; return [o.p.x + b[0] * o.k + q, o.p.y + b[1] * o.k + q, o.p.x + b[2] * o.k - q, o.p.y + b[3] * o.k - q]; };
      if (ps.every(function (x) { return o.free(box(x, o.q - (i !== was && x.sel !== ".bar-ico" ? (was ? 10 : 5) : 0))); })) r = { ex: e, boxes: ps.map(function (x) { return box(x, o.q); }), left: i };
    });
    if (r && r.left) numL[o.id] = 1; else delete numL[o.id];
    return r;
  }

  var held = {};   // "bar|friend" on the way in (the landing draws the face, not the GL picture yet)

  /* ---------- friends (and me) who are not at a bar: a group of their own, 44 px, drawn as the same row of faces ---------- */
  function esc(x) { return String(x == null ? "" : x).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function avHTML(b) {   // the saved character, else the initial on the person's colour (js/pnav.js: one look for a person)
    var h = W.AVPINS && W.AVPINS.img ? W.AVPINS.img(b) : ""; if (h || b.is_mine) return h;
    return PN.pnav && PN.pnav.html ? PN.pnav.html({ name: b.friend_name, out: true }, 40, { noLoad: true }) : "";
  }
  function kidsRow(kids) {   // me first, then as at a bar
    var c = { beers: kids.map(function (k) { return k.options.olnuB; }).filter(Boolean) }, mine = c.beers.filter(function (b) { return b.is_mine; })[0];
    var fr = friends(c); return mine ? [me(mine)].concat(fr) : fr;
  }
  function rowIcon(cluster) {
    var row = kidsRow(cluster.getAllChildMarkers()), ls = lines(row, NAME_Z, 0);
    return W.L.divIcon({ html: W.PNPINS.rowHTML(row.map(function (f) { return { me: !!f.me, k: f.key, ap: !!f.b && !f.b.precise, old: pale(f), av: avHTML(f.b) }; }), ls.length ? ls[0][0] : ""),
      className: "olnu-cl cl-f pp-f", iconSize: [0, 0], iconAnchor: [0, 0] });
  }
  function rowTap(e) {   // face number i = friend number i; "+N" = the list; my own face = my own pin's card
    var c = e.layer, oe = e.originalEvent, row = c ? kidsRow(c.getAllChildMarkers()) : [], t = oe && oe.target && oe.target.closest ? oe.target.closest("[data-ri]") : null, i = t ? +t.getAttribute("data-ri") : null;
    if (!row.length) return;
    if (i == null) {   // the 44 px area round the row: the face that is nearest
      var el = c.getElement && c.getElement(), bd = 1e9; i = 0;
      if (el && oe) el.querySelectorAll("[data-ri]").forEach(function (x) { var r = x.getBoundingClientRect(), d = Math.abs((r.left + r.right) / 2 - oe.clientX); if (d < bd) { bd = d; i = +x.getAttribute("data-ri"); } });
    }
    var fr = row.filter(function (f) { return !f.me; }), f = i < 0 ? null : row[i];
    if (f && f.me) { W.L.popup({ offset: W.L.point(0, -12) }).setLatLng([f.b.lat, f.b.lng]).setContent(PN.beerPopup(f.b)).openOn(PN.map); return; }
    if (PN.mapFaces) PN.mapFaces(fr, f ? fr.indexOf(f) : fr.length, null);
  }
  /* One helper for the callers that ask "is this pin in a cluster?" (app-pins.js, app-poll.js, app-crowd.js, tests): the same calls as
     a marker cluster group, for both groups. A pin that becomes a friend's pin moves to the other group at the next refresh. */
  function groups(strangers) {
    var friendsG = W.L.markerClusterGroup({ showCoverageOnHover: false, spiderfyOnMaxZoom: false, zoomToBoundsOnClick: false, maxClusterRadius: NEAR_PX, iconCreateFunction: rowIcon });
    friendsG.on("clusterclick", rowTap);
    var home = function (m) { return m.options.friend || m.options.mine ? friendsG : strangers; }, both = [strangers, friendsG];
    var of = function (m) { return m ? both.filter(function (g) { return g.hasLayer(m); })[0] || null : null; };
    var split = function (ms, fn) { both.forEach(function (g) { var a = ms.filter(function (m) { return fn(m) === g; }); if (a.length) fn === home ? g.addLayers(a) : g.removeLayers(a); }); };
    return { friends: friendsG, strangers: strangers, hasLayer: function (m) { return !!of(m); },
      getVisibleParent: function (m) { var g = of(m); return g ? g.getVisibleParent(m) : null; },
      addLayers: function (ms) { split(ms, home); return this; }, removeLayers: function (ms) { split(ms, of); return this; },
      refreshClusters: function () {
        both.forEach(function (g) { var away = g.getLayers().filter(function (m) { return home(m) !== g; }); if (away.length) { g.removeLayers(away); split(away, home); } });
        both.forEach(function (g) { g.refreshClusters(); }); return this;
      },
      clearLayers: function () { both.forEach(function (g) { g.clearLayers(); }); return this; },
      getLayers: function () { return strangers.getLayers().concat(friendsG.getLayers()); } };
  }

  PN.bordet = { NAME_Z: NAME_Z, HI_Z: HI_Z, NEAR_PX: NEAR_PX, friends: friends, rowOf: rowOf, seat: seat, moved: moved, extra: extra, place: place, up: function (id) { return !!(PLACES[sides[id] | 0] || PLACES[0])[0]; }, numberSide: numberSide, numLeft: function (id) { return !!numL[id]; }, short: short, shortName: shortName, lines: lines, groups: groups, avHTML: avHTML,
    _held: held, _reset: function () { order = {}; sides = {}; numL = {}; seatLL = null; } };
})();
