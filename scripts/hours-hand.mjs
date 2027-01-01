#!/usr/bin/env node
// R-46: opening hours that were read by hand on the bar's own page (scripts/hours-hand.json). They beat OpenStreetMap in
// docs/hours.json. data.chk[id] = the day they were read ("kollat"). w = null: the page gives no usable times, so the app
// shows none (better than old, wrong ones). "from" / "until" = a season: outside it the row is left out.
// fetch-hours.mjs calls applyHand every week. `node scripts/hours-hand.mjs` puts the list into the file we have now.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const CHECKED = "2026-12-26";

export function readHand() { return JSON.parse(readFileSync(resolve(HERE, "hours-hand.json"), "utf8")); }

export function applyHand(data, hand, today) {
  const day = today || new Date().toISOString().slice(0, 10), bars = { ...(data.bars || {}) }, chk = {};
  for (const h of hand) {
    if ((h.from && day < h.from) || (h.until && day > h.until)) continue;
    if (!h.w) { delete bars[h.id]; continue; }
    bars[h.id] = h.w;
    chk[h.id] = h.checked || CHECKED;
  }
  return { ...data, bars, chk };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = resolve(HERE, "../docs/hours.json");
  const out = applyHand(JSON.parse(readFileSync(file, "utf8")), readHand());
  writeFileSync(file, JSON.stringify(out));
  console.log("hours.json: " + Object.keys(out.chk).length + " bars with hand-read hours");
}
