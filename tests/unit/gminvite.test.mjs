// gminvite (owner I-161): game invites. SQL 0556 text rules, notify-group {event:"game"} (supabase/tests/notify-game.test.mjs),
// and the client wiring (gameinvite.js, moments.js, index.html). The SQL behaviour runs in the CI job "schema"
// (supabase/tests/gameinvite-0556.test.sql). Old code: every test here fails (files / functions missing).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = fileURLToPath(new URL("../../", import.meta.url));
const rd = (f) => readFileSync(root + f, "utf8");
const sql = rd("supabase/migrations/0556_game_invite.sql");
const order = rd("supabase/release/order.txt").split("\n").filter((l) => /^(base|release) /.test(l));

test("0556: additive, no forbidden words, ends with strip_cr, run order note", () => {
  assert.doesNotMatch(sql, /\b(delete|drop|truncate)\b/i);
  assert.match(sql.trim(), /select public\.olnu_strip_cr\(\);$/);
  assert.match(sql, /RUN ORDER: 0556 BEFORE 0554 \(GM-spel\) and 0555 \(GM-party\)/);
  assert.doesNotMatch(sql, /olnu_after_q_add\(|insert into public\.after_push_q/i);   // the slow queue is never written
  assert.match(sql, /create table if not exists public\.game_invites/);
  assert.match(sql, /revoke all on table public\.game_invites from public, anon, authenticated;/);
});
test("0556: every security definer function has a fixed search_path; RPCs check auth + membership; grants", () => {
  const fns = sql.split(/create or replace function /).slice(1);
  assert.ok(fns.length >= 6);
  for (const f of fns) {
    const head = f.slice(0, f.indexOf("$$"));
    if (/security definer/.test(head)) assert.match(head, /set search_path = public/, head.slice(0, 60));
  }
  for (const n of ["game_invite(p_group", "game_invites_for_me()"]) {
    const body = fns.find((f) => f.startsWith("public." + n)); assert.ok(body, n);
    assert.match(body, /if v_uid is null then raise exception 'not_authenticated'/, n);
    assert.match(body, /group_members m where m\.group_id = (p_group|i\.group_id) and m\.user_id = v_uid/, n);
    assert.match(body, /olnu_evg_member\(/, n);
  }
  assert.match(sql, /grant execute on function public\.game_invite\(uuid, text, text, text\) to authenticated;/);
  assert.match(sql, /grant execute on function public\.game_invites_for_me\(\) to authenticated;/);
  assert.match(sql, /revoke all on function public\.game_invite_push\(bigint, uuid\) from public, anon, authenticated;/);
  assert.match(sql, /grant execute on function public\.game_invite_push\(bigint, uuid\) to service_role;/);
  assert.match(sql, /revoke all on function public\.olnu_group_live_room\(uuid\) from public, anon, authenticated;/);
});
test("0556: limits, block both ways, ghost, in-room, push kind off", () => {
  assert.match(sql, /i\.host = v_uid and i\.created_at > now\(\) - interval '2 minutes'/);
  assert.match(sql, /i\.group_id = p_group and i\.night = v_night\) >= 6/);
  assert.match(sql, /not public\.olnu_ub_hidden\(i\.host, x\.user_id\)/);
  assert.match(sql, /not public\.olnu_ub_hidden\(i\.host, v_uid\)/);
  assert.match(sql, /not public\.olnu_after_ghost\(x\.user_id, i\.night\)/);
  assert.match(sql, /not public\.olnu_after_ghost\(v_uid, i\.night\)/);
  assert.match(sql, /'spel' = any\(pp\.off\)/);
  assert.match(sql, /array\['ute','chat','dm','plan','kaos','bar','kul','vanner','film','ikvall','gang','spel'\]/);
});
test("order.txt: 0556 once, before 0554 / 0555 if they are there, 0436 last", () => {
  const i = order.findIndex((l) => /^release 0556\b/.test(l));
  assert.ok(i >= 0); assert.equal(order.filter((l) => /^release 0556\b/.test(l)).length, 1);
  for (const n of ["0554", "0555"]) { const j = order.findIndex((l) => new RegExp("^release " + n + "\\b").test(l)); if (j >= 0) assert.ok(i < j, n); }
  assert.match(order[order.length - 1], /^release 0436\b/);
});
test("notify-group game event (supabase/tests/notify-game.test.mjs)", () => {
  const out = execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", root + "supabase/tests/notify-game.test.mjs"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  assert.match(out, /gminvite notify: 6 tests ok/);
});
test("gameinvite.js: module + contract, popq exception (immediate), no emoji, rides the map poll (bundle)", () => {
  const js = rd("docs/js/gameinvite.js");
  assert.match(js, /W\.GAMEINVITE = api;/); assert.match(js, /\.gameinvite = api;/); assert.match(js, /PN\.mod\("GAMEINVITE"\)/);
  assert.match(js, /A\.rpc\("game_invite", \{ p_group: g, p_sys: sys, p_room: room, p_game:/);
  assert.match(js, /A\.invoke\("notify-group", \{ event: "game", invite_id: \+d\.id \}\)/);
  assert.match(js, /A\.rpc\("game_invites_for_me"\)/);
  assert.match(js, /POLL_MS = 20000/);
  assert.match(js, /onPoll: function \(\) \{ poll\(false\); \}/);   // rides the map poll, no own timer
  assert.doesNotMatch(js, /setInterval\(/);
  assert.match(rd("docs/js/app-net.js"), /"beer_lib_pins", "game_invites_for_me"\]/);
  assert.match(sql, /insert into public\.rpc_bundle_allow \(name\) values \(.game_invites_for_me.\) on conflict do nothing;/);
  assert.match(js, /prio: "live", ms: POP_MS/);   // a2deliv (T15-01): own popq prio "live" (no idle wait, no budget, no 60 s drop) replaced social + idle/cap false
  assert.match(js, /P\.spel\.openRoom\(g, String\(o\.room\)\)/); assert.match(js, /P\.party\.openRoom\(o\.code\)/);
  const strs = js.match(/"(?:[^"\\]|\\.)*"/g) || [];
  assert.ok(!strs.some((s) => /\p{Extended_Pictographic}/u.test(s)), "no emoji in strings");
  const html = rd("docs/index.html");
  assert.match(html, /<script defer src="\.\/js\/gameinvite\.js"><\/script>/);
  assert.ok(html.indexOf("./js/popq.js") < html.indexOf("./js/gameinvite.js"));
});
test("moments.js: push link goes to gameinvite.route, room param removed, roomCard asks spel_group too", () => {
  const m = rd("docs/js/moments.js");
  assert.match(m, /window\.PN\.gameinvite\.route\(url\)\) return true;/);
  assert.match(m, /if \(q0\.get\("mgame"\)\) q0\.delete\("room"\);/);
  assert.match(m, /ask\("spel_group"/); assert.match(m, /ask\("party_group"/);
});
// lane r-fix: a2deliv T14-01 / T15-01 were red now and then (CI 26 Dec): poll() was thrown away while the map poll was in flight
test("a forced poll during a running poll asks once more after it (old code: it was dropped)", async () => {
  const el = () => ({ classList: { add() {}, remove() {}, contains: () => false }, style: {}, setAttribute() {}, appendChild() {}, querySelector: () => null, addEventListener() {} });
  const win = { localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, I18N: { lang: "sv" }, PN: { mod() {} } };
  const doc = { hidden: false, documentElement: el(), head: el(), body: el(), createElement: el, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
  vm.runInNewContext(rd("docs/js/gameinvite.js"), { window: win, document: doc, navigator: {}, localStorage: win.localStorage, location: { href: "https://x.test/" }, URL, Promise, setTimeout: () => 0, clearTimeout() {}, console, PN: win.PN });
  const wait = [], G = win.GAMEINVITE;
  G.init({ rpc: () => new Promise((r) => wait.push(r)), LIVE: true }); G.onAuthed();
  G.onPoll(); assert.equal(wait.length, 1);
  const a = G.poll(), b = G.poll(); G.onPoll();
  assert.equal(wait.length, 1);                                   // never two at the same time
  wait[0]({ data: { list: [], reqs: [] } }); await new Promise((r) => setImmediate(r));
  assert.equal(wait.length, 2);                                   // one new ask, not two
  wait[1]({ data: { list: [], reqs: [] } });
  assert.equal(JSON.stringify([await a, await b]), "[[],[]]"); assert.equal(wait.length, 2);
});
