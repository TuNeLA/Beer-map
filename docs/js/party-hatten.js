/* PintsNow — Bluffen (game id "hatten"; was "Namn i hatten"): party room screens (PN.partyGames.hatten, lazy; js/party.js loads it).
   Lane b0shell moved it here 1:1. Lane bflock (I-164 Wave B; ops plan/games/t2 T08, T17 §4.1, SYNTHESIS §1 #7): a Fibbage / Psych
   loop on the server (0564, pub.pk = "b"): a true fact with a blank → everyone writes a fake (a fake = the truth is refused) →
   everyone picks what they think is true among the fakes + the truth → the staged reveal on EVERY phone (the host steps or plays
   it: fakes with the fewest fooled first, each with its writers and who fell for it; the truth last) → +2 for the truth, +1 per
   friend fooled; the best bluff of the round: ties shared, nobody fooled = no crown (T08-03/05/06/08/10/17). Soft timers from the
   server start time (pub.t0). Facts: js/party-bluffen-q.js (true facts, no real people, no brands). Rooms an old phone started
   (pk "t") still play the old way (legacy part at the end). The game id stays "hatten" (server allow lists, push, joins).
   p(main, d) = a player phone, h(main, d, foot) = the host phone, opts / start / stop: see party-ui. K = the room kit.
   Icons: CSS (gameshell.css [data-gi] / [data-gia]); no emoji in JS strings. */
