/* PintsNow — VOICEREC (lane hands, 1 Jan 2027, research T1-buttons 12): the finger on the voice button in the group chat. Styles: hands.css.
   Before, a finger that slid off the button SENT the recording to the whole group (pointerleave), and nobody could throw it away. Now:
   - Hold, talk, lift = send (as before). A line over the field says "Dra för att slänga".
   - Slide 64 px away = throw away: the button turns into a bin, "Släpp för att slänga". Slide back = it records on.
   - A short tap = the recording goes on without the finger, with two buttons: Släng and Skicka. The way for people who cannot hold,
     for the keyboard and for a screen reader.
   - A call comes in (pointercancel) or the chat closes = thrown away. Nothing is ever sent without a lift on the button or "Skicka".
   js/after.js owns the microphone and the server call; this file owns the gesture and the line.
   VOICEREC.wire(mic, { row, start, stop, gone, toast }) -> { on, ended, off }:  on() = it records now;  ended(post) = the recorder is done,
   post() sends;  off() = take the line away.
   And THE player (research T12, 1 Jan 2027): VOICEREC.tap(btn, get, fail) = play, pause, go on. One <audio> for the whole app, so two
   clips never talk at once. VOICEREC.stop() = silence. VOICEREC.mime() = the type of a new clip. VOICEREC.session(type) = the iPhone's
   speaker / microphone mode; it returns the way back. */
