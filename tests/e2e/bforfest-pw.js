// lane bforfest (games Wave B, 19 Dec 2026; ops plan/games/t2 T11 Kungaleken + T12 Förfestläget, SYNTHESIS §1 #10):
// Förfest = ONE pass-the-phone game with modes (Förfest-mix / Armé / Kungen), a level (Mild / Mellan / Het), honest counts,
// no repeats, no Systemet line, Passa on every card, an end summary, Kungen with names + turns + a rules strip + 4 crowns,
// "Fortsätt" after a phone call, haptics. Each check FAILS on the old code (big-update 6f072758: 3 modes u/k/s that start at
// once, a session-only "used" list, the Systemet line, no pass, Kungaleken in the Spel overlay with "45/52").
// Screenshots (428x926): $TEST_OUT/bforfest/.  Usage: node bforfest-pw.js <port> [chromium|webkit]
const { ctxFor, boot, wait, GID } = require("./ds-helpers.js");
const pw = require("playwright");
const ENG = ({ wk: "webkit" })[process.argv[3]] || process.argv[3] || "chromium";
const OUT = require("./env.js").OUT + "bforfest/";
require("fs").mkdirSync(OUT, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
let pass = 0, fail = 0;
const ok = (n, c, i) => { console.log((c ? "PASS " : "FAIL ") + "[" + ENG + "] " + n, c ? "" : (i === undefined ? "" : JSON.stringify(i).slice(0, 500))); c ? pass++ : fail++; };
const G = { id: GID, name: "Ludvika Lager" };
const VP = { width: 428, height: 926 };
const MEMBERS = ["Lisa", "Oskar", "Nisse"];

async function open(browser, o = {}) {
  const { ctx, page } = await ctxFor(browser, VP, { ua: ENG === "webkit" ? "ios" : undefined });
  await ctx.addInitScript((store) => {
    window.__vib = []; try { navigator.vibrate = (p) => { window.__vib.push(p); return true; }; } catch (e) {}
    if (store) window.OLNU_STORE = true;
  }, !!o.store);
  await page.route(/rest\/v1\/rpc\/group_status\b/, (r) => J(r, [{ name: "Anton", is_me: true, beers: 0, live: true }].concat(MEMBERS.map((n) => ({ name: n, is_me: false, beers: 0, live: true })))));
  await boot(page);
  return { ctx, page };
}
const until = (page, fn, arg, ms = 15000) => page.waitForFunction(fn, arg, { timeout: ms, polling: 150 }).then(() => true, () => false);
const shot = (page, n) => page.screenshot({ path: OUT + ENG + "-" + n + ".png" }).catch(() => {});
const click = (page, sel) => page.evaluate((s) => { const b = document.querySelector(s); if (b && !b.disabled) { b.click(); return true; } return false; }, sel);
const txt = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((x) => x.textContent.replace(/\s+/g, " ").trim()).join(" | "), sel);
async function ffOpen(page, o) {
  await page.evaluate(([g, o]) => window.FORFEST.open(g, o), [G, o || null]);
  await until(page, () => document.querySelector(".ff-gob:not([disabled]), .ff-reset:not([disabled])") && window.PN && PN.forfestKung && PN.gameshell);
  await wait(page, 300);
}
const goN = (page) => page.evaluate(() => { const b = document.querySelector(".ff-gob"); const m = b && /(\d+)/.exec(b.textContent); return m ? +m[1] : -1; });

