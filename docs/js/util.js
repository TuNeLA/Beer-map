(function () {
  "use strict";
  var U = {};
  U.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"'`]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;" }[c];
    });
  };
  /* The storage of the phone is full or forbidden (2 Jan 2027, hunt-cross 1, 3, 4, 5, 12, 13). setItem throws then, and most files say nothing about it:
     "Ångra" after "Jag är hemma" never went out, "Spöke" did not hold for the next drink, a glass of water was never counted. ONE repair, here: what does
     not fit stays in the memory of this page, and each read looks there first. So the app works as always until it is closed. Only a text that
     says "sparat" must know it: U.ls.kept(key) = false, and setJSON gives false. An old value that is in the storage stays there (it can be the account). */
  var mem = {}, memN = 0;
  function inMem(k) { return memN > 0 && Object.prototype.hasOwnProperty.call(mem, k); }
  function memDel(k) { if (inMem(k)) { delete mem[k]; memN--; } }
  function memSet(k, v) { if (!inMem(k)) memN++; mem[k] = String(v); }
  (function () {
    var S = null; try { S = window.localStorage; } catch (e) {}
    if (!S) {   // "Block all cookies": even the name localStorage throws
      var M = { getItem: function (k) { return inMem(k) ? mem[k] : null; }, setItem: memSet, removeItem: memDel, clear: function () { mem = {}; memN = 0; }, key: function (i) { return Object.keys(mem)[i] || null; } };
      try { Object.defineProperty(M, "length", { get: function () { return memN; } }); Object.defineProperty(window, "localStorage", { configurable: true, value: M }); } catch (e) {}
      return;
    }
    var T = window.Storage && S instanceof window.Storage ? window.Storage.prototype : S, set = T.setItem, get = T.getItem, del = T.removeItem;   // on a real Storage "S.setItem = f" would store a text with that name
    if (!set || !get || !del) return;
    T.setItem = function (k, v) {
      if (this !== S) return set.apply(this, arguments);
      try { set.call(S, k, v); memDel(k); } catch (e) {
        if (String(v).length > 40000 || (memN > 200 && !inMem(k))) throw e;   // a big copy of what the server has: its own file knows what to do
        memSet(k, v);
      }
    };
    T.getItem = function (k) { return this === S && inMem(k) ? mem[k] : get.apply(this, arguments); };
    T.removeItem = function (k) { if (this === S) memDel(k); return del.apply(this, arguments); };
  })();
  U.ls = {
    kept: function (k) { return !inMem(k); },   // false = only until the app is closed
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} },
    getJSON: function (k, d) {
      try {
        var v = localStorage.getItem(k); if (!v) return d;
        var o = JSON.parse(v);
        // review: a stale value of another shape (old app version, manual edit) must never crash the caller.
        if (Array.isArray(d) && !Array.isArray(o)) return d;
        if (d && typeof d === "object" && !Array.isArray(d) && (!o || typeof o !== "object" || Array.isArray(o))) return d;
        return o;
      } catch (e) { return d; }
    },
    setJSON: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return !inMem(k); } catch (e) { return false; } }
  };
  /* "This phone is me" (2 Jan 2027, hunt-safety 1 and 4). One account can be open on two devices. Each of them took its OWN position for mine: a tablet on
     the sofa said "hemma", checked me out and moved my pin while I was at the bar. Rule: only the device that logged the last drink, check-in or walk of
     the night may do something by itself. js/app-net.js marks it at each such call; the map poll says when the account did something newer.
     1 = it is me · 0 = nothing is known about tonight · -1 = an other device of mine. */
  var ME = "olnu.meDev", LOGS = /^(post_beer|post_other|add_late_drinks|check_in$|walk_start$)/;
  U.meLog = function (fn) { if (LOGS.test(fn)) U.ls.setJSON(ME, { at: Date.now() }); };
  U.meHere = function () {
    var s = (window.PN && window.PN.s) || {}, skew = 0, last = 0, at = +(U.ls.getJSON(ME, null) || {}).at || 0, t = Date.now();
    try { skew = +window.X8.server().skew || 0; } catch (e) {}
    if (!(at > 0 && at <= t + 60e3 && U.next5am(new Date(at)).getTime() > t)) at = 0;   // of an other night
    [s.meState && s.meState.beer_at].concat((s.checkins || []).map(function (c) { return c && c.is_mine ? c.created_at : ""; })).forEach(function (x) { var ms = Date.parse(x || "") - skew; if (ms > last) last = ms; });
    if (!(U.next5am(new Date(last)).getTime() > t)) last = 0;
    return at ? (last > at + 120e3 ? -1 : 1) : last ? -1 : 0;
  };
  /* A call that outlives the page. A phone stops a page that is not on the screen: no timer runs, and a call that waits for the answer of an other one never
     goes out. What must go out goes when "hidden" comes, with fetch keepalive (js/app-checkin.js ciTell() does it for a check-in).
     fn = "notify-group" (a push), or the name of a function in the database. → Promise of { data, error }, or null = not possible: use the normal way. */
  U.lastCall = function (fn, body) {
    var C = window.OLNU_CONFIG || {}, s = null;
    try { var a = JSON.parse(localStorage.getItem("olnu.auth") || "null"); s = a && (a.currentSession || a); } catch (e) {}
    if (!s || !s.access_token || !C.SUPABASE_URL || typeof window.fetch !== "function") return null;
    var late = new Promise(function (ok) { setTimeout(function () { ok({ data: null, error: { message: "timeout" } }); }, 15e3); });   // as every other call: nothing waits for ever
    try {
      return Promise.race([late, window.fetch(C.SUPABASE_URL + (fn === "notify-group" ? "/functions/v1/" : "/rest/v1/rpc/") + fn, { method: "POST", keepalive: true, credentials: "omit", body: JSON.stringify(body || {}),
        headers: { "Content-Type": "application/json", apikey: C.SUPABASE_ANON_KEY, Authorization: "Bearer " + s.access_token } }).then(function (r) {
        return r.text().then(function (t) { var d = null; try { d = t ? JSON.parse(t) : null; } catch (e) {} return r.ok ? { data: d, error: null, status: r.status } : { data: null, error: d && d.message ? d : { message: "http " + r.status }, status: r.status }; });
      }).then(null, function (e) { return { data: null, error: { message: "network " + ((e && e.message) || "") } }; })]);
    } catch (e) { return null; }
  };
  U.debounce = function (fn, ms) {
    var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); };
  };
  // ⚡ SPEED: an interval that sleeps while the app is in the background (no wake-ups, no work, no RPC there)
  U.vInterval = function (fn, ms) {
    var id = 0, h = { off: false, stop: function () { h.off = true; if (id) clearInterval(id); id = 0; } };
    var start = function () { if (!id && !h.off && !document.hidden) id = setInterval(fn, ms); };
    document.addEventListener("visibilitychange", function () { if (document.hidden) { if (id) clearInterval(id); id = 0; } else start(); });
    start();
    return h;
  };
  var R = 6371000, rad = Math.PI / 180;
  U.haversine = function (lat1, lng1, lat2, lng2) {
    var dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  };
  U.timeHM = function (iso) {
    try {
      return new Date(iso).toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Stockholm" });
    } catch (e) {
      var d = new Date(iso); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
    }
  };
  // Wall-clock parts in Europe/Stockholm for one instant.
  var sthlmFmt = null;
  function sthlmParts(ms) {
    if (!sthlmFmt) sthlmFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Stockholm", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
    var p = {};
    sthlmFmt.formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    return p;
  }
  // Stockholm UTC offset (ms) at one instant.
  function sthlmOffset(ms) {
    var p = sthlmParts(ms);
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000;
  }
  // Next 05:00 Europe/Stockholm after "from". DST-safe: the offset is taken at the target instant
  // (two passes), not at "from" (2026-10-24 22:00 → 2026-10-25 05:00 CET, not 04:00).
  // Prefer the server's expires_at when there is one (it uses the same rule).
  U.next5am = function (from) {
    from = from || new Date();
    var t0 = from.getTime(), p;
    try { p = sthlmParts(t0); } catch (e) { return new Date(t0 + 6 * 3600e3); }
    var day = Date.UTC(+p.year, +p.month - 1, +p.day + ((+p.hour % 24) >= 5 ? 1 : 0), 5, 0, 0);   // 05:00 wall clock, as if UTC
    var guess = day - sthlmOffset(day);
    guess = day - sthlmOffset(guess);
    return new Date(guess);
  };
  // Total drinks on a pin (owner decision: all drinks count for levels, numbers and sorting).
  U.drinks = function (b) { return b ? Math.max(0, b.beer_count | 0) + Math.max(0, b.other_count | 0) : 0; };
  // A position that any map/server can use (worldwide).
  U.validPos = function (lat, lng) { return isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 85 && Math.abs(lng) <= 180; };
  U.isIOS = function () {
    var ua = navigator.userAgent || "";
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  };
  U.isStandalone = function () {
    return window.navigator.standalone === true ||
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
  };
  /* lane start (1 Jan 2027, research R11-start 6.1): the real iOS number. Since iOS 26 Safari writes "iPhone OS 18_x" for ever; its own
     "Version/27.2" is right. Chrome and the others write the real number after "OS". 0 = not known (a page inside an app). */
  var OTHER_IOS = /(CriOS|FxiOS|EdgiOS|GSA|OPT|DuckDuckGo)\//;
  function uaOf(ua) { return ua == null ? navigator.userAgent || "" : ua; }
  U.iosMajor = function (ua) {
    ua = uaOf(ua);
    var v = /Version\/(\d+)/.exec(ua), o = /OS (\d+)_/.exec(ua);
    if (OTHER_IOS.test(ua)) return o ? +o[1] : 0;
    return v ? +v[1] : o && +o[1] < 18 ? +o[1] : 0;
  };
  // Where "Dela" is. menu = behind the three lines left of the address (27, or not known) · dots = behind the three dots right of it (26) ·
  // share = a button in the bar at the bottom (25 and older) · top = next to the address (iPad, other browsers)
  U.iosDoor = function (ua) {
    ua = uaOf(ua);
    if (/iPad|Macintosh/.test(ua) || OTHER_IOS.test(ua)) return "top";
    var n = U.iosMajor(ua); return n === 0 || n >= 27 ? "menu" : n === 26 ? "dots" : "share";
  };
  // R11-start 6.3: the address that opens the phone's own browser from inside an app. "" = no known way: show the copy steps.
  U.leaveUrl = function (link, ua) {
    ua = uaOf(ua);
    if (!/^https:/.test(link || "") || /Snapchat|TikTok|musical_ly|Bytedance/i.test(ua)) return "";
    if (/Android/i.test(ua)) return /#/.test(link) ? "" : "intent://" + link.slice(8) + "#Intent;scheme=https;S.browser_fallback_url=" + encodeURIComponent(link) + ";end";
    if (/Instagram/i.test(ua)) return "instagram://extbrowser/?url=" + encodeURIComponent(link);
    return /Messenger|FBAN|FBAV|FB_IAB|Line\/|LinkedInApp|WhatsApp/i.test(ua) ? link.replace(/^https:/, "x-safari-https:") : "";
  };
  // Only inside a tap. true = the phone was asked. It never means that the browser opened: a page can not see that.
  U.leave = function (link) {
    var ua = uaOf(), u = U.leaveUrl(link); if (!u) return false;
    try { if (U.isIOS() && /FBAN|FBAV/i.test(ua) && !/Messenger|Instagram/i.test(ua)) window.open(u, "_blank"); else location.href = u; } catch (e) { return false; }
    return true;
  };
  // Streak level: 0 normal, 1 HOT STREAK (5–9), 2 MEDEVAC (10+).
  U.level = function (n) { n = n | 0; return n >= 10 ? 2 : n >= 5 ? 1 : 0; };
  // Client-side fallbacks only. The server's wait_seconds is always the authority.
  U.COOLDOWN_MS = 10 * 60 * 1000;        // beers: 10 min
  // T14: whole seconds until a moment (ms). Always asked from the clock: a counter that counts its own ticks stands still while the app sleeps
  U.secsTo = function (end) { return Math.max(0, Math.ceil((end - Date.now()) / 1000)); };
  U.mmss = function (ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); };
  U.CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  U.cleanCode = function (s) {
    return String(s || "").toUpperCase().split("").filter(function (c) { return U.CODE_ALPHABET.indexOf(c) >= 0; }).join("").slice(0, 6);
  };
  // ds59: the group code from what a person pastes or types: a link (join= / id= / code= / last path part) or a code with spaces
  U.codeFrom = function (s) {
    var v = String(s || "").trim();
    var m = /[?&#](?:join|id|code|c)=([A-Za-z0-9]{6})(?![A-Za-z0-9])/i.exec(v);
    if (m) return U.cleanCode(m[1]);
    if (/[\/:=?&]/.test(v)) {
      var p = /\/([A-Za-z0-9]{6})\/?(?:[?#].*)?$/.exec(v); if (p) return U.cleanCode(p[1]);
      var w = v.replace(/https?:\/\/[^\s?#]*/gi, " ").match(/\b[A-Za-z0-9]{6}\b/g) || [];   // T4 forms: never a word of the address ("tunela.github.io" gave the code TUNELA)
      for (var i = w.length - 1; i >= 0; i--) { var c = U.cleanCode(w[i]); if (c.length === 6 && c === w[i].toUpperCase()) return c; }
      return "";
    }
    return U.cleanCode(v.replace(/\s+/g, ""));
  };
  // T4 forms: a PintsNow link of ANOTHER kind in a code field or in the scanner (a friend link in "Gå med", a group link in "Lägg till vän",
  // a game link …) opens what it is. Only these kinds, always in this app (never the host of the text), never a link that moves the account.
  U.ownLink = function (s) {
    s = String(s || ""); var m = /https?:\/\/\S*[?&](join|friend|party|duel|ev)=([A-Za-z0-9]{4,16})(?![A-Za-z0-9])/i.exec(s) ||
      /https?:\/\/\S*[?&]t=(join|ev|duelinv)&id=([A-Za-z0-9]{6,8})(?![A-Za-z0-9])/i.exec(s);   // js/cards.js: the link with a picture
    return m ? "?" + m[1].toLowerCase().replace("duelinv", "duel") + "=" + m[2].toUpperCase() : "";
  };
  U.openOwn = function (s) {
    var m = /^\?(\w+)=(.+)$/.exec(U.ownLink(s)), P = window.PN, N = window.NEAR, E = window.EVLINK; if (!m) return false;
    if (m[1] === "friend" && N && N.openNearLink) N.openNearLink(null, m[2]);
    else if (m[1] === "join" && P && P.showJoin) P.showJoin(m[2]);
    else if (m[1] === "ev" && E && E.open) E.open(m[2]);
    else location.assign(location.pathname + m[0]);   // a game, a duel: the start of the app knows every kind
    return true;
  };
  U.errCode = function (err) {
    var m = (err && (err.message || err.details || err.hint || String(err))) || "";
    var codes = ["outside_sweden", "invalid_name", "group_not_found", "not_authenticated", "invalid_subscription", "code_generation_failed", "own_beer", "beer_not_found",
      "not_member", "invalid_msg", "slow_down", "invalid_emoji", "invalid_kind"];
    for (var i = 0; i < codes.length; i++) if (m.indexOf(codes[i]) >= 0) return codes[i];
    if (/jwt|401|not authenticated/i.test(m)) return "not_authenticated";
    return "error";
  };
  // v9: the RPC does not exist on this (older) database → that feature is off.
  U.missing = function (err) {
    if (!err) return false;
    var m = String((err.code || "") + " " + (err.message || "") + " " + (err.details || "") + " " + (err.hint || ""));
    return /PGRST202|could not find the function|does not exist|\b404\b/i.test(m) || err.status === 404;
  };
  // Hour 0–23 in Europe/Stockholm.
  U.hourSthlm = function (d) {
    d = d || new Date();
    try { return parseInt(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Stockholm", hour: "2-digit", hourCycle: "h23" }).format(d), 10) % 24; }
    catch (e) { return d.getHours(); }
  };
  U.GLASS_SVG ='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6h10v13a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6Z" fill="#fff3d6"/>' +
    '<path d="M16 9h2.2A1.8 1.8 0 0 1 20 10.8v3.4a1.8 1.8 0 0 1-1.8 1.8H16" fill="none" stroke="#fff3d6" stroke-width="2"/>' +
    '<path d="M6 7.5a2.5 2.5 0 0 1 2-4 3 3 0 0 1 4.6-.4A2.6 2.6 0 0 1 16 5.5V8H6Z" fill="#ffffff"/></svg>';
  U.GLASS_OUTLINE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h10v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5Z" fill="none" stroke="#f5a623" stroke-width="2.4"/>' +
    '<path d="M16 9h2.2A1.8 1.8 0 0 1 20 10.8v3.4a1.8 1.8 0 0 1-1.8 1.8H16" fill="none" stroke="#f5a623" stroke-width="2.4"/></svg>';
  // Compact count pill used for bar badges, single pins and clusters: "10 🍺".
  // Streak is shown ONLY by the border class: p0 normal (thin amber), p1 HOT STREAK (flame glow), p2 MEDEVAC (red/white pulse).
  // Friend present = green inner ring + green dot. No icon circle inside.
  U.pillHTML = function (n, lvl, o) {
    o = o || {};
    lvl = lvl === 2 ? 2 : lvl === 1 ? 1 : 0;
    var cls = "pill p" + lvl + (o.friend ? " pf" : "") + (o.mine ? " pm" : "") + (o.approx ? " pa" : "") + (o.cls ? " " + o.cls : "");
    n = Math.max(0, n | 0);
    // pf01: o.people = a count of PEOPLE (bar markers): a people glyph, never the beer glyph (owner: "2 🍺" at a bar was read
    // as "he has drunk 2"). The number is the same; .pe-ppl tells the GL art (glmap / mapart) to draw people too.
    var ppl = o.people ? (window.PNI && window.PNI.has && window.PNI.has("users") ? window.PNI.svg("users", "pe-ic") : "👥") : "";
    var body = '<span class="pn">' + n + "</span>" + (o.noEmoji ? "" : o.people ? '<span class="pe pe-ppl" aria-hidden="true">' + ppl + "</span>" :
      '<span class="pe" aria-hidden="true">🍺</span>');
    // v9: other drinks (sidospår). "2 🍺 · 1 🥃", or "🥃 1" when there is no beer.
    var oc = Math.max(0, o.other | 0);
    if (oc && !o.noEmoji) {
      body = n > 0 ? body + '<span class="po">· ' + oc + '<span aria-hidden="true">🥃</span></span>'
        : '<span class="pe" aria-hidden="true">🥃</span><span class="pn">' + oc + "</span>";
    }
    return '<div class="' + cls + '">' + body +
      (o.friend ? '<span class="pfd" aria-hidden="true"></span>' : "") +
      (o.label || "") + "</div>";
  };
  // cln: one guarded RPC caller for the modules (each had its own copy). getA() → the app api; off = the module's own map
  // {rpc name: true} of functions missing on this server (the module reads it too). o.authed: only with a session.
  // o.safe: params default {}, never rejects, an empty answer becomes an error. Missing / off → {data: null, error, off: true}.
  U.rpcCall = function (getA, off, o) {
    o = o || {};
    return function (name, params) {
      var A = getA();
      if (!A || !A.LIVE || (o.authed && !A.authed()) || off[name]) return Promise.resolve({ data: null, error: { message: "off" }, off: true });
      if (!o.safe) return A.rpc(name, params).then(function (r) { if (r.error && U.missing(r.error)) { off[name] = true; r.off = true; } return r; });
      return A.rpc(name, params || {}).then(function (r) {
        if (r && r.error && U.missing(r.error)) { off[name] = true; r.off = true; }
        return r || { data: null, error: { message: "empty" } };
      }, function (e) { return { data: null, error: e || { message: "error" } }; });
    };
  };
  // fixJ T-22: a bare "1" before a Swedish plural noun → the singular ("1 prickar" → "1 prick", "1 skål utdelade" →
  // "1 skål utdelad"). One helper for built texts, ticker lines and dialect-pack lines ({n} filled with 1).
  // Only a lone 1 (not 21, 1,5 or 0.1). U.pl(n, one, many) = "n one|many" for new code.
  var N1 = { prickar: "prick", drycker: "dryck", meriter: "merit", kvällar: "kväll", krogar: "krog", barer: "bar", bilder: "bild",
    medlemmar: "medlem", medaljer: "medalj", vänner: "vän", soldater: "soldat", personer: "person", fotografer: "fotograf",
    dagar: "dag", gånger: "gång", timmar: "timme", minuter: "minut", körningar: "körning", kompisar: "kompis", grupper: "grupp",
    "skål utdelade": "skål utdelad", "öl loggade": "öl loggad" };
  var N1_RE = new RegExp("(^|[^\\d.,:])1( |\\u00a0)(" + Object.keys(N1).sort(function (a, b) { return b.length - a.length; }).join("|") + ")(?![\\wåäöÅÄÖ])", "g");
  U.n1 = function (s) { return s == null ? s : String(s).replace(N1_RE, function (m, a, sp, w) { return a + "1" + sp + N1[w]; }); };
  U.pl = function (n, one, many) { n = n | 0; return n + " " + (n === 1 ? one : many); };
  window.U = U;
})();
