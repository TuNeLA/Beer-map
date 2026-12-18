/* PintsNow — the game shell (PN.gameshell, lazy; js/spel.js and js/party.js load it with their room files). Lane b0shell
   (games Wave B step 0, T19 / T18 / T20): ONE look and ONE set of helpers for every game. Styles: gameshell.css (lazy).
   css() loads gameshell.css once. gi(name) = a CSS icon (the game files hold no emoji in JS strings). */
(function () {
  "use strict";
  var cssDone = false;
  function css() {
    if (cssDone) return; cssDone = true;
    var n = document.querySelector('link[rel="x-lazy-css"][href*="gameshell.css"]'), href = n ? n.getAttribute("href") : "./gameshell.css";
    if (document.querySelector('link[rel="stylesheet"][href="' + href + '"]')) return;
    var l = document.createElement("link"); l.rel = "stylesheet"; l.href = href;
    var ds = document.querySelector('link[rel="stylesheet"][href*="ds.css"]');   // ds.css stays last (js/ds.js moves it)
    if (ds && ds.parentNode) ds.parentNode.insertBefore(l, ds); else document.head.appendChild(l);
  }
  function gi(name) { var s = document.createElement("span"); s.className = "gs-gi"; s.setAttribute("data-gi", name); s.setAttribute("aria-hidden", "true"); return s; }
  PN.gameshell = { css: css, gi: gi };
})();
