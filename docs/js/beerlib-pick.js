/* PintsNow — BEERPICK: the "Vilken öl?" panel after ÖL! (owner I-160, lane bmui, 18 Dec 2026; plan/beermenu ux-review BM-01,
   BM-10, BM-11, BM-17, mock-pick.png). It takes the place of the old "Vilken sort?" strip: same place in the flow (after an
   accepted ÖL!), optional, and the ONE panel of that tap. js/barsplus.js keeps the gate (OLNU_STRIP), the history step, Esc and
   the map tap; this file paints the panel into barsplus's element (class bp-strip) and calls back through the host:
     host = { el, close(), kind(k, exact), plain(), favs: [{id, n, p, t, lk}], names: {kind: name}, icon(k), reopen(q) }
   Top to bottom: title "Vilken öl? valfritt" + ✕ (NO timer: BM-10, WCAG 2.2.1), search field + camera, "Senast du valde"
   (my beer now, my last picks, my favourites: js/mybeer.js recent()), "Valt här på <bar> ikväll" (3+ people, names only, A-Ö:
   MYBEER.tonight()), "Eller bara sorten" (the 10 kinds), "Hittar du inte din öl? Lägg till den" (PN.beeradd, lane bmadd2; the
   button only shows when that module is there). Typing = results in the panel (js/beerlib.js find(): EAN, typos, brewery,
   country) with "Välj" on each row; a tap on the row text opens the beer page in pick mode (BM-12).
   R-29 (I-167, picture designs/3): after ÖL! the panel starts as ONE SLIM LINE (host.slim): my last beer, two common kinds, "Sök", ✕. The
   map stays in view. "Sök" = host.full() = the panel below. The line loads no beer files.
   A pick: the panel closes and the ÖL! button shows the beer (js/mybeer.js). No toast and no medal call for an exact beer
   (BM-11: the button is the confirmation). Store builds: the same panel, no celebration.
   The ÖL! tap loads no beer files: the first rows come from this phone (olnu.beer.recent / favMini). The library (PN.beerlib)
   loads on the first letter or camera tap. CSS: docs/beerlib-pick.css (lazy, tokens only). Reduced motion: no slide.
   Tests: tests/e2e/bmui-pw.js, tests/unit/bmui.test.mjs. */
