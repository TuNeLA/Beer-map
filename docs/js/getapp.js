/* PintsNow — PN.getapp: the app onto the home screen of an iPhone, and one tap out of Messenger (lane start, 1 Jan 2027; research R11-start 6.1, 6.3).
   1. list(o)  = THE steps, for every place: the invite card (js/join.js), the guide (js/install1.js), Inställningar (js/app-settings.js).
      Before: four own copies, and on two of three iPhones they named a button that is not there, because Safari 26 and 27 still write
      "iPhone OS 18" in their name. U.iosDoor() (js/util.js) says where "Dela" is on this phone. Over the steps stands a small drawing of
      Safari's bar with that button in a ring. No arrow that jumps any more: with the bars of today it pointed at the wrong place.
      o.from = the number of the first row (default 1). o.open = "group" | "ev" | "me": the account comes along (the cookie ticket of js/handover.js), so a last row says what to open.
   2. leave(o) = "Öppna i Safari" inside Messenger, Instagram, Facebook: U.leave() opens the phone's own browser. Meta can block that, and a
      page can not see if it worked. So: still here after WAIT_MS = plan B comes up (the menu of that app, or copy the link). We never say
      that it worked. Snapchat and TikTok have no known way: plan B at once.
      o = { link, app: "Messenger", stay: function () {} }, or make: function () → Promise of the link in place of link, and why: the line under the
      button (release 26: the first tap makes the ticket of the account, the second tap opens Safari). Such a link is a key for 10 minutes: never log it.
   Loads before js/join.js (that page is built at load), so the four pictures of Safari's own buttons are in this file.
   Styles: getapp.css, rows = .mn-inst-* (pnds.css). Tests: tests/unit/start.test.mjs, tests/e2e/start-pw.js. */
