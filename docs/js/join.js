/* social2: answer first (see 05-join.py). Öl Nu — ➕ BJUD IN + 📲 ETT-TRYCKS-INSTALLATION (CONTRACT "JOIN"; migration 0086 join_preview, edge function card v3).
   1. One invite flow. Group page: a big primary "➕ Bjud in till <grupp>" right under 💬 Chatt (polish2 sectOf → section 0).
      Grupper list cards: "➕ Bjud in". Vänner tab: "➕ Bjud in en ny kompis till appen". ⚙️ / old showInvite / showCode
      (after "Skapa grupp") all open the SAME sheet: big QR · 📤 Dela länk (navigator.share with the link card, else copy) ·
      📋 Kopiera länk · the 6-character code as a small fallback · "Kompisen öppnar länken → appen frågar om hemskärmen → klart."
      Links carry &by=<my name> (the card function forwards it), so the friend sees who invited them. Old "Visa kod" tile is gone.
   2. Arrival. A ?join=CODE / ?invite=1 link (also after the card 302) opened OUTSIDE the installed app shows ONE full-screen
      welcome card before anything else ("Välkommen! TuNe har bjudit in dig till TPM 🍺"), per platform:
        android  beforeinstallprompt → ONE button "📲 Installera PintsNow" (prompt() inside the tap). No event within 3 s →
                 3 steps with pictures (a later event switches back to the button). Chrome and the installed app share
                 storage on Android (WebAPK uses the Chrome profile), so the browser joins the group itself: at once when
                 the name is known, else when typed, else the installed app finishes it (olnu.jn.pending) after asking the name.
        ios      no install API: ONE tap "📲 Nästa steg: hemskärmen" = name + join + flyttkod (prepareExport, ?flytt= in the
                 URL, link on the clipboard), then an animated arrow at Safari's ⋯ / Dela button and 3 steps.
        inapp    Instagram / Messenger / Snapchat / TikTok / Android WebView: "Öppna i Chrome/Safari" + 📋 Kopiera länk
                 (+ an intent:// try for Chrome on Android; Instagram may block it, so copy is the main path). No join here.
        desktop  QR code of the same link to scan with the phone.
        standalone  no card.
      "Fortsätt i webbläsaren" (small link) closes it; app.js then runs its normal start (intro, join sheet unless joined).
   Hooks (app.js mods, JOIN before INVITE): init, onAuthed, groupItem, groupCard (new), groupsSheet.
   Public: JOIN.gate() (promise, app.js waits with the intro), JOIN.joined(code), JOIN.handled(), JOIN.openGroup(g, isNew),
   JOIN.openApp(). Read at eval (before app.js strips the query). No new map buttons, nothing over the beer-type strip
   (the card only exists on a fresh link visit, before the map is used). Motion ≤ 1 Hz, none with prefers-reduced-motion. */
