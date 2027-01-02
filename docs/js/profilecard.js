/* PintsNow — ONE person profile (lane profile, owner 13 Dec 2026: "When I click on someone, I want to see their profile,
   and then maybe it's friends or not and stuff"). Before: a small card (b1people I-12) that did not feel like a profile, and
   the Vänner rows opened nothing at all.
   PROFCARD.open(o) opens the profile as a sheet (a js/sheetnav.js level: back = the screen it came from). It is opened from
   every place a person shows: Vänner rows (js/near.js), group members + chat names (js/social.js), the DM header (js/dm.js),
   the "Gänget ikväll" strip (js/gpage.js), Folk här (js/app-crowd.js), a named map pin (beerPopupHTML below) and my own top-list row.
   o = { name, is_me, live, n, noMsg, back,
         key            (friend_list / avatars_for(null) key)  |  g: {id, name} + k (member key of that chat)  |
         pin            (map pin id)                           |  fid (friendships id) }
   Server: person_profile (0539) answers ONE shape per privacy level (me / blocked / known / stranger) and never a position,
   a town or a count. A server without 0539 (PGRST202) = the old card's reads (group_friend_states, avatars_for, beerlib_favs_for).
   The page: big avatar (the character in its uniform), name, rank, medals, ONE friend control, Skriv / Bjud in / Hitta,
   shared groups, favourite beers (beerlib privacy), and "⋯" = Ta bort vän / Anmäl / Blockera. Me: the same page + Redigera.
   Strangers (an event chat, a DM): name, avatar, rank. Blocked by me: name + Häv blockering. Styles: social2.css (pc-*).
   Lane card (1 Jan 2027, R4 6.1): the first thing on the page is the friend card (js/friendcard.js): face, name, place, time and
   three answers (Skål, Jag kommer, Skriv). A friend who is OUT = a small card over the live map; all that stands below here (rank,
   medals, groups, beers, "⋯") comes with "Visa hela profilen". Not out = the same answers on top of the whole page. */
