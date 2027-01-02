// T4 forms (1 Jan 2027): codes that are pasted, the QR scanner on iPhone, the white border of our QR codes, a town from half a word, opening
// hours on a number pad, the words that wait in a chat. The real docs/ code runs in a small DOM. Run: node --test tests/unit/forms.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DOCS, loadScript, functionSource } from "./load.mjs";
import { makeDoc, makeWin } from "./minidom.mjs";
const rd = (f) => fs.readFileSync(path.join(DOCS, f), "utf8"), tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));
const APP = "https://tunela.github.io/Beer-map/docs/", FRIEND = APP + "?friend=K7Q2MXA";
// what a browser does with a paste: no more signs than maxlength, then one "input" event
const paste = (i, s) => { const m = +i.getAttribute("maxlength") || 1e9; i.value = String(s).replace(/[\r\n]/g, "").slice(0, m); i.fire("input"); };
// the same el() as the app, on the small DOM
const maker = (doc) => (tag, at, kids) => {
  const n = doc.createElement(tag); if (n.value === undefined) n.value = "";
  Object.entries(at || {}).forEach(([k, v]) => { if (v == null) return; if (k === "text") n.textContent = v; else if (k === "html") n.innerHTML = v; else if (/^on/.test(k)) n.addEventListener(k.slice(2), v); else { n.setAttribute(k, v); if (k === "value") n.value = v; } });
  [].concat(kids || []).forEach((c) => { if (c) n.appendChild(typeof c === "string" ? doc.createTextNode(c) : c); }); return n;
};

