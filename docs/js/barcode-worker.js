/* PintsNow — barcode reader worker (owner I-160 BM-05, lane bmadd, 17 Dec 2026). Started by js/barcode.js.
   Why a worker: the page CSP has no 'wasm-unsafe-eval'. A worker that starts from its own URL has no page CSP, so the
   WASM reader may compile here (the same way as the Tesseract worker of js/beerscan.js).
   Reader: zxing-wasm 3.1.9 "reader" build (ZXing-C++ in WASM), our copy in docs/vendor/zxing-wasm-3.1.9/ (README.txt there).
   Messages in:  { t: "init" } | { t: "read", id, w, h, buf (RGBA ArrayBuffer, transferred) }
   Messages out: { t: "ready" } | { t: "fail" } | { t: "codes", id, codes: [{ rawValue, format }] }
   Privacy: the pixels stay in this worker on the phone. Nothing is sent or kept. */
"use strict";
var V = "../vendor/zxing-wasm-3.1.9/";
var FMT = { EAN13: "ean_13", EAN8: "ean_8", UPCA: "upc_a", UPCE: "upc_e", QRCode: "qr_code" };
var OPTS = { formats: ["EAN13", "EAN8", "UPCA", "UPCE"], tryHarder: true, tryRotate: true, tryInvert: false, maxNumberOfSymbols: 1 };
var QROPTS = { formats: ["QRCode"], tryHarder: true, tryRotate: true, tryInvert: true, maxNumberOfSymbols: 1 };   // T4 forms: { t: "read", qr: true }
var prepP = null;

function prep() {
  if (prepP) return prepP;
  prepP = new Promise(function (res, rej) {
    try {
      self.importScripts(V + "zxing-reader.js");
      var Z = self.ZXingWASM;
      var wasm = new URL(V + "zxing_reader.wasm", self.location.href).href;
      Promise.resolve(Z.prepareZXingModule({
        overrides: { locateFile: function (p, pre) { return /\.wasm$/.test(p) ? wasm : pre + p; } },
        fireImmediately: true
      })).then(function () { res(Z); }, rej);
    } catch (e) { rej(e); }
  });
  prepP.catch(function () { prepP = null; });
  return prepP;
}
function img(m) {
  var px = new Uint8ClampedArray(m.buf);
  try { return new ImageData(px, m.w, m.h); } catch (e) { return { data: px, width: m.w, height: m.h, colorSpace: "srgb" }; }
}
self.onmessage = function (e) {
  var m = e.data || {};
  if (m.t === "init") {
    prep().then(function () { self.postMessage({ t: "ready" }); }, function () { self.postMessage({ t: "fail" }); });
  } else if (m.t === "read") {
    prep().then(function (Z) { return Z.readBarcodes(img(m), m.qr ? QROPTS : OPTS); }).then(function (list) {
      var codes = (list || []).filter(function (r) { return r && r.isValid !== false && r.text; })
        .map(function (r) { return { rawValue: String(r.text), format: FMT[r.format] || String(r.format || "").toLowerCase() }; });
      self.postMessage({ t: "codes", id: m.id, codes: codes });
    }, function () { self.postMessage({ t: "codes", id: m.id, codes: [], err: 1 }); });
  }
};
