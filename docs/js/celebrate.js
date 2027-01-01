/* PintsNow — PN.celebrate: the ONE door for every celebration (lane party, 1 Jan 2027; research T7 B1, B4, item 13).
   Celebrate PEOPLE, never a drink. There is no kind for a drink, and an unknown kind does nothing.
   The ladder: size = how rare it is x how many people share it. Never a number of drinks.
     0 mark (still) · 1 answer (1 s) · 2 moment (3 s) · 3 show (8 s over the town) · 4 the big one (js/seasonfw.js, by the clock)
   PN.celebrate({ kind, key, names, me (my name in names), title, sub, g (group id), place: "card" | "here", tap, letters, at: {x, y}, host }) → true / false
     kind   KINDS below. It says the level and which ONE effect plays.
     key    the same key plays once in a night (the phone remembers it).
     place  "card" = faces + one line in the middle of the map for 3 s, through PN.popq (one at a time, never over a sheet).
            "here" = the screen that is open shows its own words (a game, the ceremony); only the effect comes.
     tap    my own tap started it: it comes at once, also over a sheet.
   The budget: one at a time · 20 s between two that nobody tapped for · 6 moments and 1 show in an evening.
   Never: while a safety function runs (Följ mig hem, an alarm), with the app hidden. Reduced motion: the same words, still.
   Store builds: allowed (no kind here belongs to a drink). Styles: celebrate.css (pcl-). */
