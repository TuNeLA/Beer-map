/* PintsNow — PN.rooms: the character editor in four rooms (lane figure, 1 Jan 2027, T10 items 1, 7, 11 and 12).
   js/avatar.js build() still makes the editor (23 parts, the tiles, Spara). This file arranges it and adds:
   - the whole person on a plate. Face and hair = the camera goes to the head. A tap = the person steps back and waves;
   - four rooms: Ansikte, Hår, Kläder, Extra. The row of parts shows only the parts of the room;
   - "Ångra": one step back, up to 20 looks;
   - "Slumpa" mixes only the room that is open, so a dice roll in the clothes never changes a face. Clothes: mostly a whole good outfit;
   - "Mina kläder": Vardag, Fest, Vinter. They are saved on this phone only (localStorage olnu.outfits).
   Nothing is sent from here: the button Spara saves the character as before. Styles: figure.css (rm-*). */
(function () {
  "use strict";
  var W = window, PN = W.PN = W.PN || {};
  function L(s, e) { return !W.I18N || W.I18N.lang !== "en" ? s : e; }
  function U() { return PN.figureUI; }
  function ic(n, c) { try { return W.PNI && W.PNI.has(n) ? W.PNI.svg(n, c || "rm-ic") : ""; } catch (e) { return ""; } }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function btn(cls, html) { var b = el("button", cls, html); b.type = "button"; return b; }

  // [id, name, what the dice says, first part, parts]. bt so bo ad al st sl (trousers, shoes, body, aids) show only when js/avatar-parts3.js is loaded
  var ROOMS = [
    ["f", function () { return L("Ansikte", "Face"); }, function () { return L("Slumpa ansikte", "Random face"); }, "sk", Object.keys({ sk: 1, fs: 1, ey: 1, ec: 1, br: 1, ns: 1, mt: 1, ck: 1, fm: 1, fp: 1, er: 1 })],
    ["h", function () { return L("Hår", "Hair"); }, function () { return L("Slumpa hår", "Random hair"); }, "hr", ["hr", "hc", "fh"]],
    ["k", function () { return L("Kläder", "Clothes"); }, function () { return L("Slumpa kläder", "Random clothes"); }, "up", ["up", "uc", "nk", "hw", "bt", "so", "bo"]],
    ["x", function () { return L("Extra", "Extra"); }, function () { return L("Slumpa extra", "Random extras"); }, "gl", ["gl", "hi", "ad", "al", "st", "sl", "md", "bg", "fr"]]
  ];
  var WITH = { hc: ["hx", "h2", "ht"], uc: ["ux"], up: ["tm", "bt", "so"], nk: ["nl"], bg: ["bx"] };   // keys that belong to a part
  var CAM = { nk: "bust", hw: "hat", md: "ring", fr: "ring", sk: "body", up: "body", uc: "body", hi: "body", bg: "body", bt: "body", so: "body", bo: "body", st: "body", sl: "body" };   // all others: the head
  var WEAR = ["up", "uc", "ux", "tm", "nk", "nl", "hw", "bt", "so"], FITS = [["vardag", function () { return L("Vardag", "Everyday"); }], ["fest", function () { return L("Fest", "Party"); }], ["vinter", function () { return L("Vinter", "Winter"); }]], KEY = "olnu.outfits", MAXH = 20;
  var st = null, lastOut = [];
  function roomOf(k) { for (var i = 0; i < ROOMS.length; i++) if (ROOMS[i][4].indexOf(k) >= 0) return ROOMS[i]; return ROOMS[0]; }
  function copy(o) { return JSON.parse(JSON.stringify(o || {})); }

  /* ---------- Ångra ---------- */
  // the one key that differs, when it is a free colour (a finger on the colour picker sends many values: that is one step)
  function ownColour(a, b) {
    var x = JSON.parse(a), y = JSON.parse(b), d = Object.keys(Object.assign({}, x, y)).filter(function (k) { return JSON.stringify(x[k]) !== JSON.stringify(y[k]); });
    return d.length === 1 && /^[hub]x$/.test(d[0]) ? d[0] : "";
  }
  function note(s, now, t) {   // the look after a change. Pure on s: {cur, hist, own, ownT}
    if (now === s.cur) return false;
    var own = ownColour(s.cur, now), same = own && own === s.own && t - s.ownT < 1500;
    if (!same) { s.hist.push(s.cur); if (s.hist.length > MAXH) s.hist.shift(); }
    s.own = own; s.ownT = t; s.cur = now; return true;
  }
  function put(draft, o) { Object.keys(draft).forEach(function (k) { delete draft[k]; }); Object.assign(draft, o); }
  function undo() {
    var s = st; if (!s || !s.hist.length) return;
    s.cur = s.hist.pop(); s.own = ""; put(s.draft, JSON.parse(s.cur)); s.hop = 1; s.paint();
  }

  /* ---------- the preview. js/avatar.js paintPrev() calls it for each new look and each new part. true = drawn here ---------- */
  function prev(box, spec, k, o) {
    var s = st; if (!s || s.prev !== box || !U() || !U().on()) return false;
    if (note(s, JSON.stringify(s.draft), Date.now())) s.hop = 1;
    sync(s, k);
    if (s.camNow === "ring") { s.sig = ""; return false; }   // ribbons and the frame live on the round picture: draw that
    var cam = box.firstElementChild;
    if (!cam || !cam.classList.contains("rm-cam")) { box.innerHTML = ""; cam = el("div", "rm-cam"); box.appendChild(cam); }
    U().mount(cam, { a: spec, r: o.r }, { plate: false, quiet: true, blink: false });
    if (s.hop) hop(cam, s.camNow);
    s.hop = 0;
    return true;
  }
  function hop(cam, where) {   // the person reacts when something new is on
    var g = cam.querySelector(".fig-f>svg"); if (!g || !g.animate || U().still()) return;
    var k = where === "body" ? 1 : 0.4;
    try { g.animate([{ transform: "scale(" + (1 + 0.05 * k) + "," + (1 - 0.06 * k) + ")" }, { transform: "scale(" + (1 - 0.02 * k) + "," + (1 + 0.03 * k) + ")", offset: 0.55 }, { transform: "none" }], { duration: U().ms("--m-5", 300), easing: U().ease("--e-out", "ease-out") }); } catch (e) {}
  }
  function camera(s, c) { s.top.setAttribute("data-cam", c); }
  // one tap: the person steps back and waves (js/figure-ui.js waves), then the camera goes back
  function stepBack(s) {
    if (s.camNow === "body" || s.camNow === "ring") return;
    camera(s, "body"); clearTimeout(s.back); s.back = setTimeout(function () { if (st === s) camera(s, s.camNow); }, 2000);
  }

  /* ---------- the rooms ---------- */
  function sync(s, k) {
    var r = roomOf(k), f = r[0] !== s.room, c = CAM[k] || "head", bg = JSON.stringify([s.draft.bg, s.draft.bx]);
    if (k !== s.k) { if (s.k && s.body.scrollTop > 0) s.body.scrollTop = 0; s.k = k; clearTimeout(s.back); }
    s.camNow = c; camera(s, c); s.last[r[0]] = k;
    if (bg !== s.bg) { s.bg = bg; s.plate.innerHTML = U().bgHTML(s.draft); }
    s.undo.disabled = !s.hist.length;
    if (f) {
      s.room = r[0];
      s.tabs.querySelectorAll(".ave-tab").forEach(function (b) { b.hidden = r[4].indexOf(part(b)) < 0; });
      s.seg.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-checked", b.getAttribute("data-r") === r[0] ? "true" : "false"); });
      s.dice.setAttribute("aria-label", r[2]());
      var on = s.tabs.querySelector(".ave-tab.on"); s.tabs.scrollLeft = on ? Math.max(0, on.offsetLeft - (s.tabs.clientWidth - on.offsetWidth) / 2) : 0;
    }
    s.seg.querySelectorAll("button").forEach(function (b) { var q = roomById(b.getAttribute("data-r")); b.classList.toggle("has-new", q[0] !== r[0] && [].some.call(s.tabs.querySelectorAll(".ave-tab.has-new"), function (t) { return q[4].indexOf(part(t)) >= 0; })); });
    fits(s);
  }
  function part(tab) { return String(tab.getAttribute("data-t") || "").split("-")[1]; }
  function roomById(id) { return ROOMS.filter(function (x) { return x[0] === id; })[0] || ROOMS[0]; }
  function enter(s, id) {
    var r = roomById(id), k = s.last[id] || r[3], t = [].filter.call(s.tabs.querySelectorAll(".ave-tab"), function (b) { return part(b) === k; })[0];
    if (t && id !== s.room) t.click();
  }

  /* ---------- Slumpa ---------- */
  function usable(k, i, f) { var A = W.AVATAR; return (i | 0) === 0 || A.usable(k, i, f) && !A.isRetired(k, i); }
  function outfits(draft, f, keep) {   // the whole outfits that this person may wear now and that stand out from the background
    var A = W.AVATAR, all = (PN.looks ? PN.looks.OUTFITS : []).filter(function (x) {
      return ["up", "uc", "nk", "hw"].every(function (k) { return usable(k, x.w[k], f); }) && !(x.w.up === (draft.up | 0) && x.w.uc === (draft.uc | 0) && !draft.tm);
    });
    var good = all.filter(function (x) { return A.contrastOk(Object.assign({}, draft, { tm: 0, ux: 0, up: x.w.up, uc: x.w.uc })); });
    return keep && (keep.up || keep.uc) ? [] : good.length > 3 ? good : all;
  }
  function dice(draft, f, keep) {
    var s = st; if (!s || s.draft !== draft || !U() || !U().on()) return false;
    var r = roomById(s.room), old = copy(draft), lock = copy(keep), A = W.AVATAR, list = r[0] === "k" && Math.random() < 0.7 ? outfits(draft, f, keep) : [];
    A.SLOTS.concat(["fr"]).forEach(function (k) { if (r[4].indexOf(k) < 0) lock[k] = 1; });
    list = list.filter(function (x) { return lastOut.indexOf(x.id) < 0; });
    if (list.length) {
      var x = list[Math.floor(Math.random() * list.length)]; lastOut.push(x.id); if (lastOut.length > 4) lastOut.shift();
      ["up", "uc", "nk", "hw"].forEach(function (k) { if (!lock[k]) { draft[k] = x.w[k]; (WITH[k] || []).forEach(function (y) { delete draft[y]; }); } });
    } else A.nice(draft, f, null, lock);
    Object.keys(lock).forEach(function (k) { if (!lock[k]) return; [k].concat(WITH[k] || []).forEach(function (y) { if (y in old) draft[y] = old[y]; else delete draft[y]; }); });   // a locked part is never touched
    return true;
  }

  /* ---------- Mina kläder: three outfits on this phone ---------- */
  function store(v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(KEY)) || {}; localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} return v || {}; }
  function worn(d) { var o = {}; WEAR.forEach(function (k) { if (d[k]) o[k] = d[k] | 0; }); if (o.tm) { delete o.up; delete o.ux; } if (!o.nk) delete o.nl; return o; }
  function same(a, b) { return JSON.stringify(worn(a)) === JSON.stringify(worn(b)); }
  function wear(draft, fit, f) {   // put a saved outfit on. A part that is locked now stays as it is
    WEAR.forEach(function (k) {
      var v = Math.max(0, fit[k] | 0);
      if (/^(ux|tm|nl|bt|so)$/.test(k)) { if (v && v <= (W.AVATAR.MAX[k] || 0)) draft[k] = v; else delete draft[k]; return; }
      if (usable(k, v, f) && v <= W.AVATAR.MAX[k]) draft[k] = v;
    });
    return draft;
  }
  function mini(s, fit) { var d = wear(copy(s.draft), fit, s.f); return tile("up", d, s.f); }
  function fits(s) {
    var show = s.room === "k", all = store(), any = false;
    s.fits.hidden = !show; if (!show) return;
    FITS.forEach(function (x, i) {
      var b = s.fits.__b[i], fit = all[x[0]], on = !!fit && same(fit, s.draft), nm = x[1](), sig = JSON.stringify([fit || 0, s.draft.sk, s.draft.bo | 0]); any = any || !!fit;
      b.classList.toggle("on", on && !s.saving); b.classList.toggle("empty", !fit); b.setAttribute("aria-pressed", on ? "true" : "false");
      b.setAttribute("aria-label", s.saving || !fit ? L("Spara kläderna som ", "Save these clothes as ") + nm : L("Ta på ", "Put on ") + nm);
      if (b.__sig !== sig) { b.__sig = sig; b.firstElementChild.innerHTML = fit ? mini(s, fit) : ic("plus"); }
    });
    var mine = FITS.some(function (x) { return all[x[0]] && same(all[x[0]], s.draft); });   // what I wear is saved already
    s.fits.classList.toggle("saving", !!s.saving); s.keep.setAttribute("aria-pressed", s.saving ? "true" : "false"); s.keep.hidden = !s.saving && mine; s.keep.disabled = !any;   // nothing saved yet: the button is only the words before the three places
  }
  function tapFit(s, id, nm) {
    var all = store(), fit = all[id];
    if (!fit || s.saving) { all[id] = worn(s.draft); store(all); s.saving = false; fits(s); var full = W.U && W.U.ls && W.U.ls.kept && !W.U.ls.kept(KEY); if (W.PN.toast) W.PN.toast(full ? L("Kunde inte spara. Mobilen är full.", "Could not save. Your phone is full.") : L("Kläderna är sparade som " + nm + ".", "The clothes are saved as " + nm + "."), full ? { id: "fit", ms: 5000, err: true } : { id: "fit", ms: 2600 }); return; }
    if (same(fit, s.draft)) return;
    wear(s.draft, fit, s.f); s.paint();
  }
  function fitRow(s) {
    var box = el("div", "rm-fits"), row = el("div", "rm-fit-r");
    box.setAttribute("role", "group"); box.setAttribute("aria-label", L("Mina kläder", "My clothes"));
    s.keep = btn("rm-keep", L("Spara som", "Save as")); row.appendChild(s.keep); s.keep.addEventListener("click", function () { s.saving = !s.saving; fits(s); });
    box.__b = FITS.map(function (x) { var nm = x[1](), b = btn("rm-fit", '<span class="rm-fit-a" aria-hidden="true"></span><span class="rm-fit-n">' + nm + "</span>"); b.addEventListener("click", function () { tapFit(s, x[0], nm); }); row.appendChild(b); return b; });
    box.appendChild(el("p", "rm-fit-h", L("Mina kläder", "My clothes"))); box.appendChild(row);
    return box;
  }

  /* ---------- a clothes tile = the body from the neck to the shoes. "" = the round picture as before ---------- */
  var VIEW = { up: "41 76 118 118", bo: "36 66 128 128", bt: "50 102 100 100", so: "62 130 76 76", st: "24 14 152 190" };
  function tile(k, spec, f) {
    if (!VIEW[k] || !U() || !U().on()) return "";
    return PN.figure.svg(Object.assign({}, spec, { hi: 0 }, k === "st" ? {} : { nk: 0, st: 0 }), { shadow: false, r: f && f.r, body: k !== "st" }).replace(/viewBox="[^"]*"/, 'viewBox="' + VIEW[k] + '"');
  }

  /* ---------- js/avatar.js build() calls it once, when the editor is ready. x = {wrap, prev, tabs, pane, body, draft, f, k(), paint()} ---------- */
  function attach(x) {
    st = null; if (!U() || !U().on() || !PN.figure) return false;
    var s = st = { wrap: x.wrap, prev: x.prev, tabs: x.tabs, body: x.body, draft: x.draft, f: x.f, paint: x.paint, cur: JSON.stringify(x.draft), hist: [], own: "", ownT: 0, last: {}, room: "", k: "", bg: "", camNow: "body", hop: 0, saving: false };
    s.wrap.classList.add("rm"); s.wrap.classList.toggle("rm-store", !!U().store()); s.top = s.wrap.querySelector(".ave-top");
    s.plate = el("div", "rm-plate"); s.plate.setAttribute("aria-hidden", "true"); s.top.insertBefore(s.plate, s.prev);
    s.undo = btn("rm-b rm-undo", "<i>" + ic("undo") + "</i><span>" + L("Ångra", "Undo") + "</span>"); s.undo.addEventListener("click", undo); s.top.insertBefore(s.undo, s.plate);
    s.dice = s.wrap.querySelector(".ave-dice"); s.dice.className = "ave-dice rm-b rm-dice"; s.dice.innerHTML = "<i>" + ic("game") + "</i><span>" + L("Slumpa", "Random") + "</span>"; s.top.appendChild(s.dice);
    s.prev.addEventListener("click", function () { stepBack(s); });
    s.seg = el("div", "ds-seg rm-seg"); s.seg.setAttribute("role", "radiogroup"); s.seg.setAttribute("aria-label", L("Del av karaktären", "Part of the character"));
    ROOMS.forEach(function (r) { var b = btn("", r[1]()); b.setAttribute("role", "radio"); b.setAttribute("data-r", r[0]); b.addEventListener("click", function () { enter(s, r[0]); }); s.seg.appendChild(b); });
    s.tabs.parentNode.insertBefore(s.seg, s.tabs);
    s.fits = fitRow(s);
    [".ave-rank", ".ave-acts"].forEach(function (q) { var n = s.wrap.querySelector(q); if (n) x.pane.parentNode.insertBefore(n, x.pane.nextSibling); });   // the step by step guide and the count of special items: after the tiles
    x.pane.parentNode.insertBefore(s.fits, x.pane.nextSibling);   // the three saved outfits too: over the tiles they took the place of a row of clothes, and "Spara" hid half of the only one (review 1 Jan 2027)
    sync(s, x.k());
    return true;
  }
  PN.rooms = { attach: attach, prev: prev, dice: dice, tile: tile, undo: undo, ROOMS: ROOMS, FITS: FITS, roomOf: roomOf, note: note, wear: wear, worn: worn, outfits: outfits, _st: function () { return st; } };
})();
