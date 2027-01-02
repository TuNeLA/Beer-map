// a very small DOM: enough to run one module and read its text
export function makeDoc() {
  const strip = s => String(s).replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]*>/g, " ");
  class N {
    constructor(tag, doc) { this.tagName = String(tag).toUpperCase(); this.nodeType = 1; this.childNodes = []; this.attributes = {}; this.parentNode = null; this._l = {}; this.style = { setProperty() {} }; this.dataset = {}; this.ownerDocument = doc; this.hidden = false; this._cls = ""; }
    get className() { return this._cls; } set className(v) { this._cls = String(v); }
    get classList() { const t = this, a = () => t._cls.split(/\s+/).filter(Boolean); return { add: (...c) => { t._cls = [...new Set([...a(), ...c])].join(" "); }, remove: (...c) => { t._cls = a().filter(x => !c.includes(x)).join(" "); }, contains: c => a().includes(c), toggle: (c, on) => { const has = a().includes(c), w = on == null ? !has : on; w ? this.classList.add(c) : this.classList.remove(c); return w; } }; }
    get children() { return this.childNodes.filter(c => c.nodeType === 1); }
    get firstChild() { return this.childNodes[0] || null; } get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
    get firstElementChild() { return this.children[0] || null; }
    get nextSibling() { const p = this.parentNode; return p ? p.childNodes[p.childNodes.indexOf(this) + 1] || null : null; }
    setAttribute(k, v) { this.attributes[k] = String(v); if (k === "class") this._cls = String(v); if (k === "hidden") this.hidden = true; }
    getAttribute(k) { return k === "class" ? this._cls : k in this.attributes ? this.attributes[k] : null; }
    hasAttribute(k) { return k in this.attributes; } toggleAttribute(k, on) { const h = k in this.attributes, w = on == null ? !h : !!on; if (w) this.setAttribute(k, ""); else this.removeAttribute(k); return w; } scrollIntoView() {} scrollTo() {} removeAttribute(k) { delete this.attributes[k]; if (k === "hidden") this.hidden = false; }
    appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); this.childNodes.push(c); c.parentNode = this; return c; }
    insertBefore(c, r) { const i = r ? this.childNodes.indexOf(r) : -1; if (c.parentNode) c.parentNode.removeChild(c); if (i < 0) this.childNodes.push(c); else this.childNodes.splice(this.childNodes.indexOf(r), 0, c); c.parentNode = this; return c; }
    removeChild(c) { const i = this.childNodes.indexOf(c); if (i >= 0) this.childNodes.splice(i, 1); c.parentNode = null; return c; }
    replaceChildren(...k) { this.childNodes = []; k.forEach(c => this.appendChild(c)); }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    replaceWith(n) { const p = this.parentNode; if (p) { p.insertBefore(n, this); p.removeChild(this); } }
    get textContent() { return this.childNodes.map(c => c.nodeType === 3 ? c.nodeValue : c.textContent).join(""); }
    set textContent(v) { this.childNodes = []; if (v !== "") this.appendChild({ nodeType: 3, nodeValue: String(v), parentNode: this, remove() {} }); }
    get innerHTML() { return this._html || ""; } set innerHTML(v) { this._html = String(v); this.childNodes.forEach(c => { c.parentNode = null; }); this.childNodes = []; const t = strip(v).trim(); if (t) this.appendChild({ nodeType: 3, nodeValue: t, parentNode: this }); }
    insertAdjacentHTML(_, v) { const t = strip(v).trim(); if (t) this.childNodes.unshift({ nodeType: 3, nodeValue: t, parentNode: this }); }
    addEventListener(e, f) { (this._l[e] = this._l[e] || []).push(f); } removeEventListener() {}
    click() { this.fire("click"); } focus() { this.ownerDocument.activeElement = this; } blur() {}
    fire(e, x) { (this._l[e] || []).forEach(f => f.call(this, Object.assign({ type: e, target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} }, x))); }
    all() { return this.children.flatMap(c => [c, ...c.all()]); }
    matches(s) { return s.split(",").some(q => { q = q.trim().replace(/^:scope\s*>\s*/, "").split(/\s+/).pop(); const m = /^([a-z0-9]*)?((?:[.#][\w-]+)*)((?:\[[^\]]+\])*)$/i.exec(q); if (!m) return false; if (m[1] && this.tagName !== m[1].toUpperCase()) return false; if (!(m[2].match(/[.#][\w-]+/g) || []).every(x => x[0] === "." ? this.classList.contains(x.slice(1)) : this.getAttribute("id") === x.slice(1))) return false; return (m[3].match(/\[[^\]]+\]/g) || []).every(x => { const y = /\[([\w-]+)(?:=["']?([^"'\]]*)["']?)?\]/.exec(x); return y[2] == null ? this.hasAttribute(y[1]) : this.getAttribute(y[1]) === y[2]; }); }); }
    querySelectorAll(s) { return this.all().filter(n => n.matches(s)); } querySelector(s) { return this.querySelectorAll(s)[0] || null; }
    closest(s) { let n = this; while (n && n.matches) { if (n.matches(s)) return n; n = n.parentNode; } return null; }
    contains(n) { while (n) { if (n === this) return true; n = n.parentNode; } return false; }
    get isConnected() { return this.ownerDocument.body.contains(this); } getBoundingClientRect() { return { top: 0, left: 0, width: 100, height: 40 }; } getClientRects() { return [1]; }
  }
  const doc = { _l: {}, hidden: false, visibilityState: "visible", createElement: t => new N(t, doc), createTextNode: v => ({ nodeType: 3, nodeValue: String(v), parentNode: null }), createDocumentFragment: () => new N("frag", doc),
    addEventListener(e, f) { (doc._l[e] = doc._l[e] || []).push(f); }, removeEventListener() {}, getElementById: id => doc.body.all().find(n => n.getAttribute("id") === id) || null, querySelectorAll: s => doc.body.querySelectorAll(s), querySelector: s => doc.body.querySelector(s) };
  doc.body = new N("body", doc); doc.head = new N("head", doc); doc.documentElement = new N("html", doc); doc.documentElement.lang = "sv"; doc.activeElement = doc.body;
  return doc;
}
export function makeWin(extra) {
  const store = {}, L = {}, document = makeDoc();
  const w = { document, console, setTimeout, clearTimeout, setInterval: (f, t) => { const x = setInterval(f, t); x.unref && x.unref(); return x; }, clearInterval, Promise, Date, Math, JSON, requestAnimationFrame: f => setTimeout(f, 0),
    localStorage: { getItem: k => k in store ? store[k] : null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }, navigator: { onLine: true, userAgent: "iPhone" }, location: { search: "", hash: "", pathname: "/", href: "http://x/" },
    addEventListener: (e, f) => { (L[e] = L[e] || []).push(f); }, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), performance: { now: () => Date.now() }, getComputedStyle: () => ({ display: "block", visibility: "visible", opacity: "1" }) };
  w.window = w; w.self = w; w.globalThis = w; w._store = store; w._fire = (e, x) => (L[e] || []).forEach(f => f(x || {}));
  return Object.assign(w, extra || {});
}
