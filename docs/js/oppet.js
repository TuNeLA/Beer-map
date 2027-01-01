/* Öl Nu — ⏰ ÖPPET: opening hours, 🍾 Systemet and 🌭 Nattmat (CONTRACT "⏰ ÖPPETTIDER · 🍾 SYSTEMET · 💰 PRIS · 🚪 ENTRÉ · 🌭 NATTMAT").
   window.OPPET, in app.js mods(): init, onAuthed, onPoll, hudChipsHTML (max ONE chip), hudClick.
   Data: docs/hours.json + docs/systembolaget.json (scripts/fetch-hours.mjs, weekly "Hours (OpenStreetMap)" Action). A day is
   "start-end" minutes after that day's 00:00, "," between parts, "" = closed; an end past 1440 = after midnight.
   - status(week, ms, override) → open / closes in / opens at, in Europe/Stockholm wall-clock time (any phone time zone).
   - Closing soon: checked in (or a precise pin) at a bar that closes within 30 min → ONE calm toast per bar and night with the
     nearest bar still open + distance (waits for the beer-type strip: window.OLNU_STRIP.after). Tonight's user report
     (js/barinfo.js → setOverride) beats OpenStreetMap.
   - 🌭 Nattmat 01:00–05:00: nightMode() → js/places.js shows open late food from zoom 13 (no extra layer); Ikväll chip
     "🌭 Nattmat öppet nu: …" → sheet with the nearest 3.
   - 🍾 Systemet: Ikväll chip in the last 2 h before closing (weekdays / Saturday), sheet with the nearest store; förfest start
     screen line (forfestNode). No push anywhere. Prices / amounts are never shown here.
   Missing files = the feature hides quietly. Never breaks the map. */
