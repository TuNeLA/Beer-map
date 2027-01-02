// card-parts.js — the parts of card-pw.js (see its header). Not a test file by itself.
const T = require("./card-pw.js");
const { open, shot, card, close, openFriend, facePt, skals, wait, ok, WK, pin, PARMA, scene, CIS } = T;
const LP = "x-la-parma-ludvika";
const tap = async (page, sel) => { const r = await page.evaluate((s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const q = e.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; }, sel); if (r) await page.mouse.click(r.x, r.y); return !!r; };
const near = (a, b, d) => Math.abs(a - b) <= d;

/* ---------- A: every door, the same card ---------- */
exports.card = async (b) => {
  for (const vp of WK ? [null] : [{ width: 390, height: 844 }, { width: 360, height: 740 }]) {
    const { ctx, page, errs, S } = await open(b, { vp: vp || undefined }), P = (vp ? vp.width : "wk") + ": ";
    await openFriend(page, 101); let c = await card(page);
    ok(P + "a friend at a bar: name, place and time, and Skål + Jag kommer + Skriv", c.kind === "out" && c.name === "Lisa" && /La Parma/.test(c.line) && /sedan \d\d:\d\d/.test(c.line) && c.skal && /Skåla med Lisa/.test(c.skal.txt) && c.come && c.write, c);
    ok(P + "all three answers are on the screen without a scroll, in the lower half (under the thumb)", [c.skal, c.come, c.write].every((q) => q && q.in && q.t > c.H * 0.5), c);
    ok(P + "Skål is the big one: full width, 56 px; the two others 48 px", c.skal && c.skal.h >= 56 && c.skal.w > 300 && c.come.h >= 48 && c.write.h >= 48, c);
    ok(P + "the card takes at most " + (vp && vp.height < 800 ? 52 : 46) + " % of the screen: the map stays in sight", c.sheetH / c.H <= (vp && vp.height < 800 ? 0.52 : 0.46) && c.map, [c.sheetH, c.H]);
    ok(P + "the name stands once", c.names === 1, c.names);
    const tt = await page.evaluate(() => new Promise((res) => { PN.toast("Ida: var är ni?", { ms: 3000, err: true }); setTimeout(() => { const t = document.querySelector("#toasts .toast"), a = document.querySelector(".fc-ans"), q = t && t.getBoundingClientRect(), s = document.getElementById("sheet").getBoundingClientRect(); res(q && a ? { b: Math.round(q.bottom), top: Math.round(s.top), t: Math.round(q.top) } : null); }, 700); }));
    ok(P + "a toast stands over the map, above the card: never over the answers", tt && tt.b <= tt.top && (WK || tt.t > 100), tt);   // in WebKit the header lies under the dark layer: nothing to tap there, so the message takes that free strip (js/msgs.js)
    await page.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((t) => t.remove()));
    const at = c.skal && c.skal.t;
    await openFriend(page, 104); c = await card(page);
    ok(P + "the next card (a free friend) has Skål at the same place", c.name === "Robban" && /Ute i Ludvika/.test(c.line) && c.skal && near(c.skal.t, at, 1), { c, at });
    await openFriend(page, 105); c = await card(page);
    ok(P + "only the town is known: no 'Jag kommer', no bar; Skål stays at the same place", c.name === "Maja" && /Ute i Ludvika/.test(c.line) && !c.come && c.write && c.skal && near(c.skal.t, at, 1), { c, at });
    const z = await page.evaluate(() => __map.getZoom());
    ok(P + "only the town is known: the map does not go closer than the town (zoom 13.5)", z <= 13.6, z);
    await close(page);
    // not out: a place is never shown, and no button that the server refuses
    await page.evaluate(() => PROFCARD.open({ fid: 19, name: "Nisse", live: false })); await wait(page, 1500); c = await card(page);
    ok(P + "a friend at home: 'Hemma ikväll', no place, no Skål, one big 'Skriv till Nisse'", c.kind === "home" && /Hemma ikväll/.test(c.line) && c.skal && /Skriv till Nisse/.test(c.skal.txt) && !c.come && !c.map, c);
    await close(page);
    // the other friend with the same name: no guess
    await page.evaluate(() => { const x = PN.s.beers.find((q) => q.friend_name === "Robban"); PN.s.beers.push(Object.assign({}, x, { id: 999 })); PROFCARD.open({ key: "ik-robban", name: "Robban" }); }); await wait(page, 1500); c = await card(page);
    ok(P + "two friends called Robban are out: no guess (no place, no Skål, only Skriv)", !/Ludvika/.test(c.line) && c.skal && /Skriv till/.test(c.skal.txt) && !c.map, c);
    await page.evaluate(() => { PN.s.beers.pop(); }); await close(page);
    // 10 drinks: care, not skål
    // The SERVER says 10: a number that only stands in the app's memory goes back to 1 at the next automatic refresh (that was the "flaky" red of 1 January).
    const count = async (n) => { S.beers.find((x) => x.id === 104).beer_count = n; await page.evaluate(() => { PN.refresh(true); }); await page.waitForFunction((n) => { const q = PN.s.beers.find((x) => String(x.id) === "104"); return q && q.beer_count === n; }, n, { timeout: 8000, polling: 100 }); };
    await count(10); await openFriend(page, 104); c = await card(page);
    ok(P + "10 drinks: no Skål, 'Hör av dig till Robban'", c.skal && /Hör av dig till Robban/.test(c.skal.txt), c); await count(1);
    await close(page);
    // the whole profile: one tap, and back
    await openFriend(page, 101); await tap(page, ".fc-more"); await wait(page, 300); await T.still(page); await wait(page, 300); c = await card(page);
    const full = await page.evaluate(() => { const v = (q) => { const e = document.querySelector("#sheet-body .pc-page " + q); return !!(e && e.getClientRects().length); }; return { rank: v(".pc-rank"), medals: v(".pc-medals"), groups: v(".pc-groups"), more: v(".pc-more-b"), vis: getComputedStyle(document.getElementById("backdrop")).backgroundColor }; });
    ok(P + "'Visa hela profilen': rank, medals, groups and '...' are there, the answers stay, the normal sheet is back", c.full && full.rank && full.medals && full.groups && full.more && c.skal && !c.map, { c, full });
    await tap(page, ".fc-more"); await wait(page, 300); await T.still(page); await wait(page, 300); c = await card(page);
    ok(P + "'Visa mindre': the small card over the map again", !c.full && c.map, c);
    ok(P + "one server read for the person, no second poll for the card", S.calls.filter((q) => q[0] === "profile" && q[1] === "Lisa").length <= 2, S.calls);
    // a group mate who is not a friend yet: "Lägg till" stands beside the door to the profile
    S.people.Oskar = { fr: "none", fid: null, add: { g: "11111111-2222-3333-4444-555555555555", k: "bbbbbbbbbbbb" } }; await close(page); await openFriend(page, 102); await wait(page, 600);
    const add = await page.evaluate(() => { const e = document.querySelector("#sheet-body .fc-foot .pc-add"), r = e && e.getBoundingClientRect(); return r ? { h: Math.round(r.height), t: e.textContent, in: r.bottom <= innerHeight } : null; });
    ok(P + "a group mate who is not my friend: 'Lägg till' is on the card (44 px)", add && add.h >= 44 && /Lägg till/.test(add.t) && add.in, add);
    const small = await page.evaluate(() => [...document.querySelectorAll("#sheet button")].filter((e) => e.getClientRects().length && !e.disabled).map((e) => { const r = e.getBoundingClientRect(), a = getComputedStyle(e, "::after"), y = parseFloat(a.top) < 0 ? -2 * parseFloat(a.top) : 0; return { c: e.className || e.id, w: Math.round(r.width), h: Math.round(r.height + y) }; }).filter((q) => q.w < 44 || q.h < 44));
    ok(P + "every button of the card is at least 44 x 44 px", !small.length, small);
    ok(P + "no page error", !errs.length, errs);
    await ctx.close();
  }
};

