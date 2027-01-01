/* Öl Nu — 🎨 ICONS: map-marker glyphs by place type + the "on" look of the round map buttons. window.ICONS. No hooks, no RPC.
   sweepD T-52 (review13 IC-06, 13 Dec 2026): ONE icon system = PNI (js/pnicons.js) in two families: PNI-line for the UI and
   PNI-solid ("s-<name>", the mapart.js glyph data) for markers. The Phosphor set (26 glyphs, a hidden sprite, its licence) is
   gone: the DOM marker and the GL sprite of one bar now draw the SAME glyph (PNPINS.cat of the type).
   - Map markers by place type: the PNI-solid glyph on the type colour with a white ring.
       ICONS.barIco(bar, innerHTML) → the .bar-ico div (app-pins.js compositeIcon) · ICONS.placeDot(type) → .pl-dot (places.js) ·
       ICONS.disc(kind) → the arena disc (arenapin.js). ICONS.type(t) → {k, g, c}: k = the key in the .ic-t-<k> class that glmap.js reads.
   - Round map buttons: only the class "ic-btn" and the "on" state (.ic-on while the sheet that button opened is open; styles.css
     fixA P-28 styles the header pair). Their glyphs are PNI (pnds.js / pnui.js); the old Phosphor glyph swap was dead (no button showed it).
   - ICONS._glyphs = {} (kept for glmap.js build0, the no-mapart fallback: it then draws the disc without a glyph). */
