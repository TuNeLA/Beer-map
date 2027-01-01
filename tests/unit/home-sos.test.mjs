// Lane home, 1 Jan 2027 (R8 6.D): an SOS ALWAYS goes out, and the friend can act (js/sos.js). The real files run in home-rig.mjs.
// Before: a phone without a position said "inget larm gick ut". The friend saw a red dot: no name, no time, no button.
import test from "node:test";
import assert from "node:assert/strict";
import { phone, HOME, LA_PARMA } from "./home-rig.mjs";

const HEAD = "\u{1F198} SOS. ", H = 3600e3, NOW = Date.parse("2026-11-21T00:32:00Z");
const OUTSIDE = { lat: 60.14, lng: 15.17 };
const send = async (p) => { p.PN.sos.open(); await p.settle(); p.btn(/^Skicka SOS/).click(); await p.run(4000); return p; };

test("place(): the newest exact thing wins, a rough fix is an area, and nothing older than 6 h counts", () => {
  const P = phone().PN.sos.place, f = (min, acc, o) => ({ lat: 60.15, lng: 15.18, acc, at: NOW - min * 60e3, ...o }), ci = (min) => ({ lat: 60.1511, lng: 15.1876, name: "La Parma", at: NOW - min * 60e3 });
  const k = (x) => P({ now: NOW, fixes: [], ci: null, pin: null, ...x }).kind;
  assert.equal(k({ fixes: [f(1, 20)] }), "now"); assert.equal(k({ fixes: [f(30, 20)] }), "last");
  assert.equal(k({ fixes: [f(90, 20)], ci: ci(40) }), "bar", "the check-in is newer"); assert.equal(k({ fixes: [f(10, 20)], ci: ci(40) }), "last");
  assert.equal(k({ fixes: [f(1, 600)] }), "area"); assert.equal(k({ fixes: [f(400, 20)], ci: ci(400) }), "none"); assert.equal(k({}), "none");
  assert.equal(k({ fixes: [f(60, 20, { lat: 60.3 }), f(1, 800)] }), "area", "I have moved since the exact fix: the newer area is the truth");
  assert.equal(k({ fixes: [f(1, NaN)] }), "none", "a fix of unknown quality is not an exact place");
});
test("the kind of place survives the trip over the server (only two numbers go there)", () => {
  const S = phone().PN.sos, trip = (p) => S.read(S.code(p).map((x) => x.toFixed(5)).join(","));
  assert.equal(trip({ kind: "now", lat: 60.15112, lng: 15.18761 }).kind, "exact"); assert.equal(trip({ kind: "last", lat: 60.15, lng: 15.18 }).kind, "exact", "a round exact place is still exact");
  const area = (acc) => ({ ...trip({ kind: "area", acc, lat: 60.15112, lng: 15.18761 }) });
  assert.deepEqual(area(150), { kind: "area", lat: 60.151, lng: 15.188, r: 300 }); assert.deepEqual(area(600), { kind: "area", lat: 60.15, lng: 15.19, r: 1000 });
  assert.deepEqual(area(3000), { kind: "area", lat: 60.16, lng: 15.18, r: 5000 }); assert.deepEqual(area(8000), { kind: "area", lat: 60.2, lng: 15.2, r: 15000 });
  assert.equal(trip({ kind: "none", lat: 0, lng: 0 }).kind, "none"); assert.equal(S.read("abc"), null); assert.equal(S.read("95,10"), null);
});
test("no position at all: the SOS goes out, says 'unknown', and the card tells me", async () => {
  const p = await send(phone({ fix: null, beer: null, ci: null, count: 0 }));
  const s = p.pushes("sos"); assert.equal(s.length, 1); assert.deepEqual([s[0].body.lat, s[0].body.lng], [0, 0]);
  assert.equal(p.lines().length, 2); for (const l of p.lines()) { assert.ok(l.startsWith(HEAD)); assert.match(l, /Jag vet inte var jag är\./); assert.doesNotMatch(l, /http/); }
  assert.match(p.card().textContent, /SOS nådde 4 telefoner/); assert.match(p.card().textContent, /Telefonen vet inte var du är/);
});
test("no position now, but a check-in: the bar and its time go out", async () => {
  const p = await send(phone({ fix: null, beer: null }));
  assert.deepEqual([p.pushes("sos")[0].body.lat, p.pushes("sos")[0].body.lng], [60.14997, 15.18679]);
  assert.match(p.lines()[0], /Jag checkade in på Pitchers kl 00:42: https:\/\/maps\.google\.com/); assert.match(p.card().textContent, /Din incheckning: Pitchers kl 00:42/);
});
test("a rough fix is never sent as an exact point", async () => {
  const p = await send(phone({ fix: { lat: 60.15112, lng: 15.18761, acc: 600 }, beer: null, ci: null, count: 0 }));
  assert.deepEqual([p.pushes("sos")[0].body.lat, p.pushes("sos")[0].body.lng], [60.15, 15.19]); assert.match(p.lines()[0], /Jag är ungefär här/);
});
// the GPS answers when the test says so
const gps = () => { const g = { wait: [], getCurrentPosition: (ok, no) => g.wait.push([ok, no]), fix: (o) => { const l = g.wait; g.wait = []; l.forEach((x) => x[0]({ coords: { latitude: o.lat, longitude: o.lng, accuracy: o.acc } })); } }; return g; };
const sent = async (o) => { const geo = gps(), p = phone({ beer: null, fix: null, geo, ...o }); p.nav.permissions = { query: () => Promise.resolve({ state: "granted" }) }; await send(p); await p.run(2000); return { p, geo }; };
const spots = (p) => p.pushes("sos").map((c) => c.body.lat.toFixed(4) + "," + c.body.lng.toFixed(4));
test("the first place was my old check-in and the GPS then says 'at home': the friends are told at once, and the alarm goes again with the right place", async () => {
  const { p, geo } = await sent(); assert.match(p.lines()[0], /Jag checkade in på Pitchers kl 00:42/); geo.fix({ ...HOME, acc: 12 }); await p.settle();
  const l = p.lines().slice(2); assert.equal(l.length, 2); for (const x of l) { assert.match(x, /Jag behöver hjälp hemma hos mig, inte på Pitchers\. Ring mig\./); assert.doesNotMatch(x, /http|60\.15/, "no home in a chat"); }
  assert.match(p.card().textContent, /De vet att du är hemma/); assert.doesNotMatch(p.card().textContent, /De ser var du är/); await p.run(4 * 60e3);
  assert.deepEqual(spots(p), ["60.1500,15.1868", "60.1580,15.1900"]); assert.match(p.card().textContent, /De ser var du är/);
});
test("a better fix near the first place: one more line, no second alarm; a rough one far away goes as an area, never as a point", async () => {
  const a = await sent(); a.geo.fix({ lat: 60.1501, lng: 15.1869, acc: 15 }); await a.p.run(5 * 60e3); assert.equal(a.p.pushes("sos").length, 1); assert.equal(a.p.lines().length, 4); assert.match(a.p.lines()[2], /Nu är jag här: http/);
  const b = await sent(); b.geo.fix({ lat: 60.17012, lng: 15.23034, acc: 600 }); await b.p.run(4 * 60e3); assert.match(b.p.lines()[2], /Nu är jag ungefär här: https:\/\/maps\.google\.com\/\?q=60\.17,15\.23 /); assert.equal(b.p.PN.sos.read(spots(b.p)[1]).kind, "area");
  b.geo.fix({ lat: 60.17312, lng: 15.23134, acc: 15 }); await b.p.settle(); assert.match(b.p.lines()[4], /Nu är jag här: .*60\.17312,15\.23134/, "it goes on looking until the exact place is out");
});
test("my pin has the time of the last beer that the server got, not of a tap with no signal at an other place", async () => {
  const o = { ci: null, fix: null, store: { "olnu.night": JSON.stringify({ count: 6, lastTap: NOW - 7 * 60e3, expires: NOW + 3e7 }) } }, p = phone(o); p.PN.s.meState = { beer_at: new Date(NOW - 130 * 60e3).toISOString() };
  await send(p); assert.match(p.lines()[0], /Jag var här kl 23:22:/); assert.doesNotMatch(p.lines()[0], /01:25/);
});
test("the clock of the phone is hours wrong: the check-in still counts, with the right time", async () => {
  for (const h of [7, -2]) {
    const p = phone({ now: NOW + h * H, beer: null, fix: null, ci: { id: "b1", name: "Pitchers", lat: 60.14997, lng: 15.18679, at: NOW - 50 * 60e3 } }); p.w.X8 = { off: () => false, server: () => ({ skew: -h * H }) };
    await send(p); assert.match(p.lines()[0], /Jag checkade in på Pitchers kl 00:42/, h + " h"); assert.match(p.card().textContent, /Kl 01:3\d\. Din incheckning: Pitchers kl 00:42/);
  }
});
test("'Jag är okej nu' with no network: the card stays and says that the group does not know it; it closes when a group has the line", async () => {
  const p = await send(phone({ fix: { ...OUTSIDE, acc: 10 } })); await p.online(false); p.btn(/^Jag är okej nu/).click(); await p.settle();
  assert.match(p.card().textContent, /Gruppen vet det inte än.*De tror att du behöver hjälp/); assert.ok(p.btn(/^Försök igen nu/)); assert.ok(!p.toasts.some((t) => /okej/.test(t.t)));
  await p.online(true); await p.settle(); assert.equal(p.card(), null); assert.match(p.toasts.at(-1).t, /Gruppen vet att du är okej/); assert.ok(p.lines().some((l) => /^Jag är okej nu/.test(l)));
});
test("the button 'Skicka SOS' is never replaced under the finger: only the words around it change", async () => {
  const geo = gps(), p = phone({ beer: null, fix: null, geo, groups: [{ id: "g1", name: "Gänget" }] }); p.nav.permissions = { query: () => Promise.resolve({ state: "granted" }) }; p.PN.sos.open(); const b = p.btn(/^Skicka SOS/);
  await p.settle(); assert.match(p.card().textContent, /Vi larmar alla i Gänget/); geo.fix({ ...OUTSIDE, acc: 10 }); await p.settle(); assert.match(p.card().textContent, /De får se var du är nu/); assert.ok(b.isConnected);
});
test("at my own home the chat line has no map link (the alarm itself has the place)", async () => {
  const p = await send(phone({ fix: { ...HOME, acc: 10 } }));
  assert.ok(Math.abs(p.pushes("sos")[0].body.lat - HOME.lat) < 2e-5); for (const l of p.lines()) { assert.doesNotMatch(l, /http|60\.15/); assert.match(l, /Platsen finns i larmet/); }
});
test("no network: the truth and 112 at once, and it goes by itself when the signal is back", async () => {
  const p = phone({ online: false, fix: { ...OUTSIDE, acc: 10 } }); await send(p);
  assert.match(p.card().textContent, /Inget nät/); assert.match(p.card().textContent, /Ditt SOS är inte skickat/); assert.ok(p.btn(/^Ring 112/)); assert.ok(p.btn(/^Sms:a din plats/)); assert.equal(p.pushes("sos").length, 0);
  await p.online(true); await p.run(4000);
  assert.equal(p.pushes("sos").length, 1); assert.match(p.card().textContent, /SOS nådde 4 telefoner/);
});
test("the phone says 'offline' but the network works (WebKit bug): the SOS goes out, and the answers of the friends come in", async () => {
  const p = await send(phone({ wrongFlag: true, fix: { ...OUTSIDE, acc: 10 }, rpc: { group_msgs: (b) => ({ data: b.p_group_id === "g1" && !b.p_after_id ? [{ id: 9, name: "Ida", is_me: false, created_at: new Date(NOW + 5000).toISOString(), body: "Jag går till dig nu." }] : [] }) } }));
  assert.equal(p.nav.onLine, false); assert.equal(p.pushes("sos").length, 1); assert.match(p.card().textContent, /SOS nådde 4 telefoner/);
  await p.run(9000); assert.match(p.card().textContent, /Ida.*Jag går till dig nu/);
});
test("no network for a long time: it goes on trying as long as the card is open, because the card says so", async () => {
  const p = phone({ online: false, fix: { ...OUTSIDE, acc: 10 } }); await send(p); await p.run(15 * 60e3); const n = p.tries("sos").length; await p.run(60e3);
  assert.ok(p.tries("sos").length > n); assert.match(p.card().textContent, /Vi försöker igen så länge den här rutan är öppen/); assert.equal(p.pushes("sos").length, 0);
});
test("the server does not answer: it says so and tries again every 10 s", async () => {
  let n = 0; const p = phone({ fix: { ...OUTSIDE, acc: 10 }, rpc: { post_group_msg: { error: { message: "x" } } }, push: (b) => (b.event === "sos" && ++n < 3 ? { error: { message: "500" } } : { data: { sent: 2 } }) });
  await send(p); assert.match(p.card().textContent, /gick inte iväg/); assert.ok(p.btn(/^Försök igen nu/));
  await p.run(25000); assert.equal(n, 3); assert.match(p.card().textContent, /SOS nådde 2 telefoner/);
});
test("nobody was reached = the card never says that it worked", async () => {
  const no = phone({ groups: [] }); no.PN.sos.open(); await no.settle(); assert.match(no.card().textContent, /Ingen att larma/); assert.ok(no.btn(/^Ring 112/)); assert.equal(no.btn(/^Skicka SOS/), null);
  const p = await send(phone({ fix: { ...OUTSIDE, acc: 10 }, push: { data: { sent: 0 } } })); assert.match(p.card().textContent, /Ingen fick ditt SOS/); assert.match(p.card().textContent, /Det står i gruppchatten/); assert.ok(p.btn(/^Ring 112/));
});
test("each chat line fits in 140 characters, also with a long bar name", () => {
  const S = phone().PN.sos, name = "Värdshuset Gamla Riksdagens Källare & Bryggeri i Ludvika";
  for (const p of [{ kind: "now" }, { kind: "last" }, { kind: "bar", name }, { kind: "area", acc: 5000 }, { kind: "none" }]) for (const home of [false, true]) { const l = S.line({ lat: -60.15112, lng: 105.18761, at: NOW, ...p }, { home }); assert.ok(l.length <= 140, l.length + " " + l); assert.ok(/Ring mig\.$/.test(l), l); }
});

