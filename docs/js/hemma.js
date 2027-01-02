/* PintsNow — PN.home (lane home, 1 January 2027; research R8 2.2 + 6.A): ONE "I am home" for the whole app.
   Before: five signals that did not know each other, and "Jag är hemma" had no door since 12 November (commit 1f81680b). So the
   box "Kom alla hem?" the next morning named friends who slept safely at home.
   Now every signal ends in done(): "Jag är hemma" + Hemma in Min kväll (pnikv.js, pnui.js setIkv), the alarm "Är du hemma?" (gw.js),
   the end of Följ mig hem (hemfolj.js arrive) and auto-home (autohome.js act).
   done() = my answer is Hemma, the group list says "hemma 01:20" (mark_home), my pin goes away (stop_beer), I am checked out
   (check_out), and the group gets one push, once a night.
   Rules:
   - The group is told only after MY OWN tap (push). Auto-home and a finished walk tell nobody new (the walk tells the people who
     followed, as before).
   - Never "X is home" when it is not sure. When the phone can not see that I am at my saved home (no home saved, no position, far away, or
     still at the bar) ONE question comes first: doubt(). The question never says where my home is.
   - It is sent at once (the phone locks in the next second). "Ångra" on the card takes it back AND tells the group, because the push
     can not be called back. That line is tried until it has arrived (takeBack), and the text says "the group knows" only when it does.
   - No network: it is kept on the phone (olnu.homeSaid, .todo) and sent when the signal is back, until 05:00. The card says so.
   - Drinks that wait for the net (js/outbox.js) go out after "hemma". The server had no night before them, and a drink that arrives
     shows my pin again. So "hemma" goes once more when they are in: drinksIn(). A drink that I tap AFTER "hemma" = out again: drank().
   - The end of a live walk never waits in .todo: js/later.js keeps it on its own paper. So a restart of the app, a new drink or a new
     check-in can not lose it. Without it the friends go on following, and their alarm starts for a person in bed.
   Doors (no new button on the map): Min kväll (amber and first from 22:00, near home or on a walk), Ta dig hem, the Hem screen, the banner of
   Följ mig hem, and the Ute chip that asks "Hemma?" when it is late and I am not at a bar.
   PN.home = { arrived(via), done(via, o), undo(), onIkv(st), door(), row(homeRow, top), chip(), state(), doubt(facts), late(ms) }. */
