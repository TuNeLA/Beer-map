/* PintsNow — PN.joinFirst: the first thing after a join is a friend, not a map (lane start, 1 Jan 2027; research R11-start 6.5).
   Before: "Till kartan – se gänget", and a new person had to find a face on a map that he or she had never seen. Now the page says who of
   this group is out right now, and the big button says skål to that friend: the friend card (js/friendcard.js) opens with the answer in it.
   js/join.js calls place(o) after each repaint of its page. The row is there from the first moment (64 px), so nothing jumps.
     look   we ask                                    big: Till kartan – se gruppen
     out    "Lisa är ute", the place                  big: Skåla med Lisa      quiet: Till kartan
     none   "Ingen i Ludvika Lager är ute just nu."   big: Till kartan         quiet: Säg hej i gruppen (the words stand in the field, the person sends them)
     dunno  no answer in 6 s                          big: Till kartan         we say nothing that we do not know
   Rules: names only after the 18+ answer · a rough pin gives only the town (friendcard lineOf) · no number of drinks · who has had 10 or more
   gets no skål (friendcard plan) · a button that comes in the place of an other one takes no tap in its first 500 ms (hands.css .pn-arm).
   First a person, then a list: "Bli vän med alla" (release 26, js/suggest.js) and the question about notices wait until the card is closed.
   Styles: getapp.css part 3. Tests: tests/unit/start.test.mjs, tests/e2e/start-pw.js. */
