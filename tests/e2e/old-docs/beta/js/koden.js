/* PintsNow — KVÄLLSKODEN: my own night as one line of text, to paste in any chat (CONTRACT "v27 MORGONEN EFTER", migration 0053 my_night_code).
   Since 1 Jan 2027 (lane pages, research T18 "Remove or simplify" 2): "Min fredag: 3 ställen · 7 skål · hemma tryggt · pintsnow.com".
   Before: one beer glass for each beer, fire from 5 and a helicopter from 10: that is a drinking score. A number of drinks never leaves the app.
   No place names, no times. The way in: the last page of my morning report (js/morningpaper.js). KODEN.text(d) is pure (tests). */
(function () {
  "use strict";
  var U = window.U, I = window.I18N, A = null, off = false;
  function L(s, e) { return !I || I.lang !== "en" ? s : e; }
  var DAY = [["söndag", "Sunday"], ["måndag", "Monday"], ["tisdag", "Tuesday"], ["onsdag", "Wednesday"], ["torsdag", "Thursday"], ["fredag", "Friday"], ["lördag", "Saturday"]];
  function text(d) {
    d = d || {};
    var t = Date.parse(String(d.evening || "").slice(0, 10) + "T12:00:00Z"), w = isFinite(t) ? DAY[new Date(t).getUTCDay()] : ["kväll", "night"];
    var bars = Math.max(d.bars | 0, 0), sk = d.skal != null ? d.skal | 0 : (d.skal_given | 0) + (d.skal_got | 0), p = [];
    if (bars) p.push(bars + " " + (bars === 1 ? L("ställe", "place") : L("ställen", "places")));
    if (sk) p.push(sk + " " + L("skål", "cheers"));
    if (!d.out && !bars && !(d.drinks | 0)) p.push(L("en lugn kväll hemma", "a calm night at home"));
    else p.push(d.home ? L("hemma tryggt", "home safe") : L("ute med gänget", "out with the gang"));
    return L("Min ", "My ") + L(w[0], w[1]) + ": " + p.join(" · ") + " · pintsnow.com";
  }
  function copyMine() {
    if (!A || !A.LIVE || off) return Promise.resolve(null);
    return A.rpc("my_night_code", { p_last: true }).then(function (r) {
      if (r.error) { if (U.missing(r.error)) off = true; A.toast(L("Texten gick inte att hämta.", "Could not get the text."), { err: true }); return null; }
      var s = text(A.parseData(r.data));
      if (A.copyText) A.copyText(s);
      return s;
    });
  }
  window.KODEN = { text: text, copyMine: copyMine, off: function () { return off; }, init: function (api) { A = api; } };
})();
