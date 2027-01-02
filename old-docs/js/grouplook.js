/* PintsNow — GROUPLOOK (lane groupslib, 1 Jan 2027): the group pages say where you are. window.GROUPLOOK. Styles: grouplook.css.
   A group page has three views in one sheet (js/gpage.js data-gv: home, plus = "Ikväll", info = "Om gruppen"). The title was the name of
   the group in all three. Now the title names the view and the name of the group stands under it.
   The view can change in many ways (a tap, ‹, Android back, a restored page), so this file watches the attribute and not the taps.
   js/sheetnav.js keeps its own title for the back steps; it does not read this one. */
(function () {
  "use strict";
  var W = window, D = document, VIEW = { plus: ["Ikväll", "Tonight"], info: ["Om gruppen", "About the group"] };
  function page() { var b = D.getElementById("sheet-body"); return b ? b.querySelector(".gpg[data-gv]") : null; }
  // pure: what the title says in a view
  function titleOf(view, name, en) { return VIEW[view] ? VIEW[view][en ? 1 : 0] : name; }
  function paint() {
    var w = page(), t = D.getElementById("sheet-title"); if (!w || !t || !w.__g || !w.__g.name) return;
    var want = titleOf(w.getAttribute("data-gv"), w.__g.name, !!(W.I18N && W.I18N.lang === "en"));
    [].forEach.call(w.querySelectorAll(":scope > .gpg-ph > .gpg-ph-t"), function (x) { if (x.textContent !== w.__g.name) x.textContent = w.__g.name; });
    if (t.textContent === want) return;
    t.textContent = want;
    try { if (W.DS && W.DS.area) W.DS.area("group", (w.querySelector(".gmain .gsub") || {}).textContent || ""); } catch (e) {}   // the green top of R-22 stays green
  }
  function start() {
    var b = D.getElementById("sheet-body"); if (!b || !W.MutationObserver) return;
    new MutationObserver(paint).observe(b, { subtree: true, attributes: true, attributeFilter: ["data-gv"] });
  }
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start); else start();
  W.GROUPLOOK = { titleOf: titleOf, paint: paint };
  if (W.PN) PN.mod("GROUPLOOK");
})();
