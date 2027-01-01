// lane profile (owner 13 Dec 2026): "When I click on someone, I want to see their profile". ONE person page (js/profilecard.js,
// a sheet with the header ‹ back) from every place a person shows, and the privacy levels of person_profile (0539).
// Old code: every entry check FAILS (the Vänner row opened nothing, chat / Folk här opened a small overlay card and not a page,
// no "Visa profil" on a named map pin, no profile from Inkorg or my top-list row).
// Mocked Supabase (ds-helpers + fixtures/rpc.js; person_profile is routed here). Usage: node profile-pw.js <port> [wk] [shots]
//   wk = WebKit (iPhone engine) at 428x926 (iPhone 13 Pro Max) · shots = save the contact-sheet pictures (PROFILE_SHOTS=<dir>)
const { ctxFor, boot, wait } = require("./ds-helpers.js");
const pw = require("playwright");
const RPCF = require("./fixtures/rpc.js");
const WK = process.argv[3] === "wk", SHOTS = process.env.PROFILE_SHOTS || "";
const GID = RPCF.GID, DM = RPCF.DM_GID;
const J = (r, b, st) => r.fulfill({ status: st || 200, contentType: "application/json", body: JSON.stringify(b) });
const iso = (m) => new Date(Date.now() - m * 60e3).toISOString();
let pass = 0, fail = 0;
const ok = (m, c, x) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + (WK ? "[wk] " : "") + m, c || x === undefined ? "" : JSON.stringify(x).slice(0, 600)); };

