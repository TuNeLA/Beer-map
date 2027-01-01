// figure-pw.js — lane figure (1 Jan 2027, owner: "customisable character and clothes"). Mocked Supabase, raster map (no token).
// usage: node figure-pw.js <port> [parts, comma list] [wk = WebKit, the owner's phone: iPhone 13 Pro Max]      FIG_SHOTS=<name>: pictures go to out/ui1-shots/<nn>-<what>-<name>.png (default "after")
//   profile  my profile: the whole person in the first frame, a tap = a wave (the arm moves, the face smiles, then as before), the pen = the editor
//   words    the longest rank, its bar and a long name beside the person (390, 360, 320 px): nothing is cut or pushed out
//   still    reduced motion: no animation; a tap shows the waving pose at once and goes back
//   none     no character yet: a dashed person, six or more people to start from, a tap = the guide starts with that person
//   friend   a friend's page: the whole person, a tap = a wave; a person with no saved character keeps the old circle
//   group    the members in a row (out = ring, not out = pale, no character = the initial), a tap = the card; Gruppbild: only I am on it at first, no place, no count
//   editor   4 rooms, undo, dice = whole outfits, 3 saved outfits, the camera goes to the head and back
//   later    the new parts (js/avatar-parts3.js, not loaded in the app yet) loaded by hand: the editor shows them, Spara sends them
//   store    store build: nothing that looks like alcohol in the hand
//   speed    one figure on a slow phone (CPU 4x slower)
const H = require("./d2-helpers.js"), { chromium, webkit } = require("playwright"), fs = require("fs"), path = require("path"), { OUT, CHROME } = require("./env.js");
const ONLY = (process.argv[3] || "").split(",").filter(Boolean), WK = process.argv[4] === "wk", NAME = (process.env.FIG_SHOTS || "after") + (WK ? "-wk" : ""), OLD = process.env.FIG_SHOTS === "before", DIR = path.join(OUT, "ui1-shots"); fs.mkdirSync(DIR, { recursive: true });
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (OLD) return; console.log((c ? "PASS " : "FAIL ") + (WK ? "[wk] " : "") + m + (c || x === undefined ? "" : " " + JSON.stringify(x).slice(0, 700))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const ago = (m) => new Date(Date.now() - m * 60e3).toISOString(), { wait, settle } = H, js = H.clickJS, clickText = (page, sel, t) => page.evaluate(([q, t]) => { const e = [...document.querySelectorAll(q)].find((x) => x.textContent.includes(t)); if (e) e.click(); return !!e; }, [sel, t]), GID = H.GID || "11111111-2222-3333-4444-555555555555";
const FACE = {
  Anton: { v: 2, sk: 11, fs: 2, ey: 0, br: 6, mt: 0, hr: 4, hc: 11, fh: 2, gl: 3, up: 1, uc: 0, bg: 6, ns: 4 }, Oskar: { v: 2, sk: 10, fs: 2, ey: 2, br: 4, mt: 1, hr: 3, hc: 3, fh: 5, up: 2, uc: 4, bg: 8 },
  Lisa: { v: 2, sk: 10, fs: 1, ey: 9, br: 5, mt: 8, hr: 5, hc: 9, up: 18, uc: 13, bg: 5, ck: 2, er: 2 }, Ida: { v: 2, sk: 16, fs: 1, ey: 7, br: 5, mt: 1, hr: 14, hc: 0, up: 20, uc: 3, bg: 7, er: 1 },
  Robban: { v: 2, sk: 15, fs: 2, ey: 5, br: 2, mt: 1, hr: 0, hc: 0, fh: 4, up: 13, uc: 3, bg: 3 } };
const K = { Anton: "aaaaaaaaaaaa", Oskar: "bbbbbbbbbbbb", Lisa: "cccccccccccc", Ida: "dddddddddddd", Robban: "eeeeeeeeeeee", Nisse: "ffffffffffff" };
const N = Object.keys(K), person = (n) => ({ k: n === "Anton" ? "me" : K[n], name: n, is_me: n === "Anton", seed: "5e3a91c" + N.indexOf(n), a: FACE[n] || null, r: 5, md: ["m1"] });
const member = (n, i) => ({ name: n, k: K[n], is_me: n === "Anton", beers: [4, 5, 3, 1, 0, 0][i], others: 0, other_kind: null, live: i < 4, total: 40, meriter: 9, rank: i + 1, home_town: "Ludvika", can_remove: false });
const RPC = (o) => Object.assign({
  my_avatar: () => ({ v: 1, spec: FACE.Anton, seed: "5e3a91c0", facts: { r: 8, mer: 103, m: ["m1", "krogrunda"], gf: true } }), set_my_avatar: (b) => ({ ok: true, spec: b.p_spec }), my_meriter: () => ({ v: 1, meriter: 103, tonight: 1, rank: "Löjtnant Lager" }),
  avatars_for: (b) => ({ v: 1, people: (b && b.p_group_id ? N : N.slice(0, 5)).map((n) => Object.assign(person(n), b && b.p_group_id ? { k: K[n] } : {})) }),
  group_status_v3: () => N.map(member), group_status_v2: () => N.map(member),
  group_now: () => ({ v: 1, now: ago(0), members: 6, out: N.slice(0, 4).map((n, i) => ({ name: n, i: n[0], place: i === 1 ? "La Parma Pub & Restaurang" : "Pitchers", bar_id: null, drinks: [4, 5, 3, 1][i], at: ago(10 + i), me: n === "Anton" })), last: { name: "Oskar", kind: "beer", place: "La Parma Pub & Restaurang", at: ago(4), me: false } }),
  person_profile: (b) => { const n = N.find((x) => "ik-" + K[x] === b.p_key || K[x] === b.p_k); return n ? { v: 1, known: true, name: n, key: "ik-" + K[n], fr: "friend", fid: 3, groups: [{ id: GID, name: "Ludvika Lager" }], dm: true, seed: "1", a: FACE[n] || null, r: 4, md: ["m1", "krogrunda"] } : { v: 1, known: false, name: "?", seed: "1", a: null, r: 1 }; }
}, o || {});
async function open(b, o = {}) {
  const { ctx, page } = await H.ctxFor(b, o.vp || (WK ? { width: 428, height: 926 } : { width: 390, height: 844 }), WK ? { noSW: true, ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", reduced: !!o.reduced } : { reduced: !!o.reduced });
  // noSW: in WebKit page.route does not see a request that goes through a service worker (the answers below would be missing)
  const S = { calls: [], errs: [], rpc: RPC(o.rpc) };
  await ctx.route(/supabase\.(co|in)\//, (r) => J(r, []));   // the last net: what no stub below answers never leaves this computer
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
      (function go() { const t = performance.now() - t0, back = a.innerHTML === one, smile = f.querySelector(".fg-f2").getAttribute("display") !== "none", calm = !smile && !f.querySelector(".fg-hd").getAttribute("transform"); out.push([back, smile]);
        if (t < 2600 || (!(back && calm) && t < 9000)) requestAnimationFrame(go); else res({ n: out.length, moved: out.filter((x) => !x[0]).length, smiled: out.filter((x) => x[1]).length, back, calm }); })(); }));   // 9 s: a slow test machine draws 4 pictures in a second, the wave ends later there
    ok("profile: a tap = the arm waves, the face smiles, then everything is as before", film.moved > (WK ? 1 : 8) && film.smiled > (WK ? 1 : 8) && film.back && film.calm, film);
    await page.evaluate(() => { const f = document.querySelector(".pf-hero .fig"); f.click(); }); await wait(page, 620); await shot(page, "01b-profile-wave"); await wait(page, 1500);
    ok("profile: a tap on the figure does not open the editor", await page.evaluate(() => !document.querySelector("#sheet-body .ave")));
    await js(page, ".pf-hero .av-pen"); await page.waitForSelector("#sheet-body .ave", { timeout: 5000 }).catch(() => {});
    ok("profile: the pen opens the editor", await page.evaluate(() => !!document.querySelector("#sheet-body .ave"))); noErr(page, "profile"); await ctx.close();
  },
  async words(b) {
    if (OLD || WK) return;
    for (const w of [390, 360, 320]) {
      const { ctx, page } = await open(b, { vp: { width: w, height: 740 }, init: () => { try { localStorage.setItem("olnu.name", "Maximiliana von Överberg"); } catch (e) {} }, rpc: { my_meriter: () => ({ v: 1, meriter: 212, tonight: 1, rank: "Överstelöjtnant Ölback" }) } });
      await page.evaluate(() => window.AVATAR.loadMe()); await prof(page); await shot(page, "01c-profile-long-words-" + w);
      const g = await page.evaluate(() => { const q = (s) => document.querySelector(".pf-hero " + s), R = (e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), cut: e.scrollWidth - e.clientWidth }; };
        const word = (() => { const t = q(".pf-rank-t>span:last-child"), n = t.firstChild, r = document.createRange(), i = n.data.indexOf(" "); r.setStart(n, 0); r.setEnd(n, i); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; })();
        return { hero: R(document.querySelector(".pf-hero")), plate: R(q(".fig-plate")), name: R(q(".pf-name")), rank: R(q(".pf-rank")), word, title: q(".pf-rank-t").textContent, grid: R(q(".pf-grid")), bar: !!q(".pf-rank .pf-bar") }; });
      ok("words " + w + " px: the whole name can be read, no word of the rank is broken, nothing is pushed out", g.name.cut <= 1 && g.rank.cut <= 1 && g.hero.cut <= 1 && g.word === 1 && /Överstelöjtnant/.test(g.title) && g.bar, g);
      ok("words " + w + " px: " + (w > 339 ? "the rank stands beside the person" : "the rank stands below the person") + ", the numbers start under both", (w > 339 ? g.rank.l >= g.plate.r + 8 && g.rank.b <= g.plate.b + 44 : g.rank.l <= g.plate.l + 2 && g.rank.t >= g.plate.b) && g.grid.t >= Math.max(g.plate.b, g.rank.b) - 1, g);
      await ctx.close();
    }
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
    const x = await page.evaluate(() => ({ none: !!document.querySelector(".pf-hero .fig-none"), svg: !!document.querySelector(".pf-av.av-pf svg"), pick: document.querySelectorAll(".fig-start .fig-pick").length, t: (document.querySelector(".fig-start") || {}).innerText, cta: !!document.querySelector(".avw-cta"), side: document.getElementById("sheet-body").scrollWidth <= document.getElementById("sheet-body").clientWidth + 1 }));
    ok("none: an empty place with a plus, and people to start from", x.none && !x.svg && x.pick >= 6 && /Vem är mest lik dig/.test(x.t) && x.cta && x.side, x);
    await js(page, ".fig-start .fig-pick:nth-child(3)"); await settle(page, 1500);
    const w = await page.evaluate(() => ({ t: (document.querySelector(".avw-n") || {}).textContent, art: (document.querySelector(".avw-prev") || {}).innerHTML || "" }));
    ok("none: a tap starts the guide with that person (step 2, the braids and the dark skin)", /Steg 2/.test(w.t || "") && /#80492a/i.test(w.art), { t: w.t }); await shot(page, "02b-guide");
    await page.evaluate(() => [...document.querySelectorAll(".avw-quick button")].find((b) => /Kläder/.test(b.textContent)).click()); await settle(page, 900); await shot(page, "02c-guide-clothes");
    const cl = await page.evaluate(() => { const t = [...document.querySelectorAll('.avw-tile[data-k="up"] .avw-art svg')]; return { n: t.length, body: t.every((x) => x.getAttribute("viewBox") === "41 76 118 118") }; }); ok("none: the guide shows the clothes from the neck to the shoes", cl.n >= 8 && cl.body, cl);
    await js(page, ".avw-donenow"); await page.waitForSelector(".avw-done-art .fig-f svg", { timeout: 5000 }).catch(() => {}); await page.waitForFunction(() => { const f = document.querySelector(".avw-done-art .fg-f2"); return f && f.getAttribute("display") !== "none"; }, null, { timeout: 5000, polling: 50 }).catch(() => {});
    const dn = await page.evaluate(() => { const e = document.querySelector(".avw-done-art"), f = e && e.querySelector(".fg-f2"); return { fig: !!(e && e.querySelector(".fig-f svg")), smiles: !!f && f.getAttribute("display") !== "none" }; }); ok("none: the last step: the whole new person stands there and waves", dn.fig && dn.smiles, dn); await wait(page, 250); await shot(page, "02d-guide-done"); noErr(page, "none"); await ctx.close();
  },
  async friend(b) {
    const { ctx, page } = await open(b, { rpc: { person_profile: (q) => q.p_key === "ik-berit" ? { v: 1, known: true, name: "Berit", key: "ik-berit", fr: "friend", fid: 9, groups: [], dm: true, seed: "2", a: FACE.Ida, r: 6, md: ["m1"] } : RPC().person_profile(q) } });
    await page.evaluate((k) => PROFCARD.open({ key: "ik-" + k, name: "Lisa" }), K.Lisa); await settle(page, 1800); await shot(page, "03-friend");
    if (OLD) { await ctx.close(); return; }
    const f = await page.evaluate(() => { const f = document.querySelector(".fig-page"), a = document.querySelector(".pc-av"); return { fig: !!(f && f.querySelector(".fig-f svg")), old: !!(a && a.getClientRects().length), label: f && f.getAttribute("aria-label"), pen: !!document.querySelector(".fig-page .av-pen") }; });
    ok("friend: the whole person, one picture of the person (not two), no pen", f.fig && !f.old && !f.pen && /Lisa/.test(f.label), f);
    await js(page, ".fig-page"); await wait(page, 300); ok("friend: a tap = a wave", await page.evaluate(() => document.querySelector(".fig-page .fg-f2").getAttribute("display") !== "none")); await wait(page, 200); await shot(page, "03b-friend-waves");
    await wait(page, 1400); await js(page, "#sheet-close"); await wait(page, 500); await page.evaluate((k) => PROFCARD.open({ key: "ik-" + k, name: "Nisse" }), K.Nisse); await settle(page, 1500);
    ok("friend: no saved character = no invented person in full", await page.evaluate(() => !document.querySelector(".fig-page")));
    if (await page.evaluate(() => !!(window.PN && window.PN.friendCard))) {   // js/friendcard.js (lane card) is in the app: the small card first when the friend is out
      const see = () => page.evaluate(() => { const v = (q) => { const e = document.querySelector("#sheet " + q), r = e && e.getBoundingClientRect(); return e && r.height > 0 ? [Math.round(r.top), Math.round(r.height)] : null; }; return { kind: document.querySelector(".pc-page").getAttribute("data-fc"), fig: v(".fig-page"), face: v(".fc-her"), line: v(".fc-line"), rank: v(".pc-rank") }; });
      const to = async (key, name) => { await js(page, "#sheet-close"); await wait(page, 600); await page.evaluate((o) => PROFCARD.open(o), { key: "ik-" + key, name }); await settle(page, 1800); };
      await to(K.Lisa, "Lisa"); const a = await see(); await js(page, ".fc-more"); await settle(page, 1300); const c = await see(); await shot(page, "03c-friend-card-full");
      ok("friend card, out now: the round face first, the whole person in 'Visa hela profilen'", a.face && !a.fig && c.face && c.fig && c.fig[1] >= 168, { a, c });
      await to("berit", "Berit"); const d = await see(); await shot(page, "03d-friend-card-not-out");
      ok("friend card, not out: one picture, the whole person at the top, then the rank and the line", d.fig && d.fig[1] >= 168 && !d.face && d.fig[0] < d.rank[0] && d.rank[0] < d.line[0], d);
    }
    noErr(page, "friend"); await ctx.close();
  },
  async group(b) {
    const { ctx, page } = await open(b, { init: () => { window.__txt = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t) { window.__txt.push(String(t)); return f.apply(this, arguments); }; } });
    await js(page, "#btn-groups"); await settle(page, 1200); await js(page, '.inv-tabs button[data-t="g"]'); await wait(page, 500); await clickText(page, "#sheet-body .gitem, #sheet-body .gcard", "Ludvika Lager"); await settle(page, 2600); await shot(page, "04-group");
    if (OLD) { await ctx.close(); return; }
    const g = await page.evaluate(() => { const l = document.querySelector(".pn-gp-mem-l.gb"); if (!l) return null; const mi = [...l.querySelectorAll(".pn-gp-mi")], r = l.getBoundingClientRect(); return { n: mi.length, svg: mi.filter((m) => m.querySelector(".gb-f svg")).length, off: mi.filter((m) => m.classList.contains("gb-off")).map((m) => m.querySelector(".pn-gp-mn").textContent), letter: [...l.querySelectorAll("svg text")].map((t) => t.textContent), h: mi.map((m) => Math.round(m.querySelector("svg").getBoundingClientRect().height)), fit: l.scrollWidth <= l.clientWidth + 1, w: Math.round(r.width), share: (() => { const b = document.querySelector(".pn-gp-mem-h .gb-share"), m = document.querySelector(".pn-gp-mem-more"); if (!b || !m) return null; const p = b.getBoundingClientRect(), q = m.getBoundingClientRect(); return p.width >= 44 && p.height >= 44 && p.right <= q.left + 1 && /bild/.test(b.getAttribute("aria-label")); })() }; });
    ok("group: six members stand in a row, two are not out, the one with no character has the initial", !!g && g.n === 6 && g.svg === 6 && g.off.length === 2 && g.letter.join() === "N" && g.h.every((h) => h >= 95) && g.fit && g.share, g);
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
  async editor(b) {
    const { ctx, page, S } = await open(b); await page.evaluate(() => window.AVATAR.loadMe(true)); await wait(page, 500);
    const tab = async (t, w) => { await page.evaluate((t) => { const x = document.querySelector('#sheet-body .ave-tab[data-t="' + t + '"]'); if (x) x.click(); }, t); await settle(page, w || 900); };
    const room = async (r) => { await js(page, '#sheet-body .rm-seg [data-r="' + r + '"]'); await settle(page, 900); };
    await page.evaluate(() => window.AVATAR.openEditor({ full: true })); await page.waitForSelector("#sheet-body .ave-tile", { timeout: 8000 }).catch(() => {}); await settle(page, 1600); await shot(page, "08-editor");
    if (OLD) { await tab("uni-up"); await shot(page, "09-editor-clothes"); await tab("hair-hr"); await shot(page, "10-editor-hair"); await tab("face-mt"); await shot(page, "11-editor-mouth"); await ctx.close(); return; }
    const look = () => page.evaluate(() => { const s = window.PN.rooms._st(), R = (q) => { const e = document.querySelector("#sheet-body " + q); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }, seen = (e) => e.getClientRects().length > 0, B = document.getElementById("sheet-body");
      return { rooms: [...document.querySelectorAll(".rm-seg button")].map((x) => x.textContent), room: [...document.querySelectorAll('.rm-seg [aria-checked="true"]')].map((x) => x.textContent).join(), all: document.querySelectorAll(".ave-tab").length, tabs: [...document.querySelectorAll(".ave-tab")].filter(seen).map((x) => x.getAttribute("data-t").split("-")[1]), cam: document.querySelector(".ave-top").getAttribute("data-cam"),
        d: JSON.stringify(s.draft), undo: !document.querySelector(".rm-undo").disabled, bar: seen(document.querySelector(".ave-bar")), plate: R(".rm-plate"), fig: R(".ave-prev .fig-f"), tile: R(".ave-tile"), nav: R(".ave-nav"), fits: seen(document.querySelector(".rm-fits")), svg: !!document.querySelector(".ave-prev svg"), side: B.scrollWidth <= B.clientWidth + 1 && B.scrollLeft === 0, over: B.scrollWidth - B.clientWidth, top: Math.round(B.getBoundingClientRect().top), vh: innerHeight }; });
    const a = await look(); ok("editor: four rooms; all 23 parts are still there, only the 11 of Ansikte show", a.rooms.join() === "Ansikte,Hår,Kläder,Extra" && a.room === "Ansikte" && a.all === 23 && a.tabs.join() === "sk,fs,ey,ec,br,ns,mt,ck,fm,fp,er", a);
    ok("editor: the whole person stands on the plate (180 px or taller), nothing to save yet, nothing to undo", a.cam === "body" && a.fig[3] - a.fig[1] >= 180 && a.fig[1] >= a.plate[1] - 1 && a.fig[3] <= a.plate[3] + 1 && !a.bar && !a.undo && a.side, a);
    await tab("face-mt"); await shot(page, "11-editor-mouth"); const m0 = await look();
    await page.evaluate(() => { const t = [...document.querySelectorAll('.ave-tile[data-k="mt"]:not(.locked):not(.on)')][2]; t.click(); }); await wait(page, 700); const m1 = await look(); await js(page, ".rm-undo"); await wait(page, 700); const m2 = await look();
    ok("editor: the mouth = the camera at the head; a new mouth, then Ångra = exactly the look from before, nothing to save", m0.cam === "head" && m1.d !== m0.d && m1.undo && m1.bar && m2.d === m0.d && !m2.undo && !m2.bar, [m0.cam, m1.undo, m1.bar, m2.undo, m2.bar, m2.d === m0.d]);
    await js(page, ".rm-cam"); await wait(page, 500); const w1 = await page.evaluate(() => [document.querySelector(".ave-top").getAttribute("data-cam"), document.querySelector(".rm-cam .fg-f2").getAttribute("display")]); await page.waitForFunction(() => document.querySelector(".ave-top").getAttribute("data-cam") === "head", null, { timeout: 8000, polling: 100 }).catch(() => {}); const w2 = (await look()).cam;
    ok("editor: a tap = the person steps back and waves, then the camera goes back to the face", w1[0] === "body" && w1[1] !== "none" && w2 === "head", [w1, w2]);
    await tab("hair-hr"); await shot(page, "10-editor-hair"); const h = await look(); ok("editor: a part of another room opens that room (Hår: 3 parts)", h.room === "Hår" && h.tabs.join() === "hr,hc,fh" && h.cam === "head", h);
    await room("k"); await shot(page, "09-editor-clothes"); const k = await look(); ok("editor: Kläder = the whole person, 'Mina kläder' and clothes from the neck to the shoes", k.room === "Kläder" && k.tabs.join() === "hw,up,uc,nk" && k.cam === "body" && k.fits && await page.evaluate(() => { const v = document.querySelector('.ave-tile[data-k="up"] svg'); return !!v && v.getAttribute("viewBox") === "41 76 118 118"; }), k);
    // the dice: only the clothes change, never a locked part, each roll can be taken back
    const d = await page.evaluate(async () => { const s = window.PN.rooms._st(), F = ["sk", "fs", "ey", "ec", "br", "ns", "mt", "ck", "fm", "fp", "er", "hr", "hc", "fh", "gl", "hi", "bg", "fr"], A = window.AVATAR, one = JSON.stringify(s.draft), face = () => JSON.stringify(F.map((k) => s.draft[k] | 0)), f0 = face(), looks = {}, bad = []; const raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      for (let i = 0; i < 14; i++) { document.querySelector(".ave-dice").click(); await raf(); looks[[s.draft.up, s.draft.uc, s.draft.hw, s.draft.nk].join()] = 1; if (face() !== f0) bad.push("face " + face()); ["up", "uc", "nk", "hw"].forEach((k) => { if (!A.usable(k, s.draft[k] | 0, s.f)) bad.push(k + s.draft[k]); }); }
      let back = 0; while (!document.querySelector(".rm-undo").disabled && back < 30) { document.querySelector(".rm-undo").click(); await raf(); back++; } return { n: Object.keys(looks).length, bad, back, same: JSON.stringify(s.draft) === one }; });
    ok("editor: Slumpa in Kläder gives new clothes, never another face, never a locked part; Ångra goes all the way back", d.n >= 8 && d.bad.length === 0 && d.back >= 12 && d.same, d);
    // three outfits on this phone
    await page.evaluate(() => document.querySelectorAll(".rm-fit")[0].click()); await wait(page, 300); const o0 = JSON.parse((await look()).d);
    await page.evaluate(() => { [...document.querySelectorAll('.ave-tile[data-k="up"]:not(.locked)')].find((t) => t.getAttribute("data-i") === "18").click(); }); await wait(page, 500); await page.evaluate(() => document.querySelectorAll(".rm-fit")[1].click()); await wait(page, 300); const o1 = JSON.parse((await look()).d);
    await page.evaluate(() => document.querySelectorAll(".rm-fit")[0].click()); await settle(page, 900); await shot(page, "12-editor-outfits"); const o2 = JSON.parse((await look()).d), st = await page.evaluate(() => [JSON.parse(localStorage.getItem("olnu.outfits")), [...document.querySelectorAll(".rm-fit")].map((x) => x.className), window.PN.rooms._st().saving]);
    ok("editor: Vardag and Fest are saved on the phone; one tap puts Vardag on again", o1.up === 18 && o2.up === o0.up && o2.uc === o0.uc && st[0].vardag.up === o0.up && st[0].fest.up === 18 && /\bon\b/.test(st[1][0]) && /empty/.test(st[1][2]), [o0.up, o1.up, o2.up, st]);
    ok("editor: nothing was sent to the server by all this", !S.calls.some((c) => c[0] === "set_my_avatar"), S.calls.map((c) => c[0]).join().slice(0, 300));
    await tab("uni-nk"); await shot(page, "12b-editor-neck"); const nk1 = await look(), nk = nk1.cam; ok("editor: the last part of a room does not push the sheet sideways", nk1.side, [nk1.over, nk1.nav]); await tab("bg-fr"); await shot(page, "13-editor-frame"); const fr = await look(); ok("editor: the neck = the camera at the chest; the frame = the round picture", nk === "bust" && fr.cam === "ring" && fr.room === "Extra" && await page.evaluate(() => { const e = document.querySelector(".ave-prev"), r = e.getBoundingClientRect(); return !document.querySelector(".rm-cam") && Math.abs(r.width - r.height) < 2 && r.width >= 120; }), [nk, fr]);
    await tab("uni-up"); await page.evaluate(() => { document.getElementById("sheet-body").scrollTop = 460; }); await settle(page, 700); await shot(page, "14-editor-scrolled"); const sc = await look();
    ok("editor: the person stays on the screen while I look through the clothes", sc.plate[1] >= sc.top - 1 && sc.plate[1] <= sc.top + 12 && sc.nav[1] >= sc.plate[3] - 1, sc);
    await page.evaluate(() => { [...document.querySelectorAll('.ave-tile[data-k="up"]:not(.locked)')].find((t) => t.getAttribute("data-i") === "19").click(); }); await wait(page, 500); await js(page, ".ave-save"); await wait(page, 900);
    const sent = (S.calls.filter((c) => c[0] === "set_my_avatar").pop() || [0, {}])[1].p_spec || {}; ok("editor: Spara sends the look with the same keys as before", sent.up === 19 && Object.keys(sent).every((k) => /^(v|sk|fs|ey|ec|br|ns|mt|ck|fm|fp|er|hr|hc|fh|hw|gl|nk|up|uc|bg|hi|fr|tm|nl|hx|ux|bx|h2|ht|ms|md)$/.test(k)), sent);
    noErr(page, "editor"); await ctx.close();
    const t = await open(b, { vp: { width: 360, height: 640 } }); await t.page.evaluate(() => window.AVATAR.loadMe(true)); await wait(t.page, 500); await t.page.evaluate(() => window.AVATAR.openEditor({ full: true })); await settle(t.page, 1600); await shot(t.page, "15-editor-small");
    const q = await t.page.evaluate(() => { const B = document.getElementById("sheet-body"), t = [...document.querySelectorAll("#sheet-body .ave-tile")].filter((x) => { const r = x.getBoundingClientRect(); return r.bottom <= innerHeight; }).length; return { t, side: B.scrollWidth <= B.clientWidth + 1, seg: [...document.querySelectorAll(".rm-seg button")].every((b) => b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().height >= 44) }; });
    ok("editor at 360 x 640: one whole row of tiles can be seen, no word is cut, no sideways scroll", q.t >= 4 && q.side && q.seg, q); await t.ctx.close();
  },
  async later(b) {   // js/avatar-parts3.js is NOT loaded in the app (the server does not know the numbers yet). Here it is loaded by hand
    if (OLD) return;
    const { ctx, page, S } = await open(b); ok("later: the app does not load the new parts", await page.evaluate(() => !window.PN.parts3 && !document.querySelector('script[src*="avatar-parts3"]')));
    await page.addScriptTag({ url: "/js/avatar-parts3.js" }); await page.evaluate(() => window.AVATAR.loadMe(true)); await wait(page, 500);
    await page.evaluate(() => window.AVATAR.openEditor({ full: true })); await page.waitForSelector("#sheet-body .ave-tile", { timeout: 8000 }).catch(() => {}); await settle(page, 1200);
    const go = async (t, i) => { await page.evaluate((t) => document.querySelector('#sheet-body .ave-tab[data-t="' + t + '"]').click(), t); await settle(page, 800); if (i != null) { await page.evaluate(([k, i]) => document.querySelector('.ave-tile[data-k="' + k + '"][data-i="' + i + '"]').click(), [t.split("-")[1], i]); await settle(page, 700); } };
    await go("legs-bt", 7); await shot(page, "25-editor-trousers"); const a = await page.evaluate(() => ({ room: document.querySelector('.rm-seg [aria-checked="true"]').textContent, tabs: [...document.querySelectorAll(".ave-tab")].filter((x) => x.getClientRects().length).length, all: document.querySelectorAll(".ave-tab").length, art: document.querySelectorAll('.ave-tile[data-k="bt"] .ave-art svg').length }));
    await go("feet-so", 7); await go("uni-up", 34); await go("body-bo", 3); await go("seat-st", 1); await shot(page, "26-editor-wheelchair"); await js(page, ".ave-save"); await wait(page, 900);
    const sent = (S.calls.filter((c) => c[0] === "set_my_avatar").pop() || [0, {}])[1].p_spec || {};
    ok("later: trousers, shoes, body and wheelchair are in the rooms, and Spara sends them", a.room === "Kläder" && a.tabs === 7 && a.all === 30 && a.art >= 8 && sent.bt === 7 && sent.so === 7 && sent.up === 34 && sent.bo === 3 && sent.st === 1, [a, sent]); noErr(page, "later"); await ctx.close();
  },
  async store(b) {
    if (OLD) return;
    const { ctx, page } = await open(b, { init: () => { window.OLNU_STORE = true; try { localStorage.setItem("olnu.store", "1"); } catch (e) {} }, rpc: { my_avatar: () => ({ v: 1, spec: Object.assign({}, FACE.Anton, { hi: 1 }), seed: "1", facts: { r: 8, m: [] } }) } }); await prof(page, 1200);
    const r = await page.evaluate(() => { const n = (h) => h.replace(/\bav\d+\w*/g, "i"), me = window.AVATAR.me().spec, F = window.PN.figure; return { glass: /rgba\(220,240,255/.test(document.querySelector(".pf-hero .fig-f").innerHTML), normal: /rgba\(220,240,255/.test(F.svg(me, {})), dry: n(F.svg(me, { dry: 1 })) === n(F.svg(Object.assign({}, me, { hi: 0 }), { dry: 1 })) }; });
    ok("store: no beer glass in the hand of the figure (the normal build has one)", !r.glass && r.normal && r.dry, r);
    await page.evaluate(() => window.AVATAR.openEditor({ full: true })); await page.waitForSelector("#sheet-body .ave-tile", { timeout: 8000 }).catch(() => {}); await settle(page, 900); await page.evaluate(() => document.querySelector('#sheet-body .ave-tab[data-t="hand-hi"]').click()); await settle(page, 700);
    const hi = await page.evaluate(() => [...document.querySelectorAll('.ave-tile[data-k="hi"]')].filter((t) => t.getClientRects().length).map((t) => +t.getAttribute("data-i"))); ok("store: the editor does not offer a drink with alcohol, coffee and water stay", hi.length >= 9 && ![1, 2, 6, 11, 13, 14].some((i) => hi.includes(i)) && hi.includes(7) && hi.includes(16), hi); await ctx.close();
  },
  async speed(b) {
    if (OLD) return;
    const { ctx, page } = await open(b); await prof(page, 1200); const cdp = await ctx.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const t = await page.evaluate((F) => { const a = Object.values(F), d = document.createElement("div"); document.body.appendChild(d); const make = [], all = []; for (let i = 0; i < 60; i++) { const s = Object.assign({}, a[i % a.length], { uc: i % 20, up: i % 33 }), t0 = performance.now(), h = window.PN.figure.make(s, {}).html, t1 = performance.now(); d.innerHTML = h; d.firstChild.getBoundingClientRect(); make.push(t1 - t0); all.push(performance.now() - t0); } d.remove();
      const m = (x) => +x.slice(10).sort((p, q) => p - q)[25].toFixed(2); const t2 = performance.now(); for (let i = 0; i < 200; i++) window.PN.figure.svg(a[0], {}); return { make: m(make), all: m(all), again: +((performance.now() - t2) / 200).toFixed(3) }; }, FACE);
    const u = await page.evaluate((F) => { const d = document.createElement("div"); document.body.appendChild(d); const A = window.AVATAR, P = window.PN.figure, s = Object.values(F)[0], run = (h) => { const p = [], l = []; for (let i = 0; i < 24; i++) { const t0 = performance.now(); d.innerHTML = h; const t1 = performance.now(); d.getBoundingClientRect(); l.push(performance.now() - t1); p.push(t1 - t0); } const m = (x) => +x.sort((a, b) => a - b)[12].toFixed(2); return [m(p), m(l)]; };
      const r = { empty: run("<i></i>"), circle: run(A.svg(s, {})), figure: run(P.svg(s, {})), img: run('<img src="' + window.PN.figureUI.url(P.svg(s, {})) + '">') }; d.remove(); return r; }, FACE); console.log("speed, [read the text, lay out the page] in ms: nothing " + u.empty + " · round face " + u.circle + " · figure " + u.figure + " · figure as <img> " + u.img);
    console.log("speed (CPU 4x slower), ms in the middle: drawing " + t.make + ", drawing + on the page " + t.all + ", the same person again " + t.again);
    ok("speed: one figure is drawn in less than 4 ms on a slow phone, the same person again in less than 1 ms", t.make < 4 && t.again < 1, t); await ctx.close();
  }
};
(async () => {
  const b = WK ? await webkit.launch() : await chromium.launch({ executablePath: CHROME, args: ["--lang=sv-SE"] });
  for (const k of Object.keys(parts)) { if (ONLY.length && !ONLY.includes(k)) continue; try { await parts[k](b); } catch (e) { ok(k + ": the part runs", false, String(e && e.stack).slice(0, 500)); if (OLD) console.log("old", k, e.message); } }
  await b.close(); console.log("figure-pw: " + pass + " PASS, " + fail + " FAIL"); process.exit(fail ? 1 : 0);
})();
