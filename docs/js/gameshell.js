/* PintsNow — the game shell (PN.gameshell, lazy; js/spel.js and js/party.js load it with their room files). Lane b0shell
   (games Wave B step 0; ops plan/games/t2: T19 game feel, T18 iPhone, T20 blind test, T10-02 reveal on every phone).
   ONE look and ONE set of helpers for every game. js/spel-ui.js and js/party-ui.js draw their lobby, top bar, waits and
   results with it; the per-game files (js/spel-<game>.js, js/party-<game>.js) draw their rounds and may use every part.
   Styles: gameshell.css (lazy, css()). Tokens only. No emoji in JS strings: icons are CSS (data-gi / data-gia, gi()).
   Parts (each one takes cls = extra class names, so the old selectors of a room system keep working):
     topBar(o)         one exit (‹), title + line, live chip, a "⋯ Meny" for host-only steps (T20-03/04)
     rail(phase)       Lobby · Svara · Avslöja · Ställning (phaseOf(p) maps a room phase)
     seats(list, o)    lobby seats: avatar, värd / redo / svarat, a pop when somebody joins, dashed free seats
     wait(o)           a waiting card: who we wait for + what you can do + "3 av 4 har svarat"
     timer(o)          a soft round timer: a thin bar + seconds; at 0 nothing is forced (onEnd: the host button turns amber)
     reveal(o)         a staged reveal that plays on EVERY phone from the same state: build-up → focus card → bars → line →
                       vote chips → reactions. o.step (a number from the host / server) = host-driven; none = a timeline
     results(b, f, o)  podium + fun titles + the rest; "Kör igen" / "Byt spel" for the host, a waiting card for guests
     feel(kind, el)    haptics: FX.vibrate (Android vibrate + the iOS switch tick) + a visual thump; reduced motion = no thump
     netBar / sure     "Dåligt nät, försöker igen" under the top bar; an answer is sent again until the server has it (R-41)
     sound             generated sounds (Web Audio, no files). OFF by default: the app "Ljud" switch (FX, olnu.mute). toggle()
   Pure parts for tests: phaseOf, plan, podium, titles. Store builds: no celebration anywhere in the shell. */
