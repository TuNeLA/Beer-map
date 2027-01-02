/* PintsNow — MAINKIND (lane drinks, 1 Jan 2027; research R6 6C, owner question I-163: few women use the app, some say "we drink cider").
   window.MAINKIND. Each person chooses what the big round button says and logs: ÖL! (default), CIDER!, VIN!, DRINK!, 0,0! or LÄSK!.
   - Same button, same size, same press, same answer (number, "Ångra", pause) as ÖL!. Only the word, the colour and what is logged change.
     Season hats stay on top (js/seasondress.js). Who wins: "Jag kör ikväll" (LÄSK!, js/lask.js) > my button > my beer (js/mybeer.js) >
     the season colour. Nothing chosen = ÖL!, nothing changes.
   - Beer is then the first tile in Annat (js/drinks.js).
   - My beer now is an alcohol-free one (js/mybeer.js, kind "alkfri"): the button keeps its name and colour, and a press logs an
     alcohol-free beer, never a beer with alcohol.
   - 0,0! and LÄSK! are never alcohol (drinks.js soft) and only I see them. Friends saw nobody on the map, so the one who does not drink was
     invisible (reader drinks-c, 2 Jan 2027). Now the first press of an evening out asks ONE time: "Visa att du är ute?". Yes = a press also
     checks me in at my bar, as ÖL! does; nobody sees what I drink. No (or no answer) = nothing is read and nothing is sent, as before.
     The switch stands in the sheet "Stora knappen". The server has no pin without a drink away from a bar (SQL idea: lane DONE file).
   - Asked at most 2 times: one line with a button, after I logged the same kind 3 times and when the map is free, or a button in the
     toast of the third "Alkoholfri". Else: Inställningar → "Stora knappen". The choice stays on this phone (olnu.mainkind).
   Styles: docs/drinks.css. Tests: tests/unit/drinks.test.mjs, tests/e2e/drinks-pw.js. */
