/* PintsNow — BEERLIB: the beer library (owner I-132, lane beerui, 19 Nov 2026; placement "C + parts of B", owner default A24).
   Loaded on demand by PN.beerlib() (js/barsearch.js) when the Öl tab, a favourite, a bar tap list or a beer tip needs it.
   This file: data (docs/data/beer/*.json, scripts/beer/build-data.mjs), the server layer, favourites + my rating, small
   builders, the Öl tab of Sök, the DM picker and the chat card. js/beerlib-pages.js adds the style page, the beer page and
   "Tipsa en vän". CSS: docs/beerlib.css.
   Server (supabase/migrations/0526_beer_library.sql, applied by the coordinator): beerlib_* RPCs. A missing RPC (PGRST202) or no
   session = "local": favourites and my rating stay on this phone (localStorage), reviews and averages are hidden, nothing breaks.
   Rules: no "beers tried" count, no badge, no goal, no "top rated" list, no "strongest first" sort (alphabetical / style / taste only).
   Store builds (window.OLNU_STORE): the same library; it has no celebration at all (no sound, no confetti). One text pop-up per tap.
   Photos: Open Food Facts, CC BY-SA; every photo shows its credit. Style pictures and texts: our own.
   Lane beer2: the browse list shows only beers with a photo and a real name (search finds all), aliases of duplicate beers,
   chatCards / chatPick for group + event chats (js/gpage.js), friendFavs for the person card (js/profilecard.js), the "Om data" link.
   Lane bmui (I-160 BM-ui, ux-review BM-04/06/07/09/14/19): data = core.json (5 100 beers, country, OFF photo keys) + country
   chunks c/<cc>.json on demand + the server search beer_search (0552) when the phone has few hits. find() = one ranked search
   (EAN, exact, word start, brewery, country, style, typo help "Menade du"). The Öl tab top: "Mina öl" (my beer now, favourites,
   my last picks), 4 browse tiles (Här ikväll, Stilar, Länder, Bryggerier), Smak, "Saknas en öl?" (PN.beeradd, lane bmadd2). */
