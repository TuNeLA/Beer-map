/* PintsNow — LANDING (lane people, 1 Jan 2027; research R1-snapmap 6.4 + T6-motion S3). PN.landing (no window global). Styles: landing.css.
   Something happens on the map when something happens in the town. Before: a friend who came out just stood there, one who moved jumped.
   comes to a bar   the GL picture keeps the old row (PN.bordet._held); one DOM face falls on its new place (light, fall, squash, nod);
                    after the squash (LAND) the picture is drawn with the new row, the others make room, and the DOM face goes (earlier = two
                    edges of one face). Tag over the sign: "Lisa på Pitchers"
   third at a table the lamp takes one breath, then the light on the table stands still (js/mapart.js lamp). Tag: "Tre vänner på Pitchers"
   comes out (free) the same fall on the pin itself + the name for 4 s
   moves (free)     glides, only an exact pin and 6-300 px on the screen; else it fades
   goes             smaller and gone in 200 ms. No text
   When: the friend was not there in the last poll, and this phone saw the change (two polls close together) or the time at the place is
   15 min at most. Never in the first 10 s, over a sheet or a pop-up, while the map moves, with Följ mig hem or a pickup on the map.
   One landing for each bar and poll, 3 on the map, 450 ms apart; the others are simply there. A rough place never lands and never glides
   (a fall says "exactly here"). Back within 10 min at the same place = no arrival. Reduced motion and store build: no fall, no light; the tag stays (it says
   who, not what). The tag asks PN.popq: no = a landing with no text. */
