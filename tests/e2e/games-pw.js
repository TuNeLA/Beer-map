// games-pw.js — lane games (1 Jan 2027): "Spela nu" (from the map to the first card in 2 taps) and the five games on ONE phone.
// Each game is played from start to end by 4 pretend players with real taps and holds: Imposter, Heta potatisen, Tio blankt, Tjugan,
// Smygjakten. On the old code the first check fails (no tile; the way to a game took 6 taps).
// Usage: node games-pw.js <port> [wk] [only=door,imp,pot,tio,tju,smyg]     env SHOTS=<dir>: the pictures for the owner (390 x 844, scale 2)
const { ctxFor, boot, wait, settle, GID } = require("./ds-helpers.js");
const pw = require("playwright"), fs = require("fs");
const WK = process.argv.includes("wk"), ONLY = (process.argv.find((a) => a.startsWith("only=")) || "").slice(5).split(",").filter(Boolean);
const SHOTS = process.env.SHOTS || (process.env.CI ? require("./env.js").OUT + "ui1-shots/games" + (WK ? "-wk" : "") : ""), want = (n) => !ONLY.length || ONLY.includes(n);
let pass = 0, fail = 0; const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x === undefined || c ? "" : " " + JSON.stringify(x).slice(0, 500))); c ? pass++ : fail++; };
const shot = async (page, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: SHOTS + "/" + n + ".png" }); } };
const ev = (page, f, a) => page.evaluate(f, a), S = (page) => ev(page, () => JSON.parse(JSON.stringify(PN.onephone._state() ? PN.onephone._state().s : null)));
const txt = (page, sel) => ev(page, (s) => [...document.querySelectorAll(s)].map((x) => x.textContent.replace(/\s+/g, " ").trim()).join(" | "), sel);
const cls = (page) => ev(page, () => (document.getElementById("op") || {}).className || "");
const until = (page, sel, ms = 12000) => page.waitForSelector(sel, { timeout: ms, state: "visible" }).then(() => true, () => false);
async function tap(page, sel, n = 0) { await wait(page, 380); await page.locator(sel).nth(n).tap({ timeout: 8000 }); }   // 380 ms: the guard against double taps
async function hold(page, look) {   // a finger on the secret card: 150 ms until it shows, let go = gone
  const r = await page.locator(".op-hold .op-print").boundingBox(); await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await page.mouse.down(); await page.waitForSelector(".op-hold.shown", { timeout: 4000 }); await wait(page, 300);
  const t = look ? await look() : null; await page.mouse.up(); await page.waitForSelector(".op-hold:not(.shown)", { timeout: 4000 }); return t;
}
const table = (page, t) => ev(page, (x) => { const m = JSON.parse(localStorage.getItem("olnu.op") || "{}"); m.night = PN.spelnu.night(); m.games = {}; m.table = x; localStorage.setItem("olnu.op", JSON.stringify(m)); }, t);
const play = async (page, id) => { await ev(page, (x) => PN.spelnu.play(x), id); await page.waitForSelector("#op.op-" + id, { timeout: 12000 }); };
const close = async (page) => { await ev(page, () => PN.onephone.close()); await wait(page, 700); };
const NAMES = ["Anton", "Lisa", "Oskar", "Ida"];

