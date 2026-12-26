/* PintsNow — 🧠 Gängkollen: the question builder (PN.spelQuiz) + the round screens (PN.spelGames.quiz). Lazy; js/spel.js
   loads it with js/spel-ui.js.
   Lane a1priv (I-164 Wave A, T05-01/02/03/05/12/13/14): the facts come from the SERVER, quiz_facts(room) (migration 0557),
   built for the PLAYERS of the room: a member that any player blocked is not in them, a Spöke member is in no "tonight" fact,
   and there is no drink count at all.
   Lane bquiz (I-164 Wave B, T05-04/07/09/10/11, T18-06, T19-04/05/08): a real quiz. Migration 0559 gives every question a
   deadline (pub.dl, pub.qt), locks the first answer, gives speed points (500..1000 for a right answer, faster = more) and a
   live rank (pub.res.pts), closes the round at the deadline (quiz_tick, any phone; the server checks its own clock) and
   gives end awards (pub.awards). More drink-free question facts: quiz_more(room) (0559, completed nights only).
   Here: a hard timer that replaces the shell's soft one, an own look (letters A-D + the app's accent colours, not another
   quiz product's shapes and colours, T18-06), a staged reveal of the right answer and of who picked what on EVERY phone
   (PN.gameshell.reveal, same state = same show), the round board with points and rank moves, auto "next" on the host phone
   8 s after the reveal (with "Pausa", T05-11), and the end awards card (endCard).
   build(api, room, opts) → Promise of [{q, o: [2..4 options], a: right index}] (spel_act 'start' takes 3..30). No facts = []
   (the caller says "too few questions"): no fall-back to old phone reads. make(facts, more, opts) = the pure part (tests). */
