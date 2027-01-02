/* PintsNow — Smygjakten (lane games, 1 Jan 2027; R7-games 6.5). Each person gets a target and a secret mission: "Få Oskar att säga
   ordet måndag." It runs all evening beside everything else; the phone is in the pocket. Did it work? Say "Smyg!" out loud, open the
   phone, the target says yes: 1 point and a new mission. Somebody saw through it? That person gets the point. Nobody is ever out.
   "Avsluta och avslöja" reads all open missions out loud: the best minute of the night.
   Safe by rule (tests/unit/onephone.test.mjs reads the list): a mission is never about drinking, touching, secrets, health, love, the
   phone's contents or strangers. "Ge mig ett annat" is always free. No server and no push: the missions live on this phone only, and
   nothing of them goes into the usage log. The line in the sheet (spelnu.js hunt()) shows points, never a mission.
   Targets: the first deal is one circle (each hunts one and is hunted by one). Later a hunter gets a new target, one with the fewest
   hunters, not the same as before: a full circle cannot be kept without changing the secret mission of somebody who has the phone in
   the pocket (R7's text asked for a circle after each win; that would break another person's card). */
(function () {
  "use strict";
  var PN = window.PN = window.PN || {};
  // "Få {0} att …": [svenska, english]
  var MISSIONS = [
    ["säga ordet måndag", "say the word Monday"], ["berätta om sitt första husdjur", "talk about their first pet"], ["nynna på en låt", "hum a song"], ["låna ut en penna till dig", "lend you a pen"], ["byta plats med dig", "swap seats with you"], ["säga \"det är sant\"", "say \"that is true\""],
    ["gissa vad klockan är utan att titta", "guess the time without looking"], ["härma ett djur", "imitate an animal"], ["räkna högt till minst fem", "count out loud to at least five"], ["säga namnet på en norsk stad", "say the name of a Norwegian town"], ["göra tummen upp två gånger", "give a thumbs-up twice"], ["berätta vad det blev till lunch", "tell you what they had for lunch"],
    ["stava ett ord högt", "spell a word out loud"], ["säga \"va?\" tre gånger på en minut", "say \"what?\" three times in a minute"], ["rita något på en servett eller lapp", "draw something on a napkin or a note"], ["prata om vädret i en hel minut", "talk about the weather for a whole minute"], ["ge dig en komplimang", "give you a compliment"], ["fråga hur gammal din telefon är", "ask how old your phone is"],
    ["prova din mössa eller jacka", "try on your hat or jacket"], ["säga ett ord på finska", "say a word in Finnish"], ["hämta vatten till er båda", "get water for you both"], ["berätta om sin sämsta frisyr", "talk about their worst haircut"], ["säga \"jag ger mig\"", "say \"I give up\""], ["titta upp i taket", "look up at the ceiling"],
    ["säga ordet sjutton", "say the word seventeen"], ["dansa sittande i fem sekunder", "dance in the chair for five seconds"], ["säga ditt efternamn", "say your surname"], ["berätta om en lärare från skolan", "talk about a teacher from school"], ["knacka på bordet", "knock on the table"], ["säga ordet \"faktiskt\" två gånger", "say the word \"actually\" twice"],
    ["säga emot dig om något helt oviktigt", "disagree with you about something that does not matter"], ["räkna stolarna i rummet", "count the chairs in the room"], ["visa hur man går på is", "show how to walk on ice"], ["tipsa dig om en film", "recommend you a film"], ["gissa hur lång du är", "guess how tall you are"], ["säga namnet på en fågel", "say the name of a bird"],
    ["peka ut var norr är", "point out where north is"], ["förklara en regel i en sport", "explain a rule in a sport"], ["säga \"hur menar du?\"", "say \"what do you mean?\""], ["berätta om sin morgon", "tell you about their morning"]
  ];

  /* ---------- rules (pure). s = {n, tgt: [], mis: [], pts: [], gone: [], used: [], fooled: []} ---------- */
  function rn(r) { return r || Math.random; }
  function mix(a, r) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rn(r)() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function alive(s) { var o = []; for (var i = 0; i < s.n; i++) if (!s.gone[i]) o.push(i); return o; }
  // a mission that this evening has not seen; when all 40 are used: the one used longest ago that nobody has now
  function mission(s, r) {
    var ids = MISSIONS.map(function (x, i) { return i; }), free = ids.filter(function (i) { return s.used.indexOf(i) < 0; });
    var id = free.length ? free[Math.floor(rn(r)() * free.length)] : s.used.filter(function (i) { return s.mis.indexOf(i) < 0; })[0];
    s.used = s.used.filter(function (x) { return x !== id; }).concat([id]); return id;
  }
  function circle(n, r) {
    var s = { n: n, tgt: [], mis: [], pts: [], gone: [], used: [], fooled: [] }, p = mix(Array.apply(null, Array(n)).map(function (x, i) { return i; }), r);
    for (var k = 0; k < n; k++) { s.tgt[p[k]] = p[(k + 1) % n]; s.pts[k] = 0; s.fooled[k] = 0; s.gone[k] = false; }
    for (var i = 0; i < n; i++) s.mis[i] = mission(s, r);
    return s;
  }
  function hunters(s, j) { return alive(s).filter(function (i) { return s.tgt[i] === j; }).length; }
  // a new target for i: not i, not the one before (when there is a choice), one with the fewest hunters
  function target(s, i, r) {
    var old = s.tgt[i], c = alive(s).filter(function (j) { return j !== i; }); s.tgt[i] = null;
    var l = c.filter(function (j) { return j !== old; }); if (!l.length) l = c;
    var min = Math.min.apply(null, l.map(function (j) { return hunters(s, j); })); l = l.filter(function (j) { return hunters(s, j) === min; });
    return l[Math.floor(rn(r)() * l.length)];
  }
  function renew(s, i, r) { s.tgt[i] = target(s, i, r); s.mis[i] = mission(s, r); }
  function win(s, i, r) { s.pts[i]++; s.fooled[s.tgt[i]]++; renew(s, i, r); }
  function caught(s, i, by, r) { s.pts[by]++; renew(s, i, r); }
  // somebody goes home: who hunted that person gets a new card. Returns their numbers.
  function leave(s, x, r) { s.gone[x] = true; s.tgt[x] = null; s.mis[x] = null; var l = alive(s).filter(function (i) { return s.tgt[i] === x; }); l.forEach(function (i) { renew(s, i, r); }); return l; }
  function join(s, r) { var i = s.n; s.n++; s.pts[i] = 0; s.fooled[i] = 0; s.gone[i] = false; s.tgt[i] = null; renew(s, i, r); return i; }

  function make(K) {
    var L = K.L, F = K.F, el = K.el, p = K.p;
    function nm(i) { return K.s.names[i]; }
    // the hunt lives on ONE phone (reader games-g): each secret card and the last screen say on which one
    function phone() { var me = K.me(); return me ? F(L("{0} telefon", "{0} phone"), K.gen(me)) : L("den här telefonen", "this phone"); }
    function text(i) { var s = K.s; return F(L("Få {0} att {1}.", "Get {0} to {1}."), nm(s.tgt[i]), K.tx(MISSIONS[s.mis[i]])); }
    function start() {
      var g = K.mem().games.smyg; if (g && g.s && g.s.on) { K.s = g.s; draw(); return; }   // one hunt an evening: a tap on the chip goes back into it
      K.who({ min: 3, max: 10, named: true, free: true, ok: begin });
    }
    function begin(n, names) { K.s = circle(n); K.s.names = names; K.s.on = true; K.s.queue = alive(K.s); K.s.open = false; K.s.first = true; K.began(n); K.save(); draw(); }
    function face(i) { return function () { return [el("span", { class: "op-sk", text: F(L("Ditt mål är {0}", "Your target is {0}"), nm(K.s.tgt[i])) }), el("span", { class: "op-word mis", text: text(i) }), el("span", { class: "op-sm", text: F(L("Säg inget. Jakten finns i {0}.", "Say nothing. The hunt is on {0}."), phone()) })]; }; }
    function sDeal() {
      var s = K.s, i = s.queue[0], last = s.queue.length === 1;
      K.pass({ i: i, first: s.first && i === 0, kick: s.first && i === 0 ? L("Först ut är", "First up is") : null, sub: L("Hemligt uppdrag", "Secret mission"), face: face(i), ms: 9000, open: s.open, broke: function () { s.open = true; K.save(); },
        last: last, done: last ? L("Jag minns", "I remember") : L("Jag minns, skicka vidare", "I remember, pass it on"), onDone: function () { s.queue.shift(); s.open = false; if (last) s.first = false; K.save(); if (last) sGo(); else draw(); },
        more: [K.sec(L("Ge mig ett annat", "Give me another"), function () { renewM(i); s.open = false; K.save(); draw(); })] });
    }
    function renewM(i) { K.s.mis[i] = mission(K.s); }
    function sGo() {
      K.screen({ cls: "op-sgo", main: [PN.spelnu.pic("smyg", "big"), K.big(L("Stoppa undan telefonen", "Put the phone away"), { cls: "op-st", fit: "44,40,36,32", lines: 2 }), p(L("Jakten är igång. Den märks inte, och den tar inte slut förrän ni säger till.", "The hunt is on. Nobody sees it, and it only ends when you say so.")),
        el("ol", { class: "op-steps" }, [F(L("Lyckas du? Säg \"Smyg!\" högt och ta fram {0}. Jakten finns bara där.", "Did it work? Say \"Sneak!\" out loud and take out {0}. The hunt is only there."), phone()), L("Genomskådad? Då får den som såg det poängen.", "Did somebody see through you? They get the point.")].map(function (x) { return el("li", { text: x }); }))],
        foot: [K.main(L("Klart, ner i fickan", "Done, into the pocket"), function () { K.close(); }), K.sec(L("Visa ställningen", "Show the score"), home)] });
    }
    function home() { K.s.phase = "on"; K.save(); draw(); }
    function sHome() {
      var s = K.s, l = alive(s).sort(function (a, b) { return s.pts[b] - s.pts[a] || a - b; });
      K.screen({ cls: "op-shome", chip: false, sub: L("Pågår", "Now on"), main: [el("div", { class: "op-ranks", role: "list" }, l.map(function (i, k) { return el("div", { role: "listitem", class: "op-rk" + (!k && s.pts[i] ? " first" : ""), style: "--i:0" }, [K.av(i, "op-avs"), el("span", { class: "grow", text: nm(i) }), el("span", { class: "op-rkv" }, [el("b", { text: String(s.pts[i]) })])]); }))],
        foot: [K.main(L("Jag lyckades!", "I did it!"), won, { "data-gi": "target" }), K.sec(L("Jag blev genomskådad", "Somebody saw through me"), seen), el("div", { class: "op-row" }, [K.sec(L("Glömt uppdraget?", "Forgot it?"), forgot), K.sec(L("Avsluta och avslöja", "End and reveal"), finish)])] });
    }
    function pickOne(q, on, skip) { var s = K.s, no = s.gone.map(function (g, i) { return g ? i : -1; }).filter(function (i) { return i >= 0; }).concat(skip || []); K.screen({ cls: "op-spick", busy: true, cancel: home, chip: false, main: [el("h1", { class: "op-q", text: q }), K.people({ big: true, skip: no, on: on })], foot: [K.sec(L("Tillbaka", "Back"), home)] }); }
    function shown(i, kids, foot) { K.screen({ cls: "op-sshow", busy: true, cancel: home, chip: false, main: [el("div", { class: "op-toname" }, [K.av(i, "op-avl"), K.big(nm(i), { fit: "44,38,32,28,24,22", lines: 1 })]), p(L("Uppdraget var", "The mission was"), "op-kick"), K.big(text(i), { fit: "40,34,30,26", lines: 4, tag: "h2" })].concat(kids), foot: foot }); }
    function won() {
      pickOne(L("Vem lyckades?", "Who did it?"), function (i) {
        var b = K.s.tgt[i];
        shown(i, [el("h1", { class: "op-q", text: F(L("{0}, gick du på det?", "{0}, did you fall for it?"), nm(b)) })], [K.main(L("Ja, jag gick på det", "Yes, I fell for it"), function () { win(K.s, i); point(i, F(L("{0} smög till sig en poäng", "{0} sneaked a point"), nm(i)), [i]); }, { "data-gi": "ok" }),
          K.sec(L("Nej, det räknas inte", "No, that does not count"), function () { renew(K.s, i); K.s.queue = [i]; K.s.phase = "deal"; K.s.open = false; K.save(); draw(); })]);
      });
    }
    function seen() {
      pickOne(L("Vem blev genomskådad?", "Who was seen through?"), function (i) {
        shown(i, [el("h1", { class: "op-q", text: L("Vem såg det?", "Who saw it?") }), K.people({ skip: [i].concat(K.s.gone.map(function (g, k) { return g ? k : -1; })), on: function (j) { caught(K.s, i, j); point(j, F(L("{0} genomskådade {1}", "{0} saw through {1}"), nm(j), nm(i)), [i]); } })], [K.sec(L("Tillbaka", "Back"), home)]);
      });
    }
    function point(i, t, queue) {   // the point is saved before the show; then the hunter sees a new card
      var s = K.s; s.queue = queue; s.open = false; s.phase = "deal"; K.save(); K.buzz([20, 40, 20, 40, 120]); K.tone([[784, 0, 0.12], [1047, 0.12, 0.14], [1319, 0.26, 0.3]]);
      K.screen({ cls: "op-spoint op-good", busy: true, chip: false, main: [K.av(i, "op-avx"), K.big(t, { cls: "op-st op-in1", fit: "40,36,32,28", lines: 3 }), el("div", { class: "op-plus1", text: "+1" })], foot: [K.main(F(L("Nytt uppdrag till {0}", "A new mission for {0}"), nm(queue[0])), draw)] });
    }
    function forgot() {
      pickOne(L("Vem har glömt?", "Who forgot?"), function (i) {
        K.screen({ cls: "op-pass", busy: true, cancel: home, chip: false, main: [el("div", { class: "op-to" }, [p(L("Ge telefonen till", "Give the phone to"), "op-kick"), el("div", { class: "op-toname" }, [K.av(i, "op-avl"), K.big(nm(i), { fit: "48,42,36,30,26,22", lines: 1 })])]), K.hold({ face: face(i), small: true, ms: 9000 })], foot: [K.main(L("Klart", "Done"), home)] });
      });
    }
    function people() {   // somebody goes home, somebody comes late
      var s = K.s, inp = el("input", { class: "op-in", type: "text", maxlength: "14", placeholder: L("En som kom sent", "A late friend"), "aria-label": L("En som kom sent", "A late friend"), enterkeyhint: "done", autocomplete: "off", autocapitalize: "words" }), f = el("form", { class: "op-form" }, [inp, el("button", { type: "submit", class: "gs-sec op-add", text: L("Lägg till", "Add") })]);
      f.addEventListener("submit", function (e) { e.preventDefault(); var v = inp.value.replace(/[<>]/g, "").trim().slice(0, 14); if (!v || alive(s).length >= 10 || s.names.some(function (x) { return x.toLowerCase() === v.toLowerCase(); })) return; s.names.push(v); s.queue = [join(s)]; s.phase = "deal"; s.open = false; K.save(); draw(); });
      K.screen({ cls: "op-who op-namescr", cancel: home, chip: false, main: [el("h1", { class: "op-q", text: L("Vilka är kvar?", "Who is still here?") }), p(L("Tryck på den som har gått hem.", "Tap the one who went home."), "op-small"), K.people({ skip: s.gone.map(function (g, i) { return g ? i : -1; }), on: function (i) {
        if (alive(s).length <= 3) { K.ask({ title: L("Ni måste vara minst tre", "You must be at least three"), text: L("Avsluta och avslöja i stället, så får ni veta allt.", "End and reveal instead, then you get to know it all."), yes: L("Okej", "OK") }); return; }
        K.ask({ title: F(L("Har {0} gått hem?", "Did {0} go home?"), nm(i)), yes: L("Ja, ta bort", "Yes, remove"), no: L("Nej", "No"), onYes: function () { s.queue = leave(s, i); s.phase = s.queue.length ? "deal" : "on"; s.open = false; K.save(); draw(); } });
      } }), f], foot: [K.sec(L("Tillbaka", "Back"), home)] });
    }
    function finish() { K.ask({ title: L("Avslöja allt?", "Reveal it all?"), text: L("Jakten tar slut. Alla hemliga uppdrag läses upp.", "The hunt ends. All secret missions are read out."), yes: L("Ja, avslöja", "Yes, reveal"), no: L("Inte än", "Not yet"), onYes: function () { K.s.phase = "tell"; K.s.at = 0; K.save(); draw(); } }); }
    function sTell() {
      var s = K.s, l = alive(s), i = l[s.at | 0], last = (s.at | 0) >= l.length - 1;
      K.screen({ cls: "op-stell", busy: true, chip: false, sub: F(L("Uppdrag {0} av {1}", "Mission {0} of {1}"), (s.at | 0) + 1, l.length), main: [K.av(i, "op-avx"), K.big(F(L("{0} skulle få {1} att {2}.", "{0} had to get {1} to {2}."), nm(i), nm(s.tgt[i]), K.tx(MISSIONS[s.mis[i]])), { cls: "op-in1", fit: "42,38,34,30,26", lines: 5 })],
        foot: [K.main(last ? L("Visa vinnaren", "Show the winner") : L("Nästa", "Next"), function () { if (last) { s.phase = "end"; } else s.at = (s.at | 0) + 1; K.save(); draw(); })] });
    }
    function sEnd() {
      var s = K.s, body = el("div", { class: "op-pod" }), foot = el("div", { class: "op-foot" }), max = Math.max.apply(null, s.fooled.concat([0])), who = s.fooled.indexOf(max), pl = s.names.map(function (n, i) { return { k: String(i), name: n, score: s.pts[i] | 0 }; });
      K.ended(s.n); K.podium(body, foot, { names: true, players: pl, seed: s.used.length, calm: !pl.some(function (x) { return x.score > 0; }), onAgain: start, againText: L("Ny jakt", "New hunt") });
      K.screen({ cls: "op-send", chip: false, main: [body, max > 0 ? p(F(L("Gick på flest uppdrag: {0}. Tack för att du är så snäll.", "Fell for the most missions: {0}. Thank you for being so kind."), s.names[who]), "op-small") : null], foot: Array.prototype.slice.call(foot.childNodes) });
    }
    function draw() { var s = K.s, ph = s.phase; if (ph === "tell") sTell(); else if (ph === "end") sEnd(); else if (s.queue && s.queue.length) sDeal(); else sHome(); }
    return { start: start, resume: draw, who: function () { if (K.s && K.s.on) people(); else K.who({ min: 3, max: 10, named: true, free: true, force: true, ok: begin }); },
      how: [["Alla får en person att lura och ett hemligt uppdrag. Håll fingret på kortet för att se ditt.", "Everybody gets a target and a secret mission. Hold your finger on the card to see yours."], ["Lyckas du under kvällen? Säg \"Smyg!\" och öppna Smygjakten. Erkänner personen får du en poäng och ett nytt uppdrag.", "Did it work during the evening? Say \"Sneak!\" and open the hunt. The target says yes: one point and a new mission."],
        ["Märker någon vad du håller på med får den personen poängen.", "If somebody sees what you are up to, that person gets the point."], ["Avsluta och avslöja när ni vill. Då läses alla hemliga uppdrag upp.", "End and reveal whenever you like. Then all secret missions are read out."]] };
  }
  PN.onephone.reg("smyg", make, { MISSIONS: MISSIONS, circle: circle, win: win, caught: caught, leave: leave, join: join, alive: alive, hunters: hunters, mission: mission });
})();