(function () {
  "use strict";
  var K = null, H, P, L, act, btn, chipOpt, el, endHostFoot, endPlayer, lookUp, pick, progress, render, rnd, scoreboard, textInput, winnerBanner;   // the room kit
  var USED = "olnu.bluffUsed", SRC = "./js/party-bluffen-q.js";
  var autoT = null, ui = { paused: false, confirm: "", fired: "", fake: {} };

  function S() { return window.PN && PN.gameshell; }
  function BQ() { return window.PN && PN.partyQ && PN.partyQ.bluffen; }
  function F(s) { var a = arguments; return String(s).replace(/\{(\d)\}/g, function (m, i) { var v = a[+i + 1]; return v == null ? "" : v; }); }
  function store() { try { return window.OLNU_STORE != null ? !!window.OLNU_STORE : document.documentElement.classList.contains("olnu-store"); } catch (e) { return false; } }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, ""); }
  function names(list) { return (list || []).map(function (w) { return w.name; }).join(", "); }

  /* ---------- facts (js/party-bluffen-q.js) ---------- */
  function loadQ() {
    if (BQ() || loadQ.p) return;
    var n = document.querySelector('script[type="text/x-lazy"][src*="party-bluffen-q.js"]');
    try { loadQ.p = window.PN && PN.load ? PN.load(n ? n.getAttribute("src") : SRC, { test: function () { return !!BQ(); } }) : null; } catch (e) { loadQ.p = null; }
  }
  function pickFacts(n) {
    var all = (BQ() && BQ().facts) || [], st = store(), used, u;
    try { used = JSON.parse(localStorage.getItem(USED) || "[]") || []; } catch (e) { used = []; }
    var idx = all.map(function (f, i) { return i; }).filter(function (i) { return !(st && all[i][3] === "a"); });
    var fresh = idx.filter(function (i) { return used.indexOf(i) < 0; });
    if (fresh.length < n) { used = []; fresh = idx; }
    u = K.shuffle(fresh).slice(0, n);
    try { localStorage.setItem(USED, JSON.stringify(used.concat(u).slice(-300))); } catch (e) {}
    return u.map(function (i) { var f = all[i]; return "b|" + f[0] + "|" + f[1] + "|" + (f[2] || ""); });
  }
  // the phone knows the facts too: a fake that is the truth gets the message at once (the server refuses it too, 0564 H3)
  function isTruth(prompt, v) {
    var f = ((BQ() && BQ().facts) || []).filter(function (x) { return x[0] === prompt; })[0];
    if (!f) return false;
    return [f[1]].concat(String(f[2] || "").split(";")).some(function (t) { return t && norm(t) === norm(v); });
  }

  // lobby settings (party-ui optionsUI) and the start data (party-ui startGame)
  function opts(box, p) {
    loadQ();
    box.appendChild(chipOpt(L("Rundor", "Rounds"), "hrounds", [3, 5, 7], (p.hrounds | 0) || 5));
    box.appendChild(chipOpt(L("Tid", "Time"), "btime", [0, 45, 60, 90], p.btime == null ? 60 : p.btime | 0, function (v) { return v ? v + " s" : L("Av", "Off"); }));
  }
  function start(data, p, nm) {
    var n = (p.hrounds | 0) || 5;
    data.opts.btime = p.btime == null ? 60 : p.btime | 0;
    var b = BQ() ? pickFacts(n) : [];
    if (b.length >= 3) { data.list = b; return; }
    // the fact file did not load: the old written round (the server plays it the old way)
    var t = pick("hatten-t", (K.C.hatten || []).filter(function (x) { return x.slice(0, 2) === "t|"; }), n);
    data.list = t.filter(Boolean).map(function (x) { return x.replace(/\{namn\}/g, function () { return rnd(nm) || "Någon"; }); });
  }

  /* ---------- pieces ---------- */
  function timerBox(d, host) {
    var o = d.opts || {}, s = o.btime == null ? 0 : o.btime | 0, pub = d.pub || {};
    if (d.phase === "vote" && s) s = Math.min(30, s);
    if (!s || !pub.t0 || !S() || (d.phase !== "write" && d.phase !== "vote")) return null;
    if (d.__off == null) d.__off = (Date.parse(d.now) || Date.now()) - Date.now();
    var key = d.id + ":" + d.game_no + ":" + d.round + ":" + d.phase;
    return S().timer({ secs: s, t0: pub.t0 - d.__off, label: L("Tid", "Time"), cls: "pt-timer",
      onEnd: host ? function () { var c = K.R && K.R.d; if (ui.fired === key || !c || c.phase !== d.phase || c.round !== d.round) return; ui.fired = key; act("next"); } : null });
  }
  function kick(d, host) {
    var pub = d.pub || {};
    return el("div", { class: "pt-kick2", "data-gi": "shh", text: F(host ? L("Bluffen · runda {0}/{1}", "The bluff · round {0}/{1}") : L("Runda {0}/{1} · Bluffen", "Round {0}/{1} · The bluff"), d.round, pub.rounds || "?") });
  }
  function count(d, main) {
    var need = K.players(d, function (p) { return p.need; });
    if (S() && need.length) main.appendChild(S().count(need.filter(function (p) { return p.done; }).length, need.length, "pt-bfcount"));
  }
  // a host step with answers missing: the first tap asks (T08-02: "Dra lapparna" with 3 of 5 done gave no warning)
  function goBtn(d, foot, text, ic) {
    var miss = K.players(d, function (p) { return p.need && !p.done; }), key = d.game_no + ":" + d.round + ":" + d.phase, ask = miss.length && ui.confirm === key;
    if (ask) foot.appendChild(P(F(L("{0} är inte klar än.", "{0} is not done yet."), names(miss)), "pt-mute pt-bfmiss"));   // review 26 Dec: a toast covered the button it named
    foot.appendChild(btn(ask ? F(L("Gå vidare ändå ({0} saknas)", "Go on anyway ({0} missing)"), miss.length) : text, "pt-go pt-xl" + (ask ? " pt-warn" : ""), function () {
      if (miss.length && ui.confirm !== key) { ui.confirm = key; render(); return; }
      ui.confirm = ""; act("next");
    }, { "data-gi": ic }));
  }
  // the staged reveal on every phone: the server shows pub.slips up to r.step (host-driven); new slips animate in
  function revealBox(d) {
    var slips = (d.pub || {}).slips || [], me = d.me.k;
    var beats = [{ k: "build", text: L("Nu avslöjas svaren…", "Now the answers come out…") }];
    slips.forEach(function (s) {
      var fooledMe = (s.fooled || []).some(function (w) { return w.k === me; });
      if (s.truth) beats.push({ k: "focus", kick: L("Sanningen", "The truth"), text: s.t,
        sub: (s.found || []).length ? F(L("Hittade den (+2): {0}", "Found it (+2): {0}"), names(s.found)) : L("Ingen hittade sanningen.", "Nobody found the truth.") });
      else beats.push({ k: "focus", kick: F(L("Bluff av {0}", "Bluff by {0}"), names(s.by) || "?"), text: s.t,
        sub: (s.fooled || []).length ? F(L("Gick på den: {0}{1}", "Fell for it: {0}{1}"), names(s.fooled), fooledMe ? L(" (du också!)", " (you too!)") : "") : L("Ingen gick på den.", "Nobody fell for it.") });
    });
    return S().reveal({ key: "bf:" + d.id + ":" + d.game_no + ":" + d.round, beats: beats, step: beats.length - 1, cls: "pt-bfrv" });
  }
  function bestCard(pub) {
    var best = pub.best || [];
    if (!best.length) return el("div", { class: "pt-final" }, [P(L("Rundans bästa bluff", "Best bluff of the round"), "pt-mute"), H(L("Ingen gick på någon bluff. Ingen krona.", "Nobody fell for a bluff. No crown."))]);
    return el("div", { class: "pt-final good" }, [P(best.length > 1 ? L("Delad seger: rundans bästa bluffar", "Shared win: best bluffs of the round") : L("Rundans bästa bluff", "Best bluff of the round"), "pt-mute", "crown"),
      el("div", { class: "pt-huge sm", text: best.map(function (b) { return "«" + b.t + "»"; }).join(" · ") }),
      H(F(L("av {0} · lurade {1}", "by {0} · fooled {1}"), best.map(function (b) { return names(b.by); }).join(" & "), best[0].n))]);
  }
  function stepCtl(d, foot) {
    var pub = d.pub || {}, n = pub.slip_n | 0;
    if (d.step < n) {
      if (!ui.paused) runAuto(); else stopAuto();
      foot.appendChild(btn(L("Nästa", "Next"), "pt-go pt-xl", function () { stopAuto(); ui.paused = true; act("next"); }, { "data-gia": "right" }));
      foot.appendChild(btn(ui.paused ? L("Spela upp", "Play") : L("Pausa", "Pause"), "pt-alt", function () { ui.paused = !ui.paused; if (ui.paused) stopAuto(); else runAuto(); render(); }, { "data-gi": ui.paused ? "play" : "pause" }));
    } else {
      stopAuto();
      foot.appendChild(btn(L("Visa poängen", "Show the points"), "pt-go pt-xl", function () { act("next"); }, { "data-gi": "chart" }));
    }
  }

  var game = {
    p: function (main, d) {
      var pub = d.pub || {}, pr = d.priv || {}, me = d.me;
      if (d.phase === "end") { endPlayer(main, d); return; }
      if (pub.pk !== "b") { legacyP(main, d); return; }
      if (d.phase === "write") {
        main.appendChild(el("div", { class: "pt-stage" }, [kick(d), el("p", { class: "pt-prompt", text: pub.prompt || "" }),
          P(L("Hitta på ett svar som låter sant. De andra ska tro på det.", "Make up an answer that sounds true. Fool the others."), "pt-mute")]));
        var t = timerBox(d, false); if (t) main.appendChild(t);
        main.appendChild(textInput("bf" + d.round, 60, L("Din bluff…", "Your bluff…"), function (v) {
          if (isTruth(pub.prompt, v)) { K.toast(L("Det är sanningen! Hitta på något annat.", "That is the truth! Make up something else."), { id: "party-bf-truth", ms: 3500 }); return; }
          K.R.draft["bf" + d.round] = null; ui.fake[d.game_no + ":" + d.round] = v; act("answer", v);
        }, pr.mine));
        if (pr.mine) main.appendChild(P(F(L("Din bluff: «{0}». Du kan ändra.", "Your bluff: «{0}». You can change it."), pr.mine), "pt-mute", "ok"));
        count(d, main);
      } else if (d.phase === "vote") {
        main.appendChild(el("div", { class: "pt-stage sm" }, [kick(d), el("p", { class: "pt-prompt", text: pub.prompt || "" })]));
        main.appendChild(H(L("Vad är sant?", "What is true?"), null, "ballot"));
        var t2 = timerBox(d, false); if (t2) main.appendChild(t2);
        var mine = norm(ui.fake[d.game_no + ":" + d.round]), box = el("div", { class: "pt-names col" });
        (pub.choices || []).forEach(function (c, i) {
          var own = pr.my_slip === i || (mine && norm(c.t) === mine);
          box.appendChild(btn(c.t + (own ? L(" (din)", " (yours)") : ""), "pt-nb" + (pr.mine === String(i) ? " on" : ""), function () { act("best", i); },
            { disabled: own ? true : null, "aria-pressed": String(pr.mine === String(i)) }));
        });
        main.appendChild(box);
        main.appendChild(P(pr.mine != null ? L("Röst lagd. Du kan byta.", "Vote saved. You can change it.") : L("Tryck på det svar du tror är sant.", "Tap the answer you think is true."), "pt-mute", pr.mine != null ? "ok" : null));
        count(d, main);
      } else if (d.phase === "reveal") {
        main.appendChild(el("div", { class: "pt-stage sm" }, [kick(d), el("p", { class: "pt-prompt", text: pub.prompt || "" })]));
        if (S()) main.appendChild(revealBox(d));
      } else if (d.phase === "score") {
        var mp = (pub.pts || []).filter(function (x) { return x.k === me.k; })[0];
        main.appendChild(el("div", { class: "pt-stage" }, [el("div", { class: "pt-big-emo", "data-gi": mp ? "star" : "shrug" }),
          H(mp ? F(L("+{0} poäng den här rundan", "+{0} points this round"), mp.pts) : L("Inga poäng den här rundan", "No points this round")),
          P(F(L("Dina poäng: {0}", "Your points: {0}"), me.score))]));
        main.appendChild(bestCard(pub));
      }
    },
    h: function (main, d, foot) {
      var pub = d.pub || {};
      if (d.phase === "end") {
        stopAuto();
        main.appendChild(winnerBanner(d, L("Bluffmästare", "Master of bluff"), "shh"));
        main.appendChild(scoreboard(d, L("Slutställning", "Final standings")));
        endHostFoot(foot, d);
        return;
      }
      if (pub.pk !== "b") { legacyH(main, d, foot); return; }
      if (d.phase === "write") {
        main.appendChild(el("div", { class: "pt-stage" }, [kick(d, true), el("p", { class: "pt-prompt xl", text: pub.prompt || "" }),
          P(L("Skriv en bluff på er telefon. Sedan ska alla hitta sanningen.", "Write a bluff on your phone. Then everybody looks for the truth."), "pt-mute")]));
        var t = timerBox(d, true); if (t) main.appendChild(t);
        main.appendChild(progress(d));
        goBtn(d, foot, L("Till omröstningen", "To the vote"), "ballot");
      } else if (d.phase === "vote") {
        main.appendChild(el("div", { class: "pt-stage sm" }, [kick(d, true), el("p", { class: "pt-prompt", text: pub.prompt || "" }), H(L("Vad är sant? Välj på er telefon.", "What is true? Pick on your phone."), "xl", "ballot")]));
        var t2 = timerBox(d, true); if (t2) main.appendChild(t2);
        var list = el("div", { class: "pt-slips" });
        (pub.choices || []).forEach(function (c, i) { list.appendChild(el("div", { class: "pt-sl" }, [el("span", { class: "pt-sli", text: String(i + 1) }), el("span", { class: "pt-slt", text: c.t })])); });
        main.appendChild(list);
        main.appendChild(progress(d));
        goBtn(d, foot, L("Avslöja", "Reveal"), "eyes");
      } else if (d.phase === "reveal") {
        main.appendChild(el("div", { class: "pt-stage sm" }, [kick(d, true), el("p", { class: "pt-prompt", text: pub.prompt || "" })]));
        if (S()) main.appendChild(revealBox(d));
        main.appendChild(P(F(L("Svar {0} av {1}", "Answer {0} of {1}"), d.step | 0, pub.slip_n | 0), "pt-mute"));
        stepCtl(d, foot);
      } else if (d.phase === "score") {
        stopAuto(); ui.paused = false;
        main.appendChild(el("div", { class: "pt-stage sm" }, [kick(d, true), el("p", { class: "pt-prompt", text: pub.prompt || "" })]));
        main.appendChild(bestCard(pub));
        if ((pub.pts || []).length) {
          var pl = el("div", { class: "pt-slips" });
          pub.pts.forEach(function (x) { pl.appendChild(el("div", { class: "pt-sl" }, [el("span", { class: "pt-slt", text: x.name }), el("small", { text: "+" + x.pts })])); });
          main.appendChild(pl);
        }
        main.appendChild(scoreboard(d, L("Ställning", "Standings")));
        foot.appendChild(btn(d.round >= (pub.rounds | 0) ? L("Till resultatet", "To the results") : L("Nästa runda", "Next round"), "pt-go pt-xl", function () { act("next"); }, { "data-gi": d.round >= (pub.rounds | 0) ? "flag" : null, "data-gia": d.round >= (pub.rounds | 0) ? null : "right" }));
      }
    }
  };

  /* ---------- legacy: a room an old phone started (pk "t": write a funny answer, vote the best) ---------- */
  function slipList(slips, upto, showBy) {
    var box = el("div", { class: "pt-slips" });
    slips.slice(0, upto).forEach(function (s, i) {
      box.appendChild(el("div", { class: "pt-sl" }, [el("span", { class: "pt-sli", text: String(i + 1) }), el("span", { class: "pt-slt", text: s.t }),
        showBy && s.by ? el("small", { text: "· " + s.by + (s.n ? " · " + s.n : "") }) : null]));
    });
    return box;
  }
  function legacyP(main, d) {
    var pub = d.pub || {}, pr = d.priv || {};
    if (d.phase === "write") {
      main.appendChild(el("div", { class: "pt-stage" }, [kick(d), el("p", { class: "pt-prompt", text: pub.prompt || "" })]));
      main.appendChild(textInput("ans" + d.round, 60, L("Ditt svar…", "Your answer…"), function (v) { K.R.draft["ans" + d.round] = null; act("answer", v); }, pr.mine));
    } else if (d.phase === "vote") {
      var box = el("div", { class: "pt-names col" });
      (pub.slips || []).forEach(function (s, i) { box.appendChild(btn(s.t, "pt-nb" + (pr.mine === String(i) ? " on" : ""), function () { act("best", i); }, { disabled: pr.my_slip === i ? true : null })); });
      main.appendChild(el("div", { class: "pt-stage sm" }, [el("p", { class: "pt-prompt", text: pub.prompt || "" })]));
      main.appendChild(box);
    } else lookUp(main, P(F(L("Dina poäng: {0}", "Your points: {0}"), d.me.score)));
  }
  function legacyH(main, d, foot) {
    var pub = d.pub || {}, slips = pub.slips || [];
    main.appendChild(el("div", { class: "pt-stage sm" }, [kick(d, true), el("p", { class: "pt-prompt", text: pub.prompt || "" })]));
    if (d.phase === "write" || d.phase === "vote") { main.appendChild(progress(d)); if (d.phase === "vote") main.appendChild(slipList(slips, slips.length, false)); }
    else if (d.phase === "reveal") main.appendChild(slipList(slips, slips.length, false));
    else if (d.phase === "score") { main.appendChild(slipList(pub.best || [], 99, true)); main.appendChild(scoreboard(d, L("Ställning", "Standings"))); }
    foot.appendChild(btn(L("Nästa", "Next"), "pt-go pt-xl", function () { act("next"); }, { "data-gia": "right" }));
  }

  function runAuto() {
    if (autoT) return;
    autoT = setInterval(function () {
      var c = K.R && K.R.d;
      if (!c || c.game !== "hatten" || c.phase !== "reveal" || (c.step | 0) >= ((c.pub || {}).slip_n | 0)) { stopAuto(); if (K.R) render(); return; }
      act("next");
    }, 3200);
  }
  function stopAuto() { if (autoT) { clearInterval(autoT); autoT = null; } }
  game.opts = opts; game.start = start; game.stop = function () { stopAuto(); ui.paused = false; };
  game._isTruth = isTruth;   // tests

  function make(k) {
    if (!K) { K = k; H = k.H; P = k.P; L = k.L; act = k.act; btn = k.btn; chipOpt = k.chipOpt; el = k.el; endHostFoot = k.endHostFoot; endPlayer = k.endPlayer; lookUp = k.lookUp; pick = k.pick; progress = k.progress; render = k.render; rnd = k.rnd; scoreboard = k.scoreboard; textInput = k.textInput; winnerBanner = k.winnerBanner; }
    loadQ();
    return game;
  }
  (PN.partyGames = PN.partyGames || {}).hatten = make;
})();