/* ---------- B: from the map ---------- */
const free = (page, id) => page.evaluate((id) => { const b = PN.s.beers.find((x) => String(x.id) === String(id)), p = __map.latLngToContainerPoint([b.lat, b.lng]), r = __map.getContainer().getBoundingClientRect(), s = document.getElementById("sheet").getBoundingClientRect(), h = document.getElementById("live-count").getBoundingClientRect();
  return { x: p.x + r.left, y: p.y + r.top, midX: innerWidth / 2, top: h.bottom, low: s.top }; }, id);
const inFree = (q) => near(q.x, q.midX, 40) && q.y > q.top + 60 && q.y < q.low - 10;
exports.map = async (b) => {
  const { ctx, page, errs, S } = await open(b);
  const f = await facePt(page, LP, 1); ok("setup: the second face at La Parma is drawn", !!f, f);
  const t0 = Date.now(); if (f) await page.mouse.click(f.x, f.y);
  await page.waitForFunction(() => document.querySelector("#sheet-body .pc-page .pc-name"), null, { timeout: 4000 }).catch(() => {}); const ms = Date.now() - t0;
  await wait(page, 1000); let c = await card(page);
  const two = await page.evaluate(() => { const fr = []; BARS.assign(PN.s.beers).perBar["x-la-parma-ludvika"].beers.forEach((x) => { if (x.friend_name) fr.push(x.friend_name); }); return fr[1]; });
  ok("a tap on the 2nd of 3 faces = that friend's card (" + two + "), not a list, not the bar", c.name === two && c.kind === "out" && !c.pop, { c, ms });
  let q = await free(page, 102); ok("the friend stands in the middle of the free map, over the card (<= 40 px off)", inFree(q), q);
  const mk = await page.evaluate(() => { const e = document.querySelector(".fc-pin"), r = e && e.getBoundingClientRect(); return r ? { n: document.querySelectorAll(".fc-pin").length, x: r.left + r.width / 2, b: r.bottom, w: r.width } : null; });
  ok("one big marked face stands over the exact spot", mk && mk.n === 1 && near(mk.x, q.x, 3) && mk.b <= q.y + 2 && mk.w >= 56, { mk, q });
  ok("'1 av 6' (Kalle who drives counts too, card-f) and the next friend's small face at the side", c.n === "1 av 6" && await page.evaluate(() => !!document.querySelector(".fc-next") && !document.querySelector(".fc-prev")), c);
  const skT = c.skal.t;
  await tap(page, ".fc-next"); await wait(page, 1100); c = await card(page);
  const second = c.name; ok("the small face at the side = the next friend: first the same bar", ["Lisa", "Ida"].includes(c.name) && c.n === "2 av 6", c);
  ok("the answers did not move", near(c.skal.t, skT, 1), [c.skal, skT]);
  // a swipe to the left = the next one; a short swipe does nothing; a swipe to the right = back
  const swipe = async (dx) => { const y = c.top + 130, x = 195 - dx / 2; await page.mouse.move(x, y); await page.mouse.down(); for (let i = 1; i <= 6; i++) { await page.mouse.move(x + (dx * i) / 6, y); await wait(page, 30); } await wait(page, 120); await page.mouse.up(); await wait(page, 1000); return card(page); };
  let s1 = await swipe(-30); ok("a swipe of 30 px: the same friend", s1.name === second, s1);
  s1 = await swipe(-120); ok("a swipe to the left: the next friend (3 av 6)", s1.n === "3 av 6" && s1.name !== second, s1);
  s1 = await swipe(120); ok("a swipe to the right: back", s1.name === second && s1.n === "2 av 6", s1);
  await page.keyboard.press("ArrowRight"); await wait(page, 300); await page.keyboard.press("ArrowRight"); await wait(page, 1100); c = await card(page);
  const pinned = (n) => page.evaluate((n) => { const b = PN.s.beers.find((x) => x.friend_name === n); return b ? b.id : null; }, n); let id4 = await pinned(c.name), nr = "4 av 6";
  if (id4 == null) { ok("the friend who drives (no beer pin) is one of them", c.name === "Kalle" && c.kind === "ci" && c.n === nr, c); await page.keyboard.press("ArrowRight"); await wait(page, 1100); c = await card(page); id4 = await pinned(c.name); nr = "5 av 6"; }
  q = await free(page, id4);
  ok("arrow keys: the next friend (" + c.name + "), and the map followed", c.n === nr && inFree(q), { c, q });
  const lv = await page.evaluate(() => SHEETNAV._levels().length); ok("five friends later the back stack has one step (back = close)", lv === 1, lv);
  // one click router
  await openFriend(page, 101); await wait(page, 600);
  const spot = await page.evaluate(() => { const m = document.getElementById("map").getBoundingClientRect(), s = document.getElementById("sheet").getBoundingClientRect(); const v = (GLBARS._view() || []).filter((x) => { const y = x.y + m.top; return y > 170 && y < s.top - 20 && x.x > 30 && x.x < 300 && !/Parma/.test(x.name || ""); })[0]; return v ? { x: v.x + m.left, y: v.y + m.top, name: v.name } : null; });
  ok("setup: an other bar (" + (spot && spot.name) + ") is in sight beside the card", !!spot, spot);
  if (spot) { await page.mouse.click(spot.x, spot.y); await wait(page, 1200); c = await card(page); ok("one click router: a tap on a bar closes the card and opens nothing", !c.open && !c.pop && !c.map, c); await page.mouse.click(spot.x, spot.y); await wait(page, 1500); c = await card(page); ok("the next tap opens that bar as always", c.pop, c); }
  await close(page);
  await openFriend(page, 101); await wait(page, 800); const g = await facePt(page, LP, 1);
  if (g) { await page.mouse.click(g.x, g.y); await wait(page, 1100); c = await card(page); ok("with the card open a tap on an other face changes the friend", c.open && c.name === two, { c, g }); }
  await openFriend(page, 101); await page.evaluate(() => { const l = document.createElement("label"), i = document.createElement("input"); i.type = "checkbox"; l.style.cssText = "position:fixed;left:-9999px;top:0"; l.appendChild(i); document.body.appendChild(l); l.click(); l.remove(); }); await wait(page, 900); c = await card(page);
  ok("the hidden switch that gives the tick on an iPhone (fx.js) is not a tap beside the card: the card stays", c.open && c.name === "Lisa", c);
  const c0 = await page.evaluate(() => __map.getCenter()); await page.mouse.move(120, 300); await page.mouse.down(); for (let i = 1; i <= 8; i++) { await page.mouse.move(120 + i * 12, 300); await wait(page, 16); } await page.mouse.up(); await wait(page, 700);
  const c1 = await page.evaluate(() => __map.getCenter()); c = await card(page);
  ok("the map under the card is alive: a drag moves it and the card stays", Math.abs(c1.lng - c0.lng) > 1e-5 && c.open, { c0, c1, open: c.open });
  await page.keyboard.press("Escape"); await wait(page, 700);
  ok("closed: no marker and no open-map state is left", await page.evaluate(() => !document.querySelector(".fc-pin") && !document.documentElement.classList.contains("fc-map") && !document.querySelector(".fc-hid")));
  // the friend goes home while the card is open
  await openFriend(page, 104); S.beers = S.beers.filter((x) => x.id !== 104); await page.evaluate(() => PN.refresh(true)); await wait(page, 1800); c = await card(page);
  ok("the friend goes home: 'Robban är inte ute längre', no Skål, Skriv stays", /Robban är inte ute längre/.test(c.line) && c.skal && /Skriv till Robban/.test(c.skal.txt) && !c.come, c);
  await close(page); await page.evaluate((ll) => __map.setView(ll, 16, { animate: false }), [PARMA[0] - 0.0012, PARMA[1]]); await wait(page, 900);
  // my own pin and strangers keep the pop-up; "+N" keeps the list
  const fr4 = await page.evaluate(() => { const fr = ["Lisa", "Oskar", "Ida", "Kalle"].map((n) => ({ name: n, b: PN.s.beers.find((x) => x.friend_name === n) || null })); fr[3].ci = PN.s.checkins.find((x) => x.name === "Kalle"); return PN.mapFaces(fr, -1, { name: "La Parma" }); });
  await wait(page, 1200); const hn = await page.evaluate(() => ({ t: document.getElementById("sheet-title").textContent, rows: [...document.querySelectorAll("#sheet-body .fl-row")].map((r) => r.textContent) }));
  ok("'+N' opens the list 'Här nu' with a row for each friend", fr4 && /Här nu/.test(hn.t) && hn.rows.length === 4 && /Skål/.test(hn.rows[0]) && /Kalle/.test(hn.rows[3]) && !/Skål/.test(hn.rows[3]), hn);
  ok("no page error", !errs.length, errs);
  await ctx.close();
};

