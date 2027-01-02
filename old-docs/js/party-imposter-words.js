/* PintsNow — Imposter content (PN.impWords; lazy, js/party-imposter.js loads it). Lane bimp, I-164 Wave B (ops
   plan/games/t2: T06-03 hints, T06-06 no real people, T06-07 repeats, T06-08 clean list, T17 §4.5 Krogspionen).
   Rules for this file (tests/unit/content-safety.test.mjs + tests/unit/imposter-words.test.mjs check them):
   - A word row is "Ord|ledtråd". A good word has 3 natural one-word clues. The hint goes to the imposter only when the host
     turns hints on (default off). The hint is a broad property, never a near-word, and never holds the word.
   - No real named people, no brands, nothing about minors, no drink words (a drink word would need a store-build tag).
   - No word twice in the whole file. Do not reorder or shrink a list: the host phone keeps "used" rows by text per group.
   - Krogspionen: "Plats|Roll;Roll;…" (3-6 roles). d: 1 = a place about drinking: never in a store build (OLNU_STORE).
   - No emoji here (quality gate): the category icon is a CSS name (gameshell.css [data-gi]). */
(function () {
  "use strict";
  var W = {
    cats: [
      { id: "mat", gi: "star", sv: "Mat", en: "Food", words: [
        "Pizza|rund", "Tacos|krispig", "Sushi|rå", "Pannkaka|platt", "Köttbullar|små", "Lasagne|ugn", "Kebab|sen kväll", "Gröt|morgon",
        "Ärtsoppa|torsdag", "Korv|grill", "Hamburgare|bröd", "Pommes|salt", "Räkmacka|hav", "Sill|midsommar", "Kanelbulle|fika", "Glass|kall",
        "Popcorn|film", "Chips|påse", "Våffla|rutor", "Spaghetti|lång", "Omelett|ägg", "Fiskpinnar|frys", "Raggmunk|stekpanna", "Pyttipanna|rester",
        "Kladdkaka|brun", "Semla|februari", "Smörgåstårta|kalas", "Lussekatt|december", "Grillspett|sommar", "Nachos|ost", "Ostkaka|dessert",
        "Surströmming|lukt", "Blodpudding|svart", "Falafel|bönor", "Wok|het", "Tomatsoppa|röd"] },
      { id: "djur", gi: "monkey", sv: "Djur", en: "Animals", words: [
        "Älg|skog", "Igelkott|taggar", "Pingvin|is", "Giraff|hals", "Krokodil|tänder", "Elefant|stor", "Bäver|damm", "Uggla|natt",
        "Haj|fena", "Kamel|öken", "Fladdermus|grotta", "Ekorre|nötter", "Sköldpadda|långsam", "Bläckfisk|armar", "Papegoja|pratar", "Zebra|ränder",
        "Lodjur|tofsar", "Säl|klippa", "Snigel|slem", "Myra|stack", "Groda|hoppar", "Kanin|öron", "Räv|listig", "Björn|ide",
        "Varg|ylar", "Delfin|smart", "Kungsörn|klor", "Get|klättrar", "Mås|hamn", "Ren|norr", "Orm|ringlar", "Lejon|savann",
        "Flamingo|rosa", "Hummer|klo", "Spindel|nät", "Gris|rosa nos"] },
      { id: "hem", gi: "door", sv: "Saker hemma", en: "Things at home", words: [
        "Dammsugare|ljud", "Brödrost|morgon", "Kylskåp|kallt", "Soffa|mjuk", "Tandborste|kväll", "Diskmaskin|kök", "Strykjärn|varmt", "Paraply|regn",
        "Nyckelknippa|ficka", "Väckarklocka|tidig", "Fjärrkontroll|soffa", "Gardin|fönster", "Badkar|vatten", "Duschdraperi|plast", "Torktumlare|varm", "Ljusstake|bord",
        "Kudde|säng", "Spegel|vägg", "Mikrovågsugn|snabb", "Hårtork|blåser", "Elvisp|kaka", "Stekpanna|het", "Dörrmatta|hall", "Tvättkorg|kläder",
        "Brandvarnare|tak", "Golvlampa|hörn", "Skohorn|hall", "Kaffebryggare|morgon", "Grytlapp|varm", "Klädnypa|lina", "Skärbräda|kniv", "Pall|liten",
        "Byrå|lådor", "Kökshandduk|torr", "Termometer|grader", "Glödlampa|ljus"] },
      { id: "yrke", gi: "people", sv: "Yrken", en: "Jobs", words: [
        "Brandman|stege", "Tandläkare|borr", "Pilot|moln", "Polis|bil", "Bagare|tidig", "Frisör|sax", "Elektriker|kabel", "Rörmokare|läcka",
        "Sjuksköterska|natt", "Snickare|trä", "Präst|söndag", "Kock|kniv", "Domare|regler", "Bonde|traktor", "Astronaut|rymd", "Fotograf|blixt",
        "Veterinär|djur", "Brevbärare|cykel", "Lärare|tavla", "Programmerare|skärm", "Mäklare|visning", "Journalist|nyheter", "Taxichaufför|natt", "Fiskare|båt",
        "Sotare|tak", "Trädgårdsmästare|jord", "Skådespelare|scen", "Advokat|rätten", "Murare|tegel", "Lokförare|räls", "Arkeolog|grävning", "Clown|näsa",
        "Kassör|pip", "Optiker|glas", "Tatuerare|nål", "Väktare|natt"] },
      { id: "sport", gi: "ball", sv: "Sport", en: "Sports", words: [
        "Fotboll|mål", "Ishockey|klubba", "Tennis|nät", "Golf|hål", "Bandy|is", "Skidskytte|gevär", "Simning|bassäng", "Boxning|ring",
        "Curling|sopa", "Handboll|hoppa", "Friidrott|bana", "Längdskidor|spår", "Slalom|portar", "Bowling|klot", "Dart|tavla", "Padel|glas",
        "Klättring|vägg", "Ridning|häst", "Segling|vind", "Kanot|paddel", "Surfing|våg", "Skateboard|ramp", "Orientering|karta", "Fäktning|värja",
        "Brottning|matta", "Volleyboll|sand", "Basket|korg", "Innebandy|hall", "Konståkning|snurr", "Maraton|långt", "Bågskytte|pil", "Bordtennis|racket",
        "Cykling|hjälm", "Rodd|åror", "Tyngdlyftning|tung", "Minigolf|bana"] },
      { id: "plats", gi: "flag", sv: "Platser", en: "Places", words: [
        "Sjukhus|vit", "Flygplats|resa", "Kyrka|klockor", "Bibliotek|tyst", "Badhus|klor", "Fängelse|galler", "Zoo|djur", "Tivoli|åktur",
        "Campingplats|tält", "Fyr|kust", "Gruva|mörk", "Slott|torn", "Bensinmack|väg", "Tågstation|perrong", "Begravningsplats|stilla", "Museum|gammalt",
        "Skidbacke|lift", "Strand|sand", "Torg|marknad", "Frisersalong|stol", "Tandläkarmottagning|väntrum", "Brandstation|röd", "Rymdstation|svävar", "Ubåt|djup",
        "Nöjesfält|lotter", "Bastu|het", "Kolonilott|odla", "Gym|svett", "Rondell|runt", "Parkeringshus|våningar", "Simhall|hopptorn", "Bondgård|lantlig",
        "Ödehus|tomt", "Konsertlokal|scen", "Tunnelbana|under", "Hamn|båtar"] },
      { id: "land", gi: "flag", sv: "Länder", en: "Countries", words: [
        "Norge|fjäll", "Finland|sjöar", "Danmark|platt", "Island|vulkan", "Italien|stövel", "Spanien|sol", "Frankrike|torn", "Tyskland|granne",
        "Grekland|öar", "Japan|ö", "Kina|mur", "Indien|kryddor", "Brasilien|karneval", "Mexiko|hatt", "Kanada|lönn", "Australien|långt bort",
        "Egypten|pyramid", "Thailand|strand", "Turkiet|bro", "Polen|söder", "Irland|grönt", "Skottland|kilt", "Nederländerna|cykel", "Schweiz|berg",
        "Ryssland|stort", "Kenya|safari", "Peru|berg", "Argentina|tango", "Vietnam|nudlar", "Marocko|marknad", "Portugal|kust", "Kroatien|semester",
        "Estland|färja", "Nya Zeeland|får", "Sydkorea|teknik", "Chile|lång"] },
      { id: "stad", gi: "flag", sv: "Svenska städer", en: "Swedish towns", words: [
        "Stockholm|huvudstad", "Göteborg|västkust", "Malmö|bro", "Kiruna|gruva", "Visby|mur", "Uppsala|domkyrka", "Luleå|norr", "Lund|studenter",
        "Umeå|björk", "Jönköping|sjö", "Västerås|mälaren", "Örebro|slott", "Karlstad|sol", "Sundsvall|kust", "Östersund|fjällen", "Kalmar|sund",
        "Halmstad|strand", "Helsingborg|färja", "Ystad|deckare", "Falun|gruva", "Mora|lopp", "Ludvika|bergslagen", "Borlänge|dalälven", "Gävle|bock",
        "Norrköping|ström", "Linköping|flyg", "Eskilstuna|verkstad", "Växjö|glas", "Karlskrona|marin", "Trollhättan|fall", "Strömstad|räkor", "Åre|backar",
        "Sälen|fjäll", "Skellefteå|guld", "Haparanda|gräns", "Söderhamn|kust"] },
      { id: "natur", gi: "night", sv: "Natur & väder", en: "Nature & weather", words: [
        "Åska|blixt", "Regnbåge|färger", "Snöstorm|vit", "Dimma|grå", "Vulkan|het", "Glaciär|kall", "Vattenfall|forsar", "Grotta|mörk",
        "Myr|blöt", "Norrsken|grönt", "Hagel|kulor", "Tsunami|våg", "Jordbävning|skakar", "Öken|torr", "Djungel|grön", "Kantarell|gul",
        "Blåbär|skog", "Älv|strömmar", "Skärgård|öar", "Fjäll|kalt", "Midnattssol|juni", "Solförmörkelse|mörkt", "Stjärnfall|önskan", "Tornado|snurrar",
        "Daggmask|jord", "Maskros|gul", "Ek|stark", "Björk|vit", "Tall|barr", "Myggor|sommar", "Snöskred|brant", "Halka|is",
        "Isflak|flyter", "Sandstorm|vind", "Fullmåne|natt", "Lövhög|höst"] },
      { id: "fordon", gi: "right", sv: "Fordon", en: "Vehicles", words: [
        "Traktor|bonde", "Helikopter|propeller", "Motorcykel|läder", "Spårvagn|räls", "Moped|ljud", "Ambulans|siren", "Brandbil|stege", "Segelbåt|vind",
        "Spark|vinter", "Snöskoter|norr", "Husbil|semester", "Grävmaskin|skopa", "Luftballong|korg", "Tandem|två", "Sparkcykel|stad", "Kajak|paddel",
        "Raket|rymd", "Sopbil|tisdag", "Färja|hav", "Limousine|lång", "Lastbil|tung", "Taxi|gul", "Hjullastare|bygge", "Rullskridskor|hjul",
        "Pansarvagn|militär", "Buss|hållplats", "Pendeltåg|morgon", "Polisbil|blått", "Glassbil|melodi", "Vattenskoter|snabb", "Linbana|kabel", "Rally|grus",
        "Gokart|bana", "Hästvagn|förr", "Kranbil|lyfter", "Flygplan|vingar"] },
      { id: "fritid", gi: "dice", sv: "Fritid", en: "Free time", words: [
        "Schack|kung", "Karaoke|sjunga", "Bingo|siffror", "Fiske|tålamod", "Stickning|garn", "Pussel|bitar", "Trädgård|odla", "Brädspel|tärning",
        "Yoga|andas", "Grillkväll|kol", "Bakning|deg", "Fågelskådning|kikare", "Dans|takt", "Målning|pensel", "Läsning|sidor", "Filmkväll|soffa",
        "Svampplockning|korg", "Bärplockning|hink", "Loppis|fynd", "Geocaching|skatt", "Kortspel|blanda", "Teater|scen", "Konsert|publik", "Picknick|filt",
        "Vandring|stövlar", "Spa|lugn", "Quiz|frågor", "Escape room|gåtor", "Tältfestival|lera", "Bio|duk", "Fotografering|bild", "Snickeri|såg",
        "Slöjd|kniv", "Origami|vika", "Stjärnskådning|natt", "Akvarium|fiskar"] },
      { id: "klader", gi: "hat", sv: "Kläder", en: "Clothes", words: [
        "Mössa|vinter", "Halsduk|lång", "Gummistövlar|regn", "Bikini|sommar", "Kostym|fest", "Tofflor|hemma", "Regnjacka|vatten", "Vantar|händer",
        "Slips|knut", "Pyjamas|natt", "Kjol|snurr", "Jeans|blå", "Hoodie|luva", "Sandaler|tår", "Keps|skärm", "Morgonrock|lugn",
        "Overall|jobb", "Klänning|fin", "Skidjacka|backe", "Strumpor|par", "Fluga|fest", "Solglasögon|mörka", "Hängslen|byxor", "Lusekofta|mönster",
        "Träskor|klapp", "Fleece|varm", "Väst|ärmlös", "Skärp|spänne", "Badrock|spa", "Förkläde|kök", "Pälsmössa|öron", "Kalsonger|under",
        "Smoking|gala", "Shorts|knän", "Benvärmare|dans", "Galoscher|förr"] },
      { id: "saga", gi: "angel", sv: "Sagor & myter", en: "Tales & myths", words: [
        "Troll|bro", "Tomte|december", "Näcken|fiol", "Drake|eld", "Enhörning|regnbåge", "Häxa|kvast", "Vampyr|bett", "Varulv|fullmåne",
        "Sjöjungfru|fena", "Jätte|stor", "Spöke|vitt", "Älva|vingar", "Huldra|svans", "Skogsrå|lockar", "Mumie|bindor", "Zombie|långsam",
        "Robot|metall", "Pirat|skatt", "Riddare|svärd", "Prinsessa|krona", "Trollkarl|stav", "Kyklop|ett öga", "Fenix|aska", "Kraken|hav",
        "Gengångare|natt", "Dvärg|gruva", "Sfinx|gåta", "Medusa|sten", "Minotaurus|labyrint", "Valkyria|häst", "Gnom|trädgård", "Yeti|snö",
        "Superhjälte|mantel", "Rymdvarelse|grön", "Skattkarta|kryss", "Tidsmaskin|framtid"] },
      { id: "fest", gi: "party", sv: "Högtider", en: "Holidays", words: [
        "Midsommar|stång", "Lucia|ljus", "Påsk|ägg", "Nyår|raketer", "Valborg|brasa", "Kräftskiva|hatt", "Halloween|pumpa", "Alla hjärtans dag|rosor",
        "Bröllop|ringar", "Födelsedag|ljus", "Studenten|mössa", "Fettisdagen|grädde", "Advent|fyra", "Nationaldagen|flagga", "Mårtensgås|november", "Black Friday|rea",
        "Julafton|klapp", "Trettondagen|januari", "Kanelbullens dag|oktober", "Våfflans dag|mars", "Pingst|vår", "Allhelgona|gravar", "Namnsdag|almanacka", "Polterabend|lekar",
        "Maskerad|utklädd", "Påskbrasa|eld", "Brudbukett|kasta", "Kalasbord|tårta", "Julmarknad|stånd", "Julgran|barr", "Påskris|fjädrar", "Pepparkaka|hjärta",
        "Tomtebloss|gnistor", "Fyrverkeri|smäll", "Julkrans|dörr", "Adventsljus|fönster"] },
      { id: "jobb", gi: "folder", sv: "Jobbet", en: "At work", words: [
        "Fikarum|paus", "Kaffemaskin|kö", "Personalfest|dans", "Lönesamtal|chef", "Projektor|vägg", "Kopiator|papper", "Lunchlåda|mikro", "Tidrapport|fredag",
        "Möte|agenda", "Semester|ledig", "Övertid|sen", "Stand-up|kort möte", "Kontorsstol|snurr", "Hörlurar|fokus", "Anslagstavla|lappar", "Hemmakontor|mjukisbyxor",
        "Arbetsintervju|nervös", "Visitkort|namn", "Nyckelkort|dörr", "Häftapparat|klick", "Whiteboard|penna", "Videosamtal|kamera", "Deadline|stress", "Friskvård|bidrag",
        "Lunchrast|mat", "Skrivare|krånglar", "Pappersklipp|metall", "Kalender|bokad", "Kontorsväxt|vattna", "Hiss|knappar", "Uppsägning|slut", "Konferens|hotell",
        "Teambuilding|aktivitet", "Mejlkorg|olästa", "Lönebesked|månad", "Kaffekopp|varm"] },
      { id: "instr", gi: "sound", sv: "Musik", en: "Music", words: [
        "Gitarr|strängar", "Trumset|slag", "Fiol|stråke", "Piano|tangenter", "Dragspel|veck", "Trumpet|mässing", "Flöjt|blåsa", "Saxofon|jazz",
        "Munspel|ficka", "Kontrabas|stor", "Ukulele|liten", "Orgel|kyrka", "Tamburin|skaka", "Triangel|pling", "Harpa|ängel", "Nyckelharpa|folkmusik",
        "Mikrofon|scen", "Högtalare|ljud", "Dirigent|pinne", "Kör|stämmor", "Opera|drama", "Dansband|par", "Schlager|glitter", "Hårdrock|högt",
        "Visa|lugn", "Rap|rim", "Jazz|improvisera", "Techno|dunk", "Musikal|sång", "Skivspelare|nål", "Flygel|svart", "Metronom|takt",
        "Notblad|papper", "Blockflöjt|gäll", "Panflöjt|rör", "Steelpan|ö"] }
    ],
    // Krogspionen (T17 §4.5): places of a night out. d: 1 = about drinking (never in a store build)
    places: [
      ["Puben|Bartendern;Stamgästen;Dörrvakten;Kocken;Quizledaren", 1], ["Sportbaren|Bartendern;Supportern;Kocken;Domaren på tv:n", 1],
      ["Nattklubben|DJ:n;Dörrvakten;Garderobiären;Dansaren", 1], ["Karaokebaren|Sångaren;Värden;Publiken;Ljudteknikern", 1],
      ["Hotellbaren|Bartendern;Affärsresenären;Receptionisten;Pianisten", 1], ["Uteserveringen|Servitören;Gästen;Kocken;Gatumusikanten", 1],
      ["Pizzerian|Pizzabagaren;Budet;Gästen;Kassören", 0], ["Korvkiosken|Kassören;Hungriga gästen;Taxichauffören;Kocken", 0],
      ["Bowlinghallen|Banvakten;Spelaren;Kassören;Mästaren", 0], ["Biografen|Biljettkontrollanten;Tittaren;Maskinisten;Godisförsäljaren", 0],
      ["Taxikön|Chauffören;Väntaren;Ordningsvakten;Turisten", 0], ["Dansgolvet|Dansaren;DJ:n;Ljuskillen;Den blyga", 0],
      ["Spelhallen|Mästaren;Nybörjaren;Kassören;Teknikern", 0], ["Minigolfbanan|Banvakten;Spelaren;Domaren;Turisten", 0],
      ["Tivolit|Lotteriförsäljaren;Åkaren;Clownen;Vakten", 0], ["Hotellobbyn|Receptionisten;Bagagebäraren;Gästen;Städaren", 0],
      ["Kebabhaket|Kocken;Kassören;Nattgästen;Budet", 0], ["Bensinmacken|Kassören;Föraren;Nattgästen;Tvättaren", 0],
      ["Konserthallen|Musikern;Publiken;Ljudteknikern;Vakten", 0], ["Festivalområdet|Artisten;Volontären;Publiken;Sjukvårdaren", 0],
      ["Bastun|Badvakten;Badaren;Den som kastar vatten", 0], ["Tågstationen|Konduktören;Resenären;Städaren;Kioskbiträdet", 0],
      ["Nattbussen|Chauffören;Resenären;Den som sover;Kontrollanten", 0], ["Hamnen|Kaptenen;Fiskaren;Turisten;Måsen", 0],
      ["Escape room|Spelledaren;Spelaren;Den som ger upp;Detektiven", 0], ["Teatern|Skådespelaren;Suffleusen;Publiken;Regissören", 0],
      ["Sushirestaurangen|Kocken;Servitören;Gästen;Diskaren", 0], ["Gymmet|Tränaren;Nybörjaren;Receptionisten;Muskelberget", 0],
      ["Frisörsalongen|Frisören;Kunden;Den som väntar;Praktikanten", 0], ["Badstranden|Livvakten;Badaren;Glassförsäljaren;Solbadaren", 0]
    ],
    // roles at a real bar from the map (the host phone adds the 6 nearest bar names, never in a store build)
    barRoles: "Bartendern;Stamgästen;Dörrvakten;Kocken"
  };
  (window.PN = window.PN || {}).impWords = W;
})();
