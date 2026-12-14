/* PintsNow — authearly (lane iosperf, 13 Dec 2026; logs2 item 5: the start on an iPhone is slow, pn_sync waits ~0.8 s that is
   not the database). window.AUTHEARLY.
   What: the Supabase client is made HERE, right after safety.js (its POST gate wraps createClient), not in app.js after all
   ~200 scripts. supabase-js restores the saved session at once (storage read, lock, "SIGNED_IN", refresh timer). That chain
   is a row of small async steps; when it starts in app.js each step waits behind the start-up work of ~80 modules.
   Measured (Playwright WebKit, iPhone 13 Pro Max, median of 5, tests/e2e/iosperf-measure.js): the account is ready
   sooner; with the in-tab lock below each auth step no longer waits for a free main thread (numbers: iosperf-DONE.md).
   Only the plain case: a saved session (olnu.auth with a refresh token) and NOTHING of the account-move flows
   (flyttkod export pending, a moved account, ?flytt= / #flytt= in the address, a #pn= or pn_ho handover). Those keep the old
   order in app-account.js flyttBoot (a move must never use or refresh a session it is about to hand away).
   app-account.js makeClient() takes this client (AUTHEARLY.take); a session that supabase-js dropped before makeClient listened
   (refresh refused → olnu.auth removed → SIGNED_OUT) is replayed there. */
(function () {
  "use strict";
  var W = window, made = null, why = "";
  // iosperf: an in-tab auth lock. supabase-js 2.45 (auth-js 2.65) takes the browser lock (navigator.locks) for EVERY getSession,
  // and every rpc() calls getSession. A lock grant is a task: at start it waits until the main thread is free (measured in
  // Chromium: 250-330 ms per grant while ~200 scripts and ~80 modules start). This lock is a promise chain (microtasks only).
  // It keeps the order of auth steps in this page; it does not order other tabs. Supabase dropped the browser lock itself in
  // auth-js 2.107 ("lockless coordination": a refresh race between tabs is solved by the auth server). acquireTimeout 0 =
  // "only if free" (the refresh tick) → busy = an error with isAcquireTimeout, like navigatorLock.
  var held = {}, tail = {};
  function lock(name, acquireTimeout, fn) {
    if (acquireTimeout === 0 && held[name]) { var e = new Error("lock busy: " + name); e.isAcquireTimeout = true; return Promise.reject(e); }
    held[name] = (held[name] || 0) + 1;
    var run = Promise.resolve(tail[name]).then(function () { return fn(); });
    var done = run.then(function () {}, function () {});
    tail[name] = done;
    done.then(function () { if (!--held[name]) { delete held[name]; if (tail[name] === done) delete tail[name]; } });
    return run;
  }
  // supabase-js takes window.fetch when the client is MADE. Made this early, it would miss fetch wrappers that load later (the
  // /test/ build adds a self-test panel that watches the calls: CI selftest E10). So: the window.fetch of the moment of each call.
  function fetchNow(input, init) { return W.fetch(input, init); }
  // THE client options: here and in app-account.js makeClient (tests/unit/authearly.test.mjs)
  function opts() { return { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "olnu.auth", lock: lock }, global: { fetch: fetchNow } }; }
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return "x"; } }   // no storage = not the plain case
  function plain() {
    var CFG = W.OLNU_CONFIG || {};
    if (!CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY) return "no_cfg";
    if (!W.supabase || typeof W.supabase.createClient !== "function") return "no_lib";
    var a = null; try { a = JSON.parse(ls("olnu.auth") || "null"); } catch (e) { a = null; }
    if (!a || typeof a !== "object" || !a.refresh_token) return "no_session";
    if (ls("olnu.flyttPending") || ls("olnu.moved")) return "move";
    if (/[?&#]flytt=/.test(String(location.search) + String(location.hash))) return "move";
    try { if (W.HANDOVER && W.HANDOVER.pending && W.HANDOVER.pending()) return "move"; } catch (e) { return "move"; }
    if (/(?:^|;\s*)pn_ho=/.test(String(document.cookie || "")) || /[#&]pn=/.test(String(location.hash))) return "move";
    return "";
  }
  try {
    why = plain();
    if (!why) {
      var CFG = W.OLNU_CONFIG;
      made = W.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, opts());
      // no onAuthStateChange here: each listener adds an INITIAL_SESSION step under the auth lock (measured: +200 ms to the
      // first poll in WebKit). makeClient sees a SIGNED_OUT that came before it from the removed olnu.auth instead.
    }
  } catch (e) { made = null; why = "error"; }
  W.AUTHEARLY = {
    opts: opts, lock: lock,
    // makeClient(): the early client (once) or null
    take: function () { var c = made; made = null; return c; },
    why: function () { return why; }   // "" = made early; else why not (tests)
  };
  if (W.PN) PN.mod("AUTHEARLY");
})();