/* ---------- C: the answer comes at once ---------- */
exports.skal = async (b) => {
  let o = await open(b, { skal: { ms: 1500 } }), { ctx, page, errs, S } = o;
  await openFriend(page, 102);
  const r = await page.evaluate(() => new Promise((res) => { const b = document.querySelector(".fc-skal"); if (!b) return res(null); const t0 = performance.now(); b.click(); const same = b.textContent; requestAnimationFrame(() => requestAnimationFrame(() => res({ same, ms: Math.round(performance.now() - t0), txt: b.textContent, dis: b.disabled, anim: document.querySelector(".fc-duo") ? document.querySelector(".fc-duo").getAnimations({ subtree: true }).length : 0, ring: document.querySelector(".fc-pin-r") ? document.querySelector(".fc-pin-r").getAnimations().length : 0 }))); }));
  ok("the server needs 1.5 s: 'Skålat' stands in the same task as the tap", r && /Skålat/.test(r.same) && r.dis, r);
  if (!WK) ok("the two characters move from the next frame; one ring at the friend on the map", r && r.anim >= 4 && r.ring === 1, r);
  await page.evaluate(() => { const b = document.querySelector(".fc-skal"); b.click(); b.click(); }); await wait(page, 2200);
  let c = await card(page); ok("three taps = one call; the card stays 'Skålat', no pop-up text over it", skals(S).length === 1 && skals(S)[0][1] === "102" && /Skålat/.test(c.skal.txt) && !c.toasts.length, { s: skals(S), c });
  await close(page); await openFriend(page, 102); c = await card(page); ok("open the card again: still 'Skålat', the two stand together", /Skålat/.test(c.skal.txt) && c.skal.dis && c.two, c);
  // the server says no
  S.skal = { ms: 400, code: "boom" }; await openFriend(page, 104); await tap(page, ".fc-skal"); await wait(page, 120); c = await card(page); const first = c.skal.txt; await wait(page, 1200); c = await card(page);
  ok("the server says no: the button comes back and one line says what to do", /Skålat/.test(first) && /Skåla med Robban/.test(c.skal.txt) && !c.skal.dis && c.bad && /Skålen kom inte fram\. Försök igen/.test(c.line) && !c.two && !c.toasts.length, { first, c });
  await shot(page, "skal-error");
  S.skal = null; await tap(page, ".fc-skal"); await wait(page, 900); c = await card(page); ok("try again: it goes through, the line says place and time again", /Skålat/.test(c.skal.txt) && !c.bad && /Ute i Ludvika/.test(c.line), c);
  ok("no page error", !errs.length, errs); await ctx.close();
  // no network
  o = await open(b); ({ ctx, page, S } = o); await openFriend(page, 101); await ctx.setOffline(true); await wait(page, 300); await tap(page, ".fc-skal"); await wait(page, 500); c = await card(page);
  ok("no network: the card still shows who and where; the button says 'Skickar…', never 'Skålat'", /La Parma/.test(c.line) && /Skickar/.test(c.skal.txt) && !skals(S).length, c);
  await shot(page, "no-network"); await ctx.setOffline(false); await wait(page, 1500); c = await card(page);
  ok("the network is back: the skål goes out by itself, once", /Skålat/.test(c.skal.txt) && skals(S).length === 1, { c, s: skals(S) }); await ctx.close();
  // store build: no glass, no lines, no clink
  o = await open(b); ({ ctx, page } = o); await page.evaluate(() => { window.OLNU_STORE = true; window.__cl = 0; const f = FX.sound.clink; FX.sound.clink = function () { window.__cl++; return f.apply(this, arguments); }; });
  await openFriend(page, 102); await tap(page, ".fc-skal"); await wait(page, 1200);
  const st = await page.evaluate(() => ({ cl: window.__cl, glass: [...document.querySelectorAll(".fc-hand")].filter((e) => e.firstChild).length, lines: document.querySelectorAll(".fc-hit i").length, ok: !!document.querySelector(".fc-ok"), two: !!document.querySelector(".fc-duo.two") }));
  ok("store build: the two faces and a check; no glass, no lines, no clink", st.two && st.ok && !st.glass && !st.lines && !st.cl, st); await shot(page, "skal-store"); await ctx.close();
  // reduced motion: the end picture at once
  o = await open(b, { reduced: true }); ({ ctx, page } = o); await openFriend(page, 102);
  const rm = await page.evaluate(() => { const b = document.querySelector(".fc-skal"); if (!b) return null; b.click(); return { two: !!document.querySelector(".fc-duo.two"), an: document.querySelector(".fc-duo").getAnimations({ subtree: true }).length, txt: b.textContent }; });
  ok("reduced motion: the end picture stands at once, nothing moves", rm && rm.two && rm.an === 0 && /Skålat/.test(rm.txt), rm); await ctx.close();
};

