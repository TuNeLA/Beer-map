/* PintsNow — Radarn (game id vagen): party room screens (PN.partyGames.vagen, lazy; js/party.js loads it with js/party-ui.js).
   Lane b0shell moved it here 1:1; lane bradar (I-164 Wave B, ops plan/games/t2/T10-vagen) rebuilt the round:
     Lag (default)  ONE shared dial for the team (T10-01). Every move goes to the server (olnu_vagen_dial, 0563) and shows on every
                    phone (a 1 s poll while the team turns the dial). A lock is for one dial value: a new move undoes the locks.
     Var och en     each guesser has an own dial (the old game), with the same fair dial.
     The dial       one control, one scale: the thumb sits ON the bar (T10-07), no thumb before the first touch, and no lock before it
                    (T10-04); a tap on the bar sets it, a drag moves it, the value shows above the finger, a light tick every 10
                    (T10-08), arrow keys. It sits in the lower part of the screen (thumb zone).
     Reveal         on EVERY phone, from the same state (T10-02): a radar sweep, the target wedge with the 4 / 3 / 2 bands, the points,
                    then the names in rows (T10-03, no labels on top of each other). Reduced motion = all at once. Haptics + sound
                    (sound is off by default). The host as seer sees his own target, no big-screen trap (T10-06).
     End            the team score, the round recap and 2 awards from the server history pub.hist (T10-12). Store builds: no win sound.
     Content        js/party-vagen-pairs.js: 160+ pairs in 8 packs, sv + en (T10-05). Only the pairs that are played are marked used.
   p(main, d) = a player phone, h(main, d, foot) = the host phone, opts(box, prefs, n) = lobby settings, start(data, prefs, names) =
   the start data, stop() = timers off on close. K = the room kit of js/party-ui.js (helpers + live getters K.R / K.C / K.A).
   Styles: css() below (tokens only). Icons: CSS (gameshell.css [data-gi] / [data-gia]); no emoji in JS strings. */
