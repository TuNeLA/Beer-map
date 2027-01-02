// strings-pw.js: the drawing of js/strings3d.js alone (owner 2 Jan 2027, I-198: the lights "hang between the buildings with a curve"). Real programs on a real
// graphics chip (or its software stand-in), real houses of Ludvika, a camera like the one of the map, no map library and no token:
//  lights    flat and tilted: warm white bulbs are drawn, 2 draw calls, no GL error · a house in front hides them (depth)
//  lanterns  tilted: red lanterns; from above none
// Also in WebKit (the iPhone engine): the two small chip programs must work there. Where the wires hang: tests/unit/strings3d.test.mjs.
// Usage: node strings-pw.js <port> [wk]   env SHOTS=<dir>: pictures
const { launchOpts } = require("./map3-lib.js"); const { chromium, webkit } = require("playwright"); const fs = require("fs");
const PORT = process.argv[2], WK = process.argv[3] === "wk", SHOTS = process.env.SHOTS || (process.env.CI ? require("./env.js").OUT + "ui1-shots" : "");
let pass = 0, fail = 0; const ok = (c, m, x) => { console.log((c ? "PASS " : "FAIL ") + m + (x === undefined || c ? "" : " " + JSON.stringify(x).slice(0, 700))); c ? pass++ : fail++; };
const PAGE = '<body style="margin:0;background:#2b3050"><canvas id="c" style="width:390px;height:700px;display:block"></canvas><script>window.BASEMAP={isMapbox:()=>true,mapbox:()=>({getMapboxMap:()=>window.M}),current:()=>"mb-night"};window.PNSeason={reduced:()=>true}</script><script src="/js/trees3d.js"></script><script src="/js/strings3d.js"></script>';
// runs in the page: one camera, one look -> what is on the canvas
function look(o) {
  const LINES = [[[15.184962, 60.149366], [15.185981, 60.150143], [15.187048, 60.150912]], [[15.187048, 60.150912], [15.18811, 60.1517], [15.188679, 60.152175]], [[15.184962, 60.149366], [15.18398, 60.148597]]];
  const mul = (a, b) => { const r = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) r[c * 4 + i] += a[k * 4 + i] * b[c * 4 + k]; return r; };
  const K = TREES3D.kit, w = 390, h = 700, W = 512 * 2 ** o.z, fov = 0.6435, d = 0.5 / Math.tan(fov / 2) * h, f = 1 / Math.tan(fov / 2), n = d / 50, F = d * 20, P = o.p * Math.PI / 180, B = -o.b * Math.PI / 180, x = K.mx(o.at[0]) * W, y = K.my(o.at[1]) * W;
  // the camera of mapbox-gl: perspective, y down, back, tilt, turn, middle of the view, mercator 0-1 -> pixels
  const M = [[f * h / w, 0, 0, 0, 0, f, 0, 0, 0, 0, (F + n) / (n - F), -1, 0, 0, 2 * F * n / (n - F), 0], [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -d, 1], [1, 0, 0, 0, 0, Math.cos(P), Math.sin(P), 0, 0, -Math.sin(P), Math.cos(P), 0, 0, 0, 0, 1],
    [Math.cos(B), Math.sin(B), 0, 0, -Math.sin(B), Math.cos(B), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, 0, 1], [W, 0, 0, 0, 0, W, 0, 0, 0, 0, W, 0, 0, 0, 0, 1]].reduce(mul);
  const L = window.__L || (window.__L = {}); window.M = { style: { _order: [], getFragmentStyle: () => ({}) }, getZoom: () => o.z, getPitch: () => o.p, getBearing: () => o.b, getCenter: () => ({ lng: o.at[0], lat: o.at[1] }), getContainer: () => ({ clientWidth: w, clientHeight: h }), getSource: () => ({ _data: { features: window.__H } }), getLayer: (i) => L[i], addLayer: (l) => { L[l.id] = l; }, on() {}, triggerRepaint() {} };
  STRINGS3D.show([{ key: "s", lines: LINES, roads: [], bars: [], tree: null, lanterns: !!o.lan, tiles: () => [] }]);
  return new Promise((res) => setTimeout(() => {
    const c = document.getElementById("c"); c.width = w * 2; c.height = h * 2; const gl = window.__gl || (window.__gl = c.getContext("webgl2", { preserveDrawingBuffer: true, depth: true, antialias: false })); if (!gl) return res({ webgl: false });
    gl.viewport(0, 0, w * 2, h * 2); gl.clearColor(0.17, 0.19, 0.31, 1); gl.clearDepth(o.front ? 0 : 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    let calls = 0; const da = gl.drawArraysInstanced; gl.drawArraysInstanced = function () { calls++; return da.apply(gl, arguments); }; L["olnu-strings"].render(gl, M); delete gl.drawArraysInstanced;
    const px = new Uint8Array(w * h * 16); gl.readPixels(0, 0, w * 2, h * 2, gl.RGBA, gl.UNSIGNED_BYTE, px); let warm = 0, red = 0, blue = 0; for (let i = 0; i < px.length; i += 4) { const r = px[i], g = px[i + 1], b = px[i + 2]; if (r > 225 && g > 200 && b > 150 && b < r) warm++; if (r > 170 && g < 90 && b < 90) red++; if (b > r + 60 && b > 120) blue++; }
    res({ webgl: true, calls, err: gl.getError(), warm, red, blue, spots: STRINGS3D._spots().length, st: STRINGS3D._state() });
  }, 150));
}
(async () => {
  const b = WK ? await webkit.launch() : await chromium.launch(launchOpts()), ctx = await b.newContext({ viewport: { width: 390, height: 700 }, deviceScaleFactor: 2 }), page = await ctx.newPage(), errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.route("**/strings-gl.html", (r) => r.fulfill({ contentType: "text/html", body: PAGE })); await page.goto("http://127.0.0.1:" + PORT + "/strings-gl.html");
  await page.evaluate(async () => { window.__H = (await (await fetch("/buildings3d/lm-3007_379.json")).json()).features; });
  const shot = async (n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: SHOTS + "/strings-" + (WK ? "wk-" : "") + n + ".png" }); } }, at = [15.1862, 60.1501];
  const flat = await page.evaluate(look, { z: 16, p: 0, b: 0, at }); if (!flat.webgl) { ok(true, "no WebGL 2 in this browser: nothing to check"); } else {
    ok(flat.err === 0 && flat.calls === 2 && flat.st.err === "" && flat.warm > 1500 && flat.red === 0, "flat: a zigzag of warm white bulbs, 2 draw calls, no error of the chip", flat); await shot("flat");
    const tilt = await page.evaluate(look, { z: 17, p: 58, b: 32, at }); ok(tilt.err === 0 && tilt.warm > 1500 && tilt.red === 0, "tilted: the same wires in the air", tilt); await shot("tilt");
    const hid = await page.evaluate(look, { z: 17, p: 58, b: 32, at, front: true }); ok(hid.warm === 0, "a house in front hides the lights (the depth of the houses counts)", hid);
    const lan = await page.evaluate(look, { z: 17, p: 58, b: 32, at, lan: true }); ok(lan.err === 0 && lan.red > 1500 && lan.spots > 30 && lan.calls === 2, "Lunar New Year, tilted: red lanterns on the same wires, still 2 draw calls", lan); await shot("lanterns");
    const top = await page.evaluate(look, { z: 16, p: 0, b: 0, at, lan: true }); ok(top.red === 0 && top.warm > 1500 && top.spots === 0, "from above only the small lights", top);
  }
  ok(errs.length === 0, "no errors", errs); console.log(`SUMMARY pass ${pass} fail ${fail}`); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
