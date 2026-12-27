/* PintsNow — 📊 PNLOG: usage log + check-in validation (position) log. Migration 0330 (pnlog_ingest). Owner panel: stats-pnlog.js.
   One file for the live app (main) and big-update. Never blocks a tap: events go into an in-memory list (no storage on the
   phone except the two switches + "notice shown"), sent as ONE request per ~60 s (idle time) and at pagehide (fetch keepalive).
   Direct fetch to /rest/v1/rpc/pnlog_ingest with the stored session (not api.rpc: no WARM cache churn, never makes an account).
   A. USAGE (switch "Hjälp till att förbättra appen", default on): app open/hide, taps (stable key: data-* / id / class, never text),
      sheets (known title or emoji + structure, never names), RPC features + failures (function name + code), JS errors, perf
      (boot, load, fcp, lcp, cls, map ready, sheet open ms, long tasks, RPC p95). Errors (no position) are always sent.
   B. POSITION (switch "Spara position för bättre incheckning"): readings max 1/min while visible (only when location is
      already allowed: never a prompt), auto check-in decisions (AUTOCI.listen, big-update), check-ins/outs, beer posts.
      Not in ghost mode; inside the home zone only "home" (no coordinates). One short notice the first time.
   Server flag pn_log_flags.beta_logging: on (beta: A + B on by default) | optin (store: only errors unless the user says yes
   on one screen) | off (errors only) | none. Store builds (OLNU_STORE) act as optin.
   Public: window.PNLOG = { event(name, props), loc(kind, data), flush(), state(), settingsSheet, init, onAuthed, _cfg }.
   LX (2026-11-08): every event has a class (evCls()): err | KEEP (diagnostics: device, crash, network, speed) | USE (usage) |
   HEAVY (high-volume usage: taps, sub-views, map camera, auto check-in evaluations). Mode on = all; optin = err + KEEP, and
   USE + HEAVY only after "Ja"; lite = err + KEEP; off = err only; none = nothing. Server flag heavy = off drops HEAVY.
   js/pnlog-hooks.js (window.PNLOG_HOOKS) adds the outside hooks; it gets the app api from init(). */
