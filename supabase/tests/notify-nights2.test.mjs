// nights2 (0541, logs2 item 4): max 1 "ute" broadcast per night, the digest max once a week, what is held goes to the
// in-app list (ntf_feed). Pure block + the two runtime helpers (sliced from index.ts) with a fake admin. No Deno, no network.
// Run: node --experimental-strip-types supabase/tests/notify-nights2.test.mjs
// Old code (before nights2): fails at once ("nights2 runtime block not found" / uteCapped is not a function).
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, "../functions/notify-group/index.ts"), "utf8");
const pure = src.split("// ---- pure:start")[1]?.split("// ---- pure:end")[0];
assert.ok(pure, "pure block markers not found");
const a = src.indexOf("// ---- nights2 (0541) runtime"), b = src.indexOf("/** gate28 + v2:");
assert.ok(a > 0 && b > a, "nights2 runtime block not found");
const rt = src.slice(a, b).replace(/\nasync function (\w+)/g, "\nexport async function $1");
const tmp = join(mkdtempSync(join(tmpdir(), "olnu-n2-")), "n2.ts");
writeFileSync(tmp, "//" + pure + "\ntype Admin = any;\ntype Sub = { id: number; user_id: string };\n" + rt);
const m = await import(pathToFileURL(tmp).href);
let passed = 0;
const t = async (name, fn) => { await fn(); passed++; console.log("ok -", name); };

await t("uteCapped: broadcasts yes, direct answers no, other kinds no", () => {
  for (const tag of ["olnu-123-1", "olnu-123-f1", "olnu-checkin-b1", "olnu-skal2-9"]) assert.equal(m.uteCapped(tag), true, tag);
  for (const tag of ["olnu-come-5", "olnu-coming-5", "olnu-knuff-7", "olnu-eta-3", "olnu-msg-1", "olnu-sos-1", "olnu-digest", "olnu-ikvall-x", ""])
    assert.equal(m.uteCapped(tag), false, tag);
  assert.equal(m.UTE_NIGHT_MAX, 1); assert.equal(m.DIGEST_DAYS, 7);
});
await t("digestFeedRows: one row per held line, time + group in the body, why week", () => {
  const r = m.digestFeedRows("u1", ["21:04|Oskar är ute", "21:10|Lisa checkade in", "bad", "22:00|  "], "Ludvika Lager");
  assert.equal(r.length, 3);
  assert.deepEqual(r[0], { u: "u1", k: "digest", v: "", t: "Oskar är ute", b: "kl 21:04 · Ludvika Lager", url: "/", why: "week" });
  assert.equal(r[2].t, "bad"); assert.equal(r[2].b, "Ludvika Lager");
  assert.deepEqual(m.digestFeedRows("u1", null, null), []);
});

function fakeAdmin(answers) {
  const calls = [];
  return { calls, rpc: async (fn, args) => { calls.push([fn, args]); const x = answers[fn]; if (x instanceof Error) return { data: null, error: x }; return { data: typeof x === "function" ? x(args) : x, error: null }; } };
}
const job = (uid, tag, id = 1) => ({ sub: { id, user_id: uid }, p: { tag, title: tag }, cat: "ute" });

await t("uteNightGate: 1st ute of the night goes, the 2nd goes to the list (why ute1)", async () => {
  const kept = [job("A", "olnu-1-1"), job("A", "olnu-1-1", 2), job("A", "olnu-checkin-b"), job("B", "olnu-1-1"), job("C", "olnu-come-9"), job("D", "olnu-2-1")];
  const verdict = ["cap", "cap", "cap", "cap", "cap", "send"];
  const prefs = new Map([["D", { cap: 99 }]]);
  const feed = [];
  const admin = fakeAdmin({ push_kind_take: (x) => x.p_uids.map((u) => ({ uid: u, ok: u === "A" })) });
  await m.uteNightGate(admin, kept, verdict, prefs, (u, p, why) => feed.push([u, p.tag, why]));
  assert.deepEqual(admin.calls[0], ["push_kind_take", { p_uids: ["A", "B"], p_kind: "ute", p_max: 1 }]);   // C direct, D Obegränsat
  assert.deepEqual(verdict, ["cap", "cap", "ute1", "ute1", "cap", "send"]);   // A keeps its 1st tag on both devices
  assert.deepEqual(feed, [["A", "olnu-checkin-b", "ute1"], ["B", "olnu-1-1", "ute1"]]);
});
await t("uteNightGate: off / quiet pushes do not use the night's one", async () => {
  const admin = fakeAdmin({ push_kind_take: [] });
  const verdict = ["off", "quiet"];
  await m.uteNightGate(admin, [job("A", "olnu-1-1"), job("A", "olnu-1-5")], verdict, new Map(), () => {});
  assert.equal(admin.calls.length, 0); assert.deepEqual(verdict, ["off", "quiet"]);
});
await t("uteNightGate: database without 0541 = old rule (nothing held back)", async () => {
  const verdict = ["cap"];
  await m.uteNightGate(fakeAdmin({ push_kind_take: new Error("PGRST202") }), [job("A", "olnu-1-1")], verdict, new Map(), () => { throw new Error("no feed"); });
  assert.deepEqual(verdict, ["cap"]);
});
await t("digestAllowed: only users with ok; error = all (old rule); empty = no call", async () => {
  const ad = fakeAdmin({ push_digest_take: [{ uid: "A", ok: true }, { uid: "B", ok: false }] });
  assert.deepEqual([...await m.digestAllowed(ad, ["A", "B"])], ["A"]);
  assert.deepEqual(ad.calls[0], ["push_digest_take", { p_uids: ["A", "B"], p_days: 7 }]);
  assert.deepEqual([...await m.digestAllowed(fakeAdmin({ push_digest_take: new Error("x") }), ["A", "B"])], ["A", "B"]);
  const none = fakeAdmin({}); assert.equal((await m.digestAllowed(none, [])).size, 0); assert.equal(none.calls.length, 0);
});
await t("gateV2 + paceFlush call the nights2 helpers (wiring)", () => {
  const g = src.slice(src.indexOf("async function gateV2("), src.indexOf("async function v2Sent("));
  assert.match(g, /await uteNightGate\(admin, kept, verdict, prefs, toFeed\)/);
  assert.match(g, /digestAllowed\(admin, wantDg\)/);
  assert.match(g, /digestFeedRows\(u, held, r\.held_grp\)/);
  const f = src.slice(src.indexOf("async function paceFlush("), src.indexOf("// ---- v28 🔕 LUGNA NOTISER — runtime block end"));
  assert.match(f, /digestAllowed\(admin, \[\.\.\.by\.keys\(\)\]\)/);
});
console.log(`nights2 notify: ${passed} tests ok`);
