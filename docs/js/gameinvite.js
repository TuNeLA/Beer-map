/* PintsNow — GAMEINVITE (lane gminvite, owner I-161 / I-162, 17 Dec 2026): a friend opens a game → the gang knows at once.
   window.GAMEINVITE = PN.gameinvite (hooks: init, onAuthed). Plan: pintsnow-ops plan/games/PLAN.md (contract), notify.md §5.
   Server: migration 0556 (game_invite, game_invites_for_me) + notify-group {event:"game", invite_id} (fast path, NOT after_push_q).
   1. announce({sys: "spel"|"party", group, room, game, code}): the Spel / Party lane calls it when a lobby opens (after the open
      RPC answered ok). game_invite() records the invite (limits: 1 per host per 2 min, 6 per group per night), then the host's
      phone asks notify-group to push it at once. Silent for the host (the lobby on screen is the answer to the tap).
   2. In-app pop-up: game_invites_for_me() rides the map poll (onPoll hook: every map poll, min 20 s apart; the app polls at once
      on resume, every 30 s while used). It goes in the poll bundle (app-net.js BUNDLE + 0556 rpc_bundle_allow): 0 extra requests
      (perf gate: <= 3 requests a minute with the app open). A push tap asks once more at once.
      One pop-up per invite (localStorage), through PN.popq (prio social). EXCEPTION to POPUP-RULES 3 (owner I-161: "immediate"):
      idle: false + cap: false = it may show over the map at once (still one at a time, still not in the first 10 s).
      "<Host> öppnade <Spel>" · Gå med · Inte nu. Gå med = straight into the room (PN.spel.openRoom / PN.party.openRoom of the
      Spel / Party lanes; fallback: SPEL.play(join) / PARTY.open(code); last fallback: the group list).
   3. route(url): the push link /?mgame=<group>&room=<room> (Spel) or /?party=<code> (Party) opens the room (moments.js calls it).
   Who gets an invite is decided by the server (members, not the host, not in the room, no block either way, not ghost tonight).
   Missing server (no 0556) = this module turns itself off. No emoji in strings (quality rule). */
