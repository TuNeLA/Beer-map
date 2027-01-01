// SOS (me + friend), the alarms, Kompisvakt, a rough place. node shoot-b.js <port> <before|after> [only,parts]
const { PORT, WHEN, S, open, shot, noToast, wait, launch, iso, G } = require("./lib.js");
const only = (process.argv[4] || "").split(",").filter(Boolean), want = (n) => !only.length || only.includes(n), OLD = WHEN === "before";
const home = { lat: 60.1452, lng: 15.1801, r: 300, at: Date.now() };
const click = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);
const btn = (page, re) => page.evaluate((r) => { const x = new RegExp(r), e = [...document.querySelectorAll("#pn-alarm .al-card:not([hidden]) button, #pn-alarm .al-card:not([hidden]) a, .gw-ov button, #sheet-body .confirm button")].find((b) => x.test(b.textContent.trim())); if (e) e.click(); return !!e; }, re);
const taxi = async (page) => { await page.evaluate(() => document.getElementById("btn-taxi").click()); await wait(page, 1100); await noToast(page); };
const sosRow = (page) => click(page, "#sheet-body .hs-sosrow");
(async () => {
  const b = await launch();
  const part = async (name, o, fn) => { if (!want(name)) return; S.calls.length = 0; S.rpc = {}; const t = await open(b, o || {}); try { await fn(t.page, t); console.log(name, "calls", S.calls.filter((c) => /push|post_group_msg|walk_|claim/.test(c.fn)).map((c) => c.fn + JSON.stringify(c.body)).slice(0, 12).join(" | ").slice(0, 900)); if (t.errs.length) console.log(name, "ERRORS", t.errs); } catch (e) { console.log(name, "FAILED", e.message); } await t.ctx.close(); };
  await part("taxi", { home }, async (page) => { await taxi(page); await shot(page, "03-ta-dig-hem"); });
  await part("taxihome", { home: { lat: 60.1511, lng: 15.1876, r: 300, at: Date.now() } }, async (page) => { if (OLD) return; await taxi(page); await shot(page, "03b-ta-dig-hem-at-home"); });
  // 1-3. SOS, me
  await part("sos", { home }, async (page) => {
    await taxi(page); await sosRow(page); await wait(page, 900); await shot(page, "10-sos-1-question");
    await btn(page, OLD ? "Ja, skicka" : "^Skicka SOS"); await wait(page, OLD ? 1500 : 700); if (!OLD) await wait(page, 900); await shot(page, "11-sos-2-sent");
    if (OLD) return;
    S.rpc.group_msgs = (x) => (x.p_group_id === G ? [{ id: 900, name: "Oskar", is_me: false, created_at: new Date(Date.now() + 5000).toISOString(), body: "Jag går till Anton nu." }] : []);
    await wait(page, 9500); await shot(page, "12-sos-3-answer");
  });
  await part("nopos", { noGeo: true, checkin: false }, async (page) => { await taxi(page); await page.evaluate(() => { try { localStorage.removeItem("olnu.lastFix"); localStorage.removeItem("olnu.checkin"); window.FASTPOS.last = null; } catch (e) {} }); await sosRow(page); await wait(page, 800); await btn(page, OLD ? "Ja, skicka" : "^Skicka SOS"); await wait(page, 4500); await shot(page, "13-sos-no-position"); });
  await part("offline", { home }, async (page, t) => { await taxi(page); await sosRow(page); await wait(page, 700); S.off = true; await t.ctx.setOffline(true); await btn(page, OLD ? "Ja, skicka" : "^Skicka SOS"); await wait(page, OLD ? 2500 : 1500); await shot(page, "14-sos-no-network"); S.off = false; await t.ctx.setOffline(false); });
  // the friend
  const line = { id: 800, name: "Lisa", is_me: false, created_at: iso(3), body: "\u{1F198} SOS. Jag behöver hjälp. Jag checkade in på La Parma kl 01:20: https://maps.google.com/?q=60.1489,15.1801 Ring mig." };
  const friend = async (page, link, text) => {
    S.rpc.group_msgs = (x) => (x.p_group_id === G && !x.p_after_id ? [{ ...line, body: text || line.body }] : []); S.rpc.rnd_group = { members: [{ name: "Lisa", swish: "0701234567" }], rows: [] };
    await page.evaluate((l) => window.SOCIAL.showSosLink(l), link); for (let i = 0; i < 24 && !OLD && !/Ring Lisa/.test(await page.evaluate(() => (document.querySelector("#pn-alarm") || {}).textContent || "")); i++) await wait(page, 400); await wait(page, OLD ? 2200 : 700); await noToast(page);
  };
  await part("friend", {}, async (page) => { await friend(page, "60.14890,15.18010"); await shot(page, "15-sos-friend"); if (!OLD) { await btn(page, "^Jag går dit"); await wait(page, 900); await shot(page, "15b-sos-friend-going"); } });
  await part("friendno", {}, async (page) => { await friend(page, "0.00000,0.00000", "\u{1F198} SOS. Jag behöver hjälp. Jag vet inte var jag är. Ring mig."); await shot(page, "16-sos-friend-no-place"); });
  // an alarm over an other open screen (the Hem screen)
  const late = { v: 1, mine: null, push: [], alerts: [{ walk_id: 12, name: "Lisa", due_at: iso(3), alert_at: iso(0.2), last_lat: 60.1489, last_lng: 15.1801, last_at: iso(6), ok_at: null }] };
  const ticks = async (page, sel) => { for (let i = 0; i < 16; i++) { await page.evaluate(() => window.GW._tick && window.GW._tick()); await wait(page, 500); if (await page.evaluate((s) => [...document.querySelectorAll(s)].some((e) => e.getClientRects().length), sel)) break; } };
  await part("over", { home, rpc: { bold_flags_get: { bold_hemlage: true } } }, async (page) => {
    for (let i = 0; i < 16 && !(await page.evaluate(() => { window.BOLD_HEM.open({}); return !!document.getElementById("bh-ov"); })); i++) { await page.evaluate(() => window.BOLD.refresh()); await wait(page, 500); }
    await wait(page, 1200); await noToast(page); S.rpc.walk_timer_tick = { ...late, alerts: [{ ...late.alerts[0], due_at: iso(3), alert_at: iso(0.2), last_at: iso(6) }] };
    await ticks(page, OLD ? "#sheet-body .gw-112, #sheet:not([hidden]) #sheet-title" : "#pn-alarm .al-card"); await wait(page, 1200); await shot(page, "17-alarm-over-a-screen");
  });
  await part("ask", { home }, async (page) => {
    S.rpc.walk_poll = { v: 1, now: new Date().toISOString(), mine: { id: 9, live: true, n: 3, watching: 2, ends_at: iso(-100), started_at: iso(20), group_id: G }, watching: [] };
    S.rpc.walk_timer_tick = () => ({ v: 1, now: new Date().toISOString(), mine: { walk_id: 9, minutes: 20, due_at: iso(0.1), reminded_at: new Date(Date.now() - 4000).toISOString(), alert_at: null, now: new Date().toISOString() }, alerts: [], push: [9] });
    await page.evaluate(() => { window.HEMFOLJ.onPoll(); }); await wait(page, 900); await ticks(page, "#pn-alarm .al-card, .gw-ov"); await wait(page, 900); await noToast(page); await shot(page, "18-are-you-home");
  });
  // Kompisvakt
  await part("care", {}, async (page) => {
    await page.evaluate(() => window.AFTER.hudClick("afmed")); await wait(page, 900); await noToast(page); await shot(page, "19-kompisvakt"); if (OLD) return;
    await click(page, "#sheet-body .ca-no"); await wait(page, 500); await shot(page, "20-kompisvakt-no"); await click(page, "#sheet-body .ca-b:not(.ca-no)"); await wait(page, 500); await shot(page, "21-kompisvakt-yes");
  });
  // the Ute chip asks "Hemma?": out tonight, 01:32, not at a bar
  await part("chip", { home, geo: { latitude: 60.1562, longitude: 15.1795, accuracy: 12 } }, async (page) => { await wait(page, 16000); await page.evaluate(() => window.PNIKV.paint()); await wait(page, 600); await noToast(page); await shot(page, "01b-map-chip"); });
  // a small phone (360 x 640), for my own eyes
  if (!OLD) {
    const vp = { width: 360, height: 640 };
    await part("small", { vp }, async (page) => { await friend(page, "60.14890,15.18010"); await shot(page, "x1-small-friend"); await page.evaluate(() => { const c = document.querySelector("#pn-alarm .al-card"); c.scrollTop = 9999; }); await wait(page, 300); await shot(page, "x1b-small-friend-end"); });
    await part("smallcare", { vp }, async (page) => { await page.evaluate(() => window.AFTER.hudClick("afmed")); await wait(page, 900); await noToast(page); await click(page, "#sheet-body .ca-no"); await wait(page, 500); await shot(page, "x2-small-care-no"); });
    await part("smallask", { vp, home }, async (page) => {
      S.rpc.walk_poll = { v: 1, now: new Date().toISOString(), mine: { id: 9, live: true, n: 3, watching: 2, ends_at: iso(-100), started_at: iso(20), group_id: G }, watching: [] };
      S.rpc.walk_timer_tick = () => ({ v: 1, now: new Date().toISOString(), mine: { walk_id: 9, minutes: 20, due_at: iso(0.1), reminded_at: new Date(Date.now() - 4000).toISOString(), alert_at: null, now: new Date().toISOString() }, alerts: [], push: [9] });
      await page.evaluate(() => { window.HEMFOLJ.onPoll(); }); await wait(page, 900); await ticks(page, "#pn-alarm .al-card"); await wait(page, 900); await shot(page, "x3-small-ask"); });
  }
  // a rough place of the friend that walks home
  await part("rough", { home }, async (page) => {
    S.rpc.walk_poll = { v: 1, now: new Date().toISOString(), mine: null, watching: [{ id: 12, name: "Lisa", live: true, lat: 60.14971, lng: 15.18263, acc: 400, age_s: 5, pos_at: iso(0), home_lat: 60.146, home_lng: 15.175, ends_at: iso(-60), started_at: iso(10), group_name: "Gänget" }] };
    await page.evaluate(() => window.HEMFOLJ.openWalkLink(12)); await wait(page, 3500); await noToast(page); await shot(page, "22-walk-rough-place");
  });
  await b.close();
})().catch((e) => { console.error("CRASH", e); process.exit(1); });
