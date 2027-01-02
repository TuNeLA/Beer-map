/* PintsNow — SEASON CLOCK (lane seasons, owner 15 Nov 2026, I-115 / I-117: "it makes it unique every time you open the app").
   window.PNSeason. The live state: WHICH season, holiday and weather it is now, for this phone. The days themselves (dates, which
   countries, which look) are the table in js/seasoncal.js (window.PNCal, 1 Jan 2027); the time is the wall time of the phone.
   GLÖGG on the ÖL! button 1 - 26 Dec is only the look: it is still one drink, exactly as before.
   Weather (open-meteo, already read by js/ute.js; no new call): snow 71 73 75 77 85 86, rain 51-67 80-82 95-99, fog 45 48,
   "snow has fallen" = snow depth over 2 cm. Northern lights: NOAA SWPC planetary K index (public, no key), fetched at most
   every 3 hours, cached in localStorage; only asked for while it is dark and clear and Levande karta is on.
   Rules: nothing here depends on how much anyone drank. Store builds get map decorations, never tap effects (seasontap.js).
   Test hook (test builds only: local, staging config, /test/ or PN_DEV): ?season=xmas|lucia|newyear|fireworks|valborg|spring|
   midsummer|autumn|winter|normal|star|orthojul|knut|lunar|semla|heart, ?date=2026-12-13T20:00 (wall time of the phone; the clock then
   runs on from it), ?tz=Asia/Seoul (a phone in an other time zone), ?langs=ru,en (its languages), ?wx=snow|snow1|snow3|
   rain|rain3|fog|clear|snowfall (depth), ?kp=6, ?snow=clean|frost|beanie|frost+beanie|flakes|frost+flakes (the look of the day on
   a snow day, see snowLook). PNSeason._force({...}) does the same from a test (snow: "<look>", "" = back to the daily pick).
   I-144 (owner 21 Nov "the snow on the button looks bad"; default B4, lane olbtn 24 Nov): on a snow day the ÖL! button gets ONE
   look per day, the same all day, picked by a number seeded by the Stockholm date (snowLook). js/seasondress.js draws it. */
