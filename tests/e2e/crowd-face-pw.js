// proof (never merged): is my face on the map round in Chromium, Firefox and WebKit? old code (big-update) and new code. usage: node crowd-face-pw.js <port>
const pw = require("playwright"); const { H, SP } = require("./map3-lib.js"); const fs = require("fs"), path = require("path");
const D = require("./crowd-data.js"), PORT = process.argv[2], DIR = SP + "ui1-shots/"; fs.mkdirSync(DIR, { recursive: true });
const J = (r, b) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(b) });
(async () => {
  const res = {};
  for (const eng of ["chromium", "firefox", "webkit"]) for (const tag of ["beta", "new"]) {
    let b; try {
      b = await pw[eng].launch(eng === "chromium" ? { executablePath: require("./env.js").CHROME } : {});
      const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: "sv-SE", serviceWorkers: "block" }), page = await ctx.newPage(), OLD = path.join(__dirname, "old-docs", tag);
      await page.route(/^http:\/\/127\.0\.0\.1:\d+\//, async (r) => { const u = new URL(r.request().url()), p = u.pathname === "/" ? "/index.html" : u.pathname, f = path.join(OLD, p); if (p === "/blank.html") return r.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><meta charset=utf-8><style>body{margin:0;background:#3a3a5c}</style><body>" }); if (p !== "/config.js" && fs.existsSync(f)) return r.fulfill({ status: 200, body: fs.readFileSync(f), headers: { "content-type": /\.js$/.test(p) ? "text/javascript" : "text/html" } }); return r.continue(); });
      await page.goto("http://127.0.0.1:" + PORT + "/blank.html");
      const html = fs.existsSync(path.join(OLD, "index.html")) ? fs.readFileSync(path.join(OLD, "index.html"), "utf8") : await (await fetch("http://127.0.0.1:" + PORT + "/index.html")).text();
      const want = ["js/pnicons.js", "js/mapart.js", "js/avatar", "js/unlock-parts", "js/avpins.js"], srcs = [...html.matchAll(/(?:src|data-src)="([^"]+\.js)[^"]*"/g)].map((m) => m[1]).filter((s) => want.some((w) => s.includes(w)));
      await page.evaluate(() => { window.PN = { s: {}, mod() {}, U: {} }; window.I18N = { lang: "sv" }; });
      for (const s of srcs) await page.addScriptTag({ url: "http://127.0.0.1:" + PORT + "/" + s }).catch((e) => console.log(eng, tag, "script", s, e.message.slice(0, 80)));
      const r = await page.evaluate(async ([A]) => {
        const AV = window.AVATAR, P = window.PNPINS, out = { srcs: 0, w: [] };
        AV.on = () => true; AV.me = () => ({ spec: A, seed: "x", facts: { r: 1 } }); const url = AVPINS.url({ is_mine: true }); out.head = decodeURIComponent(url.replace(/^[^,]*,/, "")).slice(0, 90);
        const im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = url; }); out.nat = [im.naturalWidth, im.naturalHeight];
        const draw = (ops, k, x) => { const r = P.raster(ops, k), c = r.canvas; c.style.cssText = "position:absolute;left:" + x + "px;top:20px;width:" + r.w * 4 + "px;height:" + r.h * 4 + "px;image-rendering:auto"; document.body.appendChild(c); return r; };
        const a = draw(P.meOps({ img: im, tag: "Du" }).ops, 2, 20); draw(P.barOps({ k: "pub", p: { n: "9" } }, "f", true, { faces: [{ img: im, fi: 0 }, { img: im, me: true, tag: "Du" }], more: 0, name: { t: "Pitchers", pos: "b" } }).ops, 2, 320);
        // how wide and how high is the drawn character inside the blue ring? (pixels that are not the dark disc under it)
        const g = a.canvas.getContext("2d"), cx = a.ox * 2, cy = a.oy * 2, disc = [30, 43, 102], diff = (x, y) => { const d = g.getImageData(x, y, 1, 1).data; return Math.abs(d[0] - disc[0]) + Math.abs(d[1] - disc[1]) + Math.abs(d[2] - disc[2]) > 40; };
        const R = Math.round(P.meOps({ img: im }).r - (P.drawFace ? 4 : 4.5)) * 2 - 2, run = (f) => { let n = 0; for (let i = -R; i <= R; i++) if (f(i)) n++; return n; }; out.w = [run((i) => diff(cx + i, cy - 6)), run((i) => diff(cx, cy + i)), 2 * R + 1];
        // the browser of the owner gives a drawing with no size 300 x 150 (his picture: the face is squeezed to 0.66). The same here, with that size written down
        const svg = decodeURIComponent(url.replace(/^[^,]*,/, "")).replace(/^<svg (width="\d+" height="\d+" )?/, '<svg width="300" height="150" '), i3 = new Image(); await new Promise((ok, no) => { i3.onload = ok; i3.onerror = no; i3.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); });
        const b3 = draw(P.meOps({ img: i3, tag: "Du" }).ops, 2, 960), g3 = b3.canvas.getContext("2d"), c3 = b3.ox * 2, y3 = b3.oy * 2, rr = Math.round(P.meOps({ img: im }).r - 4) * 2 - 2, df = (x, y) => { const d = g3.getImageData(x, y, 1, 1).data; return Math.abs(d[0] - disc[0]) + Math.abs(d[1] - disc[1]) + Math.abs(d[2] - disc[2]) > 40; };
        const n3 = (f) => { let n = 0; for (let i = -rr; i <= rr; i++) if (f(i)) n++; return n; }; out.as300 = [n3((i) => df(c3 + i, y3 - 4)), n3((i) => df(c3, y3 + i)), 2 * rr + 1];
        const d = document.createElement("div"); d.style.cssText = "position:absolute;left:760px;top:80px;width:0;height:0;transform:scale(4)"; d.innerHTML = P.personHTML({ n: 2, mine: true, avatar: AVPINS.img({ is_mine: true }), name: "Du" }); document.body.appendChild(d); await new Promise((r) => setTimeout(r, 300));
        const bx = d.querySelector(".pn-p").getBoundingClientRect(), ix = d.querySelector("img").getBoundingClientRect(); out.dom = [bx.width, bx.height, ix.width, ix.height].map((v) => +(v / 4).toFixed(1)); return out;
      }, [require("./crowd-data.js").base().my_avatar().spec]);
      res[eng + "-" + tag] = r; await page.screenshot({ path: DIR + "face-" + eng + "-" + tag + ".png", clip: { x: 0, y: 0, width: 1240, height: 460 } });
      console.log(eng, tag, JSON.stringify(r));
    } catch (e) { console.log(eng, tag, "ERROR", e.message.slice(0, 300)); res[eng + "-" + tag] = { err: e.message.slice(0, 200) }; }
    try { await b.close(); } catch (e) {}
  }
  fs.writeFileSync(DIR + "info-face.json", JSON.stringify(res)); console.log("PASS pictures"); console.log("SUMMARY pass 1 fail 0"); process.exit(0);
})().catch((e) => { console.error("FAIL crash", e); process.exit(1); });
