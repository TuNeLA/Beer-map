// probe: size of the crew and the imposter card, layout box and drawn box, over time
const fs = require("fs"), path = require("path");
let src = fs.readFileSync(path.join(__dirname, "bimp-pw.js"), "utf8");
src = src.slice(0, src.indexOf("(async () => {"));
src += `
(async () => {
  const browser = await pw[ENG].launch();
  const words = (process.env.WORDS || "Hamburgare,Tandläkarmottagning,Jordgubbstårta").split(",");
  const run = async (name, role, word, W) => {
    const S = { view: pv({ phase: "roles", pub: Object.assign({ rk: "ready" }, process.env.HINT ? { hint: true } : {}), priv: role === "imp" ? { imp: true, imp_n: 1, hint: process.env.HINT } : { imp: false, word },
      players: ORDER.map((p) => PP(p.k, p.name, { is_host: p.k === "a", need: true })) }) };
    const { ctx, page } = await open(browser, S);
    if (W) await page.setViewportSize({ width: W, height: 800 });
    await until(page, () => !!document.querySelector("#pt .pt-secret"));
    const b = await page.locator("#pt .pt-secret").first().boundingBox();
    await page.evaluate(() => { window.__s = []; const t0 = performance.now(); const f = () => { const c = document.querySelector("#pt .pt-secret"); if (c) { const cs = getComputedStyle(c);
      const v = [c.offsetHeight, Math.round(c.getBoundingClientRect().height * 10) / 10, c.className.replace("pt-secret imp-card", "").trim(), cs.transform, cs.borderColor, document.activeElement === c ? "focus" : "", cs.outlineStyle].join("|");
      if (!__s.length || __s[__s.length - 1][1] !== v) __s.push([Math.round(performance.now() - t0), v]); } if (performance.now() - t0 < 1500) requestAnimationFrame(f); }; f(); });
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await wait(page, 250);
    const c250 = await card(page);
    await wait(page, 700);
    const c950 = await card(page);
    const kids = await page.evaluate(() => [...document.querySelector("#pt .pt-secret").children].map((x) => x.className + ":" + x.offsetHeight + "x" + x.offsetWidth + ":" + getComputedStyle(x).fontFamily.slice(0, 24)));
    const sm = await page.evaluate(() => __s);
    await page.mouse.up();
    console.log("PROBE " + name + " " + role + " " + (W || 428) + " " + word + " h250=" + c250.h + " h950=" + c950.h + " border=" + c250.border + " cls=" + c250.cls);
    console.log("PROBE   kids " + JSON.stringify(kids));
    if (word === words[0]) console.log("PROBE   samples " + JSON.stringify(sm));
    await ctx.close();
  };
  for (const W of [0, 320]) { await run("a", "imp", "-", W); for (const w of words) await run("a", "crew", w, W); }
  await browser.close();
})();
`;
module._compile(src, __filename);
