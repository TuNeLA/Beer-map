// btndress-pw.js — lane btndress (owner 19 Nov 2026, I-134): the ÖL! button dress (docs/js/seasondress.js + docs/season.css).
//  "the hats are ... off to the side a little bit. I want it to feel like they're actually sitting on the button, like the
//  button is a head" / "the snow on the button looks kind of bad ... like it looks like white hair".
//  fit     every dress at 390x844 and 360x640: the hat is CENTRED on the button (symmetric where it meets the top of the
//          circle), sits ON it (above the top, a little over the rim), never covers the label, the GLÖGG mug, the Annat
//          circle, never leaves the screen. Pixel check: only the dress is painted (the rest is hidden), alpha mask.
//          Snow (lane olbtn 24 Nov, I-144 B4; was "white hair", the owner still said 21 Nov "the snow on the button looks
//          bad"): the look of the day. The knit beanie gets the same hat checks; the frost rim and the flakes stay off the
//          label, the mug and Annat. The old hair checks (tufts down both sides, bumpy top) were removed with the hair.
//  states  "Ångra" and the wait (timer) while dressed: no dress pixel on the text; taps still reach ÖL! (pointer-events none,
//          same button box with and without the dress)
//  flip    Annat on the right: the hat flops to the left (away from Annat) and still misses it
//  still   reduced motion: no hop after a tap; the frost never moves
// usage: node btndress-pw.js <port> [sections regex]
const { ctxFor, wait } = require("./d2-helpers.js");
const { launchOpts } = require("./map3-lib.js");
const { chromium } = require("playwright");
const PORT = process.argv[2], ONLY = new RegExp(process.argv[3] || ".");
const BASE = "http://127.0.0.1:" + PORT + "/";
let pass = 0, fail = 0; const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x === undefined || c ? "" : " " + JSON.stringify(x).slice(0, 600))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const DRESS = [["xmas", "none", "santa"], ["newyear", "none", "party"], ["valborg", "none", "cap"], ["midsummer", "none", "crown"], ["autumn", "none", "leaves"],
  // 1 Jan 2027, the feasts of January and February (js/seasoncal.js): star singers' star, straw goat, dancing lion, semla, hearts; "seollal" = a phone in Seoul
  ["star", "none", "star"], ["knut", "none", "goat"], ["lunar", "none", "lion"], ["seollal", "none", "pouch"], ["semla", "none", "semla"], ["heart", "none", "hearts"]];

async function open(b, vp, o = {}) {
  const { ctx, page } = await ctxFor(b, vp, { reduced: !!o.reduced });
  const S = { posts: 0, undos: 0 };
  await page.route(/rest\/v1\/rpc\/post_beer_v2/, (r) => { S.posts++; J(r, { accepted: true, beer_count: 3, drinks: 3, lat: 60.1511, lng: 15.1876, precise: true,
    expires_at: new Date(Date.now() + 6 * 3600e3).toISOString(), wait_seconds: 0, undo_until: new Date(Date.now() + 10000).toISOString() /* sweepC2 T-15: Ångra lasts the server window; a 10 s window keeps this look test short */ }); });
  await page.route(/rest\/v1\/rpc\/undo_beer/, (r) => { S.undos++; J(r, { ok: true, undone: true }); });
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message.slice(0, 200)); });
  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => window.PNSeason && window.PNDress && window.PN && PN.tickCooldown && document.getElementById("btn-beer"), null, { timeout: 30000 });
  await wait(page, 4500);
  await page.addStyleTag({ content: "#toasts{display:none !important}" });
  return { ctx, page, errs, S };
}
// snow = the snow look (I-144); "" = the daily pick. A fixed look keeps the pictures and the checks the same on every day.
const force = async (page, season, wx, snow) => { await page.evaluate(([s, w, n]) => { const kr = s === "seollal"; PNSeason._force({ season: s, date: kr ? "2027-02-06T20:00" : undefined, tz: kr ? "Asia/Seoul" : "", langs: kr ? ["ko"] : null, wx: w, snow: n || "" }); PNDress.place(); }, [season, wx, snow]); await wait(page, 500); };
const rest = (page) => page.evaluate(() => { const m = JSON.parse(localStorage.getItem("olnu.night") || "{}"); m.lastTap = 0; localStorage.setItem("olnu.night", JSON.stringify(m));
  try { PN.s.meState && (PN.s.meState.undo_until = null); } catch (e) {} PN.tickCooldown(); });

