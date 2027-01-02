// Lane home (1 Jan 2027, safety): one "Jag är hemma", an SOS that always goes out, the alarm box over everything, no wrong "Lisa är hemma",
// "Går hen att väcka?" first. Usage: node tests/e2e/home-pw.js <port> [parts, for example BC] [wk = WebKit, the iPhone engine]. One browser start. All server calls are mocked.
// It is Saturday 01:32 in Ludvika (late): the clock is fixed below, the same way as tests/e2e/fixed-clock.js does it.
const T = "2026-11-21T00:32:00Z";
if (process.env.PN_TEST_NOW !== T) {
  const r = require("child_process").spawnSync(process.execPath, process.argv.slice(1), { env: Object.assign({}, process.env, { PN_TEST_NOW: T }), stdio: "inherit" }); process.exit(r.status == null ? 1 : r.status);
}
const H = require("./ds-helpers.js"), { chromium, webkit } = require("playwright"), ARGS = process.argv.slice(3), WK = ARGS.includes("wk"), PORT = process.argv[2] || "8765", BASE = "http://127.0.0.1:" + PORT + "/", wait = H.wait;
const G = H.GID, iso = (min) => new Date(Date.now() - min * 60e3).toISOString(), HEAD = "\u{1F198} SOS. ";
let fails = 0, calls = [], RPC = {}, PUSH = null, DEAD = false;   // DEAD = no call gets an answer (setOffline alone does not stop a mocked call in Chromium)
const net = async (ctx, on) => { DEAD = !on; await ctx.setOffline(!on); };
const ok = (n, c, x) => { if (!c) fails++; console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : " " + JSON.stringify(x === undefined ? "" : x).slice(0, 700))); };
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
const n = (fn, f) => calls.filter((c) => c.fn === fn && (!f || f(c.body))).length, last = (fn, f) => calls.filter((c) => c.fn === fn && (!f || f(c.body))).pop();

async function open(b, o = {}) {
  calls = []; DEAD = false; RPC = o.rpc || {}; PUSH = o.push || (() => ({ sent: 4, failed: 0 }));
  const { ctx, page } = await H.ctxFor(b, o.vp || { width: 390, height: 844 }, WK ? { ...o, ua: "ios" } : o);
  if (o.geo) await ctx.setGeolocation(o.geo);
  await ctx.addInitScript((x) => {
    try { if (x.home) localStorage.setItem("olnu.home", JSON.stringify(x.home)); localStorage.setItem("olnu.walkDev", '{"id":9}'); } catch (e) {}   // walk 9 was started on this phone (js/hemfolj.js)
    if (x.noGeo) { const no = (a, e) => { setTimeout(() => e && e({ code: 2, message: "x" }), 30); return 1; }; navigator.geolocation.getCurrentPosition = no; navigator.geolocation.watchPosition = no; }
    if (x.fake) { const keep = []; window.__fix = (lat, lng, acc) => keep.slice().forEach((f) => f({ coords: { latitude: lat, longitude: lng, accuracy: acc }, timestamp: Date.now() })); navigator.geolocation.watchPosition = (a) => { keep.push(a); return keep.length; }; }
    // an old phone (iOS 16, Chrome 113): no popovers, and a CSS rule with an unknown selector in its list is thrown away as a whole
    if (x.oldPhone) { delete HTMLElement.prototype.showPopover; delete HTMLElement.prototype.hidePopover; delete HTMLElement.prototype.popover;
      window.addEventListener("load", () => { for (const sh of document.styleSheets) try { for (let i = sh.cssRules.length - 1; i >= 0; i--) if (/:popover-open/.test(sh.cssRules[i].selectorText || "")) sh.deleteRule(i); } catch (e) {} }); }
    if (x.store) { window.OLNU_STORE = true; try { localStorage.setItem("olnu.store", "1"); } catch (e) {} }
  }, { home: o.home || null, noGeo: !!o.noGeo, fake: !!o.fake, store: !!o.store, oldPhone: !!o.oldPhone });
  await page.route(/rest\/v1\/rpc\/(\w+)/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let body = {}; try { body = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    if (DEAD || (o.noStats && /^(my_stats|poll_v2)$/.test(fn))) return r.abort("internetdisconnected");
    if (fn === "rpc_bundle2") return r.fallback();
    calls.push({ fn, body }); const f = RPC[fn]; return f === undefined ? r.fallback() : J(r, typeof f === "function" ? f(body) : f);
  });
  await page.route(/functions\/v1\/notify-group/, (r) => { if (DEAD) return r.abort("internetdisconnected"); let body = {}; try { body = JSON.parse(r.request().postData() || "{}"); } catch (e) {} calls.push({ fn: "push", body }); return J(r, PUSH(body)); });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  if (o.url) { await page.goto(BASE + o.url); await wait(page, 4200); } else await H.boot(page);
  return { ctx, page, errs };
}
const card = (page) => page.evaluate(() => {
  const c = document.querySelector("#pn-alarm .al-card:not([hidden])"); if (!c) return null; const r = c.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, Math.max(r.top + 30, 30));
  return { t: c.textContent.replace(/\s+/g, " "), top: !!hit && c.contains(hit), in: r.top >= 0 && r.bottom <= innerHeight + 1, b: [...c.querySelectorAll("button, a")].map((e) => ({ t: e.textContent.trim(), h: e.offsetHeight, href: e.getAttribute("href") || "" })) };
});
const tap = (page, re) => page.evaluate((s) => { const x = new RegExp(s), e = [...document.querySelectorAll("#pn-alarm .al-card:not([hidden]) button, #pn-alarm .al-card:not([hidden]) a, .hm1-card button")].find((b) => x.test(b.textContent.trim())); if (e) e.click(); return !!e; }, re);
// wait for the thing, never for a time (a GitHub machine is slow)
const until = async (page, f, ms) => { const end = Date.now() + (ms || 9000); let v = await f(); while (!v && Date.now() < end) { await wait(page, 200); v = await f(); } return v; };
const still = (page) => page.evaluate(() => { const c = document.querySelector("#pn-alarm .al-card:not([hidden])"); return c ? Promise.all(c.getAnimations().map((a) => a.finished.catch(() => 0))).then(() => 0) : 0; });   // the card slides in: measure it when it stands still
const cardWith = async (page, re, ms) => { await until(page, async () => { const c = await card(page); return c && re.test(c.t) ? c : null; }, ms); await still(page); return card(page); };
const gone = (page) => until(page, async () => !(await card(page)), 5000);
// the clock of the walk alarm asks the server now (again and again: a call that is on its way swallows the next one)
const tick = (page, re, ms) => until(page, async () => { await page.evaluate(() => window.GW._tick()); await wait(page, 400); const c = await card(page); return c && re.test(c.t) ? c : null; }, ms).then(() => still(page)).then(() => card(page));
const js = (page, s) => page.evaluate((q) => { const e = document.querySelector(q); if (e) e.click(); return !!e; }, s);
const taxi = async (page) => { await page.evaluate(() => document.getElementById("btn-taxi").click()); await wait(page, 900); };
const min44 = (c) => !!c && c.b.length > 0 && c.b.every((x) => x.h >= 44);
const only = ARGS.filter((a) => a !== "wk").join("").split("").filter(Boolean), want = (p) => !only.length || only.includes(p);   // node home-pw.js <port> BC = only these parts
const HERE = { lat: 60.1511, lng: 15.1876 }, AWAY = { lat: 60.1452, lng: 15.1801, r: 300 };