(function () {
  "use strict";
  var W = window, D = document;
  var KINDS = ["lager", "pilsner", "ipa", "apa", "stout", "vete", "ale", "sour", "alkfri", "annan"];
  var host = null, el = null, typeT = 0, lastQ = "", drag = null;

  function en() { return !!(W.I18N && W.I18N.lang === "en"); }
  function tl(sv, e) { return en() ? e : sv; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function ic(n, c) { try { return W.PNI && W.PNI.svg ? W.PNI.svg(n, c || "") : ""; } catch (e) { return ""; } }
  function M() { return W.MYBEER || null; }
  function LK() { return W.MYBEER_LOOK || null; }
  function lib() { return W.PN && PN.beerlib ? PN.beerlib().then(function (B) { return B.load().then(function () { return B; }); }) : Promise.reject(new Error("no lib")); }
  function canAdd() { return !!(W.PN && PN.beeradd && typeof PN.beeradd.open === "function"); }
  function reduced() { try { return W.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }

  /* ---------- the first screen (no library files) ---------- */
  function picHTML(x) {
    var lk = LK(), s = x.look && lk && lk.svg ? lk.svg(x.look) : "";
    if (x.p) return '<span class="bmp-pic"><img class="bp-fph" src="./data/beer/img/' + encodeURIComponent(x.id) + '.jpg" alt="" decoding="async">' + "</span>";
    return '<span class="bmp-pic bmp-art">' + (s || ic("beer")) + "</span>";
  }
  function cardHTML(x, cur) {
    var on = !!(cur && cur.id === x.id);
    return '<button type="button" class="bp-tc bp-fav bmp-card' + (on ? " same" : "") + '" data-bpf="' + esc(x.id) + '" aria-pressed="' + on + '" aria-label="' +
      esc(x.n + (x.sub ? ", " + x.sub : "")) + '">' + picHTML(x) + '<span class="bp-tn">' + esc(x.n) + "</span>" +
      (x.sub ? '<small class="bmp-sub">' + (x.fav ? ic("heart", "bmp-h") : "") + esc(x.sub) + "</small>" : "") + "</button>";
  }
  function dayWord(at) {
    var t = +at; if (!(t > 0)) return "";
    var d0 = new Date(); d0.setHours(6, 0, 0, 0); if (Date.now() < d0.getTime()) d0.setDate(d0.getDate() - 1);
    if (t >= d0.getTime()) return tl("I kväll", "Tonight");
    if (t >= d0.getTime() - 864e5) return tl("Igår", "Yesterday");
    try {
      if (t >= d0.getTime() - 6 * 864e5) { var w = new Date(t).toLocaleDateString(en() ? "en-GB" : "sv-SE", { weekday: "short" }).replace(".", ""); return w.charAt(0).toUpperCase() + w.slice(1); }
      return new Date(t).toLocaleDateString(en() ? "en-GB" : "sv-SE", { day: "numeric", month: "short" });
    } catch (e) { return ""; }
  }
  // my beer now, my last 8 different picks, then my favourites that are not in that list
  function mine() {
    var m = M(), cur = null, r = [], out = [], seen = {};
    try { cur = m && m.current(); r = m && m.recent ? m.recent() : []; } catch (e) {}
    var add = function (x) { if (!x || !x.id || seen[x.id]) return; seen[x.id] = 1; out.push(x); };
    if (cur) add({ id: cur.id, n: cur.n, t: cur.t, look: cur.look, p: 0, sub: tl("Min öl nu", "My beer now") });
    r.forEach(function (x) { add({ id: x.id, n: x.n, t: x.t, look: x.look, p: x.p, sub: dayWord(x.at) }); });
    (host.favs || []).forEach(function (f) { add({ id: f.id, n: f.n, t: f.t, look: f.lk || null, p: f.p, br: f.br, fav: 1, sub: tl("Favorit", "Favourite") }); });
    if (cur) { var c0 = out[0]; r.forEach(function (x) { if (x.id === c0.id && x.p) c0.p = 1; }); (host.favs || []).forEach(function (f) { if (f.id === c0.id && f.p) c0.p = 1; }); }
    return { cur: cur, l: out };
  }
  function kindsHTML() {
    var names = host.names || {};
    return '<section class="bmp-sec" aria-label="' + esc(tl("Eller bara sorten", "Or just the kind")) + '"><h3 class="bp-st-lbl">' + esc(tl("Eller bara sorten", "Or just the kind")) + "</h3>" +
      '<div class="bp-st-chips bmp-kinds">' + KINDS.map(function (k) {
        return '<button type="button" class="bp-tc' + (k === host.last ? " bmp-last" : "") + '" data-bpt="' + k + '">' + (host.icon ? host.icon(k) : "") + '<span class="bp-tn">' + esc(names[k] || k).replace("/", "/<wbr>") + "</span></button>";
      }).join("") + "</div></section>";
  }
  function addHTML(q, cls) {
    return canAdd() ? '<button type="button" class="bmp-add' + (cls ? " " + cls : "") + '" data-bmp-add="1">' + ic("plus") + "<span>" +
      esc(q ? tl("Inte i listan? Lägg till på 2 tryck", "Not in the list? Add it in 2 taps") : tl("Hittar du inte din öl? Lägg till den", "Can't find your beer? Add it")) + "</span></button>" : "";
  }
  function homeHTML() {
    var my = mine(), h = "";
    if (my.l.length || my.cur) {
      var onlyFav = my.l.every(function (x) { return x.fav; }), lbl = onlyFav ? tl("Dina favoriter", "Your favourites") : tl("Senast du valde", "You picked lately");
      h += '<section class="bp-st-fav bmp-sec" role="group" aria-label="' + esc(lbl) + '"><h3 class="bp-st-lbl">' + esc(lbl) + (onlyFav ? "" : "<em>" + esc(tl("1 tryck", "1 tap")) + "</em>") + "</h3>" +
        '<div class="bp-st-chips bmp-rail">' +
        (my.cur ? '<button type="button" class="bp-tc bp-plain bmp-card bmp-plain" data-bpplain="1"><span class="bmp-pic bmp-art">' + ic("beer") + '</span><span class="bp-tn">' +
          esc(tl("Vanlig ", "Plain ") + (W.I18N && I18N.t ? I18N.t("beer") : "ÖL!")) + "</span></button>" : "") +
        my.l.map(function (x) { return cardHTML(x, my.cur); }).join("") + "</div></section>";
    }
    h += '<div class="bmp-tonight" hidden></div>' + kindsHTML() + addHTML("");
    return h;
  }
  // R-29: the slim line. My beer now, else my last pick, else my first favourite; no beer yet = three kinds.
  function lineHTML() {
    var my = mine().l[0], names = host.names || {}, ks = ["lager", "ipa", "pilsner"];
    if (host.last && host.last !== "annan" && ks.indexOf(host.last) < 0) ks.unshift(host.last);   // the kind that I picked last
    ks = ks.slice(0, my ? 2 : 3);
    return '<div class="bmp-line"><div class="bmp-lh"><span class="bmp-lt">' + esc(tl("Vilken öl?", "Which beer?")) + '</span><button type="button" class="bp-st-x bmp-lx" aria-label="' + esc(tl("Stäng", "Close")) + '">' + ic("x") + "</button></div>" +
      '<div class="bmp-lr">' + (my ? '<button type="button" class="bmp-lc bmp-lmy" data-bpf="' + esc(my.id) + '"><span>' + esc(my.n) + "</span></button>" : "") +
      ks.map(function (k) { return '<button type="button" class="bmp-lc" data-bpt="' + k + '"><span>' + esc(names[k] || k) + "</span></button>"; }).join("") +
      '<button type="button" class="bmp-lc bmp-ls" data-bmp-full="1" aria-label="' + esc(tl("Sök eller välj en annan sort", "Search or pick another kind")) + '">' + ic("search") + "<span>" + esc(tl("Sök", "Search")) + "</span></button></div></div>";
  }
  function paint(q) {
    var title = tl("Vilken öl?", "Which beer?");
    el.classList.toggle("bp-slim", !!host.slim);
    el.setAttribute("role", host.slim ? "group" : "dialog"); el.setAttribute("aria-label", title);
    if (host.slim) { el.innerHTML = lineHTML(); return; }
    el.innerHTML = '<div class="bmp-grab" aria-hidden="true"><i></i></div>' +
      '<div class="bp-st-head bmp-head"><h2 class="bmp-t">' + esc(title) + " <small>" + esc(tl("valfritt", "optional")) + '</small></h2><button type="button" class="bp-st-x" aria-label="' +
      esc(tl("Stäng", "Close")) + '">' + (W.PNI && W.PNI.has && W.PNI.has("x") ? W.PNI.svg("x", "bp-st-xi") : "") + "</button></div>" +
      '<div class="bmp-sf">' + ic("search", "bmp-si") + '<input class="bmp-q" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="' +
      esc(tl("Sök öl, bryggeri eller streckkod", "Search beer, brewery or barcode")) + '" placeholder="' + esc(tl("Sök öl, bryggeri eller streckkod", "Search beer, brewery or barcode")) + '">' +
      '<button type="button" class="bmp-cam" data-bmp-cam="1" aria-label="' + esc(tl("Skanna streckkoden", "Scan the barcode")) + '">' + ic("camera") + "</button></div>" +
      '<div class="bmp-body"><div class="bmp-home">' + homeHTML() + '</div><div class="bmp-res" aria-live="polite" hidden></div></div>';
    [].forEach.call(el.querySelectorAll(".bp-fph"), function (im) { im.addEventListener("error", function () { var p = im.parentNode; im.remove(); if (p) { p.classList.add("bmp-art"); p.innerHTML = ic("beer"); } }); });
    tonight();
    if (q) { var i = el.querySelector(".bmp-q"); i.value = q; onType(true); }
  }

  /* ---------- "Valt här på <bar> ikväll" (BM-08): 3+ people, names only, A-Ö ---------- */
  function tonight() {
    var T = null; try { T = M() && M().tonight ? M().tonight() : null; } catch (e) {}
    if (!T || !T.ids.length) return;
    var box = el, gen = box.__bmp;
    lib().then(function (B) {
      if (el !== box || box.__bmp !== gen) return;
      var d = B.data(), l = T.ids.map(function (id) { return d.byId[id]; }).filter(Boolean).sort(function (a, b) { return a._nm < b._nm ? -1 : 1; });
      var slot = el.querySelector(".bmp-tonight"); if (!slot || !l.length) return;
      var lbl = tl("Valt här på " + T.bar.name + " ikväll", "Picked here at " + T.bar.name + " tonight");
      slot.innerHTML = '<section class="bmp-sec" role="group" aria-label="' + esc(lbl) + '"><h3 class="bp-st-lbl">' + esc(lbl) + '</h3><div class="bp-st-chips bmp-rail">' +
        l.map(function (b) { return cardHTML({ id: b.id, n: b.name, t: B.kindOf(b), look: B.lookOf(b), p: b.photo ? 1 : 0, sub: B.h.styleName(b.style) || "" }, null); }).join("") + "</div></section>";
      slot.hidden = false;
    }, function () {});
  }

  /* ---------- search in the panel (BM-04 engine in js/beerlib.js) ---------- */
  function rowHTML(B, b) {
    var cc = /^[A-Z]{2}$/.test(b.country || "") ? b.country : "", st = B.h.styleName(b.style), a = B.h.abvText(b);
    var sub = (cc ? B.flag(cc) + esc(B.ccName(cc)) : "") + [b.brewery && !cc ? b.brewery : "", st, a].filter(Boolean).map(function (x, i) { return (i || cc ? " · " : "") + esc(x); }).join("");
    return '<div class="bmp-row"><button type="button" class="bmp-rt" data-bmp-open="' + esc(b.id) + '">' + B.h.pic(b) + "<span><b>" + esc(b.name) + "</b><small>" + sub + "</small></span></button>" +
      '<button type="button" class="bmp-v" data-bmp-pick="' + esc(b.id) + '" aria-label="' + esc(tl("Välj ", "Pick ") + b.name) + '">' + esc(tl("Välj", "Pick")) + "</button></div>";
  }
  function results(B, q) {
    var res = el && el.querySelector(".bmp-res"); if (!res) return;
    var f = B.find(q), l = f.rows.slice(0, 20), h = "";
    if (l.length) {
      var head = f.ean ? tl("Streckkoden", "The barcode") : !f.strong ? tl("Menade du …", "Did you mean …") : tl("Öl", "Beers");
      h += '<h3 class="bp-st-lbl">' + esc(head) + (f.strong || f.ean ? "" : "<em>" + esc(tl("stavfel ok", "typos ok")) + "</em>") + "</h3>" + l.map(function (b) { return rowHTML(B, b); }).join("");
    } else {
      h += '<p class="bmp-none">' + esc(f.ean ? tl("Ingen öl med den streckkoden än.", "No beer with that barcode yet.") : tl("Ingen öl med det namnet än.", "No beer with that name yet.")) + "</p>";
    }
    h += addHTML(q, "bmp-add-q");
    res.innerHTML = h;
    B.h.fixPics(res);
    B.more(q, function () { if (el && lastQ === q) results(B, q); });
  }
  function onType(now) {
    var i = el && el.querySelector(".bmp-q"); if (!i) return;
    var q = String(i.value || "").trim(), home = el.querySelector(".bmp-home"), res = el.querySelector(".bmp-res");
    lastQ = q;
    clearTimeout(typeT);
    if (!q) { home.hidden = false; res.hidden = true; res.innerHTML = ""; return; }
    home.hidden = true; res.hidden = false;
    if (!res.firstChild) res.innerHTML = '<p class="bmp-none" role="status">' + esc(tl("Laddar ölen …", "Loading the beers …")) + "</p>";
    typeT = setTimeout(function () {
      lib().then(function (B) { if (el && lastQ === q) results(B, q); }, function () {
        if (el && lastQ === q) res.innerHTML = '<p class="bmp-none">' + esc(tl("Ölen gick inte att ladda. Kolla nätet.", "Could not load the beers. Check the network.")) + "</p>" + addHTML(q, "bmp-add-q");
      });
    }, now ? 0 : 150);
  }

  /* ---------- picks ---------- */
  // an exact beer: my beer now (the ÖL! button shows it) + its kind for the server (set_beer_type). No toast (BM-11).
  function pickBeer(x) {
    var m = M();
    try { if (m) m.pick({ id: x.id, n: x.n, t: x.t, look: x.look || null, br: x.br || "", p: x.p ? 1 : 0 }); } catch (e) {}
    host.kind(KINDS.indexOf(x.t) >= 0 ? x.t : "annan", true);
  }
  function pickLib(B, b) { pickBeer({ id: b.id, n: b.name, t: B.kindOf(b), look: B.lookOf(b), br: b.brewery, p: b.photo ? 1 : 0 }); }
  function pickId(id) { lib().then(function (B) { var b = B.data().byId[id]; if (b) pickLib(B, b); }, function () {}); }
  // after barsplus's own history step went back: then the next screen may push its own
  function afterBack(fn) {
    var done = false, go = function () { if (done) return; done = true; W.removeEventListener("popstate", go); setTimeout(fn, 0); };
    W.addEventListener("popstate", go); setTimeout(go, 450);
  }
  // the beer page from a result row: pick mode ("Jag dricker den här" = the one amber button); back (‹) = this panel again
  function openBeer(id) {
    var q = lastQ, h = host;
    lib().then(function (B) {
      h.close();
      afterBack(function () {
        try { if (W.SHEETNAV && W.SHEETNAV.from && h.reopen) W.SHEETNAV.from(function () { h.reopen(q); }); } catch (e) {}
        B.beer(id, { pick: function (b) { try { if (W.PN && PN.closeSheet) PN.closeSheet(); } catch (e) {} host = h; pickLib(B, b); } });
      });
    }, function () {});
  }
  function add() {
    var q = lastQ, h = host, ean = /^[0-9]{8,14}$/.test(q.replace(/\s+/g, "")) ? q.replace(/\s+/g, "") : "";
    h.close();
    afterBack(function () {
      try {
        PN.beeradd.open({ q: ean ? "" : q, ean: ean, from: "pick", onPick: function (b) {
          var k = b && KINDS.indexOf(b.s) >= 0 ? b.s : "annan"; host = h; h.kind(k, true);   // the add form already set my beer now
        } });
      } catch (e) {}
    });
  }
  // the camera: the beer scanner (js/beerscan.js, lazy; lane bmadd2 adds the iPhone reader). A hit picks at once (3 taps: ÖL!, camera, hit).
  function lazyRef(re, sel, attr, def) {
    var n = null; try { n = [].filter.call(D.querySelectorAll(sel), function (x) { return re.test(x.getAttribute(attr) || ""); })[0]; } catch (e) {}
    return n ? n.getAttribute(attr) : def;
  }
  function scan() {
    var ld = W.PN && PN.load, h = host; if (!ld) return;
    var href = lazyRef(/beerscan\.css/, 'link[rel="x-lazy-css"],link[rel="stylesheet"]', "href", "./beerscan.css");
    if (!D.querySelector('link[rel="stylesheet"][href="' + href + '"]')) { var l = D.createElement("link"); l.rel = "stylesheet"; l.href = href; D.head.appendChild(l); }
    Promise.all([lib(), ld(lazyRef(/js\/beerscan-match\.js/, 'script[type="text/x-lazy"]', "src", "./js/beerscan-match.js"), { test: function () { return !!W.BEERSCAN_MATCH; } })
      .then(function () { return ld(lazyRef(/js\/beerscan\.js/, 'script[type="text/x-lazy"]', "src", "./js/beerscan.js"), { test: function () { return !!W.BEERSCAN; } }); })]).then(function (r) {
      if (!W.BEERSCAN) return;
      W.BEERSCAN.open({ openBeer: function (id) { var b = r[0].data().byId[id]; W.BEERSCAN.close(function () { if (b) { host = h; pickLib(r[0], b); } }); },
        back: function () {}, fill: function (q) { if (!el) return; var i = el.querySelector(".bmp-q"); if (i) { i.value = q || ""; onType(true); try { i.focus({ preventScroll: true }); } catch (e) {} } } });
    }, function () { try { if (W.PN && PN.toast) PN.toast(tl("Skannern gick inte att ladda. Försök igen.", "Could not load the scanner. Try again."), { err: true }); } catch (e) {} });
  }

  /* ---------- taps, drag down to close (BM-17) ---------- */
  function onClick(e) {
    var t = e.target && e.target.closest ? e.target : null; if (!t) return;
    var x;
    if (t.closest(".bp-st-x")) { host.close(); return; }
    if (t.closest("[data-bmp-full]")) { host.full(); return; }
    if (t.closest("[data-bpplain]")) { host.plain(); return; }
    if ((x = t.closest("[data-bpf]"))) {
      var id = x.getAttribute("data-bpf"), my = mine().l.filter(function (y) { return y.id === id; })[0];
      if (my) pickBeer(my); else pickId(id);
      return;
    }
    if ((x = t.closest("[data-bpt]"))) { host.kind(x.getAttribute("data-bpt"), false); return; }
    if ((x = t.closest("[data-bmp-pick]"))) { pickId(x.getAttribute("data-bmp-pick")); return; }
    if ((x = t.closest("[data-bmp-open]"))) { openBeer(x.getAttribute("data-bmp-open")); return; }
    if (t.closest("[data-bmp-add]")) { add(); return; }
    if (t.closest("[data-bmp-cam]")) scan();
  }
  function onStart(e) {
    if (!e.touches || e.touches.length !== 1 || !e.target.closest || !e.target.closest(".bmp-grab,.bmp-head")) { drag = null; return; }
    drag = { y: e.touches[0].clientY, dy: 0 };
  }
  function onMove(e) {
    if (!drag || !e.touches) return;
    drag.dy = Math.max(0, e.touches[0].clientY - drag.y);
    if (!reduced()) el.style.transform = "translateY(" + drag.dy + "px)";
  }
  function onEnd() {
    if (!drag) return;
    var dy = drag.dy; drag = null; el.style.transform = "";
    if (dy > 80) host.close();
  }

  /* ---------- open ---------- */
  function cssReady() {
    var href = lazyRef(/beerlib-pick\.css/, 'link[rel="x-lazy-css"],link[rel="stylesheet"]', "href", "./beerlib-pick.css");
    var l = D.querySelector('link[rel="stylesheet"][href="' + href + '"]');
    if (l) return l.__bmpP || Promise.resolve();
    l = D.createElement("link"); l.rel = "stylesheet"; l.href = href;
    l.__bmpP = new Promise(function (res) { l.onload = res; l.onerror = res; setTimeout(res, 1500); });
    D.head.appendChild(l);
    return l.__bmpP;
  }
  function open(h, q) {
    host = h; el = h.el; lastQ = "";
    el.__bmp = (el.__bmp | 0) + 1;
    el.classList.add("bmp"); el.classList.remove("hud-panel");
    paint(q || "");
    if (!el.__bmpOn) {
      el.__bmpOn = 1;
      el.addEventListener("click", function (e) { if (host && el.classList.contains("bmp")) onClick(e); });
      el.addEventListener("input", function (e) { if (e.target && e.target.classList && e.target.classList.contains("bmp-q")) onType(false); });
      el.addEventListener("touchstart", onStart, { passive: true });
      el.addEventListener("touchmove", onMove, { passive: true });
      el.addEventListener("touchend", onEnd); el.addEventListener("touchcancel", onEnd);
    }
  }
  W.BEERPICK = { open: open, css: cssReady, _mine: function () { return host ? mine() : null; }, _dayWord: dayWord };
  if (W.PN) PN.mod("BEERPICK");
})();
