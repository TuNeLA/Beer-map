/* PintsNow — Synlighet (ds42, ux3 #8): ONE control for who sees you on the map, on the rail button (was a Spökläge toggle):
     Alla      = everyone sees your area (or your bar); friends see your pin (as before)
     Bara vänner = friends + group mates see you; strangers see nothing (server: set_visibility, migration 0340, owner-run)
     Spöke     = nobody sees you; your drinks still count (the existing spökläge: olnu.ghostMode + post_beer_v2 p_hidden)
   The "Bara vänner" option shows only when the server has it (my_visibility answers); else Alla / Spöke as before.
   sweepE T-07 (review 13 Dec, owner O-8): the eye opens ONE half sheet "Synlighet" (was a small menu): Vem ser dig?,
   Plats för nya öl (Exakt | Område, the dock control's twin), Hemzon, Låt mig hittas (near.js), Göm min pin (with a pin).
   SOS lives in Min kväll › Ta dig hem. Profil and Inställningar › Integritet hold ONE link row (linkRow) each.
   The dock "Exakt plats" stays and is grey + "Spöke" in ghost mode (html.pn-spoke).
   fixA P-05 (polish 24 Nov: new users tapped the people icon + "Vänner" to find friends): the rail button is ALWAYS an eye
   (eye-off for Spöke), never the people icon. One word set everywhere: Alla / Vänner / Spöke.
   window.PNVIS = { mode, setMode, open, close, isOpen, label, linkRow, settingsBlock, settingsRows, _srv }. Copy: DIALEKT keys "vis.*" (sv-neutral). */