(async () => {
  const b = await (WK ? webkit.launch() : chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined, args: ["--use-gl=swiftshader"] }));
  try {
    /* ---------- A. one "Jag är hemma" ---------- */
    if (want("A")) {   // the phone is at my saved home
      const { ctx, page, errs } = await open(b, { home: { ...HERE, r: 300 }, geo: { latitude: HERE.lat, longitude: HERE.lng, accuracy: 12 }, rpc: { mark_home: { ok: true } } });
      await js(page, "#pn-ikv2"); await wait(page, 1100);
      const d = await page.evaluate(() => { const e = document.querySelector("#sheet-body .hm1-b"); if (!e) return null; const r = e.getBoundingClientRect(); return { t: e.textContent, h: r.height, first: e.parentElement.firstElementChild === e, amber: e.classList.contains("hm1-now"), seen: r.top > 0 && r.bottom < innerHeight }; });
      ok("A Min kväll at 01:32: 'Jag är hemma' is first, amber, 72 px+, in sight", !!d && /Jag är hemma/.test(d.t) && d.first && d.amber && d.h >= 72 && d.seen, d);
      await js(page, "#sheet-body .hm1-b"); await until(page, () => n("push", (x) => x.event === "home") > 0); await wait(page, 700);
      ok("A one tap at home: mark_home, my pin, my check-in and ONE push to the group", n("mark_home") === 1 && n("stop_beer") === 1 && n("check_out") === 1 && n("push", (x) => x.event === "home") === 1, calls.filter((c) => /home|stop|check_out|push/.test(c.fn)));
      const c = await until(page, () => page.evaluate(() => { const t = (document.querySelector(".hm1-card") || {}).textContent || ""; return /Gruppen vet/.test(t) ? t : ""; }), 5000) || await page.evaluate(() => (document.querySelector(".hm1-card") || {}).textContent || "");
      ok("A the card says who knows, with a way back", /Skönt att du är hemma/.test(c) && /Gruppen vet att du är hemma/.test(c) && /Ångra/.test(c), c);
      await tap(page, "^Godnatt"); await wait(page, 500); await js(page, "#pn-ikv2"); await wait(page, 900);
      const s = await page.evaluate(() => ({ t: (document.querySelector("#sheet-body .hm1-done") || {}).textContent || "", b: !!document.querySelector("#sheet-body .hm1-b") }));
      ok("A later the sheet says 'Du är hemma' and 'Ut igen'; no second push", /Du är hemma/.test(s.t) && /Ut igen/.test(s.t) && !s.b && n("push", (x) => x.event === "home") === 1, s);
      await js(page, "#sheet-close"); await wait(page, 400);
      ok("A no page errors", errs.length === 0, errs); await ctx.close();
    }
    if (want("B")) {   // the door: the app started with no network, so my own numbers never came. The SOS row was away then (until 1 Jan 2027)
      const { ctx, page, errs } = await open(b, { noStats: true, geo: { latitude: HERE.lat, longitude: HERE.lng, accuracy: 12 } });
      await taxi(page); const row = await until(page, () => page.evaluate(() => { const a = document.querySelector("#sheet-body .hs-sosrow"), c = document.querySelector("#sheet-body .hs-112"); return a && c ? a.textContent : ""; }), 4000);
      ok("B door: with no answer of the server, Ta dig hem has Ring 112 AND SOS", /^SOS ?Larmar dina grupper$/.test((row || "").trim()), await page.evaluate(() => document.getElementById("sheet-body").innerText.slice(0, 300)));
      await js(page, "#sheet-body .hs-sosrow"); ok("B door: the row opens the SOS card", !!(await cardWith(page, /Skicka SOS/, 5000)), await card(page)); ok("B door: no errors", !errs.length, errs); await ctx.close();
    }
    if (want("B")) {   // the phone is 800 m from home; then the SOS
      const { ctx, page, errs } = await open(b, { home: AWAY, geo: { latitude: HERE.lat, longitude: HERE.lng, accuracy: 12 } });
      await taxi(page);
      const r = await page.evaluate(() => { const box = (s) => { const e = document.querySelector("#sheet-body " + s), q = e && e.getBoundingClientRect(); return q ? [Math.round(q.top), Math.round(q.bottom), Math.round(q.height)] : null; }; const rows = [...document.querySelectorAll("#sheet-body .hs-row")].filter((e) => !e.hidden).map((e) => (e.querySelector(".ds-row-t span") || e).textContent); return { rows, c112: box(".hs-112"), sos: box(".hs-sosrow"), first: document.querySelector("#sheet-body").firstElementChild.className }; });
      ok("A Ta dig hem with a saved home: 112 and SOS first, side by side, 80 px, in sight; 'Ändra hemadress' and 'Fler taxibolag' last", /hs-two/.test(r.first) && r.c112 && r.sos && r.c112[0] === r.sos[0] && r.c112[2] >= 80 && r.sos[1] < 844 / 2 && r.rows.includes("Jag är hemma") && /^Ändra hemadress,Fler taxibolag$/.test(r.rows.slice(-2).join()), r);
      await page.evaluate(() => { document.getElementById("sheet-body").scrollTop = 9999; }); await wait(page, 200); const st = await page.evaluate(() => { const q = document.querySelector("#sheet-body .hs-sosrow").getBoundingClientRect(); return [q.top > 0 && q.bottom < innerHeight, document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2).closest(".hs-sosrow") !== null, !!document.elementFromPoint(q.left + 20, document.getElementById("sheet-body").getBoundingClientRect().top + 5).closest(".hs-two")]; }); ok("A 112 and SOS stay when the sheet is scrolled, and no row shows in the strip above them", st[0] && st[1] && st[2], st);
      await js(page, "#sheet-body .hs-athome");
      let c = await cardWith(page, /Är du hemma nu/);
      ok("A 800 m from home: one question on top of the sheet, it does not say where home is", !!c && /Är du hemma nu\?/.test(c.t) && c.top && min44(c) && !/\d ?(m|km)\b/.test(c.t), c);
      await wait(page, 500); await tap(page, "^Nej, inte än"); await wait(page, 600);
      ok("A 'Nej, inte än': nobody is told", n("mark_home") === 0 && n("push") === 0 && !(await card(page)));
      /* ---------- B. SOS, me ---------- */
      await page.evaluate(() => { const s = document.getElementById("sheet"); if (s.hidden) document.getElementById("btn-taxi").click(); }); await wait(page, 700);
      await js(page, "#sheet-body .hs-sosrow"); c = await cardWith(page, /alla i .+ och /);
      ok("B SOS 1: a question over the sheet: whom it alerts, where I am, 112; nothing is sent yet", !!c && /Skicka SOS\?/.test(c.t) && /Vi larmar alla i Ludvika Lager och /.test(c.t) && /var du är/.test(c.t) && c.b.some((x) => x.href === "tel:112") && min44(c) && c.top && n("push") === 0, c);
      await tap(page, "^Skicka SOS"); c = await cardWith(page, /Skickat till/); await until(page, () => n("post_group_msg") === 2); const p = last("push", (x) => x.event === "sos"), L = calls.filter((x) => x.fn === "post_group_msg").map((x) => x.body.p_body);
      ok("B SOS 2: the alert goes out with my place, and a line stands in both group chats", !!p && Math.abs(p.body.lat - HERE.lat) < 1e-4 && L.length === 2 && L.every((t) => t.startsWith(HEAD) && /Ring mig\./.test(t)), { p, L });
      ok("B SOS 2: the card says how many phones it reached, with 112 and 'Jag är okej nu'", !!c && /Skickat till 4 telefoner/.test(c.t) && c.b.some((x) => x.href === "tel:112") && c.b.some((x) => /Jag är okej nu/.test(x.t)), c);
      RPC.group_msgs = (x) => (x.p_group_id === G ? [{ id: 900, name: "Oskar", is_me: false, created_at: new Date(Date.now() + 5000).toISOString(), body: "Jag går till Anton nu." }] : []);
      let heard = ""; for (let i = 0; i < 24 && !/Jag går till Anton/.test(heard); i++) { await wait(page, 500); heard = ((await card(page)) || { t: "" }).t; }
      ok("B SOS 3: the answer of a friend shows on my card", /Oskar ?Jag går till Anton nu/.test(heard), heard);
      await tap(page, "^Jag är okej nu"); await until(page, () => n("post_group_msg", (x) => /^Jag är okej nu/.test(x.p_body)) === 2); await gone(page); ok("B 'Jag är okej nu' tells the groups and closes", n("post_group_msg", (x) => /^Jag är okej nu/.test(x.p_body)) === 2 && !(await card(page)));
      // the phone says "offline", but the network works (WebKit bug 227113): the SOS goes out
      await page.evaluate(() => { Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false }); window.PN.sos.open(); }); await cardWith(page, /Skicka SOS/); let was = n("push", (x) => x.event === "sos"); await tap(page, "^Skicka SOS"); c = await cardWith(page, /Skickat till/);
      ok("B a wrong offline flag does not stop the SOS", !!c && /Skickat till 4 telefoner/.test(c.t) && n("push", (x) => x.event === "sos") === was + 1 && await page.evaluate(() => navigator.onLine === false), c);
      await page.evaluate(() => { delete navigator.onLine; }); await tap(page, "^Stäng"); await gone(page);
      // "Stäng" takes only the card: a red sign stays on the map, one tap opens the card again (lane safe, 2 Jan 2027)
      await js(page, "#sheet-close"); const sign = () => page.evaluate(() => { const e = document.querySelector(".hud-left .so-chip"), q = e && e.getBoundingClientRect(); return e && q.width > 0 ? { t: e.textContent.trim(), h: Math.round(q.height), top: !!document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2).closest(".so-chip"), bg: getComputedStyle(e).backgroundColor, ink: [getComputedStyle(e).color, getComputedStyle(e.querySelector("svg")).color] } : null; });
      const sg = (await until(page, async () => { const x = await sign(); return x && x.top ? x : null; })) || await sign(); ok("B after 'Stäng': the red sign 'SOS pågår' is on the map, 44 px, white icon and words, nothing lies over it", !!sg && /^SOS pågår/.test(sg.t) && sg.h >= 44 && sg.top && sg.ink[0] === sg.ink[1] && /^rgb\((1[5-9]\d|2\d\d), [0-5]?\d, [0-9]?\d\)$/.test(sg.bg), sg);
      await js(page, ".hud-left .so-chip"); c = await cardWith(page, /Skickat till 4/); ok("B one tap on the sign: my SOS again, no second alarm", !!c && /Jag är okej nu/.test(c.t) && n("push", (x) => x.event === "sos") === was + 1, c);
      await tap(page, "^Jag är okej nu"); await gone(page); ok("B 'Jag är okej nu': the sign is gone", !!(await until(page, async () => !(await sign()))));
      // no network
      await page.evaluate(() => window.PN.sos.open()); await cardWith(page, /Skicka SOS/); await net(ctx, false); await tap(page, "^Skicka SOS"); c = await cardWith(page, /Inget nät/);
      ok("B no network: the truth at once, 112 first, an sms with the place", !!c && /Inget nät/.test(c.t) && /inte skickat/.test(c.t) && c.b[0].href === "tel:112" && c.b.some((x) => /^sms:/.test(x.href) && /maps\.google/.test(decodeURIComponent(x.href))), c);
      was = n("push", (x) => x.event === "sos"); await net(ctx, true); await until(page, () => n("push", (x) => x.event === "sos") > was, 15000);
      ok("B the signal is back: it goes by itself", n("push", (x) => x.event === "sos") === was + 1); await cardWith(page, /Skickat till/);
      // "Jag är okej nu" with no network: the friends go on looking, so the card stays and says it
      await net(ctx, false); await tap(page, "^Jag är okej nu"); c = await cardWith(page, /Gruppen vet det inte än/); ok("B 'Jag är okej nu' does not get through: the card stays, with 'Försök igen'", !!c && /De tror att du behöver hjälp/.test(c.t) && c.b.some((x) => /^Försök igen/.test(x.t)) && min44(c), c);
      const okays = () => n("post_group_msg", (x) => /^Jag är okej nu/.test(x.p_body)), ok0 = okays(); await net(ctx, true); await until(page, () => okays() >= ok0 + 2, 15000); ok("B the signal is back: the groups get it, and the card closes", okays() === ok0 + 2 && await gone(page), { ok0, now: okays() });
      ok("B no page errors", errs.length === 0, errs); await ctx.close();
    }
    if (want("B")) {   // the phone has big text (iPhone "Större text", Android font size): the SOS card and the friend's card follow it
      const { ctx, page, errs } = await open(b, { home: AWAY, geo: { latitude: HERE.lat, longitude: HERE.lng, accuracy: 12 } });
      await page.evaluate(() => window.PN.textsize._set(1.35)); await page.evaluate(() => window.PN.sos.open()); await cardWith(page, /Ludvika Lager/); await wait(page, 600);
      const m = await page.evaluate(() => { const k = document.querySelector("#pn-alarm .al-card:not([hidden])"), T = window.PN.textsize, f = T.z(k) > 1 ? 1 : T.value(), q = [...k.querySelectorAll(".al-b")].map((e) => e.getBoundingClientRect());   /* WebKit measures a zoomed box in its own px */ return { z: T.value(), first: Math.round(q[0].height * f), low: Math.round(Math.max(...q.map((x) => x.bottom)) * f), right: Math.round(Math.max(...q.map((x) => x.right)) * f), over: k.scrollHeight - k.clientHeight, wide: k.scrollWidth - k.clientWidth }; });
      ok("B big text on the phone: the SOS card grows with it, nothing is cut, all buttons in sight", m.z > 1.15 && m.first >= 72 * m.z - 2 && m.over <= 2 && m.wide <= 2 && m.low <= 844 && m.right <= 390, m);
      ok("B big text: no page errors", errs.length === 0, errs); await ctx.close();
    }
    if (want("E")) {   // a phone without position, no check-in, English, store build
      const { ctx, page, errs } = await open(b, { noGeo: true, checkin: false, lang: "en", store: true });
      await page.evaluate(() => { ["olnu.lastFix", "olnu.checkin", "olnu.night"].forEach((k) => localStorage.removeItem(k)); if (window.FASTPOS) window.FASTPOS.last = null; });
      const pin = await page.evaluate(() => { try { return !!window.PNDS._A().myBeer(); } catch (e) { return false; } });
      await page.evaluate(() => window.PN && window.PN.sos ? window.PN.sos.open() : window.SOCIAL.sosBlock(document.body)); const q = await cardWith(page, /Send an SOS/); await tap(page, "^Send SOS");
      const c = await cardWith(page, /Sent to 4 phones/, 12000), p = last("push", (x) => x.event === "sos");
      ok("B no position: the SOS still goes out (unknown, or my last pin with its time), in English too", !!q && /Send an SOS\?/.test(q.t) && !!p && (pin ? p.body.lat !== 0 : p.body.lat === 0 && p.body.lng === 0) && !!c && /Sent to 4 phones/.test(c.t), { pin, q, p, c });
      await tap(page, "^Close"); await wait(page, 400);
      await js(page, "#pn-ikv2"); await wait(page, 900); const d = await page.evaluate(() => (document.querySelector("#sheet-body .hm1-b") || {}).textContent || "");
      if (d) { await js(page, "#sheet-body .hm1-b"); await wait(page, 1200); if (await card(page)) await tap(page, "^Yes, I am home"); }
      const h = d ? await until(page, () => page.evaluate(() => (document.querySelector(".hm1-card") || {}).textContent || "")) : "";
      ok("A store build + English: 'I am home' works and the card shows no number of drinks", !d || (/I am home/.test(d) && /Good that you are home/.test(h) && !/drinks? tonight/.test(h)), { d, h });
      ok("B store + English: no page errors", errs.length === 0, errs); await ctx.close();
    }
    /* ---------- B. the friend: the app was just opened by the push ---------- */
    if (want("F")) {   // her red mark on the map, at a bar with its own signs: readable, and a tap opens her card again (before: under the signs, and a tap took it away)
      const at = "60.15124,15.18797", line = { id: 820, name: "Lisa", is_me: false, created_at: iso(3), body: HEAD + "Jag behöver hjälp. Jag är här: https://maps.google.com/?q=" + at + " Ring mig." };
      const { ctx, page, errs } = await open(b, { rpc: { group_msgs: (x) => (x.p_group_id === G && !x.p_after_id ? [line] : []), rnd_group: { members: [{ name: "Lisa", swish: "0701234567" }], rows: [] } } });
      await page.evaluate((s) => window.SOCIAL.showSosLink(s), at); await cardWith(page, /Ring Lisa/, 15000); await tap(page, "^Stäng"); await gone(page); await wait(page, 600);
      const mk = () => page.evaluate(() => { const e = document.querySelector(".sos-mk .sos-lbl"), q = e && e.getBoundingClientRect(); if (!q || !q.width) return null; const hit = (x, y) => !!(document.elementFromPoint(x, y) || document.body).closest(".sos-mk"); return { t: e.textContent, x: q.left + q.width / 2, y: q.top + q.height / 2, top: [q.left + 12, q.left + q.width / 2, q.right - 12].every((x) => hit(x, q.top + q.height / 2)), h: Math.round(q.height) }; });
      const k = await mk(); ok("B her mark on the map after 'Stäng': her name, nothing lies over it", !!k && k.t === "Lisa behöver hjälp" && k.top && k.h >= 36, k);
      if (k) await page.mouse.click(k.x, k.y); const c2 = await cardWith(page, /Ring Lisa/, 8000); ok("B a tap on the mark: her card again", !!c2 && /Lisa behöver hjälp/.test(c2.t) && !!(await mk()), c2);
      ok("B the mark: no page errors", errs.length === 0, errs); await ctx.close();
    }
    if (want("F")) {
      const line = { id: 800, name: "Lisa", is_me: false, created_at: iso(3), body: HEAD + "Jag behöver hjälp. Jag checkade in på La Parma kl 01:20: https://maps.google.com/?q=60.1489,15.1801 Ring mig." };
      const { ctx, page, errs } = await open(b, { url: "?sos=60.14890,15.18010", rpc: { group_msgs: (x) => (x.p_group_id === G && !x.p_after_id ? [line] : []), rnd_group: { members: [{ name: "Lisa", swish: "0701234567" }, { name: "Oskar", swish: "0709999999" }], rows: [] } } });
      let c = await cardWith(page, /Ring Lisa/, 15000);
      ok("B the friend opens the push: 'Lisa behöver hjälp', the time, how far, on top of everything", !!c && /Lisa behöver hjälp/.test(c.t) && c.t.includes("Larm kl " + new Date(line.created_at).toLocaleTimeString("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit" })) && /\d+ m från dig/.test(c.t) && c.top && c.in, c);
      ok("B clear buttons, 44 px+: Ring Lisa (her number), Jag går dit, Visa vägen, Ring 112", !!c && min44(c) && ["tel:0701234567", "tel:112"].every((h) => c.b.some((x) => x.href === h)) && c.b.some((x) => /^Jag går dit/.test(x.t)) && c.b.some((x) => /^Visa vägen/.test(x.t) && /destination=60\.14890,15\.18010/.test(x.href)), c && c.b);
      const over = await page.evaluate(() => { const e = document.querySelector("#pn-alarm .al-card:not([hidden])"); return e.scrollHeight - e.clientHeight; }); ok("B the friend's card is whole on a phone of 390 x 844: nothing to scroll for 'Ring 112'", over <= 0, over);
      await tap(page, "^Jag går dit"); await until(page, () => n("post_group_msg") === 1); c = await cardWith(page, /Du är på väg/);
      ok("B 'Jag går dit': Lisa and the group are told, the card shows it", n("post_group_msg", (x) => x.p_group_id === G && /^Jag går till Lisa nu/.test(x.p_body)) === 1 && !!c && /Du är på väg/.test(c.t), c);
      RPC.group_msgs = (x) => (x.p_group_id === G ? [{ id: 801, name: "Lisa", is_me: false, created_at: new Date().toISOString(), body: "Jag är okej nu. Tack för att ni kollade." }] : []);
      c = await cardWith(page, /Lisa är okej nu/, 12000);
      ok("B Lisa says that she is okay: the card says so", !!c && /Lisa är okej nu/.test(c.t), c); await tap(page, "^Skönt"); ok("B 'Skönt' closes it", await gone(page), await page.evaluate(() => ({ s: window.PN.alarm._state(), fr: window.PN.sos._frs().length })));
      RPC.group_msgs = (x) => (x.p_group_id === G && !x.p_after_id ? [{ ...line, id: 810, created_at: iso(0), body: HEAD + "Jag behöver hjälp. Jag vet inte var jag är. Ring mig." }] : []); await page.evaluate(() => window.SOCIAL.showSosLink("0.00000,0.00000")); c = await cardWith(page, /Lisa behöver hjälp/, 9000);
      ok("B her place is unknown: it says so, no 'Visa vägen' to a false place", !!c && /Platsen är okänd/.test(c.t) && !c.b.some((x) => /Visa vägen/.test(x.t)) && c.b.some((x) => x.href === "tel:112"), c); await tap(page, "^Stäng"); await wait(page, 300);
      // two friends in the same minute: nobody is thrown away
      const P = (n, at, s) => ({ title: "\u{1F198} " + n + " behöver hjälp!", tag: "olnu-sos-" + at, url: "/?sos=" + s, at }), t0 = Date.now();
      await page.evaluate(([a, b]) => { window.PN.sos.link("60.14890,15.18010", a); window.PN.sos.link("60.15110,15.18760", b); }, [P("Lisa", t0 - 60e3, "60.14890,15.18010"), P("Oskar", t0, "60.15110,15.18760")]); await cardWith(page, /Visa larmet från/); c = await until(page, async () => { const x = await card(page); return x && x.in && x.top && /Visa larmet från/.test(x.t) ? x : null; }) || await card(page);   // it is drawn again when her chat line and number come
      ok("B two SOS: one card on top, a button to the other one", !!c && c.top && c.in && min44(c) && /(Lisa|Oskar) behöver hjälp/.test(c.t) && c.b.some((x) => /^Visa larmet från (Lisa|Oskar)/.test(x.t)) && await page.evaluate(() => window.PN.alarm._state().n) === 2, c);
      const first = /^(Lisa|Oskar)/.exec(c ? c.t : "") || ["", ""]; await wait(page, 500); await tap(page, "^Visa larmet från"); const other = await cardWith(page, new RegExp("^" + (first[1] === "Lisa" ? "Oskar" : "Lisa") + " behöver hjälp")); await wait(page, 500); await tap(page, "^Stäng"); const back = await cardWith(page, new RegExp("^" + first[1] + " behöver hjälp"));
      ok("B the button shows the other friend, and 'Stäng' there brings the first one back", !!other && !!back && back.t.startsWith(first[1]), { first: first[1], other: other && other.t.slice(0, 40), back: back && back.t.slice(0, 40) }); await wait(page, 500); await tap(page, "^Stäng"); await gone(page);
      ok("B friend: no page errors", errs.length === 0, errs); await ctx.close();
    }
    /* ---------- G. an old phone without popovers: after the alarm the app can be used ---------- */
    if (want("G")) {
      const { ctx, page, errs } = await open(b, { oldPhone: true, geo: { latitude: HERE.lat, longitude: HERE.lng, accuracy: 12 } });
      await page.evaluate(() => window.PN.sos.open()); const c = await cardWith(page, /Skicka SOS/), nav = () => page.evaluate(() => { const r = document.getElementById("btn-beer").getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { pop: typeof document.body.showPopover, over: !!(e && e.closest("#pn-alarm")), hit: e ? e.id || e.className : "" }; });
      const during = await nav(); await wait(page, 500); await tap(page, "^Avbryt"); await gone(page); await wait(page, 300); const after = await nav();
      ok("G no popovers: the card works, and after it nothing of ours lies over the app", !!c && c.top && during.pop === "undefined" && during.over && !after.over, { during, after }); ok("G no page errors", errs.length === 0, errs); await ctx.close();
    }
    /* ---------- H. Följ mig hem: "hemma" with no network, then the phone kills the app ---------- */
    if (want("H")) {
      let over = false; const walk = { id: 9, live: true, n: 3, watching: 2, ends_at: iso(-100), started_at: iso(20), group_id: G };
      const { ctx, page, errs } = await open(b, { home: { ...HERE, r: 300 }, geo: { latitude: HERE.lat, longitude: HERE.lng, accuracy: 12 }, rpc: { mark_home: { ok: true }, walk_poll: () => ({ v: 1, now: new Date().toISOString(), mine: over ? null : walk, watching: [] }), walk_end: () => { over = true; return { ...walk, live: false, end_reason: "home" }; } } });
      await page.evaluate(() => window.HEMFOLJ.openWalkLink("0")); await until(page, () => page.evaluate(() => !!(window.HEMFOLJ._mine() || {}).live)); await net(ctx, false); await page.evaluate(() => window.PN.home.arrived("walk", { sure: true }));
      const t = () => page.evaluate(() => (document.querySelector(".hm1-card") || {}).textContent || ""), c = await until(page, async () => { const x = await t(); return /Inget nät|Ingen kontakt/.test(x) ? x : ""; }, 20000);
      ok("H 'hemma' with no network: the card says that it waits, with an sms and 'Ångra'", /Skicka sms/.test(c) && /Ångra/.test(c) && n("walk_end") === 0, c);
      await page.goto("about:blank"); await net(ctx, true); await page.goto(BASE); await until(page, () => n("walk_end") > 0 && n("push", (x) => x.event === "walk_home") > 0, 25000);
      ok("H the next start: the walk ends and the friends who followed are told (once)", n("walk_end", (x) => x.p_id === 9 && x.p_reason === "home") > 0 && n("push", (x) => x.event === "walk_home" && x.walk_id === 9) === 1, calls.filter((x) => /walk_end|push/.test(x.fn)));
      const own = errs.filter((e) => !/access control checks|insecure|sessionStorage/.test(e)); ok("H no page errors", own.length === 0, own); await ctx.close();   // what about:blank and a cut connection say
    }
    /* ---------- C. the alarms lie over every screen + the walk ---------- */
    if (want("C")) {
      const walk = { id: 9, live: true, n: 3, watching: 2, ends_at: iso(-100), started_at: iso(20), group_id: G };
      const { ctx, page, errs } = await open(b, { fake: true, home: { ...AWAY }, rpc: { bold_flags_get: { bold_hemlage: true }, walk_poll: () => ({ v: 1, now: new Date().toISOString(), mine: null, watching: [] }), walk_timer_tick: { v: 1, mine: null, alerts: [], push: [] }, walk_ping: () => walk, walk_end: () => ({ ...walk, live: false, end_reason: "home" }) } });
      await page.evaluate(() => window.BOLD.refresh()); await wait(page, 600); await page.evaluate(() => window.BOLD_HEM.open({})); await wait(page, 900);
      const under = await page.evaluate(() => { const o = document.getElementById("bh-ov"), e = document.elementFromPoint(195, 420); return { open: !!o, top: !!o && !!e && o.contains(e) }; });
      ok("C (the test itself) the Hem screen is open and covers the map", under.open && under.top, under);
      const late = { walk_id: 12, name: "Lisa", due_at: iso(3), alert_at: iso(0.2), last_lat: 60.1489, last_lng: 15.1801, last_at: iso(6), ok_at: null };
      RPC.walk_timer_tick = { v: 1, mine: null, push: [], alerts: [late] }; const seen = () => page.evaluate(() => /a12@/.test(localStorage.getItem("olnu.gwAlertSeen") || ""));
      // "before" = at the moment when the card comes up, in the page itself (no trip over the wire)
      await page.evaluate(() => { window.__b = null; const t = setInterval(() => { if (document.querySelector("#pn-alarm .al-card")) { clearInterval(t); window.__b = /a12@/.test(localStorage.getItem("olnu.gwAlertSeen") || ""); } }, 20); });
      let c = await tick(page, /Lisa har inte svarat/); const after = await until(page, seen, 6000), before = await page.evaluate(() => window.__b);
      ok("C a friend's alarm lies over the open Hem screen: 'Lisa har inte svarat', with 112", !!c && c.top && /Lisa har inte svarat/.test(c.t) && c.b.some((x) => x.href === "tel:112") && min44(c), { under, c });
      ok("C it counts as seen only after it was in sight for a second", before === false && after, { before, after });
      // the question to me comes while that card is open: mine is first
      RPC.walk_poll = () => ({ v: 1, now: new Date().toISOString(), mine: walk, watching: [] }); await page.evaluate(() => window.HEMFOLJ.openWalkLink("0")); await wait(page, 700);
      const mine = (o) => ({ walk_id: 9, minutes: 20, due_at: iso(0.1), reminded_at: new Date(Date.now() - 2000).toISOString(), alert_at: null, now: new Date().toISOString(), ...o });
      RPC.walk_timer_tick = () => ({ v: 1, now: new Date().toISOString(), mine: mine(), alerts: [late], push: [9] }); await until(page, () => page.evaluate(() => !!(window.HEMFOLJ._mine() || {}).live)); c = await tick(page, /Är du hemma\?/);
      ok("C 'Är du hemma?' goes before it: first button 'Ja, jag är hemma' (88 px+), then 15 min more, help and 112", !!c && c.top && c.in && /Är du hemma\?/.test(c.t) && /^Ja, jag är hemma/.test(c.b[0].t) && c.b[0].h >= 72 && /15 min till/.test(c.b[1].t) && c.b.some((x) => /behöver hjälp/.test(x.t)) && c.b.some((x) => x.href === "tel:112") && min44(c), c);
      ok("C it says that one more alarm waits; Escape does not close it", await page.evaluate(() => /1 larm till väntar/.test(document.getElementById("pn-alarm").textContent))); await page.keyboard.press("Escape"); await wait(page, 200); ok("C still there after Escape", /Är du hemma/.test(((await card(page)) || { t: "" }).t));
      RPC.walk_timer_set = { walk_id: 9, minutes: 15, due_at: iso(-15), reminded_at: null, alert_at: null }; RPC.walk_timer_tick = { v: 1, mine: null, alerts: [late], push: [] };
      await tap(page, "^På väg, 15 min till"); await until(page, () => n("walk_timer_set") > 0); ok("C 'På väg, 15 min till' sets the clock again", n("walk_timer_set", (x) => x.p_walk_id === 9 && x.p_minutes === 15) === 1);
      await tap(page, "^Stäng"); await wait(page, 400);
      // SAFETY (T17 spec A): the walk is live; 100 m from the door with a bad reading is not "home"
      const at = (m) => [AWAY.lat + m / 111195, AWAY.lng];
      const fix = async (m, acc, skip) => { await page.evaluate(([p, a, s]) => { if (!window.__skewed) { const d = Date.now; window.__skew = 0; Date.now = () => d() + window.__skew; window.__skewed = 1; } window.__skew += s * 1000; window.__fix(p[0], p[1], a); }, [at(m), acc, skip]); await wait(page, 250); };
      await page.evaluate(() => { try { window.BOLD_HEM.close(); } catch (e) {} }); await fix(900, 10, 0); await fix(100, 120, 5); await fix(100, 120, 5); await fix(100, 120, 30); await fix(140, 400, 30);
      ok("SAFETY 100 m from the door with ±120 m and ±400 m: still live, nobody gets 'hemma'", n("walk_end") === 0 && await page.evaluate(() => !!(window.HEMFOLJ._mine() || {}).live), calls.filter((x) => x.fn === "walk_end"));
      const pings = calls.filter((x) => x.fn === "walk_ping"); ok("SAFETY a rough reading never goes out as an exact point", pings.length > 0 && pings.every((x) => x.body.p_acc <= 100 || Math.abs(x.body.p_lat * 1000 - Math.round(x.body.p_lat * 1000)) < 1e-6), pings.map((x) => x.body));
      await fix(58, 10, 10); await fix(58, 10, 30); ok("SAFETY 58 m from the door with a good GPS: still not 'hemma'", n("walk_end") === 0);
      await page.evaluate(() => { window.__skew += 125e3; }); await fix(60, 300, 1); ok("the banner asks 'Inne? Tryck Hemma.' after 2 minutes near home", /Inne\? Tryck Hemma/.test(await page.evaluate(() => (document.getElementById("hf-banner") || {}).textContent || "")));
      await fix(20, 10, 5); await fix(15, 12, 12); ok("SAFETY at the door for 12 s: not yet", n("walk_end") === 0); await fix(10, 12, 12); await until(page, () => n("push", (x) => x.event === "walk_home") > 0); ok("at the door for 20 s with a good reading: 'hemma' goes out", n("walk_end", (x) => x.p_reason === "home") === 1 && n("push", (x) => x.event === "walk_home") === 1, calls.filter((x) => /walk_end|push/.test(x.fn)));
      await wait(page, 500); await tap(page, "^Godnatt"); await wait(page, 300);
      // a friend that I follow: a rough place is a ring, never a pin
      const w = { id: 12, name: "Lisa", live: true, lat: 60.14971, lng: 15.18263, acc: 15, age_s: 5, pos_at: iso(0), home_lat: 60.146, home_lng: 15.175, ends_at: iso(-60), started_at: iso(10), group_name: "Gänget" };
      const see = async (acc) => { RPC.walk_poll = { v: 1, now: new Date().toISOString(), mine: null, watching: [{ ...w, acc }] }; await page.evaluate(() => window.HEMFOLJ.openWalkLink("0")); await until(page, () => page.evaluate((a) => !!document.querySelector(a > 100 ? ".hf-about" : ".hf-pin"), acc)); return page.evaluate(() => ({ pin: document.querySelectorAll(".hf-pin").length, about: (document.querySelector(".hf-about") || {}).textContent || "", ring: (() => { let n = 0; window.__map.eachLayer((l) => { if (l.options && l.options.className === "hf-ring") n++; }); return n; })() })); };
      const good = await see(15), bad = await see(400); ok("SAFETY the friend's map: ±15 m = a pin, ±400 m = a ring with 'ungefär här', its size and its age, and no pin", good.pin === 1 && good.ring === 0 && bad.pin === 0 && bad.ring === 1 && /Lisa, ungefär här ?inom \d+ m · (nyss|för \d+ min sedan)/.test(bad.about), { good, bad });
      ok("C no page errors", errs.length === 0, errs); await ctx.close();
    }
    /* ---------- D. Kompisvakt ---------- */
    if (want("D")) {
      const { ctx, page, errs } = await open(b, { rpc: { claim_medevac: { ok: true, id: 3 } } });
      await page.evaluate(() => window.AFTER.hudClick("afmed")); await wait(page, 900);
      const q = await page.evaluate(() => { const f = document.querySelector("#sheet-body .ca"), t = document.getElementById("sheet-title"); return { first: !!f && f === document.getElementById("sheet-body").firstElementChild, t: f ? f.textContent : "", title: t ? t.textContent : "", px: f ? parseFloat(getComputedStyle(f.querySelector(".ca-q")).fontSize) : 0, h: [...document.querySelectorAll("#sheet-body .ca-b")].map((e) => e.offsetHeight), all: document.getElementById("sheet-body").textContent }; });
      ok("D Kompisvakt: 'Går Oskar att väcka? Andas Oskar normalt?' is first and the biggest text (22 px), two buttons of 64 px", q.first && q.px >= 22 && /Kompisvakt/.test(q.title) && /Går Oskar att väcka\? Andas Oskar normalt\?/.test(q.t) && q.h.length === 2 && q.h.every((h) => h >= 64) && !/vatten/i.test(q.all), q);
      await js(page, "#sheet-body .ca-no"); await wait(page, 400); const no = await page.evaluate(() => { const a = document.querySelector('#sheet-body .ca-a a[href="tel:112"]'); const r = a && a.getBoundingClientRect(); return { h: r ? r.height : 0, y: r ? r.bottom : 9999, t: document.querySelector("#sheet-body .ca-a").textContent }; });
      ok("D No: 'Ring 112 nu' (96 px) in the first 640 px, and 'Stanna hos Oskar.'", no.h >= 96 && no.y <= 640 && /Stanna hos /.test(no.t), no);
      await js(page, "#sheet-body .ca-b:not(.ca-no)"); await wait(page, 300); const yes = await page.evaluate(() => document.querySelector("#sheet-body .ca-a").textContent); ok("D Yes: do not leave them, into the warmth, and when to call 112", /Lämna inte \S+ ensam/.test(yes) && /in i värmen/.test(yes) && /Ring 112/.test(yes), yes);
      await page.evaluate(() => [...document.querySelectorAll("#sheet-body button")].find((e) => /^Jag kollar till/.test(e.textContent)).click());
      const mine = await until(page, () => page.evaluate(() => { const t = document.getElementById("sheet-body").textContent; return /Gruppen vet att du kollar/.test(t) ? t : ""; })) || await page.evaluate(() => document.getElementById("sheet-body").textContent); await until(page, () => n("push", (x) => x.event === "medevac_check") > 0, 4000); ok("D 'Jag kollar' tells the group, and the card comes again for the moment when I stand there", n("claim_medevac") === 1 && n("push", (x) => x.event === "medevac_check") === 1 && /Gruppen vet att du kollar till/.test(mine) && /Går \S+ att väcka/.test(mine), mine);
      ok("D no page errors", errs.length === 0, errs); await ctx.close();
    }
  } catch (e) { fails++; console.log("FAIL crash " + (e && e.stack || e)); }
  await b.close(); console.log(fails ? "home-pw: " + fails + " FAILED" : "home-pw: all passed"); process.exit(fails ? 1 : 0);
})();