(function () {
  "use strict";
  var W = window, D = document, AWAY = 64, BACK = 48, TAP = 300;
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function icon(n) { try { return W.PNI && W.PNI.has(n) ? W.PNI.svg(n, "") : ""; } catch (e) { return ""; } }
  // what the end of a press means (pure: unit test). ms = how long, away = the finger is off the button, cut = the phone took the finger away
  function verdict(ms, away, cut) { return cut || away ? "throw" : ms < TAP ? "lock" : "send"; }
  function isAway(px, was) { return px >= (was ? BACK : AWAY); }   // a small step back near the edge does not flicker

  function wire(mic, o) {
    var press = null, mode = "", live = false, away = false, want = "", post = null, bar = null, t0 = 0, iv = 0, left = 0;
    function tick() { if (!mic.isConnected) { decide("throw"); return; } left = Math.max(0, Math.ceil((o.max - (Date.now() - t0)) / 1000)); var s = bar && bar.querySelector(".vr-s"); if (s) s.textContent = left + " s"; }
    function paint() {
      mic.classList.toggle("vr-away", away);
      var bin = mic.querySelector(".vr-bin"); if (away && !bin) { bin = D.createElement("span"); bin.className = "vr-bin"; bin.setAttribute("aria-hidden", "true"); bin.innerHTML = icon("trash"); mic.appendChild(bin); } else if (!away && bin) bin.remove();
      if (!live && !post) { if (bar) { bar.remove(); bar = null; } return; }
      if (!bar) {
        bar = D.createElement("div"); bar.className = "vr-bar"; bar.innerHTML = '<i class="vr-dot" aria-hidden="true"></i><b class="vr-s"></b><span class="vr-t" role="status"></span>'; o.row.appendChild(bar);
      }
      bar.classList.toggle("vr-away", away); bar.classList.toggle("vr-lock", mode === "lock"); bar.classList.toggle("vr-full", !live);
      bar.querySelector(".vr-t").textContent = mode === "lock" ? "" : away ? L("Släpp för att slänga", "Let go to delete") : live ? L("Dra för att slänga", "Slide to delete") : L("Släpp för att skicka", "Let go to send");
      var r = o.row.getBoundingClientRect(), m = mic.getBoundingClientRect();   // the line ends left of the finger; under 361 px the button stands over the row
      bar.style.right = mode !== "lock" && m.width && m.top > r.top - 20 ? Math.max(0, Math.round(r.right - m.left + 6)) + "px" : "0px";
      if (mode === "lock" && !bar.querySelector("button")) {
        [["vr-no", L("Släng", "Delete"), "throw"], ["vr-yes", L("Skicka", "Send"), "send"]].forEach(function (x) {
          var b = D.createElement("button"); b.type = "button"; b.className = "btn " + x[0]; b.textContent = x[1]; b.addEventListener("click", function () { decide(x[2]); }); bar.appendChild(b);
        });
        bar.style.setProperty("--vr-r", Math.max(0, bar.clientWidth - bar.querySelector(".vr-no").offsetLeft + 8) + "px");   // the red line ends before the buttons
        var now = bar; now.classList.add("pn-arm"); setTimeout(function () { now.classList.remove("pn-arm"); }, 350);   // they come right under the finger: the click at the end of this same tap must not press one (hands.css)
      }
      tick();
    }
    function reset() { press = null; mode = ""; live = away = false; want = ""; post = null; clearInterval(iv); paint(); }
    function settle() {
      var w = want, p = post; if (!w || !p) return;
      reset();
      if (w === "send") p(); else { o.gone(); if (mic.isConnected) o.toast(L("Slängt.", "Deleted.")); }
    }
    function decide(w) { if (!mode || want) return; want = w; press = null; away = false; if (live || !post) o.stop(); settle(); if (!live && want) reset(); }   // no recording yet (the phone asks for the microphone): nothing to send
    function begin(e, how) { if (mode || mic.disabled) return; mode = how; want = ""; t0 = Date.now(); o.start(e); }
    mic.addEventListener("pointerdown", function (e) {
      if (e.button > 0 || mode || mic.disabled) return;   // mode: a second finger does nothing
      press = { x: e.clientX, y: e.clientY, at: e.timeStamp };   // the time of the finger, not of this code: a busy phone must not turn a tap into a hold
      try { mic.setPointerCapture(e.pointerId); } catch (x) {}
      begin(e, "hold");
    });
    mic.addEventListener("pointermove", function (e) {
      if (!press || mode !== "hold") return;
      var a = isAway(Math.hypot(e.clientX - press.x, e.clientY - press.y), away);
      if (a !== away) { away = a; try { W.FX.vibrate(10); } catch (x) {} paint(); }
    });
    function up(e, cut) {
      if (!press || mode !== "hold") return;
      var v = verdict(e.timeStamp - press.at, away, cut); press = null;
      if (v === "lock") { mode = "lock"; if (live) paint(); } else decide(v);
    }
    mic.addEventListener("pointerup", function (e) { up(e, false); });
    mic.addEventListener("pointercancel", function (e) { up(e, true); });
    mic.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    mic.addEventListener("keydown", function (e) { if ((e.key === " " || e.key === "Enter") && !e.repeat) begin(e, "lock"); });
    mic.addEventListener("click", function (e) { if (!e.detail && !mode) begin(null, "lock"); });   // a screen reader: a click without a finger
    return {
      on: function () { live = true; t0 = Date.now(); clearInterval(iv); iv = setInterval(tick, 200); paint(); if (mode === "lock" && D.activeElement === mic) { var b = bar.querySelector(".vr-yes"); if (b) b.focus(); } },
      ended: function (p) { live = false; clearInterval(iv); post = p; if (!mic.isConnected) want = "throw"; if (want) settle(); else paint(); },   // 5 s are over: it waits for the lift or for a button
      off: reset
    };
  }

  /* ---------- the type of a new clip ----------
     AAC in MP4 first: each iPhone and each Android plays it. WebM stays silent on an older iPhone, and a new iPhone records WebM when we ask
     for it first. Windows keeps Opus: its AAC starts at 96 kbit/s, and 5 seconds of that are over the 60 KB that post_voice takes. */
  var AAC = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/aac"], OPUS = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/webm"];
  function mime() {
    var win = /Windows/.test((W.navigator && W.navigator.userAgent) || ""), l = win ? OPUS.concat(AAC) : AAC.concat(OPUS);
    for (var i = 0; i < l.length; i++) { try { if (W.MediaRecorder.isTypeSupported(l[i])) return l[i]; } catch (e) {} }
    return "";
  }

  /* ---------- iPhone: what the page does with the speaker and the microphone ----------
     js/juice.js sets "ambient" (the sounds mix with Spotify and obey the ring switch). With "ambient" an iPhone gives no microphone, and a
     clip that you started yourself is silent when the ring switch is off. So: another mode for the clip, then back. */
  function session(type) {
    var s = null, was = "";
    try { s = W.navigator && W.navigator.audioSession; if (!s) return function () {}; was = s.type || "auto"; s.type = type; } catch (e) { return function () {}; }
    return function () { try { if (s.type === type) s.type = was; } catch (e) {} };
  }

  /* ---------- the player ---------- */
  // 10 ms of silence. The first tap plays it: an iPhone plays only an <audio> that a finger has started, and the clip itself comes later, from the server.
  var SILENT = "data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==";
  var au = null, cur = null, raf = 0, back = null;   // cur = { b: the button, fail, ready: the clip is here }
  function paint(b, on, p) {   // on = it talks now; p = 0..1, how far. The wave fills from the left, bar by bar; on pause it stays
    var ic = b.querySelector(".af-pi"), bars = b.querySelectorAll(".af-wave i"), n = Math.ceil(Math.min(1, p) * bars.length - 0.001), lab = b.getAttribute("aria-label") || "";
    if (b.classList.contains("on") !== on) {
      b.classList.toggle("on", on); if (ic) ic.innerHTML = icon(on ? "pause" : "play");
      b.setAttribute("aria-label", lab.replace(/^\S+/, on ? L("Pausa", "Pause") : L("Spela", "Play")));
    }
    for (var i = 0; i < bars.length; i++) bars[i].classList.toggle("f", i < n);
  }
  function at() {   // a recorded clip often has no length in the file (duration = Infinity): then the length that the server knows
    var d = au ? au.duration : 0; if (!(d > 0 && isFinite(d))) d = (+cur.b.getAttribute("data-dur") || 0) / 1000;
    return d > 0 ? au.currentTime / d : 0;
  }
  function free() { if (back) { back(); back = null; } }
  function stop() { var c = cur; cur = null; cancelAnimationFrame(raf); if (au && !au.paused) au.pause(); if (c) { c.b.removeAttribute("aria-busy"); paint(c.b, false, 0); } free(); }
  function look() {   // while it talks. The chat was closed (the button is gone): silence
    if (!cur || !cur.ready || au.paused) return;
    if (!cur.b.isConnected) { stop(); return; }
    paint(cur.b, true, at()); raf = requestAnimationFrame(look);
  }
  function make() {
    au = new W.Audio(); au.preload = "auto";
    function on(ev, fn) { au.addEventListener(ev, function () { if (cur && cur.ready) fn(); }); }
    on("playing", function () { cancelAnimationFrame(raf); look(); });
    on("pause", function () { cancelAnimationFrame(raf); if (!au.ended) paint(cur.b, false, at()); free(); });   // also when a phone call or another app takes the speaker
    on("ended", stop);
    on("error", function () { var c = cur; stop(); c.fail(); });
    au.src = SILENT; var p = au.play(); if (p && p.catch) p.catch(function () {});
  }
  function go() {
    var c = cur; if (!back) back = session("playback");
    paint(c.b, true, at());
    var p = au.play(); if (p && p.catch) p.catch(function (e) { if (cur !== c || (e && e.name === "AbortError")) return; stop(); c.fail(); });   // AbortError = a quick tap on pause
  }
  function tap(b, get, fail) {
    if (cur && cur.b === b) { if (cur.ready) { if (au.paused) go(); else au.pause(); } return; }   // still loading: one tap is enough
    stop();
    var me = cur = { b: b, fail: fail, ready: false }, u;
    function here(url) { if (cur !== me) return; b.removeAttribute("aria-busy"); if (!b.isConnected) { cur = null; return; } me.ready = true; au.src = url; go(); }
    try { if (!au) make(); u = get(); } catch (e) { cur = null; fail(e); return; }
    if (typeof u === "string") { here(u); return; }
    b.setAttribute("aria-busy", "true");
    u.then(here, function (e) { if (cur !== me) return; stop(); if (b.isConnected) fail(e); });
  }
  D.addEventListener("visibilitychange", function () { if (D.hidden && cur && cur.ready && !au.paused) au.pause(); });

  W.VOICEREC = { wire: wire, tap: tap, stop: stop, mime: mime, session: session, _verdict: verdict, _isAway: isAway };
  if (W.PN) PN.mod("VOICEREC");
})();