/* ---------- D: "Ute nu" ---------- */
exports.list = async (b) => {
  const { ctx, page, errs, S } = await open(b);
  const L = () => page.evaluate(() => ({ title: document.getElementById("sheet-title").textContent, first: (document.querySelector("#sheet-body > *") || {}).className || "", all: (document.querySelector(".fl-all") || {}).textContent, allHid: (document.querySelector(".fl-all") || {}).hidden, rows: [...document.querySelectorAll("#sheet-body .fl-row")].map((r) => ({ n: r.querySelector("b").textContent, s: r.querySelector("small").textContent, b: r.querySelector(".fl-go").textContent, dis: r.querySelector(".fl-go").disabled, me: !!r.querySelector(".fl-me"), h: Math.round(r.getBoundingClientRect().height), bh: Math.round(r.querySelector(".fl-go").getBoundingClientRect().height) })) }));
  await page.evaluate(() => ZONES.openOut()); await wait(page, 1300); let l = await L();
  ok("'Ute nu' starts with the friends; each row: name, place + time, Skål (44 px)", /\bfl\b/.test(l.first) && l.rows.length === 6 && l.rows.every((r) => (r.n === "Kalle" ? /^Hej$/ : /Skål/).test(r.b) && r.bh >= 44 && r.h >= 60 && /\d\d:\d\d/.test(r.s)), l);
  ok("Kalle drives (checked in, no pin): he is in the list, with 'Hej' (the server takes no skål for him)", /Lobbybaren · där sedan/.test((l.rows.find((r) => r.n === "Kalle") || {}).s || ""), l.rows);
  ok("no number of beers in the rows", l.rows.every((r) => !/öl|drink/i.test(r.s)), l.rows.map((r) => r.s));
  await page.evaluate(() => [...document.querySelectorAll(".fl-row")].find((r) => /Lisa/.test(r.textContent)).querySelector(".fl-go").click()); let now = await L(); await wait(page, 700); l = await L();
  ok("Skål in the row: one tap, 'Skålat' at once, my small face beside Lisa's", now.rows.find((r) => r.n === "Lisa").b === "Skålat" && l.rows.find((r) => r.n === "Lisa").me && skals(S).length === 1, { now: now.rows, l: l.rows });
  await shot(page, "list-one");
  S.skal = (id) => (id === "104" ? { ms: 200, code: "boom" } : { ms: 50 });
  await page.evaluate(() => document.querySelector(".fl-all").click()); await wait(page, 1800); l = await L();
  ok("'Skåla med alla' = one call for each of the four who are left", skals(S).length === 5 && new Set(skals(S).map((x) => x[1])).size === 5, skals(S));
  ok("one call failed: only Robban's row comes back, with a text", l.rows.filter((r) => r.b === "Skålat").length === 4 && /Skål$/.test(l.rows.find((r) => r.n === "Robban").b) && /Försök igen/.test(l.rows.find((r) => r.n === "Robban").s), l.rows);
  await shot(page, "list-fail"); S.skal = null; await page.evaluate(() => { const a = document.querySelector(".fl-all"); if (a && !a.hidden && !a.disabled) a.click(); else [...document.querySelectorAll(".fl-row")].find((r) => /Robban/.test(r.textContent)).querySelector(".fl-go").click(); }); await wait(page, 900);
  const n = skals(S).length; await page.evaluate(() => { const a = document.querySelector(".fl-all"); if (a) a.click(); }); await wait(page, 500); l = await L();
  ok("all done: 'Skålat med 5' (never 'alla': Kalle got no skål), and a tap more sends nothing", n === 6 && skals(S).length === 6 && /Skålat med 5/.test(l.all), { n, s: skals(S).length, l });
  await shot(page, "list-all");
  await page.evaluate(() => [...document.querySelectorAll(".fl-row")].find((r) => /Ida/.test(r.textContent)).querySelector(".fl-main").click()); await wait(page, 1200); const c = await card(page);
  ok("a tap on the row = the friend card, with a way back to the list", c.name === "Ida" && c.kind === "out" && c.map && await page.evaluate(() => !document.getElementById("pn-back").hidden), c);
  await page.evaluate(() => document.getElementById("pn-back").click()); await wait(page, 1000); l = await L(); ok("back: the list again", /Ute nu/.test(l.title) && l.rows.length === 6, l);
  ok("no page error", !errs.length, errs); await ctx.close();
  const e = await open(b, { beers: scene().filter((x) => !x.friend_name), cis: [] }); await e.page.evaluate(() => ZONES.openOut()); await wait(e.page, 1300);
  const em = await e.page.evaluate(() => ({ t: document.getElementById("sheet-body").textContent, b: !!document.querySelector(".fl-ask") })); ok("nobody is out: one line and one way forward", /Ingen av dina vänner är ute just nu/.test(em.t) && em.b, em); await shot(e.page, "list-empty"); await close(e.page);
  await e.ctx.setOffline(true); await wait(e.page, 300); await e.page.evaluate(() => ZONES.openOut()); await wait(e.page, 1000);
  const of = await e.page.evaluate(() => (document.querySelector("#sheet-body .fl") || {}).textContent || ""); ok("no network: 'Vi vet inte vilka som är ute', never 'nobody is out'", /Vi vet inte vilka som är ute/.test(of) && !/Ingen av dina/.test(of), of); await e.ctx.close();
};

