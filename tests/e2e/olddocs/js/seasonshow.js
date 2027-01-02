/* PintsNow — SEASON SHOW (1 Jan 2027, ops R3-seasons.md 1.1 and 1.3): two quiet moments in the sky of js/seasonsky.js. window.PNSeasonShow.
   - The first star: 5, 6 and 7 January, when it is really dark where the map is (the sun 4 degrees under the horizon, about 16:00 in
     Ludvika), the star on the lake lights up. On 6 January many people fast until the first star is seen: so the moment is real. 11 s.
   - Lantern night: on the Lantern Festival (20 February 2027, from 17:00) paper lanterns rise over the town. 24 s.
   Each one plays once a day, when its place is in view. Nothing covers a pin (js/seasonsky.js cuts a hole at each pin). Reduced motion: one
   still picture. Levande karta off or the kill switch: nothing. Weak phones: half of the lanterns. No sound. */
(function () {
  "use strict";
  var W = window, D = W.document, TAU = Math.PI * 2, KEY = "pn.show", timer = 0, left = 0;
  function S() { return W.PNSeason; }
  function glm() { try { var b = W.BASEMAP; return b && b.isMapbox() && b.mapbox() ? b.mapbox().getMapboxMap() : null; } catch (e) { return null; } }
  function cl(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function ease(x) { x = cl(x); return 1 - Math.pow(1 - x, 3); }

  /* ---------- the first star ---------- */
  function ray(g, len, w) { g.beginPath(); g.moveTo(-w, 0); g.lineTo(0, -len); g.lineTo(w, 0); g.closePath(); g.fill(); }
  function star(at) {   // at() → { x, y } px on the map: the light stays on its star when the map moves
    return { id: "firststar", dur: 11, fin: 0.05, fout: 2.5, still: 4, draw: function (t, a) {
      var g = W.PNSky.ctx().g, p = at(); if (!p) return; var k = ease(t / 2.2), tw = 1 + 0.1 * Math.sin(t * 2.6) * cl(t - 2), R = 96 * k * tw, gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, R), i;
      g.globalCompositeOperation = "lighter"; gr.addColorStop(0, "rgba(255,246,214," + (0.95 * a).toFixed(3) + ")"); gr.addColorStop(0.18, "rgba(255,222,140," + (0.5 * a).toFixed(3) + ")"); gr.addColorStop(1, "rgba(255,200,90,0)");
      g.fillStyle = gr; g.fillRect(p.x - R, p.y - R, 2 * R, 2 * R); g.fillStyle = "rgba(255,240,196," + (0.85 * a).toFixed(3) + ")";
      for (i = 0; i < 8; i++) { g.save(); g.translate(p.x, p.y); g.rotate(i * Math.PI / 4); ray(g, (i % 2 ? 58 : 132) * k * (i % 2 ? 2 - tw : tw), i % 2 ? 2 : 3.2); g.restore(); }
      g.fillStyle = "rgba(255,255,255," + a.toFixed(3) + ")"; g.beginPath(); g.arc(p.x, p.y, 5.5 * k, 0, TAU); g.fill(); g.globalCompositeOperation = "source-over";
    } };
  }

  /* ---------- lantern night ---------- */
  var spr = {};
  function paper(w) {   // one paper lantern: a lit paper bag, open below, with its flame. Drawn once per size
    if (spr[w]) return spr[w]; var h = w * 1.3, s = Math.ceil(w * 3.4), c = D.createElement("canvas"), g, q; c.width = c.height = s * 2; g = c.getContext("2d"); g.scale(2, 2); g.translate(s / 2, s / 2);
    q = g.createRadialGradient(0, h * 0.2, 0, 0, h * 0.2, w * 1.6); q.addColorStop(0, "rgba(255,170,70,.55)"); q.addColorStop(1, "rgba(255,140,40,0)"); g.fillStyle = q; g.fillRect(-s / 2, -s / 2, s, s);
    q = g.createLinearGradient(0, -h / 2, 0, h / 2); q.addColorStop(0, "#f2701d"); q.addColorStop(0.55, "#ffae45"); q.addColorStop(1, "#fff3bd"); g.fillStyle = q;
    g.beginPath(); g.moveTo(-w * 0.34, h / 2); g.bezierCurveTo(-w * 0.62, h * 0.12, -w * 0.58, -h / 2, 0, -h / 2); g.bezierCurveTo(w * 0.58, -h / 2, w * 0.62, h * 0.12, w * 0.34, h / 2); g.closePath(); g.fill();
    g.strokeStyle = "rgba(190,70,10,.35)"; g.lineWidth = Math.max(0.6, w * 0.03); [-0.22, 0.22].forEach(function (x) { g.beginPath(); g.moveTo(w * x * 0.8, h / 2); g.quadraticCurveTo(w * x * 1.7, 0, w * x * 0.3, -h / 2); g.stroke(); });
    g.fillStyle = "#fffdf0"; g.beginPath(); g.ellipse(0, h * 0.36, w * 0.13, w * 0.2, 0, 0, TAU); g.fill(); return (spr[w] = { c: c, s: s });
  }
  function lanterns(light) {
    var L = [], n = light ? 11 : 22, i; for (i = 0; i < n; i++) { var f = i % 3; L.push({ w: [18, 26, 34][f], x: 0.04 + 0.92 * ((i * 0.618) % 1), y: 0.12 * ((i * 0.37) % 1) + 0.05 * (i % 7), v: [20, 30, 42][f] * (0.85 + 0.3 * ((i * 0.53) % 1)), ph: i * 1.9, d: (i * 0.29) % 5 }); }
    L.sort(function (a, b) { return a.w - b.w; });
    return { id: "lanterns", dur: 24, fin: 1.5, fout: 4, still: 11, draw: function (t, a) {
      var c = W.PNSky.ctx(), g = c.g; L.forEach(function (q) { var u = t - q.d * 0.5; if (u < 0) return; var p = paper(q.w), x = q.x * c.w + 8 * Math.sin(u * 0.25 * TAU + q.ph) + u * 1.6, y = c.h * (0.86 + q.y) - q.v * u * 1.15; if (y < -50) return;
        g.globalAlpha = a * cl(u / 1.5); g.drawImage(p.c, x - p.s / 2, y - p.s / 2, p.s, p.s); }); g.globalAlpha = 1;
    } };
  }

  /* ---------- when ---------- */
  function done(id) { var p = S()._parts(S().clock()), k = p.y + "-" + p.mo + "-" + p.d + id; try { if (W.localStorage.getItem(KEY) === k) return true; } catch (e) { return true; } return k; }
  function mark(k) { try { W.localStorage.setItem(KEY, k); } catch (e) {} }
  // which moment is on now? "" = none
  function want(s, m) {
    if (!s || S().off() || !S().alive()) return ""; var c = m.getCenter(), A = W.ALIVE, dark = A && A._sunAlt ? A._sunAlt(S().clock(), c.lat, c.lng) < -4 : s.p.h >= 17 || s.p.h < 5;
    if (s.key === "star" && dark && s.p.h >= 12) return "star"; return s.cards.some(function (x) { return x.id === "lanternfest"; }) && s.p.h >= 17 ? "lanterns" : "";
  }
  function spot(m) {   // the star on the lake, if it is in the free part of the screen
    var M = W.PNMapObj, w = M && (M.where("orthojul", 0) || M.where("star", 0)), p = w && m.project(w), c = m.getContainer(); return p && p.x > 40 && p.x < c.clientWidth - 90 && p.y > 200 && p.y < c.clientHeight - 260 ? p : null;
  }
  function look() {
    W.clearTimeout(timer); var m = glm(), s = S().now(), id, k; if (!m || D.hidden || !W.PNSky || --left < 0) return; id = want(s, m); if (!id || (k = done(id)) === true) return;
    if (!m.isMoving() && (id === "lanterns" || spot(m)) && m.getZoom() > 11) { if (W.PNSky.add(id === "star" ? star(function () { var q = glm(); return q && spot(q); }) : lanterns(S().light()))) { mark(k); return; } }
    timer = W.setTimeout(look, 1500);
  }
  function soon() { left = 80; W.clearTimeout(timer); timer = W.setTimeout(look, 3500); }   // it waits up to two minutes for its place to come into view
  W.PNSeasonShow = { init: function (api) { if (!S() || !api || !api.map) return; S().on(soon); D.addEventListener("visibilitychange", function () { if (!D.hidden) soon(); }); soon(); }, _star: star, _lanterns: lanterns, _want: want };
  if (W.PN && W.PN.mod) W.PN.mod("PNSeasonShow");
})();
