// chat-pw.js — lane chat (1 Jan 2027, research R5-groups part 4, 6.3, 6.4). Mocked Supabase, 390 x 844, one browser start.
//   new    somebody wrote: the number on Grupper, "3 nya" + the newest line on the group's row, on the chat card of the page, the
//          line "Nytt" in the chat (it opens there), the button down; read = every number is gone
//   line   answer to ONE line (menu, swipe), the signs of the answer, "Skickar…", the jump; links; the field stays over the keyboard
//   live   a group line arrives at once (fake socket), also on the group page; a refused socket = the timer as before
//   warm   a chat that opens from the phone's old copy asks the server now, not after 7 s
//   sent   what I have sent does not come back in the field; what I have not sent does
//   voice  a voice clip that comes before the lines of text stands at its own time
//   late   my numbers come late (slow network): a tap on the chat opens it at once
//   small  the repairs: a warm no to a call-out, "Skapa event" keeps the group, the call-out row stays under Ikväll; an empty chat
//   plan   the plan of tonight on the group page: answer there, send it to Messenger / Snap in 2 taps
// Usage: node chat-pw.js <port> [wk] [new,line,live,warm,late,voice,sent,small,plan]   (wk = WebKit, the iPhone engine)
//   CHAT_PICS=<dir> CHAT_TAG=before|after = pictures for the owner
const { ctxFor, boot, wait, clickJS, GID } = require("./ds-helpers.js");
const pw = require("playwright"), WK = process.argv[3] === "wk";
const ONLY = (process.argv[WK ? 4 : 3] || "").split(",").filter(Boolean), want = (k) => !ONLY.length || ONLY.includes(k);
const PICS = process.env.CHAT_PICS || "", TAG = process.env.CHAT_TAG || "after", GID2 = "22222222-2222-3333-4444-555555555555";
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + (WK ? "[wk] " : "") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 500)); };
const J = (r, b, st) => r.fulfill({ status: st || 200, contentType: "application/json", body: JSON.stringify(b) });
const iso = (m) => new Date(Date.now() - m * 60e3).toISOString();
const pic = async (page, name) => { if (PICS) await page.screenshot({ path: `${PICS}/${name}-${TAG}.png` }); };
const noToasts = (page) => page.evaluate(() => document.querySelectorAll(".toast").forEach((t) => t.remove()));
const until = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms || 4000, polling: 50 }).then(() => true, () => false);