(async () => {
  const browser = await pw[ENG].launch(ENG === "chromium" && require("./env.js").CHROME ? { executablePath: require("./env.js").CHROME } : {});
  try {
    /* 1. start screen: 3 modes, a level row, no Skamstreck, no Systemet line, one honest "Kör" count */
    {
      const { ctx, page } = await open(browser);
      await ffOpen(page);
      const s = await page.evaluate(() => ({
        modes: [...document.querySelectorAll(".ff-mode")].map((b) => b.className.match(/m-(\w+)/)[1]),
        spice: [...document.querySelectorAll(".ff-spice")].length, on: (document.querySelector(".ff-spice.on") || {}).className,
        packs: [...document.querySelectorAll(".ff-pack")].map((b) => b.textContent), all: document.querySelector(".ff-start").textContent,
        players: window.FORFEST._state().players.map((p) => p.name) }));
      ok("one game, 3 modes: Förfest-mix / Armé / Kungen (old: Uppvärmning / Kaos / Skyttegraven)", JSON.stringify(s.modes) === '["mix","arme","kung"]', s.modes);
      ok("level row Mild / Mellan / Het, Mellan is the default (T12-06)", s.spice === 3 && /s-2/.test(s.on), s);
      ok("Straff: no Skamstreck in Förfest (no tally, no shame list; T12-04)", s.packs.length >= 2 && !s.packs.some((p) => /Skamstreck/.test(p)), s.packs);
      ok("no Systemet line on the start screen (T12-03)", !/Systemet|stängt|öppnar/.test(s.all), s.all.slice(0, 300));
      ok("players = me + the group members", ["Anton", ...MEMBERS].every((n) => s.players.includes(n)), s.players);
      const n2 = await goN(page);
      await click(page, ".ff-spice.s-3"); await wait(page, 200);
      const het = await page.evaluate(() => ({ note: !!document.querySelector(".ff-het"), n: +(/(\d+)/.exec(document.querySelector(".ff-gob").textContent) || [0, 0])[1] }));
      await shot(page, "01-start-het");
      ok("Het is opt-in: a note shows and the count grows (new Het cards)", het.note && het.n > n2, { het, n2 });
      await click(page, ".ff-spice.s-1"); await wait(page, 200);
      const n1 = await goN(page);
      ok("Mild has fewer cards than Mellan; each tile shows its own count", n1 > 50 && n1 < n2, { n1, n2 });
      await click(page, ".ff-spice.s-3"); await wait(page, 100);
      await page.evaluate(() => window.FORFEST.close()); await wait(page, 700);
      await ffOpen(page);
      ok("Het is never saved: a new open starts on Mellan again", await page.evaluate(() => window.FORFEST._state().spice === 2));
      await shot(page, "02-start");
      await click(page, ".ff-mode.m-arme"); await wait(page, 150); await click(page, ".ff-gob"); await wait(page, 300);
      await page.evaluate(() => { window.FORFEST._guard(0); for (let i = 0; i < 6; i++) document.querySelector(".ff-next").click(); });
      await wait(page, 400); await shot(page, "02b-arme-card");
      ok("Armé deals army-theme cards only", await page.evaluate(() => { const st = window.FORFEST._state(); return st.hist.filter((c) => c.id).every((c) => /s/.test(window.FORFEST._pure.cardsOf(window.FORFEST_CONTENT, "sv").find((x) => x.id === c.id).modes)); }));
      await ctx.close();
    }

    /* 2. honest count + no repeat (T12-01, T12-08, T12-16): the promised count is dealt to the end; the end summary; seen stays */
    {
      const { ctx, page } = await open(browser, { store: true });
      await ffOpen(page);
      await click(page, ".ff-spice.s-1"); await wait(page, 200);
      const N = await goN(page);
      await page.evaluate(() => window.FORFEST._guard(0));
      await click(page, ".ff-gob"); await wait(page, 400);
      const run = await page.evaluate(async () => {
        const st = () => window.FORFEST._state(), out = { ids: [], types: {}, starts: 0, ends: 0, lvl: [], drink: 0, warm: [], pills: 0 };
        const C = window.FORFEST_CONTENT, cards = window.FORFEST._pure.cardsOf(C, "sv"), map = {}; cards.forEach((c) => { map[c.id] = c; });
        const drink = new Set(C.drinkIds);
        for (let i = 0; i < 600; i++) {
          document.querySelector(".ff-next").click();
          const c = st().hist[st().pos];
          if (c.empty) { out.pills = document.querySelectorAll(".ff-vir .ff-vc").length; out.nextOff = document.querySelector(".ff-next").disabled; break; }
          out.types[c.type] = (out.types[c.type] || 0) + 1;
          if (c.id) { out.ids.push(c.id); out.lvl.push(map[c.id].lvl); if (drink.has(c.id)) out.drink++; if (out.ids.length <= 5) out.warm.push(c.type + ":" + map[c.id].lvl); }
          if (c.vid) out.starts++; if (c.type === "virusEnd") out.ends++;
          if (i === 30) out.vib = (window.__vib || []).length;
        }
        out.end = document.querySelector(".ff-card").textContent;
        return out;
      });
      ok("T12-01 the 'Kör' count = the cards really dealt (Mild, store build): " + N, run.ids.length === N && new Set(run.ids).size === N, { N, dealt: run.ids.length, uniq: new Set(run.ids).size });
      ok("Mild deals only level-1 cards", run.lvl.every((l) => l === 1), run.lvl.filter((l) => l !== 1).length);
      ok("store build: no drink-tagged card is dealt (C1 tags)", run.drink === 0, run.drink);
      ok("T12-15 the first 5 cards are light ones (questions, categories, easy challenges)", run.warm.every((x) => /^(mest|aldrig|kat|utm):1$/.test(x)), run.warm);
      ok("T12-16 every virus/kapten rule ends before the end card; no rule pills on the end card", run.starts === run.ends && run.pills === 0, { s: run.starts, e: run.ends, p: run.pills });
      ok("T12-16 'Nästa' is off on the end card", run.nextOff === true);
      ok("T12-07 end summary: cards, minutes, 3 buttons", /kort på \d+ min/.test(run.end) && /Spela igen|Blanda om allt/.test(run.end) && /Byt läge/.test(run.end) && /Klart/.test(run.end), run.end);
      ok("T12-11 haptics on the cards", run.vib >= 20, run.vib);
      await shot(page, "05-end-summary");
      await page.evaluate(() => [...document.querySelectorAll(".ff-endb button")].find((b) => /Byt läge/.test(b.textContent)).click()); await wait(page, 300);
      const after = await page.evaluate(() => ({ mix: document.querySelector(".ff-mode.m-mix .ff-mc").textContent, reset: !!document.querySelector(".ff-reset") }));
      ok("back on the start: Mix Mild shows 0 new cards and offers 'Blanda om allt'", /^0 /.test(after.mix) && after.reset, after);
      // a NEW page in the same browser profile: localStorage stays, sessionStorage (the old "used" list) does not.
      // (No reload + goto: that double load timed out in WebKit on CI run ci/bforfest-1.)
      await page.close(); const p2 = await ctx.newPage();
      await p2.route(/rest\/v1\/rpc\/group_status\b/, (r) => J(r, [{ name: "Anton", is_me: true, beers: 0, live: true }].concat(MEMBERS.map((n) => ({ name: n, is_me: false, beers: 0, live: true })))));
      await boot(p2); await ffOpen(p2); await click(p2, ".ff-spice.s-1"); await wait(p2, 200);
      const again = await p2.evaluate(() => document.querySelector(".ff-mode.m-mix .ff-mc").textContent);
      ok("T12-08 no repeats across nights: after a reload the seen cards stay out (localStorage, 30 days)", /^0 /.test(again), again);
      await ctx.close();
    }

    /* 3. Passa + Visa aldrig igen + the virus strip (T12-10, T12-14) */
    {
      const { ctx, page } = await open(browser);
      await ffOpen(page); await page.evaluate(() => window.FORFEST._guard(0));
      await click(page, ".ff-gob"); await wait(page, 300);
      const r = await page.evaluate(async () => {
        const st = () => window.FORFEST._state();
        let vir = null;
        for (let i = 0; i < 200 && !vir; i++) { document.querySelector(".ff-next").click(); const c = st().hist[st().pos]; if (c.vid) vir = c; }
        const pill = document.querySelectorAll(".ff-vir .ff-vc").length;
        return { vir: !!vir, pill, label: vir && st().g.viruses.map((v) => v.label).join("|") };
      });
      await shot(page, "03-card-virus-strip");
      await click(page, ".ff-vir .ff-vc"); await wait(page, 150);
      const open1 = await page.evaluate(() => ({ exp: (document.querySelector(".ff-vir .ff-vc") || {}).getAttribute && document.querySelector(".ff-vir .ff-vc").getAttribute("aria-expanded"), drop: !!document.querySelector(".ff-vdrop") }));
      ok("T12-14 a rule pill opens on tap (full text + 'Ta bort')", r.vir && r.pill >= 1 && open1.exp === "true" && open1.drop, { r, open1 });
      const before = await page.evaluate(() => window.FORFEST._state().g.viruses.length);
      await click(page, ".ff-pass"); await wait(page, 200);
      const p = await page.evaluate(() => { const st = window.FORFEST._state(), c = st.hist[st.pos - 1]; return { passed: !!c.passed, vid: c.vid, on: st.g.viruses.map((v) => v.id) }; });
      ok("T12-10 Passa on a virus card: the next card, and that virus does not start", p.passed && !!p.vid && !p.on.includes(p.vid), { before, p });   // the next card may start its own rule
      const id = await page.evaluate(() => { const st = window.FORFEST._state(); return st.hist[st.pos].id; });
      await shot(page, "04-card-pass-ban");
      await click(page, ".ff-ban"); await wait(page, 200);
      const ban = await page.evaluate(() => JSON.parse(localStorage.getItem("olnu.ffBan") || "{}"));
      ok("'Visa aldrig igen' stores the card for this group", !!id && Object.values(ban).some((l) => l.includes(id)), { id, ban });
      await ctx.close();
    }

    /* 4. Kungen inside Förfest (T11): names + turns, crowns, rules strip, double-tap guard, card tap = nothing, 4th king, the end */
    {
      const { ctx, page } = await open(browser);
      await ffOpen(page);
      await click(page, ".ff-mode.m-kung"); await wait(page, 200);
      const go = await txt(page, ".ff-gob");
      await click(page, ".ff-gob"); await wait(page, 400);
      const intro = await txt(page, ".ff-card");
      ok("Kungen starts inside Förfest with an intro that names who begins", /Kungen/.test(go) && /börjar/.test(intro), { go, intro });
      // double tap on Nästa = one card (T11-08); a tap on the card does nothing
      await page.evaluate(() => { const b = document.querySelector(".ff-next"); b.click(); b.click(); });
      await wait(page, 100);
      const n1 = await page.evaluate(() => window.FORFEST._state().g.drawn);
      const box = await page.evaluate(() => { const r = document.querySelector(".ffk-face").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await wait(page, 500); await page.mouse.click(box.x, box.y); await wait(page, 300);
      const n2 = await page.evaluate(() => window.FORFEST._state().g.drawn);
      ok("T11-08 a double tap draws ONE card, a tap on the card draws none", n1 === 1 && n2 === 1, { n1, n2 });
      await shot(page, "06-kung-card");
      await page.evaluate(() => window.FORFEST._guard(0));
      const run = await page.evaluate(() => {
        const st = () => window.FORFEST._state(), out = { who: [], crowns: [], tum: 0, strip: 0, pens: new Set(), next: [] };
        const names = st().players.filter((p) => p.on).map((p) => p.name);
        out.names = names;
        for (let i = 0; i < 60; i++) {
          document.querySelector(".ff-next").click();
          const c = st().hist[st().pos];
          if (c.empty) { out.end = document.querySelector(".ff-card").textContent; out.nextOff = document.querySelector(".ff-next").disabled; break; }
          out.who.push(c.who);
          out.crowns.push([document.querySelectorAll(".ffk-crowns i.on").length, c.kings]);
          if (c.kind === "tum") { out.tum++; out.strip = Math.max(out.strip, [...document.querySelectorAll(".ff-vir .ff-vc")].filter((x) => /Tummästare: /.test(x.textContent)).length); }
          document.querySelectorAll(".ff-card .ff-pen").forEach((x) => out.pens.add(x.textContent));
          if (/drar/.test((document.querySelector(".ffk-who") || {}).textContent || "")) out.next.push(1);
          if (c.last) { out.last = document.querySelector(".ff-card").textContent; out.hat = document.querySelectorAll(".ffk-hat li").length; out.top = document.querySelector(".ff-top").textContent; break; }
        }
        out.pens = [...out.pens];
        return out;
      });
      await shot(page, "09-kung-4th-king");
      await page.evaluate(() => document.querySelector(".ff-next").click()); await wait(page, 300);
      Object.assign(run, await page.evaluate(() => ({ end: document.querySelector(".ff-card").textContent, nextOff: document.querySelector(".ff-next").disabled })));
      await shot(page, "10-kung-end");
      const turnsOk = run.who.every((w, i) => w === run.names[(i + 1) % run.names.length]);
      ok("T11-01 names + turn order: every card says who draws, in order", turnsOk && run.next.length === run.who.length, { names: run.names, who: run.who.slice(0, 8) });
      ok("T11-07 4 crowns that fill up (no '45/52')", run.crowns.every(([a, b]) => a === b) && !/\/52/.test(run.top || ""), run.crowns.slice(-3));
      ok("T11-02 the rules strip shows the Tummästare after a five", run.tum === 0 || run.strip === 1, run);
      ok("T11-09 the 4th king: 'Kung: <name>!' + the hat notes", /Kung: \w+!/.test(run.last || "") && run.hat >= 3, { last: run.last, hat: run.hat });
      ok("T11-03 penalty words vary over the deck (Utmaning)", run.pens.length > 2, run.pens);
      ok("the end: summary + 'Nästa' off", /Byt läge/.test(run.end || "") && run.nextOff === true, run.end);
      await ctx.close();
    }

    /* 5. Kungen: the J card takes a typed rule; "Fortsätt" after leaving (T11-14); the hub's Förfest card opens here */
    {
      const { ctx, page } = await open(browser);
      await ffOpen(page);
      await click(page, ".ff-mode.m-kung"); await click(page, ".ff-gob"); await wait(page, 300);
      await page.evaluate(() => { const st = window.FORFEST._state(); st.g.deck.push([10, 2]); });   // a J on top
      await page.evaluate(() => document.querySelector(".ff-next").click()); await wait(page, 300);
      await page.fill(".ff-rinp", "Ingen säger ja");
      await page.evaluate(() => document.querySelector(".ff-rform button").click()); await wait(page, 200);
      const rule = await txt(page, ".ff-vir .ff-vc");
      ok("T11-02 the J card: the typed rule shows in the strip with its cards left", /Ingen säger ja · 12/.test(rule), rule);
      await shot(page, "07-kung-rule");
      await page.evaluate(() => window.FORFEST._guard(0));
      for (let i = 0; i < 4; i++) await page.evaluate(() => document.querySelector(".ff-next").click());
      const was = await page.evaluate(() => { const st = window.FORFEST._state(); return { drawn: st.g.drawn, text: document.querySelector(".ff-card").textContent }; });
      await page.evaluate(() => document.querySelector(".ff-back").click()); await wait(page, 200);
      await page.evaluate(() => document.querySelector(".ff-ask-go").click()); await wait(page, 300);
      await page.evaluate(() => window.FORFEST.close()); await wait(page, 700);
      await ffOpen(page);
      const res = await txt(page, ".ff-resume");
      await shot(page, "08-resume");
      await click(page, ".ff-resume"); await wait(page, 300);
      const now = await page.evaluate(() => { const st = window.FORFEST._state(); return { drawn: st.g.drawn, text: document.querySelector(".ff-card").textContent, playing: st.playing }; });
      ok("T11-14 'Fortsätt förra spelet' brings back the same card and deck", /Fortsätt/.test(res) && now.playing && now.drawn === was.drawn && now.text === was.text, { res, was, now });
      await page.evaluate(() => window.FORFEST.close()); await wait(page, 700);
      // r-games R-42 (review 26 Dec): the Spel hub's Förfest card = straight into Förfest, no mode pick there; the last mode is picked
      await page.evaluate((g) => window.SPEL.open(g), G);
      await until(page, () => !!document.querySelector('#sp .sp-card[data-g="forfest"]'));
      await page.evaluate(() => document.querySelector('#sp .sp-card[data-g="forfest"]').click()); await wait(page, 300);
      ok("R-42 the hub asks no mode question", !(await page.evaluate(() => !!document.querySelector(".sp-modebox"))));
      const hub = await until(page, () => { const r = document.getElementById("ff"); return r && !r.hidden && document.querySelector('.ff-mode.m-kung[aria-checked="true"]'); });
      ok("the hub's Förfest card opens Förfest with the last mode (Kungen) picked (one game)", hub && await page.evaluate(() => !(window.SPEL_UI && window.SPEL_UI.isOpen())));
      await ctx.close();
    }
  } catch (e) { console.log("FAIL crash", e && e.stack || e); fail++; }
  await browser.close();
  console.log(`\nSUMMARY bforfest-pw [${ENG}]: ${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})();
