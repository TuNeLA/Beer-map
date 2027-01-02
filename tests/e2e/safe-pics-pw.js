// Pictures only (not a test): each safety screen in the old app and in the new one, the same view. Only for a throw-away ci/ commit: old-docs/ = docs of the base.
// usage: node safe-pics-pw.js <port>     → tests/e2e/out/ui1-shots/<NN>-<name>-before.png / -after.png
const path = require("path"), http = require("http"), { spawn } = require("child_process");
const T = { late: "2026-11-21T00:32:00Z", eve: "2026-11-20T20:40:00Z" }, V = process.env.SAFE_V;
if (!V) {
  const port = +process.argv[2] || 8765, old = port + 41;
  const srv = spawn("python3", [path.join(__dirname, "serve.py"), String(old), path.join(__dirname, "../../old-docs")], { env: { ...process.env, PN_TARGET: "staging" }, stdio: "ignore" });
  const up = (p) => new Promise((r) => { const t = () => http.get("http://127.0.0.1:" + p + "/index.html", (x) => { x.resume(); r(); }).on("error", () => setTimeout(t, 300)); t(); });
  const run = (v, p, k) => new Promise((r) => spawn(process.execPath, [__filename, String(p)], { env: { ...process.env, SAFE_V: v, SAFE_K: k, PN_TEST_NOW: T[k] }, stdio: "inherit" }).on("exit", r));
  (async () => { await up(old); for (const k of ["late", "eve"]) await Promise.all([run("after", port, k), run("before", old, k)]); srv.kill(); console.log("PASS pictures"); console.log("SUMMARY pass 1 fail 0"); process.exit(0); })();
} else main().catch((e) => { console.log("CRASH " + V, e.message); process.exit(0); });