/* ---------- D: a push opens the friend ---------- */
const quick = (o) => `caches.open("olnu-pending").then((c) => c.put("./__quick", new Response(JSON.stringify(Object.assign(${JSON.stringify(o)}, { at: Date.now() })))));`;
const said = async (page) => { await page.waitForFunction(() => { const b = document.querySelector(".fc-come"); return b && !b.classList.contains("wait") && document.querySelector(".fc-line.say"); }, null, { timeout: 8000, polling: 50 }).catch(() => {}); await wait(page, 200); };
const upTo = (page, f, ms, arg) => page.waitForFunction(f, arg, { timeout: ms, polling: 50 }).then(() => true, () => false);
exports.push = async (b) => {
  // the poll needs 6 s: the card of the push stands long before it
  let o = await open(b, { raw: true, hold: 6000, avHold: 9000, q: "?focus=101", init: quick({ id: "101", who: "Lisa", place: "La Parma Pub & Restaurang", since: "18:40" }) }), { ctx, page, errs, S } = o;
  const early = await upTo(page, () => { const e = document.querySelector("#sheet-body .pc-page .fc-skal"); return !!e && e.getClientRects().length > 0 && !(window.PN && PN.s && PN.s.firstLoadDone); }, 20000);
  let c = await card(page); const t = await page.evaluate(() => Math.round(performance.now()));
  ok("a push: the card stands before the first poll (at " + t + " ms), with who, where and when", early && c.kind === "quick" && c.name === "Lisa" && /La Parma/.test(c.line) && !/Restaurang/.test(c.line) && /18:40/.test(c.line) && c.come, c);
  await shot(page, "push-0");
  ok("the address holds no name", !/Lisa/.test(await page.evaluate(() => location.href)));
  await tap(page, ".fc-skal"); await wait(page, 250); const c1 = await card(page);
  ok("a tap on Skål before the poll answers at once", /Skålat|Skickar/.test(c1.skal.txt) && c1.skal.dis, c1);
  await upTo(page, () => PN.s.firstLoadDone, 20000); await wait(page, 1600); c = await card(page);
  ok("after the poll: the true place, 'Skålat', the other friends at the side, the map at the friend", /La Parma/.test(c.line) && /sedan 18:/.test(c.line) && /Skålat/.test(c.skal.txt) && c.n === "1 av 6" && c.map && await page.evaluate(() => !!document.querySelector(".fc-pin")), c);
  const ini = () => page.evaluate(() => [...document.querySelectorAll(".fc-top .fc-ini, .fc-mk .fc-ini")].map((e) => e.getAttribute("data-n")));
  await upTo(page, () => !document.querySelector(".fc-top .fc-ini, .fc-mk .fc-ini"), 12000); const left = await ini();
  ok("the characters come later than the card: every letter becomes the character (the card, the friend at the side, the map)", !left.length && await page.evaluate(() => !!document.querySelector(".fc-mk svg") && !!document.querySelector(".fc-her svg") && !!document.querySelector(".fc-next svg")), left);
  ok("one tap = one skål", skals(S).length === 1 && skals(S)[0][1] === "101", skals(S));
  ok("the record is used once: it is gone", await page.evaluate(() => caches.open("olnu-pending").then((c) => c.match("./__quick")).then((r) => !r)));
  ok("no page error", !errs.length, errs); await ctx.close();
  // the friend went home before I tapped the push
  o = await open(b, { raw: true, hold: 2500, q: "?focus=777", init: quick({ id: "777", who: "Erik", place: "", since: "20:10" }) }); ({ ctx, page } = o);
  await upTo(page, () => window.PN && PN.s && PN.s.firstLoadDone, 20000); await wait(page, 1500); c = await card(page);
  ok("the friend is not out any more: the card says so, no Skål; no 'link expired' pop-up", c.open && /Erik är inte ute längre/.test(c.line) && /Skriv till Erik/.test((c.skal || {}).txt || "") && !c.toasts.some((x) => /länk/i.test(x)), c); await ctx.close();
  // an old record (11 min) is not used; the card comes after the poll as before
  o = await open(b, { raw: true, hold: 2500, q: "?focus=101", init: quick({ id: "101", who: "Lisa", place: "X" }).replace("Date.now()", "Date.now() - 11 * 60e3") }); ({ ctx, page } = o);
  const old = await upTo(page, () => !!document.querySelector("#sheet-body .pc-page") && !(window.PN && PN.s && PN.s.firstLoadDone), 6000); await upTo(page, () => window.PN && PN.s && PN.s.firstLoadDone, 20000); await wait(page, 1200); c = await card(page);
  ok("a record older than 10 min is not used: the card comes with the true place after the poll", !old && c.name === "Lisa" && /La Parma/.test(c.line), { old, c }); await ctx.close();
  // "Jag kommer": only true words
  o = await open(b, { come: { sent: 0, failed: 0, reason: "no_subs" } }); ({ ctx, page, S } = o); await openFriend(page, 101); await tap(page, ".fc-come"); await said(page); c = await card(page);
  ok("'Jag kommer', no phone got it: never 'vet att du kommer'; 'Skriv' is the way", !/vet att du kommer/.test(c.line) && /Lisa får inga notiser just nu\. Skriv i stället\./.test(c.line) && c.bad && !c.come.dis && await page.evaluate(() => !!document.querySelector(".fc-write.fc-hint")), c); await shot(page, "come-none");
  S.come = { sent: 1, failed: 0 }; await tap(page, ".fc-come"); await said(page); c = await card(page); ok("'Jag kommer', one phone got it: 'Lisa vet att du kommer', the button rests", /Lisa vet att du kommer/.test(c.line) && /På väg/.test(c.come.txt) && c.come.dis, c); await shot(page, "come-sent");
  await close(page); await openFriend(page, 101); c = await card(page); ok("open the card again: still 'På väg'", /På väg/.test(c.come.txt) && c.come.dis, c);
  await close(page); await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent("message", { data: { type: "olnu-open", url: location.origin + "/?ute=1" } }))); await wait(page, 1500);
  ok("a push about two or more friends opens the list 'Ute nu'", await page.evaluate(() => /Ute nu/.test(document.getElementById("sheet-title").textContent) && document.querySelectorAll("#sheet-body .fl-row").length === 6)); await ctx.close();
  // somebody says skål to me: the name shows as soon as the server sends it (today: only the number)
  o = await open(b); ({ ctx, page, S } = o); const me = S.beers.find((x) => x.is_mine); me.skal_count = 1; await page.evaluate(() => PN.refresh(true)); await upTo(page, () => PN.s.beers.some((x) => x.is_mine && x.skal_count === 1), 9000); await wait(page, 1500);
  me.skal_count = 2; me.skal_by = [{ n: "Oskar", id: 102 }]; await page.evaluate(() => PN.refresh(true)); await upTo(page, () => /Oskar skålar med dig/.test(document.getElementById("toasts").textContent), 9000); await wait(page, 600);
  const tt = await page.evaluate(() => [...document.querySelectorAll("#toasts .toast")].map((x) => x.textContent).join("|")); ok("the server sends a name: 'Oskar skålar med dig' + 'Skåla tillbaka'", /Oskar skålar med dig/.test(tt) && /Skåla tillbaka/.test(tt), tt);
  const tf = await page.evaluate(() => { const e = document.querySelector("#toasts .t-face .fc-face"), r = e && e.getBoundingClientRect(), i = document.querySelector("#toasts .t-face .pn-toast-i"); return r ? { w: Math.round(r.width), h: Math.round(r.height), icon: !!(i && i.getClientRects().length) } : null; }); ok("his face stands in the toast, round (40 px), in place of the info sign", tf && tf.w === 40 && tf.h === 40 && !tf.icon, tf); await shot(page, "skal-back", true);
  await page.evaluate(() => { const q = [...document.querySelectorAll("#toasts .toast button")].find((x) => /tillbaka/.test(x.textContent)); if (q) q.click(); }); await wait(page, 1300); c = await card(page);
  ok("one tap on it: Oskar's card, 'Skålat', one call", c.name === "Oskar" && /Skålat/.test(c.skal.txt) && skals(S).length === 1, { c, s: skals(S) }); await ctx.close();
};

