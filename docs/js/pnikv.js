/* PintsNow — "Min kväll" chip + sheet (ds35 chip, owner 2026-11-08: "top-left under LIVE is empty; I was used to a control there").
   One chip at the start of the HUD row (top-left, under the LIVE ticker). sweepE T-35 (review 13 Dec, owner O-7): the chip is
   the ONE door to "me tonight". It shows MY status + tonight's count ("Ute · 6", "Min kväll · 2", or "Min kväll") and opens
   ONE sheet "Min kväll" (was a popover menu + the "Ikväll?" sheet + the rail count; DR-07: one container type):
     Ute · Kanske · Hemma (the ONE status control) · Jag kör ikväll (switch) · Ta dig hem › (the "Ta dig hem säkert" sheet:
     taxi, Följ mig hem, 112, SOS) · Hämta mig › · bold rows (Skål!, Hem-läge) · then my count + timeline (js/nightlog.js).
   Moved out: "Vilka ska ut?" = Gänget (the "N vänner ute nu" card opens PNUI.openIkvall, now "Gänget ikväll"); "Vem fixar
   nästa?" = the group page (gpage.js); the rail 🍺 count = this chip (mycount.js paints the number here, PNIKV.count).
   One state source for the label: PNUI's Ikväll state (pnui.js: the saved choice of this night first, the server answer
   only when newer) + MYCOUNT's number. No logic of its own: status = PNUI.setIkv, driving = SKJUTS.setDriver, Hämta mig =
   SKJUTS.openPickup, Ta dig hem = #btn-taxi (extras.js showTaxi). Hidden in public / demo mode and before sign-in.
   r-join R-36 (I-167; behind a switch until Anton has seen the pictures): the best thumb place, the right button of the dock, is
   "Ikväll" = events, games and my night in one sheet, in the place of "Exakt plats". The location choice stays under the eye
   (js/pnvis.js) and the sheet has a row to it. ON when OLNU_CONFIG.ikvTab or PN_CFG.ikvTab is true, or on one phone with
   localStorage "olnu.ikvTab" = "1". OFF = the dock is as before.
   r-prof R-18 (I-167): "Ute ikväll?" Thu–Sat from 16: ONE question per day and person, as a push (notify-group) or as a card here, never
   both. The server decides (0580 ikvall_prompt_get .ask: has a group, no answer tonight, not in Spöke, not out already). Off with one
   tap on the card ("Fråga inte mer") or with the switch in Min kväll. An old server (v 1) = no card and no switch.
   window.PNIKV = { open, close, openHome, count, paint, isOpen, askNode, _menu }. */
