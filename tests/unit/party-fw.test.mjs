// Lane party (1 Jan 2027): the fireworks as numbers (js/fwplan.js) and the nights / the clock (js/seasonfw.js).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadScript, DOCS } from "./load.mjs";

const PNx = () => loadScript("js/fwplan.js").PN.fw;
const fw = PNx(), plan = (o) => fw.make(Object.assign({ id: "ny|51000001", show: "night", pal: "newyear", fig: ["2027", "heart"], txt: "2027" }, o));
const SHOWS = ["night", "big", "calm", "hurra", "salute"];

test("fireworks: the same id gives the same rockets on every phone; another id gives another show", () => {
  const a = plan(), b = PNx().make({ id: "ny|51000001", show: "night", pal: "newyear", fig: ["2027", "heart"], txt: "2027" });
  assert.equal(a.n, b.n); assert.deepEqual(Buffer.from(a.S.buffer).toString("base64"), Buffer.from(b.S.buffer).toString("base64"));
  assert.notEqual(JSON.stringify(plan({ id: "ny|51000002" }).shells), JSON.stringify(a.shells));
  const src = fs.readFileSync(path.join(DOCS, "js/fwplan.js"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/Math\.random|Date\.|performance\./.test(src), "no chance and no clock in the plan");
});

test("fireworks: a weak phone gets the same shells (time, place, kind, colour) with fewer stars", () => {
  for (const show of SHOWS) {
    const a = plan({ show }), l = plan({ show, light: true }), k = (p) => p.shells.map((s) => [s.t, s.k, s.x, s.y, s.R, s.c.join()].join("|"));
    assert.deepEqual([...k(a)], [...k(l)]); assert.ok(l.n < a.n * 0.62, show + ": " + l.n + " of " + a.n);
  }
});

test("fireworks: never more than 3 lights start in one second, each at most 0.20; the small flashes never fill a quarter of the field of view", () => {
  for (const show of SHOWS) for (let i = 0; i < 40; i++) {
    const p = plan({ show, id: "flash|" + i, txt: "2027" });
    for (const l of p.lights) { assert.ok(l.a <= 0.2 + 1e-9); assert.ok(p.lights.filter((x) => x.t >= l.t && x.t < l.t + 1).length <= 3, show + " " + i); }
    // WCAG 2.3.1: 25 % of a field of 341 x 256 px = 21 824 px. A flash lives 0.3 s and is at most 1.5 x 1.25 x r wide at its weak edge (half of it is bright)
    for (const h of p.hearts) { const sum = p.hearts.filter((x) => x.t > h.t - 0.3 && x.t <= h.t).reduce((s, x) => s + Math.PI * (x.r * 0.9) ** 2, 0); assert.ok(sum < 21824, show + " " + i + ": " + sum); }
  }
});

test("fireworks: dim flashing lights = no veil, no flash, no light on the ground, no star that blinks", () => {
  for (const show of SHOWS) { const p = plan({ show, dim: true }); assert.equal(p.veil, 0); assert.equal(p.lights.length, 0); assert.equal(p.hearts.length, 0);
    for (let i = 0; i < p.n; i++) assert.ok(!(p.S[i * fw.F + 14] > 0)); }
});

test("fireworks: an evening has 3 pauses, a picture, and the last shell is the largest golden crown, alone", () => {
  for (const [show, want] of [["night", 27], ["big", 36]]) for (let i = 0; i < 20; i++) {
    const p = plan({ show, id: "form|" + i }), t = p.shells.map((s) => s.t), gaps = t.slice(1).map((x, j) => x - t[j]), last = p.shells[p.shells.length - 1];
    assert.equal(p.dur, want); assert.ok(gaps.filter((g) => g >= 1.8).length >= 3, show + " pauses " + gaps.map((g) => g.toFixed(1)).join(" "));
    assert.equal(last.k, "willow"); assert.ok(p.shells.every((s) => s === last || s.R < last.R));
    assert.ok(p.shells.some((s) => /txt|heart|star/.test(s.k))); assert.ok(last.t + 4 <= p.dur + 1.5);
  }
});

test("fireworks: never more stars than an iPhone can take (1 500 alive, 700 on a weak phone)", () => {
  for (const show of SHOWS) for (let i = 0; i < 12; i++) for (const light of [false, true]) {
    const p = plan({ show, id: "n|" + i, light }); let mx = 0; for (let t = 0; t < p.dur; t += 0.1) mx = Math.max(mx, fw.alive(p, t));
    assert.ok(mx <= (light ? 700 : 1500), show + " " + mx); assert.ok(p.n < 6000, show + " n " + p.n);
  }
});

test("fireworks: the window of living stars never leaves one out, and a phone that comes late sees the same star", () => {
  const p = plan();
  for (let t = 0; t < p.dur; t += 0.37) { const [a, b] = fw.span(p, t); for (let i = 0; i < p.n; i++) { const o = i * fw.F, u = t - p.S[o]; if (u >= 0 && u <= p.S[o + 1] + p.S[o + 7]) assert.ok(i >= a && i < b, "star " + i + " at " + t); } }
  const q = fw.at(p.S, 40 * fw.F, 0.8), q2 = PNx().at(plan().S, 40 * fw.F, 0.8); assert.deepEqual([...q], [...q2]);
});

test("fireworks: the first digits of a year are readable lines of stars", () => {
  const p = plan({ show: "one", shell: "2027", id: "y" }); assert.ok(p.shells[0].k === "txt" && p.n > 60 && p.n < 140, String(p.n));
});

/* ---------- when (js/seasonfw.js) ---------- */
const load = () => { const w = loadScript("js/seasonclock.js", { setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {} });
  w.document = { addEventListener() {}, readyState: "loading", hidden: false }; loadInto(w, "js/seasonfw.js"); return w; };
import vm from "node:vm";
const loadInto = (w, rel) => vm.runInContext(fs.readFileSync(path.join(DOCS, rel), "utf8"), vm.isContext(w) ? w : vm.createContext(w), { filename: rel });
const w = load(), ms = (iso) => (w.PNSeason._sthlmMs || w.PNSeason._wallMs)(iso), at = (iso, s = 0) => w.PNSkyFx._slot(ms(iso) + s * 1000);

test("fireworks by the clock: 100 shows in an hour, the big one exactly at midnight, the same number for all who look at the same moment", () => {
  const m = at("2027-01-01T00:00"); assert.equal(m.show, "big"); assert.equal(m.t0, ms("2027-01-01T00:00"));
  assert.equal(at("2027-01-01T00:00", 35).i, m.i); assert.equal(at("2027-01-01T00:00", 36).i, m.i + 1); assert.equal(at("2027-01-01T00:00", 36).show, "night");
  const e = at("2027-01-01T20:00", 20); assert.equal(e.show, "night"); assert.equal(e.id, at("2027-01-01T20:00", 3).id); assert.equal(e.i % 25, 0);   // a full quarter starts a show
  assert.equal(at("2027-01-01T20:15").i % 25, 0);
});

test("fireworks: the nights. New Year, the golden year's last evenings, Lunar New Year 5-6 February, Valborg; no other night", () => {
  for (const d of ["2027-01-01T00:30", "2027-01-01T15:30", "2027-01-01T17:00", "2027-01-01T23:59", "2027-01-02T19:00", "2027-01-03T22:30", "2027-02-05T18:00", "2027-04-30T22:00", "2028-01-01T00:00", "2028-01-25T19:00"]) assert.ok(at(d), d);
  for (const d of ["2026-12-31T23:30", "2027-01-01T04:00", "2027-01-01T12:00", "2027-01-01T14:30", "2027-01-02T14:00", "2027-01-04T20:00", "2027-02-04T20:00", "2027-02-06T00:20", "2027-02-06T20:00", "2027-02-07T20:00", "2027-04-30T18:00", "2027-05-01T22:00", "2027-06-25T22:00", "2027-07-10T22:00"]) assert.equal(at(d), null, d);
  assert.equal(at("2027-02-05T20:00").f.once, true, "Sweden: one show on the eve, not one at each start of the app (review 1 Jan 2027)"); assert.equal(at("2027-02-05T20:00").f.pal, "lunar"); assert.equal(at("2027-04-30T22:00").f.pal, "valborg");
  assert.equal(at("2027-01-02T19:00").f.once, true); assert.ok(!at("2027-01-01T19:00").f.once);
});

test("fireworks follow the country of the phone: Valborg in Sweden and Finland, the Lunar New Year of Korea and Mongolia on their own day", () => {
  const me = w.PNCal.me; const as = (cc, langs, d) => { w.PNCal.me = () => ({ cc, langs }); try { return at(d); } finally { w.PNCal.me = me; } };
  assert.ok(as("se", ["sv"], "2027-04-30T22:00")); assert.ok(as("fi", ["fi"], "2027-04-30T22:00")); assert.ok(as("es", ["sv"], "2027-04-30T22:00"), "a Swede in Spain");
  assert.equal(as("de", ["de"], "2027-04-30T22:00"), null); assert.equal(as("us", ["en"], "2027-04-30T22:00"), null);
  assert.ok(as("vn", ["vi"], "2027-02-06T00:20")); assert.ok(!as("vn", ["vi"], "2027-02-06T20:00").f.once, "the people who celebrate it: each hour"); assert.equal(as("cn", ["zh"], "2027-02-06T00:00").show, "big"); assert.equal(as("us", ["en"], "2027-02-06T20:00").f.once, true); assert.equal(as("se", ["sv"], "2027-02-06T20:00"), null, "6 February is the day of the Sami"); assert.ok(!as("se", ["sv", "zh"], "2027-02-06T20:00").f.once, "a Chinese speaker in Sweden"); assert.equal(as("kr", ["ko"], "2027-02-05T20:00"), null);
  assert.ok(as("kr", ["ko"], "2027-02-06T20:00")); assert.equal(as("kr", ["ko"], "2027-02-07T00:00").show, "big"); assert.ok(as("mn", ["mn"], "2027-02-07T18:00")); assert.equal(as("se", ["sv"], "2027-02-07T18:00"), null);
});

test("the switch for flashing lights stands in Lager and in Inställningar the whole year (before: only in Lager, only near a night with a show; review 2 Jan 2027, party-g)", () => {
  const rows = [], add = { appendChild: (x) => rows.push(x) }, now = w.PNSeason.clock, mem = {}; w.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
  const go = (d) => { w.PNSeason.clock = () => ms(d); rows.length = 0; w.PNSkyFx.lagerRow(add, (icon, t, sub, on, cls, flip) => ({ t, on, cls, flip })); return rows[0]; };
  for (const d of ["2026-11-12T20:00", "2026-12-25T12:00", "2027-01-01T20:00", "2027-03-20T20:00", "2027-07-10T12:00"]) assert.equal(go(d).t, "Dämpa blinkande ljus", d);
  const r = go("2027-03-20T20:00"); assert.equal(r.on, false); assert.equal(r.flip(), true); assert.equal(mem.pn_dimflash, "1"); assert.equal(w.PNSkyFx.dim(), true); assert.equal(go("2027-03-20T20:00").on, true);
  // the same setting on the page Notiser & ljud
  const el = () => { const e = { kids: [], attr: {}, setAttribute: (k, v) => { e.attr[k] = v; }, appendChild: (x) => e.kids.push(x), addEventListener: (t, f) => { e["on" + t] = f; } }; return e; }, stage = Object.assign(el(), { querySelector: () => null }), mk = w.document.createElement; w.document.createElement = el;
  w.PNSkyFx.settingRow(stage); w.document.createElement = mk; const [label, sw] = stage.kids[0].kids; assert.equal(label.textContent, "Dämpa blinkande ljus"); assert.equal(sw.attr.role, "switch"); assert.equal(sw.attr["aria-checked"], "true"); sw.onclick(); assert.equal(sw.attr["aria-checked"], "false"); assert.equal(mem.pn_dimflash, undefined); w.PNSeason.clock = now;
  const ui = fs.readFileSync(path.join(DOCS, "js/pnui.js"), "utf8"), a = ui.indexOf("function lagerRows("), b = ui.indexOf("function openMore("); assert.match(ui.slice(a, b), /F\.lagerRow\(list, swRow\)/);
  const st = fs.readFileSync(path.join(DOCS, "js/app-settings.js"), "utf8"), c = st.indexOf("function soundRow("); assert.match(st.slice(c, st.indexOf("\n  function ", c + 10)), /PNSkyFx\.settingRow\(stage\)/); assert.match(st, /Push, ljud, blinkande ljus/);
});

test("fireworks: a night that only the season calendar knows gets a show too", () => {
  const w2 = load(), old = w2.PNSeason._at; w2.PNSeason._at = (t) => { const s = old(t); s.map.fireworks = true; s.key = "oldny"; return s; };
  const s = w2.PNSkyFx._slot((w2.PNSeason._sthlmMs || w2.PNSeason._wallMs)("2027-01-14T00:00")); assert.equal(s.show, "big"); assert.equal(s.f.pal, "newyear"); assert.equal(at("2027-01-14T00:00"), null);
});

test("fireworks: one busy moment does not take the smoke for the whole evening (the next show gets one step back)", async () => {
  const w3 = load(), st = { lod: 2, frames: 0, calls: 0 }; loadInto(w3, "js/fwplan.js"); w3.performance = { now: () => 0 };
  w3.PN.fwgl = { stats: st, end() {}, hide() {}, draw: () => true }; w3.PNSky = { active: () => [], ctx: () => ({ w: 390, h: 844, R: 2 }), holes: () => [], add: (x) => x, stop() {} };
  for (const want of [1, 0, 0]) { w3.PNSkyFx._scene({ id: "n|1", show: "night", pal: "newyear", fig: ["heart"], txt: "2027" }); await new Promise((r) => setTimeout(r, 5)); assert.equal(st.lod, want); }
  const src = fs.readFileSync(path.join(DOCS, "js/seasonfw.js"), "utf8"); assert.match(src, /now - born > 2500\) pace\(now, sc\)/);   // the first 2.5 s do not count
});

test("fireworks: the small salute stays on the screen when the golden year stands at the edge or high up", () => {
  const far = plan({ show: "salute", id: "s", lean: 90, top: 110 }), near = plan({ show: "salute", id: "s" });
  for (const s of far.shells) { assert.ok(s.x >= 90 - 62 - 8 && s.x <= 90 + 64 + 8, String(s.x)); assert.ok(s.y <= 110 && s.y >= 64); assert.ok(Math.abs(s.x0) <= 34, "the rocket still starts at the sign"); }
  assert.ok(near.shells.every((s) => s.y >= 150 && s.y <= 210)); assert.equal(far.lights.length, 0);
});