// ---------- the server ----------
function makeServer() {
  const n = { id: 100 };
  const S = { posts: [], calls: [], shares: [], fns: [], delay: 0 };
  const m = (name, body, min) => ({ id: n.id++, name, body, created_at: iso(min), is_me: name === "Anton" });
  S.msgs = { [GID]: [m("Lisa", "Var är ni?", 50), m("Oskar", "La Parma. Kom nu, det är fullt ös här", 44), m("Anton", "Sitter på Pitchers, kommer efter den här", 40),
    m("Oskar", "Vi sitter längst in till vänster", 12), m("Lisa", "Menyn: https://www.laparma.se/meny", 9), m("Lisa", "Ska jag beställa åt dig?", 4)],
  [GID2]: [m("Malin", "Julbordet blev bra!", 90), m("Pelle", "Vem tar bilen imorgon?", 3)] };
  S.add = (gid, name, body, min) => { const x = m(name, body, min || 0); S.msgs[gid].push(x); return x; };
  S.seen = { u: "aaaaaaaa", s: { [GID]: S.msgs[GID][2].id, [GID2]: S.msgs[GID2][0].id } };   // three new lines in the first group, one in the second
  S.invites = [];
  return S;
}
async function server(page, S) {
  await page.route(/rest\/v1\/rpc\/(my_stats|poll_v2)\b/, async (r) => { if (S.late) { S.held = (S.held || 0) + 1; while (S.late) await new Promise((res) => setTimeout(res, 100)); } return r.fallback(); });
  await page.route(/functions\/v1\/([\w-]+)/, (r) => { let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {} S.fns.push(b); return J(r, {}); });
  await page.route(/rest\/v1\/rpc\/(group_msgs|post_group_msg|my_groups|friend_list|my_invites|invite_get|invite_answer|ev_link|answer_rally|group_keep_history|event_chat|my_past_events|live_beers)\b/, async (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    S.calls.push([fn, b, Date.now()]);
    switch (fn) {
      case "group_msgs": return S.msgs[b.p_group_id] ? J(r, S.msgs[b.p_group_id].filter((x) => x.id > (b.p_after_id | 0))) : r.fallback();
      case "post_group_msg": {
        if (S.delay) await new Promise((res) => setTimeout(res, S.delay));
        S.posts.push(b.p_body); const x = S.add(b.p_group_id, "Anton", b.p_body); return J(r, { id: x.id, created_at: x.created_at });
      }
      case "my_groups": return J(r, [{ id: GID, name: "Ludvika Lager", code: "ABC234", member_count: 4, active_count: 3 }, { id: GID2, name: "Jobbet", code: "XYZ789", member_count: 9, active_count: 0 }]);
      case "friend_list": return J(r, { v: 1, groups: [{ id: GID, name: "Ludvika Lager" }, { id: GID2, name: "Jobbet" }],
        people: [["bbbbbbbbbbbb", "Oskar", GID], ["cccccccccccc", "Lisa", GID], ["dddddddddddd", "Nisse", GID], ["eeeeeeeeeeee", "Malin", GID2]].map(([key, name, g]) => ({ key, k: key, name, out: name !== "Nisse", friend: true, groups: [{ id: g, name: g === GID ? "Ludvika Lager" : "Jobbet" }] })) });
      case "my_invites": return J(r, { v: 1, now: new Date().toISOString(), invites: S.invites });
      case "invite_get": return J(r, Object.assign({ people: [] }, S.invites.find((x) => x.id === b.p_id) || {}));
      case "invite_answer": { const x = S.invites.find((y) => y.id === b.p_id); x.my_answer = b.p_answer; x.yes += b.p_answer === "yes" ? 1 : 0; return J(r, Object.assign({ people: [], push_yes: true }, x)); }
      case "ev_link": return J(r, { token: "ABC234", expires_at: new Date(Date.now() + 9e6).toISOString() });
      case "answer_rally": return J(r, { yes: 2, no: 1, maybe: 1, mine: b.p_answer });
      case "group_keep_history": return J(r, false);
      case "live_beers": return S.beers ? J(r, S.beers) : r.fallback();
    }
    return r.fallback();
  });
}
// before the app loads: what I have seen, a fake socket, a share sheet that only writes down what it gets
const before = ({ seen, live, refuse, noSeen }) => {
  try { if (!sessionStorage.getItem("cn0")) { sessionStorage.setItem("cn0", "1"); if (!noSeen) localStorage.setItem("olnu.chSeen", JSON.stringify(seen)); } sessionStorage.removeItem("olnu.liveBad"); } catch (e) {}
  try { localStorage.setItem("olnu.logNote", "1"); localStorage.setItem("olnu.installSeen", String(Date.now())); } catch (e) {}   // the beta notice and the install hint were read before (they lie over the map in the pictures)
  window.__shares = []; navigator.share = (d) => { window.__shares.push(d); return Promise.resolve(); };
  window.__ons = {}; window.__left = 0;
  const fake = (gid, on) => { window.__ons[gid] = on; setTimeout(() => on.state(refuse ? "err" : "up", refuse ? { message: "Unauthorized" } : undefined), 30); return { leave() { window.__left++; delete window.__ons[gid]; } }; };
  const t = setInterval(() => { const c = window.PN && window.PN.chatLive; if (c) { if (live) c._transport = fake; else c._transport = () => ({ leave() {} }); clearInterval(t); } }, 5);
};
async function open(browser, S, o = {}) {
  const { ctx, page } = await ctxFor(browser, { width: 390, height: 844 }, Object.assign({ ua: "ios" }, o));
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await ctx.addInitScript(before, { seen: S.seen, live: o.live, refuse: o.refuse, noSeen: o.noSeen });
  await server(page, S); await boot(page, o); await noToasts(page);
  return { ctx, page, errs };
}
async function grupper(page) { await page.click("#btn-groups"); await page.waitForSelector(".glist .gcard", { timeout: 15000 }); await wait(page, 1900); await noToasts(page); }
async function groupPage(page, re) {
  await page.evaluate((r) => { const c = [...document.querySelectorAll(".glist .gcard")].find((x) => new RegExp(r).test(x.textContent)); (c.querySelector(".grp-open") || c).click(); }, re || "Ludvika");
  await page.waitForSelector(".gpg .gpg-msgs .gpg-msg", { timeout: 15000 }); await wait(page, 900); await noToasts(page);
}
async function chat(page) { await page.evaluate(() => document.querySelector(".gpg-chat-h").click()); await page.waitForSelector(".chat-list li[data-mid]", { timeout: 15000 }); await wait(page, 1500); await noToasts(page); }
const row = (id) => `.chat-list li.chat-msg[data-mid="${id}"]`;
const badge = (page) => page.evaluate(() => { const b = document.getElementById("ib-badge"); return b && !b.hidden ? b.textContent : ""; });
const text = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, " ").trim() : null; }, sel);

const sect = async (k, fn) => { if (!want(k)) return; try { await fn(); } catch (e) { fail++; console.log("FAIL " + k + " stopped by an exception:", String(e.message).split("\n")[0].slice(0, 220)); } };

