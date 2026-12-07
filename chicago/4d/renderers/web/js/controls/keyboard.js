/** Keyboard ownership follows focus, never whether a non-modal panel is visible.
 * A menu's arrows, a button's Space and a reader's scrolling belong to that UI.
 * The capture handler and the movement backend must make the same decision. */
const READERS = '#navigator, #popup, #panel, #gate, #jaunt-panel, .pic-viewer, dialog, [role="dialog"]';
const CONTROLS = 'button, a[href], summary, input, textarea, select, audio[controls], video[controls], [role="button"], [role="tab"], [role="slider"], [role="spinbutton"], [role="listbox"], [role="menuitem"]';
/** T-3749: key events the game controller pressed (controls/gamepad.js). They reach every key's
 * own listener as the keyboard's would, but they are not the visitor taking up the keyboard. */
export const padEvents = new WeakSet();
const element = target => target?.nodeType === 3 ? target.parentElement : target;

/** Kept separate from UI ownership: E may close a card, but never a text field. */
export function isTyping(target) {
  const el = target instanceof HTMLElement ? target : null;
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function ownsKeyboard(target) {
  const el = element(target);
  return !!el && (isTyping(el) || !!el.closest?.(READERS) || !!el.closest?.(CONTROLS));
}

/** Keys that walk or turn and mean nothing to a card, a button or a reader (the arrows scroll
 * a card, so they stay the card's): KeyW/A/S/D and the turn keys Z and X. */
export const WALK_KEYS = Object.freeze(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyX']);
/** Key events that let a held card go (createWalkRelease): the town takes them as if focus
 * had been there, so the press that lets the card go is also the first step. */
export const releasedEvents = new WeakSet();

/**
 * The owner, 2026-12-07 (dev 1904, Go to the Grey house): "it seemed like i had no control and
 * could not get it back". Arriving opens the house's card and gives it the keyboard (T-2954),
 * and with the household standing at the gate every click on the town opened one of THEM
 * (a click on another person switches cards, the teen playtest), so nothing walked. A card
 * holds the keyboard for reading, but a walking key is the visitor taking the town back: it
 * lets go of the held card (`release`, which puts it away without taking focus) and walks.
 * Typing, a modifier, a dialog or picture viewer, and a controller's own key presses are not.
 *
 * @param {object} o
 * @param {() => boolean} o.held     a card is holding the keyboard now (a building's card,
 *                                   or Inspect opened by hand)
 * @param {(event) => boolean|void} o.release  put it away; false when it could not
 * @param {() => boolean} [o.enabled]
 */
export function createWalkRelease({ held, release, enabled = () => true }) {
  return (event) => {
    if (!event || padEvents.has(event) || event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return false;
    if (!WALK_KEYS.includes(event.code) || !enabled() || !held()) return false;
    const target = element(event.target);
    if (isTyping(target) || target?.closest?.('.pic-viewer, dialog, [role="dialog"]')) return false;
    if (release(event) === false) return false;
    // Focus left in the card's screen would still own the keys (the backend clears its held
    // keys every frame while it does): the town has them now.
    const doc = target?.ownerDocument ?? globalThis.document;
    const active = doc?.activeElement;
    if (active && ownsKeyboard(active)) active.blur?.();
    releasedEvents.add(event);
    return true;
  };
}

export function worldKeyAllowed(event, { holding = false, inspecting = false } = {}) {
  if (!event || event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return false;
  if (releasedEvents.has(event)) return true;
  const target = element(event.target);
  if (isTyping(target)) return false;
  const owned = ownsKeyboard(target);
  // T-2954/T-3022: E closes a building card opened by hand, including while its
  // buttons have focus. A nested picture dialog or another app owns its keys.
  if (owned) return event.code === 'KeyE' &&
    ((holding && !!target?.closest?.('#popup')) || (inspecting && !!target?.closest?.('#nav-app-inspect'))) &&
    !target.closest?.('.pic-viewer, dialog, [role="dialog"]');
  return !holding || event.code === 'KeyE';
}

/** Runs in capture, before a rail can preventDefault in its own bubbling handler. */
export function createDesktopKeyCapture({ enabled = () => true, holding = () => false, inspecting = () => false, activate, lock }) {
  return event => {
    if (padEvents.has(event)) return;
    if (!enabled() || !worldKeyAllowed(event, { holding: holding(), inspecting: inspecting() })) return;
    activate();
    if (/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(event.code)) lock();
  };
}