(function () {
  "use strict";
  if (!window.PN) window.PN = {};

  function en() { return !!(window.I18N && window.I18N.lang === "en"); }
  function L(sv, e) { return en() && e != null ? e : sv; }
  function F(s) { var a = arguments; return String(s).replace(/\{(\d)\}/g, function (m, i) { var v = a[+i + 1]; return v == null ? "" : v; }); }
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === "text") n.textContent = v;
      else if (k.slice(0, 2) === "on" && typeof v === "function") n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c != null && c !== false) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function cx() { return Array.prototype.filter.call(arguments, Boolean).join(" "); }
  function reduced() { try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { return false; } }
  function store() {
    try { if (window.OLNU_STORE != null) return !!window.OLNU_STORE; } catch (e) {}
    try { return document.documentElement.classList.contains("olnu-store"); } catch (e2) { return false; }
  }
  function gi(name) { return el("span", { class: "gs-gi", "data-gi": name, "aria-hidden": "true" }); }

  var cssDone = false;
  function css() {
    if (cssDone) return; cssDone = true;
    var n = document.querySelector('link[rel="x-lazy-css"][href*="gameshell.css"]'), href = n ? n.getAttribute("href") : "./gameshell.css";
    if (document.querySelector('link[rel="stylesheet"][href="' + href + '"]')) return;
    var l = el("link", { rel: "stylesheet", href: href });
    var ds = document.querySelector('link[rel="stylesheet"][href*="ds.css"]');   // ds.css stays last (js/ds.js moves it)
    if (ds && ds.parentNode) ds.parentNode.insertBefore(l, ds); else document.head.appendChild(l);
  }

  /* ---------- feel: haptics (T18-03) + a visual thump (T19-02) ---------- */
  var PAT = { tap: 10, vote: 12, reveal: 18, win: [20, 40, 20], turn: [30, 50, 30], join: [15, 30, 15] };
  function feel(kind, target) {
    var p = PAT[kind] || PAT.tap;
    try { if (window.FX && window.FX.vibrate) window.FX.vibrate(p); else if (navigator.vibrate) navigator.vibrate(p); } catch (e) {}
    if (target && target.classList && !reduced()) {
      target.classList.remove("gs-thump"); void target.offsetWidth; target.classList.add("gs-thump");
    }
  }

  /* ---------- sound: generated, off by default (the app's one "Ljud" switch), never for a penalty ---------- */
  var TONES = { tick: [[1200, 0, 0.04]], turn: [[880, 0, 0.09], [1320, 0.1, 0.12]], reveal: [[660, 0, 0.1], [990, 0.12, 0.16]],
    win: [[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.12], [1047, 0.36, 0.3]] };
  var sound = {
    on: function () { return !!(window.FX && window.FX.muted && !window.FX.muted()); },
    set: function (v) { try { if (window.FX && window.FX.setMuted) window.FX.setMuted(!v); if (v && window.FX && window.FX.unlock) window.FX.unlock(); } catch (e) {} },
    play: function (kind) {
      var t = TONES[kind]; if (!t || !sound.on() || store() && kind === "win") return;
      try {
        var c = window.FX && window.FX.unlock ? window.FX.unlock() : null; if (!c) return;
        var t0 = c.currentTime + 0.02, out = c.createGain(); out.gain.value = 0.18; out.connect(c.destination);
        t.forEach(function (n) {
          var o = c.createOscillator(), g = c.createGain(), at = t0 + n[1];
          o.type = "triangle"; o.frequency.value = n[0];
          g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(1, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + n[2]);
          o.connect(g); g.connect(out); o.start(at); o.stop(at + n[2] + 0.02);
        });
      } catch (e) {}
    },
    // the ONE toggle (aria-pressed); it flips the same setting as "Ljud" in the app settings
    toggle: function (cls) {
      var b = el("button", { type: "button", class: cx("gs-sound", cls) });
      function paint() { var on = sound.on(); b.setAttribute("aria-pressed", String(on)); b.setAttribute("data-gi", on ? "sound" : "mute"); b.textContent = on ? L("Ljud på", "Sound on") : L("Ljud av", "Sound off"); }
      b.addEventListener("click", function () { sound.set(!sound.on()); paint(); if (sound.on()) sound.play("tick"); feel("tap", b); });
      paint();
      return b;
    }
  };

  /* ---------- top bar: one exit (T20-04), host steps in the menu ---------- */
  // o = { title, sub, onBack, backLabel, chip: {text, live}, menu: [{text, gi, cls, onClick}], menuOpen, onMenu(open), cls: {bar, back, menuBtn, menu} }
  function topBar(o) {
    var c = o.cls || {}, bar = el("div", { class: cx("gs-top", c.bar) });
    var back = el("button", { type: "button", class: cx("gs-back", c.back), "aria-label": o.backLabel || L("Tillbaka", "Back"), onclick: function () { if (o.onBack) o.onBack(); } });
    if (window.PNI && window.PNI.has && window.PNI.has("chev-left")) back.innerHTML = window.PNI.svg("chev-left"); else back.textContent = "‹";
    bar.appendChild(back);
    bar.appendChild(el("div", { class: cx("gs-top-t", c.title) }, [el("b", { text: o.title || "" }), o.sub ? el("small", { text: o.sub }) : null]));
    if (o.chip && o.chip.text) bar.appendChild(el("span", { class: cx("gs-chip", o.chip.live && "live", c.chip), role: "status" }, [o.chip.live ? el("i", { "aria-hidden": "true" }) : null, o.chip.text]));
    if (o.extra) bar.appendChild(o.extra);
    var items = (o.menu || []).filter(Boolean);
    if (!items.length) return bar;
    var open = !!o.menuOpen, panel = el("div", { class: cx("gs-menu", c.menu), role: "menu", hidden: !open });
    var mb = el("button", { type: "button", class: cx("gs-menu-b", c.menuBtn), "aria-label": L("Meny", "Menu"), "aria-haspopup": "menu", "aria-expanded": String(open) },
      [el("span", { class: "gs-dots", "aria-hidden": "true", text: "⋯" }), el("span", { class: "gs-sr", text: L("Meny", "Menu") })]);
    function set(v) { open = v; panel.hidden = !v; mb.setAttribute("aria-expanded", String(v)); if (o.onMenu) o.onMenu(v); }
    mb.addEventListener("click", function () { set(!open); if (open) { var f = panel.querySelector("button"); if (f) try { f.focus(); } catch (e) {} } });
    items.forEach(function (it) {
      panel.appendChild(el("button", { type: "button", role: "menuitem", class: cx("gs-mi", it.warn && "warn", it.cls), "data-gi": it.gi || null, text: it.text,
        onclick: function () { set(false); if (it.onClick) it.onClick(); } }));
    });
    panel.appendChild(el("button", { type: "button", role: "menuitem", class: "gs-mi gs-mi-close", text: L("Stäng menyn", "Close the menu"), onclick: function () { set(false); } }));
    bar.appendChild(mb);
    bar.appendChild(panel);
    return bar;
  }

  /* ---------- phase rail: where are we? ---------- */
  var RAIL = ["lobby", "answer", "reveal", "score"];
  var PHASE = { lobby: "lobby", pick: "answer", vote: "answer", roles: "answer", clue: "answer", write: "answer", challenge: "answer", guess: "answer",
    judge: "reveal", result: "reveal", reveal: "reveal", guessed: "reveal", final: "reveal", score: "score", end: "score" };
  function phaseOf(p) { return PHASE[p] || "answer"; }
  function railText() { return [L("Lobby", "Lobby"), L("Svara", "Answer"), L("Avslöja", "Reveal"), L("Ställning", "Scores")]; }
  function rail(phase, cls) {
    var at = RAIL.indexOf(phaseOf(phase)), tx = railText();
    var box = el("div", { class: cx("gs-rail", cls), role: "list", "aria-label": L("Spelets steg", "Game steps") });
    RAIL.forEach(function (r, i) {
      box.appendChild(el("span", { role: "listitem", class: cx("gs-rs", i < at && "done", i === at && "now"), "aria-current": i === at ? "step" : null }, [el("i", { "aria-hidden": "true" }), tx[i]]));
    });
    return box;
  }

  /* ---------- seats (lobby) ---------- */
  var seen = {};
  function avKey(name) { var h = 0, s = String(name || "?"); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h) % 6; }
  function avatar(name, cls) { var t = String(name || "?").trim(); return el("span", { class: cx("gs-av", "gs-av-" + avKey(t), cls), "aria-hidden": "true", text: (t.charAt(0) || "?").toUpperCase() }); }
  // list = [{k, name, host, me, ready, done, off, cls}]; o = {key, min, cls, seatCls, host (I host: a haptic when somebody joins), onRemind}
  function seats(list, o) {
    o = o || {};
    var box = el("div", { class: cx("gs-seats", o.cls), role: "list" }), key = o.key || "", was = seen[key], now = {};
    (list || []).forEach(function (p) {
      var id = p.k || p.name; now[id] = 1;
      var fresh = was && !was[id];
      var sub = p.host ? [gi("crown"), L("värd", "host")] : p.off ? [L("borta", "away")] : p.done ? [gi("ok"), L("svarat", "answered")] : p.ready !== false ? [gi("ok"), L("redo", "ready")] : [L("väntar", "waiting")];
      box.appendChild(el("div", { role: "listitem", class: cx("gs-seat", p.host && "host", p.me && "me", p.off && "off", fresh && !reduced() && "gs-pop", o.seatCls, p.cls), title: p.name }, [
        avatar(p.name), el("b", { class: "gs-seat-n", text: p.name + (p.me ? " " + L("(du)", "(you)") : "") }), el("small", {}, sub)]));
      if (fresh && o.host) feel("join");
    });
    var free = Math.max(0, (o.min | 0) - (list || []).length);
    for (var i = 0; i < free; i++) {
      box.appendChild(el("div", { role: "listitem", class: "gs-seat empty" }, [el("span", { class: cx("gs-av", "gs-seatfree"), "aria-hidden": "true", text: "+" }),
        el("b", { class: "gs-seat-n", text: L("Ledig plats", "Free seat") }), el("small", { text: L("Bjud in en till", "Invite one more") })]));
    }
    seen[key] = now;
    return box;
  }

  /* ---------- waiting card: who we wait for + what to do (T19-13) ---------- */
  // o = {text (main line), sub (what you can do), count: {done, total}, cls, gi}
  function wait(o) {
    var kids = [el("span", { class: "gs-wait-ic", "data-gi": o.gi || "wait", "aria-hidden": "true" }),
      el("span", { class: "gs-wait-t" }, [el("b", { text: o.text }), o.sub ? el("small", { text: o.sub }) : null])];
    if (o.count && o.count.total) kids.push(el("span", { class: "gs-count", text: F(L("{0} av {1}", "{0} of {1}"), o.count.done | 0, o.count.total | 0) }));
    return el("div", { class: cx("gs-wait", o.cls), role: "status" }, kids);
  }
  function count(done, total, cls) {
    return el("p", { class: cx("gs-countline", cls), role: "status", text: F(L("{0} av {1} har svarat", "{0} of {1} have answered"), done | 0, total | 0) });
  }

  /* ---------- soft round timer (T19-04): a bar + seconds; nothing is forced at 0 ---------- */
  // o = {secs, t0 (ms, the round start on this phone's clock), label, onEnd, cls}. Returns the element (el.gsStop() ends it).
  function timer(o) {
    var secs = Math.max(1, o.secs | 0), t0 = o.t0 || Date.now(), done = false, rm = reduced();
    var bar = el("i", { class: "gs-tbar" }), num = el("b", { class: "gs-tnum" });
    var box = el("div", { class: cx("gs-timer", rm && "still", o.cls), role: "timer", "aria-label": o.label || L("Tid kvar", "Time left") },
      [el("span", { class: "gs-ttrack", "aria-hidden": "true" }, [bar]), el("span", { class: "gs-tl" }, [o.label ? o.label + " · " : "", num])]);
    function tick() {
      var left = Math.max(0, secs - (Date.now() - t0) / 1000);
      num.textContent = Math.ceil(left) + " s";
      if (!rm) bar.style.transform = "scaleX(" + (left / secs).toFixed(3) + ")";
      if (left <= 0 && !done) { done = true; box.classList.add("end"); if (o.onEnd) try { o.onEnd(); } catch (e) {} }
    }
    tick();
    var iv = setInterval(function () { if (!box.isConnected && box.gsSeen) { clearInterval(iv); return; } if (box.isConnected) box.gsSeen = 1; tick(); if (done) clearInterval(iv); }, 250);
    box.gsStop = function () { clearInterval(iv); };
    return box;
  }

  /* ---------- staged reveal on EVERY phone (T19-05, T10-02) ---------- */
  // beats: {k: "build", text} · {k: "focus", kick, name, sub} · {k: "bars", rows: [{name, n}]} · {k: "line", text} ·
  //        {k: "chips", items: [{from, to}], title} · {k: "react"}. plan() = when each beat shows (ms after the start).
  var BEAT = { build: 1100, focus: 900, bars: 400, line: 600, chips: 500, react: 0 };
  function plan(beats, rm) {
    var t = 0;
    return (beats || []).map(function (b) {
      var at = rm ? 0 : t;
      t += BEAT[b.k] != null ? BEAT[b.k] + (b.k === "bars" ? 150 * ((b.rows || []).length) : 0) : 500;
      return at;
    });
  }
  var runs = {};
  function beatEl(b, anim) {
    var c = cx("gs-beat", "gs-b-" + b.k, anim && "in");
    if (b.k === "build") return el("p", { class: cx(c, "gs-build"), "aria-live": "polite", text: b.text });
    if (b.k === "focus") return el("div", { class: cx(c, "gs-focus") }, [b.kick ? el("small", { text: b.kick }) : null, b.name ? avatar(b.name, "big") : null,
      el("h2", { text: b.name || b.text || "" }), b.sub ? el("p", { class: "gs-focus-s", text: b.sub }) : null]);
    if (b.k === "bars") {
      var mx = Math.max.apply(null, (b.rows || []).map(function (r) { return r.n | 0; }).concat([1]));
      return el("div", { class: cx(c, "gs-bars") }, (b.rows || []).map(function (r, i) {
        return el("div", { class: cx("gs-bar", i === 0 && (r.n | 0) > 0 && "lead"), style: "--i:" + i }, [el("span", { class: "gs-bar-n", text: r.name }),
          el("span", { class: "gs-bar-t" }, [el("i", { style: "width:" + Math.round(100 * (r.n | 0) / mx) + "%" })]), el("b", { text: String(r.n | 0) })]);
      }));
    }
    if (b.k === "line") return el("p", { class: cx(c, "gs-line"), text: b.text });
    if (b.k === "chips") return el("div", { class: cx(c, "gs-chips") }, [b.title ? el("h3", { class: "gs-h", text: b.title }) : null].concat((b.items || []).map(function (v) {
      return el("span", { class: "gs-vote" }, [avatar(v.from, "sm"), el("span", { "data-gi": "right", text: v.to })]);
    })));
    if (b.k === "react") return reactRow(c);
    return el("p", { class: c, text: b.text || "" });
  }
  // reactions: everybody can tap one; a local pop + haptic (no server, no count)
  var REACT = [["laugh", "Haha"], ["wow", L("Oj", "Wow")], ["salute", L("Respekt", "Respect")], ["hide", L("Pinsamt", "Awkward")]];
  function reactRow(c) {
    return el("div", { class: cx(c, "gs-react"), role: "group", "aria-label": L("Reagera", "React") }, REACT.map(function (r) {
      return el("button", { type: "button", class: "gs-rb", "data-gi": r[0], "aria-label": r[1], onclick: function (e) { feel("tap", e.currentTarget); } });
    }));
  }
  // o = {key (one per reveal; the same key keeps its clock over redraws), beats, step (null = timeline; a number = host-driven), onDone, cls}
  function reveal(o) {
    var rm = reduced(), beats = o.beats || [], at = plan(beats, rm), key = o.key || "rv";
    var run = runs[key] || (runs[key] = { t0: Date.now(), shown: -1 });
    var box = el("div", { class: cx("gs-reveal", o.cls), "aria-live": "polite" });
    function upto() {
      if (o.step != null) return Math.min(beats.length - 1, o.step | 0);
      var t = Date.now() - run.t0, n = -1;
      at.forEach(function (x, i) { if (x <= t) n = i; });
      return n;
    }
    function draw() {
      var n = upto();
      for (var i = box.childNodes.length; i <= n; i++) {
        var fresh = i > run.shown;
        box.appendChild(beatEl(beats[i], fresh && !rm));
        if (fresh) { run.shown = i; if (beats[i].k === "focus") { feel("reveal"); sound.play("reveal"); } else if (beats[i].k === "chips") feel("tap"); }
      }
      if (n >= beats.length - 1) { if (!run.done) { run.done = true; if (o.onDone) try { o.onDone(); } catch (e) {} } return; }
      if (o.step == null) setTimeout(function () { if (box.isConnected || !box.gsSeen) { box.gsSeen = 1; draw(); } }, Math.max(60, at[n + 1] - (Date.now() - run.t0)));
    }
    draw();
    box.gsDone = function () { return !!run.done; };
    box.gsSkip = function () { run.t0 = Date.now() - (at[at.length - 1] || 0) - 1; };
    return box;
  }
  function forget(key) { delete runs[key]; }

  /* ---------- results (T19-08): podium, fun titles, Kör igen / Byt spel ---------- */
  // podium(list): the top 3 by score in podium order [2nd, 1st, 3rd] (a missing place = null); ties share the higher place
  function rank(list) {
    var s = (list || []).slice().sort(function (a, b) { return (b.score | 0) - (a.score | 0) || String(a.name).localeCompare(String(b.name)); }), place = 0, last = null;
    return s.map(function (p, i) { if ((p.score | 0) !== last) { place = i + 1; last = p.score | 0; } return { p: p, place: place }; });
  }
  function podium(list) { var r = rank(list).slice(0, 3); return [r[1] || null, r[0] || null, r[2] || null]; }
  // fun titles: from the scores only, never about drinks or penalties; the same seed gives the same titles on every phone
  var TITLES = {
    first: [["Kvällens mästare", "Champion of the night"], ["Gängets hjärna", "The gang's brain"], ["Obesegrad", "Unbeaten"]],
    second: [["Hack i häl", "Hot on the heels"], ["Nästan där", "Almost there"]],
    third: [["Bronsbjörnen", "The bronze bear"], ["Pallplats", "On the podium"]],
    tie: [["Delad glädje", "Shared joy"]],
    rest: [["Comeback nästa gång", "Comeback next time"], ["Mörk häst", "Dark horse"], ["Taktiker", "The tactician"]]
  };
  function titles(list, seed) {
    var r = rank(list), top = r[0] ? r[0].p.score | 0 : 0, nTop = r.filter(function (x) { return (x.p.score | 0) === top; }).length;
    return r.slice(0, 4).map(function (x, i) {
      var set = nTop > 1 && x.place === 1 ? TITLES.tie : x.place === 1 ? TITLES.first : x.place === 2 ? TITLES.second : x.place === 3 ? TITLES.third : TITLES.rest;
      var t = set[Math.abs((seed | 0) + i) % set.length];
      return { k: x.p.k, name: x.p.name, place: x.place, title: L(t[0], t[1]) };
    }).filter(function (t, i) { return top > 0 && (r[i].p.score | 0) > 0; });   // R-43: 0 points = no title ("Hack i häl" with 0 was wrong)
  }
  // body/foot: where to draw; o = {players: [{k, name, score, me}], aborted, calm, host, hostName, seed, onAgain, onSwitch,
  //   cls: {again, sw, wait, hero, board}, waitText, waitSub, againText, switchText, extra (element after the hero),
  //   winners: [names] (the room's own winners, e.g. a team; default = the top score), noHero (the room drew its own hero)}
  function results(body, foot, o) {
    var c = o.cls || {}, r = rank(o.players), top = r[0] && (r[0].p.score | 0) > 0 ? r.filter(function (x) { return x.place === 1; }) : [];
    if (o.winners && o.winners.length && !o.aborted) top = o.winners.map(function (n) { return { p: { name: n, score: r[0] ? r[0].p.score : 0 } }; });
    if (o.noHero) { /* the room drew its own hero */ }
    else if (o.aborted) body.appendChild(el("div", { class: cx("gs-hero", "aborted", c.hero) }, [el("span", { class: "gs-hero-ic", "data-gi": "flag", "aria-hidden": "true" }),
      el("h2", { text: L("Spelet avbröts", "The game was stopped") }), el("p", { text: L("Ingen vinnare den här gången.", "No winner this time.") })]));
    else if (o.calm || !top.length) body.appendChild(el("div", { class: cx("gs-hero", "calm", c.hero) }, [el("span", { class: "gs-hero-ic", "data-gi": "party", "aria-hidden": "true" }),
      el("h2", { text: L("Spelet är slut. Tack för spelet!", "The game is over. Thanks for playing!") })]));
    else body.appendChild(el("div", { class: cx("gs-hero", "win", c.hero) }, [el("small", { text: L("Kvällens vinnare", "Tonight's winner") }),
      el("h2", { text: top.length > 1 ? F(L("Delad seger: {0}!", "Shared win: {0}!"), top.map(function (x) { return x.p.name; }).join(" & ")) : F(L("{0} vann!", "{0} won!"), top[0].p.name) }),
      o.winners ? null : el("p", { text: F(L("{0} poäng", "{0} points"), top[0].p.score | 0) })]));
    if (o.extra) body.appendChild(o.extra);
    if (!o.aborted && !o.calm && r[0] && (r[0].p.score | 0) > 0) {
      var pod = el("div", { class: "gs-podium", role: "list", "aria-label": L("Pallen", "The podium") });
      podium(o.players).forEach(function (x, i) {
        var pl = [2, 1, 3][i];
        if (!x || (x.p.score | 0) <= 0) { pod.appendChild(el("div", { class: "gs-pod gs-pod-" + pl + " empty", "aria-hidden": "true" })); return; }
        pod.appendChild(el("div", { role: "listitem", class: cx("gs-pod", "gs-pod-" + pl, x.p.me && "me"), style: "--i:" + i }, [avatar(x.p.name),
          el("b", { text: x.p.name }), el("span", { class: "gs-pod-n", text: String(x.p.score | 0) }), el("small", { "data-gi": "medal" + x.place, text: en() ? ["1st", "2nd", "3rd"][x.place - 1] : x.place + ":a" })]));
      });
      body.appendChild(pod);
      var tl = titles(o.players, o.seed | 0);
      if (tl.length) body.appendChild(el("div", { class: "gs-titles", role: "list" }, tl.slice(0, 3).map(function (t) {
        return el("div", { role: "listitem", class: "gs-title" }, [el("small", { text: t.title }), el("b", { text: t.name })]);
      })));
    }
    // r-games R-43: every player who is not ON the podium is in the list, also with 0 points (3-0-0-0-0 = 1 on the podium, 4 here)
    var left = o.aborted ? r : r.filter(function (x, i) { return i > 2 || (x.p.score | 0) <= 0; });
    if (!o.calm && left.length) {
      var rest = el("div", { class: cx("gs-list", c.board), role: "list", "aria-label": L("Alla spelare", "All players") });
      left.forEach(function (x) { rest.appendChild(el("div", { role: "listitem", class: cx("gs-li", x.p.me && "me") }, [el("span", { text: (o.aborted ? "" : x.place + ". ") + x.p.name }), el("b", { text: String(x.p.score | 0) })])); });
      body.appendChild(rest);
    }
    if (o.host) {
      if (o.onAgain) foot.appendChild(el("button", { type: "button", class: cx("gs-main", c.again), "data-gi": "again", text: o.againText || L("Kör igen", "Play again"),
        onclick: function (e) { e.currentTarget.disabled = true; feel("tap"); o.onAgain(e); } }));
      if (o.onSwitch) foot.appendChild(el("button", { type: "button", class: cx("gs-sec", c.sw), text: o.switchText || L("Byt spel", "Other game"), onclick: function (e) { o.onSwitch(e); } }));
    } else foot.appendChild(wait({ text: o.waitText || F(L("Väntar på värden ({0})", "Waiting for the host ({0})"), o.hostName || "?"),
      sub: o.waitSub || L("Hen väljer: kör igen eller byt spel.", "The host picks: play again or another game."), cls: c.wait }));
    if (!o.aborted && !o.calm && top.length && !store()) { feel("win"); sound.play("win"); }
  }

  /* ---------- a bad network is visible, an answer is never lost (r-games R-41) ---------- */
  // isNet(err) = the request did not reach the server (no answer, timeout, 5xx, busy back-off); a server rule (P0001 …) is not.
  function isNet(err) {
    if (!err) return false;
    var m = String(err.message || err || ""), c = String(err.code || "");
    if (/^(P0|42|PGRST2|22|23)/.test(c)) return false;
    return c === "busy" || /^5\d\d$|^PGRST00/.test(c) || /timeout|failed to fetch|load failed|network|fetch|aborted|^error$|^$/i.test(m);
  }
  // the one line under the top bar (role status); on = false takes it away. host = the overlay (#sp / #pt)
  // pend = true: an answer of mine waits on this phone (the line says so)
  function netBar(host, on, pend) {
    var b = host && host.querySelector(".gs-net");
    if (!on) { if (b) b.remove(); return null; }
    if (!host) return null;
    var sub = pend ? L("Ditt svar är sparat här och skickas så fort det går.", "Your answer is kept here and goes out as soon as possible.") : "";
    if (b) { if (b.querySelector("small").textContent !== sub) b.querySelector("small").textContent = sub; return b; }
    b = el("div", { class: "gs-net", role: "status" }, [el("i", { "aria-hidden": "true" }), el("span", {}, [el("b", { text: L("Dåligt nät, försöker igen", "Bad network, trying again") }), el("small", { text: sub })])]);
    var at = host.querySelector(".gs-top");
    if (at && at.parentNode) at.parentNode.insertBefore(b, at.nextSibling); else host.insertBefore(b, host.firstChild);
    return b;
  }
  // sure(call, alive): send until the server has answered. call() → Promise of {data, error}; alive() = the round is still open.
  // Resolves with the server's answer, or null when the round went on without it.
  var RETRY = [800, 1500, 2500];
  function sure(call, alive, onTry) {
    var n = 0;
    return new Promise(function (done) {
      (function go() {
        Promise.resolve(call()).then(function (r) { return r; }, function (e) { return { data: null, error: e || { message: "network" } }; }).then(function (r) {
          if (!r || !r.error || !isNet(r.error)) { done(r); return; }
          if (!alive()) { done(null); return; }
          if (onTry) try { onTry(n + 1); } catch (e) {}
          setTimeout(function () { if (alive()) go(); else done(null); }, RETRY[Math.min(n++, RETRY.length - 1)]);
        });
      })();
    });
  }

  /* ---------- buttons with one look ---------- */
  function main(text, onClick, cls, attrs) { return el("button", Object.assign({ type: "button", class: cx("gs-main", cls), text: text, onclick: onClick }, attrs || {})); }
  function sec(text, onClick, cls, attrs) { return el("button", Object.assign({ type: "button", class: cx("gs-sec", cls), text: text, onclick: onClick }, attrs || {})); }

  PN.gameshell = { css: css, gi: gi, el: el, L: L, reduced: reduced, store: store, feel: feel, sound: sound, topBar: topBar, rail: rail, phaseOf: phaseOf,
    seats: seats, avatar: avatar, wait: wait, count: count, timer: timer, reveal: reveal, forget: forget, plan: plan, podium: podium, titles: titles,
    results: results, main: main, sec: sec, isNet: isNet, netBar: netBar, sure: sure };
})();
