zxing-wasm 3.1.9, "reader" build (our copy; lane bmadd, owner I-160 BM-05, 17 Dec 2026)
Source: npm package zxing-wasm@3.1.9 (https://github.com/Sec-ant/zxing-wasm), files dist/iife/reader/index.js and dist/reader/zxing_reader.wasm.
  zxing-reader.js    = dist/iife/reader/index.js  (44 273 bytes)  sha256 456a27a109cfc6019695f19de634e8aac9e92b0b984757036de467a3c4f31057
  zxing_reader.wasm  = dist/reader/zxing_reader.wasm (958 792 bytes, 414 302 gzip)  sha256 98354cd653ca45dd875673c34ab4b0e995672f3eda758d6ab79a1ed8b77811f1
Licences: zxing-wasm = MIT (LICENSE-zxing-wasm.txt). The WASM is ZXing-C++ (https://github.com/zxing-cpp/zxing-cpp) = Apache License 2.0
  (LICENSE-zxing-cpp.txt). No NOTICE file in either project.
Used by: js/barcode-worker.js (a worker from its own URL: the page CSP has no 'wasm-unsafe-eval') <- js/barcode.js <- js/beerscan.js,
  only when the browser has no BarcodeDetector with EAN (iPhone Safari / WebKit). Not loaded at start.
WASM features: no threads, no SharedArrayBuffer, no WASM exception handling (no tag section). Runs on iOS Safari 15+ (checked: Playwright WebKit).
Update: copy the two files of a new version into a new folder docs/vendor/zxing-wasm-<version>/ and change V in js/barcode-worker.js.
