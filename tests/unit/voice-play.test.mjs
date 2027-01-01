// research T12 (1 Jan 2027): the voice message in the group chat. Real code: js/after.js (row, server, microphone) + js/voicerec.js (player).
// Before: a tap on "pause" started the same clip again on top of itself, two clips talked at once, the wave never filled, an Android sent
// WebM first (silent on an older iPhone), and with "Ljud" on an iPhone gave no microphone.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { makeWin } from "./minidom.mjs";
import { functionSource, DOCS } from "./load.mjs";
const rd = (f) => readFileSync(DOCS + "/" + f, "utf8"), nap = (ms) => new Promise((r) => setTimeout(r, ms || 0));
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36";

// an <audio> that a test moves by hand. all = every one that the app has made
function sound(all) {
  return class {
    constructor(u) { this._l = {}; this.paused = true; this.ended = false; this.currentTime = 0; this.duration = NaN; this._src = ""; all.push(this); if (u) this.src = u; }
    get src() { return this._src; } set src(v) { this._src = String(v); this.paused = true; this.ended = false; this.currentTime = 0; }
    addEventListener(e, f) { (this._l[e] = this._l[e] || []).push(f); } _fire(e) { (this._l[e] || []).forEach((f) => f({ type: e })); if (this["on" + e]) this["on" + e]({ type: e }); }
    play() { if (this.ended) this.currentTime = 0; this.ended = false; this.paused = false; this._fire("play"); this._fire("playing"); return Promise.resolve(); }
    pause() { if (!this.paused) { this.paused = true; this._fire("pause"); } }
    _to(t) { this.currentTime = t; this._fire("timeupdate"); } _end() { this.paused = true; this.ended = true; this._fire("pause"); this._fire("ended"); }
  };
}
function chat(o) {
  o = o || {};
  const all = [], said = [], asked = [], w = makeWin(), d = w.document, types = [];
  w.requestAnimationFrame = (f) => { const t = setTimeout(f, 5); t.unref(); return t; }; w.cancelAnimationFrame = clearTimeout; w.navigator = { userAgent: o.ua || IPHONE, audioSession: { type: "ambient" }, mediaDevices: { getUserMedia: () => { types.push(w.navigator.audioSession.type); return o.noMic ? Promise.reject(new Error("no")) : Promise.resolve({ getTracks: () => [{ stop() {} }] }); } } };
  w.Audio = sound(all); w.Blob = class { constructor(p, x) { this.type = x && x.type; this.size = 500; } }; w.URL = { createObjectURL: () => "blob:" + (++chat.n) }; w.atob = atob; w.Uint8Array = Uint8Array;
  w.MediaRecorder = class { constructor(s, x) { this.mimeType = x && x.mimeType; this.state = "inactive"; chat.rec = this; } start() { this.state = "recording"; } stop() { this.state = "inactive"; this.onstop(); } static isTypeSupported(t) { return !o.only || o.only.includes(t); } };
  const make = d.createElement.bind(d); d.createElement = (t) => { const e = make(t); if (t === "audio") e.canPlayType = () => "maybe"; return e; };
  w.el = (t, a, kids) => { const e = d.createElement(t); for (const k in a || {}) { if (k === "text") e.textContent = a[k]; else if (k === "html") e.innerHTML = a[k]; else e.setAttribute(k, a[k]); } (kids || []).forEach((k) => k && e.appendChild(k)); return e; };
  w.A = { el: w.el, LIVE: true, toast: (t) => said.push(t), parseData: (x) => x }; w.L = (s) => s; w.U = { timeHM: () => "23:10" }; w.off = {}; w.codeOf = (e) => e.code; w.rows = (r) => (r && r.data) || []; w.invoke = () => {};
  w.DIALEKT = { v: (k, i, x, t) => t }; w.FX = { vibrate() {} };
  w.call = (n, p) => { if (n !== "voice_audio") return Promise.resolve({ data: [] }); asked.push([n, p]); return o.slow ? new Promise((r) => { o.slow.push(() => r({ data: { b64: "AAAA", mime: "audio/mp4" } })); }) : Promise.resolve(o.gone ? { error: { code: "voice_not_found" } } : { data: { b64: "AAAA", mime: "audio/mp4" } }); };
  const c = vm.createContext(w), src = rd("js/after.js");
  vm.runInContext("var VOICE_MAX_MS = 5000, VOICE_MAX_BYTES = 60 * 1024, audioUrls = {};", c);
  for (const f of ["recOK", "pickMime", "canPlay", "blobB64", "voiceRow", "insertSorted", "playVoice", "chatOpen"]) vm.runInContext(functionSource(src, f), c, { filename: "after.js" });
  vm.runInContext(rd("js/voicerec.js"), c, { filename: "voicerec.js" });
  const list = d.createElement("ul"), input = d.createElement("div"); d.body.appendChild(list); d.body.appendChild(input); input.appendChild(d.createElement("input")); input.appendChild(d.createElement("button"));
  const row = (id, ms) => { const li = w.voiceRow({ id, mime: "audio/mp4", dur_ms: ms || 4000, name: "Lisa", created_at: "2027-01-01T22:10:00Z" }, {}); list.appendChild(li); return li.querySelector(".af-play"); };
  return { w, d, list, input, all, said, asked, types, row, talks: () => all.filter((a) => !a.paused && /^blob:/.test(a.src)), tap: async (b) => { w.playVoice(b); await nap(); await nap(); },
    full: (b) => b.querySelectorAll(".af-wave i").filter((x) => x.classList.contains("f")).length };
}
chat.n = 0;