(function () {
  "use strict";
  var W = window, A = null, off = false, authed = false, busy = false, lastPoll = 0;
  var POLL_MS = 20000, SEEN = "olnu.gi.seen", SKIP_MS = 120000, POP_MS = 12000;
  var skipRoom = {}, offered = {};
  var S = {
    sv: { pop: "{0} öppnade {1}", popOn: "{0} spelar {1}", join: "Gå med", no: "Inte nu", game: "ett spel", party: "Partyspel",
      cardT: "Spel · {0}", lobby: "Lobby – väntar på spelare · {0} med · Gå med", on: "Pågår – runda {1} · {0} med · Gå med" },
    en: { pop: "{0} opened {1}", popOn: "{0} is playing {1}", join: "Join", no: "Not now", game: "a game", party: "Party game",
      cardT: "Game · {0}", lobby: "Lobby – waiting for players · {0} in · Join", on: "Playing – round {1} · {0} in · Join" }
  };
  var NAMES = {
    sv: { kort: "Skämskort", vem: "Vem i gänget?", aldrig: "Jag har aldrig", hellre: "Hellre eller?", quiz: "Gängkollen",
      imposter: "Imposter", survivor: "Östra lägret", hatten: "Namn i hatten", flocken: "Flocken", vagen: "Radarn" },
    en: { kort: "Shame Cards", vem: "Who in the gang?", aldrig: "Never have I ever", hellre: "Would you rather?", quiz: "Gang quiz",
      imposter: "Imposter", survivor: "Survivor", hatten: "Names in the hat", flocken: "The herd", vagen: "The radar" }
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

  /* ---------- seen (one pop-up per invite; kept 12 h, max 60) ---------- */
  function seenGet() { try { var o = JSON.parse(localStorage.getItem(SEEN) || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } }
  function seenAdd(id) {
    var o = seenGet(), t = now(); o[String(id)] = t;
    var ks = Object.keys(o).filter(function (k) { return t - o[k] < 12 * 3600e3; }).sort(function (a, b) { return o[b] - o[a]; }).slice(0, 60), n = {};
    ks.forEach(function (k) { n[k] = o[k]; });
    try { localStorage.setItem(SEEN, JSON.stringify(n)); } catch (e) {}
  }
  function isSeen(id) { return seenGet()[String(id)] != null; }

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
      return d;
    }, function () { return { ok: false, reason: "error" }; });
  }

  /* ---------- open a room (pop-up tap, push link, room card) ---------- */
  function open(o) {
    o = o || {};
    var g = gid(o.group), grp = { id: g, name: o.name || "" };
    if (o.room) skipRoom[String(o.room)] = now() + SKIP_MS;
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
  // a push link has no game id: ask the group's live room (spel_group), then join it (or go back in when I am in it)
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

  /* ---------- 3. push link ---------- */
  function route(url) {
    var q; try { q = new URL(url, location.href).searchParams; } catch (e) { return false; }
    var g = q.get("mgame"), room = q.get("room"), pc = q.get("party");
    if (uuid(g)) {
      open({ sys: "spel", group: g, room: uuid(room) ? room : null });
      setTimeout(function () { poll(true); }, 4000);
      return true;
    }
    if (pc && /^[A-Za-z]{4}$/.test(pc) && (W.PN && W.PN.party && W.PN.party.openRoom)) {
      open({ sys: "party", code: pc.toUpperCase() });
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
  function showPop(x) {
    if (!A || !A.toast || !stillGood(x)) return false;
    seenAdd(x.id);
    var el = A.toast(popText(x), { id: "gi-" + x.id, ms: POP_MS, cls: "gi-pop",
      action: { label: T("join"), fn: function () { open({ sys: x.sys, group: x.group_id, name: x.group_name, room: x.room, code: x.code, game: x.game }); } } });
    if (el && el.nodeType === 1 && !el.querySelector(".gi-no")) {
      var yes = el.querySelector("button");
      if (yes) yes.classList.add("btn-amber");   // the main action stands out (amber = the app's action colour)
      var no = document.createElement("button");
      no.type = "button"; no.className = "btn btn-small btn-ghost gi-no"; no.textContent = T("no");
      no.onclick = function () { el.remove(); };
      el.appendChild(no);
      el.setAttribute("data-gi", String(x.id));
    }
    return el;
  }
  function offer(x) {
    if (!x || !x.id || offered[x.id] || !stillGood(x)) return;
    offered[x.id] = 1;
    var t = Date.parse(x.expires_at || "") || (now() + 45 * 60e3);
    var P = W.PN && W.PN.popq;
    if (!P) { showPop(x); return; }
    P.offer({ key: "gi:" + x.id, prio: "social", idle: false, cap: false, ms: POP_MS, wait: Math.max(5000, t - now()), what: "gameinvite " + x.game,
      show: function () { return showPop(x) || false; } });
  }
  function poll(force) {
    if (!A || !A.rpc || off || !authed || A.LIVE === false || busy || document.hidden) return Promise.resolve(null);
    if (!force && now() - lastPoll < POLL_MS - 1000) return Promise.resolve(null);
    busy = true; lastPoll = now();
    return Promise.resolve(A.rpc("game_invites_for_me")).then(function (r) {
      busy = false;
      if (r && r.error) { if (missing(r.error)) off = true; return null; }
      var d = data(r) || {}, list = Array.isArray(d.list) ? d.list : [];
      list.slice().reverse().forEach(offer);   // oldest first: the newest waits behind it (popq: one at a time)
      return list;
    }, function () { busy = false; return null; });
  }
  // a push tap while the app is open: the room opens through route(); skip a pop-up for that room, then ask again
  try {
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", function (e) {
      var d = e.data || {};
      if (d.type !== "olnu-open" || !d.url) return;
      try { var q = new URL(d.url, location.href).searchParams, rm = q.get("room"); if (uuid(rm)) skipRoom[rm] = now() + SKIP_MS; } catch (x) {}
      if (/[?&](mgame|party)=/.test(String(d.url))) setTimeout(function () { poll(true); }, 3000);
    });
  } catch (e) {}

  var api = {
    init: function (a) { A = a; },
    onAuthed: function () { authed = true; },
    onPoll: function () { poll(false); },   // the map poll (bundled): no own timer, no own visibilitychange poll
    announce: announce, open: open, route: route, roomLine: roomLine, poll: function () { return poll(true); },
    _state: function () { return { off: off, authed: authed, lastPoll: lastPoll, seen: Object.keys(seenGet()).length, offered: Object.keys(offered) }; },
    _reset: function () { offered = {}; skipRoom = {}; lastPoll = 0; try { localStorage.removeItem(SEEN); } catch (e) {} }
  };
  W.GAMEINVITE = api;
  (W.PN = W.PN || {}).gameinvite = api;
  if (W.PN) PN.mod("GAMEINVITE");
})();
