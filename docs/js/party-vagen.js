/* PintsNow — Radarn (game id vagen): party room screens (PN.partyGames.vagen, lazy; js/party.js loads it with js/party-ui.js).
   Lane b0shell (games Wave B step 0): moved 1:1 out of js/party-ui.js, so the Radarn lane owns one file. p(main, d) = a player
   phone, h(main, d, foot) = the host phone (big screen), opts(box, prefs, n) = lobby settings, start(data, prefs, names) = the
   start data, stop() = timers off on close. K = the room kit of js/party-ui.js (helpers + live getters K.R / K.C / K.A).
   Icons: CSS (gameshell.css [data-gi] / [data-gia]); no emoji in JS strings. */
(function () {
  "use strict";
  var K = null, H, P, act, btn, chipOpt, el, endHostFoot, endPlayer, pick, progress, render, scoreboard, winnerBanner;   // the room kit (make sets it once)

  // lobby settings (party-ui optionsUI) and the start data (party-ui startGame) of this game
  function opts(box, p, n) {
    box.appendChild(chipOpt("Rundor", "vrounds", [0, 6, 10], p.vrounds == null ? 0 : p.vrounds | 0, function (v) { return v ? String(v) : "1 var (" + Math.max(3, Math.min(12, n)) + ")"; }));
  }
  function start(data, p, names) {
    data.list = pick("vagen", K.C.vagen || [], 12);
    data.opts.rounds = p.vrounds ? p.vrounds | 0 : Math.max(3, Math.min(12, names.length));
  }
  function scale(pub, opt) {
    opt = opt || {};
    var sc = pub.scale || ["?", "?"];
    var track = el("div", { class: "pt-track" });
    if (opt.target != null) {
      track.appendChild(el("div", { class: "pt-zone", style: "left:" + Math.max(0, opt.target - 9) + "%;width:" + (Math.min(100, opt.target + 9) - Math.max(0, opt.target - 9)) + "%" }));
      track.appendChild(el("div", { class: "pt-tgt", style: "left:" + opt.target + "%", "aria-label": "Mål " + opt.target }));
    }
    (opt.guesses || []).forEach(function (g) {
      track.appendChild(el("div", { class: "pt-gm", style: "left:" + g.val + "%" }, [el("span", { text: g.name + (g.pts ? " +" + g.pts : "") })]));
    });
    return el("div", { class: "pt-scale" + (opt.big ? " big" : "") }, [
      el("div", { class: "pt-ends" }, [el("b", { "data-gi": "left", text: sc[0] }), el("b", { "data-gia": "right", text: sc[1] })]), track
    ]);
  }
  var game = {
    p: function (main, d) {
      var pub = d.pub || {}, pr = d.priv || {}, me = d.me;
      var kick = el("div", { class: "pt-kick2", "data-gi": "radar", text: "Runda " + d.round + "/" + (pub.rounds || "?") });
      if (d.phase === "end") { endPlayer(main, d); return; }
      if (pr.target != null) {
        main.appendChild(el("div", { class: "pt-stage" }, [kick, H("DU ÄR SIAREN", null, "ball")]));
        main.appendChild(scale(pub, { target: pr.target, big: true }));
        if (d.phase === "clue") {
          main.appendChild(P("Säg EN ledtråd högt som pekar dit på skalan. Inga siffror!"));
          main.appendChild(btn("Ledtråden ä sagd", "pt-go pt-xl", function () { act("done"); }, { "data-gi": "ok" }));
        } else main.appendChild(P("Nu gissar de… håll pokeransiktet.", "pt-mute"));
        return;
      }
      if (d.phase === "clue") {
        main.appendChild(el("div", { class: "pt-stage" }, [kick, el("div", { class: "pt-turn" }, [el("span", { "data-gi": "ball", text: "Siaren" }), el("b", { text: pub.psy_name || "?" }), el("span", { text: "säger en ledtråd" })])]));
        main.appendChild(scale(pub, {}));
        main.appendChild(P("Lyssna noga!", "pt-mute"));
      } else if (d.phase === "guess") {
        var val = K.R.slide != null && K.R.slideKey === d.round ? K.R.slide : (pr.mine != null ? +pr.mine : 50);
        main.appendChild(el("div", { class: "pt-stage sm" }, [kick, H("Dra dit ledtråden pekar!")]));
        var sc = scale(pub, {});
        var rng = el("input", { type: "range", min: "0", max: "100", step: "1", class: "pt-range", "aria-label": "Din gissning", "data-key": "slide" });
        rng.value = String(val);
        var out = el("div", { class: "pt-rv", text: String(val) });
        rng.addEventListener("input", function () { K.R.slide = +rng.value; K.R.slideKey = d.round; out.textContent = rng.value; });
        // no redraw while a finger is on the slider (a poll would cut the drag)
        rng.addEventListener("pointerdown", function () { K.R.hold = true; });
        var up = function () { if (!K.R) return; K.R.hold = false; if (K.R.pending) { K.R.pending = false; setTimeout(render, 0); } };
        rng.addEventListener("pointerup", up); rng.addEventListener("pointercancel", up); rng.addEventListener("blur", up);
        sc.appendChild(rng);
        main.appendChild(sc);
        main.appendChild(out);
        main.appendChild(btn(pr.mine != null ? K.text.locked(pr.mine) : "LÅS GISSNING", "pt-go pt-xl", function () { act("slide", Math.round(+rng.value)); }, { "data-gi": pr.mine != null ? null : "lock" }));
      } else if (d.phase === "score") {
        var mine = (pub.guesses || []).filter(function (g) { return g.k === me.k; })[0];
        main.appendChild(el("div", { class: "pt-stage" }, [el("div", { class: "pt-big-emo", "data-gi": mine && mine.pts >= 3 ? "target" : "ball" }),
          H(mine ? "+" + mine.pts + " poäng" : (pub.psy_k === me.k ? "+" + (pub.psy_pts | 0) + " som siare" : "Kolla skärmen")), P("Dina poäng: " + me.score)]));
      }
    },
    h: function (main, d, foot) {
      var pub = d.pub || {};
      var kick = el("div", { class: "pt-kick2", "data-gi": "radar", text: "RADARN · RUNDA " + d.round + "/" + (pub.rounds || "?") });
      if (d.phase === "clue") {
        main.appendChild(el("div", { class: "pt-stage" }, [kick, P("Siare:", "pt-mute"), el("div", { class: "pt-huge", text: pub.psy_name || "?" }), P("ser målet på sin lur och säger EN ledtråd.")]));
        main.appendChild(scale(pub, { big: true }));
        foot.appendChild(btn("Alla gissar ›", "pt-go pt-xl", function () { act("next"); }));
      } else if (d.phase === "guess") {
        main.appendChild(el("div", { class: "pt-stage sm" }, [kick, H("Dra reglaget på er lur!", "xl")]));
        main.appendChild(scale(pub, { big: true }));
        main.appendChild(progress(d));
        foot.appendChild(btn("Visa målet ›", "pt-go pt-xl", function () { act("next"); }, { "data-gi": "target" }));
      } else if (d.phase === "score") {
        main.appendChild(el("div", { class: "pt-stage sm" }, [kick, H("Målet var " + pub.target, "xl")]));
        main.appendChild(scale(pub, { target: pub.target, guesses: pub.guesses || [], big: true }));
        main.appendChild(P("Siaren " + (pub.psy_name || "") + " får +" + (pub.psy_pts | 0) + ".", "pt-mute"));
        main.appendChild(scoreboard(d, "Ställning"));
        foot.appendChild(btn(d.round >= (pub.rounds | 0) ? "Till resultatet ›" : "Nästa siare ›", "pt-go pt-xl", function () { act("next"); }, { "data-gi": d.round >= (pub.rounds | 0) ? "flag" : null }));
      } else if (d.phase === "end") {
        main.appendChild(winnerBanner(d, "TANKELÄSARE", "ball"));
        main.appendChild(scoreboard(d, "Slutställning"));
        endHostFoot(foot, d);
      }
    }
  };
  game.opts = opts; game.start = start;

  function make(k) {
    if (!K) { K = k; H = k.H; P = k.P; act = k.act; btn = k.btn; chipOpt = k.chipOpt; el = k.el; endHostFoot = k.endHostFoot; endPlayer = k.endPlayer; pick = k.pick; progress = k.progress; render = k.render; scoreboard = k.scoreboard; winnerBanner = k.winnerBanner; }
    return game;
  }
  (PN.partyGames = PN.partyGames || {}).vagen = make;
})();
