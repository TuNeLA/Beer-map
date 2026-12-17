// Country of a beer (lane bmdata, I-160, 17 Dec 2026). Used by scripts/beer/build-catalog.mjs; tested in tests/unit/beercatalog.test.mjs.
// The country is the country of the BRAND / brewery (origin). Rules, in order (the first clear answer wins, else null):
//   1. the brand is on BRANDS below (well-known brands, facts; licence brewing does not change it: Heineken = NL);
//   2. the brewery is in our Swedish brewery list (research breweries.json) = SE;
//   3. the Open Food Facts "origins" / "manufacturing places" text names exactly ONE country (or a region of one);
//   4. the other rows of the same brand agree on one country by rule 3 (and none says another);
//   5. the brewery name has a word that only one country uses ("Browar" = PL, "Birrificio" = IT, "Panimo" = FI).
// Never from the EAN prefix (73... = where the company got its code, not where the beer is made; catalogue.md 2.6).
// Never from the shops where it is sold (OFF "countries"): that only picks the chunk file (chunkOf), not the country.
import { fold } from "./checks.mjs";

// country names (en, sv, de, fr, es, it, nl, the own language) and OFF tag names -> ISO2. Folded (no accents, lower case).
const NAMES = {
  SE: "sweden sverige suede schweden suecia svezia zweden", NO: "norway norge norvege norwegen noruega norvegia noorwegen",
  DK: "denmark danmark danemark daenemark dinamarca danimarca denemarken", FI: "finland suomi finlande finnland finlandia",
  IS: "iceland island islande islanda ijsland", EE: "estonia eesti estonie estland", LV: "latvia latvija lettonie lettland letonia lettonia letland",
  LT: "lithuania lietuva lituanie litauen lituania litouwen", DE: "germany deutschland dutschland allemagne alemania germania duitsland tyskland nemecko",
  AT: "austria osterreich autriche oostenrijk osterrike", CH: "switzerland schweiz suisse svizzera suiza zwitserland",
  NL: "netherlands nederland niederlande pays bas holland paises bajos olanda", BE: "belgium belgique belgie belgien belgica belgio",
  LU: "luxembourg luxemburg lussemburgo", FR: "france frankreich francia frankrijk frankrike", GB: "united kingdom uk england scotland wales great britain royaume uni grossbritannien reino unido regno unito storbritannien",
  IE: "ireland irlande irland irlanda ierland", ES: "spain espana espagne spanien spagna spanje", PT: "portugal portogallo",
  IT: "italy italia italie italien", CZ: "czech republic czechia ceska republika cesko tschechien republique tcheque tjeckien chequia repubblica ceca",
  SK: "slovakia slovensko slowakei slovaquie", PL: "poland polska pologne polen polonia", HU: "hungary magyarorszag hongrie ungarn",
  SI: "slovenia slovenija slovenie slowenien", HR: "croatia hrvatska croatie kroatien", RS: "serbia srbija serbie serbien",
  BA: "bosnia and herzegovina", RO: "romania roumanie rumanien", BG: "bulgaria bulgarie bulgarien", GR: "greece grece griechenland grecia",
  CY: "cyprus chypre zypern", MT: "malta malte", AL: "albania albanie", UA: "ukraine ucraina", BY: "belarus", RU: "russia russie russland rusia",
  TR: "turkey turkiye turquie turkei", US: "united states usa etats unis vereinigte staaten estados unidos stati uniti verenigde staten",
  CA: "canada kanada", MX: "mexico mexique mexiko messico", BR: "brazil brasil bresil brasilien", AR: "argentina argentine argentinien",
  CL: "chile chili", UY: "uruguay", PY: "paraguay", BO: "bolivia bolivie", PE: "peru perou", CO: "colombia colombie kolumbien", CR: "costa rica",
  CU: "cuba kuba", TT: "trinidad", JP: "japan japon giappone", CN: "china chine", KR: "south korea coree du sud", TW: "taiwan",
  TH: "thailand thailande", VN: "vietnam", KH: "cambodia cambodge", SG: "singapore singapour", PH: "philippines", IN: "india inde indien",
  AU: "australia australie australien", NZ: "new zealand nouvelle zelande neuseeland", ZA: "south africa afrique du sud sudafrika",
  MA: "morocco maroc", DZ: "algeria algerie", TN: "tunisia tunisie", UG: "uganda ouganda", BF: "burkina faso", CI: "cote d ivoire ivory coast",
  CM: "cameroon cameroun", TG: "togo", NC: "new caledonia nouvelle caledonie", PF: "french polynesia polynesie francaise tahiti", IL: "israel"
};
// regions and towns seen in the OFF origin texts (a region names its country)
const REGIONS = {
  DE: "bayern bavaria bayerisch bavarian schleswig holstein mecklenburg vorpommern hessen sachsen thuringen baden wurttemberg nordrhein westfalen " +
    "niedersachsen rheinland pfalz brandenburg munchen hamburg berlin dresden stuttgart bremen koln dortmund kulmbach bamberg",
  FR: "normandie bretagne savoie alsace lorraine provence corse nord pas de calais rhone alpes auvergne occitanie paris lille",
  US: "californie california oregon michigan new york colorado vermont", AU: "tasmania south australia victoria queensland",
  CZ: "ceske budejovice praha plzen liberec", GB: "cornwall yorkshire", BE: "wallonie vlaanderen flanders bruxelles brussel"
};
const PHRASES = [];   // [folded phrase, iso2], longest first
for (const [cc, s] of Object.entries(NAMES)) for (const p of splitNames(s)) PHRASES.push([p, cc]);
for (const [cc, s] of Object.entries(REGIONS)) for (const p of splitNames(s)) PHRASES.push([p, cc]);
PHRASES.sort((a, b) => b[0].length - a[0].length);
// a name list is words; known multi-word names stay together
function splitNames(s) {
  const multi = ["united kingdom", "great britain", "royaume uni", "reino unido", "regno unito", "pays bas", "paises bajos", "czech republic",
    "ceska republika", "republique tcheque", "repubblica ceca", "united states", "etats unis", "vereinigte staaten", "estados unidos", "stati uniti",
    "verenigde staten", "south korea", "coree du sud", "south africa", "afrique du sud", "new zealand", "nouvelle zelande", "costa rica",
    "burkina faso", "cote d ivoire", "ivory coast", "new caledonia", "nouvelle caledonie", "french polynesia", "polynesie francaise",
    "bosnia and herzegovina", "schleswig holstein", "mecklenburg vorpommern", "baden wurttemberg", "nordrhein westfalen", "rheinland pfalz",
    "nord pas de calais", "rhone alpes", "ceske budejovice", "south australia", "new york", "pays de la loire"];
  let rest = " " + s + " "; const out = [];
  for (const m of multi) if (rest.includes(" " + m + " ")) { out.push(m); rest = rest.replace(" " + m + " ", " "); }
  return out.concat(rest.split(" ").filter(Boolean));
}
// the countries a free text names (a set of ISO2). "en:italy" and "de:deutschland" are OFF tags: the prefix goes.
export function countriesIn(text) {
  let t = " " + fold(String(text || "").replace(/\b[a-z]{2}:/gi, " ").replace(/-/g, " ")) + " ";
  const out = new Set();
  for (const [p, cc] of PHRASES) if (t.includes(" " + p + " ")) { out.add(cc); t = t.split(" " + p + " ").join("  "); }
  if (/\buk\b/i.test(String(text || "")) && !out.size) out.add("GB");
  return out;
}
// rule 3: one clear country in the origin text, else null ("European Union", two countries, an address with no country = null)
export function originCountry(text) {
  const s = countriesIn(text);
  return s.size === 1 ? [...s][0] : null;
}
// OFF "countries" tags (where it is SOLD) -> ISO2 (only for the chunk file)
export function soldIso(tag) {
  const s = countriesIn(String(tag || "").replace(/-/g, " "));
  return s.size === 1 ? [...s][0] : null;
}

