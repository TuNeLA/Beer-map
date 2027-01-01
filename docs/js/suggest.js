/* Öl Nu — 👋 DU KANSKE KÄNNER (social2; migration 0126 friend_suggest). Snapchat Quick Add / BeReal pattern.
   In the Vänner tab, under "Mina vänner": up to 8 people who share a group with one of your friends, or who are friends
   with your friends (ranked up when you were at the same bar the same night, with a mutual friend).
   Privacy (server): only a FIRST name + "N gemensamma vänner". Never a place, a bar, a time or an id.
   Row: initial · name · "2 gemensamma vänner" · [➕ Lägg till] [✕ Dölj]. ✕ hides that person for good.
   r-join R-16 "Välkommen i gänget!": right after a join ONE sheet with everybody in the group who is not my friend yet, all ticked:
   one tap asks them all (friend_request per person; they say yes in Inkorg). Shown once per group (localStorage olnu.sg.met).
   Before: 4 taps per person in Grupper, and nothing told a new person about it. SUGGEST.afterJoin({id, name, code}) -> true when the sheet was shown (resolves when it is closed).
   Hooks (app.js mods, after INVITE): init, groupsSheet. Missing RPC (old server) → the section never shows. */
(function () {
  "use strict";
  var U = window.U, I = window.I18N;
  var A = null, off = false, cache = null, cacheAt = 0;
  function sv() { return !I || I.lang !== "en"; }
  function L(s, e) { return sv() ? s : e; }
  var lastPick = {};
  function pick(key, a) {
    var i = Math.floor(Math.random() * a.length);
    if (a.length > 1 && i === lastPick[key]) i = (i + 1) % a.length;
    lastPick[key] = i; return a[i];
  }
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
  var SENT = ["📨 Förfrågan skickad till {n}. Nu väntar vi.", "📨 {n} har fått en vänförfrågan. Håll tummarna!", "📨 Skickat! {n} får svara när hen vill.",
    "📨 Rekryteringsbrev till {n} är postat."];
  var SENT_EN = ["📨 Request sent to {n}.", "📨 {n} got your friend request."];
  function mutualText(n) { return n === 1 ? L("1 gemensam vän", "1 mutual friend") : L(n + " gemensamma vänner", n + " mutual friends"); }

  function load(force) {
    if (off || !A || !A.LIVE) return Promise.resolve(null);
    if (!force && cache && Date.now() - cacheAt < 60000) return Promise.resolve(cache);
    return A.rpc("friend_suggest").then(function (r) {
      if (r.error) { if (U.missing && U.missing(r.error)) off = true; return null; }
      var d = A.parseData(r.data) || {};
      cache = Array.isArray(d.people) ? d.people : []; cacheAt = Date.now();
      return cache;
    });
  }
  // one colour per person in every list (js/pnav.js; r-last fault 16)
  function colOf(name) { var P = window.PN && window.PN.pnav; return P && P.col ? " sg-col pnav-c" + P.col(name) : ""; }
  function row(p, box) {
    // social-a R1: tonal "Lägg till" (one filled amber per screen, ds16), PNI plus, no ➕
    var add = h("button", { type: "button", class: "btn btn-small sg-add sa-sg-add", text: L("Lägg till", "Add") });
    try { if (window.PNI && window.PNI.has("plus")) add.insertAdjacentHTML("afterbegin", window.PNI.svg("plus")); } catch (e) {}
    var hide = h("button", { type: "button", class: "btn btn-small sg-x", "aria-label": L("Dölj ", "Hide ") + (p.name || ""), text: "✕" });
    var li = h("li", { class: "sg-row" }, [
      h("span", { class: "sg-face" + colOf(p.name), "aria-hidden": "true", text: (p.name || "?").charAt(0).toUpperCase() }),
      h("span", { class: "sg-main" }, [h("b", { text: p.name || "?" }), h("small", { class: "muted", text: p.group ? "👥 " + p.group + ((p.mutual | 0) ? " · " + mutualText(p.mutual | 0) : "") : mutualText(p.mutual | 0) })]),
      add, hide
    ]);
    add.addEventListener("click", function () {
      add.disabled = true; hide.disabled = true;
      A.rpc("friend_suggest_add", { p_k: p.k, p_name: A.getName ? A.getName() || null : null }).then(function (r) {
        if (r.error) {
          add.disabled = false; hide.disabled = false;
          var c = U.errCode ? U.errCode(r.error) : "";
          A.toast(c === "slow_down" ? L("Lugn i stormen. Vänta en stund.", "Easy. Wait a while.") : c === "invalid_target" ? L("Det gick inte längre.", "Not possible any more.") : L("Kunde inte skicka. Försök igen.", "Could not send."), { err: true });
          if (c === "invalid_target") li.remove();
          return;
        }
        var d = A.parseData(r.data) || {};
        A.toast((sv() ? pick("sg", SENT) : pick("sge", SENT_EN)).replace("{n}", d.name || p.name || ""), { id: "sg" });
        add.textContent = L("⏳ Skickad", "⏳ Sent"); add.classList.remove("btn-amber");
        hide.remove();
        cache = (cache || []).filter(function (x) { return x.k !== p.k; });
      });
    });
    hide.addEventListener("click", function () {
      hide.disabled = true;
      A.rpc("friend_suggest_hide", { p_k: p.k }).then(function (r) {
        if (r.error) { hide.disabled = false; return; }
        cache = (cache || []).filter(function (x) { return x.k !== p.k; });
        li.classList.add("sg-gone");
        setTimeout(function () { li.remove(); if (!box.querySelector(".sg-row")) box.hidden = true; }, 220);
      });
    });
    return li;
  }
  function fill(box) {
    load(false).then(function (list) {
      if (!document.body.contains(box)) return;
      box.innerHTML = "";
      if (!list || !list.length) { box.hidden = true; return; }
      box.hidden = false;
      box.appendChild(h("h3", { class: "sg-h", text: L("👋 Du kanske känner", "👋 People you may know") }));
      var ul = h("ul", { class: "sg-list" });
      list.forEach(function (p) { ul.appendChild(row(p, box)); });
      box.appendChild(ul);
      box.appendChild(h("p", { class: "sg-note muted", text: L("🔒 Folk från dina grupper och kompisars kompisar. Bara förnamn – aldrig var någon är.", "🔒 People from your groups and friends of friends. First names only – never where anyone is.") }));
    });
  }
  // The Vänner pane is built on the first tab tap (near.js). Put the box right after the friend list.
  function place(pane) {
    if (!pane || pane.querySelector(".sg-box")) return true;
    var list = pane.querySelector(".nr-flist");
    if (!list) return false;
    var box = h("div", { class: "sg-box", hidden: true });
    list.parentNode.insertBefore(box, list.nextSibling);
    fill(box);
    return true;
  }
  function groupsSheet() {
    if (off || !A || !A.LIVE) return;
    setTimeout(function () {
      var pane = document.getElementById("inv-pane-f");
      if (!pane || place(pane) || !window.MutationObserver) return;
      var mo = new MutationObserver(function () { if (!document.body.contains(pane) || place(pane)) mo.disconnect(); });
      mo.observe(pane, { childList: true, subtree: true });
    }, 0);
  }

  /* ---------- R-16: friends with all in the group ---------- */
  var MET = "olnu.sg.met", MAX_ASK = 20;   // 20 = the server's own limit for friend pushes per hour
  function met(gid, set) {
    var l = U.ls.getJSON(MET, []); if (!Array.isArray(l)) l = [];
    if (set && l.indexOf(gid) < 0) { l.push(gid); U.ls.setJSON(MET, l.slice(-30)); }
    return l.indexOf(gid) >= 0;
  }
  function data(fn, p) { return A.rpc(fn, p).then(function (r) { return r.error ? null : A.parseData(r.data); }, function () { return null; }); }
  function groupId(g) {   // the invite card can know only the code or the name
    if (g.id) return Promise.resolve(String(g.id));
    return data("my_groups", {}).then(function (l) {
      var m = (Array.isArray(l) ? l : []).filter(function (x) { return g.code ? U.cleanCode(x.code) === U.cleanCode(g.code) : x.name === g.name; });
      return m.length === 1 ? String(m[0].id) : "";
    });
  }
  function mapFree() {   // the invite card and the intro are gone (max 60 s)
    return new Promise(function (res) {
      var n = 0; (function go() {
        var i = document.getElementById("intro");
        if ((!i || i.hidden) && !document.documentElement.classList.contains("pn-age-wait")) { res(true); return; }
        if (++n > 200) res(false); else setTimeout(go, 300);
      })();
    });
  }
  function sub(x, m) {
    if (x.s === "in") return L("Vill bli vän med dig", "Wants to be your friend");
    if (m && m.is_owner) return L("Skapade gruppen", "Made the group");
    return m && m.live ? L("Ute nu", "Out now") : L("I gruppen", "In the group");
  }
  function meetRow(x, m, onChange) {
    var li = h("button", { type: "button", class: "sg-meet", role: "checkbox", "aria-checked": "true" }, [
      h("span", { class: "sg-face" + colOf(x.name), "aria-hidden": "true", text: (x.name || "?").charAt(0).toUpperCase() }),
      h("span", { class: "sg-main" }, [h("b", { text: x.name || "?" }), h("small", { class: "muted", text: sub(x, m) })]),
      h("span", { class: "sg-tick", "aria-hidden": "true" })]);
    try { li.lastChild.innerHTML = window.PNI.svg("check"); } catch (e) {}
    li.addEventListener("click", function () { li.setAttribute("aria-checked", String(li.getAttribute("aria-checked") !== "true")); onChange(); });
    return li;
  }
  // asks one after the other (the server counts); -> {sent, now (they had asked me: friends at once), bad}
  function askAll(gid, list) {
    var out = { sent: 0, now: 0, bad: 0 }, nm = A.getName ? A.getName() || null : null;
    return list.reduce(function (p, x) {
      return p.then(function () { return A.rpc("friend_request", { p_group_id: gid, p_k: x.k, p_name: nm }); }).then(function (r) {
        if (r.error) { out.bad++; return; }
        var d = A.parseData(r.data) || {};
        if (d.status === "accepted") { out.now++; return; }
        out.sent++;
        if (!d.already && d.id && A.PUSH_ON && A.invoke) A.invoke("notify-group", { event: "friend", friend_id: d.id });
      }, function () { out.bad++; });
    }, Promise.resolve()).then(function () { return out; });
  }
  function resultText(o) {
    var a = o.now ? L(o.now === 1 ? "En ny vän. " : o.now + " nya vänner. ", o.now === 1 ? "One new friend. " : o.now + " new friends. ") : "";
    if (o.sent) a += L("Frågan är skickad till " + o.sent + ". De svarar i sin inkorg.", "Asked " + o.sent + ". They answer in their inbox.");
    return a || L("Det gick inte. Försök igen från gruppens medlemmar.", "That did not work. Try again from the member list.");
  }
  function meetSheet(gid, name, list, info) {
    return new Promise(function (done) {
      A.openSheet(L("Välkommen i gruppen!", "Welcome to the group!"), function (body) {
        body.classList.add("sg-meet-b");
        body.appendChild(h("p", { class: "sg-meet-p", text: L("Bli vän med alla i ", "Be friends with everybody in ") + name + L(", så ser ni varandra även utanför gruppen.", ", then you see each other outside the group too.") }));
        var box = h("div", { class: "sg-meet-l" });
        var picked = function () { return [].filter.call(box.children, function (n) { return n.getAttribute("aria-checked") === "true"; }).map(function (n) { return n.__x; }); };
        var go = h("button", { type: "button", class: "btn btn-amber btn-block ds-btn ds-btn-primary ds-btn-block sg-meet-go" });
        var paint = function () { var n = picked().length; go.disabled = !n; go.textContent = n === 1 ? L("Lägg till 1 vän", "Add 1 friend") : L("Lägg till " + n + " vänner", "Add " + n + " friends"); };
        list.forEach(function (x) { var r = meetRow(x, info[x.k], paint); r.__x = x; box.appendChild(r); });
        go.addEventListener("click", function () {
          var l = picked(); go.disabled = true; go.textContent = L("Skickar…", "Sending…");
          askAll(gid, l).then(function (o) { A.closeSheet(); A.toast(resultText(o), { id: "sg", ms: 5000, err: !o.sent && !o.now }); load(true); });
        });
        body.appendChild(box); body.appendChild(go);
        body.appendChild(h("button", { type: "button", class: "btn btn-block btn-ghost sg-meet-no", text: L("Inte nu", "Not now"), onclick: function () { A.closeSheet(); } }));
        paint();
      }, { now: true, onClose: function () { setTimeout(function () { done(true); }, 300); } });
    });
  }
  function afterJoin(g) {
    if (!A || !A.LIVE || !g) return Promise.resolve(false);
    return groupId(g).then(function (gid) {
      if (!gid || met(gid)) return false;
      return Promise.all([data("group_friend_states", { p_group_id: gid }), data("group_status_v3", { p_group_id: gid }), mapFree()]).then(function (r) {
        var list = ((r[0] && r[0].states) || []).filter(function (x) { return x && x.k && (x.s === "none" || x.s === "in"); }).slice(0, MAX_ASK), info = {};
        if (!list.length || !r[2]) return false;
        (Array.isArray(r[1]) ? r[1] : []).forEach(function (m) { if (m && m.k) info[m.k] = m; });
        met(gid, true);
        return meetSheet(gid, g.name || L("gruppen", "the group"), list, info);
      });
    });
  }
  // Joined with a code inside the app (app-groups.js): the same card, when the map is free again
  document.addEventListener("pn:group-joined", function (e) {
    var d = (e && e.detail) || {}; if (d.asked || !A) return;
    var show = function () { afterJoin({ id: d.id, name: d.name }).catch(function () {}); };
    if (window.PN && window.PN.popq) window.PN.popq.offer({ key: "sgmeet", prio: "mine", idle: true, cap: false, wait: 10 * 60000, ms: 4000, what: "friends with the group", show: show }); else setTimeout(show, 3000);
  });

  window.SUGGEST = {
    init: function (api) { A = api; },
    afterJoin: afterJoin,
    groupsSheet: function (body) { try { groupsSheet(body); } catch (e) {} },
    refresh: function () { return load(true); }
  };
})();
