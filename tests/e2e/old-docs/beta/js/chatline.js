/* PintsNow — CHATLINE (lane chat, 1 Jan 2027; research R5-groups 6.3). ONE line in a chat (group, event, private):
   1. ANSWER TO ONE LINE. "Svara" in the line's menu (one tap, or hold), or swipe the line to the right. A bar over the field
      says who gets the answer. The sent line shows the old line in small type; a tap goes to it and lights it.
      No SQL: the number of the old line goes as signs that nobody sees at the END of the text (enc / dec). The server keeps
      them (post_group_msg takes away only control signs and U+2063); an old app version shows only the text.
      The old text is never copied, it is read from the chat on this phone: a line of a person I have blocked, or a line that
      is gone at 05:00, is only "ett äldre meddelande".
   2. LINKS. Only https (and www.). The link shows the real address, nothing is fetched. A PintsNow link opens in the app.
   3. plain(text): the text without the codes that only the app reads (the beer tip "[öl:id]", the answer signs); brief(text):
      the same with short addresses. For lists, toasts and missed notifications. sw.js has its own copy for the push.
   4. AN EMPTY GROUP CHAT (every evening: the lines go at 05:00) gives three ways to start. A tap puts the words in the field,
      nothing is sent.
   The text of .cm-body in the page is always exactly the text of the server (what is not shown stands in hidden spans), so the
   modules that read it (live.js, beerlib.js, rundan.js, spel.js, dm.js) work as before.
   Called by social.js (add, menu, go, post) and live.js (the "Skickar…" line). No window global: PN.chatline. */
