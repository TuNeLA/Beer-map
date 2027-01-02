/* PintsNow — PN.friendList: the friends who are out, one row each, with the answer in the row (lane card, 1 Jan 2027; R4 6.3).
   Used by "Ute nu" (the town pill, js/zones.js openOut) and "Här nu" (the "+N" disc on a bar, js/app-crowd.js hereNow) and in
   "16 dricker här" (js/app-crowd.js openCrowd).
   Before: a row had the name, a number of beers and a map button; a skål from here took 4 taps. Now: face, name, place + time, and
   the button Skål (1 tap). The row itself opens the friend card (js/friendcard.js), and the card shows the map.
   "Skåla med alla" = each friend gets his or her own skål (one call each), never the names of the others. A friend at 10 or more
   gets "Hör av dig" in place of Skål and is not part of "alla". A friend who only checked in (drives, drinks water) has no pin, so no Skål:
   "Säg hej" (a line in our chat, friendcard.js greet). The button says "alla" only when it is all: else "Skåla med 3" (polish2).
   Each row answers by itself: one call that fails takes only its own row back. The number of beers is not here: it is not needed. */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {};
  var STEP = 80;
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function ic(n) { try { return W.PNI && W.PNI.has(n) ? W.PNI.svg(n, "") : ""; } catch (e) { return ""; } }
  function esc(s) { return W.U ? W.U.esc(s) : String(s); }
  function store() { return !!(W.FX && W.FX.store && W.FX.store()); }
  function F() { return PN.friendCard; }
  function mk(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (tag === "button") e.type = "button"; return e; }

  // what one row may do: the same rules as the card (friendCard.plan)
  function act(x) {
    var b = x.b, p = F().plan({ pin: !!b, ci: !!x.ci, precise: b ? b.precise : false, n: b ? W.U.drinks(b) : 0, skaled: !!(b && b.i_skaled), write: !!(W.DM && W.DM.openWith) && (!!b || !F().twins(x.name)) });   // only a check-in, and two have that name: nobody knows whom we would write to
    return p.main === "greet" && F().greeted && F().greeted(x.name) ? "greeted" : p.main;
  }
  function left(fr) { return fr.filter(function (x) { return act(x) === "skal"; }); }
  // the friends who are out now, newest first (never by the number of drinks)
  function out() {
    var l = F().outList().map(function (b) { return { name: b.friend_name, b: b }; }).concat(F().ciList().map(function (x) { return { name: x.friend_name, ci: x._ci }; }));   // ciList: drives or drinks water: checked in, no pin (two with one name = two rows)
    return l.sort(function (p, q) { return String((q.b || q.ci).created_at || "") > String((p.b || p.ci).created_at || "") ? 1 : -1; });
  }
  function goBtn(x) {
    var b = mk("button", "fl-go"); paintGo(b, x);
    b.addEventListener("click", function () {
      var a = act(x);
      if (a === "skal") send(x, b.closest(".fl-row"), false);
      else if (a === "greet") {
        b.disabled = true; b.querySelector("span").textContent = L("Skickar…", "Sending…");
        F().greet(x.name).then(function (ok) { paintGo(b, x); var t = b.closest(".fl-row"), s = t && t.querySelector(".fl-t small"); if (s) s.replaceWith(sub(x, ok ? "" : L("Det gick inte iväg. Försök igen.", "It did not go through. Try again."))); });
      }
      else F().talk(x, b);   // to the id of the person, also when the pin is gone
    });
    try { if (W.FX && W.FX.hapticTrigger) W.FX.hapticTrigger(b); } catch (e) {}
    return b;
  }
  function paintGo(b, x) {
    var a = act(x), n = x.name;
    if (a === "greet" || a === "greeted") {   // no glass for a friend who does not drink
      b.className = "fl-go" + (a === "greeted" ? " done" : ""); b.disabled = a === "greeted"; b.hidden = false;
      b.innerHTML = ic(a === "greeted" ? "check" : "hand") + "<span>" + esc(a === "greeted" ? L("Hälsat", "Said hi") : L("Hej", "Hi")) + "</span>"; b.setAttribute("aria-label", a === "greeted" ? L("Du har hälsat på ", "You said hi to ") + n : L("Säg hej till ", "Say hi to ") + n);
      return;
    }
    b.className = "fl-go" + (a === "skaled" ? " done" : a === "skal" ? "" : " fl-plain"); b.disabled = a === "skaled"; b.hidden = !a;
    b.innerHTML = a === "skaled" ? ic("check") + "<span>" + esc(L("Skålat", "Cheered")) + "</span>" : a === "skal" ? ic(store() ? "hand" : "cheers") + "<span>" + esc(L("Skål", "Cheers")) + "</span>" :
      "<span>" + esc(a === "check" ? L("Hör av dig", "Check in") : L("Skriv", "Message")) + "</span>";
    b.setAttribute("aria-label", a === "skaled" ? L("Du har skålat med ", "You said cheers to ") + n : a === "skal" ? L("Skåla med ", "Cheers to ") + n : a === "check" ? L("Hör av dig till ", "Check on ") + n : L("Skriv till ", "Message ") + n);
  }
  function sub(x, bad) {
    var l = F().lineOf(x.b || null, x.ci), s = mk("small", bad ? "bad" : "");
    if (bad) { s.textContent = bad; return s; }
    if (x.here != null && x.b && l) {   // the list of one bar (js/app-crowd.js openCrowd): the place stands over the list, so the row says only since when
      var w = PN.since ? PN.since.line(x.b) : l.since; s.textContent = w.charAt(0).toUpperCase() + w.slice(1);
      return s;
    }
    s.appendChild(mk("span", null, esc(l ? l.place : ""))); if (l && l.since) { s.appendChild(document.createTextNode(" ")); s.appendChild(mk("span", null, "· " + esc(l.since))); }
    return s;
  }
  function row(x, cls) {
    var r = mk("div", "fl-row"), m = mk("button", "fl-main" + (cls ? " " + cls + "-row" : "")), av = mk("span", "fl-av", '<span class="fc-face">' + F().faceHTML(x.name) + "</span>"), t = mk("span", "fl-t");
    av.setAttribute("aria-hidden", "true"); if (x.b) r.setAttribute("data-id", String(x.b.id));
    t.appendChild(mk("b", null, esc(x.name) + (x.here ? ' <span class="fl-tag">' + x.here + "</span>" : ""))); /* x.here = the group that we share (html), beside the name */ t.appendChild(mk("span", "sr-only", x.b ? ". " : ". " + esc(L("Incheckad på ", "Checked in at ")))); t.appendChild(sub(x)); m.appendChild(av); m.appendChild(t);
    t.appendChild(mk("span", "sr-only", ". " + esc(L("Visa profil", "Show profile"))));   // the name of the button = what stands in the row
    m.addEventListener("click", function () { openCard(x); });
    r.appendChild(m); r.appendChild(goBtn(x)); r._x = x;
    if (x.b && x.b.i_skaled && PN.skalfx) PN.skalfx.row(av, true);
    return r;
  }
  function openCard(x) { if (x.b && F().open(x.b, { from: "list" })) return; if (W.PROFCARD) W.PROFCARD.open({ name: x.name, ci: 1, bar: x.ci ? x.ci.bar_id : null, is_me: false, live: true }); }
  // the list is closed when the "no" comes: a toast with the names (one for all rows), never silence
  var lost = [], lostT = 0;
  function tell(x, q) {
    lost.push(x.name); clearTimeout(lostT);
    lostT = setTimeout(function () { var l = lost; lost = []; if (PN.toast) PN.toast(l.slice(0, 2).join(", ") + (l.length > 2 ? " +" + (l.length - 2) : "") + ": " + PN.skalText(q), { err: true, id: "fc" }); }, 250);
  }
  // one skål from a row. silent = a later one of "alla": one clink for one tap
  function send(x, r, silent) {
    if (!x.b) return Promise.resolve(false);
    return PN.skalSend(x.b, { calm: true, silent: silent, wait: function () { var g = r && r.querySelector(".fl-go"); if (g) { g.disabled = true; g.querySelector("span").textContent = L("Skickar…", "Sending…"); } } }).then(function (q) {
      if (q.b) x.b = q.b;
      if (q.ok || q.why === "done") return q.ok;
      if (!r || !r.isConnected || (document.getElementById("sheet") || {}).hidden) { tell(x, q); return false; }
      var s = r.querySelector(".fl-t small"); if (s) s.replaceWith(sub(x, PN.skalText(q, true)));
      paintGo(r.querySelector(".fl-go"), x);
      return false;
    });
  }
  // every row that shows this friend changes in the same frame as the tap, and back when the server says no
  document.addEventListener("pn:skal", function (e) {
    var d = e.detail || {};
    document.querySelectorAll("#sheet-body .fl-row").forEach(function (r) {
      var x = r._x; if (!x || !x.b || String(x.b.id) !== String(d.id)) return;
      if (x.b.i_skaled !== d.on) x.b = Object.assign({}, x.b, { i_skaled: d.on });   // a poll made a new pin object meanwhile
      paintGo(r.querySelector(".fl-go"), x);
      var s = r.querySelector(".fl-t small.bad"); if (s && d.on) s.replaceWith(sub(x));
      if (PN.skalfx) PN.skalfx.row(r.querySelector(".fl-av"), d.on, true);
      var all = r.closest(".fl") && r.closest(".fl").querySelector(".fl-all"); if (all) paintAll(all);
    });
  });
  function paintAll(b) {
    var fr = b._fr(), n = left(fr).length, sk = fr.filter(function (x) { return /^skal/.test(act(x)); }).length, done = !n && sk > 0, all = sk === fr.length;   // all = every row takes a skål; else the number (a friend who drives gets none, and "Skålat med alla" was not true)
    b.hidden = !done && n < 2 && !b._on; b.disabled = !n;
    b.innerHTML = ic(done ? "check" : store() ? "hand" : "cheers") + "<span>" + esc(done ? L("Skålat med ", "Cheered with ") + (all ? L("alla", "all") : sk) : L("Skåla med ", "Cheers to ") + (all ? L("alla", "all") : n)) + "</span>";
    b.style.color = done ? "var(--ds-green-t)" : "";
  }
  /* fill(body, fr, o): the section. fr = [{ name, b | ci }], o = { title, cls } */
  function fill(body, fr, o) {
    o = o || {};
    var sec = mk("section", "fl" + (o.cls ? " " + o.cls : "")), ul = mk("div", "fl-list"), rows = [], head = mk("div", "fl-h"), all = mk("button", "fl-all");
    if (!fr.length) return null;
    head.appendChild(mk("h3", "ds-section-h", esc(o.title || L("Vänner ute", "Friends out"))));
    fr.forEach(function (x) { var r = row(x, o.cls); rows.push(r); ul.appendChild(r); });
    all._fr = function () { return rows.map(function (r) { return r._x; }); };
    all.addEventListener("click", function () {
      var l = rows.filter(function (r) { return act(r._x) === "skal"; }), still = W.SMOOTH && W.SMOOTH.reduced && W.SMOOTH.reduced(); if (!l.length) return;
      all._on = 1; all.disabled = true;
      l.forEach(function (r, i) { setTimeout(function () { send(r._x, r, i > 0).then(function () { paintAll(all); }); }, still ? 0 : i * STEP); });
    });
    head.appendChild(all); paintAll(all);
    sec.appendChild(head); sec.appendChild(ul); body.appendChild(sec);
    setTimeout(F().late, 250);
    return sec;
  }
  /* A list that stands open follows the truth (fixpeople: "Ute nu" said "ute sedan 21:06" with Skål two hours after she went home). After each map poll, and when
     the net goes or comes, it is built again in the same place, if somebody came, went, moved, or the data got old. now() = the rows as they are now,
     draw(body) = builds the sheet (it calls keep again), more() = what else the sheet shows */
  var open = null;
  function look(o) {
    return [old(), o.more ? o.more() : ""].concat(o.now().map(function (x) { var l = F().lineOf(x.b || null, x.ci), a = act(x); return [x.b ? x.b.id : "c" + (x.ci && x.ci.bar_id), x.name, a === "skaled" ? "skal" : a, l ? l.place + l.since : ""].join("~"); })).join("|");
  }
  function keep(body, now, draw, more) { open = { body: body, mark: body.firstElementChild, now: now, draw: draw, more: more }; open.s = look(open); }
  function follow() {
    var o = open, sh = document.getElementById("sheet"), b = o && o.body, s; if (!o) return;
    if (!o.mark || !o.mark.isConnected || !sh || sh.hidden) { open = null; return; }   // an other sheet stands there now
    s = look(o); if (s === o.s || [].some.call(b.querySelectorAll(".fl-go"), function (g) { return g.disabled && !g.classList.contains("done"); })) return;   // (a tap is on its way: after the next poll)
    var top = b.scrollTop, a = document.activeElement, r = a && b.contains(a) && a.closest(".fl-row"), id = r && r.getAttribute("data-id"), go = id && a.classList.contains("fl-go");
    open = null; b.innerHTML = ""; o.draw(b); b.scrollTop = top;
    r = id ? b.querySelector('.fl-row[data-id="' + id + '"]') : null; r = r && r.querySelector(go ? ".fl-go" : ".fl-main"); if (r) r.focus({ preventScroll: true });
  }
  ["offline", "online"].forEach(function (e) { W.addEventListener(e, function () { setTimeout(follow, 50); }); });
  // the face, the name and since when in a friend's row of the bar card (js/pnds.js friendRows): a tap opens the friend card (js/friendcard.js reads
  // data-fcopen). polish2, user test 2 Jan 2027: "Lisa 2 ikväll. I tap on her face and name. Nothing happens". av = the face (html), ci = only checked in
  function barFace(n, id, av, ci, b) {
    var t = ""; try { t = PN.since.line({ b: b || null, ci: ci || undefined, name: n }); } catch (e) {}
    t = t ? t.charAt(0).toUpperCase() + t.slice(1) : ci ? L("Incheckad", "Checked in") : L("Här nu", "Here now");
    return '<button type="button" class="pn-bs-fo" data-fcopen="' + id + '" data-fcname="' + esc(n) + '"' + (ci ? ' data-fcbar="' + esc(ci.bar_id) + '"' : "") + ">" + av + '<span class="pn-bs-ft"><b>' + esc(n) + '</b><small class="pn-bs-fs">' + (ci ? ic("pin-check") : "") + "<span>" + esc(t) + "</span></small></span></button>";
  }
  // nobody is out: say it, and one way forward (tonight's answers of the gang). No network, or the last polls failed: we do not know who is
  // out, and then we say that (lane offline's rule; its helper PN.fill.say draws the line when it is there)
  // old() = do the pins tell how it is NOW? "" = yes · "off" = no network · "slow" = the last polls failed, or no poll ever worked since the
  // start · "wait" = the first one is on its way. Then no text may say "not out": the row in Grupper (pnds.js), Vänner (invite.js, near.js),
  // the friend card and the town in "Ute nu" (zones.js) ask it too
  function old() {
    var none = !!PN.s && PN.s.firstLoadDone === false;
    if (navigator.onLine === false || (W.X8 && W.X8.off && W.X8.off())) return "off";
    if ((W.X8 && W.X8.stale && W.X8.stale()) || (none && PN.fill && PN.fill.bad && PN.fill.bad("poll_v2", "live_beers"))) return "slow";
    return none ? "wait" : "";
  }
  function empty(body) {
    var c = mk("section", "fl"), why = old();
    if (why === "wait") {   // the first seconds after the start: say that we ask, and draw the list when the answer is here
      if (PN.fill && PN.fill.say) PN.fill.say(c.appendChild(mk("div")), "wait"); body.appendChild(c);
      var n = 0, iv = setInterval(function () { if (!c.isConnected || ++n > 75) clearInterval(iv); else if (old() !== "wait") { clearInterval(iv); if (W.ZONES) W.ZONES.openOut(); } }, 400);
      return c;
    }
    if (why) {
      var q = { t: ["Vi vet inte vilka som är ute just nu", "We do not know who is out right now"], fn: function () { Promise.resolve(PN.refresh && PN.refresh(true)).then(function () { if (c.isConnected && W.ZONES) W.ZONES.openOut(); }); } }, d = c.appendChild(mk("div"));
      if (PN.fill && PN.fill.say) PN.fill.say(d, why, q);
      else { d.appendChild(mk("p", "fl-empty", esc(L(q.t[0], q.t[1]) + "."))); var r = mk("button", "btn btn-block fl-ask", esc(L("Försök igen", "Try again"))); r.addEventListener("click", q.fn); d.appendChild(r); }
      body.appendChild(c); return c;
    }
    c.appendChild(mk("p", "fl-empty", esc(L("Ingen av dina vänner är ute just nu.", "None of your friends are out right now."))));
    if (W.PNUI && W.PNUI.openIkvall) { var b = mk("button", "btn btn-block fl-ask", esc(L("Vilka ska ut ikväll?", "Who is going out tonight?"))); b.addEventListener("click", function () { try { W.PNUI.openIkvall(); } catch (e) {} }); c.appendChild(b); }
    body.appendChild(c);
    return c;
  }
  PN.friendList = { keep: keep, onPoll: follow, fill: fill, out: out, empty: empty, left: left, act: act, old: old, barFace: barFace };
})();
