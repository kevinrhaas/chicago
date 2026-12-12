// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4161 — lightning in a thunderstorm, and the thunder that follows it.
 *
 * While weather.js says it storms (heavy, warm rain), a strike comes every so often, somewhere
 * between a kilometre and a dozen away. Each lights the town from the whole sky for a moment
 * (world.js setFlash lifts the sky's fill and the sky itself), once, and sometimes a second
 * time a beat later as a stroke re-strikes down the same channel; then its thunder arrives at
 * the speed of sound, quieter and duller the farther it was (recorded-audio.js plays it).
 *
 * Never more than two flashes a strike and strikes at least eight seconds apart, so the light
 * never flashes more than three times in any second (WCAG 2.3.1); with reduced motion asked
 * for, the flash is a third as bright. Pure timing: the only thing it touches is `flash(k)`.
 * How often and how far are reconstructed (L-weather-auto-4035).
 */

export const SOUND_MPS = 343;
/** Seconds between strikes: a heavier storm strikes more often. */
const GAP_S = Object.freeze({ min: 8, spread: 26 });
/** A strike's distance, metres: most far, a few near. */
const NEAR_M = 900, FAR_M = 12000;

/**
 * @param {object} o
 * @param {(k: number) => void} o.flash   the sky's flash, 0..1 (world.js setFlash)
 * @param {() => number} [o.random]
 * @param {() => boolean} [o.reducedMotion]
 */
export function createLightning({ flash, random = Math.random, reducedMotion = () => false } = {}) {
  let on = false, heavy = 0, clock = 0, next = 0, strikes = 0, shown = 0;
  let pulses = [];            // { at, peak }
  let heard = [];             // thunder waiting to be taken: { distance_m, delay_s, variant, at }
  const stats = { strikes: 0, flash: 0, lastDistance: null };

  function strike() {
    const u = random();
    const distance = NEAR_M + (FAR_M - NEAR_M) * u * u;     // squared: most strikes are far
    const peak = Math.min(1, 1.6 / Math.sqrt(distance / 1000)) * (reducedMotion() ? 0.35 : 1);
    pulses.push({ at: clock, peak });
    if (random() < 0.45) pulses.push({ at: clock + 0.12 + 0.1 * random(), peak: peak * (0.45 + 0.3 * random()) });
    heard.push({ distance_m: Math.round(distance), delay_s: distance / SOUND_MPS, variant: distance < 2500 ? 0 : 1, at: clock });
    if (heard.length > 4) heard = heard.slice(-4);
    strikes++; stats.strikes = strikes; stats.lastDistance = Math.round(distance);
  }
  // A flash: up in 30 ms, down over about a quarter of a second.
  const envelope = (t) => (t < 0 ? 0 : t < 0.03 ? t / 0.03 : Math.exp(-(t - 0.03) / 0.09));

  return {
    stats,
    get on() { return on; },
    /** Storming or not, and how hard it rains (0..1). A storm's first strike waits a few seconds. */
    set({ storm = false, intensity = 1 } = {}) {
      const was = on;
      on = !!storm; heavy = Math.min(1, Math.max(0, Number(intensity) || 0));
      if (on && !was) next = clock + 2 + 6 * random();
      if (!on) { pulses = []; heard = []; }
    },
    /** Once a frame. `dt` 0 (the town held) holds the storm where it is. */
    update(dt = 0) {
      const step = Math.max(0, Math.min(Number(dt) || 0, 0.25));
      clock += step;
      if (on && step > 0 && clock >= next) {
        strike();
        next = clock + GAP_S.min + GAP_S.spread * (1 - 0.5 * heavy) * random();
      }
      let k = 0;
      for (const p of pulses) k = Math.max(k, p.peak * envelope(clock - p.at));
      pulses = pulses.filter((p) => clock - p.at < 1.5);
      if (k < 0.004 || step === 0) k = 0;   // a held town never freezes on a flash
      if (k !== shown) { shown = k; flash?.(k); }
      stats.flash = k;
    },
    /** The thunder now on its way (each once): { distance_m, delay_s, variant }, delay from now. */
    take() {
      if (!heard.length) return [];
      // A clap whose sound has already passed the listener (nobody was listening) is dropped.
      const out = heard.filter((h) => clock - h.at < h.delay_s + 1).map((h) => ({ distance_m: h.distance_m, variant: h.variant, delay_s: Math.max(0, h.delay_s - (clock - h.at)) }));
      heard = [];
      return out;
    },
    /** QA: a strike now, at a chosen distance. */
    strikeNow(distance_m = 2000) {
      const r = random;
      const u = Math.sqrt(Math.max(0, Math.min(1, (distance_m - NEAR_M) / (FAR_M - NEAR_M))));
      random = () => u; strike(); random = r;
    },
    dispose() { on = false; pulses = []; heard = []; if (shown) flash?.(0); shown = 0; },
  };
}
