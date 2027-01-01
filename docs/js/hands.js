/* PintsNow — HANDS (lane hands, 1 Jan 2027): how the app sits in the hand. window.HANDS. Styles: hands.css.
   Loads early (after boot.js), so the two classes on <html> are there before the first picture.
   1. The real screen of an iPhone (research R12-design 6.1). iPhone, app on the Home Screen, portrait: iOS gives the page the height
      of the screen minus the status bar (WebKit bug 313800; on a 13 Pro Max 879 of 926 px). The missing 47 px lie at the bottom, and
      our dock adds 34 px for the home bar on top of them: ÖL! stood 96 px up. That empty band is already the room for the home bar,
      so --sab is 0 while it is there (html.ios-short). Safari with its bars, iPad, Android and landscape never match. When Apple
      repairs the bug, the page is as high as the screen and the class goes by itself.
      Off: localStorage olnu.iosfit = "0" (the row "Använd hela skärmen" in Inställningar › Om appen; only a phone with the bug has it).
   2. Left hand (research T1-buttons 18): localStorage olnu.lh = "1" → html.pn-lh: the column of round buttons, 3D and Hitta mig
      stand at the left edge. The dock does not turn (ÖL! is in the middle, Grupper is at the left already). The switch is in
      Inställningar. */
(function () {
  "use strict";
  var W = window, D = document, R = D.documentElement, FIT = "olnu.iosfit", LH = "olnu.lh";
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }

  /* ---------- 1. the real screen of an iPhone ---------- */
  // sh = height of the screen, end = where a thing with bottom:0 ends. The status bar is 44 to 62 px high on the phones with a home bar.
  function iosShort(sh, end, home, portrait) { var gap = sh - end; return !!(home && portrait && gap >= 40 && gap <= 70); }
  function typing() { var a = D.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); }
  function pageEnd() { var k = D.querySelector(".dock"), b = k && k.getClientRects().length ? k.getBoundingClientRect().bottom : 0; return Math.round(b || R.clientHeight || W.innerHeight); }
  function homeApp() { var n = W.navigator; return /iPhone|iPod/.test(n.userAgent || "") && n.standalone === true; }
  function hasBug() { return homeApp() && iosShort(W.screen.height, pageEnd(), true, W.innerHeight > W.innerWidth); }
  function fit() {
    var was = R.classList.contains("ios-short");
    if (homeApp() && typing()) return was;   // the keyboard changes the height: keep what we had
    var on = ls(FIT) !== "0" && hasBug();
    if (on !== was) R.classList.toggle("ios-short", on);
    return on;
  }
  var tFit = 0;
  function soon() { clearTimeout(tFit); tFit = setTimeout(fit, 300); }

  /* ---------- 2. left hand ---------- */
  function left() { return ls(LH) === "1"; }
  function paint() { R.classList.toggle("pn-lh", left()); }
  function again() { try { W.dispatchEvent(new Event("resize")); } catch (e) {} }   // everything that measures the buttons measures again

  /* ---------- the switches in Inställningar ---------- */
  function row(cls, icon, title, sub, on, flip) {   // the same row as in Lager (js/pnui.js swRow)
    var b = D.createElement("button"), P = W.PNI; b.type = "button"; b.className = "ds-row pn-row hd-row " + cls; b.setAttribute("role", "switch");
    b.innerHTML = '<span class="ds-row-i" aria-hidden="true">' + (P && P.has && P.has(icon) ? P.svg(icon) : "") + '</span><span class="ds-row-t"><span></span><small></small></span><span class="switch" aria-hidden="true"></span>';
    b.querySelector(".ds-row-t > span").textContent = title; b.querySelector("small").textContent = sub;
    var show = function () { b.setAttribute("aria-checked", String(on())); b.lastChild.setAttribute("aria-checked", String(on())); };
    b.addEventListener("click", function () { flip(!on()); show(); });
    show(); return b;
  }
  function rows(body) {
    var hub = body && body.querySelector(".set-hub"), om = body && body.querySelector('.set-page[data-pg="om"] .ds-list');
    if (hub && !hub.querySelector(".hd-lh")) hub.insertBefore(row("hd-lh", "hand", L("Knappar till vänster", "Buttons on the left"), L("Bra i vänster hand", "Good in the left hand"), left,
      function (v) { ls(LH, v ? "1" : null); paint(); again(); }), hub.querySelector(".set-r-bjud"));
    if (om && !om.querySelector(".hd-fit") && hasBug()) om.appendChild(row("hd-fit", "phone", L("Använd hela skärmen", "Use the whole screen"), L("ÖL!-knappen står längre ner", "The ÖL! button stands lower"), function () { return ls(FIT) !== "0"; },
      function (v) { ls(FIT, v ? null : "0"); fit(); again(); }));
  }

  paint(); fit();
  ["pageshow", "resize", "orientationchange", "focusout"].forEach(function (n) { W.addEventListener(n, soon); });
  D.addEventListener("visibilitychange", function () { if (!D.hidden) soon(); });

  W.HANDS = { iosShort: iosShort, fit: fit, hasBug: hasBug, left: left,
    settingsSheet: function (stage) { setTimeout(function () { rows(stage && stage.parentNode); }, 0); } };   // the hook runs before the rows are on the page
  if (W.PN) PN.mod("HANDS");
})();
