/* PintsNow — ÖL! BUTTON DRESS (lane seasons, owner 15 Nov 2026, I-117: "Snow on the beer button looks nice. New Year's
   little hat, midsummer, Valborg, autumn: I think it looks great." / "Maybe we can change the colour of the beer button as
   well." / "In Christmas we have glögg instead of beer."). window.PNDress. Styles: docs/season.css.
   - One hat that SITS ON the ÖL! button like on a head (I-134, lane btndress 19 Nov: centred, the brim follows the circle
     with a little overlap on the rim and a soft shadow under it; the tip flops / tilts away from Annat, .ss-flip when Annat
     is up-right): Santa hat (Christmas), party hat (New Year), flower crown (Midsummer), student cap (Valborg), leaves +
     acorn (October). It never takes a tap (pointer-events: none), never covers the label, the
     timer, "Ångra" or Annat. It goes down with the pressed button and the hat hops once after the tap. Reduced motion: no
     hop. Check: tests/e2e/btndress-pw.js (pixel mask).
   - Snow (I-144, owner 21 Nov "the snow on the button looks bad", also after the I-134 white hair; default B4 from the
     d-beerlook pictures, lane olbtn 24 Nov): on a snow day the button gets ONE look per day, the same all day
     (PNSeason snowlook, seeded by the Stockholm date): clean (B1) / a thin frost rim (B2) / a small knit beanie, navy with an
     amber band, with 4 flakes (B3) / frost + beanie. On a season-hat day the hat stays and only the flakes are added (on
     the hat and on the rim). The white hair is gone: it read as a snow mass, not as hair. The frost and the rim flakes are
     for the button at rest; the wait and "Ångra" hide them (the hat, the beanie and its flakes stay, OWNER-INPUTS A37).
   - The button colour per season (body.ss-c-<season>): Christmas, New Year, Valborg, Midsummer, Autumn. Normal days keep
     today's amber. The wait (pint glass + timer) and "Ångra" keep their own look (the colour is for the button at rest).
   - Christmas 1 - 26 Dec: the button says ÖL! with a GLÖGG sub-line (T-19, O-4; it said GLÖGG before). It is still ONE drink, exactly
     as before: only the look changes (no new drink type, no new RPC).
   - Map decorations are allowed in store builds; so is the dress (no drinking celebration in it).
   - Kill switch: PNSeason.off() (?seasons=0 / PN.CFG.seasons === false). */
