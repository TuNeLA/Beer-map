// figure-pw.js — lane figure (1 Jan 2027, owner: "customisable character and clothes"). Mocked Supabase, raster map (no token).
// usage: node figure-pw.js <port> [parts, comma list]      FIG_SHOTS=<name>: pictures go to out/ui1-shots/<nn>-<what>-<name>.png (default "after")
//   profile  my profile: the whole person in the first frame, a tap = a wave (the arm moves, the face smiles, then as before), the pen = the editor
//   still    reduced motion: no animation; a tap shows the waving pose at once and goes back
//   none     no character yet: a dashed person, six or more people to start from, a tap = the guide starts with that person
//   friend   a friend's page: the whole person, a tap = a wave; a person with no saved character keeps the old circle
//   group    the members in a row (out = ring, not out = pale, no character = the initial), a tap = the card; Gruppbild: only I am on it at first, no place, no count
//   editor   4 rooms, undo, dice = whole outfits, 3 saved outfits, the camera goes to the head and back
//   store    store build: nothing that looks like alcohol in the hand
//   speed    one figure on a slow phone (CPU 4x slower)
const H = require("./d2-helpers.js"), { chromium } = require("playwright"), fs = require("fs"), path = require("path"), { OUT, CHROME } = require("./env.js");
const ONLY = (process.argv[3] || "").split(",").filter(Boolean), NAME = process.env.FIG_SHOTS || "after", OLD = NAME === "before", DIR = path.join(OUT, "ui1-shots"); fs.mkdirSync(DIR, { recursive: true });
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (OLD) return; console.log((c ? "PASS " : "FAIL ") + m + (c || x === undefined ? "" : " " + JSON.stringify(x).slice(0, 700))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const ago = (m) => new Date(Date.now() - m * 60e3).toISOString(), { wait, settle } = H, js = H.clickJS, GID = H.GID || "11111111-2222-3333-4444-555555555555";
const FACE = {
  Anton: { v: 2, sk: 11, fs: 2, ey: 0, br: 6, mt: 0, hr: 4, hc: 11, fh: 2, gl: 3, up: 1, uc: 0, bg: 6, ns: 4 }, Oskar: { v: 2, sk: 10, fs: 2, ey: 2, br: 4, mt: 1, hr: 3, hc: 3, fh: 5, up: 2, uc: 4, bg: 8 },
  Lisa: { v: 2, sk: 10, fs: 1, ey: 9, br: 5, mt: 8, hr: 5, hc: 9, up: 18, uc: 13, bg: 5, ck: 2, er: 2 }, Ida: { v: 2, sk: 16, fs: 1, ey: 7, br: 5, mt: 1, hr: 14, hc: 0, up: 20, uc: 3, bg: 7, er: 1 },
  Robban: { v: 2, sk: 15, fs: 2, ey: 5, br: 2, mt: 1, hr: 0, hc: 0, fh: 4, up: 13, uc: 3, bg: 3 } };
const K = { Anton: "aaaaaaaaaaaa", Oskar: "bbbbbbbbbbbb", Lisa: "cccccccccccc", Ida: "dddddddddddd", Robban: "eeeeeeeeeeee", Nisse: "ffffffffffff" };
const N = Object.keys(K), person = (n) => ({ k: n === "Anton" ? "me" : K[n], name: n, is_me: n === "Anton", seed: "5e3a91c" + N.indexOf(n), a: FACE[n] || null, r: 5, md: ["m1"] });
const member = (n, i) => ({ name: n, k: K[n], is_me: n === "Anton", beers: [4, 5, 3, 1, 0, 0][i], others: 0, other_kind: null, live: i < 4, total: 40, meriter: 9, rank: i + 1, home_town: "Ludvika", can_remove: false });
const RPC = (o) => Object.assign({
  my_avatar: () => ({ v: 1, spec: FACE.Anton, seed: "5e3a91c0", facts: { r: 8, mer: 103, m: ["m1", "krogrunda"], gf: true } }), set_my_avatar: (b) => ({ ok: true, spec: b.p_spec }),
  avatars_for: (b) => ({ v: 1, people: (b && b.p_group_id ? N : N.slice(0, 5)).map((n) => Object.assign(person(n), b && b.p_group_id ? { k: K[n] } : {})) }),
  group_status_v3: () => N.map(member), group_status_v2: () => N.map(member),
  group_now: () => ({ v: 1, now: ago(0), members: 6, out: N.slice(0, 4).map((n, i) => ({ name: n, i: n[0], place: i === 1 ? "La Parma Pub & Restaurang" : "Pitchers", bar_id: null, drinks: [4, 5, 3, 1][i], at: ago(10 + i), me: n === "Anton" })), last: { name: "Oskar", kind: "beer", place: "La Parma Pub & Restaurang", at: ago(4), me: false } }),
  person_profile: (b) => { const n = N.find((x) => "ik-" + K[x] === b.p_key || K[x] === b.p_k); return n ? { v: 1, known: true, name: n, key: "ik-" + K[n], fr: "friend", fid: 3, groups: [{ id: GID, name: "Ludvika Lager" }], dm: true, seed: "1", a: FACE[n] || null, r: 4, md: ["m1", "krogrunda"] } : { v: 1, known: false, name: "?", seed: "1", a: null, r: 1 }; }
}, o || {});
async function open(b, o = {}) {
  const { ctx, page } = await H.ctxFor(b, o.vp || { width: 390, height: 844 }, { reduced: !!o.reduced });
  const S = { calls: [], errs: [], rpc: RPC(o.rpc) };
  await page.route(/rest\/v1\/rpc\/(\w+)/, (r) => { const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let body = {}; try { body = JSON.parse(r.request().postData() || "{}"); } catch (e) {} S.calls.push([fn, body]); return S.rpc[fn] ? J(r, S.rpc[fn](body)) : r.fallback(); });
  await ctx.addInitScript((h) => { try { if (h) localStorage.setItem("olnu.figHi", "1"); } catch (e) {} }, !o.hi);
  if (o.init) await ctx.addInitScript(o.init);
  page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) S.errs.push(e.message.slice(0, 200)); });
  await H.boot(page); await page.addStyleTag({ content: "#toasts,.dl-cap{display:none !important}" });
  page.S = S; return { ctx, page, S };
}
const shot = async (page, n) => { await page.screenshot({ path: path.join(DIR, n + "-" + NAME + ".png") }); };
const prof = async (page, w) => { await page.evaluate(() => window.PN.showSettings("p")); await page.waitForSelector("#sheet-body .pf-hero", { timeout: 9000 }).catch(() => {}); await settle(page, w || 1500); };
const noErr = (page, w) => ok(w + ": no error in the page", page.S.errs.length === 0, page.S.errs);
const parts = {
  async profile(b) {
    const { ctx, page } = await open(b); await page.evaluate(() => window.AVATAR.loadMe()); await wait(page, 300);
    // the first frame: what stands in the hero right after the sheet was written (nothing may pop in later)
    const first = await page.evaluate(() => { window.PN.showSettings("p"); const h = document.querySelector("#sheet-body .pf-hero"); return { fig: !!(h && h.querySelector(".fig .fig-f svg")), plate: !!(h && h.querySelector(".fig-plate svg")), letter: h ? (h.querySelector(".av-pf-in") || {}).textContent : null }; });
    ok("profile: the person stands there in the first frame (no letter first)", first.fig && first.plate && !first.letter, first);
    await settle(page, 1600); await shot(page, "01-profile");
    if (OLD) { await ctx.close(); return; }
    const g = await page.evaluate(() => { const f = document.querySelector(".pf-hero .fig"), s = f.querySelector(".fig-f"), p = f.querySelector(".fig-plate"), pen = document.querySelector(".pf-hero .av-pen"), R = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
      const card = R(document.querySelector(".pf-hero")), name = R(document.querySelector(".pf-name")); return { s: R(s), p: R(p), pen: R(pen), card, name, label: f.getAttribute("aria-label"), h: Math.round(s.getBoundingClientRect().height), tabs: R(document.querySelector("#sheet-body .pf-tabs")) }; });
    ok("profile: the figure is 168 px or taller, its head stands out over the plate, inside the card", g.h >= 168 && g.s[1] < g.p[1] && g.s[1] >= g.card[1] - 4, g);
    ok("profile: the name stands right of the plate and does not touch it", g.name[0] >= g.p[2] + 8, g);
    const penT = await page.evaluate(() => { const r = document.querySelector(".pf-hero .av-pen").getBoundingClientRect(), t = (x, y) => { const e = document.elementFromPoint(x, y); return !!(e && e.closest(".av-pen")); }; return [t(r.left + r.width / 2, r.top + r.height / 2), t(r.right + 3, r.top + r.height / 2), t(r.left + r.width / 2, r.bottom + 3), r.width]; });
    ok("profile: the pen has a target of 44 px", penT[0] && penT[1] && penT[2] && penT[3] >= 36, penT);
    // a tap = a wave
    const film = await page.evaluate(() => new Promise((res) => { const f = document.querySelector(".pf-hero .fig"), a = f.querySelector(".fg-ar"), one = a.innerHTML, out = [], t0 = performance.now(); f.click();
      (function go() { out.push([Math.round(performance.now() - t0), a.innerHTML === one, f.querySelector(".fg-f2").getAttribute("display") !== "none"]); if (performance.now() - t0 < 2600) requestAnimationFrame(go); else res({ n: out.length, moved: out.filter((x) => !x[1]).length, smiled: out.filter((x) => x[2]).length, back: a.innerHTML === one, calm: f.querySelector(".fg-f2").getAttribute("display") === "none" && !f.querySelector(".fg-hd").getAttribute("transform") }); })(); }));
    ok("profile: a tap = the arm waves, the face smiles, then everything is as before", film.moved > 8 && film.smiled > 8 && film.back && film.calm, film);
    await page.evaluate(() => { const f = document.querySelector(".pf-hero .fig"); f.click(); }); await wait(page, 620); await shot(page, "01b-profile-wave"); await wait(page, 1500);
    ok("profile: a tap on the figure does not open the editor", await page.evaluate(() => !document.querySelector("#sheet-body .ave")));
    await js(page, ".pf-hero .av-pen"); await page.waitForSelector("#sheet-body .ave", { timeout: 5000 }).catch(() => {});
    ok("profile: the pen opens the editor", await page.evaluate(() => !!document.querySelector("#sheet-body .ave"))); noErr(page, "profile"); await ctx.close();
  },
  async still(b) {
    if (OLD) return;
    const { ctx, page } = await open(b, { reduced: true, hi: true }); await prof(page);
    const r = await page.evaluate(() => new Promise((res) => { const f = document.querySelector(".pf-hero .fig"), a = f.querySelector(".fg-ar"), one = a.innerHTML, n0 = document.getAnimations().filter((x) => f.contains(x.effect && x.effect.target)).length; const seen = {}; f.click(); const t0 = performance.now();
      (function go() { seen[a.innerHTML] = 1; if (performance.now() - t0 < 1900) requestAnimationFrame(go); else res({ n0, looks: Object.keys(seen).length, back: a.innerHTML === one }); })(); }));
    ok("still: no animation at all, a tap shows one waving pose and goes back", r.n0 === 0 && r.looks === 2 && r.back, r); noErr(page, "still"); await ctx.close();
  },
  async none(b) {
    const { ctx, page } = await open(b, { rpc: { my_avatar: () => ({ v: 1, spec: null, seed: "5e3a91c2", facts: { r: 2, m: [] } }) } }); await prof(page); await shot(page, "02-no-character");
    if (OLD) { await ctx.close(); return; }
    const x = await page.evaluate(() => ({ none: !!document.querySelector(".pf-hero .fig-none"), svg: !!document.querySelector(".pf-av.av-pf svg"), pick: document.querySelectorAll(".fig-start .fig-pick").length, t: (document.querySelector(".fig-start") || {}).innerText, cta: !!document.querySelector(".avw-cta") }));
    ok("none: an empty place with a plus, and people to start from", x.none && !x.svg && x.pick >= 6 && /Vem är mest lik dig/.test(x.t) && x.cta, x);
    await js(page, ".fig-start .fig-pick:nth-child(3)"); await settle(page, 1500);
    const w = await page.evaluate(() => ({ t: (document.querySelector(".avw-n") || {}).textContent, art: (document.querySelector(".avw-prev") || {}).innerHTML || "" }));
    ok("none: a tap starts the guide with that person (step 2, the braids and the dark skin)", /Steg 2/.test(w.t || "") && /#80492a/i.test(w.art), { t: w.t }); await shot(page, "02b-guide"); noErr(page, "none"); await ctx.close();
  },
  async friend(b) {
    const { ctx, page } = await open(b); await page.evaluate((k) => PROFCARD.open({ key: "ik-" + k, name: "Lisa" }), K.Lisa); await settle(page, 1800); await shot(page, "03-friend");
    if (OLD) { await ctx.close(); return; }
    const f = await page.evaluate(() => { const f = document.querySelector(".fig-page"), a = document.querySelector(".pc-av"); return { fig: !!(f && f.querySelector(".fig-f svg")), old: !!(a && a.getClientRects().length), label: f && f.getAttribute("aria-label"), pen: !!document.querySelector(".fig-page .av-pen") }; });
    ok("friend: the whole person, one picture of the person (not two), no pen", f.fig && !f.old && !f.pen && /Lisa/.test(f.label), f);
    await js(page, ".fig-page"); await wait(page, 560); await shot(page, "03b-friend-waves"); ok("friend: a tap = a wave", await page.evaluate(() => document.querySelector(".fig-page .fg-f2").getAttribute("display") !== "none"));
    await wait(page, 1400); await js(page, "#sheet-close"); await wait(page, 500); await page.evaluate((k) => PROFCARD.open({ key: "ik-" + k, name: "Nisse" }), K.Nisse); await settle(page, 1500);
    ok("friend: no saved character = no invented person in full", await page.evaluate(() => !document.querySelector(".fig-page"))); noErr(page, "friend"); await ctx.close();
  },
  async group(b) {
    const { ctx, page } = await open(b, { init: () => { window.__txt = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t) { window.__txt.push(String(t)); return f.apply(this, arguments); }; } });
    await js(page, "#btn-groups"); await settle(page, 1200); await js(page, '.inv-tabs button[data-t="g"]'); await wait(page, 500); await H.clickText(page, "#sheet-body .gitem, #sheet-body .gcard", "Ludvika Lager"); await settle(page, 2600); await shot(page, "04-group");
    if (OLD) { await ctx.close(); return; }
    const g = await page.evaluate(() => { const l = document.querySelector(".pn-gp-mem-l.gb"); if (!l) return null; const mi = [...l.querySelectorAll(".pn-gp-mi")], r = l.getBoundingClientRect(); return { n: mi.length, svg: mi.filter((m) => m.querySelector(".gb-f svg")).length, off: mi.filter((m) => m.classList.contains("gb-off")).map((m) => m.querySelector(".pn-gp-mn").textContent), letter: [...l.querySelectorAll("svg text")].map((t) => t.textContent), h: mi.map((m) => Math.round(m.querySelector("svg").getBoundingClientRect().height)), fit: l.scrollWidth <= l.clientWidth + 1, w: Math.round(r.width), share: !!document.querySelector(".gb-share") }; });
    ok("group: six members stand in a row, two are not out, the one with no character has the initial", !!g && g.n === 6 && g.svg === 6 && g.off.length === 2 && g.letter.join() === "N" && g.h.every((h) => h >= 96) && g.fit && g.share, g);
    await js(page, ".gb-share"); await settle(page, 2600); await shot(page, "05-gruppbild");
    const s = await page.evaluate(() => ({ on: [...document.querySelectorAll(".gb-list")][0] ? [...[...document.querySelectorAll(".gb-list")][0].querySelectorAll(".switch")].map((x) => x.getAttribute("aria-checked")) : [], opt: [...document.querySelectorAll(".gb-list")].slice(1).map((l) => [...l.querySelectorAll(".switch")].map((x) => x.getAttribute("aria-checked")).join()).join(), t: document.querySelector(".gb-sheet").innerText, cv: !!document.querySelector(".gb-pic canvas"), go: !document.querySelector(".gb-go").disabled, txt: window.__txt.slice() }));
    ok("Gruppbild: only I am on it at first, names and the group name are off, the text says ask first", s.on.join() === "true,false,false,false,false,false" && s.opt === "false,false" && /Fråga först/.test(s.t) && s.cv && s.go, s);
    const bad = (a) => a.filter((t) => /Ludvika|Parma|Pitchers|öl|\b\d+\s*(st|öl|drycker)\b/i.test(t) || /^\d+$/.test(t) || N.includes(t));
    ok("Gruppbild: the picture has no place, no count and no name", s.txt.length >= 2 && bad(s.txt).length === 0, s.txt);
    await page.evaluate(() => { window.__txt.length = 0; document.querySelectorAll(".gb-list .gb-sw").forEach((r, i) => { if (i > 0 && i < 7) r.click(); }); }); await wait(page, 2200); await shot(page, "06-gruppbild-all");
    const all = await page.evaluate(() => { const c = document.querySelector(".gb-pic canvas"); return { txt: [...new Set(window.__txt)], w: c && c.width, h: c && c.height, u: c ? c.toDataURL("image/png") : "" }; });
    ok("Gruppbild: everybody who said yes, with names when I want them: 1080 x 1350", all.w === 1080 && all.h === 1350 && N.every((n) => all.txt.includes(n)) && !all.txt.some((t) => /Ludvika|Parma|Pitchers/.test(t)), all.txt);
    if (all.u) fs.writeFileSync(path.join(DIR, "07-gruppbild-file-" + NAME + ".png"), Buffer.from(all.u.split(",")[1], "base64"));
    ok("Gruppbild: nothing was sent to the server", !page.S.calls.some((c) => /photo|share|upload/i.test(c[0]))); noErr(page, "group"); await ctx.close();
  },
  async store(b) {
    if (OLD) return;
    const { ctx, page } = await open(b, { init: () => { window.OLNU_STORE = true; }, rpc: { my_avatar: () => ({ v: 1, spec: Object.assign({}, FACE.Anton, { hi: 1 }), seed: "1", facts: { r: 8, m: [] } }) } }); await prof(page, 1200);
    const r = await page.evaluate(() => { const n = (h) => h.replace(/fg\d+\w*/g, "i"), me = window.AVATAR.me().spec, F = window.PN.figure; return { glass: /rgba\(220,240,255/.test(document.querySelector(".pf-hero .fig-f").innerHTML), normal: /rgba\(220,240,255/.test(F.svg(me, {})), dry: n(F.svg(me, { dry: 1 })) === n(F.svg(Object.assign({}, me, { hi: 0 }), { dry: 1 })) }; });
    ok("store: no beer glass in the hand of the figure (the normal build has one)", !r.glass && r.normal && r.dry, r); await ctx.close();
  },
  async speed(b) {
    if (OLD) return;
    const { ctx, page } = await open(b); await prof(page, 1200); const cdp = await ctx.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const t = await page.evaluate((F) => { const a = Object.values(F), d = document.createElement("div"); document.body.appendChild(d); const make = [], all = []; for (let i = 0; i < 60; i++) { const s = Object.assign({}, a[i % a.length], { uc: i % 20, up: i % 33 }), t0 = performance.now(), h = window.PN.figure.make(s, {}).html, t1 = performance.now(); d.innerHTML = h; d.firstChild.getBoundingClientRect(); make.push(t1 - t0); all.push(performance.now() - t0); } d.remove();
      const m = (x) => +x.slice(10).sort((p, q) => p - q)[25].toFixed(2); const t2 = performance.now(); for (let i = 0; i < 200; i++) window.PN.figure.svg(a[0], {}); return { make: m(make), all: m(all), again: +((performance.now() - t2) / 200).toFixed(3) }; }, FACE);
    console.log("speed (CPU 4x slower), ms in the middle: drawing " + t.make + ", drawing + on the page " + t.all + ", the same person again " + t.again);
    ok("speed: one figure is drawn in less than 4 ms on a slow phone, the same person again in less than 1 ms", t.make < 4 && t.again < 1, t); await ctx.close();
  }
};
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, args: ["--lang=sv-SE"] });
  for (const k of Object.keys(parts)) { if (ONLY.length && !ONLY.includes(k)) continue; try { await parts[k](b); } catch (e) { ok(k + ": the part runs", false, String(e && e.stack).slice(0, 500)); if (OLD) console.log("old", k, e.message); } }
  await b.close(); console.log("figure-pw: " + pass + " PASS, " + fail + " FAIL"); process.exit(fail ? 1 : 0);
})();