// rule 1: well-known brands (fact = the brand's home country). Keys are folded words. "*" = match only the brewery field
// (the word is too common in beer names: "Bavaria Weisse" from another brewery).
const BRANDS = {
  NL: "heineken amstel grolsch *bavaria la trappe hertog jan texels",
  BE: "leffe grimbergen stella artois hoegaarden jupiler duvel mort subite affligem maes chimay orval westmalle rochefort westvleteren kwak " +
    "tripel karmeliet bosteels delirium huyghe kasteel chouffe vedett lindemans timmermans liefmans rodenbach *palm gulden draak brugse zot " +
    "straffe hendrik corsendonk floreffe maredsous tongerlo val dieu st bernardus dubuisson cuvee des trolls kriek boon cantillon brasserie de la senne",
  DK: "carlsberg tuborg mikkeller albani harboe royal unibrew faxe thisted svaneke to ol amager",
  DE: "paulaner schofferhofer krombacher warsteiner erdinger becks beck s stortebeker bitburger flensburger oettinger augustiner franziskaner " +
    "karlsberg clausthaler weihenstephaner hacker pschorr spaten lowenbrau hofbrau ayinger schneider weisse benediktiner kulmbacher radeberger " +
    "jever veltins holsten *astra konig pilsener licher rothaus tegernseer andechser weltenburger diebels *fruh gaffel reissdorf kostritzer monchshof karlskrone " +
    "kapuziner maisel einbecker hasseroder wernesgruner berliner kindl schlosser lammsbrau",
  FR: "kronenbourg 1664 ninkasi pelforth meteor fischer coreff jenlain *britt brasserie de bretagne la debauche pietra *jade castelain " +
    "brasserie du mont blanc les brasseurs savoyards lancelot gayant ch ti goudale saint omer st omer licorne adelscott 33 export kekette " +
    "desperados la choulette 3 monts brasserie du pays flamand moulins d ascq",
  IT: "peroni birra moretti moretti nastro azzurro angelo poretti poretti menabrea ichnusa baladin *forst theresianer *messina",
  ES: "mahou damm estrella damm cruzcampo estrella galicia alhambra ambar moritz voll damm san miguel",
  CZ: "budweiser budvar staropramen budvar budejovicky kozel krusovice pilsner urquell gambrinus *bernard svijany radegast velkopopovicky",
  NO: "ringnes aass *mack isbjorn nogne o munkholm frydenlund hansa borg borg bryggerier lervig austmann haandbryggeriet ec dahls grans",
  SE: "spendrups pripps norrlands guld mariestads falcon abro sofiero eriksberg oppigards nils oscar dugges omnipollo brutal brewing melleruds " +
    "gotlands bryggeri wisby kronleins three towns sigtuna jamtlands poppels slottskallen kopparbergs carnegie",
  FI: "koff karhu lapin kulta olvi sandels hartwall laitilan",
  EE: "saku a le coq", LV: "aldaris cesu", LT: "volfas engelman svyturys kalnapilis birzu alus utenos gubernija rinkuskiai kauno tauras raudonu plytu vilkmerges",
  PL: "tyskie zywiec lech okocim warka lomza *pinta", AT: "stiegl edelweiss gosser zipfer ottakringer schladminger",
  CH: "feldschlosschen appenzeller valaisanne", IE: "guinness kilkenny murphy s beamish smithwick s *harp", PT: "super bock sagres",
  GB: "brewdog fuller s newcastle old speckled hen shepherd neame samuel smith innis gunn st austell greene king wells young s " +
    "marston s hobgoblin *bass boddingtons tennent s london pride thornbridge beavertown camden town meantime lucky saint",
  US: "brooklyn brewery brooklyn sierra nevada lagunitas goose island samuel adams blue moon coors miller bud light michelob pabst *anchor founders " +
    "stone brewing budweiser",
  MX: "corona modelo pacifico sol dos equis tecate *victoria negra modelo", JP: "asahi kirin sapporo", CN: "tsingtao", TH: "singha chang",
  SG: "*tiger", IN: "kingfisher", TR: "efes", GR: "mythos", RU: "baltika", HR: "ozujsko karlovacko medvedgrad zmajska", RS: "jelen", SK: "saris", AU: "fosters victoria bitter coopers"
};
// "budweiser" alone = US (AB InBev); Budweiser Budvar is "budvar" / "budejovicky" (CZ) and wins because it is longer.
const BRAND_KEYS = [];   // [folded key, iso2, breweryOnly]
for (const [cc, s] of Object.entries(BRANDS)) for (const k of splitBrands(s)) BRAND_KEYS.push([k.replace(/^\*/, ""), cc, k[0] === "*"]);
BRAND_KEYS.sort((a, b) => b[0].length - a[0].length);
function splitBrands(s) {
  // two-word brands are written with one space; a brand list is "key key key" where known multi-word keys are joined below
  const multi = ["la trappe", "hertog jan", "stella artois", "mort subite", "tripel karmeliet", "gulden draak", "brugse zot", "straffe hendrik",
    "val dieu", "st bernardus", "cuvee des trolls", "royal unibrew", "to ol", "beck s", "hacker pschorr", "schneider weisse", "konig pilsener",
    "berliner kindl", "brasserie de bretagne", "la debauche", "brasserie du mont blanc", "les brasseurs savoyards", "ch ti", "saint omer", "st omer",
    "33 export", "birra moretti", "nastro azzurro", "angelo poretti", "estrella damm", "estrella galicia", "voll damm", "san miguel",
    "pilsner urquell", "nogne o", "hansa borg", "borg bryggerier", "ec dahls", "norrlands guld", "nils oscar", "brutal brewing", "gotlands bryggeri",
    "three towns", "lapin kulta", "a le coq", "volfas engelman", "birzu alus", "super bock", "murphy s", "smithwick s", "fuller s",
    "old speckled hen", "shepherd neame", "samuel smith", "innis gunn", "st austell", "greene king", "young s", "marston s", "tennent s",
    "london pride", "camden town", "lucky saint", "la choulette", "3 monts", "brasserie du pays flamand", "moulins d ascq", "raudonu plytu", "brasserie de la senne", "brooklyn brewery", "sierra nevada", "goose island", "samuel adams", "blue moon", "bud light", "stone brewing",
    "dos equis", "negra modelo", "victoria bitter", "kriek boon", "budweiser budvar"];
  let rest = " " + s + " "; const out = [];
  for (const m of multi) if (rest.includes(" " + m + " ")) { out.push(m); rest = rest.split(" " + m + " ").join(" "); }
  return out.concat(rest.split(" ").filter(Boolean));
}
const has = (hay, key) => (" " + hay + " ").includes(" " + key + " ");
// rule 1. name words first ("Brooklyn Lager" by Carlsberg Sverige = US), then the brewery ("Gamma" by Mikkeller = DK).
// A brand key in the name counts only when it has 4+ letters (short keys like "sol", "33" match only the brewery).
export function brandCountry(name, brewery) {
  const n = fold(name), b = fold(brewery);
  for (const [k, cc, bOnly] of BRAND_KEYS) if (!bOnly && k.replace(/ /g, "").length >= 4 && has(n, k)) return cc;
  for (const [k, cc] of BRAND_KEYS) if (b && has(b, k)) return cc;
  return null;
}
// rule 5: a word in the brewery name that only one country uses
const WORD_CC = [["browar", "PL"], ["birrificio", "IT"], ["panimo", "FI"], ["olutpanimo", "FI"]];
export function breweryWordCountry(brewery) {
  const b = fold(brewery).split(" ");
  for (const [w, cc] of WORD_CC) if (b.includes(w)) return cc;
  return null;
}

