/* Öl Nu v9 — local extras (per phone, localStorage): taxi buttons, water reminder, ghost mode (spökläge),
   badges (märken), the night summary card (Din kväll), and v8 "annan drink" (sidospår) button.
   Storage is always wrapped (U.ls) and every feature works without it. */
(function () {
  "use strict";
  var U = window.U, I = window.I18N, t = I.t, esc = U.esc;
  var A = null;
  function $(id) { return document.getElementById(id); }
  function pick(a) { return a && a.length ? a[Math.floor(Math.random() * a.length)] : ""; }

  /* ---------- Toast queue: badge/water toasts after the beer toast, not on top of it ---------- */
  var nextToastAt = 0;
  function toastLater(msg, opts, delay) {
    var at = Math.max(Date.now() + (delay || 0), nextToastAt);
    nextToastAt = at + 1800;
    setTimeout(function () { A.toast(msg, opts || {}); }, at - Date.now());
  }

  /* ---------- Taxi (B) ----------
     Local taxi of the nearest town (≤ 40 km) from js/taxi-data.js; else the nationwide TaxiKurir line.
     Ludvika Taxi stays as the built-in default if the data file is missing. Uber everywhere. */
  var TAXI = { name: "Ludvika Taxi", tel: "+4624013900", text: "0240-139 00", lat: 60.1496, lng: 15.1878 };
  var UBER = "https://m.uber.com/ul/?action=setPickup";
  // QA #7: my GPS first (A.center() is lastLoc → own pin → map centre). Abroad: no Swedish number.
  I.add({ sv: { taxiSearch: "🔎 Sök taxi här" }, en: { taxiSearch: "🔎 Find a taxi here" } });
  // Rough outline of Sweden [lat, lng]: keeps Copenhagen, Oslo, Narvik, Åland, Turku and Tornio outside.
  var SE_POLY = [[55.33, 12.8], [55.3, 14.4], [56.0, 16.0], [56.9, 18.4], [58.1, 19.5], [59.6, 19.2], [60.6, 18.6], [61.5, 17.8],
    [62.5, 18.2], [63.5, 20.3], [64.3, 21.7], [65.3, 22.8], [65.84, 24.145], [66.8, 23.95], [67.2, 23.6], [67.95, 23.6], [68.44, 22.49],
    [69.06, 20.55], [68.43, 18.12], [67.1, 16.3], [66.0, 14.6], [64.5, 13.95], [63.3, 12.0], [62.3, 12.3], [61.0, 12.65], [59.9, 11.95],
    [59.1, 11.3], [58.9, 11.0], [57.7, 11.5], [56.6, 12.6], [56.3, 12.4], [56.0, 12.66], [55.6, 12.85]];
  function inSE(lat, lng) {
    var inside = false;
    for (var i = 0, j = SE_POLY.length - 1; i < SE_POLY.length; j = i++) {
      var a = SE_POLY[i], b = SE_POLY[j];
      if ((a[0] > lat) !== (b[0] > lat) && lng < (b[1] - a[1]) * (lat - a[0]) / (b[0] - a[0]) + a[1]) inside = !inside;
    }
    return inside;
  }
  function taxiPos() {
    var c = null;
    try { c = (A.lastLoc && A.lastLoc()) || A.center(); } catch (e) { c = null; }
    return c && isFinite(c.lat) && isFinite(c.lng) ? c : null;
  }
  // Abroad: a Google Maps "taxi" search at my position (else null).
  function taxiAway() {
    var c = taxiPos();
    if (!c || inSE(c.lat, c.lng)) return null;
    return "https://www.google.com/maps/search/taxi/@" + (+c.lat).toFixed(5) + "," + (+c.lng).toFixed(5) + ",14z";
  }
  function taxiFor() {
    var c = taxiPos(), data = window.TAXI_DATA;
    if (c && !inSE(c.lat, c.lng)) return null;
    if (!data || !data.towns || !c) return !c || U.haversine(c.lat, c.lng, TAXI.lat, TAXI.lng) <= 60000 ? TAXI : null;
    var best = null, bestD = 40000;
    data.towns.forEach(function (x) {
      var dd = U.haversine(c.lat, c.lng, x.lat, x.lng);
      if (dd <= bestD) { bestD = dd; best = x; }
    });
    return best || data.fallback || null;
  }
  function taxiHTML(cls) {
    var tx = taxiFor(), away = taxiAway();
    return '<div class="taxi-row">' +
      (away ? '<a class="' + cls + ' taxi-search" href="' + esc(away) + '" target="_blank" rel="noopener noreferrer">' + esc(t("taxiSearch")) + "</a>" : "") +
      (tx ? '<a class="' + cls + ' taxi-local" href="tel:' + esc(tx.tel) + '">🚕 ' + esc(tx.name) +
        ' <span class="taxi-num">' + esc(tx.text) + "</span></a>" : "") +
      '<a class="' + cls + ' taxi-uber" href="' + UBER + '" target="_blank" rel="noopener noreferrer">' + esc(t("taxiUber")) + "</a></div>";
  }
  function taxiBlock(container) {
    container.appendChild(A.el("h3", { text: t("taxi") }));
    container.appendChild(A.el("p", { class: "muted", text: t("taxiInfo") }));
    container.appendChild(A.el("div", { html: taxiHTML("btn btn-small taxi-btn") }));
  }
  // d-home (I-114, proposal 03): rundan.js taxiSheet draws the whole "Ta dig hem" sheet (one amber call button, rows, the
  // safety group of safety.js). Every entry point comes here (#btn-taxi, the HUD chip, hudClick("taxi")). The old stack of
  // buttons is only the fallback when rundan.js is missing or fails.
  function showTaxi() {
    A.openSheet(t("taxiTitle"), function (body) {
      var done = false;
      try { if (window.RUNDAN && window.RUNDAN.taxiSheet) { window.RUNDAN.taxiSheet(body); done = !!body.querySelector(".hs-call"); } } catch (e) { done = false; }
      if (done) return;
      body.textContent = "";
      try { if (window.PN && window.PN.pickup) window.PN.pickup.into(body, "taxi"); } catch (e) {}   // I-170: my address on top here too
      body.appendChild(A.el("p", { text: t("taxiInfo") }));
      body.appendChild(A.el("div", { html: taxiHTML("btn taxi-btn") }));
      if (window.SOCIAL && window.SOCIAL.sosBlock) { body.appendChild(A.el("h3", { text: t("safety") })); window.SOCIAL.sosBlock(body); }
    });
  }

  /* ---------- Spökläge (D) ---------- */
  var GHOST_KEY = "olnu.ghostMode";
  function ghostOn() { return U.ls.get(GHOST_KEY, "0") === "1"; }

  /* ---------- Night log (F) + badges (E) ---------- */
  var LOG_KEY = "olnu.nightlog", LAST_KEY = "olnu.nightlast", NIGHTS_KEY = "olnu.nights", BADGE_KEY = "olnu.badges", BARS_KEY = "olnu.barsEver";
  function nightKey(d) { return window.NEWS && window.NEWS.nightKey ? window.NEWS.nightKey(d) : U.next5am(d).toISOString().slice(0, 10); }
  function freshLog() { return { key: nightKey(), beers: 0, others: 0, bars: [], skal: 0, best: 0, badges: [] }; }
  function getLog() {
    var l = U.ls.getJSON(LOG_KEY, null);
    if (!l || typeof l !== "object" || l.key !== nightKey()) {
      // A new night: keep the old one for the summary card ("Din kväll").
      if (l && l.key && ((l.beers | 0) > 0 || (l.others | 0) > 0)) U.ls.setJSON(LAST_KEY, l);
      l = freshLog();
      U.ls.setJSON(LOG_KEY, l);
    }
    if (!Array.isArray(l.bars)) l.bars = [];
    if (!Array.isArray(l.badges)) l.badges = [];
    return l;
  }
  function saveLog(l) { U.ls.setJSON(LOG_KEY, l); }

  // SAFE: "hot" (5), "med" (10) and "king" (most drinks) are retired – no badge for volume. Earned ones stay stored.
  var BADGES = [["first", "🍺"], ["newbar", "🗺️"], ["barhop", "🦘"], ["early", "☀️"], ["owl", "🦉"],
    ["survivor", "🏠"], ["home01", "🏠"], ["skalking", "🍻"], ["week", "⚔️"], ["ghost", "👻"], ["chat", "💬"], ["side", "🥃"]];
  function badgeEmoji(id) { for (var i = 0; i < BADGES.length; i++) if (BADGES[i][0] === id) return BADGES[i][1]; return "🎖️"; }
  function badgeName(id) { var m = t("badges") || {}; return (m[id] || [id])[0]; }
  function award(id) {
    var have = U.ls.getJSON(BADGE_KEY, {}) || {};
    if (have[id]) return false;
    have[id] = Date.now();
    U.ls.setJSON(BADGE_KEY, have);
    var l = getLog(); if (l.badges.indexOf(id) < 0) { l.badges.push(id); saveLog(l); }
    if (id === "chat" && MED()) MED().onChat();
    // v11: medals live on the server; their toast comes from medals.js. The local badge stays for the
    // night card and as a fallback on an old database.
    if (MED() && MED().on()) return true;
    toastLater(t("badgeNew", badgeEmoji(id), badgeName(id)), { cls: "badge-toast", ms: 4500 }, 2200);
    setTimeout(function () { window.FX.vibrate([20, 30, 20]); }, 2200);
    return true;
  }
  function addNight(key) {
    var list = U.ls.getJSON(NIGHTS_KEY, []);
    if (!Array.isArray(list)) list = [];
    if (list.indexOf(key) < 0) list.push(key);
    list = list.sort().slice(-14);
    U.ls.setJSON(NIGHTS_KEY, list);
    // Nights with beer during the last 7 days (rolling week).
    var now = Date.now();
    return list.filter(function (k) { var d = Date.parse(k + "T12:00:00Z"); return isFinite(d) && now - d <= 7 * 86400e3; }).length;
  }

  function MED() { return window.MEDALS || null; }
  // v11: "Min uniform" (server medals + rank). Old local badge sheet when medals are not available.
  function showBadges() {
    if (MED() && MED().on()) { MED().showMine(); return; }
    showBadgesLegacy();
  }
  function showBadgesLegacy() {
    A.openSheet(t("badgesBtn"), function (body) {
      var el = A.el, have = U.ls.getJSON(BADGE_KEY, {}) || {};
      var st = window.SOCIAL && window.SOCIAL.stats && window.SOCIAL.stats();
      if (st) {
        var rv = st.meriter != null ? st.meriter : st.total;   // v26: ranks by meriter
        var pct = st.nextAt ? Math.max(0, Math.min(100, Math.round(100 * rv / st.nextAt))) : 100;
        body.appendChild(el("div", { class: "rank-box" }, [
          el("div", { class: "rank-title", text: st.meriter != null ? "🎖️ " + st.title + " · " + st.meriter + (window.I18N.lang === "en" ? " points" : " poäng") : t("titleHud", st.title, st.total) }),
          el("div", { class: "rank-bar" }, [el("span", { style: "width:" + pct + "%" })]),
          el("div", { class: "muted", text: window.SOCIAL.titleProgress() })
        ]));
      }
      var got = BADGES.filter(function (b) { return have[b[0]]; }).length;
      body.appendChild(el("h3", { text: t("badgesCount", got, BADGES.length) }));
      var grid = el("ul", { class: "badge-grid" });
      var names = t("badges") || {};
      BADGES.forEach(function (b) {
        var on = !!have[b[0]], nm = names[b[0]] || [b[0], ""];
        grid.appendChild(el("li", { class: "badge" + (on ? " on" : "") }, [
          el("span", { class: "bd-e", "aria-hidden": "true", text: on ? b[1] : "🔒" }),
          el("span", { class: "bd-n", text: nm[0] }),
          el("span", { class: "bd-d", text: nm[1] + (on ? "" : "") })
        ]));
      });
      body.appendChild(grid);
    });
  }

  /* ---------- Din kväll: summary card drawn on a canvas (F) ---------- */
  function nightDateLabel(key) {
    var d = Date.parse(key + "T12:00:00Z"); if (!isFinite(d)) return key;
    try {
      // The key is the date the night ENDS (next 05:00). Label the night by the evening it started, and say
      // "kväll" so a night past midnight never reads as the next day: "fredag kväll, 16 oktober".
      var start = new Date(d - 86400e3), en = I.lang === "en";
      var wd = new Intl.DateTimeFormat(en ? "en-GB" : "sv-SE", { weekday: "long", timeZone: "UTC" }).format(start);
      var dm = new Intl.DateTimeFormat(en ? "en-GB" : "sv-SE", { day: "numeric", month: "long", timeZone: "UTC" }).format(start);
      return wd + (en ? " night, " : " kväll, ") + dm;
    } catch (e) { return key; }
  }
  function summaryOf(l) {
    var st = window.SOCIAL && window.SOCIAL.stats && window.SOCIAL.stats();
    return { key: l.key, beers: l.beers | 0, others: l.others | 0, bars: (l.bars || []).length, skal: l.skal | 0, best: l.best | 0,
      badges: (l.badges || []).map(badgeEmoji), title: st ? st.title : "" };
  }
  function fontsReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var p = Promise.all(['64px "Black Ops One"', '600 40px "Chakra Petch"', '700 40px "Chakra Petch"'].map(function (f) { return document.fonts.load(f).catch(function () {}); }));
    return Promise.race([p, new Promise(function (r) { setTimeout(r, 1500); })]);
  }
  function drawCard(cv, s) {
    var W = 1080, H = 1350, c = cv.getContext("2d");
    cv.width = W; cv.height = H;
    c.fillStyle = "#0a0f1c"; c.fillRect(0, 0, W, H);
    var g = c.createRadialGradient(W / 2, 420, 50, W / 2, 420, 700);
    g.addColorStop(0, "rgba(245,166,35,.22)"); g.addColorStop(1, "rgba(245,166,35,0)");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.strokeStyle = "rgba(245,166,35,.07)"; c.lineWidth = 2;
    for (var x = 0; x <= W; x += 54) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (var y = 0; y <= H; y += 54) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    // Corner brackets
    c.strokeStyle = "#f5a623"; c.lineWidth = 8;
    [[40, 40, 1, 1], [W - 40, 40, -1, 1], [40, H - 40, 1, -1], [W - 40, H - 40, -1, -1]].forEach(function (k) {
      c.beginPath(); c.moveTo(k[0], k[1] + 70 * k[3]); c.lineTo(k[0], k[1]); c.lineTo(k[0] + 70 * k[2], k[1]); c.stroke();
    });
    c.textBaseline = "alphabetic";
    c.fillStyle = "#f5a623"; c.font = '64px "Black Ops One", Impact, sans-serif'; c.textAlign = "left";
    c.fillText("PINTSNOW", 90, 150, W - 180);
    c.fillStyle = "#ffe08a"; c.font = '112px "Black Ops One", Impact, sans-serif';
    c.fillText(t("nightHead"), 90, 280, W - 180);
    c.fillStyle = "#9aa3a0"; c.font = '600 40px "Chakra Petch", sans-serif';
    c.fillText(nightDateLabel(s.key).toUpperCase(), 94, 340, W - 184);
    // Big number
    c.textAlign = "center"; c.fillStyle = "#ffc24d"; c.font = '330px "Black Ops One", Impact, sans-serif';
    c.fillText(String(ST ? s.bars : s.beers), ST ? W / 2 : W / 2 - 90, 690);   // store builds: no drink number on a card to share
    c.font = '190px sans-serif'; if (!ST) c.fillText("🍺", W / 2 + 190, 660);
    // Stat boxes
    var stats = [[t("nightBars"), String(s.bars)], [t("nightSkal"), String(s.skal)]];   // E2 (design2 small fix 5): no "Bästa streak" box
    if (s.others && !ST) stats.push([t("nightOther"), s.others + " 🥃"]);
    var bw = (W - 180 - (stats.length - 1) * 24) / stats.length;
    stats.forEach(function (st, i) {
      var bx = 90 + i * (bw + 24), by = 760;
      c.fillStyle = "rgba(16,24,38,.92)"; c.fillRect(bx, by, bw, 170);
      c.strokeStyle = "rgba(245,166,35,.45)"; c.lineWidth = 3; c.strokeRect(bx, by, bw, 170);
      c.fillStyle = "#9aa3a0"; c.font = '600 30px "Chakra Petch", sans-serif'; c.textAlign = "center";
      c.fillText(String(st[0]).toUpperCase(), bx + bw / 2, by + 55, bw - 24);
      // Step the font down until the value fits its box ("🔥 HOT STREAK" used to run out of it).
      var fs = st[1].length > 6 ? 38 : 64;
      c.fillStyle = "#ece6d6"; c.font = "700 " + fs + 'px "Chakra Petch", sans-serif';
      while (fs > 22 && c.measureText(st[1]).width > bw - 24) { fs -= 2; c.font = "700 " + fs + 'px "Chakra Petch", sans-serif'; }
      c.fillText(st[1], bx + bw / 2, by + 135, bw - 24);
    });
    // Badges + title
    c.textAlign = "center";
    if (s.badges.length && !ST) {
      c.fillStyle = "#9aa3a0"; c.font = '600 32px "Chakra Petch", sans-serif';
      c.fillText(t("nightBadges").toUpperCase(), W / 2, 1010, W - 180);
      c.font = "80px sans-serif"; c.fillText(s.badges.slice(0, 8).join(" "), W / 2, 1100, W - 180);
    }
    if (s.title) { c.fillStyle = "#ffe08a"; c.font = '56px "Black Ops One", Impact, sans-serif'; c.fillText("🎖️ " + s.title, W / 2, s.badges.length ? 1200 : 1080, W - 180); }
    c.fillStyle = "#9aa66e"; c.font = '600 30px "Chakra Petch", sans-serif';
    c.fillText("💧 " + t("care"), W / 2, H - 80, W - 180);
  }
  function showNight(l) {
    var s = summaryOf(l);
    A.openSheet(t("nightTitle"), function (body) {
      var el = A.el;
      if (!s.beers && !s.others) { body.appendChild(el("p", { class: "muted", text: t("nightNone") })); return; }
      var text = ST ? I18N.L("Min kväll på PintsNow: ", "My night on PintsNow: ") + s.bars + I18N.L(" barer, ", " bars, ") + s.skal + I18N.L(" skål.", " cheers.") : t("nightText", s);
      var cv = el("canvas", { class: "night-card", width: "1080", height: "1350", role: "img", "aria-label": text });
      body.appendChild(cv);
      try { if (window.BOLD_KROG) window.BOLD_KROG.nightLine(body); } catch (e) {}   // bold: Kvällens krog
      var row = el("div", { class: "row", style: "margin-top:10px" });
      body.appendChild(row);
      fontsReady().then(function () {
        try { drawCard(cv, s); } catch (e) {}
        var blobP = new Promise(function (res) { try { cv.toBlob(function (b) { res(b); }, "image/png"); } catch (e) { res(null); } });
        blobP.then(function (blob) {
          if (!document.body.contains(row)) return;
          var file = null;
          try { if (blob && typeof File === "function") file = new File([blob], "olnu-kvall.png", { type: "image/png" }); } catch (e) { file = null; }
          var canFiles = false;
          try { canFiles = !!(file && navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { canFiles = false; }
          if (canFiles) row.appendChild(A.btn(t("nightShare"), "btn-amber", function () { navigator.share({ files: [file], text: text, title: "PintsNow" }).catch(function () {}); }));
          else if (blob) row.appendChild(A.btn(t("nightSave"), "btn-amber", function () {
            var url = URL.createObjectURL(blob), a = document.createElement("a");
            a.href = url; a.download = "olnu-kvall.png"; document.body.appendChild(a); a.click(); a.remove();
            setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
          }));
          row.appendChild(A.btn(t("nightCopy"), "", function () { A.copyText(text); }));
        });
      });
    });
  }
  function showNightBest() {
    var l = getLog();
    if ((l.beers | 0) > 0 || (l.others | 0) > 0) { showNight(l); return; }
    var last = U.ls.getJSON(LAST_KEY, null);
    showNight(last && last.key ? last : l);
  }

  /* ---------- Annan drink / sidospår (v8, Q) ---------- */
  var OTHER_CD_KEY = "olnu.otherCd", OTHER_MS = 10 * 60 * 1000, OTHER_RING = 2 * Math.PI * 27;
  var otherTimer = null, otherBusy = false, otherBusyAt = 0, otherMissing = false;
  var KINDS = ["rom", "vin", "cider", "drink", "shot", "whisky", "grogg", "bubbel", "annat"];
  function otherLeft() { var end = +U.ls.get(OTHER_CD_KEY, "0") || 0; return Math.max(0, end - Date.now()); }
  function applyOther() {
    var wrap = $("other-wrap"); if (!wrap) return;
    var on = !!(A && A.LIVE && A.othersOn() && !otherMissing);
    wrap.hidden = !on;
    if (!on) return;
    var left = otherLeft(), b = $("btn-other"), parts = String(t("otherBtn")).split(" ");
    b.classList.toggle("cooldown", left > 0);
    b.classList.toggle("busy", otherBusy && Date.now() - otherBusyAt >= 900);   // speed1: the tap already answered; the pulse only for a slow server
    $("other-label").innerHTML = left > 0 ? '<span class="ol-t">' + esc(U.mmss(left)) + "</span>" :
      '<span class="ol-e" aria-hidden="true">' + (window.PNI && window.PNI.has && window.PNI.has("mixed") ? window.PNI.svg("mixed", "") : esc(parts[0])) + '</span><span class="ol-t">' + esc(parts.slice(1).join(" ")) + "</span>";   // lane main R1-14: the PNI glyph at once (no 🥃 until the icon pass)
    b.setAttribute("aria-label", left > 0 ? t("otherNextIn", U.mmss(left)) : t("otherAria"));
    $("ocd-ring").style.strokeDashoffset = String(OTHER_RING * (1 - Math.min(1, left / OTHER_MS)));
    if (left > 0 && !otherTimer) otherTimer = setInterval(applyOther, 1000);
    if (left <= 0 && otherTimer) { clearInterval(otherTimer); otherTimer = null; }
  }
  function pickOther() {
    if (otherBusy) return;
    var left = otherLeft();
    // fixB P-17: the 10-min wait is for alcohol only. During it the sheet still opens (water / soda work), the alcohol
    // buttons are off and say the time. Without the soft-drink server (softMissing) it is the old toast.
    if (left > 0 && softMissing) { A.toast(t("otherWait", U.mmss(left))); return; }
    // QA #19: offline is fine here; postOther() keeps the drink until we are online.
    var kinds = t("kinds") || {};
    A.openSheet(t("softTitle"), function (body) {
      if (!softMissing) body.appendChild(softRow());
      body.appendChild(A.el("p", { class: "muted", text: left > 0 ? t("otherWait", U.mmss(left)) : t("otherInfo") }));
      var grid = A.el("div", { class: "kind-grid" });
      KINDS.forEach(function (k) {
        var kk = kinds[k] || ["❓", k];
        var kb = A.el("button", { type: "button", class: "kind-btn", "data-kind": k, onclick: function () { A.closeSheet(); postOther(k); } }, [
          A.el("span", Object.assign({ class: "kb-e", "aria-hidden": "true" }, window.PNI && window.PNI.kind ? { html: window.PNI.kind(k, "pn-kind-i"), "data-a2k": k } : { text: kk[0] })), A.el("span", { class: "kb-n", text: kk[1] })
        ]);
        if (left > 0) kb.disabled = true;
        grid.appendChild(kb);
      });
      body.appendChild(grid);
    });
  }

  /* ---------- fixB P-17 (polish sweep 24 Nov): water and soda in the same sheet ----------
     "Annat" had only alcohol, so a person who drinks water between beers could not log it. Now the sheet "Annan dryck" starts
     with "Utan alkohol": Vatten and Läsk. They go to their own server table (post_soft, migration 0538: public.soft_log), never
     to beers / drink_log: they are never a drink, never in a count, a streak, a medal, a 5/10 push or the driver rule. No
     clink, no burst, no praise: one plain line with tonight's number (information only). Min kväll shows the same numbers.
     Old server (no post_soft, PGRST202): one calm line, and the row hides from then on. */
  var SOFT = ["vatten", "lask"], softMissing = false, softBusy = false;
  I.add({
    sv: { softTitle: "Annan dryck", softHead: "Utan alkohol", softNote: "Räknas aldrig som dryck. Bara du ser det.",
      softName: { vatten: "Vatten", lask: "Läsk" }, softDone: { vatten: "Vatten loggat · {n} glas ikväll", lask: "Läsk loggad · {n} ikväll" },
      softSlow: "Vänta en halv minut mellan två loggningar.", softOff: "Vatten och läsk kan inte loggas än. Det kommer snart." },
    en: { softTitle: "Other drink", softHead: "No alcohol", softNote: "Never counted as a drink. Only you see it.",
      softName: { vatten: "Water", lask: "Soda" }, softDone: { vatten: "Water logged · {n} tonight", lask: "Soda logged · {n} tonight" },
      softSlow: "Wait half a minute between two logs.", softOff: "Water and soda cannot be logged yet. Coming soon." }
  });
  // Two own icons in the PNI format (grid 24, stroke 2, currentColor), added like pnicons-more.js does: a glass with a water line, a can.
  // Added when the sheet opens (pnicons.js loads after this file).
  function softIcons() {
    var P = window.PNI; if (!P || !P._I || !P.KIND) return;
    if (!P._I["k-vatten"]) P._I["k-vatten"] = ["M6.5 4h11l-1.6 15.3a2 2 0 0 1-2 1.7h-3.8a2 2 0 0 1-2-1.7z", "M7.4 10.5c1.5.9 3.1.9 4.6 0s3.1-.9 4.6 0"];
    if (!P._I["k-lask"]) P._I["k-lask"] = ["r 7 4.5 10 16.5 2.5", "M7 8.5h10", "M7 17h10", "M10.5 2.5h3"];
    if (!P.KIND.vatten) P.KIND.vatten = "k-vatten";
    if (!P.KIND.lask) P.KIND.lask = "k-lask";
  }
  function softRow() {
    softIcons();
    var names = t("softName") || {}, wrap = A.el("div", { class: "soft-box" });
    wrap.appendChild(A.el("p", { class: "soft-h", text: t("softHead") }));
    var grid = A.el("div", { class: "kind-grid soft-grid" });
    SOFT.forEach(function (k) {
      grid.appendChild(A.el("button", { type: "button", class: "kind-btn soft-btn", "data-soft": k, onclick: function () { A.closeSheet(); postSoft(k); } }, [
        A.el("span", { class: "kb-e", "aria-hidden": "true", html: window.PNI && window.PNI.kind ? window.PNI.kind(k, "pn-kind-i") : "" }), A.el("span", { class: "kb-n", text: names[k] || k })
      ]));
    });
    wrap.appendChild(grid);
    wrap.appendChild(A.el("p", { class: "muted soft-note", text: t("softNote") }));
    return wrap;
  }
  function postSoft(kind) {
    if (softBusy || SOFT.indexOf(kind) < 0) return;
    if (navigator.onLine === false || !A.authed()) { A.toast(t("postFail"), { err: true }); return; }
    softBusy = true;
    try { window.FX.vibrate(12); } catch (e) {}
    A.rpc("post_soft", { p_kind: kind }).then(function (r) {
      softBusy = false;
      if (r.error) {
        if (U.missing(r.error)) { softMissing = true; A.toast(t("softOff"), { ms: 5000 }); return; }
        A.toast(U.errCode(r.error) === "slow_down" ? t("softSlow") : A.errMsg(r.error, t("postFail")), { err: U.errCode(r.error) !== "slow_down", ms: 5000 });
        return;
      }
      var d = A.parseData(r.data) || {}, n = Math.max(1, d.n | 0);
      A.toast(String((t("softDone") || {})[kind] || "").replace("{n}", n), { cls: "water", ms: 4000 });
    }, function () { softBusy = false; A.toast(t("postFail"), { err: true }); });
  }
  // Random line that was not shown in the last 8 picks for this drink.
  var recentDrink = {};
  function pickFresh(kind, list) {
    var r = recentDrink[kind] || (recentDrink[kind] = []), i, tries = 0;
    do { i = Math.floor(Math.random() * list.length); } while (r.indexOf(i) >= 0 && ++tries < 20);
    r.push(i); if (r.length > Math.min(8, list.length - 1)) r.shift();
    return list[i];
  }
  // QA #19: offline ANNAT → keep it (max 1, max 20 min old) and send it after the next good poll.
  var OTHERQ_KEY = "olnu.otherQueue", OTHERQ_MAX_MS = 20 * 60 * 1000;
  function otherQueued() {
    var q = U.ls.getJSON(OTHERQ_KEY, null);
    return q && q.at && q.kind && Date.now() - (+q.at) < OTHERQ_MAX_MS && isFinite(q.lat) && isFinite(q.lng) && +U.next5am(new Date(+q.at)) === +U.next5am() ? q : null;   // R-70: not over 05:00
  }
  function queueOther(kind, tapped) {   // safe on this phone at once; the place comes after, if the phone finds one
    var at = tapped > 0 ? tapped : Date.now(), res = window.OUTBOX.add({ kind: kind, noPlace: true, ghost: ghostOn(), at: at });
    if (res.ok) {
      U.ls.set(OTHER_CD_KEY, String(at + OTHER_MS)); applyOther(); window.FX.vibrate(20);
      A.getPosition().then(function (pos) { return window.PN.askWhere(pos, true); }).then(function (p) { window.OUTBOX.place(res.id, p); }).catch(function () {});
    }
    otherKept(res);
  }
  function otherKept(res) { if (res) otherSay(res.text, { ms: 7000, cls: "x8-q", action: res.undo, urgent: 1 }); else otherSayClear(); }
  // lane offline (1 Jan 2027): "Annat" waits in the one queue for drinks (js/outbox.js). What the version before kept goes there once.
  function flushOtherQueue() {
    var q = otherQueued(); if (U.ls.getJSON(OTHERQ_KEY, null)) U.ls.del(OTHERQ_KEY);
    if (q) window.OUTBOX.add({ kind: q.kind, lat: +q.lat, lng: +q.lng, at: +q.at });
  }
  // speed1 (audit speed #2, owner 14 Nov: "When you press it, it's supposed to be immediate. Any loading should be in the
  // background"): the same pattern as ÖL! (I-104). AT THE TAP: clink + buzz, the 10-min ring starts, the count goes +1
  // (MYCOUNT.early, when tonight's total is known) and one line says "Skål! Drinken räknas…". GPS + server run in the
  // background. The server stays the judge: its answer turns the SAME toast into the drink line, or takes everything back
  // (count, ring) with one calm line. A drink from the offline queue (fixedPos) is not a tap: it keeps the old order.
  I.add({ sv: { otherPending: "Skål! Drinken räknas…" }, en: { otherPending: "Cheers! Counting your drink…" } });
  var otherPend = null;
  function otherSayClear() { var p = otherPend; otherPend = null; if (p && p.parentNode) p.remove(); try { A.toastClear("other-pend"); } catch (e) {} }
  function otherSay(text, opts) {
    opts = opts || {};
    var p = otherPend; otherPend = null;
    if (p && p.parentNode && !opts.err && !opts.action) {   // the answer changes the pending line (one text pop-up per tap)
      var sp = p.querySelector("span"); if (sp) sp.textContent = text;
      p.className = "toast" + (opts.cls ? " " + opts.cls : ""); p.removeAttribute("data-id");
      p._olnuT = { opts: opts, rank: 1 };
      setTimeout(function () { p.remove(); }, opts.ms || 3800);
      return p;
    }
    if (p && p.parentNode) p.remove();
    try { A.toastClear("other-pend"); } catch (e) {}
    return A.toast(text, opts);
  }
  function drinksNow() {   // tonight's total as the app knows it (server "me" first, then my pin); null = not known
    try {
      var P = window.PN, me = P && P.s && P.s.meState, mine = !me && A.myBeer ? A.myBeer() : null;
      return me || mine ? U.drinks(me || mine) : null;
    } catch (e) { return null; }
  }
  // Store builds have no 5 / 10 / 15 card (app-beer.js drinkFx). The care part of that card stays, as the ONE quiet toast of the tap (B2b):
  // 5 = a glass of water, 10 and 15 = the way home (taxi numbers and Följ mig hem). null = no line crossed.
  var ST = !!window.OLNU_STORE;
  function storeCare(total, prev) {
    var at = [15, 10, 5].filter(function (x) { return prev < x && total >= x; })[0];
    if (!at) return null;
    if (at === 5) return { text: I18N.L("Ett glas vatten nu?", "A glass of water now?"), opts: { ms: 8000, cls: "water", action: { label: I18N.L("Logga vatten", "Log water"), fn: function () { postSoft("vatten"); } } } };
    return { text: I18N.L("Vatten, mat och någon som följer dig hem?", "Water, food and someone to walk you home?"), opts: { ms: 9000, cls: "water", action: { label: I18N.L("Ta dig hem", "Get home"), fn: function () {
      if (window.BOLD_HEM && window.BOLD_HEM.open({ via: "care" })) return;
      if (window.HEMFOLJ && window.HEMFOLJ.open) window.HEMFOLJ.open({});
    } } } };
  }
  function postOther(kind, fixedPos) {
    if (otherBusy) return;
    if (!fixedPos && window.X8.off()) { queueOther(kind); return; }
    if (!A.authed()) {   // no answer in 5 s = the drink is kept with the time of the tap
      A.toast(I.L("Ansluter… Drycken räknas strax.", "Connecting… Your drink counts in a moment."), { id: "auth" }); otherBusy = true; otherBusyAt = Date.now();
      window.X8.signWait(A.ensureAccount(), function () { otherBusy = false; postOther(kind, fixedPos); }, function (at) { otherBusy = false; queueOther(kind, at); }); return;
    }
    otherBusy = true; otherBusyAt = Date.now();
    window.FX.unlock(); window.FX.vibrate(20);
    var kinds = t("kinds") || {};
    var early = !fixedPos, cdWas = U.ls.get(OTHER_CD_KEY, "0"), state = "", counted = false;
    if (early) {
      U.ls.set(OTHER_CD_KEY, String(Date.now() + OTHER_MS));
      try { if (!ST) window.FX.sound.clink(); } catch (e) {}
      otherPend = A.toast(t("otherPending"), { id: "other-pend", ms: 18000 });
      var before = drinksNow();
      if (before != null) { try { if (window.MYCOUNT && window.MYCOUNT.early) { window.MYCOUNT.early(before + 1); counted = true; } } catch (e) {} }
      setTimeout(applyOther, 950);   // a slow server: the pulse starts now
    }
    applyOther();
    (fixedPos ? Promise.resolve(fixedPos) : A.getPosition()).then(function (pos) {
      var prm = { p_kind: kind, p_lat: pos.coords.latitude, p_lng: pos.coords.longitude, p_precise: A.prec() === "exact" };
      var wrote = window.OUTBOX.begin({ kind: kind, lat: prm.p_lat, lng: prm.p_lng, precise: prm.p_precise, ghost: ghostOn(), at: otherBusyAt });   // on paper before it goes out
      // post_other_v2 knows grogg/bubbel (0022). Old server: fall back to post_other ("annat" for the new kinds).
      return A.rpc("post_other_v2", prm).then(function (r) {
        if (r.error && U.missing(r.error)) {
          var old = { p_kind: kind === "grogg" || kind === "bubbel" ? "annat" : kind, p_lat: prm.p_lat, p_lng: prm.p_lng, p_precise: prm.p_precise };
          return A.rpc("post_other", old);
        }
        return r;
      }).then(function (r) {
        if (r.error && window.X8.isNet(r.error, r.status)) { state = "kept"; otherKept(window.OUTBOX.keep(wrote)); return; }   // no answer: it waits, nothing is lost
        window.OUTBOX.end(wrote);
        if (r.error) {
          if (U.missing(r.error)) { otherMissing = true; otherSay(t("postFail"), { err: true }); return; }
          otherSay(U.errCode(r.error) === "invalid_kind" ? t("invalidKind") : A.errMsg(r.error, t("postFail")), { err: true, ms: 6000 });
          return;
        }
        var d = A.parseData(r.data);
        if (d.accepted === false) {
          var w = Math.max(1, d.wait_seconds | 0) * 1000;
          U.ls.set(OTHER_CD_KEY, String(Date.now() + w)); state = "wait";
          otherSay(t("otherWait", U.mmss(w)));
          return;
        }
        var wait = (d.wait_seconds | 0) > 0 ? (d.wait_seconds | 0) * 1000 : OTHER_MS;
        U.ls.set(OTHER_CD_KEY, String(Date.now() + wait)); state = "ok";
        var name = (kinds[kind] || ["", kind])[1];
        // Half the time a line made for this drink (rom → pirat), else a general line with the drink's name.
        // Always a line made for this drink: 30 per drink in drink-lines.js (Swedish), else the short i18n list.
        var big = I.lang !== "en" && window.DRINK_LINES ? window.DRINK_LINES[kind] : null;
        var byKind = big && big.length ? big : (t("otherToastsKind") || {})[kind];
        var line = byKind && byKind.length ? pickFresh(kind, byKind) : pick(t("otherToasts"));
        // QA #11: {stad} = the town where the drink was posted ("stan" when unknown).
        var stadHere = "stan";
        try { var cty = window.CITIES && window.CITIES.nearest(pos.coords.latitude, pos.coords.longitude); if (cty && cty.name) stadHere = cty.name; } catch (e) {}
        if (!ST) otherSay(line.replace(/\{d\}/g, name).replace(/\{stad\}/g, stadHere), { cls: "hot" });
        if (!early && !ST) window.FX.sound.clink();   // a tap already clinked
        window.FX.vibrate([30, 40, 30]);
        var l = getLog(); l.others = Math.max((l.others | 0) + 1, d.other_count | 0); saveLog(l);
        award("side");
        // v14 (owner): all drinks count – HOT STREAK / MEDEVAC at 5 / 10 drinks, water and "ta det lugnt" too.
        // v17 server: d.drinks = total drinks tonight (beers + others) when present.
        var total = d.drinks != null && isFinite(d.drinks) ? Math.max(0, d.drinks | 0) : Math.max(0, d.beer_count | 0) + Math.max(0, d.other_count | 0);
        // speed1: the count shown at the tap is now the server's (no 2nd burst, no fall back to the old number before the next poll)
        try {
          var ms = window.PN && window.PN.s && window.PN.s.meState, mp = A.myBeer ? A.myBeer() : null;
          if (ms) ms.other_count = Math.max((ms.other_count | 0) + 1, d.other_count | 0);
          if (mp) mp.other_count = Math.max((mp.other_count | 0) + 1, d.other_count | 0);
        } catch (e) {}
        if (counted) { try { window.MYCOUNT.onBeerAccepted(d, { total: total }); } catch (e) {} }
        if (ST) { var care = storeCare(total, total - 1); otherSay(care ? care.text : name + I18N.L(" loggat", " logged"), care ? care.opts : { ms: 5000 }); }   // B2b: one plain fact, at 5 / 10 / 15 the care line
        if (A.drinkFx && total > 0) A.drinkFx(total, total - 1);
        // Friend 5/10 pushes also when an other drink crosses the level (server decides; fire-and-forget).
        if (!ghostOn() && A.PUSH_ON && A.invoke) { try { A.invoke("notify-group").then(function () {}, function () {}); } catch (e) {} }
        if (total > 0 && total % 4 === 0) toastLater(pick(t("water")), { cls: "water", ms: 7000,
          action: MED() && MED().on() ? { label: I.lang === "en" ? "💧 Done" : "💧 Druckit vatten", fn: function () { MED().waterTaken(); } } : null }, 2600);
        if (MED() && MED().noteBeer) MED().noteBeer();
        if (ghostOn()) { toastLater(t("ghostToast"), {}, 1500); A.rpc("stop_beer").then(function () { A.refresh(); }); }
        var la = isFinite(d.lat) ? +d.lat : pos.coords.latitude, ln = isFinite(d.lng) ? +d.lng : pos.coords.longitude;
        A.setLastLoc(la, ln); A.map.setView([la, ln], Math.max(A.map.getZoom(), 15));
        A.refresh();
      });
    }, function (err) { otherSayClear(); A.locError(err); }).catch(function () { otherSay(t("postFail"), { err: true }); })
      .then(function () {
        if (early) {
          // not accepted: the count goes back; no server rule either (error, no position): the ring goes back too
          if (state !== "ok") { try { if (counted && window.MYCOUNT.settle) window.MYCOUNT.settle(); } catch (e) {} }
          if (!state) { if (+cdWas > 0) U.ls.set(OTHER_CD_KEY, cdWas); else U.ls.del(OTHER_CD_KEY); }
          if (otherPend) otherSayClear();
        }
        otherBusy = false; applyOther(); A.updateCounts();
      });
  }

  /* ---------- Public hooks ---------- */
  window.EXTRAS = {
    ghostOn: ghostOn, award: award, showBadges: showBadges, showBadgesLegacy: showBadgesLegacy, showNight: showNightBest, taxiHTML: taxiHTML, storeCare: storeCare, postSoft: postSoft,   // postSoft: sweepC2, the "glass of water" on the 5/10/15 care card
    otherTonight: function () { try { return getLog().others | 0; } catch (e) { return 0; } },

    init: function (api) {
      A = api;
      if (MED()) MED().init(api);
      getLog();   // roll over to a new night if needed (keeps last night for the summary)
      $("btn-other").addEventListener("click", pickOther);
      var tb = $("btn-taxi"); if (tb) tb.addEventListener("click", function () { try { if (window.FX && FX.haptic) FX.haptic(10); } catch (e) {} showTaxi(); });
      $("ocd-ring").style.strokeDasharray = String(OTHER_RING);
      document.addEventListener("visibilitychange", function () { if (!document.hidden) applyOther(); });
    },
    applyText: function () { applyOther(); },
    onOthersState: function () { applyOther(); },
    onBeerAccepted: function (d, o) {
      o = o || {};
      var n = d.beer_count | 0, l = getLog();
      l.beers = Math.max(l.beers | 0, n); l.best = Math.max(l.best | 0, n);
      var bar = o.precise && isFinite(d.lat) && isFinite(d.lng) ? window.BARS.nearest(+d.lat, +d.lng) : null;
      if (bar && l.bars.indexOf(bar.id) < 0) l.bars.push(bar.id);
      saveLog(l);
      var nights = addNight(l.key);
      // A light "bränsle" (fuel) line every 4th drink, never a warning (owner 2026-10-18). Badge toasts queue after it.
      var tot = o.total != null ? o.total | 0 : n;   // v14: all drinks count
      if (tot > 0 && tot % 4 === 0) toastLater(pick(t("water")), { cls: "water", ms: 7000,
        action: MED() && MED().on() ? { label: I.lang === "en" ? "💧 Done" : "💧 Druckit vatten", fn: function () { MED().waterTaken(); } } : null }, 2600);
      if (MED()) MED().onBeerAccepted(d, o);
      award("first");
      if (bar) {
        var ever = U.ls.getJSON(BARS_KEY, []); if (!Array.isArray(ever)) ever = [];
        if (ever.indexOf(bar.id) < 0) { ever.push(bar.id); U.ls.setJSON(BARS_KEY, ever.slice(-500)); award("newbar"); }
      }
      if (l.bars.length >= 3) award("barhop");
      var h = U.hourSthlm();
      if (h >= 5 && h < 18) award("early");
      if (h >= 2 && h < 5) award("owl");
      // SAFE: no badge for 5 / 10 drinks any more.
      if (nights >= 3) award("week");
      if (o.ghost) { award("ghost"); toastLater(t("ghostToast"), {}, 1200); }
      A.updateCounts();
    },
    onAuthed: function () { if (MED()) MED().onAuthed(); },
    onPoll: function (beers) {
      setTimeout(flushOtherQueue, 900);   // QA #19: an offline drink goes now
      if (MED()) MED().onPoll();
      var mine = A.myBeer(); if (!mine) return;
      var l = getLog(), sk = Math.max(0, mine.skal_count | 0);
      l.skal = Math.max(l.skal | 0, sk);
      l.beers = Math.max(l.beers | 0, mine.beer_count | 0); l.best = Math.max(l.best | 0, mine.beer_count | 0);
      l.others = Math.max(l.others | 0, mine.other_count | 0);
      saveLog(l);
      if (sk >= 10) award("skalking");
    },
    onStopped: function (kind) {
      if (MED()) MED().onStopped(kind);
      if (kind !== "home") return;
      var l = getLog(), night = A.myNight(), n = Math.max(l.beers | 0, night ? night.count | 0 : 0);
      if (n < 1) return;
      var h = U.hourSthlm();
      if (h >= 5 || h < 1) award("home01");
      award("survivor");   // SAFE: "Hem säkert" – any night, not after 10
    },
    // Next open after 05:00: show last night's card once.
    onReadyShow: function () {
      if (!A.LIVE || A.sheetOpen()) return "";
      getLog();
      var last = U.ls.getJSON(LAST_KEY, null);
      if (!last || last.shown || !((last.beers | 0) > 0 || (last.others | 0) > 0)) return "";
      // fixJ T-06 (A2 rule: no drink numbers in the morning): the new report decides first; the old card only on an old server
      var A2 = window.AFTER2;
      if (A2 && A2.off && !A2.off() && A2.morning) {
        A2.morning().then(function () {
          if (!A2.off() || A.sheetOpen()) return;   // report on (or no answer yet) → never the old card; next open asks again
          var l2 = U.ls.getJSON(LAST_KEY, null); if (!l2 || l2.shown) return;
          l2.shown = true; U.ls.setJSON(LAST_KEY, l2); showNight(l2);
        }, function () {});
        return "";
      }
      last.shown = true; U.ls.setJSON(LAST_KEY, last);
      showNight(last);
      return "1";
    },
    hudChipsHTML: function (ctx) {
      var h = "";
      if (!(window.SOCIAL && window.SOCIAL.hasTitle && window.SOCIAL.hasTitle())) {
        h += '<button type="button" class="hx-chip hx-badges" data-hx="badges" aria-label="' + esc(t("badgesBtn")) + '">🎖️</button>';
      }
      if (ghostOn()) h += '<span class="hx-chip hx-ghost" role="img" aria-label="' + esc(t("ghostHud")) + '" title="' + esc(t("ghostHud")) + '">👻</span>';
      h += '<button type="button" class="hx-chip hx-taxi" data-hx="taxi">' + esc(t("taxi")) + "</button>";
      return h;
    },
    hudClick: function (action) {
      if (action === "badges") showBadges();
      else if (action === "taxi") {   // r-clean: with "Hem nu?" on (bold_hemlage) the chip opens that screen (one door home)
        var B = window.BOLD, H = window.BOLD_HEM;
        if (!(B && B.on && B.on("bold_hemlage") && H && H.open({ via: "chip" }))) showTaxi();
      }
    },
    medevacExtraHTML: function () { return taxiHTML("to-taxi"); },
    stopSheet: function (body) {
      var night = A.myNight(), mine = A.myBeer(), n = mine ? mine.beer_count | 0 : night ? night.count | 0 : 0;
      if (n >= 5) taxiBlock(body);
      if (window.SOCIAL && window.SOCIAL.sosBlock) {
        var box = A.el("div", { class: "sos-wrap" });
        window.SOCIAL.sosBlock(box);
        if (box.children.length) { body.appendChild(A.el("h3", { text: t("safety") })); body.appendChild(box); }
      }
    },
    profileSheet: function (body) {   // 👤 Profil (was settingsSheet)
      if (!A.LIVE) return;
      var el = A.el;
      var inSet = !!(window.PNVIS && window.PNVIS.settingsRows);   // lane main S2: Spökläge + SOS live in Inställningar (pnvis.js) → Profil shows only the profile
      body.appendChild(el("h3", { text: t("social") }));
      if (!inSet) {
      var sw = el("button", { type: "button", class: "switch", role: "switch", "aria-checked": String(ghostOn()), "aria-label": t("ghostMode") });
      sw.addEventListener("click", function () {
        var on = sw.getAttribute("aria-checked") !== "true";
        U.ls.set(GHOST_KEY, on ? "1" : "0"); sw.setAttribute("aria-checked", String(on)); A.updateCounts();
        if (on && A.rpc && A.LIVE) { try { A.rpc("stop_beer").then(function () { A.refresh(); }); A.rpc("check_out"); } catch (e) {} }   // sec X3 H-2
      });
      body.appendChild(el("div", { class: "toggle-row" }, [el("span", { text: t("ghostMode") }), sw]));
      body.appendChild(el("p", { class: "muted", style: "margin-top:0", text: t("ghostModeInfo") }));
      }
      var st = window.SOCIAL && window.SOCIAL.stats && window.SOCIAL.stats();
      if (st) body.appendChild(el("p", { class: "muted", text: t("titleHud", st.title, st.total) + " — " + window.SOCIAL.titleProgress() }));
      body.appendChild(el("div", { class: "row", style: "margin-top:8px" }, [
        A.btn(t("badgesBtn"), "btn-small", showBadges), A.btn(t("nightBtn"), "btn-small", showNightBest)
      ]));
      if (!inSet && window.SOCIAL && window.SOCIAL.sosBlock) {
        var box = el("div", { style: "margin-top:12px" });
        window.SOCIAL.sosBlock(box);
        if (box.children.length) { body.appendChild(el("h3", { text: t("safety") })); body.appendChild(box); }
      }
    }
  };
})();