(function () {
  "use strict";
  var W = window, D = W.document;
  var CAL = W.PNCal, LIVE_REF = "wcdskpcevbhouvbytkhv", KP_URL = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json";
  var KP_KEY = "pn_season_kp", KP_TTL = 3 * 3600e3;

  /* ---------- the phone: its time zone, country and languages (js/seasoncal.js). Read again once a minute: people travel ---------- */
  var force = { off: 0, wx: null, kp: null, snow: "", tz: "", langs: null, set: false }, env = null, envAt = 0;
  function mapLat() { try { var b = W.BASEMAP; return b && b.isMapbox() && b.mapbox() ? b.mapbox().getMapboxMap().getCenter().lat : null; } catch (e) { return null; } }
  function phone() { var t = Date.now(); if (!env || t - envAt > 55000) { env = CAL.me(force.tz, force.langs); envAt = t; } env.lat = mapLat(); return env; }
  function parts(ms) { return CAL.parts(ms, phone().tz); }
  function wallMs(iso) { return CAL.msOf(iso, phone().tz); }   // "2026-12-13T20:00" on the phone's clock → ms
  function midsummerEve(y) { var q = new Date(CAL.day("M+0", y) * 864e5); return q.getUTCDate(); }   // day of June
  function at(ms) { return CAL.at(ms, phone()); }

  // I-144 B4: the snow look of one day. Same date = same look (all day, on every phone); never the same look two days
  // in a row, and each look once in every block of 4 days (a shuffle of the 4 looks seeded by the block number).
  // No hat that day: clean (B1) / frost rim (B2) / knit beanie + flakes (B3) / frost + beanie (B2 + B3).
  // A season-hat day (Christmas, New Year ...): the hat stays, so no beanie: clean / frost / flakes / frost + flakes.
  var SNOW_LOOKS = ["clean", "frost", "beanie", "frost+beanie"], SNOW_LOOKS_HAT = ["clean", "frost", "flakes", "frost+flakes"];
  function shuffle4(block) {   // a fixed order of 0-3 for this block of 4 days (FNV-1a seed, then an LCG)
    var o = [0, 1, 2, 3], h = 2166136261, str = "pn-snow-" + block, i, j, t;
    for (i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    for (i = 3; i > 0; i--) { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; j = (h >>> 8) % (i + 1); t = o[i]; o[i] = o[j]; o[j] = t; }
    return o;
  }
  function snowLook(y, mo, d, hat) {
    var n = Math.floor(Date.UTC(y, mo - 1, d) / 864e5), blk = Math.floor(n / 4), o = shuffle4(blk), t;
    if (shuffle4(blk - 1)[3] === o[0]) { t = o[0]; o[0] = o[1]; o[1] = t; }   // the 4th day of the last block never repeats (only o[0], o[1] move)
    return (hat ? SNOW_LOOKS_HAT : SNOW_LOOKS)[o[n - blk * 4]];
  }
  function snowOk(v) { return SNOW_LOOKS.indexOf(v) >= 0 || SNOW_LOOKS_HAT.indexOf(v) >= 0; }

  /* ---------- weather (js/ute.js data) ---------- */
  var SNOW = { 71: 1, 77: 1, 85: 1, 73: 2, 75: 3, 86: 3 };
  var RAIN = { 51: 1, 53: 1, 56: 1, 61: 1, 66: 1, 80: 1, 55: 2, 57: 2, 63: 2, 81: 2, 65: 3, 67: 3, 82: 3, 95: 3, 96: 3, 99: 3 };
  // d = UTE.current().d: { code, cloud, day, sd (snow depth, cm) } → { snow 0-3, rain 0-3, fog, clear, fallen }
  function wxOf(d) {
    var o = { snow: 0, rain: 0, fog: false, clear: false, fallen: false, code: -1 };
    if (!d) return o;
    var c = d.code | 0; o.code = c;
    o.snow = SNOW[c] || 0; o.rain = RAIN[c] || 0; o.fog = c === 45 || c === 48;
    o.clear = (d.cloud | 0) < 30 && !d.day && c <= 3;
    o.fallen = +d.sd > 2;
    return o;
  }
  // the aurora rule: Kp 5+ (4 north of 62°N, 3 north of 65°N), dark, clear
  function auroraOK(kp, lat, wx) { var need = lat >= 65 ? 3 : lat >= 62 ? 4 : 5; return +kp >= need && !!(wx && wx.clear); }

  /* ---------- test hook (test builds only) ---------- */
  function testBuild() {
    try {
      if (W.PN_DEV === true) return true;
      var h = (W.location && W.location.hostname) || "", path = (W.location && W.location.pathname) || "";
      if (/^(localhost|127\.0\.0\.1|\[?::1\]?|192\.168\.[\d.]+|10\.[\d.]+)$/.test(h) || /\/test\//.test(path)) return true;
      var c = W.OLNU_CONFIG || {}; if (c.SUPABASE_URL && String(c.SUPABASE_URL).indexOf(LIVE_REF) < 0) return true;   // the staging config
    } catch (e) {}
    return false;
  }
  var NAMED = { xmas: "2026-12-06T20:00", lucia: "2026-12-13T20:00", newyear: "2026-12-31T21:00", fireworks: "2027-01-01T00:00", valborg: "2027-04-30T21:00",
    spring: "2027-05-12T20:00", midsummer: "2027-06-25T21:00", autumn: "2026-10-16T20:00", winter: "2027-03-12T20:00", normal: "2026-11-20T20:00",
    star: "2027-01-05T20:00", orthojul: "2027-01-06T20:00", knut: "2027-01-13T20:30", lunar: "2027-02-05T21:00", semla: "2027-02-09T18:00", heart: "2027-02-14T20:00" };
  function readQuery() {
    if (!testBuild()) return;
    var q = {}; try { (W.location.search || "").replace(/^\?/, "").split("&").forEach(function (kv) { var a = kv.split("="); if (a[0]) q[decodeURIComponent(a[0])] = decodeURIComponent(a[1] || ""); }); } catch (e) {}
    var o = {};
    if (q.tz) o.tz = q.tz; if (q.langs) o.langs = q.langs.split(",");
    if (q.date) o.date = q.date; else if (q.season && NAMED[q.season]) o.date = NAMED[q.season];
    if (q.wx) o.wx = q.wx;
    if (q.kp) o.kp = +q.kp;
    if (q.snow) o.snow = q.snow.replace(/ /g, "+");   // "+" in a query string arrives as a space
    if (o.date || o.wx || o.kp != null || o.snow || o.tz || o.langs) setForce(o);
  }
  function wxPreset(s) {
    var P = { snow: { code: 73, cloud: 100, day: false, sd: 0 }, snow1: { code: 71, cloud: 100, day: false, sd: 0 }, snow3: { code: 75, cloud: 100, day: false, sd: 6 },
      snowfall: { code: 3, cloud: 90, day: false, sd: 8 }, rain: { code: 61, cloud: 100, day: false, sd: 0 }, rain3: { code: 65, cloud: 100, day: false, sd: 0 },
      fog: { code: 45, cloud: 100, day: false, sd: 0 }, clear: { code: 0, cloud: 5, day: false, sd: 0 }, none: { code: 2, cloud: 60, day: false, sd: 0 } };
    var x = P[String(s).replace(/\+.*/, "")] || null;
    if (x && /\+fallen/.test(s)) x = Object.assign({}, x, { sd: 8 });
    return x;
  }
  function setForce(o) {
    if (!testBuild()) return false;
    if (o.tz !== undefined) force.tz = o.tz; if (o.langs !== undefined) force.langs = o.langs; env = null;
    if (o.date) { var t = wallMs(o.date); if (isFinite(t)) force.off = t - Date.now(); }
    if (o.season && NAMED[o.season] && !o.date) force.off = wallMs(NAMED[o.season]) - Date.now();
    if (o.wx !== undefined) force.wx = o.wx ? wxPreset(o.wx) : null;
    if (o.kp !== undefined) force.kp = o.kp;
    if (o.snow !== undefined) force.snow = snowOk(o.snow) ? o.snow : "";
    force.set = true; check(true);
    return true;
  }

  /* ---------- live state ---------- */
  function now() { return Date.now() + force.off; }
  // the weather of js/ute.js. Research T13 (1 Jan 2027): a cold start showed none for up to 60 s, and the white town went dark and white
  // again, because an answer older than 30 min counted as no weather. Now the last answer on the phone counts at once: what falls from
  // the sky is believed for 75 min, snow on the ground for 12 h. Never the weather of an other town (js/ute.js cell)
  var WX_SKY = 75 * 60e3, WX_GROUND = 12 * 3600e3;
  function wxNow() {
    if (force.wx) return wxOf(force.wx);
    var c = null, o, age, cell = "";
    try { c = (W.UTE && W.UTE.current && W.UTE.current()) || JSON.parse(W.localStorage.getItem("olnu.ute.wx") || "null"); cell = W.UTE && W.UTE.cell ? W.UTE.cell() : ""; } catch (e) {}
    if (c && cell && c.cell !== cell) c = null;   // "" = js/ute.js does not know yet where I am
    age = c ? Date.now() - c.at : 1e12; o = wxOf(age < WX_GROUND ? c.d : null);
    if (age > WX_SKY) { o.snow = o.rain = 0; o.fog = o.clear = false; o.code = -1; }
    return o;
  }
  function kpNow() {
    if (force.kp != null) return force.kp;
    try { var c = JSON.parse(W.localStorage.getItem(KP_KEY) || "null"); return c && Date.now() - c.at < KP_TTL ? c.kp : 0; } catch (e) { return 0; }
  }
  var kpBusy = false;
  // NOAA SWPC Kp, at most once per 3 hours (cache in localStorage), only when the caller says it is dark and clear
  function loadKp() {
    if (force.kp != null || kpBusy || D.hidden || !W.fetch) return;
    try { var c = JSON.parse(W.localStorage.getItem(KP_KEY) || "null"); if (c && Date.now() - c.at < KP_TTL) return; } catch (e) {}
    kpBusy = true;
    W.fetch(KP_URL, { credentials: "omit", cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      var kp = 0;
      if (j && j.length) { var last = j[j.length - 1]; kp = +(Array.isArray(last) ? last[1] : last.Kp != null ? last.Kp : last.kp_index) || 0; }
      try { W.localStorage.setItem(KP_KEY, JSON.stringify({ at: Date.now(), kp: kp })); } catch (e) {}
      check(true);
    }).catch(function () { try { W.localStorage.setItem(KP_KEY, JSON.stringify({ at: Date.now(), kp: 0 })); } catch (e) {} })
      .then(function () { kpBusy = false; });
  }
  var cur = null, sig = "", subs = [];
  function state() {
    var t = now(), s = at(t), wx = wxNow();
    s.now = t; s.wx = wx; s.kp = kpNow(); s.env = phone();
    // the weather grows the tap family and the dress (sheet 13: "Normal + snowflake burst when it snows", "Snow cap when it snows")
    s.snowcap = wx.snow > 0;
    // I-144 B4: the look of the snow on the button today ("" = no snow). A hat day never gets the beanie (the hat stays).
    s.snowlook = !s.snowcap ? "" : force.snow ? (s.dress ? force.snow.replace("beanie", "flakes") : force.snow.replace("flakes", "beanie"))
      : snowLook(s.p.y, s.p.mo, s.p.d, !!s.dress);
    s.forced = force.set;
    return s;
  }
  function check(loud) {
    var s = state(), g = [alive(), s.key, s.tap, s.dress, s.color, s.glogg, s.snowcap, s.snowlook, s.wx.snow, s.wx.rain, s.wx.fog, s.wx.fallen, s.wx.clear, s.kp, s.map.advent, s.map.fireworks, s.map.fire, s.p.h,
      s.tz, s.signs.length, s.cards.length && s.cards[0].id, s.map.treeout, s.map.lanterns, s.map.autumn, s.map.spring].join("|");
    cur = s;
    if (g !== sig || loud) { sig = g; subs.slice().forEach(function (f) { try { f(s); } catch (e) {} }); try { D.dispatchEvent(new CustomEvent("pnseason:change", { detail: s })); } catch (e) {} }
    return s;
  }

  /* ---------- switches shared by the season modules ---------- */
  function reduced() { try { return W.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
  function alive() { try { return W.localStorage.getItem("pn_alive_off") !== "1"; } catch (e) { return true; } }   // "Levande karta" (js/alive.js)
  // the light version for weak phones: little memory, Data Saver, few cores, or ?light=1
  function light() {
    try {
      var n = W.navigator, c = n.connection;
      if (/[?&]light=1(&|$)/.test(W.location.search)) return true;
      if (/[?&]light=0(&|$)/.test(W.location.search) || W.__PN_LIGHT === false) return false;   // pictures / tests: the full version
      return !!((c && c.saveData) || (n.deviceMemory && n.deviceMemory < 4) || (n.hardwareConcurrency && n.hardwareConcurrency < 4));
    } catch (e) { return false; }
  }
  function off() {   // kill switch: PN.CFG.seasons === false or ?seasons=0
    try { if (/[?&]seasons=0(&|$)/.test(W.location.search)) return true; var c = (W.PN && W.PN.CFG) || W.OLNU_CONFIG || {}; return c.seasons === false || c.seasons === 0; } catch (e) { return false; }
  }

  W.PNSeason = {
    now: function () { return cur || check(false); },
    on: function (f) { if (typeof f === "function") subs.push(f); },
    check: function () { return check(false); },
    clock: now, phone: phone,
    loadKp: loadKp, auroraOK: auroraOK,
    reduced: reduced, alive: alive, light: light, off: off, store: function () { return !!W.OLNU_STORE; },
    testBuild: testBuild,
    _force: setForce,
    _at: at, _parts: parts, _midsummerEve: midsummerEve, _snowLook: snowLook, _wxOf: wxOf, _wallMs: wallMs
  };
  readQuery();
  check(false);
  // the clock moves on: once a minute (the minute-exact things, e.g. fireworks at 00:00, ask PNSeason.clock() themselves)
  try { W.setInterval(function () { if (!D.hidden) check(false); }, 60000); D.addEventListener("visibilitychange", function () { if (!D.hidden) check(false); }); } catch (e) {}
})();
