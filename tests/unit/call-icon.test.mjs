// research T12 (1 Jan 2027): "Ring 112" and every other call button had the picture of a smartphone. Now phone = a handset (call), and
// mobile = the phone as a thing. An icon that means "call" may not be the icon that means "move the app to another phone".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import { DOCS } from "./load.mjs";
const rd = (f) => readFileSync(DOCS + "/js/" + f, "utf8");
const w = {}; w.window = w; const c = vm.createContext(w); for (const f of ["pnicons.js", "pnicons-more.js"]) vm.runInContext(rd(f), c, { filename: f });
const P = w.PNI;
test("phone is a handset and not the box of a smartphone; mobile is the smartphone", () => {
  assert.ok(P.has("phone") && P.has("mobile")); assert.ok(!P._I.phone.some((x) => /^r /.test(x)), "no box"); assert.ok(P._I.mobile.some((x) => /^r /.test(x)));
  assert.equal(P.emoji("\u{1F4DE}"), "phone"); assert.equal(P.emoji("\u260E"), "phone"); assert.equal(P.emoji("\u{1F4F1}"), "mobile"); assert.equal(P.emoji("\u{1F4F2}"), "mobile");
});
test("every button that calls (tel:) shows the handset; moving the app or using the whole screen does not", () => {
  const n = []; for (const f of readdirSync(DOCS + "/js").filter((x) => x.endsWith(".js"))) rd(f).split("\n").forEach((l, i) => { if (/tel:112/.test(l) && /(?:ic|icT|ico)\("(\w+)"|icon: "(\w+)"/.test(l) && !/"phone"/.test(l) && !/"sos"/.test(l)) n.push(f + ":" + (i + 1)); });
  assert.deepEqual(n, []); assert.match(rd("app-settings.js"), /setRow\("mobile", I18N\.L\("Flytta till annan/); assert.match(rd("hands.js"), /"hd-fit", "mobile"/);
});
