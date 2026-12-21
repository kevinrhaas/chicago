/**
 * THE FRAME GOVERNOR — T-2555.
 *
 * "Jittery" is often not a slow frame but an UNEVEN one: a phone alternating
 * 16 ms and 33 ms frames reads as stutter, and the same phone held at a steady
 * 33 ms reads as smooth. Until this, nothing in the renderer adapted to the
 * device: the pixel ratio was the Sharpness setting (T-2110), the sun's shadow
 * map re-rendered every frame, and the loop drew as fast as rAF fired.
 *
 * This decides three things for the frame about to be drawn, from the
 * intervals between the frames already drawn (rAF timestamps — the one clock
 * every device has):
 *
 *   scale   a multiple of the visitor's Sharpness ratio, between FLOOR and 1.
 *           Sharpness is the CEILING: the governor only ever draws fewer pixels
 *           than the visitor chose, never more.
 *   pace    1 = draw on every rAF, 2 = a steady 30 fps (draw when 1/30 s has
 *           passed), taken only by a device that cannot hold 60 at the floor
 *           (or where a step that bought nothing stopped the ladder, T-2829)
 *           and can hold 30, three windows in a row — and never by one whose
 *           typical frame already comes sooner than 1/30 s on a rate of its own
 *           between 60 and 30 (T-2829, below).
 *   shadow  whether the sun's shadow map is re-rendered this frame. On `balanced`
 *           and `light` while moving (T-3857: +15 to +36% fps measured) it is
 *           re-rendered every second drawn frame: the sun
 *           does not move during a walk, only the eye does. A weak computer
 *           (T-3728) does the same at every tier, every fourth drawn frame
 *           since T-4106 (`weakMovingShadowEvery`), and draws every moving
 *           frame at `weakScale` from the first.
 *           T-3553 (Kevin, 2026-12-01, aboard Nolan's wagon in 1871: "the horse
 *           leader and the top of the tails and part of the horses are
 *           jittery"): that holds only while what is near the eye stands still.
 *           A visitor CARRIED by something (a team's seat, a saddle, a boat)
 *           moves with the horses, the teamster and the wagon beside them, so a
 *           shadow map drawn a frame ago puts their shadows a frame's travel
 *           behind them on every second frame, and the shadows on their own
 *           bodies (a tail on a rump, a hat brim, a harness strap) jump back and
 *           forth. While carried, every drawn frame has a fresh shadow, on every
 *           tier and on a weak computer too; scale and pace still adapt.
 *
 * At rest — the camera has not moved for `restFrames` drawn frames, which is a
 * twentieth of a second at 60 and short of the frame a mouse look skips an
 * event on — all three go back to neutral at once: scale 1, pace 1, a shadow every frame. That is what keeps
 * every still frame, and so every capture, exactly what it was before the
 * governor existed. `Fixed` in Settings holds them neutral always. The one
 * exception is a weak computer (T-3728), whose still frames are drawn at
 * `weakStillScale` with a shadow every second frame; a capture, a photo and the welcome still call `rest()` and
 * are drawn at full Sharpness there too.
 *
 * Pure logic, no three.js and no DOM, so `tools/test_frame_governor.mjs` drives
 * it with synthetic frame times in Node.
 */

