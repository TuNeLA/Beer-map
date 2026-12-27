// r-bar-pw.js — I-167 lane r-bar: R-25 the bar card (3 facts, then the buttons, one list of people) · R-26 the event sheet (the next
// event as a big card, filters and search under the list) · R-29 "Vilken öl?" as a slim line after ÖL! · R-37 parts: price form in one
// row, the line in Min kväll beside the times, times whole at large letters. Mocked Supabase, fixed clock (Thu 12 Nov 20:00).
// Usage: node r-bar-pw.js <port>     PN_SHOTS=<folder> = a picture of each state     ONLY=card,events = some parts
const { ctxFor, boot, wait } = require("./d2-helpers.js");
const { chromium } = require("playwright");
const SHOTS = process.env.PN_SHOTS || "", ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, x === undefined || c ? "" : JSON.stringify(x).slice(0, 900)); };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const at = (min) => new Date(Date.now() + min * 60e3).toISOString();
const PARMA = "x-la-parma-ludvika", PITCH = "n3472634175", LL = { [PARMA]: [60.15124, 15.18797], [PITCH]: [60.14997, 15.18679] };
const WEEK = Array(7).fill("660-1500");   // 11:00-01:00
const V = { width: 390, height: 844 };
const events = () => [
  { id: 501, title: "Pubquiz på Pitchers", kind: "quiz", starts_at: at(60), place: "Pitchers", bar_id: PITCH, lat: LL[PITCH][0], lng: LL[PITCH][1], km: 0.1 },
  { id: 502, title: "Quiz", kind: "quiz", starts_at: at(61), place: "La Parma Pub & Restaurang", bar_id: PARMA, lat: LL[PARMA][0], lng: LL[PARMA][1], km: 0.1 },
  { id: 503, title: "Ludvika HF – Borlänge HF", home: "Ludvika HF", away: "Borlänge HF", sport: "hockey", kind: "sport", league: "Hockeytvåan", starts_at: at(90), place: "Hitachi Arena", lat: 60.146, lng: 15.18, km: 1 },
  { id: 504, title: "Mora IK – Västerås IK", home: "Mora IK", away: "Västerås IK", sport: "hockey", kind: "sport", tv: true, league: "HockeyAllsvenskan", starts_at: at(92) },
  { id: 505, title: "Coverband", kind: "live", starts_at: at(1500), place: "Lobbybaren", lat: 60.15098, lng: 15.18663 },
  { id: 506, title: "Julfest med DJ", kind: "party", starts_at: at(1440 * 9), place: "Folkets Hus Ludvika", lat: 60.149, lng: 15.19 }];
const going = () => ({ v: 1, events: [{ id: 501, mine: false, n: 2, total: 2, who: [{ name: "Oskar" }, { name: "Lisa" }] }, { id: 502, mine: false, n: 1, total: 1, who: [{ name: "Oskar" }] }], friends: [] });

