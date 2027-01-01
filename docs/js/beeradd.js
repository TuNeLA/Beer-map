/* PintsNow — BEERADD: add a missing beer in 10-15 s (owner I-160 "beer menu 10x", ux-review BM-02, lane bmadd, 17 Dec 2026).
   PN.beeradd.open({ q, ean, kind, mount, onPick, onClose, from }) opens the form (plan/beermenu mockup-10x.png screen 2):
   Namn (from the search text or the label words), Bryggeri (valfritt, the library's breweries as suggestions), Sort (the 10
   kinds of the ÖL! strip, required), Land (valfritt: Sverige + my 2 last countries + "Annat land …", flags drawn in CSS) and
   "Lägg till och välj". mount = render inside the caller's panel (lane BM-ui); none = an own bottom sheet (✕, Esc, Android back).
   - Same rules as the server (supabase/migrations/0553_user_beers.sql beer_add): BEERADD_RULES below, tests/unit/beeradd.test.mjs.
   - A beer that the library already has (same EAN, or same name key + brewery) is picked from the library: no new beer.
     The server also looks in the full catalogue (0552): an answer with src 'off' / 'wd' is that catalogue beer (lane bmadd2).
   - "Lägg till och välj" = beer_add, then the same path as "Jag dricker den här" on a beer page (MYBEER.pick): the ÖL! button
     shows the beer. onPick(beer) given = the caller confirms (no toast); else ONE toast. One pop-up per tap.
   - New beers are visible at once to the adder ('mine'); others see them after 3 adds or an owner check (server rule).
   - Offline, no account yet, or an old server: the beer is kept on this phone (olnu.beeradd.q, max 10) with an id "u_<time>",
     picked at once, and sent later (online event, app back in front, next open). The server id then replaces the phone id.
   - Terms: before the first add, one short line says what we store, that others may see the beer name later, and that a
     wrong beer can be reported; the app rules (SAFETY.ensureTerms) are asked as for a review.
   Also for BM-ui: PN.beeradd.mine() (my added beers on this phone), refresh() (user_beers_for_me), search(q, lim)
   (user_beer_search, same rows as beer_search), report(id, reason) (beer_report), flush(), rules.
   Texts: sv + en (I18N.L). No emoji in strings. CSS: docs/beeradd.css (lazy, tokens only). Reduced motion: no slide.
   Tests: tests/e2e/bmadd-pw.js (Chromium + WebKit), tests/unit/beeradd.test.mjs. */
