/**
 * freeze-spinner.js — a spinner that shows itself while the page is frozen (Kevin, 2026-11-30:
 * "For things you know freeze can you add a elegant spinner on the button or something
 * visible so the user doesn't freak").
 *
 * Some work still holds the main thread for one to three seconds on a weak computer (a Go to
 * across 1871 rebuilds the walking map, a long walk in 1812 is planned in one go, a jaunt that
 * changes the season links new shaders). A spinner drawn by script cannot turn while script is
 * busy, so this one is not drawn by script. It is a small ring under the crosshair with two
 * Web Animations the compositor runs on its own thread: the ring's turn, and a fade in that
 * waits SHOW_AFTER_MS. Every frame the page draws, this module puts the fade back to its
 * start, so while frames keep coming it never shows. When the main thread stops, frames stop,
 * nothing puts the fade back, and the compositor fades the ring in and keeps it turning until
 * the work is done; the next frame hides it again. Nothing has to know which work is slow,
 * nothing waits a frame before it starts, and every caller keeps its synchronous answer.
 *
 * Reduced motion (motion.js): the ring stands still (a still arc), the fade stays.
 * aria-hidden: it says nothing to a screen reader, which hears the result when it comes.
 */
import { reducedMotion, onMotionChange } from './motion.js';

/** A frame longer than this shows the spinner (frames on the slowest computers are ~100-300 ms). */
export const SHOW_AFTER_MS = 700;
const FADE_MS = 180;
const TURN_MS = 900;

const STYLE = `
.freeze-spinner{position:fixed;left:50%;top:calc(50% + 84px);width:40px;height:40px;margin-left:-20px;
  border-radius:50%;background:rgba(18,16,14,.58);box-shadow:0 2px 10px rgba(0,0,0,.28);
  pointer-events:none;opacity:0;z-index:2147483000;will-change:opacity;contain:strict}
.freeze-spinner__ring{position:absolute;inset:9px;border-radius:50%;box-sizing:border-box;
  border:2.5px solid rgba(255,255,255,.22);border-top-color:rgba(255,255,255,.95);will-change:transform}
`;

/**
 * Mount the spinner on `root` and start watching frames. Returns { stop(), shown, shows }:
 * `shown` is whether the last frame found it showing (a harness aid; the page never needs it).
 */
export function createFreezeSpinner({ root = globalThis.document?.body, showAfterMs = SHOW_AFTER_MS } = {}) {
  const doc = root?.ownerDocument;
  if (!doc || typeof root.animate !== 'function' || typeof requestAnimationFrame !== 'function') {
    return { stop() {}, get shown() { return false; } };
  }
  if (!doc.getElementById('freeze-spinner-style')) {
    const style = doc.createElement('style');
    style.id = 'freeze-spinner-style';
    style.textContent = STYLE;
    doc.head.appendChild(style);
  }
  const el = doc.createElement('div');
  el.className = 'freeze-spinner';
  el.setAttribute('aria-hidden', 'true');
  const ring = doc.createElement('span');
  ring.className = 'freeze-spinner__ring';
  el.appendChild(ring);
  root.appendChild(el);

  const total = showAfterMs + FADE_MS;
  const fade = el.animate(
    [{ opacity: 0 }, { opacity: 0, offset: showAfterMs / total }, { opacity: 1 }],
    { duration: total, fill: 'forwards' },
  );
  let turn = null;
  const setMotion = () => {
    if (reducedMotion()) { turn?.cancel(); turn = null; ring.style.transform = 'rotate(45deg)'; return; }
    ring.style.transform = '';
    turn ??= ring.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
      { duration: TURN_MS, iterations: Infinity });
  };
  setMotion();
  const unhook = onMotionChange?.(setMotion);

  let shown = false, shows = 0, raf = 0, stopped = false;
  const frame = () => {
    if (stopped) return;
    // What the compositor did since the last frame: past the wait, it was showing.
    shown = (fade.currentTime ?? 0) > showAfterMs;
    if (shown) shows++;
    fade.currentTime = 0;
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  // A hidden page draws no frames: hold the fade, so the page does not come back showing it.
  const onVisibility = () => {
    if (doc.hidden) fade.pause();
    else { fade.currentTime = 0; fade.play(); }
  };
  doc.addEventListener('visibilitychange', onVisibility);

  return {
    get shown() { return shown; },
    /** How many frames it has shown for (a harness aid). */
    get shows() { return shows; },
    stop() {
      stopped = true;
      cancelAnimationFrame(raf);
      doc.removeEventListener('visibilitychange', onVisibility);
      fade.cancel(); turn?.cancel();
      if (typeof unhook === 'function') unhook();
      el.remove();
    },
  };
}