(function () {
  "use strict";
  var I = window.I18N, A = null, seq = 0, cur = null, fnOff = false;
  function sv() { return !I || I.lang !== "en"; }
  function L(s, e) { return sv() ? s : e; }
  function ic(n, c) { try { return window.PNI && window.PNI.has(n) ? window.PNI.svg(n, c || "pi-lead") : ""; } catch (e) { return ""; } }
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === "text") e.textContent = v; else if (k === "html") e.innerHTML = v; else if (k === "class") e.className = v;
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function toast(m, o) { try { if (A && A.toast) A.toast(m, o); } catch (e) {} }
  function myName() { try { return (A.getName && A.getName()) || null; } catch (e) { return null; } }
  function missing(err) { try { return window.U && window.U.missing ? window.U.missing(err) : /PGRST202|42883/.test(String((err && (err.code || err.message)) || "")); } catch (e) { return false; } }
  function errCode(err) { var m = String((err && (err.message || err.details || err.code)) || err || ""); return (m.match(/invalid_target|not_member|not_authenticated|slow_down|friend_limit/) || [""])[0]; }
  function sheetEl() { return document.getElementById("sheet"); }
  function isOpen() { var s = sheetEl(); return !!(cur && s && !s.hidden && document.body.contains(cur.page)); }
  function close() { if (isOpen() && A && A.closeSheet) { cur = null; A.closeSheet("profile"); } else cur = null; }
  function live(v) { return cur === v && document.body.contains(v.page); }
  function act(icon, label, fn, cls) {
    var b = h("button", { type: "button", class: "pc-act" + (cls ? " " + cls : "") }, [h("span", { class: "pc-act-i", "aria-hidden": "true", html: ic(icon, "") }), h("span", { class: "pc-act-t", text: label })]);
    b.addEventListener("click", fn);
    return b;
  }
  // Who the page is about, in the form the server knows (one of four).
  function who(o) {
    if (o.key) return { p_key: String(o.key) };
    if (o.g && o.g.id && o.k && o.k !== "me") return { p_group_id: o.g.id, p_k: String(o.k) };
    if (o.pin != null && o.pin !== "") return { p_pin: String(o.pin) };
    if (o.fid != null && o.fid !== "" && isFinite(+o.fid)) return { p_fid: +o.fid };
    return null;
  }
  function avKey(o) {
    if (o.is_me) return "me";
    if (o.key) return "f|" + o.key;
    if (o.g && o.g.id) return o.k ? "g|" + o.g.id + "|k|" + o.k : "g|" + o.g.id + "|n|" + (o.name || "");
    return "";
  }

  /* ---------- open: the sheet, the hero at once, the rest when the server answers ---------- */
  function open(o) {
    if (!o || !A || !A.openSheet) return false;
    o.name = o.name || L("Någon", "Someone");
    A.openSheet(o.name, function (body) { build(body, o); }, { now: true, onClose: function () { var F = FC(); if (F) F.closed(); } });
    return true;
  }
  function FC() { return (window.PN && window.PN.friendCard) || null; }
  function build(body, o) {
    var v = { o: o, seq: ++seq, body: body };
    var page = h("div", { class: "pc-page pc-card", "data-pc": o.is_me ? "me" : "loading", "aria-busy": "true" });
    v.page = page; cur = v;
    var F = FC(), c = F ? F.top(v) : null, small = !!(c && (c.b || c.ci || c.quick)) && !o.full;   // null = my own page
    // Back = the header ‹ (js/pnui.js syncBack, one back per screen, DESIGN ds14): it shows when SHEETNAV has a level to go back to.
    v.more = h("button", { type: "button", class: "pc-more-b", hidden: true, "aria-expanded": "false", "aria-label": L("Mer för ", "More for ") + o.name, html: ic("dots", "") });
    v.rank = h("p", { class: "pc-rank", hidden: true });
    v.hero = h("div", { class: "pc-hero" }, []);
    if (c) { v.av = c.her; v.hero.appendChild(v.rank); v.hero.appendChild(v.more); }
    else {
      v.av = h("span", { class: "av av-face pc-av" + (o.live ? " on" : ""), "aria-hidden": "true", "data-avk": avKey(o), "data-avi": o.name.charAt(0).toUpperCase(), text: o.name.charAt(0).toUpperCase() });
      [v.av, h("h2", { class: "pc-name", text: o.is_me ? o.name + " (" + L("du", "you") + ")" : o.name }), v.rank, v.more].forEach(function (x) { v.hero.appendChild(x); });
    }
    v.medals = h("div", { class: "pc-medals", hidden: true });
    v.menu = h("div", { class: "pc-menu", hidden: true, role: "group", "aria-label": L("Val för ", "Options for ") + o.name });
    v.friend = h("div", { class: "pc-friend" });
    v.acts = h("div", { class: "pc-acts" });
    v.info = h("div", { class: "pc-info" });
    v.full = h("div", { class: "pc-full", hidden: small, id: "pc-full" });
    if (small || (c && o.full)) { v.foot = h("div", { class: "fc-foot" }, [moreBtn(v), v.friend]); page.appendChild(v.foot); }   // "+ Lägg till" stands beside the door to the whole profile
    (v.foot ? [v.hero, v.menu, v.acts, v.medals, v.info] : [v.hero, v.menu, v.friend, v.acts, v.medals, v.info]).forEach(function (x) { v.full.appendChild(x); });   // the friend state first, then what to do
    page.appendChild(v.full);
    v.more.addEventListener("click", function () { toggleMenu(v); });
    if (F && c) F.swipe(page);
    body.appendChild(page);
    // The small card is ready in its first frame: its server reads start AFTER the sheet is on screen (js/warm.js holds a sheet
    // that reads while it is built: grey rows instead of the friend). The whole page reads now, as before.
    if (!small) { start(v); return; }
    Promise.resolve().then(function () { if (!live(v)) return; F.mapOn(c, true); start(v); });
  }
  function start(v) {
    var o = v.o;
    try { if (window.AVATAR && window.AVATAR.repaint) window.AVATAR.repaint(); if (o.key && window.AVATAR && window.AVATAR.forFriends) window.AVATAR.forFriends(); else if (o.g && o.g.id && window.AVATAR && window.AVATAR.forGroup) window.AVATAR.forGroup(o.g.id); } catch (e) {}
    load(v);
  }
  // "Visa hela profilen": the card grows to the normal page (sheet title, dark cover) and back
  function moreBtn(v) {
    var b = v.moreB = h("button", { type: "button", class: "fc-more", "aria-expanded": "false", "aria-controls": "pc-full" }, [h("span", { text: L("Visa hela profilen", "Show full profile") }), h("span", { class: "pc-act-i", "aria-hidden": "true", html: ic("chev-down", "") })]);
    b.addEventListener("click", function () { expand(v, v.full.hidden); });
    return b;
  }
  function expand(v, on) {
    var F = FC(), fl = window.SMOOTH && window.SMOOTH.flip ? window.SMOOTH.flip() : null;
    v.o.full = on; v.full.hidden = !on;
    v.moreB.setAttribute("aria-expanded", String(on)); v.moreB.firstChild.textContent = on ? L("Visa mindre", "Show less") : L("Visa hela profilen", "Show full profile");
    if (F && v.fc) { if (on) F.mapOff(); else F.mapOn(v.fc, true); }
    if (fl) fl();
    look(v, on);
  }
  // lane polish: what you asked for comes into view. Before, the same person stood there two times: the round face, and the whole person under "Visa mindre"
  function look(v, on) {
    var sb = document.getElementById("sheet-body"), still = !!(window.SMOOTH && window.SMOOTH.reduced && window.SMOOTH.reduced()); if (!sb || !v.foot) return;
    setTimeout(function () {
      if (!v.foot.isConnected || v.full.hidden !== !on) return;
      var y = on ? sb.scrollTop + v.foot.getBoundingClientRect().top - sb.getBoundingClientRect().top : 0;
      try { sb.scrollTo({ top: y, behavior: still ? "auto" : "smooth" }); } catch (e) { sb.scrollTop = y; }
    }, still ? 0 : 260);
  }
  // js/friendcard.js: the next friend in the same sheet (one level in the back stack, the same o)
  function swap(v, o) {
    var t = document.getElementById("sheet-title"); if (t) t.textContent = o.name;
    try { if (window.SHEETNAV && window.SHEETNAV.retitle) window.SHEETNAV.retitle(o.name); } catch (e) {}
    v.body.innerHTML = ""; build(v.body, o);
  }
  function load(v) {
    var o = v.o, p = who(o);
    if (o.is_me && !p) p = o.g && o.g.id && o.k ? { p_group_id: o.g.id, p_k: String(o.k) } : null;
    if (!A.LIVE || !A.rpc) { done(v, "offline"); return; }
    if (o.is_me && !p) { drawMe(v, null); return; }
    if (!p && o.g && o.g.id) { keyOf(o).then(function (k) { if (!live(v)) return; if (k) { o.k = k; load(v); } else if (o.two) twoNames(v); else legacy(v); }); return; }
    if (!p && o.ci && !v.keyT && FC()) { v.keyT = 1; FC().keyFor(o.name).then(function (k) { if (!live(v)) return; if (k) o.key = k; load(v); }); return; }   // lane card: a friend that the map knows by a check-in only
    if (!p || fnOff) { legacy(v); return; }
    A.rpc("person_profile", p).then(function (r) {
      if (!live(v)) return;
      if (r && r.error) {
        if (missing(r.error)) { fnOff = true; legacy(v); return; }
        if (errCode(r.error) === "invalid_target") { gone(v); return; }
        failed(v); return;
      }
      var d = A.parseData(r.data) || {};
      if (d.me) drawMe(v, d); else if (d.blocked) drawBlocked(v, d); else drawPerson(v, d);
    }, function () { if (live(v)) failed(v); });
  }
  function done(v, state) { v.page.setAttribute("data-pc", state); v.page.removeAttribute("aria-busy"); }
  // The member key of a person in a group chat (a chat line has only the name). Same read as before (avatars_for).
  function keyOf(o) {
    if (o.k) return Promise.resolve(o.k);
    if (!A || !A.rpc || !o.g || !o.g.id) return Promise.resolve(null);
    return A.rpc("avatars_for", { p_group_id: o.g.id }).then(function (r) {
      var d = r && !r.error ? A.parseData(r.data) : null, hit = d ? (d.people || []).filter(function (p) { return !p.is_me && p.name === o.name; }) : [];
      if (hit.length === 1 && hit[0].k) o.k = hit[0].k; else if (hit.length > 1) o.two = 1;   // two members with this name: a chat line does not say which one, so nobody is opened
      return o.k || null;
    }, function () { return null; });
  }

  /* ---------- the parts of the page ---------- */
  function paintAv(v, d) {
    if (v.fc) {   // the saved character, else the letter: the same face as on the map and in every list
      FC().person(v.fc, d);
      try { if (d && d.a && window.PN.figureUI) window.PN.figureUI.page(v, d.a, d); } catch (e) {}   // lane figure: the whole person, in "Visa hela profilen"
      return;
    }
    try {
      var AV = window.AVATAR; if (!AV || !AV.svg || !d) return;
      var spec = d.a || (AV.defaultSpec ? AV.defaultSpec(d.seed || "n:" + (d.name || v.o.name), d.r) : null); if (!spec) return;
      v.av.removeAttribute("data-avk"); v.av.classList.remove("av-ph");
      v.av.innerHTML = AV.svg(spec, { r: d.r, md: d.md || [] });
      if (window.PN && PN.figureUI) PN.figureUI.page(v, spec, d);   // lane figure: the whole person, a tap = a wave
    } catch (e) {}
  }
  function rankLine(v, r) {
    r = r | 0; if (r < 1) return;
    var title = ""; try { title = window.AVATAR && window.AVATAR.rankTitle ? window.AVATAR.rankTitle(r) : ""; } catch (e) {}
    var plate = ""; try { plate = window.RANKICO ? window.RANKICO.svg(r - 1, 28) : ""; } catch (e) {}
    v.rank.innerHTML = "";
    if (plate) v.rank.appendChild(h("span", { class: "pc-rank-i", "aria-hidden": "true", html: plate }));
    v.rank.appendChild(h("span", { text: (title || L("Grad ", "Rank ") + r) }));
    v.rank.appendChild(h("span", { class: "pc-rank-n", text: L("Grad ", "Rank ") + r }));
    v.rank.hidden = false;
  }
  function medalsRow(v, md, all) {
    var M = window.MEDALS; if (!M || !M.medalRowHTML || !Array.isArray(md)) return;
    var m = {}; md.forEach(function (id) { if (id && !(M.storeHidden && M.storeHidden(id))) m[id] = { count: 1 }; });
    var row = M.medalRowHTML(m, 6, false);
    v.medals.innerHTML = "";
    v.medals.appendChild(h("h3", { class: "pc-h", text: L("Medaljer", "Medals") }));
    v.medals.appendChild(h("div", { class: "pc-ribbon uni-ribbon", role: "group", "aria-label": L("Medaljer", "Medals"),
      html: row || '<span class="muted">' + L("Inga medaljer att visa.", "No medals to show.") + "</span>" }));
    if (all) v.medals.appendChild(act("medal", L("Alla medaljer", "All medals"), all, "pc-uni"));
    v.medals.hidden = false;
  }
  function chip(icon, text, cls) { var c = h("span", { class: "pc-chip " + (cls || ""), html: ic(icon, "") }); c.appendChild(h("span", { text: text })); return c; }
  function friendCtl(v, d) {
    var box = v.friend, o = v.o; box.innerHTML = "";
    var st = d.fr || "none";
    var old = v.hero.querySelector(".pc-chip.ok"); if (old) old.remove();
    if (st === "friend") { if (v.fc) v.hero.insertBefore(chip("check", L("Vän", "Friend"), "ok"), v.more); else box.appendChild(chip("check", L("Vänner", "Friends"), "ok")); return; }
    if (st === "out") { box.appendChild(chip("hourglass", L("Väntar på svar", "Waiting for an answer"), "wait")); return; }
    if (st === "in" && d.fid != null) {
      var yes = h("button", { type: "button", class: "btn btn-amber btn-block pc-add", html: ic("user-plus", "") + "<span>" + L("Acceptera vän", "Accept friend") + "</span>" });
      yes.addEventListener("click", function () { answer(v, d, yes); });
      box.appendChild(yes); return;
    }
    if (!d.add || !d.add.g || !d.add.k) return;
    var b = h("button", { type: "button", class: "btn btn-amber btn-block pc-add", "aria-label": L("Lägg till ", "Add ") + o.name + L(" som vän", " as a friend"), html: ic("user-plus", "") + "<span>" + L("Lägg till vän", "Add friend") + "</span>" });
    b.addEventListener("click", function () {
      b.disabled = true;
      A.rpc("friend_request", { p_group_id: d.add.g, p_k: d.add.k, p_name: myName() }).then(function (r) {
        if (!live(v)) return;
        if (r.error) { b.disabled = false; toast(L("Det gick inte. Försök igen.", "That failed. Try again."), { err: true, id: "pc" }); return; }
        var x = A.parseData(r.data) || {};
        d.fr = x.status === "accepted" ? "friend" : "out"; if (x.id != null) d.fid = x.id;
        toast(d.fr === "friend" ? L("Nu är ni vänner, du och ", "You are friends now, you and ") + o.name + "." : L("Vänförfrågan skickad till ", "Friend request sent to ") + o.name + ".", { id: "pc" });
        try { if (x.status === "pending" && !x.already && x.id && A.PUSH_ON && A.invoke) A.invoke("notify-group", { event: "friend", friend_id: x.id }); } catch (e) {}
        friendCtl(v, d); menuFill(v, d);
      });
    });
    box.appendChild(b);
  }
  function answer(v, d, b) {
    b.disabled = true;
    A.rpc("friend_answer", { p_id: +d.fid, p_accept: true, p_name: myName() }).then(function (r) {
      if (!live(v)) return;
      if (r.error) { b.disabled = false; toast(L("Det gick inte. Försök igen.", "That failed. Try again."), { err: true, id: "pc" }); return; }
      d.fr = "friend"; toast(L("Nu är ni vänner, du och ", "You are friends now, you and ") + v.o.name + ".", { id: "pc" });
      friendCtl(v, d); menuFill(v, d);
    });
  }
  // Skriv · Bjud in · Hitta: the same functions as the Vänner row and the member list.
  function actions(v, d) {
    var o = v.o, box = v.acts; box.innerHTML = "";
    var dmP = d.key ? { p_key: d.key } : o.g && o.g.id && o.k ? { p_group_id: o.g.id, p_k: o.k } : o.pin != null ? { p_pin: String(o.pin) } : null;
    if (!v.fc && d.dm && !o.noMsg && dmP && window.DM && window.DM.openWith) box.appendChild(act("chat", L("Skriv", "Message"), function (e) { window.DM.openWith(dmP, o.name, e.currentTarget); }, "pc-dm"));
    if (d.key && window.INVITE && window.INVITE.openCreate) box.appendChild(act("mail", L("Bjud in", "Invite"), function () { window.INVITE.openCreate({ keys: [d.key], who: o.name }); }, "pc-inv"));
    if (d.find_key && (window.HITTA && window.HITTA.where || window.NEAR && window.NEAR.openFinder)) box.appendChild(act("compass", L("Hitta", "Find"), function () {
      if (window.HITTA && window.HITTA.where) window.HITTA.where(d.find_key, o.name); else window.NEAR.openFinder(d.find_key, o.name);
    }, "pc-find"));
    // "Knuffa" (js/gw.js) stood in the old pin pop-up, which the friend card replaced: it waits here, in the whole profile
    try { var kn = v.fc && v.fc.b && window.GW && window.GW.beerPopupHTML ? window.GW.beerPopupHTML(v.fc.b) : ""; if (kn) box.insertAdjacentHTML("beforeend", kn); } catch (e) {}
    box.hidden = !box.children.length;
  }
  // Group admin (js/chief.js memberPanel: chef / vice / ta bort ur gruppen), only when I have those powers in this group.
  function adminSec(v) {
    var o = v.o, p = null;
    if (!o.admin || !o.g || !o.g.id) return;
    try { p = o.admin(); } catch (e) { p = null; }
    var row = p && p.querySelector ? p.querySelector(".row") : null; if (!row) return;
    var sec = h("section", { class: "pc-sec pc-admin" }, [h("h3", { class: "pc-h", text: L("Gruppen ", "The group ") + (o.g.name || "") })]);
    sec.appendChild(h("ul", { class: "pc-adminl" }, [p]));   // the panel itself (its "Säker?" step appends to it)
    v.info.appendChild(sec);
  }
  function groupsInfo(v, d) {
    var gs = (d.groups || []).filter(function (g) { return g && g.name; });
    if (!gs.length) return;
    var ul = h("ul", { class: "pc-groups", "aria-label": L("Grupper ni delar", "Groups you share") });
    gs.slice(0, 8).forEach(function (g) {
      var col = ""; try { col = window.GPAGE && window.GPAGE.colorOf ? window.GPAGE.colorOf(g) : ""; } catch (e) {}
      ul.appendChild(h("li", { class: "pc-grp" + (col ? " sa-gcol-" + col : "") }, [h("i", { "aria-hidden": "true" }), h("span", { text: g.name })]));
    });
    if (gs.length > 8) ul.appendChild(h("li", { class: "pc-grp more", text: "+" + (gs.length - 8) }));
    v.info.appendChild(h("section", { class: "pc-sec" }, [h("h3", { class: "pc-h", text: L("Ni delar", "You share") }), ul]));
  }

  /* ---------- "⋯": Ta bort vän · Anmäl · Blockera (and Notiser for an open DM) ---------- */
  function toggleMenu(v) {
    var on = v.menu.hidden;
    v.menu.hidden = !on; v.more.setAttribute("aria-expanded", String(on));
    if (on) { var f = v.menu.querySelector("button"); try { if (f) f.focus(); } catch (e) {} }
  }
  function safeT(v, d) {
    var o = v.o;
    var t = { kind: "person", name: o.name, what: o.name ? o.name + L(" (namn/bild)", " (name/picture)") : L("personen", "the person") };
    if (o.g && o.g.id && o.k) { t.group = o.g.id; t.k = o.k; } else if (d && d.key) t.k = d.key; else return null;
    return t;
  }
  function menuFill(v, d) {
    var o = v.o, m = v.menu; m.innerHTML = "";
    if (d.fr === "friend" && d.fid != null) m.appendChild(act("trash", L("Ta bort vän", "Remove friend"), function () { askRemove(v, d); }, "pc-rm"));
    var thr = dmThread(o.name);
    if (thr) m.appendChild(muteBtn(thr, o.name));
    var t = safeT(v, d);
    if (t && window.SAFETY && window.SAFETY.report) m.appendChild(act("flag", L("Anmäl", "Report"), function () { window.SAFETY.report(t); }, "pc-report"));
    if (t && window.SAFETY && window.SAFETY.block) m.appendChild(act("block", L("Blockera", "Block"), function () {
      t.onDone = function () { if (live(v)) load(v); };
      window.SAFETY.block(t);
    }, "pc-block"));
    m.appendChild(act("x", L("Stäng", "Close"), function () { toggleMenu(v); try { v.more.focus(); } catch (e) {} }, "pc-mclose"));
    v.more.hidden = m.children.length < 2;
  }
  function askRemove(v, d) {
    var m = v.menu; m.innerHTML = "";
    m.appendChild(h("p", { class: "pc-q" }, [h("b", { text: L("Ta bort " + v.o.name + " ur vänlistan?", "Remove " + v.o.name + " from your friends?") })]));
    m.appendChild(h("p", { class: "muted pc-note", text: L("Hen får ingen avisering. Delar ni en grupp syns ni fortfarande där.", "They get no notice. Shared groups stay as they are.") }));
    var yes = h("button", { type: "button", class: "btn btn-small btn-danger pc-rm-yes", html: ic("trash", "") + "<span>" + L("Ta bort", "Remove") + "</span>" });
    yes.addEventListener("click", function () {
      yes.disabled = true;
      A.rpc("friend_remove", { p_id: +d.fid }).then(function (r) {
        if (!live(v)) return;
        if (r.error) { yes.disabled = false; toast(L("Det gick inte. Försök igen.", "That failed. Try again."), { err: true, id: "pc" }); return; }
        toast(L(v.o.name + " är borta ur vänlistan.", v.o.name + " is no longer a friend."), { id: "pc" });
        try { if (window.SUGGEST && window.SUGGEST.refresh) window.SUGGEST.refresh(); } catch (e) {}
        load(v);
      });
    });
    m.appendChild(h("div", { class: "row pc-qrow" }, [h("button", { type: "button", class: "btn btn-small pc-rm-no", text: L("Avbryt", "Cancel"), onclick: function () { menuFill(v, d); } }), yes]));
    try { yes.focus(); } catch (e) {}
  }
  function dmThread(name) {
    try { var l = window.DM && window.DM.list ? window.DM.list() : []; return l.filter(function (t) { return t && t.name === name; })[0] || null; } catch (e) { return null; }
  }
  function muteBtn(t, name) {
    var mu = act(t.muted ? "bell-off" : "bell", L("Notiser", "Notifications"), function () {
      var on = mu.getAttribute("aria-pressed") !== "true";
      mu.disabled = true;
      A.rpc("dm_mute", { p_group_id: t.group_id, p_on: on }).then(function (r) {
        mu.disabled = false;
        if (r && r.error) { toast(L("Det gick inte. Försök igen.", "That failed. Try again."), { err: true }); return; }
        t.muted = on; mu.setAttribute("aria-pressed", String(on)); mu.classList.toggle("on", on);
        mu.querySelector(".pc-act-i").innerHTML = ic(on ? "bell-off" : "bell", "");
        toast(on ? L("Notiser av för ", "Notifications off for ") + name + "." : L("Notiser på för ", "Notifications on for ") + name + ".");
      });
    }, "pc-mute" + (t.muted ? " on" : ""));
    mu.setAttribute("aria-pressed", String(!!t.muted));
    mu.setAttribute("aria-label", L("Notiser från ", "Notifications from ") + name);
    return mu;
  }

  /* ---------- the four pages ---------- */
  // the page is drawn again in the same sheet (after "Blockera", "Ta bort vän"): first everything of the old page goes
  function clear(v) { [v.friend, v.acts, v.medals, v.menu, v.info].forEach(function (x) { x.innerHTML = ""; }); v.medals.hidden = v.menu.hidden = v.more.hidden = true; v.more.setAttribute("aria-expanded", "false"); var ok = v.hero.querySelector(".pc-chip.ok"); if (ok) ok.remove(); var fv = v.full.querySelector(".bl-pcf"); if (fv) fv.remove(); }
  function drawPerson(v, d) {
    var o = v.o; clear(v); v.d = d;
    paintAv(v, d); rankLine(v, d.r);
    if (v.fc) FC().known(v.fc, d);
    if (d.known) {
      var all = o.g && o.g.id && window.MEDALS && window.MEDALS.openMember ? function () { window.MEDALS.openMember(o.g, { name: o.name, is_me: false, k: o.k || null }, null); } : null;
      medalsRow(v, d.md || [], all);
      friendCtl(v, d); actions(v, d); groupsInfo(v, d); adminSec(v);
      done(v, d.fr === "friend" ? "friend" : "known");
    } else {
      // I-91: in a DM with someone who is not a friend yet, the DM's own friend button (dm_friend_state / dm_friend_request)
      if (o.g && o.g.dm && o.k && window.FRIENDS2 && window.FRIENDS2.statusRow) { try { window.FRIENDS2.statusRow(o.g, { k: o.k, name: o.name }, v.friend); } catch (e) {} }
      actions(v, d);
      v.info.appendChild(h("p", { class: "muted pc-note pc-stranger", text: L("Ni är inte vänner och delar ingen grupp. Du ser bara namn, bild och grad.", "You are not friends and share no group. You see only the name, picture and rank.") }));
      done(v, "stranger");
    }
    menuFill(v, d);
    if (d.known) favs(v, o.g && o.g.id && o.k ? { p_group_id: o.g.id, p_k: o.k } : d.key ? { p_key: d.key } : null);
  }
  function drawMe(v, d) {
    var o = v.o;
    if (d) { paintAv(v, d); rankLine(v, d.r); }
    else { try { var mr = window.RANKICO && window.RANKICO.mine ? window.RANKICO.mine() : null; if (mr) rankLine(v, (mr.idx | 0) + 1); } catch (e) {} }
    var mine = null; try { mine = window.MEDALS && window.MEDALS.mine ? window.MEDALS.mine() : null; } catch (e) {}
    var md = d && Array.isArray(d.md) ? d.md : mine ? Object.keys(mine) : [];
    medalsRow(v, md, window.MEDALS && window.MEDALS.showMine ? function () { window.MEDALS.showMine(); } : null);
    v.info.appendChild(h("p", { class: "muted pc-note", text: L("Det här är din profil. Så här ser dina vänner den.", "This is your profile. This is how your friends see it.") }));
    var ed = h("button", { type: "button", class: "btn btn-amber btn-block pc-edit", html: ic("edit", "") + "<span>" + L("Redigera", "Edit") + "</span>" });
    ed.addEventListener("click", function () { try { if (window.PN && window.PN.showSettings) window.PN.showSettings("p"); } catch (e) {} });
    v.friend.appendChild(ed);
    done(v, "me");
    o.is_me = true;
  }
  function drawBlocked(v, d) {
    var o = v.o, nm = d.name || o.name; clear(v); v.d = null;
    if (v.fc) { FC().bare(v.fc); v.full.hidden = false; }
    v.av.removeAttribute("data-avk"); v.av.innerHTML = ""; v.av.classList.add("av-ph"); v.av.appendChild(h("span", { html: ic("block", "") }));
    v.friend.appendChild(h("p", { class: "pc-note pc-blk-t", text: L("Du har blockerat " + nm + ". Ni ser inte varandra i appen.", "You blocked " + nm + ". You do not see each other in the app.") }));
    if (d.bid) {
      var un = h("button", { type: "button", class: "btn btn-block pc-unblock", html: ic("block", "") + "<span>" + L("Häv blockering", "Unblock") + "</span>" });
      un.addEventListener("click", function () {
        un.disabled = true;
        A.rpc("unblock_user", { p_id: d.bid }).then(function (r) {
          if (!live(v)) return;
          if (r.error) { un.disabled = false; toast(L("Det gick inte. Försök igen.", "That failed. Try again."), { err: true, id: "pc" }); return; }
          toast(L(nm + " är inte blockerad längre.", nm + " is not blocked any more."), { id: "pc" });
          try { if (window.WARM && window.WARM.clear) window.WARM.clear(); } catch (e) {}
          A.closeSheet("profile");
        });
      });
      v.friend.appendChild(un);
    }
    done(v, "blocked");
  }
  // the server does not show this person. A card about somebody who was out (a push, a face on the map): she has gone home, and the card says that, with "Skriv"
  function gone(v) {
    if (v.fc && v.o.pin != null && !v.o.key && FC().left(v.fc)) { if (v.moreB) v.moreB.hidden = true; done(v, "gone"); return; }
    if (v.fc) { FC().bare(v.fc); v.full.hidden = false; }
    v.info.innerHTML = ""; v.info.appendChild(h("p", { class: "muted pc-note pc-gone", text: L("Den här profilen går inte att visa.", "This profile cannot be shown.") }));
    done(v, "gone");
  }
  function twoNames(v) {
    if (v.fc) { FC().bare(v.fc); v.full.hidden = false; }
    v.info.innerHTML = ""; v.info.appendChild(h("p", { class: "muted pc-note pc-two", text: L("Två i gruppen heter " + v.o.name + ". Öppna rätt person under Om gruppen → Medlemmar.", "Two people in the group are called " + v.o.name + ". Open the right one under About the group → Members.") }));
    done(v, "gone");
  }
  function failed(v) {
    v.info.innerHTML = "";
    var again = h("button", { type: "button", class: "btn btn-small pc-retry", text: L("Försök igen", "Try again") });
    again.addEventListener("click", function () { v.info.innerHTML = ""; load(v); });
    v.info.appendChild(h("p", { class: "muted pc-note pc-err", text: L("Det gick inte att hämta profilen.", "Could not load the profile.") }));
    v.info.appendChild(again);
    done(v, "error");
  }
  // A server without 0539: the old card's reads (group context only for the friend button; Skriv / Bjud in / Blockera by key).
  function legacy(v) {
    var o = v.o, g = o.g && o.g.id ? o.g : null;
    if (o.is_me) { drawMe(v, null); return; }
    if (g && !o.k && !v.kTried) { v.kTried = true; keyOf(o).then(function () { if (live(v)) legacy(v); }); return; }
    clear(v); var d = v.d = { known: true, key: o.key || null, dm: !!(o.key || (g && o.k) || o.pin != null) };
    if (v.fc) FC().known(v.fc, d);
    if (g && window.FRIENDS2 && window.FRIENDS2.statusRow && o.k) { try { window.FRIENDS2.statusRow(g, { k: o.k, name: o.name }, v.friend); } catch (e) {} }
    if (g && window.MEDALS && window.MEDALS.openMember) {
      v.medals.appendChild(act("medal", L("Uniform och medaljer", "Uniform and medals"), function () { window.MEDALS.openMember(g, { name: o.name, is_me: false, k: o.k || null }, null); }, "pc-uni"));
      v.medals.hidden = false;
    }
    actions(v, d); menuFill(v, d); adminSec(v);
    done(v, "legacy");
    favs(v, o.key ? { p_key: o.key } : g && o.k ? { p_group_id: g.id, p_k: o.k } : null);
  }
  // beer2 (I-132): "<Name>s favoritöl". beerlib_favs_for answers only for a friend or group mate and follows THEIR Synlighet
  // (spöke = [], vänner = friends only). [] or an old server = no section; the beer library is loaded only when needed.
  function favs(v, p) {
    if (!p || !A.rpc) return;
    var box = h("section", { class: "bl-pcf pc-sec", "aria-label": L("Favoritöl", "Favourite beers") });
    A.rpc("beerlib_favs_for", p).then(function (r) {
      var d = r && !r.error ? A.parseData(r.data) : null;
      if (!Array.isArray(d) || !d.length || !live(v) || !window.PN || !window.PN.beerlib) return;
      return window.PN.beerlib().then(function (B) {
        return B.load().then(function () {
          if (!live(v) || !B.friendFavs(box, v.o.name, d)) return;
          v.full.appendChild(box);
          box.addEventListener("click", function (e) {
            var t = e.target && e.target.closest ? e.target.closest("[data-bl-beer]") : null; if (!t) return;
            cur = null; B.beer(t.getAttribute("data-bl-beer"));   // a new sheet level: back = this profile
          });
        });
      });
    }).catch(function () {});
  }

  /* ---------- a named map pin: "Visa profil" in its popup (hook beerPopupHTML) ---------- */
  function pinHTML(b) {
    if (!b || b.is_mine || !b.friend_name || b._demo || b.id == null || !A || !A.LIVE) return "";
    var esc = window.U && window.U.esc ? window.U.esc : function (s) { return String(s); };
    return '<button type="button" class="btn btn-small btn-block pc-pinbtn" data-pcpin="' + esc(String(b.id)) + '" data-pcname="' + esc(b.friend_name) + '">' +
      ic("user", "") + "<span>" + esc(L("Visa profil", "Show profile")) + "</span></button>";
  }
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-pcpin]") : null; if (!t) return;
    e.preventDefault(); e.stopPropagation();
    try { if (A && A.map && A.map.closePopup) A.map.closePopup(); } catch (x) {}
    open({ pin: t.getAttribute("data-pcpin"), name: t.getAttribute("data-pcname") || "", live: true });
  });

  window.PROFCARD = {
    open: open, close: close, isOpen: isOpen, _swap: swap,
    init: function (api) { A = api; var F = FC(); if (F) F.boot(); },   // a push may open the friend card now, before the first poll
    onPollData: function () { var F = FC(); if (F) F.onPoll(); },   // at once after the poll (onPoll comes in waves, up to 3 s later)
    onAuthed: function () {},
    beerPopupHTML: function (b) { try { return pinHTML(b); } catch (e) { return ""; } }
  };
  if (window.PN) PN.mod("PROFCARD");
})();
