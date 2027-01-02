/* PintsNow — BARCODE: a barcode reader for phones without BarcodeDetector (owner I-160, ux-review BM-05, lane bmadd, 17 Dec 2026).
   Why: Safari / WebKit on iPhone has no BarcodeDetector, so the scanner (js/beerscan.js) had only the 4 MB text reader there.
   What: the same small interface as BarcodeDetector: BARCODE.detector() -> Promise<{ detect(src) -> Promise<[{ rawValue, format }]> } | null>.
   js/beerscan.js loads this file on demand (PN.load) only when window.BarcodeDetector is missing or has no EAN format.
   - The reader is ZXing-C++ (zxing-wasm 3.1.9 "reader" build, MIT + Apache-2.0), our copy in docs/vendor/zxing-wasm-3.1.9/:
     zxing-reader.js 44 KB + zxing_reader.wasm 958 KB (414 KB gzip; GitHub Pages sends it gzip). Loaded once, then cached.
   - It runs in a worker (js/barcode-worker.js) from its own URL: the page CSP has no 'wasm-unsafe-eval' (same as Tesseract).
   - EAN-13, EAN-8, UPC-A, UPC-E; detector("qr") = QR codes (friend, group, game). A live video frame: the middle band (where the aiming box is), at most 960 px wide.
     A still picture (canvas or image): the whole picture, at most 1600 px wide.
   - detector() waits for the reader (at most 20 s). No Worker / no WebAssembly / a load error: null (the scanner then
     offers the text reader, as before).
   - Privacy: the pixels go to the worker on this phone only. Nothing is sent or kept.
   Test: tests/e2e/bmadd-pw.js (3 EAN-13 pictures drawn in the test, Chromium + WebKit). */
(function () {
  "use strict";
  var W = window, D = document;
  var SELF = (D.currentScript && D.currentScript.src) || "";
  var READY_MS = 20000, READ_MS = 5000, LIVE_W = 960, STILL_W = 1600;
  var wk = null, readyP = null, seq = 0, wait = {}, cv = null;

  function workerUrl() {
    var q = ""; try { q = new URL(SELF || D.baseURI).search; } catch (e) {}
    try { return new URL("barcode-worker.js" + q, SELF || new URL("js/", D.baseURI).href).href; } catch (e) { return "./js/barcode-worker.js"; }
  }
  function supported() { return !!(W.Worker && W.WebAssembly && W.Uint8ClampedArray); }
  function stop() {
    if (wk) { try { wk.terminate(); } catch (e) {} }
    wk = null; readyP = null;
    Object.keys(wait).forEach(function (k) { var f = wait[k]; delete wait[k]; f([]); });
  }
  function start() {
    if (readyP) return readyP;
    if (!supported()) return Promise.resolve(false);
    readyP = new Promise(function (res) {
      var done = false, fin = function (ok) { if (done) return; done = true; clearTimeout(t); if (!ok) stop(); res(ok); };
      var t = setTimeout(function () { fin(false); }, READY_MS);
      try { wk = new W.Worker(workerUrl()); } catch (e) { fin(false); return; }
      wk.onmessage = function (e) {
        var m = e.data || {};
        if (m.t === "ready") fin(true);
        else if (m.t === "fail") fin(false);
        else if (m.t === "codes" && wait[m.id]) { var f = wait[m.id]; delete wait[m.id]; f(m.codes || []); }
      };
      wk.onerror = function () { fin(false); };
      wk.postMessage({ t: "init" });
    });
    return readyP;
  }
  // the pixels of src: a video = the middle band, a canvas / image = all of it
  function pixels(src, qr) {
    var vid = !!(src && src.videoWidth), w = vid ? src.videoWidth : (src && (src.naturalWidth || src.width)) || 0, h = vid ? src.videoHeight : (src && (src.naturalHeight || src.height)) || 0;
    if (!w || !h) return null;
    var sx = 0, sy = 0, sw = w, sh = h;
    if (vid && qr) { sw = sh = Math.min(w, h); sx = Math.round((w - sw) / 2); sy = Math.round((h - sh) / 2); }   // T4 forms: a QR code = the square in the middle
    else if (vid) { sw = Math.round(w * 0.92); sx = Math.round((w - sw) / 2); sh = Math.round(h * 0.56); sy = Math.round((h - sh) / 2); }
    var k = Math.min(1, (vid ? LIVE_W : STILL_W) / sw), ow = Math.max(1, Math.round(sw * k)), oh = Math.max(1, Math.round(sh * k));
    cv = cv || D.createElement("canvas");
    if (cv.width !== ow) cv.width = ow;
    if (cv.height !== oh) cv.height = oh;
    var g = cv.getContext("2d", { willReadFrequently: true });
    g.drawImage(src, sx, sy, sw, sh, 0, 0, ow, oh);
    return g.getImageData(0, 0, ow, oh);
  }
  function read(id) {
    return new Promise(function (res) {
      if (!wk) { res([]); return; }
      var t = setTimeout(function () { if (wait[id]) { delete wait[id]; res([]); } }, READ_MS);
      wait[id] = function (c) { clearTimeout(t); res(c); };
    });
  }
  function detect(src, qr) {
    var im = null;
    try { im = pixels(src, qr); } catch (e) { im = null; }
    if (!im || !wk) return Promise.resolve([]);
    var id = ++seq, p = read(id);
    wk.postMessage({ t: "read", id: id, qr: !!qr, w: im.width, h: im.height, buf: im.data.buffer }, [im.data.buffer]);
    return p;
  }
  var DET = { detect: function (src) { return detect(src, false); }, _fallback: true }, QR = { detect: function (src) { return detect(src, true); }, _fallback: true };
  function detector(kind) { return start().then(function (ok) { return !ok ? null : kind === "qr" ? QR : DET; }); }   // "qr" = QR codes (js/near.js "Skanna QR-kod"), else the barcodes of cans

  W.BARCODE = { detector: detector, supported: supported, stop: stop, _state: function () { return { worker: !!wk, url: workerUrl() }; } };
  if (W.PN) PN.mod("BARCODE");
})();
