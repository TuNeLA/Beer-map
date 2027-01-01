/* Öl Nu — 🏠 FÖLJ MIG HEM (CONTRACT "📸 KROGBILDER · ☀️ UTEVÄDER · 🏠 FÖLJ MIG HEM · 🔍 HITTA KOMPIS", migration 0141, notify-group v26).
   window.HEMFOLJ, in app.js mods(): init, onAuthed, onPoll, hudChipsHTML, hudClick, openWalkLink. Följ mig hem opens from the personal menu (pnikv.js), not from the group "+" (polishA).
   Entry points (no new map button): the "Ta dig hem" sheet (rundan.js → HEMFOLJ.taxiNode = one row) and the personal menu (pnikv.js).
   - Walker: picks friends / whole groups (friend_list = friends + group-mates only), needs the 🏠 Hemzon home point
     (homezone.js; the exact point stays on this phone, walk_start gets it with 3 decimals = about 100 m, sentHome). walk_start → push {event:"walk"} to the chosen people. GPS watchPosition (high accuracy) while
     the app is open: walk_ping when moved ≥ 10 m or every 15 s. Screen Wake Lock when the browser has it. Inside 60–150 m of
     the exact home point (2 fixes in a row) → walk_end('home') = "✅ Anton ä hemma! 🏠" in the group chat + push {event:"walk_home"}.
     Ends by itself after 2 h (server). A bottom banner (one at a time with the other banners, hidden while the beer-type strip
     is up) shows "🏠 FÖLJ MIG HEM · 1,2 km kvar · 👀 2 följer" + ✅ Hemma + ✕.
   - No saved home (R-32, migration 0616): the walk starts all the same. Nothing about a home leaves the phone, the friends see the
     pin with no line, and the walker taps Hemma when home (no automatic "home"). Old server = "Spara din hemadress först".
   - PWA limit (said in the UI): a web app gets no GPS in the background. iPhone stops at once, Android soon after. Keep the
     app open with the screen on; we keep the screen awake when we can.
   - Viewers: walk_poll (on auth, app poll ≥ 60 s, every 10 s while a walk is live) → moving pin (initial + 🚶), dashed 🏠 line to the
     rounded home point (±100 m, a faint circle), ONE toast per new walk ("📍 Följ"), "✅ Lisa ä hemma!" once, a calm Ikväll chip
     "🏠 Lisa går hem · 800 m kvar" → fly there. No history: the server keeps one position per walk and clears it at the end
     (the rounded home too with migration 0568; before 0568 the 30-day job 0210 took it).
   - Deep link ?walk=<id> (push tap) → fly to the walk. A missing RPC (old server) = every part hides. */
