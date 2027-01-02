/* PintsNow — PN.parts3: new clothes, head covers, hair, faces, things in the hand, aids, trousers, shoes and body shapes (lane figure, 1 Jan 2027, T10 items 5 and 6).
   NOT LOADED IN THE APP (docs/index.html has no script tag for it). The server refuses numbers and keys that it does not know (olnu_avatar_max, olnu_avatar_clean),
   so a person could not save these parts today. How to switch it on, in this order:
   1. the SQL of plan/night-1jan/lanes/figure-DONE.md "Server ideas" (the coordinator); 2. one line in docs/index.html, after js/avatar-figure.js:
      <script defer src="./js/avatar-parts3.js"></script>; 3. tests/unit/figure.test.mjs checks all parts (it loads this file already).
   The format = js/avatar.js: box 100 x 100, head centre (50, 45.5) r 20.5, collar at y 75, one light from the top left (H.cel), no outlines, no marks of a brand or a club.
   H = AVATAR.XH, s = the character, c = the colour that the person picked. Tables:
   UP 33-48 tops · HW 48-54 head covers (always free) and hats · HR 34-38 hair · EY 22-27, BR 15-17, MT 22-27 faces · FM 12-14 marks · HI 17-25 things in the hand (origin = the palm) ·
   TOPS = what the full figure needs for each new top (js/avatar-figure.js TOPS) · LEGS (key bt) · SHOES (key so) · SEAT (key st) · aids (key ad) · the body shape (key bo) is in js/avatar-figure.js BODY.
   Hair, skin, glasses, head covers, aids, bodies, trousers and shoes are free, always. Nothing is ever earned by drinking. */
