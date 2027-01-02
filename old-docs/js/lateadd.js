/* PintsNow — LATEADD (lane lateadd, owner 26 Dec 2026: "if I hold the beer button I can add extra drinks that I've forgotten
   to add"). window.LATEADD = PN.lateadd. Server: migration 0567 (add_late_drinks, undo_late_drinks, my_night_log.late).
   1. Hold the big round button 0.5 s → the sheet "Glömt en dryck?": − n + for Öl and each other kind, one button to save.
      It works in every state of the button (ÖL!, Ångra, the wait timer): the wait is when people remember. The click of
      the same press is eaten, so a hold never logs a beer and never undoes one.
      Same sheet from Min kväll (nightlog.js): the way in for a keyboard, a screen reader and people who do not know the hold.
   2. Save = one RPC. The drinks count tonight. The wait does not start, the pin does not move, no heat point, no push.
      Max 5 beers + 5 others at once, 10 a night (server). One key per sheet: a retry on a weak signal never counts double.
   3. The answer is ONE plain line with Ångra (2 min). Passing 5 / 10 / 15 shows the same care card as a normal beer.
   It took over the two old hold gestures of delight.js (0.7 s = fill the glass, 3 s in the wait = a secret line). */
(function () {
  "use strict";
  var W = window, D = document, PN = W.PN, U = W.U;
  var HOLD_MS = 500, MOVE_PX = 16, MAX = 5;
  var FIRST = ["vin", "cider", "drink", "shot"], MORE = ["rom", "whisky", "grogg", "bubbel", "annat"];
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function key() {
    if (W.crypto && W.crypto.randomUUID) return W.crypto.randomUUID();
    return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, function (c) { return (+c ^ W.crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16); });
  }
  function drinksTxt(n) { return n === 1 ? L("1 dryck", "1 drink") : n + L(" drycker", " drinks"); }
  function kindName(k) { return k === "ol" ? L("Öl", "Beer") : ((W.I18N && W.I18N.t("kinds") || {})[k] || ["", k])[1]; }
  function kindIcon(k) { var P = W.PNI; return !P ? "" : k === "ol" ? P.svg("beer", "pn-kind-i") : P.kind(k, "pn-kind-i"); }

  /* ---------- the sheet ---------- */
  function row(st, k, paint) {
    var name = kindName(k), num = PN.el("output", { class: "la-n", "aria-live": "polite" });
    function b(d, sign, label) {
      return PN.el("button", { type: "button", class: "la-b", "aria-label": label + " " + name, text: sign, onclick: function () {
        st.n[k] = Math.max(0, Math.min(MAX, (st.n[k] | 0) + d)); paint();
      } });
    }
    var minus = b(-1, "−", L("Ta bort en", "Remove one")), plus = b(1, "+", L("Lägg till en", "Add one"));
    st.paint.push(function (sum) {
      var n = st.n[k] | 0;
      num.textContent = String(n); num.classList.toggle("on", n > 0);
      minus.disabled = st.busy || n < 1;
      plus.disabled = st.busy || (k === "ol" ? n >= MAX : sum.others >= MAX);
    });
    return PN.el("div", { class: "la-row", "data-late": k }, [
      PN.el("span", { class: "la-i", "aria-hidden": "true", html: kindIcon(k) }), PN.el("span", { class: "la-k", text: name }), minus, num, plus]);
  }
  function sums(st) {
    var o = 0; Object.keys(st.n).forEach(function (k) { if (k !== "ol") o += st.n[k] | 0; });
    return { beers: st.n.ol | 0, others: o, all: (st.n.ol | 0) + o };
  }
  function build(body) {
    var st = { n: { ol: 1 }, paint: [], busy: false, key: key() };
    var save = PN.el("button", { type: "button", class: "btn btn-amber la-save", onclick: function () { send(st, paint); } });
    function paint() {
      var s = sums(st);
      st.paint.forEach(function (f) { f(s); });
      save.disabled = st.busy || !s.all;
      save.textContent = st.busy ? L("Lägger till…", "Adding…") : s.all ? L("Lägg till ", "Add ") + drinksTxt(s.all) : L("Välj antal", "Choose how many");
    }
    var more = PN.el("div", { class: "la-more", hidden: true }, MORE.map(function (k) { return row(st, k, paint); }));
    var open = PN.el("button", { type: "button", class: "btn btn-ghost la-open", text: L("Fler sorter", "More kinds"), onclick: function () { more.hidden = false; open.remove(); } });
    body.appendChild(PN.el("div", { class: "la" }, [
      PN.el("p", { class: "muted", text: L("Räknas till i kväll. Kartan och väntetiden ändras inte.", "Counted for tonight. The map and the wait do not change.") }),
      PN.el("div", { class: "la-list" }, [row(st, "ol", paint)].concat(FIRST.map(function (k) { return row(st, k, paint); }), [more, open])),
      PN.el("div", { class: "la-foot" }, [save])]));
    paint();
  }
  function openSheet() {
    if (!PN.LIVE) return;
    PN.openSheet(L("Glömt en dryck?", "Forgot a drink?"), build, { now: true });
  }

  /* ---------- save + undo ---------- */
  // Used only when nothing is logged tonight (the server's row needs a point). Rough, and the pin stays hidden.
  function rough() {
    var h = U.ls.getJSON("olnu.home", null), p = PN.s.lastLoc || (h && isFinite(h.lat) ? h : null) || { lat: 59.33, lng: 18.06 };
    return { lat: Math.round(p.lat * 100) / 100, lng: Math.round(p.lng * 100) / 100 };
  }
  function fail(st, paint, text) { st.busy = false; paint(); PN.toast(text, { err: true, id: "late", ms: 6000 }); }
  function send(st, paint) {
    var s = sums(st), oth = {}, p = rough();
    if (st.busy || !s.all) return;
    if (W.X8 ? W.X8.off() : navigator.onLine === false) { fail(st, paint, L("Ingen täckning. Prova igen när du är online.", "No signal. Try again when you are online.")); return; }
    Object.keys(st.n).forEach(function (k) { if (k !== "ol" && st.n[k] > 0) oth[k] = st.n[k]; });
    st.busy = true; paint();
    var ask = { p_key: st.key, p_beers: s.beers, p_others: oth, p_lat: p.lat, p_lng: p.lng };
    U.ls.setJSON(PAPER, { a: ask, at: Date.now(), next: Date.now() + 30e3 });
    Promise.resolve(PN.s.authed ? null : PN.signIn()).then(function () { return PN.rpc("add_late_drinks", ask); }).then(function (r) {
      U.ls.del(PAPER);
      if (r.error) {
        fail(st, paint, U.missing(r.error) ? L("Det går inte att lägga till i efterhand än.", "Adding afterwards does not work yet.") : PN.errMsg(r.error, L("Kunde inte lägga till. Prova igen.", "Could not add. Try again.")));
        return;
      }
      var d = PN.parseData(r.data) || {};
      if (!d.ok) {
        fail(st, paint, (d.left | 0) > 0 ? L("Du kan lägga till ", "You can add ") + (d.left | 0) + L(" till i kväll.", " more tonight.") : L("Max 10 drycker i efterhand per kväll.", "Max 10 drinks afterwards per night."));
        return;
      }
      PN.closeSheet();
      if (s.beers && PN.beerUndo) PN.beerUndo.drop();   // the server closed the undo of the beer before
      // "Vilken öl?" of the beer before: a pick now would land on the forgotten beer. After the sheet's own way back in the history.
      if (s.beers) setTimeout(function () { try { W.OLNU_STRIP.close(); } catch (e) {} }, 300);
      counts(d);
      try { W.FX.vibrate(20); } catch (e) {}
      var say = function () { added(d); };
      if (!PN.drinkFx(d.drinks | 0, d.before | 0, { onClose: say })) say();
    }).catch(function () { U.ls.del(PAPER); fail(st, paint, L("Kunde inte lägga till. Prova igen.", "Could not add. Try again.")); });
  }
  // On paper until the answer is here. A page that died in these seconds: the next start sends it again with the same key (the server counts it one time) and says so.
  var PAPER = "olnu.lateHold";
  function left() {
    var p = U.ls.getJSON(PAPER, null), t = Date.now(); if (!p || t < p.next) return;
    if (U.next5am(new Date(p.at)).getTime() <= t) { U.ls.del(PAPER); return; }   // an other night: it may have arrived, so nothing is said (the rule of js/outbox.js)
    if (!PN.s.authed || (W.X8 && W.X8.off())) return;
    p.next = t + 30e3; U.ls.setJSON(PAPER, p);
    PN.rpc("add_late_drinks", p.a).then(function (r) {
      if (r.error && W.X8 && W.X8.isNet(r.error, r.status)) return;   // the next poll tries again
      U.ls.del(PAPER); var d = r.error ? {} : PN.parseData(r.data) || {};
      if (d.ok) { counts(d); added(d); } else PN.toast(L("De glömda dryckerna räknades inte. Försök igen.", "The forgotten drinks did not count. Try again."), { err: true, id: "late", ms: 8000 });
    }, function () {});
  }
  function counts(d) {
    PN.saveNight(d, false);
    var me = PN.s.meState;
    if (me) { me.beer_count = d.beer_count | 0; me.other_count = d.other_count | 0; if (d.id) me.undo_until = null; }
    PN.tickCooldown(); PN.updateCounts(); PN.refresh();
  }
  function driving() { try { return !!W.SKJUTS.driving(); } catch (e) { return false; } }
  function added(d) {
    var until = Date.parse(d.undo_until), left = isFinite(until) ? until - Date.now() : 0;
    PN.toast(L("La till ", "Added ") + drinksTxt(d.added | 0) + ". " + (d.drinks | 0) + L(" i kväll.", " tonight.") + (driving() ? L(" Kör inte bil.", " Do not drive.") : ""), {
      id: "late", ms: 9000, urgent: 1, action: left > 5000 ? { label: L("Ångra", "Undo"), fn: function () { undo(d.id); } } : null });
  }
  function undo(id) {
    PN.rpc("undo_late_drinks", { p_id: id }).then(function (r) {
      var d = r.error ? null : PN.parseData(r.data);
      if (!d || !d.ok) { PN.toast(d ? L("Det går inte att ångra längre.", "It is too late to undo.") : L("Kunde inte ångra. Prova igen.", "Could not undo. Try again."), { err: true, id: "late" }); return; }
      counts(d);
      PN.toast(L("Borttaget. ", "Removed. ") + (d.drinks | 0) + L(" i kväll.", " tonight."), { id: "late", ms: 4000, ok: true });
    });
  }

  /* ---------- the hold ----------
     On the window, before the page: the button is disabled in the wait (no events of its own), and the driver's LÄSK! tap
     listens on the document. The place under the finger decides, so a sheet over the dock never starts a hold. */
  var tm = null, sx = 0, sy = 0, at = 0, held = false, eatUntil = 0;
  function onBeer(x, y) { var e = isFinite(x) && isFinite(y) ? D.elementFromPoint(x, y) : null; return !!(e && e.closest && e.closest("#btn-beer")); }
  function cancel() { clearTimeout(tm); tm = null; var b = D.getElementById("btn-beer"); if (b) b.classList.remove("la-hold"); }
  function start(p) {
    if (tm && Date.now() - at < 400) return;   // pointer + touch of the same press
    cancel(); held = false;
    if (!PN.LIVE || PN.s.busy || !onBeer(p.clientX, p.clientY)) return;
    sx = p.clientX; sy = p.clientY; at = Date.now();
    D.getElementById("btn-beer").classList.add("la-hold");
    tm = setTimeout(function () {
      cancel(); if (PN.s.busy) return;
      held = true; eatUntil = Date.now() + 10000;
      try { W.FX.vibrate(25); } catch (e) {}
      openSheet();
    }, HOLD_MS);
  }
  function move(p) { if (tm && Math.abs(p.clientX - sx) + Math.abs(p.clientY - sy) > MOVE_PX) cancel(); }
  // lane hands (T1-buttons 3): a short tap on the clock says when the pause ends. Before: nothing (a disabled button gets no click). The words
  // are neutral ("Paus"), and the button in the toast shows the sheet that the hold opens.
  function clock() {
    var b = D.getElementById("btn-beer"), m = b && b.classList.contains("cooldown") && !b.classList.contains("undo") ? /(\d+):(\d\d)/.exec((D.getElementById("beer-label") || {}).textContent || "") : null;
    if (!m) return;
    PN.toast(L("Paus till ", "Pause until ") + U.timeHM(Date.now() + (m[1] * 60 + +m[2]) * 1000) + ".", { id: "wait", ms: 6000, action: { label: L("Glömt en dryck?", "Forgot a drink?"), fn: function () { openSheet(); } } });
  }
  function end(e) {
    var tap = !!tm && !(e && /cancel/.test(e.type));   // tm = still the same press: it did not move and it was no hold
    cancel(); if (held) { held = false; eatUntil = Date.now() + 400; } else if (tap) clock();
  }
  function touch(f) { return function (e) { var t = e.touches && e.touches[0]; if (t) f(t); }; }
  W.addEventListener("pointerdown", function (e) { if (e.isPrimary !== false && !e.button) start(e); }, true);
  W.addEventListener("pointermove", move, true);
  W.addEventListener("pointerup", end, true);
  W.addEventListener("pointercancel", end, true);
  // iPhone may send no pointer events for a disabled button; touch events still come
  W.addEventListener("touchstart", touch(start), { capture: true, passive: true });
  W.addEventListener("touchmove", touch(move), { capture: true, passive: true });
  W.addEventListener("touchend", end, { capture: true, passive: true });
  W.addEventListener("touchcancel", end, { capture: true, passive: true });
  W.addEventListener("click", function (e) {
    if (e.isTrusted && Date.now() < eatUntil) { eatUntil = 0; e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  W.addEventListener("contextmenu", function (e) { if (tm || held || onBeer(e.clientX, e.clientY)) e.preventDefault(); }, true);

  W.LATEADD = PN.lateadd = { open: openSheet, onPoll: left };
  PN.mod("LATEADD");
})();
