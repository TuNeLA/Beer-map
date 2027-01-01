/* PintsNow — SRCOUNT: where the opens come from (lane growth1, 15 Dec 2026; migration 0550 funnel_src).
   A link with ?src=<tag> (QR poster: qr-a5, shared group link: invite) is counted ONCE per tag per phone per day.
   Only [a-z0-9-]{1,24} is a tag; anything else is ignored. The server keeps day + step + count only (no id, no position).
   Works before an account exists (a QR scan opens the app with no account: app-poll.js lazy start): a direct fetch with the
   anon key, or with the stored session. Never makes an account, never blocks the start (it runs at idle time).
   On this phone: one small list "olnu.src" = { d: day, t: [tags counted that day] }. No id. A missing RPC (old server) is
   remembered for the day, so it is not asked again.
   After the read, ?src is taken out of the address (a reload or a home-screen copy does not count again).
   Public: PN.srcount = { tag(search), dayKey(ms), run() } (test seams; no new window global: quality rule). */
(function () {
  "use strict";
  var KEY = "olnu.src", RE = /^[a-z0-9-]{1,24}$/;
  var SEARCH0 = String(location.search || "");   // read at load, before any other file changes the address

  function tag(search) {
    try { var v = new URLSearchParams(search == null ? SEARCH0 : search).get("src"); return v != null && RE.test(v) ? v : ""; } catch (e) { return ""; }
  }
  // the counting day: local time minus 5 h (a night out is one day; the server uses pnlog_day, Stockholm minus 5 h)
  function dayKey(ms) {
    var d = new Date((ms == null ? Date.now() : ms) - 5 * 3600e3);
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  }
  function seen() {
    try { var o = JSON.parse(localStorage.getItem(KEY) || "null"); return o && o.d === dayKey() && Array.isArray(o.t) ? o.t : []; } catch (e) { return []; }
  }
  function mark(t) {
    try { var l = seen().filter(function (x) { return x !== t; }); l.push(t); localStorage.setItem(KEY, JSON.stringify({ d: dayKey(), t: l.slice(-8) })); } catch (e) {}
  }
  function token() {
    try {
      var a = JSON.parse(localStorage.getItem("olnu.auth") || "null"), s = a && (a.currentSession || a);
      if (!s || !s.access_token || (s.expires_at && s.expires_at * 1000 < Date.now() + 5000)) return null;
      return s.access_token;
    } catch (e) { return null; }
  }
  function strip() {
    try {
      var q = new URLSearchParams(location.search); if (!q.has("src")) return;
      q.delete("src"); var qs = q.toString();
      history.replaceState(history.state, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
    } catch (e) {}
  }
  var sent = null;
  function run() {
    var t = tag(); strip();
    if (!t || sent) return sent || Promise.resolve(false);
    var CFG = window.OLNU_CONFIG || {};
    if (!CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY || seen().indexOf(t) >= 0) return Promise.resolve(false);
    var url = String(CFG.SUPABASE_URL).replace(/\/+$/, "") + "/rest/v1/rpc/funnel_src";
    sent = fetch(url, { method: "POST", keepalive: true, credentials: "omit",
      headers: { "Content-Type": "application/json", apikey: CFG.SUPABASE_ANON_KEY, Authorization: "Bearer " + (token() || CFG.SUPABASE_ANON_KEY) },
      body: JSON.stringify({ p_src: t }) })
      .then(function (r) { if (r.ok || r.status === 404) mark(t); return r.ok; }, function () { return false; });   // 404 = old server
    return sent;
  }
  function later() {
    var go = function () { try { run(); } catch (e) {} };
    if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 4000 }); else setTimeout(go, 300);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", later); else later();

  if (window.PN) window.PN.srcount = { tag: tag, dayKey: dayKey, run: run };
})();
