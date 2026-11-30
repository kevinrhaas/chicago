/**
 * touch.js — the mobile backend. Hand-rolled, no dependencies.
 *
 * Left half: a virtual thumbstick that appears wherever the thumb lands, so it
 * works on any hand size and any phone without a fixed hit target to hunt for.
 * Right half: drag to look. Tap without dragging: inspect what you tapped.
 *
 * Two things this has to get right, because 390x780 is a release gate:
 *
 *  - **`visualViewport`.** On iOS the URL bar slides away and `innerHeight`
 *    lies about it. Sizing the canvas from `window.innerHeight` gives you a
 *    scene that is a bar-height too tall, permanently, with the horizon parked
 *    off-screen. The viewport callback reports the available layout pixels,
 *    accounting for the visual viewport's browser magnification separately.
 *
 *  - **Pointer capture and multi-touch.** Walking and looking happen at the same
 *    time, one finger each, and either can be lifted first. Every pointer is
 *    tracked by id; nothing is global state that the other thumb can clobber.
 *
 *  - **A lift is never missed (T-3899).** A phone's browser can swallow the
 *    one pointerup the canvas was waiting for — a system or browser gesture, the
 *    page losing focus, an end that lands somewhere else. Trusting that single
 *    event latched the stick at full speed on an iPhone (Kevin, 2026-11-30): it
 *    turned but would not stop, and the left half refused every new thumb. So a
 *    held pointer ends on ANY of: its pointerup or pointercancel anywhere on the
 *    page, the canvas losing its capture, a touch end that leaves no finger on
 *    the glass, or the page blurring or going hidden. And a new thumb on a half
 *    that is still (wrongly) held takes that half over, so touching the stick
 *    again always clears a latch.
 */

const LOOK_SENSITIVITY = 0.0032;   // radians per CSS pixel
const STICK_RADIUS = 52;           // px to full deflection
const DEAD_ZONE = 6;               // px before anything moves
const TAP_MS = 260;                // hold shorter than this...
const TAP_SLOP = 12;               // ...and moved less than this = a tap
// Snap-turn (T-2653, a comfort setting under Move): with it on, a drag to look turns
// the view in whole steps — SNAP_DEG for every SNAP_PX of sideways drag — rather than
// smoothly. Pitch stays smooth: it is the sweep sideways that unsettles.
import { lookScale } from './intent.js';
import { viewportSize } from '../viewport.js';
import { isChromeOS, touchDefault } from '../device-profile.js';

export const SNAP_DEG = 30;
export const SNAP_PX = 48;

/**
 * Sideways drag, carried over from earlier moves, as whole snap steps. Returns the yaw
 * to turn now (radians, + is left, as the intent has it) and the drag still carried.
 * A drag to the right turns right, as the smooth look does.
 */
export function snapYaw(carryPx, dxPx, { stepDeg = SNAP_DEG, px = SNAP_PX } = {}) {
  let carry = carryPx + dxPx;
  let steps = 0;
  while (carry >= px) { carry -= px; steps -= 1; }
  while (carry <= -px) { carry += px; steps += 1; }
  return { yaw: steps * stepDeg * (Math.PI / 180), carry };
}

