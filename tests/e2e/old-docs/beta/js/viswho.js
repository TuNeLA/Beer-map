/* PintsNow — VISWHO (lane groupslib, 1 Jan 2027; research T15-trust 3.5 B): say who sees you with the names of your groups. window.VISWHO.
   The choice "Vänner" in Synlighet did not mean friends. Your pin and your name go to everybody in ALL your groups (server rule
   olnu_pins 0340, "mates"); a friend who is in none of them sees only an area or the bar, with no name. So the choice is called
   "Mina grupper", and the line under it names the groups with their size. Only words: who sees what does not change.
   The groups come from my_groups: the copy on this phone at once, then a fresh answer. Not known yet = "Dina grupper".
   Loads after js/pnvis.js (its two words are registered again here). Hook: pnvis.js fill() calls note(p, mode). */
(function () {
  "use strict";
  var W = window, known = null, at = 0, busy = false, CUT = 20, FRESH_MS = 60000;
  function en() { return !!(W.I18N && W.I18N.lang === "en"); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function one(g) { var n = String(g.name || "").trim(), a = Array.from(n); if (a.length > CUT) n = a.slice(0, CUT - 1).join("").trim() + "…"; return n + ((g.member_count | 0) > 0 ? " (" + (g.member_count | 0) + ")" : ""); }
  // "Ludvika Lager (6) och Jobbet (11)" · more than two: "Ludvika Lager (6), Jobbet (11) och 2 till"
  function names(gs, e) {
    function T(sv, eng) { return e ? eng : sv; }
    var l = gs.slice(0, 2).map(one), more = gs.length - 2, and = T(" och ", " and ");
    return more > 0 ? l.join(", ") + and + more + T(" till", " more") : l.join(and);
  }
  // pure: [bold part, the rest]. gs = null: not known yet. e = English
  function words(m, gs, e) {
    function T(sv, eng) { return e ? eng : sv; }
    var all = m === "alla", many = gs && gs.length > 1, who = gs && gs.length ? names(gs, e) : "";
    if (gs && !gs.length) {
      return ["", T("Du är inte med i någon grupp. Ingen ser din pin eller ditt namn. ", "You are not in a group. Nobody sees your pin or your name. ") +
        (all ? T("Alla ser bara området eller krogen.", "Everyone sees only the area or the bar.")
          : T("Vänner ser bara området eller krogen. Andra ser ingenting.", "Friends see only the area or the bar. Others see nothing."))];
    }
    return [who, (who ? T(" ser", many ? " see" : " sees") : T("Dina grupper ser", "Your groups see")) + T(" din pin och ditt namn. ", " your pin and your name. ") +
      (all ? T("Alla andra ser bara området eller krogen, utan namn.", "Everyone else sees only the area or the bar, no name.")
        : T("Vänner som inte är med i en grupp ser bara området eller krogen, utan namn. Andra ser ingenting.",
          "Friends who are not in a group see only the area or the bar, no name. Others see nothing."))];
  }
  function groups() {
    if (known) return known;
    try { var c = W.WARM && W.WARM.get ? W.WARM.get("my_groups", {}) : null; return c && Array.isArray(c.data) ? c.data : null; } catch (e) { return null; }
  }
  function put(p, m) { var w = words(m, groups(), en()); p.innerHTML = (w[0] ? "<b>" + esc(w[0]) + "</b>" : "") + esc(w[1]); }
  function note(p, m) {
    if (m !== "alla" && m !== "vanner") return;   // Spöke: nobody sees you, no names needed
    put(p, m);
    var P = W.PN; if (busy || !P || !P.LIVE || !P.rpc || (known && Date.now() - at < FRESH_MS)) return;
    busy = true;
    P.rpc("my_groups").then(function (r) {
      busy = false; if (!r || r.error || !Array.isArray(r.data)) return;
      known = r.data; at = Date.now(); if (p.isConnected) put(p, m);
    }, function () { busy = false; });
  }
  W.addEventListener("olnu:warm", function (e) { var d = e.detail || {}; if (d.fn === "my_groups" && Array.isArray(d.data)) { known = d.data; at = Date.now(); } });
  var LBL = { "vis.vanner": ["Mina grupper", "My groups"], "vis.lblVanner": ["Syns: Grupper", "My groups"] };
  function pack(i) { var o = {}; Object.keys(LBL).forEach(function (k) { o[k] = LBL[k][i]; }); return o; }
  try {
    W.DIALEKT.register("sv-neutral", pack(0));
    W.DIALEKT.register("en-neutral", pack(1));
  } catch (e) {}
  W.VISWHO = { note: note, words: words, names: names };
  if (W.PN) PN.mod("VISWHO");
})();
