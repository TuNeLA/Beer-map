/* PintsNow — BARHERE (lane bars, 1 Jan 2027; research R10 6.1 "Kortet vet var du är"). The buttons of the bar card follow where I am.
   Before: the big button always said "Checka in", also 12 km away and also at a closed bar, and no card had the way to the bar.

   state  when                            amber button                         beside it     small, under
   in     up to 150 m, open or unknown    Checka in                            Bjud in hit   over 40 m: Jag är på väg
   out    150 m - 5 km, open or unknown   På väg · 10 min (one tap tells it)   Visa vägen    Annan tid · Checka in ändå
   far    over 5 km                       Visa vägen                           Bjud in hit   Jag är på väg
   shut   closed now                      the nearest bar that is open         Visa vägen    Checka in ändå (only up to 150 m)
          (polish2: closed for the rest of the day = no "Livligt", no "Bjud in hit". It opens later today = both stay)
   mine   I am checked in here            Checka ut (quiet)                    Bjud in hit   -
   none   no good position                as before: Checka in + På väg        -             Visa vägen

   - Position: an exact fix (100 m or better) that is under 4 min old. Nothing leaves the phone, no permission is asked.
   - The state is set when the card opens and stays while it is open: nothing moves under a finger. Checked in / out goes at once.
   - The old buttons stay in the card with their own handlers (js/app-checkin.js, js/barsplus.js): CSS shows the right ones
     (.pp-act[data-near]), and a new button presses them. So a server "no" and "Ångra" work as before.
   - "På väg" sends the steps that the server knows (5, 10, 15, 20, 30): my minutes on foot, rounded up. The label says what the friends get.
   - 10 drinks or more at a closed bar: "Ta dig hem" in place of another bar.
   - Lines in the same box: over the buttons what is coming (friends on the way, tonight's event) when it is still calm; under them a red day
     and "Ring" when nobody knows the hours.
   - polish2: a tap on "Öppet till 01:00" in the head opens the hours of the week, right there. One time on the card: with "På väg · 5 min" on the
     button, the head does not say "ca 3 min promenad" too (the server knows only 5, 10, 15, 20, 30).
   Hook: wraps window.PNDS.barSheet like js/walktime.js. Public: PN.barhere (no window global). Look: docs/barhere.css. */
