/* PintsNow — LOCATE (lane locate, 1 Jan 2027; research T9-maps "The locate button: exact behaviour"). window.LOCATE.
   1. THE BUTTON "Visa var jag är" has 5 states. One tap = the next one (STEP below is the whole truth, no other place decides):
        off     the phone says no: a target with a line through it. A tap tries again and tells how to turn "plats" on.
        free    a target. A tap → seek.
        seek    the ring turns, at most 12 s. A tap stops it.
        follow  blue. The map comes along when I walk: only when I am more than 30 % of the screen width from the middle.
        dir     blue with a cone: my marker shows where the phone points. The map itself never turns (names stay readable).
   2. THE ZOOM. At least 16 (bar names can be read), and NEVER out when I stand closer. The one exception is a rough place: there
      the whole circle must be in view, because its middle is not where I am.
   3. THE TRUTH ABOUT MY PLACE (kind): exact and under 2 min = my face / the blue dot · exact, 2 to 30 min old = a grey dot that says
      "För 12 min sen" · rough (over 100 m) = a circle with words, never a point (js/fastpos.js) · over 30 min = nothing. Before,
      a fix up to 7 days old was drawn as "Du" and stayed there when the GPS gave no answer. app-map.js showMe() asks mark().
      Every fix that ANY part of the app takes (FASTPOS, auto check-in, ÖL!) moves my marker, never the map: no extra GPS.
   4. BATTERY. The GPS watch runs only in seek / follow / dir. It ends when I drag the map, open a card or a sheet, when something else
      takes the map away from me, after 10 min without 30 m of movement, and while the app is hidden (back within 10 min = it goes on).
      The compass is read only in dir. Zoom and tilt do not stop anything.
   5. iPhone asks for the compass: only at the second tap, and after a no never again (olnu.compass).
   6. "HERE" for the rest of the app (T17-location spec B): a place = point + accuracy + time. PN.herePlace({maxAge, maxAcc}) gives my newest
      exact place (2 min, 100 m), or null. Whoever sends my place to other people, or counts metres from it, uses this and never lastLoc():
      "Hämta mig" sent the place of yesterday as the place to meet. For a list or a map centre an old place is fine.
   Nothing here is sent to anybody. Ghost mode does not change it. */
