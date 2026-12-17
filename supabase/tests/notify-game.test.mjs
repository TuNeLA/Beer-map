// gminvite (0556, owner I-161): notify-group {event:"game", invite_id}. Pure block (kind, priority, texts, url, tag) + the
// gamePush runtime (sliced from index.ts) with a fake admin. No Deno, no network.
// Run: node --experimental-strip-types supabase/tests/notify-game.test.mjs
// Old code (before gminvite): fails at once ("gminvite runtime block not found").
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, "../functions/notify-group/index.ts"), "utf8");
const pure = src.split("// ---- pure:start")[1]?.split("// ---- pure:end")[0];
assert.ok(pure, "pure block markers not found");
const a = src.indexOf("// ---- gminvite (0556) runtime:"), b = src.indexOf("// ---- gminvite (0556) runtime end");
assert.ok(a > 0 && b > a, "gminvite runtime block not found");
const rt = src.slice(a, b).replace(/\nasync function (\w+)/g, "\nexport async function $1");
// stubs for the runtime helpers the block calls (recorded in globalThis.__gi)
const stubs = `
type Admin = any; type Body = Record<string, any>; const NONE = { sent: 0, failed: 0 };
const G0 = () => (globalThis as any).__gi;
async function dropBlocked(_a: any, uid: string, m: Map<string, string>) { G0().dropFor = uid; for (const u of G0().blocked) m.delete(u); return m; }
async function subsOf(_a: any, ids: string[]) { G0().subsFor = ids; return ids.map((u, i) => ({ id: i + 1, user_id: u, endpoint: "e", p256dh: "p", auth: "a" })); }
async function sendAll(_a: any, jobs: any[], ttl: number) { G0().jobs = jobs; G0().ttl = ttl; return { sent: jobs.length, failed: 0 }; }
`;
const tmp = join(mkdtempSync(join(tmpdir(), "olnu-gi-")), "gi.ts");
writeFileSync(tmp, "//" + pure + stubs + rt);
globalThis.__gi = { blocked: [] };
const m = await import(pathToFileURL(tmp).href);
let passed = 0;
const t = async (name, fn) => { await fn(); passed++; console.log("ok -", name); };
const GID = "11111111-2222-3333-4444-555555555555", ROOM = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const U1 = "00000000-0000-4000-8000-000000000001", U2 = "00000000-0000-4000-8000-000000000002", HOST = "00000000-0000-4000-8000-0000000000ff";

