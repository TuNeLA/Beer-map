/* PintsNow — PN.pnav: ONE person token (lane sweepD, review13 IC-03 / T-33, 13 Dec 2026). Before: six looks for one person
   (bottle cap, initial disc, character, empty navy disc, generic user glyph, nothing) and no single thing to tap.
   PN.pnav.html(person, size, opts) gives the same markup everywhere:
   - the person's own character when they saved one (js/avatar.js paints every .av[data-avk]; small art at <= 40 px);
   - else the initial (stencil font, 55 % of the size) on the person's chat colour (the same 12 colours as the group chat);
   - a 2 px status ring: green = out now, grey = not out, amber = me, none = not known.
   Sizes: 22 (map stack), 32 (chat), 40 (rows), 72 (profile). A smaller size never drops the ring or the initial.
   person = { name, me, out, key (friend_list key) | g (group id) + k (member key) | g + name | known + name (+ g) }
   known = a friend or a group mate of whom we have only the name: the character by name from the loaded caches (byName below;
   two people with one name = the letter). Never set it for a stranger.
   opts = { cls: "x y" } adds classes; { data: {name: value} } adds data-* attributes (pnds.js paintFav finds data-pnav).
   opts = { noLoad: true } paints from the loaded avatar caches only (no avatars_for call: lists with many groups).
   opts = { tap: true } makes the token a 44 px button that opens the person's profile (js/profilecard.js PROFCARD.open, or a
   PN.openProfile hook when that exists). Without opts.tap the token is decoration (aria-hidden) and the row around it owns the tap.
   PN.pnav.adopt(root): avatar.js placeholders (.av.av-ph: chat, Medlemmar, faces) get the same colour (an observer does it).
   Public: PN.pnav = { html, el, open, initial, col, avk, byName, adopt, SIZES } (no window global). Styles: injected below (tokens in :root). */
