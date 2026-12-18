/* PintsNow — Flocken: party room screens (PN.partyGames.flocken, lazy; js/party.js loads it with js/party-ui.js).
   Lane b0shell (games Wave B step 0): moved 1:1 out of js/party-ui.js, so the Flocken + Bluffen lane owns one file. p(main, d) = a player
   phone, h(main, d, foot) = the host phone (big screen), opts(box, prefs, n) = lobby settings, start(data, prefs, names) = the
   start data, stop() = timers off on close. K = the room kit of js/party-ui.js (helpers + live getters K.R / K.C / K.A).
   Icons: CSS (gameshell.css [data-gi] / [data-gia]); no emoji in JS strings. */
(function () {
  "use strict";
  var K = null, H, P, act, btn, chipOpt, el, endHostFoot, endPlayer, pick, progress, scoreboard, stLine, textInput, winnerBanner;   // the room kit (make sets it once)

  // lobby settings (party-ui optionsUI) and the start data (party-ui startGame) of this game
  function opts(box, p) { box.appendChild(chipOpt("Rundor", "frounds", [5, 7, 10], (p.frounds | 0) || 7)); }
  function start(data, p) { data.list = pick("flocken", K.C.flocken || [], (p.frounds | 0) || 7); }
  function herdGroups(main, d, big) {
    var pub = d.pub || {}, gs = pub.groups || [], max = 1;
    gs.forEach(function (g) { max = Math.max(max, g.n); });
    var box = el("div", { class: "pt-herd" + (big ? " big" : "") });
    gs.forEach(function (g, i) {
      box.appendChild(el("div", { class: "pt-hg" + (pub.herd === i ? " win" : "") + (pub.cow_new && g.n === 1 && g.who[0] && g.who[0].k === pub.cow_k ? " cow" : "") }, [
        el("div", { class: "pt-ha" }, [el("b", { text: g.a }), el("span", { text: "×" + g.n }), pub.herd === i ? el("span", { class: "pt-herd1", "data-gi": "sheep", text: "+1" }) : null]),
        el("div", { class: "pt-bt" }, [el("i", { style: "width:" + Math.round(100 * g.n / max) + "%" })]),
        el("small", { text: g.who.map(function (w) { return w.name; }).join(", ") })
      ]));
    });
    main.appendChild(box);
  }
  var game = {
    p: function (main, d) {
      var pub = d.pub || {}, pr = d.priv || {}, me = d.me;
      if (d.phase === "end") { endPlayer(main, d); return; }
      if (d.phase === "write") {
        main.appendChild(el("div", { class: "pt-stage" }, [el("div", { class: "pt-kick2", "data-gi": "sheep", text: "Runda " + d.round + "/" + (pub.rounds || "?") + " · Tänk som flocken!" }), el("p", { class: "pt-prompt", text: pub.prompt || "" })]));
        main.appendChild(textInput("fl" + d.round, 30, "Ett svar…", function (v) { K.R.draft["fl" + d.round] = null; act("answer", v); }, pr.mine));
        if (pr.mine) main.appendChild(P("Ditt svar: «" + pr.mine + "»", "pt-mute", "ok"));
      } else {
        var mine = (pub.groups || []).filter(function (g) { return g.who.some(function (w) { return w.k === me.k; }); })[0];
        var inHerd = pub.herd === 0 && mine === (pub.groups || [])[0];
        main.appendChild(el("div", { class: "pt-stage" }, [el("div", { class: "pt-big-emo", "data-gi": pub.cow_k === me.k ? "boot" : inHerd ? "sheep" : "shrug" }),
          H(pub.cow_k === me.k ? "Du fick KÄNGAN!" : inHerd ? "+1! Du tänkte som flocken" : "Ingen poäng den här gången"),
          P("Dina poäng: " + me.score)]));
      }
    },
    h: function (main, d, foot) {
      var pub = d.pub || {};
      var kick = el("div", { class: "pt-kick2", "data-gi": "sheep", text: "FLOCKEN · RUNDA " + d.round + "/" + (pub.rounds || "?") });
      if (d.phase === "write") {
        main.appendChild(el("div", { class: "pt-stage" }, [kick, el("p", { class: "pt-prompt xl", text: pub.prompt || "" }), P("Skriv det du tror att DE FLESTA skriver.", "pt-mute")]));
        main.appendChild(progress(d));
        foot.appendChild(btn("Visa svaren ›", "pt-go pt-xl", function () { act("next"); }));
      } else if (d.phase === "score") {
        main.appendChild(el("div", { class: "pt-stage sm" }, [kick, el("p", { class: "pt-prompt", text: pub.prompt || "" })]));
        herdGroups(main, d, true);
        if (pub.cow_new && pub.cow_name) main.appendChild(el("div", { class: "pt-cow", text: stLine("cow", pub.cow_name, "cow" + d.round) }));
        else if (pub.herd == null) main.appendChild(P("Ingen tydlig flock den här gången. Inga poäng!", "pt-mute"));
        main.appendChild(scoreboard(d, "Ställning"));
        foot.appendChild(btn(d.round >= (pub.rounds | 0) ? "Till resultatet ›" : "Nästa fråga ›", "pt-go pt-xl", function () { act("next"); }, { "data-gi": d.round >= (pub.rounds | 0) ? "flag" : null }));
      } else if (d.phase === "end") {
        main.appendChild(winnerBanner(d, "FLOCKLEDARE", "sheep"));
        if (pub.cow_name) main.appendChild(P(K.text.cow(pub.cow_name), "pt-mute"));
        main.appendChild(scoreboard(d, "Slutställning"));
        endHostFoot(foot, d);
      }
    }
  };
  game.opts = opts; game.start = start;

  function make(k) {
    if (!K) { K = k; H = k.H; P = k.P; act = k.act; btn = k.btn; chipOpt = k.chipOpt; el = k.el; endHostFoot = k.endHostFoot; endPlayer = k.endPlayer; pick = k.pick; progress = k.progress; scoreboard = k.scoreboard; stLine = k.stLine; textInput = k.textInput; winnerBanner = k.winnerBanner; }
    return game;
  }
  (PN.partyGames = PN.partyGames || {}).flocken = make;
})();