(function () {
  "use strict";
  var W = window, D = W.document, PN = W.PN = W.PN || {}, KEY = "pn.cele", GAP = 20000, MAX = { 2: 6, 3: 1 };
  var KINDS = {
    gang: { level: 2, fx: "confetti", words: 1 },        // 3 or more of my group at one place
    friend: { level: 2, fx: "drawn", words: 1 },         // a new friend
    game: { level: 2, fx: "confetti" },                  // somebody won a game: the letter of the winner is on the paper
    ceremony: { level: 2, fx: "confetti", also: "drawn" },   // my medal from the group
    horse: { level: 2, fx: "drawn" },                    // I found the golden horse
    home: { level: 2, fx: "calm", words: 1 },            // everybody in the group is home
    hurra: { level: 3, fx: "hurra", words: 1 }           // a person's or a group's own day (later: birthday, year day)
  };
  var cur = 0, lastAuto = -1e9, why = "", log = [];
  function now() { return Date.now(); }
  function reduced() { try { return W.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
  function safety() { return !!D.querySelector("#hf-banner:not([hidden]), #pn-alarm .al-card"); }
  // one night = until 06:00 the next morning
  function night() { var d = new Date(now() - 6 * 36e5); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function mem() { var m = null; try { m = JSON.parse(W.localStorage.getItem(KEY) || "null"); } catch (e) {} return m && m.night === night() ? m : { night: night(), keys: [], n: {} }; }
  function save(m) { m.keys = m.keys.slice(-60); try { W.localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {} }
  function no(x) { why = x; return false; }

  // may it play? (pure, without the screen: tests) m = the memory of the night
  function allowed(o, m, t) {
    var k = KINDS[o.kind]; if (!k) return "no such kind";
    if (o.key && m.keys.indexOf(o.kind + ":" + o.key) >= 0) return "once in a night";
    if (!o.tap && (m.n[k.level] | 0) >= MAX[k.level]) return "the evening is full";
    if (!o.tap && t - lastAuto < GAP) return "too close";
    return "";
  }
  function effect(k, o, host) {
    if (reduced()) return; var n = 0, x = o.at ? o.at.x : W.innerWidth / 2, y = o.at ? o.at.y : W.innerHeight * (o.kind === "friend" ? 0.38 : 0.42);   // = the middle of the faces (celebrate.css)
    [k.fx, k.also].forEach(function (f) {
      if (f === "confetti" && PN.confetti) n += PN.confetti({ seed: seed(o), letters: o.letters || initials(o.names), from: o.from }) ? 1 : 0;
      if (f === "drawn" && W.PNTapFx && W.PNTapFx.moment) n += W.PNTapFx.moment({ host: host, x: x, y: y, z: o.z }) ? 1 : 0;
      if ((f === "calm" || f === "hurra") && W.PNSkyFx && W.PNSkyFx.show) n += W.PNSkyFx.show(f, { id: f + "|" + (o.key || night()) }) ? 1 : 0;
    });
    return n;
  }
  function seed(o) { var s = o.kind + (o.key || ""), h = 7; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
  function initials(a) { return (a || []).map(function (n) { return PN.pnav && PN.pnav.initial ? PN.pnav.initial(n) : String(n || "").trim().charAt(0).toUpperCase(); }).filter(Boolean); }

  /* ---------- the card: faces, one line, one small line. No box, no button, it takes no tap ---------- */
  function card(k, o) {
    var e = D.createElement("div"), h = function (t, c, x) { var n = D.createElement(t); n.className = c; if (x != null) n.textContent = x; return n; };
    e.className = "pcl-card pcl-" + o.kind + (reduced() ? " pcl-still" : ""); e.setAttribute("role", "status");
    e.appendChild(h("i", "pcl-back")); var f = h("div", "pcl-faces"); f.setAttribute("aria-hidden", "true");
    (o.names || []).slice(0, 5).forEach(function (n, i) { var b = h("span", "pcl-face"); b.style.setProperty("--i", i); try { b.appendChild(PN.pnav.el({ name: n, g: o.g, me: o.me === n, myName: o.me }, 72, { noLoad: true })); } catch (x) { b.textContent = initials([n])[0] || ""; } f.appendChild(b); });
    e.appendChild(f); var t = h("div", "pcl-words"); t.appendChild(h("b", "pcl-t", o.title || "")); if (o.sub) t.appendChild(h("span", "pcl-s", o.sub)); e.appendChild(t);
    D.body.appendChild(e);
    var ms = k.level === 3 ? 5200 : k.fx === "calm" ? 4600 : 3000;
    W.setTimeout(function () { e.classList.add("pcl-out"); W.setTimeout(function () { e.remove(); }, 260); }, ms);
    return e;
  }
  function play(o) {
    var k = KINDS[o.kind], m = mem(), t = now(), bad = allowed(o, m, t); if (bad) return no(bad);
    if (D.hidden || safety()) return no("not now"); if (t < cur) return no("one at a time");
    cur = t + (k.level === 3 ? 9000 : 3400); if (!o.tap) lastAuto = t;
    if (o.key) m.keys.push(o.kind + ":" + o.key); if (!o.tap) m.n[k.level] = (m.n[k.level] | 0) + 1; save(m);
    var e = k.words && o.place !== "here" ? card(k, o) : null; effect(k, o, e || o.host || null);
    if (o.buzz !== false) try { W.FX.vibrate(k.fx === "calm" ? 12 : [24, 60, 24]); } catch (x) {}
    why = ""; log.push({ kind: o.kind, key: o.key || "", level: k.level }); if (log.length > 40) log.shift();
    return e || true;
  }
  function celebrate(o) {
    o = o || {}; var k = KINDS[o.kind]; if (!k) return no("no such kind");
    if (o.place === "here" || o.tap || !PN.popq) return !!play(o);
    var bad = allowed(o, mem(), now()); if (bad && bad !== "too close") return no(bad);
    return PN.popq.offer({ key: "cele:" + o.kind + ":" + (o.key || ""), prio: "social", cap: false, wait: o.wait || 600000, ms: 3400, what: "celebrate " + o.kind, show: function () {
      var r = play(o); if (!r && /too close|one at a time/.test(why) && (o.again = (o.again | 0) + 1) < 4) W.setTimeout(function () { celebrate(o); }, GAP);   // two groups met at the same time: the second one comes 20 s later
      return r;
    } });
  }
  PN.celebrate = celebrate; celebrate.KINDS = KINDS; celebrate.log = log; celebrate.why = function () { return why; };
  celebrate._allowed = allowed; celebrate._reset = function () { cur = 0; lastAuto = -1e9; log.length = 0; try { W.localStorage.removeItem(KEY); } catch (e) {} };
})();
