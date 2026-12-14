/**
 * tracker.js — T-4188 (Kevin, 2026-12-13, "Mix B and C"): the tracker, the one place at the
 * top left that says what you are doing now. A trek's banner and the travel bar (riding, a
 * drive, walking to a place) stand in it, one under the other, beside the Navigator's rail;
 * the device on the left is for browsing, the tracker for the task in hand.
 *
 * On a phone (≤ 620 px) the travel bar keeps its place above the device's sheet, where a thumb
 * reaches its Stop, so it is moved back into the HUD's foot whenever the screen narrows.
 * The tracker owns no state: it only gives the two their place.
 */
const PHONE_MAX_PX = 620;

export function mountTracker({ doc = globalThis.document, win = globalThis.window } = {}) {
  if (!doc?.body) return null;
  let el = doc.getElementById('tracker');
  if (!el) {
    el = doc.createElement('div');
    el.id = 'tracker'; el.className = 'tracker';
    doc.body.append(el);
  }
  const travel = doc.getElementById('travel-banner');
  const home = travel?.parentElement ?? null;
  const mark = home ? doc.createComment('travel-banner') : null;
  if (mark) travel.before(mark);
  const phone = win?.matchMedia?.(`(max-width: ${PHONE_MAX_PX}px)`) ?? null;
  function place() {
    if (!travel || !mark) return;
    if (phone?.matches) { if (travel.parentElement !== home) mark.after(travel); }
    else if (travel.parentElement !== el) el.append(travel);
  }
  place();
  phone?.addEventListener?.('change', place);
  return { el, place };
}
