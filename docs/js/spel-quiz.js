/* PintsNow — 🧠 Gängkollen question builder (PN.spelQuiz, lazy; js/spel.js loads it with js/spel-ui.js).
   Lane a1priv (I-164 Wave A, T05-01/02/03/05/12/13/14): the facts come from the SERVER, quiz_facts(room) (migration 0557), built
   for the PLAYERS of the room: a member that any player blocked is not in them, a Spöke member is in no "tonight" fact, and
   there is no drink count at all. Before: the host phone built the questions from ITS OWN group reads (its block list, the
   drink counts of a Spöke member, "flest / MINST drycker", a sip for a wrong answer).
   build(api, room) → Promise of [{q, o: [2..4 options], a: right index}] (spel_act 'start' takes 3..30). No facts = [] (the
   caller says "too few questions"): no fall-back to the old phone reads. make(facts) = the pure part (tests). */
(function () {
  "use strict";
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function cut(s, n) { s = String(s == null ? "" : s); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
  // 2–4 options with the answer at a random place; null when it cannot be a fair question
  function qOf(q, right, wrongs) {
    var seen = {}, o = [cut(right, 48)]; seen[o[0].toLowerCase()] = 1;
    wrongs.forEach(function (w) { w = cut(w, 48); if (o.length < 4 && w && !seen[w.toLowerCase()]) { seen[w.toLowerCase()] = 1; o.push(w); } });
    if (o.length < 2) return null;
    var ord = shuffle(o.map(function (x, i) { return i; }));
    return { q: cut(q, 160), o: ord.map(function (i) { return o[i]; }), a: ord.indexOf(0) };
  }
  function nums(n) {   // three believable wrong numbers around n
    n = Math.max(0, n | 0); var out = [], f = [0.5, 0.7, 1.4, 1.8, 2.5];
    shuffle(f).forEach(function (x) { var v = Math.round(n * x + (x < 1 ? -1 : 1) * (1 + Math.random() * 2)); if (v >= 0 && v !== n && out.indexOf(String(v)) < 0 && out.length < 3) out.push(String(v)); });
    for (var k = 1; out.length < 3; k++) if (out.indexOf(String(n + k * 3)) < 0) out.push(String(n + k * 3));
    return out;
  }
  // who has the most/least of a field; null on a tie or when nobody has any
  function topBy(m, f, low) {
    var s = m.filter(function (x) { return x[f] != null; }).slice().sort(function (a, b) { return low ? (a[f] | 0) - (b[f] | 0) : (b[f] | 0) - (a[f] | 0); });
    if (s.length < 2 || (s[0][f] | 0) === (s[1][f] | 0) || (!low && !(s[0][f] | 0))) return null;
    return s[0];
  }
  function others(m, x) { return shuffle(m.filter(function (y) { return y !== x; }).map(function (y) { return y.name; })); }
  // T05-14: two members with the same name get "(2)", "(3)" so every option is one person
  function uniq(list) {
    var n = {}, out = {};
    (list || []).forEach(function (x) { var b = String(x.name || "?"); n[b] = (n[b] | 0) + 1; out[x.k] = n[b] > 1 ? b + " (" + n[b] + ")" : b; });
    return out;
  }
  var QFIX = [
    ["Hur gammal måste man vara för att handla på Systembolaget?", "20 år", ["18 år", "21 år", "19 år"]],
    ["Vad är folköl?", "Öl med högst 3,5 % alkohol", ["Öl som bara säljs på midsommar", "Öl utan humle", "Öl med minst 5 %"]],
    ["Vilket land kommer pilsnern ifrån?", "Tjeckien", ["Tyskland", "Belgien", "Danmark"]],
    ["Vad är humle?", "En klätterväxt", ["En sorts jäst", "Ett korn", "En ölmätare"]],
    ["När är PintsNow-natten slut och allt börjar om?", "Kl 05:00", ["Kl 03:00", "Kl 00:00", "Kl 07:00"]],
    ["Vad händer om du använder Spökläget?", "Din pin syns inte på kartan", ["Du får dubbla meriter", "Gänget får en push", "Du försvinner ur gänget"]],
    ["Hur stark får lättöl vara?", "Högst 2,25 %", ["Högst 3,5 %", "Högst 1 %", "Högst 4,5 %"]],
    ["Vilken veckodag är midsommarafton?", "Alltid en fredag", ["Alltid en lördag", "Alltid den 24 juni", "Alltid en torsdag"]],
    ["Var görs de flesta dalahästar?", "I Nusnäs vid Mora", ["I Falun", "I Rättvik", "I Ludvika"]],
    ["När är Sveriges nationaldag?", "Den 6 juni", ["Den 1 maj", "Den 24 juni", "Den 6 juli"]],
    ["Vilken av de här städerna ligger i Dalarna?", "Ludvika", ["Västerås", "Gävle", "Örebro"]]
  ];
  // facts = quiz_facts answer: {n, members: [{k, name, meriter, rank, is_chief, is_owner, joined_at, home_town}], live_n,
  // out: [{k, name, place}], first: [{k, name, at}] (oldest first), first_ok}. No drink counts (T05-05: no drink ranking).
  function make(f) {
    f = f || {};
    var nm = uniq((f.members || []).concat(f.out || [], f.first || []).filter(function (x, i, a) { return a.findIndex(function (y) { return y.k === x.k; }) === i; }));
    var named = function (l) { return (l || []).filter(function (x) { return x && x.k && nm[x.k]; }).map(function (x) { var y = Object.assign({}, x); y.name = nm[x.k]; return y; }); };
    var m = named(f.members), qs = [], add = function (q) { if (q) qs.push(q); };
    if (m.length >= 2) {
      var t, top = null;
      if ((t = topBy(m, "meriter"))) { top = t; add(qOf("Vem i gänget har flest meriter?", t.name, others(m, t))); }
      if ((t = topBy(m, "rank")) && t !== top) add(qOf("Vem har högst grad i gänget?", t.name, others(m, t)));   // T05-12: not the same answer twice
      if ((t = topBy(m, "rank", true))) add(qOf("Vem är gängets menigaste menig (lägst grad)?", t.name, others(m, t)));
      if (f.live_n != null) add(qOf("Hur många i gänget är ute just nu?", String(f.live_n | 0), nums(f.live_n | 0).concat([String(m.length)])));
      var ch = m.filter(function (x) { return x.is_chief; })[0];
      if (ch) add(qOf("Vem är gängets gruppchef?", ch.name, others(m, ch)));
      var ow = m.filter(function (x) { return x.is_owner; })[0];
      if (ow && ow !== ch && m.length > 3) add(qOf("Vem startade gänget?", ow.name, others(m, ow)));   // T05-12
      var j = m.filter(function (x) { return x.joined_at; }).slice().sort(function (a, b) { return Date.parse(b.joined_at) - Date.parse(a.joined_at); });
      if (j.length >= 3 && Date.parse(j[0].joined_at) !== Date.parse(j[1].joined_at)) add(qOf("Vem är gängets nyaste rekryt?", j[0].name, others(m, j[0])));
      var towns = m.filter(function (x) { return x.home_town; }), ht = shuffle(towns.slice())[0];
      if (ht) {
        var tw = towns.map(function (x) { return x.home_town; }).filter(function (x) { return x !== ht.home_town; });
        add(qOf("Vilken hemstad har " + ht.name + "?", ht.home_town, shuffle(tw.concat(["Borlänge", "Mora", "Göteborg", "Kiruna", "Ystad", "Falun"]))));
      }
      var r2 = shuffle(m.filter(function (x) { return (x.meriter | 0) >= 2; }))[0];
      if (r2) add(qOf("Hur många meriter har " + r2.name + "?", String(r2.meriter | 0), nums(r2.meriter | 0)));
      var out = named(f.out).filter(function (x) { return x.place; });
      if (out.length) {
        var w = shuffle(out.slice())[0], pl = out.map(function (x) { return x.place; }).filter(function (x) { return x !== w.place; });
        add(qOf("Var är " + w.name + " just nu?", w.place, shuffle(pl.concat(["Hemma i soffan", "I kön till kebaben", "Vilse i skogen", "På bussen"]))));
      }
      // T05-03: the server orders by the first drink_log row of tonight (check-ins count, people who went home stay in);
      // first_ok = the first two are 10 min or more apart. Wrong options = only people who were out tonight.
      var first = named(f.first);
      if (f.first_ok && first.length >= 2) add(qOf("Vem kom ut först ikväll?", first[0].name, shuffle(first.slice(1).map(function (x) { return x.name; }))));
    }
    shuffle(qs);
    // a few fixed facts so a small gang still gets a full game (max 1 fact per 3 gang questions, at least 3 questions)
    var fx = shuffle(QFIX.slice()), want = Math.max(3 - qs.length, Math.min(fx.length, Math.ceil(qs.length / 3)));
    for (var i = 0; i < want && i < fx.length; i++) { var q = qOf(fx[i][0], fx[i][1], fx[i][2]); if (q) qs.splice(Math.floor(Math.random() * (qs.length + 1)), 0, q); }
    return qs.slice(0, 30);
  }
  function build(api, room) {
    if (!api || !api.rpc || !room) return Promise.resolve([]);
    return api.rpc("quiz_facts", { p_room: room }).then(function (r) {
      if (!r || r.error) return [];
      var d = api.parseData ? api.parseData(r.data) : r.data;
      return d && d.v ? make(d) : [];
    }, function () { return []; });
  }
  PN.spelQuiz = { build: build, make: make };

  /* ---------- the Gängkollen round screen (PN.spelGames.quiz). Lane b0shell: moved 1:1 out of js/spel-ui.js, so the
     Gängkollen lane owns one file. K = the room kit of js/spel-ui.js (helpers + live getters K.st / K.A / K.root). ---------- */
  var roundInst = null;
  function rounds(K) {
    if (roundInst) return roundInst;
    var F = K.F, TX = K.TX, act = K.act, buzz = K.buzz, canForce = K.canForce, el = K.el, people = K.people, scoreboard = K.scoreboard;

    var QSH = ["▲", "◆", "●", "■"];
    function quiz(body, foot) {
      var d = K.st.d, me = d.me || {}, q = d.pub.q || {}, o = q.o || [], mine = me.mine == null ? null : String(me.mine);
      var waiting = (d.players || []).filter(function (p) { return p.on && !p.done; }).length;
      body.appendChild(el("div", { class: "sp-prompt sp-qq" }, [el("p", { text: q.q || "?" })]));
      if (d.phase === "vote") {
        var g = el("div", { class: "sp-qopts" });
        o.forEach(function (t, i) {
          g.appendChild(el("button", { type: "button", class: "sp-qo sp-qo" + i + (mine === String(i) ? " on" : ""), "aria-pressed": String(mine === String(i)),
            onclick: function () { buzz(10); act("vote", i); } }, [el("i", { "aria-hidden": "true", text: QSH[i] }), el("span", { text: t })]));
        });
        body.appendChild(g);
        body.appendChild(el("p", { class: mine ? "sp-ok" : "sp-muted", text: mine ? TX.voted : F(TX.waitN, waiting) }));
        body.appendChild(people(d, { done: true }));
        if (canForce(d)) foot.appendChild(el("button", { type: "button", class: "sp-sec", text: TX.force, onclick: function () { act("force"); } }));
        return;
      }
      var res = d.pub.res || {}, a = res.a | 0, right = res.right || [], wrong = res.wrong || [];
      var picks = {}; (res.picks || []).forEach(function (p) { picks[p.i] = p.names || []; });
      var g2 = el("div", { class: "sp-qopts res" });
      o.forEach(function (t, i) {
        g2.appendChild(el("div", { class: "sp-qo sp-qo" + i + (i === a ? " right" : " dim"), style: "--i:" + i }, [el("i", { "aria-hidden": "true", text: i === a ? "✓" : QSH[i] }),
          el("span", { text: t }), (picks[i] || []).length ? el("small", { text: picks[i].join(", ") }) : null]));
      });
      body.appendChild(g2);
      var iWas = right.some(function (p) { return p.k === me.k; }), iVoted = mine != null;
      if (iVoted) body.appendChild(el("h2", { class: "sp-drink", text: iWas ? TX.qYou : TX.qYouNo }));
      body.appendChild(el("p", { class: "sp-twist", text: !right.length ? TX.qNone : !wrong.length ? TX.qAll : F(TX.qWrong, wrong.map(function (p) { return p.name; }).join(", ")) }));
      body.appendChild(scoreboard(d.pub.board || d.players, false));
      foot.appendChild(el("button", { type: "button", class: "sp-main sp-lead", text: d.round >= d.goal ? TX.toEnd : TX.next, onclick: function (e) { e.currentTarget.disabled = true; act("next"); } }));
    }

    return (roundInst = { round: quiz, watch: function (body, d) { var q = d.pub || {}; body.appendChild(el("div", { class: "sp-prompt sp-qq" }, [el("p", { text: (q.q && q.q.q) || "?" })])); } });
  }
  (PN.spelGames = PN.spelGames || {}).quiz = rounds;
})();
