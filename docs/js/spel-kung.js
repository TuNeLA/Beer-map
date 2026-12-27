/* PintsNow — Kungen: the card-deck mode of Förfest (one phone, a plain 52-card deck with our own rules; ops T11, SYNTHESIS §1 #10).
   Lane bforfest (games Wave B, 19 Dec 2026): Kungaleken moved INTO Förfest (js/forfest.js) as the mode "kung". This file has two parts:
   1. PN.forfestKung.engine(H): the Kungen rules. js/forfest.js loads this file (x-lazy) and gives it a host H. The state is plain
      JSON (forfest.js saves it for "Fortsätt"). Content = FORFEST_CONTENT.kung (js/forfest-content.js, checked by content-safety).
      What the app now remembers (T11-01/02): whose turn it is (names in the text), the "Regler i spel" strip (Tummästare, Frågemästare,
      Kompisar, a typed Ny regel that ends after 12 cards, the king's hat), 4 crowns instead of "45/52" (T11-07), a seed per card for
      the penalty word (T11-03), extras and rule texts with no repeat in one game (T11-04/05), app-dealt hat notes so the 4th king
      never falls flat (T11-09), "Kung: <name>!" on the 4th king.
   2. PN.spelGames.kung: the hub bridge. The Spel hub (js/spel-ui.js, mode pick of the Förfest card) calls start(): close the hub and
      open Förfest with Kungen picked. No room, no server.
   No emoji in JS strings: icons are CSS (gameshell.css [data-gi]). */
