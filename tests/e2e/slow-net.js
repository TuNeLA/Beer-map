// Experiment (agent process, 2 Jan 2027): each answer of the fake server comes after PN_NET="min-max" ms, not at once.
// Loaded like fixed-clock.js:  NODE_OPTIONS="--require .../fixed-clock.js --require .../slow-net.js"  PN_NET=300-1000
const m = /^(\d+)-(\d+)$/.exec(process.env.PN_NET || "");
if (m) {
  const path = require("path"), root = path.dirname(require.resolve("playwright-core/package.json", { paths: [process.cwd(), __dirname] }));
  const { Route } = require(path.join(root, "lib/client/network.js")), inner = Route.prototype.fulfill;
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, lo = +m[1], hi = +m[2];   // the same waits in each run
  let n = 0;
  Route.prototype.fulfill = async function (o) {
    if (!/\/(rest|functions)\/v1\//.test(this.request().url())) return inner.call(this, o);
    n++; await new Promise((r) => setTimeout(r, lo + rnd() * (hi - lo)));
    return inner.call(this, o).catch((e) => { if (!/closed|already handled|Target/i.test(String(e))) throw e; });   // the page can be gone by now
  };
  process.on("exit", () => console.log("slow-net: " + n + " answers came after " + lo + " to " + hi + " ms"));
}
