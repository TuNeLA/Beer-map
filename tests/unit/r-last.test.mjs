// lane r-last (I-167): texts and data. The screens are in tests/e2e/r-last-pw.js.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const rd = (f) => fs.readFileSync(new URL("../../" + f, import.meta.url), "utf8");
const PACKS = ["sv-dalarna", "sv-norr", "sv-syd", "sv-vast", "sv-sthlm"];
function pack(name) {   // { key: value } of one region file
  const P = {}, D = { register: (l, k) => { P[l] = Object.assign(P[l] || {}, k); } };
  vm.runInNewContext(rd("docs/js/dialekt-packs/" + name + ".js"), { window: { DIALEKT: D }, document: { addEventListener() {} } });
  return P[name];
}
// R-51: these keys are a button, a status, an error, a safety or a privacy text, or a step of a game. They have NO region line, so the plain
// Swedish text of the call site shows, also with Dialekt on. A "." at the end = the whole family.
const PLAIN = [
  "after.med.cap", "after.MED_ASK", "after.mikrofonen_a_redo", "after.r2.ghost", "after.r2.ready", "after.safeHome.missing", "after.safeHome.home",
  "bar.offer.blocked", "bar.offer.own", "bar.offer.slow", "bar.offer.toast", "bar.tip.toast", "bar.stats.none", "bar.owner.mine", "barsplus.mineArr",
  "barsplus.mineLate", "boards.toggleOff", "boards.toggleOn", "bold_bump.", "bold_replay.", "bold_skal.", "ceremony.ceremony_done",
  "ceremony.du_va_int", "ceremony.invalid_member", "ceremony.not_member", "ceremony.not_open", "ceremony.self_vote", "chat.slow",
  "chief.cannot_remove_creator", "chief.cannot_remove_self", "chief.du_a_agare", "chief.invalid_member", "chief.m_a_int", "chief.m_a_ny",
  "chief.m_a_vice", "chief.m_du_a", "chief.not_allowed", "chief.not_member", "chief.status_closed", "chief.status_not_found", "chief.REMOVED",
  "chief.REMOVE_OK", "chief.reqOk", "ci.done", "crew.alone", "crew.aloneMe", "crew.aloneNoBar", "crew.aloneToast", "crew.byeUndo",
  "crew.checka_in_eller", "crew.depNone", "crew.fragan_a_ute", "crew.m.", "crew.moodSum.", "crew.moodSnurr", "crew.moodHem", "crew.snurrTips",
  "crew.omrostningen_a_ute", "crew.replayClosed", "crew.replayEmpty", "duel.accepted", "duel.openOff", "duel.pickHead", "duel.sent",
  "duel.toastPick", "evchat.cx", "evchat.join", "evchat.ro", "events.noBars", "events.repKinds", "events.repOk", "events.sent", "evgroup.",
  "evsheet.gone", "evsheet.noGroup", "evsheet.tvNoPub", "evsheet.mapOn", "evsheet.tellMsg", "evsheet.whoNone", "evsheet.jumped", "evsheet.goOff",
  "film.film_empty", "film.film_full", "film.ingen_ser_bilderna", "film.not_member", "film.empty", "film.full", "games.agentActive",
  "games.agentStartHint", "games.agentStarted", "games.agentYouToast", "games.sugen", "games.sugenOut", "gang.brunchClosed", "gang.dAllEven",
  "gang.not_food", "gang.tPaper", "gang.quoteSaved", "gang.debtPaid", "ghost.ci", "ghost.toast", "grp.none", "grp.come.sent", "jam.bad", "lask.aria",
  "league.empty", "level.med", "level.med.sub", "level.med.title", "level.n5", "level.n10", "level.hot.sub", "level.het.lines", "level.kolla.lines",
  "level.kolla.names", "level.blaljus.lines", "level.blaljus.names", "level.hemat.lines", "level.hemat.names", "level.basta.lines",
  "level.basta.names", "level.friend.at5", "level.friend.at10", "live.medevac", "loc.far", "meriter.ACTS", "near.build.vanner_ser_ditt",
  "near.name_vill_int", "near.pa_till_kl", "near.findAuto", "near.findIn", "near.friendAdded", "near.friendGone", "near.friendNow", "near.waitPos",
  "night.none", "party.resume", "party_ui.", "pnui.MORE", "rally.closed", "rally.nobody", "rally.ph", "rally.sent", "rally.slow", "rally.yes",
  "rundan.balNone", "rundan.swishOk", "rundan.GOT_TOASTS", "rundan.PAID_TOASTS", "rundan.POST_TOASTS", "side.info", "side.wait", "skal.not_member",
  "skal.skal_closed", "skal.skal_not_found", "skal.slumpad_skaltimme_a", "skal.slumpen_a_avstangd", "skal.slumpen_a_pa", "skal.locked", "spel_ui.",
  "stop.home.toast", "stop.pause.toast", "toast.cooldown", "wish.dup", "mom.q.", "mom.ag.you", "mom.ag.only", "mom.ag.doneMe", "mom.ag.vote",
  "mom.ag.when", "mom.late", "mom.hidden", "mom.wait", "mom.room.sub", "mom.bord.expired", "mom.rep.bordNot"
];
test("R-51: no region pack has a line for a button, a status, an error or a safety text", () => {
  const hit = (k) => PLAIN.some((x) => k === x || (x.endsWith(".") && k.startsWith(x)));
  for (const n of PACKS) assert.deepEqual(Object.keys(pack(n)).filter(hit), [], n + ": take these keys out; the plain text of the call site is used");
  const start = rd("docs/js/dialekt.js").split('register("sv-syd", {')[1];
  assert.ok(start && !/"loc\.far"/.test(start), "the starter lines in dialekt.js");
});
test("R-51: the fun lines are still there", () => {
  for (const n of PACKS) for (const k of ["grp.empty", "ci.toast", "side.toast", "toast.skal", "drink.shot"]) assert.ok(pack(n)[k], n + " " + k);
});
test("fault 10: a number of beers gets no praise", () => {
  const bad = [], SAFE = /^📺 \{name\} (är|ä) på \{n\} öl\. (Det är|Dä ä) bra jobbat/u;   // lane r-safe has already replaced this line (branch coord/sec); after that merge take SAFE out
  for (const f of ["news-gt.js", "news-more.js", ...["sv-neutral", ...PACKS].map((p) => "dialekt-packs/" + p + ".js")])
    for (const m of rd("docs/js/" + f).matchAll(/"((?:[^"\\]|\\.)*)"/g)) if (/\{n\} öl/.test(m[1]) && /bra jobbat/i.test(m[1]) && !SAFE.test(m[1])) bad.push(f + ": " + m[1]);
  assert.deepEqual(bad, []);
});
test("fault 17: the old names are gone from the fun lines, and the group page finds the button Samla gruppen", () => {
  for (const f of ["after-content.js", "games-content.js", ...["sv-neutral", ...PACKS].map((p) => "dialekt-packs/" + p + ".js")]) {
    const s = rd("docs/js/" + f); assert.doesNotMatch(s, /"[^"\n]*Bakisrapport/, f); assert.doesNotMatch(s, /inga märken/, f);
  }
  const want = rd("docs/js/i18n.js").match(/rallySend: "([^"]+)"/)[1].replace(/^[^\p{L}]+/u, ""), rx = new RegExp(rd("docs/js/gpage.js").match(/return !!b && \/(.+?)\/\.test/)[1]);
  assert.match(want, rx);
});
test("R-47: the chain has one name, The Bishops Arms", () => {
  const names = JSON.parse(rd("docs/bars.json")).map((b) => b.name || "").filter((n) => /bishop.{0,3}s? arms/i.test(n));
  assert.ok(names.length >= 39); assert.deepEqual(names.filter((n) => !/^The Bishops Arms/.test(n)), []);
  const src = rd("scripts/fetch-bars.mjs").match(/const fixName = (.+);/)[1], fix = vm.runInNewContext("(" + src + ")");
  for (const n of ["Bishop Arms", "Bishops Arms", "Bishop's Arms", "Bishops arms", "The Bishop's Arms", "The Bishops Arms"]) assert.equal(fix(n), "The Bishops Arms");
  assert.equal(fix("The Bishops Arms Mora"), "The Bishops Arms Mora"); assert.equal(fix("Pitchers"), "Pitchers");
});
