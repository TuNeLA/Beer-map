// bmadd-ean.js — EAN-13 bars for the barcode reader test (lane bmadd, I-160 BM-05). GS1 General Specifications 5.2.1:
// start 101, 6 digits in L/G sets (the first digit picks the L/G pattern), centre 01010, 6 digits in the R set, end 101 = 95 modules.
// Checked once (17 Dec 2026) against bwip-js 4 ('ean13', raw sbs): the same 95 modules for the 3 test codes (DONE file).
const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const R = L.map((s) => s.replace(/./g, (c) => (c === "0" ? "1" : "0")));
const G = R.map((s) => s.split("").reverse().join(""));
const PAR = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
function check(d12) { let s = 0; for (let i = 0; i < 12; i++) s += +d12[i] * (i % 2 ? 3 : 1); return String((10 - (s % 10)) % 10); }
function modules(code) {
  if (!/^\d{13}$/.test(code) || check(code.slice(0, 12)) !== code[12]) throw new Error("bad EAN-13 " + code);
  const p = PAR[+code[0]];
  let m = "101";
  for (let i = 1; i <= 6; i++) m += (p[i - 1] === "L" ? L : G)[+code[i]];
  m += "01010";
  for (let i = 7; i <= 12; i++) m += R[+code[i]];
  return m + "101";
}
module.exports = { modules, check };
