/* PintsNow — ÖL! BUTTON DRESS (lane seasons, owner 15 Nov 2026, I-117: "Snow on the beer button looks nice. New Year's
   little hat, midsummer, Valborg, autumn: I think it looks great." / "Maybe we can change the colour of the beer button as
   well." / "In Christmas we have glögg instead of beer."). window.PNDress. Styles: docs/season.css.
   - One hat that SITS ON the ÖL! button like on a head (I-134, lane btndress 19 Nov: centred, the brim follows the circle
     with a little overlap on the rim and a soft shadow under it; the tip flops / tilts away from Annat, .ss-flip when Annat
     is up-right): Santa hat (Christmas), party hat (New Year), flower crown (Midsummer), student cap (Valborg), leaves +
     acorn (October). It never takes a tap (pointer-events: none), never covers the label, the GLÖGG mug, the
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
   - Christmas 1 - 26 Dec: the button says ÖL! with a small mug above and a GLÖGG sub-line (T-19, O-4; it said GLÖGG before). It is still ONE drink, exactly
     as before: only the look changes (no new drink type, no new RPC).
   - Map decorations are allowed in store builds; so is the dress (no drinking celebration in it).
   - Kill switch: PNSeason.off() (?seasons=0 / PN.CFG.seasons === false). */
