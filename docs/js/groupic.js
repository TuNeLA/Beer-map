/* PintsNow — PN.groupPic: the group as a picture (lane figure, 1 Jan 2027, T10 item 10).
   1. On the group page the members stand in a row (js/gpage.js .pn-gp-mem-l, painted by js/avatar.js faces() -> row()). Out now = in colour with a
      green ring on the ground, not out = pale. The same information as before (name, tonight's count, out or not), the same tap (the profile card).
      No saved character = a wooden person with the initial, never a random face.
   2. "Dela bild": a picture to send (1080 x 1350). Privacy, by design:
      - only I am on it at first; every other person has a switch and the text says: ask first;
      - names and the name of the group are off at first;
      - the picture never holds a place, a bar, a count, a time or a glass (PN.figure dry: 2). Only the date;
      - it is made on this phone and goes only where the person sends it (share sheet, else a file). Nothing goes to our server.
   Styles: figure.css (gb-*). */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {}, MAX = 10, CW = 1080, CH = 1350;
  function L(s, e) { return !W.I18N || W.I18N.lang !== "en" ? s : e; }
  function F() { return PN.figure; }
  function esc(s) { return W.U && W.U.esc ? W.U.esc(s) : String(s == null ? "" : s).replace(/[&<>"]/g, ""); }
  function ic(n) { try { return W.PNI && W.PNI.has(n) ? W.PNI.svg(n, "gb-ic") : ""; } catch (e) { return ""; } }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function hash(s) { var h = 5, i; s = String(s || ""); for (i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) % 9973; return h; }
  var COLS = ["#4ade80", "#60a5fa", "#f472b6", "#a78bfa", "#22d3ee", "#fb923c", "#f87171", "#a3e635", "#34d399", "#c084fc", "#38bdf8", "#e879f9"];   // the letter colours of js/pnav.js
  function colour(name) { var n = PN.pnav && PN.pnav.col ? PN.pnav.col(name) : hash(name) % COLS.length; return COLS[n] || COLS[1]; }
  function letter(name) { return PN.pnav && PN.pnav.initial ? PN.pnav.initial(name) : String(name || "?").charAt(0).toUpperCase(); }

  /* ---------- who: the loaded characters of this group (js/avatar.js caches) ---------- */
  function person(g, p) {
    var AV = W.AVATAR, me = p.me && AV.me && AV.me(); if (me) return { a: me.spec, r: me.facts ? me.facts.r : 1 };
    var x = AV.lookup ? AV.lookup(p.me ? "me" : p.k ? "g|" + g.id + "|k|" + p.k : "g|" + g.id + "|n|" + (p.name || "")) : null;
    return x && x.a ? x : null;
  }
  // everybody stands in an own way, the same way every time
  function stand(p, i, x) { var a = ["sta", "ficka", "sta", "hoft", "vinka"]; return p.live && !(x && x.a.hi) ? a[(hash(p.name) + i) % a.length] : "sta"; }
  function draw(x, p, o) {
    if (x) return F().svg(x.a, Object.assign({ r: x.r, dry: W.OLNU_STORE ? 1 : 0 }, o || {}));
    return F().blank({ c: colour(p.name), letter: letter(p.me && PN.getName ? PN.getName() || p.name : p.name), shadow: o && o.shadow });
  }

  /* ---------- 1. the row on the group page ---------- */
  // ready = the characters of the group are loaded (or could not be loaded). Before that the places stay empty: nobody changes looks on the screen
  function row(box, rows, g, ready) {
    if (!F() || !box || !g || !g.id || !W.AVATAR || !W.AVATAR.on()) return false;
    var fs = box.querySelectorAll(".pn-gp-mi>.gpg-face"); if (!fs.length) return false;
    box.classList.add("gb"); box.style.setProperty("--gb-n", String(Math.min(fs.length, 7))); box.setAttribute("data-sea", season(night(new Date()).getMonth()));
    for (var i = 0; i < fs.length; i++) {
      var p = rows[i], f = fs[i]; if (!p) continue;
      var x = person(g, p), sig = JSON.stringify([x && x.a, x && x.r, p.live, p.name]);
      f.classList.add("gb-f"); f.parentNode.classList.toggle("gb-off", !p.live); if (!x && !ready) { f.innerHTML = ""; continue; }
      if (f.__gb === sig && f.firstElementChild) continue;
      f.__gb = sig; f.innerHTML = draw(x, p, { pose: stand(p, i, x), shadow: false }).replace(/viewBox="[^"]*"/, 'viewBox="46 -14 108 214"');   // cut at the hands, so the row is not wider than its people
    }
    share(box, rows, g);
    return true;
  }
  // the button "Dela bild" stands on the title line of the card, beside the arrow to Medlemmar: it takes no height from the chat
  function share(box, rows, g) {
    var card = box.parentNode, h = card && card.classList && card.classList.contains("gpg-now") && card.querySelector(":scope > .pn-gp-mem-h"); if (!h) return;
    card.__gb = { g: g, rows: rows }; if (h.querySelector(":scope > .gb-share")) return;
    var b = el("button", "gb-share", ic("share")); b.type = "button"; b.setAttribute("aria-label", L("Dela en bild av gruppen", "Share a picture of the group")); b.title = L("Dela bild", "Share picture");
    b.addEventListener("click", function (e) { e.stopPropagation(); open(card.__gb.g, card.__gb.rows); });
    h.insertBefore(b, h.querySelector(":scope > .pn-gp-mem-more"));
  }

  /* ---------- 2. the picture ---------- */
  function season(m) { return m === 11 || m < 3 ? "w" : m > 3 && m < 8 ? "s" : "a"; }   // winter (snow), summer, autumn and early spring
  function night(d) { var x = new Date(d.getTime() - 6 * 36e5); return x; }   // before 06:00 it is still yesterday evening
  function dateText() {
    var t; try { t = night(new Date()).toLocaleDateString(L("sv-SE", "en-GB"), { weekday: "long", day: "numeric", month: "long" }); } catch (e) { t = ""; }
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  // the scene: sky, lamps, ground. Winter = snow, autumn = dark grass, spring and summer = a light evening. up = where a back row stands (a small hill), or 0
  function scene(c, m, up) {
    var win = season(m) === "w", sum = season(m) === "s", g = c.createLinearGradient(0, 0, 0, CH), i, r = rnd(m + 3);
    (win ? [[0, "#0c1430"], [0.62, "#22386e"], [1, "#3c5a96"]] : sum ? [[0, "#2b4a8c"], [0.5, "#8a6fb0"], [0.8, "#f2a26b"], [1, "#ffd08a"]] : [[0, "#101a3a"], [0.6, "#3a3f78"], [1, "#a0607a"]]).forEach(function (s) { g.addColorStop(s[0], s[1]); });
    c.fillStyle = g; c.fillRect(0, 0, CW, CH);
    g = c.createRadialGradient(CW / 2, 820, 40, CW / 2, 820, 640); g.addColorStop(0, "rgba(255,206,120,.55)"); g.addColorStop(1, "rgba(255,206,120,0)"); c.fillStyle = g; c.fillRect(0, 0, CW, CH);
    if (!sum) { c.fillStyle = "#fff"; for (i = 0; i < 90; i++) { c.globalAlpha = 0.25 + r() * 0.6; dot(c, r() * CW, r() * 900, win ? 2 + r() * 5 : 1 + r() * 2); } c.globalAlpha = 1; }
    lamps(c, 250, 120); lamps(c, 330, 60);
    var G = win ? ["#dfe9f7", "#cddaf0", "#f4f8ff"] : sum ? ["#4f9a4a", "#479245", "#3f8540"] : ["#3d5a3c", "#365338", "#304a31"]; hill(c, 1010, 46, G[0]);
    if (up) { c.fillStyle = G[1]; c.beginPath(); c.ellipse(CW / 2, up + 292, 760, 306, 0, 0, 7); c.fill(); }
    hill(c, 1130, -38, G[2]);
  }
  function rnd(s) { s = s * 7919 + 13; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  function dot(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  function hill(c, y, k, col) { c.fillStyle = col; c.beginPath(); c.moveTo(0, y + k); c.quadraticCurveTo(CW * 0.3, y - k, CW * 0.55, y); c.quadraticCurveTo(CW * 0.8, y + k, CW, y - k * 0.4); c.lineTo(CW, CH); c.lineTo(0, CH); c.fill(); }
  function lamps(c, y, sag) {
    var i, x, yy; c.strokeStyle = "rgba(10,14,30,.75)"; c.lineWidth = 4; c.beginPath(); c.moveTo(-10, y - sag); c.quadraticCurveTo(CW / 2, y + sag, CW + 10, y - sag); c.stroke();
    for (i = 0; i < 9; i++) { x = (i + 0.5) / 9; yy = (1 - x) * (1 - x) * (y - sag) + 2 * x * (1 - x) * (y + sag) + x * x * (y - sag) + 16; c.fillStyle = "rgba(255,214,130,.28)"; dot(c, x * CW, yy, 40); c.fillStyle = "#ffdf9a"; dot(c, x * CW, yy, 14); }
  }
  function img(svg) { return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = no; im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.replace("<svg ", '<svg width="800" height="856" ')); }); }
  function type(c, t, x, y, px, font, col, max) { c.font = px + "px " + font; while (max && c.measureText(t).width > max && px > 24) { px -= 4; c.font = px + "px " + font; } c.fillStyle = col; c.fillText(t, x, y); }
  /* places for n people: up to 5 = one row. More = two rows, like a team picture: the people at the back stand higher and between the people in front.
     The back row is drawn first. Pure (tests/unit/figure.test.mjs) */
  function places(n) {
    n = Math.max(1, Math.min(MAX, n)); var out = [], i, back = n > 5 ? Math.floor(n / 2) : 0, front = n - back, few = back ? 0 : [0, 800, 760, 700, 640, 524][front];
    var w = back ? [250, 235, 222, 200, 190][n - 6] : [0, 400, 360, 310, 246, 200][front], h = few || Math.min(560, w * 2.7), sh = back && back === front ? w / 4 : 0;   // as many at the back as in front: half a step to the side
    for (i = 0; i < back; i++) out.push({ x: CW / 2 + sh + (i - (back - 1) / 2) * w, y: 1172 - h * 0.43, h: h * 0.92, back: 1 });
    for (i = 0; i < front; i++) out.push({ x: CW / 2 - sh + (i - (front - 1) / 2) * w, y: 1190, h: h });
    return out;
  }
  // st = {people: [{name, me, x}], names, title}. Returns a promise of the canvas
  function paint(st) {
    var cv = document.createElement("canvas"); cv.width = CW; cv.height = CH; var c = cv.getContext("2d"), P = places(st.people.length), poses = ["sta", "vinka", "ficka", "hoft", "sta", "dansa"], m = night(new Date()).getMonth();
    var list = st.people.slice(0, MAX);
    return Promise.all(list.map(function (p, i) { return img(draw(p.x, p, { pose: list.length === 1 ? "vinka" : poses[(hash(p.name) + i) % 6], mood: i % 3 === 1 ? "jubel" : i % 3 === 2 ? "glad" : undefined, dry: 2, shadow: false })); })).then(function (ims) {
      return (document.fonts && document.fonts.load ? Promise.all([document.fonts.load("72px 'Black Ops One'"), document.fonts.load("600 36px 'Chakra Petch'")]).catch(function () {}) : Promise.resolve()).then(function () { return ims; });
    }).then(function (ims) {
      scene(c, m, P[0].back ? P[0].y : 0);
      ims.forEach(function (im, i) {
        var q = P[i], w = q.h * 200 / 214, k = q.h / 214; c.fillStyle = "rgba(12,18,40,.22)"; c.beginPath(); c.ellipse(q.x, q.y, 34 * k, 5.4 * k, 0, 0, 7); c.fill();
        c.drawImage(im, q.x - w / 2, q.y - (192 + 14) * k, w, q.h);
      });
      c.textAlign = "center"; c.shadowColor = "rgba(8,12,24,.55)"; c.shadowBlur = 12;
      type(c, st.title || dateText(), CW / 2, 118, 84, "'Black Ops One', sans-serif", "#ffc24d", 960);
      if (st.title) type(c, dateText(), CW / 2, 176, 40, "'Chakra Petch', sans-serif", "#eef0ec", 900);
      c.shadowBlur = 0;
      if (st.names) list.forEach(function (p, i) { var q = P[i], t = String(p.name || ""); c.font = "700 34px 'Chakra Petch', sans-serif"; var w = Math.min(200, c.measureText(t).width) + 34, y = q.back ? q.y - q.h * 0.98 : q.y + 22; c.fillStyle = "rgba(14,22,48,.86)"; c.beginPath(); if (c.roundRect) c.roundRect(q.x - w / 2, y, w, 48, 24); else c.rect(q.x - w / 2, y, w, 48); c.fill(); c.fillStyle = "#fff"; c.fillText(t, q.x, y + 35, 200); });
      c.font = "600 30px 'Chakra Petch', sans-serif"; c.fillStyle = m === 11 || m < 3 ? "rgba(28,44,90,.72)" : "rgba(255,255,255,.8)"; c.fillText("PintsNow", CW / 2, 1318);
      return cv;
    });
  }

  /* ---------- the sheet: who is on it ---------- */
  function sw(label, sub, on, fn) {
    var r = el("div", "toggle-row gb-sw", "<span><b>" + esc(label) + "</b>" + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span>"), b = el("button", "switch"); b.type = "button"; b.setAttribute("role", "switch"); b.setAttribute("aria-label", label);
    function set(v) { on = v; b.setAttribute("aria-checked", v ? "true" : "false"); } set(on); r.appendChild(b); r.__set = set;
    b.addEventListener("click", function () { set(!on); fn(on); });   // a tap on the text of the row: js/ds.js clicks the switch
    return r;
  }
  function open(g, rows) {
    var A = PN; if (!F() || !A.openSheet) return false;
    var all = (rows || []).filter(function (p) { return p && p.name; }).sort(function (a, b) { return (b.me ? 1 : 0) - (a.me ? 1 : 0) || (b.live ? 1 : 0) - (a.live ? 1 : 0); }).map(function (p) { return { name: p.me && PN.getName ? PN.getName() || p.name : p.name, me: !!p.me, live: !!p.live, x: person(g, p), on: !!p.me }; });
    if (!all.length) return false;
    A.openSheet(L("Gruppbild", "Group picture"), function (body) {
      var st = { names: false, title: "" }, file = null, turn = 0, wrap = el("div", "gb-sheet"), pic = el("div", "gb-pic"), go = el("button", "btn btn-amber btn-block gb-go"), list = el("div", "ds-list gb-list");
      go.type = "button"; pic.setAttribute("role", "img"); pic.setAttribute("aria-label", L("Så ser bilden ut", "This is the picture"));
      wrap.appendChild(pic); wrap.appendChild(go);
      wrap.appendChild(el("h3", "ds-section-h", L("Vilka ska synas?", "Who should be in it?")));
      wrap.appendChild(el("p", "muted gb-note", L("Fråga först. Slå bara på dem som har sagt ja.", "Ask first. Turn on only the people who said yes.")));
      all.forEach(function (p) { list.appendChild(sw(p.me ? L("Du", "You") : p.name, p.x ? "" : L("Har ingen karaktär än", "Has no character yet"), p.on, function (v) { p.on = v; redo(); })); });
      wrap.appendChild(list);
      var more = el("div", "ds-list gb-list"); more.appendChild(sw(L("Visa namn", "Show names"), "", false, function (v) { st.names = v; redo(); })); more.appendChild(sw(L("Visa gruppens namn", "Show the name of the group"), g.name || "", false, function (v) { st.title = v ? String(g.name || "") : ""; redo(); }));
      wrap.appendChild(more);
      wrap.appendChild(el("p", "muted gb-note", L("Bilden visar aldrig plats, krog eller antal. Den skapas i din telefon och går bara dit du skickar den.", "The picture never shows a place, a bar or a count. It is made on your phone and goes only where you send it.")));
      body.appendChild(wrap);
      function can() { try { return !!(file && navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { return false; } }
      function label() { go.disabled = !file; go.innerHTML = ic(can() ? "share" : "download") + "<span>" + (can() ? L("Dela bild", "Share picture") : L("Spara bild", "Save picture")) + "</span>"; }
      function redo() {
        var me = ++turn, on = all.filter(function (p) { return p.on; }); file = null; label();
        if (!on.length) { pic.innerHTML = '<p class="muted">' + L("Välj minst en person.", "Pick at least one person.") + "</p>"; return; }
        paint({ people: on, names: st.names, title: st.title }).then(function (cv) {
          if (me !== turn || !wrap.isConnected) return; pic.innerHTML = ""; cv.setAttribute("aria-hidden", "true"); pic.appendChild(cv); wrap.__cv = cv;
          cv.toBlob(function (b) { if (me !== turn || !b) return; try { file = new File([b], "gruppbild.png", { type: "image/png" }); } catch (e) { file = null; } wrap.__blob = b; label(); }, "image/png");
        }).catch(function () { if (me === turn) pic.innerHTML = '<p class="muted">' + L("Bilden gick inte att skapa. Försök igen.", "Could not make the picture. Try again.") + "</p>"; });
      }
      go.addEventListener("click", function () {
        if (!file) return;
        if (can()) { navigator.share({ files: [file] }).catch(function () {}); return; }
        var a = document.createElement("a"), u = URL.createObjectURL(file); a.href = u; a.download = "gruppbild.png"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
        if (A.toast) A.toast(L("Bilden är sparad.", "The picture is saved."), { id: "gb" });
      });
      wrap.__all = all; label(); redo();
    });
    return true;
  }
  PN.groupPic = { row: row, open: open, places: places, paint: paint, MAX: MAX };
})();
