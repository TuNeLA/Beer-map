/* PintsNow — 🧪 Betaversion (beta channel). CONTRACT "BETAKANAL". Swedish only.
   Like a Chrome/Discord beta channel: the SAME installed app (same URL, same home-screen icon, same storage, same account)
   runs the code of the beta build (OLNU_CONFIG.BETA_URL, made from branch big-update by TuNeLA/pintsnow-beta).
   - The service worker (sw.js) is the launcher. This file only stores the choice and talks to it:
     record {ch: "beta"|"stable", url, at, fell, fellShown} in Cache Storage "olnu-pending" ./__kanal (a worker has no
     localStorage) + message "pn-kanal-set". Then the page reloads.
   - Boot signal: "pn-kanal-alive" when this file runs, "pn-kanal-ok" when app.js has started the modules (mods init).
     No ok in time = the worker goes back to stable by itself (safety net) and the stable app shows a toast.
   - Inställningar (tab Inställningar, section Om & hjälp): switch "Betaversion". social-b S3: always shown in the beta
     (ON). On the test URL itself ("direct") it is shown ON too, but a tap cannot switch: an inline note says why and links
     to the normal app. Hint text max 2 lines (R1-28); the full logging text opens under the row ("Vad loggas?").
   - The version tag at the top is the beta build's own "BETA <sha>" badge (beta/transform.py).
   - ?kanal=stabil: the worker forces stable; this file cleans the URL and says so.
   Public: window.KANAL = { init, settingsSheet, sha, running, direct }. */
