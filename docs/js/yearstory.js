/* PintsNow — PN.yearStory: "Ditt 2026" (lane pages, 1 Jan 2027; texts and rules: lane rewards). Before: "Öl Wrapped", a sharp card in half a sheet with big emoji.
   Full screen like a story, with the pages of the night report (js/after2.js story(), after2.css): the person's own character on each page, one thing
   per page, people first. A year comes by itself once in January, a month on 1 to 3 of each month (js/after.js autoWrapped); the door stands on Profil (js/profile.js).
   Data: my_wrapped (only my own numbers). The number of drinks is not in it (no reward for the glass). Few nights = fewer pages, never "1 kvällar".
   The picture to share: my character, nights, places and skål. No name, no place, no drinks, no friend.
   Beside me stand my real friends (only I see these pages), friends: n = from the n-th one. Before: four ready-made strangers in the dark.
   PN.yearStory = { show(d), pages(d) (pure, for tests) } */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {};
  var TYPE = { lager: "Lager", pilsner: "Pilsner", ipa: "IPA", apa: "APA", stout: "Stout", ale: "Ale", sour: "Sour" };
  function en() { return !!(W.I18N && W.I18N.lang === "en"); }
  function L(s, e) { return en() ? e : s; }
  function esc(s) { return W.U && W.U.esc ? W.U.esc(s) : String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function date(iso, o) { var t = Date.parse(String(iso || "") + "T12:00:00Z"); try { return isFinite(t) ? new Intl.DateTimeFormat(en() ? "en-GB" : "sv-SE", Object.assign({ timeZone: "UTC" }, o)).format(new Date(t)) : ""; } catch (e) { return ""; } }
  function cap(s) { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); }
  function n1(n, one, many) { return n + " " + (n === 1 ? one : many); }
  // one funny line of the old pool (js/after-content.js wrapped, with the dialects): only lines that fit these words, no count of drinks, no emoji in front
  function line(keys, v, no) {
    var all = (W.AFTER_CONTENT && W.AFTER_CONTENT.wrapped) || [], ok = [];
    if (en()) return no || "";
    for (var i = 0; i < all.length; i++) {
      var s = String(all[i]), ph = s.match(/\{\w+\}/g) || [];
      if (ph.length && !/wrapped/i.test(s) && ph.every(function (p) { return keys.indexOf(p.slice(1, -1)) >= 0; })) ok.push(s);
    }
    var t = ok.length ? ok[Math.floor(Math.random() * ok.length)] : "";
    return cap(t.replace(/^[^\p{L}\p{N}{"”'(]+/u, "").replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? String(v[k]) : ""; }));   // a line that begins with {bestNight}: "Lördag 21 november …"
  }
  function pages(d) {
    var year = d.kind === "year", nights = d.nights | 0, skal = (d.skal_given | 0) + (d.skal_got | 0), home = String(d.from || "") < "2027" ? 0 : d.home_nights | 0, bars = d.bars | 0;   // "Jag är hemma" had no button from 12 Nov 2026 to 1 Jan 2027: that number of 2026 is wrong
    var per = year ? String(d.from || "").slice(0, 4) : cap(date(d.from, { month: "long" }));
    var best = d.best_evening ? cap(date(d.best_evening, year ? { weekday: "long", day: "numeric", month: "long" } : { weekday: "long", day: "numeric" })) : "";
    var v = { nights: nights, favBar: d.fav_bar_name || "", bestNight: best.toLowerCase(), rank: d.title || "", topType: TYPE[d.top_type] || (d.top_type === "vete" ? L("Veteöl", "Wheat beer") : d.top_type === "alkfri" ? L("Alkoholfri", "Alcohol-free") : "") };
    var c = [{ type: "cover", sky: "dawn", pose: "vinka", mood: "jubel", kick: year ? L("Ditt år", "Your year") : L("Din månad", "Your month"), title: per, sub: year ? L("Så här blev kvällarna", "This is how your nights were") : L("Så här blev din månad ute", "This is how your month was"), big: 1 }];
    c.push({ type: "one", sky: "night", pose: "ga", mood: "glad", icon: "moon", kick: L("Kvällarna", "The nights"), title: n1(nights, L("kväll ute", "night out"), L("kvällar ute", "nights out")),
      sub: home ? L(n1(home, "gång", "gånger") + " sa du: jag är hemma", n1(home, "time", "times") + " you said: I am home") : "", punch: nights === 1 ? L("En kväll. Det räcker fint.", "One night. That is plenty.") : line(["nights"], v) });
    if (d.fav_bar_id && d.fav_bar_name && (d.fav_bar_nights | 0) > 1) c.push({ type: "one", sky: "lamp", pose: "hoft", mood: "glad", friends: 1, icon: "pin", kick: L("Stamkrogen", "Your regular"), title: d.fav_bar_name,
      sub: L(n1(d.fav_bar_nights | 0, "kväll där", "kvällar där"), n1(d.fav_bar_nights | 0, "night there", "nights there")), punch: line(["favBar"], v) });
    if (skal) c.push({ type: "one", sky: "ember", pose: "skal", mood: "jubel", friends: 3, icon: "cheers", kick: L("Skål", "Cheers"), title: skal + " " + L("skål", "cheers"),
      sub: L("Du gav " + (d.skal_given | 0) + " · du fick " + (d.skal_got | 0), "You gave " + (d.skal_given | 0) + " · you got " + (d.skal_got | 0)), punch: L("Det är folket som gör kvällen.", "People make the night.") });
    if (best && nights > 2) c.push({ type: "one", sky: "plum", pose: "dansa", mood: "jubel", icon: "star", kick: L("Bästa kvällen", "The best night"), title: best,
      sub: (d.best_bars | 0) > 1 ? L((d.best_bars | 0) + " ställen på en kväll", (d.best_bars | 0) + " places in one night") : "", punch: line(["bestNight"], v) });
    if (d.title) c.push({ type: "one", sky: "day", pose: "hoft", mood: "glad", rank: 1, kick: L("Din grad", "Your rank"), title: d.title, sub: "", punch: line(["rank"], v, L("", "Earned with patience, not with speed.")) });
    var st = [[String(nights), n1(nights, L("kväll ute", "night out"), L("kvällar ute", "nights out")).replace(/^\d+ /, ""), "moon"]];
    if (bars) st.push([String(bars), bars === 1 ? L("ställe", "place") : L("ställen", "places"), "pin"]);
    if (skal) st.push([String(skal), L("skål", "cheers"), "cheers"]);
    if (home) st.push([String(home), L("gånger tryggt hemma", "times home safe"), "home"]);
    var note = v.topType ? L("Din favorit: ", "Your favourite: ") + v.topType + "." : "";
    c.push({ type: "sum", sky: "sea", kick: per + L(" i siffror", " in numbers"), stats: st, note: note });
    return { per: per, year: year, cards: c };
  }
  function html(c) {
    var R = W.AFTER2.art, pic = "", h = '<div class="a2-kick">' + esc(c.kick) + "</div>";
    if (c.type === "sum") return '<div class="a2-txt">' + h + R.tiles(c.stats) + (c.note ? '<p class="a2-note">' + esc(c.note) + "</p>" : "") + "</div>";
    var me = '<div class="a2-solo">' + R.mine({ pose: c.pose, mood: c.mood }) + "</div>", rk = c.rank && W.RANKICO && W.RANKICO.indexOf ? W.RANKICO.indexOf(c.title) : -1;
    pic = (c.friends ? R.friends(c.friends - 1) : "") + me + (c.rank && rk >= 0 ? '<span class="a2-medal a2-rank"><i></i><b>' + W.RANKICO.svg(rk, 44) + "</b></span>" : c.icon ? R.medal(c.icon) : "");
    return '<div class="a2-pic" aria-hidden="true">' + pic + '</div><div class="a2-txt">' + h + '<h2 class="' + (c.big ? "a2-title" : "a2-name") + '">' + esc(c.title) + "</h2>" + (c.sub ? '<div class="a2-sub">' + esc(c.sub) + "</div>" : "") + (c.punch ? '<p class="a2-punch">' + esc(c.punch) + "</p>" : "") + "</div>";
  }
  function show(d) {
    var A2 = W.AFTER2, w; if (!A2 || !A2.story || !d) return false;
    w = pages(d);
    if (!(d.nights | 0)) { if (PN.toast) PN.toast(L("Ingen kväll ute den här perioden. Soffan tackar för sällskapet.", "No nights out in this period."), { cls: "water", ms: 5000 }); return false; }
    var name = w.year ? L("Ditt ", "Your ") + w.per : L("Din månad: ", "Your month: ") + w.per.toLowerCase(), last = w.cards[w.cards.length - 1];
    A2.story({ friends: 1, label: name, brand: name, cards: w.cards, html: html, file: "pintsnow-" + (w.year ? w.per : "manad"), text: name + " · pintsnow.com",
      foot: function (c) { return c !== last ? "" : '<div class="a2-row"><button type="button" class="a2-btn a2-pri" data-a2="share1">' + A2.art.ic("share") + "<span>" + esc(L("Dela bild", "Share picture")) + '</span></button><button type="button" class="a2-btn a2-sq" data-a2="save1" aria-label="' + esc(L("Spara bild", "Save picture")) + '">' + A2.art.ic("download") + "</button></div>"; },
      pic: function (c) { return c !== last && c.type !== "cover" ? null : { title: L("Mitt ", "My ") + (w.year ? w.per : w.per.toLowerCase()), sub: w.year ? L("Mitt år ute", "My year out") : L("Min månad ute", "My month out"), rows: last.stats.slice(0, 3).map(function (s) { return [s[0], s[1], ""]; }), figs: [A2.art.mine({ pose: "vinka", mood: "jubel" })], solo: 1, sky: "dawn" }; } });
    return true;
  }
  PN.yearStory = { show: show, pages: pages };
  if (PN.mod) PN.mod("yearStory");
})();
