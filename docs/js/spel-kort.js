/* PintsNow — Skämskort: round screens (PN.spelGames.kort, lazy; js/spel.js loads it with js/spel-ui.js).
   Lane b0shell (games Wave B step 0): moved 1:1 out of js/spel-ui.js, so one game lane owns one file. round(body, foot) while a Skämskort round runs, watch(body, d) for a let-in watcher, endCard(d) = the winning card on the end screen.
   K = the room kit of js/spel-ui.js (helpers + live getters K.st / K.A / K.root). spel-ui.js keeps the room shell
   (poll, lobby, top bar, waits, results, the hub); this file only draws the rounds of its game. */
(function () {
  "use strict";
  var K = null, C, F, TX, act, buzz, canForce, el, ix, people, pick, render, scoreboard;   // the room kit (make sets it once)

  function blackText(i) { return C().black[ix("black", i)] || "___"; }
  function whiteText(i) { return C().white[ix("white", i)] || "…"; }
  // "Statsministerns nya hobby: en krabba…" – lower case for a plain first word when the blank is mid-sentence
  var LOW = /^(En|Ett|Att|Den|Det|De|Min|Mitt|Mina|Tre|Fyra|Sju|Fem|Två|Någons|Ninjamormor)\b/;
  function wtext(i, mid) { var t = whiteText(i); return mid && LOW.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t; }
  function filled(bi, cards, cls) {
    var parts = String(blackText(bi)).split("___"), box = el("div", { class: "sp-fill-card " + (cls || "") });
    var p = el("p");
    parts.forEach(function (t, i) {
      if (t) p.appendChild(document.createTextNode(t));
      if (i < parts.length - 1) p.appendChild(el("b", { class: "sp-fill", text: cards && cards[i] != null ? wtext(cards[i], /[^.!?"\s]\s*$/.test(t) || /[,:]\s*$/.test(t)) : "_____" }));
    });
    if (parts.length === 1 && cards && cards.length) { p.appendChild(document.createTextNode(" ")); p.appendChild(el("b", { class: "sp-fill", text: whiteText(cards[0]) })); }
    box.appendChild(p);
    return box;
  }
  function blackCard(d) {
    return el("div", { class: "sp-black" }, [el("p", { text: String(blackText(d.pub.black)).replace(/___/g, "_____") }),
      el("small", { text: d.pub.pick > 1 ? TX.pick2 : F(TX.pickN, 1) })]);
  }
  function kort(body, foot) {
    var d = K.st.d, pub = d.pub || {}, me = d.me || {};
    var waiting = (d.players || []).filter(function (p) { return p.on && !p.judge && !p.done; }).length;
    if (d.phase === "pick") {
      body.appendChild(blackCard(d));
      if (me.judge) {
        body.appendChild(el("div", { class: "sp-judgebox" }, [el("b", { text: TX.judge }), el("p", { text: TX.youJudge }), el("p", { class: "sp-muted", text: F(TX.waitN, waiting) })]));
        body.appendChild(people(d, { done: true }));
        if (canForce(d)) foot.appendChild(el("button", { type: "button", class: "sp-sec", text: TX.force, onclick: function () { act("force"); } }));
        return;
      }
      var mine = Array.isArray(me.mine) ? me.mine : null;
      if (mine && !K.st.editing) {
        body.appendChild(filled(pub.black, mine, "mine"));
        body.appendChild(el("p", { class: "sp-ok", text: pick(TX.played) }));
        body.appendChild(el("p", { class: "sp-muted", text: F(TX.waitN, waiting) }));
        body.appendChild(people(d, { done: true }));
        foot.appendChild(el("button", { type: "button", class: "sp-sec", text: TX.change, onclick: function () { K.st.editing = true; K.st.sel = []; render(); } }));
        if (canForce(d)) foot.appendChild(el("button", { type: "button", class: "sp-sec", text: TX.force, onclick: function () { act("force"); } }));
        return;
      }
      var need = pub.pick | 0 || 1;
      var hand = el("div", { class: "sp-hand", role: "group", "aria-label": F(TX.pickN, need) });
      (me.hand || []).forEach(function (c) {
        var at = K.st.sel.indexOf(c);
        hand.appendChild(el("button", { type: "button", class: "sp-white" + (at >= 0 ? " on" : ""), "aria-pressed": String(at >= 0), onclick: function () {
          var i = K.st.sel.indexOf(c);
          if (i >= 0) K.st.sel.splice(i, 1); else { if (K.st.sel.length >= need) K.st.sel.shift(); K.st.sel.push(c); }
          buzz(8); render();
        } }, [at >= 0 && need > 1 ? el("i", { class: "sp-no", text: String(at + 1) }) : null, el("span", { text: whiteText(c) })]));
      });
      if (K.st.sel.length) body.appendChild(filled(pub.black, K.st.sel, "preview"));
      body.appendChild(hand);
      foot.appendChild(el("button", { type: "button", class: "sp-main", disabled: K.st.sel.length !== need, text: need > 1 ? TX.play2 : TX.play, onclick: function (e) {
        e.currentTarget.disabled = true; K.st.editing = false; act("play", null, { cards: K.st.sel.slice() });
      } }));
      return;
    }
    if (d.phase === "judge") {
      var can = !!me.can_force;
      body.appendChild(el("h3", { class: "sp-h", text: me.judge ? TX.pickWin : (can ? TX.judgeAway : F(TX.judging, pub.judge_name || "?")) }));
      var list = el("div", { class: "sp-answers", role: can ? "radiogroup" : null });
      (pub.answers || []).forEach(function (a) {
        var on = K.st.win === a.i;
        var card = filled(pub.black, a.cards, (on ? "on" : "") + (Array.isArray(me.mine) && same(me.mine, a.cards) ? " mine" : ""));
        if (can) list.appendChild(el("button", { type: "button", role: "radio", "aria-checked": String(on), class: "sp-ans", onclick: function () { K.st.win = a.i; buzz(8); render(); } }, [card]));
        else list.appendChild(el("div", { class: "sp-ans" }, [card]));
      });
      body.appendChild(list);
      if (can) foot.appendChild(el("button", { type: "button", class: "sp-main", disabled: K.st.win == null, text: TX.crown, onclick: function (e) { e.currentTarget.disabled = true; act("best", K.st.win); } }));
      return;
    }
    if (d.phase === "result") {
      var w = pub.win || {};
      body.appendChild(el("div", { class: "sp-win" }, [el("h2", { text: F(TX.roundWin, w.k === me.k ? TX.you.toUpperCase() : w.name || "?") }), filled(pub.black, w.cards || [], "winner"),
        el("p", { class: "sp-muted", text: F(TX.hasPts, w.name || "?", w.score | 0, TX.pts) })]));
      body.appendChild(scoreboard(pub.board || d.players, false));
      foot.appendChild(el("button", { type: "button", class: "sp-main sp-lead", text: TX.next, onclick: function (e) { e.currentTarget.disabled = true; act("next"); } }));
    }
  }
  function same(a, b) { return a && b && a.length === b.length && a.every(function (x, i) { return +x === +b[i]; }); }

  var api = { round: kort, watch: function (body, d) { body.appendChild(blackCard(d)); }, endCard: function (d) { return filled(d.pub.black, (d.pub.win && d.pub.win.cards) || [], "winner"); } };
  function make(k) {
    if (!K) { K = k; C = k.C; F = k.F; TX = k.TX; act = k.act; buzz = k.buzz; canForce = k.canForce; el = k.el; ix = k.ix; people = k.people; pick = k.pick; render = k.render; scoreboard = k.scoreboard; }
    return api;
  }
  var reg = PN.spelGames = PN.spelGames || {};
  reg.kort = make;
})();