export function createTouchBackend({ intent, domElement, ui = {}, onViewport, snapTurn = () => false, lookSpeed = () => 1 }) {
  const { layer, stick, knob, risePad, riseUp, riseDown } = ui;

  /** pointerId -> { role, startX, startY, x, y, t0, moved } */
  const active = new Map();
  let moveId = null;
  let lookId = null;
  let enabled = false;

  function isTouchLike(e) {
    return e.pointerType === 'touch' || e.pointerType === 'pen';
  }

  /**
   * Pointer capture keeps a thumb that slides off the stick still driving it.
   * It throws for a pointer the browser does not consider active — a synthetic
   * event, an already-released id, older Safari — and none of those are worth
   * an uncaught exception in a walkthrough.
   */
  function capture(pointerId, on) {
    try {
      if (on) domElement.setPointerCapture?.(pointerId);
      else domElement.releasePointerCapture?.(pointerId);
    } catch { /* not capturable; events still arrive on the element */ }
  }

  function showStick(x, y) {
    if (!stick) return;
    stick.style.left = `${x}px`;
    stick.style.top = `${y}px`;
    stick.classList.add('on');
    if (knob) knob.style.transform = 'translate(0px, 0px)';
  }

  function moveKnob(dx, dy) {
    if (knob) knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  function hideStick() {
    stick?.classList.remove('on');
    if (knob) knob.style.transform = 'translate(0px, 0px)';
  }

  /**
   * The rise pad. Its own pointer handlers, NOT the canvas ones: the buttons
   * sit over the right half, which is the look region, so a thumb held on one
   * would otherwise also be dragging the view. `stopPropagation` plus their own
   * capture keeps the two apart.
   *
   * `pointercancel` matters as much as `pointerup` here — the browser steals a
   * pointer on scroll-gesture arbitration, and a stolen pointerup is how you get
   * a visitor ascending forever with nothing held.
   */
  function bindRise(btn, value) {
    if (!btn) return;
    const stop = () => {
      if (intent.rise === value) intent.rise = 0;
      btn.classList.remove('on');
    };
    btn.addEventListener('pointerdown', (e) => {
      if (!enabled) return;
      intent.rise = value;
      btn.classList.add('on');
      try { btn.setPointerCapture?.(e.pointerId); } catch { /* not capturable */ }
      e.stopPropagation();
      e.preventDefault();
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
      btn.addEventListener(type, (e) => { stop(); e.stopPropagation(); });
    }
  }
  bindRise(riseUp, 1);
  bindRise(riseDown, -1);

  /** Show the vertical controls only when they do something. */
  function syncRisePad() {
    risePad?.toggleAttribute('hidden', !(enabled && intent.flying));
    if (!intent.flying) {
      intent.rise = 0;
      riseUp?.classList.remove('on');
      riseDown?.classList.remove('on');
    }
  }

  /**
   * End one held pointer, whatever told us it ended. `tap` is true only for a real
   * lift (pointerup): a cancel, a lost capture or a sweep after the fact is never an
   * inspect. Idempotent — the second signal for the same lift finds nothing.
   */
  function endPointer(pointerId, { tap = false } = {}) {
    const p = active.get(pointerId);
    if (!p) return;
    active.delete(pointerId);
    capture(pointerId, false);

    if (p.role === 'move') {
      if (moveId === pointerId) moveId = null;
      intent.forward = 0;
      intent.strafe = 0;
      intent.sprint = false;
      hideStick();
    } else {
      if (lookId === pointerId) lookId = null;
      const quick = performance.now() - p.t0 < TAP_MS;
      if (tap && quick && p.moved < TAP_SLOP) {
        // A tap on the right half inspects whatever is under the finger.
        const rect = domElement.getBoundingClientRect();
        intent.interactPoint = {
          x: (p.x / rect.width) * 2 - 1,
          y: -(p.y / rect.height) * 2 + 1,
        };
        intent.interactSource = 'point';
        intent.interact = true;
      }
    }
  }

  /** Everything held lets go — the page went away, or no finger is left on the glass. */
  function releaseAll() {
    for (const id of [...active.keys()]) endPointer(id);
  }

  function onPointerDown(e) {
    if (!enabled || !isTouchLike(e)) return;
    const rect = domElement.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    // A magnified browser shows only part of the canvas. Divide the part the
    // thumbs can actually reach, not the full layout width hidden off-screen.
    // Pointer client coordinates and visualViewport offsets are layout pixels.
    const vv = window.visualViewport;
    const viewportLeft = vv?.offsetLeft ?? 0;
    const visibleLeft = Math.max(rect.left, viewportLeft);
    const visibleRight = Math.min(rect.left + rect.width, viewportLeft + (vv?.width ?? window.innerWidth));
    const middle = visibleRight > visibleLeft ? (visibleLeft + visibleRight) / 2 : rect.left + rect.width / 2;
    const leftHalf = e.clientX < middle;

    // One thumb per role. A new thumb on a half that is already held takes it over
    // (T-3899): the held pointer may be one whose lift the browser never delivered,
    // and refusing the new thumb is what made a latched stick impossible to stop.
    // A thumb that really is still down simply stops driving; its later lift finds
    // nothing to end.
    if (active.has(e.pointerId)) return;
    const role = leftHalf ? 'move' : 'look';
    const held = role === 'move' ? moveId : lookId;
    if (held !== null) endPointer(held);
    if (role === 'move') moveId = e.pointerId;
    else lookId = e.pointerId;

    active.set(e.pointerId, { role, startX: x, startY: y, x, y, t0: performance.now(), moved: 0 });
    capture(e.pointerId, true);
    if (role === 'move') showStick(x, y);
    e.preventDefault();
  }

  function onPointerMove(e) {
    const p = active.get(e.pointerId);
    if (!p) return;
    const rect = domElement.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (p.role === 'look') {
      // Look is a DELTA, accumulated into the intent and consumed by the walker.
      // T-3563: Settings › Look › Look sensitivity scales the drag (snap-turn keeps its steps).
      const k = LOOK_SENSITIVITY * lookScale(lookSpeed);
      if (snapTurn()) {
        const step = snapYaw(p.carry ?? 0, x - p.x);
        p.carry = step.carry;
        intent.yawDelta += step.yaw;
      } else {
        intent.yawDelta -= (x - p.x) * k;
      }
      intent.pitchDelta -= (y - p.y) * k;
    } else {
      let dx = x - p.startX;
      let dy = y - p.startY;
      const len = Math.hypot(dx, dy);
      if (len > STICK_RADIUS) {
        dx *= STICK_RADIUS / len;
        dy *= STICK_RADIUS / len;
      }
      moveKnob(dx, dy);
      const mag = Math.hypot(dx, dy);
      if (mag <= DEAD_ZONE) {
        intent.forward = 0;
        intent.strafe = 0;
      } else {
        const scale = (mag - DEAD_ZONE) / (STICK_RADIUS - DEAD_ZONE) / mag;
        intent.forward = -dy * scale;      // up the screen is forward
        intent.strafe = dx * scale;
        // Push past three quarters and you are running. No sprint button to hunt for.
        intent.sprint = mag > STICK_RADIUS * 0.75;
      }
    }

    p.moved = Math.max(p.moved, Math.hypot(x - p.startX, y - p.startY));
    p.x = x;
    p.y = y;
    e.preventDefault();
  }

  function onPointerUp(e) { endPointer(e.pointerId, { tap: true }); }

  function onCancel(e) { endPointer(e.pointerId); }

  /** The canvas lost a pointer it held — released, cancelled or taken — so it ended. */
  function onLostCapture(e) { endPointer(e.pointerId); }

  /**
   * T-3899: the touch stream's own word on how many fingers are down. When a touch
   * ends with none left, everything still held a moment later was a lift whose pointer
   * end never came. The moment lets a pointerup that is merely queued behind the touch
   * end land first and keep its tap; only the pointers held NOW are swept, so a thumb
   * that lands in between is left alone.
   */
  function onTouchEnd(e) {
    if ((e.touches?.length ?? 0) > 0 || active.size === 0) return;
    const stale = [...active.keys()];
    setTimeout(() => { for (const id of stale) endPointer(id); }, 0);
  }

  function onHidden() {
    if (document.visibilityState === 'hidden') releaseAll();
  }

  // Page-wide listeners, in the capture phase so nothing on the way can stop them.
  const PAGE = [
    ['pointerup', onPointerUp], ['pointercancel', onCancel],
    ['touchend', onTouchEnd], ['touchcancel', onTouchEnd],
    ['blur', releaseAll], ['pagehide', releaseAll],
  ];

  /**
   * The iOS URL bar problem. `visualViewport` is the only honest answer for how
   * much of the page is available. Browser magnification must not shrink the
   * layout or GPU canvas as well as enlarging it.
   */
  function reportViewport() {
    const { width, height, scale } = viewportSize();
    document.documentElement.style.setProperty('--vh', `${height}px`);
    onViewport?.({ width, height, scale });
  }

  return {
    name: 'touch',
    reportViewport,

    enable() {
      if (enabled) return;
      enabled = true;
      layer?.removeAttribute('hidden');
      document.body.classList.add('is-touch');
      domElement.addEventListener('pointerdown', onPointerDown, { passive: false });
      domElement.addEventListener('pointermove', onPointerMove, { passive: false });
      domElement.addEventListener('pointerup', onPointerUp);
      domElement.addEventListener('pointercancel', onCancel);
      domElement.addEventListener('lostpointercapture', onLostCapture);
      for (const [type, fn] of PAGE) window.addEventListener?.(type, fn, { capture: true, passive: true });
      document.addEventListener?.('visibilitychange', onHidden);
      window.visualViewport?.addEventListener('resize', reportViewport);
      window.visualViewport?.addEventListener('scroll', reportViewport);
      reportViewport();
      syncRisePad();
    },

    disable() {
      if (!enabled) return;
      enabled = false;
      active.clear();
      moveId = lookId = null;
      hideStick();
      // The walk this backend wrote goes with it, whoever turns it off (T-3899).
      intent.forward = 0;
      intent.strafe = 0;
      intent.sprint = false;
      intent.rise = 0;
      syncRisePad();
      layer?.setAttribute('hidden', '');
      document.body.classList.remove('is-touch');
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointermove', onPointerMove);
      domElement.removeEventListener('pointerup', onPointerUp);
      domElement.removeEventListener('pointercancel', onCancel);
      domElement.removeEventListener('lostpointercapture', onLostCapture);
      for (const [type, fn] of PAGE) window.removeEventListener?.(type, fn, { capture: true });
      document.removeEventListener?.('visibilitychange', onHidden);
      window.visualViewport?.removeEventListener('resize', reportViewport);
      window.visualViewport?.removeEventListener('scroll', reportViewport);
    },

    /**
     * Event-driven for movement, but the rise pad's VISIBILITY tracks a mode
     * that can change from anywhere (the HUD chip, the F key, an anchor jump),
     * so its one poll per frame is cheaper than an event bus for one boolean.
     */
    update() { syncRisePad(); },

    dispose() { this.disable(); },
  };
}

/** Best guess at whether this device wants the touch backend by default. */
export function prefersTouch() {
  // T-3675: on a Chromebook only the primary pointer decides (device-profile.js touchDefault).
  return touchDefault({ coarse: !!window.matchMedia?.('(pointer: coarse)').matches,
    maxTouchPoints: navigator.maxTouchPoints || 0, width: window.innerWidth,
    chromeos: isChromeOS(navigator.userAgent, navigator.userAgentData?.platform) });
}
