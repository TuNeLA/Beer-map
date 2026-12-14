// Small app icons (lane sweepD, review13 IC-17 / T-58, 13 Dec 2026). The main icon stays the owner's choice (docs/icons/icon.svg).
// At <= 48 px its two chevrons and the bubbles turn to mush (DESIGN ds50 removed them from the in-app "beer" icon for the same reason).
// This script derives the small variants from icon.svg and renders them with Playwright (Chromium):
//   favicon-16.png, favicon-32.png = the tile + mug + foam, no chevrons, no bubbles, no shine stripe, a thicker handle
//   badge-96.png (Android notification badge, white on transparent) = mug + foam silhouette, a foam line and two slots (like PNI "beer")
// Usage: node scripts/icons-small.mjs [--check]   (--check = only build the SVGs and print their sizes; no PNG written)
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "docs/icons");
const src = fs.readFileSync(path.join(DIR, "icon.svg"), "utf8");

const HANDLE_OLD = "V654 H700 Q720,654 720,634 V560 Q720,540 700,540 H610 Z";
const HANDLE_NEW = "V634 H690 Q700,634 700,624 V570 Q700,560 690,560 H610 Z";   // the ring 90 units thick (was 70)
export function smallTile(svg) {
  let s = svg;
  if (!s.includes(HANDLE_OLD)) throw new Error("icon.svg handle changed: update scripts/icons-small.mjs");
  s = s.replace(HANDLE_OLD, HANDLE_NEW);
  s = s.replace(/<path d="[^"]*" fill="#0E1430"\/>/g, "");                                  // the two chevrons
  s = s.replace(/<path d="M[\d.]+,[\d.]+ a(?:9,9|12,12|6,6|5,5)[^"]*" fill="#FFDA8A"\/>/g, ""); // bubbles
  s = s.replace(/<path d="M[\d.]+,[\d.]+ a(?:2\.88,2\.88|3\.84,3\.84|2,2)[^"]*" fill="#FFFFFF"\/>/g, ""); // bubble shines
  s = s.replace(/<path d="M333,516[^"]*" fill="#FFC24D"\/>/, "").replace(/<path d="M325,760[^"]*" fill="#FFC24D"\/>/, ""); // shine stripe + dot
  return s;
}
// the badge: white silhouette on transparent, cropped to the mug (no tile)
export function badge(svg) {
  const T = "translate(512 512) scale(1.62) translate(-543 -545)";   // the mug (x 296-790, y 286-805) fills 82 % of the box
  const paths = [...svg.matchAll(/<path d="([^"]+)" fill="(#[0-9A-Fa-f]{6})"(?: clip-path="[^"]*")?\/>/g)];
  const keep = paths.filter((m) => !/#0E1430|#FFDA8A|#CC7810|#B86A0B|#E08E12|#FFC24D/i.test(m[2]) && !/ a(?:2\.88|3\.84|2,2)/.test(m[1]));
  const handle = keep.map((m) => m[1].replace(HANDLE_OLD, HANDLE_NEW));
  const cut = '<rect x="290" y="476" width="360" height="20" fill="#000"/>' +             // foam line
    '<rect x="398" y="540" width="28" height="196" rx="14" fill="#000"/><rect x="514" y="540" width="28" height="196" rx="14" fill="#000"/>';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><defs><mask id="m"><rect width="1024" height="1024" fill="#fff"/>' +
    '<g transform="' + T + '">' + cut + "</g></mask></defs>" +
    '<g mask="url(#m)"><g transform="' + T + '">' + handle.map((d) => '<path d="' + d + '" fill="#FFFFFF"/>').join("") + "</g></g></svg>";
}

async function render(svg, size, out) {
  const require = createRequire(import.meta.url);
  const pw = require(path.join(ROOT, "node_modules/playwright"));
  const b = await pw.chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
  const p = await b.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await p.setContent('<html><body style="margin:0;background:transparent">' + svg.replace(/width="1024" height="1024"/, 'width="' + size + '" height="' + size + '"') + "</body></html>");
  await p.screenshot({ path: out, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  await b.close();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const tile = smallTile(src), bd = badge(src);
  if (process.argv.includes("--check")) { console.log("tile", tile.length, "badge", bd.length); process.exit(0); }
  await render(tile, 16, path.join(DIR, "favicon-16.png"));
  await render(tile, 32, path.join(DIR, "favicon-32.png"));
  await render(bd, 96, path.join(DIR, "badge-96.png"));
  console.log("wrote favicon-16.png, favicon-32.png, badge-96.png");
}
