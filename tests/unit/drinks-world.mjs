// A small world for docs/js/drinks.js, waterglass.js and mainkind.js: fake clock, fake server, no browser (tests/unit/drinks.test.mjs).
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { DOCS, loadScript } from "./load.mjs";

const tick = () => new Promise((r) => setImmediate(r));
// just enough of an element for PN.el, querySelector(".a"), classList, attributes and clicks
export class El {
  constructor(tag, at = {}, kids = []) {
    this.tagName = tag; this.at = {}; this.kids = []; this.on = {}; this.hidden = false; this.disabled = false; this.parent = null; this.style = { setProperty() {}, removeProperty() {} }; this.txt = "";
    Object.entries(at || {}).forEach(([k, v]) => { if (k === "text") this.txt = String(v); else if (k === "html") this.html = v; else if (k === "onclick") this.on.click = [v]; else if (k === "hidden") this.hidden = !!v; else this.at[k] = String(v); });
    (kids || []).filter(Boolean).forEach((k) => this.appendChild(k));
  }
  get className() { return this.at.class || ""; } set className(v) { this.at.class = v; }
  get classList() { const s = () => new Set(this.className.split(/\s+/).filter(Boolean)), put = (x) => { this.at.class = [...x].join(" "); };
    return { contains: (c) => s().has(c), add: (c) => { const x = s(); x.add(c); put(x); }, remove: (c) => { const x = s(); x.delete(c); put(x); }, toggle: (c, on) => { const x = s(), w = on === undefined ? !x.has(c) : on; if (w) x.add(c); else x.delete(c); put(x); return w; } }; }
  get textContent() { return this.txt + this.kids.map((k) => k.textContent).join(""); } set textContent(v) { this.txt = String(v); this.kids = []; }
  get innerHTML() { return this.html || ""; } set innerHTML(v) { this.html = v; }
  get isConnected() { return !this.gone; } get offsetWidth() { return 1; }
  setAttribute(k, v) { this.at[k] = String(v); } getAttribute(k) { return k in this.at ? this.at[k] : null; } removeAttribute(k) { delete this.at[k]; }
  appendChild(k) { k.parent = this; this.kids.push(k); return k; } remove() { this.gone = true; if (this.parent) this.parent.kids = this.parent.kids.filter((k) => k !== this); }
  addEventListener(n, f) { (this.on[n] = this.on[n] || []).push(f); } click() { if (this.disabled) return; let r = this; while (r.parent) r = r.parent; if (r.tap) r.tap(); (this.on.click || []).forEach((f) => f({ target: this })); }
  all() { return this.kids.flatMap((k) => [k, ...k.all()]); }
  match(q) { return q.split(",").some((s) => (s.trim().match(/\.[\w-]+|\[[\w-]+(?:="[^"]*")?\]|^#?[\w-]+/g) || []).every((p) => p[0] === "." ? this.classList.contains(p.slice(1)) : p[0] === "#" ? this.at.id === p.slice(1) : p[0] === "[" ? (() => { const m = p.match(/\[([\w-]+)(?:="([^"]*)")?\]/); return m[1] in this.at && (m[2] === undefined || this.at[m[1]] === m[2]); })() : this.tagName === p)); }
  querySelectorAll(q) { return this.all().filter((k) => k.match(q.trim().split(/\s+/).pop())); } querySelector(q) { return this.querySelectorAll(q)[0] || null; }
  closest(q) { let n = this; while (n) { if (n.match(q)) return n; n = n.parent; } return null; }
}

// o: { now, beers, others, ls, store, lang, server(fn, args, world) → { data } | { error, status } }
export function world(o = {}) {
  const w = { now: Date.parse(o.now || "2026-11-13T20:00:00Z"), calls: [], toasts: [], count: [], ls: { ...(o.ls || {}) }, checkins: [], undone: 0, fetches: [], beers: o.beers || 0, others: o.others || 0, soft: { vatten: 0, lask: 0, last: -1e9 }, timers: [], id: 1, held: [], box: [], sent: [], tapAt: -1e15, tapN: 0, shownFor: -1, shownAt: 0 };
  w.tap = () => { w.tapAt = w.now; w.tapN++; };   // a finger on the screen
  const RD = Date; class D extends RD { constructor(...a) { super(...(a.length ? a : [w.now])); } static now() { return w.now; } }
  const btn = new El("button", { id: "btn-beer" }), body = new El("body"), dock = new El("div", { class: "dock" }); body.appendChild(dock); dock.appendChild(btn);
  const L = {}, document = { body, readyState: "complete", visibilityState: "visible", createElement: (t) => new El(t), addEventListener: (n, f) => (L[n] = L[n] || []).push(f), querySelector: (q) => body.querySelector(q), getElementById: (i) => body.all().find((e) => e.at.id === i) || null };
  const STR = { sv: {}, en: {} }, lang = o.lang || "sv";
  const I18N = { lang, L: (s, e) => (lang === "en" ? e : s), add: (x) => ["sv", "en"].forEach((l) => Object.assign(STR[l], x[l] || {})), t: (k, ...a) => { const v = k in STR[lang] ? STR[lang][k] : STR.sv[k]; return typeof v === "function" ? v(...a) : v; } };
  I18N.add({ sv: { kinds: { rom: ["", "Rom"], vin: ["", "Vin"], cider: ["", "Cider"], drink: ["", "Drink"], shot: ["", "Shot"], whisky: ["", "Whisky"], grogg: ["", "Grogg"], bubbel: ["", "Bubbel"], annat: ["", "Annat"] },
    beer: "ÖL!", cooldownToast: (m) => "Paus. " + m + " kvar.", connecting: "Ansluter", postFail: "Fel", ghostToast: "Spökläge", invalidKind: "Okänd" }, en: { beer: "BEER!", cooldownToast: (m) => "Pause. " + m + " left." } });
  const ls = { get: (k, d) => (k in w.ls ? w.ls[k] : d === undefined ? null : d), set: (k, v) => { w.ls[k] = String(v); }, del: (k) => { delete w.ls[k]; }, getJSON: (k, d) => { try { return k in w.ls ? JSON.parse(w.ls[k]) : d; } catch (e) { return d; } }, setJSON: (k, v) => { w.ls[k] = JSON.stringify(v); } };
  const server = o.server || ((fn, a) => {
    if (fn === "post_other_v2") { w.others++; return { data: { accepted: true, beer_count: w.beers, other_count: w.others, drinks: w.beers + w.others, lat: a.p_lat, lng: a.p_lng, wait_seconds: 0, ...(o.undoOther ? { undo_until: new Date(w.now + 120000).toISOString() } : {}) } }; }
    if (fn === "undo_other") return o.undoOther === "late" ? { data: { ok: false, reason: "too_late" } } : w.noNet ? (w.noNet === "down" ? "down" : { error: { message: "network" } }) : (w.others--, { data: { ok: true, beer_count: w.beers, other_count: w.others, drinks: w.beers + w.others } });   // o.undoOther: a server with the SQL of lane drinks2
    if (fn === "post_soft") { if (w.now - w.soft.last < 20000) return { error: { message: "slow_down" } }; w.soft.last = w.now; w.soft[a.p_kind]++; return { data: { ok: true, vatten: w.soft.vatten, lask: w.soft.lask } }; }
    if (fn === "my_soft_tonight") return { data: { vatten: w.soft.vatten, lask: w.soft.lask } };
    return { data: { ok: true } };
  });
  const rpc = (fn, a) => { w.calls.push([fn, a]); const r = server(fn, a, w); return r === "down" ? Promise.reject(new Error("Failed to fetch")) : Promise.resolve(r); };
  const PN = w.PN = { LIVE: true, s: { authed: true, busy: false, meState: { beer_count: w.beers, other_count: w.others } }, rpc, parseData: (d) => d, errMsg: (e, d) => d, signIn: () => Promise.resolve(), locError: () => w.toasts.push("loc"),
    el: (t, a, k) => new El(t, a, k), toast: (s, x = {}) => { const el = new El("div", { class: "toast" }, [new El("span", { text: s })]); el.text = s; el.opts = x;
      // the rule of js/app-ui.js toast(): a plain line later than 2.5 s after the tap is "news" and waits (held); a tap gets one plain line in 8 s. Errors, buttons and urgent lines always show.
      if (!x.err && !x.action && !x.urgent && (w.now - w.tapAt >= 2500 || (w.shownFor === w.tapN && w.now - w.shownAt < 8000))) { w.held.push(s); return el; } if (!x.err && !x.action && !x.urgent) { w.shownFor = w.tapN; w.shownAt = w.now; }
      if (x.action) { const fn = x.action.fn; x.action = { ...x.action, fn: (...a) => { w.tap(); return fn(...a); } }; } w.toasts.push(s); w.toast = el; w.last = x; return el; }, toastClear() {},
    openSheet: (t, f) => { w.title = t; w.sheet = new El("div"); w.sheet.tap = w.tap; f(w.sheet); }, closeSheet: () => { w.closed = (w.closed | 0) + 1; }, getPosition: () => Promise.resolve({ coords: { latitude: 60.15, longitude: 15.19, accuracy: 10 } }),
    askWhere: () => Promise.resolve(w.spot === undefined ? { lat: 60.15, lng: 15.19, precise: true } : w.spot), myBeer: () => null, myCheckin: () => w.checkedIn || null, moveCheckin: (b) => w.checkins.push(b), refresh() {}, updateCounts() {}, tickCooldown() { w.ticks = (w.ticks | 0) + 1; },
    drinkFx: () => false, beerLeft: () => w.beerLeft || 0, noGpsSpot: (e) => Promise.resolve({ lat: 59.3, lng: 18, precise: false, _nopin: true, _noGps: { err: e, text: "Räknad utan plats." } }), logBeer: () => { w.beer = (w.beer | 0) + 1; }, mod() {}, beerUndo: { open: () => !!w.undoOpen, state: () => null, quiet: (cb) => { w.undone++; w.beers--; PN.s.meState.beer_count--; cb(w.undoOk !== false); } } };
  const U = loadScript("js/util.js").U; const next5 = (ms) => { const d = new RD(ms); d.setUTCHours(4, 0, 0, 0); if (d.getTime() <= ms) d.setUTCDate(d.getUTCDate() + 1); return d; };
  const win = { PN, I18N, OLNU_STORE: !!o.store, OLNU_CONFIG: { SUPABASE_URL: "https://x.supabase.test", SUPABASE_ANON_KEY: "k" }, document,
    U: { ls, mmss: U.mmss, timeHM: (ms) => new RD(ms).toISOString().slice(11, 16), drinks: U.drinks, missing: (e) => /PGRST202/.test(e.code || ""), errCode: (e) => String(e.message || ""), next5am: (d) => next5(d ? d.getTime() : w.now) },
    EXTRAS: { ghostOn: () => !!w.ghost, otherTonight: () => w.others, award() {}, _other: { left: () => Math.max(0, (+w.ls["olnu.otherCd"] || 0) - w.now), set: (e) => { if (e > w.now) w.ls["olnu.otherCd"] = String(e); else delete w.ls["olnu.otherCd"]; }, paint() {}, gone() {}, log() {}, unlog() {} } }, 
    // the one queue (js/outbox.js), a small copy: what it got stays in w.box; with a net it sends at once. The real one: drink-way.test.mjs
    OUTBOX: { add: (x) => { const id = "q" + w.box.length; w.box.push({ ...x, id }); return { ok: true, id, text: "Drycken är sparad.", undo: null }; }, begin: (x) => { const id = "b" + w.sent.length; w.sent.push({ ...x, id, open: true }); return id; }, end: (id) => { w.sent.find((x) => x.id === id).open = false; }, keep: (id) => { const x = w.sent.find((y) => y.id === id); x.open = false; w.box.push({ ...x, sentAt: x.at }); return { ok: true, id, text: "Drycken är sparad.", undo: null }; }, list: () => w.box.filter((x) => !x.gone), flush: () => { if (!w.offline && !o.stuck) w.box.forEach((x) => { x.gone = 1; }); return Promise.resolve(true); } },
    MYCOUNT: { early: (n) => w.count.push("early " + n), settle: () => w.count.push("settle"), stays: () => w.count.push("stays"), onBeerAccepted: (d, i) => w.count.push("ok " + i.total) }, FX: { unlock() {}, vibrate() {}, sound: { clink() {} }, juice: { press: () => { w.pressed = (w.pressed | 0) + 1; } } },
    X8: { isNet: (e) => /fetch|network/i.test(String(e && e.message)) }, addEventListener: (n, f) => (L["w:" + n] = L["w:" + n] || []).push(f),
    fetch: (u, x) => { w.fetches.push([u, x]); return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(server(u.split("/rpc/")[1], JSON.parse(x.body), w).data) }); } };
  const add = (f, ms, every) => { const t = { id: w.id++, at: w.now + (ms || 0), f, every: every ? ms : 0 }; w.timers.push(t); return t.id; }, drop = (id) => { w.timers = w.timers.filter((t) => t.id !== id); };
  const g = { window: win, document, navigator: { get onLine() { return !w.offline; } }, localStorage: { getItem: (k) => (k === "olnu.auth" ? JSON.stringify({ access_token: "t" }) : w.ls[k] || null), setItem: (k, v) => { w.ls[k] = v; } }, Date: D, console, fetch: win.fetch,
    setTimeout: (f, ms) => add(f, ms), setInterval: (f, ms) => add(f, ms, true), clearTimeout: drop, clearInterval: drop, PN };
  Object.assign(win, { navigator: g.navigator, localStorage: g.localStorage });
  const ctx = vm.createContext(g);
  (o.files || ["drinks", "waterglass", "mainkind"]).forEach((f) => vm.runInContext(fs.readFileSync(path.join(DOCS, "js/" + f + ".js"), "utf8"), ctx, { filename: f }));
  w.W = win; w.btn = btn; w.STR = STR;
  [["DRINKS", ["take", "soft", "undo", "choose", "open", "beerWasFree"]], ["MAINKIND", ["choose", "open"]]].forEach(([m, l]) => { if (win[m]) l.forEach((k) => { const f = win[m][k]; win[m][k] = (...a) => { w.tap(); return f(...a); }; }); });
  w.settle = async () => { for (let i = 0; i < 6; i++) await tick(); };
  w.go = async (ms) => { const end = w.now + ms; await w.settle(); for (;;) { const t = w.timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!t) break; w.now = Math.max(w.now, t.at); if (t.every) t.at += t.every; else drop(t.id); t.f(); await w.settle(); } w.now = end; await w.settle(); };
  w.hide = async () => { document.visibilityState = "hidden"; (L.visibilitychange || []).forEach((f) => f()); await w.settle(); };
  w.press = async (down) => { const e = { target: btn, isTrusted: true, stopImmediatePropagation() { this.stopped = true; } }; w.tap(); if (down !== false) (L.pointerdown || []).forEach((f) => f(e)); for (const f of L.click || []) { f(e); if (e.stopped) break; } await w.settle(); return !!e.stopped; };
  w.click = (e) => { for (const f of L.click || []) { f(e); if (e.stopped) break; } };
  w.down = () => (L.pointerdown || []).forEach((f) => f({ target: btn }));
  w.n = (fn) => w.calls.filter((c) => c[0] === fn).length;
  return w;
}
