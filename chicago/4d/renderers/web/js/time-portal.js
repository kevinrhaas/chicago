/**
 * T-3889 — the arrival as a time portal (owner, 2026-11-29).
 *
 * One clock drives everything on the arrival: the flip-digit ticker's year (arrival.js `onYear`).
 * From it this module keeps, in step:
 *
 *   - the portal's colours: css/time-portal.css paints an era's palette from `data-era`, and the
 *     registered colours ease from one era to the next as the ticker crosses a band below;
 *   - the stream's "now" row: the year the ticker is passing, under the captions already passed,
 *     so a caption is never read as the present once the ticker has gone by it (the screen used to
 *     show 1933's fair while the ticker read 1906 on the way to 1871);
 *   - the music (js/transit-music.js): each era's theme from the score fades in as the ticker
 *     enters it, and a caption swells it as the portal swells.
 *
 * Presentation only, like the rest of the arrival: every element is optional and aria-hidden,
 * nothing here can hold the boot, and a throw inside is swallowed by arrival.js's ticker.
 */

/** The eras the trip passes, newest first: a year belongs to the first band it reaches. The bands
 * are the four towns' own periods (and the present above them), so the colour and the music the
 * visitor passes through are the ones of the towns on either side of the ticker. */
export const ERA_BANDS = Object.freeze([
  Object.freeze({ era: 'now', from: 1946 }),
  Object.freeze({ era: '1904', from: 1880 }),
  Object.freeze({ era: '1871', from: 1850 }),
  Object.freeze({ era: '1835', from: 1820 }),
  Object.freeze({ era: '1812', from: -Infinity }),
]);

export function eraFor(year) {
  const y = Math.round(Number(year));
  if (!Number.isFinite(y)) return 'now';
  return ERA_BANDS.find(b => y >= b.from).era;
}

/** How long a caption's swell lasts (css/time-portal.css tp-pulse is the same .9 s). */
export const PULSE_MS = 900;

export function createTimePortal({
  el = null,
  nowYearEl = null,
  music = null,
  wait = (fn, ms) => setTimeout(fn, ms),
} = {}) {
  let era = null, year = null, pulseTimer = null, landed = false;

  function setYear(value) {
    const y = Math.round(Number(value));
    if (!Number.isFinite(y) || y === year) return;
    year = y;
    if (nowYearEl && nowYearEl.textContent !== String(y)) nowYearEl.textContent = String(y);
    const next = eraFor(y);
    if (next === era) return;
    era = next;
    if (el?.dataset) el.dataset.era = next;
    try { music?.era?.(next); } catch { /* the music is optional */ }
  }

  function caption(c) {
    if (landed) return;
    if (el?.dataset) {
      delete el.dataset.pulse;
      void el.offsetWidth; // restart the swell when two captions come close together
      el.dataset.pulse = String(c?.year ?? '');
      if (pulseTimer != null) clearTimeout(pulseTimer);
      pulseTimer = wait(() => { if (el?.dataset) delete el.dataset.pulse; }, PULSE_MS);
    }
    try { music?.swell?.(); } catch { /* optional */ }
  }

  function land() {
    if (landed) return;
    landed = true;
    if (el?.dataset) el.dataset.phase = 'landing';
    try { music?.land?.(); } catch { /* optional */ }
  }

  return {
    year: setYear, caption, land,
    get state() { return { era, year, landed }; },
  };
}
