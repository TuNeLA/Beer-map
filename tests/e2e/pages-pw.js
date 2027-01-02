// pages-pw.js — lane pages (1 Jan 2027): the morning report, my own morning, the year story, medals, passport, top lists, the trail, bingo, agent.
// Mocked Supabase, raster map (no token). usage: node pages-pw.js <port> [parts, comma list] [wk = WebKit]   pictures: out/ui1-shots/pages-<name>.png
//   report   trust: no page has a name with a time or a place; whole people, nothing cut (390, 360 and 320 px wide, 568 px high); the picture has no name
//   mine     "Din egen kväll" opens my own pages: my times stand there, no picture to share; Android back closes
//   year     Ditt 2026: full screen, no emoji, no English name, no count of beers (lane rewards, R9 C10), also not on the picture; the picture reads a real "no" from the phone
//   paper    Bakisrapporten: no line two times, no count of beers; who is not home yet comes first, alone
//   trail    Kvällens spår, bingo, agent: rounded surfaces, own icons, real faces, no text under 12 px
//   lists    locked medals can be read (contrast), stamps keep their words whole, the town list is not cut, the promotion card has no emoji
const H = require("./d2-helpers.js"), { chromium, webkit } = require("playwright"), fs = require("fs"), path = require("path"), { OUT, CHROME } = require("./env.js");
const ONLY = (process.argv[3] || "").split(",").filter(Boolean), WK = process.argv[4] === "wk", DIR = path.join(OUT, "ui1-shots"), GID = "11111111-2222-3333-4444-555555555555"; fs.mkdirSync(DIR, { recursive: true });
let pass = 0, fail = 0;
const ok = (m, c, x) => { console.log((c ? "PASS " : "FAIL ") + (WK ? "[wk] " : "") + m + (c || x === undefined ? "" : " " + JSON.stringify(x).slice(0, 900))); c ? pass++ : fail++; };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) }), { wait } = H;
const NAMES = ["Anton", "Oskar", "Ida", "Lisa", "Robban", "Nisse", "Sara", "Jonte"], K = Object.fromEntries(NAMES.map((n, i) => [n, String(i).repeat(12)]));
const FACE = { Anton: { v: 2, sk: 11, fs: 2, ey: 0, br: 6, mt: 0, hr: 4, hc: 11, fh: 2, gl: 3, up: 1, uc: 0, bg: 6, ns: 4 }, Oskar: { v: 2, sk: 10, fs: 2, ey: 2, br: 4, mt: 1, hr: 3, hc: 3, fh: 5, up: 2, uc: 4, bg: 8 },
  Lisa: { v: 2, sk: 10, fs: 1, ey: 9, br: 5, mt: 8, hr: 5, hc: 9, up: 18, uc: 13, bg: 5, ck: 2, er: 2 }, Ida: { v: 2, sk: 16, fs: 1, ey: 7, br: 5, mt: 1, hr: 14, hc: 0, up: 20, uc: 3, bg: 7, er: 1 } };   // Nisse and the others have no character
const at = (h, m) => new Date(Date.UTC(2027, 0, h >= 12 ? 15 : 16, h - 1, m)).toISOString(), BARS = { Pitchers: [60.14997, 15.18679], "La Parma": [60.15124, 15.18797], Lobbybaren: [60.15098, 15.18663] };
const P = (name, first, last, home, o) => Object.assign({ k: K[name], name, is_me: name === "Anton", first_at: first, last_at: last, first_place: "La Parma", bars: 2, said_ute: true, said_at: at(18, 12), home_at: home, skal: 3, driver: false, out: !!first }, o);
const report = (o) => Object.assign({ v: 1, night: at(4, 0), evening: "2027-01-15", group: { id: GID, name: "Ludvika Lager" }, groups: [{ id: GID, name: "Ludvika Lager", n: 5, me: true }],
  people: [P("Anton", at(20, 47), at(23, 30), at(0, 40)), P("Oskar", at(21, 1), at(1, 50), at(2, 41)), P("Ida", at(21, 30), at(0, 50), at(1, 0), { skal: 5 }), P("Nisse", at(21, 40), at(0, 20), at(0, 55)), P("Lisa", at(22, 0), at(0, 30), at(0, 50), { driver: true, rides: 2, thanks: 3, skal: 0 }), P("Robban", null, null, null)],
  stops: [["Anton", at(20, 47), "Pitchers"], ["Oskar", at(21, 1), "La Parma"], ["Ida", at(21, 30), "La Parma"], ["Nisse", at(21, 40), "La Parma"], ["Lisa", at(22, 0), "La Parma"], ["Anton", at(22, 5), "La Parma"], ["Oskar", at(23, 10), "Lobbybaren"], ["Ida", at(23, 20), "Lobbybaren"], ["Anton", at(23, 30), "Lobbybaren"]]
    .map(([k, a, n]) => ({ k: K[k], at: a, bar_id: "b-" + n, name: n, lat: BARS[n][0], lng: BARS[n][1] })), homes: [{ lat: 60.156, lng: 15.177 }], prev: { evening: "2027-01-08", n_out: 3, bars: 2, last_home: at(1, 30) }, ghost_me: false, bets: [], missions: [], agent: null }, o);
