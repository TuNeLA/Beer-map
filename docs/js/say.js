/* PintsNow — PN.say: one quiet voice for VoiceOver and TalkBack (research T5-access 3.2, lane offline, 1 Jan 2027).
   Before: #toasts was aria-live="assertive" and each pop-up text had its own role. So every text cut off what the phone was reading,
   some were read twice, and with a sheet open (aria-modal) a text outside the sheet could be silent.
   Now: #toasts itself is silent. This file reads the texts in it and puts the words in ONE line that only the voice sees (index.html):
     #say           waits for its turn (role=status)          #sheet-say       the same, inside the open sheet
     #say-now       interrupts (role=alert)                   #sheet-say-now   the same, inside the open sheet
   Only two things interrupt: an act that failed (class "err") and a text about SOS or an alarm. All else waits.
   The line is emptied first and written a moment later: then the same words twice are read twice. Emoji are not read.
   Nothing here changes what eyes see. Public: PN.say(text, loud), PN.say.words(element), PN.say.loud(element). */
(function () {
  "use strict";
  var W = window, D = document, PN = W.PN = W.PN || {}, GAP = 80, AGAIN = 1500;
  var LOUD = /\bSOS\b|larm\b|larmet|alarm|inte dold|not hidden/i, EMO = null;
  try { EMO = new RegExp("[\\p{Extended_Pictographic}\\u{1F3FB}-\\u{1F3FF}\\u{1F1E6}-\\u{1F1FF}\\u200D\\uFE0F\\u20E3]+", "gu"); } catch (e) {}
  function clean(s) { s = String(s == null ? "" : s); if (EMO) s = s.replace(EMO, " "); return s.replace(/\s+/g, " ").replace(/\s+([.,!?:])/g, "$1").trim(); }
  function box(loud) {
    var sh = D.getElementById("sheet"), inSheet = sh && !sh.hidden;
    return D.getElementById((inSheet ? "sheet-say" : "say") + (loud ? "-now" : "")) || D.getElementById(loud ? "say-now" : "say");
  }
  var last = "", lastAt = 0, next = {}, tm = {};
  function say(text, loud) {
    text = clean(text); if (!text) return;
    var now = Date.now(); if (text === last && now - lastAt < AGAIN) return;   // a text that is drawn again is not news
    last = text; lastAt = now;
    var b = box(loud), k = b && b.id; if (!b) return;
    next[k] = next[k] ? next[k] + " " + text : text;   // two texts in the same moment: both are read
    b.textContent = ""; clearTimeout(tm[k]);
    tm[k] = setTimeout(function () {
      b.textContent = next[k]; next[k] = "";
      tm[k] = setTimeout(function () { b.textContent = ""; }, 15000);   // gone later: a finger never finds an old text
    }, GAP);
  }
  // the words of one pop-up text: its line, then the names of its buttons ("Knapp: Ångra")
  function words(el) {
    if (!el || !el.querySelectorAll) return "";
    var bs = Array.prototype.map.call(el.querySelectorAll("button"), function (b) { return clean(b.getAttribute("aria-label") || b.textContent); }).filter(Boolean);
    var s = el.querySelector("span"), t = clean(s ? s.textContent : el.textContent), en = W.I18N && W.I18N.lang === "en";
    if (!t) return "";
    return bs.length ? t + (/[.!?]$/.test(t) ? " " : ". ") + (en ? (bs.length > 1 ? "Buttons: " : "Button: ") : (bs.length > 1 ? "Knappar: " : "Knapp: ")) + bs.join(", ") : t;
  }
  function loud(el) { return !!(el && el.classList && el.classList.contains("err")) || LOUD.test(el ? el.textContent : ""); }
  say.words = words; say.loud = loud;
  PN.say = say;
  // A text is read when it comes, and again when its words change in place ("Ölen räknas…" becomes the answer: app-beer.js beerSay).
  // Not when only its icon or its button changes.
  function read(el) {
    var s = el.querySelector && el.querySelector("span"), t = clean(s ? s.textContent : el.textContent); if (!t || el.__said === t) return;
    el.__said = t; say(words(el), loud(el));
  }
  function watch() {
    var box = D.getElementById("toasts"); if (!box || !W.MutationObserver) return;
    new W.MutationObserver(function (list) {
      list.forEach(function (m) {
        if (m.target === box) { Array.prototype.forEach.call(m.addedNodes || [], function (n) { if (n.nodeType === 1) { n.__said = ""; read(n); } }); return; }
        var n = m.target; while (n && n.parentNode !== box) n = n.parentNode;
        if (n) read(n);
      });
    }).observe(box, { childList: true, subtree: true, characterData: true });
  }
  if (D.getElementById("toasts")) watch(); else D.addEventListener("DOMContentLoaded", watch);
})();
