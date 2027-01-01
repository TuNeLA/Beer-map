/* PintsNow — PN.figure: the FULL FIGURE of a character (lane figure, 1 Jan 2027; owner: "customisable character and clothes").
   One person from hair to shoes in a box of 200 x 214 (viewBox "0 -14 200 214", soles at y 192). Pure drawing: no DOM, no server, nothing saved.
   - The head is today's art of js/avatar.js, not a second version: PNAV layers in a 100 box -> translate(37.5 -10.5) scale(1.25). So every saved
     character, all hats, hair, beards and glasses work at once.
   - Our style is "carved": big simple volumes, one light edge (top left), one shadow edge, no outline, no small detail when it is small (o.small).
   - A limb is a soft tube through 3 points (joint, elbow or knee, end). A sleeve, a cuff or a stripe is a piece of the same tube, so a garment
     is drawn once and fits every pose and every body.
   - The cloth on the body = the bust art of avatar.js + LOW (what hangs below it, drawn here) + one light and one shadow edge over all of it.
   - Trousers and shoes: the top says what fits (TOPS). For plain tops the person's own face picks them (always the same pair for the same person), so
     a group does not stand there in the same jeans. Later keys (server not ready, see plan/night-1jan/lanes/figure-DONE.md): bo body, bt legs, so shoes.
   PN.figure.svg(spec, o) -> SVG text. o = {pose, mood, small, hi, dry (1 = no alcohol in the hand, 2 = no glass at all), shadow: false, r}
   PN.figure.make(spec, o) -> {html, arm(side, [elbow, hand], kind), free} for js/figure-ui.js (the wave).
   PN.figure.pin(spec, pose, size) -> a picture for the map (white edge + a ring on the ground). PN.figure.poseFor(state) -> what a friend does now. */
