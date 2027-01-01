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
   Lane r-games (review 26 Dec 2026, R-44): no repeats. Every question has a key (q.key: the type + a hash of the names in it).
   quiz_pool(room) (0600) says which keys the group has had, on any phone; this phone remembers them too (olnu.quizAsked, for an
   old server). pickN() takes only new ones; when they run out, the ones asked longest ago. More to ask: "Vem sa det?" from
   Citatboken, questions the group writes (quiz_own_add, "Skriv egna frågor" in the lobby), pairs, and 60+ general facts.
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
    ["Vad händer om du använder Spökläget?", "Din pin syns inte på kartan", ["Du får dubbla poäng", "Gänget får en push", "Du försvinner ur gänget"]],
    ["Hur stark får lättöl vara?", "Högst 2,25 %", ["Högst 3,5 %", "Högst 1 %", "Högst 4,5 %"], 1],
    ["Vilken veckodag är midsommarafton?", "Alltid en fredag", ["Alltid en lördag", "Alltid den 24 juni", "Alltid en torsdag"]],
    ["Var görs de flesta dalahästar?", "I Nusnäs vid Mora", ["I Falun", "I Rättvik", "I Ludvika"]],
    ["När är Sveriges nationaldag?", "Den 6 juni", ["Den 1 maj", "Den 24 juni", "Den 6 juli"]],
    ["Vilken av de här städerna ligger i Dalarna?", "Ludvika", ["Västerås", "Gävle", "Örebro"]]
  ];
  var QFIX_EN = [
    ["How old must you be to buy at Systembolaget?", "20", ["18", "21", "19"]], ["What is folköl?", "Beer with 3.5% alcohol at most", ["Beer sold at midsummer only", "Beer without hops", "Beer with at least 5%"]],
    ["Which country does pilsner come from?", "Czechia", ["Germany", "Belgium", "Denmark"]], ["What are hops?", "A climbing plant", ["A kind of yeast", "A grain", "A beer gauge"]],
    ["When does the PintsNow night end and everything start over?", "05:00", ["03:00", "00:00", "07:00"]],
    ["What happens when you use Ghost mode?", "Your pin is not on the map", ["You get double points", "The gang gets a push", "You leave the gang"]],
    ["How strong may lättöl be?", "2.25% at most", ["3.5% at most", "1% at most", "4.5% at most"]], ["Which weekday is Midsummer's Eve?", "Always a Friday", ["Always a Saturday", "Always 24 June", "Always a Thursday"]],
    ["Where are most Dala horses made?", "In Nusnäs near Mora", ["In Falun", "In Rättvik", "In Ludvika"]], ["When is Sweden's national day?", "6 June", ["1 May", "24 June", "6 July"]],
    ["Which of these towns is in Dalarna?", "Ludvika", ["Västerås", "Gävle", "Örebro"]]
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
  // r-games R-44: general knowledge, no drinks: [question, right, wrongs]; sv and en in the same order (unit test)
  var QMORE = {
    sv: [
      ["Vad heter Islands huvudstad?", "Reykjavik", ["Akureyri", "Tórshavn", "Nuuk"]],
      ["Vad heter Australiens huvudstad?", "Canberra", ["Sydney", "Melbourne", "Perth"]],
      ["Vad heter Kanadas huvudstad?", "Ottawa", ["Toronto", "Montréal", "Vancouver"]],
      ["Vad heter Turkiets huvudstad?", "Ankara", ["Istanbul", "Izmir", "Antalya"]],
      ["Vilken planet är störst i vårt solsystem?", "Jupiter", ["Saturnus", "Neptunus", "Jorden"]],
      ["Vilken planet ligger närmast solen?", "Merkurius", ["Venus", "Mars", "Jorden"]],
      ["Vilket grundämne har tecknet Fe?", "Järn", ["Fluor", "Fosfor", "Silver"]],
      ["Vilket grundämne har tecknet Au?", "Guld", ["Silver", "Aluminium", "Argon"]],
      ["Hur många strängar har en vanlig gitarr?", "6", ["4", "5", "8"]],
      ["Hur många tangenter har ett vanligt piano?", "88", ["76", "92", "100"]],
      ["Hur många ishockeyspelare har ett lag på isen, med målvakten?", "6", ["5", "7", "8"]],
      ["Vilket år sjönk Titanic?", "1912", ["1905", "1918", "1923"]],
      ["Vilket år gick de första människorna på månen?", "1969", ["1959", "1965", "1972"]],
      ["Vilket år föll Berlinmuren?", "1989", ["1979", "1985", "1991"]],
      ["Vilket är världens största hav?", "Stilla havet", ["Atlanten", "Indiska oceanen", "Norra ishavet"]],
      ["Vilket djur är störst i världen?", "Blåvalen", ["Elefanten", "Valhajen", "Giraffen"]],
      ["Hur många hjärtan har en åttaarmad bläckfisk?", "3", ["1", "2", "8"]],
      ["Hur många ben har en spindel?", "8", ["6", "10", "12"]],
      ["Vilken är Sveriges tredje största stad?", "Malmö", ["Uppsala", "Västerås", "Örebro"]],
      ["Vid vilken sjö ligger Mora?", "Siljan", ["Vättern", "Hjälmaren", "Runn"]],
      ["Var går Vasaloppet i mål?", "Mora", ["Sälen", "Falun", "Rättvik"]],
      ["Hur långt är Vasaloppet?", "90 km", ["60 km", "75 km", "110 km"]],
      ["Vilket år sjönk regalskeppet Vasa?", "1628", ["1528", "1668", "1728"]],
      ["Vilket datum är Lucia?", "Den 13 december", ["Den 10 december", "Den 15 december", "Den 6 december"]],
      ["I vilket landskap ligger Ludvika?", "Dalarna", ["Västmanland", "Värmland", "Gästrikland"]],
      ["Vad heter Sveriges sydligaste udde?", "Smygehuk", ["Falsterbo", "Sandhammaren", "Kullaberg"]],
      ["Vilken är Sveriges största ö?", "Gotland", ["Öland", "Orust", "Hisingen"]],
      ["Hur många sekunder är en timme?", "3600", ["2400", "3000", "6000"]],
      ["Vad är klaustrofobi?", "Rädsla för trånga utrymmen", ["Rädsla för höjder", "Rädsla för spindlar", "Rädsla för mörker"]],
      ["Vilket land har en röd cirkel på vit flagga?", "Japan", ["Sydkorea", "Turkiet", "Polen"]],
      ["Hur många ringar finns i OS-symbolen?", "5", ["4", "6", "7"]],
      ["Vilket år spelades herrarnas fotbolls-VM i Sverige?", "1958", ["1950", "1962", "1966"]],
      ["Vilket är det hårdaste naturliga mineralet?", "Diamant", ["Granit", "Kvarts", "Rubin"]],
      ["Hur många prickar har en vanlig tärning totalt?", "21", ["18", "20", "24"]],
      ["Hur många kort finns i en kortlek utan jokrar?", "52", ["48", "50", "54"]],
      ["Hur många rutor har ett schackbräde?", "64", ["49", "72", "81"]],
      ["Vilken schackpjäs får bara gå snett?", "Löparen", ["Tornet", "Springaren", "Kungen"]],
      ["Vilket är världens minsta land?", "Vatikanstaten", ["Monaco", "San Marino", "Liechtenstein"]],
      ["Vilken flod rinner genom Paris?", "Seine", ["Rhen", "Themsen", "Donau"]],
      ["I vilket land ligger Machu Picchu?", "Peru", ["Mexiko", "Bolivia", "Chile"]],
      ["Vad händer med vatten när det fryser?", "Det tar större plats", ["Det tar mindre plats", "Det väger mer", "Det väger mindre"]],
      ["Ungefär hur många ben har en vuxen människas skelett?", "206", ["106", "306", "406"]],
      ["Hur långt är ett maratonlopp?", "Drygt 42 km", ["Drygt 38 km", "Precis 40 km", "Drygt 45 km"]],
      ["Hur lång är simbassängen på OS?", "50 meter", ["25 meter", "75 meter", "100 meter"]],
      ["Vilken månad har minst antal dagar?", "Februari", ["April", "Juni", "November"]],
      ["Hur många grader är en rät vinkel?", "90", ["45", "60", "180"]],
      ["Hur många sidor har en hexagon?", "6", ["5", "7", "8"]],
      ["Vilken färg blir det av blått och gult?", "Grönt", ["Lila", "Orange", "Brunt"]],
      ["Vilken är Dalarnas landskapsblomma?", "Ängsklocka", ["Blåklint", "Smörboll", "Prästkrage"]],
      ["Vilket är Dalarnas landskapsdjur?", "Berguv", ["Älg", "Lodjur", "Bäver"]],
      ["Hur många bokstäver har det svenska alfabetet?", "29", ["26", "28", "30"]],
      ["Vilken av de här städerna ligger längst norrut?", "Kiruna", ["Luleå", "Haparanda", "Umeå"]]
    ],
    en: [
      ["What is the capital of Iceland?", "Reykjavik", ["Akureyri", "Tórshavn", "Nuuk"]],
      ["What is the capital of Australia?", "Canberra", ["Sydney", "Melbourne", "Perth"]],
      ["What is the capital of Canada?", "Ottawa", ["Toronto", "Montréal", "Vancouver"]],
      ["What is the capital of Turkey?", "Ankara", ["Istanbul", "Izmir", "Antalya"]],
      ["Which planet is the largest in our solar system?", "Jupiter", ["Saturn", "Neptune", "Earth"]],
      ["Which planet is closest to the sun?", "Mercury", ["Venus", "Mars", "Earth"]],
      ["Which element has the symbol Fe?", "Iron", ["Fluorine", "Phosphorus", "Silver"]],
      ["Which element has the symbol Au?", "Gold", ["Silver", "Aluminium", "Argon"]],
      ["How many strings does a normal guitar have?", "6", ["4", "5", "8"]],
      ["How many keys does a normal piano have?", "88", ["76", "92", "100"]],
      ["How many ice hockey players does a team have on the ice, with the goalkeeper?", "6", ["5", "7", "8"]],
      ["In which year did the Titanic sink?", "1912", ["1905", "1918", "1923"]],
      ["In which year did the first people walk on the moon?", "1969", ["1959", "1965", "1972"]],
      ["In which year did the Berlin Wall fall?", "1989", ["1979", "1985", "1991"]],
      ["What is the largest ocean in the world?", "The Pacific", ["The Atlantic", "The Indian Ocean", "The Arctic Ocean"]],
      ["Which animal is the largest in the world?", "The blue whale", ["The elephant", "The whale shark", "The giraffe"]],
      ["How many hearts does an octopus have?", "3", ["1", "2", "8"]],
      ["How many legs does a spider have?", "8", ["6", "10", "12"]],
      ["What is the third largest city in Sweden?", "Malmö", ["Uppsala", "Västerås", "Örebro"]],
      ["Which lake is Mora on?", "Siljan", ["Vättern", "Hjälmaren", "Runn"]],
      ["Where does the Vasaloppet ski race finish?", "Mora", ["Sälen", "Falun", "Rättvik"]],
      ["How long is the Vasaloppet ski race?", "90 km", ["60 km", "75 km", "110 km"]],
      ["In which year did the warship Vasa sink?", "1628", ["1528", "1668", "1728"]],
      ["Which date is Lucia in Sweden?", "13 December", ["10 December", "15 December", "6 December"]],
      ["In which province is Ludvika?", "Dalarna", ["Västmanland", "Värmland", "Gästrikland"]],
      ["What is the southernmost point of Sweden called?", "Smygehuk", ["Falsterbo", "Sandhammaren", "Kullaberg"]],
      ["What is the largest island in Sweden?", "Gotland", ["Öland", "Orust", "Hisingen"]],
      ["How many seconds are there in an hour?", "3600", ["2400", "3000", "6000"]],
      ["What is claustrophobia?", "Fear of small spaces", ["Fear of heights", "Fear of spiders", "Fear of the dark"]],
      ["Which country has a red circle on a white flag?", "Japan", ["South Korea", "Turkey", "Poland"]],
      ["How many rings are in the Olympic symbol?", "5", ["4", "6", "7"]],
      ["In which year was the men's football World Cup played in Sweden?", "1958", ["1950", "1962", "1966"]],
      ["What is the hardest natural mineral?", "Diamond", ["Granite", "Quartz", "Ruby"]],
      ["How many dots does a normal die have in total?", "21", ["18", "20", "24"]],
      ["How many cards are in a deck without jokers?", "52", ["48", "50", "54"]],
      ["How many squares does a chessboard have?", "64", ["49", "72", "81"]],
      ["Which chess piece moves only diagonally?", "The bishop", ["The rook", "The knight", "The king"]],
      ["What is the smallest country in the world?", "Vatican City", ["Monaco", "San Marino", "Liechtenstein"]],
      ["Which river runs through Paris?", "The Seine", ["The Rhine", "The Thames", "The Danube"]],
      ["In which country is Machu Picchu?", "Peru", ["Mexico", "Bolivia", "Chile"]],
      ["What happens to water when it freezes?", "It takes up more space", ["It takes up less space", "It gets heavier", "It gets lighter"]],
      ["About how many bones does an adult human have?", "206", ["106", "306", "406"]],
      ["How long is a marathon?", "Just over 42 km", ["Just over 38 km", "Exactly 40 km", "Just over 45 km"]],
      ["How long is an Olympic swimming pool?", "50 metres", ["25 metres", "75 metres", "100 metres"]],
      ["Which month has the fewest days?", "February", ["April", "June", "November"]],
      ["How many degrees is a right angle?", "90", ["45", "60", "180"]],
      ["How many sides does a hexagon have?", "6", ["5", "7", "8"]],
      ["Which colour do you get from blue and yellow?", "Green", ["Purple", "Orange", "Brown"]],
      ["Which is the flower of the province of Dalarna?", "Spreading bellflower", ["Cornflower", "Globeflower", "Oxeye daisy"]],
      ["Which is the animal of the province of Dalarna?", "The eagle-owl", ["The moose", "The lynx", "The beaver"]],
      ["How many letters does the Swedish alphabet have?", "29", ["26", "28", "30"]],
      ["Which of these towns is furthest north?", "Kiruna", ["Luleå", "Haparanda", "Umeå"]]
    ]
  };
  var WD = ["måndag", "tisdag", "onsdag", "torsdag", "fredag", "lördag", "söndag"];
  var WD_EN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  function wd(i) { return (en() ? WD_EN : WD)[i]; }
  // [question, right, wrongs, drinks?, key]; the key comes from the Swedish text (the same question in both languages)
  function fixed() {
    var tr = function (x, e, drink) { return en() && e && e[0] ? [e[0], e[1] || x[1], e[2] || x[2], drink, "f:" + hash(x[0])] : [x[0], x[1], x[2], drink, "f:" + hash(x[0])]; };
    return QFIX.map(function (x, i) { return tr(x, QFIX_EN[i], x[3]); }).concat(QNEW.map(function (x, i) { return tr(x, QNEW_EN[i]); }), QMORE.sv.map(function (x, i) { return tr(x, QMORE.en[i]); }));
  }
  function hash(s) { var h = 5381; s = String(s == null ? "" : s).toLowerCase(); for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }
  function pairKey(a, b) { return hash([a, b].map(function (x) { return String(x).toLowerCase(); }).sort().join("|")); }

  // facts = quiz_facts answer: {n, members: [{k, name, meriter, rank, is_chief, is_owner, joined_at, home_town}], live_n,
  // out: [{k, name, place}], first: [{k, name, at}] (oldest first), first_ok}. more = quiz_more answer (0559): {bars: [{name, n}],
  // spread: [{k, name, n}], medals: [{k, name, n}], days: [{d (ISO weekday), n}]}, most first. No drink counts (T05-05).
  // opts = {store (a store build gets no fact about drinks), n (questions wanted), pool (quiz_pool answer 0600: {asked, quotes, own})}.
  // Without opts.n: the whole shuffled list, max 30 (as before).
  function make(f, more, opts) {
    f = f || {}; more = more || {}; opts = opts || {};
    var pool = opts.pool || {}, all = (f.members || []).concat(f.out || [], f.first || [], more.spread || [], more.medals || []);
    var nm = uniq(all.filter(function (x, i, a) { return x && a.findIndex(function (y) { return y && y.k === x.k; }) === i; }));
    var named = function (l) { return (l || []).filter(function (x) { return x && x.k && nm[x.k]; }).map(function (x) { var y = Object.assign({}, x); y.name = nm[x.k]; return y; }); };
    // add(q, key, kind): kind = "gang" (one of a sort), "pair" (A or B?), "quote", "own"
    var m = named(f.members), gang = [], add = function (q, key, kind) { if (q) { q.key = key || "g:" + hash(q.q); q.kind = kind || "gang"; gang.push(q); } };
    if (m.length >= 2) gangQs(f, more, m, named, add, !!opts.n);
    if (opts.n) {
      if (m.length >= 2) pairQs(more, m, add);
      quoteQs(pool.quotes, m, nm, add);
      (pool.own || []).forEach(function (x) { if (x && Array.isArray(x.o) && x.o.length > 1) add(qOf(x.q, x.o[0], x.o.slice(1)), "o:" + x.id, "own"); });
    }
    var st = opts.store == null ? store() : !!opts.store;
    var fx = fixed().filter(function (x) { return !(st && x[3]); }).map(function (x) { var y = qOf(x[0], x[1], x[2]); if (y) { y.key = x[4]; y.kind = "fact"; } return y; }).filter(Boolean);
    if (opts.n) return pickN(gang, fx, pool.asked || [], opts.n);
    var qs = shuffle(gang.slice()); shuffle(fx);
    // a few fixed facts so a small gang still gets a full game (max 1 fact per 3 gang questions, at least 3 questions)
    var want = Math.max(3 - qs.length, Math.min(fx.length, Math.ceil(qs.length / 3)));
    for (var i = 0; i < want && i < fx.length; i++) qs.splice(Math.floor(Math.random() * (qs.length + 1)), 0, fx[i]);
    return qs.slice(0, 30);
  }
  // R-44: n questions, none that the group has had (asked = keys, newest first). Own questions first (max 3), quotes (max 3), then
  // the gang, a few pairs, and facts for about a quarter. Too few new ones: the ones asked longest ago.
  function pickN(gang, facts, asked, n) {
    var at = {}, out = [], used = {}; asked.forEach(function (k, i) { if (at[k] == null) at[k] = i; });
    var fresh = function (l) { return shuffle(l.filter(function (q) { return at[q.key] == null; })); };
    var kind = function (k) { return fresh(gang.filter(function (q) { return q.kind === k; })); };
    function take(l, max) {
      var c = 0;
      l.forEach(function (q) { if (c >= max || out.length >= n || used[q.key]) return; used[q.key] = 1; out.push(q); c++; });
    }
    take(kind("own"), Math.min(3, Math.ceil(n / 3)));
    take(kind("quote"), Math.min(3, Math.ceil(n / 4)));
    take(kind("gang"), Math.max(1, Math.ceil(n * 0.5)));
    take(kind("pair"), Math.max(1, Math.round(n / 6)));
    take(fresh(facts), n - out.length);
    take(kind("gang"), n); take(kind("own"), n); take(kind("quote"), n); take(kind("pair"), n);
    if (out.length < n) take(gang.concat(facts).filter(function (q) { return at[q.key] != null; }).sort(function (x, y) { return at[y.key] - at[x.key]; }), n);
    return shuffle(out);
  }
  // "Vem sa det?" from Citatboken: only when the quote does not give the name away
  function quoteQs(l, m, nm, add) {
    var low = m.map(function (x) { return String(x.name).toLowerCase().split(" ")[0]; });
    (l || []).forEach(function (x) {
      var who = m.filter(function (y) { return y.k === x.k; })[0], b = String(x.body || "").trim(), t = b.toLowerCase();
      if (!who || m.length < 2 || b.length < 3 || low.some(function (n) { return n.length > 1 && t.indexOf(n) >= 0; })) return;
      add(qOf(L("Vem sa det? ”", "Who said it? “") + cut(b, 136) + L("”", "”"), who.name, others(m, who)), "q:" + x.id, "quote");
    });
  }
  // two people or two places: a question that is new for every pair (max 12 pairs of a sort)
  function pairQs(more, m, add) {
    var ps = []; m.forEach(function (a, i) { m.slice(i + 1).forEach(function (b) { ps.push(Math.random() < 0.5 ? [a, b] : [b, a]); }); });
    shuffle(ps);
    function sort(id, val, text) {
      var n = 0;
      ps.forEach(function (p) { var x = val(p[0]), y = val(p[1]); if (n >= 12 || x == null || y == null || x === y) return; n++;
        var w = x > y ? p[0] : p[1], l = x > y ? p[1] : p[0]; add(qOf(F(text, p[0].name, p[1].name), w.name, [l.name]), id + ":" + pairKey(p[0].name, p[1].name), "pair"); });
    }
    sort("pm", function (x) { return x.meriter | 0; }, L("Vem har flest poäng i appen: {0} eller {1}?", "Who has more points in the app: {0} or {1}?"));
    sort("pr", function (x) { return x.rank == null ? null : x.rank | 0; }, L("Vem har högst grad: {0} eller {1}?", "Who has the higher rank: {0} or {1}?"));
    sort("pj", function (x) { var t = Date.parse(x.joined_at || ""); return isFinite(t) ? -t : null; }, L("Vem gick med i gänget först: {0} eller {1}?", "Who joined the gang first: {0} or {1}?"));
    var n = 0, bars = (more.bars || []).filter(function (b) { return b && b.name; });
    bars.forEach(function (a, i) { bars.slice(i + 1).forEach(function (b) { if (n >= 8 || (a.n | 0) === (b.n | 0)) return; n++; var w = (a.n | 0) > (b.n | 0) ? a : b, l = w === a ? b : a;
      add(qOf(L("Var har gänget checkat in på flest kvällar den senaste månaden?", "Where did the gang check in on more nights this past month?"), w.name, [l.name]), "pb:" + pairKey(a.name, b.name), "pair"); }); });
  }
  // the questions about the gang (m = members with unique names, at least 2)
  function gangQs(f, more, m, named, add, many) {
    var byK = {}; m.forEach(function (x) { byK[x.k] = x; });
    var asked = {};   // T05-12: one "who has the most …" answer per person, so two questions never have the same answer
    function topQ(q, t, key) { if (!t || !byK[t.k] || asked[t.k]) return; asked[t.k] = 1; add(qOf(q, byK[t.k].name, others(m, byK[t.k])), key); }
    topQ(L("Vem i gänget har flest poäng i appen?", "Who in the gang has the most points in the app?"), topBy(m, "meriter"), "top:meriter");
    topQ(L("Vem har högst grad i gänget?", "Who has the highest rank in the gang?"), topBy(m, "rank"), "top:rank");
    var t = topBy(m, "rank", true);
    if (t) add(qOf(L("Vem är gängets menigaste menig (lägst grad)?", "Who has the lowest rank in the gang?"), t.name, others(m, t)), "low:rank");
    if (f.live_n != null) add(qOf(L("Hur många i gänget är ute just nu?", "How many of the gang are out right now?"), String(f.live_n | 0),
      nums(f.live_n | 0).concat([String(m.length)])), "live");
    var ch = m.filter(function (x) { return x.is_chief; })[0];
    if (ch) add(qOf(L("Vem är gängets gruppchef?", "Who is the gang's chief?"), ch.name, others(m, ch)), "chief");
    var ow = m.filter(function (x) { return x.is_owner; })[0];
    if (ow && ow !== ch && m.length > 3) add(qOf(L("Vem startade gänget?", "Who started the gang?"), ow.name, others(m, ow)), "owner");   // T05-12
    var j = m.filter(function (x) { return x.joined_at; }).slice().sort(function (a, b) { return Date.parse(b.joined_at) - Date.parse(a.joined_at); });
    if (j.length >= 3 && Date.parse(j[0].joined_at) !== Date.parse(j[1].joined_at)) add(qOf(L("Vem är gängets nyaste rekryt?", "Who is the gang's newest recruit?"), j[0].name, others(m, j[0])), "newest");
    townQs(m, add, many);
    // T05-07: "Högre eller lägre?" instead of a number nobody can know
    var hm = shuffle(m.filter(function (x) { return (x.meriter | 0) > 0; }));
    var ha = hm[0], hb = hm.filter(function (x) { return (x.meriter | 0) !== (ha && ha.meriter | 0); })[0];
    if (ha && hb) add(qOf(F(L("{0} har {1} poäng i appen. Har {2} fler eller färre?", "{0} has {1} points in the app. Does {2} have more or fewer?"), ha.name, ha.meriter | 0, hb.name),
      (hb.meriter | 0) > (ha.meriter | 0) ? L("Fler", "More") : L("Färre", "Fewer"), [(hb.meriter | 0) > (ha.meriter | 0) ? L("Färre", "Fewer") : L("Fler", "More")]), "hl:" + pairKey(ha.name, hb.name));
    var out = named(f.out).filter(function (x) { return x.place; });
    if (out.length) {
      var w = shuffle(out.slice())[0], pl = out.map(function (x) { return x.place; }).filter(function (x) { return x !== w.place; });
      add(qOf(F(L("Var är {0} just nu?", "Where is {0} right now?"), w.name), w.place, shuffle(pl.concat(en() ? ["Home on the sofa", "In the kebab queue", "Lost in the woods", "On the bus"]
        : ["Hemma i soffan", "I kön till kebaben", "Vilse i skogen", "På bussen"]))), "where:" + hash(w.name));
    }
    // T05-03: the server orders by the first drink_log row of tonight (check-ins count, people who went home stay in);
    // first_ok = the first two are 10 min or more apart. Wrong options = only people who were out tonight.
    var first = named(f.first);
    if (f.first_ok && first.length >= 2) add(qOf(L("Vem kom ut först ikväll?", "Who came out first tonight?"), first[0].name, shuffle(first.slice(1).map(function (x) { return x.name; }))), "first");
    moreQs(more, m, topQ, add);
  }
  function nums(n) {   // three believable wrong numbers around n
    n = Math.max(0, n | 0); var out = [], f = [0.5, 0.7, 1.4, 1.8, 2.5];
    shuffle(f).forEach(function (x) { var v = Math.round(n * x + (x < 1 ? -1 : 1) * (1 + Math.random() * 2)); if (v >= 0 && v !== n && out.indexOf(String(v)) < 0 && out.length < 3) out.push(String(v)); });
    for (var k = 1; out.length < 3; k++) if (out.indexOf(String(n + k * 3)) < 0) out.push(String(n + k * 3));
    return out;
  }
  var TOWNS = ["Borlänge", "Mora", "Göteborg", "Kiruna", "Ystad", "Falun"];
  function townQs(m, add, many) {
    var towns = m.filter(function (x) { return x.home_town; }), pick = shuffle(towns.slice()), ht = pick[0];
    // the town of ONE member; when a game is picked (many, R-44) every member's town is a question of its own and pickN takes one new
    var ask = function (x, kind) { var tw = towns.map(function (y) { return y.home_town; }).filter(function (y) { return y !== x.home_town; });
      add(qOf(F(L("Vilken hemstad har {0}?", "What is {0}'s home town?"), x.name), x.home_town, shuffle(tw.concat(TOWNS))), "town:" + hash(x.name), kind); };
    if (ht) ask(ht);
    // the other way round: a town that only one member has (3+ members, so it is not a coin flip)
    var cnt = {}; towns.forEach(function (x) { cnt[x.home_town] = (cnt[x.home_town] | 0) + 1; });
    var solos = shuffle(towns.filter(function (x) { return cnt[x.home_town] === 1 && (!ht || x !== ht); }));
    var from = function (x, kind) { add(qOf(F(L("Vem i gänget kommer från {0}?", "Who in the gang is from {0}?"), x.home_town), x.name, others(m, x)), "from:" + hash(x.home_town), kind); };
    if (m.length >= 3 && solos[0]) from(solos[0]);
    if (many) { pick.slice(1, 8).forEach(function (x) { if (x !== solos[0]) ask(x, "pair"); }); if (m.length >= 3) solos.slice(1, 6).forEach(function (x) { from(x, "pair"); }); }
  }
  // bquiz (T05-07): quiz_more facts, completed nights of the last 30 days only
  function moreQs(more, m, topQ, add) {
    var bars = (more.bars || []).filter(function (b) { return b && b.name; });
    if (bars.length >= 2 && (bars[0].n | 0) > (bars[1].n | 0)) add(qOf(L("Vilket ställe har gänget checkat in på flest kvällar den senaste månaden?",
      "Which place did the gang check in at on the most nights this past month?"), bars[0].name, shuffle(bars.slice(1).map(function (b) { return b.name; }))), "bar");
    var sp = (more.spread || []).filter(function (x) { return x && x.k; });
    if (sp.length >= 2 && m.length >= 3) topQ(L("Vem har checkat in på flest olika ställen den senaste månaden?", "Who checked in at the most different places this past month?"), topBy(sp, "n"), "top:spread");
    var md = (more.medals || []).filter(function (x) { return x && x.k; });
    if (md.length >= 2) topQ(L("Vem har flest medaljer i gänget?", "Who has the most medals in the gang?"), topBy(md, "n"), "top:medals");
    var days = (more.days || []).filter(function (x) { return x && x.d >= 1 && x.d <= 7; }), tot = days.reduce(function (s, x) { return s + (x.n | 0); }, 0);
    if (days.length && tot >= 3 && (!days[1] || (days[0].n | 0) > (days[1].n | 0))) {
      var right = days[0].d - 1, wrong = [4, 5, 3, 6, 2, 1, 0].filter(function (i) { return i !== right; }).slice(0, 3);
      add(qOf(L("Vilken kväll går gänget oftast ut?", "Which evening does the gang go out most often?"), wd(right), shuffle(wrong.map(wd))), "day");
    }
  }
  var LS_ASKED = "olnu.quizAsked";
  function lsAsked(g) { try { var o = JSON.parse(localStorage.getItem(LS_ASKED) || "{}"); return (o && o[g]) || []; } catch (e) { return []; } }
  // opts = {n (questions in the game), group (id)}; asked = the server's list, then what this phone remembers
  function build(api, room, opts) {
    if (!api || !api.rpc || !room) return Promise.resolve([]);
    opts = opts || {};
    var parse = function (r) { if (!r || r.error) return null; return api.parseData ? api.parseData(r.data) : r.data; };
    var more = Promise.resolve(api.rpc("quiz_more", { p_room: room })).then(parse, function () { return null; });   // old server: none
    var opt = function (fn) { return Promise.resolve(api.rpc(fn, { p_room: room })).then(parse, function () { return null; }); };   // old server: none
    return Promise.all([api.rpc("quiz_facts", { p_room: room }), more, opts.n ? opt("quiz_pool") : null]).then(function (x) {
      var d = parse(x[0]), p = x[2] && x[2].v ? x[2] : { asked: [], quotes: [], own: [] };
      var pool = { quotes: p.quotes || [], own: p.own || [], asked: (p.asked || []).concat(lsAsked(opts.group || "-")) };
      return d && d.v ? make(d, x[1] && x[1].v ? x[1] : null, Object.assign({}, opts, { pool: pool })) : [];
    }, function () { return []; });
  }
  // the game started with these questions: remember them (this phone + the group, 0600)
  function remember(api, room, group, qs) {
    var ks = (qs || []).map(function (q) { return q.key; }).filter(Boolean); if (!ks.length) return;
    try {
      var o = JSON.parse(localStorage.getItem(LS_ASKED) || "{}") || {}, g = group || "-";
      o[g] = ks.concat((o[g] || []).filter(function (k) { return ks.indexOf(k) < 0; })).slice(0, 300);
      var all = Object.keys(o); if (all.length > 12) delete o[all[0] === g ? all[1] : all[0]];
      localStorage.setItem(LS_ASKED, JSON.stringify(o));
    } catch (e) {}
    try { Promise.resolve(api.rpc("quiz_asked_add", { p_room: room, p_keys: ks.slice(0, 30) })).then(function () {}, function () {}); } catch (e) {}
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

  PN.spelQuiz = { build: build, make: make, remember: remember, pickN: pickN, beats: beats, rows: rows, awardList: awardList, leftMs: leftMs, endCard: endCard,
    texts: function () { return QFIX.concat(QFIX_EN, QNEW, QNEW_EN, QMORE.sv, QMORE.en); } };

  /* ---------- r-games R-44: questions the group writes (0600 quiz_pool / quiz_own_add / quiz_own_gone) ---------- */
  // The lobby shows the button and my own questions; another member's question is only counted (no spoiler). In the result of a
  // round with a question of the group: "Anmäl frågan" (gone at once). An old server = no button.
  var P = { room: null, own: [], mine: 0, max: 20, got: false, busy: false, old: false };
  function ownQs(K, feel) {
    var el = K.el;
    function own(d, force) {
      if (P.room !== d.id) P = { room: d.id, own: [], mine: 0, max: 20, got: false, busy: false, old: false };
      if (P.busy || P.old || (P.got && !force) || !K.A || !K.A.rpc) return;
      P.busy = true; var p = P;
      Promise.resolve(K.A.rpc("quiz_pool", { p_room: d.id })).then(function (r) {
        p.busy = false; p.got = true;
        var x = r && !r.error ? (K.A.parseData ? K.A.parseData(r.data) : r.data) : null;
        if (!x || !x.v) { p.old = /PGRST202|does not exist|Could not find/i.test(String((r && r.error && (r.error.code || "") + " " + (r.error.message || "")) || "")); return; }
        p.own = x.own || []; p.mine = x.mine_n | 0; p.max = x.max | 0 || 20;
        var c = K.st && K.st.d; if (c && c.id === p.room && c.phase === "lobby") K.render();
        var s = document.querySelector(".gk-sheet"); if (s && s.gkPaint) s.gkPaint();
      }, function () { p.busy = false; });
    }
    var WHY = { length: [L("Frågan ska ha 8–120 tecken.", "The question must have 8–120 characters.")], answers: [L("Skriv rätt svar och minst ett fel svar (högst 48 tecken).", "Write the right answer and at least one wrong one (max 48 characters).")],
      same: [L("Två svar är likadana.", "Two answers are the same.")], blanks: [L("Skriv en hel fråga, ingen lucka.", "Write a whole question, no blank.")], link: [L("Inga länkar eller mejl.", "No links or e-mail.")], number: [L("Inga telefonnummer.", "No phone numbers.")],
      minor: [L("Inget om barn.", "Nothing about children.")], drink: [L("Inget som säger åt någon att dricka.", "Nothing that tells anyone to drink.")], slur: [L("Det ordet går inte här.", "That word is not OK here.")],
      too_many: [L("Du har redan många frågor. Ta tillbaka en först.", "You already have many questions. Take one back first.")], same_card: [L("Den frågan finns redan.", "That question exists already.")] };
    function why(c) { return WHY[c] ? WHY[c][0] : L("Det gick inte. Försök igen.", "That did not work. Try again."); }
    function clean(t) { return String(t == null ? "" : t).replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim(); }
    // the same rules as 0600 olnu_quiz_own_bad (the server decides): null = OK
    function badOwn(t, o) {
      var B = W.PN && W.PN.spelKort && W.PN.spelKort.bad, n = Array.from(t).length, seen = {}, i, b;
      if (n < 8 || n > 120) return "length";
      if (/___/.test(t)) return "blanks";
      if (B && (b = B(t, "b"))) return b;
      if (o.length < 2) return "answers";
      for (i = 0; i < o.length; i++) {
        if (!o[i] || Array.from(o[i]).length > 48) return "answers";
        if (seen[o[i].toLowerCase()]) return "same"; seen[o[i].toLowerCase()] = 1;
        if (B && (b = B("- " + o[i], "w"))) return b;
      }
      return null;
    }
    function gone(id, mine) {
      var d = K.st && K.st.d; if (!d) return Promise.resolve();
      return Promise.resolve(K.A.rpc("quiz_own_gone", { p_room: d.id, p_id: id })).then(function (r) {
        if (K.A.toast) K.A.toast(r && r.error ? why("x") : mine ? L("Frågan är borta.", "The question is gone.") : L("Tack. Frågan är borta och anmäld.", "Thanks. The question is gone and reported."), { id: "spel" });
        own(d, true);
      }, function () {});
    }
    function writer() {
      var d = K.st && K.st.d; if (!d) return;
      var old = document.querySelector(".gk-sheet"); if (old) old.remove();
      var box = el("div", { class: "sp-ask gk-sheet", role: "dialog", "aria-modal": "true", "aria-label": L("Skriv en egen fråga", "Write your own question") });
      var inp = function (cls, ph, max) { return el("input", { type: "text", class: "gk-in " + cls, maxlength: String(max), placeholder: ph, "aria-label": ph, autocomplete: "off", enterkeyhint: "next" }); };
      var qi = el("textarea", { class: "gk-in gk-q", rows: "2", maxlength: "120", placeholder: L("T.ex. Vad heter Oskars katt?", "E.g. What is Oskar's cat called?"), "aria-label": L("Frågan", "The question") });
      var ri = inp("gk-r", L("Rätt svar", "Right answer"), 48), ws = [1, 2, 3].map(function (i) { return inp("gk-w", L("Fel svar", "Wrong answer") + (i > 1 ? L(" (valfritt)", " (optional)") : ""), 48); });
      var msg = el("p", { class: "sp-muted gk-msg", role: "status" }), go = el("button", { type: "button", class: "sp-main gs-main gk-go", text: L("Spara frågan", "Save the question") }), list = el("div", { class: "gk-mine" });
      function vals() { return [clean(ri.value)].concat(ws.map(function (x) { return clean(x.value); }).filter(Boolean)); }
      function paint() {
        var t = clean(qi.value), o = vals(), b = badOwn(t, o), begun = t.length > 7 && o[0] && o.length > 1;
        msg.textContent = P.mine >= P.max ? why("too_many") : b && begun ? why(b) : ""; msg.className = "sp-muted gk-msg" + (msg.textContent ? " sp-warn" : "");
        go.disabled = !!b || P.mine >= P.max;
        list.innerHTML = "";
        var my = P.own.filter(function (x) { return x.mine; });
        if (my.length) list.appendChild(el("h3", { class: "sp-h", text: F(L("Dina frågor ({0})", "Your questions ({0})"), my.length) }));
        my.forEach(function (x) { list.appendChild(el("div", { class: "gs-li" }, [el("span", { text: x.q }), el("button", { type: "button", class: "sp-sec gk-back", text: L("Ta tillbaka", "Take back"), onclick: function (e) { e.currentTarget.disabled = true; gone(x.id, true); } })])); });
      }
      [qi, ri].concat(ws).forEach(function (x) { x.addEventListener("input", paint); });
      go.addEventListener("click", function () {
        var t = clean(qi.value), o = vals(); if (badOwn(t, o)) { paint(); return; }
        go.disabled = true;
        Promise.resolve(K.A.rpc("quiz_own_add", { p_room: d.id, p_q: t, p_o: o })).then(function (r) {
          if (r && r.error) { var m = String(r.error.message || ""), c = (m.match(/bad_text:(\w+)/) || [])[1] || (m.match(/too_many|same_card/) || [])[0]; msg.textContent = why(c); msg.className = "sp-muted gk-msg sp-warn"; go.disabled = false; return; }
          [qi, ri].concat(ws).forEach(function (x) { x.value = ""; }); feel("tap", go);
          if (K.A.toast) K.A.toast(L("Sparad. Frågan dyker upp i ett spel.", "Saved. The question will come up in a game."), { id: "spel" });
          own(d, true); paint(); try { qi.focus(); } catch (e) {}
        }, function () { msg.textContent = why("x"); go.disabled = false; });
      });
      box.appendChild(el("div", { class: "sp-ask-c gk-wc" }, [el("h3", { text: L("Skriv en egen fråga", "Write your own question") }), el("p", { class: "sp-muted", text: L("Om gänget, för gänget. Den kommer med i något av era spel, en gång.", "About the gang, for the gang. It comes up once in one of your games.") }),
        qi, ri].concat(ws, [msg, go, el("p", { class: "sp-muted", text: L("Inga barn, inga nummer eller länkar, inget som säger åt någon att dricka. Alla kan anmäla en fråga: då försvinner den.", "No children, no numbers or links, nothing that tells anyone to drink. Anyone can report a question: then it is gone.") }), list,
        el("button", { type: "button", class: "sp-sec gk-close", text: L("Stäng", "Close"), onclick: function () { box.remove(); } })])));
      box.addEventListener("click", function (e) { if (e.target === box) box.remove(); });
      document.body.appendChild(box); box.gkPaint = paint; paint(); own(d, true);
      try { qi.focus(); } catch (e) {}
    }
    function lobby(body, d) {
      own(d); if (P.old || !P.got) return;
      body.appendChild(el("div", { class: "gk-lobby" }, [el("button", { type: "button", class: "sp-sec gk-write", text: L("Skriv egna frågor om gänget", "Write your own questions about the gang"), onclick: writer }),
        el("p", { class: "sp-muted", text: P.own.length ? F(P.own.length === 1 ? L("1 egen fråga är sparad.", "1 own question is saved.") : L("{0} egna frågor är sparade.", "{0} own questions are saved."), P.own.length) : L("De blandas in i quizet.", "They are mixed into the quiz.") })]));
    }
    function reportRow(body, d) {
      var t = d.pub && d.pub.q && d.pub.q.q; own(d);
      var x = P.own.filter(function (y) { return y.q === t; })[0]; if (!x) return;
      body.appendChild(el("p", { class: "sp-muted gk-own" }, [L("Gängets egen fråga.", "The gang's own question."), x.mine ? null : el("button", { type: "button", class: "gk-rep", text: L("Anmäl", "Report"), onclick: function (e) { e.currentTarget.disabled = true; gone(x.id, false); } })]));
    }
    return { lobby: lobby, row: reportRow };
  }

  /* ---------- the Gängkollen round screens (PN.spelGames.quiz). Lane b0shell moved them here; lane bquiz rebuilt them.
     K = the room kit of js/spel-ui.js (helpers + live getters K.st / K.A / K.root). ---------- */
  var roundInst = null;
  function rounds(K) {
    if (roundInst) return roundInst;
    var TX = K.TX, act = K.act, el = K.el, people = K.people, scoreboard = K.scoreboard;
    function S() { return W.PN && W.PN.gameshell; }
    function feel(k, n) { var s = S(); if (s) s.feel(k, n); else K.buzz(10); }
    var OWN = ownQs(K, feel);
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
      OWN.row(after, d);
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
    return (roundInst = { round: quiz, watch: watch, endCard: endCard, lobby: OWN.lobby });
  }
  (PN.spelGames = PN.spelGames || {}).quiz = rounds;
})();
