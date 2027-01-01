// The dock switch ikvTab (I-167 R-36) is ON in docs/config.js since 27 Dec 2026: the right dock button is "Ikväll", and "Exakt plats"
// plus its bubble are hidden. The old dock stays in the app (ikvTab: false), so its checks run with the switch off.
// ikvTabOff(ctx) before the page loads. The new dock: ds-layout-pw.js (geometry) and r-join-pw.js part H.
module.exports.ikvTabOff = (ctx) => ctx.addInitScript(() => {
  let v;
  Object.defineProperty(window, "OLNU_CONFIG", { configurable: true, get: () => v, set: (x) => { v = Object.assign({}, x, { ikvTab: false }); } });
});
