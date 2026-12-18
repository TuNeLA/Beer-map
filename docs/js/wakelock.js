/* PintsNow — PN.wakelock (lane a2deliv, I-164 wave A, T18-01 / T18-02): ONE screen Wake Lock helper for every game room.
   A phone that sleeps stops polling, and the room then thinks the player (or the host) left. Party rooms use it now;
   Spel rooms (spel-ui.js lockOn) and Förfest can switch to it later (one line each, see the lane DONE file).
   PN.wakelock.on(owner, { note: true }) = keep the screen on while at least one owner wants it. It takes the lock again
   when the page is visible again (the browser drops it on every hide). off(owner) = this owner is done.
   No Wake Lock API, or the browser says no (iPhone Home Screen app before iOS 18.4, Low Power Mode): with note: true ONE
   line per app session, on iPhone / iPad only (Autolås is the iOS setting): "Skärmen kan somna. Sätt Autolås på Aldrig medan
   ni spelar." It waits for a free pop-up slot (PN.popq prio mine), so it never pushes out the room's own line ("Du är värd nu").
   state() = { want: [owners], held: bool, failed: reason or "" }. No emoji in strings (quality rule). */
(function () {
  "use strict";
  var W = window, owners = {}, lock = null, asking = false, failed = "", noted = false, NOTE_KEY = "olnu.wl.noted";
  function want() { return Object.keys(owners); }
  function en() { var I = W.I18N; return !!(I && I.lang === "en"); }
  var forceApple = null;
  function apple() { if (forceApple != null) return forceApple; var u = String(navigator.userAgent || ""); return /iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1); }
  function note() {
    if (noted || !apple() || !want().some(function (k) { return owners[k] && owners[k].note; })) return;
    try { if (sessionStorage.getItem(NOTE_KEY)) { noted = true; return; } sessionStorage.setItem(NOTE_KEY, "1"); } catch (e) {}
    noted = true;
    var msg = en() ? "Your screen may sleep. Set Auto-Lock to Never while you play." : "Skärmen kan somna. Sätt Autolås på Aldrig medan ni spelar.";
    var show = function () { try { return W.PN && W.PN.toast ? W.PN.toast(msg, { id: "wl-note", ms: 7000, mine: true }) : false; } catch (e) { return false; } };
    var P = W.PN && W.PN.popq;
    if (P && P.offer) P.offer({ key: "wl-note", prio: "mine", wait: 60000, ms: 7000, what: "wake lock note", show: show }); else show();
  }
  function fail(why) { failed = why; note(); }
  function take() {
    if (lock || asking || !want().length || document.visibilityState !== "visible") return;
    var api = navigator.wakeLock;
    if (!api || typeof api.request !== "function") { fail("unsupported"); return; }
    asking = true;
    try {
      api.request("screen").then(function (l) {
        asking = false; failed = "";
        if (!want().length) { try { l.release(); } catch (e) {} return; }
        lock = l;
        l.addEventListener("release", function () { if (lock === l) lock = null; });
      }, function (e) { asking = false; fail(String(e && e.name || "denied")); });
    } catch (e) { asking = false; fail("error"); }
  }
  function drop() { var l = lock; lock = null; if (l) { try { l.release(); } catch (e) {} } }
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") take(); });
  var api = {
    on: function (owner, o) { owners[String(owner || "x")] = o || {}; take(); },
    off: function (owner) { delete owners[String(owner || "x")]; if (!want().length) drop(); },
    state: function () { return { want: want(), held: !!lock, failed: failed }; },
    _reset: function (o) { owners = {}; drop(); failed = ""; noted = false; forceApple = o && o.apple != null ? !!o.apple : null; try { sessionStorage.removeItem(NOTE_KEY); } catch (e) {} }
  };
  W.WAKELOCK = api;
  (W.PN = W.PN || {}).wakelock = api;
  if (W.PN && W.PN.mod) PN.mod("WAKELOCK");
})();
