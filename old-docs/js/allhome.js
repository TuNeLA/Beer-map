/* PintsNow — PN.allHome: the last and best moment of a night out (lane party, 1 Jan 2027; research T7 B3, item 3).
   When everybody of my group who was out is home, the group gets one calm moment: one golden crown over the town, the faces,
   one line. No sound, no push, no number of drinks. Once for each group and night.
   SWITCH: off until PN.CFG.allHome === true. Why: nobody can press "Jag är hemma" since 12 November (research R8 2.2); lane home
   repairs it. Turn it on when that is live and the signal has been right for some nights.
   It says it ONLY when it is sure. One person without a clear "home" = nothing, and no guess:
     - 2 or more were out tonight (was_out), and I am one of them
     - each of them has pressed home: home = true WITH a time (home_at), and has no live pin after that
     - the last one came home 2 minutes to 3 hours ago (2 minutes: time for "Ångra")
     - "Alla är hemma" is written only when EVERY member of the group was out and is home. Else the names stand there ("Oskar, Lisa
       och du är hemma"), because we do not know where a member is who did not use the app tonight.
   Data: home_status, which js/app-ticker.js reads every 3 minutes for the news (no extra request). Shown through js/celebrate.js. */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {}, MIN = 120000, MAX = 3 * 36e5;
  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function on() { var c = PN.CFG || W.OLNU_CONFIG || {}; return c.allHome === true; }
  function and(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + L(" och ", " and ") + a[a.length - 1]; }

  // rows of home_status → the groups where it is true now: [{ g, name, names, me, n, all, night }]
  function ready(rows, now) {
    var by = {}, order = [];
    (rows || []).forEach(function (r) { if (!r || r.group_id == null) return; if (!by[r.group_id]) { by[r.group_id] = []; order.push(r.group_id); } by[r.group_id].push(r); });
    return order.map(function (g) {
      var m = by[g], out = m.filter(function (r) { return r.was_out || r.live; }), last = 0, me = out.filter(function (r) { return r.is_me; })[0];
      if (out.length < 2 || !me) return null;
      for (var i = 0; i < out.length; i++) { var t = Date.parse(out[i].home_at || ""); if (out[i].home !== true || out[i].live || !isFinite(t) || t > now + 60000) return null; last = Math.max(last, t); }
      if (now - last < MIN || now - last > MAX) return null;
      var names = out.filter(function (r) { return !r.is_me; }).map(function (r) { return r.name || L("Någon", "Someone"); });
      return { g: g, name: m[0].group_name || "", names: names.concat(me.name || L("Du", "You")), me: me.name || L("Du", "You"), n: out.length, all: out.length === m.length, night: String(me.night || "") };
    }).filter(Boolean);
  }
  // the words: never more than we know
  function words(x) {
    var who = x.names.slice(0, -1).concat(L("du", "you")), list = and(who);
    if (x.all) return { title: L("Alla är hemma. Godnatt.", "Everyone is home. Good night."), sub: x.n <= 6 ? list.charAt(0).toUpperCase() + list.slice(1) : x.name };
    if (x.n <= 4) return { title: list.charAt(0).toUpperCase() + list.slice(1) + L(" är hemma. Godnatt.", " are home. Good night."), sub: x.name };
    return { title: L("Alla " + x.n + " som var ute är hemma. Godnatt.", "All " + x.n + " who were out are home. Good night."), sub: x.name };
  }
  function feed(rows) {
    if (!on() || !PN.celebrate) return false;
    var x = ready(rows, Date.now())[0]; if (!x) return false;
    var w = words(x);
    return PN.celebrate({ kind: "home", key: x.g + "|" + x.night, g: x.g, names: x.names, me: x.me, title: w.title, sub: w.sub, wait: 1800000 });
  }
  PN.allHome = { feed: feed, on: on, _ready: ready, _words: words };
})();
