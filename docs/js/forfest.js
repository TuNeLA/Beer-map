/* PintsNow — 🎉 FÖRFEST (CONTRACT "FÖRFESTLÄGET"). ONE pass-the-phone game on ONE phone (no server, works offline).
   Ways in: the "🎉 Förfest" tile on the group page (hook groupItem), the Lek sheet (games.js calls window.FORFEST.lekButton(g)),
   the Spel hub card (spel-ui.js; its "Kungaleken" mode opens open(g, {mode: "kung"}) through js/spel-kung.js).
   Lane bforfest (games Wave B, 19 Dec 2026; ops plan/games/t2 T11 + T12, SYNTHESIS §1 #10) made it one game with modes:
     Läge: Förfest-mix · Armé (the old Skyttegraven theme) · Kungen (the card deck, js/spel-kung.js, PN.forfestKung)
     Nivå: Mild / Mellan / Het (Het = opt-in each time, never saved). Card level: u = Mild, h = Het, else Mellan.
     Straff: the penalty packs of spel.js OLNU_PEN, without "Skamstreck" (Förfest has no tally and no shame list).
   Honest counts (T12-01): every number = the cards that are really left for this läge + nivå (seen, store and "never again" out).
   No repeats (T12-08): a card you saw is gone for 30 days in this group (localStorage olnu.ffSeen). "Blanda om allt" resets it.
   No Systemet line (T12-03). Pass on every card (T12-10), "Visa aldrig igen". Haptics + sound (gameshell, sound off by default).
   End summary (T12-07/16): open virus rules end first, then the summary. "Fortsätt" after a phone call (T11-14, olnu.ffSave, 6 h).
   Cards: js/forfest-content.js (window.FORFEST_CONTENT, x-lazy, loaded here). Styles: forfest.css (x-lazy-css, added here). */
