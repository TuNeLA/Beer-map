/* Öl Nu — 🔙 SHEETNAV (owner 2026-11-07, Android feedback): back goes ONE step, the grab handle works.
   1. A history stack for the ONE app sheet (#sheet). Every level gets a history.pushState entry, so the Android
      back gesture / button (popstate) goes back one step: sub-view → previous sheet → close the sheet → only then
      leave the app. Levels:
        base   the sheet is open (back = close it)
        sheet  a sheet that replaced an open sheet (back = open the previous sheet again: its title + build are
               kept, plus its gpage view (data-gv) and scroll position)
        sub    an in-place sub-view: gpage "+" / "⋯" (data-gv ≠ home, seen with a MutationObserver) or a module
               panel (SHEETNAV.sub(undo) → done()). Back = undo.
        popup  a Leaflet bar sheet (.leaflet-popup) while #sheet is closed (back = close the popup).
      Replace rules in app.js openSheet (hook willOpen): same title = refresh in place (no level); a tab tap
      ([role=tab], .tabs/.seg button) = in place; the title of an earlier level = back to that level (Avbryt/Klar →
      Grupper); else a new "sheet" level.
   2. The ← / ‹ buttons at the top of sub-views: a capture click listener marks "back intent". If that click then
      opens a sheet (most of them call A.showGroups()) or closes it, the sheet goes back ONE level instead. Their own
      clean-up code still runs.
   3. Grab handle: drag the grip or the sheet head down → the sheet follows; release past 28 % of its height or
      fast (≥ 0.55 px/ms) → it slides away and closes; else it springs back. Up = rubber band (no half state).
   4. #sheet gets .sn-tall when it holds the Grupper | Vänner | Inkorg tabs → one constant height (ux3.css).
   app.js hooks (patch ux3/01): willOpen(title, build, opts, isOpen) → null | [title, build, opts]; didOpen(title,
   build, opts); willClose(reason) → true = handled (went back a step); didClose().
   5. I-139: from(reopen) = the next fresh open came from a panel outside the sheet; its bottom level "ext" goes back to it.
   6. R-64 (26 Dec 2026): ONE owner of the browser history. No other file calls pushState / back / go. A full-screen panel, a
      game or a small menu that Android back must close asks for a layer: var lay = SHEETNAV.layer(onBack, "name"). Back calls
      onBack() (return true = stay open, e.g. "Lämna spelet?"); the panel calls lay.done() when it closes by itself.
      How: the app has N steps open (levels + layers), the browser stands on step `pos`. sync() moves the browser to N. history.go()
      is slow (async): while one move is on its way, nothing else touches the history; when it lands, sync() looks again. Before, a
      close + open within 80 ms pushed a new step in the middle of the move, and Back then left the app.
   Public: window.SHEETNAV = { init, willOpen, didOpen, willClose, didClose, back, layer, sub, from, depth, retitle, _levels, _nav }. */
