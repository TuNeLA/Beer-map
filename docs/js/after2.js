/* PintsNow — 📋 KVÄLLSRAPPORTEN (A2, lane after, owner OK 10 Nov). window.AFTER2.
   The morning report of one group: swipe cards (one fact per card, Wrapped style) that end on a 9:16 share card for the
   group chat. Data: ONE RPC after_report2(p_group_id, p_night) (migration 0450). Old server (missing RPC) → off: after.js
   keeps the old Bakisrapporten exactly as before.
   Trust (1 Jan 2027, research T15 3.5 A; the owner lives in a small town): the report tells what WE did, never where one person was.
   - A place comes only when 3 or more were there at the same time: how many, where, and a rounded half hour (js/wedid.js). No name on it.
   - No person's time, place or way home for the others: not in a medal, not in a line, not by adding two cards. My own night = Min kväll.
   - Nobody gets a title for not coming (the card "Spöket" is gone). Who said yes and stayed home is simply not in the report.
   - A picture that can be shared has no name, no face of a friend, no home and no number of drinks. Only my own medal can show me.
   Rules (owner 10 Nov + research A1):
   - Every person who was out gets exactly ONE award, from data, ties → the earliest time. Nothing counts drinks: no "Snabbaste
     pinten", no drink numbers anywhere (store rule 1.4.3 / alkohollagen).
   - Ghost (Spökläge) nights are never in the data (server). No join code on the card (only pintsnow.com).
   - All copy = DIALEKT keys (after-content.js, AFTER_R2.t). PNI icons only. Tokens only (after2.css, prefix a2-).
   Ways in: the morning toast + the HUD chip (after.js asks morning()/chipHTML()), the push /?after=<gid> (cold start and
   the service-worker message), groupCard(g) for the group page, openFor(gid). Never breaks the map. */
