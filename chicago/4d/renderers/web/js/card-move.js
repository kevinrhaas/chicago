// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * card-move.js — the story and question cards fold and move (T-3978).
 *
 * Kevin, 2026-12-03: *"we agreed to make the story and question boxes collapsible and moveable
 * like the jaunt boxes"*. Each card gets a fold key in its head (folded, only the head shows,
 * as the jaunt panel folds to its bar) and its head is a handle: dragged with a mouse or a
 * finger, the card goes where it is put and stays there for the next story or question, on
 * this device. A double click (or double tap) on the head puts it back in its own place.
 *
 * Both cards share one place, so a story and a question come up where the visitor last left
 * either. A fake document (tools/test_tales.mjs) has no style or pointer events: then nothing
 * here does anything but add the fold key.
 */

const KEY = 'chicago4d.storyCard.at';
const PAD = 8;

function readPlace(win) {
  try { const v = JSON.parse(win?.localStorage?.getItem(KEY) ?? 'null'); return v && Number.isFinite(v.x) && Number.isFinite(v.y) ? v : null; } catch { return null; }
}
function writePlace(win, at) {
  try { if (at) win?.localStorage?.setItem(KEY, JSON.stringify(at)); else win?.localStorage?.removeItem(KEY); } catch { /* private window */ }
}

/**
 * @param {HTMLElement} card
 * @param {HTMLElement} head      the card's top row: the handle, and where the fold key goes
 * @param {object} o
 * @param {Document} o.doc
 * @param {string} o.what         'story' | 'questions', for the fold key's name
 * @param {HTMLElement} [o.before]  the fold key goes before this (the close key)
 */
export function foldAndMove(card, head, { doc, what, before = null }) {
  const win = doc?.defaultView ?? null;
  const fold = doc.createElement('button');
  fold.type = 'button';
  fold.className = 'tale-fold';
  fold.textContent = '▾';
  const paint = () => {
    const folded = card.classList?.contains?.('tale-folded') ?? false;
    fold.textContent = folded ? '▸' : '▾';
    fold.setAttribute('aria-expanded', String(!folded));
    fold.setAttribute('aria-label', folded ? `Open the ${what}` : `Fold the ${what}`);
    fold.title = folded ? 'Open' : 'Fold';
  };
  const setFolded = (on) => { card.classList?.toggle?.('tale-folded', on); paint(); };
  fold.addEventListener?.('click', () => setFolded(!card.classList?.contains?.('tale-folded')));
  if (before && head.insertBefore) head.insertBefore(fold, before); else head.append(fold);
  paint();

  const style = card.style;
  const movable = !!(win && style && typeof card.getBoundingClientRect === 'function');
  function place(at) {
    if (!movable) return;
    if (!at) { for (const k of ['left', 'top', 'right', 'bottom', 'transform', 'width']) style.removeProperty(k); card.classList.remove('tale-moved'); return; }
    const r = card.getBoundingClientRect();
    const w = r.width || 320, h = r.height || 120;
    const x = Math.min(Math.max(PAD, at.x), Math.max(PAD, win.innerWidth - w - PAD));
    const y = Math.min(Math.max(PAD, at.y), Math.max(PAD, win.innerHeight - Math.min(h, 60) - PAD));
    style.width = `${Math.round(w)}px`;
    style.left = `${Math.round(x)}px`; style.top = `${Math.round(y)}px`;
    style.right = 'auto'; style.bottom = 'auto'; style.transform = 'none';
    card.classList.add('tale-moved');
  }
  if (movable) {
    head.classList.add('tale-handle');
    let drag = null;
    head.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest?.('button, a, input, select')) return;
      const r = card.getBoundingClientRect();
      drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false };
      try { head.setPointerCapture(e.pointerId); } catch { /* an old engine */ }
    });
    head.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag.moved = true;
      card.classList.add('tale-dragging');
      place({ x: e.clientX - drag.dx, y: e.clientY - drag.dy });
    });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (drag.moved) { const r = card.getBoundingClientRect(); writePlace(win, { x: r.left, y: r.top }); }
      card.classList.remove('tale-dragging');
      drag = null;
    };
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
    head.addEventListener('dblclick', (e) => { if (!e.target.closest?.('button')) { writePlace(win, null); place(null); } });
    win.addEventListener?.('resize', () => { if (!card.hidden && card.classList.contains('tale-moved')) place(readPlace(win)); });
  }
  return {
    /** A new story or question comes up open, where the visitor last put a card. */
    shown() { setFolded(false); place(readPlace(win)); },
    setFolded,
    get folded() { return card.classList?.contains?.('tale-folded') ?? false; },
  };
}