(function () {
  "use strict";
  var W = window, D = document, PN = W.PN, U = W.U, I = W.I18N;
  var KEY = "olnu.mainkind", ASK = "olnu.mainkind.asked";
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
    if (look()) try { PN.tickCooldown(); } catch (e) {}   // the word, its name for screen readers and the clock come with the look ("Jag kör ikväll" on / off)
  }
  function look() {   // true = it changed. js/app-beer.js tickCooldown asks each time: at the end of the pause my own colour comes back
    var b = $("btn-beer"); if (!b) return false;
    var k = driving() ? "ol" : own(), on = k !== "ol"; if (on && !SOFT[k] && clockLeft() > 0) k = poured() || k;
    if (D.body.classList.contains("mk-on") === on && (b.getAttribute("data-mk") || "ol") === k) return false;
    D.body.classList.toggle("mk-on", on);
    if (on) b.setAttribute("data-mk", k); else b.removeAttribute("data-mk");
    return true;
  }
  // The glass of the pause keeps the colour of the drink that started it (reader drinks-d: I chose VIN! and my cider turned into wine). js/drinks.js start() writes it
  function poured() { var p = U.ls.get("olnu.otherCdKind", ""); return !p ? "" : p === "cider" || p === "vin" ? p : "drink"; }
  function refresh() { paint(); try { PN.tickCooldown(); } catch (e) {} try { W.MYBEER.sync(); W.LASK.sync(); } catch (e) {} try { W.EXTRAS._other.paint(); } catch (e) {} }
  function choose(k) {
    if (KINDS.indexOf(k) < 0) return;
    if (k === "ol") U.ls.del(KEY); else U.ls.set(KEY, k);
    U.ls.set(ASK, "9");   // the question never comes again
    refresh();
  }

  /* ---------- a press ---------- */
  function feel(b) {
    var F = W.FX; try { F.unlock(); if (F.juice) F.juice.press(b); else { F.splash(b); F.vibrate(20); } } catch (e) {}
    setTimeout(function () { try { W.PNDress.hop(); } catch (e) {} }, 120);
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
    if (SOFT[f.kind]) { if (W.DRINKS.soft(f.kind, { via: "main" })) out(); } else W.DRINKS.take(f.kind, { via: "main" });   // 0,0! and LÄSK!: no place, no pin, until I say that friends may see me
  }, true);

  /* ---------- "Visa att du är ute?": 0,0! and LÄSK! can put me at my bar, without a drink ---------- */
  var OUT = "olnu.mainkind.out", NOBAR = "olnu.mainkind.nobar";   // OUT: "1" yes, "0" no, "" not asked. NOBAR: until when "Var dricker du?" does not come again
  function ghost() { try { return !!W.EXTRAS.ghostOn(); } catch (e) { return false; } }
  function atHome() { var l = PN.s.lastLoc; try { return !!(l && W.PRIVACY && W.PRIVACY.inHome(l.lat, l.lng)); } catch (e) { return false; } }
  function showsOut() { return U.ls.get(OUT, "") === "1"; }
  function out() {
    var v = U.ls.get(OUT, ""), h = new Date().getHours();
    if (v === "0" || ghost() || PN.myCheckin()) return;   // checked in already = my friends see me
    if (v === "1") { here(false); return; }
    if ((h >= 5 && h < 15) || atHome()) return;   // a 0,0 at lunch or on my sofa is not an evening out: ask another time
    var ask = { key: "mk-out", prio: "mine", wait: 60000, ms: 4000, what: "0,0 out?", show: function () { var s = $("sheet"); if (s && !s.hidden) return false; question(); } };
    setTimeout(function () { if (PN.popq) PN.popq.offer(ask); else ask.show(); }, PN.popq ? 800 : 5200);   // one box at a time: the line "Alkoholfri öl loggad · Ångra" goes first (800 ms: it is drawn, so the gate sees it)
  }
  // the place is read only now. told = I have just said yes, so the answer says what friends see
  function here(told) {
    var F = W.FASTPOS, gp = function () { return PN.getPosition(); }, now = Date.now();
    PN.whereWords = [L("Var är du?", "Where are you?"), L("Välj krogen. Dina vänner ser att du är där.", "Pick the bar. Your friends see that you are there.")];
    (F && F.forTap ? F.forTap(gp) : gp()).then(function (pos) { return PN.askWhere(pos, +U.ls.get(NOBAR, "0") > now); }).then(function (s) {
      PN.whereWords = null;
      if (s && s._ciBar) { PN.moveCheckin(s._ciBar, false, true); if (told) PN.toast(L("Nu ser dina vänner att du är på ", "Now your friends see that you are at ") + s._ciBar.name + ".", { ms: 5000, ok: true }); return; }
      U.ls.set(NOBAR, String(now + 3 * 3600e3));
      if (told) PN.toast(L("Klart. Nästa gång du är på en krog ser dina vänner det.", "Done. Next time you are at a bar your friends will see it."), { ms: 5000, ok: true });
    }, function () { PN.whereWords = null; if (told) PN.toast(L("Klart. Det syns när telefonen hittar dig.", "Done. It shows when the phone finds you."), { ms: 5000 }); });
  }
  function question() {
    PN.openSheet(L("Visa att du är ute?", "Show that you are out?"), function (body) {
      body.appendChild(PN.el("p", { class: "mk-outp", text: L("Dina vänner ser vilken krog du är på, som när du checkar in. De ser inte vad du dricker.", "Your friends see which bar you are at, as when you check in. They do not see what you drink.") }));
      body.appendChild(PN.el("div", { class: "mk-outb" }, [
        PN.el("button", { type: "button", class: "btn btn-amber btn-block mk-out-y", text: L("Ja, visa mig", "Yes, show me"), onclick: function () { U.ls.set(OUT, "1"); PN.closeSheet(); setTimeout(function () { here(true); }, 350); } }),
        PN.el("button", { type: "button", class: "btn btn-ghost btn-block mk-out-n", text: L("Nej, bara jag ser det", "No, only I see it"), onclick: function () { U.ls.set(OUT, "0"); PN.closeSheet(); } })]));
      body.appendChild(PN.el("p", { class: "muted", text: L("Du kan ändra dig i Inställningar, under Stora knappen.", "You can change it in Settings, under Big button.") }));
    });
  }
  // the switch in the sheet "Stora knappen": only for the buttons without alcohol
  function outRow() {
    var sw = PN.el("span", { class: "switch", "aria-hidden": "true" }), b = PN.el("button", { type: "button", role: "switch", class: "ds-row pn-row mk-out" }, [PN.el("span", { class: "ds-row-t" }, [
      PN.el("span", { text: L("Visa att jag är ute", "Show that I am out") }), PN.el("small", { text: L("Vännerna ser din krog, inte vad du dricker.", "Friends see your bar, not what you drink.") })]), sw]);
    function look() { var on = showsOut(); b.setAttribute("aria-checked", String(on)); sw.setAttribute("aria-checked", String(on)); b.hidden = !SOFT[own()]; }
    b.addEventListener("click", function () { U.ls.set(OUT, showsOut() ? "0" : "1"); look(); });
    b.look = look; look(); return b;
  }

  /* ---------- the choice ---------- */
  function face6(k, on) {   // a small copy of the real button: the same word and colour
    return PN.el("span", { class: "mk-face", "data-mk": k, "aria-hidden": "true" }, [PN.el("b", { text: word(k) })]);
  }
  function label(k) { return k === "ol" ? L("Öl", "Beer") : W.DRINKS.name(k); }
  function sheet(back) {
    PN.openSheet(L("Stora knappen", "Big button"), function (body) {
      var now = own(), sw = outRow(), box = PN.el("div", { class: "mk-pick", role: "radiogroup", "aria-label": L("Stora knappen", "Big button") });
      KINDS.forEach(function (k) {
        var b = PN.el("button", { type: "button", role: "radio", class: "mk-o", "data-mkk": k, "aria-checked": String(k === now), "aria-label": label(k) }, [face6(k), PN.el("span", { class: "mk-n", text: label(k) })]);
        b.addEventListener("click", function () {
          choose(k); sw.look(); try { W.FX.vibrate(12); } catch (e) {}
          box.querySelectorAll(".mk-o").forEach(function (x) { x.setAttribute("aria-checked", String(x === b)); });
        });
        box.appendChild(b);
      });
      body.appendChild(PN.el("p", { class: "muted", text: L("Vad dricker du oftast? Knappen visar det, och ett tryck loggar det. Allt annat finns under Annat.", "What do you drink most? The button shows it, and one tap logs it. All the rest is under Other.") }));
      body.appendChild(box);
      body.appendChild(PN.el("div", { class: "ds-list mk-outl" }, [sw]));
      body.appendChild(PN.el("p", { class: "muted mk-foot", text: L("0,0! och LÄSK! räknas aldrig som alkohol. Bara du ser vad du har loggat.", "0.0! and SODA! never count as alcohol. Only you see what you logged.") }));
    });
  }
  // which word I am asked about: at most 2 times, only when I logged the same kind 3 times and my button is still ÖL!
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
  // One line with a button, after the drink is logged, when the map is free (js/popq.js). Before: a card in the sheet "Annan dryck". It pushed all tiles 140 px up, just
  // when the finger came down (reader drinks-e). Called by js/drinks.js when a drink of Annat is sent.
  function line() {
    var k = offer(W.DRINKS.uses(), asked(), own()), text; if (!k || !PN.popq) return;
    text = L("Ska den stora knappen säga " + word(k), "Should the big button say " + word(k)).replace(/!$/, "") + "?";
    PN.popq.offer({ key: "mk-offer", prio: "social", wait: 10 * 60000, ms: 9000, what: text, show: function () {
      if (own() !== "ol") return false;
      U.ls.set(ASK, String(asked() + 1));
      return PN.toast(text, { id: "mk-offer", ms: 9000, action: { label: L("Ja, byt", "Yes, change"), fn: function () { yes(k); } } });
    } });
  }
  // the tile "Öl" in Annat: a normal beer. My alcohol-free beer steps back first (else the next press would be 0,0 again).
  function beer() { if (freeBeer()) { try { W.MYBEER.clear(); } catch (e) {} } if (PN.logBeer) PN.logBeer(); }

  W.MAINKIND = {
    own: own, active: active, face: face, word: word, choose: choose, open: sheet, line: line, offerFree: offerFree, beer: beer, paint: paint, look: look,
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