// the geometry of the button and its neighbours (CSS px, viewport)
const geo = (page) => page.evaluate(() => {
  const R = (e) => { if (!e || !e.getClientRects().length) return null; const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom, w: q.width, h: q.height }; };
  const rg = document.createRange(); rg.selectNodeContents(document.getElementById("beer-label"));
  const ow = document.getElementById("other-wrap"), ob = !ow || ow.hidden ? null : R(document.getElementById("btn-other"));
  const mug = document.querySelector("#btn-beer .ss-mug:not([hidden])");
  return { btn: R(document.getElementById("btn-beer")), label: R(rg), mug: mug && getComputedStyle(mug).display !== "none" ? R(mug) : null, annat: ob, vw: innerWidth, vh: innerHeight };
});
// alpha mask of ONLY the dress pieces (sel) in a band around the button: 1 CSS px per cell. Everything else is hidden.
async function mask(page, sel, g) {
  const y0 = Math.max(0, Math.floor(g.btn.t - 150)), y1 = Math.min(g.vh, Math.ceil(g.btn.b + 10));
  const tag = await page.addStyleTag({ content: `html,body{background:transparent !important} body *{visibility:hidden !important} ${sel}, ${sel} *{visibility:visible !important}` });
  await wait(page, 120);
  const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: y0, width: g.vw, height: y1 - y0 } });
  await tag.evaluate((n) => n.remove());
  const bits = await page.evaluate(async ([b64, w, h]) => {
    const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
    const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext("2d"); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data, k = c.width / w;
    let s = ""; for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) { const i = (Math.floor(yy * k) * c.width + Math.floor(xx * k)) * 4 + 3; s += d[i] > 90 ? "1" : "0"; }
    return s;
  }, [png.toString("base64"), g.vw, y1 - y0]);
  const W = g.vw, H = y1 - y0, at = (x, y) => { const yy = Math.round(y) - y0, xx = Math.round(x); return xx >= 0 && xx < W && yy >= 0 && yy < H && bits[yy * W + xx] === "1"; };
  let n = 0, top = 1e9, bot = -1, l = 1e9, r = -1;
  for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) if (bits[yy * W + xx] === "1") { n++; top = Math.min(top, yy + y0); bot = Math.max(bot, yy + y0); l = Math.min(l, xx); r = Math.max(r, xx); }
  const inRect = (q) => { if (!q) return 0; let c = 0; for (let y = Math.ceil(q.t); y < q.b; y++) for (let x = Math.ceil(q.l); x < q.r; x++) if (at(x, y)) c++; return c; };
  const inCircle = (q, pad) => { if (!q) return 0; const cx = (q.l + q.r) / 2, cy = (q.t + q.b) / 2, rr = q.w / 2 + (pad || 0); let c = 0;
    for (let y = Math.floor(cy - rr); y <= cy + rr; y++) for (let x = Math.floor(cx - rr); x <= cx + rr; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= rr * rr && at(x, y)) c++; return c; };
  const row = (y) => { let a = -1, b = -1; for (let x = 0; x < W; x++) if (at(x, y)) { if (a < 0) a = x; b = x; } return a < 0 ? null : { l: a, r: b }; };
  const colTop = (x) => { for (let y = y0; y < y1; y++) if (at(x, y)) return y; return null; };
  return { n, top, bot, l, r, at, inRect, inCircle, row, colTop, edgeL: l <= 0, edgeR: r >= W - 1, edgeT: top <= 0 };
}
// 2 Jan 2027 (I-199, the hats are pictures of real 3D things): "not on the label" looks at the drawn LETTERS + 2 px of air, pixel by pixel.
// Before, it used the line box of the text, which is 20 px taller than the letters.
const letters = (page, g) => mask(page, "#btn-beer #beer-label", g);
function onLetters(m, t) { if (!t) return 0; let c = 0; for (let y = t.top - 2; y <= t.bot + 2; y++) for (let x = t.l - 2; x <= t.r + 2; x++) if (m.at(x, y) && [-2, 0, 2].some((a) => [-2, 0, 2].some((b) => t.at(x + a, y + b)))) c++; return c; }
// where the hat touches the edge of the button: degrees from the top, to the left and to the right (one run through the top, holes up to 5 degrees)
function rimArc(m, g) { const cx = (g.btn.l + g.btn.r) / 2, cy = (g.btn.t + g.btn.b) / 2, R = g.btn.w / 2 - 2, on = (a) => m.at(cx + R * Math.sin(a * Math.PI / 180), cy - R * Math.cos(a * Math.PI / 180));
  const go = (s) => { let last = 0, hole = 0; for (let a = 0; a <= 100 && hole <= 5; a++) if (on(s * a)) { last = a; hole = 0; } else hole++; return last; }; return { l: go(-1), r: go(1) }; }
