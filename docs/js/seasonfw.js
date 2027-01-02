/* PintsNow — FIREWORKS + NORTHERN LIGHTS (owner I-117: "I love the effects of the fireworks now." / "I love the northern lights
   now. Keep the northern lights"; lane party, 1 Jan 2027: one real show for everybody). window.PNSkyFx: scenes for js/seasonsky.js.
   Fireworks. js/fwplan.js (PN.fw) = the show as numbers, js/fwgl.js (PN.fwgl) = the drawing. Both load on demand.
   - THE SAME ROCKETS ON EVERY PHONE, BY THE CLOCK. The clock is cut in pieces of 36 s (100 in an hour); each piece of a party
     night has its own show, and its number is the seed. Two phones side by side show the same star in the same second. Who
     comes late joins in the middle. At 00:00:00 the big show (36 s), else an evening show (27 s, then dark).
   - A phone plays one show when the map opens (it waits for the next piece when this one is nearly over), and one at each full
     quarter of an hour while the map is open (1 January; the other nights at each full hour). Nights: feast() below.
   - It stands on the map: pan, zoom and tilt move it in the same picture (js/seasonsky.js). Pins, faces and buttons stay free. Nothing takes a tap.
   - The town goes a little dark (at most 40 %), from the golden year (or from the rockets) outwards, and the light comes back slowly. That dark is a
     layer of the map itself (PN.fwgl.dark): bars, names, lamps and faces are above it.
   - Nothing is drawn under a sheet or a game, with the app hidden, with "Levande karta: av", or while a safety function runs
     (Följ mig hem, an alarm). The clock goes on.
   - "Dämpa blinkande ljus" (pn_dimflash): no dark veil, no flash, no light on the ground, nothing that blinks.
   - Reduced motion: one still picture. Weak phone: the same shells with fewer stars, 30 pictures a second. A phone that is too slow steps down by itself.
   - fireworks({ from: {x, y} }) = four small rockets from a point (the golden year on the lake). show("calm" | "hurra", o) = a moment
     for people (js/celebrate.js). Never after a drink.
   Northern lights (only in the tilted view, pitch 60+; dark, clear sky, Kp rule of seasonclock.js; NOAA Kp cached 3 h):
   - Green curtains with rays above the horizon line, a violet top, slow. Moves 40 s, then stands still. */
