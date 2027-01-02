/* PintsNow — SEASON CALENDAR (owner 1 Jan 2027: "You can prepare for Chinese New Year. You can prepare for the Slavic Christmas or
   New Year's. You can prepare for all of these things."). window.PNCal. ONE table (ROWS): which days there are, for which phones,
   and what the button, the map and the card show. Pure date maths: no DOM, no network, nothing stored, nothing sent.
   Read by js/seasonclock.js (the state), js/seasonmap.js and js/mapobj.js (the map), js/nycount.js (midnight), js/seasoncard.js.
   - THE TIME = the wall time of the phone. Before, it was Stockholm for the whole world: New York got its New Year fireworks at
     18:00. A phone with no real zone (UTC, an old browser, a test machine) = Stockholm, our home.
   - WHO: none = everybody. "se.fi:sv.fi" = phones in these countries (from the time zone) or with one of these languages among
     the first three. "-kr.mn" = everybody but these. No permission and no position is needed for it.
   - WHERE (`at`): the map pieces of the row stand only in towns of these countries ("-xx.yy" = not there). Parks in Tokyo got
     Valborg fires. `there` = people who look at a town in these countries see the sign too, also when it is not their feast.
   - THE LOOK = [hat, colour, mark] of the button: the row with the highest prio wins, always as one piece. Map pieces and signs of
     all rows that are on now are drawn together.
   - A day ends at 05:00 like the rest of the app, when people are out. Facts, sources and texts: ops repo, R3-seasons.md.
   - Moon feasts are a table: a new year is added by hand, together with the picture of its animal. */
