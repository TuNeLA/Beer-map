/* PintsNow — Radarn (game id vagen) scale pairs, lazy (js/party-vagen.js loads it). Lane bradar (I-164 Wave B, T10-05).
   Each pair = ["Vänster|Höger" (Swedish, sent to the server), "Left|Right" (English, the phone shows it when the app is in English)].
   Each side names a SUBJECT ("Tjock soppa|Tunn soppa", not "Tjockt|Tunt"). Written for this app; no card text of any other product.
   Hard rules (RULES §1.6/§1.7, tests/unit/content-safety.test.mjs + bradar.test.mjs): no drink push, no real people or brands, nothing
   about minors, nothing that aims at one person. Packs in drinkPacks (bar life) are left out of store builds (window.OLNU_STORE).
   Only ADD pairs to the end of a pack (the phone remembers what it used this session by index). */
(function () {
  "use strict";
  var pairs = {
    daily: [
      ["Tråkig syssla|Rolig syssla", "Boring chore|Fun chore"], ["Fixa själv|Ring en hantverkare", "Fix it yourself|Call a pro"],
      ["Onödig pryl|Livsviktig pryl", "Useless gadget|Essential gadget"], ["Billig vana|Dyr vana", "Cheap habit|Expensive habit"],
      ["Kort kö|Evighetskö", "Short queue|Endless queue"], ["Lugn måndag|Kaosmåndag", "Calm Monday|Chaos Monday"],
      ["Bra skäl att komma sent|Dåligt skäl att komma sent", "Good reason to be late|Bad reason to be late"],
      ["Lugnande ljud|Irriterande ljud", "Soothing sound|Annoying sound"], ["Härlig lukt|Hemsk lukt", "Lovely smell|Awful smell"],
      ["Sämsta sättet att vakna|Bästa sättet att vakna", "Worst way to wake up|Best way to wake up"],
      ["Fult plagg|Snyggt plagg", "Ugly garment|Stylish garment"], ["Rimligt pris för en kaffe|Ren stöld för en kaffe", "Fair price for a coffee|Daylight robbery for a coffee"],
      ["Tråkig hobby|Spännande hobby", "Boring hobby|Exciting hobby"], ["Lätt att lära sig|Tar ett helt liv", "Easy to learn|Takes a lifetime"],
      ["Ofarligt djur|Livsfarligt djur", "Harmless animal|Deadly animal"], ["Drömgranne|Mardrömsgranne", "Dream neighbour|Nightmare neighbour"],
      ["Bekväm sittplats|Obekväm sittplats", "Comfy seat|Uncomfy seat"], ["Liten vardagslyx|Stor lyx", "Small treat|Big luxury"],
      ["Lugnt jobb|Stressigt jobb", "Relaxed job|Stressful job"], ["Liten vit lögn|Enorm lögn", "Little white lie|Huge lie"],
      ["Underskattad högtid|Överskattad högtid", "Underrated holiday|Overrated holiday"], ["Snabb städning|Storstädning", "Quick tidy|Spring clean"]
    ],
    party: [
      ["Lugn fest|Vild fest", "Calm party|Wild party"], ["Dålig dansmove|Grym dansmove", "Bad dance move|Great dance move"],
      ["Pinsam partylek|Rolig partylek", "Cringe party game|Fun party game"],
      ["Låt som tömmer dansgolvet|Låt som fyller dansgolvet", "Song that empties the floor|Song that fills the floor"],
      ["Lat maskeraddräkt|Genial maskeraddräkt", "Lazy costume|Genius costume"], ["Dålig raggningsreplik|Bra raggningsreplik", "Bad pick-up line|Good pick-up line"],
      ["Kort tal|Evighetslångt tal", "Short speech|Endless speech"], ["Ful festoutfit|Snygg festoutfit", "Ugly party outfit|Sharp party outfit"],
      ["Dålig ursäkt att gå hem|Bra ursäkt att gå hem", "Bad excuse to go home|Good excuse to go home"],
      ["Säker karaokelåt|Riskabel karaokelåt", "Safe karaoke song|Risky karaoke song"], ["Tråkigt festtema|Roligt festtema", "Boring party theme|Fun party theme"],
      ["Hemma vid tio|Hemma vid gryningen", "Home by ten|Home at dawn"], ["Dålig present|Bra present", "Bad gift|Great gift"],
      ["Ofarligt skämt|Riskabelt skämt", "Safe joke|Risky joke"], ["Tråkigt partytrick|Imponerande partytrick", "Dull party trick|Impressive party trick"],
      ["Stel stämning|Hög stämning", "Awkward vibe|Great vibe"], ["Sämsta festsnacks|Bästa festsnacks", "Worst party snacks|Best party snacks"],
      ["Lugn spellista|Fartfylld spellista", "Chill playlist|Hype playlist"], ["Lätt samtalsämne|Riskabelt samtalsämne", "Safe topic|Risky topic"],
      ["Sämsta lekledaren|Bästa lekledaren", "Worst game host|Best game host"]
    ],
    food: [
      ["Mild sås|Stark sås", "Mild sauce|Hot sauce"], ["Skräpmat|Finmat", "Junk food|Fine dining"],
      ["Värsta pizzatoppingen|Bästa pizzatoppingen", "Worst pizza topping|Best pizza topping"], ["Tråkigt pålägg|Bästa pålägget", "Dull sandwich topping|Best sandwich topping"],
      ["Tjock soppa|Tunn soppa", "Thick soup|Thin soup"], ["Torr kaka|Saftig kaka", "Dry cake|Moist cake"],
      ["Vardagsmiddag|Festmiddag", "Weekday dinner|Feast"], ["Lätt att laga|Svårt att laga", "Easy to cook|Hard to cook"],
      ["Lätt att gilla|Ovan smak", "Easy to like|Acquired taste"], ["Söt snacks|Salt snacks", "Sweet snack|Salty snack"],
      ["Sämsta kebabsåsen|Bästa kebabsåsen", "Worst kebab sauce|Best kebab sauce"], ["Nyttig mat|Onyttig mat", "Healthy food|Unhealthy food"],
      ["Tråkig grönsak|Underbar grönsak", "Boring vegetable|Wonderful vegetable"], ["Underskattad maträtt|Överskattad maträtt", "Underrated dish|Overrated dish"],
      ["Sämsta husmanskosten|Bästa husmanskosten", "Worst Swedish home cooking|Best Swedish home cooking"], ["Kall efterrätt|Varm efterrätt", "Cold dessert|Hot dessert"],
      ["Mild ost|Stinkande ost", "Mild cheese|Smelly cheese"], ["Billig middag|Dyr middag", "Cheap dinner|Pricey dinner"],
      ["Snabb måltid|Långkok", "Quick meal|Slow cook"], ["Fult på tallriken|Vackert på tallriken", "Ugly on the plate|Beautiful on the plate"],
      ["Sämsta grillmaten|Bästa grillmaten", "Worst barbecue food|Best barbecue food"], ["Frukost|Midnattsmat", "Breakfast food|Midnight food"]
    ],
    sweden: [
      ["Minst Dalarna|Mest Dalarna", "Least Dalarna|Most Dalarna"], ["Minst svenskt|Mest svenskt", "Least Swedish|Most Swedish"],
      ["Sämsta midsommarleken|Bästa midsommarleken", "Worst midsummer game|Best midsummer game"], ["Fin tradition|Konstig tradition", "Lovely tradition|Weird tradition"],
      ["Lagom bastu|Skoningslös bastu", "Gentle sauna|Brutal sauna"], ["Isbad|Bastu", "Ice bath|Sauna"],
      ["Lätt att uttala|Omöjligt att uttala", "Easy to pronounce|Impossible to pronounce"], ["Längst söderut|Längst norrut", "Furthest south|Furthest north"],
      ["Mysigt svenskt väder|Hemskt svenskt väder", "Cosy Swedish weather|Awful Swedish weather"], ["Platt landskap|Dramatiskt landskap", "Flat landscape|Dramatic landscape"],
      ["Okänd svensk uppfinning|Världskänd svensk uppfinning", "Unknown Swedish invention|World-famous Swedish invention"],
      ["Typiskt svenskt beteende|Otypiskt svenskt beteende", "Typical Swedish behaviour|Untypical Swedish behaviour"],
      ["Sämsta julmaten|Bästa julmaten", "Worst Christmas food|Best Christmas food"], ["Lantlig plats|Storstadsplats", "Rural place|Big city place"],
      ["Tråkig sommardag|Perfekt sommardag", "Dull summer day|Perfect summer day"], ["Värdelöst i lumpen|Ovärderligt i lumpen", "Useless in the army|Priceless in the army"],
      ["Lugn sport|Tuff sport", "Gentle sport|Rough sport"], ["Sämsta semestermålet i Sverige|Bästa semestermålet i Sverige", "Worst holiday spot in Sweden|Best holiday spot in Sweden"],
      ["Gammaldags ord|Modernt ord", "Old-fashioned word|Modern word"], ["Lugn skärgård|Vild fjällvärld", "Calm archipelago|Wild mountains"]
    ],
    love: [
      ["Oromantisk dejt|Romantisk dejt", "Unromantic date|Romantic date"], ["Dålig första dejt|Perfekt första dejt", "Bad first date|Perfect first date"],
      ["Röd flagga|Grön flagga", "Red flag|Green flag"], ["Gulligt smeknamn|Pinsamt smeknamn", "Cute nickname|Cringe nickname"],
      ["Kasst första sms|Perfekt första sms", "Bad first text|Perfect first text"], ["Billig kärleksgest|Dyr kärleksgest", "Cheap romantic gesture|Pricey romantic gesture"],
      ["Liten irritation|Dealbreaker", "Small annoyance|Dealbreaker"], ["Litet bröllop|Gigantiskt bröllop", "Tiny wedding|Giant wedding"],
      ["Lätt att förlåta|Omöjligt att förlåta", "Easy to forgive|Impossible to forgive"], ["Okej att säga på en dejt|Säg aldrig på en dejt", "Fine to say on a date|Never say on a date"],
      ["Mysig hemmadejt|Äventyrsdejt", "Cosy date at home|Adventure date"], ["Sämsta stället att träffa någon|Bästa stället att träffa någon", "Worst place to meet someone|Best place to meet someone"],
      ["Långsam romans|Kärlek vid första ögonkastet", "Slow burn|Love at first sight"], ["Sämsta kärlekslåten|Bästa kärlekslåten", "Worst love song|Best love song"],
      ["Gullig gest|Läskig gest", "Cute gesture|Creepy gesture"], ["Tråkigt filmpar|Legendariskt filmpar", "Boring film couple|Legendary film couple"],
      ["Sommarflirt|Livslång kärlek", "Summer fling|Lifelong love"], ["Pinsam kärleksförklaring|Perfekt kärleksförklaring", "Cringe love confession|Perfect love confession"],
      ["Stel kram|Perfekt kram", "Awkward hug|Perfect hug"], ["Sämsta svaret på Jag älskar dig|Bästa svaret på Jag älskar dig", "Worst reply to I love you|Best reply to I love you"]
    ],
    geek: [
      ["Kass superkraft|Grym superkraft", "Lame superpower|Great superpower"], ["Onödig uppfinning|Livsviktig uppfinning", "Pointless invention|Vital invention"],
      ["Retroteknik|Framtidsteknik", "Retro tech|Future tech"], ["Lätt mattetal|Omöjligt mattetal", "Easy maths problem|Impossible maths problem"],
      ["Tråkig kurs|Rolig kurs", "Boring course|Fun course"], ["Dålig filmskurk|Legendarisk filmskurk", "Bad film villain|Legendary film villain"],
      ["Ofarlig fantasyvarelse|Livsfarlig fantasyvarelse", "Harmless fantasy creature|Deadly fantasy creature"], ["Dålig film|Mästerverk", "Bad film|Masterpiece"],
      ["Lågteknologi|Högteknologi", "Low tech|High tech"], ["Lätt brädspel|Svårt brädspel", "Easy board game|Hard board game"],
      ["Underskattad tv-serie|Överskattad tv-serie", "Underrated TV show|Overrated TV show"], ["Ren vetenskap|Ren magi", "Pure science|Pure magic"],
      ["Litet i rymden|Enormt i rymden", "Small in space|Huge in space"], ["Tråkig superhjälte|Grym superhjälte", "Dull superhero|Awesome superhero"],
      ["Dåligt lösenord|Säkert lösenord", "Weak password|Strong password"], ["Långsam dator|Snabb dator", "Slow computer|Fast computer"],
      ["Onödig app|Oumbärlig app", "Pointless app|Can't-live-without app"], ["Lätt pussel|Omöjligt pussel", "Easy puzzle|Impossible puzzle"],
      ["Sämsta epoken att resa till|Bästa epoken att resa till", "Worst era to time travel to|Best era to time travel to"],
      ["Tråkigt dataspel|Beroendeframkallande dataspel", "Boring video game|Addictive video game"]
    ],
    chaos: [
      ["Normalt husdjur|Konstigt husdjur", "Normal pet|Weird pet"], ["Lugn situation|Totalt kaos", "Calm situation|Total chaos"],
      ["Ofarlig hobby|Livsfarlig hobby", "Safe hobby|Deadly hobby"], ["Dålig ursäkt|Bra ursäkt", "Bad excuse|Good excuse"],
      ["Feg handling|Modig handling", "Cowardly act|Brave act"], ["Pinsam talang|Cool talang", "Embarrassing talent|Cool talent"],
      ["Normal fobi|Konstig fobi", "Normal phobia|Weird phobia"], ["Rimligt rekord|Galet världsrekord", "Sensible record|Crazy world record"],
      ["Tyst djur|Högljutt djur", "Quiet animal|Loud animal"], ["Litet djur|Stort djur", "Small animal|Big animal"],
      ["Kort väntan|Evig väntan", "Short wait|Eternal wait"], ["Sämsta prylen på en öde ö|Bästa prylen på en öde ö", "Worst item on a desert island|Best item on a desert island"],
      ["Ond karaktär|God karaktär", "Evil character|Good character"], ["Lätt att säga|Tungvrickare", "Easy to say|Tongue twister"],
      ["Tråkigt båtnamn|Roligt båtnamn", "Boring boat name|Funny boat name"], ["Värdelös talang|Ovärderlig talang", "Useless talent|Priceless talent"],
      ["Morgonmänniska|Nattmänniska", "Morning person|Night owl"], ["Sovmorgon|Tidig väckning", "Lie-in|Early alarm"],
      ["Normalt jobb|Konstigt jobb", "Normal job|Weird job"], ["Liten olycka|Total katastrof", "Small mishap|Total disaster"]
    ],
    nightout: [
      ["Tråkig bar|Legendarisk bar", "Dull bar|Legendary bar"], ["Kort taxikö|Evig taxikö", "Short taxi queue|Endless taxi queue"],
      ["Sämsta kebaben|Bästa kebaben", "Worst kebab|Best kebab"], ["Lugn pub|Vild pub", "Calm pub|Wild pub"],
      ["Sämsta repliken till en dörrvakt|Bästa repliken till en dörrvakt", "Worst line for a bouncer|Best line for a bouncer"],
      ["Lugn kväll|Vild kväll", "Quiet night|Wild night"], ["Hemma före tolv|Kvar till stängning", "Home before midnight|There until closing"],
      ["Tomt dansgolv|Fullsatt dansgolv", "Empty dance floor|Packed dance floor"], ["Sämsta låten på krogen|Bästa låten på krogen", "Worst song at the pub|Best song at the pub"],
      ["Billigt krogkäk|Dyrt krogkäk", "Cheap pub food|Pricey pub food"], ["Kass nattmat|Perfekt nattmat", "Bad late-night food|Perfect late-night food"],
      ["Stelt mingel|Lätt mingel", "Stiff mingling|Easy mingling"], ["Sämsta bordet på krogen|Bästa bordet på krogen", "Worst table at the pub|Best table at the pub"],
      ["Kort kö till baren|Lång kö till baren", "Short queue to the bar|Long queue to the bar"], ["Lätt pubquizfråga|Omöjlig pubquizfråga", "Easy pub quiz question|Impossible pub quiz question"],
      ["Sur bartender|Superbartender", "Grumpy bartender|Superstar bartender"], ["Tyst bar|Öronbedövande bar", "Quiet bar|Deafening bar"],
      ["Sämsta ursäkten att gå hem tidigt|Bästa ursäkten att gå hem tidigt", "Worst excuse to leave early|Best excuse to leave early"]
    ]
  };
  // the packs in lobby order (id = the key above; sv / en = the chip name)
  var packs = [{ id: "daily", sv: "Vardag", en: "Everyday" }, { id: "party", sv: "Fest", en: "Party" }, { id: "food", sv: "Mat", en: "Food" },
    { id: "sweden", sv: "Sverige", en: "Sweden" }, { id: "love", sv: "Kärlek", en: "Love" }, { id: "geek", sv: "Nörd", en: "Geek" },
    { id: "chaos", sv: "Kaos", en: "Chaos" }, { id: "nightout", sv: "Krogen", en: "Night out" }];
  if (!window.PN) window.PN = {};
  PN.vagenPairs = { pairs: pairs, packs: packs, drinkPacks: ["nightout"] };
})();