// the lowest drawn px over the word ÖL! (the ball of the Santa hat hangs beside the button, lower)
function lowOver(m, g) { const cx = (g.btn.l + g.btn.r) / 2, k = g.btn.w * 0.36; let b = -1; for (let x = Math.ceil(cx - k); x <= cx + k; x++) for (let y = Math.floor(g.btn.b); y > b; y--) if (m.at(x, y)) { b = y; break; } return b; }
// the hat checks for one dress (m = mask of the hat only, t = mask of the letters)
function hatChecks(m, g, name, t_) {
  const bw = g.btn.w, t = g.btn.t, arc = rimArc(m, g), low = lowOver(m, g);
  ok(m.n > 300, `${name}: the hat is drawn (${m.n} px)`, m.n);
  // I-134 "like they're actually sitting on the button, like the button is a head". A real hat sits a little askew: the middle of the part that
  // touches the rim is at most 14 degrees from the top, and it holds on both sides (before 2 Jan 2027: the middle of one row, +-3 px)
  ok(arc.l >= 17 && arc.r >= 17 && Math.abs(arc.r - arc.l) / 2 <= 14, `${name}: it SITS on the head (on the rim from ${arc.l} degrees left to ${arc.r} right of the top)`, arc);
  ok(m.top < t - 8, `${name}: it sits ON the button (top ${m.top} is above the button top ${t.toFixed(0)})`, { top: m.top, t });
  ok(low >= t + 4 && low <= t + bw * 0.3, `${name}: a little overlap on the rim (lowest px over the word ${low}, button top ${t.toFixed(0)})`, { low, t, bw });
  ok(t_.n > 300 && onLetters(m, t_) === 0, `${name}: not on the letters of the label, 2 px of air (${t_.n} px of letters)`, { on: onLetters(m, t_), n: t_.n });
  ok(!g.mug || m.inRect(g.mug) === 0, `${name}: not on the GLÖGG mug`, g.mug && m.inRect(g.mug));
  ok(!g.annat || m.inCircle(g.annat, 2) === 0, `${name}: not on the Annat circle`, g.annat && m.inCircle(g.annat, 2));
  ok(!m.edgeL && !m.edgeR && !m.edgeT && m.l > 0 && m.r < g.vw - 1, `${name}: inside the screen (${m.l}..${m.r} of ${g.vw})`, { l: m.l, r: m.r, top: m.top });
}

async function fit(b, vp) {
  const { ctx, page, errs } = await open(b, vp);
  const tag = vp.width + "x" + vp.height;
  for (const [season, wx, kind] of DRESS) {
    await force(page, season, wx);
    const g = await geo(page);
    const st = await page.evaluate(() => PNDress.state());
    ok(st.dress === kind && st.shown, `${tag} ${season}: dress ${kind}`, st);
    hatChecks(await mask(page, ".ss-dress .ss-d", g), g, `${tag} ${kind}`, await letters(page, g));
  }
  // I-144 snow looks: winter (no hat) gets the beanie, Christmas keeps the Santa hat (flakes only). No white hair any more.
  for (const [season, look, hat] of [["winter", "frost+beanie", "beanie"], ["xmas", "frost+flakes", "santa"]]) {
    await force(page, season, "snow", look);
    const g = await geo(page), st = await page.evaluate(() => ({ s: PNDress.state(), hair: document.querySelectorAll(".ss-hair").length,
      frost: document.querySelectorAll(".ss-dress .ss-frost").length, fl: document.querySelectorAll(".ss-dress .ss-fl").length, pic: ((document.querySelector(".ss-dress .ss-d img") || {}).currentSrc || "").split("/").pop(), hat: (document.querySelector(".ss-dress .ss-d") || {}).className || "" }));
    // 2 Jan 2027: no drawn flakes on a real hat. The Santa hat has real snow on it (its own picture), the knitted hat stays clean
    ok(st.hair === 0 && st.frost === 1 && st.fl === 0 && st.pic === (hat === "santa" ? "santa-snow.webp" : "beanie.webp") && new RegExp("ss-d-" + hat).test(st.hat) && st.s.snow === look, `${tag} ${season} snow ${look}: frost + ${hat}, no drawn flakes, no white hair`, st);
    hatChecks(await mask(page, ".ss-dress .ss-d", g), g, `${tag} ${season} snow: the ${hat}`, await letters(page, g));
    for (const [sel, name] of [[".ss-dress .ss-frost", "frost rim"]]) {
      const m = await mask(page, sel, g), cx = (g.btn.l + g.btn.r) / 2;
      ok(m.n > 40, `${tag} ${season} ${name}: drawn (${m.n} px)`, m.n);
      ok(m.inRect(g.label) === 0 && (!g.mug || m.inRect(g.mug) === 0), `${tag} ${season} ${name}: not on the label or the mug`, { label: m.inRect(g.label), mug: g.mug && m.inRect(g.mug) });
      ok(!g.annat || m.inCircle(g.annat, 2) === 0, `${tag} ${season} ${name}: not on the Annat circle`, g.annat && m.inCircle(g.annat, 2));
      ok(m.l > 0 && m.r < g.vw - 1 && !m.edgeT, `${tag} ${season} ${name}: inside the screen`, { l: m.l, r: m.r });
      if (name === "frost rim") ok(Math.abs((m.l + m.r) / 2 - cx) <= 3 && m.top >= g.btn.t - 4 && m.top <= g.btn.t + 3, `${tag} ${season} frost: a ring ON the rim (centred, top ${m.top} at the button top ${g.btn.t.toFixed(0)})`, { l: m.l, r: m.r, cx, top: m.top });
    }
  }
  ok(errs.length === 0, `${tag} fit: no page error`, errs);
  await ctx.close();
}

