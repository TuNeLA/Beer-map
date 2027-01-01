/* PintsNow — VOICEREC (lane hands, 1 Jan 2027, research T1-buttons 12): the finger on the voice button in the group chat. Styles: hands.css.
   Before, a finger that slid off the button SENT the recording to the whole group (pointerleave), and nobody could throw it away. Now:
   - Hold, talk, lift = send (as before). A line over the field says "Dra för att slänga".
   - Slide 64 px away = throw away: the button turns into a bin, "Släpp för att slänga". Slide back = it records on.
   - A short tap = the recording goes on without the finger, with two buttons: Släng and Skicka. The way for people who cannot hold,
     for the keyboard and for a screen reader.
   - A call comes in (pointercancel) or the chat closes = thrown away. Nothing is ever sent without a lift on the button or "Skicka".
   js/after.js owns the microphone and the server call; this file owns the gesture and the line.
   VOICEREC.wire(mic, { row, start, stop, gone, toast }) -> { on, ended, off }:  on() = it records now;  ended(post) = the recorder is done,
   post() sends;  off() = take the line away. */
(function () {
  "use strict";
  var W = window, D = document, AWAY = 64, BACK = 48, TAP = 300;
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  // what the end of a press means (pure: unit test). ms = how long, away = the finger is off the button, cut = the phone took the finger away
  function verdict(ms, away, cut) { return cut || away ? "throw" : ms < TAP ? "lock" : "send"; }
  function isAway(px, was) { return px >= (was ? BACK : AWAY); }   // a small step back near the edge does not flicker

  function wire(mic, o) {
    var press = null, mode = "", live = false, away = false, want = "", post = null, bar = null, t0 = 0, iv = 0, left = 0;
    function icon(n) { try { return W.PNI && W.PNI.has(n) ? W.PNI.svg(n, "") : ""; } catch (e) { return ""; } }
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

  W.VOICEREC = { wire: wire, _verdict: verdict, _isAway: isAway };
  if (W.PN) PN.mod("VOICEREC");
})();
