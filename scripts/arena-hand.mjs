#!/usr/bin/env node
// Lane arena (2 Jan 2027, owner I-200: "in Leksand, the Tegera Arena isn't like any color, and it's a flag ... and you know, there are bars
// inside of Tegera Arena"): what OpenStreetMap does not say about an arena, each fact with its source. scripts/arena-outlines.mjs calls
// applyArenas every week. `node scripts/arena-hand.mjs` puts it into the docs/arenas.json that we have now.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const M = "https://www.matvidsiljan.se/restauranger/tegera-arena/";
// The sport. Every name in scripts/sport-venues.json is written as stats.swehockey.se writes it (the public statistics of the Swedish Ice
// Hockey Association) or is a football ground that OpenStreetMap marks as football. So: no sport in OpenStreetMap = ice hockey.
export const SPORT = "hockey";

// Bars and restaurants inside an arena: only what the arena's own restaurant page says (all pages read on 2 Jan 2027; the page says that all of
// them have a full licence). n = name, t = kind, w = where (the page's own words, shorter), o = opens [hours before the match, only some
// matches?, one more fact]. Left out: Terrassen (season tables only) and Logeplan (boxes that companies rent): one can not just walk in.
export const INSIDE = {
  "a-tegera-arena": { src: "matvidsiljan.se/tegera-arena, 2 Jan 2027", list: [
    { id: "x-tegera-starbar", n: "Starbar", t: "bar", w: ["Entréplan, södra kortsidan", "Ground floor, south end"], o: 2, src: M + "starbar/" },
    { id: "x-tegera-sportbaren", n: "Sportbaren", t: "bar", w: ["Entréplan, västra långsidan, vid Norra stå", "Ground floor, west side, by the north stand"], o: 2, src: M + "sportbaren/" },
    { id: "x-tegera-puckmunthe", n: "Puck Munthe", t: "restaurant", w: ["Entréplan, till vänster i huvudentrén", "Ground floor, left of the main entrance"], o: 2, src: M + "puck-munthe/" },
    { id: "x-tegera-starlounge", n: "Star Lounge", t: "bar", w: ["Entréplan, östra långsidan", "Ground floor, east side"], o: 1.5, x: ["inträde 120 kr", "120 kr to enter"], src: M + "star-lounge/" },
    { id: "x-tegera-starrestaurang", n: "Star Restaurang", t: "restaurant", w: ["Plan 3, stora entrén", "Floor 3, main entrance"], o: 2, x: ["boka bord", "book a table"], src: M + "star-restaurang/" },
    { id: "x-tegera-skybar", n: "Sky Bar", t: "bar", w: ["Plan 4, västra långsidan", "Floor 4, west side"], o: 2, some: 1, src: M + "sky-bar/" },
    { id: "x-tegera-sturstav", n: "Sturstäv", t: "restaurant", w: ["Tre trappor upp från entrén", "Three floors up from the entrance"], o: 2, some: 1, src: M + "sturstav/" },
    { id: "x-tegera-bortabaren", n: "Bortabaren", t: "bar", w: ["Entréplan, södra kortsidan, för bortafans", "Ground floor, south end, for away fans"], o: 1, some: 1, src: M + "bortabaren/" }
  ] }
};

// What the body of an arena needs (docs/js/arena3d.js). tags = the tags of the outline in OpenStreetMap, k = how the outline was found.
// r = roof word (g gable, v curved, f flat, d ball), h = height in metres, b: 0 = the outline is not a hall (a park, a school next door).
const ROOF = { gabled: "g", round: "v", flat: "f", dome: "d" };
export function bodyOf(tags, k, m2) {
  const t = tags || {}, o = {}, h = parseFloat(String(t.height || "").replace(",", "."));
  if (ROOF[t["roof:shape"]]) o.r = ROOF[t["roof:shape"]];
  if (h >= 4 && h <= 120) o.h = h;
  const ground = t.leisure === "stadium" && /soccer|football/.test(t.sport || ""), hall = (t.building && t.building !== "no") || t.type === "multipolygon";
  if (k === "near" || (!hall && !ground && !(m2 <= 4200 && k !== "centre"))) o.b = 0;
  return o;
}
export function applyArenas(list) {
  return list.map((a) => {
    const o = { ...a }, i = INSIDE[a.id]; if (!o.s) o.s = SPORT; delete o.in; if (o.b === 0) o.g = null;   // the outline is a park or a school: no glow and no body in its shape
    if (i) o.in = i.list.map(({ src, ...b }) => b);
    return o;
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = resolve(dirname(fileURLToPath(import.meta.url)), "../docs/arenas.json"), doc = JSON.parse(readFileSync(file, "utf8")), was = JSON.stringify(doc.a);
  doc.a = applyArenas(doc.a); writeFileSync(file, JSON.stringify(doc).replace(/\{"id":"a-/g, "\n$&") + "\n");
  console.log("arenas.json: " + doc.a.filter((a, n) => JSON.stringify(a) !== JSON.stringify(JSON.parse(was)[n])).length + " arenas changed by hand");
}
