/* PintsNow — ONE PHONE (PN.onephone, lazy, lane games, 1 Jan 2027; ops research/night-1jan/R7-games.md 6.0): the shared shell for the
   games on ONE phone that goes round the table. No account, no network, no server; no name leaves the phone.
   js/spelnu.js (the tile "Spela nu") loads this file, gameshell.js (look, sound, haptics) and the file of the game, then open(id).
   A game file (js/op-<game>.js) calls PN.onephone.reg(id, make, pure): make(K) → {start(o), resume(s), hide(), how: [lines]}.
   K = the kit below. Rules for all games:
     - a game keeps its whole state in K.s (plain JSON) and calls K.save(): a locked phone, a reload or a phone call loses nothing.
       Everything is gone at 06:00 (one evening), only K.rec (records) and the card memory stay.
     - the table (how many, names) is asked once an evening and used by every game. No names? Then animals, in the order round the table.
     - a secret card has a SEAL. The first look breaks it for all to see, so the next person knows if somebody has looked (hold()).
     - big text (48-56 px, fit()) that 4 people read at 1 m; buttons 64 px in the lower half; no button under the thumb while the phone moves.
     - back (Android, Escape, ‹): a running round asks, else the game closes. The state is kept, the tile says "Fortsätt".
     - nobody is told to drink, in any game. Store build: no confetti. Reduced motion: nothing moves; the waits stay (they are the game).
   Pure parts for tests: gen, drawCard, ANIMALS. No emoji in strings: pictures = CSS data-gi (gameshell.css, onephone.css). */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {}, KEY = "olnu.op", GUARD = 350;
  var A = null, root = null, st = null, nav = null, defs = {}, made = {}, timers = [];
  function S() { return PN.gameshell; }
  function en() { return !!(W.I18N && W.I18N.lang === "en"); }
  function L(sv, e) { return en() && e != null ? e : sv; }
  function F(s) { var a = arguments; return String(s).replace(/\{(\d)\}/g, function (m, i) { var v = a[+i + 1]; return v == null ? "" : v; }); }
  function tx(p) { return Array.isArray(p) ? L(p[0], p[1]) : String(p == null ? "" : p); }   // a card = ["svenska", "english"] or a text
  function el(tag, attrs, kids) { return S().el(tag, attrs, kids); }
  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  /* ---------- pure parts ---------- */
  var ANIMALS = PN.spelnu.ANIMALS;
  // whose: Lisas, Räven → Rävens, Nils → Nils (Swedish: no extra s after s, x, z)
  function gen(name) { var n = String(name || ""); return en() ? n + "'s" : /[sxz]$/i.test(n) ? n : n + "s"; }
  // one card that this phone has not seen; when all are seen: one of the third that was seen longest ago. seen = {id: ms}
  function drawCard(ids, seen, rnd) {
    var fresh = ids.filter(function (id) { return !seen[id]; }), r = (rnd || Math.random)();
    if (fresh.length) return fresh[Math.floor(r * fresh.length)];
    var old = ids.slice().sort(function (a, b) { return seen[a] - seen[b]; }).slice(0, Math.max(1, Math.ceil(ids.length / 3)));
    return old[Math.floor(r * old.length)];
  }
  function shuffle(a, rnd) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor((rnd || Math.random)() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* ---------- the memory of this phone ---------- */
  function night() { return PN.spelnu.night(); }
  function mem() {
    var m = lsGet(KEY, {}) || {};
    if (m.night !== night()) m = { night: night(), last: m.last, rec: m.rec, cards: m.cards };
    m.games = m.games || {}; m.last = m.last || {}; m.rec = m.rec || {}; m.cards = m.cards || {};
    return m;
  }
  function put(fn) { var m = mem(); fn(m); lsSet(KEY, m); }
  function save() { if (st) put(function (m) { var o = m.games[st.id]; if (st.s) m.games[st.id] = { at: Date.now(), s: st.s, mid: !!(o && o.mid) }; else delete m.games[st.id]; }); }
  // mid = the phone stands in the middle of a round: only then the tile in the sheet says "Fortsätt"
  function midway(v) { put(function (m) { var o = m.games[st.id]; if (o && o.mid !== v) o.mid = v; }); }
  function drop() { if (!st) return; st.s = null; save(); }
  function card(deck, ids) {   // the next card of a deck; the phone remembers what it has shown
    var id = drawCard(ids, mem().cards[deck] || {});
    put(function (m) { var c = m.cards[deck] || (m.cards[deck] = {}); c[id] = Date.now(); });
    return id;
  }
  function log(n, x) { try { if (W.PNLOG && W.PNLOG.event) W.PNLOG.event(n, x); } catch (e) {} }   // never a name

  /* ---------- feel + sound (off until the switch "Ljud" is on; the same switch as in the app settings) ---------- */
  function buzz(p) { try { if (W.FX && W.FX.vibrate) W.FX.vibrate(p); else if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
  function loud() { var s = S(); return !!(s && s.sound && s.sound.on()); }
  function audio() { try { return loud() && W.FX && W.FX.unlock ? W.FX.unlock() : null; } catch (e) { return null; } }
  // notes = [[Hz, start s, length s, loudness 0-1, wave, Hz at the end]]
  function tone(notes) {
    var c = audio(); if (!c) return;
    try {
      notes.forEach(function (n) {
        var o = c.createOscillator(), g = c.createGain(), t = c.currentTime + 0.01 + (n[1] || 0), d = n[2] || 0.1;
        o.type = n[4] || "triangle"; o.frequency.setValueAtTime(n[0], t); if (n[5]) o.frequency.exponentialRampToValueAtTime(n[5], t + d);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime((n[3] || 0.5) * 0.4, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + 0.03);
      });
    } catch (e) {}
  }
  // a wet noise (the potato turns to mash): filtered noise that falls from f0 to f1
  function splat(f0, f1, dur) {
    var c = audio(); if (!c) return;
    try {
      var n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + 0.01;
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      q.type = "lowpass"; q.Q.value = 6; q.frequency.setValueAtTime(f0, t); q.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.buffer = b; s.connect(q); q.connect(g); g.connect(c.destination); s.start(t);
    } catch (e) {}
  }

  /* ---------- timers: all of them stop at the next screen ---------- */
  function after(ms, fn) { var t = setTimeout(function () { if (st) fn(); }, ms); timers.push([0, t]); return t; }
  function every(ms, fn) { var t = setInterval(function () { if (st) fn(); }, ms); timers.push([1, t]); return t; }
  function still() { timers.forEach(function (x) { if (x[0]) clearInterval(x[1]); else clearTimeout(x[1]); }); timers = []; }

  /* ---------- the overlay ---------- */
  var cssP = null;
  function css() {
    if (cssP) return cssP;
    var n = document.querySelector('link[rel="x-lazy-css"][href*="onephone.css"]'), href = n ? n.getAttribute("href") : "./onephone.css", l = document.createElement("link");
    cssP = new Promise(function (ok) { l.onload = ok; l.onerror = ok; setTimeout(ok, 1500); });
    l.rel = "stylesheet"; l.href = href;
    var ds = document.querySelector('link[rel="stylesheet"][href*="ds.css"]');   // ds.css stays last (js/ds.js moves it)
    if (ds && ds.parentNode) ds.parentNode.insertBefore(l, ds); else document.head.appendChild(l);
    return cssP;
  }
  function ensureRoot() {
    if (root && document.body.contains(root)) return root;
    root = el("div", { id: "op", class: "op", role: "dialog", "aria-modal": "true", hidden: true, tabindex: "-1" });
    document.body.appendChild(root);
    root.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); onBack(); } });
    return root;
  }
  // R7: passing a phone fast looks like a shake. The app's shake gesture (the beer glass, js/delight.js) must sleep while a game is open.
  function noShake(e) { e.stopImmediatePropagation(); }
  // our step in the back stack: sheetnav.js layer() owns the history in the next release; today's app has no layer yet, so there the
  // game makes its own step like js/forfest.js does
  var back = false, again = false, late = false;   // back = our own history.back() is on its way; a game that opens in that moment waits for it
  function pushNav() {
    if (nav || !st) return;
    if (back) { again = true; return; }
    if (W.SHEETNAV && W.SHEETNAV.layer) { nav = W.SHEETNAV.layer(onBack, "onephone"); return; }
    var H = W.history, id = Date.now() + "-" + Math.random(); try { H.pushState({ op: id }, ""); nav = { own: id }; } catch (e) {}   // id: a page that reloads in a game leaves an old step behind, and Back must not stop at that one
  }
  function gone() { if (late) { late = false; if (!st && root) root.hidden = true; } }
  function landed() { back = false; gone(); if (again) { again = false; pushNav(); } }
  W.addEventListener("popstate", function () {
    if (back) { landed(); return; }
    if (!nav || !nav.own) return;
    var H = W.history; if (H.state && H.state.op === nav.own) return;
    nav = null;
    if (st && onBack()) pushNav();
  });
  function popNav() {
    var n = nav; nav = null; if (!n) return;
    if (n.done) { n.done(); return; }
    var H = W.history; try { if (H.state && H.state.op === n.own) { back = true; H.back(); setTimeout(function () { if (back) landed(); }, 1000); } } catch (e) { back = false; }
  }
  // true = stay open
  function onBack() {
    if (!st || !root) return false;
    var p = root.querySelector(".op-ask"); if (p) { p.remove(); return true; }
    if (st.cancel) { st.cancel(); return true; }   // a side screen (Ändra spelare, Glömt ordet): one step back, not out of the game
    if (st.busy) { ask({ title: L("Lämna spelet?", "Leave the game?"), text: L("Spelet sparas. Tryck på Fortsätt under Spela nu när ni vill tillbaka.", "The game is saved. Tap Continue under Play now to come back."), yes: L("Stanna kvar", "Stay"), no: L("Lämna", "Leave"), onNo: close }); return true; }
    close(); return false;
  }
  function open(id, o) {
    o = o || {}; if (o.api) A = o.api;
    if (!defs[id]) return false;
    S().css(); ensureRoot(); hush();
    st = { id: id, g: o.g || null, s: null, busy: false, t0: 0, at: Date.now() };
    var go = function () {
      if (!st || st.id !== id) return;
      root.hidden = false; document.documentElement.classList.add("op-on"); W.addEventListener("devicemotion", noShake, true);
      if (PN.wakelock) PN.wakelock.on("onephone", { note: true });
      // the same people, under 3 hours ago: the score goes on. In the middle of a round = the same screen; after a round = a new round.
      var sv = mem().games[id], g = game(), t = table();
      if (sv && sv.s && (sv.s.on || Date.now() - sv.at < 3 * 3600e3 && (sv.mid || !t || !sv.s.n || t.n === sv.s.n))) { st.s = sv.s; log("op.back", { g: id }); if (!sv.mid && g.again) g.again(); else g.resume(st.s); } else g.start(o);
      try { root.focus({ preventScroll: true }); } catch (e) {}
      if (!nav) { if (o.settle) o.settle(pushNav); else pushNav(); }
    };
    css().then(go);
    return true;
  }
  function hush() { still(); if (st && made[st.id] && made[st.id].hide) try { made[st.id].hide(); } catch (e) {} }
  function close() {
    if (!st) return;
    hush(); popNav(); st = null;
    if (PN.wakelock) PN.wakelock.off("onephone");
    W.removeEventListener("devicemotion", noShake, true);
    document.documentElement.classList.remove("op-on");
    // hidden = the app opens the sheet again that the game came from (pnds.js watchOverlay: back is ONE step). So: only when our own step
    // back has landed, and not when another game opens in the same moment
    if (root) { root.innerHTML = ""; root.className = "op op-gone"; late = true; if (!back) setTimeout(gone, 0); }
  }
  function game(id) { id = id || st.id; return made[id] || (made[id] = defs[id].make(K)); }
  document.addEventListener("visibilitychange", function () {
    if (!st) return;
    if (document.visibilityState !== "visible") { if (secret) secret(); var g = made[st.id]; if (g && g.hide) g.hide(); }
  });
  W.addEventListener("resize", function () { if (st) fit(); });

  /* ---------- one screen ---------- */
  // o = {cls, title, sub, bare: no top bar, busy: a running round (back asks), cancel: fn = back goes there, main: [nodes], foot: [nodes], chip: false = no people chip}
  function screen(o) {
    still(); secret = null;
    st.cancel = o.cancel || null; st.busy = !!o.busy; st.t0 = Date.now(); if (!st.cancel) midway(st.busy);
    root.className = "op op-" + st.id + (o.cls ? " " + o.cls : "");
    root.setAttribute("aria-label", o.title || PN.spelnu.game(st.id).name);
    root.innerHTML = "";
    if (!o.bare) root.appendChild(topBar(o));
    var main = el("div", { class: "op-main" }, o.main), foot = o.foot && o.foot.length ? el("div", { class: "op-foot" }, o.foot) : null;
    root.appendChild(main); if (foot) root.appendChild(foot);
    S().icons(root); fit();
    try { if (!root.contains(document.activeElement)) root.focus({ preventScroll: true }); } catch (e) {}   // Escape and a screen reader stay in the game
    return main;
  }
  function topBar(o) {
    var g = PN.spelnu.game(st.id), t = mem().table, me = game();
    var menu = [me.how ? { text: L("Så spelar ni", "How to play"), gi: "scroll", onClick: function () { how(); } } : null,
      me.who ? { text: L("Ändra spelare", "Change players"), gi: "people", cls: "op-mi-who", onClick: function () { me.who(); } } : null,
      { text: loud() ? L("Stäng av ljudet", "Sound off") : L("Sätt på ljudet", "Sound on"), gi: loud() ? "mute" : "sound", onClick: function () { S().sound.set(!loud()); if (loud()) tone([[880, 0, 0.08], [1320, 0.1, 0.12]]); } },
      o.busy || st.s ? { text: L("Börja om", "Start again"), gi: "again", cls: "op-mi-re", onClick: restart } : null,
      { text: L("Byt spel", "Another game"), gi: "cards", cls: "op-mi-sw", onClick: function () { others(); } }];
    var bar = S().topBar({ title: o.title || g.name, sub: o.sub || "", onBack: onBack, backLabel: L("Tillbaka", "Back"),
      chip: o.chip === false || !t ? null : { text: F(L("{0} spelare", "{0} players"), t.n) }, menu: menu, cls: { bar: "op-top", back: "op-back", menuBtn: "op-mb" } }), b = bar.querySelector(".gs-top-t b");
    b.setAttribute("data-fit", "18,16,14,13"); b.setAttribute("data-lines", "1");   // "Midsommarbordet" beside "4 spelare": smaller letters, never "Midsommarbo…" (fit)
    return bar;
  }
  function restart() {
    ask({ title: L("Börja om?", "Start again?"), text: L("Ställningen nollställs.", "The score goes back to zero."), yes: L("Spela vidare", "Keep playing"), no: L("Börja om", "Start again"), onNo: function () { drop(); game().start({}); } });
  }
  // text as big as the box allows: data-fit = "56,48,40,34" (px): the largest that fits in width and data-lines. Is the screen still too
  // high (a small phone, eight people, a long name)? Then the largest texts go down one step at a time. Last: the class op-tight (closer
  // together, no upside-down copy), and the same again. So no game screen scrolls and no button is cut (games-pw.js "small").
  function fit() {
    if (!root || root.hidden) return;
    root.classList.remove("op-tight"); root.classList.add("op-meas");   // op-meas: a text that is sliding in must not count as too low
    if (!fitAll()) { root.classList.add("op-tight"); fitAll(); }
    root.classList.remove("op-meas");
  }
  function fitAll() {
    var m = root.querySelector(".op-main"), l = Array.prototype.map.call(root.querySelectorAll("[data-fit]"), function (n) {
      var x = { n: n, s: n.getAttribute("data-fit").split(",").map(Number), i: 0 }, lines = +n.getAttribute("data-lines") || 3;
      for (;; x.i++) {
        n.style.fontSize = x.s[x.i] + "px";
        if (x.i >= x.s.length - 1 || n.scrollWidth <= n.clientWidth + 1 && n.scrollHeight <= Math.ceil((lines * 1.14 + 0.2) * x.s[x.i]) + 2) return x;
      }
    });
    while (m && m.scrollHeight > m.clientHeight + 1) {
      var can = l.filter(function (x) { return x.i < x.s.length - 1; }), top = Math.max.apply(null, can.map(function (x) { return x.s[x.i]; }).concat([0]));
      if (!can.length) return false;
      can.forEach(function (x) { if (x.s[x.i] === top) { x.i++; x.n.style.fontSize = x.s[x.i] + "px"; } });
    }
    return true;
  }
  function big(text, o) { o = o || {}; return el(o.tag || "h1", { class: "op-big" + (o.cls ? " " + o.cls : ""), "data-fit": o.fit || "56,50,44,38,34,30", "data-lines": String(o.lines || 3), text: text }); }
  // the phone lies on the table: the text stands twice, one for each side (like a playing card)
  function both(text, o) { return el("div", { class: "op-both" }, [el("div", { class: "op-flip", "aria-hidden": "true" }, [big(text, Object.assign({}, o, { tag: "div" }))]), big(text, o)]); }
  function guard(fn) { return function (e) { if (!st || Date.now() - st.t0 < GUARD) return; fn(e); }; }   // a double tap never skips a screen
  function main(text, fn, a) { return el("button", Object.assign({ type: "button", class: "gs-main op-go", text: text, onclick: guard(function (e) { S().feel("tap"); fn(e); }) }, a || {})); }
  function sec(text, fn, a) { return el("button", Object.assign({ type: "button", class: "gs-sec op-sec", text: text, onclick: guard(fn) }, a || {})); }
  function p(text, cls) { return el("p", { class: "op-p" + (cls ? " " + cls : ""), text: text }); }

  /* ---------- people ---------- */
  function table() { return mem().table; }
  function setTable(t) { put(function (m) { m.table = t; }); }
  function nm(i, names) { names = names || (st.s && st.s.names); return names ? names[i] : tx(ANIMALS[i % ANIMALS.length]); }
  function av(i, cls, names) {
    names = names || (st.s && st.s.names);
    if (names) { var a = S().avatar(names[i], cls); a.className = a.className.replace(/gs-av-\d/, "gs-av-" + (i % 6)); return a; }   // one colour each round the table
    return el("span", { class: ["gs-av", "op-an", cls || ""].join(" ").trim(), "data-gi": "an" + (i % ANIMALS.length), "aria-hidden": "true" });
  }
  // the people of this evening fit the game = go at once; else one question: how many? o = {min, max, ok(n, names), force, note}
  function who(o) {
    var t = table();
    if (!o.force && t && t.n >= o.min && t.n <= o.max && (!o.named || t.names)) { o.ok(t.n, t.names || null); return; }
    if (o.named) nameScreen(o); else numScreen(o);
  }
  function done(o, n, names) { setTable({ n: n, names: names || null }); o.ok(n, names || null); }
  function backTo(o) { return o.force && st.s ? function () { game().resume(st.s); } : null; }   // asked from the menu in a game: back = the game again
  function head() { var g = PN.spelnu.game(st.id); return el("div", { class: "op-head" }, [PN.spelnu.pic(g.id, "big"), el("h1", { class: "op-name", text: g.name }), p(g.one, "op-rule")]); }
  function numScreen(o) {
    // the phone knows who sits here (the names of this evening, or my friends at this bar): one tap starts with the names, nobody types
    var us = PN.spelnu.known().map(clean).filter(Boolean), ok = us.length >= Math.max(2, o.min) && us.length <= o.max;
    var t = table(), h = PN.spelnu.here().names.length, guess = t ? t.n : h > 1 ? h + 1 : 0, grid = el("div", { class: "op-nums", role: "group", "aria-label": L("Hur många är ni?", "How many players?") });
    for (var n = o.min; n <= o.max; n++) grid.appendChild(numBtn(n, n === guess, o));
    screen({ cls: "op-who", chip: false, cancel: backTo(o), main: [head(), el("h2", { class: "op-q", text: L("Hur många är ni?", "How many players?") }), grid, o.note ? p(o.note, "op-small") : null],
      foot: [ok ? main(F(L("Kör med {0}", "Go with {0}"), PN.spelnu.list(us, 4)), function () { done(o, us.length, us); }, { class: "gs-main op-go op-us" }) : null, sec(L("Skriv namn i stället", "Type names instead"), function () { nameScreen(o); }, { class: "gs-sec op-sec op-names" })] });
  }
  function numBtn(n, on, o) { return el("button", { type: "button", class: "op-num" + (on ? " on" : ""), "data-n": n, text: String(n), onclick: guard(function () { S().feel("tap"); var t = table(); done(o, n, t && t.names && t.names.length === n ? t.names : null); }) }); }
  function clean(s) { return String(s || "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 14); }
  // names that this phone knows: me, friends at my bar, friends who are out tonight, the group (Förfest's memory), guests of earlier evenings, my other friends
  var pals = null;
  function myName() { try { return clean((A && A.getName && A.getName()) || ""); } catch (e) { return ""; } }
  function suggest() {
    var out = [], ff = lsGet("olnu.ff", {}) || {}, nmz = lsGet("olnu.ffNames", {}) || {}, g = (st.g && st.g.id) || ff.gid;
    [myName()].concat(PN.spelnu.mates(), (g && nmz[g]) || [], ff.guests || [], pals || []).forEach(function (x) { x = clean(x); if (x && !out.some(function (y) { return y.toLowerCase() === x.toLowerCase(); })) out.push(x); });
    return out.slice(0, 14);
  }
  function nameScreen(o, list) {
    var t = table(), sug = suggest();
    list = list || (t && t.names ? t.names.slice() : sug.slice(0, 1).concat(PN.spelnu.here().names.map(clean).filter(function (x) { return sug.indexOf(x) > 0; }))).slice(0, o.max);
    function add(x) { x = clean(x); if (x && list.length < o.max && !list.some(function (y) { return y.toLowerCase() === x.toLowerCase(); })) list.push(x); nameScreen(o, list); var i = root.querySelector(".op-in"); if (i) i.focus(); }
    var chips = el("div", { class: "op-chips", role: "list" }, list.map(function (x, i) {
      return el("button", { type: "button", role: "listitem", class: "op-chip on", "aria-label": F(L("Ta bort {0}", "Remove {0}"), x), onclick: function () { list.splice(i, 1); nameScreen(o, list); } }, [av(i, "sm", list), el("b", { text: x }), el("span", { class: "op-x", "aria-hidden": "true" })]);
    }));
    // one tap = one name more; the names of my other friends come a moment later and change only this row (the keyboard stays)
    function sugBox(l) {
      var more = l.filter(function (x) { return !list.some(function (y) { return y.toLowerCase() === x.toLowerCase(); }); });
      return el("div", { class: "op-chips op-sug", hidden: !more.length || null }, more.map(function (x) { return el("button", { type: "button", class: "op-chip", "aria-label": F(L("Lägg till {0}", "Add {0}"), x), onclick: function () { add(x); } }, [el("span", { class: "op-plus", "aria-hidden": "true" }), el("b", { text: x })]); }));
    }
    var box = sugBox(sug);
    if (!pals) { pals = []; try { AVATAR.forFriends().then(function (d) { pals = d && d.byName ? Object.keys(d.byName).filter(function (n) { return !d.byName[n].is_me; }).sort() : []; if (pals.length && box.isConnected) { var b2 = sugBox(suggest()); box.replaceWith(b2); box = b2; } }, function () {}); } catch (e) {} }
    var inp = el("input", { class: "op-in", type: "text", maxlength: "14", placeholder: L("Nästa namn", "Next name"), "aria-label": L("Nästa namn", "Next name"), enterkeyhint: "next", autocomplete: "off", autocapitalize: "words" });
    var form = el("form", { class: "op-form" }, [inp, el("button", { type: "submit", class: "gs-sec op-add", text: L("Lägg till", "Add") })]);
    form.addEventListener("submit", function (e) { e.preventDefault(); if (clean(inp.value)) add(inp.value); });
    var ok = list.length >= o.min;
    screen({ cls: "op-who op-namescr", chip: false, cancel: o.named ? backTo(o) : function () { numScreen(o); }, main: [el("h2", { class: "op-q", text: L("Vilka spelar?", "Who plays?") }), p(o.free ? L("Tryck på ett namn eller skriv ett nytt.", "Tap a name or type a new one.") : L("Ta dem i den ordning ni sitter.", "Take them in the order you sit."), "op-small"), chips, form,
      box, o.note ? p(o.note, "op-small") : null],
      foot: [main(ok ? F(L("Kör med {0}", "Go with {0}"), list.length) : F(L("Minst {0} personer", "At least {0} people"), o.min), function () { done(o, list.length, list.slice()); }, { disabled: !ok || null })] });
    st.t0 = 0;   // typing is fast: no double-tap guard here
  }

  /* ---------- a secret card with a seal ---------- */
  var secret = null;   // hides the card that is open now (page hidden, next screen)
  var SEAL = '<svg viewBox="0 0 120 120" aria-hidden="true"><g class="op-s1"><path d="M60 8c9 0 10 7 18 9s13-3 20 4 3 12 6 20 10 9 10 19-7 10-10 18 1 14-6 21-12 2-20 5-9 10-18 10-10-7-18-10-13 2-20-5-3-13-6-21S6 69 6 60s7-11 10-19-1-13 6-20 12-2 20-4S51 8 60 8z"/></g><g class="op-s2"><path d="M33 60c12-17 42-17 54 0-12 17-42 17-54 0z"/><circle cx="60" cy="60" r="9"/></g><path class="op-crack" d="M62 6L52 38l16 16-18 20 14 12-10 30"/></svg>';
  var FINGER = '<svg viewBox="0 0 56 56"><path d="M10 30v-4a18 18 0 0136 0v8M16 40c1-4 1-8 1-13a11 11 0 0122 0c0 6 0 11-2 17M24 46c2-6 3-12 3-19a2 2 0 014 0c0 7-1 14-3 20M46 42c-.400 1.800-.800 3.200-1.300 4.600M9.500 37c0-.800.200-1.800.300-2.600"/></svg>';
  // o = {face: fn → [nodes] (the secret), ms: hides after (4000), seen: fn(), broke: fn() (the first look), open: the seal is broken already
  //      (the page came back), small: no seal (a second look)}. The node has .hide().
  function hold(o) {
    var on = false, seen = false, t = null, t2 = null, ms = o.ms || 4000;
    var face = el("span", { class: "op-hf" }), print = el("span", { class: "op-print" }, [el("i", { "aria-hidden": "true" }), el("b", { text: L("Håll fingret här", "Hold your finger here") })]);
    print.firstChild.innerHTML = FINGER;
    var b = el("button", { type: "button", class: "op-hold" + (o.small ? " again broken" : o.open ? " broken" : ""), "aria-pressed": "false", "aria-label": L("Hemligt kort. Håll nere för att se.", "Secret card. Hold to see.") }, [face, print]);
    function paint() {
      face.innerHTML = "";
      if (on) o.face().forEach(function (n) { if (n) face.appendChild(n); });
      else { var s = el("span", { class: "op-seal" }); s.innerHTML = SEAL; face.appendChild(s); face.appendChild(el("span", { class: "op-sealt", text: b.classList.contains("broken") ? (o.small ? L("Bara du tittar", "Only you look") : L("Sigillet är brutet", "The seal is broken")) : L("Sigillet är helt", "The seal is whole") })); }
      b.classList.toggle("shown", on); b.setAttribute("aria-pressed", String(on)); root.classList.toggle("op-dark", on);
      b.setAttribute("aria-label", on ? Array.prototype.map.call(face.children, function (x) { return x.textContent; }).join(". ") : L("Hemligt kort. Håll nere för att se.", "Secret card. Hold to see."));
    }
    function hide() { clearTimeout(t); clearTimeout(t2); t = t2 = null; if (!on) return; on = false; paint(); if (seen && o.seen) { var f = o.seen; o.seen = null; f(); } }
    function show() {
      // on the screen = seen, also for a very short look. Before: only after 250 ms more, so a quick finger broke the seal and the button under it stayed grey (reader "smyg-grey")
      on = seen = true; if (!b.classList.contains("broken")) { b.classList.add("broken"); tone([[2400, 0, 0.05, 0.4, "square", 700]]); if (o.broke) o.broke(); }
      paint(); buzz(14); t2 = setTimeout(hide, ms);
    }
    function down(e) { if (e && e.cancelable) e.preventDefault(); if (on || t) return; t = setTimeout(function () { t = null; show(); }, 150); }
    b.addEventListener("pointerdown", down);
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (k) { b.addEventListener(k, hide); });
    b.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    b.addEventListener("keydown", function (e) { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); down(); } });
    b.addEventListener("keyup", function (e) { if (e.key === " " || e.key === "Enter") hide(); });
    b.addEventListener("click", function (e) { if (e.detail === 0 && !on) show(); });   // VoiceOver / TalkBack: one press = a look
    b.addEventListener("blur", hide);
    b.hide = hide; paint();
    return b;
  }
  // "Ge telefonen till Lisa": one person, one secret card. o = {i, first, kick, face, ms, open, broke: fn(), done: label, last, onDone, redo: fn, more: [buttons]}
  function pass(o) {
    var names = st.s && st.s.names, go = main(o.done || L("Klar, skicka vidare", "Done, pass it on"), function () { o.onDone(); }, { disabled: !o.open || null, "data-gia": o.last ? null : "right" });
    var kick = o.kick || (names ? (o.first ? L("Den här är till", "This one is for") : L("Ge telefonen till", "Give the phone to")) : o.first ? L("Du som håller i telefonen är", "You hold the phone. You are") : L("Skicka till vänster. Nästa är", "Pass it to the left. Next is"));
    var h = hold({ face: o.face, ms: o.ms, open: o.open, broke: o.broke, seen: function () { go.disabled = false; } });
    screen({ cls: "op-pass", busy: true, sub: o.sub, main: [el("div", { class: "op-to" }, [p(kick, "op-kick"), el("div", { class: "op-toname" }, [av(o.i, "op-avl"), big(nm(o.i), { fit: "48,42,36,30,26,22", lines: 1 })])]), h,
      o.redo ? el("button", { type: "button", class: "op-link", text: L("Var sigillet redan brutet? Dela om", "Was the seal broken already? Deal again"), onclick: guard(o.redo) }) : null], foot: [go].concat(o.more || []) });
    secret = h.hide;
  }

  /* ---------- 3, 2, 1 ---------- */
  // everybody does the same thing at the same moment. o = {word: "PEKA!", sub, step: ms for each number, wait: ms for the word, on(): after it}
  function count(o) {
    var box = el("div", { class: "op-321", "aria-live": "assertive" }), step = function (t, cls) { box.innerHTML = ""; box.appendChild(el("b", { class: cls || "", text: t })); };
    screen({ cls: "op-cnt", bare: true, busy: true, main: [o.sub ? p(o.sub, "op-kick") : null, box] });
    var ms = o.step || 800;
    [3, 2, 1].forEach(function (n, i) { after(i * ms, function () { step(String(n)); buzz(20); tone([[440, 0, 0.12, 0.6]]); }); });
    after(3 * ms, function () { step(o.word, "w"); buzz([60, 40, 120]); tone([[880, 0, 0.35, 0.8]]); });
    after(3 * ms + (o.wait || 1300), function () { o.on(); });
  }

  /* ---------- pick a person ---------- */
  // o = {skip: [i], n, sub(i) → small text, on(i), big: nothing else stands on the screen, so up to 4 people get large cards}
  function people(o) {
    var n = o.n || st.s.n, l = []; for (var i = 0; i < n; i++) if ((o.skip || []).indexOf(i) < 0) l.push(i);
    var tall = !!o.big && l.length <= 4, box = el("div", { class: "op-people" + (n > 6 ? " many" : tall ? " tall" : ""), role: "group" });
    l.forEach(function (i) { box.appendChild(person(i, o, tall, n > 6)); });
    return box;
  }
  function person(i, o, tall, many) { var s = o.sub ? o.sub(i) : ""; return el("button", { type: "button", class: "op-pers", "data-i": i, disabled: o.off && o.off(i) ? true : null, onclick: guard(function () { S().feel("vote"); o.on(i); }) }, [av(i, tall ? "op-avl" : ""), el("span", {}, [el("b", { text: nm(i), "data-fit": tall ? "30,26,22,18,16" : many ? "18,16,14" : "22,20,18,16,14", "data-lines": tall ? "1" : "2" }), s ? el("small", { text: s }) : null])]); }

  /* ---------- panels over the screen ---------- */
  function panel(cls, kids, label) {
    var old = root.querySelector(".op-ask"); if (old) old.remove();
    var c = el("div", { class: "op-ask-c" }, kids), b = el("div", { class: "op-ask " + (cls || ""), role: "dialog", "aria-modal": "true", "aria-label": label || "" }, [c]);
    b.addEventListener("click", function (e) { if (e.target === b) b.remove(); });
    root.appendChild(b); var f = c.querySelector("button"); if (f) try { f.focus({ preventScroll: true }); } catch (e) {}
    b.shut = function () { b.remove(); };
    return b;
  }
  function ask(o) {
    var b = panel("", [el("h2", { class: "op-q", text: o.title }), o.text ? p(o.text) : null, el("button", { type: "button", class: "gs-main op-go", text: o.yes, onclick: function () { b.shut(); if (o.onYes) o.onYes(); } }),
      o.no ? el("button", { type: "button", class: "gs-sec op-sec op-no", text: o.no, onclick: function () { b.shut(); if (o.onNo) o.onNo(); } }) : null], o.title);
  }
  function how() {
    var g = game(), b = panel("op-how", [el("h2", { class: "op-q", text: L("Så spelar ni", "How to play") }), el("ol", {}, g.how.map(function (x) { return el("li", { text: tx(x) }); })),
      el("button", { type: "button", class: "gs-main op-go", text: L("Okej", "OK"), onclick: function () { b.shut(); } })], L("Så spelar ni", "How to play"));
  }
  // the other games on one phone: the same people go on, no form in between
  function others() {
    var b = panel("op-others", [el("h2", { class: "op-q", text: L("Byt spel", "Another game") }), el("div", { class: "op-grid" }, PN.spelnu.GAMES.filter(function (g) { return g.f && g.id !== (st && st.id); }).map(function (g) {
      return el("button", { type: "button", class: "op-gcard sn-g", "data-g": g.id, onclick: function () { b.shut(); PN.spelnu.load(g.id).then(function () { open(g.id, {}); }, function () { ask({ title: L("Spelet kunde inte laddas", "Could not load the game"), text: L("Öppna appen med nät en gång, sen fungerar det utan.", "Open the app online once, then it works offline."), yes: L("Okej", "OK") }); }); } }, [PN.spelnu.pic(g.id), el("b", { text: g.name })]);
    })), el("button", { type: "button", class: "gs-sec op-sec op-no", text: L("Tillbaka", "Back"), onclick: function () { b.shut(); } })], L("Byt spel", "Another game"));
  }

  /* ---------- after a game ---------- */
  function began(n) { put(function (m) { m.last[st.id] = Date.now(); }); st.at = Date.now(); log("op.start", { g: st.id, n: n | 0 }); }
  function ended(n) { log("op.end", { g: st.id, n: n | 0, min: Math.round((Date.now() - st.at) / 60000) }); drop(); }
  // podium from the shell; the animals keep their pictures and the people the colour of their seat
  function podium(body, foot, o) {
    S().results(body, foot, Object.assign({ host: true, hostName: "", onSwitch: others, cls: { again: "op-go", sw: "op-sec" } }, o));
    var all = o.players.map(function (x) { return x.name; });
    Array.prototype.forEach.call(body.querySelectorAll(".gs-pod"), function (d) {
      var b = d.querySelector("b"), a = d.querySelector(".gs-av"), i = (o.names ? all : ANIMALS.map(tx)).indexOf(b ? b.textContent : ""); if (!a || i < 0) return;
      if (o.names) { a.className = a.className.replace(/gs-av-\d/, "gs-av-" + (i % 6)); return; }
      a.textContent = ""; a.classList.add("op-an"); a.setAttribute("data-gi", "an" + i);
    });
  }

  /* ---------- a small task for the one who lost: two cards, pick one, or pass (R7 6.7). Never a drink, touch, money or a stranger ---------- */
  var TASKS = {
    bar: [["Hämta vatten till hela bordet.", "Get water for the whole table."], ["Bygg ett torn av fyra underlägg med en hand.", "Build a tower of four coasters with one hand."], ["Vik en servett till ett djur. Gänget gissar vilket.", "Fold a napkin into an animal. The others guess which."],
      ["Säg din nästa mening i slow motion.", "Say your next sentence in slow motion."], ["Berätta om din lunch som om den vore en deckare.", "Tell us about your lunch as a crime story."], ["Läs en rätt ur menyn som en kärleksdikt.", "Read a dish from the menu as a love poem."],
      ["Titta på den mitt emot i tio sekunder utan att le.", "Look at the person across for ten seconds without a smile."], ["Byt namn med den till höger tills någon förlorar igen.", "Swap names with the person on your right until somebody loses again."],
      ["Skriv ditt namn med fel hand.", "Write your name with the wrong hand."], ["Säg \"pling\" varje gång någon skrattar, till nästa förlorare.", "Say \"ping\" each time somebody laughs, until the next loser."]],
    home: [["Ha jackan bak och fram tills någon förlorar igen.", "Wear your jacket back to front until somebody loses again."], ["Gå ut och gör en ny entré, med ljudeffekt.", "Go out and make a new entrance, with a sound effect."], ["Håll ett invigningstal för kylskåpet.", "Give an opening speech for the fridge."],
      ["Gå modevisning till köket och tillbaka.", "Do a catwalk to the kitchen and back."], ["Servera snacks som en butler.", "Serve snacks like a butler."], ["Diska ett glas, med kommentatorsröst.", "Wash a glass with a sports commentary."], ["Välj nästa låt och försvara valet.", "Pick the next song and defend it."], ["Gör vågen ensam, tre gånger.", "Do the wave alone, three times."]],
    all: [["Starta vågen runt bordet.", "Start the wave round the table."], ["Nynna en låt tills alla hänger på.", "Hum a song until everybody joins."], ["Hitta på ett handslag som alla lär sig.", "Invent a handshake that everybody learns."], ["Klappa en takt, fortare och fortare. Alla hänger på.", "Clap a beat that grows. Everybody joins."],
      ["Räkna till tio ihop utan att två säger samma siffra.", "Count to ten together, never two people at the same time."]]
  };
  function tasks(rnd) {   // two different ids for where we are (a bar or at home); pure apart from the card memory
    var w = PN.spelnu.here().bar ? "bar" : "home", ids = TASKS[w].map(function (x, i) { return w + i; }).concat(TASKS.all.map(function (x, i) { return "all" + i; }));
    var a = card("task", ids), b = card("task", ids.filter(function (x) { return x !== a; }));
    return [a, b];
  }
  function taskText(id) { var m = /^([a-z]+)(\d+)$/.exec(id); return tx(TASKS[m[1]][+m[2]]); }
  // o = {i: who (null = nobody named), on(): next}
  function forfeit(o) {
    var t = tasks(), pick = function (id) { screen({ cls: "op-task done", busy: true, main: [p(o.i == null ? L("Uppdraget", "The task") : F(L("{0}, ditt uppdrag", "{0}, your task"), nm(o.i)), "op-kick"), big(taskText(id), { fit: "44,38,34,30,26", lines: 6 }), p(L("Tio sekunder räcker.", "Ten seconds are enough."), "op-small")], foot: [main(L("Klart!", "Done!"), o.on)] }); };
    screen({ cls: "op-task", busy: true, main: [p(o.i == null ? L("Den som förlorade väljer ett uppdrag", "The loser picks a task") : F(L("{0}, välj ett uppdrag", "{0}, pick a task"), nm(o.i)), "op-kick"),
      el("div", { class: "op-two" }, t.map(function (id) { return el("button", { type: "button", class: "op-tcard", "data-t": id, onclick: guard(function () { S().feel("vote"); pick(id); }) }, [el("span", { text: taskText(id) })]); }))],
      foot: [sec(L("Passa", "Pass"), o.on)] });
  }

  var K = { el: el, L: L, F: F, tx: tx, p: p, big: big, both: both, main: main, sec: sec, screen: screen, guard: guard, fit: fit, after: after, every: every, still: still, who: who, nm: nm, av: av, gen: gen, me: myName, people: people, pass: pass, hold: hold, count: count,
    ask: ask, panel: panel, others: others, podium: podium, forfeit: forfeit, began: began, ended: ended, save: save, drop: drop, card: card, table: table, setTable: setTable, shuffle: shuffle, buzz: buzz, tone: tone, splat: splat, loud: loud, log: log,
    rec: function (k, v) { if (v !== undefined) put(function (m) { m.rec[k] = v; }); return mem().rec[k]; }, close: close, mem: mem, need: function (f) { return PN.spelnu.need(f); }, names: function () { return st && st.s && st.s.names; } };
  Object.defineProperty(K, "s", { get: function () { return st && st.s; }, set: function (v) { if (st) st.s = v; } });
  Object.defineProperty(K, "st", { get: function () { return st; } });
  Object.defineProperty(K, "root", { get: function () { return root; } });
  Object.defineProperty(K, "S", { get: S });

  PN.onephone = { reg: function (id, make, pure) { defs[id] = { make: make, pure: pure || {} }; }, open: open, close: close, isOpen: function () { return !!st; }, TASKS: TASKS,
    _pure: { gen: gen, drawCard: drawCard, shuffle: shuffle, ANIMALS: ANIMALS, clean: clean }, _defs: defs, _state: function () { return st; }, _guard: function (ms) { GUARD = ms; } };
  if (typeof document.querySelector === "function" && document.head) { S().css(); css(); }   // the styles are there before the first tap on "Kör"
})();
