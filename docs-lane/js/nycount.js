/* PintsNow — NYCOUNT (owner 31 Dec 2026: "add a new years countdown in the app"). window.NYCOUNT.
   31 Dec from 18:00 (Swedish time): a small chip under the LIVE line, "Nyår 5:59:59". The last 10 seconds: big digits over
   the map. At 00:00:00: "Gott nytt år!" for 8 s, and the fireworks (js/seasonfw.js) are asked to start at that second.
   Nothing here takes a tap. Off with PN.CFG.seasons === false. Reduced motion: no digit animation. */
(function () {
  "use strict";
  var W = window, D = document, chip = null, big = null, tm = 0, last = "";
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function now() { var S = W.PNSeason; return S && S.clock ? S.clock() : Date.now(); }
  function target(ms) { var y = new Date(ms + 36e5).getUTCFullYear(), jan = Date.UTC(y, 0, 1) - 36e5; return ms - jan < 6e4 ? jan : Date.UTC(y + 1, 0, 1) - 36e5; }   // Swedish winter time = UTC+1
  function make(cls) { var e = D.createElement("div"); e.className = cls; e.setAttribute("aria-hidden", "true"); D.body.appendChild(e); return e; }
  function drop() { if (chip) chip.remove(); if (big) big.remove(); chip = big = null; last = ""; }
  function two(n) { return (n < 10 ? "0" : "") + n; }
  function show(t, cls) {
    if (!big) big = make("ny-big"); if (last === t) return; last = t;
    big.className = "ny-big"; big.classList.add(cls); big.textContent = t; big.style.animation = "none"; void big.offsetWidth; big.style.animation = "";
  }
  function tick() {
    clearTimeout(tm);
    var S = W.PNSeason, ms = now(), left = target(ms) - ms, s = Math.ceil(left / 1000);
    if ((S && S.off && S.off()) || left > 6 * 36e5 || left < -8000) { drop(); if (left > 6 * 36e5) tm = setTimeout(tick, Math.min(left - 6 * 36e5 + 50, 6e5)); else tm = setTimeout(tick, 6e5); return; }
    if (left <= 0) {
      if (chip) { chip.remove(); chip = null; }
      if (last !== "hny") { show(L("Gott nytt år!", "Happy New Year!"), "ny-hny"); last = "hny"; try { S.check(); W.PNSkyFx._maybe(S.now()); } catch (e) {} }
    } else if (s <= 10) { if (chip) { chip.remove(); chip = null; } show(String(s), "ny-num"); }
    else {
      if (!chip) chip = make("ny-chip");
      var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; chip.textContent = L("Nyår ", "New Year ") + (h ? h + ":" + two(m) : m) + ":" + two(s % 60);
    }
    tm = setTimeout(tick, left > 0 ? left % 1000 + 5 : 500);
  }
  D.addEventListener("visibilitychange", function () { if (!D.hidden) tick(); });
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", tick); else tick();
  W.NYCOUNT = { _tick: tick };
  if (W.PN && W.PN.mod) W.PN.mod("NYCOUNT");
})();
