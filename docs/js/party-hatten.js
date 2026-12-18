/* PintsNow — Namn i hatten (becomes Bluffen, SYNTHESIS §1): party room screens (PN.partyGames.hatten, lazy; js/party.js loads it with js/party-ui.js).
   Lane b0shell (games Wave B step 0): moved 1:1 out of js/party-ui.js, so the Flocken + Bluffen lane owns one file. p(main, d) = a player
   phone, h(main, d, foot) = the host phone (big screen), opts(box, prefs, n) = lobby settings, start(data, prefs, names) = the
   start data, stop() = timers off on close. K = the room kit of js/party-ui.js (helpers + live getters K.R / K.C / K.A).
   Icons: CSS (gameshell.css [data-gi] / [data-gia]); no emoji in JS strings. */
(function () {
  "use strict";
  var K = null, H, P, act, btn, byK, chipOpt, el, endHostFoot, endPlayer, line, lookUp, nameButtons, pick, players, progress, render, rnd, scoreboard, textInput, winnerBanner;   // the room kit (make sets it once)
  var autoT = null;

  // lobby settings (party-ui optionsUI) and the start data (party-ui startGame) of this game
  function opts(box, p) {
    box.appendChild(chipOpt("Rundor", "hrounds", [3, 5, 7, 10], (p.hrounds | 0) || 5));
    // GM5: only written answers (owner "Namn i hatten = text only"); the "Frågor" choice (Vem i gruppen / Blandat) is gone
  }
  function start(data, p, names) {
    var n = (p.hrounds | 0) || 5, mix = "t", all = K.C.hatten || [];   // GM5: written answers only
    var w = pick("hatten-w", all.filter(function (x) { return x.slice(0, 2) === "w|"; }), n);
    var t = pick("hatten-t", all.filter(function (x) { return x.slice(0, 2) === "t|"; }), n);
    var out = [];
    for (var i = 0; i < n; i++) out.push(mix === "w" ? w[i] : mix === "t" ? t[i] : (i % 2 ? t[i] : w[i]));
    data.list = out.filter(Boolean).map(function (x) { return x.replace(/\{namn\}/g, function () { return rnd(names) || "Någon"; }); });
  }
  function slipList(slips, upto, showBy) {
    var box = el("div", { class: "pt-slips" });
    slips.slice(0, upto).forEach(function (s, i) {
      box.appendChild(el("div", { class: "pt-sl" }, [el("span", { class: "pt-sli", text: String(i + 1) }), el("span", { class: "pt-slt", text: s.t }),
        showBy && s.by ? el("small", { text: "· " + s.by + (s.n ? " · " + s.n + " röst" + (s.n > 1 ? "er" : "") : "") }) : null]));
    });
    return box;
  }
  var game = {
    p: function (main, d) {
      var pub = d.pub || {}, pr = d.priv || {}, me = d.me;
      if (d.phase === "end") { endPlayer(main, d); return; }
      if (d.phase === "write") {
        main.appendChild(el("div", { class: "pt-stage" }, [el("div", { class: "pt-kick2", "data-gi": "hat", text: "Runda " + d.round + "/" + (pub.rounds || "?") }), el("p", { class: "pt-prompt", text: pub.prompt || "" })]));
        if (pub.pk === "w") {
          main.appendChild(nameButtons(players(d, function (p) { return p.status === "in" || p.status === "out"; }), pr.mine, function (p) { act("answer", p.k); }));
          main.appendChild(P(pr.mine ? "Lappen ä i hatten: " + ((byK(d, pr.mine) || {}).name || "?") + ". Du kan byta." : "Tryck på ett namn. Ingen ser vem som skrev vad.", "pt-mute", pr.mine ? "ok" : null));
        } else {
          main.appendChild(textInput("ans" + d.round, 60, "Ditt svar…", function (v) { K.R.draft["ans" + d.round] = null; act("answer", v); }, pr.mine));
          if (pr.mine) main.appendChild(P("I hatten: «" + pr.mine + "»", "pt-mute", "ok"));
        }
      } else if (d.phase === "vote") {
        main.appendChild(H("Rösta på bästa svaret!", null, "ballot"));
        var box = el("div", { class: "pt-names col" });
        (pub.slips || []).forEach(function (s, i) {
          var own = pr.my_slip === i;
          box.appendChild(btn(s.t + (own ? " (ditt)" : ""), "pt-nb" + (pr.mine === String(i) ? " on" : ""), function () { act("best", i); }, { disabled: own ? true : null }));
        });
        main.appendChild(box);
      } else if (d.phase === "score") {
        lookUp(main, P("Dina poäng: " + me.score));
      } else lookUp(main, P("Lapparna dras ur hatten…", null, "hat"));
    },
    h: function (main, d, foot) {
      var pub = d.pub || {}, slips = pub.slips || [];
      var kick = el("div", { class: "pt-kick2", "data-gi": "hat", text: "NAMN I HATTEN · RUNDA " + d.round + "/" + (pub.rounds || "?") });
      if (d.phase === "write") {
        main.appendChild(el("div", { class: "pt-stage" }, [kick, el("p", { class: "pt-prompt xl", text: pub.prompt || "" }),
          P(pub.pk === "w" ? "Tryck på ett namn på er lur." : "Skriv ett svar på er lur. Ju roligare desto bättre.", "pt-mute")]));
        main.appendChild(progress(d));
        foot.appendChild(btn("Dra lapparna ›", "pt-go pt-xl", function () { act("next"); }, { "data-gi": "hat" }));
      } else if (d.phase === "reveal") {
        var n = pub.slip_n | 0, shown = slips.length;
        main.appendChild(el("div", { class: "pt-stage sm" }, [kick, el("p", { class: "pt-prompt", text: pub.prompt || "" })]));
        if (!shown) main.appendChild(el("div", { class: "pt-hat" }, [el("div", { class: "pt-big-emo", "data-gi": "hat" }), H(n + " lappar i hatten…", "xl")]));
        else {
          var cur = slips[shown - 1];
          if (pub.pk === "w") {
            var cnt = slips.filter(function (s) { return s.tk === cur.tk; }).length;
            var key = "hat:" + d.game_no + ":" + d.round + ":" + shown;
            if (!K.R.lines[key]) K.R.lines[key] = cnt > 1 ? line("oneMore", cur.t) : line("hatOne", cur.t);
            main.appendChild(el("div", { class: "pt-slip big", "aria-live": "polite", text: K.R.lines[key] }));
            var counts = {}, order = [];
            slips.forEach(function (s) { if (!counts[s.tk]) { counts[s.tk] = 0; order.push(s); } counts[s.tk]++; });
            var max = 1; order.forEach(function (s) { max = Math.max(max, counts[s.tk]); });
            var bars = el("div", { class: "pt-bars" });
            order.sort(function (a, b) { return counts[b.tk] - counts[a.tk]; }).forEach(function (s) {
              bars.appendChild(el("div", { class: "pt-bar" }, [el("span", { class: "pt-bn", text: s.t }), el("span", { class: "pt-bt" }, [el("i", { style: "width:" + Math.round(100 * counts[s.tk] / max) + "%" })]), el("b", { text: String(counts[s.tk]) })]));
            });
            main.appendChild(bars);
          } else {
            main.appendChild(el("div", { class: "pt-slip big", "aria-live": "polite", text: "«" + cur.t + "»" }));
            main.appendChild(slipList(slips, shown - 1, false));
          }
        }
        main.appendChild(P("Lapp " + shown + " av " + n, "pt-mute"));
        if (shown < n) {
          foot.appendChild(btn("Nästa lapp ›", "pt-go pt-xl", function () { stopAuto(); act("next"); }, { "data-gi": "hat" }));
          foot.appendChild(btn(autoT ? "Pausa" : "Spela upp alla", "pt-alt", function () { if (autoT) stopAuto(); else runAuto(); render(); }, { "data-gi": autoT ? "pause" : "play" }));
        } else {
          stopAuto();
          foot.appendChild(btn(pub.pk === "w" ? "Räkna ihop ›" : "Rösta på bästa ›", "pt-go pt-xl", function () { act("next"); }, { "data-gi": pub.pk === "w" ? "chart" : "ballot" }));
        }
      } else if (d.phase === "vote") {
        main.appendChild(el("div", { class: "pt-stage sm" }, [kick, H("RÖSTA PÅ BÄSTA SVARET", "xl", "ballot")]));
        main.appendChild(slipList(slips, slips.length, false));
        main.appendChild(progress(d));
        foot.appendChild(btn("Visa vinnaren ›", "pt-go pt-xl", function () { act("next"); }, { "data-gi": "trophy" }));
      } else if (d.phase === "score") {
        if (pub.pk === "w") {
          var top = pub.top || [];
          main.appendChild(el("div", { class: "pt-final good" }, [P("Hatten har talat:", "pt-mute"), el("div", { class: "pt-huge", text: top.map(function (x) { return x.name; }).join(" & ") || "?" }), P(pub.prompt || "")]));
          main.appendChild(P("+1 till alla som skrev " + (top.length > 1 ? "någon av dem" : (top[0] || {}).name || "") + ".", "pt-mute"));
        } else {
          var best = (pub.best || [])[0];
          if (best) main.appendChild(el("div", { class: "pt-final good" }, [P("Bästa svaret (" + best.n + " röst" + (best.n === 1 ? "" : "er") + "):", "pt-mute"), el("div", { class: "pt-huge sm", text: "«" + best.t + "»" }), H("skrivet av " + best.by)]));
          main.appendChild(slipList((pub.best || []).slice(1), 99, true));
        }
        main.appendChild(scoreboard(d, "Ställning"));
        foot.appendChild(btn(d.round >= (pub.rounds | 0) ? "Till resultatet ›" : "Nästa runda ›", "pt-go pt-xl", function () { act("next"); }, { "data-gi": d.round >= (pub.rounds | 0) ? "flag" : null }));
      } else if (d.phase === "end") {
        main.appendChild(winnerBanner(d, "HATTENS MÄSTARE", "hat"));
        main.appendChild(scoreboard(d, "Slutställning"));
        endHostFoot(foot, d);
      }
    }
  };
  function runAuto() {
    stopAuto();
    autoT = setInterval(function () {
      if (!K.R || !K.R.d || K.R.d.game !== "hatten" || K.R.d.phase !== "reveal" || (K.R.d.pub.slips || []).length >= (K.R.d.pub.slip_n | 0)) { stopAuto(); if (K.R) render(); return; }
      act("next");
    }, 2600);
  }
  function stopAuto() { if (autoT) { clearInterval(autoT); autoT = null; } }
  game.opts = opts; game.start = start; game.stop = stopAuto;

  function make(k) {
    if (!K) { K = k; H = k.H; P = k.P; act = k.act; btn = k.btn; byK = k.byK; chipOpt = k.chipOpt; el = k.el; endHostFoot = k.endHostFoot; endPlayer = k.endPlayer; line = k.line; lookUp = k.lookUp; nameButtons = k.nameButtons; pick = k.pick; players = k.players; progress = k.progress; render = k.render; rnd = k.rnd; scoreboard = k.scoreboard; textInput = k.textInput; winnerBanner = k.winnerBanner; }
    return game;
  }
  (PN.partyGames = PN.partyGames || {}).hatten = make;
})();
