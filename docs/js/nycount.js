/* PintsNow — NYCOUNT (owner 31 Dec 2026: "add a new years countdown in the app"). window.NYCOUNT.
   The countdown to a midnight of js/seasoncal.js (`mid`), on the clock of the phone (before: Swedish time for the whole world):
   New Year from 18:00 on 31 December, for everybody; the Old New Year (13 January) and the Lunar New Year from 22:00, for the phones
   that keep them. A small chip under the LIVE line, "Nyår 5:59:59". The last 10 seconds: big digits over the map. At 00:00:00: the
   greeting for 8 s, and the fireworks (js/seasonfw.js) are asked to start at that second.
   Nothing here takes a tap. Off with PN.CFG.seasons === false. Reduced motion: no digit animation. */
(function () {
  "use strict";
  var W = window, D = document, chip = null, big = null, tm = 0, last = "", heard = false;
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function now() { var S = W.PNSeason; return S && S.clock ? S.clock() : Date.now(); }
  // the next midnight for this phone: { ms, from, id } (js/seasoncal.js)
  function target(ms) { var C = W.PNCal, S = W.PNSeason; return C ? C.midnight(ms, S && S.phone ? S.phone() : null) : null; }
  // [chip, greeting] per feast: sv, en. A phone that keeps the feast and has its language gets its own greeting (js/seasoncard.js)
  var TXT = { newyear: ["Nyår ", "New Year ", "Gott nytt år!", "Happy New Year!"], oldny: ["Gamla nyåret ", "Old New Year ", "Gott nytt år igen!", "Happy New Year, again!"],
    lunar: ["Månnyår ", "Lunar New Year ", "Gott månnyår!", "Happy Lunar New Year!"], seollal: ["Månnyår ", "Lunar New Year ", "Gott månnyår!", "Happy Lunar New Year!"] };
  function word(id) { var x = TXT[id] || TXT.newyear; try { var own = id !== "newyear" && W.PNHoliday && W.PNHoliday.own(id); if (own) return own; } catch (e) {} return L(x[2], x[3]); }
  function make(cls) { var e = D.createElement("div"); e.className = cls; e.setAttribute("aria-hidden", "true"); D.body.appendChild(e); return e; }
  function drop() { if (chip) chip.remove(); if (big) big.remove(); chip = big = null; last = ""; }
  function two(n) { return (n < 10 ? "0" : "") + n; }
  function show(t, cls) {
    if (!big) big = make("ny-big"); if (last === t) return; last = t;
    big.className = "ny-big"; big.classList.add(cls); big.textContent = t; big.style.animation = "none"; void big.offsetWidth; big.style.animation = "";
  }
  function tick() {
    clearTimeout(tm);
    if (!W.PNCal || !W.PNSeason) { tm = setTimeout(tick, 300); return; }   // this file stands before js/seasoncal.js in the page
    if (!heard) { heard = true; W.PNSeason.on(tick); }   // a new hour, a new day, the test clock
    var S = W.PNSeason, ms = now(), q = target(ms), left = q ? q.ms - ms : 1e12, s = Math.ceil(left / 1000), open = q ? q.ms - q.from : 0;
    if ((S && S.off && S.off()) || left > open || left < -8000) { drop(); tm = setTimeout(tick, left > open ? Math.min(left - open + 50, 6e5) : 6e5); return; }
    if (left <= 0) {
      if (chip) { chip.remove(); chip = null; }
      if (last !== "hny") { show(word(q.id), "ny-hny"); last = "hny"; try { S.check(); W.PNSkyFx._maybe(S.now()); } catch (e) {} }
    } else if (s <= 10) { if (chip) { chip.remove(); chip = null; } show(String(s), "ny-num"); }
    else {
      if (!chip) chip = make("ny-chip");
      var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; chip.textContent = L.apply(null, (TXT[q.id] || TXT.newyear).slice(0, 2)) + (h ? h + ":" + two(m) : m) + ":" + two(s % 60);
    }
    tm = setTimeout(tick, left > 0 ? left % 1000 + 5 : 500);
  }
  D.addEventListener("visibilitychange", function () { if (!D.hidden) tick(); });
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", tick); else tick();
  W.NYCOUNT = { _tick: tick };
  if (W.PN && W.PN.mod) W.PN.mod("NYCOUNT");
})();