await t("kind spel: own kind, prio 80, not paced, not in the night cap, the user can turn it off", () => {
  assert.equal(m.pushCat("olnu-spel-" + ROOM), "spel");
  assert.equal(m.prioOf("olnu-spel-" + ROOM), 80);
  assert.ok(!m.PACE_CATS.includes("spel") && !m.PUSH_NOISY.includes("spel"));
  assert.ok(m.PUSH_CATS.includes("spel"));
  assert.equal(m.rule28("spel", "olnu-spel-x", 3), "send");             // also in the daytime / at 03
  assert.equal(m.pushGate("spel", { off: ["spel"] }, 21), "off");
  assert.equal(m.pushGate("spel", { off: ["kul", "gang"] }, 21), "send");   // the old game kind "kul" off does not stop invites
  assert.equal(m.pushGate("spel", { quiet_from: 23, quiet_to: 8 }, 1), "quiet");   // nattro holds
  assert.equal(m.pushCat("olnu-game-x-1"), "kul");                       // the old 0452 tag is unchanged
});
await t("payload Spel: host + game name, group, url straight into the room, one tag per room", () => {
  const p = m.gamePayload({ sys: "spel", group_id: GID, group_name: "Spelgänget", room: ROOM, game: "kort", host_name: "Oggelito" });
  assert.equal(p.title, "Oggelito öppnade Skämskort 🎉");
  assert.equal(p.body, "Gå med i Spelgänget.");
  assert.equal(p.url, `/?mgame=${GID}&room=${ROOM}`);
  assert.equal(p.tag, "olnu-spel-" + ROOM);
  assert.equal(p.renotify, true);
  const t2 = m.tidyPayload(p);
  assert.equal(t2.cat, "spel"); assert.match(String(t2.title), /^Oggelito öppnade Skämskort/);
  const long = m.tidyPayload(m.gamePayload({ sys: "spel", group_id: GID, room: ROOM, game: "aldrig", host_name: "Oggelito" }));
  assert.match(String(long.title), /Jag har aldrig/);                   // 40 chars: the game name is not cut
});
await t("payload Party: /?party=<code>; bad data = no push; no drinking words", () => {
  const p = m.gamePayload({ sys: "party", group_id: GID, group_name: "G", room: ROOM, code: "qwrt", game: "imposter", host_name: "Lisa" });
  assert.equal(p.url, "/?party=QWRT"); assert.equal(p.title, "Lisa öppnade Imposter 🎉");
  assert.equal(m.gamePayload({ sys: "party", group_id: GID, room: ROOM, code: "", game: "imposter" }), null);
  assert.equal(m.gamePayload({ sys: "spel", group_id: "x", room: ROOM }), null);
  const q = m.gamePayload({ sys: "spel", group_id: GID, room: ROOM, game: "nytt", host_name: "" });
  assert.equal(q.title, "Nån i gänget öppnade ett spel 🎉"); assert.equal(q.body, "Gå med nu.");
  for (const g of Object.keys(m.GAME_NAMES)) {
    const x = m.gamePayload({ sys: "spel", group_id: GID, room: ROOM, game: g, host_name: "A" });
    assert.doesNotMatch(x.title + x.body, /drick|öl|shot|skål|full/i, g);
  }
  assert.equal(m.GAME_TTL_SEC, 900);
});
function fakeAdmin(answer) {
  const calls = [];
  return { calls, rpc: async (fn, args) => { calls.push([fn, args]); return answer instanceof Error ? { data: null, error: answer } : { data: answer, error: null }; } };
}
await t("gamePush: claims the invite for the caller, pushes the list, drops blocked + the caller, TTL 15 min", async () => {
  globalThis.__gi = { blocked: [U2] };
  const admin = fakeAdmin({ ok: true, id: 7, sys: "spel", group_id: GID, group_name: "G", room: ROOM, game: "vem", host_name: "Ogge", to: [U1, U2, HOST, "bad"] });
  const r = await m.gamePush(admin, HOST, { event: "game", invite_id: 7 });
  assert.deepEqual(admin.calls, [["game_invite_push", { p_id: 7, p_uid: HOST }]]);
  assert.deepEqual(globalThis.__gi.subsFor, [U1]);
  assert.equal(globalThis.__gi.dropFor, HOST);
  assert.equal(globalThis.__gi.ttl, 900);
  const pl = JSON.parse(globalThis.__gi.jobs[0].payload);
  assert.equal(pl.tag, "olnu-spel-" + ROOM); assert.equal(pl.title, "Ogge öppnade Vem i gänget? 🎉");
  assert.doesNotMatch(globalThis.__gi.jobs[0].payload, /00000000-0000-4000/);   // no user id in the payload
  assert.deepEqual(r, { sent: 1, failed: 0 });
});
await t("gamePush: bad id, refused claim (2nd push / not the host / late), old server = no push, no throw", async () => {
  globalThis.__gi = { blocked: [] };
  assert.equal((await m.gamePush(fakeAdmin({}), HOST, { invite_id: "x" })).reason, "bad_invite");
  const a2 = fakeAdmin({ ok: false, reason: "no_invite" });
  assert.equal((await m.gamePush(a2, HOST, { invite_id: 7 })).reason, "no_invite");
  assert.equal(globalThis.__gi.jobs, undefined);
  assert.equal((await m.gamePush(fakeAdmin(new Error("function does not exist")), HOST, { invite_id: 7 })).reason, "no_server");
  const a3 = fakeAdmin({ ok: true, sys: "spel", group_id: GID, room: ROOM, game: "kort", to: [] });
  assert.deepEqual(await m.gamePush(a3, HOST, { invite_id: 8 }), { sent: 0, failed: 0 });
});
await t("dispatcher: event game goes to gamePush (fast path), not to after_push_q", () => {
  assert.match(src, /if \(event === "game"\) return json\(await gamePush\(admin, uid, body\)\);/);
  const blk = src.slice(a, b).split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");   // code lines only
  assert.doesNotMatch(blk, /after_push_q|afterQueueSend|olnu_after_q_add/);
});
console.log(`gminvite notify: ${passed} tests ok`);
