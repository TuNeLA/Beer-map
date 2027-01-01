/* PintsNow — Flocken: party room screens (PN.partyGames.flocken, lazy; js/party.js loads it with js/party-ui.js).
   Lane b0shell moved it here 1:1. Lane bflock (I-164 Wave B, ops plan/games/t2 T09): fair matching is on the server (0564
   olnu_flock_key); this file: the reveal on EVERY phone (shell reveal: bars, the reason line, Kängan), the groups with names on
   the player phone too (T09-04/06/09), a soft timer from the server start time pub.t0 (T09-05; the host phone moves on at 0),
   "Visa ändå?" when answers are missing, the host tool "Slå ihop" (merge two groups, 0564 'fmerge'), "Välj ett" rounds
   (4 buttons), new questions in 3 tiers from js/party-flocken-q.js with a per-group "used" list in localStorage (T09-07/08),
   and no drink questions in store builds (T09-12).
   p(main, d) = a player phone, h(main, d, foot) = the host phone (big screen), opts(box, prefs, n) = lobby settings,
   start(data, prefs, names) = the start data, stop() = timers off on close. K = the room kit of js/party-ui.js.
   Icons: CSS (gameshell.css [data-gi] / [data-gia]); no emoji in JS strings. */
(function () {
  "use strict";
  var K = null, H, P, L, act, btn, chipOpt, el, endHostFoot, endPlayer, pick, progress, scoreboard, textInput, winnerBanner;   // the room kit (make sets it once)
  var USED = "olnu.flockUsed", SRC = "./js/party-flocken-q.js";
  var ui = { confirm: "", fired: "", merge: null, mergeKey: "", mergeOpen: false, done: {} };

  function S() { return window.PN && PN.gameshell; }
  function FQ() { return window.PN && PN.partyQ && PN.partyQ.flocken; }
  function F(s) { var a = arguments; return String(s).replace(/\{(\d)\}/g, function (m, i) { var v = a[+i + 1]; return v == null ? "" : v; }); }
  function store() { try { return window.OLNU_STORE != null ? !!window.OLNU_STORE : document.documentElement.classList.contains("olnu-store"); } catch (e) { return false; } }

  /* ---------- questions (js/party-flocken-q.js, T09-07/08/12) ---------- */
  function loadQ() {
    if (FQ() || loadQ.p) return;
    var n = document.querySelector('script[type="text/x-lazy"][src*="party-flocken-q.js"]');
    try { loadQ.p = window.PN && PN.load ? PN.load(n ? n.getAttribute("src") : SRC, { test: function () { return !!FQ(); } }) : null; } catch (e) { loadQ.p = null; }
  }
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || "{}") || {}; } catch (e) { return {}; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // n questions: 1 hard, the rest half easy / half medium, 2 of 7 as "Välj ett"; not used in this group lately (last 150, localStorage)
  function pickQ(n, gid) {
    var all = (FQ() && FQ().q) || [], st = store(), used = lsGet(USED), key = gid || "solo", u = used[key] || [];
    var idx = all.map(function (q, i) { return i; }).filter(function (i) { return !(st && all[i][2] === "a"); });
    var fresh = idx.filter(function (i) { return u.indexOf(i) < 0; });
    if (fresh.length < n * 2) { u = []; fresh = idx; }
    var by = function (t, v) { return shuffle(fresh.filter(function (i) { return all[i][0] === t && /^v\|/.test(all[i][1]) === v; })); };
    var nv = Math.round(n * 2 / 7), nh = n > 3 ? 1 : 0, out = [];
    out = out.concat(by(3, false).slice(0, nh), by(1, true).concat(by(2, true)).slice(0, nv));
    var rest = shuffle(by(1, false).slice(0, n).concat(by(2, false).slice(0, n)));
    out = out.concat(rest.slice(0, n - out.length));
    out = shuffle(out).slice(0, n);
    used[key] = u.concat(out).slice(-150); lsSet(USED, used);
    return out.map(function (i) { return all[i][1]; });
  }

  // lobby settings (party-ui optionsUI) and the start data (party-ui startGame) of this game
  function opts(box, p) {
    loadQ();
    box.appendChild(chipOpt(L("Rundor", "Rounds"), "frounds", [5, 7, 10], (p.frounds | 0) || 7));
    box.appendChild(chipOpt(L("Tid", "Time"), "ftime", [0, 20, 30, 45], p.ftime == null ? 30 : p.ftime | 0, function (v) { return v ? v + " s" : L("Av", "Off"); }));
  }
  function start(data, p) {
    var n = (p.frounds | 0) || 7, list = FQ() ? pickQ(n, K.R && K.R.d && K.R.d.group_id) : [];
    data.list = list.length >= 3 ? list : pick("flocken", K.C.flocken || [], n);   // the old list until the new file is loaded
    data.opts.ftime = p.ftime == null ? 30 : p.ftime | 0;
  }

  /* ---------- pieces ---------- */
  function secs(d) { var o = d.opts || {}; return o.ftime == null ? 0 : o.ftime | 0; }
  // the soft timer from the server start time (pub.t0, ms); the host phone moves on at 0 (once per round)
  function timerBox(d, host) {
    var s = secs(d), pub = d.pub || {};
    if (!s || !pub.t0 || !S()) return null;
    if (d.__off == null) d.__off = (Date.parse(d.now) || Date.now()) - Date.now();
    var key = d.id + ":" + d.game_no + ":" + d.round + ":" + d.phase;
    return S().timer({ secs: s, t0: pub.t0 - d.__off, label: L("Tid", "Time"), cls: "pt-timer",
      onEnd: host ? function () { if (ui.fired === key || !K.R || !K.R.d || K.R.d.phase !== "write" || K.R.d.round !== d.round) return; ui.fired = key; act("next"); } : null });
  }
  function missing(d) { return K.players(d, function (p) { return p.need && !p.done; }); }
  // "Visa svaren": with answers missing the first tap asks (T09-05: an early tap dropped late answers without a warning)
  function revealBtn(d, foot) {
    var miss = missing(d), key = d.game_no + ":" + d.round;
    var ask = miss.length && ui.confirm === key;
    if (ask) foot.appendChild(P(F(L("{0} har inte svarat än.", "{0} has not answered yet."), miss.map(function (p) { return p.name; }).join(", ")), "pt-mute pt-flmiss"));   // review 26 Dec: the toast covered the button it named
    foot.appendChild(btn(ask ? F(L("Visa ändå ({0} saknas)", "Show anyway ({0} missing)"), miss.length) : L("Visa svaren", "Show the answers"), "pt-go pt-xl" + (ask ? " pt-warn" : ""), function () {
      if (miss.length && ui.confirm !== key) { ui.confirm = key; K.render(); return; }
      ui.confirm = ""; act("next");
    }, { "data-gia": "right" }));
  }
  function reason(pub) {
    var g = (pub.groups || [])[0] || {};
    if (pub.why === "herd") return F(L("{0} var flocken ({1}). +1 var till dem.", "{0} was the herd ({1}). +1 each."), g.a, g.n);
    if (pub.why === "tie") return F(L("Lika stora grupper ({0} mot {0}). Ingen flock, inga poäng.", "Groups of the same size ({0} vs {0}). No herd, no points."), g.n);
    if (pub.why === "alone") return L("Alla svarade olika. Ingen flock, inga poäng.", "Everybody answered differently. No herd, no points.");
    if (pub.why === "none") return L("Inga svar den här rundan.", "No answers this round.");
    return pub.herd == null ? L("Ingen tydlig flock den här gången. Inga poäng.", "No clear herd this time. No points.") : "";
  }
  // the staged reveal on every phone (shell): build-up, the bars, the reason, Kängan; the same show from the same state
  function revealBox(d) {
    var pub = d.pub || {}, gs = pub.groups || [], key = "fl:" + d.id + ":" + d.game_no + ":" + d.round + ":" + (pub.merges | 0);
    var beats = [{ k: "build", text: L("Flocken har talat…", "The herd has spoken…") },
      { k: "bars", rows: gs.map(function (g) { return { name: g.a, n: g.n }; }) }, { k: "line", text: reason(pub) }];
    if (pub.cow_new && pub.cow_name) beats.push({ k: "focus", kick: L("Kängan", "The boot"), name: pub.cow_name, sub: L("Stod ensam med sitt svar.", "Stood alone with the answer.") });
    beats.push({ k: "react" });
    var box = S().reveal({ key: key, beats: beats, cls: "pt-flrv", onDone: function () { if (ui.done[key]) return; ui.done[key] = 1; setTimeout(function () { if (K.R) K.render(); }, 0); } });
    return { box: box, done: box.gsDone() };
  }
  function herdGroups(main, d, big, me) {
    var pub = d.pub || {}, gs = pub.groups || [], max = 1;
    gs.forEach(function (g) { max = Math.max(max, g.n); });
    var box = el("div", { class: "pt-herd" + (big ? " big" : "") });
    gs.forEach(function (g, i) {
      var mine = me && g.who.some(function (w) { return w.k === me; }), cow = pub.cow_new && g.n === 1 && g.who[0] && g.who[0].k === pub.cow_k;
      box.appendChild(el("div", { class: "pt-hg" + (pub.herd === i ? " win" : "") + (cow ? " cow" : "") }, [
        el("div", { class: "pt-ha" }, [el("b", { text: g.a }), el("span", { text: "×" + g.n }), pub.herd === i ? el("span", { class: "pt-herd1", "data-gi": "sheep", text: "+1" }) : null,
          mine ? el("span", { class: "pt-flme", text: L("du", "you") }) : null]),
        el("div", { class: "pt-bt" }, [el("i", { style: "width:" + Math.round(100 * g.n / max) + "%" })]),
        el("small", { text: g.who.map(function (w) { return w.name; }).join(", ") })
      ]));
    });
    main.appendChild(box);
  }
  // "Slå ihop" (host, T09 §4.1, the judge of Family Feud): open the tool, tap two groups; the server merges and counts again
  function mergeTool(main, d) {
    var gs = (d.pub || {}).groups || [], key = d.game_no + ":" + d.round;
    if (gs.length < 2) return;
    if (ui.mergeKey !== key) { ui.mergeKey = key; ui.merge = null; ui.mergeOpen = false; }
    main.appendChild(btn(ui.mergeOpen ? L("Klar", "Done") : L("Slå ihop två svar", "Merge two answers"), "pt-alt pt-small pt-flmb", function () { ui.mergeOpen = !ui.mergeOpen; ui.merge = null; K.render(); },
      { "aria-expanded": String(!!ui.mergeOpen) }));
    if (!ui.mergeOpen) return;
    main.appendChild(P(ui.merge == null ? L("Samma svar med olika ord? Tryck på två grupper.", "Same answer in other words? Tap two groups.") : L("Tryck på gruppen som ska slås ihop med den valda.", "Tap the group to merge with the chosen one."), "pt-mute pt-flmerge"));
    var box = el("div", { class: "pt-names col pt-flm" });
    gs.forEach(function (g, i) {
      box.appendChild(btn(g.a + " ×" + g.n, "pt-nb" + (ui.merge === i ? " on" : ""), function () { pickMerge(i); }, { "aria-pressed": String(ui.merge === i) }));
    });
    main.appendChild(box);
  }
  function pickMerge(i) {
    if (ui.merge == null || ui.merge === i) { ui.merge = ui.merge === i ? null : i; K.render(); return; }
    var a = Math.min(ui.merge, i), b = Math.max(ui.merge, i);
    ui.merge = null; ui.mergeOpen = false;
    act("fmerge", a + "," + b);
  }
  function mineLine(d) {
    var pub = d.pub || {}, me = d.me, gs = pub.groups || [];
    var g = gs.filter(function (x) { return x.who.some(function (w) { return w.k === me.k; }); })[0];
    var herd = pub.herd === 0 && g === gs[0], cow = pub.cow_new && pub.cow_k === me.k;
    return el("div", { class: "pt-stage" }, [el("div", { class: "pt-big-emo", "data-gi": cow ? "boot" : herd ? "sheep" : "shrug" }),
      H(cow ? L("Du fick Kängan!", "You got the boot!") : herd ? L("+1! Du tänkte som flocken", "+1! You thought like the herd") : !g ? L("Du svarade inte den här gången", "You did not answer this time") : L("Ingen poäng den här gången", "No point this time")),
      P(F(L("Dina poäng: {0}", "Your points: {0}"), me.score))]);
  }
  function choiceBtns(d, cur, onPick) {
    var box = el("div", { class: "pt-names col pt-flv" });
    (d.pub.choices || []).forEach(function (c) {
      box.appendChild(btn(c, "pt-nb" + (cur === c ? " on" : ""), function () { onPick(c); }, { "aria-pressed": String(cur === c) }));
    });
    return box;
  }
  function kick(d, host) { var pub = d.pub || {}; return el("div", { class: "pt-kick2", "data-gi": "sheep", text: F(host ? L("Flocken · runda {0}/{1}", "The herd · round {0}/{1}") : L("Runda {0}/{1} · Tänk som flocken!", "Round {0}/{1} · Think like the herd!"), d.round, pub.rounds || "?") }); }

  var game = {
    p: function (main, d) {
      var pub = d.pub || {}, pr = d.priv || {};
      if (d.phase === "end") { endPlayer(main, d); return; }
      if (d.phase === "write") {
        main.appendChild(el("div", { class: "pt-stage" }, [kick(d), el("p", { class: "pt-prompt", text: pub.prompt || "" })]));
        var t = timerBox(d, false); if (t) main.appendChild(t);
        if (pub.choices && pub.choices.length) main.appendChild(choiceBtns(d, pr.mine, function (c) { act("answer", c); }));
        else main.appendChild(textInput("fl" + d.round, 30, L("Ett svar…", "One answer…"), function (v) { K.R.draft["fl" + d.round] = null; act("answer", v); }, pr.mine));
        if (pr.mine) main.appendChild(P(F(L("Ditt svar: «{0}». Du kan ändra tills alla är klara.", "Your answer: «{0}». You can change it until everybody is done."), pr.mine), "pt-mute", "ok"));
        var need = K.players(d, function (p) { return p.need; });
        if (S() && need.length) main.appendChild(S().count(need.filter(function (p) { return p.done; }).length, need.length, "pt-flcount"));
      } else {
        main.appendChild(el("div", { class: "pt-stage sm" }, [kick(d), el("p", { class: "pt-prompt", text: pub.prompt || "" })]));
        var rv = S() ? revealBox(d) : { done: true };
        if (rv.box) main.appendChild(rv.box);
        if (rv.done) { main.appendChild(mineLine(d)); herdGroups(main, d, false, d.me.k); }
      }
    },
    h: function (main, d, foot) {
      var pub = d.pub || {};
      if (d.phase === "write") {
        main.appendChild(el("div", { class: "pt-stage" }, [kick(d, true), el("p", { class: "pt-prompt xl", text: pub.prompt || "" }),
          P(pub.choices && pub.choices.length ? L("Välj det svar du tror att de flesta väljer.", "Pick the answer you think most people pick.") : L("Skriv det du tror att de flesta skriver.", "Write what you think most people write."), "pt-mute")]));
        if (pub.choices && pub.choices.length) main.appendChild(el("p", { class: "pt-p pt-flvh", text: pub.choices.join(" · ") }));
        var t = timerBox(d, true); if (t) main.appendChild(t);
        main.appendChild(progress(d));
        revealBtn(d, foot);
      } else if (d.phase === "score") {
        main.appendChild(el("div", { class: "pt-stage sm" }, [kick(d, true), el("p", { class: "pt-prompt", text: pub.prompt || "" })]));
        var rv = S() ? revealBox(d) : { done: true };
        if (rv.box) main.appendChild(rv.box);
        if (rv.done) {
          herdGroups(main, d, true, null);
          mergeTool(main, d);
          if (pub.cow_name) main.appendChild(P(K.text.cow(pub.cow_name), "pt-mute"));
          main.appendChild(scoreboard(d, L("Ställning", "Standings")));
        }
        foot.appendChild(btn(d.round >= (pub.rounds | 0) ? L("Till resultatet", "To the results") : L("Nästa fråga", "Next question"), "pt-go pt-xl", function () { act("next"); }, { "data-gi": d.round >= (pub.rounds | 0) ? "flag" : null, "data-gia": d.round >= (pub.rounds | 0) ? null : "right" }));
      } else if (d.phase === "end") {
        main.appendChild(winnerBanner(d, L("Flockledare", "Herd leader"), "sheep"));
        if (pub.cow_name) main.appendChild(P(K.text.cow(pub.cow_name), "pt-mute"));
        main.appendChild(scoreboard(d, L("Slutställning", "Final standings")));
        endHostFoot(foot, d);
      }
    }
  };
  game.opts = opts; game.start = start; game.stop = function () { ui.merge = null; ui.confirm = ""; };
  game._pickQ = pickQ;   // tests

  function make(k) {
    if (!K) { K = k; H = k.H; P = k.P; L = k.L; act = k.act; btn = k.btn; chipOpt = k.chipOpt; el = k.el; endHostFoot = k.endHostFoot; endPlayer = k.endPlayer; pick = k.pick; progress = k.progress; scoreboard = k.scoreboard; textInput = k.textInput; winnerBanner = k.winnerBanner; }
    loadQ();
    return game;
  }
  (PN.partyGames = PN.partyGames || {}).flocken = make;
})();
