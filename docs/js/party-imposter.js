/* PintsNow — Imposter: party room screens (PN.partyGames.imposter, lazy; js/party.js loads it with js/party-ui.js).
   Lane b0shell moved it out of js/party-ui.js. Lane bimp (I-164 Wave B, ops plan/games/t2 T06 + T17 §4.5 + T19-05) rebuilt it:
   - ONE neutral card for crew and imposter: same look, hold to see, let go = hidden, hidden again after 4 s (T06-01, T06-04).
   - vote: the host can count only when all voted or the vote clock (server pub.vote_end) ran out; at 0 every phone sends
     'timeup' (T06-02). A tie = one re-vote between the tied players (server). Hints are off unless the host turns them on (T06-03).
   - clues said out loud (soft 20 s clock per turn) or typed (pub.clues, shown on the big screen and at the vote) (T06-05, T06-11).
   - the vote reveal plays on EVERY phone, step by step by the host (pub.rv) with the shell reveal (T19-05).
   - Krogspionen (T17 §4.5): everybody but the spy sees a place (real bars near the map view + places of a night out) and an
     own role; questions instead of words; the spy guesses the place from a list. Never in a store build.
   - words: js/party-imposter-words.js (PN.impWords), no real people, no word twice in a night for the group (T06-06/07/08).
   p(main, d) = a player phone, h(main, d, foot) = the host phone (big screen), opts(box, prefs, n) = lobby settings,
   start(data, prefs, names) = the start data. K = the room kit of js/party-ui.js. Server: supabase/migrations/0562_imposter.sql.
   Icons: CSS (gameshell.css [data-gi] / [data-gia]); no emoji in JS strings. */