(function () {
  "use strict";
  var I = window.I18N;
  var A = null;
  var C = null;                         // FORFEST_CONTENT when loaded
  var root = null, st = null, wl = null, cssDone = false, loading = null, tapAt = 0;
  var LS_KEY = "olnu.ff", NAMES_KEY = "olnu.ffNames", SEEN_KEY = "olnu.ffSeen", BAN_KEY = "olnu.ffBan", SAVE_KEY = "olnu.ffSave";
  var TYPES_ALL = ["mest", "aldrig", "utm", "kat", "virus", "rost", "duo", "kapten", "order"];
  var LIGHT = { mest: 1, aldrig: 1, kat: 1, utm: 1 };   // T12-15: the first 5 cards of a game are light ones
  var MODES = ["mix", "arme", "kung"];
  var WATER_EVERY = 22, SEEN_DAYS = 30, SAVE_MS = 6 * 3600 * 1000;
  var GUARD_MS = 450;                   // T11-08 double-tap guard (tests may set it with FORFEST._guard)
  var reduced = false;
  try { reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

  /* ---------- UI strings (Swedish first, English twin) ---------- */
  var S = {
    sv: {
      tile: "🎉 Förfest", lek: "🎉 Förfest", kicker: "En telefon · hela gänget",
      title: "Förfest", tag: "Läs kortet högt, gör vad det säger och skicka luren vidare. Inget nät behövs.",
      who: "Vilka ä med?", whoN: "{0} med", guest: "Gästens namn", add: "+ Lägg till", guestTag: "gäst",
      noPlayers: "Bocka i minst 2 som är med, eller kör med djurnamn.",
      howMany: "Hur många är ni?", howManyP: "Ingen skriver namn. Ni är djur, i ordning runt bordet.", typeNames: "Skriv namn i stället", goAnimals: "Kör med djurnamn",
      seats: "{0} håller telefonen. Till vänster sitter {1}.", seatsThen: ", sen ", and: " och ",
      pick: "1. Läge", spice: "2. Nivå", pen: "3. Straff", newLeft: "{0} nya kort", kungCount: "52 kort · 4 kungar",
      hetNote: "Het = flört, dejter och pinsamma frågor. Alla vid bordet ska vara med på det. Säg pass när du vill.",
      go: "Kör! · {0} nya kort kvar", goKung: "Kör! · Kungen", allSeen: "Ni har sett alla kort på den här nivån.", reset: "Blanda om allt",
      resume: "Fortsätt förra spelet", resumeSub: "{0} · {1} kort spelade",
      fine: "Ingen måste göra nåt: säg pass. Ta vatten emellan. 18+.",
      loading: "Laddar korten…", loadFail: "Korten kunde int' laddas. Öppna appen med nät en gång, sen funkar dä offline.",
      next: "Nästa ›", prev: "‹ Förra", pass: "Passa", ban: "Visa aldrig igen", hint: "Tryck eller svep för nästa kort", back: "‹ Lägen", close: "Stäng",
      awake: "Skärmen hålls vaken", left: "{0} kvar", virusLeft: "{0} kort kvar", svOnly: "", rules: "Regler i spel", drop: "Ta bort",
      timer: "Starta timer · {0} s", rulePh: "Skriv regeln (valfritt)", ruleSave: "Spara",
      endH: "Leken är slut", endN: "{0} kort på {1} min", endVir: "{0} virus besegrade", endCap: "Kapten ikväll: {0}", endLeft: "{0} nya kort kvar på den här nivån",
      again: "Spela igen", newMode: "Byt läge", done: "Klart", kungEnd: "Länge leve kungen!", kungIntro: "Kungen: dra ett kort var, i tur och ordning. Appen minns reglerna. {0} börjar.",
      askT: "Lämna spelet?", askP: "Spelet sparas. Du kan fortsätta senare från startsidan.", stay: "Stanna kvar", leave: "Lämna spelet",
      modes: {
        mix: ["Förfest-mix", "Frågor, utmaningar, virus, duos och kapten. Det bästa av allt."],
        arme: ["Armé", "Samma lek med armé-tema: order från Generalen, givakt och honnör."],
        kung: ["Kungen", "En vanlig kortlek med våra regler. Appen minns turer och regler. Fjärde kungen avgör."]
      },
      spices: { 1: ["Mild", "Lugnt, för alla."], 2: ["Mellan", "Lite vildare."], 3: ["Het", "Flört och pinsamt. 18+."] },
      types: { mest: "Mest troligt", aldrig: "Jag har aldrig", utm: "Utmaning", kat: "Kategori", virus: "Virus", virusEnd: "Virus slut",
        rost: "Omröstning", duo: "Duo", kapten: "Kapten", order: "Order från Generalen", water: "Vattenpaus", end: "Slut", intro: "Nu kör vi" }
    },
    en: {
      tile: "🎉 Pre-party", lek: "🎉 Pre-party", kicker: "One phone · the whole gang",
      title: "Pre-party", tag: "Read the card out loud, do what it says and pass the phone on. No network needed.",
      who: "Who is here?", whoN: "{0} in", guest: "Guest name", add: "+ Add", guestTag: "guest",
      noPlayers: "Tick at least 2 players, or play with animal names.",
      howMany: "How many are you?", howManyP: "Nobody types a name. You are animals, in order round the table.", typeNames: "Type names instead", goAnimals: "Play with animal names",
      seats: "{0} holds the phone. To the left sits {1}.", seatsThen: ", then ", and: " and ",
      pick: "1. Mode", spice: "2. Level", pen: "3. Penalty", newLeft: "{0} new cards", kungCount: "52 cards · 4 kings",
      hetNote: "Hot = flirting, dates and awkward questions. Everyone at the table must be fine with it. Say pass any time.",
      go: "Play! · {0} new cards left", goKung: "Play! · The King", allSeen: "You have seen every card on this level.", reset: "Shuffle everything",
      resume: "Continue the last game", resumeSub: "{0} · {1} cards played",
      fine: "Nobody has to do anything: say pass. Have water in between. 18+.",
      loading: "Loading the cards…", loadFail: "Could not load the cards. Open the app online once, then it works offline.",
      next: "Next ›", prev: "‹ Back", pass: "Pass", ban: "Never show again", hint: "Tap or swipe for the next card", back: "‹ Modes", close: "Close",
      awake: "Screen stays on", left: "{0} left", virusLeft: "{0} cards left", svOnly: "Most cards are in Swedish (Dalarna dialect).", rules: "Rules in play", drop: "Remove",
      timer: "Start timer · {0} s", rulePh: "Type the rule (optional)", ruleSave: "Save",
      endH: "The game is over", endN: "{0} cards in {1} min", endVir: "{0} viruses beaten", endCap: "Captain tonight: {0}", endLeft: "{0} new cards left on this level",
      again: "Play again", newMode: "Change mode", done: "Done", kungEnd: "Long live the king!", kungIntro: "The King: draw one card each, in turn. The app keeps the rules. {0} starts.",
      askT: "Leave the game?", askP: "The game is saved. You can continue later from the start screen.", stay: "Stay", leave: "Leave the game",
      modes: {
        mix: ["Pre-party mix", "Questions, challenges, viruses, duos and the captain. The best of all."],
        arme: ["Army", "The same game with an army theme: orders from the General, attention and salutes."],
        kung: ["The King", "A normal deck with our rules. The app keeps turns and rules. The fourth king decides."]
      },
      spices: { 1: ["Mild", "Easy. Fine with anyone."], 2: ["Medium", "A bit wilder."], 3: ["Hot", "Flirty and awkward. 18+."] },
      types: { mest: "Most likely", aldrig: "Never have I ever", utm: "Challenge", kat: "Category", virus: "Virus", virusEnd: "Virus over",
        rost: "Vote", duo: "Duo", kapten: "Captain", order: "Order from the General", water: "Water break", end: "The end", intro: "Here we go" }
    }
  };
  function en() { return !!(I && I.lang === "en"); }
  function lang() { return en() ? "en" : "sv"; }
  function T(k) {
    var v = en() && S.en[k] != null ? S.en[k] : S.sv[k];
    var args = Array.prototype.slice.call(arguments, 1);
    return typeof v === "string" ? v.replace(/\{(\d)\}/g, function (m, i) { return args[i] != null ? args[i] : ""; }) : v;
  }
  function L(sv, e) { return en() ? e : sv; }
  function tx(pair) { return pair == null ? "" : typeof pair === "string" ? pair : (en() && pair[1] != null ? pair[1] : pair[0]); }

  /* ---------- small helpers ---------- */
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === "text") n.textContent = v;
      else if (k.slice(0, 2) === "on" && typeof v === "function") n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function gi(name) { return el("span", { class: "gs-gi", "data-gi": name, "aria-hidden": "true" }); }   // a CSS icon (gameshell.css)
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function rnd(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function cleanName(s) { return String(s || "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 20); }
  function myName() { try { return cleanName(A && A.getName ? A.getName() : ""); } catch (e) { return ""; } }
  function store() { try { if (window.OLNU_STORE != null) return !!window.OLNU_STORE; } catch (e) {} try { return document.documentElement.classList.contains("olnu-store"); } catch (e2) { return false; } }
  function GS() { return window.PN && PN.gameshell; }
  function KG() { return window.PN && PN.forfestKung; }
  function feel(kind) {
    var gs = GS(); if (gs) { gs.feel(kind, root && root.querySelector(".ff-card")); return; }
    try { if (window.FX && window.FX.vibrate) window.FX.vibrate(kind === "turn" ? [30, 50, 30] : 12); } catch (e) {}
  }
  function sound(kind) { var gs = GS(); if (gs && gs.sound) gs.sound.play(kind); }

  /* ---------- pure parts (unit test: FORFEST._pure) ---------- */
  function levelOf(modes) { return /h/.test(modes) ? 3 : /u/.test(modes) ? 1 : 2; }
  function themeOk(modes, mode) { return mode === "arme" ? /s/.test(modes) : /[uk]/.test(modes); }
  function parse(type, line, i, lg) {
    var s = typeof line === "string" ? line : String(lg === "en" && line && line[1] != null ? line[1] : (line || [""])[0]);
    var p = String(s).split("|");
    var c = { id: type + ":" + i, type: type, modes: p[0], text: p[1] || "", lvl: levelOf(p[0]) };
    if (p.length >= 4) { c.end = p[2]; c.n = Math.max(2, parseInt(p[3], 10) || 6); }
    c.two = /\{b\}/.test(s);
    return c;
  }
  function cardsOf(CC, lg) {
    var out = [];
    TYPES_ALL.forEach(function (t) {
      var base = CC[t] || [], more = (CC.more && CC.more[t]) || [];
      for (var i = 0; i < base.length; i++) out.push(parse(t, base[i], i, lg));
      for (var j = 0; j < more.length; j++) out.push(parse(t, more[j], base.length + j, lg));
    });
    return out;
  }
  // o = { mode, spice, dry, drink: {id:1}, ban: {id:1}, seen: {id:day} | null }
  function pool(cards, o) {
    return cards.filter(function (c) {
      return themeOk(c.modes, o.mode) && c.lvl <= o.spice && !(o.dry && o.drink && o.drink[c.id]) && !(o.ban && o.ban[c.id]) && !(o.seen && o.seen[c.id] != null);
    });
  }
  function today() { return Math.floor(Date.now() / 86400000); }
  function prune(map, day) { var out = {}; Object.keys(map || {}).forEach(function (id) { if (day - map[id] < SEEN_DAYS) out[id] = map[id]; }); return out; }
  // a penalty that was not among the last 10 (T12-05); list = [[3rd, imp], ...]
  function pickPen(list, recent, r) {
    var ok = list.filter(function (p) { return recent.indexOf(p[0]) < 0; });
    var p = (ok.length ? ok : list)[Math.floor((r || Math.random)() * (ok.length ? ok.length : list.length))];
    recent.push(p[0]); if (recent.length > 10) recent.shift();
    return p;
  }

  /* ---------- lazy files ---------- */
  function lazySrc(re, sel, attr) {
    var n = Array.prototype.slice.call(document.querySelectorAll(sel)).filter(function (x) { return re.test(x.getAttribute(attr) || ""); })[0];
    return n ? n.getAttribute(attr) : null;
  }
  function ensureCss() {
    if (cssDone) return; cssDone = true;
    var href = lazySrc(/forfest\.css/, 'link[rel="x-lazy-css"]', "href") || "./forfest.css";
    if (document.querySelector('link[rel="stylesheet"][href="' + href + '"]')) return;
    document.head.appendChild(el("link", { rel: "stylesheet", href: href }));
  }
  function lazy(re, def, test) {
    if (test()) return Promise.resolve();
    return PN.load(lazySrc(re, 'script[type="text/x-lazy"]', "src") || def, { test: test });   // A20
  }
  function ensureContent() {
    // the Kungen engine (js/spel-kung.js) and the game shell (haptics, sound, timer) are optional: the cards are not
    var opt = function (p) { return p.then(null, function () {}); };
    opt(lazy(/spel-kung\.js/, "./js/spel-kung.js", function () { return !!KG(); })).then(formAgain);
    opt(lazy(/gameshell\.js/, "./js/gameshell.js", function () { return !!GS(); })).then(function () { if (GS()) GS().css(); formAgain(); });
    if (window.FORFEST_CONTENT) { C = window.FORFEST_CONTENT; return Promise.resolve(C); }
    if (loading) return loading;
    loading = lazy(/forfest-content\.js/, "./js/forfest-content.js", function () { C = window.FORFEST_CONTENT || null; return !!C; })
      .then(function () { return C; }, function (e) { loading = null; throw e; });
    return loading;
  }

  /* ---------- wake lock ---------- */
  function lockOn() {
    if (!st || !st.playing || wl || document.visibilityState !== "visible") return;
    try {
      if (!navigator.wakeLock || !navigator.wakeLock.request) return;
      navigator.wakeLock.request("screen").then(function (l) {
        if (!st || !st.playing) { try { l.release(); } catch (e) {} return; }
        wl = l; markAwake(true);
        l.addEventListener("release", function () { if (wl === l) { wl = null; markAwake(false); } });
      }).catch(function () {});
    } catch (e) {}
  }
  function lockOff() { var l = wl; wl = null; markAwake(false); if (l) { try { l.release(); } catch (e) {} } }
  function markAwake(on) { var n = root && root.querySelector(".ff-awake"); if (n) n.hidden = !on; }
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") lockOn(); });

  /* ---------- players ---------- */
  function namesFor(gid) { var m = lsGet(NAMES_KEY, {}); return (gid && m[gid]) || []; }
  function saveNames(gid, names) {
    if (!gid) return;
    var m = lsGet(NAMES_KEY, {}); m[gid] = names.slice(0, 40);
    var keys = Object.keys(m); if (keys.length > 12) delete m[keys[0]];
    lsSet(NAMES_KEY, m);
  }
  function buildPlayers() {
    var pref = lsGet(LS_KEY, {}), offList = (pref.off && pref.off[st.gid || "-"]) || [];
    var seen = {}, out = [];
    function add(n, guest) {
      n = cleanName(n); if (!n) return; var k = n.toLowerCase(); if (seen[k]) return; seen[k] = 1;
      out.push({ name: n, guest: !!guest, on: offList.indexOf(n) < 0 });
    }
    var me = myName();
    if (me) add(me, false);
    st.members.forEach(function (n) { add(n, false); });
    (pref.guests || []).forEach(function (n) { add(n, true); });
    st.players = out;
  }
  function savePrefs() {
    if (st.quick) return;   // seatNow(): a start from the tile changes no setting
    var pref = lsGet(LS_KEY, {});
    pref.gid = st.gid || null; pref.nodrink = !!st.nodrink; pref.pack = st.pack || "utm"; pref.mode = st.mode; pref.spice = Math.min(2, st.spice);   // Het is never saved
    pref.guests = st.players.filter(function (p) { return p.guest; }).map(function (p) { return p.name; }).slice(0, 12);
    pref.off = pref.off || {};
    pref.off[st.gid || "-"] = st.players.filter(function (p) { return !p.on; }).map(function (p) { return p.name; });
    lsSet(LS_KEY, pref);
  }
  function loadMembers(gid) {
    if (!gid || !A || !A.rpc) return;
    if (st) st.memAt = Date.now();   // fixMo N-05: the start screen asks again when it comes back (new members show)
    A.rpc("group_status", { p_group_id: gid }).then(function (r) {
      if (!st || st.gid !== gid || !r || r.error || !Array.isArray(r.data)) return;
      var me = myName(), names = [];
      r.data.forEach(function (x) { var n = cleanName(x && (x.is_me && me ? me : x.name)); if (n) names.push(n); });
      if (!names.length) return;
      saveNames(gid, names);
      st.members = names;
      var before = st.players.map(function (p) { return p.name; }).join("|");
      buildPlayers();
      if (before !== st.players.map(function (p) { return p.name; }).join("|")) formAgain();
    });
  }
  function active() { return st.players.filter(function (p) { return p.on; }); }
  function activeNames() { return active().map(function (p) { return p.name; }); }

  /* ---------- the cards: pool, seen, never again ---------- */
  var cache = { c: null, lg: null, list: null, map: null };
  function cards() {
    if (cache.c !== C || cache.lg !== lang()) {
      cache.c = C; cache.lg = lang(); cache.list = C ? cardsOf(C, lang()) : []; cache.map = {};
      cache.list.forEach(function (c) { cache.map[c.id] = c; });
    }
    return cache.list;
  }
  function byId(id) { cards(); return cache.map[id]; }
  function gkey() { return (st && st.gid) || "-"; }
  function seenMap() { var all = lsGet(SEEN_KEY, {}); return prune(all[gkey()], today()); }
  function markSeen(id) {
    var all = lsGet(SEEN_KEY, {}), d = today(), m = prune(all[gkey()], d);
    m[id] = d; all[gkey()] = m;
    var ks = Object.keys(all); if (ks.length > 12) delete all[ks[0] === gkey() ? ks[1] : ks[0]];
    lsSet(SEEN_KEY, all);
  }
  function resetSeen() { var all = lsGet(SEEN_KEY, {}); delete all[gkey()]; lsSet(SEEN_KEY, all); }
  function banMap() { var b = (lsGet(BAN_KEY, {})[gkey()] || []), o = {}; b.forEach(function (id) { o[id] = 1; }); return o; }
  function addBan(id) { var all = lsGet(BAN_KEY, {}), l = all[gkey()] || []; if (l.indexOf(id) < 0) l.push(id); all[gkey()] = l.slice(-300); lsSet(BAN_KEY, all); }
  function dry() { return store() || st.pack !== "skal"; }   // the same rule as spel-ui.js deckKind
  function drinkSet() { var o = {}; ((C && C.drinkIds) || []).forEach(function (id) { o[id] = 1; }); return o; }
  function poolFor(mode, spice, withSeen) {
    if (!C) return [];
    return pool(cards(), { mode: mode, spice: spice, dry: dry(), drink: drinkSet(), ban: banMap(), seen: withSeen ? null : seenMap() });
  }
  function leftFor(mode, spice) { return mode === "kung" ? 52 : poolFor(mode, spice).length; }
  // "Jag har aldrig" lines for Kungen card 10 (level, pack, store): plain lines only
  function aldrigLines() {
    return poolFor("mix", st.spice, true).filter(function (c) { return c.type === "aldrig" && !/\{/.test(c.text); }).map(function (c) { return c.text; });
  }

  /* ---------- penalties ---------- */
  function packOf() { var P = window.OLNU_PEN, pk = P ? P.ok(st.pack || "utm") : "utm"; return pk === "streck" ? "utm" : pk; }
  function pen(key, seed) {
    // ⚖️ the central penalty table (spel.js OLNU_PEN); Utmaning uses the varied no-drink tasks of forfest-content.js (+ penMore)
    // review13 T-02 (PR-11): the last fallback is a no-drink task too. There is no pack "take a sip" any more (2 Jan 2027)
    var P = window.OLNU_PEN, pk = packOf();
    st.penRecent = st.penRecent || [];
    if (pk === "utm" && C && C.nodrink && C.nodrink[key]) {
      var list = Array.prototype.slice.call(C.nodrink[key]).concat(((C.penMore && C.penMore[key]) || []).map(function (o) { return en() && o.en ? o.en : o.sv; }));
      return pickPen(list, st.penRecent);
    }
    if (P) return P.pick(pk, key, seed != null ? seed : Math.floor(Math.random() * 1000));
    var set = C && C.nodrink;
    return rnd((set && set[key]) || [["tar straffet", "ta straffet"]]);   // the same neutral word as spel-ui.js PEN()
  }
  // Text with tokens -> parts [{t}|{name}|{pen}] (built as DOM later, never as HTML).
  function fill(text, a, b, n) {
    var parts = [], re = /\{(a|b|n|k1|k2|d3|K1|K2|D3)\}/g, last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) parts.push({ t: text.slice(last, m.index) });
      var k = m[1];
      if (k === "a") parts.push({ name: a });
      else if (k === "b") parts.push({ name: b });
      else if (k === "n") parts.push({ t: String(n || "") });
      else {
        var p = pen(k.toLowerCase()), imp = k !== k.toLowerCase();
        var s = imp ? p[1] : p[0];
        if (imp) {
          var before = parts.map(function (x) { return x.t || x.name || x.pen || ""; }).join("").replace(/\s+$/, "");
          if (!before || /[.?!:]$/.test(before)) s = s.charAt(0).toUpperCase() + s.slice(1);
        }
        parts.push({ pen: s });
      }
      last = re.lastIndex;
    }
    if (last < text.length) parts.push({ t: text.slice(last) });
    return parts;
  }

  /* ---------- the Mix / Armé deck ---------- */
  // Two different players, the least named first (fair turns), random among equals.
  function pickPlayers(g) {
    var ps = shuffle(active().slice());
    ps.sort(function (x, y) { return (g.named[x.name] | 0) - (g.named[y.name] | 0); });
    return [ps[0] ? ps[0].name : "?", ps[1] ? ps[1].name : (ps[0] ? ps[0].name : "?")];
  }
  // Flavour: Armé prefers the army-only cards, Het the hot ones, Mellan the wilder ones.
  function special(g, c) {
    if (g.mode === "arme") return !/[uk]/.test(c.modes);
    if (g.spice === 3) return c.lvl === 3;
    return g.spice === 2 && c.lvl === 2;
  }
  function pickIndex(g) {
    var n = Math.min(g.deck.length, 14), last = g.lastTypes, cands = [];
    for (var i = 0; i < n; i++) {
      var c = byId(g.deck[i]); if (!c) continue;
      if (last.indexOf(c.type) >= 0 && g.deck.length > 6) continue;
      if (c.type === "virus" && (g.viruses.length >= 2 || g.count - g.lastVirus < 4)) continue;
      if (c.type === "kapten" && g.count - g.lastKapten < 5) continue;
      if (c.two && active().length < 2) continue;
      cands.push(i);
    }
    if (g.count < 5) {   // T12-15: warm up with light cards
      var lc = cands.filter(function (i) { var c = byId(g.deck[i]); return LIGHT[c.type] && c.lvl === 1; });
      if (lc.length) return lc[0];
      for (var j = 0; j < g.deck.length; j++) { var d = byId(g.deck[j]); if (d && LIGHT[d.type] && d.lvl === 1 && last.indexOf(d.type) < 0) return j; }
    }
    if (!cands.length) return g.deck.length ? 0 : -1;
    var pref = g.mode === "arme" ? 0.5 : g.spice === 3 ? 0.4 : 0.3;
    if (Math.random() < pref) { for (var k = 0; k < cands.length; k++) if (special(g, byId(g.deck[cands[k]]))) return cands[k]; }
    return cands[0];
  }
  function ruleLines(type) {
    var more = C.moreRules && C.moreRules[type];
    if (more && more.length) return more.map(tx);
    return C.rules && C.rules[type];
  }
  function makeCard(g, c) {
    var ab = pickPlayers(g), a = ab[0], b = ab[1];
    if (/\{a\}/.test(c.text + (c.end || ""))) g.named[a] = (g.named[a] | 0) + 1;
    if (/\{b\}/.test(c.text + (c.end || ""))) g.named[b] = (g.named[b] | 0) + 1;
    var card = { type: c.type, id: c.id, parts: fill(c.text.replace(/^VIRUS:\s*/, ""), a, b, c.n), rule: null };
    var rules = ruleLines(c.type);
    if (rules && rules.length && (c.type === "rost" || !/\{(k1|k2|d3|K1|K2|D3)\}/.test(c.text))) card.rule = fill(rnd(rules), a, b);
    if (c.end) {
      card.virusN = c.n; card.vid = c.id;
      g.viruses.push({ id: c.id, left: c.n, label: labelOf(c.text, a, b), end: fill(c.end, a, b), type: c.type });
      if (c.type === "virus") g.lastVirus = g.count;
    }
    if (c.type === "kapten") { g.lastKapten = g.count; if (g.caps.indexOf(a) < 0) g.caps.push(a); }
    return card;
  }
  function labelOf(text, a, b) {
    var s = text.replace(/^VIRUS:\s*/, "").replace(/\{a\}/g, a).replace(/\{b\}/g, b).replace(/\{[A-Za-z0-9]+\}/g, "…");
    return s.split(/[.?!]/)[0].slice(0, 90);
  }
  function endCard(g) {
    var mins = Math.max(1, Math.round((Date.now() - (g.t0 || Date.now())) / 60000));
    return { type: "end", empty: true, stats: { n: g.count, min: mins, vir: g.virDone | 0, caps: g.caps.slice(-2), left: leftFor(g.mode, g.spice) } };
  }
  function draw(g) {
    // 1. A virus that ran out ends first.
    var endIdx = -1;
    for (var i = 0; i < g.viruses.length; i++) if (g.viruses[i].left <= 0) { endIdx = i; break; }
    var idx = endIdx < 0 ? pickIndex(g) : -1;
    if (endIdx < 0 && idx < 0 && g.viruses.length) endIdx = 0;   // T12-16: the deck is empty: every open rule ends before the end card
    if (endIdx >= 0) {
      var v = g.viruses.splice(endIdx, 1)[0]; g.virDone = (g.virDone | 0) + 1;
      return { type: "virusEnd", parts: v.end, rule: null, from: v.type };
    }
    var card;
    if (g.count > 0 && g.count % WATER_EVERY === 0 && !g.waterAt[g.count]) {
      g.waterAt[g.count] = 1;
      card = { type: "water", parts: [{ t: rnd(C.water || ["…"]) }], rule: null };
    } else {
      if (idx < 0) return endCard(g);
      var c = byId(g.deck.splice(idx, 1)[0]);
      markSeen(c.id);
      card = makeCard(g, c);
      g.lastTypes.push(c.type); if (g.lastTypes.length > 2) g.lastTypes.shift();
    }
    g.count++;
    // Every other running virus counts this card.
    g.viruses.forEach(function (v) { if (v.id !== card.id) v.left--; });
    return card;
  }
  function freshMix(mode, spice) {
    return { mode: mode, spice: spice, deck: shuffle(poolFor(mode, spice).map(function (c) { return c.id; })), count: 0, viruses: [], lastTypes: [], named: {},
      lastVirus: -99, lastKapten: -99, waterAt: {}, caps: [], virDone: 0, t0: Date.now() };
  }
  function kungEngine() {
    var K = KG(); if (!K || !C || !C.kung) return null;
    return K.engine({ K: C.kung, lang: lang, players: activeNames, fill: function (t, a, b) { return fill(t, a, b); }, aldrig: aldrigLines });
  }

  /* ---------- overlay ---------- */
  function ensureRoot() {
    if (root && document.body.contains(root)) return root;
    root = el("div", { id: "ff", class: "ff", role: "dialog", "aria-modal": "true", "aria-label": T("title"), hidden: true });
    document.body.appendChild(root);
    root.addEventListener("keydown", function (e) {
      if (!st) return;
      var inField = e.target && /INPUT|BUTTON/.test(e.target.tagName);
      if (e.key === "Escape") { e.preventDefault(); if (st.playing) toStart(); else close(); }
      else if (st.playing && (e.key === "ArrowRight" || e.key === " " || e.key === "Enter") && !inField) { e.preventDefault(); next(); }
      else if (st.playing && e.key === "ArrowLeft" && !inField) { e.preventDefault(); prev(); }
    });
    return root;
  }
  // gm07: a running deck asks before it is thrown away (✕, ‹ Lägen, Android back)
  function ffMid() { var c = st && st.playing && st.hist[st.hist.length - 1]; return !!(c && !c.empty && st.pos >= 0); }
  function ffAsk(onGo) {
    if (!ffMid()) { onGo(); return; }
    var old = root.querySelector(".ff-ask"); if (old) old.remove();
    var box = el("div", { class: "ff-ask", role: "alertdialog", "aria-modal": "true", "aria-label": T("askT") });
    var card = el("div", { class: "ff-ask-c" }, [
      el("h2", { text: T("askT") }), el("p", { text: T("askP") }),
      el("button", { type: "button", class: "ff-ask-stay", text: T("stay"), onclick: function () { box.remove(); } }),
      el("button", { type: "button", class: "ff-tb ff-ask-go", text: T("leave"), onclick: function () { box.remove(); onGo(); } })
    ]);
    box.addEventListener("click", function (e) { if (e.target === box) box.remove(); });
    box.appendChild(card); root.appendChild(box);
    try { card.querySelector(".ff-ask-stay").focus(); } catch (e) {}
  }
  var nav = null;   // our step in the back stack (sheetnav.js); true = stay
  function onBack() {
    if (st && st.playing) { var a = root.querySelector(".ff-ask"); if (a) a.remove(); else ffAsk(toStart); return true; }
    nav = null; close();
  }
  // o = { mode: "kung" } (the Spel hub's Kungaleken mode) · { now: [names], animals: true } = a card at once · { ask: true } = "Hur många är ni?" and then a card
  function open(g, o) {
    if (window.OLNU_STRIP && window.OLNU_STRIP.up && window.OLNU_STRIP.up()) { window.OLNU_STRIP.after(function () { open(g, o); }); return; }
    try { if (window.OLNU_AFTER_SHEET && A && A.sheetOpen && A.sheetOpen()) { window.OLNU_AFTER_SHEET(function () { open(g, o); }, "forfest"); return; } } catch (e) {}
    ensureCss();
    var pref = lsGet(LS_KEY, {}), P = window.OLNU_PEN;
    var gid = (g && g.id) || pref.gid || null, gname = (g && g.name) || "";
    var pk = P ? P.ok(pref.pack || P.pref()) : "utm";
    st = { gid: gid, gname: gname, members: namesFor(gid), players: [], pack: pk === "streck" ? "utm" : pk, playing: false,
      mode: (o && MODES.indexOf(o.mode) >= 0) ? o.mode : (MODES.indexOf(pref.mode) >= 0 ? pref.mode : "mix"), spice: pref.spice === 1 ? 1 : 2,
      g: null, hist: [], pos: -1, penRecent: [] };
    st.nodrink = true;
    buildPlayers();
    try { if (A && A.sheetOpen && A.sheetOpen()) A.closeSheet("forfest"); } catch (e) {}
    ensureRoot().hidden = false;
    document.documentElement.classList.add("ff-on");
    if (!nav && window.SHEETNAV && window.SHEETNAV.layer) nav = window.SHEETNAV.layer(onBack, "forfest");
    if (o && o.ask) renderHowMany(); else if (o && o.now && !C) { root.className = "ff ff-g"; root.innerHTML = ""; } else if (!(o && o.now)) renderStart();   // from "Spela nu": a card or one question, never the form first
    loadMembers(gid);
    ensureContent().then(function () { if (st && !st.playing && !(o && o.ask) && !(o && o.now && seatNow(o.now, o.animals))) renderStart(); }, function () { if (st && !st.playing) renderStart(); });
  }
  function close() {
    if (nav) { nav.done(); nav = null; }
    lockOff();
    if (st) savePrefs();
    st = null;
    if (root) { root.hidden = true; root.innerHTML = ""; root.className = "ff"; }
    document.documentElement.classList.remove("ff-on");
  }

  /* ---------- save / continue (T11-14) ---------- */
  function save() {
    if (!st || !st.g) return;
    var cut = Math.max(0, st.hist.length - 40);
    lsSet(SAVE_KEY, { at: Date.now(), gid: st.gid || null, mode: st.mode, spice: st.spice, pack: st.pack, g: st.g, hist: st.hist.slice(cut), pos: Math.max(0, st.pos - cut), names: activeNames() });
  }
  function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }
  function saved() {
    var sv = lsGet(SAVE_KEY, null);
    if (!sv || !sv.g || Date.now() - (sv.at || 0) > SAVE_MS || (sv.gid || null) !== (st.gid || null) || MODES.indexOf(sv.mode) < 0) return null;
    if (sv.mode === "kung" ? !kungEngine() : !C) return null;
    return sv;
  }
  function P0(pk) { return window.OLNU_PEN ? window.OLNU_PEN.ok(pk) : "utm"; }   // a game of an old version may have the pack "klunk"
  function resume(sv) {
    st.mode = sv.mode; st.spice = sv.spice; st.pack = P0(sv.pack || st.pack);
    st.players.forEach(function (p) { p.on = sv.names.indexOf(p.name) >= 0; });
    sv.names.forEach(function (n) { if (!st.players.some(function (p) { return p.name === n; })) st.players.push({ name: n, guest: true, on: true }); });
    st.g = sv.g; st.hist = sv.hist || []; st.pos = Math.min(sv.pos | 0, st.hist.length - 1);
    if (st.g.mode !== "kung") st.g.deck = st.g.deck.filter(function (id) { return !!byId(id); });
    st.kung = st.mode === "kung" ? kungEngine() : null;
    st.playing = true;
    renderGame(); showCard(0); lockOn();
  }

  /* ---------- start screen ---------- */
  function formAgain() { if (st && !st.playing && root && root.querySelector(".ff-modes")) renderStart(); }   // a file or the names came late: only the form is drawn again, never over "Hur många är ni?"
  function renderStart() {
    if (!st || !root) return;
    st.playing = false; lockOff();
    root.className = "ff ff-s";
    root.innerHTML = "";
    var wrap = el("div", { class: "ff-start" });
    wrap.appendChild(el("div", { class: "ff-bar" }, [
      el("span", { class: "ff-kick", text: T("kicker") }),
      el("button", { type: "button", class: "ff-x", "aria-label": T("close"), text: "✕", onclick: function () { close(); } })
    ]));
    wrap.appendChild(el("div", { class: "ff-hero" }, [
      el("h1", { class: "ff-h1", text: T("title") }),
      el("p", { class: "ff-tag", text: T("tag") }),
      T("svOnly") ? el("p", { class: "ff-tag ff-sv", text: T("svOnly") }) : null
    ]));   // T12-03: no Systemet line on a game screen any more
    var sv = saved();
    if (sv) wrap.appendChild(el("button", { type: "button", class: "ff-resume", "data-ffi": "again", onclick: function () { resume(sv); } },
      [el("b", { text: T("resume") }), el("small", { text: T("resumeSub", T("modes")[sv.mode][0], sv.g.mode === "kung" ? sv.g.drawn : sv.g.count) })]));
    wrap.appendChild(playersSec());
    wrap.appendChild(modesSec());
    wrap.appendChild(spiceSec());
    var ps = penSec(); if (ps) wrap.appendChild(ps);
    goSec().forEach(function (n) { wrap.appendChild(n); });   // the start button is the last child: sticky at the bottom (forfest.css)
    root.appendChild(wrap);
  }
  // nobody is checked in with me and nobody typed a name tonight: one tap on a number, then the first card (reader games-h: here stood the old form, only me and a grey button)
  function renderHowMany() {
    if (!st || !root) return;
    st.playing = false; root.className = "ff ff-s ff-hm"; root.innerHTML = "";
    var nums = el("div", { class: "ff-nums", role: "group", "aria-label": T("howMany") });
    [2, 3, 4, 5, 6, 7, 8, 9, 10].forEach(function (n) {
      nums.appendChild(el("button", { type: "button", class: "ff-num", text: String(n), onclick: function () {
        var SN = window.PN && window.PN.spelnu; if (!SN) { renderStart(); return; }
        SN.setTable(n); ensureContent().then(function () { if (st && !st.playing && !seatNow(SN.animals(n), true)) renderStart(); }, function () { if (st && !st.playing) renderStart(); });
      } }));
    });
    root.appendChild(el("div", { class: "ff-start" }, [
      el("div", { class: "ff-bar" }, [el("span", { class: "ff-kick", text: T("kicker") }), el("button", { type: "button", class: "ff-x", "aria-label": T("close"), text: "✕", onclick: function () { close(); } })]),
      el("div", { class: "ff-hero" }, [el("h1", { class: "ff-h1", text: T("title") }), el("p", { class: "ff-tag", text: T("tag") })]),
      el("h2", { class: "ff-hmq", text: T("howMany") }), nums, el("p", { class: "ff-tag", text: T("howManyP") }),
      el("button", { type: "button", class: "ff-link", text: T("typeNames"), onclick: function () { renderStart(); } })]));
  }
  // who is who: "Räven håller telefonen. Till vänster sitter Ugglan, sen Björnen och Grodan."
  function seats(names) {
    var r = names.slice(2), tail = r.length ? T("seatsThen") + (r.length > 1 ? r.slice(0, -1).join(", ") + T("and") : "") + r[r.length - 1] : "";
    return T("seats", names[0], names[1] + tail);
  }
  function playersSec() {
    var ps = st.players, onN = active().length;
    var sec = el("section", { class: "ff-sec", "aria-label": T("who") });
    sec.appendChild(el("div", { class: "ff-sh" }, [
      el("h2", { text: T("who") }),
      el("span", { class: "ff-n" + (onN < 2 ? " low" : ""), text: T("whoN", onN) + (st.gname ? " · " + st.gname : "") })
    ]));
    var chips = el("div", { class: "ff-chips" });
    ps.forEach(function (p) {
      var b = el("button", { type: "button", class: "ff-chip" + (p.on ? " on" : "") + (p.guest ? " guest" : ""), "aria-pressed": String(p.on) }, [
        el("span", { class: "ff-ck", "aria-hidden": "true", text: p.on ? "✓" : "" }), el("span", { class: "ff-cn", text: p.name }),
        p.guest ? el("span", { class: "ff-gt", text: T("guestTag") }) : null
      ]);
      b.addEventListener("click", function () { p.on = !p.on; savePrefs(); renderStart(); });
      chips.appendChild(b);
    });
    sec.appendChild(chips);
    var inp = el("input", { class: "ff-inp", type: "text", maxlength: "20", placeholder: T("guest"), "aria-label": T("guest"), enterkeyhint: "done", autocomplete: "off" });
    var form = el("form", { class: "ff-add" }, [inp, el("button", { type: "submit", class: "ff-addb", text: T("add") })]);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var n = cleanName(inp.value); if (!n) return;
      var hit = st.players.filter(function (p) { return p.name.toLowerCase() === n.toLowerCase(); })[0];
      if (hit) hit.on = true; else if (st.players.filter(function (p) { return p.guest; }).length < 12) st.players.push({ name: n, guest: true, on: true });
      savePrefs(); renderStart();
      var ni = root.querySelector(".ff-inp"); if (ni) ni.focus();
    });
    sec.appendChild(form);
    if (onN < 2) sec.appendChild(el("p", { class: "ff-warn", role: "status", text: T("noPlayers") }));
    return sec;
  }
  function modesSec() {
    var ms = el("section", { class: "ff-modes", role: "radiogroup", "aria-label": T("pick") });
    ms.appendChild(el("h2", { class: "ff-mh", text: T("pick") }));
    MODES.forEach(function (m) {
      var info = T("modes")[m], on = st.mode === m, kungOff = m === "kung" && !kungEngine();
      var cnt = !C ? T("loading") : m === "kung" ? T("kungCount") : T("newLeft", leftFor(m, st.spice));
      var b = el("button", { type: "button", role: "radio", "aria-checked": String(on), class: "ff-mode m-" + m + (on ? " on" : ""), disabled: !C || kungOff ? true : null }, [
        el("span", { class: "ff-me", "aria-hidden": "true" }),
        el("span", { class: "ff-mb" }, [el("span", { class: "ff-mn", text: info[0] }), el("span", { class: "ff-ms", text: info[1] }), el("span", { class: "ff-mc", text: cnt })]),
        el("span", { class: "ff-go", "aria-hidden": "true" })
      ]);
      b.addEventListener("click", function () { st.mode = m; savePrefs(); renderStart(); });
      ms.appendChild(b);
    });
    if (!C && !loading) ms.appendChild(el("p", { class: "ff-warn", text: T("loadFail") }));
    return ms;
  }
  function spiceSec() {
    var row = el("div", { class: "ff-seg", role: "radiogroup", "aria-label": T("spice") });
    [1, 2, 3].forEach(function (lv) {
      var info = T("spices")[lv], on = st.spice === lv;
      row.appendChild(el("button", { type: "button", role: "radio", class: "ff-spice s-" + lv + (on ? " on" : ""), "aria-checked": String(on),
        onclick: function () { st.spice = lv; if (lv < 3) savePrefs(); renderStart(); } }, [el("b", { text: info[0] }), el("small", { text: info[1] })]));
    });
    return el("section", { class: "ff-sec" }, [el("h2", { text: T("spice") }), row, st.spice === 3 ? el("p", { class: "ff-het", role: "note", text: T("hetNote") }) : null]);
  }
  function penSec() {
    var P = window.OLNU_PEN; if (!P) return null;
    var pr = el("div", { class: "ff-packs", role: "radiogroup", "aria-label": T("pen") });
    P.packs().filter(function (p) { return p.id !== "streck"; }).forEach(function (p) {   // no tally in Förfest (T12-04)
      var on = p.id === st.pack;
      pr.appendChild(el("button", { type: "button", role: "radio", class: "ff-pack" + (on ? " on" : ""), "aria-checked": String(on),
        onclick: function () { st.pack = p.id; P.setPref(p.id); savePrefs(); renderStart(); } }, [el("b", { text: p.ic + " " + p.name }), el("small", { text: p.id === "skal" ? p.rule : p.sub })]));
    });
    return el("section", { class: "ff-sec" }, [el("h2", { text: T("pen") }), pr]);
  }
  function goSec() {
    var n = C ? leftFor(st.mode, st.spice) : 0, ok = !!C && active().length >= 2 && (st.mode !== "kung" || !!kungEngine());
    var info = el("div", { class: "ff-gobox" }), btn;
    if (C && st.mode !== "kung" && n === 0) {
      info.appendChild(el("p", { class: "ff-warn", role: "status", text: T("allSeen") }));
      btn = el("button", { type: "button", class: "ff-nb ff-reset", disabled: !ok ? true : null, onclick: function () { resetSeen(); start(st.mode); } }, [T("reset")]);
    } else if (C && active().length < 2 && window.PN && window.PN.spelnu) {   // not enough people ticked: the button plays without names, it is never grey
      btn = el("button", { type: "button", class: "ff-nb ff-gob", text: T("goAnimals"), onclick: function () { renderHowMany(); } });
    } else {
      btn = el("button", { type: "button", class: "ff-nb ff-gob", disabled: !ok || !n ? true : null, onclick: function () { start(st.mode); } },
        [st.mode === "kung" ? T("goKung") : T("go", n)]);
      if (C && st.mode !== "kung" && n < 30) info.appendChild(el("button", { type: "button", class: "ff-link", onclick: function () { resetSeen(); renderStart(); } }, [T("reset")]));
    }
    var gs = GS(); if (gs && gs.sound) info.appendChild(el("div", { class: "ff-soundrow" }, [gs.sound.toggle("ff-sound")]));
    info.appendChild(el("p", { class: "ff-fine", text: T("fine") }));
    return [info, el("div", { class: "ff-gobar" }, [btn])];
  }

  /* ---------- game ---------- */
  function start(m) {
    if (!C || active().length < 2) return;
    st.mode = m; st.playing = true; st.penRecent = []; savePrefs();
    try { if (st.gid && window.MOMENTS && MOMENTS.homeParty) MOMENTS.homeParty({ id: st.gid }, activeNames()); } catch (e) {}   // GM7: a Förfest with 3+ can start the home-party Hemlig agent (server checks the count + flag)
    st.hist = []; st.pos = -1; st.kung = null;
    if (m === "kung") {
      st.kung = kungEngine(); if (!st.kung) { st.playing = false; return; }
      st.g = st.kung.fresh();
      st.hist.push({ type: "intro", parts: [{ t: T("kungIntro", activeNames()[0] || "") }], rule: null });
    } else {
      st.g = freshMix(m, st.spice);
      st.hist.push({ type: "intro", parts: [{ t: rnd(C.intro || ["Nu kör vi!"]) }], rule: null });
    }
    renderGame();
    st.pos = 0;
    showCard(0);
    save();
    lockOn();
  }
  function toStart() { renderStart(); if (st && st.gid && Date.now() - (st.memAt || 0) > 15000) loadMembers(st.gid); }   // fixMo N-05
  function renderGame() {
    root.className = "ff ff-g";
    root.innerHTML = "";
    var top = el("div", { class: "ff-top" }, [
      el("button", { type: "button", class: "ff-tb ff-back", text: T("back"), onclick: function () { ffAsk(toStart); } }),
      el("span", { class: "ff-tm" }, [el("span", { class: "ff-tmn", text: T("modes")[st.mode][0] }), el("span", { class: "ff-cnt" })]),
      el("span", { class: "ff-awake", title: T("awake"), "aria-label": T("awake"), hidden: true }),
      el("button", { type: "button", class: "ff-tb ff-x", "aria-label": T("close"), text: "✕", onclick: function () { ffAsk(function () { close(); }); } })
    ]);
    root.appendChild(top);
    root.appendChild(el("div", { class: "ff-vir", role: "list", "aria-label": T("rules") }));
    var stage = el("div", { class: "ff-stage" + (st.mode === "kung" ? " kung" : "") });
    root.appendChild(stage);
    root.appendChild(el("div", { class: "ff-foot" }, [
      el("button", { type: "button", class: "ff-tb ff-prev", "aria-label": L("Förra kortet", "Previous card"), text: T("prev"), onclick: function () { prev(); } }),
      el("button", { type: "button", class: "ff-tb ff-pass", text: T("pass"), onclick: function () { pass(false); } }),
      el("button", { type: "button", class: "ff-nb ff-next", text: T("next"), onclick: function () { next(); } })
    ]));
    swipe(stage);
    if (wl) markAwake(true);
  }
  function swipe(stage) {
    var x0 = 0, y0 = 0, t0 = 0, down = false, card = null, moved = false;
    stage.addEventListener("pointerdown", function (e) {
      if (e.button > 0) return;
      if (e.target.closest && e.target.closest("button,input,form,a")) return;
      down = true; moved = false; x0 = e.clientX; y0 = e.clientY; t0 = Date.now(); card = stage.querySelector(".ff-card");
      try { stage.setPointerCapture(e.pointerId); } catch (x) {}
    });
    stage.addEventListener("pointermove", function (e) {
      if (!down || !card) return;
      var dx = e.clientX - x0;
      if (Math.abs(dx) > 8) moved = true;
      if (!reduced && moved) card.style.transform = "translateX(" + dx + "px) rotate(" + (dx / 40) + "deg)";
    });
    function end(e) {
      if (!down) return; down = false;
      var dx = e.clientX - x0, dy = e.clientY - y0;
      if (card) card.style.transform = "";
      if (e.type === "pointercancel") return;
      if (dx < -60 && Math.abs(dx) > Math.abs(dy)) next();
      else if (dx > 60 && Math.abs(dx) > Math.abs(dy)) prev();
      else if (st && st.mode !== "kung" && Math.abs(dx) < 12 && Math.abs(dy) < 12 && Date.now() - t0 < 600) next();   // T11-08: a tap on a Kungen card does nothing
    }
    stage.addEventListener("pointerup", end);
    stage.addEventListener("pointercancel", end);
  }
  function next() {
    if (!st || !st.playing) return;
    var cur = st.hist[st.pos];
    if (cur && cur.empty && st.pos === st.hist.length - 1) return;
    if (st.pos < st.hist.length - 1) { st.pos++; showCard(1); return; }
    if (Date.now() - tapAt < GUARD_MS) return;   // T11-08: a double tap must not skip a card nobody read
    tapAt = Date.now();
    var c = st.mode === "kung" ? (st.kung.draw(st.g) || kungEnd()) : draw(st.g);
    st.hist.push(c);
    if (st.hist.length > 400) st.hist.shift();
    st.pos = st.hist.length - 1;
    if (c.empty) clearSave(); else save();
    showCard(1);
    react(c);
  }
  function kungEnd() {
    var g = st.g, mins = Math.max(1, Math.round((Date.now() - (g.t0 || Date.now())) / 60000));
    return { type: "end", empty: true, kung: true, stats: { n: g.drawn, min: mins, king: g.king } };
  }
  // haptics + sound for the new card (T12-11, T11 #4): a rule or a king is a bigger moment
  function react(c) {
    if (c.last) { feel("win"); sound("win"); return; }
    if (c.empty) { feel("reveal"); sound("reveal"); return; }
    if (c.type === "kung" && c.r === 12) { feel("reveal"); sound("reveal"); return; }
    if (c.vid || c.type === "virusEnd" || c.rule && c.type === "kung") { feel("turn"); sound("turn"); return; }
    feel("tap"); sound("tick");
  }
  function prev() {
    if (!st || !st.playing || st.pos <= 0) return;
    st.pos--; showCard(-1);
  }
  // Passa (T12-10): the next card, no penalty. A rule that this card started does not start. ban = never again in this group.
  function pass(ban) {
    if (!st || !st.playing) return;
    var c = st.hist[st.pos];
    if (c && !c.empty && !c.passed && st.pos === st.hist.length - 1) {
      c.passed = true;
      if (st.mode === "kung") st.kung.pass(st.g, c);
      else if (c.vid) st.g.viruses = st.g.viruses.filter(function (v) { return v.id !== c.vid; });
      if (ban && c.id) addBan(c.id);
    }
    tapAt = 0; next();
  }
  function partsDom(parts, cls) {
    var p = el("p", { class: cls });
    (parts || []).forEach(function (x) {
      if (x.name != null) p.appendChild(el("b", { class: "ff-who", text: x.name }));
      else if (x.pen != null) p.appendChild(el("b", { class: "ff-pen", text: x.pen }));
      else p.appendChild(document.createTextNode(x.t || ""));
    });
    return p;
  }
  function timerBtn(secs) {
    var gs = GS(); if (!gs || !gs.timer) return null;
    var box = el("div", { class: "ff-timer" }), cur = null;
    box.appendChild(el("button", { type: "button", class: "ff-tb ff-tbtn", "data-ffi": "wait", text: T("timer", secs), onclick: function () {
      if (cur) { try { cur.gsStop(); } catch (e) {} cur.remove(); }
      cur = gs.timer({ secs: secs, onEnd: function () { feel("turn"); sound("turn"); } }); box.appendChild(cur); feel("tap");
    } }));
    return box;
  }
  function ruleInput(c) {
    var x = (st.g.rules || []).filter(function (r) { return r.id === c.rule; })[0];
    if (!x || st.pos !== st.hist.length - 1) return null;
    var inp = el("input", { class: "ff-inp ff-rinp", type: "text", maxlength: "80", placeholder: T("rulePh"), "aria-label": T("rulePh"), enterkeyhint: "done", autocomplete: "off", value: x.text || "" });
    var f = el("form", { class: "ff-add ff-rform" }, [inp, el("button", { type: "submit", class: "ff-addb", text: T("ruleSave") })]);
    f.addEventListener("submit", function (e) { e.preventDefault(); st.kung.setText(st.g, c.rule, inp.value); save(); strip(); try { inp.blur(); } catch (e2) {} });
    return f;
  }
  function typeLabel(tp) { return el("div", { class: "ff-type", "data-t": tp, text: tp === "intro" ? T("modes")[st.mode][0] : (T("types")[tp] || "") }); }
  function showCard(dir) {
    var c = st.hist[st.pos]; if (!c) return;
    var tp = c.type;
    root.className = "ff ff-g t-" + tp + " m-" + st.mode + (c.type === "kung" ? " r-" + c.rank : "");
    var stage = root.querySelector(".ff-stage"); if (!stage) return;
    var art = el("article", { class: "ff-card" + (dir && !reduced ? (dir > 0 ? " in-r" : " in-l") : "") + (c.passed ? " passed" : ""), "aria-live": "polite", "aria-roledescription": L("kort", "card") });
    var D = { el: el, gi: gi, L: L, parts: partsDom };
    if (tp === "kung") KG().render(D, c, { ruleInput: c.kind === "regel" ? ruleInput(c) : null, timer: timerBtn(c.kind === "kat" || c.kind === "rim" ? 5 : 0) }).forEach(function (n) { if (n) art.appendChild(n); });
    else if (c.empty) endDom(art, c);
    else {
      [typeLabel(tp), partsDom(c.parts, "ff-text" + (lenOf(c.parts) > 140 ? " long" : "")), c.rule ? partsDom(c.rule, "ff-rule") : null,
        c.virusN ? el("p", { class: "ff-vn", text: T("virusLeft", c.virusN) }) : null, tp === "kat" ? timerBtn(30) : null,
        c.id && st.pos === st.hist.length - 1 && !c.passed ? el("button", { type: "button", class: "ff-ban", text: T("ban"), onclick: function () { pass(true); } }) : null
      ].forEach(function (n) { if (n) art.appendChild(n); });
    }
    stage.innerHTML = "";
    stage.appendChild(art);
    var cnt = root.querySelector(".ff-cnt");
    if (cnt) { cnt.innerHTML = ""; if (st.mode === "kung") cnt.appendChild(KG().crowns(D, st.g)); else cnt.textContent = " · #" + st.g.count + " · " + T("left", st.g.deck.length); }
    var last = st.pos === st.hist.length - 1;
    var pb = root.querySelector(".ff-prev"); if (pb) pb.disabled = st.pos <= 0;
    var nb = root.querySelector(".ff-next"); if (nb) nb.disabled = !!(c.empty && last);   // T12-16: "Nästa" does nothing on the end card
    var sb = root.querySelector(".ff-pass"); if (sb) sb.disabled = !last || !!c.empty || !!c.passed || c.type === "intro";
    strip();
  }
  function endDom(art, c) {
    var s = c.stats || {}, rows = [];
    art.appendChild(typeLabel("end"));
    art.appendChild(el("h2", { class: "ff-endh", text: c.kung ? (s.king ? L("Kung: " + s.king + "!", "King: " + s.king + "!") : T("kungEnd")) : T("endH") }));
    rows.push(T("endN", s.n | 0, s.min | 0));
    if (!c.kung && s.vir) rows.push(T("endVir", s.vir));
    if (!c.kung && s.caps && s.caps.length) rows.push(T("endCap", s.caps.join(", ")));
    if (!c.kung) rows.push(T("endLeft", s.left | 0));
    art.appendChild(el("ul", { class: "ff-endl" }, rows.map(function (t) { return el("li", { text: t }); })));
    var again = !c.kung && !s.left;
    art.appendChild(el("div", { class: "ff-endb" }, [
      el("button", { type: "button", class: "ff-nb", text: again ? T("reset") : T("again"), onclick: function (e) { e.stopPropagation(); if (again) resetSeen(); start(st.mode); } }),
      el("button", { type: "button", class: "ff-tb", text: T("newMode"), onclick: function (e) { e.stopPropagation(); toStart(); } }),
      el("button", { type: "button", class: "ff-tb", text: T("done"), onclick: function (e) { e.stopPropagation(); close(); } })
    ]));
  }
  // the "Regler i spel" strip (T11-02, T12-14): virus / kapten rules or the Kungen rules; tap = the full text + remove
  function strip() {
    var vir = root && root.querySelector(".ff-vir"); if (!vir || !st.g) return;
    vir.innerHTML = "";
    var c = st.hist[st.pos], list;
    if (c && (c.empty || c.last)) list = [];   // the end and the 4th king: the rules are over
    else if (st.mode === "kung") list = KG().chips({ el: el, gi: gi, L: L }, st.g, function (id) { st.kung.drop(st.g, id); save(); strip(); });
    else list = st.g.viruses.map(function (v) {
      return { text: v.label + " · " + Math.max(0, v.left), gi: v.type === "kapten" ? "salute" : "virus", cap: v.type === "kapten",
        drop: function () { st.g.viruses = st.g.viruses.filter(function (x) { return x.id !== v.id; }); save(); strip(); } };
    });
    list.forEach(function (x) {
      var b = el("button", { type: "button", role: "listitem", class: "ff-vc" + (x.cap ? " cap" : ""), "aria-expanded": "false" }, [x.gi ? gi(x.gi) : null, el("span", { text: x.text })]);
      var wrap = el("div", { class: "ff-vw" }, [b]);
      b.addEventListener("click", function () {
        var open = b.getAttribute("aria-expanded") !== "true"; b.setAttribute("aria-expanded", String(open)); wrap.classList.toggle("open", open);
        var d = wrap.querySelector(".ff-vdrop"); if (d) d.remove();
        if (open && x.drop) wrap.appendChild(el("button", { type: "button", class: "ff-vdrop", text: T("drop"), onclick: function () { x.drop(); } }));
      });
      vir.appendChild(wrap);
    });
  }
  function lenOf(parts) { return (parts || []).reduce(function (n, x) { return n + String(x.t || x.name || x.pen || "").length; }, 0); }

  // lane games "Spela nu" (js/spelnu.js): the phone knows who sits at the table, so the last mode starts at once on a real card (no form, no greeting).
  // Always the pack without drinks, no group (nothing goes to a server), no setting changes. The same people again = the same game goes on.
  function seatNow(names, anim) {
    st.quick = true; st.gid = null; st.gname = ""; st.pack = "utm"; st.nodrink = true;
    var sv = saved(), same = function (l) { return l.slice().sort().join("|"); };
    if (sv && sv.pack === "utm" && same(sv.names) === same(names)) { resume(sv); return true; }
    st.players.forEach(function (p) { p.on = names.indexOf(p.name) >= 0; });
    names.forEach(function (n) { if (!st.players.some(function (p) { return p.name === n; })) st.players.push({ name: cleanName(n), guest: true, on: true }); });
    start(st.mode); if (!st.playing) return false;
    if (anim) { st.hist[0].parts.unshift({ t: seats(names) + " " }); if (st.mode !== "kung") st.hist[0].parts.length = 1; showCard(0); save(); }   // the first card says who is who
    else if (st.mode !== "kung") next();
    return true;
  }

  /* ---------- entry points ---------- */
  function lekButton(g) {
    var b = el("button", { type: "button", class: "btn btn-small btn-block ff-lek", style: "margin-top:10px", text: T("lek") });
    b.addEventListener("click", function () { open(g && g.id ? { id: g.id, name: g.name || "" } : null); });
    return b;
  }
  function groupItem(g, wrap) {
    if (!g || !g.id || !wrap) return;
    var row = el("div", { class: "ff-gi" });
    var b = el("button", { type: "button", class: "btn btn-small btn-block ff-gbtn" }, [el("span", { class: "ff-gl", text: T("tile") })]);
    b.addEventListener("click", function () { open({ id: g.id, name: g.name || "" }); });
    row.appendChild(b);
    wrap.appendChild(row);
  }

  window.FORFEST = {
    open: open, close: close, lekButton: lekButton,
    _state: function () { return st; }, _pen: function (k) { return pen(k); },   // _pen: test hook (sweepF T-02)
    _guard: function (ms) { GUARD_MS = ms; },   // e2e: draw a whole deck fast
    _pure: { levelOf: levelOf, themeOk: themeOk, parse: parse, cardsOf: cardsOf, pool: pool, prune: prune, pickPen: pickPen },   // unit test (forfest.test.mjs)
    init: function (api) { A = api; },
    groupItem: function (g, wrap) { groupItem(g, wrap); }
  };
})();
