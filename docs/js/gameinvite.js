/* PintsNow — GAMEINVITE (lane gminvite, owner I-161 / I-162, 17 Dec 2026): a friend opens a game → the gang knows at once.
   window.GAMEINVITE = PN.gameinvite (hooks: init, onAuthed, onPoll). Plan: pintsnow-ops plan/games/PLAN.md (contract), notify.md §5.
   Server: migration 0556 (game_invite, game_invites_for_me) + 0558 (a2deliv: reqs, game_mute, "Kör igen") + notify-group
   {event:"game", invite_id} (fast path, NOT after_push_q).
   1. announce({sys: "spel"|"party", group, room, game, code}): the Spel / Party lane calls it when a lobby opens (after the open
      RPC answered ok, and on "Kör igen"). game_invite() records the invite, then the host's phone asks notify-group to push it at
      once. Silent for the host (the lobby on screen is the answer to the tap), except night_cap: one line, never a silent drop.
   2. In-app pop-up: game_invites_for_me() rides the map poll (onPoll hook: every map poll, min 20 s apart; the app polls at once
      on resume, every 30 s while used). It goes in the poll bundle (app-net.js BUNDLE + 0556 rpc_bundle_allow): 0 extra requests.
      A push that reaches a visible app (sw.js sends "olnu-push", no OS notice) asks at once.
      One pop-up per invite (localStorage), through PN.popq prio "live" (a2deliv T15-01, owner exception I-161 "immediate",
      POPUP-RULES 3): no idle wait, not in the 3-per-10-min budget, not dropped after 60 s, over any screen; one at a time.
      "<Host> öppnade <Spel>" · Gå med · Inte nu. Gå med = straight into the room (PN.spel.openRoom / PN.party.openRoom).
      The 2nd "Inte nu" for one group in 12 h offers "Tysta spel från <grupp>?" (game_mute, 0558; never automatic).
      When the pop-up shows or the room opens, the OS notice of the same room (tag olnu-spel-<room>) is closed (T15-03).
   3. A live-game banner over the dock while a lobby of my gang is open (T14-03 / T20-01 / T15-01 net): "<Host> väntar i <Spel>"
      · Gå med · ✕ (= not for this room). It goes away when the room closes or I am in it.
   4. Join requests for the HOST from any screen (T14-01): 0558 adds reqs (rooms I host) to the same poll read. Spel: the Spel
      lane's pop-up (SPEL._reqPop: Släpp in / Inte nu). Party: "<Namn> vill vara med" · Visa (the host card is in the room).
   4b. "Spela?" (r-games R-39): 3 of us at the same bar (my check-in + 2 friends' check-ins) and no game on = ONE small card over the
      dock, once per check-in of mine, through PN.popq prio "social" (idle map only, in the budget). Spela = the hub of the group
      they are in. Never over a game, never in the first poll. Information only.
   5. route(url): the push link /?mgame=<group>&room=<room> (Spel) or /?party=<code> (Party). The server is asked first: a live
      room opens; a room that is gone shows "Spelet är slut" (T15-07), never the game picker.
   Who gets an invite is decided by the server (members, not the host, not in the room, no block either way, not ghost tonight,
   not muted). Missing server (no 0556) = this module turns itself off. No emoji in strings (quality rule). */