(function () {
  "use strict";
  var KEY = "olnu.visMode", srv = null, asked = false;
  var P = {
    "vis.head": "Vem ser dig?",
    "vis.alla": "Alla", "vis.vanner": "Vänner", "vis.spoke": "Spöke",
    // fixS T-09: honest per group of people (server rule 0340, unchanged): your groups see the pin + name; a friend
    // outside your groups and strangers see only the area (or the bar), no name.
    "vis.allaNote": "Gänget ser din pin och ditt namn. Vänner utanför gänget och alla andra ser bara området eller krogen, utan namn.",
    "vis.vannerNote": "Gänget ser din pin och ditt namn. Vänner utanför gänget ser bara området. Andra ser ingenting.",
    "vis.spokeNote": "Ingen ser dig på kartan. Dina öl räknas ändå.",
    "vis.lblAlla": "Syns: Alla", "vis.lblVanner": "Syns: Vänner", "vis.lblSpoke": "Spöke",
    "vis.hide": "Göm min pin", "vis.hideSub": "Ta bort pinnen från kartan ikväll",
    "vis.home": "Hemzon", "vis.homeOn": "På · {r} m · hemma syns bara ett område", "vis.homeOff": "Av · sätt ditt hem",
    "vis.sos": "SOS till gänget", "vis.sosSub": "Skicka din exakta plats till gruppen",
    "vis.sosTitle": "SOS", "vis.sosLead": "Bara när något är fel. Vid fara: ring 112.",
    "vis.all": "Alla inställningar", "vis.allSub": "Integritet, plats och trygghet",
    "vis.setHead": "Synlighet & trygghet"
  };
  try { if (window.DIALEKT && window.DIALEKT.register) window.DIALEKT.register("sv-neutral", P); } catch (e) {}
  // E8 (lane i18n): the English pack (DIALEKT.t reads "en-neutral" when the app is in English; js/lang.js)
  try { if (window.DIALEKT && window.DIALEKT.register) window.DIALEKT.register("en-neutral", { "vis.head": "Who sees you?", "vis.alla": "Everyone", "vis.vanner": "Friends only", "vis.spoke": "Ghost",
    "vis.allaNote": "The crew sees your pin and your name. Friends outside the crew and everyone else see only the area or the bar, no name.",
    "vis.vannerNote": "The crew sees your pin and your name. Friends outside the crew see only the area. Others see nothing.",
    "vis.spokeNote": "Nobody sees you on the map. Your beers still count.", "vis.lblAlla": "Visible", "vis.lblVanner": "Friends", "vis.lblSpoke": "Ghost",
    "vis.hide": "Hide my pin", "vis.hideSub": "Remove the pin from the map tonight", "vis.home": "Home zone", "vis.homeOn": "On · {r} m · at home only an area shows",
    "vis.homeOff": "Off · set your home", "vis.sos": "SOS to the crew", "vis.sosSub": "Send your exact position to the group", "vis.sosTitle": "SOS",
    "vis.sosLead": "Only when something is wrong. In danger: call 112.", "vis.all": "All settings", "vis.allSub": "Privacy, place and safety", "vis.setHead": "Visibility & safety" }); } catch (e) {}
  // sweepE T-07: the texts of the one privacy sheet (sv + en twin)
  var XT = {"vis.title": ["Synlighet", "Visibility"], "vis.precHead": ["Plats för nya öl", "Place for new beers"], "vis.exact": ["Exakt plats", "Exact spot"], "vis.area": ["Bara område", "Area only"], "vis.precExact": ["Nya öl visar din exakta plats för den som får se dig.", "New beers show your exact spot to those who may see you."], "vis.precArea": ["Nya öl visar bara området.", "New beers show only the area."], "vis.precSpoke": ["Spöke: ingen pin syns. Valet gäller när du syns igen.", "Ghost: no pin shows. The choice holds when you are visible again."]};
  function TX(k) { return I18N.L(XT[k][0], XT[k][1]); }
  function T(k, v) { try { if (window.DIALEKT && window.DIALEKT.t) return window.DIALEKT.t(k, v || {}, P[k]); } catch (e) {} return String(P[k] || k).replace(/\{(\w+)\}/g, function (m, n) { return v && v[n] != null ? v[n] : ""; }); }
  function W(n) { return window[n] || null; }
  function api() { try { return W("PNDS") && W("PNDS")._A ? W("PNDS")._A() : null; } catch (e) { return null; } }
  function ic(n, c) { try { return W("PNI") ? W("PNI").svg(n, c || "") : ""; } catch (e) { return ""; } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function ghost() { return ls("olnu.ghostMode") === "1"; }
  function mode() { return ghost() ? "spoke" : ls(KEY) === "vanner" && srv !== false ? "vanner" : "alla"; }
  var TXT = { alla: ["vis.alla", "eye", "vis.allaNote", "vis.lblAlla"],
    vanner: ["vis.vanner", "users", "vis.vannerNote", "vis.lblVanner"],
    spoke: ["vis.spoke", "eye-off", "vis.spokeNote", "vis.lblSpoke"] };
  function label() { return T(TXT[mode()][3]); }
  function probe() {
    if (asked) return; var A = api(); if (!A || !A.rpc || !A.LIVE) return; asked = true;
    if (!A.authed || !A.authed()) { asked = false; return; }   // fixS T-18: no account yet = no answer yet (was: srv=false for good)
    A.rpc("my_visibility").then(function (r) {
      // fixS T-18: only a missing RPC (old server) hides "Bara vänner"; no_session / timeout / 5xx → ask again later
      if (r && r.error) { if (window.U && window.U.missing && window.U.missing(r.error)) srv = false; else setTimeout(function () { asked = false; }, 15000); return; }
      var d = A.parseData ? A.parseData(r.data) : r.data; srv = true;
      // B3/B8 (24 Nov): a NEW install starts as "Bara vänner" (js/privstart.js). A server without 0534 answers false:
      // tell it once (a failed call = back to Alla, the server's answer).
      var PS = window.PN && window.PN.privStart, sync = PS && PS.needSync && PS.needSync();
      if (sync) { try { PS.synced(); } catch (e) {} }
      if (sync && !(d && d.friends_only) && !ghost() && ls(KEY) === "vanner") {
        A.rpc("set_visibility", { p_friends_only: true }).then(function (x) { if (x && x.error) { ls(KEY, "alla"); paint(); } });
      } else if (d && d.friends_only && !ghost()) ls(KEY, "vanner");
      paint();
    }, function () { setTimeout(function () { asked = false; }, 15000); });
  }
  function setMode(m) {
    var A = api(), prev = mode(); if (m === prev) return;
    if (m === "spoke") ls("olnu.ghostMode", "1"); else ls("olnu.ghostMode", "0");
    // sec X3 H-2: Spöke also takes the pin (stop_beer) and the check-in (check_out) off the server, else friends still see them.
    // With no network that was one try, and then my pin stood on the map until 05:00 while the app said "ingen ser dig". Now both stay on the phone until the server has them (js/later.js).
    var K = W("LATER"), off = function (k, fn) { return K ? K.put(k, {}) : A.rpc(fn); };
    if (m === "spoke" && A && A.rpc && A.LIVE) {
      off("out", "check_out"); off("ghost", "stop_beer").then(function (r) {
        if (!r || r.state !== "kept") { try { if (A.refresh) A.refresh(); } catch (e) {} return; }
        if (A.myBeer() || A.myCheckin()) A.toast(I18N.L("Inget nät. Din pin syns tills du har nät igen. Låt appen vara öppen.", "No signal. Your pin shows until you have signal again. Keep the app open."), { id: "vis-kept", ms: 9000, urgent: 1, kind: "safety" });
      });
    } else if (K) { K.drop("ghost"); K.drop("out"); }
    if (m !== "spoke") ls(KEY, m);
    if (srv && A && A.rpc) A.rpc("set_visibility", { p_friends_only: m === "vanner" }).then(function (r) {
      if (r && r.error) { ls(KEY, prev === "vanner" ? "vanner" : "alla"); paint(); try { A.toast(I18N.L("Det gick int' att ändra. Försök igen.", "Could not change it. Try again."), { err: true }); } catch (e) {} }
    });
    try { if (A && A.updateCounts) A.updateCounts(); } catch (e) {}
    try { if (A && A.toast) A.toast(m === "spoke" ? I18N.L("Spöke: ingen ser dig. Ölen räknas ändå.", "Ghost: nobody sees you. Your beers still count.") : prev === "spoke" ? I18N.L("Synlig igen. Din pin syns från nästa ÖL!", "Visible again. Your pin shows from the next BEER!") : m === "vanner" ? I18N.L("Bara gänget och vänner ser dig nu.", "Only the crew and friends see you now.") : I18N.L("Alla ser ditt område igen. Gänget ser din pin.", "Everyone sees your area again. The crew sees your pin."), { id: "pn-vis", ms: 3000 }); } catch (e) {}
    paint(); refill();
  }
  function paint() {
    var b = document.getElementById("pn-ghost"); if (!b) return;
    var m = mode(), t = TXT[m], name = T(t[0]);
    if (b.getAttribute("data-vis") !== m) {
      b.setAttribute("data-vis", m);
      var dot = b.querySelector(".pn-rail-dot"), lb = b.querySelector(".mn-rail-l"); b.innerHTML = ic(m === "spoke" ? "eye-off" : "eye"); if (dot) b.appendChild(dot); if (lb) b.appendChild(lb);   // fixA P-05: an eye, never the people icon
    }
    var l = b.querySelector(".mn-rail-l"); if (l && l.textContent !== T(t[3])) l.textContent = T(t[3]);
    b.setAttribute("aria-label", I18N.L("Synlighet: ", "Visibility: ") + name + I18N.L(". Ändra", ". Change")); b.title = I18N.L("Synlighet: ", "Visibility: ") + name;
    b.setAttribute("aria-pressed", String(m !== "alla")); b.setAttribute("aria-haspopup", "dialog");
    // O-8 (sweepE T-07): the dock "Exakt plats" goes grey and says "Spöke" while ghost mode is on (pnds.css "sweepE T-07")
    var R = document.documentElement; if (R.classList.contains("pn-spoke") !== (m === "spoke")) R.classList.toggle("pn-spoke", m === "spoke");
    var sg = document.getElementById("prec-seg");
    if (sg) { var al = m === "spoke" ? I18N.L("Exakt plats: Spöke, ingen pin syns. Öppna Synlighet", "Exact spot: Ghost, no pin shows. Open Visibility") : I18N.L("Plats för nästa öl (tryck för att byta)", "Place for the next beer (tap to change)");
      if (sg.getAttribute("aria-label") !== al) sg.setAttribute("aria-label", al); }
  }

  /* ---------- sweepE T-07 + T-32 (review 13 Dec, owner O-8): ONE privacy sheet ----------
     The eye opens a half sheet "Synlighet" (was a popover menu; DR-07: one container type). It holds every privacy control:
       Vem ser dig? Alla | Vänner | Spöke  ·  Plats för nya öl: Exakt | Område (the dock control's twin; grey in Spöke)
       ·  Hemzon ›  ·  Låt mig hittas ikväll (near.js switches)  ·  Göm min pin (only with a pin tonight)
     SOS is NOT here any more: it lives in Min kväll › Ta dig hem (pnikv.js), with 112. Profil and Inställningar › Integritet
     each hold ONE link row "Synlighet: Alla ›" to this sheet (settingsRows / linkRow). The dock "Exakt plats" stays
     (owner O-8) and shows "Spöke" in grey while ghost mode is on (html.pn-spoke, pnds.css "sweepE T-07"). */
  function row(icon, title, sub, onClick, cls, right) {
    var b = document.createElement("button"); b.type = "button"; b.className = "ds-row pn-row mn-vis-row" + (cls ? " " + cls : "");
    b.innerHTML = '<span class="ds-row-i" aria-hidden="true">' + ic(icon) + '</span><span class="ds-row-t"><span>' + esc(title) + "</span>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span>" + (right || '<span class="ds-chev" aria-hidden="true"></span>');
    b.addEventListener("click", function (e) { e.stopPropagation(); onClick(e); }); return b;
  }
  function myPin() { var A = api(); try { return !!(A && A.LIVE && A.myBeer && A.myBeer() && A.showStopSheet); } catch (e) { return false; } }
  function homeSub() { var H = W("HOMEZONE"), h = null; try { h = H && H.home ? H.home() : null; } catch (e) {} return h ? T("vis.homeOn", { r: h.r || 300 }) : T("vis.homeOff"); }
  function prec() { var P = W("PN"); return P && P.s && P.s.prec ? P.s.prec : ls("olnu.prec") === "area" ? "area" : "exact"; }
  function seg(m, opts) {
    var s = document.createElement("div"); s.className = "gm-seg pn-vis-seg"; s.setAttribute("role", "radiogroup"); s.setAttribute("aria-label", T("vis.head"));
    opts.forEach(function (k) {
      var b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(k === m)); b.setAttribute("data-vis", k);
      b.innerHTML = ic(TXT[k][1]) + "<span>" + esc(T(TXT[k][0])) + "</span>"; b.addEventListener("click", function (e) { e.stopPropagation(); setMode(k); });
      s.appendChild(b);
    });
    return s;
  }
  // Exakt | Område: the dock control's twin. A tap clicks the REAL dock button (app-map.js owns PN.s.prec + olnu.prec).
  function precSeg(m) {
    var ghostOn = m === "spoke", cur = prec();
    var s = document.createElement("div"); s.className = "gm-seg pn-vis-seg mn-vis-prec"; s.setAttribute("role", "radiogroup"); s.setAttribute("aria-label", TX("vis.precHead"));
    [["exact", "pin", "vis.exact"], ["area", "area", "vis.area"]].forEach(function (x) {
      var b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("data-prec", x[0]);
      b.setAttribute("aria-checked", String(cur === x[0])); b.disabled = ghostOn;
      b.innerHTML = ic(x[1]) + "<span>" + esc(TX(x[2])) + "</span>";
      b.addEventListener("click", function (e) {
        e.stopPropagation(); if (ghostOn || prec() === x[0]) return;
        var real = document.getElementById(x[0] === "exact" ? "prec-exact" : "prec-area"); if (real) real.click();
        setTimeout(refill, 0);
      });
      s.appendChild(b);
    });
    return s;
  }
  function shareBox() {   // "Låt mig hittas ikväll": near.js draws its own two switches (the same element as in Vänner)
    var N = W("NEAR"); if (!N || !N.profileSheet) return null;
    var tmp = document.createElement("div"); try { N.profileSheet(tmp); } catch (e) { return null; }
    var sh = tmp.querySelector(".nr-share"); if (!sh) return null;
    sh.classList.add("mn-vis-share"); return sh;
  }
  var box = null, shareEl = null;
  function fill() {
    if (!box) return;
    var m = mode(), opts = srv === false ? ["alla", "spoke"] : ["alla", "vanner", "spoke"];
    box.innerHTML = "";
    var h = document.createElement("h3"); h.className = "ds-section-h mn-vis-h"; h.textContent = T("vis.head"); box.appendChild(h);
    box.appendChild(seg(m, opts));
    var p = document.createElement("p"); p.className = "pn-vis-note"; p.textContent = T(TXT[m][2]); box.appendChild(p); if (W("VISWHO")) W("VISWHO").note(p, m);   // the names of my groups
    var h2 = document.createElement("h3"); h2.className = "ds-section-h mn-vis-h"; h2.textContent = TX("vis.precHead"); box.appendChild(h2);
    box.appendChild(precSeg(m));
    var p2 = document.createElement("p"); p2.className = "pn-vis-note mn-vis-precn";
    p2.textContent = m === "spoke" ? TX("vis.precSpoke") : prec() === "exact" ? TX("vis.precExact") : TX("vis.precArea"); box.appendChild(p2);
    var list = document.createElement("div"); list.className = "ds-list pn-list mn-vis-list";
    if (W("HOMEZONE") && W("HOMEZONE").open && (api() || {}).LIVE) list.appendChild(row("home", T("vis.home"), homeSub(), function () { try { W("HOMEZONE").open(); } catch (e) {} }, "mn-vis-home"));
    if (myPin()) list.appendChild(row("pin", T("vis.hide"), T("vis.hideSub"), function () { try { var a = api(); (a.hidePin || a.showStopSheet)(); } catch (e) {} }, "mn-vis-hide", '<span class="hd-do" aria-hidden="true">' + window.I18N.L("Göm", "Hide") + "</span>"));   // it acts at once: no chevron (a chevron = it opens more)   // ownerfix 2
    if (list.children.length) box.appendChild(list);
    if (shareEl) box.appendChild(shareEl);
  }
  function refill() { if (box && box.isConnected) fill(); else box = null; }
  function isOpen() { return !!(box && box.isConnected && !document.getElementById("sheet").hidden); }
  function open() {
    var A = api(); if (!A || !A.openSheet) return false;
    probe();
    var b = document.getElementById("pn-ghost"); if (b) b.setAttribute("aria-expanded", "true");
    return A.openSheet(TX("vis.title"), function (body) {
      box = document.createElement("div"); box.className = "mn-vis-box"; box.id = "pn-vis";
      shareEl = shareBox();
      body.appendChild(box); fill();
    }, { onClose: function () { box = null; shareEl = null; var g = document.getElementById("pn-ghost"); if (g) g.setAttribute("aria-expanded", "false"); } });
  }
  function close() { var A = api(); if (isOpen() && A && A.closeSheet) A.closeSheet(); }
  // the ONE link row for Profil and Inställningar › Integritet: "Synlighet: Alla ›" (opens the eye sheet)
  function linkRow(cls) {
    var r = row(mode() === "spoke" ? "eye-off" : "eye", TX("vis.title"), "", function () { open(); }, "mn-vis-srow mn-vis-link" + (cls ? " " + cls : ""), '<span class="pn-row-v">' + esc(T(TXT[mode()][0])) + '</span><span class="ds-chev" aria-hidden="true"></span>');
    r.setAttribute("aria-label", TX("vis.title") + ": " + T(TXT[mode()][0]) + I18N.L(". Ändra", ". Change"));
    return r;
  }
  function settingsBlock() {
    var sec = document.createElement("section"); sec.className = "ds-section mn-vis-set";
    var hd = document.createElement("h3"); hd.className = "ds-section-h"; hd.textContent = T("vis.setHead"); sec.appendChild(hd);
    var l = document.createElement("div"); l.className = "ds-list"; l.appendChild(linkRow()); sec.appendChild(l);
    return sec;
  }
  function settingsRows() { return [linkRow()]; }
  // the rail button keeps its id/place (pnds ds05); its own toggle is replaced by the sheet (capture: runs first)
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target : null; if (!t) return;
    var b = t.closest("#pn-ghost");
    if (b) { e.stopImmediatePropagation(); e.preventDefault(); if (isOpen()) close(); else open(); return; }
    // O-8: in Spöke the dock "Exakt plats" is grey; a tap explains it in the eye sheet (no silent switch)
    if (mode() === "spoke" && t.closest("#prec-seg")) { e.stopImmediatePropagation(); e.preventDefault(); open(); }
  }, true);
  var keep = function () { paint(); probe(); };
  if (window.PN && PN.idle) PN.idle.every(keep, 1500); else setInterval(keep, 1500);   // timers B10: sleeps while the map is out of sight
  window.PNVIS = { mode: mode, setMode: setMode, open: open, close: close, isOpen: isOpen, label: label, linkRow: linkRow, settingsBlock: settingsBlock, settingsRows: settingsRows, _srv: function () { return srv; } };
})();
