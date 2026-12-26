// lane r-games (review 26 Dec 2026, R-38 .. R-45): the pure parts. Fails on the old code (0016358f): wrong rules in 3 lobbies, players
// lost on the end screen, no retry, repeated questions, card doubles. Screens: tests/e2e/r-games-pw.js · SQL: supabase/tests/r-games-0600.test.sql
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const rd = (f) => fs.readFileSync(new URL("../../" + f, import.meta.url), "utf8");
const J = (x) => JSON.parse(JSON.stringify(x));   // vm arrays come from another realm
function shell() {
  const ctx = { PN: {}, I18N: { lang: "sv" }, Math, Date, String, Object, Array, JSON, Promise, setTimeout: (f) => setTimeout(f, 0), clearTimeout };
  ctx.window = ctx; vm.runInNewContext(rd("docs/js/gameshell.js"), ctx);
  return ctx.PN.gameshell;
}
function quiz(o = {}) {
  const ls = {}, ctx = { PN: {}, Object, Math, Date, String, Promise, JSON, Array, localStorage: { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = v; } } };
  ctx.window = { I18N: { lang: o.lang || "sv" }, OLNU_STORE: !!o.store };
  vm.runInNewContext(rd("docs/js/spel-quiz.js"), ctx);
  return Object.assign(ctx.PN.spelQuiz, { ls });
}
const NAMES = ["Anton", "Lisa", "Oskar", "Ida", "Nisse"], TOWN = ["Ludvika", "Falun", "Mora", "Falun", "Avesta"];
const members = (n) => NAMES.slice(0, n).map((x, i) => ({ k: "k" + i, name: x, meriter: 10 - i, rank: 5 - i, joined_at: "2026-0" + (i + 1) + "-01T10:00:00Z", home_town: TOWN[i], is_chief: !i }));

