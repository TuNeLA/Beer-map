/* PintsNow — PLACECARD: what a restaurant / café / bar serves, its hours, price level and links (lane placesdata, 13 Nov).
   PN.placecard = { render(place, el), popupHTML(place), lineHTML, moreHTML, info, price, init(api) }. No window global, no hook module:
   the bar sheet calls PN.placecard.popupHTML(bar) (ONE line in app-pins.js barPopup, see the lane DONE.md).
   - Data: docs/placeinfo/ (scripts/build-placeinfo.mjs, weekly "Bars (OpenStreetMap)" Action): index.json (tile tree, same format as
     docs/places/) + one small tile per area, loaded only when a card opens. Row [h, c, f, u, p, s] (see scripts/placeinfo.mjs):
     h hours "Mo|Tu|…" (day = "660-1320,…"), c cuisine "pizza;kebab", f flags, u website, p phone, s fields from Overture Maps.
   - Hours: js/oppet.js parser (OPPET.status). Bars / late food: OPPET.barStatus (hours.json + tonight's user report) wins.
     "Öppet nu · stänger 22:00" / "Stängt · öppnar 11:00". The bar sheet line of js/barinfo.js already shows bar hours: the popup
     line here adds hours only when barinfo has none (restaurants), so nothing is shown twice. render() always shows them.
   - $ / $$ / $$$ (bars only): OUR OWN signal. Crowd-reported "stor stark" price of this bar (bar_prices_in, as js/barinfo.js) vs the
     median of the priced bars around it (one RPC per 0.2° × 0.4° cell, box ±0.2° × ±0.4° around the cell centre ≈ the town and
     its region; cached 10 min). Needs ≥ 5 priced bars there. ≤ 0.9 × median = $, ≥ 1.1 × = $$$, else $$. No open data source has a
     legal price level (Foursquare "price" = Premium tier only; Overture and OSM have none; Google Places may not be shown on a
     non-Google map). Restaurants get no $ until we have data.
     LEGAL (Alkohollagen 7 kap.): neutral info on ONE card. No ranking, no "cheapest" list, no filter, no push.
   - popupHTML: (1) an .ev-line under the title "[food] Pizza · Kebab · Öppet nu · stänger 22:00" (a bar: only the food, in Info; no
     "$$" since R-25) and (2) a block for the Info fold: chips (Avhämtning, Uteservering, diet, wheelchair), website / phone buttons (PNI icons), source line
     "Data: © OpenStreetMap" (+ "· Overture Maps" when a field came from there). A tile not loaded yet = the parts fill in a moment later.
   - API for RPC: PN.rpc / PN.parseData / PN.LIVE / PN.s.authed (app-core), or init(api) with the app api.
   R-25 (I-167, 26 Dec, picture designs/1): the bar card = wooden header, THREE FACTS (Öppet till · Stor stark · Kö), the buttons, ONE
   list of people, tonight's event, then the rest. arrange() moves the finished parts of PNDS.barSheet (never rebuilds them: the
   modules repaint their own nodes). A fact is a button: it opens the place where you see more or report it. Look: barcard.css.
   Missing files / RPC = the card hides quietly. Never breaks the map. Classes: plc-* (pc-* belongs to js/profilecard.js).
   I-132 "På kran" (lane beerui): docs/data/beer/taps.json (read once) says which bars have a tap list. Only for such a bar the beer
   library loads (PN.beerlib) and a row goes right under the action row (after the photos) of the card that holds this place's
   [data-plc-more] node. No list = no node at all (the empty state is hidden; the Mer fold gets nothing). Lists come from the bars
   later (I-132 phase 3); none today. */