test("tap = play, tap = pause, tap = go on from the same place; never the same clip twice at once", async () => {
  const p = chat(), b = p.row(1);
  await p.tap(b); assert.equal(p.talks().length, 1); const a = p.talks()[0]; a.duration = 4; a._to(1.5);
  await p.tap(b); assert.equal(p.talks().length, 0, "the button shows pause, so it must pause");
  await p.tap(b); assert.equal(p.talks().length, 1); assert.equal(p.talks()[0].currentTime, 1.5, "it goes on, it does not start again");
  assert.equal(p.asked.length, 1, "the clip is fetched once");
});
test("another clip stops the first one; after the end a tap plays it from the start", async () => {
  const p = chat(), b = p.row(1), c = p.row(2);
  await p.tap(b); await p.tap(c); assert.equal(p.talks().length, 1); assert.equal(b.classList.contains("on"), false); assert.equal(c.classList.contains("on"), true);
  p.talks()[0]._end(); assert.equal(p.talks().length, 0); assert.equal(c.classList.contains("on"), false); assert.equal(p.full(c), 0);
  await p.tap(c); assert.equal(p.talks().length, 1); assert.equal(p.talks()[0].currentTime, 0);
});
test("two quick taps on two clips while the first one still loads: only the last one talks", async () => {
  const slow = [], p = chat({ slow }), b = p.row(1), c = p.row(2);
  p.w.playVoice(b); p.w.playVoice(c); slow[1](); await nap(); slow[0](); await nap(); await nap();
  assert.equal(p.talks().length, 1); assert.equal(c.classList.contains("on"), true); assert.equal(b.classList.contains("on"), false);
});
test("the wave fills from the left, also for a clip with no length in the file, and it stays on pause", async () => {
  const p = chat(), b = p.row(1, 4000);
  await p.tap(b); const a = p.talks()[0]; assert.equal(p.full(b), 0);
  a.duration = 4; a._to(2); await nap(40); assert.equal(p.full(b), 6, "half the time = 6 of 12 bars");
  a.duration = Infinity; a._to(3); await nap(40); assert.equal(p.full(b), 9, "the server knows the length: 4 s");
  await p.tap(b); assert.equal(p.full(b), 9);
  const css = rd("social2.css").replace(/\/\*[\s\S]*?\*\//g, ""); assert.match(css, /\.af-wave i\.f\{[^}]*--ds-amber/); assert.doesNotMatch(css, /\.on \.af-wave i\{/);
});
test("the chat closes = silence; a clip that is gone says so", async () => {
  const p = chat(), b = p.row(1); await p.tap(b); p.list.remove(); await nap(40); assert.equal(p.talks().length, 0);
  const q = chat({ gone: true }), c = q.row(1); await q.tap(c); assert.deepEqual(q.said, ["Röstskålen har gått ut (05:00)."]); assert.equal(q.talks().length, 0); await q.tap(c); assert.equal(q.said.length, 2, "the button still works");
});
test("iPhone: the <audio> starts inside the tap (the clip comes later), and the ring switch does not silence it", async () => {
  const slow = [], p = chat({ slow }), b = p.row(1); p.w.playVoice(b); assert.equal(p.all.length, 1, "made in the tap"); assert.equal(p.all[0].paused, false, "and playing (10 ms of silence)");
  slow[0](); await nap(); await nap(); assert.equal(p.all.length, 1, "the same <audio> plays the clip"); assert.equal(p.w.navigator.audioSession.type, "playback");
  p.talks()[0]._end(); assert.equal(p.w.navigator.audioSession.type, "ambient", "back: our small sounds mix with the music again");
});
test("a new clip: AAC in MP4 first (every phone plays it), WebM only when there is nothing else; Windows keeps Opus (60 KB)", () => {
  assert.equal(chat({ ua: ANDROID }).w.pickMime(), "audio/mp4;codecs=mp4a.40.2"); assert.equal(chat({ ua: IPHONE }).w.pickMime(), "audio/mp4;codecs=mp4a.40.2");
  assert.equal(chat({ ua: IPHONE, only: ["audio/mp4"] }).w.pickMime(), "audio/mp4"); assert.equal(chat({ ua: ANDROID, only: ["audio/webm", "audio/webm;codecs=opus"] }).w.pickMime(), "audio/webm;codecs=opus");
  assert.equal(chat({ ua: WINDOWS }).w.pickMime(), "audio/webm;codecs=opus"); assert.equal(chat({ only: [] }).w.pickMime(), "");
  const ok = /^audio\/(webm|ogg|mp4|aac|mpeg|x-m4a)(; ?codecs="?[a-z0-9.,]{1,30}"?)?$/;   // post_voice (SQL)
  for (const t of ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus"]) assert.match(t, ok);
});
test("iPhone with our sounds on: the microphone opens in its own mode, no clip talks into it, and after it the sounds mix with the music again", async () => {
  // the finger itself is tested in hands.test.mjs: here a press starts the recorder and a lift stops it
  const open = (p) => {
    p.w.VOICEREC.wire = (mic, o) => { mic.addEventListener("pointerdown", (e) => o.start(e)); mic.addEventListener("pointerup", () => o.stop()); return { on() {}, off() {}, ended() {} }; };
    p.w.chatOpen({ id: "g" }, { list: p.list, input: p.input, alive: () => true }); return p.input.querySelector(".af-mic");
  };
  const p = chat(), b = p.row(1); await p.tap(b); const mic = open(p);
  mic.fire("pointerdown"); assert.equal(p.talks().length, 0, "silence first"); assert.deepEqual(p.types, ["play-and-record"], "ambient = no microphone");
  await nap(); await nap(); mic.fire("pointerup"); assert.equal(p.w.navigator.audioSession.type, "ambient");
  const q = chat({ noMic: true }); open(q).fire("pointerdown"); await nap(); await nap(); assert.equal(q.w.navigator.audioSession.type, "ambient", "the person said no");
});
