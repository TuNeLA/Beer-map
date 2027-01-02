/* PintsNow — 🚘 HÄMTA MIG · 🚗 JAG KÖR IKVÄLL · 🚗 SKJUTS? (owner-approved 2026-11-07; migration 0250; push = notify-group
   {event:"pickup"|"pickup_yes", req_id}, owner deploys). window.SKJUTS, in app.js mods(): init, onAuthed, onPoll, groupItem,
   hudChipsHTML, hudClick (Hämta mig + Jag kör ikväll: personal menu pnikv.js, polishA), statusRow (social.js Medlemmar), ikvNode (pnui.js Ikväll? sheet).
   Research (Life360 / Snap Map live location / Watcher / Circle of 6): one tap, pick who gets it, live position for a fixed
   time with a clear stop, a visible answer ("Jag kommer"), and the emergency number always on screen.
   - 🚘 Hämta mig: picks friends / whole groups (friend_list), position for 30 / 60 / 90 min (default 60) or until ⏹ Stoppa.
     (owner 11 Nov: no big 112 here; "Akut fara? Ring 112" is a small link at the very bottom.) Rate-limited by the server (60 s between, max 6 per 12 h). While it is live
     and the app is open, the position is updated every 30 s (no history: one position, cleared at the end).
   - Receivers: one calm alarm toast per new request, a HUD chip, a sheet with 🗺️ Visa på kartan, 🧭 Vägbeskrivning and
     🙋 Jag kommer / ✋ Kan int'. The asker sees who answered.
   - 🚗 Jag kör ikväll: a status for tonight (resets 05:00). Group page shows "🚗 Kör ikväll: …" + "Skjuts?" per driver,
     Medlemmar shows 🚗 at the name. Never counted as drinking (no beers / drink_log / meriter).
   - A missing RPC (old server) = every part hides. Swedish only. Styles: skjuts.css.
   - lane ride (F1, 0420): with ride_flags.ride_v2 ON, js/ride.js (window.RIDE) takes over "Hämta mig" (all drivers, first
     accept wins, live driver card). This file then polls ride_poll (a superset of pickup_poll) and hands the ride part to
     RIDE.onData. Flag off / old server / no ride.js = everything below works exactly as before.
   - R1-30: the member row shows a neutral role pill "Kör ikväll" (PNI taxi) + a text button "Skjuts?" (like "Lägg till vän").
   - lane ride3 (v3): the fast loop asks RIDE.fast() → {ms, tick}: a live ride polls ride_poll every 2 s (both phones),
     an open request / offer asks the cheap ride_stamp_get every 2 s, a "Jag kör ikväll" driver every 5 s (a change →
     ride_poll at once). Busy back-off (X8.busy) = no fast ticks; an answer with an error re-arms the loop. */
