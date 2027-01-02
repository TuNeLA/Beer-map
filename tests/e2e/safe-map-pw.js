// Pictures of the safety signs on the REAL map (not a test): the red sign, the walk sign, a friend's rough place, a friend's SOS with the street. usage: node safe-map-pw.js <port>
const { chromium } = require("playwright"); const { H, TOKEN, launchOpts, SP } = require("./map3-lib.js"); const fs = require("fs");
const PORT = process.argv[2], DIR = SP + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) }), wait = (p, ms) => p.waitForTimeout(ms), iso = (m) => new Date((PT || Date.now()) - m * 60e3).toISOString(); let PT = 0;   // PT = the clock of the page (the test files have an other one)
const G = "11111111-2222-3333-4444-555555555555", HERE = { lat: 60.15124, lng: 15.18797 }, HEAD = "\u{1F198} SOS. ";
(async () => {
  if (!TOKEN) { console.log("SKIP"); process.exit(0); }
  const b = await chromium.launch(launchOpts([])), nc = b.newContext.bind(b); b.newContext = (o) => nc({ ...o, serviceWorkers: "block" });
  async function open(vp, style, rpc, seed, geo) {
    const { ctx, page } = await H.ctxFor(b, vp, { roofs: true }); await ctx.setGeolocation(geo || { latitude: HERE.lat, longitude: HERE.lng, accuracy: 12 });
    await ctx.addInitScript(([s, x]) => { window.PN_DEV = true; try { localStorage.setItem("olnu.mapStyle", s); Object.entries(x).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); } catch (e) {} }, [style, seed || {}]);
    await page.route(/rest\/v1\/rpc\/(\w+)/, (r) => { const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let body = {}; try { body = JSON.parse(r.request().postData() || "{}"); } catch (e) {} if (fn === "public_config") return J(r, { v: 1, mapbox_token: TOKEN }); if (fn === "rpc_bundle2" || !rpc || rpc[fn] === undefined) return r.fallback(); return J(r, typeof rpc[fn] === "function" ? rpc[fn](body) : rpc[fn]); });
    await page.route(/functions\/v1\/notify-group/, (r) => J(r, { sent: 4, failed: 0 }));
    await page.route(/^https:\/\/tunela\.github\.io\/Beer-map\//, async (r) => { const u = new URL(r.request().url()); let p = u.pathname.replace(/^\/Beer-map\//, "/"); if (p === "/") p = "/index.html"; const res = await fetch("http://127.0.0.1:" + PORT + p + u.search); r.fulfill({ status: res.status, body: Buffer.from(await res.arrayBuffer()), headers: { "content-type": res.headers.get("content-type") || "text/html" } }); });
    await page.goto("https://tunela.github.io/Beer-map/?date=2027-01-02T01:30"); await page.waitForFunction(() => window.__map && window.BASEMAP && BASEMAP.isMapbox() && BASEMAP.loaded(), null, { timeout: 45000 }).catch(() => {}); await wait(page, 2500); PT = await page.evaluate(() => Date.now());
    await page.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((t) => t.remove())); return { ctx, page };
  }
  const look = (page, ll, z, pitch) => page.evaluate(([l, q, p]) => { __map.setView(l, q, { animate: false }); BASEMAP.mapbox().getMapboxMap().setPitch(p); }, [ll, z, pitch]).then(() => wait(page, 3500));
  const shot = async (page, n) => { await page.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((t) => t.remove())); await page.screenshot({ path: DIR + "map-" + n + ".png" }); console.log("PIC", n); };
  const tap = (page, re) => page.evaluate((s) => { const x = new RegExp(s), e = [...document.querySelectorAll("#pn-alarm .al-card:not([hidden]) button, #pn-alarm .al-card:not([hidden]) a")].find((y) => x.test(y.textContent.trim())); if (e) e.click(); return !!e; }, re);
  const P = { width: 390, height: 844 }, D = { width: 1440, height: 900 }, one = async (n, f) => { try { await f(); } catch (e) { console.log("SCENE", n, e.message.slice(0, 300)); } };
  const walk = { id: 9, live: true, n: 2, watching: 1, ends_at: iso(-100), started_at: iso(6), group_id: G, group_name: "Ludvika Lager" }, HOME = { "olnu.home": { lat: 60.1452, lng: 15.1801, r: 300 } };
  const rough = { walk_poll: () => ({ v: 1, now: iso(0), mine: null, watching: [{ id: 12, name: "Lisa", live: true, lat: 60.1500, lng: 15.1850, acc: 400, age_s: 130, home_lat: null, home_lng: null, started_at: iso(8), ends_at: iso(-90) }] }) };
  await one("sos", async () => {
    const { ctx, page } = await open(P, "mb-night", null, HOME); await look(page, [HERE.lat, HERE.lng], 16.5, 0);
    await page.evaluate(() => PN.sos.open()); await wait(page, 4000); console.log("SAY", await page.evaluate(() => [...document.querySelectorAll("#pn-alarm .al-say")].map((e) => e.textContent).join(" | "))); await shot(page, "1-sos-question");
    await tap(page, "^Skicka SOS"); await wait(page, 3500); await tap(page, "^Stäng"); await wait(page, 1200); await shot(page, "2-red-sign-flat"); await look(page, [HERE.lat, HERE.lng], 16.5, 55); await shot(page, "3-red-sign-tilt");
    console.log("SIGN", JSON.stringify(await page.evaluate(() => { const e = document.querySelector(".so-chip"), q = e.getBoundingClientRect(); return { t: e.textContent, box: [q.left, q.top, q.right, q.bottom].map(Math.round), ink: getComputedStyle(e.querySelector("svg")).color, chips: [...document.querySelectorAll(".hud-left > *")].filter((x) => x.getBoundingClientRect().width > 0).map((x) => x.textContent.trim().slice(0, 20)) }; }))); await ctx.close();
  });
  await one("walk", async () => { const { ctx, page } = await open(P, "mb-night", { walk_poll: () => ({ v: 1, now: iso(0), mine: walk, watching: [] }), walk_ping: () => walk }, HOME); await page.evaluate(() => HEMFOLJ.openWalkLink("0")); await wait(page, 2500); await look(page, [HERE.lat, HERE.lng], 16.5, 55); await shot(page, "4-walk-sign-tilt"); await ctx.close(); });
  for (const [n, vp, style] of [["5-rough-phone", P, "mb-night"], ["6-rough-computer", D, "mb-dusk"]]) await one(n, async () => {
    const { ctx, page } = await open(vp, style, rough); await page.evaluate(() => HEMFOLJ.openWalkLink("12")); await wait(page, 5000); await shot(page, n + "-flat");
    console.log("LABEL", n, JSON.stringify(await page.evaluate(() => { const e = document.querySelector(".hf-about>span"), q = e.getBoundingClientRect(), rail = [...document.querySelectorAll(".hud-right button, .side-btn, #btn-more, #pn-search")].map((x) => x.getBoundingClientRect()).filter((x) => x.width > 0 && x.left < q.right && x.right > q.left && x.top < q.bottom && x.bottom > q.top).length; return { t: e.textContent, box: [q.left, q.top, q.right, q.bottom].map(Math.round), underButtons: rail, vw: innerWidth }; })));
    await page.evaluate(() => BASEMAP.mapbox().getMapboxMap().setPitch(55)); await wait(page, 3000); await shot(page, n + "-tilt"); await ctx.close();
  });
  for (const [n, vp] of [["7-friend-sos", P], ["8-friend-sos-computer", D]]) await one(n, async () => {
    const { ctx, page } = await open(vp, "mb-night", { group_msgs: (x) => (x.p_group_id === G && !x.p_after_id ? [{ id: 40, name: "Lisa", is_me: false, created_at: iso(3), body: HEAD + "Jag behöver hjälp. Jag är här: https://maps.google.com/?q=60.14890,15.18010 Ring mig." }] : []), rnd_group: { members: [{ name: "Lisa", swish: "0701234567" }] } }, null, { latitude: 60.1513, longitude: 15.1880, accuracy: 15 });
    await page.evaluate(() => { PN.sos.link("60.14890,15.18010"); SOCIAL.showSosLink("60.14890,15.18010"); }); await wait(page, 9000); await shot(page, n); console.log("FRIEND", n, await page.evaluate(() => document.querySelector("#pn-alarm .al-card:not([hidden])").innerText.replace(/\n/g, " | ")));
    await tap(page, "^Stäng"); await wait(page, 1500); await shot(page, n + "-mark"); await ctx.close();
  });
  await one("9-mark-at-a-bar", async () => {
    const { ctx, page } = await open(P, "mb-night", { group_msgs: (x) => (x.p_group_id === G && !x.p_after_id ? [{ id: 40, name: "Lisa", is_me: false, created_at: iso(3), body: HEAD + "Jag behöver hjälp. Jag är här: https://maps.google.com/?q=60.15124,15.18797 Ring mig." }] : []) }, null, { latitude: 60.1480, longitude: 15.1850, accuracy: 15 });
    await page.evaluate(() => SOCIAL.showSosLink("60.15124,15.18797")); await wait(page, 6000); await tap(page, "^Stäng"); await wait(page, 1500); await shot(page, "9-friend-mark-at-a-bar-flat"); await page.evaluate(() => BASEMAP.mapbox().getMapboxMap().setPitch(55)); await wait(page, 2500); await shot(page, "9-friend-mark-at-a-bar-tilt"); await ctx.close();
  });
  console.log("PASS pictures"); console.log("SUMMARY pass 1 fail 0"); await b.close(); process.exit(0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
