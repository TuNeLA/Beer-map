/* PintsNow — PN.getapp: the app onto the home screen of an iPhone (lane start, 1 Jan 2027; research R11-start 6.1).
   list(o)  = THE steps, for every place: the invite card (js/join.js), the guide (js/install1.js), Inställningar (js/app-settings.js).
      Before: four own copies, and on two of three iPhones they named a button that is not there, because Safari 26 and 27 still write
      "iPhone OS 18" in their name. U.iosDoor() (js/util.js) says where "Dela" is on this phone. Over the steps stands a small drawing of
      Safari's bar with that button in a ring. No arrow that jumps any more: with the bars of today it pointed at the wrong place.
      o.open = "group" | "ev" | "me": the account comes along (the cookie ticket of js/handover.js), so a last row says what to open.
   Loads before js/join.js (that page is built at load), so the four pictures of Safari's own buttons are in this file.
   Styles: getapp.css, rows = .mn-inst-* (pnds.css). Tests: tests/unit/start.test.mjs, tests/e2e/start-pw.js. */
(function () {
  "use strict";
  var W = window, D = document, U = W.U, PN = W.PN = W.PN || {};
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function svg(d) { return '<svg class="pi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; }
  var IC = {   // as Apple draws them
    menu: svg('<path d="M5 7h14M5 12h14M5 17h14"/>'),
    dots: svg('<path d="M5.5 12h.01M12 12h.01M18.5 12h.01" stroke-width="3.4"/>'),
    share: svg('<path d="M12 15V3.5M8 7.5l4-4 4 4M8 10.5H6.5A1.5 1.5 0 0 0 5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7a1.5 1.5 0 0 0-1.5-1.5H16"/>'),
    plussq: svg('<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M12 8.5v7M8.5 12h7"/>'),
    back: svg('<path d="M15 5l-7 7 7 7"/>'), fwd: svg('<path d="M9 5l7 7-7 7"/>'), tabs: svg('<rect x="4" y="8" width="12" height="12" rx="2.5"/><path d="M8 4h9.5A2.5 2.5 0 0 1 20 6.5V16"/>'),
    book: svg('<path d="M12 7c-2-1.5-5-2-8-1.5v12c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-12c-3-.5-6 0-8 1.5zm0 0v12"/>')
  };
  function h(tag, cls, kids, at) {
    var n = D.createElement(tag); if (cls) n.className = cls;
    Object.keys(at || {}).forEach(function (k) { n.setAttribute(k, at[k]); });
    [].concat(kids == null ? [] : kids).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? D.createTextNode(c) : c); });
    return n;
  }
  function pic(name, cls) { var n = h("span", cls, null, { "aria-hidden": "true" }); n.innerHTML = IC[name]; return n; }

  /* ---------- the steps ---------- */
  function rows(door, o) {
    var inMenu = door === "menu" || door === "dots", r = [
      door === "menu" ? [L("Tryck på {menu} till vänster om adressen", "Tap {menu} to the left of the address")] :
      door === "dots" ? [L("Tryck på {dots} till höger om adressen", "Tap {dots} to the right of the address")] :
      door === "top" ? [L("Tryck på {share} Dela vid adressen", "Tap {share} Share next to the address")] : [L("Tryck på {share} Dela nere i mitten", "Tap {share} Share at the bottom")]];
    if (inMenu) { r[0].push(L("Ser du den inte? Tryck på adressen först.", "Can\u2019t see it? Tap the address first.")); r.push([L("Tryck på {share} Dela", "Tap {share} Share")]); }
    r.push([L("Tryck på {plussq} Lägg till på hemskärmen", "Tap {plussq} Add to Home Screen"), door === "share" ? L("Scrolla ner i listan.", "Scroll down the list.") :
      L("Syns den inte? Scrolla ner, eller tryck på den runda pilen.", "Not there? Scroll down, or tap the round arrow.")]);
    r.push([L("Tryck Lägg till", "Tap Add"), L("Låt Öppna som webbapp vara på.", "Keep Open as Web App on.") + (o.open ? "" : " " + L("Öppna sedan PintsNow från hemskärmen.", "Then open PintsNow from the home screen."))]);
    if (o.open) r.push([L("Öppna PintsNow från hemskärmen", "Open PintsNow from the home screen"), (o.open === "group" ? L("Namn och grupp följer med.", "Your name and group come along.") :
      o.open === "ev" ? L("Ditt svar följer med.", "Your answer comes along.") : L("Namn och grupper följer med.", "Your name and groups come along.")) + " " +
      L("Frågar appen efter en kod? Tryck Klistra in.", "Does the app ask for a code? Tap Paste.")]);
    return r;
  }
  // "Tryck på {menu} till vänster om adressen" = the words with a tile that looks like the button of the phone
  function words(text) {
    var b = h("b", "mn-inst-st");
    text.split(/\{(\w+)\}/).forEach(function (x, i) { if (i % 2) b.appendChild(pic(x, "mn-inst-key")); else if (x) b.appendChild(D.createTextNode(x)); });
    return b;
  }
  function row(x, i) { return h("li", "mn-inst-step", [h("span", "mn-inst-n", String(i + 1), { "aria-hidden": "true" }), h("span", "mn-inst-tx", [words(x[0]), x[1] ? h("small", "", x[1]) : null])]); }
  // the bar of Safari: where to look. A drawing, not a button.
  function bar(door) {
    var url = h("span", "ga-url", (W.location && W.location.hostname) || "pintsnow"), ring = function (n) { return pic(n, "ga-ring"); }, f = function (n) { return pic(n, "ga-f"); };
    return h("div", "ga-bar ga-" + door, door === "menu" ? [ring("menu"), url, h("span", "ga-f")] : door === "dots" ? [f("back"), url, ring("dots")] :
      door === "top" ? [h("span", "ga-f"), url, ring("share")] : [f("back"), f("fwd"), ring("share"), f("book"), f("tabs")], { "aria-hidden": "true" });
  }
  function list(o) {
    o = o || {};
    var door = o.door || U.iosDoor(), ol = h("ol", "mn-inst-steps"), box = h("div", "ga", [bar(door), ol], { "data-door": door });
    rows(door, o).forEach(function (x, i) { ol.appendChild(row(x, i)); });
    if (door === "menu" || door === "dots") box.appendChild(h("p", "ga-note", L("Har din Safari en egen Dela-knapp? Börja där.", "Does your Safari have its own Share button? Start there.")));
    return box;
  }

  PN.getapp = { list: list, rows: rows };
})();
