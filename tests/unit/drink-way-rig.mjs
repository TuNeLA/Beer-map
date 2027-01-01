// The whole way of ONE drink (tests/unit/drink-way.test.mjs): the REAL files util.js, x8.js, outbox.js, drinks.js and the real functions of ÖL! from
// app-beer.js, on a phone that can be locked, sleep, be killed and be opened again, and a small server with our real rules.
// PN_DOCS=/path/to/other/docs = the same tests on other code (the faults are red there).
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { DOCS as HERE, functionSource } from "./load.mjs";
import { makeWin } from "./minidom.mjs";

const DOCS = process.env.PN_DOCS || HERE, MIN = 60e3, src = (f) => fs.readFileSync(path.join(DOCS, "js/" + f), "utf8");
export const T0 = Date.parse("2027-01-08T21:04:00Z");   // 22:04 in Ludvika
export const BAR = { lat: 60.14997, lng: 15.18679 }, HOME = { lat: 60.2222, lng: 15.3333 };

/* ---------- the server: one drink of each sort per 10 minutes; afterwards max 5 + 5 in a call, 10 a night, the same key = one add ---------- */
export function server() {
  const s = { beers: 0, others: 0, beerAt: 0, otherAt: 0, pin: null, log: [], calls: [], keys: new Map(), net: "up", now: T0, driver: false };
  const ok = (data) => ({ data, error: null, status: 200 }), lost = { data: null, error: { message: "TypeError: Failed to fetch" }, status: 0 };
  const row = (kind, late) => s.log.push({ at: new Date(s.now).toISOString(), kind, late: !!late }), wait = (at) => Math.ceil((at + 10 * MIN - s.now) / 1000);
  const all = (x) => ({ beer_count: s.beers, other_count: s.others, drinks: s.beers + s.others, ...x });
  const fn = {
    post_beer_v2: (a) => { if (s.beerAt && wait(s.beerAt) > 0) return all({ accepted: false, wait_seconds: wait(s.beerAt) }); s.beers++; s.beerAt = s.now; s.pin = { lat: a.p_lat, exact: !!a.p_precise, seen: !a.p_hidden }; row("beer");
      return all({ accepted: true, undo_until: new Date(s.now + 2 * MIN).toISOString() }); },
    post_other_v2: (a) => { if (s.otherAt && wait(s.otherAt) > 0) return all({ accepted: false, wait_seconds: wait(s.otherAt) }); s.others++; s.otherAt = s.now; s.pin = { lat: a.p_lat, exact: !!a.p_precise, seen: true }; row(a.p_kind); return all({ accepted: true, lat: a.p_lat, lng: a.p_lng }); },
    stop_beer: () => { if (s.pin) s.pin.seen = false; return null; },
    add_late_drinks: (a) => {
      const o = Object.values(a.p_others).reduce((x, y) => x + y, 0), n = a.p_beers + o, was = s.keys.has(a.p_key), used = [...s.keys.values()].reduce((x, y) => x + y, 0);
      if (!was) { if (used + n > 10) return { ok: false, reason: "limit", left: 10 - used }; s.keys.set(a.p_key, n); s.beers += a.p_beers; s.others += o; for (let i = 0; i < a.p_beers; i++) row("beer", 1); Object.entries(a.p_others).forEach(([k, c]) => { for (let i = 0; i < c; i++) row(k, 1); }); }
      return all({ ok: true, again: was, added: n, before: s.beers + s.others - n, undo_until: new Date(s.now + 2 * MIN).toISOString() });
    },
    my_night_log: () => ({ items: s.log.map((x) => ({ ...x })), stats: {} }),
  };
  // s.slow = ms until the answer of a drink comes (the server has it at once)
  // net: "up" | "down" (an error at once) | "sick" (the net works, the server answers 500) | "hang" (it never arrives and nobody says so) | "lost" (the server has it, the answer never comes)
  s.rpc = (name, a) => { s.calls.push([name, a || {}, s.now]); if (s.net === "hang") return new Promise(() => {}); if (s.net === "down") return Promise.resolve(lost); if (s.net === "sick") return Promise.resolve({ data: null, error: { code: "XX000", message: "boom" }, status: 500 }); const r = ok(fn[name] ? fn[name](a || {}) : {}); return Promise.resolve(s.net === "lost" ? lost : r); };
  s.n = (name) => s.calls.filter((c) => c[0] === name).length;
  s.kinds = () => s.log.map((x) => x.kind).join();
  return s;
}

