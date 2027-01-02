/* PintsNow — PN.fill (lane offline, 1 Jan 2027): a list that did not load never says "empty", and no wait is without an end.
   Proven: 7 lists said "nothing here" when the answer had failed ("Du har inte blockerat någon."), 4 places said "Laddar…" for ever.
   1. PN.fill.bad("my_inbox", …)   the last answer of this call failed → that answer, else null. Ask it BEFORE the empty text.
      The network part (app-net.js rpc) tells it each answer (watch), so a module needs no memory of its own.
      PN.fill.empty(box, ["my_inbox"], o, make) = say() when one of these calls failed, else make() (the empty or the loading text).
   2. PN.fill.say(box, answer, { what, fn, t, s })   ONE look (ds.css .ds-estate): what happened in one line, what now, "Försök igen".
      fn = ask again. It is also called by itself when the net is back (pn:net from x8.js, "online").
   3. PN.fill(box, o)   the whole life of one list: old data at once · 0.3 s grey rows · 4 s "Det tar lite tid…" · 12 s words and a
      button (a late answer is still drawn) · two quiet tries, none on a busy server.
      o = { get: () => rpc(…), draw: (data, box), isEmpty: (data) => bool, none: { i, t, s, a, fn }, what: ["eventen", "the events"], rows }
   No joke, no code, no blame. Red is only for a thing that is lost: here it is a quiet card. */