(function () {
  "use strict";
  var W = window, D = W.document, PN = W.PN = W.PN || {}, PI = Math.PI, TAU = PI * 2;
  function S() { return W.PNSeason; }
  function sky() { return W.PNSky; }
  function rnd(a, b) { return a + Math.random() * (b - a); }   // northern lights only
  function glm() { try { return W.BASEMAP.mapbox().getMapboxMap(); } catch (e) { return null; } }

  /* ---------- which night has a show ---------- */
  var SLOT = 36000, QUARTER = 900000, LAST = 7;   // LAST: with fewer seconds left a phone waits for the next show
  var LUNAR = { 2027: 206, 2028: 126, 2029: 213, 2030: 203, 2031: 123 };   // Lunar New Year, month * 100 + day (Hong Kong Observatory)
  // p = the wall clock where the phone is (PNSeason._parts), sec = the second of the minute → { id, pal, fig, txt, big, once, rest } or null
  // January starts at 15:00: it is dark in Dalarna then (the sun goes down at 15 on 1 January).
  // once = one show in the evening (New Year's last evenings, Lunar New Year's Eve) · rest = with the map open the next one comes after so many pieces (25 = a quarter, else a full hour)
  // the country of the phone (js/seasoncal.js): Valborg is a feast of Sweden and Finland; Korea and Mongolia can have their Lunar New Year on another day
  function phone() { try { return W.PNCal.me() || {}; } catch (e) { return {}; } }
  function toLunar(p, cc) {   // days: 0 = the day, -1 = the day before
    var l = LUNAR[p.y] || 0, d = l ? (Date.UTC(p.y, p.mo - 1, p.d) - Date.UTC(p.y, Math.floor(l / 100) - 1, l % 100)) / 864e5 : 99;
    if (/^(kr|kp|mn|bt)$/.test(cc || "")) try { var a = W.PNCal.day("L+0", p.y), b = W.PNCal.day("K+0", p.y); if (b > a) d -= b - a; } catch (e) {}
    return d;
  }
  function feast(p, sec) {
    var me = phone(), k = p.mo * 100 + p.d, l = toLunar(p, me.cc), y = String(p.y), zero = p.h === 0 && p.mi === 0 && !sec;
    if (k === 101 && (p.h < 3 || p.h >= 15)) return { id: "newyear", pal: "newyear", fig: [y, "heart", "star"], txt: y, big: zero, rest: 25 };
    if ((k === 102 || k === 103) && p.h >= 15 && p.h < 23) return { id: "newyear", pal: "newyear", fig: [y, "heart", "star"], txt: y, once: true };   // the last evenings of the golden year on the lake
    // Lunar New Year: the people who celebrate it get it each hour. All others see ONE show on the eve (a friend looks for friends, and the map was dark at each
    // start of the app: review 1 Jan 2027). Sweden, Norway and Finland have none on the day itself: 6 February is the national day of the Sami
    if ((l === -1 && p.h >= 18) || (l === 0 && (p.h < 1 || (p.h >= 17 && p.h < 23)))) {
      var mine = /^(cn|hk|mo|tw|sg|my|vn|id|ph|bn|kr|kp|mn|bt)$/.test(me.cc || "") || (me.langs || []).some(function (x) { return /^(zh|vi|ko)$/.test(x); }), f = { id: "lunar", pal: "lunar", fig: ["flower", "heart"], txt: y, big: mine && l === 0 && zero };
      if (!mine) { if (l === 0 && /^(se|no|fi|)$/.test(me.cc || "")) return null; f.once = true; } return f;
    }
    if (k === 430 && p.h >= 21 && (!me.cc || me.cc === "se" || me.cc === "fi" || (me.langs || []).some(function (x) { return x === "sv" || x === "fi"; }))) return { id: "valborg", pal: "valborg", fig: ["star", "heart"], txt: y };
    return null;
  }
  // the table above, and any other night for which the season calendar (js/seasonclock.js) says "fireworks"
  function nightOf(ms) {
    var p = S()._parts(ms), sec = Math.floor(ms / 1000) % 60, f = feast(p, sec), c = null; if (f) return f;
    try { c = S()._at(ms); } catch (e) {} if (!c || !c.map || !c.map.fireworks) return null;
    return { id: c.key || "feast", pal: /lunar|valborg/.test(c.key) ? c.key : "newyear", fig: ["heart", "star"], txt: String(p.y), big: p.h === 0 && p.mi === 0 && !sec };
  }
  // the show of this moment → { i (number of the piece), t0 (its start, ms), id, show, f } or null
  function slot(ms) {
    var i = Math.floor(ms / SLOT), t0 = i * SLOT, f = nightOf(t0);
    return f && { i: i, t0: t0, id: f.id + "|" + i, show: f.big ? "big" : "night", f: f };
  }

  /* ---------- load the two files when they are needed ---------- */
  var loading = null;
  function load() {
    if (PN.fw && PN.fwgl) return Promise.resolve();
    if (!loading) loading = Promise.all(["fwplan.js", "fwgl.js"].map(function (f) { var n = D.querySelector('script[type="text/x-lazy"][src*="/' + f + '"]'); return PN.load(n ? n.getAttribute("src") : "./js/" + f, { ordered: true }); })).catch(function (e) { loading = null; throw e; });
    return loading;
  }
  function dim() { try { return W.localStorage.getItem("pn_dimflash") === "1"; } catch (e) { return false; } }

  /* ---------- the stage on the map ---------- */
  function toPx(ll) { try { var m = glm(); if (m) return m.project(ll); var q = PN.map.latLngToContainerPoint([ll[1], ll[0]]); return q; } catch (e) { return null; } }
  function toLL(x, y) { try { var m = glm(); if (m) { var a = m.unproject([x, y]); return [a.lng, a.lat]; } var b = PN.map.containerPointToLatLng([x, y]); return [b.lng, b.lat]; } catch (e) { return null; } }
  function zoomNow() { try { var m = glm(); return m ? m.getZoom() : PN.map.getZoom(); } catch (e) { return 0; } }
  function pitch() { try { return glm().getPitch(); } catch (e) { return 0; } }
  // c = { w, h, R }; an = { ll, z } (set once). The size follows the zoom, but never under 0.6 or over 1.7
  function view(an, c) {
    var p = toPx(an.ll) || { x: c.w * 0.5, y: c.h * 0.62 }, k = Math.min(c.w / 390, c.h / 760);
    return { x: p.x, y: p.y, k: k * Math.max(0.6, Math.min(1.7, Math.pow(2, zoomNow() - an.z))), w: c.w, h: c.h, R: c.R, tilt: pitch() > 30 };
  }
  function anchor(c, from) { var x = from ? from.x : c.w * 0.5, y = from ? from.y : c.h * 0.62; return { ll: toLL(x, y) || [0, 0], z: zoomNow(), from: !!from }; }
  // the golden year (or the sign of an other feast) on the screen: the dark starts there. Under the top bar and the dock does not count
  function sign(c) { var p = null; try { W.PNMapObj.signs().some(function (ll) { var q = toPx(ll); if (q && q.x > 0 && q.x < c.w && q.y > 110 && q.y < c.h - 200) p = ll; return !!p; }); } catch (e) {} return p; }
  // something lies over the map (a sheet, a game, the camera), or a safety function runs
  function covered() {
    var s = D.getElementById("sheet"), m = null; if (s && !s.hidden) return true;
    if (D.querySelector("#hf-banner:not([hidden]), #pn-alarm .al-card")) return true;
    try { m = PN.map.getContainer(); } catch (e) {} if (!m || !D.elementFromPoint) return false;
    var r = m.getBoundingClientRect();
    return [[0.5, 0.36], [0.28, 0.5]].every(function (q) { var e = D.elementFromPoint(r.left + r.width * q[0], r.top + r.height * q[1]); return !!e && !m.contains(e); });
  }

  /* ---------- a scene for js/seasonsky.js ---------- */
  var DUR = { night: 27, big: 36, calm: 5.6, hurra: 9.4, salute: 7.2, still: 6, one: 6 }, stats = { plays: 0, id: "", show: "", t: 0, over: 0 }, watchT = 0, gaps = [], lastF = 0;
  function playing() { return !!sky() && sky().active().some(function (x) { return x === "fireworks" || x === "salute"; }); }
  function watch() { W.clearInterval(watchT); watchT = W.setInterval(function () { if (!playing()) { W.clearInterval(watchT); watchT = 0; if (PN.fwgl) PN.fwgl.end(); note(); } }, 200); }
  // one line in the beta log for each show: how smooth it was on this phone (pictures a second, share of slow pictures, steps down)
  var run = { n: 0, ms: 0, slow: 0 };
  function note() { var r = run; run = { n: 0, ms: 0, slow: 0 }; if (r.n < 60) return; try { W.PNLOG.event("fw.show", { show: stats.show, fps: Math.round(1000 * r.n / r.ms), slow: Math.round(100 * r.slow / r.n), lod: PN.fwgl.stats.lod, gl: PN.fwgl.stats.gl }); } catch (e) {} }
  // The phone is too slow (half of 40 pictures took over 38 ms): first no smoke and no ground light, then fewer stars. An iPhone in
  // low power mode gives 30 pictures a second (33 ms) to every page: that is not slow. The first 2.5 s of a show do not count (the app
  // can still be starting), and the next show gets one step back (scene(), below): one busy moment does not take the smoke for the whole evening.
  function pace(now, sc) {
    var d = now - lastF, st = PN.fwgl.stats, m = glm(); lastF = now; if (d > 250 || m && m.isMoving && m.isMoving()) return; run.n++; run.ms += d; if (d > 40) run.slow++; if (S().light()) return;
    gaps.push(d); if (gaps.length < 40) return;
    gaps.sort(function (a, b) { return a - b; }); if (gaps[20] > 38 && st.lod < 2) { st.lod++; if (st.lod === 2) sc.make(true); } gaps = [];
  }
  // o = the options of PN.fw.make + t0 (the start on the clock, ms; else it starts now) + from { x, y } (px)
  function scene(o) {
    var plan = null, an = null, t1 = 0, chk = -1e9, born = 0, over = false, dk = { k: 0, t: 0, ll: null }, rm = S().reduced(), late = o.t0 ? Math.max(0, (S().clock() - o.t0) / 1000) : 0;
    if (rm) o = Object.assign({}, o, { show: "still" });
    var sc = { id: o.from ? "salute" : "fireworks", dur: DUR[o.show] - (rm ? 0 : late), fin: 0.1, fout: 1.5, still: 1.15, gl: true,
      make: function (fewer) { plan = PN.fw.make(Object.assign({ light: S().light() || fewer, dim: dim() }, o)); },
      draw: function (t, a) {
        if (!plan || !sky()) return;
        var c = sky().ctx(), now = W.performance.now(); if (!c) return;
        var T = sc.fix != null ? sc.fix : rm ? sc.still : o.t0 ? (S().clock() - o.t0) / 1000 : t - t1; stats.t = T; if (sc.fix != null) a = 1;
        if (now - chk > 250) { chk = now; over = covered(); stats.over = over ? 1 : 0; }
        if (!an) an = anchor(c, o.from); if (!born) born = now;
        var v = view(an, c), all = a; night(over ? 0 : a, now, c);
        if (over) { PN.fwgl.hide(); return; }
        if (!an.from && (v.x < -0.35 * c.w || v.x > 1.35 * c.w || v.y < 0.2 * c.h || v.y > 1.3 * c.h)) { an = anchor(c); v = view(an, c); sc.mv = t; }
        if (sc.mv) a *= Math.min(1, (t - sc.mv) / 0.5);
        if (!rm && sc.fix == null && now - born > 2500) pace(now, sc);
        var pane = D.querySelector(".ss-sky"); pane = pane && pane.parentNode; stats.at = an.ll; stats.x = v.x; stats.y = v.y;
        sc.gl = PN.fwgl.draw(pane, plan, T, a, v, sky().holes()); if (!sc.gl) PN.fwgl.flat(c.g, plan, T, a, v, dk.on ? 0 : all);
      } };
    // the dark of the town: it starts at the golden year when that is on the screen, else under the rockets; away in a third of a second when a sheet opens
    function night(a, now, c) {
      var to = plan.veil * a * a * (3 - 2 * a), calm = rm || sc.fix != null, d = calm ? 1 : Math.min(1, (now - dk.t) / 350), g = calm ? 1 : Math.min(1, (now - born) / 1300);
      if (!dk.ll) { var y = sign(c); dk.ll = y || an.ll; if (y && !o.from && !calm) W.PNMapObj.cheer(); } dk.t = now; dk.k = Math.abs(to - dk.k) < d ? to : dk.k + (to > dk.k ? d : -d);
      dk.on = PN.fwgl.dark(glm(), dk.k, { ll: dk.ll, g: 1 - (1 - g) * (1 - g) });
    }
    load().then(function () {
      var st = PN.fwgl.stats; if (st.lod) st.lod--; gaps = [];
      sc.make(); var q = sky().active().indexOf(sc.id) >= 0 && sc.t0; if (!rm && !o.t0) { t1 = q ? (W.performance.now() - sc.t0) / 1000 : 0; sc.dur = t1 + plan.dur; }
      sc.fin = Math.max(plan.fin, 0.1); sc.fout = plan.fout; stats.plays++; stats.id = plan.id; stats.show = plan.show; watch();
      if (rm && q) sc.draw(sc.still, 1);
    }, function () {});
    return sc;
  }
  // fireworks() = a show now (tests, PNSky.start); fireworks({ from }) = the small salute. While a show runs: nothing more (null)
  var nr = 0;
  function fireworks(opt) {
    if (!S() || !sky() || !sky().ctx() || playing()) return null;
    var f = nightOf(S().clock()) || { pal: "newyear", fig: ["heart", "star"] };
    if (opt && opt.from) { var c = sky().ctx(), k = Math.min(c.w / 390, c.h / 760), q = opt.from; return scene({ id: "salute|" + (++nr), show: "salute", pal: f.pal, from: q, lean: (Math.max(0.3 * c.w, Math.min(0.62 * c.w, q.x)) - q.x) / k, top: (q.y - 195) / k }); }
    return scene(Object.assign({ id: "now|" + Math.floor(S().clock() / SLOT), show: "night", pal: f.pal, fig: f.fig, txt: f.txt }, opt));
  }
  // a moment for people: "calm" (everybody is home) or "hurra" (own = two colours). → true when it starts
  function show(kind, o) {
    if (!S() || !sky() || S().off() || !S().alive() || playing() || covered()) return false;
    return !!sky().add(scene(Object.assign({ show: kind, pal: "own", id: kind + "|" + (++nr) }, o)));
  }

  /* ---------- northern lights ---------- */
  function horizon(m, h) { try { var y = m.transform && m.transform.horizonLineFromTop ? m.transform.horizonLineFromTop() : null; if (isFinite(y)) return y; } catch (e) {} return h * (0.42 - (m.getPitch() - 60) * 0.012); }
  function aurora() {
    var c = sky() && sky().ctx(), m = glm(); if (!c || !m) return null;
    var light = S().light(), n = light ? 50 : 130, rays = [];
    for (var i = 0; i < n; i++) rays.push({ x: i / n, h: rnd(0.6, 1), ph: rnd(0, TAU), w: rnd(0.6, 1.4) });
    return { id: "aurora", dur: 40, fin: 4, fout: 0, hold: true, still: 12, draw: function (t, a) {
      var g = sky().ctx().g, w = sky().ctx().w, h = sky().ctx().h; if (m.getPitch() < 60) return;
      // the curtains stand on the far, hazy land just under the horizon line (the top bar covers the thin sky above it)
      var hy = Math.max(horizon(m, h) + 150, h * 0.3); if (hy < 40) return;
      g.globalCompositeOperation = "lighter";
      for (var i = 0; i < rays.length; i++) {
        var r = rays[i], x = r.x * w + Math.sin(t * 0.18 + r.x * 7) * 26, wave = Math.sin(r.x * 9 + t * 0.25) * 14 + Math.sin(r.x * 23 - t * 0.4) * 6;
        var base = hy - 14 + wave, top = base - (70 + 110 * r.h) * (0.75 + 0.25 * Math.sin(t * 0.6 + r.ph)), al = (0.22 + 0.14 * Math.sin(t * 0.9 + r.ph * 2)) * a;
        if (base < 6) continue;
        var gr = g.createLinearGradient(0, base, 0, Math.max(0, top));
        gr.addColorStop(0, "rgba(90,255,160,0)"); gr.addColorStop(0.08, "rgba(90,255,160," + al.toFixed(3) + ")"); gr.addColorStop(0.55, "rgba(70,220,170," + (al * 0.6).toFixed(3) + ")"); gr.addColorStop(1, "rgba(170,110,255,0)");
        g.fillStyle = gr; g.fillRect(x - 3 * r.w, Math.max(0, top), 6 * r.w, base - Math.max(0, top));
      }
      g.globalCompositeOperation = "source-over";
    } };
  }

  /* ---------- when ---------- */
  var shows = 0, lastI = -1, lastAt = 0, nextT = 0, auroraOn = false;
  function onceKey(p) { return p.y + "-" + p.mo + "-" + p.d; }
  function onceDone(p, set) { try { if (set) W.localStorage.setItem("pn.fw.once", onceKey(p)); return W.localStorage.getItem("pn.fw.once") === onceKey(p); } catch (e) { return false; } }
  function later(ms) { W.clearTimeout(nextT); nextT = W.setTimeout(function () { nextT = 0; maybe(); }, Math.max(20, ms)); }
  function ofSlot(s) { return { id: s.id, show: s.show, pal: s.f.pal, fig: s.f.fig, txt: s.f.txt, t0: s.t0 }; }
  // tests and pictures: hold the show of this moment (or the show o) at the second T. → the scene
  function fix(T, o) {
    var s = slot(S().clock()); return load().then(function () { sky().stop("fireworks"); sky().stop("salute"); var sc = scene(o || ofSlot(s)); sc.fix = T; if (!sky().add(sc)) return null; sc.dur = 1e9;
      return new Promise(function (r) { W.setTimeout(function () { sc.dur = 1e9; r(sc); }, 120); }); });
  }
  // is a show due on this phone now? Calls itself again for the next one
  function fw() {
    var now = S().clock(), s = slot(now), next = (Math.floor(now / QUARTER) + 1) * QUARTER;
    if (D.hidden) return;
    later(next - now + 15); if (slot(next)) load().catch(function () {});   // look again at each full quarter (at New Year's Eve this is 00:00:00)
    if (!s || playing()) return;
    var t = (now - s.t0) / 1000, p = S()._parts(s.t0), rest = s.f.rest || 100, due = s.show === "big" || s.i === lastI || s.i % rest === 0 || !shows || now - lastAt > rest * SLOT;
    if (S().reduced()) due = !shows;
    if (s.f.once && s.i !== lastI && onceDone(p)) due = false;
    if (!due || !glm() && !PN.map) return;
    if (t > DUR[s.show] - LAST && !S().reduced()) { if (s.i !== lastI) later(s.t0 + SLOT - now + 15); return; }
    if (!sky().add(scene(ofSlot(s)))) return;
    shows++; lastI = s.i; lastAt = s.t0; if (s.f.once) onceDone(p, true);
  }
  function lights() {   // northern lights: dark, clear, Kp rule; the Kp is read (cached 3 h) only on dark clear nights
    var s = S().now(), now = S().clock(), m = glm(); if (!m) return;
    var c = m.getCenter(), dark = !(W.ALIVE && W.ALIVE._isNight) || W.ALIVE._isNight(now, c.lat, c.lng);
    if (dark && s.wx && s.wx.clear) S().loadKp();
    var ok = dark && S().auroraOK(s.kp, c.lat, s.wx) && m.getPitch() >= 60;
    if (ok && !auroraOn) { auroraOn = true; sky().add(aurora()); } else if (!ok && auroraOn) { auroraOn = false; sky().stop("aurora"); }
  }
  function maybe() { if (!sky() || !S() || S().off() || !S().alive()) return; fw(); lights(); }
  /* ---------- the setting "Dämpa blinkande ljus" ----------
     A web page cannot read the same setting of the iPhone, so the app has its own. It stands in two places, the whole year: in Inställningar › Notiser & ljud,
     where a person with migraine or epilepsy looks for it, and in the sheet Lager under "Levande karta" (js/pnui.js lagerRows). Before: only in Lager and only
     near a night with a show, so one learned it after the first flash (review 2 Jan 2027, party-g). On = no dark town, no flash, no light on the ground,
     no star and no lamp that blinks. */
  function dimText() { var en = W.I18N && W.I18N.lang === "en"; return en ? ["Dim flashing lights", "Fireworks without flashes, lamps that do not blink"] : ["Dämpa blinkande ljus", "Fyrverkerier utan blixtar, lampor som inte blinkar"]; }
  function dimFlip() { try { if (dim()) W.localStorage.removeItem("pn_dimflash"); else W.localStorage.setItem("pn_dimflash", "1"); } catch (e) {} return dim(); }
  function lagerRow(list, row) { var t = dimText(); if (S() && !S().off()) list.appendChild(row("sun", t[0], t[1], dim(), "pn-lg-dimfl", dimFlip)); }
  // one row under "Vibration" on the page Notiser & ljud (js/app-settings.js soundRow)
  function settingRow(stage) {
    if (!S() || S().off() || !stage || stage.querySelector(".pn-dimfl-row")) return; var t = dimText()[0], r = D.createElement("div"), s = D.createElement("span"), b = D.createElement("button");
    r.className = "toggle-row pn-dimfl-row"; s.textContent = t; b.type = "button"; b.className = "switch"; b.setAttribute("role", "switch"); b.setAttribute("aria-label", t); b.setAttribute("aria-checked", String(dim()));
    b.addEventListener("click", function () { b.setAttribute("aria-checked", String(dimFlip())); }); r.appendChild(s); r.appendChild(b); stage.appendChild(r);
  }
  W.PNSkyFx = { lagerRow: lagerRow, settingRow: settingRow, dim: dim, fireworks: fireworks, show: show, aurora: aurora, stats: stats, _maybe: maybe, _feast: feast, _slot: slot, _scene: scene, _covered: covered, _load: load, _fix: fix };
  function boot() {
    if (!S() || !sky()) return;
    S().on(maybe);
    D.addEventListener("visibilitychange", function () { if (!D.hidden) W.setTimeout(maybe, 400); });   // back in the app: join the show that runs
    var n = 0, t = W.setInterval(function () { var m = glm(); if (m && W.GLBARS && W.GLBARS.on && W.GLBARS.on()) { W.clearInterval(t); W.setTimeout(maybe, 1500); m.on("pitchend", maybe); } else if (++n > 120) W.clearInterval(t); }, 500);
  }
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", boot); else boot();
})();
