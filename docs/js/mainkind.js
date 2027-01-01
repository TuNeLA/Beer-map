/* PintsNow — MAINKIND (lane drinks, 1 Jan 2027; research R6 6C, owner question I-163: few women use the app, some say "we drink cider").
   window.MAINKIND. Each person chooses what the big round button says and logs: ÖL! (default), CIDER!, VIN!, DRINK!, 0,0! or LÄSK!.
   - Same button, same size, same press, same answer (number, "Ångra", pause) as ÖL!. Only the word, the colour and what is logged change.
     Season hats stay on top (js/seasondress.js). Who wins: "Jag kör ikväll" (LÄSK!, js/lask.js) > my button > my beer (js/mybeer.js) >
     the season colour. Nothing chosen = ÖL!, nothing changes.
   - Beer is then the first tile in Annat (js/drinks.js).
   - My beer now is an alcohol-free one (js/mybeer.js, kind "alkfri"): the button keeps its name and colour, and a press logs an
     alcohol-free beer, never a beer with alcohol.
   - 0,0! and LÄSK! are never alcohol (drinks.js soft). First press of the night: the same "Var dricker du?" as ÖL!, and a bar that I pick
     checks me in, so my friends see that I am out. What is in my glass is sent to nobody.
   - Asked once, in a friendly place: a small card in the sheet "Annan dryck" when I logged the same kind 3 times, or a button in the
     toast of the third "Alkoholfri". Else: Inställningar → "Stora knappen". Never a pop-up. The choice stays on this phone (olnu.mainkind).
   Styles: docs/drinks.css. Tests: tests/unit/drinks.test.mjs, tests/e2e/drinks-pw.js. */
