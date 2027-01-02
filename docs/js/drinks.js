/* PintsNow — DRINKS (lane drinks, 1 Jan 2027; research R6 + owner question I-163 "we drink cider"). window.DRINKS.
   39 of 137 logged drinks were not beer. They took a tap more than ÖL!, had no undo, and the app laughed at them ("sidospår").
   Now every drink gets the same answer as ÖL!: the number at once, "Ångra", no joke.
   1. The sheet "Annan dryck" (the Annat button): my last choice first, then equal tiles: alcohol-free beer, water, soda / cider, wine,
      drink; "Fler" holds the rest. After 3 logs the drinks with alcohol are in the order of my own use (this phone only).
   2. Drinks with alcohol (take): count +1 at the tap, the place is read as for ÖL! (app-checkin.js askWhere: home area, rough GPS and
      check-in rules), and the drink waits 5 s on the phone. "Ångra" (small button, or the big one when it is my button) = it was never
      sent. Then one post_other_v2. The app goes to the background = it is sent at once. Killed in the 5 s = sent at the next start of
      the same night, when the server does not have it.
      After the send the server takes it back for 2 minutes, as a beer, if it says so (undo_until of post_other_v2 + undo_other, SQL in the DONE file of
      lane drinks2): "Ångra" stays on my big button, and on the small one for 10 s, then it is the first row of the sheet. Without that SQL: 5 s, as before.
   3. Water, soda, alcohol-free beer (soft): one plain line with tonight's number + "Ångra" 5 s, then post_soft (0538). Never a drink:
      never in the count, the care card, the driver rule or a friend's phone. No signal or "slow_down" = a queue (max 10, tonight only).
      The server knows water and soda: an alcohol-free beer goes as soda + a note on this phone (SQL idea: soft_log.sub, lane DONE file).
   4. beerWasFree(): I pressed ÖL! and then said "Alkoholfri": the beer is taken back in silence (undo_beer, 2 min) and logged as 3.
      So the number is true and "Jag kör ikväll" works.
   No text here pushes a drink. Water and alcohol-free are never a joke. Styles: docs/drinks.css. Tests: tests/unit/drinks.test.mjs,
   tests/e2e/drinks-pw.js. */
