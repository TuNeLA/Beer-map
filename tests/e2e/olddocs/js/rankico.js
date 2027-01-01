/* PintsNow — rank insignia (lane d-profile, owner I-114: "an icon per rank so that each rank feels more unique").
   ONE function gives the SVG for rank index N (0 = the first rank). No emoji, no images: amber marks (currentColor) on
   the navy of the app. Every rank of the ladder (SOCIAL.TITLES, 42 today) and every future rank gets its own icon:
     crest = floor(N / 6): a beer mark that grows with the rank
             0 kapsyl (bottle cap) · 1 flaska (bottle) · 2 glas · 3 sejdel (tankard) · 4 fat (barrel) · 5 krona (crown) ·
             6 strålkrona (crown with rays) · 7+ = strålkrona + one more dot per step of 6 ranks
     pips  = N % 6: 1, 2, 3 chevrons, then 1, 2, 3 stars
   24 x 24 box: the crest in the top half, the pips under it. From 28 px. Under 28 px: crest + a count badge (sweepD T-56).
   Also the one place that turns a rank value into a rank (index, title, next rank, progress), so Profil and Min uniform
   always show the same rank name, and the one wording of the progress: "N meriter till <next rank>" (a count is
   information only; no "kvar", no push).
   Public: window.RANKICO = { svg(n, size, cls), plate(n, size), info(value), mine(), indexOf(title), progText(r), count() }. */
