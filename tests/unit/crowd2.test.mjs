// lane crowd (2 Jan 2027, owner I-190, I-191, I-193, I-196): the people and the bars on the map. Each test is red on the old code (03934aa1).
// Files: docs/js/mapart.js (the look), docs/js/bordet.js (the place), docs/js/alive.js (the cheers), docs/js/avpins.js (the picture of a face).
import test from "node:test";
import assert from "node:assert/strict";
import { loadScript } from "./load.mjs";

const canvas = () => ({ getContext: () => ({ set font(v) { this._f = v; }, measureText(s) { return { width: String(s).length * (parseFloat(/(\d+)px/.exec(this._f || "14px")[1]) * 0.56) }; } }) });
const art = () => loadScript("js/mapart.js", { document: { createElement: canvas, addEventListener() {}, getElementById: () => null, documentElement: { lang: "sv" } }, Path2D: function () {} }).PNPINS;

/* ---------- I-196: "the circle is an ellipse instead of a circle" ---------- */
test("my character has a size of its own: a drawing with no width and height is 300 x 150 on a canvas in Firefox, and the face is squeezed", () => {
  const AVATAR = { on: () => true, me: () => ({ spec: { v: 2 }, seed: "x", facts: { r: 1 } }), svg: () => '<svg viewBox="12 8 76 76" xmlns="http://www.w3.org/2000/svg"><circle r="5"/></svg>', _caches: () => [] };
  const W = loadScript("js/avpins.js", { AVATAR, setTimeout: () => 0, clearTimeout() {}, document: { getElementById: () => null, createElement: () => ({}), head: { appendChild() {} } } });
  const svg = decodeURIComponent(W.AVPINS.url({ is_mine: true }).replace(/^data:[^,]*,/, "")), w = /^<svg [^>]*\bwidth="(\d+)"/.exec(svg), h = /^<svg [^>]*\bheight="(\d+)"/.exec(svg);
  assert.ok(w && h, "the drawing says its size"); assert.equal(w[1], h[1], "square"); assert.match(svg, /viewBox="12 8 76 76"/);
});
test("a face is the middle square of its picture, never squeezed (also when a browser says 300 x 150)", () => {
  const P = art(), calls = [], g = { drawImage: (...a) => calls.push(a.slice(1)) };
  P.drawFace(g, { naturalWidth: 300, naturalHeight: 150 }, 50, 40, 10); P.drawFace(g, { width: 44, height: 44 }, 0, 0, 10);
  assert.deepEqual(calls, [[75, 0, 150, 150, 40, 30, 20, 20], [0, 0, 44, 44, -10, -10, 20, 20]]);
});
