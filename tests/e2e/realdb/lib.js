// The browser talks to the REAL database functions (R-62). One phone = one person. Every rest/v1/rpc call of the page goes to the
// local Postgres (pg.sh) as PostgREST does it: one transaction, role "authenticated", the person's id in the claims.
// The rest (sign-in, map tiles, storage) stays mocked by d2-helpers.js. The database clock = the page clock (fixed-clock.js).
"use strict";
const fs = require("fs"), { execFileSync } = require("child_process");
const h = require("../d2-helpers.js");
const { Pool, types } = require("pg");
for (const t of [1184, 1114, 1082, 114, 3802]) types.setTypeParser(t, (v) => (t === 114 || t === 3802 ? JSON.parse(v) : v));
types.setTypeParser(20, (v) => +v);
const PORT = +(process.env.RDB_PORT || 5477), DIR = process.env.RDB_DIR || "/var/tmp/pn-realdb", DB = "rdb_run", BASE = `http://127.0.0.1:${process.argv[2] || 8871}/`;
let pool = null, SIG = {};
const sql = async (q, a) => (await pool.query(q, a)).rows, one = async (q, a) => { const r = (await sql(q, a))[0]; return r ? Object.values(r)[0] : null; };
async function open() {
  const psql = (...a) => execFileSync("psql", ["-X", "-q", "-h", "127.0.0.1", "-p", String(PORT), "-U", "postgres", "-d", "postgres", ...a], { stdio: ["ignore", "ignore", "pipe"] });
  if (fs.existsSync(DIR + "/clock")) fs.writeFileSync(DIR + "/clock", `${global.__pnFixedClock.off < 0 ? "" : "+"}${Math.round(global.__pnFixedClock.off / 1000)}s\n`);
  const run = process.env.RDB_FRESH === "0" ? [] : ["-c", `drop database if exists ${DB} with (force)`, "-c", `create database ${DB} template rdb`];
  if (run.length) { try { psql(...run); } catch (e) { const p = new Pool({ host: "127.0.0.1", port: PORT, user: "postgres", database: "postgres", max: 1 }); await p.query(`drop database if exists ${DB} with (force)`); await p.query(`create database ${DB} template rdb`); await p.end(); } }   // no psql in the Playwright image
  pool = new Pool({ host: "127.0.0.1", port: PORT, user: "postgres", database: DB, max: 12 }); pool.on("error", () => {});
  const d = Math.abs(+(await one("select extract(epoch from clock_timestamp())")) * 1000 - Date.now());
  if (d > 60e3) throw new Error("the database clock is " + Math.round(d / 1000) + " s away from the page clock: start it with tests/e2e/realdb/pg.sh up");
}
async function sig(fn) {
  if (!SIG[fn]) SIG[fn] = (await sql(`select p.proretset s, p.prorettype::regtype::text rt, coalesce(p.proargnames,'{}') an,
    array(select format_type(t,null) from unnest(p.proargtypes) with ordinality x(t,i) order by i) at from pg_proc p where p.pronamespace='public'::regnamespace and p.proname=$1`, [fn]))
    .map((r) => { const T = {}; r.at.forEach((t, i) => { T[r.an[i]] = t; }); return { T, set: r.s || r.rt === "record" }; });
  return SIG[fn];
}
// → { status, body } as PostgREST answers
async function rpc(uid, fn, args) {
  args = args || {}; const ks = Object.keys(args), f = (await sig(fn)).find((s) => ks.every((k) => s.T[k]));
  if (!f) return { status: 404, body: { code: "PGRST202", message: "Could not find the function public." + fn + "(" + ks + ")" } };
  const vals = [], parts = ks.map((k) => { let v = args[k]; if (/^json/.test(f.T[k]) && v !== null) v = JSON.stringify(v); vals.push(v); return `"${k}" => $${vals.length}::${f.T[k]}`; });
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query(`select set_config('request.jwt.claims',$1,true), set_config('request.jwt.claim.sub',$2,true), set_config('request.headers','{"x-forwarded-for":"10.0.0.1"}',true)`, [JSON.stringify({ sub: uid, role: "authenticated", is_anonymous: true }), uid]);
    await c.query("set local role authenticated");
    const r = f.set ? await c.query(`select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) d from public."${fn}"(${parts}) x`, vals) : await c.query(`select to_jsonb(public."${fn}"(${parts})) d`, vals);
    await c.query("commit");
    return { status: 200, body: r.rows[0].d };
  } catch (e) { await c.query("rollback").catch(() => {}); return { status: 400, body: { code: e.code, message: e.message } }; }
  finally { c.release(); }
}
const T0 = process.hrtime.bigint(), log = (...a) => { if (process.env.RDB_LOG) console.log("  " + (Number(process.hrtime.bigint() - T0) / 1e9).toFixed(1) + "s", ...a); };
const must = async (p, fn, a) => { const r = await rpc(p.uid, fn, a); if (r.status !== 200) throw new Error(p.name + " " + fn + ": " + JSON.stringify(r.body)); return r.body; };
// a person with an 18+ answer and the terms, as after the intro
async function person(n, name) {
  const p = { uid: "62000000-0000-4000-8000-" + String(n).padStart(12, "0"), name };
  await sql("insert into auth.users (id,aud,role,is_anonymous,raw_user_meta_data) values ($1,'authenticated','authenticated',true,'{}') on conflict do nothing", [p.uid]);
  await must(p, "accept_terms", { p_ver: 1 }); await must(p, "set_age_ok", { p_birth_year: 1990, p_had_birthday: true });
  return p;
}
// refused = every real error the page got ("fn: message"): a flow fails when a call it needs is there
async function phone(browser, p, o = {}) {
  const { ctx, page } = await h.ctxFor(browser, { width: 390, height: 844 }, Object.assign({ noSW: true, checkin: false }, o));
  const at = o.at || [60.14997, 15.18679];
  await ctx.setGeolocation({ latitude: at[0], longitude: at[1], accuracy: 8 });
  await page.addInitScript(([n, u]) => { if (sessionStorage.getItem("rdb")) return; sessionStorage.setItem("rdb", "1");
    const L = localStorage, s = JSON.parse(L.getItem("olnu.auth")); s.user.id = u; const b = (x) => btoa(JSON.stringify(x)).replace(/=+$/, ""); s.access_token = b({ alg: "HS256", typ: "JWT" }) + "." + b({ sub: u, role: "authenticated", exp: s.expires_at, is_anonymous: true }) + ".sig";
    L.setItem("olnu.auth", JSON.stringify(s)); L.setItem("olnu.name", n); L.removeItem("olnu.night"); L.setItem("olnu.terms", "1"); }, [p.name, p.uid]);
  page.calls = []; page.refused = []; page.errs = [];
  page.on("pageerror", (e) => page.errs.push(e.message.slice(0, 200))); page.on("dialog", (d) => d.accept().catch(() => {}));
  await page.route(/rest\/v1\/rpc\/\w+/, async (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1]; let a = {}; try { a = JSON.parse(r.request().postData() || "{}"); } catch (e) {}
    const x = await rpc(p.uid, fn, a); page.calls.push(fn);
    if (x.status !== 200) page.refused.push(fn + ": " + x.body.message);
    else if ((fn === "pn_sync" || fn === "rpc_bundle2") && x.body) Object.entries(x.body.r || x.body).forEach(([k, v]) => { if (v && v.e) page.refused.push(k.split("|")[0] + ": " + v.e.message); });
    r.fulfill({ status: x.status, contentType: "application/json", body: JSON.stringify(x.body) }).catch(() => {});
  });
  log(p.name, "goto"); await page.goto(BASE + (o.q || ""), { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__map && window.PN && PN.s && PN.s.firstLoadDone, null, { timeout: 40000 }).catch((e) => { log("no first load", page.calls.slice(0, 30), page.refused, page.errs); throw e; }); log(p.name, "first load");
  await page.evaluate((c) => __map.setView(c, 15, { animate: false }), at); await page.waitForTimeout(4500);   // calm.js: no sheet in the first 4 s
  const see = (re, ms) => page.waitForFunction((s) => { const v = (e) => e && !e.hidden && e.getBoundingClientRect().height > 2; const sh = document.getElementById("sheet"); return new RegExp(s, "i").test((v(sh) ? sh.innerText : document.body.innerText)); }, re, { timeout: ms || 12000 }).then(() => true, () => false);
  const text = (n) => page.evaluate((n) => { const s = document.getElementById("sheet"); return (s && !s.hidden ? s : document.body).innerText.replace(/\s*\n+\s*/g, " | ").slice(0, n); }, n || 700);
  // tap the first visible button (in the sheet first) whose text or label matches
  const tap = async (re, o2 = {}) => {
    const end = Date.now() + (o2.ms || 8000);
    for (;;) {
      const t = await page.evaluate(([re, sel]) => { const R = new RegExp(re, "i"), ok = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && !e.disabled; };
        const all = [...document.querySelectorAll(sel || "button,a,[role=button],[role=tab],[role=radio]")].filter((e) => ok(e) && R.test((e.innerText || "") + " " + (e.getAttribute("aria-label") || "")));
        const e = all.find((x) => x.closest("#sheet")) || all[0]; document.querySelectorAll("[data-rt]").forEach((x) => x.removeAttribute("data-rt")); if (!e) return null; e.scrollIntoView({ block: "center" }); e.setAttribute("data-rt", "1"); return (e.innerText || e.getAttribute("aria-label") || "?").trim().slice(0, 60); }, [re, o2.sel]);
      if (t || Date.now() > end) log(p.name, "tap", re, "→", t); if (t) { await page.waitForTimeout(150); const done = await page.tap("[data-rt]", { timeout: 3000 }).then(() => true, () => false); if (done) { await page.waitForTimeout(o2.after || 900); return t; } }
      if (Date.now() > end) return null; await page.waitForTimeout(300);
    }
  };
  const type = (sel, v) => page.evaluate(([s, v]) => { const e = [...document.querySelectorAll(s)].find((x) => x.getBoundingClientRect().height > 2); if (!e) return false; e.focus(); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); return true; }, [sel, v]);
  const close = async () => { await page.evaluate(() => { const s = document.getElementById("sheet"); if (s && !s.hidden) PN.closeSheet(); }); await page.waitForTimeout(600); };
  return Object.assign(page, { ctx, see, text, press: tap, type, close, who: p });
}
module.exports = { open, sql, one, rpc, must, person, phone, end: () => pool.end(), OUT: h.SP || require("../env.js").OUT };