async function states(b, vp) {
  const { ctx, page, errs, S } = await open(b, vp);
  const tag = vp.width + "x" + vp.height;
  await force(page, "normal", "none"); await rest(page); await wait(page, 300);
  const plain = (await geo(page)).btn;
  await force(page, "xmas", "snow", "frost+flakes"); await rest(page); await wait(page, 300);
  const dressed = await geo(page);
  ok(Math.abs(plain.l - dressed.btn.l) < 0.5 && Math.abs(plain.w - dressed.btn.w) < 0.5 && Math.abs(plain.t - dressed.btn.t) < 0.5, `${tag}: the ÖL! button box is the same with and without the dress`, { plain, dressed: dressed.btn });
  const pe = await page.evaluate(() => { const d = document.querySelector(".ss-dress"), b = document.getElementById("btn-beer").getBoundingClientRect(), e = document.elementFromPoint(b.left + b.width / 2, b.top + 5);
    return { pe: getComputedStyle(d).pointerEvents, hit: e && (e.id === "btn-beer" || !!e.closest("#btn-beer")), what: e && (e.id || e.className) }; });
  ok(pe.pe === "none" && pe.hit, `${tag}: a tap on the hat brim reaches ÖL! (pointer-events none)`, pe);
  await page.click("#btn-beer"); await wait(page, 1600);
  let g = await geo(page);
  const u = await page.evaluate(() => ({ cls: document.getElementById("btn-beer").className, label: document.getElementById("beer-label").textContent }));
  ok(S.posts === 1 && /undo/.test(u.cls) && /Ångra/.test(u.label), `${tag}: the tap went through; Ångra shows`, { posts: S.posts, u });
  let m = await mask(page, ".ss-dress", g);
  ok(m.inRect(g.label) === 0, `${tag} Ångra: the hat + flakes do not cover the Ångra text`, m.inRect(g.label));
  await wait(page, 11000);
  g = await geo(page);
  const w = await page.evaluate(() => ({ cls: document.getElementById("btn-beer").className, label: document.getElementById("beer-label").textContent }));
  m = await mask(page, ".ss-dress", g);
  // sweepC T-19 (review 13 Dec, FX-10): in Ångra and the wait the hat lifts away (opacity 0) so the ring is free (was A37: it stayed)
  ok(/cooldown/.test(w.cls) && /^\d+:\d\d$/.test(w.label) && m.n === 0, `${tag} wait: the timer (${w.label}) is free, the dress has lifted away`, { w, n: m.n, onLabel: m.inRect(g.label) });
  // the timer is the widest text on the button: every dress (with snow flakes) stays off it; the beanie too
  for (const [season, look] of DRESS.map((d) => [d[0], "frost+flakes"]).concat([["winter", "frost+beanie"]])) {
    await force(page, season, "snow", look); g = await geo(page); m = await mask(page, ".ss-dress", g);
    ok(m.n === 0, `${tag} wait + ${season} + ${look}: the timer is free (the dress has lifted away, T-19)`, { n: m.n, on: m.inRect(g.label) });
  }
  ok(errs.length === 0, `${tag} states: no page error`, errs);
  await ctx.close();
}

