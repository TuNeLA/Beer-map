/* PintsNow — WATERGLASS (lane drinks, 1 Jan 2027; research R6 6A). window.WATERGLASS = PN.waterglass.
   The 10-minute pause was a dead button, and at its end foam ran over the rim ("your next beer is ready"). Now the glass fills up with the
   timer (owner I-192, js/app-beer.js fillAt), nothing happens at the end, and a tap has an answer:
   - one line with the time in the text ("Paus till 21:52.") and water as its button ("Ett glas vatten"). Never "next beer". It stands alone: the
     question "Bytt till La Parma?" steps back while it is there (drinks.css).
   - the button pours: blue water slides up under my drink, one plain line "Vatten loggat · 1 glas ikväll" with "Ångra" (js/drinks.js).
     My drink stays in view above it. The drop in the glass shows how many glasses of water I had tonight.
   - never a second answer for one tap: js/lateadd.js keeps the hold ("Glömt en dryck?"), this file has the tap.
   - the press counts for what the button showed when the finger went down: a press that starts in the pause never logs a drink.
   Reduced motion: the water is there at once. Store builds: the same (no bubbles, no celebration). Styles: docs/drinks.css. */
(function () {
  "use strict";
  var W = window, D = document, PN = W.PN, U = W.U, I = W.I18N;
  var downWait = false, downAt = 0;
  function L(s, e) { return I.L ? I.L(s, e) : I.lang === "en" ? e : s; }
  function btn() { return D.getElementById("btn-beer"); }
  function waiting(b) { return !!b && b.classList.contains("cooldown") && !b.classList.contains("undo"); }
  // left = ms of the pause that the button shows now. The id "wait" and the words are the same as in js/lateadd.js (lane hands): one line.
  function answer(left) {
    var DR = W.DRINKS;   // only the time and the water: "Glömt en dryck?" stands in Min kväll. Here it told how to get round the pause (reader drinks-f, hands-g)
    PN.toast(L("Paus till ", "Pause until ") + U.timeHM(Date.now() + left) + ".", { id: "wait", ms: 6000, action: DR && !DR.softOff() ? { label: L("Ett glas vatten", "A glass of water"), fn: function () { DR.soft("vatten"); } }
      : W.LATEADD ? { label: L("Glömt en dryck?", "Forgot a drink?"), fn: function () { W.LATEADD.open(); } } : null });
    try { if (!(U.isIOS && U.isIOS())) W.FX.vibrate(12); } catch (e) {}   // an iPhone ticks by itself (fx.js hapticTrigger)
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
