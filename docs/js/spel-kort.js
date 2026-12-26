/* PintsNow — Skämskort: round screens (PN.spelGames.kort, lazy; js/spel.js loads it with js/spel-ui.js).
   Lane b0shell moved it here (one game lane owns one file). Lane bkort (games Wave B, I-164, ops plan/games/t2 T01):
     - "Läs upp": the judge shows the answers ONE by one on every phone (server pub.rv, 0560 olnu_kort_act 'step'); everybody can
       react (pub.re counts); then the pick (T01-01, T19-12). A judge phone without 0560 = the old list (all at once).
     - "Vem skrev vad?": after the crown the winner pops (PN.gameshell.reveal) and every answer shows its writer (olnu_kort_info).
     - "Skriv egna kort": a player writes cards about the gang into the room deck (ids >= 10000). Moderation: length, blanks,
       links, numbers, minors, drink push, slurs (bad(); the server checks the same list), "Anmäl" hides a card at once.
     - Swedish in the filled sentence (T01-02): the white card starts in lower case inside a sentence (not a name: SPEL_CARDS.cap,
       not an inner capital); "Ingen ___" / "mer ___" / "min ___" drop the "En"/"Ett" of the card.
     - The end: "Kvällens bästa svar" (the crowned answers, most reactions first; T01-11). Judge: no "Välj 1 kort" (T20-06).
   K = the room kit of js/spel-ui.js (helpers + live getters K.st / K.A / K.root). round(body, foot), watch(body, d), endCard(d),
   lobby(body, d) (an entry for the lobby; spel-ui.js calls it when the coordinator adds the hook). Pure parts: PN.spelKort. */