const MINE = { v: 1, out: true, night: at(4, 0), evening: "2027-01-15", beers: 5, others: 1, bars: 2, skal_given: 3, skal_got: 4, first_at: at(20, 47), home_at: at(0, 40), home: true, nights_week_before: 1 };
const YEAR = (b) => ({ v: 1, kind: b.p_kind || "month", from: b.p_kind === "year" ? "2026-01-01" : "2026-12-01", nights: 31, beers: 96, others: 11, home_nights: 27, bars: 9, fav_bar_id: "p", fav_bar_name: "La Parma Pub & Restaurang", fav_bar_nights: 12, best_evening: "2026-11-21", best_bars: 3, top_type: "ipa", skal_given: 42, skal_got: 51, title: "Överstelöjtnant Ölback" });
const ago = (m) => new Date(Date.now() - m * 6e4).toISOString(), FEED = () => ({ v: 1, night: ago(-300), now: ago(0), groups: [{ id: GID, name: "Ludvika Lager", crawl: { id: 7, n: 4, done_n: 2, done: false, by: "Lisa", next: { i: 2, name: "Pitchers", lat: 60.1497, lng: 15.1876 } },
  bingo: { card: [0, 1, 2, 3, 4, 5, 6, 7, 8], n: 80, need: 2, lines: 0, full: false, counted: [4], claims: [{ idx: 1, sq: 1, state: "wait", name: "Lisa", at: ago(3), yes: 1, no: 0, mine: null }, { idx: 2, sq: 2, state: "wait", name: "Anton", is_me: true, at: ago(5), yes: 0, no: 0, mine: null }] },
  agent: { active: true, auto: true, is_me: false, at: ago(60) }, agent_prev: { voting: true, revealed: false, votes: 1, needed: 2 }, agent_auto: true, events: [{ t: "tick", at: ago(3), idx: 1, sq: 1, state: "wait", name: "Lisa" }, { t: "mission", at: ago(20), m: "m001", name: "Oskar" }, { t: "agent", at: ago(60) }] }] });
const GROUP = (me) => ({ v: 1, crawl: null, bingo: { card: [0, 1, 2, 3, 4, 5, 6, 7, 8], n: 80, ticks: [{ idx: 4, name: "Oskar" }], lines: 0 }, agent: { active: true, is_me: !!me, by: "Anton", mission: 3 }, agent_prev: { voting: true, revealed: false, votes: 1, needed: 2, is_agent: false, my_vote: null },
  members: ["Anton", "Lisa", "Oskar", "Nisse"].map((n) => ({ k: K[n], name: n, is_me: n === "Anton" })), points: [] });
const PASS = { v: 1, nights_n: 31, towns: [["Ludvika", 22], ["Borlänge", 5], ["Stockholm", 2], ["Örnsköldsvik", 1]].map(([town, nights]) => ({ town, nights, first: "2026-08-02", last: "2027-01-15" })),
  bars: [["Pitchers", 12], ["La Parma Pub & Restaurang", 9], ["Lobbybaren", 4], ["Bishops Arms", 2], ["Akkurat", 1]].map(([name, nights], i) => ({ id: "b" + i, name, town: "Ludvika", lat: 60.14 + i / 100, lng: 15.18, nights, first: "2026-08-02", last: "2027-01-15" })) };
const RPC = (o) => Object.assign({
  my_avatar: () => ({ v: 1, spec: FACE.Anton, seed: "1", facts: { r: 8, mer: 103, m: ["m1"], gf: true } }), avatars_for: (b) => ({ v: 1, people: NAMES.filter((n) => FACE[n]).map((n) => ({ k: b && b.p_group_id ? K[n] : "ik-" + K[n], name: n, is_me: n === "Anton", seed: "1", a: FACE[n], r: 5, md: [] })) }),
  after_report2: () => report(), my_night_report: () => MINE, my_wrapped: YEAR, my_night_code: () => ({ v: 1, evening: "2027-01-15", out: true, drinks: 6, bars: 2, skal_given: 3, skal_got: 4, home: true }), home_status: () => [],
  game_poll: () => ({ v: 1, night: ago(-300), me: { out: true, missions: [{ slot: 1, id: "m001", kind: "checkin_bars", goal: 2, progress: 1, done: false }, { slot: 2, id: "m017", kind: "skal_give", goal: 3, progress: 3, done: true }], done_n: 1, agent: [] }, groups: [{ id: GID, name: "Ludvika Lager", crawl: null, bingo: { n: 80, ticks: 2, lines: 0 }, agent: { active: true } }] }),
  game_group: () => GROUP(), lek_feed: () => FEED(), my_passport: () => PASS, my_medals: () => ["m1", "m10", "krogrunda"].map((medal) => ({ medal, count: 1, earned_at: "2027-01-10T20:00:00Z" })), my_stats: () => ({ total: 43, week: 6, title: "Löjtnant Lager", meriter: 103, next_title: "Premiärlöjtnant Pilsner", next_at: 120 }),
  city_league: () => [{ town: "Borlänge", points: 41, users: 12, nights: 19, home: 11, rank: 1 }, { town: "Örnsköldsvik", points: 38, users: 109, nights: 214, home: 99, rank: 2, is_mine: true }] }, o || {});
