/* PintsNow — the glue between the web app and the native shell (Android + iOS store apps). STORE APPS ONLY.
   scripts/prepare-www.mjs puts this file into www/js/ and loads it right after config.js, before every app module.
   The live web app never gets it. The web code knows nothing about Capacitor: it uses the browser's own functions behind
   feature detection. This file fills in the functions that a web view lacks:
     navigator.standalone        true: no "add to home screen" guide, no "open in Chrome" text
     navigator.serviceWorker     gone: the files are in the app. A cached copy would show the old version after a store update
     navigator.share / canShare  the phone's share sheet (@capacitor/share; files go through the app's cache folder)
     <a download>                the share sheet too ("Spara bild"): a web view cannot save a file by itself
     navigator.vibrate           iPhone: Taptic Engine (@capacitor/haptics). Android has it (permission VIBRATE)
     navigator.geolocation       iPhone: one normal iOS question (@capacitor/geolocation), not a second web question per start
     navigator.permissions       iPhone: "geolocation" answers with the real iOS permission
   and it adds what only an app has:
     Android back                one step back in the app; on the map: the app goes to the background (never a dead button)
     links to pintsnow.com       ?join= ?ev= … open in the app (App Links / Universal Links)
     Regler, Integritet, Radera  open inside the app with a "Klar" button (iPhone has no back button)
     push                        only with OLNU_CONFIG.NATIVE_PUSH === true (README "Native push"); OFF today
   Public: window.PN_NATIVE = { platform, plugins, openPage, closePage, route, push }. */