(function () {
  "use strict";
  var U = window.U;
  var A = null, off = false, P = null, pollAt = 0, busy = false, fastT = 0, pingAt = 0, want = null;
  var drv = {}, rows = [], groupWraps = [];
  var POLL_MS = 45000, FAST_MS = 10000, PING_MS = 30000, BUSY_MS = 20000;
  var ERR = {
    no_viewers: "Välj minst en kompis eller grupp.", too_many: "Max 30 personer åt gången.",
    slow_down: "Vänta en liten stund innan du frågar igen.", not_driving: "Hen kör int' längre ikväll.",
    ended: "Förfrågan är redan avslutad.", not_found: "Förfrågan finns inte längre.", not_member: "Du är inte med i gruppen.",
    invalid_answer: "Välj ett svar.", drinking: "Du har loggat dryck ikväll. Då kör du inte bil."   // fixB P-01 (0538 driver_set)
  };
  function esc(s) { return U.esc(s); }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function missing(e) { var m = String((e && (e.code || "")) + " " + (e && e.message || "")); return /PGRST202|42883|does not exist|Could not find the function/i.test(m); }
  function codeOf(e) { var m = String((e && e.message) || ""), x = m.match(/(no_viewers|too_many|slow_down|not_driving|ended|not_found|not_member|invalid_answer|drinking)/); return x ? x[1] : ""; }
  // dbhealth I-138: not_authenticated (driver_set failed 6 times on live, logs1.md 3) = the session ran out. The app's errMsg
  // refreshes the session (reauth) and says so (sv + en), instead of "try again", which can never work.
  function errText(e) {
    try { if (U.errCode(e) === "not_authenticated" && A && A.errMsg) return A.errMsg(e); } catch (x) {}
    return ERR[codeOf(e)] || "Det gick int'. Försök igen.";
  }
  function call(name, params) {
    if (!A || !A.rpc) return Promise.resolve({ data: null, error: { message: "no_api" } });
    return A.rpc(name, params || {}).then(function (r) { r = r || { error: { message: "error" } }; if (r.error && missing(r.error)) off = true; return r; });
  }
  function data(r) { return r && !r.error ? A.parseData(r.data) : null; }
  function push(body) { try { if (A.PUSH_ON && A.invoke) A.invoke("notify-group", body); } catch (e) {} }
  function RD() { var r = window.RIDE; return r && r.on && r.on() ? r : null; }   // lane ride: ride v2 on?
  function busyNow() { try { return !!(window.X8 && window.X8.busy && window.X8.busy()); } catch (e) { return false; } }   // ride3: perf busy back-off
  function pni(n) { try { return window.PNI ? window.PNI.svg(n) : ""; } catch (e) { return ""; } }
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === "text") e.textContent = v; else if (k === "html") e.innerHTML = v; else if (k === "class") e.className = v;
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function hm(iso) { var d = new Date(iso); return isNaN(d) ? "" : ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
  function ago(iso) { var m = Math.round((Date.now() - Date.parse(iso)) / 60000); return !isFinite(m) ? "" : m < 1 ? "nyss" : m < 60 ? m + " min sen" : hm(iso); }
  function myName() { try { return (A.getName && A.getName()) || null; } catch (e) { return null; } }
  function sheetOpen() { try { return A.sheetOpen && A.sheetOpen(); } catch (e) { return false; } }
  // Position: a fresh GPS fix (max 8 s), else what knownPlace() says, else none (the request still goes out, and the answer says so).
  // live = a place that follows me on their map: no exact answer = nothing new goes out (T17 spec B: the car jumped back to an old place).
  function fix(ms, live) {
    return new Promise(function (res) {
      var done = false, fin = function (p) { if (!done) { done = true; res(p && !(p.acc > 100) ? p : live ? null : knownPlace(p)); } };
      setTimeout(function () { fin(null); }, ms || 8000);
      try {
        navigator.geolocation.getCurrentPosition(function (p) { fin({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }); },
          function () { fin(null); }, { enableHighAccuracy: true, timeout: (ms || 8000) - 500, maximumAge: 20000 });
      } catch (e) { fin(null); }
    });
  }
  // No exact GPS answer: where I was in the last 5 min, else the bar where I am checked in (under 3 h), else the rough reading WITH its accuracy.
  // Never the last place that the phone remembers: it can be from yesterday (T17 spec B, 1 Jan 2027).
  function knownPlace(rough) {
    var h0 = null, c = null;
    try { h0 = window.PN.herePlace({ maxAge: 5 * 60e3 }); if (h0) return h0; c = A.myCheckin && A.myCheckin(); } catch (e) {}
    return c && Date.now() - c.at < 3 * 3600e3 && (!rough || U.haversine(c.lat, c.lng, rough.lat, rough.lng) < rough.acc + 100) ? { lat: c.lat, lng: c.lng, acc: 50, bar: c.name } : rough;
  }
  function sos112(body) { try { if (window.SAFETY && window.SAFETY.sos112) { window.SAFETY.sos112(body); return; } } catch (e) {}
    body.appendChild(h("div", { class: "sf-112" }, [h("a", { class: "btn btn-danger btn-block sf-112-btn", href: "tel:112", text: "📞 Ring 112" }),
      h("p", { class: "sf-112-note", text: "Appen larmar inte själv." })])); }
  // followups (owner 11 Nov): a pickup request is not an emergency. No big red 112 at the top of the Hämta mig / Skjuts
  // sheets; ONE small muted link at the very bottom of the sheet. 112 stays big where it belongs (SOS, Följ mig hem, Hem-läge).
  function foot112(body) {
    if (!body || body.querySelector(".pk-112")) return;
    body.appendChild(h("p", { class: "pk-112" }, [h("a", { class: "pk-112-a", href: "tel:112", text: "Akut fara? Ring 112" })]));
  }

  /* ---------- poll ---------- */
  function mineLive() { return P && P.mine && P.mine.live ? P.mine : null; }
  function incomingLive() { return P ? (P.incoming || []).filter(function (x) { return x.live; }) : []; }
  function poll(force) {
    if (off || !A || !A.LIVE || busy) return Promise.resolve(P);
    try { if (!A.authed()) return Promise.resolve(P); } catch (e) {}
    if (!force && Date.now() - pollAt < POLL_MS) return Promise.resolve(P);
    busy = true;
    var rd = RD();
    return call(rd ? "ride_poll" : "pickup_poll", rd ? rd.pollArgs() : undefined).then(function (r) {
      busy = false; pollAt = Date.now();
      if (rd && r.error && off) { off = false; rd.off(); return poll(true); }   // lane ride: server without 0420 → the old poll
      var d = data(r); if (!d) { fastLoop(); return P; }   // ride3: busy / timeout answer: keep the fast loop alive
      var prev = P; P = d;
      if (rd) { try { rd.onData(d.ride || null); } catch (e) {} }
      announce(prev);
      fastLoop();
      try { if (A.updateCounts) A.updateCounts(); } catch (e) {}
      repaintOpen();
      if (want) {   // ?pickup=<id> (push tap): a request to me, or my own (answer push)
        var w = (P.incoming || []).filter(function (x) { return String(x.id) === want; })[0];
        if (w) { want = null; incomingSheet(w); } else if (P.mine && String(P.mine.id) === want) { want = null; liveSheet(); }
        else if (RD() && RD().has(want)) { var wi = want; want = null; RD().openId(wi); }   // lane ride
      }
      return P;
    });
  }
  function fastLoop() {
    clearTimeout(fastT); fastT = 0;
    var rd = RD(), plan = rd && rd.fast ? rd.fast() : null;   // ride3: {ms, tick} from ride.js (null = nothing open)
    var ms = plan && plan.ms ? plan.ms : (mineLive() || incomingLive().length || (rd && rd.live()) ? FAST_MS : 0);
    if (!ms) return;
    if (busyNow()) ms = Math.max(ms, BUSY_MS);   // the server is overloaded: the map poll is the probe
    fastT = setTimeout(function () {
      fastT = 0;
      if (document.hidden) { fastLoop(); return; }
      var r2 = RD(), p2 = r2 && r2.fast ? r2.fast() : null;
      var need = p2 && p2.tick && r2.tick ? r2.tick() : Promise.resolve(true);
      need.then(function (go) {
        if (go) return poll(true).then(function () { maybePing(); });
        fastLoop();
      }, function () { fastLoop(); });
    }, ms);
  }
  function maybePing() {
    var m = mineLive(); if (!m || m.kind !== "hamta" || document.hidden || Date.now() - pingAt < PING_MS) return;
    pingAt = Date.now();
    fix(6000, true).then(function (p) { if (p && mineLive()) call("pickup_ping", { p_id: m.id, p_lat: p.lat, p_lng: p.lng, p_acc: p.acc }); });
  }
  // One alarm per new request (seen per id, kept 2 days), "🙋 Lisa kommer!" once per answer for the asker.
  function announce(prev) {
    var seen = lsGet("olnu.pkSeen", {}) || {}, now = Date.now(), ch = false;
    Object.keys(seen).forEach(function (k) { if (now - seen[k] > 2 * 86400000) { delete seen[k]; ch = true; } });
    incomingLive().forEach(function (x) {
      if (seen["i" + x.id]) return; seen["i" + x.id] = now; ch = true;
      if (x.my_ans) return;
      var txt = x.kind === "skjuts" ? "🚗 " + x.name + " undrar: Skjuts?" : "🚘 " + x.name + ": Kan nån hämta mig?";
      A.toast(txt, { id: "pk-in-" + x.id, ms: 12000, urgent: true, cls: "pk-toast", action: { label: "Visa", fn: function () { incomingSheet(x); } } });
      try { if (window.FX && window.FX.vibrate) window.FX.vibrate([30, 60, 30]); } catch (e) {}
    });
    var m = P && P.mine;
    if (m && m.live) (m.answers || []).forEach(function (a) {
      var key = "a" + m.id + ":" + a.name + ":" + a.ans; if (seen[key]) return; seen[key] = now; ch = true;
      if (a.ans === "kommer") A.toast("🙋 " + a.name + " kommer" + (m.kind === "skjuts" ? " och kör dig!" : " och hämtar dig!"), { id: "pk-ans", ms: 8000, urgent: true });
      else if (m.kind === "skjuts") A.toast("✋ " + a.name + " kan int' köra just nu.", { id: "pk-ans", ms: 6000 });
    });
    if (ch) lsSet("olnu.pkSeen", seen);
  }

  /* ---------- 🚘 Hämta mig: start ---------- */
  function openPickup(opts) {
    opts = opts || {};
    if (off || !A || !A.LIVE) return;
    if (RD() && RD().open(opts)) return;   // lane ride: ride v2 request sheet
    if (mineLive() && mineLive().kind === "hamta") { liveSheet(); return; }
    A.openSheet("🚘 Hämta mig", function (body) {
      var box = h("div", { class: "pk" });
      body.appendChild(box); foot112(body);
      box.appendChild(h("p", { class: "pk-lead", text: "Skickar ”Kan nån hämta mig?” och var du är till dem du väljer. De kan svara ”Jag kommer”." }));
      box.appendChild(h("h3", { class: "pk-h", text: "Vem ska få frågan?" }));
      var pick = h("div", { class: "pk-pick" }, [h("p", { class: "pk-muted", text: "…" })]);
      box.appendChild(pick);
      box.appendChild(h("h3", { class: "pk-h", text: "Dela min position i" }));
      var mins = 60, seg = h("div", { class: "pk-seg", role: "radiogroup", "aria-label": "Hur länge" });
      [30, 60, 90].forEach(function (m) {
        var b = h("button", { type: "button", role: "radio", class: "pk-segb", "aria-checked": String(m === mins), text: m + " min" });
        b.addEventListener("click", function () { mins = m; seg.querySelectorAll(".pk-segb").forEach(function (x) { x.setAttribute("aria-checked", String(x === b)); }); });
        seg.appendChild(b);
      });
      box.appendChild(seg);
      var go = h("button", { type: "button", class: "btn btn-amber btn-block pk-go", text: "🚘 Välj minst en", disabled: true });
      box.appendChild(go);
      box.appendChild(h("p", { class: "pk-muted pk-priv", text: "Bara de du väljer ser var du är. Positionen raderas när du stoppar eller när tiden är slut." }));
      var sel = {}, people = [], groups = [];
      if (opts.group) sel["g:" + opts.group.id] = true;
      function n() {
        var set = {};
        groups.forEach(function (g) { if (sel["g:" + g.id]) people.forEach(function (p) { if ((p.groups || []).some(function (x) { return x.id === g.id; })) set[p.key] = 1; }); });
        people.forEach(function (p) { if (sel[p.key]) set[p.key] = 1; });
        return Object.keys(set).length;
      }
      function refresh() {
        var k = n() || groups.filter(function (g) { return sel["g:" + g.id]; }).length; go.disabled = !k;   // ds60: a picked group counts even before its people load
        go.textContent = k ? "🚘 Skicka – " + k + (k === 1 ? " får" : " får") + " frågan" : "🚘 Välj minst en";
        pick.querySelectorAll("[data-sel]").forEach(function (b) { b.setAttribute("aria-pressed", String(!!sel[b.getAttribute("data-sel")])); });
      }
      call("friend_list", { p_name: myName() }).then(function (r) {
        pick.innerHTML = "";
        var d = data(r); if (!d) { pick.appendChild(h("p", { class: "pk-muted", text: "Kunde int' hämta dina kompisar." })); return; }
        people = d.people || []; groups = d.groups || [];
        // ds60: the group you came from is always there; a group with people is never "inga vänner"
        if (opts.group && opts.group.id && !groups.some(function (x) { return String(x.id) === String(opts.group.id); })) groups.unshift({ id: opts.group.id, name: opts.group.name || "Gruppen" });
        if (!people.length && !groups.length) { pick.appendChild(h("p", { class: "pk-muted", text: "Du har inga vänner eller gruppkompisar än. Gå med i en grupp först." })); return; }
        if (groups.length) {
          var gr = h("div", { class: "pk-chips" });
          groups.forEach(function (g) { gr.appendChild(h("button", { type: "button", class: "pk-chip pk-gchip", "data-sel": "g:" + g.id, "aria-pressed": "false", text: "👥 " + g.name,
            onclick: function () { sel["g:" + g.id] = !sel["g:" + g.id]; refresh(); } })); });
          pick.appendChild(gr);
        }
        var pr = h("div", { class: "pk-chips" });
        people.slice(0, 60).forEach(function (p) { pr.appendChild(h("button", { type: "button", class: "pk-chip", "data-sel": p.key, "aria-pressed": "false", text: p.name,
          onclick: function () { sel[p.key] = !sel[p.key]; refresh(); } })); });
        pick.appendChild(pr);
        refresh();
      });
      go.addEventListener("click", function () {
        if (go.disabled) return;
        go.disabled = true; go.textContent = "📡 Hämtar din position…";
        var keys = people.filter(function (p) { return sel[p.key]; }).map(function (p) { return p.key; });
        var gids = groups.filter(function (g) { return sel["g:" + g.id]; }).map(function (g) { return g.id; });
        fix(8000).then(function (p) {
          go.textContent = "Skickar…"; sentBar = (p && p.bar) || ""; sentG = groups.filter(function (g) { return sel["g:" + g.id]; })[0] || null;
          return call("pickup_start", { p_lat: p ? p.lat : null, p_lng: p ? p.lng : null, p_acc: p ? p.acc : null, p_keys: keys, p_group_ids: gids, p_minutes: mins, p_name: myName() });
        }).then(function (r) {
          if (r.error) { A.toast(errText(r.error), { err: true }); refresh(); return; }
          var m = data(r); P = P || { incoming: [] }; P.mine = m;
          push({ event: "pickup", req_id: m.id });
          pingAt = Date.now();
          A.toast("🚘 Skickat till " + (m.n | 0) + ". Håll appen öppen så ser du svaren.", { ms: 5000 });
          liveSheet(); fastLoop();
        });
      });
    });
  }
  function answersEl(m) {
    var ul = h("ul", { class: "pk-ans" });
    var a = m.answers || [];
    if (!a.length) ul.appendChild(h("li", { class: "pk-muted", text: "Väntar på svar…" }));
    a.forEach(function (x) { ul.appendChild(h("li", { class: x.ans === "kommer" ? "yes" : "no", text: (x.ans === "kommer" ? "🙋 " : "✋ ") + x.name + (x.ans === "kommer" ? ": Jag kommer" : ": Kan int'") + " · " + ago(x.at) })); });
    return ul;
  }
  var openBox = null, sentBar = "", sentG = null;   // sentBar = the place that went out is the bar where I am checked in (the GPS did not answer) · sentG = the first group that I asked
  function liveSheet() {
    var m = P && P.mine; if (!m) return;
    A.openSheet(m.kind === "skjuts" ? "🚗 Skjuts?" : "🚘 Hämta mig", function (body) {
      openBox = { kind: "mine", el: h("div", { class: "pk" }) };
      body.appendChild(openBox.el); foot112(body); paintLive();
    });
  }
  function paintLive() {
    var box = openBox && openBox.kind === "mine" ? openBox.el : null; if (!box || !document.body.contains(box)) return;
    var m = P && P.mine; box.innerHTML = "";
    if (!m) return;
    if (m.live) {
      box.appendChild(h("p", { class: "pk-lead", text: m.kind === "skjuts" ? "🚗 Du har frågat " + (m.driver || "föraren") + " om skjuts." : "🚘 Din fråga är skickad till " + (m.n | 0) + (m.n === 1 ? " person." : " personer.") }));
      box.appendChild(h("p", { class: "pk-muted", text: (m.has_pos ? "📍 Din position delas till " : "Gäller till ") + hm(m.ends_at) + "." }));
      if (m.has_pos === false || sentBar) box.appendChild(h("p", { class: "pk-lead pk-where", text: m.has_pos === false ? LL("Vi vet inte var du är. Berätta det i chatten.", "We do not know where you are. Tell them in the chat.")
        : LL("Vi skickar " + sentBar + " som plats. Där checkade du in.", "We send " + sentBar + " as the place. You checked in there.") }));   // T17 spec B (a toast waits behind the sheet: nobody saw it)
      if (m.has_pos === false) box.appendChild(h("button", { type: "button", class: "btn btn-amber btn-block pk-write", text: LL("Skriv var du står", "Write where you stand"), onclick: function () {   // "Skriv var du står" had nowhere to write (review 1 Jan 2027)
        if (sentG && window.SOCIAL && window.SOCIAL.openChat) { window.SOCIAL.openChat({ id: sentG.id, name: sentG.name }); return; } A.closeSheet(); var b = document.getElementById("btn-groups"); if (b) b.click(); } }));
      box.appendChild(answersEl(m));
      box.appendChild(h("button", { type: "button", class: "btn btn-block pk-stop", text: m.kind === "skjuts" ? "⏹ Avbryt frågan" : "⏹ Stoppa – jag har skjuts nu", onclick: function (e) { stop(e.currentTarget); } }));
      box.appendChild(h("p", { class: "pk-muted pk-priv", text: "Håll appen öppen så uppdateras din position och du ser svaren." }));
    } else {
      box.appendChild(h("p", { class: "pk-lead", text: "Avslutad. Positionen är raderad." }));
      box.appendChild(answersEl(m));
    }
  }
  function stop(btn) {
    var m = mineLive(); if (!m) return;
    if (btn) btn.disabled = true;
    call("pickup_stop", { p_id: m.id }).then(function (r) {
      if (r.error) { if (btn) btn.disabled = false; A.toast(errText(r.error), { err: true }); return; }
      m.live = false; m.has_pos = false; paintLive(); fastLoop();
      try { if (A.updateCounts) A.updateCounts(); } catch (e) {}
      A.toast("⏹ Stoppat. Ingen ser din position längre.", { ms: 3500 });
    });
  }

  /* ---------- receiver ---------- */
  function incomingSheet(x) {
    A.openSheet(x.kind === "skjuts" ? "🚗 " + x.name + " undrar: Skjuts?" : "🚘 " + x.name + " vill bli hämtad", function (body) {
      openBox = { kind: "in", id: x.id, el: h("div", { class: "pk" }) };
      body.appendChild(openBox.el); foot112(body); paintIncoming();
    });
  }
  function paintIncoming() {
    var box = openBox && openBox.kind === "in" ? openBox.el : null; if (!box || !document.body.contains(box)) return;
    var x = (P && P.incoming || []).filter(function (y) { return y.id === openBox.id; })[0]; if (!x) return;
    box.innerHTML = "";
    if (!x.live) { box.appendChild(h("p", { class: "pk-lead", text: x.name + " har stoppat frågan." })); return; }
    box.appendChild(h("p", { class: "pk-lead", text: x.kind === "skjuts" ? x.name + " undrar om du kan köra. Svara så ser hen det direkt." : x.name + " frågar om nån kan hämta. Svara så ser hen det direkt." }));
    if (x.lat != null) {
      box.appendChild(h("p", { class: "pk-muted", text: "Position " + (x.pos_at ? ago(x.pos_at) : "") + (x.acc ? " · ±" + x.acc + " m" : "") }));
      box.appendChild(h("div", { class: "pk-row" }, [
        h("button", { type: "button", class: "btn pk-map", text: "🗺️ Visa på kartan", onclick: function () { try { A.flyTo(x.lat, x.lng, 17); } catch (e) {} } }),
        h("a", { class: "btn pk-dir", href: "https://www.google.com/maps/dir/?api=1&destination=" + (+x.lat).toFixed(5) + "," + (+x.lng).toFixed(5), target: "_blank", rel: "noopener", text: "🧭 Vägen dit" })]));
    } else box.appendChild(h("p", { class: "pk-muted", text: "Ingen position skickad. Skriv till " + x.name + " i chatten." }));
    if ((x.coming | 0) > 0) box.appendChild(h("p", { class: "pk-coming", text: x.coming + (x.coming === 1 ? " kommer redan" : " kommer redan") }));
    var yes = h("button", { type: "button", class: "btn btn-amber pk-yes" + (x.my_ans === "kommer" ? " on" : ""), "aria-pressed": String(x.my_ans === "kommer"), text: "🙋 Jag kommer" });
    var no = h("button", { type: "button", class: "btn pk-no" + (x.my_ans === "kan_inte" ? " on" : ""), "aria-pressed": String(x.my_ans === "kan_inte"), text: "✋ Kan int'" });
    yes.addEventListener("click", function () { answer(x, "kommer", yes); });
    no.addEventListener("click", function () { answer(x, "kan_inte", no); });
    box.appendChild(h("div", { class: "pk-row pk-answer" }, [yes, no]));
    box.appendChild(h("p", { class: "pk-muted", text: "Gäller till " + hm(x.ends_at) + "." }));
  }
  function answer(x, ans, btn) {
    btn.disabled = true;
    call("pickup_answer", { p_id: x.id, p_ans: ans }).then(function (r) {
      btn.disabled = false;
      if (r.error) { A.toast(errText(r.error), { err: true }); return; }
      x.my_ans = ans; if (ans === "kommer") { x.coming = (x.coming | 0) + 1; push({ event: "pickup_yes", req_id: x.id }); }
      paintIncoming();
      A.toast(ans === "kommer" ? "🙋 " + x.name + " ser att du kommer. Kör försiktigt!" : "Okej, " + x.name + " ser ditt svar.", { ms: 3500 });
    });
  }
  function repaintOpen() { if (!openBox) return; if (openBox.kind === "mine") paintLive(); else paintIncoming(); }

  /* ---------- 🚗 Jag kör ikväll ---------- */
  function driving() { return !!(P && P.driving); }
  function setDriver(on, btn) {
    try { if (on && window.LASK && window.LASK.driverBlock && window.LASK.driverBlock()) return; } catch (e) {}   // fixB P-01: drinks logged tonight = no driver mode (lask.js sheet)
    if (btn) btn.disabled = true;
    call("driver_set", { p_on: !!on }).then(function (r) {
      if (btn) btn.disabled = false;
      if (r.error) { A.toast(errText(r.error), { err: true }); return; }
      P = P || { incoming: [] }; P.driving = !!on;
      drv = {};   // group lists reload
      A.toast(on ? "🚗 Du kör ikväll. Gänget ser 🚗 vid ditt namn." : "🚗 Av. Du kör int' ikväll.", { ms: 3500 });
      paintIkv(); refreshGroups(); fastLoop();   // ride3: a driver who turns "Jag kör" on starts the 5 s offer check
      try { if (window.LASK && window.LASK.sync) window.LASK.sync(); } catch (e) {}   // ride3: LÄSK! / ANNAT hidden at once
      try { if (A.updateCounts) A.updateCounts(); } catch (e) {}
    });
  }
  var ikvEl = null;
  function ikvNode() {
    if (off || !A || !A.LIVE) return null;
    ikvEl = h("div", { class: "ds-card pk-ikv" });
    paintIkv();
    if (!P) poll(true);
    return ikvEl;
  }
  function paintIkv() {
    if (!ikvEl) return;
    var on = driving();
    ikvEl.innerHTML = "";
    var sw = h("button", { type: "button", class: "switch", role: "switch", "aria-checked": String(on), "aria-label": "Jag kör ikväll" });
    sw.addEventListener("click", function () { setDriver(!driving(), sw); });
    ikvEl.appendChild(h("div", { class: "toggle-row pk-ikv-row" }, [h("span", { class: "pk-ikv-t" }, [h("b", { text: "🚗 Jag kör ikväll" }),
      h("small", { text: "Gänget ser 🚗 vid ditt namn och kan fråga om skjuts. Räknas aldrig som dryck. Nollställs kl 05." })]), sw]));
    try { var ex = RD() && RD().ikvExtra(on); if (ex) ikvEl.appendChild(ex); } catch (e) {}   // lane ride: car note + the ÖL! rule
  }

  /* ---------- group page + Medlemmar ---------- */
  function loadDrivers(g) {
    if (off || !g || !g.id || g.dm || g.ev || g.evg) return Promise.resolve(null);
    var c = drv[g.id];
    if (c && c.p) return c.p;
    if (c && Date.now() - c.at < 60000) return Promise.resolve(c.list);
    c = drv[g.id] = { at: 0, list: c ? c.list : null, p: null };
    c.p = call("drivers_for", { p_group_id: g.id }).then(function (r) {
      c.p = null; c.at = Date.now();
      var d = data(r); c.list = d ? d.drivers || [] : c.list || [];
      paintRows(g.id); paintGroupTiles();
      if (c.list.length) loadLask(g, c);   // sweepH G21
      return c.list;
    });
    return c.p;
  }
  function rideAsk(g, d, btn) {
    if (RD()) { openPickup({ group: g }); return; }   // lane ride: with ride v2 every ask goes to all drivers (Hem-läge row too)
    if (btn) btn.disabled = true;
    fix(5000).then(function (p) {
      if (p && p.acc > 100) p = null;   // this call has no field for the accuracy: a rough place would look exact
      return call("ride_ask", { p_group_id: g.id, p_k: d.k, p_lat: p ? p.lat : null, p_lng: p ? p.lng : null, p_name: myName() });
    }).then(function (r) {
      if (btn) btn.disabled = false;
      if (r.error) { A.toast(errText(r.error), { err: true }); return; }
      var m = data(r); P = P || { incoming: [] }; P.mine = m;
      push({ event: "pickup", req_id: m.id });
      A.toast("🚗 Du har frågat " + d.name + " om skjuts. Svaret syns här.", { ms: 5000, action: { label: "Visa", fn: liveSheet } });
      fastLoop();
    });
  }
  function groupItem(g, wrap) {
    if (off || !A || !A.LIVE || !g || !g.id || g.dm || g.ev || g.evg || !wrap) return;
    var t = wrap.querySelector(":scope > .skj-gi");
    if (!t) {
      t = h("div", { class: "skj-gi", "data-gp": "1", hidden: true });
      t.style.order = "12";
      wrap.appendChild(t);
    }
    t.__g = g;
    if (groupWraps.indexOf(t) < 0) groupWraps.push(t);
    loadDrivers(g).then(function () { paintGroupTiles(); });
  }
  function paintGroupTiles() {
    groupWraps = groupWraps.filter(function (t) { return document.body.contains(t); });
    groupWraps.forEach(function (t) {
      var g = t.__g, c = drv[g.id], list = (c && c.list) || [];
      // sweepH G21: draw again only when what it shows changes (drivers, my ride mode, LÄSK! counts): a 2nd answer with the same
      // content must not rebuild the card (inst-pw: nothing pops in after the page showed)
      var sig = JSON.stringify([!!RD(), list.map(function (d) { return [d.k, d.name, d.is_me, laskN(g.id, d)]; })]);
      if (t.__sig === sig && (t.firstChild || !list.length)) return;
      t.__sig = sig;
      t.innerHTML = "";
      if (!list.length) { t.hidden = true; return; }
      t.hidden = false;
      var row = h("div", { class: "skj-card live" }, [h("span", { class: "skj-ic", "aria-hidden": "true", html: pni("taxi") }),
        h("span", { class: "skj-txt" }, [h("b", { text: "Kör ikväll" }), h("small", {}, namesWithLask(g.id, list))])]);   // sweepH G21: + LÄSK! count
      var btns = h("span", { class: "skj-btns" });
      if (RD() && list.some(function (d) { return !d.is_me; })) {   // lane ride: one request to every driver, not one per driver
        btns.appendChild(h("button", { type: "button", class: "btn btn-small skj-ask", text: "Hämta mig", onclick: function (e) { e.stopPropagation(); openPickup({ group: g }); } }));
        row.appendChild(btns); t.appendChild(row); return;
      }
      list.filter(function (d) { return !d.is_me; }).slice(0, 3).forEach(function (d) {
        btns.appendChild(h("button", { type: "button", class: "btn btn-small skj-ask", text: list.filter(function (x) { return !x.is_me; }).length > 1 ? "Skjuts? " + d.name.split(" ")[0] : "Skjuts?", "aria-label": "Fråga " + d.name + " om skjuts",
          onclick: function (e) { e.stopPropagation(); rideAsk(g, d, e.currentTarget); } }));
      });
      row.appendChild(btns);
      t.appendChild(row);
    });
  }
  function refreshGroups() { groupWraps.forEach(function (t) { if (t.__g) loadDrivers(t.__g); }); }
  function statusRow(g, m, row) {
    if (off || !g || !g.id || !m || !row) return;
    rows.push({ g: g.id, m: m, row: row });
    if (rows.length > 300) rows = rows.slice(-150);
    paintRow(g.id, m, row);
    loadDrivers(g);
  }
  function paintRows(gid) { rows = rows.filter(function (x) { return document.body.contains(x.row); }); rows.forEach(function (x) { if (x.g === gid) paintRow(x.g, x.m, x.row); }); }
  function paintRow(gid, m, row) {
    var c = drv[gid], list = (c && c.list) || [];
    var d = list.filter(function (x) { return (m.is_me && x.is_me) || (m.k && x.k === m.k); })[0];
    var tag = row.querySelector(".skj-role"), slot = row.querySelector(".skj-slot");
    if (!d) { if (tag) tag.remove(); if (slot) slot.remove(); return; }
    if (tag) { syncLask(tag, gid, d); return; }
    // R1-30: a neutral role pill like Ägare / Chef (ds53) + a text button like "Lägg till vän" (no one-off blue pill, no emoji)
    var main = row.querySelector(".st-main") || row, roles = main.querySelector(".st-roles");
    if (!roles) { roles = h("span", { class: "st-roles skj-roles" }); var ti = main.querySelector(".st-title"), nm = main.querySelector(".st-name");
      var after = ti || nm; if (after && after.parentNode === main) main.insertBefore(roles, after.nextSibling); else main.appendChild(roles); }
    tag = h("span", { class: "role-b skj-role", html: pni("taxi") + "<span>Kör ikväll</span>" });
    roles.appendChild(tag);
    syncLask(tag, gid, d);   // sweepH G21
    if (!m.is_me) {
      var b = h("button", { type: "button", class: "skj-ask-t", text: "Skjuts?", "aria-label": "Fråga " + (m.name || "") + " om skjuts" });
      b.addEventListener("click", function (e) { e.stopPropagation(); if (RD()) openPickup({ group: { id: gid } }); else rideAsk({ id: gid }, d, b); });
      b.addEventListener("keydown", function (e) { e.stopPropagation(); });
      slot = h("span", { class: "skj-slot" }, [b]);
      if (roles.parentNode) roles.parentNode.insertBefore(slot, roles.nextSibling);
    }
  }

  /* ---------- sweepH G21 (review13 T-41): the LÄSK! count next to the driver's name ----------
     drivers_lask_for (SQL 0548) = {k, n} per driver tonight, read with the driver list (max 1 / min). An old server = only my own
     count (lask.js keeps it on the phone). A drawn glyph (PNI "drink": the tumbler, no alcohol) + the number. A count is
     information only: no praise, no motion, nothing at 0. A.rpc, not call(): a missing drivers_lask_for must not turn SKJUTS off. */
  var laskOff = false;
  function LL(s, e) { try { return window.I18N && I18N.L ? I18N.L(s, e) : s; } catch (x) { return s; } }
  function loadLask(g, c) {
    if (laskOff || !A || !A.rpc || !c || c.lp || (c.lAt && Date.now() - c.lAt < 60000)) return;
    c.lp = A.rpc("drivers_lask_for", { p_group_id: g.id }).then(function (r) {
      c.lp = null; c.lAt = Date.now();
      if (!r || r.error) { if (r && missing(r.error)) laskOff = true; return; }
      var d = A.parseData(r.data) || {}, m = {};
      (Array.isArray(d.drivers) ? d.drivers : []).forEach(function (x) { if (x && x.k) m[x.k] = Math.max(0, x.n | 0); });
      c.lask = m; paintRows(g.id); paintGroupTiles();
    }, function () { c.lp = null; });
  }
  function laskN(gid, d) {
    var c = drv[gid], n = c && c.lask && d.k ? c.lask[d.k] | 0 : 0;
    if (d.is_me) { try { if (window.LASK && window.LASK.tonightN) n = Math.max(n, window.LASK.tonightN() | 0); } catch (e) {} }
    return n;
  }
  function laskBadge(n) {
    if (!(n > 0)) return null;
    return h("span", { class: "skj-lask", role: "img", "aria-label": n + LL(" läsk ikväll", n === 1 ? " soda tonight" : " sodas tonight"), html: pni("drink") + "<b>" + n + "</b>" });
  }
  function namesWithLask(gid, list) {
    var out = [];
    list.forEach(function (d, i) {
      if (i) out.push(", ");
      out.push(d.is_me ? "du" : d.name);
      var b = laskBadge(laskN(gid, d)); if (b) out.push(b);
    });
    return out;
  }
  function syncLask(tag, gid, d) {
    var n = laskN(gid, d), old = tag.parentNode ? tag.parentNode.querySelector(":scope > .skj-lask") : null;
    if (old && old.getAttribute("data-n") === String(n)) return;
    if (old) old.remove();
    var b = laskBadge(n); if (!b || !tag.parentNode) return;
    b.setAttribute("data-n", String(n));
    tag.parentNode.insertBefore(b, tag.nextSibling);
  }

  /* ---------- HUD chip ---------- */
  function chip() {
    var rc = RD() && RD().chip(); if (rc) return rc;   // lane ride
    if (off || !P) return "";
    var inc = incomingLive().filter(function (x) { return x.my_ans !== "kan_inte"; })[0];
    if (inc) return '<button type="button" class="hx-chip pk-chip-hud" data-hx="pk-in:' + esc(String(inc.id)) + '">' + esc((inc.kind === "skjuts" ? "🚗 " + inc.name + ": Skjuts?" : "🚘 " + inc.name + " vill bli hämtad") + (inc.my_ans === "kommer" ? " · du kommer" : "")) + "</button>";
    var m = mineLive();
    if (m) { var y = (m.answers || []).filter(function (a) { return a.ans === "kommer"; }).length;
      return '<button type="button" class="hx-chip pk-chip-hud" data-hx="pk-mine">' + esc((m.kind === "skjuts" ? "🚗 Skjuts? · " : "🚘 Hämta mig · ") + (y ? y + " kommer" : (window.I18N && I18N.L ? I18N.L("väntar på svar", "waiting for answers") : "väntar på svar"))) + "</button>"; }
    return "";
  }

  window.SKJUTS = {
    init: function (api) {
      A = api;
      try { if (window.RIDE) window.RIDE.init(api, { fix: fix, sos112: sos112, driving: driving, setDriver: function (on, b) { setDriver(on, b); },
        force: function () { return poll(true); }, fast: function () { if (!fastT) fastLoop(); } }); } catch (e) {}   // lane ride (ride3: fast = arm the loop if idle)
      document.addEventListener("visibilitychange", function () { if (!document.hidden) poll(true); });
      try { var q = new URLSearchParams(location.search).get("pickup"); if (q && /^\d{1,18}$/.test(q)) want = q; } catch (e) {}
    },
    onAuthed: function () {
      var rd = window.RIDE;
      if (rd && rd.onAuthed) { Promise.resolve(rd.onAuthed()).then(function () { poll(true); }, function () { poll(true); }); return; }   // lane ride: flags first
      poll(true);
    },
    onPoll: function () { var rd = window.RIDE; if (rd && rd.loadFlags) rd.loadFlags(false); poll(false); },
    hudChipsHTML: function () { try { return chip(); } catch (e) { return ""; } },
    hudClick: function (a) {
      a = String(a || "");
      if (RD() && (a.indexOf("rd:") === 0 || (a.indexOf("pk-in:") === 0 && RD().has(a.slice(6))))) { RD().openId(a.indexOf("rd:") === 0 ? a.slice(3) : a.slice(6)); return; }   // lane ride
      if (RD() && a.indexOf("pk-in:") === 0 && !(P && (P.incoming || []).some(function (y) { return String(y.id) === a.slice(6); }))) { want = a.slice(6); poll(true); return; }
      if (a === "pk-mine") liveSheet();
      else if (a.indexOf("pk-in:") === 0) { var x = (P && P.incoming || []).filter(function (y) { return String(y.id) === a.slice(6); })[0]; if (x) incomingSheet(x); }
    },
    groupItem: groupItem,
    // polishA (AUDIT-NAV move 4, owner I-17): "Hämta mig" and "Jag kör ikväll" are my own status, not group actions.
    // They live in the personal menu (top-left Ikväll chip, pnikv.js); the group page keeps "Kör ikväll: N · Skjuts?" (groupItem).
    statusRow: statusRow,
    ikvNode: ikvNode,
    openPickup: openPickup, setDriver: setDriver, driving: driving,
    loadDrivers: loadDrivers, rideAsk: rideAsk,   // bold: Hem-läge sober-friend row
    // tests
    _poll: function () { return P; }, _force: function () { return poll(true); }
  };
})();
