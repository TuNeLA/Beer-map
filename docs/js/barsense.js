/* PintsNow — BARSENSE (lane bars, 1 Jan 2027; research R10 6.2 "Sök som förstår"): the search under Sök › Krogar understands a need, a town
   and a typing error. Before: "pizza" in Ludvika showed Fagersta, 37 km, and "quiz", "taxi", "smedjebacken", "picthers" gave nothing.
   js/barsearch.js owns the panel and the field; it gives this file its tools (kit) and this file draws the answers, in this order:
   F. FRIENDS (polish2, 2 Jan 2027: "lisa" gave Bar Elisabeth in Stockholm): my friends whose name starts with the typed letters, first of all: where they
             are tonight; a tap opens the friend card. Only names that are on this phone already, and such a word is never sent to the place service.
   0. Nothing typed: a few words to tap (Öppet nu, Mat, and Quiz / Match / Livemusik when there is one this week), so one sees what it can do.
   1. NEED   "Pizza nära dig · 7": open places first, then distance, 15 km. Food (also by kind), open now, quiz / karaoke / live / match (the
             events of 7 days, then the bars of that kind), uteservering, games, wine, cocktails, beer, Systembolaget, the way home.
             Nothing within 15 km = one plain sentence + the nearest one as a row. Never an empty list.
   2. TOWN   "Krogar i Falun · 6": the fullest first, then open ones, "På gång i Falun" (events and matches), then "Visa Falun på kartan".
             A town with no bar shows its food places.
   3. NAMES  by match, then distance; over 60 km under "Längre bort"; a chain shows its 3 nearest and "Visa 7 till".
   4. TYPO   only when 1-3 are empty (1 wrong letter in 4-6, 2 from 7; two swapped letters count as 1): "piza" answers as "pizza" and says
             so; "picthers" = "Menade du Pitchers?" with the bars under it.
   5. PLACES as before (streets and towns from the map service). A street with the typed name beats a guess.
   A need word counts as a whole word, or from 4 letters as the start of one. A second word can name the town ("pizza falun").
   Everything is on the phone (docs/bars.json, docs/places, docs/placeinfo, the loaded events): no new network service, no text is sent.
   Public: PN.barsense (no window global). Look: docs/barsearch.css. Tests: tests/unit/barsense.test.mjs, tests/e2e/bars-pw.js. */