async function open(browser, o = {}) {
  const { ctx, page } = await ctxFor(browser, o.vp || V, { reduced: true, lang: o.lang, checkin: false });
  const errs = [], calls = []; page.on("pageerror", (e) => errs.push(e.message));
  const EV = o.events || events();
  await page.route(/rest\/v1\/rpc\/(events_near|events_near2|events_near3|events_going|event_go|bar_extra|bar_status|bar_norm|group_etas|set_beer_type|post_beer_v2|bar_prices_in|bar_hours_fixes)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    calls.push([fn, b]);
    if (fn === "events_near") return J(r, EV);   // js/events.js: a plain list
    if (/^events_near/.test(fn)) return J(r, { v: 1, server_time: at(0), events: EV });
    if (fn === "events_going") return J(r, o.nogo ? { v: 1, events: [], friends: [] } : going());
    if (fn === "event_go") return J(r, { v: 1, mine: !!b.p_on, n: 2, total: 2, who: b.p_on ? [{ name: "Anton", me: true }, { name: "Oskar" }] : [{ name: "Oskar" }], remind: false, told: true });
    if (fn === "bar_extra") return J(r, b.p_bar_id === PARMA && !o.bare ? { v: 1, prices: { stor: { kr: 79, n: 3, at: at(-3 * 1440) } } } : { v: 1 });
    if (fn === "bar_status") return J(r, o.bare ? [] : [{ bar_id: PARMA, queue: "long", queue_at: at(-12), queue_n: 2, entry: null, owner_n: 2, owner_name: "Ludvika Lager", owner_mine: true, offers: [] }]);
    if (fn === "bar_prices_in") return J(r, [{ bar_id: PARMA, kr: 79, n: 3 }, { bar_id: "a", kr: 70 }, { bar_id: "b", kr: 72 }, { bar_id: "c", kr: 79 }, { bar_id: "d", kr: 88 }]);
    if (fn === "post_beer_v2") return J(r, { accepted: true, beer_count: 7, drinks: 7, lat: b.p_lat, lng: b.p_lng, precise: true, expires_at: at(360), wait_seconds: 0, undo_until: at(2) });
    if (fn === "bar_hours_fixes") return J(r, o.bare ? [] : [{ id: PARMA, w: WEEK, src: "crowd", at: at(-9000) }]);
    if (fn === "set_beer_type") return J(r, { ok: true });
    return J(r, []);
  });
  if (o.seed) await ctx.addInitScript((s) => { for (const k in s) if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(s[k])); }, o.seed);
  await boot(page);
  await page.evaluate(() => document.querySelectorAll(".toast, .dl-cap").forEach((t) => t.remove()));
  return { ctx, page, errs, calls };
}
const shot = async (page, n) => { if (SHOTS) await page.screenshot({ path: SHOTS + "/" + n + ".png" }).catch(() => {}); };
async function bar(page, id, week) {
  await page.evaluate(([ll, id, week]) => { if (week && window.OPPET && OPPET.setFix) OPPET.setFix(id, week, "crowd"); window.__map.setView(ll, 17, { animate: false }); }, [LL[id], id, week || null]);
  await wait(page, 900);
  await page.evaluate((id) => { let m = null; window.__map.eachLayer((l) => { const o = l.options && l.options.olnuC; if (o && o.bar && String(o.bar.id) === id) m = l; }); if (m) m.fire("click"); }, id);
  await wait(page, 1700);
  await page.evaluate(() => document.querySelectorAll(".toast, .dl-cap").forEach((t) => t.remove()));
}
const vis = `const V=(e)=>!!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=="hidden";const R=(e)=>{if(!e)return null;const r=e.getBoundingClientRect();return{l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}};const T=(e)=>e?e.textContent.replace(/\\s+/g," ").trim():"";`;
const EMO = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const LARGE = "html:root:root{--fs-12:18px;--fs-14:21px;--fs-16:24px;--fs-18:27px;--fs-22:33px;--ds-fs-12:18px;--ds-fs-14:21px;--ds-fs-16:24px;--ds-fs-18:27px;--ds-fs-22:33px}";

const card = (page) => page.evaluate(`(()=>{${vis}
  const p=document.querySelector(".leaflet-popup:has(.bs)"); if(!p) return null; const q=(s)=>p.querySelector(s), sc=q(".leaflet-popup-content");
  const ci=q(".ci-btn, .ci-out"), eta=q(".eta-go"), heads=[...p.querySelectorAll(".pn-meter, .pn-bs-hero .pn-bs-fr2 b, .pn-bs-hero details[data-fold=here] summary")].filter(V).map(T);
  const s=R(sc);
  return { facts:[...p.querySelectorAll(".pn-bf-t")].map((e)=>({l:T(e.querySelector("small")),v:T(e.querySelector("b")),r:R(e),tag:e.tagName,cls:e.className,a:e.getAttribute("aria-label")})),
    ci:R(ci), ciTxt:T(ci), eta:T(eta), scroll:sc.scrollTop, box:s, people:heads, subs:[...p.querySelectorAll(".pn-bs-fr2 .pn-bs-fs")].map(T), fold:V(q("details[data-fold=here]")),
    dollar:[...p.querySelectorAll(".plc-pr, .ev-line")].filter(V).some((e)=>/\\$/.test(e.textContent)), okant:/Okänt än/.test(p.textContent), wood:!!q(".pn-bc--pub, .pn-bc"),
    hoursTwice:[...p.querySelectorAll(".pn-bs-oh, .bi-line")].filter(V).map(T), ev:[...p.querySelectorAll(".sa-evl")].filter(V).map((e)=>({t:T(e),y:R(e).t,btn:T(e.querySelector(".evs-gar, .ev-go")),h:R(e.querySelector("button")).h})),
    over:sc.scrollWidth-sc.clientWidth, y:{head:R(q(".bs-head")).t,facts:q(".pn-bf")?R(q(".pn-bf")).t:null,act:R(q(".pp-act")).t,ppl:q(".pn-meter")?R(q(".pn-meter")).t:null,hero:q(".pn-bs-hero")?R(q(".pn-bs-hero")).t:null} };})()`);

