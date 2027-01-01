/* PintsNow — JOINLOOK (lane groupslib, 1 Jan 2027): the page that a friend's link opens has faces at the top. window.JOINLOOK. Styles: grouplook.css.
   Before: a big beer emoji, four grey letters under it and an empty space of 50 px in the middle of the page. Now the friend who invites and the
   first members stand at the top as the same person tokens as in the rest of the app (js/pnav.js: one colour for each person, green ring = out
   now). After the join the real characters come (the server sends no pictures before that: link_preview 0311 has first names only).
   Before the 18+ answer only the first letter is in the page (rule ds59). js/join.js paintPrev() calls paint(root, d); no other hook. */
(function () {
  "use strict";
  var W = window, D = document, MAX = 4, kept = [];
  function same(a, b) { return String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase(); }
  // pure: who stands at the top, in order: [{ n, out }]. The friend who invites is first. faces: people who are out come first.
  function people(d) {
    var f = d.faces || [], l = f.map(function (n, i) { return { n: String(n || "?"), out: !d.ev && i < (d.out | 0) }; }), by = String(d.by || "").trim();
    if (by) { var me = l.filter(function (x) { return same(x.n, by); })[0]; l = [me || { n: by, out: false }].concat(l.filter(function (x) { return x !== me; })); }
    return l.slice(0, MAX);
  }
  function token(x, d, px) {
    var P = W.PN && W.PN.pnav; if (!P || !P.el) return null;
    var open = d.adult || same(x.n, d.by);   // the name of the friend who invites stands in the text already
    var t = P.el({ name: open ? x.n : P.initial(x.n), out: x.out ? true : undefined, g: d.gid && x.n.length > 1 ? d.gid : null }, px);
    t.className = t.className.replace(/\bpnav-c\d+\b/, "pnav-c" + P.col(x.n));   // the colour of the name also while only the letter shows
    return t;
  }
  // the words have an emoji of the phone in them (js/join.js). js/pnds.js changes it into a drawn icon a moment later; here it goes at once
  function bare(e) { [].forEach.call((e && e.childNodes) || [], function (n) { if (n.nodeType === 3 && /\p{Extended_Pictographic}/u.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/\s*\p{Extended_Pictographic}\uFE0F?\s*/gu, " "); }); }
  // "N i gänget redan": js/join.js writes an emoji of the phone before the number. The drawn icon stands there at once (and again after each new count)
  function memIcon(m) {
    var go = function () {
      var t = m.textContent, x = t.replace(/^[^\p{L}\p{N}]+/u, ""); if (!W.PNI || x === t || m.querySelector("svg")) return;
      m.innerHTML = W.PNI.svg("users", "pi-lead"); m.appendChild(D.createTextNode(" " + x));
    };
    go(); if (!m._jl && W.MutationObserver) { m._jl = 1; new MutationObserver(go).observe(m, { childList: true, characterData: true, subtree: true }); }
  }
  function paint(root, d) {
    var big = root && root.querySelector(".jn-card > .jn-big"); if (!big) return;
    var mm = root.querySelector(".jn-mem"); if (mm) memIcon(mm);
    var now = root.querySelector(".jn-ev-n"); bare(root.querySelector(".jn-sub")); bare(now); if (now && d.out) now.setAttribute("data-n", d.out | 0);   // data-n: the green dot
    // a signed-in phone asks again and gets only letters (join_preview): keep the names that we have
    var f = d.faces || [];
    if (f.length && f.every(function (n) { return String(n).length <= 1; }) && kept.length) d = Object.assign({}, d, { faces: kept }); else if (f.length) kept = f.slice();
    var l = people(d), sig = JSON.stringify([l, !!d.adult, d.gid || ""]);
    if (big.getAttribute("data-jl") !== sig) {
      var kids = l.map(function (x) { return token(x, d, 72); }).filter(Boolean);
      big.setAttribute("data-jl", sig); big.textContent = "";
      if (kids.length) kids.forEach(function (k) { big.appendChild(k); });
      else if (W.PNI) big.innerHTML = '<span class="jl-ic">' + W.PNI.svg(root.classList.contains("jn-join") ? "users" : d.ev !== undefined ? "calendar" : "user-plus", "") + "</span>";
    }
    lines(root.querySelector(".jn-prev")); watch(root);
    // group link: "3 ute nu" and "6 i gruppen redan" are one line
    var prev = root.querySelector(".jn-card > .jn-prev"), mem = root.querySelector(".jn-card > .jn-mem");
    if (root.classList.contains("jn-join") && prev && mem) { var w = D.createElement("div"); w.className = "jl-facts"; prev.parentNode.insertBefore(w, prev); w.appendChild(prev); w.appendChild(mem); }
  }
  // event link: the time and the place are two lines with drawn icons (they were one line that broke in the middle of the name of the bar)
  function lines(prev) {
    var w = prev && prev.querySelector(".jn-ev-w"); if (!w || w.firstElementChild || !W.PNI) return;
    var t = w.textContent.split(" · "), put = function (ic, x) { var l = D.createElement("span"); l.className = "jl-l"; l.innerHTML = W.PNI.svg(ic, "") + "<span></span>"; l.lastChild.textContent = x.replace(/^[^\p{L}\p{N}]+/u, ""); w.appendChild(l); };
    w.textContent = ""; put("clock", t.shift()); if (t.length) put("pin", t.join(" · "));
  }
  // after the join the same people get their real faces (the group is known now)
  function watch(root) {
    var act = root.querySelector(".jn-act"); if (!act || act._jl || !W.MutationObserver) return; act._jl = 1;
    new MutationObserver(function () { var c = W.JOIN && W.JOIN._look && W.JOIN._look(); if (c && c[1].gid) paint(c[0], c[1]); }).observe(act, { childList: true });
    // js/join.js moves the focus to the next button. No Tab key did it: no ring on a touch screen (.sf-auto, safety.css)
    var tab = false; D.addEventListener("keydown", function (e) { tab = e.key === "Tab"; }, true);
    act.addEventListener("focusin", function (e) { var b = e.target; if (tab || b.tagName !== "BUTTON") return; b.classList.add("sf-auto"); b.addEventListener("blur", function () { b.classList.remove("sf-auto"); }, { once: true }); });
  }
  W.JOINLOOK = { paint: paint, people: people };
  if (W.PN) PN.mod("JOINLOOK");
  try { var c = W.JOIN && W.JOIN._look && W.JOIN._look(); if (c) paint(c[0], c[1]); } catch (e) {}   // the page is built before this file loads
})();