(function () {
  "use strict";
  var K = null, C, F, L, TX, act, buzz, canForce, el, ix, people, pick, render, scoreboard;   // the room kit (make sets it once)
  var OWN = 10000;   // a card id >= 10000 = a card the gang wrote (0560)
  function S() { return window.PN && PN.gameshell; }

  /* ---------- pure parts: the filled sentence + the moderation check (tests/unit/bkort.test.mjs) ---------- */
  var BARE = /(?:^|[\s"'(])(ingen|inga|inget|mer|min|mitt|mina|din|ditt|dina|sin|sitt|sina|vår|vårt|våra)\s*$/i;
  function midOf(before) { return /[^.!?"\s]\s*$/.test(before) || /[,:]\s*$/.test(before); }
  // one white card in a blank: before = the black text before the blank; keep = keep the first letter as it is (a name)
  function fixWhite(before, w, keep) {
    w = String(w == null ? "" : w);
    if (!midOf(String(before || ""))) return w;
    if (BARE.test(before)) w = w.replace(/^(?:En|Ett|en|ett)\s+(?=\S)/, "");
    var first = (w.match(/^\S+/) || [""])[0];
    if (!keep && /^\p{Lu}/u.test(w) && !/\p{Lu}/u.test(first.slice(1))) w = w.charAt(0).toLowerCase() + w.slice(1);
    return w;
  }
  // the parts of a filled black card: [{t, fill}] (fill = a white card or the empty blank "_____")
  function fillParts(black, whites, keeps) {
    var parts = String(black == null ? "" : black).split("___"), out = [];
    parts.forEach(function (t, i) {
      if (t) out.push({ t: t, fill: false });
      if (i < parts.length - 1) out.push({ t: whites && whites[i] != null ? fixWhite(t, whites[i], keeps && keeps[i]) : "_____", fill: true });
    });
    if (parts.length === 1 && whites && whites.length) { out.push({ t: " ", fill: false }); out.push({ t: String(whites[0]), fill: true }); }
    return out;
  }
  function norm(t) { return String(t == null ? "" : t).replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").replace(/_{2,}/g, "___").trim(); }
  var BAD = [
    ["link", /(?:https?:|www\.|[a-z0-9-]\.(?:se|com|nu|net|org|io|app|me)(?![a-z])|@[a-z0-9-]+\.[a-z])/i],
    ["number", /[0-9](?:[ -]?[0-9]){6,}/],
    ["minor", /(?<![\p{L}\p{N}_])(?:barn(?!dom)\p{L}*|\p{L}+barn(?:et|en|ens|ets|s)?|unge|ungen|ungar|ungarna|tonåring\p{L}*|minderårig\p{L}*|konfirm\p{L}*|lågstadie\p{L}*|mellanstadie\p{L}*|högstadie\p{L}*|dagis\p{L}*|förskole\p{L}*)(?![\p{L}\p{N}_])/iu],
    ["minor", /[0-9]+ *-? *åring/i],
    ["minor", /(?<![\p{L}\p{N}_])(?:ett|två|tre|fyra|fem|sex|sju|åtta|nio|tio|elva|tolv|tretton|fjorton|femton|sexton|sjutton) ?-?åring/iu],
    ["drink", /(?<![\p{L}\p{N}_])(?:drick|dricker|dricka|drickas|klunk\p{L}*|shot|shots|shotten|botten upp|svep|svepa|sveper|hinka|hinkar|bjuder(?! in)|en till)(?![\p{L}\p{N}_])/iu, /vatten/i],
    ["slur", /(?<![\p{L}\p{N}_])(?:neger|negern|negrer|negrerna|nigg\p{L}*|svartskall\p{L}*|blatte|blattar|blattarna|zigenar\p{L}*|bögjävl\p{L}*|bögjävel|mongo|cp-\p{L}+|cpskad\p{L}*|retard\p{L}*|efterbliv\p{L}*|hora|horan|hororna|våldt\p{L}*|pedofil\p{L}*|incest|självmord\p{L}*)(?![\p{L}\p{N}_])/iu]
  ];
  // null = OK, else the reason: length, blanks, link, number, minor, drink, slur (0560 olnu_kort_bad has the same rules)
  function bad(text, kind) {
    var t = norm(text), n = Array.from(t).length, bl = t.split("___").length - 1;
    if (kind === "b" ? n < 8 || n > 120 : n < 2 || n > 70) return "length";
    if (kind === "b" ? bl > 1 : bl > 0) return "blanks";
    for (var i = 0; i < BAD.length; i++) if (BAD[i][1].test(t) && !(BAD[i][2] && BAD[i][2].test(t))) return BAD[i][0];
    return null;
  }
  if (!window.PN) window.PN = {};
  PN.spelKort = { fixWhite: fixWhite, fillParts: fillParts, norm: norm, bad: bad, OWN: OWN };

  /* ---------- the room's own cards + authors + best answers (0560 olnu_kort_info) ---------- */
  var KS = fresh(null);
  function fresh(room) { return { room: room, cards: {}, info: null, key: "", busy: false, again: false, old: false, missAt: 0, step: "", shown: {}, my: {} }; }
  function parse(x) { return K.A && K.A.parseData ? K.A.parseData(x) : x; }
  function gone(err) { var m = String((err && (err.message || err.code)) || ""); return /PGRST202|olnu_kort_|does not exist|Could not find/i.test(m); }
  function room(d) { if (KS.room !== d.id) KS = fresh(d.id); }
  function ids(d) {
    var pub = d.pub || {}, me = d.me || {}, out = [];
    (me.hand || []).concat(pub.black != null ? [pub.black] : [], pub.win && pub.win.cards || []).forEach(function (i) { out.push(+i); });
    (pub.answers || []).forEach(function (a) { (a.cards || []).forEach(function (i) { out.push(+i); }); });
    return out.filter(function (i) { return i >= OWN; });
  }
  function redraw() {
    var s = K.st; if (!s || !s.d || s.view !== "room" || s.d.id !== KS.room) return;
    var b = K.root && K.root.querySelector(".sp-body"), top = b ? b.scrollTop : 0;
    render();
    var nb = K.root && K.root.querySelector(".sp-body"); if (nb) nb.scrollTop = top;
  }
  // ask the server when: an own card id we cannot read, the crown / the end (authors, best), the deck changed (pub.kg), force
  function need(d, force) {
    if (!d || !d.id || KS.old || !K.A || !K.A.rpc) return;
    room(d);
    var pub = d.pub || {}, key = d.id + ":" + d.game_no + ":" + d.round + ":" + d.phase + ":" + (pub.kg | 0);
    var miss = ids(d).some(function (i) { return !KS.cards[i]; }), want = force || miss || d.phase === "result" || d.phase === "end" || (pub.kg | 0) > 0;
    if (!want || (key === KS.key && !force && !(miss && Date.now() - KS.missAt > 5000))) return;
    if (KS.busy) { KS.again = true; return; }
    KS.busy = true; KS.key = key; if (miss) KS.missAt = Date.now();
    K.A.rpc("olnu_kort_info", { p_room: d.id }).then(function (r) {
      KS.busy = false;
      if (r && r.error) { if (gone(r.error)) KS.old = true; return; }
      var x = parse(r.data); if (!x || KS.room !== d.id) return;
      var was = JSON.stringify(KS.info); KS.info = x; KS.cards = {};
      (x.cards || []).forEach(function (c) { KS.cards[+c.id] = c; });
      if (JSON.stringify(x) !== was) redraw();
      if (KS.again) { KS.again = false; if (K.st && K.st.d) need(K.st.d); }
    }, function () { KS.busy = false; });
  }
  // a 0560 act; the answer is a fresh view (same round and phase = it is drawn at once, else the poll takes it)
  function kact(a, val, data) {
    var d = K.st && K.st.d; if (!d || !K.A || !K.A.rpc) return Promise.resolve(null);
    return K.A.rpc("olnu_kort_act", { p_room: d.id, p_act: a, p_val: val == null ? null : String(val), p_data: data || null }).then(function (r) {
      if (r && r.error) { if (gone(r.error)) { KS.old = true; redraw(); } return { error: r.error }; }
      var x = parse(r.data), v = x && x.view, s = K.st;
      if (v && s && s.d && v.id === s.d.id && v.game_no === s.d.game_no && v.round === s.d.round && v.phase === s.d.phase && (v.v | 0) >= (s.d.v | 0)) { s.d = v; s.v = v.v; redraw(); }
      return x || {};
    }, function (e) { return { error: e || { message: "network" } }; });
  }

  /* ---------- card text ---------- */
  function own(i) { return KS.cards[+i]; }
  function ownText(c) { return !c ? "…" : c.gone ? L("(Borttaget kort)", "(Removed card)") : c.t == null ? L("(Dolt kort)", "(Hidden card)") : c.t; }
  function blackText(i) { return +i >= OWN ? ownText(own(i)) : C().black[ix("black", i)] || "___"; }
  function whiteText(i) { return +i >= OWN ? ownText(own(i)) : C().white[ix("white", i)] || "…"; }
  function keepCap(i) { if (+i >= OWN) return true; var cap = C().cap && C().cap.white; return !!(cap && cap.indexOf(+ix("white", i)) >= 0); }
  function filled(bi, cards, cls) {
    var box = el("div", { class: "sp-fill-card " + (cls || "") }), p = el("p");
    var parts = fillParts(blackText(bi), cards ? cards.map(whiteText) : null, cards ? cards.map(keepCap) : null);
    parts.forEach(function (x) { p.appendChild(x.fill ? el("b", { class: "sp-fill", text: x.t }) : document.createTextNode(x.t)); });
    box.appendChild(p);
    var tag = (cards || []).concat([bi]).filter(function (i) { return +i >= OWN; }).length;
    if (tag) box.appendChild(el("small", { class: "bk-tag", "data-gi": "cards", text: L("Gängkort", "Gang card") }));
    return box;
  }
  function blackCard(d, judge) {
    return el("div", { class: "sp-black" }, [el("p", { text: String(blackText(d.pub.black)).replace(/___/g, "_____") }),
      el("small", { text: judge ? L("Du är domare", "You are the judge") : d.pub.pick > 1 ? TX.pick2 : F(TX.pickN, 1) })]);
  }
  function same(a, b) { return a && b && a.length === b.length && a.every(function (x, i) { return +x === +b[i]; }); }
  function nowMs(d) { var now = Date.parse(d.now || ""); return isFinite(now) ? now + (Date.now() - ((K.st && K.st.recvAt) || Date.now())) : Date.now(); }
  function ageOf(d, t) { var x = Date.parse(t || ""); return isFinite(x) ? nowMs(d) - x : 1e9; }
  function rkey(d) { return d.id + ":" + d.game_no + ":" + d.round; }

  /* ---------- reactions (counts only; one tap per player, answer and kind; never on your own answer) ---------- */
  var KINDS = [["laugh", "Haha"], ["wow", "Oj"], ["salute", "Respekt"], ["hide", "Pinsamt"]];
  function reCount(d, i, k) { var re = (d.pub || {}).re || {}; return ((re[String(i)] || {})[k]) | 0; }
  function reactRow(d, i, mine) {
    var row = el("div", { class: "gs-react bk-react", role: "group", style: "margin-top: var(--sp-2)", "aria-label": L("Reagera på svaret", "React to the answer") });
    KINDS.forEach(function (x) {
      var n = reCount(d, i, x[0]), tapped = !!KS.my[rkey(d) + ":" + i + ":" + x[0]];
      row.appendChild(el("button", { type: "button", class: "gs-rb" + (tapped ? " on" : ""), "data-gi": x[0], "data-k": x[0], disabled: mine || KS.old ? true : null,
        "aria-pressed": String(tapped), "aria-label": x[1] + (n ? " " + n : ""), onclick: function (e) {
          var s = S(); if (s) s.feel("tap", e.currentTarget);
          var key = rkey(d) + ":" + i + ":" + x[0]; if (KS.my[key]) return;
          KS.my[key] = 1; var pub = K.st.d.pub = K.st.d.pub || {}, re = pub.re = pub.re || {}, a = re[String(i)] = re[String(i)] || {};
          a[x[0]] = (a[x[0]] | 0) + 1; redraw(); kact("react", x[0], { i: i });
        } }, n ? [el("b", { text: String(n) })] : null));
    });
    return row;
  }
  function reSum(d, i) { return KINDS.map(function (x) { return [x[0], reCount(d, i, x[0])]; }).filter(function (x) { return x[1] > 0; }); }
  function reBadges(d, i) {
    var l = reSum(d, i); if (!l.length) return null;
    return el("span", { class: "bk-re", "aria-label": L("Reaktioner", "Reactions") }, l.map(function (x) { return el("span", { "data-gi": x[0], text: String(x[1]) }); }));
  }

  /* ---------- pick: the hand; the judge waits (and can write a card) ---------- */
  function pickView(body, foot, d) {
    var pub = d.pub || {}, me = d.me || {};
    var waiting = (d.players || []).filter(function (p) { return p.on && !p.judge && !p.done; }).length;
    if (me.judge) {
      body.appendChild(blackCard(d, true));
      body.appendChild(el("div", { class: "sp-judgebox" }, [el("b", { text: TX.judge }), el("p", { text: TX.youJudge }), el("p", { class: "sp-muted", text: F(TX.waitN, waiting) })]));
      body.appendChild(people(d, { done: true }));
      body.appendChild(writeBtn(L("Skriv ett eget kort medan du väntar", "Write your own card while you wait")));
      if (canForce(d)) foot.appendChild(el("button", { type: "button", class: "sp-sec", text: TX.force, onclick: function () { act("force"); } }));
      return;
    }
    body.appendChild(blackCard(d, false));
    var mine = Array.isArray(me.mine) ? me.mine : null;
    if (mine && !K.st.editing) {
      body.appendChild(filled(pub.black, mine, "mine"));
      body.appendChild(el("p", { class: "sp-ok", text: pick(TX.played) }));
      body.appendChild(el("p", { class: "sp-muted", text: F(TX.waitN, waiting) }));
      body.appendChild(people(d, { done: true }));
      body.appendChild(writeBtn(L("Skriv ett eget kort", "Write your own card")));
      foot.appendChild(el("button", { type: "button", class: "sp-sec", text: TX.change, onclick: function () { K.st.editing = true; K.st.sel = []; render(); } }));
      if (canForce(d)) foot.appendChild(el("button", { type: "button", class: "sp-sec", text: TX.force, onclick: function () { act("force"); } }));
      return;
    }
    var need1 = pub.pick | 0 || 1;
    var hand = el("div", { class: "sp-hand", role: "group", "aria-label": F(TX.pickN, need1) });
    (me.hand || []).forEach(function (c) {
      var at = K.st.sel.indexOf(c), oc = +c >= OWN ? own(c) : null;
      if (oc && oc.gone) return;   // a reported card leaves the hand view at once
      hand.appendChild(el("button", { type: "button", class: "sp-white" + (at >= 0 ? " on" : "") + (oc ? " bk-own" : ""), "aria-pressed": String(at >= 0), onclick: function () {
        var i = K.st.sel.indexOf(c);
        if (i >= 0) K.st.sel.splice(i, 1); else { if (K.st.sel.length >= need1) K.st.sel.shift(); K.st.sel.push(c); }
        buzz(8); render();
      } }, [at >= 0 && need1 > 1 ? el("i", { class: "sp-no", text: String(at + 1) }) : null, el("span", { text: whiteText(c) }),
        oc ? el("small", { class: "bk-tag", "data-gi": "cards", text: L("Gängkort", "Gang card") }) : null]));
    });
    if (K.st.sel.length) body.appendChild(filled(pub.black, K.st.sel, "preview"));
    body.appendChild(hand);
    var pd = K.st.pend, wait = !!pd && pd.a === "play" && pd.key === K.st.key;   // R-41: the card is on its way (sent again until the server has it)
    foot.appendChild(el("button", { type: "button", class: "sp-main", disabled: wait || K.st.sel.length !== need1, text: wait ? L("Skickar…", "Sending…") : need1 > 1 ? TX.play2 : TX.play, onclick: function (e) {
      e.currentTarget.disabled = true; K.st.editing = false; act("play", null, { cards: K.st.sel.slice() });
    } }));
  }

  /* ---------- judge: "Läs upp" one by one on every phone, then the pick ---------- */
  // how many answers are open: 1..n = reading, n + 1 = the pick. No step yet: the judge's phone sends step 1 at once; a phone
  // without 0560 (or an old judge phone: nothing after 4 s) = the pick at once (the old list).
  function shownOf(d) {
    var pub = d.pub || {}, n = (pub.answers || []).length, me = d.me || {};
    if (KS.old || !n) return n + 1;
    if (pub.rv != null) return Math.max(1, Math.min(n + 1, pub.rv | 0));
    if (me.judge) return 1;
    return ageOf(d, pub.t1) > 4000 ? n + 1 : 0;
  }
  function judgeView(body, foot, d) {
    var pub = d.pub || {}, me = d.me || {}, ans = pub.answers || [], n = ans.length, can = !!me.can_force, who = pub.judge_name || "?";
    if (me.judge && pub.rv == null && !KS.old && KS.step !== rkey(d)) { KS.step = rkey(d); kact("step", 1); }
    var rv = shownOf(d), mineOf = function (a) { return Array.isArray(me.mine) && same(me.mine, a.cards); };
    if (rv === 0) {   // the judge gets ready (a moment)
      body.appendChild(blackCard(d, false));
      body.appendChild(waitBox(F(L("{0} gör sig redo att läsa upp…", "{0} gets ready to read…"), who), L("Svaren kommer ett i taget.", "The answers come one at a time.")));
      return;
    }
    if (rv <= n) { readView(body, foot, d, rv, n, can, who, mineOf); return; }
    body.appendChild(el("h3", { class: "sp-h", text: me.judge ? TX.pickWin : (can ? TX.judgeAway : F(TX.judging, who)) }));
    var list = el("div", { class: "sp-answers", role: can ? "radiogroup" : null });
    ans.forEach(function (a) {
      var on = K.st.win === a.i, card = filled(pub.black, a.cards, (on ? "on" : "") + (mineOf(a) ? " mine" : "")), b = reBadges(d, a.i);
      if (b) card.appendChild(b);
      if (can) list.appendChild(el("button", { type: "button", role: "radio", "aria-checked": String(on), class: "sp-ans", onclick: function () { K.st.win = a.i; buzz(8); render(); } }, [card]));
      else list.appendChild(el("div", { class: "sp-ans" }, [card]));
    });
    body.appendChild(list);
    if (can) foot.appendChild(el("button", { type: "button", class: "sp-main gs-main", "data-gi": "crown", disabled: K.st.win == null, text: L("Kora vinnaren", "Crown the winner"),
      onclick: function (e) { e.currentTarget.disabled = true; act("best", K.st.win); } }));
    else foot.appendChild(waitBox(F(L("{0} väljer vinnaren nu", "{0} picks the winner now"), who), L("Håll pokeransiktet.", "Keep a poker face.")));
  }
  function readView(body, foot, d, rv, n, can, who, mineOf) {
    var pub = d.pub || {}, me = d.me || {}, a = pub.answers[rv - 1], key = rkey(d);
    body.appendChild(el("h3", { class: "sp-h bk-step", text: me.judge ? F(L("Läs upp svar {0} av {1}", "Read answer {0} of {1}"), rv, n) : F(L("{0} läser upp svar {1} av {2}", "{0} reads answer {1} of {2}"), who, rv, n) }));
    var fresh1 = KS.shown[key] !== rv, card = filled(pub.black, a.cards, "bk-cur" + (mineOf(a) ? " mine" : "") + (fresh1 ? " gs-beat gs-focus in" : ""));
    KS.shown[key] = rv;
    var cp = card.querySelector("p"); if (cp) cp.setAttribute("style", "font-size: var(--fs-22)");   // the card in focus: bigger, read it out loud
    body.appendChild(card);
    if (fresh1) { var s = S(); if (s) { s.feel("reveal", card); s.sound.play("reveal"); } }
    body.appendChild(reactRow(d, a.i, mineOf(a)));
    if (rv > 1) {
      var old = el("div", { class: "sp-answers bk-read", "aria-label": L("Upplästa svar", "Answers read") });
      for (var j = rv - 2; j >= 0; j--) { var c = filled(pub.black, pub.answers[j].cards, "bk-old" + (mineOf(pub.answers[j]) ? " mine" : "")), bb = reBadges(d, pub.answers[j].i); if (bb) c.appendChild(bb); old.appendChild(c); }
      body.appendChild(el("h3", { class: "sp-h", text: L("Upplästa", "Read so far") })); body.appendChild(old);
    }
    if (can) {
      var go = function (to) { return function (e) { e.currentTarget.disabled = true; K.st.d.pub.rv = to; redraw(); kact("step", to); }; };
      foot.appendChild(el("button", { type: "button", class: "sp-main gs-main bk-next", "data-gia": "right", text: rv < n ? L("Nästa svar", "Next answer") : L("Till valet", "Go to the pick"), onclick: go(rv + 1) }));
      if (rv < n) foot.appendChild(el("button", { type: "button", class: "sp-sec bk-all", text: L("Visa alla", "Show all"), onclick: go(n + 1) }));
    } else foot.appendChild(waitBox(F(L("{0} läser upp", "{0} reads out loud"), who), L("Reagera på svaret!", "React to the answer!")));
  }
  function waitBox(text, sub) { var s = S(); return s ? s.wait({ text: text, sub: sub, cls: "sp-wait" }) : el("p", { class: "sp-wait", role: "status", text: text }); }

  /* ---------- result: the winner pops on every phone, then "Vem skrev vad?" ---------- */
  function authorsOf(d) { var x = KS.info; return x && x.authors && x.game_no === d.game_no && x.round === d.round ? x.authors : null; }
  function byLine(d, cards) {
    var c = (cards || []).map(own).filter(function (x) { return x && x.by; })[0];
    return c ? el("p", { class: "sp-muted bk-by", "data-gi": "cards", text: F(L("Kortet skrevs av {0}", "{0} wrote the card"), c.by) }) : null;
  }
  function resultView(body, foot, d) {
    var pub = d.pub || {}, me = d.me || {}, w = pub.win || {}, s = S(), au = authorsOf(d);
    need(d);
    var meWon = w.k === me.k, name = meWon ? L("Du", "You") : (w.name || "?");
    if (s) body.appendChild(s.reveal({ key: "bk:" + rkey(d), cls: "bk-rv", beats: [{ k: "build", text: L("Och rundans vinnare är …", "And the winner of the round is …") },
      { k: "focus", kick: meWon ? L("Du vann rundan!", "You won the round!") : L("Rundans vinnare", "Winner of the round"), name: w.name || "?", sub: F(TX.hasPts, w.name || "?", w.score | 0, TX.pts) }] }));
    body.appendChild(el("div", { class: "sp-win" }, [s ? null : el("h2", { text: F(L("{0} vinner rundan!", "{0} wins the round!"), name) }),
      filled(pub.black, w.cards || [], "winner"), byLine(d, w.cards), s ? null : el("p", { class: "sp-muted", text: F(TX.hasPts, w.name || "?", w.score | 0, TX.pts) })]));
    if (w.i != null && !KS.old) body.appendChild(reactRow(d, w.i, w.k === me.k));
    var others = (pub.answers || []).filter(function (a) { return a.i !== w.i; });
    if (others.length && au) {
      body.appendChild(el("h3", { class: "sp-h bk-who", text: L("Vem skrev vad?", "Who wrote what?") }));
      var box = el("div", { class: "sp-answers bk-authors" });
      others.forEach(function (a, n) {
        var x = au.filter(function (y) { return y.i === a.i; })[0] || {}, card = filled(pub.black, a.cards, "bk-old" + (x.me ? " mine" : ""));
        var who = x.me ? L("Du", "You") : x.name || L("Någon", "Someone");
        box.appendChild(el("div", { class: "bk-au gs-beat in", style: "animation-delay: calc(var(--m-5) + var(--m-3) * " + n + ")" },
          [el("p", { class: "bk-au-n" }, [el("b", { text: who }), document.createTextNode(" " + L("skrev", "wrote"))]), card, reBadges(d, a.i)]));
      });
      body.appendChild(box);
    }
    body.appendChild(scoreboard(pub.board || d.players, false));
    foot.appendChild(el("button", { type: "button", class: "sp-main sp-lead gs-main", "data-gia": "right", text: L("Nästa runda", "Next round"), onclick: function (e) { e.currentTarget.disabled = true; act("next"); } }));
  }

  /* ---------- "Skriv egna kort": a sheet over the room (outside the room DOM, so a poll redraw keeps the text) ---------- */
  var WHY = {
    length: function (k) { return k === "b" ? L("Skriv 8–120 tecken.", "Write 8–120 characters.") : L("Skriv 2–70 tecken.", "Write 2–70 characters."); },
    blanks: function (k) { return k === "b" ? L("Högst en lucka (___).", "At most one blank (___).") : L("Ett svarskort har ingen lucka.", "An answer card has no blank."); },
    link: function () { return L("Inga länkar eller mejl.", "No links or e-mail."); },
    number: function () { return L("Inga telefonnummer.", "No phone numbers."); },
    minor: function () { return L("Inget om barn.", "Nothing about children."); },
    drink: function () { return L("Inget som säger åt någon att dricka.", "Nothing that tells anyone to drink."); },
    slur: function () { return L("Det ordet går inte här.", "That word is not OK here."); },
    too_many: function () { return L("Du har redan 3 kort i leken.", "You already have 3 cards in the deck."); },
    room_full: function () { return L("Leken är full för i kväll.", "The deck is full for tonight."); },
    same_card: function () { return L("Det kortet finns redan.", "That card is in the deck already."); }
  };
  function why(code, kind) { var f = WHY[code]; return f ? f(kind) : L("Det gick inte. Försök igen.", "That did not work. Try again."); }
  function writeBtn(text) {
    if (KS.old || !K.A || !K.A.rpc) return null;
    return el("button", { type: "button", class: "sp-sec bk-write", "data-gi": "cards", text: text, onclick: function () { openWriter(); } });
  }
  function openWriter() {
    var d = K.st && K.st.d; if (!d) return;
    var old = document.querySelector(".bk-sheet"); if (old) old.remove();
    var st = { kind: "w" }, box = el("div", { class: "sp-ask bk-sheet", role: "dialog", "aria-modal": "true", "aria-label": L("Skriv ett eget kort", "Write your own card"), style: "position: fixed; z-index: 2160" });
    var card = el("div", { class: "sp-ask-c bk-wc", style: "max-height: 92vh; overflow-y: auto" }), ta = el("textarea", { class: "bk-input inp", rows: "3", maxlength: "70", style: "width: 100%; box-sizing: border-box; min-height: 88px; padding: var(--sp-3); font: inherit; font-size: var(--fs-16); resize: none", "aria-label": L("Kortets text", "Card text") });
    var msg = el("p", { class: "sp-muted bk-msg", role: "status" }), go = el("button", { type: "button", class: "sp-main gs-main bk-go", "data-gi": "ok", text: L("Lägg i leken", "Add to the deck") });
    var seg = el("div", { class: "sp-seg", role: "radiogroup", "aria-label": L("Sorts kort", "Card type") }), list = el("div", { class: "bk-mine" });
    function close() { box.remove(); }
    function paint() {
      var t = norm(ta.value), b = t ? bad(t, st.kind) : "length", n = Array.from(t).length, max = st.kind === "b" ? 120 : 70;
      ta.setAttribute("maxlength", String(max));
      ta.setAttribute("placeholder", st.kind === "b" ? L("T.ex. Det Lisa aldrig erkänner: ___.", "E.g. What Lisa never admits: ___.") : L("T.ex. Oskars dansmoves på Mallis", "E.g. Oskar's dance moves on holiday"));
      Array.prototype.forEach.call(seg.children, function (x) { var on = x.getAttribute("data-k") === st.kind; x.className = on ? "on" : ""; x.setAttribute("aria-checked", String(on)); });
      var full = KS.info && (KS.info.mine_n | 0) >= (KS.info.max | 0 || 3);
      msg.textContent = full ? why("too_many") : t && b ? why(b, st.kind) : n + " / " + max + (st.kind === "b" ? " · " + L("Skriv ___ där svaret ska in.", "Write ___ where the answer goes.") : "");
      msg.className = "sp-muted bk-msg" + ((t && b) || full ? " sp-warn" : "");
      go.disabled = !!b || !!full;
      paintMine(list);
    }
    [["w", L("Svarskort (vitt)", "Answer card (white)")], ["b", L("Frågekort (svart)", "Prompt card (black)")]].forEach(function (x) {
      seg.appendChild(el("button", { type: "button", role: "radio", "data-k": x[0], text: x[1], onclick: function () { st.kind = x[0]; paint(); } }));
    });
    ta.addEventListener("input", paint);
    go.addEventListener("click", function () {
      var t = norm(ta.value); if (bad(t, st.kind)) { paint(); return; }
      go.disabled = true;
      kact("write", null, { kind: st.kind, t: t }).then(function (x) {
        if (x && x.error) { var m = String(x.error.message || ""), c = (m.match(/bad_text:(\w+)/) || [])[1] || (m.match(/too_many|room_full|same_card/) || [])[0];
          msg.textContent = why(c, st.kind); msg.className = "sp-muted bk-msg sp-warn"; go.disabled = false; return; }
        ta.value = ""; var s = S(); if (s) s.feel("tap", go);
        if (K.A.toast) K.A.toast(L("Kortet ligger i leken.", "The card is in the deck."), { id: "spel" });
        if (K.st && K.st.d) need(K.st.d, true);
        paint();
      });
    });
    card.appendChild(el("h3", { text: L("Skriv ett eget kort", "Write your own card") }));
    card.appendChild(el("p", { class: "sp-muted", text: L("Om gänget, för gänget. Kortet hamnar i leken i det här rummet.", "About the gang, for the gang. The card goes into the deck of this room.") }));
    card.appendChild(seg); card.appendChild(ta); card.appendChild(msg); card.appendChild(go);
    card.appendChild(el("p", { class: "sp-muted bk-rules", text: L("Inga barn, inga nummer eller länkar, inget som säger åt någon att dricka. Alla kan anmäla ett kort: då försvinner det.",
      "No children, no numbers or links, nothing that tells anyone to drink. Anyone can report a card: then it is gone.") }));
    card.appendChild(list);
    card.appendChild(el("button", { type: "button", class: "sp-sec bk-close", text: L("Stäng", "Close"), onclick: close }));
    box.addEventListener("click", function (e) { if (e.target === box) close(); });
    box.appendChild(card); document.body.appendChild(box);
    box.bkPaint = paint; paint(); need(d, true);
    try { ta.focus(); } catch (e) {}
  }
  // the gang's cards in this room: mine (take back) and the others (report)
  function paintMine(list) {
    list.innerHTML = "";
    var cs = ((KS.info && KS.info.cards) || []).filter(function (c) { return !c.gone; });
    if (!cs.length) return;
    list.appendChild(el("h3", { class: "sp-h", text: F(L("Gängets kort ({0})", "The gang's cards ({0})"), cs.length) }));
    cs.forEach(function (c) {
      list.appendChild(el("div", { class: "gs-li bk-card" }, [el("span", { text: (c.kind === "b" ? L("Svart: ", "Black: ") : "") + ownText(c) }),
        el("button", { type: "button", class: "sp-sec bk-rep", style: "margin-left: auto", text: c.mine ? L("Ta tillbaka", "Take back") : L("Anmäl", "Report"), onclick: function (e) {
          e.currentTarget.disabled = true;
          kact("report", c.id).then(function () { if (K.A.toast) K.A.toast(c.mine ? L("Kortet är borta.", "The card is gone.") : L("Tack. Kortet är borta och anmält.", "Thanks. The card is gone and reported."), { id: "spel" });
            if (K.st && K.st.d) need(K.st.d, true); });
        } })]));
    });
  }
  // the open sheet follows new server info (the list of cards)
  function repaintSheet() { var b = document.querySelector(".bk-sheet"); if (b && b.bkPaint) b.bkPaint(); }

  /* ---------- the end: the last winning card + "Kvällens bästa svar" ---------- */
  function endCard(d) {
    need(d);
    var box = el("div", { class: "bk-end" }, [filled(d.pub.black, (d.pub.win && d.pub.win.cards) || [], "winner")]), best = KS.info && KS.info.game_no === d.game_no ? KS.info.best : null;
    if (best && best.length > 1) {
      box.appendChild(el("h3", { class: "sp-h bk-best", "data-gi": "star", text: L("Kvällens bästa svar", "Best answers tonight") }));
      best.forEach(function (b) {
        var c = filled(b.b, b.c || [], "bk-old"), x = el("p", { class: "sp-muted", text: (b.name || L("Någon", "Someone")) + (b.re ? " · " + (b.re === 1 ? L("1 reaktion", "1 reaction") : F(L("{0} reaktioner", "{0} reactions"), b.re)) : "") });
        box.appendChild(el("div", { class: "bk-au" }, [c, x]));
      });
    }
    return box;
  }

  function kort(body, foot) {
    var d = K.st.d; room(d);
    if (ids(d).some(function (i) { return !KS.cards[i]; })) need(d);
    if (d.phase === "pick") pickView(body, foot, d);
    else if (d.phase === "judge") judgeView(body, foot, d);
    else if (d.phase === "result") resultView(body, foot, d);
    repaintSheet();
  }
  var api = {
    round: kort,
    watch: function (body, d) { room(d); body.appendChild(blackCard(d, false)); var b = writeBtn(L("Skriv ett eget kort", "Write your own card")); if (b) body.appendChild(b); },
    endCard: endCard,
    // the lobby entry (spel-ui.js lobby(): `if (mod(d.game) && mod(d.game).lobby) mod(d.game).lobby(body, d);`)
    lobby: function (body, d) {
      room(d); need(d, !KS.info);
      var n = ((KS.info && KS.info.cards) || []).filter(function (c) { return !c.gone; }).length, b = writeBtn(L("Skriv egna kort om gänget", "Write your own cards about the gang"));
      if (!b) return;
      body.appendChild(el("div", { class: "bk-lobby" }, [b, el("p", { class: "sp-muted", text: n ? F(L("{0} egna kort ligger i leken.", "{0} own cards are in the deck."), n) : L("Max 3 kort var. De hamnar i leken i kväll.", "Max 3 cards each. They go into tonight's deck.") })]));
    },
    _ks: function () { return KS; }
  };
  function make(k) {
    if (!K) { K = k; C = k.C; F = k.F; L = k.L; TX = k.TX; act = k.act; buzz = k.buzz; canForce = k.canForce; el = k.el; ix = k.ix; people = k.people; pick = k.pick; render = k.render; scoreboard = k.scoreboard; }
    return api;
  }
  var reg = PN.spelGames = PN.spelGames || {};
  reg.kort = make;
})();
