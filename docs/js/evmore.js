/* PintsNow — EVMORE (lane bars, 1 Jan 2027): what the event pages lacked, outside js/evsheet.js (that file is at its size limit).
   No window global, no public API (PN.evmore only holds the parts for the tests).
   1. Words: plain Swedish in place of "Tryck [thumb] i krogens ruta", "om 7 dar".
   2. Kinds: karaoke has its own chip and its own picture. Before: karaoke counted as a quiz, and both had a microphone.
   3. The event page gets "Lägg i kalendern": a calendar file made on the phone (PN.barkit.ics). Only for an event of an other day (bars-g, 2 Jan 2027:
      nobody puts a quiz that starts in 18 minutes in a calendar), and the button says what the tap did.
   EVSHEET draws its page again at each change; an observer on the sheet puts the button and the pictures back before the next frame. */
(function () {
  "use strict";
  var W = window, D = document;
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function ico(n) { try { return W.PNI && W.PNI.has(n) ? W.PNI.svg(n, "evs-pi") : ""; } catch (e) { return ""; } }

  // the icon in front of a label is an emoji that the app turns into its own drawing (js/pnicons.js EMOJI): only keys, never shown
  function lead(s) { return String(s || "").split(" ")[0]; }
  var BULB = String.fromCodePoint(0x1F4A1);
  function words(T) {
    var q = -1; if (!T || !T.types || T.types.some(function (t, i) { if (t[0] === "quiz") q = i; return t[0] === "karaoke"; })) return false;
    T.inD = ["om {n} dagar", "in {n} days"];
    T.tvNoPub = ["Ingen har tipsat om en sportkrog här än. Visar en krog matchen på storbild? Öppna krogens kort och svara Ja.", "No pub is marked for sports yet. Do you see a big screen? Open the bar's card and answer Yes."];
    T.noPubAct = ["Ingen sportkrog i närheten än. Visar en krog matchen på storbild? Öppna krogens kort och svara Ja.", "No sports pub nearby yet. Do you see a big screen? Open the bar's card and answer Yes."];
    if (T.show && T.arenaShow) T.arenaShow = T.arenaShow.map(function (t) { return lead(T.show[0]) + " " + t; });   // "Visa arenan" gets the same pin as "Visa på kartan"
    if (q >= 0) {
      var mic = lead(T.types[q][1]);
      T.types[q] = ["quiz", BULB + " Quiz", BULB + " Quiz"];
      T.types.splice(q + 1, 0, ["karaoke", mic + " Karaoke", mic + " Karaoke"]);
    }
    if (T.whatTxt) T.whatTxt.karaoke = ["karaokekvällar", "karaoke nights"];
    return true;
  }

  function find(id) {
    var E = W.EVSHEET, by = function (l) { return (l || []).filter(function (e) { return e && String(e.id) === String(id); })[0]; };
    try { return by(E._cache().rows) || by(E._sq().rows) || by(E._going().friends) || null; } catch (e) { return null; }
  }
  // quiz = a bulb (the same picture as on the bar card), karaoke = the microphone
  function kinds(body) {
    [].forEach.call(body.querySelectorAll("[data-evs] .evs-ic:not([data-kx]), [data-evs] .evs-k:not([data-kx]), .evs-detail .evs-d-ic:not([data-kx])"), function (x) {
      x.setAttribute("data-kx", "1");
      var host = x.closest("[data-evs], .evs-detail"), e = find(host.getAttribute("data-evs") || host.getAttribute("data-evid"));
      if (e && e.kind === "quiz") { var s = ico("bulb"); if (s) x.innerHTML = s; }
    });
  }
  // the same bulb in the card of a bar (the coming release draws tonight's event there with EVSHEET.brief)
  function card(E) {
    if (!E || !E.brief || E.brief._q) return; var b0 = E.brief;
    E.brief = function (id) { var x = b0.call(this, id), e = x && find(id), s = e && e.kind === "quiz" ? ico("bulb") : ""; if (s) x.icon = s; return x; }; E.brief._q = true;
  }
  // tonight is no matter for a calendar: an other date, and not the small hours of this same night (the day changes at 05:00)
  function later(iso, now) {
    var t = Date.parse(iso), n = new Date(now || Date.now()), m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 5); return isFinite(t) && t >= m.getTime();
  }
  function calendar(body) {
    var d = body.querySelector(".evs-detail[data-evid]"), acts = d && d.querySelector(".evs-d-acts:not(.evs-d-invrow)");
    if (!acts || acts.querySelector(".evs-cal")) return;
    var e = find(d.getAttribute("data-evid")); if (!e || e.pending || !later(e.starts_at)) return;
    var b = D.createElement("button"); b.type = "button"; b.className = "btn ds-btn ds-btn-secondary evs-cal";
    b.innerHTML = ico("calendar") + "<span></span>"; b.lastChild.textContent = L("Lägg i kalendern", "Add to calendar");
    b.addEventListener("click", function () {
      var K = W.PN && W.PN.barkit, place = ""; try { place = (e.bar_id && W.BARS.byId(e.bar_id) || {}).name || ""; } catch (x) { place = ""; }
      var ev = {}; for (var k in e) ev[k] = e[k];
      if (place) ev.place = place;   // the whole name in the calendar: nobody has to remember which "La Parma" it was
      if (K && K.saveIcs(ev)) { b.innerHTML = ico("check") + "<span></span>"; b.lastChild.textContent = L("Sparat. Öppna filen.", "Saved. Open the file."); return; }
      b.lastChild.textContent = L("Det gick inte. Försök igen.", "That did not work. Try again.");
    });
    acts.appendChild(b);
  }
  function run() {
    var body = D.getElementById("sheet-body"); if (!body || !body.classList.contains("evs-body")) return;
    kinds(body); calendar(body);
  }
  function start() {
    words(W.EVSHEET && W.EVSHEET.T); card(W.EVSHEET);
    var body = D.getElementById("sheet-body"); if (!body || !W.MutationObserver) return;
    new MutationObserver(run).observe(body, { childList: true, subtree: true });
  }
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start); else start();
  (W.PN = W.PN || {}).evmore = { words: words, find: find, later: later };
  if (W.PN.mod) W.PN.mod("evmore");
})();