(function () {
  "use strict";
  var W = window, D = document;
  var BASE = "./data/beer/", FAV_N = 3, LS_FAV = "olnu.beer.favs", LS_RATE = "olnu.beer.rate", LS_UP = "olnu.beer.favUp";
  var data = null, dataP = null, srv = { off: null, find: false }, favs = null, favP = null, uid = 0;
  var subs = [];

  function tl(sv, en) { return W.I18N && W.I18N.lang === "en" ? en : sv; }
  function en() { return !!(W.I18N && W.I18N.lang === "en"); }
  function ic(n, c) { try { return W.PNI && W.PNI.svg ? W.PNI.svg(n, c || "") : ""; } catch (e) { return ""; } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function mk(tag, cls, html) { var e = D.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function lsGet(k, d) { try { var v = JSON.parse(W.localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { W.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function toast(t, o) { try { if (W.PN && PN.toast) PN.toast(t, o || {}); } catch (e) {} }
  function norm(s) {
    return String(s == null ? "" : s).toLowerCase().replace(/æ/g, "ae").replace(/ø/g, "o").normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, " ").trim();
  }
  function num(x, d) { var s = (Math.round(x * 10) / 10).toFixed(d == null ? 1 : d); return en() ? s : s.replace(".", ","); }
  function numT(x) { return num(x, x % 1 ? 1 : 0); }
  // no break before %. Lane beerlist (24 Nov): an alcohol-free beer always SAYS it ("Alkoholfri 0,0 %"): "A ship full of IPA" is the
  // alcohol-free bottle but showed "IPA (amerikansk) · 0,0 %", which read like a normal IPA with a wrong number. A number only
  // when it fits the mark (alcohol-free 0–0,5 %, else 0,6–16 %); scripts/beer/checks.mjs keeps the data clean, this is the second lock.
  function abvText(b) {
    var a = b.abv, ok = typeof a === "number" && isFinite(a) && (b.af ? a >= 0 && a <= 0.5 : a >= 0.6 && a <= 16);
    var w = b.af ? tl("Alkoholfri", "Alcohol-free") : "";
    return ok ? (w ? w + " " : "") + num(a) + "\u00a0%" : w;
  }
  function dayText(iso) { var t = Date.parse(iso || ""); if (!isFinite(t)) return ""; try { return new Date(t).toLocaleDateString(en() ? "en-GB" : "sv-SE", { day: "numeric", month: "short" }); } catch (e) { return ""; } }

  /* ---------- taste groups (the chips) = groups of the styles' taste tags ---------- */
  var FL = [
    ["frisk", "Frisk", "Crisp", "--bl-f-fresh", ["crisp", "dry"]],
    ["besk", "Besk", "Bitter", "--bl-f-bitter", ["bitter", "hoppy", "piney"]],
    ["fruktig", "Fruktig", "Fruity", "--bl-f-fruit", ["fruity", "citrus", "tropical", "dark-fruit"]],
    ["maltig", "Maltig", "Malty", "--bl-f-malt", ["malty", "bready", "caramel", "toffee", "nutty"]],
    ["rostad", "Rostad", "Roasty", "--bl-f-roast", ["roasty", "coffee", "chocolate", "smoky"]],
    ["syrlig", "Syrlig", "Sour", "--bl-f-sour", ["sour", "funky", "salty"]],
    ["sot", "Söt", "Sweet", "--bl-f-sweet", ["sweet", "creamy"]],
    ["kryddig", "Kryddig", "Spicy", "--bl-f-spice", ["spicy", "herbal", "floral"]]
  ];
  var FLK = {}; FL.forEach(function (f) { FLK[f[0]] = f; });
  function flName(k) { var f = FLK[k]; return f ? (en() ? f[2] : f[1]) : k; }
  function tagGroup(t) { for (var i = 0; i < FL.length; i++) if (FL[i][4].indexOf(t) >= 0) return FL[i][0]; return null; }
  function styleScore(st, g) { var f = FLK[g]; return f ? st.tags.filter(function (t) { return f[4].indexOf(t) >= 0; }).length : 0; }
  function styleGroups(st) {
    var c = {}; st.tags.forEach(function (t) { var g = tagGroup(t); if (g) c[g] = (c[g] || 0) + 1; });
    return Object.keys(c).sort(function (a, b) { return c[b] - c[a]; });
  }
  function dot(g) { var f = FLK[g]; return f ? '<i class="bl-dot" style="--c:var(' + f[3] + ')" aria-hidden="true"></i>' : ""; }

  /* ---------- data ---------- */
  function getJSON(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); }); }
  function load() {
    if (data) return Promise.resolve(data);
    if (dataP) return dataP;
    // lane bmui: core.json (all 1 245 old rows + the best others, same ids) ; the old beers.json only when core.json fails
    var beersP = getJSON(BASE + "core.json").catch(function () { return getJSON(BASE + "beers.json"); });
    dataP = Promise.all([getJSON(BASE + "styles.json"), beersP]).then(function (r) {
      var s = r[0], b = r[1], d = { styles: s.styles || [], tags: s.tags || {}, fam: s.families || {}, glasses: s.glasses || {}, st: {}, beers: [], byId: {}, src: b.src || "",
        got: {} };   // got = country chunks already added
      d.styles.forEach(function (x) { x.tags = x.tags || []; x._n = norm(x.sv + " " + x.en + " " + x.id.replace(/-/g, " ")); d.st[x.id] = x; });
      data = d; addRows(b);
      mineRows();
      return d;
    });
    dataP.catch(function () { dataP = null; });
    return dataP;
  }
  // rows of a file (cols + rows + alias): core.json, a country chunk. A row we have already keeps its first copy.
  function addRow(o) {
    if (!o.id || !o.name || data.byId[o.id]) return null;
    o.id = String(o.id); o._nm = norm(o.name); o._br = norm(o.brewery || ""); o._n = (o._nm + " " + o._br).trim();
    if (o.country) o.country = String(o.country).toUpperCase();
    if (o._br) { var nm1 = data.brn || (data.brn = {}), k1 = o._br.replace(/ /g, ""); o.brewery = nm1[k1] = nm1[k1] || o.brewery; o._br = norm(o.brewery); o._n = (o._nm + " " + o._br).trim(); }   // one brewery, one spelling (the first seen): not "Brutal Brewing" and "Brutal brewing", not "A. Le Coq" and "A.LeCoq"
    data.beers.push(o); data.byId[o.id] = o; return o;
  }
  function addRows(b) {
    var C = b.cols || [], n = 0;
    (b.rows || []).forEach(function (row) { var o = {}; C.forEach(function (c, i) { o[c] = row[i]; }); if (addRow(o)) n++; });
    var al = b.alias || {};   // a duplicate beer (beer2 data pass): old chat tips and favourites still find the kept one
    Object.keys(al).forEach(function (a) { var k = data.byId[String(al[a])]; if (k && !data.byId[a]) data.byId[a] = k; });
    return n;
  }
  // a server row (beer_search 0552 / user_beer_search 0553: {id, n, b, s, c, a, af, p, i, cr, src}) as a library row
  function srvRow(r) {
    if (!r || typeof r.id !== "string" || !/^[0-9A-Za-z_-]{1,40}$/.test(r.id) || !r.n) return null;
    var st = data.st[r.s] ? r.s : "", k = KINDS.indexOf(r.s) >= 0 ? r.s : "";
    return addRow({ id: r.id, name: String(r.n).slice(0, 120), brewery: r.b || "", style: st, kind: k, conf: st ? 2 : 0, abv: typeof r.a === "number" ? r.a : null,
      af: r.af ? 1 : 0, photo: r.p === 1 && /^[0-9]{8,14}$/.test(r.id) ? 1 : 0, img: r.p === 2 && /^[a-z0-9_.]{1,40}$/i.test(r.i || "") ? r.i : "", credit: r.cr || "",
      group: 5, nn: 0, country: /^[A-Za-z]{2}$/.test(r.c || "") ? r.c : null, src: r.src || "off" });
  }
  // beers I added on this phone (js/beeradd.js, lane bmadd2): usable at once in the search and the history
  function mineRows() { try { var A2 = W.PN && W.PN.beeradd; if (A2 && A2.mine) A2.mine().forEach(function (r) { srvRow({ id: r.id, n: r.n, b: r.b, s: r.s, c: r.c, src: "user" }); }); } catch (e) {} }
  function styleName(id) { var s = data && data.st[id]; return s ? (en() ? s.en : s.sv) : ""; }
  function oneLine(st) { var t = en() ? st.text_en : st.text_sv; var m = String(t || "").match(/^[^.!?]+[.!?]/); return m ? m[0] : t || ""; }
  function beerStyle(b) { return b && b.style && data ? data.st[b.style] || null : null; }
  function styleLine(b) {
    var s = styleName(b.style), a = abvText(b), out = [];
    if (s) out.push(s + (b.conf < 3 ? " " + tl("(gissning)", "(guess)") : ""));
    if (s && b.style === "alkoholfri" && b.af) a = a.replace(tl("Alkoholfri", "Alcohol-free"), "").trim();   // not "Alkoholfri öl · Alkoholfri"
    if (a) out.push(a);
    return out.join(" · ");
  }

  /* ---------- pictures ---------- */
  function styleImg(id, alt) { return '<img src="' + BASE + "styles/" + esc(id) + '.svg" alt="' + esc(alt || "") + '" loading="lazy" decoding="async">'; }
  // OFF photo of a core row (bmdata: img key; https://images.openfoodfacts.org/images/products/{code 3/3/3/rest}/{img}.<size>.jpg)
  function offUrl(b, big) {
    var c = String(b.id), path = c.length > 8 ? c.slice(0, 3) + "/" + c.slice(3, 6) + "/" + c.slice(6, 9) + "/" + c.slice(9) : c;
    return "https://images.openfoodfacts.org/images/products/" + path + "/" + encodeURIComponent(b.img) + (big ? ".400" : ".200") + ".jpg";
  }
  function hasPic(b) { return !!(b && (b.photo || (b.img && /^[0-9]{8,14}$/.test(b.id)))); }
  function photoUrl(b, big) { return b.photo ? BASE + "img/" + encodeURIComponent(b.id) + ".jpg" : offUrl(b, big); }
  // the beer's photo (lazy) or its style picture; a broken photo falls back to the style picture
  function pic(b, cls) {
    var st = beerStyle(b), big = /\bbl-big\b/.test(cls || ""), alt = big ? b.name : "";   // BM-18: the beer page photo says the beer's name
    // I-142: the big picture (cls "bl-big") gets a blurred copy of the same file behind it (one download: same URL)
    var bg = big && hasPic(b) ? '<img class="bl-pic-bg" src="' + photoUrl(b, big) + '" alt="" aria-hidden="true" decoding="async">' : "";
    if (hasPic(b)) return '<span class="bl-pic ph ' + (cls || "") + '">' + bg + '<img src="' + photoUrl(b, big) + '" alt="' + esc(alt) + '" loading="lazy" decoding="async"' +
      (b.photo ? "" : ' referrerpolicy="no-referrer"') + ' data-bl-st="' + esc(st ? st.id : "") + '"></span>';
    if (st) return '<span class="bl-pic ' + (cls || "") + '">' + styleImg(st.id, "") + "</span>";
    return '<span class="bl-pic ' + (cls || "") + '" aria-hidden="true">' + ic("beer") + "</span>";
  }
  function fixPics(root) {
    [].forEach.call(root.querySelectorAll("img[data-bl-st]"), function (im) {
      if (im.__bl) return; im.__bl = 1;
      var w = im.parentNode, here = function () { if (w) w.classList.remove("wait"); };
      if (w && !(im.complete && im.naturalWidth)) { w.classList.add("wait"); im.addEventListener("load", here); }   // a grey glass until the photo is here (beerlib.css), not an empty white box
      im.addEventListener("error", function () {
        var s = im.getAttribute("data-bl-st"), p = im.parentNode; here();
        if (p) { p.classList.remove("ph"); p.innerHTML = s ? styleImg(s, "") : ic("beer"); }
      });
    });
  }
  function credit(b) {
    if (!hasPic(b)) return "";
    var who = b.credit ? " / " + esc(b.credit) : "";
    return '<p class="bl-credit"><a href="https://world.openfoodfacts.org/product/' + encodeURIComponent(b.id) + '" target="_blank" rel="noopener noreferrer">' +
      esc(tl("Bild: Open Food Facts", "Photo: Open Food Facts")) + who + ", CC BY-SA</a></p>";
  }

  /* ---------- server ---------- */
  function api() { return W.PN && PN.rpc ? PN : null; }
  function authed() { var P = api(); return !!(P && P.LIVE && P.s && P.s.authed); }
  function missing(err) { try { return W.U && W.U.missing ? W.U.missing(err) : /PGRST202|Could not find the function/i.test(String(err && (err.code || "") + " " + (err.message || ""))); } catch (e) { return false; } }
  function parse(d) { try { return PN.parseData ? PN.parseData(d) : d; } catch (e) { return d; } }
  // { data, error, off }. off = the beer tables are not on this server (yet): the caller uses the local path.
  function call(fn, p) {
    if (srv.off === true || !authed()) return Promise.resolve({ data: null, error: { message: "local" }, off: true });
    return PN.rpc(fn, p || {}).then(function (r) {
      r = r || {};
      if (r.error && missing(r.error)) { srv.off = true; emit(); return { data: null, error: r.error, off: true }; }
      if (!r.error) { if (srv.off !== false) { srv.off = false; } }
      return { data: r.error ? null : parse(r.data), error: r.error || null, off: false };
    }, function (e) { return { data: null, error: e || { message: "net" }, off: false }; });
  }
  function online() { return srv.off === false; }
  function emit() { saveMini(); subs.forEach(function (f) { try { f(); } catch (e) {} }); }
  // I-143: a small copy of my favourites (id, name, photo, strip kind) for the "Vilken sort?" strip after ÖL! (js/barsplus.js):
  // the ÖL! tap must not load this library or the beer files. Written each time the favourites are known or change; [] = none.
  var LS_MINI = "olnu.beer.favMini";
  function saveMini() {
    if (!favs) return;
    if (favs.some(Boolean) && !data) { load().then(saveMini, function () {}); return; }
    var l = []; favs.forEach(function (id) { var b = id && data && data.byId[id]; if (b) l.push({ id: b.id, n: String(b.name).slice(0, 60), p: b.photo ? 1 : 0, br: b.brewery || "", t: stripKind(b), lk: lookOf(b) }); });
    lsSet(LS_MINI, { at: Date.now(), l: l });
  }
  // lane mybeer (I-147): the look of a beer for the ÖL! button and the pin (short name, bottle / can, 2 colours, beer colour)
  function lookOf(b) { try { var st = beerStyle(b); return W.MYBEER_LOOK ? W.MYBEER_LOOK.look(b, st && st.hex, stripKind(b)) : null; } catch (e) { return null; } }
  // a library style -> one of the strip's 10 kinds (barsplus.js TYPES; the server's set_beer_type knows only these)
  var KIND_ID = { "tysk-pilsner": "pilsner", "tjeckisk-pilsner": "pilsner", "apa": "apa", "baltisk-porter": "stout", "alkoholfri": "alkfri",
    "blond-ale": "ale", "golden-ale": "ale", "bitter": "ale" };
  var KIND_FAM = { lager: "lager", wheat: "vete", "pale-ipa": "ipa", "british-ale": "ale", hybrid: "ale", belgian: "ale", dark: "stout", sour: "sour" };
  var KINDS = ["lager", "pilsner", "ipa", "apa", "stout", "vete", "ale", "sour", "alkfri", "annan"];
  function stripKind(b) {
    if (b.af) return "alkfri";
    if (b.kind && KINDS.indexOf(b.kind) >= 0 && !b.style) return b.kind;
    var st = beerStyle(b);
    if (!st) return "annan";
    return KIND_ID[st.id] || KIND_FAM[st.fam] || "annan";
  }
  function on(f) { subs.push(f); return function () { subs = subs.filter(function (x) { return x !== f; }); }; }

  /* ---------- favourites (max 3, slots 1..3) ---------- */
  function localFavs() { var l = lsGet(LS_FAV, []); l = Array.isArray(l) ? l : []; var o = []; for (var i = 0; i < FAV_N; i++) o.push(typeof l[i] === "string" && l[i] ? l[i] : null); return o; }
  function fromSrv(rows) {
    var o = [null, null, null];
    (Array.isArray(rows) ? rows : []).forEach(function (r) { var s = (r && r.slot) | 0; if (s >= 1 && s <= FAV_N && r.beer) o[s - 1] = String(r.beer); });
    return o;
  }
  function loadFavs(force) {
    if (favs && !force) return Promise.resolve(favs);
    if (favP && !force) return favP;
    favP = call("beerlib_favs_mine").then(function (r) {
      favP = null;
      if (r.off) { favs = localFavs(); return favs; }
      if (r.error) { favs = favs || localFavs(); return favs; }
      favs = fromSrv(r.data);
      return upload().then(function () { return favs; });
    }).then(function (f) { saveMini(); return f; });
    return favP;
  }
  // once: favourites saved on this phone before the server had the tables go up when the server list is empty
  function upload() {
    var loc = localFavs(), any = loc.some(Boolean);
    if (!any || favs.some(Boolean) || lsGet(LS_UP, 0)) return Promise.resolve();
    lsSet(LS_UP, 1);
    return loc.reduce(function (p, id, i) { return id ? p.then(function () { return call("beerlib_fav_set", { p_slot: i + 1, p_beer: id }); }) : p; }, Promise.resolve())
      .then(function () { favs = loc.slice(); });
  }
  function favSlot(id) { return favs ? favs.indexOf(String(id)) + 1 : 0; }
  function setSlot(slot, id) {
    var next = (favs || localFavs()).slice(); next[slot - 1] = id || null;
    var apply = function () { favs = next; if (!online()) lsSet(LS_FAV, next); emit(); return favs; };
    if (!online()) return Promise.resolve(apply());
    return call("beerlib_fav_set", { p_slot: slot, p_beer: id || null }).then(function (r) {
      if (r.off) return apply();
      if (r.error) { toast(tl("Det gick inte att spara. Försök igen.", "Could not save. Try again."), { err: true }); return favs; }
      if (Array.isArray(r.data)) { favs = fromSrv(r.data); emit(); return favs; }
      return apply();
    });
  }
  // the heart on a beer page: on = the first free slot; full = one short pop-up, nothing changes
  function toggleFav(id) {
    return loadFavs().then(function (f) {
      var s = f.indexOf(String(id)) + 1;
      if (s) return setSlot(s, null);
      var free = f.indexOf(null) + 1;
      if (!free) { toast(tl("Du har redan 3 favoriter. Ta bort en först.", "You already have 3 favourites. Remove one first.")); return f; }
      return setSlot(free, String(id));
    });
  }

  /* ---------- my rating (1–5; one per beer; tap the same star again = no rating) ---------- */
  function localRate(id) { var m = lsGet(LS_RATE, {}); return m && m[id] ? m[id] | 0 : 0; }
  function setLocalRate(id, n) { var m = lsGet(LS_RATE, {}); if (!m || typeof m !== "object") m = {}; if (n) m[id] = n; else delete m[id]; lsSet(LS_RATE, m); }
  function rate(id, n) {
    n = n | 0; if (n < 0 || n > 5) n = 0;
    if (!online()) { setLocalRate(id, n); return Promise.resolve({ stars: n, local: true }); }
    return call("beerlib_rate", { p_beer: String(id), p_stars: n || null }).then(function (r) {
      if (r.off) { setLocalRate(id, n); return { stars: n, local: true }; }
      if (r.error) { toast(tl("Betyget gick inte att spara.", "Could not save the rating."), { err: true }); return null; }
      return r.data || { stars: n };
    });
  }

  /* ---------- small builders ---------- */
  function chipsHTML(sel) {
    return '<div class="bl-chips" role="group" aria-label="' + esc(tl("Smak", "Taste")) + '">' + FL.map(function (f) {
      var on = sel === f[0];
      return '<button type="button" class="bl-chip" data-bl-fl="' + f[0] + '" aria-pressed="' + on + '">' + dot(f[0]) + esc(en() ? f[2] : f[1]) + "</button>";
    }).join("") + "</div>";
  }
  // I-141 (lane beerlist, owner default "A3 with A1 cards"): one style card = the glass on a glow in the style's own beer colour
  // (styles.json hex), the family line, the name, one line of text and up to 2 flavour tags WITH words. Cards in a row have one height.
  function famName(k) { var f = data && data.fam[k]; return f ? String(en() ? f.en : f.sv).replace(/ \(.*\)/, "") : ""; }
  function tagHTML(g) { var f = FLK[g]; return f ? '<span class="bl-tag" style="--c:var(' + f[3] + ')">' + dot(g) + esc(flName(g)) + "</span>" : ""; }
  function tileHTML(st) {
    var sc = /^#[0-9a-fA-F]{3,8}$/.test(st.hex || "") ? ' style="--bl-sc:' + st.hex + '"' : "";
    return '<button type="button" class="bl-tile bl-f-' + esc(st.fam || "x") + '" data-bl-style="' + esc(st.id) + '"' + sc + '><span class="bl-stage">' + styleImg(st.id, "") +
      '</span><span class="bl-body"><span class="bl-fam">' + esc(famName(st.fam)) + "</span><b>" + esc(en() ? st.en : st.sv) + "</b><small>" + esc(oneLine(st)) +
      '</small><span class="bl-dots">' + styleGroups(st).slice(0, 2).map(tagHTML).join("") + "</span></span></button>";
  }
  // sweepF (review13 T-65 / UX-18): the "?" sat on almost every row (all Open Food Facts styles are guesses): noise. A list
  // row shows the style only; the beer page says "Stil (gissning)" (beerlib-pages.js). No note above the list either.
  function styleLineHTML(b) {
    var s = styleName(b.style), a = abvText(b), out = [];
    if (s) out.push(esc(s));
    if (s && b.style === "alkoholfri" && b.af) a = a.replace(tl("Alkoholfri", "Alcohol-free"), "").trim();
    if (a) out.push(esc(a));
    return out.join(" · ");
  }
  function rowHTML(b) {
    return '<button type="button" class="bl-row" data-bl-beer="' + esc(b.id) + '">' + pic(b) + "<span><b>" + esc(b.name) + "</b>" +
      (b.brewery ? "<small>" + esc(b.brewery) + "</small>" : "") + "<small>" + (styleLineHTML(b) || esc(tl("Stil okänd", "Style unknown"))) + "</small></span>" + ic("chev-right", "bl-chev") + "</button>";
  }
  function starsHTML(n, mini) {
    var o = "";
    for (var i = 1; i <= 5; i++) o += mini ? ic("star", i <= n ? "on" : "") :
      '<button type="button" class="bl-star' + (i <= n ? " on" : "") + '" data-bl-star="' + i + '" role="radio" aria-checked="' + (i === n) + '" aria-label="' + i + esc(tl(" av 5", " of 5")) + '">' + ic("star") + "</button>";
    return mini ? '<span class="bl-mini-st" role="img" aria-label="' + n + esc(tl(" av 5", " of 5")) + '">' + o + "</span>" :
      '<div class="bl-stars" role="radiogroup" aria-label="' + esc(tl("Mitt betyg", "My rating")) + '">' + o + "</div>";
  }
  // one click handler for a container: style tiles, beer rows, chips (cb)
  function wire(root, o) {
    o = o || {};
    root.addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target : null; if (!t) return;
      var s = t.closest("[data-bl-style]"), b = t.closest("[data-bl-beer]"), f = t.closest("[data-bl-fl]"), m = t.closest("[data-bl-more]");
      if (t.closest("[data-bl-about]")) { if (B.about) B.about(); return; }
      if (f && o.chip) { o.chip(f.getAttribute("data-bl-fl")); return; }
      if (m && o.more) { o.more(m.getAttribute("data-bl-more")); return; }
      if ((b || s) && busyTap(b || s)) return;
      if (b) { (o.beer || openBeer)(b.getAttribute("data-bl-beer")); return; }
      if (s) { (o.style || openStyle)(s.getAttribute("data-bl-style")); }
    });
  }
  // sweepF (review13 T-22, logs2 item 11: rage taps on bl-row / bl-stage / bl-body / bl-dots): the row answers the tap at
  // once (pressed look + aria-busy) while its page opens, and a 2nd tap on it in that time does nothing (it opened two
  // sheets one after the other before). The look goes when the sheet is up, at the latest after TAP_HOLD_MS.
  var TAP_HOLD_MS = 1200;
  function busyTap(el) {
    if (el.__blTap && Date.now() - el.__blTap < TAP_HOLD_MS) return true;
    el.__blTap = Date.now();
    el.classList.add("bl-tapped"); el.setAttribute("aria-busy", "true");
    setTimeout(function () { el.__blTap = 0; el.classList.remove("bl-tapped"); el.removeAttribute("aria-busy"); }, TAP_HOLD_MS);
    return false;
  }
  function openStyle(id) { if (B.style) B.style(id); }
  // beer2: the door to the "Om data" page (js/beerlib-pages.js about()); one per screen, at the bottom
  function aboutLink() { return '<button type="button" class="bl-about" data-bl-about="1">' + ic("info") + esc(tl("Om data och licenser", "About the data and licences")) + "</button>"; }
  function openBeer(id) { if (B.beer) B.beer(id); }

  /* ---------- search ---------- */
  function matchStyles(q, g) {
    var qn = norm(q), out = data.styles.filter(function (s) {
      if (g && !styleScore(s, g)) return false;
      if (!qn) return true;
      return qn.split(" ").every(function (w) { return s._n.indexOf(w) >= 0; });
    });
    if (g) out.sort(function (a, b) { return styleScore(b, g) - styleScore(a, g) || (a.sv < b.sv ? -1 : 1); });
    return out;
  }
  function matchBeers(q, g) {
    var qn = norm(q), okSt = null;
    if (g) { okSt = {}; data.styles.forEach(function (s) { if (styleScore(s, g)) okSt[s.id] = 1; }); }
    if (qn) { var f = find(q).rows; return okSt ? f.filter(function (b) { return okSt[b.style]; }) : f; }   // lane bmui: the ranked search
    var out = data.beers.filter(function (b) { return (!okSt || okSt[b.style]) && b.group < 3; });   // browse: the old 1 245 rows (Sweden + Nordic first)
    out = out.filter(function (b) { return b.photo && !b.nn; });   // beer2: the browse list = a photo + a real name; search finds all
    // Swedish first; fixC P-11: then a photo, then a known style (a sure style before a guess), then A–Ö (stable). No strength, no rating.
    var rank = function (b) { return (b.photo ? 0 : 4) + (b.style ? (b.conf < 3 ? 1 : 0) : 2); };
    if (!g) out = out.slice().sort(function (a, b) { return (a.group | 0) - (b.group | 0) || rank(a) - rank(b); });
    else out = out.slice().sort(function (a, b) { return rank(a) - rank(b); });
    return out;
  }

  /* ---------- lane bmui (BM-04): ONE ranked search for the Öl tab, the "Vilken öl?" panel and the DM picker ----------
     Order: EAN (also UPC-A = 0 + 12 digits, and the other EANs of a beer) > exact name > name starts with it > every word whole >
     word starts > brewery / country / style > in the text > typo (Damerau distance 1 for 4-6 letters, 2 from 7). Then Swedish
     rows, a photo, a sure style, the shorter name, A-Ö. Never strength, never a rating. Same name + brewery = one row.
     Few hits on the phone: findMore() asks the server (beer_search, 0552) and the beers I added (PN.beeradd.search, 0553). */
  function lev(a, b, max) {   // Damerau-Levenshtein (adjacent swap = 1), stops above max
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var p2 = null, p = [], c, i, j;
    for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) {
      c = [i]; var lo = i;
      for (j = 1; j <= b.length; j++) {
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (p2 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
        if (c[j] < lo) lo = c[j];
      }
      if (lo > max) return max + 1;
      p2 = p; p = c;
    }
    return p[b.length];
  }
  function tol(w) { return w.length >= 7 ? 2 : w.length >= 4 ? 1 : 0; }
  // the typo distance of a query word to one word of a beer (a word start counts: "hienek" fits "heineken")
  function dist1(w, x, t) {
    if (x[0] !== w[0] && x[1] !== w[1] && x[0] !== w[1]) return t + 1;   // a typo in BOTH first letters: not the same word (fast skip)
    return Math.min(lev(w, x, t), x.length > w.length ? lev(w, x.slice(0, w.length), t) : t + 1);
  }
  // every different word of the library once (5 100 beers ~ 6 000 words): the typo pass looks at each word once, not per beer
  var vocab = null;
  function words() {
    if (vocab && vocab.at === data.beers.length) return vocab.l;
    var seen = {}, l = [];
    data.beers.forEach(function (b) { (b._w || (b._w = b._n.split(" "))).forEach(function (x) { if (x && !seen[x]) { seen[x] = 1; l.push(x); } }); });
    vocab = { at: data.beers.length, l: l }; return l;
  }
  function fits(w) { var t = tol(w), m = {}; words().forEach(function (x) { var d = dist1(w, x, t); if (d <= t) m[x] = d; }); return m; }
  function wordDist(m, words0) { var best = 99; for (var i = 0; i < words0.length; i++) { var d = m[words0[i]]; if (d != null && d < best) best = d; } return best; }
  function score(b, qn, ws, ctx) {
    if (b._nm === qn) return 100;
    if (b._nm.indexOf(qn) === 0) return 92;
    var nw = b._w || (b._w = b._n.split(" ")), whole = 0, start = 0, part = 0, inName = 0;
    for (var i = 0; i < ws.length; i++) {
      var w = ws[i];
      if (nw.indexOf(w) >= 0) whole++;
      else if (nw.some(function (x) { return x.indexOf(w) === 0; })) start++;
      else if (b._n.indexOf(w) >= 0) part++;
      else return ctx.sid && b.style === ctx.sid ? 55 : ctx.cc && b.country === ctx.cc ? 50 : -1;
      if ((" " + b._nm + " ").indexOf(" " + w) >= 0) inName++;
    }
    return (part ? 60 : start ? 80 : 85) + (inName === ws.length ? 4 : 0);
  }
  function fuzzy(b, ms) {   // ms = per query word, the library words that fit it. A fit in the NAME ranks before the brewery only.
    var nw = b._w || (b._w = b._n.split(" ")), mw = b._mw || (b._mw = b._nm.split(" ")), sum = 0, inName = true;
    for (var i = 0; i < ms.length; i++) {
      var d = wordDist(ms[i], nw); if (d === 99) return -1; sum += d;
      if (inName && wordDist(ms[i], mw) > d) inName = false;
    }
    return 40 - sum * 6 + (inName ? 4 : 0);
  }
  function tie(a, b) {
    return b._s - a._s || ((a.group | 0) - (b.group | 0)) || ((hasPic(b) ? 1 : 0) - (hasPic(a) ? 1 : 0)) || ((b.conf | 0) - (a.conf | 0)) ||
      a.name.length - b.name.length || (a._nm < b._nm ? -1 : a._nm > b._nm ? 1 : 0);
  }
  function fold(l) { var seen = {}; return l.filter(function (b) { var k = b._nm + "|" + b._br; if (seen[k]) return false; seen[k] = 1; return true; }); }
  function eanOf(q) { var d = String(q || "").replace(/\s+/g, ""); return /^[0-9]{8,14}$/.test(d) ? d : ""; }
  function byEan(e) { return data.byId[e] || (e.length === 12 && data.byId["0" + e]) || (e.length === 13 && e[0] === "0" && data.byId[e.slice(1)]) || null; }
  // a country word in the query ("tyskland", "germany", "de" not: 2 letters are too short) -> its ISO code
  function ccOf(qn) {
    if (qn.length < 4) return "";
    var hit = ""; countries().forEach(function (c) { if (!hit && (norm(ccName(c.cc)) === qn || norm(ccName(c.cc, "en")) === qn)) hit = c.cc; });
    return hit;
  }
  function find(q) {
    var qn = norm(q), e = eanOf(q);
    if (!data || !qn) return { rows: [], sug: [], strong: 0, q: qn };
    if (e) { var x = byEan(e); return { rows: x ? [x] : [], sug: [], strong: x ? 1 : 0, ean: e, q: qn }; }
    var ws = qn.split(" ").filter(Boolean), ctx = { sid: null, cc: ccOf(qn) };
    data.styles.forEach(function (st) { if (!ctx.sid && (norm(st.sv) === qn || norm(st.en) === qn)) ctx.sid = st.id; });
    var out = [], strong = 0;
    data.beers.forEach(function (b) { var v = score(b, qn, ws, ctx); if (v > 0) { b._s = v; out.push(b); if (v >= 50) strong++; } });
    var sug = [];
    if (strong < 3 && qn.length >= 4) {   // typo help: "Menade du …" (the best 3) and the fuzzy rows after the real hits
      var ms = ws.map(fits), inOut = {}; out.forEach(function (b) { inOut[b.id] = 1; });
      if (ms.every(function (m) { for (var k in m) return true; return false; }))
        data.beers.forEach(function (b) { if (inOut[b.id]) return; var v = fuzzy(b, ms); if (v > 0) { b._s = v; sug.push(b); } });
      sug = fold(sug.sort(tie));
    }
    out = fold(out.sort(tie));
    return { rows: out.concat(sug.filter(function (b) { return out.indexOf(b) < 0; })), sug: strong ? [] : sug.slice(0, 3), strong: strong, q: qn };
  }
  // the server for more rows (only when the phone has few). Resolves the number of new rows (0 = nothing new). Rate limit and an
  // old server (PGRST202) = 0, quietly; the phone search still works. One call per word: the caller waits ~350 ms after typing.
  var moreAt = {};
  function findMore(q) {
    var qs = String(q || "").trim();
    if (!data || qs.length < 3 || srv.find || moreAt[qs] || !(W.PN && W.PN.rpc)) return Promise.resolve(0);
    moreAt[qs] = 1;
    var calls = [W.PN.rpc("beer_search", { q: qs.slice(0, 80), country: null, lim: 20 }).then(function (r) {
      if (r && r.error) { if (missing(r.error)) srv.find = true; return []; }
      return parse(r && r.data);
    }, function () { return []; })];
    try { var A2 = W.PN.beeradd; if (A2 && A2.search) calls.push(Promise.resolve(A2.search(qs, 10)).then(function (r) { return r && r.data ? r.data : r; }, function () { return []; })); } catch (e) {}
    return Promise.all(calls).then(function (all) {
      var n = 0;
      all.forEach(function (rows) { (Array.isArray(rows) ? rows : []).slice(0, 50).forEach(function (r) { if (srvRow(r)) n++; }); });
      return n;
    });
  }
  // an EAN that is not in core.json: the other chunks' EAN list (c/alias.json), once
  var aliasP = null;
  function eanMore(e) {
    if (!aliasP) aliasP = getJSON(BASE + "c/alias.json").then(function (a) { return a && a.alias || {}; }, function () { aliasP = null; return {}; });
    return aliasP.then(function (al) {
      var to = al[e] || (e.length === 12 && al["0" + e]), x = to && data.byId[to];
      if (x && !data.byId[e]) data.byId[e] = x;
      return x || null;
    });
  }

  /* ---------- lane bmui (BM-07): countries and breweries ----------
     Country = the brand's country (bmdata countries.mjs; never the EAN prefix). Names from the browser (Intl.DisplayNames). */
  var ccNames = {};
  function ccName(cc, lang) {
    cc = String(cc || "").toUpperCase(); lang = lang || (en() ? "en" : "sv");
    var k = lang + cc; if (ccNames[k]) return ccNames[k];
    var n = cc; try { n = new Intl.DisplayNames([lang], { type: "region" }).of(cc) || cc; } catch (e) {}
    return (ccNames[k] = n);
  }
  function flag(cc) { return /^[A-Z]{2}$/.test(cc || "") ? '<i class="bl-cf" data-cc="' + cc + '" aria-hidden="true"></i>' : ""; }
  var ccList = null;
  function countries() {   // [{cc, n}] of core.json, most beers first (the chunks add more on a country page)
    if (ccList && ccList.at === data.beers.length) return ccList.l;
    var n = {}; data.beers.forEach(function (b) { if (b.country) n[b.country] = (n[b.country] | 0) + 1; });
    var l = Object.keys(n).map(function (cc) { return { cc: cc, n: n[cc] }; }).sort(function (a, b) { return b.n - a.n || (a.cc < b.cc ? -1 : 1); });
    ccList = { at: data.beers.length, l: l };
    return l;
  }
  // a country page: core rows + that country's chunk (c/<cc>.json, once). Only beers FROM the country (country = cc).
  function loadCountry(cc) {
    cc = String(cc || "").toUpperCase();
    return load().then(function (d) {
      if (d.got[cc]) return d;
      return getJSON(BASE + "c/" + cc.toLowerCase() + ".json").then(function (c) { addRows(c); d.got[cc] = 1; ccList = null; return d; }, function () { d.got[cc] = 1; return d; });
    }).then(function (d) { return d.beers.filter(function (b) { return b.country === cc; }).sort(function (a, b) { return (a.group | 0) - (b.group | 0) || (a._nm < b._nm ? -1 : 1); }); });
  }
  // [{name, n, b, cc}] A-Ö, breweries with 2+ beers. b = the beer whose picture stands for the brewery; cc = its land, only when 4 of 5 beers with a land agree
  function breweries() {
    var by = {}; data.beers.forEach(function (b) {
      if (!b._br) return; var x = by[b._br] || (by[b._br] = { name: b.brewery, k: b._br, n: 0, se: 0, b: b, _c: {}, _cn: 0 });
      x.n++; if ((b.group | 0) === 0) x.se++; if (hasPic(b) && !hasPic(x.b)) x.b = b;
      if (b.country) { x._cn++; x._c[b.country] = (x._c[b.country] | 0) + 1; }
    });
    Object.keys(by).forEach(function (k) { var x = by[k]; Object.keys(x._c).forEach(function (c) { if (x._c[c] >= x._cn * 0.8) x.cc = c; }); });
    return Object.keys(by).map(function (k) { return by[k]; }).filter(function (x) { return x.n >= 2; }).sort(function (a, b) { return /^[0-9]/.test(a.k) - /^[0-9]/.test(b.k) || (a.k < b.k ? -1 : 1); });   // A-Ö, then the names that start with a number
  }
  function breweryBeers(k) { return data.beers.filter(function (b) { return b._br === k; }).sort(function (a, b) { return (a.group | 0) - (b.group | 0) || (a._nm < b._nm ? -1 : 1); }); }

  /* ---------- the Öl tab of Sök (js/barsearch.js calls tab()) ----------
     I-141 (lane beerlist, 24 Nov; owner default "A3 with A1 cards", pictures lanes/d-beerlook-shots/A-contact-sheet.png):
     "Mina favoriter" (3 slots) on top, the Smak chips, then one sideways row per beer family (Lager, Veteöl, Pale ale och IPA …),
     each with its family colour, then the beers. An empty slot "+ Lägg till" = pick mode: the beer list + the Sök field pick
     the favourite (no style rows, no chips); Avbryt or a pick ends it. A beer or style opened here keeps the I-139 back (‹):
     barsearch.js fromBeer() keeps the field + scroll place, tabSt keeps the chip and each row's sideways place. */
  var FAM_ORDER = ["lager", "wheat", "pale-ipa", "dark", "sour", "belgian", "british-ale", "hybrid", "nordic", "class"];
  var tabSt = { g: null, nBeer: 30, q: "", pick: 0, sx: {}, opts: {} };
  function famsHTML(sts, g) {
    var by = {}, order = FAM_ORDER.slice();
    sts.forEach(function (s) { (by[s.fam] = by[s.fam] || []).push(s); if (order.indexOf(s.fam) < 0) order.push(s.fam); });
    order = order.filter(function (k) { return by[k]; });
    if (g) order.sort(function (a, b) { return styleScore(by[b][0], g) - styleScore(by[a][0], g); });   // the family with the most "fruktig" first
    return order.map(function (k) {
      var nm = famName(k) || tl("Övrigt", "Other");
      return '<section class="bl-fs bl-f-' + esc(k) + '"><h4 class="bl-fh">' + esc(nm) + "<em>" + by[k].length + "</em></h4>" +
        '<div class="bl-car" role="group" aria-label="' + esc(nm) + '" data-bl-car="' + esc(k) + '">' + by[k].map(tileHTML).join("") + "</div></section>";
    }).join("");
  }
  function pickHTML() {
    return '<div class="bl-pickbar" role="status"><span class="bl-pb-i" aria-hidden="true">' + ic("star") + "</span><span><b>" + esc(tl("Välj favorit nr " + tabSt.pick, "Pick favourite no. " + tabSt.pick)) +
      "</b><small>" + esc(tl("Sök i fältet ovan eller tryck på en öl.", "Search in the field above or tap a beer.")) + '</small></span><button type="button" class="bl-pb-x" data-bl-pickx="1">' +
      esc(tl("Avbryt", "Cancel")) + "</button></div>";
  }
  function msgHTML(icon, text, more) {
    return '<div class="bl-empty" role="status">' + ic(icon) + "<p>" + esc(text) + "</p>" + (more ? "<small>" + esc(more) + "</small>" : "") + "</div>";
  }
  function skelHTML() {   // loading: the shape of the list, still (no motion), plus the words for screen readers
    var card = '<span class="bl-sk-c"></span>', row = '<span class="bl-sk-h"></span><span class="bl-sk-r">' + card + card + card + "</span>";
    return '<p class="bl-msg" role="status">' + esc(tl("Laddar ölen …", "Loading the beers …")) + '</p><div class="bl-skel" aria-hidden="true">' + row + row + "</div>";
  }
  /* ---------- lane bmui (BM-09): the top of the Öl tab ----------
     Mina öl: my beer now, my favourites (heart) and my last picks (js/mybeer.js recent) in ONE row; no empty "+" slots. Then 4 tiles
     (Här ikväll, Stilar, Länder, Bryggerier), Smak and "Saknas en öl?". The family rails and the beer list follow (Stilar = them). */
  function dayWord(at) {
    var t = +at; if (!(t > 0)) return "";
    var d0 = new Date(); d0.setHours(6, 0, 0, 0); if (Date.now() < d0.getTime()) d0.setDate(d0.getDate() - 1);   // tonight = since 06:00
    if (t >= d0.getTime()) return tl("I kväll", "Tonight");
    if (t >= d0.getTime() - 864e5) return tl("Igår", "Yesterday");
    if (t >= d0.getTime() - 6 * 864e5) try { var w = new Date(t).toLocaleDateString(en() ? "en-GB" : "sv-SE", { weekday: "short" }).replace(".", ""); return w.charAt(0).toUpperCase() + w.slice(1); } catch (e) {}
    return dayText(new Date(t).toISOString());
  }
  function mineList() {
    var M = W.MYBEER, cur = null, out = [], seen = {}, r = [];
    try { cur = M && M.current(); r = M && M.recent ? M.recent() : []; } catch (e) {}
    var add = function (x) { if (!x.id || seen[x.id]) return; seen[x.id] = 1; out.push(x); };
    if (cur) add({ id: cur.id, n: cur.n, look: cur.look, sub: tl("Min öl nu", "My beer now"), now: 1 });
    (favs || localFavs()).forEach(function (id) { if (id) add({ id: id, fav: 1, sub: tl("Favorit", "Favourite") }); });
    r.forEach(function (x) { add({ id: x.id, n: x.n, look: x.look, sub: dayWord(x.at) }); });
    return out;
  }
  function mcHTML(x) {
    var b = data.byId[x.id], nm = b ? b.name : x.n || "", lk = W.MYBEER_LOOK;
    if (!nm) return "";
    var p = b ? pic(b) : '<span class="bl-pic">' + (x.look && lk && lk.svg ? lk.svg(x.look) : ic("beer")) + "</span>";
    var lab = ' aria-label="' + esc(nm + (x.sub ? ", " + x.sub : "")) + '"', inner = p + "<b>" + esc(nm) + "</b><small>" + (x.fav ? ic("heart", "bl-mc-h") : "") + esc(x.sub || "") + "</small>";
    return b ? '<button type="button" class="bl-mc' + (x.now ? " now" : "") + '" data-bl-beer="' + esc(b.id) + '"' + lab + ">" + inner + "</button>" :
      '<div class="bl-mc' + (x.now ? " now" : "") + '" role="img"' + lab + ">" + inner + "</div>";
  }
  function mineHTML() {
    var cards = mineList().map(mcHTML).join(""), nm = tl("Mina öl", "My beers");
    return '<h3 class="bl-h">' + esc(nm) + "</h3>" + (cards ? '<div class="bl-car bl-mine" role="group" aria-label="' + esc(nm) + '" data-bl-car="mine">' + cards + "</div>" :
      '<p class="bl-mine-0">' + esc(tl("Välj en öl efter ÖL! så hamnar den här.", "Pick a beer after BEER! and it shows up here.")) + "</p>");
  }
  function tonightNow() { try { return W.MYBEER && W.MYBEER.tonight ? W.MYBEER.tonight() : null; } catch (e) { return null; } }
  var brCache = null;
  function brTop() {   // 2 Swedish breweries with the most beers in the library (a catalogue fact, not a drinking list)
    if (brCache && brCache.at === data.beers.length) return brCache.l;
    var l = breweries().filter(function (x) { return x.se; }).sort(function (a, b) { return b.se - a.se; }).slice(0, 2).map(function (x) { return x.name; });
    brCache = { at: data.beers.length, l: l }; return l;
  }
  function tilesHTML() {
    var T = tonightNow(), cs = countries(), fl = ["SE"].concat(cs.map(function (c) { return c.cc; }).filter(function (c) { return c !== "SE"; })).slice(0, 4);
    var here = !T ? tl("När du är på en krog", "When you are at a bar") : T.ids.length ? tl("Valt på ", "Picked at ") + T.bar.name : tl("Inget valt på ", "Nothing picked at ") + T.bar.name + tl(" än", " yet");
    var tile = function (go, cls, t, sub) { return '<button type="button" class="bl-bt ' + cls + '" data-bl-go="' + go + '"><b>' + esc(t) + "</b><small>" + sub + "</small></button>"; };
    return '<h3 class="bl-h">' + esc(tl("Bläddra", "Browse")) + '</h3><div class="bl-bts">' +
      tile("here", "bl-bt-here", tl("Här ikväll", "Here tonight"), esc(here)) +
      tile("styles", "", tl("Stilar", "Styles"), esc(tl(data.styles.length + " stilar · smak", data.styles.length + " styles · taste"))) +
      tile("countries", "", tl("Länder", "Countries"), fl.map(flag).join("") + " " + esc(tl(cs.length + " länder", cs.length + " countries"))) +
      tile("breweries", "", tl("Bryggerier", "Breweries"), esc(brTop().join(", "))) + "</div>";
  }
  function canAdd() { return !!(W.PN && W.PN.beeradd && typeof W.PN.beeradd.open === "function"); }
  function addHTML(q) {
    return canAdd() ? '<button type="button" class="bl-addb" data-bl-addbeer="1">' + ic("plus") + esc(q ? tl("Inte i listan? Lägg till den", "Not in the list? Add it") :
      tl("Saknas en öl? Lägg till den", "A beer missing? Add it")) + "</button>" : "";
  }
  function addBeer(q, ean) { if (canAdd()) try { W.PN.beeradd.open({ q: ean ? "" : q || "", ean: ean || "", from: "menu" }); } catch (e) {} }
  // the Öl tab opens its pages through barsearch's own wrapper (opts.style: the back (‹) to this tab, I-139); "~kind:arg" = a page
  function openPage(kind, arg) { var f = tabSt.opts && tabSt.opts.style; if (f) f("~" + kind + ":" + (arg || "")); else go(kind, arg); }
  function go(kind, arg) { var f = { here: B.here, countries: B.countries, country: B.country, breweries: B.breweries, brewery: B.brewery }[kind]; if (f) f(arg); }
  function tabInput() { return D.getElementById("bs-q"); }
  function setField(v) {   // the Sök field is barsearch.js's: set it and let its own input handler paint (it calls tab())
    var i = tabInput(); if (!i || i.value === v) return false;
    i.value = v; try { i.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {}
    return true;
  }
  function tabTop(box) { var e = box; while (e && e.scrollHeight <= e.clientHeight + 2) e = e.parentElement; if (e) e.scrollTop = 0; }
  function startPick(box, slot) {
    tabSt.pick = slot; tabSt.nBeer = 30;
    tab(box, tabSt.q, tabSt.opts); tabTop(box);
    var i = tabInput(); try { if (i) i.focus({ preventScroll: true }); } catch (e) {}
  }
  function endPick(box) { tabSt.pick = 0; if (!setField("")) tab(box, tabSt.q, tabSt.opts); tabTop(box); }
  // fixC P-14: pick mode that came from Profil goes back there when it ends (after the save or Avbryt)
  function pickBack() { var f = tabSt.opts && tabSt.opts.pickDone; if (f) { tabSt.opts.pickDone = null; f(); } }
  function pickFav(box, id) {
    var slot = tabSt.pick, f = favs || localFavs();
    if (f.indexOf(String(id)) >= 0) { toast(tl("Den ölen är redan en av dina favoriter.", "That beer is already one of your favourites.")); return; }
    endPick(box);
    setSlot(slot, String(id)).then(function (now) {
      if (now && now[slot - 1] === String(id)) toast(tl("Sparad som favorit nr " + slot + ".", "Saved as favourite no. " + slot + "."), { ok: true });   // fixA P-27: check icon
      if (tabSt.opts && tabSt.opts.pickDone) { pickBack(); return; }
      if (box.isConnected) tab(box, tabSt.q, tabSt.opts);
    });
  }
  function tabWire(box) {
    wire(box, {
      chip: function (k) { tabSt.g = tabSt.g === k ? null : k; tabSt.nBeer = 30; tabSt.sx = {}; tab(box, tabSt.q, tabSt.opts); },
      more: function () { tabSt.nBeer += 60; tab(box, tabSt.q, tabSt.opts); },
      beer: function (id) { if (tabSt.pick) pickFav(box, id); else (tabSt.opts.beer || openBeer)(id); },
      style: function (id) { (tabSt.opts.style || openStyle)(id); }
    });
    box.addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target : null; if (!t) return;
      var a = t.closest("[data-bl-add]"), gt = t.closest("[data-bl-go]");
      if (a) { startPick(box, +a.getAttribute("data-bl-add") || 1); return; }
      if (t.closest("[data-bl-addbeer]")) { var ea = eanOf(tabSt.q); addBeer(ea ? "" : tabSt.q, ea); return; }
      if (gt) {
        var k = gt.getAttribute("data-bl-go");
        if (k === "styles") { var sec = box.querySelector("[data-bl-sec='styles']"); if (sec) try { sec.scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" }); } catch (e) { sec.scrollIntoView(); } return; }
        if (!busyTap(gt)) openPage(k);
        return;
      }
      if (t.closest("[data-bl-pickx]")) { endPick(box); pickBack(); }
    });
    // each family row keeps its sideways place (a back from a style page paints the tab again)
    box.addEventListener("scroll", function (e) { var c = e.target; if (c && c.getAttribute && c.getAttribute("data-bl-car")) tabSt.sx[c.getAttribute("data-bl-car")] = c.scrollLeft; }, true);
    var off = on(function () { if (!box.isConnected) { off(); return; } if (data && !tabSt.pick && !tabSt.q) tab(box, tabSt.q, tabSt.opts); });   // favourites changed
  }
  function tabBody(q) {
    var g = tabSt.pick ? null : tabSt.g, sts = tabSt.pick ? [] : matchStyles(q, g), f = q ? find(q) : null, h = "";
    var bs = f ? (g ? matchBeers(q, g) : f.rows) : matchBeers(q, g), sug = f && !f.strong && !g && bs.length;
    if (tabSt.pick) h += pickHTML();
    else {
      if (!q) h += mineHTML() + tilesHTML();
      h += '<h3 class="bl-h">' + esc(tl("Smak", "Taste")) + "</h3>" + chipsHTML(g);
      if (!q) h += addHTML("");
      if (sts.length) h += '<h3 class="bl-h" data-bl-sec="styles">' + esc(q ? tl("Stilar", "Styles") : tl("Stilar per familj", "Styles by family")) + "<b>" +
        (g ? esc(tl("Mest " + flName(g).toLowerCase() + " först", "Most " + flName(g).toLowerCase() + " first")) : sts.length) + "</b></h3>" + famsHTML(sts, g);
    }
    // BM-04: a weak fit says so ("Menade du …" = the typo hits); a miss never ends there (BM-02: "Inte i listan? Lägg till den")
    h += '<h3 class="bl-h">' + esc(sug ? tl("Menade du …", "Did you mean …") : tl("Öl", "Beers")) + "<b>" + bs.length + "</b></h3>";
    if (bs.length) h += '<div class="bl-list">' + bs.slice(0, tabSt.nBeer).map(rowHTML).join("") + "</div>" +
      (bs.length > tabSt.nBeer ? '<button type="button" class="bl-more" data-bl-more="beer">' + esc(tl("Visa fler öl", "Show more beers")) + "</button>" : "");
    else h += q ? msgHTML("search", f && f.ean ? tl("Ingen öl med den streckkoden än.", "No beer with that barcode yet.") : tl("Ingen öl med det namnet än.", "No beer with that name yet."),
        tl("Prova ett kortare ord, en stil (till exempel IPA) eller skanna burken.", "Try a shorter word, a style (for example IPA) or scan the can."))
      : msgHTML("beer", tl("Inga öl här än.", "No beers here yet."), g ? tl("Tryck på smaken igen för att se alla.", "Tap the taste again to see all.") : "");
    if (q && !tabSt.pick) h += addHTML(q);
    return h + '<p class="bl-note">' + esc(tl("Bilder och öldata: Open Food Facts (CC BY-SA, ODbL). Stilen är ofta en gissning. Texterna om stilar skriver vi själva.",
      "Photos and beer data: Open Food Facts (CC BY-SA, ODbL). The style is often a guess. We write the style texts ourselves.")) + "</p>" + aboutLink();
  }
  function tab(box, q, opts) {
    tabSt.opts = opts || tabSt.opts || {};
    if (q !== tabSt.q) { tabSt.q = q; tabSt.nBeer = 30; tabSt.sx = {}; }
    if (!box.__bl) { box.__bl = 1; tabSt.pick = (opts && opts.pick) | 0; tabWire(box); if (!favs) loadFavs().then(function () { if (box.isConnected && data && !tabSt.q && !tabSt.pick) tab(box, tabSt.q, tabSt.opts); }, function () {}); }
    if (!data) {
      box.innerHTML = skelHTML();
      load().then(function () { if (box.isConnected) tab(box, tabSt.q, tabSt.opts); }, function () {
        if (!box.isConnected) return;
        box.innerHTML = msgHTML("info", tl("Ölen gick inte att ladda.", "Could not load the beers."), tl("Kolla nätet och försök igen.", "Check the network and try again.")) +
          '<button type="button" class="bl-more" data-bl-retry="1">' + ic("refresh") + esc(tl("Försök igen", "Try again")) + "</button>";
        box.querySelector("[data-bl-retry]").addEventListener("click", function () { tab(box, tabSt.q, tabSt.opts); });
      });
      return;
    }
    box.innerHTML = tabBody(q); fixPics(box);
    [].forEach.call(box.querySelectorAll("[data-bl-car]"), function (c) { var x = tabSt.sx[c.getAttribute("data-bl-car")]; if (x) c.scrollLeft = x; });
    more(q, function () { if (box.isConnected && tabSt.q === q) tab(box, q, tabSt.opts); });
  }
  // few hits on the phone -> the server (and an EAN that is only in a country chunk). repaint() runs only when rows came.
  var moreT = 0;
  function more(q, repaint) {
    clearTimeout(moreT);
    if (!q || !data) return;
    var f = find(q); if (f.strong >= 5) return;
    moreT = setTimeout(function () {
      var e = eanOf(q);
      (e && !f.rows.length ? eanMore(e) : Promise.resolve(null)).then(function (x) { return x ? 1 : findMore(q); }).then(function (n) { if (n) repaint(); }, function () {});
    }, 350);
  }
  function reduced() { try { return W.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }

  /* ---------- DM: inline picker (js/dm.js) + the beer card in a chat row ---------- */
  var TIP_RE = /^(?:Öltips|Beer tip): (.{1,90}?) \[öl:([0-9A-Za-z_-]{1,40})\](?: ([\s\S]*))?$/;
  function parseTip(text) { var m = TIP_RE.exec(String(text || "").trim()); return m ? { name: m[1], id: m[2], line: (m[3] || "").trim() } : null; }
  function tipText(b, line, max) {
    max = max || 140;
    var name = String(b.name).slice(0, 60), head = tl("Öltips: ", "Beer tip: ") + name + " [öl:" + b.id + "]";
    var l = String(line || "").replace(/\s+/g, " ").trim();
    return l ? (head + " " + l).slice(0, max) : head.slice(0, max);
  }
  function picker(box, onPick, onClose) {
    box.innerHTML = '<div class="bl-dmp-h"><b>' + esc(tl("Tipsa om en öl", "Recommend a beer")) + '</b><button type="button" class="bl-x" aria-label="' + esc(tl("Stäng", "Close")) + '">' + ic("x") + "</button></div>" +
      '<input class="bl-q" type="search" enterkeyhint="search" autocomplete="off" aria-label="' + esc(tl("Sök öl", "Search beer")) + '" placeholder="' + esc(tl("Sök öl eller bryggeri", "Search beer or brewery")) + '">' +
      '<div class="bl-list" role="listbox"></div>';
    var inp = box.querySelector(".bl-q"), list = box.querySelector(".bl-list"), t = 0;
    box.querySelector(".bl-x").addEventListener("click", function () { if (onClose) onClose(); });
    function paint() {
      if (!data) { list.innerHTML = '<p class="bl-msg" style="padding:0 var(--sp-4)">' + esc(tl("Laddar ölen …", "Loading the beers …")) + "</p>"; load().then(paint, function () {}); return; }
      var l = matchBeers(inp.value, null).slice(0, 20);
      list.innerHTML = l.length ? l.map(rowHTML).join("") : '<p class="bl-msg" style="padding:0 var(--sp-4)">' + esc(tl("Ingen öl med det namnet än.", "No beer with that name yet.")) + "</p>";
      fixPics(list);
    }
    inp.addEventListener("input", function () { clearTimeout(t); t = setTimeout(paint, 150); });
    list.addEventListener("click", function (e) { var r = e.target.closest && e.target.closest("[data-bl-beer]"); if (r && data) onPick(data.byId[r.getAttribute("data-bl-beer")]); });
    paint();
    return inp;
  }
  // the card that takes the place of a tip text in a chat row
  function chatCard(tip, who) {
    var b = data && data.byId[tip.id], el = mk("div", "bl bl-chatcard");
    var nm = b ? b.name : tip.name;
    el.innerHTML = '<div class="bl-cm">' + (b ? pic(b) : '<span class="bl-pic" aria-hidden="true">' + ic("beer") + "</span>") + "<span>" +
      "<small>" + esc(who ? tl(who + " tipsar om", who + " recommends") : tl("Tips om en öl", "A beer tip")) + "</small><b>" + esc(nm) + "</b>" +
      (b && styleLine(b) ? "<small>" + esc(styleLine(b)) + "</small>" : "") +
      (tip.line ? '<div class="ln">' + esc(tip.line) + "</div>" : "") +
      (b ? '<button type="button" class="bl-link" data-bl-beer="' + esc(b.id) + '">' + esc(tl("Visa ölen", "Show the beer")) + ic("chev-right") + "</button>" : "") + "</span></div>";
    wire(el, {});
    el.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-bl-beer]")) e.stopPropagation(); });   // not the chat row's tap menu
    fixPics(el);
    return el;
  }

  // beer2: tip lines in any chat list (group, event; js/gpage.js wires it) -> the same card as in DM. Rows are social.js chat rows.
  function chatCards(list) {
    [].forEach.call(list.querySelectorAll("li.chat-msg[data-mid]"), function (li) {
      var body = li.querySelector(".cm-body"), tip = body && !li.querySelector(".bl-chatcard") ? parseTip(body.textContent || "") : null;
      if (!tip) return;
      var nmEl = li.querySelector(".cm-name, .cm-head b"), who = li.classList.contains("me") ? "" : (nmEl ? String(nmEl.textContent || "").trim() : "");
      body.classList.add("bl-raw"); li.classList.add("bl-has-card");
      body.parentNode.insertBefore(chatCard(tip, who), body.nextSibling);
    });
  }
  // beer2: the beer button of a group / event chat opens this picker; the pick goes out through the chat's own send button
  function chatPick(btn, box, inp, send) {
    var shut = function () { box.hidden = true; box.innerHTML = ""; btn.setAttribute("aria-expanded", "false"); };
    if (!box.hidden) { shut(); return; }
    box.hidden = false; btn.setAttribute("aria-expanded", "true");
    var q = picker(box, function (beer) { if (!beer) return; shut(); inp.value = tipText(beer, "", 140); send.click(); }, shut);
    try { q.focus(); } catch (e) {}
  }

  /* ---------- beer2: a friend's favourites on the person card (js/profilecard.js asks beerlib_favs_for; the server follows the
     friend's Synlighet: spöke = nobody, vänner = friends only). Only filled beers, in slot order; no count, no score. ---------- */
  function whose(name) {
    var n = String(name || "").trim();
    if (en()) return n + "\u2019s favourite beers";
    return n + (/[sxz]$/i.test(n) ? "" : "s") + " favoritöl";
  }
  function friendFavs(box, name, rows) {
    var ids = fromSrv(rows).filter(Boolean), l = data ? ids.map(function (id) { return data.byId[id]; }).filter(Boolean) : [];
    if (!l.length) { box.hidden = true; return false; }
    box.className = "bl bl-pcf";
    box.innerHTML = "<h3>" + esc(whose(name)) + '</h3><div class="bl-pcf-g">' + l.map(function (b) {
      return '<button type="button" class="bl-pcf-t" data-bl-beer="' + esc(b.id) + '">' + pic(b) + "<b>" + esc(b.name) + "</b><small>" + esc(styleName(b.style) || abvText(b) || "") + "</small></button>";
    }).join("") + "</div>";
    fixPics(box); box.hidden = false;
    return true;
  }

  /* ---------- profile: "Mina favoritöl" (js/profile.js makes the section, this fills it) ---------- */
  var LS_PRIV = "olnu.beer.privSent";
  function visMode() { try { return W.PNVIS && W.PNVIS.mode ? W.PNVIS.mode() : "alla"; } catch (e) { return "alla"; } }
  function privText() {
    if (!online()) return tl("Sparas bara på den här telefonen tills vidare.", "Saved on this phone only for now.");
    var m = visMode();
    return m === "spoke" ? tl("Spökläge: bara du ser dem.", "Ghost mode: only you see them.") : m === "vanner" ? tl("Syns bara för dina vänner.", "Seen by your friends only.") :
      tl("Syns för dina vänner och grupper.", "Seen by your friends and groups.");
  }
  // the server shows my favourites to friends / group mates by my Synlighet (never to strangers): tell it when the mode changed
  // 3 s later, not in the tap: js/warm.js takes a non-read RPC within 2.5 s of a tap for a user write and marks every cached screen dirty
  var privT = 0;
  function syncPrivacy() {
    clearTimeout(privT);
    privT = setTimeout(function () {
      if (!online()) return;
      var m = visMode(); if (lsGet(LS_PRIV, "") === m) return;
      call("beerlib_privacy", { p_mode: m }).then(function (r) { if (!r.error) lsSet(LS_PRIV, m); });
    }, 3000);
  }
  // the view js/profile.js draws (and keeps on this phone): 3 tiles {id, n name, s style, img, ph photo} + the privacy line
  function favViewOf(f) {
    return { t: f.map(function (id) {
      var b = id && data ? data.byId[id] : null; if (!b) return null;
      var st = beerStyle(b);
      return { id: b.id, n: b.name, s: styleName(b.style) || abvText(b) || "", img: b.photo ? photoUrl(b) : st ? BASE + "styles/" + st.id + ".svg" : "", ph: b.photo ? 1 : 0 };
    }), p: privText() };
  }
  function favCard(sec) {
    if (typeof sec.__blPaint !== "function") return sec;
    function paint() {
      var f = favs || localFavs();
      if (f.some(Boolean) && !data) { load().then(paint, function () {}); return; }   // no half card: wait for the names
      sec.__blPaint(favViewOf(f));
    }
    var off = on(function () { if (!sec.isConnected) { off(); return; } paint(); });
    loadFavs(true).then(function () { paint(); syncPrivacy(); });
    return sec;
  }

  /* ---------- bar card: "På kran" (js/placecard.js puts a hidden slot in the card; shown only when the bar has a list) ---------- */
  var taps = null, tapsP = null;
  function loadTaps() {
    if (taps) return Promise.resolve(taps);
    if (!tapsP) tapsP = getJSON(BASE + "taps.json").then(function (t) { taps = t && t.bars ? t : { bars: {} }; return taps; }, function () { taps = { bars: {} }; return taps; });
    return tapsP;
  }
  function tapRow(slot, barId) {
    return loadTaps().then(function (t) {
      var e = t.bars[String(barId)], ids = Array.isArray(e) ? e : e && Array.isArray(e.beers) ? e.beers : [];
      if (!ids.length) { slot.hidden = true; return false; }
      return load().then(function (d) {
        var l = ids.map(function (id) { return d.byId[String(id)]; }).filter(Boolean);
        if (!l.length || !slot.isConnected) { slot.hidden = true; return false; }
        var upd = e && e.updated ? dayText(e.updated) : "";
        slot.className = "bl bl-tap";
        slot.innerHTML = '<h3 class="bl-h" style="margin-top:0">' + esc(tl("På kran", "On tap")) + "<b>" + esc(tl(l.length + " öl", l.length + " beers")) + "</b></h3>" +
          '<div class="bl-tap-row">' + l.map(function (b) { return '<button type="button" class="bl-tc" data-bl-beer="' + esc(b.id) + '">' + pic(b) + "<b>" + esc(b.name) + "</b><small>" + esc(styleLine(b)) + "</small></button>"; }).join("") + "</div>" +
          '<div class="bl-src">' + ic("info") + "<span>" + esc(tl("Listan kommer från krogen", "The list comes from the bar") + (upd ? tl(" · uppdaterad " + upd, " · updated " + upd) : "")) + "</span></div>";
        if (!slot.__bl) { slot.__bl = 1; wire(slot, {}); }
        fixPics(slot); slot.hidden = false;
        return true;
      });
    });
  }

  var B = W.BEERLIB = {
    load: load, data: function () { return data; }, call: call, online: online, on: on, srv: srv,
    favs: loadFavs, favSlot: favSlot, toggleFav: toggleFav, setSlot: setSlot, rate: rate, localRate: localRate,
    tab: tab, picker: picker, chatCard: chatCard, find: find, findMore: findMore, more: more, eanMore: eanMore, mineList: mineList, dayWord: dayWord,
    countryList: function () { return data ? countries() : []; }, loadCountry: loadCountry, breweryList: function () { return data ? breweries() : []; }, breweryBeers: breweryBeers,
    ccName: ccName, flag: flag, go: go, addBeer: addBeer, canAdd: canAdd, addHTML: addHTML, tonight: tonightNow, kindOf: function (b) { return stripKind(b); }, hasPic: hasPic, parseTip: parseTip, tipText: tipText, favCard: favCard, tapRow: tapRow,
    chatCards: chatCards, chatPick: chatPick, friendFavs: friendFavs,
    // builders for js/beerlib-pages.js and the hooks in profile / placecard
    h: { tl: tl, en: en, ic: ic, esc: esc, mk: mk, num: num, numT: numT, abvText: abvText, styleName: styleName, styleLine: styleLine, oneLine: oneLine,
      beerStyle: beerStyle, styleImg: styleImg, pic: pic, dayText: dayText, fixPics: fixPics, credit: credit, rowHTML: rowHTML, tileHTML: tileHTML, starsHTML: starsHTML,
      wire: wire, dot: dot, norm: norm, styleGroups: styleGroups, flName: flName, FL: FL, toast: toast, aboutLink: aboutLink, uid: function () { return ++uid; } },
    // Off until a lawyer has checked the Systembolaget link rules (LEGAL.md (e), KOVFS 2023:1; coordinator 19 Nov). Code is ready.
    flags: { systembolaget: false },
    // Untappd: no API key yet. A later module may set BEERLIB.untappd = function (beer) -> Promise<{rating, count}>; nothing is shown before.
    untappd: null,
    _kind: function (b) { return stripKind(b); }, lookOf: lookOf, _lev: lev,
    _reset: function () { data = null; dataP = null; srv.off = null; srv.find = false; moreAt = {}; vocab = null; aliasP = null; ccList = null; brCache = null; favs = null; favP = null; taps = null; tapsP = null; tabSt = { g: null, nBeer: 30, q: "", pick: 0, sx: {}, opts: {} }; }
  };
  if (W.PN) PN.mod("BEERLIB");
})();