export const GOVERNOR = Object.freeze({
  /** The lowest multiple of the Sharpness ratio a moving frame is drawn at. */
  floor: 0.67,
  /** T-3728, Bill Tyre's class of computer (the owner's i5-10400 / UHD 630 test
   *  PC, 2026-11-22; the owner prefers a lower resolution over losing anything).
   *  On a WEAK computer every moving frame is drawn at this multiple of the
   *  Sharpness ratio from its first frame, without waiting for a slow window to
   *  ask for it, and the sun's shadow map is re-rendered every second drawn
   *  moving frame at any detail tier, as `light` does (every fourth since
   *  T-4106, `weakMovingShadowEvery`). Measured walking 1904 on
   *  Balanced on that PC: 9.6 fps before, 11.4-12.3 fps after. Still frames are
   *  untouched: full Sharpness and a shadow every frame, so every capture is
   *  what it was. Second pass, swept on the same PC (Prairie walk, twice):
   *  0.55 travels at about 17 fps; 0.5 bought nothing more (CPU-bound, 16.9). */
  weakScale: 0.55,
  /** T-3728, second pass (the owner, 2026-11-23: "get that fps up as high as
   *  you can"). On a weak computer a STILL frame is drawn at this multiple of
   *  Sharpness too, once the camera has rested `restFrames`, and its sun shadow
   *  is re-rendered every second still frame as well. Swept standing still on
   *  the same UHD 630: 1.0 = 10.3 fps, 0.8 = 12.9-14.5, 0.67 = 15.3-17.2, and
   *  with the shadow every second frame about 17; 0.5 was faster but too soft.
   *  A capture, a photo, the welcome and Fixed still go through `rest()`: full
   *  Sharpness and a fresh shadow. Travel and stops on that PC: 9-10 / 10-11 fps
   *  before T-3728, about 17 / 16-18 after. */
  weakStillScale: 0.67,
  /** T-4106 (the owner, 2026-12-07: "frame rate should be higher"). On a weak
   *  computer a MOVING frame re-renders the sun's shadow map every this many
   *  drawn frames, not every second: the sun stands still during a walk, and
   *  the shadow pass is a quarter of the draw calls (218 of about 900 walking
   *  1904's Prairie Avenue on Balanced). Measured there on the UHD 630 test PC,
   *  fast walk north, 20 s: every 2nd 14.3-14.4 fps, every 3rd 15.0, every 4th
   *  15.7-16.0, never 16.5-17.7. Carried frames keep a fresh shadow every
   *  frame (T-3553) and still frames keep every second. */
  weakMovingShadowEvery: 4,
  /** Drawn moving frames read per decision; one decision per window, so a
   *  change is always followed by a full window of frames drawn under it. */
  window: 10,
  /** p80 of a window above this (ms) is a device not holding 60: 1/60 s plus
   *  10 %, so ordinary rAF jitter on a device that holds 60 is not a breach. */
  budget60: 18.3,
  /** At or below this (ms) a moving window holds 60. rAF never reports a frame
   *  faster than the display's own interval, so "holds 60" is all a window can
   *  say about headroom; the step back up is therefore earned over `upAfter`
   *  windows in a row, and a step up that fails at once doubles that wait (up
   *  to `upAfterMax`) — the hysteresis that stops a ratio see-sawing on a
   *  device that sits on the boundary. */
  headroom60: 17.5,
  upAfter: 3,
  upAfterMax: 48,
  /** At the floor and still over budget, a p80 at or under this (ms) can hold
   *  a steady 30, so the governor paces there. Above it a device cannot hold 30
   *  either, and pacing would only add an idle rAF to an already slow frame. */
  hold30: 33.5,
  /** Paced and still above this (ms): 30 is not holding either — unpace. */
  fail30: 38,
  /** Paced for this long while moving (ms), try 60 again for one window. At the
   *  floor a device that still cannot hold 60 paces again on that window. */
  probeMs: 8000,
  /** T-4327 (People H42: "no rapid quality oscillation"). A probe that fails — the window at 60
   *  paces again at once — doubles the time to the next one, up to this (ms); a probe that holds
   *  60, or a rest, puts it back to `probeMs`. A device that cannot hold 60 on a dense street was
   *  switched 30 → 60 → 30 every eight seconds for as long as the walk lasted. */
  probeMaxMs: 64000,
  /** A drawn-frame interval longer than this (ms) is a gap — a hidden tab, a
   *  long task, a ride arriving — and not a frame time. */
  gapMs: 250,
  /** Still drawn frames in a row that are a rest, not a pause between inputs. */
  restFrames: 3,
  /** One step down never cuts more than this much ratio at once, nor less. */
  stepDownMin: 0.85,
  stepDownMax: 0.95,
  /** One step up. */
  stepUp: 1 / 0.9,
  /** A paced frame is drawn once this much of 1/30 s has passed, so a 60 Hz
   *  display draws every other rAF and a 120 Hz one every fourth. */
  paceSlackMs: 4,
  /** T-2829. A moving window whose MEDIAN lies above this (ms) and under the
   *  paced interval is a device delivering a rate of its own between 60 and 30:
   *  a 120 Hz display drawing every third vsync (25 ms), a 90 Hz one every
   *  second (22 ms). Pacing that to 30 holds its typical frame back to 33 ms —
   *  the owner's iPhone turned at a 27 ms median on Fixed and a 32 ms one on
   *  Adaptive (docs/measurements/T-2829-pacing-model.md). On a 60 Hz display a
   *  median is 16.7 or 33.3 ms and never lies in this band, so the 60/30
   *  alternation T-2555 paces is paced exactly as before. */
  ownRateMin: 21,
  /** Windows in a row that must ask for the pace before it is taken (the
   *  mirror of `upAfter`): one window of ten whose median lands on 33 ms is
   *  not a device that needs 30, and a pace, once taken, holds for `probeMs`. */
  paceAfter: 3,
  /** T-2829. A step down whose next window's p80 is not this much (ms) under
   *  the p80 that asked for it bought nothing — the frame is not fill-bound, or
   *  not enough to leave its vsync rung — so the scale steps no lower (every
   *  step is a drawing-buffer resize), until the detail tier or the setting
   *  changes. Kept across rests, so each new move does not resize again. */
  stepPaidMs: 0.5,
});