async function open(b, o = {}) {
  const { ctx, page } = await H.ctxFor(b, o.vp || (WK ? { width: 428, height: 926 } : { width: 390, height: 844 }), WK ? { noSW: true, checkin: false } : { checkin: false }), S = { errs: [], calls: [], rpc: RPC(o.rpc) };
  await ctx.route(/supabase\.(co|in)\//, (r) => J(r, []));   // the last net: what no stub below answers never leaves this computer
  await page.route(/rest\/v1\/rpc\/(\w+)/, (r) => { const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let body = {}; try { body = JSON.parse(r.request().postData() || "{}"); } catch (e) {} S.calls.push(fn); return S.rpc[fn] ? J(r, S.rpc[fn](body)) : r.fallback(); });
  await ctx.addInitScript(() => { try { localStorage.setItem("olnu.figHi", "1"); } catch (e) {} });
  page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) S.errs.push(e.message.slice(0, 200)); });
  await H.boot(page); await page.addStyleTag({ content: "#toasts,.dl-cap{display:none !important}" }); page.S = S; return { ctx, page, S };
}
const shot = (page, n) => page.screenshot({ path: path.join(DIR, "pages-" + n + (WK ? "-wk" : "") + ".png") });
const noErr = (page, w) => ok(w + ": no error in the page", page.S.errs.length === 0, page.S.errs), EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/u;
const up = (page) => page.waitForFunction(() => AFTER2._st(), null, { timeout: 9000 }).catch(() => {});
// walk through all pages of the open story. Each page: its words, what is cut, small targets
async function walk(page, name, pics) {
  const out = [], n = await page.evaluate(() => document.querySelectorAll(".a2-seg").length);
  for (let i = 0; i < n; i++) {
    await page.evaluate(() => Promise.all(document.querySelector(".a2").getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))));
    out.push(await page.evaluate(() => {
      const root = document.querySelector(".a2"), card = root.querySelector(".a2-card"), R = (e) => e.getBoundingClientRect(), W = innerWidth, t = card.querySelector(".a2-txt");
      const cut = [...card.querySelectorAll(".a2-txt *, .a2-solo svg, .a2-medal, .pnav")].filter((e) => { const r = R(e); return r.width && (r.left < -1 || r.right > W + 1); }).map((e) => e.className || e.tagName);
      const txt = [...card.querySelectorAll("h2,b,small,.a2-sub,.a2-punch,.a2-note,.a2-kick")].filter((e) => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== "inline").map((e) => e.textContent.slice(0, 40));
      const pic = card.querySelector(".a2-pic"), solo = card.querySelector(".a2-solo"), top = root.querySelector(".a2-top");
      return { type: card.className.replace(/.*a2-t-(\w+).*/, "$1"), text: card.innerText.replace(/\s*\n\s*/g, " | "), cut, txt, over: t ? t.scrollHeight - t.clientHeight : 0, picH: pic ? Math.round(R(pic).height) : null, head: solo ? Math.round(R(solo).top - R(top).bottom) : null, ring: getComputedStyle(root).position === "fixed" && R(root).height === innerHeight,
        small: [...root.querySelectorAll("button")].filter((b) => b.offsetWidth && Math.min(b.offsetWidth, b.offsetHeight) < 44).length, share: !!root.querySelector('[data-a2="share1"]'), people: card.querySelectorAll(".a2-fig svg, .a2-solo svg").length };
    }));
    if (pics) await shot(page, name + "-" + (i + 1));
    if (i < n - 1) { await page.evaluate(() => document.querySelector('.a2 [data-a2="next"]').click()); await page.waitForFunction((i) => AFTER2._st().i === i, i + 1); }
  }
  return out;
}
// the words that are really drawn on a picture (fillText), and that it is a full picture
const drawn = (page, i) => page.evaluate(async (i) => { const words = [], F = CanvasRenderingContext2D.prototype, f = F.fillText; F.fillText = function (t) { words.push(String(t)); return f.apply(this, arguments); }; const m = AFTER2._st().m, k = i == null ? m.cards.length - 1 : i, x = m.html ? m.pic(m.cards[k], m) : AFTER2._picFor(m, k, AFTER2._st().opt), c = document.createElement("canvas");
  if (!x) { F.fillText = f; return null; } await AFTER2._paint(c, x); F.fillText = f; return { words: words.join(" | "), w: c.width, h: c.height, url: c.toDataURL("image/jpeg", 0.9) }; }, i);
