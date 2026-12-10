// A small fake page for the Navigator's screens that build with plain DOM calls (T-4118: the
// Log book and Pack tests). Elements keep their children, text, attributes, dataset and click
// listeners; `find(pred)` walks the tree and `text()` reads it all.
export function mem() {
  const m = new Map();
  return {
    m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; },
  };
}

class FakeEl {
  constructor(doc, tag) {
    this.ownerDocument = doc; this.tag = tag; this.children = []; this._text = ''; this.attrs = new Map();
    this.dataset = {}; this.hidden = false; this.className = ''; this.listeners = new Map(); this.parentNode = null;
  }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { this._text = String(v ?? ''); for (const c of this.children) c.parentNode = null; this.children = []; }
  append(...nodes) {
    for (const n of nodes) {
      const node = typeof n === 'string' ? Object.assign(new FakeEl(this.ownerDocument, '#text'), { _text: n }) : n;
      node.parentNode?.children && (node.parentNode.children = node.parentNode.children.filter((c) => c !== node));
      node.parentNode = this; this.children.push(node);
    }
  }
  prepend(...nodes) { const kids = this.children; this.children = []; this.append(...nodes); this.children.push(...kids); }
  replaceChildren(...nodes) { for (const c of this.children) c.parentNode = null; this.children = []; this._text = ''; this.append(...nodes); }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  removeAttribute(k) { this.attrs.delete(k); }
  addEventListener(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, []); this.listeners.get(type).push(fn); }
  removeEventListener(type, fn) { this.listeners.set(type, (this.listeners.get(type) ?? []).filter((f) => f !== fn)); }
  dispatch(type, ev = {}) { for (const fn of this.listeners.get(type) ?? []) fn({ type, target: this, preventDefault() {}, stopPropagation() {}, ...ev }); }
  click() { this.dispatch('click'); }
  focus() { this.focused = (this.focused ?? 0) + 1; }
  scrollIntoView() {}
  contains(n) { for (let x = n; x; x = x.parentNode) if (x === this) return true; return false; }
  /** Every descendant that `pred` picks, in document order. */
  find(pred) { const out = []; const walk = (e) => { for (const c of e.children) { if (pred(c)) out.push(c); walk(c); } }; walk(this); return out; }
  text() { return this.textContent; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
}

export function fakeDoc() {
  const doc = {
    createElement: (tag) => new FakeEl(doc, tag),
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  return doc;
}
