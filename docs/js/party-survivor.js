/* PintsNow — Östra lägret (parked: hidden in the hub, SYNTHESIS §1): party room screens (PN.partyGames.survivor, lazy; js/party.js loads it with js/party-ui.js).
   Lane b0shell (games Wave B step 0): moved 1:1 out of js/party-ui.js, so a later v2 lane owns one file. p(main, d) = a player
   phone, h(main, d, foot) = the host phone (big screen), opts(box, prefs, n) = lobby settings, start(data, prefs, names) = the
   start data, stop() = timers off on close. K = the room kit of js/party-ui.js (helpers + live getters K.R / K.C / K.A).
   Icons: CSS (gameshell.css [data-gi] / [data-gia]); no emoji in JS strings. */
(function () {
  "use strict";
  var K = null, H, P, act, btn, byK, el, endHostFoot, endPlayer, inPlayers, lookUp, nameButtons, pick, players, progress, render, scoreboard, voteReveal, waitScreen, winnerBanner;   // the room kit (make sets it once)

  // lobby settings (party-ui optionsUI) and the start data (party-ui startGame) of this game
  function opts(box) { box.appendChild(P("Inga val. Bara ren lägerpolitik.", "pt-mute")); }
  function start(data) { data.list = pick("survivor", K.C.survivor || [], 15); }
  var game = {
    p: function (main, d) {
      var pub = d.pub || {}, me = d.me, pr = d.priv || {};
      if (d.phase === "end") { endPlayer(main, d); return; }
      if (d.phase === "final") {
        if (me.status === "out" && me.in_game) {
          main.appendChild(H("FINALEN! Rösta fram vinnaren", null, "scale"));
          main.appendChild(nameButtons(pub.finalists || [], pr.mine, function (p) { act("vote", p.k); }));
          main.appendChild(P(pr.mine ? "Juryröst lagd. Du kan byta tills alla röstat." : "Juryn bestämmer. Vem förtjänar det?", "pt-mute", pr.mine ? "ok" : null));
        } else {
          main.appendChild(el("div", { class: "pt-stage" }, [el("div", { class: "pt-big-emo", "data-gi": "island" }), H("Du är i FINALEN!"), P("Övertyga juryn. Smicker, mutor och tårar är tillåtet.")]));
        }
        return;
      }
      if (me.status === "out") { waitScreen(main, d, "jury"); return; }
      if (d.phase === "challenge") {
        main.appendChild(el("div", { class: "pt-stage" }, [el("div", { class: "pt-kick2", "data-gi": "fire", text: "Runda " + d.round }), el("p", { class: "pt-prompt", text: pub.prompt || "" })]));
        main.appendChild(P("Prata, övertyga, smickra. Snart röstar ni.", "pt-mute"));
      } else if (d.phase === "vote") {
        main.appendChild(H("Vem ska ut ur lägret?", null, "fire"));
        main.appendChild(nameButtons(inPlayers(d).filter(function (p) { return !p.is_me; }), pr.mine, function (p) { act("vote", p.k); }));
        main.appendChild(P(pr.mine ? "Röst lagd på " + ((byK(d, pr.mine) || {}).name || "?") + ". Hemlig. Du kan byta." : "Rösten är hemlig.", "pt-mute", pr.mine ? "ok" : null));
      } else if (d.phase === "result") {
        lookUp(main, pub.out_k === me.k ? P(K.text.outJury()) : null);
      }
    },
    h: function (main, d, foot) {
      var pub = d.pub || {};
      var jury = players(d, function (p) { return p.in_game && p.status === "out"; });
      if (d.phase === "challenge") {
        main.appendChild(el("div", { class: "pt-stage" }, [el("div", { class: "pt-kick2", "data-gi": "fire", text: "ÖSTRA LÄGRET · RUNDA " + d.round }), el("p", { class: "pt-prompt xl", text: pub.prompt || "" })]));
        main.appendChild(el("div", { class: "pt-chips" }, inPlayers(d).map(function (p) { return el("span", { class: "pt-chip ok", "data-gi": "fire", text: p.name }); })));
        foot.appendChild(btn("Till omröstningen ›", "pt-go pt-xl", function () { act("next"); }, { "data-gi": "ballot" }));
      } else if (d.phase === "vote") {
        main.appendChild(el("div", { class: "pt-stage" }, [el("div", { class: "pt-big-emo", "data-gi": "fire" }), H("RÅDSLAG: RÖSTA UT NÅGON", "xl"), P("Hemlig röst på er telefon.")]));
        main.appendChild(progress(d));
        foot.appendChild(btn("Räkna rösterna ›", "pt-go pt-xl", function () { act("next"); }));
      } else if (d.phase === "result") {
        var done = voteReveal(main, d, "sv:" + d.game_no + ":" + d.round, function () {
          return el("div", { class: "pt-final bad" }, [el("div", { class: "pt-huge", text: pub.out_name || "?" }), H("ÅKER UT UR LÄGRET", "xl", null, "fire"),
            pub.tie ? P("Oavgjort! Lotten avgjorde.") : null, P(pub.after === "final" ? "Två kvar: dags för FINALEN!" : "Nästa runda väntar.")]);
        });
        if (jury.length) main.appendChild(P("Juryn: " + jury.map(function (p) { return p.name; }).join(", "), "pt-mute", "scale"));
        foot.appendChild(btn(done ? (pub.after === "final" ? "Till finalen ›" : "Nästa runda ›") : "Hoppa över ›", done ? "pt-go pt-xl" : "pt-alt", function () {
          if (!K.R.anim || K.R.anim.done) act("next"); else { if (K.R.anim.timer) clearTimeout(K.R.anim.timer); K.R.anim.timer = null; K.R.anim.i = (pub.tally && pub.tally.votes || []).length; K.R.anim.done = true; render(); }
        }, { "data-gi": done && pub.after === "final" ? "trophy" : null }));
      } else if (d.phase === "final") {
        var f = pub.finalists || [];
        main.appendChild(el("div", { class: "pt-stage" }, [el("div", { class: "pt-kick2", "data-gi": "trophy", text: "FINALEN" }),
          el("div", { class: "pt-vs" }, [el("b", { text: (f[0] || {}).name || "?" }), el("span", { text: "mot" }), el("b", { text: (f[1] || {}).name || "?" })]),
          P("Finalisterna har 30 sekunder var att övertyga juryn. Sen röstar juryn!")]));
        main.appendChild(progress(d));
        foot.appendChild(btn("Räkna juryns röster ›", "pt-go pt-xl", function () { act("next"); }));
      } else if (d.phase === "end") {
        var done2 = voteReveal(main, d, "svf:" + d.game_no, function () { return winnerBanner(d, "VINNER ÖSTRA LÄGRET"); });
        if (done2) main.appendChild(scoreboard(d, "Ställning"));
        endHostFoot(foot, d);
      }
    }
  };
  game.opts = opts; game.start = start;

  function make(k) {
    if (!K) { K = k; H = k.H; P = k.P; act = k.act; btn = k.btn; byK = k.byK; el = k.el; endHostFoot = k.endHostFoot; endPlayer = k.endPlayer; inPlayers = k.inPlayers; lookUp = k.lookUp; nameButtons = k.nameButtons; pick = k.pick; players = k.players; progress = k.progress; render = k.render; scoreboard = k.scoreboard; voteReveal = k.voteReveal; waitScreen = k.waitScreen; winnerBanner = k.winnerBanner; }
    return game;
  }
  (PN.partyGames = PN.partyGames || {}).survivor = make;
})();
