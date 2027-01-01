/* Öl Nu — 🔔 INKORG (social2; migration 0124 my_inbox). Discord "Notifications" pattern: everything that waits for
   ME in one list, with the answer buttons right in the row:
     🤝 friend requests · 📨 event invites (✅ / 🤔 / ❌) · ✅ RSVPs to my events · 📸 lägesrapport to answer ·
     🪖 call-outs (✅ Kommer / ❌) · ⚔️ duel challenges (Anta / Nej) · 👥 a group link I opened but did not join yet.
   Entry point (no new map button): a third tab "🔔 Inkorg" in the bottom Grupper sheet (next to Grupper | Vänner)
   and a small red count on the EXISTING Grupper button (#btn-groups). Opening the tab marks everything as seen;
   seen rows stay but fade (Discord: "read items fade, no clearing").
   The buttons use each module's own path where it exists (INVITE.open(id, answer), RALLY.openLink(id, "yes"),
   CHIEF.openStatusLink(id)), so pushes, toasts and ETA chips stay exactly as before.
   Hooks (app.js mods, after INVITE): init, onAuthed, onPoll, groupsSheet, applyText.
   Public: INBOX.open(), INBOX.count(), INBOX.refresh(). Missing RPC (old server) → tab and badge hide. */
(function () {
  "use strict";
  var U = window.U, I = window.I18N;
  var A = null, off = false, openSeen = null, items = [], loadedAt = 0, busy = null, wantTab = false, pane = null, srvSkew = 0;
  var gotOnce = false;   // fixS T-13: no "Inga order" before the first my_inbox answer
  var SEEN = "olnu.ibSeen", TAB = "olnu.ibTab", POLL_MS = 60000, OPEN_MS = 20000;
  function sv() { return !I || I.lang !== "en"; }
  function L(s, e) { return sv() ? s : e; }
  var lastPick = {};
  function pick(key, a) {
    var i = Math.floor(Math.random() * a.length);
    if (a.length > 1 && i === lastPick[key]) i = (i + 1) % a.length;
    lastPick[key] = i; return a[i];
  }
  function ls(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === "text") e.textContent = v; else if (k === "class") e.className = v;
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function wdays() { return sv() ? ["sön", "mån", "tis", "ons", "tors", "fre", "lör"] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]; }
  function hhmm(d) { return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
  function dayNo(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
  function when(iso) {
    var d = new Date(iso); if (isNaN(d)) return "";
    var hm = hhmm(d);
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var day = Math.round((dayNo(d) - today) / 864e5);
    if (day === 0) return L("ikväll ", "tonight ") + hm;
    if (day === 1) return L("i morgon ", "tomorrow ") + hm;
    return wdays()[d.getDay()] + " " + d.getDate() + "/" + (d.getMonth() + 1) + " " + hm;
  }
  // sweepH G19: since 0541 a row can be 7 days old. "3 d" / "20 tim" did not say WHICH day. Today: "N min" / "N tim".
  // Yesterday: "igår 21:40". 2–6 days: the weekday + time ("tis 21:40"). Older: the date ("4/12").
  function ago(iso) {
    var t = Date.parse(iso), now = Date.now() - srvSkew, m = Math.round((now - t) / 60000);
    if (!isFinite(m)) return "";
    if (m < 1) return L("nyss", "just now");
    var d = new Date(t), t0 = new Date(now); t0.setHours(0, 0, 0, 0);
    var day = Math.round((t0.getTime() - dayNo(d)) / 864e5);
    if (day <= 0) return m < 60 ? m + " min" : Math.round(m / 60) + L(" tim", " h");
    if (day === 1) return L("igår ", "yesterday ") + hhmm(d);
    if (day < 7) return wdays()[d.getDay()] + " " + hhmm(d);
    return d.getDate() + "/" + (d.getMonth() + 1);
  }

  /* ---------- texts ---------- */
  var HEAD = [["Allt som väntar på dig. Svara direkt här.", "Everything waiting for you. Answer right here."], ["Order, förfrågningar och samlingar – på ett ställe.", "Orders, requests and gatherings – in one place."]];
  function P(a) { var x = pick(a[0][0], a); return sv() ? x[0] : x[1]; }

  /* ---------- data ---------- */
  function seenAt() { return +ls(SEEN, "0") || 0; }
  function localItems() {
    var out = [];
    var c = (U.cleanCode ? U.cleanCode(ls("olnu.jn.pending", "")) : "");
    if (c && c.length === 6 && ls("olnu.jn.done", "") !== c) {
      var at = +ls("olnu.jn.pendingAt", "0"); if (!at) { at = Date.now(); lsSet("olnu.jn.pendingAt", String(at)); }
      out.push({ k: "join:" + c, type: "join", code: c, at: new Date(at + srvSkew).toISOString(), local: true });
    }
    return out;
  }
  // fixS T-13: a Gängkamp challenge DUEL already knows (duel_poll: incoming + pending) shows here at once, also when
  // my_inbox is late (it waits in rpc_bundle2) or missed it. Same row as the server's duel item (k "duel:<id>").
  var answered = {};
  function gkFlag() { return !!(window.PN_CFG && window.PN_CFG.gangkamp); }   // I-41: Gängkamp hidden unless PN_CFG.gangkamp
  function duelItems() {
    if (!gkFlag()) return [];
    var D = window.DUEL, d = null; try { d = D && D.data ? D.data() : null; } catch (e) { d = null; }
    var have = {}; items.forEach(function (x) { have[x.k] = 1; });
    return ((d && Array.isArray(d.duels)) ? d.duels : []).filter(function (x) {
      return x && x.id != null && x.incoming && x.status === "pending" && !have["duel:" + x.id] && !(answered["duel:" + x.id] > Date.now() - 600000)
        && !(x.answer_by && Date.parse(x.answer_by) <= Date.now());
    }).map(function (x) {
      return { k: "duel:" + x.id, type: "duel", id: x.id, group_id: x.group && x.group.id, group_name: x.group && x.group.name, opp: x.opp && x.opp.name,
        answer_by: x.answer_by, at: x.created_at || new Date().toISOString(), local: true };
    });
  }
  function all() { return localItems().concat(items.filter(function (x) { return (gkFlag() || x.type !== "duel") && !(answered[x.k] > Date.now() - 600000); }), duelItems()); }
  function unseen() { var s = seenAt(); return all().filter(function (x) { return (Date.parse(x.at) || 0) - srvSkew > s; }).length + feedUnseen(); }
  /* ---------- nights2 (logs2 item 4): notices push did not deliver (my_ntf_feed, 0390 + 0541: 7 days, max 20) ----------
     The server holds back pushes over the night cap (1 "ute" push per night, 4 in all, the digest once a week) and keeps
     them in ntf_feed. They were never shown to people WITH push (push.js autoFeed shows them only when push is off):
     117 rows, 0 seen (logs2). Now: a section "Missade notiser" under the Inkorg list; unseen ones join the red count.
     Loaded once after start (8 s, not in the start rush) and each time the tab opens. Missing RPC = no section. */
  var feed = [], feedOff = false, feedAt = 0, feedBusy = null;
  function feedUnseen() { return feed.filter(function (x) { return x && !x.seen; }).length; }
  function loadFeed(force) {
    if (feedOff || !A || !A.LIVE || !A.authed || !A.authed()) return Promise.resolve();
    if (!force && Date.now() - feedAt < POLL_MS) return Promise.resolve();
    try { if (!force && window.X8 && window.X8.busy && window.X8.busy()) return Promise.resolve(); } catch (e) {}   // the server back-off: no background read
    if (feedBusy) return feedBusy;
    feedAt = Date.now();
    feedBusy = A.rpc("my_ntf_feed").then(function (r) {
      feedBusy = null;
      if (r.error) { if (U.missing && U.missing(r.error)) feedOff = true; return; }
      var d = A.parseData(r.data) || {};
      var nf = (Array.isArray(d.items) ? d.items : []).filter(function (x) { return x && x.title; }).slice(0, 20);
      var sig = function (a) { return a.map(function (x) { return x.id + (x.seen ? "s" : ""); }).join(","); };
      if (sig(nf) === sig(feed)) return false;   // same list: the open tab is not drawn again (nothing pops in)
      feed = nf;
      paintBadge();
      return true;
    }, function () { feedBusy = null; });
    return feedBusy;
  }
  function feedSeen() {
    if (!feedUnseen()) return;
    feed.forEach(function (x) { x.seen = true; });
    A.rpc("ntf_feed_seen").then(function () {}, function () {});
    paintBadge();
  }
  function feedOpen(x) {
    var u = String(x.url || "/");
    try { if (window.PNLOG) window.PNLOG.event("push.feed", { k: x.kind, a: "open", w: x.why }); } catch (e) {}
    var P = window.PUSH;
    if (P && P.route && P.route(u)) return;
    if (u === "/" || u.charAt(0) !== "/") { try { A.closeSheet(); } catch (e) {} return; }
    try { location.href = "." + u; } catch (e) {}
  }
  function feedRow(x) {
    var li = h("li", { class: "ib-item sa-ib ib-ntf" + (x.seen ? " ib-old" : "") });
    var ti = h("span", { class: "ib-ico sa-ib-ti pn-acc-group", "aria-hidden": "true" }); ti.innerHTML = ic("bell");
    var main = h("div", { class: "ib-main sa-ib-main", role: "button", tabindex: "0" }, [h("b", { class: "ib-t", text: String(x.title || "") }),
      h("small", { class: "ib-s", text: window.PN && window.PN.chatline ? window.PN.chatline.brief(x.body) : String(x.body || "") })]);   // lane chat F2: no "[öl:id]"
    main.addEventListener("click", function () { feedOpen(x); });
    main.addEventListener("keydown", function (e) { if (e.key === "Enter") feedOpen(x); });
    li.appendChild(ti); li.appendChild(main); li.appendChild(h("small", { class: "ib-ago muted", text: ago(x.at) }));
    return li;
  }
  function feedSection() {
    if (!feed.length) return null;
    var sec = h("section", { class: "ib-feed", "aria-label": L("Missade notiser", "Missed notifications") });
    sec.appendChild(h("h3", { class: "ib-fh", text: L("Missade notiser", "Missed notifications") }));
    sec.appendChild(h("p", { class: "ib-fs muted", text: L("Max en notis per kväll om vänner ute. Resten samlas här i 7 dagar.",
      "Max one notification a night about friends out. The rest stay here for 7 days.") }));
    var ul = h("ul", { class: "ib-list ib-flist" });
    feed.forEach(function (x) { ul.appendChild(feedRow(x)); });
    sec.appendChild(ul);
    return sec;
  }
  function load(force) {
    if (off || !A || !A.LIVE || !A.authed || !A.authed()) { gotOnce = true; return Promise.resolve(); }
    var gap = pane && document.body.contains(pane) && !pane.hidden ? OPEN_MS : POLL_MS;
    if (!force && Date.now() - loadedAt < gap) return Promise.resolve();
    if (busy) return busy;
    loadedAt = Date.now();
    busy = A.rpc("my_inbox").then(function (r) {
      busy = null; gotOnce = true;
      if (r.error) { if (U.missing && U.missing(r.error)) { off = true; paintBadge(); hideTab(); } return; }
      var d = A.parseData(r.data) || {};
      if (d.now) srvSkew = Date.parse(d.now) - Date.now();
      items = Array.isArray(d.items) ? d.items : [];
      paintBadge();
      if (pane && document.body.contains(pane) && !pane.hidden) render(pane, false);
    });
    return busy;
  }

  /* ---------- badge on the existing Grupper button + the tab ---------- */
  function paintBadge() {
    var n = off ? 0 : unseen();
    var b = document.getElementById("btn-groups");
    var nb = n; try { if (window.DM && window.DM.unread) nb += window.DM.unread() | 0; } catch (e) {} try { nb += window.PN.chatnew.total() | 0; } catch (e) {}   // 💬 unread DMs join the count · lane chat: new lines in my group chats
    if (b) {
      var s = document.getElementById("ib-badge");
      if (!s) { s = h("span", { id: "ib-badge", class: "ib-badge", "aria-hidden": "true" }); b.appendChild(s); }
      s.textContent = nb > 9 ? "9+" : String(nb); s.hidden = !nb;
      b.classList.toggle("ib-has", !!nb);
      if (nb) b.setAttribute("data-ib", String(nb)); else b.removeAttribute("data-ib");
      if (window.HANDS) window.HANDS.groupsName();
    }
    document.querySelectorAll(".ib-tabn").forEach(function (x) { x.textContent = n ? String(n > 9 ? "9+" : n) : ""; x.hidden = !n; });
  }
  // fixS T-13: DUEL answers after my_inbox (own poll): repaint the count when its incoming challenges change (no request)
  var duelSig = "";
  U.vInterval(function () {
    if (!A || off) return;
    var sg = duelItems().map(function (x) { return x.k; }).join(",");
    if (sg !== duelSig) { duelSig = sg; paintBadge(); if (pane && document.body.contains(pane) && !pane.hidden) render(pane, false); }
  }, 4000);
  function hideTab() { document.querySelectorAll(".ib-tab").forEach(function (x) { x.hidden = true; }); }

  /* ---------- rows ---------- */
  // social-a R1-09: one row style (PNI icon tile in the accent, tonal primary, ghost ✕), no coloured stripe, no emoji.
  function esc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function ic(n) { try { return window.PNI && window.PNI.has(n) ? window.PNI.svg(n) : ""; } catch (e) { return ""; } }
  function row(x, old) {
    var li = h("li", { class: "ib-item sa-ib ib-" + x.type + (old ? " ib-old" : ""), "data-k": x.k });
    var ico = "", acc = "group", title = "", sub = "", acts = [], tap = null;
    var name = x.name || x.from || "?";
    // kind: "yes" = the tonal amber main answer (check icon), "x" = ghost ✕, "maybe" = ghost ?
    function act(label, kind, fn, aria) {
      var b = h("button", { type: "button", class: "btn btn-small ib-b " + (kind === "yes" ? "sa-ib-yes" : "sa-ib-no ib-x"), "aria-label": aria || null,
        onclick: function (e) { e.stopPropagation(); fn(e.currentTarget); } });
      if (kind === "yes") b.innerHTML = ic("check") + "<span>" + esc(label) + "</span>";
      else b.innerHTML = ic(kind === "maybe" ? "help" : "x");
      return b;
    }
    var NO = L("Nej", "No");
    if (x.type === "friend") {
      ico = "user-plus"; acc = "live"; title = L(name + " vill bli din vän", name + " wants to be your friend");
      sub = x.home_town && window.HOMETOWN && window.HOMETOWN.label ? window.HOMETOWN.label(x.home_town) : L("Vänförfrågan", "Friend request");
      acts = [act(L("Ja", "Yes"), "yes", function (b) { friend(x, true, b); }), act("", "x", function (b) { friend(x, false, b); }, L("Nej tack", "No thanks"))];
      tap = function () { if (window.PROFCARD && window.PROFCARD.open) window.PROFCARD.open({ fid: x.id, name: name }); };   // lane profile: who is it?
    } else if (x.type === "inv") {
      ico = "mail"; acc = "event"; title = cleanT(x.title, x.place) || L("Inbjudan", "Invite");
      sub = (x.from ? L("Från ", "From ") + x.from + " · " : "") + when(x.starts_at) + (x.place ? " · " + x.place : "");
      tap = function () { openInv(x.id); };
      acts = [act(L("Kommer", "Going"), "yes", function () { openInv(x.id, "yes"); }), act("", "maybe", function () { openInv(x.id, "maybe"); }, L("Kanske", "Maybe")),
        act("", "x", function () { openInv(x.id, "no"); }, NO)];
    } else if (x.type === "rsvp") {
      ico = x.answer === "yes" ? "check" : "help"; acc = "live";
      title = x.answer === "yes" ? L(name + " kommer!", name + " is coming!") : L(name + " kanske kommer", name + " might come");
      sub = cleanT(x.title, x.place) + " · " + when(x.starts_at);
      tap = function () { openInv(x.id); };
    } else if (x.type === "status") {
      ico = "camera"; acc = "cam"; title = L("Lägesrapport! " + (x.from || L("Chefen", "The chief")) + " vill se läget", "Status report! " + (x.from || "The chief") + " wants a photo");
      sub = (x.group_name || "") + " · " + L("svara med ett foto", "answer with a photo");
      acts = [act(L("Svara", "Answer"), "yes", function () { if (window.CHIEF && window.CHIEF.openStatusLink) window.CHIEF.openStatusLink(x.id); })];
    } else if (x.type === "rally") {
      ico = "megaphone"; acc = "safe"; title = (x.name || "?") + ": " + (x.body || L("Kom hit!", "Come here!"));
      sub = (x.group_name || "") + (x.place ? " · " + x.place : "") + (x.yes ? " · " + L(x.yes + " på väg", x.yes + " on the way") : "");
      tap = function () { if (window.RALLY && window.RALLY.openLink) window.RALLY.openLink(x.id); };
      acts = [act(L("Kommer", "Coming"), "yes", function () { if (window.RALLY && window.RALLY.openLink) window.RALLY.openLink(x.id, "yes"); else rally(x, "yes"); }),
        act("", "x", function (b) { rally(x, "no", b); }, NO)];
    } else if (x.type === "duel") {
      ico = "swords"; acc = "games"; title = L((x.opp || "?") + " utmanar " + (x.group_name || "er") + "!", (x.opp || "?") + " challenges " + (x.group_name || "you") + "!");
      sub = L("Gruppkamp ikväll. Svara innan " + (x.answer_by ? U.timeHM(x.answer_by) : "kl 05"), "Group battle tonight. Answer before " + (x.answer_by ? U.timeHM(x.answer_by) : "05:00"));
      tap = function () { if (window.DUEL && window.DUEL.open && x.group_id) window.DUEL.open({ id: x.group_id, name: x.group_name || "" }); };   // fixS T-13: the Gängkamp sheet
      acts = [act(L("Anta", "Accept"), "yes", function (b) { duel(x, true, b); }), act("", "x", function (b) { duel(x, false, b); }, NO)];
    } else if (x.type === "join") {
      ico = "users"; acc = "group"; title = L("Du blev inbjuden till en grupp", "You were invited to a group");
      sub = L("Kod ", "Code ") + x.code;
      acts = [act(L("Gå med", "Join"), "yes", function (b) { joinCode(x, b); })];
    }
    var main = h("div", { class: "ib-main sa-ib-main" }, [h("b", { class: "ib-t", text: title }), h("small", { class: "ib-s", text: sub })]);
    var ti = h("span", { class: "ib-ico sa-ib-ti pn-acc-" + acc, "aria-hidden": "true" }); ti.innerHTML = ic(ico);
    li.appendChild(ti);
    li.appendChild(main);
    li.appendChild(h("small", { class: "ib-ago muted", text: ago(x.at) }));
    if (acts.length) li.appendChild(h("div", { class: "ib-acts sa-ib-acts" }, acts));
    if (tap) { main.setAttribute("role", "button"); main.setAttribute("tabindex", "0"); main.addEventListener("click", tap); main.addEventListener("keydown", function (e) { if (e.key === "Enter") tap(); }); }
    return li;
  }
  function cleanT(t, place) { try { if (window.INVITE && window.INVITE.cleanTitle) return window.INVITE.cleanTitle(t, place); } catch (e) {} return String(t || ""); }
  function gone(x) { answered[x.k] = Date.now(); items = items.filter(function (y) { return y.k !== x.k; }); paintBadge(); if (pane) render(pane, false); setTimeout(function () { load(true); }, 1500); }
  function err(r) { A.toast(A.errMsg ? A.errMsg(r.error) : L("Det gick inte. Försök igen.", "That failed. Try again."), { err: true }); }
  function friend(x, yes, b) {
    b.disabled = true;
    A.rpc("friend_answer", { p_id: +x.id, p_accept: !!yes, p_name: A.getName ? A.getName() || null : null }).then(function (r) {
      if (r.error) { b.disabled = false; err(r); return; }
      A.toast(yes ? L(pick("fy", ["🤝 Nu är ni vänner, " + (x.name || "") + " och du!", "🤝 Vänskap bekräftad. Skål på det!", "🤝 Ny kamrat i leden!"]), "🤝 You are friends now!") : L("Okej, nej tack.", "Okay, declined."), { id: "ib" });
      gone(x);
      if (yes) friendsAgain();
    });
  }
  // fixS T-23: the Vänner tab of this sheet was built before the answer (near.js buildFriends): build it again in place so
  // the new friend is in "Mina vänner" at once. Only near.js' own parts are replaced; the Meddelanden box (dm.js) stays.
  function friendsAgain() {
    try { if (window.WARM && window.WARM.clear) window.WARM.clear(); } catch (e) {}   // the cached my_friends / friend_list are old now
    var fp = document.getElementById("inv-pane-f");
    if (!fp || !fp.querySelector(".nr-flist") || !window.NEAR || !window.NEAR.buildFriends) return;
    try {
      var lst = fp.querySelector(".nr-flist"), hd = lst.previousElementSibling;
      if (hd && hd.tagName === "H3") hd.remove();
      [].slice.call(fp.querySelectorAll(":scope > .sa-vtop, :scope > .nr-in, :scope > .nr-flist, :scope > .nr-out, :scope > .nr-share, :scope > .nr-priv")).forEach(function (n) { n.remove(); });
      window.NEAR.buildFriends(fp);
    } catch (e) {}
    try { if (window.SUGGEST && window.SUGGEST.refresh) window.SUGGEST.refresh(); } catch (e) {}
  }
  function openInv(id, ans) { if (window.INVITE && window.INVITE.open) { window.INVITE.open(id, ans); setTimeout(function () { load(true); }, 2500); } }
  function rally(x, ans, b) {
    if (b) b.disabled = true;
    A.rpc("answer_rally", { p_rally_id: +x.id, p_answer: ans }).then(function (r) {
      if (r.error) { if (b) b.disabled = false; err(r); return; }
      if (ans === "yes") A.invoke("notify-group", { event: "rally_yes", rally_id: +x.id });
      gone(x);
    });
  }
  function duel(x, yes, b) {
    b.disabled = true;
    A.rpc("duel_answer", { p_duel_id: +x.id, p_accept: !!yes }).then(function (r) {
      if (r.error) { b.disabled = false; err(r); return; }
      duelDone(x, yes);
      // fixC N-20: the answer toast has a button (rank 3 in app.js toast()), so DUEL's "X utmanar …" toast (also rank 3,
      // 12 s) does not hide it; that old toast for this duel goes away, it is answered.
      try { [].forEach.call(document.querySelectorAll("#toasts .toast"), function (t) { if (/utmanar|challenges/.test(t.textContent) && (!x.opp || t.textContent.indexOf(x.opp) >= 0)) t.remove(); }); } catch (e) {}
      var openG = function () { if (window.DUEL && window.DUEL.open && x.group_id) window.DUEL.open({ id: x.group_id, name: x.group_name || "" }); };
      A.toast(yes ? L(pick("dy", ["⚔️ Duellen är igång! För gruppens ära.", "⚔️ Utmaningen antagen. Nu kör vi!", "⚔️ Krig! Duellen håller till kl 05."]), "⚔️ The duel is on!") : L("Duellen avböjd.", "Duel declined."),
        yes && x.group_id && window.DUEL && window.DUEL.open ? { id: "ib", ms: 6000, action: { label: L("Öppna", "Open"), fn: openG } } : { id: "ib" });
      gone(x);
    });
  }
  // fixC N-20: DUEL keeps its last duel_poll (pending + incoming) until its next poll: mark this duel answered there, so the
  // Gängkamp tile ("Utmaning från …"), the red count and DUEL's own toast follow the answer now (the next poll confirms it).
  function duelDone(x, yes) {
    try {
      var D = window.DUEL, dd = D && D.data ? D.data() : null;
      ((dd && dd.duels) || []).forEach(function (q) { if (q && String(q.id) === String(x.id)) { q.incoming = false; q.status = yes ? "active" : "declined"; } });
      var s = U.ls.getJSON("olnu.duelSeen", {}) || {}; s["in" + x.id] = Date.now(); U.ls.setJSON("olnu.duelSeen", s);
    } catch (e) {}
    try { [].forEach.call(document.querySelectorAll(".sa-gk"), function (b) { if (b.__sub) b.__sub(); }); } catch (e) {}
    try { A.updateCounts(); } catch (e) {}
  }
  function joinCode(x, b) {
    b.disabled = true;
    A.withName(function () {
      A.rpc("join_group", { p_code: x.code, p_display_name: A.getName() }).then(function (r) {
        b.disabled = false;
        if (r.error) { lsSet("olnu.jn.pending", null); err(r); render(pane, false); return; }
        var g = A.parseData(r.data) || {};
        lsSet("olnu.jn.done", x.code); lsSet("olnu.jn.pending", null);
        A.toast(L("✅ Du är med i " + (g.name || "gruppen") + "!", "✅ You're in " + (g.name || "the group") + "!"), { id: "ib" });
        try { A.refresh(); } catch (e) {}
        A.showGroups();
      });
    });
  }

  // d-social (design 09, I-114): the ONE empty state (ds.css .ds-estate): a fact, what this tab shows, one action.
  function emptyState() {
    var box = h("div", { class: "ds-estate ib-empty" });
    var i = h("span", { class: "ds-estate-i", "aria-hidden": "true" }); i.innerHTML = ic("inbox");
    box.appendChild(i);
    box.appendChild(h("b", { text: L("Inget väntar på dig", "Nothing is waiting for you") }));
    box.appendChild(h("p", { text: L("Inbjudningar och frågor från gruppen hamnar här. Du svarar direkt i listan.", "Invites and questions from your friends land here. You answer right in the list.") }));
    if (window.INVITE && window.INVITE.openCreate) {
      var b = h("button", { type: "button", class: "ds-estate-a ib-none-inv", onclick: function () { try { window.INVITE.openCreate({}); } catch (e) {} } });
      b.innerHTML = ic("user-plus") + "<span>" + esc(L("Bjud in gruppen", "Invite your friends")) + "</span>";
      box.appendChild(b);
    }
    return box;
  }

  function render(box, markSeen) {
    var before = openSeen != null ? openSeen : seenAt();   // rows seen before this opening fade
    box.innerHTML = "";
    var list = all().slice().sort(function (a, b) { return (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0); });
    if (list.length || !gotOnce) box.appendChild(h("p", { class: "ib-head muted", text: P(HEAD) }));
    if (!list.length && !gotOnce) { box.appendChild(h("p", { class: "ib-loading muted", role: "status", text: L("Hämtar…", "Loading…") })); return; }
    if (!list.length && !feed.length) window.PN.fill.empty(box, ["my_inbox"], { what: ["inkorgen", "the inbox"], fn: function () { load(true).then(function () { render(box, false); }); } }, emptyState);   // lane offline: a failed answer is never "Inget väntar på dig"
    else if (list.length) {
      var ul = h("ul", { class: "ib-list" });
      list.forEach(function (x) { ul.appendChild(row(x, (Date.parse(x.at) || 0) - srvSkew <= before)); });
      box.appendChild(ul);
    }
    var fs = feedSection(); if (fs) box.appendChild(fs);   // nights2
    if (markSeen) {
      var mx = 0; list.forEach(function (x) { mx = Math.max(mx, (Date.parse(x.at) || 0) - srvSkew); });
      lsSet(SEEN, String(Math.max(before, mx, Date.now() - 1000)));
      paintBadge();
    }
  }

  /* ---------- the tab (inside INVITE's Grupper | Vänner sheet) ---------- */
  function groupsSheet(body) {
    if (off || !A || !A.LIVE) return;
    var bar = body.querySelector(".inv-tabs");
    if (!bar) return;
    pane = h("div", { class: "inv-pane ib-pane", id: "inv-pane-i", role: "tabpanel", hidden: true });
    var n = h("span", { class: "ib-tabn", hidden: true });
    var tab = h("button", { type: "button", role: "tab", class: "ib-tab", "data-t": "i", "aria-controls": "inv-pane-i", "aria-selected": "false" }, [L("🔔 Inkorg", "🔔 Inbox"), n]);
    function others() { return [].slice.call(body.querySelectorAll(".inv-pane")).filter(function (p) { return p !== pane; }); }
    function show() {
      others().forEach(function (p) { p.hidden = true; });
      pane.hidden = false;
      openSeen = seenAt();
      [].slice.call(bar.querySelectorAll("button")).forEach(function (b) { b.setAttribute("aria-selected", String(b === tab)); });
      lsSet(TAB, "1");
      render(pane, true);
      load(true).then(function () { if (!pane.hidden) render(pane, true); });
      loadFeed(true).then(function (changed) { if (!pane.hidden) { if (changed) render(pane, true); feedSeen(); } });   // nights2
    }
    tab.addEventListener("click", show);
    bar.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("button");
      if (b && b !== tab && bar.contains(b)) { pane.hidden = true; tab.setAttribute("aria-selected", "false"); lsSet(TAB, "0"); }
    }, true);
    bar.appendChild(tab);
    bar.classList.add("ib-3");
    body.appendChild(pane);
    paintBadge();
    if (wantTab || ls(TAB, "0") === "1") { wantTab = false; show(); }
  }
  function open() {
    if (!A || !A.LIVE || !A.showGroups) return false;
    wantTab = true; A.showGroups(); return true;
  }
  // polish3 I-68: the Grupper button opens Grupper (not the remembered Inkorg tab); INBOX.open() still opens Inkorg
  document.addEventListener("click", function (e) {
    if (e.target && e.target.closest && e.target.closest("#btn-groups")) { wantTab = false; lsSet(TAB, "0"); }
  }, true);

  window.INBOX = {
    init: function (api) {
      A = api;
      /* ⚡ SPEED: no own resume poll (app.js polls once after the session refresh; onPoll does the rest) */
    },
    onAuthed: function () { load(true); setTimeout(function () { loadFeed(false); }, 8000); },   // nights2: the feed after the start rush
    onPoll: function () { load(false); try { paintBadge(); } catch (e) {} },   // fixS T-13: a DUEL challenge counts at once
    // inst: warm.js showed a cached my_inbox and the server has newer items → load again (served from the fresh
    // cache, no new request) and repaint the open tab in place.
    onWarm: function (fn) { if (fn !== "my_inbox") return; try { if (window.WARM) window.WARM.openWin(60); } catch (e) {} load(true); },
    groupsSheet: function (body) { try { groupsSheet(body); } catch (e) { try { console.warn("olnu inbox", e); } catch (x) {} } },
    applyText: function () { paintBadge(); },
    open: open, paint: paintBadge, count: function () { return off ? 0 : unseen(); }, refresh: function () { return load(true); },
    _items: function () { return all(); }, _feed: function () { return feed; }, _loadFeed: loadFeed
  };
})();
