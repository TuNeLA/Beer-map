/* PintsNow — Gissa gänget (Vem i gänget? · Jag har aldrig · Hellre eller?): round screens (PN.spelGames.vem/aldrig/hellre/gissa, lazy; js/spel.js loads it with js/spel-ui.js).
   Lane bgissa (I-164 Wave B, ops plan/games/t2: SYNTHESIS §1 row 3, T02 vem, T03 aldrig, T04 hellre, T19 feel, T20-05): ONE game, three modes.
   Every round: 1) you answer in secret (or Passa), 2) you GUESS THE GANG (hellre: which side most pick; aldrig: how many have done
   it; vem: whom the gang picks), 3) a staged reveal on every phone: the answers (timeline), then the host taps "Vem gissade rätt?"
   (server step pub.rv, gissa_step) and every phone shows the right guessers and the points. Points ONLY for good guesses
   (server 0561 olnu_gissa_close): no penalty and no point for the smaller side, for "Jag har" or for the most named player.
   Aldrig: one of the "Jag har" players MAY tell the story (an offer, pass is OK). The last round shows the game titles.
   The guess is sent BEFORE the answer (gissa_guess, then spel_act 'vote'), so the answer that closes the round never beats its
   own guess. An old server (no gissa_guess) = answer only, as before; no penalty text in any case.
   New cards: js/spel-gissa-cards.js (PN.spelGissaCards), added to the END of SPEL_CARDS.vem/aldrig/hellre once (merge()).
   A round is drawn only after that merge, so every phone maps the dealt index through the same list.
   K = the room kit of js/spel-ui.js (helpers + live getters K.st / K.A / K.root). API: round(body, foot), watch(body, d),
   endCard(d) (the titles card for the end screen), scored(d) (true = the scores are guess points, not penalties). */
