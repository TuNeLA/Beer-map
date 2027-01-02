/* PintsNow — Auktionen (lane games, 1 Jan 2027; R7-games 6.3; the id is still "tjugan"). Everybody has 10 pretend kronor and builds a list: the best Friday, the
   best zombie team. One thing comes up, 3-2-1, all show with their fingers what they pay (0-10, never more than they have). Highest
   gets it: tap the name, tap the price. At the end each one sells the list, then all point at the best one.
   Fingers and no voices: it works in the loudest bar. Each person buys 2 things (3 when they are two people): 6 to 12 sales, about 4 minutes.
   2 Jan 2027 (reader games-f): it was called "Tjugan", 20 kronor and 3 to 5 things = 12 sales with three taps each, ten minutes. 10 kronor = 10 fingers.
   Nobody wants it = thrown away, 2 times in a game; after that it goes for free to the one with most money who has room. When only one
   person has room left the rest goes to that person for free: who waits cannot choose. Same bid = those show again, then a coin.
   "Låtsaspengar": no stake, nothing to win. The glass stands on the table: both hands are needed. Cards: js/op-tjugan-c.js. */
(function () {
  "use strict";
  var PN = window.PN = window.PN || {}, MONEY = 10, TOP = 10, THROWS = 2;
  /* ---------- rules (pure). g = {n, money: [], got: [[[card, price]]], at, deck: [], throws} ---------- */
  function need(n) { return n <= 2 ? 3 : 2; }
  function rnd0(r) { return r || Math.random; }
  function fresh(n, cards, r) {
    var ids = []; for (var i = 0; i < cards; i++) ids.push(i);
    for (var j = ids.length - 1; j > 0; j--) { var k = Math.floor(rnd0(r)() * (j + 1)), t = ids[j]; ids[j] = ids[k]; ids[k] = t; }
    var m = [], got = []; for (var q = 0; q < n; q++) { m.push(MONEY); got.push([]); }
    return { n: n, money: m, got: got, at: 0, deck: ids.slice(0, n * need(n) + THROWS), throws: THROWS };
  }
  function open(g) { var o = []; for (var i = 0; i < g.n; i++) if (g.got[i].length < need(g.n)) o.push(i); return o; }   // who has room
  function max(g, i) { return Math.min(TOP, g.money[i]); }
  function over(g) { return !open(g).length; }
  function sell(g, i, price) {
    if (open(g).indexOf(i) < 0 || price < 0 || price > max(g, i)) return false;
    g.money[i] -= price; g.got[i].push([g.deck[g.at], price]); g.at++; return true;
  }
  function toss(g) { if (g.throws < 1) return false; g.throws--; g.at++; return true; }
  // who gets a thing that nobody wants when the throws are gone: most money, then fewest things
  function lucky(g) { return open(g).sort(function (a, b) { return g.money[b] - g.money[a] || g.got[a].length - g.got[b].length || a - b; })[0]; }

  function make(K) {
    var L = K.L, F = K.F, el = K.el, p = K.p, TW = { n: 2 };
    function C() { return PN.tjuganCards; }
    function cat() { return C().filter(function (c) { return c.id === K.s.cat; })[0] || C()[0]; }
    function thing(i) { return K.tx(cat().c[i]); }
    function kr(x) { return F(L("{0} kr", "{0} kr"), x); }
    function start() { K.who({ min: TW.n, max: 6, note: L("Fler än sex? Spela i par.", "More than six? Play in pairs."), ok: begin }); }
    function begin(n, names) {
      if (K.s && K.s.g && K.s.n === n) { K.s.names = names; K.save(); draw(); return; }
      K.s = { n: n, names: names }; K.began(n); round(K.card("tjugan", C().map(function (c) { return c.id; })));
    }
    function round(id) { var s = K.s; s.cat = id; s.g = fresh(s.n, cat().c.length); s.phase = "show"; s.last = null; s.win = null; K.save(); draw(); }
    function set(ph) { K.s.phase = ph; K.save(); draw(); }
    function snap() { K.s.last = JSON.stringify(K.s.g); }
    function undo() { var s = K.s; s.g = JSON.parse(s.last); s.last = null; s.told = null; set("show"); }
    function sub() { var g = K.s.g, t = g.n * need(g.n), d = g.got.reduce(function (a, x) { return a + x.length; }, 0); return F(L("{0} av {1} sålda", "{0} of {1} sold"), d, t); }
    function purse(i) { var g = K.s.g, left = need(g.n) - g.got[i].length; return left > 0 ? kr(g.money[i]) + " · " + g.got[i].length + "/" + need(g.n) : L("Klar", "Done"); }
    function bar() {   // everybody's money, always in sight
      var g = K.s.g, row = el("div", { class: "op-purse", role: "list" });
      for (var i = 0; i < g.n; i++) row.appendChild(el("div", { role: "listitem", class: open(g).indexOf(i) < 0 ? "full" : "" }, [K.av(i, "op-avs"), el("b", { text: kr(g.money[i]) }), el("span", { class: "op-dots", "aria-label": F(L("{0} av {1} saker", "{0} of {1} things"), g.got[i].length, need(g.n)) }, Array.apply(null, Array(need(g.n))).map(function (x, k) { return el("i", { class: k < g.got[i].length ? "on" : "" }); }))]));
      return row;
    }
    function card(cls) { var c = el("div", { class: "op-bill " + (cls || "") }, [K.both(thing(K.s.g.deck[K.s.g.at]), { fit: "46,40,34,30,26", lines: 3 })]); return c; }
    function sShow() {
      var s = K.s, g = s.g, o = open(g), first = g.at === 0 && !s.seen;
      if (!o.length) { set("sell"); return; }
      if (o.length === 1) { alone(o[0]); return; }
      var foot = [K.main(L("3, 2, 1, visa!", "3, 2, 1, show!"), bid, { "data-gi": "hand" })];
      foot.push(g.at === 0 ? K.sec(L("Byt kategori", "Another category"), cats) : K.sec(g.throws ? F(L("Ingen vill ha den ({0} kast kvar)", "Nobody wants it ({0} throws left)"), g.throws) : L("Ingen vill ha den", "Nobody wants it"), nobody));
      K.screen({ cls: "op-auc", busy: g.at > 0, title: K.tx(cat().t), sub: sub(), main: [first ? p(F(L("Ni har 10 låtsaskronor var och köper {0} saker. Visa med fingrarna vad du bjuder.", "You have 10 pretend kronor each and buy {0} things. Show your bid with your fingers."), need(g.n)), "op-small") : s.told ? told() : null, card("op-in1"), bar(), first && !s.names ? who() : null], foot: foot });
    }
    // no names: who is which animal (they go round the table from the one who holds the phone)
    function who() { var l = []; for (var i = 1; i < K.s.n; i++) l.push(K.nm(i)); return p(F(L("{0} håller i telefonen. Sedan runt bordet: {1}.", "{0} holds the phone. Then round the table: {1}."), K.nm(0), l.join(", ")), "op-small op-whois"); }
    function told() { return el("div", { class: "op-told" }, [el("span", { text: K.s.told }), K.s.last ? el("button", { type: "button", class: "op-link", text: L("Ångra", "Undo"), onclick: K.guard(undo) }) : null]); }
    function bid() { K.s.seen = 1; K.save(); K.count({ word: L("Visa!", "SHOW!"), sub: thing(K.s.g.deck[K.s.g.at]), step: 620, wait: 1100, on: function () { set("who"); } }); }
    function sWho() {
      var g = K.s.g;
      K.screen({ cls: "op-auc2", busy: true, title: K.tx(cat().t), sub: thing(g.deck[g.at]), main: [el("h1", { class: "op-q", text: L("Vem bjöd högst?", "Who bid the most?") }), K.people({ big: true, n: g.n, sub: purse, off: function (i) { return open(g).indexOf(i) < 0; }, on: price })],
        foot: [el("div", { class: "op-row" }, [K.sec(L("Det blev lika", "It was a tie"), tie), K.sec(L("Ingen bjöd", "Nobody bid"), nobody)])] });
    }
    function price(i) {
      var g = K.s.g, grid = el("div", { class: "op-nums six", role: "group", "aria-label": L("Hur mycket?", "How much?") });
      for (var k = 0; k <= TOP; k++) grid.appendChild(one(k));
      function one(x) { return el("button", { type: "button", class: "op-num", "data-n": x, disabled: x > max(g, i) || null, text: String(x), onclick: K.guard(function () { buy(i, x); }) }); }
      K.screen({ cls: "op-auc3", busy: true, cancel: function () { set("who"); }, title: K.tx(cat().t), sub: thing(g.deck[g.at]), main: [el("div", { class: "op-toname" }, [K.av(i, "op-avl"), K.big(K.nm(i), { fit: "44,38,32,28,24,22", lines: 1 })]), el("h1", { class: "op-q", text: L("Hur många fingrar?", "How many fingers?") }), grid], foot: [K.sec(L("Fel person", "Wrong person"), function () { set("who"); })] });
    }
    function buy(i, x) { var s = K.s, t = thing(s.g.deck[s.g.at]); snap(); if (!sell(s.g, i, x)) return; s.phase = "show"; s.told = F(L("{0}: {1} för {2}", "{0}: {1} for {2}"), K.nm(i), t, kr(x)); K.save(); sold(i, t, kr(x)); }
    function sold(i, t, how) {   // the hammer: a second that belongs to the one who got it
      K.buzz([40, 50, 90]); K.tone([[180, 0, 0.09, 1, "square", 90], [180, 0.16, 0.12, 1, "square", 80]]);
      K.screen({ cls: "op-sold", bare: true, busy: true, main: [el("div", { class: "op-stamp" }, [el("small", { text: L("Såld till", "Sold to") }), el("b", { text: K.nm(i) })]), K.av(i, "op-avx"), K.big(t, { fit: "40,34,30,26", lines: 3 }), el("div", { class: "op-price", text: how })] });
      K.after(1500, draw);
    }
    function nobody() {
      var s = K.s, g = s.g, t = thing(g.deck[g.at]);
      snap();
      if (toss(g)) { s.told = F(L("{0} slängdes. {1} kast kvar.", "{0} was thrown away. {1} throws left."), t, g.throws); set("show"); return; }
      var i = lucky(g); sell(g, i, 0); s.phase = "show"; s.told = F(L("{0}: {1} gratis", "{0}: {1} for free"), K.nm(i), t); K.save(); sold(i, t, L("gratis", "for free"));
    }
    function alone(i) {   // only one person has room: the next things come by themselves, free
      var s = K.s, g = s.g, t = thing(g.deck[g.at]);
      K.screen({ cls: "op-auc", busy: true, title: K.tx(cat().t), sub: sub(), main: [el("h1", { class: "op-q", text: F(L("Bara {0} har plats kvar", "Only {0} has room left"), K.nm(i)) }), card("op-in1"), bar()],
        foot: [K.main(F(L("Den går till {0}, gratis", "It goes to {0}, for free"), K.nm(i)), function () { snap(); sell(g, i, 0); s.phase = "show"; s.told = F(L("{0}: {1} gratis", "{0}: {1} for free"), K.nm(i), t); K.save(); draw(); })] });
    }
    // a tie: only those who bid the most show again; still a tie = a coin for those you tap
    function tie() {
      var s = K.s;
      if (s.tie === s.g.at) { coin(); return; }
      s.tie = s.g.at; K.save();
      K.screen({ cls: "op-tie", busy: true, title: K.tx(cat().t), main: [K.both(L("Lika!", "A tie!"), { cls: "op-st", fit: "60,50", lines: 1 }), p(L("Bara ni som bjöd högst visar igen.", "Only you who bid the most show again."))], foot: [K.main(L("3, 2, 1, visa!", "3, 2, 1, show!"), bid, { "data-gi": "hand" })] });
    }
    function coin() {
      var g = K.s.g, on = [], go = K.main(L("Singla slant", "Toss a coin"), function () {
        var i = on[Math.floor(Math.random() * on.length)]; K.buzz([20, 60, 20, 60, 20, 60, 120]); price(i);
      }, { disabled: true }), list = K.people({ big: true, n: g.n, sub: purse, off: function (i) { return open(g).indexOf(i) < 0; }, on: function (i) { var k = on.indexOf(i), b = list.querySelector('[data-i="' + i + '"]'); if (k < 0) on.push(i); else on.splice(k, 1); b.classList.toggle("on", k < 0); b.setAttribute("aria-pressed", String(k < 0)); go.disabled = on.length < 2; } });
      K.screen({ cls: "op-coin", busy: true, title: K.tx(cat().t), main: [el("h1", { class: "op-q", text: L("Lika igen. Vilka då?", "A tie again. Who?") }), list], foot: [go] });
    }
    function poster(i, anim) {
      var g = K.s.g;
      return el("div", { class: "op-poster" + (anim ? " pop" : "") }, [el("div", { class: "op-toname" }, [K.av(i, "op-avs"), el("b", { text: K.gen(K.nm(i)) + " " + K.tx(cat().own) })]), el("ol", {}, g.got[i].map(function (x, k) { return el("li", { style: "--i:" + k }, [el("span", { text: thing(x[0]) }), el("small", { text: x[1] ? kr(x[1]) : L("gratis", "free") })]); }))]);
    }
    function sSell() {
      var s = K.s, i = s.sell | 0, last = i >= s.n - 1;
      K.screen({ cls: "op-sell", busy: true, title: K.tx(cat().t), sub: F(L("Lista {0} av {1}", "List {0} of {1}"), i + 1, s.n), main: [el("h1", { class: "op-q", text: i ? F(L("{0}, sälj in ditt!", "{0}, sell yours!"), K.nm(i)) : F(L("{0}, sälj in ditt! Tio sekunder.", "{0}, sell yours! Ten seconds."), K.nm(i)) }), poster(i, true), K.S.timer({ secs: 10, onEnd: function () { K.buzz(30); } })],
        foot: [K.main(last ? L("3, 2, 1, peka på den bästa!", "3, 2, 1, point at the best!") : L("Nästa lista", "Next list"), function () { if (!last) { s.sell = i + 1; K.save(); draw(); return; } s.sell = 0; s.phase = "vote"; K.save(); K.count({ word: L("PEKA!", "POINT!"), sub: L("Peka på den bästa listan. Inte din egen.", "Point at the best list. Not your own."), on: draw }); })] });
      var pops = s.g.got[i].length; for (var k = 0; k < pops; k++) K.after(350 + k * 500, function () { K.buzz(10); K.tone([[620, 0, 0.05]]); });
    }
    function sVote() { K.screen({ cls: "op-vote", busy: true, title: K.tx(cat().t), main: [el("h1", { class: "op-q", text: L("Vem byggde bäst?", "Who built the best?") }), K.people({ big: true, on: function (i) { K.s.win = i; K.s.phase = "end"; K.buzz([20, 40, 20, 40, 120]); K.S.sound.play("win"); K.save(); draw(); } })], foot: [K.sec(L("Visa listorna igen", "Show the lists again"), function () { K.s.sell = 0; set("sell"); })] }); }
    function sEnd() {
      var s = K.s, i = s.win;
      K.screen({ cls: "op-tend op-good", title: K.tx(cat().t), main: [el("div", { class: "op-win" }, [K.av(i, "op-avx"), K.big(F(L("{0} vann!", "{0} won!"), K.nm(i)), { cls: "op-st op-in1", fit: "48,42,36,30", lines: 2 })]), poster(i, false)],
        foot: [K.main(L("Ny kategori", "New category"), function () { round(K.card("tjugan", C().map(function (c) { return c.id; }))); }, { "data-gi": "again" }), el("div", { class: "op-row" }, [K.sec(L("Välj kategori", "Pick a category"), cats), K.sec(L("Byt spel", "Another game"), K.others)])] });
    }
    function cats() {
      var b = K.panel("op-catp", [el("h2", { class: "op-q", text: L("Välj kategori", "Pick a category") }), el("div", { class: "op-chips" }, C().map(function (c) { return el("button", { type: "button", class: "op-chip" + (K.s.cat === c.id ? " on" : ""), text: K.tx(c.t), onclick: function () { b.shut(); round(c.id); } }); }))], L("Välj kategori", "Pick a category"));
    }
    function draw() { ({ show: sShow, who: sWho, sell: sSell, vote: sVote, end: sEnd }[K.s.phase] || sShow)(); }
    return { start: start, resume: draw, again: function () { if (K.s.phase === "end") round(K.card("tjugan", C().map(function (c) { return c.id; }))); else draw(); }, who: function () { K.who({ min: TW.n, max: 6, force: true, note: L("Fler än sex? Spela i par.", "More than six? Play in pairs."), ok: begin }); },
      how: [["Ni har 10 låtsaskronor var: ett finger är en krona. Ställ ner glaset, båda händerna behövs.", "You have 10 pretend kronor each: one finger is one krona. Put the glass down, you need both hands."], ["En sak kommer upp. 3, 2, 1: visa med fingrarna vad du bjuder, 0 till 10.", "One thing comes up. 3, 2, 1: show with your fingers what you bid, 0 to 10."],
        ["Högsta budet får saken. När din lista är klar tar du ner händerna, men du får prata.", "The highest bid gets it. When your list is done your hands go down, but you may talk."], ["Sist säljer alla in sin lista. Peka på den bästa, inte din egen.", "At the end all sell their list. Point at the best one, not your own."]] };
  }
  PN.onephone.reg("tjugan", make, { need: need, fresh: fresh, open: open, max: max, over: over, sell: sell, toss: toss, lucky: lucky });
})();