(async () => {
  const browser = await chromium.launch({ executablePath: require("./env.js").CHROME, args: ["--ignore-certificate-errors"] });
  const part = async (name, o, fn) => { if (ONLY.length && !ONLY.includes(name.split(" ")[0])) return; let s = null;
    try { s = await open(browser, o); await fn(s); ok(name + ": no page errors", s.errs.length === 0, s.errs); } catch (e) { ok(name + " exception " + (e && e.message), false); } if (s) await s.ctx.close().catch(() => {}); };

  await part("card", {}, async ({ page, calls }) => {
    await bar(page, PARMA, WEEK); await shot(page, "01-bar-card");
    let c = await card(page);
    ok("R-25 three facts in one row: Öppet till 01:00 · Stor stark 79 kr · Kö Lång", !!c && JSON.stringify(c.facts.map((f) => [f.l, f.v])) === JSON.stringify([["Öppet till", "01:00"], ["Stor stark", "79 kr"], ["Kö", "Lång"]]) && new Set(c.facts.map((f) => Math.round(f.r.t))).size === 1, c && c.facts);
    ok("R-25 order: wooden header, facts, buttons, people", !!c && c.wood && c.y.facts > c.y.head && c.y.act > c.y.facts && c.y.ppl > c.y.act && c.y.hero > c.y.ppl, c && c.y);
    ok("R-25 one list of people: '7 här nu', the friends, then 'Fyra till' in the same card", !!c && /^7 här nu/.test(c.people[0]) && c.people.length === 4 && /till/.test(c.people[3]) && /Inte i dina grupper/.test(c.people[3]), c && c.people);
    ok("R-25 a friend row says when they came, never how many beers", !!c && c.subs.length === 2 && c.subs.every((s) => /^Kom \d\d:\d\d$/.test(s)), c && c.subs);
    ok("R-25 no '$$' box, no 'Okänt än'", !!c && !c.dollar && !c.okant, c && { d: c.dollar, o: c.okant });
    ok("R-25 each fact shows once (hours and price left the header and the Info box)", !!c && c.hoursTwice.length === 0, c && c.hoursTwice);
    ok("R-25 the buttons: 'Checka in' and 'På väg'", !!c && /^Checka in$/.test(c.ciTxt) && /^(\S+ )?På väg$/.test(c.eta), c && [c.ciTxt, c.eta]);
    ok("R-25 every fact is a 44 px button that says what a tap does", !!c && c.facts.length === 3 && c.facts.every((f) => f.tag === "BUTTON" && f.r.h >= 44 && /\. /.test(f.a)), c && c.facts);
    ok("R-25 tonight's event under the people: 'Quiz', who goes, 'Jag går'", !!c && c.ev.length === 1 && /Quiz/.test(c.ev[0].t) && /Oskar går/.test(c.ev[0].t) && c.ev[0].btn === "Jag går" && c.ev[0].y > c.y.hero && c.ev[0].h >= 44, c && c.ev);
    await page.evaluate(() => { const b = document.querySelector(".leaflet-popup .sa-evl .evs-gar"); b && b.click(); }); await wait(page, 700);
    const g = await page.evaluate(() => { const b = document.querySelector(".leaflet-popup .sa-evl .evs-gar"); return b ? { p: b.getAttribute("aria-pressed"), t: b.textContent } : null; });
    ok("R-25 'Jag går' on the card saves it (event_go) and the button shows it", calls.some((x) => x[0] === "event_go" && x[1].p_event_id === 502 && x[1].p_on === true) && g && g.p === "true", g);
    await page.evaluate(() => { const d = document.querySelector(".leaflet-popup details[data-fold=here]"); if (d) d.open = true; }); await wait(page, 500); await shot(page, "02-bar-card-people-open");
    await page.evaluate(() => { const f = document.querySelectorAll(".pn-bf-t")[2]; if (f) f.click(); }); await wait(page, 700);
    const q = await page.evaluate(`(()=>{${vis} const b=document.querySelector(".leaflet-popup [data-bpq]"); const r=R(b); return {v:V(b), in:!!r&&r.t>0&&r.b<innerHeight};})()`);
    ok("R-25 a tap on Kö opens the queue buttons", q.v && q.in, q);
    await page.evaluate(() => { const c = document.querySelector(".leaflet-popup-content"); if (c) c.scrollTop = 520; }); await wait(page, 300); await shot(page, "03-bar-card-more");
    await page.evaluate(() => { const f = document.querySelectorAll(".pn-bf-t")[1]; if (f) f.click(); else { const b = document.querySelector('.leaflet-popup [data-bia="price"]'); b && b.click(); } }); await wait(page, 900);
    const pr = await page.evaluate(`(()=>{${vis} const r=document.querySelector(".bi-krrow"); if(!r) return null; const k=[...r.children].filter(V).map(R); return {tops:k.map((x)=>Math.round(x.t+x.h/2)),w:k.map((x)=>Math.round(x.w)),h:k.map((x)=>Math.round(x.h)),title:T(document.getElementById("sheet-title"))};})()`);
    await shot(page, "04-price-form");
    ok("R-37 price form: −5, the number, kr and +5 in ONE row, the two buttons the same size", !!pr && Math.max(...pr.tops) - Math.min(...pr.tops) <= 2 && pr.w[0] === pr.w[3] && pr.h[0] >= 44 && pr.w[1] > pr.w[0], pr);
  });
  await part("small", { vp: { width: 360, height: 740 } }, async ({ page }) => {
    await bar(page, PARMA, WEEK); await shot(page, "05-bar-card-360x740");
    const c = await card(page), vp = 740;
    ok("R-25 360x740: 'Checka in' is visible with no scroll", !!c && c.scroll === 0 && c.ci.b <= Math.min(vp, c.box.b) && c.facts.length === 3, c && { ci: c.ci, box: c.box });
    ok("R-25 360 px: no sideways scroll, no cut fact", !!c && c.over <= 0 && await page.evaluate(() => [...document.querySelectorAll(".pn-bf-t *")].every((e) => e.scrollWidth <= e.clientWidth + 1)), c && c.over);
    await page.addStyleTag({ content: LARGE }); await wait(page, 500); await shot(page, "06-bar-card-360-large");
    ok("R-37 large letters: the facts are whole", c.facts.length === 3 && await page.evaluate(() => [...document.querySelectorAll(".pn-bf-t")].every((e) => e.scrollWidth <= e.clientWidth + 1 && [...e.children].every((k) => k.scrollWidth <= k.clientWidth + 1))));
  });
  await part("bare", { bare: true, nogo: true, events: [] }, async ({ page }) => {
    await bar(page, PARMA, null); await shot(page, "07-bar-card-nothing-known");
    const c = await card(page);
    ok("R-25 nothing known: the facts say 'Lägg till', never a guess", !!c && c.facts.length === 3 && c.facts.slice(1).every((f) => f.v === "Lägg till"), c && c.facts);
    await page.evaluate(() => { const f = document.querySelectorAll(".pn-bf-t")[1]; f && f.click(); }); await wait(page, 800);
    ok("R-25 a tap on an unknown price opens the price form", await page.evaluate(() => !!document.querySelector(".bi-krrow")));
  });

  await part("events", {}, async ({ page, calls }) => {
    await page.evaluate(() => document.getElementById("btn-evs").click()); await wait(page, 1800); await shot(page, "10-events-tonight");
    const f = await page.evaluate(`(()=>{${vis} const b=document.getElementById("sheet-body"), h=b.querySelector(".evs-hero"), rows=[...b.querySelectorAll(".evs-list .evs-row, .evs-list .evs-tvh")].filter(V), seg=b.querySelector(".evs-time"), chips=b.querySelector(".evs-chips"), s=b.querySelector(".evs-sopen");
      const all=[h,...rows].filter(Boolean);
      return { title:T(document.getElementById("sheet-title")), sub:T(document.querySelector("#sheet .area-sub")), area:document.getElementById("sheet").className, first:all[0]?R(all[0]).t:null, hero:h?{t:T(h),btn:T(h.querySelector("button")),faces:h.querySelectorAll(".evs-face").length,bg:getComputedStyle(h).backgroundImage}:null,
        rows:rows.map(T), segY:R(seg).t, lastRow:rows.length?R(rows[rows.length-1]).b:0, segs:[...seg.querySelectorAll("button")].map((x)=>T(x.querySelector(".evs-seg-l"))), chips:chips?[...chips.children].map((x)=>x.dataset.k):[], sY:s?R(s).t:null, segVis:R(seg).b<=innerHeight, small:[...b.querySelectorAll("button")].filter(V).filter((x)=>R(x).h<44).map(T) };})()`);
    ok("R-26 the first event starts in the top third of the screen", f.first !== null && f.first <= 844 / 3, f.first);
    ok("R-26 the next event is a big colour card: when, title, who goes, one 'Jag går'", !!f.hero && /^Börjar om 1 timme/.test(f.hero.t) && /Pubquiz på Pitchers/.test(f.hero.t) && /Oskar och Lisa går/.test(f.hero.t) && f.hero.faces === 2 && f.hero.btn === "Jag går" && /gradient/.test(f.hero.bg), f.hero);
    ok("R-26 the title says the town, the plum top says how many", f.title === "Ikväll i Ludvika" && f.sub === "4 saker händer" && /area-event/.test(f.area), [f.title, f.sub, f.area]);
    ok("R-26 the rest of tonight under it, each event once", f.rows.length === 3 && !f.rows.some((t) => /Pubquiz/.test(t)) && !f.rows.some((t) => EMO.test(t)), f.rows);
    ok("R-26 filters and search are under the list, the time choice is always in view", f.segVis && f.sY > f.lastRow && JSON.stringify(f.segs) === '["Ikväll","Helgen","Månad"]', f);
    ok("R-26 the 'Kväll' filter of lane r-data is still there", f.chips.includes("kvall") && f.chips.includes("quiz"), f.chips);
    ok("R-26 every button is 44 px high", f.small.length === 0, f.small);
    await page.evaluate(() => document.querySelector(".evs-hero button").click()); await wait(page, 700);
    ok("R-26 'Jag går' on the card saves it", calls.some((x) => x[0] === "event_go" && x[1].p_event_id === 501) && await page.evaluate(() => document.querySelector(".evs-hero button").getAttribute("aria-pressed") === "true"));
    await page.evaluate(() => { document.querySelectorAll(".toast").forEach((t) => t.remove()); const b = document.getElementById("sheet-body"); b.scrollTop = 9999; }); await wait(page, 300); await shot(page, "11-events-filters");
    ok("R-26 scrolled to the end: rows, then the time choice, the type chips, the map switch, 'Sök eller tipsa'", await page.evaluate(`(()=>{${vis} const y=(s)=>{const e=[...document.querySelectorAll("#sheet-body "+s)].filter(V).pop(); return e?R(e).t:NaN;}; const l=[".evs-row",".evs-time",".evs-chips",".evs-maptg",".evs-sopen"].map(y); return l.every((v,i)=>i===0||v>l[i-1]);})()`));
    await page.evaluate(() => { const b = [...document.querySelectorAll(".evs-time button")].pop(); b.click(); }); await wait(page, 900); await shot(page, "12-events-month");
    ok("R-26 another range: the title follows", (await page.evaluate(() => document.getElementById("sheet-title").textContent)) === "Månaden i Ludvika");
    await page.evaluate(() => document.querySelector(".evs-sopen").click()); await wait(page, 500);
    const s = await page.evaluate(`(()=>{${vis} const q=document.querySelector(".evs-q"); return {v:V(q),y:R(q).t,foc:document.activeElement===q,tip:V(document.querySelector(".evs-tip"))};})()`); await shot(page, "13-events-search");
    ok("R-26 'Sök eller tipsa' opens the search field on top, with the tip button", s.v && s.foc && s.y < 844 / 3 && s.tip, s);
    await page.evaluate(() => { document.querySelector(".evs-sx, .evs-qx").click(); }); await wait(page, 300);
    await page.evaluate(() => document.querySelector(".evs-list .evs-row, .evs-hero").click()); await wait(page, 500); await shot(page, "14-event-detail");
    ok("R-26 a tap on a row opens the event", await page.evaluate(() => !!document.querySelector(".evs-detail .evs-d-t")));
  });
  await part("evempty", { events: [], nogo: true }, async ({ page }) => {
    await page.evaluate(() => document.getElementById("btn-evs").click()); await wait(page, 1800); await shot(page, "15-events-empty");
    const e = await page.evaluate(`(()=>{${vis} return {box:V(document.querySelector(".evs-empty")),hero:!!document.querySelector(".evs-hero"),sub:T(document.querySelector("#sheet .area-sub")),t:T(document.getElementById("sheet-title"))};})()`);
    ok("R-26 nothing on: the one empty state, no empty hero, no '0 saker'", e.box && !e.hero && !/0/.test(e.sub), e);
  });

  const REC = { "olnu.beer.recent": [{ id: "7310401006697", n: "Mariestads Export", t: "lager", at: Date.now() - 864e5, p: 0 }] };
  const beer = async (page) => { await page.evaluate(() => document.getElementById("btn-beer").click()); await page.waitForFunction(() => { const s = document.querySelector(".bp-strip"); return s && !s.hidden; }, null, { timeout: 10000 }).catch(() => {}); await wait(page, 1500); };
  const line = (page) => page.evaluate(`(()=>{${vis} const s=document.querySelector(".bp-strip"); if(!s||s.hidden) return null; const r=R(s); return {slim:s.classList.contains("bp-slim"),r:r,btn:[...s.querySelectorAll("button")].filter(V).map((b)=>({t:T(b)||b.getAttribute("aria-label"),h:R(b).h,w:R(b).w,r:R(b).r})),q:V(s.querySelector(".bmp-q")),hit:[...document.querySelectorAll(".locate-btn, #btn-other, #btn-beer, #btn-groups")].filter(V).filter((e)=>{const x=R(e);return !(x.r<=r.l||x.l>=r.r||x.b<=r.t||x.t>=r.b);}).map((e)=>e.id)};})()`);
  await part("strip", { seed: REC }, async ({ page, calls }) => {
    await beer(page); await shot(page, "20-after-beer");
    let s = await line(page);
    ok("R-29 after ÖL!: one slim line, the map stays (under 15 % of the screen)", !!s && s.slim && s.r.h * s.r.w < 390 * 844 * 0.15, s);
    ok("R-29 the line: my last beer, two common kinds, 'Sök'", !!s && /^Mariestads Export/.test(s.btn[1].t) && s.btn[1].w >= 120 && s.btn.slice(2, 5).map((b) => b.t).join(",") === "Lager,IPA,Sök", s && s.btn);
    ok("R-29 44 px targets, inside the line, over no map or dock button", !!s && s.btn.every((b) => b.h >= 44 && b.w >= 44 && b.r <= s.r.r + 1) && s.hit.length === 0, s);
    await page.evaluate(() => { const b = [...document.querySelectorAll(".bp-strip button")].find((x) => /^Sök/.test(x.textContent.trim())); b && b.click(); }); await wait(page, 700); await shot(page, "21-full-panel");
    s = await line(page);
    ok("R-29 'Sök' opens the full panel (search field, 10 kinds)", !!s && !s.slim && s.q && await page.evaluate(() => document.querySelectorAll(".bp-strip [data-bpt]").length === 10), s);
    await page.evaluate(() => history.back()); await wait(page, 600);
    ok("R-29 back closes the full panel", (await line(page)) === null && await page.evaluate(() => !!document.getElementById("btn-beer")));
    await page.evaluate(() => window.BARSPLUS.onBeerAccepted({ beer_count: 8 }, {})); await wait(page, 1600);
    await page.evaluate(() => { const b = document.querySelector(".bp-strip [data-bpt=ipa]"); b && b.click(); }); await wait(page, 600);
    ok("R-29 one tap on a kind saves it and the line goes", (await line(page)) === null && calls.some((c) => c[0] === "set_beer_type" && c[1].p_type === "ipa"), calls.filter((c) => c[0] === "set_beer_type"));
    // the gate: a waiting pop-up does not wait for ever behind a line that nobody uses; a sheet that I open takes the line away
    await page.evaluate(() => window.BARSPLUS.onBeerAccepted({ beer_count: 9 }, {})); await wait(page, 1600);
    const g0 = await page.evaluate(() => { window.__ran = 0; OLNU_STRIP.after(() => { window.__ran++; }); return { up: OLNU_STRIP.up(), ran: window.__ran }; });
    await page.evaluate(() => { const real = Date.now.bind(Date); Date.now = () => real() + 58000; }); await wait(page, 4500);   // the line holds the gate for 60 s (= the calm minute after a beer)
    const g1 = await page.evaluate(() => ({ ran: window.__ran, up: OLNU_STRIP.up() }));
    ok("R-29 a pop-up waits for the line at first, but not for ever", g0.up && g0.ran === 0 && g1.ran === 1 && !g1.up && (await line(page)) === null, { g0, g1 });
    await page.evaluate(() => window.BARSPLUS.onBeerAccepted({ beer_count: 10 }, {})); await wait(page, 15000);
    ok("R-29 no timer: with nothing waiting the line stays (WCAG 2.2.1)", !!(await line(page)));
    await page.evaluate(() => document.getElementById("btn-groups").click()); await wait(page, 900);
    ok("R-29 a sheet that I open takes the line away", (await line(page)) === null);
  });
  await part("strip360", { vp: { width: 360, height: 740 } }, async ({ page }) => {
    await beer(page); await shot(page, "22-after-beer-360-new-user");
    const s = await line(page);
    ok("R-29 360 px, no beer picked before: three kinds and 'Sök', nothing cut", !!s && s.slim && s.btn.filter((b) => /^(Lager|IPA|Pilsner|Sök)$/.test(b.t)).length === 4 && s.r.r <= 360 && s.hit.length === 0, s);
  });

  await part("night", {}, async ({ page }) => {
    await page.evaluate(() => window.NIGHTLOG.open()); await wait(page, 1600);
    await page.evaluate(() => { const l = document.querySelector(".nl-list"); l && l.scrollIntoView({ block: "center" }); }); await wait(page, 300); await shot(page, "30-min-kvall");
    const m = () => page.evaluate(`(()=>{${vis} const l=document.querySelector(".nl-list"); if(!l) return null; const b=getComputedStyle(l,"::before"), lr=R(l), x=parseFloat(getComputedStyle(l).borderLeftWidth)>0?lr.l+1:lr.l+parseFloat(b.left)+parseFloat(b.width)/2;
      const its=[...l.querySelectorAll(".nl-it")].map((i)=>{const g=document.createRange();g.selectNodeContents(i.querySelector(".nl-t"));const t=g.getBoundingClientRect(),e=R(i.querySelector(".nl-e"));return{tl:t.left,tr:t.right,lines:g.getClientRects().length,cut:[...i.querySelectorAll(".nl-x b, .nl-x small")].some((e)=>{const r=document.createRange();r.selectNodeContents(e);const fs=parseFloat(getComputedStyle(e).fontSize);return R(e).h<fs*1.2;}),ex:(e.l+e.r)/2,el:e.l};}); return {x:x,its:its,w:lr.r,ow:l.scrollWidth-l.clientWidth};})()`);
    let n = await m();
    ok("R-37 Min kväll: the line goes through the icons, not through the times", !!n && n.its.length > 1 && n.its.every((i) => n.x > i.tr + 1 && Math.abs(n.x - i.ex) <= 2), n);
    await page.addStyleTag({ content: LARGE }); await wait(page, 400); await page.evaluate(() => { const l = document.querySelector(".nl-list"); l && l.scrollIntoView({ block: "center" }); }); await shot(page, "31-min-kvall-large");
    n = await m();
    ok("R-37 large letters: a time is one whole line ('17:00', not '17:0 / 0')", !!n && n.its.every((i) => i.lines === 1 && i.tr <= i.el && !i.cut) && n.ow <= 0, n);
  });
  await browser.close();
  console.log(`\n${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0);
})();
