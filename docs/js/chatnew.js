/* PintsNow — CHATNEW (lane chat, 1 Jan 2027; research R5-groups 6.3). "Somebody wrote in the group chat."
   Before: inside the app nothing showed it. Only a push did, and few people have push on.
   - The phone keeps the last line that I saw in each group: olnu.chSeen = { u: user, s: { group id: line id } }. No text is
     stored (the 05:00 rule is the server's). The first time for a group = the newest line now: old lines never count.
     A line of mine means that I was there, so everything before it is read. System lines do not count.
   - Reading: group_msgs after that line, for my 3 most used groups, max once a minute, inside the map poll (onPoll: the same
     rpc bundle, so no request of its own); all my groups (max 8) a moment after Grupper opens.
   - Shown: the number on the Grupper button (inbox.js paintBadge adds total()) and on its tab; "3 nya" + the newest line on the
     group's row; "3 nya" and the line "Nytt" in the chat card of the group page; "Nytt" in the chat, which opens at that line;
     a round button down ("3 nya") when I have scrolled up. On the map one calm line (PN.popq), only when the phone itself
     does not show chat lines (no push), never for a line older than 10 minutes.
   - Read = the line was on the screen while the app was visible. Then every number goes away at once.
   Blocked people: the server leaves their lines out of group_msgs, so they never count and never show.
   Hooks (PN.mod): init, onPoll, onWarm, groupCard. Called by social.js (chat), gpage.js (preview), inbox.js (total).
   Public: PN.chatnew { total, n, mark, fresh, chat, preview }. */
