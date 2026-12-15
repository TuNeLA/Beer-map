// sweepH-pw.js — lane sweepH (15 Dec 2026, PLAN G19 G20 G21 G24 + sweepE leftovers). Mocked Supabase.
//   inbox  G19: an Inkorg row older than today says WHICH day ("igår 21:40", "mån 21:40", "4/11"), not "1 d" / "3 d" (inbox.js ago)
//   note   G24: the beta log note (stays until answered, O-5) lets map taps through; only its 2 buttons take taps (pnds.css)
//   soda   G21: the LÄSK! count (drawn glyph + number) by the driver's name: group tile + Medlemmar row; an old server (no
//               drivers_lask_for, SQL 0548) = no badge and SKJUTS stays on (skjuts.js)
//   friend sweepE leftover (T-32): friend "⋯" = ONE action sheet at the bottom (Skriv, Bjud in, Ta bort vän, Blockera, Avbryt)
//   code   sweepE leftover (DR-15): "Har du en kod? Gå med" is a muted text button, not amber (pnui.css)
//   ride   sweepE leftover: the ride extras (car note) sit under "Jag kör ikväll" in Min kväll (pnikv.js); a redraw keeps the text
//   chat   G27 (T-60): at 360 px the chat field's placeholder ends with "…", not cut mid-word (pnds.css)
// Old code: every part FAILs (checked on big-update d84d9670). 390x844 Chromium, or iPhone 13 Pro Max 428x926 (wk = WebKit).
// Usage: node sweepH-pw.js <port> [wk|-] [part,part]
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const pw = require("playwright");
const fs = require("fs");
const WK = process.argv[3] === "wk";
const PARTS = (process.argv[4] || "inbox,note,soda,friend,code,ride,chat").split(",");
const SP = require("./env.js").OUT + "sweepH/";
fs.mkdirSync(SP, { recursive: true });
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + (WK ? "[wk] " : "") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 500)); };
const J = (r, b, st) => r.fulfill({ status: st || 200, contentType: "application/json", body: JSON.stringify(b) });
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const shot = (page, n) => page.screenshot({ path: SP + (WK ? "wk-" : "") + n + ".png" }).catch(() => {});
const VP = WK ? { width: 428, height: 926 } : { width: 390, height: 844 };
const EMO = /\p{Extended_Pictographic}/u;
const ago = (m) => new Date(Date.now() - m * 60e3).toISOString();

async function open(browser, o = {}) {
  const { ctx, page } = await ctxFor(browser, VP, o);
  if (WK) await ctx.addInitScript((ua) => { try { Object.defineProperty(navigator, "userAgent", { get: () => ua }); } catch (e) {} }, IPHONE);
  if (o.noLoc) await ctx.clearPermissions();
  const calls = [];
  page.on("request", (q) => { const m = q.url().match(/rest\/v1\/rpc\/(\w+)/); if (m) calls.push(m[1]); });
  if (o.route) await o.route(page);
  await boot(page);
  await page.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((t) => t.remove()));
  return { ctx, page, calls };
}
async function step(name, f) {
  try { await f(); } catch (e) { fail++; console.log("FAIL " + (WK ? "[wk] " : "") + name + " threw: " + String(e && e.message).split("\n")[0]); }
}
const closeSheet = async (page) => { await page.evaluate(() => { const s = document.getElementById("sheet"); if (s && !s.hidden) document.getElementById("sheet-close").click(); }); await wait(page, 700); };
async function groupsTab(page, t) {
  await page.evaluate((t) => { document.querySelectorAll(".toast").forEach((x) => x.remove()); try { localStorage.setItem("olnu.gtab", t); } catch (e) {} document.getElementById("btn-groups").click(); }, t);
  await wait(page, 1300);
  await page.evaluate((t) => { const b = document.querySelector('.inv-tabs button[data-t="' + t + '"]'); if (b && b.getAttribute("aria-selected") !== "true") b.click(); }, t);
  await wait(page, 1800);
}

