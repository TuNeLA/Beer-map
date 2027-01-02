/* PintsNow — PN.skalfx: how a skål between two people looks (lane card, 1 Jan 2027; R4 6.5, T6 S4).
   ONE moment, ONE design: "my face comes to the friend's face". In the card (88 px) both characters raise their own glass and the
   glasses meet; in a row of a list (40 px) my small face comes to the corner of the friend's face; on the map one ring at the
   friend (js/friendcard.js ring). Why not the two flying mugs of T6 S4: a mug is nobody, a face is somebody; the friend is why I
   tap; and after the moment the two faces stay side by side, so "I said skål tonight" can be seen again later.
   The glass is the avatar's own hand item (js/avatar.js "hi"): the character that holds a wine glass raises a wine glass. My side
   is a mirror picture, so the two glasses stand in the middle. 900 ms in all (--m-8), starts in the same frame as the tap.
   Who drives tonight: water. Store build (FX.store()): no glass, no sparks: the two faces and a check. Reduced motion: the end
   picture at once. No saved character: the letter disc does the same move, with no glass.
   mood(spec, name) gives a COPY of a character with an other face (only eyes, brows, mouth and hand change: it is still you). */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {};
  // R4 6.5: ey eyes, br brows, mt mouth, hi hand (numbers of AVATAR.NAMES). Skål: the hand comes from glassOf()
  var MOOD = { skal: { ey: 1, br: 2, mt: 21, hi: 0 }, kommer: { ey: 10, br: 2, mt: 7, hi: 3 }, haha: { ey: 16, br: 2, mt: 2, hi: 0 }, hjarta: { ey: 12, br: 12, mt: 11, hi: 0 }, var: { ey: 15, br: 8, mt: 5, hi: 3 } };
  var DRINK = { 1: 1, 2: 1, 6: 1, 7: 1, 11: 1, 13: 1, 14: 1, 16: 1 }, PINT = 1, WATER = 16;
  function safe(f, d) { try { var v = f(); return v === undefined ? d : v; } catch (e) { return d; } }
  function still() { return !!(W.SMOOTH && W.SMOOTH.reduced && W.SMOOTH.reduced()); }
  function store() { return !!(W.FX && W.FX.store && W.FX.store()); }
  function ms(t, fb) { return W.SMOOTH && W.SMOOTH.ms ? W.SMOOTH.ms(t, fb) : fb; }
  function ease(t, fb) { return W.SMOOTH && W.SMOOTH.ease ? W.SMOOTH.ease(t, fb) : fb; }
  function mood(spec, name) {
    var m = MOOD[name], s = {}; Object.keys(spec || {}).forEach(function (k) { s[k] = spec[k]; });
    if (m) Object.keys(m).forEach(function (k) { s[k] = m[k]; });
    return s;
  }
  // what the character holds: its own drink, else a pint; water for the driver; nothing in a store build
  function glassOf(spec, drives, inStore) {
    if (inStore || !spec) return 0;
    if (drives) return WATER;
    return DRINK[spec.hi] ? spec.hi : PINT;
  }
  function iDrive() { return !!safe(function () { return W.SKJUTS.driving(); }, false); }
  // only the hand with the glass, on a clear ground (js/avatar.js draws each layer apart), so that it can move by itself
  function handHTML(p, drives) {
    var g = p && p.a ? glassOf(p.a, drives, store()) : 0; if (!g || !W.AVATAR || !W.AVATAR._layers) return "";
    var s = mood(p.a, "skal"); s.hi = g;
    return safe(function () { return W.AVATAR._layers(s, {}).held; }, "") || "";
  }
  function personOf(name, me) {
    var A = W.AVATAR; if (!A || !A.on || !A.on()) return null;
    if (me) { var m = A.me && A.me(); return m ? { a: m.spec, r: m.facts ? m.facts.r : 1 } : null; }
    var hit = null; (safe(function () { return A._caches(); }, []) || []).forEach(function (c) { var p = c && c.byName && c.byName[name]; if (!hit && p && !p.is_me && p.a) hit = p; });
    return hit;
  }

  /* ---------- the card: two faces ---------- */
  function arm(c, cls, html) {   // the hand with the glass: over both faces, moves with its face
    var a = document.createElement("span"); a.className = "fc-arm" + cls; a.innerHTML = '<span class="fc-hand">' + html + "</span>"; c.duo.appendChild(a); return a;
  }
  function parts(c) { return [].slice.call(c.duo.querySelectorAll(".fc-arm,.fc-hit")); }
  function rest(c) {   // the picture after the moment; also when the card opens again later tonight
    var F = PN.friendCard, mine = personOf("", true), hers = c.person && c.person.a ? c.person : personOf(c.name);
    c.me.innerHTML = '<span class="fc-in">' + F.faceHTML("", true, "skal", mine) + "</span>";
    c.her.innerHTML = '<span class="fc-in">' + F.faceHTML(c.name, false, "skal", hers) + "</span>";
    parts(c).forEach(function (e) { e.remove(); });
    c.me.hidden = false; c.duo.classList.add("two");
    arm(c, " her", handHTML(hers, false)); arm(c, "", handHTML(mine, iDrive()));
    var x = document.createElement("span"); x.className = "fc-hit"; x.innerHTML = store() ? '<span class="fc-ok">' + (W.PNI ? W.PNI.svg("check", "") : "") + "</span>" : "<i></i><i></i><i></i><i></i><i></i>"; c.duo.appendChild(x);
  }
  function play(c) {
    if (!c || !c.duo) return;
    var was = c.duo.classList.contains("two"); rest(c);
    if (was || still() || !c.me.animate) return;
    var D = ms("--m-8", 900), I = ease("--e-in", "ease-out"), S = ease("--e-std", "ease"), O = ease("--e-out", "ease-in"), N = ease("--e-lin", "linear"), back = 0.32, hit = 0.5, X = 36;
    var at = function (x, r) { return "translateX(" + x + "px) rotate(" + r + "deg)"; };
    // I come from the left, the friend makes room; both lean back, then to each other at the hit, then they stand again
    var mine = [{ transform: at(-X - 130, 0), opacity: 0, easing: I }, { transform: at(-X - 7, -9), opacity: 1, offset: back, easing: O }, { transform: at(-X + 2, 7), offset: hit, easing: S }, { transform: at(-X, 0), opacity: 1 }];
    var hers = [{ transform: at(0, 0), easing: I }, { transform: at(X + 7, 9), offset: back, easing: O }, { transform: at(X - 2, -7), offset: hit, easing: S }, { transform: at(X, 0) }];
    c.me.animate(mine, { duration: D, easing: N }); c.her.animate(hers, { duration: D, easing: N });
    c.duo.querySelectorAll(".fc-arm").forEach(function (a) {
      var h = a.classList.contains("her"), d = h ? -1 : 1, g = a.firstChild;
      a.animate(h ? hers : mine, { duration: D, easing: N });
      // the glass comes up, goes back with the arm, and meets the other one a little higher
      if (g.firstChild) g.animate([{ transform: "translateY(30%)", opacity: 0, easing: I }, { transform: "translateY(0) rotate(" + -6 * d + "deg)", opacity: 1, offset: back, easing: O }, { transform: "translate(" + 2 * d + "%,-14%) rotate(" + 9 * d + "deg)", offset: hit, easing: S }, { transform: "none", opacity: 1 }], { duration: D, easing: N });
    });
    var x = c.duo.querySelector(".fc-hit"), okk = x.querySelector(".fc-ok");
    if (okk) { okk.animate([{ transform: "scale(.4)", opacity: 0 }, { transform: "scale(.4)", opacity: 0, offset: back }, { transform: "scale(1)", opacity: 1, offset: 0.6 }, { transform: "scale(1)", opacity: 1 }], { duration: D, easing: S }); return; }
    [].forEach.call(x.querySelectorAll("i"), function (l, i) {   // five short lines over the glasses, once
      var t = "rotate(" + (-64 + i * 32) + "deg) ";
      l.animate([{ transform: t + "translateY(-14px) scaleY(.3)", opacity: 0 }, { transform: t + "translateY(-18px) scaleY(1)", opacity: 1, offset: 0.2, easing: I }, { transform: t + "translateY(-36px) scaleY(.4)", opacity: 0 }], { duration: ms("--m-6", 450), delay: D * hit - 20, easing: N });
    });
  }
  // the server said no: the friend stands alone again
  function undo(c) {
    if (!c || !c.duo) return;
    c.duo.classList.remove("two"); c.me.hidden = true; c.me.innerHTML = ""; parts(c).forEach(function (e) { e.remove(); });
    c.her.innerHTML = PN.friendCard.faceHTML(c.name, false, null, c.person);
  }

  /* ---------- a row of a list: my small face at the corner of the friend's face ---------- */
  function row(av, on, move) {
    if (!av) return;
    var b = av.querySelector(".fl-me");
    if (!on) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement("span"); b.className = "fl-me"; b.setAttribute("aria-hidden", "true"); b.innerHTML = PN.friendCard.faceHTML("", true); av.appendChild(b); }
    if (move && !still() && b.animate) b.animate([{ transform: "translate(-26px,6px) scale(.5)", opacity: 0 }, { transform: "translate(2px,0) scale(1.12)", opacity: 1, offset: 0.6 }, { transform: "none", opacity: 1 }], { duration: ms("--m-6", 450), easing: ease("--e-in", "ease-out") });
  }

  PN.skalfx = { mood: mood, MOOD: MOOD, glassOf: glassOf, play: play, rest: rest, undo: undo, row: row };
})();