const G2 = [{ id: GID, name: "Ludvika Lager" }];
const FRIEND = (name, key, fid) => ({ v: 1, known: true, name, key, fr: "friend", fid, add: null, groups: G2, dm: true, find_key: "f" + fid, seed: "0b77aa10", a: null, r: 9, md: ["m10", "stammis"] });
// Who is who on this mocked night (the server decides the level; the client shows only what it gets).
function person(b, rec) {
  const k = b.p_k || "", key = b.p_key || "", fid = b.p_fid, pin = b.p_pin ? rec.pins[b.p_pin] : null;
  if (rec.old) return { code: "PGRST202", message: "Could not find the function public.person_profile" };
  if (k === RPCF.ME_K) return { v: 1, me: true, name: "Anton", seed: "5e3a91c2", a: null, r: 12, md: ["m10"] };
  if (k === "cccccccccccc" || key === "ik-lisa" || fid === 11 || pin === "Lisa") return FRIEND("Lisa", "ik-lisa", 11);
  if (k === "bbbbbbbbbbbb" || pin === "Oskar") return rec.oskarFriend ? FRIEND("Oskar", "ik-oskar", 12) :
    { v: 1, known: true, name: "Oskar", key: "ik-oskar", fr: "none", fid: null, add: { g: GID, k: "bbbbbbbbbbbb" }, groups: G2, dm: true, find_key: "g" + GID + ":bbbbbbbbbbbb", seed: "11aa22bb", a: null, r: 6, md: [] };
  if (k === "dddddddddddd") return { v: 1, blocked: true, bid: "ab51222894134663", name: "Nisse" };
  if (k === "eeeeeeeeeeee") return { v: 1, known: false, name: "Ida", seed: "77aa0011", a: null, r: 2, dm: true };
  if (fid === 5) return { v: 1, known: true, name: "Kalle", key: "ik-kalle", fr: "in", fid: 5, add: null, groups: [], dm: false, find_key: null, seed: "3344aa55", a: null, r: 4, md: [] };
  if (pin === "Robban") return { v: 1, known: true, name: "Robban", key: "ik-robban", fr: "friend", fid: 14, add: null, groups: [], dm: true, find_key: "f14", seed: "99bb11cc", a: null, r: 15, md: ["kung"] };
  return { code: "P0001", message: "invalid_target" };
}
const dmT = () => Object.assign(RPCF.dmThread(DM), { friends: false, last_id: 501, last_body: "Hej", last_at: iso(30), last_me: false, unread: 0, at: iso(30), out: true, now: new Date().toISOString() });
async function server(page, rec) {
  await page.route(/rest\/v1\/rpc\/(person_profile|friend_request|friend_answer|friend_remove|unblock_user|beerlib_favs_for|my_friends|friend_list|my_inbox|avatars_for|my_dms|dm_seen|group_keep_history|set_group_keep_history|group_now|group_msgs|group_photos|group_voices|msg_reacts|dm_friend_state)\b/, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1];
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    rec.calls.push([fn, b]);
    switch (fn) {
      case "person_profile": { const d = person(b, rec); return d.code ? J(r, d, d.code === "PGRST202" ? 404 : 400) : J(r, d); }
      case "friend_request": return J(r, { id: 31, status: "pending", name: "Oskar", already: false, auto: false });
      case "friend_answer": return J(r, { id: 5, status: "accepted", name: "Kalle" });
      case "friend_remove": return J(r, { ok: true });
      case "unblock_user": return J(r, { ok: true });
      case "beerlib_favs_for": return J(r, []);
      case "my_friends": return J(r, { code: "K7Q2MXA", incoming: [], outgoing: [], friends: [{ id: 11, key: "f11", name: "Lisa", out: true, home_town: "Ludvika" }, { id: 12, key: "f12", name: "Oskar", out: false }] });
      case "friend_list": return J(r, { v: 1, groups: G2, people: [{ key: "ik-lisa", friend_id: 11, name: "Lisa", out: true, friend: true, groups: G2, find_key: "f11" },
        { key: "ik-oskar", friend_id: 12, name: "Oskar", out: false, friend: true, groups: G2, find_key: "f12" }] });
      case "my_inbox": return J(r, { v: 1, now: new Date().toISOString(), items: [{ k: "friend:5", type: "friend", id: 5, name: "Kalle", home_town: null, at: iso(3) }] });
      case "my_dms": return J(r, { v: 1, now: new Date().toISOString(), unread: 0, threads: [dmT()] });
      case "dm_seen": return J(r, dmT());
      case "group_keep_history": case "set_group_keep_history": case "group_now": return b.p_group_id === DM ? J(r, { code: "P0001", message: "not_member" }, 400) : r.fallback();
      case "group_msgs": return b.p_group_id === DM ? J(r, b.p_after_id ? [] : [{ id: 501, name: "Ida", body: "Hej", created_at: iso(30), is_me: false }]) : r.fallback();
      case "group_photos": case "group_voices": case "msg_reacts": return b.p_group_id === DM ? J(r, []) : r.fallback();
      case "dm_friend_state": return J(r, { v: 1, dm: true, states: [{ k: "eeeeeeeeeeee", name: "Ida", s: "none" }] });
      case "avatars_for": if (b.p_group_id === DM) return J(r, { v: 1, people: [{ k: "me", name: "Anton", is_me: true }, { k: "eeeeeeeeeeee", name: "Ida", is_me: false }] }); return r.fallback();
    }
    return r.fallback();
  });
}
// The profile page on screen: what the user sees (state, name, the parts that show).
const prof = (page) => page.evaluate(() => {
  const s = document.getElementById("sheet"), pg = s && !s.hidden ? document.querySelector("#sheet-body .pc-page") : null;
  const vis = (sel) => { const e = pg && pg.querySelector(sel); return !!(e && e.getClientRects().length); };
  return { page: !!pg, overlay: !!document.querySelector(".pc-ov"), state: pg ? pg.getAttribute("data-pc") : null,
    name: pg ? (pg.querySelector(".pc-name") || {}).textContent : "", title: (document.getElementById("sheet-title") || {}).textContent || "",
    text: pg ? pg.innerText.replace(/\s+/g, " ") : "", avSvg: !!(pg && pg.querySelector(".pc-av > svg, .fc-her > svg")), face: !!(pg && pg.querySelector(".pc-av > svg, .fc-her > svg, .fc-her .fc-ini")), rank: vis(".pc-rank"), medals: vis(".pc-medals .rb, .pc-medals .uni-ribbon"),
    groups: vis(".pc-groups"), add: vis(".pc-add"), chipOk: vis(".pc-chip.ok"), skal: vis(".fc-skal:not(.fc-talk)"), come: vis(".fc-come"), wait: vis(".pc-chip.wait"), dm: vis(".pc-dm"), inv: vis(".pc-inv"), find: vis(".pc-find"),
    more: vis(".pc-more-b"), edit: vis(".pc-edit"), unblock: vis(".pc-unblock"), back: !!(document.getElementById("pn-back") && !document.getElementById("pn-back").hidden) };
});
const waitPage = (page, st) => page.waitForFunction((st) => { const p = document.querySelector("#sheet-body .pc-page"); return p && (!st || p.getAttribute("data-pc") === st) && !p.hasAttribute("aria-busy"); }, st || null, { timeout: 12000 }).catch(() => {});
// close the sheet / popup and let SHEETNAV's history unwind land (it would close the next popup or sheet otherwise)
const closeAll = async (page) => { await page.evaluate(() => { try { if (window.PN && PN.closeSheet) PN.closeSheet(); } catch (e) {} try { window.__map.closePopup(); } catch (e) {} }); await wait(page, 700); };
const clickJS = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);
// lane card (1 Jan 2027, R4 6.1): a friend who is OUT opens as a small card with the three answers; the rest waits behind "Visa hela profilen"
const wholeProfile = (page) => page.evaluate(() => { const b = document.querySelector("#sheet-body .fc-more[aria-expanded='false']"); if (b) b.click(); return !!b; });
const shot = async (page, name) => { if (!SHOTS) return; await wait(page, 500); await page.evaluate(() => document.querySelectorAll("#toasts .toast").forEach((t) => t.remove())).catch(() => {});
  await page.screenshot({ path: SHOTS + "/" + (WK ? "wk-" : "") + name + ".png" }); };