(function () {
  "use strict";
  var W = window, D = document;
  var NEAR = 4000, RAD = 15000, STEPS = [1500, 5000, RAD], TOP = 8, FAR = 60000, WAIT = 2500, CHAIN = 3, INFO_N = 4000;
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function safe(f, d) { try { var v = f(); return v === undefined ? d : v; } catch (e) { return d; } }

  /* ---------- what a word asks for ---------- */
  // words without accents and capital letters (barsearch norm). One list for Swedish and English   // i18n: keys
  var WORDS = {
    open: "oppet oppna nattoppet krogar barer pubar open bars pubs", food: "mat kak food ata hungrig restaurang restauranger middag restaurant dinner", pizza: "pizza pizzan pizzor pizzeria pizzerior", kebab: "kebab",   // i18n: keys
    burger: "burgare hamburgare burger burgers hamburger", sushi: "sushi", thai: "thai thaimat", asian: "kinamat asiatiskt", indian: "indiskt", mexican: "tacos mexikanskt", fika: "fika kaffe cafe kafe coffee",   // i18n: keys
    quiz: "quiz pubquiz quizkvall fragesport", karaoke: "karaoke karaokebar", live: "live livemusik musik music trubadur konsert konserter spelning", dj: "dj nattklubb nattklubbar klubb dansa dansgolv disco disko nightclub club", standup: "standup",   // i18n: keys
    sport: "match matcher sport sportbar sportbarer hockey fotboll tv storbild football", outdoor: "uteservering uteserveringar ute sol terrass outdoor", games: "biljard dart shuffle shuffleboard bowling spel flipper games",   // i18n: keys
    wine: "vin vinbar vinbarer wine", cocktail: "cocktail cocktails cocktailbar drink drinkar drinks", beer: "ol ipa stout beer olbar olbarer bryggeri brewery", sb: "systemet systembolaget bolaget", home: "taxi hem hemfard buss nattbuss skjuts bus home uber bolt cab nattag",   // i18n: keys
    night: "nattmat nattoppen korv korvkiosk gatukok grill latenight", wc: "toalett toaletten toaletter toa wc toilet toilets restroom"   // i18n: keys
  };
  var SKIP = /^(nu|nara|mig|dig|i|har|ikvall|idag|pa|till|en|ett|bra|basta|var|finns|det|ta|ga|aka|hitta|ha|near|me|now|tonight|in|at|the|a|best|find|where|go)$/, INDEX = {};
  var PLAIN = /^(pub|pubar|bar|barer|krog|krogar|stalle|stallen|plats|med|som|har|visar|och|for|oppna|with|and|that|bars|pubs|place|places)$/;   // "pub quiz", "krog med uteservering": these words say nothing beside a need
  Object.keys(WORDS).forEach(function (k) { WORDS[k].split(" ").forEach(function (w) { INDEX[w] = k; }); });
  function needWord(t) {
    if (Object.prototype.hasOwnProperty.call(INDEX, t)) return INDEX[t];
    if (t.length < 4) return "";
    for (var w in INDEX) if (w.indexOf(t) === 0) return INDEX[w];
    return "";
  }
  function towns() { return safe(function () { return W.CITIES.list; }, []) || []; }
  function townOf(t, norm, part) {
    var l = towns(), i; for (i = 0; i < l.length; i++) if (norm(l[i].name) === t) return l[i];
    if (part && t.length >= 4) for (i = 0; i < l.length; i++) if (norm(l[i].name).indexOf(t) === 0) return l[i];
    return null;
  }
  // "pizza falun" → { need: "pizza", town: Falun } · "falun" → { town } · "pitchers" → null
  function parse(q, norm) {
    var all = norm(q).split(" ").filter(Boolean), ws = all.filter(function (w) { return !SKIP.test(w); }); if (!ws.length || ws.length > 4) return null;
    var tw = townOf(ws.join(" "), norm, ws.length === 1); if (tw) return { need: "", town: tw };
    var left = ws; if (ws.length > 1) { left = ws.filter(function (w) { var c = !tw && townOf(w, norm); if (c) tw = c; return !c; }); }
    var r = left.length > 1 ? left.filter(function (w) { return !PLAIN.test(w); }) : left; if (!r.length) r = left;
    var k = needWord(r[0]);
    return k && r.every(function (w) { return needWord(w) === k; }) ? { need: k, word: r[0], town: tw } : null;   // "match tv" = one need
  }

  /* ---------- typing errors ---------- */
  // edit distance where two swapped letters count as 1 ("prama" → "parma"); stops above max
  function edits(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var p2 = null, p = [], c, i, j; for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) {
      c = [i]; var low = i;
      for (j = 1; j <= b.length; j++) {
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (p2 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
        if (c[j] < low) low = c[j];
      }
      if (low > max) return max + 1;
      p2 = p; p = c;
    }
    return p[b.length];
  }
  function slack(n) { return n >= 7 ? 2 : n >= 4 ? 1 : 0; }
  // how far a typed word is from the nearest of these words: 0 = it starts one of them, Infinity = no
  function wordGap(t, words, more) {   // more = other typed words stand beside it ("bishop ams"): then also 3 letters may have 1 error
    var best = Infinity, m = slack(t.length) || (more && t.length === 3 ? 1 : 0), i; for (i = 0; i < words.length; i++) {
      var w = words[i]; if (w.indexOf(t) === 0) return 0;
      if (!m || w.length < 4) continue;
      var e = edits(t, w, m), s = w.length > t.length + 1 ? edits(t, w.slice(0, t.length), 1) : 2;   // "lobyb" is the start of "lobbybaren"
      best = Math.min(best, e <= m ? e : Infinity, s <= 1 ? s + 0.5 : Infinity);
    }
    return best;
  }
  // every typed word must be near a word of the name; one word may be the town. → a number, Infinity = no
  function nameGap(qt, name, townN) {
    var ws = name.split(" "), tw = townN ? townN.split(" ") : [], sum = 0, hit = 0;
    for (var i = 0; i < qt.length; i++) {
      var g = wordGap(qt[i], ws, qt.length > 1); if (g === Infinity) { if (wordGap(qt[i], tw) === Infinity) return Infinity; } else { sum += g; if (qt[i].length >= 4) hit++; }
    }
    return hit ? sum : Infinity;
  }

  // a word that is no need and no town, but near one: "piza falum" → { q: "pizza falun", g: 2 } | null
  function meant(nq, norm) {
    var sum = 0, ws = nq.split(" ").filter(Boolean), all = Object.keys(INDEX).concat(towns().map(function (c) { return norm(c.name); })); if (!ws.length || ws.length > 3) return null;
    var out = ws.map(function (t) {
      if (SKIP.test(t) || needWord(t) || townOf(t, norm)) return t;
      var m = slack(t.length), g = m + 1, w = ""; if (!m) return "";
      all.forEach(function (x) { if (x.length < 4) return; var e = edits(t, x, m); if (e < g) { g = e; w = x; } });
      sum += g; return w;
    });
    return sum && out.every(Boolean) ? { q: out.join(" "), g: sum } : null;
  }

  /* ---------- names ---------- */
  var COMMON = /^(the|pub|bar|restaurang|restaurant|cafe|kafe|pizzeria|grill|krog|krogen|hotel|hotell|old|gamla|nya|stora|lilla|la|el|le|na)$/;
  function chainKey(n) { var w = n.split(" ").filter(function (x) { return !COMMON.test(x); })[0] || ""; return w.length >= 4 ? w.replace(/s$/, "") : ""; }
  // hits sorted best first → { near: [], far: [], hidden }: a chain keeps its 3 nearest until it is opened; far away the same name in the same town is one row
  function shape(hits, openAll) {
    var n = {}, seen = {}, out = { near: [], far: [], hidden: 0 };
    hits.forEach(function (h) { var k = h.key; if (k) n[k] = (n[k] || 0) + 1; });
    hits.slice().sort(function (a, b) { return a.d - b.d; }).forEach(function (h) { var k = h.key; if (k && n[k] > CHAIN) { seen[k] = (seen[k] || 0) + 1; h.cut = seen[k] > CHAIN; } else h.cut = false; });
    hits.forEach(function (h) { if (h.cut && !openAll) { out.hidden++; return; } (h.d > FAR ? out.far : out.near).push(h); });
    if (!openAll) { var a = out.near.splice(TOP), b = out.far.splice(out.near.length ? 3 : TOP); out.hidden = Math.min(40, out.hidden + a.length + b.length); if (out.hidden && out.hidden <= 2) return shape(hits, true); } else out.far.splice(Math.max(8, 48 - out.near.splice(48).length - out.near.length));
    return out;
  }
  // the match first, but a word in the name of a bar here beats the start of a name in another town ("bar": Grekiska Grill & Bar 480 m, not Barbros 38 km)
  function weight(h) { return h.d > 5000 ? h.s : h.s > 1 ? h.s + 2 : 2.5; }
  function nameHits(K, q) {
    var qn = K.norm(q), qt = qn.split(" "), o = K.origin(), seen = {}, out = [];
    safe(function () {
      W.BARS.each(function (b) {
        if (b._bsRaw !== b.name) { b._bsRaw = b.name; b._bsN = K.norm(b.name); }
        var s = K.score(b._bsN, qn, qt, qt.length > 1 ? K.norm(K.town(b)) : ""); if (!s) return;
        var k = b._bsN + "@" + Math.round(b.lat * 1000) + "," + Math.round(b.lng * 1000); if (seen[k]) return; seen[k] = 1;   // the same name on the same spot: once
        out.push({ bar: b, s: s, d: K.dist(o, b), key: chainKey(b._bsN) });
      });
    });
    seen = {};
    return out.sort(function (a, b) { return weight(b) - weight(a) || a.d - b.d; }).filter(function (h) {
      if (h.d <= FAR) return true; var k = h.bar._bsN + "|" + K.town(h.bar); if (seen[k]) return false; seen[k] = 1; return true;
    });
  }
  // the names beside a need or a town: a name that starts with the typed letters themselves ("öl" is not "Old" and not "O'Learys"), not far away, 3 rows.
  // The very name that was typed ("shuffle bar") is always there, however far
  function beside(names, q, r) {
    var t = String(q).toLowerCase().trim();
    return names.filter(function (h) { var n = String(h.bar.name).toLowerCase(); return h.s === 3 && !r.ids[h.bar.id] && (n === t || (h.d <= (r.n >= 4 ? RAD : FAR) && n.indexOf(t) === 0)); }).slice(0, 3);
  }

  /* ---------- needs ---------- */
  // label sv, en · none sv, en · cu = kinds of food (docs/placeinfo) · rx = the word in a name · ev = kinds of events · b = head of the bars beside the events · vt = kinds of bars (js/mapart.js)
  var N = {
    open: { l: ["Öppet nu", "Open now"], no: ["Vi hittar ingen öppen krog", "We find no open bar"] },
    food: { l: ["Mat", "Food"], no: ["Inget matställe", "No place to eat"], food: 1 },
    pizza: { l: ["Pizza", "Pizza"], no: ["Ingen pizza", "No pizza"], cu: ["pizza"], rx: /pizz/ }, kebab: { l: ["Kebab", "Kebab"], no: ["Ingen kebab", "No kebab"], cu: ["kebab", "falafel"], rx: /kebab|falafel|kolgrill/, alt: "pizza", say: ["Pizzerior har ofta kebab", "Pizzerias often have kebab"] },
    night: { l: ["Mat som har öppet nu", "Food that is open now"], no: ["Vi hittar inget matställe som har öppet nu", "We find no food place that is open now"], food: 1, now: 1 },
    wc: { pre: ["Kartan visar inga toaletter. Fråga på ett ställe som har öppet.", "The map shows no toilets. Ask at a place that is open."], l: ["Öppet nu", "Open now"], no: ["Vi hittar inget ställe som har öppet nu", "We find no place that is open now"], food: 1, now: 1, bars: 1, near: 1 },
    burger: { l: ["Hamburgare", "Burgers"], no: ["Ingen hamburgare", "No burgers"], cu: ["burger"], rx: /burg|^max$|mcdonald|sibylla/ }, sushi: { l: ["Sushi", "Sushi"], no: ["Ingen sushi", "No sushi"], cu: ["sushi"], rx: /sushi/ },
    thai: { l: ["Thaimat", "Thai food"], no: ["Ingen thaimat", "No thai food"], cu: ["thai"], rx: /thai/ }, asian: { l: ["Asiatiskt", "Asian food"], no: ["Ingen asiatisk mat", "No asian food"], cu: ["asian", "chinese", "vietnamese", "japanese", "korean"], rx: /kina|china|asia|wok/ },
    indian: { l: ["Indiskt", "Indian food"], no: ["Ingen indisk mat", "No indian food"], cu: ["indian"], rx: /indi|taj|curry/ }, mexican: { l: ["Mexikanskt", "Mexican food"], no: ["Ingen mexikansk mat", "No mexican food"], cu: ["mexican", "tex-mex"], rx: /taco|mex/ },
    fika: { l: ["Fika", "Coffee"], no: ["Inget fik", "No café"], cu: ["coffee", "coffee_shop", "cake"], rx: /cafe|kafe|konditori|espresso|fik/, cafe: 1 },
    quiz: { l: ["Quiz", "Quiz"], no: ["Inget quiz de närmaste 7 dagarna", "No quiz in the next 7 days"], ev: ["quiz"] }, karaoke: { l: ["Karaoke", "Karaoke"], no: ["Ingen karaoke de närmaste 7 dagarna", "No karaoke in the next 7 days"], ev: ["karaoke"], vt: ["karaoke"], rx: /karaoke/, b: ["Ställen med karaoke", "Places with karaoke"] },
    live: { l: ["Livemusik", "Live music"], no: ["Ingen livemusik de närmaste 7 dagarna", "No live music in the next 7 days"], ev: ["live"], vt: ["livescen"], b: ["Ställen med livemusik", "Places with live music"] },
    dj: { l: ["Dans och dj", "Clubs and DJs"], no: ["Ingen dj-kväll de närmaste 7 dagarna", "No DJ night in the next 7 days"], ev: ["dj", "party"], vt: ["nattklubb"], b: ["Nattklubbar", "Clubs"] },
    standup: { l: ["Standup", "Standup"], no: ["Ingen standup de närmaste 7 dagarna", "No standup in the next 7 days"], ev: ["standup"] }, sport: { l: ["Matcher", "Matches"], no: ["Ingen match de närmaste 7 dagarna", "No match in the next 7 days"], ev: ["sport"], pubs: 1, vt: ["sportbar"], rx: /sports? ?bar|sports|learys/, b: ["Krogar som visar sport", "Bars that show sports"] },
    outdoor: { l: ["Uteserveringar", "Outdoor seating"], no: ["Ingen uteservering", "No outdoor seating"], out: 1 }, games: { l: ["Spel och dart", "Games and darts"], no: ["Ingen krog med spel", "No games bar"], vt: ["spelbar"], rx: /dart|shuffle|bowling|biljard|arcade|\bgame/ },
    wine: { l: ["Vinbarer", "Wine bars"], no: ["Ingen vinbar", "No wine bar"], vt: ["vinbar"], rx: /\bvin(bar|bruk|er|o|kiosk|folk|ark|kall|cafe|arium|s\b|e\b| och)|wine/ }, cocktail: { l: ["Cocktailbarer", "Cocktail bars"], no: ["Ingen cocktailbar", "No cocktail bar"], vt: ["cocktail"], rx: /cocktail/ },
    beer: { l: ["Ölbarer", "Beer bars"], no: ["Ingen ölbar", "No beer bar"], vt: ["olbar", "olhall"], rx: /brygg(eri|hus|mast)|brew|tap ?room|olhall|olstug|olcaf|\bbeer\b|\btaps\b/, lib: 1 }, sb: { l: ["Systembolaget", "Systembolaget"], no: ["Inget Systembolag", "No Systembolaget"] }, home: { l: ["Ta dig hem", "Get home"], no: ["", ""] }
  };
  function hoursOf(b, info) {
    var O = W.OPPET, st = safe(function () { return O.barStatus(b); }, null);
    if (!st && info && info.h) { var w = info.h.split("|"); if (w.length === 7) st = safe(function () { return O.status(w); }, null); }
    return st;
  }
  // open places first, closed ones last. An open place more than 5 km away does not go before the one around the corner whose hours we do not know
  function rank(h) { var st = h.st; return !st || !st.known ? 1 : !st.open ? 2 : h.d > 5000 ? 1 : 0; }
  function sortHits(l) { return l.sort(function (a, b) { return rank(a) - rank(b) || a.d - b.d; }); }
  function kindOf(b) { return b.vt || safe(function () { return W.PNVTYPE.of(b); }, ""); }
  // the same picture as on the map: pub, hotel bar, café, pizza place, arena ... ("s-pub" = js/mapart.js drawn by PNI). "" = the app has none
  function icon(b) { return safe(function () { var g = "s-" + W.PNPINS.cat(W.PN.barcard.kind(b)); return W.PNI.has(g) ? g : ""; }, ""); }
  function foodType(b) { return b.type === "restaurant" || b.type === "fast_food" || b.type === "cafe"; }
  function fits(n, b, norm) { return n.out ? !!b.outdoor : (n.vt || []).indexOf(kindOf(b)) >= 0 || !!(n.rx && n.rx.test(norm(b.name))); }
  // food places within r metres of c: the place files, then the kind of food and the hours of each (docs/placeinfo). Resolves with hits
  function foodIn(n, c, norm, r) {
    var B = W.BARS, P = W.PN && W.PN.placecard;
    return (B.ensurePlacesP ? B.ensurePlacesP(c.lat, c.lng, r / 1000, WAIT) : Promise.resolve()).then(function () {
      var a = B.around(c.lat, c.lng, r), l = a.places.concat(a.bars.filter(function (x) { return foodType(x.bar) || kindOf(x.bar) === "restbar" || (n.rx && n.rx.test(norm(x.bar.name))); })).sort(function (x, y) { return x.d - y.d; }).slice(0, INFO_N);
      return Promise.all(l.map(function (x) { return P && P.info ? P.info(x.bar).catch(function () { return null; }) : null; })).then(function (inf) {
        return sortHits(l.map(function (x, i) { var c1 = inf[i] ? String(inf[i].c || "") : ""; return { bar: x.bar, d: x.d, st: hoursOf(x.bar, inf[i]), c: c1 }; }).filter(function (h) {
          if (n.food) return h.bar.type !== "cafe";
          var k = h.c.split(";"); return (n.cu || []).some(function (x) { return k.indexOf(x) >= 0; }) || (n.rx && n.rx.test(norm(h.bar.name))) || !!(n.cafe && h.bar.type === "cafe");
        }));
      });
    });
  }
  // a small circle first: in a city that is enough, and the phone does not load the whole town
  function foodHits(n, c, norm, i) { i = i || 0; return foodIn(n, c, norm, STEPS[i]).then(function (l) { return l.length >= TOP || i >= STEPS.length - 1 ? l : foodHits(n, c, norm, i + 1); }); }
  function bars15(c) { return (safe(function () { return W.BARS.around(c.lat, c.lng, RAD).bars; }, []) || []).filter(function (x) { return x.bar && x.bar.name && !x.bar.arena; }).map(function (x) { return { bar: x.bar, d: x.d, st: hoursOf(x.bar) }; }); }
  function barHits(key, n, c, K) {
    var cr = null; return sortHits(bars15(c).filter(function (h) {
      if (key !== "open") return fits(n, h.bar, K.norm);
      if (foodType(h.bar)) return false; if (h.st && h.st.known) return h.st.open;
      cr = cr || K.crowd(); return K.people(cr.per, cr.cis, h.bar) >= 3;   // hours unknown, but people are there now
    }));
  }
  function nearestOf(n, c, K) {
    var best = null; safe(function () { W.BARS.each(function (b) { if (!b.name || b.arena || !fits(n, b, K.norm)) return; var d = K.dist(c, b); if (!best || d < best.d) best = { bar: b, d: d, st: hoursOf(b) }; }); }); return best;
  }
  function isSport(e) { return e.kind === "sport" || !!e.sport; }
  function evHits(n, c, K) {
    var now = Date.now(), rows = safe(function () { return W.EVSHEET._cache().rows; }, []) || [];
    return rows.filter(function (e) { return e && !e.pending && Date.parse(e.starts_at) > now - 7200e3 && Date.parse(e.starts_at) < now + 7 * 864e5 && (n.ev[0] === "sport" ? isSport(e) : n.ev.indexOf(e.kind) >= 0); })
      .map(function (e) { return { ev: e, t: Date.parse(e.starts_at), d: e.lat != null && !e.tv ? K.dist(c, e) : null }; }).filter(function (h) { return h.d == null || h.d <= FAR; }).sort(function (a, b) { return a.t - b.t; }).slice(0, 4);
  }

  /* ---------- rows ---------- */
  function mk(tag, cls, txt) { var e = D.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function ic(n) { return safe(function () { return W.PNI.svg(n); }, ""); }
  // a row that does something else than open a bar
  function act(title, sub, icon, fn, cls) {
    var b = mk("button", "bs-hit" + (cls ? " " + cls : "")), t = mk("span", "bs-ic"), x = mk("span", "bs-tx"); b.type = "button"; b.setAttribute("role", "option");
    t.innerHTML = ic(icon); t.setAttribute("aria-hidden", "true"); x.appendChild(mk("b", "bs-t", title)); if (sub) x.appendChild(mk("small", "bs-s", sub));
    b.appendChild(t); b.appendChild(x); b.addEventListener("click", fn); var li = mk("li"); li.appendChild(b); return li;
  }
  function more(n, fn) {
    var b = mk("button", "bs-rest", L("Visa " + n + " till", "Show " + n + " more")); b.type = "button"; b.insertAdjacentHTML("beforeend", ic("chev-down")); b.addEventListener("click", fn);
    var li = mk("li"); li.appendChild(b); return li;
  }
  function line(txt) { return mk("li", "bs-load", txt); }
  function stText(st) {
    if (!st || !st.known) return null;
    if (st.open) return { c: "bs-on-now", t: st.always ? L("Öppet dygnet runt", "Open 24/7") : L("Öppet till ", "Open until ") + st.closeAt };
    var day = st.opensDay === 0 || (st.opensDay === 1 && st.opensIn < 720) ? "" : st.opensDay === 1 ? L("i morgon ", "tomorrow ") : "";
    return { c: "bs-shut", t: st.opensAt && st.opensDay <= 1 ? L("Stängt, öppnar ", "Closed, opens ") + day + st.opensAt : L("Stängt", "Closed") };
  }
  function kindText(h) {
    var b = h.bar, c = h.c ? safe(function () { return W.PN.placecard.cuisineLabel(h.c, 2); }, "") : "", F = { restaurant: ["Restaurang", "Restaurant"], cafe: ["Café", "Café"], fast_food: ["Snabbmat", "Fast food"] }[b.type], k = kindOf(b);
    return c || (F ? L(F[0], F[1]) : L(safe(function () { return W.PNVTYPE.LABEL[k]; }, "") || "", { pub: "Pub", nattklubb: "Club", vinbar: "Wine bar", olbar: "Beer bar", sportbar: "Sports bar" }[k] || "Bar"));
  }
  // a bar or a food place in a need or a town: open / closed first, then how far. o: { me: my position | null, far: no distance (a town), kind: say the kind, town: say the town }
  function hitRow(K, h, cr, o) {
    var b = h.bar, st = stText(h.st), n = K.people(cr.per, cr.cis, b), li = K.row({ bar: b, title: b.name, lat: b.lat, lng: b.lng }, "", icon(b) || (b.place || foodType(b) ? "food" : "beer"));
    var x = li.querySelector(".bs-tx"), s = mk("small", "bs-s"), bits = [], w = o.me && W.WALKTIME ? W.WALKTIME.short(b) : "";
    if (st) s.appendChild(mk("span", st.c, st.t)); else if (o.ask) bits.push(L("Öppettider saknas", "No opening hours"));
    if (n > 0) { var p = mk("span", "bs-now"); p.appendChild(mk("i", "bs-dot")); p.appendChild(D.createTextNode(n + L(" här nu", " here now"))); s.appendChild(p); }
    if ((o.town || h.d > 20000) && K.town(b)) bits.push(K.town(b));   // over 20 km the town says more than "37 km": it stands first
    if (!o.far) { bits.push(K.km(h.d)); if (w) bits.push(w); }
    if (o.kind || (o.far && !st)) bits.push(kindText(h));
    if (bits.length) s.appendChild(mk("span", null, bits.filter(Boolean).join(" · ")));
    if (s.childNodes.length) x.appendChild(s);
    return li;
  }
  // a row by name (js/barsearch.js ownRow: town · distance · people), with open / closed first when we know it and the bar is not far away
  function named(K, h, cr, o) {
    var li = K.ownRow(h, cr, o), t = h.d <= FAR ? stText(hoursOf(h.bar)) : null, s = t && li.querySelector(".bs-s"); if (s) s.insertBefore(mk("span", t.c, t.t), s.firstChild); return li;
  }
  function when(e) {
    var s = Date.parse(e.starts_at), E = W.EVSHEET, t = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit" }).format(new Date(s));
    if (s <= Date.now()) return L("pågår nu", "on now");
    if (safe(function () { return E._inTime(e, "tonight"); }, false)) return L("ikväll ", "tonight ") + t;
    if (safe(function () { return E._inTime(e, "tomorrow"); }, false)) return L("i morgon ", "tomorrow ") + t;
    return new Intl.DateTimeFormat(L("sv-SE", "en-GB"), { timeZone: "Europe/Stockholm", weekday: "short" }).format(new Date(s)).replace(/^tors$/, "tor") + " " + t;
  }
  function short(n) { var B = W.PN && W.PN.barkit; return B ? B.short(String(n || "")) : String(n || ""); }
  var EVI = { quiz: "bulb", karaoke: "mic", live: "music", dj: "music", standup: "mic" };
  function evRow(K, h) {
    var e = h.ev, pl = (safe(function () { return W.BARS.byId(e.bar_id); }, null) || {}).name || e.place || (e.tv ? L("på TV", "on TV") : "");
    return act(String(e.title || "").replace(/^[^\p{L}\p{N}"“”'(]+/u, ""), [when(e), short(pl), h.d != null ? (h.d > 20000 && e.town ? e.town + " · " : "") + K.km(h.d) : ""].filter(Boolean).join(" · "), e.tv ? "tv" : isSport(e) ? "trophy" : EVI[e.kind] || "calendar", function () { K.close(function () { W.EVSHEET.openDetail(e.id); }); });
  }

  /* ---------- the groups ---------- */
  var got = {}, opened = {}, nowQ = "";   // got: answers that had to be loaded, by need and place (5 min)
  function OFF() { return L("Du är offline. Appen vet inte vilka ställen som finns här.", "You are offline. The app does not know the places here."); }
  function offline() { return !!(W.navigator && W.navigator.onLine === false); }
  function load(key, fn, again) {
    var g = got[key]; if (g && Date.now() - g.at < 3e5) return g.l;
    if (!g || g.at) { got[key] = { at: 0, l: null }; fn().then(function (l) { got[key] = { at: Date.now() - (offline() && !l.length ? 285e3 : 0), l: l }; again(); }, function () { got[key] = { at: Date.now() - 27e4, l: [] }; again(); }); }
    return null;
  }
  function area(K, town) {
    var o = K.origin(), w = town ? null : K.away && K.away();
    if (town) return { c: town, t: L(" i ", " in ") + town.name, o: { far: 1 } };
    if (w) return { c: w, t: L(" här på kartan", " where the map is"), o: { far: 1 } };
    return o ? { c: o, t: o.me ? L(" nära dig", " near you") : L(" nära kartans mitt", " near the map centre"), o: { me: o.me } } : null;
  }
  function paintHome(K) {
    K.ui.list.appendChild(act(L("Ta dig hem", "Get home"), L("Taxi, buss, skjuts eller följ mig hem", "Taxi, bus, a ride or walk me home"), "home", function () { K.close(function () { safe(function () { W.OPPET.hemfardSheet(null); }); }); }));
  }
  // rows with "Visa N till"; tag = the name of the group (it stays open while the words are the same)
  function rows(K, hits, r, o, tag, max) {
    var id = nowQ + "|" + tag, all = opened[id] || hits.length <= max + 2, cr = K.crowd(), show = hits.slice(0, all ? 40 : max);   // "Visa 1 till" costs as much room as the row
    hits.forEach(function (h) { r.ids[h.bar.id] = 1; });
    show.forEach(function (h) { K.ui.list.appendChild(hitRow(K, h, cr, o)); }); r.n += show.length;
    if (!all && hits.length > show.length) K.ui.list.appendChild(more(Math.min(40, hits.length) - show.length, function () { opened[id] = 1; K.again(); }));
  }
  // → r: { n: rows shown, ids: bars that need no second row }
  function paintNeed(K, p, r) {
    var n = N[p.need], a = area(K, p.town), ul = K.ui.list, title = function (k) { return L(n.l[0], n.l[1]) + (a ? a.t : "") + (k && k < 100 ? " · " + k : ""); };
    if (p.need === "home") { paintHome(K); r.n = 1; return; }
    if (!a) return;
    if (n.lib) ul.appendChild(act(L("Sök öl", "Search beer"), L("Sorter, bryggerier och stilar", "Beers, breweries and styles"), "search", function () { K.beer(/^(ipa|stout)/.test(p.word) ? p.word : ""); }));
    if (p.need === "sb") { paintShops(K, a, title, r); return; }
    var key = p.need + "@" + (+a.c.lat).toFixed(2) + "," + (+a.c.lng).toFixed(2), evs = n.ev ? evHits(n, a.c, K) : null, hits = n.food || n.cu ? load(key, function () { return foodHits(n, a.c, K.norm); }, K.again) : barHits(p.need, n, a.c, K);
    if (!hits) { ul.appendChild(K.head(title())); ul.appendChild(line(L("Letar …", "Looking …"))); r.n = 9; return; }
    if (n.food) a.o.kind = 1; if (n.pre) ul.appendChild(line(L(n.pre[0], n.pre[1])));
    if (n.now) {
      if (n.bars) hits = hits.concat(bars15(a.c).filter(function (h) { return !foodType(h.bar); }));
      var all = hits; hits = all.filter(function (h) { return h.st && h.st.open; }); if (n.near) hits.sort(function (x, y) { return x.d - y.d; });
      if (!hits.length && all.length) {
        var ask = all.filter(function (h) { return !h.st || !h.st.known; }).sort(function (x, y) { return x.d - y.d; }); ul.appendChild(line(L(n.no[0], n.no[1]) + "."));
        if (ask.length) { ul.appendChild(K.head(L("Öppettider saknas", "No opening hours") + a.t)); rows(K, ask, r, a.o, "need", 4); } return;
      }
    }
    if (n.ev) { paintEvents(K, n, p, a, title, evs, n.pubs ? pubHits(a.c, hits) : hits, r); return; }
    if (hits.length) {
      ul.appendChild(K.head(title(hits.length))); var red = p.need === "open" ? safe(function () { return W.PN.barhere.redText(Date.now()); }, "") : ""; if (red) ul.appendChild(line(red));   // a red day: the same sentence as on the card
      rows(K, hits, r, a.o, "need", TOP); return;
    }
    none(K, n, p, a, r);
  }
  function paintEvents(K, n, p, a, title, evs, hits, r) {
    var ul = K.ui.list;
    if (evs.length) { ul.appendChild(K.head(title(evs.length))); evs.forEach(function (h) { ul.appendChild(evRow(K, h)); }); r.n += evs.length; } else ul.appendChild(line(L(n.no[0], n.no[1]) + "."));
    if (n.b && hits.length) { ul.appendChild(K.head(L(n.b[0], n.b[1]) + a.t)); rows(K, hits, r, a.o, "need", 4); }
    else if (n.b && !evs.length && !p.town) { var x = nearestOf(n, a.c, K); if (x && x.d < 2e5) { ul.appendChild(K.head(L("Närmast", "Nearest"))); ul.appendChild(hitRow(K, x, K.crowd(), { town: 1 })); r.ids[x.bar.id] = 1; } }
    ul.appendChild(act(L("Se allt som händer", "See all events"), "", "calendar", function () { K.close(function () { W.EVSHEET.open(); }); }, "bs-slim"));
  }
  // nothing in reach: one plain sentence, and the nearest one as a row
  function none(K, n, p, a, r) {
    var ul = K.ui.list, x = null;
    if (offline() && (n.food || n.cu)) { ul.appendChild(line(OFF())); return; }   // never "Ingen pizza" when we could not look
    var txt = L(n.no[0], n.no[1]) + (p.town ? L(" i ", " in ") + p.town.name : L(" inom 15 km", " within 15 km")) + ".";
    if (p.need === "open" || n.lib) {   // no open bar that we know, no beer bar: the bars that are here, with what we know about their hours
      var l = sortHits(bars15(a.c).filter(function (h) { return !foodType(h.bar); })); ul.appendChild(line(txt));
      if (l.length) { ul.appendChild(K.head(L("Krogar", "Bars") + a.t)); rows(K, l, r, { me: a.o.me, far: a.o.far, ask: 1 }, "need", 4); } return;
    }
    var alt = n.alt && load(n.alt + "@" + (+a.c.lat).toFixed(2) + "," + (+a.c.lng).toFixed(2), function () { return foodHits(N[n.alt], a.c, K.norm); }, K.again);
    if (alt && alt.length) { ul.appendChild(line(L(n.say[0], n.say[1]) + ".")); ul.appendChild(K.head(L("Pizzerior", "Pizzerias") + a.t + " · " + alt.length)); rows(K, alt, r, a.o, "need", TOP); return; }
    x = p.town ? null : nearestOf(n, a.c, K);
    ul.appendChild(line(txt + (x ? L(" Närmast:", " Nearest:") : ""))); if (x) { ul.appendChild(hitRow(K, x, K.crowd(), { town: 1 })); r.ids[x.bar.id] = 1; }
  }
  function pubHits(c, kinds) {
    var l = safe(function () { return W.SPORT.pubs(c.lat, c.lng, 6); }, []) || [], seen = {}, out = [];
    l.forEach(function (p) { if (p.bar && p.km <= RAD / 1000) { seen[p.bar.id] = 1; out.push({ bar: p.bar, d: p.km * 1000, st: hoursOf(p.bar) }); } });
    return out.concat(kinds.filter(function (h) { return !seen[h.bar.id]; }));
  }
  function paintShops(K, a, title, r) {
    var S = W.SYSTEMET, l = (safe(function () { return W.OPPET.sbList(); }, null) || []).map(function (s) { return { s: s, d: K.dist(a.c, s) }; }).filter(function (x) { return x.d <= FAR; }).sort(function (x, y) { return x.d - y.d; }).slice(0, 3);
    if (!l.length || !S || !S.cardText) { K.ui.list.appendChild(line(L("Hittar inget Systembolag i närheten.", "No Systembolaget nearby."))); return; }
    K.ui.list.appendChild(K.head(title()));
    l.forEach(function (x) { var c = S.cardText(x.s); K.ui.list.appendChild(act(c.title, [c.state, K.km(x.d)].filter(Boolean).join(" · "), "k-vin", function () { K.close(function () { S.openNearest({ lat: x.s.lat, lng: x.s.lng }); }); })); });
    r.n = l.length;
  }
  function paintTown(K, c, r) {
    var cr = K.crowd(), ul = K.ui.list, me = K.origin(), here = function (b) { return safe(function () { return W.CITIES.nearest(b.lat, b.lng) === c; }, true); };
    var l = (safe(function () { return W.BARS.around(c.lat, c.lng, 12000).bars; }, []) || []).filter(function (x) { return x.bar.name && !x.bar.arena && !foodType(x.bar) && here(x.bar); })
      .map(function (x) { return { bar: x.bar, d: x.d, st: hoursOf(x.bar), n: K.people(cr.per, cr.cis, x.bar) }; }).sort(function (x, y) { return y.n - x.n || rank(x) - rank(y) || x.d - y.d; });
    var food = !l.length, f = food ? load("town@" + c.name, function () { return foodIn({ food: 1 }, c, K.norm, NEAR); }, K.again) : null; if (food) l = f || [];
    ul.appendChild(K.head((food ? L("Ställen i ", "Places in ") : L("Krogar i ", "Bars in ")) + c.name + (l.length && l.length < 100 ? " · " + l.length : "")));
    if (food && !f) ul.appendChild(line(L("Letar …", "Looking …"))); else if (!l.length) ul.appendChild(line(offline() ? OFF() : L("Vi känner inte till något ställe här.", "We know no place here.")));
    rows(K, l, r, { far: 1 }, "town", 5); paintTownEvents(K, c, r); r.n = Math.max(r.n, 4);
    ul.appendChild(act(L("Visa " + c.name + " på kartan", "Show " + c.name + " on the map"), me && me.me && K.dist(me, c) > 2000 ? K.km(K.dist(me, c)) + L(" bort", " away") : "", "map", function () { K.close(function () { K.goTo(c.lat, c.lng, 14); }); }, "bs-slim"));
  }
  // what happens in this town this week: its events, and the matches of its team ("leksand")
  function paintTownEvents(K, c, r) {
    var t = K.norm(c.name), now = Date.now(), rows = safe(function () { return W.EVSHEET._cache().rows; }, []) || [];
    var l = rows.filter(function (e) { var s = Date.parse(e && e.starts_at); return e && !e.pending && s > now - 7200e3 && s < now + 7 * 864e5 && (K.norm(e.town) === t || (isSport(e) && (" " + K.norm(e.title) + " ").search(" " + t + "s? ") >= 0)); })
      .sort(function (a, b) { return Date.parse(a.starts_at) - Date.parse(b.starts_at); }).slice(0, 3);
    if (!l.length) return; K.ui.list.appendChild(K.head(L("På gång i ", "What's on in ") + c.name)); l.forEach(function (e) { K.ui.list.appendChild(evRow(K, { ev: e, d: null })); }); r.n += l.length;
  }
  // nothing typed yet: words to tap. Only words that have an answer: the events come from the list that the app already has
  function chips(K) {
    var a = area(K), l = [["open", "clock", ["Öppet nu", "Open now"]], ["food", "food", ["Mat", "Food"]]], li = mk("li", "bs-chips"); if (!a) return; li.setAttribute("role", "presentation");
    [["sport", "trophy", ["Match", "Match"]], ["quiz", "bulb", ["Quiz", "Quiz"]], ["karaoke", "mic", ["Karaoke", "Karaoke"]], ["live", "music", ["Livemusik", "Live music"]]].forEach(function (x) { if (l.length < 5 && evHits(N[x[0]], a.c, K).length) l.push(x); });
    var mo = new Date().getMonth(); if (l.length < 5 && mo >= 4 && mo <= 7) l.push(["outdoor", "sun", ["Uteservering", "Outdoor"]]);
    if (l.length < 5) l.push(["fika", "drink", ["Fika", "Coffee"]]);
    l.forEach(function (x) { var b = mk("button", "bs-chip"); b.type = "button"; b.innerHTML = ic(x[1]); b.appendChild(mk("span", null, L(x[2][0], x[2][1]))); b.addEventListener("click", function () { K.ask(L(x[2][0], x[2][1])); }); li.appendChild(b); });
    if (!K.ui.msg.hidden) K.say(L("Skriv namnet på en krog eller en ort.", "Type the name of a bar or a town."));
    K.ui.list.insertBefore(li, K.ui.list.firstChild);
  }
  function paintNames(K, hits) {
    var cr = K.crowd(), o = K.origin(), ul = K.ui.list, here = {};
    var h1 = K.st.own.filter(function (x) { if (x.here) here[x.bar.id] = 1; return x.here; }), g = shape(hits.filter(function (h) { return !here[h.bar.id]; }), !!opened[nowQ + "|names"]), put = function (h) { K.st.top = K.st.top || h.bar; ul.appendChild(named(K, h, cr, o)); };
    if (h1.length) {   // lane locate: the map shows another town: the spots there first, in its own order
      var ht = K.town(h1[0].bar); ul.appendChild(K.head(ht ? L("I ", "In ") + ht : L("Här på kartan", "Here on the map"))); h1.slice(0, TOP).forEach(put); if (g.near.length) ul.appendChild(K.head(L("Andra ställen", "Other places"))); }
    g.near.forEach(put);
    if (g.far.length) { ul.appendChild(K.head(L("Längre bort", "Farther away"))); g.far.forEach(put); }
    if (g.hidden) ul.appendChild(more(g.hidden, function () { opened[nowQ + "|names"] = 1; K.again(); }));
  }
  // my friends by name: out tonight (place, since when) or only on my list. A name of two letters or more; at most 4 rows
  function friendHits(nq, norm) {
    if (nq.length < 2) return [];
    var out = {}, l = [], ok = function (n) { var x = norm(n); return x.indexOf(nq) === 0 || x.split(" ").some(function (w) { return w.indexOf(nq) === 0; }); };
    (safe(function () { return W.PN.friendList.out(); }, []) || []).forEach(function (x) { if (x.name && ok(x.name) && !out[x.name]) { out[x.name] = 1; l.push(x); } });
    var c = (safe(function () { return W.AVATAR._caches(); }, []) || [])[0], by = (c && c.byName) || {};
    Object.keys(by).forEach(function (n) { if (!by[n] || by[n].is_me || out[n] || !ok(n)) return; out[n] = 1; l.push({ name: n, key: by[n].k }); });
    return l.slice(0, 4);
  }
  function friendRow(K, x) {
    var F = W.PN.friendCard, w = x.b || x.ci ? safe(function () { return F.lineOf(x.b || null, x.ci); }, null) : null;
    var li = act(x.name, w ? [w.place, w.since].filter(Boolean).join(" · ") : L("Din vän", "Your friend"), "user", function () {
      K.close(function () { if (!(x.b && F && F.open(x.b, { from: "search" })) && W.PROFCARD) W.PROFCARD.open(x.ci ? { name: x.name, ci: 1, is_me: false, live: true } : { name: x.name, key: x.key, is_me: false }); });
    }, "bs-friend"), t = li.querySelector(".bs-ic");
    if (t && F && F.faceHTML) { t.innerHTML = '<span class="fc-face">' + F.faceHTML(x.name) + "</span>"; t.className += " bs-face" + (w ? " on" : ""); }
    return li;
  }
  // nothing found: which bar did the person mean? By the letters, then the nearest. A street name ("storgatan") is no typing error
  function guesses(q, K) {
    var qn = K.norm(q), qt = qn.split(" "), o = K.origin(), best = Infinity, out = []; if (qn.length < 4 || /(gata|gatan|vagen|vag|torg|torget|grand|stigen|backen|plan)$/.test(qn)) return out;
    safe(function () { W.BARS.each(function (b) { if (!b.name) return; var g = nameGap(qt, b._bsN || K.norm(b.name), qt.length > 1 ? K.norm(K.town(b)) : ""); if (g === Infinity) return; var d = K.dist(o, b); if (d > FAR) { if (g > 1) return; g += 0.5; } out.push({ bar: b, g: g, d: d }); best = Math.min(best, g); }); });
    return out.filter(function (h) { return h.g <= best + 0.5; }).sort(function (a, b) { return a.d - b.d; }).slice(0, 3);
  }
  function nice(p) { var n = p.need ? L(N[p.need].l[0], N[p.need].l[1]) : ""; return [n, p.town ? p.town.name : ""].filter(Boolean).join(" "); }

  /* ---------- called by js/barsearch.js ---------- */
  // draws all answers for st.q. Always true: this file has drawn them
  function paint(K) {
    var q = K.st.q, st = K.st, nq = K.norm(q), p = parse(q, K.norm), names = nameHits(K, q), r = { n: 0, ids: {} }, g = [], m = null, cr = null; nowQ = q; st.top = null;   // top = the bar of the first row: Enter opens it
    var fr = friendHits(nq, K.norm); if (fr.length) { K.ui.list.appendChild(K.head(L("Vänner", "Friends"))); fr.forEach(function (x) { K.ui.list.appendChild(friendRow(K, x)); }); if (K.st.own.some(function (x) { return !x.here && x.d <= FAR; }) && !p) K.ui.list.appendChild(K.head(L("Krogar", "Bars"))); }   // "Längre bort" has its own head
    var spot = !p && !!st.places && st.placeQ === q && st.places.some(function (x) { return K.norm(x.title).indexOf(nq) === 0; });   // a street with this name: it was no typing error
    if (!p && !names.length && !spot && !fr.length) { g = guesses(q, K); m = meant(nq, K.norm); if (m && (!g.length || m.g <= g[0].g + (nq.indexOf(" ") > 0 ? 1 : 0))) { p = parse(m.q, K.norm); g = []; if (p) K.say(L("Visar träffar för ", "Showing results for ") + "“" + nice(p) + "”."); } }
    if (p) { if (p.need) paintNeed(K, p, r); else paintTown(K, p.town, r); cr = K.crowd(); var l = beside(names, q, r); if (l.length) { K.ui.list.appendChild(K.head(L("Fler träffar", "More matches"))); l.forEach(function (h) { K.ui.list.appendChild(named(K, h, cr, K.origin())); }); } return true; }
    if (names.length) paintNames(K, names);
    if (names.length < 3 && !fr.length) K.places();
    if (g.length) {
      if (!offline()) K.say("");
      var ul = K.ui.list, top = ul.firstChild, put = function (e) { if (top) ul.insertBefore(e, top); else ul.appendChild(e); }; cr = K.crowd();
      put(K.head(L("Menade du ", "Did you mean ") + short(g[0].bar.name) + "?")); g.forEach(function (h) { put(named(K, h, cr, K.origin())); });
    }
    return true;
  }
  // this text is a need or a town: no street search for it, and Enter keeps the list. loose = also with a typing error
  function knows(q, norm, loose) { return !!parse(q, norm) || friendHits(norm(q), norm).length > 0 || !!(loose && meant(norm(q), norm)); }

  // a fault in here must never leave an empty search: js/barsearch.js draws its plain list of names, and the error is still reported
  function guard(f, K) { try { return f(K); } catch (e) { setTimeout(function () { throw e; }, 0); safe(function () { K.ui.list.innerHTML = ""; }); return false; } }

  (W.PN = W.PN || {}).barsense = { paint: function (K) { return guard(paint, K); }, chips: function (K) { safe(function () { chips(K); }); }, icon: icon, knows: knows, parse: parse, meant: meant, edits: edits, nameGap: nameGap, shape: shape, chainKey: chainKey, needWord: needWord, foodHits: foodHits, guesses: guesses, N: N, _reset: function () { got = {}; opened = {}; } };
  if (W.PN.mod) W.PN.mod("barsense");
})();