(function () {
  "use strict";
  var W = window, D = document, PN = W.PN = W.PN || {};
  var ROWS_MS = 300, SLOW_MS = 4000, GIVE_MS = 12000, TRIES = [1200, 4000], QUIET = { slow: 2, off: 2, server: 1 }, seq = 0, open = [], last = {};

  function en() { return !!(W.I18N && W.I18N.lang === "en"); }
  function two(a) { return Array.isArray(a) ? a[en() ? 1 : 0] : a || ""; }
  function offline() { return W.X8 && W.X8.off ? W.X8.off() : W.navigator.onLine === false; }

  /* ---------- what went wrong ---------- */
  // "ok" | "off" (no signal) | "slow" (weak network) | "busy" (server overloaded) | "session" | "old" (this server does not have it)
  // | "gone" | "no" (not for you) | "limit" | "server" (our fault)
  function kind(r) {
    var e = r && r.error;
    if (!r) return "server";
    if (!e) return "ok";
    var m = String((e.code || "") + " " + (e.message || e.details || "")), st = +(r.status || e.status || 0);
    if (/PGRST202|could not find the function/i.test(m)) return "old";
    if (/\bbusy\b|PGRST003/.test(m) || st === 503 || st === 504) return "busy";   // before the network test: PGRST003 says "timed out" too
    if (/^(57014|55P03|53\d{3})$/.test(e.code || "") || /statement timeout|lock timeout/i.test(m)) return "busy";   // our database stopped the call (its limit is 8 s, the limit of the app 15 s): our fault, not the signal
    if (/timeout|timed out|failed to fetch|load failed|networkerror|network|abort|internet/i.test(m) || (!st && !e.code && offline())) return offline() ? "off" : "slow";
    if (/not_authenticated|no_session|\bjwt\b/i.test(m) || st === 401) return "session";
    if (/slow_down|too_many|limit/i.test(m) || st === 429) return "limit";
    if (/not_member|removed_member|not_allowed|42501|blocked/i.test(m) || st === 403) return "no";
    if (/_not_found|\bgone\b|expired/i.test(m) || st === 410) return "gone";
    return "server";
  }
  function watch(name, p) { p.then(function (r) { last[name] = r && r.error ? r : null; }, function (e) { last[name] = { error: e || { message: "error" } }; }); return p; }
  function bad() {
    for (var i = 0; i < arguments.length; i++) { var r = last[arguments[i]]; if (r && kind(r) !== "old") return r; }
    return null;
  }

  /* ---------- the words: what happened, then what we do or what you can do ---------- */
  var AGAIN = ["Försök igen", "Try again"];
  var T = {
    off: [["Inget nät", "No signal"], ["Vi hämtar {what} när du har nät igen.", "We get {what} when you are back online."], AGAIN, "signal"],
    slow: [["Dåligt nät", "Weak signal"], ["{What} kom inte fram.", "{What} did not get through."], AGAIN, "signal"],
    busy: [["Servern är seg just nu", "The server is slow right now"], ["Felet är hos oss. Försök igen om en minut.", "This is our fault. Try again in a minute."], AGAIN, "clock"],
    server: [["Kunde inte hämta {what}", "Could not get {what}"], ["Felet är hos oss, inte hos dig.", "This is our fault, not yours."], AGAIN, "warn"],
    session: [["Du är utloggad", "You are signed out"], ["Vi loggar in dig igen. Det tar några sekunder.", "We are signing you in again. It takes a few seconds."], AGAIN, "user"],
    gone: [["Det här finns inte längre", "This is gone"], ["Det är borttaget eller har gått ut.", "It was removed or it has ended."], null, "clock"],
    no: [["Det här är bara för gruppen", "This is only for the group"], ["Be någon i gruppen om en inbjudan.", "Ask someone in the group for an invite."], null, "lock"],
    limit: [["Vänta lite", "Wait a little"], ["Du har tryckt många gånger. Försök igen om en minut.", "That was many taps. Try again in a minute."], AGAIN, "clock"],
    wait: [["", ""], ["Det tar lite tid…", "This takes a moment…"], null, ""],
    waitOff: [["", ""], ["Inget nät just nu…", "No signal right now…"], null, ""]
  };
  function words(k, i, o) {
    var w = two((o && o.what) || ["listan", "the list"]), s = two((T[k] || T.server)[i]);
    return String(s || "").replace("{what}", w).replace("{What}", w.charAt(0).toUpperCase() + w.slice(1));
  }

  /* ---------- drawing ---------- */
  function mk(tag, cls, text) { var n = D.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function icon(name) { try { return name && W.PNI && W.PNI.has(name) ? W.PNI.svg(name) : ""; } catch (e) { return ""; } }
  function card(o, tag) {   // { i, t, s, a, ai, fn } = the ONE shape of every state
    var c = mk(tag || "div", "ds-estate pn-st"), svg = icon(o.i);
    if (svg) { var i = mk("span", "ds-estate-i"); i.setAttribute("aria-hidden", "true"); i.innerHTML = svg; c.appendChild(i); }
    if (o.t) c.appendChild(mk("b", "", o.t));
    if (o.s) c.appendChild(mk("p", "", o.s));
    if (o.a && o.fn) {
      var b = mk("button", "ds-estate-a pn-st-a"); b.type = "button"; b.innerHTML = icon(o.ai || ""); b.appendChild(mk("span", "", o.a));
      b.addEventListener("click", function () { b.disabled = true; setTimeout(function () { b.disabled = false; }, 4000); o.fn(b); });
      c.appendChild(b);
    }
    return c;
  }
  // one state by hand. k = an answer of rpc, or the name of a state. o.t / o.s = own words in place of the normal ones; o.small = one line + the button
  function put(box, k, o) {
    o = o || {}; if (k && typeof k === "object") k = kind(k);
    var again = T[k] && T[k][2] === null ? null : o.fn, tag = /^[UO]L$/.test(box.tagName) ? "li" : "div";
    var c = k === "none" ? card({ i: o.i, t: two(o.t), s: two(o.s), a: two(o.a), ai: o.ai, fn: o.fn }, tag)
      : card({ i: o.small ? "" : (T[k] || T.server)[3], t: two(o.t) || words(k, 0, o), s: o.small ? "" : o.s === "" ? "" : two(o.s) || words(k, 1, o), a: again ? words(k, 2, o) : "", ai: "refresh", fn: again }, tag);
    c.setAttribute("data-state", k); c.setAttribute("role", "status"); if (o.small) c.classList.add("pn-st-small");
    box.innerHTML = ""; box.appendChild(c);
    if (again && !o.life) { var w = { k: k, alive: function () { return c.isConnected !== false && c.parentNode === box; }, again: function () { w.stop(); again(); }, stop: function () { var i = open.indexOf(w); if (i >= 0) open.splice(i, 1); } }; open.push(w); }
    return c;
  }
  function empty(box, names, o, make) { var r = bad.apply(null, names); if (r) return put(box, r, o); var c = make(); if (c) box.appendChild(c); return c; }
  function rows(box, n) {
    box.innerHTML = "";
    var r = mk("div", "pn-st-rows"); r.setAttribute("aria-hidden", "true"); r.style.minHeight = (n * 64 - 12) + "px";
    box.appendChild(r);
  }

  /* ---------- the whole life of one list ---------- */
  function load(box, o) {
    var id = ++seq, n = 0, full = false, asked = 0, tm = [];
    box.__pnst = id;
    function mine() { return box.__pnst === id && box.isConnected !== false; }
    function later(f, ms) { tm.push(setTimeout(function () { if (mine()) f(); }, ms)); }
    function clear() { tm.forEach(clearTimeout); tm = []; }
    function fail(k) {
      clear(); box.removeAttribute("aria-busy"); life.k = k;
      if (k === "old") { stop(); box.innerHTML = ""; if (o.hide) o.hide(); return; }
      if (!full) put(box, k, { what: o.what, t: o.t, s: o.s, life: true, fn: byHand });
    }
    function done(call, r) {
      if (!mine() || call !== asked) return;
      var k = kind(r);
      if (k !== "ok") { if (n < (QUIET[k] || 0)) { later(go, TRIES[n++]); return; } fail(k); return; }
      clear(); n = 0; life.k = ""; full = true; box.removeAttribute("aria-busy"); box.innerHTML = "";
      if (o.isEmpty && o.isEmpty(r.data)) put(box, "none", o.none); else o.draw(r.data, box);
    }
    function go() {
      var call = ++asked; box.setAttribute("aria-busy", "true");
      Promise.resolve().then(o.get).then(function (r) { done(call, r); }, function (e) { done(call, { error: e || { message: "error" } }); });
    }
    function byHand() { n = TRIES.length - 1; start(); }   // after a tap: one more quiet try, then the words again
    function start() {
      clear(); life.k = "";
      if (!full) {
        later(function () { rows(box, o.rows || 3); }, ROWS_MS);
        later(function () { box.appendChild(mk("p", "pn-st-line", words(offline() ? "waitOff" : "wait", 1))); }, SLOW_MS);
        later(function () { fail(offline() ? "off" : "slow"); }, GIVE_MS);   // a late answer is still drawn (done() looks at `asked` only)
      }
      go();
    }
    function stop() { clear(); box.__pnst = 0; var i = open.indexOf(life); if (i >= 0) open.splice(i, 1); }
    var life = { k: "", alive: mine, again: function () { n = 0; start(); }, stop: stop };
    open.push(life); start();
    return life;
  }

  // the net is back: every list that shows a fault asks again by itself
  function wake() { open.slice().forEach(function (x) { if (!x.alive()) x.stop(); else if (/^(off|slow|busy|server|session)$/.test(x.k)) x.again(); }); }
  W.addEventListener("online", function () { setTimeout(wake, 1500); });
  D.addEventListener("pn:net", wake);

  load.say = put; load.empty = empty; load.kind = kind; load.bad = bad; load.watch = watch; load._T = T;
  PN.fill = W.PNFILL = load;
  if (PN.mod) PN.mod("PNFILL");
})();