(function () {
  "use strict";
  var U = window.U, I = window.I18N;
  var A = null;
  var H = null, SB = null, nmList = [], nmById = {}, loaded = false;
  var overrides = {};                 // bar id → {min, closed, ev} (tonight's user report)
  // E4 (SQL 0532): hours that guests (2 users, same week) or the owner fixed: bar id → {w, src, at}. They beat OpenStreetMap
  // everywhere (map dim, lists, the bar sheet). bar_hours_fixes() once per 6 h, first when a bar sheet opens (js/hoursvote.js)
  // or 10 min after the start (never in the cold start: perf-pw "≤ 12 requests in 20 s"); a missing function (PGRST202) = off.
  // mineFix: my own fix shows at once for me (this session) until the crowd agrees.
  var fixes = {}, mineFix = {}, fixAt = 0, fixOff = false, fixBusy = false, FIX_MS = 6 * 3600e3;
  var SEEN_KEY = "olnu.aioClose", lastMode = null, chipCache = { at: 0, key: "", v: null };
  var DOW = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
  var DSV = ["mån", "tis", "ons", "tor", "fre", "lör", "sön"], DEN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  function sv() { return !I || I.lang !== "en"; }
  function L(s, e) { return sv() ? s : e; }
  function esc(s) { return U.esc(s); }
  var lastPick = {};
  function pick(k, a) { if (!a || !a.length) return ""; var i = Math.floor(Math.random() * a.length); if (a.length > 1 && i === lastPick[k]) i = (i + 1) % a.length; lastPick[k] = i; return a[i]; }
  function fill(s, o) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : ""; }); }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  /* ---------- time (Europe/Stockholm wall clock) ---------- */
  var fmt = null;
  function wall(ms) {
    try {
      if (!fmt) fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Stockholm", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
      var p = {}; fmt.formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
      return { dow: Math.max(0, DOW.indexOf(String(p.weekday || "").slice(0, 2))), min: (+p.hour % 24) * 60 + (+p.minute) };
    } catch (e) { var d = new Date(ms); return { dow: (d.getDay() + 6) % 7, min: d.getHours() * 60 + d.getMinutes() }; }
  }
  function hhmm(m) { m = ((m % 1440) + 1440) % 1440; return ("0" + Math.floor(m / 60)).slice(-2) + ":" + ("0" + (m % 60)).slice(-2); }
  function dur(m) {
    m = Math.max(0, Math.round(m));
    if (m < 60) return m + " min";
    var h = Math.floor(m / 60), r = m % 60;
    return h + " h" + (r ? " " + r + " min" : "");
  }
  function day(w, d) {
    var s = w && w[d]; if (!s) return [];
    return String(s).split(",").map(function (x) { var p = x.split("-"); return [+p[0], +p[1]]; }).filter(function (x) { return isFinite(x[0]) && isFinite(x[1]); });
  }
  function always(w) { return !!w && w.length === 7 && w.every(function (s) { return s === "0-1440"; }); }
  // {known, open, always, closeIn, closeAt, opensIn, opensAt, opensDay (0 today, 1 tomorrow, n), reported, closedTonight}
  function status(w, ms, ov) {
    ms = ms == null ? Date.now() : ms;
    var p = wall(ms), d = p.dow, m = p.min, out = { known: !!w || !!ov };
    if (ov) {
      var E = m < 300 ? m + 1440 : m;
      out.reported = true;
      if (ov.closed) { out.open = false; out.closedTonight = true; return out; }
      if (E < ov.min) {
        var osm = w ? status(w, ms) : null;
        if (E >= 960 || !osm || osm.open) { out.open = true; out.closeIn = ov.min - E; out.closeAt = hhmm(ov.min); return out; }
      } else if (E >= 960 || m < 300) { out.open = false; out.closedTonight = true; return out; }
    }
    if (!w) return out;
    if (always(w)) { out.open = true; out.always = true; return out; }
    var hit = null, i;
    day(w, d).forEach(function (iv) { if (iv[0] <= m && m < iv[1]) hit = { end: iv[1] - m, at: iv[1] }; });
    if (!hit) day(w, (d + 6) % 7).forEach(function (iv) { if (iv[1] > 1440 && m < iv[1] - 1440) hit = { end: iv[1] - 1440 - m, at: iv[1] }; });
    if (hit) {
      // a part that ends at 24:00 and goes on at 00:00 the next day = one opening
      var end = hit.end, at = hit.at;
      if (at % 1440 === 0) {
        for (i = 1; i < 7; i++) {
          var nx = day(w, (d + i) % 7).filter(function (iv) { return iv[0] === 0; })[0];
          if (!nx) break;
          end += nx[1]; at = nx[1];
          if (nx[1] < 1440) break;
        }
      }
      out.open = true; out.closeIn = end; out.closeAt = hhmm(at);
      return out;
    }
    out.open = false;
    for (i = 0; i < 8; i++) {
      var list = day(w, (d + i) % 7).filter(function (iv) { return i > 0 || iv[0] > m; }).sort(function (a, b) { return a[0] - b[0]; });
      if (list.length) { out.opensIn = (i ? 1440 - m + (i - 1) * 1440 : -m) + list[0][0]; out.opensAt = hhmm(list[0][0]); out.opensDay = i; out.opensDow = (d + i) % 7; return out; }
    }
    return out;
  }
  /* ---------- r-join R-15: red days at Systembolaget ----------
     Closed: every Swedish public holiday + Midsummer Eve + Christmas Eve. New Year's Eve: open, closes 15:00 at the latest
     (systembolaget.se/butiker-ombud/oppettider-helgdagar, read 26 Dec 2026). Computed (Easter: the Gregorian computus), no
     yearly list to forget. A bar keeps its own hours: this is for Systembolaget only. */
  var RED = {};
  function iso(d) { return d.toISOString().slice(0, 10); }
  function utc(y, m, d) { return new Date(Date.UTC(y, m - 1, d)); }
  function plus(d, n) { return new Date(d.getTime() + n * 864e5); }
  function easter(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    var l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
    return utc(y, Math.floor(n / 31), (n % 31) + 1);
  }
  function firstSat(d) { return plus(d, (6 - d.getUTCDay() + 7) % 7); }   // the first Saturday on or after d
  // {"YYYY-MM-DD": {n: name, eve?: closed eve, cap?: closes at the latest (minutes)}} for one year
  function redDays(y) {
    if (RED[y]) return RED[y];
    var o = {}, e = easter(y), mid = firstSat(utc(y, 6, 20));
    var add = function (d, n, x) { o[iso(d)] = Object.assign({ n: n }, x || {}); };
    add(utc(y, 1, 1), L("nyårsdagen", "New Year's Day")); add(utc(y, 1, 6), L("trettondagen", "Epiphany"));
    add(plus(e, -2), L("långfredagen", "Good Friday")); add(e, L("påskdagen", "Easter Day")); add(plus(e, 1), L("annandag påsk", "Easter Monday"));
    add(utc(y, 5, 1), L("första maj", "May Day")); add(plus(e, 39), L("Kristi himmelsfärdsdag", "Ascension Day")); add(plus(e, 49), L("pingstdagen", "Whit Sunday"));
    add(utc(y, 6, 6), L("nationaldagen", "National Day")); add(plus(mid, -1), L("midsommarafton", "Midsummer Eve"), { eve: true }); add(mid, L("midsommardagen", "Midsummer Day"));
    add(firstSat(utc(y, 10, 31)), L("alla helgons dag", "All Saints' Day"));
    add(utc(y, 12, 24), L("julafton", "Christmas Eve"), { eve: true }); add(utc(y, 12, 25), L("juldagen", "Christmas Day")); add(utc(y, 12, 26), L("annandag jul", "Boxing Day"));
    add(utc(y, 12, 31), L("nyårsafton", "New Year's Eve"), { cap: 900 });
    return (RED[y] = o);
  }
  function redDay(date) { return redDays(+String(date).slice(0, 4))[date] || null; }
  var dfmt = null;
  function dateOf(ms) {   // Stockholm date "YYYY-MM-DD"
    try { if (!dfmt) dfmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Stockholm", year: "numeric", month: "2-digit", day: "2-digit" }); return dfmt.format(new Date(ms)); }
    catch (e) { return iso(new Date(ms)); }
  }
  function dayPlus(date, n) { return iso(plus(new Date(date + "T00:00:00Z"), n)); }
  // The store's week as status() reads it: the 7 days from today, with the red days closed and New Year's Eve cut at 15:00.
  function sbWeek(w, ms) {
    if (!w) return w;
    var today = dateOf(ms), dow = wall(ms).dow, out = null;
    for (var k = 0; k < 7; k++) {
      var r = redDay(dayPlus(today, k)), i = (dow + k) % 7; if (!r) continue;
      out = out || w.slice();
      out[i] = r.cap ? day(w, i).filter(function (x) { return x[0] < r.cap; }).map(function (x) { return x[0] + "-" + Math.min(x[1], r.cap); }).join(",") : "";
    }
    return out || w;
  }
  // {today, tomorrow}: the red day (or eve) of today / tomorrow, null = a normal day
  function sbDay(ms) { var t = dateOf(ms == null ? Date.now() : ms); return { today: redDay(t), tomorrow: redDay(dayPlus(t, 1)) }; }
  // "röd dag" / "julafton": the short reason in "Stängt (…)"
  function redWhy(r) { return !r || r.cap ? "" : r.eve ? r.n : L("röd dag", "public holiday"); }

  function dayName(dw) { return sv() ? DSV[dw] : DEN[dw]; }
  // Short label for the bar sheet / lists.
  function label(st) {
    if (!st || !st.known) return null;
    if (st.closedTonight) return { cls: "oh-shut", t: L("🔒 Stängt ikväll (rapporterat)", "🔒 Closed tonight (reported)") };
    if (st.open && st.always) return { cls: "oh-open", t: L("🕐 Öppet dygnet runt", "🕐 Open 24/7") };
    if (st.open && st.closeIn <= 30) return { cls: "oh-soon", t: L("⏰ Stänger om " + dur(st.closeIn), "⏰ Closes in " + dur(st.closeIn)) };
    if (st.open) return { cls: "oh-open", t: L("🕐 Öppet till " + st.closeAt, "🕐 Open until " + st.closeAt) };
    if (st.opensAt == null) return { cls: "oh-shut", t: L("🔒 Stängt", "🔒 Closed") };
    var when = st.opensDay === 0 ? st.opensAt : st.opensDay === 1 && st.opensIn < 720 ? st.opensAt :
      st.opensDay === 1 ? L("i morgon " + st.opensAt, "tomorrow " + st.opensAt) : dayName(st.opensDow) + " " + st.opensAt;
    return { cls: "oh-shut", t: L("🔒 Stängt · öppnar " + when, "🔒 Closed · opens " + when) };
  }

  /* ---------- data ---------- */
  function placeId(lat, lng) { return "pl_" + Math.round(lat * 1e5) + "_" + Math.round(lng * 1e5); }
  function load() {
    if (loaded) return; loaded = true;
    fetch("./hours.json").then(function (r) { if (!r.ok) throw new Error("no hours"); return r.json(); }).then(function (d) {
      if (!d || !d.bars) return;
      H = d; nmList = []; nmById = {};
      (d.nm || []).forEach(function (x) {
        if (!Array.isArray(x) || typeof x[1] !== "number") return;
        var o = { id: placeId(x[1], x[2]), name: x[0], lat: x[1], lng: x[2], t: x[3], w: x[4] };
        nmList.push(o); nmById[o.id] = o;
      });
      changed();
    }).catch(function () {});
    fetch("./systembolaget.json").then(function (r) { if (!r.ok) throw new Error("no sb"); return r.json(); }).then(function (d) {
      if (d && Array.isArray(d.stores)) { SB = sbMap(d.stores); changed(); sbReady(); }
    }).catch(function () {});
  }
  // x[5] (optional, since 12 Nov): "Street 5, Town" from OSM addr:* (scripts/fetch-hours.mjs). js/systemet-pins.js reads the list (map pins + card).
  function sbMap(rows) { return rows.map(function (x) { return { name: x[0], lat: x[1], lng: x[2], w: x[3], guess: !!x[4], addr: x[5] || "" }; }); }
  function sbReady() { try { document.dispatchEvent(new CustomEvent("oppet:sb")); } catch (e) {} }
  function changed() { chipCache.at = 0; try { if (A) A.updateCounts(); } catch (e) {} modeCheck(true); }
  function loadFixes(force) {
    if (fixOff || fixBusy || !A || !A.LIVE || !A.rpc || !(A.authed && A.authed())) return;
    if (!force && Date.now() - fixAt < FIX_MS) return;
    fixBusy = true; fixAt = Date.now();
    A.rpc("bar_hours_fixes", {}).then(function (r) {
      fixBusy = false;
      if (r && r.error) { if (U.missing && U.missing(r.error)) fixOff = true; return; }
      var d = A.parseData ? A.parseData(r.data) : r.data, n = {};
      (Array.isArray(d) ? d : []).forEach(function (x) { if (x && x.id != null && Array.isArray(x.w) && x.w.length === 7) n[String(x.id)] = { w: x.w, src: x.src, at: x.at }; });
      // only when something changed: changed() redraws counts / open cards (beerui-pw: an open bar card lost its tap list row)
      if (JSON.stringify(n) !== JSON.stringify(fixes)) { fixes = n; changed(); }
    }, function () { fixBusy = false; });
  }
  var t0 = Date.now();
  function pollFixes() { if (Date.now() - t0 > 10 * 60e3) loadFixes(false); }
  // where the shown hours come from: {src: "me" | "crowd" | "owner" | "osm", at} (null = no hours)
  function hoursSrc(bar) {
    if (!bar) return null;
    var id = String(bar.id), f = mineFix[id] || fixes[id];
    if (f) return { src: mineFix[id] ? "me" : f.src, at: f.at || null };
    // R-46: hours read by hand (hours.json chk[id] = the day, scripts/hours-hand.mjs): the bar sheet says "kollat <day>"
    if (H && H.chk && H.chk[id] && H.bars && H.bars[id]) return { src: "owner", at: H.chk[id] };
    return hoursFor(bar) ? { src: "osm", at: null } : null;
  }
  function hoursFor(bar) {
    if (!bar) return null;
    var id = String(bar.id);
    if (mineFix[id]) return mineFix[id].w;
    if (fixes[id]) return fixes[id].w;
    if (H && H.bars && H.bars[id]) return H.bars[id];
    var n = nmById[id] || (isFinite(bar.lat) ? nmById[placeId(bar.lat, bar.lng)] : null);
    return n ? n.w : null;
  }
  function barStatus(bar, ms) {
    var w = hoursFor(bar), ov = bar ? overrides[String(bar.id)] : null;
    if (ov && ov.ev !== evening(ms)) ov = null;
    if (!w && !ov) return null;
    return status(w, ms, ov);
  }
  function evening(ms) {   // evening day key, same rule as the server (00:00–05:00 = the day before)
    var d = new Date((ms == null ? Date.now() : ms) - 5 * 3600e3);
    try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Stockholm" }).format(d); } catch (e) { return d.toISOString().slice(0, 10); }
  }
  function here() {
    var c = null;
    try { c = (A.lastLoc && A.lastLoc()) || (A.center && A.center()); } catch (e) {}
    if (!c && A && A.map) { var m = A.map.getCenter(); c = { lat: m.lat, lng: m.lng }; }
    return c;
  }
  function distTxt(m) { return m < 950 ? Math.round(m / 10) * 10 + " m" : (Math.round(m / 100) / 10).toString().replace(".", sv() ? "," : ".") + " km"; }

  /* ---------- 🌭 Nattmat ---------- */
  function nightMode(ms) { var h = Math.floor(wall(ms == null ? Date.now() : ms).min / 60); return !!nmList.length && h >= 1 && h < 5; }
  function openLate(p) { var n = p && (nmById[p.id] || (isFinite(p.lat) ? nmById[placeId(p.lat, p.lng)] : null)); return !!(n && status(n.w).open); }
  function nmNear(c, max) {
    if (!c) return [];
    var out = [];
    nmList.forEach(function (n) {
      if (Math.abs(n.lat - c.lat) > 0.15 || Math.abs(n.lng - c.lng) > 0.3) return;
      var st = status(n.w); if (!st.open) return;
      out.push({ n: n, d: U.haversine(c.lat, c.lng, n.lat, n.lng), st: st });
    });
    out.sort(function (a, b) { return a.d - b.d; });
    return out.slice(0, max || 3);
  }
  function modeCheck(force) {
    var m = nightMode();
    if (m === lastMode && !force) return;
    lastMode = m;
    try { if (window.PLACEPINS && window.PLACEPINS._draw) setTimeout(window.PLACEPINS._draw, 50); } catch (e) {}
  }
  var NM_ICON = { f: "🌭", r: "🍕", k: "🏪" };
  function nmSheet() {
    var c = here(), rows = nmNear(c, 3);
    A.openSheet(L("🌭 Nattmat öppet nu", "🌭 Late-night food open now"), function (body) {
      var el = A.el;
      body.appendChild(el("p", { class: "muted", text: pick("nmIntro", sv() ? [
        "Fältköket är öppet. Truppen marscherar på magen.", "Hungern slår till efter ett. Här är närmaste påfyllning.",
        "Kebab, pizza eller korv – välj din sista order för natten.", "Nattpatrull mot mat. Närmast först."
      ] : ["The field kitchen is open. Nearest first."]) }));
      if (!rows.length) body.appendChild(el("p", { text: L("Inget öppet ställe med kända tider i närheten. Kolla gatuköket på hörnet.", "No open place with known hours nearby.") }));
      rows.forEach(function (x) {
        var lb = label(x.st);
        var go = A.btn("📍 " + L("Visa", "Show"), "btn-small", function () { A.closeSheet(); showSpot(x.n); });
        body.appendChild(el("div", { class: "ds-card oh-row" }, [
          el("div", { class: "oh-row-t" }, [el("b", { text: (NM_ICON[x.n.t] || "🌭") + " " + x.n.name }),
            el("span", { class: "muted", text: distTxt(x.d) + (lb ? " · " + lb.t.replace(/^\S+\s/, "") : "") })]), go]));
      });
      body.appendChild(el("p", { class: "muted oh-src", text: L("Tider från OpenStreetMap. Drick vatten, ät något och ta dig hem säkert.", "Hours from OpenStreetMap. Drink water, eat and get home safe.") }));
    });
  }
  function showSpot(n) {
    var b = window.BARS && window.BARS.byId ? window.BARS.byId(n.id) : null;
    if (b && A.openBar) { A.openBar(b); return; }
    A.flyTo ? A.flyTo(n.lat, n.lng, 17) : A.map.flyTo([n.lat, n.lng], 17);
  }

  /* ---------- 🍾 Systemet ---------- */
  function sbNear(c) {
    if (!SB || !c) return null;
    var best = null, bd = 60000;
    SB.forEach(function (s) {
      if (Math.abs(s.lat - c.lat) > 0.6 || Math.abs(s.lng - c.lng) > 1.2) return;
      var d = U.haversine(c.lat, c.lng, s.lat, s.lng); if (d < bd) { bd = d; best = s; }
    });
    return best ? { s: best, d: bd, st: status(sbWeek(best.w, Date.now())), day: sbDay() } : null;
  }
  function sbLine(x) {
    var st = x.st, nm = x.s.name.replace(/^Systembolaget\s*,?\s*/i, "");
    if (!nm) { try { var tw = window.CITIES && window.CITIES.nearest(x.s.lat, x.s.lng); nm = tw && U.haversine(x.s.lat, x.s.lng, tw.lat, tw.lng) < 8000 ? tw.name : ""; } catch (e) { nm = ""; } }
    var where = (nm ? nm + ", " : "") + distTxt(x.d);
    if (st.open) return L("🍾 Systemet (" + where + ") stänger " + st.closeAt + " · " + dur(st.closeIn) + " kvar",
      "🍾 Systembolaget (" + where + ") closes " + st.closeAt + " · " + dur(st.closeIn) + " left");
    var lb = label(st), why = redWhy(x.day && x.day.today); if (why) why = " (" + why + ")";
    return L("🍾 Systemet (" + where + ") har stängt" + why + (lb && st.opensAt ? " · öppnar " + lb.t.split("öppnar ")[1] : ""),
      "🍾 Systembolaget (" + where + ") is closed" + why + (lb && st.opensAt ? " · opens " + lb.t.split("opens ")[1] : ""));
  }
  function sbSheet() {
    var x = sbNear(here());
    A.openSheet(L("🍾 Systemet", "🍾 Systembolaget"), function (body) {
      var el = A.el;
      if (!x) { body.appendChild(el("p", { text: L("Hittar inget Systembolag i närheten.", "No Systembolaget store nearby.") })); return; }
      body.appendChild(el("p", { class: "oh-big", text: sbLine(x) }));
      if (x.st.open && x.st.closeIn <= 60) body.appendChild(el("p", { class: "oh-soon", text: pick("sbHurry", sv() ? [
        "Förfesten kräver planering, soldat. Kolla klockan.", "Snart stänger dörren. Planera lugnt – ingen spurt i trapporna.",
        "Underhållstjänsten stänger snart. Ta det lugnt och handla vettigt."
      ] : ["The store closes soon. Plan calmly."]) }));
      body.appendChild(el("p", { class: "muted", text: x.s.name }));
      body.appendChild(el("div", { class: "row" }, [
        A.btn("📍 " + L("Visa på kartan", "Show on map"), "btn-small", function () { A.closeSheet(); A.map.flyTo([x.s.lat, x.s.lng], 17); }),
        el("a", { class: "btn btn-small oh-dir", href: "https://www.google.com/maps/dir/?api=1&destination=" + x.s.lat + "," + x.s.lng, target: "_blank", rel: "noopener", text: "🧭 " + L("Vägbeskrivning", "Directions") })
      ]));
      body.appendChild(el("p", { class: "muted oh-src", text: (x.s.guess ? L("Vanliga tider (mån–fre 10–19, lör 10–15). ", "Usual hours (Mon–Fri 10–19, Sat 10–15). ") : "") +
        (x.day && x.day.tomorrow ? L("Kolla tiderna: i morgon är det " + x.day.tomorrow.n + ". ", "Check the hours: tomorrow is " + x.day.tomorrow.n + ". ") : "") +
        L("Tider från OpenStreetMap, röda dagar inräknade. En enskild butik kan skilja. 20 år och leg gäller. Drick lagom.",
          "Hours from OpenStreetMap, public holidays included. A single store may differ. Age 20 and ID required. Drink in moderation.") }));
    });
  }
  // Förfest start screen line (js/forfest.js calls it): nearest store, open / closed. Null when unknown.
  function forfestNode() {
    var x = sbNear(here()); if (!x) return null;
    var n = document.createElement("p");
    n.className = "ff-tag oh-ff" + (x.st.open && x.st.closeIn <= 60 ? " oh-soon" : "");
    n.textContent = sbLine(x);
    return n;
  }

  /* ---------- ⏰ closing soon (toast once per bar and night) ---------- */
  function myBar() {
    var ci = A.myCheckin && A.myCheckin();
    if (ci && ci.id) { var b = window.BARS && window.BARS.byId(ci.id); return b || { id: ci.id, name: ci.name, lat: ci.lat, lng: ci.lng }; }
    var mine = A.myBeer && A.myBeer();
    if (mine && mine.precise !== false && window.BARS && window.BARS.assign) {
      var pb = window.BARS.assign([mine]).perBar, k = Object.keys(pb)[0];
      if (k) return pb[k].bar;
    }
    return null;
  }
  function nearestOpenBar(bar, minLeft) {
    if (!window.BARS || !window.BARS.inBounds || !window.L) return null;
    var b = window.L.latLngBounds([bar.lat - 0.03, bar.lng - 0.06], [bar.lat + 0.03, bar.lng + 0.06]);
    var best = null, bd = 4000;
    window.BARS.inBounds(b, 3000).forEach(function (o) {
      if (String(o.id) === String(bar.id) || o.type === "arena") return;
      var st = barStatus(o); if (!st || !st.open || (!st.always && st.closeIn < (minLeft || 45))) return;
      var d = U.haversine(bar.lat, bar.lng, o.lat, o.lng); if (d < bd) { bd = d; best = { bar: o, d: d, st: st }; }
    });
    return best;
  }
  // ⏰ feat 2026-11-07 (owner: "Baren stänger om 10/20 minuter"): two calm heads-ups, 20 and 10 min before closing, care
  // framing, a "🏠 Hemfärd" button (Följ mig hem · Hämta mig · Taxi · Nattmat). No "nearest open bar" here any more.
  var TOAST20 = [
    "⏰ {bar} stänger om {min}. Dags att planera vägen hem 🚕",
    "⏰ Om {min} stänger {bar}. Hur tar du dig hem? 🚕",
    "⏰ {bar} stänger om {min}. Ett glas vatten nu, sen planera vägen hem 🚕"
  ];
  var TOAST10 = [
    "⏰ {bar} stänger om {min}. Vägen hem – fixad? 🚕",
    "⏰ {min} kvar på {bar}. Säg till gänget hur du tar dig hem 🚕",
    "⏰ {bar} stänger snart ({min}). Ta det lugnt hem 🏠"
  ];
  function checkClosing() {
    if (!A || !A.LIVE) return;
    var bar = myBar();
    try { remindSync(bar); } catch (e) {}
    if (!bar || !isFinite(bar.lat)) return;
    var st = barStatus(bar); if (!st || !st.open || st.always || !(st.closeIn > 0 && st.closeIn <= 20)) return;
    var stage = st.closeIn <= 10 ? 10 : 20, base = String(bar.id) + "|" + evening(), key = base + "|" + stage, seen = lsGet(SEEN_KEY, "");
    if (seen === key || (stage === 20 && seen === base + "|10")) return;
    lsSet(SEEN_KEY, key);
    var line = sv() ? pick("close" + stage, stage === 10 ? TOAST10 : TOAST20) : "⏰ {bar} closes in {min}. Time to plan the way home 🚕";
    // the line can wait for its turn (R-20, max 5 min): its minutes are counted when it shows; "" = closed by then
    var txt = function () { var s = barStatus(bar); return s && s.open && s.closeIn > 0 ? fill(line, { bar: bar.name || L("Krogen", "The bar"), min: dur(s.closeIn) }) : ""; };
    var show = function () {
      var t0 = txt(); if (!t0) return;
      A.toast(t0, { fresh: txt, id: "aio-close", cls: "oh-toast", ms: 10000, action: { label: L("🏠 Ta dig hem", "🏠 Get home"), fn: function () { hemfardSheet(bar); } } });
    };
    if (window.OLNU_STRIP && window.OLNU_STRIP.after) window.OLNU_STRIP.after(show); else show();
  }
  // 🚕 Hemfärd: the ways home in one place.
  function hemfardSheet(bar) {
    if (window.BOLD_HEM && window.BOLD_HEM.open({ bar: bar, via: "hemfard" })) return;   // bold: Hem-läge
    A.openSheet(L("🚕 Ta dig hem", "🚕 Get home"), function (body) {
      var box = document.createElement("div"); box.className = "hf2";
      var st = bar ? barStatus(bar) : null, lead = document.createElement("p"); lead.className = "hf2-lead";
      lead.textContent = (bar && st && st.open && !st.always ? (bar.name || "Krogen") + " stänger " + st.closeAt + ". " : "") + "Välj hur du tar dig hem. Ta det lugnt.";
      box.appendChild(lead);
      var add = function (label, fn) { box.appendChild(A.btn(label, "btn-block", function () { try { fn(); } catch (e) {} })); };
      if (window.HEMFOLJ && window.HEMFOLJ.open) add("🏠 Följ mig hem – kompisarna ser dig tills du är hemma", function () { window.HEMFOLJ.open({}); });
      if (window.SKJUTS && window.SKJUTS.openPickup) add("🚘 Hämta mig – fråga gruppen om skjuts", function () { window.SKJUTS.openPickup({}); });
      if (window.EXTRAS && window.EXTRAS.hudClick) add("🚕 Taxi hem", function () { window.EXTRAS.hudClick("taxi"); });
      if (nightMode()) add("🌭 Nattmat öppet nu", function () { nmSheet(); });
      var w = document.createElement("p"); w.className = "muted"; w.textContent = "💧 Ett glas vatten innan du går är aldrig fel.";
      box.appendChild(w);
      body.appendChild(box);
    });
  }
  // Push heads-up (notify-group cron, owner deploys): while I am checked in at a bar with known hours, tell the server when
  // it closes (once per bar and closing time). Push kind "plan" in notify-group = push_prefs + nattro apply.
  var remKey = null, remOff = false;
  function remindSync(bar) {
    if (remOff || !A || !A.rpc) return;
    try { if (A.authed && !A.authed()) return; } catch (e) {}
    var ci = A.myCheckin && A.myCheckin(), st = null, k = null;
    if (ci && bar && String(bar.id) === String(ci.id)) {
      st = barStatus(bar);
      if (st && st.open && !st.always && st.closeIn > 2 && st.closeIn <= 480) k = String(bar.id) + "|" + evening() + "|" + st.closeAt;
    }
    if (k === remKey) return;
    if (!k) { remKey = null; if (lsGet("olnu.closeRem", "")) { lsSet("olnu.closeRem", ""); A.rpc("close_remind_clear").then(function (r) { if (r && r.error && U.missing && U.missing(r.error)) remOff = true; }); } return; }
    remKey = k;
    if (lsGet("olnu.closeRem", "") === k) return;
    A.rpc("close_remind_set", { p_bar_id: String(bar.id), p_bar_name: bar.name || "", p_close_at: new Date(Date.now() + st.closeIn * 60000).toISOString() }).then(function (r) {
      if (r && r.error) { if (U.missing && U.missing(r.error)) remOff = true; remKey = null; return; }
      lsSet("olnu.closeRem", k);
    });
  }

  /* ---------- Ikväll chip (max one) ---------- */
  function chip() {
    if (!A || (!H && !SB)) return null;
    var c = here(), ci = A.myCheckin && A.myCheckin(), mb = A.myBeer && A.myBeer();
    var key = (c ? c.lat.toFixed(3) + "," + c.lng.toFixed(3) : "") + "|" + Math.floor(Date.now() / 30000) + "|" + (ci ? ci.id : "") + "|" + (mb ? mb.lat + "," + mb.lng : "");
    if (chipCache.at && chipCache.key === key) return chipCache.v;
    var v = null, bar = A.LIVE ? myBar() : null, st = bar ? barStatus(bar) : null;
    if (st && st.open && !st.always && st.closeIn > 0 && st.closeIn <= 30) {
      v = { hx: "aio-close", t: L("⏰ " + (bar.name || "Krogen") + " stänger " + st.closeAt, "⏰ " + (bar.name || "The bar") + " closes " + st.closeAt), bar: bar };
    } else if (nightMode()) {
      var rows = nmNear(c, 3);
      if (rows.length && rows[0].d < 15000) v = { hx: "aio-nm", t: L("🌭 Nattmat öppet nu: ", "🌭 Food open now: ") + rows[0].n.name + " · " + distTxt(rows[0].d) + (rows.length > 1 ? " +" + (rows.length - 1) : "") };
    } else {
      var x = sbNear(c), w = wall(Date.now());
      if (x && x.d < 30000 && x.st.open && x.st.closeIn <= 120 && w.dow < 6) v = { hx: "aio-sb", t: L("🍾 Systemet stänger " + x.st.closeAt + " · " + dur(x.st.closeIn) + " kvar", "🍾 Systembolaget closes " + x.st.closeAt) };
    }
    chipCache = { at: Date.now(), key: key, v: v };
    return v;
  }

  window.OPPET = {
    init: function (api) {
      A = api; setTimeout(load, 1500); U.vInterval(function () { chipCache.at = 0; modeCheck(false); }, 60000);
      try { if (/[?&]hemfard=1/.test(location.search)) setTimeout(function () { hemfardSheet(myBar()); }, 2500); } catch (e) {}   // ⏰ push tap
    },
    onAuthed: function () { load(); },
    onPoll: function () { load(); pollFixes(); chipCache.at = 0; modeCheck(false); try { checkClosing(); } catch (e) {} },
    hudChipsHTML: function () {
      var v = null; try { v = chip(); } catch (e) { v = null; }
      return v ? '<button type="button" class="hx-chip hx-aio" data-hx="' + v.hx + '">' + esc(v.t) + "</button>" : "";
    },
    hudClick: function (action) {
      if (action === "aio-nm") nmSheet();
      else if (action === "aio-sb") sbSheet();
      else if (action === "aio-close") {
        hemfardSheet(myBar());   // feat: the chip opens the ways home
      }
    },
    // for js/barinfo.js, js/places.js and js/forfest.js
    status: status, label: label, barStatus: barStatus, hoursFor: hoursFor, day: day, hhmm: hhmm, dur: dur, wall: wall,
    evening: evening, nightMode: nightMode, openLate: openLate, nmNear: nmNear, sbNear: sbNear, forfestNode: forfestNode,
    clubAge: function (id) { return H && H.age ? H.age[String(id)] || null : null; },
    setOverride: function (id, c) {
      var k = String(id);
      if (c && c.min != null) overrides[k] = { min: c.min | 0, closed: !!c.closed, ev: evening() }; else delete overrides[k];
      chipCache.at = 0;
    },
    sbList: function () { return SB; }, sbWeek: sbWeek, sbDay: sbDay, redWhy: redWhy, redDays: redDays,   // r-join R-15 (js/systemet-pins.js)
    hoursSrc: hoursSrc, loadFixes: loadFixes,
    // js/hoursvote.js: my fix shows at once for me; a fix that went live (state.fixed) for everybody
    setFix: function (id, w, src, at) {
      var k = String(id);
      if (src === "me") { if (w) mineFix[k] = { w: w, src: "me", at: new Date().toISOString() }; else delete mineFix[k]; }
      else if (w) fixes[k] = { w: w, src: src || "crowd", at: at || null };
      changed();
    },
    nmSheet: nmSheet, sbSheet: sbSheet, distTxt: distTxt, hemfardSheet: hemfardSheet,
    _set: function (h, sb) { if (h) { H = h; nmList = []; nmById = {}; (h.nm || []).forEach(function (x) { var o = { id: placeId(x[1], x[2]), name: x[0], lat: x[1], lng: x[2], t: x[3], w: x[4] }; nmList.push(o); nmById[o.id] = o; }); } if (sb) SB = sbMap(sb.stores); loaded = true; changed(); if (sb) sbReady(); },
    _check: checkClosing
  };
})();
