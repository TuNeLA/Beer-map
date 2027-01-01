// chat-links.test.mjs — lane chat, 1 Jan 2027 (report T18-sharing 1.4-1.5, from T18-cards.patch). The links that leave the app.
// The free supabase.co address sends our preview page as text/plain: no picture in Messenger, and a person in Snapchat's browser
// could get the raw text. So every link is the app's own address until we have a card address of our own (OLNU_CONFIG.CARD_URL).
// Old code: 4 of 5 fail (the 2nd test is the way back: it held before too). (The server part of the patch is not in the app: plan/night-1jan/lanes/chat-card-server.patch.)
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."), read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const SB = { SUPABASE_URL: "https://abc.supabase.co" };
function cards(config) {
  const w = { OLNU_CONFIG: config, U: { ls: { getJSON: (k, d) => d, setJSON() {} } }, I18N: { lang: "sv" } };
  vm.runInNewContext(read("docs/js/cards.js"), { window: w, document: {}, navigator: {}, setTimeout });
  return w.CARDS;
}
test("no link goes to supabase.co: the caller shares the app's own link", () => {
  const c = cards(SB);
  assert.equal(c.on(), false); assert.equal(c.inviteUrl(), ""); assert.equal(c.joinUrl("ABC234"), ""); assert.equal(c.duelInvUrl("ABCD2345"), "");
  assert.equal(c.withLink("paper", 7, "Hej"), "Hej");
});
test("with a card address of our own the card links come back", () => {
  assert.equal(cards({ ...SB, CARD_URL: "https://pintsnow.com/card" }).joinUrl("abc234"), "https://pintsnow.com/card?t=join&id=ABC234");
});
test("the plan that goes to Messenger or Snap is the app's own link with the plan's code", () => {
  const w = { U: { ls: { get: () => "" } }, I18N: { lang: "sv" }, CARDS: cards(SB), OLNU_BASE: () => "https://app.example/docs/" };
  vm.runInNewContext(read("docs/js/evlink.js"), { window: w, document: {}, navigator: {}, history: { replaceState() {} }, URLSearchParams, setTimeout, location: { origin: "https://app.example", pathname: "/docs/", search: "", hash: "" } });
  w.EVLINK.init({ LIVE: true, getName: () => "Anton" });
  assert.equal(w.EVLINK.link("ABC234"), "https://app.example/docs/?ev=ABC234&by=Anton");
});
test("the duel text in the app never asks who drinks the most", () => {
  assert.doesNotMatch(read("docs/js/duel.js"), /flest drinkar|dricker mest|most drinks|drinks the most|all drinks count/i);
});
test("the preview of the start page tells what the app gives, and keeps the code of the link", () => {
  for (const f of ["docs/index.html", "index.html"]) {
    const h = read(f), d = /property="og:description" content="([^"]*)"/.exec(h)[1];
    assert.doesNotMatch(h, /property="og:url"/, f); assert.match(d, /Från 18 år/, f); assert.doesNotMatch(d, /hemskärm|Safari|Chrome/, f); assert.ok(d.length <= 110, f + " " + d.length);
  }
  assert.ok(fs.statSync(path.join(ROOT, "docs/og-image.png")).size < 300 * 1024, "WhatsApp leaves out a picture over about 300 KB");
});