(function () {
  "use strict";
  var A = null;
  var levels = [], cur = null;            // cur = [title, build, opts] of the sheet on screen
  var replay = false, closingNav = false;
  var backIntent = false, tabIntent = false, restoring = false;
  function $(id) { return document.getElementById(id); }
  function sheet() { return $("sheet"); }
  function sbody() { return $("sheet-body"); }
  function isOpen() { var s = sheet(); return !!(s && !s.hidden); }

  /* ---------- the one owner of the browser history (R-64) ---------- */
  var layers = [], seq = 0;               // open panels outside the sheet; n = the order in which things opened
  var pos = 0, moving = null, popping = false, laterT = null;   // pos = the step the browser stands on; moving = { to, at, t }
  var MOVE_MS = 2500;                     // a browser that never answers a move: look at history.state and go on
  function hstate() { try { return history.state; } catch (e) { return null; } }
  function step(st) { return st && typeof st.olnuNav === "number" ? st.olnuNav : null; }
  function want() { return levels.length + layers.length; }
  function stamp(n) {   // other files clean the address with replaceState(null): the number must be there before the next push
    var st = hstate(), o = {}; if (step(st) === n) return;
    Object.keys(st || {}).forEach(function (k) { o[k] = st[k]; }); o.olnuNav = n;
    try { history.replaceState(o, ""); } catch (e) {}
  }
  function sync() {
    if (moving || popping) return;
    if (want() > pos) {
      stamp(pos);
      while (pos < want()) { try { history.pushState({ olnuNav: pos + 1 }, ""); } catch (e) { return; } pos++; }
    } else if (want() < pos && !laterT) laterT = setTimeout(shrink, 0);   // a close + open in one task costs no move at all
  }
  function shrink() {
    laterT = null;
    if (moving || popping || want() >= pos) { sync(); return; }
    stamp(pos);
    moving = { to: want(), at: Date.now(), t: setInterval(look, 200) };
    try { history.go(moving.to - pos); } catch (e) { landed(pos); }
  }
  function look() {   // no popstate (yet): did the browser arrive without telling?
    if (!moving) return;
    var d = step(hstate());
    if (d === moving.to) landed(d); else if (Date.now() - moving.at > MOVE_MS) landed(d == null ? moving.to : d);
  }
  function landed(d) { clearInterval(moving.t); moving = null; pos = d; sync(); }
  function top() {
    var a = levels[levels.length - 1], b = layers[layers.length - 1];
    return !a ? b : !b ? a : b.n > a.n ? b : a;
  }
  function add(lv) { lv.n = ++seq; levels.push(lv); return lv; }
  function reset(lv) { lv.n = ++seq; levels = [lv]; }
  // Something outside the sheet that Back must close. onBack() === true: it stays open (its step comes back).
  function layer(onBack, name) {
    var l = { kind: "layer", name: name || "", onBack: onBack, n: ++seq };
    layers.push(l); sync();
    return { done: function () { var i = layers.indexOf(l); if (i >= 0) { layers.splice(i, 1); sync(); } } };
  }
  window.addEventListener("popstate", function (e) {
    var d = step(e.state);
    if (d == null) { stamp(pos); return; }   // a #link in the page made its own step: not ours
    var to = moving ? moving.to : -1;
    if (moving) { clearInterval(moving.t); moving = null; }
    pos = d;
    if (to >= 0 && d >= to) { sync(); return; }   // our own move
    var n = Math.min(want(), 20) - d; popping = true;   // the user's Back (or a long press: several steps)
    while (n-- > 0 && want() > 0) {
      var t = top();
      if (t.kind !== "layer") { back(); continue; }
      layers.splice(layers.indexOf(t), 1);
      var stay = false; try { stay = t.onBack && t.onBack() === true; } catch (x) {}
      if (stay) { t.n = ++seq; layers.push(t); break; }
    }
    popping = false; sync();
  });

  function gvWrap() { var b = sbody(); return b ? b.querySelector("[data-gv]") : null; }
  function topLevel() { return levels[levels.length - 1] || null; }

  /* ---------- open / close hooks (from app.js) ---------- */
  function willOpen(title, build, opts, open) {
    if (replay) return null;
    var ext = takeFrom();
    if (!open) {
      reset(ext ? { kind: "ext", reopen: ext } : { kind: "base" }); sync();   // I-139: "ext" remembers the panel it came from
      return null;
    }
    if (levels.length === 0) { reset({ kind: "base" }); sync(); }   // opened before this module started
    if (backIntent) {
      backIntent = false;
      while (levels.length > 1 && topLevel().kind === "sub") levels.pop();
      sync();
      if (levels.length > 1 && topLevel().kind === "sheet") {
        var lv = levels.pop();
        pendingRestore = lv;
        var o = {}; Object.keys(lv.entry[2] || {}).forEach(function (k) { o[k] = lv.entry[2][k]; }); o.now = true;
        return [lv.entry[0], lv.entry[1], o];
      }
      return null;   // nothing to go back to: the button does what it says, in place
    }
    if (tabIntent || same(cur, title, build)) {
      // In place: a tab or a refresh of the same sheet. Its own sub-views end.
      while (levels.length > 1 && topLevel().kind === "sub") levels.pop();
      sync();
      return null;
    }
    for (var i = levels.length - 1; i >= 1; i--) {
      if (levels[i].kind === "sheet" && same(levels[i].entry, title, build)) {
        levels.length = i; sync();
        return null;
      }
    }
    // ds58: a finished form (name, create, join) is not a screen to go back to: the next sheet replaces it
    if (cur && FORMS.test(String(cur[0] || ""))) { cur = null; return null; }
    if (cur) {
      var w = gvWrap(), b = sbody();
      add({ kind: "sheet", entry: cur, gv: w ? w.getAttribute("data-gv") : null, scroll: b ? b.scrollTop : 0 });
      sync();
    }
    return null;
  }
  var pendingRestore = null;
  var FORMS = /^(Ditt namn( \(anropssignal\))?|Your name( \(callsign\))?|Byt namn|Change name|Skapa grupp|Create group|Gå med|Join)$/;   // ds58
  // The same sheet again = same title AND the same build code (a refresh). Same title, other code = a new view
  // (the group page and its member list are both called by the group's name).
  function src(f) { try { return f.__snSrc || (f.__snSrc = String(f)); } catch (e) { return ""; } }
  function same(entry, title, build) { return !!entry && entry[0] === title && src(entry[1]) === src(build); }
  function didOpen(title, build, opts) {
    cur = [title, build, opts || {}];
    var s = sheet(), b = sbody();
    if (s && b) s.classList.toggle("sn-tall", !!b.querySelector(".inv-tabs, :scope > .tabs.pf-tabs"));   // d-profile: Profil | Inställningar and its pages too (one height)
    if (pendingRestore) { var lv = pendingRestore; pendingRestore = null; restore(lv); }
    watchGv();
  }
  // Back on a sheet level: its gpage view and scroll come back; the sub level under it points at the new wrap.
  function restore(lv) {
    var tries = 0;
    (function go() {
      var w = gvWrap(), b = sbody();
      if (lv.gv && lv.gv !== "home") {
        if (!w && tries++ < 8) { setTimeout(go, 60); return; }
        if (w) {
          restoring = true;
          try { if (window.GPAGE && window.GPAGE.view) window.GPAGE.view(w, lv.gv); else w.setAttribute("data-gv", lv.gv); } catch (e) {}
          setTimeout(function () { restoring = false; }, 0);
          var t = topLevel(); if (t && t.kind === "sub" && !t.undo) t.wrap = w;
        }
      }
      if (b && lv.scroll) setTimeout(function () { try { b.scrollTop = lv.scroll; } catch (e) {} }, 30);
    })();
  }
  function willClose() {
    if (closingNav) return false;
    if (backIntent && levels.length > 1) { backIntent = false; back(); return true; }
    return false;
  }
  function didClose() {
    var s = sheet(); if (s) s.classList.remove("sn-tall");
    cur = null;
    levels = closingNav ? [] : levels.filter(function (l) { return l.kind === "popup"; });
    sync();
  }

  /* ---------- I-139: a sheet opened from a panel OUTSIDE the sheet ---------- */
  // The search panel's Öl tab and the person card are not #sheet: a beer or style page opened from them started a fresh stack
  // with only ✕ (owner 21 Nov: "Why is there no back button when viewing a beer"). The panel calls from(reopen) just before it
  // opens the sheet; that open's bottom level is then "ext": back (‹, Android back) closes the sheet and calls reopen() =
  // the panel again, as it was. ✕ still closes everything. The mark lives FROM_MS (the page may wait for its data files).
  var fromNext = null, FROM_MS = 4000;
  function from(reopen) { fromNext = typeof reopen === "function" ? { fn: reopen, at: Date.now() } : null; }
  function takeFrom() {
    var f = fromNext; fromNext = null;
    return f && Date.now() - f.at < FROM_MS ? f.fn : null;
  }

  /* ---------- one step back ---------- */
  function back() {
    var t = levels.pop();
    if (!t) return false;
    if (t.kind === "sub") {
      restoring = true;
      try {
        if (t.undo) t.undo();
        else {
          var w = t.wrap && document.body.contains(t.wrap) ? t.wrap : gvWrap();
          if (w) { if (window.GPAGE && window.GPAGE.view) window.GPAGE.view(w, "home"); else w.setAttribute("data-gv", "home"); }
        }
      } catch (e) {}
      setTimeout(function () { restoring = false; }, 0);
    } else if (t.kind === "sheet") {
      var o = {}; Object.keys(t.entry[2] || {}).forEach(function (k) { o[k] = t.entry[2][k]; }); o.now = true;
      replay = true;
      try { A.openSheet(t.entry[0], t.entry[1], o); } catch (e) {}
      replay = false;
      restore(t);
    } else if (t.kind === "base" || t.kind === "ext") {
      closingNav = true;
      try { A.closeSheet("cancel"); } catch (e) {}
      closingNav = false;
      if (t.kind === "ext") setTimeout(function () { try { t.reopen(); } catch (e) {} }, 0);
    } else if (t.kind === "popup") {
      try { if (A.map && A.map.closePopup) A.map.closePopup(); } catch (e) {}
    }
    sync();
    return true;
  }

  /* ---------- sub-views ---------- */
  // Generic: a module panel inside the sheet. Returns done() for when the panel closes by itself.
  function sub(undo) {
    if (!isOpen()) return function () {};
    if (levels.length === 0) reset({ kind: "base" });
    var lv = add({ kind: "sub", undo: undo }); sync();
    return function done() {
      var i = levels.indexOf(lv); if (i < 0) return;
      levels.splice(i, 1); sync();
    };
  }
  var gvObs = null;
  function watchGv() {
    var b = sbody(); if (gvObs || !b || !window.MutationObserver) return;
    gvObs = new MutationObserver(function (ms) {
      if (restoring || !isOpen()) return;
      ms.forEach(function (m) {
        var w = m.target, v = w.getAttribute("data-gv"), old = m.oldValue;
        if (old == null || v === old) return;
        if (v !== "home" && old === "home") { add({ kind: "sub", wrap: w }); sync(); }
        else if (v === "home") {
          var t = topLevel();
          if (t && t.kind === "sub" && !t.undo) { levels.pop(); sync(); }
        }
      });
    });
    gvObs.observe(b, { subtree: true, attributes: true, attributeFilter: ["data-gv"], attributeOldValue: true });
  }

  /* ---------- back / tab intent (capture, before the buttons' own handlers) ---------- */
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target : null; if (!t) return;
    var s = sheet(); if (!s || !s.contains(t)) return;
    var b = t.closest("button, [role=button], a"); if (!b) return;
    var txt = String(b.textContent || "").trim();
    if (/^[←‹]/.test(txt) || b.classList.contains("g-back")) {
      backIntent = true; setTimeout(function () { backIntent = false; }, 0);
    } else if (b.closest("[role=tab], [role=tablist], .tabs, .seg, .tt-bar")) {
      tabIntent = true; setTimeout(function () { tabIntent = false; }, 0);
    }
  }, true);

  /* ---------- grab handle: drag down to close ---------- */
  function reduced() { try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
  function initDrag() {
    var s = sheet(); if (!s) return;
    var st = null;
    s.addEventListener("pointerdown", function (e) {
      if (e.button > 0 || !isOpen()) return;
      var t = e.target; if (!t || !t.closest) return;
      if (!t.closest(".sheet-grip, .sheet-head") || t.closest("button, a, input, select, textarea")) return;
      if (s.hasAttribute("data-pn-drag")) return;   // d3smooth: pnui.js drags the sheet (grip + content, snap points, spring)
      st = { id: e.pointerId, y0: e.clientY, dy: 0, h: s.getBoundingClientRect().height || 400, pts: [[e.timeStamp || Date.now(), e.clientY]], moved: false };
      try { s.setPointerCapture(e.pointerId); } catch (x) {}
    });
    s.addEventListener("pointermove", function (e) {
      if (!st || e.pointerId !== st.id) return;
      var dy = e.clientY - st.y0;
      if (!st.moved && Math.abs(dy) < 4) return;
      if (!st.moved) { st.moved = true; s.classList.add("sn-drag"); s.style.animation = "none"; }   // grip-noreplay: no smSheetIn replay at release
      st.dy = dy;
      var y = dy > 0 ? dy : -Math.pow(-dy, 0.7);   // up: rubber band
      s.style.transform = "translateY(" + y + "px)";
      var bd = $("backdrop"); if (bd) bd.style.opacity = String(Math.max(0.15, 1 - Math.max(0, dy) / st.h));
      st.pts.push([e.timeStamp || Date.now(), e.clientY]); if (st.pts.length > 6) st.pts.shift();
      e.preventDefault();
    });
    function end(e) {
      if (!st || (e && e.pointerId !== st.id)) return;
      var x = st; st = null;
      try { s.releasePointerCapture(x.id); } catch (er) {}
      if (!x.moved) return;
      var p0 = x.pts[0], p1 = x.pts[x.pts.length - 1], dt = Math.max(1, p1[0] - p0[0]), v = (p1[1] - p0[1]) / dt;
      var bd = $("backdrop");
      var close = x.dy > x.h * 0.28 || (v > 0.55 && x.dy > 24);
      s.classList.remove("sn-drag");
      if (close) {
        var ms = reduced() ? 0 : Math.max(90, Math.min(220, (x.h - x.dy) / Math.max(v, 1.2)));
        s.style.transition = "transform " + ms + "ms cubic-bezier(.2,.7,.4,1)";
        s.style.transform = "translateY(" + (x.h + 40) + "px)";
        if (bd) { bd.style.transition = "opacity " + ms + "ms linear"; bd.style.opacity = "0"; }
        setTimeout(function () {
          s.hidden = true;   // no slide-down ghost: the sheet is already gone
          try { A.closeSheet("cancel"); } catch (er) {}
          s.style.transition = ""; s.style.transform = "";
          if (bd) { bd.style.transition = ""; bd.style.opacity = ""; }
        }, ms + 10);
      } else {
        s.style.transition = reduced() ? "none" : "transform var(--m-4) var(--e-spring)";
        s.style.transform = "";
        if (bd) { bd.style.transition = "opacity var(--m-4) var(--e-lin)"; bd.style.opacity = ""; }
        setTimeout(function () { s.style.transition = ""; if (bd) bd.style.transition = ""; }, 260);
      }
    }
    s.addEventListener("pointerup", end);
    s.addEventListener("pointercancel", end);
    // grip-noreplay: the next open of the sheet animates in again.
    try { new MutationObserver(function () { if (s.hidden && s.style.animation) s.style.animation = ""; }).observe(s, { attributes: true, attributeFilter: ["hidden"] }); } catch (e) {}
  }

  /* ---------- Leaflet bar sheet (popup) while #sheet is closed ---------- */
  function initPopup() {
    var m = A && A.map; if (!m || !m.on) return;
    m.on("popupopen", function () {
      if (isOpen()) return;
      var t = topLevel(); if (t && t.kind === "popup") return;
      if (levels.length) return;
      add({ kind: "popup" }); sync();
    });
    m.on("popupclose", function () {
      setTimeout(function () {
        var t = topLevel(); if (!t || t.kind !== "popup") return;
        if (document.querySelector(".leaflet-popup")) return;   // a redraw reopened it
        levels.pop(); sync();
      }, 160);
    });
  }

  window.SHEETNAV = {
    init: function (api) { A = api; initDrag(); try { initPopup(); } catch (e) {} watchGv(); },
    willOpen: willOpen, didOpen: didOpen, willClose: willClose, didClose: didClose,
    back: back, layer: layer, sub: sub, from: from,
    depth: function () { return levels.length; }, cur: function () { return cur; },
    retitle: function (t) { if (cur) cur = [t, cur[1], cur[2]]; },   // sweepA AN-01: a pane swap in place (Profil | Inställningar) renames this level
    _nav: function () { return { want: want(), pos: pos, moving: !!moving, layers: layers.map(function (l) { return l.name; }) }; },
    _levels: function () { return levels.map(function (l) { return l.kind + (l.entry ? ":" + l.entry[0] : ""); }); }
  };
})();