(function () {
  "use strict";
  var W = window;
  var C = 'fill="currentColor"', ST = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';
  function num(v) { return String(Math.round(v * 100) / 100); }
  var CROWN = '<path ' + C + ' stroke="currentColor" stroke-width=".9" stroke-linejoin="round" d="M6.7 11.4 5.7 4.1l3.5 2.8L12 2l2.8 4.9 3.5-2.8-1 7.3z"/>';
  var RAYS = '<path ' + C + ' stroke="currentColor" stroke-width=".8" stroke-linejoin="round" d="M7.5 11.6 6.7 6.7l2.8 2L12 5.3l2.5 3.4 2.8-2-.8 4.9z"/>' +
    '<path ' + ST + ' stroke-width="1.4" d="M12 .9v1.9M7.7 1.9l.9 1.6M16.3 1.9l-.9 1.6M4.2 4.9l1.5 1M19.8 4.9l-1.5 1"/>';
  // kapsyl (uifix4 + lane olbtn 24 Nov, owner A18 "the cap looks a bit like a sun at small size": redraw with clearer ridges).
  // A crown cap seen from the side and a little above: a flat top disc (rim ring cut out, even-odd), then ONE solid skirt
  // (a band that follows the curve of the cap) with deep V crimps cut up from its bottom edge. The skirt is joined at the
  // top, so the crimps read as the folds of one cap and not as separate rays (the uifix4 cap was 6 loose flared pieces).
  // Readable at 16-48 px (lane olbtn sheet A18-caps-*.png).
  function ell(cy, rx, ry) { return "M" + num(12 - rx) + " " + num(cy) + "a" + num(rx) + " " + num(ry) + " 0 1 0 " + num(2 * rx) + " 0a" + num(rx) + " " + num(ry) + " 0 1 0 " + num(-2 * rx) + " 0z"; }
  function cap() {
    var cy = 3.5, rx = 6.6, ry = 2.4, gap = 0.85, H = 4.6, fl = 0.55, K = 6, deep = 2.3, d = "", i;
    function P(t, f, dy) { return num(12 - (rx + f) * Math.cos(t)) + " " + num(cy + gap + ry * Math.sin(t) + dy); }
    d = "M" + P(0, 0, 0);
    for (i = 1; i <= 24; i++) d += "L" + P(i * Math.PI / 24, 0, 0);   // top edge of the skirt: the lower half of the disc
    // the bottom edge back from right to left: crimp tips (odd i) and V notches (even i). Each inner notch goes on up the
    // skirt as a thin slot (a fold line), so the ridges stay clear at 32-48 px; at 16 px the slots close and the V's remain.
    for (i = 2 * K; i >= 0; i--) {
      var t = i * Math.PI / (2 * K), w = .045 * Math.sin(t) + .018;
      if (i % 2) d += "L" + P(t, fl, H);
      else if (i === 0 || i === 2 * K) d += "L" + P(t, fl * .6, H - .4);
      else d += "L" + P(t + w, fl * .6, H - deep) + "L" + P(t + w, 0, 1.3) + "L" + P(t - w, 0, 1.3) + "L" + P(t - w, fl * .6, H - deep);
    }
    d += "z";
    return '<path ' + C + ' fill-rule="evenodd" d="' + ell(cy, rx, ry) + ell(cy, 5.3, 1.75) + ell(cy, 4.3, 1.2) + '"/><path ' + C + ' d="' + d + '"/>';
  }
  var CREST = [
    cap(),
    '<path ' + C + ' d="M10.8 1h2.4v3.3c0 1 2 1.6 2 3.5v3.6a1 1 0 0 1-1 1H9.8a1 1 0 0 1-1-1V7.8c0-1.9 2-2.5 2-3.5z"/>',
    '<path ' + ST + ' stroke-width="1.5" d="M8.2 1.6h7.6l-1 10.4H9.2z"/><path ' + C + ' d="M8.7 5.6h6.6l-.6 6H9.3z"/>',
    '<rect x="6.6" y="4.4" width="7.8" height="7.6" rx="1.2" ' + C + '/><path ' + ST + ' stroke-width="1.5" d="M14.6 6.1h1.2a1.9 1.9 0 0 1 1.9 1.9v.7a1.9 1.9 0 0 1-1.9 1.9h-1.2"/>' +
      '<circle cx="7.8" cy="3.8" r="1.7" ' + C + '/><circle cx="10.5" cy="3.1" r="1.9" ' + C + '/><circle cx="13.2" cy="3.8" r="1.7" ' + C + '/>',
    '<path ' + ST + ' stroke-width="1.5" d="M8.4 1.9h7.2c1.9 3.3 1.9 6.7 0 10H8.4c-1.9-3.3-1.9-6.7 0-10z"/><path ' + ST + ' stroke-width="1.3" d="M7.4 5.1h9.2M7.4 8.7h9.2"/>',
    CROWN,
    RAYS
  ];
  function star(cx, cy, R) {
    var p = [], r = R * 0.42;
    for (var i = 0; i < 10; i++) { var a = Math.PI * (i / 5 - 0.5), d = i % 2 ? r : R; p.push(num(cx + d * Math.cos(a)) + " " + num(cy + d * Math.sin(a))); }
    return '<path ' + C + ' d="M' + p.join("L") + 'z"/>';
  }
  function pips(step) {
    var n = step % 3 + 1, out = "", i;
    if (step < 3) {   // 1–3 chevrons, stacked
      var y0 = 14.2 + (3 - n) * 1.5;
      for (i = 0; i < n; i++) out += '<path ' + ST + ' stroke-width="1.7" d="M6.2 ' + num(y0 + i * 3 + 3) + 'L12 ' + num(y0 + i * 3) + 'l5.8 3"/>';
      return out;
    }
    var xs = n === 1 ? [12] : n === 2 ? [8.2, 15.8] : [4.9, 12, 19.1];   // 1–3 stars, in a row
    for (i = 0; i < n; i++) out += star(xs[i], 18.6, n === 1 ? 3.9 : 3.3);
    return out;
  }
  function crest(tier) {
    if (tier < CREST.length) return CREST[tier];
    var extra = tier - (CREST.length - 1), out = RAYS, gap = Math.min(2.4, 16 / extra);   // future ranks: one more dot per tier
    for (var i = 0; i < extra; i++) out += '<circle cx="' + num(12 + (i - (extra - 1) / 2) * gap) + '" cy="13.1" r="' + num(Math.min(0.8, gap / 3)) + '" ' + C + '/>';
    return out;
  }
  // sweepD T-56 (review13 IC-15): under 28 px the 3 stars / chevrons are 4 px blobs. Small = the crest alone (1.5x, centred in the
  // 24 box) + a count badge to its right: the number (11 px, 700) and ONE drawn mark (star or chevron). The svg gets wider
  // (viewBox 38 x 24); the height stays the size the caller asked for. Same rank = same picture; no emoji, no <text>.
  var SMALL = 28;
  function badge(step) {
    var n = step % 3 + 1, mark = step < 3 ? '<path ' + ST + ' stroke-width="2.2" d="M30.4 15.2L34 11.8l3.6 3.4"/>' : star(34, 12.4, 4);
    // the number is drawn (paths, not <text>: an svg text node would join the row's textContent, e.g. "3Löjtnant Lager")
    var D = { 1: "M24.2 10.9l2.4-1.9v8.2", 2: "M23.6 11a2.4 2.4 0 0 1 4.7.8c0 1.7-1.7 2.8-4.7 5.4h4.9", 3: "M23.7 9.2h4.4l-2.5 3.1a2.4 2.4 0 1 1-2 3.8" };
    return '<path ' + ST + ' stroke-width="2" d="' + D[n] + '"/>' + mark;
  }
  function svg(n, size, cls) {
    n = Math.max(0, n | 0); size = size || 24;
    var small = size < SMALL, vw = small ? 38 : 24;
    return '<svg class="rk-ico' + (small ? " rk-s" : "") + (cls ? " " + cls : "") + '" data-rk="' + n + '" width="' + (small ? Math.round(size * vw / 24) : size) + '" height="' + size +
      '" viewBox="0 0 ' + vw + ' 24" aria-hidden="true" focusable="false">' +
      (small ? '<g transform="translate(-5.2 2.9) scale(1.32)">' + crest(Math.floor(n / 6)) + "</g>" + badge(n % 6) : crest(Math.floor(n / 6)) + pips(n % 6)) + "</svg>";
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
