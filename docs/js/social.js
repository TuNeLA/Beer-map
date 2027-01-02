/* Öl Nu v9 — social features on the server (CONTRACT "v7 SOCIAL" + v8 group_status):
   titles, kings of the bar, league, group chat, group status, "Kom hit!", reactions, ghost pins, SOS,
   plus bar crowd labels and bar info in the popup.
   Every RPC may be missing on an older database: that feature then hides quietly. Never breaks the map. */
(function () {
  "use strict";
  var U = window.U, I = window.I18N, t = I.t;
  var A = null;              // app api (set in init)
  var v7 = null;             // null = not known yet, true = social RPCs exist, false = old database
  var off = {};              // rpc name -> true when it is missing
  var esc = U.esc;
  // 0029 keep-history switch + older messages (own strings; I18N fallback to Swedish).
  var KS = {
    sv: { keepLabel: "Spara chatten efter kl 05", keepInfo: "Meddelanden, bilder och röstskål ligger kvar för alltid i gruppen.",
      keepNote: "💾 Sparas i gruppen.", keepAdmin: "Bara den som skapade gruppen kan ändra det.",
      keepOnToasts: ["💾 Sparat för evigheten! Nu ä varje dumhet historia.", "💾 Arkivet ä öppet. Ölguden för protokoll från och med nu.",
        "💾 Chatten sparas. Tänk på barnbarnen när du skriver.", "💾 Klart! Inget försvinner kl 05 längre – int' ens det du ångrar."],
      keepOffToasts: ["🧹 Okej, kl 05 städar vi som förr. Det som sägs i natt stannar i natt.", "🧹 Chatten försvinner kl 05 igen. Bevisen ä snart borta.",
        "🧹 Tillbaka till engångschatt. Ölguden glömmer allt i gryningen."],
      older: "⬆️ Visa äldre", olderNone: "Inga äldre meddelanden." },
    en: { keepLabel: "Keep the chat after 05:00", keepInfo: "Messages, photos and voice cheers stay in the group forever.",
      keepNote: "💾 Kept in the group.", keepAdmin: "Only the group's creator can change this.",
      keepOnToasts: ["💾 Saved for eternity!"], keepOffToasts: ["🧹 The chat vanishes at 05:00 again."],
      older: "⬆️ Show older", olderNone: "No older messages." }
  };
  function KT(k) { var o = KS[I.lang === "en" ? "en" : "sv"]; return o[k] != null ? o[k] : KS.sv[k]; }

  function call(name, params) {
    if (!A || !A.LIVE || off[name]) return Promise.resolve({ data: null, error: { message: "off" }, off: true });
    return A.rpc(name, params).then(function (r) {
      if (r.error && U.missing(r.error)) { off[name] = true; r.off = true; onMissing(name); }
      return r;
    });
  }
  function onMissing(name) {
    if (name === "my_stats") { v7 = false; A.updateCounts(); applyGhost(); }
    if (name === "ghost_points") applyGhost();
  }
  function codeOf(err) { return U.errCode(err); }

  /* ---------- Titles (v26, 42 steps by MERITER; same ladder as SQL olnu_titles() in 0036/0345 and notify-group TITLES).
     tx01: new names and rebalanced thresholds (0345). The own title comes from this ladder when meriter is known (see applyStats). ---------- */
  var TITLES = [[0, "Rekryt Lättöl"], [4, "Värnpliktig Veteöl"], [8, "Menig Mellanöl"], [13, "Vicekorpral Kapsyl"],
    [19, "Korpral Kranöl"], [26, "Skumsergeant"], [34, "Översergeant Sejdel"], [43, "Stabssergeant Sixpack"],
    [53, "Fanjunkare Flaskhals"], [65, "Förvaltare Folköl"], [79, "Fänrik Fatöl"], [95, "Löjtnant Lager"],
    [115, "Premiärlöjtnant Pilsner"], [135, "Kapten Kagge"], [155, "Stabskapten Stout"], [180, "Major Mikrobryggeri"],
    [210, "Överstelöjtnant Ölback"], [245, "Överste Stor Stark"], [280, "Brigadgeneral Burköl"], [320, "Generalmajor Mörköl"],
    [365, "Generallöjtnant IPA"], [410, "General Guldbärs"], [465, "Överbefälhavare Öl"], [520, "Fältmarskalk Humle"],
    [585, "Riksmarskalk Malt"], [655, "Generalissimus Ale"], [725, "Ärkegeneral Ölhall"], [805, "Supergeneral Pint"],
    [895, "Krigsherre Porter"], [985, "Kommendant Julöl"], [1085, "Imperator Påsköl"], [1190, "Stormarskalk Ölstop"],
    [1300, "Kejsargeneral Ölmage"], [1420, "Fältherre Öltält"], [1545, "General Oktoberfest"], [1680, "Supermarskalk Pubrunda"],
    [1820, "Överkommendant Ölglas"], [1970, "Ärkemarskalk Ölbricka"], [2130, "Krigsgud Hembrygd"], [2295, "Ölgudens Överste"],
    [2470, "Ölgudens Livgarde"], [2650, "Ölguden"]];
  function titleFor(total) {
    total = Math.max(0, total | 0);
    var i = 0; while (i + 1 < TITLES.length && total >= TITLES[i + 1][0]) i++;
    var nx = TITLES[i + 1] || null;
    return { title: TITLES[i][1], next: nx ? nx[1] : null, nextAt: nx ? nx[0] : null };
  }

  var stats = null, statsAt = 0, statsDone = null;
  var statsReady = new Promise(function (r) { statsDone = r; });
  var TITLE_KEY = "olnu.title", TOTAL_KEY = "olnu.titleTotal", LADDER_KEY = "olnu.ladder", MER_KEY = "olnu.titleMer";
  var LADDER = "15";   // tx01: new rank names + thresholds = a new ladder version (one quiet "new ranks" toast, no false
                       // BEFORDRAN). Every new threshold <= the old one, so a rank can only stay or go up. 13 = 0036
  function loadStats() {
    if (!A || !A.authed() || off.my_stats) { if (statsDone) statsDone(); return Promise.resolve(); }
    statsAt = Date.now();
    return call("my_stats").then(function (r) {
      if (r.error) return;   // missing → v7=false (onMissing); network error → try again later
      applyStats(A.parseData(r.data));
    }).then(function () { if (statsDone) { statsDone(); statsDone = null; } });
  }
  // v13: poll_v2 "me" carries the my_stats fields, so no extra call is needed.
  // v26: the rank comes from MERITER (d.meriter, title/next_* by meriter on the server). An old server
  // without meriter keeps the old behaviour (title from the server, rank by lifetime drinks).
  function applyStats(d) {
    {
      v7 = true;
      var total = Math.max(0, d.total | 0), hasM = d.meriter != null;
      var rv = hasM ? Math.max(0, d.meriter | 0) : total, tf = titleFor(rv);
      stats = { total: total, week: d.week | 0, meriter: hasM ? rv : (stats && stats.meriter != null ? stats.meriter : null),
        // tx01: with meriter the client ladder names the rank (same thresholds as the server; the names may differ
        // for a while on release day: the server file 0345 is owner-run).
        title: hasM ? tf.title : d.title || tf.title,
        next: hasM ? tf.next : d.next_title !== undefined ? d.next_title : tf.next, nextAt: hasM ? tf.nextAt : d.next_at !== undefined ? d.next_at : tf.nextAt,
        tonight: d.tonight_meriter != null ? d.tonight_meriter | 0 : (stats ? stats.tonight | 0 : 0) };
      if (!hasM && stats.meriter != null) {   // keep the meriter rank when a reply without meriter comes in
        var tm = titleFor(stats.meriter); stats.title = tm.title; stats.next = tm.next; stats.nextAt = tm.nextAt;
      }
      rankCheck(hasM || stats.meriter != null);
    }
  }
  // MERITER (js/meriter.js) hands over my_meriter answers: same rank check, no extra call.
  function applyMeriter(d) {
    if (!d || d.meriter == null) return;
    var m = Math.max(0, d.meriter | 0), tf = titleFor(m);
    if (!stats) stats = { total: 0, week: 0 };
    stats.meriter = m; stats.title = tf.title;   // tx01: client ladder (see applyStats)
    stats.next = tf.next; stats.nextAt = tf.nextAt;
    if (d.tonight != null) stats.tonight = d.tonight | 0;
    rankCheck(true);
  }
  function rankCheck(merOn) {
    var rv = stats.meriter != null ? stats.meriter : stats.total;
    var before = U.ls.get(TITLE_KEY, ""), beforeV = U.ls.get(merOn ? MER_KEY : TOTAL_KEY, "");
    var ladderNew = merOn ? U.ls.get(LADDER_KEY, "") !== LADDER : U.ls.get(LADDER_KEY, "") !== "12" && U.ls.get(LADDER_KEY, "") !== LADDER;
    U.ls.set(TITLE_KEY, stats.title); U.ls.set(TOTAL_KEY, String(stats.total));
    if (merOn) { U.ls.set(MER_KEY, String(rv)); U.ls.set(LADDER_KEY, LADDER); }
    else if (U.ls.get(LADDER_KEY, "") !== LADDER) U.ls.set(LADDER_KEY, "12");
    A.updateCounts();
    // A real promotion = more meriter than last time AND a new title. A title that changed only because
    // the ladder changed (this update: ranks by meriter) gets one quiet "new ranks" toast instead.
    var grew = beforeV !== "" && rv > (+beforeV || 0);
    if (!before || before === stats.title) return;
    if (!ladderNew && grew) promoted(stats.title, before, rv);
    else if (ladderNew) A.toast(t("ladderNew", stats.title), { cls: "promo", ms: 6500 });
  }
  function promoted(title, oldTitle, total) {
    try { if (window.HOMETOWN && window.HOMETOWN.afterLevelUp) window.HOMETOWN.afterLevelUp(); } catch (e) {}   // v25: one gentle 📍 prompt
    if (window.MEDALS && window.MEDALS.levelUp) {
      window.MEDALS.levelUp(oldTitle, title, total);
      setTimeout(function () { window.FX.splash(document.querySelector(".hx-title")); }, 2700);
      return;
    }
    A.toast(t("promoted", title), { cls: "promo", ms: 6500 });
    window.FX.unlock(); window.FX.sound.hot(); window.FX.vibrate([60, 40, 60, 40, 140]);
    setTimeout(function () { window.FX.splash(document.querySelector(".hx-title")); }, 50);
  }
  function titleProgress() {
    if (!stats) return "";
    if (stats.meriter != null) {
      return stats.next && stats.nextAt ? (I.lang === "en" ? Math.max(0, stats.nextAt - stats.meriter) + " merits to " + stats.next
        : (U.n1 ? U.n1 : String)(Math.max(0, stats.nextAt - stats.meriter) + " meriter till " + stats.next)) : t("titleMax");   // fixJ T-22 ask: "1 merit"
    }
    return stats.next && stats.nextAt ? t("titleNext", Math.max(0, stats.nextAt - stats.total), stats.next) : t("titleMax");
  }

  // Friends' lifetime totals (beer id -> total). Strangers are never returned by the server.
  var totals = {}, totalsAt = 0, totalsIds = "";
  var mers = {};             // v26: pin id -> meriter (me / group-mates; poll_v2 pins[].meriter)
  // Rank value of a pin: meriter when the server sends it, else lifetime drinks (old server).
  function rankVal(id) { return mers[id] != null ? mers[id] : totals[id]; }
  var pollData = false;   // true while poll_v2 delivers stats, reactions and totals
  function loadTotals(force) {
    if (pollData) return;
    if (v7 !== true || off.friend_totals) return;
    var ids = A.beers().filter(function (b) { return b.friend_name; }).map(function (b) { return b.id; }).sort().join(",");
    if (!force && ids === totalsIds && Date.now() - totalsAt < 120000) return;
    totalsIds = ids; totalsAt = Date.now();
    call("friend_totals").then(function (r) {
      if (r.error) return;
      var m = {};
      (r.data || []).forEach(function (x) { if (x && x.beer_id != null) m[x.beer_id] = Math.max(0, x.total | 0); });
      totals = m;
    });
  }
  function titlesByBeer() {
    var out = {};
    A.beers().forEach(function (b) { if (b.friend_name && rankVal(b.id) != null) out[b.id] = titleFor(rankVal(b.id)).title; });
    return out;
  }

  /* ---------- Bar crowd label + bar info (A, G) ---------- */
  function crowdLevel(n) { return n >= 8 ? 3 : n >= 3 ? 2 : n >= 1 ? 1 : 0; }
  function safeUrl(s) {
    s = String(s || "").trim().split(/[;\s]/)[0];
    if (!s) return null;
    if (!/^https?:\/\//i.test(s)) { if (/^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(s)) s = "https://" + s; else return null; }
    try { var u = new URL(s); return u.protocol === "http:" || u.protocol === "https:" ? u.href : null; } catch (e) { return null; }
  }
  function safeTel(s) {
    var text = String(s || "").split(";")[0].trim().slice(0, 30);
    var href = text.replace(/[^\d+]/g, "");
    return href.length >= 5 ? { text: text, href: href } : null;
  }
  function barInfoHTML(bar) {
    var h = "", oh = bar.opening_hours || bar.hours;
    if (oh) h += '<div class="pp-info">🕒 ' + esc(t("barOpen")) + ": " + esc(String(oh).slice(0, 120)) + "</div>";
    var web = safeUrl(bar.website), tel = safeTel(bar.phone);
    if (web || tel) {
      h += '<div class="pp-links">' +
        (web ? '<a href="' + esc(web) + '" target="_blank" rel="noopener noreferrer">🌐 ' + esc(t("barWeb")) + "</a>" : "") +
        (tel ? '<a href="tel:' + esc(tel.href) + '">☎ ' + esc(tel.text) + "</a>" : "") + "</div>";
    }
    return h;
  }

  /* ---------- Kung av baren (H) ---------- */
  var kings = {}, kingsKnown = {}, kingsAt = 0, kingsTimer = null;
  var KING_KEY = "olnu.kingOf", KINGS_MS = 60000;
  function viewBarIds() {
    var m = A.map, z = m.getZoom(); if (z < 11) return [];
    var bnd = m.getBounds().pad(0.1), ids = {};
    if (z >= 13) window.BARS.inBounds(bnd, 500).forEach(function (b) { ids[b.id] = 1; });
    var per = window.BARS.assign(A.beers()).perBar;
    Object.keys(per).forEach(function (id) { var b = per[id].bar; if (bnd.contains([b.lat, b.lng])) ids[id] = 1; });
    return Object.keys(ids).slice(0, 500);
  }
  function loadKings() {
    if (window.SAFETY) return;   // SAFE: no "Kung av baren" (people ranked by drinks)
    if (window.BOLD && window.BOLD.on("bold_krog")) { if (Object.keys(kings).length || Object.keys(kingsKnown).length) { kings = {}; kingsKnown = {}; A.render(); } return; }   // bold: Kvällens krog replaces the weekly crown
    if (v7 !== true || off.bar_kings) return;
    var wait = KINGS_MS - (Date.now() - kingsAt);
    if (wait > 0) { if (!kingsTimer) kingsTimer = setTimeout(function () { kingsTimer = null; loadKings(); }, wait); return; }
    var ids = viewBarIds(); if (!ids.length) return;
    kingsAt = Date.now();
    call("bar_kings", { p_bar_ids: ids }).then(function (r) {
      if (r.error) return;
      var got = {}, changed = false;
      (r.data || []).forEach(function (row) { if (row && row.bar_id != null) got[String(row.bar_id)] = row; });
      ids.forEach(function (id) {
        var nv = got[id] || null, ov = kings[id] || null;
        if (JSON.stringify(nv) !== JSON.stringify(ov)) changed = true;
        if (nv) kings[id] = nv; else delete kings[id];
        kingsKnown[id] = 1;
      });
      checkMyKing(ids);
      if (changed) A.render();
    });
  }
  function checkMyKing(ids) {
    var mine = U.ls.getJSON(KING_KEY, {}) || {}, dirty = false;
    ids.forEach(function (id) {
      var k = kings[id];
      if (k && k.is_me && !mine[id]) {
        mine[id] = Date.now(); dirty = true;
        var bar = window.BARS.byId(id), name = (bar && bar.name) || t("unnamedBar");
        A.toast(t("kingYou", name), { cls: "promo", ms: 6000 });
        window.FX.sound.found(); window.FX.vibrate([40, 40, 80]);
        if (window.EXTRAS && window.EXTRAS.award) window.EXTRAS.award("king");
      } else if ((!k || !k.is_me) && mine[id]) { delete mine[id]; dirty = true; }
    });
    if (dirty) U.ls.setJSON(KING_KEY, mine);
  }
  function kingLineHTML(bar) {
    if (v7 !== true || off.bar_kings) return "";
    var k = kings[bar.id];
    if (k) return '<div class="pp-king">' + esc(t("kingLine", k.is_me ? t("you") : k.king_name || t("kingSecret"), k.king_n | 0)) + "</div>";
    return kingsKnown[bar.id] ? '<div class="pp-king none">' + esc(t("kingNone")) + "</div>" : "";
  }

  /* ---------- Reaktioner (L) ---------- */
  var RX = ["🔥", "😂", "💀", "💪"], rx = {};
  function loadRx() {
    if (pollData) return;
    if (v7 !== true || off.beer_reactions) return;
    call("beer_reactions").then(function (r) {
      if (r.error) return;
      var m = {};
      (r.data || []).forEach(function (x) {
        if (!x || RX.indexOf(x.emoji) < 0) return;
        var o = m[x.beer_id] || (m[x.beer_id] = {});
        o[x.emoji] = { n: Math.max(0, x.n | 0), mine: !!x.mine };
      });
      rx = m; updateOpenRx();
    });
  }
  function topRx(id) {
    var o = rx[id] || {}, best = null;
    RX.forEach(function (e) { if (o[e] && o[e].n > 0 && (!best || o[e].n > best.n)) best = { e: e, n: o[e].n }; });
    return best;
  }
  function rxInner(b) {
    var o = rx[b.id] || {}, top = topRx(b.id), h = "";
    if (b.is_mine) {
      var parts = RX.filter(function (e) { return o[e] && o[e].n > 0; }).map(function (e) { return e + " " + o[e].n; });
      return parts.length ? '<div class="pp-rx-got">' + esc(t("rxGot")) + esc(parts.join(" · ")) + "</div>" : "";
    }
    h += '<div class="rx-row">' + RX.map(function (e) {
      var x = o[e] || { n: 0, mine: false };
      return '<button type="button" class="rx-btn' + (x.mine ? " on" : "") + '" data-e="' + esc(e) + '" aria-pressed="' + x.mine + '" aria-label="' + esc(t("rxAria", e)) + '">' +
        '<span class="rx-e" aria-hidden="true">' + e + '</span><span class="rx-n">' + (x.n > 0 ? x.n : "") + "</span></button>";   // polish3 I-86: real emoji, centred
    }).join("") + "</div>";
    if (top) h += '<div class="rx-top">' + esc(t("rxTop", top.e, top.n)) + "</div>";
    return h;
  }
  function rxHTML(b) {
    if (v7 !== true || off.beer_reactions) return "";
    return '<div class="rx-wrap" data-rx="' + esc(String(b.id)) + '">' + rxInner(b) + "</div>";
  }
  function beerById(id) { var l = A.beers(); for (var i = 0; i < l.length; i++) if (String(l[i].id) === String(id)) return l[i]; return null; }
  function updateOpenRx() {
    document.querySelectorAll(".rx-wrap[data-rx]").forEach(function (w) {
      var b = beerById(w.getAttribute("data-rx"));
      if (b) w.innerHTML = rxInner(b);
    });
  }
  function doReact(button) {
    var w = button.closest(".rx-wrap"); if (!w) return;
    var id = w.getAttribute("data-rx"), e = button.getAttribute("data-e"), b = beerById(id);
    if (!b || button.disabled || off.react) return;
    button.disabled = true;
    window.FX.unlock();
    var go = pollData && !off.react_v2 ? call("react_v2", { p_pin: String(b.id), p_emoji: e }).then(function (r) {
      if (r.error && r.off) return call("react", { p_beer_id: b.id, p_emoji: e });
      if (r.error && codeOf(r.error) === "beer_not_found") return Promise.resolve(A.refresh(true)).then(function () { return r; });
      return r;
    }) : call("react", { p_beer_id: b.id, p_emoji: e });
    go.then(function (r) {
      button.disabled = false;
      if (r.error) {
        var c = codeOf(r.error);
        A.toast(c === "own_beer" ? t("skalOwn") : c === "beer_not_found" ? t("skalGone") : t("rxFail"), { err: true });
        if (c === "beer_not_found") A.refresh();
        return;
      }
      var d = A.parseData(r.data), counts = d.counts || {}, mine = Array.isArray(d.mine) ? d.mine : [];
      var o = {};
      RX.forEach(function (x) { var n = Math.max(0, counts[x] | 0); if (n || mine.indexOf(x) >= 0) o[x] = { n: n, mine: mine.indexOf(x) >= 0 }; });
      rx[b.id] = o;
      updateOpenRx();
      if (mine.indexOf(e) >= 0) { window.FX.vibrate(15); window.FX.sound.ok(); }
    });
  }

  /* ---------- Spökpins: last week's beers as faint grey dots (M) ---------- */
  var ghostLayer = null, ghostRenderer = null, ghostPts = null, ghostAt = 0, ghostUser = null;
  function ghostAuto() {
    var c = A.center(), near = 0;
    A.beerOnly().forEach(function (b) { if (U.haversine(c.lat, c.lng, b.lat, b.lng) <= 5000) near++; });
    return near < 3;
  }
  function ghostShown() { return ghostUser != null ? ghostUser : ghostAuto(); }
  function loadGhosts() {
    if (v7 !== true || off.ghost_points) return;
    if (ghostPts && Date.now() - ghostAt < 10 * 60000) return;
    ghostAt = Date.now();
    var two = !off.ghost_points2;   // ☁️ 0151: with age (fade over 3 days); old server → ghost_points
    call(two ? "ghost_points2" : "ghost_points").then(function (r) {
      if (two && (r.off || (!r.error && Array.isArray(r.data) && !r.data.length))) { off.ghost_points2 = true; ghostAt = 0; loadGhosts(); return; }   // missing or empty → plain ghost_points once
      if (r.error) { applyGhost(); return; }
      ghostPts = (r.data || []).filter(function (p) { return p && isFinite(p.lat) && isFinite(p.lng) && p.w > 0; }).slice(0, 3000);
      drawGhosts(); applyGhost();
    });
  }
  function drawGhosts() {
    if (!ghostLayer) return;
    if (ghostLayer.setPoints) { ghostLayer.setPoints(ghostPts || []); return; }   // ☁️ clouds.js
    ghostLayer.clearLayers();
    (ghostPts || []).forEach(function (p) {
      L.circleMarker([+p.lat, +p.lng], { renderer: ghostRenderer, pane: "ghosts", radius: Math.min(15, 4 + Math.sqrt(+p.w) * 2.4),
        color: "#c8ced9", weight: 1, opacity: 0.4, dashArray: "2 3", fillColor: "#c8ced9", fillOpacity: 0.12, interactive: false }).addTo(ghostLayer);
    });
  }
  function applyGhost() {
    if (!A) return;
    var b = document.getElementById("btn-ghostpins");
    var avail = !!(A.LIVE && v7 === true && !off.ghost_points && ghostPts && ghostPts.length);
    b.hidden = !avail;
    document.body.classList.toggle("ghost-chip-on", avail);
    if (!avail) { if (ghostLayer && A.map.hasLayer(ghostLayer)) A.map.removeLayer(ghostLayer); return; }
    var on = ghostShown();
    b.textContent = t("ghostPins");
    b.setAttribute("aria-pressed", String(on));
    b.setAttribute("aria-label", t("ghostPinsAria"));
    b.title = t("ghostPinsAria");
    if (on && !A.map.hasLayer(ghostLayer)) ghostLayer.addTo(A.map);
    if (!on && A.map.hasLayer(ghostLayer)) A.map.removeLayer(ghostLayer);
  }

  /* ---------- League (I) ---------- */
  function drawLeague(list, note) {
    var el = A.el;
    list.appendChild(el("li", { class: "muted top-empty", text: "…" }));
    call("group_league").then(function (r) {
      if (!document.body.contains(list)) return;
      list.innerHTML = "";
      if (r.error) { list.appendChild(el("li", { class: "muted top-empty", text: t("fail") })); return; }
      var rows = (r.data || []).slice().sort(function (a, b) { return (a.rank | 0) - (b.rank | 0); });
      note.textContent = t("leagueNote");
      if (!rows.length) { list.appendChild(el("li", { class: "muted top-empty", text: t("leagueEmpty") })); return; }
      rows.forEach(function (g) {
        var rank = g.rank | 0;
        list.appendChild(el("li", {}, [el("div", { class: "top-row league-row" + (g.is_mine ? " mine" : "") }, [
          el("span", { class: "top-rank", text: String(rank).padStart(2, "0") }),
          el("span", { class: "top-main" }, [
            el("span", { class: "top-name", text: g.name || t("leagueGroup", rank) }),
            el("span", { class: "top-sub", text: (g.is_mine ? t("leagueMine") + " · " : "") + t("leagueSub", g.members | 0) })
          ]),
          el("span", { class: "top-n", text: (g.total | 0) + " 🍺" })
        ])]));
      });
    });
  }

  /* ---------- Group chat (J) ---------- */
  // Bright colours that read well on the dark chat background. Gold is kept for "me".
  var CHAT_COLORS = ["#4ade80", "#60a5fa", "#f472b6", "#a78bfa", "#22d3ee", "#fb923c", "#f87171", "#a3e635", "#34d399", "#c084fc", "#38bdf8", "#e879f9"];
  // Colours are unique inside one chat (up to 12 people): start at the name's hash, skip colours in use.
  var chatColAssigned = {}, chatColUsed = {};
  function chatColor(name) {
    var key = String(name).toLowerCase();
    if (chatColAssigned[key]) return chatColAssigned[key];
    var h = 0;
    for (var i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
    var n = CHAT_COLORS.length, ix = Math.abs(h) % n;
    for (var k = 0; k < n && chatColUsed[CHAT_COLORS[ix]]; k++) ix = (ix + 1) % n;
    chatColUsed[CHAT_COLORS[ix]] = 1;
    return (chatColAssigned[key] = CHAT_COLORS[ix]);
  }
  /* ---------- 🎵 Spotify Jam (hemmafest) ----------
     Spotify has no public API to start a Jam, so the host starts it in Spotify, copies the invite link
     and shares it here. The app posts it in the group chat; the chat shows a big "Gå med i Jam" button. */
  function jamLink(text) {
    var m = String(text || "").match(/https:\/\/(?:open\.spotify\.com|spotify\.link|spotify\.app\.link)\/[^\s"'<>]+/i);
    return m ? m[0] : null;
  }
  function hostJam(g) {
    var el = A.el, jamBusy = false;   // left T-05b: one post only
    A.openSheet(t("jamTitle"), function (body) {
      body.appendChild(el("ol", { class: "jam-steps" }, (t("jamSteps") || []).map(function (x) { return el("li", { text: x }); })));
      body.appendChild(el("div", { class: "row", style: "margin:8px 0" }, [el("a", { class: "btn btn-block jam-btn", href: "https://open.spotify.com/", target: "_blank", rel: "noopener noreferrer", text: t("jamOpen") })]));
      var inp = el("input", { class: "inp", maxlength: "120", placeholder: "https://spotify.link/…", "aria-label": t("jamPaste"), autocomplete: "off" });
      var paste = A.btn(t("jamPaste"), "btn-small", function () {
        try { navigator.clipboard.readText().then(function (x) { if (jamLink(x)) inp.value = jamLink(x); else A.toast(t("jamBad"), { err: true }); }, function () {}); } catch (e) {}
      });
      body.appendChild(el("div", { style: "display:flex;gap:8px" }, [inp, paste]));
      body.appendChild(el("div", { class: "row", style: "margin-top:10px" }, [A.btn(t("jamShare"), "btn-amber btn-block", function () {
        var link = jamLink(inp.value);
        if (!link) { A.toast(t("jamBad"), { err: true }); return; }
        var text = t("jamMsg", link);
        if (jamBusy) return; jamBusy = true;
        Promise.resolve(window.SAFETY && window.SAFETY.ensureTerms ? window.SAFETY.ensureTerms() : true).then(function (okT) { return okT ? call("post_group_msg", { p_group_id: g.id, p_body: text.length <= 140 ? text : link }) : { tx: 1 }; }).then(function (r) {
          jamBusy = false; if (r.tx) return;
          if (r.error) { A.toast(t("chatFail"), { err: true }); return; }
          A.invoke("notify-group", { event: "msg", group_id: g.id });
          A.toast(t("jamDone")); openChat(g);
        });
      })]));
    });
  }
  function chatOn() { return v7 === true && !off.group_msgs && !off.post_group_msg; }   function CL() { return (window.PN && window.PN.chatline) || null; }   // lane chat: js/chatline.js (answer to one line, links)
  function openChat(g) {
    if (v7 === false || off.group_msgs || off.post_group_msg || !g || !g.id) return;   // v7 null = my numbers have not come yet (slow network, no network): the chat opens all the same. Before, the tap did nothing
    try { if (window.olnuGroupBump) window.olnuGroupBump(g.id, 1); } catch (e) {}
    var el = A.el, pv = [];   // polishB P2-5: the group page preview lines (the page leaves when the chat sheet opens)
    try { var pw = document.querySelector(".gpg-chat"); while (pw && !pw.__chat) pw = pw.parentNode; if (pw && pw.__g && pw.__g.id === g.id) pv = pw.__chat.msgs.slice(); } catch (e) {}
    chatColAssigned = {}; chatColUsed = {};
    A.openSheet(t("chatTitle", g.name || ""), function (body) {
      var list = el("ul", { class: "chat-list", "aria-live": "polite" });
      var inp = el("input", { class: "inp chat-inp", id: "chat-inp", maxlength: "140", enterkeyhint: "send", autocomplete: "off",
        placeholder: t("chatPh"), "aria-label": t("chatPh") });
      var lastId = 0, seen = {}, timer = null, sending = false, loading = false;
      // Rank + beers now per member (from group_status). Every chat row shows "🎖️ Sergeant Skum Oskar · 4 🍺".
      var stats = {}, meStat = null, heads = [];
      function statOf(m) { return m.is_me ? meStat : stats[m.name || ""] || null; }
      // ds54: ONE name everywhere = the server's display name (group nickname, else account name). No rank in the bubble.
      function headText(m) { return m.name || (m.is_me ? t("you") : t("someone")); }
      function beersText(m) {
        var s = statOf(m); if (!s) return "";
        var n = s.beers + s.others; return n > 0 ? String(n) : "";   // v14: all drinks, total only; ds54: none when 0
      }
      function beersHTML(m) { var x = beersText(m); return x ? "<b>" + x + "</b>" + (window.PNI ? window.PNI.svg("beer") : "") : ""; }
      function paintTags(h) {
        var s = statOf(h.m); h.tag.innerHTML = "";
        if (s && s.row) tagEls(s.row).forEach(function (x) { h.tag.appendChild(x); });
      }
      function paintHeads() { heads.forEach(function (h) { h.name.textContent = headText(h.m); h.n.innerHTML = beersHTML(h.m); h.n.setAttribute("aria-label", beersText(h.m) ? beersText(h.m) + " öl ikväll" : ""); paintTags(h); }); }
      function loadStats() {
        if (!statusOn() || !alive() || g.ev || g.dm) return;
        groupStatus(g.id).then(function (r) {
          if (r.error || !alive()) return;
          stats = {}; meStat = null;
          (r.data || []).forEach(function (x) {
            var s = { beers: Math.max(0, x.beers | 0), others: Math.max(0, x.others | 0), total: Math.max(0, x.total | 0), row: x,
              meriter: x.meriter != null ? Math.max(0, x.meriter | 0) : null };
            if (x.is_me) meStat = s;
            if (x.name) stats[x.name] = s;
          });
          paintHeads();
        });
      }
      var sendBtn = A.btn(t("chatSend"), "btn-amber chat-send", go);
      try { if (window.PNI && window.PNI.has("send-r")) { sendBtn.innerHTML = window.PNI.svg("send-r", "pi-lead") + "<span>" + U.esc(t("chatSend")) + "</span>"; } } catch (e) {}   // b1people I-13: same send icon as the group page
      var topRow = el("div", { class: "row", style: "margin-bottom:8px" }, [A.btn(t("back"), "btn-small", function () { A.showGroups(); })]);
      body.appendChild(topRow);
      body.appendChild(list);
      body.appendChild(el("div", { class: "chat-input" }, [inp, sendBtn]));
      var note = el("p", { class: "muted chat-note", text: t("chatNote") });
      body.appendChild(note);
      // fixS T-12: one visible line until the first time the menu is opened
      var tipSeen = false; try { tipSeen = localStorage.getItem("olnu.cmxTip") === "1"; } catch (e) {}
      if (!tipSeen) body.appendChild(el("p", { class: "muted cmx-tip", text: "Tryck på ett meddelande för att reagera, anmäla eller blockera." }));
      inp.addEventListener("keydown", function (e) { lastNewAt = window.OLNU_CHAT_AT = Date.now(); if (e.key === "Enter") go(); });
      function alive() { return document.body.contains(list); }
      // ownerfix 9b: the chat sheet sits on top of the keyboard (visualViewport), so the composer never hides under it
      (function () {
        var vv = window.visualViewport, sh = document.getElementById("sheet"); if (!vv || !sh) return;
        var fit = function () {
          if (!alive()) { vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit); sh.style.removeProperty("--of-kb"); sh.style.removeProperty("--of-vvh"); return; }
          var kb = Math.max(0, Math.round((window.innerHeight || 0) - vv.height - vv.offsetTop));
          sh.style.setProperty("--of-kb", kb + "px"); sh.style.setProperty("--of-vvh", Math.round(vv.height) + "px");
        };
        vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit); setTimeout(fit, 0);
      })();
      // 0029: "💾 Spara chatten efter kl 05" (group setting). Hidden on an old server (RPC missing).
      var keepOn = false;
      (function () {
        if (off.group_keep_history || g.dm || g.ev) return;   // dm B1 + dbhealth I-138: a DM or an event chat (g.ev) has no members: not_member (8 on live)
        // social-a R1-22: an on/off setting is a switch row (ds08/ds17), PNI icon, no 💾 and no native checkbox.
        // cb keeps the old checkbox API (.checked, .disabled, "change") so the code below stays the same.
        var cb = el("button", { type: "button", class: "switch chat-keep-cb", role: "switch", "aria-checked": "false", "aria-label": KT("keepLabel"), "aria-describedby": "chat-keep-info" });
        Object.defineProperty(cb, "checked", { get: function () { return cb.getAttribute("aria-checked") === "true"; }, set: function (v) { cb.setAttribute("aria-checked", String(!!v)); } });
        cb.addEventListener("click", function () { if (cb.disabled) return; cb.checked = !cb.checked; cb.dispatchEvent(new Event("change")); });
        var kIc = el("span", { class: "chat-keep-ic", "aria-hidden": "true" });
        try { if (window.PNI && window.PNI.has("history")) kIc.innerHTML = window.PNI.svg("history"); } catch (e) {}
        var box = el("div", { class: "chat-keep", hidden: "" }, [
          el("div", { class: "toggle-row chat-keep-l" }, [kIc, el("span", { class: "chat-keep-t", text: KT("keepLabel") }), cb]),
          el("p", { class: "muted chat-keep-i", id: "chat-keep-info", text: KT("keepInfo") })
        ]);
        list.parentNode.insertBefore(box, list);
        function paint(v) { keepOn = !!v; cb.checked = keepOn; note.textContent = keepOn ? KT("keepNote") : t("chatNote"); }
        (function keepRead(n) { call("group_keep_history", { p_group_id: g.id }).then(function (r) {   // dbhealth I-138: time-out = 1 more try in 4 s
          if (!alive()) return; if (r.error) { if (!n && !r.off && !U.missing(r.error) && codeOf(r.error) !== "not_member") setTimeout(function () { keepRead(1); }, 4000); return; }
          box.hidden = false; paint(r.data === true || r.data === "true");
        }); })(0);
        cb.addEventListener("change", function () {
          var want = cb.checked; cb.disabled = true;
          call("set_group_keep_history", { p_group_id: g.id, p_on: want }).then(function (r) {
            cb.disabled = false;
            if (r.error) {
              paint(keepOn);
              A.toast(/not_admin/.test(String((r.error && r.error.message) || "")) ? KT("keepAdmin") : codeOf(r.error) === "not_member" ? t("chatNotMember") : t("chatFail"), { err: true });
              return;
            }
            paint(r.data === true || r.data === "true");
            var l = KT(keepOn ? "keepOnToasts" : "keepOffToasts");
            A.toast(l[Math.floor(Math.random() * l.length)], { ms: 4500 });
            try { window.FX.vibrate(15); } catch (e) {}
          });
        });
      })();
      try { if (window.UXFIX && window.UXFIX.chatSettings) window.UXFIX.chatSettings(g, topRow, note, body.querySelector(".chat-keep")); } catch (e) {}   // ux3: ⚙️
      // Older messages: group_msgs only pages forward (id > p_after_id, ids are global), so step back in id windows.
      var oldestId = 0, olderLi = null, olderBusy = false;
      function showOlder(on) {
        if (!on) { if (olderLi) { olderLi.remove(); olderLi = null; } return; }
        if (!olderLi) list.insertBefore(olderLi = el("li", { class: "chat-older-li" }, [A.btn(KT("older"), "btn-small btn-block chat-older", loadOlder)]), list.firstChild);
      }
      function loadOlder() {
        if (olderBusy || !oldestId) return;
        olderBusy = true;
        var got = [], target = oldestId, win = 500, calls = 0, start = Math.max(0, target - win);
        var before = list.scrollHeight;
        function step(after) {
          calls++;
          call("group_msgs", { p_group_id: g.id, p_after_id: after }).then(function (r) {
            if (r.error || !alive()) { olderBusy = false; return; }
            var rows = (r.data || []).filter(function (m) { return m.id < target; });
            rows.forEach(function (m) { if (!seen[m.id]) got.push(m); });
            var full = (r.data || []).length >= 100 && rows.length === (r.data || []).length;
            if (full && calls < 12) { step(rows[rows.length - 1].id); return; }       // fill up to the oldest we have
            if (!got.length && start > 0 && calls < 12) { win *= 4; start = Math.max(0, target - win); step(start); return; }
            finish(start <= 0 && !full);
          });
        }
        function finish(reachedStart) {
          olderBusy = false;
          got.sort(function (a, b) { return a.id - b.id; });
          var keep = got.slice(-100), anchor = olderLi ? olderLi.nextSibling : list.firstChild;
          keep.forEach(function (m) { add(m, anchor); });
          if (keep.length) oldestId = keep[0].id;
          list.scrollTop += list.scrollHeight - before;
          if (!keep.length || (reachedStart && got.length <= 100)) showOlder(false);
          if (!keep.length) A.toast(KT("olderNone"));
          loadLikes();
        }
        step(start);
      }
      // v16: voice skål (js/after.js) adds a mic button and voice rows to this chat.
      try { if (window.AFTER && window.AFTER.chatOpen) window.AFTER.chatOpen(g, { list: list, input: inp.parentNode, alive: alive, color: chatColor }); } catch (e) {}
      try { if (window.PHOTO && window.PHOTO.chatOpen) window.PHOTO.chatOpen(g, { list: list, input: inp.parentNode, alive: alive, color: chatColor }); } catch (e) {}
      try { if (!g.ev && !g.dm && window.RUNDAN && window.RUNDAN.chatOpen) window.RUNDAN.chatOpen(g, { list: list, input: inp.parentNode, alive: alive }); } catch (e) {}   // 💸 Swish cards
      try { if (!g.ev && !g.dm && window.SPEL && window.SPEL.chatOpen) window.SPEL.chatOpen(g, { list: list, alive: alive }); } catch (e) {}   // 🎉 HOPPA IN on "Kalla in gänget" rows
      try { if (g.ev && window.EVCHAT && window.EVCHAT.chatOpen) window.EVCHAT.chatOpen(g, { list: list, input: inp.parentNode, note: note, alive: alive }); } catch (e) {}
      try { if (g.dm && window.DM && window.DM.chatOpen) window.DM.chatOpen(g, { list: list, input: inp.parentNode, note: note, alive: alive }); } catch (e) {} try { if (window.PN && window.PN.chatLive) window.PN.chatLive.chat(g, { list: list, input: inp.parentNode, alive: alive, reload: function () { fast(); loadLikes(); load(); } }); } catch (e) {} var cnx = { list: list, input: inp.parentNode, alive: alive, reload: function () { fast(); loadLikes(); load(); }, unstick: function () { stickTo = 0; } }, cn = null; try { cn = window.PN.chatnew.chat(g, cnx); } catch (e) {} try { CL().chat(g, cnx); } catch (e) {}   // 💬 1:1 · s1speed ⚡ PN.chatLive: a Realtime nudge runs the chat tick now (flag dmLive) · lane chat: "Nytt", the answer bar, swipe
      function add(m, anchor) {
        if (!m || seen[m.id]) return;
        seen[m.id] = 1;
        try { if (window.AVATAR && window.AVATAR.chatSeen) window.AVATAR.chatSeen(m, g); } catch (e) {}   // 👤 avatar next to each message group
        var empty = list.querySelector(".chat-empty"); if (empty) empty.remove();
        try { var sys = window.EVCHAT && window.EVCHAT.sysLi && window.EVCHAT.sysLi(m); if (sys) { list.insertBefore(sys, anchor || null); return; } } catch (e) {}
        var nmEl = el("span", { class: "cm-name", text: headText(m) }), nEl = el("span", { class: "cm-beers", html: beersHTML(m) });
        var tagEl = el("span", { class: "cm-tags" });   // v25: 👑/🎖️/🎗️ + "Ludvikabo", small, after the rank + name
        var hd = { m: m, name: nmEl, n: nEl, tag: tagEl };
        heads.push(hd); paintTags(hd);
        if ((medalsOn() || (window.PROFCARD && window.PROFCARD.open && m.name)) && !g.ev && !g.dm && (m.name || m.is_me)) {   // friends2 I-91: the card also when medals are off
          nmEl.classList.add("cm-tap"); nmEl.setAttribute("role", "button"); nmEl.setAttribute("tabindex", "0");
          var openU = function () {
            var s = statOf(m), back = function () { openChat(g); };
            // b1people I-12: a name in a group chat = the small profile card (its "Uniform och medaljer" button opens the old card)
            if (window.PROFCARD && window.PROFCARD.open && m.name) { window.PROFCARD.open({ g: g, name: m.name, k: m.k || null, is_me: !!m.is_me, back: back }); return; }
            if (medalsOn()) window.MEDALS.openMember(g, { name: m.name, is_me: m.is_me, total: s ? s.total : null, meriter: s ? s.meriter : null }, back);
          };
          nmEl.addEventListener("click", openU);
          nmEl.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openU(); } });
        }
        // Each person gets their own colour (same name = same colour every time). Me = gold (CSS).
        var col = m.is_me ? null : chatColor(m.name || "");
        if (col) nmEl.style.color = col;
        list.insertBefore(el("li", { class: "chat-msg" + (m.is_me ? " me" : ""), style: col ? "border-left-color:" + col + ";--cm-c:" + col : "", "data-at": String(m.created_at || ""), "data-mid": String(m.id),
          "data-who": m.is_me ? "me" : "n:" + (m.name || "") }, [
          el("div", { class: "cm-head" }, [nmEl, tagEl, nEl,
            el("span", { class: "cm-time", text: U.timeHM(m.created_at) })]),
          CL() ? CL().quote(m.body, list) : null, CL() ? CL().fill(el("div", { class: "cm-body" }), m.body) : el("div", { class: "cm-body", text: String(m.body || "") }),
          jamLink(m.body) ? el("a", { class: "btn btn-block jam-btn", href: jamLink(m.body), target: "_blank", rel: "noopener noreferrer", text: t("jamJoin") }) : null,
          reactRow(m)
        ]), anchor || byTime(m.created_at));
      }
      // A voice clip comes with its own call and can be first. A text line that is older goes above it (it stood at the top of the chat: review 1 Jan 2027).
      function byTime(at) { var t = Date.parse(at || "") || 0, n = null, x = list.lastElementChild; while (t && x && x.classList.contains("af-voice") && Date.parse(x.getAttribute("data-at") || "") > t) { n = x; x = x.previousElementSibling; } return n; }
      // Reactions (0020): long-press or double-tap a message → 🍻 😂 🔥 ❤️. Only used emojis are shown.
      var REACTS = ["🍻", "😂", "🔥", "❤️"], reactRows = {}, chatMsgs = {}, reactsOff = false, reactBusy = {}, picker = null, pickerAt = 0;
      function reactRow(m) { chatMsgs[m.id] = m; return (reactRows[m.id] = el("div", { class: "cm-reacts" })); }   // v19: GANG quote option needs the message
      function paintReacts(id, list) {
        var row = reactRows[id]; if (!row) return;
        row.innerHTML = "";
        (list || []).forEach(function (x) {
          var c = el("button", { type: "button", class: "cm-react" + (x.mine ? " on" : ""), text: x.emoji + " " + x.n,
            title: (x.names || []).join(", "), "aria-label": x.emoji + " " + (x.names || []).join(", ") });
          c.addEventListener("click", function (e) { e.stopPropagation(); sendReact(id, x.emoji); });
          row.appendChild(c);
        });
      }
      var pickerLi = null, pressOpened = false;
      function closePicker() { if (picker) { picker.remove(); picker = null; pickerLi = null; } }
      function openPicker(li, id) {
        if (reactsOff) return;
        closePicker();
        picker = el("div", { class: "cm-picker", role: "menu" });
        REACTS.forEach(function (e) {
          var b = el("button", { type: "button", class: "cm-pick", role: "menuitem", text: e });
          b.addEventListener("click", function (ev) { ev.stopPropagation(); closePicker(); sendReact(id, e); });
          picker.appendChild(b);
        });
        // fixS T-12 (was one icon-only "Anmäl eller blockera" button): other people's lines (group, event and DM chats) get a
        // labelled row "Anmäl" + "Blockera" (PNI icons, 44 px) under the reactions. Same report kinds as MISC.reportMenu
        // (voice clip, photo or text) → SAFETY.report / SAFETY.block (the full block, block_user).
        try {
          var cm = chatMsgs[id] || {}, S = window.SAFETY;
          if (S && S.report && S.block && !li.classList.contains("me")) {
            var vid = li.getAttribute("data-afvid") || cm.voice_id || null, pid = li.getAttribute("data-ph") || cm.photo_id || null;
            var tg = vid ? { kind: "voice", ref: String(vid), what: "röstklippet" } : pid ? { kind: "photo", ref: String(pid), what: "bilden" } : { kind: "msg", ref: String(id), what: "meddelandet" };
            tg.name = cm.name || "";
            var pi = function (n) { return window.PNI && window.PNI.has(n) ? window.PNI.svg(n, "pi-lead") : ""; };
            var rb = el("button", { type: "button", class: "sa-cm-rep cmx-act", role: "menuitem", "aria-label": "Anmäl " + tg.what });
            rb.innerHTML = pi("flag") + "<span>Anmäl</span>";
            rb.addEventListener("click", function (ev) { ev.stopPropagation(); closePicker(); S.report(tg); });
            var bb = el("button", { type: "button", class: "sa-cm-blk cmx-act", role: "menuitem", "aria-label": "Blockera " + (tg.name || "personen") });
            bb.innerHTML = pi("block") + "<span>Blockera</span>";
            bb.addEventListener("click", function (ev) { ev.stopPropagation(); closePicker(); S.block(tg); });
            picker.appendChild(el("div", { class: "cmx-acts", role: "group", "aria-label": "Anmäl eller blockera" }, [rb, bb]));
            picker.classList.add("cmx-two");
            picker.__sf = 1;   // safety.js onPicker skips this picker (no 2nd pair)
          }
        } catch (x) {}
        // v19 Citatboken (js/gang.js): "📖 Citat" in the same menu.
        try { if (!g.ev && !g.dm && window.GANG && window.GANG.chatPick) window.GANG.chatPick(picker, g, CL() ? Object.assign({}, chatMsgs[id], { body: CL().plain(chatMsgs[id].body) }) : chatMsgs[id], closePicker); } catch (x) {} try { if (CL()) CL().menu(picker, li, closePicker); } catch (x) {}   // lane chat: "Svara" first
        li.appendChild(picker); pickerAt = Date.now(); pickerLi = li;
        // fixC N-03 (was: absolute in the line, under it near the top of the list = clipped by the 120 px chat box and a tap
        // went to the sheet behind): the menu floats (position:fixed, .cmx-fix, over the sheet). The line is scrolled into
        // the box first; the menu sits above the line when the screen has room, else under it; always 8 px inside the
        // screen (360/390/430, keyboard open too). Again after the next frame (the menu can still grow: icons, Citat).
        placePicker(li, picker);
        try { localStorage.setItem("olnu.cmxTip", "1"); } catch (e) {}
        var tip = body.querySelector(".cmx-tip"); if (tip) tip.hidden = true;
        window.FX.vibrate(12);
      }
      // fixC N-03: place the floating menu (see openPicker). The size comes from offsetWidth/Height and the position from
      // the rect centre, so the pickIn scale animation and a transformed sheet (fixed = relative to it) do not move it.
      var cmxScrollAt = 0;
      function placePicker(li, pk) {
        var lr = li.getBoundingClientRect(), Lr = list.getBoundingClientRect();
        if (lr.top < Lr.top + 2 || lr.bottom > Lr.bottom - 2) {
          cmxScrollAt = Date.now();
          list.scrollTop += lr.top < Lr.top + 2 || lr.height > Lr.height ? lr.top - Lr.top - 6 : lr.bottom - Lr.bottom + 6;
        }
        pk.classList.add("cmx-fix");
        var go = function () {
          if (picker !== pk || !pk.isConnected) return;
          var de = document.documentElement, vv = window.visualViewport;
          var vw = de.clientWidth || window.innerWidth || 360, vTop = vv ? vv.offsetTop : 0, vH = vv ? vv.height : (window.innerHeight || de.clientHeight || 640);
          var r = li.getBoundingClientRect(), pw = pk.offsetWidth || 200, ph = pk.offsetHeight || 52, m = 8, gap = 4;
          var y = r.top - ph - gap >= vTop + m ? r.top - ph - gap : r.bottom + gap;
          if (y + ph > vTop + vH - m) y = Math.max(vTop + m, vTop + vH - m - ph);
          var x = li.classList.contains("me") ? r.right - pw : r.left + 8;
          x = Math.max(m, Math.min(x, vw - m - pw));
          pk.style.right = "auto"; pk.style.bottom = "auto"; pk.style.left = Math.round(x) + "px"; pk.style.top = Math.round(y) + "px";
          var q = pk.getBoundingClientRect(), qx = (q.left + q.right) / 2 - pw / 2, qy = (q.top + q.bottom) / 2 - ph / 2;
          if (Math.abs(qx - x) > 1 || Math.abs(qy - y) > 1) { pk.style.left = Math.round(2 * x - qx) + "px"; pk.style.top = Math.round(2 * y - qy) + "px"; }
        };
        pk.__place = go;
        go(); requestAnimationFrame(go); setTimeout(go, 200);
      }
      // the list (or the sheet) scrolls: the menu follows its line; the line out of the chat box = the menu closes
      document.addEventListener("scroll", function cmxSc() {
        if (!alive()) { document.removeEventListener("scroll", cmxSc, true); return; }
        if (!picker || !pickerLi) return;
        var r = pickerLi.getBoundingClientRect(), Lr = list.getBoundingClientRect();
        if (Date.now() - cmxScrollAt > 400 && (r.bottom < Lr.top + 4 || r.top > Lr.bottom - 4)) { closePicker(); return; }
        if (picker.__place) picker.__place();
      }, true);
      window.addEventListener("resize", function cmxRs() { if (!alive()) { window.removeEventListener("resize", cmxRs); return; } if (picker && picker.__place) picker.__place(); });
      // a tap outside the chat box closes the menu (it floats over the sheet now)
      document.addEventListener("pointerdown", function cmxOut(e) {
        if (!alive()) { document.removeEventListener("pointerdown", cmxOut, true); return; }
        if (picker && e.target && !list.contains(e.target)) closePicker();
      }, true);
      function sendReact(id, emoji) {
        if (reactsOff || reactBusy[id]) return;
        reactBusy[id] = true;
        A.rpc("react_msg", { p_msg_id: +id, p_emoji: emoji }).then(function (r) {
          reactBusy[id] = false;
          if (r.error) { if (U.missing(r.error)) reactsOff = true; return; }
          loadLikes();
        });
      }
      function loadLikes() {
        if (reactsOff || !alive()) return;
        A.rpc("msg_reacts", { p_group_id: g.id }).then(function (r) {
          if (r.error) { if (U.missing(r.error)) reactsOff = true; return; }
          var by = {};
          (r.data || []).forEach(function (x) { (by[x.msg_id] = by[x.msg_id] || []).push(x); });
          Object.keys(reactRows).forEach(function (k) {
            var l = (by[k] || []).sort(function (a, b) { return REACTS.indexOf(a.emoji) - REACTS.indexOf(b.emoji); });
            paintReacts(k, l);
          });
        });
      }
      // Long-press (450 ms) or double-tap opens the picker. Tap elsewhere closes it.
      var pressT = null, pressLi = null;
      function msgIdOf(li) { for (var k in reactRows) if (li.contains(reactRows[k])) return k; return null; }
      list.addEventListener("pointerdown", function (e) {
        var li = e.target.closest(".chat-msg"); pressOpened = false; if (!li || e.target.closest("a,button,.av-pic")) return;   // c3chat I-40: the avatar is not a bubble
        pressLi = li; clearTimeout(pressT);
        pressT = setTimeout(function () { var id = msgIdOf(li); if (id) { openPicker(li, id); pressOpened = true; } }, 450);
      });
      ["pointerup", "pointercancel", "pointerleave"].forEach(function (ev) { list.addEventListener(ev, function () { clearTimeout(pressT); }); });
      list.addEventListener("scroll", function () { clearTimeout(pressT); });
      list.addEventListener("contextmenu", function (e) { if (e.target.closest(".chat-msg")) e.preventDefault(); });
      list.addEventListener("dblclick", function (e) {
        var li = e.target.closest(".chat-msg"); if (!li || e.target.closest("a,button,.av-pic")) return;
        if (picker && pickerLi === li) return;   // fixS T-12: the first tap opened it already
        var id = msgIdOf(li); if (id) openPicker(li, id);
      });
      // fixS T-12: ONE tap on a line opens the menu (Telegram style), a tap on the same line or outside closes it. The click
      // that ends a long-press is not a "tap outside" (it used to close the menu when the press was held > 950 ms).
      // Taps on links, buttons, the name (member card), photos and players keep their own action.
      // c3chat I-40: a group chat name (.cm-tap) already opens the card (avatar.js clicks it); DM and event chats have no name button: open the card here.
      function avatarTap(li) {
        if (!li || li.querySelector(".cm-name.cm-tap") || !window.PROFCARD || !window.PROFCARD.open) return;
        var n = li.querySelector(".cm-name"), nm = n ? String(n.textContent || "").trim() : "", w = li.getAttribute("data-who") || "";
        if (!nm && w.indexOf("n:") === 0) nm = w.slice(2);
        if (nm) window.PROFCARD.open({ g: { id: g.id, name: g.name }, name: nm, is_me: false, noMsg: !!g.dm, back: function () { openChat(g); } });
      }
      list.addEventListener("click", function (e) {
        if (pressOpened) { pressOpened = false; return; }
        if (e.target.closest(".cm-picker")) return;
        var li = e.target.closest(".chat-msg");
        if (e.target.closest(".av-pic")) { if (picker) closePicker(); avatarTap(li); return; }   // c3chat I-40: avatar tap = the profile card, never the reactions menu
        if (picker) { var was = pickerLi; if (Date.now() - pickerAt < 350 && was === li) return; closePicker(); if (was === li || !li) return; }
        if (!li || e.target.closest("a,button,input,img,video,audio,.cm-tap,.cm-reacts,.ph-frame,[data-phid]")) return;   // a photo tap = the viewer (photo.js)
        var id = msgIdOf(li); if (id) openPicker(li, id);
      });
      document.addEventListener("keydown", function kd(e) { if (!alive()) { document.removeEventListener("keydown", kd); return; } if (e.key === "Escape" && picker) closePicker(); });
      function load() {
        if (!alive()) { clearInterval(timer); return; }
        if (loading || document.visibilityState === "hidden") return;
        loading = true;
        call("group_msgs", { p_group_id: g.id, p_after_id: lastId }).then(function (r) {
          loading = false;
          if (!alive()) return;
          if (r.error) {
            if (codeOf(r.error) === "not_member") { clearInterval(timer); A.toast(t("chatNotMember"), { err: true }); A.showGroups(); }
            else if (!list.children.length) list.appendChild(el("li", { class: "muted chat-empty", text: t("chatLoadFail") }));
            return;
          }
          var rows = (r.data || []).slice().sort(function (a, b) { return a.id - b.id; });
          var nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
          var firstPage = lastId === 0, top = firstPage && list.querySelector("li[data-mid]"), topId = top ? +top.getAttribute("data-mid") : 0;
          rows.forEach(function (m) { add(m, m.id < topId ? top : null); if (m.id > lastId) lastId = m.id; });   // polishB P2-5: lines older than the shown preview go above it
          if (rows.length) { lastNewAt = Date.now(); window.OLNU_CHAT_AT = lastNewAt; if (!firstPage) fast(); else tickNew = lastNewAt; }   // fixP N-02: a new line → 7 s (the first page is not new)
          if (firstPage && rows.length) { oldestId = rows[0].id; if (rows.length >= 100) showOlder(true); }
          if (!list.children.length) list.appendChild(el("li", { class: "muted chat-empty", text: t("chatEmpty") }));
          if (rows.length && (nearBottom || rows.length === list.children.length)) toBottom(); if (cn) cn.page(r);
        });
      }
      // polishB P2-5: stay on the newest line for 2 s while late parts (day line, avatars, photos) still grow the list; a finger or the wheel stops it
      var stickTo = 0, stick = function () { if (Date.now() < stickTo) list.scrollTop = list.scrollHeight; };
      function toBottom() { stickTo = Date.now() + 2000; stick(); }
      new MutationObserver(stick).observe(list, { childList: true, subtree: true }); try { new ResizeObserver(stick).observe(list); } catch (e) {}
      ["pointerdown", "wheel"].forEach(function (ev) { list.addEventListener(ev, function () { stickTo = 0; }, { passive: true }); });
      function go() {
        if (sending) return;
        var text = String(inp.value || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim();
        if (!text) return; if (CL()) text = CL().out(text);   // QA #17: blank message → nothing, no error toast
        if (text.length > 140) { A.toast(t("chatInvalid"), { err: true }); return; }
        sendBtn.removeAttribute("data-send"); sending = true; sendBtn.disabled = true;   // speed1: data-send = the result for the "Skickar…" bubble (live.js)
        // fixS T-05: Regler first (SAFETY.ensureTerms), THEN the post. The 15 s RPC timeout (app.js rpcNet1) used to run
        // while Regler was open: a slow reader got "fail", the text stayed, the post still went out after "Jag godkänner"
        // and the 2nd tap posted it again. The button stays off until the answer, and a lost answer (timeout) is checked
        // against the chat before it counts as failed (so a retry never makes a 2nd copy).
        var gate = window.SAFETY && window.SAFETY.ensureTerms ? window.SAFETY.ensureTerms() : Promise.resolve(true);
        Promise.resolve(gate).then(function (okT) {
          if (!okT) { sending = false; sendBtn.disabled = false; return; }   // "Int' nu": nothing sent, the text stays
          post(text);
        });
      }
      function mineN(text) { return [].filter.call(list.querySelectorAll("li.chat-msg.me .cm-body"), function (b) { return b.textContent === text; }).length; }
      function mine(text, n0, id0) {   // after a lost answer: is my line in the chat now (drawn by a poll, or on the server)?
        if (mineN(text) > n0) return Promise.resolve(true);
        return call("group_msgs", { p_group_id: g.id, p_after_id: id0 }).then(function (r) {
          return !r.error && (r.data || []).some(function (m) { return m && m.is_me && String(m.body || "") === text; });
        });
      }
      function post(text) {
        var n0 = mineN(text), id0 = lastId; if (CL()) CL().sent();
        try { if (window.olnuGroupBump) window.olnuGroupBump(g.id, 3); } catch (e) {}
        call("post_group_msg", { p_group_id: g.id, p_body: text }).then(function (r) {
          if (r && r.error && /timeout/i.test(String(r.error.message || ""))) return mine(text, n0, id0).then(function (got) { return got ? { data: null, error: null } : r; });
          return r;
        }).then(function (r) {
          sendBtn.setAttribute("data-send", r.error ? "fail" : "ok");
          sending = false; sendBtn.disabled = false;
          if (r.error) {
            var c = codeOf(r.error);
            A.toast(c === "not_member" ? t("chatNotMember") : c === "invalid_msg" ? t("chatInvalid") : c === "slow_down" ? t("chatSlow") : t("chatFail"), { err: true });
            return;
          }
          var left = String(inp.value || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim();   // empty: js/live.js has put the words in its bubble. Both = sent, so forget them (they came back in the field after each message: review 1 Jan 2027)
          if (!left || left === (CL() ? CL().dec(text).text : text)) { inp.value = ""; if (window.PN.draft) window.PN.draft(null, "chat." + g.id); }
          A.invoke("notify-group", { event: "msg", group_id: g.id });   // fire-and-forget
          if (window.EXTRAS && window.EXTRAS.award) window.EXTRAS.award("chat");
          fast(); load(); loadStats();
        });
      }
      // fixP N-02: ONE chat tick = ONE request. The tick asks reactions (+ ranks every ~30 s) and then the new lines
      // (group_msgs). app.js (A.chatLane) sends them in one rpc_bundle2, together with the photo / voice reads of
      // photo.js / after.js that wait for the tick. Before: 5 timers, 20–30 requests a minute.
      // Rhythm: 7 s; no new line since the last tick → 15 s, then 30 s; a new line, an own post or typing → 7 s again.
      // Hidden: no tick; back on screen → a tick at once.
      var lastNewAt = window.OLNU_CHAT_AT = Date.now(), GAPS = [7000, 15000, 30000], lvl = 0, tickNew = lastNewAt, statsAt = Date.now(), dueAt = 0;
      var lane = A.chatLane ? A.chatLane(g.id, alive, true) : null;
      function sched(ms) { clearTimeout(timer); dueAt = Date.now() + ms; timer = setTimeout(tickNow, ms); }
      function fast() { lvl = 0; if (timer && dueAt - Date.now() > GAPS[0]) sched(GAPS[0]); }
      function tickNow() {
        timer = null;
        if (!alive()) { if (lane) lane.end(); return; }
        if (document.visibilityState === "hidden") return;   // the visibility listener ticks on return
        if (lastNewAt !== tickNew) { tickNew = lastNewAt; lvl = 0; } else lvl = Math.min(lvl + 1, GAPS.length - 1);
        loadLikes();
        if (Date.now() - statsAt >= 28000) { statsAt = Date.now(); loadStats(); }
        load();
        sched(GAPS[lvl]);
      }
      document.addEventListener("visibilitychange", function vis() {
        if (!alive()) { document.removeEventListener("visibilitychange", vis); if (lane) lane.end(); clearTimeout(timer); return; }
        if (document.visibilityState !== "hidden" && !timer) { lvl = 0; tickNew = lastNewAt; loadLikes(); load(); sched(GAPS[0]); }
      });
      // polishB P2-5: the last lines at once (WARM cache, else the group page preview); load() merges the server answer (add() skips seen ids)
      try { var c0 = window.WARM && window.WARM.get("group_msgs", { p_group_id: g.id, p_after_id: 0 }); ((c0 && Array.isArray(c0.data) && c0.data) || pv).slice().sort(function (a, b) { return a.id - b.id; }).forEach(function (m) { add(m); }); if (list.children.length) toBottom(); } catch (e) {}
      loadLikes(); loadStats(); load(); sched(GAPS[0]);
    });
  }
  function openChatLink(id) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id || ""))) { A.toast(t("linkGone"), { id: "link", urgent: true, ms: 5000 }); return; }
    statsReady.then(function () {
      if (!chatOn()) return;
      A.withName(function () {
        A.rpc("my_groups").then(function (r) {
          var g = null;
          (r.data || []).forEach(function (x) { if (x && String(x.id).toLowerCase() === String(id).toLowerCase()) g = x; });
          if (g) openChat(g);
          else if (window.EVCHAT && window.EVCHAT.openById) window.EVCHAT.openById(id, function () {
            if (window.DM && window.DM.openById) window.DM.openById(id, function () { if (!r.error) A.toast(t("chatNotMember"), { err: true }); });
            else if (!r.error) A.toast(t("chatNotMember"), { err: true });
          });
          else if (window.DM && window.DM.openById) window.DM.openById(id, function () { if (!r.error) A.toast(t("chatNotMember"), { err: true }); });
          else if (!r.error) A.toast(t("chatNotMember"), { err: true });
        });
      });
    });
  }

  /* ---------- Group status (v8, P) ---------- */
  function medalsOn() { return !!(window.MEDALS && window.MEDALS.on()); }
  function statusOn() { return A.othersOn() && !off.group_status; }
  // v25 (0034): group_status_v2 adds member key, roles (👑/🎖️/🎗️), home town and can_remove. Old server → group_status.
  function groupStatus(gid) {
    // v26: group_status_v3 = v2 + meriter + rank; older servers fall back to v2, then v1.
    // A member always sees at least one row (self): an empty answer is treated like a missing RPC.
    if (!off.group_status_v3) return call("group_status_v3", { p_group_id: gid }).then(function (r) {
      if (r.error && r.off) return groupStatus(gid);
      if (!r.error && !(Array.isArray(r.data) && r.data.length)) { off.group_status_v3 = true; return groupStatus(gid); }
      return r;
    });
    if (off.group_status_v2) return call("group_status", { p_group_id: gid });
    return call("group_status_v2", { p_group_id: gid }).then(function (r) {
      return r.error && r.off ? call("group_status", { p_group_id: gid }) : r;
    });
  }
  function homeLbl(t) { try { return t && window.HOMETOWN ? window.HOMETOWN.label(t) : ""; } catch (e) { return ""; } }
  // Small role badges + demonym label for a member row (empty on an old server).
  function tagEls(m) {
    var el = A.el, out = [];
    try { if (window.CHIEF && window.CHIEF.badges) window.CHIEF.badges(m).forEach(function (b) { out.push(el("span", { class: "role-b " + b.c, text: b.t })); }); } catch (e) {}
    var h = homeLbl(m && m.home_town);
    if (h) out.push(el("span", { class: "ht-tag", text: h }));
    return out;
  }
  function showStatus(g) {
    var el = A.el;
    A.openSheet(g.name || "", function (body) {
      var list = el("ul", { class: "st-list" });
      body.appendChild(el("div", { class: "row", style: "margin-bottom:6px" }, [A.btn(t("back"), "btn-small", function () { A.showGroups(); })]));
      body.appendChild(el("h3", { text: t("members") }));
      body.appendChild(list);
      if (chatOn()) body.appendChild(el("div", { class: "row", style: "margin-top:12px" }, [A.btn(t("chat"), "btn-amber btn-block", function () { openChat(g); })]));
      list.appendChild(el("li", { class: "muted", text: "…" }));
      groupStatus(g.id).then(function (r) {
        if (!document.body.contains(list)) return;
        list.innerHTML = "";
        if (r.error) {
          if (r.off) { A.showGroups(); return; }
          list.appendChild(el("li", { class: "muted", text: codeOf(r.error) === "not_member" ? t("chatNotMember") : t("statusFail") }));
          return;
        }
        var kinds = t("kindLow") || {}, rowsByName = {}, meRow = null, all = r.data || [], openPanel = null;
        if (!all.length) list.appendChild(el("li", { class: "muted st-empty", text: I.lang === "en" ? "No members to show right now. Try again in a moment." : "Inga medlemmar att visa just nu. Försök igen om en stund." }));   // ds53
        var tot = function (m) { return Math.max(0, m.beers | 0) + Math.max(0, m.others | 0); };
        all.slice().forEach(function (m) {   // 0292: server order = meriter, most first
          var beers = Math.max(0, m.beers | 0) + Math.max(0, m.others | 0), others = 0, parts = [];   // v14: all drinks count, total only
          if (beers) parts.push(beers + " 🍺");
          if (others) parts.push(others + " 🥃 " + (kinds[m.other_kind] || kinds.annat || ""));
          var hasM = m.meriter != null, tf = titleFor(hasM ? m.meriter | 0 : m.total | 0);
          var medEl = el("span", { class: "st-medals", "aria-hidden": "true" });
          var tags = tagEls(m);
          var row = el("li", { class: "st-row" + (m.is_me ? " me" : "") }, [
            el("span", { class: "st-dot" + (m.live ? " on" : ""), title: m.live ? t("statusLive") : "", "aria-label": m.live ? t("statusLive") : "" }),
            el("span", { class: "st-main" }, [
              el("span", { class: "st-name" }, [el("span", { class: "st-nm", text: m.name || t("someone") }), m.is_me ? el("i", { class: "st-me", text: t("you") }) : null]),   // ds53
              el("span", { class: "st-title", text: tf.title + (hasM ? " · " + (m.meriter | 0) + (I.lang === "en" ? " merits" : " meriter") : "") }),
              tags.length ? el("span", { class: "st-roles" }, tags) : null,
              medEl
            ]),
            // ds53: the night count with our beer glyph, or a grey "Inga öl" (0 is never coloured)
            el("span", { class: "st-n" + (beers ? " has" : ""), "aria-label": beers ? beers + (I.lang === "en" ? " drinks tonight" : " öl ikväll") : t("statusNone"),
              html: beers ? "<b>" + beers + "</b>" + (window.PNI ? window.PNI.svg("beer") : "") : U.esc(I.lang === "en" ? "No drinks" : "Inga öl") })
          ]);
          list.appendChild(row);
          try { if (window.AFTER && window.AFTER.statusRow) window.AFTER.statusRow(g, m, row); } catch (e) {}   // v16: 🏠 home tonight
          try { if (window.FRIENDS2 && window.FRIENDS2.statusRow) window.FRIENDS2.statusRow(g, m, row); } catch (e) {}   // friends2: ➕ Lägg till vän
          try { if (window.AVATAR && window.AVATAR.statusRow) window.AVATAR.statusRow(g, m, row); } catch (e) {}   // 👤 avatar
          try { if (window.SKJUTS && window.SKJUTS.statusRow) window.SKJUTS.statusRow(g, m, row); } catch (e) {}   // 🚗 kör ikväll
          if (m.is_me) meRow = medEl; else if (m.name) (rowsByName[m.name] = rowsByName[m.name] || []).push(medEl);
          var openU = medalsOn() ? function () { window.MEDALS.openMember(g, m, function () { showStatus(g); }); } : null;
          // v25: tap a member → actions (👑 owner: chief/vice; owner/chief/vice: 🚪 remove), else the uniform as before.
          var panelFor = function () {
            var p = null;
            try { p = window.CHIEF && window.CHIEF.memberPanel ? window.CHIEF.memberPanel(g, m, all, function () { showStatus(g); }, openU) : null; } catch (e) { p = null; }
            try { if (window.NEAR && window.NEAR.memberPanel) p = window.NEAR.memberPanel(g, m, p, openU); } catch (e) {}   // v26: ➕ Lägg till vän, 🧭 Hitta
            try { if (window.DM && window.DM.memberPanel) p = window.DM.memberPanel(g, m, p, openU); } catch (e) {}   // 💬 Skriv
            return p;
          };
          var hasActs = !m.is_me && !!m.k && (m.can_remove || all.some(function (x) { return x.is_me && (x.is_owner || x.is_chief); }) || !!window.NEAR);
          var tap = function () {   /* lane profile (owner 13 Dec): a member = the profile; group admin (CHIEF) sits on that page */ if (window.PROFCARD && window.PROFCARD.open && m.name && window.PROFCARD.open({ g: g, name: m.name, k: m.k || null, is_me: !!m.is_me, admin: !m.is_me && window.CHIEF && window.CHIEF.memberPanel ? function () { return window.CHIEF.memberPanel(g, m, all, function () { showStatus(g); }, null); } : null })) return;
            if (openPanel && openPanel.row === row) { openPanel.el.remove(); openPanel = null; return; }
            if (openPanel) { openPanel.el.remove(); openPanel = null; }
            var p = hasActs ? panelFor() : null;
            if (p) { row.parentNode.insertBefore(p, row.nextSibling); openPanel = { row: row, el: p }; return; }
            if (openU) openU();
          };
          if (openU || hasActs) {
            row.classList.add("st-tap"); row.setAttribute("role", "button"); row.setAttribute("tabindex", "0");
            row.setAttribute("aria-label", (m.name || t("someone")) + " — " + (window.PROFCARD && m.name ? (I.lang === "en" ? "profile" : "profil") : hasActs ? (I.lang === "en" ? "actions" : "åtgärder") : t("uniform")));
            row.addEventListener("click", tap);
            row.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tap(); } });
          }
        });
        if (medalsOn()) window.MEDALS.memberMedals(g.id).then(function (v) {
          if (!v || !document.body.contains(list)) return;
          if (meRow) meRow.innerHTML = window.MEDALS.medalRowHTML(v.me, 8);
          Object.keys(rowsByName).forEach(function (nm) {
            rowsByName[nm].forEach(function (x) { x.innerHTML = window.MEDALS.medalRowHTML(v.byName[nm] || {}, 8); });
          });
        });
      });
    });
  }

  /* ---------- Kom hit! (K) ---------- */
  var COME_KEY = "olnu.comeAt", COME_MS = 10 * 60 * 1000;
  function comeLeft() { var at = +U.ls.get(COME_KEY, "0") || 0; return Math.max(0, at + COME_MS - Date.now()); }
  function comeOn() {
    var ghost = window.EXTRAS && window.EXTRAS.ghostOn && window.EXTRAS.ghostOn();
    return v7 === true && !!A.myBeer() && !ghost;
  }
  // QA #5: "Kom hit!" pings the whole group, so ask first (inline, like SOS). No browser dialogs.
  I.add({ sv: { comeQ: "Skicka till gruppen?", comeYes: "Ja" }, en: { comeQ: "Send to the group?", comeYes: "Yes" } });
  function comeHere(button) {
    if (comeLeft() > 0) { A.toast(t("comeWait", Math.ceil(comeLeft() / 60000))); return; }
    if (!A.myBeer()) { A.toast(t("comeNoBeer"), { err: true }); return; }
    var el = A.el;
    function ask(onNo, onYes) {
      var box = el("div", { class: "confirm come-confirm" }, [
        el("p", { html: "<b>" + esc(t("comeQ")) + "</b>" }),
        el("div", { class: "row" }, [
          A.btn(t("cancel"), "btn-small come-no", function () { onNo(box); }),
          A.btn(t("comeYes"), "btn-small btn-green come-yes", function () { onYes(box); })
        ])
      ]);
      return box;
    }
    var row = button && button.closest && !button.closest("#hud-x") ? button.parentNode : null;
    if (row && row.parentNode) {
      // Groups sheet: the question opens under the button, in the same sheet.
      if (row.parentNode.querySelector(".come-confirm")) return;
      row.parentNode.insertBefore(ask(function (b) { b.remove(); }, function (b) { b.remove(); comeSend(button); }), row.nextSibling);
      return;
    }
    // Ikväll panel (it closes on tap): the same question in a small sheet.
    A.openSheet(t("comeHere"), function (body) {
      body.appendChild(ask(function () { A.closeSheet(); }, function () { A.closeSheet(); comeSend(null); }));
    });
  }
  function comeSend(button) {
    if (comeLeft() > 0) { A.toast(t("comeWait", Math.ceil(comeLeft() / 60000))); return; }
    var mine = A.myBeer();
    if (!mine) { A.toast(t("comeNoBeer"), { err: true }); return; }
    var body = { event: "comehere", lat: mine.lat, lng: mine.lng };
    if (mine.precise) { var bar = window.BARS.nearest(mine.lat, mine.lng); if (bar && bar.name) body.bar_name = bar.name; }
    if (button) button.disabled = true;
    A.invoke("notify-group", body).then(function (r) {
      var d = r.data || {};
      if (button) button.disabled = false;
      if (r.error) { A.toast(t("comeFail"), { err: true }); return; }
      if (d.reason === "no_beer") A.toast(t("comeNoBeer"), { err: true });
      else if (d.reason === "no_group") A.toast(t("noGroup"), { err: true });
      else {
        U.ls.set(COME_KEY, String(Date.now()));
        A.toast(d.reason === "slow_down" ? t("comeWait", 10) : t("comeSent"));
        if (d.reason !== "slow_down") window.FX.vibrate(30);
      }
      A.updateCounts();
    });
  }
  function comeBtn(cls) {
    var left = comeLeft();
    return '<button type="button" class="' + cls + '" data-hx="come"' + (left ? ' aria-disabled="true" title="' + esc(t("comeWait", Math.ceil(left / 60000))) + '"' : "") + ">" +
      esc(t("comeHere")) + (left ? " · " + Math.ceil(left / 60000) + "′" : "") + "</button>";
  }

  /* ---------- SOS (N) ---------- */
  function sosOn() { return !!(A && A.LIVE && v7 !== false); }   // v7 null = the server has not answered yet (the app started with no network): SOS is never away for that
  function sosBlock(container) {
    if (!sosOn()) return;
    var el = A.el, wrap = el("div", { class: "sos-block" });
    var b = A.btn(t("sos"), "btn-danger btn-block sos-btn", function () {
      if (window.PN && PN.sos) { PN.sos.open(); return; } if (wrap.querySelector(".confirm")) return;   // lane home: the SOS that always goes out (js/sos.js)
      var box = el("div", { class: "confirm" }, [
        el("p", { html: "<b>" + esc(t("sosQ")) + "</b>" }),
        el("p", { class: "muted", text: t("sosInfo") }),
        el("div", { class: "row" }, [
          A.btn(t("cancel"), "btn-small", function () { box.remove(); }),
          A.btn(t("sosYes"), "btn-small btn-danger", function () { box.remove(); sendSos(); })
        ])
      ]);
      wrap.appendChild(box);
    });
    wrap.appendChild(b);
    container.appendChild(wrap);
  }
  var sosBusy = false;
  function sendSos() {
    if (sosBusy) return;
    sosBusy = true;
    A.toast(t("sosGetting"), { id: "sos" });
    A.getPosition({ enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }).then(function (pos) {
      var la = Math.round(pos.coords.latitude * 1e5) / 1e5, ln = Math.round(pos.coords.longitude * 1e5) / 1e5;
      if (!A.inSweden(la, ln)) { A.toastClear("sos"); A.toast(t("outside"), { err: true }); return; }
      return A.invoke("notify-group", { event: "sos", lat: la, lng: ln }).then(function (r) {
        A.toastClear("sos");
        var d = r.data || {};
        if (r.error) A.toast(t("sosFail"), { err: true, ms: 8000 });
        else if (d.reason === "slow_down") A.toast(t("sosSlow"), { err: true });
        else if (d.reason === "no_group") A.toast(t("noGroup"), { err: true });
        else if (d.reason === "bad_location") A.toast(t("outside"), { err: true });
        else { A.toast(t("sosSent"), { ms: 6000 }); window.FX.vibrate([80, 40, 80]); }
      });
    }, function (err) { A.toastClear("sos"); A.locError(err); }).then(function () { sosBusy = false; }, function () { sosBusy = false; });
  }
  var sosMarker = null;
  function showSosLink(s) {
    var p = String(s || "").split(","), la = parseFloat(p[0]), ln = parseFloat(p[1]);
    if (!isFinite(la) || !isFinite(ln) || !A.inSweden(la, ln)) { A.toast(t("linkGone"), { id: "link", urgent: true, ms: 5000 }); return; }
    var show = function () {
      if (sosMarker) A.map.removeLayer(sosMarker);
      sosMarker = L.marker([la, ln], { pane: A.map.getPane("sos") ? "sos" : "markerPane", zIndexOffset: 5000, keyboard: false, title: t("sosHere"),
        icon: L.divIcon({ className: "", iconSize: [0, 0], iconAnchor: [0, 0],
          html: '<div class="sos-mk" data-s="' + esc(s) + '"><span class="sos-ring"></span><span class="sos-dot"></span><span class="sos-lbl">' + esc(t("sosHere")) + "</span></div>" }) });
      sosMarker.on("click", function () { if (window.PN && PN.sos) PN.sos.link(s); });   // lane safe: her card again, with Ring Lisa. Before, a tap took the mark away, and there was no way back
      sosMarker.addTo(A.map);
      A.map.setView([la, ln], 16, { animate: false });
      setTimeout(function () { if (sosMarker) { A.map.removeLayer(sosMarker); sosMarker = null; } }, 60 * 60 * 1000);
    };
    show();
    // A quiet "center on me" at start may move the map: bring the SOS spot back once.
    setTimeout(function () { if (sosMarker && !A.map.getBounds().contains([la, ln])) A.map.setView([la, ln], 16); }, 2500);
  }

  /* ---------- Public hooks (called from app.js through mods()) ---------- */
  window.SOCIAL = {
    titleFor: titleFor, TITLES: TITLES, titlesByBeer: titlesByBeer, sosBlock: function (c) { sosBlock(c); }, applyMeriter: applyMeriter,
    stats: function () { return stats; }, titleProgress: titleProgress, hasTitle: function () { return !!stats; },
    leagueOn: function () { return v7 === true && !off.group_league; },
    drawLeague: drawLeague, openChat: openChat,

    init: function (api) {
      A = api;
      var map = A.map;
      map.createPane("ghosts");
      map.getPane("ghosts").style.zIndex = 380;
      map.getPane("ghosts").style.pointerEvents = "none";
      ghostRenderer = L.canvas({ pane: "ghosts", padding: 0.3 });
      ghostLayer = (window.CLOUDS && window.CLOUDS.layer(map, "ghosts")) || L.layerGroup();   // ☁️ soft clouds (js/clouds.js)
      document.getElementById("btn-ghostpins").addEventListener("click", function () {
        ghostUser = !ghostShown(); applyGhost();
      });
      // Reaction buttons live in popups. Leaflet stops click bubbling at the popup, so listen on each popup.
      map.on("popupopen", function (e) {
        var root = e.popup && e.popup.getElement && e.popup.getElement();
        if (!root || root._olnuRx) return;
        root._olnuRx = true;
        root.addEventListener("click", function (ev) {
          var b = ev.target.closest && ev.target.closest(".rx-btn");
          if (b) { ev.preventDefault(); ev.stopPropagation(); doReact(b); }
        });
      });
      map.on("moveend", U.debounce(function () { loadKings(); applyGhost(); }, 800));
    },
    applyText: function () { applyGhost(); },
    // v13 poll_v2: stats ("me"), reactions (pins[].rx/my_rx) and lifetime totals (pins[].total) in one call.
    onPollData: function (d) {
      if (!d || !Array.isArray(d.pins)) { pollData = false; return; }
      pollData = true;
      if (d.me && d.me.title !== undefined) { statsAt = Date.now(); applyStats(d.me); if (statsDone) { statsDone(); statsDone = null; } }
      var m = {}, tm = {}, mm = {};
      d.pins.forEach(function (p) {
        var key = String(p.id);
        if (p.total != null) tm[key] = Math.max(0, p.total | 0);
        if (p.meriter != null) mm[key] = Math.max(0, p.meriter | 0);
        if (!p.rx && !p.my_rx) return;
        var o = {}, mine = Array.isArray(p.my_rx) ? p.my_rx : [];
        RX.forEach(function (e) {
          var n = Math.max(0, (p.rx || {})[e] | 0);
          if (n || mine.indexOf(e) >= 0) o[e] = { n: n, mine: mine.indexOf(e) >= 0 };
        });
        m[key] = o;
      });
      rx = m; totals = tm; mers = mm; totalsAt = Date.now();
      updateOpenRx();
    },
    // v14: no calls here; the first poll brings the stats (poll_v2 "me"), or onPoll loads them (old server).
    onAuthed: function () {},
    onPoll: function () {
      if (!A) return;
      if (v7 === null && A.authed() && !off.my_stats && Date.now() - statsAt > 60000) loadStats();
      if (v7 !== true) return;
      loadRx(); loadKings(); loadTotals(false); loadGhosts(); applyGhost();
      if (!pollData && Date.now() - statsAt > 5 * 60000) loadStats();
    },
    onBeerAccepted: function (d, o) {
      if (v7 !== true) return;
      if (o && o.precise && !o.ghost && isFinite(d.lat) && isFinite(d.lng)) {
        var bar = window.BARS.nearest(+d.lat, +d.lng);
        if (bar) call("record_bar", { p_bar_id: String(bar.id), p_bar_name: bar.name || null, p_lat: bar.lat, p_lng: bar.lng });
      }
      setTimeout(loadStats, 1500);
      setTimeout(loadKings, 2500);
    },
    hudChipsHTML: function (ctx) {
      var h = "";
      if (stats && stats.meriter != null) {
        // v26: rank chip = title + meriter total + progress bar to the next rank.
        var T = TITLES, at = 0; T.forEach(function (x) { if (stats.meriter >= x[0]) at = x[0]; });
        var pc = stats.nextAt ? Math.max(0, Math.min(100, Math.round(100 * (stats.meriter - at) / Math.max(1, stats.nextAt - at)))) : 100;
        h += '<button type="button" class="hx-chip hx-title hx-title-m" data-hx="badges" aria-label="' + esc(stats.title + " · " + stats.meriter + " meriter. " + titleProgress()) + '">' +
          esc("🎖️ " + stats.title + " · " + stats.meriter + (I.lang === "en" ? " merits" : " meriter")) +
          '<span class="mer-bar" aria-hidden="true"><span style="width:' + pc + '%"></span></span></button>';
      } else if (stats) h += '<button type="button" class="hx-chip hx-title" data-hx="badges">' + esc(t("titleHud", stats.title, stats.total)) + "</button>";
      if (comeOn()) h += comeBtn("hx-chip hx-come");
      return h;
    },
    hudClick: function (action, button) {
      if (action === "come") comeHere(button);
    },
    beerTitleHTML: function (b) {
      if (v7 !== true) return "";
      if (b.friend_name && rankVal(b.id) != null) return '<div class="pp-rank">🎖️ ' + esc(titleFor(rankVal(b.id)).title) + (mers[b.id] != null ? " · " + mers[b.id] + (I.lang === "en" ? " merits" : " meriter") : "") + "</div>";
      if (b.is_mine && stats) return '<div class="pp-rank">🎖️ ' + esc(stats.title) + "</div>";
      return "";
    },
    beerPopupHTML: function (b) { return rxHTML(b); },
    barPopupHTML: function (bar, list) {
      var h = "", n = (list || []).length, c = crowdLevel(n);
      try { if (window.PNCROWD) c = window.PNCROWD.at(bar, list, A && A.checkins ? A.checkins() : []).lv; } catch (e) {}   // fixM T-24: one source (pins + check-ins, hysteresis)
      if (c) h += '<div class="pp-crowd c' + c + '">' + esc(t("crowd" + c)) + "</div>";
      h += kingLineHTML(bar);
      h += barInfoHTML(bar);
      return h;
    },
    barBadgeHTML: function (bar, list, zoom) {
      var h = "";
      if (kings[bar.id]) h += '<span class="bm-king" aria-hidden="true">👑</span>';
      var c = crowdLevel((list || []).length);
      try { if (window.PNCROWD) c = window.PNCROWD.at(bar, list, A && A.checkins ? A.checkins() : []).lv; } catch (e) {}   // fixM T-24
      if (c && zoom >= 16) h += '<span class="bm-crowd c' + c + '">' + esc(t("crowd" + c)) + "</span>";
      return h;
    },
    barIcoHTML: function (bar) { return kings[bar.id] ? '<span class="bi-king" aria-hidden="true">👑</span>' : ""; },
    groupsSheet: function (body) {
      if (!comeOn()) return;
      var b = A.el("button", { type: "button", class: "btn btn-block btn-green", html: esc(t("comeHere")) });
      b.addEventListener("click", function () { comeHere(b); });
      body.appendChild(A.el("div", { class: "row", style: "margin-top:8px" }, [b]));
    },
    groupItem: function (g, wrap, main) {
      if (statusOn()) {
        main.classList.add("gtap");
        main.setAttribute("role", "button"); main.setAttribute("tabindex", "0");
        main.setAttribute("aria-label", (g.name || "") + " — " + t("members"));
        main.addEventListener("click", function () { showStatus(g); });
        main.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showStatus(g); } });
      }
      if (chatOn()) wrap.appendChild(A.el("div", { class: "row", style: "margin-top:8px" }, [A.btn(t("chat"), "btn-small btn-block", function () { openChat(g); })]));
      if (chatOn()) wrap.appendChild(A.el("div", { class: "row", style: "margin-top:8px" }, [A.btn(t("jamHost"), "btn-small btn-block jam-host", function () { hostJam(g); })]));
    },
    openChatLink: openChatLink,
    showSosLink: function (s) { if (window.PN && PN.sos && PN.sos.link(s)) return; showSosLink(s); }   // lane home: the card with the name and the buttons (js/sos.js); here only the dot on the map
  };
})();
