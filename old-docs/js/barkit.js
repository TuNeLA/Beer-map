/* PintsNow — BARKIT (lane bars, 1 Jan 2027): the small parts that the bar card, the search and the event pages share.
   PN.barkit = { short(name), mins(m), dir(place, metres), face(el, name), ics(event), saveIcs(event), tel(phone), week(bar), weekHTML(bar) }.
   No window global, no hook.
   - short: ONE rule for a bar's name where the room is small: the name on the sign ("La Parma Pub & Restaurang" → "La Parma",
     "Lobbybaren (Grand Hotel Elektra)" → "Lobbybaren"). Never "Restaur…". The same rule as under the faces on the map (js/bordet.js).
   - dir: the way there in the phone's own map app. Up to 2 km on foot; farther away by bus or train. Never by car from us: people drink there.
   - week: the hours of the whole week, equal days together ("mån–tor 11:00–22:00"), today marked (js/barinfo.js shows it in Mer).
   - face: a friend's own character in a small round face; the letter stays when he has none.
   - ics: a calendar file that is made on the phone. Nothing is sent anywhere. */
(function () {
  "use strict";
  var W = window, D = document, WALK_M = 2000;
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }

  /* ---------- the name on the sign ---------- */
  var KIND = "(?:pub|bar|restaurang|restaurant|krog|kök|kitchen|matsal|kafé|café|cafe|grill|pizzeria|nattklubb|nightclub|ölhall|vinbar|steakhouse|lounge)";   // i18n: keys
  var PAIR = new RegExp("[\\s,]+" + KIND + "\\s*(?:&|och|and|\\+)\\s*" + KIND + "\\s*$", "i");   // i18n: keys
  var ALONE = /^(grekiska|italienska|turkiska|kinesiska|indiska|svenska|lilla|stora|gamla|nya|the|hotell?)$/i;   // not a name without its second word
  function short(name) {
    var P = W.PN && W.PN.bordet; if (P && P.shortName) { try { return P.shortName(name); } catch (e) {} }
    var n = String(name || "").trim(), x = n.replace(/\s*\([^)]*\)\s*$/, "").trim() || n, a = x.replace(PAIR, "").trim();
    return a && a !== x && (/\s/.test(a) || a.length >= 6) && !ALONE.test(a) ? a : x;
  }
  // rounded minutes on foot → "6 min"
  function mins(m) { return W.WALKTIME && m > 0 ? W.WALKTIME.round(m) + " min" : ""; }

  /* ---------- the way there ---------- */
  function ios() { try { return !!(W.U && W.U.isIOS && W.U.isIOS()); } catch (e) { return false; } }
  function dir(p, metres) {
    var ll = (+p.lat).toFixed(5) + "," + (+p.lng).toFixed(5), walk = metres != null && metres <= WALK_M;   // no distance known = the map app's own choice
    return ios() ? "https://maps.apple.com/?daddr=" + ll + (walk ? "&dirflg=w" : metres != null ? "&dirflg=r" : "")
      : "https://www.google.com/maps/dir/?api=1&destination=" + ll + (walk ? "&travelmode=walking" : metres != null ? "&travelmode=transit" : "");
  }
  function tel(p) { return p ? "tel:" + String(p).replace(/[^\d+]/g, "") : ""; }

  /* ---------- a face by name (friends first, then my groups) ---------- */
  var asked = 0;
  function person(name) {
    var A = W.AVATAR, cs = []; try { cs = A && A._caches ? A._caches() : []; } catch (e) { cs = []; }
    for (var i = 0; i < cs.length; i++) { var x = cs[i] && cs[i].byName && cs[i].byName[name]; if (x && x.a && !x.is_me) return x; }
    return null;
  }
  function paint(el, p) {
    try { el.innerHTML = W.AVATAR.svg(p.a, { r: p.r, md: p.md, small: true }); el.classList.add("evs-face-av"); return true; } catch (e) { return false; }
  }
  function face(el, name, me) {
    if (me) { var m = el && W.AVATAR && W.AVATAR.me && W.AVATAR.me(); if (m && m.spec) paint(el, { a: m.spec, r: m.facts ? m.facts.r : 1, md: [] }); return; }   // lane polish: my own face, not the word "DU"
    if (!el || !name || !W.AVATAR || !W.AVATAR.svg) return;
    var p = person(name); if (p) { paint(el, p); return; }
    if (!W.AVATAR.forFriends || Date.now() - asked < 60000) return;
    asked = Date.now();
    try { W.AVATAR.forFriends().then(function () { [].forEach.call(D.querySelectorAll(".evs-face[data-n]:not(.evs-face-av)"), function (x) { var q = person(x.getAttribute("data-n")); if (q) paint(x, q); }); }, function () {}); } catch (e) {}
  }

  /* ---------- the hours of the week ---------- */
  function week(bar) {
    var O = W.OPPET, w = null, out = []; try { w = O.hoursFor(bar); } catch (e) {} if (!w || w.length !== 7) return out;
    var day = function (i) { return new Intl.DateTimeFormat(L("sv-SE", "en-GB"), { timeZone: "UTC", weekday: "short" }).format(new Date(Date.UTC(2024, 0, 1 + i))).replace(/^tors$/, "tor"); }, now = O.wall(Date.now()).dow;   // 1 Jan 2024 = a Monday
    for (var i = 0; i < 7; i++) {
      var t = O.day(w, i).map(function (x) { return x[1] - x[0] >= 1440 ? L("dygnet runt", "24 hours") : O.hhmm(x[0]) + "–" + (x[1] === 1440 ? "24:00" : O.hhmm(x[1])); }).join(", ") || L("stängt", "closed"), last = out[out.length - 1];
      if (last && last.t === t) { last.b = i; last.now = last.now || i === now; } else out.push({ a: i, b: i, t: t, now: i === now });
    }
    return out.map(function (r) { return { d: day(r.a) + (r.b > r.a ? "–" + day(r.b) : ""), t: r.t, now: r.now }; });
  }
  function weekHTML(bar) {
    var l = week(bar); return l.length ? '<div class="bk-week">' + l.map(function (r) { return '<div class="bk-wr' + (r.now ? " bk-now" : "") + '"><span>' + r.d + "</span><span>" + r.t + "</span></div>"; }).join("") + "</div>" : "";
  }

  /* ---------- a calendar file (RFC 5545) ---------- */
  function utc(ms) { return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, ""); }
  function text(s) { return String(s || "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1"); }
  // a line is at most 75 bytes: the rest goes on the next line after one space
  function folded(s) {
    var out = [], cur = "", n = 0, enc = W.TextEncoder ? new W.TextEncoder() : null;
    Array.from(s).forEach(function (c) {
      var b = enc ? enc.encode(c).length : c < "\u0080" ? 1 : 4;
      if (n + b > 74) { out.push(cur); cur = " "; n = 1; }
      cur += c; n += b;
    });
    out.push(cur); return out.join("\r\n");
  }
  // e = { id, title, starts_at, ends_at?, place, town, lat, lng, sport? } → the text of the file, "" without a time
  function ics(e, now) {
    var s = Date.parse(e && e.starts_at); if (!isFinite(s)) return "";
    var end = Date.parse(e.ends_at || ""); if (!isFinite(end) || end <= s) end = s + (e.kind === "sport" || e.sport ? 150 : 180) * 60e3;
    var title = String(e.title || L("Event", "Event")).replace(/^[^\p{L}\p{N}"“”'(]+/u, "").trim(), place = String(e.place || "");
    if (e.town && place.toLowerCase().indexOf(String(e.town).toLowerCase()) < 0) place += (place ? ", " : "") + e.town;
    var l = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PintsNow//Event//SV", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
      "UID:event-" + String(e.id == null ? s : e.id).replace(/[^\w-]/g, "") + "@pintsnow.com", "DTSTAMP:" + utc(now || Date.now()), "DTSTART:" + utc(s), "DTEND:" + utc(end), "SUMMARY:" + text(title)];
    if (place) l.push("LOCATION:" + text(place));
    if (isFinite(parseFloat(e.lat)) && isFinite(parseFloat(e.lng)) && !e.tv) l.push("GEO:" + (+e.lat).toFixed(5) + ";" + (+e.lng).toFixed(5));
    return l.concat(["END:VEVENT", "END:VCALENDAR", ""]).map(folded).join("\r\n");
  }
  function saveIcs(e) {
    var t = ics(e); if (!t || !W.Blob || !W.URL) return false;
    try {
      var u = W.URL.createObjectURL(new W.Blob([t], { type: "text/calendar;charset=utf-8" })), a = D.createElement("a");
      a.href = u; a.download = (String(e.title || "event").toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "event") + ".ics";
      a.rel = "noopener"; D.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { try { W.URL.revokeObjectURL(u); } catch (x) {} }, 60000);
      return true;
    } catch (x) { return false; }
  }

  (W.PN = W.PN || {}).barkit = { short: short, mins: mins, dir: dir, tel: tel, face: face, ics: ics, saveIcs: saveIcs, week: week, weekHTML: weekHTML, WALK_M: WALK_M };
  if (W.PN.mod) W.PN.mod("barkit");
})();
