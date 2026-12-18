/* PintsNow — Imposter: party room screens (PN.partyGames.imposter, lazy; js/party.js loads it with js/party-ui.js).
   Lane b0shell (games Wave B step 0): moved 1:1 out of js/party-ui.js, so the Imposter lane owns one file. p(main, d) = a player
   phone, h(main, d, foot) = the host phone (big screen), opts(box, prefs, n) = lobby settings, start(data, prefs, names) = the
   start data, stop() = timers off on close. K = the room kit of js/party-ui.js (helpers + live getters K.R / K.C / K.A).
   Icons: CSS (gameshell.css [data-gi] / [data-gia]); no emoji in JS strings. */
(function () {
  "use strict";
  var K = null, H, P, act, btn, byK, chipOpt, el, endHostFoot, endPlayer, inPlayers, lookUp, nameButtons, progress, render, rnd, scoreboard, setPref, stLine, textInput, voteReveal, waitScreen, winnerBanner;   // the room kit (make sets it once)

  // lobby settings (party-ui optionsUI) and the start data (party-ui startGame) of this game
  function opts(box, p) {
    var cat = p.cat || "rnd";
    var cats = el("div", { class: "pt-cats" });
    [{ id: "rnd", emo: "", gi: "dice", name: "Slump" }].concat(K.C.cats || []).forEach(function (c) {
      cats.appendChild(btn((c.emo ? c.emo + " " : "") + c.name, "pt-oc" + (cat === c.id ? " on" : ""), function () { setPref("cat", c.id); render(); }, { "aria-pressed": String(cat === c.id), "data-gi": c.gi || null }));
    });
    box.appendChild(el("div", { class: "pt-opt col" }, [el("span", { class: "pt-ol", text: "Kategori" }), cats]));
    box.appendChild(chipOpt("Impostrar", "imp", [1, 2], (p.imp | 0) || 1, function (v) { return v === 2 ? "2 (5+ spelare)" : "1"; }));
    box.appendChild(chipOpt("Varv med ord", "rounds", [1, 2, 3], (p.rounds | 0) || 2));
    box.appendChild(chipOpt("Ledtråd till impostern", "hint", [true, false], p.hint !== false, function (v) { return v ? "På" : "Av"; }));
    box.appendChild(chipOpt("Utslagning (längre spel)", "elim", [false, true], !!p.elim, function (v) { return v ? "På" : "Av"; }));
  }
  function start(data, p, names) {
    var cats = K.C.cats || [], cat = cats.filter(function (c) { return c.id === p.cat; })[0] || rnd(cats);
    data.list = cat.words.slice();
    data.opts.cat = cat.name; data.opts.emo = cat.emo;
    data.opts.imp = (p.imp | 0) === 2 && names.length >= 5 ? 2 : 1;
    data.opts.rounds = (p.rounds | 0) || 2; data.opts.hint = p.hint !== false; data.opts.elim = !!p.elim;
  }
  function impCard(d, compact) {
    var pr = d.priv || {}, pub = d.pub || {}, open = !!K.R.cardOpen;
    var card = el("button", { type: "button", class: "pt-secret" + (open ? " open" : "") + (pr.imp ? " imp" : "") + (compact ? " compact" : ""), "aria-pressed": String(open) });
    card.addEventListener("click", function () { K.R.cardOpen = !K.R.cardOpen; render(); });
    if (!open) {
      card.appendChild(el("span", { class: "pt-sk", "data-gi": "shh", text: "Ditt hemliga kort" }));
      card.appendChild(el("span", { class: "pt-sw2", "data-gi": "tap", text: "Tryck för att visa" }));
      card.appendChild(el("span", { class: "pt-sc", text: (pub.emo || "") + " " + (pub.cat || "") }));
    } else if (pr.imp) {
      card.appendChild(el("span", { class: "pt-sk", "data-gi": "spy" }));
      card.appendChild(el("span", { class: "pt-sw2 big", text: "Du ä IMPOSTERN" }));
      card.appendChild(el("span", { class: "pt-sc", text: "Kategori: " + (pub.emo || "") + " " + (pub.cat || "") }));
      if (pr.hint) card.appendChild(el("span", { class: "pt-hint", text: "Ledtråd: " + pr.hint }));
      if (pr.imp_n > 1) card.appendChild(el("span", { class: "pt-hint", text: "Ni är två impostrar. Vem är den andra?" }));
      if (!compact) card.appendChild(el("span", { class: "pt-sm", text: stLine("impYou", "", "imp") }));
      card.appendChild(el("span", { class: "pt-sm", text: "Tryck för att dölja" }));
    } else {
      card.appendChild(el("span", { class: "pt-sk", text: "Ditt ord" }));
      card.appendChild(el("span", { class: "pt-sw2 big", text: pr.word || "?" }));
      card.appendChild(el("span", { class: "pt-sc", text: "Kategori: " + (pub.emo || "") + " " + (pub.cat || "") }));
      if (!compact) card.appendChild(el("span", { class: "pt-sm", text: stLine("crewYou", "", "crew") }));
      card.appendChild(el("span", { class: "pt-sm", text: "Tryck för att dölja" }));
    }
    return card;
  }
  var game = {
    p: function (main, d) {
      var pub = d.pub || {}, me = d.me, pr = d.priv || {};
      if (d.phase === "guess" && pub.guesser_k === me.k) {
        main.appendChild(el("div", { class: "pt-alarm" }, [el("div", { class: "pt-big-emo", "data-gi": "spy" }), H("AVSLÖJAD!"), P("En chans att stjäla segern: gissa ordet!")]));
        main.appendChild(textInput("guess", 40, "Ordet ä…", function (v) { act("guess", v); }, pr.mine));
        return;
      }
      if (d.phase === "end") {
        endPlayer(main, d, P("Ordet var: " + (pub.word || "?") + " · Impostern: " + (pub.imps || []).map(function (x) { return x.name; }).join(", ")));
        return;
      }
      if (me.status === "out") {
        waitScreen(main, d, "out");
        if (d.phase !== "guessed" && !pr.imp) main.appendChild(impCard(d, true));
        return;
      }
      if (d.phase === "roles") {
        main.appendChild(impCard(d, false));
        var mine = !!pr.mine;
        main.appendChild(btn(mine ? "Klart! Väntar på de andra" : "Jag har sett mitt kort", "pt-go pt-xl" + (mine ? " done" : ""), function () { if (!mine) { K.R.cardOpen = false; act("ready"); } }, { disabled: mine ? true : null, "data-gi": "ok" }));
      } else if (d.phase === "clue") {
        if (pub.turn_k === me.k) {
          main.appendChild(el("div", { class: "pt-myturn" }, [el("div", { class: "pt-big-emo", "data-gi": "mic" }), H(stLine("myTurn", "", "turn" + d.step))]));
          main.appendChild(btn("KLAR", "pt-go pt-xxl", function () { act("done"); }, { "data-gi": "ok" }));
        } else {
          main.appendChild(el("div", { class: "pt-turn" }, [el("span", { "data-gi": "mic", text: "Nu säger" }), el("b", { text: pub.turn_name || "?" }), el("span", { text: "sitt ord" })]));
          main.appendChild(P("Varv " + (pub.clue_round || 1) + " av " + ((pub.cycle | 0) > 1 ? 1 : pub.rounds || 1), "pt-mute"));
        }
        main.appendChild(impCard(d, true));
      } else if (d.phase === "vote") {
        main.appendChild(H(stLine("voteNow", "", "vote" + pub.cycle)));
        main.appendChild(nameButtons(inPlayers(d).filter(function (p) { return !p.is_me; }), pr.mine, function (p) { act("vote", p.k); }));
        main.appendChild(P(pr.mine ? "Röst lagd på " + ((byK(d, pr.mine) || {}).name || "?") + ". Du kan byta tills alla röstat." : "Tryck på den du misstänker.", "pt-mute", pr.mine ? "ok" : null));
        main.appendChild(impCard(d, true));
      } else if (d.phase === "result") {
        lookUp(main, pub.out_k === me.k ? P(K.text.outYou()) : null);
      } else if (d.phase === "guess") {
        lookUp(main, P((pub.guesser_name || "?") + " gissar ordet…", null, "spy", "cross"));
      } else {
        lookUp(main, null);
      }
    },
    h: function (main, d, foot) {
      var pub = d.pub || {};
      var head = el("div", { class: "pt-cat" }, [el("span", { "data-gi": pub.emo ? null : "spy", text: (pub.emo ? pub.emo + " " : "") + (pub.cat || "Imposter") }), el("span", { text: (pub.imp_n > 1 ? "2 impostrar" : "1 imposter") + (pub.elim ? " · utslagning" : "") })]);
      if (d.phase === "roles") {
        main.appendChild(head);
        main.appendChild(el("div", { class: "pt-stage" }, [el("div", { class: "pt-big-emo", "data-gi": "shh" }), H("Kolla era lurar i hemlighet!", "xl"), P("Alla utom impostern ser ordet. Visa inte skärmen för nån.")]));
        main.appendChild(progress(d));
        foot.appendChild(btn("Starta orden", "pt-go pt-xl", function () { act("next"); }, { "data-gi": "play" }));
      } else if (d.phase === "clue") {
        main.appendChild(head);
        var ord = pub.order || [], n = Math.max(1, ord.length), pos = d.step % n;
        main.appendChild(el("div", { class: "pt-stage" }, [
          el("div", { class: "pt-kick2", "data-gi": "mic", text: "Säg ETT ord" }),
          el("div", { class: "pt-huge", text: pub.turn_name || "?" }),
          P("Varv " + (pub.clue_round || 1) + " av " + ((pub.cycle | 0) > 1 ? 1 : pub.rounds || 1) + " · tur " + (pos + 1) + "/" + n, "pt-mute")
        ]));
        var row = el("div", { class: "pt-order" });
        ord.forEach(function (o, i) { row.appendChild(el("span", { class: "pt-oi" + (i === pos ? " cur" : i < pos ? " past" : ""), text: o.name })); });
        main.appendChild(row);
        foot.appendChild(btn("Nästa ›", "pt-go pt-xl", function () { act("next"); }));
        foot.appendChild(btn("Rösta nu", "pt-alt", function () { act("tovote"); }, { "data-gi": "ballot" }));
      } else if (d.phase === "vote") {
        main.appendChild(head);
        main.appendChild(el("div", { class: "pt-stage" }, [el("div", { class: "pt-big-emo", "data-gi": "ballot" }), H("RÖSTA PÅ ERA LURAR!", "xl"), P("Vem är impostern? Diskutera högt, rösta tyst.")]));
        main.appendChild(progress(d));
        foot.appendChild(btn("Räkna rösterna ›", "pt-go pt-xl", function () { act("next"); }));
      } else if (d.phase === "result") {
        var key = "imp:" + d.game_no + ":" + pub.cycle;
        var done = voteReveal(main, d, key, function () {
          if (!pub.out_k) return el("div", { class: "pt-final tie" }, [H("OAVGJORT!", "xl"), P(pub.after === "clue" ? "Ingen åker ut. Ett varv till!" : "Ingen åkte ut… impostern kommer undan!")]);
          var box = el("div", { class: "pt-final " + (pub.out_imp ? "good" : "bad") }, [el("div", { class: "pt-huge", text: pub.out_name }), H("ÅKER UT!", "xl")]);
          box.appendChild(el("p", { class: "pt-verdict", "data-gia": pub.out_imp ? "spy" : "grimace", text: pub.out_imp ? "…och VAR impostern!" : "…och var INTE impostern" }));
          if (!pub.out_imp && pub.after === "end") box.appendChild(P("Impostern vinner!"));
          if (!pub.out_imp && pub.after === "clue") box.appendChild(P("Spelet fortsätter. Ett varv till!"));
          return box;
        });
        foot.appendChild(btn(done ? "Vidare ›" : "Hoppa över ›", done ? "pt-go pt-xl" : "pt-alt", function () {
          if (!K.R.anim || K.R.anim.done) act("next"); else { if (K.R.anim.timer) clearTimeout(K.R.anim.timer); K.R.anim.timer = null; K.R.anim.i = (pub.tally && pub.tally.votes || []).length; K.R.anim.done = true; render(); }
        }));
      } else if (d.phase === "guess") {
        main.appendChild(el("div", { class: "pt-stage" }, [el("div", { class: "pt-big-emo", "data-gi": "spy" }), el("div", { class: "pt-huge", text: pub.guesser_name || "?" }),
          H("får EN chans att gissa ordet!", "xl"), P("Rätt gissning = impostern stjäl segern. Tystnad i lokalen!")]));
        foot.appendChild(btn("Hoppa över gissningen ›", "pt-alt", function () { act("next"); }));
      } else if (d.phase === "guessed") {
        main.appendChild(el("div", { class: "pt-stage" }, [
          P((pub.guesser_name || "Impostern") + " gissade:", "pt-mute"),
          el("div", { class: "pt-huge", text: "«" + (pub.guess || "…") + "»" }),
          el("div", { class: "pt-verdict " + (pub.guess_ok ? "good" : "bad"), "data-gi": pub.guess_ok ? "ok" : "no", text: pub.guess_ok ? (pub.accepted ? "GODKÄNT AV VÄRDEN!" : "RÄTT!") : "FEL!" }),
          pub.after === "clue" ? P("Men det finns en imposter kvar… Ett varv till!") : null
        ]));
        if (!pub.guess_ok && pub.guess) foot.appendChild(btn("Godkänn ändå", "pt-alt", function () { act("accept"); }, { "data-gi": "ok" }));
        foot.appendChild(btn("Vidare ›", "pt-go pt-xl", function () { act("next"); }));
      } else if (d.phase === "end") {
        main.appendChild(winnerBanner(d, pub.win === "imp" ? "IMPOSTERN VANN" : "TRUPPEN VANN", pub.win === "imp" ? "spy" : "party"));
        main.appendChild(el("div", { class: "pt-reveal-word" }, [el("span", { text: "Ordet var" }), el("b", { text: pub.word || "?" }),
          el("span", { text: "Imposter: " + (pub.imps || []).map(function (x) { return x.name; }).join(", ") })]));
        main.appendChild(scoreboard(d, "Ställning"));
        endHostFoot(foot, d);
      }
    }
  };
  game.opts = opts; game.start = start;

  function make(k) {
    if (!K) { K = k; H = k.H; P = k.P; act = k.act; btn = k.btn; byK = k.byK; chipOpt = k.chipOpt; el = k.el; endHostFoot = k.endHostFoot; endPlayer = k.endPlayer; inPlayers = k.inPlayers; lookUp = k.lookUp; nameButtons = k.nameButtons; progress = k.progress; render = k.render; rnd = k.rnd; scoreboard = k.scoreboard; setPref = k.setPref; stLine = k.stLine; textInput = k.textInput; voteReveal = k.voteReveal; waitScreen = k.waitScreen; winnerBanner = k.winnerBanner; }
    return game;
  }
  (PN.partyGames = PN.partyGames || {}).imposter = make;
})();
