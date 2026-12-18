/* PintsNow — Gissa gänget (Vem i gänget? · Jag har aldrig · Hellre eller?): round screens (PN.spelGames.vem/aldrig/hellre/gissa, lazy; js/spel.js loads it with js/spel-ui.js).
   Lane b0shell (games Wave B step 0): moved 1:1 out of js/spel-ui.js, so one game lane owns one file. The three modes share one round screen (SYNTHESIS §1: one game, three modes). round(body, foot), watch(body, d).
   K = the room kit of js/spel-ui.js (helpers + live getters K.st / K.A / K.root). spel-ui.js keeps the room shell
   (poll, lobby, top bar, waits, results, the hub); this file only draws the rounds of its game. */
(function () {
  "use strict";
  var K = null, C, F, L, PEN, TX, act, buzz, canForce, drinkCard, drinkPack, el, ix, people, scoreboard;   // the room kit (make sets it once)

  function prompt(d) {
    var c = C(), i = ix(d.game, d.pub.prompt | 0);
    if (d.game === "vem") return c.vem[i] || "Vem i gänget…?";
    if (d.game === "aldrig") return c.aldrig[i] || "Jag har aldrig…";
    return (c.hellre[i] || ["A", "B"]);
  }
  function pollGame(body, foot) {
    var d = K.st.d, me = d.me || {}, mine = me.mine == null ? null : String(me.mine), pr = prompt(d);
    var waiting = (d.players || []).filter(function (p) { return p.on && !p.done; }).length;
    if (d.phase === "vote") {
      if (d.game === "hellre") {
        body.appendChild(el("p", { class: "sp-kicker", text: L("Hellre…", "Would you rather…") }));
        var two = el("div", { class: "sp-two" });
        ["a", "b"].forEach(function (k, i) {
          two.appendChild(el("button", { type: "button", class: "sp-opt sp-opt-" + k + (mine === k ? " on" : ""), "aria-pressed": String(mine === k), onclick: function () { buzz(10); act("vote", k); } }, [el("span", { text: pr[i] })]));
          if (!i) two.appendChild(el("span", { class: "sp-or", text: TX.or }));
        });
        body.appendChild(two);
        passBtn(body, d, mine);
      } else {
        body.appendChild(el("div", { class: "sp-prompt" }, [el("p", { text: pr })]));
        if (d.game === "aldrig") {
          body.appendChild(el("div", { class: "sp-yn" }, [
            el("button", { type: "button", class: "sp-opt sp-y" + (mine === "y" ? " on" : ""), "aria-pressed": String(mine === "y"), text: TX.have, onclick: function () { buzz(10); act("vote", "y"); } }),
            el("button", { type: "button", class: "sp-opt sp-n" + (mine === "n" ? " on" : ""), "aria-pressed": String(mine === "n"), text: TX.never, onclick: function () { buzz(10); act("vote", "n"); } })
          ]));
          passBtn(body, d, mine);
        } else {
          var grid = el("div", { class: "sp-names" });
          (d.players || []).filter(function (p) { return !p.is_me; }).forEach(function (p) {
            grid.appendChild(el("button", { type: "button", class: "sp-name" + (mine === p.k ? " on" : "") + (p.on ? "" : " off"), "aria-pressed": String(mine === p.k), text: p.name,
              onclick: function () { buzz(10); act("vote", p.k); } }));
          });
          body.appendChild(grid);
          passBtn(body, d, mine);
        }
      }
      body.appendChild(el("p", { class: mine ? "sp-ok" : "sp-muted", text: mine ? TX.voted : F(TX.waitN, waiting) }));
      if (mine) body.appendChild(el("p", { class: "sp-muted", text: F(TX.waitN, waiting) }));
      body.appendChild(people(d, { done: true }));
      if (canForce(d)) foot.appendChild(el("button", { type: "button", class: "sp-sec", text: TX.force, onclick: function () { act("force"); } }));
      return;
    }
    // result
    var res = d.pub.res || {};
    if (d.game === "vem") {
      body.appendChild(el("div", { class: "sp-prompt small" }, [el("p", { text: pr })]));
      var counts = res.counts || [], names = counts.filter(function (c) { return (res.top || []).indexOf(c.k) >= 0; }).map(function (c) { return c.name; });
      body.appendChild(el("h2", { class: "sp-drink", text: names.length ? F(TX.drinks, names.join(" & ")) : TX.nobody }));
      var unani = (res.n | 0) >= 3 && counts.length && counts[0].n >= Math.max(2, (res.n | 0) - 1) && (counts.length < 2 || counts[1].n <= 1);
      if (names.length && !unani) body.appendChild(el("p", { class: "sp-penline", text: PEN(TX.penIs) }));
      var mx = Math.max.apply(null, counts.map(function (c) { return c.n; }).concat([1]));
      var bars = el("div", { class: "sp-board" });
      if (unani) body.appendChild(el("p", { class: "sp-twist", text: PEN(F(TX.allVem, counts[0].name)) }));
      counts.forEach(function (c, ci) { bars.appendChild(el("div", { class: "sp-brow", style: "--i:" + ci }, [el("span", { class: "sp-bn", text: c.name }), el("span", { class: "sp-bar" }, [el("i", { style: "width:" + Math.round(100 * c.n / mx) + "%" })]), el("b", { text: String(c.n) })])); });
      body.appendChild(bars);
    } else if (d.game === "aldrig") {
      body.appendChild(el("div", { class: "sp-prompt small" }, [el("p", { text: pr })]));
      var yes = res.yes || [], no = res.no || [], noPen = drinkPack() && drinkCard("aldrig", ix("aldrig", d.pub.prompt | 0));
      var yn = yes.map(function (p) { return p.name; }).join(", "), np = Math.max(0, (d.players || []).filter(function (p) { return p.done; }).length - yes.length - no.length);
      body.appendChild(el("h2", { class: "sp-drink", text: yes.length ? F(noPen ? TX.haveN : TX.drinks, yn) : TX.cleanAll }));
      if (!noPen && yes.length && !(yes.length === 1 && no.length >= 2)) body.appendChild(el("p", { class: "sp-penline", text: PEN(TX.penIs) }));
      if (!noPen && yes.length === 1 && no.length >= 2) body.appendChild(el("p", { class: "sp-twist", text: PEN(F(TX.alone, yes[0].name)) }));
      if (np) body.appendChild(el("p", { class: "sp-muted sp-passn", text: F(TX.passN, np) }));
      body.appendChild(el("div", { class: "sp-sides" }, [side(TX.haveL, yes, true), side(TX.neverL, no, false)]));
    } else {
      var dr = res.drink;
      var dl = dr ? (res[dr] || []).map(function (p) { return p.name; }) : [];
      if (dr && !dl.length) dr = "same";   // everyone on one side: nobody is the smaller side
      body.appendChild(el("p", { class: "sp-kicker", text: L("Hellre…", "Would you rather…") }));
      body.appendChild(el("h2", { class: "sp-drink", text: dr === "same" ? TX.unan : dr ? F(TX.drinks, dl.join(", ")) : TX.tie }));
      if (dr && dr !== "same") body.appendChild(el("p", { class: "sp-penline", text: PEN(TX.minority) }));
      body.appendChild(el("div", { class: "sp-sides" }, [side(pr[0], res.a || [], dr === "a"), side(pr[1], res.b || [], dr === "b")]));
    }
    if (!drinkPack()) body.appendChild(scoreboard(d.pub.board || d.players, true, true));
    foot.appendChild(el("button", { type: "button", class: "sp-main sp-lead", text: d.round >= d.goal ? TX.toEnd : TX.next, onclick: function (e) { e.currentTarget.disabled = true; act("next"); } }));
  }
  function passBtn(body, d, mine) {
    if (!d.v557) return;   // an old server refuses 'p'
    body.appendChild(el("button", { type: "button", class: "sp-sec sp-pass" + (mine === "p" ? " on" : ""), "aria-pressed": String(mine === "p"), text: TX.pass,
      onclick: function () { buzz(10); act("vote", "p"); } }));
  }
  function side(title, list, hot) {
    return el("div", { class: "sp-side" + (hot ? " hot" : "") }, [el("b", { text: title, "data-gia": hot ? "target" : null }),
      el("span", { text: list.length ? list.map(function (p) { return p.name; }).join(", ") : "–" })]);
  }

  var api = { round: pollGame, watch: function (body, d) { var pr = prompt(d); body.appendChild(el("div", { class: "sp-prompt" }, [el("p", { text: d.game === "hellre" ? pr[0] + " – " + TX.or + " – " + pr[1] : pr })])); } };
  function make(k) {
    if (!K) { K = k; C = k.C; F = k.F; L = k.L; PEN = k.PEN; TX = k.TX; act = k.act; buzz = k.buzz; canForce = k.canForce; drinkCard = k.drinkCard; drinkPack = k.drinkPack; el = k.el; ix = k.ix; people = k.people; scoreboard = k.scoreboard; }
    return api;
  }
  var reg = PN.spelGames = PN.spelGames || {};
  reg.vem = make;
  reg.aldrig = make;
  reg.hellre = make;
  reg.gissa = make;
})();