(function () {
  "use strict";
  var PN = window.PN = window.PN || {};
  var HT = "translate(37.5 -10.5) scale(1.25)", BOX = "0 -14 200 214";
  function nid() { return A().newId() + "f"; }   // the ids of one drawing. The same counter as the face, so two drawings never share an id
  var GOLD = "#ffc24d", WHITE = "#f4f2ec", INK = "#0b1020";
  function f1(x) { return Math.round(x * 10) / 10; }
  function A() { return window.AVATAR; }
  function lum(h) { var c = parseInt(String(h).slice(1), 16); return (0.299 * (c >> 16) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)) / 255; }
  function dist(a, b) { var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), s = 0; [16, 8, 0].forEach(function (k) { var d = ((x >> k) & 255) - ((y >> k) & 255); s += d * d; }); return Math.sqrt(s); }

  /* ---------- the body: half widths of shoulder, waist and hip, arm, leg, and how far the arms stand out ---------- */
  var BODY = [
    { n: ["Rak", "Straight"], sw: 27, ww: 23.6, hp: 23, aw: 13, lw: 17, out: 0 }, { n: ["Bred", "Broad"], sw: 32, ww: 27, hp: 24.6, aw: 15, lw: 18.4, out: 1 },
    { n: ["Smal", "Slim"], sw: 23.6, ww: 19, hp: 20, aw: 11.2, lw: 14.8, out: 0 }, { n: ["Kurvig", "Curvy"], sw: 25, ww: 19, hp: 27, aw: 12, lw: 19.4, out: 3 },
    { n: ["Rund", "Round"], sw: 28.6, ww: 32, hp: 30.4, aw: 14, lw: 19, out: 5.6 }
  ];
  // arms: [elbow, wrist] from the shoulder (x = outward), then the kind of hand. legs: [knee, ankle] from the hip, f = where the toes point
  var ARMS = { ner: [[4.2, 18], [3, 35], "rest"], hoft: [[14.6, 13], [4.4, 27.4], "fist"], upp: [[14.6, 1], [15.6, -20], "fist"], hall: [[6.6, 17.6], [11.6, 2.6], "fist"], vink: [[15.4, 0], [20.6, -20.4], "open"],
    grepp: [[9.6, 15.6], [-5.6, 15], "fist"], spel: [[7.6, 18.6], [-9.6, 26.6], "fist"],   // a guitar: one hand on the neck, one on the strings
    ficka: [[8.4, 17.6], [0.4, 30.6], "none"], kna: [[5, 17], [-3, 29], "rest"], sving: [[8, 17], [15, 30], "rest"], bak: [[7.6, 17], [1.6, 33], "rest"] };
  var LEGS = { sta: { l: [[-1, 28], [-2, 57]], r: [[1, 28], [2, 57]], f: [-1, 1] }, ga: { l: [[-6, 27], [-15, 52.6]], r: [[7.4, 26], [6, 57]], f: [1, 1] }, dans: { l: [[-3.6, 28], [-9, 57]], r: [[13, 20], [5, 41]], f: [-1, 1] },
    sitt: { l: [[-7, 9], [-8, 36]], r: [[7, 9], [8, 36]], f: [-1, 1], down: 21 } };
  // pose = left arm, right arm, legs, lean of the upper body in degrees, tilt of the head
  var POSE = { sta: ["ner", "ner", "sta", 0, 0], vinka: ["ner", "vink", "sta", 1, 3], skal: ["ner", "upp", "sta", -2, -3], ga: ["sving", "bak", "ga", 2, 0], dansa: ["vink", "hoft", "dans", -5, 4], sitta: ["kna", "kna", "sitt", 0, 0],
    ficka: ["ficka", "ficka", "sta", 0, 0], hoft: ["hoft", "ner", "sta", 0, -2], haller: ["ner", "hall", "sta", 0, 0], gitarr: ["grepp", "spel", "sta", 0, -3] };
  // a face for the moment. It is never saved
  var MOOD = { jubel: { ey: 1, br: 2, mt: 21 }, glad: { ey: 1, br: 2, mt: 1 }, lugn: { ey: 1, br: 5, mt: 0 }, spanar: { ey: 15, br: 8, mt: 4 }, hapen: { ey: 2, br: 2, mt: 5 } };
  // small things that belong to a moment (never a saved part): the car key of the driver
  var PROP = { nyckel: function (H) { return H.C(0, -7, 4.4, "none", ' stroke="#d9dee6" stroke-width="1.7"') + H.R(-4.2, -24.6, 8.4, 13.4, 2.8, "#23262f") + H.C(0, -20.4, 1.5, "#3ddc84") + H.R(-2.4, -16.4, 4.8, 1.3, 0.6, "#8b929c") + H.S("M3.6,-6.4 L12,-13", "#d9dee6", 2.4) + H.S("M8.8,-10.4 l2,2.3 M11,-12 l1.6,1.9", "#d9dee6", 1.5); },
    gitarr: function (H) { var w = "#c97a2a"; return '<g transform="translate(-5.6 .6) rotate(26) scale(.9)">' + H.R(-38, -1.9, 32, 3.8, 1, "#5a3a1f") + H.R(-46, -3.2, 9, 6.4, 1.8, "#3b2618") + H.C(-44, -4, 1, "#d9dee6") + H.C(-40.4, -4, 1, "#d9dee6") + H.C(-44, 4, 1, "#d9dee6") + H.C(-40.4, 4, 1, "#d9dee6") +
      H.cel("M-10,-7 C-6,-10.5 -2,-9 1,-7.6 C4,-6.4 6,-9 10,-10.6 C18,-13 24,-7 24,0 C24,7 18,13 10,10.6 C6,9 4,6.4 1,7.6 C-2,9 -6,10.5 -10,7 C-13.4,3.6 -13.4,-3.6 -10,-7Z", w, { w: [1.4, 1], v: [0.8, 0.8] }) + H.C(1.6, 0, 3.6, "#3b2618") + H.R(12.6, -3.8, 2.3, 7.6, 0.8, "#3b2618") + (H.lite() ? "" : H.S("M-38,-.7 H13 M-38,.7 H13", "#efe9da", 0.4)) + "</g>"; } };
  var ALCO = { 1: 1, 2: 1, 6: 1, 11: 1, 13: 1, 14: 1 }, GLASS = { 7: 1, 16: 1, 18: 1 };   // dry 1 = nothing that looks like alcohol (store builds) · dry 2 = no glass or cup at all (a shared picture)

  /* ---------- geometry ---------- */
  function torso(b, y, fat) {
    var l = function (x) { return f1(100 - x); }, r = function (x) { return f1(100 + x); }, s = b.sw + fat * 0.5, w = b.ww + fat, h = b.hp + fat;
    return "M" + l(9.5) + ",80 C" + l(14) + ",83 " + l(s - 3) + ",82.5 " + l(s) + ",90 L" + l(w) + ",109 C" + l(w) + ",115 " + l(h) + ",119 " + l(h) + "," + y + " Q100," + (y + 3.6) + " " + r(h) + "," + y +
      " C" + r(h) + ",119 " + r(w) + ",115 " + r(w) + ",109 L" + r(s) + ",90 C" + r(s - 3) + ",82.5 " + r(14) + ",83 " + r(9.5) + ",80 C" + r(6) + ",86 " + l(6) + ",86 " + l(9.5) + ",80Z";
  }
  // w = the width at the joint, in the middle and at the end
  function tube(p, w) {
    var kx = 2 * p[1][0] - (p[0][0] + p[2][0]) / 2, ky = 2 * p[1][1] - (p[0][1] + p[2][1]) / 2;
    function at(t) {
      var u = 1 - t, dx = u * (kx - p[0][0]) + t * (p[2][0] - kx), dy = u * (ky - p[0][1]) + t * (p[2][1] - ky), l = Math.sqrt(dx * dx + dy * dy) || 1;
      return { x: u * u * p[0][0] + 2 * u * t * kx + t * t * p[2][0], y: u * u * p[0][1] + 2 * u * t * ky + t * t * p[2][1], nx: -dy / l, ny: dx / l, a: Math.atan2(dy, dx) * 57.3 - 90,
        w: (t < 0.5 ? w[0] + (w[1] - w[0]) * t * 2 : w[1] + (w[2] - w[1]) * (t * 2 - 1)) / 2 };
    }
    // the piece from a to b (0 to 1). g = wider on each side, dx dy = moved, cap 1 = round at the joint, 2 = round at the end
    function cut(a, b, g, dx, dy, cap) {
      var s = "", e = "", i, t, q, N = 10, first, last;
      for (i = Math.floor(a * N); i <= Math.ceil(b * N); i++) {
        t = Math.max(a, Math.min(b, i / N)); if (i > Math.floor(a * N) && t === a) continue;
        q = at(t); var h = q.w + (g || 0), x = q.x + (dx || 0), y = q.y + (dy || 0);
        s += (s ? "L" : "M") + f1(x + q.nx * h) + "," + f1(y + q.ny * h); e = f1(x - q.nx * h) + "," + f1(y - q.ny * h) + (e ? "L" + e : "");
        if (!first) first = h; last = h; if (t === b) break;
      }
      return s + (cap & 2 ? "A" + f1(last) + "," + f1(last) + " 0 0 0 " : "L") + e + (cap & 1 ? "A" + f1(first) + "," + f1(first) + " 0 0 0 " + s.slice(1).split("L")[0] : "") + "Z";
    }
    function line(a, b) { var s = "", i; for (i = 0; i <= 5; i++) { var q = at(a + (b - a) * i / 5); s += (i ? "L" : "M") + f1(q.x) + "," + f1(q.y); } return s; }
    return { at: at, cut: cut, line: line };
  }
  function paint(H, t, a, b, c, cap) {   // shadow edge, light edge, the colour
    if (H.lite()) return H.P(t.cut(a, b, 0, 0, 0, cap), c);
    return H.P(t.cut(a, b, 0, 0, 0, cap), H.shade(c, -0.2)) + H.P(t.cut(a, b, -0.8, -0.8, -0.3, cap), H.shade(c, lum(c) < 0.2 ? 0.2 : 0.14)) + H.P(t.cut(a, b, -1.35, -0.2, 0.1, cap), c);
  }

  /* ---------- hands: origin = the wrist, fingers to +y, thumb to +x (towards the body) ---------- */
  function hand(H, q, side, c, kind) {
    if (kind === "none") return "";
    var d = H.shade(c, -0.2), l = H.shade(c, lum(c) < 0.3 ? -0.34 : -0.24), lite = H.lite(), h;
    if (kind === "open" && !lite) {
      var F = "M-3.5,8 L-5.6,14.2 M-1,8.6 L-1.7,16 M1.5,8.4 L2.4,15.4 M3.8,7.4 L6,12.6 M3.4,3.4 L8.6,5.6", PA = "M-4.3,-2.4 C-5.6,2 -5.9,6 -5.2,9 C-3,11.4 3.4,11.2 5.2,8.4 C5.7,5.4 5,1.4 4.3,-2.4Z";
      h = '<g transform="translate(.5 .4)">' + H.S(F, d, 3.7) + H.P(PA, d) + "</g>" + H.S(F, c, 3.1) + H.P(PA, c) + H.S("M-2.2,4.6 Q.4,6.4 3,4.4", l, 0.7, ' opacity=".7"');
    } else if (kind === "fist") {
      h = H.P("M-4.6,-2.6 C-6.6,1 -6.9,6.4 -4.4,8.8 C-1.4,11 3.4,10.8 5.6,8.2 C7.4,5.4 6.2,.4 4.6,-2.6Z", d) + H.P("M-4.6,-2.6 C-6.6,1 -6.8,5.8 -4.6,7.9 C-1.8,9.9 2.6,9.8 4.7,7.4 C6.2,5 5.2,.4 4,-2.6Z", c) +
        (lite ? "" : H.S("M-3.3,5.2 V8.4 M-.5,5.8 V9.2 M2.3,5.4 V8.6", l, 0.8)) + H.P("M3.4,-.4 C6.8,.2 7.8,3.4 5.6,4.8 C3.8,5.6 1.4,4.6 .6,3.2Z", lite ? c : H.shade(c, 0.07));
    } else {
      h = H.P("M-3.9,-3 C-4.4,-.4 -5.9,3 -5.4,6.6 C-4.9,9.8 -3.1,11.9 -.4,12 C2.6,12 4.6,9.6 4.9,6.2 C5.1,2.8 4.3,-.4 3.9,-3Z", d) + H.P("M-3.9,-3 C-4.4,-.4 -5.9,3 -5.3,6.3 C-4.9,9 -3.2,11 -.9,11 C1.8,11 3.6,8.9 3.9,5.8 C4.1,2.8 3.3,-.4 2.7,-3Z", c) +
        (lite ? "" : H.S("M-2.2,7.8 L-1.9,10.4 M.3,8 L.3,10.5", l, 0.7)) + H.P("M2.4,-.6 C5.8,0 7.7,3.2 7.1,6.2 C6.6,8.1 4.5,8 3.9,6.2 C3.5,4.8 2.8,2.2 2.4,-.6Z", H.shade(c, -0.07));
    }
    return '<g transform="translate(' + f1(q.x) + " " + f1(q.y) + ") rotate(" + Math.round(q.a) + ") scale(" + side * 1.08 + ' 1.08)">' + h + "</g>";
  }

  /* ---------- shoes: origin = the ankle, ground at y 9, toe to +x. [name, how far down the trousers go, art(H, accent)] ---------- */
  function sneaker(up, sole, lace) {
    return function (H, ac) {
      return H.P("M-6.9,-6 C-7,-2 -7.9,1.6 -8,6 L13.4,6 C13.6,2.4 10.8,.4 7.4,-.9 C5.8,-1.6 5.2,-3.6 5.1,-6Z", up) + H.P("M-6.9,-6 C-7,-2.6 -7.6,.4 -7.9,3.4 L-3.6,3.4 C-3.2,.4 -3.4,-3 -3.6,-6Z", ac) +
        H.P("M9,0 C11.8,1.2 13.6,3 13.4,6 L8.2,6 C7.6,4 7.9,1.6 9,0Z", H.shade(up, -0.07)) + H.S("M3.2,-3 L6.6,-1.6 M1.8,-.2 L5.6,1.2", lace, 1.1) + H.P("M-8.4,5.2 H13.9 C14.6,7.2 13.8,9 12,9 H-6.8 C-8.4,9 -8.9,7.2 -8.4,5.2Z", sole) + H.S("M-7.6,6.3 H13", H.shade(sole, -0.14), 0.7);
    };
  }
  function dress(c) {
    return function (H) { return H.P("M-6.6,-5 C-6.8,-1 -7.6,2 -7.6,6.6 L14.2,6.6 C14.6,3.4 11.4,1.4 7.4,.2 C5.6,-.6 5,-2.6 4.9,-5Z", c) + H.S("M7.4,2.4 C9.4,2.8 11,3.6 12,4.8", H.shade(c, 0.45), 1, ' opacity=".8"') + H.P("M-8,6 H14.6 V7.6 H-2.4 V9.2 H-8Z", H.shade(c, -0.5)); };
  }
  var SHOE = {
    vit: ["White trainers", 1, sneaker("#f2f0ea", "#d5dae1", "#9aa3ad")], mork: ["Dark trainers", 1, sneaker("#343948", "#f2f0ea", "#8b93a5")],
    kanga: ["Boots", 0.78, function (H) { return H.P("M-8,-14 H7 V-4.6 C9.6,-1 14.4,-1 15,5.6 H-8.6Z", "#9a6636") + H.P("M-8,-14 H-3 C-3.6,-8 -3.4,-1 -4.4,5.6 H-8.6Z", "#b07a46") + H.P("M-9,-16.6 C-6,-18 5,-18 8,-16.6 L8,-12 C4,-10.8 -5,-10.8 -9,-12Z", "#e6d6b4") + H.S("M1.8,-9 H6.6 M2.2,-5.4 H7.4 M4.4,-2 L9.4,-1.6", "#f5c518", 1.2) + H.P("M-9.2,4.8 H15.6 V7.6 C15.6,8.6 15,9.2 14,9.2 H-7.6 C-8.6,9.2 -9.2,8.6 -9.2,7.6Z", "#2f231a"); }],
    svart: ["Black boots", 0.8, function (H) { return H.P("M-7.6,-13.6 H6.6 V-4.4 C9,-1 13.6,-.8 14.4,5.8 H-8Z", "#23242b") + H.P("M-7.6,-13.6 H-3.4 C-3.8,-8 -3.6,-1 -4.4,5.8 H-8Z", "#3b3d48") + H.S("M2,-9.4 H6 M2.4,-5.8 H7", "#6c7080", 1) + H.P("M-8.6,5.2 H15 V7.4 H-2.2 V9.2 H-8.6Z", "#0e0f13"); }],
    finsvart: ["Black dress shoes", 1, dress("#1c1d23")], finbrun: ["Brown dress shoes", 1, dress("#7a4a28")],
    gummi: ["Rubber boots", 0.66, function (H) { return H.P("M-8.6,-22.6 H7.8 L7.2,-4.6 C10,-1 14.8,-1 15.2,5.6 H-8.8Z", "#3f7a52") + H.P("M-8.6,-22.6 H-3.4 C-3.6,-12 -3.6,-3 -4.6,5.6 H-8.8Z", "#5b9a70") + H.P("M-9.2,-23.6 H8.4 V-20 H-9.2Z", "#2c5a3b") + H.P("M-9.4,5 H15.8 V9.2 H-9.4Z", "#1d3a28"); }]
  };
  /* ---------- legs: c colour, w width at [hip, knee, ankle] as a part of the leg, len = where the cloth stops (the rest is skin or sock), bands [from, to, colour, wider], line = a side stripe ---------- */
  var LEG = {
    jeans: { c: "#44699e", w: [1.06, 0.96, 0.84], bands: [[0.93, 1, "#8fb0d8", 0.5]] }, svarta: { c: "#31343f", w: [1.04, 0.92, 0.78] }, marin: { c: "#2f4068", w: [1.06, 0.98, 0.86] }, sand: { c: "#c3a878", w: [1.06, 0.98, 0.86] },
    gra: { c: "#7d8592", w: [1.06, 1, 0.88] }, oliv: { c: "#656c45", w: [1.08, 1.02, 0.9] }, track: { c: "#2b303d", w: [1.06, 1, 0.84], line: ["#d9dee6", 1.3] },
    falt: { c: "#565d38", w: [1.1, 1.06, 0.94], bands: [[0.3, 0.42, "#434a2b"], [0.66, 0.74, "#6f7549"]] }, off: { c: "#36432c", w: [1.04, 0.98, 0.84], line: ["#c9a44a", 1.4] }, gen: { c: "#2b3623", w: [1.04, 0.98, 0.84], line: ["#c8202a", 2] },
    vita: { c: "#ece9df", w: [1.04, 0.98, 0.86] }, smok: { c: "#1b1c22", w: [1.04, 0.96, 0.82], line: ["#454854", 1.5] }, skel: { c: "#17181c", w: [1.04, 0.94, 0.8], bone: 1 }, klock: { c: "#1d2b53", w: [1, 0.96, 1.16] },
    arb: { c: "#4a5160", w: [1.1, 1.08, 0.96], bands: [[0.42, 0.58, "#333844", -1], [0.8, 0.85, "#e6ecf2"]] }, splint: { c: "#7d8a5a", w: [1.1, 1.06, 0.94], bands: [[0.16, 0.28, "#3f4a2c"], [0.44, 0.56, "#a59e6c"], [0.7, 0.8, "#56603a"]] },
    kna: { c: "#dcb64e", w: [1.12, 1.08, 1.02], len: 0.52, sock: "#f4f2ec", bands: [[0.49, 0.53, "#c8202a", 0.6]] }, par: { c: "#1f3058", w: [1.04, 0.98, 0.84], line: ["#c8202a", 2] }
  };
  // for plain tops: the pairs that go with everything. The face of the person picks the first one, then the one that stands out from the top wins
  var CIVIL = ["jeans", "svarta", "marin", "sand", "gra", "oliv"], FEET = ["vit", "kanga", "svart", "mork", "vit", "finbrun"];

  /* ---------- the tops: what the full figure adds to the bust art of avatar.js ----------
     len sleeve (1 = long), sw wider sleeve, sc sleeve colour, cuff (1 = rib, or a colour), bands [from, to, colour] on the sleeve, low(H, c, s) = the art below the bust (200 box),
     hem, fat (thick cloth), hood(H, c) = behind the neck, collar(H, c) = stands up in front of the neck (both in the 100 box of the head), legs, shoe, over(H, j) = on the shoulders, arm(H, t, side) = on a sleeve, front(H) = an apron */
  function rib(H, c, y, h) { var s = "", x; if (!H.lite()) for (x = 74; x < 128; x += 4.4) s += "M" + f1(x) + "," + f1(y + 1) + " v" + f1(h - 2); return H.R(40, y, 120, h + 6, 0, H.shade(c, -0.12)) + (s ? H.S(s, H.shade(c, -0.28), 0.9) : ""); }
  function fill(H, c, y) { return H.R(40, y, 120, 60, 0, c); }
  function ep(H, c) { return function (H2, j) { return [-1, 1].map(function (k) { return '<rect x="-7" y="-2.3" width="14" height="4.6" rx="2.2" transform="translate(' + f1(100 + k * (j + 1.6)) + " 86.4) rotate(" + k * 24 + ')" fill="' + c + '"/>'; }).join(""); }; }
  function zig(x0, x1, y, h, st) { var s = "M" + x0 + "," + y, u = 0, x; for (x = x0 + st; x <= x1; x += st) { u = 1 - u; s += "L" + f1(x) + "," + f1(y - u * h); } return s; }
  function flap(H, c, y) { return H.R(82, y, 11.4, 3.4, 1, c) + H.R(106.6, y, 11.4, 3.4, 1, c); }
  function dots(H, ys, c, x) { return ys.map(function (y) { return H.C(x || 100, y, 1.25, c); }).join(""); }
  function pat(H, t, list) { return list.map(function (q) { var a = t.at(q[0]); return H.C(f1(a.x), f1(a.y), q[1], q[2]) + (q[3] ? H.C(f1(a.x), f1(a.y), f1(q[1] * 0.45), q[3]) : ""); }).join(""); }
  var TOPS = {
    0: { len: 0.46 },
    1: { cuff: 1, hood: function (H, c) { return H.cel("M29,81 C26.6,67.6 39,63.4 50,63.4 C61,63.4 73.4,67.6 71,81Z", H.shade(c, -0.25), { w: [1.2, 1], v: [0.6, 0.6], hk: 0.2 }); }, low: function (H, c) { return H.P("M87.5,105.8 L112.5,105.8 L118,121.4 L82,121.4Z", H.shade(c, -0.1)) + H.S("M87.5,105.8 L82.4,120.6 M112.5,105.8 L117.6,120.6", H.shade(c, -0.28), 1) + rib(H, c, 123.4, 7); } },
    2: { cuff: 0.25, low: function (H, c) { var d = H.shade(c, -0.25); return H.S("M70,118.3 V134 M90,118.3 V134 M110,118.3 V134 M130,118.3 V134", d, 3.75, ' opacity=".6"') + H.S("M40,119.5 H160 M40,129.5 H160", d, 2.75, ' opacity=".55"') + dots(H, [117, 124.5], d); },
      arm: function (H, t, side, c) { var d = H.shade(c, -0.25); return '<g opacity=".55">' + [0.14, 0.34, 0.54, 0.74].map(function (q) { return H.P(t.cut(q, q + 0.055), d); }).join("") + H.S(t.line(0.04, 0.86), d, 2.6) + "</g>"; } },
    3: { len: 0.48, bands: [[0.38, 0.48, "#eef0ec"]], low: function (H) { return H.P("M72.5,114 H82.5 V134 H72.5Z M117.5,114 H127.5 V134 H117.5Z", "#eef0ec", ' opacity=".9"'); }, legs: "track", shoe: "vit" },
    4: { hem: 132, legs: "falt", shoe: "svart", cuff: "#4a5230", low: function (H, c) { return H.R(95.4, 103.6, 14, 9, 0, c) + fill(H, c, 110.4) + H.S("M100,92 V134", "#3f4527", 1.3) + H.R(82, 112, 12.6, 12, 1.6, "#4a5230") + H.R(105.4, 112, 12.6, 12, 1.6, "#4a5230") + H.R(81.4, 110.8, 13.8, 4.4, 1.2, "#3f4527") + H.R(104.8, 110.8, 13.8, 4.4, 1.2, "#3f4527"); },
      arm: function (H, t, side) { var a = t.at(0.3), b = t.at(0.66); return H.E(f1(a.x + side), f1(a.y), 3.4, 2.6, "#3f4527") + H.E(f1(b.x - side), f1(b.y), 3, 2.4, "#7a7d4a"); } },
    5: { hem: 133, legs: "off", shoe: "finsvart", bands: [[0.84, 0.88, GOLD]], low: function (H, c) { return dots(H, [117.5, 125.4], GOLD) + flap(H, H.shade(c, -0.3), 115); }, over: ep(null, "#5b6a4c") },
    6: { hem: 134, legs: "gen", shoe: "svart", bands: [[0.78, 0.82, GOLD], [0.86, 0.9, GOLD]], low: function (H) { return H.R(40, 116, 120, 4.6, 0, "#7a1f2b") + H.S("M70,116 H130 M70,120.6 H130", GOLD, 0.9) + H.R(96.6, 115.4, 6.8, 5.8, 1, GOLD) + dots(H, [126], GOLD); }, over: ep(null, GOLD) },
    7: { hem: 133, legs: "vita", shoe: "finsvart", bands: [[0.74, 0.77, GOLD], [0.81, 0.84, GOLD], [0.88, 0.91, GOLD]], low: function (H) { return dots(H, [112, 119, 126], GOLD, 94) + dots(H, [112, 119, 126], GOLD, 106); }, over: ep(null, GOLD) },
    8: { hem: 132, legs: "smok", shoe: "finsvart", bands: [[0.95, 1, "#f4f4f2"]], low: function (H) { return H.C(100, 113, 1.4, "#3a3a42") + H.S("M100,115 C98.6,122 96,128 92,135 M100,115 C101.4,122 104,128 108,135", "#33343b", 1) + H.S("M84,116 h8 M108,116 h8", "#33343b", 1.2); } },
    9: { sw: 1.4, fat: 1, legs: "track", shoe: "vit", bands: [[0.52, 0.64, "#f5c518"], [0.67, 0.72, WHITE]], low: function (H) { return H.R(40, 117, 120, 5.2, 0, "#f5c518") + H.R(40, 123.6, 120, 2.2, 0, WHITE); } },
    10: { len: 0.46, bands: [[0.38, 0.46, "#1f5fb0"]], low: function (H) { return H.R(40, 126.4, 120, 2, 0, "#1f5fb0"); }, legs: "jeans", shoe: "vit" },
    11: { cuff: 1, bands: [[0.6, 0.74, "#f4f0e6"]], shoe: "kanga", low: function (H, c) { return H.R(40, 114.6, 120, 6.4, 0, "#f4f0e6") + H.S(zig(74, 128, 119.8, 4, 3), "#c8202a", 1) + rib(H, c, 123.4, 7); } },
    12: { hem: 140, sw: 1.6, fat: 1.6, hood: function (H, c) { return H.cel("M30,81 C28,68.6 40,65 50,65 C60,65 72,68.6 70,81Z", H.shade(c, -0.14), { w: [1.2, 1], v: [0.6, 0.6] }); }, legs: "marin", shoe: "gummi", cuff: "#dcae12", low: function (H, c) { var d = H.shade(c, -0.35); return H.S("M100,114 V144", d, 1.3) + dots(H, [114.5, 122, 129.5], d, 103.75) + H.R(81, 117, 13, 11, 2, H.shade(c, -0.08)) + H.R(107.6, 117, 11, 11, 2, H.shade(c, -0.08)) + H.S("M81,118 H94 M107.6,118 H118.6", d, 1.1); } },
    13: { legs: "svarta", shoe: "vit", cuff: "#527fb2", low: function (H, c) { var d = "#e8a14a", k = ' stroke-dasharray="1.6 1.1"'; return H.S("M100,109 V122", H.shade(c, -0.3), 1.1) + H.R(40, 121.6, 120, 12, 0, H.shade(c, -0.12)) + H.S("M70,123 H130", d, 0.7, k) + H.S("M88,114 L90.6,121 M112,114 L109.4,121", d, 0.7, k) + dots(H, [113.6, 118.6, 126], "#d9dee6", 102.6); } },
    14: { shoe: "svart", low: function (H) { return H.S("M107.5,114.5 L109.4,121", "#c9ced6", 1.25) + H.S("M83,117 L91,113.6", "#c9ced6", 0.9) + H.R(40, 121.4, 120, 12, 0, "#111114") + H.R(104.6, 121.8, 7.6, 6, 1.2, "none", ' stroke="#c9ced6" stroke-width="1.2"') + H.S("M108.4,122.4 V127", "#c9ced6", 0.9); }, arm: function (H, t, side) { var a = t.at(0.86), b = t.at(0.97); return H.S("M" + f1(a.x + side * 2) + "," + f1(a.y) + " L" + f1(b.x + side * 2) + "," + f1(b.y), "#c9ced6", 0.9); } },
    15: { hem: 132, shoe: "finbrun", civ: ["sand", "gra", "marin", "svarta"], bands: [[0.95, 1, "#f7f6f1"]], low: function (H, c) { return H.S("M100,112 C98.6,120 96,127 91.6,134 M100,112 C101.4,120 104,127 108.4,134", H.shade(c, -0.34), 1.1) + flap(H, H.shade(c, -0.2), 115.4); } },
    16: { len: 0.46, bands: "collar" },
    17: { len: 0, low: function (H, c) { return fill(H, c, 111.2); } },
    18: { low: function (H, c, s) { var v = nv(H, s); return [118.25, 123.25, 128.25].map(function (y) { return H.R(40, y, 120, 2.4, 0, v); }).join(""); }, arm: function (H, t, side, c, s) { var v = nv(H, s), h = "", q; for (q = 0.1; q < 0.94; q += 0.118) h += H.P(t.cut(q, Math.min(1, q + 0.056)), v); return h; } },
    19: { cuff: 1, collar: function (H, c) { return H.cel("M41.4,65.4 C44,64 56,64 58.6,65.4 L60,78 C56,80.4 44,80.4 40,78Z", H.shade(c, -0.06), { w: [1, 0.8], v: [0.6, 0.6] }) + (H.lite() ? "" : H.S("M44,67.4 L43.6,77.4 M47,67 L46.8,78.2 M50,66.8 V78.6 M53,67 L53.2,78.2 M56,67.4 L56.4,77.4", H.shade(c, -0.25), 0.6, ' opacity=".7"')); }, low: function (H, c) { return rib(H, c, 123.4, 7); } },
    20: { cuff: 1, sw: 3, fat: 2.4, shoe: "kanga", collar: function (H, c) { return H.cel("M38.4,69 C44,66.6 56,66.6 61.6,69 L63,79 C56,82 44,82 37,79Z", H.shade(c, 0.08), { w: [1, 0.8], v: [0.6, 0.6] }) + H.S("M50,72.6 V81", "#c9ced6", 0.9) + H.S("M38.6,74.4 C44,76.6 56,76.6 61.4,74.4", H.shade(c, -0.25), 0.9, ' opacity=".7"'); }, low: function (H, c) { var d = H.shade(c, -0.25); return H.S("M68,121 C85,118.4 115,118.4 132,121", d, 1.4, ' opacity=".7"') + H.S("M100,114 V134", "#c9ced6", 1.15) + H.R(40, 126.4, 120, 8, 0, d); },
      arm: function (H, t, side, c) { var d = H.shade(c, -0.25); return [0.2, 0.4, 0.6, 0.79].map(function (q) { return H.P(t.cut(q, q + 0.024), d); }).join(""); } },
    21: { legs: "own", shoe: "vit", cuff: 1, low: function (H, c) { return H.S("M100,114 V134", H.shade(c, -0.35), 1.4) + H.C(89, 119, 3.6, "#f5c518", ' stroke="#fff" stroke-width=".7"') + H.R(106.6, 115.6, 7, 5.6, 1, "#1fa45c", ' stroke="#fff" stroke-width=".7"'); },
      arm: function (H, t, side) { return pat(H, t, side < 0 ? [[0.34, 3.2, "#c8202a", "#fff"], [0.62, 2.8, "#4aa3ff", "#fff"]] : [[0.3, 3, "#ff8fc4", "#fff"], [0.58, 3.2, "#f5c518", "#c8202a"]]); }, leg: function (H, t, side) { return pat(H, t, side < 0 ? [[0.38, 3.6, "#1fa45c", "#fff"]] : [[0.3, 3.2, "#c8202a", "#f5c518"], [0.62, 3.4, "#4aa3ff", "#fff"]]); } },
    22: { sw: 1.8, legs: "kna", shoe: "finsvart", cuff: "#c8202a", low: function (H) { return fill(H, "#c8202a", 110.4) + H.S("M96,113 H104 M95.8,116.8 H104 M95.6,120.6 H104.4", "#f5c518", 1.2) + H.R(40, 124.4, 120, 9, 0, "#1f7a3a") + H.S("M70,126.6 H130", "#f5c518", 0.8); } },
    23: { cuff: "#f4f2ec", bands: [[0.48, 0.62, "#f4f2ec"]], shoe: "kanga", low: function (H, c) { return H.R(40, 115, 120, 6.4, 0, "#f4f2ec") + H.S(zig(74, 128, 120, 3.6, 3.6), c, 1.1) + rib(H, c, 124, 7); } },
    24: { legs: "skel", shoe: "mork", low: function (H) { var w = "#e8e6df"; return H.S("M100,113 V120", w, 2) + H.P("M88.6,119.4 C92,115.6 97,118.6 100,121.6 C103,118.6 108,115.6 111.4,119.4 C111,127 105,128.4 100,125 C95,128.4 89,127 88.6,119.4Z", w); }, arm: function (H, t) { return H.S(t.line(0.12, 0.42) + t.line(0.56, 0.9), "#e8e6df", 2.6); } },
    25: { legs: "klock", shoe: "finsvart", bands: [[0.8, 0.84, "#1d2b53"], [0.88, 0.92, "#1d2b53"]], low: function (H) { return H.R(40, 122.6, 120, 2, 0, "#1d2b53"); } },
    26: { hem: 131, legs: "splint", shoe: "svart", bands: [[0.16, 0.28, "#3f4a2c"], [0.42, 0.54, "#a59e6c"], [0.68, 0.78, "#56603a"]], low: function (H, c) { return fill(H, c, 113) + H.P("M76,114 L92,112 L96,122 L80,126Z", "#56603a") + H.P("M102,113 L118,116 L122,128 L106,124Z", "#3f4a2c") + H.P("M86,126 L100,122 L104,134 L88,134Z", "#a59e6c") + H.S("M100,113 V134", "#2a311d", 1); } },
    27: { cuff: "#4d3019", legs: "sand", shoe: "kanga", low: function (H, c) { return H.S("M100,114 V122", "#c9ced6", 1.25) + rib(H, H.shade(c, -0.18), 121.6, 7); } },
    28: { hem: 133, legs: "par", shoe: "svart", bands: [[0.8, 0.9, "#b3242c"], [0.78, 0.8, GOLD], [0.9, 0.92, GOLD]], low: function (H) { return H.R(40, 115.6, 120, 5, 0, "#f4f2ec") + H.R(96.4, 114.8, 7.2, 6.6, 1.2, GOLD) + dots(H, [126], GOLD); }, over: ep(null, GOLD) },
    29: { legs: "svarta", shoe: "finsvart", bands: [[0.9, 1, "#e2dfd6"]], low: function (H) { return fill(H, "#1d1d22", 111.6) + dots(H, [112, 119], "#c9ced6"); }, front: function (H) { return H.P("M80,124.6 H120 L122.6,158 Q100,163.6 77.4,158Z", "#2a2b33") + H.S("M89,140 h9 v8", "#454854", 1) + H.S("M80,126.2 H120", "#454854", 1.2); } },
    30: { legs: "arb", shoe: "kanga", low: function (H) { var v = "#c6f03a"; return fill(H, v, 111.6) + H.R(40, 118, 120, 4, 0, "#d9dee6") + H.S("M100,111 V134", "#8aa828", 1); } },
    31: { hem: 130, legs: "sand", shoe: "kanga", cuff: "#2c415d", low: function (H, c) { return H.S("M100,114 V134", H.shade(c, -0.3), 1.3) + H.C(110.6, 119, 3.6, "#e8722a", ' stroke="#f4f2ec" stroke-width=".8"') + flap(H, H.shade(c, -0.25), 125); }, arm: function (H, t, side) { return pat(H, t, side < 0 ? [[0.32, 3.4, "#e8b93a", "#c8202a"], [0.62, 2.8, WHITE, "#2f6fb8"]] : [[0.36, 3.2, "#c8202a", WHITE]]); } },
    32: { len: 0.48, bands: [[0.36, 0.46, WHITE]], legs: "track", shoe: "vit" }
  };
  function nv(H, s) { return s.uc === 6 && !s.ux ? "#1d2b53" : H.hexOf(s.ux) || H.TOPC[s.uc | 0]; }
  // hockey shirts (js/hockey-shirts.js): the stripes of the pattern go on over the hem and the sleeves
  function hockey(t) {
    var a = t.c[1], b = t.c[2], m = t.c[0], B = { classic: [[0.5, 0.63, a], [0.66, 0.72, b]], band: [[0.4, 0.56, a], [0.36, 0.385, b], [0.575, 0.6, b]], yoke: [[0, 0.22, a], [0.84, 0.9, a]], hoops: [[0.14, 0.26, a], [0.42, 0.54, a], [0.7, 0.82, a]] };
    var L = { classic: function (H) { return fill(H, m, 102.6) + H.R(40, 115.4, 120, 5.4, 0, a) + H.R(40, 122.4, 120, 2.6, 0, b); }, band: function (H) { return H.R(40, 121, 120, 4, 0, a); }, yoke: function (H) { return fill(H, m, 103) + H.R(40, 119.6, 120, 4.6, 0, a); },
      hoops: function (H) { return H.R(40, 118.8, 120, 4.5, 0, a) + H.R(40, 129, 120, 4.5, 0, a); } };
    return { sw: 1.4, fat: 1, legs: "track", shoe: "vit", bands: B[t.pat], low: L[t.pat], yoke: t.pat === "yoke" ? a : null };
  }
  // long hair falls behind the shoulders (in the circle it may stop at the collar). Keys = hair styles of avatar.js; b = the back part
  var FALL = "M27,40 C27,22 38,17 50,17 C62,17 73,22 73,40 C73.2,52 74.4,62 74.6,70 C74.8,77.6 70,81.4 64,79 L36,79 C30,81.4 25.2,77.6 25.4,70 C25.6,62 26.8,52 27,40Z";
  var HAIR = { 5: { b: FALL }, 13: { b: FALL }, 22: { b: FALL } };
  var NOLID = { 1: 1, 3: 1, 11: 1, 16: 1, 17: 1, 18: 1, 20: 1, 6: 1, 12: 1 };

  /* ---------- what the person wears ---------- */
  function seed(s) { var h = 7; ["sk", "fs", "hr", "hc", "ey", "br", "ns"].forEach(function (k) { h = (h * 31 + (s[k] | 0) + 11) % 9973; }); return h; }
  function pick(list, h, ok) { for (var i = 0; i < list.length; i++) { var x = list[(h + i) % list.length]; if (ok(x)) return x; } return list[h % list.length]; }
  function wear(s, f, c, h) {
    var X = PN.parts3, legs = f.legs === "own" ? { c: c, w: [1.1, 1.04, 0.94] } : f.legs && f.legs.c ? f.legs : LEG[f.legs];
    if (!legs) legs = LEG[pick(f.civ || CIVIL, h, function (k) { return dist(LEG[k].c, c) > 62; })];
    if (s.bt && X && X.LEGS) legs = X.LEGS[s.bt - 1] || legs;
    var shoe = SHOE[f.shoe || pick(FEET, h >> 3, function (k) { return !(legs === LEG.svarta && k === "svart"); })];
    if (s.so && X && X.SHOES) shoe = X.SHOES[s.so - 1] || shoe;
    return { legs: legs, shoe: shoe };
  }

  /* ---------- the drawing ---------- */
  function make(spec, o) {
    o = o || {};
    var AV = A(), H = AV.XH, X = PN.parts3, s = AV.migrate(JSON.parse(JSON.stringify(spec || {}))), m = o.mood && MOOD[o.mood], own = seed(s);
    if (m) { s.ey = m.ey; s.br = m.br; s.mt = m.mt; }
    if (o.hi != null) s.hi = o.hi;
    if (o.dry && (ALCO[s.hi | 0] || o.dry > 1 && GLASS[s.hi | 0])) s.hi = 0;
    var L = {}, res = AV.parts(s, { r: o.r, md: [], small: o.small, fig: 1, hair: HAIR }); s = res.s;   // [[layer, svg]] in the order of the circle
    res.parts.forEach(function (p) { L[p[0]] = (L[p[0]] || "") + p[1]; });
    var skin = AV.PAL.SKIN[s.sk | 0], team = s.tm && PN.hockey && PN.hockey.team(s.tm), f = team ? hockey(team) : TOPS[s.up | 0] || (X && X.TOPS && X.TOPS[s.up | 0]) || {};
    var c = team ? team.c[0] : AV.topMain(s) || skin, sc = f.sc || (f.yoke ? c : c), bare = f.len === 0, b = BODY[s.bo | 0] || BODY[0], w = wear(s, f, bare ? H.TOPC[s.uc | 0] : c, own);
    var prop = PROP[o.prop] || (s.hi === 5 ? PROP.gitarr : null), pn = POSE[o.pose] ? o.pose : "sta"; if (pn === "sta" && (s.hi || prop)) pn = prop === PROP.gitarr ? "gitarr" : "haller"; if (prop === PROP.gitarr && pn !== "gitarr") prop = null;
    var seat = s.st && X && X.SEAT, ps = POSE[pn], has = prop || s.hi && s.hi !== 5;
    if (has && !/^(skal|haller|gitarr)$/.test(pn)) ps = pn === "vinka" ? ["vink", "hall", ps[2], -ps[3], -ps[4]] : [ps[0], "hall", ps[2], ps[3], ps[4]];   // one hand holds the thing, the other hand does the pose
    var lg = LEGS[seat ? "sitt" : ps[2]], dy = lg.down || 0, id = "__ID__f", fat = f.fat || 0, T = torso(b, f.hem || 128, fat), sx = b.sw - 5 + fat * 0.4, sy = 90.6, lite = H.lite();
    var aw = b.aw + (f.sw || 0), len = f.len == null ? 1 : f.len, bands = f.bands === "collar" ? [[0.4, 0.46, lum(c) > 0.62 ? H.shade(c, -0.35) : WHITE]] : f.bands || [];
    function arm(side, k, kind) {
      var out = k[1][1] > 0 ? b.out : 0, j = [100 + side * sx, sy], p = [j, [j[0] + side * (k[0][0] + out), sy + k[0][1]], [j[0] + side * (k[1][0] + out), sy + k[1][1]]];
      var sk = tube(p, [aw - 2.6, aw - 3.4, aw - 4.6]), t = tube(p, [aw, aw - 0.4, aw - (len < 1 ? 0.6 : 2)]), h = len < 1 ? paint(H, sk, 0, 1, skin, 3) : "";
      h += hand(H, (len < 1 ? sk : t).at(1), -side, skin, kind || k[2]);
      if (len > 0) {
        h += paint(H, t, 0, len, sc, 1);
        if (f.arm && !lite) h += f.arm(H, t, side, c, s);
        bands.forEach(function (q) { h += q[0] === 0 ? paint(H, t, 0, q[1], q[2], 1) : H.P(t.cut(q[0], q[1]), q[2]); });
        if (f.cuff && len === 1) { var cc = typeof f.cuff === "string" ? f.cuff : H.shade(c, typeof f.cuff === "number" && f.cuff < 1 ? f.cuff : -0.14); h += H.P(t.cut(0.88, 1, 0.5), H.shade(cc, -0.2)) + H.P(t.cut(0.88, 1, -0.3, -0.4, 0), cc); }
        else if (len < 1 && !lite) h += H.P(t.cut(len - 0.025, len), H.shade(sc, -0.24), ' opacity=".7"');
      }
      return h;
    }
    function leg(side, q, ft) {
      var g = w.legs, hx = Math.max(9.4, b.hp - b.lw / 2 - 2.6), j = [100 + side * hx, 125], p = [j, [j[0] + q[0][0], 126 + q[0][1]], [j[0] + q[1][0], 126 + q[1][1]]], W = g.w.map(function (x) { return x * b.lw; }), t = tube(p, W), to = Math.min(g.len || 1, w.shoe[1]), h = "";
      if (g.len) h += paint(H, tube(p, [b.lw * 0.8, b.lw * 0.72, b.lw * 0.6]), 0.2, 1, g.sock || skin, 0);
      h += paint(H, t, 0, to, g.c, 1);
      (g.bands || []).forEach(function (x) { if (x[0] < to - 0.02) h += H.P(t.cut(x[0], Math.min(x[1], to), x[3] || 0), x[2]); });
      if (g.line && !lite) { var a = t.at(0.1), z = t.at(to - 0.01); h += H.S("M" + f1(a.x - a.nx * side * (a.w - 2.4)) + "," + f1(a.y) + " L" + f1(z.x - z.nx * side * (z.w - 2.2)) + "," + f1(z.y), g.line[0], g.line[1]); }
      if (g.bone) h += H.S(t.line(0.12, 0.44) + t.line(0.58, 0.88), "#e8e6df", 2.8);
      if (f.leg && !lite) h += f.leg(H, t, side);
      var e = t.at(1); return h + '<g transform="translate(' + f1(e.x) + " " + f1(e.y) + ") scale(" + ft + ' 1)">' + w.shoe[2](H, lum(c) > 0.9 ? "#c9ced6" : c) + "</g>";
    }
    var g = w.legs, k0 = ps[0], k1 = ps[1], item = prop ? prop(H) : s.hi && s.hi !== 5 ? '<g transform="scale(.95) translate(-21 -86)">' + AV.held(s.hi, s, skin) + "</g>" : "";
    var hipw = b.hp + fat * 0.4, hips = dy ? "" : H.P("M" + f1(100 - hipw) + ",119 H" + f1(100 + hipw) + " L" + f1(100 + hipw - 0.6) + ",128 Q" + f1(100 + hipw - 3) + ",137 104,137.4 Q100,134 96,137.4 Q" + f1(100 - hipw + 3) + ",137 " + f1(100 - hipw + 0.6) + ",128Z", g.c);
    var legs = leg(-1, lg.l, lg.f[0]) + leg(1, lg.r, lg.f[1]) + hips + (g.skirt && !f.skirt && !seat && !dy ? g.skirt(H, c, b) : "");
    var big = "M0,40H200V200H0Z", sh = lite ? "" : '<path d="' + big + T + '" transform="translate(-2.4 -1.6)" fill="' + INK + '" opacity=".17" fill-rule="evenodd"/><path d="' + big + T + '" transform="translate(1.3 1.1)" fill="#fff" opacity=".13" fill-rule="evenodd"/>';
    var body = '<g clip-path="url(#' + id + 't)">' + H.R(40, 62, 120, 90, 0, bare ? skin : c) + '<g transform="' + HT + '">' + (L.top || "") + "</g>" + (f.low ? f.low(H, bare ? H.hexOf(s.ux) || H.TOPC[s.uc | 0] : c, s) : "") + sh + "</g>";
    var face = '<g class="fg-f1">' + (L.face || "") + "</g>", live = "";
    if (o.live) {   // the second face (a big smile for the wave) and the eyelids (a blink): hidden until js/figure-ui.js shows them
      var s2 = JSON.parse(JSON.stringify(s)), M2 = MOOD.jubel; s2.ey = M2.ey; s2.br = M2.br; s2.mt = M2.mt; s2.tm = 0;
      var r2 = AV.parts(s2, { md: [], fig: 1 }), f2 = ""; r2.parts.forEach(function (p) { if (p[0] === "face") f2 = p[1]; });
      live = '<g class="fg-f2" display="none">' + f2.replace(/__ID__/g, "__ID__s") + "</g>" + (NOLID[s.ey | 0] ? "" : '<g class="fg-lid" display="none">' + H.E(42, 46, 5.2, 4.7, skin) + H.E(58, 46, 5.2, 4.7, skin) + H.S("M38.4,46.4 Q42,48.8 45.6,46.4 M54.4,46.4 Q58,48.8 61.6,46.4", lum(skin) < 0.3 ? H.mix(skin, "#ffe0cc", 0.5) : "#1a1410", 1.6) + "</g>");
    }
    var head = o.body ? "" : '<g class="fg-hd"' + (ps[4] ? ' transform="rotate(' + ps[4] + ' 100 74)"' : "") + '><g transform="' + HT + '">' + (L.hairM || "") + (L.ears || "") + (L.head || "") + (L.earring || "") + face + live + (L.beard || "") + (L.foam || "") + (L.hairF || "") + (L.aid || "") + (L.glasses || "") + (L.hat || "") + "</g></g>";
    var gt = item ? armEnd(1, ARMS[k1], sx, sy, b) : null;
    var upper = (o.body ? "" : '<g class="fg-hb"' + (ps[4] ? ' transform="rotate(' + ps[4] + ' 100 74)"' : "") + '><g transform="' + HT + '">' + (L.hairB || "") + "</g></g>") + (f.hood ? '<g transform="' + HT + '">' + f.hood(H, c) + "</g>" : "") +
      H.P("M91.4,62 L108.6,62 L108.6,82 Q100,91 91.4,82Z", H.shade(skin, -0.12)) + H.P("M91.4,69 Q100,77.4 108.6,69 L108.6,74.4 Q100,82 91.4,74.4Z", H.shade(skin, -0.24)) + body +
      (f.skirt && !seat ? f.skirt(H, c, b) : "") + (f.front && !dy ? f.front(H) : "") + (f.collar || L.nk ? '<g transform="' + HT + '">' + (f.collar ? f.collar(H, c) : "") + (L.nk || "") + "</g>" : "") +
      '<g class="fg-al">' + arm(-1, ARMS[k0]) + "</g>" + (gt ? '<g transform="translate(' + f1(gt[0]) + " " + f1(gt[1]) + ')">' + item + "</g>" : "") + '<g class="fg-ar">' + arm(1, ARMS[k1]) + "</g>" + (f.over && !lite ? f.over(H, sx) : "") + head;
    var hem = lite || dy ? "" : '<path d="M' + f1(100 - hipw + 1) + "," + ((f.hem || 128) + 1) + " Q100," + ((f.hem || 128) + 5) + " " + f1(100 + hipw - 1) + "," + ((f.hem || 128) + 1) + '" fill="none" stroke="' + INK + '" stroke-width="4" opacity=".2"/>';   // the shadow of the hem on the trousers
    var up = '<g class="fg-up"' + (ps[3] && !seat ? ' transform="rotate(' + ps[3] + ' 100 126)"' : "") + ">" + upper + "</g>", all = '<g class="fg-lo">' + legs + hem + "</g>" + up;
    var defs = '<defs><clipPath id="' + id + 't"><path d="' + T + '"/></clipPath></defs>';
    var ic = H.TOPC[s.sl | 0], html = '<svg viewBox="' + BOX + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' + res.head + res.defs + defs +
      (o.shadow === false ? "" : H.E(100, 191.6, dy ? 30 : 32, 4, INK, ' opacity=".26"')) + (seat ? X.SEAT.back(H, ic) : dy ? H.S("M84,150 L80,190 M116,150 L120,190 M100,150 V188", "#7a4a28", 4) + H.R(76, 145.6, 48, 7, 3.4, "#a9743f") + H.R(76, 150, 48, 2.6, 1.3, "#7a4a28") : "") + (dy ? '<g transform="translate(0 ' + dy + ')">' + all + "</g>" : all) + (seat ? X.SEAT.front(H) : "") + "</svg>";
    var me = nid();
    return { html: html.replace(/__ID__/g, me), id: me, pose: pn, free: item ? -1 : 1, arms: [ARMS[k0], ARMS[k1]], arm: function (side, k, kind) { AV.parts({}, { fig: 1, small: o.small }); return arm(side, k, kind).replace(/__ID__/g, me + "w"); } };
  }
  function armEnd(side, k, sx, sy, b) { var out = k[1][1] > 0 ? b.out : 0; return [100 + side * (sx + k[1][0] + out), sy + k[1][1]]; }

  var memo = {}, nMemo = 0;
  function svg(spec, o) {   // the same person in the same pose is drawn once
    o = o || {}; var k = JSON.stringify([spec, o.pose, o.mood, !!o.small, o.hi, o.prop, o.dry | 0, o.shadow === false, o.r | 0, !!o.body]);
    if (!memo[k]) { if (nMemo > 240) { memo = {}; nMemo = 0; } var x = make(spec, o); memo[k] = [x.html, x.id]; nMemo++; }
    var me = nid(); return memo[k][0].split(memo[k][1]).join(me);
  }

  /* A person who has no character yet: one simple wooden person, never a random face. o.dash = a colour: only the dashed outline (my own empty place).
     Else o.c = the colour of the person and o.letter = the initial on the chest. */
  function blank(o) {
    var H = A().XH, b = BODY[0], c = o.c || "#5b6b8c", T = torso(b, 128, 0), d = "", me = nid(), arms = [-1, 1].map(function (k) { var j = [100 + k * 22, 90.6]; return tube([j, [j[0] + k * 4.2, 108.6], [j[0] + k * 3, 131]], [13, 12.4, 11]); }), legs = [-1, 1].map(function (k) { return tube([[100 + k * 11.9, 125], [100 + k * 13, 154], [100 + k * 14, 187]], [17, 16, 15]); });
    if (o.dash) {   // one dashed outline round the whole person: the dashed lines first, then the same shapes filled on top
      var fl = o.fill || "#1c2742", all = legs.map(function (t) { return t.cut(0.02, 1, 0, 0, 0, 3); }).concat(["M91,64 H109 V96 H91Z", T], arms.map(function (t) { return t.cut(0, 1, 0, 0, 0, 3); }), ["M73,47 a27,27 0 1,0 54,0 a27,27 0 1,0 -54,0Z"]);
      d = all.map(function (t) { return '<path d="' + t + '" fill="none" stroke="' + o.dash + '" stroke-width="5.2" stroke-linejoin="round" stroke-dasharray="6 4.6"/>'; }).join("") + all.map(function (t) { return '<path d="' + t + '" fill="' + fl + '" stroke="' + fl + '" stroke-width=".4"/>'; }).join("");
    } else {
      A().parts({}, { fig: 1, small: o.small });
      d = (o.shadow === false ? "" : H.E(100, 191.6, 30, 4, INK, ' opacity=".26"')) + legs.map(function (t) { return paint(H, t, 0, 1, H.shade(c, -0.34), 3); }).join("") + H.P("M91.4,64 H108.6 V82 Q100,91 91.4,82Z", H.shade(c, 0.18)) + H.cel(T, c, { w: [1.6, 1.3], v: [0.8, 0.8] }) +
        arms.map(function (t) { return paint(H, t, 0, 1, c, 3); }).join("") + H.cel("M74,47 C74,31 84,21 100,21 C116,21 126,31 126,47 C126,63 116,73 100,73 C84,73 74,63 74,47Z", H.shade(c, 0.34), { w: [2.4, 1.8], v: [1.2, 1.2] }) +
        (o.letter ? '<text x="100" y="58.6" text-anchor="middle" font-family="Chakra Petch, Inter, Arial, sans-serif" font-size="32" font-weight="700" fill="#1b2233">' + String(o.letter).replace(/[<>&"]/g, "") + "</text>" : "");
    }
    return '<svg viewBox="' + BOX + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' + d.replace(/__ID__/g, me) + "</svg>";
  }
  /* What a friend does now -> pose, face, thing in the hand. First hit wins. q = only what THIS phone already knows and may see:
     {approx, ghost, home, walkHome, driver, toast, arrivedMin, seed}. null = draw no figure (a rough position or Spökläge: a figure stands on a point, so it would lie).
     seed = a fixed number for person + night, so a person stands the same way all night. Never saved, never sent. */
  function poseFor(q) {
    q = q || {};
    if (q.approx || q.ghost) return null;
    if (q.home) return { pose: "sitta", mood: "lugn", hi: 0 };
    if (q.walkHome) return { pose: "ga", mood: "spanar", hi: 0 };   // on the way home: nothing in the hand
    if (q.driver) return { pose: "haller", prop: "nyckel" };
    if (q.toast) return { pose: "skal", mood: "jubel" };
    if (q.arrivedMin != null && q.arrivedMin >= 0 && q.arrivedMin < 10) return { pose: "vinka", mood: "jubel" };
    return { pose: ["sta", "ficka", "hoft"][(q.seed >>> 0) % 3] };
  }
  // the person in words, for somebody who hears the screen: "keps, jeansjacka, solglasögon". Clothes and things only, never the body or the skin. dry as in make()
  function words(spec, dry) {
    var AV = A(), s = AV.migrate(JSON.parse(JSON.stringify(spec || {}))), i = window.I18N && window.I18N.lang === "en" ? 1 : 0, o = [], team = s.tm && PN.hockey && PN.hockey.team(s.tm);
    function add(k) { var n = s[k] && AV.NAMES[k] && AV.NAMES[k][s[k]]; if (n) o.push(n[i]); }
    add("hw"); if (team) o.push(PN.hockey.label(team, !i)); else if (AV.NAMES.up[s.up | 0]) o.push(AV.NAMES.up[s.up | 0][i]);
    add("nk"); add("gl"); if (!(dry && (ALCO[s.hi | 0] || dry > 1 && GLASS[s.hi | 0]))) add("hi");
    return o.join(", ").toLowerCase();
  }
  PN.figure = { svg: svg, make: make, blank: blank, poseFor: poseFor, words: words, BODY: BODY, POSE: POSE, ARMS: ARMS, LEGS: LEGS, MOOD: MOOD, TOPS: TOPS, LEG: LEG, SHOE: SHOE, tube: tube, box: BOX };
})();