(function () {
  "use strict";
  var W = window, D = W.document;
  var el = null, mug = null, cur = "", curS = "", curC = "", curG = null, hopT = 0;
  // I-134 (owner 19 Nov: "I want it to feel like they're actually sitting on the button, like the button is a head").
  // Every piece is drawn in BUTTON UNITS: the ÖL! circle has
  // its centre at (0, 0) and radius 50, so a brim is simply an arc of that circle. The piece box (CSS .ss-p) maps the
  // viewBox onto the button with --x0 / --y0 / --w / --h (units), so it scales with the button (106 px at 390, 96 at 360).
  // Safe zones (measured at 390 and 360 px): Annat's 50 px circle is centred near (-61, -75) r 24-26 (or mirrored);
  // the label starts at y = -3; the GLÖGG mug spans x -15..15 from y = -32. Brims end above y = -30 at x = +-36.
  var BOX = { santa: [-62, -122, 124, 100], party: [-62, -130, 124, 108], cap: [-62, -96, 124, 74], leaves: [-62, -96, 124, 74],
    crown: [-62, -78, 124, 62], beanie: [-62, -112, 124, 90], frost: [-62, -62, 124, 124], fl: [-62, -130, 124, 112] };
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
  // the GLÖGG mug or Annat: all above y = -44 and inside |x| < 27.
  var FLAKES = { beanie: [[-14, -80, 10, 12], [15, -72, 8, -10]], santa: [[-16, -74, 11, 10], [10, -92, 8.5, -8]],
    party: [[-5, -68, 8, 15], [6, -93, 6.5, -10]], cap: [[-26, -46, 7, 12], [26, -46, 7, -12]],
    crown: [[-20, -58, 7, 10], [26, -55, 7, -14]], leaves: [[-13, -59, 8, 12], [14, -64, 7, -10]] };
  function flakesSvg(kind, rim) {
    var o = "";
    if (rim) o = flake(46, -27, 8, 20) + flake(-46, -26, 8, -15);   // on the rim, outside the label box
    else (FLAKES[kind] || []).forEach(function (f) { o += flake(f[0], f[1], f[2], f[3]); });
    return '<svg viewBox="' + BOX.fl.join(" ") + '" aria-hidden="true"><g class="ss-g">' + o + "</g></svg>";
  }
  function crownSvg() {
    var o = "", i, p, cols = [["#ffffff", "#ffc928"], ["#ffd21c", "#ff9f00"], ["#5f86ff", "#1d2f8a"], ["#ff8cc0", "#ffd84a"]];
    for (i = 0; i < 8; i++) { p = pt(55, -48 + i * 13.7); o += '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="3" ry="6.4" fill="#6cc04a" transform="rotate(' + (-48 + i * 13.7 + 40) + " " + p[0] + " " + p[1] + ')"/>'; }
    for (i = 0; i < 9; i++) { p = pt(54, -50 + i * 12.5); var k = cols[i % 4]; o += '<g transform="translate(' + p[0] + " " + p[1] + ')"><circle r="6.6" fill="' + k[0] + '"/><circle r="2.4" fill="' + k[1] + '"/></g>'; }
    return '<svg viewBox="' + BOX.crown.join(" ") + '" aria-hidden="true"><defs>' + BLUR + "</defs>" + shade(47, 50, 5) +
      '<g class="ss-g"><path d="' + arc(52, 54) + '" stroke="#3f8f2a" stroke-width="5" fill="none" stroke-linecap="round"/>' + o + "</g></svg>";
  }
  var SVG = {
    // Santa hat: the white fur brim hugs the top of the button, the red top flops over to the side away from Annat
    santa: '<svg viewBox="' + BOX.santa.join(" ") + '" aria-hidden="true"><defs>' + BLUR + '<linearGradient id="ss-sr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5a5a"/><stop offset=".55" stop-color="#d8202c"/><stop offset="1" stop-color="#8e0b15"/></linearGradient>' +
      '<radialGradient id="ss-sw" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dfe6ee"/></radialGradient></defs>' +
      shade(45.5, 42, 6) + '<g class="ss-g">' +
      '<path d="M-35 -42C-34 -74 -15 -101 10 -105C30 -108 47 -98 53 -80C46 -85 37 -84 33 -76C29 -67 33 -53 37 -40A53 53 0 0 0 -35 -42Z" fill="url(#ss-sr)"/>' +
      '<path d="M-22 -70C-14 -88 0 -98 14 -101" stroke="#ff9e9e" stroke-width="3" fill="none" stroke-linecap="round" opacity=".5"/>' +
      '<path class="ss-brim" d="' + arc(52, 43) + '" stroke="url(#ss-sw)" stroke-width="14" fill="none" stroke-linecap="round"/>' +
      '<path d="' + arc(51, 40) + '" stroke="#c9d3de" stroke-width="1.8" fill="none" stroke-dasharray="2 5" stroke-linecap="round"/>' +
      '<path d="' + arc(56.5, 28) + '" stroke="#ffffff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".9"/>' +
      '<circle cx="53" cy="-77" r="9" fill="url(#ss-sw)"/><circle cx="50" cy="-80" r="3" fill="#fff"/></g></svg>',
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
      '<g transform="translate(34 -50) rotate(28)"><ellipse cy="3" rx="6.5" ry="8" fill="url(#ss-ac)"/><path d="M-8-1a8 6 0 0 1 16 0c-4 2-12 2-16 0Z" fill="#6b4520"/><path d="M0-6v-4" stroke="#4a2e12" stroke-width="2.2" stroke-linecap="round"/></g></g></svg>',
    // IC-11 (review 13 Dec): a Swedish glögg glass, not a coffee cup: a small straight glass with a handle, the glögg in it
    // (ink at .55 = a filled glass on the red button), a cinnamon stick and 2 short steam lines. Ink = the label colour.
    mug: '<svg viewBox="0 0 40 30" aria-hidden="true"><path d="M13.5 5.5c-1.6-1.6 1.6-2.4 0-4M18.5 5.5c-1.6-1.6 1.6-2.4 0-4" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".7"/>' +
      '<path d="M24.5 3.5 21 15" stroke="var(--ss-glogg-top)" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M11.6 13.5h15.8l-1.1 12.3a2 2 0 0 1-2 1.8h-9.6a2 2 0 0 1-2-1.8Z" fill="currentColor" opacity=".55"/>' +
      '<path d="M11 8h17l-1.6 17.8a2.3 2.3 0 0 1-2.3 2.1h-9.2a2.3 2.3 0 0 1-2.3-2.1Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M27.6 12.5h1.9a3.6 3.6 0 0 1 0 7.2h-2.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>'
  };
  SVG.crown = crownSvg(); SVG.frost = frostSvg(); SVG.beanie = beanieSvg();
  // one piece: <i class="ss-p ..."> placed in button units (CSS .ss-p); box = BOX key, svg = its drawing (default SVG[box])
  function piece(cls, box, svg) { var b = BOX[box]; return '<i class="ss-p ' + cls + '" style="--x0:' + b[0] + ";--y0:" + b[1] + ";--w:" + b[2] + ";--h:" + b[3] + '">' + (svg || SVG[box]) + "</i>"; }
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
  // what it does). GLÖGG is a small sub-line under it (+ the mug above). Before, an I18N override made the label say GLÖGG.
  var sub = null;
  function glogg(on) {
    if (on === curG) return; curG = on;
    D.body.classList.toggle("ss-glogg", !!on);
    var b = btn(); if (!b) return;
    if (on && !mug) { mug = D.createElement("span"); mug.className = "ss-mug"; mug.setAttribute("aria-hidden", "true"); mug.innerHTML = SVG.mug; b.insertBefore(mug, b.firstChild); }
    if (on && !sub) { sub = D.createElement("span"); sub.className = "ss-sub"; try { sub.textContent = I18N.L("GLÖGG", "MULLED WINE"); } catch (e) { sub.textContent = ""; } var l = D.getElementById("beer-label"); b.insertBefore(sub, l ? l.nextSibling : null); }
    if (sub) sub.hidden = !on;
  }
  function apply(s) {
    var b = btn(); if (!b || !s) return;
    var off = S().off(), kind = off ? "" : s.dress || "", look = off || !s.snowcap ? "" : s.snowlook || "clean", col = off ? "" : s.color || "";
    var want = kind + (look ? "+snow:" + look : "");
    if (want !== cur) {
      cur = want; curS = look;
      if (!el) { el = D.createElement("span"); el.className = "ss-dress"; el.setAttribute("aria-hidden", "true"); b.parentNode.insertBefore(el, b.nextSibling); }
      // I-144 B4, paint order: frost (on the rim) - the beanie (no-hat days) or the season hat - the flakes on the hat - the rim flakes
      var hat = kind && SVG[kind] ? kind : /beanie/.test(look) ? "beanie" : "", fl = /beanie|flakes/.test(look);
      el.innerHTML = (/frost/.test(look) ? piece("ss-frost", "frost") : "") + (hat ? piece("ss-d ss-d-" + hat, hat) : "") +
        (fl ? piece("ss-fl ss-fl-hat", "fl", flakesSvg(hat, false)) + piece("ss-fl ss-fl-rim", "fl", flakesSvg(hat, true)) : "");
      el.hidden = !el.children.length;
      el.setAttribute("data-dress", want);
      place();
      // T-12 (O-3): the dress owns the ÖL! art; the holiday badge of js/after.js goes away while a hat is on (and comes back after)
      try { if (W.AFTER && W.AFTER.holiday) W.AFTER.holiday(); } catch (e) {}
    }
    if (col !== curC) { if (curC) D.body.classList.remove("ss-c-" + curC); curC = col; if (col) D.body.classList.add("ss-c-" + col); }
    glogg(!off && !!s.glogg);
    if (mug) mug.hidden = !curG;
  }
  // I-117 "the Annat button looks a little bit weird" (sheet 11): the "Vilken sort?" strip (.bp-strip, barsplus.js) covered the
  // top of Annat. When both show, the strip moves up until it ends 8 px above Annat. Annat itself is not restyled (I-125).
  var stripMo = null;
  function stripFix() {
    var st = D.querySelector(".bp-strip"), o = D.getElementById("other-wrap");
    if (!st) return;
    if (!stripMo && W.MutationObserver) { stripMo = new MutationObserver(function () { W.requestAnimationFrame(stripFix); }); stripMo.observe(st, { attributes: true, attributeFilter: ["hidden"] }); }
    st.style.removeProperty("margin-bottom");
    if (st.hidden || !o || o.hidden) return;
    var sr = st.getBoundingClientRect(), or = o.getBoundingClientRect(), over = sr.bottom - (or.top - 8);
    if (over > 0 && sr.top - over > 40) st.style.setProperty("margin-bottom", Math.ceil(over) + "px");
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
    // the drawn part of each piece, in paint order (frost, hat or beanie, flakes): screen rects of the .ss-g groups
    rects: function () { var out = []; if (el && !el.hidden) el.querySelectorAll(".ss-p .ss-g").forEach(function (g) { out.push(g.getBoundingClientRect().toJSON()); }); return out; },
    // T-12: true while a hat sits on the button (a season hat, or the snow beanie); js/after.js then shows no holiday badge
    hat: function () { return !!(el && !el.hidden && el.querySelector(".ss-d")); },
    hop: hop, place: place, stripFix: stripFix
  };
})();