(function () {
  "use strict";
  var W = window, D = document, N = navigator, C = W.Capacitor;
  if (!C || W.PN_NATIVE) return;
  var P = C.Plugins || {}, CFG = W.OLNU_CONFIG || {};
  var os = "web"; try { os = C.getPlatform ? C.getPlatform() : "web"; } catch (e) {}
  var ios = os === "ios", DIR = "pn-share";
  function def(o, k, v) { try { Object.defineProperty(o, k, { value: v, configurable: true, writable: true }); return true; } catch (e) { return false; } }
  function err(name, msg) { try { return new DOMException(msg || name, name); } catch (e) { var x = new Error(msg || name); x.name = name; return x; } }
  function quiet(p) { if (p && p.catch) p.catch(function () {}); return p; }
  D.documentElement.classList.add("olnu-shell", "olnu-" + os);

  /* ---------- 1. what a web view must not say or do ---------- */
  def(N, "standalone", true);
  try { delete W.Navigator.prototype.serviceWorker; } catch (e) {}

  /* ---------- 2. share + save a file ---------- */
  function b64(blob) {
    return new Promise(function (ok, no) {
      var r = new FileReader();
      r.onload = function () { ok(String(r.result).replace(/^[^,]*,/, "")); };
      r.onerror = function () { no(err("NotAllowedError", "read")); };
      r.readAsDataURL(blob);
    });
  }
  function safeName(n) { return String(n || "PintsNow").replace(/[^\w.-]+/g, "-").replace(/^[.-]+/, "").slice(-80) || "PintsNow"; }
  function keep(file) {   // a picture → the app's cache folder → its file:// address
    return b64(file).then(function (data) { return P.Filesystem.writeFile({ path: DIR + "/" + safeName(file.name), data: data, directory: "CACHE", recursive: true }); })
      .then(function (r) { return r.uri; });
  }
  var filesOk = !!(P.Share && P.Filesystem), sharing = false;
  function canShare(d) {
    if (!d || !P.Share) return false;
    if (d.files) return filesOk && d.files.length > 0;
    return !!(d.url || d.text || d.title);
  }
  function share(d) {
    if (!canShare(d)) return Promise.reject(new TypeError("share"));
    if (sharing) return Promise.reject(err("InvalidStateError", "share is open"));
    sharing = true;
    return Promise.all([].map.call(d.files || [], keep)).then(function (uris) {
      var o = {};
      ["title", "text", "url"].forEach(function (k) { if (d[k]) o[k] = String(d[k]); });
      if (uris.length) { o.files = uris; delete o.url; if (d.url) o.text = (o.text ? o.text + " " : "") + d.url; }
      return P.Share.share(o);
    }).then(function () { sharing = false; }, function (e) {
      sharing = false;
      throw /cancel/i.test(String((e && e.message) || e)) ? err("AbortError", "share canceled") : e;
    });
  }
  if (P.Share) { def(N, "share", share); def(N, "canShare", canShare); }
  if (P.Filesystem) quiet(P.Filesystem.rmdir({ path: DIR, directory: "CACHE", recursive: true }));   // shared pictures do not stay on the phone

  function download(a) {   // true = taken over
    var href = a.href || "";
    if (!filesOk || !a.hasAttribute("download") || !/^(blob|data):/.test(href)) return false;
    var name = a.getAttribute("download") || "PintsNow.jpg";
    fetch(href).then(function (r) { return r.blob(); })   // starts now: the page may revoke the blob address right after the click
      .then(function (b) { return share({ files: [new File([b], name, { type: b.type })] }); }).catch(function () {});
    return true;
  }
  var realClick = W.HTMLAnchorElement.prototype.click;
  W.HTMLAnchorElement.prototype.click = function () { if (this.isConnected || !download(this)) return realClick.apply(this, arguments); };   // a link outside the page sends no event to document

  /* ---------- 3. pages of the app: Regler, Integritet, Radera ---------- */
  var TITLES = { regler: ["Regler", "Rules"], integritet: ["Integritet", "Privacy"], radera: ["Radera kontot", "Delete account"] }, page = null, ownBack = false;
  function docPage(href) {
    try {
      var u = new URL(href, location.href), m = /\/(regler|integritet|radera)\.html$/.exec(u.pathname);
      return m && (u.origin === location.origin || /^(www\.)?pintsnow\.com$/.test(u.hostname)) ? m[1] : null;
    } catch (e) { return null; }
  }
  function closePage(fromPop) {
    if (!page) return;
    var p = page; page = null; p.remove();
    if (!fromPop && history.state && history.state.pnDoc) { ownBack = true; history.back(); }
  }
  function openPage(name) {
    if (!TITLES[name]) return;
    if (page) { page.querySelector("iframe").contentWindow.location.replace("./" + name + ".html");   // replace: a new src would add a history step, and one back must close
      page.querySelector("b").textContent = title(name); return; }
    page = D.createElement("div"); page.className = "pn-doc"; page.setAttribute("role", "dialog"); page.setAttribute("aria-modal", "true"); page.setAttribute("aria-label", title(name));
    page.style.cssText = "position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:var(--ds-bg,#0a0f1c);color:var(--ds-text,#fff);padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)";
    var bar = D.createElement("div"), t = D.createElement("b"), x = D.createElement("button"), f = D.createElement("iframe");
    bar.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:12px;padding:4px 8px 4px 16px;font:600 17px/24px 'Chakra Petch',system-ui,sans-serif";
    t.textContent = title(name);
    x.type = "button"; x.textContent = en() ? "Done" : "Klar";
    x.style.cssText = "min-width:64px;min-height:44px;border:0;background:transparent;color:var(--ds-amber-t,#ffc24d);font:inherit";
    x.addEventListener("click", function () { closePage(false); });
    f.title = title(name); f.src = "./" + name + ".html"; f.style.cssText = "flex:1;width:100%;border:0;background:transparent";
    f.addEventListener("load", function () {   // links inside the page: another page here, mail and web in the phone's own app
      try { f.contentDocument.addEventListener("click", function (e) { onClick(e, true); }, true); } catch (e2) {}
    });
    bar.appendChild(t); bar.appendChild(x); page.appendChild(bar); page.appendChild(f); D.body.appendChild(page);
    var st = {}, h = history.state || {}; for (var k in h) st[k] = h[k];
    st.pnDoc = 1; history.pushState(st, "");
    x.focus();
  }
  function en() { return !!(W.I18N && W.I18N.lang === "en"); }
  function title(n) { return TITLES[n][en() ? 1 : 0]; }
  W.addEventListener("popstate", function (e) {   // one step back = close the page only; the app's own back logic must not see this step
    if (ownBack) { ownBack = false; e.stopImmediatePropagation(); return; }
    if (page) { e.stopImmediatePropagation(); closePage(true); }
  });

  function onClick(e, inPage) {
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a || e.defaultPrevented) return;
    var d = docPage(a.href);
    if (d) { e.preventDefault(); e.stopPropagation(); openPage(d); return; }
    if (inPage) {
      e.preventDefault();
      var u = new URL(a.href, location.href);
      if (u.origin === location.origin) { if (u.hash && u.pathname === e.target.ownerDocument.location.pathname) { var n = e.target.ownerDocument.getElementById(u.hash.slice(1)); if (n) n.scrollIntoView(); } else closePage(false); }
      else location.href = a.href;   // not the app's address: Capacitor gives it to the phone (mail app, browser)
      return;
    }
    if (download(a)) e.preventDefault();
  }
  D.addEventListener("click", function (e) { onClick(e, false); }, true);

  /* ---------- 4. iPhone: haptics + position ---------- */
  if (ios && P.Haptics) {
    var timers = [];
    def(N, "vibrate", function (p) {
      var list = typeof p === "number" ? [p] : [].slice.call(p || []), at = 0;
      timers.splice(0).forEach(clearTimeout);
      for (var i = 0; i < list.length && i < 9; i += 2) {   // [on, off, on, …] ms → one tap per "on"
        if (list[i] > 0) (function (ms, wait) {
          var hit = function () { quiet(P.Haptics.impact({ style: ms >= 60 ? "HEAVY" : ms >= 25 ? "MEDIUM" : "LIGHT" })); };
          if (wait) timers.push(setTimeout(hit, wait)); else hit();
        })(list[i], at);
        at += (list[i] || 0) + (list[i + 1] || 0);
      }
      return true;
    });
  }
  if (ios && P.Geolocation) (function () {
    var G = P.Geolocation, watches = {}, seq = 0;
    function pos(p) { return { coords: p.coords, timestamp: p.timestamp || Date.now() }; }
    function bad(e) {   // plugin codes (OS-PLUG-GLOC-00xx) → the browser's 1 denied · 2 unavailable · 3 timeout
      var s = String((e && (e.code || "")) + " " + ((e && e.message) || e)), c = /0003|0007|0008|denied|disabled|restricted/i.test(s) ? 1 : /0010|time/i.test(s) ? 3 : 2;
      return { code: c, message: s.trim(), PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 };
    }
    function opt(o) { o = o || {}; var r = { enableHighAccuracy: !!o.enableHighAccuracy, maximumAge: o.maximumAge || 0 }; r.timeout = isFinite(o.timeout) && o.timeout > 0 ? o.timeout : 20000; return r; }
    def(N, "geolocation", {
      getCurrentPosition: function (ok, no, o) { G.getCurrentPosition(opt(o)).then(function (p) { ok(pos(p)); }, function (e) { if (no) no(bad(e)); }); },
      watchPosition: function (ok, no, o) {
        var id = ++seq;
        watches[id] = 1;   // cleared before the native id came = clear it then
        Promise.resolve(G.watchPosition(opt(o), function (p, e) { if (!watches[id]) return; if (p && p.coords) ok(pos(p)); else if (no) no(bad(e)); }))
          .then(function (nid) { if (watches[id]) watches[id] = nid; else quiet(G.clearWatch({ id: nid })); }, function (e) { delete watches[id]; if (no) no(bad(e)); });
        return id;
      },
      clearWatch: function (id) { var nid = watches[id]; delete watches[id]; if (nid && nid !== 1) quiet(G.clearWatch({ id: nid })); }
    });
    var old = N.permissions, q0 = old && old.query ? old.query.bind(old) : null;
    def(N, "permissions", { query: function (d) {
      if (!d || d.name !== "geolocation") return q0 ? q0(d) : Promise.reject(new TypeError("permissions"));
      return G.checkPermissions().then(function (s) { return s.location === "granted" || s.coarseLocation === "granted" ? "granted" : s.location === "denied" ? "denied" : "prompt"; }, function () { return "denied"; })
        .then(function (st) { return { name: "geolocation", state: st, onchange: null, addEventListener: function () {}, removeEventListener: function () {} }; });
    } });
  })();

  /* ---------- 5. Android back + links into the app ---------- */
  // https://pintsnow.com/?join=ABC123 → the same start in the app. Only the start page and only the query (never a #…: it can carry an account secret).
  function route(url) {
    try { var u = new URL(url); return u.protocol === "https:" && /^(www\.)?pintsnow\.com$/.test(u.hostname) && /^\/(index\.html)?$/.test(u.pathname) && u.search.length > 1 ? u.search : ""; } catch (e) { return ""; }
  }
  function go(url) { var q = route(url); if (q) location.replace(location.pathname + q); return !!q; }
  if (P.App) {
    if (os === "android") P.App.addListener("backButton", function (e) { if (e && e.canGoBack) history.back(); else quiet(P.App.minimizeApp()); });
    P.App.addListener("appUrlOpen", function (e) { if (e && e.url) { seen(e.url); go(e.url); } });
    quiet(P.App.getLaunchUrl().then(function (r) { if (r && r.url && seen(r.url)) go(r.url); }));   // cold start from a link: once per start of the app
  }
  function seen(u) { try { if (sessionStorage.getItem("pn.link") === u) return false; sessionStorage.setItem("pn.link", u); return true; } catch (e) { return false; } }

  /* ---------- 6. native push (flag OLNU_CONFIG.NATIVE_PUSH, OFF) ---------- */
  // Needs: the plugin @capacitor/push-notifications, a Firebase project + an APNs key, and a server part (README "Native push").
  // save_push_subscription (live) takes only https:// addresses, so this path uses its own RPC save_native_push. That RPC does not exist yet:
  // the flag stays off until it does. No fake "on" state: every step that fails gives "unsupported" or an error.
  var push = null;
  if (CFG.NATIVE_PUSH === true && P.PushNotifications) (function () {
    var X = P.PushNotifications, state = "default", token = null;
    function map(r) { state = r.receive === "granted" ? "granted" : r.receive === "denied" ? "denied" : "default"; return state; }
    function register() {
      return new Promise(function (ok, no) {
        X.addListener("registration", function (t) { token = t.value; ok(token); });
        X.addListener("registrationError", function (e) { no(new Error((e && e.error) || "registration")); });
        quiet(X.register());
      });
    }
    push = {
      supported: function () { return true; },
      current: function () { return Promise.resolve(token ? { endpoint: token } : null); },
      enable: function (rpc) {
        return X.requestPermissions().then(map).then(function (s) {
          if (s !== "granted") return "denied";
          return register().then(function (t) { return rpc("save_native_push", { p_token: t, p_os: os }); }).then(function (r) { if (r && r.error) throw r.error; return "on"; });
        });
      },
      disable: function (rpc) { var t = token; token = null; return t ? rpc("delete_native_push", { p_token: t }).then(function () { return quiet(X.unregister()); }) : Promise.resolve("off"); },
      resync: function () { return Promise.resolve(); }
    };
    if (!W.Notification) W.Notification = { get permission() { return state; }, requestPermission: function () { return X.requestPermissions().then(map); } };
    quiet(X.checkPermissions().then(map));
    X.addListener("pushNotificationActionPerformed", function (e) { var u = e && e.notification && e.notification.data && e.notification.data.url; if (u) go(new URL(u, "https://pintsnow.com/").href); });
    D.addEventListener("DOMContentLoaded", function () { if (W.PUSH) ["supported", "current", "enable", "disable", "resync"].forEach(function (k) { W.PUSH[k] = push[k]; }); });
  })();

  /* ---------- 7. texts that speak of a browser ---------- */
  D.addEventListener("DOMContentLoaded", function () {
    if (!W.I18N || !W.I18N.add) return;
    var svLoc = ios ? "Öppna iPhonens Inställningar → Appar → PintsNow → Plats → Vid användning av appen." : "Öppna telefonens Inställningar → Appar → PintsNow → Behörigheter → Plats → Tillåt.";
    var enLoc = ios ? "Open iPhone Settings → Apps → PintsNow → Location → While Using the App." : "Open the phone's Settings → Apps → PintsNow → Permissions → Location → Allow.";
    var o = { sv: { flyttWarn: "Koden flyttar ditt konto. Den här telefonen loggas ut.", flyttAskText: "Har du använt PintsNow i webbläsaren eller på en annan telefon? Klistra in flyttkoden, så följer ditt namn och dina grupper med.", notifUnsupported: "Appen kan inte visa notiser än.", inviteText: "Skicka länken eller låt kompisen skanna QR-koden.", inviteShare: "Häng med på PintsNow. Se vem som är ute ikväll.", shareText: function (g) { return "Gå med i " + g + " på PintsNow"; } },
      en: { flyttWarn: "The code moves your account. This phone is logged out.", flyttAskText: "Have you used PintsNow in the browser or on another phone? Paste the transfer code and your name and groups come with you.", notifUnsupported: "The app cannot show notifications yet.", inviteText: "Send the link or let your friend scan the QR code.", inviteShare: "Join me on PintsNow. See who is out tonight.", shareText: function (g) { return "Join " + g + " on PintsNow"; } } };
    ["locHelpIOS", "locHelpChrome", "locHelpSafari", "locHelpFirefox"].forEach(function (k) { o.sv[k] = svLoc; o.en[k] = enLoc; });
    W.I18N.add(o);
  });

  W.PN_NATIVE = { platform: os, plugins: Object.keys(P), openPage: openPage, closePage: closePage, route: route, push: push };
})();
