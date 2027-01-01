/* PintsNow — PN.textsize: the words follow the text size of the phone (research T5-access 2.1, lane offline, 1 Jan 2027).
   Before: all our sizes are px, so "Större text" on an iPhone and the font size on Android did nothing (or cut the words in half).
   How: read the phone's own factor once (1 = the normal size) and zoom the SHEETS with it: words, lines and rows grow together, so
   nothing is cut. A 390 px phone at 1.2 shows the layout of a 325 px phone; 320 px is tested. So the limit is: width / 320, max 1.35.
   The normal size = no class, no zoom, not one pixel is different. Smaller than normal = the normal size.
     iPhone   font:-apple-system-body is 17 px at the normal setting and bigger when the person wants bigger text
     Android  env(preferred-text-scale) (Chrome 138 and later). Older phones say nothing: 1.
   CSS: docs/ds.css "lane offline: text size". The bar card too. Not zoomed: the map and its buttons (round, fixed places), the chat (its own heights), games.
   Code that measures in a zoomed sheet and writes px: divide by PN.textsize.z(element).
   Public: PN.textsize = { apply(), value(), z(el) }; _pick and _set are for tests. */
(function () {
  "use strict";
  var W = window, D = document, PN = W.PN = W.PN || {}, MAX = 1.35, NARROW = 320, now = 1, test = 0;
  function pick(phone, width) {
    var f = Math.min(phone > 0 && isFinite(phone) ? phone : 1, MAX, Math.max(1, (width || 390) / NARROW));
    return f < 1.04 ? 1 : Math.floor(f * 100 + 1e-6) / 100;   // floor: never wider than the 320 px layout
  }
  // The phone's own factor. The line is not drawn (display:none): only its style is asked, the page is not measured.
  function phone() {
    if (test) return test;
    var p = D.createElement("span"), f = 1, ios = false;
    try { ios = !!(W.CSS && W.CSS.supports && W.CSS.supports("font", "-apple-system-body")); } catch (e) {}
    try {
      p.style.cssText = "display:none;" + (ios ? "font:-apple-system-body" : "font-size:calc(100px * env(preferred-text-scale,1))");
      D.body.appendChild(p);
      f = parseFloat(W.getComputedStyle(p).fontSize) / (ios ? 17 : 100);
    } catch (e) { f = 1; }
    if (p.parentNode) p.parentNode.removeChild(p);
    return f > 0 && isFinite(f) ? f : 1;
  }
  function apply() {
    var f = pick(phone(), W.innerWidth), h = D.documentElement;
    if (f > 1 && W.innerHeight) h.style.setProperty("--pn-ts-h", W.innerHeight + "px");   // for ds.css: Chrome zooms vh, Safari does not; px is the same in both
    if (f === now) return f;
    now = f;
    h.classList.toggle("pn-ts", f > 1);
    if (f > 1) h.style.setProperty("--pn-ts", String(f)); else { h.style.removeProperty("--pn-ts"); h.style.removeProperty("--pn-ts-h"); }
    try { if (W.PNLOG && W.PNLOG.event) W.PNLOG.event("textsize", { f: f }); } catch (e) {}
    return f;
  }
  // Screen px per px of this element. New browsers measure a zoomed element in screen px and say so (currentCSSZoom); old ones measure
  // it in its own px already: then 1.
  function z(el) { return el && el.currentCSSZoom > 0 ? el.currentCSSZoom : 1; }
  PN.textsize = { apply: apply, value: function () { return now; }, z: z, _pick: pick, _set: function (f) { test = f; return apply(); } };
  if (D.body) apply(); else D.addEventListener("DOMContentLoaded", apply);
  D.addEventListener("visibilitychange", function () { if (!D.hidden) apply(); });   // back from the phone's settings
  W.addEventListener("resize", apply);
})();
