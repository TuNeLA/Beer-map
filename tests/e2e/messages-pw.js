// messages-pw.js — lane messages (1 Jan 2027, research T3; faults: gallery game-27, 28, 53-60, map-18, 20, bar-18, home-15): a short message never lies
// on a button or on the answers of an open card, a sheet or a game; one event is told in one place; a message about a friend has his face; the clock
// stands while the app is hidden. Mocked Supabase, 390 x 844 (and 360 x 640). js/msgs.js. The pure rules: tests/unit/messages.test.mjs.
// node messages-pw.js <port> [chromium|webkit] [parts: windows,moments,report,game,rows,rules]     pictures: out/ui1-shots/messages-*.png
const pw = require("playwright"), fs = require("fs"), E = require("./env.js"), H = require("./ds-helpers.js");
const { wait, GID } = H, ENG = process.argv[3] || "chromium", PARTS = process.argv[4] ? process.argv[4].split(",") : null, SHOTS = E.OUT + "ui1-shots/";
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 600)); };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const shot = (page, n) => page.screenshot({ path: SHOTS + "messages-" + (ENG === "chromium" ? "" : ENG + "-") + n + ".png" }).catch(() => {});
const until = (page, fn, arg, ms = 9000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 100 }).then(() => true, () => false);
const at = (min) => new Date(Date.now() + min * 60e3).toISOString();
// what the messages on the screen lie on: buttons, fields, links (not the map under them), and the title of the sheet
const look = (page) => page.evaluate(() => {
  const box = document.getElementById("toasts"), t = [...box.querySelectorAll(".toast")].filter((e) => e.offsetHeight), on = [];
  t.forEach((e) => { const r = e.getBoundingClientRect(); for (let x = r.left + 3; x < r.right; x += 9) for (let y = r.top + 2; y < r.bottom; y += 6) {
    const n = document.elementsFromPoint(x, y).filter((q) => !box.contains(q))[0], b = n && n.closest("button,a[href],input,textarea,select,[role=button]");
    if (b && !(n.closest(".chat-list") && n.closest(".av-pic,.cm-head,.cm-reacts")) && !(b.closest("#map") && !b.closest(".olnu-sheet,.leaflet-popup,.mapboxgl-popup")) && on.indexOf(b) < 0) on.push(b); } });
  const q = t[0] && t[0].getBoundingClientRect(), sh = document.getElementById("sheet"), ti = sh.hidden ? null : document.getElementById("sheet-title").getBoundingClientRect();
  return { n: t.length, text: t.map((e) => e.textContent.trim().slice(0, 60)), on: on.map((b) => (b.textContent.trim() || b.id || b.className).slice(0, 30)), top: q ? Math.round(q.top) : -1, bottom: q ? Math.round(q.bottom) : -1,
    title: !!(q && ti && q.bottom > ti.top + 2 && q.top < ti.bottom), vh: innerHeight, face: !!document.querySelector("#toasts .toast .msg-face"), icon: [...document.querySelectorAll("#toasts .pn-toast-i")].filter((i) => i.getClientRects().length).length };
});
const clear = (page) => page.evaluate(() => { document.querySelectorAll("#toasts .toast, .dl-cap, #pnlog-note").forEach((t) => t.remove()); });
// a message as the app sends one that may not wait (urgent: it also shows over a sheet when the waiting release holds the calm ones)
const say = async (page, t, o) => { await clear(page); await page.evaluate(([t, o]) => { o = Object.assign({ urgent: true, ms: 9000 }, o); if (o.btn) o.action = { label: o.btn, fn() {} }; PN.toast(t, o); }, [t, o || {}]); await until(page, () => !!document.querySelector("#toasts .toast")); await wait(page, 1100); await until(page, () => { const b = document.getElementById("toasts"); return !b.getAnimations || !b.getAnimations().length; }, null, 3000); return look(page); };
const close = async (page) => { await page.evaluate(() => { if (!document.getElementById("sheet").hidden) PN.closeSheet(); try { window.__map.closePopup(); } catch (e) {} }); await wait(page, 700); };
const ROWS = Array.from({ length: 16 }, (_, i) => '<button type="button" class="btn btn-block" style="margin:0 0 8px">Svar ' + (i + 1) + "</button>").join("");