(function () {
  "use strict";
  var W = window, U = W.U, A = null;
  var LS = "olnu.chSeen", TOP = 3, MAX = 8, ASK_MS = 55000, NEW_MS = 10 * 60e3, READ_MS = 1500, SYS = "\u2063";
  var mem = null, memAt = 0, G = {}, groups = [], groupsAt = 0, told = {}, listT = 0, open = null;   // G: group id -> { n, rows, last, at, busy }; open = the open chat

  function sv() { return !(W.I18N && W.I18N.lang === "en"); }
  function L(s, e) { return sv() ? s : e; }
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
  function plain(s) { var C = W.PN && W.PN.chatline; return C ? C.brief(s) : String(s || ""); }
  function newText(n) { return (n > 9 ? "9+" : String(n)) + (sv() ? (n === 1 ? " ny" : " nya") : " new"); }

  /* ---------- what I have seen ---------- */
  function uid() { try { var a = JSON.parse(localStorage.getItem("olnu.auth") || "null"); return a && a.user && a.user.id ? String(a.user.id).slice(0, 8) : ""; } catch (e) { return ""; } }
  function store() {   // another account on the same phone starts from nothing
    if (mem && Date.now() - memAt < 5000) return mem;
    memAt = Date.now();
    var u = uid(); if (mem && mem.u === u) return mem;
    var o = U.ls.getJSON(LS, null); G = {};
    return (mem = o && o.u === u && o.s && typeof o.s === "object" ? o : { u: u, s: {} });
  }
  function seen(gid) { var v = store().s[gid]; return v == null ? null : +v || 0; }
  function mark(gid, id) {
    var s = store(), old = s.s[gid]; id = +id || 0;
    if (old != null && old >= id) return;
    s.s[gid] = id; try { U.ls.setJSON(LS, s); } catch (e) {}
    if (G[gid]) G[gid].n = fresh(G[gid].rows, id).length;
    paint();
  }
  // pure: which of these lines (oldest first) are new for me
  function fresh(rows, from) {
    var own = 0; (rows || []).forEach(function (m) { if (m.is_me && m.id > own) own = m.id; });
    return (rows || []).filter(function (m) { return !m.is_me && m.id > from && m.id > own && String(m.body || "").charAt(0) !== SYS; });
  }
  function lastId(rows) { return rows.length ? rows[rows.length - 1].id : 0; }

  /* ---------- reading ---------- */
  function on() { return !!(A && A.LIVE && A.rpc && A.authed && A.authed() && !(W.X8 && W.X8.busy && W.X8.busy())); }
  function myGroups() {
    var c = W.WARM && W.WARM.get ? W.WARM.get("my_groups", {}) : null;
    if (c && Array.isArray(c.data)) { groups = c.data; return Promise.resolve(groups); }
    if (Date.now() - groupsAt < 10 * 60e3) return Promise.resolve(groups);
    groupsAt = Date.now();
    return A.rpc("my_groups").then(function (r) { if (r && !r.error && Array.isArray(r.data)) groups = r.data; return groups; }, function () { return groups; });
  }
  function byUse(gs) {   // the order of the Grupper list (app-groups.js: olnu.gact)
    var all = U.ls.getJSON("olnu.gact", {}) || {}, sc = function (g) { var r = all[String(g.id)]; return r ? r.s * Math.pow(.5, (Date.now() - r.t) / (5 * 864e5)) : 0; };
    return gs.filter(function (g) { return g && g.id; }).map(function (g, i) { return { g: g, i: i, s: sc(g) }; }).sort(function (a, b) { return b.s - a.s || a.i - b.i; }).map(function (x) { return x.g; });
  }
  function isOpen(gid) {   // its chat or its page is on the screen: they read themselves
    if (open && open.gid === gid && open.ctx.alive()) return true;
    return [].some.call(document.querySelectorAll(".gpg"), function (w) { return w.__g && String(w.__g.id) === gid; });
  }
  function ask(gid) {
    var g = G[gid] || (G[gid] = { n: 0, rows: [], last: null, at: 0, busy: false }), s = seen(gid);
    if (g.busy) return; g.busy = true; g.at = Date.now();
    var done = function (r) { g.busy = false; if (r && !r.error && Array.isArray(r.data)) took(gid, r.data); };
    A.rpc("group_msgs", { p_group_id: gid, p_after_id: s ? s - 1 : 0 }).then(done, done);   // s - 1: the line that I saw last comes too, so the row can show it
  }
  function took(gid, data) {
    var rows = data.filter(function (m) { return m && m.id; }).sort(function (a, b) { return a.id - b.id; }), g = G[gid] || (G[gid] = { at: Date.now() });
    if (seen(gid) == null) mark(gid, lastId(rows));   // the first time: nothing is new
    g.rows = rows; g.n = fresh(rows, seen(gid)).length;
    g.last = rows.filter(function (m) { return String(m.body || "").charAt(0) !== SYS; }).pop() || null;
    paint(); tell(gid);
  }
  function askAll(max, age) {
    if (!on() || document.hidden) return;
    myGroups().then(function (gs) {
      if (gs.length) Object.keys(G).forEach(function (k) { if (!gs.some(function (x) { return String(x.id) === k; })) delete G[k]; });   // a group that I have left
      byUse(gs).slice(0, max).forEach(function (x) { var id = String(x.id), g = G[id]; if ((!g || Date.now() - g.at > age) && !isOpen(id)) ask(id); });
    });
  }

  /* ---------- numbers ---------- */
  function count(gid) { var g = G[gid]; return g ? g.n | 0 : 0; }
  function total() { return Object.keys(G).reduce(function (s, k) { return s + count(k); }, 0); }
  function chip(box, n, id) {   // "3 nya" at the end of a title
    var c = box.querySelector(":scope > .cn-chip");
    if (!n) { if (c) c.remove(); return; }
    if (!c) { c = h("span", { class: "cn-chip", id: id || null }); box.appendChild(c); }
    if (c.textContent !== newText(n)) c.textContent = newText(n);
  }
  function paintRow(li) {
    var gid = li.__cn, g = G[gid], name = li.querySelector(".gname"), n = count(gid); if (!name) return;
    var tx = name.firstChild; if (n && tx && tx.nodeType === 3) name.replaceChild(h("span", { class: "cn-nm", text: tx.data }), tx);   // a long name is cut, the number never is
    chip(name, n, "cn-" + gid); li.classList.toggle("cn-has", !!n);
    if (n) li.setAttribute("aria-describedby", "cn-" + gid); else li.removeAttribute("aria-describedby");   // not the aria-label: warm.js knows the row by it
    if (li.classList.contains("grp")) return;   // R-24: the big first card has its own last line
    var box = li.querySelector(".cn-say"), m = g && g.last, main = name.parentNode;
    if (!m) { if (box) box.remove(); return; }
    if (!box) main.appendChild(box = h("div", { class: "cn-say no-pi" }));
    var t = plain(m.body).trim(); if (/^\uD83D\uDCF7/.test(t)) t = t.slice(2).trim() || L("Bild", "Photo");
    var key = m.id + "|" + sv(); if (box.getAttribute("data-k") === key) return;
    box.setAttribute("data-k", key); box.textContent = "";
    box.appendChild(h("b", { text: (m.is_me ? L("Du", "You") : m.name || L("Någon", "Someone")) + ": " })); box.appendChild(h("span", { text: t }));
  }
  function paint() {
    try { if (W.INBOX && W.INBOX.paint) W.INBOX.paint(); } catch (e) {}
    var n = total();
    [].forEach.call(document.querySelectorAll('.inv-tabs button[data-t="g"]'), function (b) {
      var s = b.querySelector(".cn-tabn"); if (!s) { if (!n) return; s = h("span", { class: "cn-tabn" }); b.appendChild(s); }
      s.textContent = n > 9 ? "9+" : String(n); s.hidden = !n;
    });
    [].forEach.call(document.querySelectorAll(".glist .cn-row"), paintRow);
  }

  /* ---------- the group page: the chat card (gpage.js paintChat: shown[i] is the line in ul.children[i]) ---------- */
  function newLine() { return h("li", { class: "cn-new", role: "separator", "aria-label": L("Nya meddelanden", "New messages") }, [h("span", { text: L("Nytt", "New") })]); }
  function preview(wrap, ul, shown) {
    var st = wrap.__chat, gid = wrap.__g ? String(wrap.__g.id) : ""; if (!st || !gid || !st.msgs.length) return;
    if (wrap.__cnFrom == null) { if (seen(gid) == null) mark(gid, lastId(st.msgs)); wrap.__cnFrom = seen(gid) || 0; watch(wrap, ul, gid); }
    var news = fresh(st.msgs, wrap.__cnFrom), head = wrap.querySelector(".gpg-chat-h > b");
    if (head) chip(head, news.length);
    wrap.__cnShown = shown.length;
    shown.forEach(function (m, i) { var x = ul.children[i] && ul.children[i].querySelector("span:not([class])"); if (x && /https:|www\./i.test(x.textContent)) x.textContent = plain(x.textContent); });   // a short address: one row, not two
    for (var i = 0; i < shown.length && news.length; i++) if (news.indexOf(shown[i]) >= 0) { ul.insertBefore(newLine(), ul.children[i]); break; }
    later(wrap, gid);
  }
  function watch(wrap, ul, gid) {   // the card is on the screen for 1.5 s with all its new lines = read
    if (W.PN.chatLive && W.PN.chatLive.watch && wrap.__chat.load) W.PN.chatLive.watch(wrap.__g, function () { return wrap.isConnected; }, wrap.__chat.load);
    if (!W.IntersectionObserver) return;
    new IntersectionObserver(function (es) { wrap.__cnOn = es[es.length - 1].intersectionRatio >= .8; later(wrap, gid); }, { threshold: [0, .8, 1] }).observe(ul);
  }
  function later(wrap, gid) {
    clearTimeout(wrap.__cnT); if (!wrap.__cnOn) return;
    wrap.__cnT = setTimeout(function () {
      var ms = wrap.__chat.msgs; if (!wrap.__cnOn || document.hidden || !wrap.isConnected || !ms.length) return;
      if (fresh(ms, seen(gid) || 0).length <= wrap.__cnShown) mark(gid, lastId(ms));
    }, READ_MS);
  }

  /* ---------- the chat ---------- */
  function rowsOf(list) { return [].slice.call(list.querySelectorAll("li.chat-msg[data-mid]")); }
  function idOf(li) { return +li.getAttribute("data-mid") || 0; }
  function lastSeen(g, gid) { return g.dm ? +g.dm.my_seen_id || 0 : g.ev ? +(U.ls.getJSON("olnu.evSeen", {}) || {})[gid] || 0 : seen(gid); }   // private and event chats keep their own marks
  function chat(g, ctx) {
    var gid = String(g.id), list = ctx.list, st = open = { g: g, gid: gid, ctx: ctx, list: list, from: lastSeen(g, gid), first: false, real: false, max: 0, line: null, btn: null };
    var tick = 0, soon = function () { if (!tick) tick = requestAnimationFrame(function () { tick = 0; look(st); }); };
    list.addEventListener("scroll", soon, { passive: true });
    var mo = new MutationObserver(function () { if (!ctx.alive()) { end(); return; } soon(); });
    mo.observe(list, { childList: true });
    document.addEventListener("visibilitychange", soon);
    function end() { mo.disconnect(); document.removeEventListener("visibilitychange", soon); if (open === st) open = null; }
    st.end = end;
    return { page: function (r) { page(st, r); } };
  }
  // social.js load(): each answer, until the first one of the server itself. Shows where the new lines start.
  // The phone's own copy (warm.js, up to 20 min old) counts too. Is it older than 15 s, warm.js asks the server itself (then onWarm);
  // a younger copy is asked again here, when the tap's 700 ms are over, not at the next tick (7 s). So: one request for each open chat.
  function page(st, r) {
    if (st.real) return;
    var low = !st.first || st.list.scrollHeight - st.list.scrollTop - st.list.clientHeight < 80; st.first = true;   // I have scrolled: the list stays
    if (!r || r.warm == null) st.real = true;
    else if (r.warm < 15000 && !st.again) { st.again = true; setTimeout(function () { if (st.ctx.alive() && !st.real) st.ctx.reload(); }, 760); }
    var rs = rowsOf(st.list), own = 0, li = null; if (!rs.length) return;
    rs.forEach(function (x) { if (x.classList.contains("me")) own = Math.max(own, idOf(x)); });
    if (st.from && !st.line) li = rs.filter(function (x) { return !x.classList.contains("me") && idOf(x) > st.from && idOf(x) > own; })[0];
    if (li) {
      var at = li.previousElementSibling && li.previousElementSibling.classList.contains("ux-day") ? li.previousElementSibling : li;
      st.list.insertBefore(st.line = newLine(), at);
      var top = st.line.getBoundingClientRect().top - st.list.getBoundingClientRect().top + st.list.scrollTop - 4;
      if (low && st.list.scrollHeight - top > st.list.clientHeight) { st.ctx.unstick(); st.list.scrollTop = top; hold(st); }   // they do not fit: start at the first new one
    }
    look(st);
  }
  // 2 s: names, numbers and pictures come late and push the lines down. Chrome keeps the place by itself, Safari does not. A finger stops it.
  function hold(st) {
    if (W.CSS && W.CSS.supports && W.CSS.supports("overflow-anchor", "auto")) return;
    var list = st.list, line = st.line, stop = function () { st.till = 0; }; st.till = Date.now() + 2000;
    ["pointerdown", "touchstart", "wheel"].forEach(function (ev) { list.addEventListener(ev, stop, { passive: true, once: true }); });
    (function go() {
      if (Date.now() > st.till || !st.ctx.alive() || !line.isConnected) return;
      var d = line.getBoundingClientRect().top - list.getBoundingClientRect().top - 4; if (Math.abs(d) > 1) list.scrollTop += d;
      requestAnimationFrame(go);
    })();
  }
  function look(st) {
    var list = st.list; if (!st.first || !st.ctx.alive() || document.hidden) return;
    var rs = rowsOf(list), end = list.getBoundingClientRect().bottom - 8, id = 0;
    for (var i = rs.length - 1; i >= 0 && !id; i--) if (rs[i].getBoundingClientRect().top < end) id = idOf(rs[i]);
    st.max = Math.max(st.max, id);
    if (st.line && rs.some(function (x) { return x.classList.contains("me") && st.line.compareDocumentPosition(x) & 4; })) { st.line.remove(); st.line = null; }   // I have answered: nothing above is new any more
    if (!st.g.dm && !st.g.ev) { if (G[st.gid]) { G[st.gid].n = 0; G[st.gid].at = Date.now(); } mark(st.gid, st.max); }
    var below = rs.filter(function (x) { return idOf(x) > st.max && !x.classList.contains("me"); }).length;
    downButton(st, below, list.scrollHeight - list.scrollTop - list.clientHeight > 240 || below > 0);
  }
  function downButton(st, n, show) {
    var b = st.btn;
    if (!show) { if (b) { b.parentNode.remove(); st.btn = null; } return; }
    if (!b) {
      b = st.btn = h("button", { type: "button", class: "cn-down", onclick: function () {
        st.till = 0; var still = false; try { still = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
        st.list.scrollTo({ top: st.list.scrollHeight, behavior: still ? "auto" : "smooth" });
      } });
      st.ctx.input.parentNode.insertBefore(h("div", { class: "cn-downw" }, [b]), st.ctx.input);
    }
    var t = n ? newText(n) : ""; if (b.getAttribute("data-n") === t && b.firstChild) return;
    b.setAttribute("data-n", t); b.classList.toggle("cn-some", !!n);
    b.setAttribute("aria-label", (n ? t + ", " : "") + L("gå till det senaste meddelandet", "go to the latest message"));
    b.innerHTML = (W.PNI && W.PNI.has("chev-down") ? W.PNI.svg("chev-down") : ""); if (t) b.insertBefore(h("span", { text: t }), b.firstChild);
  }

  /* ---------- one calm line on the map ---------- */
  function silent() {   // the phone shows chat lines itself (push is on), or I have turned chat notices off
    try {
      var p = JSON.parse(localStorage.getItem("olnu.pushPrefs") || "null"); if (p && Array.isArray(p.off) && p.off.indexOf("chat") >= 0) return true;
      return typeof Notification !== "undefined" && Notification.permission === "granted" && localStorage.getItem("olnu.pushWant") !== "0";
    } catch (e) { return false; }
  }
  function tell(gid) {
    var g = G[gid], m = g && g.n ? fresh(g.rows, seen(gid)).pop() : null, P = W.PN && W.PN.popq;
    if (!m || m.id <= (told[gid] || 0)) return;
    told[gid] = m.id;
    if (!P || silent() || isOpen(gid) || !(Date.now() - Date.parse(m.created_at) < NEW_MS)) return;
    var x = groups.filter(function (y) { return String(y.id) === gid; })[0]; if (!x) return;
    P.offer({ key: "chat-" + gid, prio: "social", wait: 60000, ms: 6000, what: "chat", show: function () {
      if (!count(gid) || isOpen(gid)) return false;
      var t = plain(m.body).trim(); t = t.length > 60 ? t.slice(0, 59) + "…" : t;
      return A.toast((m.name || L("Någon", "Someone")) + ": " + t, { id: "chat-" + gid, ms: 6000, action: { label: L("Svara", "Reply"), fn: function () { W.SOCIAL.openChat(x); } } });
    } });
  }

  W.CHATNEW = (W.PN = W.PN || {}).chatnew = {
    total: total, n: count, mark: mark, fresh: fresh, chat: chat, preview: preview, _ask: askAll,
    init: function (api) { A = api; },
    onPoll: function () { if (!(open && open.ctx.alive())) askAll(TOP, ASK_MS); },   // nobody sees the numbers while a chat is open
    // warm.js showed its copy and the server has a newer page: the open chat reads at once; a whole first page also updates the numbers
    onWarm: function (fn, p, d) {
      if (fn !== "group_msgs" || !p || !Array.isArray(d)) return;
      var gid = String(p.p_group_id);
      if (open && open.gid === gid && open.ctx.alive()) { open.ctx.reload(); return; }
      if (!(p.p_after_id > 0) && !isOpen(gid)) took(gid, d);
    },
    // a row of the Grupper list is drawn. All groups are read a moment after the last row, so the sheet never waits for this
    groupCard: function (g, li) {
      if (!li || !g || !g.id) return;
      li.__cn = String(g.id); li.classList.add("cn-row"); paintRow(li);
      clearTimeout(listT); listT = setTimeout(function () { paint(); askAll(MAX, 15000); }, 800);
    }
  };
  if (W.PN && W.PN.mod) W.PN.mod("CHATNEW");
})();
