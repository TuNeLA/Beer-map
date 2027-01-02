/* PintsNow — PN.later (lane offline, 1 Jan 2027): a tap that must not get lost stays on this phone until the server says yes.
   Why: "Hemma" in Följ mig hem on a bad network was a red line for 4 s and then forgotten. The friends went on seeing a person who
   walks, and the walk alarm could start for a person in bed. "Blockera" was the same: try again yourself, or not.
   PN.later.put(kind, data) → Promise of { state: "sent" | "kept" | "no", data, error }. It tries at once.
     put("home", {})                                 mark_home           until 05:00; my drinks go first (the server needs a night)
     put("walk", { id, line })                       walk_end "home"     3 hours (stop: 1 = out again since that tap: the sharing ends, nobody reads "hemma")
     put("stop", {})                                 stop_beer           until 05:00; a new drink cancels it
     put("ghost", {}) · put("out", {})               stop_beer · check_out   until 05:00: Spökläge came on with no network
     put("block", { kind, ref, group, k, name })     block_user          7 days
     put("drink", { kind, lat, lng, precise, at })   the one queue for drinks (js/outbox.js)
   Only calls that are SAFE TO SEND TWICE (read in supabase/schema): an ended walk gives the same answer again, mark_home keeps the
   first time, stop_beer sets a flag, block_user updates one row.
   One job per thing: a newer tap takes the place of the older one. It goes out at once, when the net is back, after each good map
   poll, when the app is opened, and by itself after 5, 15, 45, 120, 300 s. A "no" of the server ends the job. A job that is too old
   is told once. Nothing goes out while the account is moving or signed out. What waits stands on the map line (x8.js). */