(function () {
  "use strict";
  var W = window, HOME = "Europe/Stockholm", DAY = 864e5;

  /* ---------- the clock ---------- */
  function zoneOf() {
    var z = ""; try { z = new Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {}
    return !z || /^(UTC|GMT|UCT|Etc\/.*)$/.test(z) ? HOME : z;
  }
  var fm = {};
  function parts(ms, tz) {   // wall clock there: { y, mo (1-12), d, h, mi, dow (0 = Sunday) }
    tz = tz || zoneOf();
    try {
      if (!fm[tz]) fm[tz] = new Intl.DateTimeFormat("en-GB", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
      var o = {}; fm[tz].formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = +p.value; });
      return { y: o.year, mo: o.month, d: o.day, h: o.hour % 24, mi: o.minute, dow: dow(num(o.year, o.month, o.day)) };
    } catch (e) { var x = new Date(ms); return { y: x.getFullYear(), mo: x.getMonth() + 1, d: x.getDate(), h: x.getHours(), mi: x.getMinutes(), dow: x.getDay() }; }
  }
  // "2027-01-06T20:00" on the wall there → ms (the offset is found by two correction steps, so summer time is right too)
  function msOf(iso, tz) {
    var m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d)(?::(\d\d))?)?$/.exec(String(iso || "")); if (!m) return NaN;
    var want = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 20), +(m[5] || 0)), t = want;
    for (var i = 0; i < 2; i++) { var p = parts(t, tz); t += want - Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi); }
    return t + (+(m[6] || 0)) * 1000;
  }

  /* ---------- days as numbers (days since 1 Jan 1970) and the movable ones ---------- */
  function num(y, mo, d) { return Math.round(Date.UTC(y, mo - 1, d) / DAY); }
  function dow(n) { return (n + 4) % 7; }
  function easter(y) {   // Western Easter Sunday
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
      h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), q = h + l - 7 * m + 114;
    return num(y, Math.floor(q / 31), (q % 31) + 1);
  }
  function easterO(y) {   // Orthodox Easter Sunday: the old (Julian) calendar + 13 days (1900-2099)
    var a = y % 4, b = y % 7, c = y % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7, s = d + e + 114;
    return num(y, Math.floor(s / 31), (s % 31) + 1) + 13;
  }
  function advent1(y) { var n = num(y, 12, 24); return n - dow(n) - 21; }   // the Sunday on or before 24 December is the 4th
  function midsummer(y) { var n = num(y, 6, 19); return n + (5 - dow(n) + 7) % 7; }   // the Friday in 19-25 June
  // the new moon of the Lunar New Year: China, Vietnam, Singapore ... and, one day later in 2027, Korea and Mongolia (Hong Kong Observatory)
  var MOON = { L: { 2027: [2, 6] }, K: { 2027: [2, 7] } };
  var FEAST = { W: easter, O: easterO, A: advent1, M: midsummer };
  // "1-5" = 5 January · "W-47" = 47 days before Western Easter · O Orthodox Easter · A first Advent · M Midsummer Eve · L / K = MOON
  function day(rule, y) {
    var m = /^(\d+)-(\d+)$/.exec(rule); if (m) return num(y, +m[1], +m[2]);
    m = /^([WOAMLK])([+-]\d+)$/.exec(rule); if (!m) return NaN;
    var t = MOON[m[1]]; if (t) return t[y] ? num(y, t[y][0], t[y][1]) + (+m[2]) : NaN;
    return FEAST[m[1]](y) + (+m[2]);
  }

  /* ---------- who and where ---------- */
  // the last part of the time zone → the country. Only countries that a row below names
  var CITY = {
    se: "Stockholm", fi: "Helsinki Mariehamn", no: "Oslo Longyearbyen Jan_Mayen", dk: "Copenhagen Faroe Faeroe", ee: "Tallinn", de: "Berlin Busingen", at: "Vienna",
    ch: "Zurich", ua: "Kyiv Kiev Uzhgorod Zaporozhye",
    ru: "Moscow Kaliningrad Samara Volgograd Saratov Astrakhan Ulyanovsk Kirov Yekaterinburg Omsk Novosibirsk Barnaul Tomsk Novokuznetsk Krasnoyarsk Irkutsk Chita Yakutsk Khandyga Vladivostok Ust-Nera Magadan Sakhalin Srednekolymsk Kamchatka Anadyr",
    by: "Minsk", rs: "Belgrade", me: "Podgorica", mk: "Skopje", ba: "Sarajevo", ge: "Tbilisi", am: "Yerevan", md: "Chisinau", bg: "Sofia", ro: "Bucharest", gr: "Athens", cy: "Nicosia Famagusta",
    kz: "Almaty Qyzylorda Qostanay Kostanay Aqtobe Aqtau Atyrau Oral", kg: "Bishkek", et: "Addis_Ababa", er: "Asmara Asmera", eg: "Cairo",
    cn: "Shanghai Urumqi Chongqing Harbin", hk: "Hong_Kong", mo: "Macau", tw: "Taipei", sg: "Singapore", my: "Kuala_Lumpur Kuching", vn: "Ho_Chi_Minh Saigon",
    id: "Jakarta Pontianak Makassar Jayapura", ph: "Manila", bn: "Brunei", kr: "Seoul", kp: "Pyongyang", mn: "Ulaanbaatar Hovd Choibalsan", bt: "Thimphu Thimbu",
    af: "Kabul", dz: "Algiers", ir: "Tehran", kw: "Kuwait", ly: "Tripoli", mr: "Nouakchott", mv: "Maldives", pk: "Karachi", sa: "Riyadh", sd: "Khartoum",
    so: "Mogadishu", ye: "Aden"
  };
  // zones with the other summer, and zones with no autumn at all (the leaves hat and the spring mark stay away there)
  var SOUTH = /^(Australia|Antarctica|America\/Argentina)\/|\/(Auckland|Chatham|Johannesburg|Maseru|Mbabane|Windhoek|Gaborone|Harare|Maputo|Santiago|Punta_Arenas|Montevideo|Asuncion|Sao_Paulo|Stanley|Buenos_Aires|Cordoba|Mendoza|Ushuaia)$/;
  var TROPIC = /^(Pacific|Indian)\/(?!Auckland|Chatham)|^Africa\/(?!Cairo|Tunis|Algiers|Casablanca|Tripoli|Ceuta|El_Aaiun|Johannesburg|Maseru|Mbabane|Windhoek|Gaborone|Harare|Maputo)|\/(Singapore|Bangkok|Manila|Jakarta|Makassar|Jayapura|Kuala_Lumpur|Kuching|Ho_Chi_Minh|Saigon|Hong_Kong|Macau|Taipei|Kolkata|Calcutta|Colombo|Dhaka|Dubai|Muscat|Riyadh|Phnom_Penh|Vientiane|Yangon|Rangoon|Brunei|Bogota|Lima|Caracas|Panama|Guayaquil|La_Paz|Mexico_City|Cancun|Havana|Puerto_Rico|Jamaica|Costa_Rica|Guatemala|Managua|Tegucigalpa|El_Salvador|Santo_Domingo|Manaus|Bahia|Recife|Fortaleza)$/;
  var cc = null;
  function countryOf(tz) {
    if (!cc) { cc = {}; Object.keys(CITY).forEach(function (k) { CITY[k].split(" ").forEach(function (n) { cc[n] = k; }); }); }
    return cc[String(tz || "").split("/").pop()] || "";
  }
  function bandOf(tz) { return SOUTH.test(tz) ? -40 : TROPIC.test(tz) ? 5 : 60; }   // a rough latitude
  function nature(lat, p) { var k = lat > 30 ? 0 : lat < -30 ? 6 : -1, mo = k < 0 ? 0 : (p.mo + k - 1) % 12 + 1; return mo === 10 ? "autumn" : mo === 4 || mo === 5 ? "spring" : ""; }
  // the phone: { tz, cc, langs, band }
  function me(tz, langs) {
    var z = tz || zoneOf(), n = W.navigator || {}, l = langs || (n.languages && n.languages.length ? n.languages : [n.language || "sv"]);
    var L = []; Array.prototype.forEach.call(l, function (x) { x = String(x).toLowerCase().split("-")[0]; if (L.indexOf(x) < 0) L.push(x); });   // "sv-SE, sv, en-US" = sv, en
    return { tz: z, cc: countryOf(z), band: bandOf(z), langs: L.slice(0, 3) };
  }
  function has(list, x) { return !!x && ("." + list + ".").indexOf("." + String(x).toLowerCase() + ".") >= 0; }
  function inList(list, c) { return !list ? true : list.charAt(0) === "-" ? !has(list.slice(1), c) : has(list, c); }
  function forMe(who, e) {
    if (!who || who.charAt(0) === "-") return inList(who, e.cc);
    var w = who.split(":"); return has(w[0], e.cc) || (e.cc !== "ua" && e.langs.some(function (l) { return has(w[1] || "", l); }));   // in Ukraine the January days follow the country, not the language
  }

  /* ---------- THE TABLE ---------- */
  var NORD = "se.fi.no:sv.fi.nb.nn.no", SF = "se.fi:sv.fi", QUIET = "-af.bn.dz.ir.kw.ly.mr.mv.pk.sa.sd.so.ye";
  var XMAS7 = "ru.by.rs.me.mk.ge.md.kz.kg.et.er.eg.ba:ru.be.sr.mk.ka.am.ti", OLDNY = "ru.by.rs.me.mk.ge.am.md.ba:ru.be.sr.mk.ka.hy";   // who keeps 7 and 14 January (Ukraine moved to 25 December: not here)
  var LUNAR = "cn.hk.mo.tw.sg.my.vn.id.ph.bn", LUNARME = LUNAR + ":zh.vi", KOREA = "kr.kp.mn.bt";
  // a = from, b = to: [day rule, hour]. look = [hat, colour, mark]. key = the name of the season. map = flags for js/seasonmap.js.
  // sign = a sign of js/mapobj.js. card = a text of js/seasoncard.js. mid = the countdown of js/nycount.js to 00:00 of that day
  var ROWS = [
    /* the year */
    { key: "winter", a: ["1-14", 0], b: ["4-1", 0], prio: 1 },
    { key: "spring", a: ["4-1", 0], b: ["6-1", 0], prio: 2, look: ["", "", "spring"], north: 1 },
    { key: "autumn", a: ["10-1", 0], b: ["11-1", 0], prio: 2, look: ["leaves", "autumn", "autumn"], north: 1 },
    /* Christmas: to Epiphany for the world, to Knut (13 January) in the north */
    { key: "xmas", a: ["12-1", 0], b: ["1-7", 0], prio: 10, look: ["santa", "xmas", "xmas"] },
    { key: "xmas", a: ["1-7", 0], b: ["1-14", 0], who: NORD, prio: 10, look: ["santa", "xmas", "xmas"] },
    { glogg: 1, a: ["12-1", 0], b: ["12-27", 0], who: "se.fi.no.dk.de.at.ch:sv.fi.nb.nn.no.da" },
    { map: "tree lights", a: ["12-1", 0], b: ["1-7", 0], at: QUIET },
    { map: "tree lights", a: ["1-7", 0], b: ["1-13", 18], at: "se.fi.no" },
    { map: "treeout", a: ["1-13", 18], b: ["1-14", 5], at: "se.fi.no" },
    { map: "advent", a: ["A+0", 0], b: ["12-27", 0], at: QUIET },
    { sign: "advent", a: ["A+0", 0], b: ["A+1", 0], at: "se.fi.no.dk.de.at.ch" }, { sign: "advent", a: ["A+7", 0], b: ["A+8", 0], at: "se.fi.no.dk.de.at.ch" },
    { sign: "advent", a: ["A+14", 0], b: ["A+15", 0], at: "se.fi.no.dk.de.at.ch" }, { sign: "advent", a: ["A+21", 0], b: ["A+22", 0], at: "se.fi.no.dk.de.at.ch" },
    { key: "lucia", map: "lucia", sign: "lucia", a: ["12-13", 0], b: ["12-14", 0], at: "se.fi.no.dk", prio: 12 },
    /* New Year: each phone has its own midnight */
    { key: "newyear", a: ["12-31", 18], b: ["1-2", 0], prio: 60, look: ["party", "newyear", "newyear"], mid: ["1-1", 6] },
    { map: "fireworks", a: ["1-1", 0], b: ["1-1", 3] }, { map: "fireworks", a: ["1-1", 15], b: ["1-2", 0] },
    { sign: "year", a: ["1-1", 0], b: ["1-4", 0] },
    /* the star: star singers (Epiphany) and Orthodox Christmas */
    { key: "star", a: ["1-5", 15], b: ["1-8", 5], prio: 70, look: ["star", "ep", "star"] },
    { sign: "star", a: ["1-5", 15], b: ["1-6", 16], at: QUIET }, { card: "star", a: ["1-5", 15], b: ["1-6", 5], prio: 70 },
    { card: "trettondag", a: ["1-6", 5], b: ["1-7", 5], who: SF, prio: 76 },   // a red day here: our own day first, and one line says what the star on the water is from 16:00 (review 1 Jan 2027)
    { sign: "orthojul", a: ["1-6", 16], b: ["1-8", 5], at: QUIET }, { card: "orthoeve", a: ["1-6", 16], b: ["1-7", 5], who: XMAS7, prio: 77, mine: XMAS7 }, { card: "orthoeve", a: ["1-6", 16], b: ["1-7", 5], prio: 75, mine: XMAS7 }, { card: "orthojul", a: ["1-7", 5], b: ["1-8", 5], prio: 75, mine: XMAS7 },
    /* the goat: Tjugondag Knut in the north, the Old New Year */
    { key: "knut", a: ["1-13", 18], b: ["1-14", 5], who: NORD, prio: 70, look: ["goat", "", "goat"] },
    { sign: "knut", a: ["1-13", 18], b: ["1-14", 5], at: "se.fi.no" }, { card: "knut", a: ["1-13", 18], b: ["1-14", 5], who: NORD, prio: 70 },
    { key: "oldny", a: ["1-13", 18], b: ["1-15", 5], who: OLDNY, prio: 75, look: ["party", "newyear", "newyear"], mid: ["1-14", 2] },
    { sign: "oldny", a: ["1-13", 18], b: ["1-15", 5], who: OLDNY }, { card: "oldny", a: ["1-13", 18], b: ["1-15", 5], who: OLDNY, prio: 75, mine: OLDNY }, { map: "fireworks", a: ["1-14", 0], b: ["1-14", 1], who: OLDNY },
    /* the Lunar New Year, in 2027 the year of the goat. Korea and Mongolia have it one day later */
    // 6 February 2027 is also the national day of the Sami: in Sweden, Norway and Finland the day is theirs, and the lion comes on the two evenings
    { key: "lunar", a: ["L-1", 18], b: ["L+0", 5], who: "-" + KOREA, prio: 70, look: ["lion", "ln", "lantern"] }, { key: "lunar", a: ["L+0", 5], b: ["L+0", 18], who: "-" + KOREA + ".se.no.fi", prio: 70, look: ["lion", "ln", "lantern"] },
    { key: "lunar", a: ["L+0", 18], b: ["L+1", 5], who: "-" + KOREA, prio: 70, look: ["lion", "ln", "lantern"] },
    { key: "seollal", a: ["K-1", 18], b: ["K+1", 5], who: KOREA + ":ko", prio: 72, look: ["pouch", "ln", "lantern"] },
    { sign: "lunar", a: ["L-1", 18], b: ["L+2", 5] }, { map: "lanterns", a: ["L-1", 18], b: ["L+2", 5] }, { map: "lanterns", a: ["L+14", 12], b: ["L+15", 5] },   // the feast and the Lantern Festival; 16 days of red dots were too much
    { card: "lunar", a: ["L-1", 18], b: ["L+0", 5], who: "-" + KOREA, prio: 70, mine: LUNARME }, { card: "lunar", a: ["L+0", 5], b: ["L+1", 5], who: "-" + KOREA, prio: 69, mine: LUNARME }, { card: "seollal", a: ["K-1", 18], b: ["K+1", 5], who: KOREA + ":ko", prio: 72, mine: KOREA + ":ko" },
    { a: ["L-1", 18], b: ["L+0", 5], who: LUNARME, mid: ["L+0", 2], key: "lunar", prio: 69 }, { a: ["K-1", 18], b: ["K+0", 5], who: KOREA + ":ko", mid: ["K+0", 2], key: "seollal", prio: 69 },
    { map: "fireworks", a: ["L+0", 0], b: ["L+0", 1], who: LUNARME }, { map: "fireworks", a: ["K+0", 0], b: ["K+0", 1], who: KOREA + ":ko" },
    { card: "sami", a: ["2-6", 5], b: ["2-7", 5], who: "se.no.fi:se.smj.sma", prio: 80 },   // the national day of the Sami: a card, no costume
    { card: "renri", a: ["L+6", 12], b: ["L+7", 5], who: LUNARME, prio: 55 },   // day 7 = everybody's birthday: only for people who know the day
    { card: "lanternfest", a: ["L+14", 12], b: ["L+15", 5], prio: 65 },
    /* February to June */
    { key: "semla", a: ["W-47", 5], b: ["W-46", 5], who: "se.fi.ee:sv.fi.et", prio: 50, look: ["semla", "semla", "semla"] },
    { sign: "semla", a: ["W-47", 5], b: ["W-46", 5], at: "se.fi.ee" }, { card: "semla", a: ["W-47", 5], b: ["W-46", 5], who: "se.fi.ee:sv.fi.et", prio: 50 },
    { key: "heart", a: ["2-14", 5], b: ["2-15", 5], prio: 50, look: ["hearts", "heart", "heart"] },
    { sign: "heart", a: ["2-14", 5], b: ["2-15", 5], at: QUIET }, { card: "heart", a: ["2-14", 5], b: ["2-15", 5], prio: 50 },
    { sign: "easter", a: ["W-3", 15], b: ["W+2", 0], at: QUIET + ".ru.by.ua.rs.me.mk.ge.am.md.bg.ro.gr.cy.et.er" },   // the Orthodox Easter is later
    { key: "easter", a: ["W-3", 15], b: ["W+2", 0], who: QUIET + ".ru.by.ua.rs.me.mk.ge.am.md.bg.ro.gr.cy.et.er", prio: 50, look: ["easter", "", "spring"] },   // a nest with painted eggs and the feathers of the påskris
    { key: "valborg", a: ["4-30", 0], b: ["5-1", 0], who: SF, prio: 60, look: ["cap", "valborg", "valborg"] },
    { map: "fire", a: ["4-30", 18], b: ["5-1", 1], at: "se.fi" },
    { key: "midsummer", a: ["M+0", 0], b: ["M+2", 0], who: SF, prio: 60, look: ["crown", "midsummer", "midsummer"] },
    { map: "midsummer", sign: "maypole", a: ["M+0", 0], b: ["M+2", 0], at: "se.fi" },
    /* August and October */
    { sign: "moon", a: ["8-7", 0], b: ["9-1", 0], dow: 6, at: "se.fi" },
    { sign: "pumpkin", a: ["10-29", 0], b: ["11-1", 5], at: QUIET }
  ];

  /* ---------- what is on ---------- */
  function on(r, p) {   // is the window of row r open at the wall time p? (a window may cross New Year)
    if (r.dow != null && p.dow !== r.dow) return false;
    var t = (num(p.y, p.mo, p.d) + p.h / 24 + p.mi / 1440);
    for (var y = p.y - 1; y <= p.y; y++) { var a = day(r.a[0], y) + r.a[1] / 24, b = day(r.b[0], y); if (b < a - 1) b = day(r.b[0], y + 1); b += r.b[1] / 24; if (t >= a - 1e-9 && t < b - 1e-9) return true; }
    return false;
  }
  function adventN(y, mo, d) { var n = num(y, mo, d) - advent1(y); return n < 0 || mo * 100 + d > 1226 ? 0 : Math.min(4, 1 + Math.floor(n / 7)); }   // candles lit, to 26 December
  // the state of one moment for one phone. map.at = where each map piece may stand
  function at(ms, e) {
    e = e || me(); var p = parts(ms, e.tz), M = { at: {}, advent: 0 }, s = { key: "normal", tap: "normal", dress: "", color: "", glogg: false, map: M, signs: [], cards: [], p: p, tz: e.tz };
    ["tree", "lights", "treeout", "lucia", "fireworks", "fire", "midsummer", "autumn", "spring", "lanterns"].forEach(function (k) { M[k] = false; }); M.fwStart = 0;
    var L = ROWS.filter(function (r) { return on(r, p) && !(r.north && nature(e.band, p) !== r.key); }).sort(function (x, y) { return (y.prio || 0) - (x.prio || 0); }), look = null;
    L.forEach(function (r) {
      if (r.sign) s.signs.push(r);   // who sees a sign also depends on the town in view: signs()
      if (!forMe(r.who, e)) return;
      if (r.key && s.key === "normal") s.key = r.key;
      if (r.look && !look) look = r.look;
      if (r.glogg) s.glogg = true;
      if (r.card && !s.cards.some(function (c) { return c.id === r.card; })) s.cards.push({ id: r.card, mine: !!r.mine && forMe(r.mine, e) });
      if (r.map) r.map.split(" ").forEach(function (k) { M[k] = true; M.at[k] = r.at || ""; if (k === "fireworks") M.fwStart = ms - ((p.h - r.a[1]) * 60 + p.mi) * 60e3 - ((ms % 60e3) + 60e3) % 60e3; });
    });
    if (look) { s.dress = look[0]; s.color = look[1]; s.tap = look[2]; }
    if (look && look[1] !== "xmas") s.glogg = false;   // the glass belongs to the Christmas button
    M.advent = M.advent ? adventN(p.y, p.mo, p.d) : 0; var q = nature(e.lat == null ? e.band : e.lat, p); M.autumn = q === "autumn"; M.spring = q === "spring";
    return s;
  }
  // the signs for the town in view (view = its country, "" = not known: then the country of the phone counts; "?" = a country that no row names)
  function signs(s, e, view) { var c = view || e.cc || "?"; return s.signs.filter(function (r) { return inList(r.at || "", c) && (forMe(r.who, e) || has(r.there || "", c)); }).map(function (r) { return r.sign; }); }
  function here(where, e, view) { return inList(where || "", view || e.cc || "?"); }
  // the next midnight that we count down to: { ms, id } while its window is open (and 60 s after it), else the time to look again
  function midnight(ms, e) {
    e = e || me(); var p = parts(ms, e.tz), best = null;
    ROWS.forEach(function (r) {
      if (!r.mid || !forMe(r.who, e)) return;
      for (var y = p.y; y <= p.y + 1; y++) { var n = day(r.mid[0], y); if (!(n > 0)) continue; var d = new Date(n * DAY), t = msOf(d.toISOString().slice(0, 10) + "T00:00", e.tz); if (ms < t + 6e4 && (!best || t < best.ms)) best = { ms: t, from: t - r.mid[1] * 36e5, id: r.key }; }
    });
    return best;
  }

  W.PNCal = { me: me, parts: parts, msOf: msOf, at: at, signs: signs, here: here, midnight: midnight, nature: nature, countryOf: countryOf, bandOf: bandOf, adventN: adventN, dow: dow, num: num,
    day: day, _on: on, _rows: ROWS, _forMe: forMe };
})();
