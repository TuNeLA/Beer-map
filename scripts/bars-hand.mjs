#!/usr/bin/env node
// lane bars (1 Jan 2027, R10 item 19): bars whose name or kind in OpenStreetMap is not the one on the sign. They beat OpenStreetMap in docs/bars.json.
// The name on the sign is the name in the whole app; the right kind gives the right picture in the head of the card (js/barcard.js).
// fetch-bars.mjs calls applyBars every week. `node scripts/bars-hand.mjs` puts the list into the file that we have now.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// id: what we know · why: where it was read, and when
export const HAND = {
  n35137777: { name: "S3", vt: "olbar", why: "s3bar.se, 1 Jan 2027: the beer bar at Sveagatan 3, Borlänge (OSM has the street as its name)" },
  n35176983: { name: "Lips Bar", vt: "karaoke", why: "the page of the pub on Facebook, 1 Jan 2027: 'LIPS Bar', karaoke bar, Borlänge (OSM: The old Lips pub)" }
};

export function applyBars(list, hand = HAND) {
  return list.map((b) => { const h = b && hand[b.id]; if (!h) return b; const { why, ...fix } = h; return { ...b, ...fix }; });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = resolve(dirname(fileURLToPath(import.meta.url)), "../docs/bars.json"), was = JSON.parse(readFileSync(file, "utf8")), now = applyBars(was);
  writeFileSync(file, JSON.stringify(now));
  console.log("bars.json: " + now.filter((b, i) => JSON.stringify(b) !== JSON.stringify(was[i])).length + " bars changed by hand");
}