(function () {
  "use strict";
  var PN = window.PN = window.PN || {};
  function f2(n) { return Math.round(n * 100) / 100; }
  function lum(h) { var n = parseInt(String(h).slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; }
  function pick(s, H, d) { return (s && (H.hexOf(s.ux) || H.TOPC[s.uc | 0])) || d; }
  function soft(H, c) { return lum(c) < 0.25 ? H.shade(c, 0.3) : H.shade(c, -0.3); }   // a line that shows on any colour
  function body(H, c) { return H.cel(H.SHOULDERS, c, { w: [2.6, 1.6], v: [1, 1] }); }
  function each(list, f) { return list.map(f).join(""); }
  var W = "#f4f2ec", CREAM = "#efe6d2", K = "#1a1410", LIP = "#5a1f1a", TG = "#e66a7a", FUR = "#b99a72";

  /* ---------- UP: 16 tops. svg(s, H, o) = the bust (o.skin = skin colour) ---------- */
  var UP = [
    [33, ["Skjorta", "Shirt"], function (s, H) {
      var c = pick(s, H), d = soft(H, c), l = H.shade(c, 0.28);
      return body(H, c) + H.R(47.4, 78, 5.2, 24, 0, l) + H.S("M47.2,79 V100", d, 0.8) + each([84, 90, 96], function (y) { return H.C(50, y, 0.9, d); }) +
        H.P("M58,86 h9 v6.6 a4.5,3.4 0 0 1 -9,0Z", H.shade(c, -0.1)) + H.P("M42,73.6 L50,81.6 L45.2,88 L38.4,77.6Z", l) + H.P("M58,73.6 L50,81.6 L54.8,88 L61.6,77.6Z", l) +
        H.S("M42,73.6 L50,81.6 L45.2,88 L38.4,77.6 M58,73.6 L50,81.6 L54.8,88 L61.6,77.6", d, 0.7);
    }],
    [34, ["Kabelstickad", "Cable knit"], function (s, H) {
      var c = pick(s, H), d = H.shade(c, -0.17);
      return body(H, c) + (H.lite() ? "" : each([26, 38, 50, 62, 74], function (x) { return H.S("M" + (x - 2.4) + ",80 q4.8,4 0,8 t0,8 t0,8 M" + (x + 2.4) + ",80 q-4.8,4 0,8 t0,8 t0,8", d, 1.1); }) + H.S("M32,80 V100 M44,80 V100 M56,80 V100 M68,80 V100", d, 0.8, ' opacity=".7"')) +
        H.S("M40.6,75.6 Q50,84.6 59.4,75.6", d, 4) + H.S("M41.4,77 l1.4,-1.6 M44,79 l1.2,-2 M47,80.2 l.8,-2.2 M50,80.6 v-2.4 M53,80.2 l-.8,-2.2 M56,79 l-1.2,-2 M58.6,77 l-1.4,-1.6", H.shade(c, -0.34), 0.6);
    }],
    [35, ["Kofta", "Cardigan"], function (s, H) {
      var c = pick(s, H), d = H.shade(c, -0.22), l = H.shade(c, 0.16);
      return body(H, c) + H.P("M42.4,74 L57.6,74 L55.4,101 L44.6,101Z", W) + H.S("M43,75.4 Q50,82.6 57,75.4", "#dcd8cc", 1.2) + H.S("M41.6,74.6 L44.6,101 M58.4,74.6 L55.4,101", l, 3) +
        each([83, 90, 97], function (y) { return H.C(f2(58.9 - (y - 75) * 0.115), y, 1, "#f2d6a2"); }) + H.R(25, 92, 10, 1.6, 0.7, d) + H.R(65, 92, 10, 1.6, 0.7, d);
    }],
    [36, ["Blus med puffärm", "Puff sleeve blouse"], function (s, H, o) {
      var c = pick(s, H), d = H.shade(c, -0.2);
      return body(H, c) + H.cel("M5,101 C5,82 14,74.6 25,77.4 C31,79 31.4,88 28,94 C22,98.6 12,100 5,101Z", H.shade(c, 0.06), { w: [1.2, 1], v: [0.6, 0.6] }) + H.cel("M95,101 C95,82 86,74.6 75,77.4 C69,79 68.6,88 72,94 C78,98.6 88,100 95,101Z", H.shade(c, 0.06), { w: [1.2, 1], v: [0.6, 0.6] }) +
        H.S("M14,80 q-2,7 0,13 M20,78.4 q-1.4,8 .6,14 M86,80 q2,7 0,13 M80,78.4 q1.4,8 -.6,14", d, 0.8, ' opacity=".7"') + H.P("M42.6,73 L50,86 L57.4,73Z", o.skin) + H.S("M42.6,74 L50,86.4 L57.4,74", d, 1.4) + each([90, 95.6], function (y) { return H.C(50, y, 0.9, d); });
    }],
    [37, ["Glittertopp", "Sequin top"], function (s, H, o) {
      var c = pick(s, H), g = H.shade(c, 0.62);
      return H.cel(H.SHOULDERS, o.skin, { w: [2.6, 1.6], v: [1, 1] }) + H.cel("M27,101 L30.4,85.6 Q36,84.6 41,88 Q50,92 59,88 Q64,84.6 69.6,85.6 L73,101Z", c, { w: [1.4, 1], v: [0.7, 0.7] }) + H.S("M33,86 L37.4,75.6 M67,86 L62.6,75.6", c, 2) +
        (H.lite() ? "" : each([[33, 90], [38.6, 92.4], [45, 94], [51, 94.4], [57, 93], [62.6, 91], [67.4, 89.6], [36, 97], [48, 98.4], [60, 97.6]], function (q) { return H.P(H.star(q[0], q[1], 1.6, 0.45), g); }) + each([[36, 88.4], [42, 96.4], [54.4, 97.4], [65, 94.6]], function (q) { return H.C(q[0], q[1], 0.6, "#fff"); }));
    }],
    [38, ["Klänning", "Dress"], function (s, H, o) {
      var c = pick(s, H), d = H.shade(c, -0.24);
      return H.cel(H.SHOULDERS, o.skin, { w: [2.6, 1.6], v: [1, 1] }) + H.cel("M12,101 C12,86 20,78.4 33,76 Q36,80 40,84 Q50,91 60,84 Q64,80 67,76 C80,78.4 88,86 88,101Z", c, { w: [1.8, 1.2], v: [0.8, 0.8] }) + H.S("M33,76 Q36,80 40,84 Q50,91 60,84 Q64,80 67,76", d, 1.1) +
        H.S("M24,81 L27,101 M76,81 L73,101", d, 0.8, ' opacity=".6"') + H.S("M44,92 L42,101 M56,92 L58,101", d, 0.7, ' opacity=".6"');
    }],
    [39, ["Dunväst och huvtröja", "Puffer vest and hoodie"], function (s, H) {
      var c = pick(s, H), g = "#8a929c", d = H.shade(c, -0.3);
      return H.P("M30,80 C28,68 40,64 50,64 C60,64 72,68 70,80Z", "#747c86") + body(H, g) + H.cel("M22,101 L24,81 C29,78.6 34,77 39.4,75.4 L50,87 L60.6,75.4 C66,77 71,78.6 76,81 L78,101Z", c, { w: [1.6, 1.2], v: [0.8, 0.8] }) +
        H.S("M23.4,87 Q36,91 50,90 Q64,91 76.6,87 M22.6,94.4 Q36,98 50,97.4 Q64,98 77.4,94.4", d, 1.3) + H.S("M50,87 V101", "#c9ced6", 1.2) + H.P("M38,75 C40,86 60,86 62,75 L58,75 C56,81 44,81 42,75Z", "#747c86") + H.S("M47,82 L46.6,89 M53,82 L53.4,89", "#eef0ec", 0.9);
    }],
    [40, ["Parkas med pälskrage", "Winter parka"], function (s, H) {
      var c = pick(s, H), d = H.shade(c, -0.24), f = "#b99a72";
      return H.cel("M27,84 C22,64 38,59 50,59 C62,59 78,64 73,84Z", c, { w: [1.2, 1], v: [0.6, 0.6] }) + H.S("M29,82 C26,66 39,61.6 50,61.6 C61,61.6 74,66 71,82", f, 5.6) + body(H, c) + H.S("M50,84 V101", d, 3) + H.S("M50,84 V101", "#c9ced6", 0.9) +
        H.S("M30,76.6 C35,86 43,87.6 50,87.6 C57,87.6 65,86 70,76.6", f, 5.6) + H.S("M30,76.6 C35,86 43,87.6 50,87.6 C57,87.6 65,86 70,76.6", H.shade(f, 0.34), 1.9, ' stroke-dasharray=".8 1.8"') + H.S("M6,95 H94", d, 0.9) + H.R(26, 96, 12, 6, 1.6, d) + H.R(62, 96, 12, 6, 1.6, d);
    }],
    [41, ["Skaljacka", "Shell jacket"], function (s, H) {
      var c = pick(s, H), y = lum(c) > 0.5 ? "#22304a" : "#f5a623", d = H.shade(c, -0.3);
      return H.cel("M32,80 C30,67 41,64 50,64 C59,64 70,67 68,80Z", d, { w: [1, 0.8], v: [0.6, 0.6] }) + body(H, c) + H.P("M0,101 C2,84 22,76 38,74 L62,74 C78,76 98,84 100,101 L96,101 C94,92 84,88 72,87.6 L50,92.4 L28,87.6 C16,88 6,92 4,101Z", y) + H.S("M28,87.6 L50,92.4 L72,87.6", d, 0.9) +
        H.S("M50,80 V101", "#15393a", 1.7) + H.R(59, 92, 10, 1.7, 0.8, "#15393a") + H.P("M40.8,73.6 L50,82.6 L46.6,86.4 L37.2,77Z", H.shade(y, -0.16)) + H.P("M59.2,73.6 L50,82.6 L53.4,86.4 L62.8,77Z", H.shade(y, -0.16));
    }],
    [42, ["Teddyfleece", "Teddy fleece"], function (s, H) {
      var c = pick(s, H), d = H.shade(c, -0.14), b = "#8a5f3c";
      return body(H, c) + (H.lite() ? "" : H.S(each([[22, 86], [30, 82], [34, 91], [26, 95], [40, 96], [43, 88], [60, 95], [74, 84], [76, 93], [68, 98], [14, 92], [86, 92]], function (q) { return "M" + q[0] + "," + q[1] + "q1.6,-1.8 3.2,0"; }), d, 1)) +
        H.R(58, 84.6, 12, 9.4, 1.4, b) + H.S("M58,87.6 h12", H.shade(b, -0.25), 1) + H.S("M50,80 V95", H.shade(b, -0.2), 1.6) + H.cel("M40.2,70.4 C45,73.6 55,73.6 59.8,70.4 L61.2,78 C55.6,82.4 44.4,82.4 38.8,78Z", c, { w: [1, 0.8], v: [0.6, 0.6] }) + H.S("M50,73 V82", H.shade(b, -0.2), 1.4);
    }],
    [43, ["Ullkappa", "Wool coat"], function (s, H) {
      var c = pick(s, H), d = H.shade(c, -0.3), l = H.shade(c, 0.12);
      return body(H, c) + H.P("M43.6,73 L50,90 L56.4,73Z", "#2b2f36") + H.P("M42,72.8 L51,94 L45,99 L34.6,79.6Z", l) + H.P("M58,72.8 L49,94 L55,99 L65.4,79.6Z", l) + H.S("M34.6,79.6 L45,99 L51,94 M65.4,79.6 L55,99 L49,94", d, 0.8) + each([[41, 99], [59, 99]], function (q) { return H.C(q[0], q[1], 1.3, d); });
    }],
    [44, ["Jeansväst med märken", "Denim vest with patches"], function (s, H) {
      var c = "#3f6a9a", b = "#1b1b1f", l = "#5580ad", o = "#e8a14a";
      return body(H, b) + H.cel("M21,101 L23,81.4 C28,78.6 33,77 38.6,75.2 L50,96 L61.4,75.2 C67,77 72,78.6 77,81.4 L79,101Z", c, { w: [1.6, 1.2], v: [0.8, 0.8] }) + H.P("M39.6,74.6 L49.6,97 L44,101 L32.4,79Z", l) + H.P("M60.4,74.6 L50.4,97 L56,101 L67.6,79Z", l) +
        H.S("M23,82 L21.4,100 M77,82 L78.6,100", "#9fbad6", 1.2, ' stroke-dasharray=".8 .8"') + H.C(33, 88, 3.6, "#c8202a") + H.P(H.star(33, 88, 2.5, 0.45), "#fff") + H.R(62.4, 85, 8.6, 6, 1.2, "#f5c518") + H.P("M67.2,85.5 L64,88.4 L66.4,88.4 L65.4,90.5 L69.2,87.5 L66.8,87.5Z", b) + H.C(35, 96.4, 2.8, "#1fa45c") + H.C(35, 96.4, 1.1, "#fff") + H.S("M62,94.6 h9", o, 0.7);
    }],
    [45, ["Skidoverall 80-tal", "80s ski suit"], function (s, H) {
      var p = "#ff3d81", n = "#2b3cc4", y = "#ffe25a", t = "#2de1ff";
      return body(H, p) + H.P("M0,101 C2,84 22,76 38,74 L62,74 C78,76 98,84 100,101 L92,90 L72,94 L50,84.6 L28,94 L8,90Z", n) + H.S("M6,91 L28,95.4 L50,86 L72,95.4 L94,91", y, 2.8) + H.S("M4,96.4 L28,100.6 L50,91.4 L72,100.6 L96,96.4", t, 2.2) + H.S("M50,79 V101", W, 1.3) + H.cel("M40.2,70 C45,73.2 55,73.2 59.8,70 L60.8,77 C55.4,81.4 44.6,81.4 39.2,77Z", n, { w: [1, 0.8], v: [0.6, 0.6] });
    }],
    [46, ["Collegejacka", "Varsity jacket"], function (s, H) {
      var c = pick(s, H), d = H.shade(c, -0.35);
      return body(H, c) + H.cel("M2,101 C4,86 14,80 24.4,77.6 C22,85 21,93 21.4,101Z", CREAM, { w: [1.2, 1], v: [0.6, 0.6], k: 0.12 }) + H.cel("M98,101 C96,86 86,80 75.6,77.6 C78,85 79,93 78.6,101Z", CREAM, { w: [1.2, 1], v: [0.6, 0.6], k: 0.12 }) + H.S("M50,80 V101", d, 1.1) +
        each([85, 92], function (y) { return H.C(52.4, y, 1, CREAM); }) + H.P(H.star(36, 89, 4.4, 0.45), CREAM) + H.S("M41,75.4 Q50,85 59,75.4", d, 4) + H.S("M41,75.4 Q50,85 59,75.4", CREAM, 1.1);
    }],
    [47, ["Lucialinne", "Lucia gown"], function (s, H) {
      return body(H, "#fbf8ef") + H.S("M41.4,75.8 Q50,83.6 58.6,75.8", "#e1dac6", 1.5) + H.S("M33,84 q-2,8 -2,16 M67,84 q2,8 2,16 M44,88 L43,100 M56,88 L57,100", "#e6dfcc", 0.9) + H.R(20, 94.4, 60, 5, 1, "#c8202a") + H.P("M54,96 l7,0 l2,6 h-8Z", "#a81822");
    }],
    [48, ["Sommarskjorta", "Summer shirt"], function (s, H, o) {
      var c = pick(s, H), l = H.shade(c, 0.16), d = H.shade(c, -0.3), col = ["#ffd36b", "#ff8f6b", "#fff"];
      return body(H, c) + (H.lite() ? "" : each([[20, 90], [36, 88], [41.6, 96.4], [60, 95.6], [64, 86.4], [81, 91], [29, 97]], function (q, i) { var h = "", a; for (a = 0; a < 5; a++) h += H.C(f2(q[0] + 2.1 * Math.cos(a * 1.257)), f2(q[1] + 2.1 * Math.sin(a * 1.257)), 1.6, col[i % 3]); return h + H.C(q[0], q[1], 1, "#c8202a"); })) +
        H.P("M44,73 L50,84.6 L56,73Z", o.skin) + H.S("M50,84 V101", d, 0.9) + H.P("M42.4,72.8 L50,83.6 L43.6,87.4 L37.6,77.4Z", l) + H.P("M57.6,72.8 L50,83.6 L56.4,87.4 L62.4,77.4Z", l);
    }]
  ];

  /* ---------- HW: 3 head covers (always free) + 4 hats. o.hide: 1 = hair, 2 = ears. clip = the hair is cut above this line ---------- */
  function mir(d) { return d.replace(/([MLCQ])([^MLCQZ]*)/g, function (a, k, v) { var n = v.match(/-?\d*\.?\d+/g) || [], r = [], i; for (i = 0; i < n.length; i += 2) r.push(f2(100 - n[i]) + "," + n[i + 1]); return k + r.join(" "); }); }
  var HW = [
    [48, ["Hijab", "Hijab"], { hide: 3 }, function (s, H) {
      var c = pick(s, H), d = soft(H, c), L = "M50,13.5 C31,13.5 23.4,29 25,46 C26,58 26,69 22.6,78.6 C23.4,83 36,88.6 50,90 L50,65.4 C40.6,65.4 33.4,57.6 33.4,46 C33.4,34 39.4,25.6 50,25.6Z";
      return H.cel(L, c, { w: [1.6, 1.2], v: [0.8, 0.8] }) + H.cel(mir(L), c, { w: [0.6, 1.2], v: [0.8, 0.8] }) + H.R(48.6, 14, 2.8, 11.4, 0, c) + H.S("M35.4,35 C38.6,28 44,25.6 50,25.6 C56,25.6 61.4,28 64.6,35", H.shade(c, -0.3), 1.8) +
        H.cel("M28,62 C38,72 56,76 74,66 C76.6,71 77.8,75 77.2,79 C72,88.4 42,89 24.6,76Z", H.shade(c, 0.05), { w: [1, 0.8], v: [0.6, 0.6] }) + H.S("M30,68 C42,78 60,80 77,72 M33,24 C38,18.6 44,16.6 50,16.6", d, 0.9, ' opacity=".8"');
    }],
    [49, ["Turban", "Turban"], { hide: 1 }, function (s, H) {
      var c = pick(s, H), d = soft(H, c);
      return H.cel("M26.6,38 C22,20 34,7 50,7 C66,7 78,20 73.4,38 C68,33 58,29.6 50,35.4 C42,29.6 32,33 26.6,38Z", c) + H.S("M50,35 C44,26 36,22.6 27.6,25 M50,35 C46,20 38,13.6 31.6,14.6 M50,35 C49,20 47,12 44,8 M50,35 C56,26 64,22.6 72.4,25 M50,35 C54,20 62,13.6 68.4,14.6", d, 1.1) + H.P("M44.6,31.6 L50,22.6 L55.4,31.6 Q52.6,32.6 50,35 Q47.4,32.6 44.6,31.6Z", H.shade(c, 0.24));
    }],
    [50, ["Kippa", "Kippah"], { clip: -40 }, function (s, H) {
      var c = pick(s, H);
      return H.cel("M37.6,23.6 C39,17.4 44,15.4 50,15.4 C56,15.4 61,17.4 62.4,23.6 C58,20.8 42,20.8 37.6,23.6Z", c, { w: [1, 0.8], v: [0.6, 0.6] }) + H.S("M38.6,22.4 C44,19.4 56,19.4 61.4,22.4", H.shade(c, 0.45), 0.9);
    }],
    [51, ["Stickat pannband", "Knit headband"], { clip: -40, hide: 2 }, function (s, H) {
      var c = pick(s, H), d = H.shade(c, -0.3);
      return H.cel("M28.6,33.4 C34,27.6 66,27.6 71.4,33.4 L72.4,46 C70,48.4 68.8,47.4 68.4,43 C60,36.6 40,36.6 31.6,43 C31.2,47.4 30,48.4 27.6,46Z", c) + (H.lite() ? "" : H.S("M35,33 l2,6 M40,31 l1.4,6.4 M60,31 l-1.4,6.4 M65,33 l-2,6", d, 1)) + H.cel("M45.4,29 h9.2 v8.2 q-4.6,1.4 -9.2,0Z", H.shade(c, 0.1), { w: [0.8, 0.6], v: [0.5, 0.5] });
    }],
    [52, ["Öronmuffar", "Ear muffs"], { clip: -40, hide: 2 }, function (s, H) {
      var c = pick(s, H), o = { w: [1.2, 1], v: [0.6, 0.6] };
      return H.S("M28.4,44 C26.4,15 73.6,15 71.6,44", "#22252b", 2.4) + H.cel(H.dC(27.4, 47, 6.4), c, o) + H.cel(H.dC(72.6, 47, 6.4), c, o) + H.C(25.6, 45, 1.6, H.shade(c, 0.45)) + H.C(70.8, 45, 1.6, H.shade(c, 0.45));
    }],
    [53, ["Cykelhjälm", "Bike helmet"], { clip: 32 }, function (s, H) {
      var c = pick(s, H);
      return H.cel("M26,33 C25,17 37,9.6 50,9.6 C63,9.6 75,17 74,33 C66,29.6 34,29.6 26,33Z", c) + H.S("M37,27 C38,19 41,14.6 44,12.6 M50,26.6 V12.6 M63,27 C62,19 59,14.6 56,12.6", "#1b2026", 3.2) + H.S("M29,34 C31,50 37,60 46,66 M71,34 C69,50 63,60 54,66", "#22252b", 1.1) + H.R(46.4, 64.6, 7.2, 3, 1, "#22252b");
    }],
    [54, ["Kräfthatt", "Crayfish hat"], { clip: -40 }, function (s, H) {
      var r = "#d8262f";
      return H.S("M31,33 C32,52 38,62 50,67.4 C62,62 68,52 69,33", W, 0.6) + '<g transform="rotate(-9 50 28)">' + H.cel("M36,28.6 L50,1 L64,28.6 Q50,33 36,28.6Z", "#f5c518") + H.P("M50,13 c3,0 4,3 3.6,6 l-1,6 h-5.2 l-1,-6 c-.4,-3 .6,-6 3.6,-6Z", r) +
        H.S("M47,15 c-4,-1 -5,-4 -3.4,-6 M53,15 c4,-1 5,-4 3.4,-6 M46,20 h-3 M54,20 h3 M46.4,22.6 h-3 M53.6,22.6 h3", r, 1.4) + H.S("M36,28.6 Q50,33 64,28.6", "#2f8a4a", 2.2) + H.C(50, 2, 2.4, r) + "</g>";
    }]
  ];

  /* ---------- HR: 5 hair styles as path data. Same keys as hairStyle() in avatar.js: b back, f front, t top (not under a hat),
     z shaved, l lines, tl lines of t. New key ex(H, c) = a part with its own colour (clip, beads), not under a hat. ---------- */
  var SLICK = "M29.8,44 C28.5,26 39,19 50,19 C61,19 71.5,26 70.2,44 C69,37 67,33.5 63.5,32 C58,30.5 42,30.5 36.5,32 C33,33.5 31,37 29.8,44Z";
  var MIDPART = "M29.5,46 C27.5,28 38,19 50,19 C62,19 72.5,28 70.5,46 L68.5,46 C68,38 64,33 58,31.5 C55,31 52,29 50,27 C48,29 45,31 42,31.5 C36,33 32,38 31.5,46Z";
  var LONGB = "M27,40 C27,22 38,17 50,17 C62,17 73,22 73,40 L76,76 L62,74 L62,52 L38,52 L38,74 L24,76Z";
  var BUZZ = "M30,44 C30,28 40,22 50,22 C60,22 70,28 70,44 C66,36 60,32.5 50,32.5 C40,32.5 34,36 30,44Z";
  function dC(x, y, r) { return "M" + f2(x - r) + "," + y + "a" + r + "," + r + " 0 1,0 " + 2 * r + ",0a" + r + "," + r + " 0 1,0 " + -2 * r + ",0Z"; }
  function rings(a) { return a.map(function (q) { return dC(q[0], q[1], q[2]); }).join(""); }
  var HR = [
    [34, ["Uppsatt med klämma", "Claw clip updo"], function () {
      return { t: "M38,24 C36.6,13 46,6.4 55,7 C65,7.6 71,16 67,26 C58,22 47,21.6 38,24Z M46.6,10.6 C44,8 44.6,4.4 47.6,3 C47.4,5.6 49,7.6 51.6,8.2Z M53,8.4 C52,5.4 54,2.4 57.4,2.2 C56.4,4.6 57,7 59,8.4Z", f: SLICK, l: "M37,27 C44,23.4 54,22.6 62,26.6 M32.4,35 C29.6,40 29.6,46 31.4,51 M67.6,35 C70.4,40 70.4,46 68.6,51", tl: "M42,20 C44,14 50,11.4 56,12",
        ex: function (H) { return '<g transform="rotate(24 61 16)">' + H.cel("M51.6,15 C51.6,8.8 70.4,8.8 70.4,15 C70.4,19.4 66,21.6 61,21.6 C56,21.6 51.6,19.4 51.6,15Z", "#9a5f33", { w: [1, 0.8], v: [0.6, 0.6] }) + H.S("M55.4,13 V19.4 M59.2,12.2 V20.6 M63,12.2 V20.6 M66.8,13 V19.4", "#5d3618", 1.1) + "</g>"; } };
    }],
    [35, ["Halvuppsatt", "Half up"], function () { return { b: LONGB, t: dC(50, 13, 7), f: MIDPART, l: "M38,26 C44,21.4 56,21.4 62,26", tl: "M46,10.8 C48,8.4 52,8.4 54,10.8", ex: function (H) { return H.R(45.6, 17.8, 8.8, 2.6, 1.3, "#d9578f"); } }; }],
    [36, ["Fade med lockar", "Curly top fade"], function () { return { z: BUZZ, f: rings([[35.6, 25.6, 5], [41, 21.4, 5.4], [47.4, 18.8, 5.6], [54, 18.8, 5.6], [60, 21.4, 5.4], [65, 26, 5], [39, 28.6, 4.6], [45.6, 26.6, 5], [52.4, 26.2, 5], [59, 28, 4.6]]), ld: "M37,23.4 q2,-2.4 4.4,-.6 M45,19 q2.4,-2.4 4.8,-.4 M53.6,18.8 q2.6,-2 4.6,.4 M42,26.6 q2.2,-2.2 4.4,-.4 M51,25.6 q2.4,-2 4.6,0" }; }],
    [37, ["Kort naturligt", "Short natural"], function () { return { f: "M29.4,44 C26.6,24 38,14.6 50,14.6 C62,14.6 73.4,24 70.6,44 C69,37.6 66.6,34 62.6,33 C55,31.4 45,31.4 37.4,33 C33.4,34 31,37.6 29.4,44Z", ld: "M36,26h.1 M41,21h.1 M47,18.6h.1 M53,18.6h.1 M59,21h.1 M64,26h.1 M40,28h.1 M46,25h.1 M54,25h.1 M60,28h.1 M50,29h.1 M33,33h.1 M67,33h.1" }; }],
    [38, ["Långa flätor", "Long box braids"], function () {
      var X = [23.4, 28.2, 33, 67, 71.8, 76.6], E = [80, 87, 82, 82, 87, 80], b = dC(50, 39, 23), l = "";
      X.forEach(function (x, i) { var x0 = f2(50 + (x - 50) * 0.74); b += "M" + f2(x0 - 1.8) + ",30 C" + f2(x0 - 1.8) + ",38 " + f2(x - 1.8) + ",40 " + f2(x - 1.8) + ",50 V" + E[i] + " a1.8,1.8 0 0 0 3.6,0 V50 C" + f2(x + 1.8) + ",40 " + f2(x0 + 1.8) + ",38 " + f2(x0 + 1.8) + ",30Z"; for (var y = 50; y < E[i] - 8; y += 3.6) l += "M" + f2(x - 1.4) + "," + f2(y) + "l1.4,1.3 l1.4,-1.3 "; });
      return { b: b, f: MIDPART, bl: l, l: "M43,21.6 L40,31 M57,21.6 L60,31 M37,25 L34,35 M63,25 L66,35", bx: function (H) { return X.map(function (x, i) { return H.R(f2(x - 2), E[i] - 6.4, 4, 2.6, 1, "#f5c518"); }).join(""); } };
    }]
  ];

  /* ---------- EY / BR / MT: 6 new faces (eyes at x 42 and 58, y 46; mouth centre 50, 57). Lines 2.0 (not 1.7): they must read at 26 px ---------- */
  function two(f) { return f(42) + f(58); }
  function lid(H, skin, d, w) { return H.S(d, lum(skin) < 0.2 ? H.mix(skin, "#ffe0cc", 0.5) : K, w || 2.1); }   // a light line on the darkest skin
  // the mouth line on dark skin (L* under 45) is a light lip line: dark brown on dark brown has a contrast of 1.2, nobody sees the smile
  function lip(H, skin) { return lum(skin) < 0.36 ? H.mix(skin, "#ffb9a8", 0.62) : LIP; }
  var EY = [
    [22, ["Jublar", "Cheering"], function (H, ic, skin) { return lid(H, skin, "M37.4,47.4 Q42,40.6 46.6,47.4 M53.4,47.4 Q58,40.6 62.6,47.4", 2.3); }],
    [23, ["Gäspar", "Yawning"], function (H, ic, skin) { return lid(H, skin, "M37.8,45 Q42,49.4 46.2,45 M53.8,45 Q58,49.4 62.2,45") + H.P("M36.4,48.4 C34.6,50.8 34.6,52.8 36.4,52.8 C38.2,52.8 38.2,50.8 36.4,48.4Z", "#6fc3ff"); }],
    [24, ["Fryser", "Freezing"], function (H, ic, skin) { return two(function (x) { return H.C(x, 46.4, 2.3, ic) + H.C(x + 0.8, 45.6, 0.7, "#fff"); }) + lid(H, skin, "M38,43.8 L46,45 M62,43.8 L54,45", 1.5); }],
    [25, ["Spanar", "Looking around"], function (H, ic, skin) { return two(function (x) { return H.E(x, 46, 4, 4.4, "#fbfaf7") + H.C(x + 1.7, 46.2, 2.3, ic) + H.C(x + 2.4, 45.4, 0.7, "#fff"); }) + lid(H, skin, "M37.8,43.6 Q42,40 46.2,43.6 M53.8,43.6 Q58,40 62.2,43.6", 1.5); }],
    [26, ["Blundar", "Closed"], function (H, ic, skin) { return lid(H, skin, "M37.8,45.4 Q42,49.6 46.2,45.4 M53.8,45.4 Q58,49.6 62.2,45.4"); }],
    [27, ["Häpna", "Amazed"], function (H, ic) { return two(function (x) { return H.E(x, 45.4, 4.4, 5.2, "#fbfaf7", ' stroke="' + K + '" stroke-width="1.1"') + H.C(x, 45.8, 1.9, ic) + H.C(x + 0.7, 45, 0.6, "#fff"); }); }]
  ];
  var BR = [
    [15, ["Glada", "Joyful"], function (H, c) { return H.S("M37.6,38.6 Q42,34.6 46,37.4 M54,37.4 Q58,34.6 62.4,38.6", c, 1.9); }],
    [16, ["Trötta", "Tired"], function (H, c) { return H.S("M37.8,40.6 Q42.6,38.4 46,36.8 M54,36.8 Q57.4,38.4 62.2,40.6", c, 1.8); }],
    [17, ["Undrar", "Wondering"], function (H, c) { return H.S("M38,39.6 L46,39.4 M54,37 Q58,33.4 62.4,36", c, 1.9); }]
  ];
  var MT = [
    [22, ["Jubel stor", "Big cheer"], function (H, skin) { return H.P("M40.6,52.6 Q50,54.4 59.4,52.6 C59.4,61 55.4,66 50,66 C44.6,66 40.6,61 40.6,52.6Z", LIP, lum(skin) < 0.36 ? ' stroke="' + lip(H, skin) + '" stroke-width="1"' : "") + H.P("M42,53.4 Q50,55 58,53.4 L57.4,56.4 Q50,57.8 42.6,56.4Z", "#fff") + H.P("M44.4,62.4 Q50,57.8 55.6,62.4 Q53.2,65.2 50,65.2 Q46.8,65.2 44.4,62.4Z", TG); }],
    [23, ["Gäsp", "Yawn"], function (H, skin) { return H.E(50, 59, 4.6, 5.8, LIP, lum(skin) < 0.36 ? ' stroke="' + lip(H, skin) + '" stroke-width="1"' : "") + H.P("M46.6,61.6 Q50,58.6 53.4,61.6 Q52.6,64.4 50,64.6 Q47.4,64.4 46.6,61.6Z", TG); }],
    [24, ["Hackar tänder", "Chattering"], function (H) { return H.R(42.6, 54.6, 14.8, 6, 2.6, "#fff", ' stroke="' + LIP + '" stroke-width="1.5"') + H.S("M43.4,57.6 l1.6,-1.2 1.7,2.2 1.7,-2.2 1.6,2.2 1.7,-2.2 1.7,2.2 1.6,-2.2 1.4,1.2", LIP, 1) + H.E(38, 52.6, 4, 2.6, "#6fb6ff", ' opacity=".55"') + H.E(62, 52.6, 4, 2.6, "#6fb6ff", ' opacity=".55"') + H.C(50, 51.8, 2.2, "#ff6b6b", ' opacity=".6"'); }],
    [25, ["Klurig", "Curious"], function (H, skin) { return H.S("M48,58 Q52,59.4 56.4,56.6", lip(H, skin), 2); }],
    [26, ["Lugn", "Calm"], function (H, skin) { return H.S("M45,56.4 Q50,60.4 55,56.4", lip(H, skin), 2) + H.E(38.6, 52.4, 3.8, 2.3, "#ff7b73", ' opacity=".4"') + H.E(61.4, 52.4, 3.8, 2.3, "#ff7b73", ' opacity=".4"'); }],
    [27, ["Wow", "Wow"], function (H, skin) { return H.E(50, 59.6, 4, 4.8, LIP, lum(skin) < 0.36 ? ' stroke="' + lip(H, skin) + '" stroke-width="1"' : "") + H.P("M47,62.2 Q50,60 53,62.2 Q51.8,64 50,64 Q48.2,64 47,62.2Z", TG); }]
  ];
  // FM: 3 marks for the face (always free). They are drawn under the nose, the eyes and the mouth
  var FM = [
    [12, ["Rynkor", "Wrinkles"], function (H, skin) { var d = H.shade(skin, -0.24); return H.S("M42.6,34.4 Q50,32.6 57.4,34.4 M44,37 Q50,35.6 56,37", d, 0.9) + H.S("M64.2,45 L66.2,44.2 M64.4,46.8 L66.4,47.2 M35.8,45 L33.8,44.2 M35.6,46.8 L33.6,47.2", d, 0.8) + H.S("M44.2,53.6 Q42.4,55.6 43,58 M55.8,53.6 Q57.6,55.6 57,58", d, 0.9); }],
    [13, ["Påsar under ögonen", "Eye bags"], function (H, skin) { return H.S("M39,50 Q42,52.2 45,50 M55,50 Q58,52.2 61,50", H.shade(skin, -0.24), 1); }],
    [14, ["Vitiligo", "Vitiligo"], function (H, skin) { var l = H.mix(skin, "#fff1e6", lum(skin) > 0.7 ? 0.75 : 0.6); return H.P("M53,41 C57,38.6 64,40 65.6,44.6 C66.4,49.6 62,52.4 57.6,51.4 C53,51 50.6,44 53,41Z", l) + H.P("M44,55.4 C47,53.4 53,53.8 55.6,55.6 C57.4,58.6 54.6,62.4 50.4,62.6 C46,62.8 42.4,59 44,55.4Z", l) + H.P("M35,50 C37.4,49.4 39.6,51.6 38.6,54 C37,56 34.4,54 34.4,52Z", l); }]
  ];
  /* ---------- HI: 9 things in the hand. Origin (0, 0) = the palm, up = minus y. Bust: translate(21 86). Figure: the wrist ---------- */
  var HI = [
    [17, ["Bilnycklar", "Car keys"], function (H) { return H.C(0, -9, 4.6, "none", ' stroke="#c9ced6" stroke-width="1.8"') + H.R(-4.4, -27, 8.8, 14, 3, "#23262f") + H.C(0, -22.6, 1.6, "#3ddc84") + H.R(-2.6, -18.4, 5.2, 1.4, 0.7, "#8b929c") + H.S("M4,-8 l9,-7", "#c9ced6", 2.6) + H.S("M9.6,-12.4 l2,2.4 M12,-14.2 l1.6,2", "#c9ced6", 1.6); }],
    [18, ["Läsk med sugrör", "Soft drink"], function (H) { return H.S("M2,-16 L6,-36 L12,-38", "#c8202a", 2.2) + H.P("M-8,-27 L8,-27 L6,1 L-6,1Z", "#dff1ff", ' opacity=".9"') + H.P("M-7.4,-21 L7.4,-21 L6,0 L-6,0Z", "#e8722a") + H.R(-4.6, -18, 4.4, 4.4, 1, "#fff", ' opacity=".65"') + H.R(1, -13, 4, 4, 1, "#fff", ' opacity=".5"') + H.C(-2, -6, 1, "#ffd9a8") + H.C(3, -4, 0.8, "#ffd9a8"); }],
    [19, ["Kebabrulle", "Kebab roll"], function (H) { return '<g transform="rotate(8)">' + H.P("M-6.6,2 L-7.4,-25 Q0,-30 7.4,-25 L6.6,2 Q0,5 -6.6,2Z", "#e8cf9c") + H.P("M-7.4,-25 Q-6,-32 -2.4,-28.6 Q0,-34 3,-29 Q6.6,-31.6 7.4,-25 Q0,-21.6 -7.4,-25Z", "#8a5a32") + H.C(-3.4, -27.6, 1.7, "#c8202a") + H.C(3, -27.4, 1.6, "#5cae4e") + H.S("M-6,-27 Q0,-24 6,-27", "#fff", 1.1) + H.P("M-7.2,-15 L7.2,-15 L6.6,2 Q0,5 -6.6,2Z", "#d9dee6") + H.S("M-6.8,-10 L6.8,-7 M-6.6,-4 L6.4,-1", "#aab3bd", 0.9) + "</g>"; }],
    [20, ["Dartpil", "Dart"], function (H) { return '<g transform="translate(0 -6) rotate(-62)">' + H.S("M-14,0 H14", "#8b929c", 3.2) + H.S("M14,0 H24", "#d9dee6", 1.3) + H.P("M-14,0 L-25,-7 L-20,0 L-25,7Z", "#c8202a") + H.P("M-14,0 L-25,-3 L-25,3Z", W) + H.S("M-4,-1.6 V1.6 M0,-1.6 V1.6 M4,-1.6 V1.6", "#4a4e56", 1) + "</g>"; }],
    [21, ["Tomtebloss", "Sparkler"], function (H) { var h = H.S("M0,2 L2,-26", "#8b929c", 1.6), i, a, r; for (i = 0; i < 10; i++) { a = i * 0.628; r = i % 2 ? 13 : 9; h += H.S("M" + f2(2 + 3 * Math.cos(a)) + "," + f2(-28 + 3 * Math.sin(a)) + " L" + f2(2 + r * Math.cos(a)) + "," + f2(-28 + r * Math.sin(a)), i % 2 ? "#ffd36b" : "#fff1b0", 1.5); } return h + H.C(2, -28, 3.4, "#fff"); }],
    [22, ["Lussekatt", "Saffron bun"], function (H) { return H.S("M-7,-7 C-13,-8 -12,-17 -6,-16 C0,-15 1,-6 7,-5 C13,-4 14,-13 8,-14", "#a86a10", 7.4) + H.S("M-7,-7.8 C-13,-8.8 -12,-17.8 -6,-16.8 C0,-15.8 1,-6.8 7,-5.8 C13,-4.8 14,-13.8 8,-14.8", "#f0b02a", 5.6) + H.C(-6.6, -10.6, 1.9, "#4a1f2a") + H.C(8, -9.6, 1.9, "#4a1f2a"); }],
    [23, ["Kräfta", "Crayfish"], function (H) { var r = "#d8262f", d = "#a81822"; return '<g transform="translate(0 -2)">' + H.S("M-4,-22 C-10,-24 -12,-30 -8,-35 M4,-22 C10,-24 12,-30 8,-35", "#c8202a", 2.6) + H.P("M-8,-35 q-6,-4 -2,-9 q2,3 3,3 q0,-3 3,-4 q3,7 -4,10Z", r) + H.P("M8,-35 q6,-4 2,-9 q-2,3 -3,3 q0,-3 -3,-4 q-3,7 4,10Z", r) + H.S("M-4,-16 h-5 M-4,-12 h-5 M4,-16 h5 M4,-12 h5", d, 1.4) + H.P("M0,-27 C6,-27 6.6,-18 5,-10 L4,0 Q0,5 -4,0 L-5,-10 C-6.6,-18 -6,-27 0,-27Z", r) + H.S("M-4.6,-9 Q0,-6.6 4.6,-9 M-4.2,-5 Q0,-2.6 4.2,-5", d, 1.1) + H.C(-2.2, -23, 1, K) + H.C(2.2, -23, 1, K) + "</g>"; }],
    [24, ["Paraply", "Umbrella"], function (H) { return H.S("M0,8 V-52", "#6b4426", 2.4) + H.S("M0,8 q0,5 -4.6,4", "#6b4426", 2.4) + H.P("M-40,-44 C-36,-72 -18,-84 0,-84 C18,-84 36,-72 40,-44 Q32,-50 24,-44 Q16,-50 8,-44 Q0,-50 -8,-44 Q-16,-50 -24,-44 Q-32,-50 -40,-44Z", "#2f6fb8") + H.P("M0,-84 C-8,-74 -16,-60 -16,-47 Q-12,-47.6 -8,-44 Q0,-50 8,-44 Q12,-47.6 16,-47 C16,-60 8,-74 0,-84Z", "#f5c518") + H.S("M0,-84 V-88", "#6b4426", 2); }],
    [25, ["Vit käpp", "White cane"], function (H) { return H.S("M0,-6 L10,58", "#f7f6f1", 2.6) + H.S("M8,44 L9.6,54", "#d8262f", 2.6) + H.S("M-.6,-10 L.8,2", "#23262f", 4) + H.C(10, 58, 2, "#f7f6f1"); }]
  ];

  // hearing aid / cochlear implant, head space, drawn over the hair. x = the ear (viewer's right 70.4, left 29.6), sd = 1 or -1
  function aid(H, kind, x, sd, c) {
    var h = H.S("M" + f2(x + sd * 0.4) + ",41.6 C" + f2(x + sd * 4.6) + ",41 " + f2(x + sd * 5) + ",47 " + f2(x + sd * 3.4) + ",49.4", c, 2.6);
    if (kind === 2) return h + H.S("M" + f2(x + sd * 1.6) + ",41.4 C" + f2(x + sd * 3) + ",37 " + f2(x + sd) + ",34 " + f2(x - sd * 0.6) + ",32.6", "#2b2f36", 1) + H.C(f2(x - sd), 31.4, 3.6, H.shade(c, -0.15)) + H.C(f2(x - sd * 1.3), 31, 2.6, c) + H.C(f2(x - sd), 31.4, 0.9, "#dfe6ef");
    return h + H.S("M" + f2(x + sd * 0.4) + ",41.6 C" + f2(x - sd * 2) + ",43 " + f2(x - sd * 1.6) + ",46 " + f2(x - sd * 0.6) + ",47.6", "#dfe6ef", 0.9) + H.C(f2(x - sd * 0.6), 47.8, 1.4, "#dfe6ef");
  }
  // key ad: 1 right, 2 left, 3 both ears; 4, 5, 6 = the same with a cochlear implant. The avatar.js hook draws it in the circle and the figure
  function aids(H, ad, c) { var k = ad > 3 ? 2 : 1, n = (ad - 1) % 3 + 1; return (n & 1 ? aid(H, k, 70.4, 1, c) : "") + (n & 2 ? aid(H, k, 29.6, -1, c) : ""); }
  // the wheelchair in the circle: the back rest and the two push handles behind the shoulders
  function seatBust(H, c) { return H.S("M16,76 V70.4 H10.6 M84,76 V70.4 H89.4", "#2b2f36", 3.4) + H.cel(H.dR(15, 72.6, 70, 34, 7), H.shade(c, -0.12), { w: [1.4, 1], v: [0.7, 0.7] }) + H.S("M20,78 V100 M80,78 V100", H.shade(c, -0.35), 1); }

  /* ---------- TOPS: what the full figure needs for each new top. The format = TOPS in js/avatar-figure.js (200 x 214 box; the bust of the circle ends at y 115.7) ---------- */
  function fill(H, c, y) { return H.R(40, y, 120, 70, 0, c); }
  function dots(H, ys, c, x, r) { return ys.map(function (y) { return H.C(x || 100, y, r || 1.25, c); }).join(""); }
  function rib(H, c, y) { var s = "", x; if (!H.lite()) for (x = 74; x < 128; x += 4.4) s += "M" + f2(x) + "," + (y + 1) + " v5"; return H.R(40, y, 120, 14, 0, H.shade(c, -0.12)) + (s ? H.S(s, H.shade(c, -0.28), 0.9) : ""); }
  function at(t, q, k) { var a = t.at(q); return [f2(a.x + (k || 0)), f2(a.y)]; }
  // a skirt, the lower half of a coat or of a gown. y = where it ends, fl = how much wider it gets, o.open = a slit in front (a coat)
  function skirt(y, fl, o) {
    o = o || {};
    return function (H, c0, b) {
      var c = o.c || c0, h = b.hp + (b.hp > 26 ? 1.4 : 0.6), l = 100 - h, r = 100 + h, a = l - fl, z = r + fl, d = H.shade(c, lum(c) < 0.25 ? 0.16 : -0.18);
      var s = H.cel("M" + f2(l + 1) + ",116 C" + f2(l - 1.6) + ",126 " + f2(a) + "," + (y - 18) + " " + f2(a) + "," + y + " Q100," + (y + (o.flat ? 1.6 : 4.6)) + " " + f2(z) + "," + y + " C" + f2(z) + "," + (y - 18) + " " + f2(r + 1.6) + ",126 " + f2(r - 1) + ",116Z", c, { w: [1.5, 1.6], v: [0.5, 1] });
      if (!H.lite()) s += H.S("M" + f2(100 - h * 0.5) + ",128 L" + f2(100 - h * 0.56 - fl * 0.5) + "," + (y - 0.5) + " M" + f2(100 + h * 0.5) + ",128 L" + f2(100 + h * 0.56 + fl * 0.5) + "," + (y - 0.5) + (o.open ? "" : " M100,130 V" + (y + 1.6)), d, 1.1, ' opacity=".75"');
      if (o.open) s += H.S("M100,116 L100.6," + (y + 1), H.shade(c, -0.34), 1.5);
      return s + (o.more ? o.more(H, c, a, z) : "");
    };
  }
  var TOPS = {
    33: { hem: 131, cuff: 0.1, low: function (H, c) { var d = soft(H, c); return H.R(96.75, 114, 6.5, 24, 0, H.shade(c, 0.28)) + H.S("M96.5,114 V137", d, 1) + dots(H, [117.4, 125], d); } },
    34: { sw: 1.4, fat: 1, cuff: 1, low: function (H, c) { return rib(H, c, 120.6); }, arm: function (H, t, side, c) { var d = H.shade(c, -0.17); return H.S(t.line(0.1, 0.84), d, 3.4) + H.S(t.line(0.1, 0.84), H.shade(c, 0.06), 1.5) + H.S(t.line(0.1, 0.84), d, 0.9, ' stroke-dasharray="2.4 2.6"'); } },
    35: { hem: 130, cuff: 1, low: function (H, c) { var l = H.shade(c, 0.16); return H.P("M93.2,114 H106.8 L105.2,137 H94.8Z", W) + H.S("M93.2,114 L94.8,137 M106.8,114 L105.2,137", l, 3.75) + dots(H, [118.6, 126.4], "#f2d6a2", 106.4) + H.S("M72,127.4 H93.4 M106.6,127.4 H128", H.shade(c, -0.22), 1.1); } },
    36: { hem: 129, cuff: 0.2, low: function (H, c) { var d = H.shade(c, -0.2); return dots(H, [116.4, 123.4], d, 100, 1.1) + H.S("M86,115 q-2,7 -1,14 M114,115 q2,7 1,14", d, 0.9, ' opacity=".7"'); },
      arm: function (H, t, side, c) { var d = H.shade(c, -0.2), a = at(t, 0.04), b = at(t, 0.3), p = at(t, 0.05, side * 4.4), q = at(t, 0.3, side * 4); return H.P(t.cut(0, 0.38, 3.2, 0, 0, 1), d) + H.P(t.cut(0, 0.36, 2.4, -0.5, -0.5, 1), H.shade(c, 0.07)) + H.P(t.cut(0.35, 0.41, 0.7), d) + H.S("M" + a + " L" + b + " M" + p + " L" + q, d, 0.9, ' opacity=".7"'); } },
    37: { len: 0, low: function (H, c) { var g = H.shade(c, 0.62); return fill(H, c, 113) + (H.lite() ? "" : each([[80, 117], [88, 121.6], [96, 117.6], [104.6, 122], [112, 117.4], [119.6, 121.4], [84, 126], [100, 126.6], [115, 126]], function (q) { return H.P(H.star(q[0], q[1], 2, 0.45), g); })); }, legs: "svarta", shoe: "finsvart" },
    38: { len: 0.3, hem: 126, legs: { c: "#2a2433", w: [0.94, 0.84, 0.72] }, shoe: "finsvart", low: function (H, c) { return fill(H, c, 113); }, skirt: skirt(160, 10, { more: function (H, c) { return H.S("M76,117.6 Q100,121.6 124,117.6", H.shade(c, -0.26), 3.4); } }) },
    39: { sc: "#8a929c", fat: 1.6, cuff: "#747c86", hood: function (H) { return H.cel("M29,81 C26.6,67.6 39,63.4 50,63.4 C61,63.4 73.4,67.6 71,81Z", "#747c86", { w: [1.2, 1], v: [0.6, 0.6] }); },
      low: function (H, c, s) { var v = pick(s, H, c), d = H.shade(v, -0.3); return fill(H, v, 115) + H.S("M68,119.6 Q100,123.4 132,119.6", d, 1.6) + H.S("M100,98 V128", "#c9ced6", 1.4) + H.R(40, 126.2, 120, 9, 0, "#747c86"); } },
    40: { hem: 141, sw: 3, fat: 3, legs: "svarta", shoe: "kanga", cuff: 0.3, hood: function (H, c) { return H.cel("M25,84 C20,62 37,57.6 50,57.6 C63,57.6 80,62 75,84Z", c, { w: [1.2, 1], v: [0.6, 0.6] }) + H.S("M27.6,82.6 C24,65 38,60.6 50,60.6 C62,60.6 76,65 72.4,82.6", FUR, 6) + H.S("M27.6,82.6 C24,65 38,60.6 50,60.6 C62,60.6 76,65 72.4,82.6", H.shade(FUR, 0.34), 2, ' stroke-dasharray=".8 1.8"'); },
      collar: function (H) { var d = "M30.6,77 C35.4,86.4 43,88 50,88 C57,88 64.6,86.4 69.4,77"; return H.S(d, FUR, 6) + H.S(d, H.shade(FUR, 0.34), 2, ' stroke-dasharray=".8 1.8"'); },
      low: function (H, c) { var d = H.shade(c, -0.24); return fill(H, c, 107) + H.S("M100,100 V146", d, 3.6) + H.S("M100,100 V146", "#c9ced6", 1.1) + H.S("M68,108.6 H132", d, 1.2) + H.R(77, 117, 16, 15, 2, d) + H.R(107, 117, 16, 15, 2, d) + H.R(77, 116, 16, 4.6, 1.6, H.shade(c, -0.1)) + H.R(107, 116, 16, 4.6, 1.6, H.shade(c, -0.1)); } },
    41: { sw: 1.4, fat: 1, hem: 131, cuff: 0.3, shoe: "kanga", hood: function (H, c) { return H.cel("M31,80.6 C29,66.6 41,63.4 50,63.4 C59,63.4 71,66.6 69,80.6Z", H.shade(c, -0.3), { w: [1, 0.8], v: [0.6, 0.6] }); }, low: function (H, c) { return H.S("M100,113 V136", "#15393a", 2.1) + H.S("M72,129 H128", H.shade(c, -0.3), 1); },
      arm: function (H, t, side, c) { var y = lum(c) > 0.5 ? "#22304a" : "#f5a623"; return H.P(t.cut(0, 0.3, 0.1, 0, 0, 1), y) + H.P(t.cut(0.29, 0.315, 0.1), H.shade(c, -0.3)); } },
    42: { sw: 2.2, fat: 1.6, cuff: "#8a5f3c", collar: function (H, c) { return H.cel("M40,70 C45,73.6 55,73.6 60,70 L61.6,78.4 C55.6,83 44.4,83 38.4,78.4Z", c, { w: [1, 0.8], v: [0.6, 0.6] }) + H.S("M50,72.6 V82", "#6a452a", 1.4); }, low: function (H, c) { return H.S("M100,106 V124", "#6a452a", 1.9) + H.R(40, 123.4, 120, 12, 0, "#8a5f3c"); },
      arm: function (H, t, side, c) { if (H.lite()) return ""; var d = H.shade(c, -0.14), s = ""; [0.14, 0.3, 0.46, 0.62, 0.78].forEach(function (q, i) { var a = at(t, q, i % 2 ? 2.4 : -3.6); s += "M" + a + "q1.6,-1.8 3.2,0"; }); return H.S(s, d, 1.1); } },
    43: { sw: 1.6, fat: 1, hem: 126, legs: "svarta", shoe: "finbrun", low: function (H, c) { return fill(H, c, 114); }, skirt: skirt(158, 4, { flat: 1, open: 1, more: function (H, c) { var d = H.shade(c, -0.45); return dots(H, [119.6, 128.6], d, 93.4, 1.7) + dots(H, [119.6, 128.6], d, 107, 1.7) + H.S("M79,130 l8.4,-1.6 M121,130 l-8.4,-1.6", H.shade(c, -0.3), 1.6); } }) },
    44: { sc: "#1b1b1f", hem: 128, legs: "svarta", shoe: "svart", low: function (H) { return fill(H, "#3f6a9a", 114) + H.C(83.4, 120.4, 3.7, "#d9578f") + H.C(83.4, 120.4, 1.5, "#fff") + H.R(110.6, 115.6, 8.4, 8.4, 1.4, "#1fa45c", ' transform="rotate(8 115 120)"') + H.C(114.8, 119.8, 2, "#f5c518") + H.S("M100,111 V128", "#2c4d73", 1.6) + dots(H, [116, 123], "#d6a93a", 102.8) + H.S("M72,126.4 H128", "#e8a14a", 0.8, ' stroke-dasharray="1.6 1.2"'); },
      arm: function (H, t) { return H.P(t.cut(0, 0.07, 0.2, 0, 0, 1), "#6f95bd"); } },
    45: { sw: 2.2, fat: 1.6, hem: 130, shoe: "vit", legs: { c: "#ff3d81", w: [1.16, 1.1, 1.0], bands: [[0.5, 0.56, "#ffe25a", 0.3], [0.56, 0.61, "#2de1ff", 0.3], [0.88, 1, "#2b3cc4", 0.4]] }, bands: [[0.3, 0.36, "#ffe25a"], [0.88, 1, "#2b3cc4"]], low: function (H) { return fill(H, "#ff3d81", 117) + H.R(40, 120.6, 120, 5, 0, "#ffe25a") + H.R(96.4, 119.8, 7.2, 6.6, 1.4, "#2b3cc4") + H.S("M100,126 V134", W, 1.6); },
      collar: function (H) { return H.cel("M40,69.6 C45,73 55,73 60,69.6 L61.2,77.6 C55.6,82 44.4,82 38.8,77.6Z", "#2b3cc4", { w: [1, 0.8], v: [0.6, 0.6] }); }, arm: function (H, t) { return H.P(t.cut(0, 0.3, 0.1, 0, 0, 1), "#2b3cc4"); } },
    46: { sc: CREAM, sw: 1.6, fat: 1, shoe: "vit", legs: "jeans", low: function (H, c) { var d = H.shade(c, -0.35); return H.S("M100,111 V123", d, 1.4) + dots(H, [114.4, 120], CREAM, 103, 1.2) + H.R(40, 122.4, 120, 12, 0, d) + H.R(40, 124.8, 120, 2.2, 0, CREAM); }, arm: function (H, t, side, c) { var d = H.shade(c, -0.35); return H.P(t.cut(0.86, 1, 0.3), d) + H.P(t.cut(0.91, 0.95, 0.35), CREAM); } },
    47: { hem: 126, sw: 2, shoe: "vit", legs: { c: "#efe9d8", w: [0.9, 0.84, 0.74] }, low: function (H) { return fill(H, "#fbf8ef", 114); }, skirt: skirt(183, 9, { c: "#fbf8ef", more: function (H) { return H.P("M76,104.6 H124 V111 H76Z", "#c8202a") + H.P("M108,110 l5,0 l3.4,34 l-6,2 l-3.6,-3.2Z", "#c8202a") + H.P("M102.6,110 l5.4,0 l-1,25 l-4.6,1.6Z", "#a81822"); } }) },
    48: { len: 0.46, low: function (H, c) { return H.S("M100,112 V134", H.shade(c, -0.3), 1.2) + (H.lite() ? "" : each([[82, 121], [110, 125], [121, 116]], function (q, i) { return flower(H, q[0], q[1], 2.1, ["#ffd36b", "#ff8f6b", "#fff"][i]); })); }, arm: function (H, t, side) { if (H.lite()) return ""; var a = at(t, 0.2, side), b = at(t, 0.36, -side * 2); return flower(H, a[0], a[1], 2, "#ffd36b") + flower(H, b[0], b[1], 1.7, "#fff"); } }
  };
  function flower(H, x, y, r, c) { var h = "", a; for (a = 0; a < 5; a++) h += H.C(f2(x + r * 1.25 * Math.cos(a * 1.257)), f2(y + r * 1.25 * Math.sin(a * 1.257)), r, c); return h + H.C(x, y, f2(r * 0.62), "#c8202a"); }

  /* ---------- trousers (key bt) and shoes (key so). 0 = "goes with the top" (js/avatar-figure.js picks), then these. Same formats as LEG and SHOE there ---------- */
  var F = PN.figure || {}, LEG = F.LEG || {}, SH = F.SHOE || {};
  var LEGS = [
    [["Jeans", "Jeans"], LEG.jeans], [["Svarta jeans", "Black jeans"], LEG.svarta], [["Chinos", "Chinos"], LEG.sand], [["Arbetsbyxor", "Work trousers"], LEG.arb],
    [["Mjukisbyxor", "Sweatpants"], { c: "#8b929c", w: [1.14, 1.1, 1], bands: [[0.9, 1, "#747b85", -1.6]] }], [["Täckbyxor", "Ski trousers"], { c: "#c8202a", w: [1.24, 1.2, 1.12], bands: [[0.48, 0.52, "#96151d"], [0.92, 1, "#23262f"]] }],
    [["Kjol och strumpbyxor", "Skirt and tights"], { c: "#2a2433", w: [0.94, 0.84, 0.72], skirt: skirt(151, 7, { c: "#7a2f45" }) }], [["Shorts", "Shorts"], { c: "#c9b28a", w: [1.14, 1.12, 1.06], len: 0.44 }]
  ];
  var SHOES = [
    [["Vita sneakers", "White trainers"], SH.vit], [["Mörka sneakers", "Dark trainers"], SH.mork], [["Kängor", "Winter boots"], SH.kanga], [["Svarta kängor", "Black boots"], SH.svart], [["Finskor", "Dress shoes"], SH.finbrun],
    [["Träskor", "Clogs"], ["Clogs", 1, function (H) { return H.P("M-8.6,0 C-8.6,-1.6 -6,-1.6 -5,0 L-3,2 L15,2 C15.4,5 14.6,6.6 12,6.8 L7.6,6.8 L6,9.2 L1.4,9.2 L0,6.8 L-2.6,6.8 L-3,9.2 L-8.6,9.2Z", "#d6a564") + H.P("M-2.6,-4 C5,-7.4 12.4,-4 15,2.6 L-3.4,2.6Z", "#c8202a") + H.S("M-3,1.4 L14.4,1.2", "#f5c518", 1.5, ' stroke-dasharray="1.6 1.6"'); }]], [["Gummistövlar", "Rubber boots"], SH.gummi]
  ];

  /* ---------- the wheelchair (key st, colour sl): back(H, colour) behind the person, front(H) before the feet. Always free, an active pose, nobody pushes ---------- */
  function wheel(H, x, sd) {
    var m = x - sd * 1.2, a = f2(m - 7.4), b = f2(m + 7.4);
    return '<ellipse cx="' + m + '" cy="160" rx="9.2" ry="28.4" fill="none" stroke="#15171c" stroke-width="4"/>' + H.S("M" + m + ",133 V187 M" + a + ",150 L" + b + ",170 M" + b + ",150 L" + a + ",170", "#aab3bd", 1.3) + H.E(m, 160, 2.6, 5, "#d9dee6") + '<ellipse cx="' + f2(x + sd * 2.6) + '" cy="160" rx="8.4" ry="25" fill="none" stroke="#c9ced6" stroke-width="1.8"/>';
  }
  var SEAT = {
    name: ["Rullstol", "Wheelchair"],
    back: function (H, c) { return H.R(69, 88, 62, 44, 8, H.shade(c, -0.25)) + H.R(72, 91, 56, 40, 6, c) + H.S("M71,96 H62.6 M129,96 H137.4", "#2b2f36", 4) + wheel(H, 61, -1) + wheel(H, 139, 1) + H.R(69, 127, 62, 9, 3.4, "#23262f"); },
    front: function (H) { return H.S("M84,168 V180 M116,168 V180", "#8b929c", 3) + H.R(74, 183, 22, 4.4, 2, "#23262f") + H.R(104, 183, 22, 4.4, 2, "#23262f"); }
  };

  /* ---------- the new parts of the editor: [tab, key, [sv, en], names, mode]. js/avatar-rooms.js puts them in the rooms Kläder and Extra ---------- */
  var AUTO = ["Matchar tröjan", "Goes with the top"];
  function tabs(A) {
    var B = PN.figure ? PN.figure.BODY.map(function (b) { return b.n; }) : [];
    return [["legs", "bt", ["Byxor", "Trousers"], [AUTO].concat(LEGS.map(function (x) { return x[0]; }))], ["feet", "so", ["Skor", "Shoes"], [AUTO].concat(SHOES.map(function (x) { return x[0]; }))], ["body", "bo", ["Kropp", "Body"], B],
      ["aid", "ad", ["Hörapparat", "Hearing aid"], [["Ingen", "None"], ["Höger öra", "Right ear"], ["Vänster öra", "Left ear"], ["Båda öronen", "Both ears"], ["CI, höger öra", "Cochlear implant, right"], ["CI, vänster öra", "Cochlear implant, left"], ["CI, båda öronen", "Cochlear implant, both"]]],
      ["aidc", "al", ["Hörapparatens färg", "Hearing aid colour"], A.NAMES.uc, "sw"], ["seat", "st", ["Rullstol", "Wheelchair"], [["Ingen", "None"], ["Rullstol", "Wheelchair"]]], ["seatc", "sl", ["Rullstolens färg", "Wheelchair colour"], A.NAMES.uc, "sw"]];
  }
  /* ---------- into the lists of js/avatar.js. MAX holds the new keys, so the drawing and clean() know them ---------- */
  var KEYS = { bo: 4, bt: LEGS.length, so: SHOES.length, st: 1, sl: 19, ad: 6, al: 19, bc: 22 };
  function put(A, k, i, n, d) { d.name = n; if (A.addPart(k, i, d)) return true; if (window.console) console.warn("parts3: slot taken " + k + ":" + i); return false; }
  function ready() {
    var A = window.AVATAR, ok = true; if (!A || !A.addPart) return false;
    var all = [["up", UP, function (p) { return { svg: p[2], main: { 39: "#8a929c", 44: "#1b1b1f", 45: "#ff3d81", 47: "#fbf8ef" }[p[0]] }; }], ["hw", HW, function (p) { return { svg: p[3], clip: p[2].clip, hide: p[2].hide }; }]];
    [["hr", HR], ["ey", EY], ["br", BR], ["mt", MT], ["fm", FM], ["hi", HI]].forEach(function (x) { all.push([x[0], x[1], function (p) { return { svg: p[2] }; }]); });
    all.forEach(function (x) { x[1].forEach(function (p) { ok = put(A, x[0], p[0], p[1], x[2](p)) && ok; }); });
    Object.keys(KEYS).forEach(function (k) { A.MAX[k] = KEYS[k]; });
    tabs(A).forEach(function (t) { A.NAMES[t[1]] = t[3]; A.TABS.push([t[0] + "-" + t[1], t[2][0], t[2][1], [[t[1], t[2][0], t[2][1]].concat(t[4] || [])]]); });
    return ok;
  }
  PN.parts3 = { UP: UP, HW: HW, HR: HR, EY: EY, BR: BR, MT: MT, FM: FM, HI: HI, TOPS: TOPS, LEGS: LEGS.map(function (x) { return x[1]; }), SHOES: SHOES.map(function (x) { return x[1]; }), NAMES: { bt: LEGS.map(function (x) { return x[0]; }), so: SHOES.map(function (x) { return x[0]; }) },
    SEAT: SEAT, KEYS: KEYS, aids: aids, seatBust: seatBust, ok: false };
  PN.parts3.ok = ready();
})();
