// A small phone for the unit tests of lane home: the REAL files docs/js/{alarm,hemma,sos,care}.js in a vm, with a tiny DOM and a fake server.
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { DOCS } from "./load.mjs";

class El {
  constructor(tag, doc) { this.tagName = tag.toUpperCase(); this.doc = doc; this.kids = []; this.attr = {}; this.on = {}; this.cls = new Set(); this.hidden = false; this.style = {}; this.own = ""; this.parentNode = null; }
  get className() { return [...this.cls].join(" "); } set className(v) { this.cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get classList() { const c = this.cls; return { add: (...x) => x.forEach((y) => c.add(y)), remove: (...x) => x.forEach((y) => c.delete(y)), contains: (x) => c.has(x), toggle: (x, f) => { const y = f === undefined ? !c.has(x) : f; y ? c.add(x) : c.delete(x); return y; } }; }
  get textContent() { return this.own + this.kids.map((k) => k.textContent).join(""); } set textContent(v) { this.kids.forEach((k) => { k.parentNode = null; }); this.kids = []; this.own = String(v); }
  get innerHTML() { return ""; } set innerHTML(v) { this.textContent = ""; }
  get children() { return this.kids; } get firstChild() { return this.kids[0] || null; } get lastElementChild() { return this.kids[this.kids.length - 1] || null; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === this.doc.body; }
  appendChild(k) { if (k.parentNode) k.remove(); k.parentNode = this; this.kids.push(k); return k; }
  remove() { if (this.parentNode) { this.parentNode.kids = this.parentNode.kids.filter((x) => x !== this); this.parentNode = null; } }
  setAttribute(k, v) { this.attr[k] = String(v); } getAttribute(k) { return k in this.attr ? this.attr[k] : null; } hasAttribute(k) { return k in this.attr; }
  addEventListener(t, f) { (this.on[t] = this.on[t] || []).push(f); } removeEventListener(t, f) { this.on[t] = (this.on[t] || []).filter((x) => x !== f); }
  click() { (this.on.click || []).forEach((f) => f({ target: this, stopPropagation() {}, preventDefault() {} })); }
  contains(x) { for (let n = x; n; n = n.parentNode) if (n === this) return true; return false; }
  focus() { this.doc.activeElement = this; } getClientRects() { return [1]; } getBoundingClientRect() { return { left: 0, top: 300, width: 390, height: 400 }; }
  all() { return this.kids.flatMap((k) => (k instanceof El ? [k, ...k.all()] : [])); }
  querySelectorAll(s) { const m = (e) => s.split(",").some((q) => { q = q.trim().split(/\s+/).pop(); const c = /^([a-z0-9]*)\.([\w-]+)/i.exec(q); return c ? e.cls.has(c[2]) && (!c[1] || e.tagName === c[1].toUpperCase()) : e.tagName === q.replace(/\[.*/, "").toUpperCase(); }); return this.all().filter(m); }
  querySelector(s) { return this.querySelectorAll(s)[0] || null; }
}
class Text { constructor(t) { this.textContent = t; this.parentNode = null; } remove() { if (this.parentNode) this.parentNode.kids = this.parentNode.kids.filter((x) => x !== this); } }

const R = 6371000, rad = (d) => (d * Math.PI) / 180;
export const haversine = (a, b, c, d) => { const x = Math.sin(rad(c - a) / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(rad(d - b) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
export const LA_PARMA = { lat: 60.1511, lng: 15.1876 }, HOME = { lat: 60.158, lng: 15.19 };

// o = { now, beer, ci, count, home, fix: {lat, lng, acc, at}, walk, online, push(body) → answer, rpc: { name: answer | fn }, files, lang,
//       wrongFlag: true = the network works, but navigator.onLine says false (WebKit bug 227113) }
// rpcs() and pushes() = what reached the server. tries() = every call that the app made, also with no network.
export function phone(o = {}) {
  const calls = [], toasts = [], timers = [], log = []; let now = o.now || Date.parse("2026-11-21T00:32:00Z"), ikv = o.ikv || "ute", tid = 0;
  const S = { beer: o.beer === undefined ? { id: 7, lat: LA_PARMA.lat, lng: LA_PARMA.lng, precise: true, created_at: new Date(now - 30 * 60e3).toISOString() } : o.beer, ci: o.ci === undefined ? { id: "b1", name: "Pitchers", lat: 60.14997, lng: 15.18679, at: now - 50 * 60e3 } : o.ci,
    count: o.count === undefined ? 6 : o.count, walk: o.walk || null, end: o.end || now + 3.5 * 3600e3, arrived: 0 };
  const store = new Map(Object.entries(o.store || {}));
  const doc = { visibilityState: "visible", hidden: false, on: {}, activeElement: null, addEventListener(t, f) { (this.on[t] = this.on[t] || []).push(f); }, removeEventListener() {}, createTextNode: (t) => new Text(t) };
  doc.createElement = (t) => new El(t, doc); doc.body = new El("body", doc); doc.documentElement = new El("html", doc); doc.body.appendChild(Object.assign(new El("div", doc), { id: "toasts" }));
  doc.querySelectorAll = (s) => doc.body.querySelectorAll(s); doc.querySelector = (s) => doc.body.querySelector(s); doc.elementFromPoint = () => (S.cover ? doc.body : doc.body.all().find((e) => e.cls.has("al-card") && !e.hidden) || null);
  let net = o.online !== false;
  const nav = { onLine: net && !o.wrongFlag, vibrate(p) { log.push(["vibrate", p]); return true; }, geolocation: o.geo || null, permissions: null };
  const on = {}; const FakeDate = class extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } };
  const answer = (v, b) => Promise.resolve(typeof v === "function" ? v(b) : v);
  const A = { LIVE: true, PUSH_ON: true, authed: () => true, myBeer: () => S.beer, myCheckin: () => S.ci, myNight: () => ({ count: S.count, expires: S.end }), nightEnd: () => S.end, lastLoc: () => null, map: null, sheetOpen: () => false, closeSheet() {}, refresh() {}, updateCounts() {},
    toast: (t, x) => { toasts.push({ t, ...(x || {}) }); }, parseData: (d) => d,
    rpc: (name, body) => { calls.push({ rpc: name, body, net }); if (!net) return Promise.resolve({ error: { message: "Failed to fetch" } });
      if (o.rpc && name in o.rpc) return answer(o.rpc[name], body);
      if (name === "stop_beer") S.beer = null; if (name === "check_out") S.ci = null;
      if (name === "my_groups") return Promise.resolve({ data: o.groups || [{ id: "g1", name: "Gänget" }, { id: "g2", name: "Jobbet" }] });
      return Promise.resolve({ data: name === "group_msgs" ? [] : { id: 1 } }); },
    invoke: (name, body) => { calls.push({ push: body.event, body, net }); if (!net) return Promise.resolve({ error: { message: "Failed to fetch" } }); return answer(o.push ? o.push : { data: { sent: 4 } }, body); } };
  const w = { document: doc, navigator: nav, location: { href: "" }, innerHeight: 844, innerWidth: 390, console, Promise, JSON, Math, String, Number, isFinite, parseFloat, parseInt, encodeURIComponent, RegExp, Array, Object, Intl, Date: FakeDate,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    addEventListener: (t, f) => (on[t] = on[t] || []).push(f), removeEventListener() {},
    setTimeout: (f, ms) => { timers.push({ id: ++tid, at: now + (ms || 0), f }); return tid; }, clearTimeout: (id) => { const i = timers.findIndex((x) => x.id === id); if (i >= 0) timers.splice(i, 1); },
    setInterval: (f, ms) => { timers.push({ id: ++tid, at: now + ms, f, every: ms }); return tid; }, clearInterval: (id) => { const i = timers.findIndex((x) => x.id === id); if (i >= 0) timers.splice(i, 1); },
    I18N: { lang: o.lang || "sv" }, PNI: { svg: () => "" }, PNLOG: { event: (n, p) => log.push([n, p]) },
    U: { haversine, missing: () => false, next5am: () => new Date(S.end), ls: { del: (k) => store.delete(k), getJSON: (k, d) => (store.has(k) ? JSON.parse(store.get(k)) : d), setJSON: (k, v) => store.set(k, JSON.stringify(v)) } },
    PNUI: { _ikvRaw: () => ({ d: { mine: ikv } }), setIkv: (v) => { if (w.PN.home && w.PN.home.onIkv(v)) return; log.push(["ikv", v]); ikv = ikv === v ? null : v; } },
    HEMFOLJ: { _mine: () => S.walk, _track: () => ({ fix: null }), _arrive: () => { S.arrived++; }, _ended: () => { S.walk = null; S.ended = (S.ended | 0) + 1; }, onPoll() {} }, GW: { walkHome() {} },
    HOMEZONE: { home: () => (o.home === undefined ? HOME : o.home) }, PRIVACY: { inHome: (a, b) => { const h = o.home === undefined ? HOME : o.home; return !!h && haversine(a, b, h.lat, h.lng) < 200; } },
    BARS: { around: (a, b, r) => ({ bars: [{ name: "Pitchers", lat: 60.14997, lng: 15.18679 }, { name: "La Parma", ...LA_PARMA }].map((x) => ({ bar: x, d: haversine(a, b, x.lat, x.lng) })).filter((x) => x.d <= r).sort((x, y) => x.d - y.d), places: [] }) },
    FASTPOS: { last: o.fix === null ? null : { at: (o.fix && o.fix.at) || now - 5000, pos: { coords: { latitude: (o.fix || HOME).lat, longitude: (o.fix || HOME).lng, accuracy: (o.fix && o.fix.acc) || 20 } } } },
    PN: { s: { authed: true, client: { functions: { invoke: (n, x) => A.invoke(n, x.body) } } }, PUSH_ON: true, rpc: (n, b) => A.rpc(n, b), parseData: (d) => d, toast: (t, x) => A.toast(t, x), mod() {}, mods: (fn, a, b) => log.push(["mods", fn, a, b]), towns: { areaNow: () => "Ludvika" } } };
  w.PNDS = { _A: () => A }; w.window = w; w.globalThis = w;
  vm.createContext(w);
  for (const f of (o.files || ["later", "alarm", "hemma", "sos", "care"]).filter((x) => fs.existsSync(path.join(DOCS, "js", x + ".js")))) vm.runInContext(fs.readFileSync(path.join(DOCS, "js", f + ".js"), "utf8"), w, { filename: f + ".js" });
  const settle = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); await new Promise((r) => setImmediate(r)); for (let i = 0; i < 60; i++) await Promise.resolve(); };
  const P = { w, A, S, calls, toasts, log, store, doc, nav, settle, PN: w.PN, ikv: () => ikv,
    rpcs: (n) => calls.filter((c) => c.rpc === n && c.net), pushes: (e) => calls.filter((c) => c.push === e && c.net), tries: (n) => calls.filter((c) => c.rpc === n || c.push === n), lines: () => calls.filter((c) => c.rpc === "post_group_msg" && c.net).map((c) => c.body.p_body),
    // let the clock run: each timer in its turn
    run: async (ms) => { const to = now + ms; for (;;) { await settle(); const t = timers.filter((x) => x.at <= to).sort((a, b) => a.at - b.at)[0]; if (!t) break; now = Math.max(now, t.at); if (t.every) t.at = now + t.every; else timers.splice(timers.indexOf(t), 1); t.f(); } now = to; await settle(); },
    now: () => now, setNow: (t) => { now = t; }, online: async (v) => { net = v; nav.onLine = v && !o.wrongFlag; (on[v ? "online" : "offline"] || []).forEach((f) => f()); await settle(); },
    text: () => doc.body.textContent, card: () => doc.body.all().find((e) => e.cls.has("al-card") && !e.hidden) || null,
    btn: (re) => doc.body.all().filter((e) => (e.tagName === "BUTTON" || e.tagName === "A") && re.test(e.textContent))[0] || null };
  return P;
}
