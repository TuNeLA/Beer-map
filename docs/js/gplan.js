/* PintsNow — GPLAN (lane chat, 1 Jan 2027; research R5-groups 6.4 + idea 4). The plan of tonight on the group page, and the
   way into the chat that the friends already use. Before: the plan stood only in the invite sheet, and the link that a friend
   can answer without the app (evlink.js, since Oct 2026) was 8 taps away: 3 links shared, 0 opened.
   - One card under "N ute nu", only when this group has a live plan that starts within 18 hours (INVITE._list, no new read).
     Where and when, who comes, my answer (Kommer / Kanske / Kan inte), and "Skicka i Messenger, Snap …".
   - Sending = 2 taps: the button, then the app in the phone's own share list. The link is made when the card is drawn
     (ev_link), because the phone opens the share list only inside the tap. No share list (a computer) = the link is copied.
   - What goes out: the plan's name and time as text + the app's own link with the plan's code (evlink.js, cards.js base()).
     The page behind it shows what it showed before: title, time, place, first letters of who comes. Nothing new for other people.
   No plan = no card. OLNU_CONFIG.groupPlan = false = no card at all.
   It is a part of the group page, drawn by gpage.js build() (like the after2 and moments cards), so it is no new door of its own in
   tests/unit/doors.json. Hooks (PN.mod): init, onPoll. Public: PN.gplan { paint, pick, shareText }. */
