/* PintsNow — HOLIDAY CARD (owner 1 Jan 2027: "You can prepare for Chinese New Year ... the Slavic Christmas ... all of these things").
   window.PNHoliday. One card says what the decoration of today is; a tap on the card opens a sheet: a picture, three lines, and the
   greetings with the right letters, ready to send. Which card is on = js/seasoncal.js (`card`). Every decoration on the map answers a tap
   with the same card (js/mapobj.js is the one tap router: bars and people always come first).
   - By itself: at most ONE card a day (a day ends at 05:00), through PN.popq as a tip: only on an idle map, never in the first 10 s. It
     asks as soon as the app starts: a session has room for one tip, and "Dagens order" (js/delight.js, 3 s later) took it. It waits
     10 minutes: news of friends come first, and after one of them the next pop-up may come 2 minutes later.
   - Respect: only greetings and facts with a source (ops repo R3-seasons.md, checked 1 Jan 2027). No flags, no crosses, no joke about a
     faith, no drink in a text. 7 January is "Orthodox Christmas", never the Christmas of one country.
   - Everything happens on the phone: no network but our own picture files, nothing is stored but "the card of this day was shown". */
(function () {
  "use strict";
  var W = window, D = document, A = null, KEY = "pn.hol";
  function en() { return !!(W.I18N && W.I18N.lang === "en"); }
  function L(s, e) { return en() ? e : s; }   // a new language loads the page again, so the table below is read once
  function S() { return W.PNSeason; }
  function phone() { var s = S(); return s && s.phone ? s.phone() : { cc: "se", langs: ["sv"] }; }
  function hant() { return /^(tw|hk|mo)$/.test(phone().cc); }   // traditional signs there, simplified signs in China, Singapore and Malaysia

  /* ---------- the texts. hi = greetings [language, its name, the text, the same in traditional signs, how it sounds]. The sound is written for the eye of a
     Swede (or an English reader): letters that one cannot read are no help ("Säg det så här" showed Chinese and Arabic: review 2 Jan 2027, season-c) ---------- */
  var JUL7 = [["ru", L("ryska", "Russian"), "С Рождеством!", "", L("s razjdestvóm", "s razh-dest-VOM")], ["sr", L("serbiska", "Serbian"), "Срећан Божић!", "", L("srétjan bózjitj", "SRE-chan BO-zhich")], ["mk", L("makedonska", "Macedonian"), "Среќен Божиќ!", "", L("srékjen bózjikj", "SRE-kyen BO-zhik")],
    ["ka", L("georgiska", "Georgian"), "გილოცავთ შობას!", "", L("gilótsavt sjóbas", "gi-LO-tsavt SHO-bas")], ["be", L("belarusiska", "Belarusian"), "З Калядамі!", "", L("s kaljádami", "s ka-LYA-da-mi")], ["am", L("amhariska", "Amharic"), "መልካም ገና!", "", L("melkam génna", "mel-kam GEN-na")], ["ar", L("arabiska", "Arabic"), "عيد ميلاد مجيد", "", L("id milád madjíd", "eed mee-LAD ma-JEED")]];
  var MOON = [["zh", L("kinesiska", "Chinese"), "新年快乐！", "新年快樂！", L("tjin njän kwaj lö", "shin nyen kwai luh")], ["vi-vn", L("vietnamesiska", "Vietnamese"), "Chúc mừng năm mới!", "", L("tjok mung nam möj", "chook moong nam moy")], ["ko", L("koreanska", "Korean"), "새해 복 많이 받으세요!", "", L("sähä bok mani badösejo", "seh-heh bok mah-nee ba-deu-seh-yo")], ["mn", L("mongoliska", "Mongolian"), "Сар шинэдээ сайхан шинэлээрэй!", "", L("sar sjinedé sajchan sjinelérej", "sar shin-e-dé sai-khan shin-e-LE-rei")]];
  function OWN(text) { return [L("sv", "en"), L("på svenska", "in English"), text]; }   // a day of our own: one greeting, in the language of the app
  var X = {
    star: { mark: "paperstar", pic: ["zirka"], sign: "star", head: L("Trettondagsafton", "Twelfth Night"), text: L("God trettondagsafton! Röd dag i morgon.", "Happy Twelfth Night! Tomorrow is a public holiday in Sweden."),
      li: [L("Stjärnan hör till stjärngossarna. Förr gick de från hus till hus och sjöng, från annandag jul till trettondagen.", "The star singers went from house to house and sang, from 26 December to Epiphany."),
        L("Den var gjord av papper på en träram, med ett ljus inuti, och snurrade hela tiden.", "The star was paper on a wooden frame. It had a light inside and it turned all the time."),
        L("Samma tradition finns i Finland, Tyskland, Österrike, Kroatien, Ukraina och fler länder.", "The same star walks in Finland, Germany, Austria, Croatia, Ukraine and more countries.")],
      hi: [OWN(L("Trevlig trettondagshelg!", "Have a nice Epiphany!"))] },
    trettondag: { mark: "paperstar", pic: ["zirka"], sign: "star", head: L("Trettondag jul", "Epiphany"), text: L("Röd dag, så kolla öppettiderna. Ikväll börjar den ortodoxa julen.", "A public holiday: check opening hours. Tonight Orthodox Christmas begins."),
      li: [L("Trettondag jul är den 6 januari. Många affärer har kortare tider och Systembolaget har stängt.", "Epiphany is on 6 January. Many shops close early and Systembolaget is closed."),
        L("Ikväll är det julafton för många ortodoxa. De följer den gamla kalendern, som ligger 13 dagar efter.", "Tonight is Christmas Eve for many Orthodox people. They follow the old calendar, which is 13 days behind.")], hi: [OWN(L("Trevlig trettondag!", "Have a nice Epiphany!"))] },
    orthoeve: { mark: "paperstar", pic: ["zirka", "candles"], sign: "orthojul", head: L("Ortodox julafton", "Orthodox Christmas Eve"), text: L("Första stjärnan är tänd. Nu börjar den ortodoxa julen.", "The first star is out. Orthodox Christmas begins."),
      li: [L("Många ortodoxa kyrkor följer den gamla kalendern. Den ligger 13 dagar efter. Därför är det jul den 7 januari.", "Many Orthodox churches use the old calendar. It is 13 days behind. So Christmas is on 7 January."),
        L("På julafton fastar många tills den första stjärnan syns. Sedan äter de kutja: kokt vete med honung.", "On the eve many people fast until the first star is seen. Then they eat kutia: boiled wheat with honey."),
        L("I Serbien bakar man in ett mynt i julbrödet.", "In Serbia a coin is baked into the Christmas bread.")], hi: JUL7 },
    orthojul: { mark: "paperstar", pic: ["zirka", "candles"], sign: "orthojul", head: L("Ortodox jul", "Orthodox Christmas"), text: L("I dag är det ortodox jul. God jul till alla som firar!", "Today is Orthodox Christmas. Merry Christmas to everyone who celebrates!"),
      li: [L("Omkring 250 miljoner människor firar jul den 7 januari.", "About 250 million people celebrate Christmas on 7 January."),
        L("Kyrkorna följer den gamla kalendern. Den ligger 13 dagar efter vår.", "The churches follow the old calendar. It is 13 days behind ours."),
        L("Sångare går från hus till hus med en stjärna och får mat som tack.", "Singers go from house to house with a star and get food as thanks.")], hi: JUL7 },
    knut: { mark: "horns", pic: ["bock", "gran"], sign: "knut", head: L("Tjugondag Knut", "Knut's Day"), text: L("Ikväll åker granen ut. Tryck på den på kartan!", "Tonight the tree goes out. Tap it on the map!"),
      li: [L("Tjugondag Knut dansas julen ut. Granen plundras och åker ut.", "Knut's Day is the last day of Christmas. The tree is stripped and goes out."),
        L("På 1900-talet hände det att folk kastade ut granen genom fönstret.", "In the 1900s some people threw the tree out of the window."),
        L("I Gimo går folk med masker och vagnar. I Finland gick nuuttipukki, en man med horn och päls.", "In Gimo people walk with masks and carts. In Finland there was nuuttipukki, a man with horns and fur.")],
      hi: [OWN(L("Tack för den här gången, granen!", "Thanks for everything, tree!"))] },
    oldny: { mark: "paperstar", pic: ["zirka"], sign: "oldny", head: L("Gamla nyåret", "Old New Year"), text: L("Gott nytt år igen! Nu firas det gamla nyåret.", "Happy New Year, again! Now it is the Old New Year."),
      li: [L("I den gamla kalendern börjar året den 14 januari.", "In the old calendar the year begins on 14 January."),
        L("Därför säger man gott nytt år en gång till.", "That is why people say happy new year once more."),
        L("Ungefär var tredje ryss säger att de firar det varje år.", "In Russia about one in three say that they celebrate it every year.")],
      hi: [["ru", L("ryska", "Russian"), "Со старым Новым годом!", "", L("sa stárym nóvym gódam", "sa STA-rym NO-vym GO-dam")], ["sr", L("serbiska", "Serbian"), "Срећна Српска Нова година!", "", L("srétjna srpska nóva gódina", "SRECH-na srpska NO-va GO-di-na")]] },
    lunar: { mark: "redlantern", env: 1, sign: "lunar", head: L("Kinesiskt nyår", "Lunar New Year"), text: L("Gott nytt år! Nu börjar getens år.", "Happy New Year! The Year of the Goat begins."),
      li: [L("Nyåret börjar vid nymåne: i år lördag 6 februari. Det firas i Kina, Vietnam, Singapore och många fler länder. Korea och Mongoliet firar söndag 7 februari.", "It begins at the new moon: this year on Saturday 6 February. People celebrate it in China, Vietnam, Singapore and many more countries. Korea and Mongolia celebrate on Sunday 7 February."),
        L("2027 är getens år. Det kinesiska ordet yáng betyder både get, får och bagge.", "2027 is the year of the goat. The Chinese word yáng means goat, sheep and ram."),
        L("Man ger det röda kuvertet med två händer.", "You give the red envelope with two hands.")], hi: MOON },
    lanternfest: { mark: "redlantern", env: 1, sign: "lanterns", head: L("Lyktfesten", "Lantern Festival"), text: L("Ikväll är det lyktfest: den femtonde och sista dagen av nyårsfirandet.", "Tonight is the Lantern Festival: day fifteen, the last of the Lunar New Year."),
      li: [L("Lyktorna hänger över gatan en sista kväll.", "The lanterns hang over the street for one last night."), L("Det är en gammal sed att gissa gåtor som står på lyktorna.", "It is an old custom to guess riddles that are written on the lanterns.")], hi: MOON },
    lanterns: { mark: "redlantern", env: 1, sign: "lanterns", head: L("Röda lyktor", "Red lanterns"), text: L("Lyktorna hänger över gatan i tre kvällar. På lyktfesten den 20 februari kommer de tillbaka.", "The lanterns hang over the street for three nights. They come back for the Lantern Festival on 20 February."),
      li: [L("Nyårsfirandet varar i femton dagar och slutar med lyktfesten.", "The Lunar New Year lasts fifteen days and ends with the Lantern Festival."), L("2027 är getens år.", "2027 is the year of the goat.")], hi: MOON },
    renri: { mark: "star", pic: ["goat"], head: L("Allas födelsedag", "Everyone's birthday"), text: L("I dag fyller alla år. Grattis!", "Today is everyone's birthday. Congratulations!"),
      li: [L("Den sjunde dagen av nyåret heter renri: människornas dag.", "Day seven of the Lunar New Year is called renri: the day of people."), L("Då fyller alla år på samma gång.", "Then everybody has a birthday at the same time.")], hi: [OWN(L("Grattis på allas födelsedag!", "Happy birthday to all of us!"))] },
    sami: { mark: "", head: L("Samernas nationaldag", "Sámi National Day"), text: L("Lihkku sámi álbmotbeivviin! Grattis på samernas nationaldag.", "Lihkku sámi álbmotbeivviin! Happy Sámi National Day."),
      li: [L("Samerna är ett urfolk. De bor i Sverige, Norge, Finland och Ryssland.", "The Sámi are an indigenous people. They live in Sweden, Norway, Finland and Russia."), L("Den 6 februari är deras gemensamma nationaldag.", "6 February is the national day that they share.")], hi: [["se", L("nordsamiska", "Northern Sámi"), "Lihkku sámi álbmotbeivviin!", "", L("líhkko sámi álbmåt-bejvin", "LIH-koo SA-mi ALB-mot-bay-veen")]] },
    semla: { mark: "semla", pic: ["semla"], sign: "semla", head: L("Fettisdagen", "Fat Tuesday"), text: L("Glad fettisdag! Har du ätit semla än?", "Happy Fat Tuesday! Have you had your bun yet?"),
      li: [L("Fettisdagen är 47 dagar före påsk: den sista dagen före fastan.", "Fat Tuesday is 47 days before Easter: the last day before Lent."), L("Mandelmassa eller vaniljkräm? Ta det med kompisarna.", "The semla is a cream bun. Almond paste or custard? Ask your friends.")], hi: [OWN(L("Glad fettisdag! Ska vi ta en semla?", "Happy Fat Tuesday! Shall we have a semla?"))] },
    heart: { mark: "heart", pic: ["heart"], sign: "heart", head: L("Alla hjärtans dag", "Valentine's Day"), text: L("Glad alla hjärtans dag! Säg hej till en vän.", "Happy Valentine's Day! Say hi to a friend."),
      li: [L("I Finland heter dagen ystävänpäivä: vännernas dag.", "In Finland the day is called ystävänpäivä: the day of friends."), L("Ett kort hej räcker långt.", "A short hello goes a long way.")], hi: [OWN(L("Glad alla hjärtans dag! Fint att du finns.", "Happy Valentine's Day! Glad you exist."))] }
  };
  // Korea and Mongolia: the same day of the moon, never with the name of an other country
  X.seollal = Object.assign({}, X.lunar, { head: L("Månnyår", "Lunar New Year"), text: L("Gott nytt år! Getens år är här.", "Happy New Year! The Year of the Goat is here.") });
  // the star stands on the lake until 16:00 on 6 January: then "tomorrow is a red day" is not true any more. This is the line for a phone in a country where the day is no holiday
  X.epiphany = Object.assign({}, X.trettondag, { text: L("I dag är det trettondag jul. Ikväll börjar den ortodoxa julen.", "Today is Epiphany. Tonight Orthodox Christmas begins."),
    li: [L("Trettondag jul är den 6 januari. I Sverige och Finland är det röd dag.", "Epiphany is on 6 January. It is a public holiday in Sweden and Finland."), X.trettondag.li[1]] });
  // the small pieces of js/seasonmap.js: one line, no sheet
  var PIECE = { tree: [L("Stadens gran", "The town tree"), L("Granen står på gatan till tjugondag Knut, den 13 januari.", "The tree stands on the street until 13 January."), L("Granen står på gatan till och med den 6 januari.", "The tree stands on the street until the end of 6 January.")], advent: ["Advent", L("Ett ljus tänds varje söndag fram till jul.", "One candle is lit every Sunday until Christmas.")],
    lucia: ["Lucia", L("Ljuset är på väg tillbaka.", "The light is on its way back.")], pole: [L("Midsommarstången", "The Midsummer pole"), L("Ta någon i handen och dansa ett varv.", "Take somebody's hand and dance one round.")],
    fire: [L("Valborgsbrasan", "The Valborg fire"), L("Elden brinner. Håll avstånd!", "The fire burns. Keep your distance!")], treedown: [L("Ut med granen!", "Out with the tree!"), L("Julen är slut. Tack för den här gången.", "Christmas is over. Thanks for everything.")] };
  // the wish in the red envelope: one for each day, the same for everybody that day: [simplified, traditional, how to say it, what it means]
  var WISH = [["新年快乐", "新年快樂", "xīnnián kuàilè", L("Gott nytt år", "Happy new year")], ["万事如意", "萬事如意", "wànshì rúyì", L("Må allt gå som du vill", "May everything go your way")], ["心想事成", "心想事成", "xīnxiǎng shìchéng", L("Må dina önskningar slå in", "May your wishes come true")],
    ["身体健康", "身體健康", "shēntǐ jiànkāng", L("God hälsa", "Good health")], ["大吉大利", "大吉大利", "dàjí dàlì", L("Stor lycka", "Great luck")], ["三羊开泰", "三羊開泰", "sānyáng kāitài", L("Tre getter kommer med goda tider", "Three goats bring good times")],
    ["年年有余", "年年有餘", "niánnián yǒuyú", L("Mer än nog varje år", "More than enough every year")], ["恭喜发财", "恭喜發財", "gōngxǐ fācái", L("Lycka och välstånd", "Luck and prosperity")]];
  function wish() { var C = W.PNCal, p = S().now().p, n = C.num(p.y, p.mo, p.d) - C.day("L-1", p.y); return WISH[((n % WISH.length) + WISH.length) % WISH.length || 0]; }
  function hiText(g) { return g[3] && hant() ? g[3] : g[2]; }
  // the greeting in the phone's own language, if we have a checked one
  function own(id) { var x = X[id === "seollal" ? "lunar" : id], l = phone().langs, out = ""; if (!x) return ""; l.some(function (k) { x.hi.some(function (g) { if (g[0].split("-")[0] === k && k !== "sv" && k !== "en") out = hiText(g); return !!out; }); return !!out; }); return out; }

  /* ---------- the card ---------- */
  function art(name, s) { var p = W.PNArt && W.PNArt.get(name, s, {}); if (!p) return null; var c = D.createElement("canvas"); c.width = p.c.width; c.height = p.c.height; c.style.width = c.style.height = s + "px"; c.setAttribute("aria-hidden", "true"); c.getContext("2d").drawImage(p.c, 0, 0); return c; }
  function card(head, text, mark, onTap) {
    if (!W.DELIGHT || !W.DELIGHT.caption) { if (A) A.toast(text, { ms: 6000 }); return null; }
    var c = mark && art(mark, 40); if (c) D.documentElement.style.setProperty("--hol-mark", "url(" + c.toDataURL() + ")");   // a style, not a child: js/delight.js writes the card again when a care card came between
    W.DELIGHT.caption({ head: head, text: text, cls: "dl-cap-hol" + (c ? " hol-m" : ""), now: true, calm: 1, ms: 8000, onTap: onTap || null });
    return D.getElementById("dl-cap");
  }
  function show(id, mine) { var x = X[id]; return x ? card((mine && own(id)) || x.head, x.text, x.mark, function () { sheet(id); }) : null; }
  // a tap on a decoration: the sign of today, or a small piece. One text
  function tap(id) {
    var d = todayId(), p = S().now().p, t = { star: d === "trettondag" ? d : p.mo === 1 && p.d === 6 && p.h >= 5 ? "epiphany" : "star", orthojul: /^(orthoeve|trettondag)$/.test(d) ? "orthoeve" : "orthojul" }[id] || id; return show(t, false);
  }
  // the tree: 13 January is a Nordic date (js/seasoncal.js, rows "tree lights"). In the other countries it goes away with the lights after 6 January
  function knut() { try { return W.PNCal.here("se.fi.no", S().now().env || phone(), W.PNMapObj && W.PNMapObj._view()); } catch (e) { return true; } }
  function piece(k, at) { var q = PIECE[k]; if (!q) return false; if (k === "treedown") throwOut(at); card(q[0], k === "tree" && !knut() ? q[2] : q[1], { tree: "twinkle", treedown: "horns", fire: "", pole: "" }[k]); return true; }
  function todayId() { var c = S().now().cards; return c && c.length ? c[0].id : ""; }
  function dayKey() { var p = S()._parts(S().clock() - 5 * 36e5); return p.y + "-" + p.mo + "-" + p.d; }
  function seen() { try { return W.localStorage.getItem(KEY) === dayKey(); } catch (e) { return true; } }
  function offer() {
    var s = S(), c = s && !s.off() && s.now().cards, P = W.PN && W.PN.popq; if (!c || !c.length || !P || seen() || !X[c[0].id] || P.waiting("hol")) return;
    P.offer({ key: "hol", prio: "tip", wait: 600000, ms: 8000, what: c[0].id, show: function () { var q = S().now().cards; if (!q.length || seen()) return false; try { W.localStorage.setItem(KEY, dayKey()); } catch (e) {} return show(q[0].id, q[0].mine); } });
  }

  /* ---------- the sheet ---------- */
  function add(box, tag, cls, text) { var e = D.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; box.appendChild(e); return e; }
  function send(text) { try { if (W.navigator.share) { W.navigator.share({ text: text }).catch(function () {}); return; } } catch (e) {} if (A && A.copyText) A.copyText(text); }
  // the same object as on the map, drawn from its data: each prism = its wall a few times, then its lid. x right, y up, h = height
  function prisms(g, parts, cx, cy, k) {
    var H = 0.55;
    function ring(p, z) { g.beginPath(); p.r.forEach(function (r) { r.forEach(function (q, i) { g[i ? "lineTo" : "moveTo"](cx + q[0] * k, cy - (q[1] * 0.92 + z * H) * k); }); g.closePath(); }); }
    parts.slice().sort(function (a, b) { return a.b - b.b || a.h - b.h; }).forEach(function (p) {
      var n = Math.max(1, Math.round((p.h - p.b) * H * k / 1.5)), i; g.fillStyle = p.c; for (i = 0; i < n; i++) { ring(p, p.b + (p.h - p.b) * i / n); g.fill("evenodd"); } g.fillStyle = "rgba(0,0,0,.34)"; ring(p, p.b); g.fill("evenodd"); if (n > 1) { ring(p, p.b + (p.h - p.b) * (n - 1) / n); g.fill("evenodd"); } g.fillStyle = p.c; ring(p, p.h); g.fill("evenodd"); });
  }
  function picture(box, names) {
    var cv = add(box, "canvas", "hol-pic"); cv.setAttribute("aria-hidden", "true"); if (!W.PNMapObj || !W.Promise) return;
    W.Promise.all(names.map(function (n) { return W.PNMapObj.data(n); })).then(function (d) {
      if (!cv.isConnected) return; var w = cv.clientWidth || 340, h = cv.clientHeight || 190, r = Math.min(2, W.devicePixelRatio || 1), g, i, k = Math.min(h / 142, w / (names.length * 136 + 8)); cv.width = Math.round(w * r); cv.height = Math.round(h * r); g = cv.getContext("2d"); g.scale(r, r);
      for (i = 0; i < 46; i++) { var a = (i * 0.618) % 1, b = (i * 0.381) % 1; g.fillStyle = "rgba(255,255,255," + (0.15 + 0.4 * ((i * 7) % 10) / 10).toFixed(2) + ")"; g.beginPath(); g.arc(a * w, b * h, i % 5 ? 0.9 : 1.6, 0, 7); g.fill(); }   // snow in the night
      d.forEach(function (p, j) { prisms(g, p, w / 2 + (j - (names.length - 1) / 2) * 136 * k, h / 2 + 2, k); });
    }).catch(function () {});
  }
  // the red envelope: a tap opens it and the wish of the day comes up. No money, no points, no chance: everybody gets the same wish
  function envelope(box) {
    var q = wish(), b = add(box, "button", "hol-env"), c = add(b, "span", "hol-env-card"); b.type = "button"; b.setAttribute("aria-label", L("Öppna det röda kuvertet", "Open the red envelope"));
    var z = add(c, "b", "", hant() ? q[1] : q[0]); z.lang = hant() ? "zh-Hant" : "zh-Hans"; add(c, "i", "", q[2]); add(c, "span", "", q[3]); add(b, "span", "hol-env-body"); var coin = add(b, "span", "hol-env-coin"), g = art("redlantern", 44); if (g) coin.appendChild(g); add(b, "span", "hol-env-flap"); var t = add(b, "span", "hol-env-hint", L("Tryck på kuvertet", "Tap the envelope"));
    b.addEventListener("click", function () { if (!b.classList.contains("on")) { b.classList.add("on"); t.textContent = L("Tryck igen för att skicka önskan", "Tap again to send the wish"); b.setAttribute("aria-label", z.textContent + ". " + q[3] + ". " + t.textContent); } else send(z.textContent + " " + q[3]); });
  }
  // the phone's own languages first, then by the name of the language: no country comes before an other
  function order(hi) { var me = phone().langs; function mine(g) { return me.indexOf(g[0].split("-")[0]) >= 0 ? 1 : 0; } return hi.slice().sort(function (a, b) { return mine(b) - mine(a) || a[1].localeCompare(b[1], en() ? "en" : "sv"); }); }
  function sheet(id) {
    var x = X[id]; if (!x || !A || !A.openSheet) return;
    A.openSheet(x.head, function (body) {
      var box = add(body, "div", "hol"); if (x.env) envelope(box); else if (x.pic) picture(box, x.pic);
      x.li.forEach(function (t) { add(box, "p", "hol-li", t); });
      add(box, "p", "hol-h", x.hi.length > 1 ? L("Säg hej till en vän. Tryck på en hälsning.", "Say hi to a friend. Tap a greeting.") : L("Säg hej till en vän. Tryck för att skicka.", "Say hi to a friend. Tap to send."));
      var ul = add(box, "ul", "ds-list hol-hi"), L0 = order(x.hi);
      L0.forEach(function (g) { var b = add(add(ul, "li"), "button", "ds-row"), m = add(b, "span", "hol-hi-t"), t = add(m, "b", "", hiText(g)); b.type = "button"; t.lang = g[0] === "zh" ? (hant() ? "zh-Hant" : "zh-Hans") : g[0]; if (g[0] === "ar") t.dir = "rtl"; add(m, "span", "", g[1].charAt(0).toUpperCase() + g[1].slice(1) + (g[4] ? L(". Låter så här: ", ". Sounds like: ") + g[4] : "")); if (W.PNI) { var i = add(b, "span", "hol-hi-i"); i.innerHTML = W.PNI.svg("share"); } b.addEventListener("click", function () { send(hiText(g)); }); });
      var at = x.sign && W.PNMapObj && W.PNMapObj.where(x.sign); if (at && A.btn) box.appendChild(A.btn(L("Visa på kartan", "Show on the map"), "btn-amber hol-go", function () { A.closeSheet(); A.map.setView([at[1], at[0]], x.sign === "lanterns" ? 17 : 15.4); }));
    });
  }

  /* ---------- Knut: the tree flies out of the picture (1.1 s, one and a half turns, needles fall) and is gone for this year ---------- */
  function throwOut(at) {
    var K = W.PNSky, im, c; try { W.localStorage.setItem("pn.knut", String(S().now().p.y)); } catch (e) {} if (W.PNSeasonMap && W.PNSeasonMap.rebuild) W.PNSeasonMap.rebuild("treedown");
    if (!K || !at || S().reduced() || !(im = W.PNArt && W.PNArt.map("treedown", 140, 74, {}))) return;
    c = D.createElement("canvas"); c.width = im.data.width; c.height = im.data.height; c.getContext("2d").putImageData(im.data, 0, 0); var s = at.s || 0.8, N = []; for (var i = 0; i < 14; i++) N.push([(i * 0.37) % 1 - 0.5, 0.2 + (i * 0.21) % 0.8, i * 1.3]);
    K.add({ id: "treeout", dur: 1.5, fin: 0.01, fout: 0.25, still: 0, draw: function (t, a) {
      var g = K.ctx().g, u = Math.min(1, t / 1.1), x = at.x + 300 * u, y = at.y - 30 * s - 760 * u + 420 * u * u;
      g.strokeStyle = "rgba(47,143,68," + a.toFixed(2) + ")"; g.lineWidth = 1.8; N.forEach(function (n) { var q = Math.max(0, t - n[1] * 0.5), X0 = at.x + 300 * n[1] * 0.5 + n[0] * 70, Y0 = at.y - 30 - 330 * n[1] * 0.5 + 260 * q * q; if (!q) return; g.beginPath(); g.moveTo(X0 - 4 * Math.cos(n[2] + q * 6), Y0 - 4 * Math.sin(n[2] + q * 6)); g.lineTo(X0 + 4 * Math.cos(n[2] + q * 6), Y0 + 4 * Math.sin(n[2] + q * 6)); g.stroke(); });
      if (u < 1) { g.save(); g.globalAlpha = 1; g.translate(x, y); g.rotate(u * Math.PI * 3); g.drawImage(c, -70 * s, -37 * s, 140 * s, 74 * s); g.restore(); }
    } });
  }

  W.PNHoliday = { init: function (api) { A = api; if (!S()) return; S().on(offer); offer(); W.setTimeout(offer, 4000); D.addEventListener("visibilitychange", function () { if (!D.hidden) W.setTimeout(offer, 1500); }); },
    show: show, tap: tap, piece: piece, sheet: sheet, own: own, _x: X, _order: order, _piece: PIECE, _wish: wish, _offer: offer, _seen: seen };
  if (W.PN && W.PN.mod) W.PN.mod("PNHoliday");
})();