(function () {
  "use strict";
  var W = window, D = document, PN = W.PN = W.PN || {};
  var AGE = 15 * 60e3, BOOT_AGE = 3 * 60e3, SAW_MS = 3 * 60e3, BACK_MS = 10 * 60e3, QUIET = 10e3, GAP = 450, MAX = 3, LAND = 630, TAG = 620, TAG_MS = 4000, DONE = 1150;
  var beers0 = null, cis0 = null, last = null, gone = {}, queue = [], live = [], did = {}, stats = { landed: 0, tags: 0, lamps: 0, glides: 0, left: 0, skip: "" };
  function T(sv, en) { return W.I18N && W.I18N.lang === "en" ? en : sv; }
  function esc(x) { return String(x == null ? "" : x).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function key(n) { return String(n || "").trim().toLowerCase(); }
  function mq(q) { try { return W.matchMedia(q).matches; } catch (e) { return false; } }
  function store() { try { return !!(W.ALIVE2 && W.ALIVE2.store ? W.ALIVE2.store() : W.OLNU_STORE); } catch (e) { return false; } }
  function off() { try { return W.localStorage.getItem("pn_alive_off") === "1"; } catch (e) { return false; } }   // the "Levande karta" switch
  function still() { return mq("(prefers-reduced-motion: reduce)") || store() || off(); }
  function shown(sel) { return [].some.call(D.querySelectorAll(sel), function (e) { return !e.hidden && e.getClientRects().length > 0; }); }
  // is the map free for a small scene? ("" = yes)
  function busy() {
    if (D.hidden || D.visibilityState === "hidden") return "hidden";
    if (W.performance && performance.now() < QUIET) return "start";
    if (D.documentElement.classList.contains("map-moving")) return "moving";
    var s = D.getElementById("sheet"); if (s && !s.hidden) return "sheet";
    if (shown(".leaflet-popup, .mapboxgl-popup, [role=dialog]:not(#sheet), #intro")) return "card";
    if (shown(".hx-walk, .pk-pin, .rd-pin, .hf-home")) return "safety";   // somebody walks home, needs a pickup, or I do
    return "";
  }

  /* ---------- what changed since the last poll ---------- */
  function now() { return Date.now(); }
  function read(sp) {   // friend → where: { key, name, b, ci, pl: bar id or "", bar }. sp = BARS.assign of this data, when render() has it already
    var out = {}; sp = sp || W.BARS.assign(PN.s.beers || []);
    var put = function (b, pl, bar) { var k = b && b.friend_name && !b.is_mine ? key(b.friend_name) : ""; if (k && out[k]) out[k].two = 1; else if (k) out[k] = { key: k, name: b.friend_name, b: b, ci: null, pl: pl, bar: bar }; };   // two = two friends with this name: we cannot say who moved, so no news about them
    Object.keys(sp.perBar).forEach(function (id) { var a = sp.perBar[id]; a.beers.forEach(function (b) { put(b, String(id), a.bar); }); });
    sp.rest.forEach(function (b) { put(b, "", null); });
    (PN.s.checkins || []).forEach(function (c) {
      if (!c || !c.is_friend || c.is_mine || !c.name) return;
      var k = key(c.name), bar = W.BARS.byId(c.bar_id), id = bar ? String(bar.id) : "", o = out[k];
      if (!o && bar) out[k] = { key: k, name: c.name, b: null, ci: c, pl: id, bar: bar };
      else if (o && o.pl && o.pl === id && !(o.ci && Date.parse(o.ci.created_at) > Date.parse(c.created_at))) o.ci = c;
    });
    return out;
  }
  function fresh(f, saw) {   // is this really now?
    if (saw) return true;
    var s = PN.since.of({ b: f.b, ci: f.ci, name: f.name }, now()), t0 = f.b ? Date.parse(f.b.created_at) : NaN;
    return (s.kind === "place" && now() - s.at <= AGE) || (isFinite(t0) && now() - t0 <= BOOT_AGE);
  }
  // app-pins.js render(), before anything is drawn. New data only (a zoom or a new character is not news)
  function data(split) {
    if (!PN.s || (PN.s.beers === beers0 && PN.s.checkins === cis0) || !W.BARS || !W.BARS.assign || !PN.bordet || !PN.since) return;
    beers0 = PN.s.beers; cis0 = PN.s.checkins; hook();
    try { diff(read(split)); } catch (e) { try { console.warn("olnu landing", e); } catch (x) {} drop(); }
  }
  function diff(cur) {
    var t = now(), prev = last, came = [], bars = {}, why;
    queue.forEach(release); queue = [];   // a render that stopped half way: nobody stays away from his row
    last = { at: t, map: cur }; if (!prev) return;   // the first data: nobody "comes"
    var saw = t - prev.at <= SAW_MS;
    // the same pin on the same spot and no new check-in: nobody moved, only our list of bars came in (at the start the friends come first, the bars a
    // little later: 30 s after each start all friends at a bar "arrived" one more time, and their faces were gone for 0.6 s)
    var same = function (o, c) { return !!(o && c && o.b && c.b && o.b.id === c.b.id && +o.b.lat === +c.b.lat && +o.b.lng === +c.b.lng && !(c.ci && Date.parse(c.ci.created_at) >= prev.at - 60e3)); };
    Object.keys(prev.map).forEach(function (k) { var o = prev.map[k], c = cur[k]; if (!c) gone[k] = { at: t, pl: o.pl }; if (o.pl && !o.two && !same(o, c) && (!c || c.pl !== o.pl)) leaveBar(o); });
    Object.keys(cur).forEach(function (k) {
      var c = cur[k], o = prev.map[k], g = gone[k]; if (c.two || (o && (o.two || o.pl === c.pl || same(o, c)))) return;
      if (!o && g) { delete gone[k]; if (t - g.at < BACK_MS && g.pl === c.pl) return; }   // a poll missed the pin, or she was hidden for a moment: no news
      if (c.b && !c.b.precise && !c.pl) return;   // a rough place: the map's own fade
      // did it happen now? She was at another place in the last poll, or came back, or her pin is new since then. A pin of 19:10 that shows up
      // for the first time (we are friends since a minute, she was hidden) says nothing about now
      var t0 = c.b ? Date.parse(c.b.created_at) : NaN, now1 = saw && (!!o || !!g || t0 >= prev.at - 60e3);
      if (now1 && c.b && (c.pl || !o)) PN.since.saw(c.name, c.b.id, o || g ? t : Math.min(t, t0 || t));   // now we know the time at this place, also with no check-in
      if (o && !c.pl) return;   // out of a bar to a free spot: fade
      if (!fresh(c, now1)) return;
      came.push(c);
    });
    if (!came.length) return;
    came.forEach(function (c) { if (c.b) did[c.b.id] = 1; if (!c.pl) { bars["free:" + c.key] = [c]; return; } (bars[c.pl] = bars[c.pl] || []).push(c); });
    why = busy(); stats.skip = why; if (why || !PN.map) { came.forEach(function (c) { if (c.b) delete did[c.b.id]; }); return; }
    var m = PN.map, mid = m.getCenter(), pos = function (c) { return c.pl ? [+c.bar.lat, +c.bar.lng] : [+c.b.lat, +c.b.lng]; }, view = m.getBounds().pad(-0.04);
    queue = Object.keys(bars).map(function (id) { return { id: id, who: bars[id], ll: pos(bars[id][0]), n0: count(prev.map, id), n1: count(cur, id) }; })
      .filter(function (x) { return m.getZoom() >= 11 && view.contains(x.ll); }).sort(function (a, b) { return m.distance(mid, a.ll) - m.distance(mid, b.ll); }).slice(0, MAX);
    if (!still()) queue.forEach(function (x) { if (/^free:/.test(x.id)) return; x.who.forEach(function (c) { PN.bordet._held[x.id + "|" + c.key] = 1; }); });
  }
  function count(map, id) { return Object.keys(map).filter(function (k) { return map[k].pl === id; }).length; }

  /* ---------- the scenes ---------- */
  // app-pins.js render(), after everything is drawn
  function go() {
    var q = queue; queue = []; if (!q.length) return;
    q.forEach(function (x, i) {
      var free = /^free:/.test(x.id); if (free && !still()) freeWait(x);
      if (!i) { start(x, free); return; }
      var h = setTimeout(function () { start(x, free); }, i * GAP); live.push({ x: x, end: function () { clearTimeout(h); } });
    });
  }
  function start(x, free) { if (busy()) { release(x); return; } try { if (free) landFree(x); else landBar(x); } catch (e) { release(x); } }
  function release(x) {
    var n = 0; x.who.forEach(function (c) { var k = x.id + "|" + c.key; if (PN.bordet._held[k]) { delete PN.bordet._held[k]; n++; } var e = pinOf(c); if (e) e.classList.remove("ld-wait"); });
    if (n && W.GLBARS && W.GLBARS.on()) W.GLBARS.sync();
  }
  function drop() { queue.forEach(release); queue = []; var l = live; live = []; l.forEach(function (s) { s.end(); release(s.x); }); var h = PN.bordet && PN.bordet._held; if (h) Object.keys(h).forEach(function (k) { delete h[k]; }); }
  function fx(ll, z, html) {   // a marker of ours: it moves with the map and takes no taps (the tag does)
    var L = W.L, m = PN.map, pane = "landing" + z;
    if (!m.getPane(pane)) { m.createPane(pane); m.getPane(pane).style.zIndex = z; m.getPane(pane).style.pointerEvents = "none"; }
    return L.marker(ll, { pane: pane, interactive: false, keyboard: false, icon: L.divIcon({ className: "ld-fx", html: html, iconSize: [0, 0], iconAnchor: [0, 0] }) }).addTo(m);
  }
  // keeps the parts together; ends by itself, or at once when the map moves (drop). shows(fix) = is the new row really on the map? Until then the
  // face that fell stays (a slow phone); else a friend would blink away for a moment
  function scene(x, marks, ms, land, shows) {
    var hs = [], s = { x: x, end: function () { hs.forEach(clearTimeout); marks.forEach(function (k) { try { PN.map.removeLayer(k); } catch (e) {} }); } };
    var later = function (fn, t) { hs.push(setTimeout(fn, t)); };
    var finish = function (n) {
      if (shows && n < 10 && !shows(n > 1)) { later(function () { finish(n + 1); }, 250); return; }
      marks.forEach(function (k) { var e = k.getElement && k.getElement(); if (e) e.classList.add("ld-go"); });
      later(function () { s.end(); live = live.filter(function (y) { return y !== s; }); }, 110);
    };
    if (land) later(land, LAND);
    later(function () { finish(0); }, ms - 110);
    live.push(s); return s;
  }
  function face(c, d) { return '<span class="ld-f" style="--d:' + Math.round(d) + 'px">' + (PN.bordet.avHTML(c.b || { friend_name: c.name, precise: true }) || "") + "</span>"; }
  function rings(d) { return '<i class="ld-r" style="--d:' + Math.round(d) + 'px"></i><i class="ld-r ld-r2" style="--d:' + Math.round(d) + 'px"></i>'; }
  // where will the newcomer sit? GLBARS.peek() = the next picture, calculated but not drawn
  function spot(id, k) {
    var G = W.GLBARS; if (!G || !G.on() || !G.peek) return null;
    var held = PN.bordet._held, keep = {}; Object.keys(held).forEach(function (h) { if (h.indexOf(id + "|") === 0) { keep[h] = 1; delete held[h]; } });
    var p = G.peek(); Object.keys(keep).forEach(function (h) { held[h] = 1; });
    var gid = p.crowdOf[id], q = p.parts[gid || id]; if (!q || !q.im) return null;
    var known = gid ? p.crowds[gid].known : q.row || [], i = -1; known.forEach(function (f, n) { if (f.key === k) i = gid ? n : f.fi; });   // (a lantern counts its people over all its bars)
    var ps = q.im.parts, hit = ps.filter(function (a) { return a.pri === 1 && a.sel.indexOf('data-fi="' + i + '"') >= 0; })[0] || ps.filter(function (a) { return /cm-more/.test(a.sel); })[0]; if (!hit) return null;
    var z = G.zk(PN.map.getZoom()) * (q.sz || 1), b = hit.bb, all = ps.map(function (a) { return a.bb[1]; });
    return { ll: q.ll, x: (b[0] + b[2]) / 2 * z, y: (b[1] + b[3]) / 2 * z, d: (b[2] - b[0]) * z, top: Math.min.apply(null, all) * z, me: !gid && ps.some(function (a) { return a.sel === ".cm-me"; }), town: !!gid };   // (under a lantern I may sit at another bar: then the tag says the name of the bar)
  }
  function landBar(x) {
    var c = x.who[0], at = spot(x.id, c.key), calm = still(); if (!at) { release(x); return; }
    var lamp = x.n0 < 3 && x.n1 >= 3, marks = [];
    if (calm) release(x);
    else {
      marks.push(fx(at.ll, 598, '<span class="ld-at" style="left:' + at.x.toFixed(1) + "px;top:" + at.y.toFixed(1) + 'px">' + rings(at.d) + "</span>"));
      marks.push(fx(at.ll, 704, '<span class="ld-at" style="left:' + at.x.toFixed(1) + "px;top:" + at.y.toFixed(1) + 'px">' + face(c, at.d) + "</span>"));
      if (lamp && !at.town) { stats.lamps++; marks.push(fx(at.ll, 703, '<i class="ld-lamp" style="top:' + (at.y + at.d / 2).toFixed(1) + 'px"></i>')); }
      stats.landed++; scene(x, marks, DONE, function () { release(x); }, function (fix) { var G = W.GLBARS; return !(G && G.on() && G.shows) || G.shows(x.id, fix); });
    }
    say(x, at, lamp, calm);
  }
  // the tag: who and where. At most one on the map
  function text(x, at, lamp) {
    var n = x.who.map(function (c) { return PN.bordet.short(c.name, 12); }), w = PN.bordet.shortName(x.bar || (x.who[0].bar && x.who[0].bar.name) || "");
    var who = n.length === 1 ? n[0] : n.length === 2 ? n[0] + T(" och ", " and ") + n[1] : n[0] + " +" + (n.length - 1);
    if (at.me) return who + (n.length === 1 ? T(" är här", " is here") : T(" är här", " are here"));
    if (!w) return "";
    if (lamp && x.n1 === 3 && n.length === 1) who = T("Tre vänner", "Three friends");
    return who + T(" på ", " at ") + PN.bordet.short(w, 22);
  }
  function say(x, at, lamp, calm) {
    var s = text(x, at, lamp), P = PN.popq; if (!s || D.querySelector(".ld-tag")) return;
    var p = PN.map.latLngToContainerPoint(at.ll), pad = PN.glhit && PN.glhit.uiPad ? PN.glhit.uiPad(PN.map.getContainer()) : null, y = p.y + at.top - 8 - 32; if (y < (pad ? pad.top : 90) + 44) return;   // no room under the top bar: the row has the name
    if (P && P.take && !P.take({ key: "landing", prio: "social", what: s, ms: TAG_MS, cap: false })) return;
    setTimeout(function () {
      if (busy()) return;
      var m = fx(at.ll, 706, '<button type="button" class="ld-tag" style="top:' + (at.top - 8).toFixed(1) + 'px">' + esc(s) + "</button>"), el = m.getElement && m.getElement(), b = el && el.querySelector(".ld-tag"); if (!b) return;
      stats.tags++;
      var r = b.getBoundingClientRect(), W0 = PN.map.getContainer().getBoundingClientRect(), dx = Math.max(0, W0.left + 8 - r.left) - Math.max(0, r.right - (W0.right - 8 - (pad ? pad.right : 0))); if (dx) b.style.marginLeft = dx + "px";
      b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); end(); if (PN.mapFaces) PN.mapFaces(x.who.map(function (c) { return { name: c.name, b: c.b, ci: c.ci }; }), x.who.length > 1 ? x.who.length : 0, x.who[0].bar); });
      ["pointerdown", "mousedown", "touchstart"].forEach(function (ev) { b.addEventListener(ev, function (e) { e.stopPropagation(); }); });   // one click router: a tap on the tag is the tag, not the bar under it
      var end = function () { clearTimeout(h); try { PN.map.removeLayer(m); } catch (e) {} live = live.filter(function (q) { return q !== s1; }); };
      var h = setTimeout(function () { b.classList.add("out"); h = setTimeout(end, 200); }, TAG_MS), s1 = { x: { who: [], id: "" }, tag: 1, end: end }; live.push(s1);
    }, calm ? 0 : TAG);
  }

  /* ---------- a friend who is not at a bar (DOM pins, js/app-pins.js peoplePins) ---------- */
  function pinOf(c) {   // his own pin, or his face in a row of friends
    var m = c.b && PN.s.markerById ? PN.s.markerById[c.b.id] : null, vis = m && PN.clusters ? PN.clusters.getVisibleParent(m) : null, el = vis && vis.getElement ? vis.getElement() : null;
    if (!el) return null; if (vis === m) return el.querySelector(".pn-p");
    return [].filter.call(el.querySelectorAll(".pn-rf"), function (e) { return e.getAttribute("data-k") === c.key; })[0] || null;
  }
  function freeWait(x) { x.who.forEach(function (c) { var e = pinOf(c); if (e) e.classList.add("ld-wait"); }); }
  function landFree(x) {
    var c = x.who[0], e = pinOf(c), calm = still(); if (!e) return;
    e.classList.remove("ld-wait");
    if (!calm) {
      e.classList.add("ld-in"); stats.landed++;
      var s = scene(x, [fx(x.ll, 598, '<span class="ld-at">' + rings(e.offsetWidth || 38) + "</span>")], DONE); var end0 = s.end; s.end = function () { end0(); e.classList.remove("ld-in"); };
    }
    if (e.classList.contains("pn-p")) { e.classList.add("ld-say"); setTimeout(function () { e.classList.remove("ld-say"); }, TAG + TAG_MS); }   // the name for 4 s, also far out
  }
  function inView(ll) { try { return PN.map.getBounds().pad(0.05).contains(ll); } catch (e) { return false; } }
  // a friend's pin has a new place: glide (slow in, slow out, by distance), or a fade when it is far, rough or not to be seen
  function glide(m, ll, b) {
    var a = m.getLatLng(), map = PN.map, p, q, d, t0 = 0, ms, step;
    if (m._ldG) { if (m._ldTo === ll[0] + "," + ll[1]) return; cancelAnimationFrame(m._ldG); m._ldG = 0; }   // the next poll says the same place: she goes on walking
    var el = m.getElement && m.getElement(), fade = function () { m.setLatLng(ll); if (el && inView(ll)) { el.classList.add("mbx-in"); setTimeout(function () { el.classList.remove("mbx-in"); }, 200); } };
    if (!b.friend_name || !el || mq("(prefers-reduced-motion: reduce)") || off() || busy() || !(inView(a) || inView(ll))) { m.setLatLng(ll); return; }
    p = map.latLngToContainerPoint(a); q = map.latLngToContainerPoint(ll); d = Math.sqrt((p.x - q.x) * (p.x - q.x) + (p.y - q.y) * (p.y - q.y));
    if (!b.precise || d < 6 || d > 300) { if (d < 6) m.setLatLng(ll); else fade(); return; }
    ms = Math.max(400, Math.min(1200, d * 6)); stats.glides++; m._ldTo = ll[0] + "," + ll[1];
    step = function (t) {
      if (!t0) t0 = t;
      var k = D.documentElement.classList.contains("map-moving") ? 1 : Math.min(1, (t - t0) / ms), e = 0.5 - 0.5 * Math.cos(Math.PI * k);
      m.setLatLng([a.lat + (ll[0] - a.lat) * e, a.lng + (ll[1] - a.lng) * e]);
      if (k < 1) m._ldG = requestAnimationFrame(step); else { m._ldG = 0; if (PN.clusters) PN.clusters.refreshClusters(); }
    };
    m._ldG = requestAnimationFrame(step);
  }
  function leave(m) {   // his pin goes away: smaller and gone in 200 ms (a copy: the pin itself is removed at once)
    var b = m.options && m.options.olnuB, el = m.getElement && m.getElement(), pin = el && el.querySelector(".pn-p"); if (!b || !b.friend_name || !pin || still() || busy() || !inView(m.getLatLng())) return;
    stats.left++; out(m.getLatLng(), '<span class="ld-out">' + pin.outerHTML.replace(/\bpn-pop\b|\bld-\w+\b/g, "") + "</span>");
  }
  function leaveBar(o) {   // out of a bar's row: the same, on the place of his face in the picture that is on the screen now
    var G = W.GLBARS; if (still() || busy() || !G || !G.on() || !G._parts || !o.bar) return;
    var q = G._parts(o.pl), i = -1; if (!q || !q.t) return;
    (q.row || []).forEach(function (f) { if (f.key === o.key) i = f.fi; });
    var hit = q.parts.filter(function (a) { return a.sel.indexOf('data-fi="' + i + '"') >= 0; }).pop(); if (i < 0 || !hit) return;
    stats.left++; out([+o.bar.lat, +o.bar.lng], '<span class="ld-at ld-out" style="left:' + ((hit.l + hit.r) / 2 - q.x).toFixed(1) + "px;top:" + ((hit.t + hit.b) / 2 - q.y).toFixed(1) + 'px">' + face(o, hit.r - hit.l) + "</span>");
  }
  function out(ll, html) { var m = fx(ll, 704, html); setTimeout(function () { try { PN.map.removeLayer(m); } catch (e) {} }, 240); }

  // the map moves or a card opens: every scene ends at once and the picture is right (a finger never waits for an animation, a tag never lies on a card)
  var hooked = null;
  function hook() { if (hooked === PN.map || !PN.map || !PN.map.on) return; hooked = PN.map; PN.map.on("movestart zoomstart popupopen", function () { if (live.length || queue.length) drop(); }); }
  D.addEventListener("visibilitychange", function () { if (D.hidden) drop(); });
  PN.landing = { data: data, go: go, glide: glide, leave: leave, did: function (id) { return !!did[id]; }, stats: stats, busy: busy, _text: text, _live: function () { return live.length; }, _queue: function () { return queue; }, _diff: diff, _reset: function () { last = null; beers0 = cis0 = null; gone = {}; did = {}; } };
})();
