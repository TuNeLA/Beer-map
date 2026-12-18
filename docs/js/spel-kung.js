/* PintsNow — Kungaleken (one phone, a plain card deck with our own rules): round screens (PN.spelGames.kung, lazy; js/spel.js loads it with js/spel-ui.js).
   Lane b0shell (games Wave B step 0): moved 1:1 out of js/spel-ui.js, so one game lane owns one file. No room: start() deals a new deck, draw(+1/-1) steps, render() draws again (pack change). State = K.st.kung. Icons: CSS (gameshell.css [data-gi]).
   K = the room kit of js/spel-ui.js (helpers + live getters K.st / K.A / K.root). spel-ui.js keeps the room shell
   (poll, lobby, top bar, waits, results, the hub); this file only draws the rounds of its game. */
(function () {
  "use strict";
  var K = null, C, L, PEN, TX, burst, buzz, deckKind, deckList, el, game, gi, packChoice, packPicker, pick, shuffle, toHub, topBar;   // the room kit (make sets it once)

  var KR = [
    ["A", "Fanfar", "Alla gör en fanfar, en i taget, varvet runt. Den som skrattar först {k1}.", "fanfar"],
    ["2", "Du", "Välj nån som {k2}.", "point"],
    ["3", "Jag", "Du {k1}. Sorry.", "hand"],
    ["4", "Golvet", "Alla rör golvet! Sist ner {k1}.", "kneel"],
    ["5", "Tummästare", "Du är Tummästare. När du lägger tummen på bordkanten ska alla göra samma. Sist {k1}. Gäller tills nästa femma.", "thumb"],
    ["6", "Himlen", "Alla pekar upp i taket! Sist {k1}.", "up"],
    ["7", "Kategori", "Säg en kategori. Varvet runt säger alla en sak. Den som tvekar eller upprepar {k1}.", "folder"],
    ["8", "Kompis", "Välj en kompis. Varje gång du får ett straff resten av spelet får kompisen samma.", "deal"],
    ["9", "Rim", "Säg ordet nedan. Varvet runt rimmar alla. Den som missar {k1}.", "mic"],
    ["10", "Jag har aldrig", "Läs upp påståendet. Alla som HAR gjort det {k1}.", "monkey"],
    ["J", "Ny regel", "Hitta på en regel som gäller resten av spelet. Den som bryter den {k1}.", "scroll"],
    ["Q", "Frågemästare", "Du är Frågemästare. Den som svarar på en fråga från dig {k1}. Gäller tills nästa dam.", "ask"],
    ["K", "Kungen", "Skriv en utmaning på en lapp och lägg den i kungens hatt (en mugg duger). Den som drar den fjärde kungen gör den roligaste lappen – gänget väljer.", "crown"]
  ];
  var KCAT = ["Ölmärken", "Saker i en lumpenpackning", "Städer i Dalarna", "Dansbandslåtar", "Saker man hittar i en jackficka", "Hockeylag", "Saker på en smörgåstårta",
    "Saker på en midsommarafton", "Kebabsåser", "Bilmärken", "Saker man ångrar på morgonen", "Djur i skogen", "Godis i lösvikt",
    "Saker i en bastu", "Svenska maträtter", "Pinsamma dansmoves", "Saker man säger till en dörrvakt", "Fjällsporter", "Saker som luktar illa"];
  var KRIM = ["Öl", "Krog", "Bastu", "Kung", "Skål", "Natt", "Dans", "Korv", "Kö", "Fest", "Snus", "Gran", "Sjö", "Tält", "Hatt"];
  // suit = [css icon (gameshell.css [data-gi="su-…"]), colour, name for the screen reader (sv, en)]
  var SUIT = [["su-h", "r", "hjärter", "hearts"], ["su-d", "r", "ruter", "diamonds"], ["su-c", "b", "klöver", "clubs"], ["su-s", "b", "spader", "spades"]];
  function kungStart() {
    var deck = [];
    for (var s = 0; s < 4; s++) for (var r = 0; r < 13; r++) deck.push([r, s]);
    K.st.view = "kung";
    K.st.kung = { deck: shuffle(deck), pos: -1, kings: 0, hist: [], extra: {} };
    kungRender();
  }
  function kungDraw(dir) {
    var k = K.st.kung; if (!k) return;
    if (dir < 0) { if (k.pos > 0) { k.pos--; kungRender(); } return; }
    if (k.pos < k.hist.length - 1) { k.pos++; kungRender(); return; }
    if (!k.deck.length || k.kings >= 4) return;
    var c = k.deck.pop(), extra = null;
    if (c[0] === 12) k.kings++;
    var dry = deckKind("kung", packChoice()).dry, wet = { "Ölmärken": 1, "Öl": 1, "Skål": 1 };
    if (c[0] === 6) extra = pick(KCAT.filter(function (x) { return !(dry && wet[x]); }));
    if (c[0] === 8) extra = pick(KRIM.filter(function (x) { return !(dry && wet[x]); }));
    if (c[0] === 9) { var al = deckList("aldrig", { dry: true, hot: false }); extra = al.length ? C().aldrig[pick(al)] : "Jag har aldrig ätit surströmming."; }
    k.hist.push({ c: c, extra: extra, kings: k.kings, seed: Math.floor(Math.random() * 1000) });
    k.pos = k.hist.length - 1;
    buzz(14); kungRender();
  }
  function kungRender() {
    var k = K.st.kung, h = k.hist[k.pos], gm = game("kung");
    K.root.className = "sp sp-room sp-kung" + (h ? " kr-" + h.c[0] : "");
    K.root.style.setProperty("--sp-c", gm.col);
    K.root.innerHTML = "";
    var left = k.deck.length, kings = h ? h.kings : k.kings;
    K.root.appendChild(topBar(gm.ic + " " + gm.name, (52 - left) + "/52 · " + L("kungar", "kings") + " " + kings + "/4", toHub));
    var body = el("div", { class: "sp-body sp-kbody" });
    if (!h) {
      body.appendChild(el("div", { class: "sp-hero" }, [el("div", { class: "sp-big-ic", "data-gi": "crown", "aria-hidden": "true" }), el("h2", { text: gm.name }),
        el("p", { class: "sp-one" }, [el("b", { text: TX.howH + ": " }), gm.one]),
        el("p", { class: "sp-muted", text: L("Ställ en mugg mitt på bordet = kungens hatt. Sitt i en ring. Lägg luren i mitten och dra ett kort i taget, varvet runt.", "Put a mug in the middle = the king's hat. Draw one card each, round the table.") })]));
      packPicker(body);
      body.appendChild(el("ol", { class: "sp-how sp-krules" }, KR.map(function (r) { return el("li", {}, [el("b", {}, [r[0] + " ", gi(r[3]), r[1]]), " – " + PEN(r[2], packChoice())]); })));
    } else {
      var r = KR[h.c[0]], su = SUIT[h.c[1]], last = h.c[0] === 12 && h.kings >= 4;
      body.appendChild(el("button", { type: "button", class: "sp-kcard " + su[1] + (last ? " last" : ""), "aria-label": r[0] + " " + L(su[2], su[3]), onclick: function () { kungDraw(1); } }, [
        el("span", { class: "sp-kc-tl" }, [r[0], gi(su[0])]), el("span", { class: "sp-kc-big" }, [gi(su[0])]), el("span", { class: "sp-kc-br" }, [r[0], gi(su[0])])]));
      body.appendChild((last ? el("h2", { class: "sp-drink", text: K.text.fourthKing() }) : el("h2", { class: "sp-drink" }, [gi(r[3]), r[1]])));
      body.appendChild(el("p", { class: "sp-krule", text: last ? L("Spelet är slut. Länge leve kungen!", "Game over. Long live the king!") : PEN(r[2], packChoice(), h.seed) }));
      if (h.extra && !last) body.appendChild(el("div", { class: "sp-prompt" }, [el("p", { text: h.extra })]));
      if (K.st.reveal !== false && last && !(packChoice() === "skal" || packChoice() === "klunk")) burst("king");   // a1priv T19-09
    }
    K.root.appendChild(body);
    var foot = el("div", { class: "sp-foot" });
    var over = !k.deck.length || k.kings >= 4;
    if (k.pos > 0) foot.appendChild(el("button", { type: "button", class: "sp-sec sp-kprev", text: L("‹ Förra", "‹ Back"), "aria-label": L("Förra kortet", "Previous card"), onclick: function () { kungDraw(-1); } }));
    foot.appendChild(over && k.pos === k.hist.length - 1 ? el("button", { type: "button", class: "sp-main", text: TX.again, onclick: function () { kungStart(); } })
      : el("button", { type: "button", class: "sp-main", text: h ? L("Dra nästa kort", "Next card") : L("Dra första kortet", "Draw the first card"), "data-gi": h ? null : "crown", onclick: function () { kungDraw(1); } }));
    K.root.appendChild(foot);
  }

  var api = { start: kungStart, draw: kungDraw, render: kungRender };
  function make(k) {
    if (!K) { K = k; C = k.C; L = k.L; PEN = k.PEN; TX = k.TX; burst = k.burst; buzz = k.buzz; deckKind = k.deckKind; deckList = k.deckList; el = k.el; game = k.game; gi = k.gi; packChoice = k.packChoice; packPicker = k.packPicker; pick = k.pick; shuffle = k.shuffle; toHub = k.toHub; topBar = k.topBar; }
    return api;
  }
  var reg = PN.spelGames = PN.spelGames || {};
  reg.kung = make;
})();