(async () => {
  const browser = WK ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: require("./env.js").CHROME });
  if (WK) { const nc = browser.newContext.bind(browser); browser.newContext = (o) => nc(Object.assign({}, o, { serviceWorkers: "block" })); }
  try {
    // ---------- G19 Inkorg day label ----------
    if (PARTS.includes("inbox")) await step("inbox", async () => {
      const feed = [[30, "a"], [26 * 60, "b"], [3 * 24 * 60, "c"], [10 * 24 * 60, "d"]].map(([m, t], i) => ({ id: 900 + i, kind: "ute", title: "Rad " + t, body: "x", url: "/", why: "cap", at: ago(m), seen: false }));
      const { ctx, page } = await open(browser, { route: (p) => p.route(/rest\/v1\/rpc\/my_ntf_feed\b/, (r) => J(r, { v: 1, items: feed })) });
      await page.evaluate(() => window.INBOX && window.INBOX.open()); await wait(page, 2500);
      const g = await page.evaluate(() => [...document.querySelectorAll("#sheet-body .ib-ntf")].map((li) => [li.querySelector(".ib-t").textContent, li.querySelector(".ib-ago").textContent]));
      const by = Object.fromEntries(g);
      ok("G19 today: '30 min'", by["Rad a"] === "30 min", g);
      ok("G19 yesterday: 'igår HH:MM' (was '1 d')", /^igår \d\d:\d\d$/.test(by["Rad b"] || ""), g);
      ok("G19 3 days ago: the weekday + time (was '3 d')", /^(mån|tis|ons|tors|fre|lör|sön) \d\d:\d\d$/.test(by["Rad c"] || ""), g);
      ok("G19 10 days ago: the date d/m (was '10 d')", /^\d{1,2}\/\d{1,2}$/.test(by["Rad d"] || ""), g);
      const one = await page.evaluate(() => { const e = document.querySelector("#sheet-body .ib-ntf .ib-ago"); const r = e.getBoundingClientRect(); return { h: r.height, ws: getComputedStyle(e).whiteSpace }; });
      ok("G19 the label stays one line", one.ws === "nowrap" && one.h < 24, one);
      await shot(page, "inbox");
      await ctx.close();
    });

    // ---------- G24 log note lets map taps through ----------
    if (PARTS.includes("note")) await step("note", async () => {
      const { ctx, page } = await open(browser, { noLoc: true });
      let got = false;
      for (let i = 0; i < 50 && !got; i++) { await page.evaluate(() => document.querySelectorAll("#toasts .toast, .dl-cap").forEach((x) => x.remove())); await wait(page, 1000); got = !!(await page.$("#pnlog-note")); }
      ok("G24 the note shows", got);
      const g = await page.evaluate(() => {
        const n = document.getElementById("pnlog-note"); if (!n) return null;
        const r = n.getBoundingClientRect(), t = n.querySelector(".mn-note-t").getBoundingClientRect(), b = [...n.querySelectorAll("button")].map((x) => x.getBoundingClientRect());
        const at = (x, y) => { const e = document.elementFromPoint(x, y); return { inNote: !!(e && n.contains(e)), btn: !!(e && e.closest && e.closest("#pnlog-note button")), tag: e ? (e.id || e.className || e.tagName).toString().slice(0, 40) : null }; };
        const bl = Math.min(...b.map((x) => x.left));
        return { text: at(t.left + t.width / 2, t.top + t.height / 2), corner: at(r.left + 8, r.bottom - 8), rowLeft: at((r.left + bl) / 2, b[0].top + b[0].height / 2),
          ok: at(b[1].left + b[1].width / 2, b[1].top + b[1].height / 2), off: at(b[0].left + b[0].width / 2, b[0].top + b[0].height / 2), pe: getComputedStyle(n).pointerEvents };
      });
      ok("G24 a tap on the note's text goes to the map (not the note)", !!g && !g.text.inNote && !g.corner.inNote && !g.rowLeft.inNote, g);
      ok("G24 its 2 buttons still take taps (Ändra / OK)", !!g && g.ok.btn && g.off.btn, g);
      await shot(page, "note");
      await page.evaluate(() => { const b = document.querySelector("#pnlog-note .pnlog-note-ok"); if (b) b.click(); }); await wait(page, 500);
      ok("G24 OK still closes it", !(await page.$("#pnlog-note")));
      await ctx.close();
    });

    // ---------- G21 soda count by the driver ----------
    if (PARTS.includes("soda")) await step("soda", async () => {
      for (const old of [false, true]) {
        const { ctx, page, calls } = await open(browser, old ? { route: (p) => p.route(/rest\/v1\/rpc\/drivers_lask_for\b/, (r) => J(r, { code: "PGRST202", message: "Could not find the function public.drivers_lask_for(p_group_id) in the schema cache" }, 404)) } : {});
        await groupsTab(page, "g");
        if (await page.$(".glist .gcard")) { await page.evaluate(() => document.querySelector(".glist .gcard .gmain, .glist .gcard").click()); await wait(page, 2500); }
        await page.waitForSelector(".skj-gi:not([hidden]) .skj-card", { timeout: 8000 }).catch(() => {});
        const t = await page.evaluate(() => { const s = document.querySelector(".skj-gi:not([hidden]) .skj-txt small"); if (!s) return null; const b = s.querySelector(".skj-lask");
          return { txt: s.textContent, b: b ? { t: b.textContent, aria: b.getAttribute("aria-label"), svg: !!b.querySelector("svg"), anim: getComputedStyle(b).animationName } : null, html: s.innerHTML.length }; });
        if (!old) {
          ok("G21 group tile: Lisa + the soda glyph + 2 (drawn icon, no emoji)", !!t && /Lisa/.test(t.txt) && !!t.b && t.b.t === "2" && t.b.svg && !EMO.test(t.txt), t);
          ok("G21 the badge is information only: aria '2 läsk ikväll', no motion", !!t && !!t.b && t.b.aria === "2 läsk ikväll" && (t.b.anim === "none" || !t.b.anim), t);
          ok("G21 drivers_lask_for was read with the drivers", calls.includes("drivers_lask_for"), calls.filter((c) => /driver/.test(c)));
          await page.evaluate(() => { const t = document.querySelector(".skj-gi"); if (t) t.scrollIntoView({ block: "center" }); }); await wait(page, 300);
          await shot(page, "soda-tile");
        } else {
          ok("G21 old server (no drivers_lask_for): the tile still shows Lisa, no badge, no error", !!t && /Lisa/.test(t.txt) && !t.b, t);
          ok("G21 old server: SKJUTS stays on (Skjuts? button there)", await page.evaluate(() => !!document.querySelector(".skj-gi:not([hidden]) .skj-ask")));
        }
        await ctx.close();
      }
    });

    // ---------- sweepE leftover: friend "⋯" = action sheet ----------
    if (PARTS.includes("friend")) await step("friend", async () => {
      const { ctx, page } = await open(browser, { route: (p) => p.route(/rest\/v1\/rpc\/friend_list\b/, (r) => J(r, { v: 1, groups: [],   // the person key Blockera needs (as fixs-pw)
        people: [{ k: "cccccccccccc", key: "1111aaaa2222cccc", name: "Lisa", friend: true, friend_id: "f1" }, { k: "bbbbbbbbbbbb", key: "1111aaaa2222bbbb", name: "Oskar", friend: true, friend_id: "f2" }] })) });
      await groupsTab(page, "f");
      const tap = () => page.evaluate(() => { const r = [...document.querySelectorAll(".nr-flist .nr-frow")].find((x) => /Oskar/.test(x.textContent)); const b = r && r.querySelector(".nr-more-b"); if (b) b.click(); return !!b; });
      ok("friend: Oskar's row has ⋯", await tap());
      await wait(page, 500);
      const m = await page.evaluate(() => {
        const ov = document.querySelector(".f2-as-ov"), box = ov && ov.querySelector(".f2-as"); if (!box) return null;
        const r = box.getBoundingClientRect(), rows = [...box.querySelectorAll(".f2-as-row")], row = [...document.querySelectorAll(".nr-flist .nr-frow")].find((x) => /Oskar/.test(x.textContent));
        return { head: (box.querySelector(".f2-as-h") || {}).textContent, rows: rows.map((b) => b.textContent.trim()), h: rows.map((b) => Math.round(b.getBoundingClientRect().height)),
          cancel: !!box.querySelector(".f2-as-cancel"), b: r.bottom, l: r.left, rr: r.right, vw: innerWidth, vh: innerHeight, emo: /\p{Extended_Pictographic}/u.test(box.innerText),
          xa: row ? row.querySelectorAll(".nr-xacts > button").length : -1, inline: !!(row && row.nextElementSibling && row.nextElementSibling.classList.contains("f2-menu")), role: box.getAttribute("role") };
      });
      ok("friend ⋯ = an action sheet at the bottom (not a row under the friend)", !!m && !m.inline && m.b >= m.vh - 40 && m.l >= 0 && m.rr <= m.vw && m.role === "dialog", m);
      ok("friend sheet: the name on top + the row's actions + Ta bort vän + Blockera + Avbryt", !!m && m.head === "Oskar" && m.rows.includes("Ta bort vän") && m.rows.includes("Blockera") && m.rows.length === m.xa + 2 && m.cancel, m);
      ok("friend sheet: rows >= 44 px, drawn icons, no emoji", !!m && m.h.every((x) => x >= 44) && !m.emo, m);
      await shot(page, "friend-sheet");
      await page.keyboard.press("Escape"); await wait(page, 300);
      ok("friend sheet: Esc closes it", !(await page.$(".f2-as-ov")));
      await tap(); await wait(page, 400);
      await page.mouse.click(10, 10); await wait(page, 300);
      ok("friend sheet: a tap on the dim layer closes it (the Vänner sheet stays)", !(await page.$(".f2-as-ov")) && await page.evaluate(() => !document.getElementById("sheet").hidden));
      await tap(); await wait(page, 400);
      await page.evaluate(() => document.querySelector(".f2-as .f2-rm").click()); await wait(page, 300);
      const c = await page.evaluate(() => { const b = document.querySelector(".f2-as.confirm"); return b ? { q: b.querySelector(".f2-q").textContent, yes: !!b.querySelector(".f2-yes"), emo: /\p{Extended_Pictographic}/u.test(b.innerText) } : null; });
      ok("friend sheet: Ta bort vän asks in the same panel (no emoji)", !!c && /Oskar/.test(c.q) && c.yes && !c.emo, c);
      await shot(page, "friend-confirm");
      await page.evaluate(() => document.querySelector(".f2-as .f2-no").click()); await wait(page, 300);
      ok("friend sheet: Avbryt in the question goes back to the list", await page.evaluate(() => !!document.querySelector(".f2-as:not(.confirm) .f2-blk")));
      await page.evaluate(() => document.querySelector(".f2-as .f2-blk").click()); await wait(page, 1200);
      const sf = await page.evaluate(() => ({ sf: !!document.querySelector(".sf-ov"), as: !!document.querySelector(".f2-as-ov") }));
      ok("friend sheet: Blockera closes it and opens the block sheet", sf.sf && !sf.as, sf);
      await ctx.close();
    });

    // ---------- sweepE leftover: "Har du en kod?" muted ----------
    if (PARTS.includes("code")) await step("code", async () => {
      const { ctx, page } = await open(browser);
      await groupsTab(page, "g");
      const g = await page.evaluate(() => {
        const j = document.querySelector("#inv-pane-g .pn-textlink"); if (!j) return null;
        const probe = document.createElement("span"); document.body.appendChild(probe);
        const col = (v) => { probe.style.color = "var(" + v + ")"; return getComputedStyle(probe).color; };
        const o = { t: j.textContent.trim(), c: getComputedStyle(j).color, muted: col("--ds-text-2"), amber: col("--ds-amber-t"), u: getComputedStyle(j).textDecorationLine, h: j.getBoundingClientRect().height };
        probe.remove(); return o;
      });
      ok("code: 'Har du en kod? Gå med' is muted (not amber), underlined, 44 px", !!g && /Har du en kod/.test(g.t) && g.c === g.muted && g.c !== g.amber && /underline/.test(g.u) && g.h >= 44, g);
      await shot(page, "code-link");
      await ctx.close();
    });

    // ---------- sweepE leftover: ride notes in Min kväll ----------
    if (PARTS.includes("ride")) await step("ride", async () => {
      const { ctx, page } = await open(browser, { route: async (p) => {
        await p.route(/rest\/v1\/rpc\/ride_flags_get\b/, (r) => J(r, { ride_v2: true, ride_v2_more: false }));
        await p.route(/rest\/v1\/rpc\/(ride_poll|pickup_poll)\b/, (r) => J(r, { v: 1, driving: true, incoming: [], mine: null, ride: { v: 1, on: true } }));
      } });
      await page.waitForFunction(() => window.RIDE && RIDE.on() && window.SKJUTS && SKJUTS.driving(), null, { timeout: 15000 }).catch(() => {});
      await page.evaluate(() => window.PNIKV && PNIKV.open()); await wait(page, 1500);
      const g = await page.evaluate(() => { const sw = document.querySelector("#sheet-body .pn-ikm-sw"), x = sw && sw.nextElementSibling;
        return { on: !!(window.RIDE && RIDE.on()), drv: !!(window.SKJUTS && SKJUTS.driving()), next: x ? x.className : null, input: !!(x && x.querySelector(".rd-in")), save: !!(x && x.querySelector(".rd-car-save")) }; });
      ok("ride: the car note sits right under 'Jag kör ikväll' in Min kväll", g.on && g.drv && /pn-ikm-rx/.test(g.next || "") && g.input && g.save, g);
      await page.fill("#sheet-body .pn-ikm-rx .rd-in", "Röd Volvo").catch(() => {});
      await page.evaluate(() => { PNIKV.count(9); }); await wait(page, 300);
      const v = await page.evaluate(() => { const i = document.querySelector("#sheet-body .pn-ikm-rx .rd-in"); return i ? i.value : null; });
      ok("ride: a redraw of Min kväll keeps the typed car note", v === "Röd Volvo", v);
      await shot(page, "ride-note");
      await ctx.close();
    });
    // ---------- G27: chat placeholder at 360 px ----------
    if (PARTS.includes("chat")) await step("chat", async () => {
      const { ctx, page } = await ctxFor(browser, { width: 360, height: 780 });
      await boot(page);
      await page.evaluate(() => window.SOCIAL && SOCIAL.openChat({ id: "11111111-2222-3333-4444-555555555555", name: "Ludvika Lager" })); await wait(page, 2000);
      const g = await page.evaluate(() => { const i = document.querySelector("#sheet-body .chat-input .inp"); if (!i) return null; const cs = getComputedStyle(i);
        return { to: cs.textOverflow, ph: i.placeholder, w: i.clientWidth }; });
      ok("G27 360 px: the chat placeholder ends with an ellipsis (was cut mid-word)", !!g && g.to === "ellipsis", g);
      await ctx.close();
    });
  } finally {
    await browser.close();
  }
  console.log("\nsweepH: " + pass + " pass, " + fail + " fail");
  process.exit(fail ? 1 : 0);
})();