(function () {
  "use strict";
  var W = typeof window !== "undefined" ? window : {};
  function en() { return !!(W.I18N && W.I18N.lang === "en"); }
  function L(sv, e) { return en() && e != null ? e : sv; }
  function F(s) { var a = arguments; return String(s).replace(/\{(\d)\}/g, function (m, i) { var v = a[+i + 1]; return v == null ? "" : v; }); }
  function store() {
    try { if (W.OLNU_STORE != null) return !!W.OLNU_STORE; } catch (e) {}
    try { return !!(W.document && W.document.documentElement.classList.contains("olnu-store")); } catch (e2) { return false; }
  }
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
  // [question, right, wrongs, 1 = about drinks (left out of a store build)]
  var QFIX = [
    ["Hur gammal måste man vara för att handla på Systembolaget?", "20 år", ["18 år", "21 år", "19 år"], 1],
    ["Vad är folköl?", "Öl med högst 3,5 % alkohol", ["Öl som bara säljs på midsommar", "Öl utan humle", "Öl med minst 5 %"], 1],
    ["Vilket land kommer pilsnern ifrån?", "Tjeckien", ["Tyskland", "Belgien", "Danmark"], 1],
    ["Vad är humle?", "En klätterväxt", ["En sorts jäst", "Ett korn", "En ölmätare"], 1],
    ["När är PintsNow-natten slut och allt börjar om?", "Kl 05:00", ["Kl 03:00", "Kl 00:00", "Kl 07:00"]],
    ["Vad händer om du använder Spökläget?", "Din pin syns inte på kartan", ["Du får dubbla meriter", "Gänget får en push", "Du försvinner ur gänget"]],
    ["Hur stark får lättöl vara?", "Högst 2,25 %", ["Högst 3,5 %", "Högst 1 %", "Högst 4,5 %"], 1],
    ["Vilken veckodag är midsommarafton?", "Alltid en fredag", ["Alltid en lördag", "Alltid den 24 juni", "Alltid en torsdag"]],
    ["Var görs de flesta dalahästar?", "I Nusnäs vid Mora", ["I Falun", "I Rättvik", "I Ludvika"]],
    ["När är Sveriges nationaldag?", "Den 6 juni", ["Den 1 maj", "Den 24 juni", "Den 6 juli"]],
    ["Vilken av de här städerna ligger i Dalarna?", "Ludvika", ["Västerås", "Gävle", "Örebro"]]
  ];
  // bquiz (T05-07): Swedish + Nordic facts for everybody (no drinks); QNEW_EN = the same in English, same order
  var QNEW = [
    ["Hur många landskap har Sverige?", "25", ["21", "29", "18"]],
    ["Vilket är Sveriges högsta berg?", "Kebnekaise", ["Sylarna", "Sarektjåkkå", "Åreskutan"]],
    ["Vilket år gick Sverige med i EU?", "1995", ["1991", "2001", "1986"]],
    ["Vilken är Sveriges största sjö?", "Vänern", ["Vättern", "Mälaren", "Siljan"]],
    ["Hur många kommuner har Sverige?", "290", ["210", "312", "350"]],
    ["Vad heter Finlands huvudstad på svenska?", "Helsingfors", ["Åbo", "Tammerfors", "Uleåborg"]],
    ["Vilket nordiskt land har flest invånare?", "Sverige", ["Danmark", "Norge", "Finland"]],
    ["Vilken färg har korset i Sveriges flagga?", "Gul", ["Vit", "Röd", "Blå"]]
  ];
  // English: the question (+ the options when they are words; place names stay as they are)
  var QNEW_EN = [
    ["How many provinces (landskap) does Sweden have?"], ["What is the highest mountain in Sweden?"], ["In which year did Sweden join the EU?"],
    ["What is the largest lake in Sweden?"], ["How many municipalities does Sweden have?"], ["What is the Swedish name of the capital of Finland?"],
    ["Which Nordic country has the most people?", "Sweden", ["Denmark", "Norway", "Finland"]],
    ["What colour is the cross on the Swedish flag?", "Yellow", ["White", "Red", "Blue"]]
  ];
  var WD = ["måndag", "tisdag", "onsdag", "torsdag", "fredag", "lördag", "söndag"];
  var WD_EN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  function wd(i) { return (en() ? WD_EN : WD)[i]; }
  function fixed() {
    return QFIX.concat(QNEW.map(function (x, i) { var e = en() && QNEW_EN[i]; return e ? [e[0], e[1] || x[1], e[2] || x[2]] : x; }));
  }

  // facts = quiz_facts answer: {n, members: [{k, name, meriter, rank, is_chief, is_owner, joined_at, home_town}], live_n,
  // out: [{k, name, place}], first: [{k, name, at}] (oldest first), first_ok}. more = quiz_more answer (0559): {bars: [{name, n}],
  // spread: [{k, name, n}], medals: [{k, name, n}], days: [{d (ISO weekday), n}]}, most first. No drink counts (T05-05).
  // opts = {store} (a store build gets no fact about drinks).
  function make(f, more, opts) {
    f = f || {}; more = more || {}; opts = opts || {};
    var all = (f.members || []).concat(f.out || [], f.first || [], more.spread || [], more.medals || []);
    var nm = uniq(all.filter(function (x, i, a) { return x && a.findIndex(function (y) { return y && y.k === x.k; }) === i; }));
    var named = function (l) { return (l || []).filter(function (x) { return x && x.k && nm[x.k]; }).map(function (x) { var y = Object.assign({}, x); y.name = nm[x.k]; return y; }); };
    var m = named(f.members), qs = [], add = function (q) { if (q) qs.push(q); };
    if (m.length >= 2) gangQs(f, more, m, named, add);
    shuffle(qs);
    // a few fixed facts so a small gang still gets a full game (max 1 fact per 3 gang questions, at least 3 questions)
    var st = opts.store == null ? store() : !!opts.store;
    var fx = shuffle(fixed().filter(function (x) { return !(st && x[3]); })), want = Math.max(3 - qs.length, Math.min(fx.length, Math.ceil(qs.length / 3)));
    for (var i = 0; i < want && i < fx.length; i++) { var q = qOf(fx[i][0], fx[i][1], fx[i][2]); if (q) qs.splice(Math.floor(Math.random() * (qs.length + 1)), 0, q); }
    return qs.slice(0, 30);
  }
  // the questions about the gang (m = members with unique names, at least 2)
  function gangQs(f, more, m, named, add) {
    var byK = {}; m.forEach(function (x) { byK[x.k] = x; });
    var asked = {};   // T05-12: one "who has the most …" answer per person, so two questions never have the same answer
    function topQ(q, t) { if (!t || !byK[t.k] || asked[t.k]) return; asked[t.k] = 1; add(qOf(q, byK[t.k].name, others(m, byK[t.k]))); }
    topQ(L("Vem i gänget har flest meriter?", "Who in the gang has the most merits?"), topBy(m, "meriter"));
    topQ(L("Vem har högst grad i gänget?", "Who has the highest rank in the gang?"), topBy(m, "rank"));
    var t = topBy(m, "rank", true);
    if (t) add(qOf(L("Vem är gängets menigaste menig (lägst grad)?", "Who has the lowest rank in the gang?"), t.name, others(m, t)));
    if (f.live_n != null) add(qOf(L("Hur många i gänget är ute just nu?", "How many of the gang are out right now?"), String(f.live_n | 0),
      nums(f.live_n | 0).concat([String(m.length)])));
    var ch = m.filter(function (x) { return x.is_chief; })[0];
    if (ch) add(qOf(L("Vem är gängets gruppchef?", "Who is the gang's chief?"), ch.name, others(m, ch)));
    var ow = m.filter(function (x) { return x.is_owner; })[0];
    if (ow && ow !== ch && m.length > 3) add(qOf(L("Vem startade gänget?", "Who started the gang?"), ow.name, others(m, ow)));   // T05-12
    var j = m.filter(function (x) { return x.joined_at; }).slice().sort(function (a, b) { return Date.parse(b.joined_at) - Date.parse(a.joined_at); });
    if (j.length >= 3 && Date.parse(j[0].joined_at) !== Date.parse(j[1].joined_at)) add(qOf(L("Vem är gängets nyaste rekryt?", "Who is the gang's newest recruit?"), j[0].name, others(m, j[0])));
    townQs(m, add);
    // T05-07: "Högre eller lägre?" instead of a number nobody can know
    var hm = shuffle(m.filter(function (x) { return (x.meriter | 0) > 0; }));
    var ha = hm[0], hb = hm.filter(function (x) { return (x.meriter | 0) !== (ha && ha.meriter | 0); })[0];
    if (ha && hb) add(qOf(F(L("{0} har {1} meriter. Har {2} fler eller färre?", "{0} has {1} merits. Does {2} have more or fewer?"), ha.name, ha.meriter | 0, hb.name),
      (hb.meriter | 0) > (ha.meriter | 0) ? L("Fler", "More") : L("Färre", "Fewer"), [(hb.meriter | 0) > (ha.meriter | 0) ? L("Färre", "Fewer") : L("Fler", "More")]));
    var out = named(f.out).filter(function (x) { return x.place; });
    if (out.length) {
      var w = shuffle(out.slice())[0], pl = out.map(function (x) { return x.place; }).filter(function (x) { return x !== w.place; });
      add(qOf(F(L("Var är {0} just nu?", "Where is {0} right now?"), w.name), w.place, shuffle(pl.concat(en() ? ["Home on the sofa", "In the kebab queue", "Lost in the woods", "On the bus"]
        : ["Hemma i soffan", "I kön till kebaben", "Vilse i skogen", "På bussen"]))));
    }
    // T05-03: the server orders by the first drink_log row of tonight (check-ins count, people who went home stay in);
    // first_ok = the first two are 10 min or more apart. Wrong options = only people who were out tonight.
    var first = named(f.first);
    if (f.first_ok && first.length >= 2) add(qOf(L("Vem kom ut först ikväll?", "Who came out first tonight?"), first[0].name, shuffle(first.slice(1).map(function (x) { return x.name; }))));
    moreQs(more, m, topQ, add);
  }
  function nums(n) {   // three believable wrong numbers around n
    n = Math.max(0, n | 0); var out = [], f = [0.5, 0.7, 1.4, 1.8, 2.5];
    shuffle(f).forEach(function (x) { var v = Math.round(n * x + (x < 1 ? -1 : 1) * (1 + Math.random() * 2)); if (v >= 0 && v !== n && out.indexOf(String(v)) < 0 && out.length < 3) out.push(String(v)); });
    for (var k = 1; out.length < 3; k++) if (out.indexOf(String(n + k * 3)) < 0) out.push(String(n + k * 3));
    return out;
  }
  var TOWNS = ["Borlänge", "Mora", "Göteborg", "Kiruna", "Ystad", "Falun"];
  function townQs(m, add) {
    var towns = m.filter(function (x) { return x.home_town; }), ht = shuffle(towns.slice())[0];
    if (ht) {
      var tw = towns.map(function (x) { return x.home_town; }).filter(function (x) { return x !== ht.home_town; });
      add(qOf(F(L("Vilken hemstad har {0}?", "What is {0}'s home town?"), ht.name), ht.home_town, shuffle(tw.concat(TOWNS))));
    }
    // the other way round: a town that only one member has (3+ members, so it is not a coin flip)
    var cnt = {}; towns.forEach(function (x) { cnt[x.home_town] = (cnt[x.home_town] | 0) + 1; });
    var solo = shuffle(towns.filter(function (x) { return cnt[x.home_town] === 1 && (!ht || x !== ht); }))[0];
    if (solo && m.length >= 3) add(qOf(F(L("Vem i gänget kommer från {0}?", "Who in the gang is from {0}?"), solo.home_town), solo.name, others(m, solo)));
  }
  // bquiz (T05-07): quiz_more facts, completed nights of the last 30 days only
  function moreQs(more, m, topQ, add) {
    var bars = (more.bars || []).filter(function (b) { return b && b.name; });
    if (bars.length >= 2 && (bars[0].n | 0) > (bars[1].n | 0)) add(qOf(L("Vilket ställe har gänget checkat in på flest kvällar den senaste månaden?",
      "Which place did the gang check in at on the most nights this past month?"), bars[0].name, shuffle(bars.slice(1).map(function (b) { return b.name; }))));
    var sp = (more.spread || []).filter(function (x) { return x && x.k; });
    if (sp.length >= 2 && m.length >= 3) topQ(L("Vem har checkat in på flest olika ställen den senaste månaden?", "Who checked in at the most different places this past month?"), topBy(sp, "n"));
    var md = (more.medals || []).filter(function (x) { return x && x.k; });
    if (md.length >= 2) topQ(L("Vem har flest medaljer i gänget?", "Who has the most medals in the gang?"), topBy(md, "n"));
    var days = (more.days || []).filter(function (x) { return x && x.d >= 1 && x.d <= 7; }), tot = days.reduce(function (s, x) { return s + (x.n | 0); }, 0);
    if (days.length && tot >= 3 && (!days[1] || (days[0].n | 0) > (days[1].n | 0))) {
      var right = days[0].d - 1, wrong = [4, 5, 3, 6, 2, 1, 0].filter(function (i) { return i !== right; }).slice(0, 3);
      add(qOf(L("Vilken kväll går gänget oftast ut?", "Which evening does the gang go out most often?"), wd(right), shuffle(wrong.map(wd))));
    }
  }
  function build(api, room, opts) {
    if (!api || !api.rpc || !room) return Promise.resolve([]);
    var parse = function (r) { if (!r || r.error) return null; return api.parseData ? api.parseData(r.data) : r.data; };
    var more = Promise.resolve(api.rpc("quiz_more", { p_room: room })).then(parse, function () { return null; });   // old server: none
    return Promise.all([api.rpc("quiz_facts", { p_room: room }), more]).then(function (x) {
      var d = parse(x[0]);
      return d && d.v ? make(d, x[1] && x[1].v ? x[1] : null, opts) : [];
    }, function () { return []; });
  }

  /* ---------- pure parts of the screens (tests) ---------- */
  var QL = ["A", "B", "C", "D"];
  // the reveal beats from one result state (the same on every phone): build-up → the right answer → how many picked each
  // option (right first) → who picked what → the fastest right answer → reactions
  function beats(pub) {
    pub = pub || {};
    var res = pub.res || {}, o = (pub.q && pub.q.o) || [], a = res.a | 0, by = {}, n = 0, items = [];
    (res.picks || []).forEach(function (p) { by[p.i] = p.names || []; n += (p.names || []).length; (p.names || []).forEach(function (nm) { if (nm) items.push({ from: nm, to: nm + ": " + QL[p.i] }); }); });
    var nRight = (by[a] || []).length, rows = o.map(function (t, i) { return { i: i, name: QL[i] + "  " + t, n: (by[i] || []).length }; });
    rows.sort(function (x, y) { return (x.i === a ? -1 : 0) - (y.i === a ? -1 : 0) || x.i - y.i; });
    var b = [{ k: "build", text: L("Rätt svar är …", "The right answer is …") },
      { k: "focus", kick: L("Rätt svar", "Right answer"), text: QL[a] + "  " + (o[a] || "?"),
        sub: n ? F(L("{0} av {1} hade rätt", "{0} of {1} got it right"), nRight, n) : L("Ingen hann svara", "Nobody answered in time") }];
    if (n) b.push({ k: "bars", rows: rows.map(function (r) { return { name: r.name, n: r.n }; }) });
    if (items.length) b.push({ k: "chips", title: L("Vem valde vad", "Who picked what"), items: items });
    var fast = (res.pts || []).filter(function (p) { return p.ok && p.name; }).sort(function (x, y) { return (x.ms | 0) - (y.ms | 0); })[0];
    if (fast) b.push({ k: "line", text: F(L("Snabbast rätt: {0} på {1} s (+{2})", "Fastest right: {0} in {1} s (+{2})"), fast.name, secs(fast.ms), fast.p | 0) });
    b.push({ k: "react" });
    return b;
  }
  function secs(ms) { var s = (Math.max(0, ms | 0) / 1000).toFixed(1); return en() ? s : s.replace(".", ","); }
  // the round board rows (pts from 0559, best first): rank, name, +points, total, move
  function rows(pts, meK) {
    return (pts || []).filter(function (p) { return p && p.name; }).map(function (p) {
      var up = p.up | 0;
      return { k: p.k, name: p.name, rk: p.rk | 0, p: p.p | 0, tot: p.tot | 0, me: !!meK && p.k === meK, move: up > 0 ? "↑" + up : up < 0 ? "↓" + -up : "" };
    });
  }
  // the end awards (0559 pub.awards; skill only, a scrubbed name = no award)
  function awardList(aw) {
    aw = aw || {}; var out = [];
    if (aw.fast && aw.fast.name) out.push({ gi: "fire", title: L("Blixten", "Lightning"), name: aw.fast.name, sub: F(L("snabbast rätt: {0} s i snitt", "fastest right: {0} s on average"), secs(aw.fast.ms)) });
    if (aw.streak && aw.streak.name) out.push({ gi: "target", title: L("Längsta raden", "Longest streak"), name: aw.streak.name, sub: F(L("{0} rätt i rad", "{0} right in a row"), aw.streak.n | 0) });
    if (aw.pct != null && (aw.n | 0) > 0) out.push({ gi: "star", title: L("Gängkoll", "Gang knowledge"), name: F(L("{0} % rätt", "{0} % right"), aw.pct | 0), sub: L("hela gänget", "the whole gang") });
    return out;
  }
  // the server clock: now on the server (d.now at the poll + the time since)
  function srvNow(d, recvAt) { var sn = Date.parse(d && d.now || ""); return isFinite(sn) ? sn + (Date.now() - (recvAt || Date.now())) : Date.now(); }
  function leftMs(d, recvAt) { var dl = Date.parse(d && d.pub && d.pub.dl || ""); return isFinite(dl) ? dl - srvNow(d, recvAt) : null; }

  // the end card: the awards (0559 pub.awards) under the winner of the room's results (spel-ui endShell 'extra'); null = none
  function endCard(d) {
    var pub = d && d.pub || {}, list = pub.aborted ? [] : awardList(pub.awards), gs = W.PN && W.PN.gameshell;
    if (!list.length || !gs) return null;
    var el = gs.el;
    return el("div", { class: "gs-titles gk-awards", role: "list", "aria-label": L("Utmärkelser", "Awards") }, list.map(function (x) {
      return el("div", { role: "listitem", class: "gs-title" }, [el("small", { "data-gi": x.gi, text: x.title }), el("b", { text: x.name }), el("small", { text: x.sub })]);
    }));
  }

  PN.spelQuiz = { build: build, make: make, beats: beats, rows: rows, awardList: awardList, leftMs: leftMs, endCard: endCard,
    texts: function () { return QFIX.concat(QNEW, QNEW_EN); } };

  /* ---------- the Gängkollen round screens (PN.spelGames.quiz). Lane b0shell moved them here; lane bquiz rebuilt them.
     K = the room kit of js/spel-ui.js (helpers + live getters K.st / K.A / K.root). ---------- */
  var roundInst = null;
  function rounds(K) {
    if (roundInst) return roundInst;
    var TX = K.TX, act = K.act, el = K.el, people = K.people, scoreboard = K.scoreboard;
    function S() { return W.PN && W.PN.gameshell; }
    function feel(k, n) { var s = S(); if (s) s.feel(k, n); else K.buzz(10); }
    // own look (T18-06): a letter + one of the app's accent colours (tokens), not shapes in another product's colours
    var QC = ["--gk-c: var(--pn-acc-skal);", "--gk-c: var(--pn-acc-games);", "--gk-c: var(--pn-acc-cam);", "--gk-c: var(--pn-acc-event);"];
    function oStyle(i) { return QC[i % 4] + "background: color-mix(in srgb, var(--gk-c) 22%, var(--ds-card, transparent))"; }
    function badge(i, t) { return el("i", { "aria-hidden": "true", style: "color:var(--gk-c);font-weight:800", text: t || QL[i] }); }
    function prompt(d, q) {
      return el("div", { class: "sp-prompt sp-qq" }, [el("small", { class: "gk-qn", text: F(L("Fråga {0} av {1}", "Question {0} of {1}"), d.round | 0, d.goal | 0) }), el("p", { text: q || "?" })]);
    }
    function rKey(d) { return d.id + ":" + d.game_no + ":" + d.round; }

    // T05-04: the deadline is the server's (pub.dl); at 0 any phone asks the server to close the round (quiz_tick)
    var ticks = {};
    function tick(d, n) {
      var key = rKey(d); n = n | 0;
      if (n > 3 || (ticks[key] | 0) > n) return;
      ticks[key] = n + 1;
      setTimeout(function () {
        var cur = K.st && K.st.d; if (!cur || rKey(cur) !== key || cur.phase !== "vote" || !K.A) return;
        Promise.resolve(K.A.rpc("quiz_tick", { p_room: d.id })).then(function (r) {
          var v = r && !r.error ? (K.A.parseData ? K.A.parseData(r.data) : r.data) : null;
          if (v && v.phase === "vote" && v.round === d.round) tick(d, n + 1);   // my clock ran a bit early: ask again
        }, function () {});
      }, n ? 1200 : 250 + Math.floor(Math.random() * 400));
    }
    function hardTimer(d, body) {
      var s = S(), left = leftMs(d, K.st && K.st.recvAt), qt = (d.pub && d.pub.qt) | 0;
      if (left == null || !qt) return null;
      var t0 = Date.now() + left - qt * 1000;
      var tm = s ? s.timer({ secs: qt, t0: t0, label: L("Svara", "Answer"), cls: "sp-timer gk-timer", onEnd: function () { tick(d, 0); } })
        : el("p", { class: "sp-muted gk-timer", text: Math.max(0, Math.ceil(left / 1000)) + " s" });
      var old = K.root && K.root.querySelector(".sp-timer");
      if (old && old.parentNode) old.parentNode.replaceChild(tm, old); else body.appendChild(tm);   // replaces the shell's soft 25 s timer
      return left;
    }
    function vote(body, foot, d) {
      var me = d.me || {}, q = d.pub.q || {}, o = q.o || [], mine = me.mine == null ? null : String(me.mine);
      // R-41: my tap waits for the server (K.st.pend): shown as "Skickar", not as "Låst"
      var pd = K.st && K.st.pend, pend = mine == null && pd && pd.a === "vote" && pd.key === K.st.key ? String(pd.val) : null;
      var left = hardTimer(d, body), late = left != null && left <= 0, locked = mine != null || pend != null || late;
      body.appendChild(prompt(d, q.q));
      var g = el("div", { class: "sp-qopts gk-opts" });
      o.forEach(function (t, i) {
        var on = (mine != null ? mine : pend) === String(i);
        g.appendChild(el("button", { type: "button", class: "sp-qo gk-o" + (on ? " on" : ""), "aria-pressed": String(on), disabled: locked && !on ? true : null,
          style: oStyle(i) + (locked && !on ? ";opacity:.45" : ""), onclick: function (e) {
            if (locked) return; locked = true; feel("vote", e.currentTarget); act("vote", i); K.render();
          } }, [badge(i), el("span", { text: t })]));
      });
      body.appendChild(g);
      var players = (d.players || []).filter(function (p) { return p.on; }), done = players.filter(function (p) { return p.done; }).length;
      body.appendChild(el("p", { class: mine != null ? "sp-ok gk-lock" : "sp-muted gk-hint", role: "status", text: mine != null
        ? F(L("Låst: svar {0}. Väntar på resten …", "Locked: answer {0}. Waiting for the rest …"), QL[+mine] || "?")
        : pend != null ? F(L("Skickar svar {0} …", "Sending answer {0} …"), QL[+pend] || "?")
        : late ? L("Tiden är ute!", "Time is up!") : left != null ? L("Svara snabbt: rätt svar ger upp till 1000 poäng.", "Answer fast: a right answer gives up to 1000 points.") : F(TX.waitN, players.length - done) }));
      if (S()) body.appendChild(S().count(done, players.length, "gk-count"));
      body.appendChild(people(d, { done: true }));
      if (left == null && K.canForce(d)) foot.appendChild(el("button", { type: "button", class: "sp-sec", text: TX.force, onclick: function () { act("force"); } }));   // old server: no deadline
    }

    // the result: staged reveal on every phone, then the options with who picked them, my points, the round board
    var autos = {};
    function result(body, foot, d) {
      var pub = d.pub || {}, res = pub.res || {}, q = pub.q || {}, o = q.o || [], a = res.a | 0, me = d.me || {}, s = S();
      body.appendChild(prompt(d, q.q));
      var after = el("div", { class: "gk-after", style: "display: flex; flex-direction: column; gap: var(--sp-3); margin-top: var(--sp-3)" });
      var picks = {}; (res.picks || []).forEach(function (p) { picks[p.i] = p.names || []; });
      var g = el("div", { class: "sp-qopts res gk-opts" });
      o.forEach(function (t, i) {
        g.appendChild(el("div", { class: "sp-qo gk-o" + (i === a ? " right" : " dim"), style: oStyle(i) + ";--i:" + i }, [badge(i, i === a ? "✓" : null),
          el("span", { text: t }), (picks[i] || []).length ? el("small", { text: picks[i].join(", ") }) : null]));
      });
      after.appendChild(myLine(res, me));
      if (res.pts) after.appendChild(board(rows(res.pts, me.k)));
      else after.appendChild(scoreboard(pub.board || d.players, false));   // old server: plain scores
      after.appendChild(g);
      var rv = s ? s.reveal({ key: "gk:" + rKey(d), beats: beats(pub), cls: "gk-reveal", onDone: function () { after.hidden = false; } }) : null;
      if (rv && !rv.gsDone()) after.hidden = true;
      if (rv) body.appendChild(rv);
      body.appendChild(after);
      next(foot, d, rv, !!pub.dl);
    }
    function myLine(res, me) {
      var p = (res.pts || []).filter(function (x) { return x.k === me.k; })[0], right = (res.right || []).some(function (x) { return x.k === me.k; });
      var voted = me.mine != null, t;
      if (p) t = p.ok ? F(L("Rätt! +{0} poäng på {1} s", "Right! +{0} points in {1} s"), p.p | 0, secs(p.ms)) : p.ans ? L("Fel den här gången. 0 poäng.", "Wrong this time. 0 points.") : L("Inget svar i tid. 0 poäng.", "No answer in time. 0 points.");
      else if (voted) t = right ? TX.qYou : TX.qYouNo;
      return t ? el("h2", { class: "gs-line gk-me" + (p && p.ok || (!p && right) ? " ok" : ""), role: "status", text: t }) : el("span");
    }
    function board(list) {
      return el("div", { class: "gs-list gk-board", role: "list", "aria-label": L("Ställning", "Scores") }, list.map(function (r) {
        return el("div", { role: "listitem", class: "gs-li" + (r.me ? " me" : "") }, [el("span", { text: r.rk + ". " + r.name }),
          r.p ? el("small", { class: "gk-plus", text: "+" + r.p }) : null, r.move ? el("small", { class: "gk-move", text: r.move }) : null, el("b", { text: String(r.tot) })]);
      }));
    }
    // T05-11: the host goes on with one tap, or by itself 8 s after the reveal ("Pausa" stops it)
    function next(foot, d, rv, auto) {
      var last = (d.round | 0) >= (d.goal | 0), key = rKey(d), st = autos[key] || (autos[key] = { paused: false, gone: false, at: 0 });
      var btn = el("button", { type: "button", class: "sp-main sp-lead", text: last ? L("Se slutresultatet", "See the final") : L("Nästa fråga", "Next question"),
        onclick: function (e) { e.currentTarget.disabled = true; st.gone = true; act("next"); } });
      foot.appendChild(btn);
      var host = d.v554 && d.host_k && d.me && d.host_k === d.me.k;
      if (!auto || !host || st.gone) return;
      // one small button holds the count-down: "Pausa · nästa fråga om 8 s" / "Fortsätt"
      var pause = el("button", { type: "button", class: "sp-sec gk-pause", "aria-live": "polite", onclick: function () { st.paused = !st.paused; st.at = 0; paint(); } });
      function paint() {
        if (st.paused) { pause.textContent = L("Fortsätt", "Resume"); return; }
        if (rv && !rv.gsDone()) { pause.textContent = L("Pausa", "Pause"); return; }
        if (!st.at) st.at = Date.now() + 8000;
        var s = Math.max(0, Math.ceil((st.at - Date.now()) / 1000));
        pause.textContent = L("Pausa", "Pause") + " · " + F(last ? L("slutresultatet om {0} s", "the final in {0} s") : L("nästa fråga om {0} s", "next question in {0} s"), s);
        if (s <= 0 && !st.gone && btn.isConnected) { st.gone = true; btn.disabled = true; act("next"); }
      }
      foot.appendChild(pause); paint();
      var born = Date.now(), iv = setInterval(function () {
        if (!btn.isConnected && (btn.gkSeen || Date.now() - born > 2000)) { clearInterval(iv); return; }
        if (btn.isConnected) btn.gkSeen = 1;
        if (st.gone) { clearInterval(iv); return; }
        paint();
      }, 250);
    }
    function quiz(body, foot) {
      var d = K.st.d;
      if (d.phase === "vote") vote(body, foot, d); else result(body, foot, d);
    }
    function watch(body, d) {
      var q = d.pub || {};
      hardTimer(d, body);
      body.appendChild(prompt(d, q.q && q.q.q));
    }
    return (roundInst = { round: quiz, watch: watch, endCard: endCard });
  }
  (PN.spelGames = PN.spelGames || {}).quiz = rounds;
})();
