/* PintsNow — MAP EMPTY STATE (mapfix5 D4, product audit A3 #4 + A5 #3; DESIGN rule 8 "every data screen has loading,
   empty, error"). PN.mapEmpty (no new window global).
   Before: with nobody in view the map showed bar icons only: no text, no next step.
   Now: ONE calm card above the dock (the bottom banner place, --pn-ban-b), only when ALL of these are true:
     - the last poll worked less than 3 min ago and the phone is online (else we do not know: no claim);
     - the map is at town or street zoom (Leaflet z >= 12) and nothing else is open (sheet, pop-up, bottom banner);
     - no pin (PN.s.beers) and no check-in (PN.s.checkins) is in the view.
   r-join R-17 (I-167, design 5 "the card gives 3 things to do"): "Lugnt på kartan just nu" + rows that work:
     tonight's event near here (EVSHEET, opens it) · "4 krogar är öppna nu" (OPPET, known hours only; opens Ställen nära dig) ·
     the button "Fråga gänget: ute ikväll?" (pick a group -> one chat line, once per group and night).
   If the poll knows a pin outside the view, the row "Närmast folk: 1,2 km bort" flies there. A row without true data is left out;
   no row at all = the old line "Kartan visar bara folk som delar sin plats.". ✕ hides the card until pins come back in view.
   The whole card shows only where the user is (the start view or the own place, 400 m): there it covers nothing the user went to
   look at. Anywhere else = the title line + "Närmast folk"; a tap on the title opens the rest.
   Never fake pins, never a drinking push (people and places, not drinks). Text in sv and en.
   Checked again after each map move and every 5 s while the app is visible (no loop while hidden). */