async function door(page) {
  await page.tap("#pn-ikv2"); await until(page, ".sn-tile"); await settle(page, 2500); await shot(page, "sheet");
  const t = await ev(page, () => { const r = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; }, a = r(".sn-tile"), h = r(".pn-ikm-home"); return { k: document.querySelector(".sn-tile").getAttribute("data-g"), top: a.top, bottom: a.bottom, h: a.height, vh: innerHeight, home: h && h.bottom, chips: document.querySelectorAll(".sn-chip").length, small: [...document.querySelectorAll(".sn-tile,.sn-chip")].filter((x) => x.getBoundingClientRect().height < 44).length, rows: [...document.querySelectorAll("#sheet-body .pn-ikm-row")].map((x) => x.textContent) }; });
  ok(t.k === "potatis", "tap 1, Min kväll at a bar: the tile Spela nu shows a game for one phone (Heta potatisen)", t);
  ok(t.bottom < t.vh && t.home && t.home < t.top, "the tile is on the screen without a scroll, and Ta dig hem stands above it", t);
  ok(t.chips === 5 && !t.small, "the five other games are chips; every target is 44 px or more", t);
  ok(t.rows.some((x) => /Alla spel/.test(x)) && t.rows.some((x) => /Ta dig hem/.test(x)), "the old rows are still there (Alla spel, Ta dig hem)", t.rows);
  const t0 = Date.now(); await page.tap(".sn-tile"); ok(await until(page, "#op .op-cat .op-big, #op.op-cat .op-big", 4000), "tap 2, Kör: the first card is on the screen"); console.log("     first card after " + (Date.now() - t0) + " ms");
  await wait(page, 900); ok(await ev(page, () => document.getElementById("sheet").hidden && !!PN.onephone._state()), "the sheet is gone and the game is still there"); await shot(page, "first-card");
  await ev(page, () => history.back()); await wait(page, 700); ok(await ev(page, () => !PN.onephone._state() && !document.documentElement.classList.contains("op-on")), "Back closes the game, and the app is still open");
  ok(await ev(page, () => !!document.getElementById("map") && !document.documentElement.classList.contains("op-on")), "the map is back");
}
async function imposter(page) {
  await table(page, null); await play(page, "imposter"); ok(await until(page, ".op-nums"), "Imposter: the only question is how many"); await shot(page, "imp-1");
  await tap(page, '.op-num[data-n="4"]'); await until(page, ".op-hold");
  const words = [], looks = [];
  for (let i = 0; i < 4; i++) {
    ok((await ev(page, () => document.querySelector(".op-foot .op-go").disabled)) && /Sigillet är helt/.test(await txt(page, ".op-sealt")), "person " + (i + 1) + ": a whole seal, and no way on before the card was seen");
    const html = await ev(page, () => document.getElementById("op").innerHTML), s = await S(page); if (i < 1) ok(!html.includes(s.word) && !/\? \? \?/.test(html), "the secret is not in the page while the card is closed");
    if (i === 0) await shot(page, "imp-2");
    const x = await hold(page, async () => { const im = (await S(page)).imps.includes(i); if (!im && !words.length) await shot(page, "imp-3"); return ev(page, () => { const f = document.querySelector(".op-hf"), w = f.querySelector(".op-word").getBoundingClientRect(); return { w: f.querySelector(".op-word").textContent, n: f.children.length, y: Math.round(w.top), fs: getComputedStyle(f.querySelector(".op-word")).fontSize, c: getComputedStyle(f.querySelector(".op-word")).color }; }); });
    words.push(x.w); looks.push([x.n, x.fs, x.c].join()); ok(/brutet/.test(await txt(page, ".op-sealt")) && !(await ev(page, () => document.getElementById("op").innerHTML)).includes(s.word), "let go: the word is gone and the seal is broken for all to see");
    if (i === 1) { await ev(page, () => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" }); }); const r = await page.locator(".op-print").boundingBox(); await page.mouse.move(r.x + 40, r.y + 40); await page.mouse.down(); await wait(page, 350); await ev(page, () => document.dispatchEvent(new Event("visibilitychange"))); await wait(page, 60); ok(!(await ev(page, () => !!document.querySelector(".op-hold.shown"))), "the phone locks while a finger is on the card: the card closes"); await page.mouse.up(); await ev(page, () => { delete document.visibilityState; }); }
    await tap(page, ".op-foot .op-go"); await wait(page, 200);
  }
  const s = await S(page); ok(words.filter((w) => w === s.word).length === 3 && words.filter((w) => /^\?/.test(w)).length === 1, "3 see the word, 1 sees ? ? ? ? ?", words); ok(new Set(looks).size === 1, "both roles have the same card (size, colour, lines)", looks);
  ok(/börjar/.test(await txt(page, ".op-both")) && !(await ev(page, () => document.getElementById("op").innerHTML)).includes(s.word), "on the table: who starts, in both directions, and no word"); await shot(page, "imp-4");
  await tap(page, ".op-foot .op-sec"); await tap(page, '.op-pers[data-i="0"]'); await until(page, ".op-hold.again"); await hold(page); ok(true, "Glömt ordet: one person looks again"); await tap(page, ".op-foot .op-go");
  await tap(page, ".op-foot .op-go"); ok(await until(page, ".op-321 .w", 6000), "3, 2, 1, PEKA!"); await until(page, ".op-people"); await tap(page, '.op-pers[data-i="' + s.imps[0] + '"]'); ok(await until(page, ".op-verd.on.good", 6000), "the truth comes slowly: är impostern!"); await shot(page, "imp-5");
  await tap(page, ".op-foot .op-go"); await until(page, ".op-row .op-go"); await tap(page, ".op-row .op-go", 0); await until(page, ".op-score"); ok(/Gänget vann/.test(await txt(page, ".op-big")) && /Gänget1/.test((await txt(page, ".op-score")).replace(/\s/g, "")), "a wrong last guess: the gang wins, 1-0"); await shot(page, "imp-6");
  await tap(page, ".op-foot .op-go"); await until(page, ".op-hold"); const s2 = await S(page); ok(s2.round === 2 && s2.word !== s.word && s2.score[0] === 1, "Ny runda: one tap to the next card, a new word, the score stays");
  await page.reload(); await page.waitForFunction(() => window.PN && PN.spelnu && window.__map, null, { timeout: 30000 }); await wait(page, 4500); await page.tap("#pn-ikv2"); await until(page, ".sn-tile"); ok(/Fortsätt/.test(await txt(page, ".sn-tile")) && (await ev(page, () => document.querySelector(".sn-tile").getAttribute("data-g"))) === "imposter", "the app was closed in the middle: the tile says Fortsätt"); await settle(page, 1500); await shot(page, "resume");
  await page.tap(".sn-tile"); await until(page, ".op-hold"); const s3 = await S(page); ok(s3.word === s2.word && s3.at === s2.at, "Fortsätt: the same card of the same round"); await close(page);
}
async function potato(page) {
  await table(page, null); await play(page, "potatis"); await until(page, "#op.op-cat"); const c1 = await txt(page, ".op-big"); ok(c1.length > 3 && !(await ev(page, () => !!document.querySelector(".op-nums"))), "Heta potatisen: the first screen is a card, no question before it", c1); await shot(page, "pot-1");
  await tap(page, ".op-foot .op-sec"); await wait(page, 150); ok((await txt(page, ".op-big")) !== c1, "Byt kategori: another card");
  await ev(page, () => { window.__rnd = Math.random; Math.random = () => 0.01; }); await tap(page, ".op-foot .op-go"); await ev(page, () => { Math.random = window.__rnd; }); await until(page, "#op.op-hot");
  ok((await ev(page, () => document.querySelectorAll("#op button").length)) === 0, "while it is hot there is no button under the thumbs"); const seen = []; let done = false; const t0 = Date.now();
  while (Date.now() - t0 < 30000 && !done) { const k = await cls(page), h = (k.match(/\bh[1-5]\b/) || [])[0]; if (h && !seen.includes(h)) { seen.push(h); await wait(page, 500); if (h !== "h1") await shot(page, "pot-" + h); } done = /op-mos/.test(k); await wait(page, 60); }
  const ms = Date.now() - t0; ok(done && seen.join() === "h1,h2,h3,h4,h5" && ms > 14500 && ms < 20000, "five heat steps, then MOS! after 16 s (the shortest time)", { seen, ms }); await wait(page, 500); await shot(page, "pot-mos"); ok(/MOS!/.test(await txt(page, ".op-mash b")), "MOS!");
  await tap(page, ".op-foot .op-sec"); ok((await ev(page, () => document.querySelectorAll(".op-tcard").length)) === 2 && /Passa/.test(await txt(page, ".op-foot")), "a task for the one who held it: two to choose from, or pass"); await shot(page, "pot-task"); await tap(page, ".op-tcard"); await tap(page, ".op-foot .op-go"); ok((await S(page)).round === 2, "next round");
  await table(page, { n: 4, names: NAMES }); await close(page); await play(page, "potatis"); await until(page, "#op.op-cat"); await ev(page, () => { PN.onephone._state().s.mash = [0, 2, 0, 0]; window.__rnd = Math.random; Math.random = () => 0.01; }); await tap(page, ".op-foot .op-go"); await ev(page, () => { Math.random = window.__rnd; });
  await wait(page, 1500); await ev(page, () => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" }); document.dispatchEvent(new Event("visibilitychange")); delete document.visibilityState; }); ok(await until(page, "#op.op-coldp", 3000), "the phone locks in the middle: Potatisen kallnade"); await tap(page, ".op-foot .op-go");
  await ev(page, () => { window.__rnd = Math.random; Math.random = () => 0.01; }); await tap(page, ".op-foot .op-go"); await ev(page, () => { Math.random = window.__rnd; }); await until(page, "#op.op-mos", 25000); await wait(page, 300); await shot(page, "pot-who"); await tap(page, '.op-pers[data-i="1"]'); ok(/Lisa, välj ett/.test(await txt(page, ".op-kick")), "with names: the third mash gives Lisa two tasks to choose from"); await tap(page, ".op-foot .op-sec"); await close(page);
}
async function tio(page) {
  await table(page, null); await play(page, "tio"); ok(await until(page, ".op-round.go"), "Tio blankt: the first screen has one button"); await shot(page, "tio-1");
  const turn = async (ms, n) => { await tap(page, ".op-round.go"); await wait(page, 1200); if (n === 0) await shot(page, "tio-2"); if (ms > 4000) { await wait(page, 2300); if (n === 0) { ok(/\?,\?\?/.test(await txt(page, ".op-dig")), "after three seconds the clock hides"); await shot(page, "tio-3"); } } await wait(page, Math.max(0, ms - (ms > 4000 ? 3500 : 1200))); await page.touchscreen.tap(195, 600); await until(page, ".op-diff"); };
  await turn(6000, 0); ok(/för tidigt/.test(await txt(page, ".op-diff")), "stop: the time and how wrong it was", await txt(page, ".op-dig")); await shot(page, "tio-4");
  for (let i = 1; i < 4; i++) { await tap(page, ".op-foot .op-go"); await turn(1700 + i * 300, i); } ok(await ev(page, () => PN.onephone._state().s.t.length) === 4, "nobody typed a name or a number: 4 people have played"); await tap(page, ".op-foot .op-sec"); await until(page, ".op-ranks"); ok((await ev(page, () => document.querySelectorAll(".op-rk").length)) === 4 && /närmast/.test(await txt(page, ".op-q")), "Alla har kört: the order of the round"); await wait(page, 500); await shot(page, "tio-5");
  await ev(page, () => { const s = PN.onephone._state().s; s.t = [[604, 1034, 980], [700, 1210, 1040], [991, 1005, 999], [1320, 870]]; s.n = 4; s.r = 2; s.at = 3; s.phase = "ready"; const m = JSON.parse(localStorage.getItem("olnu.op")); m.games.tio = { at: Date.now(), mid: true, s }; localStorage.setItem("olnu.op", JSON.stringify(m)); }); await close(page); await play(page, "tio"); await turn(1500, 9); await tap(page, ".op-foot .op-go"); await until(page, ".op-win"); ok(/Björnen vann!/.test(await txt(page, ".op-big")) && /hämtar vatten/.test(await txt(page, ".op-p")), "three rounds: the smallest miss in total wins, the last one gets water", await txt(page, ".op-big")); await wait(page, 500); await shot(page, "tio-6"); await close(page);
}
async function tjugan(page) {
  await table(page, { n: 4, names: NAMES }); await play(page, "tjugan"); ok(await until(page, ".op-bill"), "Tjugan: the table is known, so the first thing is up at once"); await wait(page, 350); await shot(page, "tju-1"); let guard = 0, sold = 0;
  while ((await S(page)).phase === "show" && guard++ < 24) {
    const s = await S(page), open = s.g.got.map((x, i) => (x.length < 3 ? i : -1)).filter((i) => i >= 0); if (!open.length) break;
    if (open.length === 1) { ok(/Bara .* har plats kvar/.test(await txt(page, ".op-q")), "only one has room: the rest comes for free"); await tap(page, ".op-foot .op-go"); await wait(page, 250); continue; }
    if (guard === 3) { await tap(page, ".op-foot .op-sec"); await wait(page, 200); const q = await S(page); ok(q.g.throws === 2 && q.g.at === s.g.at + 1, "nobody wants it: thrown away, 2 throws left"); await tap(page, ".op-told .op-link"); ok((await S(page)).g.throws === 3, "Ångra takes it back"); continue; }
    await tap(page, ".op-foot .op-go"); await until(page, "#op.op-auc2", 7000); if (!sold) { await wait(page, 300); await shot(page, "tju-2"); }
    const i = open[guard % open.length], m = Math.min(10, s.g.money[i]); await tap(page, '.op-pers[data-i="' + i + '"]'); await until(page, ".op-nums"); if (!sold) { await wait(page, 300); await shot(page, "tju-3"); ok((await ev(page, () => document.querySelectorAll(".op-num").length)) === 11, "the price: 0 to 10"); }
    const dis = await ev(page, () => [...document.querySelectorAll(".op-num:disabled")].map((x) => +x.textContent)); if (dis.length) ok(Math.min(...dis) === m + 1, "a price over the purse is off", { dis, m });
    await tap(page, '.op-num[data-n="' + Math.min(m, 1 + (guard % 7)) + '"]'); await until(page, "#op.op-sold"); if (!sold) { await wait(page, 400); await shot(page, "tju-4"); } sold++; await page.waitForFunction(() => !/op-sold/.test(document.getElementById("op").className), null, { timeout: 5000 });
  }
  const s = await S(page); ok(s.g.got.every((x) => x.length === 3) && s.g.money.every((x) => x >= 0), "all four have three things, nobody is under zero", s.g.money); await until(page, "#op.op-sell"); await wait(page, 2200); await shot(page, "tju-5");
  for (let i = 0; i < 4; i++) await tap(page, ".op-foot .op-go"); ok(await until(page, "#op.op-vote", 8000), "3, 2, 1, PEKA! on the best list"); await tap(page, '.op-pers[data-i="1"]'); await until(page, ".op-poster"); await wait(page, 500); ok(/Lisa vann!/.test(await txt(page, ".op-big")) && /^Lisas /.test(await txt(page, ".op-poster .op-toname b")), "the winner and the list as a poster"); await shot(page, "tju-6");
  await tap(page, ".op-foot .op-go"); await until(page, ".op-bill"); ok((await S(page)).g.at === 0, "Ny kategori: one tap"); await close(page);
}
async function smyg(page) {
  await table(page, null); await play(page, "smyg"); await until(page, ".op-in"); const first = await txt(page, ".op-chip.on b"); ok(/Anton/.test(first), "Smygjakten needs names: mine is there already", first);
  for (const n of ["Lisa", "Oskar", "Ida"]) { await page.fill(".op-in", n); await page.press(".op-in", "Enter"); } await wait(page, 200); ok((await ev(page, () => document.querySelectorAll(".op-chip.on").length)) === 4 && /Kör med 4/.test(await txt(page, ".op-foot .op-go")), "three names typed, Enter goes on to the next"); await shot(page, "smyg-1"); await tap(page, ".op-foot .op-go");
  const ms = []; for (let i = 0; i < 4; i++) { await until(page, ".op-hold"); if (i === 1) { const m0 = (await S(page)).mis[1]; await tap(page, ".op-foot .op-sec"); await wait(page, 200); ok((await S(page)).mis[1] !== m0, "Ge mig ett annat: free, another mission"); } ms.push(await hold(page, async () => { if (i === 0) await shot(page, "smyg-2"); return txt(page, ".op-word"); })); await tap(page, ".op-foot .op-go"); }
  ok(new Set(ms).size === 4 && ms.every((m) => /^Få (Anton|Lisa|Oskar|Ida) att /.test(m)), "4 people, 4 missions", ms); ok(/Stoppa undan telefonen/.test(await txt(page, ".op-big")), "the phone goes into the pocket"); await shot(page, "smyg-3"); await tap(page, ".op-foot .op-go"); await wait(page, 700); ok(await ev(page, () => !PN.onephone._state()), "the map is back, the hunt goes on");
  await page.tap("#pn-ikv2"); await until(page, ".sn-hunt"); ok(!ms.some((m) => (ms, document => false)) && /Smygjakten pågår/.test(await txt(page, ".sn-hunt")), "the sheet shows one line: Smygjakten pågår, and no mission"); await settle(page, 1200); await shot(page, "smyg-row"); await page.tap(".sn-hunt"); await until(page, "#op.op-shome"); await shot(page, "smyg-4");
  const s = await S(page), b = s.tgt[1]; await tap(page, ".op-foot .op-go"); await tap(page, '.op-pers[data-i="1"]'); await until(page, "#op.op-sshow"); ok((await txt(page, ".op-big")).includes("Få " + s.names[b] + " att"), "Lisa did it: all see the mission, the target answers"); await shot(page, "smyg-5"); await tap(page, ".op-foot .op-go"); await until(page, ".op-plus1"); await wait(page, 500); await shot(page, "smyg-6"); const s2 = await S(page); ok(s2.pts[1] === 1 && s2.tgt[1] !== b && s2.mis[1] !== s.mis[1], "1 point, a new target and a new mission"); await tap(page, ".op-foot .op-go"); await until(page, ".op-hold"); await hold(page); await tap(page, ".op-foot .op-go"); await wait(page, 300);
  await tap(page, ".op-foot .op-sec"); await until(page, "#op.op-shome"); await tap(page, ".op-foot .op-sec"); await tap(page, '.op-pers[data-i="0"]'); await tap(page, '.op-pers[data-i="3"]'); await until(page, ".op-plus1"); ok((await S(page)).pts[3] === 1, "Ida saw through Anton: the point is hers"); await tap(page, ".op-foot .op-go"); await hold(page); await tap(page, ".op-foot .op-go"); await tap(page, ".op-foot .op-sec");
  await until(page, "#op.op-shome"); await tap(page, ".op-row .op-sec", 1); await tap(page, ".op-ask .op-go"); let n = 0; while (/op-stell/.test(await cls(page)) && n < 9) { if (!n) { await wait(page, 400); await shot(page, "smyg-7"); } n++; await tap(page, ".op-foot .op-go"); await wait(page, 120); } ok(n === 4, "Avsluta och avslöja: all four missions are read out", n); await until(page, "#op.op-send"); await wait(page, 600); await shot(page, "smyg-8"); ok(/Delad seger|vann/.test(await txt(page, ".gs-hero")), "the podium"); await close(page);
}
async function rest(page) {
  // the room lobby of Imposter, alone: a way to one phone · the hub of a group · every text fits at 360 x 640
  await ev(page, (g) => SPEL.open(g), { id: GID, name: "Ludvika Lager" }); await until(page, ".sn-hub .sn-tile"); await wait(page, 500); ok(await ev(page, () => { const h = document.querySelector(".sn-hub"), c = document.querySelector(".sp-cards"); return !!(h && c && h.compareDocumentPosition(c) & 4) && h.querySelectorAll(".sn-chip").length >= 3; }), "Grupper > Spel: the games for one phone stand over the list"); await shot(page, "hub");
  await page.tap(".sn-hub .sn-tile"); ok(await until(page, "#op:not([hidden]) .op-main", 6000), "one tap in the hub: the first card"); await wait(page, 900); ok(await ev(page, () => !!PN.onephone._state() && !SPEL_UI.isOpen()), "the hub is closed under it"); await close(page);
}
(async () => {
  const b = await (WK ? pw.webkit : pw.chromium).launch(WK ? {} : { executablePath: require("./env.js").CHROME || undefined });
  const errs = [], { ctx, page } = await ctxFor(b, { width: 390, height: 844 }, { ua: WK ? "ios" : undefined }); page.on("pageerror", (e) => errs.push(e.message.slice(0, 200)));
  await boot(page);
  if (!(await ev(page, () => !!(window.PN && PN.spelnu)))) { ok(false, "tap 1, Min kväll: the tile Spela nu (old code: no such thing, the way to the first card is 6 taps)"); console.log("SUMMARY pass " + pass + " fail " + fail); await b.close(); process.exit(1); }
  for (const [n, f] of Object.entries({ door, imp: imposter, pot: potato, tio, tju: tjugan, smyg, rest })) if (want(n)) { try { await f(page); } catch (e) { ok(false, n + " stopped: " + String(e.message).split("\n")[0]); await shot(page, "fail-" + n); await ev(page, () => { try { PN.onephone.close(); } catch (x) {} try { document.getElementById("sheet-close").click(); } catch (x) {} }).catch(() => {}); await wait(page, 900); } }
  ok(!errs.length, "no errors in the page", errs);
  await ctx.close(); await b.close(); console.log("SUMMARY pass " + pass + " fail " + fail); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
