// Lane safe, 2 January 2027: what the reader "safety" found in the SOS (home-d, home-e, home-f) and the blind user test (my job got it too).
// The real files run in tests/unit/home-rig.mjs. "Nothing that protects a person may become weaker": the normal SOS is the same call as before.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { phone } from "./home-rig.mjs";
import { DOCS } from "./load.mjs";

const NOW = Date.parse("2026-11-21T00:32:00Z"), OUT = { lat: 60.14, lng: 15.17, acc: 10 }, MIN = 60e3, HEAD = "\u{1F198} SOS. ";
const send = async (p) => { p.PN.sos.open(); await p.settle(); p.btn(/^Skicka SOS/).click(); await p.run(4000); return p; };
const text = (p) => (p.card() ? p.card().textContent : ""), chip = (p) => p.PN.sos.chip(), okays = (p) => p.lines().filter((l) => /^Jag är okej nu/.test(l)).length;
const again = (p, ms, o) => phone({ fix: OUT, now: p.now() + ms, store: Object.fromEntries(p.store), ...o });   // the app starts again
const CAN = { "olnu.sosPick": JSON.stringify({ ok: 1, at: NOW }) };   // this server can leave a group out

test("it says 'skickat till', never 'nådde': the server knows what Apple and Google took, not which phones rang", async () => {
  const p = await send(phone({ fix: OUT })); assert.match(text(p), /^Skickat till 4 telefoner/); assert.doesNotMatch(fs.readFileSync(DOCS + "/js/sos.js", "utf8").replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ""), /nådde/);
  assert.match(text(await send(phone({ fix: OUT, push: { data: { sent: 5, people: 3 } } }))), /^Skickat till 3 kompisar/);
});
test("the card names the groups, before and after: the exact place goes to all of them", async () => {
  const p = phone({ fix: OUT, groups: [{ id: "g1", name: "Gänget" }, { id: "g2", name: "Jobbet" }, { id: "g3", name: "Innebandyn" }] }); p.PN.sos.open(); await p.settle(); assert.match(text(p), /Vi larmar alla i Gänget, Jobbet och Innebandyn\./);
  p.btn(/^Skicka SOS/).click(); await p.run(4000); assert.match(text(p), /SOS kl 01:32 till Gänget, Jobbet och Innebandyn\. De ser var du är\./);
  const q = phone({ online: false, fix: OUT }); q.PN.sos.open(); await q.settle(); assert.match(text(q), /Vi larmar alla i dina grupper\./, "no answer = no names, and never 'no group'");
});
test("after 'Stäng' my SOS is still open: a red sign on the map, its card with one tap, and 'Jag är okej nu' ends it", async () => {
  const p = await send(phone({ fix: OUT })); p.btn(/^Stäng/).click(); await p.settle(); assert.equal(p.card(), null); assert.equal(chip(p), "SOS pågår");
  assert.match(p.PN.sos.chipHTML(), /class="hx-chip so-chip" data-hx="sos-me" aria-label="SOS pågår\. Öppna"/);
  p.PN.sos.open(); await p.settle(); assert.match(text(p), /^Skickat till 4 telefoner/, "its own card again, no second question"); assert.equal(p.pushes("sos").length, 1);
  p.btn(/^Jag är okej nu/).click(); await p.settle(); assert.equal(okays(p), 2); assert.equal(chip(p), ""); assert.equal(p.store.get("olnu.sosOpen"), undefined, "nothing of it stays on the phone");
});
test("the sign counts the answers that come while the card is away", async () => {
  const p = await send(phone({ fix: OUT, rpc: { group_msgs: (b) => ({ data: b.p_group_id === "g1" && !b.p_after_id ? [{ id: 9, name: "Ida", is_me: false, created_at: new Date(NOW + 9000).toISOString(), body: "Jag går till dig nu." }] : [] }) } }));
  p.btn(/^Stäng/).click(); await p.run(60e3); assert.equal(chip(p), "SOS pågår · 1 svar"); p.PN.sos.open(); await p.settle(); assert.match(text(p), /Ida.*Jag går till dig nu/);
});
test("no network and then 'Stäng': the sign says that it is not sent, it goes on trying, and it goes out when the net is back", async () => {
  const p = await send(phone({ online: false, fix: OUT })); assert.match(text(p), /Inget nät.*Vi fortsätter försöka så länge appen är öppen/); p.btn(/^Stäng/).click(); await p.settle(); assert.equal(chip(p), "SOS inte skickat");
  const n = p.tries("sos").length; await p.run(35e3); assert.ok(p.tries("sos").length >= n + 3, "every 10 s, also without the card"); assert.equal(p.card(), null);
  await p.online(true); await p.run(4000); assert.equal(p.pushes("sos").length, 1); assert.equal(chip(p), "SOS pågår"); assert.match(p.toasts.at(-1).t, /Ditt SOS är skickat/); assert.equal(p.toasts.at(-1).kind, "safety");
});
test("the phone throws the app away while I talk to 112: after the restart an SOS that is not out goes on by itself, with its card", async () => {
  const a = await send(phone({ online: false, fix: OUT })), b = again(a, 3 * MIN); b.w.PNSOS.init(b.A); await b.run(700); assert.match(text(b), /SOS|nät/); await b.run(4000);
  assert.equal(b.pushes("sos").length, 1); assert.match(text(b), /^Skickat till 4 telefoner/); assert.equal(b.lines().filter((l) => l.startsWith(HEAD)).length, 2);
});
test("after a restart an SOS that is out has its sign, and 'Jag är okej nu' still reaches the groups", async () => {
  const a = await send(phone({ fix: OUT })), b = again(a, 40 * MIN); b.w.PNSOS.init(b.A); await b.run(2000); assert.equal(b.card(), null, "no card by itself"); assert.equal(chip(b), "SOS pågår"); assert.equal(b.pushes("sos").length, 0, "no second alarm");
  b.PN.sos.open(); await b.settle(); assert.match(text(b), /^Skickat till 4 telefonerSOS kl 01:32 till Gänget och Jobbet/); b.btn(/^Jag är okej nu/).click(); await b.settle(); assert.equal(okays(b), 2); assert.equal(chip(b), "");
});
test("an SOS that never went out and is older than 30 minutes is never sent by itself: it asks", async () => {
  const a = await send(phone({ online: false, fix: OUT })), b = again(a, 50 * MIN); b.w.PNSOS.init(b.A); await b.run(5000); assert.equal(b.pushes("sos").length, 0); assert.match(text(b), /^Skicka SOS\?.*Ditt SOS kl 01:32 gick aldrig iväg/);
  b.btn(/^Avbryt/).click(); await b.settle(); assert.equal(chip(b), ""); const c = again(a, 13 * 60 * MIN); c.w.PNSOS.init(c.A); await c.run(5000); assert.equal(c.card(), null, "after 12 hours it is over"); assert.equal(chip(c), "");
});
test("'Jag är okej nu' with no network, then a restart: my friends still think that I need help, so the line goes out as soon as it can", async () => {
  const a = await send(phone({ fix: OUT })); await a.online(false); a.btn(/^Jag är okej nu/).click(); await a.settle(); assert.match(text(a), /Gruppen vet det inte än/); a.btn(/^Stäng/).click(); await a.settle(); assert.equal(chip(a), "SOS pågår");
  const b = again(a, 5 * MIN); b.w.PNSOS.init(b.A); await b.run(2000); assert.equal(okays(b), 2); assert.equal(chip(b), ""); assert.match(b.toasts.at(-1).t, /Gruppen vet att du är okej/);
});
test("'Jag är okej nu' before anybody has it: it stops, nobody is told. When the server was asked and did not answer, they are told", async () => {
  const a = await send(phone({ online: false, fix: OUT })); a.btn(/^Jag är okej nu/).click(); await a.settle(); assert.match(a.toasts.at(-1).t, /stoppat\. Ingen har fått det/); await a.online(true); await a.run(60e3); assert.equal(a.pushes("sos").length + a.lines().length, 0); assert.equal(chip(a), "");
  const b = await send(phone({ fix: OUT, rpc: { post_group_msg: (x) => (/okej/.test(x.p_body) ? { data: { id: 1 } } : { error: { message: "timeout" } }) }, push: () => ({ error: { message: "timeout" } }) })); assert.match(text(b), /Servern svarar inte/); b.btn(/^Jag är okej nu/).click(); await b.settle(); assert.equal(okays(b), 2);
});
test("the answer got lost and the server says 'slow down': it has my alarm of this minute. The card does not say 'nobody got it'", async () => {
  let n = 0; const p = await send(phone({ fix: OUT, rpc: { post_group_msg: { error: { message: "timeout" } } }, push: (b) => (b.event !== "sos" ? { data: { sent: 0 } } : n++ ? { data: { sent: 0, reason: "slow_down" } } : { error: { message: "timeout" } }) })); await p.run(12e3);
  assert.match(text(p), /^SOS är skickat/); assert.equal(chip(p), "SOS pågår");
});
test("nobody answers: 'Larma igen' after 3 minutes sends a new alarm and a new line; when it fails, the first one still counts", async () => {
  const p = await send(phone({ fix: OUT })), b = () => p.btn(/^Larma igen/); assert.equal(b().disabled, true, "the server takes one alarm in 3 minutes"); const el = b(); await p.run(190e3); assert.equal(b(), el, "no button moves"); assert.equal(b().disabled, false);
  b().click(); await p.run(4000); assert.equal(p.pushes("sos").length, 2); assert.equal(p.lines().length, 4); assert.match(text(p), /^Skickat till 4 telefoner/);
  await p.run(190e3); await p.online(false); b().click(); await p.run(4000); assert.match(text(p), /Det nya larmet gick inte iväg\. Försök igen\./); assert.match(text(p), /^Skickat till 4 telefoner/); assert.equal(chip(p), "SOS pågår");
});
test("no group gets my SOS less: with nothing taken away the call to the server is the same as before", async () => {
  for (const store of [{}, CAN]) { const p = await send(phone({ fix: OUT, store })); assert.deepEqual(Object.keys(p.pushes("sos")[0].body).sort(), ["event", "lat", "lng"]); assert.equal(p.lines().length, 2); }
});
test("the blind user test: 'my job gets it too'. One tap takes a group away, the card says so, and the phone remembers it", async () => {
  const p = phone({ fix: OUT, store: CAN }); p.PN.sos.open(); await p.settle(); const big = p.btn(/^Skicka SOS/); assert.match(text(p), /Vi larmar alla i:GängetJobbetTryck på en grupp för att ta bort den\./);
  p.btn(/^Jobbet/).click(); await p.settle(); assert.match(text(p), /Jobbet får inget larm\./); assert.equal(p.btn(/^Jobbet/).attr["aria-pressed"], "false"); assert.ok(big.isConnected, "the big button stays where it is");
  p.btn(/^Gänget/).click(); await p.settle(); assert.match(text(p), /Minst en grupp måste få larmet\./); assert.equal(p.btn(/^Gänget/).attr["aria-pressed"], "true");
  big.click(); await p.run(4000); assert.deepEqual(p.pushes("sos")[0].body.not, ["g2"]); assert.deepEqual(p.calls.filter((c) => c.rpc === "post_group_msg").map((c) => c.body.p_group_id), ["g1"], "no line in the chat of the job"); assert.match(text(p), /SOS kl 01:32 till Gänget\./);
  const q = again(p, 24 * 60 * MIN); q.PN.sos.open(); await q.settle(); assert.match(text(q), /Jobbet får inget larm/, "remembered, and said"); q.btn(/^Jobbet/).click(); await q.settle(); q.btn(/^Skicka SOS/).click(); await q.run(4000); assert.equal(q.pushes("sos")[0].body.not, undefined); assert.equal(q.lines().length, 2);
});
test("I have left the last group that I had kept: then the others get it. Help is more important than shame", async () => {
  const p = await send(phone({ fix: OUT, store: { ...CAN, "olnu.sosOff": '["g2"]' }, groups: [{ id: "g2", name: "Jobbet" }] })); assert.equal(p.pushes("sos")[0].body.not, undefined); assert.equal(p.lines().length, 1); assert.match(text(p), /till Jobbet\./);
});
test("a server that cannot leave a group out: no choice stands there, because it would be a lie. The app asks it once a day, with no place, never in the SOS itself", async () => {
  const p = phone({ fix: OUT }); p.PN.sos.open(); await p.settle(); assert.equal(p.btn(/^Jobbet/), null); assert.equal(p.calls.filter((c) => c.push).length, 0); p.btn(/^Avbryt/).click();
  const ask = (x) => x.calls.filter((c) => c.body && c.body.ask === "pick"), q = phone({ fix: OUT, push: { data: { sent: 0, failed: 0, reason: "bad_location" } } }); q.w.PNSOS.init(q.A); q.w.PNSOS.onAuthed(); await q.run(31e3); assert.equal(ask(q).length, 1); assert.deepEqual({ ...ask(q)[0].body }, { event: "sos", ask: "pick" }); assert.equal(JSON.parse(q.store.get("olnu.sosPick")).ok, 0);
  q.w.PNSOS.onAuthed(); await q.run(31e3); assert.equal(ask(q).length, 1); const r = again(q, 25 * 60 * MIN, { push: { data: { sent: 0, pick: 1 } } }); r.w.PNSOS.onAuthed(); await r.run(31e3); assert.equal(JSON.parse(r.store.get("olnu.sosPick")).ok, 1);
});
test("'Ring 112' says what to tell them: the bar, the street and the town, only with a place that is exact and of this minute", async () => {
  const at = { lat: 60.15112, lng: 15.18761, acc: 12 }, p = phone({ fix: at }); p.PN.where._roads = () => [{ n: "Engelbrektsgatan", c: [[15.1860, 60.1512], [15.1890, 60.1512]] }]; p.PN.sos.open(); await p.settle(); assert.match(p.btn(/^Ring 112/).textContent, /^Ring 112Säg: La Parma, Engelbrektsgatan, Ludvika$/);
  const q = phone({ fix: { ...at, acc: 600 }, ci: null, beer: null }); q.PN.sos.open(); await q.settle(); assert.equal(q.btn(/^Ring 112/).textContent, "Ring 112", "a rough place would send the ambulance to the wrong street");
});
test("a friend sees the place first and large, then the street and the metres, and the numbers last", async () => {
  const line = { id: 40, name: "Lisa", is_me: false, created_at: new Date(NOW - 3 * MIN).toISOString(), body: HEAD + "Jag behöver hjälp. Jag är här: https://maps.google.com/?q=60.1511,15.1876 Ring mig." };
  const see = async (o, roads) => { const p = phone({ fix: { lat: 60.1480, lng: 15.1850, acc: 15 }, rpc: { group_msgs: (b) => ({ data: b.p_group_id === "g1" && !b.p_after_id ? [line] : [] }) }, ...o }); p.PN.where._roads = () => roads || []; p.PN.sos.link(o.link || "60.15110,15.18760"); await p.run(1500); return p; };
  const p = await see({}, [{ n: "Engelbrektsgatan", c: [[15.1860, 60.1512], [15.1890, 60.1512]] }]), big = p.card().all().find((e) => e.cls.has("so-big")); assert.equal(big.textContent, "Vid La Parma"); assert.match(p.card().all().find((e) => e.cls.has("so-rest")).textContent, /^Engelbrektsgatan, Ludvika · 370 m från dig$/);
  assert.equal(p.btn(/^Ring 112/).textContent, "Ring 112Säg: La Parma, Engelbrektsgatan, Ludvika"); assert.match(text(p), /StängKoordinater: 60\.15110, 15\.18760$/);
  const q = await see({ link: "60.14301,15.17002" }, [{ n: "Kyrkogatan", c: [[15.1690, 60.1431], [15.1710, 60.1431]] }]); assert.equal(q.card().all().find((e) => e.cls.has("so-big")).textContent, "Kyrkogatan", "no bar there: the street");
});
test("with a number: 'Ring Lisa' first, then 'Jag går dit' and 'Visa vägen' side by side, then 'Ring 112', so that nothing is under the edge", async () => {
  const line = { id: 40, name: "Lisa", is_me: false, created_at: new Date(NOW - 3 * MIN).toISOString(), body: HEAD + "Jag behöver hjälp. Jag är här: https://maps.google.com/?q=60.1511,15.1876 Ring mig." };
  const see = async (swish) => { const p = phone({ fix: { lat: 60.1480, lng: 15.1850, acc: 15 }, rpc: { group_msgs: (b) => ({ data: b.p_group_id === "g1" && !b.p_after_id ? [line] : [] }), rnd_group: { data: { members: [{ name: "Lisa", swish }] } } } }); p.PN.sos.link("60.15110,15.18760"); await p.run(3000); return p; };
  const p = await see("0701234567"), b = p.card().all().filter((e) => e.cls.has("al-b")).map((e) => e.textContent.slice(0, 11)); assert.deepEqual(b, ["Ring Lisa07", "Jag går dit", "Visa vägen", "Ring 112Säg", "Stäng"]);
  assert.equal(p.btn(/^Jag går dit/).parentNode, p.btn(/^Visa vägen/).parentNode); assert.ok(p.btn(/^Jag går dit/).parentNode.cls.has("al-two")); assert.ok(!p.btn(/^Ring 112/).parentNode.cls.has("al-two"));
  const q = await see(null); assert.ok(!q.btn(/^Jag går dit/).parentNode.cls.has("al-two"), "no number: 'Jag går dit' is the big one, over the whole width");
});
test("the cards about safety follow the text size of the phone, as the sheets do", () => {
  const css = fs.readFileSync(DOCS + "/alarm.css", "utf8"), r = /html\.pn-ts :is\(([^)]*)\)\{zoom:var\(--pn-ts,1\)/.exec(css); assert.ok(r); for (const c of [".al-card", ".hm1-card .hm-box", ".bh-box"]) assert.ok(r[1].split(",").includes(c), c);
});
test("no bar and no street near: the numbers are in the words for 112, a town alone finds nobody", async () => {
  const p = phone({ fix: { lat: 60.158, lng: 15.20001, acc: 12 }, ci: null, beer: null }); p.PN.where._roads = () => []; p.PN.sos.open(); await p.settle(); assert.match(p.btn(/^Ring 112/).textContent, /^Ring 112Säg: (.+\. )?60\.15800, 15\.20001$/);
  p.PN.where._roads = () => [{ n: "Kyrkogatan", c: [[15.1990, 60.1580], [15.2010, 60.1580]] }]; await p.run(4000); assert.match(p.btn(/^Ring 112/).textContent, /^Ring 112Säg: Kyrkogatan/);
});
test("the red mark of a friend on my map: a tap opens her card again with her name, and it leaves when she is okay, also when I closed the card", async () => {
  const S = "60.15110,15.18760", line = { id: 40, name: "Lisa", is_me: false, created_at: new Date(NOW - 3 * MIN).toISOString(), body: HEAD + "Jag behöver hjälp. Jag är här: https://maps.google.com/?q=60.1511,15.1876 Ring mig." };
  let okay = false; const p = phone({ fix: { lat: 60.1480, lng: 15.1850, acc: 15 }, rpc: { group_msgs: (b) => ({ data: b.p_group_id !== "g1" ? [] : !b.p_after_id ? [line] : okay && b.p_after_id < 41 ? [{ id: 41, name: "Lisa", is_me: false, created_at: new Date(NOW + 60e3).toISOString(), body: "Jag är okej nu. Tack för att ni kollade." }] : [] }) } });
  const mark = p.doc.createElement("div"), lbl = p.doc.createElement("span"), buzz = () => p.log.filter((x) => x[0] === "vibrate").length; mark.className = "sos-mk"; mark.setAttribute("data-s", S); lbl.textContent = "Här behöver någon hjälp"; mark.appendChild(lbl); p.doc.body.appendChild(mark);
  p.PN.sos.link(S); await p.run(3000); assert.match(text(p), /^Lisa behöver hjälp/); assert.equal(lbl.textContent, "Lisa behöver hjälp", "the mark has her name too");
  p.btn(/^Stäng/).click(); await p.settle(); assert.ok(!p.card()); assert.notEqual(mark.style.display, "none", "the mark stays"); const n = buzz(); assert.ok(n > 0);
  p.PN.sos.link(S); await p.settle(); assert.match(text(p), /^Lisa behöver hjälp/, "her name at once, not 'En vän'"); await p.run(3000); assert.equal(buzz(), n, "no alarm again: I opened it myself");
  p.btn(/^Stäng/).click(); await p.settle(); okay = true; await p.run(65e3); assert.equal(mark.style.display, "none", "she is okay: no red mark on my map"); assert.match(p.toasts.at(-1).t, /^Lisa är okej nu\.$/);
  const src = (f) => fs.readFileSync(DOCS + "/" + f, "utf8"); assert.match(src("js/social.js"), /sosMarker\.on\("click", function \(\) \{ if \(window\.PN && PN\.sos\) PN\.sos\.link\(s\); \}\)/); assert.doesNotMatch(src("js/i18n.js"), /sosHere: "[^"]*\u{1F198}/u);
});
test("the street comes with the map tiles, a second later: only the words change", async () => {
  const p = phone({ fix: { lat: 60.1480, lng: 15.1850, acc: 15 } }); let on = false; p.PN.where._roads = () => (on ? [{ n: "Engelbrektsgatan", c: [[15.1860, 60.1512], [15.1890, 60.1512]] }] : []); p.PN.sos.link("60.15110,15.18760"); await p.run(1000); assert.doesNotMatch(text(p), /Engelbrektsgatan/); const b = p.btn(/^Jag går dit/);
  on = true; await p.run(4000); assert.match(text(p), /Engelbrektsgatan, Ludvika/); assert.ok(b.isConnected);
});