(function () {
  "use strict";
  var U = window.U, I = window.I18N, A = null;
  function sv() { return !I || I.lang !== "en"; }
  // P-13 (fixE): the Swedish text follows the chosen dialect pack (DIALEKT.form: "ä" only where the pack says "ä").
  // Names never go through L: they are joined outside it.
  function L(a, b) { return sv() ? (window.DIALEKT && window.DIALEKT.form ? window.DIALEKT.form(a) : a) : b; }
  function pick(l) { return l[Math.floor(Math.random() * l.length)]; }
  function ls(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }

  /* ---------- arrival (read before app.js strips the query) ---------- */
  function cleanBy(s) { return String(s || "").replace(/[<>"'&\\\/]/g, "").replace(/\s+/g, " ").trim().slice(0, 24); }
  var ARR = null, BY = "", GAME = "";
  try {
    var q = new URLSearchParams(location.search);
    ["party", "spel"].forEach(function (k) { var v = q.get(k); if (v && /^[\w-]{1,24}$/.test(v)) GAME += "&" + k + "=" + v; });   // lane start: a game link keeps its room on the way to Safari
    BY = cleanBy(q.get("by"));
    if (q.has("join")) { var c0 = U.cleanCode(q.get("join") || ""); if (c0.length === 6) ARR = { kind: "join", code: c0 }; }
    else if (q.has("ev")) { var e0 = U.cleanCode(q.get("ev") || ""); if (e0.length === 6) ARR = { kind: "ev", code: e0 }; }   // social2: event link
    else if (q.has("invite")) ARR = { kind: "invite" };
    if (q.has("by")) { q.delete("by"); var qs0 = q.toString(); history.replaceState(history.state, "", location.pathname + (qs0 ? "?" + qs0 : "") + location.hash); }
  } catch (e) {}

  function ua() { return navigator.userAgent || ""; }
  function inAppName() {
    var u = ua();
    if (/Instagram/i.test(u)) return "Instagram";
    if (/FBAN\/Messenger|MessengerForiOS|FB_IAB\/MESSENGER|Messenger/i.test(u)) return "Messenger";
    if (/FBAN|FBAV|FB_IAB/i.test(u)) return "Facebook";
    if (/Snapchat/i.test(u)) return "Snapchat";
    if (/TikTok|musical_ly|BytedanceWebview/i.test(u)) return "TikTok";
    if (/WhatsApp\//.test(u)) return "WhatsApp";   // lane start 6.3: WhatsApp builds an own browser for links (R11 T7). "WhatsApp/" = the name with a version, not a word in a text
    if (/LinkedInApp|Line\/|Twitter/i.test(u)) return L("appen", "the app");
    if (/Android/i.test(u) && /; wv\)/.test(u)) return L("appen", "the app");
    return "";
  }
  function platform() {
    if (U.isStandalone()) return "standalone";
    if (inAppName()) return "inapp";
    if (U.isIOS()) return "ios";
    if (/Android/i.test(ua())) return "android";
    return "desktop";
  }
  function iosVer() { var m = ua().match(/OS (\d+)_/); return m ? +m[1] : 0; }
  function appBase() { return location.origin + location.pathname; }
  function plainLink(kind, code, by) {
    var q = kind === "join" ? "?join=" + encodeURIComponent(code) : kind === "ev" ? "?ev=" + encodeURIComponent(code) : "?invite=1";
    return appBase() + q + (by ? "&by=" + encodeURIComponent(by) : "");
  }
  function withBy(u, by) { return u && by ? u + (u.indexOf("?") >= 0 ? "&" : "?") + "by=" + encodeURIComponent(by) : u; }
  // growth1: the shared link carries ?src=invite (counted once per phone per day by js/srcount.js, migration 0550).
  // The card function (supabase/functions/card) passes src on to the app.
  function withSrc(u) { return u ? u + (u.indexOf("?") >= 0 ? "&" : "?") + "src=invite" : u; }
  function myName() { return cleanBy((A && A.getName && A.getName()) || ls("olnu.name", "")); }

  /* ---------- tiny DOM helpers (the card exists before app.js has started) ---------- */
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === "text") e.textContent = v; else if (k === "html") e.innerHTML = v;
      else if (k === "class") e.className = v; else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function bigBtn(label, cls, fn) { return h("button", { type: "button", class: "btn ds-btn ds-btn-block jn-btn " + (cls || ""), text: label, onclick: fn }); }
  function copy(text, done) {
    var ok = function () { if (done) done(); };
    var fb = function () {
      try {
        var t = h("textarea", { readonly: true, style: "position:fixed;top:-100px;opacity:0" }); t.value = text; document.body.appendChild(t);
        t.select(); t.setSelectionRange(0, text.length); var r = document.execCommand("copy"); t.remove(); if (r) ok();
      } catch (e) {}
    };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(ok, fb); return; } } catch (e) {}
    fb();
  }
  function qr(box, text, size) {
    try {
      if (!window.QRCode) { box.remove(); return; }
      new window.QRCode(box, { text: text, width: size, height: size, colorDark: "#0b1030", colorLight: "#ffffff", correctLevel: window.QRCode.CorrectLevel.M });
    } catch (e) { box.remove(); }
  }
  function say(msg, err) {
    if (A && A.toast) A.toast(msg, { id: "jn", err: !!err });
  }

  /* ---------- 1. the invite sheet (one flow for group + app) ---------- */
  var SHARE_G = [
    "🍺 Häng med i {g} på PintsNow! Tryck på länken:",
    "🪖 Inkallelse till {g}! Tryck här så ä du med:",
    "🍻 {g} behöver förstärkning. Gå med här:",
    "📡 {g} söker rekryter. Ett tryck så ä du inne:"
  ];
  var SHARE_A = [
    "🍺 Kolla PintsNow – live-ölkartan för oss. Häng med:",
    "🪖 Rekrytering pågår! PintsNow, ölkartan för gänget:",
    "🍻 Se var kompisarna tar en öl just nu. PintsNow:"
  ];
  function openInvite(g, isNew) {
    if (!A) return;
    var isG = !!(g && g.code);
    var code = isG ? U.cleanCode(g.code) : "";
    var by = myName();
    var plain = isG ? plainLink("join", code, by) : plainLink("invite", "", by);
    var cards = window.CARDS;
    var card = cards && cards.on && cards.on() ? (isG ? cards.joinUrl(code) : cards.inviteUrl()) : "";
    var shareUrl = withSrc(withBy(card, by) || plain);
    var text = isG ? pick(SHARE_G).replace("{g}", g.name || "") : pick(SHARE_A);
    A.openSheet(L("➕ Bjud in", "➕ Invite"), function (body) {
      body.classList.add("jn-sheet-body");
      var box = h("div", { class: "jn-inv" });
      box.appendChild(h("p", { class: "jn-to", text: isG ? L("Bjud in till ", "Invite to ") + (g.name || "") : L("Bjud in en kompis till PintsNow", "Invite a friend to PintsNow") }));
      if (isNew) box.appendChild(h("div", { class: "ds-card jn-new", html: "<b>🎉 " + esc(L("Gruppen ", "") + (g.name || "") + L(" ä skapad!", " is ready!")) + "</b><br>" +
        esc(L("Nu fixar vi gänget. Visa koden eller skicka länken.", "Now get the gang in. Show the code or send the link.")) }));
      var qbox = h("div", { class: "qr jn-qr", id: "qr", "aria-hidden": "true" });
      box.appendChild(h("div", { class: "jn-qr-wrap" }, [qbox]));
      var capEl = h("p", { class: "jn-qr-cap muted", text: L("📷 Kompisen bredvid dig? Låt hen skanna koden.", "📷 Friend next to you? Let them scan it.") });
      box.appendChild(capEl);
      var share = bigBtn(L("📤 Dela länk", "📤 Share link"), "btn-amber ds-btn-primary jn-share", function () {
        var copied = function () { say(L("📋 Länken ä kopierad – klistra in den i chatten", "📋 Link copied – paste it in the chat")); };
        if (navigator.share) {
          try {
            navigator.share({ title: "PintsNow", text: text, url: shareUrl }).catch(function (e) {
              if (!e || e.name !== "AbortError") copy(text + " " + shareUrl, copied);
            });
            return;
          } catch (e) {}
        }
        copy(text + " " + shareUrl, copied);
      });
      var cp = bigBtn(L("📋 Kopiera länk", "📋 Copy link"), "ds-btn-secondary jn-copy", function () {
        copy(shareUrl, function () { say(L("📋 Länken ä kopierad", "📋 Link copied")); });
      });
      box.appendChild(share); box.appendChild(cp);
      box.appendChild(h("p", { class: "jn-how", text: L("Kompisen öppnar länken → appen frågar om hemskärmen → klart.", "Your friend opens the link → the app asks about the home screen → done.") }));
      if (isG) {
        var cb = h("button", { type: "button", class: "jn-code", "aria-label": L("Kopiera koden ", "Copy the code ") + code, onclick: function () {
          copy(code, function () { say(L("📋 Koden ä kopierad", "📋 Code copied")); });
        } }, [h("span", { class: "muted", text: L("Gruppkod ", "Group code ") }), h("b", { class: "jn-code-v", text: code })]);
        box.insertBefore(cb, capEl.nextSibling);   // ds57: the code as text right under the QR
        box.appendChild(h("p", { class: "jn-code-help muted", text: L("Grupper → Gå med → skriv koden.", "Groups → Join → type the code.") }));
      }
      body.appendChild(box);
      qr(qbox, plain, 200);   // the QR keeps the plain app link (no card hop for a camera). T4 forms: 200 + 2 x 26 px white = as high as before (232 + 2 x 12)
    });
  }

  // growth1: ONE tap on the group page "Bjud in" = the phone's share sheet (navigator.share, inside the tap: iOS Safari
  // allows it only there; the link is ready without a server call). A short neutral text, no emoji, nothing about drinking.
  // No Web Share (desktop, some in-app browsers) or a share error: the link is copied AND the invite sheet opens (QR + code).
  // Cancel in the share sheet = nothing. Returns "share" | "copy" (test seam).
  function shareText(g) {
    return L("Gå med i ", "Join ") + (g.name || "") + L(" på PintsNow. Då ser du var gänget är ikväll.", " on PintsNow to see where the gang is tonight.");   // the name stays outside L (DIALEKT)
  }
  function groupShareUrl(g) {
    var code = U.cleanCode(g.code), by = myName(), cards = window.CARDS;
    var card = cards && cards.on && cards.on() ? cards.joinUrl(code) : "";
    return withSrc(withBy(card, by) || plainLink("join", code, by));
  }
  function shareGroup(g) {
    if (!A || !g || !g.code) return "";
    var url = groupShareUrl(g), text = shareText(g);
    var fallback = function () {
      copy(text + " " + url, function () { say(L("Länken är kopierad. Klistra in den i chatten.", "Link copied. Paste it in the chat.")); });
      openInvite(g, false);
    };
    if (navigator.share) {
      try {
        navigator.share({ title: "PintsNow", text: text, url: url }).catch(function (e) { if (!e || e.name !== "AbortError") fallback(); });
        return "share";
      } catch (e) {}
    }
    fallback();
    return "copy";
  }

  /* ---------- 2. arrival card ---------- */
  var plat = platform();
  var root = null, act = null, subEl = null, memEl = null, statEl = null, nameInp = null;
  var state = "", bip = null, waitT = null, gname = "", members = 0;
  var joined = false, joining = false, handledFlag = false, iosPrepped = false;
  // fixJ T-04: answer buttons built once (ansNodes) + a tap that came before the session (joinQ / evQ, given up after 15 s)
  var ansNodes = null, joinQ = 0, evQ = null, qT = 0;
  // social2: answer first. evd = ev_preview data, evAns = my answer on this card ("yes" | "maybe" | "").
  var evd = null, evAns = "", faces = [], outNow = 0, prevEl = null, whoLine = "";   // gw: whoLine = first names (link_preview)
  var gateRes = null, gate = Promise.resolve();
  var joinedId = "";   // the id of the group after the join (js/joinfirst.js)
  var CARD_ON = !!ARR && plat !== "standalone";

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault(); bip = e;
    if (root && (state === "wait" || state === "manual" || state === "dismissed")) setState("bip");
  });
  window.addEventListener("appinstalled", function () { if (root && plat === "android") setState("installed"); });

  function subText() {
    var g = gname, inv = ARR && ARR.kind === "invite";
    if (ARR && ARR.kind === "ev") {
      var who = BY || (evd && evd.from) || "";
      return who ? L(who + " har bjudit in dig 🍺", who + " invited you 🍺") : L("Du är bjuden 🍺", "You're invited 🍺");
    }
    if (inv) return BY ? BY + L(" har bjudit in dig till PintsNow 🍺", " invited you to PintsNow 🍺") : L("Du är inbjuden till PintsNow 🍺", "You're invited to PintsNow 🍺");
    if (BY && g) return L(BY + " har bjudit in dig till " + g + " 🍺", BY + " invited you to " + g + " 🍺");
    if (BY) return L(BY + " har bjudit in dig till gänget 🍺", BY + " invited you to the gang 🍺");
    if (g) return L("Du är inbjuden till ", "You're invited to ") + g + " 🍺";
    return L("Du är inbjuden till ett gäng på PintsNow 🍺", "You're invited to a gang on PintsNow 🍺");
  }
  function needName() { return ARR && (ARR.kind === "join" || ARR.kind === "ev") && !myName(); }
  function typedName() {
    if (!nameInp) return myName();
    var v = String(nameInp.value || "").trim().slice(0, 30);
    if (v) { lsSet("olnu.name", v); return v; }
    return myName();
  }
  function status(txt, kind) {
    if (!statEl) return;
    statEl.textContent = txt || ""; statEl.hidden = !txt;
    statEl.className = "jn-stat" + (kind ? " " + kind : "");
  }
  function joinable() { return ARR && ARR.kind === "join" && plat !== "standalone"; }
  function tryJoin() {
    if (!joinable() || joined || joining) return;
    var n = typedName(); if (!n) return;
    if (noAcct()) {   // gw: the tap makes the account, then joins
      joining = true; status(L("⏳ Ett ögonblick…", "⏳ One moment…"));
      A.ensureAccount().then(function () { joining = false; if (A.authed && A.authed()) tryJoin(); else status(L("Kunde int' gå med. Försök igen.", "Could not join. Try again."), "err"); },
        function () { joining = false; status(L("Kunde int' gå med. Försök igen.", "Could not join. Try again."), "err"); });
      return;
    }
    if (!A || !A.LIVE || !A.authed || !A.authed()) { lsSet("olnu.jn.pending", ARR.code); queueTap("join"); return; }
    joinQ = 0;
    joining = true;
    status(L("⏳ Skriver in dig i ", "⏳ Adding you to ") + (gname || L("gruppen", "the group")) + "…");
    A.rpc("join_group", { p_code: ARR.code, p_display_name: n }).then(function (r) {
      if (r.error && !/group_not_found/.test(JSON.stringify(r.error)) && !tryJoin.__fixing) {   // ds59: member already? else retry once
        tryJoin.__fixing = true;
        return A.rpc("my_groups", {}).then(function (q) {
          var gs = q && !q.error ? A.parseData(q.data) : null, mine = Array.isArray(gs) ? gs.filter(function (x) { return U.cleanCode(x.code) === ARR.code; })[0] : null;
          if (mine) { joining = false; tryJoin.__fixing = false; joined = true; gname = mine.name || gname; lsSet("olnu.jn.done", ARR.code); lsSet("olnu.jn.pending", null); status(""); try { A.refresh(); } catch (e) {} renderAct(); return; }
          setTimeout(function () { joining = false; tryJoin(); }, 1500);
        });
      }
      tryJoin.__fixing = false;
      joining = false;
      if (r.error) {
        try { act.querySelectorAll(".jn-joinbtn").forEach(function (b) { b.disabled = false; }); } catch (e) {}   // ds59: never a dead button
        var m = A.errMsg ? A.errMsg(r.error) : "";
        status(/group_not_found/.test(JSON.stringify(r.error)) ? L("🤷 Koden funkar int'. Be om en ny länk.", "🤷 That code doesn't work. Ask for a new link.") : (m || L("Kunde int' gå med. Försök igen.", "Could not join. Try again.")), "err");
        return;
      }
      var g = A.parseData(r.data) || {};
      if (g.name) { gname = g.name; if (subEl) subEl.textContent = subText(); }
      if (memEl && members) { members += 1; paintMembers(members, true); }   // fixJ: I count now (fixC: one painter)
      joinedId = g.id || "";
      joined = true; lsSet("olnu.jn.done", ARR.code); lsSet("olnu.jn.pending", null);
      status("");
      try { A.refresh(); } catch (e) {}
      renderAct();
    });
  }
  // fixC N-15: ONE place paints the member line. n = the server count; mine = that count has me in it.
  // Not a member: "N i gänget redan" (the others). Member: "N i gänget" (me counted, fixJ). Never "redan" with me in it.
  function paintMembers(n, mine) {
    n = n | 0; if (!memEl || n < 1) return;
    if (joined && !mine) n += 1;   // an answer from before my join: add me
    memEl.textContent = joined || mine ? L("👥 " + n + " i gänget", "👥 " + n + " in the gang") : L("👥 " + n + " i gänget redan", "👥 " + n + " in the gang already");
    memEl.hidden = false;
  }
  // ds60: the member count is asked again while the card is open (people join right now)
  var prevT = 0;
  function previewLater() { clearTimeout(prevT); prevT = setTimeout(function () { if (root && !joined && document.visibilityState !== "hidden") { preview(); } }, 20000); }
  function preview() {
    previewLater();
    if (!ARR || ARR.kind !== "join" || !A || !A.LIVE || joined) return;
    var j0 = joined || joining;
    A.rpc("join_preview", { p_code: ARR.code }).then(function (r) {
      if (r.error) return;
      var d = A.parseData(r.data) || {};
      if (!d.ok) { if (d.why === "group_not_found") status(L("🤷 Koden funkar int'. Be om en ny länk.", "🤷 That code doesn't work. Ask for a new link."), "err"); return; }
      if ((joined || joining) !== j0 && !d.member) return;   // fixC N-15: asked before my join, came after it: old count
      gname = d.name || gname;
      if (d.member) joined = true;
      members = d.members | 0;
      if (subEl) subEl.textContent = subText();
      paintMembers(members, !!d.member);
      faces = Array.isArray(d.faces) ? d.faces.slice(0, 4) : []; outNow = d.out | 0;
      if (d.member) { joined = true; lsSet("olnu.jn.done", ARR.code); }
      paintPrev(); renderAct();
    });
  }
  // social2: the event behind ?ev=CODE
  function evPreview() {
    if (!ARR || ARR.kind !== "ev" || !A || !A.LIVE) return;
    A.rpc("ev_preview", { p_token: ARR.code }).then(function (r) {
      if (r.error) return;
      var d = A.parseData(r.data) || {};
      if (!d.ok) { status(L("🤷 Länken funkar int' längre. Be om en ny.", "🤷 This link doesn't work any more. Ask for a new one."), "err"); return; }
      evd = d; faces = Array.isArray(d.faces) ? d.faces.slice(0, 4) : [];
      if (d.member && d.my_answer && d.my_answer !== "none" && d.my_answer !== "no") evAns = d.my_answer;
      if (subEl) subEl.textContent = subText();
      paintPrev(); renderAct();
    });
  }
  function evWhen(iso) {
    try { if (window.EVLINK && window.EVLINK.when) return window.EVLINK.when(iso); } catch (e) {}
    var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString(sv() ? "sv-SE" : "en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" });
  }
  function paintPrev() {
    if (!prevEl) return;
    prevEl.innerHTML = "";
    var fs = h("span", { class: "jn-faces", "aria-hidden": "true" }, faces.map(function (x, i) { return h("span", { class: "jn-face" + (i < outNow || (evd && i < (evd.yes | 0)) ? " on" : ""), text: String(x || "?").slice(0, 1) }); }));
    if (ARR.kind === "ev" && evd) {
      prevEl.appendChild(h("b", { class: "jn-ev-t", text: evd.title || "" }));
      prevEl.appendChild(h("span", { class: "jn-ev-w", text: "🕗 " + evWhen(evd.starts_at) + (evd.place ? " · 📍 " + evd.place : "") }));
      prevEl.appendChild(h("span", { class: "jn-ev-n" }, [fs, document.createTextNode(" " + L((evd.yes | 0) + " kommer", (evd.yes | 0) + " going") + ((evd.maybe | 0) ? L(" · " + evd.maybe + " kanske", " · " + evd.maybe + " maybe") : ""))]));
    } else if (ARR.kind === "join" && (faces.length || outNow)) {
      prevEl.appendChild(h("span", { class: "jn-ev-n" }, [fs, document.createTextNode(outNow ? L(" 🍺 " + outNow + " ute nu", " 🍺 " + outNow + " out now") : "")]));
    }
    if (whoLine && adult()) prevEl.appendChild(h("span", { class: "jn-who", text: whoLine }));   // gw; ds59: names only after 18+
    prevEl.hidden = !prevEl.firstChild;
    if (window.JOINLOOK) window.JOINLOOK.paint(root, look());   // the faces at the top (js/joinlook.js)
  }
  function look() { return { by: BY || (evd && evd.from) || "", faces: faces, out: outNow, ev: ARR.kind === "ev" ? evd : undefined, gid: joined && typeof gid === "string" ? gid : "", adult: adult() }; }   // gid: the id of the group after the join (release 26 keeps it)
  // gw: link_preview (anon; js/gw.js) fills the card before any account exists: first names, counts, the event.
  function applyPreview(d) {
    if (!d || !root || !ARR) return;
    if (!d.ok) {
      if (d.why === "not_found") status(ARR.kind === "ev" ? L("🤷 Länken funkar int' längre. Be om en ny.", "🤷 This link doesn't work any more.") : L("🤷 Koden funkar int'. Be om en ny länk.", "🤷 That code doesn't work."), "err");
      return;
    }
    var nm = (d.faces || []).map(function (f) { return f && f.n; }).filter(Boolean), who = window.GW && window.GW.whoText ? window.GW.whoText : function (x) { return x.join(", "); };
    if (d.kind === "join" && ARR.kind === "join") {
      gname = d.name || gname; outNow = d.ute | 0; faces = nm.slice(0, 4);
      if (!joined && !joining) { members = d.members | 0; paintMembers(members, false); }   // fixC N-15: the anon preview never counts me
      whoLine = nm.length ? L("I gänget: ", "In the gang: ") + who(nm, members) : "";
    } else if (d.kind === "ev" && ARR.kind === "ev") {
      evd = Object.assign({}, evd || {}, d); faces = nm.slice(0, 4);
      whoLine = nm.length ? who(nm, d.yes | 0) + L(" hänger med", " are in") : "";
    } else return;
    if (subEl) subEl.textContent = subText();
    paintPrev(); renderAct();
  }
  // fixC N-17: a newer my_groups (warm.js, after the list showed the cached one) repaints every Grupper card in place,
  // also when there is only ONE group (app.js patches 2+ only: "0 av 1" stayed after 3 joins). The card's group object
  // gets the new counts too, so the group page opens with them. Text + the tile class only (no rebuild, no pop-in).
  function patchCards(gs) {
    if (!A || !A.t) return;
    gs.forEach(function (x) {
      if (!x || x.id == null) return;
      [].forEach.call(document.querySelectorAll(".glist .gcard[data-gid]"), function (li) {
        if (li.getAttribute("data-gid") !== String(x.id)) return;
        var g = li.__g; if (g) { g.member_count = x.member_count; g.active_count = x.active_count; }
        var n = x.active_count | 0, sub = li.querySelector(".gsub");
        var html = (n ? '<span class="gcard-live">● </span>' : "") + A.t("drinkingOf", n, x.member_count | 0);
        if (sub && sub.innerHTML !== html) sub.innerHTML = html;
        var ti = li.querySelector(".sa-gc-ti"), pi = window.PNI && window.PNI.has ? window.PNI : null;
        if (ti && (n > 0) !== ti.classList.contains("pn-acc-live")) {
          var ci = window.GPAGE && window.GPAGE.colorOf ? window.GPAGE.colorOf(g || x) : 0;
          ti.className = "sa-gc-ti " + (n > 0 ? "pn-acc-live" : "sa-gcol-" + ci);
          if (pi) ti.innerHTML = pi.svg(n > 0 ? "beer" : "users");
        }
      });
    });
  }
  window.addEventListener("olnu:warm", function (e) {
    var d = e.detail || {};
    if (d.fn !== "my_groups" || !Array.isArray(d.data)) return;
    setTimeout(function () { patchCards(d.data); }, 0);   // after app.js' own patch (2+ groups)
  });
  function noAcct() { return !!(A && A.LIVE && A.noAccount && A.noAccount() && A.ensureAccount); }   // gw
  function evJoin(a, b) {
    var n = typedName();
    if (!n) { nameHint(); return; }
    if (noAcct()) {   // gw: the tap makes the account, then answers
      if (b) b.disabled = true; status(L("⏳ Ett ögonblick…", "⏳ One moment…"));
      A.ensureAccount().then(function () { if (b) b.disabled = false; if (A.authed && A.authed()) evJoin(a, b); else status(L("Kunde int' svara. Försök igen.", "Could not answer. Try again."), "err"); },
        function () { if (b) b.disabled = false; status(L("Kunde int' svara. Försök igen.", "Could not answer. Try again."), "err"); });
      return;
    }
    if (!A || !A.LIVE || !A.authed || !A.authed()) { queueTap(a); return; }
    evQ = null;
    if (b) b.disabled = true;
    status(L("⏳ Svarar…", "⏳ Answering…"));
    A.rpc("ev_join", { p_token: ARR.code, p_answer: a, p_name: n }).then(function (r) {
      if (b) b.disabled = false;
      if (r.error) {
        var c = U.errCode ? U.errCode(r.error) : "";
        status(c === "invite_over" ? L("Eventet ä över.", "The event is over.") : c === "too_many" ? L("Fullt – max 60 personer.", "Full – max 60 people.")
          : c === "invite_not_found" ? L("🤷 Länken funkar int' längre.", "🤷 This link doesn't work any more.") : L("Kunde int' svara. Försök igen.", "Could not answer. Try again."), "err");
        return;
      }
      var d = A.parseData(r.data) || {};
      if (d.push_yes && d.id) A.invoke("notify-group", { event: "invite_yes", invite_id: +d.id });
      evAns = a; if (evd) { evd.yes = d.yes | 0; evd.maybe = d.maybe | 0; } faces = Array.isArray(d.faces) ? d.faces : faces;
      lsSet("olnu.ev.done", ARR.code);
      status(""); paintPrev(); renderAct();
    });
  }
  function answered() {
    if (!ARR || plat === "standalone") return true;
    if (ARR.kind === "join") return joined;
    if (ARR.kind === "ev") return !!evAns;
    return true;
  }
  // ds59: the 18+ answer on this phone (safety.js writes olnu.age18 when the year says 18+)
  function adult() { try { return localStorage.getItem("olnu.age18") === "1"; } catch (e) { return false; } }
  function askAge(btn, then) {
    if (act.querySelector(".jn-age")) return;
    var cb = h("input", { type: "checkbox", hidden: true });
    var go = bigBtn(L("Fortsätt", "Continue"), "btn-amber ds-btn-primary jn-age-go", function () { if (!cb.checked) { window.HANDS.askYear(go); return; } box.remove(); btn.hidden = false; try { paintPrev(); } catch (e) {} then(); });
    window.HANDS.needYear(go, cb);   // grey, but alive: a tap says what is missing (T1-buttons 15)
    cb.addEventListener("change", function () { if (cb.checked) { try { paintPrev(); } catch (e) {} } });   // names show once 18+ is known
    var box = h("div", { class: "jn-age" }, [window.SAFETY.ageWidget(cb), go]);
    btn.hidden = true;
    act.insertBefore(box, btn);
  }
  // Step 1: answer (name only). Step 2 (renderAct below): the gentle install guide.
  function isReady() { return !!(A && A.LIVE && ((A.authed && A.authed()) || noAcct())); }   // gw: no account yet = ready (the tap makes it)
  // fixJ T-04: a tap before the session is ready waits here (one at a time) and runs from flushQ(); 15 s = give up with a message
  function queueTap(what) {
    if (what === "join") joinQ = 1; else evQ = what;
    status(L("⏳ Ett ögonblick…", "⏳ One moment…"));
    clearTimeout(qT);
    qT = setTimeout(function () { if (joinQ || evQ) { joinQ = 0; evQ = null; status(L("Kunde int' nå servern. Försök igen.", "Could not reach the server. Try again."), "err"); } }, 15000);
  }
  function flushQ() {
    if (!(joinQ || evQ) || !isReady() || !root) return;
    clearTimeout(qT);
    if (joinQ) { joinQ = 0; tryJoin(); }
    else { var a = evQ; evQ = null; evJoin(a, act && act.querySelector(a === "yes" ? ".jn-evyes" : ".jn-evmaybe")); }
  }
  // lane start 6.3: the browser inside Messenger forgets a person. So the way out stands first, and the name is typed once, in Safari.
  // "Fortsätt här" = the name field as before. Snapchat and TikTok have no one-tap way: the name field at once.
  var stayIn = false, outN = null;
  function outFirst() {
    var G = window.PN && window.PN.getapp, link = outLink(), on = plat === "inapp" && !stayIn && !!G && !hasKey() && !!U.leaveUrl(link);
    [".jn-namebox", ".jn-skip"].forEach(function (c) { var e = root && root.querySelector(c); if (e && (on || outN)) e.hidden = on; });
    if (!on) { outN = null; return false; }
    if (!outN) outN = G.leave({ link: link, app: inAppName(), stay: function () { stayIn = true; renderAct(); if (nameInp) nameInp.focus(); } });
    if (!act.contains(outN)) { act.innerHTML = ""; act.appendChild(outN); }
    return true;
  }
  function renderAnswer() {
    if (outFirst()) return;
    if (!ansNodes) {
      if (ARR.kind === "join") {
        var jb = bigBtn(L("Jag hänger med", "I'm in"), "btn-amber ds-btn-primary jn-joinbtn", function () {
          if (needName() && !typedName()) { nameHint(); return; }
          if (!adult() && window.SAFETY && window.SAFETY.ageWidget) { askAge(jb, tryJoin); return; }   // ds59: 18+ before the join
          tryJoin();
        });
        ansNodes = [jb, h("p", { class: "jn-then", text: L("Funkar direkt här i webbläsaren. Appen kan du fixa sen.", "Works right here in the browser. Get the app later.") })];
      } else {
        var row = h("div", { class: "jn-evbtns" });
        var yb = bigBtn(L("Jag hänger med", "I'm going"), "btn-amber ds-btn-primary jn-evyes", function () { evJoin("yes", yb); });
        var mb = bigBtn(L("🤔 Kanske", "🤔 Maybe"), "ds-btn-secondary jn-evmaybe", function () { evJoin("maybe", mb); });
        row.appendChild(yb); row.appendChild(mb);
        ansNodes = [row, h("p", { class: "jn-then", text: L("Bara ditt namn – ingen app, ingen inloggning.", "Just your name – no app, no login.") })];
      }
    }
    if (!act.contains(ansNodes[0])) { act.innerHTML = ""; ansNodes.forEach(function (n) { act.appendChild(n); }); }
    // in place: the same nodes keep the tap; only the busy state changes (a tap while loading is queued, not lost)
    var busy = !isReady();
    act.querySelectorAll(".jn-joinbtn, .jn-evyes, .jn-evmaybe").forEach(function (b) {
      if (b.classList.contains("jn-joinbtn")) b.disabled = joining;
      b.setAttribute("aria-busy", busy ? "true" : "false");
    });
    flushQ();
  }
  // Above the install guide once answered: what happened + the code to type in the app.
  function doneBox() {
    var ev = ARR.kind === "ev";
    var t = ev ? (evAns === "yes" ? L("✅ Du är anmäld! ", "✅ You're going! ") + ((evd && evd.title) || "") : L("🤔 Noterat: kanske.", "🤔 Noted: maybe."))
      : L("✅ Du är med i ", "✅ You're in ") + (gname || L("gänget", "the gang")) + "!";
    var box = h("div", { class: "jn-donebox" }, [h("p", { class: "jn-done-h", text: t }),
      h("p", { class: "jn-then", text: L("Vill du ha appen på hemskärmen? Då får du push när gänget drar ut. Valfritt:", "Want the app on your home screen? You get a push when the gang heads out. Optional:") })]);
    var code = h("button", { type: "button", class: "jn-code jn-code-fb", onclick: function () { copy(ARR.code, function () { status(L("📋 Koden ä kopierad", "📋 Code copied"), "ok"); }); } },
      [h("span", { class: "muted", text: L("Din kod: ", "Your code: ") }), h("b", { class: "jn-code-v", text: ARR.code }),
       h("span", { class: "muted", text: L(" · syns int' " + (ev ? "eventet" : "gruppen") + " i appen? Grupper → Gå med → skriv koden.", " · not in the app? Groups → Join → type the code.") })]);
    box.appendChild(code);
    return box;
  }

  function step(n, html, pic) {
    return h("li", { class: "jn-step" }, [h("span", { class: "jn-step-n", "aria-hidden": "true", text: String(n) }),
      h("div", { class: "jn-step-b" }, [h("p", { html: html }), pic || null])]);
  }
  // Small drawn pictures of what the friend will see (no images to load).
  function picMenuDots(samsung) {
    return h("div", { class: "jn-pic jn-pic-bar", "aria-hidden": "true" }, samsung
      ? [h("span", { class: "jn-pic-url", text: "tunela.github.io" }), h("span", { class: "jn-pic-hot", text: "≡" })]
      : [h("span", { class: "jn-pic-url", text: "🔒 tunela.github.io" }), h("span", { class: "jn-pic-hot", text: "⋮" })]);
  }
  function picMenu(samsung) {
    var rows = samsung ? [L("Bokmärken", "Bookmarks"), L("➕ Lägg till sida på", "➕ Add page to"), L("Startskärm", "Home screen")]
      : [L("Ny flik", "New tab"), L("Bokmärken", "Bookmarks"), L("📲 Installera app", "📲 Install app")];
    return h("div", { class: "jn-pic jn-pic-menu", "aria-hidden": "true" }, rows.map(function (t, i) {
      return h("span", { class: i === rows.length - 1 || (samsung && i === 1) ? "jn-pic-hot" : "", text: t });
    }));
  }
  function picDialog() {
    return h("div", { class: "jn-pic jn-pic-dlg", "aria-hidden": "true" }, [h("b", { text: L("Installera PintsNow?", "Install PintsNow?") }),
      h("div", {}, [h("span", { text: L("Avbryt", "Cancel") }), h("span", { class: "jn-pic-hot", text: L("Installera", "Install") })])]);
  }
  function picIos(v26) {
    return h("div", { class: "jn-pic jn-pic-bar jn-pic-ios", "aria-hidden": "true" }, v26
      ? [h("span", { text: "‹" }), h("span", { class: "jn-pic-url", text: "tunela.github.io" }), h("span", { class: "jn-pic-hot", text: "⋯" })]
      : [h("span", { text: "‹ ›" }), h("span", { class: "jn-pic-hot", text: "⬆️" }), h("span", { text: "📖 ⧉" })]);
  }

  /* lane start (1 Jan 2027, R11-start 6.1, 6.3) */
  function ownCard() {
    var G = window.PN && window.PN.getapp; if (!G) return false;
    if (state === "inapp" && !hasKey()) { act.appendChild(outN || (outN = G.leave({ link: outLink(), app: inAppName() }))); return true; }   // one node: a repaint keeps what it shows
    if (state !== "ios") return false;
    var withGroup = (ARR.kind === "join" || ARR.kind === "ev") && A && A.LIVE, prep = withGroup && !iosPrepped;
    if (prep) {   // "Gör klart" first: it makes the ticket that the new icon takes along. freshOnce = release 26: the session must be fresh
      var ready = A.authed && A.authed() && A.hasAccount && A.hasAccount() && (typeof freshOnce !== "function" || freshOnce());
      var pb = bigBtn(ready ? L("Nästa steg: hemskärmen", "Get ready for the home screen") : L("Laddar…", "Loading…"), "btn-amber ds-btn-primary jn-iosprep", iosPrep);
      pb.disabled = !ready; act.appendChild(pb);
      act.appendChild(h("p", { class: "jn-then", text: ARR.kind === "ev" ? L("Ett tryck: ditt svar följer med till appen.", "One tap: your answer comes along to the app.") : L("Ett tryck: gruppen följer med till appen.", "One tap: the group comes along to the app.") }));
    } else if (withGroup) act.appendChild(h("p", { class: "jn-then jn-okline", text: L("Klart! Nu stegen i Safari:", "Done! Now the steps in Safari:") }));
    var l = G.list({ open: withGroup ? (ARR.kind === "ev" ? "ev" : "group") : "" }); if (prep) l.classList.add("jn-dim");
    act.appendChild(l); return true;
  }
  function hasKey() { return !!ls("olnu.auth", ""); }   // an account lives in this browser: a plain link would make a second one
  function outLink() { return plainLink(ARR.kind, ARR.code, BY) + GAME + "&src=saf"; }   // src: js/srcount.js counts it, no person in it
  function setState(s) { state = s; if (root) renderAct(); }
  function renderAct() {
    if (!act) return;
    document.querySelectorAll(".jn-arrow").forEach(function (a) { a.remove(); });
    // social2: answer first. fixJ T-04: the answer step is updated in place, never rebuilt under the finger.
    if (!answered()) { renderAnswer(); return; }
    ansNodes = null; joinQ = 0; evQ = null; clearTimeout(qT);
    act.innerHTML = "";
    if (ARR.kind === "join" || ARR.kind === "ev") {
      act.appendChild(doneBox());
      var nbx = root && root.querySelector(".jn-namebox"); if (nbx && myName()) nbx.hidden = true;   // the name is saved now
    }
    var samsung = /SamsungBrowser/i.test(ua());
    if (ownCard()) {   // lane start: the steps of this iPhone, the way out of Messenger (js/getapp.js). The two old branches below ("ios", "inapp" with no account) wait for the merge with release 26
    } else if (state === "bip") {
      act.appendChild(bigBtn(L("📲 Installera PintsNow", "📲 Install PintsNow"), "btn-amber ds-btn-primary jn-install", install));
      act.appendChild(h("p", { class: "jn-then", text: L("Sen öppnar du PintsNow från hemskärmen. Klart!", "Then open PintsNow from your home screen. Done!") }));
    } else if (state === "wait") {
      act.appendChild(h("p", { class: "jn-wait", role: "status", text: L("📲 Gör i ordning appen…", "📲 Getting the app ready…") }));
    } else if (state === "dismissed" || state === "manual") {
      if (state === "dismissed") act.appendChild(h("p", { class: "jn-then", text: L("Ingen fara! Gör så här när du ä redo:", "No worries! Do this when you're ready:") }));
      act.appendChild(h("ol", { class: "jn-steps" }, [
        step(1, samsung ? L("Tryck <b>≡</b> längst ner", "Tap <b>≡</b> at the bottom") : L("Tryck <b>⋮</b> uppe till höger", "Tap <b>⋮</b> at the top right"), picMenuDots(samsung)),
        step(2, samsung ? L("<b>Lägg till sida på</b> → <b>Startskärm</b>", "<b>Add page to</b> → <b>Home screen</b>") : L("Tryck <b>Installera app</b> (eller <b>Lägg till på startskärmen</b>)", "Tap <b>Install app</b> (or <b>Add to Home screen</b>)"), picMenu(samsung)),
        step(3, L("Tryck <b>Installera</b>. Öppna sen <b>PintsNow</b> från hemskärmen 🍺", "Tap <b>Install</b>. Then open <b>PintsNow</b> from the home screen 🍺"), picDialog())
      ]));
    } else if (state === "installed") {
      act.appendChild(h("div", { class: "jn-done" }, [h("div", { class: "jn-big", "aria-hidden": "true", text: "✅" }),
        h("p", { class: "jn-done-h", text: L("Klart! PintsNow ligger på hemskärmen.", "Done! PintsNow is on your home screen.") }),
        h("p", { class: "jn-then", text: L("Öppna appen från hemskärmen 🍺 Du kan stänga den här fliken.", "Open the app from the home screen 🍺 You can close this tab.") })]));
    } else if (state === "ios") {
      var v26 = iosVer() >= 26 || iosVer() === 0;
      var withGroup = (ARR.kind === "join" || ARR.kind === "ev") && A && A.LIVE;
      if (withGroup && !iosPrepped) {
        var ready = A && A.authed && A.authed() && A.hasAccount && A.hasAccount();
        var pb = bigBtn(ready ? L("📲 Nästa steg: hemskärmen", "📲 Get ready for the home screen") : L("⏳ Laddar…", "⏳ Loading…"), "btn-amber ds-btn-primary jn-iosprep", iosPrep);
        pb.disabled = !ready;
        act.appendChild(pb);
        act.appendChild(h("p", { class: "jn-then", text: ARR.kind === "ev" ? L("Ett tryck: ditt svar följer med till appen.", "One tap: your answer comes along to the app.") : L("Ett tryck: gruppen följer med till appen.", "One tap: the group comes along to the app.") }));
      } else if (withGroup) {
        act.appendChild(h("p", { class: "jn-then jn-okline", text: L("✅ Klart! Nu tre tryck i Safari:", "✅ Done! Now three taps in Safari:") }));
      }
      var ol = h("ol", { class: "jn-steps" + (withGroup && !iosPrepped ? " jn-dim" : "") }, [
        step(1, v26 ? L("Tryck <b>⋯</b> nere till höger", "Tap <b>⋯</b> at the bottom right") : L("Tryck <b>Dela</b> ⬆️ nere i mitten", "Tap <b>Share</b> ⬆️ at the bottom"), picIos(v26)),
        step(2, v26 ? L("<b>Dela</b> → <b>Lägg till på hemskärmen</b> ➕", "<b>Share</b> → <b>Add to Home Screen</b> ➕") : L("Scrolla ner → <b>Lägg till på hemskärmen</b> ➕", "Scroll down → <b>Add to Home Screen</b> ➕")),
        step(3, L("Låt <b>Öppna som webbapp</b> vara <b>på</b> → <b>Lägg till</b>", "Keep <b>Open as Web App</b> <b>on</b> → <b>Add</b>"))
      ]);
      if (withGroup) ol.appendChild(step(4, ARR.kind === "ev" ? L("Öppna <b>PintsNow</b> från hemskärmen → <b>📋 Klistra in flyttkod</b>. Då följer ditt svar med.", "Open <b>PintsNow</b> from the home screen → <b>📋 Paste transfer code</b>. Your answer comes along.")
        : L("Öppna <b>PintsNow</b> från hemskärmen → <b>📋 Klistra in flyttkod</b>. Då följer gruppen med.", "Open <b>PintsNow</b> from the home screen → <b>📋 Paste transfer code</b>. The group comes along.")));
      act.appendChild(ol);
      if (!withGroup || iosPrepped) {
        var ar = h("div", { class: "jn-arrow" + (v26 ? " jn-arrow-r" : ""), "aria-hidden": "true", text: "⬇" });
        document.body.appendChild(ar);
      }
    } else if (state === "inapp") {
      var app = inAppName(), link = plainLink(ARR.kind, ARR.code, BY), and = /Android/i.test(ua());
      act.appendChild(h("p", { class: "jn-then", text: L(app + " kan int' lägga appar på hemskärmen. Öppna länken i " + (and ? "Chrome" : "Safari") + " i stället:",
        app + " can't put apps on the home screen. Open the link in " + (and ? "Chrome" : "Safari") + " instead:") }));
      act.appendChild(h("ol", { class: "jn-steps" }, [
        step(1, L("Tryck <b>⋯</b> eller <b>⋮</b> uppe i hörnet", "Tap <b>⋯</b> or <b>⋮</b> in the top corner")),
        step(2, L("Välj <b>Öppna i webbläsaren</b> (eller <b>Öppna i " + (and ? "Chrome" : "Safari") + "</b>)", "Choose <b>Open in browser</b> (or <b>Open in " + (and ? "Chrome" : "Safari") + "</b>)"))
      ]));
      act.appendChild(bigBtn(L("📋 Kopiera länk", "📋 Copy link"), "btn-amber ds-btn-primary jn-iacopy", function () {
        copy(link, function () { status(L("📋 Kopierad! Klistra in den i " + (and ? "Chrome" : "Safari") + ".", "📋 Copied! Paste it in " + (and ? "Chrome" : "Safari") + "."), "ok"); });
      }));
      if (and) {
        var u = new URL(link);
        var intent = "intent://" + u.host + u.pathname + u.search + "#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=" + encodeURIComponent(link) + ";end";
        act.appendChild(h("a", { class: "btn ds-btn ds-btn-secondary ds-btn-block jn-btn jn-intent", href: intent, text: L("🌐 Försök öppna i Chrome", "🌐 Try to open in Chrome") }));
      }
    } else if (state === "desktop") {
      var dl = plainLink(ARR.kind, ARR.code, BY);
      act.appendChild(h("p", { class: "jn-then", text: L("PintsNow ä gjord för mobilen. Skanna koden med kameran 📷", "PintsNow is made for your phone. Scan the code with the camera 📷") }));
      var qb = h("div", { class: "qr jn-qr", "aria-hidden": "true" });
      act.appendChild(h("div", { class: "jn-qr-wrap" }, [qb]));
      qr(qb, dl, 200);
      act.appendChild(h("p", { class: "jn-then muted", text: L("Funkar på iPhone och Android.", "Works on iPhone and Android.") }));
    }
    foldAfterJoin();
    if (ARR.kind === "join" && joined && window.PN && window.PN.joinFirst) window.PN.joinFirst.place({ act: act, id: joinedId, code: ARR.code, name: gname, out: outNow, adult: adult(), close: close, api: A });   // lane start 6.5: "Lisa är ute", "Skåla med Lisa"
  }
  // uxfix P1-6 (blind test: 5 screens, the only exit under a long install guide): after a join the map is the next step.
  // One primary "Till kartan – se gänget" right under the done line; the install guide folds into an optional <details>.
  function foldAfterJoin() {
    var ev = ARR && ARR.kind === "ev";   // polish2: a yes to an event goes the same way; the code and the install steps wait in the fold
    if (!(ARR && (ev ? evAns : ARR.kind === "join" && joined)) || !act) return;
    var done = act.querySelector(".jn-donebox"), rest = [].slice.call(act.children).filter(function (n) { return n !== done; });
    var go = bigBtn(ev ? L("Till kartan", "To the map") : L("Till kartan – se gänget", "To the map – see the gang"), "btn-amber ds-btn-primary jn-tomap", close);
    var det = h("details", { class: "jn-instfold" }, [h("summary", { class: "jn-instsum", text: L("Lägg appen på hemskärmen (valfritt)", "Add the app to your home screen (optional)") })]);
    rest.forEach(function (n) { det.appendChild(n); });
    if (done) { var hint = done.querySelector(".jn-then"), cd = ev && done.querySelector(".jn-code"); if (hint) hint.remove(); if (cd) { det.appendChild(cd); rest.push(cd); } }
    act.insertBefore(go, done ? done.nextSibling : act.firstChild);
    if (rest.length) act.appendChild(det);
    var sk = root && root.querySelector(".jn-skip"); if (sk) sk.hidden = true;
    try { go.focus({ preventScroll: true }); go.scrollIntoView({ block: "nearest" }); } catch (e) {}
  }
  function install() {
    var e = bip;
    if (!e) { setState("manual"); return; }
    bip = null;
    try { e.prompt(); } catch (x) { setState("manual"); return; }   // first thing in the tap (user gesture)
    if (ARR.kind === "join") { if (typedName()) tryJoin(); else lsSet("olnu.jn.pending", ARR.code); }
    Promise.resolve(e.userChoice).catch(function () { return {}; }).then(function (c) {
      setState(c && c.outcome === "accepted" ? "installed" : (bip ? "bip" : "dismissed"));
    });
  }
  function iosPrep() {
    var n = typedName();
    if (needName() && !n) { nameHint(); return; }
    if (n) tryJoin();
    try {
      if (A && A.LIVE && A.hasAccount && A.hasAccount()) {
        var code = A.prepareExport("home");
        if (code) {
          try { history.replaceState(null, "", location.pathname + "?flytt=" + code + location.hash); } catch (e) {}
          A.copyFlytt(A.flyttLink(code));   // inside the tap: iOS allows the clipboard only here
        }
      }
    } catch (e) {}
    iosPrepped = true; renderAct();
  }
  function nameHint() {
    if (!nameInp) return;
    nameInp.focus();
    var w = nameInp.parentNode; w.classList.remove("jn-need"); void w.offsetWidth; w.classList.add("jn-need");
    status(L("👆 Skriv ditt namn först", "👆 Type your name first"), "err");
  }
  function close() {
    if (!root) return;
    handledFlag = true;
    if (nameInp) typedName();
    root.remove(); root = null;
    document.querySelectorAll(".jn-arrow").forEach(function (a) { a.remove(); });
    document.body.classList.remove("jn-on");
    clearTimeout(waitT);
    if (gateRes) { var r = gateRes; gateRes = null; r(); }
    if (joined && A && A.toast) A.toast(L("✅ Du är med i ", "✅ You're in ") + (gname || L("gruppen", "the group")), { id: "jn" });
    if (joined) { try { document.dispatchEvent(new CustomEvent("pn:group-joined", { detail: { name: gname || "" } })); } catch (e) {} }   // ntf: calm notification ask
    else if (evAns && A && A.toast) A.toast(evAns === "yes" ? L("✅ Du är anmäld – vi ses!", "✅ You're going – see you!") : L("🤔 Noterat: kanske.", "🤔 Noted: maybe."), { id: "jn" });
  }
  function build() {
    gate = new Promise(function (r) { gateRes = r; });
    document.body.classList.add("jn-on");
    subEl = h("p", { class: "jn-sub", id: "jn-sub", text: subText() });
    memEl = h("p", { class: "jn-mem muted", hidden: true });
    statEl = h("p", { class: "jn-stat", role: "status", "aria-live": "polite", hidden: true });
    act = h("div", { class: "jn-act" });
    var nameBox = null;
    if (needName() && plat !== "standalone") {
      nameInp = h("input", { class: "inp jn-name", id: "jn-name", maxlength: "30", autocomplete: "nickname", autocapitalize: "words", autocorrect: "off", spellcheck: "false", enterkeyhint: "done",
        placeholder: L("Ditt namn, t.ex. Kalle", "Your name, e.g. Sam") });
      nameInp.addEventListener("keydown", function (e) { if (e.key === "Enter") { nameInp.blur(); } });
      nameInp.addEventListener("change", function () { if (typedName()) status(""); });
      nameBox = h("div", { class: "jn-namebox" }, [h("label", { class: "fld", for: "jn-name", text: L("Vad ska gänget kalla dig?", "What should the gang call you?") }), nameInp]);
      if (window.ACCOUNT) window.ACCOUNT.entry(nameBox, "name", { query: ARR && ARR.kind === "join" ? "join=" + ARR.code : "invite=1" });   // 🔐 account.js
    }
    root = h("div", { id: "jn-wel", class: "jn-wel" + (ARR && ARR.kind === "join" ? " jn-join" : "") /* ds60: keeps the preview space */, role: "dialog", "aria-modal": "true", "aria-labelledby": "jn-h", "data-plat": plat }, [
      h("div", { class: "jn-card" }, [
        h("div", { class: "jn-kick", text: L("📨 Inbjudan", "📨 Invite") }),
        h("div", { class: "jn-big", "aria-hidden": "true", text: "🍺" }),
        h("h2", { class: "jn-h", id: "jn-h", text: L("Välkommen!", "Welcome!") }),
        subEl, (prevEl = h("div", { class: "jn-prev", hidden: true })), memEl, nameBox, act, statEl,
        h("button", { type: "button", class: "jn-skip ds-btn-secondary", text: L("Bara titta på kartan", "Just look at the map"), onclick: close }),
        h("p", { class: "jn-18 muted", text: L("🔞 Bara för dig som fyllt 18.", "🔞 18+ only.") })
      ])
    ]);
    document.body.appendChild(root);
    if (plat === "android") {
      if (bip) setState("bip");
      else { setState("wait"); waitT = setTimeout(function () { if (state === "wait") setState("manual"); }, 3000); }
    } else setState(plat);
    // iOS: Safari back after the user opened the home-screen app ≥ 10 s: app.js finishes the flytt and shows its notice.
    document.addEventListener("visibilitychange", function () {
      if (document.hidden || !root) return;
      setTimeout(function () { if (root && ls("olnu.moved", "")) close(); }, 400);
    });
  }
  if (CARD_ON) { try { build(); } catch (e) { root = null; document.body.classList.remove("jn-on"); } }

  // The installed app (Android shares storage with Chrome): finish a join the card could not do (no name yet).
  function pendingJoin() {
    var c = U.cleanCode(ls("olnu.jn.pending", ""));
    if (c.length !== 6 || root || !A || !A.LIVE || joining) return;
    if (ls("olnu.jn.done", "") === c) { lsSet("olnu.jn.pending", null); return; }
    var tries = 0;
    (function waitIntro() {
      var intro = document.getElementById("intro");
      if ((intro && !intro.hidden) || (A.sheetOpen && A.sheetOpen())) { if (++tries < 90) setTimeout(waitIntro, 1000); return; }
      A.withName(function () {
        joining = true;
        A.rpc("join_group", { p_code: c, p_display_name: A.getName() }).then(function (r) {
          joining = false;
          if (r.error) { lsSet("olnu.jn.pending", null); return; }
          var g = A.parseData(r.data) || {};
          lsSet("olnu.jn.done", c); lsSet("olnu.jn.pending", null);
          A.toast(L("✅ Du är med i ", "✅ You're in ") + (g.name || L("gruppen", "the group")) + "!", { id: "jn" });
          try { A.refresh(); } catch (e) {}
        });
      });
    })();
  }

  /* ---------- hooks ---------- */
  function onAuthed() {
    if (root) {
      preview(); evPreview();
      renderAct();   // social2: the answer buttons are ready now (no auto-join: the friend taps)
    } else pendingJoin();
  }
  window.JOIN = {
    init: function (api) {
      A = api;
      if (!root) return;
      renderAct();   // fixJ T-04: in place (was: only on iOS); runs a tap that waited for the app
      if (A.authed && A.authed()) onAuthed();
    },
    onAuthed: onAuthed,
    applyPreview: applyPreview, cardOn: function () { return !!root; }, arr: function () { return ARR ? { kind: ARR.kind, code: ARR.code } : null; },   // gw
    applyText: function () {},
    gate: function () { return gate; },
    joined: function (code) { return !!code && joined && ARR && ARR.code === U.cleanCode(code); },
    evDone: function (code) { return !!code && ARR && ARR.kind === "ev" && ARR.code === U.cleanCode(code) && !!evAns; },   // social2
    handled: function () { return handledFlag || !!root; },
    openGroup: function (g, isNew) { openInvite(g, isNew); },
    shareGroup: shareGroup,   // growth1: the one-tap invite (gpage.js "Bjud in")
    _shareUrl: function (g) { return g && g.code ? groupShareUrl(g) : ""; },
    openApp: function () { openInvite(null, false); },
    // Group page: big primary tile right under 💬 Chatt (polish2 sectOf: .jn-gtile → section 0). Old "Visa kod" goes.
    groupItem: function (g, wrap) {
      if (!A || !A.LIVE || !g || !g.code || !wrap) return;
      var old = wrap.querySelector(".g-acts"); if (old) old.remove();
      var b = h("button", { type: "button", class: "btn ds-btn ds-btn-primary btn-amber jn-big-btn", onclick: function () { openInvite(g, false); } },
        [h("span", { class: "jn-gl", text: L("➕ Bjud in till ", "➕ Invite to ") + (g.name || "") })]);
      wrap.appendChild(h("div", { class: "jn-gtile" }, [b]));
    },
    groupCard: function (g, li) {
      // social-a G4: the group tile = PNI icon on the group's own colour (green + beer when someone is out), not the 🍺 emoji
      try {
        if (li && g && !li.querySelector(".sa-gc-ti")) {
          var live = (g.active_count | 0) > 0, ci = window.GPAGE && window.GPAGE.colorOf ? window.GPAGE.colorOf(g) : 0;
          var pi = window.PNI && window.PNI.has ? window.PNI : null;
          li.classList.add("sa-gc");
          var go = li.querySelector(".gcard-go"); if (go && pi) go.innerHTML = pi.svg("chev-right");   // R1-24: the icon, not "›"
          li.insertBefore(h("span", { class: "sa-gc-ti " + (live ? "pn-acc-live" : "sa-gcol-" + ci), "aria-hidden": "true", html: pi ? pi.svg(live ? "beer" : "users") : "" }), li.firstChild);
        }
      } catch (e) {}
      try { if (li && g && g.id != null) { li.setAttribute("data-gid", String(g.id)); li.__g = g; } } catch (e) {}   // fixC N-17
      if (!A || !A.LIVE || !g || !g.code || !li) return;
      var b = h("button", { type: "button", class: "jn-cardbtn", "aria-label": L("Bjud in till ", "Invite to ") + (g.name || ""), html: '<span aria-hidden="true">➕</span><span class="jn-cb-t"> ' + L("Bjud in", "Invite") + "</span>",
        onclick: function (e) { e.stopPropagation(); openInvite(g, false); } });
      b.addEventListener("keydown", function (e) { e.stopPropagation(); });
      li.insertBefore(b, li.querySelector(".gcard-go"));
    },
    groupsSheet: function () {
      if (!A || !A.LIVE) return;
      setTimeout(function () {
        var f = document.getElementById("inv-pane-f");
        if (!f || f.querySelector(".jn-app")) return;
        var b = bigBtn(L("➕ Bjud in en ny kompis till appen", "➕ Invite a new friend to the app"), "ds-btn-secondary jn-app", function () { openInvite(null, false); });
        f.insertBefore(b, f.firstChild);
      }, 0);
    },
    _look: function () { return root ? [root, look()] : null; },
    _state: function () { return { plat: plat, state: state, joined: joined, arr: ARR, by: BY, gname: gname, evAns: evAns, answered: answered() }; }
  };
})();
