/* PintsNow — Imposter on ONE phone (lane games, 1 Jan 2027; R7-games 6.2). The phone goes round; each person holds a finger on the
   card and sees the word. One (8-10 people: two) sees "?????". One word each, two laps, 3-2-1-point, a last guess, next round.
   The same 576 words as the room game (js/party-imposter-words.js, PN.impWords) and the same memory (olnu.impUsed): no word twice in
   12 hours, no matter which of the two you play. Shell, seal, people: js/onephone.js.
   Nobody can cheat: both roles see the same card (same size, same places, same colours, same buzz), the card goes dark when the finger
   lifts, the secret is not in the page while it is hidden, and a broken seal shows that somebody looked before you ("Dela om"). */
(function () {
  "use strict";
  var PN = window.PN = window.PN || {}, USED = "olnu.impUsed", H12 = 12 * 3600e3;
  // the size of the word on the card (px): a long word must stand on one line of a small phone. Both roles get the size of the real word.
  function wsize(w) { var n = Math.max.apply(null, String(w).split(/[\s-]+/).map(function (x) { return x.length; })); return n <= 13 ? 34 : n <= 16 ? 30 : n <= 18 ? 26 : 22; }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, ""); }   // as in party-imposter.js

  /* ---------- rules (pure) ---------- */
  function impN(n) { return n >= 8 ? 2 : 1; }
  // prev = the imposters of the rounds before: nobody is it three times in a row. start = who says the first word.
  function deal(n, prev, rnd) {
    rnd = rnd || Math.random; prev = prev || [];
    var a = prev[prev.length - 1] || [], b = prev[prev.length - 2] || [], ids = [];
    for (var i = 0; i < n; i++) if (!(a.indexOf(i) >= 0 && b.indexOf(i) >= 0)) ids.push(i);
    for (var j = ids.length - 1; j > 0; j--) { var k = Math.floor(rnd() * (j + 1)), t = ids[j]; ids[j] = ids[k]; ids[k] = t; }
    return { imps: ids.slice(0, impN(n)).sort(function (x, y) { return x - y; }), start: Math.floor(rnd() * n) };
  }
  // a word that was not used in the last 12 h; another category than the last one (when the category is open)
  function pickWord(cats, catId, used, lastCat, rnd) {
    rnd = rnd || Math.random;
    var free = function (c) { return c.words.filter(function (w) { return used.indexOf(norm(w.split("|")[0])) < 0; }); };
    var pool = catId && catId !== "rnd" ? cats.filter(function (c) { return c.id === catId; }) : cats.filter(function (c) { return c.id !== lastCat; });
    var open = pool.filter(function (c) { return free(c).length; }); if (!open.length) open = pool.length ? pool : cats;
    var c = open[Math.floor(rnd() * open.length)], l = free(c); if (!l.length) l = c.words;
    return { cat: c, word: l[Math.floor(rnd() * l.length)].split("|")[0] };
  }

  function make(K) {
    var L = K.L, el = K.el, F = K.F, p = K.p;
    function words() { return PN.impWords.cats; }
    function usedAll() {
      var u = {}, out = []; try { u = JSON.parse(localStorage.getItem(USED) || "{}") || {}; } catch (e) {}
      Object.keys(u).forEach(function (g) { if (u[g] && Date.now() - (+u[g].t || 0) < H12) out = out.concat(u[g].w || []); });
      return { u: u, w: out };
    }
    function mark(w) {
      var x = usedAll(), g = (K.st.g && K.st.g.id) || "-", o = x.u[g], l = o && Date.now() - (+o.t || 0) < H12 ? o.w || [] : [];
      l = l.filter(function (v) { return v !== norm(w); }); l.push(norm(w)); x.u[g] = { t: Date.now(), w: l.slice(-400) };
      try { localStorage.setItem(USED, JSON.stringify(x.u)); } catch (e) {}
    }
    function start() { K.who({ min: 3, max: 10, ok: begin }); }
    function begin(n, names) {
      if (K.s && K.s.n === n) { K.s.names = names; K.save(); draw(); return; }   // only the names changed
      K.s = { n: n, names: names, round: 0, score: [0, 0], esc: [], prev: [], cat: "rnd" };
      K.began(n); next();
    }
    function next() {
      var s = K.s, d = deal(s.n, s.prev), w = pickWord(words(), s.cat, usedAll().w, s.cw && s.cw.id);
      s.round++; s.imps = d.imps; s.start = d.start; s.prev = s.prev.concat([d.imps]).slice(-2);
      s.word = w.word; s.cw = { id: w.cat.id, sv: w.cat.sv, en: w.cat.en }; s.at = 0; s.open = false; s.out = null; s.won = null; s.phase = "deal";
      mark(w.word); K.save(); draw();
    }
    function redeal() { K.s.prev = K.s.prev.slice(0, -1); K.s.round--; next(); }
    function catT() { return L(K.s.cw.sv, K.s.cw.en); }
    function set(ph) { K.s.phase = ph; K.save(); draw(); }

    /* the card: the same lines in the same places for both roles */
    function face(i) {
      return function () {
        var s = K.s, imp = s.imps.indexOf(i) >= 0;
        return [el("span", { class: "op-sk", text: L("Ordet är", "The word is") }), el("span", { class: "op-word", style: "font-size:" + wsize(s.word) + "px", text: imp ? "? ? ? ? ?" : s.word }), el("span", { class: "op-sk", text: L("Kategori: ", "Category: ") + catT() }),
          el("span", { class: "op-sm", text: imp ? L("Du är impostern. Låtsas att du vet.", "You are the imposter. Act as if you know.") : L("Säg något om ordet. Men inte för tydligt.", "Say something about the word. Not too clear.") })];
      };
    }
    function sDeal() {
      var s = K.s, i = s.at, last = i === s.n - 1;
      K.pass({ i: i, first: i === 0, sub: F(L("Runda {0} · kort {1} av {2}", "Round {0} · card {1} of {2}"), s.round, i + 1, s.n), face: face(i), ms: 5000, open: s.open, broke: function () { s.open = true; K.save(); },
        last: last, done: last ? L("Klar, telefonen på bordet", "Done, phone on the table") : null, redo: i > 0 ? redeal : null,
        onDone: function () { s.at++; s.open = false; if (last) set("talk"); else { K.save(); draw(); } } });
    }
    function sTalk() {
      var s = K.s, row = el("div", { class: "op-order", "aria-label": L("Turordning", "Order") });
      for (var i = 0; i < s.n; i++) { var j = (s.start + i) % s.n; row.appendChild(el("span", { class: i ? "" : "on" }, [K.av(j, "op-avs"), el("small", { text: K.nm(j) })])); }
      K.screen({ cls: "op-talk", busy: true, sub: F(L("Runda {0}", "Round {0}"), s.round), main: [el("div", { class: "op-pill", "data-gi": "c-" + s.cw.id, text: catT() }), K.both(F(L("{0} börjar", "{0} starts"), K.nm(s.start)), { cls: "op-st", fit: "52,46,40,34,28", lines: 2 }),
        p(L("Säg ett ord var om det hemliga ordet. Gå två varv.", "Say one word each about the secret word. Go round twice.")), p(s.imps.length > 1 ? L("Två av er bluffar.", "Two of you are bluffing.") : L("En av er bluffar.", "One of you is bluffing."), "op-small"), row],
        foot: [K.main(L("Peka ut impostern", "Point at the imposter"), vote, { "data-gi": "point" }), K.sec(L("Glömt ordet?", "Forgot the word?"), forgot)] });
    }
    function forgot() {
      K.screen({ cls: "op-forgot", busy: true, cancel: draw, main: [K.el("h1", { class: "op-q", text: L("Vem har glömt?", "Who forgot?") }), K.people({ big: true, on: function (i) {
        var h = K.hold({ face: face(i), small: true, ms: 5000 });
        K.screen({ cls: "op-pass", busy: true, cancel: draw, main: [el("div", { class: "op-to" }, [p(L("Ge telefonen till", "Give the phone to"), "op-kick"), el("div", { class: "op-toname" }, [K.av(i, "op-avl"), K.big(K.nm(i), { fit: "48,42,36,30,26,22", lines: 1 })])]), h], foot: [K.main(L("Klart", "Done"), draw)] });
      } })], foot: [K.sec(L("Tillbaka", "Back"), draw)] });
    }
    function vote() { K.s.phase = "who"; K.save(); K.count({ word: L("PEKA!", "POINT!"), sub: L("Alla pekar samtidigt på den som bluffar", "Everybody points at the bluffer, all at once"), on: draw }); }
    function sWho() {
      K.screen({ cls: "op-whois", busy: true, main: [el("h1", { class: "op-q", text: L("Vem pekade flest på?", "Who got the most fingers?") }),
          K.s.names ? null : p(F(L("{0} fick första kortet. Sen gick det åt vänster.", "{0} got the first card. Then it went to the left."), K.nm(0)), "op-small op-left"), K.people({ big: true, on: function (i) { K.s.out = i; K.s.phase = "out"; K.save(); sOut(false); } })],
        foot: [K.sec(L("Det blev lika. Peka igen", "It was a tie. Point again"), vote)] });
    }
    // the verdict comes slowly: a heart beat, then the truth
    function sOut(quick) {
      var s = K.s, hit = s.imps.indexOf(s.out) >= 0, v = el("div", { class: "op-verd", role: "status" }), sub = p("", "op-small"), go = K.main(hit ? L("Visa ordet", "Show the word") : L("Vem var det då?", "So who was it?"), function () {
        if (hit) set("guess"); else finish(false, false);
      });
      go.style.visibility = sub.style.visibility = "hidden"; v.textContent = ". . ."; sub.textContent = hit ? F(L("Sista chansen! {0} gissar ordet, högt.", "Last chance! {0} guesses the word, out loud."), K.nm(s.out)) : L("Ni pekade på fel person.", "You pointed at the wrong person.");
      K.screen({ cls: "op-outs", busy: true, main: [p(L("Ni pekar på", "You point at"), "op-kick"), K.av(s.out, "big op-avx"), K.big(K.nm(s.out), { cls: "op-st", fit: "52,46,40,34,28", lines: 1 }), v, sub], foot: [go] });
      var show = function () {
        v.textContent = hit ? L("är impostern!", "is the imposter!") : L("är oskyldig!", "is innocent!"); v.classList.add(hit ? "good" : "bad", "on"); K.root.classList.add(hit ? "op-good" : "op-bad"); go.style.visibility = sub.style.visibility = "visible";
        if (!quick) { K.buzz(hit ? [40, 60, 40, 60, 160] : [200]); K.tone(hit ? [[523, 0, 0.14], [659, 0.13, 0.14], [784, 0.26, 0.3]] : [[330, 0, 0.25, 0.6], [233, 0.24, 0.5, 0.6]]); }
      };
      if (quick) { show(); return; }
      [0, 620, 1240].forEach(function (t) { K.after(t, function () { K.buzz([26, 90, 18]); K.tone([[82, 0, 0.1, 1, "sine"], [70, 0.14, 0.1, 0.7, "sine"]]); }); });
      K.after(1960, show);
    }
    function sGuess() {
      var s = K.s;
      K.screen({ cls: "op-word1", busy: true, main: [p(L("Ordet var", "The word was"), "op-kick"), K.both(s.word, { fit: "60,52,44,38,32", lines: 2, cls: "op-in1" }), el("h2", { class: "op-q", text: F(L("Gissade {0} rätt?", "Did {0} guess it?"), K.nm(s.out)) })],
        foot: [el("div", { class: "op-row" }, [K.main(L("Nej", "No"), function () { finish(true, false); }, { "data-gi": "no", class: "gs-main op-go op-alt" }), K.main(L("Ja", "Yes"), function () { finish(true, true); }, { "data-gi": "ok" })])] });
    }
    function finish(caught, stole) {
      var s = K.s, gang = caught && !stole;
      s.score[gang ? 0 : 1]++; s.won = gang ? "gang" : stole ? "stole" : "free";
      if (!gang) s.imps.forEach(function (i) { s.esc[i] = (s.esc[i] | 0) + 1; });
      set("end"); K.buzz([20, 40, 20]); K.S.sound.play("win");
    }
    function sEnd() {
      var s = K.s, many = s.imps.length > 1, who = s.imps.map(function (i) { return K.nm(i); }).join(L(" och ", " and ")), max = Math.max.apply(null, s.esc.map(function (x) { return x | 0; }).concat([0])), liar = s.esc.map(function (x) { return x | 0; }).indexOf(max);
      var t = s.won === "gang" ? L("Gänget vann!", "The gang won!") : s.won === "stole" ? L("Impostern snodde segern!", "The win is stolen!") : many ? L("Impostrarna kom undan!", "The imposters got away!") : L("Impostern kom undan!", "The imposter got away!");
      K.screen({ cls: "op-end " + (s.won === "gang" ? "op-good" : "op-bad"), sub: F(L("Runda {0}", "Round {0}"), s.round), main: [K.big(t, { cls: "op-st op-in1", fit: "44,40,36,32", lines: 2 }),
        el("div", { class: "op-card2" }, [el("div", { class: "op-imps" }, s.imps.map(function (i) { return K.av(i, "op-avl"); })), p(F(many ? L("Impostrarna var {0}", "The imposters were {0}") : L("Impostern var {0}", "The imposter was {0}"), who)), el("div", { class: "op-wordis" }, [el("small", { text: L("Ordet", "The word") }), el("b", { text: s.word, style: "font-size:" + wsize(s.word) + "px" })])]),
        el("div", { class: "op-score" }, [el("div", { class: s.won === "gang" ? "on" : "" }, [el("small", { text: L("Gänget", "The gang") }), el("b", { text: String(s.score[0]) })]), el("div", { class: s.won === "gang" ? "" : "on" }, [el("small", { text: L("Impostern", "The imposter") }), el("b", { text: String(s.score[1]) })])]),
        max > 1 ? p(F(L("Kvällens bästa bluffare: {0}", "Best bluffer tonight: {0}"), K.nm(liar)), "op-small") : null],
        foot: [K.main(L("Ny runda", "New round"), next, { "data-gi": "again" }), el("div", { class: "op-row" }, [K.sec(s.cat === "rnd" ? L("Välj kategori", "Pick a category") : L("Byt kategori", "Change category"), cats), K.sec(L("Byt spel", "Another game"), function () { K.others(); })])] });
    }
    function cats() {
      var b = K.panel("op-catp", [el("h2", { class: "op-q", text: L("Välj kategori", "Pick a category") }), el("div", { class: "op-chips" }, [{ id: "rnd", sv: L("Blandat", "Mixed"), en: "Mixed" }].concat(words()).map(function (c) {
        return el("button", { type: "button", class: "op-chip" + (K.s.cat === c.id ? " on" : ""), "data-gi": "c-" + c.id, text: L(c.sv, c.en), onclick: function () { K.s.cat = c.id; b.shut(); next(); } });
      }))], L("Välj kategori", "Pick a category"));
    }
    function draw() { ({ deal: sDeal, talk: sTalk, who: sWho, out: function () { sOut(true); }, guess: sGuess, end: sEnd }[K.s.phase] || sDeal)(); }
    return { start: start, resume: draw, again: function () { if (K.s.phase === "end") next(); else draw(); }, who: function () { K.who({ min: 3, max: 10, force: true, ok: begin }); },
      how: [["Alla utom en får samma hemliga ord. Håll fingret på kortet för att se det.", "Everybody but one gets the same secret word. Hold your finger on the card to see it."], ["Säg ett ord var om det. Gå två varv runt bordet.", "Say one word each about it. Go round the table twice."],
        ["Räkna ner och peka på den som bluffar.", "Count down and point at the bluffer."], ["Tog ni rätt? Då får impostern en sista chans att gissa ordet.", "Got the right one? Then the imposter gets one last guess."]] };
  }
  PN.onephone.reg("imposter", make, { impN: impN, deal: deal, pickWord: pickWord, norm: norm, wsize: wsize });
})();
