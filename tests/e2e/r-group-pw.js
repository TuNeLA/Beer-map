// r-group-pw.js — lane r-group (I-167): Grupper with my group first (R-24), Ute nu = people (R-27), the chief card (R-33), the
// Gänget pages in the new style (R-34), one money list (R-67), the beer button in a chat (R-37).
// node r-group-pw.js <port> [part ...]     parts: grupper utenu chief gang money info chat     pictures: out/ui1-shots/r-group-*.png
// Red on the old code: run it against a server of the old docs/.
const PARTS = process.argv.slice(3), PORT = process.argv[2] || "8793"; process.argv.length = 3;
const { chromium } = require("playwright");
const { launchOpts, SP } = require("./map3-lib.js");
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const fs = require("fs"), SHOTS = SP + "ui1-shots/"; fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (m, c, x) => { console.log((c ? "PASS " : "FAIL ") + m + (!c && x !== undefined ? " " + JSON.stringify(x).slice(0, 700) : "")); c ? pass++ : fail++; };
const GID = "11111111-2222-3333-4444-555555555555", G = { id: GID, name: "Ludvika Lager", code: "ABC234", member_count: 4, active_count: 3 };
const now = Date.now(), iso = (m) => new Date(now - m * 60e3).toISOString();
const J = (r, b, s) => r.fulfill({ status: s || 200, contentType: "application/json", body: JSON.stringify(b) });
const gone = (r) => J(r, { code: "PGRST202", message: "Could not find the function" }, 404);
const MEM = [{ k: "a1", name: "Anton", is_me: true }, { k: "o1", name: "Oskar" }, { k: "l1", name: "Lisa" }, { k: "n1", name: "Nisse" }];
const STATUS = [{ k: "o1", name: "Oskar", beers: 11, live: true }, { k: "a1", name: "Anton", beers: 6, live: true, is_me: true }, { k: "l1", name: "Lisa", beers: 2, live: true }, { k: "n1", name: "Nisse", beers: 0, live: false }];
const NOTA = { v: 1, me: "a1", my_swish: null, members: MEM.map((m) => ({ ...m, net: 0 })), expenses: [], payments: [] };
async function open(browser, w, o = {}) {
  const { ctx, page } = await ctxFor(browser, { width: w, height: w === 390 ? 844 : 740 }, o.lang ? { lang: o.lang } : {});
  const calls = page.__calls = [], st = page.__st = { old: true, n: 3, ...o };
  await page.route(/rest\/v1\/rpc\/(gang_poll|gang_group|rnd_group|chief_state|group_status_v3|group_status_v2|knuff_member|settle_debt|my_groups|bar_status|gang_paper)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    calls.push([fn, b]);
    if (fn === "gang_poll") return J(r, { v: 1, night: "2026-12-26", groups: [{ id: GID, name: G.name }] });
    if (fn === "my_groups") return J(r, [{ ...G, active_count: st.n }].concat(st.one ? [] : [{ id: "22222222-2222-3333-4444-555555555555", name: "Jobbet", code: "XYZ789", member_count: 9, active_count: 0 }]));
    if (fn === "gang_group") return J(r, { v: 1, members: MEM, quotes: { yesterday: [] }, mt: { round: null, history: [] }, poll: null, brunch: null,
      debts: { net: [], paid: [], swish: [], open: st.old ? [{ id: 9, debtor_name: "Anton", creditor_name: "Oskar", i_owe: true, amount: 120, what: "taxi", created_at: iso(9000) }] : [] } });
    if (fn === "rnd_group") return J(r, NOTA);
    if (fn === "settle_debt") { st.old = b.p_action !== "paid"; return J(r, { ok: true }); }
    if (/^group_status/.test(fn)) return J(r, STATUS);
    if (fn === "knuff_member") return st.oldsrv ? gone(r) : J(r, { ok: true, id: 5 });
    if (fn === "chief_state") { const own = st.chief !== "vice"; return J(r, { v: 1, now: new Date().toISOString(), is_chief: own, is_owner: own, is_vice: !own, can_hand: own, chief_name: own ? "Anton" : "Oskar", owner_name: own ? "Anton" : "Oskar", can_req: true, used: 1, max: 6, next_at: iso(1),
      members: MEM.map((m) => ({ ...m, is_chief: m.name === (own ? "Anton" : "Oskar"), is_owner: m.name === (own ? "Anton" : "Oskar") })), vices: [{ name: own ? "Lisa" : "Anton", is_me: !own }],
      req: st.live ? { id: 77, created_at: iso(3), ends_at: new Date(Date.now() + 7 * 60e3).toISOString(), answered: 1, needed: 3, done: false, mine: false, by_me: false } : null }); }
    if (fn === "bar_status") return J(r, []);
    return gone(r);
  });
  await boot(page);
  return { ctx, page };
}
const shot = (p, n) => p.screenshot({ path: SHOTS + "r-group-" + n + ".png" });
const vis = "const V=(e)=>!!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';const R=(e)=>{const r=e.getBoundingClientRect();return{t:Math.round(r.top),b:Math.round(r.bottom),l:Math.round(r.left),r:Math.round(r.right),w:Math.round(r.width),h:Math.round(r.height)}};const T=(e)=>e?(e.textContent||'').replace(/\\s+/g,' ').trim():null;";
const ev = (p, code) => p.evaluate("(()=>{" + vis + code + "})()");
const close = async (p) => { for (let i = 0; i < 5; i++) { if (await ev(p, "const s=document.getElementById('sheet');if(!s||s.hidden)return true;document.getElementById('sheet-close').click();return false;")) break; await wait(p, 450); } };
const grupper = async (p) => { await p.evaluate(() => document.getElementById("btn-groups").click()); await p.waitForSelector("#sheet .glist .gcard", { timeout: 9000 }); await wait(p, 1500); };
const groupPage = async (p) => { await grupper(p); await ev(p, "const c=document.querySelector('#sheet .glist .gcard');(c.querySelector('.grp-open')||c).click();"); await p.waitForSelector("#sheet .gpg", { timeout: 9000 }); await wait(p, 1700); };
const title = (p) => ev(p, "const s=document.getElementById('sheet');return{t:T(document.getElementById('sheet-title')),sub:T(s.querySelector('.area-sub')),area:s.classList.contains('area-group')};");

