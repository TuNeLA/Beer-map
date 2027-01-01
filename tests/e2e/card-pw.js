// card-pw.js — lane card (1 Jan 2027): the friend card (js/friendcard.js), the skål answer (js/app-crowd.js skalSend, js/skalfx.js),
// the list "Ute nu" (js/friendlist.js) and a push that opens the card. Mocked Supabase; the GL map is the stub Mapbox style
// (or the real one with MAPBOX_TEST_TOKEN).
// usage: node card-pw.js <port> [parts, comma list] [wk]      wk = WebKit at 428x926 (the picture map has no GL there)
//   card   A: every door gives the same card: name once, place, time, Skål / Jag kommer / Skriv under the thumb, no scroll
//   map    B: a tap on the 2nd of 3 faces = that friend; the friend stands in the free map; next = arrow, swipe; one click router
//   skal   C: "Skålat" in the same frame, back with a text when the server says no; store build; reduced motion; no network
//   list   D: "Ute nu": friends first, Skål in the row, "Skåla med alla" = one call for each, a failed one goes back alone
//   push   D: a push opens the card before the first poll; "Jag kommer" says only what is true
//   more   a friend with only a check-in; a friend at 10+ (care: "Jag kollar läget")
//   shots, film, next   pictures (CARD_SHOTS=<dir>, CARD_TAG=before | after), the same steps on the old and on the new code (CARD_DOCS=<old docs/>)
// Old code: card, map, skal, list, push FAIL (no Skål in the profile, a list for 3 faces, the button waits for the server).
const { H, TOKEN, launchOpts } = require("./map3-lib.js");
const pw = require("playwright"), fs = require("fs"), path = require("path");
const PORT = process.argv[2] || 8902, PARTS = (process.argv[3] || "card,map,skal,list,push,more").split(","), WK = process.argv[4] === "wk";
const SHOTS = process.env.CARD_SHOTS || "", TAG = process.env.CARD_TAG || "";
const DOCS = process.env.CARD_DOCS || "";   // pictures of an other version: its docs/ folder (config.js still comes from the port: staging)
let pass = 0, fail = 0;
const ok = (m, c, x) => { console.log((c ? "PASS " : "FAIL ") + (WK ? "[wk] " : "") + m + (c || x === undefined ? "" : " " + JSON.stringify(x).slice(0, 700))); c ? pass++ : fail++; };
const wait = (p, ms) => p.waitForTimeout(ms);
const J = (r, b, st) => r.fulfill({ status: st || 200, contentType: "application/json", body: JSON.stringify(b) });
const STUB = "pk.mapstubmapstubmapstubmapstub.stub";
const STYLE = { version: 8, name: "stub", sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#3d4468" } }] };
const PIT = [60.14997, 15.18679], PARMA = [60.15124, 15.18797], LOBBY = [60.15098, 15.18663], GREK = [60.15205, 15.18059];
const GID = "11111111-2222-3333-4444-555555555555", G = [{ id: GID, name: "Ludvika Lager" }];
const ago = (m) => new Date(Date.now() - m * 60e3).toISOString();
const SPEC = {
  Anton: { v: 3, sk: 2, fs: 2, ey: 0, br: 6, mt: 0, hr: 3, hc: 2, fh: 2, up: 1, uc: 6, bg: 5, ms: 0, nl: 1 },
  Lisa: { v: 3, sk: 1, fs: 1, ey: 7, br: 5, mt: 0, hr: 5, hc: 3, up: 2, uc: 4, bg: 2, ms: 0, nl: 1 },
  Oskar: { v: 3, sk: 3, fs: 2, ey: 0, br: 4, mt: 1, hr: 4, hc: 1, fh: 3, up: 1, uc: 2, bg: 0, ms: 0, nl: 1 },
  Ida: { v: 3, sk: 4, fs: 0, ey: 8, br: 2, mt: 7, hr: 14, hc: 0, gl: 3, up: 2, uc: 1, bg: 7, ms: 0, nl: 1, hi: 6 },
  Robban: { v: 3, sk: 0, fs: 3, ey: 2, br: 6, mt: 4, hr: 1, hc: 4, fh: 5, up: 1, uc: 3, bg: 4, hw: 4, ms: 0, nl: 1 } };
const pin = (id, f, ll, o = {}) => Object.assign({ id, lat: ll[0], lng: ll[1], beer_count: o.n || 2, precise: o.precise !== false, snap: o.precise === false ? "area" : o.bar ? "bar" : undefined, bar_id: o.bar || null, created_at: ago(o.m || 45),
  friend_name: f, is_friend: !!f, skal_count: 0 }, f ? { shared_groups: G } : {});
// La Parma: Lisa (checked in), Oskar, Ida = three faces · Robban stands alone · Maja: only the town is known · Kalle only checked in
function scene() {
  return [Object.assign(pin(100, null, PIT, { bar: "n3472634175", n: 3, m: 120 }), { is_mine: true }), pin(101, "Lisa", PARMA, { bar: "x-la-parma-ludvika", m: 95 }), pin(102, "Oskar", PARMA, { bar: "x-la-parma-ludvika", m: 60 }),
    pin(103, "Ida", PARMA, { bar: "x-la-parma-ludvika", m: 50, n: 1 }), pin(104, "Robban", [60.1540, 15.1925], { m: 30, n: 1 }), pin(105, "Maja", [60.1452, 15.1830], { precise: false, m: 20, n: 1 }),
    pin(201, null, GREK, { bar: "x-grek" }), pin(202, null, [60.1478, 15.1899]), pin(203, null, [60.1478, 15.1901])];
}
const CIS = [{ bar_id: "x-la-parma-ludvika", bar_name: "La Parma", lat: PARMA[0], lng: PARMA[1], name: "Lisa", is_mine: false, is_friend: true, created_at: ago(80) },
  { bar_id: "x-lobbybaren-ludvika", bar_name: "Lobbybaren", lat: LOBBY[0], lng: LOBBY[1], name: "Kalle", is_mine: false, is_friend: true, created_at: ago(35) }];
const prof = (name, o) => Object.assign({ v: 1, known: true, name, key: "ik-" + name.toLowerCase(), fr: "friend", fid: 11, add: null, groups: G, dm: true, find_key: "f11", seed: "0b77aa10", a: SPEC[name] || null, r: 9, md: ["m10", "stammis"] }, o || {});

async function open(b, o = {}) {
  const vp = WK ? { width: 428, height: 926 } : o.vp || { width: 390, height: 844 };
  const ua = WK ? { ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", noSW: true } : { noSW: true };
  const { ctx, page } = await H.ctxFor(b, vp, Object.assign(ua, { reduced: !!o.reduced, lang: o.lang, checkin: false }));
  await ctx.addInitScript(() => { try { localStorage.setItem("olnu.map.ute", "0"); } catch (e) {} });
  if (o.init) await ctx.addInitScript(o.init);
  const S = { beers: o.beers || scene(), cis: o.cis || CIS, calls: [], skal: o.skal || null, hold: o.hold || 0, come: o.come || { sent: 1, failed: 0 }, people: {} };
  await page.route(/rest\/v1\/rpc\/poll_v2\b/, async (r) => { const at = S.hold; if (at) await new Promise((z) => setTimeout(z, at)); J(r, { v: 2, pins: S.beers, checkins: S.cis, bbox: [59, 14, 61, 17], live_total: 19, me: { beer_count: 3, other_count: 0, wait_seconds: 0 }, server_time: new Date().toISOString() }).catch(() => {}); });
  await page.route(/rest\/v1\/rpc\/live_checkins/, (r) => J(r, S.cis));
  await page.route(/rest\/v1\/rpc\/(skal|skal_v2)$/, async (r) => {
    const q = JSON.parse(r.request().postData() || "{}"), id = String(q.p_pin || q.p_beer_id); S.calls.push(["skal", id]);
    const a = typeof S.skal === "function" ? S.skal(id) : S.skal; if (a && a.ms) await new Promise((z) => setTimeout(z, a.ms)); if (a && a.gate) await a.gate;
    if (a && a.abort) return r.abort().catch(() => {});
    if (a && a.code) return J(r, { code: "P0001", message: a.code }, 400).catch(() => {});
    const p = S.beers.find((x) => String(x.id) === id); if (p) { p.skal_count = (p.skal_count | 0) + 1; p.i_skaled = true; }
    J(r, { skal_count: p ? p.skal_count : 1, already: false }).catch(() => {});
  });
  await page.route(/functions\/v1\/notify-group/, (r) => { const q = JSON.parse(r.request().postData() || "{}"); S.calls.push([q.event, q.beer_id]); J(r, q.event === "coming" ? S.come : { sent: 0, failed: 0 }); });
  await page.route(/rest\/v1\/rpc\/person_profile/, (r) => { const q = JSON.parse(r.request().postData() || "{}"), p = S.beers.find((x) => String(x.id) === String(q.p_pin)), nm = p ? p.friend_name : q.p_key === "ik-nisse" || q.p_fid === 19 ? "Nisse" : q.p_key ? q.p_key.slice(3).replace(/^./, (c) => c.toUpperCase()) : "Lisa"; S.calls.push(["profile", nm]); J(r, prof(nm, S.people[nm])); });
  await page.route(/rest\/v1\/rpc\/my_avatar/, (r) => J(r, { v: 1, spec: SPEC.Anton, seed: "5e3a91c2", facts: { r: 8, m: [] } }));
  await page.route(/rest\/v1\/rpc\/avatars_for/, async (r) => { if (o.avHold) await new Promise((z) => setTimeout(z, o.avHold)); return J(r, { v: 1, people: [{ k: "me", name: "Anton", is_me: true, a: SPEC.Anton, r: 8, md: [] }].concat(["Lisa", "Oskar", "Ida", "Robban", "Maja", "Kalle", "Nisse"].map((n) => ({ k: "ik-" + n.toLowerCase(), name: n, is_me: false, a: SPEC[n] || null, r: 5, md: [] }))) }).catch(() => {}); });
  await page.route(/rest\/v1\/rpc\/ikvall_status/, (r) => J(r, { v: 1, night: ago(-600), mine: "ute", counts: { ute: 3, kanske: 1, hemma: 1 }, people: [{ name: "Lisa", st: "ute", friend: true }, { name: "Nisse", st: "hemma", friend: true }] }));
  await page.route(/rest\/v1\/rpc\/zone_counts/, (r) => J(r, { v: 1, at: new Date().toISOString(), k: 2, total: 19, some: true, kommun: [{ c: "2085", n: 12 }], lan: [{ c: "20", n: 12, top: "2085" }] }));
  await page.route(/rest\/v1\/rpc\/public_config/, (r) => J(r, { v: 1, mapbox_token: WK ? "" : TOKEN || STUB }));
  if (!TOKEN) await page.route(/^https:\/\/(api|events)\.mapbox\.com\//, (r) => /\/styles\/v1\//.test(r.request().url()) ? J(r, STYLE) : r.fulfill({ status: 204, body: "" }));
  await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => {
    const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html";
    if (DOCS && p !== "/config.js") { const f = path.join(DOCS, decodeURIComponent(p)); return (fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: "" })).catch(() => {}); }
    try { const res = await fetch("http://127.0.0.1:" + PORT + p + u.search);
      await r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } });
    } catch (e) { r.abort().catch(() => {}); }
  });
  let navs = 0; page.on("framenavigated", (f) => { if (f === page.mainFrame() && navs++) console.log("  NAV " + f.url().slice(0, 200)); });   // the app must never leave its page
  page.on("request", (r) => { if (r.isNavigationRequest() && r.frame() === page.mainFrame() && navs) console.log("  NAV asked: " + r.url().slice(0, 200)); });
  const errs = []; page.on("pageerror", (e) => { if (!/ResizeObserver/.test(e.message)) errs.push(e.message.slice(0, 200)); });
  page.on("console", (m) => { if (/olnu (sheet|poll|onPoll)/.test(m.text())) console.log("  log:", m.text().slice(0, 240)); });
  await page.goto("https://tunela.github.io/Beer-map/" + (o.q || ""), { waitUntil: "domcontentloaded", timeout: 60000 });
  if (o.raw) return { ctx, page, errs, S };
  if (!WK) await page.waitForFunction(() => window.GLBARS && GLBARS.on() && window.BASEMAP && BASEMAP.isMapbox(), null, { timeout: 45000 }).catch(() => console.log("GL not on"));
  await page.waitForFunction(() => window.PN && PN.s && PN.s.firstLoadDone && PN.s.beers.length >= 6, null, { timeout: 30000 }).catch(() => console.log("data late"));
  await page.addStyleTag({ content: ".pn-beerok,#dl-cap,.dl-empty{display:none !important}" }).catch(() => {});
  await page.waitForFunction(() => window.__pnCalm === true && !document.getElementById("pn-splash") && performance.now() > 5200, null, { timeout: 20000, polling: 100 }).catch(() => console.log("calm late"));
  await page.evaluate(([ll, z]) => { __map.closePopup(); __map.setView(ll, z, { animate: false }); }, [o.ll || [PARMA[0] - 0.0012, PARMA[1]], o.z || 16]);
  await page.waitForFunction(() => window.AVATAR && AVATAR._caches().length > 0 && AVATAR.me(), null, { timeout: 8000 }).catch(() => console.log("avatars late"));
  await wait(page, 1200);
  return { ctx, page, errs, S };
}
const clear = (page) => page.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((t) => t.remove())).catch(() => {});
let made = 0;
const shot = async (page, n, keep) => { if (!SHOTS) return; made++; if (!keep) await clear(page); fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: SHOTS.replace(/\/?$/, "/") + n + (TAG ? "-" + TAG : "") + ".png" }); console.log("shot", n); };
const origin = (page) => page.evaluate(() => { const r = __map.getContainer().getBoundingClientRect(); return { x: r.left, y: r.top }; });
// the face number i beside a bar (GL): a point near its right edge (the face before it lies on top of its left part)
const facePt = async (page, id, i) => { const o = await origin(page), q = await page.evaluate(([id, i]) => { const p = GLBARS._parts && GLBARS._parts(id); return p ? p.parts.filter((x) => x.sel.indexOf('data-fi="' + i + '"') >= 0).map((x) => [i ? x.r - 4 : (x.l + x.r) / 2, (x.t + x.b) / 2, x.r - x.l])[0] : null; }, [id, i]); return q ? { x: o.x + q[0], y: o.y + q[1], w: q[2] } : null; };
// what the card says and where its buttons stand
const card = (page) => page.evaluate(() => {
  const s = document.getElementById("sheet"), pg = s && !s.hidden ? document.querySelector("#sheet-body .pc-page") : null, H = innerHeight;
  const box = (q) => { const e = pg && pg.querySelector(q), r = e && e.getClientRects().length && e.getBoundingClientRect(); return r ? { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom), txt: e.textContent.replace(/\s+/g, " ").trim(), dis: !!e.disabled, in: r.top >= 0 && r.bottom <= H } : null; };
  return { open: !!pg, kind: pg && pg.getAttribute("data-fc"), state: pg && pg.getAttribute("data-pc"), name: pg ? (pg.querySelector(".pc-name") || {}).textContent : "", names: pg ? [...document.querySelectorAll("#sheet *")].filter((e) => !e.children.length && e.textContent.trim() === (pg.querySelector(".pc-name") || {}).textContent && e.getBoundingClientRect().width > 2).length : 0,
    line: pg ? (pg.querySelector(".fc-line") || {}).textContent || "" : "", say: !!(pg && pg.querySelector(".fc-line.say")), bad: !!(pg && pg.querySelector(".fc-line.say.bad")), skal: box(".fc-skal"), come: box(".fc-come"), write: box(".fc-write"), more: box(".fc-more"), full: !!(pg && pg.querySelector(".pc-full") && !pg.querySelector(".pc-full").hidden),
    n: pg && pg.querySelector(".fc-n") ? pg.querySelector(".fc-n").textContent : "", two: !!(pg && pg.querySelector(".fc-duo.two")), sheetH: s ? s.offsetHeight : 0, top: s ? Math.round(s.getBoundingClientRect().top) : 0, map: document.documentElement.classList.contains("fc-map"), toasts: [...document.querySelectorAll("#toasts .toast")].map((t) => t.textContent), pop: !!document.querySelector(".leaflet-popup"), title: document.getElementById("sheet-title").textContent, H };
});
const close = async (page) => { await page.evaluate(() => { try { PN.closeSheet("cancel"); } catch (e) {} try { __map.closePopup(); } catch (e) {} }); await wait(page, 500);
  await page.waitForFunction(() => !history.state || !history.state.olnuNav, null, { timeout: 4000, polling: 50 }).catch(() => {}); await wait(page, 200); };   // the step back of a closed sheet is async (R-64, repaired in r26): open nothing before it has landed