(function () {
  "use strict";
  var W = window, D = W.document;
  var el = null, cur = "", curS = "", curC = "", curG = null, hopT = 0;
  // I-134 (owner 19 Nov: "I want it to feel like they're actually sitting on the button, like the button is a head").
  // Every piece is drawn in BUTTON UNITS: the ÖL! circle has
  // its centre at (0, 0) and radius 50, so a brim is simply an arc of that circle. The piece box (CSS .ss-p) maps the
  // viewBox onto the button with --x0 / --y0 / --w / --h (units), so it scales with the button (106 px at 390, 96 at 360).
  // Safe zones (measured at 390 and 360 px): Annat's 50 px circle is centred near (-61, -75) r 24-26 (or mirrored);
  // the label starts at y = -21 (the dots of Ö), x = +-36. A band ends above y = -24 there.
  // I-199 (owner 2 Jan 2027: "I would want to see more time put into, like, the Christmas hat"): the hats in PIC are PICTURES of real 3D
  // things (Blender, scripts/art/: cloth that falls, fur, one light from the upper left; the ball of the button hides their back and takes
  // their shadow). season/art/<name>.webp, 3x, cut to what is drawn; its BOX line comes from scripts/art/pack.py. Loaded only on its days.
  // A picture that does not load = the button without a hat (and the holiday badge of js/after.js comes back).
  var PIC = { santa: 1, star: 1, goat: 1, beanie: 1, semla: 1, hearts: 1, party: 1, easter: 1, lion: 1, crown: 1, cap: 1, leaves: 1 };
  // when it snows and the look of the day has flakes: the same hat with snow on it (season/art/<name>-snow.webp, same place)
  var SNOWY = { santa: 1 };
  function pic(k) { return '<img class="ss-g" src="./season/art/' + k + '.webp" alt="" draggable="false">'; }
  var BOX = { santa: [-39.3, -77.6, 107.9, 69.1], party: [-33.9, -120.8, 77.0, 98.8], cap: [-39.3, -67.7, 82.0, 46.8], leaves: [-46.9, -67.2, 93.8, 47.0],
    crown: [-42.1, -63.3, 85.6, 41.8], star: [-43.7, -119.8, 87.1, 99.0], goat: [-58.0, -110.3, 115.8, 90.2], lion: [-43.5, -114.9, 87.1, 93.8], pouch: [-62, -112, 124, 90], semla: [-41.9, -83.8, 85.2, 62.9], hearts: [-40.0, -95.4, 80.1, 66.1], beanie: [-40.6, -101.9, 86.9, 81.6], frost: [-62, -62, 124, 124], fl: [-62, -130, 124, 112], easter: [-44.0, -101.2, 103.9, 81.0] };
  // a point on the circle of radius r, a degrees from the top (clockwise): [x, y]
  function pt(r, a) { var t = a * Math.PI / 180; return [+(r * Math.sin(t)).toFixed(1), +(-r * Math.cos(t)).toFixed(1)]; }
  // an arc of radius r from -a to +a over the top (left to right)
  function arc(r, a) { var p = pt(r, -a), q = pt(r, a); return "M" + p[0] + " " + p[1] + "A" + r + " " + r + " 0 0 1 " + q[0] + " " + q[1]; }
  // the soft shadow a brim throws on the button (blurred dark arc just under it)
  var BLUR = '<filter id="ss-bl" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="1.8"/></filter>';
  function shade(r, a, w) { return '<path class="ss-sh" d="' + arc(r, a) + '" stroke="#000" stroke-opacity=".34" stroke-width="' + w + '" fill="none" stroke-linecap="round" filter="url(#ss-bl)"/>'; }
  // I-144 snow pieces (port of the d-beerlook B2/B3 pictures). Colours are tokens (docs/season.css --ss-ice-*, --ss-knit-*).
  // B2 frost rim: a thin ice ring round the edge, a soft frost crust with a jagged inner edge on the top of the rim
  // (|angle| <= 62 deg, so it ends above the label at y = -24), and 2 small glints. Still: it never moves.
  function frostSvg() {
    var o = "", i, pts = [], d, a, q;
    o += '<defs><linearGradient id="ss-ig" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--ss-ice-1)"/><stop offset=".5" style="stop-color:var(--ss-ice-2)"/><stop offset="1" style="stop-color:var(--ss-ice-3);stop-opacity:.15"/></linearGradient>' +
      '<filter id="ss-soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation=".45"/></filter><linearGradient id="ss-ic" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--ss-snow)"/><stop offset="1" style="stop-color:var(--ss-ice-2)"/></linearGradient></defs>';
    o += '<circle r="50.6" fill="none" style="stroke:url(#ss-ig)" stroke-width="3"/>';
    for (i = 0; i <= 31; i++) pts.push(pt(52, -62 + i * 4));
    d = "M" + pts.map(function (p) { return p.join(" "); }).join("L");
    for (i = 31; i >= 0; i--) { a = -62 + i * 4; q = pt(Math.abs(a) > 50 ? 50.5 : [49.2, 46.6, 48.6, 45.8, 47.9, 49][i % 6], a); d += "L" + q[0] + " " + q[1]; }
    o += '<path d="' + d + 'Z" style="fill:url(#ss-ic)" opacity=".82" filter="url(#ss-soft)"/>';
    [[pt(51.5, -46), 6], [pt(51.5, 34), 4.5]].forEach(function (g) { var x = g[0][0], y = g[0][1], k = g[1];
      o += '<path d="M' + x + " " + (y - k) + "Q" + x + " " + y + " " + (x + k) + " " + y + "Q" + x + " " + y + " " + x + " " + (y + k) + "Q" + x + " " + y + " " + (x - k) + " " + y + "Q" + x + " " + y + " " + x + " " + (y - k) + 'Z" style="fill:var(--ss-snow)"/>'; });
    return '<svg viewBox="' + BOX.frost.join(" ") + '" aria-hidden="true"><g class="ss-g">' + o + "</g></svg>";
  }
  // B3 knit beanie: navy dome with rib lines and an amber band, a cream pompom, a ribbed brim that follows the circle
  function beanieSvg() {
    var b = "", x, i, q;
    b += '<defs>' + BLUR + '<linearGradient id="ss-kn" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--ss-knit-1)"/><stop offset="1" style="stop-color:var(--ss-knit-2)"/></linearGradient>' +
      '<radialGradient id="ss-pm" cx=".38" cy=".32" r=".8"><stop offset="0" style="stop-color:var(--ss-pom-1)"/><stop offset="1" style="stop-color:var(--ss-pom-2)"/></radialGradient>' +
      '<clipPath id="ss-dc"><path d="M-34 -42C-35 -76 -17 -92 0 -92C17 -92 35 -76 34 -42Z"/></clipPath></defs>' + shade(45.5, 41, 6);
    b += '<g class="ss-g"><g transform="rotate(5 0 -50)"><path d="M-34 -42C-35 -76 -17 -92 0 -92C17 -92 35 -76 34 -42Z" style="fill:url(#ss-kn)"/>';
    b += '<g clip-path="url(#ss-dc)"><path d="M-40 -66H40v7H-40Z" style="fill:var(--ss-knit-band)"/>';
    for (x = -30; x <= 30; x += 6) b += '<path d="M' + x + ' -94V-40" style="stroke:var(--ss-knit-rib)" stroke-width="1" opacity=".55"/>';
    b += '</g><g transform="translate(0 -96)">';
    for (i = 0; i < 10; i++) { q = pt(8, i * 36); b += '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="3.6" style="fill:url(#ss-pm)"/>'; }
    b += '<circle r="8.5" style="fill:url(#ss-pm)"/></g></g>';
    // the brim is not tilted: it hugs the circle and stays centred on the head (only the dome and the pompom lean a little)
    b += '<path class="ss-brim" d="' + arc(51, 41) + '" fill="none" style="stroke:var(--ss-knit-1)" stroke-width="13" stroke-linecap="round"/>';
    b += '<path d="' + arc(51, 39) + '" fill="none" style="stroke:var(--ss-knit-rib)" stroke-width="11" stroke-dasharray="1.4 2.6"/></g>';
    return '<svg viewBox="' + BOX.beanie.join(" ") + '" aria-hidden="true">' + b + "</svg>";
  }
  // a small six-armed snowflake (s = size in button units), white on a thin dark edge so it shows on light hats too
  function flake(x, y, k, rot) {
    var arms = '<path d="M0-5V5M-4.3-2.5 4.3 2.5M-4.3 2.5 4.3-2.5"/><path d="M-1.4-3.6 0-2.4 1.4-3.6M-1.4 3.6 0 2.4 1.4 3.6" stroke-width="1.1"/>';
    return '<g transform="translate(' + x + " " + y + ") rotate(" + (rot || 0) + ") scale(" + k / 10 + ')" stroke-linecap="round" fill="none">' +
      '<g style="stroke:var(--ss-flake-edge)" stroke-width="3">' + arms.replace(' stroke-width="1.1"', ' stroke-width="2.4"') + "</g>" +
      '<g style="stroke:var(--ss-snow)" stroke-width="1.6">' + arms + "</g></g>";
  }
  // where 2 flakes settle on each hat (button units, the hat's own drawing; they flip with the hat). Never on the label,
  // Annat: all above y = -44 and inside |x| < 27.
  var FLAKES = { beanie: [[-14, -80, 10, 12], [15, -72, 8, -10]], santa: [[-16, -74, 11, 10], [10, -92, 8.5, -8]],
    party: [[-5, -68, 8, 15], [6, -93, 6.5, -10]], cap: [[-26, -46, 7, 12], [26, -46, 7, -12]],
    crown: [[-20, -58, 7, 10], [26, -55, 7, -14]], leaves: [[-13, -59, 8, 12], [14, -64, 7, -10]],
    star: [[-25, -62, 7, 12], [25, -60, 7, -10]], goat: [[-14, -60, 7, 12], [14, -62, 7, -10]], lion: [[-26, -50, 7, 12], [26, -50, 7, -10]], pouch: [[-16, -82, 7, 12], [18, -52, 7, -10]], semla: [[-25, -60, 7, 12], [25, -62, 7, -10]], hearts: [[-16, -54, 6, 12], [16, -54, 6, -10]] };
  function flakesSvg(kind, rim) {
    var o = "";
    if (rim) o = flake(46, -27, 8, 20) + flake(-46, -26, 8, -15);   // on the rim, outside the label box
    else (FLAKES[kind] || []).forEach(function (f) { o += flake(f[0], f[1], f[2], f[3]); });
    return '<svg viewBox="' + BOX.fl.join(" ") + '" aria-hidden="true"><g class="ss-g">' + o + "</g></svg>";
  }
  /* ---------- the feasts of January and February (1 Jan 2027, ops R3-seasons.md): a hat = ONE clear thing of that feast, never a flag, a
     cross or a letter ---------- */
  function wrap(box, defs, sh, body) { return '<svg viewBox="' + BOX[box].join(" ") + '" aria-hidden="true"><defs>' + BLUR + defs + "</defs>" + sh + '<g class="ss-g">' + body + "</g></svg>"; }
  function grad(id, c, v) { return '<linearGradient id="' + id + '" x1="0" y1="0" x2="' + (v ? 0 : 1) + '" y2="1">' + c.map(function (x, i) { return '<stop offset="' + (i / (c.length - 1)).toFixed(2) + '" stop-color="' + x + '"/>'; }).join("") + "</linearGradient>"; }
  function P(d, fill, more) { return '<path d="' + d + '" fill="' + fill + '"' + (more ? " " + more : "") + "/>"; }
  function ln(d, c, w, more) { return '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round"' + (more ? " " + more : "") + "/>"; }
  function dot(x, y, r, c) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/>'; }
  function two(f) { return f(-1) + f(1); }   // the same piece left and right
  // folded paper: n rays round (x, y), each cut in a light and a dark half. R = tip, r = valley, rot = degrees from the top
  function rays(n, x, y, R, r, rot, a, b) {
    var o = "", i, q = function (k, t) { t = t * Math.PI / 180; return (x + k * Math.sin(t)).toFixed(1) + " " + (y - k * Math.cos(t)).toFixed(1); };
    for (i = 0; i < n; i++) { var t = rot + i * 360 / n; o += P("M" + x + " " + y + "L" + q(r, t - 180 / n) + "L" + q(R, t) + "Z", a) + P("M" + x + " " + y + "L" + q(R, t) + "L" + q(r, t + 180 / n) + "Z", b); }
    return o;
  }
  // the star of the star singers (Epiphany, Orthodox Christmas): the button is a green Christmas ball with a gold cap, the star stands on it
  function starSvg() {
    var tips = "", ribs = "", i, t, y = -90; for (i = 0; i < 8; i++) { t = i * Math.PI / 4; var R = i % 2 ? 22.5 : 30; tips += dot((R * Math.sin(t)).toFixed(1), (y - R * Math.cos(t)).toFixed(1), i % 2 ? 2.2 : 2.7, i % 2 ? "#3fb35c" : "#ffffff"); }
    for (i = -2; i <= 2; i++) ribs += ln("M" + i * 5.4 + " -46.5L" + i * 4.3 + " -56.5", i < 1 ? "#fff6cf" : "#a8741a", 1.5, 'opacity=".8"');
    return wrap("star", grad("ss-stc", ["#b97c14", "#ffe9a0", "#e0a52e", "#8a5a0c"]) + '<radialGradient id="ss-stg"><stop offset=".3" stop-color="#ffd66e" stop-opacity=".55"/><stop offset="1" stop-color="#ffd66e" stop-opacity="0"/></radialGradient>', shade(46, 27, 6),
      two(function (k) { return ln("M0 -58C" + k * 10 + " -57 " + k * 18 + " -52 " + k * 27 + " -41", k < 0 ? "#d8202c" : "#2f9a4c", 6) + ln("M" + k * 4 + " -59C" + k * 11 + " -57.4 " + k * 18 + " -53 " + k * 26 + " -43.5", k < 0 ? "#ff9a8f" : "#7fdc98", 1.3); }) +
      ln("M0 -54V-70", "#8a5a2b", 5) + ln("M-1.2 -58V-66", "#d9a05a", 1.3) + P("M-15 -45.5L-11.5 -58C-4 -60.6 4 -60.6 11.5 -58L15 -45.5C5 -48.6 -5 -48.6 -15 -45.5Z", "url(#ss-stc)", 'class="ss-brim" stroke="#7a4a08" stroke-width="1" stroke-linejoin="round"') + ribs +
      '<circle cx="0" cy="' + y + '" r="36" fill="url(#ss-stg)"/><g class="ss-turn"><g stroke="#5a2c00" stroke-width="1.7" stroke-linejoin="round">' + rays(4, 0, y, 22, 12, 45, "#ff6a55", "#b81f2b") + rays(4, 0, y, 30, 11.5, 0, "#ffdd6a", "#e0941a") + "</g>" +
      rays(4, 0, y, 22, 12, 45, "#ff6a55", "#b81f2b") + rays(4, 0, y, 30, 11.5, 0, "#ffdd6a", "#e0941a") + tips + '<circle cx="0" cy="' + y + '" r="10.4" fill="#1f6b3f" stroke="#e0262f" stroke-width="2.6"/>' + rays(8, 0, y, 8.2, 3.3, 0, "#fff8dc", "#ffe9a8") + "</g>");
  }
  // the straw goat (Tjugondag Knut): two big horns with red bands, straw ears, a tuft, a straw rope round the head
  function goatSvg() {
    var horn = "M-21 -47C-37 -62 -41 -88 -24 -104C-14 -113 -2 -110 -1 -101C0 -94 -8 -91 -11 -95C-9 -99 -14 -101 -18 -95C-26 -84 -21 -64 -8 -50Z", o = "", i, a;
    o += two(function (k) { return '<g transform="scale(' + -k * 0.8 + ' 1)">' + P("M-34 -44C-44 -51 -53 -51 -57 -45C-52 -38 -44 -35 -35 -37Z", "url(#ss-gs)", 'stroke="#8a5a14" stroke-width="1"') + ln("M-38 -42C-44 -45 -49 -46 -53 -45", "#b98a2e", 1) + P(horn, "url(#ss-gs)", 'stroke="#8a5a14" stroke-width="1.1" stroke-linejoin="round"') +
      '<g clip-path="url(#ss-gc)">' + ln("M-25 -50C-36 -66 -36 -88 -21 -102", "#b98a2e", 0.9) + ln("M-19 -49C-31 -66 -31 -88 -17 -100", "#fff2b8", 1.1) +
      [["M-34 -58L-12 -62"], ["M-40 -75L-20 -74"], ["M-36 -96L-18 -85"]].map(function (b) { return ln(b[0], "#c8202c", 5, 'stroke-linecap="butt"') + ln(b[0], "#ff8a8a", 1.2); }).join("") + "</g></g>"; });
    for (i = 0; i < 9; i++) { a = (i - 4) * 11 * Math.PI / 180; var L = 24 - Math.abs(i - 4) * 2.4; o += ln("M" + ((i - 4) * 1.5).toFixed(1) + " -50L" + (Math.sin(a) * L + (i - 4) * 1.2).toFixed(1) + " " + (-50 - Math.cos(a) * L).toFixed(1), i % 2 ? "#f6dc92" : "#dba63f", 2.2); }
    o += '<path class="ss-brim" d="' + arc(52, 35) + '" stroke="url(#ss-gr)" stroke-width="9" fill="none" stroke-linecap="round"/>' + ln(arc(52, 34), "#8a5a14", 7.5, 'stroke-linecap="butt" stroke-dasharray="1.1 4.4" opacity=".75"') + ln(arc(55.4, 33), "#fff2b8", 1.2);
    o += P("M0 -52L-9 -57.5V-46.5ZM0 -52L9 -57.5V-46.5Z", "#d8202c", 'stroke="#8f1119" stroke-width=".8" stroke-linejoin="round"') + dot(0, -52, 2.8, "#ff6a55");
    return wrap("goat", grad("ss-gs", ["#fbe7a8", "#e6b84e", "#a8731f"]) + grad("ss-gr", ["#e6b84e", "#f6dc92", "#c98a2c"]) + '<clipPath id="ss-gc"><path d="' + horn + '"/></clipPath>', shade(45.5, 34, 6), o);
  }
  // the dancing lion (Lunar New Year): the whole button is its head: fur, big eyes, a horn, a mirror on the forehead
  function lionSvg() {
    var fur = "", i, q; for (i = -5; i <= 5; i++) { q = pt(52.5, i * 8.6); fur += dot(q[0], q[1], 6.6, i % 2 ? "#ffffff" : "#ffe7bd"); }
    return wrap("lion", grad("ss-li", ["#ff7a4d", "#d3231a", "#8a0d08"], 1) + grad("ss-lh", ["#fff0a8", "#ffb92e"], 1), shade(45.5, 44, 6),
      two(function (k) { return '<g class="ss-ear"><g transform="rotate(' + k * 20 + " " + k * 22.5 + ' -77)"><ellipse cx="' + k * 22.5 + '" cy="-81.5" rx="6" ry="9.4" fill="#d3231a" stroke="#7a0c07" stroke-width="1"/><ellipse cx="' + k * 22.5 + '" cy="-80.5" rx="3" ry="5.6" fill="#ffd9c2"/></g></g>'; }) +
      P("M-31 -43C-34 -74 -19 -95 0 -97C19 -95 34 -74 31 -43Z", "url(#ss-li)", 'stroke="#7a0c07" stroke-width="1.1"') + ln("M-24 -74C-18 -88 -9 -92 -3 -93", "#ffb39a", 2.4, 'opacity=".7"') +
      P("M-6 -93C-5 -106 -2 -113 0 -117C2 -113 5 -106 6 -93Z", "url(#ss-lh)", 'stroke="#a86a00" stroke-width=".9"') + dot(0, -117, 4, "#ffffff") + dot(0, -117, 2.4, "#ff6a55") +
      two(function (k) { return dot(k * 14.5, -94, 4.4, k < 0 ? "#3fb59a" : "#ffc93c") + ln("M" + k * 5 + " -70C" + k * 9 + " -77 " + k * 20 + " -77 " + k * 25 + " -67", "#ffc93c", 3.4) + ln("M" + k * 6 + " -71.5C" + k * 10 + " -78 " + k * 19 + " -78.5 " + k * 24 + " -69.5", "#fff2b8", 1); }) +
      dot(0, -80, 5.4, "#ffc93c") + dot(0, -80, 3.6, "#dff2ff") + ln("M-1.6 -81.4L1 -78.8", "#ffffff", 1.1) +
      '<g class="ss-eyes">' + two(function (k) { return '<ellipse cx="' + k * 14.6 + '" cy="-62" rx="8.8" ry="8.4" fill="#ffffff" stroke="#7a0c07" stroke-width="1"/>' + dot(k * 13.6, -61, 4.9, "#1a1210") + dot(k * 13.6 - 1.6, -63, 1.7, "#ffffff"); }) + "</g>" +
      fur + '<path class="ss-brim" d="' + arc(50, 43) + '" stroke="#f2b632" stroke-width="3" fill="none" stroke-linecap="round" stroke-dasharray="1 5.4"/>');
  }
  // Seollal (Korea): the cloth pouch for the New Year money, in bright hanbok colours. No lion, no lanterns there
  function pouchSvg() {
    return wrap("pouch", grad("ss-po", ["#f0506a", "#c8263a", "#8a1226"], 1), shade(45.5, 26, 6),
      P("M-23 -72C-34 -60 -33 -46 -24 -43C-8 -48 8 -48 24 -43C33 -46 34 -60 23 -72Z", "url(#ss-po)", 'stroke="#6e0c1c" stroke-width="1.1" stroke-linejoin="round"') + P("M-29 -61C-10 -66 10 -66 29 -61L30.5 -54C10 -59 -10 -59 -30.5 -54Z", "#2f9a6a") + ln("M-28 -60.5C-10 -65.5 10 -65.5 28 -60.5", "#8fe0bd", 1) +
      P("M-23 -72C-27 -84 -21 -95 -14 -92C-10 -98 -4 -98 0 -93C4 -98 10 -98 14 -92C21 -95 27 -84 23 -72C8 -76 -8 -76 -23 -72Z", "#ff9ab0", 'stroke="#6e0c1c" stroke-width="1.1" stroke-linejoin="round"') + two(function (k) { return ln("M" + k * 8 + " -75L" + k * 10 + " -89", "#c8405c", 1.2); }) + ln("M0 -76V-91", "#c8405c", 1.2) +
      ln("M-23 -72C-8 -76.5 8 -76.5 23 -72", "#ffc93c", 3.4) + two(function (k) { return ln("M" + k * 21 + " -72C" + k * 28 + " -71 " + k * 30 + " -66 " + k * 32 + " -58", "#ffc93c", 2) + dot(k * 32, -57, 2.8, "#ffe08a") + ln("M" + k * 32 + " -54V-45M" + (k * 32 - 2.2) + " -54L" + (k * 32 - 3) + " -46M" + (k * 32 + 2.2) + " -54L" + (k * 32 + 3) + " -46", "#ffc93c", 1.3); }) +
      rays(8, 0, -51.5, 4.6, 2.2, 0, "#ffe9a8", "#ffc93c"));
  }
  // Fettisdagen: the button wears a semla: bun, cream, the lid with sugar
  function semlaSvg() {
    var c = "", i, q; for (i = -4; i <= 4; i++) { q = pt(61, i * 8.4); c += dot(q[0], q[1] + Math.abs(i) * 0.6, 8.6, "#fff8ea"); } for (i = -3; i <= 3; i++) { q = pt(64, i * 9.6); c += ln("M" + (q[0] - 4) + " " + (q[1] + 1).toFixed(1) + "q4 4 8 0", "#e3cfa8", 1.3); }
    var sug = [[-14, -79], [-7, -86], [1, -83], [8, -88], [14, -80], [-1, -91], [-19, -75], [20, -75], [5, -78], [-8, -77], [12, -85], [-13, -85]].map(function (k) { return dot(k[0], k[1], 1.5, "#ffffff"); }).join("");
    return wrap("semla", grad("ss-se", ["#e0a258", "#b87430", "#7d4a18"], 1) + grad("ss-sb", ["#d99a50", "#a8682a"], 1), shade(45.5, 38, 6),
      '<path class="ss-brim" d="' + arc(52.5, 37) + '" stroke="url(#ss-sb)" stroke-width="15" fill="none" stroke-linecap="round"/>' + ln(arc(49, 34), "#8f5a1e", 1.4, 'opacity=".6"') + c +
      '<g transform="rotate(7 0 -74)">' + P("M-27 -69C-27 -88 -14 -100 0 -100C14 -100 27 -88 27 -69C16 -64 -16 -64 -27 -69Z", "url(#ss-se)", 'stroke="#6b3c10" stroke-width="1.1"') + P("M-20 -82C-15 -94 -6 -98 0 -98C7 -98 16 -94 20 -82C15 -79 11 -84 7 -80C3 -76 -2 -82 -6 -79C-11 -76 -15 -80 -20 -82Z", "#ffffff", 'opacity=".95"') + ln("M-22 -76C-20 -86 -15 -92 -10 -95", "#ffe2b0", 1.6, 'opacity=".8"') + sug + "</g>");
  }
  // Alla hjärtans dag: a hair band with two hearts on springs
  function heartsSvg() {
    var H = "M0 6.6C-8.6 .6 -10.4 -4.2 -8 -7.4C-5.6 -10.4 -1.6 -9.2 0 -5.6C1.6 -9.2 5.6 -10.4 8 -7.4C10.4 -4.2 8.6 .6 0 6.6Z";
    return wrap("hearts", grad("ss-he", ["#ff8fb0", "#ff3b78", "#b8124e"], 1), shade(46, 28, 5), '<path class="ss-brim" d="' + arc(51.5, 28) + '" stroke="#cf1a55" stroke-width="7" fill="none" stroke-linecap="round"/>' + ln(arc(53.4, 27), "#ffb0c8", 1.4) +
      two(function (k) { return '<g class="ss-wob ss-wob' + (k < 0 ? 1 : 2) + '">' + ln("M" + k * 12 + " -52c" + k * -4 + " -3 " + k * 7 + " -4 " + k * 2 + " -7s" + k * 7 + " -4 " + k * 2 + " -7s" + k * 7 + " -4 " + k * 2 + " -7", "#ffe08a", 1.8) + '<g transform="translate(' + k * 20 + " -86) rotate(" + k * 12 + ') scale(1.5)">' + P(H, "url(#ss-he)", 'stroke="#7a0c34" stroke-width=".8"') + ln("M-5.6 -5.4C-4.6 -7 -3.4 -7 -2.6 -6", "#ffffff", 1.3, 'opacity=".85"') + "</g></g>"; }));
  }
  function crownSvg() {
    var o = "", i, p, cols = [["#ffffff", "#ffc928"], ["#ffd21c", "#ff9f00"], ["#5f86ff", "#1d2f8a"], ["#ff8cc0", "#ffd84a"]];
    for (i = 0; i < 8; i++) { p = pt(55, -48 + i * 13.7); o += '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="3" ry="6.4" fill="#6cc04a" transform="rotate(' + (-48 + i * 13.7 + 40) + " " + p[0] + " " + p[1] + ')"/>'; }
    for (i = 0; i < 9; i++) { p = pt(54, -50 + i * 12.5); var k = cols[i % 4]; o += '<g transform="translate(' + p[0] + " " + p[1] + ')"><circle r="6.6" fill="' + k[0] + '"/><circle r="2.4" fill="' + k[1] + '"/></g>'; }
    return '<svg viewBox="' + BOX.crown.join(" ") + '" aria-hidden="true"><defs>' + BLUR + "</defs>" + shade(47, 50, 5) +
      '<g class="ss-g"><path d="' + arc(52, 54) + '" stroke="#3f8f2a" stroke-width="5" fill="none" stroke-linecap="round"/>' + o + "</g></svg>";
  }
  var SVG = {
    // party hat: a gold-striped cone on a gold trim, tilted a little away from Annat
    party: '<svg viewBox="' + BOX.party.join(" ") + '" aria-hidden="true"><defs>' + BLUR + '<linearGradient id="ss-pg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b9820f"/><stop offset=".45" stop-color="#ffe08a"/><stop offset="1" stop-color="#c48a12"/></linearGradient>' +
      '<clipPath id="ss-pc"><path d="M-25 -45L2 -118L27 -44A51.5 51.5 0 0 0 -25 -45Z"/></clipPath></defs>' +
      shade(46, 26, 6) + '<g class="ss-g"><g transform="rotate(6 0 -50)">' +
      '<path d="M-25 -45L2 -118L27 -44A51.5 51.5 0 0 0 -25 -45Z" fill="url(#ss-pg)"/>' +
      '<g clip-path="url(#ss-pc)"><path d="M-40 -60L40 -80v7L-40 -53Z" fill="#ff4fa0"/><path d="M-40 -86L40 -106v7L-40 -79Z" fill="#3d7bff"/></g>' +
      '<g fill="#fff6c8"><circle cx="-9" cy="-62" r="1.8"/><circle cx="10" cy="-70" r="1.8"/><circle cx="2" cy="-92" r="1.6"/><circle cx="14" cy="-54" r="1.8"/></g>' +
      '<g transform="translate(2 -119)"><circle r="7" fill="#ff4fa0"/><path d="M-8 0h16M0-8v16M-5.6-5.6l11.2 11.2M5.6-5.6-5.6 5.6" stroke="#ffd2e8" stroke-width="2.2" stroke-linecap="round"/></g></g>' +
      '<path class="ss-brim" d="' + arc(51.5, 27) + '" stroke="#ffe7a0" stroke-width="7" fill="none" stroke-linecap="round"/>' +
      '<path d="' + arc(48.5, 25) + '" stroke="#b9820f" stroke-width="1.4" fill="none"/></g>' +
      '<path d="M36 -108l2.4 5.6 5.6 2.4-5.6 2.4-2.4 5.6-2.4-5.6-5.6-2.4 5.6-2.4Z" fill="#fff3b0"/></svg>',
    // student cap (Valborg): black band round the head, white top above it, the shiny black visor in front
    cap: '<svg viewBox="' + BOX.cap.join(" ") + '" aria-hidden="true"><defs>' + BLUR + '<linearGradient id="ss-cw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d7dce6"/></linearGradient></defs>' +
      shade(44, 40, 7) + '<g class="ss-g"><g transform="rotate(4 0 -58)">' +
      '<ellipse cx="0" cy="-63" rx="33" ry="14.5" fill="url(#ss-cw)" stroke="#9aa3b4" stroke-width="1.2"/>' +
      '<path d="M-23 -72C-11 -78 11 -78 23 -72" stroke="#ffffff" stroke-width="2.2" fill="none" opacity=".85"/></g>' +
      '<path class="ss-brim" d="' + arc(52, 38) + '" stroke="#1c1f27" stroke-width="12" fill="none" stroke-linecap="round"/>' +
      '<path d="' + arc(56.5, 34) + '" stroke="#3a3f4c" stroke-width="1.2" fill="none"/>' +
      '<path d="M-27 -42Q0 -54 27 -42Q0 -27 -27 -42Z" fill="#121318"/><path d="M-16 -38Q0 -33 16 -38" stroke="#5a6070" stroke-width="1.4" fill="none" stroke-linecap="round"/>' +
      '<circle cx="0" cy="-52" r="4.4" fill="#e3b43a"/><circle cx="-1" cy="-53.4" r="1.4" fill="#fff2b8"/></g></svg>',
    // October: leaves and an acorn that fell on the head
    leaves: '<svg viewBox="' + BOX.leaves.join(" ") + '" aria-hidden="true"><defs>' + BLUR + '<radialGradient id="ss-lo" cx=".5" cy=".4" r=".7"><stop offset="0" stop-color="#ffc04a"/><stop offset=".55" stop-color="#ef7418"/><stop offset="1" stop-color="#a8370a"/></radialGradient>' +
      '<radialGradient id="ss-lr" cx=".5" cy=".4" r=".7"><stop offset="0" stop-color="#ff8a4a"/><stop offset=".55" stop-color="#d63c18"/><stop offset="1" stop-color="#7a1a06"/></radialGradient>' +
      '<radialGradient id="ss-ac" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#e2a35c"/><stop offset="1" stop-color="#8a4a14"/></radialGradient>' +
      '<path id="ss-ml" d="M0-20 4-10 11-14 9-6 19-7 14 0 17 4 8 4 10 11 2 7 1 13-1 13-2 7-10 11-8 4-17 4-14 0-19-7-9-6-11-14-4-10Z"/></defs>' +
      shade(46, 40, 6) + '<g class="ss-g">' +
      '<g transform="translate(-33 -44) rotate(-58) scale(.62)"><use href="#ss-ml" fill="url(#ss-lr)"/></g>' +
      '<g transform="translate(-13 -57) rotate(-30) scale(.95)"><use href="#ss-ml" fill="url(#ss-lo)"/><path d="M0 13V-17M0-2 14-6M0-2-14-6M0 3 8 9M0 3-8 9" stroke="#7a2a06" stroke-width="1" fill="none" opacity=".55"/></g>' +
      '<g transform="translate(13 -61) rotate(22) scale(1.05)"><use href="#ss-ml" fill="url(#ss-lr)"/><path d="M0 13V-17M0-2 14-6M0-2-14-6" stroke="#5a1004" stroke-width="1" fill="none" opacity=".55"/></g>' +
      '<g transform="translate(34 -50) rotate(28)"><ellipse cy="3" rx="6.5" ry="8" fill="url(#ss-ac)"/><path d="M-8-1a8 6 0 0 1 16 0c-4 2-12 2-16 0Z" fill="#6b4520"/><path d="M0-6v-4" stroke="#4a2e12" stroke-width="2.2" stroke-linecap="round"/></g></g></svg>'
  };
  SVG.star = starSvg(); SVG.goat = goatSvg(); SVG.lion = lionSvg(); SVG.pouch = pouchSvg(); SVG.semla = semlaSvg(); SVG.hearts = heartsSvg();
  SVG.crown = crownSvg(); SVG.frost = frostSvg(); SVG.beanie = beanieSvg();
  // one piece: <i class="ss-p ..."> placed in button units (CSS .ss-p); box = BOX key, svg = its drawing (default SVG[box])
  function piece(cls, box, svg) { var b = BOX[box]; return '<i class="ss-p ' + cls + '" style="--x0:' + b[0] + ";--y0:" + b[1] + ";--w:" + b[2] + ";--h:" + b[3] + '">' + (svg || (PIC[box] ? pic(box) : SVG[box])) + "</i>"; }
  function S() { return W.PNSeason; }
  function btn() { return D.getElementById("btn-beer"); }
  function place() {
    var b = btn(); if (!b || !el) return;
    var wrap = b.parentNode, wr = wrap.getBoundingClientRect(), br = b.getBoundingClientRect(), w = br.width;
    el.style.setProperty("--ss-bx", (br.left - wr.left).toFixed(1) + "px");
    el.style.setProperty("--ss-by", (br.top - wr.top).toFixed(1) + "px");
    el.style.setProperty("--ss-bw", w.toFixed(1) + "px");
    // the hat flops / tilts AWAY from Annat (pnds.js puts Annat up-left or up-right of ÖL!)
    var o = D.getElementById("other-wrap"), or = o && !o.hidden ? o.getBoundingClientRect() : null;
    el.classList.toggle("ss-flip", !!(or && or.width && or.left + or.width / 2 > br.left + w / 2));
  }
  function hop() {
    if (!el || !cur) return;
    try { if (S().reduced()) return; } catch (e) {}
    el.classList.remove("ss-hop"); void el.offsetWidth; el.classList.add("ss-hop");
    W.clearTimeout(hopT); hopT = W.setTimeout(function () { if (el) el.classList.remove("ss-hop"); }, 700);
  }
  // T-19 (review 13 Dec, owner O-4): the label stays "ÖL!" in every dress (the intro says "Tryck ÖL!"; the core button must say
  // what it does). GLÖGG is a small sub-line under it. Before, an I18N override made the label say GLÖGG.
  var sub = null;
  function glogg(on) {
    if (on === curG) return; curG = on;
    D.body.classList.toggle("ss-glogg", !!on);
    var b = btn(); if (!b) return;
    if (on && !sub) { sub = D.createElement("span"); sub.className = "ss-sub"; try { sub.textContent = I18N.L("GLÖGG", "MULLED WINE"); } catch (e) { sub.textContent = ""; } var l = D.getElementById("beer-label"); b.insertBefore(sub, l ? l.nextSibling : null); }
    if (sub) sub.hidden = !on;
  }
  // T-12 (O-3): the dress owns the ÖL! art; the holiday badge of js/after.js goes away while a hat is on (and comes back after)
  function badge() { try { if (W.AFTER && W.AFTER.holiday) W.AFTER.holiday(); } catch (e) {} }
  function apply(s) {
    var b = btn(); if (!b || !s) return;
    var off = S().off(), kind = off ? "" : s.dress || "", look = off || !s.snowcap ? "" : s.snowlook || "clean", col = off ? "" : s.color || "";
    var want = kind + (look ? "+snow:" + look : "");
    if (want !== cur) {
      cur = want; curS = look;
      if (!el) { el = D.createElement("span"); el.className = "ss-dress"; el.setAttribute("aria-hidden", "true"); b.parentNode.insertBefore(el, b.nextSibling); }
      // I-144 B4, paint order: frost (on the rim) - the beanie (no-hat days) or the season hat - the flakes on the hat - the rim flakes
      var hat = kind && BOX[kind] ? kind : /beanie/.test(look) ? "beanie" : "", fl = /beanie|flakes/.test(look) && !PIC[hat];   // no drawn flakes on a real hat (they looked like stickers)
      el.innerHTML = (/frost/.test(look) ? piece("ss-frost", "frost") : "") + (hat ? piece("ss-d ss-d-" + hat, hat, SNOWY[hat] && /flakes/.test(look) ? pic(hat + "-snow") : "") : "") +
        (fl ? piece("ss-fl ss-fl-hat", "fl", flakesSvg(hat, false)) + piece("ss-fl ss-fl-rim", "fl", flakesSvg(hat, true)) : "");
      el.hidden = !el.children.length;
      el.setAttribute("data-dress", want);
      el.querySelectorAll("img").forEach(function (im) { im.addEventListener("error", function () { var p = im.parentNode; if (p && p.parentNode === el) el.removeChild(p); el.hidden = !el.children.length; badge(); }); });
      place(); badge();
    }
    if (col !== curC) { if (curC) D.body.classList.remove("ss-c-" + curC); curC = col; if (col) D.body.classList.add("ss-c-" + col); }
    glogg(!off && !!s.glogg);
  }
  // I-117 "the Annat button looks a little bit weird" (sheet 11): the "Vilken sort?" strip (.bp-strip, barsplus.js) covered the
  // top of Annat. When both show, the strip moves up until it ends 8 px above Annat. Annat itself is not restyled (I-125).
  var stripMo = null;
  function stripFix() {
    var st = D.querySelector(".bp-strip"), o = D.getElementById("other-wrap");
    if (!st) return;
    if (!stripMo && W.MutationObserver) { stripMo = new MutationObserver(function () { W.requestAnimationFrame(stripFix); }); stripMo.observe(st, { attributes: true, attributeFilter: ["hidden"] }); }
    st.style.removeProperty("margin-bottom"); st.style.removeProperty("--bp-up");
    if (st.hidden || !o || o.hidden) return;
    var sr = st.getBoundingClientRect(), or = o.getBoundingClientRect(), over = sr.bottom - (or.top - 8);
    // lane polish: the panel gets lower by the same number (--bp-up, beerlib-pick.css): before, its top edge cut through the logo and my face
    if (over > 0 && or.top > 320) { st.style.setProperty("margin-bottom", Math.ceil(over) + "px"); st.style.setProperty("--bp-up", Math.ceil(over) + "px"); }
  }
  // what one sees of a picture hat (its box is larger: the ball of the Santa hat hangs beside the button): one rect over the word ÖL!, one
  // to the left and one to the right of it. Read from the picture itself, so there are no numbers that get old. Used by the tests.
  function drawn(im) {
    var r = im.getBoundingClientRect(), b = btn().getBoundingClientRect(), w = 120, h = Math.max(1, Math.round(w * r.height / r.width)), c = D.createElement("canvas"), d, mid = b.left + b.width / 2, k = r.width / w, fl = el.classList.contains("ss-flip");
    c.width = w; c.height = h; try { var x = c.getContext("2d"); x.drawImage(im, 0, 0, w, h); d = x.getImageData(0, 0, w, h).data; } catch (e) { return [r.toJSON()]; }
    return [[-1e9, -0.38], [-0.38, 0.38], [0.38, 1e9]].map(function (z) {   // alpha under 140 = the soft shadow: it does not count
      var q = null; for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) { if (d[(yy * w + xx) * 4 + 3] < 140) continue; var px = r.left + (fl ? w - 1 - xx : xx) * k, u = (px + k / 2 - mid) / b.width; if (u < z[0] || u >= z[1]) continue;
        var py = r.top + yy * k; q = q ? { left: Math.min(q.left, px), right: Math.max(q.right, px + k), top: Math.min(q.top, py), bottom: Math.max(q.bottom, py + k) } : { left: px, right: px + k, top: py, bottom: py + k }; }
      if (q) { q.width = q.right - q.left; q.height = q.bottom - q.top; } return q;
    }).filter(Boolean);
  }
  function init() {
    if (!S() || !btn()) return false;
    if (W.MutationObserver) new MutationObserver(function (l) { for (var i = 0; i < l.length; i++) for (var j = 0; j < l[i].addedNodes.length; j++) { var n = l[i].addedNodes[j]; if (n.classList && n.classList.contains("bp-strip")) { W.requestAnimationFrame(stripFix); return; } } })
      .observe(D.body, { childList: true });
    S().on(apply); apply(S().now());
    var b = btn();
    // the hat goes down with the pressed button (CSS :active) and hops once after the tap
    b.addEventListener("click", function () { W.setTimeout(hop, 120); });
    var down = function (on) { return function () { if (el) el.classList.toggle("ss-down", on && !b.disabled); }; };
    b.addEventListener("pointerdown", down(true), { passive: true });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (n) { b.addEventListener(n, down(false), { passive: true }); });
    W.addEventListener("resize", function () { W.requestAnimationFrame(place); });
    W.setTimeout(place, 1500);
    return true;
  }
  if (!init()) D.addEventListener("DOMContentLoaded", init);
  W.PNDress = {
    state: function () { return { dress: cur, snow: curS, color: curC, glogg: !!curG, shown: !!(el && !el.hidden), label: (D.getElementById("beer-label") || {}).textContent || "", sub: sub && !sub.hidden ? sub.textContent : "" }; },
    // the drawn part of each piece, in paint order (frost, hat or beanie, flakes): screen rects of the .ss-g groups; a picture gives up to three
    rects: function () { var out = []; if (el && !el.hidden) el.querySelectorAll(".ss-p .ss-g").forEach(function (g) { out = out.concat(g.tagName === "IMG" ? drawn(g) : [g.getBoundingClientRect().toJSON()]); }); return out; },
    // T-12: true while a hat sits on the button (a season hat, or the snow beanie); js/after.js then shows no holiday badge
    hat: function () { return !!(el && !el.hidden && el.querySelector(".ss-d")); },
    hop: hop, place: place, stripFix: stripFix
  };
})();