(function () {
  "use strict";
  var W = window, D = document, N = W.navigator || {}, PN = W.PN = W.PN || {};

  /* ---------- the rules: pure, no clock, no page (tests/unit/locate.test.mjs) ---------- */
  var R = { EXACT: 100, GOOD: 50, FRESH: 2 * 60e3, OLD: 30 * 60e3, Z: 16, OFF: 0.3, BETTER: 2.5e3, SOON: 4e3, TRY: 12e3, BIG: 2000, REST: 10 * 60e3, REST_M: 30, PAUSE: 10 * 60e3, LEFT: 80, SURE: 250, TWICE: 45e3 };
  var STEP = {
    off: { tap: "seek", yes: "free" },
    free: { tap: "seek", no: "off" },
    seek: { tap: "free", fix: "follow", end: "free", no: "off", drag: "free", leave: "free", rest: "free" },
    follow: { tap: "dir", no: "off", drag: "free", leave: "free", rest: "free" },
    dir: { tap: "free", nocomp: "follow", no: "off", drag: "free", leave: "free", rest: "free" }
  };
  function next(s, ev, compass) {   // compass: can this phone show a direction?
    if (s === "follow" && ev === "tap" && !compass) return "free";
    return (STEP[s] && STEP[s][ev]) || s;
  }
  function runs(s) { return s === "seek" || s === "follow" || s === "dir"; }
  function exact(acc) { return acc != null && acc !== "" && isFinite(+acc) && +acc >= 0 && +acc <= R.EXACT; }
  function kind(acc, age) {   // how may a place with this accuracy (m) and this age (ms) look?
    if (acc == null || acc === "" || !isFinite(+acc) || !isFinite(age) || age > R.OLD) return "none";
    return !exact(acc) ? "rough" : age > R.FRESH ? "old" : "me";
  }
  function zoomFor(now) { return Math.max(+now || 0, R.Z); }
  // a rough reading never pushes out an exact one that is still fresh (the dot must not blink between a point and a circle)
  function better(cur, p) { return !cur || exact(p.acc) || !exact(cur.acc) || p.at - cur.at > R.FRESH; }
  // the cone: twice the error of the compass, 40 to 90 degrees; no number (Android) = 60; an error over 45 = no cone (null)
  function coneWidth(err) { return err == null ? 60 : err > 45 || err < 0 ? null : Math.max(40, Math.min(90, 2 * err)); }
  function minutes(age) { return Math.max(1, Math.round(age / 60e3)); }

  /* ---------- words ---------- */
  function L(sv, en) { return W.I18N && W.I18N.lang === "en" ? en : sv; }
  function tagOf(k, age) {
    var m = minutes(age), far = age > R.FRESH;
    if (k === "old") return L("För " + m + " min sen", m + " min ago");
    return far ? L("Ungefär här för " + m + " min sen", "About here " + m + " min ago") : L("Ungefär här", "About here");
  }
  function label(s, compass) {
    return s === "off" ? L("Platstjänster är avstängda. Tryck för hjälp.", "Location is off. Tap for help.")
      : s === "seek" ? L("Letar efter dig. Tryck för att sluta.", "Finding you. Tap to stop.")
      : s === "follow" ? (compass ? L("Kartan följer dig. Tryck för riktning.", "The map follows you. Tap for direction.") : L("Kartan följer dig. Tryck för att sluta.", "The map follows you. Tap to stop."))
      : s === "dir" ? L("Visar vart du tittar. Tryck för att sluta.", "Shows where you face. Tap to stop.")
      : L("Visa var jag är", "Show where I am");
  }
  function say(text, o) { try { PN.toast(text, Object.assign({ id: "loc", ms: 6000, mine: 1, calm: 1 }, o || {})); } catch (e) {} }

  /* ---------- state ---------- */
  var st = { s: "free", cur: null, ref: null, perm: "", hid: 0, woke: 0, t0: 0, z0: null, to: null, own: 0, other: false, rest: null, big: false, gone: false, far: 0 };
  var gps = { id: null, n: 0, bad: 0, code: 0, soon: 0, end: 0, pf: null, last: null, fit: 0 };
  var ori = { on: false, has: null, abs: false, f: null, h: null, acc: null, at: 0, turn: null, t: 0, seen: 0 };
  function now() { return Date.now(); }
  function map() { return PN.map || W.__map || null; }
  function btn() { return D.getElementById("btn-locate"); }
  function still() { try { return !!W.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
  function dist(a, b) { return W.U.haversine(a.lat, a.lng, b.lat, b.lng); }
  function lsGet(k) { try { return JSON.parse(W.localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function lsSet(k, v) { try { W.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  // a direction is possible: an iPhone has a compass and must be asked (not refused before); an other phone must have SHOWN that it has one (probe()).
  // Not known = no: then the second tap ends the follow, and nobody reads "Riktningen är av. Kartan följer dig ändå." (locate-a, 2 Jan 2027)
  function canDir() {
    var E = W.DeviceOrientationEvent; if (!E || lsGet("olnu.compass") === "no") return false;
    return typeof E.requestPermission === "function" ? ori.has !== false : ori.has === true;
  }

  function go(ev) {
    var s0 = st.s, s1 = next(s0, ev, canDir()); if (s1 === s0) return s1;
    st.s = s1;
    if (!runs(s1)) { gpsOff(); st.z0 = null; st.to = null; }
    if (s1 === "dir") dirOn(); else if (s0 === "dir") dirOff();
    if (s1 === "follow") probe(hint);
    paint();
    return s1;
  }
  function tap() {
    var s = st.s;
    if (s === "follow" && canDir()) { askCompass(); return; }
    if (go("tap") === "seek") seek();
  }
  function hint() {   // the second tap cannot be guessed: say it once, ever
    if (!canDir() || lsGet("olnu.locTip")) return;
    lsSet("olnu.locTip", 1); say(L("Kartan följer dig. Tryck igen för riktning.", "The map follows you. Tap again for direction."));
  }

  /* ---------- seek: my last place at once, then the GPS ---------- */
  function lastPlace() {   // the best thing the phone knows: an exact fix under 2 min, else the newest one under 30 min
    var l = PN.s && PN.s.lastLoc, f = W.FASTPOS && W.FASTPOS.last, s = lsGet("olnu.lastFix"), t = now(), list = [];
    function add(x) { if (x && x.at && t - x.at <= R.OLD && W.U.validPos(x.lat, x.lng) && kind(x.acc, t - x.at) !== "none") list.push(x); }
    if (f) add({ lat: f.pos.coords.latitude, lng: f.pos.coords.longitude, acc: f.pos.coords.accuracy, at: f.at });
    add(l); add(s);
    function rank(x) { return (exact(x.acc) ? 0 : 1) + (t - x.at <= R.FRESH ? 0 : 2); }
    list.sort(function (a, b) { return rank(a) - rank(b) || b.at - a.at; });
    if (list.length) return list[0];
    return l && l.acc == null && !(l.at && t - l.at > R.OLD) && W.U.validPos(l.lat, l.lng) ? { lat: l.lat, lng: l.lng, acc: null, at: 0 } : null;   // a place without accuracy: the map may go there, nothing is drawn
  }
  // the places that this page knows: the newest GPS reading (js/fastpos.js) and the place on the map
  function known() {
    var f = W.FASTPOS && W.FASTPOS.last, l = PN.s && PN.s.lastLoc, out = [];
    if (f && f.pos && f.pos.coords) { var x = fixOf(f.pos); x.at = Math.min(x.at, f.at); out.push(x); }
    if (l) out.push(l);
    return out;
  }
  PN.herePlace = function (o) {
    var age = (o && o.maxAge) || R.FRESH, acc = (o && o.maxAcc) || R.EXACT, t = now(), best = null;
    known().forEach(function (x) {
      if (!x.at || t - x.at > age || x.acc == null || !(+x.acc >= 0 && +x.acc <= acc) || !W.U.validPos(x.lat, x.lng)) return;
      if (!best || x.at > best.at) best = x;
    });
    return best ? { lat: +best.lat, lng: +best.lng, acc: +best.acc, at: best.at } : null;
  };
  // app.js setLastLoc(): a module that sets my place has it from the GPS a moment ago: then the accuracy and the time are known here
  PN.placeOf = function (la, ln, acc, at) {
    var p = { lat: la, lng: ln, acc: acc == null || !isFinite(acc) ? null : +acc, at: at || 0 };
    if (p.acc != null) p.at = p.at || now();
    else known().some(function (x) { if (x.acc == null || Math.abs(x.lat - la) > 1e-6 || Math.abs(x.lng - ln) > 1e-6) return false; p.acc = +x.acc; p.at = x.at; return true; });
    return p;
  };
  function seek() {
    var m = map(); if (!m) return;
    st.z0 = m.getZoom(); st.to = null; st.t0 = now(); st.big = true;
    var l = lastPlace();
    if (l) { if (l.at) draw(l); if (l.acc == null || exact(l.acc)) fly(l); else fit(l); }
    gps.n = 0; gps.code = 2;
    if (N.geolocation) gpsOn(); else finish();
  }
  function finish() {   // 12 s without an exact place (or the phone gave up before)
    var rough = gps.n > 0, c = st.cur, k = c ? kind(c.acc, now() - c.at) : "none";
    go("end");
    if (rough && c && c.acc > 1000) say(W.U.isIOS && W.U.isIOS()
      ? L("Telefonen visar bara ungefär var du är. Slå på Exakt plats: Inställningar → Integritet och säkerhet → Platstjänster → Safari-webbplatser.",
        "Your phone only shows about where you are. Turn on Precise Location: Settings → Privacy & Security → Location Services → Safari Websites.")
      : L("Telefonen visar bara ungefär var du är just nu.", "Your phone only shows about where you are right now."), { ms: 9000, urgent: 1 });
    else if (!rough && (k === "old" || k === "rough")) sayOld();
    else if (!rough && k === "none") PN.locError({ code: gps.code === 2 ? 2 : 3 });
  }
  function sayOld() {
    if (gps.said) return; gps.said = true;
    var c = st.cur, age = now() - c.at, m = minutes(age), ab = exact(c.acc) ? "" : L("ungefär ", "about ");
    say(L("Hittar dig inte just nu. Visar " + ab + "var du var för " + m + " min sen.", "Can't find you right now. Showing " + ab + "where you were " + m + " min ago."), { urgent: 1 });   // the answer to the tap 4 s ago: news must not take its place
  }

  /* ---------- the GPS ---------- */
  function gpsOn() {
    var g = N.geolocation, C = W.HITTA && W.HITTA.calm;
    gps.n = 0; gps.bad = 0; gps.code = 0; gps.said = false; gps.pf = C ? C.posFilter() : null;
    st.rest = { ll: null, at: now() };
    if (st.perm !== "prompt") clock();   // the phone is asking "may PintsNow use your place?": no clock while the person reads (see permit)
    function err(bit) { return function (e) {
      if (e && e.code === 1) { denied(); return; }
      gps.bad |= bit; gps.code = e && e.code; if (gps.n || st.s !== "seek") return;
      if (gps.bad === 3) finish(); else if (bit === 1 && st.perm === "prompt") clock(R.SOON);   // an iPhone says "prompt" also after a yes; this time-out counts only after the yes
    }; }
    try { if (gps.id == null) gps.id = g.watchPosition(got, err(2), { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 }); } catch (e) {}
    // the quick answer (Wi-Fi, cell) while the GPS starts
    try { g.getCurrentPosition(got, err(1), { enableHighAccuracy: false, maximumAge: 60000, timeout: R.SOON }); } catch (e) {}
  }
  function clock(done) {   // done = ms that are over already
    clearTimeout(gps.soon); clearTimeout(gps.end); done = done || 0;
    gps.soon = setTimeout(function () { if (st.s === "seek" && !gps.n && st.cur && /old|rough/.test(kind(st.cur.acc, now() - st.cur.at))) sayOld(); }, R.SOON - done);
    gps.end = setTimeout(function () { if (st.s === "seek") finish(); }, R.TRY - done);
  }
  function gpsOff() {
    clearTimeout(gps.soon); clearTimeout(gps.end); clearTimeout(gps.fit);
    if (gps.id != null) { try { N.geolocation.clearWatch(gps.id); } catch (e) {} gps.id = null; }
  }
  function denied() {
    if (!runs(st.s)) return;
    go("no"); PN.locError({ code: 1 });
  }
  function fixOf(p) {   // the time of the reading itself: a browser may hand out one that is up to a minute old
    var c = p.coords, t = now(), ts = +p.timestamp, at = ts > t - 10 * 60e3 && ts <= t + 1000 ? Math.min(ts, t) : t;
    return { lat: c.latitude, lng: c.longitude, acc: c.accuracy, at: at };
  }
  function got(p) {
    if (!p || !p.coords || p === gps.last || !W.U.validPos(p.coords.latitude, p.coords.longitude)) return;
    gps.last = p;
    var f = fixOf(p), on = runs(st.s);
    if (on) gps.n++;
    if (on && exact(f.acc) && gps.pf) {   // a phone that lies still jumps about: the mean of the last readings (js/hitta.js posFilter)
      var q = gps.pf.push({ lat: f.lat, lng: f.lng, acc: f.acc }); if (q) { f.lat = q.lat; f.lng = q.lng; f.acc = q.acc; }
    }
    // somebody else's fix (ÖL!, auto check-in, FASTPOS): it moves my marker, not the map. A rough one changes nothing: nobody asked for a circle
    if (!on && (!same() || !exact(f.acc))) return;
    if (!better(st.cur, f)) return;
    put(f, st.s === "seek");
    if (!on) return;
    try { W.U.ls.set("olnu.locOk", "1"); } catch (e) {}
    clearTimeout(gps.fit);
    if (!exact(f.acc)) { if (st.s === "seek") gps.fit = setTimeout(function () { if (st.s === "seek") fit(f); }, Math.max(0, R.BETTER - (now() - st.t0))); return; }
    st.big = false; moved(f);
    if (st.s === "seek") { if (!st.to || dist(st.to, f) > 30) fly(f); ping(); go("fix"); } else follow(f);
  }
  // is the place that the app uses still the one that I drew? (near places, "Hitta" ... set the same place again, without its time)
  // (a place without its accuracy, and I have drawn nothing: the next reading of the GPS knows better)
  function same() { var l = PN.s.lastLoc; return !l || l === st.ref || (st.cur ? dist(l, st.cur) < 150 : l.acc == null); }
  // my marker moves only for a real step (4 m, or a third of the error): a wobble of the GPS is not a walk
  function put(f, first) {
    var c = st.cur;
    if (!first && c && c.k === "me" && PN.s.lastLoc === st.ref && exact(f.acc) && f.acc > c.acc * 0.6 && dist(c, f) < Math.max(4, f.acc / 3)) { c.at = st.ref.at = Math.max(c.at, f.at); save(c); return; }
    draw(f, first); save(f);
  }
  var savedAt = 0;
  function save(f) { if (st.gone || now() - savedAt < 20e3) return; savedAt = now(); lsSet("olnu.lastFix", { lat: f.lat, lng: f.lng, acc: Math.round(f.acc), at: f.at }); }
  function moved(f) { var r = st.rest; if (r && (!r.ll || dist(r.ll, f) > R.REST_M)) { r.ll = { lat: f.lat, lng: f.lng }; r.at = now(); } }

  /* ---------- the camera ---------- */
  function mine() { st.own = now() + 400; }
  function offMiddle(f) { var m = map(), p = m.latLngToContainerPoint([f.lat, f.lng]), s = m.getSize(); return Math.sqrt((p.x - s.x / 2) * (p.x - s.x / 2) + (p.y - s.y / 2) * (p.y - s.y / 2)) / Math.max(1, s.x); }
  function fly(f) {
    var m = map(), z = zoomFor(st.z0 == null ? m.getZoom() : st.z0), off = offMiddle(f), dz = Math.abs(z - m.getZoom());
    st.to = { lat: f.lat, lng: f.lng };
    if (off < 0.01 && dz < 0.02) return;
    mine();
    if (still()) m.setView([f.lat, f.lng], z, { animate: false }); else m.flyTo([f.lat, f.lng], z, { duration: off > 3 || dz > 2 ? 0.9 : 0.6 });
  }
  function fit(f) {   // a rough place: the whole circle in the free part of the map, at most zoom 16
    var m = map(), d = f.acc / 111320, dl = d / Math.max(0.01, Math.cos(f.lat * Math.PI / 180)); st.to = null; mine();
    m.flyToBounds([[f.lat - d, f.lng - dl], [f.lat + d, f.lng + dl]], { maxZoom: R.Z, padding: [24, 24], duration: 0.6, animate: !still() });
  }
  function busyMap() { return D.documentElement.classList.contains("map-moving"); }
  function follow(f) {
    if (busyMap() || st.other || f.acc > R.GOOD || offMiddle(f) < R.OFF) return;
    mine(); map().panTo([f.lat, f.lng], { animate: !still(), duration: 0.4 });
  }

  /* ---------- my marker: the grey dot, the words, the cone ---------- */
  function draw(f, first) { PN.showMe(f.lat, f.lng, f.acc, f.at, !first); }   // first = the first place after a tap (app-map.js tells the push module, as before)
  var extra = null, cone = null;
  function pane(m) { if (!m.getPane("mepane")) { m.createPane("mepane"); m.getPane("mepane").style.zIndex = 580; } return "mepane"; }
  function marker(m, lat, lng, html) {
    return W.L.marker([lat, lng], { icon: W.L.divIcon({ html: html, className: "lc-mk", iconSize: [0, 0], iconAnchor: [0, 0] }), interactive: false, keyboard: false, pane: pane(m) }).addTo(m);
  }
  // I am checked in at a bar (or I logged a drink there), and an exact place that is newer says that I stand somewhere else: I have left it. Then the
  // map shows where I am. Before, my face stayed at the bar: a walk home with "find me" on moved the map, and nobody was in the middle.
  // Inside a house ONE reading can be 100 m wrong and say ±30 m. So it counts when I asked "where am I" (the button is on), when it is far
  // (250 m), or when two readings 45 s apart say the same. st.far = since when (1 = sure).
  PN.meAway = function (ll) {
    var c = st.cur, t = 0; if (!c || !ll || !exact(c.acc)) return false;
    try { var ci = PN.myCheckin && PN.myCheckin(), b = PN.myBeer && PN.myBeer(); t = Math.max((ci && +ci.at) || 0, b ? Date.parse(b.updated_at || b.created_at) || 0 : 0); } catch (e) {}
    var d = dist(c, { lat: +ll[0], lng: +ll[1] });
    if (!(c.at > t && d > Math.max(R.LEFT, c.acc || 0))) { st.far = 0; return false; }
    if (runs(st.s) || d > R.SURE) st.far = 1; else if (!st.far) st.far = c.at;
    return c.at - st.far >= R.TWICE;
  };
  // app-map.js showMe(): what may be drawn for this place → "me" (then showMe draws my face / the dot) | "old" | "rough" | "none"
  function mark(lat, lng, acc, at) {
    var m = map(), t = now(), age = at ? t - at : Infinity, k = kind(acc, age), own = false;
    if (k === "rough" && acc >= R.BIG && !st.big) k = "none";   // kilometres wide, and nobody asked: a blue veil over the whole screen says nothing (owner 13 Nov)
    st.cur = at ? { lat: lat, lng: lng, acc: acc == null ? null : +acc, at: at, k: k, m: minutes(age) } : null; st.ref = PN.s.lastLoc;
    if (extra) { try { extra.remove(); } catch (e) {} extra = null; }
    try { var bar = W.GLBARS && W.GLBARS._me && W.GLBARS._me().at; own = !!(PN.meMerged && PN.meMerged()) || !!(bar && !PN.meAway(bar.ll)); } catch (e) {}   // my drink pin, or the bar where I am checked in, already says where I am
    if (m && k === "old" && !own) {   // my own face without its colour (else a grey dot), and how old it is
      var face = ""; try { face = W.AVPINS && W.AVPINS.url ? W.AVPINS.url({ is_mine: true }) : ""; } catch (e) {}
      extra = marker(m, lat, lng, '<div class="lc-m lc-old">' + (face ? '<img alt="" decoding="async" src="' + face + '">' : "<i></i>") + "<b>" + tagOf(k, age) + "</b></div>");
    }
    if (m && k === "rough") extra = marker(m, lat + acc / 111320, lng, '<div class="lc-m lc-rough"><b>' + tagOf(k, age) + "</b></div>");
    aim();
    return k;
  }
  function ping() {   // found: one ring runs out from my marker
    var m = map(), c = st.cur; if (!m || !c || still()) return;
    var r = marker(m, c.lat, c.lng, '<div class="lc-ping"></div>'); setTimeout(function () { try { r.remove(); } catch (e) {} }, 950);
  }
  function beat() {   // my marker gets older by itself; a follow with nobody moving ends
    if (D.hidden || st.gone || now() - st.woke < 5000) return;
    var c = st.cur, t = now();
    if (c && same()) { var k = kind(c.acc, t - c.at); if (k !== c.k || (k !== "me" && k !== "none" && minutes(t - c.at) !== c.m)) draw(c); }
    if (runs(st.s) && st.rest && t - st.rest.at > R.REST) go("rest");
  }

  /* ---------- the direction ---------- */
  function askCompass() {
    var E = W.DeviceOrientationEvent, ask = E && E.requestPermission;
    if (typeof ask !== "function" || ori.ok) { go("tap"); return; }
    var p; try { p = ask.call(E); } catch (e) { p = Promise.reject(e); }   // iPhone: must start inside the tap
    Promise.resolve(p).then(function (r) {
      if (r === "granted") { ori.ok = true; if (st.s === "follow") go("tap"); return; }
      lsSet("olnu.compass", "no"); paint();   // a no: the map still follows, there is nothing to tell
    }, function () {});
  }
  function listen(on) {
    if (on === ori.on) return; ori.on = on;
    ["deviceorientationabsolute", "deviceorientation"].forEach(function (t) { W[on ? "addEventListener" : "removeEventListener"](t, onOri, true); });
    if (on) { ori.f = W.HITTA && W.HITTA.calm ? W.HITTA.calm.headingFilter() : null; ori.h = null; ori.turn = null; }
  }
  // Android and computers say nothing about a compass: listen for 2.5 s in follow, then the button knows. (An iPhone has one: it must be asked.)
  function probe(then) {
    var E = W.DeviceOrientationEvent; if (!E) return;
    if (ori.has != null || typeof E.requestPermission === "function") { then(); return; }
    listen(true);
    setTimeout(function () { if (ori.has == null) ori.has = false; if (st.s !== "dir") listen(false); paint(); if (st.s === "follow") then(); }, 2500);
  }
  function dirOn() {
    listen(true); var t0 = now();
    setTimeout(function () { if (st.s === "dir" && !(ori.at > t0)) { ori.has = false; go("nocomp"); } }, 2500);
  }
  function dirOff() { listen(false); if (cone) { try { cone.remove(); } catch (e) {} cone = null; } }
  function onOri(e) {
    var C = W.HITTA && W.HITTA.calm, ios = typeof e.webkitCompassHeading === "number", so = 0; if (!C || !ori.f) return;
    if (e.type === "deviceorientationabsolute") ori.abs = true; else if (ori.abs && !ios) return;   // one stream only: some phones send two with other frames
    try { var sc = W.screen.orientation; so = sc && typeof sc.angle === "number" ? sc.angle : +W.orientation || 0; } catch (x) {}   // (0 = upright is an answer too)
    var s = C.heading(e, so); if (!s) return;
    if (!ori.has) { ori.has = true; paint(); }   // the first answer of the compass: now the button says "Tryck för riktning"
    ori.at = now(); ori.acc = s.acc; ori.h = ori.f.push(s);
    if (st.s !== "dir" || ori.t) return;
    ori.t = setTimeout(function () { ori.t = 0; aim(); }, still() ? 250 : 66);   // at most 15 steps a second
  }
  function conePath(w, r0, r1) {
    var h = w * Math.PI / 360, s = Math.sin(h), c = Math.cos(h), q = function (r, k) { return (k * r * s).toFixed(1) + " " + (-r * c).toFixed(1); };
    return "M" + q(r0, -1) + "L" + q(r1, -1) + "A" + r1 + " " + r1 + " 0 0 1 " + q(r1, 1) + "L" + q(r0, 1) + "A" + r0 + " " + r0 + " 0 0 0 " + q(r0, -1) + "Z";
  }
  // the cone stands round my marker as it is drawn (beside a bar icon, round my face or the dot) and points along the ground (3D too)
  function aim() {
    var m = map(), c = st.cur, w = coneWidth(ori.acc);
    if (st.s !== "dir" || !m || !c || ori.h == null || w == null || c.k === "none" || c.k === "rough") { if (cone) { try { cone.remove(); } catch (e) {} cone = null; } return; }
    if (!cone) { cone = marker(m, c.lat, c.lng, '<div class="lc-cone"><svg viewBox="-72 -72 144 144" aria-hidden="true"><defs><radialGradient id="lc-g" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="66"><stop class="lc-g0" offset=".3"/><stop class="lc-g1" offset="1"/></radialGradient></defs><path fill="url(#lc-g)"/></svg></div>'); ori.w = 0; }
    else cone.setLatLng([c.lat, c.lng]);
    var box = cone.getElement() && cone.getElement().querySelector(".lc-cone"); if (!box) return;
    var p = m.latLngToContainerPoint([c.lat, c.lng]), o = { x: 0, y: 0, r: 13 };
    try { var g = W.GLBARS && W.GLBARS.on() ? W.GLBARS._me() : null; if (g && g.px) o = { x: g.px.x - p.x, y: g.px.y - p.y, r: g.px.r }; else if (PN.meMerged && PN.meMerged()) o.r = 20; } catch (e) {}
    var a = ori.h * Math.PI / 180, far = 60 * 156543 * Math.cos(c.lat * Math.PI / 180) / Math.pow(2, m.getZoom()) / 111320;   // a point 60 px ahead
    var q = m.latLngToContainerPoint([c.lat + far * Math.cos(a), c.lng + far * Math.sin(a) / Math.max(0.01, Math.cos(c.lat * Math.PI / 180))]);
    var deg = Math.atan2(q.x - p.x, p.y - q.y) * 180 / Math.PI, C = W.HITTA.calm;
    ori.turn = C.unwrap(ori.turn, deg);
    var key = Math.round(w / 5) + "|" + Math.round(o.r);
    if (key !== ori.w) { ori.w = key; box.querySelector("path").setAttribute("d", conePath(w, Math.round(o.r + 3), Math.round(o.r + 47))); }
    box.style.transform = "translate(" + o.x.toFixed(0) + "px," + o.y.toFixed(0) + "px) rotate(" + ori.turn.toFixed(1) + "deg)";
  }

  /* ---------- the button ---------- */
  // the target (4 looks) and, for the direction, what the map shows: the dot with its cone
  var ICON = '<svg class="pi lc-i" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><g class="lc-tg" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path class="lc-tk" d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle class="lc-rg" cx="12" cy="12" r="7"/><circle class="lc-dt" cx="12" cy="12" r="2.5"/><path class="lc-sl" d="M4 4l16 16"/></g>' +
    '<g class="lc-dr" fill="currentColor"><path opacity=".5" d="M12 16.5L3.9 3.5A15.3 15.3 0 0 1 20.1 3.5Z"/><circle cx="12" cy="17" r="4.5"/></g></svg>';
  function paint() {
    var b = btn(); if (!b) return;
    if (!b.querySelector(".lc-i")) { b.innerHTML = ICON; b.__pnIc = "locate"; }   // (__pnIc: js/pnds.js setIcon leaves it alone)
    var s = st.s, l = label(s, canDir());
    b.setAttribute("data-lc", s); b.setAttribute("aria-pressed", String(s === "follow" || s === "dir")); b.setAttribute("aria-busy", String(s === "seek"));
    b.setAttribute("aria-label", l); b.title = l;
  }
  function permit() {
    try {
      N.permissions.query({ name: "geolocation" }).then(function (p) {
        function set() {
          var was = st.perm; st.perm = p.state;
          if (p.state === "denied") { if (!runs(st.s)) go("no"); } else if (st.s === "off") go("yes");
          if (was === "prompt" && p.state === "granted" && st.s === "seek") clock();
        }
        set(); p.onchange = set;
      }, function () {});
    } catch (e) {}
  }

  /* ---------- what ends it ---------- */
  function hooks(m) {
    m.on("dragstart", function (e) { var o = e && e.originalEvent; if (o && o.touches && o.touches.length > 1) return; go("drag"); });   // two fingers = zoom or tilt
    m.on("zoomstart", function (e) { if (e && e.originalEvent) st.z0 = null; });   // my own pinch decides the zoom from now on
    m.on("popupopen", function () { go("leave"); });
    m.on("movestart", function (e) { if (!(e && e.originalEvent) && now() > st.own) st.other = true; });
    m.on("moveend", function () {   // another part moved the map (a search result, a friend, "Följ"): far from me = it took the map
      var o = st.other; st.other = false;
      if (o && runs(st.s) && st.cur && offMiddle(st.cur) > R.OFF) go("leave");
      if (st.s === "dir") aim();
    });
    m.on("zoomend", function () { if (st.s === "dir") aim(); });
    var sh = D.getElementById("sheet");
    if (sh && W.MutationObserver) new MutationObserver(function () { if (!sh.hidden) go("leave"); }).observe(sh, { attributes: true, attributeFilter: ["hidden"] });
    D.addEventListener("visibilitychange", function () {
      if (D.hidden) { st.hid = now(); if (runs(st.s)) { gpsOff(); listen(false); } return; }
      st.woke = now();
      if (!runs(st.s)) return;
      if (now() - st.hid > R.PAUSE) { go("rest"); return; }
      gpsOn(); if (st.s === "dir") listen(true);
    });
    D.addEventListener("pn:forget-place", function () { st.gone = true; st.cur = null; if (runs(st.s)) go("rest"); });   // log out: my place leaves the phone (app-map.js)
  }
  function start() {
    var m = map(); if (!m || !m.on) { setTimeout(start, 300); return; }
    hooks(m); paint(); permit();
    if (W.FASTPOS) W.FASTPOS.onfix = function (p) { if (!D.hidden && !st.gone) got(p); };
    if (PN.idle) PN.idle.every(beat, 15e3); else setInterval(beat, 15e3);
  }
  W.LOCATE = { init: start, onAuthed: function () { st.gone = false; },   // "Fortsätt med nytt konto": signed in again with no reload, so my marker follows me again
    applyText: paint, tap: tap, mark: mark, state: function () { return st.s; },
    next: next, kind: kind, zoomFor: zoomFor, better: better, coneWidth: coneWidth, tag: tagOf, label: label, RULES: R, STEP: STEP,
    _st: st, _gps: gps, _ori: ori, _beat: beat };
  if (PN.mod) PN.mod("LOCATE");
})();