(async () => {
  const browser = WK ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: require("./env.js").CHROME, args: ["--ignore-certificate-errors"] });
  const vps = WK ? [{ width: 428, height: 926 }] : [{ width: 390, height: 844 }, { width: 360, height: 740 }];
  for (const vp of vps) {
    const P = vp.width + ":";
    const { ctx, page } = await ctxFor(browser, vp, WK ? { ua: "ios" } : {});
    const errs = []; page.on("pageerror", (e) => errs.push(e.message));
    const rec = { calls: [], pins: {} };
    await server(page, rec);
    await boot(page);
    rec.pins = await page.evaluate(() => { const o = {}; (window.SAFETY && window.SAFETY._beers ? window.SAFETY._beers() : []).forEach((b) => { if (b.friend_name) o[String(b.id)] = b.friend_name; }); return o; });
    const calls = (fn) => rec.calls.filter((c) => c[0] === fn);

    // ---------- 1. Vänner: a tap on the friend's name (owner: "I click on him, his name, his picture — it doesn't open a profile") ----------
    await page.click("#btn-groups"); await wait(page, 900);
    await page.evaluate(() => { const b = document.querySelector('.inv-tabs button[data-t="f"]'); if (b) b.click(); });
    await page.waitForSelector("#sheet-body .nr-flist > .nr-frow .nr-fmain", { timeout: 15000 }).catch(() => {});
    await wait(page, 1200);
    await page.evaluate(() => { const r = [...document.querySelectorAll("#sheet-body .nr-frow")].find((x) => /Lisa/.test(x.textContent)); const m = r && r.querySelector(".nr-fmain"); if (m) m.click(); });
    await waitPage(page);
    let p = await prof(page);
    ok(P + " Vänner: Lisa is out: the first thing is the answers (Skål, Jag kommer, Skriv), no scroll (lane card)", p.skal && p.come && p.dm && !p.rank, p);
    await wholeProfile(page); await wait(page, 500); p = await prof(page);
    ok(P + " Vänner: a tap on the name opens the profile page (a sheet, not a small overlay)", p.page && !p.overlay && /Lisa/.test(p.name), p);
    const pp = calls("person_profile").pop();
    ok(P + " Vänner: the page asks person_profile with the friend key (friend_list) or the friendship id", !!pp && (pp[1].p_key === "ik-lisa" || pp[1].p_fid === 11), pp);
    ok(P + " friend: avatar + rank + medals + 'Vänner' chip + Skriv / Bjud in / Hitta + shared groups", p.state === "friend" && p.face && p.rank && p.medals && p.chipOk && !p.add && p.dm && p.inv && p.find && p.groups, p);
    ok(P + " friend: the header ‹ back shows (sheetnav level) and goes back to Vänner", p.back, p);
    await clickJS(page, "#pn-back"); await wait(page, 900);
    ok(P + " back: Vänner again", await page.evaluate(() => !!document.querySelector("#sheet-body .nr-flist") && !document.querySelector("#sheet-body .pc-page")));
    // the avatar too
    await page.waitForSelector("#sheet-body .nr-frow > .av", { timeout: 8000 }).catch(() => {});
    const avTap = await page.evaluate(() => { const r = [...document.querySelectorAll("#sheet-body .nr-frow")].find((x) => /Lisa/.test(x.textContent)); const a = r && r.querySelector(":scope > .av"); if (a) a.click(); return !!a; });
    await waitPage(page); p = await prof(page);
    ok(P + " Vänner: a tap on the avatar opens the profile too", avTap && p.page && /Lisa/.test(p.name), { avTap, p });
    await shot(page, "profile-friend-" + vp.width);
    // friend ⋯ → Ta bort vän → confirm → friend_remove with the friendship id
    await clickJS(page, "#sheet-body .pc-more-b"); await wait(page, 200);
    const menu = await page.evaluate(() => [...document.querySelectorAll("#sheet-body .pc-menu .pc-act")].map((b) => b.className.replace("pc-act ", "")));
    ok(P + " ⋯ menu: Ta bort vän, Anmäl, Blockera (+ Stäng)", ["pc-rm", "pc-report", "pc-block"].every((c) => menu.some((m) => m.indexOf(c) === 0)), menu);
    await clickJS(page, "#sheet-body .pc-menu .pc-rm"); await wait(page, 150);
    await clickJS(page, "#sheet-body .pc-rm-yes"); await wait(page, 700);
    ok(P + " Ta bort vän: friend_remove with the friendship id", calls("friend_remove").some((c) => c[1].p_id === 11), calls("friend_remove"));
    await closeAll(page); await wait(page, 500);

    // ---------- 2. Group members (Medlemmar): a member row = the profile ----------
    await page.click("#btn-groups"); await wait(page, 900);
    await page.evaluate(() => { const b = document.querySelector('.inv-tabs button[data-t="g"]'); if (b) b.click(); });
    await page.waitForSelector(".glist .gcard", { timeout: 15000 }).catch(() => {});
    await clickJS(page, ".glist .gcard");
    await page.waitForSelector("#sheet-body [data-gv]", { timeout: 15000 }).catch(() => {});
    await page.evaluate(() => { const w = document.querySelector("#sheet-body [data-gv]"); if (w && window.GPAGE) window.GPAGE.view(w, "info"); });
    await wait(page, 600);
    await page.evaluate(() => { const r = [...document.querySelectorAll("#sheet-body button, #sheet-body [role=button], #sheet-body summary, #sheet-body .gi, #sheet-body li")]
      .filter((e) => e.offsetParent && /Medlemmar/.test(e.textContent) && e.textContent.length < 60).pop(); if (r) r.click(); });
    await page.waitForSelector("#sheet-body .st-tap", { timeout: 12000 }).catch(() => {});
    await page.evaluate(() => { const r = [...document.querySelectorAll("#sheet-body .st-tap")].find((x) => /Oskar/.test(x.textContent)); if (r) r.click(); });
    await waitPage(page); await wholeProfile(page); await wait(page, 500); p = await prof(page);
    ok(P + " Medlemmar: a member row opens the profile page", p.page && /Oskar/.test(p.name), p);
    ok(P + " group mate, not a friend: ONE amber 'Lägg till vän' + Skriv / Bjud in / Hitta, no 'Vänner' chip", p.state === "known" && p.add && !p.chipOk && p.dm && p.inv && p.find, p);
    await clickJS(page, "#sheet-body .pc-add"); await wait(page, 700);
    const fr = calls("friend_request").pop(); p = await prof(page);
    ok(P + " Lägg till vän: friend_request with the shared group + member key, then 'Väntar på svar'", !!fr && fr[1].p_group_id === GID && fr[1].p_k === "bbbbbbbbbbbb" && p.wait && !p.add, { fr, p });
    await shot(page, "profile-groupmate-" + vp.width);
    await closeAll(page); await wait(page, 500);

    // ---------- 3. A chat: the DM header name (owner: "Same in a chat: I click on my friend ... I cannot see his profile") ----------
    await page.click("#btn-groups"); await wait(page, 900);
    await page.evaluate(() => { const b = document.querySelector('.inv-tabs button[data-t="f"]'); if (b) b.click(); });
    let dmRow = await page.waitForSelector(".dm-box .dm-row", { timeout: 15000 }).catch(() => null);
    if (!dmRow) { await closeAll(page); await page.click("#btn-groups"); await wait(page, 900);   // the DM list loads once per sheet open
      await page.evaluate(() => { const b = document.querySelector('.inv-tabs button[data-t="f"]'); if (b) b.click(); }); dmRow = await page.waitForSelector(".dm-box .dm-row", { timeout: 15000 }).catch(() => null); }
    if (dmRow) { await page.evaluate(() => document.querySelector(".dm-box .dm-row").click()); await page.waitForSelector(".dm-chead", { timeout: 8000 }).catch(() => null); }
    await wait(page, 1200);
    rec.calls.length = 0;
    await page.evaluate(() => { const b = document.querySelector(".dm-cwho b") || document.querySelector(".dm-cwho"); if (b) b.click(); });
    await waitPage(page); await wait(page, 600); p = await prof(page);
    ok(P + " chat: a tap on the name in the chat opens the profile page with ‹ back", !!dmRow && p.page && !p.overlay && /Ida/.test(p.name) && p.back, p);
    ok(P + " DM stranger: name + avatar + rank only (no groups, medals, Bjud in, Hitta, no Skriv inside the DM)", p.state === "stranger" && p.face && p.rank && !p.groups && !p.medals && !p.inv && !p.find && !p.dm, p);
    ok(P + " I-91 kept: the DM's own 'Lägg till vän' is on the page", await page.evaluate(() => !!document.querySelector("#sheet-body .pc-page .pc-friend .f2-add")));
    ok(P + " stranger: no favourite-beer read, no count, no town", calls("beerlib_favs_for").length === 0 && !/\d+ (öl|drycker|drinks)/.test(p.text) && !/Ludvika/.test(p.text), { favs: calls("beerlib_favs_for"), t: p.text });
    await shot(page, "profile-stranger-" + vp.width);
    await clickJS(page, "#pn-back"); await wait(page, 1000);
    ok(P + " chat: ‹ goes back to the chat", await page.evaluate(() => !!document.querySelector("#sheet-body .dm-chead") && !document.querySelector("#sheet-body .pc-page")));
    await closeAll(page); await wait(page, 500);

    // ---------- 5. Blocked by me: name + Häv blockering, nothing else ----------
    await page.evaluate((g) => window.PROFCARD.open({ g: { id: g, name: "Ludvika Lager" }, name: "Nisse", k: "dddddddddddd" }), GID);
    await waitPage(page); p = await prof(page);
    ok(P + " blocked: 'Häv blockering' only (no avatar, rank, medals, actions)", p.state === "blocked" && p.unblock && !p.avSvg && !p.rank && !p.medals && !p.dm && !p.add && !p.more, p);
    await shot(page, "profile-blocked-" + vp.width);
    await clickJS(page, "#sheet-body .pc-unblock"); await wait(page, 600);
    ok(P + " Häv blockering: unblock_user with the my_blocks id", calls("unblock_user").some((c) => c[1].p_id === "ab51222894134663"), calls("unblock_user"));
    await closeAll(page); await wait(page, 500);

    // ---------- 6. Me: the same page + Redigera ----------
    await page.evaluate((g) => window.PROFCARD.open({ g: { id: g, name: "Ludvika Lager" }, name: "Anton", k: "aaaaaaaaaaaa", is_me: true }), GID);
    await waitPage(page); p = await prof(page);
    ok(P + " me: the same page with Redigera, no friend button, no ⋯", p.state === "me" && p.edit && !p.add && !p.more && p.rank, p);
    await shot(page, "profile-me-" + vp.width);
    await closeAll(page); await wait(page, 500);

    if (!WK) {   // the WebKit run is for the iPhone pictures: the map and re-boot steps run in Chromium (CI)
    // ---------- 7. A named map pin: "Visa profil" in its popup ----------
    // a single named pin (the mock's named pins stand in bar / party stacks): give pin 1020 a name, as a friend at home
    const rob = await page.evaluate(() => { const b = window.SAFETY._beers().find((x) => !x.friend_name && !x.is_mine && x.id >= 1020); if (!b) return null; b.friend_name = "Robban"; return String(b.id); });
    rec.pins[rob] = "Robban";
    for (let i = 0; i < 3 && !(await page.$(".pc-pinbtn")); i++) {
      await page.evaluate((id) => { let m = null; window.__map.eachLayer((l) => { if (l.options && l.options.olnuB && String(l.options.olnuB.id) === id) m = l; }); if (m) m.openPopup(); }, rob);
      await page.waitForSelector(".pc-pinbtn", { timeout: 3000 }).catch(() => {});
    }
    const pinBtn = await clickJS(page, ".pc-pinbtn");
    await waitPage(page); p = await prof(page);
    ok(P + " map pin: 'Visa profil' opens the profile by the pin id", pinBtn && p.page && /Robban/.test(p.name) && calls("person_profile").some((c) => c[1].p_pin === rob), { pinBtn, p });
    await closeAll(page); await wait(page, 500);

    // ---------- 8. Folk här (bar card): the named face → Visa profil ----------
    rec.calls.length = 0;
    const lisaPin = Object.keys(rec.pins).find((id) => rec.pins[id] === "Lisa");
    const opened = await page.evaluate(() => { let m = null; window.__map.eachLayer((l) => { if (!m && l.options && /parma/i.test(JSON.stringify((l.options.olnuBar || l.options.bar || {}).name || "") + (l.options.olnuKey || ""))) m = l; }); if (m) { m.openPopup(); return true; } return false; });
    await page.waitForSelector(".pn-fh [data-fh]", { timeout: 6000 }).catch(() => {});
    const fh = await page.evaluate((id) => { const f = document.querySelector('.pn-fh [data-fh="' + id + '"]'); if (f) f.click(); return !!f; }, lisaPin);
    await wait(page, 300);
    await page.evaluate(() => { const r = [...document.querySelectorAll(".pn-fh-menu .pn-fh-mr")].find((x) => /Visa profil|Show profile/.test(x.textContent)); if (r) r.click(); });
    await waitPage(page); p = await prof(page);
    ok(P + " Folk här: 'Visa profil' opens the profile page by the pin", (fh && p.page && /Lisa/.test(p.name) && calls("person_profile").some((c) => c[1].p_pin === lisaPin)) || (!opened && !fh), { opened, fh, p, pp: calls("person_profile") });
    await closeAll(page); await wait(page, 500);

    // ---------- 9. Inkorg: a friend request → who is it? ----------
    await page.evaluate(() => window.INBOX && window.INBOX.open && window.INBOX.open());
    await page.waitForSelector("#sheet-body .ib-main", { timeout: 10000 }).catch(() => {});
    await page.evaluate(() => { const m = [...document.querySelectorAll("#sheet-body .ib-main")].find((x) => /Kalle/.test(x.textContent)); if (m) m.click(); });
    await waitPage(page); p = await prof(page);
    ok(P + " Inkorg: a tap on a friend request opens the profile; 'Acceptera vän' is the friend action", p.page && /Kalle/.test(p.name) && p.add && /Acceptera/.test(p.text), p);
    await clickJS(page, "#sheet-body .pc-add"); await wait(page, 600); p = await prof(page);
    ok(P + " Acceptera vän: friend_answer, then the 'Vänner' chip", calls("friend_answer").some((c) => c[1].p_id === 5 && c[1].p_accept === true) && p.chipOk, { fa: calls("friend_answer"), p });
    await closeAll(page); await wait(page, 500);

    // ---------- 10. Old server (no 0539): the page still opens with the old reads; a gone person = a calm line ----------
    rec.old = true;
    await page.evaluate((g) => window.PROFCARD.open({ g: { id: g, name: "Ludvika Lager" }, name: "Lisa", k: "cccccccccccc" }), GID);
    await waitPage(page); await wholeProfile(page); await wait(page, 400); p = await prof(page);
    ok(P + " old server: the page opens (legacy: Uniform och medaljer, Skriv, ⋯)", p.page && p.state === "legacy" && p.dm && p.more, p);
    await closeAll(page); await wait(page, 500);
    rec.old = false;
    await boot(page);
    await page.evaluate((g) => window.PROFCARD.open({ g: { id: g, name: "Ludvika Lager" }, name: "Vem", k: "ffffffffffff" }), GID);
    await waitPage(page); p = await prof(page);
    ok(P + " invalid_target (gone or blocked me): one calm line, no data", p.page && p.state === "gone" && !p.avSvg && !p.rank && !p.more, p);
    await closeAll(page); await wait(page, 300);

    // ---------- 11. My own top-list row ----------
    await page.evaluate(() => document.getElementById("btn-top").click()).catch(() => {});   /* sweepE: #btn-top hidden */ await page.waitForSelector("#sheet-body .bd-row.mine.bd-tap", { timeout: 8000 }).catch(() => {});
    const meRow = await clickJS(page, "#sheet-body .bd-row.mine.bd-tap");
    await waitPage(page); p = await prof(page);
    ok(P + " top list: my own row opens my profile", (meRow && p.page && p.state === "me") || !(await page.evaluate(() => !!document.querySelector("#sheet-body .bd-row.mine"))), { meRow, p });

    }
    // ---------- 12. Tap targets + no page errors ----------
    await page.evaluate((g) => window.PROFCARD.open({ g: { id: g, name: "Ludvika Lager" }, name: "Lisa", k: "cccccccccccc" }), GID);
    await waitPage(page);
    await wholeProfile(page); await wait(page, 500);
    const small = await page.evaluate(() => [...document.querySelectorAll("#sheet-body .pc-page button")].filter((b) => b.getClientRects().length).map((b) => { const r = b.getBoundingClientRect(); return { c: b.className, w: Math.round(r.width), h: Math.round(r.height) }; }).filter((x) => x.h < 43.5 || x.w < 43.5));
    ok(P + " every visible button on the page is at least 44 x 44 px", !small.length, small);
    const wide = await page.evaluate(() => { const p = document.querySelector("#sheet-body .pc-page"); return p ? p.scrollWidth - p.clientWidth : 0; });
    ok(P + " nothing wider than the screen", wide <= 1, wide);
    ok(P + " no page errors", !errs.length, errs);
    await ctx.close();
  }
  await browser.close();
  console.log(`\nprofile-pw: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
