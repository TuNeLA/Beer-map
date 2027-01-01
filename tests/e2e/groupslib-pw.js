// lane groupslib (1 Jan 2027): group pages, the first start with the 18+ question, a friend's link, Synlighet, the beer library.
// usage: node groupslib-pw.js <port> [scenes: age,group,call,vis,invite,lib] [wk]   Mocked server. Pictures: out/ui1-shots/gl-*.png
const { ctxFor, boot, wait, clickJS, settle } = require("./d2-helpers.js");
const pw = require("playwright"), ENV = require("./env.js");
const WK = process.argv.includes("wk"), ONLY = process.argv[3] && process.argv[3] !== "wk" ? process.argv[3].split(",") : null, DIR = ENV.OUT + "ui1-shots/";
require("fs").mkdirSync(DIR, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + (WK ? "[wk] " : "") + m, c || x === undefined ? "" : JSON.stringify(x).slice(0, 500)); };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const rpc = (page, map) => (watch(page), page).route(/rest\/v1\/rpc\/(\w+)/, (r) => { const fn = r.request().url().match(/rpc\/(\w+)/)[1]; if (!(fn in map)) return r.fallback(); let q = {}; try { q = JSON.parse(r.request().postData() || "{}"); } catch (e) {} return J(r, typeof map[fn] === "function" ? map[fn](q) : map[fn]); });
const iso = (m) => new Date(Date.now() + m * 60e3).toISOString();
const GID = "11111111-2222-3333-4444-555555555555";
const snap = async (page, n) => { await page.evaluate(() => document.querySelectorAll(".toast").forEach((t) => t.remove())); await page.screenshot({ path: DIR + "gl-" + n + (WK ? "-wk" : "") + ".png" }).catch(() => {}); };
const errs = [], watch = (page) => page.on("pageerror", (e) => errs.push(e.message));
const title = (page) => page.evaluate(() => document.getElementById("sheet-title").textContent);
const tapText = (page, sel, re) => page.evaluate(([s, r]) => { const e = [...document.querySelectorAll(s)].filter((x) => x.getClientRects().length).find((x) => new RegExp(r).test(x.textContent)); if (e) e.click(); return !!e; }, [sel, re]);
// the words that a person sees in a box
const words = (page, sel) => page.evaluate((s) => (document.querySelector(s) || {}).innerText || "", sel);
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2705}\u{274C}]/u;
// js/pnds.js swaps the phone emoji at most 250 ms after the text came (tests/unit/groupslib.test.mjs); a busy CI machine gets 2 s
const noEmoji = (page) => page.waitForFunction((r) => !new RegExp(r, "u").test((document.querySelector("#jn-wel") || {}).innerText || ""), EMOJI.source, { timeout: 2000 }).catch(() => {});
// one box of an element: [left, top, right, height], and how many lines its text has
const box = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(e); const ys = new Set([...g.getClientRects()].filter((x) => x.width > 1).map((x) => Math.round(x.top / 8))); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height), lines: ys.size, x: e.textContent.trim().slice(0, 40) }; }), sel);