(function () {
  "use strict";
  var K = null, H, L, P, act, btn, chipOpt, el, endHostFoot, endPlayer, pick, progress, render, scoreboard, winnerBanner;   // the room kit (make sets it once)

  function S() { return window.PN && PN.gameshell; }
  function F(s) { var a = arguments; return String(s).replace(/\{(\d)\}/g, function (m, i) { var v = a[+i + 1]; return v == null ? "" : v; }); }
  function en() { return !!(window.I18N && window.I18N.lang === "en"); }
  function store() { if (S()) return S().store(); try { return !!window.OLNU_STORE; } catch (e) { return false; } }
  function reduced() { if (S()) return S().reduced(); try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
  function feel(kind, target) { if (S()) S().feel(kind, target); }
  function sound(kind) { if (S()) S().sound.play(kind); }
  function clamp(v) { return Math.max(0, Math.min(100, Math.round(+v))); }
  function rkey(d) { return [d.id, d.game_no | 0, d.round | 0].join(":"); }
  function modeOf(d) { var p = d.pub || {}; return (p.mode || (d.opts || {}).mode) === "solo" ? "solo" : "lag"; }

  /* ---------- the points (the same bands as the server, 0563 olnu_vagen_pts) ---------- */
  var BANDS = [[3, 4], [8, 3], [13, 2]];
  function pts(val, tg) {
    if (val == null || tg == null) return 0;
    var d = Math.abs(val - tg);
    for (var i = 0; i < BANDS.length; i++) if (d <= BANDS[i][0]) return BANDS[i][1];
    return 0;
  }

  /* ---------- content: js/party-vagen-pairs.js (lazy). Before it is there: the old list of party-content.js ---------- */
  var pairsLoading = null;
  function pairsSrc() {
    var n = document.querySelector('script[type="text/x-lazy"][src*="party-vagen-pairs.js"]');
    if (n) return n.getAttribute("src");
    var own = document.querySelector('script[src*="js/party-vagen.js"]'), m = own && /\?v=[^"&]*/.exec(own.getAttribute("src") || "");
    return "./js/party-vagen-pairs.js" + (m ? m[0] : "");
  }
  function loadPairs() {
    if (PN.vagenPairs) return Promise.resolve(PN.vagenPairs);
    if (pairsLoading) return pairsLoading;
    if (!window.PN || !PN.load) return Promise.resolve(null);
    pairsLoading = PN.load(pairsSrc(), { test: function () { return !!PN.vagenPairs; } }).then(function () {
      if (K && K.R && K.R.d && K.R.d.phase === "lobby") render();   // the theme chips
      return PN.vagenPairs;
    }, function () { pairsLoading = null; return null; });
    return pairsLoading;
  }
  function packs() {   // the packs a phone may pick (store builds: no bar packs)
    var V = PN.vagenPairs; if (!V) return [];
    return V.packs.filter(function (p) { return !(store() && V.drinkPacks.indexOf(p.id) >= 0) && (V.pairs[p.id] || []).length; });
  }
  // [[sv, en]] of a pack ("mix" = every pack this build may use)
  function packList(id) {
    var V = PN.vagenPairs;
    if (!V) return ((K && K.C && K.C.vagen) || []).map(function (s) { return [s, null]; });
    var ok = packs().map(function (p) { return p.id; }), use = id && id !== "mix" && ok.indexOf(id) >= 0 ? [id] : ok, out = [];
    use.forEach(function (k) { out = out.concat(V.pairs[k] || []); });
    return out;
  }
  var EN = null;
  function trScale(sc) {
    sc = sc || ["?", "?"];
    if (!en() || !PN.vagenPairs) return sc;
    if (!EN) { EN = {}; var V = PN.vagenPairs; Object.keys(V.pairs).forEach(function (k) { V.pairs[k].forEach(function (x) { if (x[1]) EN[x[0]] = x[1]; }); }); }
    var e = EN[sc[0] + "|" + sc[1]];
    return e ? e.split("|") : sc;
  }

  /* ---------- styles (tokens only; reduced motion = still) ---------- */
  var CSS = [
    ".rd-low{margin-top:auto;display:flex;flex-direction:column;gap:12px}",
    ".rd-card{display:flex;flex-direction:column;gap:6px;padding:12px 10px 14px;border-radius:var(--r-lg);background:var(--ds-card);border:1px solid var(--ds-border)}",
    ".rd-ends{display:flex;justify-content:space-between;gap:12px;font-size:var(--fs-16);font-weight:700;line-height:1.25}",
    ".rd-ends b{max-width:48%}.rd-ends b:last-child{text-align:right}",
    ".rd-dial{position:relative;padding:40px 26px 12px;touch-action:none;user-select:none;-webkit-user-select:none}",
    ".rd-bar{position:relative;height:44px;border-radius:var(--r-pill);border:1px solid var(--ds-border-2);cursor:pointer;outline-offset:6px;",
    "background:repeating-linear-gradient(90deg,transparent 0 calc(10% - 1px),var(--ds-border-2) calc(10% - 1px) 10%),var(--ds-raised)}",
    ".rd-dial.ro .rd-bar{cursor:default}",
    ".rd-hint{position:absolute;inset:0;display:grid;place-items:center;font-size:var(--fs-14);color:var(--ds-text-2);pointer-events:none}",
    ".rd-thumb{position:absolute;top:50%;left:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:var(--ds-amber);",
    "border:4px solid var(--ds-text);box-shadow:var(--ds-sh-2);display:grid;place-items:center;font:400 var(--fs-18)/1 var(--ds-stencil);",
    "color:var(--ds-on-amber);transition:left var(--m-5) var(--e-std);z-index:3;pointer-events:none}",
    ".rd-dial.drag .rd-thumb{transition:none}.rd-thumb[hidden]{display:none}",
    ".rd-tv{position:absolute;bottom:calc(100% + 8px);left:50%;transform:translateX(-50%);padding:2px 10px;border-radius:var(--r-pill);",
    "background:var(--ds-bg);color:var(--amber-2);font:400 var(--fs-22)/1.2 var(--display);white-space:nowrap}",
    ".rd-dial.drag .rd-tv{bottom:calc(100% + 34px)}",
    ".rd-z{position:absolute;top:-8px;bottom:-8px;border-radius:10px;transform-origin:center}",
    ".rd-z2{background:var(--ds-blue-soft);border:2px solid var(--ds-blue)}.rd-z3{background:var(--ds-amber-soft);border:2px solid var(--ds-amber)}",
    ".rd-z4{background:var(--ds-green);border:2px solid var(--ds-text)}",
    ".rd-zl{position:absolute;top:-30px;font-size:var(--fs-12);font-weight:700;color:var(--ds-text-2);transform:translateX(-50%)}",
    ".rd-needle{position:absolute;top:-14px;bottom:-14px;width:6px;margin-left:-3px;border-radius:var(--r-pill);background:var(--ds-amber);",
    "box-shadow:0 0 0 2px var(--ds-bg);z-index:2}",
    ".rd-sweep{position:absolute;top:-10px;bottom:-10px;left:0;width:22%;border-radius:var(--r-pill);pointer-events:none;z-index:1;",
    "background:linear-gradient(90deg,transparent,var(--ds-green-soft) 60%,var(--ds-green));animation:rd-sweep var(--m-8) var(--e-io) both}",
    "@keyframes rd-sweep{from{left:-22%;opacity:0}30%{opacity:1}to{left:100%;opacity:0}}",
    ".rd-gm.gs-av{position:absolute;top:calc(100% + 6px);width:26px;height:26px;margin-left:-13px;font-size:var(--fs-12);z-index:2;box-shadow:0 0 0 2px var(--ds-card)}",
    ".rd-gm.l1{top:calc(100% + 34px)}.rd-gm.l2{top:calc(100% + 62px)}.rd-bar.lv1{margin-bottom:40px}.rd-bar.lv2{margin-bottom:68px}",
    ".rd-st{visibility:hidden}.rd-st.on{visibility:visible}.rd-st.on.anim{animation:rd-pop var(--m-6) var(--e-pop) both}",
    ".rd-z.rd-st.on.anim{animation:rd-open var(--m-7) var(--e-spring) both}",
    "@keyframes rd-pop{from{opacity:0;transform:translateY(8px) scale(.92)}to{opacity:1;transform:none}}",
    "@keyframes rd-open{from{opacity:0;transform:scaleX(.1)}to{opacity:1;transform:none}}",
    ".rd-pts{text-align:center;font:400 var(--fs-44)/1.05 var(--display);color:var(--amber-2)}.rd-pts.p4{color:var(--ds-green-t)}.rd-pts.p0{color:var(--ds-text-2)}",
    ".rd-sub{text-align:center;font-size:var(--fs-16);color:var(--ds-text-2)}",
    ".rd-hands{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;align-items:center;font-size:var(--fs-14);color:var(--ds-text-2)}",
    ".rd-hands .gs-av{width:32px;height:32px;font-size:var(--fs-14)}",
    ".rd-rows{display:flex;flex-direction:column;gap:6px;margin:0;padding:0;list-style:none}",
    ".rd-row{display:flex;align-items:center;gap:10px;min-height:44px;padding:6px 10px;border-radius:var(--r-md);background:var(--ds-card)}",
    ".rd-row .gs-av{flex:0 0 32px;width:32px;height:32px;font-size:var(--fs-14)}.rd-row>span:not(.gs-av){flex:1}.rd-row small{color:var(--ds-text-2)}",
    ".rd-row b{margin-left:auto;min-width:44px;text-align:right;color:var(--amber-2)}.rd-row.me{outline:2px solid var(--amber-2)}",
    ".rd-tips{margin:0;padding:12px 14px 12px 34px;border-radius:var(--r-lg);background:var(--ds-card);border:1px solid var(--ds-border);font-size:var(--fs-16);line-height:1.4;color:var(--ds-text-2)}",
    ".rd-tips li+li{margin-top:4px}.rd-tips b{color:var(--ds-text)}",
    ".rd-mid{display:flex;flex-direction:column;gap:10px}",
    ".rd-team{display:flex;justify-content:center;align-items:baseline;gap:8px;font-size:var(--fs-18)}",
    ".rd-team b{font:400 var(--fs-34)/1 var(--display);color:var(--amber-2)}",
    ".rd-hero{display:flex;flex-direction:column;align-items:center;gap:4px;padding:18px 12px;border-radius:var(--r-xl);text-align:center;",
    "background:linear-gradient(180deg,var(--ds-amber-soft),transparent);border:1px solid var(--ds-border)}",
    ".rd-hero b{font:400 var(--fs-44)/1.05 var(--display);color:var(--amber-2)}.rd-hero small{font-size:var(--fs-14);color:var(--ds-text-2)}",
    ".rd-aw{display:grid;grid-template-columns:1fr 1fr;gap:8px}",
    ".rd-aw div{display:flex;flex-direction:column;gap:2px;padding:10px;border-radius:var(--r-md);background:var(--ds-card);text-align:center}",
    ".rd-aw small{color:var(--ds-text-2);font-size:var(--fs-12)}.rd-aw b{font-size:var(--fs-16)}",
    ".rd-recap li{flex-wrap:wrap}.rd-recap .rd-sc{flex:1 1 100%;font-weight:700}",
    ".rd-lock.done{opacity:.85}",
    "@media (prefers-reduced-motion: reduce){.rd-thumb{transition:none}.rd-sweep{display:none}.rd-st{visibility:visible;animation:none!important}}"
  ].join("");
  function css() {
    if (document.getElementById("rd-css")) return;
    var s = document.createElement("style"); s.id = "rd-css"; s.textContent = CSS; document.head.appendChild(s);
  }

  /* ---------- small parts ---------- */
  function ends(d) {
    var sc = trScale((d.pub || {}).scale);
    return el("div", { class: "rd-ends" }, [el("b", { "data-gi": "left", text: sc[0] }), el("b", { "data-gia": "right", text: sc[1] })]);
  }
  function kick(d) {
    var pub = d.pub || {};
    return el("div", { class: "pt-kick2", "data-gi": "radar", text: F(L("Runda {0}/{1}", "Round {0}/{1}"), d.round, pub.rounds || "?") + " · " + (modeOf(d) === "lag" ? L("Lag", "Team") : L("Var och en", "Each alone")) });
  }
  function avatar(name, cls) { return S() ? S().avatar(name, cls) : el("span", { class: cls || "", text: String(name || "?").charAt(0) }); }
  function hands(d) {
    var hs = ((d.pub || {}).hands || []).filter(function (h) { return h && h.name; });
    if (!hs.length) return null;
    return el("div", { class: "rd-hands", "aria-label": L("Har vridit radarn", "Turned the radar") }, [el("span", { text: L("Vid ratten:", "At the wheel:") })].concat(hs.map(function (h) {
      return avatar(h.name);
    })));
  }
  function zones(tg, stageCls) {
    var out = [];
    BANDS.slice().reverse().forEach(function (b) {
      var lo = Math.max(0, tg - b[0]), hi = Math.min(100, tg + b[0]);
      out.push(el("div", { class: "rd-z rd-z" + b[1] + (stageCls || ""), style: "left:" + lo + "%;width:" + (hi - lo) + "%", "aria-hidden": "true" }));
    });
    [[0, "4"], [-5.5, "3"], [5.5, "3"], [-10.5, "2"], [10.5, "2"]].forEach(function (x) {
      var at = tg + x[0];
      if (at >= 1 && at <= 99) out.push(el("div", { class: "rd-zl" + (stageCls || ""), style: "left:" + at + "%", text: x[1] }));
    });
    return out;
  }

  /* ---------- the dial (T10-04 / T10-07 / T10-08) ---------- */
  // o = {val (null = no thumb), ro (read only), target (draw the bands), onMove(v, final), who (initial on the thumb), label, from (animate from)}
  function dial(o) {
    var val = o.val == null ? null : clamp(o.val), hold = false, lastTick = val == null ? null : Math.floor(val / 10);
    var tv = el("span", { class: "rd-tv" }), thumb = el("div", { class: "rd-thumb", "aria-hidden": "true" }, [tv, el("i", { text: o.who || "" })]);
    var bar = el("div", { class: "rd-bar", role: o.ro ? "img" : "slider", tabindex: o.ro ? null : "0", "aria-label": o.label || L("Radarn", "The radar"),
      "aria-valuemin": o.ro ? null : "0", "aria-valuemax": o.ro ? null : "100" });
    if (o.target != null) zones(o.target).forEach(function (z) { bar.appendChild(z); });
    var hint = o.ro || val != null ? null : el("div", { class: "rd-hint", text: L("Tryck eller dra på radarn", "Tap or drag the radar") });
    if (hint) bar.appendChild(hint);
    bar.appendChild(thumb);
    var wrap = el("div", { class: "rd-dial" + (o.ro ? " ro" : "") }, [bar]);
    function paint(v) {
      thumb.hidden = v == null;
      if (v != null) { thumb.style.left = v + "%"; tv.textContent = String(v); }
      if (!o.ro) { if (v == null) bar.removeAttribute("aria-valuenow"); else bar.setAttribute("aria-valuenow", String(v)); }
    }
    function set(v, final) {
      v = clamp(v);
      var t = Math.floor(v / 10);
      if (lastTick != null && t !== lastTick) feel("tap");   // a light tick every 10 (says nothing about the target)
      lastTick = t;
      if (hint) { hint.remove(); hint = null; }
      if (v !== val || final) { val = v; paint(v); if (o.onMove) o.onMove(v, !!final); }
    }
    function fromX(x) { var r = bar.getBoundingClientRect(); return r.width ? (x - r.left) / r.width * 100 : 50; }
    function holdOn(v) { hold = v; wrap.classList.toggle("drag", v); if (K && K.R) { K.R.hold = v; if (!v && K.R.pending) { K.R.pending = false; setTimeout(render, 0); } } }
    if (!o.ro) {
      bar.addEventListener("pointerdown", function (e) { e.preventDefault(); try { bar.setPointerCapture(e.pointerId); } catch (x) {} holdOn(true); set(fromX(e.clientX)); });
      bar.addEventListener("pointermove", function (e) { if (hold) set(fromX(e.clientX)); });
      var up = function () { if (!hold) return; holdOn(false); if (val != null) set(val, true); };
      bar.addEventListener("pointerup", up); bar.addEventListener("pointercancel", up); bar.addEventListener("lostpointercapture", up);
      bar.addEventListener("keydown", function (e) {
        var step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[e.key];
        if (e.key === "Home") step = -100; if (e.key === "End") step = 100;
        if (!step) return;
        e.preventDefault(); set((val == null ? 50 : val) + step, true);
      });
    }
    // a move from another phone glides (the thumb starts where this phone saw it last)
    if (o.from != null && val != null && o.from !== val && !reduced()) {
      paint(clamp(o.from));
      requestAnimationFrame(function () { requestAnimationFrame(function () { paint(val); }); });
    } else paint(val);
    return { el: wrap, bar: bar, get: function () { return val; }, set: function (v) { if (!hold) { val = v == null ? null : clamp(v); paint(val); } } };
  }

  /* ---------- the team dial: send the moves, read the others' moves (Lag) ---------- */
  var T = { local: null, sent: null, timer: null, fp: null, busy: false, seen: {} };
  function flush() {
    if (T.timer) { clearTimeout(T.timer); T.timer = null; }
    var loc = T.local, R = K && K.R;
    if (!loc || !R || loc.key !== (R.d && rkey(R.d)) || T.sent === loc.key + ":" + loc.val) return Promise.resolve(null);
    T.sent = loc.key + ":" + loc.val;
    return K.A.rpc("olnu_vagen_dial", { p_room: R.id, p_val: String(loc.val) }).then(function (r) {
      if (r && r.error && /slow_down/.test(String(r.error.message || r.error))) K.toast(L("Lugn, ta det lite långsammare.", "Easy, a bit slower."), { id: "rd-slow" });
      return r;
    }, function () { return null; });
  }
  function sendDial(d, v, final) {
    T.local = { key: rkey(d), val: v, at: Date.now() };
    if (final) return flush();
    if (!T.timer) T.timer = setTimeout(flush, 300);
    return null;
  }
  // the newest dial value for this phone: my own move of the last 2.5 s wins over an older server answer
  function teamVal(d) {
    var dl = (d.pub || {}).dial, srv = dl && typeof dl === "object" && dl.val != null ? +dl.val : null, loc = T.local;
    if (loc && loc.key === rkey(d) && Date.now() - loc.at < 2500) return loc.val;
    return srv;
  }
  function fastPoll(on) {
    if (!on) { if (T.fp) { clearInterval(T.fp); T.fp = null; } return; }
    if (!T.fp) T.fp = setInterval(tickFast, 1000);
  }
  // the room poll is 2.5 s; while the team turns the dial this phone asks every 1 s. A new step (phase / round) is left to the room
  // poll (its buzz and toasts); a new dial value of the same step is drawn at once.
  function tickFast() {
    var R = K && K.R, d0 = R && R.d;
    if (!R || !d0 || d0.game !== "vagen" || d0.phase !== "guess" || modeOf(d0) !== "lag") { fastPoll(false); return; }
    if (T.busy || document.visibilityState === "hidden" || !K.A || !K.A.rpc) return;
    T.busy = true;
    var id = R.id;
    K.A.rpc("party_state", { p_room: id, p_v: R.v }).then(function (r) {
      T.busy = false;
      var R2 = K.R;
      if (!R2 || R2.id !== id || !r || r.error || !R2.d) return;
      var d = K.A.parseData ? K.A.parseData(r.data) : r.data;
      if (!d || d.same || d.req || d.closed || d.v == null || d.v <= R2.v) return;
      if (d.game_no !== R2.d.game_no || d.phase !== R2.d.phase || d.round !== R2.d.round || d.id !== R2.d.id) return;
      R2.v = d.v; R2.d = d; render();
    }, function () { T.busy = false; });
  }
  function lastSeen(d, v) { var k = rkey(d), old = T.seen[k]; T.seen = {}; T.seen[k] = v; return old; }

  /* ---------- clue ---------- */
  function seerClue(main, d, foot) {
    var pr = d.priv || {};
    main.appendChild(el("div", { class: "pt-stage" }, [kick(d), H(L("Du är siaren", "You are the seer"), null, "ball")]));
    main.appendChild(P(L("Bara du ser målet. Säg EN ledtråd högt som pekar dit. Inga siffror!", "Only you see the target. Say ONE clue out loud that points there. No numbers!")));
    main.appendChild(tips([L("Säg en sak, ett djur eller en känsla. Inte ett ord från skalan.", "Say a thing, an animal or a feeling. Not a word from the scale."),
      L("Ingen mimik. Inga siffror. Inget \"lite till höger\".", "No faces. No numbers. No \"a bit to the right\"."),
      L("Mitt i prick = 4 poäng, nära = 3, i närheten = 2.", "Spot on = 4 points, close = 3, near = 2.")]));
    var low = el("div", { class: "rd-low" }, [el("div", { class: "rd-card" }, [ends(d), dial({ val: null, ro: true, target: pr.target, label: L("Målet på radarn", "The target on the radar") }).el])]);
    main.appendChild(low);
    (foot || low).appendChild(btn(L("Ledtråden är sagd", "The clue is said"), "pt-go pt-xl", function () { act("done"); }, { "data-gi": "ok" }));
  }
  function guesserClue(main, d) {
    var pub = d.pub || {};
    main.appendChild(el("div", { class: "pt-stage" }, [kick(d), el("div", { class: "pt-turn" }, [el("span", { "data-gi": "ball", text: L("Siaren", "The seer") }),
      el("b", { text: pub.psy_name || "?" }), el("span", { text: L("säger en ledtråd", "says a clue") })])]));
    main.appendChild(P(modeOf(d) === "lag" ? L("Lyssna. Sedan vrider ni EN radar tillsammans. Prata ihop er!", "Listen. Then you turn ONE radar together. Talk it through!")
      : L("Lyssna. Sedan gissar var och en på sin telefon.", "Listen. Then each of you guesses on your own phone."), "pt-mute"));
    main.appendChild(how(d));
    main.appendChild(el("div", { class: "rd-low" }, [el("div", { class: "rd-card" }, [ends(d), dial({ val: null, ro: true }).el])]));
  }
  function tips(list) { return el("ul", { class: "rd-tips" }, list.map(function (t) { return el("li", { text: t }); })); }
  function how(d) {
    var lag = modeOf(d) === "lag";
    return el("ol", { class: "rd-tips", "aria-label": L("Så spelar ni", "How to play") }, [
      el("li", { text: L("Siaren säger en ledtråd.", "The seer says a clue.") }),
      el("li", { text: lag ? L("Ni vrider EN radar tillsammans. Prata!", "You turn ONE radar together. Talk!") : L("Var och en drar sin egen radar.", "Each of you drags your own radar.") }),
      el("li", { text: lag ? L("Alla låser samma läge.", "Everybody locks the same spot.") : L("Lås din gissning.", "Lock your guess.") }),
      el("li", { text: L("Radarn visar målet på allas telefoner.", "The radar shows the target on every phone.") })]);
  }
  function hostClue(main, d, foot) {
    var pub = d.pub || {};
    main.appendChild(el("div", { class: "pt-stage" }, [kick(d), P(L("Siare:", "Seer:"), "pt-mute"), el("div", { class: "pt-huge", text: pub.psy_name || "?" }),
      P(L("ser målet på sin telefon och säger EN ledtråd.", "sees the target on their phone and says ONE clue."))]));
    main.appendChild(how(d));
    main.appendChild(el("div", { class: "rd-low" }, [el("div", { class: "rd-card" }, [ends(d), dial({ val: null, ro: true }).el])]));
    foot.appendChild(btn(L("Alla gissar", "Everybody guesses") + " ›", "pt-go pt-xl", function () { act("next"); }));
  }

  /* ---------- guess ---------- */
  function lockBtn(text, on, fn, cls) {
    return btn(text, "pt-go pt-xl rd-lock" + (cls ? " " + cls : ""), fn, { "data-gi": on ? "lock" : null, disabled: on ? null : true });
  }
  function teamGuess(main, d) {
    var pr = d.priv || {}, dl = (d.pub || {}).dial || {}, v = teamVal(d), from = lastSeen(d, v), locked = pr.mine != null;
    main.appendChild(el("div", { class: "pt-stage sm" }, [kick(d), H(L("Vrid radarn tillsammans!", "Turn the radar together!")),
      P(L("Prata ihop er. När alla låser samma läge visas målet.", "Talk it through. When everybody locks the same spot, the target shows."), "pt-mute")]));
    var mid = el("div", { class: "rd-mid" }, [hands(d), progress(d), P(L("Flyttar någon radarn? Då låser alla igen.", "Somebody moves the radar? Then everybody locks again."), "pt-mute")]);
    main.appendChild(mid);
    var lock = null;
    function lockText(x) { return locked ? L("Låst. Väntar på laget…", "Locked. Waiting for the team…") : x == null ? L("Vrid radarn först", "Turn the radar first") : F(L("Lås på {0}", "Lock at {0}"), x); }
    var dd = dial({ val: v, from: from, who: dl.name && v === +dl.val ? String(dl.name).charAt(0).toUpperCase() : "", label: L("Lagets radar", "The team radar"),
      onMove: function (x, final) {
        sendDial(d, x, final); lastSeen(d, x);
        if (lock && !locked) { lock.textContent = lockText(x); lock.disabled = false; lock.setAttribute("data-gi", "lock"); }
      } });
    lock = lockBtn(lockText(v), v != null && !locked, function () {
      var x = dd.get(); if (x == null) return;
      Promise.resolve(flush()).then(function () { feel("vote", lock); act("slide", x); });
    }, locked ? "done" : "");
    main.appendChild(el("div", { class: "rd-low" }, [el("div", { class: "rd-card" }, [ends(d), dd.el]), lock]));
    fastPoll(true);
  }
  function soloGuess(main, d) {
    var pr = d.priv || {}, R = K.R, k = rkey(d);
    var v = R.slide != null && R.slideKey === k ? R.slide : (pr.mine != null ? +pr.mine : null);
    main.appendChild(el("div", { class: "pt-stage sm" }, [kick(d), H(L("Dra dit ledtråden pekar!", "Drag to where the clue points!"))]));
    main.appendChild(el("div", { class: "rd-mid" }, [P(L("Lås när du är säker. Du kan ändra tills alla har låst.", "Lock when you are sure. You can change it until everybody has locked."), "pt-mute"), progress(d)]));
    var lock = null;
    var dd = dial({ val: v, label: L("Din gissning", "Your guess"), onMove: function (x) {
      R.slide = x; R.slideKey = k;
      if (lock) { lock.disabled = false; lock.setAttribute("data-gi", "lock"); lock.textContent = pr.mine != null ? K.text.locked(pr.mine) : F(L("Lås på {0}", "Lock at {0}"), x); }
    } });
    lock = lockBtn(pr.mine != null ? K.text.locked(pr.mine) : v == null ? L("Dra radarn först", "Move the radar first") : F(L("Lås på {0}", "Lock at {0}"), v), v != null,
      function () { var x = dd.get(); if (x != null) { feel("vote", lock); act("slide", x); } });
    main.appendChild(el("div", { class: "rd-low" }, [el("div", { class: "rd-card" }, [ends(d), dd.el]), lock]));
  }
  // the seer (and the host's big screen) during the guess: read only; the seer sees the target AND the team dial live
  function watchGuess(main, d, seer) {
    var pr = d.priv || {}, lag = modeOf(d) === "lag", v = lag ? teamVal(d) : null;
    main.appendChild(el("div", { class: "pt-stage sm" }, [kick(d), H(seer ? L("Håll pokeransiktet!", "Keep a poker face!") : lag ? L("Laget vrider radarn", "The team turns the radar") : L("Dra reglaget på er telefon!", "Drag the dial on your phones!"), "xl")]));
    if (seer) main.appendChild(P(lag ? L("Laget vrider. Du får inte säga något mer.", "The team is turning. You may not say anything more.") : L("De gissar nu. Inga ledtrådar till.", "They are guessing. No more clues."), "pt-mute"));
    main.appendChild(el("div", { class: "rd-mid" }, [lag ? hands(d) : null, progress(d)]));
    main.appendChild(el("div", { class: "rd-low" }, [el("div", { class: "rd-card" }, [ends(d), dial({ val: v, from: lag ? lastSeen(d, v) : null, ro: true, target: seer ? pr.target : null }).el])]));
    if (lag) fastPoll(true);
  }

  /* ---------- reveal on every phone (T10-02 / T10-03) ---------- */
  var STEPS = [0, 900, 1500, 2300], RUNS = {};
  function run(key) { if (!RUNS[key]) { RUNS = {}; RUNS[key] = { t0: Date.now(), fired: {} }; } return RUNS[key]; }
  // a stage element: visible from step i; it animates when it shows while this phone looks (a redraw later shows it still)
  function stage(node, i, r) {
    var at = reduced() ? 0 : STEPS[i], left = at - (Date.now() - r.t0);
    node.classList.add("rd-st");
    if (left <= 0) node.classList.add("on");
    else setTimeout(function () { if (node.isConnected) node.classList.add("on", "anim"); }, left);
    return node;
  }
  function fire(r, i, fn) {
    var at = reduced() ? 0 : STEPS[i], left = Math.max(0, at - (Date.now() - r.t0));
    if (r.fired[i]) return;
    r.fired[i] = 1; setTimeout(fn, left);
  }
  function ptsText(p) { return p >= 4 ? L("BULLSEYE!", "BULLSEYE!") : p > 0 ? "+" + p : L("Miss", "Miss"); }
  function reveal(main, d) {
    var pub = d.pub || {}, me = d.me || {}, lag = modeOf(d) === "lag", tg = pub.target, r = run(rkey(d)), seer = pub.psy_k === me.k;
    var tp = lag ? (pub.team_pts != null ? +pub.team_pts : pts(pub.team_val, tg)) : null;
    var mine = (pub.guesses || []).filter(function (g) { return g.k === me.k; })[0];
    var big = lag ? tp : mine ? mine.pts | 0 : seer ? pub.psy_pts | 0 : null;
    main.appendChild(el("div", { class: "pt-stage sm" }, [kick(d), H(L("Radarn svarar…", "The radar answers…"))]));
    var bar = el("div", { class: "rd-bar", role: "img", "aria-label": F(L("Målet var {0}", "The target was {0}"), tg) });
    if (!reduced()) bar.appendChild(el("div", { class: "rd-sweep", "aria-hidden": "true" }));
    zones(tg).forEach(function (z) { bar.appendChild(stage(z, 1, r)); });
    if (lag && pub.team_val != null) bar.appendChild(el("div", { class: "rd-needle", style: "left:" + clamp(pub.team_val) + "%" }));
    if (!lag) marks(bar, pub.guesses || []);
    var card = el("div", { class: "rd-card" }, [ends(d), el("div", { class: "rd-dial ro" }, [bar])]);
    main.appendChild(card);
    var sub = lag ? (pub.team_val == null ? L("Ingen vred radarn: inga poäng.", "Nobody turned the radar: no points.") : F(L("Målet: {0} · Ni: {1}", "Target: {0} · You: {1}"), tg, pub.team_val))
      : F(L("Målet var {0}", "The target was {0}"), tg);
    var pt = el("div", { class: "rd-pts p" + (big == null ? "x" : big), role: "status", text: big == null ? F(L("Målet var {0}", "The target was {0}"), tg) : ptsText(big) });
    main.appendChild(stage(el("div", {}, [pt, el("div", { class: "rd-sub", text: sub + (!lag && seer ? " · " + F(L("Du som siare: +{0}", "You as the seer: +{0}"), pub.psy_pts | 0) : "") })]), 2, r));
    fire(r, 1, function () { sound("reveal"); });
    fire(r, 2, function () { if (big >= 4) { feel("win", pt); sound("win"); } else if (big > 0) feel("reveal", pt); });
    main.appendChild(stage(lag ? teamLine(d) : rows(d), 3, r));
  }
  // the guess marks under the bar: 1-letter avatars; marks closer than 8 go one level down (max 3 levels), so none hides another
  function marks(bar, gs) {
    var lv = [], deep = 0;
    gs.filter(function (g) { return g && g.name; }).slice().sort(function (a, b) { return a.val - b.val; }).forEach(function (g) {
      var v = clamp(g.val), l = 0;
      while (l < 2 && lv[l] != null && v - lv[l] < 8) l++;
      lv[l] = v; deep = Math.max(deep, l);
      var m = bar.appendChild(avatar(g.name, "rd-gm" + (l ? " l" + l : "")));
      m.style.left = v + "%"; m.setAttribute("title", g.name);
    });
    if (deep) bar.classList.add("lv" + deep);
  }
  function teamLine(d) {
    var pub = d.pub || {};
    return el("div", { class: "rd-card" }, [el("div", { class: "rd-team" }, [el("span", { text: L("Lagpoäng", "Team score") }), el("b", { text: (pub.team | 0) + " / " + (pub.team_max | 0) })]),
      hands(d), el("div", { class: "rd-sub", text: F(L("Siare: {0}", "Seer: {0}"), (d.pub || {}).psy_name || "?") })]);
  }
  // the names in rows, nearest first (T10-03); a missing name (a blocked player, 0557 scrub) is left out
  function rows(d) {
    var pub = d.pub || {}, tg = pub.target;
    var gs = (pub.guesses || []).filter(function (g) { return g && g.name; }).slice().sort(function (a, b) { return Math.abs(a.val - tg) - Math.abs(b.val - tg); });
    var list = el("ol", { class: "rd-rows" });
    gs.forEach(function (g) {
      list.appendChild(el("li", { class: "rd-row" + (g.k === d.me.k ? " me" : "") }, [avatar(g.name), el("span", { text: g.name }), el("small", { text: String(g.val) }), el("b", { text: (g.pts | 0) > 0 ? "+" + (g.pts | 0) : L("Miss", "Miss") })]));
    });
    if (pub.psy_name) list.appendChild(el("li", { class: "rd-row" }, [avatar(pub.psy_name), el("span", { text: F(L("{0} (siare)", "{0} (seer)"), pub.psy_name) }), el("small", { text: "" }), el("b", { text: "+" + (pub.psy_pts | 0) })]));
    return list;
  }

  /* ---------- end: team score, recap, awards (T10-12) ---------- */
  function rating(team, max) {
    var q = max ? team / max : 0;
    return q >= 0.75 ? L("Tankeläsare! Ni är på samma våglängd.", "Mind readers! You are on the same wavelength.") : q >= 0.5 ? L("Bra radar. Ni hittar varandra.", "Good radar. You find each other.")
      : q >= 0.25 ? L("Lite brus på radarn.", "A bit of noise on the radar.") : L("Radiotystnad. Revansch?", "Radio silence. Rematch?");
  }
  function awards(hist) {
    var best = null, eyes = 0;
    hist.forEach(function (h) { if ((h.pts | 0) >= 4) eyes++; if (h.psy_name && (!best || (h.pts | 0) > (best.pts | 0))) best = h; });
    return el("div", { class: "rd-aw" }, [
      el("div", {}, [el("small", { text: L("Bästa siaren", "Best seer") }), el("b", { "data-gi": "star", text: best && (best.pts | 0) > 0 ? best.psy_name + " (+" + (best.pts | 0) + ")" : "–" })]),
      el("div", {}, [el("small", { text: L("Bullseyes", "Bullseyes") }), el("b", { "data-gi": "target", text: String(eyes) })])
    ]);
  }
  function recap(hist) {
    var list = el("ol", { class: "rd-rows rd-recap", "aria-label": L("Rundorna", "The rounds") });
    hist.forEach(function (h) {
      var sc = trScale(h.scale);
      list.appendChild(el("li", { class: "rd-row" }, [el("span", { class: "rd-sc", text: (h.r | 0) + ". " + sc[0] + " – " + sc[1] }),
        el("small", { text: F(L("Mål {0}", "Target {0}"), h.target) + (h.val != null ? " · " + F(L("Ni {0}", "You {0}"), h.val) : "") + (h.psy_name ? " · " + F(L("Siare {0}", "Seer {0}"), h.psy_name) : "") }),
        el("b", { text: ptsText(h.pts | 0) })]));
    });
    return list;
  }
  function endView(main, d, foot, isHost) {
    var pub = d.pub || {}, hist = (pub.hist || []).filter(Boolean), lag = hist.length ? hist[0].mode === "lag" : modeOf(d) === "lag" && pub.team != null;
    fastPoll(false);
    if (lag) {
      main.appendChild(el("div", { class: "rd-hero" }, [el("small", { "data-gi": "radar", text: L("Lagpoäng", "Team score") }), el("b", { text: (pub.team | 0) + " / " + (pub.team_max | 0) }),
        el("p", { class: "pt-p", text: rating(pub.team | 0, pub.team_max | 0) })]));
      main.appendChild(awards(hist));
      main.appendChild(recap(hist));
      if (isHost) endHostFoot(foot, d);
      else if (S()) main.appendChild(S().wait({ text: F(L("Väntar på värden ({0})", "Waiting for the host ({0})"), d.host_name || "?"),
        sub: L("Hen väljer: kör igen eller byt spel.", "The host picks: play again or another game."), cls: "pt-waitcard" }));
      return;
    }
    var extra = hist.length ? el("div", { class: "rd-low" }, [awards(hist), recap(hist)]) : null;
    if (!isHost) { endPlayer(main, d, extra); return; }
    main.appendChild(winnerBanner(d, L("TANKELÄSARE", "MIND READER"), "ball"));
    main.appendChild(scoreboard(d, L("Slutställning", "Final standings")));
    if (extra) main.appendChild(extra);
    endHostFoot(foot, d);
  }

  /* ---------- lobby settings + start data ---------- */
  function opts(box, p, n) {
    loadPairs();
    box.appendChild(chipOpt(L("Läge", "Mode"), "vmode", ["lag", "solo"], p.vmode === "solo" ? "solo" : "lag", function (v) {
      return v === "lag" ? L("Lag: en radar", "Team: one radar") : L("Var och en", "Each alone");
    }));
    var ps = packs(), ids = ps.map(function (x) { return x.id; }), cur = ids.indexOf(p.vpack) >= 0 ? p.vpack : "mix";
    if (ps.length) box.appendChild(chipOpt(L("Tema", "Theme"), "vpack", ["mix"].concat(ids), cur, function (v) {
      var x = ps.filter(function (q) { return q.id === v; })[0];
      return x ? L(x.sv, x.en) : L("Blandat", "Mixed");
    }));
    box.appendChild(chipOpt(L("Rundor", "Rounds"), "vrounds", [0, 6, 10], p.vrounds == null ? 0 : p.vrounds | 0, function (v) {
      return v ? String(v) : F(L("1 var ({0})", "1 each ({0})"), Math.max(3, Math.min(12, n)));
    }));
  }
  // T10-05: only the pairs that are played are dealt (and marked used); the list of each theme has its own memory
  function start(data, p, names) {
    var rounds = p.vrounds ? p.vrounds | 0 : names.length, n = Math.max(3, Math.min(12, rounds | 0));
    var pk = packs().some(function (x) { return x.id === p.vpack; }) ? p.vpack : "mix";
    data.list = pick("vagen2:" + pk, packList(pk).map(function (x) { return x[0]; }), n);
    data.opts.rounds = rounds;
    data.opts.mode = p.vmode === "solo" ? "solo" : "lag";
  }

  /* ---------- the screens ---------- */
  var game = {
    p: function (main, d) {
      css();
      var pub = d.pub || {}, seer = pub.psy_k === (d.me || {}).k;
      if (d.phase !== "guess") fastPoll(false);
      if (d.phase === "end") { endView(main, d, null, false); return; }
      if (d.phase === "clue") { if (seer && (d.priv || {}).target != null) seerClue(main, d, null); else guesserClue(main, d); }
      else if (d.phase === "guess") { if (seer) watchGuess(main, d, true); else if (modeOf(d) === "lag") teamGuess(main, d); else soloGuess(main, d); }
      else if (d.phase === "score") { reveal(main, d); main.appendChild(P(L("Värden visar nästa siare…", "The host shows the next seer…"), "pt-mute")); }
    },
    h: function (main, d, foot) {
      css();
      var pub = d.pub || {}, seer = pub.psy_k === (d.me || {}).k;
      if (d.phase !== "guess") fastPoll(false);
      if (d.phase === "clue") {
        if (seer && (d.priv || {}).target != null) seerClue(main, d, foot);   // T10-06: the host is the seer: his target, no big-screen trap
        else hostClue(main, d, foot);
      } else if (d.phase === "guess") {
        watchGuess(main, d, seer);
        foot.appendChild(btn(L("Visa målet", "Show the target") + " ›", "pt-go pt-xl", function () { act("next"); }, { "data-gi": "target" }));
      } else if (d.phase === "score") {
        reveal(main, d);
        var last = d.round >= (pub.rounds | 0);
        foot.appendChild(btn(last ? L("Till resultatet", "To the results") + " ›" : L("Nästa siare", "Next seer") + " ›", "pt-go pt-xl", function () { act("next"); }, { "data-gi": last ? "flag" : null }));
      } else if (d.phase === "end") endView(main, d, foot, true);
    },
    stop: function () { fastPoll(false); if (T.timer) { clearTimeout(T.timer); T.timer = null; } T.local = null; RUNS = {}; }
  };
  game.opts = opts; game.start = start;
  // pure parts for tests
  game._t = { pts: pts, BANDS: BANDS, packList: packList, packs: packs, trScale: trScale, dial: dial };

  function make(k) {
    if (!K) { K = k; H = k.H; L = k.L; P = k.P; act = k.act; btn = k.btn; chipOpt = k.chipOpt; el = k.el; endHostFoot = k.endHostFoot; endPlayer = k.endPlayer; pick = k.pick; progress = k.progress; render = k.render; scoreboard = k.scoreboard; winnerBanner = k.winnerBanner; }
    loadPairs();
    return game;
  }
  (PN.partyGames = PN.partyGames || {}).vagen = make;
})();