(function () {
  "use strict";
  var CFG = window.OLNU_CONFIG || {};
  var K_EV = "olnu.logEv", K_LOC = "olnu.logLoc", K_NOTE = "olnu.logNote", K_CONS = "olnu.logCons", K_MODE = "olnu.logMode", K_HEAVY = "olnu.logHeavy";
  // perf (load REPORT fix 4): one send per 5 min (was 60 s); the same events, in bigger batches. Hide / pagehide still send.
  var FLUSH_MS = 300e3, MAX_BATCH = 600, MAX_Q = 1500, MAX_L = 60, FIX_MS = 55e3, OWN_FIX_MS = 60e3;
  var A = null, T0 = Date.now(), sess = rnd(), sq = 0, Q = [], L = [], dropped = 0, dead = false;
  var selfMs = 0, sent = 0, lastFlush = 0, flushing = false, lastDown = 0, lastFixAt = 0, lastFix = null, errSeen = {};
  var rpcAgg = {}, longN = 0, longMs = 0, cls = 0, lcp = 0, hiddenAt = 0, visStart = Date.now(), screen = "map", sheetAt = 0, mapAt = 0;
  var OPTS = { flushMs: FLUSH_MS }, lastSum = Date.now();
  var TITLES = /*PNLOG_TITLES*/["Byt namn", "Chefens val", "Din inloggning gick ut", "Ditt namn", "Ditt namn (anropssignal)", "Eventet", "Flytta konto", "God morgon!", "Grupper", "Gå med", "Ikväll?", "Kvällens uppdrag", "Lägg PintsNow på hemskärmen", "Mer på kartan", "Min karaktär", "Mina ställen", "PintsNow", "Profil", "Rapportera erbjudande", "Rapportera fel", "Rita krogrunda", "Skapa grupp", "Sluta dricka", "Topplista ikväll", "Gruppen", "Var dricker du? 🍺", "Vem går du ut med?", "Vilken grupp delar taxin?", "gruppen", "☀️ Uteväder", "⚔️ Duell · {0}", "⚔️ {0} utmanar er!", "✉️ Byt e-post", "✏️ Entré-info", "➕ Bjud in", "➕ Lägg till ställe här", "🚘 Hämta mig", "🌅 Kom alla hem?", "🌭 Nattmat öppet nu", "🌯 Kebabtoppen", "🌯 Öppet nu", "🍻 Skåltimmen", "🍾 Systemet", "🎁 Tillbakablick · …", "🎉 Förfest", "🎉 Skoj & överraskningar", "🎖️ Hur får jag poäng?", "🎖️ Medaljceremonin", "🎖️ Min uniform", "🎖️ Uniform", "🎖️ …", "🎞️ Engångskameran", "🎲 Vem fixar nästa?", "🎵 Spotify Jam – du är DJ:n", "🏠 Följ mig hem", "🏠 Hemma-område", "👑 Roller", "👥 Vänner & 🧭 Hitta", "💰 Rapportera pris", "📊 Din kväll", "📊 Min kväll", "📋 Lägesrapport", "📍 Din hemstad", "📍 Kom hit!", "📍 Ställen nära dig", "📣 Tipsa gruppen", "📥 Jag har en kod till ny telefon", "📨 Bjud in", "📨 Bjud in fler", "📨 Inbjudan", "📨 Skapa event här", "📰 Kvällens tidning", "📱 Mitt Swish-nummer", "📲 Bjud in vänner", "📸 Engångskamera", "📸 Vem fotar ikväll?", "🔐 Spara kontot", "🔑 Logga in", "🔒 Integritet", "🔔 Vet när gruppen drar ut", "🔥 Helgstreak", "🕐 När stänger de ikväll?", "🗂️ Tidigare event", "🗑️ Radera mitt konto", "🗺️ …", "🚑 Kompisvakt", "🚕 Dela taxin", "🚕 Ta dig hem", "🚕 Ta dig hem", "🚪 Logga ut", "🛂 Ölpasset", "🟢 Ute nu i ", "🤕 Dagen efter", "🤝 Bli vänner?", "🥃 Sidospår", "🧢 Kapsylsamlingen", "🧭 Hitta ", "🧭 Hitta kompis", "🧭 Vem vill du hitta?", "🪖 Samla gruppen", "Hjälp till?"]/*END*/;   // known sheet titles (exact) and title prefixes ("…" at the end), made by the patch script

  function rnd() { var s = ""; for (var i = 0; i < 10; i++) s += "abcdefghijkmnpqrstuvwxyz23456789".charAt(Math.floor(Math.random() * 32)); return s; }
  var LSC = {};   // LX: our switches are read for every event → a memory copy (no storage read in the tap path)
  function own(k) { return k.indexOf("olnu.log") === 0; }
  function ls(k) {
    if (own(k) && Object.prototype.hasOwnProperty.call(LSC, k)) return LSC[k];
    var v = null; try { v = localStorage.getItem(k); } catch (e) {}
    if (own(k)) LSC[k] = v;
    return v;
  }
  function lsSet(k, v) {
    v = v == null ? null : String(v);
    if (own(k) && Object.prototype.hasOwnProperty.call(LSC, k) && LSC[k] === v) return;   // no write when nothing changed
    LSC[k] = v;
    try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {}
  }
  window.addEventListener("storage", function (e) { if (e.key == null) LSC = {}; else if (own(e.key)) delete LSC[e.key]; });
  function pnow() { return window.performance && performance.now ? performance.now() : Date.now(); }
  function store() {   // config.js sets OLNU_STORE (big-update); the live app (main) may not have it yet: same test as safety.js
    if (window.OLNU_STORE != null) return !!window.OLNU_STORE;
    try { return !!window.Capacitor || /[?&]app=(android|ios)\b/.test(location.search) || /^android-app:\/\/se\.(tunela\.(pintsnow|olnu)|olnu\.app)(\/|$)/.test(document.referrer || "") || ls("olnu.store") === "1"; } catch (e) { return false; }
  }
  // consent lane (13 Nov; ePrivacy art. 5(3) / LEK 9 kap. 28 §): the REAL app (store build + the public site) reads and sends
  // no diagnostics before "Ja". Beta / test builds (PN_BETA, #olnu-beta badge) and a local dev server keep the beta mode "on".
  function devHost() { try { return /^(localhost|127(\.\d+){3}|\[::1\]|0\.0\.0\.0)$/.test(location.hostname); } catch (e) { return false; } }
  function real() { return store() || !isBeta() && !devHost(); }
  function mode() {   // effective server mode for this phone
    var m = ls(K_MODE) || "on";
    if (m === "on" && real()) m = "optin";
    return m;
  }
  var betaC = null;
  function isBeta() { if (betaC === null || betaC === false && document.readyState === "loading") { try { betaC = !!(window.PN_BETA || document.getElementById("olnu-beta")); } catch (e) { betaC = false; } } return betaC; }
  function cons() { return ls(K_CONS) === "1" || isBeta(); }
  function fullOn() {   // usage events
    var m = mode(); if (m !== "on" && m !== "optin") return false;
    if (ls(K_EV) === "0") return false;
    return m === "on" || cons();
  }
  function locOn() {
    var m = mode(); if (m !== "on" && m !== "optin") return false;
    if (ls(K_LOC) === "0") return false;
    if (!locAllowed()) return false;
    return m === "on" || cons();
  }
  function locAllowed() {   // LX: the user said yes to location in the app and the browser still allows it
    var ok = false; try { ok = localStorage.getItem("olnu.locOk") === "1"; } catch (e) {}
    if (!ok) return false;
    return permOk || permState === "na";
  }
  function errOn() { return mode() !== "none"; }
  function keepOn() { var m = mode(); return m === "on" || (m === "optin" || m === "lite") && cons() && ls(K_EV) !== "0"; }   // diagnostics: beta always; the real app only after "Ja" (consent lane)
  function heavyOn() { return fullOn() && ls(K_HEAVY) !== "0"; }
  // P-18 (polish sweep 24 Nov, owner default): "Hjälp till att förbättra appen" is OFF for a NEW install also in the beta
  // (mode "on"): opt-in. New = privstart.js says "new" (no app state before it ran). Existing users keep their choice.
  // The real app (mode "optin") already asks first. A yes is stored as "1" (not removed), so this default runs only once.
  (function () { try { if (mode() === "on" && window.PN && PN.privStart && PN.privStart.isNew() && ls(K_EV) == null) lsSet(K_EV, "0"); } catch (e) {} })();
  // LX classes. KEEP = crash / error context / device / network / speed (no usage, no position). HEAVY = high volume usage.
  var KEEP_RE = /^(crash\.|dev$|dev\.|net\.|sw\.|perf\.(boot|load|fcp|lcp|cls|long|map|rpc|self|inp|ft|mem)$)/;
  var HEAVY_RE = /^(tap$|tap\.|sheet\.view$|map\.cam$|perf\.sheet$|set\.ls$|ac\.eval$)/;
  function evCls(n) { return n.indexOf("err.") === 0 ? "err" : KEEP_RE.test(n) ? "keep" : HEAVY_RE.test(n) ? "heavy" : "use"; }
  function allowed(c) { return c === "err" ? errOn() : c === "keep" ? keepOn() : c === "heavy" ? heavyOn() : fullOn(); }
  var crumbs = [];   // the last 10 actions (screen:key) → bc on errors (only when usage logging is on)
  function crumb(x) { crumbs.push([x, pnow()]); if (crumbs.length > 10) crumbs.shift(); }
  function crumbStr() {   // oldest → newest, "screen:key~seconds before the error"
    var s = "", now = pnow();
    for (var i = crumbs.length - 1; i >= 0; i--) { var n = crumbs[i][0] + "~" + Math.min(999, Math.round((now - crumbs[i][1]) / 1000)) + (s ? ">" + s : ""); if (n.length > 140) break; s = n; }
    return s;
  }
  function H(fn) { try { var h = window.PNLOG_HOOKS; return h && h[fn] ? h[fn].apply(null, [].slice.call(arguments, 1)) : null; } catch (e) { return null; } }
  function ch() {
    if (store()) return "store";
    try { if (window.PN_BETA || document.getElementById("olnu-beta")) return "beta"; } catch (e) {}
    return "stable";
  }
  // I-129: ver = the build stamp (sw.js VERSION, written by scripts/stamp.mjs at deploy). The page reads it from the name of the
  // service-worker cache it came from (cache name = VERSION). An update that waits = two version caches: the one whose index.html
  // names every ?v= tag of this page is ours. No cache yet (first visit, dev server "dev"): the old app.js hash / PN_BETA.
  var RE_BUILD = /^olnu-(?:[a-z]-)?[0-9a-f]{10}(?:-[a-z]+)?$/, BUILD = "";
  function pageTags() {
    var out = [];
    try { [].forEach.call(document.querySelectorAll('script[src*="?v="], link[href*="?v="]'), function (el) { var m = (el.getAttribute("src") || el.getAttribute("href") || "").match(/[?&]v=([0-9a-f]{10})\b/); if (m && out.indexOf(m[1]) < 0) out.push(m[1]); }); } catch (e) {}
    return out;
  }
  function findBuild() {
    try {
      if (!window.caches || !caches.keys) return Promise.resolve("");
      return caches.keys().then(function (ks) {
        var c = ks.filter(function (k) { return RE_BUILD.test(k); });
        if (c.length < 2) return c[0] || "";
        var mine = pageTags();
        if (!mine.length) return "";   // cannot tell which one: keep the old value
        return Promise.all(c.map(function (k) {
          return caches.open(k).then(function (cc) { return cc.match("./index.html"); }).then(function (r) { return r ? r.text() : ""; })
            .then(function (t) { return mine.every(function (v) { return t.indexOf("v=" + v) >= 0; }) ? k : ""; }, function () { return ""; });
        })).then(function (hits) { hits = hits.filter(Boolean); return hits.length === 1 ? hits[0] : ""; });
      }).then(function (k) { if (k) BUILD = k; return BUILD; }, function () { return ""; });
    } catch (e) { return Promise.resolve(""); }
  }
  // telem3 (logs2 gap 8): the git commit of this build. The deploy (scripts/build-site.mjs) writes ./build.json { commit } next to
  // index.html. ver = "<sha7>/<stamp hash>" (pnlog_ingest keeps 24 chars). No build.json (dev server, beta copy): as before.
  var SHA = "";
  function findSha() {
    try {
      if (!window.fetch || devHost()) return Promise.resolve("");
      return fetch("./build.json", { credentials: "omit", cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { var c = j && String(j.commit || ""); if (/^[0-9a-f]{7,40}$/.test(c)) SHA = c.slice(0, 7); return SHA; }, function () { return ""; });
    } catch (e) { return Promise.resolve(""); }
  }
  var buildDone = false, buildP = Promise.race([Promise.all([findBuild(), findSha()]), new Promise(function (r) { setTimeout(r, 1500); })]).then(function () { buildDone = true; }, function () { buildDone = true; });
  function verOf(build, sha) {   // "olnu-x-1234567890-store" + "21a058f" → "21a058f/1234567890"
    var h = (String(build).match(/[0-9a-f]{10}/) || [])[0];
    return sha && h ? sha + "/" + h : sha && !build ? sha : build;
  }
  function ver() {
    if (BUILD || SHA) return verOf(BUILD, SHA);
    try { var s =([].slice.call(document.querySelectorAll('script[src*="app.bundle"]')).pop() || document.querySelector('script[src*="app.js"]')); /* left-T25 */ var v = s && (s.getAttribute("src").match(/v=([\w]+)/) || [])[1]; return (window.PN_BETA ? String(window.PN_BETA).slice(0, 8) : v) || "?"; } catch (e) { return "?"; }
  }

  /* ---------- privacy guard: no text, no ids, no e-mail, no positions in usage props ---------- */
  var BLOCK = { lat: 1, lng: 1, lon: 1, name: 1, text: 1, msg: 1, body: 1, email: 1, phone: 1, code: 1, title: 1, q: 1, uid: 1, user: 1 };
  function scrub(s, max) {
    return String(s == null ? "" : s).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "#")
      .replace(/\S+@\S+/g, "#").replace(/@/g, " ").replace(/\d{4,}/g, "#").replace(/\s+/g, " ").trim().slice(0, max || 60);
  }
  function clean(p) {
    var o = {}, n = 0;
    if (!p || typeof p !== "object") return o;
    Object.keys(p).forEach(function (k) {
      if (n >= 12 || BLOCK[k] || !/^[a-z][a-z0-9_]{0,15}$/.test(k)) return;
      var v = p[k];
      if (typeof v === "number") { if (isFinite(v)) { o[k] = Math.round(v * 100) / 100; n++; } }
      else if (typeof v === "boolean") { o[k] = v; n++; }
      else if (typeof v === "string") { o[k] = k === "c" && /^[A-Z0-9_]{1,10}$/i.test(v) ? v : scrub(v, k === "m" || k === "bc" ? 140 : 64); n++; }   // c = error code (42883, PGRST202): keep digits
    });
    return o;
  }

  /* ---------- queue ---------- */
  // consent lane: diagnostics before an answer wait in memory (HOLD, max 200, never stored, never sent); "Ja" sends them,
  // "Nej" / closing the ask / the switch off drops them. Errors are always sent, but without device fields (FP) until "Ja".
  var HOLD = [], FP = { os: 1, osv: 1, br: 1, brv: 1, mob: 1, mdl: 1, mem: 1, cpu: 1, scw: 1, sch: 1, dpr: 1, w: 1, h: 1, ct: 1, rtt: 1, dl: 1, sd: 1, tz: 1, tch: 1 };
  function waitCons() { var m = mode(); return (m === "optin" || m === "lite") && ls(K_CONS) == null && ls(K_EV) !== "0"; }
  function consChanged() {
    var h = HOLD; HOLD = [];
    Q = (keepOn() ? Q.concat(h) : Q).filter(function (e) { var c = evCls(e.n); return c === "err" || allowed(c); }).slice(-MAX_Q);
  }
  function push(name, p, force) {
    if (dead) return;
    var c = evCls(name);
    if (!allowed(c) && !force) {
      // telem3 (logs2 item 2): the onboarding steps (ob.*) of the real app wait for the answer too: "Ja" sends them, "Nej" drops them
      if ((c === "keep" || /^ob\./.test(name)) && waitCons()) { HOLD.push({ at: Date.now(), n: name, p: clean(p) }); if (HOLD.length > 200) HOLD.shift(); }
      return;
    }
    var t = pnow(), cp = clean(p);
    if (c === "err" && !keepOn()) Object.keys(cp).forEach(function (k) { if (FP[k]) delete cp[k]; });
    Q.push({ at: Date.now(), n: name, p: cp });
    if (Q.length > MAX_Q) {   // memory cap: drop the oldest taps first, then the oldest of anything
      var i = 0; while (i < Q.length && evCls(Q[i].n) !== "heavy") i++;
      Q.splice(i < Q.length ? i : 0, 1); dropped++;
    }
    if (Q.length >= MAX_BATCH) soon();
    selfMs += pnow() - t;
  }
  function event(name, props) {   // public, generic (other modules: PNLOG.event("pf.start", {…}))
    try { if (/^[a-z][a-z0-9_.:-]{0,39}$/.test(String(name))) push(String(name), props); } catch (e) {}
  }
  function locRow(kind, x) {
    if (dead || !locOn()) return;
    var t = pnow();
    var r = { at: Date.now(), k: kind };
    if (x) {
      if (isFinite(x.la) && isFinite(x.ln)) { r.la = Math.round(x.la * 1e6) / 1e6; r.ln = Math.round(x.ln * 1e6) / 1e6; }
      if (isFinite(x.a)) r.a = Math.round(x.a);
      if (x.b != null) r.b = String(x.b).slice(0, 64);
      if (x.d && typeof x.d === "object") r.d = x.d;
    }
    var c = myCi(); if (c) r.ci = c;
    L.push(r);
    if (L.length > 240) L.splice(0, L.length - 240);
    if (L.length >= MAX_L) soon();
    selfMs += pnow() - t;
    noticeOnce();
  }
  function myCi() { try { var c = A && A.myCheckin ? A.myCheckin() : null; return c ? String(c.id) : null; } catch (e) { return null; } }

  /* ---------- sending ---------- */
  function hasAcct() {   // telem3: an account on this phone at all (also when its token has expired: a returning person)
    try { var a = JSON.parse(localStorage.getItem("olnu.auth") || "null"), s = a && (a.currentSession || a); return !!(s && (s.access_token || s.refresh_token)); } catch (e) { return false; }
  }
  function token() {
    try {
      var a = JSON.parse(localStorage.getItem("olnu.auth") || "null"), s = a && (a.currentSession || a);
      if (!s || !s.access_token) return null;
      if (s.expires_at && s.expires_at * 1000 < Date.now() + 5000) return null;
      return s.access_token;
    } catch (e) { return null; }
  }
  var soonT = 0;
  function soon() {
    if (soonT) return;
    soonT = setTimeout(function () { soonT = 0; idle(function () { flush(false); }); }, 50);
  }
  function idle(fn) {
    if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 5000 }); else setTimeout(fn, 200);
  }
  function rpcSummary() {   // RPC timings since the last batch → perf.rpc events (max 15 functions)
    Object.keys(rpcAgg).sort(function (a, b) { return rpcAgg[b].n - rpcAgg[a].n; }).slice(0, 15).forEach(function (fn) {
      var x = rpcAgg[fn], s = x.ms.sort(function (a, b) { return a - b; });
      push("perf.rpc", { fn: fn, n: x.n, v: s[Math.min(s.length - 1, Math.floor(s.length * 0.95))], e: x.e });
    });
    rpcAgg = {};
  }
  function build(max) {
    var base = Date.now();
    var evs = Q.splice(0, max || MAX_BATCH), locs = L.splice(0, MAX_L);
    var t0 = Math.min.apply(null, [base].concat(evs.map(function (e) { return e.at; }), locs.map(function (l) { return l.at; })));
    var b = { v: 1, t0: t0, ver: ver(), ch: ch(), sess: sess, sq: ++sq, cons: cons(),
      ev: evs.map(function (e) { return { t: e.at - t0, n: e.n, p: e.p }; }),
      loc: locs.map(function (l) { var o = { t: l.at - t0, k: l.k }; ["la", "ln", "a", "b", "ci", "d"].forEach(function (k) { if (l[k] != null) o[k] = l[k]; }); return o; }) };
    if (dropped) { b.ev.push({ t: base - t0, n: "log.drop", p: { v: dropped } }); dropped = 0; }
    return { b: b, evs: evs, locs: locs };
  }
  function flush(beacon) {
    if (dead || flushing && !beacon) return Promise.resolve(false);
    if (!beacon && !buildDone) return buildP.then(function () { return flush(false); });   // I-129: the first batch waits for the build stamp (max 1.5 s)
    var t = pnow();
    if (!beacon && Date.now() - lastSum > 600e3) { rpcSummary(); H("summary", false); lastSum = Date.now(); }   // RPC timings + hook summaries: every 10 min + at hide
    if (!Q.length && !L.length) return Promise.resolve(false);
    var tok = token();
    if (!tok || !CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY) return Promise.resolve(false);   // no account yet: keep the events (capped)
    var x = build(), body = JSON.stringify({ p: x.b });
    while (body.length > 60000 && x.b.ev.length > 20) {   // keepalive limit 64 KB: send fewer, keep the rest
      var back = x.evs.splice(Math.floor(x.evs.length / 2)); Q = back.concat(Q);
      x.b.ev = x.b.ev.slice(0, x.evs.length); body = JSON.stringify({ p: x.b });
    }
    lastFlush = Date.now(); sent++;
    var url = CFG.SUPABASE_URL + "/rest/v1/rpc/pnlog_ingest";
    var opt = { method: "POST", keepalive: true, credentials: "omit",
      headers: { "Content-Type": "application/json", apikey: CFG.SUPABASE_ANON_KEY, Authorization: "Bearer " + tok }, body: body };
    selfMs += pnow() - t;
    if (beacon) { try { fetch(url, opt).catch(function () {}); } catch (e) {} return Promise.resolve(true); }
    flushing = true;
    return fetch(url, opt).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      flushing = false;
      if (d && d.mode) { lsSet(K_MODE, d.mode); if (d.mode === "none") { dead = true; Q = []; L = []; } }
      if (d && d.heavy != null) lsSet(K_HEAVY, d.heavy === false || d.heavy === "off" ? "0" : null);
      if (d && d.ok === false && d.reason === "too_soon") { Q = x.evs.concat(Q).slice(-MAX_Q); L = x.locs.concat(L).slice(-240); }
      return !!d;
    }, function () { flushing = false; Q = x.evs.concat(Q).slice(-MAX_Q); L = x.locs.concat(L).slice(-240); return false; });
  }
  setInterval(function () {
    var busy = false; try { busy = !!(window.X8 && window.X8.busy && window.X8.busy()); } catch (e) {}   // perf: server overloaded → wait
    if (!document.hidden && !busy) idle(function () { flush(false); });
  }, OPTS.flushMs);
  function bye() {
    if (hiddenAt) return;
    hiddenAt = Date.now();
    push("app.hide", { sec: Math.round((hiddenAt - visStart) / 1000) });
    if (cls) push("perf.cls", { v: Math.round(cls * 1000) / 1000 });
    if (lcp) { push("perf.lcp", { v: Math.round(lcp) }); lcp = 0; }
    if (longN) { push("perf.long", { v: Math.round(longMs), n: longN }); longN = 0; longMs = 0; }
    H("summary", true);
    push("perf.self", { v: Math.round(selfMs * 10) / 10, pct: Math.round(selfMs / Math.max(1000, pnow()) * 1e4) / 100 });
    rpcSummary();
    flush(true);
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) bye();
    else if (hiddenAt) { push("app.show", { away: Math.round((Date.now() - hiddenAt) / 1000) }); hiddenAt = 0; visStart = Date.now(); }
  });
  window.addEventListener("pagehide", bye);

  /* ---------- taps ---------- */
  var GENERIC = /^(btn|btn-[\w-]+|active|on|off|open|sel|selected|row|small|big|pn-swb|ds-item|pi-lead|muted|switch|chip|hidden|is-[\w-]+|has-[\w-]+)$/;
  function safeKey(v) { return scrub(v, 40).replace(/[^\w.:#\-]/g, "").slice(0, 40); }
  function keyOf(el) {
    for (var i = 0, n = el; n && n !== document.body && i < 6; i++, n = n.parentElement) {
      var a = n.getAttribute && (n.getAttribute("data-pn") || n.getAttribute("data-act") || n.getAttribute("data-hx") || n.getAttribute("data-tab") || n.getAttribute("data-k"));
      if (a) return safeKey(a);
      if (n.id && !/^(sheet-body|sheet|map|app)$/.test(n.id)) return safeKey(n.id);
      var c = n.classList ? [].filter.call(n.classList, function (x) { return !GENERIC.test(x) && /^[a-z][a-z0-9_-]{1,30}$/i.test(x); })[0] : null;
      if (c) return safeKey(c);
      var di = n.getAttribute && n.getAttribute("data-id");
      if (di) return "id:" + safeKey(di);
    }
    return el.tagName ? el.tagName.toLowerCase() : "?";
  }
  document.addEventListener("pointerdown", function () { lastDown = pnow(); }, { capture: true, passive: true });
  // telem3 (logs2 item 9): a click made by code is not a tap (the iPhone haptic helper fx.js iosTick clicks a hidden
  // label + switch: 30 % of all taps were "label" / "input"). The ÖL! / ANNAT switch overlay (input[data-haptic]) = its button.
  var TAP_SEL = "button, a, [role=button], [role=switch], [role=tab], .pill, input, select, label, [data-pn], [data-act], [data-hx]";
  function tapEl(e) {
    if (!e || !e.isTrusted || !e.target || !e.target.closest) return null;
    var el = e.target.closest(TAP_SEL);
    if (el && el.hasAttribute("data-haptic")) el = el.parentElement && el.parentElement.closest(TAP_SEL);
    if (el && /^(INPUT|LABEL)$/.test(el.tagName) && el.closest("[aria-hidden=true]")) return null;   // a hidden helper, never a person
    return el;
  }
  document.addEventListener("click", function (e) {
    if (!fullOn()) return;
    var t = pnow();
    try {
      var el = tapEl(e);
      if (el) { var tk = keyOf(el); push("tap", { s: screen, k: tk }); crumb(screen + ":" + tk); }
    } catch (x) {}
    selfMs += pnow() - t;
  }, { capture: true, passive: true });

  /* ---------- sheets (screens) ---------- */
  var EMO = null; try { EMO = new RegExp("^(\\p{Extended_Pictographic}|\\p{Emoji_Presentation})\\uFE0F?", "u"); } catch (e) {}
  function knownTitle(t) {
    for (var i = 0; i < TITLES.length; i++) {
      var w = TITLES[i];
      if (w.slice(-1) === "…") { var pre = w.slice(0, -1); if (pre.length >= 2 && t.indexOf(pre) === 0) return w; }
      else if (t === w) return w;
    }
    return "";
  }
  function titleKey(t) {
    t = String(t || "").replace(/\s+/g, " ").trim();
    if (!t) return "?";
    var k = knownTitle(t); if (k) return k;
    var em = EMO ? t.match(EMO) : null;
    return (em ? em[0] : "") + "…";
  }
  // telem3 (logs2 gap 6): half of the sheet opens had no known title ("…": English, dialect, new sheets, a name in the title).
  // A stable key: "#" + the first own class in the BUILT body (document order, max 60 elements; never the skeleton, never
  // a design-system class). The same sheet = the same key in every language. Never text.
  var DSCLS = /^(ds|pn|pnds|wm|sm|ic|pni|mn-vis|btn|row|sheet)(-|$)/;
  function sheetKey() {
    var b = document.getElementById("sheet-body"); if (!b) return "";
    var all = b.getElementsByTagName("*");
    for (var i = 0; i < all.length && i < 60; i++) {
      var c = all[i].classList; if (!c) continue;
      for (var j = 0; j < c.length; j++) { var x = c[j]; if (!GENERIC.test(x) && !DSCLS.test(x) && /^[a-z][a-z0-9_-]{1,30}$/i.test(x)) return safeKey(x); }
    }
    return "";
  }
  function bodyBuilt() { var b = document.getElementById("sheet-body"); return !!(b && b.firstElementChild && !b.querySelector(":scope > .wm-shell")); }
  function bodyKey() {
    var b = document.getElementById("sheet-body"); if (!b) return "";
    for (var c = b.firstElementChild, i = 0; c && i < 4; c = c.nextElementSibling, i++) {
      var k = c.classList ? [].filter.call(c.classList, function (x) { return !GENERIC.test(x) && /^[a-z][a-z0-9_-]{1,30}$/i.test(x); })[0] : null;
      if (k) return safeKey(k);
    }
    return "";
  }
  function watchSheet() {
    var sh = document.getElementById("sheet"), ti = document.getElementById("sheet-title");
    if (!sh || sh._pnlog) return; sh._pnlog = 1;
    var open = false, cur = "", scrAt = Date.now(), openSeq = 0, raw = "";   // raw = the title key at open (cur may become "#" + sk)
    var closeP = function (s) {
      var p = { s: s, sec: Math.round((Date.now() - sheetAt) / 1000) }, x = H("closeInfo", Date.now() - sheetAt);
      if (x) for (var k in x) p[k] = x[k];
      return p;
    };
    var check = function () {
      var isOpen = !sh.hidden;
      var key = isOpen ? titleKey(ti && ti.textContent) : "";
      if (isOpen && (!open || key !== raw)) {
        if (open) push("sheet.close", closeP(cur));
        var fr = screen, dw = Math.round((Date.now() - scrAt) / 1000);
        open = true; cur = raw = key; sheetAt = Date.now(); screen = key; scrAt = Date.now();
        var ms = lastDown && pnow() - lastDown < 3000 ? Math.round(pnow() - lastDown) : null, seq = ++openSeq, tt = String(ti && ti.textContent || "").replace(/\s+/g, " ").trim();
        var send = function () {   // telem3: after the build (a skeleton first = up to 400 ms later), with the stable key sk
          var sk = seq === openSeq ? sheetKey() : "", unk = !knownTitle(tt);
          if (unk && sk && open && cur === key) { cur = key = "#" + sk; screen = key; }
          crumb(">" + key);
          var bk = bodyKey(), p = { s: key, fr: fr, dw: dw }; if (bk) p.k = bk; if (sk) p.sk = sk; if (ms != null) { p.ms = ms; }
          push("sheet.open", p);
          H("onSheet", true, key);
          if (ms != null) push("perf.sheet", { s: key, v: ms });
        };
        if (bodyBuilt()) send(); else { var tries = 0, wt = setInterval(function () { if (bodyBuilt() || ++tries >= 8 || seq !== openSeq) { clearInterval(wt); send(); } }, 50); }
        if (/Integritet/.test(ti && ti.textContent || "")) setTimeout(privBlock, 0);
      } else if (!isOpen && open) {
        push("sheet.close", closeP(cur));
        open = false; cur = raw = ""; screen = "map"; scrAt = Date.now();
        H("onSheet", false, "");
      }
    };
    new MutationObserver(check).observe(sh, { attributes: true, attributeFilter: ["hidden"] });
    if (ti) new MutationObserver(check).observe(ti, { childList: true, characterData: true, subtree: true });
  }

  // 🔒 Integritet sheet (v14.js): one more block, the same words as integritet.html
  // P-13/P-18 (fixE): standard Swedish (no dialect in privacy texts), an English twin, and the switch state as it is now
  function privText() {
    var m = mode(), L = I18N.L;
    if (m === "none") return null;
    if (m === "off") return [L("Felrapporter (fel i appen, appversion, ingen position) sparas i 30 dagar för att hitta buggar.", "Error reports (app errors, app version, no position) are kept for 30 days to find bugs.")];
    var tech = L("Felrapporter och teknisk data: fel i appen, appversion, system och webbläsare, nät (fel, typ, hastighet) och hur snabb appen är. Ingen position, inga texter, inga namn.",
      "Error reports and technical data: app errors, app version, system and browser, network (errors, type, speed) and how fast the app is. No position, no texts, no names.");
    if (m === "lite") return [tech + L(" Sparas i 30 dagar för att hitta buggar.", " Kept for 30 days to find bugs.")];
    var yes = L("Bara om du har sagt ja: ", "Only if you said yes: "), on = L("På nu (stäng av i Inställningar): ", "On now (turn it off in Settings): ");
    var low = function (x) { return x.charAt(0).toLowerCase() + x.slice(1); };
    return [(fullOn() ? on : yes) + L("vad du trycker på, vilka menyer och flikar du öppnar och hur länge, hur du använder kartan (zoom, och vilket område du tittar på – avrundat till ca 1 km, aldrig nära hemmet), vilka funktioner och spel du använder, notiser, installation, telefonmodell, minne, skärm och batteri. Inga texter, inga namn.",
      "what you tap, which menus and tabs you open and for how long, how you use the map (zoom, and which area you look at – rounded to about 1 km, never near home), which features and games you use, notifications, install, phone model, memory, screen and battery. No texts, no names."),
      (locOn() ? on : yes) + L("din position max 1 gång/min när appen är öppen, och dina in- och utcheckningar – för att göra automatisk incheckning bättre. Inte i spökläge, inte i hemma-området.",
      "your position at most once a minute while the app is open, and your check-ins and check-outs – to make automatic check-in better. Not in ghost mode, not in your home area."),
      m === "on" ? L("Alltid (också om du stänger av): ", "Always (also when you turn it off): ") + low(tech) + L(" Vid ett fel skickas dina senaste knapptryck med, bara om användning är på.", " With an error, your last taps are sent too, only if usage is on.")
        : yes + low(tech) + L(" Alltid: felrapporter (fel i appen, appversion) – utan position och utan uppgifter om telefonen.", " Always: error reports (app errors, app version) – no position and no phone details."),
      L("Sparas i 30 dagar, sen tas det bort. Bara vi (PintsNow) ser det. Inga andra företag.", "Kept for 30 days, then removed. Only we (PintsNow) see it. No other companies."),
      L("Stäng av i Inställningar → Integritet & synlighet. Stänger du av positionen tar vi bort det sparade.", "Turn it off in Settings → Privacy & visibility. When you turn off the position, we remove what is kept.")];
  }
  function privBlock(into) {
    var b = into && into.nodeType ? into : document.getElementById("sheet-body"); if (!b || b.querySelector(".pnlog-priv") || !A || !A.el) return;
    var items = privText(); if (!items) return;
    var box = A.el("div", { class: "pnlog-priv" }, [A.el("h3", { text: "📊 Användning och position" }),
      A.el("ul", { class: "priv-list" }, items.map(function (x) { return A.el("li", { text: x }); }))]);
    var anchor = [].filter.call(b.querySelectorAll("h3"), function (h) { return /Det gör vi|Radera/.test(h.textContent); })[0];
    if (anchor) b.insertBefore(box, anchor); else b.appendChild(box);
  }

  /* ---------- errors ---------- */
  function errOnce(name, p) {
    var k = name + (p.m || "") + (p.f || "") + "|" + (p.fn || "") + "|" + (p.c || "");   // telem3: err.rpc has no m / f: 3 per function + code (was 3 err.rpc per page life in all)
    errSeen[k] = (errSeen[k] || 0) + 1;
    if (errSeen[k] <= 3) {
      p.s = screen; p.age = Math.round(pnow() / 1000);
      if (fullOn() && crumbs.length) p.bc = crumbStr();
      push(name, p); H("onErr", name);
    }
  }
  // telem3 (logs2 gap 7): "Script error." had no file and no line. Now: the file name + line + col when the browser gives
  // them, the host when the file is from another site (no path, no query), else the first frame of the stack; xo = a muted
  // cross-origin error (the browser hides everything; every external script has crossorigin="anonymous": unit test).
  function errWhere(e) {
    var u = String(e.filename || ""), p = {};
    if (!u && e.error && e.error.stack) { var m = String(e.error.stack).match(/(https?:\/\/[^\s)]+?):(\d+):(\d+)/); if (m) { u = m[1]; p.col = +m[3]; e = { lineno: +m[2] }; } }
    var f = u.split("?")[0].split("#")[0].split("/").pop();
    p.f = f ? f + ":" + (e.lineno || 0) : "";
    if (e.colno) p.col = e.colno;
    try { var h = u ? new URL(u, location.href).host : ""; if (h && h !== location.host) p.h = h.slice(0, 40); } catch (x) {}
    return p;
  }
  window.addEventListener("error", function (e) {
    if (!e || e.target && e.target !== window && e.target.tagName) return;   // a broken image etc. is not an app error
    var p = errWhere(e); p.m = String(e.message || "error");
    if (!p.f && /^Script error\.?$/i.test(p.m)) p.xo = true;
    errOnce("err.js", p);
  }, true);
  window.addEventListener("unhandledrejection", function (e) {
    var r = e && e.reason; errOnce("err.rej", { m: String((r && (r.message || r)) || "rejection") });
  });

  /* ---------- RPCs: wrap the supabase client once (never runs a request twice) ---------- */
  // LX: every RPC that is NOT a read / poll / ping is an action → "rpc" event (previews stay: invite funnel)
  var READ = /^(live_|my_|poll|heat_|zone_|near_|ghost_points|friend_suggest$|rnd_me$|gang_paper|kebab_place|user_places|avatars_|beer_reactions|beer_type_stats|beer_lib_pins|friend_totals|friend_list|friend_code_info|member_medals|group_(msgs|now|status|status_v2|status_v3|league|photos|voices|friend_states|night_story)$|events_(near|going)$|city_league|kebab_top|top_wishes|bars_gone|bar_(areas_in|extra|kings|norm|photos|prices_in|regulars|sport_near|status)$|safety_state|report_queue|award_medals|medevac_checks|meriter_board|msg_reacts|home_status|request_status|suggest_club_info|user_places|voice_audio|drivers_for|ikvall_(status|prompt_get)$|knuff_inbox|invite_get|duel_(poll|nearby|token_info)$|(game|gang|spel|party|crew|rnd|squad|event|ceremony)_group$|.*_(poll|state|mine|ping|tick)$|mark_seen|dm_seen|record_bar|report_vitals|note_takeover|pnlog_)/;
  var RL = [];
  // telem3 (logs2 gap 5): a P0001 (raise exception) gets a short reason class from a FIXED list, never the message text.
  // A word that is not on the list = "other".
  var RC_LIST = ["not_authenticated", "not_member", "not_found", "not_allowed", "not_owner", "not_yours", "feature_off", "slow_down",
    "too_soon", "too_late", "too_many", "need_age", "no_consent", "blocked", "paused", "limit", "expired", "closed", "full", "ended",
    "drinking", "no_checkin", "not_exact", "outside_sweden", "wrong_state", "already_member", "already_done", "bad_version", "busy"];
  var RC_RE = new RegExp("\\b(" + RC_LIST.join("|") + "|invalid_[a-z]{1,16})\\b");
  function reasonOf(err) {
    if (!err || String(err.code || "") !== "P0001") return "";
    var m = RC_RE.exec(String(err.message || "") + " " + String(err.details || "") + " " + String(err.hint || ""));
    return m ? m[1].slice(0, 24) : "other";
  }
  function actArg(p) {   // a short enum argument of the call (act / reason / answer …), never free text
    if (!p) return "";
    var ks = ["p_act", "p_reason", "p_kind", "p_answer", "p_ans", "p_mode", "p_status", "p_game", "p_event", "p_type", "p_on"];
    for (var i = 0; i < ks.length; i++) { var v = p[ks[i]]; if (typeof v === "boolean") return v ? "on" : "off"; if (typeof v === "string" && /^[a-z][a-z0-9_-]{0,15}$/.test(v)) return v; }
    return "";
  }
  function wrapClient() {
    var c = null; try { c = A && A.client ? A.client() : null; } catch (e) {}
    if (!c || typeof c.rpc !== "function" || c.rpc._pnlog) return;
    var orig = c.rpc;
    var w = function (name, params) {
      var q = orig.apply(this, arguments), s = pnow();
      try {
        if (q && typeof q.then === "function") {
          var ot = q.then;
          q.then = function (res, rej) {
            return ot.call(q, function (r) { try { seen(name, params, r, pnow() - s); } catch (e) {} return res ? res(r) : r; }, rej);
          };
        }
      } catch (e) {}
      return q;
    };
    w._pnlog = 1; c.rpc = w;
  }
  function seen(fn, params, r, ms) {
    if (fn === "pnlog_ingest") return;
    var err = r && r.error, a = rpcAgg[fn] || (rpcAgg[fn] = { n: 0, e: 0, ms: [] });
    a.n++; if (a.ms.length < 200) a.ms.push(Math.round(ms)); if (err) a.e++;
    var d = null; try { d = !err && A && A.parseData ? A.parseData(r.data) : null; } catch (e) {}
    var ok = !err && !(d && d.ok === false);
    var rc = err ? reasonOf(err) : "";
    if (err) { var ep = { fn: fn, c: String(err.code || err.message || "error").slice(0, 40) }; if (rc) ep.r = rc; errOnce("err.rpc", ep); }
    if (!READ.test(fn)) {
      var rp = { fn: fn, ok: ok, ms: Math.round(ms) }, aa = actArg(params);
      if (aa) rp.a = aa;
      if (fn === "check_in") rp.src = acSrc && Date.now() - acSrc.at < 8000 ? acSrc.s : "hand";
      if (!ok) rp.r = String(err ? rc || err.code || "error" : d && (d.reason || d.error || d.code) || "no").slice(0, 24);
      push("rpc", rp); crumb("rpc:" + fn + (ok ? "" : "!"));
    }
    for (var li = 0; li < RL.length; li++) { try { RL[li](fn, params || {}, d, ok, ms); } catch (x) {} }
    if (!ok) return;
    params = params || {};
    if (fn === "check_in") locRow("ci", withFix({ b: params.p_bar_id, d: { src: autoSrc() } }));
    else if (fn === "check_out") locRow("co", withFix({ d: { src: autoSrc() } }));
    else if (/^post_beer/.test(fn)) locRow("beer", { la: +params.p_lat, ln: +params.p_lng, d: { pr: params.p_precise === false ? 0 : 1, gh: params.p_hidden ? 1 : 0 } });
  }
  var acSrc = null;
  function autoSrc() { var s = acSrc && Date.now() - acSrc.at < 8000 ? acSrc.s : "hand"; acSrc = null; return s; }
  function withFix(x) {
    var f = lastFix; if (!f) { try { var st = window.AUTOCI && window.AUTOCI.state ? window.AUTOCI.state().last : null; if (st) f = { la: st.lat, ln: st.lng, a: st.acc, at: st.t }; } catch (e) {} }
    if (f && Date.now() - f.at < 3 * 60e3 && !hidePos(f.la, f.ln)) { x.la = f.la; x.ln = f.ln; x.a = f.a; x.d = x.d || {}; x.d.age = Math.round((Date.now() - f.at) / 1000); }
    return x;
  }
  function ghost() { try { return !!(window.EXTRAS && window.EXTRAS.ghostOn && window.EXTRAS.ghostOn()); } catch (e) { return false; } }
  function atHome(la, ln) { try { return !!(window.PRIVACY && window.PRIVACY.inHome && window.PRIVACY.inHome(la, ln)); } catch (e) { return false; } }
  function hidePos(la, ln) { return ghost() || atHome(la, ln); }

  /* ---------- position readings ---------- */
  function fix(la, ln, acc, src) {
    if (!locOn() || !isFinite(la) || !isFinite(ln)) return;
    var now = Date.now();
    lastFix = { la: la, ln: ln, a: acc, at: now };
    if (now - lastFixAt < FIX_MS) return;
    lastFixAt = now;
    if (ghost()) return;
    if (atHome(la, ln)) { locRow("fix", { d: { home: 1, src: src } }); return; }
    locRow("fix", { la: la, ln: ln, a: acc, d: { src: src } });
  }
  var permOk = false, permState = "", ownT = 0, asking = false;
  function perm() {
    try {
      if (!navigator.permissions || !navigator.permissions.query) { permState = "na"; return; }
      navigator.permissions.query({ name: "geolocation" }).then(function (p) { permState = p.state; permOk = p.state === "granted"; p.onchange = function () { permState = p.state; permOk = p.state === "granted"; }; }, function () { permState = "na"; });
    } catch (e) { permState = "na"; }
  }
  function ownSampler() {   // main (no autoci): one reading per minute while visible, only if already allowed
    if (ownT) return;
    perm();
    ownT = setInterval(function () {
      if (document.hidden || !permOk || asking || !locOn() || !A || !A.authed || !A.authed() || !navigator.geolocation) return;
      if (window.AUTOCI && window.AUTOCI.listen) return;
      asking = true;
      try {
        navigator.geolocation.getCurrentPosition(function (p) { asking = false; fix(+p.coords.latitude, +p.coords.longitude, +p.coords.accuracy, "own"); },
          function () { asking = false; }, { enableHighAccuracy: true, maximumAge: 30000, timeout: 15000 });
      } catch (e) { asking = false; }
    }, OWN_FIX_MS);
  }
  function hookAutoci() {   // big-update: autoci.js tells us every reading and decision (it keeps its own thresholds)
    var AC = window.AUTOCI; if (!AC || !AC.listen || AC._pnlog) return false;
    AC._pnlog = 1;
    AC.listen(function (type, x) {
      x = x || {};
      if (type === "fix") fix(x.lat, x.lng, x.acc, "ac");
      else if (type === "eval") locRow("eval", { d: { m: x.mode, s: (x.spots || []).slice(0, 5), w: x.win || null, n: x.n || 0, cl: x.clear ? 1 : 0, a: x.acc != null ? Math.round(x.acc) : null } });
      else if (type === "decide") {
        if (x.act === "auto") { acSrc = { s: "auto", at: Date.now() }; locRow("auto_in", { b: x.b, d: { act: "auto" } }); }
        else if (x.act === "checkout") { acSrc = { s: "auto_" + x.why, at: Date.now() }; locRow(x.why === "undo" ? "answer" : "auto_out", { b: x.b, d: { act: "checkout", why: x.why } }); }
        else locRow("ask", { b: x.b, d: { act: x.act, b2: x.b2 || null } });
      } else if (type === "answer") {
        if (x.ans === "accepted" || x.ans === "picked") acSrc = { s: "ask", at: Date.now() };
        locRow("answer", { b: x.b || null, d: { ans: x.ans, ids: x.ids || null } });
      }
      if (type !== "fix") push("ac." + type, { act: x.act || x.ans || x.mode || "", why: x.why || "" });
    });
    return true;
  }

  /* ---------- notice (beta: info only) and the one-screen ask (store / optin) ---------- */
  var noted = false;
  function noticeOnce() {
    if (mode() !== "on" || !A || !A.toast || !fullOn() && !locOn()) return;
    var kind = locOn() ? "loc" : "use";
    if (kind === "loc" ? ls(K_NOTE) === "1" : ls(K_NOTE) === "1" || ls("olnu.logNoteUse") === "1") return;
    if (noted === kind) return;
    noted = kind;
    // sweepB2 (review13 T-05): PN.popq gives the note its calm moment (idle map, not in the first 10 s, one pop-up at a time). Waits max 10 min.
    var P = window.PN && window.PN.popq;
    if (P) { P.offer({ key: "pnlog-note", prio: "social", cap: false, wait: 600000, ms: 15000, what: "log note", show: function () { return showNote(locOn() ? "loc" : "use") || false; } }); return; }
    // fallback (no PN.popq): no sheet, no toast, no tap for 20 s (never on top of the ÖL! strip, a takeover or a question)
    var calmT = setInterval(function () {
      if (document.hidden || (A.sheetOpen && A.sheetOpen()) || pnow() - lastDown < 20000) return;
      var tb = document.getElementById("toasts"); if (tb && tb.children.length) return;
      if (document.querySelector(".takeover:not([hidden]), .mx-pop, .bt-strip:not([hidden]), #intro:not([hidden]), #ux-inst, .fn2")) return;   // nights2: + the first-night card
      clearInterval(calmT); showNote(locOn() ? "loc" : "use");   // R1-03: the kind that applies NOW (after the location answer), one note per phone
    }, 5000);
  }
  function forgetLoc() {   // position log off + the saved rows emptied on the server (same as the switch in Inställningar)
    lsSet(K_LOC, "0"); L = [];
    var tok = token();
    if (tok && CFG.SUPABASE_URL) {
      try { fetch(CFG.SUPABASE_URL + "/rest/v1/rpc/pnlog_forget_loc", { method: "POST", credentials: "omit", headers: { "Content-Type": "application/json", apikey: CFG.SUPABASE_ANON_KEY, Authorization: "Bearer " + tok }, body: "{}" }).catch(function () {}); } catch (e) {}
    }
  }
  // R1-03 (lane main): a quiet caption in the toast column (under the HUD row, left of the rail), not a card over the top.
  // "OK" = the small primary; the opt-out is a text button. Styles: pnds.css "lane:main" (.mn-note), tokens only.
  var NOTE_P = {
    "lognote.loc": "Under betan sparar vi din position (max 1/min) och vad du trycker på i 30 dagar. Inga namn. Ändra i Inställningar → Integritet & synlighet.",
    "lognote.use": "Under betan sparar vi vad du trycker på, och din position när plats är på. 30 dagar, inga namn.",
    "lognote.offLoc": "Stäng av position", "lognote.offUse": "Ändra", "lognote.ok": "OK"
  };
  var NOTE_EN = {   // E8 (lane i18n): English (DIALEKT reads "en-neutral" when the app is in English)
    "lognote.loc": "During the beta we keep your position (max once a minute) and what you tap for 30 days. No names. Change it in Settings → Privacy & visibility.",
    "lognote.use": "During the beta we keep what you tap, and your position when location is on. 30 days, no names.",
    "lognote.offLoc": "Turn off position", "lognote.offUse": "Change", "lognote.ok": "OK"
  };
  function NT(k) { try { var D = window.DIALEKT; if (D && D.t) { if (!NT.reg && D.register) { D.register("sv-neutral", NOTE_P); D.register("en-neutral", NOTE_EN); NT.reg = 1; } return D.t(k, {}, NOTE_P[k]); } } catch (e) {} return NOTE_P[k]; }
  function noteCard(text, label, fn, ms) {
    var old = document.getElementById("pnlog-note"); if (old) old.remove();
    var c = document.createElement("div"); c.id = "pnlog-note"; c.className = "pnlog-note mn-note"; c.setAttribute("role", "status");
    var t = document.createElement("p"); t.className = "mn-note-t"; t.textContent = text; c.appendChild(t);
    var row = document.createElement("div"); row.className = "mn-note-row";
    var b1 = document.createElement("button"); b1.type = "button"; b1.className = "mn-note-off pnlog-note-off mn-note-eq"; b1.textContent = label;
    var b2 = document.createElement("button"); b2.type = "button"; b2.className = "mn-note-off pnlog-note-ok mn-note-eq"; b2.textContent = NT("lognote.ok");   // T-05: two equal buttons (same look), no auto-hide
    var gone = function () { if (!c.parentNode) return; c.classList.add("mn-note-out"); setTimeout(function () { c.remove(); }, 160); };
    b1.onclick = function () { gone(); fn(); }; b2.onclick = gone;
    row.appendChild(b1); row.appendChild(b2); c.appendChild(row);
    document.body.appendChild(c);
    return c;   // T-05: it stays until the user answers (no timer); popq counts it as the one pop-up on screen
  }
  function showNote(kind) {
    var shown = null;
    kind = kind || (locOn() ? "loc" : "use");
    if (ls(K_NOTE) === "1" || kind === "use" && ls("olnu.logNoteUse") === "1") return null;
    lsSet("olnu.logNoteUse", "1");
    lsSet(K_NOTE, "1");   // R1-03: the use text names the position too → never a 2nd note when location turns on later
    // own element, NOT a toast: a toast with a button has the top rank in the app's toast queue and would hold back
    // "Utcheckad …" and other answers for 15 s (found by the ac test)
    try {
      if (kind === "loc") {
        shown = noteCard(NT("lognote.loc"), NT("lognote.offLoc"), function () {
            forgetLoc(); push("log.notice_off", {});
            try { A.toast("Av. Vi sparar inte din position, och det sparade är borttaget.", { id: "pnlog-set", ms: 3500 }); } catch (e) {}
          }, 15000);
      } else {
        shown = noteCard(NT("lognote.use"), NT("lognote.offUse"), function () { var b = document.getElementById("btn-settings"); if (b) b.click(); }, 12000);
      }
    } catch (e) {}
    push("log.notice", { k: kind });
    return shown;
  }
  function askOnce() {
    var f0 = +ls("olnu.firstAt") || 0; if (f0 && Date.now() - f0 < 12 * 3600e3) return;   // I-167 R-19: not on the first day
    if (mode() !== "optin" || ls(K_CONS) != null || ls(K_EV) === "0" || isBeta() || !A || !A.openSheet || !A.authed || !A.authed()) return;
    if (A.sheetOpen && A.sheetOpen()) return;
    if (!calmNow()) return;
    if (pnow() - lastDown < 10000) return;
    var tb = document.getElementById("toasts"); if (tb && tb.children.length) return;
    var intro = document.getElementById("intro"); if (intro && !intro.hidden) return;
    showAsk();
  }
  // uifix (final check: "Hjälp till?" was the 7th pop-up after the 1st ÖL!): ask only in a calm moment: not in the 60 s after a
  // beer, not while the beer-type strip, a medal toast, the "Befordrad!" card or a takeover is up (MEDALS.calm() = the same rule).
  var beerAt = 0;
  function calmNow() {
    if (Date.now() - beerAt < 60000) return false;
    if (window.OLNU_STRIP && window.OLNU_STRIP.up && window.OLNU_STRIP.up()) return false;
    if (document.querySelector(".mx-pop, .takeover, #toasts .medal-toast")) return false;
    try { if (window.MEDALS && window.MEDALS.calm && !window.MEDALS.calm()) return false; } catch (e) {}
    return true;
  }
  function showAsk() {
    var el = A.el;
    A.openSheet("Hjälp till?", function (body) {
      body.classList.add("pnlog-ask");
      body.appendChild(el("p", { text: "Vill du hjälpa oss göra appen bättre? Då sparar vi:" }));
      var ul = el("ul", { class: "pnlog-list" });
      ["Vad du trycker på, vilka menyer du öppnar, hur du använder kartan och funktionerna, och hur snabb appen är. Inga texter, inga namn.",
        "Din position under kvällen (max 1 gång/min när appen är öppen) och dina in- och utcheckningar. Så kan vi göra automatisk incheckning bättre."]
        .forEach(function (t) { ul.appendChild(el("li", { text: t })); });
      body.appendChild(ul);
      body.appendChild(el("p", { class: "muted", text: "Vi sparar det i 30 dagar. Ingen annan ser det. Du kan ändra dig när du vill i Inställningar → Integritet & synlighet. Teknisk data (system, nät, minne, hastighet) skickas bara om du säger ja. Felrapporter (fel i appen, utan position och utan uppgifter om telefonen) skickas alltid." }));
      var yes = el("button", { type: "button", class: "btn btn-amber btn-block pnlog-yes", text: "Ja, hjälp till" });
      var no = el("button", { type: "button", class: "btn btn-block pnlog-no", text: "Nej tack" });
      yes.addEventListener("click", function () { setCons(true); A.closeSheet(); A.toast("Tack! Du kan ändra det i Inställningar → Integritet & synlighet.", { id: "pnlog-ask", ms: 3000 }); });
      no.addEventListener("click", function () { setCons(false); A.closeSheet(); });
      body.appendChild(el("div", { class: "row pnlog-btns" }, [yes, no]));
    }, { onClose: function () { if (ls(K_CONS) == null) { lsSet(K_CONS, "0"); consChanged(); } } });
  }
  function setCons(b) { lsSet(K_CONS, b ? "1" : "0"); if (b) { lsSet(K_EV, null); lsSet(K_LOC, null); } consChanged(); }

  /* ---------- ⚙️ settings ---------- */
  function swRow(label, on, icon, onToggle) {
    var el = A.el, b;
    if (window.PNI && window.PNI.svg) {   // big-update design system: .pn-swb row
      b = el("button", { type: "button", class: "btn btn-block pn-swb pnlog-row", role: "switch", "aria-checked": String(on) });
      b.innerHTML = window.PNI.svg(icon, "pi-lead") + '<span class="pn-sw-l"></span><span class="switch" aria-hidden="true" aria-checked="' + on + '"></span>';
      b.querySelector(".pn-sw-l").textContent = label;
      b.addEventListener("click", function () {
        var v = b.getAttribute("aria-checked") !== "true";
        b.setAttribute("aria-checked", String(v)); var d = b.querySelector(".switch"); if (d) d.setAttribute("aria-checked", String(v));
        onToggle(v);
      });
      return el("div", { class: "row pnlog-set" }, [b]);
    }
    b = el("button", { type: "button", class: "switch pnlog-switch", role: "switch", "aria-checked": String(on), "aria-label": label });   // main: toggle-row
    b.addEventListener("click", function () { var v = b.getAttribute("aria-checked") !== "true"; b.setAttribute("aria-checked", String(v)); onToggle(v); });
    return el("div", { class: "toggle-row pnlog-set" }, [el("span", { text: label }), b]);
  }
  function settingsSheet(body) {
    if (!A || !A.el || mode() === "none") return;
    var el = A.el, m = mode();
    body.appendChild(el("h3", { text: "Integritet – förbättra appen" }));
    var evNow = m === "on" ? ls(K_EV) !== "0" : cons() && ls(K_EV) !== "0";
    var locNow = m === "on" ? ls(K_LOC) !== "0" : cons() && ls(K_LOC) !== "0";
    if (m === "off") { body.appendChild(el("p", { class: "muted pnlog-hint", text: I18N.L("Vi sparar bara felrapporter (utan position) just nu.", "We only keep error reports (no position) right now.") })); return; }
    if (m === "lite") { body.appendChild(el("p", { class: "muted pnlog-hint", text: I18N.L("Vi sparar bara felrapporter och teknisk data (system, nät, hastighet – utan position) just nu.", "We only keep error reports and technical data (system, network, speed – no position) right now.") })); return; }
    body.appendChild(swRow(I18N.L("Hjälp till att förbättra appen", "Help make the app better"), evNow, "bulb", function (v) {
      lsSet(K_EV, v ? "1" : "0"); if (v && m !== "on") lsSet(K_CONS, "1");   // P-18: a yes is "1" (the new-install default is "0")
      consChanged();   // consent lane: on = held diagnostics go; off = usage + (real app) diagnostics dropped
      A.toast(v ? I18N.L("Tack! Vi sparar hur appen används (inga texter, inga namn).", "Thanks! We keep how the app is used (no texts, no names).") : I18N.L("Av. Vi sparar bara felrapporter.", "Off. We only keep error reports."), { id: "pnlog-set", ms: 3000 });
    }));
    body.appendChild(el("p", { class: "muted pnlog-hint", text: I18N.L("Vad du trycker på, menyer, kartan (område avrundat ~1 km), funktioner och hur snabb appen är. Inga texter, inga namn. Sparas 30 dagar. ", "What you tap, menus, the map (area rounded to ~1 km), features and how fast the app is. No texts, no names. Kept 30 days. ") + (m === "on" ? I18N.L("Felrapporter och teknisk data (system, nät, hastighet – utan position) skickas alltid.", "Error reports and technical data (system, network, speed – no position) are always sent.") : I18N.L("Teknisk data (system, nät, hastighet) bara när den är på. Felrapporter (utan position, utan uppgifter om telefonen) skickas alltid.", "Technical data (system, network, speed) only when it is on. Error reports (no position, no phone details) are always sent.")) }));
    body.appendChild(swRow(I18N.L("Spara position för bättre incheckning", "Keep position for better check-in"), locNow, "pin", function (v) {
      lsSet(K_LOC, v ? null : "0"); if (v && m !== "on") lsSet(K_CONS, "1");
      if (!v) {
        L = [];
        var tok = token();
        if (tok && CFG.SUPABASE_URL) {
          try { fetch(CFG.SUPABASE_URL + "/rest/v1/rpc/pnlog_forget_loc", { method: "POST", credentials: "omit", headers: { "Content-Type": "application/json", apikey: CFG.SUPABASE_ANON_KEY, Authorization: "Bearer " + tok }, body: "{}" }).catch(function () {}); } catch (e) {}
        }
      }
      A.toast(v ? I18N.L("På. Vi sparar din position under kvällen (30 dagar).", "On. We keep your position during the night (30 days).") : I18N.L("Av. Din sparade positionslogg är borttagen.", "Off. Your kept position log is removed."), { id: "pnlog-set", ms: 3500 });
    }));
    body.appendChild(el("p", { class: "muted pnlog-hint", text: (m === "on" ? I18N.L("Under betan: ", "During the beta: ") : "") + I18N.L("din position max 1 gång/min när appen är öppen, och dina in- och utcheckningar. Bara för att göra automatisk incheckning bättre. Sparas 30 dagar. Av = vi tar bort det sparade.", "your position at most once a minute while the app is open, and your check-ins and check-outs. Only to make automatic check-in better. Kept 30 days. Off = we remove what is kept.") }));
  }

  /* ---------- perf ---------- */
  function perfBoot() {
    try {
      var n = performance.getEntriesByType("navigation")[0];
      if (n) { if (n.domContentLoadedEventEnd) push("perf.boot", { v: Math.round(n.domContentLoadedEventEnd) }); if (n.loadEventEnd) push("perf.load", { v: Math.round(n.loadEventEnd) }); }
      var f = performance.getEntriesByName("first-contentful-paint")[0]; if (f) push("perf.fcp", { v: Math.round(f.startTime) });
    } catch (e) {}
  }
  try { new PerformanceObserver(function (l) { l.getEntries().forEach(function (en) { if (!en.hadRecentInput) cls += en.value; }); }).observe({ type: "layout-shift", buffered: true }); } catch (e) {}
  try { new PerformanceObserver(function (l) { var x = l.getEntries(); if (x.length) lcp = x[x.length - 1].startTime; }).observe({ type: "largest-contentful-paint", buffered: true }); } catch (e) {}
  try { new PerformanceObserver(function (l) { l.getEntries().forEach(function (en) { longN++; longMs += en.duration; }); }).observe({ type: "longtask", buffered: true }); } catch (e) {}
  function mapReady() {
    var tries = 0, t = setInterval(function () {
      tries++;
      if (document.querySelector(".mapboxgl-canvas, .leaflet-tile-loaded, canvas.maplibregl-canvas")) { clearInterval(t); mapAt = Math.round(pnow()); push("perf.map", { v: mapAt }); }
      else if (tries > 60) clearInterval(t);
    }, 500);
  }

  function opened() {
    var sa = false; try { sa = !!(window.matchMedia && matchMedia("(display-mode: standalone)").matches) || !!navigator.standalone; } catch (e) {}
    push("app.open", { sa: sa, ch: ch(), w: Math.round(window.innerWidth / 10) * 10, h: Math.round(window.innerHeight / 10) * 10, ev: fullOn(), loc: locOn(), mode: mode() });
  }

  window.PNLOG = {
    init: function (api) {
      A = api; wrapClient(); watchSheet(); opened(); mapReady(); perm();
      H("init", api);
      setTimeout(noticeOnce, 4000);   // first run: the notice also when no position is kept yet
      if (document.readyState === "complete") perfBoot(); else window.addEventListener("load", function () { setTimeout(perfBoot, 0); });
      if (!hookAutoci()) { setTimeout(hookAutoci, 3000); ownSampler(); }
      var tries = 0, askT = setInterval(function () { if (++tries > 20 || ls(K_CONS) != null || mode() !== "optin") { if (tries > 1 || mode() !== "optin") clearInterval(askT); return; } askOnce(); }, 20000);
    },
    onAuthed: function () { wrapClient(); perm(); H("onAuthed"); },
    onPoll: function () { wrapClient(); },
    onBeerAccepted: function () { beerAt = Date.now(); },   // uifix: the calm window of the "Hjälp till?" ask
    settingsSheet: settingsSheet,
    event: event,
    loc: function (kind, x) { try { if (/^(fix|eval|ask|answer|auto_in|auto_out|ci|co|beer|notice)$/.test(kind)) locRow(kind, x); } catch (e) {} },
    flush: function () { return flush(false); },
    state: function () { return { q: Q.length, l: L.length, sent: sent, selfMs: Math.round(selfMs * 10) / 10, mode: mode(), full: fullOn(), loc: locOn(), keep: keepOn(), hold: HOLD.length, real: real(), heavy: heavyOn(), authed: !!token(), acct: hasAcct(), sess: sess, screen: screen, dead: dead }; },
    cls: evCls, allowed: function (c) { try { return allowed(c); } catch (e) { return false; } },
    onRpc: function (fn) { if (typeof fn === "function" && RL.indexOf(fn) < 0) RL.push(fn); },
    screen: function () { return screen; }, crumbs: function () { return crumbStr(); },
    _key: keyOf, _bodyKey: bodyKey, _hide: hidePos, _privInto: function (b) { try { privBlock(b); } catch (e) {} }, _locAllowed: function () { return locAllowed(); }, _seen: function (fn, params, r, ms) { try { seen(fn, params, r, ms || 1); } catch (e) {} },
    _self: function (ms) { if (ms > 0 && ms < 1000) selfMs += ms; },
    _lsDirty: function (k) { delete LSC[k]; },
    _ver: function (b, h) { return verOf(b, h); }, _reason: function (e) { return reasonOf(e); }, _tapEl: function (e) { return tapEl(e); },
    _cfg: function (o) { if (o && o.fixMs != null) FIX_MS = o.fixMs; if (o && o.titles) TITLES = o.titles; return { FIX_MS: FIX_MS }; },
    _ask: function () { showAsk(); },
    _askOnce: function () { askOnce(); },   // uifix test: the 20 s ask timer, one tick
    _note: function (k) { showNote(k); },
    _bye: bye,
    _build: findBuild,   // I-129 test seam: look for the build stamp again (→ Promise of the stamp, "" = unknown)
    _fix: fix
  };
})();