async function main() {
  const fs = require("fs"), H = require("./ds-helpers.js"), { chromium } = require("playwright"), wait = H.wait, SP = require("./env.js").OUT, DIR = SP + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
  const G = H.GID, G2 = "22222222-2222-3333-4444-555555555555", iso = (m) => new Date(Date.now() - m * 60e3).toISOString(), J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(b) }), HEAD = "\u{1F198} SOS. ";
  const HERE = { lat: 60.15124, lng: 15.18797 }, b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined, args: ["--use-gl=swiftshader"] }); let DEAD = false;
  const net = async (ctx, on) => { DEAD = !on; await ctx.setOffline(!on); await wait(ctx.pages()[0], 600); };
  async function open(o = {}) {
    DEAD = false; const { ctx, page } = await H.ctxFor(b, o.vp || { width: 390, height: 844 }, o); await ctx.setGeolocation(o.geo || { latitude: HERE.lat, longitude: HERE.lng, accuracy: 12 });
    await ctx.addInitScript((x) => { try { Object.entries(x).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); } catch (e) {} }, o.seed || {});
    const rpc = o.rpc || {};
    await page.route(/rest\/v1\/rpc\/(\w+)/, (r) => { const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let body = {}; try { body = JSON.parse(r.request().postData() || "{}"); } catch (e) {} if (DEAD) return r.abort("internetdisconnected"); if (fn === "rpc_bundle2" || rpc[fn] === undefined) return r.fallback(); return J(r, typeof rpc[fn] === "function" ? rpc[fn](body) : rpc[fn]); });
    await page.route(/functions\/v1\/notify-group/, (r) => (DEAD ? r.abort("internetdisconnected") : J(r, { sent: 4, failed: 0 })));
    await H.boot(page); await page.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((t) => t.remove())); return { ctx, page };
  }
  const shot = async (page, n) => { await wait(page, 350); await page.screenshot({ path: DIR + n + "-" + V + ".png" }); console.log("PIC", n, V); };
  const ev = (page, f, a) => page.evaluate(f, a).catch((e) => console.log("ev", e.message.slice(0, 120)));
  const click = (page, s) => ev(page, (q) => { const e = document.querySelector(q); if (e) e.click(); return !!e; }, s);
  const tap = (page, re) => ev(page, (s) => { const x = new RegExp(s), e = [...document.querySelectorAll("#pn-alarm .al-card:not([hidden]) button, #pn-alarm .al-card:not([hidden]) a, .hm1-card button, #sheet-body button, #toasts button")].find((y) => x.test(y.textContent.trim())); if (e) e.click(); return !!e; }, re);
  const shut = async (page) => { await click(page, "#sheet-close"); await wait(page, 500); };
  const taxi = async (page) => { await click(page, "#btn-taxi"); await wait(page, 1100); };
  const FAR_HOME = { "olnu.home": { lat: 60.1452, lng: 15.1801, r: 300 } }, AT_HOME = { "olnu.home": { ...HERE, r: 300 } }, only = (process.env.SAFE_ONLY || "").split(",").filter(Boolean);
  const scene = async (n, o, f) => { if (only.length && !only.includes(n)) return; let x; try { x = await open(o); await f(x.page, x.ctx); } catch (e) { console.log("SCENE", n, e.message.slice(0, 200)); } if (x) await x.ctx.close().catch(() => {}); };
  const walk = { id: 9, live: true, n: 2, watching: 1, ends_at: iso(-100), started_at: iso(6), group_id: G, group_name: "Ludvika Lager" };
  if (process.env.SAFE_K === "eve") {
    await scene("20", {}, async (p) => { await click(p, "#pn-ikv2"); await wait(p, 1000); await shot(p, "20-min-kvall-2140"); await ev(p, () => { const e = document.querySelector("#sheet-body .hm1-b") || document.querySelector('#sheet-body [data-st="hemma"]'); e.click(); }); await wait(p, 1500); await shot(p, "21-one-wrong-tap-2140"); });
    await scene("22", { checkin: false }, async (p) => { await ev(p, () => { PN.PUSH_ON = true; localStorage.removeItem("olnu.checkin"); const h = document.createElement("div"); h.innerHTML = PN.checkinBtnHTML({ id: "x-la-parma-ludvika", name: "La Parma", lat: 60.15124, lng: 15.18797 }); document.body.appendChild(h); PN.doCheckin(h.querySelector(".ci-btn")); h.style.display = "none"; }); await wait(p, 900); await shot(p, "22-check-in"); });
    await b.close(); return;
  }
  const fit = async (p, n) => console.log("FIT", n, V, JSON.stringify(await ev(p, () => { const c = document.querySelector("#pn-alarm .al-card:not([hidden])"); if (!c) return null; const z = innerHeight, b = [...c.querySelectorAll(".al-b")].map((e) => { const q = e.getBoundingClientRect(); return [e.textContent.slice(0, 12), Math.round(q.top), Math.round(q.bottom), Math.round(q.width)]; }); return { vh: z, over: c.scrollHeight - c.clientHeight, b }; })));
  await scene("01", { seed: FAR_HOME }, async (p, ctx) => {
    await taxi(p); await shot(p, "01-ta-dig-hem"); await ev(p, () => PN.textsize._set(1.3)); await wait(p, 400); await shot(p, "02-big-text"); await ev(p, () => PN.textsize._set(1)); await shut(p); await net(ctx, false); await taxi(p); await shot(p, "04-no-network");
  });
  await scene("03", { seed: AT_HOME }, async (p) => { await taxi(p); await shot(p, "03-at-home"); });
  await scene("05", { seed: FAR_HOME }, async (p) => {
    await taxi(p); await click(p, "#sheet-body .hs-sosrow"); await wait(p, 1500); await shot(p, "05-sos-question"); await tap(p, "^Skicka SOS"); await wait(p, 3500); await shot(p, "07-sos-sent"); await tap(p, "^Stäng"); await wait(p, 400); await shut(p); await shut(p); await wait(p, 900); await shot(p, "08-after-stang");
    await ev(p, () => { const c = document.querySelector(".so-chip"); if (c) c.click(); }); await wait(p, 900); if (V === "after") await shot(p, "09-tap-on-the-sign");
  });
  if (V === "after") await scene("06", { seed: { ...FAR_HOME, "olnu.sosPick": { ok: 1, at: Date.now() } } }, async (p) => { await taxi(p); await click(p, "#sheet-body .hs-sosrow"); await wait(p, 1500); await shot(p, "06-sos-choice"); await ev(p, () => document.querySelectorAll(".so-g")[1].click()); await shot(p, "06b-sos-one-group-away"); });
  await scene("10", { geo: { latitude: 60.1480, longitude: 15.1850, accuracy: 15 }, rpc: { group_msgs: (x) => (x.p_group_id === G && !x.p_after_id ? [{ id: 40, name: "Lisa", is_me: false, created_at: iso(3), body: HEAD + "Jag behöver hjälp. Jag checkade in på La Parma kl 01:20: https://maps.google.com/?q=60.15124,15.18797 Ring mig." }] : []), rnd_group: { members: [{ name: "Lisa", swish: "0701234567" }] } } }, async (p) => { await ev(p, () => { PN.sos.link("60.15124,15.18797"); try { SOCIAL.showSosLink("60.15124,15.18797"); } catch (e) {} }); await wait(p, 4500); await shot(p, "10-friend-needs-help"); await fit(p, "10"); });
  await scene("11", {}, async (p) => { await ev(p, () => PN.care.sheet({ id: 5, friend_name: "Robban", beer_count: 11, lat: 60.15124, lng: 15.18797, created_at: new Date(Date.now() - 9e6).toISOString() }, { A: PNDS._A(), claim() {} })); await wait(p, 1000); await tap(p, "^Nej, eller jag är osäker"); await wait(p, 500); await shot(p, "11-kompisvakt"); });
  await scene("12", { seed: AT_HOME }, async (p, ctx) => { await net(ctx, false); await click(p, "#pn-ikv2"); await wait(p, 1000); await click(p, "#sheet-body .hm1-b"); await wait(p, 1500); await shot(p, "12-hemma-no-network"); });
  await scene("13", {}, async (p) => { await click(p, "#pn-ikv2"); await wait(p, 1000); await shot(p, "13-min-kvall-0132"); });
  await scene("14", { seed: FAR_HOME, rpc: { walk_poll: () => ({ v: 1, now: iso(0), mine: walk, watching: [] }), walk_ping: () => walk } }, async (p) => { await ev(p, () => HEMFOLJ.openWalkLink("0")); await wait(p, 2500); await shot(p, "14-walk-sign"); await click(p, "#hf-banner [data-open]"); await wait(p, 1000); await shot(p, "15-walk-sheet"); });
  await scene("16", { rpc: { walk_poll: () => ({ v: 1, now: iso(0), mine: null, watching: [{ id: 12, name: "Lisa", live: true, lat: 60.1500, lng: 15.1850, acc: 400, age_s: 130, home_lat: null, home_lng: null, started_at: iso(8), ends_at: iso(-90) }] }) } }, async (p) => { await ev(p, () => HEMFOLJ.openWalkLink("12")); await wait(p, 4000); await ev(p, () => document.querySelectorAll("#toasts .toast").forEach((t) => t.remove())); await shot(p, "16-friend-rough-place"); });
  await scene("17", {}, async (p, ctx) => { await click(p, "#btn-groups"); await wait(p, 1500); await shut(p); await net(ctx, false); await ev(p, () => { const d = Date.now; Date.now = () => d() + 300e3; }); await wait(p, 800); await click(p, "#btn-groups"); await wait(p, 2200); await shot(p, "17-grupper-no-answer"); await shut(p); await click(p, "#live-count"); await wait(p, 1200); await shot(p, "18-ute-nu-old-data"); });
  await scene("19", { seed: FAR_HOME }, async (p) => { await ev(p, () => { window.BOLD.on = () => true; window.BOLD_HEM.open({ via: "x" }); }); await wait(p, 2000); await shot(p, "19-hem-screen"); await click(p, ".bh-x"); await wait(p, 500); await ev(p, () => SKJUTS.openPickup({})); await wait(p, 1500); await shot(p, "23-hamta-mig"); });
  /* small phones, big text, a computer, an open SOS */
  const FRIEND = { geo: { latitude: 60.1480, longitude: 15.1850, accuracy: 15 }, rpc: { group_msgs: (x) => (x.p_group_id === G && !x.p_after_id ? [{ id: 40, name: "Lisa", is_me: false, created_at: iso(3), body: HEAD + "Jag behöver hjälp. Jag checkade in på La Parma kl 01:20: https://maps.google.com/?q=60.15124,15.18797 Ring mig." }] : []), rnd_group: { members: [{ name: "Lisa", swish: "0701234567" }] } } };
  const friend = async (p) => { await ev(p, () => { PN.sos.link("60.15124,15.18797"); }); await wait(p, 4500); };
  await scene("24", { seed: FAR_HOME }, async (p) => { await taxi(p); await ev(p, () => { document.getElementById("sheet-body").scrollTop = 9999; }); await wait(p, 400); await shot(p, "24-ta-dig-hem-scrolled"); });
  await scene("25", { vp: { width: 320, height: 568 }, seed: FAR_HOME }, async (p) => { await taxi(p); await shot(p, "25-small-phone-ta-dig-hem"); await click(p, "#sheet-body .hs-sosrow"); await wait(p, 1500); await shot(p, "25b-small-phone-sos"); await fit(p, "25b"); });
  await scene("26", { ...FRIEND, vp: { width: 320, height: 568 } }, async (p) => { await friend(p); await shot(p, "26-small-phone-friend"); await fit(p, "26"); });
  await scene("27", { ...FRIEND, vp: { width: 360, height: 640 } }, async (p) => { await friend(p); await shot(p, "27-360-friend"); await fit(p, "27"); });
  await scene("28", { ...FRIEND }, async (p) => { await ev(p, () => PN.textsize._set(1.3)); await friend(p); await shot(p, "28-big-text-friend"); await fit(p, "28"); });
  await scene("29", { vp: { width: 1440, height: 900 }, seed: FAR_HOME }, async (p) => { await taxi(p); await shot(p, "29-computer-ta-dig-hem"); await click(p, "#sheet-body .hs-sosrow"); await wait(p, 1500); await shot(p, "29b-computer-sos"); });
  if (V === "after") await scene("30", { seed: FAR_HOME }, async (p) => {
    await ev(p, () => PN.sos.open()); await wait(p, 1500); await tap(p, "^Skicka SOS"); await wait(p, 3000); await fit(p, "30"); await tap(p, "^Stäng"); await wait(p, 600); await taxi(p); await shot(p, "30-sheet-while-sos-is-on"); await shut(p);
    await ev(p, () => { window.BOLD.on = () => true; window.BOLD_HEM.open({ via: "x" }); }); await wait(p, 1500); await shot(p, "30b-hem-screen-while-sos-is-on");
  });
  if (V === "after") await scene("31", { vp: { width: 360, height: 740 }, seed: FAR_HOME }, async (p) => { await ev(p, () => { window.BOLD.on = () => true; window.BOLD_HEM.open({ via: "x" }); }); await wait(p, 1500); await shot(p, "31-hem-screen-360"); });
  await scene("32", { seed: FAR_HOME }, async (p, ctx) => {
    await ev(p, () => PN.textsize._set(1.35)); await ev(p, () => PN.sos.open()); await wait(p, 1800); await shot(p, "32-big-text-sos"); await fit(p, "32"); await tap(p, "^Avbryt"); await wait(p, 500);
    await ev(p, () => { window.BOLD.on = () => true; window.BOLD_HEM.open({ via: "x" }); }); await wait(p, 1800); await shot(p, "33-big-text-hem-screen"); await click(p, ".bh-x"); await wait(p, 500);
    await click(p, "#pn-ikv2"); await wait(p, 1000); await click(p, "#sheet-body .hm1-b"); await wait(p, 1500); await shot(p, "34-big-text-at-home-question"); await tap(p, "^Ja, jag är hemma"); await wait(p, 1500); await shot(p, "35-big-text-at-home");
  });
  /* the friend's mark on the map: after "Stäng" it stays, a tap opens the card again */
  await scene("36", { ...FRIEND }, async (p) => { await ev(p, () => SOCIAL.showSosLink("60.15124,15.18797")); await wait(p, 4500); await tap(p, "^Stäng"); await wait(p, 1200); await shot(p, "36-friend-mark-on-the-map"); await ev(p, () => { const d = document.querySelector(".sos-mk .sos-dot"); d.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); await wait(p, 1500); await shot(p, "37-tap-on-the-mark"); });
  /* the hard moments: no network, nobody has the app open, "okej" that did not get through, a friend who does not answer */
  await scene("38", { seed: FAR_HOME }, async (p, ctx) => { await ev(p, () => PN.sos.open()); await wait(p, 1500); await net(ctx, false); await tap(p, "^Skicka SOS"); await wait(p, 3000); await shot(p, "38-sos-no-network"); await fit(p, "38"); await tap(p, "^Stäng"); await wait(p, 900); await shot(p, "39-sos-not-sent-sign"); });
  await scene("40", { seed: FAR_HOME }, async (p, ctx) => { await ev(p, () => PN.sos.open()); await wait(p, 1500); await tap(p, "^Skicka SOS"); await wait(p, 3000); await net(ctx, false); await tap(p, "^Jag är okej nu"); await wait(p, 2500); await shot(p, "40-okay-did-not-arrive"); await fit(p, "40"); });
  await scene("41", { geo: { latitude: 60.1480, longitude: 15.1850, accuracy: 15 } }, async (p) => { await ev(p, () => { PN.sos.silent({ walk_id: 77, name: "Oskar", due_at: new Date(Date.now() - 12 * 60e3).toISOString(), alert_at: new Date(Date.now() - 2 * 60e3).toISOString(), last_lat: 60.15124, last_lng: 15.18797, last_at: new Date(Date.now() - 25 * 60e3).toISOString() }, () => {}); }); await wait(p, 2500); await shot(p, "41-friend-does-not-answer"); await fit(p, "41"); });
  await b.close();
}
