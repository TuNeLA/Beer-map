/* PintsNow — Heta potatisen (lane games, 1 Jan 2027; R7-games 6.4). Say one thing in the category, hand the phone on. Who holds it
   when the potato turns to mash: "MOS!". The next round starts with that person, so nobody waits.
   The stove time is hidden: 3.5 s x people x (0.7 to 2.2), at least 16 s for a full turn round the table (fuse()). The five heat steps
   come at uneven times, so nobody can count. While the potato is hot the screen has NO button: thumbs touch it all the time.
   A hidden page (a call, the phone locks) stops the round: "Potatisen kallnade". Sound is off until the switch "Ljud" is on; the
   game works without it: colour, pulse, haptics. Reduced motion: no pulse, only the colour.
   Why a potato and not a bomb: explosions are real news in Sweden, and this one is funnier. Shell: js/onephone.js. */
(function () {
  "use strict";
  var PN = window.PN = window.PN || {};
  /* ---------- the cards: [svenska, english] ---------- */
  var CATS = [
    ["Saker i en handväska", "Things in a handbag"], ["Saker man tappar bort", "Things people lose"], ["Ord som börjar på snö", "Words that start with snow"], ["Saker på en pizza", "Things on a pizza"], ["Ljud man hör på natten", "Sounds you hear at night"],
    ["Djur med päls", "Animals with fur"], ["Saker i ett badrumsskåp", "Things in a bathroom cabinet"], ["Ursäkter när man är sen", "Excuses when you are late"], ["Saker man säger till en hund", "Things you say to a dog"], ["Namn på en ko", "Names for a cow"],
    ["Saker man gör på ett tåg", "Things you do on a train"], ["Saker som är runda", "Things that are round"], ["Sådant mormor säger", "Things a grandma says"], ["Köp man ångrar", "Things you regret buying"], ["Svenska städer på K", "Swedish towns on K"],
    ["Saker på en bensinmack", "Things at a petrol station"], ["Sådant man inte får göra på jobbet", "Things you must not do at work"], ["Saker man ser från bilen", "Things you see from the car"], ["Ord med två bokstäver", "Words with two letters"], ["Djur som får plats i en hand", "Animals that fit in a hand"],
    ["Saker man bygger av snö", "Things you build from snow"], ["Förnamn på A", "First names on A"], ["Saker på ett gym", "Things in a gym"], ["Saker man säger i telefon", "Things you say on the phone"], ["Saker man kan sitta på", "Things you can sit on"],
    ["Saker som smakar surt", "Things that taste sour"], ["Saker man lånar och glömmer lämna tillbaka", "Things you borrow and forget to give back"], ["Saker med hjul", "Things with wheels"], ["Saker som är varma", "Things that are warm"], ["Saker man packar för mycket av", "Things you pack too much of"],
    ["Yrken som slutar på -are", "Jobs that end like baker"], ["Fynd på en loppis", "Finds at a flea market"], ["Filmtitlar på ett ord", "Film titles of one word"], ["Svenska sjöar och älvar", "Swedish lakes and rivers"], ["Saker som är blå", "Things that are blue"],
    ["Låtar med ett namn i titeln", "Songs with a name in the title"], ["Saker man gör när ingen ser", "Things you do when nobody looks"], ["Saker i en fiskelåda", "Things in a tackle box"], ["Saker man säger på en första dejt", "Things you say on a first date"], ["Saker man gör i vatten", "Things you do in water"],
    ["Saker som låter dyra", "Things that sound expensive"], ["Saker man väntar på", "Things you wait for"], ["Saker i en raggarbil", "Things in an old American car"], ["Sådant man äter till frukost", "Things you eat for breakfast"], ["Saker som är bättre utomhus", "Things that are better outdoors"],
    ["Saker på ett midsommarbord", "Things on a midsummer table"], ["Saker man hittar under soffan", "Things you find under the sofa"], ["Smeknamn på en chef", "Nicknames for a boss"], ["Saker som luktar gott", "Things that smell good"], ["Saker man köper på Gotland", "Things you buy on a holiday island"]
  ];
  // a twist makes an old category new: from round 4, every third round
  var TWISTS = [["Viska ordet", "Whisper the word"], ["Skicka åt andra hållet", "Pass it the other way"], ["Sjung ordet", "Sing the word"], ["Säg ordet och ett djurläte", "The word and an animal sound"], ["Två ord var", "Two words each"], ["Telefonen i andra handen", "The phone in the other hand"], ["Säg det som en domare", "Say it like a referee"], ["Ögonkontakt innan du släpper", "Eye contact before you let go"]];

  /* ---------- rules (pure) ---------- */
  function fuse(n, r) { return Math.round(Math.max(16000, 3500 * n * (0.7 + 1.5 * r))); }   // ms; a long fuse keeps its secret: the same look at 16 s and at 40 s
  // when the potato gets one step hotter: 4 moments in (0,1) of the fuse, uneven; the last step is never longer than 8 s and never shorter than 2.5 s
  function steps(ms, rnd) {
    rnd = rnd || Math.random;
    var last = ms - (2500 + rnd() * 5500), a = [rnd(), rnd(), rnd()].map(function (x) { return 0.12 + 0.76 * x; }).sort(function (x, y) { return x - y; });
    return a.map(function (x) { return Math.round(x * last); }).concat([Math.round(last)]);
  }
  function heat(t, st) { var h = 1; st.forEach(function (x) { if (t >= x) h++; }); return h; }
  function twistOn(round) { return round >= 4 && (round - 4) % 3 === 0; }

  /* ---------- the potato: one drawing, five tempers (onephone.css .op-pot.h1 … .h5 turns the parts on) ---------- */
  var BODY = "M25 24C36 9 62 8 74 22c13 15 14 40 2 54-12 15-41 16-55 3C8 66 13 39 25 24z", SHADE = "M79 29.400C87 44.200 86.200 64.100 76 76 64 91 35 92 21 79c-2.600-2.600-4.500-5.800-5.700-9.300C30 80 54 80 66 69c11-10 15-25 13-39.600z";
  var POT = '<svg viewBox="-12 -16 120 122" aria-hidden="true"><g class="po-fl"><path d="M8 98C-2 84 12 78 10 64c10 6 10 14 9 20 5-8 3-17 12-24-1 10 6 14 6 22 4-5 5-12 11-17 0 9 8 12 7 20 5-6 4-15 13-22-2 11 8 14 6 23 4-3 5-8 9-12 3 10 5 17-3 24z"/><path class="po-fl2" d="M18 98c-5-8 4-12 4-20 6 5 6 10 7 14 3-5 4-10 9-14 0 8 7 9 7 15 3-4 4-9 9-13 0 7 6 9 6 14 3-3 5-7 8-9 2 6 2 10-2 13z"/></g>' +
    '<ellipse class="po-plate" cx="49" cy="96" rx="47" ry="8"/><ellipse class="po-plate2" cx="49" cy="94" rx="40" ry="5"/><g class="po-st"><path d="M30 2c-6-5 5-8 0-15M50-2c-6-5 5-8 0-15M70 3c-6-5 5-8 0-15"/></g><path class="po-b" d="' + BODY + '"/><path class="po-s" d="' + SHADE + '"/><ellipse class="po-hi" cx="37" cy="23" rx="11" ry="5.500" transform="rotate(-24 37 23)"/><g class="po-d"><ellipse cx="62" cy="20" rx="3.500" ry="2"/><ellipse cx="23" cy="61" rx="3" ry="2"/><ellipse cx="70" cy="70" rx="3.500" ry="2"/><ellipse cx="44" cy="84" rx="3" ry="1.800"/></g>' +
    '<g class="po-ck"><ellipse cx="28" cy="58" rx="6" ry="4"/><ellipse cx="71" cy="58" rx="6" ry="4"/></g><g class="po-e po-e1"><ellipse cx="38" cy="45" rx="7" ry="8.500"/><ellipse cx="60" cy="45" rx="7" ry="8.500"/><circle class="i" cx="39" cy="46" r="4"/><circle class="i" cx="59" cy="46" r="4"/></g><g class="po-e po-e2"><ellipse cx="37" cy="44" rx="10" ry="12"/><ellipse cx="62" cy="44" rx="10" ry="12"/><circle class="i" cx="39" cy="47" r="3.400"/><circle class="i" cx="60" cy="47" r="3.400"/></g>' +
    '<g class="po-e3"><path d="M29 38l15 7-15 7M70 38l-15 7 15 7"/></g><g class="po-br"><path class="b1" d="M31 34c4-3 9-3 12-1M67 34c-4-3-9-3-12-1"/><path class="b2" d="M27 32l14-5M72 32l-14-5"/><path class="b3" d="M28 27l16 6M71 27l-16 6"/></g><path class="po-m1" d="M39 61c5 7 15 7 20 0"/><path class="po-m2" d="M38 66c3-4 6 2 10-1s6 2 11-2"/><g class="po-m3"><ellipse cx="49" cy="67" rx="8" ry="7"/><path d="M43 70c3-3 9-3 12 0-2.500 4-9.500 4-12 0z"/></g>' +
    '<g class="po-m4"><path d="M49 58c9 0 14 9 15 20 .5 6-6 8-15 8s-15.500-2-15-8c1-11 6-20 15-20z"/><path class="tg" d="M38 80c2-7 20-7 22 0-2 3.500-6 4-11 4s-9-.5-11-4z"/><path class="te" d="M42 62.500c2-2 4.500-3 7-3s5 1 7 3c-4 1.800-10 1.800-14 0z"/></g><g class="po-dr"><path class="d1" d="M82 32c4 6 5 8 5 10a5 5 0 01-10 0c0-2 1-4 5-10z"/><path class="d2" d="M13 36c4 6 5 8 5 10a5 5 0 01-10 0c0-2 1-4 5-10z"/><path class="d3" d="M90 54c3 5 4 7 4 8.500a4 4 0 01-8 0c0-1.500 1-3.500 4-8.500z"/></g></svg>';
  var MASH = '<svg viewBox="0 0 400 400" aria-hidden="true"><path class="mo-1" d="M375 200C373 215 329 218 325 237C320 255 358 285 351 297C343 309 301 288 286 299C270 310 283 348 271 355C258 361 238 327 219 334C200 341 187 393 172 392C157 391 159 339 141 330C122 320 86 354 76 343C66 332 99 289 89 271C79 254 29 265 24 252C20 238 65 219 67 200C69 181 30 165 34 151C39 138 81 146 91 130C101 114 77 80 86 68C95 57 123 79 140 68C157 57 157 13 173 11C188 9 200 56 220 59C241 62 266 19 279 27C292 35 273 86 286 101C299 116 340 93 349 104C358 116 329 142 334 161C339 179 376 185 375 200z"/>' +
    '<path class="mo-2" d="M335 200C335 212 306 215 304 230C301 246 330 270 323 279C316 288 279 268 267 277C254 285 266 318 256 324C247 329 230 300 215 306C200 313 190 355 178 355C165 355 165 315 151 307C137 298 111 321 104 311C97 301 125 267 116 254C107 241 60 253 56 242C52 232 93 216 94 200C96 184 60 170 64 160C69 150 109 159 118 147C126 135 103 106 109 95C116 85 138 101 151 92C164 84 166 54 179 52C191 50 200 81 217 82C234 83 256 49 265 57C275 65 256 111 265 125C275 138 306 118 314 127C322 135 303 154 307 168C311 183 336 188 335 200z"/>' +
    '<circle class="mo-1" cx="42" cy="86" r="13"/><circle class="mo-1" cx="366" cy="330" r="16"/><circle class="mo-1" cx="330" cy="40" r="10"/><circle class="mo-1" cx="30" cy="330" r="9"/><circle class="mo-1" cx="300" cy="380" r="8"/><g class="mo-eye"><path d="M134 104l26 26M160 104l-26 26M226 104l26 26M252 104l-26 26"/></g><path class="mo-tg" d="M196 284h30v20a15 15 0 01-30 0z"/><path class="mo-mouth" d="M152 282c20 6 64 6 88-2"/>' +
    '<g transform="rotate(-14 306 262)"><path class="mo-bu2" d="M276 246l34-12 30 12v24l-32 14-32-14z"/><path class="mo-bu" d="M276 246l34-12 30 12-32 13z"/></g></svg>';
  function art(h) { var s = document.createElement("span"); s.className = "op-pot h" + (h || 1); s.innerHTML = POT; return s; }

  function make(K) {
    var L = K.L, el = K.el, p = K.p, ids = CATS.map(function (x, i) { return i; }), run = null;
    function start() {
      var t = K.table(), n = t && t.n >= 2 ? Math.min(10, t.n) : Math.max(4, PN.spelnu.here().names.length + 1);
      K.s = { n: n, names: t && t.names || null, round: 0, mash: [], phase: "cat" };
      K.began(n); next();
    }
    function pick() { K.s.cat = +K.card("potatis", ids); }
    function next() { var s = K.s; s.round++; pick(); s.twist = twistOn(s.round) ? +K.card("potatis-t", TWISTS.map(function (x, i) { return i; })) : null; s.phase = "cat"; K.save(); draw(); }
    function count() {   // the time on the stove depends on how many you are: − 5 +
      var s = K.s, num = el("b", { text: K.F(L("{0} personer", "{0} people"), s.n) }), step = function (d) { s.n = Math.max(3, Math.min(10, s.n + d)); num.textContent = K.F(L("{0} personer", "{0} people"), s.n); K.setTable({ n: s.n, names: null }); s.names = null; K.save(); K.S.feel("tap"); };
      return el("div", { class: "op-step", role: "group", "aria-label": L("Hur många är ni?", "How many are you?") }, [el("button", { type: "button", text: "−", "aria-label": L("En färre", "One less"), onclick: function () { step(-1); } }), num, el("button", { type: "button", text: "+", "aria-label": L("En fler", "One more"), onclick: function () { step(1); } })]);
    }
    function title(big) { return K.big(K.tx(CATS[K.s.cat]), { fit: big || "52,46,40,36,32", lines: 3 }); }
    function twist() { return K.s.twist == null ? null : el("div", { class: "op-twist", "data-gi": "dice", text: K.tx(TWISTS[K.s.twist]) }); }
    function sCat() {
      var s = K.s, first = s.round < 3;
      K.screen({ cls: "op-cat", chip: !s.names ? false : undefined, sub: K.F(L("Runda {0}", "Round {0}"), s.round), main: [title(), twist(), art(1), first ? p(L("Säg ett ord och skicka vidare. Ge den i handen, kasta den inte.", "Say a word and pass it on. Hand it over, do not throw it."), "op-small") : null, el("div", { class: "op-opts" }, [s.names ? null : count(), K.S.sound.toggle("op-snd")])],
        foot: [K.main(L("Tänd spisen", "Light the stove"), light, { "data-gi": "fire" }), K.sec(L("Byt kategori", "Another category"), function () { pick(); K.save(); draw(); })] });
    }
    function light() {
      var s = K.s, ms = PURE.force ? PURE.force[0] : fuse(s.n, Math.random()), plan = PURE.force ? PURE.force[1] : steps(ms), t0 = Date.now(), h = 0, pot = art(1), beat = 0;
      s.phase = "hot"; K.save();
      K.screen({ cls: "op-hot h1", bare: true, busy: true, main: [title("56,50,44,38,34"), twist(), pot, el("p", { class: "op-hotp", text: L("Skicka vidare!", "Pass it on!") })] });
      run = { at: t0, ms: ms };
      var tick = function () {
        if (!run) return;
        var t = Date.now() - t0;
        if (t >= ms) { mos(); return; }
        var h2 = heat(t, plan); if (h2 !== h) { h = h2; pot.className = "op-pot h" + h; K.root.className = "op op-potatis op-hot h" + h; if (h > 1) K.S.feel("tap"); }
        var gap = [0, 1000, 840, 680, 520, 330][h];   // the pulse gets faster with the heat
        if (t - beat >= gap) { beat = t; pot.classList.remove("beat"); void pot.offsetWidth; pot.classList.add("beat"); K.tone([[150 + h * 46, 0, 0.055, 0.5, "square"]]); if (h >= 4) K.buzz(h === 5 ? 26 : 14); }
      };
      K.every(50, tick); tick();
    }
    function mos() {
      run = null; var s = K.s; s.phase = "mos"; K.save();
      K.buzz([400]); K.splat(1800, 90, 0.55); K.tone([[196, 0.03, 0.5, 0.9, "sine", 46]]);
      sMos(false);
    }
    function sMos(quick) {
      var s = K.s, m = el("span", { class: "op-mash" + (quick ? " q" : "") }); m.innerHTML = MASH;
      m.appendChild(el("b", { text: L("MOS!", "MASH!") }));
      var foot = s.names ? [K.main(L("Nästa kategori", "Next category"), next)] : [K.main(L("Nästa kategori", "Next category"), next), K.sec(L("Ge den som höll i den ett uppdrag", "A task for the one who held it"), function () { s.phase = "task"; K.save(); K.forfeit({ on: next }); })];
      K.screen({ cls: "op-mos", chip: false, busy: false, sub: K.tx(CATS[s.cat]), main: [m, s.names ? el("h2", { class: "op-q", text: L("Vem höll i den?", "Who held it?") }) : p(L("Den som höll i den startar nästa runda.", "The one who held it starts the next round.")),
        s.names ? K.people({ sub: function (i) { var k = s.mash[i] | 0; return k ? K.F(L("{0} av 3 mos", "{0} of 3 mash"), k) : ""; }, on: held }) : null], foot: foot });
      if (s.names) { var f = K.root.querySelector(".op-foot .op-go"); f.className = "gs-sec op-sec"; f.textContent = L("Vi räknar inte", "We do not count"); }
    }
    function held(i) {   // three mash = two small tasks to choose from, then the count starts again
      var s = K.s; s.mash[i] = (s.mash[i] | 0) + 1;
      if (s.mash[i] >= 3) { s.mash[i] = 0; s.phase = "task"; K.save(); K.forfeit({ i: i, on: next }); } else next();
    }
    function cold() { var s = K.s; if (!s) return; s.phase = "cold"; K.save(); K.screen({ cls: "op-coldp", main: [art(1), K.big(L("Potatisen kallnade", "The potato went cold"), { fit: "40,36,32", lines: 2 }), p(L("Telefonen somnade mitt i. Tänd spisen igen.", "The phone fell asleep. Light the stove again."), "op-small")], foot: [K.main(L("Kör om", "Try again"), function () { s.phase = "cat"; K.save(); draw(); })] }); }
    function draw() { var ph = K.s.phase; if (ph === "mos") sMos(true); else if (ph === "hot" || ph === "cold") cold(); else if (ph === "task") next(); else sCat(); }
    return { start: start, resume: draw, again: function () { if (K.s.phase === "cat") draw(); else next(); }, hide: function () { if (run) { run = null; K.still(); cold(); } },
      who: function () { K.who({ min: 3, max: 10, force: true, ok: function (n, names) { var s = K.s; if (!s) { start(); return; } s.n = n; s.names = names; s.mash = []; if (s.phase === "hot") s.phase = "cat"; K.save(); draw(); } }); },
      _run: function () { return run; }, how: [["Säg ett ord i kategorin och ge telefonen till nästa.", "Say a word in the category and hand the phone to the next one."], ["Inget ord två gånger. Inget långt öh. Bordet bestämmer.", "No word twice. No long um. The table decides."], ["Den som håller i telefonen när det blir mos förlorar rundan.", "Who holds the phone when it turns to mash loses the round."]] };
  }
  var PURE = { fuse: fuse, steps: steps, heat: heat, twistOn: twistOn, CATS: CATS, TWISTS: TWISTS, art: POT, mash: MASH, force: null };   // force = [ms, steps]: only for games-pw.js
  PN.onephone.reg("potatis", make, PURE);
})();
