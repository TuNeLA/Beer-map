/* PintsNow — nights2 (logs2 item 1, 13 Dec 2026): "Vem är du ute med?" after the first ÖL! of a person without a group.
   Why: 2nd night: 0 of 56 people without a group came back, 17 of 77 in a group did. Push on: 12 of 13 came back.
   What: ONE calm card at the top of the map, after an accepted ÖL! (not an outbox beer), when
     - it is the first drink of the night (the very first ÖL! on this phone is one of these), and
     - the person has no group (cached group data first; else one my_groups call), and
     - the card did not show in the last 7 days, and max 2 times per phone (any answer or ✕ = 7 days quiet), and
     - no other prompt was shown this session (PNPROMPT: install card, push ask, ... share one slot).
   It is the one answer to that tap: no "Öl nr 1" toast (screen readers still get the fact), no "Vilken sort?" strip,
   no install card or push ask after it (PNPROMPT). Nothing in it pushes drinking: no count, no cheer.
   Buttons: "Bjud in gänget" (primary) makes a group (name "<Namn>s gäng") and opens the existing invite sheet
   (join.js: QR, code, Dela länk); "Jag har en kod" = the join form; "Jag är själv" / ✕ = close. A push row ("Slå på")
   shows only where web push works (iPhone: home-screen app) and the question was not answered yet.
   Hooks (PN.mod): init(api), onBeerAccepted (closes the strip of this tap). Public: FIRSTNIGHT.want(total, o), .show(o),
   ._state(), ._reset(). Storage (this phone): olnu.fn2 = { n, at } and olnu.fn2g = "1" once a group was seen. */
