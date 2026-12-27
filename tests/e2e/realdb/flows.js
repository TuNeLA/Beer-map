// R-62: the 10 most important flows in the browser, with the REAL database functions (not fake answers). Two phones, two people.
// Usage: bash tests/e2e/realdb/pg.sh up ; node tests/e2e/realdb/flows.js <port> [flow,flow…]
// Each flow has its own two new people and their own group, so one flow can run alone and a red one does not stop the rest.
// A flow is green only when: the screen of the OTHER person shows the result, the database agrees, and no function that the flow
// uses was refused ("fn: message" in page.refused; a missing or changed argument name is found here and not with fake answers).
"use strict";
const L = require("./lib.js"), { chromium } = require("playwright");
const ONLY = (process.argv[3] || "").split(",").filter(Boolean), BAR = { id: "n3472634175", name: "Pitchers", lat: 60.14997, lng: 15.18679 };
let pass = 0, fail = 0, seq = 10, cur = "";
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + cur + ": " + m + (c || x === undefined ? "" : "  → " + (typeof x === "string" ? x : JSON.stringify(x)).slice(0, 700))); return !!c; };
// two people in one group (the group is made by the functions; flow "grupp" makes one on the screen)
async function pair() {
  const n = (seq += 2), a = await L.person(n, "Anton"), b = await L.person(n + 1, "Lisa");
  const g = await L.must(a, "create_group", { p_name: "Fredag " + n, p_display_name: "Anton" }); await L.must(b, "join_group", { p_code: g.code, p_display_name: "Lisa" });
  return { a, b, g };
}
const k = async (g, p) => L.one("select public.olnu_chief_k($1,$2)", [g.id, p.uid]);
const pollNow = (page) => page.evaluate(() => void (PN.refresh && PN.refresh("test"))).catch(() => {}).then(() => page.waitForTimeout(1200));
const F = {
  async grupp(br) {
    const a = await L.person(++seq, "Anton"), b = await L.person(++seq, "Lisa"), A = await L.phone(br, a);
    // a new person gets the "Kartan är roligast med gänget" sheet by itself; else Grupper → Skapa
    if (!(await A.evaluate(() => !document.getElementById("sheet").hidden))) { await A.click("#btn-groups", { timeout: 8000 }); await A.waitForTimeout(1500); }
    ok("'Skapa gruppen' is on the screen", await A.press("Skapa (gänget|en grupp|grupp)|Ny grupp"), await A.text());
    await A.type("#sheet input", "Fredagsgänget"); await A.press("^\\s*(Skapa|Klart|Nästa)", { after: 2500 });
    const g = (await L.sql("select g.id, g.name, g.code from public.groups g join public.group_members m on m.group_id=g.id where m.user_id=$1", [a.uid]))[0];
    ok("the group is in the database", g && g.name === "Fredagsgänget", { g, screen: await A.text() }); if (!g) return [A];
    const B = await L.phone(br, b, { q: "?join=" + g.code });
    await B.see("Fredagsgänget", 15000); await B.press("^\\s*(Jag hänger med|Gå med|Häng med)", { after: 3000 });
    ok("Lisa opens the link and is in the group", (await L.one("select count(*)::int from public.group_members where group_id=$1", [g.id])) === 2, await B.text());
    return [A, B];
  },
  async ol(br) {
    const { a, b, g } = await pair(), A = await L.phone(br, a), B = await L.phone(br, b);
    await A.press("", { sel: "#btn-beer", after: 2500 }); if (await A.see("Var dricker du", 3000)) await A.press("^Pitchers", { after: 4000 });
    const r = (await L.sql("select beer_count n, precise from public.beers where user_id=$1", [a.uid]))[0];
    ok("ÖL! = 1 on the server", r && r.n === 1, { r, screen: await A.text(400), refused: A.refused });
    await pollNow(B); const pin = await B.evaluate(() => (PN.s.beers || []).filter((x) => x.friend_name === "Anton").map((x) => x.beer_count));
    ok("Lisa sees Anton's pin with his name and 1", pin.length === 1 && pin[0] === 1, { pin, beers: await B.evaluate(() => PN.s.beers) });
    return [A, B];
  },
  async chatt(br) {
    const { a, b, g } = await pair(), A = await L.phone(br, a), B = await L.phone(br, b);
    await A.evaluate((g) => SOCIAL.openChat(g), g); await A.waitForTimeout(2000);
    await A.type("#sheet textarea, #sheet input[type=text], #sheet input:not([type])", "Vi ses på Pitchers"); await A.press("^\\s*(Skicka|Send)?\\s*(Skicka|Send)", { after: 2000 });
    ok("the line is on the server", (await L.one("select count(*)::int from public.group_msgs where group_id=$1 and user_id=$2 and body='Vi ses på Pitchers'", [g.id, a.uid])) === 1, await A.text());
    await B.evaluate((g) => SOCIAL.openChat(g), g);
    ok("Lisa reads it", await B.see("Vi ses på Pitchers"), await B.text());
    return [A, B];
  },
  async incheck(br) {
    const { a, b } = await pair(), A = await L.phone(br, a), B = await L.phone(br, b);
    // the bar card's own button (data-ci) without the map: a tap on a pin depends on the map tiles
    await A.evaluate((x) => { PN.ciBarById[x.id] = PN.ciBarById[x.id] || x; const b = document.createElement("button"); b.setAttribute("data-ci", x.id); document.body.appendChild(b); PN.doCheckin(b); }, BAR); await A.waitForTimeout(4000);
    let c = await L.one("select bar_id from public.checkins where user_id=$1 and expires_at>now()", [a.uid]);
    ok("the check-in is on the server", c === BAR.id, { c, screen: await A.text(300) });
    await pollNow(B); const s = await B.evaluate((id) => (PN.s.checkins || []).filter((x) => x.bar_id === id).map((x) => x.name), BAR.id);
    ok("Lisa sees Anton at Pitchers", s.includes("Anton"), s);
    return [A, B];
  },
  // the fault of 26 Dec: "Ägare + chef", "Lägesrapport", the button and the help text stood in 4 thin columns, one syllable a line
  async chef(br) {
    const { a, b, g } = await pair(); await L.must(a, "set_vice", { p_group_id: g.id, p_k: await k(g, b), p_on: true }); await L.must(a, "request_status", { p_group_id: g.id });
    const A = await L.phone(br, a);
    await A.click("#btn-groups"); await A.waitForTimeout(1800);
    if (!(await A.evaluate(() => !!document.querySelector("#sheet .chief-gi")))) await A.press(g.name, { sel: "#sheet .gcard, #sheet .gcard *, #sheet .glist li" });
    await A.waitForFunction(() => document.querySelector("#sheet .chief-gi") && document.querySelector("#sheet .chief-gi").children.length > 0, null, { timeout: 8000 }).catch(() => {});
    if (!(await A.evaluate(() => { const c = document.querySelector("#sheet .chief-gi"); return !!c && c.getBoundingClientRect().height > 2; }))) { await A.press("Meny|Mer|⋯|Om gruppen"); await A.press("Medlemmar|Om gruppen"); }
    const m = await A.evaluate(() => { const c = document.querySelector("#sheet .chief-gi"); if (!c) return null; const W = c.getBoundingClientRect().width;
      const bad = [...c.querySelectorAll("p,span,div,button,li")].filter((e) => e.children.length === 0 && e.textContent.trim().length > 12 && e.getBoundingClientRect().width > 0)
        .map((e) => { const r = document.createRange(); r.selectNodeContents(e); const lines = new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size; return { t: e.textContent.trim().slice(0, 40), n: e.textContent.trim().length / lines }; }).filter((x) => x.n < 9);
      const tops = [...c.children].filter((e) => e.getBoundingClientRect().height > 2), thin = tops.filter((e) => tops.length > 2 && e.getBoundingClientRect().width < W * 0.45 && !e.matches("button, .btn")).length;
      return { W: Math.round(W), kids: c.children.length, bad, thin, text: c.innerText.replace(/\n+/g, " | ").slice(0, 200) }; });
    ok("the chief card is on the screen", !!m && m.kids > 0 && /Gruppchef|Ägare|chef/i.test(m.text), m || await A.text());
    ok("the chief card is readable: no thin columns, no text with one syllable a line", !!m && !m.bad.length && m.thin < 2, m);
    return [A];
  },
  async event(br) {
    const { a, b, g } = await pair();
    await L.must(b, "invite_create", { p_title: "Quiz på Pitchers", p_starts_at: new Date(Date.now() + 90 * 60e3).toISOString(), p_group_ids: [g.id], p_bar_id: BAR.id, p_place: BAR.name, p_lat: BAR.lat, p_lng: BAR.lng, p_kind: "quiz", p_name: "Lisa" });
    const A = await L.phone(br, a); await A.waitForFunction(() => INVITE._list().length > 0, null, { timeout: 40000 }).catch(() => {});
    const inv = await A.evaluate(() => (INVITE._list()[0] || {}).id); if (!ok("the invite came to Anton's phone", !!inv)) return [A];
    await A.evaluate((id) => INVITE.open(id), inv); await A.see("Quiz på Pitchers"); await A.press("^\\s*(Kommer|Jag kommer|Ja)", { after: 2500 });
    const st = await L.sql("select * from public.inv_guests").catch(() => null) || await L.sql("select 1 where false");
    const B = await L.phone(br, b); await B.waitForFunction(() => INVITE._list().length > 0, null, { timeout: 40000 }).catch(() => {});
    await B.evaluate((id) => INVITE.open(id), inv); ok("Lisa sees that Anton comes", await B.see("Anton"), { t: await B.text(), st: st.length });
    ok("… and Anton's answer is 'Kommer' on his own phone", await A.see("Kommer"), await A.text());
    return [A, B];
  },
  async nota(br) {
    const { a, b, g } = await pair(), A = await L.phone(br, a);
    await A.evaluate((g) => RUNDAN.openNota(g), g); await A.waitForTimeout(1800); await A.press("Lägg till en utgift|Lägg till");
    await A.press("^\\W*Lisa", { sel: "#sheet .rnd-pp[aria-pressed=false]" }); await A.press("^Totalt"); await A.type("#rnd-amt", "120"); await A.type("#sheet .rnd-swinp", "0701740605"); await A.waitForTimeout(400); await A.press("Lägg till på notan", { after: 2500 });
    const n = (await L.must(a, "rnd_group", { p_group_id: g.id }));
    ok("the bill is on the server: 120 kr", JSON.stringify(n).includes("120"), { n, t: await A.text() });
    const B = await L.phone(br, b); await B.evaluate((g) => RUNDAN.openNota(g), g);
    ok("Lisa sees that she owes 60 kr to Anton", await B.see("60 kr") && await B.see("Anton"), await B.text());
    return [A, B];
  },
  async van(br) {
    const a = await L.person(++seq, "Anton"), b = await L.person(++seq, "Lisa"), code = [].concat(await L.must(b, "my_friend_code", { p_name: "Lisa" })).map((x) => x && x.code || x)[0];
    const A = await L.phone(br, a, { q: "?friend=" + code }); await A.waitForTimeout(1500);
    if ((await L.one("select count(*)::int from public.friendships")) === 0) await A.press("Skicka vänförfrågan", { after: 2000 });
    ok("the friend request is on the server", (await L.one("select count(*)::int from public.friendships where (a=$1 or b=$1) and status='pending'", [b.uid])) === 1, await A.text());
    const B = await L.phone(br, b); await B.evaluate(() => NEAR.openFriends()); await B.see("Anton"); await B.press("^\\W*(Ja|Godkänn|Acceptera)", { after: 2500 });
    ok("Lisa says yes: they are friends", (await L.one("select count(*)::int from public.friendships where (a=$1 or b=$1) and status='accepted'", [b.uid])) === 1, await B.text());
    return [A, B];
  },
  async spel(br) {
    const { a, b, g } = await pair(), A = await L.phone(br, a), B = await L.phone(br, b);
    await A.evaluate((g) => SPEL.play(g, "vem"), g); await A.waitForTimeout(3500);
    await B.evaluate((g) => SPEL.play(g, "vem"), g); await B.waitForTimeout(3500);
    const r = (await L.sql("select r.id, r.game, (select count(*)::int from public.spel_players p where p.room_id=r.id and p.status='in') n from public.spel_rooms r where r.group_id=$1 and not r.closed", [g.id]));
    ok("one room, both are in it", r.length === 1 && r[0].n === 2, { r, A: await A.text(300), B: await B.text(300) });
    ok("Anton's lobby shows Lisa", await A.evaluate(() => new Promise((res) => { let i = 0; (function f() { const o = document.querySelector("#sp, .sp"); if (o && /Lisa/.test(o.innerText)) return res(true); if (i++ > 30) return res(false); setTimeout(f, 300); })(); })), await A.evaluate(() => (document.querySelector("#sp, .sp") || document.body).innerText.slice(0, 400)));
    return [A, B];
  },
  async hem(br) {
    const { a, b, g } = await pair();
    await L.must(a, "walk_start", { p_home_lat: 60.158, p_home_lng: 15.2, p_group_ids: [g.id], p_group_id: g.id, p_lat: BAR.lat, p_lng: BAR.lng, p_acc: 9, p_name: "Anton" });
    const A = await L.phone(br, a), B = await L.phone(br, b);
    ok("Anton's phone shows that the walk is on", await A.evaluate(() => new Promise((r) => { let i = 0; (function f() { const h = window.HEMFOLJ, s = h && h.mine ? h.mine() : null; if (s || /(Följ mig hem: på|följer dig|Jag är hemma|Tryck Hemma)/i.test(document.body.innerText)) return r(true); if (i++ > 60) return r(false); setTimeout(f, 500); })(); })), await A.text(500));
    ok("Lisa sees that Anton is on his way home", await B.evaluate(() => new Promise((r) => { let i = 0; (function f() { if (/Anton[^\n]{0,40}(hem|väg)|(hem|väg)[^\n]{0,40}Anton/i.test(document.body.innerText) || document.querySelector(".hf-walker, .hf-pin, [class*=hf-w]")) return r(true); if (i++ > 60) return r(false); setTimeout(f, 500); })(); })), await B.text(500));
    return [A, B];
  }
};
// functions that may say no here, with the reason
const FINE = /^(pnlog_\w+|walk_timer_ready|set_ghost|my_ghost|my_account_deletion): /;   // not on every server yet, or the log
(async () => {
  await L.open(); const br = await chromium.launch({ executablePath: require("../env.js").CHROME });
  for (const f of Object.keys(F)) {
    if (ONLY.length && !ONLY.includes(f)) continue; cur = f; let ps = [];
    try { ps = await Promise.race([F[f](br), new Promise((r, no) => setTimeout(() => no(new Error("no end after 120 s")), 120e3))]) || []; } catch (e) { ok("the flow ran to its end", false, String(e.message).slice(0, 500)); }
    const no = [...new Set(ps.flatMap((p) => p.refused))].filter((x) => !FINE.test(x)), errs = ps.flatMap((p) => p.errs);
    if (ps.length) { ok("no function was refused", !no.length, no); ok("no page error", !errs.length, errs); }
    for (const c of br.contexts()) await Promise.race([c.close(), new Promise((r) => setTimeout(r, 5000))]);
  }
  await br.close(); await L.end(); console.log(`\nrealdb: ${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
