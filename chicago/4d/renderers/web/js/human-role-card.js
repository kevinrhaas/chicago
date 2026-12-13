// SPDX-License-Identifier: GPL-3.0-or-later
/** A role card has no directory link, personal biography or fabricated person id.
 *
 * Opened by a click it is a modal dialog, as it always was. Opened because the visitor walked
 * up to the figure (`approach`, T-4172 L20: the crib's keeper, after PR 2571 made walk-up
 * person cards stand beside the walk) it is a card at the corner of the screen that never
 * holds the walk: no focus taken, the pointer kept, and it goes again when the visitor walks
 * on (`closeWalkUpRoleCard`), unless a touch or click on it made it theirs. */
const WALK_UP_STYLE = { position: 'fixed', left: '16px', bottom: '16px', top: 'auto', right: 'auto', margin: '0', maxWidth: 'min(360px, calc(100vw - 32px))', maxHeight: '45vh', overflow: 'auto', zIndex: '40' };

export function showHumanRoleCard(card, { approach = false, owner = null } = {}) {
  if (!card) return;
  let dialog = document.getElementById('human-role-card');
  if (!dialog) {
    dialog = document.createElement('dialog'); dialog.id = 'human-role-card'; document.body.append(dialog);
    // A touch or click on a walked-into card makes it the visitor's own: it stays until closed.
    dialog.addEventListener('pointerdown', () => { delete dialog.dataset.approach; });
  }
  // A card the visitor opened is never replaced by one they walked into.
  if (approach && dialog.open && !dialog.dataset.approach) return;
  dialog.replaceChildren();
  const title = document.createElement('h2'); title.id = 'human-role-card-title'; title.textContent = card.title;
  dialog.setAttribute('aria-labelledby', title.id);
  const paragraphs = [card.description, `Scene: ${card.scene}. Grade: reconstructed.`, card.basis, `Fallback: ${card.fallbackBasis}`, `Wardrobe: ${card.wardrobeBasis}`]
    .map(text => { const p = document.createElement('p'); p.textContent = text; return p; });
  const close = document.createElement('button'); close.type = 'button'; close.textContent = 'Close'; close.onclick = () => dialog.close();
  dialog.append(title, ...paragraphs, close);
  if (approach) {
    dialog.dataset.approach = owner ?? 'walk-up';
    dialog.classList.add('walk-up');
    Object.assign(dialog.style, WALK_UP_STYLE);
    if (!dialog.open) dialog.show();
    return;
  }
  delete dialog.dataset.approach;
  dialog.classList.remove('walk-up');
  dialog.removeAttribute('style');
  if (document.pointerLockElement) document.exitPointerLock?.();
  if (dialog.open && !dialog.matches(':modal')) dialog.close();
  if (!dialog.open) dialog.showModal(); close.focus();
}

/** Put away a role card that opened because the visitor walked up to `owner` (any walked-into
 * one when `owner` is null). A card the visitor clicked or touched stays. */
export function closeWalkUpRoleCard(owner = null) {
  const dialog = document.getElementById('human-role-card');
  if (!dialog?.open || !dialog.dataset.approach) return false;
  if (owner && dialog.dataset.approach !== owner) return false;
  dialog.close();
  return true;
}