(function () {
  "use strict";
  var W = window, D = document;
  var NEAR_M = 150, DOOR_M = 40, FAR_M = 5000, OPEN_M = 4000, LEFT_MIN = 45, FIX_MS = 240000, CARE_N = 10, STEPS = [5, 10, 15, 20, 30];
  var hold = null, dropT = 0, cards = {};

  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function safe(f, d) { try { var v = f(); return v === undefined ? d : v; } catch (e) { return d; } }
  function ico(n) { return safe(function () { return W.PNI.has(n) ? W.PNI.svg(n) : ""; }, ""); }
  var TURN = '<svg class="pi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 20v-6a5 5 0 0 1 5-5h7.5"/><path d="M14.5 5l4 4-4 4"/></svg>';
  function kit() { return W.PN && W.PN.barkit; }
  function name(b) { var K = kit(); return K ? K.short(b.name) : String(b.name || ""); }
  function kid(p, sel) { for (var c = p && p.firstElementChild; c; c = c.nextElementSibling) if (c.matches(sel)) return c; return null; }
  function canon(x) { return safe(function () { return String(W.BARS.canonId(String(x))); }, String(x)); }

  /* ---------- rules (pure: tests/unit/barhere.test.mjs) ---------- */
  function stateOf(d, shut, mine) { return mine ? "mine" : shut ? "shut" : d == null ? "none" : d <= NEAR_M ? "in" : d <= FAR_M ? "out" : "far"; }
  function step(n) { for (var i = 0; i < STEPS.length; i++) if (n <= STEPS[i]) return STEPS[i]; return null; }   // null = too far to say on foot: the person picks
  function here() {
    return safe(function () { var p = W.FASTPOS.fresh(FIX_MS), c = p && p.coords; return c && c.accuracy <= 100 ? { lat: +c.latitude, lng: +c.longitude } : null; }, null);
  }
  function dist(a, b) { return W.U && W.U.haversine ? W.U.haversine(+a.lat, +a.lng, +b.lat, +b.lng) : W.WALKTIME.dist(a, b); }
  function foot(a, b) { return safe(function () { var m = W.WALKTIME.estimate(a, b); return m == null ? null : W.WALKTIME.round(m); }, null); }
  function hours(bar) { return safe(function () { return W.OPPET.barStatus(bar); }, null); }
  function isShut(st) { return !!(st && st.known && !st.open); }
  function laterToday(st) { return !!(st && st.opensAt && st.opensDay === 0 && !st.closedTonight); }   // closed at 14:00, opens 16:00: a place for tonight
  // the nearest bar that is open now and for LEFT_MIN more minutes: from me when I am in this town, else from this bar
  function nextOpen(bar, o) {
    var B = W.BARS, from = o && dist(o, bar) <= FAR_M ? o : bar, best = null; if (!B || !B.around) return null;
    B.around(bar.lat, bar.lng, OPEN_M).bars.forEach(function (x) {
      var b = x.bar; if (!b || !b.name || b.arena || b.place || canon(b.id) === canon(bar.id) || /^(restaurant|cafe|fast_food|arena)$/.test(String(b.type || ""))) return;
      var st = hours(b); if (!st || !st.open || (!st.always && st.closeIn < LEFT_MIN)) return;
      var d = dist(from, b); if (!best || d < best.d) best = { bar: b, d: d, st: st, me: from === o };
    });
    return best;
  }
  function metres(m) { return m < 950 ? Math.max(10, Math.round(m / 10) * 10) + " m" : (Math.round(m / 100) / 10).toString().replace(".", L(",", ".")) + " km"; }
  function nextText(n, o) {
    var t = n.st.always ? L("Öppet nu", "Open now") : L("Öppet till ", "Open until ") + n.st.closeAt, w = n.me ? foot(o, n.bar) : null;
    return t + " · " + (n.me ? (w ? w + " min" : n.d < 100 ? L("precis intill", "next door") : metres(n.d)) : metres(n.d) + L(" härifrån", " from here"));
  }
  function drinks() { var n = safe(function () { return W.PN.myNight(); }, null); return n ? (n.count | 0) + (n.others | 0) : 0; }

  /* ---------- the facts of an open card (kept while it is open) ---------- */
  function read(bar, n) {
    var o = here(), st = hours(bar), shut = isShut(st), d = o ? dist(o, bar) : null;
    if (!o && W.FASTPOS && W.FASTPOS.warm) safe(function () { W.FASTPOS.warm(false); });   // the next card knows
    var h = { id: String(bar.id), d: d, shut: shut, min: d != null && d > NEAR_M && d <= FAR_M ? step(foot(o, bar) || 99) : null, o: o, soon: shut ? "" : soonText(etas(bar), tonight(bar), n) };
    if (shut) h.later = laterToday(st);
    if (shut) { h.home = drinks() >= CARE_N && !!(W.OPPET && W.OPPET.hemfardSheet); h.next = h.home ? null : nextOpen(bar, o); }
    return h;
  }
  function factsOf(bar, n) { if (!hold || hold.id !== String(bar.id)) hold = read(bar, n); return hold; }

  /* ---------- the buttons ---------- */
  function btn(cls, k, icon, html, attrs) { return '<button type="button" class="bhr-b ' + cls + '" data-bhr="' + k + '"' + (attrs || "") + ">" + icon + "<span>" + html + "</span></button>"; }
  function wayHTML(bar, h, amber) {
    var K = kit(); if (!K) return "";
    return '<a class="bhr-b bhr-way' + (amber ? " bhr-amber" : "") + '" data-bhr="way" target="_blank" rel="noopener" href="' + esc(K.dir(bar, h.d)) + '" aria-label="' + esc(L("Visa vägen till ", "Directions to ") + (bar.name || "")) + '">' + TURN +
      "<span>" + esc(L("Visa vägen", "Directions")) + "</span></a>";
  }
  function invHTML(bar) { return '<button type="button" class="bhr-b bhr-inv" data-invbar="' + esc(bar.id) + '">' + ico("mail") + "<span>" + esc(L("Bjud in hit", "Invite here")) + "</span></button>"; }   // js/invite.js does the tap
  function lowHTML(l) { return l.length ? '<div class="bhr-low">' + l.map(function (x) { return '<button type="button" data-bhr="' + x[0] + '">' + esc(x[1]) + "</button>"; }).join("") + "</div>" : ""; }
  function nextHTML(h) {
    if (h.home) return btn("bhr-amber bhr-main", "home", ico("home"), esc(L("Ta dig hem", "Get home")));
    var n = h.next; if (!n) return '<p class="bhr-none">' + esc(L("Inget annat är öppet i närheten.", "Nothing else open nearby.")) + "</p>";
    return btn("bhr-amber bhr-main bhr-next", "open", ico("walk"), "<small>" + esc(nextText(n, h.o)) + "</small><b>" + esc(name(n.bar)) + "</b>", ' data-bar="' + esc(n.bar.id) + '"').replace(/<\/button>$/, ico("chev-right") + "</button>");
  }
  // what a card has: { ci: can check in, eta: can say "på väg", inv: can invite, mine }
  function partsHTML(s, bar, h, has) {
    var ciLow = has.ci ? [["ci", L("Checka in ändå", "Check in anyway")]] : [], inv = has.inv ? invHTML(bar) : "";
    if (s === "mine") return inv;
    if (s === "in") return inv + lowHTML(has.eta && h.d > DOOR_M ? [["time", L("Jag är på väg", "I'm on my way")]] : []);   // user test: 55 m from the bar, and no "Jag är på väg" anywhere
    if (s === "none") return wayHTML(bar, h) ? '<div class="bhr-low">' + wayHTML(bar, h) + "</div>" : "";
    if (s === "shut") return nextHTML(h) + wayHTML(bar, h) + (h.later ? inv : "") + lowHTML(h.d != null && h.d <= NEAR_M ? ciLow : []);
    if (s === "far") return wayHTML(bar, h, true) + inv + lowHTML(has.eta ? [["time", L("Jag är på väg", "I'm on my way")]] : []);
    if (!has.eta) return wayHTML(bar, h, true) + inv + lowHTML(ciLow);   // out, and nobody to tell
    var t = L("På väg", "Coming") + (h.min ? " · " + h.min + " min" : "");
    return btn("bhr-amber bhr-main", h.min ? "eta" : "time", ico("walk"), esc(t), h.min ? ' data-min="' + h.min + '"' : "") + wayHTML(bar, h) + lowHTML((h.min ? [["time", L("Annan tid", "Other time")]] : []).concat(ciLow)) + inv.replace("bhr-inv", "bhr-inv bhr-later");   // after "Checka in ändå" it stands beside Checka ut
  }

  /* ---------- lines: what is coming, a red day, "Ring" ---------- */
  function etas(bar) { return safe(function () { return W.BARSPLUS.eta.forBar(String(bar.id)).filter(function (r) { return !r.arrived; }); }, []) || []; }
  function list(names) { return names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + L(" och ", " and ") + names[names.length - 1]; }
  // tonight's event here that has not ended, with how many go
  function tonight(bar) {
    return safe(function () {
      var E = W.EVSHEET, id = canon(bar.id), now = Date.now(), by = E._going().by || {};
      var l = (E._cache().rows || []).filter(function (e) { return e && !e.pending && e.bar_id != null && canon(e.bar_id) === id && E._inTime(e, "tonight") && Date.parse(e.starts_at) > now; });
      l.sort(function (a, b) { return Date.parse(a.starts_at) - Date.parse(b.starts_at); });
      var e = l[0], g = e && by[String(e.id)]; return e ? { title: String(e.title || "").replace(/^[^\p{L}\p{N}"“”'(]+/u, ""), n: g ? g.total || g.n || 0 : 0 } : null;
    }, null);
  }
  // still calm here (under 3 people): who is on the way, and how many go to tonight's event. Friends by name, others from 3
  function soonText(way, ev, n) {
    if (n >= 3) return "";
    var nm = way.map(function (r) { return r.name; }).filter(Boolean), out = [];
    if (way.length) out.push(nm.length && way.length <= 3 ? list(nm.length === way.length ? nm : nm.concat([way.length - nm.length + L(" till", " more")])) + L(" är på väg", way.length === 1 ? " is on the way" : " are on the way") : way.length + L(" på väg", " on the way"));
    if (ev && ev.n >= 3) out.push(ev.n + L(" går på ", " go to ") + ev.title);
    return out.join(" · ");
  }
  function dayKey(ms) { return safe(function () { return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Stockholm", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms)); }, new Date(ms).toISOString().slice(0, 10)); }
  // a red day, or the evening before one: a bar's hours can be others. The list is the one of Systembolaget (js/oppet.js redDays)
  function redText(ms) {
    var O = W.OPPET; if (!O || !O.redDays) return "";
    var t = dayKey(ms - 5 * 3600e3), m = dayKey(ms + 19 * 3600e3), a = safe(function () { return O.redDays(+t.slice(0, 4))[t]; }, null), b = safe(function () { return O.redDays(+m.slice(0, 4))[m]; }, null);
    if (a) return L("I dag är det " + a.n + ". Öppettiderna kan vara annorlunda.", "Today is " + a.n + ". The hours may differ.");
    return b ? L("I morgon är det " + b.n + ". Öppettiderna kan vara annorlunda.", "Tomorrow is " + b.n + ". The hours may differ.") : "";
  }
  function isBar(bar) { return !bar.place && !bar.arena && /^(bar|pub|nightclub|biergarten)$/.test(String(bar.type || "")); }
  // under the buttons, because the phone number comes a moment after the card: what comes late must not push a button away
  function linesHTML(bar, tel) {
    var out = [], st = hours(bar), red = isBar(bar) ? redText(Date.now()) : "", no = isBar(bar) && !(st && st.known);
    if (red) out.push('<p class="bhr-l">' + ico("calendar") + "<span>" + esc(red) + "</span></p>");
    if (tel && (no || red)) out.push('<p class="bhr-l bhr-tel">' + ico("clock") + "<span>" + esc(no ? L("Vi vet inte när de har öppet.", "We do not know the opening hours.") : L("Vill du vara säker?", "Want to be sure?")) + "</span>" +
      '<a class="bhr-call" data-bhr="call" href="' + esc(tel) + '">' + ico("phone") + "<span>" + esc(L("Ring", "Call")) + "</span></a></p>");
    return out.join("");
  }
  function telOf(bs) { var a = bs.querySelector('.plc-tel[href^="tel:"]'); return a ? a.getAttribute("href") : ""; }   // js/placecard.js has read the number
  function peopleIn(bs, list) { var m = bs.querySelector(".pn-meter[data-n]"); return m ? +m.getAttribute("data-n") || 0 : (list || []).length; }

  /* ---------- the card ---------- */
  function decorate(html, bar, list) {
    try {
      if (!bar || bar.id == null || !isFinite(bar.lat) || !isFinite(bar.lng)) return html;
      var tp = D.createElement("template"); tp.innerHTML = html;
      var bs = tp.content.firstElementChild, head = kid(bs, ".bs-head"), act = kid(bs, ".pp-act"); if (!head || !bs.classList.contains("pn-bs7") || (act && act.hasAttribute("data-near"))) return html;
      var made = !act; if (made) { act = D.createElement("div"); act.className = "pp-act pn-bs-act"; }
      var h = factsOf(bar, peopleIn(bs, list)), mine = !!act.querySelector(".ci-out");
      var has = { ci: !!act.querySelector(".ci-btn"), eta: !!act.querySelector(".eta-go, .eta-me"), inv: !!bs.querySelector(".inv-here") }, s = stateOf(h.d, h.shut, mine);
      cards[String(bar.id)] = { bar: bar };
      act.setAttribute("data-near", s); act.setAttribute("data-bhr-id", String(bar.id)); if (has.inv && !(s === "shut" && !h.later)) act.setAttribute("data-inv", "");
      if (s === "shut" && !h.later) bs.setAttribute("data-shut", "");   // barhere.css: no crowd glass, no invitation to a closed door
      weekIn(bs, head, bar, h);
      act.insertAdjacentHTML("beforeend", (h.soon ? '<p class="bhr-l bhr-soon">' + ico("users") + "<span>" + esc(h.soon) + "</span></p>" : "") + partsHTML(s, bar, h, has) + '<div class="bhr-lines">' + linesHTML(bar, telOf(bs)) + "</div>");
      if (made) { if (!act.querySelector(".bhr-b")) return html; head.after(act); }
      return bs.outerHTML;
    } catch (e) { return html; }
  }
  // "Öppet till 01:00" in the head: a tap shows the whole week under the head (js/barkit.js weekHTML); it stays open while the card is open
  function weekIn(bs, head, bar, h) {
    var oh = head.querySelector(".pn-bs-oh"), K = kit(), w = oh && K && K.weekHTML ? K.weekHTML(bar) : ""; if (!w) return;
    var b = D.createElement("button"); b.type = "button"; b.className = oh.className + " bhr-oh"; b.setAttribute("data-bhr", "week"); b.setAttribute("aria-expanded", String(!!h.week));
    b.innerHTML = "<span>" + oh.innerHTML + "</span>" + ico("chev-down"); oh.replaceWith(b);
    var box = D.createElement("div"); box.className = "bhr-week"; box.hidden = !h.week; box.innerHTML = w; head.after(box);
  }
  // the other parts of the card repaint themselves (a check-in, the phone number, a friend on the way): the box follows
  function sync(act) {
    var c = cards[act.getAttribute("data-bhr-id")], bs = act.closest(".bs"); if (!c || !bs) return;
    var box = kid(act, ".bhr-lines"), n = linesHTML(c.bar, telOf(bs)); if (box && box._h !== n) { box._h = n; if (box.innerHTML !== n) box.innerHTML = n; }
    var mine = act.classList.contains("pn-bs-in"); if (mine !== !!act._bhMine) { act._bhMine = mine; safe(function () { W.WALKTIME.paintAll(); }); }
  }
  function watch(root) {
    var act = root.querySelector(".pp-act[data-near]"); if (!act) return;
    sync(act); if (root._bhMo || !W.MutationObserver) return;
    var t = 0; root._bhMo = new MutationObserver(function () { clearTimeout(t); t = setTimeout(function () { var a = root.querySelector(".pp-act[data-near]"); if (a) sync(a); }, 60); });
    root._bhMo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  }

  /* ---------- taps ---------- */
  function press(act, sel) { var b = act && act.querySelector(sel); if (b) b.click(); return !!b; }
  function sayEta(b, act) {
    var c = cards[act.getAttribute("data-bhr-id")], E = W.BARSPLUS && W.BARSPLUS.eta, min = +b.getAttribute("data-min"); if (!c || !E || !E.set || b.disabled) return;
    var go = function () {
      var sp = b.querySelector("span"), was = sp.textContent; b.disabled = true; sp.textContent = L("Skickar …", "Sending …");   // the answer to the tap is at the tap
      var back = function () { b.disabled = false; sp.textContent = was; };
      E.set({ bar_id: c.bar.id, bar_name: c.bar.name || "", lat: c.bar.lat, lng: c.bar.lng }, min, null).then(back, back);   // "no" says why itself; "yes" draws "Du är framme om …"
    };
    if (W.PN && W.PN.withName) W.PN.withName(go); else go();
  }
  function onClick(e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-bhr]") : null; if (!t) return;
    var k = t.getAttribute("data-bhr"), act = t.closest(".pp-act"); if (k === "way" || k === "call") return;   // plain links
    e.preventDefault(); e.stopPropagation();
    if (k === "week") {
      var wb = t.closest(".bs").querySelector(".bhr-week"), on = !!wb && wb.hidden; if (!wb) return;
      wb.hidden = !on; t.setAttribute("aria-expanded", String(on)); if (hold) hold.week = on; return;
    }
    if (k === "ci") press(act, ".ci-btn");
    else if (k === "time") { press(act, ".eta-go"); var p = act.querySelector(".eta-pick"); t.setAttribute("aria-expanded", String(!!p && !p.hidden)); }
    else if (k === "eta") sayEta(t, act);
    else if (k === "home") safe(function () { W.OPPET.hemfardSheet(null); });
    else if (k === "open") { var b = safe(function () { return W.BARS.byId(t.getAttribute("data-bar")); }, null); if (b && W.PN.openBar) W.PN.openBar(b); }
  }
  D.addEventListener("click", onClick, true);

  /* ---------- hooks ---------- */
  function hook() {
    var P = W.PNDS; if (!P || !P.barSheet) return false;
    if (P.barSheet._bh) return true;
    var b0 = P.barSheet, f = function (html, bar, l) { return decorate(b0.call(this, html, bar, l), bar, l); };
    for (var k in b0) if (Object.prototype.hasOwnProperty.call(b0, k)) f[k] = b0[k];   // keep the marks of the other wraps
    f._bh = true; P.barSheet = f; return true;
  }
  function hookMap() {
    var m = W.PN && W.PN.map; if (!m || !m.on) return false;
    // a redraw of the markers takes the card away and puts it back in the same task: the facts stay. A real close lets them go
    m.on("popupclose", function () { clearTimeout(dropT); dropT = setTimeout(function () { hold = null; }, 40); });
    m.on("popupopen", function (e) { clearTimeout(dropT); var r = e.popup && e.popup.getElement && e.popup.getElement(); if (r) watch(r); });
    return true;
  }
  (function late() { if (!W.setInterval) return; var n = 0, a = false, b = false, iv = W.setInterval(function () { a = a || hook(); b = b || hookMap(); if ((a && b) || ++n > 100) W.clearInterval(iv); }, 100); })();

  (W.PN = W.PN || {}).barhere = { stateOf: stateOf, step: step, nextOpen: nextOpen, nextText: nextText, soonText: soonText, redText: redText, partsHTML: partsHTML, decorate: decorate, _drop: function () { hold = null; } };
  if (W.PN.mod) W.PN.mod("barhere");
})();