const parts = {
  async windows(b) {
    for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) {
      const { ctx, page } = await H.ctxFor(b, vp), P = "[" + vp.width + "x" + vp.height + "] "; await H.boot(page); await clear(page);
      const dock = await page.evaluate(() => Math.min(document.getElementById("btn-beer").getBoundingClientRect().top, document.querySelector(".side-btn").getBoundingClientRect().top));
      let r = await say(page, "Ida: Är ni kvar på Pitchers?", { id: "dm-1", btn: "Svara" }); await shot(page, vp.width + "-map");
      ok(P + "the map: the message stands over the dock, on no button", r.n === 1 && r.on.length === 0 && r.bottom <= dock + 1 && r.top > vp.height * 0.4, { r, dock });
      ok(P + "a message from Ida has her face, and no 'i' beside it", r.face && r.icon === 0, r);
      // a card with buttons stands over the dock: the message stands above it
      await page.evaluate((h) => { const d = document.createElement("div"); d.id = "msg-t"; d.style.cssText = "position:fixed;left:12px;right:12px;bottom:" + (h + 4) + "px;height:90px;z-index:1003;background:#123"; d.innerHTML = '<button style="width:100%;height:90px">Ja</button>'; document.body.appendChild(d); }, vp.height - dock);
      r = await say(page, "Ida: Är ni kvar på Pitchers?", { id: "dm-1", btn: "Svara" }); ok(P + "a card with a button over the dock: the message stands above the card", r.on.length === 0 && r.top > 60, r); await page.evaluate(() => document.getElementById("msg-t").remove());
      // a sheet full of answers
      r = await say(page, "Lisa behöver skjuts från Pitchers till Ludvika", { btn: "Visa" }); const map = r.top;
      await page.evaluate((h) => PN.openSheet("Vem går hem först?", (x) => { x.innerHTML = h; }, { now: true }), ROWS); await wait(page, 1300); r = await look(page); await shot(page, vp.width + "-sheet");
      ok(P + "a sheet opens under a message: it goes to the free strip at the top, on no answer and not on the title", r.n === 1 && r.on.length === 0 && !r.title && r.top < 60 && r.bottom < map, { r, map });
      r = await say(page, "Det gick inte. Försök igen.", { err: true }); ok(P + "an error over a sheet full of answers lies on no button and not on the title", r.n === 1 && r.on.length === 0 && !r.title, r);
      await page.evaluate(() => { const s = document.getElementById("sheet-body"); s.scrollTop = 200; }); await wait(page, 500); const s2 = await look(page); ok(P + "you scroll the sheet: the message does not move", s2.top === r.top, [r.top, s2.top]);
      await close(page); await wait(page, 800); r = await look(page); ok(P + "the sheet is closed: the message stands over the dock again", r.n === 0 || (r.top > vp.height * 0.4 && r.on.length === 0), r);
      if (vp.width === 360) { await ctx.close(); continue; }
      // a chat (the sheet is as high as the screen), the settings, a question in the middle
      await page.evaluate((g) => window.SOCIAL.openChat({ id: g, name: "Ludvika Lager" }), GID); await until(page, () => !!document.querySelector("#sheet-body .chat-list")); await wait(page, 900);
      await page.evaluate(() => document.querySelectorAll("#sheet-body .chat-list > li").forEach((li) => { if (!li.querySelector(".av-pic")) { const f = document.createElement("i"); f.className = "av-pic"; f.setAttribute("role", "button"); li.querySelectorAll(".cm-name").forEach((n) => { n.classList.add("cm-tap"); n.setAttribute("role", "button"); }); f.style.cssText = "position:absolute;left:4px;bottom:0;width:36px;height:36px"; li.style.position = "relative"; li.appendChild(f); } }));   // every line with a face
      r = await say(page, "Lisa: Vi är på La Parma nu", { id: "dm-2", btn: "Svara" }); await shot(page, "chat"); ok("a chat: the message stands right under the top bar, on no button and not on the newest lines", r.n === 1 && r.on.length === 0 && r.top < 130, r); await close(page);
      await H.clickJS(page, "#btn-settings"); await wait(page, 1300); r = await say(page, "Det gick inte. Försök igen.", { err: true }); ok("Inställningar: on no button", r.n === 1 && r.on.length === 0, r); await close(page);
      await page.evaluate(() => { const d = document.createElement("div"); d.id = "msg-t"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.style.cssText = "position:fixed;inset:0;z-index:3200;background:rgba(0,0,0,.6);display:flex;align-items:flex-end"; d.innerHTML = '<div style="width:100%;padding:16px;background:#121a2a"><button style="width:100%;height:56px">Ja</button><button style="width:100%;height:56px;margin-top:8px">Nej</button></div>'; document.body.appendChild(d); });
      r = await say(page, "Kollar nätet igen.", {}); const seen = await page.evaluate(() => { const t = document.querySelector("#toasts .toast").getBoundingClientRect(), e = document.elementFromPoint(t.left + t.width / 2, t.top + t.height / 2); return !!(e && e.closest("#toasts")); });
      ok("a question over the screen (Ja / Nej): the message is in sight and lies on neither", r.on.length === 0 && seen, { r, seen }); await page.evaluate(() => document.getElementById("msg-t").remove()); await clear(page);
      // the card of a bar: it is a pop-up of the map, and the map above it is free
      await page.evaluate(() => window.__map.setView([60.15124, 15.18797], 17, { animate: false })); await wait(page, 800);
      const m = await page.evaluate(() => { let m = null; window.__map.eachLayer((l) => { const o = l.options && l.options.olnuC; if (o && o.bar && String(o.bar.id) === "x-la-parma-ludvika") m = l; }); if (m) m.fire("click"); return !!m; }); await until(page, () => document.body.classList.contains("barsheet-open"), null, 6000); await wait(page, 1200);
      r = await say(page, "Incheckad på La Parma Pub & Restaurang.", { ok: true }); await shot(page, "bar-card"); ok("the card of a bar: the message stands over the map above the card, on no button", m && r.n === 1 && r.on.length === 0 && r.top > 60 && r.bottom < vp.height * 0.45, { m, r });
      await ctx.close();
    }
  },

  async moments(b) {
    const ME = "aaaaaaaaaaaa", OS = "bbbbbbbbbbbb", LI = "cccccccccccc", SA = "dddddddddddd", N = { [ME]: "Anton", [OS]: "Oskar", [LI]: "Lisa", [SA]: "Sara" };
    const base = (o) => Object.assign({ group_id: GID, group_name: "Ludvika Lager", me: ME, asked: true, names: N, n_picks: 0, n_who: 4, picks: null, answer: null, mine: null, closes_at: at(50), night: at(400), q: "", phase: "open", opts: [] }, o);
    const vad = base({ id: 101, kind: "vad", q: "first_home", opts: Object.keys(N).map((v) => ({ v })) }), halv = base({ id: 102, kind: "halvtid", q: "last_home_t", opts: [{ v: "f01" }, { v: "01_02" }, { v: "e02" }] }), bord = base({ id: 103, kind: "bord", bar_name: "Pitchers", mission: 3 });
    let rounds = [vad]; const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { empty: true });
    await page.route(/rest\/v1\/rpc\/(after_flags_get|moments_poll)$/, (r) => J(r, /after_flags/.test(r.request().url()) ? { v: 1, flags: { moments: true, push_ev: false } } : { v: 1, on: true, rounds }));
    await H.boot(page);
    const said = await until(page, () => /Vem går hem först/.test((document.querySelector(".mo-chip") || {}).textContent || ""), null, 12000), a = await look(page); await shot(page, "chip");
    ok("Kvällens vad: the chip next to 'Ute' asks the question, and no message says the same", said && a.n === 0, { said, a });
    const c = await page.evaluate(() => { const e = document.querySelector(".mo-chip"), s = e && e.querySelector("span"), r = e && e.getBoundingClientRect(), eye = document.getElementById("pn-ghost").getBoundingClientRect(); return e ? { h: r.height, cut: !!s && s.scrollHeight > s.clientHeight + 2, free: r.right <= eye.left } : null; });
    ok("… the question is whole, 44 px high or more, and free of the buttons at the right", c && !c.cut && c.h >= 44 && c.free, c);
    ok("… and after 7 s the chip has its short word again", await until(page, () => /^\s*Kvällens vad\s*$/.test((document.querySelector(".mo-chip") || {}).textContent || ""), null, 12000));
    await page.evaluate(() => window.MOMENTS.open(101)); await wait(page, 900); let r = await look(page); ok("the card is open: no message lies on the answers", r.n === 0 && await page.evaluate(() => document.querySelectorAll(".mo-opt").length === 4), r);
    rounds = [vad, halv, bord]; await page.evaluate(() => window.MOMENTS.poll()); await wait(page, 900); await page.evaluate(() => window.MOMENTS.open(102)); await wait(page, 900); r = await look(page); await shot(page, "halvtid"); ok("Halvtid and Uppdrag come at the same time: no message on the three answers", r.n === 0, r);
    await close(page); await clear(page);
    // the result of my bet: a message on the map, and it goes when the card itself is opened
    const mine = Object.assign({}, vad, { mine: LI, n_picks: 1, picks: [{ k: ME, pick: LI }] }); rounds = [mine]; await page.evaluate(() => window.MOMENTS.poll()); await wait(page, 500);
    rounds = [Object.assign({}, mine, { phase: "settled", answer: { v: LI }, picks: [{ k: ME, pick: LI, right: true }] })]; await page.evaluate(() => window.MOMENTS.poll()); const got = await until(page, () => /hade rätt i Kvällens vad/.test(document.getElementById("toasts").textContent), null, 5000);
    await page.evaluate(() => window.MOMENTS.open(101)); await wait(page, 1100); r = await look(page); ok("'Du hade rätt' shows on the map, and goes when its card is opened", got && r.n === 0, { got, r });
    await ctx.close();
  },

  async report(b) {
    const rq = (id) => ({ id, group_id: GID, group_name: "Ludvika Lager", by: "Oskar", created_at: at(-2), ends_at: at(8), late_until: at(58), members: 6, n: 2, answered: 2, needed: 5, mine: false, done: false, by_me: false, photos: [], answers: [] });
    let list = [rq(9)]; const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }); await ctx.addInitScript(() => { window.__t = []; document.addEventListener("DOMContentLoaded", () => new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.classList && n.classList.contains("toast")) window.__t.push(n.textContent); }))).observe(document.getElementById("toasts"), { childList: true })); });
    await page.route(/rest\/v1\/rpc\/my_status$/, (r) => J(r, list)); await H.boot(page); await until(page, () => { const e = document.getElementById("chief-banner"); return !!e && !e.hidden; }, null, 12000); await wait(page, 1500);
    const f = await page.evaluate(() => { const q = (s) => { const e = document.querySelector(s); return e && e.getClientRects().length ? e.getBoundingClientRect() : null; }, b = q("#chief-banner"), hit = (r) => !!(r && b && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top);
      return { b: b && [Math.round(b.top), Math.round(b.bottom)], over: ["#btn-other", "#other-wrap button", "#btn-locate", "#btn-3d", ".pn-3d", "#btn-beer"].filter((s) => hit(q(s))), chip: !!document.querySelector(".hx-chief"), said: window.__t.filter((t) => /Oskar/.test(t)).length, emoji: /\p{Extended_Pictographic}/u.test(document.getElementById("chief-banner").textContent), face: !!document.querySelector("#chief-banner .msg-face"), go: q("#chief-banner [data-shoot]") && q("#chief-banner [data-shoot]").height }; });
    await shot(page, "report"); ok("the report of the chief: ONE place (the banner), no chip and no message beside it", f.b && !f.chip && f.said === 0, f); ok("… it lies on no button of the map; the face of Oskar, no emoji, a button of 44 px", f.over.length === 0 && f.face && !f.emoji && f.go >= 44, f);
    const line = await page.evaluate(() => document.querySelector("#chief-banner .cb-txt").textContent); ok("… who wants what, one line each (it was three lines): 'Oskar vill se läget'", /^Oskar vill se läget/.test(line) && f.b[1] - f.b[0] <= 72, { line, b: f.b });
    // a fun card waits while a friend asks for something; the care card ("Kolla till Oskar") does not wait and is not hidden
    await until(page, () => !window.PNDS_UX40.busy(), null, 9000); const cap = () => page.evaluate(() => { const e = document.querySelector("#dl-cap.dl-in"); return e ? [e.textContent, +getComputedStyle(e).opacity] : null; });
    await page.evaluate(() => window.DELIGHT.caption({ text: "Visste du att kartan har hus?", ms: 6000 })); await wait(page, 1200); const fun = await cap();
    await page.evaluate(() => window.DELIGHT.caption({ text: "Oskar har druckit mycket. Kan någon kolla läget?", cls: "af-med-cap", ms: 6000 })); await wait(page, 1200); const care = await cap();
    ok("… a fun card waits while the report stands there, the care card does not", !/Visste du/.test(String(fun)) && /kollar? läget/.test(String(care)) && care[1] > 0.9, { fun, care });
    await page.evaluate(() => window.DELIGHT.caption({ text: "Lisa har druckit mycket. Kan någon kolla läget?", cls: "af-med-cap", ms: 6000 })); await wait(page, 500); const two = await cap();
    const note = await page.evaluate(() => { const n = document.createElement("div"); n.id = "pnlog-note"; n.className = "pnlog-note mn-note"; n.textContent = "Under betan sparar vi din position."; const o = document.getElementById("pnlog-note"); if (o) o.remove(); document.body.appendChild(n); const on = n.getClientRects().length; document.getElementById("dl-cap").classList.remove("dl-in"); const off = n.getClientRects().length; n.remove(); return { on, off }; });
    ok("… a second care card does not push the first one away, and the beta notice in the same place makes room for it", care && two && two[0] === care[0] && note.on === 0 && note.off > 0, { care, two, note }); await clear(page);
    await page.evaluate(() => document.querySelector("#chief-banner [data-hide]").click()); ok("… hidden with the cross: the chip next to 'Ute' is the way back", await until(page, () => document.getElementById("chief-banner").hidden && !!document.querySelector(".hx-chief"), null, 4000));
    await page.evaluate((h) => PN.openSheet("Lista", (x) => { x.innerHTML = h; }, { now: true }), ROWS); await wait(page, 900); list = [rq(10)]; await page.evaluate(() => window.CHIEF.onAuthed());   // a poll now
    const over = await until(page, () => /Oskar/.test(document.getElementById("toasts").textContent), null, 9000); await wait(page, 700); const r = await look(page); await shot(page, "report-sheet"); ok("a sheet lies over the banner: a message says it, with a face, on no button", over && r.face && r.on.length === 0, { over, r });
    await ctx.close();
  },

  async game(b) {
    const P = (k, name, o) => Object.assign({ k, name, is_host: k === "a", status: "in", in_game: true, score: 0, wins: 0, is_me: k === "a", done: false, need: false, on: true }, o);
    let v = { v: 1, now: new Date().toISOString(), id: "9a170000-0000-4000-8000-0000000005b4", code: "WXYZ", game: "flocken", phase: "write", round: 1, step: 0, game_no: 1, opts: {}, group_id: GID, closed: false, host_k: "a", host_name: "Anton", host_away: false, pub: { rk: "ans:1", prompt: "Ett husdjur?", rounds: 7 }, priv: {}, reqs: [], max: 16,
      me: { k: "a", name: "Anton", is_host: true, status: "in", in_game: true, score: 0, wins: 0, can_host: true }, players: [P("a", "Anton", { done: true }), P("l", "Lisa", { done: true, need: true }), P("o", "Oskar", { need: true }), P("n", "Nisse", { done: true, need: true })] };
    const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { ua: "ios" });
    await page.route(/rest\/v1\/rpc\/(party_mine|party_group|party_state|party_act)\b/, (r) => { const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let q = {}; try { q = JSON.parse(r.request().postData() || "{}"); } catch (e) {} return J(r, /mine|group/.test(fn) ? { room: null } : fn === "party_state" && q.p_v === v.v ? { same: true, v: v.v } : v); });
    await H.boot(page); await page.evaluate((id) => window.PARTY.open({ room: id }), v.id); await until(page, () => !!document.querySelector("#pt .pt-main")); await wait(page, 1200); await clear(page);
    await page.evaluate(() => { const e = [...document.querySelectorAll("#pt button")].find((x) => /Visa svaren|Visa ändå/.test(x.textContent)); if (e) e.click(); }); const got = await until(page, () => /har inte svarat/.test(document.getElementById("toasts").textContent + document.querySelector("#pt").textContent), null, 5000); await wait(page, 700);   // the waiting release writes it as a quiet line over the button (party-flocken.js)
    let r = await look(page); await shot(page, "flocken-wait"); ok("Flocken: 'Tryck igen för att visa ändå' does not lie on the button that you press again", got && r.n <= 1 && r.on.length === 0, { got, r });
    await clear(page); v = Object.assign({}, v, { v: 2, phase: "score", pub: { rk: null, prompt: "En siffra?", rounds: 7, why: "tie", herd: null, cow_new: true, cow_k: "n", cow_name: "Nisse", merges: 0, groups: [{ a: "7", n: 2, who: [{ k: "a", name: "Anton" }, { k: "l", name: "Lisa" }] }, { a: "8", n: 1, who: [{ k: "o", name: "Oskar" }] }, { a: "Nio", n: 1, who: [{ k: "n", name: "Nisse" }] }] } });
    await until(page, () => /Nästa fråga/.test(document.getElementById("pt").textContent), null, 12000); await wait(page, 2500); r = await say(page, "Skärmen kan somna. Sätt Autolås på Aldrig medan ni spelar.", {}); await shot(page, "flocken-result"); ok("Flocken, the result: a message lies on no button ('Nästa fråga', the faces, 'Slå ihop')", r.n === 1 && r.on.length === 0, r);
    await ctx.close();
  },

  async rows(b) {
    const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }, { rally: true }); await H.boot(page); await until(page, () => { const e = document.getElementById("rally"); return !!e && !e.hidden; }, null, 12000); await wait(page, 600);
    const c = await page.evaluate(() => { const e = document.getElementById("rally"), b = e.querySelector(".rl-txt b"), s = e.querySelector(".rl-txt small"), r = e.getBoundingClientRect(), y = [...e.querySelectorAll("button")].filter((x) => x.getClientRects().length); return { t: e.textContent, emoji: /\p{Extended_Pictographic}/u.test(e.textContent), face: !!e.querySelector(".msg-face"), lines: b && Math.round(b.getBoundingClientRect().height / 18), cut: !!b && b.scrollHeight > b.clientHeight + 2, h: r.height, inside: !!s && s.getBoundingClientRect().bottom <= r.bottom, sub: s && s.textContent, small: y.filter((x) => x.offsetHeight < 44 || x.offsetWidth < 44).length, n: y.length }; });
    await shot(page, "call-out"); ok("a call-out: the face of the friend, his words are whole (the time stands last), who and how many come below, no emoji, the place once", c.face && !c.emoji && !c.cut && c.lines <= 3 && c.inside && /^Oskar · \d/.test(c.sub || "") && (c.t.match(/La Parma/g) || []).length === 1 && c.h <= 90, c); ok("… its buttons (read, Kommer, hide) are 44 px or more", c.n === 3 && c.small === 0, c);
    await ctx.close();
    // Skåltimmen and the film stand over the dock in the same look as the report of the chief (js/msgs.js sign())
    const hour = { id: 501, group_id: GID, group_name: "Ludvika Lager", auto: true, by_me: false, by: null, created_at: at(-1), ends_at: at(2), late_until: at(59), mine: false, done: false, needed: 5, posted: 3, posts: [], missing: [] };
    const two = await H.ctxFor(b, { width: 390, height: 844 }), pg = two.page; await pg.route(/rest\/v1\/rpc\/skal_poll$/, (r) => J(r, { v: 1, now: new Date().toISOString(), hours: [hour], fired: [] }));
    await pg.route(/rest\/v1\/rpc\/film_poll$/, (r) => J(r, { v: 1, now: new Date().toISOString(), groups: [], rolls: [{ group_id: GID, group_name: "Ludvika Lager", night: "2026-12-31", n: 14 }] }));
    await H.boot(pg); const row = (sel) => pg.evaluate((sel) => { const e = document.querySelector(sel); if (!e || e.hidden || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(), y = [...e.querySelectorAll("button")].filter((x) => x.getClientRects().length), cs = getComputedStyle(e);
      const over = ["#btn-other", "#other-wrap button", "#btn-locate", ".pn-3d", "#btn-3d", "#btn-beer"].filter((q) => { const o = document.querySelector(q), z = o && o.getClientRects().length && o.getBoundingClientRect(); return z && z.left < r.right && z.right > r.left && z.top < r.bottom && z.bottom > r.top; });
      return { t: e.textContent, emoji: /\p{Extended_Pictographic}/u.test(e.textContent), icon: !!e.querySelector(".sg-i svg"), go: (e.querySelector(".sg-go") || {}).textContent, n: y.length, small: y.filter((x) => x.offsetHeight < 44 || x.offsetWidth < 44).length, over, h: r.height, look: [cs.backgroundColor, cs.borderRadius, Math.round(innerHeight - r.bottom)].join(" "),
        cut: [...e.querySelectorAll(".sg-t b, .sg-t span")].filter((q) => q.getClientRects().length && q.scrollHeight > q.clientHeight + 2).map((q) => q.textContent), chip: !!document.querySelector(".hx-skal") }; }, sel);
    await until(pg, () => { const e = document.getElementById("sk-banner"); return !!e && !e.hidden; }, null, 12000); await wait(pg, 1500); const k = await row("#sk-banner"); await shot(pg, "skal");
    ok("Skåltimmen: one calm row (a drawn icon, no emoji, the time on the ONE amber button, nothing cut, 44 px, on no button of the map)", k && k.icon && !k.emoji && /\d:\d\d/.test(k.go) && k.n === 3 && !k.small && !k.cut.length && !k.over.length && k.h <= 92, k); ok("… and no chip that says the same beside it", k && !k.chip, k);
    // safety: the card "Oskar är på 10+. Någon som kollar läget?" was invisible while this row stood there (polish2.css hid every card under it)
    await pg.evaluate(() => window.DELIGHT.caption({ text: "Oskar har druckit mycket. Kan någon kolla läget?", cls: "af-med-cap", ms: 6000 })); const seen = await until(pg, () => { const e = document.querySelector("#dl-cap.af-med-cap.dl-in"); return !!e && +getComputedStyle(e).opacity > 0.9 && !document.getElementById("sk-banner").hidden; }, null, 7000);
    await shot(pg, "skal-care"); ok("… the care card is in sight while the row stands there", seen, await pg.evaluate(() => { const e = document.getElementById("dl-cap"); return e ? [e.className, getComputedStyle(e).opacity] : null; }));
    const g = await pg.evaluate(() => { const d = document.createElement("div"); d.innerHTML = "<button><b>Skåltimmen! 3 min – visa var ni är</b><span></span></button><button>Visa</button><button>x</button>"; window.PN.msgs.sign(d, "cheers", "camera", "Ludvika Lager", "Oskar"); return { face: !!d.querySelector(".msg-face"), icon: !!d.querySelector(".sg-i"), t: [...d.querySelector(".sg-t").children].map((e) => e.textContent) }; });
    ok("… a friend started it: his face in place of the icon; one short line, then what to do and the group", g.face && !g.icon && g.t.join("|") === "Skåltimmen! 3 min|visa var ni är · Ludvika Lager", g);
    await pg.evaluate(() => document.querySelector("#sk-banner [data-hide]").click()); ok("… hidden with the cross: the chip next to 'Ute' is the way back", await until(pg, () => document.getElementById("sk-banner").hidden && !!document.querySelector(".hx-skal"), null, 4000));
    await until(pg, () => { const e = document.getElementById("fm-banner"); return !!e && !e.hidden; }, null, 12000); await wait(pg, 400); const f = await row("#fm-banner"); await shot(pg, "film"); ok("the film: the same look, the same place", f && f.icon && !f.emoji && f.n === 3 && !f.small && !f.cut.length && !f.over.length && f.look === k.look, { f, k }); await two.ctx.close();
  },

  async rules(b) {
    const { ctx, page } = await H.ctxFor(b, { width: 390, height: 844 }); await H.boot(page); await clear(page);
    // the clock stands while the app is hidden
    const hide = (on) => page.evaluate((on) => { Object.defineProperty(document, "hidden", { configurable: true, get: () => on }); document.dispatchEvent(new Event("visibilitychange")); }, on);
    await page.evaluate(() => PN.toast("Oskar: var är ni?", { urgent: true, ms: 2000, exact: true })); await hide(true); await wait(page, 3200); const kept = await page.evaluate(() => document.querySelectorAll("#toasts .toast").length); await hide(false);
    const gone = await until(page, () => !document.querySelector("#toasts .toast"), null, 5000); ok("the phone is locked for 3 s: a 2 s message is still there when you come back, and goes after", kept === 1 && gone, { kept, gone });
    // how long: by the words
    const ms = await page.evaluate(() => { const a = PN.toast("Ett två tre", { urgent: true, ms: 1000 }), x = a._olnuT.opts.ms; a.remove(); const c = PN.toast("Nu har alla i gruppen svarat så ni kan gå vidare till nästa krog om ni vill", { urgent: true, ms: 1000 }), y = c._olnuT.opts.ms; c.remove(); return [x, y]; }); ok("3 words stay 4 s, 16 words stay longer", ms[0] === 4000 && ms[1] >= 6000, ms);
    // gone: 'Ingen data här … Bli först!', KAOS as a message, how much other people drink
    const no = await page.evaluate(() => { PN.toast("Ingen data här ikväll än: ingen har tryckt ÖL! i närheten.", { id: "pn-nodata" }); const a = document.querySelectorAll("#toasts .toast").length, src = PN.streakAlerts.toString() + PN.evalChaos.toString(); return { a, kaos: /chaos-toast/.test(src) }; }); ok("no 'Ingen data här' and no KAOS message (the map card and the KAOS row say it)", no.a === 0 && !no.kaos, no);
    const other = await page.evaluate(() => { const S = PN.s, keep = S.beers, f = (n) => [{ id: 1, friend_name: "Ida", beer_count: n, lat: 60.15, lng: 15.18 }, { id: 2, beer_count: n, lat: 60.15, lng: 15.18 }]; S.beers = f(4); PN.streakAlerts(); S.beers = f(5); PN.streakAlerts(); const five = document.querySelectorAll("#toasts .toast").length; S.beers = f(10); PN.streakAlerts(); const ten = [...document.querySelectorAll("#toasts .toast")].map((x) => x.className); S.beers = keep; return { five, ten }; });
    ok("a friend's 5th beer is no message; at 10 there is ONE (care), and none for a stranger", other.five === 0 && other.ten.length === 1 && /med/.test(other.ten[0]), other); await clear(page);
    // walk home = quiet
    const walk = await page.evaluate(() => { PN.popq._reset(); PN.popq._idle(60000); const a = PN.popq.allowed("social"), m = window.HEMFOLJ._mine; window.HEMFOLJ._mine = () => ({ live: true }); const o = { free: a, social: PN.popq.allowed("social"), tip: PN.popq.allowed("tip"), live: PN.popq.allowed("live"), mine: PN.popq.allowed("mine"), safety: PN.popq.allowed("safety") }; window.HEMFOLJ._mine = m; return o; });
    ok("I walk home: no social line, no tip, no game invite; my own result and safety pass", walk.free && !walk.social && !walk.tip && !walk.live && walk.mine && walk.safety, walk);
    // "Befordrad!" (js/medals.js) had a line of its own and came over everything; it asks the one gate now
    await page.evaluate(() => { PN.popq._reset(); PN.popq._idle(60000); window.__mine = HEMFOLJ._mine; HEMFOLJ._mine = () => ({ live: true }); MEDALS.levelUp("Fänrik Fatöl", "Löjtnant Lager", 43); }); await wait(page, 4200);   // it has a delay of 2.6 s
    const early = await page.evaluate(() => !!document.querySelector(".mx-level .mx-card")); await page.evaluate(() => { HEMFOLJ._mine = window.__mine; PN.popq._reset(); PN.popq._idle(60000); });
    ok("'Befordrad!' waits while I walk home, and comes when the map is calm again", !early && await until(page, () => !!document.querySelector(".mx-level .mx-card"), null, 8000), { early });
    await ctx.close();
  },
};

(async () => {
  const browser = await (ENG === "chromium" ? pw.chromium.launch({ executablePath: E.CHROME }) : pw[ENG].launch());
  for (const k of Object.keys(parts)) { if (PARTS && !PARTS.includes(k)) continue; const t = Date.now(); try { await parts[k](browser); } catch (e) { ok("part " + k + " runs to its end", false, String(e && e.message).slice(0, 300)); } console.log("  " + k + " " + Math.round((Date.now() - t) / 1000) + " s"); }
  await browser.close(); console.log("messages-pw [" + ENG + "]: " + pass + " pass, " + fail + " fail"); process.exit(fail ? 1 : 0);
})();
