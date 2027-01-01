/* PintsNow — HANDS (lane hands, 1 Jan 2027): how the app sits in the hand. window.HANDS. Styles: hands.css.
   Loads early (after boot.js), so the two classes on <html> are there before the first picture.
   1. The real screen of an iPhone (research R12-design 6.1). iPhone, app on the Home Screen, portrait: iOS gives the page the height
      of the screen minus the status bar (WebKit bug 313800; on a 13 Pro Max 879 of 926 px). The missing 47 px lie at the bottom, and
      our dock adds 34 px for the home bar on top of them: ÖL! stood 96 px up. That empty band is already the room for the home bar,
      so --sab is 0 while it is there (html.ios-short). Safari with its bars, iPad, Android and landscape never match. When Apple
      repairs the bug, the page is as high as the screen and the class goes by itself.
      Off: localStorage olnu.iosfit = "0".
   2. Left hand (research T1-buttons 18): localStorage olnu.lh = "1" → html.pn-lh: the column of round buttons, 3D and Hitta mig
      stand at the left edge. The dock does not turn (ÖL! is in the middle, Grupper is at the left already).
      To try it: open the app with ?hand=left (back: ?hand=right).
   3. No dead grey button (research T1-buttons 15): needs() = grey but alive, say() = one line over the button,
      askYear() = "Välj vilket år du är född." under the field. */
