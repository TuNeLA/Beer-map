/* PintsNow — PICKUP (I-170, owner 26 Dec 2026: "When I order a cab to my place I find the number, but what is my location?
   It has to be very clear: this is the location that you're at"). PN.pickup. Styles: pickup-here.css (prefix pu-).
   One card: the words to SAY to the taxi or to 112. Line 1 small "Säg till taxin:", line 2 very big "Fredsgatan 12, Ludvika",
   line 3 "vid Pitchers". It stays on top while the numbers scroll. Under it: a small map with "Flytta nålen", copy, send.
   Rules:
   - Never a wrong certain address. GPS <= 25 m = plain; 26-100 m = "Ungefär här"; > 100 m = no house number and no pin,
     only "Nära <gatan>" (> 300 m: only the town). A house number that Mapbox itself is unsure of (interpolated, or its
     point is far from me) gets the same warning. No number found = the street and "Husnumret saknas".
   - My check-in (when the phone is near it) = the bar's name first + the address of the bar's own position. Else "vid X"
     when a bar or place from our own list is within 40 m.
   - Position: asked when the card opens (a kept fix < 10 min shows at once, marked as old, until the new one is here).
     Nothing runs in the background. After a phone call the card is unchanged (you see what you said); > 5 min = asked again.
   - Address: Mapbox Geocoding v6 reverse, TEMPORARY results: they live only in this card's memory (Mapbox: temporary results
     may not be cached). Asked when the card opens, when a new fix is > 15 m away, and when the pin was moved.
     No token, offline or an error = our own data: nearest bar + town + coordinates, no network.
   - Map: ONE Mapbox static picture (with Mapbox's own logo and credits). The light "streets" style on purpose, in a dark
     app: compared on the real map of Ludvika (CI, 27 Dec) it is the only one that shows Pitchers, Stadshotellet, Apoteket and the
     walking streets at this size; the dark styles show one grey road and no names. No second live map: the battery is often low.
   - Nobody else sees any of this (no call to our server), so it is the same in Hemzon and Spökläge.
   Public: PN.pickup = { into(host, mode, before), mode(m), text(), parse, tell } ; mode "taxi" | "sos". */