(async () => {
  const browser = WK ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: require("./env.js").CHROME, args: ["--ignore-certificate-errors"] });
  if (WK) { const orig = browser.newContext.bind(browser); browser.newContext = (o) => orig(Object.assign({}, o, { serviceWorkers: "block" })); }   // page.route does not see the worker's requests (sweepI-pw.js)
  if (PICS) require("fs").mkdirSync(PICS, { recursive: true });
  try {
    await sect("new", async () => {
      const S = makeServer(), { ctx, page, errs } = await open(browser, S);
      // the longer chat: the new lines do not fit on one screen
      await until(page, () => { const b = document.getElementById("ib-badge"); return b && !b.hidden; }, null, 9000);
      ok("new: the number on Grupper counts the new lines of all my groups (3 + 1)", await badge(page) === "4", await badge(page));
      await pic(page, "02-kartan");
      await grupper(page);
      const L = await page.evaluate(() => [...document.querySelectorAll(".glist .gcard")].map((c) => ({ name: c.querySelector(".gname").textContent, chip: (c.querySelector(".cn-chip") || {}).textContent || "", say: (c.querySelector(".cn-say,.grp-line") || {}).textContent || "", desc: c.getAttribute("aria-describedby") })));
      ok('new: the row says "3 nya" and shows the newest line', /3 nya/.test(L[0].chip) && /Lisa.*Ska jag beställa åt dig\?/.test(L[0].say), L);
      ok('new: the other group says "1 ny" and its newest line', /^1 ny$/.test(L[1].chip) && /Pelle: Vem tar bilen imorgon\?/.test(L[1].say), L);
      ok("new: a screen reader hears the number with the row", await page.evaluate(() => [...document.querySelectorAll(".glist .gcard.cn-row")].every((c) => { const d = document.getElementById(c.getAttribute("aria-describedby")); return d && / ny/.test(d.textContent); })));
      ok("new: the Grupper tab has the number", (await text(page, '.inv-tabs button[data-t="g"] .cn-tabn')) === "4");
      await pic(page, "01-grupper");
      await groupPage(page);
      const P = await page.evaluate(() => { const ul = document.querySelector(".gpg-msgs"), k = [...ul.children], i = k.findIndex((x) => x.classList.contains("cn-new")); return { head: document.querySelector(".gpg-chat-h").textContent, i, after: i >= 0 ? k[i + 1].textContent : "", before: i > 0 ? k[i - 1].textContent : "" }; });
      ok('new: the chat card says "3 nya", and "Nytt" stands before the first new line', /3 nya/.test(P.head) && P.i > 0 && /Du Sitter på Pitchers/.test(P.before) && /Oskar Vi sitter längst in/.test(P.after), P);
      ok("new: an address in the small card is short (one row)", /Menyn: laparma\.se\/meny/.test(await text(page, ".gpg-msgs") || ""), await text(page, ".gpg-msgs"));
      await page.evaluate(() => { const sb = document.getElementById("sheet-body"), c = document.querySelector(".gpg-chat"); sb.scrollTop += c.getBoundingClientRect().top - sb.getBoundingClientRect().top - 8; });
      await wait(page, 500); await pic(page, "03-gruppsidan");
      await until(page, () => (document.getElementById("ib-badge") || {}).textContent === "1", null, 5000);
      ok("new: the card was on the screen for 1.5 s = read, the number on the map is now 1", await badge(page) === "1", await badge(page));
      ok('new: the page that I look at keeps "3 nya" until I leave it', /3 nya/.test(await text(page, ".gpg-chat-h")));
      await ctx.close();

      // the chat itself, with more new lines than one screen holds
      const S2 = makeServer(); for (let i = 0; i < 14; i++) S2.add(GID, i % 3 ? "Oskar" : "Lisa", ["Bandet börjar nu", "Det är plats vid bordet", "Kön är kort, kom!", "Vi har tagit en stol åt dig"][i % 4] + " (" + (i + 1) + ")", 3);
      const b = await open(browser, S2), p2 = b.page; await grupper(p2); await groupPage(p2);
      ok('new: many lines = "9+ nya"', /9\+ nya/.test(await text(p2, ".gpg-chat-h")), await text(p2, ".gpg-chat-h"));
      await wait(p2, 1700);
      ok("new: lines that the small card cannot show are not read by looking at it", +(await badge(p2)).replace("9+", "10") > 9, await badge(p2));
      await chat(p2);
      const C = await p2.evaluate(() => { const l = document.querySelector(".chat-list"), n = l.querySelector(".cn-new"); if (!n) return null; const a = n.getBoundingClientRect(), b = l.getBoundingClientRect(); const nx = n.nextElementSibling.classList.contains("ux-day") ? n.nextElementSibling.nextElementSibling : n.nextElementSibling; return { top: Math.round(a.top - b.top), next: nx.textContent, n: l.querySelectorAll(".cn-new").length, down: (document.querySelector(".cn-down") || {}).textContent || "" }; });
      ok('new: the chat opens at the line "Nytt" (at the top of the list)', !!C && C.n === 1 && C.top >= 0 && C.top <= 60 && /Vi sitter längst in/.test(C.next), C);
      ok("new: the button down says how many lines are under the screen", !!C && /^\d+ nya$/.test(C.down), C);
      await pic(p2, "04-chatten");
      await p2.click(".cn-down").catch(() => {}); await wait(p2, 900);
      ok("new: a tap goes to the newest line, the button and every number are gone", !(await p2.$(".cn-down")) && await p2.evaluate(() => { const l = document.querySelector(".chat-list"); return l.scrollHeight - l.scrollTop - l.clientHeight < 30; }) && await badge(p2) === "1", { b: await badge(p2) });
      S2.add(GID, "Oskar", "En live-rad"); await p2.evaluate(() => { document.querySelector(".chat-list").scrollTop = 0; }); await wait(p2, 8200);
      ok("new: I have scrolled up and a line comes: the list stays, the button says 1 ny", /^1 ny$/.test(await text(p2, ".cn-down") || "") && await p2.evaluate(() => document.querySelector(".chat-list").scrollTop < 40), await text(p2, ".cn-down"));
      ok('new: only ONE line "Nytt"', await p2.evaluate(() => document.querySelectorAll(".chat-list .cn-new").length) === 1);
      await p2.evaluate(() => { const c = document.querySelector("#sheet-body .g-back, #sheet .sheet-back, #sheet-back"); if (c) c.click(); }); await wait(p2, 900);
      ok("new: no page errors", !errs.length && !b.errs.length, errs.concat(b.errs)); await b.ctx.close();

      // the first time with this version: nothing is new
      const S3 = makeServer(), c3 = await open(browser, S3, { noSeen: true }); await wait(c3.page, 5000);
      ok("new: the first time nothing counts as new (old lines stay old)", await badge(c3.page) === "", await badge(c3.page)); await c3.ctx.close();
    });

    await sect("line", async () => {
      const S = makeServer(); S.delay = 900; const { ctx, page, errs } = await open(browser, S); await grupper(page); await groupPage(page); await chat(page);
      const id = S.msgs[GID][3].id, mine = S.msgs[GID][2].id, lk = S.msgs[GID][4].id;
      await page.click(row(id) + " .cm-body"); await wait(page, 500);
      const M = await page.evaluate(() => [...document.querySelectorAll(".cm-picker button")].map((b) => b.textContent.trim()).filter((x) => /[a-zå-ö]/i.test(x)));
      ok('line: the menu has "Svara" first, then Anmäl and Blockera as before', M[0] !== undefined && M.includes("Svara") && M.includes("Anmäl") && M.includes("Blockera"), M);
      await pic(page, "05-menyn");
      await page.evaluate(() => { const b = document.querySelector(".cl-ans"); if (b) b.click(); }); await wait(page, 300);
      const B = await page.evaluate(() => ({ bar: (document.querySelector(".cl-bar") || {}).textContent || "", focus: document.activeElement && document.activeElement.id, max: document.getElementById("chat-inp").maxLength }));
      ok('line: "Svar till Oskar" stands over the field, the field has the focus', /Svar till Oskar/.test(B.bar) && /Vi sitter längst in/.test(B.bar) && B.focus === "chat-inp" && B.max < 140 && B.max >= 128, B);
      const fit = await page.evaluate(() => { const l = document.querySelector(".chat-list"), f = document.getElementById("chat-inp").getBoundingClientRect(); return { low: l.scrollHeight - l.scrollTop - l.clientHeight, bottom: f.bottom, vh: innerHeight }; });
      ok("line: the list stays at the bottom and the field is on the screen", fit.low < 30 && fit.bottom <= fit.vh, fit);
      await page.keyboard.type("Ser er! Kommer om fem"); await page.keyboard.press("Enter"); await wait(page, 200);
      const W = await page.evaluate(() => { const p = document.querySelector(".chat-list .pn-pend"); return p ? { q: (p.querySelector(".cl-q") || {}).textContent || "", t: p.querySelector(".pn-pend-b").textContent, v: document.getElementById("chat-inp").value, bar: !!document.querySelector(".cl-bar") } : null; });
      ok('line: my answer shows at once as "Skickar…" with the old line over it; the bar and the field are empty', !!W && /Oskar.*Vi sitter längst in/.test(W.q) && /Ser er! Kommer om fem/.test(W.t) && W.v === "" && !W.bar, W);
      await until(page, () => !document.querySelector(".chat-list .pn-pend") && /Ser er!/.test((document.querySelector(".chat-list li.me[data-mid]:last-of-type") || document.querySelector(".chat-list")).textContent), null, 6000); await wait(page, 300);
      const raw = S.posts[0] || "", R = await page.evaluate(() => { const l = [...document.querySelectorAll(".chat-list li.chat-msg.me")].filter((x) => /Ser er!/.test(x.textContent)); return { n: l.length, q: l[0] ? (l[0].querySelector(".cl-q") || {}).textContent || "" : "", seen: l[0] ? l[0].querySelector(".cm-body").innerText.trim() : "" }; });
      ok("line: one copy of my answer, with the old line; the server got the words + signs that nobody sees", R.n === 1 && /Oskar/.test(R.q) && R.seen === "Ser er! Kommer om fem" && raw.replace(/[\u200b\u200c\u2060\u2061\u2064]/g, "") === "Ser er! Kommer om fem" && raw.length > 21, { R, raw });
      await noToasts(page); await pic(page, "06-svaret");
      // the answer to a line that is not here any more (05:00, or a person I have blocked)
      const gone = S.add(GID, "Lisa", "Tack!\u2064\u200c\u2061"); await wait(page, 8000);
      ok("line: the answer to a line that is gone says only that", /Svar på ett äldre meddelande/.test(await text(page, row(gone.id) + " .cl-q") || ""), await text(page, row(gone.id)));
      // a tap on the old line goes there and lights it
      await page.evaluate(() => { const l = document.querySelector(".chat-list"); l.scrollTop = l.scrollHeight; });
      await page.evaluate(() => document.querySelector(".chat-list li.me .cl-q:not(.cl-gone)").click()); await wait(page, 120);
      ok("line: a tap on the old line in the answer lights that line", await page.evaluate((s) => document.querySelector(s).classList.contains("cl-hit"), row(id)));
      // links
      const A = await page.evaluate((s) => { const a = document.querySelector(s + " .cl-a"); return a ? { href: a.href, rel: a.rel, t: a.target, show: getComputedStyle(a.querySelector(".cl-av"), "::after").content, all: a.closest(".cm-body").textContent, h: a.getClientRects()[0].height } : null; }, row(lk));
      ok("line: an https link can be opened (a new tab, no referrer) and shows the real address; the text is exact", !!A && A.href === "https://www.laparma.se/meny" && /noopener/.test(A.rel) && /noreferrer/.test(A.rel) && A.t === "_blank" && /laparma\.se\/meny/.test(A.show) && A.all === "Menyn: https://www.laparma.se/meny" && A.h >= 44, A);
      await page.evaluate(() => { window.__ev = []; window.EVLINK.open = (c) => { window.__ev.push(c); return Promise.resolve(true); }; });
      const own = S.add(GID, "Oskar", "Kom! https://pintsnow.com/?ev=ABC234&by=Oskar"); const bad = S.add(GID, "Oskar", "http://svt.se och javascript:alert(1)"); await wait(page, 8000);
      await page.evaluate((s) => document.querySelector(s + " .cl-a").click(), row(own.id)); await wait(page, 200);
      ok("line: a PintsNow link opens in the app", (await page.evaluate(() => window.__ev))[0] === "ABC234" && ctx.pages().length === 1);
      ok("line: http and javascript are never links", await page.evaluate((s) => !document.querySelector(s + " a"), row(bad.id)));
      // swipe to the right (a finger), a short swipe, a scroll
      const swipe = (sel, dx, dy) => page.evaluate(([s, dx, dy]) => { const li = document.querySelector(s), r = li.getBoundingClientRect(), x = r.left + 60, y = r.top + 12, ev = (t, a, b) => li.querySelector(".cm-body").dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 7, pointerType: "touch", isPrimary: true, clientX: a, clientY: b }));
        ev("pointerdown", x, y); for (let i = 1; i <= 8; i++) ev("pointermove", x + dx * i / 8, y + dy * i / 8); const mid = getComputedStyle(li).transform; ev("pointerup", x + dx, y + dy); return mid; }, [sel, dx, dy]);
      await page.evaluate(() => document.activeElement.blur());
      const t1 = await swipe(row(mine), 90, 4); await wait(page, 350);
      ok("line: a swipe to the right moves the line and answers it (also my own line)", /matrix/.test(t1) && /Svar till dig själv/.test(await text(page, ".cl-bar") || "") && await page.evaluate((s) => getComputedStyle(document.querySelector(s)).transform === "none", row(mine)), { t1, bar: await text(page, ".cl-bar") });
      await page.click(".cl-x"); await wait(page, 150);
      ok("line: X takes the answer away, the field takes 140 signs again", !(await page.$(".cl-bar")) && await page.evaluate(() => document.getElementById("chat-inp").maxLength) === 140);
      await swipe(row(mine), 30, 2); await swipe(row(mine), 20, 90); await wait(page, 600);
      ok("line: a short swipe and a scroll do nothing", !(await page.$(".cl-bar")));
      // the keyboard of the phone: half the screen is gone
      await page.evaluate((s) => { document.querySelector(s + " .cm-body").click(); }, row(own.id)); await wait(page, 300); await page.evaluate(() => { const b = document.querySelector(".cl-ans"); if (b) b.click(); });
      await page.setViewportSize({ width: 390, height: 500 }); await wait(page, 900);
      const K = await page.evaluate(() => { const f = document.getElementById("chat-inp").getBoundingClientRect(), b = (document.querySelector(".cl-bar") || document.body).getBoundingClientRect(), l = document.querySelector(".chat-list"); return { bot: Math.round(f.bottom), vh: innerHeight, bar: Math.round(b.height), low: Math.round(l.scrollHeight - l.scrollTop - l.clientHeight), list: l.clientHeight }; });
      ok("line: with the keyboard up the field and the answer bar are on the screen and the list is at the bottom", K.bot <= K.vh && K.bar >= 44 && K.bar < 80 && K.low < 30 && K.list >= 90, K);
      ok("line: no page errors", !errs.length, errs); await ctx.close();
    });

    await sect("live", async () => {
      const S = makeServer(), { ctx, page, errs } = await open(browser, S, { live: true }); await grupper(page); await groupPage(page); await wait(page, 300);
      ok("live: the chat card of the group page is on the socket", await page.evaluate((g) => !!window.__ons[g], GID));
      let x = S.add(GID, "Oskar", "Direkt till gruppsidan"), t0 = Date.now(); await page.evaluate(([g, i]) => window.__ons[g] && window.__ons[g].msg({ i }), [GID, x.id]);
      ok("live: a line is on the group page in under 1.5 s", await until(page, () => /Direkt till gruppsidan/.test((document.querySelector(".gpg-msgs") || {}).textContent || ""), null, 1500), Date.now() - t0);
      await chat(page); x = S.add(GID, "Lisa", "Direkt i chatten"); t0 = Date.now(); await page.evaluate(([g, i]) => window.__ons[g] && window.__ons[g].msg({ i }), [GID, x.id]);
      ok("live: a line is in the group chat in under 1.5 s (before: 7, 15 or 30 s)", await until(page, (s) => !!document.querySelector(s), row(x.id), 1500), Date.now() - t0);
      await page.evaluate(() => document.getElementById("sheet-close").click()); await wait(page, 2600);
      ok("live: the socket closes with the chat", await page.evaluate(() => window.__left) >= 1 && await page.evaluate(() => !Object.keys(window.__ons).length));
      ok("live: no page errors", !errs.length, errs); await ctx.close();
      const S2 = makeServer(), r = await open(browser, S2, { live: true, refuse: true }); await grupper(r.page); await groupPage(r.page); await chat(r.page);
      x = S2.add(GID, "Lisa", "Med timern"); ok("live: a server that says no = the chat reads with its timer, as before", await until(r.page, (s) => !!document.querySelector(s), row(x.id), 9000)); await r.ctx.close();
    });

    await sect("warm", async () => {
      const S = makeServer(), { ctx, page } = await open(browser, S); await grupper(page); await groupPage(page); await wait(page, 500);
      await page.evaluate(() => document.getElementById("sheet-close").click()); await wait(page, 700);
      const x = S.add(GID, "Oskar", "Raden som notisen gäller"), t0 = Date.now();
      await page.evaluate((g) => window.SOCIAL.openChat({ id: g, name: "Ludvika Lager" }), GID);
      const got = await until(page, (s) => !!document.querySelector(s), row(x.id), 2600);
      ok("warm: a chat that opens from the phone's old copy shows the new line in under 2.6 s (before: 7 s)", got, { ms: Date.now() - t0 });
      await ctx.close();
    });

    // my own numbers (my_stats) come late: a slow network, a slow phone. The chat must not wait for them (1 Jan 2027: the tap did nothing, and nobody said why)
    await sect("late", async () => {
      const S = makeServer(); S.late = true; const { ctx, page, errs } = await open(browser, S); await grupper(page); await groupPage(page);
      const asked = S.held, t0 = Date.now(); await page.evaluate(() => document.querySelector(".gpg-chat-h").click());
      const got = await until(page, () => { const e = document.getElementById("chat-inp"); return !!e && e.getClientRects().length > 0 && !!document.querySelector(".chat-list li[data-mid]"); }, null, 2500);
      ok("late: my numbers have not come yet, and a tap on the chat opens it at once with its lines", got && asked > 0 && S.late, { got, asked, ms: Date.now() - t0 });
      S.late = false; await wait(page, 1500); ok("late: then the numbers come, the chat stays open, no errors", await page.evaluate(() => !!document.getElementById("chat-inp")) && !errs.length, errs);
      await ctx.close();
    });

    // a voice clip has its own call and can be here before the lines of text: each thing stands at its own time (independent review, 1 Jan 2027: the clip of 21:21 stood above the line of 20:53)
    await sect("voice", async () => {
      const S = makeServer(), { ctx, page, errs } = await open(browser, S); let first = 0, lines = 0;
      await page.route(/rest\/v1\/rpc\/group_voices\b/, (r) => { const b = JSON.parse(r.request().postData() || "{}"); if (b.p_group_id === GID && !(b.p_after_id | 0)) { first = first || Date.now(); return J(r, [{ id: 71, name: "Oskar", is_me: false, dur_ms: 4000, mime: "audio/webm", created_at: iso(20) }]); } return J(r, []); });
      await page.route(/rest\/v1\/rpc\/group_msgs\b/, async (r) => { const t = Date.now(); while (!first && Date.now() - t < 6000) await new Promise((res) => setTimeout(res, 50)); await new Promise((res) => setTimeout(res, 700)); lines = lines || Date.now(); return r.fallback(); });
      await page.evaluate((g) => { try { Object.keys(localStorage).filter((k) => /chat|msgs/i.test(k) && k !== "olnu.chSeen").forEach((k) => localStorage.removeItem(k)); } catch (e) {} window.SOCIAL.openChat({ id: g, name: "Ludvika Lager" }); }, GID);
      await until(page, () => document.querySelector(".chat-list li.af-voice") && document.querySelectorAll(".chat-list li[data-mid]").length >= 6, null, 15000);
      const at = await page.evaluate(() => [...document.querySelectorAll(".chat-list li.chat-msg[data-at]")].map((l) => Date.parse(l.getAttribute("data-at")))), n = await page.evaluate(() => [...document.querySelectorAll(".chat-list li.chat-msg")].findIndex((l) => l.classList.contains("af-voice")));
      ok("voice: the clip came first, and it still stands between the lines of its own time", first > 0 && lines > first && at.length === 7 && at.every((t, i) => !i || t >= at[i - 1]) && n === 3, { first, lines, n, order: at.map((t) => Math.round((Date.now() - t) / 60e3)) });
      ok("voice: no errors", !errs.length, errs); await ctx.close();
    });

    // what I have sent is sent: it must not stand in the field the next time, ready to go out twice (independent review, 1 Jan 2027). Words that I have NOT sent still wait
    await sect("sent", async () => {
      const S = Object.assign(makeServer(), { delay: 400 }), { ctx, page, errs } = await open(browser, S), go = async () => { await page.evaluate((g) => window.SOCIAL.openChat({ id: g, name: "Ludvika Lager" }), GID); await until(page, () => { const i = document.getElementById("chat-inp"); return i && i.getClientRects().length > 0 && document.querySelectorAll(".chat-list li[data-mid]").length >= 6; }, null, 15000); };
      const val = () => page.evaluate(() => document.getElementById("chat-inp").value), shut = async () => { await page.evaluate(() => document.getElementById("sheet-close").click()); await until(page, () => { const i = document.getElementById("chat-inp"); return !i || !i.getClientRects().length; }, null, 4000); };
      await go(); await page.fill("#chat-inp", "Hej, vi ses snart"); await page.keyboard.press("Enter");
      const out = await until(page, () => [...document.querySelectorAll(".chat-list li.chat-msg.me .cm-body")].some((b) => /vi ses snart/.test(b.textContent)), null, 9000); await wait(page, 400); await shut(); await go();
      ok("sent: the message went out one time, and the field is empty when the chat opens again", out && S.posts.length === 1 && await val() === "", { out, posts: S.posts, field: await val() });
      await page.fill("#chat-inp", "Kommer om"); await wait(page, 200); await shut(); await go(); ok("sent: words that I have not sent still wait for me", await val() === "Kommer om" && S.posts.length === 1, await val());
      ok("sent: no errors", !errs.length, errs); await ctx.close();
    });

    await sect("small", async () => {
      const S = makeServer(); S.msgs[GID2] = []; const { ctx, page, errs } = await open(browser, S, { rally: true });   // nobody has written in "Jobbet" since 05:00
      const ral = await until(page, () => !!document.querySelector('#rally [data-ans="no"]'), null, 15000); await noToasts(page);
      if (!ral) console.log("     no call-out banner:", await page.evaluate(() => [window.RALLY && window.RALLY.list().length, document.getElementById("rally").outerHTML.slice(0, 300)]), S.calls.map((c) => c[0]).filter((c) => /rall/.test(c)));
      await page.evaluate(() => { const b = document.querySelector('#rally [data-ans="no"]'); if (b) b.click(); }); await wait(page, 900);
      const T = await text(page, "#toasts"); ok("small: no to a call-out = a warm no, nobody is a deserter", /vi ses nästa gång/i.test(T || "") && !/desert/i.test(T || ""), T);
      await pic(page, "07-kan-inte"); await noToasts(page);
      await grupper(page); await groupPage(page); await page.evaluate(() => document.querySelector(".gpg-plus").click()); await wait(page, 900);
      const sec = await page.evaluate(() => { const c = [...document.querySelectorAll(".gpg > .row")].find((x) => /^(Kalla in|Samla gruppen|Samla gänget)$/.test(x.textContent.trim())); return c ? c.getAttribute("data-gp") : null; });
      ok("small: the call-out row stands under Ikväll, not last under Gruppen", sec === "1", sec);
      await pic(page, "08-ikvall");
      await page.evaluate(() => { const b = document.querySelector('.gpg-ga[data-ga="gpg-ev"] button'); if (b) b.click(); }); await page.waitForSelector(".inv-form .inv-pk-g", { timeout: 8000 }); await wait(page, 500);
      const F = await page.evaluate(() => ({ on: [...document.querySelectorAll(".inv-pk-g")].map((b) => b.textContent + ":" + b.getAttribute("aria-pressed")), n: document.querySelectorAll(".inv-pk-list input:checked").length, send: document.querySelector(".inv-send").textContent.trim(), off: document.querySelector(".inv-send").disabled }));
      ok('small: "Skapa event" on the group page has the group chosen (3 friends), the button is ready', /^Hela Ludvika Lager \(3\):true$/.test(F.on[0]) && /:false$/.test(F.on[1]) && F.n === 3 && /\(3\)/.test(F.send) && !F.off, F);
      await page.evaluate(() => { const b = document.querySelector(".inv-pk"); if (b) b.scrollIntoView({ block: "end" }); }); await wait(page, 300); await pic(page, "09-skapa-event");
      await page.evaluate((g) => window.SOCIAL.openChat({ id: g, name: "Jobbet" }), GID2); await wait(page, 1500);
      const E = await page.evaluate(() => { const b = document.querySelector(".cl-start"); return b && b.getClientRects().length ? [...b.children].map((x) => x.textContent + ":" + Math.round(x.getBoundingClientRect().height)) : null; });
      ok("small: an empty chat (each evening: the lines go at 05:00) gives three ways to start", !!E && E.length === 3 && E.every((x) => +x.split(":")[1] >= 44), E);
      await pic(page, "13-tom-chatt"); const n0 = S.posts.length;
      await page.evaluate(() => { const b = document.querySelectorAll(".cl-start>button")[1]; if (b) b.click(); }); await wait(page, 200);
      const V = await page.evaluate(() => ({ v: document.getElementById("chat-inp").value, f: document.activeElement && document.activeElement.id }));
      ok("small: a tap puts the words in the field and sends nothing", V.v === "Jag kommer" && V.f === "chat-inp" && S.posts.length === n0, V);
      await page.evaluate(() => document.querySelector(".chat-send").click()); await wait(page, 900);
      ok("small: they are gone when the first line is there", !(await page.evaluate(() => { const b = document.querySelector(".cl-start"); return !b || b.getClientRects().length > 0; })) && S.posts.length === n0 + 1, S.posts);
      ok("small: no page errors", !errs.length, errs); await ctx.close();
    });

    await sect("plan", async () => {
      const S = makeServer(), at = new Date(Date.now() + 120 * 60e3).toISOString();
      S.invites = [{ id: 9, title: "\u{1F37A} Pitchers", kind: "beer", bar_id: "n3472634175", place: "Pitchers", lat: 60.14997, lng: 15.18679, starts_at: at, ends_at: new Date(Date.now() + 9 * 36e5).toISOString(), group_name: "Ludvika Lager",
        creator_name: "Oskar", mine: false, my_answer: "none", yes: 2, maybe: 1, no: 0, none: 1, n: 4, live: true, status: "open", can_add: true, reminded: true }];
      // a calm night: no friend at 10 drinks ("Kolla till Oskar" comes before a plan, app-hud.js)
      S.beers = [[.14997, .18679, 3, "Oskar"], [.14999, .18672, 2, "Lisa"], [.14994, .18684, 1], [.1512, .1875, 2], [.15123, .18742, 4], [.15117, .18757, 1]].map(([a, b, n, f], i) => ({ id: 900 + i, lat: 60 + a, lng: 15 + b, beer_count: n, precise: true, created_at: iso(20 + i), is_mine: false, friend_name: f || null, skal_count: 0, i_skaled: false, shot_count: 0 }));
      const { ctx, page, errs } = await open(browser, S);
      const both = await page.evaluate(() => !!document.querySelector(".inv-chip") && /bjöd in dig|inbjudan från|vill ha med dig/.test((document.getElementById("toasts") || {}).textContent || ""));
      await until(page, () => !!document.querySelector(".inv-chip"), null, 25000); await wait(page, 300);
      const Q = await page.evaluate(() => { const c = document.querySelector(".inv-chip"); if (!c) return null; const r = c.getBoundingClientRect(); return { t: c.textContent.trim(), b: getComputedStyle(c).borderTopColor, h: Math.round(r.height), right: Math.round(r.right), rail: Math.round(document.querySelector(".map-rail, .pn-rail, #btn-ghost") ? document.querySelector(".map-rail, .pn-rail, #btn-ghost").getBoundingClientRect().left : 340) }; });
      ok("plan: a friend's question for tonight stays on the map until I answer: 'Oskar: Pitchers?', whole at 360 px, and only when the message about it is gone (polish2)", !!Q && /^Oskar: Pitchers\?$/.test(Q.t) && !both && /245, 166, 35/.test(Q.b) && Q.h >= 44 && Q.right <= Math.max(330, Q.rail), Q);
      await noToasts(page); await pic(page, "12-fragan");
      await grupper(page); await groupPage(page); await wait(page, 700);
      const P = await page.evaluate(() => { const c = document.querySelector(".gpg-plan"), n = document.querySelector(".gpg-now"), q = document.querySelector(".gpg-chat"); if (!c) return null; const r = (e) => e.getBoundingClientRect(); return { t: c.querySelector(".gpl-h").textContent, nw: !!document.querySelector(".gpg.gpg-new"), order: [["ute", n], ["plan", c], ["chat", q]].map(([k, e]) => [k, r(e).top]).sort((a, b) => a[1] - b[1]).map((x) => x[0]).join(), h: [...c.querySelectorAll("button")].map((b) => Math.round(r(b).height)), send: c.querySelector(".gpl-i,.gpl-s").getAttribute("aria-label") || c.querySelector(".gpl-s").textContent.trim(), w: [...c.querySelectorAll(".gpl-ask button,.gpl-a button")].every((b) => b.scrollWidth <= b.clientWidth + 1) }; });
      ok("plan: the plan of tonight stands on the group page", !!P && /Pitchers.*ikväll 22:\d\d · om 2 tim.*2 kommer, 1 kanske/.test(P.t) && P.w, P);
      ok("plan: new lines = the chat stands first, under the head; then who is out, then the plan (chat-d)", !!P && P.nw && P.order === "chat,ute,plan", P && [P.nw, P.order]);
      ok("plan: every button is at least 44 px high", !!P && P.h.every((x) => x >= 44), P && P.h);
      await pic(page, "10-planen"); await page.evaluate((g) => { PN.chatnew.mark(g, 1e9); document.getElementById("sheet-close").click(); }, GID); await wait(page, 700); await grupper(page); await groupPage(page); await wait(page, 700);
      const P2 = await page.evaluate(() => [!!document.querySelector(".gpg.gpg-new"), [["ute", ".gpg-now"], ["plan", ".gpg-plan"], ["chat", ".gpg-chat"]].map(([k, q]) => [k, document.querySelector(q).getBoundingClientRect().top]).sort((a, b) => a[1] - b[1]).map((x) => x[0]).join()]); ok("plan: everything is read = the plan stands between who is out and the chat", !P2[0] && P2[1] === "ute,plan,chat", P2);
      await page.evaluate(() => { const b = document.querySelector('.gpg-plan [data-a="yes"]'); if (b) b.click(); }); await wait(page, 500);
      ok('plan: "Jag kommer" is saved there, the others see it', (S.calls.find((c) => c[0] === "invite_answer") || [0, {}])[1].p_answer === "yes" && S.fns.some((f) => f.event === "invite_yes") && /3 kommer/.test(await text(page, ".gpl-w") || ""), await text(page, ".gpg-plan"));
      await pic(page, "11-planen-svarat");
      await page.evaluate(() => { const b = document.querySelector(".gpl-s"); if (b) b.click(); }); await wait(page, 300);
      const sh = await page.evaluate(() => window.__shares);
      ok("plan: ONE tap on the group page opens the phone's share list (the 2nd tap is Messenger or Snap) with the link that works without the app", sh.length === 1 && /^https?:\/\/(localhost|127\.0\.0\.1)[^?]*\?ev=ABC234&by=Anton$/.test(sh[0].url) && /Pitchers, ikväll 22:\d\d\. Kommer du\?/.test(sh[0].text), sh);
      await page.evaluate(() => { delete navigator.share; Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); window.__cp = []; Object.defineProperty(navigator, "clipboard", { value: { writeText: (t) => { window.__cp.push(t); return Promise.resolve(); } }, configurable: true }); document.querySelector(".gpl-s").click(); }); await wait(page, 500);
      ok("plan: no share list on the device = the link is copied, and the app says it", /Länken är kopierad/.test(await text(page, "#toasts") || ""), await text(page, "#toasts"));
      await page.evaluate(() => document.querySelector(".gpl-h").click()); await wait(page, 900);
      ok("plan: a tap on the plan opens it", !!(await page.$(".inv-view")));
      ok("plan: no page errors", !errs.length, errs); await ctx.close();
      const S0 = makeServer(), z = await open(browser, S0); await grupper(z.page); await groupPage(z.page); ok("plan: no plan = no card", !(await z.page.$(".gpg-plan"))); await z.ctx.close();
    });
  } finally { await browser.close(); }
  console.log(`\nchat: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
