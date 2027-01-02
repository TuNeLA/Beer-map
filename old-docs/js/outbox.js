/* PintsNow — OUTBOX (lane offline, 1 Jan 2027): the ONE queue for drinks, ÖL! and "Annat". window.OUTBOX = PN.outbox.
   Why: 4 drinks from a cellar with no signal: 1 arrived and 3 were gone with no word. The old queue (x8.js) sent one beer per
   10 minutes and dropped a beer after 90 minutes. "Annat" kept one drink for 20 minutes and tried once.
   1. A drink that cannot go out stays on this phone until the night ends (05:00), with the time of its tap. Max 10: the server takes 10
      a night afterwards (0567).
   2. Fresh (10 minutes or less): the normal way (post_beer_v2 / post_other_v2). Its place is still true, so it gets a pin.
   3. Older, or with no place: all of them in ONE call, add_late_drinks. They count tonight, the wait does not start, the pin does not move.
   4. Never twice. A set gets a key that is written down BEFORE the call (the same key = one add). A tap that went out and got no
      answer is looked up first: my last beer in the map poll, else my own night log (judge).
   5. Also a tap on a good network is written down before it goes out (begin / end): a phone that dies in that second loses nothing.
   6. Never in silence. The line on the map says "2 väntar på nät", then "2 kom fram" with a check (x8.js draws it). A drink that
      came too late is told once.
   7. The 10-minute wait counts from the tap (tapAt, app-poll.js applyMe). Min kväll shows the time of the tap (times, nightlog.js).
   On an iPhone nothing goes out while the app is closed: the texts say so. */