(function () {
  "use strict";
  var U = window.U, I = window.I18N;
  var A = null, off = false, P = null, pollAt = 0, pollBusy = false, tick = null;
  var mine = null, track = null, layers = {}, seenNew = {}, seenHome = {}, wantFly = null;
  var LS_SEEN = "olnu.walkSeen", LS_MINE = "olnu.walkMine", POLL_MS = 60000, FAST_MS = 10000, PING_MS = 15000, MOVE_M = 10;
  var CODES = ["no_viewers", "too_many", "invalid_home", "slow_down", "walk_not_found", "invalid_position", "not_member", "not_authenticated"];
  function sv() { return !I || I.lang !== "en"; }
  function L(s, e) { return sv() ? s : e; }
  function esc(s) { return U.esc(s); }
  var lastPick = {};
  function pick(k, a) { var i = Math.floor(Math.random() * a.length); if (a.length > 1 && i === lastPick[k]) i = (i + 1) % a.length; lastPick[k] = i; return a[i]; }
  function fill(s, o) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }); }
  var T = {
    start: ["🏠 Hemmarschen är igång! {n} kompisar har koll på dig.", "🏠 Eskorten är på plats: {n} följer dig hem.",
      "🏠 Operation Hemfärd startad. Håll appen öppen, soldat!", "🏠 Nu går vi hem. {n} st vakar över dig.", "🏠 Marsch hemåt! Radion är på, {n} lyssnar."],
    homeMsg: ["✅ {n} är hemma! 🏠", "✅ {n} är hemma. Uppdraget slutfört 🏠", "✅ {n} har nått basen. Godnatt! 🏠", "✅ {n} är hemma i tofflorna 🏠",
      "✅ Hemma! {n} är i säkerhet. Över och ut 🏠", "✅ {n} är hemma. Tack för eskorten! 🏠", "✅ {n} är hemma. Dörren är låst, skorna är av 🏠"],
    homeMe: ["✅ Hemma! Bra marscherat, soldat.", "✅ Framme vid basen. Drick ett glas vatten!", "✅ Hemma! Gänget har fått beskedet.",
      "✅ Uppdraget slutfört. Sov gott!", "✅ Hemma. Eskorten är avlöst – tack för ikväll."],
    newWalk: ["🏠 {n} går hem och vill att du har koll.", "🏠 {n} är på väg hem – du är eskort.", "🏠 Bevakning: {n} går hem nu.", "🏠 {n} har startat hemmarschen. Håll ett öga!"],
    homeOther: ["✅ {n} är hemma! 🏠", "✅ {n} har landat hemma.", "✅ {n} är i säkerhet. Bra eskortat!", "✅ {n} är hemma. Du kan sova lugnt."],
    stop: ["🏁 Delningen är avslutad. Ingen ser dig längre.", "🏁 Eskorten avlöst.", "🏁 Hemmarschen avbruten. Nu ser ingen var du är."],
    err: { no_viewers: ["Välj minst en kompis.", "Pick at least one friend."], too_many: ["Max 30 personer.", "Max 30 people."],
      invalid_home: ["Spara din hemadress först (🏠 Hemma-område).", "Save your home first."], slow_down: ["Lugn – vänta lite och försök igen.", "Slow down – try again soon."] }
  };
  function codeOf(err) { var m = String((err && (err.message || err.details || err.hint)) || ""); for (var i = 0; i < CODES.length; i++) if (m.indexOf(CODES[i]) >= 0) return CODES[i]; return "error"; }
  function errText(c) { var x = T.err[c]; return x ? x[sv() ? 0 : 1] : L("Något gick fel. Försök igen.", "Something went wrong."); }
  function call(name, params) {
    if (!A || !A.LIVE || !A.authed() || off) return Promise.resolve({ data: null, error: { message: "off" }, off: true });
    return A.rpc(name, params).then(function (r) {
      if (r.error && U.missing(r.error)) { off = true; r.off = true; }
      return name === "walk_end" && params.p_reason === "home" && r.error && keepHome(params.p_id, r) ? new Promise(function () {}) : r;   // lane offline: "Hemma" is kept, arrive() has nothing more to do
    });
  }
  function push(body) { try { if (A.PUSH_ON && A.invoke) A.invoke("notify-group", body); } catch (e) {} }
  function home() { try { return window.HOMEZONE && window.HOMEZONE.home ? window.HOMEZONE.home() : U.ls.getJSON("olnu.home", null); } catch (e) { return null; } }
  // what leaves the phone: the home with 3 decimals (the server rounds the same way, 0141). Arrival on this phone uses the exact point.
  function sentHome(h) { return { lat: Math.round(h.lat * 1000) / 1000, lng: Math.round(h.lng * 1000) / 1000 }; }
  function dist(d) { return d == null ? "–" : d < 1000 ? Math.round(d / 10) * 10 + " m" : (d / 1000).toFixed(1).replace(".", sv() ? "," : ".") + " km"; }
  function stripUp() { try { return !!(window.OLNU_STRIP && window.OLNU_STRIP.up()); } catch (e) { return false; } }
  function afterStrip(f) { if (window.OLNU_STRIP && window.OLNU_STRIP.after) window.OLNU_STRIP.after(f); else f(); }

  /* ---------- poll ---------- */
  function poll(force) {
    if (off || pollBusy || !A || !A.LIVE || !A.authed() || document.hidden) return;
    var live = (mine && mine.live) || (P && (P.watching || []).some(function (w) { return w.live; }));
    if (!force && Date.now() - pollAt < (live ? FAST_MS - 500 : POLL_MS)) return;
    pollBusy = true; pollAt = Date.now();
    call("walk_poll", {}).then(function (r) {
      pollBusy = false;
      if (r.error) return;
      P = A.parseData(r.data);
      onMine(P.mine || null);
      draw(); notify(); banner();
      try { A.updateCounts(); } catch (e) {}
      if (wantFly) { var w = byId(wantFly); if (w) { wantFly = null; fly(w); } }
      timer();
    });
  }
  function timer() {
    var live = (mine && mine.live) || (P && (P.watching || []).some(function (w) { return w.live; }));
    if (live && !tick) tick = setInterval(function () { poll(false); banner(); }, FAST_MS);
    if (!live && tick) { clearInterval(tick); tick = null; }
  }
  function byId(id) { return P ? (P.watching || []).filter(function (w) { return String(w.id) === String(id); })[0] : null; }
  function seenGet() { return U.ls.getJSON(LS_SEEN, {}) || {}; }
  function seenSet(k) { var s = seenGet(); s[k] = Date.now(); Object.keys(s).forEach(function (x) { if (Date.now() - s[x] > 86400000) delete s[x]; }); U.ls.setJSON(LS_SEEN, s); }

  /* ---------- a rough place is never an exact pin (hard rule in CLAUDE.md; research T17, 1 Jan 2027) ----------
     A reading worse than 100 m goes out rounded to a grid as coarse as itself (js/sos.js blur), with its accuracy. The friends see a ring and the
     words "ungefär här", no pin, no line and no distance. Before: ±800 m was an exact pin, and a wrong house. */
  var ROUGH_M = 100;
  function isRough(acc) { return acc != null && !(acc <= ROUGH_M); }
  function soft(f) { if (!isRough(f.acc)) return f; var b = window.PN.sos.blur(f.lat, f.lng, f.acc); return { lat: b.lat, lng: b.lng, acc: f.acc, at: f.at }; }
  function ringOf(w) { var b = window.PN.sos.blur(w.lat, w.lng, w.acc); b.dy = b.r / 111320; b.dx = b.dy / Math.max(0.1, Math.cos(b.lat * Math.PI / 180)); return b; }   // + the half size of the ring in degrees
  function softPos(pos) {   // the same for a GeolocationPosition
    var c = pos && pos.coords; if (!c || !isRough(c.accuracy)) return pos;
    var s = soft({ lat: c.latitude, lng: c.longitude, acc: c.accuracy }); return { coords: { latitude: s.lat, longitude: s.lng, accuracy: s.acc } };
  }

  /* ---------- viewer: map ---------- */
  function initial(n) { var s = String(n || "?").trim(); return (s[0] || "?").toUpperCase(); }
  function draw() {
    var Lf = window.L; if (!Lf || !A.map) return;
    var live = {};
    ((P && P.watching) || []).forEach(function (w) {
      if (!w.live || w.lat == null || w.lng == null) return;
      live[w.id] = 1;
      var rough = isRough(w.acc), g = layers[w.id], pos = [w.lat, w.lng], hm = w.home_lat != null ? [w.home_lat, w.home_lng] : null, stale = (w.age_s | 0) > 180;
      if (g && g.rough !== rough) { try { g.grp.remove(); } catch (e) {} delete layers[w.id]; g = null; }   // pin <-> ring: draw it new
      var ring = rough ? ringOf(w) : null; if (ring) pos = [ring.lat + ring.dy, ring.lng];   // an old app sent the exact numbers: round them here too. The words stand at the top of the ring, clear of the bars
      if (!g) {
        g = layers[w.id] = { grp: Lf.layerGroup().addTo(A.map), rough: rough };
        if (hm) {
          g.homeC = Lf.circle(hm, { radius: 110, color: "#7fd1ff", weight: 1, opacity: 0.6, fillColor: "#7fd1ff", fillOpacity: 0.08, interactive: false }).addTo(g.grp);
          g.homeM = Lf.marker(hm, { interactive: false, keyboard: false, icon: Lf.divIcon({ className: "hf-home", html: "🏠", iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(g.grp);
          if (!rough) g.line = Lf.polyline([pos, hm], { color: "#7fd1ff", weight: 3, opacity: 0.85, dashArray: "6 8", interactive: false }).addTo(g.grp);
        }
        if (rough) g.area = Lf.circle([ring.lat, ring.lng], { radius: ring.r, className: "hf-ring", color: "#7fd1ff", weight: 2, opacity: 0.9, dashArray: "6 6", fillColor: "#7fd1ff", fillOpacity: 0.1, interactive: false }).addTo(g.grp);
        g.pin = Lf.marker(pos, { keyboard: false, zIndexOffset: rough ? 5000 : 900, title: w.name,
          icon: rough ? Lf.divIcon({ className: "hf-about", html: "<span>" + esc(w.name + L(" · ungefär här", " · about here")) + "</span>", iconSize: [0, 0] })
            : Lf.divIcon({ className: "hf-pin", html: '<b>' + esc(initial(w.name)) + '</b><i aria-hidden="true">🚶</i>', iconSize: [34, 34], iconAnchor: [17, 17] }) }).addTo(g.grp);
        g.pin.on("click", function () { info(w.id); });
      } else {
        g.pin.setLatLng(pos);
        if (g.area) g.area.setLatLng([ring.lat, ring.lng]).setRadius(ring.r);
        if (g.line && hm) g.line.setLatLngs([pos, hm]);
      }
      var el = g.pin.getElement && g.pin.getElement();
      if (el) el.classList.toggle("hf-stale", stale);
    });
    Object.keys(layers).forEach(function (id) { if (!live[id]) { try { layers[id].grp.remove(); } catch (e) {} delete layers[id]; } });
  }
  function left(w) { return w && w.lat != null && w.home_lat != null && !isRough(w.acc) ? U.haversine(w.lat, w.lng, w.home_lat, w.home_lng) : null; }
  function info(id) {
    var w = byId(id); if (!w) return;
    if (isRough(w.acc)) { A.toast(w.name + L(" går hem. Platsen är bara ungefärlig.", " is walking home. The place is only rough."), { id: "hf-info", kind: "safety", ms: 5000 }); return; }
    var age = w.age_s | 0;
    A.toast((age > 180 ? L("📡 Tappad signal – senast för " + Math.round(age / 60) + " min sen. ", "📡 Signal lost – " + Math.round(age / 60) + " min ago. ") : "") +
      "🏠 " + w.name + L(" går hem", " walking home") + (left(w) != null ? " · " + dist(left(w)) + L(" kvar", " left") : ""), { id: "hf-info", ms: 5000 });
  }
  function fly(w) {
    if (!w || w.lat == null || !A.map) return;
    try { A.closeSheet(); } catch (e) {}
    if (isRough(w.acc)) { var q = ringOf(w); A.map.flyToBounds([[q.lat - q.dy, q.lng - q.dx], [q.lat + q.dy, q.lng + q.dx]], { padding: [20, 30], maxZoom: 16, duration: 0.9 }); return; }   // the whole ring
    var pts = [[w.lat, w.lng]]; if (w.home_lat != null) pts.push([w.home_lat, w.home_lng]);
    if (pts.length > 1) A.map.flyToBounds(pts, { padding: [70, 70], maxZoom: 17, duration: 0.9 }); else A.map.flyTo(pts[0], 16, { duration: 0.9 });
  }
  function notify() {
    var s = seenGet();
    ((P && P.watching) || []).forEach(function (w) {
      var kn = "n" + w.id, kh = "h" + w.id;
      if (w.live && !s[kn] && !seenNew[kn]) {
        seenNew[kn] = 1; seenSet(kn);
        afterStrip(function () {
          A.toast(L(w.name + " går hem och vill att du har koll.", w.name + " is walking home and wants you to keep an eye out."), { kind: "safety", id: "hf-new-" + w.id, ms: 9000,
            action: { label: L("📍 Följ", "📍 Follow"), fn: function () { fly(byId(w.id) || w); } } });
        });
      }
      if (!w.live && w.end_reason === "home" && !s[kh] && !seenHome[kh]) {
        seenHome[kh] = 1; seenSet(kh); seenSet(kn);
        afterStrip(function () { A.toast(L(w.name + " är hemma.", w.name + " is home."), { kind: "safety", ok: true, id: "hf-home-" + w.id, ms: 7000 }); });
      }
    });
  }

  /* ---------- walker ---------- */
  function onMine(m) {
    if (m && m.live && window.LATER && window.LATER.has("walk:" + m.id)) m = null;   // lane offline: I have said "Hemma", it waits for the net; the sharing is over here
    mine = m;
    if (m && m.live) { U.ls.setJSON(LS_MINE, { id: m.id, at: Date.now() }); if (!track) startTrack(); }
    else {
      if (track) {
        var why = m && m.end_reason;
        stopTrack();
        if (why === "timeout") A.toast(L("⏱️ 2 timmar gick – delningen slutade av sig själv.", "⏱️ 2 hours passed – sharing ended."), { id: "hf-end", kind: "safety", ms: 9000 });
      }
      U.ls.del(LS_MINE);
    }
  }
  function startTrack() {
    if (track || !navigator.geolocation) return;
    track = { watch: null, fix: null, sent: null, sentAt: 0, homeAt: 0, homeLast: 0, closeAt: 0, timer: null, lock: null };
    try {
      track.watch = navigator.geolocation.watchPosition(function (p) {
        if (!track) return;
        track.fix = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() };
        maybePing(false); arrivedCheck(); banner();
      }, function () { banner(); }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
    } catch (e) {}
    track.timer = setInterval(function () { maybePing(true); }, PING_MS);
    // never over the beer-type strip: hide the banner the moment the strip shows
    track.sTimer = setInterval(function () { if (!track) return; var su = stripUp(); if (su !== track.su) { track.su = su; banner(); } }, 500);
    wake();
    banner();
  }
  function stopTrack() {
    if (!track) return;
    try { if (track.watch != null) navigator.geolocation.clearWatch(track.watch); } catch (e) {}
    if (track.timer) clearInterval(track.timer);
    if (track.sTimer) clearInterval(track.sTimer);
    try { if (track.lock) track.lock.release(); } catch (e) {}
    track = null; banner();
    try { A.updateCounts(); } catch (e) {}
  }
  function wake() {
    if (!track || !navigator.wakeLock || !navigator.wakeLock.request) return;
    try {
      navigator.wakeLock.request("screen").then(function (l) {
        if (!track) { try { l.release(); } catch (e) {} return; }
        track.lock = l; banner();
        l.addEventListener("release", function () { if (track && track.lock === l) { track.lock = null; banner(); } });
      }).catch(function () {});
    } catch (e) {}
  }
  function maybePing(timerTick) {
    if (!track || !mine || !mine.live || !track.fix) return;
    var f = track.fix, s = track.sent, now = Date.now();
    if (isRough(f.acc)) { if (now - track.sentAt < ROUGH_MS) return; f = soft(f); }   // the last good place says more than a bad one; after a minute a ring is better than silence
    var moved = s ? U.haversine(s.lat, s.lng, f.lat, f.lng) : 1e9;
    if (now - track.sentAt < 3000) return;
    if (!(moved >= MOVE_M || now - track.sentAt >= PING_MS - 500)) return;
    if (timerTick && now - track.sentAt < PING_MS - 500 && moved < MOVE_M) return;
    track.sent = { lat: f.lat, lng: f.lng }; track.sentAt = now;
    call("walk_ping", { p_id: mine.id, p_lat: f.lat, p_lng: f.lng, p_acc: f.acc }).then(function (r) {
      if (r.error) { if (codeOf(r.error) === "walk_not_found") onMine(null); return; }
      var d = A.parseData(r.data);
      mine = Object.assign({}, mine, d);
      if (d.ok === false) { poll(true); return; }
      banner();
    });
  }
  /* When is the walker home? SAFETY (research T17 spec A, 1 Jan 2027). Before: a BAD reading made the circle around home BIGGER (60 to 150 m) and
     two readings one second apart were enough. The friends got "Lisa är hemma" 58 m from the door with a good GPS, 187 m with a bad one, and the
     walk alarm was off. Now: only readings of 50 m or better count, at most 40 m from home, for 20 s. A bad reading says nothing at all.
     A late "hemma" costs one tap. A wrong "hemma" can cost a life. */
  var DOOR_M = 40, DOOR_ACC = 50, STAY_MS = 20e3, CLOSE_M = 150, CLOSE_MS = 120e3, ROUGH_MS = 60e3, GAP_MS = 60e3;
  function arrivedCheck() {
    var h = home(), f = track && track.fix; if (!h || !f || !mine || !mine.live) return;
    if (!(f.acc >= 0 && f.acc <= DOOR_ACC)) return;   // not "home", and not "away" either
    var d = U.haversine(f.lat, f.lng, h.lat, h.lng);
    if (d > CLOSE_M) track.closeAt = 0; else if (!track.closeAt) track.closeAt = f.at;
    if (d > DOOR_M) { track.homeAt = 0; return; }
    if (!track.homeAt || f.at - track.homeLast > GAP_MS) track.homeAt = f.at;   // a long silence: she can have walked on, start over
    track.homeLast = f.at;
    if (f.at - track.homeAt >= STAY_MS) arrive(true);
  }
  function inside() { return !!(track && track.closeAt && Date.now() - track.closeAt >= CLOSE_MS); }   // near home for 2 minutes and no good reading: indoors
  function arrive(auto, o) {
    if (!mine || !mine.live || mine._ending) return;
    var H = window.PN && window.PN.home;
    if (H && !auto && !(o && o.sure)) { H.arrived("walk"); return; }   // lane home: it asks once when the phone says "not home"
    mine._ending = true;
    var id = mine.id;
    call("walk_end", { p_id: id, p_reason: "home", p_line: L("{n} är hemma.", "{n} is home.") }).then(function (r) {
      if (mine) mine._ending = false;
      if (r.error) { if (auto) { if (track) track.homeAt = 0; } else A.toast(errText(codeOf(r.error)), { err: true }); return; }   // by itself: it tries again after 20 s, no error line
      push({ event: "walk_home", walk_id: id });
      try { if (window.GW && window.GW.walkHome) window.GW.walkHome(id); } catch (e) {}   // gw 0313
      onMine(A.parseData(r.data));
      if (H && H.done("walk", { walk: true, auto: !!auto })) { poll(true); return; }   // lane home: pin away, group list, ONE card
      // motion19b: the end of the night is ONE calm card (nightlog.js homeCard); the toast stays as the fallback
      var carded = false; try { carded = !!(window.NIGHTLOG && window.NIGHTLOG.homeCard && window.NIGHTLOG.homeCard({ clearToast: true })); } catch (e) {}
      if (!carded) A.toast(L("Du är hemma.", "You are home."), { kind: "safety", ok: true, ms: 6000 });
      try { if (navigator.vibrate) navigator.vibrate([60, 40, 60]); } catch (e) {}
      poll(true);
    });
  }
  // lane offline (1 Jan 2027): "Hemma" on a bad network was a red line for 4 s and then forgotten. The friends went on seeing a person
  // who walks, and the walk alarm could start. Now it stays on this phone until the server says yes (js/later.js). A text message
  // needs no data network.
  function keepHome(id, r) {
    var K = window.LATER; if (!K || !K.isNet(r)) return false;
    K.put("walk", { id: id }); onMine(null);
    A.toast(K.text("walk"), { id: "hf-kept", ms: 12000, urgent: 1, kind: "safety", action: { label: L("Skicka sms", "Send a text"), fn: K.sms } });
    return true;
  }
  function stopWalk() {
    if (!mine || !mine.live) return;
    call("walk_end", { p_id: mine.id, p_reason: "stop" }).then(function (r) {
      if (r.error) { A.toast(errText(codeOf(r.error)), { err: true }); return; }
      onMine(A.parseData(r.data));
      A.toast(L("Delningen är av. Ingen ser dig längre.", "Sharing is off. Nobody sees you any more."), { id: "hf-stop", kind: "safety" });
      poll(true);
    });
  }

  /* ---------- banner (walker) ---------- */
  var box = null;
  function ensureBox() {
    if (box) return box;
    box = document.createElement("div"); box.id = "hf-banner"; box.className = "hf-banner"; box.hidden = true; box.setAttribute("role", "status");
    document.body.appendChild(box);
    box.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.hasAttribute("data-home")) confirmHome(b);
      else if (b.hasAttribute("data-stop")) confirmStop(b);
      else if (b.hasAttribute("data-open")) walkSheet();
    });
    return box;
  }
  // Safety (1 Jan 2027, report T1-buttons): one wrong tap here told the friends "is home", ended the sharing and switched the walk
  // alarm off, also 2 km from home. Close to home it stays one tap; far away, or when we do not know where home is, it asks once.
  function confirmHome(b) {
    var h = home(), f = track && track.fix, near = !!(h && f && (f.acc || 0) <= 100 && U.haversine(f.lat, f.lng, h.lat, h.lng) <= 250 + Math.min(100, f.acc || 0));
    if (near || b.getAttribute("data-sure") === "1") { arrive(false, { sure: true }); return; }
    b.setAttribute("data-sure", "1"); b.textContent = L("Är du hemma? Ja", "Are you home? Yes");
    setTimeout(function () { if (b && b.isConnected && b.getAttribute("data-sure") === "1") { b.removeAttribute("data-sure"); if (box) box.removeAttribute("data-html"); banner(); } }, 5000);
  }
  function confirmStop(b) {
    if (b.getAttribute("data-sure") === "1") { stopWalk(); return; }
    b.setAttribute("data-sure", "1"); b.textContent = L("Avsluta?", "End?");
    setTimeout(function () { if (b && b.isConnected) { b.removeAttribute("data-sure"); b.innerHTML = (window.PNI ? window.PNI.svg("x", "") : "") || "✕"; } }, 4000);
  }
  function banner() {
    if (!A) return;
    var b = ensureBox(), on = !!(mine && mine.live), show = on && !stripUp();
    b.hidden = !show; document.body.classList.toggle("hf-on", show);
    if (!show) return;
    var h = home(), f = track && track.fix, d = h && f ? U.haversine(f.lat, f.lng, h.lat, h.lng) : null;
    var sub = (d != null ? dist(d) + L(" kvar", " left") : f && !h ? L("Tryck Hemma när du är framme", "Tap Home when you are there") : L("Söker GPS…", "Getting GPS…")) + " · " + (mine.watching | 0) + "/" + (mine.n | 0) + L(" tittar", " watching") +
      " · " + (track && track.lock ? L("skärmen hålls vaken", "screen kept on") : L("håll appen öppen", "keep the app open"));
    var pi = function (n, c) { try { return window.PNI ? window.PNI.svg(n, c || "") : ""; } catch (e) { return ""; } };   // ds11: our icons, sentence case
    if (inside()) sub = L("Inne? Tryck Hemma.", "Inside? Tap Home.");
    var html = '<button type="button" class="hf-b-txt" data-open="1"><b>' + pi("home") + esc(L("Följ mig hem", "Walk me home")) + '</b><span class="hf-b-sub">' + esc(sub) + "</span></button>" +
      '<button type="button" class="hf-b-go" data-home="1">' + pi("check") + esc(L("Hemma", "Home")) + "</button>" +
      '<button type="button" class="hf-b-x" data-stop="1" aria-label="' + esc(L("Avsluta", "End")) + '">' + (pi("x") || "✕") + "</button>";
    if (b.getAttribute("data-html") !== html && !b.querySelector('[data-sure="1"]')) { b.innerHTML = html; b.setAttribute("data-html", html); }
  }
  function walkSheet() {
    if (!mine || !mine.live) return;
    A.openSheet(L("🏠 Följ mig hem", "🏠 Walk me home"), function (body) {
      var el = A.el;
      if (window.SAFETY && window.SAFETY.sos112) window.SAFETY.sos112(body);   // SAFE: 📞 Ring 112 first
      body.appendChild(el("p", { text: L("👀 " + (mine.watching | 0) + " av " + (mine.n | 0) + " tittar just nu" + (mine.group_name ? " · ✅ Hemma! skickas till " + mine.group_name : ""),
        "👀 " + (mine.watching | 0) + " of " + (mine.n | 0) + " watching") }));
      body.appendChild(el("p", { class: "hf-warn", text: L("📱 Håll appen öppen med skärmen på hela vägen. " + (window.OLNU_SHELL ? "Appen" : "En webbapp") + " får ingen GPS i bakgrunden" + (window.OLNU_SHELL ? "." : " – iPhone stänger av direkt, Android efter en stund."),
        "📱 Keep the app open with the screen on. " + (window.OLNU_SHELL ? "The app" : "A web app") + " gets no GPS in the background.") }));
      body.appendChild(el("p", { class: "muted", text: !home() ? L("Tryck på Hemma när du är framme. Annars slutar delningen efter 2 timmar.", "Tap Home when you are there. If not, sharing ends after 2 hours.") : L("Slutar av sig själv när du är hemma, eller efter 2 timmar (" + new Date(mine.ends_at).toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit" }) + ").",
        "Ends by itself at home or after 2 hours.") }));
      try { var gwt2 = window.GW && window.GW.walkTimerNode ? window.GW.walkTimerNode(mine) : null; if (gwt2) body.appendChild(gwt2); } catch (e) {}   // gw 0313
      body.appendChild(el("div", { class: "row" }, [A.btn(L("✅ Jag är hemma", "✅ I'm home"), "btn-amber btn-block", function () { A.closeSheet(); arrive(false); })]));
      body.appendChild(el("div", { class: "row", style: "margin-top:6px" }, [A.btn(L("🏁 Avsluta delningen", "🏁 Stop sharing"), "btn-block", function () { A.closeSheet(); stopWalk(); })]));
    });
  }

  /* ---------- start sheet ---------- */
  function openStart(opts) {
    opts = opts || {};
    if (!A || !A.LIVE) return;
    if (mine && mine.live) { walkSheet(); return; }
    var h = home();
    A.openSheet(L("🏠 Följ mig hem", "🏠 Walk me home"), function (body) {
      var el = A.el;
      if (window.SAFETY && window.SAFETY.sos112) window.SAFETY.sos112(body);   // SAFE: 📞 Ring 112 first
      if (/iPhone|iPad|iPod/.test(navigator.userAgent || "")) body.appendChild(el("p", { class: "hf-warn hf-ios", text: L("iPhone: håll skärmen på och appen öppen hela vägen. När skärmen låser sig stannar GPS:en, och kompisarna ser dig inte röra dig.",
        "iPhone: keep the screen on and the app open. When the screen locks, GPS stops.") }));   // ds42 (ux3): the web limit, said up front
      body.appendChild(el("p", { class: "hf-lead", text: !h ? L("Dina valda kompisar ser dig på kartan tills du trycker på Hemma, i högst 2 timmar.", "The friends you pick see you on the map until you tap Home, for 2 hours at most.") : L("Dina valda kompisar ser dig röra dig på kartan tills du är hemma. När du är framme skickas \"Hemma!\" och delningen slutar av sig själv (max 2 timmar).",
        "The friends you pick see you move on the map until you are home. At home a \"Home!\" goes out and sharing stops (max 2 hours).") }));
      body.appendChild(el("p", { class: "hf-warn", text: L("Håll appen öppen med skärmen på hela vägen hem. " + (window.OLNU_SHELL ? "Appen" : "En webbapp") + " får ingen GPS i bakgrunden" + (window.OLNU_SHELL ? "." : " (iPhone stänger av direkt, Android efter en stund).") +
        (navigator.wakeLock ? " Vi håller skärmen vaken åt dig." : " Sätt skärmlåset på \"Aldrig\" en stund."),
        "Keep the app open with the screen on all the way. " + (window.OLNU_SHELL ? "The app" : "A web app") + " gets no GPS in the background." + (navigator.wakeLock ? " We keep the screen awake." : "")) }));
      var pickBox = el("div", { class: "hf-pick" }, [el("p", { class: "muted", text: "…" })]);
      body.appendChild(el("h3", { class: "hf-h", text: L("Vem ska ha koll på dig?", "Who should keep an eye on you?") }));
      body.appendChild(pickBox);
      var go = A.btn(L("🏠 Starta – följ mig hem", "🏠 Start – walk me home"), "btn-amber btn-block hf-go", function () { start(); });
      go.disabled = true;
      var gLine = el("p", { class: "muted hf-gline", text: "" });
      body.appendChild(gLine);
      try { var gwt = window.GW && window.GW.walkTimerNode ? window.GW.walkTimerNode(null) : null; if (gwt) body.appendChild(gwt); } catch (e) {}   // gw 0313
      body.appendChild(el("div", { class: "row", style: "margin-top:8px" }, [go]));
      if (!h) {
        // R-32: no saved home is no stop. Late at night nobody wants to fill in an address first.
        body.appendChild(el("p", { class: "muted hf-nohome", text: L("Vill du att delningen slutar av sig själv hemma? Sätt ditt hemma-område. Den exakta adressen stannar på telefonen.",
          "Do you want sharing to end by itself at home? Save your home. The exact address stays on this phone.") }));
        body.appendChild(el("div", { class: "row hf-nohome" }, [A.btn(L("🏠 Sätt hemma-område", "🏠 Save home"), "btn-small", function () {
          if (window.HOMEZONE && window.HOMEZONE.open) window.HOMEZONE.open({ then: function () { openStart(opts); } }); })]));   // ds39: back to Följ mig hem
      }
      body.appendChild(el("p", { class: "muted hf-priv", text: !h ? L("Bara de du väljer ser dig. Vägen du går sparas inte, och din plats tas bort när delningen slutar.", "Only the people you pick see you. The way you walk is not saved, and your place is removed when sharing ends.") : L("Bara de du väljer ser dig. När du startar skickas hemmets plats avrundad till ungefär 100 m, så att de ser vart du ska. Den exakta adressen stannar på telefonen. När du är hemma slutar delningen. Vägen du gick sparas inte, och hemmets avrundade plats tas bort senast efter 30 dagar.",
        "Only the people you pick see you. When you start, the place of your home is sent rounded to about 100 m, so they see where you are going. The exact address stays on this phone. When you are home, sharing ends. The way you walked is not saved, and the rounded place is removed after 30 days at the latest.") }));
      var sel = {}, people = [], groups = [], postG = opts.group ? opts.group.id : null, chips = {};
      function count() { return Object.keys(sel).filter(function (k) { return sel[k]; }).length; }
      function refresh() {
        var n = count(); go.disabled = n === 0;
        go.textContent = n ? L("🏠 Starta – " + n + " följer dig hem", "🏠 Start – " + n + " will follow") : L("🏠 Välj minst en", "🏠 Pick at least one");
        var gn = null; groups.forEach(function (g) { if (g.id === postG) gn = g.name; });
        gLine.textContent = gn ? L("\"Hemma!\" skickas till gruppen " + gn + ".", "\"Home!\" goes to " + gn + ".") : "";
        pickBox.querySelectorAll("input[data-k]").forEach(function (c) { c.checked = !!sel[c.getAttribute("data-k")]; });
        Object.keys(chips).forEach(function (gid) {
          var all = people.filter(function (p) { return (p.groups || []).some(function (g) { return g.id === gid; }); });
          chips[gid].classList.toggle("on", all.length > 0 && all.every(function (p) { return sel[p.key]; }));
        });
      }
      call("friend_list", { p_name: (A.getName && A.getName()) || null }).then(function (r) {
        pickBox.innerHTML = "";
        if (r.error) { pickBox.appendChild(el("p", { class: "muted", text: errText("error") })); return; }
        var d = A.parseData(r.data); people = d.people || []; groups = d.groups || [];
        if (!people.length) { pickBox.appendChild(el("p", { class: "muted", text: L("Du har inga vänner eller gruppkompisar än. Gå med i en grupp först.", "No friends or group-mates yet.") })); return; }
        if (groups.length) {
          var cr = el("div", { class: "hf-chips" });
          groups.forEach(function (g) {
            var c = A.btn("👥 " + L("Hela ", "All of ") + g.name + " (" + Math.max(0, (g.n | 0) - 1) + ")", "btn-small hf-chip", function () {
              var all = people.filter(function (p) { return (p.groups || []).some(function (x) { return x.id === g.id; }); });
              var on = !all.every(function (p) { return sel[p.key]; });
              all.forEach(function (p) { sel[p.key] = on; });
              if (on) postG = g.id; else if (postG === g.id && !opts.group) postG = null;
              refresh();
            });
            chips[g.id] = c; cr.appendChild(c);
          });
          pickBox.appendChild(cr);
        }
        var ul = el("ul", { class: "hf-people" });
        people.forEach(function (p) {
          var cb = el("input", { type: "checkbox", "data-k": p.key, id: "hf-p-" + p.key });
          cb.addEventListener("change", function () { sel[p.key] = cb.checked; if (cb.checked && !postG && p.groups && p.groups[0]) postG = p.groups[0].id; refresh(); });
          ul.appendChild(el("li", {}, [el("label", { for: "hf-p-" + p.key }, [cb, el("span", { class: "hf-nm", text: (p.out ? "🟢 " : "") + p.name }),
            el("small", { class: "muted", text: (p.groups || []).map(function (g) { return g.name; }).slice(0, 2).join(", ") || (p.friend ? L("vän", "friend") : "") })])]));
        });
        pickBox.appendChild(ul);
        if (opts.group) people.forEach(function (p) { if ((p.groups || []).some(function (g) { return g.id === opts.group.id; })) sel[p.key] = true; });
        refresh();
      });
      function start() {
        var keys = Object.keys(sel).filter(function (k) { return sel[k]; });
        if (!keys.length) return;
        go.disabled = true; go.textContent = L("Hämtar din position…", "Getting your position…");
        try { window.PN.alarm.arm(); } catch (e) {}   // this tap lets the alarm "Är du hemma?" sound later (js/alarm.js)
        var begun = false;
        var begin = function (pos) {
          if (begun) return; begun = true;
          pos = softPos(pos);   // a rough start is an area too
          if (!document.body.contains(go)) return;   // the sheet was closed while the fix was on its way: no walk starts behind my back
          go.textContent = L("Startar…", "Starting…");
          var c = pos && pos.coords, to = h ? sentHome(h) : { lat: null, lng: null };
          call("walk_start", { p_home_lat: to.lat, p_home_lng: to.lng, p_keys: keys, p_group_ids: [], p_group_id: postG,
            p_lat: c ? c.latitude : null, p_lng: c ? c.longitude : null, p_acc: c ? c.accuracy : null, p_name: (A.getName && A.getName()) || null }).then(function (r) {
            if (r.error) { go.disabled = false; refresh(); A.toast(errText(codeOf(r.error)), { err: true }); return; }
            var m = A.parseData(r.data);
            A.closeSheet();
            onMine(m);
            try { if (window.GW && window.GW.walkStarted) window.GW.walkStarted(m); } catch (e) {}   // gw 0313
            if (track && c) { track.fix = { lat: c.latitude, lng: c.longitude, acc: c.accuracy, at: Date.now() }; track.sent = { lat: c.latitude, lng: c.longitude }; track.sentAt = Date.now(); }
            push({ event: "walk", walk_id: m.id });
            A.toast(L("Följ mig hem är på. " + (m.n | 0) + ((m.n | 0) === 1 ? " vän" : " vänner") + " ser dig.", "Walk me home is on. " + (m.n | 0) + ((m.n | 0) === 1 ? " friend sees you." : " friends see you.")), { id: "hf-start", kind: "safety", cls: "skal", ms: 6000 });
            banner(); poll(true);
          });
        };
        // d-home: a walk home starts from a NEW exact fix (maximumAge 0), never the kept fix of getPosition() (up to 2 min old).
        // Explicit options = app-map.js asks the browser itself. The sheet stays usable while it waits (max 12 s; no fix = start without one).
        try { A.getPosition({ enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }).then(begin, function () { begin(null); }); } catch (e) { begin(null); }
      }
    });
  }

  /* ---------- hooks ---------- */
  window.HEMFOLJ = {
    init: function (api) {
      A = api;
      document.addEventListener("visibilitychange", function () {
        if (document.hidden) return;
        poll(true);
        if (track) { wake(); maybePing(true); }
      });
    },
    onAuthed: function () {
      poll(true);
      try {
        var q = new URLSearchParams(location.search), w = q.get("walk");
        if (w) { wantFly = w; q.delete("walk"); var s = q.toString(); history.replaceState(null, "", location.pathname + (s ? "?" + s : "") + location.hash); }
      } catch (e) {}
    },
    onPoll: function () { poll(false); },
    openWalkLink: function (id) { wantFly = String(id); poll(true); },
    hudChipsHTML: function () {
      if (!P || off) return "";
      var w = (P.watching || []).filter(function (x) { return x.live && x.lat != null; })[0];
      if (!w) return "";
      var d = left(w);
      return '<button type="button" class="hx-chip hx-walk" data-hx="walkw:' + esc(String(w.id)) + '">🏠 ' + esc(w.name + L(" går hem", " walking home") + (d != null ? " · " + dist(d) + L(" kvar", " left") : "")) + "</button>";
    },
    hudClick: function (a) { if (String(a || "").indexOf("walkw:") === 0) fly(byId(a.slice(6))); },
    // polishA (AUDIT-NAV move 4, owner I-17): no "Följ mig hem" tile in the group Ikväll (+) view. It is my own thing:
    // the personal menu (top-left Ikväll chip, pnikv.js) has it, and the "Ta dig hem" sheet (taxiNode).
    // d-home (I-114): a row of the sheet's ONE row builder (rundan.js homeRow), no button of its own look.
    taxiNode: function (row) {
      if (!A || !A.LIVE || off) return null;
      row = row || (window.RUNDAN && window.RUNDAN.homeRow);
      if (!row) return null;
      var on = mine && mine.live;
      return row({ icon: "home", cls: "hf-taxi", title: L("Följ mig hem", "Walk me home"),
        sub: on ? L("På nu. Tryck för att visa.", "On now. Tap to show.") : L("Vänner ser dig gå hem. Håll skärmen på.", "Friends see you walk home. Keep the screen on."),
        fn: function () { openStart({}); } });
    },
    open: openStart,
    // tests
    _poll: function () { return P; }, _mine: function () { return mine; }, _arrive: arrive, _track: function () { return track; }
  };
})();