(function () {
  "use strict";
  var U = window.U, I = window.I18N;
  var A = null, ix = null, ixP = null, tiles = {}, tileP = {}, prices = {}, priceP = {}, off = {};
  var DRINK = { bar: 1, pub: 1, nightclub: 1, biergarten: 1 };
  var PRICE_MIN_BARS = 5, PRICE_TTL = 600000;
  var DSV = ["mån", "tis", "ons", "tor", "fre", "lör", "sön"], DEN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  // OSM cuisine value → [sv, en]
  var CU = {
    pizza: ["Pizza", "Pizza"], burger: ["Hamburgare", "Burgers"], sushi: ["Sushi", "Sushi"], kebab: ["Kebab", "Kebab"],
    coffee: ["Kafé", "Café"], thai: ["Thai", "Thai"], regional: ["Husman", "Local food"], swedish: ["Svensk husman", "Swedish"],
    asian: ["Asiatiskt", "Asian"], italian: ["Italienskt", "Italian"], sandwich: ["Smörgåsar", "Sandwiches"], indian: ["Indiskt", "Indian"],
    salad: ["Sallad", "Salads"], japanese: ["Japanskt", "Japanese"], chinese: ["Kinesiskt", "Chinese"], ice_cream: ["Glass", "Ice cream"],
    pasta: ["Pasta", "Pasta"], greek: ["Grekiskt", "Greek"], cake: ["Bakverk", "Cakes"], international: ["Internationellt", "International"],
    steak_house: ["Kött & grill", "Steakhouse"], fish: ["Fisk & skaldjur", "Seafood"], vietnamese: ["Vietnamesiskt", "Vietnamese"],
    grill: ["Grill", "Grill"], tapas: ["Tapas", "Tapas"], mexican: ["Mexikanskt", "Mexican"], falafel: ["Falafel", "Falafel"],
    american: ["Amerikanskt", "American"], chicken: ["Kyckling", "Chicken"], barbecue: ["BBQ", "BBQ"], lebanese: ["Libanesiskt", "Lebanese"],
    sausage: ["Korv", "Hot dogs"], french: ["Franskt", "French"], breakfast: ["Frukost", "Breakfast"], turkish: ["Turkiskt", "Turkish"],
    ramen: ["Ramen", "Ramen"], noodle: ["Nudlar", "Noodles"], middle_eastern: ["Mellanöstern", "Middle Eastern"], korean: ["Koreanskt", "Korean"],
    lunch: ["Lunch", "Lunch"], persian: ["Persiskt", "Persian"], dessert: ["Dessert", "Desserts"], tea: ["Te", "Tea"], spanish: ["Spanskt", "Spanish"],
    pancake: ["Pannkakor", "Pancakes"], arab: ["Arabiskt", "Arabic"], fine_dining: ["Fine dining", "Fine dining"], mediterranean: ["Medelhavsmat", "Mediterranean"],
    bakery: ["Bageri", "Bakery"], pastry: ["Bakverk", "Pastries"], diner: ["Diner", "Diner"], soup: ["Soppa", "Soup"], crepe: ["Crêpes", "Crêpes"],
    waffle: ["Våfflor", "Waffles"], bistro: ["Bistro", "Bistro"], poke: ["Poké", "Poké"], brunch: ["Brunch", "Brunch"], german: ["Tyskt", "German"],
    balkan: ["Balkan", "Balkan"], ethiopian: ["Etiopiskt", "Ethiopian"], juice: ["Juice", "Juice"], european: ["Europeiskt", "European"],
    meat: ["Kött", "Meat"], fries: ["Pommes", "Fries"], bagel: ["Bagels", "Bagels"], vegan: ["Veganskt", "Vegan"],
    vegetarian: ["Vegetariskt", "Vegetarian"], buffet: ["Buffé", "Buffet"], afghan: ["Afghanskt", "Afghan"], nepalese: ["Nepalesiskt", "Nepalese"],
    dumplings: ["Dumplings", "Dumplings"], chocolate: ["Choklad", "Chocolate"], hawaiian: ["Hawaiiskt", "Hawaiian"], peruvian: ["Peruanskt", "Peruvian"]
  };
  var FL = {
    t: ["Avhämtning", "Takeaway"], T: ["Bara avhämtning", "Takeaway only"], d: ["Hemleverans", "Delivery"],
    o: ["Uteservering", "Outdoor seating"], v: ["Vegetariskt", "Vegetarian"], V: ["Helt vegetariskt", "All vegetarian"],
    n: ["Veganskt", "Vegan"], N: ["Helt veganskt", "All vegan"], g: ["Glutenfritt", "Gluten free"], h: ["Halal", "Halal"],
    w: ["Rullstolsvänligt", "Wheelchair access"], l: ["Delvis tillgängligt", "Limited access"]
  };

  function sv() { return !I || I.lang !== "en"; }
  function L(s, e) { return sv() ? s : e; }
  function esc(s) { return U && U.esc ? U.esc(s) : String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function O() { return window.OPPET || null; }
  function ico(n, cls) { try { return window.PNI && PNI.svg ? PNI.svg(n, "plc-i" + (cls ? " " + cls : "")) : ""; } catch (e) { return ""; } }
  // the app api: init(api) wins; else the app parts' exports on PN (app-core / app-net)
  function app() {
    if (A) return A;
    var P = window.PN;
    if (!P || !P.rpc) return null;
    return { LIVE: !!P.LIVE, rpc: P.rpc, parseData: P.parseData, authed: function () { return !!(P.s && P.s.authed); } };
  }
  function isDrink(p) { return !!(p && DRINK[p.type] && !p.place); }

  /* ---------- pure logic (unit tests: tests/unit/placeinfo.test.mjs) ---------- */
  function rowObj(r) {
    if (!Array.isArray(r)) return null;
    return { h: r[0] || "", c: r[1] || "", f: r[2] || "", u: r[3] || "", p: r[4] || "", s: r[5] || "" };
  }
  // "pizza;kebab" → "Pizza · Kebab" (max 3; an unknown value is shown as written, "_" → space)
  function cuisineLabel(c, max) {
    var out = [];
    String(c || "").split(";").forEach(function (k) {
      k = k.trim(); if (!k || out.length >= (max || 3)) return;
      var d = CU[k], t = d ? (sv() ? d[0] : d[1]) : k.replace(/_/g, " ").replace(/^./, function (x) { return x.toUpperCase(); });
      if (out.indexOf(t) < 0) out.push(t);
    });
    return out.length ? out.join(" · ") : "";
  }
  function median(a) {
    var s = a.filter(function (x) { return typeof x === "number" && isFinite(x) && x > 0; }).sort(function (x, y) { return x - y; });
    if (!s.length) return null;
    var m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  // kr = this bar's price, area = prices of the priced bars around (each bar once, may include this one) → {lvl 1..3, sym, med, n} | null
  function priceLevel(kr, area) {
    if (!(kr > 0) || !Array.isArray(area)) return null;
    var med = median(area), n = area.filter(function (x) { return x > 0; }).length;
    if (!med || n < PRICE_MIN_BARS) return null;
    var r = kr / med, lvl = r <= 0.9 ? 1 : r >= 1.1 ? 3 : 2;
    return { lvl: lvl, sym: ["$", "$$", "$$$"][lvl - 1], med: Math.round(med), n: n };
  }
  // OPPET.status result → "Öppet nu · stänger 22:00" / "Stängt · öppnar 11:00" (+ class)
  function hoursText(st) {
    if (!st || !st.known) return null;
    if (st.closedTonight) return { cls: "oh-shut", t: L("Stängt ikväll (rapporterat)", "Closed tonight (reported)") };
    if (st.open && st.always) return { cls: "oh-open", t: L("Öppet dygnet runt", "Open 24/7") };
    if (st.open) return { cls: st.closeIn <= 30 ? "oh-soon" : "oh-open", t: L("Öppet nu · stänger ", "Open now · closes ") + st.closeAt };
    if (st.opensAt == null) return { cls: "oh-shut", t: L("Stängt", "Closed") };
    var when = st.opensDay === 0 || (st.opensDay === 1 && st.opensIn < 720) ? st.opensAt :
      st.opensDay === 1 ? L("i morgon ", "tomorrow ") + st.opensAt : (sv() ? DSV : DEN)[st.opensDow] + " " + st.opensAt;
    return { cls: "oh-shut", t: L("Stängt · öppnar ", "Closed · opens ") + when };
  }
  function statusFor(place, info, ms) {
    var o = O(); if (!o) return null;
    var st = null;
    try { st = o.barStatus ? o.barStatus(place, ms) : null; } catch (e) { st = null; }
    if (!st && info && info.h) { var w = info.h.split("|"); if (w.length === 7) st = o.status(w, ms); }
    return st;
  }
  function webHref(u) { return !u ? "" : /^https?:\/\//i.test(u) ? u : "https://" + u; }
  // fixC P-25: a Swedish number as Swedes write it: "+4624010100" → "0240-101 00" (sv only; the tel: link keeps +46)
  var AC2 = /^(8)/, AC3 = /^(1[0136-9]|2[136]|3[1356]|4[0246]|54|6[03]|7[0236-9]|90)/;
  function telTxt(p) {
    var d = String(p || "").replace(/[^\d+]/g, "");
    if (!sv() || !/^\+46\d{6,10}$/.test(d)) return p;
    var n = d.slice(3), m = AC2.exec(n) || AC3.exec(n), ac = "0" + (m ? m[1] : n.slice(0, 3)), r = n.slice(ac.length - 1);
    var g = r.length === 5 ? [3, 2] : r.length === 6 ? [2, 2, 2] : r.length === 7 ? [3, 2, 2] : r.length === 8 ? [3, 3, 2] : [r.length], out = [], i = 0;
    g.forEach(function (k) { out.push(r.slice(i, i + k)); i += k; });
    return ac + "-" + out.join(" ");
  }
  function telHref(p) { return p ? "tel:" + String(p).replace(/[^\d+]/g, "") : ""; }

  /* ---------- data ---------- */
  function leafKey(lat, lng) {
    if (!ix || !ix.t || !Array.isArray(ix.b)) return null;
    var BL = ix.b[0], BW = ix.b[1], y = Math.floor(lat / BL), x = Math.floor(lng / BW), k = y + "_" + x, node = ix.t[k];
    var s = y * BL, w = x * BW, h = BL, wd = BW;
    for (var d = 0; d < 12 && Array.isArray(node); d++) {
      h /= 2; wd /= 2;
      var i = (lat >= s + h ? 2 : 0) + (lng >= w + wd ? 1 : 0);
      if (i >= 2) s += h;
      if (i % 2) w += wd;
      k += "-" + i; node = node[i];
    }
    return node === 1 ? k : null;
  }
  function getJSON(url, opt) { return fetch(url, opt).then(function (r) { if (!r.ok) throw new Error(url + " " + r.status); return r.json(); }); }
  function loadIndex() {
    if (!ixP) ixP = getJSON("./placeinfo/index.json", { cache: "no-cache" }).then(function (d) { ix = d; return d; }, function () { ix = null; return null; });
    return ixP;
  }
  function infoSync(place) {
    if (!place || !ix || !isFinite(place.lat)) return undefined;
    var k = leafKey(place.lat, place.lng);
    if (!k) return null;
    if (!tiles[k]) return undefined;
    return rowObj(tiles[k][String(place.id)]);
  }
  // → Promise<info | null>
  function info(place) {
    if (!place || !isFinite(place.lat) || !isFinite(place.lng)) return Promise.resolve(null);
    return loadIndex().then(function () {
      var k = leafKey(place.lat, place.lng);
      if (!k) return null;
      if (!tileP[k]) tileP[k] = getJSON("./placeinfo/" + k + ".json").then(function (d) { tiles[k] = d || {}; }, function () { tiles[k] = {}; });
      return tileP[k].then(function () { return rowObj(tiles[k][String(place.id)]); });
    });
  }
  var call = U.rpcCall(app, off, { authed: true, safe: true });   // missing RPC → off (util.js)
  function priceBox(p) { return Math.floor(p.lat / 0.2) + "_" + Math.floor(p.lng / 0.4); }
  function priceSync(place) {
    var b = prices[priceBox(place)]; if (!b) return null;
    var kr = b.byId[String(place.id)];
    return kr ? priceLevel(kr, b.list) : null;
  }
  // bar_prices_in around the bar (same RPC and rule as js/barinfo.js price tags; authed). → Promise<level | null>
  function price(place) {
    var a = app();
    if (!isDrink(place) || !a || !a.LIVE || off.bar_prices_in || !a.authed() || !isFinite(place.lat)) return Promise.resolve(null);
    var k = priceBox(place), b = prices[k];
    if (b && Date.now() - b.at < PRICE_TTL) return Promise.resolve(priceSync(place));
    if (!priceP[k]) {
      var c = { lat: Math.floor(place.lat / 0.2) * 0.2 + 0.1, lng: Math.floor(place.lng / 0.4) * 0.4 + 0.2 };
      priceP[k] = call("bar_prices_in", { p_s: c.lat - 0.2, p_w: c.lng - 0.4, p_n: c.lat + 0.2, p_e: c.lng + 0.4 }).then(function (r) {
        delete priceP[k];
        if (!r || r.error) { prices[k] = { at: Date.now(), byId: {}, list: [] }; return; }
        var list = a.parseData ? a.parseData(r.data) : r.data, byId = {}, krs = [];
        (Array.isArray(list) ? list : []).forEach(function (x) { if (x && x.bar_id != null && x.kr > 0) { byId[String(x.bar_id)] = +x.kr; krs.push(+x.kr); } });
        prices[k] = { at: Date.now(), byId: byId, list: krs };
      }, function () { delete priceP[k]; });
    }
    return priceP[k].then(function () { return priceSync(place); });
  }

  /* ---------- HTML ---------- */
  var DOT = '<i class="plc-dot" aria-hidden="true">·</i>';
  function cuisineHTML(i) {
    var c = i && cuisineLabel(i.c);
    return c ? '<span class="plc-cui">' + ico("food") + "<span>" + esc(c) + "</span></span>" : "";
  }
  function priceHTML(lv) {
    if (!lv) return "";
    var tip = L("Prisnivå: stor stark jämfört med orten (snitt ", "Price level: large beer vs the town (median ") + lv.med + " kr)";
    return '<span class="plc-pr plc-pr' + lv.lvl + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '">' + lv.sym + "</span>";
  }
  function hoursHTML(ht) { return ht ? '<span class="plc-oh ' + ht.cls + '">' + ico("clock") + "<span>" + esc(ht.t) + "</span></span>" : ""; }
  function chipsHTML(place, i) {
    if (!i || !i.f) return "";
    var out = [];
    i.f.split("").forEach(function (c) {
      if (!FL[c] || (c === "o" && place && place.outdoor)) return;   // a bar with outdoor = js/ute.js shows it already
      out.push('<span class="plc-chip" data-f="' + c + '">' + esc(sv() ? FL[c][0] : FL[c][1]) + "</span>");
    });
    return out.length ? '<div class="plc-chips">' + out.join("") + "</div>" : "";
  }
  function btnsHTML(i) {
    if (!i || (!i.u && !i.p)) return "";
    var b = "";
    if (i.u) b += '<a class="btn plc-btn plc-web" href="' + esc(webHref(i.u)) + '" target="_blank" rel="noopener nofollow">' + ico("globe") + "<span>" + esc(L("Webbplats", "Website")) + "</span></a>";
    if (i.p) b += '<a class="btn plc-btn plc-tel" href="' + esc(telHref(i.p)) + '">' + ico("phone") + "<span>" + esc(L("Ring ", "Call ") + telTxt(i.p)) + "</span></a>";
    return '<div class="plc-btns">' + b + "</div>";
  }
  function srcHTML(i) {
    return '<div class="plc-src">Data: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">&copy; OpenStreetMap</a>' +
      (i && i.s ? ' · <a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noopener">Overture Maps</a>' : "") + "</div>";
  }
  // The popup line under the title. withHours: false when js/barinfo.js shows the hours already.
  function lineInner(place, i, lv, withHours) {
    return [cuisineHTML(i), priceHTML(lv), withHours && !isDrink(place) ? hoursHTML(hoursText(statusFor(place, i))) : ""].filter(Boolean).join(DOT);
  }
  function barinfoHasHours(place) { try { var o = O(); return !!(o && o.barStatus && o.barStatus(place)); } catch (e) { return false; } }
  function lineHTML(place, i, lv) {
    var inner = lineInner(place, i, lv, !barinfoHasHours(place));
    return '<div class="ev-line plc-line" data-plc-line="' + esc(place.id) + '"' + (inner ? "" : " hidden") + ">" + inner + "</div>";
  }
  function moreInner(place, i) { return i ? chipsHTML(place, i) + btnsHTML(i) + srcHTML(i) : ""; }
  function moreHTML(place, i) {
    var inner = moreInner(place, i);
    return '<div class="plc-more" data-plc-more="' + esc(place.id) + '"' + (inner ? "" : " hidden") + ">" + inner + "</div>";
  }
  // Full card (any container): cuisine + $ / hours row + chips + buttons + source.
  function cardInner(place, i, lv) {
    var top = [cuisineHTML(i), priceHTML(lv)].filter(Boolean).join(DOT), oh = hoursHTML(hoursText(statusFor(place, i)));
    if (!top && !oh && !i) return "";
    return (top ? '<div class="plc-top">' + top + "</div>" : "") + (oh ? '<div class="plc-hours">' + oh + "</div>" : "") + moreInner(place, i);
  }
  function each(sel, fn) { try { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); } catch (e) {} }
  function attr(id) { return '"' + String(id).replace(/["\\]/g, "") + '"'; }
  function fill(place, i) {
    each("[data-plc-line=" + attr(place.id) + "]", function (el) { var h = lineInner(place, i, null, !barinfoHasHours(place)); el.innerHTML = h; el.hidden = !h; });
    each("[data-plc-more=" + attr(place.id) + "]", function (el) { var h = moreInner(place, i); el.innerHTML = h; el.hidden = !h; });
  }

  /* ---------- API ---------- */
  function load(place) {
    return Promise.all([info(place), price(place)]).then(function (r) { return { info: r[0], price: r[1] }; }, function () { return { info: null, price: null }; });
  }
  // render(place, el): fills el with the full card (async; resolves with the data). place = {id, lat, lng, type, place?, outdoor?}
  function render(place, el) {
    if (!el || !place) return Promise.resolve(null);
    css();
    el.classList.add("plc-card");
    return load(place).then(function (d) {
      var h = cardInner(place, d.info, d.price);
      el.innerHTML = h; el.hidden = !h;
      return d;
    });
  }
  // popupHTML(bar): the bar sheet parts (sync); a tile / price not loaded yet fills the same nodes a moment later.
  function popupHTML(place) {
    if (!place || place.id == null || place.arena || !(place.place || DRINK[place.type])) return "";
    css();
    var i = infoSync(place);
    if (i === undefined) info(place).then(function (d) { fill(place, d); }, function () {});
    return lineHTML(place, i || null, null) + moreHTML(place, i || null) + tapSlot(place);
  }
  /* ---------- I-132: På kran ---------- */
  var tapIx = null, tapIxP = null;
  function tapIndex() {
    if (tapIx) return Promise.resolve(tapIx);
    if (!tapIxP) tapIxP = getJSON("./data/beer/taps.json").then(function (d) { tapIx = d && d.bars ? d.bars : {}; return tapIx; }, function () { tapIx = {}; return tapIx; });
    return tapIxP;
  }
  function tapSlot(place) {
    if (!isDrink(place)) return "";
    var id = String(place.id);
    tapIndex().then(function (ix) { var e = ix[id]; if (e && (e.length || (e.beers && e.beers.length))) setTimeout(function () { tapFill(id, 0); }, 0);
      // sweepB3: a card that is redrawn after its first paint (the map jump / sweepG "card at once") loses the slot: look again for a card without one
      [1200, 3000, 6000].forEach(function (ms) { setTimeout(function () { if (tapCard(id)) tapFill(id, 0); }, ms); });
    });
    return "";
  }
  // G12 (coordfix): the slot is made for the card that has NO slot yet (a stale card with the same id is skipped), and every "not ready yet"
  // case retries (card not mounted, no action row yet, PN.beerlib not loaded) for about 8 s. Before: one early return lost the row for good on a slow runner.
  function tapCard(id) {
    var marks = document.querySelectorAll("[data-plc-more=" + attr(id) + "]");
    for (var i = 0; i < marks.length; i++) { var bs = marks[i].closest(".bs"); if (bs && !bs.querySelector("[data-plc-tap]")) return bs; }
    return null;
  }
  function tapFill(id, n) {
    var bs = tapCard(id), at = bs && (bs.querySelector(":scope > .pn-bs-photos") || [].slice.call(bs.querySelectorAll(":scope > .sa-evl, :scope > .pn-bs-hero")).pop() || bs.querySelector(".pp-act"));   // R-25: under the people and tonight's event
    if (!bs || !at || !at.parentNode || !window.PN || !PN.beerlib) {
      var marks = document.querySelectorAll("[data-plc-more=" + attr(id) + "]"), done = marks.length > 0 && !bs && Array.prototype.every.call(marks, function (m) { var c = m.closest(".bs"); return !c || c.querySelector("[data-plc-tap]"); });
      if (!done && n < 40) setTimeout(function () { tapFill(id, n + 1); }, 200);   // the card is drawn a moment after popupHTML
      return;
    }
    var slot = document.createElement("section"); slot.setAttribute("data-plc-tap", id); slot.hidden = true;
    at.after(slot);
    PN.beerlib().then(function (B) { return B.tapRow(slot, id); }).then(function (shown) { if (!shown) slot.remove(); }, function () { slot.remove(); });
  }
  var CSS = ".plc-line{justify-content:flex-start;flex-wrap:wrap;gap:4px 6px;font-size:var(--fs-14,14px);line-height:1.3}" +
    ".plc-line[hidden],.plc-more[hidden],.plc-card[hidden]{display:none}.plc-dot{font-style:normal;opacity:.5}" +
    ".plc-i{width:16px;height:16px;flex:0 0 16px;vertical-align:-3px}.plc-cui,.plc-oh{display:inline-flex;align-items:center;gap:4px}" +
    ".plc-pr{font-weight:700;letter-spacing:1px;color:var(--ds-amber-t,#ffd23f)}.plc-oh.oh-open{color:var(--ds-green,#7bd88f)}" +
    ".plc-oh.oh-soon{color:var(--ds-amber-t,#ffd23f)}.plc-oh.oh-shut{color:var(--ds-muted,#a7b0ac)}" +
    ".plc-top,.plc-hours{font-size:var(--fs-14,14px);line-height:1.4;margin:0 0 6px;display:flex;flex-wrap:wrap;align-items:center;gap:4px 6px}" +
    ".plc-chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.plc-chip{font-size:13px;line-height:1.2;padding:4px 10px;border-radius:var(--ds-r-pill,999px);" +
    "border:1px solid var(--ds-border,rgba(255,255,255,.12));background:var(--ds-raised,rgba(255,255,255,.04));color:var(--ds-text-2,#dfe3e0)}" +
    ".plc-btns{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.plc-btn{flex:1 1 auto;min-height:44px;display:inline-flex;align-items:center;" +
    "justify-content:center;gap:6px;text-decoration:none;margin:0;overflow-wrap:anywhere}.plc-btn .plc-i{width:18px;height:18px}" +
    ".plc-src{font-size:12px;color:var(--ds-muted,#a7b0ac);margin-top:4px}.plc-src a{color:inherit}";
  function css() {
    try {
      if (!document.head || document.getElementById("placecard-css")) return;
      var st = document.createElement("style"); st.id = "placecard-css"; st.textContent = CSS; document.head.appendChild(st);
    } catch (e) {}
  }

  /* ---------- R-25: three facts, then the buttons, then one list of people ---------- */
  function kid(p, sel) { for (var c = p && p.firstElementChild; c; c = c.nextElementSibling) if (c.matches(sel)) return c; return null; }
  function kids(p, sel) { return [].filter.call(p.children, function (c) { return c.matches(sel); }); }
  function mk(tag, cls, html) { var e = document.createElement(tag); e.className = cls; if (html != null) e.innerHTML = html; return e; }
  var ADD = function () { return L("Lägg till", "Add"); }, UNK = function () { return L("Okänt", "Unknown"); };
  // → { l: label, v: value ("" = unknown), c: class, say: what a tap does }
  function hoursFact(bar, bs) {
    var o = O(), st = null; try { st = o && o.barStatus ? o.barStatus(bar) : null; } catch (e) { st = null; }
    var more = !!bs.querySelector(".bi-info"), say = more ? L("Visa öppettiderna", "Show the opening hours") : "";
    var f = function (l, v, c) { return { k: "hours", l: l, v: v, c: c || "", say: say }; };
    if (!st || !st.known) return { k: "hours", l: L("Öppettider", "Hours"), v: "", c: "", say: bs.querySelector('[data-hva="fix"]') ? L("Lägg till öppettider", "Add the opening hours") : "" };
    if (st.closedTonight) return f(L("Ikväll", "Tonight"), L("Stängt", "Closed"), "pn-bf-shut");
    if (st.open && st.always) return f(L("Öppet", "Open"), L("Dygnet runt", "24 hours"));
    if (st.open) return f(L("Öppet till", "Open until"), st.closeAt, st.closeIn <= 30 ? "pn-bf-warn" : "");
    if (st.opensAt == null) return f(L("Just nu", "Right now"), L("Stängt", "Closed"), "pn-bf-shut");
    var near = st.opensDay === 0 || (st.opensDay === 1 && st.opensIn < 720);
    return f(L("Stängt till", "Closed until"), (near ? "" : (sv() ? DSV : DEN)[st.opensDow] + " ") + st.opensAt, "pn-bf-shut");
  }
  function priceFact(id, bs) {
    var c = window.BARINFO && window.BARINFO._cache && window.BARINFO._cache[id], p = c && c.d && c.d.prices && c.d.prices.stor;
    return { k: "price", l: L("Stor stark", "Large beer"), v: p && p.kr > 0 ? Math.round(p.kr) + " kr" : "", c: "", wait: !c,
      say: bs.querySelector('[data-bia="price"]') ? L("Rapportera pris", "Report the price") : "" };
  }
  function queueFact(id, bs) {
    var s = null; try { s = window.BARSPLUS && window.BARSPLUS.status ? window.BARSPLUS.status()[id] : null; } catch (e) { s = null; }
    var v = s && { none: L("Ingen", "None"), short: L("Kort", "Short"), long: L("Lång", "Long") }[s.queue];
    return { k: "queue", l: L("Kö", "Queue"), v: v || "", c: v ? "pn-bf-q-" + s.queue : "", say: bs.querySelector("[data-bpq]") ? L("Rapportera kön", "Report the queue") : "" };
  }
  function factHTML(f) {
    var b = f.v ? esc(f.v) : f.wait ? "…" : esc(f.say ? ADD() : UNK());
    var inner = "<small>" + esc(f.l) + "</small><b>" + b + "</b>", cls = "pn-bf-t " + (f.v ? f.c : "pn-bf-none");
    if (!f.say) return '<div class="' + cls + '">' + inner + "</div>";
    return '<button type="button" class="' + cls + '" data-bf="' + f.k + '" aria-label="' + esc(f.l + ": " + (f.v || UNK()) + ". " + f.say) + '">' + inner + "</button>";
  }
  function factsHTML(bar, bs) { var id = String(bar.id); return factHTML(hoursFact(bar, bs)) + factHTML(priceFact(id, bs)) + factHTML(queueFact(id, bs)); }
  function smooth(e, block) {
    var rm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (e) setTimeout(function () { try { e.scrollIntoView({ block: block || "center", behavior: rm ? "auto" : "smooth" }); } catch (x) {} }, 60);
  }
  function factTap(k, bs) {
    var press = bs.querySelector(k === "price" ? '[data-bia="price"]' : k === "hours" && !bs.querySelector(".pn-bf-t:first-child:not(.pn-bf-none)") ? '[data-hva="fix"]' : null || "#none");
    if (press) { press.click(); return; }
    var d = bs.querySelector('details[data-fold="' + (k === "queue" ? "bp" : "mer") + '"]'); if (!d) return;
    d.open = true;
    smooth(d.querySelector(k === "queue" ? ".bp-qs" : ".bi-info"), k === "queue" ? "center" : "start");
  }
  // one list of people: a friend row says when they came (check-in or first pin here), never how many drinks; first here = first
  function came(bar, list) {
    var t = {}, cis = [], add = function (n, at) { n = String(n || "").trim(); var d = Date.parse(at); if (n && isFinite(d) && (!t[n] || d < t[n])) t[n] = d; };
    (list || []).forEach(function (b) { if (b && b.friend_name && !b.is_mine) add(b.friend_name, b.created_at); });
    try { cis = window.PNCROWD.cisAt(bar, window.PN.s.checkins || []); } catch (e) { cis = []; }
    cis.forEach(function (c) { if (c && c.is_friend && !c.is_mine) add(c.name, c.created_at); });
    return t;
  }
  function people(bs, hero, bar, list) {
    var box = kid(hero, ".pn-bs-frs"), rows = box ? kids(box, ".pn-bs-fr2") : [], t = came(bar, list), meter = kid(bs, ".pn-meter") || kid(hero, ".pn-meter");
    var more = box && kid(box, ".pn-bs-more"), hidden = more ? parseInt(more.textContent.replace(/\D+/g, ""), 10) || 0 : 0;
    if (more) more.remove();
    rows.forEach(function (r) {
      var b = r.querySelector(".pn-bs-ft > b"), s = r.querySelector(".pn-bs-fs"), at = b && t[b.textContent.trim()]; if (!s || !at) return;
      r._at = at;
      s.textContent = L("Kom ", "Came ") + (window.U && U.timeHM ? U.timeHM(new Date(at).toISOString()) : ""); s.removeAttribute("aria-label");
    });
    rows.sort(function (a, b) { return (a._at || Infinity) - (b._at || Infinity); }).forEach(function (r) { box.appendChild(r); });
    // everybody else = the last row of the same card (the "Folk här" fold: its wall and its taps stay)
    var d = bs.querySelector('details.pp-fold[data-fold="here"]'), me = (list || []).some(function (b) { return b && b.is_mine; });
    if (d) {
      var n = meter ? +meter.getAttribute("data-n") || (list || []).length : (list || []).length, rest = Math.max(n, (list || []).length) - rows.length - (me ? 1 : 0);
      var sum = d.querySelector("summary"), num = !!meter;   // no number below 3 people (gw): then the row says "Folk här"
      if (rest <= 0 && rows.length && !hidden) d.remove();
      else {
        var w = L("- En Två Tre Fyra Fem Sex Sju Åtta Nio Tio Elva Tolv", "- One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve").split(" ")[rest] || String(rest), alone = rest <= 0;
        var ti = !num || alone ? (alone && me ? L("Du är här", "You are here") : L("Folk här", "People here")) : rows.length ? w + L(" till", " more") : w + L(" här", " here");
        var su = alone && me ? L("Dina vänner ser det", "Your friends see it") : hidden ? L("Vänner och andra", "Friends and others") : L("Inte i dina grupper", "Not in your groups");
        sum.innerHTML = '<span class="pn-bp-n" aria-hidden="true">' + (num && !alone ? "+" + rest : ico(alone ? "user" : "users")) + '</span><span class="pn-bp-t"><span class="pp-sec-h">' + esc(ti) + "</span><small>" + esc(su) +
          '</small></span><span class="pf-chev" aria-hidden="true">›</span>';
        d.classList.add("pn-bp-rest"); hero.appendChild(d);
      }
    }
    if (meter) hero.before(meter);
    else if (hero.querySelector(".pn-bs-fr2, .pn-bp-rest")) hero.before(mk("h3", "pn-bp-h", esc(L("Här nu", "Here now"))));
  }
  // tonight's event: when, who goes, "Jag går" (js/evsheet.js owns the state). An event it does not know keeps its old row.
  function evRow(row) {
    var E = window.EVSHEET, b = row.querySelector("[data-evgo]"), id = b ? b.getAttribute("data-evgo") : row.getAttribute("data-bfev"), x = E && E.brief ? E.brief(id) : null;
    if (!x) return;
    row.setAttribute("data-bfev", id); row.classList.add("pn-bf-ev", "area-event");
    row.innerHTML = '<button type="button" class="pn-bf-evo" data-bfevo="' + esc(id) + '"><span class="pn-bf-evi" aria-hidden="true">' + x.icon + '</span><span class="pn-bf-evt"><b>' + esc(x.title) + " " + esc(x.time) +
      "</b><small>" + esc([x.day, x.who].filter(Boolean).join(" · ")) + "</small></span></button>" + (x.can ? '<button type="button" class="evs-gar' + (x.mine ? " evs-on" : "") + '" data-bfevg="' + esc(id) + '" aria-pressed="' + !!x.mine +
      '" aria-label="' + esc(L("Jag går", "I'm going") + ": " + x.title) + '">' + (x.mine ? ico("check") : "") + "<span>" + esc(L("Jag går", "I'm going")) + "</span></button>" : "");
  }
  var cards = {};   // bar id → the bar of the open card (live() needs the same row that the card was drawn with)
  function arrange(html, bar, list) {
    try {
      if (!bar || bar.id == null || bar.arena) return html;
      var tp = document.createElement("template"); tp.innerHTML = html;
      var bs = tp.content.firstElementChild, head = bs && kid(bs, ".bs-head"); if (!head || !bs.classList.contains("pn-bs7") || bs.hasAttribute("data-bfid")) return html;
      css(); bs.setAttribute("data-bfid", String(bar.id)); cards[String(bar.id)] = bar;
      var hero = kid(bs, ".pn-bs-hero"), act = kid(bs, ".pp-act"), care = kid(bs, ".pp-care1"), at = head;
      var put = function (e) { if (e) { at.after(e); at = e; } };
      if (isDrink(bar)) {
        bs.classList.add("pn-bf-on");
        var oh = head.querySelector(".bs-meta .pn-bs-oh"), prev = oh && oh.previousSibling, next = oh && oh.nextSibling;   // the hours are the first fact now
        if (oh) { if (prev && prev.nodeType === 3 && /^\s*·\s*$/.test(prev.nodeValue)) prev.remove(); else if (next && next.nodeType === 3 && /^\s*·\s*$/.test(next.nodeValue)) next.remove(); oh.remove(); }
        put(mk("div", "pn-bf", factsHTML(bar, bs)));
        var food = kid(bs, ".plc-line"), inf = kid(bs, ".pn-bs-info"); if (food && inf) inf.insertBefore(food, inf.firstChild);
      } else put(kid(bs, ".plc-line"));
      put(act); put(care);
      if (!hero) hero = mk("div", "pn-bs-hero");
      var ic = kid(hero, ".bs-icons"); if (ic) ic.remove();   // king, owner, dance floor and queue: each has its own words in the card
      put(hero); people(bs, hero, bar, list); if (!hero.children.length) { at = hero.previousElementSibling; hero.remove(); }
      kids(bs, ".sa-evl").forEach(function (e) { evRow(e); put(e); });
      kids(bs, ".ev-line:not(.sa-evl):not(.plc-line)").forEach(function (e) { if (!e.classList.contains("pn-bs-photos")) put(e); });
      put(kid(bs, ".pn-bs-photos"));
      var folds = kid(bs, ".pp-folds:not(.pn-bs-folds2)"); if (folds && !folds.children.length) folds.remove();
      setTimeout(watch, 0);
      return bs.outerHTML;
    } catch (e) { return html; }
  }
  // the modules repaint their own nodes (barinfo: the price answer; hoursvote: new hours): the facts follow
  function live(root) {
    [].forEach.call(root.querySelectorAll(".bs[data-bfid]"), function (bs) {
      var box = kid(bs, ".pn-bf"), id = bs.getAttribute("data-bfid"), bar = box && cards[id]; if (!bar) return;
      var h = factsHTML(bar, bs); if (box._h !== h) { if (box._h !== undefined || box.innerHTML !== h) box.innerHTML = h; box._h = h; }
    });
  }
  function onCard(e) {
    var t = e.target && e.target.closest ? e.target : null, bs = t && t.closest(".bs[data-bfid]"), x; if (!bs) return;
    if ((x = t.closest("[data-bf]"))) { e.stopPropagation(); factTap(x.getAttribute("data-bf"), bs); }
    else if ((x = t.closest("[data-bfevg]"))) { e.stopPropagation(); window.EVSHEET.go(x.getAttribute("data-bfevg")); }
    else if ((x = t.closest("[data-bfevo]"))) { e.stopPropagation(); x = x.getAttribute("data-bfevo"); try { window.PN.map.closePopup(); } catch (z) {} window.EVSHEET.openDetail(x); }
  }
  function watch() {
    each(".leaflet-popup:has(.bs[data-bfid])", function (root) {
      live(root); if (root._bfOn) return; root._bfOn = true;
      root.addEventListener("click", onCard);
      var tm = 0; new MutationObserver(function () { clearTimeout(tm); tm = setTimeout(function () { live(root); }, 40); }).observe(root, { childList: true, subtree: true });
    });
  }
  if (window.addEventListener) window.addEventListener("pn:evgo", function () { each(".bs[data-bfid] > .sa-evl", evRow); });
  function hook() {
    var P = window.PNDS; if (!P || !P.barSheet) return false;
    if (P.barSheet._r25) return true;
    var b0 = P.barSheet, f = function (html, bar, list) { return arrange(b0.call(this, html, bar, list), bar, list); };
    for (var k in b0) if (Object.prototype.hasOwnProperty.call(b0, k)) f[k] = b0[k];   // keep the marks of barcard / walktime / barinfo
    f._r25 = true; P.barSheet = f; return true;
  }
  // after the other wraps (barcard.js, walktime.js, barinfo.js): they work on the old order, this one is the last
  (function late() { if (!window.setInterval) return; var n = 0, iv = window.setInterval(function () { if ((document.readyState !== "loading" && hook()) || ++n > 80) window.clearInterval(iv); }, 120); })();

  if (window.PN) PN.placecard = {
    render: render, popupHTML: function (bar) { try { return popupHTML(bar); } catch (e) { return ""; } },
    lineHTML: lineHTML, moreHTML: moreHTML, info: info, price: price,
    init: function (api) { A = api || null; },
    // pure helpers (tests)
    cuisineLabel: cuisineLabel, priceLevel: priceLevel, hoursText: hoursText, median: median, rowObj: rowObj, webHref: webHref, telHref: telHref,
    _leafKey: function (lat, lng, index) { if (index) ix = index; return leafKey(lat, lng); },
    _reset: function () { A = null; ix = null; ixP = null; tiles = {}; tileP = {}; prices = {}; priceP = {}; off = {}; tapIx = null; tapIxP = null; }
  };
})();