(function () {
  "use strict";
  var CFG = window.OLNU_CONFIG || {};
  var KEY = "./__kanal", A = null;
  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function slash(u) { u = String(u || ""); return u && u.charAt(u.length - 1) !== "/" ? u + "/" : u; }
  // Tests on localhost may point to a local beta build (olnu.betaUrl); never on a real address.
  var BETA = slash((LOCAL && lsGet("olnu.betaUrl")) || CFG.BETA_URL || "");
  var direct = !!BETA && location.href.indexOf(BETA) === 0;   // the beta build opened at its own address
  function badge() { return document.getElementById("olnu-beta"); }
  function sha() {
    if (window.PN_BETA) return String(window.PN_BETA).slice(0, 12);
    var b = badge(); return b ? String(b.textContent || "").replace(/^\s*BETA\s*/, "").trim().slice(0, 12) : "";
  }
  function isBetaCode() { return !!(window.PN_BETA || badge()); }
  function running() { return isBetaCode() && !direct; }   // beta code inside the normal app (through the launcher)
  function sw() { try { return navigator.serviceWorker && navigator.serviceWorker.controller; } catch (e) { return null; } }
  function post(msg, wait) {
    var c = sw(); if (!c) return Promise.resolve(false);
    return new Promise(function (ok) {
      var done = false, fin = function (v) { if (!done) { done = true; ok(v); } };
      try {
        var ch = new MessageChannel();
        ch.port1.onmessage = function () { fin(true); };
        c.postMessage(msg, [ch.port2]);
      } catch (e) { try { c.postMessage(msg); } catch (x) {} fin(false); }
      setTimeout(function () { fin(false); }, wait || 1500);
    });
  }
  function readRec() {
    try {
      if (!window.caches) return Promise.resolve(null);
      return caches.open("olnu-pending").then(function (c) { return c.match(KEY); }).then(function (r) { return r ? r.json() : null; }).catch(function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }
  function writeRec(rec) {
    try {
      if (!window.caches) return Promise.resolve();
      return caches.open("olnu-pending").then(function (c) { return c.put(KEY, new Response(JSON.stringify(rec), { headers: { "Content-Type": "application/json" } })); }).catch(function () {});
    } catch (e) { return Promise.resolve(); }
  }
  // Store the choice (cache + worker memory). The worker answers when it has saved it.
  function setRec(rec) {
    return writeRec(rec).then(function () { return post({ type: "pn-kanal-set", rec: rec }, 2000); });
  }
  function toast(m, o) { try { if (A && A.toast) A.toast(m, o || {}); } catch (e) {} }

  /* ---------- boot signals (beta code through the launcher) ---------- */
  if (running()) post({ type: "pn-kanal-alive", sha: sha() }, 500);
  // ?kanal=stabil (the worker already served the stable app): clean the URL
  var forced = /[?&]kanal=stabil\b/.test(location.search || "");
  if (forced) {
    try {
      var q = new URLSearchParams(location.search); q.delete("kanal");
      var qs = q.toString(); history.replaceState(history.state, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
    } catch (e) {}
    if (!sw()) writeRec({ ch: "stable", at: Date.now(), by: "url" });   // no worker yet: nothing else will store it
  }

  /* ---------- Inställningar: switch "Betaversion" ---------- */
  function ic(n) { try { return window.PNI ? window.PNI.svg(n, "pi-lead") : ""; } catch (e) { return ""; } }
  // social-b S3: the normal app (stable) for the note on the test URL. ?kanal=stabil = the worker serves stable there.
  var STABLE = slash(CFG.STABLE_URL || "https://tunela.github.io/Beer-map/docs/");
  var LOGTXT = "I betan loggar vi allt för att förbättra appen: vad du trycker på, menyer, fel, telefontyp och (om du tillåtit platsen) position max 1 gång/min. Sparas 30 dagar. Stäng av i Integritet.";
  function subOf(on) {
    var s = sha();
    if (direct) return I18N.L("Testadressen kör alltid betan, kan inte byta.", "The test address always runs the beta, no switch.");
    if (on && running()) return "Beta" + (s ? " " + s : "") + I18N.L(". Av = vanliga appen, samma konto.", ". Off = the normal app, same account.");
    if (on) return I18N.L("Startar betan nästa gång appen öppnas.", "The beta starts the next time the app opens.");
    return I18N.L("Nya grejer först. Kan ha buggar.", "New things first. Can have bugs.");
  }
  function row(on) {
    var label = document.createElement("span");
    label.innerHTML = ic("sparkle");
    label.appendChild(document.createTextNode(I18N.L("Betaversion", "Beta version")));
    var sm = document.createElement("small"); sm.className = "kn-sub"; sm.textContent = subOf(on); label.appendChild(sm);
    // an inline text link (a <button> gets the 44 px row button height from the sheet rules and breaks the 2 lines)
    var more = document.createElement("a"); more.href = "#"; more.setAttribute("role", "button"); more.className = "kn-more";
    more.textContent = direct ? I18N.L("Varför?", "Why?") : I18N.L("Vad loggas?", "What is logged?"); more.setAttribute("aria-expanded", "false");
    sm.appendChild(document.createTextNode(" ")); sm.appendChild(more);
    var swb = document.createElement("button");
    swb.type = "button"; swb.className = "switch"; swb.setAttribute("role", "switch");
    swb.setAttribute("aria-checked", String(!!on)); swb.setAttribute("aria-label", "Betaversion");
    var r = document.createElement("div"); r.className = "toggle-row pn-kanal"; r.setAttribute("data-kanal", on ? "beta" : "stable");
    if (direct) r.setAttribute("data-kanal-direct", "1");
    r.appendChild(label); r.appendChild(swb);
    // the note under the row (inline, never a dialog): the logging text, or on the test URL why it cannot switch
    // inside the label (a <p> after the row would become a 2-line clamped .ds-item-hint); a tap on it never flips the switch
    var info = document.createElement("span"); info.className = "kn-info"; info.hidden = true;
    info.addEventListener("click", function (e) { e.stopPropagation(); });
    if (direct) {
      info.appendChild(document.createTextNode(I18N.L("Testadressen kan inte byta kanal. Vill du tillbaka? Öppna vanliga appen och stäng av Betaversion där. Samma konto. ", "The test address cannot switch channel. Want to go back? Open the normal app and turn off Beta version there. Same account. ")));
      var a = document.createElement("a"); a.className = "kn-open"; a.href = STABLE + "?kanal=stabil"; a.textContent = I18N.L("Öppna vanliga appen", "Open the normal app");
      info.appendChild(a);
    } else info.textContent = I18N.L(LOGTXT, "In the beta we log everything to make the app better: what you tap, menus, errors, phone type and (if you allowed the place) position at most once a minute. Kept 30 days. Turn it off in Privacy.");
    label.appendChild(info);
    var showInfo = function (v) { info.hidden = !v; more.setAttribute("aria-expanded", String(!!v)); };
    more.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); showInfo(info.hidden); });
    swb.addEventListener("click", function () {
      if (direct) { swb.setAttribute("aria-checked", "true"); showInfo(true); return; }
      if (swb.getAttribute("aria-checked") !== "true") showInfo(true);   // what the beta logs stands under the row before it starts
      flip(swb);
    });
    return r;
  }
  var KN_CSS = ".pn-kanal .kn-sub{display:block}" +
    ".pn-kanal .kn-more{display:inline;font:inherit;color:var(--ds-amber-t,#ffc24d);text-decoration:underline;text-underline-offset:2px;cursor:pointer}" +
    "#sheet-body .pn-kanal .kn-info{display:block;margin:var(--ds-2,8px) 0 0;font-size:var(--ds-fs-14,14px);line-height:var(--ds-lh-14,20px);font-weight:400;color:var(--ds-muted,#9aa6bd)}" +
    ".pn-kanal .kn-info[hidden]{display:none}.pn-kanal .kn-info .kn-open{display:inline-block;margin-top:var(--ds-1,4px);color:var(--ds-amber-t,#ffc24d);font-weight:600}";
  function css() { if (document.getElementById("kn-css")) return; var c = document.createElement("style"); c.id = "kn-css"; c.textContent = KN_CSS; document.head.appendChild(c); }
  var busy = false;
  function flip(swb) {
    if (busy) return;
    var on = swb.getAttribute("aria-checked") === "true";
    if (!sw()) { toast("Betan går att slå på när appen har laddat klart. Försök igen om en stund.", { err: true, ms: 6000 }); return; }
    busy = true; swb.disabled = true;
    var undo = function (msg) { busy = false; swb.disabled = false; swb.setAttribute("aria-checked", String(on)); if (msg) toast(msg, { err: true, ms: 6000 }); };
    swb.setAttribute("aria-checked", String(!on));
    if (on) {   // → stable
      remember(false);
      setRec({ ch: "stable", at: Date.now(), by: "user" }).then(function () {
        try { if (window.caches) caches.delete("olnu-beta"); } catch (e) {}
        toast("Du kör vanliga versionen. Laddar om…", { ms: 3000 });
        setTimeout(function () { location.reload(); }, 600);
      });
      return;
    }
    // → beta: only when the beta build answers (else the user would get the safety net at once)
    var ac = typeof AbortController === "function" ? new AbortController() : null;
    var tm = setTimeout(function () { try { if (ac) ac.abort(); } catch (e) {} }, 8000);
    fetch(BETA + "index.html", { mode: "cors", credentials: "omit", cache: "no-store", signal: ac ? ac.signal : undefined }).then(function (r) {
      clearTimeout(tm);
      if (!r.ok) throw new Error("beta " + r.status);
      return r.text();
    }).then(function (html) {
      if (!/id="olnu-beta"/.test(html)) throw new Error("not a beta");
      return setRec({ ch: "beta", url: BETA, at: Date.now(), by: "user" }).then(function (saved) {
        if (!saved) { undo(I18N.L("Det gick inte att slå på betan. Uppdatera appen och försök igen.", "Could not turn on the beta. Update the app and try again.")); return writeRec({ ch: "stable", at: Date.now() }); }
        toast(I18N.L("Startar betan…", "Starting the beta…"), { ms: 4000 });   // the page loads again after 0.6 s: nobody read the 17 words about the log. They stand under the row (showInfo) and in the note of the beta
        setTimeout(function () { location.reload(); }, 600);
      });
    }).catch(function () { clearTimeout(tm); undo(I18N.L("Betan går inte att nå just nu. Försök igen senare.", "The beta cannot be reached right now. Try again later.")); });
  }
  function settingsSheet(body) {
    if (!BETA || !body || body.querySelector(".pn-kanal")) return;
    // S3: inside the beta (launcher or the test URL) the row is ALWAYS shown, ON. The stable app needs a worker to switch.
    if (!running() && !direct && (!("serviceWorker" in navigator) || !window.caches)) return;
    css();
    var r = row(running() || direct);
    body.appendChild(r);
    if (direct) return;
    readRec().then(function (rec) {   // the stored choice (beta may be chosen but not running: offline, safety net)
      var on = running() || !!(rec && rec.ch === "beta");
      var swb = r.querySelector(".switch"); if (swb && !busy) swb.setAttribute("aria-checked", String(on));
      r.setAttribute("data-kanal", on ? "beta" : "stable");
      var sm = r.querySelector(".kn-sub"); if (sm && sm.firstChild && sm.firstChild.nodeType === 3) sm.firstChild.nodeValue = subOf(on);
    });
  }

  /* ---------- after start ---------- */
  function init(api) {
    A = api;
    if (running()) { remember(true); setTimeout(function () { post({ type: "pn-kanal-ok", sha: sha() }, 1500); }, 0); return; }
    if (direct) return;
    if (forced) { remember(false); setTimeout(function () { toast("Du kör vanliga versionen.", { ms: 4000 }); }, 1200); return; }
    // I-168: the choice "beta" stays until the user turns it off. The worker may pause it after a slow start; say it once.
    readRec().then(function (rec) {
      var lost = rec ? rec.ch === "stable" && /^(timeout|crash)$/.test(rec.by || "") : lsGet("olnu.kanal") === "beta";
      if (lost && BETA) {   // turned off by the old safety net, or the phone cleaned the record: on again from the next start
        writeRec({ ch: "beta", url: BETA, at: Date.now(), by: "restore", rest: 1 });   // storage only: this page keeps its stable files
        return;
      }
      if (!rec || !rec.fell || rec.fellShown) return;
      rec.fellShown = Date.now();
      writeRec(rec);
      var txt = I18N.L("Betan startade inte i tid. Du kör vanliga versionen nu. Betan är kvar på och provas igen.", "The beta did not start in time. You run the normal version now. The beta stays on and is tried again.");
      setTimeout(function () { toast(txt, { err: true, ms: 8000, id: "kanal" }); }, 1500);
    });
  }
  // a copy of the choice in localStorage: a phone can clean Cache Storage alone
  function remember(on) { try { if (on) localStorage.setItem("olnu.kanal", "beta"); else localStorage.removeItem("olnu.kanal"); } catch (e) {} }

  window.KANAL = { init: init, settingsSheet: settingsSheet, sha: function () { return isBetaCode() ? sha() : ""; }, running: running, direct: function () { return direct; } };
})();
