/* PintsNow — 🏠 AUTO HEMMA (ds38, owner 2026-11-08). When you come home after a night out, the app says so for you:
   checks you out of the bar, sets Ikväll to "Hemma", and ends Följ mig hem with the normal "Hemma ✓" to the watchers.
   Home = the existing home zone (homezone.js, localStorage "olnu.home" {lat, lng, r}): ON THIS PHONE ONLY. The exact home is
   never sent anywhere; the server only gets what it gets today (check_out, ikvall_set "hemma", walk_end "home").
   Gate: a home is set + the setting is on (default on once a home is set) + not spökläge + the night had activity (a
   check-in or a drink tonight) + not done tonight. Then each GPS reading from AUTOCI.listen("fix") goes through homeStep():
   THE RULE (I-127, owner 16 Nov 2026: "in Stockholm you can live 100 m from the bar ... more accuracy"). "Home" needs ALL of:
     1. accuracy: the reading's accuracy is better than the zone radius AND better than 50 m. A worse reading is ignored
        (it neither counts nor resets).
        zone radius R = the radius the user chose in Hemzon (olnu.home ar, old saves r), 25 m … 200 m (cap 200 m).
     2. not at a bar: my check-in place is NOT within 40 m + accuracy of the reading, and NO known bar (BARS data) is within
        40 m of it. "At a bar" wins: it resets the run and that bar becomes "my last bar".
     3. moved away from my last bar: the reading is more than 40 m + accuracy from my last bar (the check-in place or the
        last bar a reading was at), so the error circle of the fix does not touch that bar's 40 m.
     4. inside the zone: distance(reading, home) ≤ R (no extra slack). A reading outside resets the run.
     5. time: ≥ 2 such readings, the last one ≥ 2 min after the first (DWELL; it was 10 min before I-127).
   → act, ONCE per night = my own answer + the check-out. The friends read "hemma 01:22" (and my pin goes away) only after two good
     readings in a row at the door, 40 m: tellHome(). One calm toast "Välkommen hem 🏠 — vi satte dig som Hemma" + "Ångra" (back: the check-in and the old status; a
   Följ mig hem that ended stays ended). Pin-follow (pinfolj.js) already stops inside the home zone.
   Log: PNLOG.event("home", {act, d (distance bucket "<50" / "<100" / "<200" / ">200"), n}) — never a coordinate.
   Web limit: only while the app is open and visible (AUTOCI samples once a minute then). Native plan: an OS geofence on the
   home point (iOS CLCircularRegion / Android GeofencingClient, enter + dwell) calls the same homeStep() + act() through the app.
   Public: window.AUTOHOME = { on(), setOn(b), state(), settingsRows(body, el), _fix(r), _skew(ms), _step(x) = homeStep (tests) }. */
