/* PintsNow — BORDET ("the table", lane people, 1 Jan 2027; research R1-snapmap 6.1 "Vännerna först", 6.4). PN.bordet (no window global).
   People are the main thing on a map of people. This module decides WHO sits in the row of faces at a place and in which order:
   js/glmap.js (GL picture of a bar / a town lantern), js/app-pins.js (the hidden DOM twin that a face tap is sent to) and the DOM rows
   of friends who stand close together all ask here, so face number 2 on the screen is friend number 2 in the list.
   The look and the sizes: js/mapart.js (faceGeo, friendRow, rowHTML). The time ("20 min"): js/sincewhen.js.
   Rules: a rough place is never in a bar's row (js/bars.js assign: only an exact pin or a check-in) · strangers never have a face ·
   I sit in the row too when I am there with a friend (owner 31 Dec: "I see myself twice" = one marker for me), last and behind them ·
   the faces touch the sign of their bar, nothing covers a number or a name (lane crowd, 2 Jan 2027). */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {};
  var NAME_Z = 14.5, HI_Z = 16, LIST_Z = 16.5, COUNT_Z = 17, NEAR_PX = 44, ME_M = 80;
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
  /* How many people do I know with this name (my friends and my groups: the lists of js/avatar.js, c.n)? 1 = the name says who it is. Two friends called Erik: a pin
     and a check-in with that name can be two people, so none of them may go away or move the other one. Without the lists: 1 */
  function namesakes(name) {
    var cs = [], most = 1, sig = null; try { cs = W.AVATAR._caches() || []; } catch (e) {}
    cs.forEach(function (c) { var n = (c && c.n && c.n[name]) | 0, x = n && c.byName ? c.byName[name] : null, s = x && x.a ? JSON.stringify(x.a) : ""; if (!n) return; most = Math.max(most, n, sig !== null && s !== sig ? 2 : 1); sig = s; });
    return most;
  }
  // c = app-pins.js composite { bar, beers, cis } → my friends there, each once: [{ key, name, b (pin), ci (check-in), n, g, row }]
  function friends(c) {
    if (!c) return []; if (c._bdFr) return c._bdFr;
    var by = {}, out = [], num = {};
    (c.beers || []).forEach(function (b) {
      if (!b || !b.friend_name || b.is_mine) return; var k = key(b.friend_name); if (by[k]) k += "#" + b.id; if (by[k]) return;   // one pin = one person and night: two friends with one name are two faces
      out.push(by[k] = { key: k, name: b.friend_name, b: b, ci: null, n: drinks(b), g: !!(b.shared_groups && b.shared_groups.length), row: { friend_name: b.friend_name } }); k = key(b.friend_name); num[k] = (num[k] | 0) + 1;
    });
    (c.cis || []).forEach(function (q) {
      if (!q || !q.is_friend || q.is_mine || !q.name) return; var k = key(q.name), m = num[k] | 0;
      if (m && m < namesakes(q.name)) k += "#c" + ms(q);   // I have one more friend with this name: a face of its own
      if (!by[k]) num[key(q.name)] = m + 1;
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
  /* the caption under the name of the bar: who is there, [[names, time]]. 1 or 2 people from zoom 14.5; from zoom 16 also since when (js/sincewhen.js: "ute sen
     19:10" is long and gets a line of its own), two friends each with a time from zoom 17; three and more from zoom 16.5: the first names, then "+2". From zoom 16
     my own face has its "Du" tag, so the caption names only my friends */
  function lines(row, z, now) {
    var fr = row.filter(function (f) { return !f.me; }), near = z >= HI_Z, me = row.length > fr.length;
    if (z < NAME_Z || !fr.length || (row.length > 2 && z < LIST_Z)) return [];
    if (row.length > 2) return [[nameList(fr), ""]];
    if (!near) return [[fr.map(function (f) { return short(f.name, 10); }).concat(me ? [en() ? "you" : "du"] : []).join(" & "), ""]];
    var t = fr.map(function (f) { var k = PN.since ? PN.since.of(f, now).kind : ""; return k ? { k: k, s: PN.since.map(f, now) } : null; });
    if (fr.length < 2) return !t[0] || !t[0].s ? [[short(fr[0].name, 12), ""]] : t[0].k === "place" ? [[short(fr[0].name, 10), t[0].s]] : [[short(fr[0].name, 12), ""], ["", t[0].s]];
    if (z >= COUNT_Z && t.some(function (x) { return x && (x.k === "place" || x.k === "last"); })) return fr.map(function (f, i) { return [short(f.name, 10), t[i] && (t[i].k === "place" || t[i].k === "last") ? t[i].s : ""]; });
    return [[fr.map(function (f) { return short(f.name, 10); }).join(" & "), ""]];
  }
  function nameList(fr) {   // "Ida, Lisa & Oskar" · "Ida, Lisa +3": what fits on one line
    var a = fr.map(function (f) { return short(f.name, 10); }), k = a.length, text = function () { var r = a.length - k; return r ? a.slice(0, k).join(", ") + " +" + r : k > 1 ? a.slice(0, k - 1).join(", ") + " & " + a[k - 1] : a[0]; };
    while (k > 1 && text().length > 26) k--;
    return text();
  }
  // the people that are drawn, in their order: my friends first, I am the last one (so I lie behind them), never without me when I am here
  function drawn(row, near, few) {   // few = there is no room for more: the first friend (and me), then "+N"
    var me = row.filter(function (f) { return f.me; })[0], fr = row.filter(function (f) { return !f.me; }), k = W.PNPINS.faceGeo(row.length, near, few ? (me ? 3 : 2) : 0).faces;
    return fr.slice(0, me ? k - 1 : k).concat(me ? [me] : []);
  }
  function pale(f, now) { return !f.me && !!PN.since && PN.since.of(f, now).kind === "last"; }   // no sign for 3 h, and we are sure
  // the bar's name under a friends' row: one short line. "La Parma Pub & Restaurang" → "La Parma", "Lobbybaren (Grand Hotel Elektra)" →
  // "Lobbybaren". Only a pair of type words at the end goes ("Grekiska Grill & Bar" stays: what is left must be 2 words or more, or 6 letters)
  var PAIR_RX = /[\s,]+(?:pub|bar|restaurang|restaurant|krog|k[öo]k|matsal|kafé|café|cafe|grill|pizzeria|nattklubb|ölhall|vinbar|steakhouse)\s*(?:&|och|and|\+)\s*(?:pub|bar|restaurang|restaurant|krog|k[öo]k|matsal|kafé|café|cafe|grill|pizzeria|nattklubb|ölhall|vinbar|steakhouse)\s*$/i;
  function shortName(name) {
    var n = String(name || "").replace(/\s*\([^)]*\)\s*$/, "").trim() || String(name || ""), a = n.replace(PAIR_RX, "").trim();
    return a && a !== n && (/\s/.test(a) || a.length >= 6) && !/^(grekiska|italienska|turkiska|kinesiska|svenska|lilla|stora|gamla|nya)$/i.test(a) ? a : n;
  }
  // row = rowOf(c) or a town lantern's people; faceOf(row) = glmap.js (the loaded character, or the initial); side = where the faces stand (place below)
  function extra(row, z, faceOf, side, few) {
    if (!row || !row.length || !W.PNPINS || !W.PNPINS.faceGeo) return null;
    var near = z >= HI_Z, now = Date.now(), cnt = z >= COUNT_Z && row.length < 3;
    var faces = drawn(row, near, few).map(function (f) { var x = faceOf(f.row) || {}; return { img: x.img, k: x.k, me: !!f.me, tag: f.me && near ? f.name : "", fi: f.fi, n: cnt ? f.n : 0, pale: pale(f, now) }; });
    return keyed({ faces: faces, more: row.length - faces.length, lines: lines(row, z, now), counts: cnt, near: near, side: side || "b" });
  }
  // fk = the part of the picture's key that comes from the friends: two bars with the same look share one picture (js/glmap.js keyOf)
  function keyed(e) {
    var nm = e.name;
    e.fk = e.faces.map(function (f) { return f.k + (f.me ? "m" + (f.tag ? "t" : "") : f.fi) + (f.pale ? "p" : "") + (e.counts ? "n" + f.n : ""); }).join(".") + "+" + e.more + e.side + (e.sh || "") + (e.cl ? "cl" : "") + (e.near ? "N" : "") + e.lines.map(function (l) { return "~" + l.join("·"); }).join("") +
      (nm ? "@" + nm.pos + (nm.dx || 0) + nm.t + "|" + (nm.at || "") + "|" + (nm.tone || "") : "");
    return e;
  }

  /* ---------- the free side ----------
     Owner 2 Jan (I-191, I-193): nothing may cover a number or a name. Two readers: Lisa and Oskar stood at the roundabout, and "when I zoom out the faces jump, I must
     look for the bar again". So the faces always touch their sign and have ONE place: under it, with the names under them. Only when something would be covered there,
     the cheapest of these: the name a little to one side, the row hangs by its first or its last face, the name beside the faces, the faces beside the sign, over it.
     PLACES = [the side of the faces, where the row hangs (mapart.js slots sh), the place of the name, its shift (image px), what it costs with nothing in the way].
     o = { id, p (the sign, screen px), k (image px → screen px), draw(extra) → parts (mapart.js: cheap, it only lists the shapes), ex(side, few) → extra, num (it has a number), name, at, tone,
     things: what is there already, [{ 0-3: box in screen px, w: how bad it is to lie on it, id: its bar }], others: the same for the other rows } → { ex, boxes (screen px), cost }.
     The line with the names of my friends and their counts are small print: they go away before they cover anything. */
  var PLACES = [["b", 0, "b", 0, 0], ["b", 0, "b", 15, 0.5], ["b", 0, "b", -15, 0.5], ["b", 0.5, "b", 0, 0.8], ["b", -0.5, "b", 0, 0.8], ["b", 0, "r", 0, 1], ["b", 0, "l", 0, 1], ["b", 1, "b", 0, 1.2], ["b", -1, "b", 0, 1.2],
    ["b", 0.5, "r", 0, 1.6], ["b", -0.5, "l", 0, 1.6], ["b", 1, "r", 0, 2], ["b", -1, "l", 0, 2], ["r", 0, "b", 0, 3], ["l", 0, "b", 0, 3], ["r", 0, "r", 0, 3.3], ["l", 0, "l", 0, 3.3], ["u", 0, "b", 0, 4.5], ["u", 0, "r", 0, 5], ["u", 0, "l", 0, 5]], sides = {};
  // No free place at all (many bars with friends on a few metres): then fewer faces and "+N", then no name (the sign stays; a tap says it), then both
  var VARY = [[0, 0, 0], [1, 0, 2.5], [0, 1, 3.5], [1, 1, 5]];
  function place(o) {
    var was = sides[o.id] | 0, best = null, nm = o.name ? shortName(o.name) : "", mem = o.mem || {}, j, i;   // mem = what each candidate looks like and what it covers: worked out once for all rounds
    var shape = function (i, few, bare, cl) {
      var q = PLACES[i], k = i + "." + few + bare + cl, x = mem[k]; if (x) return x;
      var e = Object.assign({}, mem["e" + few] || (mem["e" + few] = o.ex("b", few)), { side: q[0], sh: q[1], name: nm && !bare ? { t: nm, at: o.at, tone: o.tone, pos: q[2], dx: q[3] } : null }), H = [1e9, 1e9, -1e9, -1e9]; if (cl) e.cl = 1;
      var ps = o.draw(e).map(function (y) { var b = y.bb, d = y.sel === ".pill" ? 2 : 0,   // (the tap box of the number is 2 px bigger than the number)
        r = { small: y.small | 0, nm: y.sel === ".cm-lbl", r: Math.abs(b[2] - b[0] - b[3] + b[1]) < 0.5, 0: o.p.x + (b[0] + d) * o.k, 1: o.p.y + (b[1] + d) * o.k, 2: o.p.x + (b[2] - d) * o.k, 3: o.p.y + (b[3] - d) * o.k };
        H = [Math.min(H[0], r[0]), Math.min(H[1], r[1]), Math.max(H[2], r[2]), Math.max(H[3], r[3])]; return r; });
      return (mem[k] = { ex: e, ps: ps, hull: H });
    };
    // what a candidate covers; lim = more than that is worse than the best one already: then it stops counting
    var load = function (h, lim) { if (!h.st || h.st.lim < lim) h.st = under(h, o.things, o.id, lim); var a = h.st, d = o.others && a.lim > lim ? under(h, o.others, o.id, lim - weight(a)) : null; return d ? a.map(function (v, n) { return v + d[n]; }) : a; };
    var look = function (i, few, bare, plus) {
      var q = PLACES[i], name = nm && !bare, cost = q[4] + plus - (i && i === was ? 0.35 : 0); if (!name && (q[2] !== "b" || q[3])) return;   // the place it has costs less: no jumping on a small zoom
      if (best && cost >= best.cost) return;
      var lim = (best ? best.cost : 1e6) - cost, h = shape(i, few, bare, 0), c = load(h, lim), h2, c2;
      if (c[0] > 0.3 && o.num && (q[0] === "b" || q[0] === "u")) {   // is it the number that stands in the way? Then it goes to the other corner of the sign
        h2 = shape(i, few, bare, 1); c2 = load(h2, lim); if (c2[0] + 0.3 < c[0]) { h = h2; c = c2; cost += 0.3; }
      }
      cost += weight(c) + (c[2] > 1.2 ? 1.2 : c[2]) + (c[3] > 1 ? 0.2 : c[3]);
      if (best && cost >= best.cost) return;
      var e = Object.assign({}, h.ex); if (c[2] > 1.2) e.lines = []; if (c[3] > 1) e.counts = false;
      best = { cost: cost, i: i, ex: e, boxes: h.ps.filter(function (b) { return !(b.small === 1 && c[2] > 1.2) && !(b.small === 2 && c[3] > 1); }) };
    };
    for (j = 0; j < (o.first ? 1 : VARY.length) && !(best && best.cost < 6); j++) for (i = 0; i < PLACES.length && !(best && best.cost < 0.3); i++) look(i, VARY[j][0], VARY[j][1], VARY[j][2]);
    if (o.first) return best;
    if (best.i) sides[o.id] = best.i; else delete sides[o.id];
    keyed(best.ex); return best;
  }
  // how deep do two parts lie on each other, px (below 0 = there is room between them)? r = it is round (a sign, a face, a lantern): only its box would touch, it does not
  function deep(a, b) {
    var w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]), box = Math.min(w, h); if (box <= 0 || (!a.r && !b.r)) return box;
    var o = a.r ? a : b, q = a.r ? b : a, x = (o[0] + o[2]) / 2, y = (o[1] + o[3]) / 2, R = (o[2] - o[0]) / 2, dx, dy;
    if (q.r) { dx = (q[0] + q[2]) / 2 - x; dy = (q[1] + q[3]) / 2 - y; return Math.min(box, R + (q[2] - q[0]) / 2 - Math.sqrt(dx * dx + dy * dy)); }
    dx = Math.max(q[0] - x, 0, x - q[2]); dy = Math.max(q[1] - y, 0, y - q[3]); return Math.min(box, R - Math.sqrt(dx * dx + dy * dy));
  }
  // what lies under a picture (h = { ps: its parts, hull: the box round all of them }) → [hard things under the faces, the number and the name · soft things there · what lies under the
  // line with the names (small 1) · under the counts (small 2)]. Each thing counts once: its whole weight when its middle (or a quarter of it) is hidden, a small part when it is only touched
  function weight(c) { return c[0] + Math.min(3.5, c[1]); }
  function under(h, things, id, lim) {
    var c = [0, 0, 0, 0], B = h.hull, ps = h.ps, most = [0, 0, 0];
    for (var n = 0; n < things.length; n++) {
      var t = things[n], x0 = t[0], y0 = t[1], x1 = t[2], y1 = t[3]; if (x0 > B[2] + 2 || x1 < B[0] - 2 || y0 > B[3] + 2 || y1 < B[1] - 2 || t.id === id) continue;
      most[0] = most[1] = most[2] = 0;
      for (var j = 0; j < ps.length; j++) {
        var b = ps[j], k = b.small; if (b[0] - 2 > x1 || b[2] + 2 < x0 || b[1] - 2 > y1 || b[3] + 2 < y0 || most[k] === 1) continue;
        var d = deep(b, t); if (d <= (b.nm ? -2 : -1)) continue;
        if (d <= 1.5) { if (most[k] < 0.02) most[k] = 0.02; continue; }   // side by side: fine, a little more room is better (each box has an empty edge)
        var mx = (x0 + x1) / 2, my = (y0 + y1) / 2, w = Math.min(b[2], x1) - Math.max(b[0], x0), g = Math.min(b[3], y1) - Math.max(b[1], y0), e = t.rest ? 3 : 0;
        if (t.hard || (mx > b[0] - e && mx < b[2] + e && my > b[1] - e && my < b[3] + e) || (!t.rest && w * g > 0.25 * (x1 - x0) * (y1 - y0))) most[k] = 1; else if (most[k] < 0.25) most[k] = 0.25;   // (a restaurant whose point is free is still a small dot)
      }
      c[t.soft ? 1 : 0] += t.w * most[0]; c[2] += (t.rest ? 0.4 : t.w) * most[1]; c[3] += (t.rest ? 0.2 : t.w) * most[2]; if (weight(c) > lim) { c.lim = lim; return c; }
    }
    c.lim = 1e9; return c;
  }
  /* All of them together (js/glmap.js sync). items = [{ id, p, k, draw, ex, name, at, tone }], the most important first; each gets .pl. Everybody starts at the normal place;
     then each one makes room for the others, the most important bar first. Two rounds: the second one knows where the others stand now; some more only while a number is still covered. */
  function placeAll(items, things, wide) {   // wide = the width of the screen: a name beside the faces that the edge cuts is no good place (only for a sign that is on the screen)
    items.forEach(function (it) {
      it.pl = place(Object.assign({ first: 1 }, it, { things: [] })); it.mem = {};
      it.near = things.filter(function (t) { return t[2] > it.p.x - 295 && t[0] < it.p.x + 295 && t[3] > it.p.y - 65 && t[1] < it.p.y + 130; }).sort(function (a, b) { return b.w - a.w; });   // as far as a row with its names can reach, the worst first
      if (wide && it.p.x > 20 && it.p.x < wide - 20) [[-1e4, 0], [wide, 1e4]].forEach(function (e) { it.near.push({ id: "edge", w: 2, hard: true, soft: false, r: false, 0: e[0], 1: -1e4, 2: e[1], 3: 1e4 }); });
    });
    var run = function () { items.forEach(function (it, i) { it.pl = place(Object.assign({}, it, { things: it.near, others: others(items, i) })); }); };
    var left = function (min) { return items.length > 1 && items.some(function (it) { return it.pl.cost > min; }); };
    run(); if (left(0)) run(); for (var i = 0; i < (items.length > 5 ? 1 : 3) && left(8); i++) run();
  }
  function others(items, i) {
    var out = [];
    items.forEach(function (it, j) { if (j !== i) it.pl.boxes.forEach(function (b) { out.push({ id: it.id, w: b.small ? 2 : 9, hard: true, soft: false, r: b.r, 0: b[0], 1: b[1], 2: b[2], 3: b[3] }); }); });
    return out;
  }
  /* Town view ("it's hard to see where people are", owner 15 Nov): bars with people whose signs would lie on each other (closer than 36 px) are ONE lantern with the summed number (42 px when
     friends of mine are in both: a row of faces needs room). A bar that stands alone keeps its own sign, the open bar is never in a lantern. A rule of the zoom only: a pan never regroups.
     c.all = below this zoom every such bar (14.9; on a tilted map 15.7: the same streets are flatter). From there to TIGHT_Z only bars that both have friends of mine: on 36 px
     there is no room for two rows of faces, and the one lies on the number of the other. → [{ id, mem (its bars), n, lv, lat, lng, fr (the row), known, me }] */
  var CROWD_PX = 36, TIGHT_Z = 17.2;
  function crowds(list, z, c) {
    var out = [], tight = z >= c.all, apart = function (a, b) { return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)); }; if (z >= Math.max(c.all, TIGHT_Z)) return out;
    var cand = list.filter(function (x) { return !x.sel && x.n > 0 && (!tight || x.row.length); });
    cand.forEach(function (x) { x.pt = c.at(x.c.bar); });
    cand.sort(function (p, q) { return q.n - p.n || (String(p.c.bar.id) < String(q.c.bar.id) ? -1 : 1); });
    cand.forEach(function (x) {
      if (x.cg) return;
      var mem = cand.filter(function (y) { return !y.cg && apart(x.pt, y.pt) < (x.row.length && y.row.length ? CROWD_PX + 6 : CROWD_PX); }); if (mem.length < 2) return;
      var g = { id: "cr:" + x.c.bar.id, mem: mem, n: 0, lat: 0, lng: 0, fr: [], known: [], me: false }, seen = {};
      mem.forEach(function (y) {
        y.cg = g; g.n += y.n; g.lat += +y.c.bar.lat * y.n; g.lng += +y.c.bar.lng * y.n; if (y.me) g.me = true;
        y.row.forEach(function (f) { if (seen[f.key]) return; seen[f.key] = 1; if (f.me) g.fr.unshift(f); else { g.known.push(f); g.fr.push(Object.assign({}, f, { fi: g.known.length - 1 })); } });
      });
      g.lat /= g.n; g.lng /= g.n; g.lv = c.step(g.n); out.push(g);
    });
    return out;
  }
  /* js/glmap.js sync(): every bar and every town lantern where my friends are, each with its place (.pl: extra and boxes). c = what glmap knows: { list (its bars), groups (its lanterns), z, k (zoom scale),
     mode, hi, at(bar) → screen px, far(p) = off the screen, wide = its width, me = my own face in the street (screen px), best (order), ext, faceOf, tone, badges } → [{ id, g (lantern) | x (bar), p, pl }] */
  function layAll(c) {
    var P = W.PNPINS, out = c.groups.filter(function (g) { return g.fr.length; }).map(function (g) { return { id: g.id, g: g, p: c.at(g), k: c.k, draw: function (e) { var q = P.crowdOps(g.n, g.lv, e); return [{ sel: ".bar-ico", bb: [-q.r, -q.r, q.r, q.r] }].concat(q.parts); }, ex: function (sd, few) { return extra(g.fr, 0, c.faceOf, sd, few); } }; })
      .concat(c.list.filter(function (x) { return x.full && !x.cg && x.row.length; }).sort(c.best).map(function (x) { return { id: String(x.c.bar.id), x: x, p: c.at(x.c.bar), k: c.k, draw: function (e) { return P.barOps(x.s, c.mode, c.hi, e).parts; }, ex: function (sd, few) { return c.ext(x, sd, few); }, num: !!(x.s.p && !x.s.p.q), name: x.s.name, at: c.badges(x), tone: c.tone(x) }; }));
    if (!out.length) return out;
    var near = out.filter(function (o) { return !c.far(o.p); });
    var all = things(c.list, near, c.z, c.k, function (l) { return c.at({ lat: l[0], lng: l[1] }); }).concat(c.groups.filter(function (g) { return !g.fr.length; }).map(function (g) { var q = c.at(g), r = 22 * c.k; return { id: g.id, w: 9, hard: true, soft: false, r: true, 0: q.x - r, 1: q.y - r, 2: q.x + r, 3: q.y + r }; }));
    // my own face in the street: names and faces make room for it (on a sign it stands beside the sign: js/glmap.js meCover)
    var m = c.me, r = 19 * c.k, on = function (p) { return Math.abs(p.x - m.x) < 32 * c.k && Math.abs(p.y - m.y) < 32 * c.k; };
    if (m && !near.some(function (o) { return on(o.p); }) && !c.list.some(function (x) { return !x.cg && (x.pin || c.z >= 15) && on(c.at(x.c.bar)); })) all.push({ id: "me", w: 6, hard: true, soft: false, r: false, 0: m.x - r, 1: m.y - r, 2: m.x + r, 3: m.y + r + 10 * c.k });
    placeAll(near, all, c.wide);
    placeAll(out.filter(function (o) { return c.far(o.p); }), []);
    return out;
  }
  /* What is there already, near the bars of items (screen px). list = glmap's bars, pt = [lat, lng] → screen px, k = the zoom scale. The sign of a bar with people 6 · its number 9
     (I-191) · its name 1.5 (the map takes it away when something touches it) · a quiet bar and a restaurant 3.5 (soft; a restaurant with no room for its icon, but still a dot: a quarter) · what lies over the map (the LIVE line, an open card,
     the buttons: js/glhit.js uiBoxes) 5. */
  function things(list, items, z, k, pt) {
    var P = W.PNPINS, out = [], close = function (p) { return items.some(function (q) { return Math.abs(q.p.x - p.x) < 295 && Math.abs(q.p.y - p.y) < 130; }); };   // (as far as a row with its name beside it can reach)
    var put = function (id, w, x0, y0, x1, y1, o) { out.push({ id: String(id), w: w, hard: !!o.hard, soft: !!o.soft, rest: !!o.rest, r: !!o.r, 0: x0, 1: y0, 2: x1, 3: y1 }); };
    if (!items.length) return out;
    var signs = list.filter(function (x) { return !x.cg && (x.pin || x.row.length ? z >= 12.5 : z >= 15); }).map(function (x) { var p = pt([+x.c.bar.lat, +x.c.bar.lng]); return { x: x, p: p, r: 16 * k * (x.sel && !x.row.length ? 1.25 : 1) }; }).filter(function (q) { return close(q.p); });
    var onSign = function (b, me) { return signs.some(function (q) { return q !== me && q.p.x - q.r < b[2] && q.p.x + q.r > b[0] && q.p.y - q.r < b[3] && q.p.y + q.r > b[1]; }); };
    signs.forEach(function (q) {
      var x = q.x, p = q.p, s = x.s, id = x.c.bar.id; if (x.row.length) return;
      put(id, x.pin ? 6 : 3.5, p.x - q.r, p.y - q.r, p.x + q.r, p.y + q.r, { soft: !x.pin, r: 1 });
      if (!x.full) return;
      if (s.p && !s.p.q) {   // its number: at the right, or at the left when an other sign stands at the right (numberSide below)
        var n = [0, 1].map(function (l) { var g = P.numGeo(s.p, l ? -12.48 : 12.48, !!l); return [p.x + (g.x - 1) * k, p.y - 23.5 * k, p.x + (g.x + g.w + 1) * k, p.y - 1.5 * k]; }), b = onSign(n[0], q) && !onSign(n[1], q) ? n[1] : n[0];
        put(id, 9, b[0], b[1], b[2], b[3], { hard: 1 });
      }
      if (s.name) { var L = nameBox(s.name); put(id, 1.5, p.x + L[0] * k, p.y + 19 * k, p.x + L[2] * k, p.y + (19 + L[3]) * k, { hard: 1 }); }
    });
    try {
      if (z >= 14 && W.PLACES && W.PLACES._on && W.PLACES._on() && W.BARS.placesInBounds) W.BARS.placesInBounds(PN.map.getBounds(), 900).forEach(function (b) { var p = pt([+b.lat, +b.lng]); if (close(p)) put(b.id, 3.5, p.x - 16.5, p.y - 16.5, p.x + 16.5, p.y + 16.5, { soft: 1, rest: 1 }); });   // (the room that js/places.js wants for its icon: 11 + 4 px)
      if (PN.glhit && PN.glhit.uiBoxes) PN.glhit.uiBoxes(PN.map.getContainer()).forEach(function (b) { put("ui", 5, b[0], b[1], b[2], b[3], { hard: 1 }); });
    } catch (e) {}
    return out;
  }
  var boxOf = {}, boxN = 0;
  function nameBox(n) { if (!boxOf[n]) { if (++boxN > 600) { boxOf = {}; boxN = 1; } boxOf[n] = W.PNPINS.labelOps(n).bbox; } return boxOf[n]; }   // (measured once)
  function side(id) { return PLACES[sides[id] | 0][0]; }   // js/alive.js: where do the faces of this bar stand?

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
    var row = kidsRow(cluster.getAllChildMarkers()), ls = lines(row, NAME_Z, 0), near = !!PN.map && PN.map.getZoom() >= HI_Z;
    return W.L.divIcon({ html: W.PNPINS.rowHTML(drawn(row, near).map(function (f) { return { me: !!f.me, k: f.key, ap: !!f.b && !f.b.precise, old: pale(f), av: avHTML(f.b) }; }), ls.length ? ls[0][0] : "", row.length),
      className: "olnu-cl cl-f pp-f", iconSize: [0, 0], iconAnchor: [0, 0] });
  }
  function rowTap(e) {   // a face = that friend (data-k), "+N" = the list; my own face = my own pin's card
    var c = e.layer, oe = e.originalEvent, row = c ? kidsRow(c.getAllChildMarkers()) : [], t = oe && oe.target && oe.target.closest ? oe.target.closest("[data-ri]") : null;
    if (!row.length) return;
    if (!t) {   // the 44 px area round the row: the face that is nearest
      var el = c.getElement && c.getElement(), bd = 1e9;
      if (el && oe) el.querySelectorAll("[data-ri]").forEach(function (x) { var r = x.getBoundingClientRect(), d = Math.abs((r.left + r.right) / 2 - oe.clientX); if (d < bd) { bd = d; t = x; } });
    }
    var key = t ? t.getAttribute("data-k") : null, fr = row.filter(function (f) { return !f.me; }), f = row.filter(function (x) { return x.key === key; })[0] || null;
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

  PN.bordet = { NAME_Z: NAME_Z, HI_Z: HI_Z, NEAR_PX: NEAR_PX, friends: friends, namesakes: namesakes, rowOf: rowOf, seat: seat, moved: moved, extra: extra, drawn: drawn, place: place, placeAll: placeAll, things: things, layAll: layAll, crowds: crowds, deep: deep, side: side, numberSide: numberSide, numLeft: function (id) { return !!numL[id]; }, short: short, shortName: shortName, lines: lines, groups: groups, avHTML: avHTML,
    _held: held, _reset: function () { order = {}; sides = {}; numL = {}; seatLL = null; } };
})();