/* ---------- pictures: the same steps on the old code (CARD_TAG=before) and on the new code (CARD_TAG=after) ---------- */
const pinPt = (page, id) => page.evaluate((id) => { const m = PN.s.markerById && PN.s.markerById[id], e = m && m.getElement && m.getElement(), r = e && (e.firstElementChild || e).getBoundingClientRect(); return r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; }, id);
const view = async (page, ll, z) => { await page.evaluate(([ll, z]) => __map.setView(ll, z, { animate: false }), [ll, z]); await wait(page, 1500); };
const noNet = async (ctx, page) => { await page.route(/.*/, (r) => r.abort("internetdisconnected").catch(() => {})); await ctx.setOffline(true); await wait(page, 300); };
exports.shots = async (b) => {
  const START = [PARMA[0] - 0.0012, PARMA[1]];
  let { ctx, page } = await open(b); await shot(page, "00-map");
  const f = await facePt(page, LP, 1); if (f) { await page.mouse.click(f.x, f.y); await wait(page, 2000); } await shot(page, "01-tap-face"); await close(page);
  await view(page, START, 16); await openFriend(page, 101); await wait(page, 1800); await shot(page, "02-friend-at-bar"); await close(page);
  for (const [n, id, ll, z] of [["03-free-friend", 104, [60.1530, 15.1915], 16], ["04-only-town", 105, [60.1446, 15.1830], 16]]) {   // a tap on the friend's own pin
    await view(page, ll, z); const p = await pinPt(page, id); if (p) await page.mouse.click(p.x, p.y); await wait(page, 2200); await shot(page, n); await close(page);
  }
  await view(page, START, 16); await page.evaluate(() => PROFCARD.open({ fid: 19, name: "Nisse", live: false })); await wait(page, 2000); await shot(page, "05-at-home"); await close(page);
  await page.evaluate(() => ZONES.openOut()); await wait(page, 1800); await shot(page, "08-ute-nu");
  await page.evaluate(() => { const a = document.querySelector(".fl-all"); if (a) a.click(); }); await wait(page, 1500); await shot(page, "10-all"); await ctx.close();
  let o = await open(b); await noNet(o.ctx, o.page); await openFriend(o.page, 101); await wait(o.page, 2600); await shot(o.page, "06-no-network");
  await tap(o.page, ".fc-skal"); await wait(o.page, 900); await shot(o.page, "06-no-network-tap", true); await o.ctx.close();
  // a push on a slow net: the first answer of the server needs 9 s; the picture is taken 4 s after the tap on the push
  o = await open(b, { raw: true, hold: 9000, q: "?focus=101", init: quick({ id: "101", who: "Lisa", place: "La Parma Pub & Restaurang", since: "18:40" }) }); await wait(o.page, 4000); await shot(o.page, "07-push-4s");
  await upTo(o.page, () => window.PN && PN.s && PN.s.firstLoadDone, 20000); await wait(o.page, 2500); await shot(o.page, "07-push-later", true); await o.ctx.close();
  // "Jag kommer" in a push, and no phone of Lisa gets notifications: what does the app say?
  o = await open(b, { raw: true, come: { sent: 0, failed: 0, reason: "no_subs" }, q: "?focus=101&act=coming", init: quick({ id: "101", who: "Lisa", place: "La Parma", since: "18:40" }) });
  await upTo(o.page, () => window.PN && PN.s && PN.s.firstLoadDone, 20000); await wait(o.page, 2600); await shot(o.page, "09-coming", true); await o.ctx.close();
};
/* The skål with a free friend, as a film strip. The answer of the server is held back until the last frame (a slow net: 1.5 s).
   The animations stop for each picture (Animation.setPlaybackRate 0), so a frame is exact also on a slow machine. */