(function () {
  "use strict";
  var W = window, D = W.document;
  var KINDS = ["lager", "pilsner", "ipa", "apa", "stout", "vete", "ale", "sour", "alkfri", "annan"];
  var LS_Q = "olnu.beeradd.q", LS_MINE = "olnu.beeradd.mine", LS_CC = "olnu.beeradd.cc", LS_TERMS = "olnu.beeradd.terms";
  var CC = ["SE", "DK", "NO", "FI", "IS", "DE", "CZ", "BE", "NL", "GB", "IE", "FR", "IT", "ES", "PL", "AT", "EE", "US", "MX", "JP"];
  var CCN = { SE: ["Sverige", "Sweden"], DK: ["Danmark", "Denmark"], NO: ["Norge", "Norway"], FI: ["Finland", "Finland"], IS: ["Island", "Iceland"],
    DE: ["Tyskland", "Germany"], CZ: ["Tjeckien", "Czechia"], BE: ["Belgien", "Belgium"], NL: ["Nederländerna", "Netherlands"],
    GB: ["Storbritannien", "United Kingdom"], IE: ["Irland", "Ireland"], FR: ["Frankrike", "France"], IT: ["Italien", "Italy"],
    ES: ["Spanien", "Spain"], PL: ["Polen", "Poland"], AT: ["Österrike", "Austria"], EE: ["Estland", "Estonia"], US: ["USA", "USA"],
    MX: ["Mexiko", "Mexico"], JP: ["Japan", "Japan"] };
  var KINDN = { lager: ["Lager", "Lager"], pilsner: ["Pilsner", "Pilsner"], ipa: ["IPA", "IPA"], apa: ["APA", "APA"], stout: ["Stout/Porter", "Stout/Porter"],
    vete: ["Veteöl", "Wheat beer"], ale: ["Ale", "Ale"], sour: ["Sour", "Sour"], alkfri: ["Alkoholfri", "Alcohol-free"], annan: ["Annan", "Other"] };

  /* ---------- the rules (the same as beer_add in 0553; pure, no DOM) ---------- */
  // Latin (with accents), Greek and Cyrillic letters, digits and a few signs (the same class as olnu_ub_bad in 0553)
  var OKCH = /^[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u0370-\u03FF\u0400-\u04FF0-9 .,'\u2019&+\/!?():#%\u00B0-]+$/;
  var HASLET = /[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u0370-\u03FF\u0400-\u04FF]/;
  // data words (folded), not texts: a whole name that is junk; beer and pack words; company words of a brewery
  var JUNK = /^(test|testing|testar|asdf|asdfg|qwerty|hej|hello|lol|abc|xxx|ol|beer|oel|okand|unknown|vet ej|vet inte|nej|ja|ingen|none|null|undefined|namn|name)$/;
  var BAD = /(^| )(fuck|shit|kuk|bajs|porr|porn|hitler|nazi|heil|cunt|fitt|neger|nigg)/;
  var BEERW = /^(beer|bier|biere|birra|cerveza|cervesa|cerveja|ol|olut|alus|piwo|pivo|bryggeri|brewery|brewing|brauerei|flaska|flasche|bottle|can|burk|boks|dose|lata|st|stk|pk|pack|x|cl|ml|l)$/;
  var COW = /^(as|ab|a|s|sa|bv|b|v|ag|gmbh|ltd|inc|co|oy|aps|nv|srl|spa|plc|the|de|la|le|and|och|og|bryggeri|brewery|brewing|brewers|brouwerij|brauerei|bryghus|bryggerier|group|beer|bier|ol|olut)$/;
  function clean(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }
  function fold(s) {
    return String(s == null ? "" : s).toLowerCase().replace(/æ/g, "ae").replace(/ø/g, "o").replace(/œ/g, "oe").replace(/ß/g, "ss").replace(/ł/g, "l")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\u03b1-\u03c9\u0430-\u044f]+/g, " ").trim();
  }
  function words(s, skip) { var o = []; fold(s).split(" ").forEach(function (w) { if (w && skip(w) && o.indexOf(w) < 0) o.push(w); }); return o.sort().join(" "); }
  function key(name) {
    return words(String(name == null ? "" : name).replace(/([0-9]+([.,][0-9]+)?) ?(cl|ml|l)\b/gi, " "), function (w) {
      return !BEERW.test(w) && !/^(33|50|150|250|275|330|355|440|500|568|660|750)$/.test(w) && !/^x[0-9]+$/.test(w);
    });
  }
  function brewKey(b) { return words(b, function (w) { return !COW.test(w); }); }
  function ean(s) {
    var v = String(s == null ? "" : s).replace(/\D/g, "");
    if (v.length === 12) v = "0" + v;
    if (v.length !== 8 && v.length !== 13) return null;
    var n = v.length, sum = 0;
    for (var i = 1; i < n; i++) sum += +v[n - 1 - i] * (i % 2 ? 3 : 1);
    return (10 - sum % 10) % 10 === +v[n - 1] ? v : null;
  }
  // null = ok, else the error code ("bad_name" / "bad_brewery" / "bad_word")
  function bad(v, kind) {
    v = clean(v);
    var e = "bad_" + kind;
    if (v.length < 2 || v.length > 60 || !OKCH.test(v) || !HASLET.test(v)) return e;
    if (/(https?:|www\.|@|\.(com|se|net|org|io|nu|eu|info)\b)/i.test(v) || /[0-9]{7,}/.test(v.replace(/[ .\/-]/g, "")) || /(.)\1{4,}/.test(v)) return e;
    var f = fold(v);
    if (JUNK.test(f) || BAD.test(f)) return "bad_word";
    return null;
  }
  // x = { name, brewery, style, country, ean } -> { ok, err, field, v (clean values for beer_add) }
  function check(x) {
    var v = { name: clean(x.name), brewery: clean(x.brewery), style: String(x.style || "").toLowerCase(), country: clean(x.country).toUpperCase(), ean: clean(x.ean) };
    var e = bad(v.name, "name");
    if (!e && !key(v.name)) e = "bad_name";
    if (e) return { ok: false, err: e, field: "name", v: v };
    if (v.brewery && (e = bad(v.brewery, "brewery"))) return { ok: false, err: e, field: "brewery", v: v };
    if (KINDS.indexOf(v.style) < 0) return { ok: false, err: "bad_style", field: "style", v: v };
    if (v.country && !/^[A-Z]{2}$/.test(v.country)) return { ok: false, err: "bad_country", field: "country", v: v };
    if (v.ean) { var en = ean(v.ean); if (!en) return { ok: false, err: "bad_ean", field: "ean", v: v }; v.ean = en; }
    return { ok: true, err: null, field: null, v: v };
  }
  // the same beer: same EAN, or same name key and brewery key (an empty brewery matches any)
  function same(a, b) {
    if (a.ean && b.ean && ean(a.ean) && ean(a.ean) === ean(b.ean)) return true;
    var k = key(a.name); if (!k || k !== key(b.name)) return false;
    var x = brewKey(a.brewery), y = brewKey(b.brewery);
    return !x || !y || x === y;
  }
  var RULES = { KINDS: KINDS, clean: clean, fold: fold, key: key, brewKey: brewKey, ean: ean, bad: bad, check: check, same: same };
  W.BEERADD_RULES = RULES;

  /* ---------- small helpers ---------- */
  function L(sv, en) { try { if (W.I18N && W.I18N.L) return W.I18N.L(sv, en); } catch (e) {} return W.I18N && W.I18N.lang === "en" ? en : sv; }
  function en() { return !!(W.I18N && W.I18N.lang === "en"); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function ic(n) { try { return W.PNI && W.PNI.svg ? W.PNI.svg(n) : ""; } catch (e) { return ""; } }
  function lsGet(k, d) { try { var v = JSON.parse(W.localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { W.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function toast(t, o) { try { if (W.PN && PN.toast) PN.toast(t, o || {}); } catch (e) {} }
  function authed() { try { return !!(W.PN && PN.rpc && PN.LIVE && PN.s && PN.s.authed); } catch (e) { return false; } }
  function online() { return !(W.navigator && W.navigator.onLine === false); }
  function errText(e) { return String(e && ((e.code || "") + " " + (e.message || "")) || ""); }
  function missing(e) { return /PGRST202|Could not find the function/i.test(errText(e)); }
  function netErr(e) { return !e || /fetch|network|timeout|Load failed|offline|net\b|abort/i.test(errText(e)) || /^\s*$/.test(errText(e)); }
  function kindName(k) {
    try { var m = W.I18N && W.I18N.t ? W.I18N.t("bpTypes") : null; if (m && typeof m === "object" && m[k]) return String(m[k]); } catch (e) {}
    return (KINDN[k] || [k, k])[en() ? 1 : 0];
  }
  function ccName(c) { var n = CCN[c]; return n ? n[en() ? 1 : 0] : c; }
  function rpc(fn, args) {
    if (!authed()) return Promise.resolve({ data: null, error: { message: "local" }, local: true });
    return Promise.resolve(PN.rpc(fn, args || {})).then(function (r) {
      r = r || {};
      var d = r.data; try { if (PN.parseData) d = PN.parseData(d); } catch (e) {}
      return { data: r.error ? null : d, error: r.error || null };
    }, function (e) { return { data: null, error: e || { message: "net" } }; });
  }
  function lib() { try { var B = W.BEERLIB; return B && B.data ? B.data() : null; } catch (e) { return null; } }
  // the library files, when the library code is on the page (the scanner and the Öl search load it): at most 1.5 s
  function libReady() {
    var B = W.BEERLIB; if (lib() || !B || !B.load) return Promise.resolve(lib());
    return Promise.race([Promise.resolve(B.load())["catch"](function () {}), new Promise(function (r) { setTimeout(r, 1500); })]).then(lib, lib);
  }

  /* ---------- my added beers on this phone + the queue ---------- */
  function mine() { var l = lsGet(LS_MINE, []); return Array.isArray(l) ? l.filter(function (b) { return b && typeof b.id === "string" && b.n; }) : []; }
  function keepMine(b) {
    var l = mine().filter(function (x) { return x.id !== b.id; });
    l.unshift({ id: b.id, n: b.n, b: b.b || null, s: b.s, c: b.c || null, e: b.e || null, st: b.st || "mine", at: b.at || Date.now(), src: "user" });
    lsSet(LS_MINE, l.slice(0, 50));
  }
  function queue() { var q = lsGet(LS_Q, []); return Array.isArray(q) ? q : []; }
  function tmpId() { return "u_" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  function rowOf(v, id, st) { return { id: id, n: v.name, b: v.brewery || null, s: v.style, c: v.country || null, e: v.ean || null, st: st, src: "user" }; }
  var srv = { missing: false }, flushing = null;
  // send the queued beers (one at a time). A sent beer gets its server id (also on the ÖL! button when it is my beer now).
  function flush() {
    if (flushing) return flushing;
    var q = queue();
    if (!q.length || !online() || !authed() || srv.missing) return Promise.resolve(0);
    var sent = 0;
    flushing = q.reduce(function (p, it) {
      return p.then(function () {
        return rpc("beer_add", it.args).then(function (r) {
          if (r.error && (missing(r.error) || netErr(r.error) || /slow_down/.test(errText(r.error)))) { if (missing(r.error)) srv.missing = true; return; }
          lsSet(LS_Q, queue().filter(function (x) { return x.tmp !== it.tmp; }));
          var l = mine().filter(function (x) { return x.id !== it.tmp; });
          lsSet(LS_MINE, l);
          if (r.error) return;   // refused by the server (word filter): it stays a beer on this phone only for tonight
          var d = r.data || {};
          if (isCat(d)) {   // the catalogue has it: that beer, not a user beer (not in my list)
            sent++; var cb = fromCat(d, { name: it.args.p_name, style: it.args.p_style });
            try { var M0 = W.MYBEER, c0 = M0 && M0.current(); if (c0 && c0.id === it.tmp) M0.pick({ id: cb.id, n: cb.n, t: cb.s, br: cb.b || "", look: cb.look }); } catch (e) {}
            return;
          }
          var b = { id: d.id, n: d.n || it.args.p_name, b: d.b, s: d.s || it.args.p_style, c: d.c, e: d.e, st: d.status === "dup" ? (d.live ? "live" : "mine") : "mine" };
          keepMine(b); sent++;
          try { var M = W.MYBEER, c = M && M.current(); if (c && c.id === it.tmp) M.pick({ id: b.id, n: b.n, t: b.s }); } catch (e) {}
        });
      });
    }, Promise.resolve()).then(function () { flushing = null; return sent; }, function () { flushing = null; return sent; });
    return flushing;
  }

  /* ---------- a catalogue answer (lane bmadd2): beer_add found the beer in the catalogue (0552 beer_catalog) ---------- */
  // src 'off' / 'wd' / ... = a catalogue beer: picked like a library beer, NOT kept in my added beers. s = a catalogue style id
  // (styles.json) -> one of the 10 kinds by the library's own map; not known -> the kind chosen in the form.
  function isCat(d) { return !!(d && d.id && d.src && d.src !== "user"); }
  function fromCat(d, v) {
    var B = W.BEERLIB, row = { id: d.id, name: d.n || v.name, brewery: d.b || "", style: d.s || "", af: d.af ? 1 : 0, abv: d.a == null ? null : d.a }, t = null, lk = null;
    try { if (B && B._kind) t = B._kind(row); if (B && B.lookOf) lk = B.lookOf(row); } catch (e) {}
    return { id: d.id, n: row.name, b: d.b || null, s: t && t !== "annan" ? t : v.style, look: lk, lib: true, src: d.src };
  }

  /* ---------- pick: the same path as "Jag dricker den här" (beerlib-pages nowTap) ---------- */
  function pick(b, o) {
    var M = W.MYBEER, n = null;
    try { if (M) n = M.pick({ id: b.id, n: b.n, t: b.s || "annan", br: b.b || "", look: b.look || null }); } catch (e) {}
    if (o && typeof o.onPick === "function") { try { o.onPick(b); } catch (e) {} return; }
    var sn = !(W.MAINKIND && W.MAINKIND.owns()) && n && n.look && n.look.sn;   // my big button says CIDER! …: it does not show my beer (lane drinks)
    toast(b.queued ? L("Sparad i telefonen. Den skickas när du har nät.", "Saved on the phone. It is sent when you have a signal.")
      : b.dupe ? (sn ? L("Den fanns redan. ÖL!-knappen visar nu " + sn + ".", "It was there already. The BEER! button now shows " + sn + ".")
        : L("Den fanns redan. Vald som din öl nu.", "It was there already. Chosen as your beer now."))
      : sn ? L("Tillagd. ÖL!-knappen visar nu " + sn + ".", "Added. The BEER! button now shows " + sn + ".") : L("Tillagd som din öl nu.", "Added as your beer now."));
  }
  // a library beer that is the same as the form -> its row (no new beer)
  function fromLib(v) {
    var d = lib(); if (!d) return null;
    var e = v.ean && ean(v.ean), b = e && d.byId ? (d.byId[e] || d.byId[e.replace(/^0/, "")]) : null;
    if (!b && d.beers) for (var i = 0; i < d.beers.length; i++) { var x = d.beers[i]; if (same({ name: v.name, brewery: v.brewery }, { name: x.name, brewery: x.brewery })) { b = x; break; } }
    if (!b) return null;
    var B = W.BEERLIB, t = "annan", lk = null;
    try { t = B._kind(b); lk = B.lookOf(b); } catch (e) {}
    return { id: b.id, n: b.name, b: b.brewery || null, s: t, look: lk, lib: true };
  }
  function fromMine(v) { var l = mine(); for (var i = 0; i < l.length; i++) if (same({ name: v.name, brewery: v.brewery, ean: v.ean }, { name: l[i].n, brewery: l[i].b, ean: l[i].e })) return l[i]; return null; }
  function errMsg(code) {
    return ({
      bad_name: L("Skriv ölens namn (2–60 tecken, inga länkar).", "Type the beer name (2–60 characters, no links)."),
      bad_brewery: L("Bryggeriet: 2–60 tecken, inga länkar.", "Brewery: 2–60 characters, no links."),
      bad_word: L("Det namnet går inte att använda.", "That name can not be used."),
      bad_style: L("Välj en sort.", "Choose a kind."),
      bad_ean: L("Streckkoden stämmer inte. Ta bort den eller skanna igen.", "The barcode is not right. Remove it or scan again."),
      slow_down: L("Du har lagt till många öl idag. Försök igen i morgon.", "You added many beers today. Try again tomorrow."),
      hidden_beer: L("Den ölen är dold efter anmälningar.", "That beer is hidden after reports.")
    })[code] || L("Det gick inte. Försök igen.", "That did not work. Try again.");
  }
  // the add itself: library / my list first, then the server, else the queue. -> Promise<{ beer } | { err }>
  function add(v) { return libReady().then(function () { return add2(v); }); }
  function add2(v) {
    var lb = fromLib(v); if (lb) return Promise.resolve({ beer: lb, dup: true });
    var mb = fromMine(v); if (mb) return Promise.resolve({ beer: mb, dup: true });
    var args = { p_name: v.name, p_brewery: v.brewery || null, p_style: v.style, p_country: v.country || null, p_ean: v.ean || null };
    var toQueue = function () {
      var id = tmpId(), q = queue().filter(function (x) { return !same({ name: x.args.p_name, brewery: x.args.p_brewery, ean: x.args.p_ean }, v); });
      if (q.length >= 10) return { err: "slow_down" };
      q.push({ tmp: id, args: args, at: Date.now() }); lsSet(LS_Q, q);
      var b = rowOf(v, id, "phone"); b.queued = true; keepMine(b);
      return { beer: b, queued: true };
    };
    if (!online() || !authed() || srv.missing) return Promise.resolve(toQueue());
    return rpc("beer_add", args).then(function (r) {
      if (r.error) {
        if (missing(r.error)) { srv.missing = true; return toQueue(); }
        if (netErr(r.error)) return toQueue();
        var m = /(bad_[a-z]+|slow_down|hidden_beer)/.exec(errText(r.error));
        return { err: m ? m[1] : "fail" };
      }
      var d = r.data || {};
      if (!d.id) return { err: "fail" };
      if (isCat(d)) return { beer: fromCat(d, v), dup: true };
      var b = { id: d.id, n: d.n || v.name, b: d.b || null, s: d.s || v.style, c: d.c || null, e: d.e || null, st: d.status === "dup" ? (d.live ? "live" : "mine") : "mine" };
      keepMine(b);
      return { beer: b, dup: d.status === "dup" };
    });
  }

  /* ---------- the form ---------- */
  var ui = null, hist = 0, selfBack = null;
  function css() {
    var n = D.querySelector('link[rel="x-lazy-css"][href*="beeradd.css"],link[rel="stylesheet"][href*="beeradd.css"]');
    var href = n ? n.getAttribute("href") : "./beeradd.css";
    if (D.querySelector('link[rel="stylesheet"][href="' + href + '"]')) return;
    var l = D.createElement("link"); l.rel = "stylesheet"; l.href = href; D.head.appendChild(l);
  }
  function ccRow(sel) {
    var last = lsGet(LS_CC, ["CZ", "DE"]); last = Array.isArray(last) ? last.filter(function (c) { return CCN[c] && c !== "SE"; }) : [];
    var row = ["SE"].concat(last.concat(["CZ", "DE"]).filter(function (c, i, a) { return a.indexOf(c) === i; }).slice(0, 2));
    if (sel && row.indexOf(sel) < 0) row.push(sel);
    return row;
  }
  function ccChip(c, sel) {
    return '<button type="button" class="bad-chip bad-cc" role="radio" aria-checked="' + (c === sel) + '" data-bad-cc="' + c + '"><i class="bad-fl" data-c="' + c + '" aria-hidden="true"></i><span>' + esc(ccName(c)) + "</span></button>";
  }
  function ccHTML(sel, more) {
    var row = ccRow(sel), h = row.map(function (c) { return ccChip(c, sel); }).join("");
    if (!more) h += '<button type="button" class="bad-chip bad-more" data-bad="more" aria-expanded="false"><span>' + esc(L("Annat land …", "Other country …")) + "</span></button>";
    else h += CC.filter(function (c) { return row.indexOf(c) < 0; }).map(function (c) { return ccChip(c, sel); }).join("");
    return h;
  }
  function formHTML(st) {
    var kinds = KINDS.map(function (k) { return '<button type="button" class="bad-chip" role="radio" aria-checked="' + (st.kind === k) + '" data-bad-kind="' + k + '"><span>' + esc(kindName(k)) + "</span></button>"; }).join("");
    var terms = !lsGet(LS_TERMS, 0);
    return '<form class="bad-form" novalidate>' +
      '<label class="bad-f"><span class="bad-l">' + esc(L("Namn", "Name")) + '</span><input class="bad-in" name="name" maxlength="60" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="next" value="' + esc(st.name) + '" aria-describedby="bad-err"></label>' +
      '<label class="bad-f"><span class="bad-l">' + esc(L("Bryggeri (valfritt)", "Brewery (optional)")) + '</span><input class="bad-in" name="brewery" maxlength="60" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" list="bad-brews" placeholder="' + esc(L("t.ex. Heineken", "e.g. Heineken")) + '"></label>' +
      '<datalist id="bad-brews"></datalist>' +
      (st.ean ? '<p class="bad-ean"><span>' + esc(L("Streckkod", "Barcode")) + " " + esc(st.ean) + '</span><button type="button" class="bad-x2" data-bad="noean" aria-label="' + esc(L("Ta bort streckkoden", "Remove the barcode")) + '">' + ic("x") + "</button></p>" : "") +
      '<h3 class="bad-h" id="bad-kh">' + esc(L("Sort", "Kind")) + '</h3><div class="bad-chips" role="radiogroup" aria-labelledby="bad-kh">' + kinds + "</div>" +
      '<h3 class="bad-h" id="bad-ch">' + esc(L("Land (valfritt)", "Country (optional)")) + '</h3><div class="bad-chips bad-ccs" role="radiogroup" aria-labelledby="bad-ch">' + ccHTML(st.cc, false) + "</div>" +
      '<p class="bad-err" id="bad-err" role="status" aria-live="polite"></p>' +
      '<button type="submit" class="bad-go">' + esc(L("Lägg till och välj", "Add and choose")) + "</button>" +
      (terms ? '<p class="bad-note bad-terms">' + esc(L("Vi sparar namn, bryggeri, sort, land och streckkod, och att du lade till ölen. Andra kan se ölens namn senare, aldrig vem du är. En fel öl går att anmäla.",
        "We store the name, brewery, kind, country and barcode, and that you added the beer. Others may see the beer name later, never who you are. A wrong beer can be reported.")) + "</p>" : "") +
      '<p class="bad-note">' + esc(L("Syns direkt för dig. Andra ser den när 3 personer har lagt till samma öl, eller när vi har kollat den.",
        "You see it at once. Others see it when 3 people have added the same beer, or when we have checked it.")) + "</p></form>";
  }
  function brews(dl) {
    var d = lib(); if (!d || !d.beers || !dl) return;
    var seen = {}, h = [];
    for (var i = 0; i < d.beers.length && h.length < 400; i++) { var b = clean(d.beers[i].brewery); if (b && !seen[b.toLowerCase()]) { seen[b.toLowerCase()] = 1; h.push('<option value="' + esc(b) + '">'); } }
    dl.innerHTML = h.join("");
  }
  function say(t) { if (ui) { ui.err.textContent = t || ""; ui.err.hidden = !t; } }
  function mark(field) {
    if (!ui) return;
    ["name", "brewery"].forEach(function (f) { var i = ui.form.elements[f]; if (i) { if (f === field) i.setAttribute("aria-invalid", "true"); else i.removeAttribute("aria-invalid"); } });
    ui.root.querySelectorAll(".bad-chips").forEach(function (c) { c.classList.toggle("bad-need", field === "style" && !c.classList.contains("bad-ccs")); });
  }
  function radio(box, attr, val) {
    box.querySelectorAll("[" + attr + "]").forEach(function (b) { b.setAttribute("aria-checked", String(b.getAttribute(attr) === val)); });
  }
  function onClick(e) {
    var t = e.target && e.target.closest ? e.target : null; if (!t || !ui) return;
    var k = t.closest("[data-bad-kind]"), c = t.closest("[data-bad-cc]"), a = t.closest("[data-bad]");
    if (k) { ui.st.kind = k.getAttribute("data-bad-kind"); radio(ui.root, "data-bad-kind", ui.st.kind); mark(null); say(""); return; }
    if (c) { var v = c.getAttribute("data-bad-cc"); ui.st.cc = ui.st.cc === v ? "" : v; radio(ui.root, "data-bad-cc", ui.st.cc); return; }
    if (!a) return;
    var act = a.getAttribute("data-bad");
    if (act === "close") close();
    else if (act === "more") { ui.ccs.innerHTML = ccHTML(ui.st.cc, true); ui.more = true; try { ui.ccs.querySelector("[data-bad-cc]").focus({ preventScroll: true }); } catch (x) {} }
    else if (act === "noean") { ui.st.ean = ""; var p = a.closest(".bad-ean"); if (p) p.remove(); say(""); }
  }
  function submit(e) {
    if (e) e.preventDefault();
    if (!ui || ui.busy) return;
    var f = ui.form.elements, r = check({ name: f.name.value, brewery: f.brewery.value, style: ui.st.kind, country: ui.st.cc, ean: ui.st.ean });
    if (!r.ok) { say(errMsg(r.err)); mark(r.field); if (r.field === "name" || r.field === "brewery") try { f[r.field].focus(); } catch (x) {} return; }
    mark(null); say("");
    var gate = W.SAFETY && W.SAFETY.ensureTerms ? W.SAFETY.ensureTerms() : Promise.resolve(true);
    ui.busy = true; ui.go.disabled = true;
    var my = ui;
    Promise.resolve(gate).then(function (ok) {
      if (!ok) return { stop: true };
      return add(r.v);
    }).then(function (res) {
      if (ui !== my) return;
      ui.busy = false; ui.go.disabled = false;
      if (!res || res.stop) return;
      if (res.err) { say(errMsg(res.err)); return; }
      lsSet(LS_TERMS, 1);
      if (r.v.country) lsSet(LS_CC, [r.v.country].concat(lsGet(LS_CC, []).filter(function (c) { return c !== r.v.country; })).slice(0, 3));
      var o = ui.o, b = res.beer;
      if (res.dup && b) b.dupe = true;
      close(function () { pick(b, o); });
    }, function () { if (ui === my) { ui.busy = false; ui.go.disabled = false; say(errMsg("fail")); } });
  }
  function build(o) {
    var st = { name: "", ean: "", kind: KINDS.indexOf(o.kind) >= 0 ? o.kind : "", cc: "" };
    var q = clean(o.q), e = ean(o.ean) || (/^\d{8,14}$/.test(q) ? ean(q) : null);
    if (e) st.ean = e;
    if (q && !/^\d{8,14}$/.test(q)) st.name = q.slice(0, 60);
    var own = !o.mount, root = D.createElement("div");
    root.className = own ? "bad" : "bad bad-in-panel"; root.id = "bad";
    if (own) { root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-labelledby", "bad-title"); }
    root.innerHTML = (own ? '<div class="bad-dim" data-bad="close" aria-hidden="true"></div><div class="bad-sheet"><i class="bad-grip" aria-hidden="true"></i>' : '<div class="bad-sheet">') +
      '<div class="bad-top"><h2 class="bad-title" id="bad-title">' + esc(L("Lägg till en öl", "Add a beer")) + "</h2>" +
      (own ? '<button type="button" class="bad-x" data-bad="close" aria-label="' + esc(L("Stäng", "Close")) + '">' + ic("x") + "</button>" : "") + "</div>" +
      formHTML(st) + "</div>";
    var u = { root: root, o: o, st: st, own: own, busy: false, form: root.querySelector("form"), err: root.querySelector(".bad-err"), go: root.querySelector(".bad-go"), ccs: root.querySelector(".bad-ccs") };
    u.err.hidden = true;
    root.addEventListener("click", onClick);
    u.form.addEventListener("submit", submit);
    u.form.elements.name.addEventListener("input", function () { say(""); mark(null); });
    libReady().then(function () { if (ui === u) brews(root.querySelector("#bad-brews")); });
    return u;
  }

  /* ---------- open / close (own sheet: Esc, Android back) ---------- */
  function onKey(e) { if (e.key === "Escape" && ui && ui.own) { e.preventDefault(); e.stopPropagation(); close(); } }
  function onPop(e) {
    if (selfBack) { var f = selfBack; selfBack = null; f(); return; }
    if (ui && ui.own && !(e.state && e.state.pnBad === hist)) { hist = 0; close(); }
  }
  function open(o) {
    o = o || {};
    if (ui) close();
    css();
    ui = build(o);
    if (ui.own) {
      D.body.appendChild(ui.root); D.body.classList.add("bad-open");
      W.addEventListener("keydown", onKey, true); W.addEventListener("popstate", onPop);
      try { var hs = history.state || {}, s = {}; for (var k in hs) s[k] = hs[k]; hist = Date.now(); s.pnBad = hist; history.pushState(s, ""); } catch (e) { hist = 0; }
    } else { o.mount.innerHTML = ""; o.mount.appendChild(ui.root); }
    var inp = ui.form.elements.name;
    try { if (!inp.value) inp.focus({ preventScroll: true }); else ui.root.querySelector("[data-bad-kind]").focus({ preventScroll: true }); } catch (e) {}
    flush();
    return true;
  }
  function close(after) {
    if (!ui) { if (after) after(); return; }
    var u = ui; ui = null;
    u.root.remove();
    if (!u.own) { if (after) after(); else if (u.o.onClose) try { u.o.onClose(); } catch (e) {} return; }
    D.body.classList.remove("bad-open");
    W.removeEventListener("keydown", onKey, true);
    var then = function () { W.removeEventListener("popstate", onPop); if (after) after(); else if (u.o.onClose) try { u.o.onClose(); } catch (e) {} };
    var hs = null; try { hs = history.state; } catch (e) {}
    if (hist && hs && hs.pnBad === hist) {
      hist = 0;
      var done = false, fin = function () { if (done) return; done = true; selfBack = null; then(); };
      selfBack = fin; setTimeout(fin, 450);
      try { history.back(); } catch (e) { fin(); }
    } else { hist = 0; then(); }
  }

  /* ---------- for BM-ui: search, my list, report ---------- */
  function search(q, lim) {
    var fq = fold(q); if (!fq) return Promise.resolve([]);
    var local = mine().filter(function (b) { return (fold(b.n) + " " + fold(b.b)).indexOf(fq) >= 0 || (b.e && b.e === ean(q)); });
    return rpc("user_beer_search", { p_q: String(q).slice(0, 60), p_lim: lim || 20 }).then(function (r) {
      var rows = Array.isArray(r.data) ? r.data : [], ids = {};
      rows.forEach(function (x) { ids[x.id] = 1; });
      return rows.concat(local.filter(function (b) { return !ids[b.id]; }).map(function (b) { return { id: b.id, n: b.n, b: b.b, s: b.s, c: b.c, a: null, e: b.e, p: 0, src: "user", mine: true, st: b.st }; }));
    });
  }
  function refresh() {
    return rpc("user_beers_for_me", {}).then(function (r) {
      if (!Array.isArray(r.data)) return mine();
      var phone = mine().filter(function (b) { return /^u_/.test(b.id); });
      lsSet(LS_MINE, phone.concat(r.data.map(function (x) { return { id: x.id, n: x.n, b: x.b, s: x.s, c: x.c, e: x.e, st: x.st, at: Date.parse(x.at) || 0, src: "user" }; })).slice(0, 50));
      return mine();
    });
  }
  function report(id, reason) { return rpc("beer_report", { p_id: id, p_reason: reason || "other" }).then(function (r) { return r.error ? { error: r.error } : r.data; }); }

  var API = { open: open, close: close, flush: flush, mine: mine, refresh: refresh, search: search, report: report, rules: RULES,
    _state: function () { return { open: !!ui, own: !!(ui && ui.own), st: ui ? ui.st : null, q: queue(), srv: srv }; } };
  W.BEERADD = API;
  if (W.PN) { PN.beeradd = API; PN.mod("BEERADD"); }
  // send what waits: when the net comes back, when the app comes to the front, and once a few seconds after the start
  W.addEventListener("online", function () { flush(); });
  if (D.addEventListener) D.addEventListener("visibilitychange", function () { if (D.visibilityState === "visible") flush(); });
  if (queue().length) setTimeout(flush, 4000);
})();
