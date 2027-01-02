/* Öl Nu — 🤝 VÄNNER 2 (friends2; CONTRACT "🤝 VÄNNER 2", migrations 0154–0156).
   Owner: "Let me remove friends even if they came from a group, and stop adding group people automatically –
   give me a button to add them as a friend in the group list."
   1. Group sharing is no longer friendship. 0154 turned today's group-mates into real friendships once; from now
      on only accepted friendships are friends (Vänner tab, friend-only find share). Group features stay on groups.
   2. ➕ Lägg till vän on every member row in Medlemmar (social.js showStatus → FRIENDS2.statusRow) and on every row
      of the 🟢 NU person sheet (hitta.js nowSheet → FRIENDS2.nowRow). State from group_friend_states (0155):
      "✓ Vän" · "⏳ Skickad" · "✅ Acceptera" (they asked me; friend_request accepts at once) · ➕ Lägg till vän.
      Sends the normal friend_request(p_group_id, p_k) + push {event:"friend"}; the other person answers in 🔔 Inkorg.
   3. Vänner rows: "⋯" (near.js friendRow → FRIENDS2.menu) or a long-press (FRIENDS2.decorate) → "🗑️ Ta bort vän"
      → confirm → friend_remove. No notice to the other person. They do not come back by themselves (shared group or not).
   Hooks (app.js mods): init. Public: statusRow(g, m, row), nowRow(g, p, li), menu(li, f, onChange),
   decorate(li, f, onChange), ownsAdd(), states(gid, force). Missing RPC (old server) → the buttons hide. */
