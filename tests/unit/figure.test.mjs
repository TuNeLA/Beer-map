// Lane figure (1 Jan 2027): the character. Runs the REAL docs/ files in a vm, no browser.
//   FIG_DOCS=<other docs folder> node --test tests/unit/figure.test.mjs   runs the same checks on other code (to see them fail on the old code)
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { DOCS as HERE } from "./load.mjs";

const DOCS = process.env.FIG_DOCS || HERE;
function load(extra, more) {   // more = files that the app does not load yet (js/avatar-parts3.js)
  const w = { console, Math, JSON, Date, Object, Array, String, Number, parseInt, isFinite, RegExp, Promise, setTimeout, clearTimeout, localStorage: { getItem: () => null, setItem() {} },
    document: { addEventListener() {}, querySelectorAll() { return []; }, querySelector() { return null; } }, U: { esc: String, n1: (s) => s, ls: { get: () => null, set() {} } }, I18N: { lang: "sv" }, PN: { mod() {} } };
  w.window = w; Object.assign(w, extra || {});
  const ctx = vm.createContext(w);
  for (const f of ["avatar.js", "hockey-shirts.js", "unlock-parts.js", "avatar-figure.js", "figure-pin.js", "avatar-looks.js", "figure-ui.js", "avatar-rooms.js", "groupic.js"].concat(more || [])) {
    const p = path.join(DOCS, "js", f);
    if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, "utf8"), ctx, { filename: f });
  }
  return w;
}
const SKINS = [8, 9, 10, 11, 3, 13, 4, 15, 16, 17];   // the 10 real skin tones, light to deep
const BASE = { v: 2, sk: 9, hr: 2, hc: 0, ey: 0, br: 1, mt: 0, up: 0, uc: 0, bg: 12 };
const lin = (x) => (x > 0.04045 ? Math.pow((x + 0.055) / 1.055, 2.4) : x / 12.92);
const lumi = (h) => { const n = parseInt(h.slice(1), 16); return 0.2126 * lin((n >> 16) / 255) + 0.7152 * lin(((n >> 8) & 255) / 255) + 0.0722 * lin((n & 255) / 255); };
const contrast = (a, b) => { const x = lumi(a), y = lumi(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const layer = (A, s, name) => A._layers(s, {})[name] || "";
// every colour that the art of one part has and that the same face without that part does not have
const colours = (s) => [...s.matchAll(/(?:fill|stroke)="(#[0-9a-f]{6})"/g)].map((m) => m[1]);
const added = (A, spec, k, i, none) => { const a = colours(layer(A, { ...spec, [k]: none }, "face")), b = colours(layer(A, { ...spec, [k]: i }, "face")); a.forEach((c) => { const at = b.indexOf(c); if (at >= 0) b.splice(at, 1); }); return b; };

test("A: every mouth can be seen on each real skin tone (a dark line on dark skin had a contrast of 1.2)", () => {
  const A = load().AVATAR, bad = [];
  for (const sk of SKINS) for (let mt = 0; mt <= 21; mt++) {
    if (mt === 11 || mt === 12) continue;   // the kiss and the whistle are a small pink ring on all skins
    const c = Math.max(...added(A, { ...BASE, sk, ck: 1 }, "mt", mt, 11).map((x) => contrast(x, A.PAL.SKIN[sk])));
    if (!(c >= (mt === 8 || mt === 9 ? 1.5 : 2.3))) bad.push("skin " + sk + " mouth " + mt + " " + c.toFixed(2));   // 8 and 9 = lips: a colour area, not a line
  }
  assert.deepEqual(bad, []);
  for (const sk of SKINS) { const m = /M44,56 Q50,61 56,56" fill="none" stroke="(#[0-9a-f]{6})"/.exec(layer(A, { ...BASE, sk }, "face")); assert.ok(m && contrast(m[1], A.PAL.SKIN[sk]) >= 2.5, "the normal smile on skin " + sk); }
});

test("A: brows and eyes that are only lines can be seen on each real skin tone", () => {
  const A = load().AVATAR, bad = [];
  for (const sk of SKINS) {
    for (const hc of [0, 1, 2]) for (const br of [1, 4, 5, 6]) { const c = Math.max(...added(A, { ...BASE, sk, hc, ck: 1 }, "br", br, 0).map((x) => contrast(x, A.PAL.SKIN[sk]))); if (!(c >= 1.5)) bad.push("skin " + sk + " hair " + hc + " brows " + br + " " + c.toFixed(2)); }
    for (const ey of [1, 3, 11, 16, 17, 18]) { const c = Math.max(...added(A, { ...BASE, sk, ck: 1 }, "ey", ey, 6).filter((x) => x !== "#6fc3ff").map((x) => contrast(x, A.PAL.SKIN[sk]))); if (!(c >= 2.3)) bad.push("skin " + sk + " eyes " + ey + " " + c.toFixed(2)); }
  }
  assert.deepEqual(bad, []);
});

/* ---------- the whole figure (B) ---------- */
// well formed = every tag closes in order, attributes are quoted, ids are unique, each url(#id) exists, no broken number
function check(svg, name) {
  const st = [], ids = new Set(); let m, last = 0; const re = /<(\/?)([a-zA-Z]+)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g;
  while ((m = re.exec(svg))) {
    assert.ok(!/[<>]/.test(svg.slice(last, m.index)), name + ": broken tag near " + svg.slice(last, last + 60)); last = re.lastIndex;
    if (m[1]) assert.equal(st.pop(), m[2], name + ": wrong close tag"); else if (!m[4]) st.push(m[2]);
    const id = / id="([^"]+)"/.exec(m[3]); if (id) { assert.ok(!ids.has(id[1]), name + ": double id " + id[1]); ids.add(id[1]); }
  }
  assert.equal(st.length, 0, name + ": tag not closed"); assert.equal(last, svg.length, name + ": text after the end");
  for (const u of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.has(u[1]), name + ": no id " + u[1]);
  assert.ok(!/undefined|NaN|null|\[object/.test(svg), name + ": bad value");
}
const norm = (h) => h.replace(/\bav\d+\w*/g, "i");
const low = (h) => { const i = h.indexOf('<g class="fg-lo">'); return norm(h.slice(i, h.indexOf('<g class="fg-up"', i))); };   // legs and shoes

test("B: every part, in every slot, gives a well formed figure (big, small, with the second face)", () => {
  const w = load(), A = w.AVATAR, F = w.PN.figure; let n = 0;
  for (const k of A.SLOTS) for (let i = 0; i <= A.MAX[k]; i++) { const s = { ...BASE, [k]: i }; check(F.svg(s, { r: 9 }), k + i); check(F.make(s, { live: 1, small: true }).html, "small " + k + i); n++; }
  for (let tm = 1; tm <= 22; tm++) { check(F.svg({ ...BASE, tm }, {}), "hockey shirt " + tm); n++; }
  assert.ok(n > 300, "parts " + n);
});
test("B: every top x every pose x every mood is well formed, and the hands stay inside the picture", () => {
  const w = load(), F = w.PN.figure, poses = Object.keys(F.POSE);
  for (let up = 0; up <= w.AVATAR.MAX.up; up++) for (const pose of poses) check(F.svg({ ...BASE, up, hi: up % 18 }, { pose }), "top " + up + " " + pose);
  for (const mood of Object.keys(F.MOOD)) for (const sk of SKINS) check(F.svg({ ...BASE, sk }, { mood }), mood + sk);
  for (const b of F.BODY) for (const p of Object.values(F.POSE)) for (const k of [p[0], p[1]]) assert.ok(100 + b.sw - 5 + F.ARMS[k][1][0] + b.out + 9 <= 196, "hand of " + k);
});
test("B: the trousers and the shoes belong to the clothes: no mood, pose or hat changes them", () => {
  const F = load().PN.figure;
  for (const up of [0, 1, 2, 13, 16, 18, 19, 20]) for (const sk of [9, 16]) {
    const s = { ...BASE, sk, up, uc: up % 9 }, one = low(F.svg(s, {}));
    for (const mood of Object.keys(F.MOOD)) assert.equal(low(F.svg(s, { mood })), one, "top " + up + " mood " + mood);
    assert.equal(low(F.svg({ ...s, hw: 3, gl: 2 }, { pose: "vinka" })), one, "top " + up + " with a hat and glasses");
  }
});
test("B: one hand holds the thing and the other hand does the pose (a pint was drawn in the pocket)", () => {
  const F = load().PN.figure, arms = (o, s) => F.make({ ...BASE, hi: 1, ...s }, o).arms, K = F.ARMS;
  for (const pose of ["sta", "ficka", "hoft", "ga", "dansa", "sitta", "vinka"]) assert.equal(arms({ pose })[1], K.hall, pose + ": the right hand holds the glass");
  assert.equal(arms({ pose: "vinka" })[0], K.vink, "the other hand waves"); assert.equal(arms({ pose: "hoft" })[0], K.hoft); assert.equal(arms({ pose: "skal" })[1], K.upp);
  assert.equal(arms({ pose: "ficka" }, { hi: 0 })[1], K.ficka, "nothing in the hand: both hands in the pockets"); assert.equal(arms({ pose: "ficka", dry: 1 })[1], K.ficka, "store build: no glass, so no holding hand");
});
test("B: store build and shared picture: no alcohol in the hand, and no glass at all on a shared picture", () => {
  const F = load().PN.figure, same = (hi, dry) => norm(F.svg({ ...BASE, hi }, { dry })) === norm(F.svg({ ...BASE, hi: 0 }, { dry }));
  for (const hi of [1, 2, 6, 11, 13, 14]) { assert.ok(same(hi, 1), "store: item " + hi + " is gone"); assert.ok(same(hi, 2), "shared picture: item " + hi + " is gone"); assert.ok(!same(hi, 0), "normal: item " + hi + " is there"); }
  for (const hi of [7, 16]) { assert.ok(same(hi, 2), "shared picture: cup " + hi + " is gone"); assert.ok(!same(hi, 1), "store: coffee and water stay (" + hi + ")"); }
  assert.ok(!same(5, 2), "the guitar may stay");
});
test("B: what a friend does -> the pose: a rough position has no figure, safety comes before party, a pose is never saved", () => {
  const P = load().PN.figure.poseFor;
  assert.equal(P({ approx: true, toast: true }), null); assert.equal(P({ ghost: true, arrivedMin: 1 }), null);
  assert.equal(P({ home: true, toast: true }).pose, "sitta"); assert.equal(P({ walkHome: true, toast: true }).pose, "ga"); assert.equal(P({ walkHome: true }).hi, 0, "nothing in the hand on the way home"); assert.equal(P({ home: true }).hi, 0); assert.equal(P({ driver: true, toast: true }).prop, "nyckel");
  assert.equal(P({ toast: true }).pose, "skal"); assert.equal(P({ arrivedMin: 3 }).pose, "vinka"); assert.equal(P({ arrivedMin: 30, seed: 1 }).pose, "ficka"); assert.equal(P({}).pose, "sta");
});
test("B: the person in words for somebody who hears the screen: clothes and things, never the skin or the body; store: no drink", () => {
  const w = load(), F = w.PN.figure, N = w.AVATAR.NAMES;
  assert.equal(F.words({ ...BASE, up: 13, hw: 1, gl: 3, hi: 1 }), [N.hw[1][0], N.up[13][0], N.gl[3][0], N.hi[1][0]].join(", ").toLowerCase());
  assert.equal(F.words({ ...BASE, up: 13, hi: 1 }, 1), N.up[13][0].toLowerCase()); assert.ok(!SKINS.some((i) => F.words({ ...BASE, sk: i }).includes(N.sk[i][0].toLowerCase())));
  assert.match(F.words({ ...BASE, tm: 17 }), /^leksand \(blå-vit\)$/); for (let tm = 1; tm <= 22; tm++) assert.ok(F.words({ ...BASE, tm }).length > 4);
  w.I18N.lang = "en"; assert.equal(F.words({ ...BASE, up: 13 }), N.up[13][1].toLowerCase());
});
test("B: nobody gets a random face: a person with no character = a wooden person with the initial, my own empty place = a dashed line", () => {
  const F = load().PN.figure, a = F.blank({ c: "#4ade80", letter: "N" }), b = F.blank({ dash: "#ffc24d" });
  check(a, "wooden"); check(b, "dashed"); assert.match(a, />N<\/text>/); assert.ok(!/<text/.test(b) && /stroke-dasharray/.test(b)); check(F.blank({ letter: "<&" }), "a letter that is a sign");
});

/* ---------- the group picture (C) ---------- */
test("C: the places on the group picture: 1 to 10 people, all inside the picture, side by side, one person is big", () => {
  const G = load().PN.groupPic, body = (q) => q.h * 30 / 214;   // half the width of a person
  assert.equal(G.places(25).length, 10); assert.equal(G.places(0).length, 1);
  for (let n = 1; n <= 10; n++) {
    const P = G.places(n); assert.equal(P.length, n);
    for (const q of P) { assert.ok(q.x - body(q) > 8 && q.x + body(q) < 1072, n + " people: inside, x " + q.x); assert.ok(q.y - q.h * 206 / 214 > 300 && q.y <= 1200, n + " people: under the lamps, on the ground"); }
    for (const back of [0, 1]) { const r = P.filter((q) => (q.back | 0) === back).map((q) => q.x).sort((x, y) => x - y); for (let i = 1; i < r.length; i++) assert.ok(r[i] - r[i - 1] >= 2 * body(P[P.length - 1]) + 4, n + " people: nobody stands on another person"); }
  }
  assert.ok(G.places(1)[0].h > G.places(5)[0].h * 1.4);
});

/* ---------- the editor (D) ---------- */
test("D: the four rooms hold every part of the editor exactly once", () => {
  const w = load(), all = w.PN.rooms.ROOMS.flatMap((r) => [...r[4]]), src = fs.readFileSync(path.join(DOCS, "js", "avatar.js"), "utf8"), tabs = src.slice(src.indexOf("var TABS = ["), src.indexOf("// avt07: ONE row of parts"));
  const keys = [...tabs.matchAll(/\["(\w\w)", "[^"]+", "[^"]+"/g)].map((m) => m[1]);
  const later = ["bt", "so", "bo", "ad", "al", "st", "sl"]; assert.equal(new Set(all).size, all.length, "no part is in two rooms"); assert.equal(all.filter((k) => !later.includes(k)).length, 23);
  for (const k of ["sk", "fs", "ey", "ec", "br", "ns", "mt", "ck", "fm", "fp", "er", "hr", "hc", "fh", "hw", "gl", "up", "uc", "nk", "md", "hi", "bg", "fr"]) { assert.ok(all.includes(k), "room for " + k); assert.ok(keys.includes(k) || k === "bg", "the editor has " + k); }
  for (const r of w.PN.rooms.ROOMS) assert.ok(r[4].includes(r[3]), "the first part of " + r[0] + " is in the room");
});
test("D: a clothes tile shows the same trousers and shoes as the person on the plate, with no head", () => {
  const w = load(); w.AVATAR.on = () => true; w.matchMedia = () => ({ matches: false });
  for (const hr of [2, 5, 15]) for (const up of [0, 1, 13, 18]) { const s = { ...BASE, hr, up, hw: 3, nk: 1 }, t = w.PN.rooms.tile("up", s, { r: 1 }); check(t, "tile " + up); assert.equal(low(t), low(w.PN.figure.svg(s, {})), "top " + up + " hair " + hr); assert.ok(!/fg-hd|fg-hb/.test(t), "no head, no hair"); }
  assert.equal(w.PN.rooms.tile("hr", BASE, {}), "", "other parts keep the round picture");
});
test("D: Angra: each new look is one step, a finger on the colour picker is one step, 20 steps at most", () => {
  const { note } = load().PN.rooms, s = { cur: JSON.stringify({ up: 1 }), hist: [], own: "", ownT: 0 }, put = (o, t) => note(s, JSON.stringify(o), t);
  assert.equal(put({ up: 1 }, 0), false); assert.equal(s.hist.length, 0);
  put({ up: 2 }, 10); put({ up: 3 }, 20); assert.equal(s.hist.length, 2); assert.equal(s.hist[1], '{"up":2}');
  put({ up: 3, ux: 5 }, 1000); put({ up: 3, ux: 6 }, 1100); put({ up: 3, ux: 9 }, 1200); assert.equal(s.hist.length, 3, "three values of one colour = one step"); assert.equal(s.hist[2], '{"up":3}');
  put({ up: 3, ux: 10 }, 9000); assert.equal(s.hist.length, 4, "later = a new step");
  for (let i = 0; i < 40; i++) put({ up: i, uc: 1 }, 10000 + i); assert.equal(s.hist.length, 20);
});
test("D: a saved outfit changes only the clothes, and a part that is locked now stays as it was", () => {
  const w = load(), R = w.PN.rooms, f = { r: 1, m: [], n: 0 }, me = { ...BASE, up: 1, uc: 3, hw: 0, nk: 0, gl: 1, hi: 1 };
  const fit = JSON.parse(JSON.stringify(R.worn({ ...me, up: 18, uc: 9, nk: 1, nl: 1 }))); assert.deepEqual(Object.keys(fit).sort(), ["nk", "nl", "uc", "up"]);
  const on = R.wear({ ...me }, fit, f); assert.equal(on.up, 18); assert.equal(on.nl, 1);
  for (const k of ["sk", "hr", "ey", "gl", "hi", "bg"]) assert.equal(on[k], me[k], k + " stays");
  const lockedHat = Array.from({ length: w.AVATAR.MAX.hw }, (_, i) => i + 1).find((i) => !w.AVATAR.usable("hw", i, f)); assert.ok(lockedHat > 0);
  assert.equal(R.wear({ ...me }, { hw: lockedHat, up: 2 }, f).hw, 0, "a locked hat is not put on"); assert.equal(R.wear({ ...me }, { up: 999 }, f).up, 1, "a broken number is not put on");
  const bk = R.wear({ ...me, tm: 4, ux: 7 }, { up: 2, uc: 1 }, f); assert.ok(!("tm" in bk) && !("ux" in bk), "the hockey shirt and the own colour go away");
});
test("D: the whole outfits and the people to start from use real parts; people only use parts that nobody has to earn", () => {
  const w = load(), A = w.AVATAR, K = w.PN.looks, real = (o, n) => { for (const [k, v] of Object.entries(o)) if (k in A.MAX) { assert.ok(Number.isInteger(v) && v >= 0 && v <= A.MAX[k], n + " " + k + v); assert.ok(!A.isRetired(k, v), n + " uses an old part " + k + v); } };
  assert.ok(K.OUTFITS.length >= 24 && new Set(K.OUTFITS.map((x) => x.id)).size === K.OUTFITS.length);
  for (const x of K.OUTFITS) { real(x.w, x.id); assert.ok(x.t[0] && x.t[1]); assert.ok(A.contrastOk({ ...BASE, ...x.w }), x.id + ": the clothes stand out from the background"); }
  for (const p of K.PEOPLE) { real(p.a, p.t[0]); for (const k of A.SLOTS) assert.ok(!A.lockOf(k, p.a[k] | 0), p.t[0] + ": " + k + (p.a[k] | 0) + " is locked for a new person"); }
  assert.ok(new Set(K.PEOPLE.map((p) => p.a.sk)).size >= 7, "many skin tones"); assert.equal(K.PEOPLE.length, 12);
  const open = w.PN.rooms.outfits({ ...BASE, bg: 3 }, { r: 1, m: [] }, {}); assert.ok(open.length >= 8, "a new person has outfits too: " + open.length);
  for (const x of open) for (const k of ["up", "uc", "nk", "hw"]) assert.ok(x.w[k] === 0 || A.usable(k, x.w[k], { r: 1, m: [] }), x.id + " " + k);
  assert.equal(w.PN.rooms.outfits(BASE, { r: 1, m: [] }, { up: 1 }).length, 0, "the top is kept: no whole outfit");
});

/* ---------- the figure on the map (F): only the picture, js/mapart.js connects it ---------- */
function fakes(o) {   // a canvas and an Image that write down what is drawn
  const log = []; let open = 0, most = 0;
  const canvas = () => { const c = { width: 0, height: 0 }; c.getContext = () => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === "getImageData" ? (x, y, w, h) => ({ width: w, height: h }) : (...a) => { log.push([k, ...a]); }, set: (t, k, v) => { t[k] = v; log.push(["set " + String(k), v]); return true; } }); return c; };
  function Image() { const im = this; Object.defineProperty(im, "src", { set(v) { log.push(["load", decodeURIComponent(v)]); open++; most = Math.max(most, open); setTimeout(() => { open--; (o && o.fail ? im.onerror : im.onload)(); }, 2); } }); }
  return { log, most: () => most, w: { Image, devicePixelRatio: 3, requestIdleCallback: (f) => setTimeout(f, 0), document: { addEventListener() {}, querySelectorAll() { return []; }, querySelector() { return null; }, createElement: canvas } } };
}
test("F: PN.figure.pin: a rough position gives no picture, each person is drawn once, one at a time, the edge is white", async () => {
  const k = fakes(), w = load(k.w), F = w.PN.figure, S = { ...BASE, up: 2 };
  assert.equal(await F.pin(S, F.poseFor({ approx: true }), 64), null); assert.equal(await F.pin(null, "sta", 64), null); assert.equal(k.log.length, 0, "nothing was drawn for a rough position");
  const [a, b, c] = await Promise.all([F.pin(S, "sta", 64, { ring: "#3ddc84" }), F.pin(S, F.poseFor({ arrivedMin: 2 }), 64), F.pin(S, "sta", 64, { ring: "#3ddc84" })]);
  assert.equal(a, c, "the same person, pose and size = the same picture"); assert.notEqual(a.id, b.id); assert.equal(k.log.filter((x) => x[0] === "load").length, 2); assert.equal(k.most(), 1, "one at a time");
  assert.equal(a.ratio, 3); assert.equal(a.data.width, a.w * 3); assert.equal(a.data.height, a.h * 3); assert.ok(a.h >= 64 && a.h <= 70 && a.w <= 56, a.w + " x " + a.h); const Q = F.pinPlan(64); assert.ok(a.foot > 58 && a.foot + Q.ry + 0.75 <= a.h && Q.rx > 12 && Q.rx + 1 < a.w / 2, "the whole ring is in the picture and wider than the feet");
  assert.ok(k.log.some((x) => x[0] === "set globalCompositeOperation" && x[1] === "source-in") && k.log.some((x) => x[0] === "set fillStyle" && x[1] === "#fff") && k.log.some((x) => x[0] === "set strokeStyle" && x[1] === "#3ddc84"));
  check(k.log.find((x) => x[0] === "load")[1].replace(/^data:[^,]*,/, ""), "the drawing of the pin");
});
test("F: PN.figure.pin: nobody reaches outside the cut, a picture error keeps the old face, the store build has no glass", async () => {
  const k = fakes({ fail: true }), w = load(k.w), F = w.PN.figure, P = F.pinPlan(64), body = F.BODY[0];
  for (const [n, p] of Object.entries(F.POSE)) for (const q of [p[0], p[1]]) assert.ok(body.sw - 5 + Math.max(F.ARMS[q][0][0], F.ARMS[q][1][0]) + (F.ARMS[q][1][1] > 0 ? body.out : 0) + 9 <= 100 - P.x0 + 1, n + " " + q);
  assert.equal(await F.pin(BASE, "sta", 64), null); assert.equal(await F.pin(BASE, "sta", 64), null); assert.equal(k.log.filter((x) => x[0] === "load").length, 2, "an error is not kept: the next time it tries again");
  assert.ok(F.pinPlan(44).small && !F.pinPlan(64).small); assert.equal(F.pinPlan(999).size, 160);
  const s = fakes(), v = load({ ...s.w, OLNU_STORE: true }); await v.PN.figure.pin({ ...BASE, hi: 1 }, "skal", 64); assert.ok(!/rgba\(220,240,255/.test(s.log.find((x) => x[0] === "load")[1]), "no beer glass");
});

/* ---------- new clothes (E): js/avatar-parts3.js is not loaded in the app until the server knows the new numbers ---------- */
const P3 = ["avatar-parts3.js"];
test("E: the app does not load the new parts yet, and the new numbers fall back to what everybody has", () => {
  const html = fs.readFileSync(path.join(DOCS, "index.html"), "utf8"); assert.ok(!/<script[^>]+avatar-parts3\.js/.test(html), "index.html has no script tag");
  const w = load(), A = w.AVATAR, F = w.PN.figure; assert.equal(w.PN.parts3, undefined);
  const a = { ...BASE, up: 40, hw: 48, hr: 38, hi: 25, bo: 3, bt: 2, so: 3, st: 1, ad: 2 }; check(F.svg(a, {}), "a character of a newer app"); check(A.svg(a, {}), "its round picture");
  assert.equal(norm(F.svg({ ...BASE, bo: 0, bt: 0, so: 0, st: 0, ad: 0 }, {})), norm(F.svg(BASE, {})), "0 = nothing chosen");
});
test("E: every new part has its number, is well formed in the circle, small and as a figure", () => {
  const w = load({}, P3), A = w.AVATAR, F = w.PN.figure, X = w.PN.parts3; assert.ok(X && X.ok, "all parts are registered at their numbers");
  const want = { up: 48, hw: 54, hr: 38, ey: 27, br: 17, mt: 27, fm: 14, hi: 25, bo: 4, bt: 8, so: 7, st: 1, sl: 19, ad: 6, al: 19, bc: 22 }; for (const [k, v] of Object.entries(want)) assert.equal(A.MAX[k], v, k);
  for (const [k, list] of Object.entries({ up: X.UP, hw: X.HW, hr: X.HR, ey: X.EY, br: X.BR, mt: X.MT, fm: X.FM, hi: X.HI })) for (const p of list) for (const sk of [8, 15, 17]) { const s = { ...BASE, sk, [k]: p[0] }, n = k + p[0] + " skin " + sk; check(A.svg(s, { r: 5 }), n); check(A.svg(s, { small: true }), n + " small"); check(F.svg(s, {}), n + " figure"); assert.notEqual(norm(A.svg(s, {})), norm(A.svg({ ...s, [k]: 0 }, {})), n + " is drawn"); }
});
test("E: every new top fits all 5 bodies, all poses and the wheelchair; trousers, shoes and aids are drawn", () => {
  const w = load({}, P3), F = w.PN.figure, X = w.PN.parts3;
  for (const t of X.UP) for (let bo = 0; bo < 5; bo++) for (const pose of Object.keys(F.POSE)) for (const st of [0, 1]) check(F.svg({ ...BASE, up: t[0], bo, st, sl: 3, bt: t[0] % 9, so: t[0] % 8 }, { pose }), [t[1][0], bo, pose, st].join(" "));
  const legs = new Set(), shoes = new Set(); for (let i = 1; i <= 8; i++) legs.add(low(F.svg({ ...BASE, up: 1, bt: i, so: 1 }, {}))); for (let i = 1; i <= 7; i++) shoes.add(low(F.svg({ ...BASE, up: 1, bt: 1, so: i }, {}))); assert.equal(legs.size, 8); assert.equal(shoes.size, 7);
  for (let ad = 1; ad <= 6; ad++) { const s = { ...BASE, ad, al: 2 }; check(w.AVATAR.svg(s, {}), "aid " + ad); assert.notEqual(norm(w.AVATAR.svg(s, {})), norm(w.AVATAR.svg(BASE, {}))); assert.notEqual(norm(F.svg(s, {})), norm(F.svg(BASE, {}))); }
});
test("E: a scarf over the hair hides the hair and the ears (also long hair in the figure), a turban hides only the hair", () => {
  const w = load({}, P3), A = w.AVATAR, F = w.PN.figure, hair = (s) => A._layers(s, {}), long = { ...BASE, hr: 5, hc: 9, er: 2 };
  for (const hw of [48, 49]) { const L = hair({ ...long, hw }); assert.ok(!L.hairB && !L.hairF && !L.hairM, "no hair under " + hw); }
  assert.ok(!hair({ ...long, hw: 48 }).ears && hair({ ...long, hw: 49 }).ears); const back = (x) => /<g class="fg-hb"[^>]*><g transform="[^"]*">(.*?)<\/g><\/g>/.exec(F.svg(x, {}))[1]; assert.equal(back({ ...long, hw: 48 }), "", "no long hair behind the shoulders of the figure"); assert.notEqual(back(long), "");
  for (const k of ["hijab", "turban", "kippa"]) assert.ok(w.PN.parts3.HW.some((x) => x[1][0].toLowerCase() === k) && !Object.keys(A.LOCKS).some((l) => /^hw:(48|49|50)$/.test(l)), k + " is there and is free");
});
test("E: with the new file the editor gets seven more parts, each with a name for each number, each in one room", () => {
  const w = load({}, P3), A = w.AVATAR, n = load().AVATAR.TABS.length; assert.equal(n, 23); assert.equal(A.TABS.length, 30);
  for (const t of A.TABS.slice(23)) { const k = t[3][0][0]; assert.equal(A.NAMES[k].length, A.MAX[k] + 1, "names of " + k); assert.ok(t[1] && t[2] && w.PN.rooms.roomOf(k)[4].includes(k), "room of " + k); for (const x of A.NAMES[k]) assert.ok(x[0] && x[1]); }
  const c = A.clean({ ...BASE, bt: 3, so: 2, bo: 4, st: 1, sl: 5, ad: 6, al: 3 }); for (const [k, v] of Object.entries({ bt: 3, so: 2, bo: 4, st: 1, sl: 5, ad: 6, al: 3 })) assert.equal(c[k], v, "Spara keeps " + k);
  const old = load().AVATAR.clean({ ...BASE, bt: 3, so: 2, bo: 4, up: 40 }); assert.ok(!("bt" in old) && !("bo" in old) && old.up === 0, "without the file nothing new is sent");
  const d = w.PN.rooms.wear({ ...BASE, bt: 4 }, { up: 2, bt: 2, so: 3 }, { r: 1, m: [] }); assert.equal(d.bt, 2); assert.equal(d.so, 3); assert.ok(!("bt" in w.PN.rooms.wear({ ...BASE, bt: 4 }, { up: 2 }, { r: 1, m: [] })));
});