(function () {
  "use strict";
  var K = null, H, P, L, act, btn, byK, chipOpt, el, endHostFoot, endPlayer, inPlayers, lookUp, nameButtons, progress, render, rnd, setPref, stLine, textInput, waitScreen;   // the room kit (make sets it once)
  var USED = "olnu.impUsed", HIDE_MS = 4000, closeCard = null;
  function S() { return window.PN && PN.gameshell; }
  function store() { var s = S(); return s ? s.store() : !!window.OLNU_STORE; }
  function W() { return (window.PN && PN.impWords) || null; }
  function F(s) { var a = arguments; return String(s).replace(/\{(\d)\}/g, function (m, i) { var v = a[+i + 1]; return v == null ? "" : v; }); }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, ""); }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  // the word file (own lazy file; the x-lazy tag in index.html gives the stamped URL when it is there)
  var wordsP = null;
  function loadWords() {
    if (W() || wordsP || !(window.PN && PN.load)) return;
    var n = document.querySelector('script[type="text/x-lazy"][src*="party-imposter-words"]');
    wordsP = PN.load(n ? n.getAttribute("src") : "./js/party-imposter-words.js", { test: function () { return !!W(); } })
      .then(function () { if (K && K.R) render(); }, function () { wordsP = null; });
  }
  function cats() {
    var w = W();
    if (w) return w.cats.map(function (c) { return { id: c.id, gi: c.gi, name: L(c.sv, c.en), sv: c.sv, words: c.words }; });
    return (K.C && K.C.cats || []).map(function (c) { return { id: c.id, gi: "folder", name: c.name, sv: c.name, words: c.words }; });   // fallback: party-content.js
  }

  /* ---------- the clock: server time → this phone ---------- */
  var seenAt = typeof WeakMap === "function" ? new WeakMap() : null;
  function skew(d) {   // server ms - phone ms, taken when this answer was first drawn
    if (!d || !d.now) return 0;
    if (seenAt && !seenAt.has(d)) seenAt.set(d, Date.parse(d.now) - Date.now());
    return seenAt ? seenAt.get(d) : 0;
  }
  function local(d, iso) { return iso ? Date.parse(iso) - skew(d) : 0; }
  function leftMs(d, iso) { return iso ? local(d, iso) - Date.now() : 0; }

  /* ---------- used words per group (T06-07): no word twice in a night ---------- */
  function usedOf(g) { var u = lsGet(USED, {}), x = u[g || "-"]; return x && Date.now() - (+x.t || 0) < 12 * 3600e3 ? x.w || [] : []; }
  function markUsed(d) {
    var w = d.pub && d.pub.word, g = d.group_id || "-", key = "imp:" + d.id + ":" + d.game_no;
    if (!w || K.R.impMarked === key) return;
    K.R.impMarked = key;
    var u = lsGet(USED, {}), x = usedOf(g).filter(function (v) { return v !== norm(w); });
    x.push(norm(w)); u[g] = { t: Date.now(), w: x.slice(-400) }; lsSet(USED, u);
  }
  function fresh(rows, g, min) {
    var used = usedOf(g), out = rows.filter(function (r) { return used.indexOf(norm(String(r).split("|")[0])) < 0; });
    return out.length >= min ? out : rows;
  }

  /* ---------- lobby settings (party-ui optionsUI) ---------- */
  function opts(box, p, n) {
    loadWords();
    var krog = p.impMode === "krog" && !store(), cl = cats(), cat = p.cat || "rnd";
    var sum = [krog ? "Krogspionen" : L("Klassisk", "Classic"), krog ? null : (cl.filter(function (c) { return c.id === cat; })[0] || { name: L("Slump", "Random") }).name,
      (p.imp | 0) === 2 ? L("2 impostrar", "2 imposters") : L("1 imposter", "1 imposter"), krog ? L("frågor högt", "questions out loud") : p.impClues === "type" ? L("skrivna ledtrådar", "typed clues") : L("säg högt", "say it"),
      ((p.impVsec | 0) || 60) + " s"].filter(Boolean).join(" · ");
    if (!store()) box.appendChild(chipOpt(L("Läge", "Mode"), "impMode", ["word", "krog"], krog ? "krog" : "word", function (v) { return v === "krog" ? "Krogspionen" : L("Klassisk", "Classic"); }));
    box.appendChild(P(krog ? L("Alla utom spionen ser ett ställe och sin roll. Ställ en fråga var, i tur och ordning. Spionen gissar stället.",
      "Everyone but the spy sees a place and a role. Ask one question each, in turn. The spy guesses the place.")
      : L("Alla utom impostern ser ett hemligt ord. Säg en ledtråd var. Rösta ut den som bluffar.", "Everyone but the imposter sees a secret word. Give one clue each. Vote out the bluffer."), "pt-one imp-how"));
    var det = el("details", { class: "imp-set" }, [el("summary", { class: "imp-sum", "data-gi": "folder" }, [el("b", { text: L("Inställningar", "Settings") }), el("small", { text: " " + sum })])]);
    if (!krog) {
      var row = el("div", { class: "pt-cats" });
      [{ id: "rnd", gi: "dice", name: L("Slump", "Random") }].concat(cl).forEach(function (c) {
        row.appendChild(btn(c.name, "pt-oc" + (cat === c.id ? " on" : ""), function () { setPref("cat", c.id); render(); }, { "aria-pressed": String(cat === c.id), "data-gi": c.gi || null }));
      });
      det.appendChild(el("div", { class: "pt-opt col" }, [el("span", { class: "pt-ol", text: L("Kategori", "Category") }), row]));
    }
    det.appendChild(chipOpt(L("Impostrar", "Imposters"), "imp", [1, 2], (p.imp | 0) || 1, function (v) { return v === 2 ? L("2 (6+ spelare)", "2 (6+ players)") : "1"; }));
    if (!krog) det.appendChild(chipOpt(L("Ledtrådar", "Clues"), "impClues", ["say", "type"], p.impClues === "type" ? "type" : "say", function (v) { return v === "type" ? L("Skriv", "Type") : L("Säg högt", "Say it"); }));
    det.appendChild(chipOpt(L("Varv", "Laps"), "rounds", [1, 2, 3], (p.rounds | 0) || 2));
    det.appendChild(chipOpt(L("Tid att rösta", "Time to vote"), "impVsec", [45, 60, 90], (p.impVsec | 0) || 60, function (v) { return v + " s"; }));
    if (!krog) det.appendChild(chipOpt(L("Ledtråd till impostern", "Hint for the imposter"), "impHint", [false, true], p.impHint === true, function (v) { return v ? L("På", "On") : L("Av", "Off"); }));
    det.appendChild(chipOpt(L("Utslagning (längre spel)", "Elimination (longer game)"), "elim", [false, true], !!p.elim, function (v) { return v ? L("På", "On") : L("Av", "Off"); }));
    if (K.R && K.R.impSetOpen) det.open = true;
    det.addEventListener("toggle", function () { if (K.R) K.R.impSetOpen = det.open; });
    box.appendChild(det);
    onePhone(box, n);
  }
  // lane games (1 Jan 2027): alone in the lobby, or two? The same words on ONE phone that goes round (js/op-imp.js), no waiting for the others
  function onePhone(box, n) {
    if ((n | 0) >= 3 || !(window.PN && PN.spelnu)) return;
    box.appendChild(el("button", { type: "button", class: "gs-sec imp-one", "data-gi": "phone", text: L("Har inte alla appen? Spela på en telefon", "Not everybody has the app? Play on one phone"), onclick: function () {
      PN.spelnu.play("imposter", { settle: function (cb) { if (window.PARTY_UI) window.PARTY_UI.close(); setTimeout(cb, 450); } });
    } }));
  }

  // Krogspionen rows: the 6 nearest bars of the map view (public map data) + places of a night out; never in a store build
  function nearBars() {
    var B = window.BARS, c = null, out = [];
    try { var m = window.MBX && window.MBX.main; if (m && m.getCenter) { var ce = m.getCenter(); c = [ce.lat, ce.lng]; } } catch (e) {}
    if (!c) { var f = lsGet("olnu.lastFix", null); if (f && isFinite(f.lat) && isFinite(f.lng)) c = [+f.lat, +f.lng]; }
    if (!B || !B.nearby || !c) return out;
    try {
      (B.nearby(c[0], c[1], 3000, 30, {}) || []).sort(function (a, b) { return a.d - b.d; }).forEach(function (x) {
        var n = String(x.bar && x.bar.name || "").replace(/[|;]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
        if (n && out.indexOf(n) < 0 && out.length < 6) out.push(n);
      });
    } catch (e) {}
    return out;
  }
  function krogList(g) {
    var w = W(), pl = (w ? w.places : []).filter(function (x) { return !store() || !x[1]; }).map(function (x) { return x[0]; });
    var bars = store() ? [] : nearBars().map(function (n) { return n + "|" + (w ? w.barRoles : "Gäst"); });
    var rest = K.shuffle(fresh(pl, g, 10).slice()).slice(0, Math.max(10, 16 - bars.length));
    return bars.concat(rest);
  }
  function start(data, p) {
    var g = K.R && K.R.d && K.R.d.group_id, krog = p.impMode === "krog" && !store() && !!W();
    data.opts.mode = krog ? "krog" : "word";
    data.opts.imp = (p.imp | 0) === 2 ? 2 : 1;   // the server deals 1 when fewer than 6 play (T06-09)
    data.opts.rounds = (p.rounds | 0) || 2; data.opts.hint = !krog && p.impHint === true; data.opts.elim = !!p.elim;
    data.opts.clues = p.impClues === "type" && !krog ? "type" : "say"; data.opts.vsec = (p.impVsec | 0) || 60;   // Krogspionen: questions are spoken
    if (krog) { data.list = krogList(g); data.opts.cat = "Krogspionen"; data.opts.gi = "spy"; return; }
    var cl = cats(), cat = cl.filter(function (c) { return c.id === p.cat; })[0] || rnd(cl);
    data.list = fresh(cat.words, g, 10).slice();
    data.opts.cat = cat.sv; data.opts.gi = cat.gi;
  }

  /* ---------- the card: the same for everybody, hold to see (T06-01, T06-04) ---------- */
  function cardFace(card, d, show) {
    var pr = d.priv || {}, pub = d.pub || {}, krog = pub.mode === "krog", catLine = krog ? "Krogspionen" : L("Kategori: ", "Category: ") + (pub.cat || "");
    card.innerHTML = "";
    if (!show) {
      card.appendChild(el("span", { class: "pt-sk", "data-gi": "shh", text: L("Ditt hemliga kort", "Your secret card") }));
      card.appendChild(el("span", { class: "pt-sw2", "data-gi": "tap", text: L("Håll nere för att se", "Hold to see") }));
      card.appendChild(el("span", { class: "pt-sc", text: catLine }));
      return;
    }
    var gold = pr.imp ? (krog ? L("Din roll: spion", "Your role: spy") : pr.hint ? L("Ledtråd: ", "Hint: ") + pr.hint : pub.hint ? L("Ingen ledtråd den här gången", "No hint this time") : "")
      : krog ? L("Din roll: ", "Your role: ") + (pr.role || "?") : pub.hint ? L("Impostern har en ledtråd", "The imposter has a hint") : "";
    card.appendChild(el("span", { class: "pt-sk", text: krog ? L("Stället", "The place") : L("Ordet", "The word") }));
    card.appendChild(el("span", { class: "pt-sw2 big imp-w", text: pr.imp ? "?????" : (pr.word || "?") }));
    card.appendChild(el("span", { class: "pt-sc", text: catLine }));
    if (gold) card.appendChild(el("span", { class: "pt-hint", text: gold }));
    card.appendChild(el("span", { class: "pt-sm", text: pr.imp ? (krog ? L("Lista ut stället. Smält in.", "Work out the place. Blend in.") : L("Du har inget ord. Smält in.", "You have no word. Blend in."))
      : (krog ? L("Fråga så att spionen inte fattar.", "Ask so the spy does not get it.") : L("Ledtråd ja, ordet nej.", "Give a clue, not the word.")) }));
  }
  function impCard(d, compact) {
    var card = el("button", { type: "button", class: "pt-secret imp-card" + (compact ? " compact" : ""), "aria-pressed": "false", style: "touch-action:none",
      "aria-label": L("Ditt hemliga kort. Håll nere för att se.", "Your secret card. Hold to see.") });
    var t = null, R = K.R;
    function show(v) {
      if (t) { clearTimeout(t); t = null; }
      card.classList.toggle("shown", v); card.setAttribute("aria-pressed", String(v));
      cardFace(card, d, v);
      R.hold = v;
      if (v) { R.impSeen = d.id + ":" + d.game_no; t = setTimeout(function () { show(false); }, HIDE_MS); if (S()) S().feel("tap", card); }
      else if (R.pending) { R.pending = false; setTimeout(render, 0); }
      else if (R.impSeenNew) { R.impSeenNew = false; setTimeout(render, 0); }
    }
    function on(e) { if (e && e.cancelable) e.preventDefault(); if (R.impSeen !== d.id + ":" + d.game_no) R.impSeenNew = true; show(true); }
    function off() { if (card.classList.contains("shown")) show(false); }
    card.addEventListener("pointerdown", on);
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (k) { card.addEventListener(k, off); });
    card.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    card.addEventListener("keydown", function (e) { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); on(); } });
    card.addEventListener("keyup", function (e) { if (e.key === " " || e.key === "Enter") off(); });
    card.addEventListener("blur", off);
    closeCard = off;
    cardFace(card, d, false);
    return card;
  }

  /* ---------- small parts ---------- */
  function clueList(pub, title) {
    var cs = pub.clues || [];
    if (!pub.typed || !cs.length) return null;
    var list = el("div", { class: "gs-list imp-cl", role: "list", "aria-label": title || L("Ledtrådar", "Clues") });
    cs.forEach(function (c) { list.appendChild(el("div", { role: "listitem", class: "gs-li imp-clue" }, [el("span", { text: c.name || "?" }), el("b", { text: c.w })])); });
    return el("div", { class: "imp-clues" }, [el("h3", { class: "pt-h3", text: title || L("Ledtrådar", "Clues") }), list]);
  }
  function clock(d, iso, secs, label, onEnd, cls) {
    var s = S(); if (!s || !iso) return null;
    return s.timer({ secs: secs, t0: local(d, iso) - (iso === d.pub.vote_end ? secs * 1000 : 0), label: label, onEnd: onEnd, cls: cls });
  }
  function voteSecs(pub) { var v = (pub.vsec | 0) || 60; return pub.revote ? Math.max(30, Math.floor(v / 2)) : v; }
  function voteClock(d) {   // every phone: at 0 → 'timeup' (the server counts only when the clock really ran out)
    var pub = d.pub, key = d.id + ":" + pub.rk;
    return clock(d, pub.vote_end, voteSecs(pub), L("Tid att rösta", "Time to vote"), function () {
      if (K.R.impTimeup === key) return;
      K.R.impTimeup = key;
      if (d.me.is_host) setTimeout(render, 60);   // the count button turns on
      setTimeout(function () { if (K.R && K.R.d && K.R.d.phase === "vote" && K.R.d.pub.rk === pub.rk) act("imp", "timeup"); }, 2500 + Math.floor(Math.random() * 1500));
    }, "imp-vclock");
  }
  function turnClock(d, mine) {
    var pub = d.pub, key = d.id + ":" + d.step + ":" + pub.cycle;
    return clock(d, pub.turn_at, (pub.csec | 0) || 20, L("Tid", "Time"), function () {
      if (K.R.impBuzz === key) return; K.R.impBuzz = key;
      if (S() && (mine || d.me.is_host)) S().feel("turn");
    }, "imp-tclock");
  }
  function onTurn(d) {   // haptic + sound once when my turn starts
    var key = d.id + ":" + d.game_no + ":" + d.step + ":" + d.pub.cycle;
    if (K.R.impTurn === key) return; K.R.impTurn = key;
    if (S()) { S().feel("turn"); S().sound.play("turn"); }
  }
  function placesBox(pub, pick, mine) {
    var box = el("div", { class: "pt-names imp-places" });
    (pub.places || []).forEach(function (n) {
      box.appendChild(btn(n, "pt-nb" + (mine === n ? " on" : ""), pick ? function () { pick(n); } : null, { "aria-pressed": String(mine === n), disabled: pick ? null : true }));
    });
    return box;
  }
  function verdict(pub) {
    if (!pub.out_k) return { name: L("Oavgjort!", "A tie!"), sub: pub.after === "revote" ? F(L("Ni röstar igen mellan {0}.", "You vote again between {0}."), (pub.ties || []).map(function (x) { return x.name; }).join(L(" och ", " and ")))
      : pub.after === "clue" ? L("Ingen åker ut. Ett varv till!", "Nobody is out. One more lap!") : L("Ingen åker ut. Impostern kommer undan!", "Nobody is out. The imposter gets away!") };
    var line = pub.out_imp ? L("…och VAR impostern!", "…and WAS the imposter!") : L("…och var INTE impostern.", "…and was NOT the imposter.");
    if (!pub.out_imp && pub.after === "end") line += " " + L("Impostern vinner!", "The imposter wins!");
    if (!pub.out_imp && pub.after === "clue") line += " " + L("Spelet fortsätter.", "The game goes on.");
    return { name: pub.out_name || "?", kick: L("Åker ut", "Is out"), line: line };
  }
  // T19-05: the vote reveal, the same on every phone, one beat per host step (pub.rv)
  function revealBox(d) {
    var s = S(), pub = d.pub, t = pub.tally || {}, v = verdict(pub);
    var rows = (t.counts || []).filter(function (c) { return (c.n | 0) > 0; }).map(function (c) { return { name: c.name, n: c.n }; });
    var beats = [{ k: "build", text: (t.n | 0) ? F(L("{0} röster är räknade…", "{0} votes are counted…"), t.n | 0) : L("Inga röster…", "No votes…") },
      { k: "bars", rows: rows }, { k: "focus", kick: v.kick, name: v.name, sub: v.sub }];
    if (v.line) beats.push({ k: "line", text: v.line });
    if (!s) return P(v.name + (v.line ? " " + v.line : ""));
    return s.reveal({ key: "imp:" + d.id + ":" + d.game_no + ":" + pub.cycle + ":" + (pub.revote ? "b" : "a"), beats: beats, cls: "imp-reveal",
      step: pub.v562 ? Math.min(beats.length - 1, pub.rv | 0) : null });   // no v562 = a server without the 0562 hooks: a timeline
  }
  function revealDone(d) { return !d.pub.v562 || (d.pub.rv | 0) >= (verdict(d.pub).line ? 3 : 2); }
  function endBox(d) {
    var pub = d.pub, krog = pub.mode === "krog", imps = (pub.imps || []).map(function (x) { return x.name; }).join(", ");
    var box = el("div", { class: "pt-reveal-word imp-end" }, [el("span", { text: krog ? L("Stället var", "The place was") : L("Ordet var", "The word was") }), el("b", { text: pub.word || "?" }),
      el("span", { "data-gi": "spy", text: (krog ? L("Spionen: ", "The spy: ") : L("Impostern: ", "The imposter: ")) + imps + (pub.hint_word ? " · " + L("ledtråd: ", "hint: ") + pub.hint_word : "") })]);
    (pub.awards || []).forEach(function (a) {
      if (a.t === "bluff") box.appendChild(el("span", { class: "imp-aw", "data-gi": "hide", text: F((a.n | 0) === 1 ? L("Bästa bluff: {0} (bara 1 röst)", "Best bluff: {0} (only 1 vote)") : L("Bästa bluff: {0} ({1} röster)", "Best bluff: {0} ({1} votes)"), a.name, a.n | 0) }));
      if (a.t === "steal") box.appendChild(el("span", { class: "imp-aw", "data-gi": "target", text: F(L("Stöld! {0} gissade rätt", "A steal! {0} guessed right"), a.name) }));
      if (a.t === "crew") box.appendChild(el("span", { class: "imp-aw", "data-gi": "people", text: F(L("Laget höll ihop: +2 till {0} spelare", "The team held: +2 for {0} players"), a.n | 0) }));
    });
    return box;
  }

  /* ---------- player phone ---------- */
  function pRoles(main, d) {
    var seen = K.R.impSeen === d.id + ":" + d.game_no, mine = !!(d.priv || {}).mine;
    main.appendChild(impCard(d, false));
    main.appendChild(btn(mine ? L("Klart! Väntar på de andra", "Done! Waiting for the others") : L("Jag har sett mitt kort", "I have seen my card"), "pt-go pt-xl" + (mine ? " done" : ""),
      function () { if (!mine) act("ready"); }, { disabled: mine || !seen ? true : null, "data-gi": "ok" }));
    if (!seen && !mine) main.appendChild(P(L("Håll fingret på kortet. Släpp så döljs det.", "Keep your finger on the card. Let go and it hides."), "pt-mute"));
  }
  function pClue(main, d) {
    var pub = d.pub, me = d.me, pr = d.priv || {}, krog = pub.mode === "krog";
    if (pub.turn_k === me.k) {
      onTurn(d);
      main.appendChild(el("div", { class: "pt-myturn" }, [el("div", { class: "pt-big-emo", "data-gi": krog ? "ask" : "mic" }),
        H(krog ? L("Din tur: ställ en fråga till någon", "Your turn: ask someone a question") : pub.typed ? L("Din tur: skriv en ledtråd", "Your turn: type a clue") : L("Din tur: säg ETT ord", "Your turn: say ONE word"))]));
      var tc = turnClock(d, true); if (tc) main.appendChild(tc);
      if (pub.typed && !krog) {
        main.appendChild(textInput("clue", 30, L("Ett ord om ordet…", "One word about the word…"), function (v) {
          if (!pr.imp && pr.word && norm(v).indexOf(norm(pr.word)) >= 0) { K.toast(L("Säg inte ordet själv!", "Do not say the word itself!"), { err: true, id: "imp-clue" }); return; }
          K.R.draft.clue = ""; act("clue", v);
        }));
      } else main.appendChild(btn(L("Klar", "Done"), "pt-go pt-xxl", function () { act("done"); }, { "data-gi": "ok" }));
    } else {
      main.appendChild(el("div", { class: "pt-turn" }, [el("span", { "data-gi": krog ? "ask" : "mic", text: krog ? L("Nu frågar", "Now asking") : L("Nu säger", "Now saying") }),
        el("b", { text: pub.turn_name || "?" }), el("span", { text: krog ? L("en fråga", "a question") : pub.typed ? L("skriver sin ledtråd", "types a clue") : L("sitt ord", "a word") })]));
      main.appendChild(P(F(L("Varv {0} av {1}", "Lap {0} of {1}"), pub.clue_round || 1, (pub.cycle | 0) > 1 ? 1 : pub.rounds || 1), "pt-mute"));
    }
    var cl = clueList(pub); if (cl) main.appendChild(cl);
    main.appendChild(impCard(d, true));
  }
  function pVote(main, d) {
    var pub = d.pub, pr = d.priv || {}, tied = (pub.tied || []).map(function (x) { return x.k; });
    var list = inPlayers(d).filter(function (p) { return !p.is_me && (!pub.revote || tied.indexOf(p.k) >= 0); });
    main.appendChild(H(pub.revote ? L("Omröstning! Bara mellan de två", "Re-vote! Only between these") : stLine("voteNow", "", "vote" + pub.cycle)));
    var vc = voteClock(d); if (vc) main.appendChild(vc);
    main.appendChild(nameButtons(list, pr.mine, function (p) { if (S()) S().feel("vote"); act("vote", p.k); }));
    main.appendChild(P(pr.mine ? F(L("Röst lagd på {0}. Du kan byta tills alla röstat.", "Vote on {0}. You can change it until everyone voted."), (byK(d, pr.mine) || {}).name || "?")
      : L("Tryck på den du misstänker.", "Tap the one you suspect."), "pt-mute", pr.mine ? "ok" : null));
    var cl = clueList(pub, L("Det här sa ni", "What you said")); if (cl) main.appendChild(cl);
    main.appendChild(impCard(d, true));
  }
  function pGuess(main, d) {
    var pub = d.pub, pr = d.priv || {};
    main.appendChild(el("div", { class: "pt-alarm" }, [el("div", { class: "pt-big-emo", "data-gi": "spy" }), H(L("Avslöjad!", "Caught!")),
      P(pub.mode === "krog" ? L("En chans att stjäla segern: vilket ställe är det?", "One chance to steal the win: which place is it?") : L("En chans att stjäla segern: gissa ordet!", "One chance to steal the win: guess the word!"))]));
    if (pub.mode === "krog") main.appendChild(placesBox(pub, function (n) { act("guess", n); }, pr.mine));
    else main.appendChild(textInput("guess", 40, L("Ordet är…", "The word is…"), function (v) { act("guess", v); }, pr.mine));
  }
  function pGuessed(main, d) {
    var pub = d.pub;
    main.appendChild(el("div", { class: "pt-stage" }, [P(F(L("{0} gissade:", "{0} guessed:"), pub.guesser_name || "?"), "pt-mute"), el("div", { class: "pt-huge", text: pub.guess || "…" }),
      el("div", { class: "pt-verdict " + (pub.guess_ok ? "good" : "bad"), "data-gi": pub.guess_ok ? "ok" : "no", text: pub.guess_ok ? L("Rätt!", "Right!") : L("Fel!", "Wrong!") })]));
  }
  function p(main, d) {
    var pub = d.pub || {}, me = d.me, pr = d.priv || {};
    if (d.phase === "guess" && pub.guesser_k === me.k) { pGuess(main, d); return; }
    if (d.phase === "end") { markUsed(d); endPlayer(main, d, endBox(d)); return; }
    if (d.phase === "result") { main.appendChild(revealBox(d)); if (pub.out_k === me.k) main.appendChild(P(K.text.outYou())); return; }
    if (d.phase === "guessed") { pGuessed(main, d); return; }
    if (me.status === "out") {
      waitScreen(main, d, "out");
      if (!pr.imp) main.appendChild(impCard(d, true));
      return;
    }
    if (d.phase === "roles") pRoles(main, d);
    else if (d.phase === "clue") pClue(main, d);
    else if (d.phase === "vote") pVote(main, d);
    else if (d.phase === "guess") {
      lookUp(main, P(F(pub.mode === "krog" ? L("{0} gissar stället…", "{0} guesses the place…") : L("{0} gissar ordet…", "{0} guesses the word…"), pub.guesser_name || "?"), null, "spy"));
      if (pub.mode === "krog") main.appendChild(placesBox(pub, null, null));
    } else lookUp(main, null);
  }

  /* ---------- host phone (big screen) ---------- */
  function head(d) {
    var pub = d.pub || {};
    return el("div", { class: "pt-cat" }, [el("span", { "data-gi": (d.opts && d.opts.gi) || "spy", text: pub.cat || "Imposter" }),
      el("span", { text: (pub.imp_n > 1 ? L("2 impostrar", "2 imposters") : pub.mode === "krog" ? L("1 spion", "1 spy") : L("1 imposter", "1 imposter")) + (pub.elim ? L(" · utslagning", " · elimination") : "") })]);
  }
  function hClue(main, d, foot) {
    var pub = d.pub, ord = pub.order || [], n = Math.max(1, ord.length), pos = d.step % n, krog = pub.mode === "krog";
    main.appendChild(head(d));
    main.appendChild(el("div", { class: "pt-stage" }, [
      el("div", { class: "pt-kick2", "data-gi": krog ? "ask" : "mic", text: krog ? L("Ställ en fråga till någon", "Ask someone a question") : pub.typed ? L("Skriv EN ledtråd", "Type ONE clue") : L("Säg ETT ord", "Say ONE word") }),
      el("div", { class: "pt-huge", text: pub.turn_name || "?" }),
      P(F(L("Varv {0} av {1} · tur {2}/{3}", "Lap {0} of {1} · turn {2}/{3}"), pub.clue_round || 1, (pub.cycle | 0) > 1 ? 1 : pub.rounds || 1, pos + 1, n), "pt-mute")]));
    var tc = turnClock(d, false); if (tc) main.appendChild(tc);
    var row = el("div", { class: "pt-order" });
    ord.forEach(function (o, i) { row.appendChild(el("span", { class: "pt-oi" + (i === pos ? " cur" : i < pos ? " past" : ""), text: o.name })); });
    main.appendChild(row);
    var cl = clueList(pub); if (cl) main.appendChild(cl);
    foot.appendChild(btn(L("Nästa ›", "Next ›"), "pt-go pt-xl", function () { act("next"); }));
    foot.appendChild(btn(L("Rösta nu", "Vote now"), "pt-alt", function () { if (pub.v562) act("imp", "tovote"); else act("tovote"); }, { "data-gi": "ballot" }));
  }
  function hVote(main, d, foot) {
    var pub = d.pub, need = K.players(d, function (x) { return x.need; }), done = need.filter(function (x) { return x.done; }).length;
    var over = leftMs(d, pub.vote_end) <= 0, all = need.length > 0 && done >= need.length;
    main.appendChild(head(d));
    main.appendChild(el("div", { class: "pt-stage" }, [el("div", { class: "pt-big-emo", "data-gi": "ballot" }),
      H(pub.revote ? L("Omröstning mellan de två", "Re-vote between the two") : L("Rösta på era lurar!", "Vote on your phones!"), "xl"),
      P(pub.revote ? (pub.tied || []).map(function (x) { return x.name; }).join(L(" eller ", " or ")) : L("Vem är impostern? Diskutera högt, rösta tyst.", "Who is the imposter? Talk out loud, vote in secret."))]));
    var vc = voteClock(d); if (vc) main.appendChild(vc);
    main.appendChild(progress(d));
    var cl = clueList(pub, L("Det här sa ni", "What you said")); if (cl) main.appendChild(cl);
    // T06-02: no count before all voted or the clock ran out
    foot.appendChild(btn(all || over ? L("Räkna rösterna ›", "Count the votes ›") : F(L("Väntar på röster ({0} av {1})", "Waiting for votes ({0} of {1})"), done, need.length), "pt-go pt-xl imp-count",
      function () { act("next"); }, { disabled: all || over ? null : true }));
  }
  function hResult(main, d, foot) {
    var pub = d.pub, rv = pub.rv | 0, fin = revealDone(d);
    main.appendChild(head(d));
    main.appendChild(revealBox(d));
    var lab = fin ? L("Vidare ›", "Go on ›") : rv === 0 ? L("Visa rösterna", "Show the votes") : rv === 1 ? (pub.out_k ? L("Vem åker ut?", "Who is out?") : L("Visa", "Show"))
      : L("Var det impostern?", "Was it the imposter?");
    foot.appendChild(btn(lab, "pt-go pt-xl imp-step", function () { if (fin) act("next"); else act("imp", "step"); }, { "data-gi": fin ? null : "play" }));
  }
  function hGuess(main, d, foot) {
    var pub = d.pub, krog = pub.mode === "krog";
    main.appendChild(el("div", { class: "pt-stage" }, [el("div", { class: "pt-big-emo", "data-gi": "spy" }), el("div", { class: "pt-huge", text: pub.guesser_name || "?" }),
      H(krog ? L("får EN chans att gissa stället!", "gets ONE chance to guess the place!") : L("får EN chans att gissa ordet!", "gets ONE chance to guess the word!"), "xl"),
      P(L("Rätt gissning = stöld av segern. Tystnad i lokalen!", "A right guess steals the win. Silence, please!"))]));
    if (krog) main.appendChild(placesBox(pub, null, null));
    foot.appendChild(btn(L("Hoppa över gissningen ›", "Skip the guess ›"), "pt-alt", function () { act("next"); }));
  }
  function hGuessed(main, d, foot) {
    var pub = d.pub;
    pGuessed(main, d);
    if (pub.after === "clue") main.appendChild(P(L("Men det finns en imposter kvar… Ett varv till!", "But one imposter is left… One more lap!")));
    if (!pub.guess_ok && pub.guess) foot.appendChild(btn(L("Godkänn ändå", "Accept anyway"), "pt-alt", function () { act("accept"); }, { "data-gi": "ok" }));
    foot.appendChild(btn(L("Vidare ›", "Go on ›"), "pt-go pt-xl", function () { act("next"); }));
  }
  function hEnd(main, d, foot) {
    var s = S(), pub = d.pub;
    markUsed(d);
    main.appendChild(el("div", { class: "pt-win imp-win" }, [el("div", { class: "pt-wl", "data-gia": pub.win === "imp" ? "spy" : "party",
      text: pub.win === "imp" ? (pub.mode === "krog" ? L("Spionen vann", "The spy won") : L("Impostern vann", "The imposter won")) : L("Truppen vann", "The crew won") })]));
    main.appendChild(endBox(d));
    if (s) s.results(main, el("div"), { players: K.players(d, function (x) { return x.in_game && x.status !== "left"; }).map(function (x) { return { k: x.k, name: x.name, score: x.score | 0, me: x.is_me }; }),
      noHero: true, host: false, seed: (d.game_no | 0) * 7, cls: { board: "pt-score" } });
    else main.appendChild(K.scoreboard(d, L("Ställning", "Standings")));
    endHostFoot(foot, d);
  }
  function h(main, d, foot) {
    if (d.phase === "roles") {
      main.appendChild(head(d));
      main.appendChild(el("div", { class: "pt-stage" }, [el("div", { class: "pt-big-emo", "data-gi": "shh" }), H(L("Kolla era lurar i hemlighet!", "Check your phones in secret!"), "xl"),
        P(L("Håll fingret på kortet för att se det. Visa inte skärmen för någon.", "Hold your finger on the card to see it. Do not show your screen."))]));
      main.appendChild(progress(d));
      foot.appendChild(btn(L("Starta orden", "Start the clues"), "pt-go pt-xl", function () { act("next"); }, { "data-gi": "play" }));
    } else if (d.phase === "clue") hClue(main, d, foot);
    else if (d.phase === "vote") hVote(main, d, foot);
    else if (d.phase === "result") hResult(main, d, foot);
    else if (d.phase === "guess") hGuess(main, d, foot);
    else if (d.phase === "guessed") hGuessed(main, d, foot);
    else if (d.phase === "end") hEnd(main, d, foot);
  }

  var game = { p: p, h: h, opts: opts, start: start,
    // pure parts for tests
    _t: { norm: norm, fresh: fresh, verdict: verdict, voteSecs: voteSecs } };

  function make(k) {
    if (!K) {
      K = k; H = k.H; P = k.P; L = k.L; act = k.act; btn = k.btn; byK = k.byK; chipOpt = k.chipOpt; el = k.el; endHostFoot = k.endHostFoot; endPlayer = k.endPlayer;
      inPlayers = k.inPlayers; lookUp = k.lookUp; nameButtons = k.nameButtons; progress = k.progress; render = k.render; rnd = k.rnd; setPref = k.setPref;
      stLine = k.stLine; textInput = k.textInput; waitScreen = k.waitScreen;
      loadWords();
      document.addEventListener("visibilitychange", function () { if (document.hidden && closeCard) closeCard(); });   // the app goes to the back: hide the card
    }
    return game;
  }
  (PN.partyGames = PN.partyGames || {}).imposter = make;
})();