(function () {
  "use strict";
  var W = window, D = document, PN = W.PN = W.PN || {};
  var KEY = "olnu.later", MAX = 20, BACK = [5e3, 15e3, 45e3, 120e3, 300e3], subs = [], tm = 0, busy = null, yes = {}, fly = [];   // yes = the jobs (key + time) that the server has said yes to · fly = on their way right now

  function L(s, e) { return W.I18N && W.I18N.lang === "en" ? e : s; }
  function now() { return Date.now(); }
  function night() { return W.U.next5am(new Date()).getTime(); }
  var KINDS = {
    home: { fn: "mark_home", till: night, drinks: 1, word: ["Hemma", "Home"] },
    walk: { fn: "walk_end", key: function (d) { return d.id; }, a: function (d) { return d.stop ? { p_id: d.id, p_reason: "stop" } : { p_id: d.id, p_reason: "home", p_line: d.line || L("{n} är hemma.", "{n} is home.") }; }, till: function () { return now() + 3 * 3600e3; }, word: ["Hemma", "Home"] },
    stop: { fn: "stop_beer", till: night, drinks: 1 },
    ghost: { fn: "stop_beer", till: night }, out: { fn: "check_out", till: night },   // Spökläge on: my pin and my check-in leave the map (js/pnvis.js). Off again = dropped
    block: { fn: "block_user", key: function (d) { return [d.kind, d.ref || "", d.group || "", d.k || ""].join("|"); }, till: function () { return now() + 7 * 86400e3; }, word: ["Blockeringen", "The block"],
      a: function (d) { return { p_kind: d.kind || "person", p_ref: d.ref == null ? null : String(d.ref), p_group: d.group || null, p_k: d.k || null, p_on: true }; } }
  };

  /* ---------- the store ---------- */
  function load() { try { var l = JSON.parse(W.localStorage.getItem(KEY) || "[]"); return Array.isArray(l) ? l.filter(function (x) { return x && KINDS[x.kind] && x.key; }) : []; } catch (e) { return []; } }
  function save(l) { try { if (l.length) W.localStorage.setItem(KEY, JSON.stringify(l)); else W.localStorage.removeItem(KEY); } catch (e) {} line(); }
  function patch(key, f) { var l = load(); l.forEach(function (j) { if (j.key === key) f(j); }); save(l); }
  function drop(key) { save(load().filter(function (j) { return j.key !== key; })); }
  function has(key) { return load().some(function (j) { return j.key === key; }); }
  function waiting(kind) { return load().filter(function (j) { return j.kind === kind; }).length; }
  function words() { var out = []; load().forEach(function (j) { var w = !(j.d && j.d.stop) && KINDS[j.kind].word; if (w && out.indexOf(L(w[0], w[1])) < 0) out.push(L(w[0], w[1])); }); return out; }
  function line() { try { if (W.X8 && W.X8.cap) W.X8.cap(); } catch (e) {} }
  function tell(ev, job, r) { try { W.PNLOG.event("later." + ev, { k: job.kind }); } catch (e) {} subs.forEach(function (f) { try { f(ev, job, r); } catch (e) {} }); }

  /* ---------- sending ---------- */
  function isNet(r) {   // the answer did not come, or the server says "not now"
    var e = r && r.error; if (!r) return true; if (!e) return false;
    var m = String((e.code || "") + " " + (e.message || "")), st = +(r.status || e.status || 0);
    return /timeout|timed out|fetch|network|load failed|abort|internet|busy|PGRST003|no_session|no_client|not_authenticated|slow_down|\bmoved\b|\bjwt\b/i.test(m) || st === 401 || st === 429 || st >= 500;
  }
  function ready() { var s = PN.s || {}; return !!(s.authed && !s.movedState && PN.rpc); }
  function afterDrinks(j) { return KINDS[j.kind].drinks && W.OUTBOX && W.OUTBOX.count() > 0; }
  function arm() {
    clearTimeout(tm); var l = load(); if (!l.length) return;
    var soon = Math.min.apply(null, l.map(function (j) { return j.next || 0; }));
    tm = setTimeout(function () { flush("timer"); }, Math.max(ready() ? 1500 : 15e3, Math.min(300e3, soon - now())));
  }
  function put(kind, data) {
    data = data || {};
    if (kind === "drink" || kind === "beer") { var q = W.OUTBOX.add(Object.assign({}, data, { kind: kind === "beer" ? "" : data.kind })); setTimeout(function () { W.OUTBOX.flush("tap"); }, 0); return Promise.resolve(Object.assign({ state: q.ok ? "kept" : "no" }, q)); }
    var K = KINDS[kind]; if (!K) return Promise.resolve({ state: "no", error: { message: "unknown_kind" } });
    var job = { key: kind + (K.key ? ":" + K.key(data) : ""), kind: kind, a: K.a ? K.a(data) : {}, d: data, at: now(), till: K.till(), n: 0, next: 0 };
    save(load().filter(function (x) { return x.key !== job.key; }).concat([job]).slice(-MAX));   // on paper before it goes out
    return one(job, "tap");
  }
  function one(job, why) {
    if (!ready() || afterDrinks(job)) { patch(job.key, function (x) { x.next = now() + BACK[0]; }); arm(); if (why === "tap") tell("kept", job); return Promise.resolve({ state: "kept" }); }
    fly.push(job);
    return Promise.resolve().then(function () { return PN.rpc(KINDS[job.kind].fn, job.a); }).then(function (r) { return r; }, function (e) { return { error: e || { message: "network" } }; }).then(function (r) {
      fly.splice(fly.indexOf(job), 1);
      var cur = load().filter(function (x) { return x.key === job.key; })[0], id = job.key + "@" + job.at;
      // Sent twice (the phone went from wifi to 4G), and the other call has its yes: then it IS done, whatever this one says. Before: "Det gick inte att blockera" in red, 10 s after "Lisa är blockerad." (hunt-cross-6)
      if (yes[id]) return { state: "sent", data: yes[id].d };
      if (!cur || cur.at !== job.at) return { state: "no", error: { message: "replaced" } };   // a newer tap took its place while this one was on its way
      if (isNet(r)) {
        patch(job.key, function (x) { x.n = (x.n | 0) + 1; x.next = now() + BACK[Math.min(x.n - 1, BACK.length - 1)]; });
        arm(); if (why === "tap") tell("kept", job, r); return { state: "kept", error: r && r.error };
      }
      drop(job.key); arm();
      if (r.error) { tell("no", job, r); if (why !== "tap") said(job, false); return { state: "no", error: r.error, status: r.status }; }
      yes[id] = { d: PN.parseData ? PN.parseData(r.data) : r.data };
      var card = follow(job); tell(why === "tap" ? "sent" : "later", job, r); if (why !== "tap" && !card) said(job, true);
      return { state: "sent", data: PN.parseData ? PN.parseData(r.data) : r.data };
    });
  }
  function flush(why) {
    if (busy) return busy;
    var t = now(), fast = /^(online|poll|visible|start|drinks)$/.test(why || "");
    load().forEach(function (j) { if (j.till <= t) { drop(j.key); tell("late", j); said(j, false); } });
    var l = load().filter(function (j) { return fast || (j.next || 0) <= t; }).sort(function (a, b) { return a.at - b.at; });
    if (!l.length) { arm(); return Promise.resolve(); }
    busy = l.reduce(function (p, j) { return p.then(function (net) { return net ? net : one(j, why).then(function (x) { return x.state === "kept" && !!x.error; }); }); }, Promise.resolve(false))   // the first one that gets no answer ends the round
      .then(function () { busy = null; arm(); }, function () { busy = null; arm(); });
    return busy;
  }

  /* ---------- after the yes ---------- */
  function follow(job) {   // what the tap would have done itself: the friends get their message. true = a card says it already
    if (job.kind !== "walk" || job.d.stop) return false;
    try { if (PN.PUSH_ON && PN.s.client) Promise.resolve(PN.s.client.functions.invoke("notify-group", { body: { event: "walk_home", walk_id: job.d.id } })).catch(function () {}); } catch (e) {}
    try { W.GW.walkHome(job.d.id); } catch (e) {}
    try { return !!(PN.home && PN.home.done && PN.home.done("walk", { walk: true, auto: true, id: job.d.id, at: job.at })); } catch (e) { return false; }   // lane home: pin away, group list, ONE card
  }
  // a tap that went out later (or never): the person gets ONE line about it
  function said(job, yes) {
    var nm = job.d && job.d.name, home = job.kind === "home" || job.kind === "walk" && !(job.d && job.d.stop), text = "";
    if (home) text = yes ? L("Gruppen vet att du är hemma.", "Your group knows that you are home.") : L("Gruppen fick inte veta att du är hemma. Skriv till dem.", "Your group did not hear that you are home. Write to them.");
    else if (job.kind === "block") text = yes ? (nm || L("Personen", "The person")) + L(" är blockerad.", " is blocked.") : L("Det gick inte att blockera " + (nm || "personen") + ". Försök igen från profilen.", "Could not block " + (nm || "the person") + ". Try again from the profile.");
    if (text) show(text, yes);
  }
  function show(text, yes) {
    if (!PN.toast || D.hidden) { setTimeout(function () { show(text, yes); }, 2000); return; }
    PN.toast(text, { id: "later", ms: 8000, ok: !!yes, err: !yes, urgent: 1, kind: "safety" });
  }
  // the words for a tap that waits, and the way around that needs no network
  function text(kind, name) {
    if (kind === "block") return L((name || "Personen") + " är dold för dig. Blockeringen går igenom när du har nät. Låt appen vara öppen.", (name || "The person") + " is hidden here. We block as soon as you have signal. Keep the app open.");
    return L("Hemma. Gruppen får veta det när du har nät. Låt appen vara öppen.", "Home. Your group will know when you have signal. Keep the app open.");
  }
  function sms() { W.location.href = "sms:?&body=" + encodeURIComponent(L("Jag är hemma.", "I am home.")); }
  // a person whose block still waits is hidden on this phone (safety.js: pins, check-ins, chat lines)
  function hides(name) { return !!name && load().some(function (j) { return j.kind === "block" && j.d && j.d.name === name; }); }

  W.LATER = PN.later = {
    onPollData: function () { if (load().length) flush("poll"); },   // each good map poll (app-poll.js)
    put: put, flush: flush, on: function (f) { subs.push(f); }, waiting: waiting, has: has, drop: drop, list: load, words: words, hides: hides, isNet: isNet, text: text, sms: sms,
    onBeerAccepted: function (d, o) { if (!(o && o.queued)) { drop("stop"); drop("home"); } }   // a new drink after "Hemma" = out again
  };
  if (PN.mod) PN.mod("LATER");
  W.addEventListener("online", function () { setTimeout(function () { flush("online"); }, 1500); });
  // The phone is locked right after "Jag är hemma" in Följ mig hem: the push to my friends waits for the answer of walk_end, and a sleeping page sends nothing. So it
  // goes now, in a way that outlives the page (js/util.js). The server sends it once, and only when the walk has ended at home.
  D.addEventListener("visibilitychange", function () {
    if (D.hidden) fly.forEach(function (j) { if (j.kind === "walk" && !j.d.stop) try { W.U.lastCall("notify-group", { event: "walk_home", walk_id: j.d.id }); } catch (e) {} });
  });
  D.addEventListener("visibilitychange", function () { if (!D.hidden) setTimeout(function () { flush("visible"); }, 1500); });
  W.addEventListener("storage", function (e) { if (e && e.key === KEY) { line(); arm(); } });
  setTimeout(arm, 0);
})();
