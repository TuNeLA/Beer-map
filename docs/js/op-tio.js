/* PintsNow — Tio blankt (lane games, 1 Jan 2027; R7-games idea 6). Stop the clock on 10,00. It runs for three seconds where all can see
   it, then it hides and you count in your head. About 15 seconds a turn, no reading, no sound, no cards: the first tap is the game.
   Nobody types anything: the phone just goes on ("Nästa person"), and "Alla har kört" closes the round. One round is a whole game: the one
   closest wins, last place gets water for the table. "En runda till" goes on and adds the misses up (2 Jan 2027, reader games-e: three rounds
   were long, because only one person plays at a time).
   The time comes from the event itself (timeStamp), so a slow phone does not cost hundredths. A hidden page throws the turn away.
   Never a text about being drunk or sober: this is no such test. Shell: js/onephone.js. */
(function () {
  "use strict";
  var PN = window.PN = window.PN || {}, GOAL = 1000, SHOW = 3000, MAX = 20000;
  /* ---------- rules (pure); times in hundredths of a second ---------- */
  function cs(ms) { return Math.round(ms / 10); }
  function miss(c) { return Math.abs(c - GOAL); }
  function fmt(c, comma) { var s = String(Math.floor(c / 100)), h = String(c % 100); return s + (comma || ",") + (h.length < 2 ? "0" + h : h); }
  // 0 exact · 1 within 5 · 2 within 15 · 3 within 50 · 4 within 150 · 5 more
  function grade(c) { var m = miss(c); return m === 0 ? 0 : m <= 5 ? 1 : m <= 15 ? 2 : m <= 50 ? 3 : m <= 150 ? 4 : 5; }
  function byRound(t, r) { return t.map(function (x, i) { return { i: i, c: x[r], m: miss(x[r]) }; }).sort(function (a, b) { return a.m - b.m || a.i - b.i; }); }
  function total(t) { return t.map(function (x, i) { return { i: i, m: x.reduce(function (s, c) { return s + miss(c); }, 0), best: Math.min.apply(null, x.map(miss)) }; }).sort(function (a, b) { return a.m - b.m || a.best - b.best || a.i - b.i; }); }

  function make(K) {
    var L = K.L, F = K.F, el = K.el, p = K.p, run = null;
    function T(c) { return fmt(c, L(",", ".")); }
    function digits(str, cls) { return el("div", { class: "op-dig" + (cls ? " " + cls : "") }, String(str).split("").map(function (ch) { return el("i", { class: /\d|\?/.test(ch) ? "" : "c", text: ch }); })); }
    function start() {
      var t = K.table();
      K.s = { n: t ? t.n : 0, names: t && t.names || null, t: [[]], at: 0, r: 0, phase: "ready", best: null };
      K.began(K.s.n); K.save(); draw();
    }
    function cur() { return K.s.t[K.s.at]; }
    function who(i) { return el("div", { class: "op-toname" }, [K.av(i, "op-avl"), K.big(K.nm(i), { fit: "44,38,32,28,24,22", lines: 1 })]); }
    function sub() { return F(L("Runda {0}", "Round {0}"), K.s.r + 1); }
    function sReady(note) {
      var s = K.s, first = s.r === 0 && s.at === 0;
      var b = el("button", { type: "button", class: "op-round go", onclick: K.guard(function () { go(); }) }, [el("b", { text: L("Starta", "Start") })]);
      K.screen({ cls: "op-tio1", chip: s.n ? undefined : false, busy: !first, sub: sub(), main: [el("div", { class: "op-to" }, [p(s.names ? L("Nu kör", "Now playing") : first ? L("Du som håller i telefonen är", "You hold the phone. You are") : s.r ? L("Nu kör", "Now playing") : L("Skicka till vänster. Du är", "Pass it to the left. You are"), "op-kick"), who(s.at)]),
        el("div", { class: "op-goal" }, [el("small", { text: L("Stanna på", "Stop at") }), digits(T(GOAL), "nat")]), note ? p(note, "op-small") : first ? p(L("Klockan syns i tre sekunder. Resten räknar du i huvudet.", "You see the clock for three seconds. Count the rest in your head."), "op-small") : null, b] });
    }
    function go() {
      var t0 = performance.now(), d = digits("0,00"), q = false, sec = 0, b = el("div", { class: "op-round stop" }, [el("b", { text: L("Stopp!", "Stop!") })]);
      K.buzz(20); K.tone([[660, 0, 0.09]]);
      var m = K.screen({ cls: "op-tio2", bare: true, busy: true, main: [el("div", { class: "op-goal" }, [el("small", { text: L("Stanna på", "Stop at") + " " + T(GOAL) }), d]), b] });
      run = { t0: t0 };
      var set = function (c) { var x = T(c).split(""); if (x.length !== d.childNodes.length) { var n = digits(T(c)); d.replaceWith(n); d = n; } else x.forEach(function (ch, i) { if (d.childNodes[i].textContent !== ch) d.childNodes[i].textContent = ch; }); };
      var frame = function () {
        if (!run || run.t0 !== t0) return;
        var ms = performance.now() - t0;
        if (ms >= MAX) { stop(MAX); return; }
        if (ms < SHOW) { set(Math.floor(ms / 10)); if (Math.floor(ms / 1000) > sec) { sec++; K.tone([[520, 0, 0.05]]); } }
        else if (!q) { q = true; K.tone([[520, 0, 0.05]]); var n = digits(L("?,??", "?.??"), "hid"); d.replaceWith(n); d = n; }
        requestAnimationFrame(frame);
      };
      // the whole screen is the button: the finger can come down anywhere. The time is the time of the touch, not of this code.
      var hit = function (e) { if (!run || run.t0 !== t0 || K.root.querySelector(".op-ask")) return; var at = e.timeStamp > 0 && Math.abs(e.timeStamp - performance.now()) < 2000 ? e.timeStamp : performance.now(), ms = at - t0; if (ms < 600) return; if (e.cancelable) e.preventDefault(); stop(ms); };
      K.root.addEventListener("pointerdown", hit); run.off = function () { K.root.removeEventListener("pointerdown", hit); };
      b.setAttribute("role", "button"); b.setAttribute("tabindex", "0"); b.addEventListener("keydown", function (e) { if (e.key === " " || e.key === "Enter") { e.preventDefault(); hit(e); } });
      try { b.focus({ preventScroll: true }); } catch (e) {}
      void m; requestAnimationFrame(frame);
    }
    function end() { if (run) { run.off(); run = null; } }
    function stop(ms) {
      end(); var s = K.s, c = cs(ms), rec = K.rec("tio");
      cur()[s.r] = c; s.phase = "res"; s.rec = false;
      if (!s.best || miss(c) < miss(s.best.c)) s.best = { i: s.at, c: c };
      if (rec == null || miss(c) < miss(rec)) { s.rec = rec != null; K.rec("tio", c); }
      K.save(); var g = grade(c); K.buzz(g < 2 ? [20, 40, 20, 40, 120] : g < 4 ? [30, 50, 30] : 60); K.tone(g < 2 ? [[784, 0, 0.12], [1047, 0.12, 0.14], [1319, 0.26, 0.3]] : g < 4 ? [[660, 0, 0.1], [880, 0.1, 0.18]] : [[300, 0, 0.16, 0.6], [240, 0.15, 0.28, 0.6]]);
      sRes();
    }
    var WORDS = [[["Exakt! Det händer nästan aldrig.", "Exact! That almost never happens."]], [["Nästan omänskligt.", "Almost inhuman."], ["Har du en klocka i magen?", "Do you have a clock inside?"]], [["Ruskigt nära.", "Scary close."], ["Där satt den.", "Nailed it."]], [["Bra känsla.", "Good feeling."], ["Inte tokigt.", "Not bad at all."]],
      [["Du hade bråttom.", "You were in a hurry."], ["Lite väl ivrigt.", "A bit too eager."]], [["Bussen har inte ens kommit än.", "The bus has not even come yet."], ["Det där var mest uppvärmning.", "That was mostly a warm-up."]], [["Du tog det lugnt.", "You took it easy."], ["Fikapaus på vägen?", "A coffee break on the way?"]], [["God morgon!", "Good morning!"], ["Vi hann lägga ett pussel.", "We had time for a jigsaw puzzle."]]];
    function word(c) { var g = grade(c), l = WORDS[g < 4 ? g : g + (c > GOAL ? 2 : 0)]; return K.tx(l[c % l.length]); }
    function diffT(c) { var m = miss(c); return !m ? L("Exakt!", "Exact!") : F(c < GOAL ? L("{0} för tidigt", "{0} too early") : L("{0} för sent", "{0} too late"), T(m)); }
    function sRes() {
      var s = K.s, c = cur()[s.r], g = grade(c), last = s.n ? s.at >= s.n - 1 : false, foot = [];
      if (!s.n) {   // nobody has counted you yet: the phone goes on until you say that all have played
        foot.push(s.at < 9 ? K.main(L("Nästa person", "Next person"), function () { s.at++; s.t.push([]); s.phase = "ready"; K.save(); draw(); }, { "data-gia": "right" }) : K.main(L("Alla har kört", "All have played"), closeRound));
        if (!s.at) foot.push(K.sec(L("Försök igen", "Try again"), function () { s.t = [[]]; s.phase = "ready"; K.save(); draw(); })); else if (s.at < 9) foot.push(K.sec(L("Alla har kört", "All have played"), closeRound));
      } else if (last) foot.push(K.main(L("Se hur det gick", "See how it went"), closeRound));
      else foot.push(K.main(s.names ? F(L("Ge telefonen till {0}", "Give the phone to {0}"), K.nm(s.at + 1)) : L("Nästa person", "Next person"), function () { s.at++; if (!s.t[s.at]) s.t[s.at] = []; s.phase = "ready"; K.save(); draw(); }, { "data-gia": "right" }));
      K.screen({ cls: "op-tio3 g" + g, chip: s.n ? undefined : false, busy: !!(s.n || s.at || s.r), sub: sub(), main: [who(s.at), digits(T(c), "nat res"), el("h2", { class: "op-diff", text: diffT(c) }), p(word(c)), s.rec ? el("div", { class: "op-twist", "data-gi": "trophy", text: L("Nytt rekord på den här telefonen", "New record on this phone") }) : s.best && (s.t.length > 1 || s.r) ? p(F(L("Närmast hittills: {0}, {1}", "Closest so far: {0}, {1}"), K.nm(s.best.i), T(s.best.c)), "op-small") : null], foot: foot });
    }
    function closeRound() { var s = K.s; if (!s.n) { s.n = s.t.length; K.setTable({ n: s.n, names: null }); } s.phase = "round"; K.save(); draw(); }
    function row(x, k, val, sub2) { return el("div", { class: "op-rk" + (k ? "" : " first"), role: "listitem", style: "--i:" + k }, [el("b", { class: "op-rkn", text: String(k + 1) }), K.av(x.i, "op-avs"), el("span", { class: "op-rkt", text: K.nm(x.i), "data-fit": "18,16,14", "data-lines": "2" }), el("span", { class: "op-rkv" }, [el("b", { text: val }), el("small", { text: sub2 })])]); }
    function sRound() {   // the end of the game, and the door to one more round. More than four people = the list needs the room: one line on top
      var s = K.s, many = s.r > 0, l = many ? total(s.t) : byRound(s.t, 0), won = l[0], alone = l.length < 2, big = l.length < 5;
      var head = alone ? T(many ? won.m : won.c) : F(L("{0} vann!", "{0} won!"), K.nm(won.i)), water = alone ? null : p(F(L("{0} hämtar vatten till bordet.", "{0} gets water for the table."), K.nm(l[l.length - 1].i)), big ? "" : "op-left");
      K.ended(s.n); K.s = s; K.S.sound.play("win"); K.buzz([20, 40, 20]);   // it is over: the tile in the sheet does not say "Fortsätt". "En runda till" saves it again
      K.screen({ cls: "op-tio5", sub: many ? F(L("{0} rundor", "{0} rounds"), s.r + 1) : null, main: [big ? el("div", { class: "op-win" }, [K.av(won.i, "op-avx"), K.big(head, { cls: "op-st op-in1", fit: "48,42,36,30", lines: 2 }),
          p(many ? F(L("Bara {0} sekunder fel på {1} rundor.", "Only {0} seconds off in {1} rounds."), T(won.m), s.r + 1) : diffT(won.c))]) : el("h1", { class: "op-q", text: head }),
        alone ? null : el("div", { class: "op-ranks", role: "list" }, l.map(function (x, k) { return many ? row(x, k, T(x.m), L("fel totalt", "off in total")) : row(x, k, T(x.c), diffT(x.c)); })), water],
        foot: [K.main(L("En runda till", "One more round"), function () { s.r++; s.at = 0; s.phase = "ready"; K.s = s; K.began(s.n); K.save(); draw(); }, { "data-gi": "again" }), big ? K.sec(L("Byt spel", "Another game"), K.others) : null] });   // "Byt spel" stands in the menu too
    }
    function draw() { var ph = K.s.phase; if (ph === "res") sRes(); else if (ph === "round" || ph === "end") sRound(); else sReady(); }
    return { start: start, resume: draw, hide: function () { if (run) { end(); K.s.phase = "ready"; K.save(); sReady(L("Telefonen somnade mitt i. Kör samma tur igen.", "The phone fell asleep. Play the same turn again.")); } },
      who: function () { K.who({ min: 2, max: 10, force: true, ok: function (n, names) { var s = K.s; if (s && s.n === n) { s.names = names; K.save(); draw(); } else start(); } }); },
      _run: function () { return run; }, how: [["Tryck på Starta. Klockan syns i tre sekunder.", "Tap Start. You see the clock for three seconds."], ["Räkna i huvudet och tryck var som helst på skärmen vid 10,00.", "Count in your head and tap anywhere on the screen at 10.00."], ["Skicka telefonen vidare. Närmast vinner. Kör en runda till om ni vill, då räknas felen ihop.", "Pass the phone on. The closest one wins. Play one more round if you like, then the misses add up."]] };
  }
  PN.onephone.reg("tio", make, { cs: cs, miss: miss, fmt: fmt, grade: grade, byRound: byRound, total: total });
})();