(function () {
  "use strict";
  var W = window, D = document, U = W.U, PN = W.PN = W.PN || {}, WAIT_MS = 2500;
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function svg(d) { return '<svg class="pi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; }
  var IC = {   // as Apple draws them
    menu: svg('<path d="M5 7h14M5 12h14M5 17h14"/>'),
    dots: svg('<path d="M5.5 12h.01M12 12h.01M18.5 12h.01" stroke-width="3.4"/>'),
    share: svg('<path d="M12 15V3.5M8 7.5l4-4 4 4M8 10.5H6.5A1.5 1.5 0 0 0 5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7a1.5 1.5 0 0 0-1.5-1.5H16"/>'),
    plussq: svg('<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M12 8.5v7M8.5 12h7"/>'),
    back: svg('<path d="M15 5l-7 7 7 7"/>'), fwd: svg('<path d="M9 5l7 7-7 7"/>'), more: svg('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 10.5l3.5 3.5 3.5-3.5"/>'), tabs: svg('<rect x="4" y="8" width="12" height="12" rx="2.5"/><path d="M8 4h9.5A2.5 2.5 0 0 1 20 6.5V16"/>'),
    book: svg('<path d="M12 7c-2-1.5-5-2-8-1.5v12c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-12c-3-.5-6 0-8 1.5zm0 0v12"/>')
  };
  function h(tag, cls, kids, at) {
    var n = D.createElement(tag); if (cls) n.className = cls;
    Object.keys(at || {}).forEach(function (k) { n.setAttribute(k, at[k]); });
    [].concat(kids == null ? [] : kids).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? D.createTextNode(c) : c); });
    return n;
  }
  function pic(name, cls) { var n = h("span", cls, null, { "aria-hidden": "true" }); n.innerHTML = IC[name]; return n; }

  /* ---------- 1. the steps ---------- */
  function rows(door, o) {
    var inMenu = door === "menu" || door === "dots", r = [
      door === "menu" ? [L("Tryck på {menu} till vänster om adressen", "Tap {menu} to the left of the address")] :
      door === "dots" ? [L("Tryck på {dots} till höger om adressen", "Tap {dots} to the right of the address")] :
      door === "top" ? [L("Tryck på {share} Dela vid adressen", "Tap {share} Share next to the address")] : [L("Tryck på {share} Dela nere i mitten", "Tap {share} Share at the bottom")]];
    if (inMenu) { r[0].push(L("Ser du den inte? Tryck på adressen först.", "Can\u2019t see it? Tap the address first.")); r.push([L("Tryck på {share} Dela", "Tap {share} Share")]); }
    r.push([L("Tryck på {plussq} Lägg till på hemskärmen", "Tap {plussq} Add to Home Screen"), door === "share" ? L("Scrolla ner i listan.", "Scroll down the list.") :
      L("Syns den inte? Scrolla ner, eller tryck på {more}.", "Not there? Scroll down, or tap {more}.")]);
    r.push([L("Tryck Lägg till", "Tap Add"), L("Låt ”Öppna som webbapp” vara på.", "Keep Open as Web App on.") + (o.open ? "" : " " + L("Öppna sedan PintsNow från hemskärmen.", "Then open PintsNow from the home screen."))]);
    if (o.open) r.push([L("Öppna PintsNow från hemskärmen", "Open PintsNow from the home screen"), (o.open === "group" ? L("Namn och grupp följer med.", "Your name and group come along.") :
      o.open === "ev" ? L("Ditt svar följer med.", "Your answer comes along.") : L("Namn och grupper följer med.", "Your name and groups come along.")) + " " +
      L("Frågar appen efter en kod? Tryck Klistra in.", "Does the app ask for a code? Tap Paste.")]);
    return r;
  }
  // "Tryck på {menu} till vänster om adressen" = the words with a tile that looks like the button of the phone. A screen reader hears its name.
  function words(text) {
    var b = h("b", "mn-inst-st"), name = { menu: L("de tre strecken", "the three lines"), dots: L("de tre punkterna", "the three dots") };
    text.split(/\{(\w+)\}/).forEach(function (x, i) {
      if (i % 2) { b.appendChild(pic(x, "mn-inst-key")); if (name[x]) b.appendChild(h("span", "sr-only", name[x])); } else if (x) b.appendChild(D.createTextNode(x));
    });
    return b;
  }
  // the small line: the round arrow is drawn, not described (polish2: "den runda pilen, what is that?")
  function small(text) {
    var s = h("small"), p = text.split("{more}"); s.appendChild(D.createTextNode(p[0]));
    if (p.length > 1) { s.appendChild(pic("more", "ga-k")); s.appendChild(h("span", "sr-only", L("den runda pilen", "the round arrow"))); s.appendChild(D.createTextNode(p[1])); }
    return s;
  }
  function row(x, i) { return h("li", "mn-inst-step", [h("span", "mn-inst-n", String(i + 1), { "aria-hidden": "true" }), h("span", "mn-inst-tx", [words(x[0]), x[1] ? small(x[1]) : null])]); }
  // the bar of Safari: where to look. A drawing, not a button.
  function bar(door) {
    var url = h("span", "ga-url", (W.location && W.location.hostname) || "pintsnow"), ring = function (n) { return pic(n, "ga-ring"); }, f = function (n) { return pic(n, "ga-f"); };
    return h("div", "ga-bar ga-" + door, door === "menu" ? [ring("menu"), url, h("span", "ga-f")] : door === "dots" ? [f("back"), url, ring("dots")] :
      door === "top" ? [h("span", "ga-f"), url, ring("share")] : [f("back"), f("fwd"), ring("share"), f("book"), f("tabs")], { "aria-hidden": "true" });
  }
  // the person was away for 4 s or more (the home screen?) and is in this tab again: say where to go on
  function back(box) {
    var at = 0;
    D.addEventListener("visibilitychange", function see() {
      if (at && !box.isConnected) { D.removeEventListener("visibilitychange", see); return; }   // this list is gone
      if (D.hidden) { at = Date.now(); return; }
      if (!at || Date.now() - at < 4000) return;
      D.removeEventListener("visibilitychange", see);
      box.insertBefore(h("p", "ga-back", L("Ligger den på hemskärmen nu? Öppna den där.", "Is it on your home screen now? Open it there."), { role: "status" }), box.firstChild);
    });
  }
  function list(o) {
    o = o || {};
    var door = o.door || U.iosDoor(), ol = h("ol", "mn-inst-steps"), box = h("div", "ga", [bar(door), ol], { "data-door": door });
    var from = o.from || 1; if (from > 1) ol.setAttribute("start", String(from));   // Inställningar has its own step 1 over this list ("Tryck här först"): the list goes on with 2
    rows(door, o).forEach(function (x, i) { ol.appendChild(row(x, i + from - 1)); });
    back(box);
    if (door === "menu" || door === "dots") box.appendChild(h("p", "ga-note", L("Ser du en Dela-knapp i Safari? Tryck på den först.", "Does your Safari have its own Share button? Start there.")));
    return box;
  }

  /* ---------- 2. out of Messenger ---------- */
  function copyText(t) {
    var old = function () {
      var x = h("textarea", "ga-clip", null, { readonly: "", "aria-hidden": "true" }), ok = false; x.value = t; D.body.appendChild(x);
      try { x.select(); x.setSelectionRange(0, t.length); ok = D.execCommand("copy"); } catch (e) {} x.remove(); return ok;
    };
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(function () { return true; }, old); } catch (e) {}
    return Promise.resolve(old());
  }
  function button(cls, text, fn) { var b = h("button", "btn ds-btn ds-btn-block " + cls, text, { type: "button" }); b.addEventListener("click", fn); return b; }
  function main(b, on) { ["btn-amber", "ds-btn-primary"].forEach(function (c) { b.classList.toggle(c, on); }); b.classList.toggle("ds-btn-secondary", !on); }
  function leave(o) {
    var and = /Android/i.test(navigator.userAgent || ""), br = and ? L("webbläsaren", "your browser") : "Safari", link = o.link || "", can = !!o.make || !!U.leaveUrl(link), t = 0, left = false;
    var st = h("p", "ga-st", null, { role: "status" }), planB = h("div", "ga-b"), cp = null;
    var say = function (x) { st.textContent = x; };
    var go = button("ga-go", and ? L("Öppna i webbläsaren", "Open in your browser") : L("Öppna i Safari", "Open in Safari"), function () {
      if (t) return;
      if (!link) { make(); return; }
      left = false; say(and ? L("Öppnar webbläsaren…", "Opening your browser…") : L("Öppnar Safari…", "Opening Safari…"));
      ["blur", "pagehide"].forEach(function (n) { W.addEventListener(n, off, { once: true }); });
      if (!U.leave(link)) { show(); return; }
      t = setTimeout(function () { t = 0; if (left || D.hidden) again(); else show(); }, WAIT_MS);
    });
    function off() { left = true; }
    // "Öppna i webbläsaren" in the menu of that app opens the address of this page, and the app has taken the invite out of it (js/app-core.js).
    // So it stands there again while this block is on the page. Never a link with a key (make).
    function address(on) { try { if (!o.make) history.replaceState(history.state, "", on ? link : W.location.pathname); } catch (e) {} }
    function make() {
      go.disabled = true; say(L("Ett ögonblick…", "One moment…"));
      Promise.resolve(o.make()).then(function (x) {
        link = x; go.disabled = false; can = !!U.leaveUrl(link); if (!can) { show(); return; }
        say(L("Klart. Tryck en gång till.", "Ready. Tap once more.")); go.textContent = and ? L("Öppna webbläsaren nu", "Open your browser now") : L("Öppna Safari nu", "Open Safari now");
      }, function () { go.disabled = false; say(L("Det gick inte just nu. Försök igen.", "That did not work. Try again.")); });
    }
    function again() { say(""); go.textContent = and ? L("Öppna i webbläsaren igen", "Open in your browser again") : L("Öppna i Safari igen", "Open in Safari again"); }
    function show() {   // plan B, in the same place: the menu of this app, or the link by hand
      clearTimeout(t); t = 0;
      if (!can) say(""); else { again(); say(and ? L("Webbläsaren öppnades inte. Gör så här:", "Your browser did not open. Do this:") : L("Safari öppnades inte. Gör så här:", "Safari did not open. Do this:")); }
      if (planB.firstChild) return;
      if (can) box.querySelector(".ga-why").hidden = true;
      address(true);
      var ol = h("ol", "mn-inst-steps"), here = o.app ? L("Menyn i " + o.app, "The menu in " + o.app) : "";
      [[L("Tryck på {dots} uppe i hörnet", "Tap {dots} in the top corner"), here], [L("Välj Öppna i " + br, "Choose Open in " + br), L("Det kan också stå ”Öppna i webbläsaren”.", "It can also say Open in browser.")]].forEach(function (x, i) { ol.appendChild(row(and ? [x[0], i ? "" : x[1]] : x, i)); });
      cp = button("ga-copy", L("Kopiera länken", "Copy the link"), function () {
        copyText(link).then(function (ok) { said.textContent = ok ? L("Länken är kopierad. Öppna " + br + ", håll fingret på adressfältet och välj Klistra in.", "The link is copied. Open " + br + ", hold the address bar and choose Paste.") :
          L("Det gick inte att kopiera. Använd menyn här ovanför.", "It could not be copied. Use the menu above."); });
      });
      var said = h("p", "ga-said", o.make ? L("Kopiera länken och klistra in den i " + br + ".", "Copy the link and paste it in " + br + ".") : L("Finns det inte i menyn? Kopiera länken i stället.", "Not in the menu? Copy the link instead."), { role: "status" });
      [o.make ? null : ol, said, cp].filter(Boolean).forEach(function (n) { planB.appendChild(n); });
      main(cp, true); main(go, false);
    }
    main(go, true);
    var box = h("div", "ga-out", [can ? go : null, h("p", "ga-why", o.why || L("Där kan du lägga appen på hemskärmen och få notiser.", "There the app can live on your home screen and reach you.")), st, planB]);
    if (!can) { box.querySelector(".ga-why").textContent = L("Öppna länken i " + br + ". Där kan du lägga appen på hemskärmen och få notiser.", "Open the link in " + br + ". There the app can live on your home screen and reach you."); show(); }
    if (o.stay) box.appendChild(button("ds-btn-ghost ga-stay", L("Fortsätt här", "Go on here"), function () { address(false); o.stay(); }));
    if (D.readyState === "complete") address(true); else W.addEventListener("load", function () { setTimeout(function () { if (box.isConnected) address(true); }, 0); }, { once: true });
    return box;
  }

  PN.getapp = { list: list, rows: rows, leave: leave };
})();