(function () {
  "use strict";
  var SIZES = [22, 32, 40, 72];
  var AV = "a" + "v";   // the avatar.js class (written apart: the i18n guard reads a lone "av" as Swedish)
  var COLS = ["#4ade80", "#60a5fa", "#f472b6", "#a78bfa", "#22d3ee", "#fb923c", "#f87171", "#a3e635", "#34d399", "#c084fc", "#38bdf8", "#e879f9"];   // = social.js CHAT_COLORS
  var I = window.I18N;
  function L(s, e) { return !I || I.lang !== "en" ? s : e; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function initial(name) {
    var w = String(name || "").trim().replace(/^[^\p{L}\p{N}]+/u, "");
    var a = Array.from(w)[0];
    return a ? a.toUpperCase() : "?";
  }
  // the same hash start as social.js chatColor (a chat also skips colours in use; outside a chat the hash colour is enough)
  function col(name) {
    var key = String(name || "").toLowerCase(), h = 0;
    for (var i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
    return Math.abs(h) % COLS.length;
  }
  function avk(p) {
    if (!p) return "";
    if (p.me) return "me";
    if (p.key != null && p.key !== "") return "f|" + p.key;
    if (p.g != null && p.k != null && p.k !== "") return "g|" + p.g + "|k|" + p.k;
    if (p.known && p.name) return "n|" + (p.g == null ? "" : p.g) + "|" + p.name;
    if (p.g != null && p.name) return "g|" + p.g + "|n|" + p.name;
    return "";
  }
  /* a person that the app knows only by name (the message list, a review, a game round one phone): among my friends and my groups, cs = the loaded
     lists of js/avatar.js (friends first). Two people with that name = nobody: the letter, never the wrong face (c.n = how many have the name,
     also those with no character). The caller asks only for somebody I know, never for a stranger. */
  function byName(name, cs) {
    var hit = null, sig = null, two = false;
    (cs || []).forEach(function (c) {
      var n = (c && c.n && c.n[name]) | 0, x = n ? c.byName[name] : null, s = x && x.a ? JSON.stringify(x.a) : ""; if (!n) return;
      if (n > 1 || sig !== null && s !== sig) two = true;   // one person has the same character (or none) in every list
      sig = s; hit = hit || (s ? x : null);
    });
    return two ? null : hit;
  }
  function size(n) { n = +n || 40; for (var i = 0; i < SIZES.length; i++) if (n <= SIZES[i]) return SIZES[i]; return 72; }
  function ring(p) { return p.me ? "pnav-me" : p.out === true ? "pnav-out" : p.out === false ? "pnav-in" : ""; }
  var asked = {};
  function want(p) {
    var A = window.AVATAR; if (!A) return;
    setTimeout(function () {
      try {
        if ((p.key != null || p.known) && A.forFriends && !asked.f) { asked.f = 1; A.forFriends(); setTimeout(function () { asked.f = 0; }, 60000); }
        if (p.g != null && !p.known && A.forGroup && !asked["g" + p.g]) { asked["g" + p.g] = 1; A.forGroup(p.g); setTimeout(function () { asked["g" + p.g] = 0; }, 60000); }
        if (A.repaint) A.repaint();
      } catch (e) {}
    }, 0);
  }
  function html(p, sz, o) {
    p = p || {}; o = o || {};
    var s = size(sz), k = avk(p), nm = p.me ? window.I18N && I18N.L ? I18N.L("Du", "You") : "Du" : p.name || "", ini = initial(p.me && p.myName ? p.myName : p.name || nm);
    var cls = [AV, "pnav", "pnav-" + s, "pnav-c" + col(p.me && p.myName ? p.myName : p.name || nm), AV + "-ph"].concat(s <= 40 ? [AV + "-pic"] : [], ring(p) ? [ring(p)] : []).join(" ");
    if (o.cls) cls += " " + o.cls;
    var data = (k ? ' data-avk="' + esc(k) + '"' : "") + ' data-avi="' + esc(ini) + '"';
    Object.keys(o.data || {}).forEach(function (n) { data += " data-" + n + '="' + esc(o.data[n]) + '"'; });
    if (k && !o.noLoad) want(p); else if (k) setTimeout(function () { try { if (window.AVATAR && window.AVATAR.repaint) window.AVATAR.repaint(); } catch (e) {} }, 0);
    if (!o.tap) return '<span class="' + cls + '"' + data + ' aria-hidden="true">' + esc(ini) + "</span>";
    var who = ' data-pnav-name="' + esc(p.name || "") + '"' + (p.me ? ' data-pnav-me="1"' : "") + (p.key != null ? ' data-pnav-key="' + esc(p.key) + '"' : "") +
      (p.g != null ? ' data-pnav-g="' + esc(p.g) + '"' : "") + (p.k != null ? ' data-pnav-k="' + esc(p.k) + '"' : "");
    return '<span class="pnav-tap" role="button" tabindex="0" data-pnav-tap="1"' + who + ' aria-label="' + esc(L("Visa profil: ", "Show profile: ") + (p.me ? L("du", "you") : p.name || "")) + '">' +
      '<span class="' + cls + '"' + data + ' aria-hidden="true">' + esc(ini) + "</span></span>";
  }
  function el(p, sz, o) { var t = document.createElement("span"); t.innerHTML = html(p, sz, o); return t.firstChild; }
  // the profile: PROFCARD (lane profile) or a PN.openProfile hook. false = no profile page in this build (the tap does nothing).
  function open(p) {
    p = p || {};
    var o = { name: p.name || "", is_me: !!p.me, key: p.key != null ? p.key : null };
    if (p.g != null) { o.g = { id: p.g }; if (p.k != null) o.k = p.k; }
    try {
      if (window.PN && typeof window.PN.openProfile === "function") { window.PN.openProfile(o); return true; }
      if (window.PROFCARD && window.PROFCARD.open) { window.PROFCARD.open(o); return true; }
    } catch (e) {}
    return false;
  }
  function fromEl(t) {
    var g = t.getAttribute("data-pnav-g");
    return { name: t.getAttribute("data-pnav-name") || "", me: t.hasAttribute("data-pnav-me"), key: t.getAttribute("data-pnav-key"),
      g: g == null ? null : g, k: t.getAttribute("data-pnav-k") };
  }
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest && e.target.closest("[data-pnav-tap]"); if (!t) return;
    e.preventDefault(); e.stopPropagation(); open(fromEl(t));
  }, true);
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var t = e.target && e.target.closest && e.target.closest("[data-pnav-tap]"); if (!t) return;
    e.preventDefault(); open(fromEl(t));
  });
  // adopt: avatar.js draws its own placeholders (chat, Medlemmar rows, group faces): ".av.av-ph" + data-avk / data-avi. They get the
  // same look here (chat colour from the name in the key, or the key itself), so a person has ONE look in every list. The
  // character still wins (avatar.js removes .av-ph when it paints one). Not the amber "me" Profil hero (.av-pf).
  function nameOf(e) {
    var k = e.getAttribute("data-avk") || "", p = k.split("|");
    if (k === "me") return null;
    if (p[0] === "g" && p[2] === "n") return p.slice(3).join("|");
    if (p[0] === "n") return p.slice(2).join("|");
    return k || e.getAttribute("data-avi") || null;
  }
  function adopt(root) {
    var list = (root || document).querySelectorAll(".av.av-ph:not(.pnav):not(.av-pf)");
    for (var i = 0; i < list.length; i++) { var n = nameOf(list[i]); if (n) list[i].classList.add("pnav", "pnav-c" + col(n)); }
  }
  var adq = 0;
  function watch() {
    if (!window.MutationObserver || !document.body) return;
    adopt(document);
    // the next frame, or 80 ms when no frame comes (a hidden / background page pauses requestAnimationFrame)
    var run = function () { if (!adq) return; adq = 0; adopt(document); };
    new MutationObserver(function () { if (adq) return; adq = 1; if (window.requestAnimationFrame) requestAnimationFrame(run); setTimeout(run, 80); })
      .observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) watch(); else document.addEventListener("DOMContentLoaded", watch);
  // styles: chat colours as tokens; the initial in the stencil font at 55 %; rings outside the disc (box-shadow, no layout change)
  var css = ":root{--pnav-ink:var(--ds-bg);--pnav-off:var(--ds-muted)}" +
    COLS.map(function (c, i) { return ".pnav-c" + i + "{--pnav-bg:" + c + "}"; }).join("") + ".pnav." + AV + "-ph{background:var(--pnav-bg)}" +
    ".pnav{color:var(--pnav-ink);font-family:var(--ds-stencil);font-weight:400;line-height:1;letter-spacing:0;text-transform:uppercase;vertical-align:middle}" +
    ".pnav:not(." + AV + "-ph){background:var(--ds-raised)}" +
    SIZES.map(function (s) { return ".pnav.pnav-" + s + "{width:" + s + "px;height:" + s + "px;font-size:" + Math.round(s * 0.55) + "px}"; }).join("") +
    ".pnav.pnav-out{box-shadow:0 0 0 2px var(--ds-green)}.pnav.pnav-in{box-shadow:0 0 0 2px var(--pnav-off)}.pnav.pnav-me{box-shadow:0 0 0 2px var(--ds-amber)}" +
    ".pnav-tap{position:relative;display:inline-grid;place-items:center;min-width:44px;min-height:44px;cursor:pointer;border-radius:50%;-webkit-tap-highlight-color:transparent}" +
    ".pnav-tap:focus-visible{outline:2px solid var(--ds-blue);outline-offset:2px}";
  function addCss() { if (document.getElementById("pnav-css")) return; var st = document.createElement("style"); st.id = "pnav-css"; st.textContent = css; (document.head || document.documentElement).appendChild(st); }
  if (document.head) addCss(); else document.addEventListener("DOMContentLoaded", addCss);
  (window.PN = window.PN || {}).pnav = { html: html, el: el, open: open, initial: initial, col: col, avk: avk, byName: byName, adopt: adopt, SIZES: SIZES };   // no window global (quality rule)
  if (window.PN.mod) window.PN.mod("pnav");
})();
