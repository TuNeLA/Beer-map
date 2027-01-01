// Lane r-clean (I-167, 27 Dec): R-65 parts that load on the first tap, R-72 fixes, R-74 removals. node r-clean-pw.js <port> [part,part]
// Parts: start (what the page asks for at the start), tap (games + camera: ONE tap), fail (a failed load, then one more tap), offline (service
// worker, no network, first tap), replay (no home marks in the saved film), skal (texts, amber Skicka, whole title), moments (nothing
// lies on the answers), gone (no shake, one door home).
process.argv[2] = process.argv[2] || "8990";
const PORT = process.argv[2], ONLY = (process.argv[3] || "").split(",").filter(Boolean), part = (n) => !ONLY.length || ONLY.includes(n);
const { ctxFor, boot, wait, GID } = require("./ds-helpers.js");
const pw = require("playwright"), fs = require("fs"), path = require("path"), zlib = require("zlib");
const DOCS = path.join(__dirname, "..", "..", "docs"), SHOTS = require("./env.js").OUT + "r-clean-shots/";
fs.mkdirSync(SHOTS, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) });
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + m, x === undefined ? "" : JSON.stringify(x).slice(0, 400)); };
const GAMES = /\/js\/(party-[\w-]+|spel-[\w-]+|gameshell|forfest-content)\.js/, CAM = /\/js\/(filmcam|filmfx)\.js/;
const VP = { width: 390, height: 844 };
// ONE real tap on a button that calls the door of a feature (the same call as the app's own button)
async function tap(page, mod, fn) {
  await page.evaluate(([m, f, g]) => {
    const b = document.createElement("button"); b.id = "rc-tap"; b.textContent = "tap"; b.style.cssText = "position:fixed;left:0;top:0;width:60px;height:60px;z-index:2147483647";
    b.onclick = () => { b.remove(); window[m][f](g); }; document.body.appendChild(b);
  }, [mod, fn, G]);
  await page.click("#rc-tap");
}
const G = { id: GID, name: "Ludvika Lager", member_count: 4 };
const has = (page, fn, ms) => page.waitForFunction(fn, null, { timeout: ms || 15000 }).then(() => true, () => false);
const hubOpen = () => { const s = document.getElementById("sp"); return !!(s && !s.hidden && s.getClientRects().length && s.textContent.trim().length > 60); };
const camOpen = () => { const f = document.querySelector("#sheet-body .fm-cam .fm-left"); return !!(f && /10/.test(f.textContent)); };
(async () => {
  const browser = await pw.chromium.launch({ executablePath: require("./env.js").CHROME,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
  try {
    if (part("start") || part("tap")) {
      const { ctx, page } = await ctxFor(browser, VP); await ctx.grantPermissions(["geolocation", "camera"]);
      const asked = []; page.on("request", (q) => { const u = q.url(); if (u.startsWith("http://127.0.0.1:" + PORT + "/")) asked.push(new URL(u).pathname); });
      const errs = []; page.on("pageerror", (e) => errs.push(e.message));
      await boot(page); await page.evaluate(() => Promise.race([window.OLNU_LAZY, new Promise((r) => setTimeout(r, 25000))])); await wait(page, 4000);
      const js = [...new Set(asked.filter((p) => /\.js$/.test(p) && !/dialekt-packs/.test(p)))], css = [...new Set(asked.filter((p) => /\.css$/.test(p)))];
      const kb = (l) => { let r = 0, g = 0; l.forEach((p) => { try { const b = fs.readFileSync(path.join(DOCS, p)); r += b.length; g += zlib.gzipSync(b).length; } catch (e) {} }); return Math.round(r / 1024) + " KB (" + Math.round(g / 1024) + " KB gzip)"; };
      console.log("     START: js " + js.length + " files, " + kb(js) + " · css " + css.length + " files, " + kb(css));
      ok(!js.some((p) => GAMES.test(p) || CAM.test(p)), "R-65 start: no game file and no camera file is loaded", js.filter((p) => GAMES.test(p) || CAM.test(p)));
      ok(await page.evaluate(() => !window.SPEL_UI && !window.PARTY_UI && !window.FILMCAM && !!window.FILM && !!window.SPEL && !!window.PARTY && !!window.FORFEST), "R-65 start: the small parts (SPEL, PARTY, FORFEST, FILM) are there, the big ones not");
      if (part("tap")) {
        await tap(page, "SPEL", "open");
        ok(await has(page, hubOpen), "R-65 Spel: one tap opens the hub"); await page.screenshot({ path: SHOTS + "spel-first-tap.png" });
        await page.evaluate(() => window.SPEL_UI && window.SPEL_UI.close && window.SPEL_UI.close()); await wait(page, 900);
        await tap(page, "FORFEST", "open");
        ok(await has(page, () => !!window.FORFEST_CONTENT && !!(window.PN && PN.forfestKung) && !!document.querySelector("#ff:not([hidden])")), "R-65 Förfest: one tap opens it, with its cards and Kungen");
        await page.evaluate(() => window.FORFEST.close()); await wait(page, 900);
        await tap(page, "PARTY", "open");
        ok(await has(page, () => { const p = document.getElementById("pt"); return !!(window.PARTY_UI && p && !p.hidden && p.textContent.trim().length > 30); }), "R-65 Partyspel: one tap opens it");
        await page.evaluate(() => window.PARTY_UI && window.PARTY_UI.close && window.PARTY_UI.close()); await wait(page, 900);
        await tap(page, "FILM", "openCam");
        ok(await has(page, camOpen), "R-65 Engångskamera: one tap opens the camera sheet");
        ok(await has(page, () => !!document.querySelector("#sheet-body .fm-vf video, #sheet-body .fm-vf .fc-start, #sheet-body .fm-vf button")) || await page.evaluate(() => !!(window.FILMCAM && window.FILMCAM.inline)), "R-65 the live camera sits in the sheet (js/filmcam.js came with the sheet)");
        ok(await page.evaluate(() => !!window.FILMFX && /Kvällsljus/.test(document.getElementById("sheet-body").textContent)), "R-65 the film of the night has its name (js/filmfx.js)");
        await page.screenshot({ path: SHOTS + "camera-first-tap.png" });
      }
      ok(!errs.length, "R-65 no page error", errs);
      await ctx.close();
    }
    if (part("fail")) {
      const { ctx, page } = await ctxFor(browser, VP); let block = true;
      await page.route(CAM, (r) => (block ? r.abort() : r.continue()));
      await page.route(GAMES, (r) => (block ? r.abort() : r.continue()));
      await boot(page);
      await tap(page, "FILM", "openCam");
      ok(await has(page, camOpen), "R-65 the camera file does not come: the sheet still opens (the phone's own camera is the way out)");
      await tap(page, "SPEL", "open"); await wait(page, 1500);
      ok(!(await page.evaluate(hubOpen)), "R-65 the game files do not come: no half hub");
      block = false;
      await tap(page, "SPEL", "open"); ok(await has(page, hubOpen), "R-65 the next tap loads the games again and opens the hub");
      await ctx.close();
    }
    if (part("offline")) {
      // the helpers block the worker; here it must run
      const c2 = await browser.newContext({ serviceWorkers: "allow", viewport: VP, locale: "sv-SE" }), p2 = await c2.newPage();
      await p2.goto("http://127.0.0.1:" + PORT + "/");
      const ready = await p2.waitForFunction(() => navigator.serviceWorker.controller && caches.open("dev").then((c) => c.match("./index.html")).then(Boolean), null, { timeout: 90000 }).then(() => true, () => false);
      ok(ready, "offline: the service worker holds this version");
      const miss = await p2.evaluate(() => caches.open("dev").then((c) => Promise.all([...document.querySelectorAll('script[type="text/x-lazy"][data-demand]')].map((n) => c.match(n.getAttribute("src")).then((h) => (h ? "" : n.getAttribute("src")))))).then((l) => l.filter(Boolean)));
      ok(!miss.length, "offline: every first-tap file is in the worker's cache", miss);
      await c2.setOffline(true); await p2.reload().catch(() => {});
      await p2.waitForFunction(() => window.PN && PN.need && window.SPEL && window.FILM, null, { timeout: 30000 }).catch(() => {});
      const r = await p2.evaluate(() => PN.need(["filmfx.js", "filmcam.js", "gameshell.js", "spel-ui.js", "party-ui.js", "forfest-content.js"]).then(() => !!(window.FILMCAM && window.FILMFX && window.SPEL_UI && window.PARTY_UI && window.FORFEST_CONTENT), (e) => "" + e));
      ok(r === true, "offline: after a reload with no network the first tap still finds its files", r);
      await c2.close();
    }
    if (part("replay")) {
      const { ctx, page } = await ctxFor(browser, VP), base = Date.UTC(2026, 11, 26, 19), at = (m) => new Date(base + m * 60e3).toISOString();
      const D = { available: true, evening: "2026-12-26", group_name: "Ludvika Lager", summary: { members_out: 3, bars: 2 },
        members: [{ k: "a", name: "Anton", is_me: true }, { k: "b", name: "Lisa" }, { k: "c", name: "Milos" }],
        points: [{ k: "a", at: at(0), lat: 60.1515, lng: 15.198, kind: "area", bar_name: "🏠 Förfest" }, { k: "a", at: at(60), lat: 60.14997, lng: 15.18679, kind: "ci", bar_name: "Pitchers" },
          { k: "b", at: at(30), lat: 60.15098, lng: 15.18663, kind: "ci", bar_name: "Lobbybaren" }, { k: "b", at: at(330), lat: 60.1425, lng: 15.174, kind: "area", bar_name: "🏠 Hemma" },
          { k: "c", at: at(10), lat: 60.1605, lng: 15.18, kind: "area", bar_name: "🏠 Hemma" }] };
      await boot(page);
      await page.evaluate(() => {   // what is written and which soft circles are drawn, per phase
        window.__w = { play: [], save: [] }; window.__arc = { play: 0, save: 0 }; window.__ph = "play"; const P = CanvasRenderingContext2D.prototype, f = P.fillText, g = P.createRadialGradient;
        P.fillText = function (t) { window.__w[window.__ph].push(String(t)); return f.apply(this, arguments); }; P.createRadialGradient = function () { window.__arc[window.__ph]++; return g.apply(this, arguments); };
      });
      await page.evaluate((d) => window.BOLD_REPLAY._play(d, [], "g"), D); await wait(page, 300);
      await page.evaluate(() => { const s = document.querySelector(".brp-sl"); s.value = "840"; s.dispatchEvent(new Event("input")); }); await wait(page, 500);
      const before = await page.evaluate(() => ({ t: [...new Set(window.__w.play)].filter((x) => /🏠/.test(x)), n: window.__arc.play }));
      ok(before.t.length === 2 && before.n > 0, "R-72 replay: inside the group the soft home circles are there", before);
      await page.evaluate(() => { const o = MediaRecorder.prototype.start; MediaRecorder.prototype.start = function () { window.__ph = "save"; this.addEventListener("stop", () => { window.__ph = "play"; }); return o.apply(this, arguments); }; window.__w.save = []; });
      await page.evaluate(() => { const o = HTMLCanvasElement.prototype.captureStream; HTMLCanvasElement.prototype.captureStream = function () { window.__ph = "save"; return o.apply(this, arguments); }; });
      await page.click(".brp-save"); await page.waitForFunction(() => window.__brpLast, null, { timeout: 45000 }).catch(() => {});
      const sv = await page.evaluate(() => ({ home: [...new Set(window.__w.save)].filter((x) => /🏠|Hemma|Förfest/.test(x)), arcs: window.__arc.save, milos: window.__w.save.includes("Milos"), bars: ["Pitchers", "Lobbybaren"].every((b) => window.__w.save.includes(b)), size: window.__brpLast ? window.__brpLast.size : 0 }));
      ok(sv.size > 20000 && sv.bars, "R-72 replay: the saved film has the bars", sv);
      ok(!sv.home.length && sv.arcs === 0, "R-72 replay: no home mark (text or circle) in the saved film", sv);
      ok(!sv.milos, "R-72 replay: a friend who was only at home is not in the saved film");
      await page.evaluate((d) => { d.points = d.points.filter((p) => p.kind === "area"); window.BOLD_REPLAY._play(d, [], "g"); }, D); await wait(page, 300);
      ok(!(await page.$(".brp-save")), "R-72 replay: a night with only homes has no save button");
      await ctx.close();
    }
    if (part("skal")) {
      const { ctx, page } = await ctxFor(browser, VP); await ctx.grantPermissions(["geolocation", "camera"]);
      const iso = (s) => new Date(Date.now() + s * 1000).toISOString(), LONG = "Ludvika Lager och alla deras vänner";
      const H = { id: 501, group_id: GID, group_name: LONG, auto: true, by_me: false, by: null, created_at: iso(-40), ends_at: iso(140), late_until: iso(3560), mine: false, done: false, needed: 3, posted: 1,
        posts: [{ k: "a", name: "Lisa", sec: 21, in_time: true, rank: 1, photo_id: null }], missing: [{ k: "d", name: "Nisse" }] };
      await page.route(/rest\/v1\/rpc\/(bold_flags_get|skal_poll|skal_hour|skal_state|bold_skal_mode_get|bold_skal_tick)$/, (r) => {
        const fn = r.request().url().match(/rpc\/(\w+)/)[1];
        return J(r, fn === "bold_flags_get" ? { bold_skal_v2: true } : fn === "skal_poll" ? { v: 1, now: iso(0), hours: [H], fired: [] } : fn === "skal_hour" ? Object.assign({ now: iso(0) }, H)
          : fn === "skal_state" ? { group_id: GID, can_start: true, random_on: false, used: 0, max: 4, next_at: iso(0), now: iso(0), hour: null } : fn === "bold_skal_mode_get" ? { v: 1, on: true, mode: "off", can_set: true } : { v: 1, fired: [] });
      });
      await boot(page); await page.evaluate(() => window.BOLD.refresh()); await wait(page, 500); await page.evaluate(() => window.SKAL.onPoll()); await wait(page, 900);
      const T = await page.evaluate(() => JSON.stringify(window.SKAL._texts) + (document.getElementById("sk-banner") || {}).textContent);
      ok(!/drick|glas|skumm|törst|bereal/i.test(T) && /visa var ni är/.test(T), "R-72 Skåltimmen: no text asks for a drink or a glass", (T.match(/.{0,30}(drick|glas|skumm|törst)[^"]{0,20}/i) || [])[0]);
      await page.evaluate((g) => { const w = document.createElement("div"); w.id = "rc-g"; document.body.appendChild(w); window.SKAL.groupItem({ id: g, name: "Ludvika Lager" }, w); }, GID); await wait(page, 700);
      await page.click("#sk-banner [data-shoot]"); await page.waitForSelector(".bsk-cam", { timeout: 8000 }).catch(() => {}); await wait(page, 700);
      const cam = await page.evaluate(() => { const p = document.querySelector(".bsk-pill"), b = p.querySelector("b"), s = p.querySelector("small"), c = document.querySelector(".bsk-cd").getBoundingClientRect(), r = p.getBoundingClientRect();
        return { t: b.textContent, whole: b.scrollWidth <= b.clientWidth + 1, dots: getComputedStyle(s).textOverflow, inside: s.getBoundingClientRect().right <= r.right + 1, clear: r.right <= c.left + 1 }; });
      ok(cam.t === "Skåltimmen" && cam.whole && cam.dots === "ellipsis" && cam.inside && cam.clear, "R-72 Skåltimmen camera: the title is whole, a long group name ends with …", cam);
      await page.screenshot({ path: SHOTS + "skal-camera.png" });
      await page.click(".bsk-one"); await page.waitForSelector(".sk-ov .sk-send:not([disabled])", { timeout: 15000 }).catch(() => {});
      const send = await page.evaluate(() => { const b = document.querySelector(".sk-send"), c = getComputedStyle(b), r = b.getBoundingClientRect(), m = (c.backgroundImage + c.backgroundColor).match(/rgba?\((\d+), (\d+), (\d+)/); return { t: b.textContent, rgb: m && m.slice(1).map(Number), h: r.height, one: r.height < 64 }; });
      ok(send.t === "Skicka" && send.rgb && send.rgb[0] > 220 && send.rgb[1] > 130 && send.rgb[2] < 120 && send.h >= 44, "R-72 Skåltimmen: Skicka is the amber button", send);
      await page.screenshot({ path: SHOTS + "skal-send.png" });
      await ctx.close();
    }
    if (part("moments")) {
      const { ctx, page } = await ctxFor(browser, VP, { empty: true }); const soon = (m) => new Date(Date.now() + m * 60e3).toISOString(), N = { aaaaaaaaaaaa: "Anton", bbbbbbbbbbbb: "Oskar", cccccccccccc: "Lisa", dddddddddddd: "Sara" };
      const base = (o) => Object.assign({ group_id: GID, group_name: "Ludvika Lager", me: "aaaaaaaaaaaa", asked: true, names: N, n_picks: 0, n_who: 4, picks: null, answer: null, mine: null, closes_at: soon(50), night: soon(400), opts: [], q: "", phase: "open" }, o);
      const vad = base({ id: 101, kind: "vad", q: "first_home", opts: Object.keys(N).map((v) => ({ v })) }), halv = base({ id: 102, kind: "halvtid", q: "last_home_t", opts: [{ v: "f01" }, { v: "01_02" }, { v: "e02" }] }), bord = base({ id: 103, kind: "bord", bar_name: "Pitchers", mission: 3 });
      let rounds = [vad];
      await page.route(/rest\/v1\/rpc\/(after_flags_get|moments_poll)$/, (r) => J(r, /after_flags/.test(r.request().url()) ? { v: 1, flags: { moments: true, push_ev: true } } : { v: 1, on: true, rounds }));
      await boot(page, { clean: true });
      ok(await has(page, () => /Vem går hem först/.test((document.querySelector(".mo-chip") || {}).textContent || "") && !document.querySelector("#toasts .mo-toast"), 25000), "R-72 moments: on the map the chip asks the question, no pop-up beside it (lane messages, 1 Jan 2027)");
      await page.evaluate(() => document.querySelector(".mo-chip").click()); await wait(page, 900);
      const free = () => page.evaluate(() => { const bs = [...document.querySelectorAll("#sheet-body .mo button")].filter((b) => b.getClientRects().length); return { n: bs.length, toasts: document.querySelectorAll("#toasts .toast").length,
        covered: bs.filter((b) => { const r = b.getBoundingClientRect(); return [[.1, .5], [.5, .5], [.9, .5], [.5, .1], [.5, .9]].some(([x, y]) => { const e = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y); return r.bottom < innerHeight && !(e && b.contains(e)); }); }).length }; });
      const a = await free(); ok(a.n === 4 && a.covered === 0 && a.toasts === 0, "R-72 moments: the pop-up goes when its card opens; every answer is free", a);
      rounds = [vad, halv, bord]; await page.evaluate(() => window.MOMENTS.poll()); await wait(page, 2500);
      const b = await free(); ok(b.n === 4 && b.covered === 0 && await page.evaluate(() => window.MOMENTS._rounds().length === 3), "R-72 moments: two new questions come while the card is open: no pop-up lies on the answers", b);
      await page.screenshot({ path: SHOTS + "moments-card.png" });
      await ctx.close();
    }
    if (part("gone")) {
      const { ctx, page } = await ctxFor(browser, VP); let home = false;
      await ctx.addInitScript(() => { window.__dm = 0; const o = window.addEventListener; window.addEventListener = function (t) { if (t === "devicemotion") window.__dm++; return o.apply(this, arguments); }; try { localStorage.setItem("olnu.bump", "1"); } catch (e) {} });
      await page.route(/rest\/v1\/rpc\/bold_flags_get$/, (r) => J(r, { pn_bump: true, bold_hemlage: home }));
      await boot(page); await page.evaluate(() => window.BOLD.refresh()); await wait(page, 800);
      ok(await page.evaluate(() => !(window.PN && PN.bump) && !document.querySelector(".pnb-ask, .pnb-ov")), "R-74: no phone shake that logs a beer, also with the old switch on");
      const rows = () => page.evaluate(() => { window.PNIKV.open(); return new Promise((r) => setTimeout(() => { const o = { pick: !!document.querySelector(".pn-ikm-pick"), home: !!document.querySelector(".pn-ikm-home") }; window.PNIKV.close(); setTimeout(() => r(o), 700); }, 700)); });
      const off = await rows(); home = true; await page.evaluate(() => window.BOLD._set({ bold_hemlage: true })); const flag = await has(page, () => window.BOLD.on("bold_hemlage")); const on = await rows();
      ok(off.pick && off.home && !on.pick && on.home, "Min kväll: with 'Hem nu?' on there is one door home (no row Hämta mig)", { off, on, flag });
      await page.evaluate(() => window.EXTRAS.hudClick("taxi")); await wait(page, 900);
      ok(await page.evaluate(() => window.BOLD_HEM._state().open), "The taxi chip opens 'Hem nu?' when it is on");
      await ctx.close();
    }
  } catch (e) { fail++; console.log("FAIL exception", String(e && e.stack || e).slice(0, 600)); }
  await browser.close();
  console.log(`r-clean: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
