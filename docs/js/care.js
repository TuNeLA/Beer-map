/* PintsNow — PN.care (lane home, 1 January 2027; research R8 6.E): "Går hen att väcka?" comes first in Kompisvakt.
   Before: the help for a friend at 10+ said "ta ett snack, bjud på vatten". Nothing said what to do when a friend cannot be woken.
   Every official advice starts there. Works with no network (the texts are in this file). No motion, no joke, no dialect, no emoji.

   THE SOURCES. Only advice that an official Swedish page gives. The pages were opened and read on 1 January 2027 by research agent R8
   (pintsnow-ops/research/night-1jan/R8-home.md, part 4.3 and part 9). A second check by search was not possible that night.
     [1] 1177, Förgiftning, 30 Sep 2024      https://www.1177.se/Dalarna/olyckor--skador/akuta-rad---forsta-hjalpen/forgiftning/
     [2] UMO (the regions), 28 May 2024      https://www.umo.se/tobak-alkohol-droger/alkohol/vad-hander-nar-man-blir-full/
     [3] 1177, Nedkylning                    https://www.1177.se/Vastra-Gotaland/olyckor--skador/akuta-rad---forsta-hjalpen/sa-gor-du-vid-nedkylning/
     [7] SOS Alarm, when to call 112, 21 Apr 2026   https://www.sosalarm.se/en/our-important-mission/frequently-asked-questions-and-answers/for-private-individuals/when-should-i-call-112/
   Each line below has its source behind it. LEFT OUT, because R8 had only a foreign source for it, or it was not clear which page said it: food, water
   in small sips, "lay them on the side", "keep them warm, under and over", "do not make them vomit". A nurse or a doctor must read this card; they can
   add those lines. CHECKED = the day the sources were read: tests/unit/home-care.test.mjs warns after 12 months and fails after 18.
   PN.care = { sheet(m, o) = Kompisvakt, into(body), short(), dizzy(), CHECKED, LINES }. Styles: alarm.css (prefix ca-). */
