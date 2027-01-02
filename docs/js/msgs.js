/* PintsNow — PN.msgs: ONE place and ONE clock for every short message (#toasts). Lane messages, 1 Jan 2027 (research T3, chapter 4).
   Why: a message lay on the button or on the answers of an open card, a sheet or a game (gallery: game-27, 28, 46, 53-60, bar-18, home-15).
   js/app-ui.js toast() decides WHICH message shows. This file decides:
   1. WHERE. Nothing is open: over the dock (pnds.css, --pn-toast-b), and over any card that stands there. A window is open (a sheet, the
      card of a bar, a game, the camera, a chat): the first free strip from the top of the screen. It asks the screen itself
      (elementFromPoint), so there is no list of windows to keep up to date. The rule: the highest strip where nothing can be tapped; an empty
      strip a little lower is better than one with text.
      It looks when a message comes and when a window opens or closes, never while you scroll: a message does not jump.
   2. HOW LONG. By the number of words: 0.45 s a word at night (20-06), 0.33 s in the day (the speed of subtitles), + 2 s with a button,
      4 to 14 s, "Ångra" at least 10 s. A time in the call only makes it longer (exact: true = as given). The clock stands while the app is hidden.
   3. WHO. A message about a friend shows the face first (who: "Oskar" in the call, or the text starts with the name of a friend).
   4. ONCE. see: "#chief-banner" = the same news stands in that box: when it is in sight, no message (and it goes when the box comes in sight).
   5. A DOT = something that you have not seen: fresh("olnu.evSeen", ids) (js/evsheet.js, the calendar). It goes when you have looked.
   6. ONE LOOK for the rows over the dock: sign() (js/skal.js, js/film.js; js/chief.js writes the same classes).
   Hooks in js/app-ui.js: opts() at the start of toast(), dress() when it is built, clock() at the end of toastShow().
   Tests: tests/unit/messages.test.mjs (ms, pick, whoIn, opts, clock), tests/e2e/messages-pw.js (the screen). */
