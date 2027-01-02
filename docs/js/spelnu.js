/* PintsNow — "Spela nu" (PN.spelnu, lane games, 1 Jan 2027; ops research/night-1jan/R7-games.md 6.1).
   Why: 7 of our 8 games need 2 or 3 phones with the app, but on a normal evening one person has it open. So ONE large tile with a
   game for ONE phone on the table: the chip "Min kväll" on the map = tap 1, "Kör" = tap 2 = the first card (it was 6 taps).
   Where: the sheet "Min kväll" and the coming sheet "Ikväll" (both call GAMEINVITE.ikvRow, which hands the row "Spel" to tile()),
   and the top of the Spel hub of a group (spel-ui.js renderHub calls hub()). No new button on the map.
   This file is the small part that is always loaded: the list of the one-phone games, pick() (which game stands on the tile: pure,
   tests/unit/onephone.test.mjs) and the tile itself. The shell js/onephone.js and the games js/op-<game>.js are lazy files: they
   load when the sheet with the tile opens. Styles: spelnu.css (after start), onephone.css (with the shell).
   Nothing here talks to the server; the names of the people stay on this phone. No emoji in strings (quality rule). */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {}, A = null, KEY = "olnu.op";
  function en() { return !!(W.I18N && W.I18N.lang === "en"); }
  function L(sv, e) { return en() ? e : sv; }
  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === "text") n.textContent = v; else if (k === "html") n.innerHTML = v; else if (k === "onclick") n.addEventListener("click", v); else n.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }

  /* ---------- the people without names ---------- */
  // nobody types at a table: the animals sit in this order, to the left. The same for every game on one phone (js/onephone.js, js/forfest.js)
  var ANIMALS = [["Räven", "The fox"], ["Ugglan", "The owl"], ["Björnen", "The bear"], ["Grodan", "The frog"], ["Haren", "The hare"], ["Igelkotten", "The hedgehog"], ["Svanen", "The swan"], ["Grisen", "The pig"], ["Ekorren", "The squirrel"], ["Musen", "The mouse"]];
  function animals(n) { return ANIMALS.slice(0, n).map(function (a) { return L(a[0], a[1]); }); }

  /* ---------- the games ---------- */
  // min / max = people, m = minutes (0 = all evening), f = the files of the game (after onephone.js). Förfest has its own screen.
  var GAMES = [
    { id: "imposter", name: L("Imposter", "Imposter"), min: 3, max: 10, m: 5, f: ["party-imposter-words.js", "op-imp.js"], one: L("Alla utom en får samma ord. Vem bluffar?", "Everybody but one gets the same word. Who is bluffing?") },
    { id: "potatis", name: L("Heta potatisen", "Hot potato"), min: 3, max: 10, m: 3, f: ["op-potatis.js"], one: L("Säg ett ord och skicka vidare. Snabbt!", "Say a word and pass it on. Fast!") },
    { id: "tio", name: L("Tio blankt", "Ten flat"), min: 1, max: 10, m: 3, f: ["op-tio.js"], one: L("Stoppa den gömda klockan på 10,00.", "Stop the hidden clock on 10.00.") },
    { id: "tjugan", name: L("Auktionen", "The auction"), min: 2, max: 6, m: 4, f: ["op-tjugan-c.js", "op-tjugan.js"], one: L("Tio låtsaskronor var. Bjud med fingrarna.", "Ten pretend kronor each. Bid with your fingers.") },
    { id: "smyg", name: L("Smygjakten", "The quiet hunt"), min: 3, max: 10, m: 0, f: ["op-smyg.js"], one: L("Hemliga uppdrag mot varandra, hela kvällen.", "Secret missions for each other, all evening.") },
    { id: "forfest", name: L("Förfest", "Pre-party"), min: 2, max: 12, m: 15, f: null, one: L("Läs kortet, gör vad det säger, skicka vidare.", "Read the card, do what it says, pass it on.") }
  ];
  // the room games that the tile may show when 3 friends with the app are at my bar (names as in spel-ui.js)
  var ROOM = { kort: { name: L("Skämskort", "Shame Cards"), n: "3–10" }, quiz: { name: L("Gängkollen", "Gang quiz"), n: "2–16" }, vem: { name: L("Vem i gänget?", "Who in the gang?"), n: "3–16" } };
  function game(id) { return GAMES.filter(function (g) { return g.id === id; })[0] || null; }

  /* ---------- pictures: our own drawings, 96 x 96, colours = the custom properties in spelnu.css ---------- */
  var ART = {
    imposter: '<path d="M14 92c2-17 13-25 34-25s32 8 34 25z" fill="var(--sn-ink)"/><path d="M33 69l15 23 15-23-15 6z" fill="var(--sn-pap)"/><path d="M48 75l-5 6 5 11 5-11z" fill="var(--sn-red)"/><path d="M28 40h40v14c0 13-9 22-20 22S28 67 28 54z" fill="var(--sn-skin)"/>' +
      '<path d="M28 40h40v13c-6 5-13 6-20 6s-14-1-20-6z" fill="var(--sn-ink)" opacity=".82"/><path d="M34 48.500c4-3.500 9-3 11 .5-3 3.500-8 3.500-11-.5zM62 48.500c-4-3.500-9-3-11 .5 3 3.500 8 3.500 11-.5z" fill="var(--sn-pap)"/><circle cx="40.500" cy="48.800" r="1.900" fill="var(--sn-ink)"/>' +
      '<circle cx="55.500" cy="48.800" r="1.900" fill="var(--sn-ink)"/><path d="M42 67c4 2.500 8 2.500 12 0" fill="none" stroke="var(--sn-ink)" stroke-width="2.600" stroke-linecap="round"/><path d="M27 34c1-15 6-25 13-25 4 0 5 3 8 3s4-3 8-3c7 0 12 10 13 25z" fill="var(--sn-ink)"/>' +
      '<path d="M27 27h42l1 9H26z" fill="var(--sn-red)"/><ellipse cx="48" cy="38" rx="36" ry="7" fill="var(--sn-ink)"/>',
    potatis: '<path d="M34 13c-5-4 4-6 0-11M50 10c-5-4 4-6 0-11M66 14c-5-4 4-6 0-11" fill="none" stroke="var(--sn-pap)" stroke-width="3.500" stroke-linecap="round" opacity=".75" transform="translate(0 3)"/><g transform="translate(0 7)"><path d="M25 24C36 9 62 8 74 22c13 15 14 40 2 54-12 15-41 16-55 3C8 66 13 39 25 24z" fill="var(--sn-skin)"/>' +
      '<path d="M79 29.400C87 44.200 86.200 64.100 76 76 64 91 35 92 21 79c-2.600-2.600-4.500-5.800-5.700-9.300C30 80 54 80 66 69c11-10 15-25 13-39.600z" fill="var(--sn-skin2)"/><ellipse cx="38" cy="24" rx="10" ry="5" transform="rotate(-24 38 24)" fill="var(--sn-pap)" opacity=".5"/>' +
      '<ellipse cx="62" cy="21" rx="3.500" ry="2" fill="var(--sn-skin2)"/><ellipse cx="24" cy="60" rx="3" ry="2" fill="var(--sn-skin2)"/><ellipse cx="38" cy="45" rx="8" ry="9.500" fill="var(--sn-pap)"/><ellipse cx="60" cy="45" rx="8" ry="9.500" fill="var(--sn-pap)"/><circle cx="40" cy="47" r="4" fill="var(--sn-ink)"/>' +
      '<circle cx="58" cy="47" r="4" fill="var(--sn-ink)"/><path d="M29 33l12-3M69 33l-12-3" stroke="var(--sn-ink)" stroke-width="3" stroke-linecap="round"/><ellipse cx="49" cy="66" rx="8" ry="6.500" fill="var(--sn-ink)"/><path d="M43.500 69c3-3 8-3 11 0-2.500 4-8.500 4-11 0z" fill="var(--sn-red)"/>' +
      '<path d="M81 36c4 6 5 8 5 10a5 5 0 01-10 0c0-2 1-4 5-10z" fill="var(--sn-drop)"/></g>',
    tio: '<path d="M73 29l8-8" stroke="var(--sn-steel2)" stroke-width="7"/><path d="M76 16l10 10" stroke="var(--sn-steel)" stroke-width="7" stroke-linecap="round"/><rect x="42" y="6" width="12" height="13" rx="2" fill="var(--sn-steel2)"/><rect x="37" y="3" width="22" height="8" rx="4" fill="var(--sn-steel)"/>' +
      '<circle cx="48" cy="55" r="38" fill="var(--sn-steel)"/><circle cx="48" cy="55" r="30" fill="var(--sn-pap)"/><path d="M48 25a30 30 0 0125.980 45L48 55z" fill="var(--sn-red)"/><path d="M48 29v5M48 76v5M74 55h-5M27 55h-5" stroke="var(--sn-ink)" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M48 55l22 12.700" stroke="var(--sn-ink)" stroke-width="5" stroke-linecap="round"/><circle cx="48" cy="55" r="5" fill="var(--sn-ink)"/>',
    tjugan: '<g transform="rotate(-10 48 50)"><rect x="6" y="28" width="84" height="46" rx="6" fill="var(--sn-bill2)"/><rect x="6" y="24" width="84" height="46" rx="6" fill="var(--sn-bill)"/><rect x="12" y="30" width="72" height="34" rx="3" fill="none" stroke="var(--sn-bill2)" stroke-width="2.500"/><circle cx="48" cy="47" r="15" fill="var(--sn-pap)"/>' +
      '<text x="48" y="54.500" font-size="20" text-anchor="middle" fill="var(--sn-ink)" style="font-family:var(--ds-stencil)">10</text><circle cx="21" cy="47" r="3.500" fill="var(--sn-bill2)"/><circle cx="75" cy="47" r="3.500" fill="var(--sn-bill2)"/></g><circle cx="74" cy="76" r="16" fill="var(--sn-gold2)"/>' +
      '<circle cx="74" cy="73" r="16" fill="var(--sn-gold)"/><circle cx="74" cy="73" r="11" fill="none" stroke="var(--sn-gold2)" stroke-width="2.500"/><path d="M70 66v14M71 74l6-7M72 73l6 7" stroke="var(--sn-ink)" stroke-width="3" stroke-linecap="round" fill="none"/>',
    smyg: '<path d="M48 7c20 0 33 13 33 31 0 11-5 19-12 24l8 29H19l8-29c-7-5-12-13-12-24C15 20 28 7 48 7z" fill="var(--sn-gold2)"/><path d="M48 3c20 0 33 13 33 31 0 11-5 19-12 24l8 29H19l8-29c-7-5-12-13-12-24C15 16 28 3 48 3z" fill="var(--sn-gold)"/>' +
      '<path d="M48 14c13 0 22 8 22 20 0 9-5 16-12 19l6 25H32l6-25c-7-3-12-10-12-19 0-12 9-20 22-20z" fill="var(--sn-ink)"/><path d="M29 35c9-11 29-11 38 0-9 11-29 11-38 0z" fill="var(--sn-pap)"/><circle cx="50" cy="35" r="7.500" fill="var(--sn-bill2)"/><circle cx="50" cy="35" r="3.800" fill="var(--sn-ink)"/><circle cx="52.500" cy="32.500" r="1.600" fill="var(--sn-pap)"/>',
    forfest: '<path d="M30 30h36l-5 58H35z" fill="var(--sn-pap)" opacity=".35"/><path d="M32.500 50h31L60.500 86h-25z" fill="var(--sn-gold)"/><path d="M30 30h36l-5 58H35z" fill="none" stroke="var(--sn-pap)" stroke-width="4" stroke-linejoin="round"/><path d="M52 50L64 8l12-4" fill="none" stroke="var(--sn-red)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="44" cy="64" r="3" fill="var(--sn-pap)"/><circle cx="53" cy="73" r="2.400" fill="var(--sn-pap)"/><path d="M14 22l6 6M10 42h8M82 30l-5 5M88 52h-8M22 8l3 7" stroke="var(--sn-gold)" stroke-width="4.500" stroke-linecap="round"/>'
  };
  function pic(id, cls) { return el("span", { class: "sn-pic" + (cls ? " " + cls : ""), "aria-hidden": "true", "data-sn": id, html: ART[id] ? '<svg viewBox="0 0 96 96">' + ART[id] + "</svg>" : "" }); }

  /* ---------- what this phone knows: the evening, the bar, friends here ---------- */
  function night(t) { return new Date((t || Date.now()) - 6 * 3600e3).toDateString(); }   // one evening ends at 06:00
  function mem() { var m = lsGet(KEY, {}) || {}, ok = m.night === night(); return { table: ok ? m.table || null : null, games: ok ? m.games || {} : {}, last: m.last || {} }; }
  // how many we are tonight: every game on one phone uses the same number (the key of js/onephone.js)
  function setTable(n) { var m = lsGet(KEY, {}) || {}; if (m.night !== night()) m = { night: night(), last: m.last, rec: m.rec, cards: m.cards }; m.table = { n: n, names: null }; try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {} }
  function canon(id) { try { return W.BARS && W.BARS.canonId ? String(W.BARS.canonId(String(id))) : String(id); } catch (e) { return String(id); } }
  // {bar: id or null, names: [friends with a check-in at the same bar, under 4 h old]}
  function here() {
    var l = []; try { l = (A && A.checkins && A.checkins()) || []; } catch (e) {}
    var young = function (c) { var t = Date.parse(c.created_at || ""); return !t || Date.now() - t < 4 * 3600e3; };
    var me = l.filter(function (c) { return c && c.is_mine && c.bar_id && young(c); })[0], names = []; if (!me) return { bar: null, names: names };
    l.forEach(function (c) { var n = c && !c.is_mine && c.is_friend && c.bar_id && young(c) && canon(c.bar_id) === canon(me.bar_id) ? String(c.name || "").trim() : ""; if (n && names.indexOf(n) < 0) names.push(n); });
    return { bar: canon(me.bar_id), names: names };
  }

  // my friends who are out tonight, my own bar first (I see them on the map anyway): the names that one tap puts into a game
  function mates() {
    var n = here().names, add = function (x) { var s = x && x.is_friend && !x.is_mine ? String(x.name || "").trim() : ""; if (s && n.indexOf(s) < 0) n.push(s); };
    try { ((A && A.checkins && A.checkins()) || []).concat((A && A.beers && A.beers()) || []).forEach(add); } catch (e) {}
    return n;
  }

  /* ---------- which game stands on the tile (pure) ---------- */
  function oldest(ids, last) { return ids.slice().sort(function (a, b) { return ((last || {})[a] || 0) - ((last || {})[b] || 0) || ids.indexOf(a) - ids.indexOf(b); })[0]; }
  // c = {h: hour 0-23, net, lobby: a live lobby of my group, resume: id of an open one-phone game, here: friends with the app at my bar,
  //      bar: I am at a bar, names: people of this evening that the phone knows, last: {id: ms when it was played here}}
  // → {k: "join"} · {k: "resume", id} · null (01-05: no push to play, only the list) · {k: "room", id} · {k: "one", id}
  function pick(c) {
    if (c.net && c.lobby) return { k: "join" };
    if (c.resume) return { k: "resume", id: c.resume };
    if (c.h >= 1 && c.h < 5) return null;
    if (c.net && c.here >= 3) return { k: "room", id: oldest(["kort", "quiz", "vem"], c.last) };
    if (c.bar) return { k: "one", id: oldest(["potatis", "imposter", "tio", "tjugan"], c.last) };
    return { k: "one", id: oldest((c.names >= 2 && c.h < 23 ? ["forfest"] : []).concat(["tjugan", "imposter", "potatis", "tio"]), c.last) };
  }
  // an open game: the phone left it in the middle of a round, under 3 hours ago (Smygjakten runs all evening: it has its own line)
  function openGame(m) {
    var ids = Object.keys(m.games).filter(function (id) { return id !== "smyg" && game(id) && m.games[id] && m.games[id].s && m.games[id].mid && Date.now() - (m.games[id].at || 0) < 3 * 3600e3; });
    return ids.sort(function (a, b) { return (m.games[b].at || 0) - (m.games[a].at || 0); })[0] || null;
  }
  function ctx(lobby) {
    var m = mem(), h = here(), t = m.table && m.table.names ? m.table.names.length : 0;
    return { h: new Date().getHours(), net: navigator.onLine !== false, lobby: lobby || null, resume: openGame(m), here: h.names.length, bar: !!h.bar, names: t || (h.names.length ? h.names.length + 1 : 0), last: m.last };
  }

  /* ---------- files ---------- */
  var THERE = { "gameshell.js": "gameshell", "onephone.js": "onephone", "party-imposter-words.js": "impWords" };   // may be loaded already by the other games
  function need(files) {
    files = files.filter(function (f) { return !(THERE[f] && PN[THERE[f]]); });
    if (!files.length) return Promise.resolve();
    if (PN.need) return PN.need(files);
    return Promise.all(files.map(function (f) {   // today's app has no PN.need yet: the x-lazy tag gives the stamped address
      var n = document.querySelector('script[type="text/x-lazy"][src*="/' + f + '"]'), src = n ? n.getAttribute("src") : "./js/" + f;
      if (document.querySelector('script[data-snl="' + f + '"]')) return null;
      return PN.load(src).then(function () { var s = document.querySelector('script[src="' + src + '"]:not([type])'); if (s) s.setAttribute("data-snl", f); });
    }));
  }
  var got = {};
  function load(id) {
    var g = game(id); if (!g || !g.f) return Promise.resolve();
    return got[id] || (got[id] = need(["gameshell.js"]).then(function () { return need(["onephone.js"]); }).then(function () { return need(g.f); }).then(function () {}, function (e) { got[id] = null; throw e; }));
  }

  /* ---------- play ---------- */
  function say(m) { try { if (A && A.toast) A.toast(m, { err: true, id: "spelnu", ms: 6000, mine: true }); } catch (e) {} }
  // o = {g: group, resume: bool, settle: fn(cb)}. settle closes what lies under the game (sheet, hub) and calls back when the
  // browser history is quiet; the game is on the screen before that, so nobody sees the map in between.
  function play(id, o) {
    o = o || {};
    var settle = o.settle || function (cb) { if (W.OLNU_AFTER_SHEET) W.OLNU_AFTER_SHEET(cb, "spel"); else cb(); };
    if (id === "forfest") {   // the names of the evening = a card at once. Else the number (asked one time in an evening) and the animals, as in the other games. Never the old form with a grey button
      var nm = known(), t = mem().table, fo = nm.length >= 2 ? { now: nm } : t && t.n >= 2 ? { now: animals(t.n), animals: true } : { ask: true };
      settle(function () { if (W.FORFEST) W.FORFEST.open(o.g || null, fo); }); return Promise.resolve();
    }
    return load(id).then(function () { PN.onephone.open(id, { api: A, g: o.g || null, resume: !!o.resume, settle: settle }); },
      function () { say(L("Spelet kunde inte laddas. Öppna appen med nät en gång, sen fungerar det utan.", "Could not load the game. Open the app online once, then it works offline.")); });
  }
  function myName() { try { return String((A && A.getName && A.getName()) || "").trim(); } catch (e) { return ""; } }
  // the people at this table, if the phone knows them: the names of this evening, else my friends at my bar + me
  function known() { var t = mem().table, h = here().names, me = myName(); return t && t.names ? t.names.slice() : h.length ? (me ? [me] : []).concat(h) : []; }
  // a room game needs the other phones, and it sends an invitation to the whole group. So one group = straight into the game; more
  // groups = the hub, and the person chooses the group there: never an invitation to the wrong group by one tap. No id = the hub ("Fler spel").
  function playRoom(id) {
    var go = function (l) { if (!W.SPEL) return; if (id && l.length === 1) W.SPEL.play({ id: l[0].id, name: l[0].name }, id); else W.SPEL.open(l[0] ? { id: l[0].id, name: l[0].name } : null, { groups: l }); };
    var run = function () { Promise.resolve(A.rpc("my_groups", {})).then(function (r) {
      var l = r && !r.error ? (A.parseData ? A.parseData(r.data) : r.data) : null;
      go((Array.isArray(l) ? l : []).filter(function (g) { return g && g.id && !g.dm && !g.is_dm && !g.hidden; }).map(function (g) { return { id: g.id, name: g.name || "", out: g.active_count | 0 }; }).sort(function (x, y) { return y.out - x.out; }));
    }, function () { go([]); }); };
    if (W.OLNU_AFTER_SHEET) W.OLNU_AFTER_SHEET(run, "spel"); else run();
  }

  /* ---------- the tile ---------- */
  function meta(g) { return (g.min < 2 ? "1–" + g.max : g.min + "–" + g.max) + L(" personer", " people") + " · " + (g.m ? g.m + " min" : L("hela kvällen", "all evening")); }
  // "Spela nu med Lisa och Oskar": my friends who are checked in at the same bar (I see them on the map anyway); pure
  function title(names) { return names && names.length ? L("Spela nu med ", "Play now with ") + list(names, 2) : L("Spela nu", "Play now"); }
  // "Lisa", "Lisa och Oskar", "Lisa, Oskar och Ida"; more than max people: "Lisa, Oskar och 2 till"
  function list(names, max) {
    var n = names.map(function (x) { return String(x).slice(0, 14); }), over = n.length - max;
    if (over > 0) n = n.slice(0, max).concat([over + L(" till", " more")]);
    return n.length < 2 ? n[0] || "" : n.slice(0, -1).join(", ") + L(" och ", " and ") + n[n.length - 1];
  }
  function heading(t, sub) { return el("div", { class: "sn-h", role: "heading", "aria-level": "3" }, [el("b", { text: t }), sub ? el("span", { text: sub }) : null]); }
  function tileBtn(p, o) {
    var g = game(p.id), rm = ROOM[p.id], res = p.k === "resume", room = p.k === "room";
    var b = el("button", { type: "button", class: "sn-tile", "data-g": p.id, "data-k": p.k }, [pic(p.id),
      el("span", { class: "sn-tx" }, [el("b", { text: room ? rm.name : g.name }), el("span", { class: "sn-one", text: res ? L("Spelet väntar där ni slutade.", "The game waits where you stopped.") : room ? L("Alla svarar på sin egen telefon.", "Everybody answers on their own phone.") : g.one }),
        el("small", { text: room ? rm.n + L(" personer · allas telefoner", " people · everybody's phone") : meta(g) })]),
      el("span", { class: "sn-go", text: res ? L("Fortsätt", "Continue") : L("Kör", "Go") })]);
    b.addEventListener("click", function () {
      if (b.disabled) return; b.disabled = true;
      var go = b.querySelector(".sn-go"), was = go.textContent, t = setTimeout(function () { go.textContent = L("Laddar", "Loading"); }, 300), done = function () { clearTimeout(t); go.textContent = was; b.disabled = false; };   // a slow network: the button says so
      if (room) { playRoom(p.id); setTimeout(done, 1500); } else play(p.id, { resume: res, g: o && o.g, settle: o && o.settle }).then(done, done);
    });
    return b;
  }
  function chip(g, o) {
    var one = function () { play(g.id, { g: o && o.g, settle: o && o.settle }); }, w = o && o.ways && o.ways[g.id];   // ways: this game has a second way to play (Imposter: everybody's phone), the hub asks which one
    return el("button", { type: "button", class: "sn-chip", "data-g": g.id, onclick: function () { if (w) w(one); else one(); } }, [pic(g.id), el("span", { text: g.name })]);
  }
  // Smygjakten runs beside the evening: one line with the score, one tap back in
  function hunt(o) {
    var x = mem().games.smyg; if (!x || !x.s || !x.s.on) return null;
    var pts = (x.s.names || []).map(function (n, i) { return [n, (x.s.pts || [])[i] | 0]; }).sort(function (a, b) { return b[1] - a[1]; }).filter(function (q) { return q[1] > 0; }).slice(0, 2);
    return el("button", { type: "button", class: "sn-hunt", "data-g": "smyg", onclick: function () { play("smyg", { resume: true, g: o && o.g, settle: o && o.settle }); } }, [pic("smyg"),
      el("span", { class: "sn-tx" }, [el("b", { text: L("Smygjakten pågår", "The quiet hunt is on") }), el("small", { text: pts.length ? pts.map(function (q) { return q[0] + " " + q[1]; }).join(" · ") : L("I din telefon. Ingen har lyckats än.", "On your phone. Nobody has scored yet.") })]), el("span", { class: "sn-chev", "aria-hidden": "true" })]);
  }
  function box(p, o) {
    var kids = [o && o.hub ? heading(L("En telefon räcker", "One phone is enough")) : heading(title(here().names), p && p.k === "room" ? "" : L("En telefon räcker", "One phone is enough")), hunt(o), p ? tileBtn(p, o) : null];
    // the hub shows them all. The sheet "Min kväll" is about my evening: one game and one quiet button (reader games-a: six loud games stood over my numbers)
    if (o && o.hub) kids.push(el("div", { class: "sn-chips", role: "group", "aria-label": L("Fler spel på en telefon", "More games on one phone") },
      GAMES.filter(function (g) { return (!p || g.id !== p.id) && !(o.noff && g.id === "forfest"); }).map(function (g) { return chip(g, o); })));
    else kids.push(el("button", { type: "button", class: "btn sn-more", "data-gi-spel": "1", text: p ? L("Fler spel", "More games") : L("Alla spel", "All games"), onclick: function () { playRoom(); } }));
    return el("section", { class: "sn-box", "aria-label": L("Spela nu", "Play now") }, kids);
  }
  // hook 1 (gameinvite.js ikvRow): r = the row "Spel" of the sheet, live = an open lobby of my group. Right after the sheet is built
  // (a microtask, before the first paint) the box takes its place. Safety rows stay on top.
  function tile(r, live) {
    if (!r || !r.setAttribute) return r;
    Promise.resolve().then(function () {
      var list = r.parentNode; if (!list || !list.parentNode) return;
      var p = pick(ctx(live)), b = box(p && p.k !== "join" ? p : null), rest = list.cloneNode(false), n = r, nx;
      while (n) { nx = n.nextSibling; rest.appendChild(n); n = nx; }
      list.parentNode.insertBefore(b, list.nextSibling); list.parentNode.insertBefore(rest, b.nextSibling);
      if (live) { list.parentNode.insertBefore(r, b); r.classList.add("sn-live"); } else r.remove();   // a friend waits in a lobby: that row stands first. Else "Fler spel" is the door (the old row opened the list of my groups, not games)
      if (!list.firstChild) list.remove();
      if (!rest.firstChild) rest.remove();
      var sec = b.closest(".ds-section"), h = sec && sec.querySelector(".ds-section-h"); if (h) { h.textContent = title(here().names); b.classList.add("sn-noh"); }
      if (p && p.id) load(p.id)["catch"](function () {});
    });
    return r;
  }
  // hook 2 (spel-ui.js renderHub): the same box on top of the game list of a group, before the games that need all phones
  function hub(body, list, g, close, ways) {
    var o = { g: g, hub: true, noff: true, ways: ways || null, settle: function (cb) { if (close) close(); setTimeout(cb, 450); } }, p = pick(Object.assign(ctx(null), { here: 0, h: 20, names: 0 }));
    if (p && p.k === "one" && ways && ways[p.id]) p = { k: "one", id: oldest(["tjugan", "potatis", "tio"], mem().last) };   // the tile starts at once; Imposter asks "one phone or all?", so it stays a chip
    var b = box(p, o); b.classList.add("sn-hub");
    body.insertBefore(b, list);
    if (p && p.id) load(p.id)["catch"](function () {});
    return b;
  }

  var api = { GAMES: GAMES, ANIMALS: ANIMALS, animals: animals, setTable: setTable, game: game, pick: pick, title: title, list: list, oldest: oldest, night: night, here: here, mates: mates, known: known, pic: pic, tile: tile, hub: hub, play: play, load: load, need: need, init: function (a) { A = a; } };
  W.SPELNU = api; PN.spelnu = api;
  if (PN.mod) PN.mod("SPELNU");
})();
