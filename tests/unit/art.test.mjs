// lane art (owner 2 Jan 2027, I-194 "it looks like a camel", I-199 "more time put into the Christmas hat"): the drawn things that are pictures
// of real 3D things (docs/season/art, made by scripts/art). Rules: the file is there, has a clear ground, is under 30 KB, is sharp on a 3x phone,
// and its shape is the shape of its place on the button (else the hat is drawn too wide or too high). node --test tests/unit/art.test.mjs
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../.."), ART = ROOT + "/docs/season/art/", read = (f) => fs.readFileSync(ROOT + "/docs/" + f, "utf8");
const webp = (f) => { const b = fs.readFileSync(f); assert.equal(b.toString("latin1", 0, 4) + b.toString("latin1", 8, 12), "RIFFWEBP", f); assert.equal(b.toString("latin1", 12, 16), "VP8X", f + ": no clear ground"); assert.ok(b[20] & 0x10, f + ": no alpha"); return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3), kb: b.length / 1024 }; };
const src = read("js/seasondress.js"), one = (re) => (0, eval)("(" + re.exec(src)[1] + ")"), PIC = Object.keys(one(/var PIC = (\{[^}]*\})/)), BOX = one(/var BOX = (\{[\s\S]*?\});/);

test("every picture hat: a file with a clear ground, under 30 KB, 3 dots for one CSS px, and the shape of its place on the button", () => {
  assert.ok(PIC.length >= 5 && PIC.includes("santa"));
  PIC.forEach((k) => { const p = webp(ART + k + ".webp"), b = BOX[k]; assert.ok(b, k + " has no place"); assert.ok(p.kb <= 30, k + " " + p.kb.toFixed(1) + " KB"); assert.ok(p.w >= b[2] * 1.06 * 2.9, k + " is not sharp at 3x: " + p.w); assert.ok(Math.abs(p.w / p.h / (b[2] / b[3]) - 1) < 0.02, k + " is stretched: " + [p.w, p.h, b]); });
});
test("a picture hat stays on the button: near the middle, over the letters, free of the Annat circle's column, and not higher than 75 units over the button", () => {
  PIC.forEach((k) => { const [x, y, w, h] = BOX[k]; assert.ok(x < -20 && x + w > 20, k + " is not on the middle"); assert.ok(y + h > -46 && y > -128, k + " height " + [y, y + h]); });
});
test("every hat that the calendar names has a picture or a drawing, and no picture lies in the folder that nobody uses", () => {
  const cal = read("js/seasoncal.js"), hats = [...cal.matchAll(/look: \["(\w+)"/g)].map((m) => m[1]); hats.concat("beanie").forEach((k) => assert.ok(BOX[k], "no place for " + k));
  const snowy = Object.keys(one(/var SNOWY = (\{[^}]*\})/)), used = PIC.concat("horse-pin", "horse-card", "horse-red", snowy.map((k) => k + "-snow")); snowy.forEach((k) => { const a = webp(ART + k + ".webp"), b = webp(ART + k + "-snow.webp"); assert.ok(Math.abs(a.w - b.w) <= 2 && Math.abs(a.h - b.h) <= 2 && b.kb <= 30, k + "-snow lies on the same place"); }); assert.ok(read("js/delight.js").includes("season/art/horse-red.webp")); fs.readdirSync(ART).forEach((f) => assert.ok(used.includes(f.replace(/\.webp$/, "")), f + " is not used"));
  const g = read("js/golden.js"); ["pin", "card"].forEach((k) => { const p = webp(ART + "horse-" + k + ".webp"); assert.ok(p.kb <= 30 && g.includes('horse("' + k + '")'), k); }); assert.ok(webp(ART + "horse-pin.webp").w >= 145 && webp(ART + "horse-card.webp").w >= 460);
});
test("the golden horse on the map has the shape of its picture and stands over the middle of its bar sign, not on it", () => {
  const g = read("js/golden.js"), pin = (0, eval)(/PIN = (\[\d+, \d+\])/.exec(g)[1]), p = webp(ART + "horse-pin.webp"); assert.ok(Math.abs(p.w / p.h / (pin[0] / pin[1]) - 1) < 0.03, "stretched"); const up = +/iconAnchor: \[PIN\[0\] \/ 2, PIN\[1\] \+ (\d+)\]/.exec(g)[1]; assert.ok(up >= 21 && up <= 24, "feet " + up + " px over the point of the bar: the sign is 16 px round, and the top of the number of people is 21 px over the point");
});