(function () {
  "use strict";
  var W = window, D = document, PN = W.PN, U = W.U, I = W.I18N;
  var KEY = "olnu.mainkind", ASK = "olnu.mainkind.asked", WHERE = "olnu.mainkind.where";
  var KINDS = ["ol", "cider", "vin", "drink", "ol0", "lask"], SOFT = { ol0: 1, lask: 1 };
  var WORD = { ol: ["ÖL!", "BEER!"], cider: ["CIDER!", "CIDER!"], vin: ["VIN!", "WINE!"], drink: ["DRINK!", "DRINK!"], ol0: ["0,0!", "0.0!"], lask: ["LÄSK!", "SODA!"] };
  var ARIA = { cider: ["Logga en cider", "Log a cider"], vin: ["Logga ett glas vin", "Log a glass of wine"], drink: ["Logga en drink", "Log a drink"], ol0: ["Logga en alkoholfri öl", "Log an alcohol-free beer"], lask: ["Logga en läsk", "Log a soda"] };
  function L(s, e) { return I.L ? I.L(s, e) : I.lang === "en" ? e : s; }
  function two(m, k) { return L(m[k][0], m[k][1]); }
  function $(id) { return D.getElementById(id); }
  function own() { var k = U.ls.get(KEY, "ol"); return KINDS.indexOf(k) > 0 ? k : "ol"; }   // what I chose
  function driving() { try { return !!(W.SKJUTS && W.SKJUTS.driving && W.SKJUTS.driving()); } catch (e) { return false; } }
  function freeBeer() { try { var b = W.MYBEER && W.MYBEER.current(); return !!(b && b.t === "alkfri"); } catch (e) { return false; } }
  function active() { var k = own(); return k !== "ol" ? k : freeBeer() ? "ol0" : "ol"; }   // what a press logs
  function word(k) { return k === "ol" ? I.t("beer") : two(WORD, k); }
  function clockLeft() { try { return W.EXTRAS._other.left(); } catch (e) { return 0; } }
  // The face of the big button for js/app-beer.js tickCooldown. null = the button is for beer (its own clock, word and "Ångra").
  function face() {
    if (driving() || !W.DRINKS) return null;
    var k = active(); if (k === "ol") return null;
    return { kind: k, word: own() === "ol" ? null : word(k), aria: two(ARIA, k), left: SOFT[k] ? 0 : clockLeft(), undo: W.DRINKS.undoOf("main") };
  }
  // the look: body.mk-on + data-mk on the button (docs/drinks.css)
  function paint() {
    var b = $("btn-beer"); if (!b) return;
    var k = driving() ? "ol" : own(), on = k !== "ol";
    if (D.body.classList.contains("mk-on") === on && (b.getAttribute("data-mk") || "ol") === k) return;
    D.body.classList.toggle("mk-on", on);
    if (on) b.setAttribute("data-mk", k); else b.removeAttribute("data-mk");
    try { PN.tickCooldown(); } catch (e) {}   // the word, its name for screen readers and the clock come with the look ("Jag kör ikväll" on / off)
  }
  function refresh() { paint(); try { PN.tickCooldown(); } catch (e) {} try { W.MYBEER.sync(); W.LASK.sync(); } catch (e) {} try { W.EXTRAS._other.paint(); } catch (e) {} }
  function choose(k) {
    if (KINDS.indexOf(k) < 0) return;
    if (k === "ol") U.ls.del(KEY); else U.ls.set(KEY, k);
    U.ls.set(ASK, "9");   // the card never comes again
    refresh();
  }

  /* ---------- a press ---------- */
  function feel(b) {
    var F = W.FX; try { F.unlock(); if (F.juice) F.juice.press(b); else { F.splash(b); F.vibrate(20); } } catch (e) {}
    setTimeout(function () { try { W.PNDress.hop(); } catch (e) {} }, 120);
  }
  // 0,0! and LÄSK!: no pin comes with them. So the first press of the night asks for the place, as ÖL! does (only when a bar is near).
  function softPress(k) {
    var n = String(+U.next5am()), log = function () { W.DRINKS.soft(k, { via: "main" }); };
    if (PN.myCheckin() || U.ls.get(WHERE, "") === n || navigator.onLine === false || !PN.s.authed) { log(); return; }
    var gp = function () { return PN.getPosition(); };
    (W.FASTPOS && W.FASTPOS.forTap ? W.FASTPOS.forTap(gp) : gp()).then(PN.askWhere).then(function (s) {
      if (!s) { PN.toast(I.t("whereCancel"), { id: "where" }); return; }
      U.ls.set(WHERE, n); log();
      if (s._ciBar) PN.moveCheckin(s._ciBar, false, !!s._ciPick);
    }, log);   // no position: the soda counts all the same
  }
  // Before app-beer.js (capture, like js/lask.js): a press on my button never logs a beer. A press by our own code ("ÖL!" on the group page,
  // "Logga som öl?" of the beer glass) is not trusted = it means a beer, and it goes on to app-beer.js.
  D.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("#btn-beer") : null;
    if (!b || !e.isTrusted || b.disabled || !PN || !PN.LIVE) return;
    var f = face(); if (!f || (PN.beerUndo && PN.beerUndo.state())) return;   // "Ångra" of a beer that I logged in Annat: app-beer.js
    e.stopImmediatePropagation();
    if (f.undo) { W.DRINKS.undo(); return; }
    if (PN.s.busy) return;
    if (f.left > 0) { if (W.WATERGLASS) W.WATERGLASS.answer(f.left); return; }
    feel(b);
    if (SOFT[f.kind]) softPress(f.kind); else W.DRINKS.take(f.kind, { via: "main" });
  }, true);

  /* ---------- the choice ---------- */
  function face6(k, on) {   // a small copy of the real button: the same word and colour
    return PN.el("span", { class: "mk-face", "data-mk": k, "aria-hidden": "true" }, [PN.el("b", { text: word(k) })]);
  }
  function label(k) { return k === "ol" ? L("Öl", "Beer") : W.DRINKS.name(k); }
  function sheet(back) {
    PN.openSheet(L("Stora knappen", "Big button"), function (body) {
      var now = own(), box = PN.el("div", { class: "mk-pick", role: "radiogroup", "aria-label": L("Stora knappen", "Big button") });
      KINDS.forEach(function (k) {
        var b = PN.el("button", { type: "button", role: "radio", class: "mk-o", "data-mkk": k, "aria-checked": String(k === now), "aria-label": label(k) }, [face6(k), PN.el("span", { class: "mk-n", text: label(k) })]);
        b.addEventListener("click", function () {
          choose(k); try { W.FX.vibrate(12); } catch (e) {}
          box.querySelectorAll(".mk-o").forEach(function (x) { x.setAttribute("aria-checked", String(x === b)); });
        });
        box.appendChild(b);
      });
      body.appendChild(PN.el("p", { class: "muted", text: L("Vad dricker du oftast? Knappen säger det, och ett tryck loggar det. Allt annat finns i Annat.", "What do you drink most? The button says it, and one tap logs it. All the rest is in Other.") }));
      body.appendChild(box);
    });
  }
  // the card in the sheet "Annan dryck": shown at most 2 times, only when I logged the same kind 3 times and my button is still ÖL!
  function offer(u, asked, mine) {
    if (mine !== "ol" || (asked | 0) >= 2) return "";
    var k = KINDS.slice(1).filter(function (x) { return (u.c[x] | 0) >= 3; }).sort(function (a, b) { return (u.c[b] | 0) - (u.c[a] | 0); })[0];
    return k || "";
  }
  function asked() { return +U.ls.get(ASK, "0") || 0; }
  function yes(k) { choose(k); PN.toast(L("Klart. Du kan byta i Inställningar.", "Done. You can change it in Settings."), { ms: 4000, ok: true }); }
  // ÖL! and then "Alkoholfri" for the third time (js/drinks.js beerWasFree): a button in that toast. The server takes only 3 beers back in a night.
  function offerFree() {
    if (own() !== "ol" || asked() >= 2 || (W.DRINKS.uses().c.ol0 | 0) < 2) return null;
    U.ls.set(ASK, String(asked() + 1));
    return { label: L("Byt till ", "Change to ") + word("ol0"), fn: function () { yes("ol0"); } };
  }
  function card(u) {
    var k = offer(u, asked(), own()); if (!k) return null;
    U.ls.set(ASK, String(asked() + 1));
    var c = PN.el("div", { class: "mk-card", role: "group" }, [face6(k), PN.el("div", { class: "mk-ct" }, [
      PN.el("b", { text: L("Ska stora knappen säga " + word(k), "Should the big button say " + word(k)).replace(/!$/, "") + "?" }),
      PN.el("small", { text: L("Då loggar du med ett tryck. Öl finns kvar i Annat.", "Then one tap logs it. Beer stays in Other.") })]),
      PN.el("div", { class: "mk-cb" }, [
        PN.el("button", { type: "button", class: "btn btn-small btn-amber mk-yes", text: L("Ja, byt", "Yes, change"), onclick: function () { PN.closeSheet(); yes(k); } }),
        PN.el("button", { type: "button", class: "btn btn-small btn-ghost mk-no", text: L("Nej tack", "No thanks"), onclick: function () { U.ls.set(ASK, "9"); c.remove(); } })])]);
    return c;
  }
  // the tile "Öl" in Annat: a normal beer. My alcohol-free beer steps back first (else the next press would be 0,0 again).
  function beer() { if (freeBeer()) { try { W.MYBEER.clear(); } catch (e) {} } if (PN.logBeer) PN.logBeer(); }

  W.MAINKIND = {
    own: own, active: active, face: face, word: word, choose: choose, open: sheet, card: card, offerFree: offerFree, beer: beer, paint: paint,
    owns: function () { return own() !== "ol"; },   // js/mybeer.js: my beer's name stays off the button
    is: function (k) { return !driving() && own() === k; },   // js/lask.js: the word LÄSK! is mine, do not put ÖL! back
    clock: function () { var f = face(); return !!(f && !SOFT[f.kind]); },   // the big button shows the clock of Annat
    row: function () { return L("Säger ", "Says ") + word(own()); },
    onPoll: paint, _offer: offer
  };
  if (PN) PN.mod("MAINKIND");
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", refresh); else refresh();
  if (PN && PN.idle && PN.idle.every) PN.idle.every(paint, 1000); else setInterval(paint, 1000);   // "Jag kör ikväll" on / off (as js/lask.js)
})();