/* ---------- a pasted link ---------- */
test("the group code field never takes a word of the address as the code", () => {
  const U = loadScript("js/util.js").U;
  for (const s of [APP, FRIEND, APP + "?party=KBTR", "Häng med " + APP]) assert.equal(U.codeFrom(s), "", s);   // old code: TUNELA
  for (const s of [APP + "?join=ABC234", "Gå med i TPM " + APP + "?join=abc234&by=Anton", APP + "?ev=ABC234", "ABC-234", "abc 234", "Kod: ABC234"]) assert.equal(U.codeFrom(s), "ABC234", s);
});
test("a link of another kind opens what it is, always in this app, never a link that moves the account", () => {
  const went = [], w = loadScript("js/util.js", { location: { pathname: "/docs/", assign: (u) => went.push(u) } }), U = w.U;
  const near = [], inn = []; w.NEAR = { openNearLink: (f, c) => near.push(c) }; w.PN = { showJoin: (c) => inn.push(c) };
  for (const s of [APP + "?join=ABC234", "https://x.supabase.co/functions/v1/card?t=join&id=abc234&by=Anton"]) assert.equal(U.openOwn(s), true, s); assert.deepEqual(inn, ["ABC234", "ABC234"]);
  assert.equal(U.openOwn("Bli min vän\n" + FRIEND), true); assert.deepEqual(near, ["K7Q2MXA"]);
  assert.equal(U.openOwn("https://evil.example/x?party=KBTR"), true); assert.deepEqual(went, ["/docs/?party=KBTR"]);
  for (const s of ["", "hej", APP, APP + "?flytt=ABCDEFGH", "ABC234"]) assert.equal(U.openOwn(s), false, s);
});
test("both group code sheets open such a link instead of an error", () => {
  for (const f of ["js/app-groups.js", "js/pnui.js"]) assert.match(rd(f), /c\.length !== 6\) \{ if \(!\(U\.openOwn && U\.openOwn\(/, f);
});

/* ---------- js/near.js: add a friend ---------- */
function nearPage(win) {
  const doc = makeDoc(), el = maker(doc), said = [], asked = [], src = rd("js/near.js");
  const sheet = doc.createElement("div"); sheet.setAttribute("id", "sheet"); doc.body.appendChild(sheet); doc.querySelector = (s) => doc.body.querySelector(s);
  const A = { el, btn: (t, c, f) => el("button", { class: c, text: t, onclick: f }), toast: (t) => said.push(t), openSheet: (t, fn) => { const b = doc.createElement("div"); sheet.appendChild(b); fn(b); } };
  const w = Object.assign({ document: doc, navigator: {}, U: loadScript("js/util.js").U, setTimeout, clearTimeout, Promise, console }, win); w.window = w;
  const names = ["codeFrom", "stopScan", "canScan", "qrReader", "startScan", "openAdd"].map((n) => functionSource(src, n)).filter(Boolean);
  const c = vm.createContext(Object.assign(w, { A, L: (s) => s, icon: () => "", back() {}, sendRequest: (p, done) => { asked.push(p.p_code); done({ status: "accepted" }); } }));
  vm.runInContext("var scan = null, scanNo = 0;\n" + names.join("\n"), c);
  return { c, doc, said, asked, sheet };
}
test("a friend link works inside a whole message with more lines, and no address becomes a code", () => {
  const { c } = nearPage();
  for (const s of [FRIEND, "Bli min vän på PintsNow\n" + FRIEND + "\nVi ses!", "k7q2mxa", "K7Q 2MXA"]) assert.equal(c.codeFrom(s), "K7Q2MXA", s);
  assert.equal(c.codeFrom(APP + "?join=ABC234"), "");
});
test("iPhone (no BarcodeDetector): the friend sheet has a scanner, and a scanned code adds the friend", async () => {
  const files = [], kinds = []; let stopped = 0;
  const win = { Worker: class {}, WebAssembly, navigator: { mediaDevices: { getUserMedia: () => Promise.resolve({ getTracks: () => [{ stop: () => { stopped++; } }] }) } },
    PN: { load: (u) => { files.push(u); win.BARCODE = w.BARCODE = { detector: (k) => { kinds.push(k); return Promise.resolve({ detect: () => Promise.resolve([{ rawValue: FRIEND }]) }); } }; return Promise.resolve(); } } };
  const p = nearPage(win), w = p.c;
  w.openAdd(); const b = p.sheet.querySelector(".sa-add-scan");
  assert.ok(b, "the button \"Skanna QR-kod\" is there"); assert.doesNotMatch(p.sheet.textContent, /så öppnas appen/);
  b.click(); await tick(700);
  assert.deepEqual(files, ["./js/barcode.js"]); assert.deepEqual(kinds, ["qr"]); assert.deepEqual(p.asked, ["K7Q2MXA"]); assert.equal(stopped, 1, "the camera is off again");
});
test("no camera at all: the sheet says what works (the link), not that the phone camera opens the app", () => {
  const p = nearPage({}); p.c.openAdd();
  assert.equal(p.sheet.querySelector(".sa-add-scan"), null); assert.match(p.sheet.textContent, /Klistra in den i rutan ovanför/);
});

/* ---------- the reader itself: our ZXing file reads our own QR code ---------- */
// the friend link above as a QR code (version 4, level M, 33 modules), one base 36 number for each row
const ROWS = "3xhcgan 20o4rwh 2v9sme5 2vl6vrx 2vc0nz1 206tkxt 3xbl6yn gvk00 2tssrwr 1xa46zx 1bv9q61 qw55yi a5xans 219ord2 1y4rtd8 2b2qbcc ltrjks 1so3jvd 1vqh912 3wipe37 1tveazy 2ptal3h 1b6o6z 1f5kgpn 2gni60i c5sew 3xdm0y8 20j4a3i 2v9jj06 2vojiul 2vmytig 209qui9 3xbttqs".split(" ").map((x) => parseInt(x, 36).toString(2).padStart(33, "0"));
function picture(px, pad, out) {   // the code on white, the white on our dark sheet
  const W = px + 2 * (pad + out), d = new Uint8ClampedArray(W * W * 4), n = ROWS.length;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const a = x - out - pad, b = y - out - pad, white = x >= out && y >= out && x < W - out && y < W - out, dark = a >= 0 && b >= 0 && a < px && b < px ? ROWS[Math.floor(b * n / px)][Math.floor(a * n / px)] === "1" : !white;
    d.set(dark ? [11, 16, 48, 255] : [255, 255, 255, 255], (y * W + x) * 4);
  }
  return { w: W, h: W, buf: d.buffer };
}
test("the worker of js/barcode.js reads a QR code when it is asked to, and still reads only can barcodes for the beer scanner", async () => {
  const got = [], dir = path.join(DOCS, "js");
  const s = { console, WebAssembly, URL, TextDecoder, TextEncoder, performance, setTimeout, clearTimeout, Uint8ClampedArray, location: { href: pathToFileURL(path.join(dir, "barcode-worker.js")).href },
    postMessage: (m) => got.push(m), ImageData: class { constructor(d, w, h) { Object.assign(this, { data: d, width: w, height: h, colorSpace: "srgb" }); } },
    fetch: (u) => Promise.resolve(new Response(fs.readFileSync(fileURLToPath(String(u))), { headers: { "content-type": "application/wasm" } })) };
  s.self = s; s.globalThis = s; const c = vm.createContext(s); s.importScripts = (u) => vm.runInContext(fs.readFileSync(path.join(dir, u), "utf8"), c);
  vm.runInContext(rd("js/barcode-worker.js"), c);
  const ask = async (o) => { got.length = 0; s.onmessage({ data: Object.assign({ t: "read", id: 1 }, picture(200, 28, 40), o) }); for (let i = 0; i < 200 && !got.length; i++) await tick(25); return got[0] && got[0].codes; };
  assert.deepEqual(JSON.parse(JSON.stringify(await ask({ qr: true }))), [{ rawValue: FRIEND, format: "qr_code" }]);
  assert.equal((await ask({})).length, 0);
});

/* ---------- the white border (ISO/IEC 18004: 4 modules) ---------- */
// the smallest QR version that holds n bytes at level M (the library picks it the same way) → modules on one side
const modules = (n) => 17 + 4 * ([14, 26, 42, 62, 84, 106, 122, 152, 180, 213].findIndex((c) => c >= n) + 1);
test("every QR code has a white border of 4 modules and is big enough", () => {
  const css = ["styles.css", "ds.css", "pnds.css", "join.css", "duel.css", "party.css", "rundan.css"].map(rd).join("\n"), sp6 = 32;
  const pad = (sel) => { const r = [...css.matchAll(new RegExp("(?:^|[}\\n])(?:#sheet-body )?\\" + sel + "\\{([^}]*)\\}", "g"))].map((m) => (/(?:^|;)padding:([^;]+)/.exec(m[1]) || [])[1]).filter(Boolean).pop() || "0";
    const v = /^var\((--[\w-]+)\)/.exec(r); return v ? (v[1] === "--sp-6" ? sp6 : parseFloat((new RegExp(v[1] + ":(\\d+)px").exec(css) || [])[1] || (v[1] === "--sp-3" ? 12 : 0))) : parseFloat(r); };
  for (const [sel, px, text] of [[".qr", 184, APP + "?invite=1"], [".jn-qr", 200, APP + "?join=ABC234&by=Anton"], [".sa-mine-qr", 200, FRIEND], [".du-qr", 208, APP + "?duel=ABCD2345"], [".mn-inst-qr", 200, APP],
    [".pt-qr", 200, APP + "?party=KBTR"], [".rnd-qr", 168, "https://app.swish.nu/1/p/sw/?sw=46701234567&amt=120.0&msg=PintsNow%20-%20Notan"]]) {
    const one = px / modules(Buffer.byteLength(text)); assert.ok(pad(sel) >= 4 * one - 0.01, sel + ": " + pad(sel) + " px is " + (pad(sel) / one).toFixed(1) + " modules, needs 4");
  }
  assert.equal([...rd("js/join.js").matchAll(/\bqr\(\w+, \w+, (\d+)\)/g)].every((m) => +m[1] === 200), true, "the two codes of the invite sheets are 200 px");
  assert.match(css, /\.pt-qr img,\.pt-qr canvas\{width:200px;height:200px\}/); assert.match(rd("js/party-ui.js"), /QRCode\(qr, \{ text: link, width: 400, height: 400,/);
});

/* ---------- the code fields of a game room and a duel ---------- */
const field = (file, cls, ctx) => {   // the field as the module makes it, with its own "input" listener
  const src = rd(file), at = src.search(new RegExp("var \\w+ = el\\(\"input\", \\{ class: \"[^\"]*" + cls)), name = /var (\w+)/.exec(src.slice(at))[1], doc = makeDoc();
  const line = src.slice(at, src.indexOf("});", at) + 3), from = src.indexOf(name + ".addEventListener(\"input\"", at), fn = functionSource(src.slice(from).replace("function (", "function onInput("), "onInput");
  const c = vm.createContext(Object.assign({ el: maker(doc), T: (k) => k, U: loadScript("js/util.js").U }, ctx)); vm.runInContext(line.replace(/^var /, "") + "\n" + name + ".addEventListener('input', " + fn + ");", c); return c[name];
};
test("a pasted room link or the whole invite text gives the room code", () => {
  const i = field("js/party-ui.js", "pt-codein");
  for (const [s, want] of [[APP + "?party=KBTR", "KBTR"], ["Hoppa in i partyrum KBTR " + APP + "?party=KBTR", "KBTR"], ["kbtr", "KBTR"], ["K B-T R", "KBTR"]]) { paste(i, s); assert.equal(i.value, want, s); }   // old: HTTP, HOPP
});
test("a pasted duel link gives the duel code", () => {
  const i = field("js/duel.js", "du-code");
  for (const [s, want] of [[APP + "?duel=ABCD2345", "ABCD2345"], ["https://x.supabase.co/functions/v1/card?t=duelinv&id=ABCD2345", "ABCD2345"], ["abcd2345", "ABCD2345"], ["abc234", "ABC234"]]) { paste(i, s); assert.equal(i.value, want, s); }   // old: HTTPS
});

/* ---------- the home town ---------- */
test("home town: half a word + Enter takes the town, not the half word; a phone without å ä ö finds Göteborg", () => {
  const src = rd("js/hometown.js"), towns = ["Borlänge", "Falun", "Ludvika", "Göta", "Göteborg"];
  const c = vm.createContext({ allTowns: () => towns, KEYS: {}, popOf: (n) => (n === "Göteborg" ? 600000 : 1), svSort: (a, b) => a.localeCompare(b, "sv") });
  vm.runInContext(["clean", "fold", "hitsOf", "best"].map((n) => functionSource(src, n)).filter(Boolean).join("\n"), c);
  const enter = /e\.key === "Enter"\) \{ e\.preventDefault\(\); pickIt\((.*?)\); \} \}\);/.exec(src)[1];
  const press = (t) => { c.inp = { value: t }; return vm.runInContext(enter, c); };
  for (const [t, want] of [["lud", "Ludvika"], ["Falun", "Falun"], ["goteborg", "Göteborg"], ["göt", "Göteborg"], ["Hemma på gården", "Hemma på gården"]]) assert.equal(press(t), want, t);
});

/* ---------- opening hours ---------- */
test("opening hours: the number pad has no colon, so the digits alone become a time", () => {
  const src = rd("js/hoursvote.js"), c = vm.createContext({}); vm.runInContext(functionSource(src, "toMin") + "\n" + functionSource(src, "toHM"), c);
  const fix = /\[oi, ci\]\.forEach\(function \(i\) \{ i\.addEventListener\("blur", (function \(\) \{.*?\})\); \}\);/.exec(src); assert.ok(fix, "the fields repair their text when you leave them");
  const leave = (v) => { c.i = { value: v }; vm.runInContext("(" + fix[1] + ")()", c); return c.i.value; };
  for (const [v, want] of [["1600", "16:00"], ["930", "09:30"], ["16", "16:00"], ["16.30", "16:30"], ["0200", "02:00"], ["", ""], ["99", "99"]]) assert.equal(leave(v), want, v);
  assert.match(src, /Skriv bara siffrorna: 1600 blir 16:00/);
});

/* ---------- the words that wait in a chat (js/draft.js, now also for chats) ---------- */
function phone() {   // one phone: the real draft.js + chatline.js, a localStorage with length and key()
  const kv = {}, localStorage = { getItem: (k) => (k in kv ? kv[k] : null), setItem: (k, v) => { kv[k] = String(v); }, removeItem: (k) => { delete kv[k]; }, key: (i) => Object.keys(kv)[i], get length() { return Object.keys(kv).length; } };
  const w = makeWin({ localStorage, MutationObserver: class { observe() {} disconnect() {} }, Event: class { constructor(t) { this.type = t; } } }); vm.createContext(w);
  w.start = () => { for (const f of ["js/draft.js", "js/chatline.js"]) vm.runInContext(rd(f), w); }; w.start(); w.kv = kv; return w;
}
test("chat: typed words wait when the chat closes, one text for each chat; sent, a day old or logged out = gone", () => {
  const w = phone(), el = maker(w.document), CL = () => w.PN.chatline;
  const open = (id) => { const list = el("ul"), row = el("div", { class: "chat-input" }, [el("input", { id: "chat-inp", maxlength: "140" })]), box = el("div", {}, [list, row]); w.document.body.appendChild(box);
    const inp = row.querySelector("#chat-inp"); inp.value = ""; inp.maxLength = 140; inp.dispatchEvent = (e) => inp.fire(e.type); CL().chat({ id, dm: true }, { list, input: row, alive: () => true }); return { inp, close: () => box.remove() }; };
  const type = (x, t) => { x.inp.value = t; x.inp.fire("input"); };
  let a = open("g1"); type(a, "Vi sitter på Pitch"); a.close();
  const b = open("g2"); assert.equal(b.inp.value, "", "another chat is empty"); type(b, "Hej"); b.close();
  a = open("g1"); assert.equal(a.inp.value, "Vi sitter på Pitch"); w.PN.draft(null, "chat.g1"); a.close(); a = open("g1"); assert.equal(a.inp.value, "", "sent = gone"); a.close();
  w.kv["olnu.draft.chat.g9"] = JSON.stringify({ t: "i förrgår", at: Date.now() - 2 * 864e5 }); w.start(); assert.ok(!("olnu.draft.chat.g9" in w.kv), "older than 24 hours: gone at the start");
  assert.equal(open("g2").inp.value, "Hej"); w.PN.draft.wipe(); assert.deepEqual(Object.keys(w.kv), [], "logout: the next person never sees it");
});
test("chat: both fields keep the words and both forget them after the send; the log never sees them", () => {
  assert.match(rd("js/social.js"), /if \(!left \|\| left === .*\{ inp\.value = ""; if \(window\.PN\.draft\) window\.PN\.draft\(null, "chat\." \+ g\.id\); \}/);
  assert.match(rd("js/gpage.js"), /window\.PN\.draft\(inp, "chat\." \+ g\.id\)/); assert.match(rd("js/gpage.js"), /inp\.value = ""; if \(window\.PN\.draft\) window\.PN\.draft\(null, "chat\." \+ g\.id\)/);
  const no = /var NOKEY = (\/.*\/i);/.exec(rd("js/pnlog-hooks.js"))[1]; assert.ok(vm.runInNewContext(no).test("draft.chat.1"));
});

/* ---------- the code from the mail, the Swish number ---------- */
test("the code from the mail can be pasted with the words round it", () => {
  const src = rd("js/account.js"), max = +/class: "acct-code"[\s\S]{0,260}?maxlength: "(\d+)"/.exec(src)[1], body = /function clean\(\) \{([\s\S]*?)if \(v !== inp\.value\)/.exec(src)[1];
  for (const [s, want] of [["Din kod: 123456", "123456"], ["123 456", "123456"], ["Din kod är 123456. Den gäller i 10 minuter.", "123456"], ["12", "12"], ["123456", "123456"]])
    assert.equal(vm.runInNewContext("(function () {" + body + " return v; })()", { inp: { value: s.slice(0, max) }, CODE_LEN: 6 }), want, s);
});
test("a Swish number works the way it stands on a web page", () => {
  const src = rd("js/rundan.js"), c = vm.createContext({}), max = +/rnd-swinp"[^}]*maxlength: "(\d+)"/.exec(src)[1]; vm.runInContext(functionSource(src, "normSwish"), c);
  for (const s of ["070-123 45 67", "+46 70 123 45 67", "+46 (0)70-123 45 67", "0046701234567"]) assert.equal(c.normSwish(s.slice(0, max)), "0701234567", s);
  for (const s of ["08-123 45 67", "12345", "+47 701 23 456"]) assert.equal(c.normSwish(s), null, s); assert.equal(c.normSwish(""), "");
});

/* ---------- small things ---------- */
test("a name field: the phone does not correct a nickname", () => {
  for (const [f, id] of [["js/app-account.js", "name-inp"], ["js/app-account.js", "rename-inp"], ["js/app-settings.js", "set-name"], ["js/join.js", "jn-name"], ["js/app-groups.js", "gname-inp"], ["js/pnui.js", "pn-ob-name"]]) {
    const src = rd(f), l = src.split("\n").find((x) => x.includes('"input"') && x.includes('id: "' + id + '"')); assert.ok(l, id);
    for (const a of ['autocapitalize: "words"', 'autocorrect: "off"', 'spellcheck: "false"']) assert.ok(l.includes(a), id + " " + a);
  }
});
test("pub crawl: a search with no hit says so", () => {
  const g = rd("js/games.js"); assert.match(g, /if \(!shown\) list\.appendChild\(el\("li", \{ class: "muted", text: T\("pickMiss", q\) \}\)\)/); assert.equal([...g.matchAll(/pickMiss: "[^"]*\{0\}/g)].length, 2);
});