(function () {
  "use strict";
  var U = window.U, KEY = "olnu.autoHome", DONE = "olnu.autoHomeNight", ACT = "olnu.nightAct", AWAY = "olnu.nightAway";
  var BAR_M = 40, AWAY_M = 250;
  var st = { run: null, last: null, why: "", busy: false, undo: null, lastBar: null, door: 0, owed: false }, skew = 0, hooked = false;
  function now() { return Date.now() + skew; }
  function api() { try { return window.PNDS && window.PNDS._A ? window.PNDS._A() : null; } catch (e) { return null; } }
  function home() { try { var h = window.HOMEZONE && window.HOMEZONE.home ? window.HOMEZONE.home() : U.ls.getJSON("olnu.home", null); return h && isFinite(h.lat) && isFinite(h.lng) ? h : null; } catch (e) { return null; } }
  function on() { try { return !!home() && U.ls.get(KEY, "1") !== "0"; } catch (e) { return false; } }
  function setOn(b) { try { U.ls.set(KEY, b ? "1" : "0"); } catch (e) {} }
  function ghost() { try { return U.ls.get("olnu.ghostMode", "0") === "1" || !!(window.EXTRAS && window.EXTRAS.ghostOn && window.EXTRAS.ghostOn()); } catch (e) { return false; } }
  function nightKey(A) { try { return String(A && A.nightEnd ? A.nightEnd() : ""); } catch (e) { return ""; } }
  function myCi(A) { try { return A && A.myCheckin ? A.myCheckin() : null; } catch (e) { return null; } }
  // This device is me: it logged the last thing of the night (js/util.js). My tablet on the sofa is always at home; I am not (hunt-safety-4)
  function isMe() { return !U.meHere || U.meHere() === 1; }
  /* "Coming home" needs a night in which I was away (hunt-safety-3). One beer at home at 18:30 was taken for it: the group read "hemma 18:33", and the one
     automatic "hemma" of the night was used up when I really came home at 02:30. Away = a reading or my pin over 250 m from home, a reading at a bar, or a check-in. */
  function away(A, nk, r, h) {
    try {
      var b = A.myBeer && A.myBeer(), far = function (p) { return !!p && isFinite(p.lat) && p.lat != null && U.haversine(+p.lat, +p.lng, h.lat, h.lng) > AWAY_M; };
      if (r.acc >= 0 && r.acc <= 100 && far(r)) again(nk);
      else if (myCi(A) || b && b.precise !== false && far(b) || r.acc >= 0 && r.acc <= 50 && barsNear(r).length) U.ls.set(AWAY, nk);
      return U.ls.get(AWAY, "") === nk;
    } catch (e) { return false; }
  }
  // I am out again after an automatic "hemma" (a reading far from home, or js/hemma.js outAgain): the next time that I come home counts too
  function again(nk) {
    nk = nk || nightKey(api()); if (!nk) return; if (U.ls.get(DONE, "") === nk) { U.ls.del(DONE); st.run = null; st.undo = null; }
    st.owed = false; U.ls.set(AWAY, nk);
  }
  function active(A) {   // the night had a check-in or a drink (seen by this phone)
    var nk = nightKey(A); if (!nk) return false;
    var seen = false;
    try { if (myCi(A) || (A.myBeer && A.myBeer())) seen = true; } catch (e) {}
    try { var n = U.ls.getJSON("olnu.night", null); if (n && (n.count | 0) > 0 && (+n.expires || 0) > Date.now()) seen = true; } catch (e) {}
    if (seen) { try { U.ls.set(ACT, nk); } catch (e) {} return true; }
    try { return U.ls.get(ACT, "") === nk; } catch (e) { return false; }
  }
  function bucket(d) { return d < 50 ? "<50" : d < 100 ? "<100" : d < 200 ? "<200" : ">200"; }
  function log(act, x) { try { if (window.PNLOG && window.PNLOG.event) window.PNLOG.event("home", Object.assign({ act: act }, x || {})); } catch (e) {} }
  function ikvMine() { try { var k = window.PNUI && window.PNUI._ikvRaw && window.PNUI._ikvRaw(); return k && k.d ? k.d.mine || null : null; } catch (e) { return null; } }
  function setIkv(stv) {   // pnui setIkv toggles: only call when it changes to the wanted value
    if (window.PN && window.PN.home) { window.PN.home.quiet(stv || null); return; }   // lane home: no question and no push for something that nobody tapped
    try { var P = window.PNUI; if (!P || !P.setIkv) return; if (stv) { if (ikvMine() !== stv) P.setIkv(stv); } else { var m = ikvMine(); if (m) P.setIkv(m); } } catch (e) {}
  }

  /* THE RULE (see the header). Pure: no window, no storage (tests/unit/autohome.test.mjs loads this function alone).
     x = {fix: {lat, lng, acc, t}, home: {lat, lng, r, ar}, ci: {lat, lng} | null (my check-in), bars: [{lat, lng}] (known
     bars near the fix), lastBar: {lat, lng} | null, run: {t0, n} | null} → {why, run, lastBar, d, act} */
  function homeStep(x) {
    var ACC = 50, R_MIN = 25, R_MAX = 200, BAR_M = 40, DWELL = 2 * 60e3, N_MIN = 2;
    function dm(a, b) { var k = Math.PI / 180, p = (b.lat - a.lat) * k, q = (b.lng - a.lng) * k, s = Math.sin(p / 2) * Math.sin(p / 2) + Math.cos(a.lat * k) * Math.cos(b.lat * k) * Math.sin(q / 2) * Math.sin(q / 2); return 12742000 * Math.asin(Math.min(1, Math.sqrt(s))); }
    function ok(p) { return !!p && isFinite(p.lat) && isFinite(p.lng); }
    var f = x.fix, h = x.home, run = x.run || null, lastBar = x.lastBar || null, i;
    var R = Math.min(R_MAX, Math.max(R_MIN, +(h.ar || h.r) || 150));
    if (!(f.acc >= 0 && f.acc < Math.min(ACC, R))) return { why: "accuracy", run: run, lastBar: lastBar };          // 1
    var d = dm(f, h), bar = ok(x.ci) && dm(f, x.ci) <= BAR_M + f.acc ? x.ci : null;
    for (i = 0; !bar && x.bars && i < x.bars.length; i++) if (ok(x.bars[i]) && dm(f, x.bars[i]) <= BAR_M) bar = x.bars[i];
    if (bar) return { why: "bar", run: null, lastBar: { lat: +bar.lat, lng: +bar.lng }, d: d };                         // 2
    if (ok(lastBar) && dm(f, lastBar) <= BAR_M + f.acc) return { why: "near_bar", run: null, lastBar: lastBar, d: d };   // 3
    if (d > R) return { why: "away", run: null, lastBar: lastBar, d: d };                                                  // 4
    if (!run) return { why: "first", run: { t0: f.t, n: 1 }, lastBar: lastBar, d: d };
    run = { t0: run.t0, n: run.n + 1 };
    if (run.n < N_MIN || f.t - run.t0 < DWELL) return { why: "dwell", run: run, lastBar: lastBar, d: d };                // 5
    return { why: "act", act: true, run: run, lastBar: lastBar, d: d };
  }
  function barsNear(r) {   // the known bars within 40 m of the reading (the loaded BARS data; restaurants do not count)
    try { var a = window.BARS && window.BARS.around ? window.BARS.around(r.lat, r.lng, BAR_M) : null; return a ? a.bars.map(function (x) { return x.bar; }) : []; } catch (e) { return []; }
  }
  function onFix(r) {
    var A = api(); st.last = r;
    if (!A || !A.LIVE) { st.why = "off"; return; }
    var h = home(); if (!h) { st.run = null; st.why = "no_home"; return; }
    if (!on()) { st.run = null; st.why = "setting"; return; }
    if (ghost()) { st.run = null; st.why = "ghost"; return; }
    if (walkOn()) { st.run = null; st.why = "walk"; return; }   // safety (T17): Följ mig hem has its own, stricter rule (40 m from the door). 150 m away for 2 minutes must not switch its alarm off
    if (saidHome()) { st.run = null; st.why = "said"; return; }   // I have said it myself: no second "Välkommen hem"
    if (r.acc >= 0 && r.acc <= 50) st.door = U.haversine(r.lat, r.lng, h.lat, h.lng) <= DOOR_M ? st.door + 1 : 0;
    if (!isMe()) { st.run = null; st.why = "other_phone"; return; }
    var nk = nightKey(A), gone = away(A, nk, r, h);
    if (U.ls.get(DONE, "") === nk && nk) { st.why = "done"; tellHome(); return; }
    if (!active(A)) { st.run = null; st.why = "no_activity"; return; }
    if (!gone) { st.run = null; st.why = "not_away"; return; }
    var ci = myCi(A), had = st.run;
    var o = homeStep({ fix: { lat: r.lat, lng: r.lng, acc: r.acc, t: r.t || now() }, home: h, ci: ci && isFinite(ci.lat) ? { lat: +ci.lat, lng: +ci.lng } : null,
      bars: barsNear(r), lastBar: st.lastBar, run: st.run });
    st.run = o.run; st.lastBar = o.lastBar; st.why = o.why;
    if (o.why === "first") log("first", { d: bucket(o.d) });
    else if (had && !o.run) log("left", { d: bucket(o.d || 0), n: had.n, why: o.why });
    if (o.act) act(A, o.d, nk);
  }
  function saidHome() { try { return window.PN.home.state().home; } catch (e) { return false; } }
  function walkOn() { try { var m = window.HEMFOLJ._mine(); return !!(m && m.live); } catch (e) { return false; } }
  /* SAFETY (1 Jan 2027, review fault 6b): the zone (up to 200 m) is good enough for my own answer. It is not good enough to tell the friends
     "hemma" and to take my last pin away: a person who sits down in the snow 140 m from the door looks the same. So that waits for the
     door, as in Följ mig hem (hemfolj.js arrivedCheck). The phone is read once a minute, so two readings are a minute apart. */
  var DOOR_M = 40, DOOR_N = 2;
  function tellHome() {
    if (!st.owed || st.door < DOOR_N) return;
    st.owed = false; try { window.PN.home.done("auto", { auto: true }); } catch (e) {}   // lane home: the group list says "hemma", the pin goes away; no push
  }
  function act(A, d, nk) {
    if (st.busy) return;
    st.busy = true; st.why = "act";
    try { U.ls.set(DONE, nk); } catch (e) {}
    var ci = myCi(A), prevSt = ikvMine(), walk = null, done = [];
    try { var m = window.HEMFOLJ && window.HEMFOLJ._mine && window.HEMFOLJ._mine(); if (m && m.live) walk = m; } catch (e) {}
    st.undo = { ci: ci ? { id: String(ci.id), name: ci.name, lat: +ci.lat, lng: +ci.lng, at: ci.at } : null, st: prevSt };
    var steps = [];
    if (ci && A.rpc) steps.push(A.rpc("check_out").then(function (res) {
      if (res && res.error) return;
      try { U.ls.del("olnu.checkin"); } catch (e) {}
      done.push("co");
      try { A.updateCounts(); A.refresh(); } catch (e) {}
    }, function () {}));
    if (prevSt !== "hemma") { setIkv("hemma"); done.push("ikv"); }
    if (walk) { try { window.HEMFOLJ._arrive(true); done.push("walk"); } catch (e) {} }   // the normal "Hemma ✓" to the watchers
    Promise.all(steps).then(function () {
      st.busy = false; st.run = null;
      if (!walk) { st.owed = true; tellHome(); }   // (a walk does it in hemfolj.js)
      log("auto", { d: bucket(d), n: done.join(","), ci: ci ? 1 : 0 });
      try { A.toastClear && A.toastClear("ah-home"); } catch (e) {}
      A.toast("Välkommen hem 🏠 — vi satte dig som Hemma", { id: "ah-home", ms: 10000, cls: "ah-toast", action: { label: "Ångra", fn: undo } });
    });
  }
  function undo() {
    var A = api(), u = st.undo; if (!A || !u) return;
    st.undo = null; st.owed = false;
    log("undo", {});
    try { window.PN.home.undo({ quiet: true, st: u.st && u.st !== "hemma" ? u.st : null, silent: true }); } catch (e) {}   // lane home: the pin comes back
    if (u.st !== "hemma") setIkv(u.st || null);
    if (u.ci && A.rpc) {
      A.rpc("check_in", { p_bar_id: u.ci.id, p_bar_name: String(u.ci.name || "Krogen").slice(0, 60), p_lat: u.ci.lat, p_lng: u.ci.lng }).then(function (r) {
        if (r && !r.error) {
          try { U.ls.setJSON("olnu.checkin", { id: u.ci.id, name: u.ci.name, lat: u.ci.lat, lng: u.ci.lng, at: u.ci.at || Date.now(), until: A.nightEnd() }); } catch (e) {}
          try { A.updateCounts(); A.refresh(); } catch (e) {}
        }
      });
    }
    A.toast("Ångrat. Du är kvar ute.", { id: "ah-home", ms: 3000 });
  }

  /* ---------- settings (inside the auto check-in section, js/autoci.js) ---------- */
  function settingsRows(body, el) {
    var A = api(); if (!A || !A.LIVE || !el) return;
    var ic = function (n) { try { return window.PNI ? window.PNI.svg(n, "pi-lead") : ""; } catch (e) { return ""; } };
    if (!home()) {
      var s = el("button", { type: "button", class: "btn btn-block pn-swb ah-set" });
      s.innerHTML = ic("home") + '<span class="pn-sw-l">Ställ in hem</span>';
      s.addEventListener("click", function () { try { window.HOMEZONE.open({ then: function () { try { A.toast("Hemmet är sparat. Auto hemma är på.", { id: "ah-set", ms: 3500 }); } catch (e) {} } }); } catch (e) {} });
      body.appendChild(el("div", { class: "row ah-row" }, [s]));
      body.appendChild(el("p", { class: "muted ah-hint", text: "Tryck på kartan där du bor, eller ”Använd nuvarande plats”. Sparas bara på telefonen." }));
      return;
    }
    var v = on(), b = el("button", { type: "button", class: "btn btn-block pn-swb ah-row", role: "switch", "aria-checked": String(v) });
    b.innerHTML = ic("home") + '<span class="pn-sw-l">Sätt mig som hemma automatiskt</span><span class="switch" aria-hidden="true" aria-checked="' + v + '"></span>';
    b.addEventListener("click", function () {
      var nv = b.getAttribute("aria-checked") !== "true"; setOn(nv); b.setAttribute("aria-checked", String(nv));
      var dot = b.querySelector(".switch"); if (dot) dot.setAttribute("aria-checked", String(nv));
      A.toast(nv ? "Auto hemma på. Bara när appen är öppen." : "Auto hemma av.", { id: "ah-set", ms: 3000 });
    });
    body.appendChild(el("div", { class: "row ah-set" }, [b]));
    body.appendChild(el("p", { class: "muted ah-hint", text: "2 min hemma (inte på en krog) efter en kväll ute: utcheckad, Hemma, Följ mig hem klar. Hemmet stannar på telefonen." }));
  }

  function hook() {
    if (hooked || !window.AUTOCI || !window.AUTOCI.listen) return;
    hooked = true;
    window.AUTOCI.listen(function (type, x) { if (type === "fix" && x) onFix({ lat: +x.lat, lng: +x.lng, acc: +x.acc, t: now() }); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", hook); else hook();
  setTimeout(hook, 2000);
  window.AUTOHOME = { on: on, setOn: setOn, settingsRows: settingsRows, again: function () { again(); },
    state: function () { return { run: st.run, why: st.why, home: !!home(), on: on(), undo: !!st.undo }; },
    _fix: function (r) { onFix(Object.assign({ t: now() }, r)); }, _skew: function (ms) { skew += ms; return skew; }, _undo: undo, _step: homeStep };
})();