// the sheet has stopped: three looks in a row at the same place, on the screen (a slow machine needs longer than any fixed time)
const still = (page) => page.waitForFunction(() => { const s = document.getElementById("sheet"), p = document.querySelector("#sheet-body .pc-page"); if (!s || s.hidden || !p) return false;
  const q = s.getBoundingClientRect(), r = p.getBoundingClientRect(), k = [q.top, q.height, r.left, r.top].map(Math.round).join(); window.__stN = window.__stK === k ? (window.__stN | 0) + 1 : 0; window.__stK = k; return window.__stN >= 3 && q.top < innerHeight - 50; }, null, { timeout: 6000, polling: 80 }).catch(() => {});
const openFriend = async (page, id) => { await page.evaluate((id) => { const b = PN.s.beers.find((x) => String(x.id) === String(id)); return window.PN.friendCard ? PN.friendCard.open(b) : PROFCARD.open({ pin: String(id), name: b.friend_name, is_me: false, live: true, n: b.beer_count }); }, id); await wait(page, 300); await still(page); await wait(page, 250); };
const skals = (S) => S.calls.filter((c) => c[0] === "skal");

module.exports = { open, shot, card, close, still, openFriend, facePt, skals, wait, ok, scene, CIS, pin, PARMA, PIT, prof, SPEC, ago, J, WK, SHOTS, TAG, PORT, sum: () => ({ pass, fail }) };
if (require.main === module) (async () => {
  const b = await (WK ? pw.webkit : pw.chromium).launch(WK ? {} : launchOpts());
  const P = require("./card-parts.js");
  for (const n of PARTS) { if (!P[n]) { console.log("no part " + n); continue; } try { await P[n](b); } catch (e) { ok(n + " ran", false, String(e && e.stack).slice(0, 500)); } }
  await b.close(); if (made) ok(made + " pictures in " + SHOTS, fs.readdirSync(SHOTS).length > 0);
  console.log("\ncard-pw: " + pass + " pass, " + fail + " fail");
  process.exit(fail ? 1 : 0);
})();
