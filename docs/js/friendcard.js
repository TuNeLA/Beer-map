/* PintsNow — PN.friendCard: the top of a person's page when that person is out tonight (lane card, 1 Jan 2027; R4 6.1 + R1 6.2).
   Before: 12 places opened a profile and none of them had a Skål button. Now every door (a face on the map, "Ute nu", a push, a
   chat) opens the same card: the face, the name, the place and the time, then three answers that always stand at the same place
   under the thumb: Skål (big), Jag kommer, Skriv. The rest of the profile is one tap away ("Visa hela profilen").
   js/profilecard.js owns the page (PROFCARD.open) and calls top(v) here. This file owns:
   1. WHO: pinOf(o) = the friend's own live pin in PN.s.beers. By pin id; by name only when exactly ONE live friend has that name
      (two friends called Erik = no guess: no place, no Skål, only Skriv). Never my pin, never a demo pin, never a stranger.
   2. WHAT the card may offer: plan(s) (pure, tests/unit/card.test.mjs). A button that the server would refuse is never shown.
   3. WHERE: lineOf(). A rough position says only the town ("Ute i Ludvika"). A person at home has no place at all.
   4. THE MAP: the sheet has no dark cover, the map stays alive and moves so that the friend stands in the free part over the card;
      a big face with an amber ring marks the friend. The next friend = a tap on the small face at the side, a swipe or an arrow key.
   One click router: while the card is open a tap on the map (or on any button outside the card) closes the card and does nothing
   more; a tap on an other friend's face changes the friend. Panning and zooming the map still work (GL map).
   The skål itself (at once, and back when the server says no) = app-crowd.js skalSend. How it looks = js/skalfx.js. */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {};
  var CARE = 10, WAIT_MS = 15000, KEY = "pn:skal";

  function en() { return !!(W.I18N && W.I18N.lang === "en"); }
  function L(s, e) { return en() ? e : s; }
  function T(s, e, n) { return L(s, e).replace(/\{n\}/g, n == null ? "" : n); }
  function norm(s) { return String(s == null ? "" : s).trim().toLowerCase(); }
  function $(id) { return document.getElementById(id); }
  function ic(n, c) { try { return W.PNI && W.PNI.has(n) ? W.PNI.svg(n, c || "") : ""; } catch (e) { return ""; } }
  function safe(f, d) { try { var v = f(); return v === undefined ? d : v; } catch (e) { return d; } }
  function beersNow() { return (PN.s && PN.s.beers) || []; }
  function cisNow() { return (PN.s && PN.s.checkins) || []; }
  function still() { return !!(W.SMOOTH && W.SMOOTH.reduced ? W.SMOOTH.reduced() : safe(function () { return W.matchMedia("(prefers-reduced-motion: reduce)").matches; }, false)); }
  function ms(tok, fb) { return W.SMOOTH && W.SMOOTH.ms ? W.SMOOTH.ms(tok, fb) : fb; }
  function ease(tok, fb) { return W.SMOOTH && W.SMOOTH.ease ? W.SMOOTH.ease(tok, fb) : fb; }
  function store() { return !!(W.FX && W.FX.store && W.FX.store()); }
  function log(ev, p) { try { if (W.PNLOG && W.PNLOG.event) W.PNLOG.event(ev, p || {}); } catch (e) {} }

  /* ---------- 1. who ---------- */
  function isFriendPin(b) { return !!(b && b.friend_name && !b.is_mine && !b._demo && b.id != null); }
  function pinOf(o, beers) {
    beers = beers || beersNow();
    if (!o || o.is_me || o.live === false) return null;
    if (o.pin != null && o.pin !== "") {   // an id that is gone = not out any more: never look for the same name instead
      var x = beers.filter(function (b) { return b && String(b.id) === String(o.pin); })[0];
      return isFriendPin(x) ? x : null;
    }
    var nm = norm(o.name); if (!nm || !sure(o)) return null;
    var hit = beers.filter(function (b) { return isFriendPin(b) && norm(b.friend_name) === nm; });
    return hit.length === 1 && sameGroup(hit[0], o.g) ? hit[0] : null;
  }
  // may I look for this person by name? Only when the door knows that it is my friend or my group mate. A chat with a stranger called
  // Ida, or a friend request from a Kalle, must never show the place of MY friend Ida or Kalle.
  function sure(o) { return !!(o.key || o.friends || (o.fid && o.live != null) || (o.g && o.g.id && !o.g.dm && !o.noMsg)); }
  // opened from a group: the pin must be of somebody who is in that group too (shared_groups, 0524; an old server sends none)
  function sameGroup(b, g) { return !g || g.dm || !Array.isArray(b.shared_groups) || b.shared_groups.some(function (x) { return x && String(x.id) === String(g.id); }); }
  // a friend who only checked in (drives, drinks water): a place and a time, but no pin, so the server takes no skål (R4 F6)
  function ciOf(o, cis) {
    var nm = norm(o && o.name); if (!nm || o.is_me || o.live === false || !(sure(o) || o.ci)) return null;
    var hit = (cis || cisNow()).filter(function (c) { return c && c.is_friend && !c.is_mine && c.bar_name && norm(c.name) === nm; });
    return hit.length === 1 ? hit[0] : null;
  }
  // the friend key of a person that the map knows only by name (a check-in): the avatar cache, else friend_list; two with one name = null
  function keyFor(name) {
    var nm = norm(name), ks = {};
    (safe(function () { return W.AVATAR._caches(); }, []) || []).slice(0, 1).forEach(function (c) { Object.keys((c && c.byK) || {}).forEach(function (k) { if (!c.byK[k].is_me && norm(c.byK[k].name) === nm) ks[k] = 1; }); });
    if (Object.keys(ks).length === 1) return Promise.resolve(Object.keys(ks)[0]);
    return Promise.resolve(PN.rpc("friend_list", {})).then(function (r) {
      var d = r && !r.error ? PN.parseData(r.data) : null, hit = ((d && d.people) || []).filter(function (p) { return p && p.key && norm(p.name) === nm; });
      return hit.length === 1 ? hit[0].key : null;
    }, function () { return null; });
  }
  // tonight's answer (Ute / Kanske / Hemma) of a friend, only when exactly one person in the list has the name
  function statusOf(name) {
    var d = safe(function () { return W.PNUI._ikv().d; }, null), nm = norm(name);
    var hit = ((d && d.people) || []).filter(function (p) { return p && norm(p.name) === nm; });
    return hit.length === 1 ? hit[0].st || null : null;
  }

  /* ---------- 2. what (pure) ----------
     s = { pin, ci, precise, n (drinks), skaled, home, write }   home = said "Hemma", write = a chat is possible
     → { kind: out | ci | home | away, main: skal | skaled | greet | check | write | null, come, write, care }
     ci (polish2): she drives or drinks water and checked in. We know her bar, so she gets the same card as the others: a greeting with no
     glass, "Jag kommer", "Skriv". The server takes a skål and a "coming" only for a pin, so these two go as a line in our chat (say1) */
  function plan(s) {
    s = s || {};
    if (s.home) return { kind: "home", main: s.write ? "write" : null, come: false, write: false };
    if (s.pin) {
      var care = (s.n | 0) >= CARE;
      if (care) return { kind: "out", main: s.write ? "check" : null, come: !!s.precise, write: false, care: true };
      return { kind: "out", main: s.skaled ? "skaled" : "skal", come: !!s.precise, write: !!s.write };
    }
    if (s.ci) return { kind: "ci", main: s.write ? "greet" : null, come: !!s.write, write: !!s.write };
    return { kind: "away", main: s.write ? "write" : null, come: false, write: false };
  }

  /* ---------- 3. where ---------- */
  function hm(iso) { return iso && W.U && W.U.timeHM ? W.U.timeHM(iso) : ""; }
  function drinks(b) { return W.U && W.U.drinks ? W.U.drinks(b) : (b.beer_count | 0) + (b.other_count | 0); }
  // 10 or more tonight: no button anywhere says "Skåla" to this friend (this card, the rows, the bar card, "Folk här", "Skåla tillbaka"): first "Hör av dig"
  function care(b) { return !!b && drinks(b) >= CARE; }
  function barOf(b) {
    if (!b || !b.precise) return null;
    var per = safe(function () { return W.BARS.assign([b]).perBar; }, null), k = per && Object.keys(per)[0];
    return k ? per[k].bar : null;
  }
  // the same short name as under the faces on the map (lane people, js/bordet.js shortName): "La Parma Pub & Restaurang" -> "La Parma",
  // "Lobbybaren (Grand Hotel)" -> "Lobbybaren". What is left must still be a name: "Grekiska Grill & Bar" and "Bar & Kök" stay
  var KIND = "(?:pub|bar|restaurang|restaurant|krog|kök|matsal|kafé|café|cafe|grill|pizzeria|nattklubb|ölhall|vinbar|steakhouse)", PAIR = new RegExp("[\\s,]+" + KIND + "\\s*(?:&|och|and|\\+)\\s*" + KIND + "\\s*$", "i");   // i18n: keys
  function shortBar(n) {
    if (PN.bordet && PN.bordet.shortName) return PN.bordet.shortName(n);
    var s = String(n || "").trim(), x = s.replace(/\s*\([^)]*\)\s*$/, "").trim() || s, a = x.replace(PAIR, "").trim();
    return a !== x && (/\s/.test(a) || a.length >= 6) && !/^(grekiska|italienska|turkiska|kinesiska|svenska|lilla|stora|gamla|nya)$/i.test(a) ? a : x;
  }
  // the newest check-in of this friend that stands where the pin stands now (a check-in at the bar before this one says nothing any more)
  function ciAt(b) {
    var best = null;
    if (b && b.precise) cisNow().forEach(function (c) {   // a rough pin never gets a bar
      if (c && c.is_friend && c.bar_name && norm(c.name) === norm(b.friend_name) && (!isFinite(parseFloat(c.lat)) || km(c, b) <= 0.08) && (!best || String(c.created_at) > String(best.created_at))) best = c; });
    return best;
  }
  /* since when. "där sedan 21:10" = at this place (the check-in); "ute sedan 21:10" = we know only the first drink of the night. Lane people
     has one answer to this for the whole app (PN.since: it also sees when a friend comes to a place): then its words stand here too.
     polish2: "sedan" alone beside "ute sedan" in one list: nobody saw that they mean two things. So the place says "där". */
  function sinceOf(b, ci, place) {
    var S = PN.since, s = S && S.list ? safe(function () { return S.list({ b: b || null, ci: ci || null, name: b ? b.friend_name : ci.name }, place); }, "") : ci ? L("sedan ", "since ") + hm(ci.created_at) : L("ute sedan ", "out since ") + hm(b.created_at);
    return String(s || "").split(" · ").pop().replace(place, "").replace(/^(sedan|since) /, L("där sedan ", "there since "));
  }
  // { place, since } = "La Parma" + "där sedan 21:10" or "ute sedan 21:10"; not at a bar: "Ute i Ludvika" + "sedan 21:10"
  function lineOf(b, ci) {
    if (!b && !ci) return null;
    var cb = b ? ciAt(b) : ci, bar = cb ? null : barOf(b), at = cb ? cb.bar_name : bar && bar.name;
    if (at) return { place: shortBar(at), since: sinceOf(b, cb, shortBar(at)), exact: true };
    var d = safe(function () { return W.BARS.describe({ lat: b.lat, lng: b.lng, precise: false }); }, null);
    var town = d && d.kind === "town" && d.name ? T("Ute i {n}", "Out in {n}", d.name) : L("Ute nu", "Out now");
    return { place: town, since: sinceOf(b, null, town).replace(/^(ute|out) /, ""), exact: !!b.precise };
  }
  // how far it is to a friend whose place is exact: "3 min" on foot, over 45 min "6 km". Nothing when I am there, or when my own place is not exact
  function farOf(b) {
    var W1 = W.WALKTIME, o = b && b.precise !== false && W1 && W1.here ? safe(function () { return W1.here(); }, null) : null; if (!o || !isFinite(parseFloat(b.lat))) return "";
    var m = safe(function () { return W1.estimate(o, b); }, null); if (m != null) return W1.round(m) + " min";
    var d = safe(function () { return W1.dist(o, b); }, 0) / 1000; return d >= 1 ? (d < 10 ? String(Math.round(d * 10) / 10).replace(".", L(",", ".")) : Math.round(d)) + " km" : "";
  }
  function awayText(st) {
    return st === "hemma" ? L("Hemma ikväll", "Home tonight") : st === "kanske" ? L("Kanske ut ikväll", "Maybe out tonight") :
      st === "ute" ? L("Ska ut ikväll", "Going out tonight") : PN.friendList && PN.friendList.old() ? L("Vi vet inte just nu", "We do not know right now") : L("Inte ute just nu", "Not out right now");
  }

  /* ---------- the friends who are out, in the order of the card: the tapped one, the same bar, the nearest, the newest ---------- */
  function outList(beers) {
    var seen = {}, out = [];
    (beers || beersNow()).forEach(function (b) { if (!isFriendPin(b) || seen[b.id]) return; seen[b.id] = 1; out.push(b); });
    return out;
  }
  // the friends who only checked in, as the same kind of object: they are out too ("1 av 4"). _ci = the check-in; the id is only for this list
  function ciList(beers, cis) {
    var nm = {}, out = []; outList(beers).forEach(function (b) { nm[norm(b.friend_name)] = 1; });
    (cis || cisNow()).forEach(function (c) {
      var k = c && norm(c.name); if (!k || !c.is_friend || c.is_mine || !c.bar_name || nm[k] || !isFinite(parseFloat(c.lat))) return;
      nm[k] = 1; out.push({ id: "ci:" + k, friend_name: c.name, lat: +c.lat, lng: +c.lng, precise: true, created_at: c.created_at, beer_count: 0, _ci: c });
    });
    return out;
  }
  function everyone() { return outList().concat(ciList()); }
  function km(a, b) { var x = (a.lng - b.lng) * Math.cos(a.lat * Math.PI / 180), y = a.lat - b.lat; return Math.sqrt(x * x + y * y) * 111.3; }
  function order(list, first, barKey) {
    var bk = barKey || function (b) { var x = barOf(b); return x ? String(x.id) : ""; }, fk = bk(first);
    var rest = list.filter(function (b) { return String(b.id) !== String(first.id); }).map(function (b) {
      return { b: b, same: fk && bk(b) === fk ? 0 : 1, d: Math.round(km(first, b) * 20) / 20, t: String(b.created_at || "") }; });
    rest.sort(function (p, q) { return p.same - q.same || p.d - q.d || (q.t > p.t ? 1 : q.t < p.t ? -1 : 0); });
    return [first].concat(rest.map(function (x) { return x.b; }));
  }

  /* ---------- faces ---------- */
  // the saved character of a person by name (the loaded avatar caches) or mine: { a: spec, r } or null
  function personOf(name, me) {
    var A = W.AVATAR; if (!A || !A.on || !A.on()) return null;
    if (me) { var m = A.me && A.me(); return m ? { a: m.spec, r: m.facts ? m.facts.r : 1 } : null; }
    var cs = safe(function () { return A._caches(); }, []) || [];
    for (var i = 0; i < cs.length; i++) { var p = cs[i] && cs[i].byName && cs[i].byName[name]; if (p && !p.is_me && p.a) return p; }
    return null;
  }
  function myName() { return safe(function () { return PN.getName(); }, "") || L("Du", "You"); }
  // one face: the character, else the initial on the person's colour. mood = js/skalfx.js mood() (a copy of the spec)
  function faceHTML(name, me, mood, p) {
    p = p || personOf(name, me);
    if (p && p.a && W.AVATAR && W.AVATAR.svg) { var s = safe(function () { return W.AVATAR.svg(mood && PN.skalfx ? PN.skalfx.mood(p.a, mood) : p.a, { r: p.r, md: [] }); }, ""); if (s) return s; }
    var P = PN.pnav, nm = me ? myName() : name;
    return '<i class="fc-ini' + (P && P.col ? " pnav-c" + P.col(nm) : "") + '" data-n="' + (W.U ? W.U.esc(nm) : "") + '"' + (me ? " data-me" : "") + ">" + (W.U ? W.U.esc(P && P.initial ? P.initial(nm) : String(nm || "?").charAt(0).toUpperCase()) : "") + "</i>";
  }

  // the characters can come after the card, the row or the marker (a push opens the card before anything is loaded): then the letter
  // becomes the character. 10 s, twice a second, only while there is a letter on the screen (js/avatar.js has no event for "loaded")
  var lateT = null;
  function late(n) {
    clearTimeout(lateT); var l = document.querySelectorAll("#sheet-body .fc-ini[data-n], .fc-mk .fc-ini[data-n]"), duo = false;
    [].forEach.call(l, function (i) {
      var me = i.hasAttribute("data-me"), nm = i.getAttribute("data-n"), p = !me && cur && cur.name === nm && cur.person && cur.person.a ? cur.person : personOf(nm, me);
      if (!p || !p.a) return;
      if (cur && cur.duo && cur.duo.contains(i)) duo = true;
      i.outerHTML = faceHTML(nm, me, null, p);
    });
    if (duo && cur.duo.classList.contains("two") && PN.skalfx) PN.skalfx.rest(cur);
    if (l.length && n > 0) lateT = setTimeout(function () { late(n - 1); }, 500);
  }

  /* ---------- the card ---------- */
  var cur = null;   // { v, o, b, list, i, map } = the card on screen
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === "text") e.textContent = v; else if (k === "html") e.innerHTML = v; else if (k === "class") e.className = v;
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  function big(cls, icon, label) {
    return h("button", { type: "button", class: "fc-b " + cls }, [h("span", { class: "fc-b-i", "aria-hidden": "true", html: icon }), h("span", { class: "fc-b-t", text: label })]);
  }
  /* top(v): called by profilecard.js build(). v = { o, page }. Returns the state of the card, or null = this is not a friend's page
     (me, a stranger in a chat): the page stays as it is. The parts are ready in the first frame (no server call here). */
  function top(v) {
    var o = v.o; if (!o || o.is_me || !o.name) return null;
    var b = pinOf(o), ci = b ? null : ciOf(o), st = statusOf(o.name), home = st === "hemma" && !b;
    var c = { v: v, o: o, b: b, ci: ci, st: st, home: home, name: o.name, id: b ? String(b.id) : o.pin != null ? String(o.pin) : null, was: !!b, quick: o.quick || null,
      sure: !!(b || ci || o.quick || sure(o)), can: false };   // not sure: the server says who it is (known())
    c.can = c.sure && !o.noMsg;
    c.at = b || (ci ? ciList().filter(function (x) { return norm(x.friend_name) === norm(o.name); })[0] : null) || null;   // me in the list of friends
    c.list = c.at ? nav(o, c.at) : []; c.i = 0;
    c.list.forEach(function (x, i) { if (c.at && String(x.id) === String(c.at.id)) c.i = i; });
    cur = c; v.fc = c;
    paint(c);
    return c;
  }
  // the order is made once, when the card opens, and stays while I go from friend to friend (o.fcList = the ids)
  function nav(o, b) {
    var all = everyone();
    if (o.fcList) return o.fcList.map(function (id) { return all.filter(function (x) { return String(x.id) === id; })[0]; }).filter(Boolean);
    var l = order(all, b); o.fcList = l.map(function (x) { return String(x.id); });
    return l;
  }
  function paint(c) {
    var v = c.v, p = plan(stateOf(c)), box = h("div", { class: "fc-top" });
    c.plan = p;
    v.page.classList.add("fc"); v.page.setAttribute("data-fc", c.quick && !c.b ? "quick" : p.kind);
    c.stage = stage(c); box.appendChild(c.stage);
    c.nameEl = h("h2", { class: "pc-name fc-name", text: c.name }); box.appendChild(c.nameEl);
    c.line = h("div", { class: "fc-line", "aria-live": "polite" }); box.appendChild(c.line); lineFill(c);
    c.ans = h("div", { class: "fc-ans" }); box.appendChild(c.ans); answers(c);
    if (c.top && c.top.parentNode) c.top.replaceWith(box); else v.page.insertBefore(box, v.page.firstChild);
    c.top = box; clearTimeout(lateT); lateT = setTimeout(function () { late(20); }, 250);
  }
  function stateOf(c) {
    var b = c.b;
    return { pin: !!b || !!(c.quick && !c.b), ci: !!c.ci, precise: b ? !!b.precise : !!(c.quick && c.quick.place), n: b ? drinks(b) : c.quick && c.quick.care ? CARE : 0, skaled: !!(b && b.i_skaled), home: c.home, write: c.can && !!(W.DM && W.DM.openWith) };
  }
  function stage(c) {
    var s = h("div", { class: "fc-stage" }), pv = c.list[c.i - 1], nx = c.list[c.i + 1];
    c.duo = h("div", { class: "fc-duo", "aria-hidden": "true" });
    c.me = h("span", { class: "fc-face fc-me", hidden: true });
    c.her = h("span", { class: "fc-face fc-her" + (c.b || c.ci || c.quick ? " on" : "") });
    c.her.innerHTML = faceHTML(c.name, false, null, c.person);
    c.duo.appendChild(c.her); c.duo.appendChild(c.me);
    if (pv) s.appendChild(side(c, pv, -1));
    s.appendChild(c.duo);
    if (nx) s.appendChild(side(c, nx, 1));
    if (c.list.length > 1) s.appendChild(h("span", { class: "fc-n", text: (c.i + 1) + L(" av ", " of ") + c.list.length }));
    if (c.b && c.b.i_skaled && PN.skalfx) PN.skalfx.rest(c);   // I already said skål tonight: we stand together
    return s;
  }
  function side(c, b, d) {
    var bt = h("button", { type: "button", class: "fc-side " + (d < 0 ? "fc-prev" : "fc-next"), "data-d": String(d), "aria-label": (d < 0 ? L("Föregående vän: ", "Previous friend: ") : L("Nästa vän: ", "Next friend: ")) + b.friend_name,
      html: '<span class="fc-face">' + faceHTML(b.friend_name) + '</span><span class="fc-side-c">' + ic(d < 0 ? "chev-left" : "chev-right") + "</span>" });
    bt.addEventListener("click", function () { step(d); });
    return bt;
  }
  // the one line under the name: place + time. say() puts an answer in the same place for a while ("Lisa vet att du kommer")
  function lineFill(c) {
    clearTimeout(c.sayT); c.line.innerHTML = ""; c.line.className = "fc-line";
    var w = c.quick && !c.b ? { place: c.quick.place || L("Ute nu", "Out now"), since: c.quick.since || "" } : lineOf(c.b, c.ci);
    if (c.home || !w) {
      if (!c.sure && c.o.live == null) return;   // a stranger in a chat: we know nothing, so we say nothing
      var on = c.o.live === true && !c.was && !c.home;   // out, but no pin that is surely this person: no place, no Skål
      if (!on) c.line.classList.add("off");
      c.line.appendChild(h("span", { class: "fc-w" }, [on ? h("i", { class: "fc-dot", "aria-hidden": "true" }) : null, h("span", { text: on ? L("Ute nu", "Out now") : c.was && !c.home ? T("{n} är inte ute längre", "{n} is not out any more", c.name) : awayText(c.st) })]));
      return;
    }
    var far = farOf(c.b || c.ci), bt = h("button", { type: "button", class: "fc-w", "aria-label": w.place + (far ? ", " + far + L(" bort", " away") : "") + ", " + w.since + ". " + L("Visa på kartan", "Show on the map") },
      [h("i", { class: "fc-dot", "aria-hidden": "true" }), h("b", { text: w.place }), far ? h("span", { class: "fc-far", html: ic(/km$/.test(far) ? "pin" : "walk") + "<span>" + far + "</span>" }) : null, w.since ? h("span", { text: w.since }) : null]);
    bt.addEventListener("click", function () { if (c.b || c.ci) frame(c.b || c.ci, true); });
    c.line.appendChild(bt);
  }
  function say(c, text, kind, keep) {
    if (!c || cur !== c) return;
    safe(function () { W.FX.feel(kind === "bad" ? "stop" : "sent"); });   // lane hands: the tick says the same as the line
    clearTimeout(c.sayT); c.line.innerHTML = ""; c.line.className = "fc-line say " + (kind || "");
    c.line.appendChild(h("span", { class: "fc-w" }, [h("span", { class: "fc-say-i", "aria-hidden": "true", html: ic(kind === "bad" ? "info" : "check") }), h("span", { text: text })]));
    if (!keep) c.sayT = setTimeout(function () { if (cur === c) lineFill(c); }, 7000);
  }

  // the server's answer about the person (profilecard.js, person_profile): the saved character, and may I write
  function person(c, d) {
    if (!d || !d.a) return;
    c.person = { a: d.a, r: d.r };
    if (!c.duo.classList.contains("two")) c.her.innerHTML = faceHTML(c.name, false, null, c.person);
    late(20);
  }
  function known(c, d) {
    c.sure = !!d.known; c.can = !!d.dm && !c.o.noMsg;
    replan(c); if (!c.line.classList.contains("say")) lineFill(c);
  }
  function replan(c) { var p = plan(stateOf(c)); if (JSON.stringify(p) === JSON.stringify(c.plan)) return; c.plan = p; c.v.page.setAttribute("data-fc", p.kind); answers(c); }
  // blocked, or no such person: the name and nothing to press here
  function bare(c) {
    c.list = []; c.ans.innerHTML = ""; c.line.innerHTML = ""; c.her.classList.remove("on"); c.v.page.setAttribute("data-fc", "bare"); mapOff();
    [].forEach.call(c.stage.querySelectorAll(".fc-side,.fc-n"), function (x) { x.remove(); });
    if (c.v.foot) { c.v.full.insertBefore(c.v.friend, c.v.full.firstChild); c.v.foot.remove(); }
  }

  /* ---------- the three answers ---------- */
  function answers(c) {
    var p = c.plan, a = c.ans, n = c.name; a.innerHTML = "";
    c.skB = c.coB = c.wrB = null;
    if (p.main === "skal" || p.main === "skaled") {
      c.skB = big("fc-skal", ic(store() ? "hand" : "cheers"), T("Skåla med {n}", "Cheers to {n}", n));
      c.skB.addEventListener("click", function () { skal(c); });
      haptic(c.skB); a.appendChild(c.skB);
      if (p.main === "skaled") skalMark(c, "on");
    } else if (p.main === "greet") {
      c.skB = big("fc-skal fc-hej", ic("hand"), T("Säg hej till {n}", "Say hi to {n}", n)); if (said["greet" + norm(n)]) hejMark(c);
      c.skB.addEventListener("click", function () { hej(c); }); haptic(c.skB); a.appendChild(c.skB);
    } else if (p.main) {
      c.skB = big("fc-skal fc-talk pc-dm", ic("chat"), p.main === "check" ? T("Hör av dig till {n}", "Check on {n}", n) : T("Skriv till {n}", "Message {n}", n));
      c.skB.addEventListener("click", function () { write(c, c.skB); });
      a.appendChild(c.skB);
    }
    var two = h("div", { class: "fc-two" });
    if (p.come) { c.coB = big("fc-come", ic("walk"), L("Jag kommer", "I'm coming")); c.coB.addEventListener("click", function () { coming(c); }); haptic(c.coB); two.appendChild(c.coB); if (came[c.id || "ci:" + norm(n)]) comeMark(c); }
    if (p.write) { c.wrB = big("fc-write pc-dm", ic("chat"), L("Skriv", "Message")); c.wrB.addEventListener("click", function () { write(c, c.wrB); }); two.appendChild(c.wrB); }
    if (p.care && c.b && (c.b.beer_count | 0) >= CARE && W.AFTER && W.AFTER.claimCheck) two.appendChild(careBtn(c));
    if (two.children.length) a.appendChild(two);
  }
  // 10 or more: "Jag kollar läget" (js/after.js Kompisvakt: the group sees that somebody looks after her). It stood in the old pop-up
  function careBtn(c) {
    var k = safe(function () { return W.AFTER.checkOf(c.b.id); }, null), who = k && (k.checker_is_me ? L("Du", "You") : k.checker_name || L("En kompis", "A friend"));
    var b = big("fc-care" + (k ? " done" : ""), ic(k ? "check" : "heart"), k ? who + L(" kollar läget", " is checking") : L("Jag kollar läget", "I'll check"));
    b.disabled = !!k;
    b.addEventListener("click", function () { W.AFTER.claimCheck(c.b, b); setTimeout(function () { if (cur === c && alive(c)) answers(c); }, 2500); });
    return b;
  }
  /* polish2: a friend with no pin. say1 = one line in our own chat (js/dm.js tipBeer opens the chat and sends, with the rules gate and the push).
     → true only when the server took it */
  var said = {};
  function say1(c, text) {
    var k = c.o.key || (c.v.d && c.v.d.key);
    return Promise.resolve(k || keyFor(c.name)).then(function (key) { return key && W.DM && W.DM.tipBeer ? W.DM.tipBeer([{ key: key }], text) : null; }).then(function (r) { return !!(r && r.sent > 0); }, function () { return false; });
  }
  // the same greeting from a row of "Ute nu" (js/friendlist.js)
  function greet(name) { return say1({ name: name, o: {}, v: {} }, HEJ()).then(function (ok) { if (ok) said["greet" + norm(name)] = 1; return ok; }); }
  function HEJ() { return L("Hej! Kul att du är ute.", "Hi! Nice that you are out."); }
  function hejMark(c) { var b = c.skB; b.classList.add("done"); b.disabled = true; icon(b, "check"); label(b, L("Hälsat", "Said hi")); }
  function hej(c) {
    var b = c.skB; if (!b || b.disabled) return;
    b.disabled = true; b.classList.add("wait"); label(b, L("Skickar…", "Sending…")); log("card.hej");
    say1(c, HEJ()).then(function (ok) {
      b.classList.remove("wait"); if (ok) { said["greet" + norm(c.name)] = 1; hejMark(c); say(c, T("{n} har fått ett hej i er chatt", "{n} got a hi in your chat", c.name), "good"); return; }
      b.disabled = false; label(b, T("Säg hej till {n}", "Say hi to {n}", c.name)); say(c, L("Det gick inte iväg. Försök igen.", "It did not go through. Try again."), "bad", true);
    });
  }
  function haptic(b) { try { if (W.FX && W.FX.hapticTrigger) W.FX.hapticTrigger(b); } catch (e) {} }
  function label(b, t) { if (b) b.querySelector(".fc-b-t").textContent = t; }
  function icon(b, n) { if (b) b.querySelector(".fc-b-i").innerHTML = ic(n); }
  // on = "Skålat" (the button rests) · wait = not sent yet (no network, or the app is still starting) · off = the button again
  function skalMark(c, st) {
    var b = c.skB; if (!b || b.classList.contains("fc-talk")) return;
    b.classList.toggle("done", st === "on"); b.classList.toggle("wait", st === "wait"); b.disabled = st !== "off";
    icon(b, st === "on" ? "check" : store() ? "hand" : "cheers");
    label(b, st === "on" ? L("Skålat", "Cheered") : st === "wait" ? L("Skickar…", "Sending…") : T("Skåla med {n}", "Cheers to {n}", c.name));
  }
  // the first answer to a tap is never the server's: app-crowd.js skalSend says "sent" now and tells us when it was not
  function skal(c) {
    if (!c.skB || c.skB.disabled) return;
    var b = c.b || (c.quick ? { id: +c.id, friend_name: c.name, _quick: 1 } : null); if (!b || !PN.skalSend) return;
    log("card.skal", { q: c.b ? 0 : 1 });
    PN.skalSend(b, { calm: true, wait: function () { skalMark(c, "wait"); } }).then(function (r) {
      if (r.ok) return;
      skalMark(c, "off"); if (PN.skalfx) PN.skalfx.undo(c);
      say(c, r.why === "gone" ? T("{n} är inte ute längre", "{n} is not out any more", c.name) : r.why === "offline" ? L("Ingen täckning. Skålen gick inte iväg.", "No connection. It was not sent.") :
        L("Skålen kom inte fram. Försök igen.", "It did not go through. Try again."), "bad", r.why !== "offline");
      if (r.why === "gone") gone(c);
    });
  }
  // one event for every screen that shows this friend (the card, the rows, "Folk här"): { id, on }
  document.addEventListener(KEY, function (e) {
    var d = e.detail || {}, c = cur; if (!c || !alive(c) || String(d.id) !== String(c.id)) return;
    if (d.on) { skalMark(c, "on"); if (c.line.classList.contains("say")) lineFill(c); if (PN.skalfx) PN.skalfx.play(c); ring(); }
  });

  /* "Jag kommer": a push to the friend. We say only what is true: the server answers how many phones got it (R4 F1).
     A button of a push ("Jag kommer" in the notice) goes the same way: act() below presses the same button of the card. */
  var came = {};
  function comeText(d, err, name, mins) {
    var n = name || L("Din vän", "Your friend");
    if (err || !d) return { ok: false, text: L("Kunde inte skicka. Försök igen.", "Could not send. Try again.") };
    if (d.reason === "already_sent") return { ok: true, text: T("{n} vet redan att du kommer", "{n} already knows", n) };
    if ((d.sent | 0) > 0) return { ok: true, text: T("{n} vet att du kommer", "{n} knows you are coming", n) + (mins ? " · " + mins : "") };
    if (d.reason === "no_beer") return { ok: false, gone: true, text: T("{n} är inte ute längre", "{n} is not out any more", n) };
    return { ok: false, write: true, text: T("{n} får inga notiser just nu. Skriv i stället.", "{n} gets no notifications now. Write instead.", n) };
  }
  function comeCall(id) {
    return (PN.whenSend ? PN.whenSend() : Promise.resolve(true)).then(function (go) {   // no network, or the session is not there yet (a push opened the card): 15 s at most
      var A = PN.s && PN.s.client;
      return go && PN.PUSH_ON && A && A.functions ? comeSend(A, +id) : { data: null, error: { message: "no_client" } };
    });
  }
  function comeSend(A, id) {
    return new Promise(function (res) {
      var t = setTimeout(function () { res({ data: null, error: { message: "timeout" } }); }, WAIT_MS);
      Promise.resolve(A.functions.invoke("notify-group", { body: { event: "coming", beer_id: id } })).then(function (r) { clearTimeout(t); res({ data: r ? PN.parseData(r.data) : null, error: r ? r.error : null }); },
        function (e) { clearTimeout(t); res({ data: null, error: e || { message: "error" } }); });
    });
  }
  function comeMark(c) { var b = c.coB; if (!b) return; b.classList.add("done"); b.disabled = true; icon(b, "check"); label(b, L("På väg", "On my way")); }
  function coming(c) {
    var b = c.coB; if (!b || b.disabled) return;
    b.disabled = true; b.classList.add("wait"); log("card.come");
    if (!c.b && c.ci) {   // no pin: the same words in our chat
      var far = farOf(c.ci);
      say1(c, /min$/.test(far) ? T("Jag kommer! Är där om ungefär {n}.", "I'm coming! There in about {n}.", far) : L("Jag kommer!", "I'm coming!")).then(function (ok) {
        b.classList.remove("wait"); if (ok) { came["ci:" + norm(c.name)] = 1; comeMark(c); say(c, T("{n} har fått det i er chatt", "{n} got it in your chat", c.name), "good"); return; }
        b.disabled = false; say(c, L("Kunde inte skicka. Försök igen.", "Could not send. Try again."), "bad", true);
      });
      return;
    }
    comeCall(c.b ? c.b.id : c.id).then(function (r) {
      b.classList.remove("wait");
      var mins = safe(function () { return W.WALKTIME.short(c.b); }, "") || "", t = comeText(r.data, r.error, c.name, mins ? mins + L(" promenad", " walk") : "");
      if (c.wrB) c.wrB.classList.remove("fc-hint");
      if (t.ok) { came[c.id] = 1; comeMark(c); say(c, t.text, "good"); return; }
      b.disabled = false; say(c, t.text, "bad", true);
      if (t.write && c.wrB) { c.wrB.classList.add("fc-hint"); c.ready = L("Jag kommer!", "I'm coming!"); }
      if (t.gone) gone(c);
    });
  }
  function write(c, btn) {
    var o = c.o, d = c.v.d || {}, p = c.b ? { p_pin: String(c.b.id) } : d.key ? { p_key: d.key } : o.key ? { p_key: o.key } : o.g && o.g.id && o.k ? { p_group_id: o.g.id, p_k: o.k } : c.id ? { p_pin: c.id } : null;
    if (!p || !W.DM || !W.DM.openWith) { say(c, L("Ni kan inte skriva till varandra här.", "You cannot write to each other here."), "bad"); return; }
    log("card.write");
    try { if (W.FX) W.FX.vibrate(10); } catch (e) {}
    W.DM.openWith(p, c.name, btn);
    if (c.ready) { var t = c.ready, n = 0, iv = setInterval(function () { var f = document.querySelector("#sheet-body .chat-input input, #sheet-body .chat-in input"); if (f && !f.value) { f.value = t; f.dispatchEvent(new Event("input", { bubbles: true })); } if (f || ++n > 40) clearInterval(iv); }, 150); c.ready = ""; }
  }

  /* ---------- the poll: the card follows the truth ---------- */
  function gone(c) {
    c.b = null; c.was = true; c.ci = ciOf(c.o); c.quick = null; c.st = statusOf(c.name); c.plan = plan(stateOf(c));
    c.v.page.setAttribute("data-fc", c.plan.kind); answers(c); c.her.classList.remove("on"); pinOff();
    if (!c.line.classList.contains("say")) lineFill(c);
  }
  function onPoll() {
    if (wantList && PN.s.firstLoadDone) { wantList = false; safe(function () { W.ZONES.openOut(); }); return; }
    var c = cur; if (!c || !alive(c) || (!c.was && !c.quick)) return;
    var nb = c.id ? beersNow().filter(function (b) { return String(b.id) === c.id; })[0] : pinOf(c.o);
    if (!isFriendPin(nb)) { if (PN.s && PN.s.firstLoadDone && (c.b || c.quick)) gone(c); return; }
    var first = !c.b, old = c.b; c.b = nb; c.was = true; c.home = false;
    if (first) {   // the push opened this card before the first poll: now the true place, the neighbours and the map
      c.quick = null; c.list = nav(c.o, nb); c.i = Math.max(0, c.list.map(function (x) { return String(x.id); }).indexOf(c.id));
      var busy = c.skB && (c.skB.classList.contains("wait") || c.skB.classList.contains("done")), m = busy && c.skB.classList.contains("done") ? "on" : "wait";
      paint(c); if (busy && !nb.i_skaled) skalMark(c, m);
      if (c.map) frame(nb, false);
      return;
    }
    replan(c);
    if (!c.line.classList.contains("say")) lineFill(c);
    if (old.lat !== nb.lat || old.lng !== nb.lng) pinOn(c);
  }

  /* ---------- the next friend ---------- */
  function step(d) {
    var c = cur; if (!c || !alive(c)) return false;
    var b = c.list[c.i + d]; if (!b) return false;
    log("card.next", { d: d });
    swap(c, b, d);
    return true;
  }
  // the same sheet, the next person: the big face becomes the small one at the side and the other way round; the buttons do not move
  function swap(c, b, d) {
    var o = c.o, ids = o.fcList, duo = !still() && c.her.getBoundingClientRect(), sd = !still() && c.stage.querySelector(d > 0 ? ".fc-next .fc-face" : ".fc-prev .fc-face"), sr = sd && sd.getBoundingClientRect();
    Object.keys(o).forEach(function (k) { delete o[k]; });
    o.name = b.friend_name; o.is_me = false; o.live = true; o.fcList = ids;
    if (b._ci) o.ci = 1; else { o.pin = String(b.id); o.n = drinks(b); }
    var map = c.map; W.PROFCARD._swap(c.v, o);
    var n = cur; if (!n || n === c) return;
    if (map) mapOn(n, false);
    if (!duo || !sr) return;
    move(n.her, sr); var back = n.stage.querySelector(d > 0 ? ".fc-prev .fc-face" : ".fc-next .fc-face"); if (back) move(back, duo);
    [n.nameEl, n.line].forEach(function (e) { e.animate([{ opacity: 0, transform: "translateX(" + d * 24 + "px)" }, { opacity: 1, transform: "none" }], { duration: ms("--m-5", 300), easing: ease("--e-in", "ease-out") }); });
  }
  function move(e, r) {   // from the old place (a rect) to its own place
    var q = e.getBoundingClientRect(); if (!q.width || !e.animate) return;
    e.animate([{ transform: "translate(" + (r.left + r.width / 2 - q.left - q.width / 2).toFixed(1) + "px," + (r.top + r.height / 2 - q.top - q.height / 2).toFixed(1) + "px) scale(" + (r.width / q.width).toFixed(3) + ")" }, { transform: "none" }],
      { duration: ms("--m-5", 300), easing: ease("--e-std", "ease") });
  }
  // a swipe on the card: 56 px or a fast flick = the next friend; up = the whole profile. js/pnui.js takes the drag down (close)
  function swipe(page) {
    var s = null, eat = 0;
    page.addEventListener("pointerdown", function (e) { s = e.button > 0 || !cur || !small() ? null : { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId, on: false }; }, { passive: true });
    page.addEventListener("pointermove", function (e) {
      if (!s || e.pointerId !== s.id) return;
      var dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (!s.on) { if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return; if (Math.abs(dy) >= Math.abs(dx)) { s.up = dy < 0; if (!s.up) s = null; return; } if (cur && cur.list.length < 2) { s = null; return; } s.on = true; }
      var c = cur, end = c && !c.list[c.i + (dx < 0 ? 1 : -1)];
      if (c && !still()) c.stage.style.transform = "translateX(" + (dx * (end ? 0.12 : 0.35)).toFixed(1) + "px)";
    }, { passive: true });
    var up = function (e) {
      if (!s || e.pointerId !== s.id) return;
      var q = s, dx = e.clientX - q.x, v = Math.abs(dx) / Math.max(1, e.timeStamp - q.t); s = null;
      if (q.up && !q.on) { if (e.type === "pointerup" && e.clientY - q.y < -48 && cur && cur.v.moreB) { eat = Date.now(); cur.v.moreB.click(); } return; }
      if (!q.on) return;
      eat = Date.now(); if (cur) cur.stage.style.transform = "";
      if (e.type === "pointerup" && (Math.abs(dx) >= 56 || (v > 0.5 && Math.abs(dx) > 20))) step(dx < 0 ? 1 : -1);
    };
    page.addEventListener("pointerup", up); page.addEventListener("pointercancel", up);
    page.addEventListener("click", function (e) { if (e.isTrusted && Date.now() - eat < 80) { e.stopPropagation(); e.preventDefault(); } }, true);
  }
  document.addEventListener("keydown", function (e) {
    if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || !cur || !alive(cur) || !small() || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || "")) return;
    if (step(e.key === "ArrowRight" ? 1 : -1)) e.preventDefault();
  });

  /* ---------- 4. the map behind the card ---------- */
  function alive(c) { var s = $("sheet"); return !!(c && s && !s.hidden && document.body.contains(c.v.page)); }
  function small() { return document.documentElement.classList.contains("fc-map"); }
  function mapOn(c, first) {
    c.map = true;
    var d = document.documentElement, gl = !!(PN.map && PN.map._gl);
    d.classList.add("fc-map"); d.classList.toggle("fc-ras", !gl);
    if (c.b || c.ci) frame(c.b || c.ci, !first); else pinOff();
  }
  function mapOff() { document.documentElement.classList.remove("fc-map", "fc-ras"); pinOff(); }
  // the point of the friend in the middle of the free map: under the top bar, over the card
  function aim(b, z, want) {
    var m = PN.map, q = m.project([b.lat, b.lng], z), s = m.getSize();
    return m.unproject([q.x, q.y + (s.y / 2 - want)], z);
  }
  function wantY() {
    var sh = $("sheet"), card = sh ? sh.offsetHeight : 0, hd = $("live-count");
    if (card) document.documentElement.style.setProperty("--fc-h", card + "px");   // friendcard.css: a toast stands above the card, never over the answers
    var mr = PN.map.getContainer().getBoundingClientRect();
    var topY = (hd ? hd.getBoundingClientRect().bottom : 60) + 8 - mr.top, low = innerHeight - card - 20 - mr.top;
    return Math.max(topY + 92, (topY + low) / 2 + 34);   // the marker (face) stands over the point
  }
  function zoomFor(b, z, exact) { return exact ? (z < 14.5 ? 15 : Math.min(z, 18)) : Math.max(11.5, Math.min(z, 13.5)); }   // a rough place: the town, never a street
  function frame(b, again) {
    var m = PN.map, c = cur; if (!m || !b || !isFinite(b.lat) || !isFinite(b.lng)) return;
    try {
      var z = zoomFor(b, m.getZoom(), b.precise !== false), to = aim(b, z, wantY()), ct = m.getCenter(), far = km({ lat: ct.lat, lng: ct.lng }, b) > 20;
      if (still() || far || !m._gl) m.setView(to, z, { animate: false }); else m.flyTo(to, z, { duration: ms("--m-6", 450) / 1000 });
    } catch (e) {}
    if (c) pinOn(c, again);
  }
  // the marker of the chosen friend: a big face with an amber ring that stands on the exact spot (a rough place: a soft ring, no point)
  var mk = null, hid = null;
  function pinOff() {
    if (mk) { try { mk.remove(); } catch (e) {} mk = null; }
    if (hid) { hid.classList.remove("fc-hid"); hid = null; }
  }
  function pinOn(c) {
    pinOff();
    var m = PN.map, b = c.b || c.ci; if (!c.map || !m || !b || !W.L) return;
    var rough = !!(c.b && !c.b.precise), bar = c.ci ? true : !!barOf(c.b);
    if (c.b && !bar) { var own = PN.s.markerById && PN.s.markerById[c.b.id], el = own && own.getElement && own.getElement(); if (el) { hid = el; el.classList.add("fc-hid"); } }   // the same face must not stand there twice
    try {
      if (!m.getPane("fcard")) { m.createPane("fcard").style.zIndex = 680; m.getPane("fcard").style.pointerEvents = "none"; }
      mk = W.L.marker([b.lat, b.lng], { pane: "fcard", interactive: false, keyboard: false, icon: W.L.divIcon({ className: "fc-mk", iconSize: [0, 0], iconAnchor: [0, 0],
        html: '<div class="fc-pin' + (bar ? " bar" : "") + (rough ? " rough" : "") + '"><span class="fc-pin-r"></span><span class="fc-pin-f"><span class="fc-face">' + faceHTML(c.name, false, null, c.person) + "</span></span></div>" }) }).addTo(m);
    } catch (e) { mk = null; }
  }
  function ring() {   // the skål on the map: one ring at the friend (600 ms), nothing else
    var e = mk && mk.getElement && mk.getElement(), r = e && e.querySelector(".fc-pin-r"); if (!r || !r.animate || still() || store()) return;
    r.animate([{ transform: "scale(1)", opacity: 0.9 }, { transform: "scale(2.1)", opacity: 0 }], { duration: ms("--m-7", 600), easing: ease("--e-in", "ease-out") });
  }

  /* One click router. While the small card stands over the map: a tap inside the sheet or on a toast = as always. Any other tap
     is used here: on a friend's face = that friend, else the card closes. The event goes no further (no bar, no button, no pin). */
  function outside(t) { return !!(t && t.closest && !t.closest("#sheet, #toasts, [role=dialog], [role=alertdialog]")); }
  var down = null;
  W.addEventListener("pointerdown", function (e) {
    down = { x: e.clientX, y: e.clientY };
    if (small() && outside(e.target) && !e.target.closest("#map")) e.stopPropagation();   // a button outside the card does not even press
  }, true);
  W.addEventListener("click", function (e) {
    if (!small() || !cur || !alive(cur) || !outside(e.target) || !e.isTrusted || !e.detail) return;   // only a real finger or mouse (detail 1+). fx.js clicks a hidden switch for the tick on an iPhone: WebKit calls that click trusted too
    if (down && Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) > 8) return;   // the end of a mouse drag on the map
    e.stopPropagation(); e.preventDefault();
    var f = faceAt(e.clientX, e.clientY), b = f && f.b;
    if (!f) { safe(function () { PN.closeSheet("profile"); }); return; }
    if (b ? String(b.id) === String(cur.id) : norm(f.name) === norm(cur.name)) return;
    if (!b) { PN.mapFaces([f], 0, null); return; }   // only checked in
    var i = cur.list.map(function (x) { return String(x.id); }).indexOf(String(b.id));
    if (i < 0 && cur.o.fcList) cur.o.fcList.push(String(b.id));   // came out while the card was open
    swap(cur, b, i < 0 || i > cur.i ? 1 : -1);
  }, true);
  // the friend whose face is under the finger { name, b (pin) | ci (check-in) }: the free pins (DOM), then the faces at a bar (GL: glmap's tap
  // parts). The same rule as the map itself (js/glhit.js): faces lie over each other, inside two circles the last one is on top; beside
  // all circles the nearest edge, 14 px at most
  function faceAt(x, y) {
    var best = { v: 14, f: null }, mr = PN.map && PN.map.getContainer().getBoundingClientRect(); if (!mr) return null;
    var look = function (l, t, r, b, f) {
      var R = Math.min(r - l, b - t) / 2, d = Math.sqrt(Math.pow((l + r) / 2 - x, 2) + Math.pow((t + b) / 2 - y, 2)) - R, v = d <= 1 ? -1 : d;
      if (v < best.v || (v === -1 && best.v === -1)) best = { v: v, f: f };
    };
    outList().forEach(function (b) {
      var m = PN.s.markerById && PN.s.markerById[b.id], el = m && m.options && m.options.olnuB === b && m.getElement && m.getElement(), r = el && (el.firstElementChild || el).getBoundingClientRect();
      if (r && r.width) look(r.left, r.top, r.right, r.bottom, { name: b.friend_name, b: b });
    });
    if (best.f || !PN.facesAt || !W.GLBARS || !W.GLBARS._parts) return best.f;
    var ids = {}; outList().concat(cisNow().filter(function (c) { return c && c.is_friend && !c.is_mine; })).forEach(function (b) { if (b.bar_id) ids[b.bar_id] = 1; });
    Object.keys(safe(function () { return W.BARS.assign(beersNow()).perBar; }, null) || {}).forEach(function (id) { ids[id] = 1; });
    Object.keys(ids).forEach(function (id) {
      var pp = safe(function () { return W.GLBARS._parts(id); }, null), fr = pp && PN.facesAt(id);
      ((pp && pp.parts) || []).forEach(function (q) { var k = /data-fi="(\d+)"/.exec(q.sel || ""), f = k && fr[+k[1]]; if (f) look(mr.left + q.l, mr.top + q.t, mr.left + q.r, mr.top + q.b, f); });
    });
    return best.f;
  }

  /* ---------- the doors ---------- */
  // open(b): a friend's pin (a face on the map, a row, a push). false = not a friend: the caller does what it did before
  function open(b, o) {
    if (!isFriendPin(b) || !W.PROFCARD || !W.PROFCARD.open) return false;
    log("map.face", { w: (o && o.from) || "map" });
    return W.PROFCARD.open({ pin: String(b.id), name: b.friend_name, is_me: false, live: true, n: drinks(b), g: groupOf(b) });
  }
  // a friend's row in the bar card (js/pnds.js faceBtn): data-fcopen = the pin, or empty = only checked in
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-fcopen]") : null; if (!t || !W.PROFCARD) return;
    var id = t.getAttribute("data-fcopen"), b = id ? beersNow().filter(function (x) { return String(x.id) === id; })[0] : null;
    e.preventDefault(); e.stopPropagation(); safe(function () { PN.map.closePopup(); });
    if (!b || !open(b, { from: "bar" })) W.PROFCARD.open({ name: t.getAttribute("data-fcname"), ci: 1, is_me: false, live: true });
  }, true);
  function groupOf(b) { var g = (b.shared_groups || [])[0]; return g && g.id != null && g.name ? { id: g.id, name: g.name } : null; }
  // app-pins.js peoplePins(): a tap on a friend's own pin = the card, not the pop-up (my pin and strangers keep the pop-up)
  function pinTap(open0) {
    return function (e) {
      var b = this.options && this.options.olnuB;
      if (!b || !isFriendPin(b) || !open(b)) return open0.call(this, e);
      if (e && e.originalEvent) { e.originalEvent._stopped = true; e.originalEvent._olnuGl = 1; }
    };
  }

  /* ---------- a push opens the card before the map and the first poll are ready (R4 6.2) ----------
     sw.js parks who + place + time of the push in Cache "olnu-pending" ./__quick (never in the address). boot() runs when the app's
     modules start (profilecard.js init, ~1 s before the first poll): the card stands at once with what the push said; a Skål that
     is tapped now says "Skickar…" and goes out when the session is there. The first poll then brings the true place (onPoll), or
     "Erik är inte ute längre". Older than 10 min, an other pin, or no record = the normal way: the card after the first poll. */
  var QUICK = "./__quick", QUICK_MS = 10 * 60e3, wantList = false, did = {};
  function readQuick(id) {
    if (!W.caches) return Promise.resolve(null);
    return caches.open("olnu-pending").then(function (c) {
      return c.match(QUICK).then(function (r) { return r ? r.text() : null; }).then(function (t) { if (t) c.delete(QUICK); var q = t ? JSON.parse(t) : null; return quickOk(q, id, Date.now()) ? q : null; });
    }).catch(function () { return null; });
  }
  function quickOk(q, id, now) { return !!(q && q.who && String(q.id) === String(id) && now - q.at < QUICK_MS && now - q.at > -60e3); }
  function here() {   // a person who has used the app on this phone, and nothing else on the screen (age question, tour, an other sheet)
    var s = $("sheet"), i = $("intro"); return !!safe(function () { return localStorage.getItem("olnu.auth"); }, null) && (!i || i.hidden) && !!s && (s.hidden || !!(cur && alive(cur)));
  }
  function boot() {
    var id = PN.s ? PN.s.pendingFocus : null, a = PN.s ? PN.s.pendingAct : null;
    if (!PN.s.firstLoadDone && /[?&]ute=1(&|$)/.test(location.search)) {   // a push about 2 or more friends: the list
      wantList = true; safe(function () { var q = new URLSearchParams(location.search); q.delete("ute"); q = q.toString(); history.replaceState(history.state, "", location.pathname + (q ? "?" + q : "") + location.hash); });   // i18n: keys
    }
    if (id == null) return;
    readQuick(id).then(function (q) {
      if (!q || !here() || (cur && alive(cur) && cur.id === String(id))) return;
      var b = PN.s.firstLoadDone ? pinOf({ pin: id }) : null; if (b) { open(b, { from: "push" }); return; }
      log("map.face", { w: "push0" });
      W.PROFCARD.open({ pin: String(id), name: q.who, is_me: false, live: true, quick: { place: q.place ? shortBar(q.place) : "", since: q.since ? T("sedan ", "since ") + q.since : "", care: q.care ? 1 : 0 } });
      if (a) act(a, id);
    });
  }
  // app-poll.js handleFocus (after a poll): b = the pin of the push, or null = it is gone. true = the card has taken it
  function focus(id, b, a) {
    var c = cur && alive(cur) && cur.id === String(id) ? cur : null;
    if (c) { onPoll(); if (a && c.b) act(a, id); return true; }
    if (!isFriendPin(b) || !open(b, { from: "push" })) return false;
    if (a) act(a, id);
    return true;
  }
  // a button of the push ("Skål", "Jag kommer") = a tap on the same button of the card, once; the answer stands in the card
  function act(a, id) {
    var c = cur, k = a + id; if (!c || !alive(c) || c.id !== String(id) || did[k]) return;
    did[k] = 1;
    if (a === "skal" && c.skB && !c.skB.classList.contains("fc-talk")) { if (c.skB.disabled) say(c, T("Du har redan skålat med {n}", "You already said cheers to {n}", c.name), "good"); else skal(c); }
    else if (a === "skal" && c.plan.care) say(c, L("Skriv och fråga hur det är.", "Write and ask how it is going."));
    if (a === "coming" && c.coB) coming(c); else if (a === "coming" && !c.coB && c.b) say(c, L("Platsen är inte exakt. Skriv i stället.", "The place is not exact. Write instead."), "bad");
  }
  // app.js routeOpen: a push that is tapped while the app is open. true = nothing more to do there
  function route(q) {
    if (q.get("ute") === "1") { safe(function () { W.ZONES.openOut(); }); return true; }
    if (q.get("focus")) setTimeout(boot, 0);   // pendingFocus is set right after this
    return false;
  }

  PN.friendCard = {
    open: open, boot: boot, focus: focus, act: act, route: route, quickOk: quickOk, top: top, step: function (d) { return step(d); }, pinTap: pinTap, onPoll: onPoll, person: person, known: known, bare: bare, mapOn: mapOn, mapOff: mapOff, swipe: swipe, cur: function () { return cur && alive(cur) ? cur : null; },
    pinOf: pinOf, ciOf: ciOf, keyFor: keyFor, plan: plan, lineOf: lineOf, away: awayText, shortBar: shortBar, order: order, care: care, outList: outList, ciList: ciList, farOf: farOf, greet: greet, greeted: function (n) { return !!said["greet" + norm(n)]; }, comeText: comeText, zoomFor: zoomFor, faceHTML: faceHTML, late: function () { late(20); }, isFriendPin: isFriendPin, groupOf: groupOf,
    came: function (id) { came[String(id)] = 1; var c = cur; if (c && alive(c) && c.id === String(id)) comeMark(c); },
    say: function (t, kind, keep) { if (cur && alive(cur)) { say(cur, t, kind, keep); return true; } return false; },
    skalMark: function (st) { if (cur && alive(cur)) skalMark(cur, st); }, closed: function () { mapOff(); cur = null; }, EVENT: KEY
  };
})();