const S = {
  async grupper(b) {
    for (const w of [360, 390]) {
      const { ctx, page } = await open(b, w); await grupper(page); await shot(page, "grupper-" + w);
      const x = await ev(page, `const l=document.querySelector('#sheet .glist'),c=l.children[0],B=[...c.querySelectorAll('button')].filter(V);
        return{name:T(c.querySelector('.gname')),top:R(c).t,bot:R(c).b,faces:c.querySelectorAll('.grp-faces>*').length,say:T(c.querySelector('.grp-say')),btns:B.map((e)=>[T(e),R(e).h]),n:T(c.querySelector('.gout')),
        row:T(l.children[1]),rowBtns:l.children[1].querySelectorAll('button').length,inv:!!document.querySelector('.inv-q'),out:V(document.querySelector('#inv-pane-g>.pn-out')),vh:innerHeight,two:[...document.querySelectorAll('.grp-two>button')].map(T),code:V(document.querySelector('.grp-code'))}`);
      const t = await title(page);
      ok(`[${w}] R-24 the first group is whole on the screen without a scroll`, x.name === "Ludvika Lager" && x.bot <= x.vh * 0.72, x);
      ok(`[${w}] R-24 it has the faces of the two others who are out, "3 av 4 är ute" and the last message`, x.faces === 2 && /3 av 4 är ute/.test(x.n || "") && /^O?Oskar 🚁🚁🚁/.test((x.say || "").replace(/^O(?=Oskar)/, "")), x);
      ok(`[${w}] R-24 Öppna, Chatt and Dit are buttons of at least 44 px`, ["Öppna", "Chatt", "Dit"].every((n) => x.btns.some((q) => q[0] === n && q[1] >= 44)), x.btns);
      ok(`[${w}] R-24 the 2nd group is one row; "Skapa grupp" and "Bjud in" are small buttons; the big invite card and the "ute nu" card are gone; the code link is there`,
        /Jobbet0 av 9 är ute/.test(x.row || "") && x.two.join("|") === "Skapa grupp|Bjud in" && !x.inv && !x.out && x.code, x);
      ok(`[${w}] R-22 green top with "4 vänner är ute nu"`, t.area && t.sub === "4 vänner är ute nu", t);
      if (w === 360) {
        await ev(page, "document.querySelector('.grp-inv').click()"); await wait(page, 900);
        const c = await ev(page, "return[...document.querySelectorAll('#sheet-body .grp-ir')].map(T)");
        await ev(page, "document.querySelector('#sheet-body .grp-ir').click()"); await wait(page, 900);
        const j = await ev(page, "return{code:/ABC234/.test(document.getElementById('sheet-body').textContent),share:V(document.querySelector('.jn-share'))}");
        ok("R-24 Bjud in asks which group, then shows its link, QR and code", c.join("|") === "Ludvika Lager|Jobbet|Bara till appen" && j.code && j.share, { c, j });
        await close(page); await grupper(page);
        page.__st.n = 2;
        await page.evaluate((g) => window.dispatchEvent(new CustomEvent("olnu:warm", { detail: { fn: "my_groups", data: [{ ...g, active_count: 2 }, { id: "22222222-2222-3333-4444-555555555555", name: "Jobbet", code: "XYZ789", member_count: 9, active_count: 5 }] } })), G);
        await wait(page, 150);
        const u = await ev(page, "const l=document.querySelector('#sheet .glist');return{a:T(l.children[0].querySelector('.gout')),b:T(l.children[1].querySelector('.gout')),f:l.children[0].querySelectorAll('.grp-faces>*').length}");
        ok("a newer answer changes the counts in place (the faces stay)", /2 av 4/.test(u.a) && /5 av 9/.test(u.b) && u.f === 2, u);
        await ev(page, "document.querySelector('.grp-chat').click()"); await wait(page, 1200);
        ok("Chatt opens the group chat", await ev(page, "return !!document.querySelector('#sheet-body .chat-list')"));
      }
      await ctx.close();
    }
    const { ctx, page } = await open(b, 360, { one: true }); await grupper(page);
    await ev(page, "document.querySelector('.grp-inv').click()"); await wait(page, 900);
    ok("one group: Bjud in goes straight to its invite sheet", await ev(page, "return V(document.querySelector('.jn-share'))"));
    await ctx.close();
  },
  async utenu(b) {
    for (const w of [360, 390]) {
      const { ctx, page } = await open(b, w); await groupPage(page); await ev(page, "document.querySelector('.gpg-now-b').click()"); await wait(page, 1300); await shot(page, "utenu-" + w);
      const x = await ev(page, "return[...document.querySelectorAll('#sheet-body .un-row')].map((r)=>({n:T(r.querySelector('b')),s:T(r.querySelector('small')),b:[...r.querySelectorAll('.un-c,.un-b')].map((e)=>[T(e)||e.getAttribute('aria-label'),R(e).w,R(e).h]),h:R(r).h}))"), t = await title(page);
      ok(`[${w}] R-27 one row per person: Oskar with bar and time, chat and Dit`, x.length === 3 && x[0].n === "Oskar" && /^La Parma.* · \d+ min sen$/.test(x[0].s) && x[0].b.map((q) => q[0]).join("|") === "Skriv till Oskar|Dit", x);
      ok(`[${w}] R-27 who is not out: "Inte ute" and Vinka; every button is 44 px or more`, x.length === 3 && x[2].n === "Nisse" && x[2].s === "Inte ute" && x[2].b.map((q) => q[0]).join() === "Vinka" && x.every((r) => r.b.every((q) => q[1] >= 44 && q[2] >= 44)), x);
      ok(`[${w}] R-27 title "Ute nu", under it "Ludvika Lager · 3 av 4"`, t.t === "Ute nu" && t.sub === "Ludvika Lager · 3 av 4" && t.area, t);
      if (w === 360 && x.length === 3) {
        await ev(page, "[...document.querySelectorAll('.un-row')].pop().querySelector('.un-b').click()"); await wait(page, 600);
        const c = page.__calls.filter((q) => q[0] === "knuff_member"), y = await ev(page, "const b=[...document.querySelectorAll('.un-row')].pop().querySelector('.un-b');return{t:T(b),d:b.disabled}");
        ok("Vinka sends one wave to that member (knuff_member) and says Vinkat", c.length === 1 && c[0][1].p_group_id === GID && c[0][1].p_k === "n1" && y.t === "Vinkat" && y.d, { c, y });
        await ev(page, "document.querySelector('.un-all').click()"); await wait(page, 900);
        ok("Visa alla på kartan closes the sheet", await ev(page, "return document.getElementById('sheet').hidden"));
      }
      await ctx.close();
    }
    const { ctx, page } = await open(b, 360, { oldsrv: true }); await groupPage(page); await ev(page, "document.querySelector('.gpg-now-b').click()"); await wait(page, 1000);
    await ev(page, "const r=[...document.querySelectorAll('.un-row')].pop();r&&r.querySelector('.un-b').click()"); await wait(page, 600);
    ok("old server (no knuff_member): Vinka goes away, no error", await ev(page, "const r=[...document.querySelectorAll('.un-row')].pop();return !!r&&!r.querySelector('.un-b')&&!document.querySelector('.toast.err')"));
    await ctx.close();
  },
  async chief(b) {
    for (const [who, live] of [["owner", true], ["vice", true], ["owner", false], ["vice", false]]) {
      const { ctx, page } = await open(b, 360, { chief: who, live }); await groupPage(page); await ev(page, "document.querySelector('.gpg-dots').click()"); await wait(page, 900);
      await ev(page, "const c=document.querySelector('.chief-gi');c&&c.scrollIntoView({block:'center'})"); await wait(page, 300); await shot(page, "chief-" + who + (live ? "-live" : ""));
      const x = await ev(page, `const c=document.querySelector('.chief-gi');if(!c)return null;const cw=R(c).w,k=[...c.children].filter(V),big=[...c.querySelectorAll('.btn')].filter(V);
        return{cw,w:k.map((e)=>R(e).w),over:k.some((e,i)=>i&&R(e).t<R(k[i-1]).b-1),big:big.map((e)=>[T(e),R(e).h,getComputedStyle(e).backgroundColor]),t:T(c),name:R(c.querySelector('.chief-name')).h}`);
      ok(`R-33 ${who}${live ? ", a report runs" : ""}: the blocks lie under each other, each as wide as the card`, x && x.w.every((w) => w > x.cw * 0.8) && !x.over, x);
      ok(`R-33 ${who}${live ? ", a report runs" : ""}: ONE big button, amber: "${live ? "Skicka min rapport" : "Begär lägesrapport"}"`, x && x.big.length === 1 && x.big[0][0] === (live ? "Skicka min rapport" : "Begär lägesrapport") && x.big[0][1] >= 48 && x.big[0][2] === "rgb(245, 166, 35)", x);
      if (who === "vice" && x) ok("R-33 vice: the card names the chief, no Roller button", /Gruppchef: Oskar/.test(x.t) && !/Roller/.test(x.t), x);
      await ctx.close();
    }
  },
  async gang(b) {
    const { ctx, page } = await open(b, 360), tabs = ["citat", "mt", "vart", "brunch", "tidning", "kebab"], bad = [];
    for (const k of tabs) {
      await page.evaluate(([g, k]) => window.GANG.openGang(g, k), [G, k]); await wait(page, 1100); await shot(page, "gang-" + k);
      const x = await ev(page, "const s=document.querySelector('.gg-tabs [aria-selected=\"true\"]');if(!s)return null;const r=R(s);return{k:s.getAttribute('data-t'),l:r.l,r:r.r,h:r.h,w:innerWidth}");
      if (!x || x.k !== k || x.l < 8 || x.r > x.w - 8 || x.h < 44) bad.push([k, x]);
      if (k !== "kebab") await close(page);
    }
    ok("R-34 the selected tab is whole on the screen for each of the 6 pages (360 px)", !bad.length, bad);
    const a = await ev(page, "return{n:[...document.querySelectorAll('.gg-tab')].map(T),loose:V(document.querySelector('.gg-top .btn')),sq:[...document.querySelectorAll('.gg-pick')].map((e)=>getComputedStyle(e).borderTopLeftRadius)}"), t = await title(page);
    ok("R-34 title Gruppen + the group's name on green, no loose \"← Grupper\", round lists", t.t === "Gruppen" && t.sub === G.name && t.area && !a.loose && a.sq.length > 0 && a.sq.every((x) => parseInt(x) >= 12), { t, a });
    ok("R-67 there is no Skulder tab", a.n.length === 6 && !a.n.some((x) => /Skuld/.test(x)), a.n);
    await ev(page, "document.getElementById('pn-back').click()"); await wait(page, 1500);
    ok("R-34 ‹ goes to the group's page (it skipped it)", await ev(page, "return !!document.querySelector('#sheet-body .gpg')") && (await title(page)).t === G.name, await title(page));
    await ctx.close();
  },
  async money(b) {
    const { ctx, page } = await open(b, 360);
    await page.evaluate((g) => window.GANG.openGang(g, "skuld"), G); await wait(page, 1500); await shot(page, "nota");
    const x = await ev(page, "return{t:T(document.querySelector('.rnd-old li')),add:!!document.querySelector('.gg-add'),addb:V(document.querySelector('.rnd-addb'))}"), t = await title(page);
    ok("R-67 an old link to Skulder opens Kvällens nota; the old debt is readable there; nothing new goes in the old book", t.t === "Kvällens nota" && /Du är skyldig Oskar 120 kr ?taxi/.test(x.t || "") && !x.add && x.addb, { t, x });
    await ev(page, "const b=document.querySelector('.rnd-oldp');b&&b.click()"); await wait(page, 900);
    const c = page.__calls.filter((q) => q[0] === "settle_debt");
    ok("R-67 Betald settles it and the list goes away", c.length === 1 && c[0][1].p_debt_id === 9 && c[0][1].p_action === "paid" && await ev(page, "return !document.querySelector('.rnd-old')"), c);
    await close(page); await groupPage(page); await ev(page, "document.querySelector('.gpg-plus').click()"); await wait(page, 900);
    ok("R-67 Kvällens nota is on the group page (Ikväll)", await ev(page, "return V(document.querySelector('.gpg .rnd-gi'))"));
    await ctx.close();
  },
  async info(b) {
    const { ctx, page } = await open(b, 360); await groupPage(page);
    await page.evaluate(() => { const r = document.querySelector(".g-gmute"); if (r) r.hidden = false; }); await ev(page, "document.querySelector('.gpg-dots').click()"); await wait(page, 900); await shot(page, "info");
    const x = await ev(page, "const r=document.querySelector('.g-gmute');if(!r)return null;const n=document.createRange();n.selectNodeContents(r.querySelector('span').firstChild);return{lines:n.getClientRects().length,w:R(r).w,vw:innerWidth}");
    ok("R-34 \"Spelinbjudningar\" stands on one line (the word was broken), the row has the full width", x && x.lines === 1 && x.w > x.vw - 40, x);
    await ctx.close();
  },
  async chat(b) {
    const { ctx, page } = await open(b, 360);
    const x = await page.evaluate(() => { const b = document.createElement("button"); b.className = "bl-dmb"; document.body.appendChild(b); const c = getComputedStyle(b), o = { css: [...document.styleSheets].some((s) => /beerlib\.css/.test(s.href || "")), bg: c.backgroundColor, r: parseInt(c.borderTopLeftRadius), w: c.width }; b.remove(); return o; });
    ok("R-37 the beer button in a chat is round and dark before beerlib.css is loaded (was a grey square)", !x.css && x.bg === "rgb(34, 46, 72)" && x.r >= 20 && x.w === "44px", x);
    await ctx.close();
  }
};
(async () => {
  const b = await chromium.launch(launchOpts());
  for (const k of PARTS.length ? PARTS : Object.keys(S)) { try { await S[k](b); } catch (e) { ok(k + " ran to the end", false, String(e && e.message).split("\n")[0]); } }
  await b.close(); console.log(`r-group: ${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0);
})();