(function () {
  "use strict";
  var TYPES = {
    pub: ["beer-stein", "#E58A00"], bar: ["martini", "#E8336F"], nightclub: ["disco-ball", "#7C4DFF"], biergarten: ["tree", "#1F9D55"],
    hockey: ["hockey", "#2B7BE4"], fotboll: ["soccer-ball", "#2B7BE4"], restaurant: ["fork-knife", "#138A8A"], cafe: ["coffee", "#8D6346"],
    fast_food: ["hamburger", "#C8202A"], arena: ["flag-pennant", "#5B6B7F"]
  };
  var ALIAS = { beer_garden: "biergarten", garden: "biergarten", club: "nightclub", cafe: "cafe", "café": "cafe", fastfood: "fast_food",
    football: "fotboll", soccer: "fotboll", ishockey: "hockey", place: "restaurant" };
  var BTN = { "btn-heat": "fire", "btn-ghostpins": "ghost", "btn-taxi": "taxi", "btn-evs": "calendar-dots", "btn-locate": "crosshair",
    "btn-top": "trophy", "btn-settings": "gear-six", "btn-groups": "users-three" };
  // buttons whose "on" look = their sheet is open
  var SHEET_BTN = { "btn-taxi": 1, "btn-evs": 1, "btn-top": 1, "btn-settings": 1, "btn-groups": 1 };

  function type(t) {
    var k = String(t || "").toLowerCase(); k = ALIAS[k] || k;
    if (!TYPES[k]) k = "pub";
    return { k: k, g: TYPES[k][0], c: TYPES[k][1] };
  }
  // sweepD T-52 (review13 IC-06): the marker glyph = PNI-solid, the SAME path data as the GL sprite (mapart.js via PNPINS.cat),
  // so one bar has one look on both render paths.
  function mk(k) {
    var P = window.PNI, C = window.PNPINS, g = C && C.cat ? C.cat(k) : k;
    return P && P.solid ? P.solid(g, "ic") : "";
  }
  function barIco(bar, inner) {
    bar = bar || {};
    var ty = type(bar.arena ? (bar.s || "arena") : bar.type || (bar.place ? "restaurant" : "pub"));
    return '<div class="bar-ico ic-mk ic-t-' + ty.k + (bar.place ? ' place-ico" aria-hidden="true">' : '">') + mk(ty.k) + (inner || "") + "</div>";
  }
  function placeDot(t) { var ty = type(t || "restaurant"); return '<span class="pl-dot ic-mk ic-t-' + ty.k + '" aria-hidden="true">' + mk(ty.k) + "</span>"; }
  function disc(kind) { var ty = type(kind || "arena"); return '<span class="ic-disc ic-t-' + ty.k + '">' + mk(ty.k) + "</span>"; }

  /* ---------- look ---------- */
  var AMB = "var(--ds-amber,var(--amber,#f5a623))", INK = "var(--on-amber,#1a1206)";
  var css =
    ".ic{display:block;width:24px;height:24px;fill:currentColor;flex:0 0 auto;pointer-events:none}" +
    ".ic-btn .ic-f{display:none}" +
    ".ic-btn.ic-on .ic-b,.ic-btn[aria-pressed=\"true\"] .ic-b,.ic-btn.busy .ic-b{display:none}" +
    ".ic-btn.ic-on .ic-f,.ic-btn[aria-pressed=\"true\"] .ic-f,.ic-btn.busy .ic-f{display:block}" +
    ".ic-btn{color:var(--ds-text,var(--text,#eef0ec))}" +
    ".ic-btn .mc-i,.ic-btn>span[aria-hidden=\"true\"]{display:grid;place-items:center;font-size:0;line-height:0}" +
    /* on = amber circle (round buttons) / amber tile (top bar) */
    "#btn-heat.ic-btn[aria-pressed=\"true\"],#btn-ghostpins.ic-btn[aria-pressed=\"true\"],.locate-btn.ic-btn.ic-on,.locate-btn.ic-btn.busy,.icon-btn.ic-btn.ic-on{" +
      "background:" + AMB + " !important;border-color:transparent !important;color:" + INK + " !important;" +
      "box-shadow:0 0 0 3px rgba(245,166,35,.22),0 2px 8px rgba(0,0,0,.45) !important}" +
    ".side-btn.ic-btn .side-ico{display:grid;place-items:center;width:32px;height:32px;margin:0 auto;border-radius:50%;font-size:0;line-height:0}" +
    ".side-btn.ic-btn .side-ico .ic{width:22px;height:22px}" +
    ".side-btn.ic-btn.ic-on .side-ico{background:" + AMB + ";color:" + INK + "}" +
    /* markers: white Fill glyph on the type colour, white ring */
    ".ic-t-pub{--ic-c:#E58A00}.ic-t-bar{--ic-c:#E8336F}.ic-t-nightclub{--ic-c:#7C4DFF}.ic-t-biergarten{--ic-c:#1F9D55}" +
    ".ic-t-hockey{--ic-c:#2B7BE4}.ic-t-fotboll{--ic-c:#2B7BE4}.ic-t-restaurant{--ic-c:#138A8A}.ic-t-cafe{--ic-c:#8D6346}" +
    ".ic-t-fast_food{--ic-c:#C8202A}.ic-t-arena{--ic-c:#5B6B7F}" +
    ".bar-ico.ic-mk{background:var(--ic-c) !important;border:2px solid #fff !important;color:#fff;font-size:0}" +
    ".bar-ico.ic-mk>svg.ic{width:14px;height:14px}" +
    ".cm .bar-ico.ic-mk{box-shadow:0 0 0 1px rgba(0,0,0,.35),0 1px 4px rgba(0,0,0,.6)}" +
    ".cm.cm-hot .bar-ico.ic-mk{box-shadow:0 0 0 2px var(--amber-2,#ffb43a),0 1px 6px rgba(0,0,0,.6)}" +
    ".cm.cm-lit .bar-ico.ic-mk{box-shadow:0 0 0 2px var(--green,#3ddc84),0 0 6px rgba(61,220,132,.55)}" +
    ".cm.cm-quiet .bar-ico.ic-mk{border-width:1.5px !important;opacity:.78;box-shadow:0 1px 2px rgba(0,0,0,.5)}" +
    ".cm.cm-quiet .bar-ico.ic-mk>svg.ic{width:10px;height:10px}" +
    ".pl-dot.ic-mk{background:var(--ic-c) !important;border:1.5px solid #fff !important;color:#fff;font-size:0;opacity:.86}" +
    ".pl-dot.ic-mk>svg.ic{width:10px;height:10px}" +
    ".ic-disc{display:grid;place-items:center;width:18px;height:18px;border-radius:50%;background:var(--ic-c);border:1.5px solid #fff;color:#fff;box-sizing:border-box}" +
    ".ic-disc>svg.ic{width:11px;height:11px}" +
    ".ap-pin.ap-quiet .ic-disc{width:16px;height:16px}.ap-pin.ap-quiet .ic-disc>svg.ic{width:10px;height:10px}";

  /* ---------- style (once) ---------- */
  function style() {
    if (!document.head || document.getElementById("ic-css")) return;
    var st = document.createElement("style"); st.id = "ic-css"; st.textContent = css; document.head.appendChild(st);
  }

  /* ---------- buttons: the class only (the "on" look below); glyphs are PNI ---------- */
  function decorate(b) { if (b && BTN[b.id] && !b.classList.contains("ic-btn")) b.classList.add("ic-btn"); }
  function decorateAll() { Object.keys(BTN).forEach(function (id) { decorate(document.getElementById(id)); }); }

  // "on" while the sheet a button opened is open
  var owner = null, ownerAt = 0;
  function sheetWatch() {
    var sh = document.getElementById("sheet"); if (!sh || !window.MutationObserver) return;
    document.addEventListener("click", function (e) {
      var b = e.target && e.target.closest && e.target.closest(".ic-btn");
      if (b && SHEET_BTN[b.id]) { owner = b; ownerAt = Date.now(); }
    }, true);
    function sync() {
      if (sh.hidden) { owner = null; document.querySelectorAll(".ic-btn.ic-on").forEach(function (x) { x.classList.remove("ic-on"); }); return; }
      if (owner && Date.now() - ownerAt < 2500) { owner.classList.add("ic-on"); owner = null; }
    }
    new MutationObserver(sync).observe(sh, { attributes: true, attributeFilter: ["hidden"] });
  }

  function init() {
    style(); decorateAll(); sheetWatch();
    // #btn-evs (evsheet.js) and any late button: watch <body> children only (cheap: markers live inside #map).
    if (window.MutationObserver && document.body) new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) { var x = ms[i].addedNodes[j]; if (x.id && BTN[x.id]) decorate(x); }
    }).observe(document.body, { childList: true });
  }
  window.ICONS = { type: type, barIco: barIco, placeDot: placeDot, disc: disc, decorate: decorateAll, _glyphs: {} };
  if (document.body) init(); else document.addEventListener("DOMContentLoaded", init);
})();