(function () {
  "use strict";
  var W = window, A = null, AHEAD = 18 * 36e5;
  function sv() { return !(W.I18N && W.I18N.lang === "en"); }
  function L(s, e) { return sv() ? s : e; }
  function ic(n) { try { return W.PNI && W.PNI.has(n) ? W.PNI.svg(n) : ""; } catch (e) { return ""; } }
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === "text") e.textContent = v; else if (k === "html") e.innerHTML = v; else if (k === "class") e.className = v;
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  // pure: the group's next plan (the server gives the name of the group, not its id): started less than 3 hours ago, or starts within 18 hours
  function pick(list, name, now) {
    return (list || []).filter(function (x) {
      var d = Date.parse(x && x.starts_at) - now;
      return x && x.live && x.status === "open" && x.group_name === name && x.my_answer !== "no" && d > -3 * 36e5 && d < AHEAD;
    }).sort(function (a, b) { return Date.parse(a.starts_at) - Date.parse(b.starts_at); })[0] || null;
  }
  function title(x) { try { return W.INVITE.cleanTitle(x.title, x.place) || x.title; } catch (e) { return String(x.title || ""); } }
  function when(x) { try { return W.EVLINK.when(x.starts_at); } catch (e) { return ""; } }
  function left(x) {
    var m = Math.round((Date.parse(x.starts_at) - Date.now()) / 6e4);
    return m <= 0 ? L("har börjat", "has started") : m < 60 ? L("om ", "in ") + m + " min" : L("om ", "in ") + Math.floor(m / 60) + L(" tim", " h");
  }
  function who(x) {
    var a = []; if (x.yes | 0) a.push((x.yes | 0) + L(" kommer", " coming")); if (x.maybe | 0) a.push((x.maybe | 0) + L(" kanske", " maybe"));
    return a.join(", ") || L("ingen har svarat än", "no answers yet");
  }
  function shareText(x) { return title(x) + ", " + when(x) + L(". Kommer du? Svara här, du behöver ingen app:", ". Are you coming? Answer here, no app needed:"); }

  function share(x, b) {   // runs inside the tap
    var E = W.EVLINK, text = shareText(x), sent = false;
    var go = function (tok) {
      if (!tok) { A.toast(L("Det gick inte att skapa länken. Försök igen.", "Could not make the link. Try again."), { err: true }); return; }
      var url = E.link(tok), copy = function () { A.copyText(text + " " + url); A.toast(L("Länken är kopierad. Klistra in den i Messenger eller Snap.", "Link copied. Paste it in Messenger or Snap."), { id: "gplan" }); };
      if (!navigator.share) { copy(); return; }
      try { navigator.share({ title: title(x), text: text, url: url }).catch(function (e) { if (!e || e.name !== "AbortError") copy(); }); } catch (e) { copy(); }
    };
    if (b.__tok) { go(b.__tok); return; }
    E.prep(x.id).then(function (t) { b.__tok = t; if (!sent) { sent = true; go(t); } });
  }
  function answer(wrap, x, a) {
    var was = x.my_answer; if (was === a) return;
    x.my_answer = a; draw(wrap, x);
    A.rpc("invite_answer", { p_id: x.id, p_answer: a }).then(function (r) {
      if (r.error) { x.my_answer = was; draw(wrap, x); A.toast(L("Svaret gick inte fram. Försök igen.", "Your answer did not get through. Try again."), { err: true }); return; }
      var d = A.parseData(r.data) || {}; ["yes", "maybe", "no", "my_answer"].forEach(function (k) { if (d[k] != null) x[k] = d[k]; });
      if (d.push_yes) A.invoke("notify-group", { event: "invite_yes", invite_id: x.id });
      if (a === "no") A.toast(L("Okej, vi ses nästa gång.", "Okay, rest well. See you next time."), { id: "gplan" });
      draw(wrap, x); try { W.INVITE._poll(true); } catch (e) {}
    });
  }
  function draw(wrap, x) {
    var box = wrap.querySelector(":scope > .gpg-plan"), key = x ? [x.id, x.title, x.starts_at, x.yes, x.maybe, x.my_answer, left(x), sv()].join("|") : "";
    if (!x) { if (box) box.remove(); return; }
    if (box && box.getAttribute("data-k") === key) return;
    if (!box) { box = h("section", { class: "gpg-plan", "aria-label": L("Gruppens plan", "The group's plan") }); wrap.appendChild(box); }
    var tok = box.__tok && box.__id === x.id ? box.__tok : ""; box.setAttribute("data-k", key); box.__id = x.id; box.textContent = "";
    var bar = x.bar_id && W.BARS && W.BARS.byId ? W.BARS.byId(x.bar_id) : null, place = (bar && bar.name) || x.place || "", t = title(x), K = W.PN.barkit; if (K) place = K.short(place);   // polish2: "La Parma", never "La Parm…"
    // I have not answered: "Jag kommer" is the one big button and sending is the round button in the corner. Then the other way round.
    // (gpl-yes, not btn-amber: pnds.js keeps only the first amber button in the DOM, and that is the send button of the small chat further down.)
    var asks = !x.mine && !/^(yes|maybe|no)$/.test(x.my_answer), words = L("Skicka i Messenger, Snap …", "Send in Messenger, Snap …");
    var b = h("button", { type: "button", class: asks ? "gpl-i" : "btn gpl-s", "aria-label": asks ? words : null, html: ic("share") + (asks ? "" : "<span>" + words + "</span>"), onclick: function () { share(x, b); } });
    b.__tok = tok;
    box.appendChild(h("div", { class: "gpl-top" }, [h("button", { type: "button", class: "gpl-h", "aria-label": t + ", " + when(x) + ", " + who(x) + L(". Visa planen", ". Show the plan"), onclick: function () { W.INVITE.open(x.id); } }, [
      h("span", { class: "pn-gp-ti pn-acc-live", "aria-hidden": "true", html: ic("calendar") }),
      h("span", { class: "gpl-t" }, [h("b", { text: t }), h("small", { text: when(x) + " · " + left(x) + (place && t.toLowerCase().indexOf(place.toLowerCase()) < 0 ? " · " + place : "") }), h("small", { class: "gpl-w", text: who(x) })]),
      asks ? null : h("span", { class: "pn-gp-chev", "aria-hidden": "true", html: ic("chev-right") })]), asks ? b : null]));
    if (!x.mine) box.appendChild(h("div", { class: asks ? "gpl-ask" : "ds-seg gpl-a", role: "radiogroup", "aria-label": L("Kommer du?", "Are you coming?") }, [["yes", L("Jag kommer", "I'm coming")], ["maybe", L("Kanske", "Maybe")], ["no", L("Kan inte", "Can't")]].map(function (a) {
      return h("button", { type: "button", role: "radio", class: asks ? "btn" + (a[0] === "yes" ? " gpl-yes" : "") : null, "data-a": a[0], "aria-checked": String(x.my_answer === a[0]), text: a[1], onclick: function () { answer(wrap, x, a[0]); } });
    })));
    if (!asks) box.appendChild(b);
    if (!tok) W.EVLINK.prep(x.id).then(function (y) { b.__tok = box.__tok = y; if (!y) b.hidden = true; });   // an old server has no plan link
  }
  function paint(wrap) { var g = wrap.__g, c = W.OLNU_CONFIG || {}; if (A && A.LIVE && c.groupPlan !== false && g && !g.evg && !g.ev) draw(wrap, pick(W.INVITE && W.INVITE._list ? W.INVITE._list() : [], g.name, Date.now())); }

  W.GPLAN = (W.PN = W.PN || {}).gplan = {
    paint: paint, pick: pick, shareText: shareText,
    init: function (api) { A = api; },
    onPoll: function () { [].forEach.call(document.querySelectorAll(".gpg"), paint); }
  };
  if (W.PN && W.PN.mod) W.PN.mod("GPLAN");
})();