(function () {
  "use strict";
  var W = window, D = document, PN = W.PN = W.PN || {};
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function el(tag, cls, text) { var e = D.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function ic(n) { try { return W.PNI.svg(n, ""); } catch (e) { return ""; } }
  var LINES = {
    q: ["Går {n} att väcka? Andas {n} normalt?", "Can they be woken, and is the breathing normal?"],                          // [1] [2]
    yes: ["Ja", "Yes"], no: ["Nej, eller jag är osäker", "No, or I am not sure"],
    call: ["Ring 112 nu", "Call 112 now"],                                                                                         // [1] [2]
    stay: ["Stanna hos {n}.", "Stay with them."],                                                                             // [1] [2]
    say: ["Säg var ni är: ", "Say where you are: "],
    alone: ["Lämna inte {n} ensam.", "Do not leave them alone."],                                                                  // [1] [2]
    warm: ["Ta med {n} in i värmen.", "Take them inside, into the warmth."],                                                       // [3] alcohol makes the body lose heat
    worse: ["Går {n} inte att väcka, eller är {n} frusen och förvirrad? Ring 112.", "Can they not be woken, or are they cold and confused? Call 112."],   // [2] [3]
    unsure: ["Inte akut men orolig? ", "Not urgent, but worried? "], care: ["Ring 1177", "Call 1177"],                                                            // [1] [7]
    poison: ["Förgiftning, inte akut: ", "Poisoning, not urgent: "]                                                                 // [1] Giftinformationscentralen
  };
  function T(k, nm) { return L(LINES[k][0], LINES[k][1]).replace(/\{n\}/g, nm || "hen"); }   // nm = the friend's name when we know it
  function line(icon, text, cls) { var p = el("p", "ca-l" + (cls ? " " + cls : "")), i = el("span", "ca-i"); i.setAttribute("aria-hidden", "true"); i.innerHTML = ic(icon); p.appendChild(i); p.appendChild(el("span", "", text)); return p; }
  function num(k, label, tel) { var p = el("p", "ca-un", T(k)), a = el("a", "ca-t", label); a.href = "tel:" + tel; p.appendChild(a); return p; }
  function numbers(box) {   // one tap: nobody types a number at night
    var n = el("div", "ca-nums"); n.appendChild(num("unsure", T("care"), "1177")); n.appendChild(num("poison", "010-456 67 00", "0104566700")); box.appendChild(n);
  }
  // For the 112 call: only MY own place now (I stand beside the friend), at most 5 min old and 100 m or better. Never the friend's old pin.
  function mine() {
    var F = W.FASTPOS && W.FASTPOS.last, c = F && F.pos && F.pos.coords; if (!c || Date.now() - F.at > 5 * 60e3 || !(c.accuracy <= 100)) return "";
    var w = ""; try { w = PN.sos.words(c.latitude, c.longitude); } catch (e) {}
    return (w ? w + ". " : "") + c.latitude.toFixed(5) + ", " + c.longitude.toFixed(5);
  }
  function log(a) { try { W.PNLOG.event("care", { act: a }); } catch (e) {} }   // the answer only: no name, no number
  function call112(cls) { var a = el("a", cls); a.href = "tel:112"; var i = el("span", "ca-i"); i.setAttribute("aria-hidden", "true"); i.innerHTML = ic("phone"); a.appendChild(i); a.appendChild(el("b", "", T("call"))); return a; }
  // One question, two big buttons. The first thing that the eye meets.
  function into(body, nm) {
    var box = el("section", "ca"), ans = el("div", "ca-a"); ans.setAttribute("aria-live", "assertive");
    box.appendChild(el("h3", "ca-q", T("q", nm)));
    var two = el("div", "ca-two"), yes = el("button", "ca-b", T("yes")), no = el("button", "ca-b ca-no", T("no"));
    [yes, no].forEach(function (b) { b.type = "button"; b.setAttribute("aria-pressed", "false"); two.appendChild(b); });
    box.appendChild(two); box.appendChild(ans); numbers(box);
    function pick(b) { [yes, no].forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); ans.textContent = ""; box.classList.toggle("ca-bad", b === no); }
    no.addEventListener("click", function () {
      pick(no); log("no"); ans.appendChild(call112("ca-112")); ans.appendChild(line("user", T("stay", nm)));
      var w = mine(); if (w) ans.appendChild(line("pin", T("say") + w));
    });
    yes.addEventListener("click", function () {
      pick(yes); log("yes");
      ans.appendChild(line("user", T("alone", nm))); ans.appendChild(line("home", T("warm", nm))); ans.appendChild(line("warn", T("worse", nm), "ca-red"));
    });
    body.appendChild(box);
    return box;
  }
  /* Kompisvakt (after.js openMedSheet, and again after "Jag kollar": the question is for the moment when I stand beside the friend).
     m = the friend's pin. o = { A, claim(m), mine: I said that I check }. Plain facts, no joke line, no clink. */
  function sheet(m, o) {
    var A = o.A, nm = m.friend_name || L("din kompis", "your friend"), n = W.U.drinks(m), w = "", since = "", where;
    if (m.precise !== false) try { w = PN.where.of(+m.lat, +m.lng).near; } catch (e) {}
    // The pin has one time: the FIRST drink of the night (beers.created_at). "Sist ... kl 19:10" read as "nothing for six hours, she is fine".
    // js/sincewhen.js: "ute sedan 19:10", or "här sedan 21:35" when we know it. A rough pin has no place in words here: then only "ute sedan"
    try { since = PN.since.line(w ? m : Object.assign({}, m, { friend_name: "", precise: true })); } catch (e) {}
    where = [w ? L("pinnen står ", "the pin is ") + w : "", since].filter(Boolean).join(", ");
    A.openSheet(L("Kompisvakt: ", "Buddy check: ") + nm, function (body) {
      if (o.mine) body.appendChild(line("check", L("Gruppen vet att du kollar till " + nm + ".", "Your group knows that you check on " + nm + "."), "ca-ok"));
      into(body, nm);
      body.appendChild(el("p", "af-lead ca-lead", nm + L(" har loggat " + n + " drycker.", " has logged " + n + " drinks.") + (where ? " " + where.charAt(0).toUpperCase() + where.slice(1) + "." : "")));
      var acts = el("div", "ca-acts");
      if (!o.mine) {
        var go = A.btn(L("Jag kollar till ", "I check on ") + nm, "btn-amber btn-block", function () { A.closeSheet(); o.claim(m); }); acts.appendChild(go);
        acts.appendChild(el("p", "ca-un", L("Gruppen får veta att du kollar.", "Your group is told that you check.")));
      }
      acts.appendChild(A.btn(L("Visa på kartan", "Show on the map"), "btn-block", function () { A.closeSheet(); A.flyTo(m.lat, m.lng, 17, m.id); }));
      body.appendChild(acts);
      if (W.EXTRAS && W.EXTRAS.taxiHTML) { var tx = el("div", "af-med-taxi"); tx.innerHTML = W.EXTRAS.taxiHTML("btn btn-small taxi-btn"); body.appendChild(tx); }   // P-19: outline, one filled button
    });
  }
  // The group's mood round (crew.js), when a friend feels dizzy: the same advice in two lines.
  function short() {
    var b = el("div", "ca ca-s"); b.appendChild(line("user", T("alone"))); b.appendChild(line("warn", T("worse"), "ca-red")); b.appendChild(call112("ca-b ca-no")); return b;
  }
  // "Snurrigt" in the group's mood round (crew.js): tips for me. No food, no water by the clock, no fresh air (see the sources above).
  function dizzy() {
    return [L("Sätt dig inne i värmen, där någon ser dig.", "Sit inside where it is warm and somebody sees you."),                 // [3]
      L("Säg till en kompis att du mår dåligt.", "Tell a friend that you feel bad."),
      L("Ta taxi hem. Gå inte ensam.", "Take a taxi home. Do not walk alone."),
      L("Blir det värre? Ring 112. Inte akut men orolig? Ring 1177.", "Does it get worse? Call 112. Not urgent, but worried? Call 1177.")];                       // [1] [7]
  }
  PN.care = { sheet: sheet, into: into, short: short, dizzy: dizzy, LINES: LINES, CHECKED: "2027-01-01" };
})();