async function flip(b) {
  const { ctx, page, errs } = await open(b, { width: 390, height: 844 });
  await force(page, "xmas", "none");
  const g0 = await geo(page), m0 = await mask(page, ".ss-dress .ss-d", g0), cx = (g0.btn.l + g0.btn.r) / 2;
  // Annat up-left (normal): the flop (pom-pom) is on the right
  ok(!!g0.annat && g0.annat.l + g0.annat.w / 2 < cx && m0.r - cx > cx - m0.l, "Annat up-left: the Santa hat flops to the right", { annat: g0.annat, l: m0.l, r: m0.r, cx });
  // move Annat up-right (pnds.js can put it there): the hat flops to the left and still misses it
  const moved = await page.evaluate(() => { const o = document.getElementById("other-wrap"); if (!o || o.hidden) return false; const b = document.querySelector(".beer-wrap").getBoundingClientRect(), r = o.getBoundingClientRect();
    // sweepI: pnds.js (ds05b place) puts ANNAT back up-left on its next measure (a MutationObserver / 2 s timer): the check lost that race on CI.
    // Hold the up-right place with a short timer while the geometry and the mask are read (released below).
    const L = (b.width - (r.left - b.left) - r.width) + "px", hold = () => { o.style.setProperty("left", L, "important"); PNDress.place(); };
    hold(); window.__annatHold = setInterval(hold, 25); return document.querySelector(".ss-dress").classList.contains("ss-flip"); });
  await wait(page, 200);
  const g1 = await geo(page), m1 = await mask(page, ".ss-dress .ss-d", g1), arc = rimArc(m1, g1);
  await page.evaluate(() => { clearInterval(window.__annatHold); });
  ok(moved && g1.annat && g1.annat.l + g1.annat.w / 2 > cx && cx - m1.l > m1.r - cx, "Annat up-right: the hat flops to the left (away from Annat)", { moved, annat: g1.annat, l: m1.l, r: m1.r });
  ok(arc.l >= 17 && arc.r >= 17 && Math.abs(arc.r - arc.l) / 2 <= 14 && m1.inCircle(g1.annat, 2) === 0, "Annat up-right: still on the head, not on Annat", { arc, hit: m1.inCircle(g1.annat, 2) });
  ok(errs.length === 0, "flip: no page error", errs);
  await ctx.close();
}

async function still(b) {
  const { ctx, page, errs } = await open(b, { width: 390, height: 844 }, { reduced: true });
  await force(page, "xmas", "snow", "frost+flakes"); await rest(page); await wait(page, 300);
  await page.click("#btn-beer"); await wait(page, 200);
  const a = await page.evaluate(() => ({ hop: document.querySelector(".ss-dress").classList.contains("ss-hop"), anims: document.querySelector(".ss-dress").getAnimations({ subtree: true }).length }));
  ok(!a.hop && a.anims === 0, "reduced motion: no hop after the tap, nothing in the dress moves", a);
  await ctx.close();
  const o2 = await open(b, { width: 390, height: 844 });
  await force(o2.page, "xmas", "snow", "frost+flakes"); await rest(o2.page); await wait(o2.page, 300);
  await o2.page.click("#btn-beer"); await wait(o2.page, 250);
  const h = await o2.page.evaluate(() => ({ hat: document.querySelector(".ss-dress .ss-d").getAnimations().length, flakes: document.querySelectorAll(".ss-dress .ss-fl").length,
    frost: document.querySelector(".ss-dress .ss-frost").getAnimations({ subtree: true }).length }));
  ok(h.hat >= 1 && h.flakes === 0 && h.frost === 0, "normal motion: the hat hops once after the tap (the snow lies on it), the frost stays still", h);
  ok(errs.length === 0 && o2.errs.length === 0, "still: no page error", errs.concat(o2.errs));
  await o2.ctx.close();
}

(async () => {
  const b = await chromium.launch(launchOpts());
  try {
    for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) {
      if (ONLY.test("fit")) await fit(b, vp);
      if (ONLY.test("states")) await states(b, vp);
    }
    if (ONLY.test("flip")) await flip(b);
    if (ONLY.test("still")) await still(b);
  } catch (e) { console.log("FAIL crash " + (e && e.stack || e)); fail++; }
  await b.close();
  console.log(`btndress: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
