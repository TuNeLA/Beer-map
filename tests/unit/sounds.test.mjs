// research T12 (1 Jan 2027): one sound = one meaning (js/juice.js). Before, the glass (clink) stood for about 25 things: a medal, a check-in,
// an invitation, a saved setting ... and it was 10 dB louder than every other sound.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import { makeWin } from "./minidom.mjs";
import { DOCS } from "./load.mjs";
const rd = (f) => readFileSync(DOCS + "/js/" + f, "utf8"), SR = 48000;

// the real fx.js + juice.js with a speaker that keeps what it gets
function app(o) {
  const w = makeWin(), out = [], node = () => ({ connect() {}, gain: {}, threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, playbackRate: {}, start() { out.push(this.buffer.d); } });
  let woke = 0; w.AudioContext = class { constructor() { this.sampleRate = SR; this.state = (o && o.state) || "running"; this.currentTime = 0; } resume() { woke++; return Promise.resolve(); } createGain() { return node(); } createDynamicsCompressor() { return node(); } createBufferSource() { return node(); }
    createBuffer(c, n) { const d = new Float32Array(n); return { d, getChannelData: () => d }; } };
  w.Float32Array = Float32Array; w.DIALEKT = { list: (a, l) => l, v: (k, i, x, t) => t }; w.OLNU_STORE = !!(o && o.store); w.setTimeout = () => 0; w.DIALEKT.list = (a, l) => l;
  w.U = { isIOS: () => false, ls: { get: (k, d) => (k === "olnu.mute" ? (o && o.off ? "1" : "0") : d), set() {}, getJSON: (k, d) => d, setJSON() {} } };
  const c = vm.createContext(w); for (const f of ["fx.js", "juice.js"]) vm.runInContext(rd(f), c, { filename: f });
  return { S: w.FX.sound, out, woke: () => woke, play(n) { out.length = 0; w.FX.sound[n](); return out[0]; } };
}
const peak = (d) => d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
// how loud, for an ear (ITU-R BS.1770 filter, the whole sound in one 400 ms window), in dB
function loud(d) {
  const f = (x, b, a) => { const y = new Float64Array(x.length); for (let i = 0; i < x.length; i++) y[i] = b[0] * x[i] + b[1] * (x[i - 1] || 0) + b[2] * (x[i - 2] || 0) - a[1] * (y[i - 1] || 0) - a[2] * (y[i - 2] || 0); return y; };
  const y = f(f(d, [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585]), [1, -2, 1], [1, -1.99004745483398, 0.99007225036621]);
  return -0.691 + 10 * Math.log10(y.reduce((s, x) => s + x * x, 0) / (SR * 0.4));
}
// the middle of the sound in Hz (how high it is): a plain count of the zero crossings in the loudest 60 ms
function pitch(d) { let best = 0, at = 0; const n = SR * 0.06; for (let i = 0; i + n < d.length; i += 480) { let e = 0; for (let j = i; j < i + n; j++) e += d[j] * d[j]; if (e > best) { best = e; at = i; } } let z = 0; for (let j = at + 1; j < at + n; j++) if ((d[j] >= 0) !== (d[j - 1] >= 0)) z++; return z / 2 / 0.06; }
const SET = ["clink", "ok", "door", "found", "home"];

test("five sounds, each under 0.7 s, soft at the end, never near the limit, no broken number", () => {
  const a = app();
  for (const n of SET) { const d = a.play(n); assert.ok(d, n + " plays"); assert.ok(d.length <= SR * 0.7, n + " is short"); assert.ok(peak(d) <= 0.5 && peak(d) > 0.1, n + " peak " + peak(d)); assert.ok(Math.abs(d[d.length - 1]) < 0.001, n + " ends in silence"); assert.ok(d.every(Number.isFinite), n); }
});
test("they are equally loud (within 6 dB): no sound jumps out of the phone", () => {
  const a = app(), L = SET.map((n) => loud(a.play(n))); assert.ok(Math.max(...L) - Math.min(...L) < 6, SET.map((n, i) => n + " " + L[i].toFixed(1)).join(", "));
});
test("an ear can tell them apart: glass is the highest, home the lowest, the door is under 'found'", () => {
  const a = app(), p = {}; for (const n of SET) p[n] = pitch(a.play(n));
  assert.ok(p.clink > 1.3 * p.found && p.found > 1.3 * p.door && p.door > 1.3 * p.home, JSON.stringify(p));
});
test("the glass means skål and nothing else; every other event asks for its own sound", () => {
  const glass = readdirSync(DOCS + "/js").filter((f) => f.endsWith(".js") && !["fx.js", "juice.js"].includes(f) && /\.clink\b\s*\(|sound\("clink"\)/.test(rd(f).replace(/\/\/.*$/gm, ""))).sort();
  assert.deepEqual(glass, ["app-crowd.js", "bold-bump.js", "bump.js", "delight.js"]);
  const S = app().S, used = new Set(); for (const f of readdirSync(DOCS + "/js").filter((x) => x.endsWith(".js"))) for (const m of rd(f).matchAll(/FX(?:\(\))?\.sound\.(\w+)\(/g)) used.add(m[1]);
  for (const n of used) assert.equal(typeof S[n], "function", "FX.sound." + n);
});
test("a drink gets no reward: the ÖL! answer is the same soft fizz as before, another drink only says 'saved', and the store build has no cheer", () => {
  assert.match(rd("drinks.js"), /FX\.sound\.ok\(\)/); assert.doesNotMatch(rd("drinks.js") + rd("app-beer.js"), /sound\.(found|clink)\(/); assert.equal(app({ store: true }).play("found"), undefined); assert.ok(app({ store: true }).play("home"), "home is a safety thing");
});
test("Ljud off = silence, for the new ones too", () => { const a = app({ off: true }); for (const n of SET) assert.equal(a.play(n), undefined, n); });
test("after a phone call an iPhone says 'interrupted': the next sound wakes the speaker (and the alarm does the same)", () => {
  for (const [state, n] of [["interrupted", 1], ["suspended", 1], ["running", 0], ["closed", 0]]) { const a = app({ state }); a.play("ok"); assert.equal(a.woke(), n, state); }
  assert.match(rd("alarm.js"), /own\.state !== "running"\) own\.resume\(\)/);
});