(function () {
  "use strict";
  var W = window, D = document, PN = W.PN, U = W.U, I = W.I18N;
  var HOLD_MS = 5000, GUARD_MS = 700, GAP_MS = 20500, OTHER_MS = 10 * 60e3, LAST_MS = 30 * 864e5;
  // how long a drink waits for its place after the 5 s: in the hand (the GPS gives up by itself after about 15 s), in the pocket. OLD_MS: see spot() and left()
  var PLACE_MS = 20e3, POCKET_MS = 3000, OLD_MS = 60e3;
  var HKEY = "olnu.otherHold", BKEY = "olnu.beerHold", TKEY = "olnu.holdTaken", SKEY = "olnu.soft", QKEY = "olnu.softq", KKEY = "olnu.kinds";
  var ALC = ["cider", "vin", "drink", "shot", "whisky", "rom", "grogg", "bubbel", "annat"], SOFT = ["ol0", "vatten", "lask"];
  // the name with "the" (for "Ångra …" and "… togs bort"), "… logged"
  var THE = { ol: ["ölen", "the beer"], cider: ["cidern", "the cider"], vin: ["vinet", "the wine"], drink: ["drinken", "the drink"], shot: ["shoten", "the shot"], whisky: ["whiskyn", "the whisky"],
    rom: ["rommen", "the rum"], grogg: ["groggen", "the highball"], bubbel: ["bubblet", "the bubbly"], annat: ["drycken", "the drink"],
    vatten: ["vattnet", "the water"], lask: ["läsken", "the soda"], ol0: ["den alkoholfria ölen", "the alcohol-free beer"] };
  var DONE = { cider: ["Cider loggad", "Cider logged"], vin: ["Vin loggat", "Wine logged"], drink: ["Drink loggad", "Drink logged"], shot: ["Shot loggad", "Shot logged"],
    whisky: ["Whisky loggad", "Whisky logged"], rom: ["Rom loggad", "Rum logged"], grogg: ["Grogg loggad", "Highball logged"], bubbel: ["Bubbel loggat", "Bubbly logged"],
    annat: ["Dryck loggad", "Drink logged"], vatten: ["Vatten loggat", "Water logged"], lask: ["Läsk loggad", "Soda logged"], ol0: ["Alkoholfri öl loggad", "Alcohol-free beer logged"] };
  function L(s, e) { return I.L ? I.L(s, e) : I.lang === "en" ? e : s; }
  function two(m, k) { var x = m[k] || m.annat; return L(x[0], x[1]); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /* ---------- words: what replaces "sidospår" everywhere (v14.js and i18n.js load before this file) ---------- */
  function plainLines(i) { var o = {}; ALC.forEach(function (k) { o[k] = [DONE[k][i] + "."]; }); return o; }
  I.add({
    sv: { softTitle: "Annan dryck", softHead: "Utan alkohol", softNote: "Räknas aldrig som alkohol. Bara du ser det.", softSlow: "Vänta en halv minut mellan två loggningar.",
      softOff: "Vatten och läsk kan inte loggas än. Det kommer snart.", otherTitle: "Annan dryck", dkInfo: "Räknas med i din kväll.", otherAria: "Logga annan dryck",
      otherNextIn: function (m) { return "Annan dryck. Paus, " + m + " kvar"; }, otherWait: function (m) { return "Paus. " + m + " kvar."; }, nightOther: "Annan dryck", otherPin: "Annan dryck",
      otherPlus: function (n, k) { return "varav " + n + " " + k; }, otherPlusMany: function (n, k) { return "varav " + n + " annat än öl (senast " + k + ")"; },
      otherToasts: ["Dryck loggad."], otherToastsKind: plainLines(0), otherPending: "Drycken räknas…", otherQueued: "Ingen täckning. Drycken är sparad och skickas sen.", whereCancel: "Inget loggat." },
    en: { softTitle: "Other drink", softHead: "No alcohol", softNote: "Never counted as alcohol. Only you see it.", softSlow: "Wait half a minute between two logs.",
      softOff: "Water and soda cannot be logged yet. Coming soon.", otherTitle: "Other drink", dkInfo: "Counted in your night.", otherAria: "Log another drink",
      otherNextIn: function (m) { return "Other drink. Pause, " + m + " left"; }, otherWait: function (m) { return "Pause. " + m + " left."; }, nightOther: "Other drinks", otherPin: "Other drink",
      otherPlus: function (n, k) { return "incl. " + n + " " + k; }, otherPlusMany: function (n, k) { return "incl. " + n + " that are not beer (last " + k + ")"; },
      otherToasts: ["Drink logged."], otherToastsKind: plainLines(1), otherPending: "Counting your drink…", otherQueued: "No signal. Your drink is saved and goes out later.", whereCancel: "Nothing logged." }
  });
  // LIVE lines about a drink that is not beer (js/news.js). A fact, never "betrayed the beer god". {drink} = "cider", "en drink" …
  var NEWS = [
    { k: "drinkFriend", f: function (d) { return L(d.name + " dricker " + d.drink + " ikväll.", d.name + " is drinking " + d.drink + " tonight."); } },
    { k: "drinkFriend", f: function (d) { return L(d.name + " är ute och har " + d.drink + " i glaset.", d.name + " is out with " + d.drink + " in the glass."); } },
    { k: "drinkFriend", f: function (d) { return L(d.name + " tar " + d.drink + " ikväll.", d.name + " is having " + d.drink + " tonight."); } },
    { k: "drinkMe", f: function (d) { return L("Du har " + d.drink + " i glaset ikväll.", "You have " + d.drink + " in your glass tonight."); } },
    { k: "drinkAnon", f: function (d) { return L("Någon i " + d.stad + " dricker " + d.drink + ".", "Someone in " + d.stad + " is drinking " + d.drink + "."); } }
  ];

  /* ---------- small helpers ---------- */
  var A = null, hold = null, holdT = 0, tickT = 0, sh = null, shT = 0, pumping = false, pumpT = 0, softOff = false, syncAt = 0;
  function api() { if (A) return A; try { return W.PNDS && W.PNDS._A ? W.PNDS._A() : null; } catch (e) { return null; } }
  function X() { return W.EXTRAS && W.EXTRAS._other; }   // the clock and the small button of Annat (js/extras.js)
  function night(ms) { return +U.next5am(new Date(ms || Date.now())); }
  // The driver rule counts every drink with alcohol. js/ride.js says "Du har tryckt ÖL! ikväll": not true on a night with a cider.
  var rideSaid = false;
  function rideWords() {
    if (rideSaid || !W.DIALEKT || !othersNow()) return; rideSaid = true;
    W.DIALEKT.register("sv-neutral", { "ride.drunk": L("Du har loggat alkohol ikväll. Kör inte bil.", "You logged alcohol tonight. Do not drive."),
      "ride.err.drinking": L("Du har loggat alkohol ikväll. Någon annan får köra.", "You logged alcohol tonight. Someone else has to drive.") });
  }
  function offline() { return W.X8 && W.X8.off ? !!W.X8.off() : navigator.onLine === false; }   // lane offline: the phone's flag can be wrong
  function store() { return !!W.OLNU_STORE; }
  function toast(s, o) { return PN.toast(s, o || {}); }
  // The answer to a tap that comes late ("Ångra" 5 s + the server). app-ui.js toast() holds back a plain line that is 2.5 s or more after the
  // tap ("news that nobody asked for"); urgent = it is shown.
  function late(s, o) { return toast(s, Object.assign({ urgent: true }, o)); }
  function me() { return PN.s.meState; }
  function othersNow() { var m = me(), n = m ? m.other_count | 0 : 0; try { n = Math.max(n, W.EXTRAS.otherTonight() | 0); } catch (e) {} return n; }
  function drinksNow() { var m = me() || PN.myBeer(); return m ? U.drinks(m) : null; }   // null = not known yet
  function isNet(r) { try { return !!(W.X8 && W.X8.isNet && W.X8.isNet(r.error, r.status)); } catch (e) { return false; } }
  // round = the press was on ÖL! or Annat: on an iPhone the switch over these two buttons ticks by itself (fx.js hapticTrigger), a second tick is one too many
  function buzz(p, round) { try { if (!(round && U.isIOS && U.isIOS())) W.FX.vibrate(p); } catch (e) {} }
  function say(text) {   // for screen readers: the number on the screen is aria-hidden
    try {
      var n = D.getElementById("dk-sr");
      if (!n) { n = PN.el("span", { id: "dk-sr", class: "sr-only", role: "status", "aria-live": "polite" }); D.querySelector(".dock").appendChild(n); }
      n.textContent = text; clearTimeout(n._t); n._t = setTimeout(function () { n.textContent = ""; }, 4000);
    } catch (e) {}
  }
  function repaint() { try { X().paint(); } catch (e) {} try { PN.tickCooldown(); PN.updateCounts(); } catch (e) {} }
  // the two own icons (format of pnicons.js, grid 24): a glass with a water line, a can, and a beer mug with a zero
  function icons() {
    var P = W.PNI; if (!P || !P._I || !P.KIND) return;
    var own = { vatten: ["M6.5 4h11l-1.6 15.3a2 2 0 0 1-2 1.7h-3.8a2 2 0 0 1-2-1.7z", "M7.4 10.5c1.5.9 3.1.9 4.6 0s3.1-.9 4.6 0"],
      lask: ["r 7 4.5 10 16.5 2.5", "M7 8.5h10", "M7 17h10", "M10.5 2.5h3"],
      ol0: ["M4.5 7.5h11V19a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2z", "M15.5 10.5h2.2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2.2", "M4.5 7.5c0-2 1.6-3.3 3.3-2.8C8.6 3.3 10.8 3 12 4.3c1.8-.4 3.5.9 3.5 3.2", "M10 11.2c1.3 0 2 1.2 2 3s-.7 3-2 3-2-1.2-2-3 .7-3 2-3z"] };
    Object.keys(own).forEach(function (k) { if (!P._I["k-" + k]) P._I["k-" + k] = own[k]; if (!P.KIND[k]) P.KIND[k] = "k-" + k; });
    if (!P.KIND.ol) P.KIND.ol = "beer";   // js/pnui.js (a2ui kinds) draws each [data-kind] chip again with PNI.kind: without this the tile "Öl" gets a plus
  }
  function icon(k) { icons(); return W.PNI ? W.PNI.kind(k, "pn-kind-i") : ""; }
  function name(k) { return k === "ol" ? L("Öl", "Beer") : k === "ol0" ? L("Alkoholfri öl", "Alcohol-free beer") : k === "vatten" ? L("Vatten", "Water") : k === "lask" ? L("Läsk", "Soda") : ((I.t("kinds") || {})[k] || ["", k])[1]; }

  /* ---------- what I drink (this phone): for "Senast" and the order of the tiles ---------- */
  function use() { var u = U.ls.getJSON(KKEY, null); return u && typeof u === "object" && u.c ? u : { c: {}, last: "", at: 0 }; }
  function used(k) { var u = use(); u.c[k] = (u.c[k] | 0) + 1; u.last = k; u.at = Date.now(); U.ls.setJSON(KKEY, u); }
  function unused(k, was) { var u = use(); u.c[k] = Math.max(0, (u.c[k] | 0) - 1); if (was) { u.last = was.last; u.at = was.at; } U.ls.setJSON(KKEY, u); }
  // the drinks with alcohol in the order of the sheet: my own use first (from 3 logs), then the fixed order. skip = the kind that is on my big button
  function order(c, skip) {
    var n = 0; ALC.forEach(function (k) { n += c[k] | 0; });
    var l = ALC.filter(function (k) { return k !== skip; });
    return n < 3 ? l : l.map(function (k, i) { return { k: k, i: i, n: c[k] | 0 }; }).sort(function (a, b) { return b.n - a.n || a.i - b.i; }).map(function (x) { return x.k; });
  }
  function last() { var u = use(); return u.last && Date.now() - u.at < LAST_MS && ALC.concat(SOFT).indexOf(u.last) >= 0 ? u.last : ""; }

  /* ---------- drinks with alcohol: 5 s on the phone, then the server ---------- */
  // ONE drink: never two, never gone with no word (review 1 Jan 2027; tests/unit/drink-way.test.mjs). From the tap it stands on paper (HKEY; ÖL! has BKEY, see
  // app-beer.js). It leaves the paper when the server has answered or when the one queue (js/outbox.js) has it. What a dead page left there: left().
  function spot(h) {
    var gp = function () { return PN.getPosition(); };
    return (W.FASTPOS && W.FASTPOS.forTap ? W.FASTPOS.forTap(gp) : gp()).then(function (pos) {
      if (Date.now() - h.at > OLD_MS) throw { code: 3 };   // the phone slept: the place of now (my home) is not the place of the tap
      h.gps = 0; return PN.askWhere(pos, offline() || D.visibilityState === "hidden");   // true = no question (no net, or the phone is in the pocket)
    });
  }
  function ghostNow() { try { return !!W.EXTRAS.ghostOn(); } catch (e) { return false; } }
  // kind: one of ALC. o.via "main" = my big button (then "Ångra" stands there), else the small button.
  function take(kind, o) {
    o = o || {};
    if (hold || ALC.indexOf(kind) < 0 || !PN.LIVE) return false;
    if (X().left() > 0) { toast(I.t("otherWait", U.mmss(X().left())), { id: "wait" }); return false; }
    endKept(); var t = Date.now(), h = hold = { kind: kind, via: o.via || "annat", at: t, tap: t, on: 0, gps: 1, lat: null, lng: null, precise: false, night: night(t), sent: 0,
      ghost: ghostNow() };   // from here no second drink can start
    save();
    if (!PN.s.authed) {   // no answer to the sign-in in 5 s = the drink is kept with the time of the tap
      toast(L("Ansluter… Drycken räknas strax.", "Connecting… Your drink counts in a moment."), { id: "auth" });
      W.X8.signWait(PN.signIn(), function () { if (hold === h) { drop(); take(kind, o); } }, function () { if (hold === h) keep(h); });
      return true;
    }
    try { W.FX.unlock(); } catch (e) {}
    if (o.via !== "main") buzz(20);
    // A fresh position = the place is known in an instant: "Var dricker du?" (if it comes) is first, then the number, as for ÖL!.
    // No fresh position (GPS can take seconds): the number comes at the tap and the place behind it (owner 14 Nov: "immediate"). Spökläge: no place at all.
    var F = W.FASTPOS;
    if (h.ghost || offline() || (F && F.fresh && !F.fresh())) start(h);
    if (h.ghost) return true;
    spot(h).then(function (s) {
      if (hold !== h) return;   // "Ångra" was faster than the GPS
      if (!s) { drop(); if (h.on) back(h); else repaint(); toast(I.t("whereCancel"), { id: "where" }); return; }
      if (!h.on) start(h);
      placed(h, s);
    }).catch(function (e) { if (hold === h) noPlace(h, e); });
    return true;
  }
  function placed(h, s) {
    h.lat = s.lat; h.lng = s.lng; h.precise = !!s.precise; h.home = !!s.home;
    if (s._ciBar) { h.bar = s._ciBar; h.pick = !!s._ciPick; }
    save(); go(h);
  }
  function go(h) { if (h.due) { h.due = false; deliver(D.visibilityState === "hidden"); } }
  // The phone has no place, or says no to it. The same rule as ÖL! (app-beer.js noGpsSpot): checked in = at my bar; else it counts with no pin, and one line says so.
  function noPlace(h, e) {
    h.gps = 0; if (!h.on) start(h);
    if (offline()) { go(h); return; }   // a cellar has no GPS either: deliver() gives it to the queue after the 5 s of "Ångra"
    PN.noGpsSpot(e && e.code ? e : { code: 3 }).then(function (s) {
      if (hold !== h || h.sent) return;
      if (s._skip) { drop(); back(h); return; }   // a server before post_beer_v2: the location error has said it
      h.line = s._noGps;
      if (s._nopin) { h.np = 1; save(); go(h); } else placed(h, s);
    });
  }
  function start(h) {   // the number, "Ångra" and the 5 s. After "Var dricker du?" the pick is the tap that counts, as for ÖL!
    var now = Date.now(), n = drinksNow(), w0 = waiting(), x = X(), was = use();
    h.on = 1; h.at = h.from = now; h.until = now + HOLD_MS; h.oc = othersNow(); h.cd = x.left() ? now + x.left() : 0; h.was = { last: was.last, at: was.at };
    used(h.kind); save();
    x.set(now + HOLD_MS + OTHER_MS); U.ls.set("olnu.otherCdKind", h.kind);   // the colour of the glass in the pause (js/mainkind.js)
    n = (n == null ? othersNow() : n) + w0;
    try { if (!store()) W.FX.sound.ok(); } catch (e) {}
    try { if (W.MYCOUNT && W.MYCOUNT.early) W.MYCOUNT.early(n + 1); } catch (e) {}
    if (store()) toast(two(DONE, h.kind) + ".", { id: "dk", ms: HOLD_MS });   // store build: no number that flies, one plain fact
    say(two(DONE, h.kind) + ". " + (n + 1) + " " + L("ikväll", "tonight") + ".");
    clearTimeout(holdT); holdT = setTimeout(function () { deliver(false); }, HOLD_MS);
    clearInterval(tickT); tickT = setInterval(repaint, 1000);
    repaint();
  }
  function save() { if (hold) U.ls.setJSON(HKEY, hold); else U.ls.del(HKEY); }
  function undoable() { return !!(hold && hold.on && !hold.sent && Date.now() < hold.until); }
  // for the painters: { end, kind, the } while "Ångra" stands on the button `via`
  function undoOf(via) {
    var k = undoable() || sending() ? hold : keptOn() ? kept : null, main = via === "main"; if (!k || (k.via === "main") !== main) return null;
    var end = k === kept || !longer() ? k.until : k.from + TAKE_MS; if (!main) end = Math.min(end, k.from + SMALL_MS);
    return Date.now() < end ? { on: true, busy: !!k.busy, end: end, at: k.from, kind: k.kind, the: two(THE, k.kind) } : null;
  }
  /* The server has it and still takes it back. kept = { kind, via, from, until, was, busy }. longer() = the last answer said so: "Ångra" stands from the tap to
     the end of the 2 minutes, with no look at the clock while the drink is on its way (a tap in that moment: h.regret) */
  var SMALL_MS = 10e3, TAKE_MS = 120e3, LKEY = "olnu.undoOther", kept = null, keptT = 0;   // the small button is also the door to water: it says "Ångra" only for 10 s
  function longer() { return U.ls.get(LKEY, "") === "1"; }
  function sending() { return !!(hold && hold.on && hold.sent && longer()); }
  function keptOn() { return !!kept && (kept.busy || Date.now() < kept.until); }
  function endKept() { clearInterval(keptT); kept = null; }
  function keepUndo(h, d) {
    endKept(); var until = Date.parse(d.undo_until); if (!isFinite(until)) { U.ls.del(LKEY); return; }
    U.ls.set(LKEY, "1"); kept = { kind: h.kind, via: h.via, from: h.from, was: h.was, busy: false, until: Date.now() + Math.max(10e3, Math.min(TAKE_MS, until - Date.now())) };   // the clock of a phone can be wrong
    keptT = setInterval(function () { if (!keptOn()) endKept(); repaint(); }, 1000);
    if (h.regret) takeBack();
  }
  function takeBack() {
    var k = kept, gone = function (t, o) { toast(t, Object.assign({ ms: 5000, id: "undo" }, o)); repaint(); }; k.busy = true; repaint();
    PN.rpc("undo_other", {}).then(null, function (e) { return { error: e || {} }; }).then(function (r) {
      if (kept !== k) return; k.busy = false;
      if (r.error) { gone(L("Det gick inte att ångra. Försök igen.", "Could not undo. Try again."), { err: true }); return; }
      var d = PN.parseData(r.data) || {}, m = me(), mine = PN.myBeer(); endKept();
      if (!d.ok) { gone(L("Det går inte att ångra längre.", "It is too late to undo.")); return; }
      if (m) m.other_count = d.other_count | 0; if (mine) mine.other_count = d.other_count | 0;
      X().unlog(d.other_count | 0); back({ kind: k.kind, was: k.was, cd: 0 }); buzz([15, 30, 15], true);
      gone(cap(two(THE, k.kind)) + L(" togs bort.", " was removed."), { ms: 4000, ok: true }); PN.refresh();
    });
    return true;
  }
  // Drinks that my phone counts and the server does not know yet: the one with "Ångra" or on its way, and all that wait in the queue (js/outbox.js). So my number,
  // the ring (10 minutes from the tap) and the line "sparad" say the same: the drink counts (1 Jan 2027; before, the number went back). has = the server has it already.
  function held() { return (hold && hold.on && !(hold.sent && has(hold.oc, "other_count")) ? 1 : 0) + waiting(); }
  function waiting() { return W.OUTBOX.list().filter(function (x) { return !(x.sent && has(base[x.id], x.k ? "other_count" : "beer_count")); }).length; }
  function has(was, k) { return was != null && !!me() && (me()[k] | 0) > was; }
  var base = {};   // id of a drink that went out and got no answer → how many of its sort the server had before it
  function waits(id) { return W.OUTBOX.list().some(function (x) { return x.id === id; }); }
  // a beer right after it (js/app-beer.js beerTap): a new drink ends the "Ångra" of the one before
  function flush() { endKept(); if (undoable()) deliver(false); }
  function undo() {
    if (sending()) { hold.regret = true; return true; }
    if (!undoable()) return keptOn() && !kept.busy ? takeBack() : false;
    if (Date.now() - hold.from < GUARD_MS) return false;
    var h = hold; drop(); back(h);
    toast(cap(two(THE, h.kind)) + L(" togs bort.", " was removed."), { ms: 4000, id: "undo", ok: true });
    buzz([15, 30, 15], true);
    return true;
  }
  // "Jag är hemma" (js/hemma.js) came after this tap: the drink counts, and it never puts my pin up again
  function homeSince(at) { try { return +PN.home.state().at >= at; } catch (e) { return false; } }
  // js/hemma.js + js/later.js: a drink with a pin after "Jag är hemma" = I am out again. "Hemma" came while the answer was on its way: it goes once more, and the pin goes
  function homeTold(h, d) {
    var M = PN.home;
    if (homeSince(h.tap)) { if (M.drinksIn) M.drinksIn(); else PN.rpc("stop_beer"); return; }
    try { if (M) { if (M.drank) M.drank(h.tap); else M.onBeerAccepted(d, {}); } if (W.LATER) W.LATER.onBeerAccepted(d, {}); } catch (e) {}
  }
  function drop() { clearTimeout(holdT); clearInterval(tickT); hold = null; save(); try { PN.toastClear("dk"); } catch (e) {} }
  function forget() { endKept(); if (hold) drop(); clearTimeout(shT); sh = null; }   // log-out (js/x8.js wipe): what still has "Ångra" never goes out on the next account
  function back(h) {   // the drink did not happen: the count, the clock and my order go back
    X().set(h.cd > Date.now() ? h.cd : 0); unused(h.kind, h.was);
    try { if (W.MYCOUNT && W.MYCOUNT.settle) W.MYCOUNT.settle(); } catch (e) {}
    repaint();
  }
  function args(h) { return { p_kind: h.kind, p_lat: h.lat, p_lng: h.lng, p_precise: !!h.precise }; }
  function post(h) {
    return PN.rpc("post_other_v2", args(h)).then(function (r) {
      if (!r.error || !U.missing(r.error)) return r;
      return PN.rpc("post_other", Object.assign(args(h), { p_kind: h.kind === "grogg" || h.kind === "bubbel" ? "annat" : h.kind }));   // a server before 0022
    });
  }
  // the page goes away (screen lock, other app): a request that lives on without the page
  function raw(fn, body) {
    var C = W.OLNU_CONFIG || {}, s = null;
    try { var a = JSON.parse(localStorage.getItem("olnu.auth") || "null"); s = a && (a.currentSession || a); } catch (e) {}
    if (!s || !s.access_token || !C.SUPABASE_URL) return PN.rpc(fn, body);
    var late15 = new Promise(function (ok) { setTimeout(function () { ok({ error: { message: "timeout" }, status: 0 }); }, 15e3); });   // as every other call (15 s): a request that hangs never blocks the next drink
    return Promise.race([late15, fetch(C.SUPABASE_URL + "/rest/v1/rpc/" + fn, { method: "POST", keepalive: true, credentials: "omit", body: JSON.stringify(body),
      headers: { "Content-Type": "application/json", apikey: C.SUPABASE_ANON_KEY, Authorization: "Bearer " + s.access_token } })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (b) { return r.ok ? { data: b, status: r.status } : { error: b || { message: "error" }, status: r.status }; }); })]);
  }
  function deliver(hidden) {
    var h = hold; if (!h || !h.on || h.sent) return;
    clearTimeout(holdT);
    if (taken(h)) { drop(); settle(); return; }   // an other page of the app has given it to the queue
    if (homeSince(h.tap)) h.np = 1;
    if (ghostNow()) h.ghost = true;   // Spökläge came on after the tap
    // the queue: no net · no place, or Spökläge (it counts with no pin: post_other_v2 has no "hidden") · the phone slept or 05:00 has passed (the tap keeps its time)
    if (offline() || h.np || h.ghost || Date.now() - h.at > OTHER_MS || h.night !== night()) { keep(h); return; }
    if (h.lat == null) {   // the GPS is slower than 5 s, or "Var dricker du?" stands open: it goes when the place is known. In the pocket, or with a silent GPS: with no place
      h.due = true; h.until = 0; repaint();
      if (hidden || h.gps) holdT = setTimeout(function () { if (hold === h && h.due) noPlace(h); }, hidden ? POCKET_MS : PLACE_MS);
      return;
    }
    // in the queue before it goes out, as ÖL! (begin / end / keep): a page that dies now loses nothing, and the queue looks up if it arrived
    clearInterval(tickT); h.sent = Date.now(); h.wrote = W.OUTBOX.begin(Object.assign(item(h), { at: h.sent })); base[h.wrote] = h.oc; U.ls.del(HKEY); repaint();
    (hidden ? raw("post_other_v2", args(h)) : post(h)).then(function (r) { answer(h, r || {}); }, function () { answer(h, { error: { message: "network" } }); })
      .catch(function () { drop(); repaint(); });
  }
  function stays() { try { W.MYCOUNT.stays(); } catch (e) {} }   // the drink is kept: the number at the tap stands
  function settle() { try { W.MYCOUNT.settle(); } catch (e) {} try { PN.updateCounts(); } catch (e) {} }
  function item(h) { return { kind: h.kind, lat: h.lat, lng: h.lng, precise: !!h.precise, home: !!h.home, noPlace: !!h.np || h.lat == null, ghost: !!h.ghost || ghostNow(), at: h.at }; }
  // The one queue for drinks (js/outbox.js) takes it: all of them, until 05:00, never twice. With a good net it goes at once: the number stays, and one line says
  // what was special (no place, Spökläge). Else the number goes back to what the server has, and the line says that it is saved.
  function keep(h) {
    drop(); var r = W.OUTBOX.add(item(h)), x = { ms: 7000, id: "dk", cls: "x8-q", action: r.undo || null }; if (r.ok) stays();
    if (!r.ok) { if (h.on) back(h); late(r.text, { ms: 7000, id: "dk" }); repaint(); return; }
    X().set(h.at + OTHER_MS); if (!h.on) used(h.kind);
    if (offline()) { settle(); late(r.text, x); repaint(); return; }
    repaint();
    var end = function () {
      var w = waits(r.id); settle(); repaint();
      if (w) late(r.text, x);
      else if (h.ghost) late(I.t("ghostToast"), { id: "ghost" });
      else if (h.line) lineOf(h);
    };
    W.OUTBOX.flush("tap").then(end, end);
  }
  function lineOf(h) { var l = h.line; late(l.text, { ms: 8000, id: "dk", action: l.err && l.err.code === 1 ? { label: L("Slå på", "Turn on"), fn: function () { PN.locError(l.err); } } : null }); }
  function answer(h, r) {
    if (hold !== h) return;
    if (r.error && (isNet(r) || r.status === 401)) {   // no answer (401: the locked phone sent it with an old token). k = null: the phone slept, and the queue has done it already
      drop(); if (W.X8.sick) W.X8.sick(r.status); var k = W.OUTBOX.keep(h.wrote); if (k) stays(); settle(); if (k) { X().set(h.at + OTHER_MS); late(k.text, { ms: 7000, id: "dk", cls: "x8-q" }); } repaint(); return;
    }
    W.OUTBOX.end(h.wrote);
    if (r.error) {
      drop(); back(h);
      if (U.missing(r.error)) X().gone();
      toast(U.errCode(r.error) === "invalid_kind" ? I.t("invalidKind") : PN.errMsg(r.error, L("Det gick inte att spara. Försök igen.", "Not saved. Try again.")), { err: true, ms: 6000 });
      return;
    }
    var d = PN.parseData(r.data) || {};
    if (d.accepted === false) {
      var w = Math.max(1, d.wait_seconds | 0) * 1000;
      drop(); back(h); X().set(Date.now() + w); repaint();
      late(I.t("otherWait", U.mmss(w)), { id: "wait", ms: 5000 });
      return;
    }
    accepted(h, d);
  }
  function accepted(h, d) {
    var a = api(), m = me(), mine = PN.myBeer(), total = d.drinks != null && isFinite(d.drinks) ? Math.max(0, d.drinks | 0) : Math.max(0, d.beer_count | 0) + Math.max(0, d.other_count | 0);
    if (m) m.other_count = Math.max(h.oc + 1, d.other_count | 0);
    if (mine) mine.other_count = Math.max((mine.other_count | 0) + 1, d.other_count | 0);
    X().log(d.other_count | 0);
    drop(); keepUndo(h, d);
    if ((d.wait_seconds | 0) > 0) X().set(Date.now() + (d.wait_seconds | 0) * 1000);
    var big = !!(total > 0 && PN.drinkFx(total, total - 1));
    if (!PN.s.busy) try { W.MYCOUNT.onBeerAccepted(d, { total: total, big: big }); } catch (e) {}   // busy = an ÖL! is on its way: the number is its answer
    if (store() && W.EXTRAS.storeCare) { var c = W.EXTRAS.storeCare(total, total - 1); if (c) late(c.text, c.opts); }   // 5 / 10 / 15: the care line of the store build
    try { W.EXTRAS.award("side"); if (W.MEDALS && W.MEDALS.noteBeer) W.MEDALS.noteBeer(); } catch (e) {}
    // friends hear about a level (the server decides which). Spökläge never comes here: deliver() gives it to the queue
    if (a && a.PUSH_ON && a.invoke) { try { a.invoke("notify-group").then(function () {}, function () {}); } catch (e) {} }
    if (h.line) lineOf(h);
    homeTold(h, d);
    if (ghostNow()) PN.rpc("stop_beer").then(function () { PN.refresh(); });   // Spökläge came on while the answer was on its way
    else if (h.bar) PN.moveCheckin(h.bar, false, !!h.pick);   // the same rule as ÖL!: a pick in "Var dricker du?" = checked in there
    if (a && a.setLastLoc) a.setLastLoc(isFinite(d.lat) ? +d.lat : h.lat, isFinite(d.lng) ? +d.lng : h.lng);
    repaint(); PN.refresh();   // no map jump: the tap was 5 s ago
    try { if (W.INSTALL1) W.INSTALL1.onBeerAccepted(); } catch (e) {}   // lane start: the home screen question comes after the first Annat too (it waits for a calm moment, once)
    askWord();
    // my first drink of the night and no group: "Vem är du ute med?" as after ÖL! (js/firstnight.js has all the rules: no sheet open, 2 times at most …)
    try { var FN = W.FIRSTNIGHT; if (!big && FN && FN.want(total, { big: big, ghost: false })) FN.show({}); } catch (e) {}
  }
  function askWord() { try { W.MAINKIND.line(); } catch (e) {} }   // "Ska den stora knappen säga CIDER?": after the log, never while I choose
  // What a page that died left on paper: a drink of this file or an ÖL! that had not gone out yet. The queue counts it with the time of the tap, and tells when the
  // night is over. OLD_MS: an other open page may still be at work with it; that page asks taken().
  function left() {
    [HKEY, BKEY].forEach(function (k) {
      var h = U.ls.getJSON(k, null); if (!h || !h.at || (k === HKEY ? hold : PN.s.busy) || Math.abs(Date.now() - h.at) < OLD_MS) return;
      U.ls.del(k); U.ls.setJSON(TKEY, took().concat(h.tap || h.at).slice(-4));
      var r = W.OUTBOX.add(item(h)); if (!r.ok) late(r.text, { ms: 7000, id: "dk" });
    });
  }
  function took() { return [].concat(U.ls.getJSON(TKEY, null) || []); }   // the taps that I gave to the queue
  function taken(h) { return took().indexOf(h.tap) >= 0; }
  function onPaper() { return [HKEY, BKEY].filter(function (k) { var h = U.ls.getJSON(k, null); return h && night(h.at) === night(); }).length; }   // for "Jag kör ikväll" (js/lask.js)

  /* ---------- water, soda, alcohol-free beer: never a drink ---------- */
  // tonight on this phone: { night, vatten, lask, ol0: [times], w: the last glass of water, at: the last log }
  function note() {
    var n = U.ls.getJSON(SKEY, null);
    return n && n.night === night() && Array.isArray(n.ol0) ? n : { night: night(), vatten: 0, lask: 0, ol0: [], w: 0, at: 0 };
  }
  function keepNote(n) { U.ls.setJSON(SKEY, n); }
  function count(n, k) { return k === "ol0" ? n.ol0.length : n[k] | 0; }
  function add(n, k, by, at) { if (k === "ol0") { if (by > 0) n.ol0.push(at); else n.ol0.pop(); } else n[k] = Math.max(0, (n[k] | 0) + by); return n; }
  // the server's numbers of tonight (another phone may have logged too). Its "lask" holds my alcohol-free beers.
  function merge(n, s) { n.vatten = Math.max(n.vatten | 0, s.vatten | 0); n.lask = Math.max(n.lask | 0, (s.lask | 0) - n.ol0.length); return n; }
  function syncSoft() {
    if (softOff || !PN.s.authed || offline() || Date.now() - syncAt < 60e3) return; syncAt = Date.now();
    PN.rpc("my_soft_tonight", {}).then(function (r) {
      if (r.error) { if (U.missing(r.error)) softOff = true; return; }
      keepNote(merge(note(), PN.parseData(r.data) || {}));
    }, function () {});
  }
  function softText(k, n) {
    if (k === "vatten") return two(DONE, k) + " · " + n + L(" glas ikväll", n === 1 ? " glass tonight" : " glasses tonight");
    return two(DONE, k) + " · " + n + L(" ikväll", " tonight");
  }
  // o.text = an other line (beerWasFree); o.force = also when I logged something 10 s ago; o.undo === false = no "Ångra" but o.action
  function soft(kind, o) {
    o = o || {};
    if (SOFT.indexOf(kind) < 0 || !PN.LIVE) return false;
    if (softOff) { toast(I.t("softOff"), { ms: 5000 }); return false; }
    if (!PN.s.authed) { toast(I.t("connecting"), { id: "auth" }); PN.signIn().then(function () { if (PN.s.authed) soft(kind, o); }); return true; }
    var now = Date.now(), n = note();
    if (sh && sh.kind === kind && !o.force) return false;   // a double tap: "Ångra" for the first one is still on the screen
    if (!o.force && now - n.at < GAP_MS) { toast(I.t("softSlow"), { id: "water", ms: 4000 }); return false; }
    if (sh) softSend();
    var was = use(), w0 = n.w;
    add(n, kind, 1, now); n.at = now; if (kind === "vatten") n.w = now; keepNote(n); used(kind);
    sh = { kind: kind, at: now, w0: w0, was: { last: was.last, at: was.at } };
    var q = queue(); q.push({ k: kind, at: now }); U.ls.setJSON(QKEY, q);   // on paper from the tap: pump() leaves it alone while "Ångra" stands
    buzz(12, o.via === "main");
    var t = o.text || softText(kind, count(n, kind));
    toast(t, { id: "water", cls: kind === "vatten" ? "water dk-w" : "water", ms: HOLD_MS, exact: o.undo !== false, urgent: !!o.text, action: o.undo === false ? o.action || null : { label: L("Ångra", "Undo"), fn: softUndo } });
    say(t);
    clearTimeout(shT); shT = setTimeout(softSend, HOLD_MS);
    repaint();
    return true;
  }
  function softUndo() {
    if (!sh) return;
    var x = sh, n = note(); clearTimeout(shT); sh = null; unqueue(x);
    add(n, x.kind, -1); n.at = 0; if (x.kind === "vatten") n.w = x.w0; keepNote(n); unused(x.kind, x.was);
    toast(cap(two(THE, x.kind)) + L(" togs bort.", " was removed."), { ms: 3000, id: "water", ok: true });
    repaint();
  }
  function queue() { var q = U.ls.getJSON(QKEY, []), nk = night(); return (Array.isArray(q) ? q : []).filter(function (x) { return x && SOFT.indexOf(x.k) >= 0 && night(+x.at) === nk; }).slice(-10); }
  function unqueue(x) { var l = queue().filter(function (y) { return y.at !== x.at; }); if (l.length) U.ls.setJSON(QKEY, l); else U.ls.del(QKEY); }
  function softSend() {
    clearTimeout(shT); if (!sh) return;
    sh = null;
    askWord();
    if (offline()) late(L("Ingen täckning. Det räknas när du är online igen.", "No signal. It counts when you are back online."), { id: "water", cls: "water", ms: 5000 });
    pump();
  }
  var pumpAt = 0;
  function pump() {
    var q = queue().filter(function (x) { return !sh || x.at !== sh.at; }); clearTimeout(pumpT);
    if (!q.length) { if (!sh) U.ls.del(QKEY); return; }
    if (pumping || offline() || !PN.s.authed) return;
    var wait = pumpAt + GAP_MS - Date.now(); if (wait > 0) { pumpT = setTimeout(pump, wait); return; }   // the server takes one in 20 s
    pumping = true; var x = q[0];
    var out = function (drop1) { pumping = false; if (drop1) unqueue(x); };
    PN.rpc("post_soft", { p_kind: x.k === "vatten" ? "vatten" : "lask" }).then(function (r) {
      if (!r.error) { pumpAt = Date.now(); out(true); keepNote(merge(note(), PN.parseData(r.data) || {})); if (queue().length) pump(); return; }
      if (U.missing(r.error)) { softOff = true; out(true); U.ls.del(QKEY); late(I.t("softOff"), { ms: 5000 }); return; }
      if (U.errCode(r.error) === "slow_down") { pumpAt = Date.now(); out(false); pump(); return; }
      if (isNet(r)) { out(false); return; }   // the next poll tries again
      out(true); var n = note(); add(n, x.k, -1); keepNote(n); repaint();
      toast(L("Det gick inte att spara. Försök igen.", "Not saved. Try again."), { err: true });
    }, function () { out(false); });
  }
  // Min kväll (js/nightlog.js): "2 vatten · 1 läsk · 1 alkoholfri öl". v, l = the server's numbers; drv = the driver's LÄSK!
  function softParts(v, l, drv) {
    var n = merge(note(), { vatten: v, lask: l }), s = (n.lask | 0) + (drv | 0), f = n.ol0.length, out = [];
    if (n.vatten) out.push(n.vatten + L(" vatten", " water"));
    if (s) out.push(s + L(" läsk", " soda"));
    if (f) out.push(f + L(f === 1 ? " alkoholfri öl" : " alkoholfria öl", f === 1 ? " alcohol-free beer" : " alcohol-free beers"));
    return out;
  }

  /* ---------- "Alkoholfri" after ÖL!: the beer was never alcohol ---------- */
  // true = it is taken care of (js/barsplus.js setType stops). false = too late to undo: the old way, with a true text.
  function beerWasFree() {
    var B = PN.beerUndo;
    if (!B || !B.quiet || !B.open()) { toast(L("Ändrad till alkoholfri. Den räknas fortfarande i kvällens antal.", "Saved as alcohol-free. It stays in the count."), { ms: 5000, id: "water" }); return false; }
    B.quiet(function (ok) {
      if (!ok) { late(L("Ändrad till alkoholfri. Den räknas fortfarande i kvällens antal.", "Saved as alcohol-free. It stays in the count."), { ms: 5000, id: "water" }); PN.rpc("set_beer_type", { p_type: "alkfri" }); return; }
      try { var R = W.RIDE && W.RIDE._state && W.RIDE._state(); if (R && !U.drinks(me())) R.drinking = false; } catch (e) {}   // the ride list read "drank tonight" before the undo
      soft("ol0", { force: true, undo: false, action: W.MAINKIND ? W.MAINKIND.offerFree() : null, text: L("Alkoholfri öl. Räknas inte som alkohol.", "Alcohol-free beer. It does not count as alcohol.") });
    });
    return true;
  }

  /* ---------- the sheet ---------- */
  function tile(k, cls, fn) {
    var a = { type: "button", class: "kind-btn dk-t" + (cls ? " " + cls : ""), onclick: fn };
    a[SOFT.indexOf(k) >= 0 ? "data-soft" : "data-kind"] = k;
    return PN.el("button", a, [PN.el("span", { class: "kb-e", "aria-hidden": "true", html: icon(k) }), PN.el("span", { class: "kb-n", text: name(k) })]);
  }
  function choose(k) {
    PN.closeSheet();
    if (k === "ol") { if (W.MAINKIND) W.MAINKIND.beer(); } else if (SOFT.indexOf(k) >= 0) soft(k); else take(k);
  }
  function open() {
    if (hold || undoOf("annat")) { if (!hold || hold.via !== "main") undo(); return; }   // the small button says "Ångra"
    syncSoft();
    PN.openSheet(I.t("softTitle"), build);
  }
  function grid(l, cls) { return PN.el("div", { class: "kind-grid dk-grid" + (cls ? " " + cls : "") }, l.map(function (k) { return tile(k, SOFT.indexOf(k) >= 0 ? "soft-btn" : "", function () { choose(k); }); })); }
  function build(body) {
    var el = PN.el, left = X().left(), u = use(), lk = last(), mk = W.MAINKIND ? W.MAINKIND.own() : "ol", alc = order(u.c, mk), box = el("div", { class: "dk" });
    if (mk !== "ol") alc.unshift("ol");   // my big button is not for beer: beer is a tile like the others
    if (keptOn()) box.appendChild(el("button", { type: "button", class: "btn dk-undo", onclick: function () { PN.closeSheet(); undo(); } }, [el("span", { "aria-hidden": "true", html: W.PNI ? W.PNI.svg("undo", "") : "" }), el("b", { text: L("Ångra ", "Undo ") + two(THE, kept.kind) })]));
    if (lk && !(ALC.indexOf(lk) >= 0 ? left > 0 : softOff)) {
      box.appendChild(el("button", { type: "button", class: "btn dk-last" + (SOFT.indexOf(lk) >= 0 ? " dk-blue" : ""), "data-last": lk, onclick: function () { choose(lk); } }, [
        el("span", { class: "dk-li", "aria-hidden": "true", html: icon(lk) }), el("b", { text: name(lk) }), el("small", { text: L("Senast", "Last") })]));
    }
    if (!softOff) {
      box.appendChild(el("h3", { class: "dk-h dk-hb", text: I.t("softHead") }));
      box.appendChild(grid(SOFT, "soft-grid"));
      box.appendChild(el("p", { class: "muted dk-note", text: I.t("softNote") }));
    }
    box.appendChild(el("h3", { class: "dk-h", text: L("Med alkohol", "With alcohol") }));
    var info = el("p", { class: "muted dk-note", text: I.t("dkInfo") }), top = grid(alc.slice(0, 3)), more = grid(alc.slice(3)), mb = null;
    more.hidden = true;
    mb = el("button", { type: "button", class: "btn btn-ghost dk-more", text: L("Fler", "More"), onclick: function () { more.hidden = false; mb.remove(); } });
    box.appendChild(top); box.appendChild(mb); box.appendChild(more); box.appendChild(info);
    body.appendChild(box);
    // the 10-minute pause is for alcohol only: those tiles are grey and say how long; the rest works
    function paint() {
      var ms = X().left(), bl = PN.beerLeft ? PN.beerLeft() : 0;
      box.querySelectorAll(".kind-btn[data-kind]").forEach(function (b) {
        if (b.getAttribute("data-kind") !== "ol") { b.disabled = ms > 0; return; }
        b.disabled = bl > 0; b.querySelector(".kb-n").textContent = name("ol") + (bl > 0 ? " · " + U.mmss(bl) : "");   // beer has its own pause
      });
      info.textContent = ms > 0 ? I.t("otherWait", U.mmss(ms)) : I.t("dkInfo");
      return ms > 0 || (mk !== "ol" && bl > 0);
    }
    if (paint()) { var iv = setInterval(function () { if (!box.isConnected || !paint()) clearInterval(iv); }, 1000); }
  }

  /* ---------- start ---------- */
  D.addEventListener("visibilitychange", function () {
    if (D.visibilityState === "hidden") { deliver(true); if (sh) { softSend(); } }
    else pump();
  });
  W.addEventListener("online", function () { setTimeout(pump, 1500); });
  W.DRINKS = {
    init: function (a) { A = a; left(); setTimeout(left, OLD_MS + 1000); },
    onPoll: function () { left(); pump(); rideWords(); },
    onBeerAccepted: function () {},
    open: open, take: take, undo: undo, flush: flush, soft: soft, held: held, beerWasFree: beerWasFree, softParts: softParts, undoOf: undoOf, choose: choose, taken: function (at) { return taken({ tap: at }); }, onPaper: onPaper, forget: forget, sentAs: function (id, n) { base[id] = n; }, waiting: waiting,
    icon: icon, name: name, the: function (k) { return two(THE, k); }, news: NEWS, uses: use, waterAt: function () { return note().w; }, waters: function () { return note().vatten; }, softOff: function () { return softOff; },
    _: { order: order, merge: merge, note: note, queue: queue, deliver: deliver, state: function () { return { hold: hold, soft: sh, off: softOff }; } }   // tests
  };
  if (PN) PN.mod("DRINKS");
})();
