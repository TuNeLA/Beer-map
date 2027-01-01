/* PintsNow — PN.figureUI: where the full figure lives (lane figure, 1 Jan 2027). The drawing itself = js/avatar-figure.js.
   - my profile: the figure stands on its own background (js/avatar.js paintEl -> paint()). A tap = it waves. The pen = the editor.
   - a friend's page (js/profilecard.js -> page()): the same, and the name under it.
   - the editor (js/avatar-rooms.js): the whole person, and for face and hair the camera goes to the head.
   - no character yet: a dashed person with a plus, and ready people to start from (js/avatar-looks.js). The last step of the guide: the new person waves.
   Life: two or three blinks and three slow breaths after it comes, then still (DESIGN.md "Motion" 3: no endless loop). Reduced motion: still;
   a tap shows the waving pose at once and goes back.
   Nothing is sent and nothing is saved here. Styles: figure.css. */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {};
  function L(s, e) { return !W.I18N || W.I18N.lang !== "en" ? s : e; }
  function still() { try { return W.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
  function ms(tok, fb) { return W.SMOOTH && W.SMOOTH.ms ? W.SMOOTH.ms(tok, fb) : fb; }
  function ease(tok, fb) { return W.SMOOTH && W.SMOOTH.ease ? W.SMOOTH.ease(tok, fb) : fb; }
  function on() { return !!(PN.figure && W.AVATAR && W.AVATAR.parts && W.AVATAR.on()); }
  function store() { return W.OLNU_STORE ? 1 : 0; }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  /* ---------- the plate: the person's own background, with a floor to stand on ---------- */
  var RING = ["", "rank", "silver", "gold", "plat", "dia", "gold", "blue", "neon", "fire", "star", "gold", "gold"];
  function bgHTML(spec) {
    var r = W.AVATAR.parts(spec, {}), b = ""; r.parts.forEach(function (p) { if (p[0] === "bg") b = p[1]; });
    return '<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' + b.replace(/__ID__/g, W.AVATAR.newId()) + "</svg>";
  }

  /* ---------- life ---------- */
  function q(el, s) { return el.querySelector(s); }
  function show(n, yes) { if (n) { if (yes) n.removeAttribute("display"); else n.setAttribute("display", "none"); } }
  function calm(el) {   // stop all that moves
    var m = el.__fig; if (!m) return;
    (m.t || []).forEach(clearTimeout); m.t = []; if (m.raf) cancelAnimationFrame(m.raf); m.raf = 0;
    (m.an || []).forEach(function (a) { try { a.cancel(); } catch (e) {} }); m.an = [];
  }
  function idle(el, blink) {
    var m = el.__fig; if (!m || still()) return;
    var lid = q(el, ".fg-lid"), up = q(el, ".fg-up");
    if (lid && blink !== false) [1500, 4300, 7900].forEach(function (t) { m.t.push(setTimeout(function () { if (!el.isConnected || m.raf) return; show(lid, true); m.t.push(setTimeout(function () { show(lid, false); }, ms("--m-3", 150))); }, t)); });
    if (up && up.animate && !up.getAttribute("transform")) try { m.an.push(up.animate([{ transform: "translateY(0)" }, { transform: "translateY(1.1px)" }, { transform: "translateY(0)" }], { duration: ms("--m-8", 900) * 3.8, iterations: 3, easing: ease("--e-io", "ease-in-out") })); } catch (e) {}
  }
  function mix(a, b, t) { return a + (b - a) * t; }
  function io(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(2 - 2 * t, 2) / 2; }
  // the wave: the free arm goes up (--m-5), the hand swings three times, the arm goes down (--m-5). The face smiles meanwhile
  function wave(el) {
    var m = el.__fig; if (!m || !m.make || m.raf || m.hold) return false;
    var f1 = q(el, ".fg-f1"), f2 = q(el, ".fg-f2"), hd = q(el, ".fg-hd"), hb = q(el, ".fg-hb"), g = q(el, m.make.free > 0 ? ".fg-ar" : ".fg-al"), side = m.make.free, F = PN.figure.ARMS;
    if (!g) return false;
    var a0 = m.make.arms[side > 0 ? 1 : 0], a1 = F.vink, rest = g.innerHTML, tilt0 = hd && hd.getAttribute("transform");
    var up = ms("--m-5", 300), swing = ms("--m-7", 600) * 1.5, all = up * 2 + swing, t0 = 0;
    function face(smile) { show(f1, !smile); show(f2, smile); }
    function head(d) { [hd, hb].forEach(function (x) { if (!x) return; if (d == null) { if (tilt0) x.setAttribute("transform", tilt0); else x.removeAttribute("transform"); } else x.setAttribute("transform", "rotate(" + d + " 100 74)"); }); }
    function pose(k, r) {   // k = how far up (0 to 1), r = the swing of the hand round the elbow, in radians
      var ex = mix(a0[0][0], a1[0][0], k), ey = mix(a0[0][1], a1[0][1], k), hx = mix(a0[1][0], a1[1][0], k) - ex, hy = mix(a0[1][1], a1[1][1], k) - ey, c = Math.cos(r), s = Math.sin(r);
      hx += Math.sin(Math.PI * k) * 7;   // on its way up the hand goes outside the body
      g.innerHTML = m.make.arm(side, [[ex, ey], [ex + hx * c - hy * s, ey + hx * s + hy * c]], k > 0.45 ? "open" : "rest"); head(Math.round(k * 30 * side) / 10);
    }
    function end() { m.raf = 0; m.hold = 0; g.innerHTML = rest; face(false); head(null); }
    face(true);
    if (still()) { pose(1, 0); m.hold = setTimeout(end, 1400); return true; }
    try { if (W.FX && W.FX.vibrate) W.FX.vibrate(8); } catch (e) {}
    m.raf = requestAnimationFrame(function step(t) {
      if (!el.isConnected) { m.raf = 0; return; }
      if (!t0) t0 = t; var d = t - t0;
      if (d >= all) { end(); return; }
      if (d < up) pose(io(d / up), 0); else if (d < up + swing) pose(1, Math.sin((d - up) / swing * Math.PI * 6) * 0.3); else pose(1 - io((d - up - swing) / up), 0);
      m.raf = requestAnimationFrame(step);
    });
    return true;
  }

  /* ---------- one person on a plate. p = {a: spec, r: rank}. o = {name (a friend), pose, mood, plate: false, blink: false, quiet: no first hello} ---------- */
  function mount(el, p, o) {
    o = o || {}; calm(el);
    var mk = PN.figure.make(p.a, { live: 1, r: p.r, dry: store(), pose: o.pose, mood: o.mood }), ring = RING[p.a.fr | 0];
    el.classList.add("fig"); el.classList.remove("fig-none"); el.removeAttribute("data-av-edit");
    el.innerHTML = (o.plate === false ? "" : '<span class="fig-plate" aria-hidden="true"' + (ring ? ' data-ring="' + ring + '"' : "") + ">" + bgHTML(p.a) + "</span>") + '<span class="fig-f" aria-hidden="true">' + mk.html + "</span>";
    el.__fig = { make: mk, t: [], an: [], raf: 0, hold: 0 };
    el.setAttribute("role", "button"); el.setAttribute("tabindex", "0"); el.setAttribute("aria-label", (o.name ? o.name + ": " : L("Din karaktär: ", "Your character: ")) + PN.figure.words(p.a, store()) + L(". Tryck så vinkar den.", ". Tap and it waves."));
    idle(el, o.blink);
    if (!ls("olnu.figHi") && !still() && !o.quiet) { ls("olnu.figHi", "1"); el.__fig.t.push(setTimeout(function () { if (el.isConnected) wave(el); }, 900)); }   // the very first time it says hello by itself
  }
  // the small round button on my plate: a plus while there is no character (pnds.css .av-new), else the pen
  function penSays(box, none) {
    var pen = box && box.querySelector && box.querySelector(":scope > .av-pen"); if (!pen) return;
    box.classList.toggle("av-new", none); pen.setAttribute("aria-label", none ? L("Skapa din karaktär", "Create your character") : L("Ändra din karaktär", "Edit your character"));
  }
  // no character yet: a dashed person with a plus. An <img>, not an <svg>: nobody has drawn this person yet
  function empty(el) {
    calm(el); el.__fig = null;
    el.classList.add("fig", "fig-none"); el.setAttribute("role", "button"); el.setAttribute("tabindex", "0"); el.setAttribute("data-av-edit", "1"); el.setAttribute("aria-label", L("Skapa din karaktär", "Create your character"));
    el.innerHTML = '<span class="fig-plate" aria-hidden="true"></span><img class="fig-f" alt="" src="' + url(PN.figure.blank({ dash: "#ffc24d" })) + '">';
    penSays(el.parentNode, true);
  }
  function url(svg) { return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); }
  function tap(e) {
    var t = e.target && e.target.closest ? e.target.closest(".fig") : null; if (!t || !t.__fig) return;
    if (e.type === "keydown") { if (e.key !== "Enter" && e.key !== " ") return; e.preventDefault(); }
    wave(t);
  }
  document.addEventListener("click", tap); document.addEventListener("keydown", tap);

  /* ---------- my profile. avatar.js paintEl calls paint(el, target, person, none). true = done here ---------- */
  function paint(el, tgt, p, none) {
    if (!on() || !el.hasAttribute("data-fig")) return false;
    if (!p) { if (none) { if (!tgt.classList.contains("fig-none")) empty(tgt); starters(el); } return !!none; }
    var sig = JSON.stringify([p.a, p.r]); if (el.__sig === sig && tgt.__fig) return true;
    el.__sig = sig; el.classList.remove("av-ph"); mount(tgt, p); penSays(el, false); starters(el);
    return true;
  }
  // the hero of the profile was just written: draw the person in the same frame, so nothing pops in
  function now(box) { var el = box && box.querySelector(".pf-av[data-fig]"); if (el && on() && W.AVATAR.paintEl) W.AVATAR.paintEl(el); }
  /* "Vem är mest lik dig?": six people under the hero while I have no character. A tap = the step by step guide starts with that person */
  function starters(el) {
    var box = el.closest(".pf-hero"), old = box && box.querySelector(":scope > .fig-start"), none = !!(W.AVATAR.meRaw() && !W.AVATAR.me());
    if (!box || !PN.looks) return;
    if (!none) { if (old) old.remove(); return; }
    if (old) return;
    var sec = document.createElement("div"); sec.className = "fig-start"; sec.setAttribute("role", "group"); sec.setAttribute("aria-label", L("Vem är mest lik dig?", "Who looks most like you?"));
    sec.innerHTML = "<b>" + L("Vem är mest lik dig?", "Who looks most like you?") + "</b><small>" + L("Börja där. Ändra allt sen.", "Start there. Change it all later.") + '</small><div class="fig-row"></div>';
    var row = sec.lastChild;
    PN.looks.PEOPLE.forEach(function (x, i) {
      var b = document.createElement("button"); b.type = "button"; b.className = "fig-pick"; b.setAttribute("aria-label", L("Person ", "Person ") + (i + 1) + ": " + L(x.t[0], x.t[1]));
      b.innerHTML = '<img alt="" src="' + url(PN.figure.svg(x.a, { shadow: false })) + '">';
      b.addEventListener("click", function (e) { e.stopPropagation(); try { W.AVWIZ.open({ from: JSON.parse(JSON.stringify(x.a)) }); } catch (er) {} });
      row.appendChild(b);
    });
    var at = box.querySelector(":scope > .avw-cta") || box.querySelector(".pf-top"); at.parentNode.insertBefore(sec, at.nextSibling);
  }

  /* ---------- a friend's page. profilecard.js calls page(v, spec, d) when the saved character is there ---------- */
  function page(v, spec, d) {
    if (!on() || !spec || !v || !v.av || !d || !d.a) return false;
    var nm = (d.name || (v.o && v.o.name) || ""), el = v.fig;
    if (!el) { el = v.fig = document.createElement("div"); el.className = "fig-page"; (v.fc ? v.hero : v.av.parentNode).insertBefore(el, v.fc ? v.hero.firstChild : v.av); if (!v.fc) v.av.hidden = true; }
    if (v.fc && v.page) v.page.classList.add("has-fig");   // js/friendcard.js: a friend who is not out = the whole person in the place of the round face (figure.css)
    mount(el, { a: spec, r: d.r }, { name: d.me ? "" : nm, quiet: true });
    return true;
  }

  /* ---------- the last step of the guide (js/avwiz.js paintDone): the new person stands there and says hello ---------- */
  function done(el, spec, r) {
    if (!on() || !spec) return false;
    var calmNow = still(); mount(el, { a: spec, r: r }, { quiet: true, pose: calmNow ? "vinka" : undefined, mood: calmNow ? "glad" : undefined });
    if (!calmNow) el.__fig.t.push(setTimeout(function () { if (el.isConnected) wave(el); }, ms("--m-6", 450)));
    return true;
  }

  PN.figureUI = { mount: mount, done: done, wave: wave, calm: calm, paint: paint, now: now, page: page, empty: empty, url: url, bgHTML: bgHTML, on: on, store: store, still: still, ms: ms, ease: ease };
})();