(function () {
  "use strict";
  var A = null, KEY = "olnu.fn2", GKEY = "olnu.fn2g", WEEK = 7 * 864e5, MAX_N = 2;
  var card = null, tapAt = 0;
  function L(s, e) { return window.I18N && window.I18N.L ? window.I18N.L(s, e) : s; }
  function W(n) { return window[n]; }
  function st() { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; } }
  function stSet(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function log(a) { try { if (window.PNLOG && window.PNLOG.event) window.PNLOG.event("fn2.card", { a: a }); } catch (e) {} }
  function ic(n) { try { return window.PNI && window.PNI.has(n) ? window.PNI.svg(n) : ""; } catch (e) { return ""; } }
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === "text") e.textContent = v; else if (k === "class") e.className = v; else if (k === "html") e.innerHTML = v;
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }

  /* ---------- group: known from cached data, else asked once ---------- */
  function groupsKnown() {   // true = has a group, false = surely none, null = do not know (ask)
    if (lsGet(GKEY) === "1") return true;
    try { var g = W("GANG") && W("GANG").data && W("GANG").data(); if (g && Array.isArray(g.groups) && g.groups.length) return true; } catch (e) {}
    try { var w = W("WARM") && W("WARM").get && W("WARM").get("my_groups", {}); if (w && Array.isArray(w.data)) return w.data.length > 0; } catch (e) {}
    return null;
  }
  function hasGroup() {
    var k = groupsKnown();
    if (k !== null || !A || !A.rpc) return Promise.resolve(k !== false);
    return A.rpc("my_groups", {}).then(function (r) {
      var gs = r && !r.error ? A.parseData(r.data) : null;
      if (!Array.isArray(gs)) return true;   // no answer: do not show the card
      return gs.length > 0;
    }, function () { return true; });
  }

  /* ---------- the rule ---------- */
  // total = drinks tonight after this ÖL!; o.queued = an outbox beer (no card); o.big = a 5/10/15 card plays (never here).
  function want(total, o) {
    o = o || {};
    if (!A || !A.LIVE || o.queued || o.big || (total | 0) !== 1 || document.hidden || card || sheetUp()) return false;
    if (lsGet(GKEY) === "1") return false;
    if (groupsKnown() === true) { lsSet(GKEY, "1"); return false; }
    var s = st();
    if ((s.n | 0) >= MAX_N || (s.at && Date.now() - s.at < WEEK)) return false;
    if (/[?&](join|j|inv|invite)=/.test(location.search) || lsGet("olnu.jn.pending")) return false;   // a group link is on its way
    if (!promptFree()) return false;   // another prompt this session: it keeps the slot
    if (groupsKnown() === false) promptTake();   // sure now; else show() takes the slot once my_groups said "no group"
    tapAt = Date.now();
    return true;
  }
  function promptFree() { var P = W("PNPROMPT"); return !(P && P.can && !P.can()); }
  function promptTake() { var P = W("PNPROMPT"); if (P && P.mark) P.mark("firstnight"); }
  // o.fallback(): the normal answer of the tap (the person has a group after all, or the card cannot show)
  function show(o) {
    o = o || {};
    var fb = function () { tapAt = 0; try { if (o.fallback) o.fallback(); } catch (e) {} };
    return hasGroup().then(function (has) {
      if (has) { lsSet(GKEY, "1"); fb(); return false; }
      if (card || document.hidden || sheetUp()) { fb(); return false; }   // a sheet (start "Vem går du ut med?", Var dricker du?) is up
      var P = W("PNPROMPT");
      if (P && P.can && !P.can() && P._m !== "firstnight" && sessionPrompt() !== "firstnight") { fb(); return false; }
      promptTake();
      var s = st(); s.n = (s.n | 0) + 1; s.at = Date.now(); stSet(s);
      build();
      stripOff();
      log("shown");
      return true;
    });
  }
  function sheetUp() { try { return !!(A && A.sheetOpen && A.sheetOpen()); } catch (e) { return false; } }
  function sessionPrompt() { try { return sessionStorage.getItem("pn.prompted"); } catch (e) { return null; } }
  function stripOff() { try { if (W("BARSPLUS") && W("BARSPLUS").hideStrip) W("BARSPLUS").hideStrip(); } catch (e) {} }
  function close(a) {
    if (!card) return;
    var c = card; card = null; tapAt = 0;
    document.removeEventListener("keydown", onKey, true);
    c.classList.add("fn2-out");
    setTimeout(function () { c.remove(); }, 220);
    if (a) log(a);
  }
  function onKey(e) { if (e.key === "Escape" && card) close("close"); }

  /* ---------- the card ---------- */
  function myName() { try { return String((A.getName && A.getName()) || lsGet("olnu.name") || "").trim(); } catch (e) { return ""; } }
  function groupName() {
    var n = myName().slice(0, 28);
    if (!n) return L("Mitt gäng", "My crew");
    return n + (/[sxz]$/i.test(n) ? L(" gäng", "'s crew") : L("s gäng", "'s crew"));
  }
  function create(btn) {
    if (!A || btn.disabled) return;
    btn.disabled = true; btn.setAttribute("aria-busy", "true");
    var go = function () {
      A.rpc("create_group", { p_name: groupName(), p_display_name: A.getName ? A.getName() : myName() }).then(function (r) {
        btn.disabled = false; btn.removeAttribute("aria-busy");
        if (r.error || !r.data) { A.toast(A.errMsg ? A.errMsg(r.error) : L("Det gick inte. Försök igen.", "That failed. Try again."), { err: true }); return; }
        var g = A.parseData(r.data) || {};
        lsSet(GKEY, "1"); log("create"); close();
        try { A.refresh(); } catch (e) {}
        if (W("JOIN") && W("JOIN").openGroup && g.code) W("JOIN").openGroup(g, true); else if (A.showGroups) A.showGroups();
      }, function () { btn.disabled = false; btn.removeAttribute("aria-busy"); });
    };
    if (A.withName) A.withName(go); else go();
  }
  function pushRow() {
    var P = W("PUSH");
    var ok = false; try { ok = !!(A.PUSH_ON && P && P.supported && P.supported() && Notification.permission === "default" && (!P.want || P.want() !== "0")); } catch (e) { ok = false; }
    if (!ok) return null;
    var txt = h("span", { class: "fn2-pt" }, [h("b", { text: L("Få en notis när gruppen drar ut", "Get a notification when your friends go out") }),
      h("small", { text: L("Max en per kväll om vänner ute. Aldrig mitt i natten.", "Max one a night about friends out. Never in the middle of the night.") })]);
    var b = h("button", { type: "button", class: "ds-btn ds-btn-secondary fn2-pb", text: L("Slå på", "Turn on") });
    var row = h("div", { class: "fn2-push" }, [h("span", { class: "fn2-pi", "aria-hidden": "true", html: ic("bell") }), txt, b]);
    b.addEventListener("click", function () {
      b.disabled = true; log("push");
      var key = (window.OLNU_CONFIG || {}).VAPID_PUBLIC_KEY || "";
      var p; try { p = P.enable(A.rpc, key); } catch (e) { p = Promise.resolve("error"); }
      Promise.resolve(p).then(function (res) {
        var on = res === "on";
        row.classList.add(on ? "fn2-on" : "fn2-no");
        row.innerHTML = "";
        row.appendChild(h("span", { class: "fn2-pi", "aria-hidden": "true", html: ic(on ? "check" : "bell-off") }));
        row.appendChild(h("span", { class: "fn2-pt", role: "status" }, [h("b", { text: on ? L("Notiser är på", "Notifications are on") : L("Notiser är av", "Notifications are off") }),
          h("small", { text: on ? L("Du får veta när gruppen drar ut.", "You will know when your friends go out.") : L("Du kan slå på dem i Inställningar.", "You can turn them on in Settings.") })]));
      }, function () { b.disabled = false; });
    });
    return row;
  }
  function build() {
    var x = h("button", { type: "button", class: "fn2-x", "aria-label": L("Stäng", "Close"), html: ic("x"), onclick: function () { close("close"); } });
    var head = h("div", { class: "fn2-h" }, [h("span", { class: "fn2-i", "aria-hidden": "true", html: ic("users") }),
      h("div", { class: "fn2-ht" }, [h("h2", { class: "fn2-t", id: "fn2-t", text: L("Vem är du ute med?", "Who are you out with?") }),
        h("p", { class: "fn2-s", text: L("Bjud in gruppen, så ser ni varandra på kartan.", "Invite your friends, then you see each other on the map.") })]), x]);
    var inv = h("button", { type: "button", class: "ds-btn ds-btn-primary fn2-inv", html: ic("user-plus") + "<span></span>" });
    inv.querySelector("span").textContent = L("Bjud in gruppen", "Invite your friends");
    inv.addEventListener("click", function () { create(inv); });
    var code = h("button", { type: "button", class: "ds-btn ds-btn-secondary fn2-code", text: L("Jag har en kod", "I have a code"),
      onclick: function () { close("code"); try { if (window.PN && PN.showJoin) PN.showJoin(); else if (A.showGroups) A.showGroups(); } catch (e) {} } });
    var alone = h("button", { type: "button", class: "ds-btn ds-btn-ghost fn2-alone", text: L("Jag är själv", "I'm on my own"), onclick: function () { close("alone"); } });
    card = h("section", { class: "fn2", role: "dialog", "aria-modal": "false", "aria-labelledby": "fn2-t" },
      [head, inv, h("div", { class: "fn2-row" }, [code, alone]), pushRow()]);
    document.body.appendChild(card);
    document.addEventListener("keydown", onKey, true);
  }

  var G = window;   // same export form as walktime.js (one module global, registered with PN.mod)
  G.FIRSTNIGHT = {
    init: function (api) { A = api; },
    // the strip ("Vilken sort?") of the same tap comes after this answer: the card replaces it
    // (sure: no group known → at once; else show() closes it when the card comes, so a person with a group keeps the strip)
    onBeerAccepted: function () {
      if (!tapAt || Date.now() - tapAt > 5000) return;
      if (groupsKnown() === false) stripOff();
      setTimeout(function () { if (card) stripOff(); }, 1000);
    },
    want: want, show: show, close: function () { close("close"); },
    _state: function () { return { s: st(), g: lsGet(GKEY), open: !!card, tapAt: tapAt }; },
    _reset: function () { try { localStorage.removeItem(KEY); localStorage.removeItem(GKEY); } catch (e) {} close(); }
  };
  if (G.PN && G.PN.mod) G.PN.mod("FIRSTNIGHT");
})();