/* ---------- one page life ----------
   o.store = what the phone has kept · o.gps = { ms (Infinity = never), err (code), fresh } · o.ask = "Var dricker du?" opens · o.authed = false · o.ghost · o.ci = checked in at the bar */
const BEER = ["cooldownLeft", "beerSay", "beerSayClear", "x8Kept", "queueBeer", "x8Send", "tapPos", "beerTap", "noGpsSpot", "postBeer", "paper", "slept", "spoke", "beerDone", "uiTry"];
export function life(s, o = {}) {
  let t = o.at || s.now, q = [], id = 0, dead = false; const set = (v) => { t = v; s.now = v; }; set(t);
  class FD extends Date { constructor(...a) { a.length ? super(...a) : super(t); } static now() { return t; } }
  const timer = (every) => (f, ms) => { q.push({ id: ++id, at: t + (ms || 0), f, every: every ? Math.max(ms || 0, 10e3) : 0 }); return id; }, clear = (i) => { q = q.filter((x) => x.id !== i); };
  const w = makeWin({ Date: FD, Intl, crypto: globalThis.crypto, setTimeout: timer(false), clearTimeout: clear, setInterval: timer(true), clearInterval: clear });
  const gps = Object.assign({ ms: 300, acc: 10 }, o.gps), here = () => o.where || BAR;
  Object.assign(w._store, o.store || {}); if (o.ghost) w._store["olnu.ghostMode"] = "1"; if (o.ci) w._store["olnu.checkin"] = JSON.stringify({ id: "p", name: "Pitchers", ...BAR, at: t, until: t + 5 * 36e5 }); w._store["olnu.auth"] = JSON.stringify({ access_token: "tok", user: { id: "u-1" } });
  w.navigator.onLine = o.online !== false; w.toasts = []; w.count = []; w.asked = []; w.done = [];
  const ctx = vm.createContext(w), run = (c, f) => vm.runInContext(c, ctx, { filename: f || "rig" }), ls = (k) => { try { return JSON.parse(w._store[k] || "null"); } catch (e) { return null; } };
  run(src("util.js"), "util.js"); const U = w.U;
  const fix = () => ({ coords: { latitude: here().lat, longitude: here().lng, accuracy: gps.acc } });
  const ask = () => (gps.fresh ? Promise.resolve(fix()) : new Promise((res, rej) => { if (gps.ms !== Infinity) w.setTimeout(() => { if (gps.err) rej({ code: gps.err }); else res(fix()); }, gps.ms); }));
  const ce = w.document.createElement; w.document.createElement = (k) => { const n = ce(k); if (k === "p") { const sp = ce("span"), i = ce("i"), qs = n.querySelector.bind(n); n.querySelector = (x) => (x === "span" ? sp : qs(x)); Object.defineProperty(n, "firstChild", { value: i }); w.line = () => (n.hidden ? "" : sp.textContent); } return n; };   // the line on the map (x8.js cap): the small DOM does not read innerHTML
  w.line = () => ""; const dock = w.document.createElement("div"); dock.className = "dock"; w.document.body.appendChild(dock);
  // PN.rpc: as app-core.js, every call has an answer after 15 s
  w.PN = { LIVE: true, s: { authed: o.authed !== false, busy: false, meState: null, prec: "exact", lastLoc: null }, mod() {}, rpc: (n, a) => (dead ? new Promise(() => {}) : new Promise((ok) => { s.rpc(n, a).then((r) => { if (s.slow && /^post_/.test(n)) w.setTimeout(() => ok(r), s.slow); else ok(r); }); w.setTimeout(() => ok({ data: null, error: { message: "timeout" }, status: 0 }), 15e3); })), parseData: (d) => d, errMsg: (e, x) => x || String(e.message), locError: (e) => w.toasts.push("LOC " + (e && e.code)),
    toast: (m, x = {}) => { if (!dead) { w.toasts.push(m); w.last = x; } return { parentNode: null, remove() {}, querySelector() { return null; } }; }, toastClear() {}, put(x) { Object.assign(w.PN, x); }, el: (tag, at, kids) => { const n = w.document.createElement(tag); Object.entries(at || {}).forEach(([k, v]) => { if (k === "text") n.textContent = v; else if (k !== "onclick" && k !== "html") n.setAttribute(k, v); }); (kids || []).filter(Boolean).forEach((k) => n.appendChild(k)); return n; },
    signIn: () => o.sign || Promise.resolve(), getPosition: ask, myBeer: () => null, myCheckin: () => { const c = ls("olnu.checkin"); return c && t < c.until ? c : null; }, moveCheckin() {}, refresh() {}, tickCooldown() {}, saveNight: (d, yes) => { const m = ls("olnu.night") || {}; m.count = d.beer_count | 0; if (yes) m.lastTap = t; w._store["olnu.night"] = JSON.stringify(m); },
    myNight: () => ls("olnu.night"), drinkFx: () => false, openSheet() {}, closeSheet() {}, tl: (x) => x,
    updateCounts: () => { const m = w.PN.s.meState; w.shown = (m ? U.drinks(m) : 0) + (w.DRINKS && w.DRINKS.held ? w.DRINKS.held() : 0); },
    askWhere: (pos, quiet) => { const home = Math.abs(pos.coords.latitude - HOME.lat) < 0.01, real = { lat: pos.coords.latitude, lng: pos.coords.longitude, precise: !home && pos.coords.accuracy <= 100, home }; if (quiet || !o.ask) return Promise.resolve(real); return new Promise((res) => { w.asked.push(res); }); } };
  w.pick = async (x) => { w.asked.shift()(x === null ? null : Object.assign({ precise: true }, BAR, x)); await micro(); };
  const KINDS = { rom: ["", "Rom"], vin: ["", "Vin"], cider: ["", "Cider"], drink: ["", "Drink"], shot: ["", "Shot"], annat: ["", "Annat"] }, STR = { kinds: KINDS, beer: "ÖL!" };
  w.I18N = { lang: "sv", L: (a) => a, add: (x) => Object.assign(STR, x.sv), t: (k, ...a) => (typeof STR[k] === "function" ? STR[k](...a) : STR[k] === undefined ? k : STR[k]) };
  w.FASTPOS = { fresh: () => (gps.fresh ? fix() : null), forTap: ask }; w.FX = { unlock() {}, vibrate() {}, splash() {}, sound: { clink() {}, beer() {} }, juice: { press() {}, error() {}, accepted() {} } };
  w.MYCOUNT = { early: (n) => w.count.push(n), settle: () => w.count.push("back"), onBeerAccepted: () => w.count.push("ok"), _state: () => ({ shown: 0, want: 0 }) };
  w.EXTRAS = { ghostOn: () => w._store["olnu.ghostMode"] === "1", otherTonight: () => 0, award() {}, applyText() {}, _other: { left: () => Math.max(0, (+w._store["olnu.otherCd"] || 0) - t), set: (e) => { if (e > t) w._store["olnu.otherCd"] = String(e); else delete w._store["olnu.otherCd"]; }, paint() {}, gone() {}, log() {} } };
  w.OLNU_CONFIG = { SUPABASE_URL: "https://x.supabase.test", SUPABASE_ANON_KEY: "k" };
  w.fetch = (u, x) => { const m = /\/rpc\/(\w+)/.exec(String(u)); if (!m) return Promise.reject(new Error("no page")); return s.rpc(m[1], JSON.parse(x.body)).then((r) => { if (dead) return new Promise(() => {}); if (r.error) throw new Error("Failed to fetch"); return { ok: true, status: 200, json: () => Promise.resolve(r.data) }; }); };   // keepalive: it arrives, also when the page dies
  const micro = () => new Promise((r) => setImmediate(r));   // one turn of the real event loop = every promise that can go on has gone on
  for (const f of ["x8", "outbox", "drinks"]) run(src(f + ".js"), f + ".js");
  // ÖL!: the real functions of app-beer.js, with the screen around them left out
  const S = src("app-beer.js"), have = BEER.filter((n) => functionSource(S, n));
  run("(function () { var W = window, PN = W.PN, U = W.U, X8 = W.X8, LIVE = true, RPC_TIMEOUT_MS = 15000, beerPend = null, tapAt = 0, postV2 = 'unknown', setTimeout = W.setTimeout, t = W.I18N.t, rpc = PN.rpc, toast = PN.toast, toastClear = PN.toastClear, parseData = PN.parseData, errMsg = PN.errMsg, locError = PN.locError, tl = PN.tl, myCheckin = PN.myCheckin, askWhere = PN.askWhere, myBeer = PN.myBeer, myNight = PN.myNight, saveNight = PN.saveNight, signIn = PN.signIn, getPosition = PN.getPosition, updateCounts = function () { PN.updateCounts(); }, refresh = PN.refresh, nightEnd = function () { return +U.next5am(); }, tickCooldown = function () {}, clearUndo = function () {}, $ = function () { return null; };" +
    "function setBusy(v) { PN.s.busy = v; } function beerPending() {}" +
    "var PUSH_ON = false, map = { showAt: function () {} }, drinkFx = PN.drinkFx, moveCheckin = PN.moveCheckin; function othersNow() { return 0; } function levelToast(n) { return 'nr ' + n; } function burstOn() { return true; } function srSay() {} function showUndo() {} function undoAfterCard() {} function scheduleNotify() {} function notifyGroup() {} function mods(n, d, o) { W.done.push({ q: !!o.queued, ghost: o.ghost }); }" +
    have.map((n) => functionSource(S, n)).join("\n") + (have.includes("noGpsSpot") ? "PN.noGpsSpot = noGpsSpot;" : "") +
    "W.BEER = beerTap; W.beerLeft = cooldownLeft; X8.bind({ send: x8Send, live: true }); })();", "app-beer.js");
  const fire = (e) => (w.document._l[e] || []).forEach((f) => f({ type: e }));
  Object.assign(w, {
    now: () => t, ls, micro, paper: () => ["olnu.otherHold", "olnu.beerHold"].filter((k) => w._store[k]).length,
    tick: async (ms) => { const end = t + ms; await micro(); for (;;) { const n = q.filter((x) => x.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0]; if (!n || dead) break; if (n.every) n.at = Math.max(t, n.at) + n.every; else q = q.filter((x) => x !== n); if (!n.every || n.at - n.every > t) set(Math.max(t, n.every ? n.at - n.every : n.at)); n.f(); await micro(); } if (t < end) set(end); await micro(); },
    poll: () => { if (s.net === "down") { w.X8.pollFail(); return; } w.PN.s.meState = { beer_count: s.beers, other_count: s.others, beer_at: s.beerAt ? new Date(s.beerAt).toISOString() : null }; w.X8.pollOk({ me: w.PN.s.meState, server_time: new Date(t).toISOString() }); w.DRINKS.onPoll(); w.PN.updateCounts(); },
    use: async (min) => { for (let i = 0; i < min * 2; i++) { w.poll(); await w.tick(30e3); } },
    lock: async () => { w.document.hidden = true; w.document.visibilityState = "hidden"; fire("visibilitychange"); await micro(); },
    open: async () => { w.document.hidden = false; w.document.visibilityState = "visible"; fire("visibilitychange"); await micro(); },
    sleep: async (ms) => { set(t + ms); },                       // the page is frozen: the clock goes on, no timer runs; the next tick() runs what is due
    kill: () => { dead = true; q = []; return { ...w._store }; },  // what stays on the phone
    net: (up) => { s.net = up ? "up" : "down"; w.navigator.onLine = up; if (up) w._fire("online"); },
  });
  if (w.DRINKS.init) w.DRINKS.init(null);
  return w;
}
// the next start of the app on the same phone, min minutes later
export async function again(s, store, min, o = {}) { const w = life(s, { ...o, store, at: s.now + min * MIN }); await w.tick(1000); w.poll(); await w.use(o.use || 3); return w; }
// js/lask.js: what "Jag kör ikväll" asks first
export const drinksTonight = (w) => vm.runInNewContext("(" + functionSource(src("lask.js"), "drinksTonight") + ")", { window: w, api: () => null })();
