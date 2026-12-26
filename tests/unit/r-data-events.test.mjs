// R-48: nightlife events. Quiz dates, New Year's Eve, cinema and children's events.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const feeds = JSON.parse(readFileSync(new URL("../../scripts/event-feeds.json", import.meta.url), "utf8"));

async function dates(id, now) {
  const { recurring } = await import("../../scripts/import-events.mjs");
  const all = Array.isArray(feeds) ? feeds : feeds.feeds || feeds.recurring;
  const feed = all.find((f) => f.id === id);
  const real = Date.now;
  Date.now = () => Date.parse(now);
  try {
    const bars = new Map([[String(feed.bar_id), { lat: 60, lng: 15, name: "x" }]]);
    return recurring(feed, bars).map((r) => r.source_id.split(":")[1]);
  } finally { Date.now = real; }
}

test("Pitchers Ludvika quiz: 7 and 21 January 2027, not 14 January and not New Year's Eve", async () => {
  const d = await dates("pitchers-ludvika-quiz", "2026-12-26T12:00:00Z");
  assert.ok(d.includes("2027-01-07"), d.join(" "));
  assert.ok(d.includes("2027-01-21"), d.join(" "));
  assert.ok(!d.includes("2027-01-14") && !d.includes("2026-12-31"), d.join(" "));
});

test("no quiz on New Year's Eve without a check", async () => {
  const d = await dates("bishops-mora-quiz", "2026-12-26T12:00:00Z");
  assert.ok(!d.includes("2026-12-31") && d.includes("2027-01-07"), d.join(" "));
});

test("cinema and children's events are not nightlife; bar nights stay", async () => {
  const { notForNight } = await import("../../scripts/ev-night.mjs");
  for (const t of ["Avatar (Tal: engelska)", "Vaiana - svenskt tal", "Sagostund på biblioteket", "Barnteater: Bamse", "Julbio på Folkets hus"])
    assert.equal(notForNight(t, ""), true, t);
  assert.equal(notForNight("Dune", "Filmstaden Borlänge"), true);
  for (const t of ["Biljardturnering", "Quiz med Barnie", "Filmquiz", "Barnsligt bra karaoke", "Nyårsfest", "DJ i baren"])
    assert.equal(notForNight(t, "Pitchers"), false, t);
});

test("the sheet and the import use the same two patterns", () => {
  const js = readFileSync(new URL("../../docs/js/evsheet.js", import.meta.url), "utf8");
  const mod = readFileSync(new URL("../../scripts/ev-night.mjs", import.meta.url), "utf8");
  for (const name of ["FILM", "KIDS"]) {
    const re = new RegExp(name + " = (/.*/i);");
    assert.equal(js.match(re)[1], mod.match(re)[1], name);
  }
});
