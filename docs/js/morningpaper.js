/* PintsNow — PN.morningPaper: "Bakisrapporten", my own morning after (lane pages, 1 Jan 2027). Comes by itself the next morning when the group has no
   night report, and from "Din egen kväll" in the night report. Before: a sharp card in a sheet, the same two lines three times, a cut button, "Öl 5" first.
   Three pages in the full-screen look of the night report (js/after2.js story(), after2.css):
     1 good morning, one kind line · 2 my night with my own times (only I see it, no picture to share) · 3 take care of yourself
   The safety question "Kom alla hem?" comes before this on its own screen (js/after.js showBakis). Every drink with its time = Min kväll (js/nightlog.js).
   A night without alcohol (I drove, 0,0) has no hangover: then it is "Din morgon", with the calm lines (reader pages-f, 2 Jan 2027).
   PN.morningPaper = { show(d), dry(d), pages(d) (tests) }, d = the answer of my_night_report. */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {};
  function en() { return !!(W.I18N && W.I18N.lang === "en"); }
  function L(s, e) { return en() ? e : s; }
  function esc(s) { return W.U && W.U.esc ? W.U.esc(s) : String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function hm(iso) { var t = Date.parse(iso || ""); if (!isFinite(t)) return ""; try { return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t)); } catch (e) { return ""; } }
  function day(iso) { var t = Date.parse(String(iso || "") + "T12:00:00Z"); try { return isFinite(t) ? new Intl.DateTimeFormat(en() ? "en-GB" : "sv-SE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(t)) : ""; } catch (e) { return ""; } }
  function pick(a) { return a && a.length ? String(a[Math.floor(Math.random() * a.length)]) : ""; }
  // a line of the old pools (js/after-content.js hangover), without the emoji in front. Only lines whose words we have (v): never one with {beers}
  function line(list, v, no) {
    if (en()) return no;
    var ok = []; for (var i = 0; i < (list || []).length; i++) { var s = String(list[i]); if ((s.match(/\{\w+\}/g) || []).every(function (p) { return !!v[p.slice(1, -1)]; }) && !/\böl\b/i.test(s.replace(/Ölgud\w*/g, ""))) ok.push(s); }
    return pick(ok).replace(/^[^\p{L}\p{N}{"”'(]+/u, "").replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? String(v[k]) : ""; }) || no;
  }
  function dry(d) { return !((d.beers | 0) + (d.others | 0) + (d.drinks | 0)); }
  function title(d) { return dry(d) ? L("Din morgon", "Your morning") : L("Bakisrapporten", "Morning report"); }
  function pages(d) {
    var H = (!dry(d) && W.AFTER_CONTENT && W.AFTER_CONTENT.hangover) || {}, bars = d.bars | 0, skal = (d.skal_given | 0) + (d.skal_got | 0), home = d.home_at ? hm(d.home_at) : "", first = hm(d.first_at), rows = [];
    var name = PN.getName ? PN.getName() : "", v = { bars: bars, skal: skal, home: home };
    if (first) rows.push(["flag", L("Kvällen började", "The night began"), first]);
    if (bars) rows.push(["pin", bars === 1 ? L("1 ställe", "1 place") : bars + " " + L("ställen", "places"), d.best_bar ? (bars > 1 ? L("mest på ", "mostly at ") : "") + d.best_bar : ""]);
    if (skal) rows.push(["cheers", skal + " " + L("skål", "cheers"), L("Du gav " + (d.skal_given | 0) + ", du fick " + (d.skal_got | 0), "You gave " + (d.skal_given | 0) + ", you got " + (d.skal_got | 0))]);
    if (home || d.home) rows.push(["home", L("Tryggt hemma", "Home safe"), home]);
    return [
      { type: "cover", sky: "dawn", pose: "sta", mood: "lugn", kick: title(d), title: L("God morgon", "Good morning") + (name && name.length < 14 ? ", " + name : ""), sub: L("Efter ", "After ") + day(d.evening), punch: line(H.headline, v, L("Lugn start på dagen. Det är den bästa sorten.", "A calm start of the day. The best kind.")) },
      { type: "mine", sky: "late", kick: L("Din kväll", "Your night"), rows: rows, note: L("Bara du ser den här sidan.", "Only you see this page.") },
      { type: "tip", sky: "green", icon: "heart", kick: L("I dag", "Today"), title: L("Var snäll mot dig själv", "Be kind to yourself"), punch: line(H.tips, v, L("Vatten, frukost och en lugn dag.", "Water, breakfast and a calm day.")) }
    ];
  }
  function html(c) {
    var R = W.AFTER2.art, h = '<div class="a2-kick">' + esc(c.kick) + "</div>";
    if (c.type === "mine") return '<div class="a2-txt">' + h + '<ul class="a2-mine">' + c.rows.map(function (r) { return "<li>" + '<span class="a2-aw-i">' + R.ic(r[0]) + "</span><b>" + esc(r[1]) + "</b>" + (r[2] ? "<small>" + esc(r[2]) + "</small>" : "") + "</li>"; }).join("") + "</ul>" +
      '<button type="button" class="a2-own" data-a2="log">' + R.ic("clock") + "<span>" + esc(L("Hela kvällen, timme för timme", "The whole night, hour by hour")) + "</span>" + R.ic("chev-right", "a2-chev") + "</button>" +
      '<p class="a2-note">' + R.ic("lock") + esc(c.note) + "</p></div>";
    return '<div class="a2-pic' + (c.type === "tip" ? " a2-pic-i" : "") + '" aria-hidden="true">' + (c.type === "tip" ? R.medal(c.icon) : '<div class="a2-solo">' + R.mine({ pose: c.pose, mood: c.mood }) + "</div>") + '</div><div class="a2-txt">' + h +
      '<h2 class="' + (c.type === "cover" ? "a2-title" : "a2-name") + '">' + esc(c.title) + "</h2>" + (c.sub ? '<div class="a2-sub">' + esc(c.sub) + "</div>" : "") + '<p class="a2-punch">' + esc(c.punch) + "</p></div>";
  }
  function show(d) {
    var A2 = W.AFTER2; if (!A2 || !A2.story || !d) return false;
    var cards = pages(d), K = W.KODEN;
    A2.story({ label: title(d), brand: title(d), cards: cards, html: html,
      foot: function (c) { return c.type !== "tip" ? "" : '<div class="a2-row"><button type="button" class="a2-btn a2-pri" data-a2="x">' + esc(L("Klar", "Done")) + "</button>" + (K && K.copyMine && !K.off() ? '<button type="button" class="a2-btn" data-a2="code">' + A2.art.ic("copy") + "<span>" + esc(L("Kopiera som text", "Copy as text")) + "</span></button>" : "") + "</div>"; },
      act: function (a) { if (a === "code") K.copyMine(); else if (a === "log") { A2.closeStory(); setTimeout(function () { if (W.NIGHTLOG) W.NIGHTLOG.open(null); }, 260); } } });
    return true;
  }
  PN.morningPaper = { show: show, dry: dry, pages: pages };
  if (PN.mod) PN.mod("morningPaper");
})();