(function () {
  "use strict";
  var W = window, D = document, PN = W.PN = W.PN || {};
  var KEY = "olnu.outbox", TAP = "olnu.outbox.tap", TIMES = "olnu.outbox.times";
  var MAX = 10, SET = 5, FRESH = 10 * 60e3, COOL = 10 * 60e3, LEASE = 20e3, SKEW_OK = 5e3, SETTLE = 30e3, DONE_MS = 5e3;
  var KINDS = { rom: 1, vin: 1, cider: 1, drink: 1, shot: 1, whisky: 1, annat: 1, grogg: 1, bubbel: 1 };
  var tab = Math.random().toString(36).slice(2, 10), mem = null, live = false, sendBeer = null, busy = false, timer = 0, bootAt = Date.now();
  var noLate = false, noLog = false, came = 0, doneN = 0, doneT = 0, inNow = 0, ended = 0, trail = [];

  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function now() { return Date.now(); }
  function get(k) { try { return JSON.parse(W.localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function put(k, v) { try { if (v == null) W.localStorage.removeItem(k); else W.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function log(ev, o) { trail.push([now() % 1e7, ev, o || {}]); if (trail.length > 30) trail.shift(); try { W.PNLOG.event("ob." + ev, o || {}); } catch (e) {} }
  function srv() { return W.X8 && W.X8.server ? W.X8.server() : { me: null, skew: 0, at: 0 }; }   // the last good map poll
  function off() { return !!(W.X8 && W.X8.off && W.X8.off()); }
  function night(ms) { return W.U.next5am(new Date(ms + srv().skew)).getTime(); }   // 05:00 by the clock of the server
  function uuid() {
    if (W.crypto && W.crypto.randomUUID) return W.crypto.randomUUID();
    return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, function (c) { return (+c ^ W.crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16); });
  }

  /* ---------- the store ---------- */
  // Item: { id, k ("" = ÖL!), at, lat, lng, np (no place), precise, home, ghost, sent (1st send), end (last answer that did not come),
  //         key (its late call), fly (a tap on its way right now), tries, next, hold ("net" | "srv" | "cool"), lease }
  function all() {
    var q = mem || get(KEY);   // mem = storage is full or closed: the queue lives for this page only
    return Array.isArray(q) ? q.filter(function (x) { return x && x.id && isFinite(x.at); }) : [];
  }
  function save(q) { mem = put(KEY, q.length ? q : null) ? null : q.slice(); }
  function flying(x) { return (x.fly || 0) > now(); }
  function list() { var n = night(now()); return all().filter(function (x) { return !flying(x) && night(x.at) === n; }).sort(function (a, b) { return a.at - b.at; }); }
  function count() { return list().length; }
  function patch(id, f) { var q = all(); q.forEach(function (x) { if (x.id === id) f(x); }); save(q); }
  function drop(ids, why) {
    ids = [].concat(ids); var q = all();
    if (/^(ok|landed|dedupe)$/.test(why)) q.forEach(function (x) { if (ids.indexOf(x.id) >= 0) inNow = Math.max(inNow, x.at); });   // the newest tap that has arrived: finish()
    save(q.filter(function (x) { return ids.indexOf(x.id) < 0; })); log("drop", { why: why, n: ids.length }); cap();
  }
  function cap() { try { if (W.X8 && W.X8.cap) W.X8.cap(); } catch (e) {} }

  // o = { kind, lat, lng, precise, home, noPlace, ghost, at, sentAt }. No place (a cellar) = it still counts, with no pin.
  function make(o) {
    var has = isFinite(o.lat) && isFinite(o.lng) && o.lat != null && !o.noPlace, k = !o.kind || o.kind === "ol" || o.kind === "beer" ? "" : KINDS[o.kind] ? o.kind : "annat";
    var x = { id: uuid(), k: k, at: o.at > 0 ? +o.at : now(), ghost: !!o.ghost, sent: 0, tries: 0, next: 0 };
    if (area()) x.ar = 1;
    if (has) { x.lat = +o.lat; x.lng = +o.lng; x.precise = !!o.precise; x.home = !!o.home; } else x.np = 1;
    return x;
  }
  function tapped(k, at) { var t = get(TAP) || {}; t[k ? "o" : "b"] = at; put(TAP, t); }
  // the last tap of this kind that the server has no wait for (ms, 0 = none): the 10-minute rule counts from it
  function tapAt(k) { var t = (get(TAP) || {})[k ? "o" : "b"] || 0; return now() - t < COOL && t <= now() + 60e3 ? t : 0; }

  // Keep a drink. Returns { ok, full, n, id, text, undo }: text = the one line for this tap, undo = the "Ångra" button for it.
  function add(o) {
    sweep();
    if (count() >= MAX) { log("full", {}); return { ok: false, full: true, n: MAX, text: L("10 drycker väntar redan. Fler går inte att spara.", "10 drinks are waiting already. No more can be saved.") }; }
    var x = make(o); x.told = 1;   // the person has read "sparad": when it arrives, he hears that too
    if (o.sentAt > 0) { x.sent = +o.sentAt; x.end = now(); x.tries = 1; x.next = now() + backoff(1); x.hold = "net"; }
    save(all().concat(x)); tapped(x.k, x.at); log("keep", { k: x.k, n: count() });
    try { PN.home.drank(x.at); } catch (e) {}   // "Jag är hemma" and then a drink = out again (js/hemma.js)
    return kept(x);
  }
  function kept(x) {
    var n = count(); cap(); arm();
    return { ok: true, n: n, id: x.id, text: savedText(n, x.k), undo: x.sent ? null : { label: L("Ångra", "Undo"), fn: function () { undo(x.id); } } };
  }
  function savedText(n, k) {
    if (W.X8.why() === "down") return n > 1 ? L(n + " drycker är sparade. Servern är nere, de skickas sen.", n + " drinks saved. Our server is down, they go out later.")
      : k ? L("Drycken är sparad. Den räknas så fort servern är igång igen.", "Drink saved. Our server is down, it goes out later.") : L("Ölen är sparad. Den räknas så fort servern är igång igen.", "Beer saved. Our server is down, it goes out later.");
    if (n > 1) return L(n + " drycker är sparade. Öppna appen när du har nät.", n + " drinks saved. Open the app when you have signal.");   // an iPhone sends nothing while the app is closed
    return k ? L("Drycken är sparad. Den skickas när du har nät.", "Drink saved. It goes out when you have signal.") : L("Ölen är sparad. Den skickas när du har nät.", "Beer saved. It goes out when you have signal.");
  }
  // the place came after the tap was saved (a cellar: GPS can need 15 s, or never come)
  function place(id, p) {
    if (p && isFinite(p.lat) && isFinite(p.lng)) patch(id, function (x) { if (x.key) return; x.lat = +p.lat; x.lng = +p.lng; x.precise = !!p.precise; x.home = !!p.home; delete x.np; if (area()) x.ar = 1; });
  }
  function undo(id) {
    var x = all().filter(function (y) { return y.id === id; })[0]; if (!x || x.sent || x.key) return false;
    drop(id, "undo"); tapped(x.k, 0);
    try {   // the wait of this tap goes too
      if (x.k) { W.U.ls.del("olnu.otherCd"); W.EXTRAS.applyText(); } else { var m = PN.myNight() || {}; m.lastTap = 0; W.U.ls.setJSON("olnu.night", m); PN.tickCooldown(); }
    } catch (e) {}
    return true;
  }
  // A tap on a good network: written down before it goes out, gone when the answer is in. keep(id) = the answer did not come.
  function begin(o) { var x = make(o); x.sent = x.at; x.fly = now() + 25e3; save(all().concat(x)); return x.id; }
  function end(id) { var x = id && all().filter(function (y) { return y.id === id; })[0]; ended = x ? x.at : 0; setTimeout(function () { ended = 0; }, 0); if (x) drop(id, "done"); }
  function keep(id) {
    var x = all().filter(function (y) { return y.id === id; })[0]; if (!x) return null;   // judged meanwhile (the phone slept): nothing to say
    patch(id, function (y) { delete y.fly; y.end = now(); y.tries = 1; y.next = now() + backoff(1); y.hold = "net"; y.told = 1; });
    tapped(x.k, x.at); log("keep", { k: x.k, n: count(), sent: 1 });
    return kept(x);
  }

  // What was tapped before 05:00 and is still here after it can not count any more: told once. Not told: a tap that may have arrived.
  function sweep() {
    var n = night(now()), old = all().filter(function (x) { return !flying(x) && night(x.at) !== n; }); if (!old.length) return;
    drop(old.map(function (x) { return x.id; }), "night");
    var lost = old.filter(function (x) { return !x.sent && !x.key; }), n2 = lost.length, at = n2 ? W.X8.hhmm(lost[0].at) : ""; if (!n2) return;
    say(n2 === 1 ? L("Drycken från " + at + " räknades inte. Natten tog slut klockan 05.", "The drink from " + at + " did not count. The night ended at 05:00.")
      : L(n2 + " drycker från i natt räknades inte. Natten tog slut klockan 05.", n2 + " drinks from last night did not count. The night ended at 05:00."));
  }
  function say(text) { seen(function () { PN.toast(text, { id: "ob-say", ms: 9000, urgent: 1 }); }); }
  // when the person looks at the app (not behind the start picture, not in a pocket)
  function seen(f) {
    if (PN.toast && !D.hidden && now() - bootAt > 4000) { f(); return; }
    setTimeout(function () { seen(f); }, 1500);
  }

  /* ---------- sending ---------- */
  function backoff(tries) { return Math.min(5 * 60e3, 15e3 * Math.pow(2, Math.max(0, tries - 1))); }
  function driving() { try { return !!W.SKJUTS.driving(); } catch (e) { return false; } }
  function ready() {
    var s = PN.s || {}, t = now();
    return !!(live && s.authed && !s.busy && !s.movedState && PN.rpc && !driving() && night(t + 10e3) === night(t));   // not in the last 10 s before 05:00
  }
  // the next try by itself. No net, a driver or no account yet: look again in 30 s (the events "online", "visible" and a good poll wake it)
  function arm() {
    clearTimeout(timer); timer = 0;
    var t = now(), ms = 30e3, q = list(); if (!q.length || !live) return;
    if (!off() && ready()) ms = Math.min.apply(null, q.map(function (x) {
      if (x.hold === "cool") return (isOld(x, t) ? t : Math.min(x.next, x.at + FRESH + 1000)) - t;   // the server's wait ends, or the drink gets old and goes the other way
      return (x.next || 0) - t;
    }));
    timer = setTimeout(function () { timer = 0; flush("timer"); }, Math.max(1500, Math.min(5 * 60e3, ms)));
  }
  function spoke() { try { return !!W.EXTRAS.ghostOn(); } catch (e) { return false; } }   // Spökläge, also when it came on after the tap
  function area() { return (PN.s || {}).prec === "area"; }   // "Område": my pin is rough. x.ar = it was on at the tap (then only a bar that I picked myself is exact); chosen after the tap it counts too
  function isOld(x, t) { return !noLate && !!(x.key || x.np || (x.k && (x.ghost || spoke())) || t - x.at > FRESH); }   // a hidden "Annat" goes this way too: the normal way has no "hidden"
  // the net is there (online, a good poll, the app opens): do not wait for the back-off after a network error. Other waits stay.
  function held(x, t, why) { return (x.next || 0) > t && !(x.hold === "net" && /^(online|poll|visible|start|tap)$/.test(why || "")); }
  function leased(x, t) { return !!(x.lease && x.lease.by !== tab && x.lease.until > t); }   // another tab sends it
  function mark(x, t, key) { patch(x.id, function (y) { if (key) y.key = key; y.sent = y.sent || t; y.tries = (y.tries | 0) + 1; y.lease = { by: tab, until: t + LEASE }; }); }
  function later(xs, hold, ms) { xs.forEach(function (x) { patch(x.id, function (y) { y.next = now() + (ms || backoff(y.tries | 0)); y.hold = hold; y.lease = null; }); }); }
  function isNet(r) {
    var e = r && r.error, m = W.U.errCode(e), st = +((r && r.status) || (e && e.status) || 0);
    return !!e && ((W.X8 && W.X8.isNet(e, st)) || e.code === "busy" || e.code === "PGRST003" || st === 401 || st === 429 || /try_again|not_signed_in|not_authenticated|no_session|no_client|jwt|moved/i.test(m + " " + (e.message || "")));
  }

  function flush(why) {
    if (!live || busy) return Promise.resolve(false);
    sweep();
    var t = now(), q = list(); cap();
    if (!q.length) { finish(); return Promise.resolve(false); }
    if (off() || !ready() || q.some(function (x) { return leased(x, t); })) { arm(); return Promise.resolve(false); }
    var old = q.filter(function (x) { return isOld(x, t); });
    busy = true;
    return Promise.resolve().then(function () { return old.length ? flushOld(old, t, why) : flushFresh(q, t, why); })
      .then(function (went) { busy = false; if (went && count()) return flush("tap"); finish(); arm(); return !!went; }, function (e) { busy = false; log("err", { m: String((e && e.message) || e).slice(0, 80) }); arm(); return false; });
  }

  // The old ones, together. The order matters: first look up each tap that may have arrived, then write down the key, then call.
  function flushOld(old, t, why) {
    var key = (old.filter(function (x) { return x.key; })[0] || {}).key || "", nb = 0, no = 0;
    var set = old.filter(function (x) { return key ? x.key === key : x.k ? no++ < SET : nb++ < SET; });
    if (set.some(function (x) { return x.hold !== "cool" && held(x, t, why); })) return false;
    var doubt = key ? [] : set.filter(function (x) { return x.sent; });
    if (doubt.length) return judge(doubt);
    if (!key) key = uuid();
    var others = {}, beers = 0, spot = null;
    set.forEach(function (x) { if (x.k) others[x.k] = (others[x.k] | 0) + 1; else beers++; if (!x.np) spot = x; mark(x, t, key); });
    spot = spot || standIn();
    log("late", { b: beers, o: set.length - beers, why: why });
    // the place is used only when nothing is logged tonight (the row needs a point). About 1 km rough, and that pin is hidden.
    return PN.rpc("add_late_drinks", { p_key: key, p_beers: beers, p_others: others, p_lat: Math.round(spot.lat * 100) / 100, p_lng: Math.round(spot.lng * 100) / 100 }).then(function (r) {
      if (r.error) return lateError(r, set);
      var d = PN.parseData(r.data) || {};
      if (!d.ok && d.reason === "limit") return tooMany(set, d.left | 0);
      if (!d.ok) { later(set, "srv"); return false; }   // an answer that we do not know: never throw a drink away for it
      lateOk(d, set); return true;
    });
  }
  function standIn() { var h = W.U.ls.getJSON("olnu.home", null), p = PN.s.lastLoc || (h && isFinite(h.lat) ? h : null); return p || { lat: 59.33, lng: 18.06 }; }
  function lateError(r, set) {
    if (W.U.missing(r.error)) { noLate = true; set.forEach(function (x) { patch(x.id, function (y) { delete y.key; y.sent = 0; y.lease = null; }); }); return true; }   // a server without 0567: one by one, as before
    if (+r.status >= 500 || /^(57|53|40|XX)/.test(r.error.code || "")) { later(set, "srv"); return false; }   // a fault of the server: 15 s, 30 s … 5 min, not at each poll
    if (isNet(r)) { later(set, "net"); return false; }
    drop(set.map(function (x) { return x.id; }), "refused"); log("refused", { m: String(r.error.message || "").slice(0, 60) });
    say(set.length === 1 ? L("En dryck kunde inte räknas.", "One drink could not be counted.") : L(set.length + " drycker kunde inte räknas.", set.length + " drinks could not be counted."));
    return true;
  }
  // 10 a night is the limit of the server, also for "Glömt en dryck?". The first ones that fit go, the rest is told.
  function tooMany(set, left) {
    var fit = set.slice(0, left), rest = set.slice(left);
    drop(rest.map(function (x) { return x.id; }), "limit");
    say(rest.length === 1 ? L("En dryck fick inte plats. Max 10 i efterhand per kväll.", "One drink did not fit. Max 10 afterwards per night.")
      : L(rest.length + " drycker fick inte plats. Max 10 i efterhand per kväll.", rest.length + " drinks did not fit. Max 10 afterwards per night."));
    fit.forEach(function (x) { patch(x.id, function (y) { delete y.key; y.sent = 0; y.lease = null; y.next = 0; }); });
    return true;
  }
  function lateOk(d, set) {
    drop(set.map(function (x) { return x.id; }), "ok"); came += set.length;
    var until = Date.parse(d.undo_until), sk = srv().skew, l = get(TIMES);
    if (isFinite(until)) put(TIMES, (Array.isArray(l) ? l : []).concat({ at: until - 120e3, l: set.map(function (x) { return [x.k || "beer", x.at + sk]; }) }).slice(-40));
    try {
      PN.saveNight(d, false); var me = PN.s.meState;
      if (me) { me.beer_count = d.beer_count | 0; me.other_count = d.other_count | 0; if (set.some(function (x) { return !x.k; })) me.undo_until = null; }
      if (PN.beerUndo && set.some(function (x) { return !x.k; })) PN.beerUndo.drop();   // the server closed the undo of the beer before
      PN.tickCooldown(); PN.updateCounts(); PN.refresh();
      if (!d.again && !D.hidden && PN.drinkFx) PN.drinkFx(d.drinks | 0, d.before | 0, {});   // 5 / 10 / 15: the same care card as a normal beer
    } catch (e) { log("ui", { m: String((e && e.message) || e).slice(0, 80) }); }
  }

  // A tap went out and no answer came. Did the server get it? The last beer of the map poll says it at once; else my own night log does.
  function landed(x) {
    var s = srv(), b = s.me && !x.k ? Date.parse(s.me.beer_at || "") - s.skew : NaN;
    return x.sent > 0 && b >= x.sent - SKEW_OK && b <= (x.end || x.sent) + 60e3;   // sent 0 = a clear "not now" came after the lost answer: it is not there
  }
  function there(xs, why) { came += xs.filter(function (x) { return x.told; }).length; drop(xs.map(function (x) { return x.id; }), why); }   // it had arrived: "1 dryck kom fram"
  function judge(xs) {
    var hit = xs.filter(landed); if (hit.length) { there(hit, "landed"); return true; }
    var t = now(), wait = Math.max.apply(null, xs.map(function (x) { return (x.end || x.sent) + SETTLE - t; }));
    if (wait > 0) { later(xs, "srv", wait); return false; }   // a slow server may still be writing it
    if (noLog) { xs.forEach(function (x) { patch(x.id, function (y) { y.sent = 0; }); }); return true; }
    return PN.rpc("my_night_log", {}).then(function (r) {
      if (r.error) { if (W.U.missing(r.error)) { noLog = true; return true; } later(xs, isNet(r) ? "net" : "srv"); return false; }
      var it = ((PN.parseData(r.data) || {}).items || []).filter(function (i) { return i && i.kind !== "checkin" && !i.late; }), sk = srv().skew, got = [];
      xs.forEach(function (x) {
        var j = it.findIndex(function (i) { var a = Date.parse(i.at) - sk; return (i.kind === "beer") === !x.k && a >= x.sent - SKEW_OK && a <= (x.end || x.sent) + 60e3; });
        if (j >= 0) { it.splice(j, 1); got.push(x); } else patch(x.id, function (y) { y.sent = 0; });
      });
      if (got.length) there(got, "landed");
      return true;
    });
  }

  // The fresh ones, one at a time, the normal way: the server's own 10-minute rule stops a double here.
  function flushFresh(q, t, why) {
    var x = [q.filter(function (y) { return !y.k; })[0], q.filter(function (y) { return y.k; })[0]].filter(function (y) { return y && !held(y, t, why); })[0];
    if (!x) return false;
    if (landed(x)) { there([x], "landed"); return true; }
    if (x.sent && !srv().me && t - bootAt < 20e3) return false;   // the page just opened: wait for the first map poll, it may know
    var first = x.sent, ghost = !!x.ghost; mark(x, t);
    if (spoke()) ghost = true;
    var it = { id: x.id, kind: x.k, at: x.at, lat: x.lat, lng: x.lng, precise: !!x.precise && !(area() && !x.ar), home: !!x.home, ghost: ghost, quiet: came > 0 || q.length > 1 };
    log("send", { k: x.k, why: why });
    return Promise.resolve(x.k ? sendOther(it) : sendBeer(it)).then(function (r) {
      var k = r && r.kind;
      if (k === "ok") { drop(x.id, "ok"); tapped(x.k, 0); if (it.quiet || x.k) came++; return true; }   // tapped 0: the server has the wait now
      if (k === "refused") { drop(x.id, "refused"); return true; }
      if (k === "skip") { patch(x.id, function (y) { y.sent = first; }); later([x], "net", 15e3); return false; }   // it did not go out at all
      if (k !== "cooldown") { noAnswer(x); return false; }
      var w = Math.max(1, +r.wait || 1) * 1000, last = now() - (COOL - w);
      if (first && last >= first - SKEW_OK) { there([x], "dedupe"); return true; }   // it did arrive: the answer got lost
      later([x], "cool", w + 1500); patch(x.id, function (y) { y.sent = 0; }); return false;   // a clear "not now": it is not there
    }, function () { noAnswer(x); return false; });
  }
  function noAnswer(x) { later([x], "net"); patch(x.id, function (y) { y.end = now(); }); }
  function sendOther(x) {
    return PN.rpc("post_other_v2", { p_kind: x.kind, p_lat: x.lat, p_lng: x.lng, p_precise: x.precise }).then(function (r) {
      if (r.error) { if (isNet(r) || +r.status >= 500) return { kind: "net" }; PN.toast(PN.errMsg(r.error, L("Drycken kunde inte räknas.", "The drink could not be counted.")), { err: true, ms: 6000 }); return { kind: "refused" }; }
      var d = PN.parseData(r.data) || {};
      if (d.accepted === false) return { kind: "cooldown", wait: d.wait_seconds | 0 };
      if (spoke()) PN.rpc("stop_beer");   // it came on while the answer was on its way
      try { var me = PN.s.meState; if (me) me.other_count = Math.max((me.other_count | 0) + 1, d.other_count | 0); PN.updateCounts(); PN.refresh(); } catch (e) {}
      return { kind: "ok" };
    });
  }

  // the queue is empty: "4 kom fram" with a check on the line, for 5 s from the moment the person looks
  function finish() {
    // js/hemma.js: "Jag är hemma" went out before these drinks: once more. Tapped AFTER it, and no answer came (keep): I am out again, never "hemma" a second time
    if (inNow) { var at = inNow; inNow = 0; try { PN.home.drank(at); } catch (e) {} }
    if (count()) return;
    if (PN.later && PN.later.list().length) PN.later.flush("drinks");   // "Hemma" waits for my drinks
    if (!came) return;
    var n = came; came = 0;
    seen(function () { doneN = n; cap(); clearTimeout(doneT); doneT = setTimeout(function () { doneN = 0; cap(); }, DONE_MS); });
  }

  /* ---------- Min kväll: the real time of each tap ---------- */
  // my_night_log gives a late drink the time when it was added. This phone knows the tap. d = the answer; changed in place.
  function times(d) {
    var l = get(TIMES); if (!d || !Array.isArray(d.items) || !Array.isArray(l)) return d;
    var n = 0, pool = l.map(function (e) { return { at: +e.at, l: (e.l || []).slice() }; });
    d.items.forEach(function (i) {
      var e = i.late && pool.filter(function (p) { return Math.abs(p.at - Date.parse(i.at)) < 2000; })[0], j = e ? e.l.findIndex(function (x) { return x[0] === i.kind; }) : -1;
      if (j >= 0) { i.at = new Date(e.l.splice(j, 1)[0][1]).toISOString(); i.late = false; n++; }
    });
    if (!n) return d;
    d.items.sort(function (a, b) { return Date.parse(a.at) - Date.parse(b.at); });
    var s = d.stats || {}, dr = d.items.filter(function (i) { return i.kind !== "checkin"; }), hours = [];
    if (s.first_at) { s.first_at = dr[0].at; s.last_at = dr[dr.length - 1].at; }
    dr.forEach(function (i) { var h = ("0" + W.U.hourSthlm(new Date(i.at))).slice(-2), c = hours[hours.length - 1]; if (c && c.h === h) c.n++; else hours.push({ h: h, n: 1 }); });
    if (s.hours) s.hours = hours;
    return d;
  }

  // what the version before 1 January 2027 kept (x8.js "olnu.x8.outbox"): into this queue, once
  function bind(o) {
    if (typeof o.send === "function") sendBeer = o.send;
    if (o.live != null) live = !!o.live;
    if (live && o.old) o.old().forEach(function (x) { var y = make({ kind: "", lat: x.lat, lng: x.lng, precise: x.precise, home: x.home, ghost: x.ghost, at: x.at }); y.id = x.id; y.told = 1; if (x.sent) { y.sent = y.end = x.sent; } save(all().concat(y)); });
    cap(); arm();
  }

  W.OUTBOX = PN.outbox = {
    bind: bind, add: add, place: place, begin: begin, end: end, keep: keep, undo: undo, list: list, count: count, flush: flush, tapAt: tapAt, times: times, endedAt: function () { return ended; },   // the time of the tap whose answer is in right now
    done: function () { return doneN; }, sending: function () { return busy; },
    _s: function () { return { q: all(), trail: trail.slice(), busy: busy, noLate: noLate, came: came }; }
  };
  if (PN.mod) PN.mod("OUTBOX");
  W.addEventListener("online", function () { setTimeout(function () { flush("online"); }, 1500); });
  W.addEventListener("storage", function (e) { if (e && e.key === KEY) { cap(); arm(); } });
  D.addEventListener("visibilitychange", function () { if (!D.hidden) setTimeout(function () { flush("visible"); }, 1500); });
})();
