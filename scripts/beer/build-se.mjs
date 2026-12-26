#!/usr/bin/env node
// R-49: scripts/beer/se-beers.txt (written by hand, one source per beer) -> docs/data/beer/se.json, the list that the
// app puts FIRST in the beer search. Same row columns as core.json. The source link stays in the .txt file.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const COLS = ["id", "name", "brewery", "style", "conf", "abv", "af", "photo", "credit", "group", "nn", "country", "img"];
const BASE = { S: "https://www.spendrups.se/produkter/", C: "https://www.carlsbergsverige.se/vaara-drycker/oel/", K: "https://www.kopparbergs.se/vara-produkter/ol/",
  KR: "https://www.kronleins.se/product-page/", J: "https://jamtlandsbryggeri.se/vara-ol/", O: "https://oppigards.com/produkt/", D: "https://dugges.se/beers/",
  A: "https://www.abro.se/vara-drycker/page/" };

export function slug(name) {
  return "se-" + name.toLowerCase().replace(/ø/g, "o").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/,/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 37);
}
export function readList(text) {
  return String(text).split("\n").filter((l) => l.trim() && !l.startsWith("#")).map((l) => {
    const [name, brewery, style, abv, src] = l.split("|");
    const k = src.slice(0, src.indexOf(":")), tail = src.slice(k.length + 1);
    return { id: slug(name), name, brewery, style, abv: abv === "" ? null : Number(abv), url: BASE[k] ? BASE[k] + (tail && k !== "C" ? tail + "/" : "") : "" };
  });
}
export function build(list) {
  return { v: 1, src: "Bryggeriernas egna sidor, kollat 2026-12-26 (scripts/beer/se-beers.txt)", cols: COLS,
    rows: list.map((b) => [b.id, b.name, b.brewery, b.style, b.style ? 3 : 0, b.abv, b.abv != null && b.abv <= 0.5 ? 1 : 0, 0, "", 0, 0, "SE", ""]) };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = build(readList(readFileSync(resolve(HERE, "se-beers.txt"), "utf8")));
  writeFileSync(resolve(HERE, "../../docs/data/beer/se.json"), JSON.stringify(out) + "\n");
  console.log("se.json: " + out.rows.length + " beers");
}
