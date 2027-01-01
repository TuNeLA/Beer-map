/* PintsNow — WATERGLASS (lane drinks, 1 Jan 2027; research R6 6A). window.WATERGLASS = PN.waterglass.
   The 10-minute pause was a dead button, and its picture (a glass that fills up, foam over the rim at the end) said "your next beer is
   ready". Now the glass shows what I have in my hand, standing still, and a tap has an answer:
   - one line with the time in the text ("Paus. 7:42 kvar.", it counts along) and water as its button ("Ett glas vatten").
   - the button pours: blue water slides up under my drink, one plain line "Vatten loggat · 1 glas ikväll" with "Ångra" (js/drinks.js).
     My drink stays in view above it. The drop in the glass shows how many glasses of water I had tonight.
   - never a second answer for one tap: js/lateadd.js keeps the hold ("Glömt en dryck?"), this file has the tap.
   - the press counts for what the button showed when the finger went down: a press that starts in the pause never logs a drink.
   Reduced motion: the water is there at once. Store builds: the same (no bubbles, no celebration). Styles: docs/drinks.css. */
(function () {
  "use strict";
  var W = window, D = document, PN = W.PN, U = W.U, I = W.I18N, HINT = "olnu.wait.hint";
  var tick = 0, downWait = false, downAt = 0;
  function L(s, e) { return I.L ? I.L(s, e) : I.lang === "en" ? e : s; }
  function btn() { return D.getElementById("btn-beer"); }
  function waiting(b) { return !!b && b.classList.contains("cooldown") && !b.classList.contains("undo"); }
  function line(ms) { return I.t("cooldownToast", U.mmss(Math.max(0, ms))); }
  // left = ms of the pause that the button shows now
  function answer(left) {
    var end = Date.now() + left, n = +U.ls.get(HINT, "0") || 0, tip = n < 2 ? " " + L("Glömt en dryck? Håll knappen intryckt.", "Forgot a drink? Hold the button down.") : "", DR = W.DRINKS;
    if (tip) U.ls.set(HINT, String(n + 1));
    var t = PN.toast(line(left) + tip, { id: "wait", ms: 6000, cls: "wg-toast", action: DR && !DR.softOff() ? { label: L("Ett glas vatten", "A glass of water"), fn: function () { DR.soft("vatten"); } }
      : W.LATEADD ? { label: L("Glömt en dryck?", "Forgot a drink?"), fn: function () { W.LATEADD.open(); } } : null });
    try { W.FX.vibrate(12); } catch (e) {}
    clearInterval(tick);
    var sp = t && t.querySelector ? t.querySelector("span") : null;
    tick = setInterval(function () {   // the line tells the truth while it stands there
      if (!sp || !sp.isConnected || Date.now() > end) { clearInterval(tick); if (sp && sp.isConnected && Date.now() > end) t.remove(); return; }
      sp.textContent = line(end - Date.now()) + tip;
    }, 1000);
  }
  // called by js/app-beer.js tickCooldown (each second of the pause): left = ms of the pause, 0 = no pause. full = the whole pause in ms.
  function paint(b, left, full) {
    var g = b.querySelector(".wg");
    if (!left) { if (b.classList.contains("wg-on")) b.classList.remove("wg-on"); return; }
    if (!g) { g = D.createElement("span"); g.className = "wg"; g.setAttribute("aria-hidden", "true"); g.innerHTML = "<i></i><u></u>"; b.appendChild(g); void g.offsetWidth; }
    var DR = W.DRINKS, n = DR ? DR.waters() : 0, wet = !!(DR && DR.waterAt() && DR.waterAt() >= Date.now() - (full - left));   // a glass in THIS pause
    b.classList.toggle("wg-on", wet);
    b.classList.toggle("wg-off", !DR || DR.softOff());
    var s = n > 0 ? String(n) : ""; if (g.getAttribute("data-n") !== s) g.setAttribute("data-n", s);
  }
  D.addEventListener("pointerdown", function (e) { if (e.target && e.target.closest && e.target.closest("#btn-beer")) { downWait = waiting(btn()); downAt = Date.now(); } }, true);
  D.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("#btn-beer") : null;
    if (!b || b.disabled || !PN.LIVE) return;
    if (waiting(b)) { e.stopImmediatePropagation(); var f = W.MAINKIND && W.MAINKIND.face(); answer(f ? f.left : PN.beerLeft()); return; }
    if (e.isTrusted && downWait && Date.now() - downAt < 10000) { downWait = false; e.stopImmediatePropagation(); }   // finger down in the pause, up after it
  }, true);
  W.WATERGLASS = PN.waterglass = { answer: answer, paint: paint };
  PN.mod("WATERGLASS");
})();