(function () {
  "use strict";
  function L(s, e) { return window.I18N && window.I18N.lang === "en" ? e : s; }   // E8: sv / en (the language is fixed per page load)
  var ST = { ute: ["night-out", L("Ute", "Out")], kanske: ["help", L("Kanske", "Maybe")], hemma: ["home", L("Hemma", "Home")] };
  var NAME = L("Min kväll", "My night");
  var chip = null, box = null, sig = "", n = 0;
  function W(x) { return window[x] || null; }
  function ic(x, c) { try { return W("PNI") ? W("PNI").svg(x, c || "") : ""; } catch (e) { return ""; } }
  function api() { try { var D = W("PNDS"); return D && D._A ? D._A() : null; } catch (e) { return null; } }
  function live() { var A = api(); try { return !!(A && A.LIVE && (!A.authed || A.authed())); } catch (e) { return false; } }
  function ikv() { try { var P = W("PNUI"); return P && P._ikvRaw ? P._ikvRaw() : null; } catch (e) { return null; } }
  function mine() { var k = ikv(); return k && k.d ? k.d.mine || null : null; }
  function driving() { try { return !!(W("SKJUTS") && W("SKJUTS").driving && W("SKJUTS").driving()); } catch (e) { return false; } }
  function walk() { try { var m = W("HEMFOLJ") && W("HEMFOLJ")._mine && W("HEMFOLJ")._mine(); return m && m.live ? m : null; } catch (e) { return null; } }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  /* ---------- the chip ---------- */
  function ensureChip() {
    var hl = document.querySelector(".hud-left"); if (!hl) return null;
    if (chip && chip.parentNode === hl) return chip;
    chip = document.getElementById("pn-ikv2") || el("button", "pn-ikv2");
    chip.id = "pn-ikv2"; chip.type = "button"; chip.setAttribute("aria-haspopup", "dialog"); chip.setAttribute("aria-expanded", "false");
    if (!chip.__pnE) { chip.__pnE = 1; chip.addEventListener("click", function (e) { e.stopPropagation(); if (isOpen()) close(); else open(); }); }
    hl.insertBefore(chip, hl.firstChild);
    return chip;
  }
  // the label: "Ute · 6" / "Min kväll · 6" / "Min kväll". A count is information only (no "more", no goal).
  function hemmaQ() { try { return PN.home.chip(); } catch (e) { return ""; } }   // lane home: late and not at a bar = the chip asks "Hemma?"
  function label() { var hq = hemmaQ(); if (hq) return hq; var s = ST[mine()]; return (s ? s[1] : NAME) + (n > 0 ? " · " + (n > 99 ? "99+" : n) : ""); }
  function paint() {
    var c = ensureChip(); if (!c) return;
    var on = live() && !document.body.classList.contains("ba-edit");
    var m = mine(), s = ST[m], drv = driving(), w = !!walk();
    var k = [on, m, n, drv, w, hemmaQ()].join("|"); c.setAttribute("data-ask", hemmaQ() ? "1" : "");
    if (c.hidden !== !on) c.hidden = !on;
    if (k === sig) return; sig = k;
    c.className = "pn-ikv2" + (m ? " pn-ikv2-" + m : "");
    // I-169 (owner 26 Dec: "Ute 7 feels like 7 people are out"): the mug stands in front of MY count. The " · " stays in the text only.
    var txt = label().split(" · "), num = txt[1] ? '<span class="pn-ikv2-d"> · </span>' + ic("beer", "pn-ikv2-b") + esc(txt[1]) : "";
    c.innerHTML = ic(s ? s[0] : "moon", "pn-ikv2-i") + '<span class="pn-ikv2-t">' + esc(txt[0]) + num + "</span>" +
      (drv ? '<span class="pn-ikv2-x" title="' + L("Du kör ikväll", "You drive tonight") + '">' + ic("car", "") + "</span>" : "") +
      (w ? '<span class="pn-ikv2-x" title="' + L("Följ mig hem på", "Walk me home on") + '">' + ic("route-home", "") + "</span>" : "") + ic("chev-down", "pn-ikv2-c");
    c.setAttribute("aria-label", NAME + ": " + (s ? s[1] : L("inget svar än", "no answer yet")) + (n > 0 ? ", " + n + L(" drycker ikväll", " drinks tonight") : "") +
      (drv ? L(", du kör", ", you drive") : "") + (w ? L(", Följ mig hem på", ", Walk me home on") : "") + L(". Öppna", ". Open"));
    if (isOpen()) fill();
    if (hemmaQ()) { try { c.querySelector(".pn-ikv2-i").outerHTML = ic("home", "pn-ikv2-i"); c.setAttribute("aria-label", hemmaQ() + " " + c.getAttribute("aria-label")); } catch (e) {} }   // lane home: the chip asks
  }
  function count(x) { x = Math.max(0, x | 0); if (x === n) return; n = x; sig = ""; paint(); }

  /* ---------- the sheet ---------- */
  function row(icon, title, sub, onClick, right, cls) {
    var b = el("button", "ds-row pn-row pn-ikm-row" + (cls ? " " + cls : ""), '<span class="ds-row-i" aria-hidden="true">' + ic(icon) + '</span><span class="ds-row-t"><span>' + esc(title) + "</span>" +
      (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span>" + (right || '<span class="ds-chev" aria-hidden="true"></span>'));
    b.type = "button"; b.addEventListener("click", onClick); return b;
  }
  function closeThen(fn) { return function () { var A = api(); try { if (A && A.closeSheet) A.closeSheet(); } catch (e) {} setTimeout(fn, 80); }; }
  function fill() {
    if (!box) return;
    var m = mine(), drv = driving(), w = walk();
    var rx0 = box.querySelector(".rd-in"), rxv = rx0 ? rx0.value : null, rxf = !!rx0 && document.activeElement === rx0;   // sweepH: a redraw keeps the typed car note
    box.innerHTML = "";
    try { var hd = PN.home.door(); if (hd) box.appendChild(hd); } catch (x) {}   // lane home: "Jag är hemma" first (js/hemma.js)
    var seg = el("div", "gm-seg pn-ikm-seg"); seg.setAttribute("role", "radiogroup"); seg.setAttribute("aria-label", L("Min status ikväll", "My status tonight"));
    ["ute", "kanske", "hemma"].forEach(function (k) {
      var b = el("button", "pn-ikm-s", ic(ST[k][0], "") + "<span>" + ST[k][1] + "</span>");
      b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(m === k)); b.setAttribute("data-st", k);
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        if (mine() === k) return;   // ds60: tapping the current answer keeps it
        var P = W("PNUI"); if (P && P.setIkv) P.setIkv(k);
        sig = ""; paint(); fill();
      });
      seg.appendChild(b);
    });
    box.appendChild(seg);
    box.appendChild(el("p", "pn-vis-note pn-ikm-note", esc(L("Gruppen och dina vänner ser ditt svar. Det nollställs kl 05.", "The group and your friends see your answer. It resets at 05:00."))));
    var list = el("div", "ds-list pn-list pn-ikm-list");
    if (W("SKJUTS") && W("SKJUTS").setDriver) {
      var sw = '<span class="switch" aria-hidden="true" aria-checked="' + drv + '"></span>';
      var dr = row("car", L("Jag kör ikväll", "I drive tonight"), (drv ? L("Gruppen ser att du kör", "The group sees that you drive") : L("Visa gruppen att du kör", "Show the group that you drive")) + L(". Räknas aldrig som dryck.", ". Never counts as a drink."), function (e) {
        e.stopPropagation(); var on = !driving(); dr.disabled = true; try { W("SKJUTS").setDriver(on, dr); } catch (x) {}
        setTimeout(function () { dr.disabled = false; sig = ""; paint(); fill(); }, 900);
      }, sw, "pn-ikm-sw");
      dr.setAttribute("role", "switch"); dr.setAttribute("aria-checked", String(drv));
      list.appendChild(dr);
      // sweepH (sweepE leftover): the ride extras of "Jag kör ikväll" (ride.js ikvExtra: the car note, or the drink rule when drinks
      // are logged) sit under this row. They were only in the old Ikväll? sheet (skjuts.js ikvNode). Ride v2 off = nothing.
      try {
        var RX = W("RIDE"), ex = RX && RX.on && RX.on() && RX.ikvExtra ? RX.ikvExtra(drv) : null;
        if (ex) {
          ex.classList.add("pn-ikm-rx"); list.appendChild(ex);
          var rx1 = ex.querySelector(".rd-in"); if (rx1 && rxv != null) { rx1.value = rxv; if (rxf) rx1.focus({ preventScroll: true }); }
        }
      } catch (x) {}
    }
    list.appendChild(row("route-home", L("Ta dig hem", "Get home"), w ? L("Följ mig hem på · ", "Walk me home on · ") + (w.watching | 0) + L(" följer", " watching") : L("Taxi, Följ mig hem, 112 och SOS", "Taxi, Walk me home, 112 and SOS"), function () { openHome(); }, null, "pn-ikm-home"));
    if (!hemOn() && W("SKJUTS") && W("SKJUTS").openPickup) list.appendChild(row("pickup", L("Hämta mig", "Pick me up"), L("Kan någon hämta mig?", "Can someone pick me up?"), closeThen(function () { try { W("SKJUTS").openPickup({}); } catch (x) {} }), null, "pn-ikm-pick"));
    var ar = askRow(); if (ar) list.appendChild(ar); else if (askS.v == null) askGet().then(function () { if (askS.v >= 2 && isOpen()) fill(); });
    try { if (W("BOLD") && W("BOLD").menuRows) W("BOLD").menuRows(function (i, t, s, f) { return row(i, t, s, f); }, function () {}).forEach(function (x) { list.appendChild(x); }); } catch (x) {}   // bold: Skål!, Hem-läge (their open() closes this sheet itself, after its history step)
    try { var GI = W("GAMEINVITE"), gr = GI && GI.ikvRow ? GI.ikvRow(row, closeThen) : null; if (gr) list.appendChild(gr); } catch (x) {}   // a2deliv T20-01: Spel from the map
    try { var GM = W("GAMES"), gr2 = GM && GM.ikvRow ? GM.ikvRow(row, closeThen) : null; if (gr2) list.appendChild(gr2); } catch (x) {}   // blek T13-13: Kvällens spår row (lekar live in Ikväll)
    box.appendChild(list);
  }
  // my count + timeline = js/nightlog.js (lane F), drawn inside this sheet. NIGHTLOG.drawInto(root) when it has it; else its
  // open() runs once with openSheet pointed at our root (the same shared api object; sync, restored at once).
  function nightInto(root) {
    var N = W("NIGHTLOG"), A = api(); if (!N || !A) return false;
    if (N.drawInto) { try { N.drawInto(root); return true; } catch (e) { return false; } }
    if (!N.open || !A.openSheet) return false;
    var real = A.openSheet, got = false;
    A.openSheet = function (t, build) { got = true; try { build(root); } catch (e) {} return true; };
    try { N.open(null); } catch (e) {} finally { A.openSheet = real; }
    return got;
  }
  function isOpen() { return !!(box && box.isConnected && !document.getElementById("sheet").hidden); }
  function open() {
    var A = api(); if (!A || !A.openSheet || !chip) return false;
    chip.setAttribute("aria-expanded", "true");
    return A.openSheet(NAME, function (body) {
      body.classList.add("pn-mk");
      box = el("div", "pn-ikm pn-mk-head"); box.id = "pn-ikm";
      body.appendChild(box); fill();
      var root = el("div", "pn-mk-night");
      if (nightInto(root)) body.appendChild(root);
    }, { onClose: function () { box = null; if (chip) chip.setAttribute("aria-expanded", "false"); } });
  }
  // r-clean: with "Hem nu?" on (bold_hemlage) the row "Hämta mig" goes: that screen holds it (one door home)
  function hemOn() { try { return !!(W("BOLD") && W("BOLD").on("bold_hemlage")); } catch (e) { return false; } }
  function close() { var A = api(); if (isOpen() && A && A.closeSheet) A.closeSheet(); }
  // "Ta dig hem": the one safety sheet (extras.js showTaxi → rundan.js taxiSheet + safety.js: call, Följ mig hem, 112, SOS)
  function openHome() {
    var t = document.getElementById("btn-taxi");
    if (t) { t.click(); return true; }
    var H = W("HEMFOLJ"); if (H && H.open) { try { H.open({}); return true; } catch (e) {} }
    return false;
  }

  /* ---------- R-36: the dock button "Ikväll" + its sheet ---------- */
  var tab = null, tabSig = "";
  function tabOn() {
    try { if (localStorage.getItem("olnu.ikvTab") === "1") return true; } catch (e) {}
    return !!((W("OLNU_CONFIG") && W("OLNU_CONFIG").ikvTab === true) || (W("PN_CFG") && W("PN_CFG").ikvTab === true));
  }
  function evTonight() {
    var E = W("EVSHEET"); if (!E || !E._cache) return [];
    return ((E._cache() || {}).rows || []).filter(function (e) { return e && e.id != null && !e.pending && E._inTime(e, "tonight"); }).sort(function (a, b) { return Date.parse(a.starts_at) - Date.parse(b.starts_at); });
  }
  function paintTab() {
    var on = tabOn(), dr = document.querySelector(".dock-row"); if (!dr) return;
    if (document.documentElement.classList.contains("pn-ikvtab") !== on) document.documentElement.classList.toggle("pn-ikvtab", on);
    if (!on) { if (tab) { tab.remove(); tab = null; tabSig = ""; } return; }
    if (!tab || tab.parentNode !== dr) {
      tab = el("button", "side-btn pn-ikvb"); tab.type = "button"; tab.id = "btn-ikv"; tab.setAttribute("aria-haspopup", "dialog");
      tab.addEventListener("click", function (e) { e.stopPropagation(); openTonight(); });
      dr.appendChild(tab); tabSig = "";
    }
    var k = evTonight().length, sg = String(k); if (sg === tabSig) return; tabSig = sg;
    tab.innerHTML = '<span class="side-ico" aria-hidden="true">' + ic("night-out") + '</span><span class="side-label">' + L("Ikväll", "Tonight") + "</span>" + (k ? '<span class="pn-ikvb-n">' + k + " event</span>" : "");
    tab.setAttribute("aria-label", L("Ikväll: event, spel och min kväll", "Tonight: events, games and my night") + (k ? ", " + k + " event" : ""));
  }
  function evTime(iso) { try { return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)); } catch (e) { return ""; } }
  function sect(body, title) { var x = el("section", "ds-section"); if (title) { var hd = el("h3", "ds-section-h"); hd.textContent = title; x.appendChild(hd); } var l = el("div", "ds-list pn-list pn-tn-l"); x.appendChild(l); body.appendChild(x); return l; }
  function openTonight() {
    var A = api(); if (!A || !A.openSheet) return false;
    return A.openSheet(L("Ikväll", "Tonight"), function (body) {
      body.classList.add("pn-tn");
      var evs = evTonight(), E = W("EVSHEET"), me = sect(body, ""), s = ST[mine()];
      me.appendChild(row("moon", NAME, (s ? s[1] : L("Inget svar än", "No answer yet")) + (n > 0 ? " · " + (n === 1 ? L("1 dryck", "1 drink") : n + L(" drycker", " drinks")) : ""), closeThen(function () { open(); }), null, "pn-tn-me"));
      if (E && E.open) {
        var le = sect(body, L("Event ikväll", "Events tonight"));
        evs.slice(0, 3).forEach(function (e) {
          var b = e.bar_id && W("BARS") && W("BARS").byId ? W("BARS").byId(e.bar_id) : null;
          le.appendChild(row("calendar", evTime(e.starts_at) + " " + e.title, (b && b.name) || e.place || e.town || "", closeThen(function () { E.openDetail(e.id); }), null, "pn-tn-ev"));
        });
        le.appendChild(row("calendar", evs.length ? L("Alla event", "All events") : L("Inget event ikväll", "No events tonight"), L("Ikväll, helgen och månaden", "Tonight, the weekend and the month"), closeThen(function () { E.open(); }), null, "pn-tn-all"));
      }
      var lg = sect(body, L("Spela", "Play")), any = false;
      try { var g1 = W("GAMEINVITE") && W("GAMEINVITE").ikvRow && W("GAMEINVITE").ikvRow(row, closeThen); if (g1) { lg.appendChild(g1); any = true; } } catch (e) {}
      try { var g2 = W("GAMES") && W("GAMES").ikvRow && W("GAMES").ikvRow(row, closeThen); if (g2) { lg.appendChild(g2); any = true; } } catch (e) {}
      if (!any) lg.parentNode.remove();
      try { if (W("PNVIS") && W("PNVIS").linkRow) sect(body, L("Vem ser mig och var", "Who sees me and where")).appendChild(W("PNVIS").linkRow("pn-tn-vis")); } catch (e) {}
    });
  }

  /* ---------- R-18: the question "Ute ikväll?" ---------- */
  var askS = { v: null, on: null, ask: false, at: 0 }, askEl = null, ASK_KEY = "olnu.askOutNight";
  function askNight() { return new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10); }   // a new question can come after 05
  function askTime() {   // Thu, Fri, Sat 16:00-21:59 in Sweden (the server has the same rule and the last word)
    try {
      var p = {}; new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Stockholm", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
      return /Thu|Fri|Sat/.test(p.weekday) && +p.hour >= 16 && +p.hour < 22;
    } catch (e) { return false; }
  }
  function askData(r) { var d = r && !r.error ? r.data : null; if (typeof d === "string") { try { d = JSON.parse(d); } catch (e) { d = null; } } return d; }
  function askGet() {
    var A = api(); if (!live() || !A.rpc) return Promise.resolve();
    askS.at = Date.now();
    return A.rpc("ikvall_prompt_get", {}).then(function (r) { var d = askData(r); if (!d) return; askS.v = d.v | 0; askS.on = !!d.on; askS.ask = askS.v >= 2 && d.on && d.ask === true; }, function () {});
  }
  function askSet(on) {
    return api().rpc("ikvall_prompt_set", { p_on: on }).then(function (r) { if (!r || r.error) throw new Error("ask"); askS.on = on; askS.ask = false; });
  }
  function say(m, o) { var A = api(); if (A && A.toast) A.toast(m, o || {}); }
  function askErr() { say(L("Det gick inte att spara. Försök igen.", "Could not save. Try again."), { err: true, id: "askout" }); }
  function askOff() {
    askSet(false).then(function () {
      say(L("Okej, vi frågar inte mer.", "OK, we will not ask again."), { id: "askout", ok: true, action: { label: L("Ångra", "Undo"), fn: function () { askSet(true).catch(askErr); } } });
    }).catch(askErr);
  }
  // the push has a button "Fråga inte mer" (/?askoff=1): the app was closed (the address) or open (a message from sw.js)
  var OFF_RX = /[?&]askoff=1(&|$)/, offAsked = OFF_RX.test(location.search);
  if (offAsked) try { history.replaceState(history.state, "", location.pathname + (location.search.replace(/([?&])askoff=1(&|$)/, "$1").replace(/[?&]$/, "")) + location.hash); } catch (e) {}
  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", function (e) { var d = e.data || {}; if (d.type === "olnu-open" && OFF_RX.test(String(d.url || "").split("#")[0])) offAsked = true; });
  // called each second (cheap): reads the clock, asks the server at most every 10 min, and only when a card could show
  function askTick() {
    if (offAsked && live()) { offAsked = false; askOff(); return; }
    if (askEl) { if (mine() || !live()) askClose(); return; }
    if (document.hidden || Date.now() - askS.at < 600000 || !live() || mine() || !askTime()) return;
    try { if (localStorage.getItem(ASK_KEY) === askNight()) return; } catch (e) {}
    askGet().then(function () {
      var P = window.PN && window.PN.popq; if (!askS.ask || !P) return;
      P.offer({ key: "askout", prio: 1.4, idle: true, cap: false, wait: 9 * 60000, ms: 15000, what: "ask out", show: askShow });
    });
  }
  function askClose() { if (askEl) askEl.remove(); askEl = null; document.documentElement.classList.remove("pn-askout"); }
  function askCss() {
    if (document.getElementById("pn-ask-css")) return;
    var st = document.createElement("style"); st.id = "pn-ask-css";
    st.textContent = ".pn-ask{position:fixed;z-index:1004;left:calc(var(--sal,0px) + var(--pn-edge,12px));right:calc(var(--sar,0px) + var(--pn-edge,12px));bottom:var(--pn-ban-b,calc(var(--dock-h,180px) + 24px));max-width:420px;margin:0 auto;" +
      "box-sizing:border-box;overflow:hidden;background:var(--ds-sheet);border:1px solid var(--area-line);border-radius:var(--r-lg);box-shadow:var(--ds-sh-1);color:var(--ds-text)}" +
      ".pn-ask-h{display:flex;align-items:center;gap:var(--sp-2);min-height:52px;padding:0 var(--sp-1) 0 var(--sp-4)}.pn-ask-h>svg{width:24px;height:24px;flex:none}" +
      ".pn-ask-h h2{flex:1 1 auto;margin:0;font:400 var(--ds-fs-22)/var(--ds-lh-22) var(--ds-stencil);color:inherit}" +
      ".pn-ask-x{width:44px;height:44px;display:grid;place-items:center;border:0;background:none;color:inherit;border-radius:var(--r-pill)}.pn-ask-x svg{width:20px;height:20px}" +
      ".pn-ask-b{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--sp-2);padding:var(--sp-4) var(--sp-4) var(--sp-3)}" +
      ".pn-ask-a{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:var(--sp-1);min-height:72px;padding:var(--sp-2) var(--sp-1);border:1px solid var(--ds-border-2);border-radius:var(--r-md);background:var(--ds-raised);color:var(--ds-text);font:600 var(--ds-fs-16)/var(--ds-lh-16) var(--ds-sans);cursor:pointer}" +
      ".pn-ask-a svg{width:24px;height:24px}.pn-ask-a[data-st=ute] svg{color:var(--ds-green)}.pn-ask-a[data-st=kanske] svg{color:var(--ds-amber-t)}.pn-ask-a[data-st=hemma] svg{color:var(--area-safe-line)}" +
      ".pn-ask-f{display:flex;align-items:center;justify-content:space-between;gap:var(--sp-3);padding:0 var(--sp-4) var(--sp-2);font:400 var(--ds-fs-14)/var(--ds-lh-14) var(--ds-sans);color:var(--ds-muted)}" +
      ".pn-ask-off{flex:none;min-height:44px;padding:0;border:0;background:none;color:var(--ds-text);font:600 var(--ds-fs-14)/var(--ds-lh-14) var(--ds-sans);text-decoration:underline;text-underline-offset:3px;cursor:pointer}" +
      ".pn-ask button:focus-visible{outline:2px solid var(--ds-amber-t);outline-offset:-2px}html.pn-askout .pn-me-card{display:none}" +
      "@media (prefers-reduced-motion:no-preference){.pn-ask{animation:pnAskIn var(--m-4) var(--e-in)}}@keyframes pnAskIn{from{opacity:0;transform:translateY(12px)}}";
    document.head.appendChild(st);
  }
  function askShow() {
    var ban = [].some.call(document.querySelectorAll(".gi-ban,.hf-banner,.sk-banner,.fm-banner"), function (e) { return !e.hidden && e.getClientRects().length > 0; });
    if (askEl || mine() || !askTime() || ban) return false;
    askCss();
    var c = askEl = el("section", "pn-ask area-me"), A = api(), q = L("Ute ikväll?", "Out tonight?");
    c.setAttribute("role", "dialog"); c.setAttribute("aria-label", q);
    c.innerHTML = '<div class="pn-ask-h area-top">' + ic("night-out") + "<h2>" + q + '</h2><button type="button" class="pn-ask-x" aria-label="' + L("Stäng", "Close") + '">' + ic("x") + "</button></div>" +
      '<div class="pn-ask-b">' + Object.keys(ST).map(function (k) { return '<button type="button" class="pn-ask-a" data-st="' + k + '">' + ic(ST[k][0]) + "<span>" + ST[k][1] + "</span></button>"; }).join("") + "</div>" +
      '<div class="pn-ask-f"><span>' + L("Gruppen och dina vänner ser svaret.", "The group and your friends see the answer.") + '</span><button type="button" class="pn-ask-off">' + L("Fråga inte mer", "Do not ask again") + "</button></div>";
    c.addEventListener("click", function (e) {
      e.stopPropagation();
      var b = e.target.closest("button"); if (!b) return;
      var k = b.getAttribute("data-st"), P = W("PNUI");
      askClose();
      if (k && P && P.setIkv) {
        P.setIkv(k); sig = ""; paint();
        say(L("Ditt svar: ", "Your answer: ") + ST[k][1] + ".", { id: "askout", ok: true });
      } else if (b.classList.contains("pn-ask-off")) {
        askOff();
      }
    });
    document.body.appendChild(c); document.documentElement.classList.add("pn-askout");
    try { localStorage.setItem(ASK_KEY, askNight()); } catch (e) {}
    askS.ask = false;
    A.rpc("ikvall_prompt_seen", {}).then(function () {}, function () {});   // the server: asked today, so no push after the card
    return c;
  }
  function askRow() {
    if (!(askS.v >= 2)) return null;
    var b = row("bell", L("Fråga mig: ute ikväll?", "Ask me: out tonight?"), L("Torsdag till lördag kl 16, högst en gång per dag", "Thursday to Saturday at 16:00, at most once a day"), function (e) {
      e.stopPropagation(); var on = !askS.on; b.disabled = true;
      askSet(on).catch(askErr).then(function () { b.disabled = false; b.setAttribute("aria-checked", String(askS.on)); b.querySelector(".switch").setAttribute("aria-checked", String(askS.on)); });
    }, '<span class="switch" aria-hidden="true" aria-checked="' + askS.on + '"></span>', "pn-ikm-sw pn-ikm-ask");
    b.setAttribute("role", "switch"); b.setAttribute("aria-checked", String(askS.on));
    return b;
  }
  // for the sheet "Gänget ikväll" (gw.js ikvPromptNode): the same switch
  function askNode() { var x = askRow(); if (!x) return null; var s = el("section", "ds-section gw-ikvp"), l = el("div", "ds-list pn-list"); l.appendChild(x); s.appendChild(l); return s; }

  function start() {
    paint(); paintTab();
    var keep = function () { paint(); paintTab(); askTick(); };   // cheap: reads state, writes on change
    if (window.PN && PN.idle) PN.idle.every(keep, 1000); else setInterval(keep, 1000);   // timers B10: sleeps while the map is out of sight
    if (window.MutationObserver) new MutationObserver(function () { ensureChip(); }).observe(document.body, { childList: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.PNIKV = { open: open, close: close, openHome: openHome, count: count, isOpen: isOpen, label: label, openTonight: openTonight, askNode: askNode, _ask: { get: askGet, tick: function () { askS.at = 0; askTick(); }, state: askS },
    paint: function () { sig = ""; paint(); }, _menu: function () { return isOpen() ? box : null; } };
})();