const sosLine = (o) => ({ id: 40, name: "Lisa", is_me: false, created_at: new Date(NOW - 3 * 60e3).toISOString(), body: HEAD + "Jag behöver hjälp. Jag checkade in på La Parma kl 00:20: https://maps.google.com/?q=60.1511,15.1876 Ring mig.", ...o });
const friend = async (link, o = {}) => {
  const p = phone({ fix: { lat: 60.1480, lng: 15.1850, acc: 15 }, rpc: { group_msgs: (b) => ({ data: b.p_group_id === "g1" && !b.p_after_id ? [sosLine(o.msg)] : o.later && b.p_after_id ? o.later() : [] }), rnd_group: { data: { members: [{ name: "Lisa", swish: o.tel || null }, { name: "Oskar", swish: "0701111111" }] } } }, ...o.phone });
  p.PN.sos.link(link); await p.run(1500); return p;
};
test("the friend's card: who, when, how far, and clear buttons", async () => {
  const p = await friend("60.15110,15.18760"), t = p.card().textContent;
  assert.match(t, /Lisa behöver hjälp/); assert.match(t, /Larm kl 01:29/); assert.match(t, /370 m från dig|3[5-9]0 m från dig/); assert.match(t, /La Parma/);
  for (const b of [/^Jag går dit/, /^Visa vägen/, /^Ring 112/]) assert.ok(p.btn(b), String(b)); assert.match(t, /Säg till 112: .*60\.15110, 15\.18760/); assert.equal(p.btn(/^Ring Lisa/), null, "no number known = no dead button");
});
test("Ring Lisa shows only with a number that the group already sees", async () => {
  const p = await friend("60.15110,15.18760", { tel: "0701234567" }); const b = p.btn(/^Ring Lisa/); assert.ok(b); assert.match(b.href, /^tel:\+?\d+$/); assert.doesNotMatch(b.href, /0701111111/);
});
test("the place is unknown: the friend is told so, no false dot and no 'Visa vägen'", async () => {
  const p = await friend("0.00000,0.00000", { msg: { body: HEAD + "Jag behöver hjälp. Jag vet inte var jag är. Ring mig." } }); const t = p.card().textContent;
  assert.match(t, /Lisa behöver hjälp/); assert.match(t, /Platsen är okänd/); assert.equal(p.btn(/^Visa vägen/), null); assert.equal(p.btn(/^Jag går dit/), null); assert.ok(p.btn(/^Ring 112/));
});
test("Jag går dit: one chat line to that group, and the card shows it", async () => {
  const p = await friend("60.15110,15.18760"); p.btn(/^Jag går dit/).click(); await p.settle();
  assert.deepEqual(p.calls.filter((c) => c.rpc === "post_group_msg").map((c) => [c.body.p_group_id, c.body.p_body]), [["g1", "Jag går till Lisa nu."]]); assert.match(p.card().textContent, /Du är på väg/);
});
test("Lisa writes 'Jag är okej nu': the friend's card turns green", async () => {
  let on = false; const p = await friend("60.15110,15.18760", { later: () => (on ? [{ id: 41, name: "Lisa", is_me: false, created_at: new Date(NOW).toISOString(), body: "Jag är okej nu. Tack för att ni kollade." }] : []) });
  on = true; await p.run(12000); assert.match(p.card().textContent, /Lisa är okej nu/); assert.ok(p.card().cls.has("al-okay"));
});
test("never a wrong name: two people sent an SOS and nothing says which one this is = 'En vän'", async () => {
  const two = [sosLine({ id: 41, name: "Ida", body: HEAD + "Jag behöver hjälp. Platsen finns i larmet. Ring mig." }), sosLine({ id: 42, name: "Lisa", body: HEAD + "Jag behöver hjälp. Platsen finns i larmet. Ring mig." })];
  const see = async (list, k) => { const p = phone({ rpc: { group_msgs: (b) => ({ data: b.p_group_id === "g1" && !b.p_after_id ? list : [] }) } }); p.PN.sos.link("60.20000,15.30011", k); await p.run(14000); return p.card().textContent; };
  assert.match(await see(two), /En vän behöver hjälp/); assert.match(await see([two[1]]), /Lisa behöver hjälp/);
  assert.match(await see(two, { title: "\u{1F198} Ida behöver hjälp!", tag: "olnu-sos-" + (NOW - 180e3), url: "/?sos=60.20000,15.30011", at: NOW }), /Ida behöver hjälp/, "the push says the name");
});
test("the friend's card reads the chat from the server, never from the store on the phone (warm.js answers 20 min old lines after a tap)", async () => {
  const p = phone({ rpc: { group_msgs: { data: [sosLine({ name: "Ida", id: 7 })] } } }), net = []; p.PN.rpcNet = (fn, b) => { net.push(fn); return Promise.resolve({ data: b.p_group_id === "g1" && !b.p_after_id ? [sosLine()] : [] }); };
  p.PN.sos.link("60.15110,15.18760"); await p.run(1500); assert.match(p.card().textContent, /Lisa behöver hjälp/); assert.ok(net.length >= 2 && net.every((x) => x === "group_msgs")); assert.equal(p.rpcs("group_msgs").length, 0);
});
