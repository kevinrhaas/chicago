/**
 * T-2614 (NAV-105, DESIGN §14 "Gesture gating without a gate"). With Tap to enter gone
 * (T-2613), nothing on the page is a gesture on purpose any more, yet the browser still
 * wants one before it lets audio play or the pointer be captured. So the gesture is the
 * visitor's first real tap after landing on one of three things:
 *
 *   - a Home choice (Take a Jaunt, Go to…, Free roam, or anything else on Home);
 *   - the scene itself (the canvas);
 *   - any Navigator control.
 *
 * That tap resumes the page's one AudioContext. The context is never made before it, so
 * neither Chrome ("The AudioContext was not allowed to start") nor iOS Safari has anything
 * to complain about, and on iOS (no pointer lock at all) audio is the whole story. The one
 * exception is js/sound.js's `mayStartEarly` (T-2659): where the browser says it will run
 * audio, or the page was opened by a jump tapped on this site, it makes the context on the
 * way in through `unlockAudio`, so the ticker can be heard; the next tap still resumes it.
 *
 * Pointer lock follows from the same rule, but only a click on the scene takes it: a
 * menu choice that grabbed the mouse would leave a desktop visitor with no cursor on the
 * card they just opened. Until the look is engaged a desktop visitor sees a CLICK TO
 * ENGAGE LOOK tag; it never shows on a touch device, and once the pointer has locked it
 * does not come back (a release says so in the HUD's own hint).
 *
 * Only a trusted event counts. A synthetic click carries no user activation, so trying
 * audio on one is exactly the call that logs the autoplay warning.
 */

/** Taps before the device has landed (the trip, Abort, Try again) are not Home's. */
export const UNARMED = Object.freeze(['observatory', 'locking', 'jumping', 'time-stream', 'recall']);

const CONTROL = ':is(button, a[href], input, select, [role="button"], [role="tab"], [role="option"])';
/** What a first tap may land on: Home's controls, the scene, the Navigator's controls. */
// T-2619: the docked pill's face (#nav-head) opens the device too, so it is a control here.
export const GESTURE_TARGETS = ['#view', `#welcome ${CONTROL}`, `#navigator ${CONTROL}`, '#nav-head'].join(', ');

/** The events a browser grants user activation on. pointerdown is not one for touch, and
 * iOS Safari only resumes audio from touchend or click, so those are the ones heard. */
export const GESTURE_EVENTS = Object.freeze(['pointerup', 'touchend', 'click', 'keydown']);

/** Should the CLICK TO ENGAGE LOOK tag show? Desktop only, in the town, before first lock.
 * Never while a Jaunt is under way (the owner, 2026-11-27: a Jaunt started just after signing
 * in left "Click to look around" in front of the visitor): the Jaunt's own card says what to
 * do next, and the tag would sit over the view the outing is flying and walking through. */
export function lookTagVisible({ inWorld = false, backend = 'none', locked = false, engaged = false, onJaunt = false } = {}) {
  return !!inWorld && backend === 'pointerlock' && !locked && !engaged && !onJaunt;
}

/** T-3922: a resume that has not reached `running` this long after it was asked for is stuck
 * (iOS can leave a context "interrupted" or "suspended" for good after an app switch, the lock
 * screen or a call, its resume() never settling); the next tap then makes a new context. */
export const STUCK_MS = 900;