(function () {
  "use strict";
  var U = window.U;
  var A = null, off = false, root = null, st = null, cache = {}, pending = null, deep = null;
  var TZ = "Europe/Stockholm", SEEN = "olnu.a2Seen", DAY = "olnu.a2Day";   // DAY = "<ymd>|seen" or "<ymd>|none": one RPC per morning
  function en() { return !!(window.I18N && window.I18N.lang === "en"); }
  function T(k, v) { var s = window.AFTER_R2 ? window.AFTER_R2.t(k, v) : k; return U && U.n1 ? U.n1(s) : s; }   // fixJ T-22: "1 skål utdelade" → "1 skål utdelad"
  function esc(s) { return U && U.esc ? U.esc(s) : String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function pni(n, cls) { try { return window.PNI ? window.PNI.svg(n, cls || "") : ""; } catch (e) { return ""; } }
  function ts(x) { var t = Date.parse(x || ""); return isFinite(t) ? t : null; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function missing(e) { try { return U.missing ? U.missing(e) : /PGRST202|42883|does not exist/.test(JSON.stringify(e)); } catch (x) { return false; } }
  function hm(t) {
    if (t == null) return "";
    try { return new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t)); } catch (e) { return ""; }
  }
  function dayLabel(ev) {   // "fre 7 nov"
    var t = Date.parse(String(ev || "") + "T12:00:00Z"); if (!isFinite(t)) return "";
    try { return new Intl.DateTimeFormat(en() ? "en-GB" : "sv-SE", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(t)).replace(/\./g, ""); } catch (e) { return String(ev); }
  }
  function today() { try { return new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); } catch (e) { return ""; } }
  function initial(n) { var s = String(n || "?").trim(); return (s.charAt(0) || "?").toUpperCase(); }
  function km(a, b) {
    var R = 6371, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLn = (b.lng - a.lng) * r;
    var s = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLn / 2) * Math.sin(dLn / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
  }
  function dec1(x) { return (Math.round(x * 10) / 10).toFixed(1).replace(".", ","); }
  /* ---------- the model ---------- */
  function people(d) {
    var right = {};
    (d.bets || []).forEach(function (b) { (b.picks || []).forEach(function (p) { if (p && p.right) right[p.k] = (right[p.k] || 0) + 1; }); });
    return (d.people || []).map(function (p, i) {
      return { k: String(p.k || i), name: String(p.name || "").trim() || T("after.r2.anon"), me: !!p.is_me, i: i,
        first: ts(p.first_at), last: ts(p.last_at), home: ts(p.home_at), said: ts(p.said_at), saidUte: !!p.said_ute,
        place: p.first_place || "", bars: p.bars | 0, skal: p.skal | 0, driver: !!p.driver, out: p.out !== false && ts(p.first_at) != null,
        rides: p.driver ? Math.max(0, p.rides | 0) : 0, thanks: Math.max(0, p.thanks | 0),   // followups: ride_awards (0453); never for drinking (server: driver = not drank)
        isLast: !!p.last, isEarly: !!p.early,   // SQL 0630: who was last home and first home, without a time
        right: right[String(p.k)] | 0, aw: null };
    });
  }
  // Every person exactly one award. Order = priority. A title goes to its true winner; a winner with a title already keeps
  // the higher one and the next title goes to the best person WITHOUT one (its fact line is always true for that person).
  // tog = PN.we.together() (js/wedid.js): "Bar-hopparen" counts only the places where the others saw the person too.
  // srv = the server counted (SQL 0630): it says who was last and first home and how many places (bars), and sends no times of the others.
  function awards(ps, tog, srv) {
    var out = ps.filter(function (p) { return p.out; });
    function free(list) { return list.filter(function (p) { return !p.aw; }); }
    function best(list, score) {   // highest score, ties → earliest first time, then list order
      var b = null;
      list.forEach(function (p) { var s = score(p); if (s == null) return; if (!b || s > b.s || (s === b.s && (p.first || 9e15) < (b.p.first || 9e15))) b = { p: p, s: s }; });
      return b ? b.p : null;
    }
    function give(p, id, icon, v) { p.aw = { id: id, icon: icon, v: v || {} }; }
    // followups (ride → after): a driver who drove people home tonight (Hämta mig, ride_awards) is Kvällens chaufför first
    ps.filter(function (p) { return p.driver && p.rides > 0; }).forEach(function (p) { give(p, "chauf", "taxi", { n: p.rides, t: p.thanks }); });
    var firstP = best(out, function (p) { return -p.first; });
    var homes = out.filter(function (p) { return p.home != null; });
    var lastP = srv ? out.filter(function (p) { return p.isLast; })[0] : homes.length ? best(homes, function (p) { return p.home; }) : best(out, function (p) { return p.last; });
    if (firstP && firstP.aw) firstP = null;   // "Först ute" stays true: no Kapten that night rather than a wrong one
    if (firstP && lastP && firstP === lastP && out.length >= 2) give(firstP, "jarn", "medal");
    else {
      if (firstP) give(firstP, "kapten", "flag");
      if (lastP && !lastP.aw && out.length >= 2) give(lastP, "sist", "moon");
    }
    function places(p) { return srv ? p.bars : (tog || []).filter(function (x) { return x.who.indexOf(p.k) >= 0; }).length; }
    var h = best(free(out), function (p) { var n = places(p); return n >= 2 ? n : null; });
    if (h) give(h, "hopp", "map", { n: places(h) });
    var o = best(free(ps), function (p) { return p.right >= 1 ? p.right : null; });
    if (o) give(o, "orakel", "sparkle", { n: o.right });
    free(ps).filter(function (p) { return p.driver; }).forEach(function (p) { give(p, "chauf", "taxi", {}); });
    var s = best(free(out), function (p) { return p.skal >= 1 ? p.skal : null; });
    if (s) give(s, "skal", "cheers", { n: s.skal });
    if (out.length >= 3) {
      var k = best(free(out).filter(function (p) { return srv ? p.isEarly : p.home != null; }), function (p) { return srv ? 1 : -p.home; });
      if (k) give(k, "klok", "home");
    }
    free(ps).forEach(function (p, j) { give(p, "lugn", "shield", { n: j % 3 }); });   // the fallback names take turns
    ps.forEach(function (p) {
      var a = p.aw, id = a.id, v = a.v;
      v._seed = p.i;
      a.name = T("after.aw." + id + ".name" + (id === "lugn" && v.n ? v.n : ""), { _seed: p.i });
      a.fact = id === "chauf" && v.n ? T(v.n === 1 ? "after.aw.chauf.fact1" : "after.aw.chauf.factN", v) + (v.t ? T("after.aw.chauf.tack", v) : "") : T("after.aw." + id + ".we", v);
      a.line = T("after.aw." + id + ".line", { _seed: p.i });
    });
    return ps;
  }
  function routeKm(r) {
    var sum = 0, prev = null;
    r.forEach(function (s) { if (!s.ok) return; if (prev) sum += km(prev, s); prev = s; });
    return sum;
  }
  // "23" · "23:30" · "midnatt"
  function clock(t) { var s = hm(t); return s === "00:00" ? T("after.r2.midnight") : s.replace(/:00$/, ""); }
  function where(x) { return T("after.r2.we.line", { n: x.n, place: x.name, t: clock(x.t) }); }
  function compare(prev) {   // only how many we were: when somebody went home belongs to that person
    var pn = prev ? prev.n_out | 0 : 0; if (!pn) return null;
    return T("after.r2.cmp.last", { date: dayLabel(prev.evening), p: pn });
  }
  function model(d) {
    var all = people(d).filter(function (p) { return p.out || p.driver; });   // who was not out is not in the report: nobody is told that somebody stayed home
    var we = window.PN.we.night(d, all), tog = we.tog, ps = awards(all, tog, we.srv), out = ps.filter(function (p) { return p.out; });
    var m = { d: d, gid: d.group && d.group.id, group: (d.group && d.group.name) || "", night: d.night, date: dayLabel(d.evening),
      people: ps, out: out, nOut: out.length, tog: tog, km: routeKm(tog), hours: we.hours, skal: ps.reduce(function (s, p) { return s + p.skal; }, 0),
      allHome: we.srv ? !!d.all_home : out.length > 0 && out.every(function (p) { return p.home != null; }), ghostMe: !!d.ghost_me, groups: d.groups || [], bets: d.bets || [], missions: d.missions || [], agent: d.agent || null };
    m.cmp = compare(d.prev);
    m.cards = cards(m);
    return m;
  }
  function cards(m) {
    var c = [], ps = m.people;
    function hero(p, sky) { return { type: "hero", p: p, kick: p.aw.name, title: p.name, sub: p.aw.fact, punch: p.aw.line, icon: p.aw.icon, sky: sky }; }
    function one(re, not) { return ps.filter(function (p) { return p !== not && re.test(p.aw.id); })[0]; }
    c.push({ type: "intro", kick: T("after.r2.intro.kick"), title: m.group, sub: T("after.r2.intro.sub", { n: m.nOut, date: m.date }) + (m.allHome ? " · " + T("after.r2.allHome") : ""),
      punch: m.ghostMe ? T("after.r2.ghost") : T("after.r2.intro.we"), icon: "moon", sky: "dawn" });
    if (m.tog.length) c.push({ type: "we", kick: T("after.r2.we.kick"), items: m.tog.slice(0, 4), icon: "users", sky: "lamp" });
    var top = one(/^(jarn|kapten)$/); if (top) c.push(hero(top, "day"));
    var st4 = [[String(m.nOut), T("after.r2.num.out"), "users"]];
    if (m.tog.length) st4.push([String(m.tog.length), T("after.r2.num.places" + (m.tog.length === 1 ? "1" : "")), "pin"]);
    if (m.hours >= 0.5) st4.push([String(m.hours).replace(".", ","), T("after.r2.num.h"), "clock"]);
    if (m.skal) st4.push([String(m.skal), T("after.r2.num.skal"), "cheers"]);
    c.push({ type: "num", kick: T("after.r2.num.kick"), icon: "walk", sky: "sea", stats: st4, line: m.cmp || "", punch: m.km >= 0.1 ? T("after.r2.num.line", { km: dec1(m.km) }) : "" });
    var sist = one(/^sist$/); if (sist) c.push(hero(sist, "night"));
    var ride = ps.filter(function (p) { return p.aw.id === "chauf" && p.aw.v.n; })[0];   // followups: the ride driver always gets a card
    if (ride) c.push(hero(ride, "green"));
    var other = one(/^(hopp|orakel|chauf|skal)$/, ride); if (other) c.push(hero(other, "plum"));
    if (window.MOMENTS && window.MOMENTS.reportCards) { try { (window.MOMENTS.reportCards(m) || []).forEach(function (x) { if (x) { x.sky = "plum"; c.push(x); } }); } catch (e) {} }
    c.push({ type: "end", kick: T("after.r2.end.kick"), icon: "medal", sky: "gold" });
    return c;
  }

  /* ---------- data ---------- */
  function load(gid, night, force) {
    if (off || !A) return Promise.resolve(null);
    var key = (gid || "") + "|" + (night || "");
    var c = cache[key];
    if (!force && c && Date.now() - c.at < 60000) return Promise.resolve(c.d);
    var args = {}; if (gid) args.p_group_id = gid; if (night) args.p_night = night;
    return A.rpc("after_report2", args).then(function (r) {
      if (r.error) { if (missing(r.error)) off = true; return null; }
      var d = A.parseData(r.data);
      // GM7: the night's moments (bets → Oraklet + a card, missions, the agent) from moments_report (0451)
      var M = window.MOMENTS;
      if (d && !d.empty && d.group && d.group.id && M && M.reportData) {
        return M.reportData(d.group.id, d.night).then(function (rs) {
          if (rs && rs.length) { d.moments = rs; d.bets = rs.filter(function (x) { return (x.kind === "vad" || x.kind === "halvtid") && x.answer; }); }
          cache[key] = { at: Date.now(), d: d }; return d;
        }, function () { cache[key] = { at: Date.now(), d: d }; return d; });
      }
      cache[key] = { at: Date.now(), d: d }; return d;
    }, function () { return null; });
  }
  // the gang's report: 2+ people, and I was in it (a ghost night: I see the gang, never myself, with a note)
  function usable(d) { return !!(d && !d.empty && d.people && d.people.length >= 2 && (d.ghost_me || d.people.some(function (p) { return p.is_me; }))); }

  /* ---------- the overlay ---------- */
  function ensureRoot() {
    if (root) return root;
    root = document.createElement("div");
    root.className = "a2"; root.hidden = true;
    root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true");
    document.body.appendChild(root);
    root.addEventListener("click", onClick);
    var sx = null, sy = null;
    root.addEventListener("pointerdown", function (e) { if (e.target.closest && e.target.closest(".a2-sh")) return; sx = e.clientX; sy = e.clientY; });
    root.addEventListener("pointerup", function (e) {
      if (sx == null) return;
      var dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) { root._swiped = Date.now(); go(dx < 0 ? 1 : -1); }
    });
    document.addEventListener("keydown", function (e) {
      if (!st || root.hidden) return;
      if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1); else if (e.key === "Escape") { if (st.sh) closeShare(); else close(); }
    });
    return root;
  }
  function onClick(e) {
    var t = e.target;
    if (root._swiped && Date.now() - root._swiped < 400) return;
    var b = t.closest && t.closest("[data-a2]");
    if (b) {
      var act = b.getAttribute("data-a2");
      if (act === "x") close();
      else if (act === "prev") go(-1);
      else if (act === "next") go(1);
      else if (act === "share1") sharePage(st.i);
      else if (act === "save1") sharePage(st.i, true);
      else if (act === "shareAll") openShare();
      else if (act === "shx") closeShare();
      else if (act === "to") shareTo(b.getAttribute("data-k"));
      else if (act === "send") sendShare(false, b);
      else if (act === "nshare") sendShare(false, null, true);   // fixMo N-14: the native share sheet / download (other apps)
      else if (act === "save") sendShare(true);
      else if (act === "own") { if (window.AFTER && window.AFTER.openBakis) window.AFTER.openBakis(); else { close(); setTimeout(function () { if (window.NIGHTLOG) window.NIGHTLOG.open(null); }, 260); } }   // js/morningpaper.js: the same screen, my own pages
      else if (act === "cer") { var cd = cerDoor(st.m); if (cd) { close(); setTimeout(cd.open, 260); } }
      else if (act === "grp") { var g = b.getAttribute("data-g"); if (g && st && g !== st.m.gid) openFor(g, st.night, true); }
      else if (act === "sw") { var k = b.getAttribute("data-k"); st.opt[k] = !st.opt[k]; b.setAttribute("aria-checked", String(st.opt[k])); drawPreview(); }
      else if (st && st.m.act) st.m.act(act, b);
      return;
    }
    if (st && st.sh) return;
    if (t.closest && t.closest(".a2-stage")) {
      var r = root.getBoundingClientRect();
      go(e.clientX < r.left + r.width * 0.3 ? -1 : 1);
    }
  }
  /* open(m): m = the report model, or an other story with the same pages (js/yearstory.js):
     { label, brand, cards: [{type, sky}], html(card, m), foot(card, m) → HTML of the buttons, act(name, button), pic(card, m) → the picture to share or null } */
  function open(m) {
    ensureRoot();
    var first = !st;
    st = { m: m, i: 0, night: m.night, opt: { group: false, places: true }, sh: null, pics: {} };
    root.setAttribute("aria-label", m.label || T("after.r2.title") + " · " + m.group);
    if (first || root.hidden) {
      try { if (A && A.sheetOpen && A.sheetOpen()) A.closeSheet("after2"); } catch (e) {}
      root.hidden = false;
      document.documentElement.classList.add("a2-on");
      if (window.SHEETNAV && window.SHEETNAV.layer) nav = window.SHEETNAV.layer(function () { if (st && st.sh) { closeShare(true); return true; } nav = null; close(); }, "after2");
    }
    if (!m.html) {
      lsSet(SEEN, String(m.night)); lsSet(DAY, today() + "|seen");
      pending = null; document.querySelectorAll("#toasts .a2-ready").forEach(function (x) { x.remove(); });
      try { if (A && A.updateCounts) A.updateCounts(); } catch (e) {}
      try { if (window.CEREMONY) window.CEREMONY.refresh(); } catch (e) {}   // the last page has its door
      try { if (window.PNLOG) window.PNLOG.event("after2.open", { n: m.nOut, c: m.cards.length }); } catch (e) {}
      try { if (window.AVATAR && window.AVATAR.forGroup && m.gid) window.AVATAR.forGroup(m.gid).then(function () { facesIn(m); }, function () {}); } catch (e) {}
    }
    if (m.friends && window.AVATAR && window.AVATAR.forFriends) window.AVATAR.forFriends().then(function (d) { know(d); facesIn(m); }, function () {});
    paint();
  }
  // the characters of the group came after the page was drawn: only the picture changes, the page does not move
  function facesIn(m) {
    var e = st && st.m === m && root.querySelector(".a2-pic"), t = document.createElement("div"); if (!e) return;
    if (m.html) t.innerHTML = m.html(m.cards[st.i], m); var p = m.html ? t.querySelector(".a2-pic") : null, h = p ? p.innerHTML : m.html ? "" : picHTML(m.cards[st.i], m);
    if (h) { e.classList.add("a2-calm"); e.innerHTML = h; }
  }
  var nav = null;   // its step in the back stack (sheetnav.js)
  function close() {
    if (!st) return;
    if (nav) { nav.done(); nav = null; }
    st = null;
    if (root) { root.hidden = true; root.innerHTML = ""; }
    document.documentElement.classList.remove("a2-on");
  }
  function go(n) {
    if (!st || st.sh) return;
    var i = st.i + n;
    if (i < 0) return;
    if (i >= st.m.cards.length) return;
    st.dir = n; st.i = i; paint();
  }
  /* ---------- people: the saved character, whole (js/avatar-figure.js); none saved = the person in the chat colour with the letter ---------- */
  var INK = ["#4ade80", "#60a5fa", "#f472b6", "#a78bfa", "#22d3ee", "#fb923c", "#f87171", "#a3e635", "#34d399", "#c084fc", "#38bdf8", "#e879f9"];   // = js/pnav.js
  function person(p, m) {
    var V = window.AVATAR; if (!V || !V.lookup || (V.on && !V.on())) return null;
    var me = p.me && V.me && V.me(); if (me) return { a: me.spec, r: me.facts ? me.facts.r : 1 };
    var x = V.lookup("g|" + m.gid + "|k|" + p.k) || V.lookup("g|" + m.gid + "|n|" + p.name);
    return x && x.a ? x : null;
  }
  var POSE = { kapten: ["vinka", "jubel"], jarn: ["hoft", "glad"], sist: ["ficka", "lugn"], hopp: ["ga", "glad"], orakel: ["hoft", "spanar"], chauf: ["haller", "glad", "nyckel"], skal: ["skal", "jubel"], klok: ["sta", "lugn"], lugn: ["sta", "glad"] };
  function figure(p, m, o) {
    var F = window.PN && window.PN.figure; if (!F || !window.AVATAR) return face(p, m, 72);
    var x = person(p, m), nav = window.PN.pnav;
    o = Object.assign({ shadow: false, dry: 2 }, o || {});
    return x ? F.svg(x.a, Object.assign({ r: x.r }, o)) : F.blank({ c: nav ? INK[nav.col(p.name)] : INK[1], letter: initial(p.name), shadow: false });
  }
  // the gang of the night, whole, in their own clothes, I in the middle (reader 2 Jan 2027: "who are they?", there stood four ready-made strangers). All who were out =
  // the people of the first page: this picture never tells who was at which place
  function gang(m) {
    var l = m.people.slice(0, 10), n = l.length, back = n > 5 ? Math.floor(n / 2) : 0, i = 0, me; while (i < n && !l[i].me) i++;
    if (i < n) { me = l.splice(i, 1)[0]; l.splice(back + Math.floor((n - back) / 2), 0, me); }
    return l.map(function (p, j) { var end = j === n - 1 || j === back - 1; return figure(p, m, { pose: end ? "vinka" : p.me ? "sta" : ["hoft", "ficka", "sta"][j % 3], mood: j % 2 ? "glad" : "jubel" }); });
  }
  // for an other app: me, and the others as shapes in the colour of the ground. No face, no clothes, no hair that one could know. They say how many, never who
  function shape(i) { return window.PN.figure.svg({ v: 2, sk: 9, fs: 1, ey: 0, br: 5, mt: 0, hr: [2, 5, 1, 8][i % 4], hc: 0, fh: 0, hw: 0, gl: 0, up: 1, uc: 9, bg: 5 }, { pose: ["hoft", "sta", "ficka", "vinka"][i % 4], dry: 2, shadow: false }); }
  function shapes(m) {
    var me = m.people.filter(function (p) { return p.me; })[0], n = Math.min(m.people.length, 9), l = [], i; if (!(window.PN && window.PN.figure && window.AVATAR)) return [];
    for (i = 0; i < n; i++) l.push(me && i === Math.floor(n / 2) ? { s: figure(me, m, { pose: "sta", mood: "jubel" }), me: 1 } : { s: shape(i), ink: 1 });
    return l;
  }
  // two of my friends, for my own pages (js/yearstory.js): one on each side of me, whole, a little behind. at = the first one. Who has no character yet = the person in
  // the chat colour with the letter. No friends = nobody, never a stranger. mates = the answer of AVATAR.forFriends(), a character first
  var mates = [];
  function know(d) { mates = d && d.n ? Object.keys(d.n).map(function (n) { return d.byName[n] || { name: n }; }).filter(function (p) { return !p.is_me; }).sort(function (a, b) { return (b.a ? 1 : 0) - (a.a ? 1 : 0); }) : mates; }
  function friends(at) {
    var F = window.PN && window.PN.figure, l = F ? mates : []; if (l.length <= at) at = 0;
    l = l.slice(at, at + 2).map(function (p, i) { return p.a ? F.svg(p.a, { r: p.r, pose: i ? "hoft" : "ficka", mood: i ? "jubel" : "glad", dry: 2, shadow: false }) : figure(p, { gid: "" }); });
    return l.length ? '<div class="a2-behind">' + l.map(function (h) { return '<span class="a2-fig">' + h.replace(/viewBox="[^"]*"/, 'viewBox="52 -14 96 214"') + "</span>"; }).join("") + "</div>" : "";
  }
  function face(p, m, sz) {
    var nav = window.PN && window.PN.pnav;
    return nav ? nav.html({ name: p.name, me: p.me, myName: p.me ? p.name : "", g: m.gid, k: p.k }, sz) : '<span class="a2-av" aria-hidden="true">' + esc(initial(p.name)) + "</span>";
  }
  // who stands at the right end of a row waves: a hand in the middle would cover the face beside it
  function poseAt(i, n) { var back = n > 5 ? Math.floor(n / 2) : 0; return i === n - 1 || i === back - 1 ? "vinka" : ["sta", "ficka", "hoft", "sta", "ficka"][i % 5]; }
  // up to 5 = one row. More = two rows, like a team picture
  function rowOf(list, cls) {
    function row(l, c) { return '<div class="a2-figs' + c + '" style="--n:' + Math.max(1, Math.ceil(list.length / (list.length > 5 ? 2 : 1))) + '">' + l.map(function (h, i) { return '<span class="a2-fig" style="--i:' + i + '">' + h.replace(/viewBox="[^"]*"/, 'viewBox="40 -14 120 214"') + "</span>"; }).join("") + "</div>"; }
    var back = list.length > 5 ? Math.floor(list.length / 2) : 0;
    return (back ? row(list.slice(0, back), " a2-back" + (cls || "")) : "") + row(list.slice(back), cls || "");
  }
  function badge(ic) { return '<span class="a2-medal"><i></i><b>' + pni(ic) + "</b></span>"; }
  function tiles(l) { return '<div class="a2-stats" data-n="' + l.length + '">' + l.map(function (s) { return '<div class="a2-stat">' + pni(s[2]) + "<b>" + esc(s[0]) + "</b><span>" + esc(s[1]) + "</span></div>"; }).join("") + "</div>"; }
  function picHTML(c, m) {
    if (c.type === "intro") return rowOf(m.people.slice(0, 10).map(function (p, i, all) { return figure(p, m, { pose: poseAt(i, all.length), mood: i % 2 ? "glad" : undefined }); }));
    if (c.type === "we") return rowOf(gang(m));
    var who = c.type === "list" && c.k ? m.people.filter(function (p) { return p.k === c.k; })[0] : null; if (who) return '<div class="a2-solo">' + figure(who, m, { pose: "vinka", mood: "glad" }) + "</div>";
    if (c.type === "hero") { var z = POSE[c.p.aw.id] || POSE.lugn; return '<div class="a2-solo">' + figure(c.p, m, { pose: z[0], mood: z[1], prop: z[2] }) + "</div>" + badge(c.icon); }
    return "";
  }
  function cardHTML(c, m) {
    if (m.html) return m.html(c, m);
    var pic = picHTML(c, m), h = c.kick ? '<div class="a2-kick">' + esc(c.kick) + "</div>" : "";
    if (c.type === "intro") {
      h += '<h2 class="a2-title">' + esc(c.title) + '</h2><div class="a2-sub">' + esc(c.sub) + '</div><p class="a2-punch">' + esc(c.punch) + "</p>";
      if (m.groups.length > 1) {
        h += '<div class="a2-grps" role="group">' + m.groups.slice(0, 4).map(function (g) {
          var on = String(g.id) === String(m.gid);
          return '<button type="button" class="a2-grp' + (on ? " on" : "") + '" data-a2="grp" data-g="' + esc(g.id) + '" aria-pressed="' + on + '">' + esc(g.name) + "</button>";
        }).join("") + "</div>";
      }
    } else if (c.type === "we") {
      h += '<ul class="a2-wes">' + c.items.map(function (x) { return '<li aria-label="' + esc(where(x)) + '"><b>' + x.n + "</b><span>" + esc(T("after.r2.we.at", { place: x.name })) + "<small>" + esc(T("after.r2.we.t", { t: clock(x.t) })) + "</small></span></li>"; }).join("") + "</ul>";
    } else if (c.type === "hero") {
      h += '<h2 class="a2-name">' + esc(c.title) + '</h2><div class="a2-sub">' + esc(c.sub) + '</div><p class="a2-punch">' + esc(c.punch) + "</p>";
    } else if (c.type === "num") {
      h += tiles(c.stats) + (c.punch ? '<p class="a2-punch">' + esc(c.punch) + "</p>" : "") + (c.line ? '<p class="a2-note">' + esc(c.line) + "</p>" : "");
    } else if (c.type === "list") {
      var l = c.lines || [];
      var med = !pic; if (med) pic = badge(c.icon || "sparkle");
      h += (c.sub ? '<div class="a2-sub">' + esc(c.sub) + "</div>" : "") + (l[0] ? '<h2 class="a2-name">' + esc(l[0]) + "</h2>" : "") + l.slice(1).map(function (x) { return '<p class="a2-line">' + esc(x) + "</p>"; }).join("");
    } else if (c.type === "end") {
      h += '<ul class="a2-aws">' + m.people.map(function (p) {
        return '<li class="a2-aw">' + face(p, m, 40) + '<span class="a2-aw-x"><b>' + esc(p.aw.name) + "</b><span>" + esc(p.name) + '</span></span><span class="a2-aw-i">' + pni(p.aw.icon) + "</span></li>";
      }).join("") + "</ul>" + cerRow(m) +
        '<button type="button" class="a2-own" data-a2="own">' + pni("lock") + "<span>" + esc(T("after.r2.own")) + "<small>" + esc(T("after.r2.ownSub")) + "</small></span>" + pni("chev-right", "a2-chev") + "</button>";
    }
    return (pic ? '<div class="a2-pic' + (med ? " a2-pic-i" : "") + '" aria-hidden="true">' + pic + "</div>" : "") + '<div class="a2-txt">' + h + "</div>";
  }
  // the medal ceremony of this morning (js/ceremony.js): vote, or see who won. Only in the report of last night
  function cerDoor(m) { try { var d = window.CEREMONY.data(); return d && Date.parse(d.night) === Date.parse(m.night) ? window.CEREMONY.door(m.gid) : null; } catch (e) { return null; } }
  function cerRow(m) { var d = cerDoor(m); return d ? '<button type="button" class="a2-own a2-cer" data-a2="cer">' + pni("medal") + "<span>" + esc(d.title) + "<small>" + esc(d.sub) + "</small></span>" + pni("chev-right", "a2-chev") + "</button>" : ""; }
  function lamps() {   // a string of lamps over the evening
    var h = '<svg class="a2-lamps" viewBox="0 0 390 64" preserveAspectRatio="xMidYMid slice"><path d="M-10 4 Q195 76 400 4"/>', i, u, x, y;
    for (i = 0; i < 9; i++) { u = (i + 0.5) / 9; x = Math.round(-10 + 410 * u); y = Math.round(4 * (1 - u) * (1 - u) + 152 * u * (1 - u) + 4 * u * u + 6); h += '<circle class="g" cx="' + x + '" cy="' + y + '" r="11"/><circle cx="' + x + '" cy="' + y + '" r="4.5"/>'; }
    return h + "</svg>";
  }
  function paint() {
    if (!st || !root) return;
    var m = st.m, c = m.cards[st.i], n = m.cards.length, last = st.i === n - 1, can = !!picOf(st.i);
    var bars = "";
    for (var i = 0; i < n; i++) bars += '<span class="a2-seg' + (i < st.i ? " done" : i === st.i ? " on" : "") + '"></span>';
    root.setAttribute("data-sky", c.sky || "dawn");
    root.innerHTML = '<div class="a2-sky" aria-hidden="true">' + (/^(dawn|lamp)$/.test(c.sky || "dawn") ? lamps() : "") + "</div>" +
      '<div class="a2-top"><div class="a2-bars" aria-hidden="true">' + bars + "</div>" +
      '<div class="a2-head"><span class="a2-brand">' + esc(m.brand || "PintsNow · " + m.group) + "</span>" +
      (can ? '<button type="button" class="a2-x" data-a2="share1" aria-label="' + esc(T("after.r2.share1")) + '">' + pni("share") + "</button>" : "") +
      '<button type="button" class="a2-x" data-a2="x" aria-label="' + esc(T("after.r2.close")) + '">' + pni("x") + "</button></div></div>" +
      '<div class="a2-stage"><article class="a2-card a2-t-' + c.type + (st.dir ? (st.dir > 0 ? " a2-in-r" : " a2-in-l") : "") + '" aria-live="polite">' + cardHTML(c, m) + "</article></div>" +
      '<div class="a2-foot">' +
      (m.foot ? m.foot(c, m) : last ? '<div class="a2-row"><button type="button" class="a2-btn a2-pri" data-a2="shareAll">' + pni("share") + "<span>" + esc(T("after.r2.shareAll")) + "</span></button></div>" : "") +
      '<div class="a2-nav"><button type="button" class="a2-nb" data-a2="prev" aria-label="' + esc(T("after.r2.prev")) + '"' + (st.i ? "" : " disabled") + ">" + pni("chev-left") + "</button>" +
      '<span class="a2-hint">' + esc(last ? T("after.r2.lastPage", { i: st.i + 1, n: n }) : T("after.r2.tap", { i: st.i + 1, n: n })) + "</span>" +
      '<button type="button" class="a2-nb" data-a2="next" aria-label="' + esc(T("after.r2.next")) + '"' + (last ? " disabled" : "") + ">" + pni("chev-right") + "</button></div></div>";
    st.dir = 0;
    if (can) { var s0 = st; setTimeout(function () { if (st === s0) ready(st.i); }, 400); }   // an iPhone opens the share sheet only right after the tap: the picture must be ready before
  }

  /* ---------- a picture to share: 1080 x 1920, made on this phone ----------
     It never has a name, a home, one person's time or a number of drinks. For the group's own chat (opt.to "group"): our own characters, as on the first page,
     which the whole group can open. For an other app: only I have a face, the others are shapes.
     270 px at the top and 340 px at the bottom stay free: there a story app puts its own buttons. */
  var W = 1080, H = 1920, TOP = 300, END = 1580;
  var F_UI = '"Chakra Petch", system-ui, sans-serif', F_ST = '"Black Ops One", Impact, sans-serif';
  // the colours of a sky (after2.css), also when an other page is open
  function colours(sky) {
    var e = document.createElement("div"), o = {}; e.className = "a2"; e.hidden = true; e.setAttribute("data-sky", sky); document.body.appendChild(e);
    var cs = getComputedStyle(e);
    [["s1", "--a2-s1", "#142250"], ["s2", "--a2-s2", "#5b4a92"], ["s3", "--a2-s3", "#f29a6b"], ["ground", "--a2-ground", "#0b1224"], ["lamp", "--a2-lamp", "#ffdf9a"], ["text", "--ds-text", "#eef0ec"], ["text2", "--ds-text-2", "#c9d0cd"],
      ["amber", "--ds-amber", "#f5a623"], ["on", "--ds-on-amber", "#241300"]].forEach(function (k) { var v = cs.getPropertyValue(k[1]).trim(); o[k[0]] = /^(#|rgb)/.test(v) ? v : k[2]; });
    e.remove(); return o;
  }
  // one person as a shape: all in one colour (Safari has no filter on a canvas)
  function shadow(im, w, h, ink) {
    var c = document.createElement("canvas"), x = c.getContext("2d"); c.width = Math.round(w); c.height = Math.round(h);
    x.drawImage(im, 0, 0, c.width, c.height); x.globalCompositeOperation = "source-in"; x.fillStyle = ink; x.fillRect(0, 0, c.width, c.height);
    return c;
  }
  function fontsReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var p = Promise.all(['80px "Black Ops One"', '600 40px "Chakra Petch"', '700 40px "Chakra Petch"', '400 40px "Chakra Petch"'].map(function (f) { return document.fonts.load(f).catch(function () {}); }));
    return Promise.race([p, new Promise(function (r) { setTimeout(r, 1500); })]);
  }
  // PNI icon on a canvas (same parts as pnicons.js: M path, c circle, C dot, r rect, d dashed circle)
  function icon(c, name, x, y, size, color, lw) {
    var I = window.PNI && window.PNI._I, parts = I && I[name]; if (!parts) return;
    c.save(); c.translate(x, y); c.scale(size / 24, size / 24);
    c.strokeStyle = color; c.fillStyle = color; c.lineWidth = lw || 2; c.lineCap = "round"; c.lineJoin = "round";
    parts.forEach(function (p) {
      var a = p.split(/\s+/);
      try {
        if (p.charAt(0) === "M") { c.stroke(new Path2D(p)); }
        else if (a[0] === "c" || a[0] === "C" || a[0] === "d") {
          c.beginPath(); c.arc(+a[1], +a[2], +a[3], 0, Math.PI * 2);
          if (a[0] === "C") c.fill(); else { if (a[0] === "d") c.setLineDash([2, 2]); c.stroke(); c.setLineDash([]); }
        } else if (a[0] === "r") {
          c.beginPath(); if (c.roundRect) c.roundRect(+a[1], +a[2], +a[3], +a[4], +(a[5] || 0)); else c.rect(+a[1], +a[2], +a[3], +a[4]); c.stroke();
        }
      } catch (e) {}
    });
    c.restore();
  }
  // one line in the biggest size that fits. Returns the size
  function line(c, text, x, y, size, face, color, maxW, weight) {
    var z = size, t = String(text || "");
    do { c.font = (weight || 400) + " " + z + "px " + face; if (c.measureText(t).width <= maxW) break; z -= 4; } while (z > 30);
    while (c.measureText(t).width > maxW && t.length > 3) t = t.slice(0, -2).trim() + "…";
    c.fillStyle = color; c.fillText(t, x, y); return z;
  }
  function img(svg, w, h) {
    return new Promise(function (ok) {
      var im = new Image(); im.onload = function () { ok(im); }; im.onerror = function () { ok(null); };
      im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.replace("<svg ", '<svg width="' + w + '" height="' + h + '" '));
    });
  }
  function longDate(ev) { var t = Date.parse(String(ev || "") + "T12:00:00Z"); try { return isFinite(t) ? new Intl.DateTimeFormat(en() ? "en-GB" : "sv-SE", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(t)) : ""; } catch (e) { return ""; } }
  // what the picture of page i shows, or null = this page has no picture (a friend is on it, or the page is only for me)
  function picOf(i) { return st ? picFor(st.m, i, st.opt) : null; }
  function picFor(m, i, opt) {
    var c = m.cards[i], o = opt || { places: true }; if (!c) return null;
    if (m.html) return m.pic ? m.pic(c, m) : null;
    if (c.type === "hero") return c.p.me ? { title: c.kick, sub: c.sub, rows: [], figs: [figure(c.p, m, { pose: (POSE[c.p.aw.id] || POSE.lugn)[0], mood: "glad" })], solo: 1, medal: c.icon, sky: c.sky } : null;
    if (!/^(we|num|end)$/.test(c.type)) return null;
    var d = new Date(Date.parse(String(m.d.evening || "") + "T12:00:00Z")).getUTCDay();
    return { title: o.group ? m.group : T("after.r2.sh.our" + (isFinite(d) ? d : 5)), sub: [longDate(m.d.evening), T("after.r2.sh.out", { n: m.nOut }), m.allHome ? T("after.r2.allHome") : ""].filter(Boolean).join(" · "),
      rows: c.type === "num" ? c.stats.slice(1).map(function (x) { return [x[0], x[1], ""]; }) : o.places ? m.tog.slice(0, 3).map(function (x) { return [String(x.n), T("after.r2.we.at", { place: x.name }), T("after.r2.we.t", { t: clock(x.t) })]; }) : [],
      figs: o.to === "group" ? gang(m) : shapes(m) };
  }
  function paintPic(cv, x) {
    var figs = x.figs.map(function (f) { return f.s ? f : { s: f }; }), all = Math.max(1, figs.length), back = !x.solo && all > 5 ? Math.floor(all / 2) : 0, n = all - back;   // more than 5 = two rows, as on the page
    var low = Math.min(1210, END - 200 - (x.rows || []).length * 104), cw = x.solo ? Math.min(720, (low - 500) / 1.03) : Math.min(300, 1180 / (n + 0.4)), step = x.solo ? 0 : Math.min(230, 940 / n), ch = Math.round(cw * (x.solo ? 1.07 : 214 / 120));
    return Promise.all([fontsReady()].concat(figs.map(function (f) { return img(x.solo ? f.s : f.s.replace(/viewBox="[^"]*"/, 'viewBox="40 -14 120 214"'), Math.round(cw * 1.14), Math.round(ch * 1.14)); }))).then(function (r) {
      var c = cv.getContext("2d"), ims = r.slice(1), rows = x.rows || [], base = low, i, K = colours(x.sky || "lamp");
      cv.width = W; cv.height = H;
      var g = c.createLinearGradient(0, 0, 0, base + 40);
      g.addColorStop(0, K.s1); g.addColorStop(0.55, K.s2); g.addColorStop(1, K.s3);
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      g = c.createRadialGradient(W / 2, base - 180, 40, W / 2, base - 180, 560); g.addColorStop(0, K.lamp); g.addColorStop(1, "rgba(255,223,154,0)");   // one warm light behind the people
      c.globalAlpha = 0.5; c.fillStyle = g; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
      c.strokeStyle = K.ground; c.lineWidth = 5; c.beginPath(); c.moveTo(-10, 440); c.quadraticCurveTo(W / 2, 600, W + 10, 440); c.stroke();
      for (i = 0; i < 10; i++) { var u = (i + 0.5) / 10, yy = 440 + 320 * u * (1 - u) + 20; c.fillStyle = K.lamp; c.globalAlpha = 0.3; c.beginPath(); c.arc(u * W, yy, 30, 0, 7); c.fill(); c.globalAlpha = 1; c.beginPath(); c.arc(u * W, yy, 12, 0, 7); c.fill(); }
      c.fillStyle = K.ground; c.beginPath(); c.moveTo(0, base + 24); c.quadraticCurveTo(W / 2, base - 52, W, base + 24); c.lineTo(W, H); c.lineTo(0, H); c.fill();
      ims.map(function (im, k) { return k; }).sort(function (a, b) { return (figs[a].me | 0) - (figs[b].me | 0) || a - b; }).forEach(function (k) {   // I stand in front of the shapes
        var im = ims[k], f = figs[k], far = k < back, q = far ? k : k - back, len = far ? back : n, z = far ? 0.9 : f.me ? 1.14 : 1; if (!im) return;
        var mx = W / 2 + (q - (len - 1) / 2) * step, t = mx / W, foot = (1 - t) * (1 - t) * (base + 24) + 2 * t * (1 - t) * (base - 52) + t * t * (base + 24) + 8 - (far ? ch * 0.22 : 0);   // they stand on the hill
        c.drawImage(f.ink ? shadow(im, cw * 1.14, ch * 1.14, K.ground) : im, mx - cw * z / 2, foot - ch * z * 0.962, cw * z, ch * z);
      });
      if (x.medal) { c.fillStyle = K.amber; c.beginPath(); c.arc(W * 0.8, base - 470, 84, 0, 7); c.fill(); c.strokeStyle = K.lamp; c.lineWidth = 8; c.stroke(); icon(c, x.medal, W * 0.8 - 46, base - 516, 92, K.on, 2); }
      c.textAlign = "center"; c.textBaseline = "alphabetic";
      line(c, "PintsNow", W / 2, TOP + 40, 64, F_ST, K.amber, 800); line(c, "pintsnow.com", W / 2, TOP + 90, 36, F_UI, K.text, 800, 600);
      line(c, x.title, W / 2, base + 120, 108, F_ST, K.text, W - 120); line(c, x.sub, W / 2, base + 184, 44, F_UI, K.text2, W - 120, 600);
      c.font = "600 48px " + F_UI;
      var wide = Math.min(760, Math.max.apply(null, [0].concat(rows.map(function (q) { return c.measureText(q[1] + (q[2] ? " " + q[2] : "")).width; })))), x0 = (W - wide - 116) / 2;   // all discs stand under each other
      rows.forEach(function (q, k) {
        var y = base + 262 + k * 104, t = q[1] + (q[2] ? " " + q[2] : "");
        c.fillStyle = K.amber; c.beginPath(); c.arc(x0 + 42, y, 42, 0, 7); c.fill();
        line(c, q[0], x0 + 42, y + 17, 48, F_ST, K.on, 74);
        c.textAlign = "left"; line(c, t, x0 + 112, y + 16, 48, F_UI, K.text, 780, 600); c.textAlign = "center";
      });
      return cv;
    });
  }
  function toBlob(cv) { return new Promise(function (res) { try { cv.toBlob(function (b) { res(b); }, "image/jpeg", 0.88); } catch (e) { res(null); } }); }
  // the picture of a page is drawn before the button is used (an iPhone opens the share sheet only right after the tap)
  function ready(i) {
    var x = st.pics[i], what = x ? null : picOf(i); if (x || !what) return x || null;
    x = st.pics[i] = { blob: null, p: null };
    x.p = paintPic(document.createElement("canvas"), what).then(toBlob).then(function (b) { x.blob = b; return b; }, function () { return null; });
    return x;
  }
  function toFile(blob, fname) {
    var url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = fname; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  // no blob = a fault · the phone says no = the picture goes to the files and the app says so · I close the share sheet = nothing
  function deliver(blob, fname, text, saveOnly) {
    if (!blob) { if (A) A.toast(T("after.r2.fail"), { err: true }); return Promise.resolve("fail"); }
    var file = null, can = false;
    try { file = new File([blob], fname, { type: "image/jpeg" }); can = !saveOnly && !!(navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { can = false; }
    try { if (window.PNLOG) window.PNLOG.event("after2.share", { how: can ? "share" : "save" }); } catch (e) {}
    function files() { toFile(blob, fname); if (A) A.toast(T("after.r2.inFiles"), { ms: 5000 }); return "saved"; }
    if (!can) return Promise.resolve(files());
    return navigator.share({ files: [file], text: text, title: "PintsNow" }).then(function () { return "shared"; }, function (e) { return e && e.name === "AbortError" ? "cancel" : files(); });
  }
  function shareText(m) { return m.text || T("after.r2.sh.text"); }
  function sharePage(i, saveOnly) {
    if (!st) return Promise.resolve(null);
    var m = st.m, x = ready(i), nm = (m.file || "pintsnow-kvallen") + ".jpg"; if (!x) return Promise.resolve(null);
    return x.blob ? deliver(x.blob, nm, shareText(m), saveOnly) : x.p.then(function (b) { return deliver(b, nm, shareText(m), saveOnly); });
  }
  function openShare() {
    if (!st) return;
    var box = document.createElement("div"), m = st.m;
    box.className = "a2-sh";
    box.innerHTML = '<div class="a2-sh-card" role="dialog" aria-label="' + esc(T("after.r2.shareAll")) + '">' +
      '<div class="a2-sh-head"><span class="a2-sh-lead"></span><button type="button" class="a2-x" data-a2="shx" aria-label="' + esc(T("after.r2.close")) + '">' + pni("x") + "</button></div>" +
      '<div class="ds-seg a2-sh-to" role="radiogroup" aria-label="' + esc(T("after.r2.shareAll")) + '">' + ["group", "other"].map(function (k) { return '<button type="button" role="radio" data-a2="to" data-k="' + k + '">' + esc(T("after.r2.sh.to." + k)) + "</button>"; }).join("") + "</div>" +
      '<canvas class="a2-sh-cv" width="1080" height="1920" role="img" aria-label="' + esc(T("after.r2.title")) + '"></canvas>' +
      '<div class="a2-sw-list">' +
      ["group"].concat(m.tog.length ? ["places"] : []).map(function (k) {
        return '<button type="button" class="a2-sw-row" role="switch" data-a2="sw" data-k="' + k + '" aria-checked="' + !!st.opt[k] + '"><span>' + esc(T("after.r2.sh." + k)) + '</span><i class="a2-sw" aria-hidden="true"></i></button>';
      }).join("") + "</div>" +
      '<div class="a2-row a2-sh-do"></div></div>';
    root.appendChild(box);
    st.sh = box;
    shareTo("group");
  }
  // where the picture goes decides who has a face on it: what I see is what I send
  function shareTo(to) {
    var s = st && st.sh; if (!s) return; st.opt.to = to;
    s.querySelectorAll('[data-a2="to"]').forEach(function (b) { b.setAttribute("aria-checked", String(b.getAttribute("data-k") === to)); });
    s.querySelector(".a2-sh-lead").textContent = T(to === "group" ? "after.r2.sh.lead" : "after.r2.sh.leadOther");
    s.querySelector(".a2-sh-do").innerHTML = to === "group" ? '<button type="button" class="a2-btn a2-pri" data-a2="send">' + pni("chat") + "<span>" + esc(T("after.r2.shareAll")) + "</span></button>"
      : '<button type="button" class="a2-btn a2-pri" data-a2="nshare">' + pni("share") + "<span>" + esc(T("after.r2.sh.go")) + '</span></button><button type="button" class="a2-btn a2-sq" data-a2="save" aria-label="' + esc(T("after.r2.save")) + '">' + pni("download") + "</button>";
    drawPreview();
  }
  function drawPreview() {
    var s0 = st, cv = s0 && s0.sh && s0.sh.querySelector(".a2-sh-cv"), turn; if (!cv) return Promise.resolve(null);
    turn = s0.turn = (s0.turn | 0) + 1; s0.blob = null;
    return paintPic(cv, picOf(s0.m.cards.length - 1)).then(toBlob).then(function (b) { if (s0.turn === turn) s0.blob = b; return b; }, function () { return null; });
  }
  function closeShare() { if (st && st.sh) { st.sh.remove(); st.sh = null; st.opt.to = ""; } }
  /* fixMo N-14: "Skicka till gruppchatten" really posts the share card in the group's own chat: the photo path (post_photo, migration
     0028: JPEG max 1024 px via PHOTO._shrink, Regler first, the caption = the share text). Regler "Int' nu" = nothing sent, the
     sheet stays. No chat photo (old server, an error, no PHOTO) = a toast, and the sheet stays too. */
  function b64(blob) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { var s = String(fr.result || ""); res(s.slice(s.indexOf(",") + 1)); };
      fr.onerror = function () { rej(fr.error); };
      fr.readAsDataURL(blob);
    });
  }
  function postChat(blob, m) {
    var P = window.PHOTO;
    if (!blob || !A || !A.rpc || !m || !m.gid || !P || !P._shrink) return Promise.resolve(null);
    return P._shrink(blob).then(function (s) {
      return Promise.resolve(window.SAFETY && window.SAFETY.ensureTerms ? window.SAFETY.ensureTerms() : true).then(function (ok) {
        if (!ok) return "terms";
        return b64(s.blob).then(function (data) {
          return A.rpc("post_photo", { p_group_id: m.gid, p_b64: data, p_w: s.w, p_h: s.h, p_caption: String(shareText(m)).slice(0, 138) });
        }).then(function (r) { return r && !r.error ? "posted" : null; });
      });
    }).catch(function () { return null; });
  }
  function sendShare(saveOnly, btnEl, other) {
    if (!st || !st.sh) return;
    var m = st.m, nm = "pintsnow-kvallsrapport.jpg", got = st.blob ? null : drawPreview();
    if (saveOnly || other) { if (st.blob) deliver(st.blob, nm, shareText(m), saveOnly); else got.then(function (b) { deliver(b, nm, shareText(m), saveOnly); }); return; }
    if (btnEl) { if (btnEl.disabled) return; btnEl.disabled = true; }
    Promise.resolve(st.blob || got).then(function (blob) {
      return postChat(blob, m).then(function (how) {
        if (btnEl) btnEl.disabled = false;
        try { if (window.PNLOG) window.PNLOG.event("after2.share", { how: how || "chat_fail" }); } catch (e) {}
        if (how === "posted") { if (A) A.toast(T("after.r2.sent", { group: m.group }), { cls: "skal", ms: 5000 }); closeShare(); return "posted"; }
        if (how === "terms") return "terms";
        if (A) A.toast(T("after.r2.sendFail"), { err: true, ms: 5000 }); return "fail";   // the sheet stays: try again, or the other picture for an other app (this one shows my friends)
      });
    });
  }

  /* ---------- ways in ---------- */
  function openFor(gid, night, keep) {
    return load(gid || null, night || null).then(function (d) {
      if (!d) { if (A && !off) A.toast(T("after.r2.fail"), { err: true }); return false; }
      if (!usable(d)) { if (A) A.toast(T("after.r2.empty"), { cls: "water", ms: 5000 }); return false; }
      var m = model(d);
      if (keep && st) { st.m = m; st.i = 0; st.night = m.night; paint(); return true; }
      open(m); return true;
    });
  }
  // after.js onReadyShow: the morning (05–18 Stockholm). true = the report is there (after.js then skips the auto Bakis sheet).
  // fixJ T-06: one answer per morning for every caller (after.js + extras.js ask at the same start): the same promise
  var mornP = null, mornDay = "";
  function morning() {
    if (mornP && mornDay === today()) return mornP;
    var p = morning0(); mornDay = today(); mornP = p;
    p.then(function (ok) { if (!ok && !off) { mornP = null; } }, function () { mornP = null; });   // not decided → the next call asks again
    return p;
  }
  function morning0() {
    if (off || !A || !A.LIVE || !A.authed || !A.authed()) return Promise.resolve(false);
    var h = +(hm(Date.now()).slice(0, 2));
    if (!(h >= 5 && h < 18)) return Promise.resolve(false);
    var day = String(lsGet(DAY) || "");
    if (day === today() + "|seen") return Promise.resolve(true);   // seen this morning: no RPC, no Bakis sheet
    if (day === today() + "|none") return Promise.resolve(false);  // no report today: the old morning card
    return load(null, null).then(function (d) {
      if (!d) return false;
      if (!usable(d)) { lsSet(DAY, today() + "|none"); return false; }
      pending = { gid: d.group.id, night: d.night, group: d.group.name };
      if (lsGet(SEEN) === String(d.night)) { pending = null; return true; }
      try { if (A.updateCounts) A.updateCounts(); } catch (e) {}
      var say = function () {
        if (st || !pending) return;   // the report is open already: no message about it on top of it
        A.toast(T("after.r2.ready", { group: d.group.name }), { ms: 12000, cls: "a2-ready", action: { label: T("after.r2.show"), fn: function () { openFor(d.group.id, d.night); } } });
      };
      if (A.sheetOpen && A.sheetOpen()) { var t0 = Date.now(); (function tick() { if (!A.sheetOpen()) say(); else if (Date.now() - t0 < 10 * 60000) setTimeout(tick, 1500); })(); }
      else setTimeout(say, 1200);
      return true;
    });
  }
  function chipHTML() {
    if (!pending || off || st) return "";
    var h = +(hm(Date.now()).slice(0, 2)); if (!(h >= 5 && h < 18)) return "";
    return '<button type="button" class="hx-chip a2-chip" data-hx="a2" aria-label="' + esc(T("after.r2.ready", { group: pending.group })) + '">' + pni("medal", "pi-lead") + esc(T("after.r2.chip")) + "</button>";
  }
  // For the group page (social lane places it): one row "Kvällsrapporten · fre 7 nov", tap = the cards. null when nothing.
  function groupCard(g) {
    if (off || !A || !g || !g.id) return null;
    var row = document.createElement("button");
    row.type = "button"; row.className = "a2-gcard"; row.hidden = true;
    load(g.id, null).then(function (d) {
      if (!usable(d) || String(d.group.id) !== String(g.id)) { row.remove(); return; }
      var m = model(d), cap = m.people.filter(function (p) { return p.aw.id === "kapten" || p.aw.id === "jarn"; })[0];
      row.innerHTML = '<span class="a2-gc-i">' + pni("medal") + '</span><span class="a2-gc-x"><b>' + esc(T("after.r2.title") + " · " + m.date) + "</b><span>" +
        esc(T("after.r2.sh.out", { n: m.nOut }) + (cap ? " · " + cap.aw.name + ": " + cap.name : "")) + "</span></span>" + pni("chev-right", "a2-chev");
      row.hidden = false;
      row.onclick = function () { open(m); };
    });
    return row;
  }
  function route0(url) {
    var q; try { q = new URL(url, location.href).searchParams; } catch (e) { return false; }
    var g = q.get("after"); if (!g || !/^[0-9a-f-]{36}$/i.test(g)) return false;
    var n = q.get("night");
    setTimeout(function () { openFor(g, n && isFinite(Date.parse(n)) ? n : null); }, 150);
    return true;
  }
  try {
    var q0 = new URLSearchParams(location.search), g0 = q0.get("after");
    if (g0 && /^[0-9a-f-]{36}$/i.test(g0)) {
      deep = { g: g0, n: q0.get("night") };
      q0.delete("after"); q0.delete("night");
      var qs = q0.toString(); history.replaceState(history.state, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
    }
  } catch (e) {}
  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", function (e) {
    var d = e.data || {}; if (d.type === "olnu-open" && d.url) route0(d.url);
  });

  window.AFTER2 = {
    open: openFor, openFor: openFor, morning: morning, chipHTML: chipHTML, groupCard: groupCard, off: function () { return off; },
    hudClick: function () { if (pending) openFor(pending.gid, pending.night); },
    init: function (api) { A = api; },
    onAuthed: function () { if (deep) { var x = deep; deep = null; setTimeout(function () { openFor(x.g, x.n); }, 600); } },
    // test hooks
    when: clock,
    // the same full-screen pages for an other story (js/yearstory.js, js/morningpaper.js): open(m) above, and the drawing
    story: open, closeStory: close, picture: paintPic, art: { mine: function (o) { return figure({ name: window.PN && PN.getName ? PN.getName() : "", me: true, k: "me" }, { gid: "" }, o); }, row: rowOf, friends: friends, know: know, medal: badge, tiles: tiles, ic: pni },
    _model: model, _awards: function (ps) { return awards(people({ people: ps })).map(function (p) { return { k: p.k, id: p.aw.id, name: p.aw.name }; }); },
    _card: cardHTML, _picFor: picFor, _paint: paintPic, _st: function () { return st; }
  };
})();