(function () {
  "use strict";
  var W = window, U = W.U, PN = W.PN = W.PN || {};
  var REV = "https://api.mapbox.com/search/geocode/v6/reverse", IMG = "https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/";
  var OLD_MS = 10 * 60e3, NOW_MS = 30e3, KEEP_MS = 3 * 60e3, AWAY_MS = 5 * 60e3, BAR_M = 40, Z = 16, M_DEG = 111319.5;
  var cur = null;

  function sv() { return !W.I18N || W.I18N.lang !== "en"; }
  function L(s, e) { return sv() ? s : e; }
  function ic(n) { try { return W.PNI ? W.PNI.svg(n, "") : ""; } catch (e) { return ""; } }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function btn(cls, icon, text, fn) {
    var b = el("button", cls); b.type = "button";
    b.innerHTML = ic(icon); b.appendChild(el("span", "", text)); b.addEventListener("click", fn); return b;
  }
  function word(b, icon, text) { b.innerHTML = ic(icon); b.appendChild(el("span", "", text)); }
  function num(x) { return typeof x === "number" && isFinite(x); }
  function dist(a, b) { return U.haversine(a.lat, a.lng, b.lat, b.lng); }
  function off() { return navigator.onLine === false; }
  function token() {
    var t = ""; try { t = (W.OLNU_CONFIG && W.OLNU_CONFIG.MAPBOX_TOKEN) || localStorage.getItem("olnu.mbToken") || (W.mapboxgl && W.mapboxgl.accessToken) || ""; } catch (e) {}
    return /^pk\./.test(t) ? t : "";
  }

  /* ---------- pure logic (tests/unit/r-taxi.test.mjs) ---------- */
  // Mapbox reverse answer → { full "Fredsgatan 12", street "Fredsgatan", nr true|false, sure, town }
  function parse(j, at) {
    var a = null, s = null, town = "", locality = "";
    ((j && j.features) || []).forEach(function (f) {
      var p = f.properties || {}, c = p.context || {};
      if (p.feature_type === "address" && !a) a = f;
      if (p.feature_type === "street" && !s) s = f;
      town = town || (p.feature_type === "place" ? p.name : c.place && c.place.name) || "";
      locality = locality || (p.feature_type === "locality" ? p.name : c.locality && c.locality.name) || "";
    });
    var out = { full: "", street: s && s.properties.name || "", nr: false, sure: false, town: String(town || locality).replace(/\s+kommun$/i, "") };
    if (!a) return out;
    var ap = a.properties, ca = (ap.context && ap.context.address) || {}, g = (a.geometry && a.geometry.coordinates) || [];
    var acc = String((ap.coordinates && ap.coordinates.accuracy) || ""), d = num(+g[1]) && g.length > 1 ? U.haversine(at.lat, at.lng, +g[1], +g[0]) : 1e9;
    var full = String(ap.name || ""), street = ca.street_name || full.replace(/\s+\d+\s?[a-z]?$/i, "");
    if (d <= 60 && /\d/.test(full)) { out.full = full; out.nr = true; out.street = street; out.sure = d <= 30 && /^(rooftop|parcel|point)$/.test(acc); }
    else if (!out.street && d <= 150) out.street = street;
    return out;
  }
  // What to say. o = { acc, moved, old, net "ok|busy|off|fail", res (parse), spot {name, d}, ci {name, only}, town }
  // → { level "exact|about|rough|none", name, line, near, warn, coords (true = the coordinates help here) }
  function tell(o) {
    var r = o.res || {}, town = r.town || o.town || "", good = !!(o.moved || o.ci), warn = "", name = o.ci ? o.ci.name : "", near = "";
    var level = good ? "exact" : !num(o.acc) || o.acc > 100 ? "rough" : o.acc > 25 ? "about" : "exact", main = "";
    var by = o.spot && !o.ci && level !== "rough" ? o.spot : null;
    if (level === "rough") main = r.street && num(o.acc) && o.acc <= 300 ? L("Nära ", "Near ") + r.street : "";
    else if (r.nr) { main = r.full; if (!r.sure) level = "about"; }
    else if (r.street) { main = r.street; level = "about"; warn = "nonum"; }
    else if (by) { main = (by.d <= BAR_M ? L("Vid ", "At ") : L("Nära ", "Near ")) + by.name; level = "about"; }
    if (by && r.street && by.d <= BAR_M) near = L("vid ", "at ") + by.name;
    var line = [main, town].filter(Boolean).join(", ");
    if (!line && !name) level = "none";
    if (o.old) warn = "old";
    else if (o.net === "off") warn = "off";
    else if (o.net === "busy" && !r.street) warn = "busy";
    else if (o.net === "fail" && !r.street) warn = "fail";
    else if (o.ci && o.ci.only) warn = "ci";
    else if (!warn && level === "about") warn = "about";
    else if (level === "rough") warn = "rough";
    return { level: level, name: name, line: line, near: near, warn: warn, coords: (good || (num(o.acc) && o.acc <= 100)) && !r.nr };
  }
  function warnText(k) {
    return { about: L("Ungefär här. Kolla skylten på huset.", "About here. Check the sign on the house."),
      rough: L("Vi vet bara ungefär. Kolla gatuskylten.", "We only know roughly. Check the street sign."),
      nonum: L("Husnumret saknas. Kolla skylten på huset.", "No house number. Check the sign on the house."),
      ci: L("Enligt din incheckning. Kolla skylten om du har gått vidare.", "From your check-in. Check the sign if you have moved on."),
      old: L("Här var du nyss. Letar efter var du är nu …", "You were here just now. Finding where you are …"),
      off: L("Inget nät. Kolla gatuskylten och säg gatan också.", "No network. Check the street sign and say the street too."),
      fail: L("Gatan gick inte att hämta. Kolla gatuskylten.", "Could not get the street. Check the street sign."),
      busy: L("Hämtar adressen …", "Getting the address …") }[k] || "";
  }

  /* ---------- where am I ---------- */
  function spotAt(p) {
    try {
      var r = W.BARS.around(p.lat, p.lng, 300), l = r.bars.concat(r.places).sort(function (a, b) { return a.d - b.d; })[0];
      return l ? { name: String(l.bar.name), d: l.d } : null;
    } catch (e) { return null; }
  }
  // my check-in, unless a fix says that I am somewhere else. only = nothing but the check-in says it
  function checkin(c) {
    var ci = null, f = c.moved ? null : c.fix;
    if (c.moved) return null;
    try { ci = PN.myCheckin ? PN.myCheckin() : null; } catch (e) {}
    if (!ci || !ci.name) return null;
    if (!f) return { name: ci.name, lat: +ci.lat, lng: +ci.lng, only: true };
    var d = dist(f, ci), rough = !num(f.acc) || f.acc > 100;
    if (d > (rough ? Math.min(f.acc || 0, 1000) : Math.max(60, f.acc))) return null;
    return { name: ci.name, lat: +ci.lat, lng: +ci.lng, only: rough };
  }
  function point(c) { return c.moved || checkin(c) || c.fix; }
  function townAt(p) { try { return PN.towns && PN.towns.areaNow ? PN.towns.areaNow(p.lat, p.lng) : ""; } catch (e) { return ""; } }
  function hint() {   // only for the town name when there is no fix at all
    try { var l = (PN.s && PN.s.lastLoc) || U.ls.getJSON("olnu.lastFix", null); return l && num(+l.lat) && num(+l.lng) ? l : null; } catch (e) { return null; }
  }
  function kept() {
    var l = W.FASTPOS && W.FASTPOS.last, k = l && l.pos && l.pos.coords;
    return k && Date.now() - l.at < OLD_MS ? { lat: k.latitude, lng: k.longitude, acc: k.accuracy, at: l.at, old: Date.now() - l.at > NOW_MS } : null;
  }
  function live(c) { return c === cur && c.root.isConnected; }
  function perm() {
    try { return navigator.permissions.query({ name: "geolocation" }).then(function (s) { return s.state; }, function () { return ""; }); } catch (e) { return Promise.resolve(""); }
  }
  function locate(c, tapped) {
    c.pos = "wait"; paint(c);
    perm().then(function (s) {
      if (!live(c)) return;
      var before = false; try { before = !!c.fix || U.ls.get("olnu.locOk", "") === "1"; } catch (e) {}
      if (s === "denied") { c.pos = "denied"; paint(c); }
      else if (s === "prompt" && !before && !tapped) { c.pos = "ask"; paint(c); }   // say why first, the phone asks after the tap
      else ask(c, 0);
    });
  }
  function ask(c, n) {
    var g = navigator.geolocation;
    if (!g) { c.pos = "fail"; paint(c); return; }
    g.getCurrentPosition(function (p) {
      if (!live(c)) return;
      var k = p.coords, f = { lat: k.latitude, lng: k.longitude, acc: k.accuracy, at: Date.now(), old: false };
      if (!c.fix || c.fix.old || f.acc <= c.fix.acc + 5) c.fix = f;
      if (c.carried) { c.carried = false; if (c.moved && f.acc <= 100 && dist(f, c.moved) > 150) c.moved = null; }   // I have left the spot since
      c.pos = "ok";
      try { U.ls.set("olnu.locOk", "1"); } catch (e) {}
      update(c);
      if (c.fix.acc > 25 && n < 2) ask(c, n + 1);   // the first GPS answer is often coarse
    }, function (e) {
      if (!live(c)) return;
      if (e && e.code === 1) { c.pos = "denied"; c.fix = null; }
      else if (!c.fix || c.fix.old) { c.pos = "fail"; if (c.fix) { c.fix.old = false; c.fix.acc = Math.max(c.fix.acc || 0, 101); } }   // an old place is only rough
      update(c);
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  }

  /* ---------- the address ---------- */
  function update(c) { address(c); picture(c); paint(c); }
  function address(c) {
    var p = point(c), t = token();
    if (!p) { c.res = null; c.resAt = null; return; }
    if (c.resAt && dist(c.resAt, p) <= (c.moved ? 3 : 15) && (c.res || c.net === "busy")) return;
    c.res = null; c.resAt = { lat: p.lat, lng: p.lng };
    if (off()) { c.net = "off"; return; }
    if (!t) { c.net = "fail"; return; }
    c.net = "busy";
    var my = ++c.seq, ac = W.AbortController ? new AbortController() : null, tm = setTimeout(function () { try { ac.abort(); } catch (e) {} }, 8000);
    fetch(REV + "?longitude=" + p.lng.toFixed(6) + "&latitude=" + p.lat.toFixed(6) + "&language=sv&types=address,street,locality,place&access_token=" + encodeURIComponent(t),
      { credentials: "omit", signal: ac ? ac.signal : undefined }).then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); })
      .then(function (j) { done(parse(j, p), "ok"); }, function () { done(null, off() ? "off" : "fail"); });
    function done(res, net) { clearTimeout(tm); if (my !== c.seq) return; c.res = res; c.net = net; if (live(c)) paint(c); }
  }
  function said(c) {   // the plain sentence for copy / send
    var v = c.view; if (!v || v.level === "none") return "";
    return [v.name, v.line].filter(Boolean).join(", ") + (v.near ? " (" + v.near + ")" : "");
  }
  function coordText(c) { var p = point(c); return p ? p.lat.toFixed(5) + ", " + p.lng.toFixed(5) : ""; }

  /* ---------- the picture map ---------- */
  function mpp(m) { return 40075016.7 * Math.cos(m.lat * Math.PI / 180) / (512 * Math.pow(2, m.z)); }
  function picture(c) {
    var p = point(c), t = token();
    if (!p || !t || c.flat || off() || c.edit === "drag") return;
    var wide = c.top.offsetWidth;
    if (!wide) { if (c.tries++ < 40) setTimeout(function () { if (live(c)) picture(c); }, 50); return; }   // the sheet is built before it is shown
    var acc = c.moved || checkin(c) ? 0 : num(c.fix.acc) ? c.fix.acc : 1000, z = Z;
    if (acc > 40) z = Math.max(10, Math.min(Z, Math.log(40075016.7 * Math.cos(p.lat * Math.PI / 180) * 65 / (512 * acc)) / Math.LN2));   // the whole circle is in the picture
    z = Math.round(z * 10) / 10;
    var w = Math.min(1000, Math.round(wide)), at = c.pic || c.want;
    if (at && at.w === w && at.z === z && dist(at, p) < 5) { marks(c, acc); return; }
    var want = c.want = { lat: p.lat, lng: p.lng, z: z, w: w }, im = new Image();
    im.alt = L("Karta över platsen", "Map of the place"); im.className = "pu-img"; im.draggable = false;
    im.onload = function () {
      if (c.want !== want || c.edit === "drag") return;
      var o = c.map.querySelector(".pu-img"); if (o) o.remove();
      c.map.insertBefore(im, c.map.firstChild); c.pic = want; c.want = null; c.map.classList.remove("pu-bad"); marks(c); paint(c);
    };
    im.onerror = function () { if (c.want === want) { c.want = null; if (!c.pic) c.map.classList.add("pu-bad"); paint(c); } };
    im.src = IMG + p.lng.toFixed(5) + "," + p.lat.toFixed(5) + "," + z + "/" + w + "x" + c.h + "@2x?access_token=" + encodeURIComponent(t);
  }
  // the pin and the blue accuracy circle. A rough place (> 100 m) has a circle and NO pin (app rule: never an exact pin of a rough fix)
  function marks(c) {
    var m = c.pic, p = point(c); if (!m || !p || c.edit === "drag") return;
    var sure = !!(c.moved || checkin(c)), acc = sure ? 0 : num(c.fix.acc) ? c.fix.acc : 1000, k = M_DEG / mpp(m);
    c.pin.hidden = !(sure || acc <= 100 || c.edit);
    put(c, m.w / 2 + (p.lng - m.lng) * k * Math.cos(m.lat * Math.PI / 180), c.h / 2 - (p.lat - m.lat) * k);
    var r = acc > 25 ? acc / mpp(m) : 0; c.ring.hidden = !r;
    c.ring.style.cssText = "left:" + c.xy.x + "px;top:" + c.xy.y + "px;width:" + 2 * r + "px;height:" + 2 * r + "px";
  }
  function put(c, x, y) { c.xy = { x: x, y: y }; c.pin.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)"; }
  function drop(c) {
    var m = c.pic, k = mpp(m) / M_DEG; c.edit = "on";
    c.moved = { lat: m.lat - (c.xy.y - c.h / 2) * k, lng: m.lng + (c.xy.x - m.w / 2) * k / Math.cos(m.lat * Math.PI / 180) };
    update(c);
  }
  function wire(c) {
    var d = null, box = c.map, kt = 0;
    function clamp(v, hi) { return Math.max(10, Math.min(hi - 10, v)); }
    function rel(e) { var r = box.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    box.addEventListener("pointerdown", function (e) {
      if (!c.edit || !c.pic || e.button > 0 || (e.target.closest && e.target.closest(".pu-move, .pu-back"))) return;
      var q = rel(e); d = { id: e.pointerId, q: q, on: !!e.target.closest(".pu-pin"), x: c.xy.x, y: c.xy.y, far: false };
      c.want = null; try { box.setPointerCapture(e.pointerId); } catch (x) {}
    });
    box.addEventListener("pointermove", function (e) {
      if (!d || e.pointerId !== d.id) return;
      var q = rel(e), dx = q.x - d.q.x, dy = q.y - d.q.y;
      if (!d.far && Math.abs(dx) + Math.abs(dy) < 6) return;
      d.far = true; c.edit = "drag"; c.pin.classList.add("pu-up"); c.ring.hidden = true;
      put(c, clamp(d.x + dx, c.pic.w), clamp(d.y + dy, c.h));   // from anywhere: the finger does not have to cover the pin
    });
    function up(e) {
      if (!d || e.pointerId !== d.id) return;
      var s = d; d = null; c.pin.classList.remove("pu-up");
      if (e.type === "pointercancel") { c.edit = "on"; marks(c); return; }
      if (!s.far) { if (s.on) return; put(c, clamp(s.q.x, c.pic.w), clamp(s.q.y, c.h)); }
      drop(c);
    }
    box.addEventListener("pointerup", up); box.addEventListener("pointercancel", up);
    c.pin.addEventListener("keydown", function (e) {
      var v = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.key];
      if (!v || !c.edit || !c.pic) return;
      e.preventDefault(); c.edit = "drag"; put(c, clamp(c.xy.x + v[0], c.pic.w), clamp(c.xy.y + v[1], c.h));
      clearTimeout(kt); kt = setTimeout(function () { if (live(c)) drop(c); }, 600);
    });
  }

  /* ---------- the card ---------- */
  function build(c) {
    var r = c.root = el("section", "pu"), top = c.top = el("div", "pu-top");
    r.setAttribute("aria-label", L("Du är här", "You are here"));
    c.lab = el("p", "pu-lab"); c.say = el("div", "pu-say"); c.say.setAttribute("aria-live", "polite");
    c.name = el("p", "pu-name"); c.line = el("p", "pu-line"); c.near = el("p", "pu-near");
    [c.name, c.line, c.near].forEach(function (n) { c.say.appendChild(n); });
    c.coord = el("p", "pu-coord"); c.warn = el("p", "pu-warn"); c.warn.innerHTML = '<span class="pu-warn-i">' + ic("warn") + "</span>"; c.warnT = c.warn.appendChild(el("span")); c.help = el("p", "pu-help");
    c.go = btn("btn pu-go", "locate", "", function () { c.fix = null; c.moved = null; locate(c, true); });
    [c.lab, c.say, c.coord, c.warn, c.help, c.go].forEach(function (n) { top.appendChild(n); });
    c.map = el("div", "pu-map"); c.map.setAttribute("data-nodrag", ""); c.map.style.height = c.h + "px";
    c.ring = el("span", "pu-ring"); c.ring.hidden = true;
    c.pin = el("button", "pu-pin"); c.pin.type = "button"; c.pin.innerHTML = '<span class="pu-pin-i">' + ic("pin") + "</span>"; c.pin.hidden = true;
    c.pin.setAttribute("aria-label", L("Nålen. Flytta med piltangenterna.", "The pin. Move it with the arrow keys."));
    c.tip = el("span", "pu-tip"); c.move = btn("btn pu-move", "pin", "", function () { c.edit = c.edit ? false : "on"; marks(c); paint(c); });
    c.back = btn("btn pu-back", "locate", L("Till min plats", "To my place"), function () { c.moved = null; c.edit = false; update(c); });
    [c.ring, c.pin, c.tip, c.back, c.move].forEach(function (n) { c.map.appendChild(n); });
    var acts = c.acts = el("div", "pu-acts");
    c.copy = btn("btn", "copy", L("Kopiera adressen", "Copy the address"), function () { var s = said(c); if (s && PN.copyText) PN.copyText(s); });
    acts.appendChild(c.copy);
    if (navigator.share) acts.appendChild(c.send = btn("btn", "share", L("Skicka platsen", "Send the place"), function () { send(c); }));
    [top, c.map, acts].forEach(function (n) { r.appendChild(n); });
    wire(c);
  }
  function send(c) {
    var s = said(c), p = c.view.level !== "rough" && point(c); if (!s) return;
    var t = L("Jag är här: ", "I am here: ") + s + (p ? "\nhttps://www.google.com/maps/search/?api=1&query=" + p.lat.toFixed(5) + "," + p.lng.toFixed(5) : "");
    try { navigator.share({ text: t }).catch(function () {}); } catch (e) {}
  }
  // the big line: "Fredsgatan 12," stays together on one line when it fits (span .pu-nr), so the number never stands alone
  function say(n, text) {
    if (n.textContent === text) return;
    var m = /^(.*?)(\S+ \d+\s?[a-z]?(?:,|$))(.*)$/i.exec(text); n.textContent = m ? m[1] : text; n.hidden = !text;
    if (m) { n.appendChild(el("span", "pu-nr", m[2])); n.appendChild(document.createTextNode(m[3])); }
  }
  function set(n, text) { if (n.textContent !== text) n.textContent = text; n.hidden = !text; }
  function view(c) {
    var p = point(c), ci = checkin(c), f = c.moved ? null : c.fix, h = p || hint();
    return tell({ acc: f ? f.acc : null, moved: !!c.moved, old: !!(f && f.old && c.pos === "wait" && !ci), net: p ? c.net : "", res: c.res,
      spot: p ? spotAt(p) : null, ci: ci, town: h ? townAt(h) : "" });
  }
  function locHelp() {
    var t = W.I18N && W.I18N.t, ua = navigator.userAgent || ""; if (!t) return "";
    if (W.OLNU_SHELL) return L("Öppna telefonens inställningar, välj PintsNow och tillåt plats.", "Open the phone's settings, choose PintsNow and allow location.");
    return t(U.isIOS() ? "locHelpIOS" : /Firefox/i.test(ua) ? "locHelpFirefox" : /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg/i.test(ua) ? "locHelpSafari" : "locHelpChrome");
  }
  function paint(c) {
    var v = c.view = view(c), p = point(c), none = !p, wait = none && c.pos === "wait", sos = c.mode === "sos";
    var shut = none && (c.pos === "denied" || c.pos === "ask"), fail = none && c.pos === "fail";
    c.seen = Date.now();
    set(c.lab, none ? L("Din plats", "Your place") : sos ? L("Säg till 112:", "Say to 112:") : L("Säg till taxin:", "Say to the taxi:"));
    set(c.name, none ? "" : v.name);
    say(c.line, wait ? L("Letar upp var du är …", "Finding where you are …") : shut ? L("Slå på plats så visar vi adressen", "Turn on location and we show the address") :
      fail || v.level === "none" ? L("Vi hittar inte var du är", "We cannot find where you are") : v.line);
    set(c.near, none ? "" : v.near);
    set(c.coord, !none && (v.coords || (sos && v.level !== "rough")) ? L("Koordinater: ", "Coordinates: ") + coordText(c) : "");
    set(c.warnT, none ? "" : warnText(v.warn)); c.warn.hidden = c.warnT.hidden; c.warn.firstChild.hidden = v.warn === "busy" || v.warn === "old";
    set(c.help, c.pos === "denied" && none ? locHelp() : c.pos === "ask" && none ? L("Ingen annan i appen ser den här.", "Nobody else in the app sees it here.") :
      fail ? L("Kolla gatuskylten och säg gatan, numret och orten.", "Check the street sign. Say the street, the number and the town.") : "");
    c.go.hidden = !(shut || fail || (c.pos === "fail" && !c.moved)); word(c.go, "locate", c.pos === "ask" ? L("Slå på plats", "Turn on location") : L("Försök igen", "Try again"));
    c.top.classList.toggle("pu-quiet", none || v.warn === "old"); c.top.classList.toggle("pu-unsure", !none && (v.level === "rough" || v.level === "about" || v.warn === "ci"));
    c.top.classList.toggle("pu-long", (c.name.textContent + c.line.textContent).length > 34);
    c.map.hidden = (none && !wait) || c.flat || !token() || (off() && !c.pic) || c.map.classList.contains("pu-bad");   // while it looks: the empty box keeps the place, so the call button does not jump
    c.map.classList.toggle("pu-edit", !!c.edit);
    c.move.hidden = !c.pic; word(c.move, c.edit ? "check" : "pin", c.edit ? L("Klart", "Done") : L("Flytta nålen", "Move the pin"));
    c.pin.tabIndex = c.edit ? 0 : -1; set(c.tip, c.edit && !c.moved ? L("Dra nålen dit du står", "Drag the pin to where you stand") : "");
    c.back.hidden = !c.moved; c.acts.hidden = (none && !wait) || (!none && v.level === "none"); c.copy.disabled = none; if (c.send) c.send.disabled = none;
    // long text on a small screen: the card then scrolls away like the rest, the numbers must stay reachable
    var s = c.root.parentNode; if (s && s.clientHeight) c.top.classList.toggle("pu-free", c.top.offsetHeight > innerHeight * 0.42);
  }
  function mode(m) { if (cur && cur.mode !== m) { cur.mode = m; if (cur.root.isConnected) paint(cur); } }
  // Put the card in host (before a child; null = last; nothing = first). A card that is already on this sheet stays and only takes the mode.
  function into(host, m, before) {
    var up = host.closest ? host.closest("#sheet-body, .bh-ov") || host : host;
    if (cur && cur.root.isConnected && up.contains(cur.root)) { mode(m || "taxi"); return cur.root; }
    var old = cur && Date.now() - cur.seen < KEEP_MS ? cur : null, k = kept();
    if (!k && old && old.fix) { k = old.fix; k.old = Date.now() - k.at > NOW_MS; }
    var c = cur = { mode: m || "taxi", fix: k || null, moved: old && old.moved, carried: true, res: old && old.res, resAt: old && old.resAt && old.res ? old.resAt : null, net: old && old.res ? old.net : "", seq: 0, tries: 0, h: innerHeight <= 700 ? 96 : 160,   // a small phone: the call button must be on the first screen
      pos: "wait", edit: false, pic: null, want: null, xy: { x: 0, y: 0 }, view: null };
    c.flat = !!(up.classList && up.classList.contains("bh-ov"));   // Hem-läge: no map, its big buttons and Ring 112 must fit on one screen
    build(c); host.insertBefore(c.root, before === undefined ? host.firstChild : before);
    update(c); locate(c);
    try { if (PN.towns) PN.towns.ready().then(function () { if (live(c)) paint(c); }); } catch (e) {}
    var p = point(c) || hint();
    try { if (p && W.BARS.ensurePlacesP) W.BARS.ensurePlacesP(p.lat, p.lng, 0.5, 2500).then(function () { if (live(c)) paint(c); }); } catch (e) {}
    return c.root;
  }
  W.addEventListener("online", function () { var c = cur; if (c && live(c) && !c.res) { c.resAt = null; update(c); } });
  W.addEventListener("offline", function () { var c = cur; if (c && live(c) && !c.res) { c.net = "off"; paint(c); } });
  // back in the app with the card still open: a short call changes nothing; after 5 min the place is asked for again
  document.addEventListener("visibilitychange", function () {
    var c = cur; if (document.hidden || !c || !live(c) || c.moved || !c.fix || Date.now() - c.fix.at < AWAY_MS) return;
    c.fix.old = true; locate(c);
  });
  // the 112 row and the SOS row on the same sheet: the card then speaks to 112 (and shows the coordinates)
  document.addEventListener("click", function (e) {
    var t = cur && cur.root.isConnected && e.target && e.target.closest && e.target.closest("a[href^='tel:'], .hs-sosrow");
    if (t) mode(/^tel:(?!112$)/.test(t.getAttribute("href") || "") ? "taxi" : "sos");
  }, true);

  PN.pickup = { into: into, mode: mode, text: function () { return cur ? said(cur) : ""; }, parse: parse, tell: tell, _state: function () { return cur; } };
})();