(function () {
  "use strict";
  var PN = window.PN = window.PN || {};
  var MARK = "\u2064", SIGN = ["\u200b", "\u200c", "\u2060", "\u2061"], MAX = 140, SHOW = 90;
  var SWIPE = 56, EDGE = 24, cur = null;   // cur = the open chat { g, list, row, inp, to, bar, alive }

  function sv() { var I = window.I18N; return !(I && I.lang === "en"); }
  function L(s, e) { return sv() ? s : e; }
  function reduced() { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
  function ic(n) { try { return window.PNI && window.PNI.has(n) ? window.PNI.svg(n) : ""; } catch (e) { return ""; } }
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
  var ARROW = '<svg class="pi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M10 5 4 11l6 6"/><path d="M4 11h9a7 7 0 0 1 7 7v1"/></svg>';

  /* ---------- the signs at the end (pure) ---------- */
  function enc(id) { var s = ""; for (var n = Math.floor(+id) || 0; n > 0; n = Math.floor(n / 4)) s = SIGN[n % 4] + s; return s ? MARK + s : ""; }
  function dec(b) {
    b = String(b == null ? "" : b);
    var none = { text: b, to: 0, mark: "" }, i = b.lastIndexOf(MARK), n = 0;
    if (i < 0 || i === b.length - 1 || b.length - i > 28) return none;
    for (var k = i + 1; k < b.length; k++) { var d = SIGN.indexOf(b.charAt(k)); if (d < 0) return none; n = n * 4 + d; }
    return n > 0 ? { text: b.slice(0, i), to: n, mark: b.slice(i) } : none;
  }
  // a code that was cut at the end of a push ("[öl:falcon…") goes too
  function plain(s) { return dec(s).text.replace(/ ?\[öl:[^\]]*(?:\]|$)/g, "").replace(/\u2064[\u200b\u200c\u2060\u2061]*/g, ""); }

  // for one short line in a list, a toast or the group page: the words, and "laparma.se/meny" in place of the whole address
  function brief(s) { return parts(plain(s)).map(function (p) { return p.show || p.t; }).join(""); }

  /* ---------- links (pure) ---------- */
  var URL_RE = /(?:https:\/\/|www\.)[^\s<>"\u2064]+/gi;
  function safeUrl(s) {
    var u; try { u = new URL(/^www\./i.test(s) ? "https://" + s : s); } catch (e) { return null; }
    if (u.protocol !== "https:" || u.username || u.password || !/\.[a-z][a-z0-9-]+$/i.test(u.hostname)) return null;   // "https://bank.se@evil.com" hides the real address
    return u;
  }
  function trimUrl(s) {   // the full stop or bracket of the sentence is not a part of the address
    var t = s.replace(/[.,!?;:'’”\])}…]+$/, ""), rest = s.slice(t.length);
    while (rest.charAt(0) === ")" && t.split("(").length > t.split(")").length) { t += ")"; rest = rest.slice(1); }
    return t;
  }
  // the host as it is written when it has only Swedish letters, else the browser's own safe form (xn--…)
  function hostOf(raw, u) { var m = /^(?:https:\/\/)?([^/?#:]+)/i.exec(raw), t = m ? m[1].toLowerCase() : ""; return (/^[a-z0-9.åäöéü-]+$/.test(t) ? t : u.hostname).replace(/^www\./, ""); }
  function parts(text) {
    var out = [], last = 0, m; text = String(text || ""); URL_RE.lastIndex = 0;
    while ((m = URL_RE.exec(text))) {
      var raw = trimUrl(m[0]), u = safeUrl(raw);
      if (!u) continue;
      if (m.index > last) out.push({ t: text.slice(last, m.index) });
      var host = hostOf(raw, u), cut = raw.replace(/^https:\/\//i, "").replace(/^www\./i, ""), path = cut.replace(/^[^/?#]+/, "").replace(/\/$/, "");
      out.push({ t: raw, href: u.href, host: host, show: host + (path && host.length + path.length <= 30 ? path : path ? "/…" : "") });
      last = m.index + raw.length; URL_RE.lastIndex = last;
    }
    if (last < text.length) out.push({ t: text.slice(last) });
    return out;
  }
  // PintsNow's own links: { ev | join: code } (the app address, the beta, the link card of the server), else null
  function inApp(href) {
    var u; try { u = new URL(href); } catch (e) { return null; }
    var c = window.OLNU_CONFIG || {}, own = /^(www\.)?pintsnow\.com$/.test(u.hostname) || (u.hostname === "tunela.github.io" && /^\/(beer-map|pintsnow-beta)\//i.test(u.pathname)) || (typeof location !== "undefined" && u.host === location.host);
    var card = c.SUPABASE_URL && href.indexOf(String(c.SUPABASE_URL).replace(/\/+$/, "") + "/functions/v1/card") === 0, q = u.searchParams;
    var code = function (v) { v = String(v || "").toUpperCase(); return /^[A-Z0-9]{6}$/.test(v) ? v : ""; };
    if (card && q.get("t") === "ev") return code(q.get("id")) ? { ev: code(q.get("id")) } : null;
    if (card && q.get("t") === "join") return code(q.get("id")) ? { join: code(q.get("id")) } : null;
    if (!own) return null;
    return code(q.get("ev")) ? { ev: code(q.get("ev")) } : code(q.get("join")) ? { join: code(q.get("join")) } : null;
  }
  // another link to this same app (a duel, a game): it opens here, not as a second PintsNow in a browser window
  function here(href) { var u; try { u = new URL(href); } catch (e) { return false; } return u.host === location.host && u.pathname === location.pathname && !!u.search; }
  function openInApp(x) {
    if (x.ev && window.EVLINK && window.EVLINK.open) { window.EVLINK.open(x.ev); return true; }
    if (x.join && PN.showJoin) { PN.showJoin(x.join); return true; }
    return false;
  }
  function linkEl(p) {
    var a = h("a", { class: "cl-a", href: p.href, target: "_blank", rel: "noopener noreferrer nofollow", "aria-label": L("Länk: ", "Link: ") + p.show }, [
      h("span", { class: "cl-off", text: p.t }), h("span", { class: "cl-av", "data-t": p.show })]);   // the full address stays in the text, the eye sees the short one (CSS attr)
    a.addEventListener("click", function (e) {
      e.stopPropagation(); var x = inApp(p.href);
      if (x && openInApp(x)) e.preventDefault(); else if (here(p.href)) { e.preventDefault(); location.assign(p.href); }
    });
    return a;
  }
  // body = the exact text of the server → nodes; the text of the box stays = body
  function fill(box, body) {
    var d = dec(body); box.textContent = "";
    parts(d.text).forEach(function (p) { box.appendChild(p.href ? linkEl(p) : document.createTextNode(p.t)); });
    if (d.mark) box.appendChild(h("span", { class: "cl-off", text: d.mark }));
    return box;
  }

  /* ---------- the old line over the answer ---------- */
  function findLi(list, id) { return list && id ? list.querySelector('li.chat-msg[data-mid="' + (+id) + '"]') : null; }
  function gist(li) {   // who + the first words, from the chat on this phone
    var w = li.getAttribute("data-who") || "", b = li.querySelector(".cm-body"), t = plain(b ? b.textContent : "").trim();
    var ph = /^\uD83D\uDCF7/.test(t);   // a photo line (photo.js)
    if (ph) t = L("Bild", "Photo") + (t.slice(2).trim() ? ": " + t.slice(2).trim() : "");
    return { who: w === "me" ? L("Du", "You") : w.slice(2) || L("Någon", "Someone"), text: t.length > SHOW ? t.slice(0, SHOW - 1) + "…" : t,
      col: w === "me" ? "var(--ds-amber-t)" : li.style.getPropertyValue("--cm-c") || "var(--ds-text-2)" };
  }
  function paintQuote(b, list) {
    var li = findLi(list, b.getAttribute("data-to")), g = li && gist(li);
    b.classList.toggle("cl-gone", !g); b.textContent = "";
    if (g) { b.style.setProperty("--cl-c", g.col); b.appendChild(h("b", { text: g.who })); b.appendChild(h("span", { text: g.text })); } else b.appendChild(h("span", { text: L("Svar på ett äldre meddelande", "Reply to an older message") }));
    b.setAttribute("aria-label", g ? L("Svar till ", "Reply to ") + g.who + ": " + g.text : L("Svar på ett äldre meddelande", "Reply to an older message"));
  }
  function quote(body, list) {
    var to = dec(body).to; if (!to) return null;
    var b = h("button", { type: "button", class: "cl-q", "data-to": String(to), onclick: function (e) { e.stopPropagation(); jump(list, to); } });
    paintQuote(b, list);
    return b;
  }
  function jump(list, id) {
    var li = findLi(list, id); if (!li) return false;
    var top = li.offsetTop - list.offsetTop - Math.max(8, (list.clientHeight - li.offsetHeight) / 2);
    if (li.offsetParent === list) top += list.offsetTop;
    try { list.scrollTo({ top: Math.max(0, top), behavior: reduced() ? "auto" : "smooth" }); } catch (e) { list.scrollTop = Math.max(0, top); }
    [].forEach.call(list.querySelectorAll(".cl-hit"), function (x) { x.classList.remove("cl-hit"); });
    void li.offsetWidth; li.classList.add("cl-hit");
    setTimeout(function () { li.classList.remove("cl-hit"); }, 1500);
    return true;
  }

  /* ---------- the bar over the field ---------- */
  function atEnd(list) { return list.scrollHeight - list.scrollTop - list.clientHeight < 80; }
  function canWrite(st) { return !!(st && st.row && st.inp && st.row.getClientRects().length && !st.inp.disabled); }   // an event chat before the answer, a closed private chat: no field, no "Svara"
  function answer(st, li) {
    var id = +li.getAttribute("data-mid") || 0; if (!id || !canWrite(st)) return false;
    var g = gist(li), low = atEnd(st.list);
    if (st.bar) st.bar.remove();
    st.to = id; st.inp.maxLength = MAX - enc(id).length;
    st.bar = h("div", { class: "cl-bar", role: "status", style: "--cl-c:" + g.col }, [
      h("span", { class: "cl-bar-t" }, [h("b", { text: L("Svar till ", "Reply to ") + (g.who === L("Du", "You") ? L("dig själv", "yourself") : g.who) }), h("span", { text: g.text })]),
      h("button", { type: "button", class: "cl-x", "aria-label": L("Svara inte på ett meddelande", "Do not reply to a message"), html: ic("x") || "×", onclick: function () { clear(st); st.inp.focus(); } })]);
    st.row.parentNode.insertBefore(st.bar, st.row);
    if (low) st.list.scrollTop = st.list.scrollHeight;
    st.inp.focus({ preventScroll: true });   // in the tap itself: the iPhone opens the keyboard only then
    return true;
  }
  // the server takes 140 signs (group_msgs_body_check): the last 20 are counted down, so the field does not just stop
  function left(st) {
    var n = st.inp.maxLength - st.inp.value.length;
    if (n <= 20) st.row.setAttribute("data-left", n + L(" tecken kvar", " left")); else st.row.removeAttribute("data-left");
  }
  function clear(st) {
    if (!st || !st.to) return;
    var low = atEnd(st.list);
    st.to = 0; st.inp.maxLength = MAX; if (st.bar) st.bar.remove(); st.bar = null;
    if (low) st.list.scrollTop = st.list.scrollHeight;
  }
  // The text that goes to the server. social.js go() and live.js (the "Skickar…" line) both ask, and both get the same text.
  function out(text) {
    if (dec(text).to || !cur || !cur.to || !cur.alive()) return text;   // a line that is sent again keeps its signs
    var t = text + enc(cur.to);
    return t.length <= MAX ? t : text;   // no room: the words are more important than the link to the old line
  }

  /* ---------- the menu of a line ---------- */
  function menu(picker, li, close) {
    var st = cur; if (!picker || !li || !st || !st.list.contains(li) || !+li.getAttribute("data-mid") || !canWrite(st)) return;
    var b = h("button", { type: "button", class: "cmx-act cl-ans", role: "menuitem", html: ARROW + "<span>" + L("Svara", "Reply") + "</span>", onclick: function (e) { e.stopPropagation(); close(); answer(st, li); } });
    var row = h("div", { class: "cmx-acts cl-acts", role: "group", "aria-label": L("Svara eller spara", "Reply or save") }, [b, picker.querySelector(".gg-pickq")]);
    picker.appendChild(row); picker.classList.add("cmx-two");
  }

  /* ---------- swipe to the right = answer ---------- */
  function swipe(st) {
    var s = null, list = st.list, still = reduced(), swipedAt = 0;
    function end(done) {
      var x = s; s = null; if (!x || !x.on) return;
      swipedAt = Date.now(); x.li.classList.add("cl-back"); x.li.style.setProperty("--cl-x", "0px"); x.li.style.setProperty("--cl-p", "0");
      setTimeout(function () { x.li.classList.remove("cl-sw", "cl-back"); if (x.arr) x.arr.remove(); }, 220);
      if (done && x.dx >= SWIPE) answer(st, x.li);
    }
    list.addEventListener("pointerdown", function (e) {
      var t = e.target, li = t && t.closest ? t.closest("li.chat-msg[data-mid]") : null;
      s = li && e.pointerType !== "mouse" && e.isPrimary !== false && e.clientX > EDGE && !t.closest("button:not(.cl-q),input,audio,video,.cm-picker") && canWrite(st) ? { id: e.pointerId, li: li, x: e.clientX, y: e.clientY, dx: 0, on: false } : null;
    });
    list.addEventListener("pointermove", function (e) {
      if (!s || e.pointerId !== s.id) return;
      var dx = e.clientX - s.x, dy = Math.abs(e.clientY - s.y);
      if (!s.on) {
        if (dy > 10 && dy > Math.abs(dx)) { s = null; return; }   // a scroll
        if (dx < 12 || dx < 1.5 * dy) return;
        s.on = true; list.dispatchEvent(new Event("pointerleave"));   // social.js: the hold timer of the menu stops
        s.arr = h("span", { class: "cl-arr", "aria-hidden": "true", html: ARROW }); s.li.appendChild(s.arr); s.li.classList.add("cl-sw");
      }
      var was = s.dx; s.dx = Math.max(0, dx);
      s.li.style.setProperty("--cl-x", (still ? 0 : Math.round(s.dx < SWIPE ? s.dx : SWIPE + (s.dx - SWIPE) * .25)) + "px");
      s.li.style.setProperty("--cl-p", String(Math.min(1, s.dx / SWIPE)));
      if (was < SWIPE && s.dx >= SWIPE) { s.li.classList.add("cl-arm"); try { window.FX.vibrate(12); } catch (x) {} } else if (was >= SWIPE && s.dx < SWIPE) s.li.classList.remove("cl-arm");
    });
    list.addEventListener("pointerup", function (e) { if (s && e.pointerId === s.id) end(true); });
    list.addEventListener("pointercancel", function (e) { if (s && e.pointerId === s.id) end(false); });
    list.addEventListener("click", function (e) { if (Date.now() - swipedAt < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
  }

  /* ---------- an empty group chat ---------- */
  function starts(row, inp) {
    row.parentNode.insertBefore(h("div", { class: "cl-start", role: "group", "aria-label": L("Förslag", "Suggestions") }, [L("Var är ni?", "Where are you?"), L("Jag kommer", "On my way"), L("Vi sitter …", "We're at …")].map(function (s) {
      return h("button", { type: "button", text: s, onclick: function () { inp.value = s.replace("…", ""); inp.focus(); inp.dispatchEvent(new Event("input", { bubbles: true })); } });
    })), row);
  }
  // social.js openChat: one open chat
  function chat(g, ctx) {
    var row = ctx.input, st = cur = { g: g, list: ctx.list, row: row, inp: row && row.querySelector("#chat-inp"), to: 0, bar: null, alive: ctx.alive };
    if (!st.inp) return st;
    if (!g.dm && !g.ev) starts(row, st.inp);
    swipe(st); ["input", "change", "blur", "focus"].forEach(function (ev) { st.inp.addEventListener(ev, function () { left(st); }); });
    if (PN.draft) PN.draft(st.inp, "chat." + g.id);   // T4 forms: typed words wait when the chat closes (social.js forgets them after the send)
    new MutationObserver(function () {   // the old line can be drawn after its answer (the cached page first, older lines later)
      [].forEach.call(st.list.querySelectorAll(".cl-q.cl-gone"), function (b) { if (findLi(st.list, b.getAttribute("data-to"))) paintQuote(b, st.list); });
    }).observe(st.list, { childList: true });
    return st;
  }

  PN.chatline = { enc: enc, dec: dec, plain: plain, brief: brief, parts: parts, inApp: inApp, here: here, fill: fill, quote: quote, jump: jump, chat: chat, menu: menu, out: out, sent: function () { clear(cur); var st = cur; if (st && st.inp) setTimeout(function () { left(st); }, 90); } };
})();