const quantile = (xs, p) => {
  const s = xs.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
};

/**
 * @param {object} [o]
 * @param {boolean} [o.enabled=true]  false = Fixed
 * @param {string} [o.tier='full']    the scene-detail level in force
 * @param {boolean} [o.weak=false]    a weak computer (T-3728): moving frames at
 *                                    `weakScale` and a shadow every
 *                                    `weakMovingShadowEvery`th one (T-4106);
 *                                    still frames at `weakStillScale`, their
 *                                    shadow every second one too
 * @param {(state) => void} [o.onChange]  called when scale, pace or mode changes
 * @param {object} [o.stager]  T-4327 (H42): a detail stager (detail-stager.js). Every change of
 *                             scale and pace is written to it, and a step UP in scale waits while
 *                             another controller's change settles or after a failed step up.
 *                             Steps down and pacing are never held. Without one, as before.
 */
export function createFrameGovernor({ enabled = true, tier = 'full', weak = false, onChange = null, stager = null } = {}) {
  const G = GOVERNOR;
  let on = !!enabled;
  // T-3736: the weak rule is Settings' Fast pacing now, so it can be switched live.
  let weakOn = !!weak;
  let level = tier;
  let scale = 1;
  let pace = 1;
  let moving = false;
  let still = 0;
  let lastDrawT = null;
  let samples = [];
  let pacedMs = 0;
  let drawn = 0;
  let shadowFresh = true;
  // T-3553: the visitor is carried (see the header): every frame's shadow is fresh.
  let carried = false;
  let decisions = 0;
  let lastP80 = null;
  let good = 0;
  let upAfter = G.upAfter;
  let sinceUp = Infinity;
  let futile = false;
  let stepFrom = null;
  let toward30 = 0;
  let probeWait = G.probeMs;
  let probing = false;
  // T-4327: the time of the frame being decided, and what the stager was last told.
  let nowT = 0;
  let toldScale = 1, toldPace = 1;

  const snapshot = () => ({
    mode: on ? 'adaptive' : 'fixed', scale, pace, fps: pace === 2 ? 30 : 60,
    moving, shadowEvery: !on || carried ? 1 : weakOn ? (moving ? G.weakMovingShadowEvery : 2) : moving && level !== 'full' ? 2 : 1, fast: on && weakOn,
    decisions, p80: lastP80, tier: level, scaleHeld: futile,
  });
  let told = '';
  const tell = () => {
    const key = `${on}|${weakOn}|${scale}|${pace}|${moving}|${carried}`;
    if (key === told) return;
    told = key;
    if (stager && (scale !== toldScale || pace !== toldPace)) {
      // A return to neutral (rest, Fixed, a setting) is logged, never counted as a raise.
      const why = !on || !moving ? 'rest' : 'adaptive';
      if (scale !== toldScale) stager.changed('scale', toldScale, scale, why, nowT);
      // Pace 1 (60) is more detail in time than pace 2 (30).
      if (pace !== toldPace) stager.changed('pace', -toldPace, -pace, why, nowT);
      toldScale = scale; toldPace = pace;
    }
    onChange?.(snapshot());
  };

  /** Neutral: what the renderer drew before this module existed. */
  function rest() {
    scale = 1;
    pace = 1;
    samples = [];
    pacedMs = 0;
    shadowFresh = true;
    moving = false;
    good = 0;
    upAfter = G.upAfter;
    sinceUp = Infinity;
    stepFrom = null;
    toward30 = 0;
    probeWait = G.probeMs;
    probing = false;
  }

  /** Before a rAF's work: false = skip this rAF (paced at 30 and too soon). */
  function shouldDraw(t) {
    if (!on || pace === 1 || lastDrawT === null) return true;
    return t - lastDrawT >= 1000 / 30 - G.paceSlackMs;
  }

  function decide(p80, p50) {
    decisions += 1;
    lastP80 = p80;
    sinceUp += 1;
    if (stepFrom !== null && p80 > stepFrom - G.stepPaidMs) futile = true;
    stepFrom = null;
    const asked = toward30;
    toward30 = 0;
    const probed = probing;
    probing = false;
    if (pace === 1) {
      // T-4327: the window after a probe either held 60 (the wait goes back) or paces again (it doubles).
      if (probed && p80 <= G.budget60) probeWait = G.probeMs;
      if (p80 > G.budget60) {
        good = 0;
        if (sinceUp <= 2) upAfter = Math.min(G.upAfterMax, upAfter * 2);
        if (scale > G.floor + 1e-6 && !futile) {
          // Pixels go as the square of the ratio, so the ratio that would bring
          // this p80 to budget is the square root of the miss — taken in a
          // bounded step, because a window is ten frames and not a promise.
          const f = Math.sqrt(G.budget60 / p80);
          scale = Math.max(G.floor, scale * Math.min(G.stepDownMax, Math.max(G.stepDownMin, f)));
          stepFrom = p80;
        } else if (p80 <= G.hold30 && !(p50 > G.ownRateMin && p50 < 1000 / 30 - G.paceSlackMs)
          && (toward30 = asked + 1) >= G.paceAfter) {
          toward30 = 0;
          pace = 2;
          pacedMs = 0;
          if (probed) probeWait = Math.min(G.probeMaxMs, probeWait * 2);
        }
      } else if (p80 <= G.headroom60 && scale < 1 && ++good >= upAfter && (!stager || stager.mayRaise('scale', nowT))) {
        scale = Math.min(1, scale * G.stepUp);
        good = 0;
        sinceUp = 0;
      }
    } else if (p80 > G.fail30) {
      pace = 1;
    } else if (pacedMs >= probeWait) {
      // The probe: one window at 60. A device that still cannot hold it is at
      // the floor and inside hold30, so the next decision paces it again — at
      // once, having asked for 30 a moment ago, unless that window shows a
      // rate of its own between 60 and 30.
      pace = 1;
      pacedMs = 0;
      toward30 = G.paceAfter - 1;
      probing = true;
    }
  }

  /**
   * After a drawn frame. `moved` = the camera moved during that frame;
   * `carried` (T-3553) = the visitor rides something that moves with them.
   * Decides the scale, pace and shadow cadence of the NEXT drawn frame.
   */
  function frameDrawn(t, moved, { carried: aboard = false } = {}) {
    carried = !!aboard;
    nowT = t;
    const interval = lastDrawT === null ? null : t - lastDrawT;
    lastDrawT = t;
    drawn += 1;
    if (!on) {
      rest();
      tell();
      return;
    }
    if (!moved) {
      still += 1;
      if (still >= G.restFrames) {
        rest();
        if (weakOn) scale = G.weakStillScale;
      }
      shadowFresh = !weakOn || carried || drawn % 2 === 0;
      tell();
      return;
    }
    still = 0;
    moving = true;
    if (interval !== null && interval <= G.gapMs) {
      samples.push(interval);
      if (pace === 2) pacedMs += interval;
    }
    if (samples.length >= G.window) {
      const p80 = quantile(samples, 0.8);
      const p50 = quantile(samples, 0.5);
      samples = [];
      decide(p80, p50);
    }
    if (weakOn && scale > G.weakScale) scale = G.weakScale;
    shadowFresh = carried || (weakOn ? drawn % G.weakMovingShadowEvery === 0 : level === 'full' || drawn % 2 === 0);
    tell();
  }

  return {
    shouldDraw,
    frameDrawn,
    /** Neutral now — for a capture, a forced harness frame, a setting change. */
    rest() { rest(); tell(); },
    setEnabled(v) { on = !!v; futile = false; rest(); tell(); return on; },
    /** T-3736: Fast pacing on or off (the weak rule above), from the next frame. */
    setFast(v) { weakOn = !!v; futile = false; rest(); tell(); return weakOn; },
    get fast() { return weakOn; },
    /** HARNESS ONLY: put the governor where a slow moving window would have —
     *  `scale` (clamped to [floor, 1]) and `pace` — so a runner whose frames are
     *  too slow to drive it there can still ask what a rest does after it. */
    force({ scale: s = scale, pace: p = pace } = {}) {
      if (!on) return snapshot();
      scale = Math.min(1, Math.max(G.floor, s));
      pace = p === 2 ? 2 : 1;
      moving = true;
      still = 0;
      tell();
      return snapshot();
    },
    setTier(t) { if (t !== level) futile = false; level = t; },
    get enabled() { return on; },
    get scale() { return scale; },
    get pace() { return pace; },
    /** Whether the frame about to be drawn re-renders the shadow map. */
    get shadowFresh() { return shadowFresh; },
    get state() { return snapshot(); },
  };
}

/** The Settings sentence for a governor state at a pixel ratio. */
export function describeGovernor(s, ratio) {
  if (s.mode === 'fixed') return 'Fixed: every frame is drawn at the sharpness chosen above.';
  if (!s.moving && s.scale < 1) {
    return `Adaptive: this computer draws at ${Math.round(s.scale * 100)} % of the sharpness chosen above (pixel ratio ${ratio.toFixed(2)}), and fewer pixels while you move. Photos are taken at full sharpness.`;
  }
  if (!s.moving || (s.scale === 1 && s.pace === 1)) {
    return 'Adaptive: at the sharpness chosen above. While you move, a slow device draws fewer pixels or a steady 30 frames a second.';
  }
  const parts = [];
  if (s.scale < 1) parts.push(`${Math.round(s.scale * 100)} % of the chosen sharpness (pixel ratio ${ratio.toFixed(2)})`);
  parts.push(s.pace === 2 ? 'a steady 30 frames a second' : 'every frame');
  return `Adaptive, moving: ${parts.join(', ')}. Back to full sharpness when you stop.`;
}
