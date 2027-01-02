// start-pw.js — lane start (1 Jan 2027, research R11-start 6.1 to 6.5): the first minutes of a new person. Mocked Supabase, stub map style.
// usage: node start-pw.js <port> [parts, comma list] [wk]     wk = WebKit, the iPhone engine. Pictures: out/ui1-shots/start-*.png
//   steps  the install steps follow the real Safari version, in all three places (guide, invite card, Inställningar), no jumping arrow
//   out    Messenger: "Öppna i Safari" first, plan B after 2.5 s, "Fortsätt här" = the name field; Snapchat = the name field at once
//   first  after the join: "Lisa är ute" + "Skåla med Lisa": one tap, one call, her card is open; nobody out = "Säg hej i gruppen"; rough pin = only the town
//   ask    after that first skål the home screen question comes (also for invited people); the old sheet never opens by itself
//   glass  the whole glass of an iPhone: only in the beta and only on the Home Screen; 0 px difference in a normal tab
// Old code (f2d233b2): each part fails.
const { H, launchOpts } = require("./map3-lib.js"); const { chromium, webkit } = require("playwright");
const WK = process.argv[4] === "wk", PORT = process.argv[2] || 8931, PARTS = (process.argv[3] || "steps,out,first,ask,glass").split(",");
const DIR = require("./env.js").OUT + "ui1-shots/"; require("fs").mkdirSync(DIR, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + (WK ? "[wk] " : "") + m + (c || x === undefined ? "" : " " + JSON.stringify(x).slice(0, 700))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) }).catch(() => {}), wait = (p, ms) => p.waitForTimeout(ms);
const IP = (ver, tail) => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${ver ? "Version/" + ver + " " : ""}Mobile/15E148${tail === undefined ? " Safari/604.1" : tail}`;
const S27 = IP("27.2"), S26 = IP("26.6"), S18 = IP("18.7"), CRIOS = IP("", " CriOS/141.0.7390.41 Safari/604.1").replace("18_7", "27_2"), MSG = IP("", " [FBAN/MessengerForiOS;FBAV/540.0;FBBV/1]"), SNAP = IP("", " Snapchat/13.50 (like Safari/8618)");
const GID = "11111111-2222-3333-4444-555555555555", PARMA = [60.15124, 15.18797], ago = (m) => new Date(Date.now() - m * 60e3).toISOString();
const SPEC = { Lisa: { v: 3, sk: 1, fs: 1, ey: 7, br: 5, mt: 0, hr: 5, hc: 3, up: 2, uc: 4, bg: 2, ms: 0, nl: 1 }, Oskar: { v: 3, sk: 3, fs: 2, ey: 0, br: 4, mt: 1, hr: 4, hc: 1, fh: 3, up: 1, uc: 2, bg: 0, ms: 0, nl: 1 }, Nisse: { v: 3, sk: 2, fs: 2, ey: 0, br: 6, mt: 0, hr: 3, hc: 2, fh: 2, up: 1, uc: 6, bg: 5, ms: 0, nl: 1 } };
const pin = (id, n, o) => Object.assign({ id, lat: PARMA[0], lng: PARMA[1], beer_count: 1, precise: true, snap: "bar", bar_id: "x-la-parma-ludvika", created_at: ago(200 - id), friend_name: n, is_friend: !!n, skal_count: 0, shared_groups: [{ id: GID, name: "Ludvika Lager" }] }, o);
const STYLE = { version: 8, name: "stub", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#3d4468" } }] };
const errs = [];

// o: { ua, q, beers (after the join), clean, init, vp }. calls = the names of the server functions that the page asked
async function open(b, o = {}) {
  const { ctx, page } = await H.ctxFor(b, o.vp || { width: 390, height: 844 }, { ua: o.ua || S27, clean: !!o.clean, install: !!o.clean, noSW: true, checkin: false });
  await ctx.addInitScript(() => { try { localStorage.setItem("olnu.logCons", "1"); } catch (e) {} });   // "Hjälp till?" is not a part of this test (release 26: not on the first day)
  if (o.init) await ctx.addInitScript(o.init);
  const calls = [], S = { joined: !o.clean }, nOut = o.beers ? o.beers.filter((x) => x.friend_name).length : 2, faces = ["Lisa", "Oskar", "Ida", "Robban"].map((n, i) => ({ n, ute: i < nOut }));
  const R = { poll_public: { pins: [], checkins: [], live_total: 0, bbox: null }, link_preview: { ok: true, kind: "join", name: "Ludvika Lager", members: 6, ute: nOut, faces }, join_preview: { ok: true, name: "Ludvika Lager", members: 6, member: false, out: nOut, faces: ["L", "O", "I", "R"] },
    join_group: () => { S.joined = true; return { id: GID, name: "Ludvika Lager", code: "ABC234" }; }, set_age_ok: { age_ok: true }, my_groups: () => S.joined ? [{ id: GID, name: "Ludvika Lager", code: "ABC234", member_count: 7, active_count: 2 }] : [],
    poll_v2: () => ({ v: 2, pins: S.joined ? o.beers || [] : [], checkins: [], bbox: [59, 14, 61, 17], live_total: 9, me: { beer_count: 0, other_count: 0, wait_seconds: 0 }, server_time: new Date().toISOString() }),
    skal_v2: (q) => { const p = (o.beers || []).find((x) => String(x.id) === String(q.p_pin)); if (p) { p.skal_count = 1; p.i_skaled = true; } return { skal_count: 1, already: false }; },
    avatars_for: { v: 1, people: Object.keys(SPEC).map((n) => ({ k: n === "Nisse" ? "me" : "ik-" + n.toLowerCase(), name: n, is_me: n === "Nisse", a: SPEC[n], r: 3, md: [] })) }, my_avatar: { v: 1, spec: SPEC.Nisse, seed: "5e3a91c2", facts: { r: 3, m: [] } },
    person_profile: { v: 1, known: true, name: "Lisa", key: "ik-lisa", fr: "friend", fid: 11, add: null, groups: [{ id: GID, name: "Ludvika Lager" }], dm: true, find_key: "f11", seed: "0b77aa10", a: SPEC.Lisa, r: 3, md: [] }, group_msgs: [], public_config: { v: 1, mapbox_token: WK ? "" : "pk.mapstubmapstubmapstubmapstub.stub" } };
  await page.route(/rest\/v1\/rpc\/(\w+)/, (r) => { const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let a = {}; try { a = JSON.parse(r.request().postData() || "{}"); } catch (e) {} calls.push([fn, a]); if (!(fn in R)) return r.fallback(); return J(r, typeof R[fn] === "function" ? R[fn](a) : R[fn]); });
  await page.route(/^https:\/\/(api|events)\.mapbox\.com\//, (r) => /\/styles\/v1\//.test(r.request().url()) ? J(r, STYLE) : r.fulfill({ status: 204, body: "" }));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
    const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    try { const x = await fetch("http://127.0.0.1:" + PORT + p + u.search); await r.fulfill({ status: x.status, body: Buffer.from(await x.arrayBuffer()), headers: { "content-type": x.headers.get("content-type") || "text/html" } }); } catch (e) { r.abort().catch(() => {}); }
  });
  page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message.slice(0, 200)); });
  const go = (q) => page.goto("https://tunela.github.io/Beer-map/" + (q || ""), { waitUntil: "domcontentloaded", timeout: 45000 });
  await go(o.q).catch(() => go(o.q)); return { ctx, page, calls, S, go, n: (fn) => calls.filter((c) => c[0] === fn).length };
}
const snap = async (page, n) => { await page.evaluate(() => document.querySelectorAll(".toast, #pnlog-note").forEach((t) => t.remove())); await page.screenshot({ path: DIR + "start-" + n + (WK ? "-wk" : "") + ".png" }).catch(() => {}); };
const text = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).map((e) => e.innerText.replace(/\s+/g, " ").trim()).join(" | "), sel);
const sees = (page, sel, ms) => page.waitForFunction((s) => [...document.querySelectorAll(s)].some((e) => e.getClientRects().length), sel, { timeout: ms || 15000 }).then(() => true, () => false);
const arrows = (page) => page.evaluate(() => [...document.querySelectorAll(".jn-arrow,.mn-inst-arrow,.guide-arrow")].filter((e) => e.getClientRects().length).length);
const ready = (page) => page.waitForFunction(() => window.PN && window.PN.s && window.PN.s.firstLoadDone && window.INSTALL1 && !document.getElementById("pn-splash"), null, { timeout: 45000 }).catch(() => console.log("start is late"));
const wide = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s + " *")].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + 0.5).length, sel);
// the invite page: name, "Jag hänger med", year, "Fortsätt"
async function join(page) {
  if (await sees(page, ".ga-stay", 1500)) await page.click(".ga-stay");
  await sees(page, "#jn-name", 25000); await page.waitForFunction(() => /\d/.test((document.querySelector(".jn-mem") || {}).textContent || ""), null, { timeout: 20000 }).catch(() => {});
  await page.fill("#jn-name", "Nisse"); await page.click(".jn-joinbtn"); await sees(page, ".jn-age", 8000);
  await page.click("#sf-age-year"); await page.keyboard.type("1990"); await page.click(".jn-age-go"); return sees(page, ".jn-donebox", 20000);
}
// the introduction after the invite page (release 26 leaves it out)
async function intro(page) { if (!await sees(page, "#intro-body .btn-amber", 1500)) return; await page.click("#intro-body .btn-amber"); if (await sees(page, "#intro-body .intro-later", 3000)) await page.click("#intro-body .intro-later"); }

const P = {
  /* ---------- 6.1 the steps ---------- */
  async steps(b) {
    for (const [n, ua, want] of [["27", S27, /till vänster om adressen/], ["26", S26, /till höger om adressen/], ["18", S18, /Dela nere i mitten/], ["chrome", CRIOS, /Dela vid adressen/]]) {
      const { ctx, page } = await open(b, { ua }); await ready(page); await page.evaluate(() => window.INSTALL1.show({ beer: true })); await sees(page, "#ux-inst .mn-inst-step"); await wait(page, 500);
      const t = await text(page, "#ux-inst"); ok(want.test(t) && /Lägg till på hemskärmen/.test(t), `steps: the guide on ${n} names the right button`, t); ok(await arrows(page) === 0 && await wide(page, "#ux-inst") === 0, `steps: ${n}: no jumping arrow, nothing wider than the phone`); await snap(page, "1-guide-" + n);
      if (n === "27") {
        ok(!/nere i mitten/.test(t) && !/10 sekunder/.test(t), "steps: 27: no word of a button that is not there, no '10 sekunder'", t); await page.evaluate(() => window.INSTALL1._close()); await wait(page, 400);
        await page.evaluate(() => PN.showInstallGuide()); await sees(page, "#sheet-body ol"); await wait(page, 700); const s = await text(page, "#sheet-body"); ok(want.test(s) && await arrows(page) === 0 && await wide(page, "#sheet") === 0, "steps: Inställningar has the same list, no arrow", s); await snap(page, "2-settings-27");
      }
      await ctx.close();
    }
    const { ctx, page } = await open(b, { clean: true, q: "?join=ABC234&by=Lisa" }); await join(page); await wait(page, 2500); await page.evaluate(() => { const d = document.querySelector(".jn-instfold"); if (d) d.open = true; });
    await page.waitForFunction(() => { const x = document.querySelector(".jn-iosprep"); return x && !x.disabled; }, null, { timeout: 15000 }).catch(() => {}); await page.click(".jn-iosprep").catch(() => {}); await wait(page, 500); await page.evaluate(() => { const d = document.querySelector(".jn-instfold"); if (d) { d.open = true; d.scrollIntoView({ block: "start" }); } }); await wait(page, 400);
    const t = await text(page, ".jn-instfold"); ok(/till vänster om adressen/.test(t) && /Namn och grupp följer med/.test(t) && !/nere i mitten/.test(t), "steps: the invite card has the same list, and says that name and group come along", t); ok(await arrows(page) === 0, "steps: the invite card has no arrow"); await snap(page, "3-invite-steps-27"); await ctx.close();
  },

  /* ---------- 6.3 out of Messenger ---------- */
  async out(b) {
    const { ctx, page, n } = await open(b, { ua: MSG, clean: true, q: "?join=ABC234&by=Lisa" }); await sees(page, ".jn-prev .jn-ev-n, .jl-facts", 25000); await wait(page, 1200);
    const a = await text(page, "#jn-wel"); ok(/Öppna i Safari/.test(a) && /Där kan du lägga appen på hemskärmen och få notiser/.test(a) && !await sees(page, "#jn-name", 300), "out: in Messenger the way to Safari stands first, no name field yet", a); await snap(page, "4-messenger");
    const size = await page.evaluate(() => [".ga-go", ".ga-stay"].map((s) => { const e = document.querySelector(s); return e ? e.offsetHeight : 0; })); ok(size[0] >= 56 && size[1] >= 44, "out: the big button is 56 px or more, the quiet one 44 px or more", size);
    await page.evaluate(() => { window.__left = []; window.U.leave = (l) => { window.__left.push(l); return true; }; }); await page.click(".ga-go").catch(() => {}); const s1 = await text(page, ".ga-st"); await wait(page, 2900);
    const left = await page.evaluate(() => window.__left); ok(left.length === 1 && /\/Beer-map\/\?join=ABC234&by=Lisa&src=saf$/.test(left[0] || ""), "out: one tap asks the phone once, with the invite and the friend's name in the link, and no key", left);
    const c = await text(page, ".ga-out"); ok(/Öppnar Safari/.test(s1) && /Safari öppnades inte\. Gör så här:/.test(c) && /Menyn i Messenger/.test(c) && /Kopiera länken/.test(c), "out: still here after 2.5 s = plan B with the copy button", [s1, c]); await snap(page, "5-messenger-plan-b");
    ok(n("join_group") === 0, "out: nobody has joined yet"); await page.click(".ga-stay").catch(() => {}); ok(await sees(page, "#jn-name", 2000) && await sees(page, ".jn-joinbtn", 2000) && !await sees(page, ".ga-go", 300), "out: 'Fortsätt här' = the name field as before"); await ctx.close();
    const s = await open(b, { ua: SNAP, clean: true, q: "?join=ABC234&by=Lisa" }); ok(await sees(s.page, "#jn-name", 25000) && !await sees(s.page, ".ga-go", 500), "out: Snapchat has no one-tap way: the name field at once"); await s.ctx.close();
    const i = await open(b, { ua: SNAP, clean: true, q: "?invite=1" }); await sees(i.page, "#jn-wel .ga-copy, #jn-wel .jn-iacopy", 25000); const it = await text(i.page, "#jn-wel"); ok(/Kopiera länken/.test(it) && /Menyn i Snapchat/.test(it) && !/öppnades inte/.test(it), "out: Snapchat, link to the app = the copy steps at once", it); await i.ctx.close();
  },

  /* ---------- 6.5 a friend right after the join, 6.4 then the question ---------- */
  async first(b) {
    const beers = [pin(101, "Lisa"), pin(102, "Oskar", { beer_count: 11 }), pin(201, null, { shared_groups: [] })];
    const { ctx, page, n } = await open(b, { clean: true, q: "?join=ABC234&by=Lisa", beers }); await join(page);
    const at = () => page.evaluate(() => { const e = document.querySelector(".jf"); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.top + document.querySelector("#jn-wel").scrollTop), Math.round(r.height)]; }), a = await at();
    await sees(page, ".jf-go", 9000); await wait(page, 900); const z = await at(), t = await text(page, ".jn-act"); ok(/Lisa och Oskar är ute/.test(t) && /Lisa är på La Parma/.test(t) && /Skåla med Lisa/.test(t), "first: after the join the page says who is out and where, and the big button is a skål", t); ok(a && z && a[1] >= 64 && Math.abs(a[1] - z[1]) <= 2, "first: the row stands there from the first moment (nothing jumps)", [a, z]);
    ok(!/\b11\b/.test(t) && !/Skåla med Oskar/.test(t), "first: no number of drinks; who has had 10 or more gets no skål", t); const amber = await page.evaluate(() => [...document.querySelectorAll(".jn-act .btn-amber")].filter((e) => e.getClientRects().length && !e.closest("details:not([open])")).map((e) => e.innerText.trim())); ok(amber.length === 1 && amber[0] === "Skåla med Lisa", "first: one amber button", amber);
    ok(await page.evaluate(() => { const b = document.querySelector(".jf-go"); if (!b) return false; const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), "first: the button is on the screen without a scroll"); await snap(page, "6-after-join");
    await page.click((await page.$(".jf-go")) ? ".jf-go" : ".jn-tomap").catch(() => {}); await intro(page); await page.waitForFunction(() => /Skålat/.test((document.querySelector("#sheet-body .fc-skal") || {}).textContent || ""), null, { timeout: 9000 }).catch(() => {}); await wait(page, 900);   // .jn-tomap: the old code, for the picture "before"
    const c = await text(page, "#sheet"); ok(/Lisa/.test(c) && /Skålat/.test(c) && n("skal_v2") + n("skal") === 1, "first: one tap = one skål, and her card is open with the answer", [c.slice(0, 200), n("skal_v2"), n("skal")]); await snap(page, "7-skal-card");
    if (PARTS.includes("ask")) await this.after(page, n); await ctx.close();
    const e = await open(b, { clean: true, q: "?join=ABC234&by=Lisa", beers: [] }); await join(e.page); await sees(e.page, ".jf-hi", 9000); await wait(e.page, 700); const et = await text(e.page, ".jn-act"); ok(/Ingen i Ludvika Lager är ute just nu\./.test(et) && /Säg hej i gruppen/.test(et), "first: nobody is out = the page says so, with a way to say hi", et); await snap(e.page, "8-nobody-out");
    await e.page.click(".jf-hi").catch(() => {}); await intro(e.page); await e.page.waitForFunction(() => (document.getElementById("chat-inp") || {}).value, null, { timeout: 9000 }).catch(() => {}); const v = await e.page.evaluate(() => (document.getElementById("chat-inp") || {}).value); await wait(e.page, 800);
    ok(v === "Hej! Nu är jag med." && e.n("post_group_msg") + e.n("send_group_msg") === 0, "first: the words stand in the chat field, and nothing is sent by itself", v); await snap(e.page, "9-say-hi"); await e.ctx.close();
    const r = await open(b, { clean: true, q: "?join=ABC234&by=Lisa", beers: [pin(101, "Lisa", { precise: false, snap: "area", bar_id: null })] }); await join(r.page); await sees(r.page, ".jf-go", 9000); const rt = await text(r.page, ".jf"); ok(/Lisa är ute Ute i Ludvika$/.test(rt) && !/Parma/.test(rt), "first: a rough pin says only the town, never a bar", rt); await r.ctx.close();
  },
  async after(page, n) {
    await page.evaluate(() => { const c = document.getElementById("sheet-close"); if (c) c.click(); }); if (await sees(page, ".sg-meet-no", 4000)) { await page.click(".sg-meet-no"); if (await sees(page, ".pn-loc-no", 15000)) await page.click(".pn-loc-no"); }   // release 26: "Bli vän med alla" and the place question come first, one at a time
    const small = await sees(page, "#i1-ask .i1-yes", 25000); await wait(page, 400); const s0 = await page.evaluate(() => { const e = document.getElementById("i1-ask"), r = e && e.getBoundingClientRect(), o = document.getElementById("btn-beer").getBoundingClientRect(); return { t: e ? e.innerText.replace(/\s+/g, " ").trim() : "", h: r && Math.round(r.height), full: !!document.getElementById("ux-inst"), free: !!r && r.bottom <= o.top, wide: !!r && (r.left < 0 || r.right > innerWidth) }; });
    ok(small && !s0.full && /^Få en notis när Ludvika Lager drar ut På iPhone går det bara från hemskärmen\. Inte nu Visa hur$/.test(s0.t) && s0.h < 220 && s0.free && !s0.wide, "ask: after the first skål a SMALL card comes over the map (start-f), the group is the reason; ÖL! is free", s0); await snap(page, "10a-ask-small");
    await page.evaluate(() => { const b = document.querySelector("#i1-ask .i1-yes"); if (b) b.click(); });
    const up = await sees(page, "#ux-inst .mn-inst-step", 25000); await wait(page, 600); const t = await text(page, "#ux-inst");
    ok(up && /Lägg PintsNow på hemskärmen/.test(t) && /Då får du en notis när Ludvika Lager drar ut/.test(t) && /till vänster om adressen/.test(t), "ask: 'Visa hur' opens the page with the steps, with the group as the reason", t || await page.evaluate(() => ({ q: PN.popq._state(), owed: localStorage.getItem("olnu.i1wait"), push: sessionStorage.getItem("pn.prompted"), focus: document.activeElement && document.activeElement.outerHTML.slice(0, 120) }))); ok(await page.evaluate(() => document.getElementById("sheet").hidden), "ask: one thing at a time, no sheet behind it"); await snap(page, "10-ask");
    await page.evaluate(() => { const s = document.querySelector("#ux-inst .mn-inst-skip"); if (s) s.click(); localStorage.setItem("olnu.intro", "1"); }); await wait(page, 500); await page.goto("https://tunela.github.io/Beer-map/", { waitUntil: "domcontentloaded", timeout: 45000 }); await ready(page); await wait(page, 9000);   // the old sheet came after 0.9 s, and js/calm.js can hold it for 4 s more
    const s = await page.evaluate(() => ({ sheet: !document.getElementById("sheet").hidden && (document.getElementById("sheet-title") || {}).textContent, guide: !!document.getElementById("ux-inst") })); ok(!s.sheet && !s.guide, "ask: the next start the same evening: no install sheet opens by itself", s); await snap(page, "11-next-start");
  },
  async ask() {},   // part of `first`: the question comes after that skål

  /* ---------- 6.2 the whole glass ---------- */
  async glass(b) {
    const vp = { width: 428, height: 879 }, home = (beta) => `Object.defineProperty(navigator, "standalone", { get: () => true }); Object.defineProperty(screen, "height", { get: () => 926 }); ${beta ? 'window.PN_BETA = "test";' : ""}`;
    const look = (page) => page.evaluate(() => { const c = document.documentElement.classList, d = document.querySelector(".dock").getBoundingClientRect(); return { full: c.contains("ios-full"), short: c.contains("ios-short"), h: document.documentElement.clientHeight, sh: document.documentElement.scrollHeight, ih: innerHeight, dock: Math.round(d.bottom) }; });
    const run = async (o) => { const x = await open(b, Object.assign({ vp }, o)); await ready(x.page); await wait(x.page, 1900); const r = await look(x.page); await x.ctx.close(); return r; };
    const tab = await run({ vp: { width: 390, height: 844 }, init: 'window.PN_BETA = "test";' }); ok(!tab.full && !tab.short && tab.h === 844 && tab.sh === 844 && tab.dock === 844, "glass: a normal tab: no class, 0 px difference", tab);
    const beta = await run({ init: home(true) }); ok(beta.full && beta.short && beta.dock === 879, "glass: beta, on the Home Screen: the page asks for the whole glass; this browser does not give it, so the first half stays", beta);
    const live = await run({ init: home(false) }); ok(!live.full && live.short, "glass: live: nothing new", live);
    // two pictures for the owner (a drawing of what the phone should do: this browser has no safe area): tonight's half, then the whole glass
    for (const [n, h, css] of [["12-glass-half", 879, ""], ["13-glass-whole", 926, ":root{--sab:34px !important}"]]) {
      const x = await open(b, { vp: { width: 428, height: h }, init: home(h === 926), beers: [pin(101, "Lisa"), pin(102, "Oskar")] }); await ready(x.page); if (css) await x.page.addStyleTag({ content: css }); await wait(x.page, 4500); await snap(x.page, n);
      if (h === 926) ok((await look(x.page)).dock === 926 && !(await look(x.page)).short, "glass: a page as high as the screen: the dock ends at the glass and the first half goes", await look(x.page)); await x.ctx.close();
    }
  }
};

(async () => {
  const b = await (WK ? webkit : chromium).launch(WK ? {} : launchOpts());
  for (const p of PARTS) { if (!P[p]) continue; try { await P[p](b); } catch (e) { ok(false, p + ": the part stopped", String(e && e.message).slice(0, 300)); } }
  ok(errs.length === 0, "no page errors", [...new Set(errs)]); await b.close(); console.log(`\nstart: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
