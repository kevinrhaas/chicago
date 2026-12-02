// A visit to Nearby owns its selection until the visitor goes back or leaves
// the Navigator. Each level remembers the row that opened the next one.
export function createNearbyMenu({ targets, show, leave, origin, attend = () => null }) {
  let pages = [], reading = false, started = null, release = null;
  const clear = () => { release?.(); release = null; pages = []; started = null; reading = false; };
  const present = () => { reading = false; show(); };
  function start() { clear(); started = origin(); }
  function push(page) { pages.push(page); present(); }
  function back() {
    if (!pages.length) return false;
    if (reading) present();
    else if (pages.length > 1) { pages.pop(); release?.(); release = null; present(); }
    else { const to = started; clear(); leave(to); }
    return true;
  }
  const api = {
    get active() { return pages.length > 0; },
    get reading() { return reading; },
    get view() { return reading ? null : pages.at(-1) ?? null; },
    open() { start(); push({ title: 'Nearby', rows: targets }); return true; },
    role(card) {
      if (!card) return;
      if (!pages.length) start();
      push({ title: card.title, paragraphs: [card.description, card.basis, card.fallbackBasis, card.wardrobeBasis].filter(Boolean),
        note: [card.scene, 'Reconstructed role'].filter(Boolean).join(' · '), rows: () => [] });
    },
    choose(row) {
      const page = pages.at(-1);
      if (!page) return;
      page.focus = row.id;
      if (row.rows) { release?.(); release = attend(row) ?? null; push(row); }
      else if (row.read) { reading = true; row.read(); }
      else if (row.run) { if (row.run()) { const to = started; clear(); leave(to); } else present(); }
    },
    back, clear,
  };
  return api;
}

export function renderNearby(root, model, labels) {
  const page = model.view, doc = root.ownerDocument;
  if (!page) return;
  const el = (tag, text, cls) => {
    const n = doc.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n;
  };
  const box = el('section', '', 'nearby-menu'); box.setAttribute('aria-label', page.title);
  const back = el('button', '‹ Back', 'nav-tile'); back.type = 'button'; back.onclick = model.back;
  const keys = labels();
  const hint = el('p', keys ? keys + ' · ↑ ↓ to choose' : '↑ ↓ to choose · Enter to select · Esc to go back', 'nav-sub');
  box.append(back, el('h2', page.title, 'nav-place'), hint);
  if (page.note) box.append(el('p', page.note, 'nav-sub'));
  for (const text of page.paragraphs ?? []) box.append(el('p', text));
  const buttons = [];
  for (const row of page.rows()) {
    const b = el('button', row.title, 'nav-tile');
    b.type = 'button'; b.dataset.choice = row.id;
    if (row.detail) b.append(el('small', row.detail, 'nav-sub'));
    b.onclick = () => model.choose(row); box.append(b); buttons.push(b);
  }
  if (!buttons.length && !page.paragraphs) box.append(el('p', 'Nothing is in reach. Walk closer or look toward an object.', 'nav-sub'));
  box.onkeydown = e => {
    const list = [back, ...buttons], i = list.indexOf(doc.activeElement);
    const delta = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (delta) { e.preventDefault(); list[Math.max(0, Math.min(list.length - 1, i + delta))].focus(); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); model.back(); }
    const b = /^[1-9]$/.test(e.key) && buttons[Number(e.key) - 1];
    if (b) { e.preventDefault(); e.stopPropagation(); b.click(); }
  };
  root.replaceChildren(box);
  const focus = buttons.find(b => b.dataset.choice === page.focus) ?? buttons[0] ?? back;
  if (!root.hidden) focus.focus({ preventScroll: true });
}