export function createGestureGate({
  target = globalThis.window ?? null,
  doc = globalThis.document ?? null,
  journey = null,
  selector = GESTURE_TARGETS,
  AudioContext: Ctx = globalThis.window?.AudioContext ?? globalThis.window?.webkitAudioContext ?? null,
  tagEl = null,
  onGesture = null,
  onRenew = null,
  onWake = null,
  later = (fn, ms) => setTimeout(fn, ms),
} = {}) {
  let audio = null;
  let gestured = false;
  let engaged = false;
  let stale = false;       // T-3922: a resume asked for has not taken; the next tap renews
  let renewals = 0;
  let look = { inWorld: false, backend: 'none', locked: false, onJaunt: false };

  const armed = () => !UNARMED.includes(journey?.state ?? 'landed');
  const visible = () => !doc || (!doc.hidden && doc.visibilityState !== 'hidden');

  /** A new context, started inside the gesture that asked for it. */
  function fresh() {
    const made = new Ctx();
    // Older iOS only counts a context as unlocked once something has played on it in
    // the gesture: one silent sample does that and is inaudible everywhere else.
    try {
      const source = made.createBufferSource();
      source.buffer = made.createBuffer(1, 1, 22050);
      source.connect(made.destination);
      source.start(0);
    } catch { /* a context without buffers still resumes */ }
    try { made.addEventListener?.('statechange', () => onState(made)); } catch { /* no events: taps still resume */ }
    return made;
  }

  /** T-3922: iOS leaves a context it interrupted (an app switch, the lock screen, a call)
   * "interrupted" or "suspended" when the page comes back, and its resume() can then hang for
   * good. A tap that finds it so makes a new context; js/sound.js rebuilds its buses on it and
   * the players (narration, music, street talk) move their elements over (`onRenew`). */
  function renew() {
    const old = audio;
    let made = null;
    try { made = fresh(); } catch { return old; }
    audio = made; stale = false; renewals++;
    try { const closing = old?.close?.(); closing?.catch?.(() => {}); } catch { /* already gone */ }
    try { onRenew?.(made, old); } catch { /* a listener's own problem */ }
    return made;
  }

  /** Ask the context to run again; one that has not within STUCK_MS is stale. */
  function resume(own = audio) {
    if (!own || own.state === 'running' || own.state === 'closed') return;
    try {
      const resumed = own.resume?.();
      resumed?.catch?.(() => { if (own === audio) stale = true; });
    } catch { stale = true; }
    later(() => { if (own === audio && own.state !== 'running' && own.state !== 'closed' && visible()) stale = true; }, STUCK_MS);
  }

  /** Back on the page, or a context the system stopped while it is shown: ask it to run again.
   * WebKit lets a context a tap once started resume without another tap; if it will not, the
   * next tap renews it. */
  function onState(own) {
    if (own !== audio) return;
    if (own.state === 'running') { stale = false; return; }
    if (visible()) resume(own);
  }
  function onShown() { if (audio && visible()) onState(audio); }
  for (const type of ['visibilitychange', 'pageshow', 'focus']) (type === 'visibilitychange' ? doc : target)?.addEventListener?.(type, onShown);

  /** Make (first time), renew (stuck) or resume the context. Called only from inside a gesture. */
  function unlockAudio() {
    if (!Ctx) return null;
    try {
      if (!audio) audio = fresh();
      // A context the page shows but the system still holds ("interrupted"), one whose resume
      // never took, or one closed under us, is replaced while this tap can still start a new one.
      else if (audio.state === 'closed' || (visible() && (audio.state === 'interrupted' || stale))) renew();
      // iOS also suspends ("interrupted") a running context on a call or a lock screen;
      // the next qualifying tap resumes it, so this stays listening after the first.
      if (audio.state !== 'running' && audio.state !== 'closed') resume(audio);
    } catch { /* audio is optional */ }
    return audio;
  }

  function paintTag() {
    if (tagEl) tagEl.hidden = !lookTagVisible({ ...look, engaged });
  }

  function handle(event) {
    if (!event?.isTrusted || !armed()) return;
    // T-3922: once sound has been woken, any tap anywhere (the jaunt's panel, a card, a sheet)
    // wakes it again: after an app switch the visitor's first tap is seldom on the Navigator.
    if (gestured && audio) {
      unlockAudio();
      // And whatever a refused play left waiting (the music) starts inside this tap (sound.js `wake`).
      try { onWake?.(event); } catch { /* the player's own problem */ }
      return;
    }
    // Enter or Space on a focused Home choice is a gesture; a stray key is not.
    if (event.type === 'keydown' && !['Enter', ' ', 'Spacebar'].includes(event.key)) return;
    if (!event.target?.closest?.(selector)) return;
    unlockAudio();
    if (!gestured) { gestured = true; onGesture?.(event); }
  }

  for (const type of GESTURE_EVENTS) target?.addEventListener?.(type, handle, { capture: true, passive: true });

  return {
    /** The page's AudioContext, or null until the first gesture after landing. */
    get audio() { return audio; },
    get gestured() { return gestured; },
    get engaged() { return engaged; },
    get armed() { return armed(); },
    get state() { return { gestured, engaged, audio: audio?.state ?? 'none', tag: tagEl ? !tagEl.hidden : false, stale, renewals }; },
    /** The town, the control backend and the lock, as main.js knows them. */
    setLook(next = {}) {
      look = { ...look, ...next };
      if (look.locked) engaged = true;
      paintTag();
    },
    unlockAudio,
    renew,
    handle,
    dispose() {
      for (const type of GESTURE_EVENTS) target?.removeEventListener?.(type, handle, { capture: true });
      for (const type of ['visibilitychange', 'pageshow', 'focus']) (type === 'visibilitychange' ? doc : target)?.removeEventListener?.(type, onShown);
    },
  };
}