(function () {
  "use strict";
  var PN = window.PN = window.PN || {}, D = document, STEP = 10, COL = 24, AIR = 6;   // px: how close it looks at the screen, and the air over and under a message
  function $(id) { return D.getElementById(id); }

  /* ---------- 2. how long ---------- */
  var UNDO = /^(Ångra|Undo)$/;
  // a thing that is done: "Sparat.", "Länken är kopierad. …"
  var DONE = /^((Klart|Sparat|Sparad|Kopierat|Kopierad|Skickat|Skickad|Ångrat|Tack|Done|Saved|Copied|Sent|Undone|Thanks)|\S+ (är|ä|is) (kopierad|kopierat|sparad|sparat|skickad|skickat|borttagen|borttaget|copied|saved|sent|removed))(?=[\s.!,:]|$)/;
  function plain(s) { return String(s == null ? "" : s).replace(/^[^\p{L}\p{N}]+/u, ""); }
  function words(s) { var x = String(s == null ? "" : s).replace(/[^\p{L}\p{N}]+/gu, " ").trim(); return x ? x.split(" ").length : 0; }
  function hour() { try { return window.U.hourSthlm(new Date()); } catch (e) { return new Date().getHours(); } }
  function ms(text, o, h) {
    o = o || {}; h = h == null ? hour() : h;
    if (o.ms === 0 || o.exact) return o.ms;
    var n = words(text), t = (h >= 20 || h < 6 ? 1500 + 450 * n : 1000 + 330 * n) + (o.action ? 2000 : 0);
    return Math.max(o.ms || (o.action ? 7000 : 4000), o.action && UNDO.test(o.action.label) ? 10000 : 0, Math.min(14000, Math.max(4000, t)));
  }

  /* ---------- 5. a dot: is there one that you have not seen? look = you look now ---------- */
  function fresh(key, ids, look) {
    var s = null; try { s = JSON.parse(localStorage.getItem(key) || "[]"); if (look) localStorage.setItem(key, JSON.stringify(ids)); } catch (e) {}
    return !look && ids.some(function (i) { return !Array.isArray(s) || s.indexOf(i) < 0; });
  }

  /* ---------- 4. once ---------- */
  // "Ingen data här … Bli först!" (js/pnds.js ds39) never shows: the card of the empty map says it better (js/mapempty.js), and "Bli först!" pushes to drink.
  function gone(msg, o) { return o.id === "pn-nodata" && /^(Ingen|No) data/.test(msg); }
  function sees(sel) {   // is that box in sight now: on the screen, and no window over it?
    return Array.prototype.filter.call(D.querySelectorAll(sel), function (e) {
      var r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8) return false;
      return [0.5, 0.15].some(function (k) { var t = D.elementFromPoint(r.left + r.width / 2, r.top + r.height * k); return !!t && e.contains(t); });
    })[0] || null;
  }
  function told(box) {   // the card of a message was opened: the message goes
    Array.prototype.slice.call(box.children).forEach(function (t) { var o = t._olnuT && t._olnuT.opts; if (o && o.see && sees(o.see)) t.remove(); });
  }
  // toast(msg, o): the options as they will be used, or null = do not show it
  function opts(msg, o) {
    if (gone(msg, o) || (o.see && sees(o.see))) return null;
    var r = Object.assign({}, o, { ms: ms(msg, o) });
    if (!r.err && !r.ok && !r.cls && DONE.test(plain(msg))) r.ok = true;   // a done thing has a check, not an "i" (a class = it has its own look)
    return r;
  }

  /* ---------- 3. who ---------- */
  // what a person does, in both languages: "Oskar går hem", "Lisa wants to …"
  var ACTS = /^(:| (är|ä|går|gick|vill|har|klev|behöver|undrar|knuffar|bjöd|letar|startade|frågar|kan|kommer|skålar|skickade|svarade|hämtar|kör|is|wants|has|needs|asks|can|comes|cheers|sent|started|invited|walks|nudges)(?=[\s:,.!?]|$))/;
  // the friend that a text is about: "Oskar: var är ni?", "Oskar går hem". Only a name that I know, and only before ":" or a thing that a person does ("Max 5 bilder" is nobody).
  var NOFACE = /^ (är (blockerad|dold)|is (blocked|hidden))/;   // lane safe: "Lisa är blockerad." never shows the smiling face of the person that I have just blocked
  function whoIn(text, names) {
    var s = plain(text);
    return names.filter(function (n) { return n && s.indexOf(n) === 0 && ACTS.test(s.slice(n.length)) && !NOFACE.test(s.slice(n.length)); }).sort(function (a, b) { return b.length - a.length; })[0] || "";
  }
  function friends() {
    var o = {}, S = PN.s || {};
    (S.beers || []).forEach(function (b) { if (b && b.friend_name) o[b.friend_name] = 1; });
    (S.checkins || []).forEach(function (c) { if (c && c.is_friend && c.name) o[c.name] = 1; });
    try { window.AVATAR._caches().forEach(function (c) { Object.keys((c && c.byName) || {}).forEach(function (n) { o[n] = 1; }); }); } catch (e) {}
    return Object.keys(o);
  }
  function whoOf(text, o) {
    if (o.who || o.err) return o.err ? "" : o.who;
    var m = /^(dm|chat)-/.test(o.id || "") && /^([^:]{1,24}): /.exec(plain(text));   // a line of a chat starts with the name
    return m ? m[1] : whoIn(text, friends());
  }
  // The round face of a person: the character, else the first letter on the colour of the person (css, so nobody hears or copies "O").
  function face(who) {
    var P = PN.pnav, f = D.createElement("i"); f.className = "msg-face" + (P && P.col ? " pnav-c" + P.col(who) : ""); f.setAttribute("aria-hidden", "true");
    f.setAttribute("data-i", P && P.initial ? P.initial(who) : who.charAt(0).toUpperCase()); f.setAttribute("data-who", who);
    if (!draw(f)) { tries = 0; if (!faceT) faceT = setTimeout(again, 600); }   // the characters are still on their way: look again (20 times at most)
    return f;
  }
  var faceT = 0, tries = 0;
  function draw(f) { var img = ""; try { img = window.AVPINS.img({ friend_name: f.getAttribute("data-who") }); } catch (e) {} if (img) { f.innerHTML = img; f.className += " has"; } return !!img; }
  function again() { var l = D.querySelectorAll(".msg-face:not(.has)"), left = 0; faceT = 0; Array.prototype.forEach.call(l, function (f) { if (!draw(f)) left++; }); if (left && ++tries < 20) faceT = setTimeout(again, tries < 5 ? 600 : 2000); }
  // In a message the face stands first (css order) but is last in the code: other files read the first <span> as the text.
  function dress(el, span, o) {
    var who = ""; try { who = whoOf(span.textContent, o); } catch (e) {}
    if (who) { el.appendChild(face(who)); el.classList.add("msg-who"); }
  }

  /* ---------- 6. the rows over the dock (Skåltimmen, the film; js/chief.js writes its own): one look ----------
     A disc with a drawn icon · two lines · ONE amber button with the time in it · a cross. They had emoji, a clock beside the button and a colour of
     their own each. js/skal.js and js/film.js build the row as before (text button, time, button, cross) and call sign(row, icon, icon of the button). */
  function bare(s) { return String(s || "").replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, "").replace(/\s+/g, " ").trim(); }
  function sign(row, pic, act, grp, who) {   // who = the friend who asks: his face in place of the icon. grp: the title "Skåltimmen! 3 min – visa var ni är" is two lines: the words after the dash stand under it with the name of the group
    var I = window.PNI, ic = function (n) { return n && I && I.has(n) ? I.svg(n) : ""; };
    var t = row.firstElementChild, b = t && t.querySelector("b"), x = row.lastElementChild, go = x && x.previousElementSibling, cd = row.querySelector("[data-skcd]"), d = who ? face(who) : D.createElement("i"), w;
    if (!b || !go || go === t) return;
    row.classList.add("msg-sign"); t.classList.add("sg-t"); go.classList.add("btn", "btn-amber", "sg-go"); x.classList.add("sg-x");
    b.textContent = bare(b.textContent); w = grp && b.textContent.split(" – "); if (w && w[1]) { b.textContent = w[0]; t.lastElementChild.textContent = w[1] + " · " + grp; }
    if (!who) { d.className = "sg-i"; d.setAttribute("aria-hidden", "true"); d.innerHTML = ic(pic); }
    row.insertBefore(d, t);
    w = bare(go.textContent); go.innerHTML = ic(act) + "<span></span>"; go.lastChild.textContent = w; if (cd) go.lastChild.appendChild(cd);
    x.innerHTML = ic("x") || "&times;";
  }

  /* ---------- 2. the clock stands while the app is hidden ---------- */
  var clocks = [];
  function clock(el, hold, go) {
    clocks = clocks.filter(function (c) { return c[0].isConnected; }); clocks.push([el, hold, go]);
    if (D.hidden) hold();
  }
  D.addEventListener("visibilitychange", function () {
    clocks.forEach(function (c) { if (c[0].isConnected) c[D.hidden ? 1 : 2](); });
    if (!D.hidden) soon();
  });

  /* ---------- 1. where ---------- */
  // row(i) = what lies under line i: { c: points on a button, field, link, s: points on a thing with a pointer, t: points on text }.
  // need = lines that the message takes, max = lines on the screen. The rule: the highest place where nothing can be tapped; an empty place at
  // most NEAR px lower is better than one with text. No such place at all: the one with the fewest buttons under it.
  var NEAR = 240;
  function pick(row, need, max) {
    var rows = [], first = null, least = null;
    for (var i = 0; i + need <= max; i++) {
      if (first && (i - first.i) * STEP > NEAR) break;
      var c = 0, s = 0, t = 0;
      for (var j = i; j < i + need; j++) { var r = rows[j] || (rows[j] = row(j)); c += r.c; s += r.s; t += r.t; }
      if (!c && !s && !t) return { i: i, c: 0 };
      if (!c && !s && !first) first = { i: i, c: 0 };
      var cost = c * 1000 + s * 20 + t * 3 + i;
      if (!least || cost < least.cost) least = { i: i, cost: cost, c: c };
    }
    return first || least || { i: 0, c: 0 };
  }
  var CTRL = "button,a[href],input,textarea,select,summary,label,[role=button],[role=switch],[role=radio],[role=tab],[role=option],[role=checkbox],[role=slider],[contenteditable=true]";
  function under(box, x, y) {
    var e = D.elementFromPoint(x, y);
    return e && box.contains(e) ? D.elementsFromPoint(x, y).filter(function (n) { return !box.contains(n); })[0] : e;
  }
  function line(box, l, r, y) {
    var o = { c: 0, s: 0, t: 0 };
    if (y < 0 || y >= innerHeight) { o.c = 9; return o; }
    for (var x = l + 4; x < r + COL - 4; x += COL) {
      var e = under(box, Math.min(x, r - 4), y); if (!e || e.id === "backdrop" || e.id === "sheet") continue;
      var m = e.closest("#map"), p = m && e.closest(".olnu-sheet,.leaflet-popup,.mapboxgl-popup"); if (m && !p) continue;   // the map itself: a pin under a message is fine
      var b = e.closest(CTRL), chat = e.closest(".chat-list");   // the lines, faces, names and reactions of a chat are text here: the message stands over the oldest ones, not in the middle
      if (b && !b.disabled && !(chat && e.closest(".av-pic,.cm-head,.cm-reacts"))) o.c++;
      else if (!chat && getComputedStyle(e).cursor === "pointer") o.s++;
      else if (/^(IMG|CANVAS|VIDEO|svg|path)$/.test(e.tagName) || Array.prototype.some.call(e.childNodes, function (n) { return n.nodeType === 3 && n.nodeValue.trim(); })) o.t++;
    }
    return o;
  }
  // a window is open: the sheet, the card of a bar, or a full screen / dialog (the same test as js/pnds.js ds40, but now and not at its next tick)
  function win() {
    var s = $("sheet"); if (s && !s.hidden) return "sheet";
    if (D.body.classList.contains("barsheet-open")) return "card";
    return Array.prototype.some.call(D.querySelectorAll('[aria-modal="true"]'), function (e) {
      if (e.id === "sheet" || e.id === "pn-splash" || e.hidden || !e.getClientRects().length) return false;
      var c = getComputedStyle(e); return c.display !== "none" && c.visibility !== "hidden";
    }) ? "full" : "";
  }
  var at = null, tms = [], seenAt = 0;   // at = where the message stands: { win: the window then, h, el: which message, up: above a card on the map (then the place over the dock is tried again) }
  function setAt(mode, y) {
    var R = D.documentElement;
    R.classList.toggle("msg-top", mode === "top"); R.classList.toggle("msg-up", mode === "up");
    if (mode) R.style.setProperty(mode === "top" ? "--msg-y" : "--msg-b", Math.round(y) + "px");
  }
  function free(box, r) { for (var y = r.top + 2; y < r.bottom + STEP; y += STEP) if (line(box, r.left, r.right, Math.min(y, r.bottom - 2)).c) return false; return true; }
  function place() {
    var box = $("toasts"); if (!box) return;
    told(box);
    if (!box.firstElementChild) { at = null; setAt(""); watch(false); return; }
    watch(true);
    var el = box.lastElementChild, same = !!at && at.el === el;
    if (!same) box.classList.remove("msg-slide", "msg-fade");   // a new message comes directly in its place: it does not take over the slide of the one before
    else if (box.getAnimations && box.getAnimations().length) { tms.push(setTimeout(place, 80)); return; }   // it slides now: do not measure on the way
    var w = win(), r = box.getBoundingClientRect(), old = r.top, h = r.height, y0;
    if (!w && window.SMOOTH && window.SMOOTH.closing && window.SMOOTH.closing()) { tms.push(setTimeout(place, 100)); return; }   // the sheet still slides out: look again
    if (at && !at.up && at.win === w && Math.abs(at.h - h) < 2 && free(box, r)) { at.el = box.lastElementChild; return; }   // it stands well: no jump
    box.style.removeProperty("top"); box.style.removeProperty("bottom");
    var up = false; setAt(""); r = box.getBoundingClientRect();
    if (!w && !free(box, r)) {   // the map, but a card with buttons stands over the dock: go up until it is free
      for (y0 = r.top - STEP; y0 > innerHeight * 0.3; y0 -= STEP) if (free(box, { top: y0 - 4, bottom: y0 + h + 4, left: r.left, right: r.right })) break;
      if (y0 > innerHeight * 0.3) { up = true; setAt("up", innerHeight - y0 - h); } else w = "full";
    }
    if (w) {
      // only the part of the screen that you see: the keyboard of an iPhone covers the lower part, and can push the page up
      var vv = window.visualViewport, off = vv ? vv.offsetTop : 0, end = vv ? off + vv.height : innerHeight;
      setAt("top", off); r = box.getBoundingClientRect(); h = r.height; y0 = r.top;
      var b = pick(function (i) { return line(box, r.left, r.right, y0 - AIR + i * STEP); }, Math.ceil((h + 2 * AIR) / STEP) + 1, Math.floor((end - y0) / STEP));
      if (b.i) setAt("top", off + b.i * STEP);
    }
    r = box.getBoundingClientRect();
    var from = same && performance.now() - seenAt > 120 ? old - r.top : 0; at = { win: win(), h: r.height, up: up, el: el }; seenAt = performance.now();   // only a message that stands there slides
    if (Math.abs(from) > 2) move(box, from);
    Array.prototype.forEach.call(box.children, function (t) { var q = t.getBoundingClientRect(); if (q.width) t._pnRect = { left: q.left, top: q.top, width: q.width }; });   // js/pnds.js toastOut: it fades where it stands
  }
  // a window opened or closed: a short way is a slide, a long way is a fade (nothing flies over the screen). Motion: msgs.css.
  function move(box, dy) {
    box.style.setProperty("--msg-dy", Math.round(dy) + "px");
    box.classList.remove("msg-slide", "msg-fade"); void box.offsetWidth;
    box.classList.add(Math.abs(dy) > 120 ? "msg-fade" : "msg-slide");
  }
  // before the next paint, and again when a window has slid in and its rows are there. Not later: it must not move while you scroll.
  function soon() {
    tms.forEach(clearTimeout); requestAnimationFrame(place);
    tms = [180, 420, 900].map(function (t) { return setTimeout(place, t); });
  }
  var eye = null, looks = false;
  function watch(on) {   // the page is watched only while a message stands there
    if (on === looks || !window.MutationObserver) return; looks = on;
    if (!eye) eye = new MutationObserver(soon);
    eye.disconnect(); if (!on) return;
    eye.observe(D.body, { childList: true, attributes: true, attributeFilter: ["class"] });
    if ($("sheet")) eye.observe($("sheet"), { attributes: true, attributeFilter: ["hidden"] });
  }
  function start() {
    var box = $("toasts"); if (!box || !window.MutationObserver) return;
    new MutationObserver(soon).observe(box, { childList: true, subtree: true, characterData: true });
    addEventListener("resize", soon); if (window.visualViewport) window.visualViewport.addEventListener("resize", soon);
  }
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start); else start();

  PN.msgs = { opts: opts, dress: dress, face: face, clock: clock, sees: sees, place: place, ms: ms, pick: pick, whoIn: whoIn, win: win, fresh: fresh, sign: sign };
  if (PN.mod) PN.mod("MSGS");
})();