(function () {
  "use strict";

  // suit = [css icon (gameshell.css [data-gi="su-…"]), colour class, name for the screen reader (sv, en)]
  var SUIT = [["su-h", "r", "hjärter", "hearts"], ["su-d", "r", "ruter", "diamonds"], ["su-c", "b", "klöver", "clubs"], ["su-s", "b", "spader", "spades"]];
  var RULE_CARDS = 12;   // a typed "Ny regel" (J) ends after 12 cards

  function shuffle(a, rnd) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }

  /* H = { K: FORFEST_CONTENT.kung, lang(): "sv"|"en", players(): [names in turn order], fill(text, a, b) -> parts,
           aldrig(): [texts] (Förfest "Jag har aldrig" lines for this level and pack), rnd(): 0..1 (tests give a fixed one) } */
  function engine(H) {
    var rnd = H.rnd || Math.random;
    function tx(pair) { return pair == null ? "" : typeof pair === "string" ? pair : (H.lang() === "en" && pair[1] != null ? pair[1] : pair[0]); }
    function ranks() { return (H.K && H.K.ranks) || []; }

    function fresh() {
      var deck = [];
      for (var s = 0; s < 4; s++) for (var r = 0; r < 13; r++) deck.push([r, s]);
      var K = H.K || {}, v = {};
      ranks().forEach(function (rk, i) { v[i] = shuffle(range((rk.v || []).length), rnd); });
      return { mode: "kung", deck: shuffle(deck, rnd), drawn: 0, kings: 0, turn: 0, v: v,
        ex: { kat: shuffle(range((K.cats || []).length), rnd), rim: shuffle(range((K.rhymes || []).length), rnd), hat: shuffle(range((K.hat || []).length), rnd), ald: null },
        rules: [], hat: [], king: null, rid: 0, t0: Date.now() };
    }
    // the next index of a shuffled list; a new shuffle when it runs out (no repeat until every one was used)
    function take(list, n) {
      if (!n) return -1;
      if (!list.length) { var f = shuffle(range(n), rnd); for (var i = 0; i < f.length; i++) list.push(f[i]); }
      return list.shift();
    }
    function others(who) { return H.players().filter(function (p) { return p !== who; }); }
    function setRule(g, rule) {
      g.rules = g.rules.filter(function (x) { return x.k !== rule.k || rule.k === "regel"; });
      rule.id = ++g.rid; g.rules.push(rule);
      if (g.rules.filter(function (x) { return x.k === "regel"; }).length > 3) {   // max 3 typed rules: the oldest goes
        var first = -1; g.rules.forEach(function (x, i) { if (first < 0 && x.k === "regel") first = i; }); g.rules.splice(first, 1);
      }
      return rule.id;
    }
    function over(g) { return g.kings >= 4 || !g.deck.length; }

    // draw one card. Returns a plain card for the history (js/forfest.js shows it with render()).
    function draw(g) {
      if (over(g)) return null;
      var ps = H.players(), n = Math.max(1, ps.length);
      var who = ps[g.turn % n] || "?", next = ps[(g.turn + 1) % n] || who;
      var mates = others(who), b = mates.length ? mates[Math.floor(rnd() * mates.length)] : who;
      g.turn++; g.drawn++;
      // typed rules count down; the ones that ran out end before this card
      var ended = [];
      g.rules = g.rules.filter(function (x) { if (x.k !== "regel") return true; x.left--; if (x.left > 0) return true; ended.push(x.who); return false; });
      var c = g.deck.pop(), r = c[0], rk = ranks()[r] || { r: "?", v: [""] }, K = H.K || {};
      if (r === 12) g.kings++;
      var last = r === 12 && g.kings >= 4;
      var vi = take(g.v[r] || (g.v[r] = []), (rk.v || []).length);
      var text = last ? tx(K.fourth) : tx((rk.v || [])[vi]);
      var card = { type: "kung", r: r, s: c[1], rank: rk.r, ic: rk.ic, name: tx(rk.name), kind: rk.kind || null, who: who, next: next,
        parts: H.fill(text, who, b), kings: g.kings, last: last, seed: Math.floor(rnd() * 1000), ended: ended, rule: null, extra: null, list: null };
      var k = rk.kind;
      if (last) { g.king = who; card.list = g.hat.slice(); if (!card.list.length) card.list = [tx((K.hat || [])[0])]; }
      else if (k === "tum" || k === "fraga") card.rule = setRule(g, { k: k, who: who });
      else if (k === "buddy") card.rule = setRule(g, { k: k, who: who, mate: b });
      else if (k === "regel") card.rule = setRule(g, { k: k, who: who, text: "", left: RULE_CARDS });
      else if (k === "hatt") { var hi = take(g.ex.hat, (K.hat || []).length); card.extra = tx((K.hat || [])[hi]); g.hat.push(card.extra); }
      else if (k === "kat") card.extra = tx((K.cats || [])[take(g.ex.kat, (K.cats || []).length)]);
      else if (k === "rim") card.extra = tx((K.rhymes || [])[take(g.ex.rim, (K.rhymes || []).length)]);
      else if (k === "never") {
        var al = H.aldrig() || [];
        if (!g.ex.ald || !g.ex.ald.length) g.ex.ald = shuffle(range(al.length), rnd);
        card.extra = al.length ? al[g.ex.ald.shift()] : "";
      }
      return card;
    }
    // Passa on a card: no penalty, and a rule that this card started does not start (T12-10 for Kungen)
    function pass(g, card) { if (card && card.rule) g.rules = g.rules.filter(function (x) { return x.id !== card.rule; }); }
    function setText(g, id, text) { g.rules.forEach(function (x) { if (x.id === id) x.text = String(text || "").replace(/[\u0000-\u001f<>]/g, "").slice(0, 80); }); }
    function drop(g, id) { g.rules = g.rules.filter(function (x) { return x.id !== id; }); }
    return { fresh: fresh, draw: draw, pass: pass, over: over, setText: setText, drop: drop, tx: tx, SUIT: SUIT };
  }

  /* ---------- drawing (DOM). D = { el, gi, L(sv, en), parts(parts, cls) } from js/forfest.js ---------- */
  function face(D, c) {
    var su = SUIT[c.s] || SUIT[0];
    return D.el("div", { class: "ffk-face " + su[1] + (c.last ? " last" : ""), role: "img", "aria-label": c.rank + " " + D.L(su[2], su[3]) }, [
      D.el("span", { class: "ffk-tl" }, [c.rank, D.gi(su[0])]), D.el("span", { class: "ffk-big" }, [D.gi(c.last ? "crown" : su[0])]), D.el("span", { class: "ffk-br" }, [c.rank, D.gi(su[0])])]);
  }
  // the card body: face, rank name, the rule text, then the extra line / the hat / a rule box
  function render(D, c, o) {
    var kids = [D.el("div", { class: "ff-type ffk-who" }, [D.gi("crown"), D.L(c.who + " drar", c.who + " draws")]), face(D, c)];
    kids.push(D.el("h2", { class: "ffk-name" }, [D.gi(c.last ? "crown" : c.ic), c.last ? D.L("Kung: " + c.who + "!", "King: " + c.who + "!") : c.name]));
    kids.push(D.parts(c.parts, "ff-text ffk-text"));
    if (c.ended && c.ended.length) kids.push(D.el("p", { class: "ffk-ended", text: D.L("Regeln från " + c.ended.join(", ") + " gäller inte längre.", "The rule from " + c.ended.join(", ") + " has ended.") }));
    if (c.list) kids.push(D.el("ol", { class: "ffk-hat", "aria-label": D.L("Lapparna i hatten", "The notes in the hat") }, c.list.map(function (t) { return D.el("li", { text: t }); })));
    else if (c.extra) kids.push(D.el("div", { class: "ffk-extra ffk-x-" + c.kind }, [D.el("small", { text: { kat: D.L("Kategori", "Category"), rim: D.L("Ordet", "The word"), never: D.L("Jag har aldrig", "Never have I ever"), hatt: D.L("Lappen i hatten", "The note in the hat") }[c.kind] || "" }), D.el("p", { text: c.extra })]));
    if (c.kind === "regel" && o && o.ruleInput) kids.push(o.ruleInput);
    if ((c.kind === "kat" || c.kind === "rim") && o && o.timer) kids.push(o.timer);
    if (!c.last) kids.push(D.el("p", { class: "ffk-next", text: D.L("Sen: ge telefonen till " + c.next, "Next: pass the phone to " + c.next) }));
    return kids;
  }
  // the "Regler i spel" strip: one chip per running rule (tap = the full text + "Ta bort")
  function chips(D, g, onDrop) {
    var out = [];
    g.rules.forEach(function (x) {
      var t = x.k === "tum" ? D.L("Tummästare: " + x.who, "Thumb master: " + x.who) : x.k === "fraga" ? D.L("Frågemästare: " + x.who, "Question master: " + x.who)
        : x.k === "buddy" ? D.L("Kompisar: " + x.who + " + " + x.mate, "Buddies: " + x.who + " + " + x.mate)
          : x.text ? D.L("Regel (" + x.who + "): " + x.text + " · " + x.left, "Rule (" + x.who + "): " + x.text + " · " + x.left)
            : D.L("Ny regel av " + x.who + " · " + x.left, "New rule by " + x.who + " · " + x.left);
      out.push({ text: t, gi: { tum: "thumb", fraga: "ask", buddy: "deal", regel: "scroll" }[x.k], drop: function () { onDrop(x.id); } });
    });
    if (g.hat.length && g.kings < 4) out.push({ text: D.L("Hatten: " + g.hat.length + " lappar", "The hat: " + g.hat.length + " notes"), gi: "hat" });
    return out;
  }
  function crowns(D, g) {
    var row = D.el("span", { class: "ffk-crowns", role: "img", "aria-label": D.L("Kungar " + g.kings + " av 4", "Kings " + g.kings + " of 4") });
    for (var i = 0; i < 4; i++) row.appendChild(D.el("i", { class: i < g.kings ? "on" : "", "data-gi": "crown", "aria-hidden": "true" }));
    return row;
  }

  if (!window.PN) window.PN = {};
  PN.forfestKung = { engine: engine, render: render, chips: chips, crowns: crowns, RULE_CARDS: RULE_CARDS };

  /* ---------- the Spel hub bridge (PN.spelGames.kung; K = the room kit of js/spel-ui.js) ---------- */
  var K = null;
  function hubStart() {
    var g = K && K.st && K.st.g;
    try { if (window.SPEL_UI && window.SPEL_UI.close) window.SPEL_UI.close(); } catch (e) {}
    setTimeout(function () { try { if (window.FORFEST) window.FORFEST.open(g ? { id: g.id, name: g.name || "" } : null, { mode: "kung" }); } catch (e) {} }, 380);
  }
  var api = { start: hubStart, draw: function () {}, render: function () {} };
  function make(k) { if (!K) K = k; return api; }
  if (window.PN) { var reg = PN.spelGames = PN.spelGames || {}; reg.kung = make; }
})();
