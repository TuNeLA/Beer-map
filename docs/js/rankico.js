/* PintsNow — rank insignia (lane d-profile, owner I-114: "an icon per rank so that each rank feels more unique").
   ONE function gives the SVG for rank index N (0 = the first rank). No emoji, no images, no text. Every rank of the ladder
   (SOCIAL.TITLES, 42 today) and every future rank gets its own icon:
     crest = floor(N / 6): 0 kapsyl (bottle cap) · 1 flaska (bottle) · 2 glas · 3 sejdel (tankard) · 4 fat (barrel) ·
             5 krona (crown) · 6 strålkrona (tall crown, sun rays) · 7 closed crown with a star · 8+ = crest 7 + one more jewel per
             step of 6 ranks (colour: small jewel = 1, big jewel = 5, in the rim; one colour: dots)
     pips  = N % 6: 1, 2, 3 chevrons, then 1, 2, 3 stars
   Three layouts, chosen by the size:
     from 40 px  COLOUR badge, 96 x 96 box: the object on enamel in a metal frame that grows with the crest (bronze disc, copper
                 hexagon, brass shield, silver shield + hop leaves, gold + barley, star, sun, sun + barley) + the rank plate
                 with the pips. Class rk-c. Every svg has its own gradient ids (uid), so two calls give different strings.
     28–39 px    ONE colour (currentColor), 24 x 24 box: the crest in the top half, the pips under it.
     under 28 px ONE colour, 38 x 24 box: the crest + a count badge (sweepD T-56). Class rk-s.
   Also the one place that turns a rank value into a rank (index, title, next rank, progress), so Profil and Min uniform
   always show the same rank name, and the one wording of the progress: "N meriter till <next rank>" (a count is
   information only; no "kvar", no push).
   Public: window.RANKICO = { svg(n, size, cls), plate(n, size), info(value), mine(), indexOf(title), progText(r), count() }. */