const S = {
  /* ---------- the 18+ question on the first start ---------- */
  async age(b) {
    const start = async (h) => { const { ctx, page } = await ctxFor(b, { width: 390, height: h || 844 }, { clean: true, noSW: true }); let asked = null; await rpc(page, { safety_state: { v: 1, age_ok: null, terms_ver: 1, terms_at: null, store: "off", blocks: 0, notices: [] }, set_age_ok: (q) => { asked = q; return { age_ok: true }; } });
      await boot(page, { clean: true }); await page.waitForSelector("#intro-body .sf-age", { timeout: 20000 }); return { ctx, page, asked: () => asked }; };
    const go = (page) => page.locator("#intro-body .btn-amber").first().click({ timeout: 6000, force: true });   // force: Playwright will not tap a button with aria-disabled, a person does
    const Y = await (async () => { const a = await start(); const { page } = a, y = await page.evaluate(() => new Date().getFullYear());
      ok(await page.locator("#sf-age-year").getAttribute("inputmode") === "numeric" && !(await page.$("#intro-body select")) && (await page.$$(".sf-yr > i")).length === 4, "age: one field with the number keyboard, four boxes, no list of years");
      const t = await words(page, "#intro-body"); ok(!/18/.test(t), "age: no '18' on the screen before the answer", t);
      const bx = (await box(page, ".sf-yr > i")); ok(bx.length === 4 && bx.every((x) => x.h >= 48 && x.w >= 44), "age: the four boxes are 44 px or larger", bx);
      await snap(page, "age-1"); await go(page); ok(/Skriv året med fyra siffror/.test(await words(page, ".sf-age")), "age: a tap on the grey button says what is missing", await words(page, ".sf-age"));
      await page.click("#sf-age-year"); await page.keyboard.type(String(y - 12)); await wait(page, 400);
      ok(!(await page.$(".sf-ov")) && await page.evaluate(() => !localStorage.getItem("olnu.ageNo")), "age: a year alone decides nothing (before: the app closed for 24 hours)");
      await snap(page, "age-2"); await go(page); await wait(page, 400); const k = await words(page, ".sf-ov .sf-card");
      ok(/PintsNow är för vuxna/.test(k) && /Vi ses när du har fyllt 18/.test(k) && !/24|i morgon/.test(k), "age: too young = a kind page with no clock", k); await snap(page, "age-3-young"); await a.ctx.close(); return y; })();
    { const a = await start(640); const { page } = a;   // a small phone
      await page.click("#sf-age-year"); await page.keyboard.type("19a9"); ok(await page.inputValue("#sf-age-year") === "199", "age: only digits go in");
      await page.keyboard.type("0"); await wait(page, 300); const fo = await page.evaluate(() => { const a = document.activeElement, i = document.getElementById("sf-age-year"); return { on: a === i, a: a && a.tagName + "." + a.className, v: i && i.value }; }); ok(!fo.on && fo.v === "1990", "age: after four digits the keyboard goes away", fo);
      await go(page); await page.waitForFunction(() => localStorage.getItem("olnu.age18") === "1", null, { timeout: 5000 }).catch(() => {});
      ok(await page.evaluate(() => localStorage.getItem("olnu.age18") === "1" && (document.getElementById("intro").hidden || !document.querySelector("#intro-body .sf-age"))), "age: 1990 + the button = the next page with the same tap"); await a.ctx.close(); }
    { const a = await start(); const { page } = a; await page.click("#sf-age-year"); await page.keyboard.type(String(Y - 18)); await go(page); await wait(page, 300);
      const q = await box(page, ".sf-age-bd .btn"); ok(q.length === 2 && q[0].w === q[1].w && q.every((x) => x.h >= 44), "age: 18 this year = 'Har du fyllt år i år?' with two equal buttons", q); await snap(page, "age-4-birthday");
      await page.click('.sf-age-bd [data-bd="0"]'); await wait(page, 300); ok(!!(await page.$(".sf-ov .sf-kind")), "age: 'Nej, inte än' = the kind page"); await a.ctx.close(); }
  },

  /* ---------- the group page: where am I, no broken rows ---------- */
  async group(b) {
    const { ctx, page } = await ctxFor(b, { width: 390, height: 844 }, {});
    const K = ["aaaaaaaaaaaa", "bbbbbbbbbbbb"];
    await rpc(page, { chief_state: () => ({ v: 1, now: iso(0), is_chief: true, chief_k: K[0], chief_name: "Anton", chief_home: "Ludvika", can_request: true, used: 0, max: 6, next_at: iso(0), req: null, members: [{ k: K[0], name: "Anton", is_me: true, is_chief: true, chief: true }, { k: K[1], name: "Oskar", is_me: false, creator: true }] }) });
    await boot(page); await clickJS(page, "#btn-groups"); await wait(page, 1000); await clickJS(page, '.inv-tabs button[data-t="g"]'); await wait(page, 400);
    await page.evaluate(() => { const c = [...document.querySelectorAll(".glist .gcard, .glist .grp-hero, .glist li")].find((x) => /Ludvika/.test(x.textContent)), o = c && (c.querySelector(".grp-open, [data-open]") || c); if (o) o.click(); });
    await page.waitForSelector(".gpg .gpg-dots", { timeout: 20000 }); await wait(page, 1500);
    ok(await title(page) === "Ludvika Lager", "group: the first page has the name of the group", await title(page));
    await clickJS(page, ".gpg .gpg-plus"); await wait(page, 700);
    const names = () => page.evaluate(() => [...document.querySelectorAll(".gpg > .gpg-ph .gpg-ph-t")].filter((e) => e.getClientRects().length).map((e) => e.textContent));
    ok(await title(page) === "Ikväll" && (await names()).join() === "Ludvika Lager", "group: 'Ikväll' stands at the top, the group under it (two sheets had the same title)", [await title(page), await names()]);
    ok((await page.evaluate(() => [...document.querySelectorAll("#sheet-body *")].filter((e) => !e.children.length && e.getClientRects().length && e.textContent.trim() === "Ikväll").length)) === 0, "group: 'Ikväll' stands one time"); await snap(page, "group-ikvall");
    await clickJS(page, "#pn-back"); await wait(page, 700);
    ok(await title(page) === "Ludvika Lager", "group: back = the name of the group again", await title(page));
    await clickJS(page, ".gpg .gpg-dots"); await page.waitForSelector(".gpg .chief-req", { timeout: 9000 }).catch(() => {}); await wait(page, 900);
    ok(await title(page) === "Om gruppen", "group: 'Om gruppen' stands at the top", await title(page));
    const mute = (await box(page, ".gpg > .g-gmute"))[0], sw = (await box(page, ".gpg > .g-gmute .switch, .gpg > .g-gmute [role=switch]"))[0];
    ok(mute && mute.w > 300 && mute.h <= 96 && (!sw || sw.r <= mute.r), "group: 'Spelinbjudningar' is one row over the full width (was: one syllable on each line)", { mute, sw });
    const req = (await box(page, ".gpg .chief-req"))[0], card = (await box(page, ".gpg .chief-gi"))[0];
    ok(req && card && req.l >= card.l && req.r <= card.r && req.h >= 44 && req.h <= 64 && req.w > 250, "group: 'Begär lägesrapport' is one button inside its card", { req, card });
    const over = await page.evaluate(() => { const l = [...document.querySelectorAll(".gpg .chief-gi *")].filter((e) => e.getClientRects().length && !e.children.length && e.textContent.trim() && !e.closest(".chief-req")), q = document.querySelector(".gpg .chief-req").getBoundingClientRect(); return l.filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > q.top + 1 && r.top < q.bottom - 1 && r.right > q.left + 1 && r.left < q.right - 1; }).map((e) => e.textContent.trim().slice(0, 30)); });
    ok(!over.length, "group: no text under the button", over); await snap(page, "group-about");
    await tapText(page, "#sheet-body button, #sheet-body [role=button]", "Medlemmar"); await page.waitForSelector("#sheet-body .st-row.me", { timeout: 9000 }).catch(() => {}); await wait(page, 1200);
    const m = await page.evaluate(() => { const B = document.getElementById("sheet-body"), h = B.querySelector(".st-list").previousElementSibling, me = B.querySelector(".st-row.me"), c = B.querySelector(".st-row .f2-chip"), n = c && c.closest(".st-row").querySelector(".st-name");
      return { gap: Math.round(h.getBoundingClientRect().top - B.getBoundingClientRect().top), bg: getComputedStyle(me).backgroundColor, chip: c && Math.round(c.getBoundingClientRect().left - n.getBoundingClientRect().right), top: c && Math.round(Math.abs(c.getBoundingClientRect().top - n.getBoundingClientRect().top)), kids: [...B.children].map((e) => e.tagName + "." + e.className + " " + Math.round(e.getBoundingClientRect().height) + " " + getComputedStyle(e).display + " mt " + getComputedStyle(e).marginTop).slice(0, 5) }; });
    ok(m.gap <= 36, "members: no empty space over the list", m); ok(/, 0\)|transparent/.test(m.bg), "members: my own row has no tint (the word 'Du' says it)", m); if (m.chip !== null) ok(m.chip >= 0 && m.top < 12, "members: 'Vän' stands beside the name", m);
    await snap(page, "group-members"); await ctx.close();
  },

  /* ---------- the call-out ---------- */
  async call(b) {
    const { ctx, page } = await ctxFor(b, { width: 390, height: 844 }, {}); let sent = null;
    const R = () => ({ id: 77, name: "Oskar", body: "Alla till La Parma, quizen börjar 22!", place: "La Parma Pub & Restaurang", lat: 60.1503, lng: 15.1881, created_at: iso(-4), yes: 2 + (sent === "yes" ? 1 : 0), no: 0, maybe: 1, my_answer: sent, yes_names: ["Lisa", "Ida"].concat(sent === "yes" ? ["Anton"] : []), is_mine: false, group_id: GID, group_name: "Ludvika Lager" });
    await rpc(page, { my_rallies: () => [R()], answer_rally: (q) => { sent = q.p_answer; return R(); } });
    await boot(page); await page.waitForSelector("#rally [data-open]", { timeout: 15000 }).catch(() => {}); await page.evaluate(() => { const x = document.querySelector("#rally [data-open]"); if (x) x.click(); });
    await page.waitForSelector("#sheet-body .rl-answers", { timeout: 9000 }).catch(() => {}); await wait(page, 900);
    const a = await box(page, "#sheet-body .rl-ans"), amber = await page.evaluate(() => [...document.querySelectorAll("#sheet-body .btn-amber")].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()));
    ok(amber.join() === "Kommer", "call: one amber button, 'Kommer'", amber);
    ok(a.length === 3 && a[0].w > a[1].w * 1.9 && a[1].w === a[2].w && a[1].h === a[2].h && a.every((x) => x.h >= 44), "call: 'Kanske' and 'Kan inte' are equal", a);
    const t = await words(page, "#sheet-body"); ok(!EMOJI.test(t), "call: drawn icons, no emoji", t); ok((t.match(/\b2\b/g) || []).length === 1, "call: the number of people stands one time", t);
    ok((await page.$$("#sheet-body .rl-go .pnav")).length === 2 && (await page.$$("#sheet-body .rl-msg .pnav")).length === 1, "call: faces of who calls and who comes"); await snap(page, "call-1");
    await page.click("#sheet-body .rl-ans-yes"); await page.waitForFunction(() => /Du kommer/.test((document.querySelector("#sheet-body .rl-ans-yes") || {}).textContent || ""), null, { timeout: 8000 }).catch(() => {});
    ok(sent === "yes" && await page.evaluate(() => document.querySelector("#sheet-body .rl-ans-yes").getAttribute("aria-pressed") === "true"), "call: the tap answers and the button says 'Du kommer'", sent); await wait(page, 1600);   // the fresh names come after 0.8 s
    const go = await page.evaluate(() => ({ t: (document.querySelector("#sheet-body .rl-go") || {}).innerText, me: document.querySelectorAll("#sheet-body .rl-go .pnav-me").length, n: document.querySelectorAll("#sheet-body .rl-go .pnav").length })); ok(/3 på väg/.test(go.t) && /Lisa, Ida, du/.test(go.t) && !/Anton/.test(go.t) && go.me === 1 && go.n === 3, "call: I am 'du' among the people who come", go); await snap(page, "call-2"); await ctx.close();
  },

  /* ---------- who sees you ---------- */
  async vis(b) {
    const { ctx, page } = await ctxFor(b, { width: 390, height: 844 }, {}); watch(page); await boot(page);
    await page.evaluate(() => window.PNVIS.open()); await page.waitForSelector('.pn-vis-seg [data-vis="vanner"]', { timeout: 9000 }); await wait(page, 600);
    ok(/Mina grupper/.test(await words(page, '.pn-vis-seg [data-vis="vanner"]')), "vis: the choice is called 'Mina grupper'", await words(page, ".pn-vis-seg"));
    await clickJS(page, '.pn-vis-seg [data-vis="vanner"]'); await page.waitForFunction(() => /\(\d+\)/.test((document.querySelector(".pn-vis-note b") || {}).textContent || ""), null, { timeout: 8000 }).catch(() => {});
    const t = await words(page, ".pn-vis-note"); ok(/Ludvika Lager \(4\)/.test(t) && /ser din pin och ditt namn/.test(t) && /utan namn/.test(t), "vis: the names and sizes of the groups, and what others see", t); await snap(page, "vis"); await ctx.close();
  },

  /* ---------- a friend's link ---------- */
  async invite(b) {
    const faces = ["Oskar", "Lisa", "Ida", "Robban", "Nisse"].map((n, i) => ({ n, ute: i < 3 }));
    const R = { link_preview: (q) => q.p_kind === "join" ? { ok: true, kind: "join", name: "Ludvika Lager", members: 6, ute: 3, faces } : { ok: true, kind: "ev", title: "Pubquiz på La Parma", ev_kind: "quiz", place: "La Parma Pub & Restaurang", starts_at: iso(80), live: true, yes: 5, maybe: 2, from: "Lisa", faces: faces.slice(0, 3) },
      join_group: { id: GID, name: "Ludvika Lager", code: "ABC234" }, join_preview: { ok: true, name: "Ludvika Lager", members: 6, member: false, out: 3, faces: ["O", "L", "I", "R"] }, set_age_ok: { age_ok: true },
      ev_preview: { ok: true, token: "QWE234", title: "Pubquiz på La Parma", starts_at: iso(80), place: "La Parma Pub & Restaurang", yes: 5, maybe: 2, faces: ["L", "I", "O"], member: false, my_answer: "none", from: "Lisa" } };
    const { ctx, page } = await ctxFor(b, { width: 390, height: 844 }, { clean: true, noSW: true }); await rpc(page, R);   // noSW: in WebKit page.route does not see what goes through the service worker
    await page.goto(`http://127.0.0.1:${process.argv[2]}/?join=ABC234&by=Lisa`); await page.waitForFunction(() => /6 i gr?u?p?p?e?n?g?ä?n?g?e?t?/.test((document.querySelector(".jn-mem") || {}).textContent || ""), null, { timeout: 25000 }).catch(() => {}); await wait(page, 700);
    const big = await box(page, ".jn-big > .pnav"); ok(big.length === 4 && big[0].x === "L" && big.every((x) => x.w === 72), "invite: four faces at the top, the friend who invites is first", big);
    await noEmoji(page); const t = await words(page, "#jn-wel"); ok(!EMOJI.test(t), "invite: drawn icons, no emoji", t); ok(!/18/.test(t), "invite: no '18' before the question", t); ok(!/Oskar|Robban/.test(t), "invite: no names of members before the 18+ answer", t);
    const f = await page.evaluate(() => { const r = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : { top: 0, bottom: 0 }; }; return { sub: r(".jn-sub").bottom, out: r(".jl-facts .jn-ev-n").top, mem: r(".jl-facts .jn-mem").top, memB: r(".jl-facts .jn-mem").bottom, name: r(".jn-namebox").top }; });
    ok(Math.abs(f.out - f.mem) < 8 && f.out - f.sub < 40 && f.name - f.memB < 60, "invite: '3 ute nu' and '6 i gruppen' are one line, no empty space", f); await snap(page, "invite-1");
    await page.fill("#jn-name", "Nisse"); await page.click(".jn-joinbtn"); await page.waitForSelector("#sf-age-year", { state: "attached", timeout: 6000 }); await snap(page, "invite-2");
    await page.click("#sf-age-year"); await page.keyboard.type("1990"); await page.click(".jn-age-go"); await page.waitForSelector(".jn-donebox", { timeout: 15000 }).catch(() => {}); await wait(page, 700);
    await noEmoji(page); const d = await words(page, "#jn-wel"); ok(/Du är med i Ludvika Lager/.test(d) && /Oskar/.test(d) && !EMOJI.test(d), "invite: in the group after the year and one button; now the names show", d); await snap(page, "invite-3"); await ctx.close();
    const e = await ctxFor(b, { width: 390, height: 844 }, { clean: true, noSW: true }); await rpc(e.page, R); await e.page.goto(`http://127.0.0.1:${process.argv[2]}/?ev=QWE234&by=Lisa`); await e.page.waitForSelector(".jn-ev-t", { timeout: 25000 }).catch(() => {}); await wait(e.page, 900);
    const two = await box(e.page, ".jn-evyes, .jn-evmaybe"), et = (await noEmoji(e.page), await words(e.page, "#jn-wel")); ok(two.length === 2 && two[0].h === two[1].h && two[1].lines === 1, "invite: 'Jag hänger med' and 'Kanske' have one line and the same height", two);
    ok(!EMOJI.test(et) && /5 kommer · 2 kanske/.test(et), "invite: the event in one card, no emoji", et); await snap(e.page, "invite-4-event"); await e.ctx.close();
  },

  /* ---------- the beer library ---------- */
  async lib(b) {
    const { ctx, page } = await ctxFor(b, { width: 390, height: 844 }, {}); watch(page); let hold = true;
    await page.route(/images\.openfoodfacts\.org|data\/beer\/img\//, (r) => hold ? new Promise(() => {}) : r.fallback());
    await boot(page); await page.evaluate(() => window.BARSEARCH.open("beer")); await page.waitForSelector("#bs-beer [data-bl-go='breweries']", { timeout: 20000 }); await wait(page, 900); await snap(page, "lib-home");
    await clickJS(page, "#bs-beer [data-bl-go='breweries']"); await page.waitForSelector("#sheet-body .bl-brrow", { timeout: 15000 }); await wait(page, 1200);
    const rows = await page.evaluate(() => [...document.querySelectorAll("#sheet-body .bl-brrow")].slice(0, 9).map((e) => { const r = e.getBoundingClientRect(), p = e.querySelector(".bl-pic"), m = e.querySelector(".bl-m, .bl-row > span:not(.bl-pic)"), n = (m && (m.querySelector("b") || m)) || e, q = n.getBoundingClientRect(); return { h: Math.round(r.height), pic: p ? Math.round(p.getBoundingClientRect().width) : 0, nl: Math.round(q.left - r.left), nh: Math.round(q.height), x: e.textContent.trim().slice(0, 40) }; }));
    ok(rows.length === 9 && rows.every((x) => x.nh <= 44 && x.h >= 52 && x.h <= (x.nh > 24 ? 96 : 76)) && rows.filter((x) => x.nh <= 24).length >= 7, "lib: each brewery is one row, only a long name takes two lines (was: the name in a 44 px column, one syllable on each line)", rows);
    ok(rows.every((x) => x.pic === 44) && new Set(rows.map((x) => x.nl)).size === 1, "lib: a picture in each row, all names start at the same place", rows);
    const gl = await page.evaluate(() => [...document.querySelectorAll("#sheet-body .bl-brrow .bl-pic.ph")].slice(0, 6).map((e) => { const i = e.querySelector("img"); return { img: !!i, here: !!(i && i.complete && i.naturalWidth), wait: e.classList.contains("wait"), bg: getComputedStyle(e).backgroundColor }; })); ok(gl.some((x) => x.wait) && gl.every((x) => !x.img || x.here !== x.wait), "lib: a grey glass while the picture loads (never an empty white box)", gl); await snap(page, "lib-breweries"); hold = false;
    await page.evaluate(() => { PN.closeSheet(); window.BEERLIB.style("hefeweizen"); }); await page.waitForSelector("#sheet-body .bl-sh", { timeout: 9000 }); await wait(page, 700);
    const st = await words(page, "#sheet-body"); ok(!(await page.$("#sheet-body .bl-facts")) && (st.match(/% alkohol|Styrka/g) || []).length <= 1, "lib: a style page says each fact one time", st); await snap(page, "lib-style"); await ctx.close();
  }
};
(async () => {
  const b = WK ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: ENV.CHROME });
  for (const k of Object.keys(S)) { if (ONLY && !ONLY.includes(k)) continue; const t = Date.now(); try { await S[k](b); } catch (e) { ok(false, k + ": the scene stopped", String(e && e.message).slice(0, 300)); } console.log("  " + k + " " + ((Date.now() - t) / 1000).toFixed(1) + " s"); }
  ok(!errs.length, "no errors on the pages", errs); await b.close(); console.log(`groupslib: ${pass} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0);
})();