(function () {
  "use strict";
  var PN = window.PN = window.PN || {};
  var MIN_Z = 12, POLL_OK_MS = 3 * 60e3, EVERY = 5000;
  var map = null, card = null, timer = 0, closed = false, near = null, cssDone = false, wide = false, first = null, ev = null, barMemo = { k: "", at: 0, n: 0 };
  function sv() { var I = window.I18N; return !I || I.lang !== "en"; }
  function two(s, e) { return sv() ? s : e; }
  function dist(m) { return m < 950 ? Math.max(100, Math.round(m / 100) * 100) + " m" : (sv() ? (Math.round(m / 100) / 10).toString().replace(".", ",") : (Math.round(m / 100) / 10).toString()) + " km"; }
  function hav(a, b, c, d) {
    var R = 6371e3, r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r;
    var h = Math.sin(x / 2) * Math.sin(x / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) * Math.sin(y / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function css() {
    if (cssDone) return; cssDone = true;
    var st = document.createElement("style"); st.id = "pn-mapempty-css";
    st.textContent =
      ".pn-me-card{position:fixed;z-index:1003;left:calc(var(--sal,0px) + var(--pn-edge,12px));right:calc(var(--sar,0px) + var(--pn-edge,12px));" +
      "bottom:var(--pn-ban-b,calc(var(--dock-h,180px) + 24px));max-width:420px;margin:0 auto;box-sizing:border-box;padding:var(--sp-1,4px) var(--sp-3,12px) var(--sp-3,12px);" +
      "background:var(--pn-float);border:1px solid var(--ds-border-2,var(--ds-border));border-radius:var(--r-lg,16px);box-shadow:var(--ds-sh-1);color:var(--ds-text)}" +
      ".pn-me-card[hidden]{display:none}" +
      ".pn-me-h{display:grid;grid-template-columns:1fr 44px;align-items:center;margin-right:calc(-1 * var(--sp-2,8px))}" +
      ".pn-me-h .pn-me-hd{display:flex;align-items:center;gap:var(--sp-2,8px);min-height:44px;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left}" +
      ".pn-me-ic{color:var(--ds-amber-t);flex:none}.pn-me-ic svg{width:20px;height:20px;display:block}" +
      ".pn-me-t{font:600 var(--fs-16)/22px var(--ds-sans,inherit);margin:0}" +
      ".pn-me-s{font:400 var(--fs-14)/20px var(--ds-sans,inherit);color:var(--ds-muted);margin:0 0 var(--sp-2,8px) 28px}" +
      ".pn-me-x{width:44px;height:44px;display:grid;place-items:center;border:0;background:none;color:var(--ds-muted);border-radius:var(--r-pill,999px);cursor:pointer}" +
      ".pn-me-x svg{width:16px;height:16px}" +
      ".pn-me-r{display:grid;grid-template-columns:40px 1fr 16px;align-items:center;gap:var(--sp-3,12px);width:100%;min-height:56px;padding:var(--sp-1,4px) 0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}" +
      ".pn-me-r+.pn-me-r{border-top:1px solid var(--ds-border)}.pn-me-r[hidden],.pn-me-s[hidden],.pn-me-ask[hidden]{display:none}" +
      ".pn-me-ri{width:40px;height:40px;display:grid;place-items:center;border-radius:var(--r-md,12px);background:var(--ds-raised);color:var(--ds-amber-t)}.pn-me-ri svg{width:20px;height:20px}" +
      ".pn-me-r b{display:block;font:600 var(--fs-16)/22px var(--ds-sans,inherit);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pn-me-r span span{min-width:0}" +
      ".pn-me-r small{display:block;font:400 var(--fs-14)/20px var(--ds-sans,inherit);color:var(--ds-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      ".pn-me-rt{min-width:0}.pn-me-r>svg{width:16px;height:16px;color:var(--ds-muted)}" +
      ".pn-me-ask{width:100%;min-height:48px;margin-top:var(--sp-2,8px)}" +
      ".pn-me-card.pn-me-min .pn-me-ev,.pn-me-card.pn-me-min .pn-me-bars,.pn-me-card.pn-me-min .pn-me-ask,.pn-me-card.pn-me-min .pn-me-s{display:none}.pn-me-card.pn-me-min{padding-bottom:var(--sp-1,4px)}" +
      ".pn-me-card button:focus-visible{outline:2px solid var(--ds-amber-t);outline-offset:2px}" +
      "@media (prefers-reduced-motion:no-preference){.pn-me-card{animation:pnMeIn var(--m-2,200ms) var(--e-std)}}" +
      "@keyframes pnMeIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}";
    document.head.appendChild(st);
  }
  function icon(n) { try { return window.PNI ? window.PNI.svg(n) : ""; } catch (e) { return ""; } }
  function build() {
    if (card) return card;
    css();
    card = document.createElement("div");
    card.className = "pn-me-card"; card.hidden = true; card.setAttribute("role", "status");
    var row = function (cls, ic) { return '<button type="button" class="pn-me-r ' + cls + '" hidden><span class="pn-me-ri" aria-hidden="true">' + icon(ic) + '</span><span class="pn-me-rt"><b></b><small></small></span>' + icon("chev-right") + "</button>"; };
    card.innerHTML = '<div class="pn-me-h"><button type="button" class="pn-me-hd"><span class="pn-me-ic" aria-hidden="true">' + icon("moon") + '</span><span class="pn-me-t"></span></button><button type="button" class="pn-me-x">' + icon("x") + '</button></div>' +
      '<p class="pn-me-s"></p>' + row("pn-me-go", "users") + row("pn-me-ev", "calendar") + row("pn-me-bars", "beer") +
      '<button type="button" class="btn btn-amber ds-btn ds-btn-primary pn-me-ask" hidden></button>';
    var on = function (sel, fn) { card.querySelector(sel).addEventListener("click", function (e) { e.stopPropagation(); fn(); }); };
    on(".pn-me-hd", function () { wide = true; card.classList.remove("pn-me-min"); });
    on(".pn-me-x", function () { closed = true; hide(); });
    on(".pn-me-ev", function () { if (ev && window.EVSHEET) { hide(); window.EVSHEET.openDetail(ev.id); } });
    on(".pn-me-bars", function () { if (window.NEARPLACES) { hide(); window.NEARPLACES.open({ filter: "bar" }); } });
    on(".pn-me-ask", function () { hide(); ask(); });
    on(".pn-me-go", function () {
      if (!near || !map) return;
      var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
      hide();
      if (still || !map.flyTo) map.setView([near.lat, near.lng], Math.max(15, map.getZoom()), { animate: false });
      else map.flyTo([near.lat, near.lng], Math.max(15, map.getZoom()), { duration: 1.2 });
    });
    document.body.appendChild(card);
    return card;
  }
  function hide() { if (card) card.hidden = true; }
  function busy() {
    if (PN.s && PN.s.sheetCur) return true;
    var els = document.querySelectorAll(".leaflet-popup, .hf-banner, .sk-banner, .fm-banner, .pn-loc, #intro:not([hidden]), .intro-ov");
    for (var i = 0; i < els.length; i++) { var r = els[i].getBoundingClientRect(); if (!els[i].hidden && r.width > 0 && r.height > 0 && getComputedStyle(els[i]).visibility !== "hidden") return true; }   // shown, not only in the DOM
    return /\b(sk-on|chief-on|fm-on)\b/.test(document.body.className);
  }
  function pts() {
    var s = PN.s || {}, out = [];
    (s.beers || []).forEach(function (b) { if (b && isFinite(b.lat) && isFinite(b.lng)) out.push({ lat: +b.lat, lng: +b.lng }); });
    (s.checkins || []).forEach(function (c) { if (c && isFinite(c.lat) && isFinite(c.lng)) out.push({ lat: +c.lat, lng: +c.lng }); });
    return out;
  }
  // what the card should show now: null = no card, else { near: { lat, lng, d } | null }
  function state() {
    var s = PN.s;
    if (!map || !s || !s.firstLoadDone || !s.lastPollAt || Date.now() - s.lastPollAt > POLL_OK_MS) return null;
    if (navigator.onLine === false || document.hidden || map.getZoom() < MIN_Z || busy()) return null;
    var b = map.getBounds(), list = pts(), inView = list.some(function (p) { return b.contains([p.lat, p.lng]); });
    if (inView) { closed = false; wide = false; return null; }   // life in view: no card (and a ✕ is forgotten)
    if (closed) return null;
    var c = map.getCenter(), best = null;
    list.forEach(function (p) { var d = hav(c.lat, c.lng, p.lat, p.lng); if (!best || d < best.d) best = { lat: p.lat, lng: p.lng, d: d }; });
    return { near: best && best.d < 300e3 ? best : null };
  }
  /* ---------- the rows (true data only) ---------- */
  // the next event of tonight, at most 15 km from the middle of the map, not started more than 30 min ago
  function tonight(c) {
    var E = window.EVSHEET; if (!E || !E._cache || !E.openDetail) return null;
    return ((E._cache() || {}).rows || []).filter(function (e) {
      return e && e.id != null && e.title && !e.pending && E._inTime(e, "tonight") && Date.parse(e.starts_at) > Date.now() - 30 * 60e3 && (e.lat == null || hav(c.lat, c.lng, +e.lat, +e.lng) < 15000);
    }).sort(function (a, b) { return Date.parse(a.starts_at) - Date.parse(b.starts_at); })[0] || null;
  }
  function evSub(e) {
    var B = window.BARS, b = e.bar_id && B && B.byId ? B.byId(e.bar_id) : null, at = b || (e.lat != null ? { lat: +e.lat, lng: +e.lng } : null), w = "";
    try { w = at && window.WALKTIME ? window.WALKTIME.short(at) : ""; } catch (x) {}
    return [(b && b.name) || e.place || e.town || "", w ? w + two(" promenad", " walk") : ""].filter(Boolean).join(" · ");
  }
  function hm(iso) { try { return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)); } catch (e) { return ""; } }
  // bars within 2 km that are open now, by their known hours (unknown hours are not counted); asked again at most once a minute
  function openBars(c) {
    var k = c.lat.toFixed(2) + "," + c.lng.toFixed(2); if (barMemo.k === k && Date.now() - barMemo.at < 60e3) return barMemo.n;
    var n = 0, B = window.BARS, O = window.OPPET;
    try { if (B && B.around && O && O.barStatus) n = B.around(c.lat, c.lng, 2000).bars.filter(function (x) { var st = x.bar.type === "arena" ? null : O.barStatus(x.bar); return !!(st && st.open); }).length; } catch (e) { n = 0; }
    barMemo = { k: k, at: Date.now(), n: n };
    return n;
  }
  function home(c) {
    var l = PN.s && PN.s.lastLoc;
    return !!((l && isFinite(l.lat) && hav(c.lat, c.lng, l.lat, l.lng) < 400) || (first && hav(c.lat, c.lng, first.lat, first.lng) < 400));
  }
  function put(sel, on, b, sm) {
    var r = card.querySelector(sel); r.hidden = !on; if (!on) return;
    r.querySelector("b").textContent = b; r.querySelector("small").textContent = sm || ""; r.querySelector("small").hidden = !sm;
  }
  function check() {
    var st = null; try { st = state(); } catch (e) { st = null; }
    if (!st) { hide(); return; }
    build();
    near = st.near;
    var c = map.getCenter(), nb = openBars(c), me = !!(PN.s && PN.s.authed); ev = tonight(c);
    card.querySelector(".pn-me-t").textContent = two("Lugnt på kartan just nu", "Quiet on the map right now");
    card.querySelector(".pn-me-s").textContent = two("Kartan visar bara folk som delar sin plats.", "The map only shows people who share their place.");
    card.querySelector(".pn-me-s").hidden = !!(near || ev || nb);
    card.querySelector(".pn-me-x").setAttribute("aria-label", two("Stäng", "Close"));
    put(".pn-me-go", !!near, near ? two("Närmast folk: ", "Nearest people: ") + dist(near.d) + two(" bort", " away") : "", "");
    put(".pn-me-ev", !!ev, ev ? ev.title + " " + hm(ev.starts_at) : "", ev ? evSub(ev) : "");
    put(".pn-me-bars", nb > 0 && !(near && ev) && !(ev && innerHeight < 800),   // a short screen: two rows would cover the middle of the map
      nb === 1 ? two("1 krog är öppen nu", "1 bar is open now") : two(nb + " krogar är öppna nu", nb + " bars are open now"), two("Se vilka som ligger närmast", "See the nearest ones"));
    var a = card.querySelector(".pn-me-ask"); a.hidden = !me; a.textContent = two("Fråga gruppen: ute ikväll?", "Ask the group: out tonight?");
    card.classList.toggle("pn-me-min", !wide && !home(c));
    card.hidden = false;
  }

  /* ---------- "Fråga gänget: ute ikväll?" ---------- */
  var ASK = "olnu.askOut";
  function night() { return new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10); }
  function asked(gid, set) {
    var o = {}; try { o = JSON.parse(localStorage.getItem(ASK) || "{}") || {}; } catch (e) {}
    if (o.k !== night()) o = { k: night(), g: [] };
    if (set && o.g.indexOf(gid) < 0) { o.g.push(gid); try { localStorage.setItem(ASK, JSON.stringify(o)); } catch (e) {} }
    return o.g.indexOf(gid) >= 0;
  }
  function send(g, row) {
    row.disabled = true;
    var S = window.SAFETY, bad = function () { row.disabled = false; PN.toast(two("Det gick inte att skicka. Försök igen.", "Could not send. Try again."), { err: true, id: "ask" }); };
    Promise.resolve(S && S.ensureTerms ? S.ensureTerms() : true).then(function (okT) {
      if (!okT) { row.disabled = false; return; }
      return PN.rpc("post_group_msg", { p_group_id: g.id, p_body: two("Ute ikväll?", "Out tonight?") }).then(function (r) {
        if (!r || r.error) { bad(); return; }
        asked(String(g.id), true);
        try { PN.s.client.functions.invoke("notify-group", { body: { event: "msg", group_id: g.id } }).catch(function () {}); } catch (e) {}
        PN.closeSheet(); PN.toast(two("Frågan är skickad till ", "Sent to ") + g.name + ".", { id: "ask", action: { label: two("Öppna chatten", "Open the chat"), fn: function () { if (window.SOCIAL && window.SOCIAL.openChat) window.SOCIAL.openChat(g); } } });
      });
    }).catch(bad);
  }
  function ask() {
    PN.rpc("my_groups", {}).then(function (r) {
      var gs = r && !r.error ? PN.parseData(r.data) : null;
      if (!Array.isArray(gs)) { PN.toast(two("Ingen kontakt. Försök igen.", "No connection. Try again."), { err: true, id: "ask" }); return; }
      if (!gs.length) { if (window.JOIN && window.JOIN.openApp) window.JOIN.openApp(); return; }
      PN.openSheet(two("Fråga gruppen", "Ask the group"), function (body) {
        body.appendChild(PN.el("p", { class: "muted", text: two("Skickar ”Ute ikväll?” i gruppens chatt.", "Sends “Out tonight?” to the group chat.") }));
        var list = PN.el("div", { class: "ds-list pn-ask-l" });
        gs.slice(0, 12).forEach(function (g) {
          var did = asked(String(g.id)), n = Math.max(0, (g.member_count | 0) - 1);
          var b = PN.el("button", { type: "button", class: "ds-row pn-row pn-ask-g", html: '<span class="ds-row-i" aria-hidden="true">' + icon("users") + '</span><span class="ds-row-t"><span></span><small></small></span><span class="ds-chev" aria-hidden="true"></span>' });
          b.querySelector(".ds-row-t span").textContent = g.name || "";
          b.querySelector("small").textContent = did ? two("Du har frågat ikväll", "You asked tonight") : n === 1 ? two("1 person får frågan", "1 person gets it") : two(n + " personer får frågan", n + " people get it");
          b.disabled = did;
          b.addEventListener("click", function () { send(g, b); });
          list.appendChild(b);
        });
        body.appendChild(list);
      }, { now: true });
    });
  }
  function loop() {
    clearTimeout(timer);
    if (document.hidden) return;
    check();
    timer = setTimeout(loop, EVERY);
  }
  function start() {
    map = PN.map || window.__map || null;
    if (!map || !map.on) { setTimeout(start, 500); return; }
    var c0 = map.getCenter(); first = { lat: c0.lat, lng: c0.lng };
    map.on("movestart", hide);
    map.on("dragstart", function () { wide = false; });
    map.on("moveend", function () { setTimeout(check, 300); });
    // 19 Nov: a card that opens (a bar, a Systembolaget store) hides the empty-state card AT ONCE; before, it stayed up to 5 s
    // (until the next check) over the map and caught the tap that should close the store card (bugsnet "sb guard").
    map.on("popupopen", hide);
    map.on("popupclose", function () { setTimeout(check, 300); });
    document.addEventListener("visibilitychange", function () { if (document.hidden) { clearTimeout(timer); hide(); } else loop(); });
    loop();
  }
  PN.mapEmpty = { check: check, _state: state, _reset: function () { closed = false; wide = false; barMemo.at = 0; }, _tonight: tonight, _openBars: openBars };
  if (document.readyState === "complete") setTimeout(start, 1500);
  else window.addEventListener("load", function () { setTimeout(start, 1500); });
})();