const save = (d, n) => { if (d) fs.writeFileSync(path.join(DIR, "pages-" + n + ".jpg"), Buffer.from(d.url.split(",")[1], "base64")); };
// the list of medals may scroll on a small phone; every other page shows all of itself
const good = (w, l) => { ok(w + ": nothing is cut, nothing is pushed out", l.every((p) => !p.cut.length && !p.txt.length && (p.over <= 1 || p.type === "end")), l.filter((p) => p.cut.length || p.txt.length || p.over > 1)); ok(w + ": full screen, every button 44 px or more", l.every((p) => p.ring && !p.small), l.map((p) => [p.ring, p.small])); };
const parts = {
  async report(b) {
    const { ctx, page } = await open(b); await page.evaluate(() => AFTER2.open(null, null)); await up(page); await page.waitForFunction(() => document.querySelectorAll(".a2-fig svg").length >= 5, null, { timeout: 9000 }).catch(() => {});
    const l = await walk(page, "report", true), all = l.map((p) => p.text).join(" || "), names = /Anton|Oskar|Ida|Nisse|Lisa|Robban/;
    ok("report: the pages come in this order", l.map((p) => p.type).join() === "intro,we,hero,num,hero,hero,hero,end", l.map((p) => p.type));
    ok("report: 'Ni var 5 på La Parma vid 22:30': how many, where, a rounded time, no name", /5 \| på La Parma \| vid 22:30/.test(l[1].text) && /3 \| på Lobbybaren \| vid 23:30/.test(l[1].text) && !names.test(l[1].text), l[1].text);
    ok("report: no page has a name together with a time or a place", l.every((p) => !(names.test(p.text) && /\d\d:\d\d|Pitchers|La Parma|Lobbybaren/.test(p.text))), all);
    ok("report: who stayed home is not in it, and Pitchers (one person) is not in it", !/Robban|Spöket|sågs aldrig|Pitchers/.test(all), all);
    ok("report: whole people on the first page and on each person's page", l[0].people === 5 && l.filter((p) => p.type === "hero").every((p) => p.people === 1 && p.picH > 300 && p.head >= 0), l.map((p) => [p.type, p.people, p.picH, p.head]));
    good("report 390 px", l); ok("report: no emoji", !EMOJI.test(all), all);
    ok("report: a friend's page has no button for a picture, my own page has one", l.filter((p) => p.type === "hero").map((p) => p.share).join() === "true,false,false,false", l.map((p) => [p.type, p.share]));
    const pic = await drawn(page), mine = await drawn(page, 2); save(pic, "report-picture"); save(mine, "report-picture-mine");
    ok("report: the picture says our day, how many and where. No name, no group, no home", pic && pic.w === 1080 && pic.h === 1920 && /Vår fredag/.test(pic.words) && /på La Parma vid 22:30/.test(pic.words) && !names.test(pic.words) && !/Ludvika Lager|öl\b/i.test(pic.words), pic && pic.words);
    ok("report: the picture of my own medal has no name", mine && /Kvällens kapten/.test(mine.words) && !names.test(mine.words), mine && mine.words);
    await page.evaluate(() => document.querySelector('.a2 [data-a2="shareAll"]').click()); await page.waitForFunction(() => AFTER2._st().blob, null, { timeout: 15000 }).catch(() => {}); await shot(page, "report-share");
    const sh = await page.evaluate(() => ({ sw: [...document.querySelectorAll(".a2-sw-row")].map((x) => x.textContent + ":" + x.getAttribute("aria-checked")), one: document.querySelector('.a2-sh [data-a2="send"]').offsetHeight }));
    ok("report: the two switches: the name of the group (off), the places (on). No switch for names. The button is one line", sh.sw.join() === "Visa gruppens namn:false,Visa ställena:true" && sh.one <= 56, sh);
    noErr(page, "report"); await ctx.close();
    for (const vp of WK ? [] : [[360, 640], [320, 568], [430, 932]]) { const x = await open(b, { vp: { width: vp[0], height: vp[1] } }); await x.page.evaluate(() => AFTER2.open(null, null)); await up(x.page); good("report " + vp.join("x"), await walk(x.page, "report-" + vp[0], vp[0] === 320)); await x.ctx.close(); }
    { const many = report(); many.people = Array.from({ length: 12 }, (_, i) => P(NAMES[i % 8], at(20, 10 + i * 3), at(23, 30), at(0, 10 + i * 3), { k: "k" + i, name: i === 3 ? "Maximilian-Alexander von Långnamnsson" : NAMES[i % 8] + i, is_me: !i })); many.stops = many.people.map((p) => ({ k: p.k, at: p.first_at, bar_id: "l", name: "La Parma Pub & Restaurang", lat: 60.15, lng: 15.18 }));
      const x = await open(b, { rpc: { after_report2: () => many } }); await x.page.evaluate(() => AFTER2.open(null, null)); await up(x.page); const m = await walk(x.page, "report-many", true); ok("report: 12 people and a very long name: nothing is pushed out (the medals scroll)", m.every((p) => !p.cut.length && p.ring) && /12 \| på La Parma Pub/.test(m[1].text), m.map((p) => [p.type, p.cut, p.text.slice(0, 60)])); await x.ctx.close(); }
  },
  async log(b) {
    const IT = (h, m, kind, bar, o) => Object.assign({ at: at(h, m), kind, bar, area: "Ludvika", ghost: false }, o), LOG = { v: 1, night: at(4, 0), evening: "2027-01-15", tonight: false, source: "log", nights: [{ night: at(4, 0), evening: "2027-01-15", drinks: 4 }], stats: { drinks: 4, first_at: at(18, 25), last_at: at(21, 20), bars: 3, kinds: { beer: 2, shot: 1, drink: 1 }, hours: [] },
      items: [IT(18, 20, "checkin", "Pitchers"), IT(18, 25, "beer", "Pitchers"), IT(19, 20, "shot", "Pitchers"), IT(19, 50, "checkin", "La Parma Pub & Restaurang i Ludvika centrum"), IT(20, 40, "drink", null, { ghost: true }), IT(21, 20, "beer", "Lobbybaren (Grand Hotel Elektra)")] };
    const { ctx, page } = await open(b, { rpc: { my_night_log: () => LOG } }); await page.evaluate(() => NIGHTLOG.open(null)); await page.waitForSelector(".nl-it", { timeout: 9000 }).catch(() => {}); await H.settle(page, 700); await page.evaluate(() => document.querySelector(".nl-list").scrollIntoView({ block: "end" })); await wait(page, 300); await shot(page, "min-kvall");
    const r = await page.evaluate(() => ({ t: document.querySelector(".nl-list").innerText, cut: [...document.querySelectorAll(".nl-x b, .nl-x small")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent), pins: document.querySelectorAll(".nl-sub svg").length, ghost: document.querySelectorAll(".nl-ghi svg").length }));
    ok("Min kväll: our own pin and ghost icon, no emoji, a long bar name is whole", !EMOJI.test(r.t) && !r.cut.length && r.pins >= 4 && r.ghost === 1, r); noErr(page, "log");
    const ln = await page.evaluate(() => { const it = document.querySelector(".nl-it"), a = getComputedStyle(it, "::after"), t = it.querySelector(".nl-t").getBoundingClientRect(), e = it.querySelector(".nl-e").getBoundingClientRect(), x = it.getBoundingClientRect().left + parseFloat(a.left); return { line: x, w: a.width, tEnd: t.right, dot: [e.left, e.right], chip: [...document.querySelectorAll(".nl-night")].map((b) => b.textContent + "|" + b.offsetHeight) }; });
    ok("Min kväll: the line of the timeline goes from dot to dot, never through a time; the chip is only the date", ln.w === "2px" && ln.line > ln.tEnd && ln.line > ln.dot[0] + 10 && ln.line < ln.dot[1] - 10 && ln.chip.length === 1 && /^\D+ 15\/1\|4[4-9]$/.test(ln.chip[0]), ln);
    // the answer of a game of the night, as a page of the report
    await page.evaluate(() => { document.getElementById("sheet-close").click(); }); await wait(page, 600); await page.evaluate((d) => AFTER2.story(AFTER2._model(d)), report({ moments: [{ id: 101, kind: "vad", q: "first_home", phase: "settled", answer: { v: K.Lisa }, opts: [{ v: K.Anton }, { v: K.Lisa }], names: Object.fromEntries(NAMES.map((n) => [K[n], n])), picks: [{ k: K.Ida, pick: K.Lisa, right: true }] }] })); await up(page);
    await page.evaluate(() => { const s = AFTER2._st(); s.i = s.m.cards.findIndex((c) => c.type === "list") - 1; document.querySelector('.a2 [data-a2="next"]').click(); }); await wait(page, 1200); await shot(page, "report-vad");
    const v = await page.evaluate(() => document.querySelector(".a2-card").innerText); ok("report: the answer of the game fills its page, with the name of the friend", /Lisa gick hem först\.\s+Ida gissade rätt\./.test(v) && !/Svar:|\?/.test(v) && await page.evaluate(() => !!document.querySelector(".a2-card .a2-solo") && !document.querySelector(".a2-card .a2-medal")), v); await ctx.close();
  },
  async mine(b) {
    const { ctx, page } = await open(b); await page.evaluate(() => AFTER2.open(null, null)); await up(page);
    await page.evaluate(() => { const s = AFTER2._st(); s.i = s.m.cards.length - 2; document.querySelector('.a2 [data-a2="next"]').click(); document.querySelector('.a2 [data-a2="own"]').click(); }); await page.waitForFunction(() => AFTER2._st() && AFTER2._st().m.html, null, { timeout: 8000 }).catch(() => {});
    const l = await walk(page, "paper", true), all = l.map((p) => p.text).join(" || ");
    ok("mine: my own times stand on my own page", /20:47/.test(l[1].text) && /00:40/.test(l[1].text) && /Bara du ser/.test(l[1].text), l[1]);
    ok("paper: no button for a picture, no count of beers, no emoji", !l.some((p) => p.share) && !/\böl\b/i.test(all.replace(/Ölgud\w*/g, "")) && !EMOJI.test(all), all); good("paper", l);
    const words = all.split(/ \|+ /).filter((x) => x.length > 12); ok("paper: no line stands two times", new Set(words).size === words.length, words);
    const txt = await page.evaluate(() => KODEN.text({ evening: "2027-01-15", out: true, drinks: 11, bars: 3, skal_given: 3, skal_got: 4, home: true })); ok("paper: the text to copy has no count of drinks", txt === "Min fredag: 3 ställen · 7 skål · tryggt hemma · pintsnow.com", txt);
    await page.goBack(); await page.waitForFunction(() => !AFTER2._st(), null, { timeout: 5000 }).catch(() => {}); ok("mine: Android back closes it", await page.evaluate(() => !AFTER2._st() && document.querySelector(".a2").hidden)); noErr(page, "mine"); await ctx.close();
    const x = await open(b, { rpc: { after_report2: () => ({ v: 1, empty: true, groups: [] }) } }); await x.page.evaluate((m) => PN.morningPaper.show(m), Object.assign({}, MINE, { first_at: null, bars: 0, skal_given: 0, skal_got: 0, home_at: null, home: false })); await up(x.page); good("paper with nearly no data", await walk(x.page, "paper-thin")); await x.ctx.close();
  },
  async year(b) {
    for (const vp of WK ? [null] : [null, { width: 320, height: 568 }]) {
      const { ctx, page } = await open(b, vp ? { vp } : {}); await page.evaluate(() => AFTER.openWrapped("year", 1)); await up(page); const l = await walk(page, "year" + (vp ? "-320" : ""), !vp), all = l.map((p) => p.text).join(" || ");
      good("year " + (vp ? "320x568" : "390 px"), l); if (vp) { await ctx.close(); continue; }
      ok("year: seven pages, my own character on each page that has a person", l.map((p) => p.type).join() === "cover,one,one,one,one,one,sum" && l.slice(0, 6).every((p) => p.people >= 1), l.map((p) => [p.type, p.people]));
      ok("year: a Swedish name, no emoji", /Ditt 2026/.test(await page.evaluate(() => document.querySelector(".a2-brand").textContent)) && !/Wrapped/i.test(all) && !EMOJI.test(all), all); ok("year: no count of beers on any page", !/96|\böl\b/i.test(all.replace(/Ölgud\w*/g, "")), all);
      const pic = await drawn(page); save(pic, "year-picture"); ok("year: the picture has nights, places and skål. No beers, no name, no place", pic && /Mitt 2026/.test(pic.words) && /31/.test(pic.words) && !/96|öl|Anton|Parma/i.test(pic.words), pic && pic.words);
      // the phone says no (too long after the tap): the picture goes to the files and the app says so. I close the share sheet: nothing
      const say = await page.evaluate(async () => { const t = [], T = PN.toast; let how = "NotAllowedError"; navigator.canShare = () => true; navigator.share = () => Promise.reject(Object.assign(new Error("x"), { name: how })); const seen = new MutationObserver((m) => m.forEach((x) => x.addedNodes.forEach((n) => t.push(n.textContent)))); seen.observe(document.getElementById("toasts"), { childList: true });
        const go = async () => { document.querySelector('.a2-foot [data-a2="share1"]').click(); await new Promise((r) => setTimeout(r, 2500)); return t.splice(0).join(); }; const a = await go(); how = "AbortError"; const c = await go(); seen.disconnect(); return [a, c]; });
      ok("year: a real 'no' from the phone = the picture is saved and the app says so; closing the sheet = silence", /Bilden ligger i dina filer/.test(say[0]) && !say[1], say); noErr(page, "year"); await ctx.close();
    }
    const m = await open(b); await m.page.evaluate(() => AFTER.openWrapped("month", 1)); await up(m.page); const l = await walk(m.page, "month"); ok("month: 'Din månad' / December", /Din månad \| December/.test(l[0].text), l[0].text); await m.ctx.close();
    const s = await open(b); await s.page.evaluate(() => { window.OLNU_STORE = 1; AFTER.openWrapped("year", 1); }); await up(s.page); const t = (await walk(s.page, "store")).map((p) => p.text).join(); ok("year, store build: no count of beers at all", !/96/.test(t), t); await s.ctx.close();
  },
  async paper(b) {
    const { ctx, page } = await open(b, { rpc: { after_report2: () => ({ v: 1, empty: true, groups: [] }), home_status: () => [{ group_id: GID, name: "Nisse", is_me: false, was_out: true, home: false, home_at: null, live: false }] } });
    // Saturday morning, no report of the group, Nisse never pressed "Jag är hemma": that question stands alone on the screen, my own night comes after it
    await page.evaluate(() => { try { localStorage.removeItem("olnu.afBakis"); } catch (e) {} PN.home.missing = () => ["Nisse"]; AFTER.morningNow(); }); await page.waitForSelector(".af-missing", { timeout: 9000 }).catch(() => {}); await wait(page, 500); await shot(page, "missing");
    const r = await page.evaluate(() => { const b = document.getElementById("sheet-body"); return { t: b.innerText, story: !!AFTER2._st() }; }); ok("paper: who is not home yet comes first and alone", /Nisse/.test(r.t) && !r.story, r);
    await page.evaluate(() => { [...document.querySelectorAll("#sheet-body button")].find((b) => /Min egen kväll/.test(b.textContent)).click(); }); await up(page); ok("paper: then my own night", await page.evaluate(() => !!AFTER2._st() && /God morgon/.test(document.querySelector(".a2-card").innerText))); noErr(page, "paper"); await ctx.close();
  },
  async trail(b) {
    const { ctx, page } = await open(b); const box = (sel) => page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetWidth).map((e) => { const c = getComputedStyle(e); return { r: parseFloat(c.borderTopLeftRadius), fs: parseFloat(c.fontSize), t: e.textContent.slice(0, 40), cut: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 }; }), sel);
    await page.evaluate(() => GAMES.openMe ? GAMES.openMe() : GAMES.openTrail()); await page.waitForSelector(".gm-tr-card", { timeout: 9000 }).catch(() => {}); await H.settle(page, 900); await shot(page, "trail");
    const cards = await box(".gm-tr-card, .gm-tr-e, .gm-m"); ok("trail: every box is rounded (12 px or more), nothing is cut", cards.length >= 5 && cards.every((x) => x.r >= 12 && !x.cut), cards);
    const words = await page.evaluate(() => document.querySelector(".gm-tr").innerText); ok("trail: no emoji in the sentences", !EMOJI.test(words), words);
    await page.evaluate((g) => GAMES.openGroup({ id: g, name: "Ludvika Lager" }, "bingo"), GID); await page.waitForSelector(".gm-sq", { timeout: 9000 }).catch(() => {}); await H.settle(page, 900); await shot(page, "bingo");
    const sq = await box(".gm-sq"), ic = await page.evaluate(() => document.querySelectorAll(".gm-sqi svg").length); ok("bingo: 9 rounded squares, 14 px words, own icons, nothing is cut", sq.length === 9 && sq.every((x) => x.r >= 12 && x.fs >= 14 && !x.cut) && ic >= 6, { sq, ic });
    const br = await page.evaluate(() => { const out = []; document.querySelectorAll(".gm-sqt").forEach((e) => { const t = e.firstChild; let i = 0; t.data.split(/(\s+)/).forEach((w) => { if (w.trim()) { const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + w.length); if (new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size > 1) out.push(w); } i += w.length; }); }); return out; }); ok("bingo: no word is broken", !br.length, br);
    await page.evaluate((g) => GAMES.openGroup({ id: g, name: "Ludvika Lager" }, "agent"), GID); await page.waitForSelector(".gm-vb", { timeout: 9000 }).catch(() => {}); await wait(page, 600); await shot(page, "agent-vote");
    const v = await box(".gm-vb"), f = await page.evaluate(() => [...document.querySelectorAll(".gm-vb .pnav")].map((e) => !!e.querySelector("svg"))); ok("agent: rounded buttons with the real faces (Nisse has no character: his letter)", v.length === 3 && v.every((x) => x.r >= 12) && f.join() === "true,true,false", { v, f });
    const at2 = await page.evaluate(() => document.querySelector(".gm-pane").innerText); ok("agent: no emoji", !EMOJI.test(at2), at2);
    page.S.rpc.game_group = () => GROUP(1); await page.evaluate((g) => { GAMES.openGroup({ id: g, name: "Ludvika Lager" }, "agent"); }, GID); await page.waitForSelector(".gm-secret", { timeout: 9000 }).catch(() => {}); await wait(page, 500); await shot(page, "agent-me");
    const me = await box(".gm-secret"), ms = await page.evaluate(() => document.querySelector(".gm-secret") ? [document.querySelector(".gm-secret").innerText, !!document.querySelector(".gm-sec-h svg")] : ["", false]); ok("agent: my secret card is rounded and has our own icon", me.length === 1 && me[0].r >= 12 && !EMOJI.test(ms[0]) && ms[1], { me, ms }); noErr(page, "trail"); await ctx.close();
  },
  async lists(b) {
    const { ctx, page } = await open(b), lum = (c) => { const v = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }, con = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    await page.evaluate(() => MEDALS.showMine()); await page.waitForSelector(".medal:not(.on) .md-d", { timeout: 9000 }).catch(() => {}); await H.settle(page, 900); await page.evaluate(() => { const b = document.getElementById("sheet-body"); b.scrollTop = b.scrollHeight; }); await wait(page, 400); await shot(page, "medals-locked");
    const c = await page.evaluate(() => { const m = document.querySelector(".medal:not(.on)"), n = (s) => s.match(/[\d.]+/g).map(Number); let o = 1, e = m, bg = null; for (let x = m.querySelector(".md-d"); x; x = x.parentElement) o *= +getComputedStyle(x).opacity; for (; e; e = e.parentElement) { const q = n(getComputedStyle(e).backgroundColor); if (q.length < 4 || q[3] > 0.95) { bg = q; break; } } return { o, text: n(getComputedStyle(m.querySelector(".md-d")).color), name: n(getComputedStyle(m.querySelector(".md-n")).color), bg }; });
    ok("medals: the words of a locked medal can be read (4.5 : 1 or more, not see-through)", c.o === 1 && con(c.text.slice(0, 3), c.bg.slice(0, 3)) >= 4.5 && con(c.name.slice(0, 3), c.bg.slice(0, 3)) >= 7, c);
    await page.evaluate(() => PASSPORT.open()); await page.waitForSelector(".ps-stamp", { timeout: 9000 }).catch(() => {}); await H.settle(page, 900); await shot(page, "passport"); await page.evaluate(() => { const e = document.querySelector(".ps-page"); e.scrollIntoView({ block: "center" }); }); await wait(page, 400); await shot(page, "passport-stamps");
    const st = await page.evaluate(() => [...document.querySelectorAll(".ps-stamp")].map((s) => { const n = s.querySelector(".ps-name"), t = n.firstChild, r = document.createRange(), broken = []; let i = 0; t.data.split(/(\s+)/).forEach((w) => { if (w.trim()) { r.setStart(t, i); r.setEnd(t, i + w.length); if (new Set([...r.getClientRects()].map((q) => Math.round(q.top / 6))).size > 1 && Math.abs(+s.style.getPropertyValue("--rot").replace("deg", "")) < 7) broken.push(w); } i += w.length; }); return { t: t.data, broken, cut: n.scrollWidth > n.clientWidth + 1 }; }));
    ok("passport: no word of a stamp is broken and no name is cut", st.length === 9 && st.every((x) => !x.broken.length && !x.cut && !/…/.test(x.t)), st); ok("passport: no emoji", !EMOJI.test(await page.evaluate(() => document.querySelector(".ps").innerText)));
    await page.evaluate(() => { const b = document.getElementById("sheet-body"); b.innerHTML = ""; AFTER.topSheet(b); }); await page.waitForSelector(".af-lrow", { timeout: 9000 }).catch(() => {}); await wait(page, 300); await shot(page, "towns");
    const tw = await page.evaluate(() => [...document.querySelectorAll(".af-lrow .top-sub, .af-lrow .top-name")].map((e) => [e.textContent, e.scrollWidth > e.clientWidth + 1])); ok("top lists: the line under each town is whole", tw.length === 4 && tw.every((x) => !x[1]), tw);
    await page.evaluate(() => { document.getElementById("sheet-close").click(); }); await wait(page, 700); await page.evaluate(() => MEDALS.levelUp("Fänrik Fatöl", "Löjtnant Lager", 103)); await page.waitForSelector(".mx-level", { timeout: 15000 }).catch(() => {}); await wait(page, 900); await shot(page, "promotion");
    const lv = await page.evaluate(() => { const e = document.querySelector(".mx-level .mx-card"); return e ? { t: e.innerText, fig: !!e.querySelector(".mx-me>svg"), plate: !!e.querySelector(".rk-plate svg") } : null; }); ok("promotion: I stand there with the sign of the new rank, no emoji", lv && lv.fig && lv.plate && !EMOJI.test(lv.t), lv); noErr(page, "lists"); await ctx.close();
  }
};
(async () => {
  const b = await (WK ? webkit.launch() : chromium.launch({ executablePath: CHROME }));
  for (const k of Object.keys(parts)) if (!ONLY.length || ONLY.includes(k)) { const t = Date.now(); try { await parts[k](b); } catch (e) { ok(k + " ran to the end", false, String(e && e.stack || e)); } console.log("-- " + k + " " + Math.round((Date.now() - t) / 1000) + " s"); }
  await b.close(); console.log("pages: " + pass + " pass, " + fail + " fail"); process.exit(fail ? 1 : 0);
})();