(function () {
  "use strict";
  var W = window, D = document, R = D.documentElement, FIT = "olnu.iosfit", LH = "olnu.lh";
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }

  /* ---------- 1. the real screen of an iPhone ---------- */
  // sh = height of the screen, end = where a thing with bottom:0 ends. The status bar is 44 to 62 px high on the phones with a home bar.
  function iosShort(sh, end, home, portrait) { var gap = sh - end; return !!(home && portrait && gap >= 40 && gap <= 70); }
  function typing() { var a = D.activeElement; return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !/^(checkbox|radio|range|button)$/.test(a.type || "") || a.isContentEditable); }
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
  /* lane start (1 Jan 2027, R11-start 6.2): the second half. ios-short only uses the empty band; the map, the sheets and the dock still end 47 px
     too early. Here the page itself asks for the whole glass (hands.css html.ios-full). Then hasBug() is false, ios-short goes, and --sab is 34
     again. Wrong height after 1.5 s = back to ios-short. FIRST RELEASE: ONLY IN THE BETA (only a real phone can prove it). It works on the
     owner's phone? Then take "|| !beta()" away. Off: localStorage olnu.iosfull = "0". */
  function beta() { try { return !!(W.PN_BETA || D.getElementById("olnu-beta")); } catch (e) { return false; } }
  function full() {
    if (!homeApp() || ls("olnu.iosfull") === "0" || !beta()) return false;
    R.classList.add("ios-full");
    setTimeout(function () {
      if (W.innerHeight > W.screen.height + 1 || R.scrollHeight > W.innerHeight + 1) R.classList.remove("ios-full");
      fit(); again();
    }, 1500);
    return true;
  }
  var tFit = 0;
  function soon() { clearTimeout(tFit); tFit = setTimeout(fit, 300); }

  /* ---------- 2. left hand ---------- */
  function left() { return ls(LH) === "1"; }
  function paint() { R.classList.toggle("pn-lh", left()); }
  function again() { try { W.dispatchEvent(new Event("resize")); } catch (e) {} }   // everything that measures the buttons measures again

  /* ---------- 3. a button that can not work yet is grey, but alive ---------- */
  // needs(button, ready): the look follows ready(); the tap still comes, and the click handler says what is missing. Gives back the painter.
  function needs(go, ready) {
    function paint() { var on = !!ready(); go.setAttribute("aria-disabled", String(!on)); if (on && go.__hdSay) { go.__hdSay.remove(); go.__hdSay = null; } }
    go.classList.add("hd-need"); paint(); return paint;
  }
  function say(go, text) {   // one line right over the grey button. It goes when the button is ready.
    var p = go.__hdSay || (go.__hdSay = D.createElement("p")); p.className = "hd-say hd-over"; p.setAttribute("role", "status"); p.textContent = text;
    if (go.parentNode) go.parentNode.insertBefore(p, go);
  }
  function needYear(go, cb) { var p = needs(go, function () { return cb.checked; }); cb.addEventListener("change", p); return p; }   // cb = the hidden answer of js/safety.js ageWidget
  // the tap on the grey start button: one line under the field, an amber frame round it. Nothing goes on: 18+ stays closed.
  function askYear(go) {
    var box = go.parentNode && go.parentNode.querySelector(".sf-age"), sel = box && box.querySelector("select"), msg = box && box.querySelector(".sf-age-msg"), bd = box && box.querySelector(".sf-age-bd");
    if (!sel || !msg) return false;
    var at = bd && !bd.hidden ? bd : sel;
    var clear = function () { at.classList.remove("hd-miss"); if (msg.classList.contains("hd-say")) { msg.className = "sf-age-msg"; msg.textContent = ""; } };
    [].forEach.call(box.querySelectorAll(".hd-miss"), function (x) { x.classList.remove("hd-miss"); });
    at.classList.add("hd-miss"); msg.className = "sf-age-msg hd-say";
    msg.textContent = at === bd ? L("Har du fyllt år i år? Tryck Ja eller Nej.", "Answer if you have had your birthday this year.") : L("Välj vilket år du är född.", "Choose the year you were born.");
    sel.addEventListener("change", clear, { once: true, capture: true });   // capture: before safety.js writes its own line
    if (bd) bd.addEventListener("click", clear, { once: true, capture: true });
    try { at.scrollIntoView({ block: "center" }); } catch (e) {}
    return true;
  }

  /* ---------- 4. small helpers of the buttons ---------- */
  // the spoken name of Grupper: app-hud.js gives the first part ("Grupper — 4 vänner ute"), js/inbox.js calls again when the red number changes
  function groupsName(base) {
    var b = D.getElementById("btn-groups"); if (!b) return;
    if (base != null) b.__hdName = base;
    var n = +b.getAttribute("data-ib") || 0, s = (b.__hdName || L("Grupper", "Groups")) + (n ? ", " + (n === 1 ? L("1 nytt i inkorgen", "1 new in the inbox") : n + L(" nya i inkorgen", " new in the inbox")) : "");
    if (b.getAttribute("aria-label") !== s) b.setAttribute("aria-label", s);
  }
  // − and + at the two ends of a slider: one step for each tap (the finger hides the knob, so the exact value is hard to hit)
  function steps(rng, less, more) {
    if (!rng.parentNode || rng.__hdSteps) return; rng.__hdSteps = true;
    [[-1, "−", less], [1, "+", more]].forEach(function (x) {
      var b = D.createElement("button"); b.type = "button"; b.className = "la-b hd-step"; b.textContent = x[1]; b.setAttribute("aria-label", x[2]);
      var paint = function () { b.disabled = x[0] < 0 ? +rng.value <= +rng.min : +rng.value >= +rng.max; };
      b.addEventListener("click", function () { rng.value = String(+rng.value + x[0]); rng.dispatchEvent(new Event("input", { bubbles: true })); if (W.FX && W.FX.feel) W.FX.feel("step"); });
      rng.addEventListener("input", paint); paint();
      rng.parentNode.insertBefore(b, x[0] < 0 ? rng : rng.nextSibling);
    });
  }

  /* ---------- 5. the switches in Inställningar: built, NOT connected ----------
     A new row in Inställningar is a new door, and the door registry (tests/unit/doors.json) takes one only with the owner's yes.
     With his yes: add "hands.js" to hooks.settingsSheet there, and the hook in window.HANDS below: settingsSheet = onSettings. */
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
    if (hub && !hub.querySelector(".hd-lh")) hub.insertBefore(row("hd-lh", "hand", L("Knappar till vänster", "Buttons on the left"), L("För dig som håller mobilen i vänster hand", "For you who hold the phone in the left hand"), left,
      function (v) { ls(LH, v ? "1" : null); paint(); again(); }), hub.querySelector(".set-r-bjud"));
    if (om && !om.querySelector(".hd-fit") && hasBug()) om.appendChild(row("hd-fit", "mobile", L("Använd hela skärmen", "Use the whole screen"), L("ÖL!-knappen sitter längre ner", "The beer button stands lower"), function () { return ls(FIT) !== "0"; },
      function (v) { ls(FIT, v ? null : "0"); fit(); again(); }));
  }

  function onSettings(stage) { setTimeout(function () { rows(stage && stage.parentNode); }, 0); }   // the hook runs before the rows are on the page

  var try1 = /[?&]hand=(left|right)\b/.exec(W.location.search || ""); if (try1) ls(LH, try1[1] === "left" ? "1" : null);
  paint(); full(); fit();
  if (!beta()) D.addEventListener("DOMContentLoaded", full, { once: true });   // #olnu-beta stands in the page after this file
  ["pageshow", "resize", "orientationchange", "focusout"].forEach(function (n) { W.addEventListener(n, soon); });
  D.addEventListener("visibilitychange", function () { if (!D.hidden) soon(); });

  W.HANDS = { iosShort: iosShort, fit: fit, full: full, hasBug: hasBug, left: left, needs: needs, say: say, needYear: needYear, askYear: askYear, groupsName: groupsName, steps: steps,
    onSettings: onSettings };
  if (W.PN) PN.mod("HANDS");
})();
