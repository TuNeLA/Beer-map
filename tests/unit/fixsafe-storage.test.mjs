// Lane fixsafe, 2 January 2027: the storage of the phone is full or forbidden (hunt-cross 1, 3, 4, 5, 12, 13, hunt-bars-21, hunt-map3d-8). One repair in docs/js/util.js.
// The real files run in tests/unit/home-rig.mjs; here with the real util.js, because that is the repair.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { phone } from "./home-rig.mjs";
import { DOCS, findFunction } from "./load.mjs";

const FILES = ["util", "later", "alarm", "hemma", "where", "sos", "care"], src = (f) => fs.readFileSync(DOCS + "/js/" + f + ".js", "utf8");
const full = (o) => { const p = phone({ files: [], ...o }); p.w.localStorage.setItem = () => { throw new Error("QuotaExceededError"); }; FILES.forEach((f) => vm.runInContext(src(f), p.w, { filename: f + ".js" })); return p; };

test("full storage: 'Jag är hemma' in Följ mig hem ends the walk and tells the friends, with and without a network (hunt-cross-1)", async () => {
  for (const net of [true, false]) {
    const p = full({ walk: { id: 5, live: true, status: "on" } }); if (!net) await p.online(false);
    p.PN.home.door().click(); await p.run(4000); if (!net) await p.online(true); await p.run(120e3);
    assert.equal(p.rpcs("walk_end").length >= 1, true, "the walk ends at the server, network " + net); assert.equal(p.pushes("walk_home").length, 1, "one push, network " + net);
  }
});
test("full storage: 'Ångra' after 'Jag är hemma' reaches the group (hunt-cross-3)", async () => {
  const p = full(); p.PN.home.door().click(); await p.run(3000); p.btn(/Ångra/).click(); await p.run(60e3);
  assert.equal(p.rpcs("unmark_home").length, 1); assert.deepEqual(p.lines(), ["Jag är inte hemma än. Det blev fel nyss.", "Jag är inte hemma än. Det blev fel nyss."]);
});
test("full storage: what a file writes is there for the next read, and setJSON says that it is only for now (hunt-cross 4, 5, 12, 13, hunt-map3d-8)", () => {
  const p = full(), ls = p.w.localStorage, U = p.w.U; ls.setItem("olnu.ghostMode", "1"); assert.equal(ls.getItem("olnu.ghostMode"), "1"); assert.equal(U.ls.get("olnu.ghostMode", "0"), "1");
  assert.equal(U.ls.setJSON("olnu.home", { lat: 60, lng: 15 }), false); assert.equal(U.ls.getJSON("olnu.home", null).lat, 60); assert.equal(U.ls.kept("olnu.home"), false);
  U.ls.del("olnu.home"); assert.equal(U.ls.getJSON("olnu.home", null), null); assert.equal(U.ls.kept("olnu.home"), true);
  assert.throws(() => ls.setItem("olnu.snap", "x".repeat(50000)), "a big copy of the map is not kept in the memory: its own file knows what to do");
});
test("the storage has room again: the next write goes there and the memory forgets it", () => {
  const p = phone({ files: [] }), ls = p.w.localStorage, real = ls.setItem; let no = true; ls.setItem = (k, v) => { if (no) throw new Error("QuotaExceededError"); return real(k, v); }; vm.runInContext(src("util"), p.w);
  ls.setItem("a", "1"); assert.equal(p.store.has("a"), false); no = false; ls.setItem("a", "2"); assert.equal(p.store.get("a"), "2"); assert.equal(ls.getItem("a"), "2"); assert.equal(p.w.U.ls.setJSON("b", 1), true);
});
test("'Block all cookies': even the name localStorage throws. The app gets a storage in the memory", () => {
  const w = { document: { addEventListener() {} }, navigator: {}, Intl, Date, JSON, Object, String, Math, RegExp, isFinite, parseInt, Error }; w.window = w; Object.defineProperty(w, "localStorage", { configurable: true, get() { throw new Error("SecurityError"); } });
  vm.createContext(w); vm.runInContext(src("util"), w); w.U.ls.set("olnu.x", "1"); assert.equal(w.U.ls.get("olnu.x", "0"), "1"); assert.equal(vm.runInContext("localStorage.getItem('olnu.x')", w), "1"); assert.equal(vm.runInContext("localStorage.length", w), 1);
});
test("a real Storage: the repair sits on its prototype, and sessionStorage is not touched", () => {
  class Storage { constructor() { this.m = new Map(); } setItem(k, v) { if (this.no) throw new Error("QuotaExceededError"); this.m.set(k, String(v)); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } removeItem(k) { this.m.delete(k); } }
  const w = { document: { addEventListener() {} }, navigator: {}, Intl, Date, JSON, Object, String, Math, RegExp, isFinite, parseInt, Storage, localStorage: new Storage(), sessionStorage: new Storage() }; w.window = w; vm.createContext(w); vm.runInContext(src("util"), w);
  w.localStorage.no = w.sessionStorage.no = true; w.localStorage.setItem("a", "1"); assert.equal(w.localStorage.getItem("a"), "1"); assert.throws(() => w.sessionStorage.setItem("a", "1")); assert.equal(Object.keys(w.localStorage).includes("setItem"), false);
});
test("the texts are true: 'Hemzonen är sparad' and 'Kläderna är sparade' only when the phone kept them (hunt-cross-5, hunt-bars-21)", () => {
  assert.match(src("homezone"), /if \(!U\.ls\.setJSON\(KEY, \{ lat: st\.lat[^\n]*\)\) A\.toast\(L\("Mobilen är full\. Hemzonen gäller bara tills du stänger appen/);
  const said = [], W = { PN: { toast: (t) => said.push(t) }, U: { ls: { kept: () => false } } }, tap = new Function("W", "store", "worn", "fits", "same", "wear", "L", "KEY", findFunction("tapFit", "avatar-rooms.js").src + "; return tapFit;")(W, (v) => v || {}, () => ({}), () => {}, () => false, () => {}, (s) => s, "k");
  tap({ draft: {}, saving: true }, "vardag", "Vardag"); W.U.ls.kept = () => true; tap({ draft: {}, saving: true }, "vardag", "Vardag"); assert.deepEqual(said, ["Kunde inte spara. Mobilen är full.", "Kläderna är sparade som Vardag."]);
});