(function () {
  "use strict";
  var K = null, C, F, L, TX, act, buzz, canForce, el, ix, people, scoreboard;   // the room kit (make sets it once)
  function S() { return window.PN && PN.gameshell; }
  function feel(kind, t) { var s = S(); if (s) s.feel(kind, t); else buzz(10); }

  /* ---------- the new cards (js/spel-gissa-cards.js) ---------- */
  var loading = null, noCards = false;
  function merge() {
    var A = window.SPEL_CARDS, G = PN.spelGissaCards;
    if (!A || !G) return false;
    if (A.__gissa) return true;
    ["vem", "aldrig", "hellre"].forEach(function (id) { var l = A[id] || (A[id] = []); (G[id] || []).forEach(function (c) { l.push(c); }); });
    var hot = A.hot || (A.hot = {}), hv = hot.vem || (hot.vem = []);
    ((G.soft && G.soft.vem) || []).forEach(function (i) { if (hv.indexOf(i) < 0) hv.push(i); });   // T02-03: opt-in only
    A.__gissa = 1;
    return true;
  }
  function cardsSrc() { var n = document.querySelector('script[type="text/x-lazy"][src*="spel-gissa-cards"]'); return n ? n.getAttribute("src") : "./js/spel-gissa-cards.js"; }
  function loadCards() {
    if (loading || merge() || noCards || !window.PN || !PN.load) return;
    loading = PN.load(cardsSrc(), { test: function () { return !!PN.spelGissaCards; } }).then(function () { loading = null; merge(); redraw(); },
      function () { loading = null; noCards = true; redraw(); });   // offline: play with the old cards (their indexes are the same everywhere)
  }
  function ready() { if (merge() || noCards) return true; loadCards(); return false; }
  function redraw() { if (K && K.st && K.st.view === "room" && K.st.d && GAMES[K.st.d.game]) K.render(); }
  var GAMES = { vem: 1, aldrig: 1, hellre: 1 };

  /* ---------- texts (sv + en; built once by make(), with the kit's L) ---------- */
  var T = null;
  function texts() { return {
    step1: L("Svara i hemlighet. Sen gissar du gänget.", "Answer in secret. Then guess the gang."),
    hasDone: L("Har du gjort det?", "Have you done it?"), did: L("Det har jag gjort", "I have done it"), didnt: L("Aldrig gjort", "Never done it"),
    pickOne: L("Tryck på den som passar bäst.", "Tap the one who fits best."),
    yours: L("Ditt svar: {0}", "Your answer: {0}"), change: L("Ändra", "Change"), passed: L("Du passade", "You passed"),
    gH: L("Gissa gänget", "Guess the gang"),
    gHellre: L("Vad väljer de flesta?", "What do most pick?"), gAldrig: L("Hur många av er {0} har gjort det?", "How many of you {0} have done it?"),
    gVem: L("Vem tror du att gänget väljer?", "Who do you think the gang picks?"), skip: L("Hoppa över gissningen", "Skip the guess"),
    you: L("Du", "You"), myGuess: L("Din gissning: {0}", "Your guess: {0}"), noGuess: L("Ingen gissning", "No guess"),
    sending: L("Skickar ditt svar…", "Sending your answer…"),
    sent: L("Klart! Du kan ändra tills alla svarat.", "Done! You can change until everyone has answered."),
    rightPts: L("Rätt gissning ger 1 poäng. Inga straff.", "A right guess gives 1 point. No penalties."),
    // reveal A
    bHellre: L("Gänget har valt…", "The gang has picked…"), most: L("Flest valde", "Most picked"), tie: L("Dött lopp!", "A dead heat!"),
    tieS: L("Lika många på varje sida.", "The same number on each side."), unan: L("Enigt!", "Unanimous!"), unanS: L("Hela gänget valde samma.", "The whole gang picked the same."),
    ofN: L("{0} av {1}", "{0} of {1}"), soAns: L("Så svarade ni", "How you answered"),
    bAldrig: L("Hur många har gjort det?", "How many have done it?"), haveK: L("Har gjort det", "Have done it"), neverK: L("Aldrig", "Never"),
    haveList: L("Har gjort det: {0}", "Have done it: {0}"), nobodyHas: L("Ingen har gjort det. Inte än.", "Nobody has done it. Not yet."),
    passN: L("{0} passade.", "{0} passed."),
    bVem: L("Gänget pekar ut…", "The gang points at…"), picked: L("Gänget valde", "The gang picked"), noVotes: L("Ingen röstade", "Nobody voted"),
    fun: L("Bara på skoj. Ingen tar straff.", "Just for fun. Nobody takes a penalty."),
    // reveal B
    stepBtn: L("Vem gissade rätt?", "Who guessed right?"), stepWait: L("{0} visar vem som gissade rätt.", "{0} shows who guessed right."),
    bWho: L("Vem gissade rätt?", "Who guessed right?"), rightN: L("{0} av {1} gissade rätt", "{0} of {1} guessed right"),
    truthH: L("Rätt svar: {0}", "Right answer: {0}"), truthTie: L("Dött lopp, så ingen kunde ha rätt.", "A dead heat, so nobody could be right."),
    pts: L("Poäng", "Points"), story: L("{0}, vill du berätta? Gänget får ställa en fråga. Pass är helt okej.", "{0}, want to tell the story? The gang may ask one question. Passing is fine."),
    youRight: L("Du gissade rätt! +{0}", "You guessed right! +{0}"), youWrong: L("Fel gissning den här gången.", "Wrong guess this time."),
    lone: L("+1 extra: ensam på din sida och ändå rätt.", "+1 extra: alone on your side and still right."),
    titlesH: L("Kvällens titlar", "Tonight's titles"), tMind: L("Tankeläsaren", "The mind reader"), tOdd: L("Udda fågeln", "The odd bird"),
    tVoice: L("Gängets röst", "Voice of the gang"), tNone: L("Inga gissningar än.", "No guesses yet."), guessesN: L("{0} rätt", "{0} right"),
    oddN: L("{0} gånger mot gänget", "{0} times against the gang"), majN: L("{0} gånger med gänget", "{0} times with the gang")
  }; }

  /* ---------- my answer + guess this round (kept on this phone; the server has them too) ---------- */
  var mem = {};
  function rkey(d) { return d.id + ":" + (d.game_no | 0) + ":" + (d.round | 0); }
  function loc(d) {
    var k = rkey(d);
    if (!mem[k]) { var o = null; try { o = JSON.parse(sessionStorage.getItem("olnu.gissa") || "null"); } catch (e) {} mem = {}; mem[k] = o && o.k === k ? o : { k: k }; }
    return mem[k];
  }
  function save(o) { try { sessionStorage.setItem("olnu.gissa", JSON.stringify({ k: o.k, ans: o.ans, g: o.g, gs: o.gs })); } catch (e) {} }
  function gissaOn(d) { return !!d.v557 && !(K.st && K.st.noGissa); }
  function missing(err) { var m = String(err && (err.code || "") + " " + (err.message || err) || ""); return /PGRST202|Could not find|does not exist|404/i.test(m); }
  function send(d, ans, g) {
    var o = loc(d), A = K.A;
    o.ans = ans; o.g = g; o.edit = false; o.picked = false; o.gs = g != null ? 1 : 0; save(o);
    feel("vote");
    // R-41: both requests go again until the server has them (S().sure), as long as this round is open. "Klart!" comes from the
    // server's view only (me.mine). sid = this answer: a newer one stops the older retries.
    var sid = o.sid = (o.sid | 0) + 1, open = function () { var c = K.st && K.st.d; return !!c && rkey(c) === o.k && c.phase === "vote" && o.sid === sid; };
    var sure = S() && S().sure ? function (fn) { return S().sure(fn, open, function () { if (K.netSlow) K.netSlow(); }); } : function (fn) { return fn(); };
    var first = g != null && gissaOn(d) && A && A.rpc ? sure(function () { return A.rpc("gissa_guess", { p_room: d.id, p_val: String(g) }); }).then(function (r) {
      if (!r) return;
      if (r && r.error) { if (missing(r.error) && K.st) K.st.noGissa = true; o.g = null; o.gs = 0; save(o); }
    }, function () { o.g = null; o.gs = 0; save(o); }) : Promise.resolve();
    o.sending = true; K.render();   // at once: "Ditt svar" + "Din gissning" (two short requests follow)
    var done = function () { if (o.sid === sid) o.sending = false; };
    return first.then(function () { return open() ? act("vote", ans) : null; }).then(function () { done(); if (K.st && K.st.view === "room" && K.st.d && rkey(K.st.d) === o.k && K.st.d.phase === "vote") K.render(); }, function () { done(); K.render(); });
  }
  // after a reload: ask the server for my guess once (gissa_guess with no value = read)
  function fetchGuess(d, o) {
    if (o.asked || o.g != null || !gissaOn(d) || !K.A || !K.A.rpc) return;
    o.asked = true;
    K.A.rpc("gissa_guess", { p_room: d.id, p_val: null }).then(function (r) {
      var x = r && !r.error ? (K.A.parseData ? K.A.parseData(r.data) : r.data) : null;
      if (x && x.g != null && rkey(d) === o.k) { o.g = String(x.g); o.gs = 1; save(o); redraw(); }
      else if (r && r.error && missing(r.error) && K.st) K.st.noGissa = true;
    }, function () {});
  }

  function prompt(d) {
    var c = C(), i = ix(d.game, d.pub.prompt | 0);
    if (d.game === "vem") return c.vem[i] || L("Vem i gänget…?", "Who in the gang…?");
    if (d.game === "aldrig") return c.aldrig[i] || L("Jag har aldrig…", "Never have I ever…");
    return (c.hellre[i] || ["A", "B"]);
  }
  function nameOf(d, k) { if (k === (d.me || {}).k) return T.you; var p = (d.players || []).filter(function (x) { return x.k === k; })[0]; return p ? p.name : "?"; }
  function ansText(d, v) {
    if (v === "p") return T.passed;
    if (d.game === "hellre") { var pr = prompt(d); return v === "a" ? pr[0] : v === "b" ? pr[1] : "?"; }
    if (d.game === "aldrig") return v === "y" ? T.did : T.didnt;
    return nameOf(d, v);
  }
  function guessText(d, g) {
    if (g == null) return T.noGuess;
    if (d.game === "hellre") return ansText(d, g);
    if (d.game === "aldrig") return String(g);
    return nameOf(d, g);
  }

  /* ---------- the answer phase ---------- */
  function ab(i) { return el("i", { class: "gg-ab gg-ab-" + (i ? "b" : "a"), "aria-hidden": "true", text: i ? "B" : "A" }); }   // the reveal says who picked A and who B
  function cardTop(body, d) {
    var pr = prompt(d);
    if (d.game === "hellre") {
      body.appendChild(el("p", { class: "sp-kicker", text: L("Hellre…", "Would you rather…") }));
      return pr;
    }
    body.appendChild(el("div", { class: "sp-prompt" }, [el("p", { text: pr })]));
    if (d.game === "aldrig") body.appendChild(el("p", { class: "sp-kicker gg-kick", text: T.hasDone }));
    return pr;
  }
  function pollGame(body, foot) {
    var d = K.st.d;
    if (!ready()) { body.appendChild(el("p", { class: "sp-muted", role: "status", text: L("Laddar korten…", "Loading the cards…") })); return; }
    if (d.phase === "vote") { voteView(body, foot, d); return; }
    resultView(body, foot, d);
  }
  function voteView(body, foot, d) {
    var me = d.me || {}, mine = me.mine == null ? null : String(me.mine), o = loc(d), on = gissaOn(d);
    var waiting = (d.players || []).filter(function (p) { return p.on && !p.done; }).length;
    if (o.sending && o.ans != null) doneView(body, d, o.ans, o, on);
    else if (mine != null && !o.edit) {
      if (o.ans == null) o.ans = mine;
      fetchGuess(d, o);
      doneView(body, d, mine, o, on);
    } else if (on && o.ans != null && o.picked) guessView(body, d, o);
    else answerView(body, d, o, on);
    body.appendChild(el("p", { class: "sp-muted", role: "status", text: F(TX.waitN, waiting) }));
    body.appendChild(people(d, { done: true }));
    if (canForce(d)) foot.appendChild(el("button", { type: "button", class: "sp-sec", text: TX.force, onclick: function () { act("force"); } }));
  }
  function choose(d, o, on, v) {
    if (!on) { send(d, v, null); return; }   // an old server: the answer only, as before
    o.ans = v; o.picked = true; feel("tap"); K.render();
  }
  function answerView(body, d, o, on) {
    var pr = cardTop(body, d), cur = o.ans;
    if (on) body.appendChild(el("p", { class: "sp-muted gg-step1", text: T.step1 }));
    if (d.game === "hellre") {
      var two = el("div", { class: "sp-two" });
      ["a", "b"].forEach(function (k, i) {
        two.appendChild(el("button", { type: "button", class: "sp-opt sp-opt-" + k + (cur === k ? " on" : ""), "aria-pressed": String(cur === k), onclick: function () { choose(d, o, on, k); } }, [ab(i), el("span", { text: pr[i] })]));
        if (!i) two.appendChild(el("span", { class: "sp-or", text: TX.or }));
      });
      body.appendChild(two);
    } else if (d.game === "aldrig") {
      body.appendChild(el("div", { class: "sp-yn" }, [
        el("button", { type: "button", class: "sp-opt sp-y" + (cur === "y" ? " on" : ""), "aria-pressed": String(cur === "y"), "data-gi": "hand", text: T.did, onclick: function () { choose(d, o, on, "y"); } }),
        el("button", { type: "button", class: "sp-opt sp-n" + (cur === "n" ? " on" : ""), "aria-pressed": String(cur === "n"), "data-gi": "angel", text: T.didnt, onclick: function () { choose(d, o, on, "n"); } })
      ]));
    } else {
      body.appendChild(el("p", { class: "sp-muted", text: T.pickOne }));
      var grid = el("div", { class: "sp-names" });
      (d.players || []).filter(function (p) { return !p.is_me; }).forEach(function (p) {
        grid.appendChild(el("button", { type: "button", class: "sp-name" + (cur === p.k ? " on" : "") + (p.on ? "" : " off"), "aria-pressed": String(cur === p.k), text: p.name,
          onclick: function () { choose(d, o, on, p.k); } }));
      });
      body.appendChild(grid);
    }
    if (d.v557) body.appendChild(el("button", { type: "button", class: "sp-sec sp-pass" + (cur === "p" ? " on" : ""), "aria-pressed": String(cur === "p"), text: TX.pass,
      onclick: function () { choose(d, o, on, "p"); } }));
  }
  function guessView(body, d, o) {
    var pr = prompt(d), n = (d.players || []).length, box = el("div", { class: "gg-guess", role: "group", "aria-label": T.gH });
    body.appendChild(el("div", { class: "sp-prompt small" }, [el("p", { text: d.game === "hellre" ? pr[0] + " – " + TX.or + " – " + pr[1] : pr })]));
    body.appendChild(el("p", { class: "sp-ok gg-mine" }, [F(T.yours, ansText(d, o.ans)) + " · ",
      el("button", { type: "button", class: "sp-sec gg-change", text: T.change, onclick: function () { o.picked = false; K.render(); } })]));
    box.appendChild(el("h3", { class: "sp-h", "data-gi": "target", text: T.gH }));
    var go = function (g) { send(d, o.ans, g); };
    if (d.game === "hellre") {
      box.appendChild(el("p", { class: "sp-kicker", text: T.gHellre }));
      var two = el("div", { class: "sp-two gg-two" });
      ["a", "b"].forEach(function (k, i) {
        two.appendChild(el("button", { type: "button", class: "sp-opt gg-g sp-opt-" + k, "data-g": k, onclick: function () { go(k); } }, [ab(i), el("span", { text: pr[i] })]));
        if (!i) two.appendChild(el("span", { class: "sp-or", text: TX.or }));
      });
      box.appendChild(two);
    } else if (d.game === "aldrig") {
      box.appendChild(el("p", { class: "sp-kicker", text: F(T.gAldrig, n) }));
      var seg = el("div", { class: "sp-seg gg-seg", role: "group", "aria-label": F(T.gAldrig, n) });
      for (var i = 0; i <= n; i++) (function (v) { seg.appendChild(el("button", { type: "button", class: "gg-g", "data-g": String(v), text: String(v), onclick: function () { go(v); } })); })(i);
      box.appendChild(seg);
    } else {
      box.appendChild(el("p", { class: "sp-kicker", text: T.gVem }));
      var grid = el("div", { class: "sp-names" });
      (d.players || []).forEach(function (p) {
        grid.appendChild(el("button", { type: "button", class: "sp-name gg-g" + (p.is_me ? " me" : ""), "data-g": p.k, text: p.is_me ? T.you : p.name, onclick: function () { go(p.k); } }));
      });
      box.appendChild(grid);
    }
    box.appendChild(el("p", { class: "sp-muted", text: T.rightPts }));
    box.appendChild(el("button", { type: "button", class: "sp-sec gg-skip", text: T.skip, onclick: function () { send(d, o.ans, null); } }));
    body.appendChild(box);
  }
  function doneView(body, d, mine, o, on) {
    var wait = !!o.sending;   // R-41: not "Klart!" and no green tick before the server has the answer
    cardTop(body, d);
    body.appendChild(el("div", { class: "gg-done" + (wait ? " gg-sending" : ""), role: "status" }, [
      el("p", { class: wait ? "gg-w" : "sp-ok", "data-gi": wait ? "wait" : "ok", text: F(T.yours, ansText(d, mine)) }),
      on ? el("p", { class: (wait ? "gg-w" : "sp-ok") + " gg-myguess", "data-gi": "target", text: F(T.myGuess, guessText(d, o.g)) }) : null,
      el("p", { class: "sp-muted", text: wait ? T.sending : on ? T.sent : TX.voted })]));
    body.appendChild(el("button", { type: "button", class: "sp-sec gg-change", text: T.change, onclick: function () { o.edit = true; o.picked = false; o.ans = mine; K.render(); } }));
  }

  /* ---------- the result: staged reveal on every phone ---------- */
  function names(l) { return (l || []).map(function (p) { return p.name; }).filter(Boolean); }
  function beatsA(d, res) {
    var n = 0, pass = res.pass | 0;
    if (d.game === "hellre") {
      var pr = prompt(d), a = res.a || [], b = res.b || [], na = a.length, nb = b.length; n = na + nb;
      var win = na > nb ? pr[0] : nb > na ? pr[1] : null, one = n > 1 && (na === 0 || nb === 0);
      return [{ k: "build", text: T.bHellre },
        { k: "focus", kick: one ? T.unan : win ? T.most : "", text: win || T.tie, sub: one ? T.unanS : win ? F(T.ofN, Math.max(na, nb), n) : T.tieS },
        { k: "bars", rows: [{ name: "A · " + pr[0], n: na }, { name: "B · " + pr[1], n: nb }] },
        { k: "chips", title: T.soAns, items: a.map(function (p) { return { from: p.name, to: "A" }; }).concat(b.map(function (p) { return { from: p.name, to: "B" }; })) }
      ].concat(pass ? [{ k: "line", text: F(T.passN, pass) }] : []);
    }
    if (d.game === "aldrig") {
      var y = res.yes || [], no = res.no || []; n = y.length + no.length;
      return [{ k: "build", text: T.bAldrig },
        { k: "focus", kick: T.haveK, text: F(T.ofN, y.length, n), sub: "" },
        { k: "bars", rows: [{ name: T.haveK, n: y.length }, { name: T.neverK, n: no.length }] },
        { k: "line", text: (y.length ? F(T.haveList, names(y).join(", ")) + "." : T.nobodyHas) + (pass ? " " + F(T.passN, pass) : "") }];
    }
    var counts = res.counts || [], top = res.top || [];
    var tops = counts.filter(function (c) { return top.indexOf(c.k) >= 0; }).map(function (c) { return c.name; }).filter(Boolean);
    return [{ k: "build", text: T.bVem },
      { k: "focus", kick: tops.length ? T.picked : "", name: tops.length === 1 ? tops[0] : null, text: tops.length ? tops.join(" & ") : T.noVotes, sub: T.fun },
      { k: "bars", rows: counts.filter(function (c) { return c.name; }).map(function (c) { return { name: c.name, n: c.n }; }) }].concat(pass ? [{ k: "line", text: F(T.passN, pass) }] : []);
  }
  function truthText(d, gs) {
    if (d.game === "vem") return F(T.truthH, (gs.truth || []).map(function (k) { return nameOf(d, k); }).join(" & ") || "–");
    if (gs.truth == null) return T.truthTie;
    return F(T.truthH, d.game === "hellre" ? ansText(d, gs.truth) : String(gs.truth));
  }
  function beatsB(d, gs) {
    var right = (gs.right || []).filter(function (p) { return p.name; }), out = [{ k: "build", text: T.bWho },
      { k: "focus", kick: T.gH, text: F(T.rightN, right.length, gs.ng | 0), sub: truthText(d, gs) }];
    if (right.length) out.push({ k: "chips", title: T.pts, items: right.map(function (p) { return { from: p.name, to: "+" + (p.p | 0) }; }) });
    if (d.game === "aldrig" && gs.story_name) out.push({ k: "line", text: F(T.story, gs.story_name) });
    out.push({ k: "react" });
    return out;
  }
  function plainBeats(box, beats) {   // no shell (should not happen): the same content, no motion
    beats.forEach(function (b) { if (b.k === "react" || b.k === "build") return; box.appendChild(el("p", { class: "gs-line", text: [b.kick, b.text || b.name, b.sub].filter(Boolean).join(" · ") || (b.rows || []).map(function (r) { return r.name + " " + r.n; }).join(", ") })); });
    return box;
  }
  function reveal(key, beats) { var s = S(); return s ? s.reveal({ key: key, beats: beats, cls: "gg-rv" }) : plainBeats(el("div", { class: "gg-rv" }), beats); }
  function resultView(body, foot, d) {
    var res = d.pub.res || {}, gs = res.gs || null, rv = d.pub.rv | 0, k = rkey(d), me = d.me || {};
    var pr = prompt(d);
    body.appendChild(el("div", { class: "sp-prompt small" }, [el("p", { text: d.game === "hellre" ? pr[0] + " – " + TX.or + " – " + pr[1] : pr })]));
    var a = reveal("gg:a:" + k, beatsA(d, res));
    a.classList.add("gg-a"); body.appendChild(a);
    if (gs && rv >= 1) {
      var b = reveal("gg:b:" + k, beatsB(d, gs));
      b.classList.add("gg-b"); body.appendChild(b);
      var mine = (gs.right || []).filter(function (p) { return p.k === me.k; })[0], wrong = (gs.wrong || []).some(function (p) { return p.k === me.k; });
      if (mine) body.appendChild(el("p", { class: "sp-ok gg-you", "data-gi": "star", text: F(T.youRight, mine.p | 0) + ((mine.p | 0) > 1 ? " " + T.lone : "") }));
      else if (wrong) body.appendChild(el("p", { class: "sp-muted gg-you", text: T.youWrong }));
      body.appendChild(scoreboard(d.pub.board || d.players, false, false));
      if (d.round >= d.goal) body.appendChild(endCard(d));
    }
    if (gs && rv < 1) {
      foot.appendChild(el("button", { type: "button", class: "sp-main sp-lead gs-main gg-step", "data-gi": "target", text: T.stepBtn, onclick: function (e) { e.currentTarget.disabled = true; step(d); } }));
      return;
    }
    foot.appendChild(el("button", { type: "button", class: "sp-main sp-lead", text: d.round >= d.goal ? TX.toEnd : TX.next, onclick: function (e) { e.currentTarget.disabled = true; act("next"); } }));
  }
  function step(d) {
    var A = K.A; if (!A || !A.rpc) return;
    A.rpc("gissa_step", { p_room: d.id, p_step: 1 }).then(function (r) {
      var v = r && !r.error ? (A.parseData ? A.parseData(r.data) : r.data) : null, st = K.st;
      if (v && v.id && st && st.room === v.id) { st.d = v; st.v = v.v; K.render(); return; }
      if (r && r.error && missing(r.error) && st && st.d) { st.d.pub.rv = 1; K.render(); return; }   // no server step: show it here
      if (r && r.error && A.toast) A.toast(TX.err.x, { err: true, id: "spel" });
      K.render();
    }, function () { K.render(); });
  }

  /* ---------- end titles (from the server's game stats pub.gstat: right guesses, answers with / against the gang) ---------- */
  function best(list, f) {
    var mx = 0; list.forEach(function (p) { mx = Math.max(mx, f(p) | 0); });
    return mx > 0 ? { n: mx, names: list.filter(function (p) { return (f(p) | 0) === mx && p.name; }).map(function (p) { return p.name; }) } : null;
  }
  function endCard(d) {
    var list = (d.pub && d.pub.gstat) || [], box = el("div", { class: "gs-titles gg-titles", role: "list", "aria-label": T.titlesH });
    var rows = [[T.tMind, best(list, function (p) { return p.r; }), T.guessesN]];
    if (d.game !== "vem") rows.push([T.tOdd, best(list, function (p) { return p.odd; }), T.oddN], [T.tVoice, best(list, function (p) { return p.maj; }), T.majN]);
    rows.forEach(function (r) { if (r[1] && r[1].names.length) box.appendChild(el("div", { role: "listitem", class: "gs-title" }, [el("small", { text: r[0] }), el("b", { text: r[1].names.join(" & ") }), el("small", { text: F(r[2], r[1].n) })])); });
    if (!box.childNodes.length) box.appendChild(el("p", { class: "sp-muted", text: T.tNone }));
    return el("div", { class: "gg-end" }, [el("h3", { class: "sp-h", text: T.titlesH }), box]);
  }

  var api = { round: pollGame, endCard: endCard, scored: function (d) { return !!(d && d.pub && d.pub.gstat); },
    watch: function (body, d) {
      if (!ready()) return;
      var pr = prompt(d);
      body.appendChild(el("div", { class: "sp-prompt" }, [el("p", { text: d.game === "hellre" ? pr[0] + " – " + TX.or + " – " + pr[1] : pr })]));
    },
    _merge: merge, _beatsA: function (d) { return beatsA(d, d.pub.res || {}); }, _beatsB: function (d) { return beatsB(d, (d.pub.res || {}).gs || {}); } };
  function make(k) {
    if (!K) { K = k; C = k.C; F = k.F; L = k.L; TX = k.TX; act = k.act; buzz = k.buzz; canForce = k.canForce; el = k.el; ix = k.ix; people = k.people; scoreboard = k.scoreboard; T = texts(); }
    loadCards();
    return api;
  }
  var reg = PN.spelGames = PN.spelGames || {};
  reg.vem = make;
  reg.aldrig = make;
  reg.hellre = make;
  reg.gissa = make;
  // The first tap in the games sheet (#sp: the hub, a mode pick, a lobby) loads the cards, so the host's start counts them (np).
  // Not at boot: this file is an x-lazy script that boot.js loads after every page load (pack P2: no extra network file).
  document.addEventListener("click", function first(e) {
    var t = e.target; if (!t || !t.closest || !t.closest("#sp")) return;
    document.removeEventListener("click", first, true); loadCards();
  }, true);
})();