(function () {
  "use strict";
  var W = window, D = document, PN = W.PN = W.PN || {}, EVERY = 400, MAX = 6000, GRACE = 900, ARM = 500, cur = null;
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function mk(tag, cls, text) { var n = D.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
  function F() { return PN.friendCard; }

  /* ---------- who (pure) ---------- */
  function inGroup(b, gid) { return (b.shared_groups || []).some(function (g) { return !!g && String(g.id) === String(gid); }); }
  function mayCheer(b) { return F().plan({ pin: true, precise: !!b.precise, n: W.U && W.U.drinks ? W.U.drinks(b) : 0, skaled: !!b.i_skaled, write: true }).main === "skal"; }
  // the friends of this group who are out: first the one for the big button (the newest that a skål is for), then the others, the newest first
  function outOf(gid, beers) {
    var l = F().outList(beers).filter(function (b) { return inGroup(b, gid); });
    l.sort(function (a, b) { var x = Date.parse(a.created_at) || 0, y = Date.parse(b.created_at) || 0; return y - x; });
    var first = l.filter(mayCheer)[0]; return first ? [first].concat(l.filter(function (b) { return b !== first; })) : l;
  }
  function title(l) {
    var a = l[0].friend_name, n = l.length - 1;
    return n < 1 ? a + L(" är ute", " is out") : n === 1 ? a + L(" och ", " and ") + l[1].friend_name + L(" är ute", " are out") : a + L(" och " + n + " till är ute", " and " + n + " more are out");
  }
  function where(l) { var p = F().lineOf(l[0]), t = p ? p.place : ""; return l.length > 1 && t && !/^(Ute|Out) /.test(t) ? l[0].friend_name + L(" är på ", " is at ") + t : t; }

  /* ---------- the row and the buttons ---------- */
  function row(c) {
    var r = c.row, t = mk("span", "jf-t"); r.textContent = ""; r.className = "jf jf-" + c.st;
    if (c.st === "look") {
      var g = mk("span", "jf-av"); g.appendChild(mk("i", "jf-g")); t.appendChild(mk("i", "jf-l")); t.appendChild(mk("i", "jf-l")); t.appendChild(mk("span", "sr-only", L("Ser efter vilka som är ute", "Looking for who is out")));
      r.appendChild(g); r.appendChild(t); return;
    }
    if (c.st === "out") {
      var av = mk("span", "jf-av"); av.setAttribute("aria-hidden", "true");
      c.list.slice(0, 3).forEach(function (b) { var f = mk("span", "fc-face"); f.innerHTML = F().faceHTML(b.friend_name); av.appendChild(f); });
      t.appendChild(mk("b", "", title(c.list))); t.appendChild(mk("small", "", where(c.list))); r.appendChild(av);
    } else t.appendChild(mk("b", "jf-p", c.st === "none" ? L("Ingen i ", "Nobody in ") + (c.o.name || L("gruppen", "the group")) + L(" är ute just nu.", " is out right now.") : L("Kartan visar vilka som är ute.", "The map shows who is out.")));
    r.appendChild(t);
  }
  function button(cls, text, icon, fn) {
    var b = mk("button", "btn ds-btn ds-btn-block jn-btn " + cls); b.type = "button";
    if (icon && W.PNI && W.PNI.has && W.PNI.has(icon)) { var i = mk("span", "jf-i"); i.setAttribute("aria-hidden", "true"); i.innerHTML = W.PNI.svg(icon); b.appendChild(i); }
    b.appendChild(mk("span", "", text)); b.addEventListener("click", fn); return b;
  }
  function store() { return !!(W.FX && W.FX.store && W.FX.store()); }
  function after(act, prev, n) { if (prev && prev.nextSibling !== n) act.insertBefore(n, prev.nextSibling); return n; }   // a button that stands right already is not moved: it keeps the focus and the finger
  function paint(c) {
    var act = c.o.act, go = c.go, b = c.st === "out" && mayCheer(c.list[0]) ? c.list[0] : null, at = act.querySelector(".jn-donebox"); if (!at) return;
    row(c);
    if (b && !c.big) c.big = button("btn-amber ds-btn-primary jf-go", L("Skåla med ", "Cheers to ") + b.friend_name, store() ? "hand" : "cheers", function () { cheer(c, b); });
    if (c.st === "none" && !c.hi) c.hi = button("ds-btn-secondary jf-hi", L("Säg hej i gruppen", "Say hi to the group"), "chat", function () { hello(c); });
    at = after(act, at, c.row); if (c.big) at = after(act, at, c.big);
    at = after(act, at, go); if (c.hi) after(act, at, c.hi);
    go.textContent = c.st === "look" ? L("Till kartan – se gruppen", "To the map – see the group") : L("Till kartan", "To the map");
    // one amber button: the skål, else "Öppna i Safari" (inside Messenger after a join, release 26), else the map
    var saf = act.querySelector(".ga-go"), amber = c.big || saf || go;
    [go, saf].forEach(function (x) { if (!x) return; x.classList.toggle("btn-amber", x === amber); x.classList.toggle("ds-btn-primary", x === amber); x.classList.toggle("ds-btn-secondary", x !== amber); });
  }
  function set(c, st, l) {
    c.st = st; c.list = l || []; if (!c.row.isConnected) return;   // the page is closed
    var act = c.o.act; act.classList.add("pn-arm"); setTimeout(function () { act.classList.remove("pn-arm"); }, ARM);
    paint(c);
  }
  function tick(c) {
    if (c.st !== "look") return;
    var now = Date.now(), l = c.gid ? outOf(c.gid) : [];
    if (l.length) { set(c, "out", l); return; }
    if (c.gid && !c.polled && PN.s && PN.s.lastPollAt > c.t0) c.polled = now;
    if (c.polled && now - c.polled >= GRACE) { set(c, c.o.out > 0 ? "dunno" : "none"); return; }   // one answer of the server after the join, and a second one had its time. The top of the page says "2 ute nu"? Then never "Ingen är ute"
    if (now - c.t0 >= MAX) { set(c, "dunno"); return; }
    setTimeout(function () { tick(c); }, EVERY);
  }
  // o = { act, id, code, name, out (the number at the top of the page), adult, close, api }. id = join_group; a member who opens the link again: my_groups knows it by the code
  function place(o) {
    var go = o.act && o.act.querySelector(".jn-tomap"); if (!go || !o.adult || PN.gameLink || !F()) return;   // a game link opens its game by itself
    if (!cur) {
      cur = { st: "look", list: [], t0: Date.now(), row: mk("div", "jf"), gid: o.id || "" }; cur.row.setAttribute("role", "status");
      var c = cur; if (!c.gid && o.api) o.api.rpc("my_groups", {}).then(function (r) { var gs = r && !r.error ? o.api.parseData(r.data) : null; (Array.isArray(gs) ? gs : []).forEach(function (g) { if (g && W.U.cleanCode(g.code) === o.code) c.gid = g.id; }); }, function () {});
      setTimeout(function () { tick(c); }, 0);
    }
    cur.o = o; cur.go = go; paint(cur);
    var code = o.act.querySelector(".jn-donebox .jn-code"), fold = o.act.querySelector(".jn-instfold"); if (code && fold) fold.appendChild(code);   // the code is for the app on the home screen: it stands with those steps
    var h = o.act.querySelector(".jn-done-h"); if (h && !cur.said) { cur.said = true; h.tabIndex = -1; try { h.focus({ preventScroll: true }); } catch (e) {} }   // a screen reader says "Du är med i …" first
  }

  /* ---------- the two ways on ---------- */
  function introUp() { var i = D.getElementById("intro"); return !!i && !i.hidden; }
  function sheetUp() { var s = D.getElementById("sheet"); return !!s && !s.hidden; }
  function onward(c, fn) {   // close the page; the introduction first when it comes (release 26 leaves it out), then fn
    holdAsks(); c.o.close(); var t0 = Date.now();
    (function wait() { var t = Date.now() - t0; if (t < 80 || introUp()) { if (t < 600000) setTimeout(wait, 80); return; } fn(); })();
  }
  function sheetGone() {
    return new Promise(function (res) { var seen = false, n = 0, iv = setInterval(function () { var up = sheetUp(); if (up) seen = true; n++; if ((seen && !up) || (!seen && n > 40)) { clearInterval(iv); res(); } }, 250); });
  }
  function holdAsks() {
    var S = W.SUGGEST, f = S && S.afterJoin;
    if (f) { S.afterJoin = function (g) { S.afterJoin = f; return sheetGone().then(function () { return f.call(S, g); }); }; return; }
    D.addEventListener("pn:group-joined", function h(e) {
      D.removeEventListener("pn:group-joined", h, true); e.stopImmediatePropagation();
      sheetGone().then(function () { D.dispatchEvent(new CustomEvent("pn:group-joined", { detail: e.detail })); });
    }, true);
  }
  function cheer(c, b) {
    onward(c, function () {
      var now = F().pinOf({ pin: b.id });
      if (!F().focus(b.id, now, "skal") && c.o.api && c.o.api.toast) c.o.api.toast(b.friend_name + L(" är inte ute längre.", " is not out any longer."), { id: "jn" });
    });
  }
  function hello(c) {
    onward(c, function () {
      if (!W.SOCIAL || !W.SOCIAL.openChatLink) return; W.SOCIAL.openChatLink(c.gid);
      var n = 0, iv = setInterval(function () {
        var i = D.getElementById("chat-inp"); if (!i && ++n < 60) return; clearInterval(iv);
        if (i && !i.value) { i.value = L("Hej! Nu är jag med.", "Hi! I\u2019m in."); i.dispatchEvent(new Event("input", { bubbles: true })); }
      }, 150);
    });
  }

  PN.joinFirst = { place: place, outOf: outOf, title: title, state: function () { return cur ? cur.st : ""; } };
})();