(function () {
  "use strict";
  var W = window, A = null, off = false, authed = false, busy = false, lastPoll = 0;
  var POLL_MS = 20000, SEEN = "olnu.gi.seen", NOS = "olnu.gi.no", SKIP_MS = 120000, POP_MS = 12000;
  var skipRoom = {}, offered = {}, banHide = {}, reqSeen = {}, lastList = [];
  var S = {
    sv: { pop: "{0} öppnade {1}", popOn: "{0} spelar {1}", join: "Gå med", no: "Inte nu", game: "ett spel", party: "Partyspel",
      cardT: "Spel · {0}", lobby: "Lobby – väntar på spelare · {0} med · Gå med", on: "Pågår – runda {1} · {0} med · Gå med",
      banT: "{0} väntar i {1}", banOn: "{0} spelar {1}", banLobby: "Spel i {0} · lobby öppen", banRun: "Spel i {0} · pågår", banX: "Inte för det här spelet",
      req: "{0} vill vara med i {1}", see: "Visa", cap: "Inbjudan skickades inte: gruppen har öppnat många spel i kväll.",
      muteQ: "Tysta spel från {0}?", mute: "Tysta", muted: "Spel från {0} är tystade. Slå på igen under Om gruppen.",
      endT: "Spelet är slut", endP: "Inbjudan gäller inte längre. Spelet har stängt.", mapT: "Spel", mapSub: "Spela med gruppen", toGroup: "Till grupperna", openGames: "Öppna spel", ok: "OK", gang: "gruppen",
      playT: "Spela?", playS: "{0} och {1} är också på {2}.", playM: "{0} och {1} till är också på {2}.", playB: "Spela", playX: "Inte nu" },
    en: { pop: "{0} opened {1}", popOn: "{0} is playing {1}", join: "Join", no: "Not now", game: "a game", party: "Party game",
      cardT: "Game · {0}", lobby: "Lobby – waiting for players · {0} in · Join", on: "Playing – round {1} · {0} in · Join",
      banT: "{0} is waiting in {1}", banOn: "{0} is playing {1}", banLobby: "Game in {0} · lobby open", banRun: "Game in {0} · playing", banX: "Not for this game",
      req: "{0} wants to join {1}", see: "Show", cap: "Invite not sent: the group has opened many games tonight.",
      muteQ: "Mute games from {0}?", mute: "Mute", muted: "Games from {0} are muted. Turn them on again under About the group.",
      endT: "The game is over", endP: "The invite is no longer valid. The game has closed.", mapT: "Games", mapSub: "Play with the group", toGroup: "To the groups", openGames: "Open games", ok: "OK", gang: "the group",
      playT: "Play?", playS: "{0} and {1} are at {2} too.", playM: "{0} and {1} more are at {2} too.", playB: "Play", playX: "Not now" }
  };
  var NAMES = {
    sv: { kort: "Skämskort", vem: "Vem i gänget?", aldrig: "Jag har aldrig", hellre: "Hellre eller?", quiz: "Gängkollen",
      imposter: "Imposter", survivor: "Östra lägret", hatten: "Bluffen", flocken: "Flocken", vagen: "Radarn" },
    en: { kort: "Shame Cards", vem: "Who in the gang?", aldrig: "Never have I ever", hellre: "Would you rather?", quiz: "Gang quiz",
      imposter: "Imposter", survivor: "Survivor", hatten: "The bluff", flocken: "The herd", vagen: "The radar" }
  };
  function en() { var I = W.I18N; return !!(I && I.lang === "en"); }
  function T(k) {
    var v = (en() ? S.en : S.sv)[k], a = Array.prototype.slice.call(arguments, 1);
    return String(v == null ? k : v).replace(/\{(\d)\}/g, function (m, i) { return a[i] != null ? a[i] : ""; });
  }
  function gameName(id, sys) { var n = (en() ? NAMES.en : NAMES.sv)[id]; return n || (sys === "party" ? T("party") : T("game")); }
  function data(r) { return r && !r.error ? (A && A.parseData ? A.parseData(r.data) : r.data) : null; }
  function missing(e) { return !!(e && (e.code === "PGRST202" || e.code === "42883" || /could not find the function|does not exist/i.test(e.message || ""))); }
  function uuid(x) { return typeof x === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x); }
  function gid(g) { return g && typeof g === "object" ? String(g.id || "") : String(g || ""); }
  function now() { return Date.now(); }
  function ls(k) { try { var o = JSON.parse(localStorage.getItem(k) || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } }
  function lsSet(k, o) { try { localStorage.setItem(k, JSON.stringify(o)); } catch (e) {} }

  /* ---------- seen (one pop-up per invite; kept 12 h, max 60) ---------- */
  function seenGet() { return ls(SEEN); }
  function seenAdd(id) {
    var o = seenGet(), t = now(); o[String(id)] = t;
    var ks = Object.keys(o).filter(function (k) { return t - o[k] < 12 * 3600e3; }).sort(function (a, b) { return o[b] - o[a]; }).slice(0, 60), n = {};
    ks.forEach(function (k) { n[k] = o[k]; });
    lsSet(SEEN, n);
  }
  function isSeen(id) { return seenGet()[String(id)] != null; }

  /* ---------- T15-03: close the OS notice of a room (the pop-up or the room is the answer now) ---------- */
  function closeNotice(room) {
    if (!uuid(String(room || "")) || !("serviceWorker" in navigator)) return;
    try {
      navigator.serviceWorker.getRegistration().then(function (reg) {
        if (!reg || !reg.getNotifications) return;
        return reg.getNotifications({ tag: "olnu-spel-" + room }).then(function (list) { (list || []).forEach(function (n) { try { n.close(); } catch (e) {} }); });
      }).catch(function () {});
    } catch (e) {}
  }

  /* ---------- 1. announce (host) ---------- */
  function announce(o) {
    o = o || {};
    var g = gid(o.group), room = String(o.room || ""), sys = o.sys === "party" ? "party" : o.sys === "spel" ? "spel" : "";
    if (!A || !A.rpc || off || A.LIVE === false || !uuid(g) || !uuid(room) || !sys) return Promise.resolve({ ok: false, reason: "skip" });
    return Promise.resolve(A.rpc("game_invite", { p_group: g, p_sys: sys, p_room: room, p_game: o.game ? String(o.game).slice(0, 20) : null })).then(function (r) {
      if (r && r.error) { if (missing(r.error)) off = true; return { ok: false, reason: "error" }; }
      var d = data(r) || {};
      if (d.ok && d.id && A.invoke) {
        try { A.invoke("notify-group", { event: "game", invite_id: +d.id }); } catch (e) {}   // fast path: push at once (fire and forget)
      }
      if (d.reason === "night_cap" && A.toast) A.toast(T("cap"), { id: "gi-cap", ms: 6000, urgent: true });   // T14-02: never a silent drop
      return d;
    }, function () { return { ok: false, reason: "error" }; });
  }

  /* ---------- open a room (pop-up tap, push link, room card, banner) ---------- */
  function open(o) {
    o = o || {};
    var g = gid(o.group), grp = { id: g, name: o.name || "" };
    if (o.room) { skipRoom[String(o.room)] = now() + SKIP_MS; closeNotice(o.room); }
    banner();
    var P = W.PN || {};
    try {
      if (o.sys === "party") {
        if (P.party && typeof P.party.openRoom === "function" && o.code) { P.party.openRoom(o.code); return true; }
        if (W.PARTY && W.PARTY.open && (o.code || o.room)) { W.PARTY.open({ code: o.code || null, room: o.code ? null : o.room, group: grp }); return true; }
      } else {
        if (P.spel && typeof P.spel.openRoom === "function" && uuid(g) && o.room) { P.spel.openRoom(g, String(o.room)); return true; }
        if (W.SPEL && W.SPEL.play && uuid(g)) {
          if (o.game) { W.SPEL.play(grp, { join: o.game }); return true; }   // spel_open with no game = join the live room
          spelLookup(grp, o.room); return true;
        }
      }
    } catch (e) { try { console.warn("olnu gameinvite open", e); } catch (x) {} }
    try { if (A && A.showGroups) A.showGroups(); } catch (e) {}   // last fallback: the group list
    return false;
  }
  // no game id: ask the group's live room (spel_group), then join it (or go back in when I am in it)
  function spelLookup(grp, room) {
    if (!A || !A.rpc) { W.SPEL.play(grp, null); return; }
    Promise.resolve(A.rpc("spel_group", { p_group_id: grp.id })).then(function (r) {
      var d = data(r), x = d && d.room;
      if (x && x.is_in) W.SPEL.play(grp, { room: x.id, game: x.game });
      else if (x && x.game && (!room || String(x.id) === String(room))) W.SPEL.play(grp, { join: x.game });
      else W.SPEL.play(grp, null);   // the room is gone: the hub of the group
    }, function () { W.SPEL.play(grp, null); });
  }

  // the group page room card (moments.js roomCard): "Spel · Skämskort" + "Lobby – väntar på spelare · 2 med · Gå med"
  function roomLine(room) {
    room = room || {};
    var lobby = !room.phase || room.phase === "lobby";
    return { t: T("cardT", gameName(room.game, "spel")), s: T(lobby ? "lobby" : "on", room.n | 0, room.round | 0) };
  }

  /* ---------- 5. push link: ask the server first; a closed room = "Spelet är slut" (T15-07) ---------- */
  function ended(g) {
    if (!A || !A.openSheet) { if (A && A.toast) A.toast(T("endT") + ". " + T("endP"), { id: "gi-end", ms: 6000, mine: true }); return; }
    A.openSheet(T("endT"), function (body) {
      var el = A.el || function (t, a) { var e = document.createElement(t); if (a && a.text) e.textContent = a.text; if (a && a.class) e.className = a.class; return e; };
      var box = el("div", { class: "gi-end" });
      box.appendChild(el("p", { class: "gi-end-p", text: T("endP") }));
      var row = el("div", { class: "row gi-end-b" });
      function b(label, cls, fn) { var x = document.createElement("button"); x.type = "button"; x.className = "btn " + cls; x.textContent = label; x.onclick = fn; return x; }
      var hub = uuid(g) && W.SPEL && W.SPEL.open;   // the group's Spel hub (open a new game), else the group list
      row.appendChild(b(T(hub ? "openGames" : "toGroup"), "btn-amber", function () { try { if (A.closeSheet) A.closeSheet(); } catch (e) {} if (hub) W.SPEL.open({ id: g, name: "" }); else if (A.showGroups) A.showGroups(); }));
      row.appendChild(b(T("ok"), "btn-ghost", function () { try { if (A.closeSheet) A.closeSheet(); } catch (e) {} }));
      box.appendChild(row);
      body.appendChild(box);
    }, { now: true });
  }
  function route(url) {
    var q; try { q = new URL(url, location.href).searchParams; } catch (e) { return false; }
    var g = q.get("mgame"), room = q.get("room"), pc = q.get("party");
    if (uuid(g)) {
      if (uuid(room)) closeNotice(room);
      if (!A || !A.rpc) { open({ sys: "spel", group: g, room: uuid(room) ? room : null }); return true; }
      Promise.resolve(A.rpc("spel_group", { p_group_id: g })).then(function (r) {
        if (r && r.error) { open({ sys: "spel", group: g, room: uuid(room) ? room : null }); return; }   // old server / offline: as before
        var x = (data(r) || {}).room;
        if (x && x.id) open({ sys: "spel", group: g, room: x.id, game: x.is_in ? null : x.game });   // live (this room or the next one)
        else ended(g);
      }, function () { open({ sys: "spel", group: g, room: uuid(room) ? room : null }); });
      setTimeout(function () { poll(true); }, 4000);
      return true;
    }
    if (pc && /^[A-Za-z]{4}$/.test(pc) && (W.PN && W.PN.party && W.PN.party.openRoom)) {
      var code = pc.toUpperCase();
      if (!A || !A.rpc) { open({ sys: "party", code: code }); return true; }
      Promise.all([A.rpc("party_mine"), A.rpc("game_invites_for_me")]).then(function (rs) {
        var m = (data(rs[0]) || {}).room, list = (data(rs[1]) || {}).list;
        var live = (m && m.code === code) || (Array.isArray(list) && list.some(function (x) { return x && x.code === code; }));
        var e = (rs[0] && rs[0].error) || (rs[1] && rs[1].error);
        if (live || e) { if (m && m.code === code && m.id) closeNotice(m.id); open({ sys: "party", code: code }); }
        else ended(m && m.group_id);
      }, function () { open({ sys: "party", code: code }); });
      return true;
    }
    return false;
  }

  /* ---------- 2. the in-app pop-up ---------- */
  function popText(x) {
    var host = String(x.host_name || "").slice(0, 24) || "?", game = gameName(x.game, x.sys);
    return T(x.phase && x.phase !== "lobby" ? "popOn" : "pop", host, game);
  }
  function stillGood(x) {
    var t = Date.parse(x.expires_at || "") || 0;
    return !isSeen(x.id) && !(skipRoom[x.room] > now()) && (!t || t > now());
  }
  // "Inte nu": the 2nd one for the same group in 12 h offers to mute games of that group (one line, the answer to that tap)
  function notNow(x) {
    var o = ls(NOS), t = now(), k = String(x.group_id || ""), arr = (o[k] || []).filter(function (s) { return t - s < 12 * 3600e3; });
    arr.push(t); o[k] = arr.slice(-4); lsSet(NOS, o);
    if (arr.length < 2 || !uuid(k) || !A || !A.toast) return;
    var grp = String(x.group_name || "").slice(0, 30) || T("gang");
    A.toast(T("muteQ", grp), { id: "gi-mute", ms: 7000, action: { label: T("mute"), fn: function () {
      mute(k, true).then(function (d) { if (d && d.muted) A.toast(T("muted", grp), { id: "gi-mute", ms: 6000 }); });
    } } });
  }
  function showPop(x) {
    if (!A || !A.toast || !stillGood(x)) return false;
    seenAdd(x.id);
    closeNotice(x.room);
    var el = A.toast(popText(x), { id: "gi-" + x.id, ms: POP_MS, cls: "gi-pop",
      action: { label: T("join"), fn: function () { open({ sys: x.sys, group: x.group_id, name: x.group_name, room: x.room, code: x.code, game: x.game }); } } });
    if (el && el.nodeType === 1 && !el.querySelector(".gi-no")) {
      var yes = el.querySelector("button");
      if (yes) yes.classList.add("btn-amber");   // the main action stands out (amber = the app's action colour)
      var no = document.createElement("button");
      no.type = "button"; no.className = "btn btn-small btn-ghost gi-no"; no.textContent = T("no");
      no.onclick = function () { el.remove(); banHide[x.room] = 1; banner(); notNow(x); };
      el.appendChild(no);
      el.setAttribute("data-gi", String(x.id));
      css(); document.documentElement.classList.add("gi-up");   // over a game room / Förfest (css: #toasts above the overlays)
      setTimeout(function () { if (!document.querySelector("#toasts .gi-pop") && document.documentElement.classList.contains("gi-up")) document.documentElement.classList.remove("gi-up"); banner(); }, POP_MS + 600);
    }
    return el;
  }
  function offer(x) {
    if (!x || !x.id || offered[x.id] || !stillGood(x)) return;
    offered[x.id] = 1;
    var t = Date.parse(x.expires_at || "") || (now() + 45 * 60e3);
    var P = W.PN && W.PN.popq;
    if (!P) { showPop(x); return; }
    P.offer({ key: "gi:" + x.id, prio: "live", ms: POP_MS, wait: Math.max(5000, t - now()), what: "gameinvite " + x.game,
      show: function () { return showPop(x) || false; } });
  }

  /* ---------- 4. join requests for the host (0558 reqs) ---------- */
  function hostReq(q) {
    if (!q || !q.room || !q.k) return;
    var key = q.room + ":" + q.k + ":" + (q.at || "");
    if (reqSeen[key]) return;
    reqSeen[key] = 1;
    if (q.sys === "spel") {
      if (W.SPEL && W.SPEL._reqPop) { W.SPEL._reqPop({ room: q.room, reqs: [{ k: q.k, name: q.name, at: q.at }] }); return; }
    } else if (document.documentElement.classList.contains("pt-on")) return;   // the party room is open: its host card shows it
    var P = W.PN && W.PN.popq, show = function () {
      if (!A || !A.toast) return false;
      return A.toast(T("req", String(q.name || "?").slice(0, 24), gameName(q.game, q.sys)), { id: "gi-req", ms: POP_MS, cls: "gi-pop",
        action: { label: T("see"), fn: function () { open({ sys: q.sys, group: q.group_id, name: q.group_name, room: q.room, code: q.code }); } } });
    };
    if (P) P.offer({ key: "gi-req:" + key, prio: "live", ms: POP_MS, wait: 120000, what: "join request", show: function () { return show() || false; } }); else show();
  }

  /* ---------- 3. the live-game banner (stays while the lobby is open) ---------- */
  var CSS_ID = "gi-css";
  function css() {
    if (document.getElementById(CSS_ID)) return;
    var s = document.createElement("style"); s.id = CSS_ID;
    s.textContent = "html.gi-up body #toasts{z-index:2620 !important}" +
      ".gi-ban{position:fixed;z-index:1004;left:calc(var(--sal,0px) + var(--pn-edge,12px));right:calc(var(--sar,0px) + var(--pn-edge,12px));" +
      "bottom:var(--pn-ban-b,calc(var(--dock-h,180px) + 24px));display:flex;align-items:center;gap:var(--sp-2,8px);min-height:56px;" +
      "padding:var(--sp-2,8px) var(--sp-2,8px) var(--sp-2,8px) var(--sp-3,12px);border-radius:var(--r-lg,16px);background:var(--ds-card);" +
      "color:var(--ds-text);border:1px solid var(--ds-amber);box-shadow:var(--sh-2,none)}" +
      "body.sk-on .gi-ban,body.fm-on .gi-ban,body.chief-on .gi-ban{bottom:calc(var(--pn-ban-b,calc(var(--dock-h,180px) + 24px)) + 64px)}" +
      ".gi-ban-i{flex:0 0 24px;width:24px;height:24px;color:var(--ds-amber-t,var(--ds-amber))}.gi-ban-i svg{width:24px;height:24px}" +
      ".gi-ban-t{flex:1 1 auto;min-width:0;display:flex;flex-direction:column}.gi-ban-t b{font:600 var(--fs-16,16px)/20px var(--ds-sans,inherit);" +
      "overflow-wrap:anywhere}.gi-ban-t small{color:var(--ds-muted);font-size:var(--fs-14,14px);line-height:18px;" +
      "white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gi-play .gi-ban-t small{white-space:normal}.gi-ban .btn{min-height:44px;flex:0 0 auto}" +
      ".gi-ban-x{flex:0 0 44px;width:44px;height:44px;display:grid;place-items:center;background:none;border:0;color:var(--ds-muted);cursor:pointer}" +
      ".gi-ban-x svg{width:20px;height:20px}.gi-end-p{margin:0 0 var(--sp-3,12px)}";
    document.head.appendChild(s);
  }
  function icon(n) { try { return W.PNI && W.PNI.svg ? W.PNI.svg(n) : ""; } catch (e) { return ""; } }
  function banner() {
    var b = document.getElementById("gi-ban"), popUp = document.querySelector("#toasts .gi-pop");
    var x = null;
    lastList.forEach(function (y) {
      if (x || !y || !y.room || banHide[y.room] || skipRoom[y.room] > now()) return;
      var t = Date.parse(y.expires_at || "") || 0; if (t && t < now()) return;
      if (popUp && popUp.getAttribute("data-gi") === String(y.id)) return;   // the pop-up says it now
      x = y;
    });
    if (!x) { if (b) b.remove(); if (document.body.classList.contains("gi-on")) document.body.classList.remove("gi-on"); return; }   // no class write when nothing changes (inst-pw: a body class write re-draws open sheets)
    css();
    var key = x.id + ":" + (x.phase || "");
    if (b && b.getAttribute("data-k") === key) return;
    if (!b) { b = document.createElement("div"); b.id = "gi-ban"; b.className = "gi-ban"; b.setAttribute("role", "status"); document.body.appendChild(b); }
    b.setAttribute("data-k", key); b.setAttribute("data-room", String(x.room));
    var run = x.phase && x.phase !== "lobby", host = String(x.host_name || "").slice(0, 24) || "?", grp = String(x.group_name || "").slice(0, 30) || T("gang");
    b.innerHTML = '<span class="gi-ban-i" aria-hidden="true"></span><span class="gi-ban-t"><b></b><small></small></span>';
    b.querySelector(".gi-ban-i").innerHTML = icon("game");
    b.querySelector("b").textContent = T(run ? "banOn" : "banT", host, gameName(x.game, x.sys));
    b.querySelector("small").textContent = T(run ? "banRun" : "banLobby", grp);
    var go = document.createElement("button"); go.type = "button"; go.className = "btn btn-small btn-amber gi-ban-go"; go.textContent = T("join");
    go.onclick = function () { open({ sys: x.sys, group: x.group_id, name: x.group_name, room: x.room, code: x.code, game: x.game }); };
    var cl = document.createElement("button"); cl.type = "button"; cl.className = "gi-ban-x"; cl.setAttribute("aria-label", T("banX"));
    cl.innerHTML = icon("x") || "&times;";
    cl.onclick = function () { banHide[x.room] = 1; banner(); };
    b.appendChild(go); b.appendChild(cl);
    if (!document.body.classList.contains("gi-on")) document.body.classList.add("gi-on");
  }

  /* ---------- 4b. "Spela?": 3 of us at the same bar (R-39) ---------- */
  var PLAY = "olnu.gi.play", playBusy = false, polls = 0;
  function canon(id) { try { return W.BARS && W.BARS.canonId ? W.BARS.canonId(String(id)) : String(id); } catch (e) { return String(id); } }
  function roomUp() { var c = document.documentElement.classList; return c.contains("sp-on") || c.contains("pt-on") || c.contains("ff-on"); }
  // {bar, name, key, names} when my own check-in and 2+ friends' check-ins (all under 4 h old) are at one bar, else null
  function sameBar() {
    var l = []; try { l = (A.checkins && A.checkins()) || []; } catch (e) {}
    var young = function (c) { var t = Date.parse(c.created_at || ""); return !t || now() - t < 4 * 3600e3; };
    var me = l.filter(function (c) { return c && c.is_mine && c.bar_id && young(c); })[0]; if (!me) return null;
    var id = canon(me.bar_id), names = [];
    l.forEach(function (c) { var n = c && !c.is_mine && c.is_friend && c.bar_id && young(c) && canon(c.bar_id) === id ? String(c.name || "").trim() : ""; if (n && names.indexOf(n) < 0) names.push(n); });
    return names.length < 2 ? null : { bar: id, name: String(me.bar_name || ""), key: id + "|" + String(me.created_at || ""), names: names };
  }
  function playCard() {
    if (playBusy || off || !A || !A.rpc || !W.SPEL || !W.SPEL.open || roomUp() || lastList.length || document.getElementById("gi-play")) return;
    var s = sameBar(); if (!s) return;
    if (ls(PLAY).k === s.key) return;
    playBusy = true;
    myGroups().then(function (gs) {
      if (!gs || !gs.length) { playBusy = false; return null; }
      // the group most of them are in (group_now names); one group = that one
      var list = gs.slice(0, 4), hit = function (g) {
        if (gs.length === 1) return Promise.resolve({ g: g, n: 2 });
        return Promise.resolve(A.rpc("group_now", { p_group_id: g.id })).then(function (r) {
          var d = data(r), m = d && d.out || [];
          return { g: g, n: (Array.isArray(m) ? m : []).filter(function (x) { return x && s.names.indexOf(String(x.name || "").trim()) >= 0; }).length };
        }, function () { return { g: g, n: 0 }; });
      };
      return Promise.all(list.map(hit)).then(function (hs) {
        playBusy = false;
        hs.sort(function (a, b) { return b.n - a.n; });
        var best = hs[0].g, rest = gs.filter(function (g) { return g !== best; }), P = W.PN && W.PN.popq, show = function () { return showPlay(s, [best].concat(rest)); };
        if (P) P.offer({ key: "gi-play", prio: "social", ms: 8000, wait: 120000, what: "play card", show: show }); else show();
      });
    }).catch(function () { playBusy = false; });
  }
  function showPlay(s, gs) {
    var c = sameBar(); if (!c || c.key !== s.key || roomUp() || lastList.length || ls(PLAY).k === s.key) return false;
    lsSet(PLAY, { k: s.key, at: now() });
    css();
    var b = document.createElement("div"); b.id = "gi-play"; b.className = "gi-ban gi-play"; b.setAttribute("role", "status");
    b.innerHTML = '<span class="gi-ban-i" aria-hidden="true"></span><span class="gi-ban-t"><b></b><small></small></span>';
    b.querySelector(".gi-ban-i").innerHTML = icon("game");
    b.querySelector("b").textContent = T("playT");
    b.querySelector("small").textContent = c.names.length === 2 ? T("playS", c.names[0], c.names[1], c.name) : T("playM", c.names[0], c.names.length - 1, c.name);
    var go = document.createElement("button"); go.type = "button"; go.className = "btn btn-small btn-amber gi-ban-go"; go.textContent = T("playB");
    go.onclick = function () { b.remove(); W.SPEL.open({ id: gs[0].id, name: gs[0].name }, { groups: gs }); };
    var x = document.createElement("button"); x.type = "button"; x.className = "gi-ban-x"; x.setAttribute("aria-label", T("playX")); x.innerHTML = icon("x") || "&times;"; x.onclick = function () { b.remove(); };
    b.appendChild(go); b.appendChild(x); document.body.appendChild(b);
    setTimeout(function () { b.remove(); }, 60000);
    return b;
  }
  // my groups for the hub's "Vilken grupp?": the group with most people out first, on a tie the one I played with last; null = no answer
  function myGroups() {
    return Promise.resolve(A.rpc("my_groups", {})).then(function (r) {
      var l = data(r); if (!Array.isArray(l)) return null;
      var last = null; try { last = JSON.parse(localStorage.getItem("olnu.spel.lastg") || "null"); } catch (e) {}
      return l.filter(function (g) { return g && g.id && !g.dm && !g.is_dm && !g.hidden; }).map(function (g) { return { id: g.id, name: g.name || "", out: g.active_count | 0 }; })
        .sort(function (a, b) { return b.out - a.out || (b.id === last) - (a.id === last); });
    }, function () { return null; });
  }

  // A forced ask (a push came, the app was opened from a notice) while the map poll is on its way: that answer can be older than
  // the invite, so ask once more after it. It was dropped before: the pop-up came up to 20 s late.
  var flight = null, again = null;
  function poll(force) {
    if (!A || !A.rpc || off || !authed || A.LIVE === false || document.hidden) return Promise.resolve(null);
    if (busy) return !force ? Promise.resolve(null) : again || (again = flight.then(function () { again = null; return poll(true); }));
    if (!force && now() - lastPoll < POLL_MS - 1000) return Promise.resolve(null);
    busy = true; lastPoll = now();
    return flight = Promise.resolve(A.rpc("game_invites_for_me")).then(function (r) {
      busy = false;
      if (r && r.error) { if (missing(r.error)) off = true; return null; }
      var d = data(r) || {}, list = Array.isArray(d.list) ? d.list : [];
      lastList = list;
      list.slice().reverse().forEach(offer);   // oldest first: the newest waits behind it (popq: one at a time)
      (Array.isArray(d.reqs) ? d.reqs : []).forEach(hostReq);
      banner();
      if (++polls > 1) playCard();   // not on the first poll: the map comes first
      return list;
    }, function () { busy = false; return null; });
  }

  /* ---------- muted groups (0558 game_mutes_mine: a READ name, so warm.js keeps its cache; cached 60 s) ---------- */
  var mutedAt = 0, mutedP = null;
  function muted(group) {
    var g = gid(group);
    if (!A || !A.rpc || !uuid(g)) return Promise.resolve(null);
    if (!mutedP || now() - mutedAt > 60000) {
      mutedAt = now();
      mutedP = Promise.resolve(A.rpc("game_mutes_mine")).then(function (r) {
        if (r && r.error) return null;   // old server (no 0558): no switch
        var d = data(r) || {}; return Array.isArray(d.groups) ? d.groups.map(String) : null;
      }, function () { return null; });
    }
    return mutedP.then(function (l) { return l ? l.indexOf(g) >= 0 : null; });
  }
  /* ---------- mute games of a group (0558 game_mute): on true / false (a write; null = read, not used by the app) ---------- */
  function mute(group, on) {
    var g = gid(group);
    if (!A || !A.rpc || !uuid(g)) return Promise.resolve(null);
    return Promise.resolve(A.rpc("game_mute", { p_group: g, p_on: on == null ? null : !!on })).then(function (r) {
      if (r && r.error) return missing(r.error) ? null : { ok: false };
      var d = data(r) || {};
      mutedP = null;
      if (on && d.muted) { lastList = lastList.filter(function (x) { return String(x.group_id) !== g; }); banner(); }
      return d;
    }, function () { return { ok: false }; });
  }

  /* ---------- T20-01: "Spel" from the map: a row in the "Min kväll" sheet (the map's top-left chip, pnikv.js calls it) ---------- */
  // A live lobby of my gang = straight in; else the Spel hub at once (r-games R-39: with 2+ groups the hub asks which one on top,
  // with none or no network it still opens: Förfest works without both).
  // row = pnikv.js row(icon, title, sub, onClick), then = its closeThen(fn) (closes the sheet first).
  function ikvRow(row, then) {
    if (!A || A.LIVE === false || off || typeof row !== "function") return null;
    var live = lastList.filter(function (y) { return y && y.room && !(skipRoom[y.room] > now()); })[0];
    var sub = live ? T(live.phase && live.phase !== "lobby" ? "banOn" : "banT", String(live.host_name || "").slice(0, 24) || "?", gameName(live.game, live.sys)) : T("mapSub");
    var go = function () {
      if (live) { open({ sys: live.sys, group: live.group_id, name: live.group_name, room: live.room, code: live.code, game: live.game }); return; }
      if (!A.rpc || !W.SPEL || !W.SPEL.open) { try { if (A.showGroups) A.showGroups(); } catch (e) {} return; }
      myGroups().then(function (gs) { W.SPEL.open(gs && gs[0] ? { id: gs[0].id, name: gs[0].name } : null, { groups: gs }); });
    };
    // r-games: the sheet closes, and the game opens only when the sheet's history step has landed (spel.js OLNU_AFTER_SHEET). On an
    // iPhone that step can come later than closeThen's 80 ms: it closed the games again right after they opened.
    var r = row("game", T("mapT"), sub, W.OLNU_AFTER_SHEET ? function () { W.OLNU_AFTER_SHEET(go, "spel"); } : typeof then === "function" ? then(go) : go);
    if (r && r.setAttribute) { r.setAttribute("data-gi-spel", "1"); if (live) r.classList.add("gi-live"); }
    return r;
  }

  // service worker messages: a push tap while the app is open (the room opens through route()); a push that reached a visible
  // app (sw.js showed no OS notice, T15-03): ask the server at once, the pop-up comes in a second
  try {
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", function (e) {
      var d = e.data || {};
      if (d.type === "olnu-push" && /^olnu-spel-/.test(String(d.tag || ""))) { poll(true); return; }
      if (d.type !== "olnu-open" || !d.url) return;
      try { var q = new URL(d.url, location.href).searchParams, rm = q.get("room"); if (uuid(rm)) skipRoom[rm] = now() + SKIP_MS; } catch (x) {}
      if (/[?&](mgame|party)=/.test(String(d.url))) setTimeout(function () { poll(true); }, 3000);
    });
  } catch (e) {}

  var api = {
    init: function (a) { A = a; },
    onAuthed: function () { authed = true; },
    onPoll: function () { poll(false); },   // the map poll (bundled): no own timer, no own visibilitychange poll
    announce: announce, open: open, route: route, roomLine: roomLine, mute: mute, muted: muted, ikvRow: ikvRow, poll: function () { return poll(true); },
    _state: function () { return { off: off, authed: authed, lastPoll: lastPoll, seen: Object.keys(seenGet()).length, offered: Object.keys(offered), list: lastList.length, reqs: Object.keys(reqSeen) }; },
    _play: function () { polls = 9; playCard(); }, _reset: function () { mutedP = null; polls = 0; try { localStorage.removeItem(PLAY); } catch (e) {} offered = {}; skipRoom = {}; banHide = {}; reqSeen = {}; lastList = []; lastPoll = 0; banner(); try { localStorage.removeItem(SEEN); localStorage.removeItem(NOS); } catch (e) {} }
  };
  W.GAMEINVITE = api;
  (W.PN = W.PN || {}).gameinvite = api;
  if (W.PN) PN.mod("GAMEINVITE");
})();