/* ---------- R-38 ---------- */
test("R-38: the rules in the lobbies of Jag har aldrig, Hellre and Gängkollen say what the server does", () => {
  const ui = rd("docs/js/spel-ui.js"), line = (id) => { const i = ui.indexOf('{ id: "' + id + '"'); return ui.slice(i, ui.indexOf("{ id:", i + 5)); };
  for (const id of ["aldrig", "hellre", "quiz"]) assert.doesNotMatch(line(id), /tar straffet|\{K1\}|minsta sidan tar|öl genom tiderna|Rätt = 1 poäng\. Fel/, id);
  assert.match(line("aldrig"), /Gissa.*hur många/); assert.match(line("aldrig"), /Rätt antal ger 1 poäng/);
  // 0561: a right guess = 1, +1 for a right guess from the smaller side · 0559: 500..1000 by speed, wrong = 0
  assert.match(line("hellre"), /Rätt gissning ger 1 poäng/); assert.match(line("hellre"), /mindre sidan får du 2/);
  assert.match(rd("supabase/migrations/0561_gissa_ganget.sql"), /v_ok then 1 \+ \(case when r\.game = 'hellre' and v_odd then 1/);
  assert.match(line("quiz"), /500–1000 poäng/); assert.match(line("quiz"), /Första svaret gäller/);
  assert.match(ui, /function hasPen\(id\) \{ return !GUESS\[id\] && id !== "kort" && id !== "quiz"; \}/);
  assert.match(ui, /if \(hasPen\(d\.game\)\) packPicker\(body\);/, "no Straffpaket in Gängkollen");
});

/* ---------- R-41 ---------- */
test("R-41: sure() sends an answer again until the server has it; a rule of the server is final; a closed round stops it", async () => {
  const S = shell(); let n = 0, slow = 0;
  const r = await S.sure(async () => (++n < 4 ? { data: null, error: { message: "TypeError: Failed to fetch" } } : { data: { ok: 1 }, error: null }), () => true, () => { slow++; });
  assert.equal(n, 4); assert.equal(slow, 3); deq(r.data, { ok: 1 });
  n = 0; const rule = await S.sure(async () => { n++; return { data: null, error: { code: "P0001", message: "not_now" } }; }, () => true);
  assert.equal(n, 1); assert.equal(rule.error.message, "not_now");
  n = 0; const gone = await S.sure(async () => { n++; return { error: { message: "timeout" } }; }, () => n < 2);
  assert.equal(gone, null); assert.equal(n, 2);
  n = 0; const thrown = await S.sure(() => (++n < 2 ? Promise.reject(new Error("Load failed")) : Promise.resolve({ data: 1, error: null })), () => true);
  assert.equal(thrown.data, 1);
  function deq(a, b) { assert.deepEqual(J(a), b); }
});
test("R-41: isNet knows a dead network from an answer of the server", () => {
  const S = shell();
  for (const e of [{ message: "timeout" }, { message: "TypeError: Failed to fetch" }, { message: "Load failed" }, { code: "busy", message: "busy" }, { code: "503", message: "x" }, { code: "PGRST003", message: "pool" }]) assert.equal(S.isNet(e), true, JSON.stringify(e));
  for (const e of [null, { code: "P0001", message: "too_late" }, { code: "PGRST202", message: "Could not find the function" }, { code: "42501", message: "permission denied" }]) assert.equal(S.isNet(e), false, JSON.stringify(e));
});

/* ---------- R-43 ---------- */
// a tiny DOM for results(): only what el() needs
function dom() {
  const mk = (tag) => ({ tag, attrs: {}, kids: [], textContent: "", hidden: false, classList: { add() {}, remove() {} }, addEventListener() {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, appendChild(c) { this.kids.push(c); return c; } });
  const all = (n, f, out = []) => { if (n.attrs && f(n)) out.push(n); (n.kids || []).forEach((k) => all(k, f, out)); return out; };
  const text = (n) => (n.textContent || "") + (n.kids || []).map(text).join(" ");
  return { mk, all, text };
}
function results(players, o = {}) {
  const D = dom(), ctx = { PN: {}, I18N: { lang: "sv" }, Math, Date, String, Object, Array, JSON, setTimeout, clearTimeout };
  ctx.window = ctx; ctx.document = { createElement: D.mk, createTextNode: (t) => ({ textContent: t }), documentElement: { classList: { contains: () => false } } };
  vm.runInNewContext(rd("docs/js/gameshell.js"), ctx);
  const body = D.mk("div"), foot = D.mk("div");
  ctx.PN.gameshell.results(body, foot, Object.assign({ players, host: false, hostName: "Lisa" }, o));
  const has = (c) => (n) => (" " + (n.attrs.class || "") + " ").includes(" " + c + " ");
  return { pods: D.all(body, has("gs-pod")).filter((n) => !/empty/.test(n.attrs.class)).map(D.text), list: D.all(body, has("gs-li")).map(D.text), titles: D.all(body, has("gs-title")).map(D.text) };
}
const P = (name, score) => ({ k: name, name, score });
test("R-43: 5 players 3-0-0-0-0: every player is on the podium or in the list, and 0 points get no title", () => {
  const r = results([P("Anton", 3), P("Lisa", 0), P("Oskar", 0), P("Ida", 0), P("Nisse", 0)]);
  assert.equal(r.pods.length, 1); assert.equal(r.list.length, 4);
  for (const n of ["Lisa", "Oskar", "Ida", "Nisse"]) assert.ok(r.list.some((t) => t.includes(n)), n + " is in the list");
  assert.equal(r.titles.length, 1); assert.match(r.titles[0], /Anton/);
});
test("R-43: other scores lose nobody either (5-3-2-1-0, 4-4-0, all 0, a stopped game)", () => {
  for (const sc of [[5, 3, 2, 1, 0], [4, 4, 0], [0, 0, 0], [2, 2, 2, 2, 2]]) {
    const ps = sc.map((s, i) => P(NAMES[i], s)), r = results(ps), all = r.pods.concat(r.list).join(" | ");
    for (const p of ps) assert.equal(all.split(p.name).length - 1, 1, p.name + " once in " + all);
  }
  assert.equal(results([P("Anton", 2), P("Lisa", 0)], { aborted: true }).list.length, 2);
});

/* ---------- R-44 ---------- */
test("R-44: Gängkollen: 0 repeats in three games in a row (gang of 2, 4, 5 · 5, 8, 12 questions · web + store)", () => {
  for (const store of [false, true]) for (const g of [2, 4, 5]) for (const n of [5, 8, 12]) for (let t = 0; t < 15; t++) {
    const Q = quiz({ store }), seen = new Set(); let asked = [];
    for (let game = 0; game < 3; game++) {
      const qs = Q.make({ v: 1, members: members(g), live_n: 2 }, null, { store, n, pool: { asked, quotes: [], own: [] } });
      assert.equal(qs.length, n);
      for (const q of qs) { assert.ok(!seen.has(q.key) && !seen.has(q.q), "repeat: " + q.q); seen.add(q.key); seen.add(q.q); assert.match(q.key, /^[a-z0-9:_-]{1,40}$/); }
      asked = qs.map((q) => q.key).concat(asked);
    }
  }
});
test("R-44: when everything was asked, the ones asked longest ago come back first", () => {
  const Q = quiz(), all = Q.make({ v: 1, members: [] }, null, { store: false, n: 500, pool: { asked: [] } });
  const asked = all.map((q) => q.key), old = new Set(asked.slice(-8));
  const qs = Q.make({ v: 1, members: [] }, null, { store: false, n: 8, pool: { asked } });
  assert.ok(qs.length === 8 && qs.every((q) => old.has(q.key)));
});
test("R-44: 'Vem sa det?' from Citatboken; a quote that names a member is not used; own questions come in; max 3 of each", () => {
  const Q = quiz(), quotes = [{ id: 1, k: "k1", name: "Lisa", body: "Bilen är vilse, inte jag" }, { id: 2, k: "k2", name: "Oskar", body: "Anton har mina nycklar" }, { id: 3, k: "zz", name: "Okänd", body: "Hej på er alla" }]
    .concat([4, 5, 6, 7].map((i) => ({ id: i, k: "k3", name: "Ida", body: "Citat nummer " + i }))), own = [1, 2, 3, 4, 5].map((i) => ({ id: i, q: "Egen fråga nummer " + i + "?", o: ["Ja", "Nej"] }));
  let who = 0;
  for (let t = 0; t < 40; t++) {
    const qs = Q.make({ v: 1, members: members(4) }, null, { store: false, n: 12, pool: { asked: [], quotes, own } });
    const qq = qs.filter((q) => /^Vem sa det\? ”/.test(q.q)), oo = qs.filter((q) => /^Egen fråga/.test(q.q));
    assert.ok(qq.length >= 1 && qq.length <= 3 && oo.length === 3, qq.length + "/" + oo.length);
    assert.ok(!qs.some((q) => /mina nycklar|Hej på er/.test(q.q)));
    for (const q of qq) { assert.ok(NAMES.includes(q.o[q.a])); assert.match(q.key, /^q:\d+$/); if (/Bilen/.test(q.q)) { who++; assert.equal(q.o[q.a], "Lisa"); } }
    for (const q of oo) assert.equal(q.o[q.a], "Ja");
  }
  assert.ok(who > 0);
});
test("R-44: the started game is remembered on this phone and on the server (quiz_asked_add); an old server changes nothing", async () => {
  const Q = quiz(), calls = [], api = { rpc: async (n, p) => { calls.push([n, p]); return n === "quiz_facts" ? { data: { v: 1, members: J(members(4)) } } : { error: { code: "PGRST202", message: "Could not find the function" } }; } };
  const one = await Q.build(api, "room", { n: 8, group: "g1", store: false }); assert.equal(one.length, 8);
  Q.remember(api, "room", "g1", one);
  assert.deepEqual(J(calls.at(-1)), ["quiz_asked_add", { p_room: "room", p_keys: J(one.map((q) => q.key)) }]);
  const two = await Q.build(api, "room", { n: 8, group: "g1", store: false }), ks = new Set(one.map((q) => q.key));
  assert.ok(two.length === 8 && two.every((q) => !ks.has(q.key)), "no repeat with an old server either (this phone remembers)");
});
test("R-44: every general fact has an English twin with the same number of answers, and no question is there twice", () => {
  const t = quiz().texts(), qs = t.map((x) => x[0]); assert.ok(t.length > 120, String(t.length));
  assert.equal(new Set(qs).size, qs.length, "no doubles");
  const src = rd("docs/js/spel-quiz.js"), sv = src.slice(src.indexOf("sv: [", src.indexOf("var QMORE")), src.indexOf("en: [", src.indexOf("var QMORE"))), en = src.slice(src.indexOf("en: [", src.indexOf("var QMORE")), src.indexOf("var WD ="));
  assert.equal((sv.match(/\n      \[/g) || []).length, (en.match(/\n      \[/g) || []).length);
  for (const x of t) { if (x.length < 3) continue; assert.equal(new Set([x[1]].concat(J(x[2]))).size, 4, x[0]); }
});
test("0600 SQL rules: additive, no removal words, gate + revoke on every function, own keys only", () => {
  const sql = rd("supabase/migrations/0600_quiz_pool.sql");
  assert.doesNotMatch(sql, /\b(delete|drop|truncate)\b/i); assert.match(sql.trim(), /select public\.olnu_strip_cr\(\);$/);
  for (const f of ["quiz_pool(uuid)", "quiz_asked_add(uuid, text[])", "quiz_own_add(uuid, text, jsonb)", "quiz_own_gone(uuid, bigint)"]) {
    assert.ok(sql.includes("revoke all on function public." + f + " from public, anon;"), f); assert.ok(sql.includes("grant execute on function public." + f + " to authenticated;"), f);
    const b = sql.slice(sql.indexOf("function public." + f.split("(")[0] + "(p_room")); assert.match(b.slice(0, 1400), /security definer set search_path = public/); assert.match(b.slice(0, 1400), /olnu_quiz_room\(p_room, v_uid\)/, f + " asks the gate");
  }
  assert.match(rd("supabase/release/order.txt"), /^release 0600 /m);
});

/* ---------- R-40 / R-42 / R-45 ---------- */
test("R-40: the QR code carries the group code and the room; party.js joins the group first", () => {
  assert.match(rd("docs/js/party-ui.js"), /"\?join=" \+ encodeURIComponent\(x\.code\) \+ "&" \+ own/);
  assert.match(rd("docs/js/spel-ui.js"), /"\?join=" \+ encodeURIComponent\(code\) \+ "&spel=1"/);
  assert.match(rd("docs/js/party.js"), /window\.SPEL\.afterJoin\(jc, function \(g\) \{ open\(\{ code: code, group: g \}\); \}\)/);
});
test("R-42: one name: no Förfestläget / Kungaleken in the game texts", () => {
  for (const f of ["spel-ui.js", "spel.js", "forfest.js", "spel-kung.js", "gameinvite.js"]) {
    const strs = rd("docs/js/" + f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "").match(/"(?:[^"\\\n]|\\.)*"/g) || [];
    assert.deepEqual(strs.filter((s) => /Förfestläget|Kungaleken|storskärm/i.test(s)), [], f);
  }
});
test("R-45: Östra lägret is in no list (a flag brings it back); its code stays", () => {
  const ui = rd("docs/js/party-ui.js");
  assert.match(ui, /k !== "survivor" \|\| !!\(window\.PN_CFG && window\.PN_CFG\.survivor\)/); assert.ok(fs.existsSync(new URL("../../docs/js/party-survivor.js", import.meta.url)));
});

/* ---------- R-45: no doubles in the cards ---------- */
const STOP = new Set("att en ett och i på som den det de med för av till vem gänget jag har aldrig skulle är man bara alltid få ha kunna bli bäst mest vad min sin sig någon nån trolig uks ks s u hks inte fast när om vara hen".split(" "));
const tok = (t) => new Set(String(t).toLowerCase().replace(/[^a-zåäö0-9 ]/g, " ").split(/\s+/).filter((x) => x.length > 2 && !STOP.has(x)).map((x) => x.slice(0, 6)));
function near(a, th) {
  const T = a.map(tok), out = [];
  for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) { let k = 0; T[i].forEach((z) => { if (T[j].has(z)) k++; }); const u = T[i].size + T[j].size - k; if (u && k / u >= th && (k > 1 || u <= 2)) out.push(a[i] + " <> " + a[j]); }
  return out;
}
test("R-45: card test: no doubles (Skämskort, Vem, Aldrig, Hellre)", () => {
  const ctx = { window: {}, PN: {}, DIALEKT: { list: (k, a) => a, v: (k, i, p, d) => d } }; ctx.window.PN = ctx.PN; ctx.window.DIALEKT = ctx.DIALEKT; vm.createContext(ctx);
  vm.runInContext(rd("docs/js/spel-cards.js"), ctx); vm.runInContext(rd("docs/js/spel-gissa-cards.js"), ctx);
  const C = J(ctx.window.SPEL_CARDS), G = J(ctx.PN.spelGissaCards), f = (l) => l.map((y) => (Array.isArray(y) ? y.join(" / ") : y));
  assert.deepEqual([C.white.length, C.black.length, C.vem.length, C.aldrig.length, C.hellre.length], [707, 211, 145, 165, 120], "a card is replaced, never removed: the server deals by index");
  // pairs that share words but are two different jokes (read by hand 26 Dec 2026)
  const OK = [/dansen|garderobskön/, /Fotbolls-EM/, /dansbands/, /^Bakfyllans enda bot/, /avsluta en dålig dejt/, /skogen\? <> .*fältransoner/, /blir kvällens/, /flest hemliga/, /blir först att gifta|blir kändis först/, /bäst befäl/, /körsbärskärnspott/, /julhälsning/, /dansat på ett bord/, /ringt mamma/];
  const bad = [["white", C.white, .5], ["black", C.black, .5], ["vem", f(C.vem.concat(G.vem)), .5], ["aldrig", f(C.aldrig.concat(G.aldrig)), .5], ["hellre", f(C.hellre.concat(G.hellre)), .4]]
    .flatMap(([n, a, th]) => near(a, th).filter((p) => !OK.some((r) => r.test(p))).map((p) => n + ": " + p));
  assert.deepEqual(bad, []);
  const all = f([].concat(C.white, C.black, C.vem, C.aldrig, C.hellre)).join("\n");
  assert.doesNotMatch(all, /total förakt|en befäl|En fyllesms|Kvällsbingot|gym-kort|grill-party|nachotallrik|liv-coach|lusse-tåg|Skamlistan|lilla gumman|Fel kön|jojk/);
});