const FRAMES = [160, 300, 450, 530];
exports.film = async (b) => {
  let go; const gate = new Promise((r) => { go = r; });
  const { ctx, page } = await open(b, { skal: { gate } }); await view(page, [60.1530, 15.1915], 16);
  const p = await pinPt(page, 104); if (p) await page.mouse.click(p.x, p.y); await wait(page, 2400);
  const cdp = await ctx.newCDPSession(page), rate = (r) => cdp.send("Animation.setPlaybackRate", { playbackRate: r }); await cdp.send("Animation.enable");
  await shot(page, "film-0"); await rate(0.1);
  const sel = await page.evaluate(() => (document.querySelector(".fc-skal") ? ".fc-skal" : ".leaflet-popup .skal-btn")); let at = 0, t0 = Date.now(); await tap(page, sel);
  for (const f of FRAMES) { const due = (f - at) / 0.1 - (Date.now() - t0); if (due > 0) await wait(page, due); await rate(0); await shot(page, "film-" + f, true); at = f; t0 = Date.now(); await rate(0.1); }
  await rate(1); go(); await wait(page, 1500); await shot(page, "film-1600", true); await ctx.close();
};
// the next friend: a tap on the small face, and the map goes along
exports.next = async (b) => {
  const { ctx, page } = await open(b); await openFriend(page, 102); await wait(page, 1600); await shot(page, "11-next-1");
  for (const i of [2, 3, 4]) { await tap(page, ".fc-next"); await wait(page, 1700); await shot(page, "11-next-" + i); } await ctx.close();
};
exports.more = async (b) => {
  const { ctx, page, errs, S } = await open(b);
  await page.route(/rest\/v1\/rpc\/friend_list/, (r) => T.J(r, { v: 1, groups: [], people: [{ key: "ik-kalle", friend_id: 21, name: "Kalle", out: true, friend: true, groups: [] }] }));
  await page.route(/rest\/v1\/rpc\/claim_medevac/, (r) => { S.calls.push(["claim", JSON.parse(r.request().postData() || "{}").p_beer_id]); T.J(r, { ok: true, id: 9 }); });
  await page.route(/rest\/v1\/rpc\/medevac_checks/, (r) => T.J(r, S.calls.some((c) => c[0] === "claim") ? [{ id: 9, beer_id: 104, checker_name: "Anton", checker_is_me: true }] : []));
  await page.evaluate(() => { const fr = [{ name: "Kalle", ci: PN.s.checkins.find((x) => x.name === "Kalle") }]; PN.mapFaces(fr, 0, { name: "Lobbybaren" }); }); await wait(page, 1500); let c = await card(page);
  ok("a friend who only checked in (he drives): place + time, a hello with no glass, 'Jag kommer' and 'Skriv' (card-f)", c.kind === "ci" && /Lobbybaren/.test(c.line) && /där sedan/.test(c.line) && /^Säg hej till Kalle$/.test((c.skal || {}).txt || "") && c.come && c.write && c.map, c); await shot(page, "07-checkin"); await close(page);
  S.beers.find((x) => x.id === 104).beer_count = 11; await page.evaluate(() => PN.refresh(true)); await wait(page, 1500); await openFriend(page, 104); await wait(page, 800); c = await card(page);
  const care = () => page.evaluate(() => { const e = document.querySelector(".fc-care"); return e ? { t: e.textContent, d: e.disabled } : null; });
  const cut = []; for (const w of [360, 390]) { await page.setViewportSize({ width: w, height: 844 }); await wait(page, 400); cut.push(...await page.evaluate((w) => [...document.querySelectorAll(".fc-b-t")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => w + ": " + e.textContent), w)); }
  ok("no word is cut on a button at 360 and 390 px", !cut.length, cut);
  ok("10+ drinks: no Skål; 'Hör av dig till Robban' + 'Jag kollar läget' (the group sees it)", /Hör av dig till Robban/.test(c.skal.txt) && /Jag kollar läget/.test(((await care()) || {}).t || ""), { c, care: await care() }); await shot(page, "08-care");
  await tap(page, ".fc-care"); let say = ""; for (let i = 0; i < 40 && !/Gruppen vet att du kollar/.test(say); i++) { await wait(page, 300); say = await page.evaluate(() => document.getElementById("sheet-body").textContent); }
  // lane home (1 Jan 2027): the care page (js/care.js) comes in place of the card after the tap, for the moment when I stand there. Before: the button said "Du kollar läget"
  ok("one tap: claim_medevac for this friend, then the care page: 'Gruppen vet att du kollar till Robban' and 'Går Robban att väcka'", S.calls.filter((x) => x[0] === "claim").length === 1 && S.calls.some((x) => x[0] === "claim" && x[1] === 104) && /Gruppen vet att du kollar till Robban/.test(say) && /Går Robban att väcka/.test(say), { s: S.calls.filter((x) => x[0] === "claim"), say: say.slice(0, 200) });
  ok("no page error", !errs.length, errs); await ctx.close();
  const e = await open(b, { lang: "en" }); await openFriend(e.page, 101); const q = await card(e.page);   // the English words
  ok("English: 'Cheers to Lisa', 'I'm coming', 'Message', 'since'", q.skal && /^Cheers to Lisa$/.test(q.skal.txt) && /^I'm coming$/.test(q.come.txt) && /^Message$/.test(q.write.txt) && /since \d/.test(q.line) && /1 of 6/.test(q.n), q); await e.ctx.close();
};