// brand key of a brewery (for rules 2 and 4): folded, company words out
const CO = new Set("ab as a s sa bv nv ag gmbh ltd inc co oy aps srl spa plc kg the brewery brewing bryggeri bryggerier brasserie brouwerij brauerei".split(" "));
export const brandKey = (brewery) => fold(brewery).split(" ").filter((w) => w && !CO.has(w)).join(" ");

// all rules for a list of rows. rows: [{ id, name, brewery, origin }]; seBreweries: list of Swedish brewery names.
// returns { [id]: iso2 or null } and the rule counts (how the country was found)
export function countryMap(rows, seBreweries) {
  const se = new Set((seBreweries || []).map(brandKey).filter((k) => k.length >= 4));
  const out = {}, how = { brand: 0, se_list: 0, origin: 0, brand_rows: 0, brewery_word: 0, none: 0 }, vote = new Map();
  for (const r of rows) {
    const oc = originCountry(r.origin), k = brandKey(r.brewery);
    if (oc && k) { const v = vote.get(k) || new Set(); v.add(oc); vote.set(k, v); }
  }
  for (const r of rows) {
    const k = brandKey(r.brewery);
    let cc = brandCountry(r.name, r.brewery), why = "brand";
    if (!cc && k && se.has(k)) { cc = "SE"; why = "se_list"; }
    if (!cc) { cc = originCountry(r.origin); why = "origin"; }
    if (!cc && k && vote.has(k) && vote.get(k).size === 1) { cc = [...vote.get(k)][0]; why = "brand_rows"; }
    if (!cc) { cc = breweryWordCountry(r.brewery); why = "brewery_word"; }
    out[r.id] = cc || null; how[cc ? why : "none"]++;
  }
  return { cc: out, how };
}