(function () {
  "use strict";
  var W = window;
  var C = 'fill="currentColor"', ST = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';
  function num(v) { return String(Math.round(v * 100) / 100); }
  /* ---------- one-colour crests (24 box, crest in y 0.5–13): solid shapes with clean cuts of 1 unit, no hairlines ---------- */
  function f(d) { return '<path ' + C + ' fill-rule="evenodd" d="' + d + '"/>'; }
  function l(d, w) { return '<path ' + ST + ' stroke-width="' + w + '" d="' + d + '"/>'; }
  function dot(x, y, r) { return '<circle cx="' + num(x) + '" cy="' + num(y) + '" r="' + r + '" ' + C + '/>'; }
  function cap() {   // the disc (a ring) and under it ONE crimped skirt that follows its curve
    var rx = 7.8, ry = 4.1, cy = 4.8, K = 7, d, i;
    function P(t, g, h) { return num(12 - (rx + g) * Math.cos(t)) + " " + num(cy + (ry + g * .6) * Math.sin(t) + h); }
    d = "M" + P(0, .1, 1.3);
    for (i = 1; i <= 16; i++) d += "L" + P(i * Math.PI / 16, .1, 1.2);
    d += "L" + P(Math.PI, .7, 3.2);
    for (i = K; i > 0; i--) d += "L" + P(Math.PI * (i - .5) / K, .9, 4.6) + "L" + P(Math.PI * (i - 1) / K, .5, i === 1 ? 3.2 : 2.7);
    return f("M4.2 4.8a7.8 4.1 0 1 0 15.6 0a7.8 4.1 0 1 0-15.6 0zM6.6 4.7a5.4 2.3 0 1 1 10.8 0a5.4 2.3 0 1 1-10.8 0z") + f(d + "z");
  }
  var BAND = "M6.4 10.7h11.2l-.3 2.3H6.7z", IMP = "M12 2.7C16.4 1 20.5 4.4 18 9.7H6C3.5 4.4 7.6 1 12 2.7zM11.2 4.5C8.6 3.6 6.2 5 7.4 8.2l1.7-2.1 2.1 2.1zM12.8 4.5C15.4 3.6 17.8 5 16.6 8.2l-1.7-2.1-2.1 2.1z";
  var CREST = [
    cap(),
    f("M10.3.4h3.4v1.7h-3.4zM10.6 2.9h2.8c0 2.3 2.4 2.5 2.4 4.9V12a1 1 0 0 1-1 1H9.2a1 1 0 0 1-1-1V7.8c0-2.4 2.4-2.6 2.4-4.9zM8.2 7.9v2.7h5V7.9z"),
    '<g transform="translate(1.8 0) scale(.85 1)">' + f("M6.9 4.7h10.2l-1.3 7.4a1.1 1.1 0 0 1-1.1.9H9.3a1.1 1.1 0 0 1-1.1-.9zM8.9 6l.8 5h1.4l-.6-5z") + f("M6.7 3.7L6.5 2.3C6.8.9 8.6.4 9.6 1.1 10.9.2 13.1.2 14.4 1.1 15.4.4 17.2.9 17.5 2.3l-.2 1.4z") + "</g>",
    f("M5.6 5.4h9v6.4a1.2 1.2 0 0 1-1.2 1.2H6.8a1.2 1.2 0 0 1-1.2-1.2zM7.6 7v4.2h1.2V7zM11.4 7v4.2h1.2V7z") + f("M5.7 4.4A2 2 0 0 1 5.6 1a2.8 2.8 0 0 1 4.6-.4 2.4 2.4 0 0 1 3.7.8 1.6 1.6 0 0 1 .7 3z") + l("M15.2 6.6h1.4a1.8 1.8 0 0 1 1.8 1.8v1a1.8 1.8 0 0 1-1.8 1.8h-1.4", 1.6),
    f("M7.7.5h8.6q.9 1.2 1.4 2.6H6.3Q6.8 1.7 7.7.5zM6 4.1h3.1v5.3H6q-.6-2.7 0-5.3zM10.1 4.1h3.8v5.3h-3.8zM14.9 4.1H18q.6 2.6 0 5.3h-3.1zM6.3 10.4h11.4q-.5 1.4-1.4 2.6H7.7Q6.8 11.8 6.3 10.4z"),
    f("M6.3 9.7L4.9 3.9l3.8 2.2L12 1.7l3.3 4.4 3.8-2.2-1.4 5.8z") + f(BAND) + dot(4.8, 3.3, 1.2) + dot(12, 1.6, 1.3) + dot(19.2, 3.3, 1.2),
    f("M6.8 9.8L5.4 5.2l3.8 1.7L12 3.2l2.8 3.7 3.8-1.7-1.4 4.6z") + f("M6.9 10.8h10.2l-.3 2.2H7.2z") + l("M12 .8v.9M7.7 1.4l.6 1.4M16.3 1.4l-.6 1.4M3.3 2.6l1.1 1M20.7 2.6l-1.1 1M2.2 7.2h1.5M21.8 7.2h-1.5", 1.4),
    f(IMP) + f(BAND) + dot(12, 1.5, 1.3) + l("M3.2 2.2l1.2 1M20.8 2.2l-1.2 1M1.8 6.8h1.4M22.2 6.8h-1.4", 1.4)
  ];
  function star(cx, cy, R) {
    var p = [], r = R * 0.42;
    for (var i = 0; i < 10; i++) { var a = Math.PI * (i / 5 - 0.5), d = i % 2 ? r : R; p.push(num(cx + d * Math.cos(a)) + " " + num(cy + d * Math.sin(a))); }
    return '<path ' + C + ' d="M' + p.join("L") + 'z"/>';
  }
  function pips(step) {
    var n = step % 3 + 1, out = "", i;
    if (step < 3) {   // 1–3 chevrons, stacked
      var y0 = 14.8 + (3 - n) * 1.5;
      for (i = 0; i < n; i++) out += '<path fill="none" stroke="currentColor" stroke-width="1.75" d="M5.6 ' + num(y0 + i * 3 + 2.3) + 'L12 ' + num(y0 + i * 3) + 'l6.4 2.3"/>';
      return out;
    }
    var xs = n === 1 ? [12] : n === 2 ? [7.8, 16.2] : [4.2, 12, 19.8];   // 1–3 stars, in a row
    for (i = 0; i < n; i++) out += star(xs[i], 19.2, n === 1 ? 4.6 : n === 2 ? 4.2 : 3.9);
    return out;
  }
  function crest(tier) {
    if (tier < CREST.length) return CREST[tier];
    var extra = tier - (CREST.length - 1), out = '<g transform="translate(1.3 0) scale(.89)">' + CREST[CREST.length - 1] + "</g>", gap = Math.min(2.6, 18 / extra);   // future ranks: one more dot per tier
    for (var i = 0; i < extra; i++) out += '<circle cx="' + num(12 + (i - (extra - 1) / 2) * gap) + '" cy="12.9" r="' + num(Math.min(0.9, gap / 3)) + '" ' + C + '/>';
    return out;
  }
  // sweepD T-56 (review13 IC-15): under 28 px the 3 stars / chevrons are 4 px blobs. Small = the crest alone (1.5x, centred in the
  // 24 box) + a count badge to its right: the number (11 px, 700) and ONE drawn mark (star or chevron). The svg gets wider
  // (viewBox 38 x 24); the height stays the size the caller asked for. Same rank = same picture; no emoji, no <text>.
  var SMALL = 28, COLOUR = 40, SZ = [1.22, 1.32, 1.32, 1.3, 1.32, 1.22];   // SZ: crest scale in the small layout, so that no crest touches the count
  function badge(step) {
    var n = step % 3 + 1, mark = step < 3 ? '<path ' + ST + ' stroke-width="2.2" d="M30.4 15.2L34 11.8l3.6 3.4"/>' : star(34, 12.4, 4);
    // the number is drawn (paths, not <text>: an svg text node would join the row's textContent, e.g. "3Löjtnant Lager")
    var D = { 1: "M24.2 10.9l2.4-1.9v8.2", 2: "M23.6 11a2.4 2.4 0 0 1 4.7.8c0 1.7-1.7 2.8-4.7 5.4h4.9", 3: "M23.7 9.2h4.4l-2.5 3.1a2.4 2.4 0 1 1-2 3.8" };
    return '<path ' + ST + ' stroke-width="2" d="' + D[n] + '"/>' + mark;
  }
  function svg(n, size, cls) {
    n = Math.max(0, n | 0); size = size || 24;
    if (size >= COLOUR) return '<svg class="rk-ico rk-c' + (cls ? " " + cls : "") + '" data-rk="' + n + '" width="' + size + '" height="' + size + '" viewBox="0 0 96 96" aria-hidden="true" focusable="false">' + colour(n) + "</svg>";
    var small = size < SMALL, vw = small ? 38 : 24, tier = Math.floor(n / 6), z = tier > 5 ? 1.04 : SZ[tier];
    return '<svg class="rk-ico' + (small ? " rk-s" : "") + (cls ? " " + cls : "") + '" data-rk="' + n + '" width="' + (small ? Math.round(size * vw / 24) : size) + '" height="' + size +
      '" viewBox="0 0 ' + vw + ' 24" aria-hidden="true" focusable="false">' +
      (small ? '<g transform="translate(' + num(11 - 12 * z) + " " + num(12 - 6.8 * z) + ") scale(" + z + ')">' + crest(tier) + "</g>" + badge(n % 6) : crest(Math.floor(n / 6)) + pips(n % 6)) + "</svg>";
  }
  /* ---------- colour version (from 40 px): badge in a 96 x 96 box ---------- */
  // Medallion (y 2–62, the object of the crest) + rank plate (y 57–95, always the same place: the count is easy to read).
  // The metal and the frame grow with the tier; light from the top left; pips are always amber.
  // Metal ramp: 0 light, 1 bright, 2 middle, 3 dark, 4 deep (outline).
  var METAL = {
    bronze: ["#F6D0A8", "#D2935C", "#A2643A", "#6B3C20", "#371C0E"],
    copper: ["#FFDCC2", "#F7A06C", "#D06A3E", "#8A3A1F", "#431A0F"],
    brass: ["#FFF6CC", "#EDCF74", "#BF9738", "#7A5B1D", "#3A290C"],
    silver: ["#FFFFFF", "#E3EAF4", "#A7B4C9", "#5F6D87", "#252F45"],
    white: ["#FFFFFF", "#FFF6DF", "#E9CB8A", "#9C7431", "#4A2E0B"],   // white gold
    gold: ["#FFF8D2", "#FFDB6E", "#F5A623", "#A8600D", "#4A2706"]
  };
  // metal, frame, enamel (light, middle, dark), centre y, scale of the object
  var TIER = [
    { m: "bronze", f: "disc", e: ["#5470B4", "#2F447A", "#18254A"], y: 31.5, s: 1.04 },
    { m: "copper", f: "hexa", e: ["#46A67C", "#1F6A4C", "#0E3D2C"], y: 33, s: .96 },
    { m: "brass", f: "shield", e: ["#48AACB", "#1D6A8A", "#0D3D55"], y: 32, s: 1 },
    { m: "silver", f: "crest", e: ["#6474D0", "#3A48A0", "#1E2868"], y: 32.5, s: .98 },
    { m: "gold", f: "wreath", e: ["#8E3548", "#5C1B2C", "#300C17"], y: 31.5, s: .9 },
    { m: "gold", f: "order", e: ["#5B86F0", "#2147B8", "#0E2270"], y: 35, s: .86 },
    { m: "white", f: "sun", e: ["#EE5A60", "#B5202E", "#680D1A"], y: 36, s: .84 },
    { m: "white", f: "royal", e: ["#A56EE6", "#6330AC", "#351569"], y: 36, s: .84 }
  ];
  var uid = 0;   // every svg gets its own ids: a gradient of a hidden svg does not paint in another one
  function pt(cx, cy, r, a) { return num(cx + r * Math.cos(a)) + " " + num(cy + r * Math.sin(a)); }
  function p(d, fill, more) { return '<path d="' + d + '" fill="' + fill + '"' + (more ? " " + more : "") + "/>"; }
  function sk(d, col, w, more) { return '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + w + '" stroke-linejoin="round" stroke-linecap="round"' + (more ? " " + more : "") + "/>"; }
  function el(x, y, rx, ry, fill, more) { return '<ellipse cx="' + num(x) + '" cy="' + num(y) + '" rx="' + num(rx) + '" ry="' + num(ry) + '" fill="' + fill + '"' + (more ? " " + more : "") + "/>"; }
  function Kit() {
    var pre = "rk" + (++uid) + "-", defs = "", k = 0;
    function stops(a) { return a.map(function (s, i) { return '<stop offset="' + num(a.length > 1 && !s.push ? i / (a.length - 1) : s[0]) + '" stop-color="' + (s.push ? s[1] : s) + '"/>'; }).join(""); }
    return {
      lin: function (x1, y1, x2, y2, a) { var id = pre + (k++); defs += '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + num(x1) + '" y1="' + num(y1) + '" x2="' + num(x2) + '" y2="' + num(y2) + '">' + stops(a) + "</linearGradient>"; return "url(#" + id + ")"; },
      rad: function (x, y, r, a) { var id = pre + (k++); defs += '<radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + num(x) + '" cy="' + num(y) + '" r="' + num(r) + '">' + stops(a) + "</radialGradient>"; return "url(#" + id + ")"; },
      defs: function () { return "<defs>" + defs + "</defs>"; }
    };
  }
  var INK = "#2E1505", GO = METAL.gold;

  // --- the objects (local box: centre 0 0, about 46 high) ---
  function foamHead(K, list, base, drip) {   // foam = one mass: outline, body, soft lower shade, light bubbles
    var o = "", b = "", s = "", g = K.lin(0, -26, 0, -4, ["#FFFFFF", "#FFFAF0", "#EAD2A2"]);
    list.forEach(function (c) { o += el(c[0], c[1], c[2] + 1.1, c[2] + 1.1, INK); b += el(c[0], c[1], c[2], c[2], g); });
    list.forEach(function (c, i) { if (i % 2 === 0) s += sk("M" + num(c[0] - c[2] * .62) + " " + num(c[1] - c[2] * .1) + "a" + num(c[2] * .64) + " " + num(c[2] * .64) + " 0 0 1 " + num(c[2] * .6) + " " + num(-c[2] * .56), "#fff", 1.3); });
    return o + p(base + drip, g, 'stroke="' + INK + '" stroke-width="2.2" paint-order="stroke" stroke-linejoin="round"') + b + p(base, g) + s;
  }
  var OBJ = [
    function cap(K) {   // bottle cap from a little above: a disc with a short crimped skirt under it (a gear has no skirt)
      var rx = 21, ry = 14, cy = -4.5, H = 8.6, N = 11, i, d, o = "";
      function q(t, f, h) { return num(-(rx + f) * Math.cos(t)) + " " + num(cy + (ry + f * .7) * Math.sin(t) + h); }
      d = "M" + q(0, 0, 0) + "L" + q(0, 1.6, H * .7);
      for (i = 0; i < N; i++) d += "Q" + q(Math.PI * (i + .5) / N, 3.2, H + 3.6) + " " + q(Math.PI * (i + 1) / N, 1.4, H - (i === N - 1 ? 2.6 : 1.2));
      d += "L" + q(Math.PI, 0, 0) + "z";
      for (i = 0; i < N; i++) {   // every flute: light left side; every fold: a dark wedge that gets wider to the edge
        var a = Math.PI * i / N, m = a + Math.PI * .4 / N;
        if (i) o += p("M" + q(a, .2, 1.4) + "L" + q(a + .075, 1.2, H - .9) + "L" + q(a - .075, 1.2, H - .9) + "z", "#7E3F06");
        o += sk("M" + q(m, .4, 2.6) + "L" + q(m, 1.6, H - .2), i < 7 ? "#FFF0BC" : "#FFC860", 1.5);
      }
      return '<g transform="rotate(-10)">' + p(d, K.lin(-23, 0, 23, 0, ["#FFD063", "#F5A623", "#B5670C"]), 'stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round"') + o +
        el(0, cy, rx, ry, K.lin(-18, -16, 16, 8, ["#FFF3C4", "#FFC247", "#DB8410"]), 'stroke="' + INK + '" stroke-width=".9"') +
        el(0, cy + .2, 17.8, 11.4, "#B4640A") + el(0, cy + .8, 17.3, 10.9, K.lin(-12, -14, 12, 6, ["#FFFFFF", "#FFFAF0", "#EFD9AE"])) +
        // a green ear of barley on the face
        '<g transform="translate(0 ' + (cy + .9) + ') scale(1 .7) rotate(38)">' + sk("M0 13V-6", "#17563C", 1.8) + [[0, -5, -90], [1, 0, -52], [-1, 0, -128], [1, 5.4, -52], [-1, 5.4, -128], [1, 10.4, -52], [-1, 10.4, -128]].map(function (c, i) { return grain(c[0], c[1], c[2], 9.4, 3.5, i % 2 || !i ? "#2F8F58" : "#1F6A4C"); }).join("") + "</g>" +
        sk("M" + num(-rx + 2.4) + " " + num(cy - 2.6) + "A" + (rx - 1.7) + " " + (ry - 1.5) + " 0 0 1 -5 " + num(cy - ry + 1.7), "#fff", 1.7) + "</g>";
    },
    function bottle(K) {   // brown long-neck bottle, crown cap, cream label
      var g = K.lin(-10, 0, 10, 0, ["#F08A35", "#B9561A", "#7B3310", "#54200A"]);
      var d = "M-3.6-18.5H3.6L4.2-10C4.6-5.5 9.8-4 9.8 2.5V21a3 3 0 0 1-3 3H-6.8a3 3 0 0 1-3-3V2.5C-9.8-4-4.6-5.5-4.2-10z";
      return "<g>" + p(d, g, 'stroke="' + INK + '" stroke-width="2.4" paint-order="stroke" stroke-linejoin="round"') +
        p("M-7.8 1.5C-7.6-2.6-3.4-4.4-2.6-9.4L-2.2-17.4H-1L-1.2-8.4C-2-3.6-5.4-2-5.6 1.8z", "#FFD9A8", 'opacity=".95"') +
        p("M-9.8 4.4Q0 6.6 9.8 4.4V18.4Q0 20.6-9.8 18.4z", K.lin(-10, 0, 10, 0, ["#FFFFFF", "#FFFAF0", "#D9BC88"])) + p("M-9.8 6.2Q0 8.4 9.8 6.2V8.2Q0 10.4-9.8 8.2zM-9.8 14.8Q0 17 9.8 14.8V16.8Q0 19-9.8 16.8z", "#F5A623") +
        sk("M-9.8 4.4Q0 6.6 9.8 4.4M-9.8 18.4Q0 20.6 9.8 18.4", "#54200A", .8) + p("M0 9.6l2.9 2.9L0 15.4l-2.9-2.9z", "#1F6A4C") +
        p("M-4.2-23.6Q0-25.6 4.2-23.6L5.2-18.6 3.9-17.4 2.6-18.4 1.3-17.2 0-18.2-1.3-17.2-2.6-18.4-3.9-17.4-5.2-18.6z", K.lin(-5, 0, 5, 0, ["#FFE9A6", "#F5A623", "#B5670C"]), 'stroke="' + INK + '" stroke-width="1.8" paint-order="stroke" stroke-linejoin="round"') + "</g>";
    },
    function pint(K) {   // tapered pint glass: thick clear foot, beer with a light core, foam dome
      var b = K.lin(-14, 0, 14, 0, ["#FFD768", "#FFC544", "#F39C17", "#C06B0A"]);
      return "<g>" + p("M-16.4-14H16.4L12.2 21.2a2.8 2.8 0 0 1-2.8 2.4H-9.4a2.8 2.8 0 0 1-2.8-2.4z", K.lin(-14, 0, 14, 0, ["#F4FBFF", "#C4DDEC", "#8FB2C8"]), 'stroke="#14222E" stroke-width="2.4" paint-order="stroke" stroke-linejoin="round"') +
        p("M-14.4-13H14.4L10.7 17.4Q0 19.6-10.7 17.4z", b) + p("M-12.6-8H-9.2L-6.8 15.4H-9.9z", "#FFF6D2", 'opacity=".9"') + p("M8.6-7H10.6L8.4 13H7z", "#FFE08A", 'opacity=".7"') +
        el(-1, 11, 1.3, 1.3, "#FFF3C4") + el(3.4, 4.5, 1.5, 1.5, "#FFF3C4") + el(-2, -2.5, 1.6, 1.6, "#FFF3C4") + sk("M-8.6 21H8.4", "#fff", 1.5) +
        foamHead(K, [[-11.8, -14.8, 5.4], [-5.2, -18.4, 6.4], [3.4, -18.8, 6.6], [11, -15, 5.6]], "M-16.6-14.6H16.6L16-10.4Q8-8 0-9.2-8-10.4-16-8.6z", "") + "</g>";
    },
    function tankard(K) {   // glass mug: heavy handle, two rows of round dimples, foam that runs over the edge
      var beer = K.lin(-19, 0, 12, 0, ["#FFD25E", "#FBB42E", "#F09A16", "#C26E0A"]), out = "", x, y, i, j;
      out += sk("M10-5.5h5.2a6 6 0 0 1 6 6v9a6 6 0 0 1-6 6H10", INK, 8.6) + sk("M10-5.5h5.2a6 6 0 0 1 6 6v9a6 6 0 0 1-6 6H10", K.lin(10, -8, 24, 16, ["#FFE9A8", "#F9B53E", "#C5720B"]), 5.8) + sk("M11-6.8h4a7 7 0 0 1 6 3.2", "#FFF8DC", 1.4);
      out += p("M-19.5-12H11.5L10.6 20.6a3 3 0 0 1-3 2.9H-15.6a3 3 0 0 1-3-2.9z", beer, 'stroke="' + INK + '" stroke-width="2.2" paint-order="stroke" stroke-linejoin="round"');
      out += p("M-18.7 17.6H10.7L10.6 20.6a3 3 0 0 1-3 2.9H-15.6a3 3 0 0 1-3-2.9z", "#FFE7A3") + sk("M-17.6 20.8H9.2", "#D98A1C", 1.2);
      for (j = 0; j < 2; j++) for (i = 0; i < 3; i++) {
        x = -13.2 + i * 9.2; y = -2 + j * 11.6;
        out += '<rect x="' + num(x - 3.6) + '" y="' + num(y - 4.6) + '" width="7.2" height="9.2" rx="3.4" fill="#B9650A"/><rect x="' + num(x - 2.7) + '" y="' + num(y - 3.6) + '" width="6.3" height="8.2" rx="3" fill="' + (i === 2 ? "#EE9C1E" : "#FFC74A") + '"/>';
      }
      out += p("M-18.9-11h2.7l.7 27.8h-2.6z", "#FFF4CC", 'opacity=".8"');
      return "<g>" + out + foamHead(K, [[-15.5, -15.5, 6.2], [-7, -19.5, 7.6], [3, -18.6, 6.9], [10, -14.6, 5.4]], "M-20-15H14v3.4a2.6 2.6 0 0 1-2.6 2.6H-17.6A2.6 2.6 0 0 1-20.2-11.6z", "M-17.6-11h8.4v8.4a4.2 4.2 0 0 1-8.4 0z") + "</g>";
    },
    function barrel(K) {   // standing oak barrel: bulged staves, 4 iron hoops, bung hole with a brass ring
      var o = "", i, x, w = K.lin(-22, 0, 22, 0, ["#FFD29A", "#EFA65C", "#C67A38", "#7E4419"]), iron = K.lin(-22, 0, 22, 0, ["#F3F7FC", "#B4C0D2", "#6E7C95", "#3E4860"]);
      function X(y) { return 21.6 - 5.4 * y * y / 400; }   // half width at height y
      function hoop(y, h) { return p("M" + num(-X(y)) + " " + num(y) + "Q0 " + num(y + 5) + " " + num(X(y)) + " " + num(y) + "L" + num(X(y + h)) + " " + num(y + h) + "Q0 " + num(y + h + 5) + " " + num(-X(y + h)) + " " + num(y + h) + "z", iron, 'stroke="' + INK + '" stroke-width=".9"'); }
      o += p("M-16.2-20C-23.4-7-23.4 7-16.2 20Q0 26 16.2 20C23.4 7 23.4-7 16.2-20Q0-26-16.2-20z", w, 'stroke="' + INK + '" stroke-width="2.4" paint-order="stroke" stroke-linejoin="round"');
      for (i = -2; i <= 2; i++) if (i) { x = i * 6.4; o += sk("M" + num(x * .86) + "-16Q" + num(x * 1.42) + " 2 " + num(x * .86) + " 22", "#7A3F16", 1.3); }
      o += sk("M-8.2-13Q-13.6 2-8.4 19", "#FFDDB0", 1.8);
      o += el(0, -19.6, 16.2, 4.6, "#FFDCA8", 'stroke="' + INK + '" stroke-width="1"') + el(0, -19, 13.6, 3.2, "#A9602A") + sk("M-6-21.6V-16.4M0-22V-16M6-21.6V-16.4", "#7A3F16", 1);
      o += hoop(-14.5, 4) + hoop(-6.6, 3.2) + hoop(5.4, 3.2) + hoop(12.8, 4);
      return "<g>" + o + el(0, 3.6, 4.4, 4.6, INK) + el(0, 3.6, 3.7, 3.9, K.lin(-3, 0, 3, 7, [GO[0], GO[1], GO[2]])) + el(.2, 3.8, 2, 2.2, "#3A1A08") + "</g>";   // the bung hole with its brass ring
    },
    function crown(K) { return crownArt(K, 0); },
    function radiant(K) { return crownArt(K, 1); },
    function imperial(K) { return crownArt(K, 2); }
  ];
  function gem(x, y, r, c) { return p("M" + num(x) + " " + num(y - r) + "L" + num(x + r) + " " + num(y) + " " + num(x) + " " + num(y + r) + " " + num(x - r) + " " + num(y) + "z", c[1], 'stroke="#4A2706" stroke-width=".9"') + p("M" + num(x) + " " + num(y - r) + "L" + num(x) + " " + num(y) + " " + num(x - r) + " " + num(y) + "z", c[0]); }
  var RUBY = ["#FF9A93", "#D81F35"], SAPH = ["#A9D4FF", "#2563DE"], EMER = ["#A8F0C8", "#12915A"];
  function ball(x, y, r, c) { return el(x, y, r, r, c[1], 'stroke="' + INK + '" stroke-width="1.4"') + el(x - r * .3, y - r * .35, r * .42, r * .42, c[0]); }
  var PEARL = ["#FFFFFF", "#F3E3C2"];
  function crownArt(K, k) {   // 0 crown: 3 broad points · 1 tall crown with 5 points and jewels · 2 closed crown: velvet, two arches, a star on top
    var S = 'stroke="' + INK + '" stroke-width="2.4" paint-order="stroke" stroke-linejoin="round"', mg = K.lin(-20, -18, 18, 20, ["#FFF3B4", "#FFD251", "#F5A623", "#C5740C"]), o = "";
    if (k === 0) {
      o += p("M-19 4L-11.5-13.5 0-2 11.5-13.5 19 4z", "#9A540A", S) + p("M-11.5-13.5L-7-5H-15zM11.5-13.5L15-5H7z", "#C2740F");
      o += p("M-18 17L-23-11-11.6 1.6 0-19 11.6 1.6 23-11 18 17Q0 24-18 17z", mg, S) + p("M0-19L11.6 1.6 3 9H0zM23-11L19.6 9H14L11.6 1.6z", "#C9760E", 'opacity=".62"');
      o += gem(0, -2.4, 4, RUBY);
    } else if (k === 1) {
      o += p("M-19 4L-19-12-6-6 0-2 6-6 19-12 19 4z", "#9A540A", S);
      o += p("M-18.5 17L-24.5-8-15.6-.6-13.4-16-5.8-1 0-22 5.8-1 13.4-16 15.6-.6 24.5-8 18.5 17Q0 24-18.5 17z", mg, S);
      o += p("M0-22L5.8-1 2 7H0zM13.4-16L15.6-.6 12.4 6.5 10.6 5zM24.5-8L20.4 9 17.4 7.4 15.6-.6zM-13.4-16L-5.8-1-8.6 5-10.8 6.5z", "#C9760E", 'opacity=".62"');
      o += gem(0, -4, 3.2, SAPH);
    } else {
      o += p("M-19 7C-27-9-13-19 0-16.5 13-19 27-9 19 7z", K.rad(-6, -10, 26, ["#FF7B82", "#C81F38", "#7A0D20"]), S);
      o += sk("M-18.6 7C-26-7-13-17.5 0-14.6 13-17.5 26-7 18.6 7", INK, 6.6) + sk("M0-14.6V8", INK, 6.6) + sk("M-18.6 7C-26-7-13-17.5 0-14.6 13-17.5 26-7 18.6 7", mg, 4.2) + sk("M0-14.6V8", mg, 4.2);
      [[-22, -1.6], [-18, -9.6], [-9.6, -14], [9.6, -14], [18, -9.6], [22, -1.6], [0, -8], [0, -1]].forEach(function (c) { o += el(c[0], c[1], 1.7, 1.7, "#fff", 'stroke="#8E4E0A" stroke-width=".6"'); });
      o += p("M-19 11L-20.5 2.5-13 7-9.6-1-5 8 5 8 9.6-1 13 7 20.5 2.5 19 11z", mg, 'stroke="' + INK + '" stroke-width="1.4" stroke-linejoin="round"');
    }
    var y = k === 2 ? 8 : 7.4;
    o += p("M-20.6 " + y + "Q0 " + (y + 7.6) + " 20.6 " + y + "L19.2 17.6Q0 25-19.2 17.6z", K.lin(-20, 0, 20, 0, ["#FFF0AE", "#FFC43E", "#F0980F", "#A9600B"]), 'stroke="' + INK + '" stroke-width="1.6" stroke-linejoin="round"');
    o += sk("M-18.6 " + (y + 2.2) + "Q0 " + (y + 9.4) + " 14 " + (y + 4.6), "#FFFBE0", 1.3);
    o += k === 0 ? gem(0, 17.2, 3.4, SAPH) + gem(-11, 15.6, 3, RUBY) + gem(11, 15.6, 3, RUBY) : gem(0, 17.2, 4, k === 2 ? EMER : RUBY) + gem(-10.6, 15.8, 3.2, k === 2 ? SAPH : EMER) + gem(10.6, 15.8, 3.2, k === 2 ? SAPH : EMER);
    if (k === 0) o += ball(-23, -12, 3.4, PEARL) + ball(23, -12, 3.4, PEARL) + ball(0, -20, 4, PEARL);
    if (k === 1) o += ball(-24.4, -9, 2.9, PEARL) + ball(24.4, -9, 2.9, PEARL) + ball(-13.4, -17, 3.2, PEARL) + ball(13.4, -17, 3.2, PEARL) + ball(0, -23, 4.2, RUBY);
    if (k === 2) { var d = "", i; for (i = 0; i < 10; i++) d += (i ? "L" : "M") + pt(0, -20.5, i % 2 ? 3.3 : 7, Math.PI * (i / 5 - .5)); o += p(d + "z", K.lin(-5, -26, 5, -15, ["#FFFFFF", "#FFE9A6", "#F5A623"]), S); }
    return "<g>" + o + "</g>";
  }

  // --- the frames ---
  function ring(cx, cy, r) { return "M" + num(cx - r) + " " + num(cy) + "a" + r + " " + r + " 0 1 0 " + 2 * r + " 0a" + r + " " + r + " 0 1 0 " + -2 * r + " 0z"; }
  function poly(n, cx, cy, r, a0) { var a = []; for (var i = 0; i < n; i++) a.push(pt(cx, cy, r, a0 + i * 2 * Math.PI / n)); return "M" + a.join("L") + "z"; }
  function rim(K, d, M, E, cy, w) {   // enamel field + a bevelled metal rim: 4 strokes of one path
    return sk(d, M[4], w + 3) + p(d, K.rad(42, cy - 10, 38, [E[0], E[1], E[2]])) +
      sk(d, K.lin(24, 4, 72, 62, [M[0], M[1], M[2], M[3]]), w) + sk(d, K.lin(24, 4, 72, 62, [M[3], M[2], M[1], M[0]]), num(w * .42)) + sk(d, M[3], .7);
  }
  function grain(x, y, a, L, w, fill) { return '<path transform="translate(' + num(x) + " " + num(y) + ") rotate(" + num(a) + ')" d="M0 0C' + num(L * .25) + " " + -w + " " + num(L * .7) + " " + -w + " " + L + " 0C" + num(L * .7) + " " + w + " " + num(L * .25) + " " + w + ' 0 0z" fill="' + fill + '"/>'; }
  function barley(K, cy, R, from, to, n, M) {   // two ears of barley, bent around the medallion
    var o = "", ink = "", g = K.lin(0, 0, 10, 0, [M[2], M[1], M[0]]), half = "", i, k, a, x, y, deg;
    for (i = 0; i < n; i++) {
      a = (from + (to - from) * i / (n - 1)) * Math.PI / 180; x = 48 + R * Math.cos(a); y = cy + R * Math.sin(a); deg = a * 180 / Math.PI + 90;
      for (k = -1; k <= 1; k += 2) { half += grain(x, y, deg + k * 34, 10.5, 3.3, M[4]).replace('fill="', 'stroke="' + M[4] + '" stroke-width="2" fill="'); }
    }
    ink = half; half = "";
    for (i = 0; i < n; i++) {
      a = (from + (to - from) * i / (n - 1)) * Math.PI / 180; x = 48 + R * Math.cos(a); y = cy + R * Math.sin(a); deg = a * 180 / Math.PI + 90;
      for (k = -1; k <= 1; k += 2) half += grain(x, y, deg + k * 34, 10.5, 3.2, k > 0 ? M[2] : g);
    }
    a = to * Math.PI / 180; half += grain(48 + R * Math.cos(a) - 0, cy + R * Math.sin(a), to + 90, 13, 3.2, M[1]);
    o = ink + half;
    return o + '<g transform="matrix(-1 0 0 1 96 0)">' + o + "</g>";
  }
  function rays(cy, n, r0, len, wide, fill, more) { var d = "", i, a; for (i = 0; i < n; i++) { a = -Math.PI / 2 + i * 2 * Math.PI / n; d += "M" + pt(48, cy, r0, a - wide) + "L" + pt(48, cy, len(i, a), a) + "L" + pt(48, cy, r0, a + wide) + "z"; } return p(d, fill, more); }
  function points(K, cy, list, wide, M) {   // broad star points around the medallion: [angle, length]
    var all = "", dark = "", g = K.rad(48, cy, 46, [[.5, M[2]], [.72, M[1]], [1, M[0]]]);
    list.forEach(function (l) { var a = l[0] * Math.PI / 180, R = 26; all += "M" + pt(48, cy, R, a - wide) + "L" + pt(48, cy, l[1], a) + "L" + pt(48, cy, R, a + wide) + "z"; dark += "M" + pt(48, cy, R, a) + "L" + pt(48, cy, l[1], a) + "L" + pt(48, cy, R, a + wide) + "z"; });
    return p(all, g, 'stroke="' + M[4] + '" stroke-width="3" paint-order="stroke" stroke-linejoin="round"') + p(dark, "#B8640C", 'opacity=".75"');
  }
  function jewels(cy, extra) {   // ranks after the last crest: jewels in the rim, a small one = 1 step, a big one = 5 steps
    if (extra < 1) return "";
    var big = Math.floor(extra / 5), small = extra % 5, n = big + small, gap = Math.min(24, 200 / n), o = "", i, a;
    for (i = 0; i < n; i++) { a = (270 + (i - (n - 1) / 2) * gap) * Math.PI / 180; o += gem(48 + 25 * Math.cos(a), cy + 25 * Math.sin(a), Math.min(i < big ? 5.6 : 3.9, gap * .24), i < big ? RUBY : EMER); }
    return o;
  }
  function hopLeaves(K, M) {   // two hop leaves that hold the shield (silver)
    var g = K.lin(4, 20, 22, 60, [M[0], M[1], M[2]]), d = "M21 60C12 60 5 55 3 47 7 47.5 9 46.8 10.5 45 6 41 4 34 6 26 9.5 28 11.5 28 13 26.5 13 22 15 17 19 14L23 40z";
    var s = p(d, g, 'stroke="' + M[4] + '" stroke-width="2.4" paint-order="stroke" stroke-linejoin="round"') + sk("M22 57C17 50 15 40 17.5 24M19 52C14 53 10 52 7.5 50M16.6 42C13 39 10 34 9 31", M[3], 1.4);
    return s + '<g transform="matrix(-1 0 0 1 96 0)">' + s + "</g>";
  }
  function frame(K, t, tier) {
    var M = METAL[t.m], E = t.e, cy = t.y, back = "", top = "", w = 6, d, i, a, x, y, L;
    if (t.f === "disc") { d = ring(48, cy, 27); w = 5; }
    else if (t.f === "hexa") {   // hexagon with 6 rivets on its corners
      d = poly(6, 48, cy, 28.6, -Math.PI / 2); w = 6;
      for (i = 0; i < 6; i++) { a = -Math.PI / 2 + i * Math.PI / 3; x = 48 + 28.2 * Math.cos(a); y = cy + 28.2 * Math.sin(a); if (i !== 3) top += el(x, y, 2.5, 2.5, M[3]) + el(x - .4, y - .5, 1.8, 1.8, M[0]); }
    } else if (t.f === "shield") d = "M48 5C40 8.6 30 9.6 20 8 18.6 24 18.6 44 26 66H70C77.4 44 77.4 24 76 8 66 9.6 56 8.6 48 5z";
    else if (t.f === "crest") { back = hopLeaves(K, M); d = "M48 5C44 9 38 10 33 6.5 31 11 27 13.5 22 13 20 30 20 46 27 66H69C76 46 76 30 74 13 69 13.5 65 11 63 6.5 58 10 52 9 48 5z"; }
    else if (t.f === "wreath") { d = ring(48, cy, 25.5); w = 5.5; back = barley(K, cy + 3, 37, 140, 216, 7, M); }
    else if (t.f === "order") {   // star of an order: 8 broad points, every point with a light and a dark side
      d = ring(48, cy, 24.5); w = 5;
      back = points(K, cy, [[180, 45], [225, 44], [270, 33.2], [315, 44], [0, 45], [150, 42], [30, 42]], .3, GO);
    } else {
      d = ring(48, cy, 25); w = 4.6; L = [];
      for (i = -8; i <= 8; i++) L.push([270 + i * 15, i % 2 ? 33.6 + 5 * Math.abs(Math.sin(i * Math.PI / 12)) : 33.8 + 12.4 * Math.pow(Math.abs(Math.sin(i * Math.PI / 12)), .8)]);
      if (t.f === "sun") back = points(K, cy, L, .13, GO);
      else back = points(K, cy, [[218, 45], [228, 42], [238, 41], [250, 36], [260, 34], [270, 34], [280, 34], [290, 36], [302, 41], [312, 42], [322, 45]], .1, GO) + barley(K, cy, 37, 138, 192, 6, GO);
      top = rays(cy, 12, 7, function () { return 22.5; }, .13, "#FFFAF0", 'opacity=".16"') + jewels(cy, tier - 7);
    }
    return back + rim(K, d, M, E, cy, w) + top;
  }
  function plateArt(K, t, step) {   // rank plate = one broad chevron band of navy enamel; the pips follow its slope
    var M = METAL[t.m], n = step % 3 + 1, d = "M48 57.5L82.5 68.5V93L48 85 13.5 93V68.5z", i, out;
    out = sk(d, M[4], 5.2) + p(d, K.lin(0, 60, 0, 93, ["#263C7C", "#101C42"])) + sk(d, K.lin(14, 60, 82, 94, [M[0], M[1], M[2], M[3]]), 3);
    var am = K.lin(0, 62, 0, 92, ["#FFE79C", "#FAB432", "#F09A14"]);
    if (step < 3) {
      var w = [7.4, 6, 4.9][n - 1], pit = [0, 10, 7.7][n - 1], y0 = 71.4 - (n - 1) * pit / 2, h = [21, 23, 25.5][n - 1], a = "", b = "";
      for (i = 0; i < n; i++) { var y = y0 + i * pit; a += "M" + (48 - h) + " " + num(y + h * .29) + "L48 " + num(y) + "l" + h + " " + num(h * .29); b += "M" + num(48 - h + .8) + " " + num(y + h * .29 - w / 2 + .5) + "L48 " + num(y - w / 2 + .5) + "l" + num(h - .8) + " " + num(h * .29); }
      return out + '<path d="' + a + '" fill="none" stroke="' + am + '" stroke-width="' + w + '"/>' + '<path d="' + b + '" fill="none" stroke="#FFF9DC" stroke-width=".9"/>';
    }
    var xs = n === 1 ? [48] : n === 2 ? [34.5, 61.5] : [26.2, 48, 69.8], R = n === 1 ? 12.6 : n === 2 ? 11.6 : 10.4;
    for (i = 0; i < n; i++) {
      var sx = xs[i], sy = 72.6 + Math.abs(sx - 48) * .29, S = "", F = "", r = R * .47, j, q;
      for (j = 0; j < 10; j++) { q = Math.PI * (j / 5 - .5); S += (j ? "L" : "M") + pt(sx, sy, j % 2 ? r : R, q); }
      for (j = 0; j < 5; j++) { q = Math.PI * (j * 2 / 5 - .5); F += "M" + num(sx) + " " + num(sy) + "L" + pt(sx, sy, R, q) + "L" + pt(sx, sy, r, q + Math.PI / 5) + "z"; }
      out += p(S + "z", am, 'stroke="#0A1230" stroke-width="2" paint-order="stroke" stroke-linejoin="round"') + p(F, "#C2740F", 'opacity=".5"');
    }
    return out;
  }
  function colour(n) {
    var tier = Math.floor(n / 6), ti = Math.min(tier, TIER.length - 1), t = TIER[ti], K = Kit();
    var body = frame(K, t, tier) + (OBJ[ti] ? '<g transform="translate(48 ' + t.y + ") scale(" + t.s + ')">' + OBJ[ti](K) + "</g>" : "") + plateArt(K, t, n % 6);
    return K.defs() + body;
  }

  function plate(n, size) { return '<span class="rk-plate" aria-hidden="true">' + svg(n, size || 48) + "</span>"; }

  /* ---------- rank value → rank ---------- */
  function sv() { var I = W.I18N; return !I || I.lang !== "en"; }
  function titles() { var S = W.SOCIAL; return S && S.TITLES && S.TITLES.length ? S.TITLES : [[0, ""]]; }
  function info(value) {
    var T = titles(), v = Math.max(0, value | 0), i = 0;
    while (i + 1 < T.length && v >= T[i + 1][0]) i++;
    var nx = T[i + 1] || null, at = T[i][0];
    return { idx: i, n: T.length, title: T[i][1], at: at, next: nx ? nx[1] : null, nextAt: nx ? nx[0] : null, v: v,
      pct: nx ? Math.max(0, Math.min(100, Math.round(100 * (v - at) / Math.max(1, nx[0] - at)))) : 100 };
  }
  function at(i, v) {   // the rank at ladder index i (the server named it), with the value v
    var T = titles(), nx = T[i + 1] || null;
    return { idx: i, n: T.length, title: T[i][1], at: T[i][0], next: nx ? nx[1] : null, nextAt: nx ? nx[0] : null, v: v, pct: nx ? 0 : 100 };
  }
  // My rank now. By merits when the server gives them (my_stats / my_meriter: every server since 0036). An old server
  // without merits names the rank itself (by lifetime drinks): then that title, no progress (r.mer = false).
  function mine() {
    var st = null, c = null;
    try { st = W.SOCIAL && W.SOCIAL.stats ? W.SOCIAL.stats() : null; } catch (e) {}
    try { c = W.MERITER && W.MERITER.on() ? W.MERITER.cur() : null; } catch (e) {}
    var mer = c && c.m != null ? c.m : st && st.meriter != null ? st.meriter : null;
    var total = st && st.total != null ? st.total | 0 : null;
    if (mer == null && total == null) return null;
    var r, i = mer == null && st && st.title ? indexOf(st.title) : -1;
    r = i >= 0 ? at(i, total) : info(mer != null ? mer : total);
    r.mer = mer != null; r.total = total;
    return r;
  }
  function indexOf(title) { var T = titles(); for (var i = 0; i < T.length; i++) if (T[i][1] === title) return i; return -1; }
  // "8 meriter till Korpral Kranöl" (owner wording 15 Nov: N = the merits to the next rank). Only for a rank by merits (r.mer);
  // "" for the old drink-based rank (no goal for drinks). 1 = "1 merit till …".
  function progText(r) {
    if (!r) return "";
    if (!r.next || !r.nextAt) return sv() ? "Högsta grad." : "Highest rank.";
    if (!r.mer) return "";
    var n = Math.max(1, r.nextAt - r.v);
    return sv() ? n + (n === 1 ? " merit" : " meriter") + " till " + r.next : n + (n === 1 ? " merit" : " merits") + " to " + r.next;
  }
  W.RANKICO = { svg: svg, plate: plate, info: info, mine: mine, indexOf: indexOf, progText: progText, count: function () { return titles().length; } };
})();