(function () {
  "use strict";
  var I = window.I18N;
  var A = null, off = false, cache = {}, LP_MS = 550;
  function sv() { return !I || I.lang !== "en"; }
  function L(s, e) { return sv() ? s : e; }
  var lastPick = {};
  function pick(k, a) { var i = Math.floor(Math.random() * a.length); if (a.length > 1 && i === lastPick[k]) i = (i + 1) % a.length; lastPick[k] = i; return a[i]; }
  function fill(s, o) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : m; }); }
  var T = {
    sent: ["🤝 Förfrågan skickad till {n}. Hen svarar i 🔔 Inkorgen.", "🤝 Rekryteringsbrevet till {n} ä postat.", "🤝 {n} har fått din vänförfrågan. Håll ställningarna.",
      "🤝 Brevduvan flög iväg till {n}.", "🤝 Signal skickad till {n}. Inväntar kvittens.", "🤝 {n} får bestämma själv. Förfrågan ä ute."],
    now: ["🤝 Nu ä ni vänner, du och {n}!", "🤝 Alliansen med {n} ä spikad.", "🤝 Vänskapsfördrag undertecknat med {n}.", "🤝 {n} ä din vän nu. Skål på't!"],
    gone: ["🗑️ {n} ä borta ur vänlistan. Inga sura miner.", "🗑️ Klart. {n} ä int' längre i din vänlista.", "🗑️ Avmönstrad: {n}. Hen får ingen avisering.",
      "🗑️ {n} ä struken ur rullorna. Gruppen ä som förut."],
    ask: ["Ta bort {n} ur vänlistan?", "Stryka {n} ur rullorna?", "Avmönstra {n} som vän?"]
  };
  function errOf(e) {
    var m = String((e && (e.message || e.details)) || e || "");
    var c = ["slow_down", "friend_limit", "not_member", "invalid_member", "friend_req_not_found"].filter(function (x) { return m.indexOf(x) >= 0; })[0];
    if (c === "slow_down") return L("Lugn i stormen. Vänta en stund.", "Easy. Wait a while.");
    if (c === "friend_limit") return L("Vänlistan ä full (300).", "Friend list is full (300).");
    if (c === "not_member" || c === "invalid_member") return L("Hen ä int' kvar i gruppen.", "Not in the group any more.");
    if (c === "friend_req_not_found") return L("Dä ä redan borta.", "Already gone.");
    return L("Dä gick int'. Försök igen.", "That did not work.");
  }
  function myName() { try { return (A.getName && A.getName()) || null; } catch (e) { return null; } }
  function push(body) { try { if (A.PUSH_ON && A.invoke) A.invoke("notify-group", body); } catch (e) {} }
  function stop(e) { if (e) { e.stopPropagation(); } }

  /* ---------- group member friend states (0155) ---------- */
  // friends2 I-91: a DM "group" has no group_members, so group_friend_states says not_member there. dm = true →
  // dm_friend_state (0512) with the same answer shape; x.dm = true → send() uses dm_friend_request. Missing → only the DM button hides.
  var dmOff = false;
  function states(gid, force, dm) {
    if (off || !A || !A.LIVE || !gid || (dm && dmOff)) return Promise.resolve(null);
    var c = cache[gid];
    if (!force && c && (c.p || Date.now() - c.at < 20000)) return c.p || Promise.resolve(c.d);
    var p = A.rpc(dm ? "dm_friend_state" : "group_friend_states", { p_group_id: gid }).then(function (r) {
      cache[gid] = { at: Date.now(), d: null };
      if (r.error) { if (window.U && window.U.missing && window.U.missing(r.error)) { if (dm) dmOff = true; else off = true; } return null; }
      var d = A.parseData(r.data) || {}, byK = {}, byName = {};
      (d.states || []).forEach(function (x) { if (x && x.k) { if (dm) x.dm = true; byK[x.k] = x; if (x.name) byName[x.name] = x; } });
      cache[gid].d = { byK: byK, byName: byName };
      return cache[gid].d;
    });
    cache[gid] = { at: Date.now(), p: p };
    return p;
  }
  function setState(gid, k, s) {
    var c = cache[gid]; if (!c || !c.d || !c.d.byK[k]) return;
    c.d.byK[k].s = s;
    document.querySelectorAll('[data-f2k="' + k + '"]').forEach(function (n) { paint(n, gid, c.d.byK[k]); });
  }
  // One control: a button (➕ / ✅ Acceptera) or a quiet chip (✓ Vän / ⏳ Skickad).
  function paint(node, gid, x) {
    node.innerHTML = "";
    var s = x.s || "none";
    if (s === "friend" || s === "out") {
      node.appendChild(A.el("span", { class: "f2-chip" + (s === "friend" ? " ok" : ""), html: s === "friend" ? ic("check") + L("Vän", "Friend") : ic("hourglass") + L("Skickad", "Sent") }));   // lane icons: PNI icon, no emoji in the chip
      return;
    }
    var b = A.btn(s === "in" ? L("✅ Acceptera vän", "✅ Accept friend") : L("➕ Lägg till vän", "➕ Add friend"), "btn-small f2-add" + (s === "in" ? " btn-green" : ""), function (e) {
      stop(e); send(gid, x, b);
    });
    b.setAttribute("aria-label", (s === "in" ? L("Acceptera ", "Accept ") : L("Lägg till ", "Add ")) + (x.name || "") + L(" som vän", " as friend"));
    node.appendChild(b);
  }
  function send(gid, x, b) {
    b.disabled = true;
    A.rpc(x.dm ? "dm_friend_request" : "friend_request", x.dm ? { p_group_id: gid, p_name: myName() } : { p_group_id: gid, p_k: x.k, p_name: myName() }).then(function (r) {
      if (r.error) { b.disabled = false; A.toast(errOf(r.error), { err: true, id: "f2" }); return; }
      var d = A.parseData(r.data) || {}, n = d.name || x.name || "";
      if (d.status === "accepted") {
        if (!(window.PN && PN.celebrate && PN.celebrate({ kind: "friend", key: d.id || n, tap: true, names: [myName(), n], me: myName(), title: sv() ? "Du och " + n + " är vänner nu" : "You and " + n + " are friends now" })))   // lane party
        A.toast(sv() ? fill(pick("now", T.now), { n: n }) : "🤝 You and " + n + " are friends now!", { cls: "skal", id: "f2" });
        setState(gid, x.k, "friend");
      } else {
        A.toast(sv() ? fill(pick("sent", T.sent), { n: n }) : "🤝 Request sent to " + n + ".", { id: "f2" });
        setState(gid, x.k, "out");
        if (!d.already && d.id) push({ event: "friend", friend_id: d.id });
      }
      try { window.FX.vibrate(20); } catch (e) {}
      try { if (window.SUGGEST && window.SUGGEST.refresh) window.SUGGEST.refresh(); } catch (e) {}
    });
  }
  function mount(gid, x, holder) {
    var n = A.el("span", { class: "f2-slot", "data-f2k": x.k });
    holder.appendChild(n);
    paint(n, gid, x);
  }
  // Medlemmar row (social.js showStatus, after AFTER.statusRow).
  function statusRow(g, m, row) {
    if (off || !A || !A.LIVE || !g || !g.id || !m || m.is_me || !m.k || !row) return;
    states(g.id, false, !!g.dm).then(function (d) {
      if (!d || !document.body.contains(row) || row.querySelector(".f2-slot")) return;
      var x = d.byK[m.k]; if (!x) return;
      mount(g.id, x, row.querySelector(".st-main") || row);
    });
  }
  // 🟢 NU person sheet row (hitta.js nowSheet): match by the group display name.
  function nowRow(g, p, li) {
    if (off || !A || !A.LIVE || !g || !g.id || !p || p.me || !p.name || !li) return;
    states(g.id).then(function (d) {
      if (!d || !document.body.contains(li) || li.querySelector(".f2-slot")) return;
      var x = d.byName[p.name]; if (!x) return;
      li.classList.add("f2-nowrow");
      mount(g.id, x, li);
    });
  }

  /* ---------- Vänner row: ⋯ / long-press → an action sheet (sweepH, review13 T-32 / DR-07) ----------
     Was: an inline row under the friend (li.f2-menu). Now ONE action sheet for short menus: a panel at the bottom over a dim
     layer, the friend's name on top, full-width rows (Skriv, Bjud in, Ta bort vän, Blockera), Avbryt at the end. A tap on the
     dim layer, Avbryt or Esc closes it. Skriv / Bjud in are the row's own buttons (invite.js .nr-xacts): the sheet taps them.
     "Ta bort vän" asks in the same panel. z 3100: above the app sheet, under the SAFETY overlay (3200) that Blockera opens. */
  var asEl = null, asNav = null;   // asNav: its step in the back stack (sheetnav.js)
  function closeMenus() {
    document.querySelectorAll(".f2-menu").forEach(function (n) { if (!n.closest(".f2-as-ov")) n.remove(); });
    if (asNav) { var n = asNav; asNav = null; n.done(); }
    if (asEl) { var o = asEl; asEl = null; document.removeEventListener("keydown", asKey, true); if (o.parentNode) o.parentNode.removeChild(o); }
  }
  function asKey(e) { if (e.key === "Escape") { e.stopPropagation(); closeMenus(); } }
  function asRow(icon, text, cls, fn) {
    var b = A.btn("", "f2-as-row" + (cls ? " " + cls : ""), function (e) { stop(e); fn(b); });
    b.innerHTML = ic(icon) + "<span></span>"; b.lastChild.textContent = text;
    return b;
  }
  function menu(li, f, onChange) {
    if (!A || !li || !f || f.id == null || !li.parentNode) return;
    closeMenus();
    var nm = f.name || L("vännen", "this friend");
    var box = A.el("div", { class: "f2-menu f2-as", role: "dialog", "aria-modal": "true", tabindex: "-1", "aria-label": L("Val för ", "Options for ") + nm });
    var ov = A.el("div", { class: "f2-as-ov" }, [box]);
    ov.addEventListener("click", function (e) { if (e.target === ov) closeMenus(); });
    function gone() { closeMenus(); li.classList.add("f2-gone"); cache = {}; fl = null;
      try { if (window.SUGGEST && window.SUGGEST.refresh) window.SUGGEST.refresh(); } catch (e2) {}
      setTimeout(function () { try { li.remove(); } catch (e3) {} if (onChange) onChange(); }, 200); }
    function first() {
      box.innerHTML = ""; box.classList.remove("confirm");
      box.appendChild(A.el("p", { class: "f2-as-h", text: nm }));
      var list = A.el("div", { class: "f2-as-list" });
      // the row's own Skriv / Bjud in (invite.js): same action, one place
      li.querySelectorAll(".nr-xacts > button").forEach(function (x) {
        var t = (x.textContent || "").trim(); if (!t) return;
        var r = asRow(/inv-fb/.test(x.className) ? "user-plus" : "chat", t, /inv-fb/.test(x.className) ? "f2-inv" : "f2-dm", function () { closeMenus(); x.click(); });
        list.appendChild(r);
      });
      list.appendChild(asRow("trash", L("Ta bort vän", "Remove friend"), "f2-rm", function () { confirm(); }));
      if (window.SAFETY && window.SAFETY.block) list.appendChild(asRow("block", L("Blockera", "Block"), "f2-blk", function (b) { block(b); }));   // fixS T-01
      box.appendChild(list);
      box.appendChild(A.btn(L("Avbryt", "Cancel"), "f2-as-cancel f2-close", function (e) { stop(e); closeMenus(); }));
    }
    function block(b) {
      b.disabled = true;
      keyOf(f).then(function (k) {
        b.disabled = false;
        if (!k) { A.toast(L("Det gick inte att hitta personen. Försök igen.", "Could not find the person. Try again."), { err: true, id: "f2" }); return; }
        closeMenus();
        window.SAFETY.block({ kind: "person", k: k, name: f.name || "", what: f.name || "personen", onDone: gone });
      });
    }
    function confirm() {
      box.innerHTML = ""; box.classList.add("confirm");
      box.appendChild(A.el("p", { class: "f2-q" }, [A.el("b", { text: sv() ? fill(pick("ask", T.ask), { n: nm }) : "Remove " + nm + "?" })]));
      box.appendChild(A.el("p", { class: "muted f2-note", text: L("Hen får ingen avisering. \"Låt vännerna hitta mig\" slutar gälla för hen. Delar ni en grupp syns ni fortfarande där – men hen kommer int' tillbaka i vänlistan av sig själv.",
        "They get no notice. \"Let my friends find me\" stops for them. Shared groups stay as they are – but they do not come back to the list by themselves.") }));
      var yes = A.btn(L("Ta bort", "Remove"), "btn-danger f2-yes", function (e) {
        stop(e); yes.disabled = true;
        A.rpc("friend_remove", { p_id: f.id }).then(function (r) {
          if (r.error) { yes.disabled = false; A.toast(errOf(r.error), { err: true, id: "f2" }); return; }
          A.toast(sv() ? fill(pick("gone", T.gone), { n: f.name || "" }) : "Friend removed.", { id: "f2" });
          gone();
        });
      });
      yes.insertAdjacentHTML("afterbegin", ic("trash"));
      box.appendChild(A.el("div", { class: "f2-as-two" }, [A.btn(L("Avbryt", "Cancel"), "f2-no", function (e) { stop(e); first(); }), yes]));
      try { box.focus({ preventScroll: true }); } catch (e) {}
    }
    first();
    document.body.appendChild(ov); asEl = ov;
    if (window.SHEETNAV && window.SHEETNAV.layer) asNav = window.SHEETNAV.layer(function () { asNav = null; closeMenus(); }, "friend");
    document.addEventListener("keydown", asKey, true);
    try { box.focus({ preventScroll: true }); } catch (e) {}   // the panel, not a row: a tap shows no focus ring; Tab goes to the rows
  }
  // fixS T-01: the person key block_user needs for a friend (friend_list key = olnu_inv_key; my_friends rows only have the
  // friendship id). One friend_list read, kept 30 s.
  var fl = null, flAt = 0;
  function keyOf(f) {
    if (f && f.ukey) return Promise.resolve(f.ukey);
    var find = function (d) { var p = ((d && d.people) || []).filter(function (x) { return x && x.friend_id != null && String(x.friend_id) === String(f.id); })[0]; return p && p.key ? p.key : null; };
    if (fl && Date.now() - flAt < 30000) return Promise.resolve(find(fl));
    return A.rpc("friend_list", { p_name: myName() }).then(function (r) {
      var d = r && !r.error ? A.parseData(r.data) : null;
      if (d && Array.isArray(d.people)) { fl = d; flAt = Date.now(); }
      return find(d);
    }, function () { return null; });
  }
  function ic(n) { try { return window.PNI && window.PNI.has(n) ? window.PNI.svg(n, "pi-lead") : ""; } catch (e) { return ""; } }
  function decorate(li, f, onChange) {
    if (!li || !f || li._f2) return;
    li._f2 = true;
    var tm = 0, sx = 0, sy = 0;
    function cancel() { clearTimeout(tm); tm = 0; }
    li.addEventListener("pointerdown", function (e) {
      if (e.target && e.target.closest && e.target.closest("button")) return;
      sx = e.clientX; sy = e.clientY; cancel();
      tm = setTimeout(function () { tm = 0; try { window.FX.vibrate(15); } catch (x) {} menu(li, f, onChange); }, LP_MS);
    });
    li.addEventListener("pointermove", function (e) { if (tm && (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10)) cancel(); });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) { li.addEventListener(t, cancel); });
    li.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  }

  window.FRIENDS2 = {
    init: function (api) { A = api; },
    statusRow: function (g, m, row) { try { statusRow(g, m, row); } catch (e) {} },
    nowRow: function (g, p, li) { try { nowRow(g, p, li); } catch (e) {} },
    menu: menu, decorate: decorate,
    ownsAdd: function () { return !off && !!A && !!A.LIVE; },
    states: states, _T: T
  };
})();