(function () {
  "use strict";
  var W = window, D = document, PN = W.PN = W.PN || {};
  var KEY = "olnu.homeSaid", A = null, mem, sending = false, more = false, backing = false, redo = null, hurry = null, soon = [], ownIkv = false, cardUi = null, stored = true;
  var IN = "hemma", OUT = "ute";   // i18n: keys (the answers that PNUI.setIkv stores)
  var NEAR_M = 250, FIX_MS = 5 * 60e3, ROUGH_M = 150, MAX_GROUPS = 6;

  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function safe(f, d) { try { var v = f(); return v === undefined ? d : v; } catch (e) { return d; } }
  function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || "null"); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} return null; }
  function el(tag, cls, text) { var e = D.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function ic(n) { return safe(function () { return W.PNI.svg(n, ""); }, ""); }
  function log(x) { safe(function () { W.PNLOG.event("home", x); }); }   // never a place
  function api() { return A || (A = safe(function () { return W.PNDS._A(); }, null)); }
  function off() { return W.X8 && W.X8.off ? W.X8.off() : navigator.onLine === false; }   // the phone's flag can be wrong: it chooses the words, it never stops a call
  // A phone stops a page that is not on the screen: no timer runs, and no call that waits for the answer of an other one. What is sent at that moment goes in
  // a way that outlives the page (js/util.js lastCall). Else the normal way. fn = "notify-group" or a function of the database (hunt-safety-13, 2 Jan 2027)
  var leaving = false;
  function call(fn, body) {
    var a = api(), p = leaving || D.visibilityState === "hidden" ? safe(function () { return W.U.lastCall(fn, body); }, null) : null;
    return p || (fn === "notify-group" ? a.invoke(fn, body) : a.rpc(fn, body));
  }
  function live() { var a = api(); return !!(a && a.LIVE && (!a.authed || a.authed())); }
  function hhmm(ms) { return safe(function () { return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit" }).format(new Date(ms)); }, ""); }
  function minute(ms) { var p = hhmm(ms == null ? Date.now() : ms).split(":"); return (+p[0] || 0) * 60 + (+p[1] || 0); }
  function late(ms) { var m = minute(ms); return m >= 22 * 60 || m < 6 * 60; }

  /* ---------- what the phone knows ---------- */
  function walk() {   // my live walk, or null. kept = only its number is known (the app has just started, and no answer has come yet)
    var m = safe(function () { return W.HEMFOLJ._mine(); }, null); if (m) return m.live ? m : null;
    var id = safe(function () { return W.HEMFOLJ._keptId(); }, null); return id ? { id: id, live: true, kept: true } : null;
  }
  function ikv() { return safe(function () { var k = W.PNUI._ikvRaw(); return k && k.d ? k.d.mine || null : null; }, null); }
  function bar() { var c = safe(function () { return api().myCheckin(); }, null); return c && isFinite(c.lat) && isFinite(c.lng) ? c : null; }
  function out() {   // a drink, a check-in or a pin tonight, or a "hemma" that I have taken back
    var a = api(), r = ls(KEY); if (!a) return false;
    if (r && (r.undone || r.over) && r.n > Date.now()) return true;
    if (safe(function () { return !!a.myBeer(); }, false) || bar() || safe(function () { return W.OUTBOX.count(); }, 0) > 0) return true;   // also a drink that waits for the net: it is not in the count yet
    if (safe(function () { return W.U.drinks(PN.s.meState) > 0; }, false)) return true;   // only wine or cider tonight, and no pin: olnu.night counts beer only
    var n = safe(function () { return a.myNight(); }, null);
    return !!(n && (n.count | 0) > 0 && (!n.expires || n.expires > Date.now()));
  }
  function homeAt() { var h = safe(function () { return W.HOMEZONE.home(); }, null); return h && isFinite(h.lat) && isFinite(h.lng) ? h : null; }
  function fix() {   // the newest own position, at most 5 min old; a rough one (> 150 m) says nothing here
    var b = null, t = safe(function () { return W.HEMFOLJ._track().fix; }, null), F = W.FASTPOS && W.FASTPOS.last, c = F && F.pos && F.pos.coords;
    if (t && isFinite(t.lat)) b = { lat: t.lat, lng: t.lng, acc: +t.acc || 0, at: t.at };
    if (c && (!b || F.at > b.at)) b = { lat: c.latitude, lng: c.longitude, acc: +c.accuracy || 0, at: F.at };
    return b && Date.now() - b.at <= FIX_MS && b.acc <= ROUGH_M ? b : null;
  }
  function dist(a, b) { return W.U.haversine(a.lat, a.lng, b.lat, b.lng); }
  // the nearest bar within 60 m that is not closed now, also when I have not checked in there (reader, 2 Jan 2027: no question at a bar at 21:45)
  function barHere(f) {
    var l = f ? safe(function () { return W.BARS.around(f.lat, f.lng, 60).bars; }, []) || [] : [];
    l = l.filter(function (x) { var s = safe(function () { return W.OPPET.barStatus(x.bar); }, null); return !(s && s.open === false); }).sort(function (a, b) { return a.d - b.d; });
    return l[0] ? l[0].bar : null;
  }
  function facts(via) { var f = fix(); return { via: via || "", walk: !!walk(), home: homeAt(), fix: f, bar: bar(), near: barHere(f) }; }
  /* Pure (tests/unit/home-one.test.mjs). One tap is enough ONLY when the phone itself sees that I am at my saved home ("").
     Everything else asks one question first: "bar" = I stand at a bar: the one where I checked in, or any other that is open (x.near), also when my home is round the corner ·
     "far" = my saved home is more than 250 m away · "unknown" = no home is saved, or the phone has no position.
     Before 2 Jan 2027 a tap with no saved home was believed: one miss in the pub, and four phones read "hemma" (reader "safety" 2). */
  function doubt(x) {
    var f = x.fix, slack = f ? Math.min(100, f.acc || 0) : 0, h = f && x.home ? dist(f, x.home) : Infinity, b = f ? Math.min(x.bar ? dist(f, x.bar) : Infinity, x.near ? dist(f, x.near) : Infinity) : Infinity;
    if (b <= 60 + slack && b < h) return "bar";
    return h <= NEAR_M + slack ? "" : h < Infinity ? "far" : "unknown";
  }

  /* ---------- what I said tonight (on this phone) ---------- */
  function night() { return safe(function () { return +api().nightEnd(); }, 0) || 0; }
  function said() {
    var r = stored ? ls(KEY) : mem; if (r && (r.undone || r.over)) r = null;   // .undone = takeBack() has that one
    if (mem === undefined || !mem !== !r || mem && mem.at !== r.at) mem = r;   // read each time: an other open page of the app can have said "hemma", or taken it back
    if (mem && !(mem.n > Date.now())) { var x = mem; ls(KEY, null); mem = null; if (x.via !== "auto" && !x.wid && (x.todo || []).indexOf("mark") >= 0) unheard(); }   // after 05:00 a new night
    return mem || null;
  }
  // "Gruppen vet det inte än", and the net came after 05:00: the group never heard it. One line, when the person looks (after a walk js/later.js says it)
  function unheard() {
    if (D.hidden || !api()) { setTimeout(unheard, 2000); return; }
    say(L("Gruppen fick inte veta att du kom hem i natt. Skriv till dem.", "Your group did not hear that you got home last night. Write to them."), { ms: 9000, urgent: 1 });
  }
  function own() { var s = said(); return s && s.via !== "auto" ? s : null; }   // I said it myself. After auto-home the button stays: nobody has been told
  function save(x) { mem = x || null; ls(KEY, mem); stored = !mem || !!ls(KEY); paintDoors(); }   // stored: false = the storage of this phone is full or closed, then this page alone knows it
  function state() { var s = said(); return { out: out(), home: !!s, at: s ? s.at : null, pend: !!(s && waits(s)), via: s ? s.via : "" }; }
  function walkWaits(s) { return !!(s && s.wid) && safe(function () { return W.LATER.has("walk:" + s.wid); }, false); }
  function waits(s) { return s.todo.length > 0 || walkWaits(s); }
  function outSince(ms) {   // a check-in or a drink after that moment. Not olnu.night.lastTap: a beer that waited has the time when it arrived there
    var r = ls(KEY), q = safe(function () { return W.OUTBOX.list(); }, []);
    return !!(r && (r.undone || r.over) && r.at >= ms && r.n > Date.now()) || newer(bar(), ms, null) || q.some(function (x) { return x.at > ms; });
  }
  // Is this check-in from after that moment? It has the time of the phone at first and the time of the server after the next poll, and the
  // clock of a phone can be hours wrong. was = the check-in that I had then: the same one is newer only when both readings say so.
  function newer(c, ms, was) {
    if (!c) return false;
    var sk = safe(function () { return +W.X8.server().skew; }, 0) || 0, a = +c.at, b = a - sk;
    return (was && was.id === String(c.id) ? Math.min(a, b) : Math.max(a, b)) > ms + 60000;
  }
  function again() {   // a new check-in after "home" = I am out again (a new drink: drank, onBeerAccepted)
    var s = said(); if (s && newer(bar(), s.at, s.was && s.was.ci)) outAgain();
  }
  // Out again after a "hemma" that the server has: the group list, "Kom alla hem?" and the medals must forget it. unmark_home: a server that
  // does not have it yet answers "missing", and that counts as done.
  function went(s, k) { return s.went && s.went[k] || s.todo.indexOf(k) < 0 ? 1 : 0; }   // this step has left the phone
  function outAgain() {
    var s = said(); if (s && walkWaits(s)) safe(function () { W.LATER.put("walk", { id: s.wid, stop: 1 }); });   // the end of my walk still waits: it must not say "hemma" when it arrives
    save(null); if (!s) return;
    ls(KEY, { n: s.n, at: Date.now(), undone: 1, mark: went(s, "mark"), back: s.told > 0 || s.may || s.back ? 1 : 0 }); takeBack();
    safe(function () { W.AUTOHOME.again(); });   // I am really out again: when I come home, auto-home may say it once more (hunt-safety-3)
  }
  // Följ mig hem has started (js/hemfolj.js): who walks home is not home. The group list must not go on saying "hemma 01:20" (hunt-safety-15). My old pin stays away
  function walkOut() { if (!said()) return; outAgain(); API.quiet(OUT); }

  /* ---------- I said it ---------- */
  function ask(why) {
    var f = fix(), b = bar(), w = walk(); if (!(f && b && dist(f, b) <= 60 + Math.min(100, f.acc || 0))) b = barHere(f);
    var t = why === "bar" ? L("Telefonen tror att du är på " + (b && b.name || "en krog") + ".", "The phone thinks that you are at " + (b && b.name || "a bar") + ".")
      : why === "far" ? L("Telefonen tror att du inte är hemma än.", "The phone thinks that you are not home yet.")
      : fix() ? "" : L("Vi kan inte se var du är.", "We can not see where you are.");   // a good position but no saved home: no first sentence
    t += (t ? " " : "") + (w ? L("Säger du ja slutar dina vänner följa dig, och larmet stängs av.", "If you say yes, your friends stop following you and the alarm goes off.")
      : L("Säger du ja får gruppen veta att du är hemma.", "If you say yes, the group is told that you are home."));
    return PN.alarm.ask({ key: "home-sure", icon: "home", title: L("Är du hemma nu?", "Are you home now?"), text: t, yes: L("Ja, jag är hemma", "Yes, I am home"), yesIcon: "home", no: L("Nej, inte än", "No, not yet") });
  }
  // via: night (the button in Min kväll) · seg (the small Hemma there, when the button is away) · hs (Ta dig hem) · walk · alarm · stop
  function arrived(via, o) {
    o = o || {};
    if (!out() && !walk()) { quietIkv(IN); return Promise.resolve(false); }   // at home all evening: only my answer, no push
    if (own() && !walk() && (waits(own()) || !bar() && !safe(function () { return !!api().myBeer(); }, false))) { var s0 = own(); s0.at = Date.now(); save(s0); flush(); showCard({}); return Promise.resolve(true); }   // said before, or it is on its way: the card again, no second push. The time is new: a drink that is still on its way came before this tap
    var why = o.sure ? "" : doubt(facts(via));
    log({ act: "tap", via: via, why: why });
    if (!why || !PN.alarm) return Promise.resolve(go(via));
    return ask(why).then(function (yes) { log({ act: yes ? "yes" : "no", via: via, why: why }); return yes ? go(via) : false; });
  }
  function go(via) {
    closeSheets();
    return done(via, { push: true });   // also in a walk: done() writes its end down (js/later.js) before it goes out
  }
  function closeSheets() { var a = api(); safe(function () { if (a.sheetOpen()) a.closeSheet(); }); safe(function () { W.BOLD_HEM.close(); }); }
  // My answer in Min kväll, on this phone. It goes to the server with the rest (STEP.ikv, takeBack): with no network there was a red "Det gick
  // int'" from pnui.js over the card that says "Sparat". PNUI.setIkv is a switch: only when it changes something. null = no answer.
  function quietIkv(st) {
    var now = ikv(); if (now === (st || null)) return false;
    ownIkv = true; safe(function () { W.PNUI.setIkv(st || now, { local: true }); }); ownIkv = false; return true;
  }
  function sendIkv(st) { return call("ikvall_set", { p_st: st || null }); }
  // PNUI.setIkv asks here first: "Hemma" while I am out tonight = the real thing. true = handled here.
  function onIkv(st) {
    if (ownIkv) return false;
    if (st === IN && ikv() !== IN && (out() || walk())) { arrived("seg"); return true; }
    if (st === OUT && said()) { undo({ quiet: true, st: OUT }); return true; }
    return false;
  }

  /* ---------- the one end of all signals ---------- */
  // o = { push: tell the group, auto: nobody tapped, walk: a walk just ended (its viewers know), id + at: that end had waited in js/later.js }
  function done(via, o) {
    o = o || {};
    var a = api(), w = walk(); if (!a) return false;
    if (o.id && said()) { paintCard(); return !!(cardUi && cardUi.el.isConnected); }   // I had said it, all the rest is done or waits in .todo
    if (o.id && outSince(o.at)) return true;   // out again since that tap: only the walk has ended
    qClose();
    var b = bar(), was = { st: ikv(), ci: b ? { id: String(b.id), name: b.name, lat: +b.lat, lng: +b.lng, at: b.at } : null, pin: safe(function () { return !!a.myBeer(); }, false) };
    // pin: always. The server can have a beer, and a pin, that this phone has not heard of yet
    var todo = ["mark", "pin"]; if (b) todo.push("ci"); var group = o.push && !o.walk && !w ? 1 : 0; if (group) todo.push("push"); todo.push("ikv");   // after a walk the people who followed are told, as with a good network
    // What the server and the group have from before: a "hemma" of the same night (auto-home, or a walk), or an "Ångra" that has not arrived yet
    var old = said() || ls(KEY) || {}; if (!(old.n > Date.now())) old = {};
    var u = old.undone ? old : {}, p = old.was || {}, sent = old.went || {}; was = { st: p.st || was.st, ci: was.ci || p.ci || u.ci || null, pin: was.pin || !!p.pin || !!u.pin };
    save({ n: night() || Date.now() + 6 * 3600e3, at: Date.now(), via: via, todo: todo, was: was, told: null, back: old.back || u.text ? 1 : 0, may: u.text || old.may || old.told > 0 ? 1 : 0, went: { mark: u.mark || sent.mark ? 1 : 0, pin: u.pin || sent.pin ? 1 : 0, ci: u.ci || sent.ci ? 1 : 0 }, tell: group, wid: w && !o.walk ? w.id : null });
    quietIkv(IN);
    log({ act: "home", via: via, n: todo.join(",") });
    if (w && !o.walk) { safe(function () { W.LATER.put("walk", { id: w.id }).then(paintCard); }); safe(function () { W.HEMFOLJ._ended(); }); }   // it tries at once; the sharing is over on this phone
    flush(true);
    if (!o.auto || o.walk) { showCard(o); safe(function () { W.FX.unlock(); W.FX.sound.home(); }); }
    return true;
  }
  var STEP = {
    ikv: function () { return sendIkv(IN).then(chk); },
    mark: function () { return call("mark_home").then(chk); },
    pin: function () { return call("stop_beer").then(chk); },
    ci: function () { return call("check_out").then(chk).then(function () { safe(function () { W.U.ls.del("olnu.checkin"); }); }); },
    push: function (a) {
      if (!a.PUSH_ON) return Promise.resolve();
      var s = said(), had = s && s.may; if (s) { s.may = 1; ls(KEY, s); }   // from now on my friends can have it, also when no answer comes
      return call("notify-group", { event: "home" }).then(function (r) { if (r && r.error) throw r; var d = (r && r.data) || {}; if (s && said() === s) {
        s.told = +d.sent > 0 ? d.sent | 0 : 0; s.may = had && !s.told ? 1 : 0; ls(KEY, s);   // "sent 0" after a lost answer: the server sends it once a night, and the first one can have arrived (hunt-safety-17)
        if (!s.told && s.back && (s.lines = (s.lines | 0) + 1) < 6) return tell(L("Nu är jag hemma.", "I am home now.")).then(function (n) {   // the server sends this push once a night
          if (!n) throw { error: { message: "network" } };   // this step stays in the list
          if (said() === s) { s.told = n; s.back = 0; ls(KEY, s); }
        });
      } });
    }
  };
  function chk(r) { if (r && r.error && !(W.U.missing && W.U.missing(r.error))) throw r; return r; }   // an old server without the function: nothing to send
  function noNet(r) { return safe(function () { return W.LATER.isNet(r); }, false); }
  // Sends what is left, one step after the other. A step that fails stays in the list. fresh = right after the tap. It always tries, also
  // when the phone says "offline" (that can be wrong). The first step that gets no answer ends the round: the others would wait too.
  function flush(fresh, blocked) {
    var s = said(), a = api();
    // A person whom I have blocked with no network must not read "hemma": that block waits in js/later.js and goes first
    if (s && !blocked && safe(function () { return W.LATER.waiting("block"); }, 0) > 0) { var go1 = function () { flush(fresh, true); }; W.LATER.flush("online").then(go1, go1); return; }
    if (!s || !s.todo || !s.todo.length || sending || !live()) { if (fresh) paintCard(); return; }
    sending = true;
    var left = [], i = 0, list = s.todo.slice(), run = {};
    var start = function (k) {
      if (run[k]) return run[k];
      s.went = s.went || {}; if (!s.went[k]) { s.went[k] = 1; ls(KEY, s); }   // it may arrive although no answer comes back: "Ångra" must take it back too
      run[k] = Promise.resolve().then(function () { return STEP[k] ? STEP[k](a) : null; }); run[k].then(null, function () {}); return run[k];
    };
    hurry = function () { if (said() === s) list.slice(i).forEach(start); };   // the phone is locked now: the steps do not need each other, all go at once
    (function next() {
      if (i >= list.length || said() !== s) { sending = false; hurry = null; if (said() === s) end(left.length, left); else { overtaken(s, list[i - 1]); flush(); } return; }   // else: "Ångra", and perhaps "Jag är hemma" again, in the meantime
      var k = list[i++];
      start(k).then(next, function (r) { left.push(k); if (noNet(r)) { left = left.concat(list.slice(i)); i = list.length; } next(); });
    })();
    function end(n, l) {
      s.todo = l; save(s);
      if (!s.hooks && l.indexOf("mark") < 0) { s.hooks = 1; ls(KEY, s); safe(function () { PN.mods("onStopped", "home", { one: true }); }); }   // medals, points, the squad, the games
      safe(function () { a.updateCounts(); a.refresh(); });
      paintCard();
      if (more) { more = false; drinksIn(); return; }
      s.fails = n ? (s.fails | 0) + 1 : 0;
      if (n && s.fails < 4) setTimeout(flush, 20000);   // then onPoll tries once a minute, and "online" at once
    }
  }

  // "Ångra" came while step k was on its way. The server may have got the two in the wrong order: take that step back once more.
  function overtaken(s, k) {
    var r = ls(KEY), x = k === "mark" ? { mark: 1 } : k === "pin" && s.was.pin ? { pin: 1 } : k === "ikv" ? { st: ikv() || OUT } : null;
    if (!x || !r || !(r.undone || r.over) || !(r.n > Date.now()) || r.at < s.at) return;
    if (backing) { redo = Object.assign(redo || {}, x); return; }
    ls(KEY, Object.assign(r, x, { undone: 1, over: 0 })); takeBack();
  }
  function drinksIn() {   // my drinks have just arrived: all of it is safe to send twice
    var s = said(); if (!s) return;
    if (sending) { more = true; return; }   // that round started before they were in
    quietIkv(IN);   // a beer that arrives sets my answer to "Ute" (pnui.js onBeerAccepted)
    ["mark", "pin"].concat(s.tell && !(s.told > 0) ? "push" : [], "ikv").forEach(function (k) { if (s.todo.indexOf(k) < 0) s.todo.push(k); });
    save(s); flush();
  }
  function drank(at) { var s = said(); if (!s) return; if (at <= s.at || sofa()) drinksIn(); else outAgain(); }   // at = the tap (js/outbox.js, js/drinks.js)
  function sofa() { var f = fix(), h = homeAt(); return !!(f && h && dist(f, h) <= 40 + Math.min(60, f.acc)); }   // one more at my own home is no new evening: I am still home

  /* ---------- the card + undo ---------- */
  function firstTry(s) { return !s.todo.length && safe(function () { return W.LATER.list().some(function (j) { return j.key === "walk:" + s.wid && !j.n; }); }, false); }   // only the end of the walk is left, and it is on its way
  function lineNow(o) {
    var s = said(); if (!s) return "";
    if (waits(s) && off()) return L("Inget nät. Gruppen vet det inte än. Håll appen öppen, eller skicka sms.", "No signal. Your group does not know it yet. Keep the app open, or send a text.");   // it goes out only while the app is open: a locked phone sends nothing
    var walked = L("De som följde dig vet att du är hemma. Sov gott.", "The people who followed you know that you are home. Sleep well."); if (o.walk) return walked;
    if (waits(s)) return sending || firstTry(s) ? L("Säger till gruppen …", "Telling the group …") : L("Ingen kontakt med servern. Håll appen öppen, eller skicka sms.", "No contact with the server. Keep the app open, or send a text.");
    if (s.wid) return walked;
    if (s.told > 0) return L("Gruppen vet att du är hemma. Sov gott.", "Your group knows that you are home. Sleep well.");
    return s.told === 0 ? L("Det syns för gruppen att du är hemma. Sov gott.", "Your group can see that you are home. Sleep well.") : L("Sov gott.", "Sleep well.");
  }
  // ONE calm card (the look of the old night card, fx.css .hm-*). Plain words; it says only what is true right now.
  function showCard(o) {
    cardClose();
    D.querySelectorAll("#toasts .toast:not(.err):not([data-keep])").forEach(function (x) { if (!x.querySelector("button")) x.remove(); });   // the card is the one answer of this tap
    var c = el("div", "hm-card hm1-card"), b = el("div", "hm-box"), i = el("div", "hm-ic"), line = el("p", "hm-line", lineNow(o)), n = safe(function () { return W.FX.store() ? 0 : W.MYCOUNT._state().want | 0; }, 0);
    b.setAttribute("role", "dialog"); b.setAttribute("aria-modal", "true"); b.setAttribute("aria-label", L("Hemma", "Home"));
    i.setAttribute("aria-hidden", "true"); i.innerHTML = ic("home"); line.setAttribute("aria-live", "polite");
    b.appendChild(i); b.appendChild(el("h2", "hm-title", L("Skönt att du är hemma", "Good that you are home"))); b.appendChild(line);
    if (n > 0) b.appendChild(el("p", "hm1-n", n === 1 ? L("1 dryck ikväll", "1 drink tonight") : n + L(" drycker ikväll", " drinks tonight")));
    var way = el("div", "hm1-way"); b.appendChild(way);   // "Skicka sms", the big button while there is no contact (paintCard)
    var r = el("div", "hm-row"), ok = el("button", "btn btn-amber hm-ok", L("Godnatt", "Good night")); ok.type = "button"; ok.addEventListener("click", cardClose); r.appendChild(ok); b.appendChild(r);
    if (safe(function () { return PN.sos.state(); }, "")) { var so = el("button", "btn hm-ok hm1-sos", L("Ditt SOS pågår. Är du okej?", "Your SOS is on. Are you OK?")); so.type = "button"; so.addEventListener("click", function () { cardClose(); PN.sos.open(); }); b.appendChild(so); }   // home is not "okay": only she knows it. Her friends go on looking until she says so
    var u = el("button", "hm1-wrong"); u.type = "button"; u.appendChild(el("span", "", L("Inte hemma?", "Not home?"))); u.appendChild(el("b", "", L("Ångra", "Undo")));
    u.addEventListener("click", function () { cardClose(); undo(); }); b.appendChild(u);
    c.appendChild(b); c.addEventListener("click", function (e) { if (e.target === c) cardClose(); });
    cardUi = { o: o, el: c, line: line, way: way, ok: ok, key: function (e) { if (e.key === "Escape") cardClose(); } };
    D.addEventListener("keydown", cardUi.key); D.body.appendChild(c); paintCard();
    safe(function () { ok.focus({ preventScroll: true }); });
  }
  function cardClose() {
    var u = cardUi; if (!u) return; cardUi = null;
    D.removeEventListener("keydown", u.key); u.el.classList.add("hm-out"); setTimeout(function () { u.el.remove(); }, 220);
  }
  function paintCard() {
    var u = cardUi, s = said(); if (!u) return;
    var t = lineNow(u.o), stuck = !!s && waits(s) && (off() || !(sending || firstTry(s))) && !!W.LATER; if (t && u.line.textContent !== t) u.line.textContent = t;
    if (stuck === !!u.sms) return;   // no contact: a text message needs no data network
    u.sms = stuck; u.ok.classList.toggle("btn-amber", !stuck); if (!stuck) { u.way.style.minHeight = u.way.offsetHeight + "px"; u.way.textContent = ""; return; }   // the place stays free: "Ångra" must not come under a finger that goes to "Godnatt"
    u.way.textContent = ""; var b = el("button", "btn btn-amber hm-ok", L("Skicka sms", "Send a text")); b.type = "button"; b.addEventListener("click", W.LATER.sms); u.way.appendChild(b);
  }
  function groups(max) {   // null = we do not know (no network, no answer). [] = the server says: no group
    var a = api();
    return a.rpc("my_groups").then(function (r) { return r && !r.error && Array.isArray(r.data) ? r.data.filter(function (g) { return g && g.id && !g.dm && !g.ev && !g.evg; }).slice(0, max || MAX_GROUPS) : null; }, function () { return null; });
  }
  // One plain line in each of my groups + its chat push. Never stops for "Regler" (an unread rules sheet must not hold a safety line).
  // → how many groups have the line now (0 = nobody: no network, or the rules are not accepted). o = { noPush, groups: a list that is known,
  // left: [] = here come the groups that do not have it yet (no answer, or "not now"): "the group knows" is true only when it is empty (hunt-safety-10) }
  function tell(text, o) {
    var a = api(), quiet = !!(o && o.noPush);
    if (!live() || safe(function () { return W.SAFETY.needTerms("post_group_msg"); }, false)) return Promise.resolve(0);
    return (o && o.groups ? Promise.resolve(o.groups) : groups()).then(function (gs) {
      return Promise.all((gs || []).map(function (g) {
        var push = function () { var i = soon.indexOf(push); if (i < 0) return; soon.splice(i, 1); if (a.PUSH_ON && !quiet) nudge(g.id, 0); };
        var no = function (r) { var i = soon.indexOf(push); if (i >= 0) soon.splice(i, 1); if (o && o.left && noNet(r)) o.left.push(g); return 0; };
        soon.push(push);   // the phone is locked before the answer of the line is in: the push goes at that moment (leave)
        return call("post_group_msg", { p_group_id: g.id, p_body: text }).then(function (r) { if (!r || r.error) return no(r); push(); return 1; }, function () { return no(null); });
      }));
    }).then(function (l) { return l.reduce(function (x, y) { return x + y; }, 0); });
  }
  // The push of such a line. The server takes one in 30 s for a group. "Not now" = the same push once more when they are over: who runs to me with the phone in the pocket must hear "okej" (hunt-safety-18)
  function nudge(gid, n) {
    safe(function () { call("notify-group", { event: "msg", group_id: gid }).then(function (r) { if (r && r.data && r.data.reason === "slow_down" && n < 2) setTimeout(function () { nudge(gid, n + 1); }, 31e3); }, function () {}); });
  }
  function leave() {   // the phone is locked, or an other app is in front
    leaving = true; soon.slice().forEach(function (f) { f(); });
    if (!hurry && said() && said().todo.length) flush(); if (hurry) hurry();
    Promise.resolve().then(function () {}).then(function () { leaving = false; });
  }
  function say(text, o) { var a = api(); if (a) a.toast(text, Object.assign({ id: "home-undo", kind: "safety", ms: 5000 }, o)); }   // one line: the newer one takes its place
  var NOT_HOME = ["Jag är inte hemma än. Det blev fel nyss.", "I am not home yet. That was a mistake."];
  function walkOn() { return { ms: 15000, action: { label: L("Följ mig hem", "Walk me home"), fn: function () { safe(function () { W.HEMFOLJ.open({}); }); } } }; }
  // js/hemfolj.js gone(): I took "hemma" back while it was on its way, and the server had it all the same. The walk has ended, its alarm is off and the group
  // reads "hemma". The phone went on as if my friends still followed me. Now I am told, with the way back in one tap, and the group gets the line.
  // then() = it is written down here now (olnu.homeSaid .text): from then on the note of js/hemfolj.js is not needed (hunt-safety-19)
  function walkGone(then) {
    then = then || function () {}; if (said()) { then(); return; }
    say(L("Delningen är av, och dina vänner tror att du är hemma. Går du vidare? Starta den igen.", "Sharing is off, and your friends think that you are home. Do you walk on? Start it again."), Object.assign({ err: true, urgent: 1 }, walkOn()));
    (function put() {
      if (backing) { setTimeout(put, 500); return; }   // the first part of "Ångra" is on its way: after it
      if (said()) { then(); return; }
      var r = ls(KEY) || {}; if (!(r.n > Date.now())) r = { n: night() || Date.now() + 6 * 3600e3 };
      ls(KEY, Object.assign(r, { at: Date.now(), undone: 1, over: 0, back: 1, late: 0, tg: null, text: L(NOT_HOME[0], NOT_HOME[1]) })); then(); takeBack();
    })();
  }
  function undo(o) {
    o = o || {};
    var s = said(), a = api(); if (!s || !a) return;
    var goesOn = walkWaits(s); if (goesOn) { W.LATER.drop("walk:" + s.wid); safe(function () { W.HEMFOLJ._goOn(s.wid); }); }   // its end has not gone out: the friends still follow, as before the tap
    var was = s.was || {}, ended = !goesOn && (s.via === "walk" || !!s.wid), listed = s.todo.indexOf("mark") < 0 && !was.pin;   // no pin comes back: the group list would go on saying "hemma 01:20"
    var told = !o.quiet && (s.told > 0 || !!s.may || ended || listed);   // "Ut igen" is no mistake: my new answer and my pin tell it
    var st = o.st || (was.st && was.st !== IN ? was.st : OUT);
    save(null); log({ act: "undo", via: s.via }); quietIkv(st);
    var on = ended && !o.quiet ? walkOn() : {};
    if (on.action) say(L("Ångrat. Delningen är av. Går du vidare? Starta den igen.", "Undone. Sharing is off. Do you walk on? Start it again."), on);   // the walk has ended and its alarm is off: say it, with the way back in one tap
    else if (!o.silent) say(told ? L("Ångrat. Säger till gruppen …", "Undone. Telling the group …") : L("Ångrat. Du är ute igen.", "Undone. You are out again."));
    ls(KEY, { n: s.n, at: Date.now(), undone: 1, st: st, mark: went(s, "mark"), back: s.told > 0 || s.may || s.back ? 1 : 0, pin: was.pin ? went(s, "pin") : 0, ci: was.ci && !o.quiet && went(s, "ci") ? was.ci : null, text: told ? L(NOT_HOME[0], NOT_HOME[1]) : "" });
    takeBack().then(function (n) {
      if (!told || n === null) return;
      if (n === 0) say(L("Ångrat här, men gruppen tror att du är hemma. Vi försöker igen.", "Undone here, but your group thinks that you are home. We try again."), { ms: 12000, err: true, urgent: 1, action: on.action });
      else if (!ended) say(n > 0 ? L("Ångrat. Vi har sagt till gruppen att du inte är hemma.", "Undone. We told the group that you are not home.") : L("Ångrat. Du är ute igen.", "Undone. You are out again."));
    });
  }
  // "Ångra" must arrive too: if not, the group thinks that I am home. It waits in the place of "hemma" (olnu.homeSaid, .undone) until my pin is
  // back and one group has the line. A new "Jag är hemma" takes its place. → groups that have it, 0 = nobody, -1 = I have no group, null = nothing to do
  function backIn(c) {   // checked in again, as before the tap
    return api().rpc("check_in", { p_bar_id: c.id, p_bar_name: String(c.name || "").slice(0, 60), p_lat: c.lat, p_lng: c.lng }).then(function (r) {
      if (r && !r.error) safe(function () { W.U.ls.setJSON("olnu.checkin", { id: c.id, name: c.name, lat: c.lat, lng: c.lng, at: Date.now() - 1000, until: api().nightEnd() }); api().updateCounts(); });
      return r;
    });
  }
  function takeBack() {
    var r = ls(KEY), a = api(), kept = function () { var c = ls(KEY); return c && c.undone && c.at === r.at ? c : null; };
    if (!r || !r.undone || backing || !live()) return Promise.resolve(null);
    if (!(r.n > Date.now())) { ls(KEY, null); return Promise.resolve(null); }
    var spoke = function () { return (r.pin || r.ci) && safe(function () { return W.EXTRAS.ghostOn(); }, false); };
    if (spoke()) { r.pin = 0; r.ci = null; ls(KEY, r); }   // Spökläge came on in the meantime: "Ångra" never shows my pin or my bar again
    backing = true; var miss = [];
    var step = function (on, fn) { return on ? (typeof fn === "string" ? a.rpc(fn) : fn(on)).then(function (x) { return !(x && x.error && noNet(x)); }, function () { return false; }) : true; };
    return Promise.all([step(r.pin, "show_pin"),
      r.text ? groups().then(function (g) { if (g && r.tg) g = g.filter(function (x) { return r.tg.indexOf(String(x.id)) >= 0; }); return g && !g.length ? -1 : g ? tell(r.text, { groups: g, left: miss }) : 0; }) : -1, step(r.mark, "unmark_home"), step(r.st, sendIkv), step(r.ci, backIn)]).then(function (v) {
      backing = false; if (spoke()) safe(function () { W.LATER.put("out", {}); W.LATER.put("ghost", {}); });   // it came on while these calls were on their way
      var c = kept(), added = redo; redo = null; if (!c) { drinksIn(); return null; }   // "Jag är hemma" again in the meantime: these calls may have come in after its own. Once more
      if (v[0] && c.pin || v[4] && c.ci) safe(function () { a.refresh(); });
      if (v[0]) c.pin = 0; if (v[4]) c.ci = null; if (v[1] && !miss.length) { c.text = ""; c.tg = null; } else if (v[1]) c.tg = miss.map(function (g) { return String(g.id); }); if (v[2]) c.mark = 0; if (v[3]) c.st = "";
      if (added) { Object.assign(c, added); setTimeout(takeBack, 0); }   // overtaken() added something while this was on its way
      var left = c.pin || c.text || c.mark || c.st || c.ci; ls(KEY, left ? c : { over: 1, n: c.n, at: c.at, back: c.back ? 1 : 0 });   // stays for the night: outSince(), and the next "hemma"
      if (r.late && r.text && v[1] > 0 && !miss.length) say(L("Nu vet gruppen att du inte är hemma.", "Now your group knows that you are not home."), { ms: 8000, urgent: 1 });
      if (c.text && !c.late) { c.late = 1; ls(KEY, c); }
      return miss.length ? 0 : v[1];   // one of my groups does not know it yet: "we try again"
    }, function () { backing = false; return 0; });
  }

  /* ---------- the alarm "Är du hemma?" (Följ mig hem, gw.js paintMine hands it over) ----------
     The server asked me and waits 30 s. No answer = the friends who follow get an alarm with my last place. It stands in PN.alarm,
     over everything, with sound. After the 30 s the card stays: "Dina vänner har fått ett larm", until I say that I am okay.
     An answer counts when the server HAS it. If it does not go through, the card comes back and says so: the clock there still runs. */
  var q = null;   // { id, kind, off, iv }
  function qClose() { if (!q) return; clearInterval(q.iv); q.off(); q = null; }
  // m = the timer of my walk or null; g = gw.js { skew(m), tick(), call, data, set(timer) }
  function question(m, g, lost) {
    var kind = m && m.alert_at ? "late" : m && m.reminded_at ? "ask" : "";
    if (!kind || !PN.alarm) { qClose(); return; }
    if (safe(function () { return W.LATER.has("walk:" + m.walk_id); }, false)) { qClose(); W.LATER.flush("poll"); return; }   // I have said it: the answer goes out with this contact, no question
    if (q && q.id === m.walk_id && q.kind === kind) return;
    if (kind === "late" && ls("olnu.homeLate") === m.walk_id + "@" + m.alert_at) return;   // closed by me before
    qClose();
    var id = m.walk_id, num = el("b", "al-n", "30"), p = el("p", "al-s");
    var retry = function () { if (!q) question(m, g, true); };
    if (lost) p.appendChild(el("b", "", L("Ditt svar gick inte fram. Tryck igen. ", "Your answer did not go through. Tap again. ")));
    var okay = function (then) {   // I answered: the alarm is off, the walk goes on
      qClose(); g.call("walk_timer_ok", { p_walk_id: id }).then(function (r) { if (noNet(r)) { retry(); return; } g.set(null); then(); });
    };
    var athome = function () {   // the end of the walk switches the alarm off too, and it has its own way through a bad network (js/later.js)
      qClose(); g.call("walk_timer_ok", { p_walk_id: id }).then(function (r) { if (!noNet(r)) g.set(null); });
      if (!walk()) safe(function () { W.LATER.put("walk", { id: id }); });   // the app has just been opened and does not know the walk yet
      arrived("alarm", { sure: true });
    };
    var closed = function () { ls("olnu.homeLate", id + "@" + m.alert_at); };
    var help = { t: L("Jag behöver hjälp", "I need help"), icon: "sos", cls: "red", fn: function () { qClose(); if (PN.sos) PN.sos.open({ via: "alarm" }); } };
    var two = el("div", "al-two"); two.appendChild(PN.alarm.btn(help)); two.appendChild(PN.alarm.btn(PN.alarm.call112()));
    var yes = { t: L("Ja, jag är hemma", "Yes, I am home"), icon: "home", cls: "pri big", fn: athome }, card;
    if (kind === "ask") {
      p.appendChild(D.createTextNode(L("Svara inom ", "Answer within "))); p.appendChild(num); p.appendChild(D.createTextNode(L(" s. Annars får dina vänner ett larm med din senaste plats.", " s. If not, your friends get an alarm with your last place.")));
      card = PN.alarm.card({ kind: "ask", icon: "home", title: L("Är du hemma?", "Are you home?"), body: [p], btns: [yes,
        { t: L("På väg, 15 min till", "On my way, 15 more min"), s: L("Allt är bra. Vi frågar igen.", "All is well. We ask again."), icon: "clock", fn: function () {
          qClose(); g.call("walk_timer_set", { p_walk_id: id, p_minutes: 15 }).then(function (r) { var d = g.data(r); if (noNet(r)) retry(); else if (d) { g.set(d); api().toast(L("Vi frågar igen kl ", "We ask again at ") + hhmm(Date.parse(d.due_at)) + ".", { id: "gw-more", kind: "safety", ms: 5000 }); } else g.tick(); });
        } }] });
    } else {
      p.appendChild(D.createTextNode(L("Du svarade inte i tid. De ser din senaste plats.", "You did not answer in time. They see your last place.")));
      card = PN.alarm.card({ kind: "quiet", icon: "bell", title: L("Dina vänner har fått ett larm", "Your friends got an alarm"), body: [p], btns: [
        { t: L("Jag är okej", "I am OK"), s: L("Dina vänner får veta.", "Your friends are told."), icon: "check", cls: "pri big", fn: function () { okay(function () { closed(); tellWalk(L("Jag är okej. Det var falskt larm.", "I am OK. It was a false alarm.")); }); } },
        { t: L("Jag är hemma", "I am home"), icon: "home", fn: function () { closed(); athome(); } }] });
    }
    card.appendChild(two);
    q = { id: id, kind: kind, off: PN.alarm(card, { key: "walk-ask", kind: "ask", tones: true }), iv: 0 };
    if (kind === "ask") {
      var left = function () {
        var s = Math.max(0, Math.ceil((Date.parse(m.reminded_at) + 30000 - (Date.now() + g.skew(m))) / 1000)); num.textContent = String(s);
        if (!s && q && q.id === id) { clearInterval(q.iv); setTimeout(function () { g.tick(); }, 1200); }
      };
      q.iv = setInterval(left, 1000); left();
    }
  }
  function tellWalk(text) {   // the group that the walk belongs to
    var a = api(), m = walk(), gid = m && m.group_id; if (!gid || safe(function () { return W.SAFETY.needTerms("post_group_msg"); }, false)) return;
    a.rpc("post_group_msg", { p_group_id: gid, p_body: text }).then(function (r) { if (r && !r.error && a.PUSH_ON) a.invoke("notify-group", { event: "msg", group_id: gid }); }, function () {});
  }

  /* ---------- doors ---------- */
  // At the right time = it is late (from 22:00), a walk is on, or the phone is at my saved home. Before that the big button is away: at 21:40 it
  // stood where "Ute" and "Kanske" stand, and a second, small "Hemma" stood just below it (reader "safety", home-a). Then the small one is the
  // way to say it, and it asks first. While the big one is here the small one is away (js/pnikv.js).
  function strong() { var f = fix(), h = homeAt(); return late() || !!walk() || !!(f && h && dist(f, h) <= NEAR_M); }
  function door() {   // the top of Min kväll. null = not out tonight, or too early
    if (!live()) return null;
    var s = own() || (out() || walk() ? null : said());
    if (s) {
      var d = el("div", "hm1-done"); d.innerHTML = '<span class="hm1-i" aria-hidden="true">' + ic("home") + "</span>";
      var t = el("span", "hm1-t"); t.appendChild(el("b", "", L("Du är hemma", "You are home")));
      t.appendChild(el("small", "", waits(s) ? L("Inte skickat än. Håll appen öppen.", "Not sent yet. Keep the app open.") : L("Sedan ", "Since ") + hhmm(s.at))); d.appendChild(t);
      var u = el("button", "hm1-undo", L("Ut igen", "Out again")); u.type = "button"; u.addEventListener("click", function (e) { e.stopPropagation(); undo({ quiet: true }); }); d.appendChild(u);
      return d;
    }
    if (!out() && !walk() || !strong()) return null;
    var b = el("button", "hm1-b hm1-now"); b.type = "button";
    b.innerHTML = '<span class="hm1-i" aria-hidden="true">' + ic("home") + "</span>";
    var x = el("span", "hm1-t"); x.appendChild(el("b", "", L("Jag är hemma", "I am home")));
    x.appendChild(el("small", "", L("Gruppen får veta. Din pin försvinner.", "Your group is told. Your pin goes away."))); b.appendChild(x);
    b.addEventListener("click", function (e) { e.stopPropagation(); arrived("night"); });
    return b;
  }
  // Ta dig hem (rundan.js): one row in the sheet's own look. FIRST (top = true) when the phone is at my home or a walk is on. Else (false)
  // after the ways home: I am still out then. The Hem screen (bold-hem.js) has it only when I am there.
  function row(make, top) {
    if (!live() || own() || (!out() && !walk())) return null;
    var f = fix(), h = homeAt(), there = !!walk() || !!(f && h && dist(f, h) <= NEAR_M); if (there !== !!top) return null;
    return make({ icon: "home", cls: "hs-athome", title: L("Jag är hemma", "I am home"), sub: L("Gruppen får veta", "Your group is told"), fn: function () { arrived("hs"); } });
  }
  /* ---------- "ej hemma än" + the morning box "Kom alla hem?" (after.js) ----------
     A name shows when somebody in that group is home for sure: a tap, the end of Följ mig hem, or auto-home at the door. If nobody is, the
     group does not use it, and the list named people who slept safely at home (R8 2.2). My own "hemma" counts too: in a group of two it is
     the only one there can be, and the other one is the person who is missing (review 1 Jan 2027, fault 9). Too many names cost a
     question the next morning. One name too few can cost much more. Pure. list = the rows of home_status. */
  function uses(list) { var u = {}; list.forEach(function (x) { if (x.home) u[x.group_id] = 1; }); return u; }
  function missing(list) {
    var u = uses(list), names = [];
    list.forEach(function (x) { if (u[x.group_id] && !x.is_me && x.was_out && !x.home && x.name && names.indexOf(x.name) < 0) names.push(x.name); });
    return names;
  }
  // The Ute chip asks "Hemma?" from 00:30 to 05:00 when I was out, said nothing, no walk is on and I do not stand at a bar.
  var chipAt = 0, chipWas = "";
  function chip() { if (Date.now() - chipAt > 15000) { chipAt = Date.now(); chipWas = chipNow(); } return chipWas; }
  function chipNow() {
    var m = minute(); if (!(m >= 30 && m < 300) || said() || walk() || !live() || !out() || ikv() === IN) return "";
    var f = fix(), b = bar();
    if (f && (b && dist(f, b) <= 60 + Math.min(100, f.acc) || safe(function () { return W.BARS.around(f.lat, f.lng, 40).bars.length > 0; }, false))) return "";
    if (!f && m < 120) return "";   // no position: wait until the bars have closed
    return L("Hemma?", "Home?");
  }
  function paintDoors() { chipAt = 0; safe(function () { W.PNIKV.paint(); }); }

  function wake() { setTimeout(function () { if (said()) flush(); else takeBack(); }, 800); }
  W.addEventListener("online", wake);
  D.addEventListener("visibilitychange", function () { if (D.hidden) leave(); else wake(); });
  W.addEventListener("pagehide", leave);
  var API = PN.home = { arrived: arrived, done: done,  undo: undo, walkGone: walkGone, walkOut: walkOut, call: call, onIkv: onIkv, quiet: function (st) { if (quietIkv(st)) safe(function () { sendIkv(st); }); }, question: question, door: door, row: row, chip: chip, state: state, doubt: doubt, facts: facts, late: late, tell: tell, groups: groups, hhmm: hhmm, uses: uses, missing: missing,
    drinksIn: drinksIn, drank: drank,
    _flush: flush, _said: said, _reset: function () { mem = null; ls(KEY, null); sending = more = backing = false; chipAt = 0; cardClose(); },
    init: function (a) { A = a; }, onAuthed: wake,
    onPoll: function () { again(); if (!said()) takeBack(); else if (said().todo.length) flush(); },
    onBeerAccepted: function (d, o) {   // a beer at home, or one that I had tapped before "hemma" (a slow answer), is no new evening: only my pin goes away again
      var s = said(); if (!s || (o && o.queued)) return;
      if (sofa() || safe(function () { return W.OUTBOX.endedAt(); }, 0) > 0 && W.OUTBOX.endedAt() <= s.at) drinksIn(); else outAgain();
    } };
  W.PNHOME = API;   // for the hook list (js/pn.js)
  if (PN.mod) PN.mod("PNHOME");
})();
